// Run with: node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { SAMPLE, at, ff, edit, open, apply, refuse, color, near } from './_helpers.mjs';

test('colors survive an edit that should not change them', () => {
  open('My clip.mp4'); edit(['goto', '0']);
  near(color(apply({ op: 'resize', percent: 50 }).file, { t: 1 }), [255, 0, 0], 4);
  near(color(apply({ op: 'adjust', contrast: 1 }).file, { t: 5 }), [0, 255, 0], 6);
  open('flat.png');
  near(color(apply({ op: 'convert', format: 'jpg' }).file), [64, 128, 192], 3);
});

test('photo brightness, contrast, saturation and warmth do the documented maths', () => {
  open('flat.png'); edit(['goto', '0']);
  const gamma = (v, e) => 255 * (v / 255) ** e;
  near(color(apply({ op: 'adjust', brightness: 50 }).file), [64, 128, 192].map((v) => gamma(v, 2 ** -0.5)), 2);
  edit(['undo']);
  const grey = 0.2126 * 64 + 0.7152 * 128 + 0.0722 * 192;
  near(color(apply({ op: 'adjust', saturation: -100 }).file), [grey, grey, grey], 2);
  edit(['undo']);
  near(color(apply({ op: 'adjust', warmth: 50 }).file), [64 * 1.1, 128, 192 * 0.9], 2);
});

test('photo crop, resize, rotate, convert and text', () => {
  open('photo.jpg');
  assert.equal(apply({ op: 'crop', aspect: '1:1', focus: 'left' }).size, '400x400');
  assert.equal(apply({ op: 'resize', width: 200 }).size, '200x200');
  edit(['goto', '0']);
  assert.equal(apply({ op: 'rotate', degrees: -90 }).size, '400x600');
  assert.match(apply({ op: 'convert', format: 'webp' }).file, /photo-v\d+\.webp$/);
  assert.ok(apply({ op: 'text', text: 'Hello\nthere', position: 'top', background: true }).file);
  assert.ok(apply({ op: 'text', text: 'Привет, κόσμε' }).file);
  assert.match(refuse({ op: 'text', text: 'Party 🎉' }), /🎉/);
  assert.match(refuse({ op: 'text', text: 'Love ❤️' }), /❤️/);
  edit(['goto', '0']);
  assert.ok(fs.statSync(apply({ op: 'compress', targetMB: 0.03 }).file).size <= 30000);
});

test('sideways phone photos come out upright, once', () => {
  const jpeg = fs.readFileSync(SAMPLE);
  const exif = Buffer.from('ffe1002245786966000049492a00080000000100120103000100000006000000' + '00000000', 'hex');
  fs.writeFileSync(at('phone.jpg'), Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]));
  assert.equal(open('phone.jpg').current.size, '400x600');
  const now = apply({ op: 'adjust', brightness: 1 });
  assert.equal(now.size, '400x600');
  assert.ok(!fs.readFileSync(now.file).includes('Exif'));
  // The dark corner starts top left and has to end up top right.
  near(color(now.file, { x: 340, y: 10, w: 50, h: 50 }), [32, 21, 12]);
});

test('see-through areas stay clear in PNG and turn white in JPG', () => {
  open('clear.png');
  const png = apply({ op: 'adjust', brightness: 10 });
  const pixel = execFileSync('ffmpeg', ['-v', 'error', '-i', png.file, '-vf', 'crop=1:1,format=rgba', '-f', 'rawvideo', '-']);
  assert.equal(pixel[3], 0);
  near(color(apply({ op: 'convert', format: 'jpg' }).file), [255, 255, 255], 2);
});

test('impossible requests are refused in plain words and save nothing', () => {
  open('photo.jpg');
  const count = edit(['status']).history.length;
  assert.match(refuse({ op: 'remove-background' }), /don't have an edit called/);
  assert.match(refuse({ op: 'trim', start: 1 }), /only works on videos/);
  assert.match(refuse({ op: 'adjust', sharpness: 5 }), /no setting called sharpness/);
  assert.match(refuse({ op: 'rotate', degrees: 45 }), /90, 180 or 270/);
  assert.match(refuse({ op: 'crop', x: 500, y: 0, width: 300, height: 100 }), /outside the picture/);
  assert.equal(edit(['status']).history.length, count);
  open('mute.mp4');
  assert.match(refuse({ op: 'silence' }), /no sound/);
  assert.match(refuse({ op: 'trim', start: 99 }), /only 0:03/);
  assert.match(refuse({ op: 'convert', format: 'jpg' }), /MP4/);
  assert.match(edit(['open', at('notes.jpg'), '--no-browser']).error, /isn't a photo or video/);
  assert.match(edit(['open', at('song.wav'), '--no-browser']).error, /sound file/);
  assert.match(edit(['open', at('gone.jpg'), '--no-browser']).error, /can't find/);
});

test('fix corrects dark, tinted, quiet files and leaves good ones alone', () => {
  ff('-i', SAMPLE, '-vf', "lutrgb=r='val*0.35':g='val*0.35':b='val*0.35'", at('dark.png'));
  open('dark.png');
  const before = color(at('dark.png')), now = apply({ op: 'fix' });
  assert.match(now.label, /brighter/);
  assert.ok(color(now.file)[0] > before[0] * 1.4);
  open('photo.jpg'); edit(['goto', '0']);
  assert.match(refuse({ op: 'fix' }), /already look balanced/);
  open('flat.png'); edit(['goto', '0']);
  assert.match(refuse({ op: 'fix' }), /already look balanced/);
  ff('-i', at('My clip.mp4'), '-c:v', 'copy', '-af', 'volume=-24dB', at('quiet.mp4'));
  open('quiet.mp4');
  const loud = apply({ op: 'fix' });
  assert.match(loud.label, /louder/);
  const level = (f) => Number(spawnSync('ffmpeg', ['-i', f, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.match(/max_volume: (-?[\d.]+)/)[1]);
  assert.ok(level(loud.file) > level(at('quiet.mp4')) + 8 && level(loud.file) < 0);
});

test('exports have the exact size, and do not stack', () => {
  open('photo.jpg'); edit(['goto', '0']);
  for (const [place, size] of [['youtube', '1920x1080'], ['tiktok', '1080x1920'], ['instagram', '1080x1350'], ['square', '1080x1080']]) assert.equal(apply({ op: 'export', for: place, mode: 'blur' }).size, size);
  const thumb = apply({ op: 'export', for: 'thumbnail' });
  assert.equal(thumb.size, '1280x720'); assert.match(thumb.file, /jpg$/); assert.ok(thumb.MB < 2);
  near(color(thumb.file, { x: 600, y: 340, w: 80, h: 40 }), color(SAMPLE, { x: 281, y: 191, w: 38, h: 19 }), 12);
  open('mute.mp4'); edit(['goto', '0']);
  assert.equal(apply({ op: 'export', for: 'tiktok' }).size, '1080x1920');
  assert.match(refuse({ op: 'export', for: 'thumbnail' }), /picture/);
  assert.match(refuse({ op: 'export' }), /youtube, tiktok/);
});

test('sound can be muted or turned up, and a frame becomes a photo', () => {
  open('My clip.mp4'); edit(['goto', '0']);
  assert.equal(apply({ op: 'sound', volume: 0 }).sound, false);
  assert.match(refuse({ op: 'sound', volume: 50 }), /no sound/);
  edit(['goto', '0']);
  assert.equal(apply({ op: 'sound', volume: 200 }).sound, true);
  edit(['goto', '0']);
  const photo = edit(['frame', '9']);
  assert.equal(photo.kind, 'photo'); assert.equal(photo.current.size, '1280x720');
  near(color(photo.current.file), [0, 0, 255]);
});

test('text goes where it was dragged, and stays inside the picture', () => {
  open('flat.png'); edit(['goto', '0']);
  const ink = (box, file) => color(file, box)[0] > 80; // white text on a blue picture
  const now = apply({ op: 'text', text: 'HHHH', x: 75, y: 25, size: 12 }).file;
  assert.ok(ink({ x: 260, y: 60, w: 80, h: 30 }, now));
  assert.ok(!ink({ x: 0, y: 150, w: 400, h: 150 }, now) && !ink({ x: 0, y: 0, w: 200, h: 150 }, now));
  edit(['undo']);
  const corner = apply({ op: 'text', text: 'HHHH', x: 100, y: 100, size: 12 }).file;
  assert.ok(ink({ x: 300, y: 255, w: 100, h: 45 }, corner));
  assert.match(refuse({ op: 'text', text: 'Hi', x: 140 }), /between 0 and 100/);
});

test('timeline pictures are made for videos only', async () => {
  const { page } = open('My clip.mp4');
  const get = async (what) => { const r = await fetch(`${page}/media/${what}`); return [r.status, (await r.arrayBuffer()).byteLength]; };
  for (const kind of ['strip', 'wave']) { const [status, size] = await get(`My%20clip/0?${kind}`); assert.equal(status, 200); assert.ok(size > 300); }
  assert.equal((await get('mute/0?wave'))[0], 404);
  assert.equal((await get('photo/0?strip'))[0], 404);
});

test('the built-in sample opens and takes an edit', () => {
  assert.equal(edit(['sample', '--no-browser']).current.size, '600x400');
  assert.equal(apply({ op: 'adjust', brightness: 20 }).version, 1);
});

test('other websites cannot reach the page', async () => {
  const { page } = edit(['status']);
  const status = (headers, method = 'GET') => new Promise((done) => http.request(`${page}/api/state`, { method, headers }, (r) => { r.resume(); done(r.statusCode); }).end());
  assert.equal(await status({}), 200);
  assert.equal(await status({ host: 'evil.example' }), 403);
  assert.equal(await status({ origin: 'https://evil.example' }, 'POST'), 403);
  assert.equal(await status({ 'sec-fetch-site': 'cross-site' }), 403);
});
