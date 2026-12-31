// Works out what a file is, and prepares a clean copy that ffmpeg can edit.
import fs from 'node:fs/promises';
import path from 'node:path';
import { run, needFfmpeg, UserError } from './ffmpeg.mjs';

const PHOTO_CODECS = { mjpeg: 'jpg', png: 'png', webp: 'webp', bmp: 'png', tiff: 'png', av1: 'jpg' };
const ALPHA = /^(rgba|bgra|argb|abgr|yuva|gbrap|ya8|ya16|pal8)/;

async function header(file, length = 64) {
  const handle = await fs.open(file);
  try {
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, 0);
    return buffer.subarray(0, bytesRead);
  } finally { await handle.close(); }
}

const ratio = (text) => { const [a, b] = String(text ?? '').split(/[:/]/).map(Number); return a && b ? a / b : 0; };

// Phone cameras report odd averages such as 29.94. Snap those to the real rate.
function frameRate(stream) {
  const fps = ratio(stream.avg_frame_rate) || ratio(stream.r_frame_rate) || 30;
  const known = [[24000 / 1001, '24000/1001'], [24, '24'], [25, '25'], [30000 / 1001, '30000/1001'], [30, '30'], [50, '50'], [60000 / 1001, '60000/1001'], [60, '60']];
  if (fps > 60) return '60';
  const near = known.filter(([v]) => Math.abs(v - fps) / v < 0.01).sort((a, b) => Math.abs(a[0] - fps) - Math.abs(b[0] - fps))[0];
  return near ? near[1] : fps.toFixed(3);
}

export async function probe(file) {
  const tool = await needFfmpeg();
  const unreadable = () => new UserError("That file isn't a photo or video I can read.");
  const { code, stdout } = await run(tool.probe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-of', 'json', '-show_format', '-show_streams', file]);
  if (code !== 0) throw unreadable();
  const { streams = [], format = {} } = JSON.parse(stdout);
  const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (!v) throw streams.some((s) => s.codec_type === 'audio') ? new UserError('That is a sound file. This tool only edits photos and videos.') : unreadable();
  if (!v.width || !v.height) throw unreadable();

  const { size } = await fs.stat(file);
  const isAvif = /ftypavi[fs]/.test((await header(file)).toString('latin1'));
  if (/_pipe$|^image2$/.test(format.format_name) || isAvif) {
    if (!PHOTO_CODECS[v.codec_name]) throw new UserError(`I can't edit this kind of image (${v.codec_name}).`);
    return { kind: 'photo', width: v.width, height: v.height, size, codec: v.codec_name, format: PHOTO_CODECS[v.codec_name], alpha: ALPHA.test(v.pix_fmt ?? '') };
  }

  const audio = streams.find((s) => s.codec_type === 'audio');
  const duration = Number(format.duration) || Number(v.duration) || 0;
  if (!duration) throw new UserError("I can't tell how long that video is, so I can't edit it safely. The file may be damaged.");
  let width = v.width, height = v.height;
  const sar = ratio(v.sample_aspect_ratio);
  if (sar && sar !== 1) width = Math.round((width * sar) / 2) * 2;
  const turn = Number(v.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0);
  if (Math.abs(turn) % 180 === 90) [width, height] = [height, width];
  return {
    kind: 'video', width, height, duration, size, codec: v.codec_name, format: 'mp4',
    fps: frameRate(v), stream: v.index, audio: audio ? audio.index : null, squeezed: Boolean(sar && sar !== 1),
    bitrate: Number(v.bit_rate) || Math.max(1, (size * 8) / duration - (audio ? 128000 : 0)),
    hdr: ['smpte2084', 'arib-std-b67'].includes(v.color_transfer),
    // Which recipe turns this video's stored values into colors. Null for files stored as plain RGB.
    matrix: !/^(yuv|nv|p0)/.test(v.pix_fmt ?? '') ? null : { bt709: 'bt709', smpte170m: 'smpte170m', bt470bg: 'bt470bg', bt2020nc: 'bt2020nc' }[v.color_space] ??
      (v.height >= 720 ? 'bt709' : 'smpte170m'),
  };
}

// Photos can carry a hidden "this way up" note (Exif). ffmpeg versions disagree about it, so
// it is read here, removed from the working copy, and applied as a real rotation when editing.
export function stripExif(jpeg) {
  const keep = [jpeg.subarray(0, 2)];
  let at = 2, orientation = 1;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    const end = at + 2 + jpeg.readUInt16BE(at + 2);
    const segment = jpeg.subarray(at, end);
    if (jpeg[at + 1] === 0xe1 && segment.toString('latin1', 4, 8) === 'Exif') orientation = readOrientation(segment.subarray(10)) || orientation;
    else keep.push(segment);
    at = end;
  }
  keep.push(jpeg.subarray(at));
  return { data: Buffer.concat(keep), orientation };
}

function readOrientation(tiff) {
  try {
    const little = tiff.toString('latin1', 0, 2) === 'II';
    const u16 = (o) => (little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const ifd = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
    for (let i = 0; i < u16(ifd); i++) {
      const entry = ifd + 2 + i * 12;
      if (u16(entry) === 0x0112) { const o = u16(entry + 8); return o >= 1 && o <= 8 ? o : 1; }
    }
  } catch { /* damaged Exif: treat as upright */ }
  return 1;
}

// Returns { base, info }: base is the file name every edit starts from.
export async function prepare(dir, original) {
  let file = path.join(dir, original);
  let base = original;
  const head = (await header(file)).toString('latin1');
  if (/^....ftyp(hei[cxms]|hev[cx]|mif1|msf1)/s.test(head) && !/avi[fs]/.test(head)) {
    if (process.platform !== 'darwin') throw new UserError("This is an iPhone HEIC photo, which the free tools can't open properly on this computer. Export it as JPG first, then drop in the JPG.");
    base = 'working-copy.jpg';
    const out = path.join(dir, base);
    const { code } = await run('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', file, '--out', out]);
    if (code !== 0) throw new UserError("I couldn't open this HEIC photo. Export it as JPG first, then drop in the JPG.");
    file = out;
  }
  const info = await probe(file);
  info.orientation = 1;
  if (info.codec === 'mjpeg' && info.kind === 'photo') {
    const { data, orientation } = stripExif(await fs.readFile(file));
    base = 'working-copy.jpg';
    await fs.writeFile(path.join(dir, base), data);
    info.orientation = orientation;
    if (orientation >= 5) [info.width, info.height] = [info.height, info.width];
  }
  return { base, info };
}
