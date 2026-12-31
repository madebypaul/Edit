// Makes sample files, edits them through the real command, and measures the results.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

export const CLI = fileURLToPath(new URL('../app/edit.mjs', import.meta.url));
export const SAMPLE = fileURLToPath(new URL('../app/sample/coffee.jpg', import.meta.url));
export const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'edit-test-'));
export const env = { ...process.env, EDIT_HOME: path.join(dir, 'Edits'), EDIT_PORT: String(5200 + (process.pid % 400) * 25) };
export const at = (name) => path.join(dir, name);

export const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
export const edit = (args, input = '') => JSON.parse(spawnSync(process.execPath, [CLI, ...args], { env, input, encoding: 'utf8' }).stdout);
export const open = (name) => { const r = edit(['open', at(name), '--no-browser']); assert.ok(r.ok, r.error); return r; };
export const apply = (...ops) => { const r = edit(['apply'], JSON.stringify(ops)); assert.ok(r.ok, r.error); return r.current; };
export const refuse = (...ops) => { const r = edit(['apply'], JSON.stringify(ops)); assert.equal(r.ok, false, 'should have been refused'); return r.error; };
export const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// Average color of an area, as [r, g, b].
export const color = (file, { x = 0, y = 0, w = 0, h = 0, t = 0 } = {}) => {
  const raw = execFileSync('ffmpeg', ['-v', 'error', ...(t ? ['-ss', String(t)] : []), '-i', file, '-frames:v', '1', '-vf', `scale=flags=accurate_rnd+full_chroma_int,format=rgb24${w ? `,crop=${w}:${h}:${x}:${y}` : ''}`, '-f', 'rawvideo', '-'], { maxBuffer: 1e8 });
  const total = [0, 0, 0];
  raw.forEach((v, i) => { total[i % 3] += v; });
  return total.map((v) => Math.round((v * 3) / raw.length));
};
export const near = (got, want, by = 12) => assert.ok(got.every((v, i) => Math.abs(v - want[i]) <= by), `${got} is not close to ${want}`);

before(() => {
  // 12 seconds, red then green then blue, 4 seconds each. The sound is a tone with silence from 4 to 8.
  ff('-f', 'lavfi', '-i', 'color=red:s=1280x720:r=30:d=4,format=rgb24', '-f', 'lavfi', '-i', 'color=lime:s=1280x720:r=30:d=4,format=rgb24', '-f', 'lavfi', '-i', 'color=blue:s=1280x720:r=30:d=4,format=rgb24', '-f', 'lavfi', '-i', "aevalsrc='0.5*sin(440*2*PI*t)*(1-between(t,4,8))':d=12",
    '-filter_complex', '[0][1][2]concat=n=3,scale=out_color_matrix=bt709,format=yuv420p,setparams=colorspace=bt709[v]', '-map', '[v]', '-map', '3', '-colorspace', 'bt709', at('My clip.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=3', '-pix_fmt', 'yuv420p', at('mute.mp4'));
  ff('-f', 'lavfi', '-i', 'color=0x4080c0:s=400x300,format=rgb24,lutrgb=r=64:g=128:b=192', '-frames:v', '1', at('flat.png'));
  ff('-f', 'lavfi', '-i', 'color=red@0:s=200x100,format=rgba', '-frames:v', '1', at('clear.png'));
  ff('-f', 'lavfi', '-i', 'sine=d=1', at('song.wav'));
  fs.writeFileSync(at('notes.jpg'), 'this is not a photo');
  fs.copyFileSync(SAMPLE, at('photo.jpg'));
});
after(() => { edit(['stop']); fs.rmSync(dir, { recursive: true, force: true }); });
