// Turns a list of edits into one ffmpeg run, always starting from the original.
import fs from 'node:fs/promises';
import path from 'node:path';
import { run, needFfmpeg, UserError } from './ffmpeg.mjs';
import { probe } from './media.mjs';
import { OPS, checkOp } from './ops.mjs';

const EXIF_TURN = { 2: 'hflip', 3: 'hflip,vflip', 4: 'vflip', 5: 'transpose=0', 6: 'transpose=1', 7: 'transpose=3', 8: 'transpose=2' };
const VIDEO_LEVEL = { light: { crf: 23, share: 0.7, audio: 128 }, medium: { crf: 27, share: 0.45, audio: 96 }, strong: { crf: 31, share: 0.25, audio: 64 } };
const JPG_LEVEL = { light: 4, medium: 7, strong: 14 }, WEBP_LEVEL = { light: 82, medium: 70, strong: 45 };

function startContext(info, tool) {
  const ctx = { kind: info.kind, width: info.width, height: info.height, duration: info.duration, audio: info.audio != null, alpha: info.alpha, tool, pre: [], v: [], a: [], out: { format: info.format }, files: {}, warnings: [] };
  if (info.kind === 'photo') {
    if (info.alpha) ctx.pre.push('format=rgba');
    if (EXIF_TURN[info.orientation]) ctx.pre.push(EXIF_TURN[info.orientation]);
    return ctx;
  }
  if (info.hdr && tool.hdr) ctx.pre.push('zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv', 'format=yuv420p');
  else if (info.matrix) ctx.pre.push(`setparams=colorspace=${info.matrix}`);
  if (info.hdr && !tool.hdr) ctx.warnings.push('This is an HDR video and the ffmpeg here has no HDR conversion, so colors may look washed out.');
  ctx.width -= ctx.width % 2; ctx.height -= ctx.height % 2; // MP4 needs even sizes
  if (info.squeezed || ctx.width !== info.width || ctx.height !== info.height) ctx.pre.push(`scale=${ctx.width}:${ctx.height}`, 'setsar=1');
  return ctx;
}

const inputArgs = (ctx, file) => ['-hide_banner', '-nostdin', '-y', '-protocol_whitelist', 'file,pipe',
  ...(ctx.kind === 'photo' ? ['-noautorotate'] : []),
  ...(ctx.seek ? ['-ss', String(ctx.seek.start), '-t', String(ctx.seek.length)] : []), '-i', file];

const audioChain = (ctx, info) => `[0:${info.audio}]${['aresample=async=1:first_pts=0', ...ctx.a].join(',')}`;

async function writeGraph(ctx, work, name, graph) {
  for (const [file, content] of Object.entries(ctx.files)) {
    const to = path.join(work, file);
    if (content.copy) await fs.copyFile(content.copy, to); else await fs.writeFile(to, content);
  }
  await fs.writeFile(path.join(work, name), graph);
  return ctx.tool.major >= 7 ? ['-/filter_complex', name] : ['-filter_complex_script', name];
}

async function ffmpeg(ctx, args, { work, signal, onProgress }) {
  const { code, stderr } = await run(ctx.tool.bin, args, {
    cwd: work, signal,
    onStdout: (text) => {
      const at = [...text.matchAll(/out_time_us=(\d+)/g)].at(-1);
      if (at && ctx.duration) onProgress?.(Math.min(1, at[1] / 1e6 / ctx.duration));
    },
  });
  if (code === 0) return stderr;
  if (/No space left/i.test(stderr)) throw new UserError('This computer has run out of disk space, so the edit was not saved.');
  throw new UserError(`ffmpeg could not finish this edit, so nothing was saved. It said: ${stderr.trim().split('\n').slice(-3).join(' ').slice(0, 400)}`);
}

async function detectSilence(ctx, info, input, io, threshold, min) {
  const graph = await writeGraph(ctx, io.work, 'silence.txt', `${audioChain(ctx, info)},silencedetect=noise=${threshold}dB:d=${min}[a]`);
  const log = await ffmpeg(ctx, [...inputArgs(ctx, input), ...graph, '-map', '[a]', '-f', 'null', '-'], io);
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, +m[1]));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1]);
  return starts.map((s, i) => [s, Math.min(ends[i] ?? ctx.duration, ctx.duration)]);
}

// A few small frames and the overall loudness, taken after the edits made so far.
async function measure(ctx, info, input, io) {
  const spread = ctx.kind === 'video' ? [`fps=${(8 / ctx.duration).toFixed(6)}:start_time=0`] : [];
  const chain = [...ctx.pre, ...ctx.v, ...spread, 'scale=96:96:flags=area', 'format=rgb24'].join(',');
  const graph = await writeGraph(ctx, io.work, 'measure.txt', `[0:${info.stream ?? 'v:0'}]${chain}[v]`);
  await ffmpeg(ctx, ['-v', 'error', ...inputArgs(ctx, input), ...graph, '-map', '[v]', '-frames:v', ctx.kind === 'video' ? '8' : '1', '-f', 'rawvideo', 'pixels.raw'], io);
  const pixels = await fs.readFile(path.join(io.work, 'pixels.raw'));
  if (!ctx.audio) return [pixels, null];
  const sound = await writeGraph(ctx, io.work, 'loudness.txt', `${audioChain(ctx, info)},ebur128=framelog=quiet[a]`);
  const log = await ffmpeg(ctx, [...inputArgs(ctx, input), ...sound, '-map', '[a]', '-f', 'null', '-'], io);
  const loud = [...log.matchAll(/\bI:\s+(-?[\d.]+) LUFS/g)].at(-1);
  return [pixels, loud ? Number(loud[1]) : null];
}

async function encodeVideo(ctx, info, input, output, io) {
  const tail = [`fps=${info.fps}`, 'scale=out_color_matrix=bt709:out_range=tv', 'format=yuv420p', 'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709'];
  const video = `[0:${info.stream}]${[...ctx.pre, ...ctx.v, ...tail].join(',')}[v]`;
  const full = await writeGraph(ctx, io.work, 'graph.txt', ctx.audio ? `${video};${audioChain(ctx, info)}[a]` : video);
  const pass = async (graph, args, sound, from, share) => ffmpeg(ctx, ['-v', 'error', '-progress', 'pipe:1', ...inputArgs(ctx, input), ...graph,
    '-map', '[v]', ...(sound ? ['-map', '[a]', '-c:a', 'aac', '-ac', '2', '-b:a', `${sound}k`] : []), '-c:v', 'libx264', '-preset', 'fast',
    '-t', ctx.duration.toFixed(3), ...args], { ...io, onProgress: (p) => io.onProgress?.(from + p * share) });
  const finish = ['-movflags', '+faststart', output];

  if (!ctx.out.targetMB) {
    const level = VIDEO_LEVEL[ctx.out.level];
    const cap = level && Math.max(150, Math.round((info.bitrate * level.share) / 1000));
    return pass(full, ['-crf', String(level?.crf ?? 18), ...(level ? ['-maxrate', `${cap}k`, '-bufsize', `${cap * 2}k`] : []), ...finish], ctx.audio && (level?.audio ?? 192), 0, 1);
  }

  const goal = ctx.out.targetMB * 1e6;
  const total = (goal * 8 * 0.97) / ctx.duration / 1000;
  const sound = ctx.audio ? (total > 800 ? 128 : total > 300 ? 96 : 48) : 0;
  let kbps = Math.min(total - sound, Math.max(info.bitrate / 1000, (ctx.width * ctx.height * perSecond(info.fps) * 0.1) / 1000));
  if (kbps < 80) throw new UserError(`${ctx.out.targetMB} MB is too small for ${Math.round(ctx.duration)} seconds of video. Try a bigger size, or trim or shrink the video first.`);
  const first = await writeGraph(ctx, io.work, 'pass1.txt', video);
  await pass(first, ['-b:v', `${Math.floor(kbps)}k`, '-pass', '1', '-passlogfile', 'pass', '-f', 'null', '-'], 0, 0, 0.45);
  for (let tries = 0; tries < 3; tries++) {
    await pass(full, ['-b:v', `${Math.floor(kbps)}k`, '-pass', '2', '-passlogfile', 'pass', ...finish], sound, 0.45, 0.55);
    const { size } = await fs.stat(output);
    if (size <= goal) return;
    kbps *= (goal / size) * 0.95;
  }
  throw new UserError(`I couldn't get this under ${ctx.out.targetMB} MB. Try a bigger size, or trim or shrink the video first.`);
}

const perSecond = (fps) => { const [a, b = 1] = fps.split('/').map(Number); return a / b; };

async function encodePhoto(ctx, input, output, io) {
  const { format, level, targetMB } = ctx.out;
  const squeeze = level || targetMB;
  if (format === 'png' && squeeze) throw new UserError('PNG keeps every pixel exact, so it can\'t be compressed this way. Convert it to jpg or webp to make it smaller.');
  let chain = [...ctx.pre, ...ctx.v].join(',') || 'null';
  let graph;
  if (format === 'jpg') {
    const pixels = `scale=out_color_matrix=bt601:out_range=pc,format=${squeeze ? 'yuvj420p' : 'yuvj444p'}`;
    graph = ctx.alpha // JPG has no transparency, so see-through areas become white
      ? `[0:v:0]${chain},format=rgba[top];color=white:s=${ctx.width}x${ctx.height},format=rgba[white];[white][top]overlay=shortest=1:format=rgb,${pixels}[v]`
      : `[0:v:0]${chain},${pixels}[v]`;
  } else graph = `[0:v:0]${chain},format=${format === 'webp' ? 'bgra' : ctx.alpha ? 'rgba' : 'rgb24'}[v]`;
  const script = await writeGraph(ctx, io.work, 'graph.txt', graph);
  const encode = async (quality) => {
    const codec = { jpg: ['-c:v', 'mjpeg', '-q:v', String(quality)], webp: ['-c:v', 'libwebp', '-quality', String(quality)], png: ['-c:v', 'png'] }[format];
    await ffmpeg(ctx, ['-v', 'error', ...inputArgs(ctx, input), ...script, '-map', '[v]', '-map_metadata', '-1', '-frames:v', '1', '-update', '1', ...codec, output], io);
    return (await fs.stat(output)).size;
  };
  if (!targetMB) return encode(format === 'jpg' ? JPG_LEVEL[level] ?? 2 : WEBP_LEVEL[level] ?? 92);

  // Find the best quality that fits. Quality steps run from best (0) to worst.
  const scale = format === 'jpg' ? Array.from({ length: 30 }, (_, i) => i + 2) : Array.from({ length: 19 }, (_, i) => 95 - i * 5);
  let low = 0, high = scale.length - 1, best = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if ((await encode(scale[mid])) <= targetMB * 1e6) { best = mid; high = mid - 1; } else low = mid + 1;
  }
  if (best < 0) throw new UserError(`I can't get this photo under ${targetMB} MB at its current size. Resize it smaller first.`);
  await encode(scale[best]);
}

// Renders `done` (edits already in place) plus `added` (new ones) from the file `input`.
// Returns the settled list of edits, the temporary output file and its details.
export async function render({ input, info, done, added, work, signal, onProgress }) {
  const tool = await needFfmpeg();
  if (info.kind === 'video' && !tool.video) throw new UserError("The ffmpeg on this computer can't write MP4 video. A fuller version of ffmpeg is needed.");
  const io = { work, signal, onProgress };
  const ctx = startContext(info, tool);
  const ops = [], labels = [];
  for (const op of done) { const { op: name, ...params } = op; OPS[name].build(ctx, params); ops.push(op); }
  for (const op of added) {
    const def = checkOp(info.kind, op);
    let { op: name, ...params } = op;
    if (def.resolve) params = await def.resolve(ctx, params, { measure: () => measure(ctx, info, input, io), detectSilence: (threshold, min) => detectSilence(ctx, info, input, io, threshold, min) });
    def.build(ctx, params);
    ops.push({ op: name, ...params });
    labels.push(def.label(params));
  }
  const output = path.join(work, `out.${ctx.out.format}`);
  if (info.kind === 'video') await encodeVideo(ctx, info, input, output, io); else await encodePhoto(ctx, input, output, io);

  // Check the result really is what was asked for before calling it done.
  const result = await probe(output);
  if (result.width !== ctx.width || result.height !== ctx.height || (ctx.duration && Math.abs(result.duration - ctx.duration) > 0.2)) {
    throw new UserError(`The result came out wrong (${result.width} x ${result.height}${ctx.duration ? `, ${result.duration.toFixed(1)}s` : ''} instead of ${ctx.width} x ${ctx.height}${ctx.duration ? `, ${ctx.duration.toFixed(1)}s` : ''}), so I didn't save it.`);
  }
  return { ops, label: labels.join(' + '), output, result, warnings: ctx.warnings };
}

// Pictures for the timeline: a row of 12 frames, and the shape of the sound.
export async function renderStrip({ input, info, output, work }) {
  const tool = await needFfmpeg();
  const quick = info.duration > 120 ? ['-skip_frame', 'nokey'] : [];
  await ffmpeg({ tool }, ['-v', 'error', '-y', '-nostdin', '-protocol_whitelist', 'file,pipe', ...quick, '-i', input, '-map', `0:${info.stream}`, '-vf', `fps=${(12 / info.duration).toFixed(6)}:start_time=0,scale=166:112:force_original_aspect_ratio=increase,crop=166:112,setsar=1,tpad=stop=12:stop_mode=clone,tile=12x1,format=yuvj420p`, '-frames:v', '1', '-q:v', '5', '-update', '1', output], { work });
}
// One frame at full quality, to edit as a photo.
export async function renderFrame({ input, info, time, output, work }) {
  const tool = await needFfmpeg(), ctx = startContext(info, tool);
  const script = await writeGraph(ctx, work, 'frame.txt', `[0:${info.stream}]${[...ctx.pre, 'format=rgb24'].join(',')}[v]`);
  await ffmpeg(ctx, ['-v', 'error', '-y', '-nostdin', '-protocol_whitelist', 'file,pipe', '-ss', String(Math.max(0, Math.min(time, info.duration - 0.05))), '-i', input, ...script, '-map', '[v]', '-frames:v', '1', '-update', '1', output], { work });
}
export async function renderThumb({ input, info, output, work }) {
  const tool = await needFfmpeg(), ctx = startContext(info, tool);
  const script = await writeGraph(ctx, work, 'thumb.txt', `[0:${info.stream ?? 'v:0'}]${[...ctx.pre, 'scale=260:148:force_original_aspect_ratio=increase', 'crop=260:148', 'format=yuvj420p'].join(',')}[v]`);
  await ffmpeg(ctx, ['-v', 'error', ...inputArgs(ctx, input), ...script, '-map', '[v]', '-frames:v', '1', '-update', '1', '-q:v', '4', output], { work });
}
export async function renderWave({ input, info, output, work }) {
  const tool = await needFfmpeg();
  await ffmpeg({ tool }, ['-v', 'error', '-y', '-nostdin', '-protocol_whitelist', 'file,pipe', '-i', input, '-filter_complex', `[0:${info.audio}]aformat=channel_layouts=mono,showwavespic=s=1600x80:colors=#808080:scale=sqrt`, '-frames:v', '1', '-update', '1', output], { work });
}

// A small copy any browser can show, for originals it can't (such as HEVC, MKV or TIFF).
export async function renderPreview({ input, info, output, work }) {
  const tool = await needFfmpeg();
  const ctx = startContext(info, tool);
  const k = Math.min(1, 1280 / Math.max(ctx.width, ctx.height));
  OPS.resize.build(ctx, { percent: k * 100 });
  const io = { work };
  if (info.kind === 'video') { ctx.out.level = 'light'; await encodeVideo(ctx, { ...info, bitrate: 8e6 }, input, output, io); }
  else { ctx.out.format = 'png'; await encodePhoto(ctx, input, output, io); }
}
