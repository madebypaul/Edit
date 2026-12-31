// Run with: node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { at, ff, edit, open, apply, refuse, color, near } from './_helpers.mjs';

test('compress makes a smaller file, and a target size is respected', () => {
  open('mute.mp4');
  const start = edit(['status']).current;
  assert.ok(apply({ op: 'compress', level: 'strong' }).MB < start.MB);
  edit(['goto', '0']);
  const now = apply({ op: 'compress', targetMB: 0.2 });
  assert.ok(fs.statSync(now.file).size <= 200000);
  assert.match(refuse({ op: 'compress', targetMB: 0.01 }), /too small/);
});

test('timed text and captions appear only when they should', () => {
  open('My clip.mp4'); edit(['goto', '0']);
  const area = { x: 600, y: 635, w: 80, h: 40 };
  const now = apply({ op: 'captions', text: "1\n00:00:01,000 --> 00:00:02,000\nIt's 100% \"fine\": [ok]; a\\b, {x}\n\n2\n00:00:05,000 --> 00:00:06,000\nZweite Zeile — grüß dich" });
  near(color(now.file, { ...area, t: 0.5 }), [255, 0, 0]); near(color(now.file, { ...area, t: 3 }), [255, 0, 0]);
  assert.ok(color(now.file, { ...area, t: 1.5 })[0] < 225);
  assert.ok(color(now.file, { ...area, t: 5.5 })[1] < 225);
  assert.match(refuse({ op: 'captions', text: '0:20 - 0:22 Too late' }), /only 0:12/);
});

test('hundreds of cuts and captions still render', () => {
  open('My clip.mp4'); edit(['goto', '0']);
  const text = Array.from({ length: 400 }, (_, i) => `${(i * 0.03).toFixed(2)} - ${(i * 0.03 + 0.03).toFixed(2)} Caption ${i}`).join('\n');
  assert.ok(apply({ op: 'captions', text }).file);
  ff('-f', 'lavfi', '-i', "aevalsrc='0.5*sin(440*2*PI*t)*lt(mod(t,1),0.5)':d=300", '-f', 'lavfi', '-i', 'testsrc2=s=160x90:r=10:d=300', '-pix_fmt', 'yuv420p', at('gaps.mp4'));
  open('gaps.mp4');
  const now = apply({ op: 'silence', min: 0.3, pad: 0 });
  assert.ok(Math.abs(now.seconds - 150) < 2, `${now.seconds}s`);
  const streams = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-of', 'json', '-show_entries', 'stream=duration', now.file])).streams;
  assert.ok(Math.abs(streams[0].duration - streams[1].duration) < 0.15, JSON.stringify(streams));
});

test('phone video: sideways flag, odd size and uneven frame times', () => {
  ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=2', '-pix_fmt', 'yuv420p', at('flat-video.mp4'));
  ff('-display_rotation', '90', '-i', at('flat-video.mp4'), '-c', 'copy', at('turned.mp4'));
  assert.equal(open('turned.mp4').current.size, '360x640');
  assert.equal(apply({ op: 'resize', percent: 50 }).size, '180x320');
  ff('-f', 'lavfi', '-i', 'testsrc2=s=321x241:r=30:d=2', '-pix_fmt', 'yuv444p', at('odd.mkv'));
  open('odd.mkv');
  assert.equal(apply({ op: 'speed', factor: 2 }).size, '320x240');
  edit(['goto', '0']);
  assert.equal(apply({ op: 'vertical', mode: 'blur' }).size, '720x1280');
  assert.equal(apply({ op: 'text', text: 'On top' }).size, '720x1280');
});

test('HDR video is converted', () => {
  ff('-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=30:d=1', '-c:v', 'libx265', '-x265-params', 'log-level=error', '-pix_fmt', 'yuv420p10le', '-color_trc', 'arib-std-b67', '-color_primaries', 'bt2020', '-colorspace', 'bt2020nc', at('hdr.mp4'));
  open('hdr.mp4');
  const now = apply({ op: 'speed', factor: 2 });
  assert.match(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=color_transfer,pix_fmt', now.file], { encoding: 'utf8' }), /yuv420p[\s\S]*bt709/);
});

test('vertical keeps the part that was picked', () => {
  ff('-f', 'lavfi', '-i', 'color=red:s=640x360:d=1,format=rgb24', '-f', 'lavfi', '-i', 'color=blue:s=640x360:d=1,format=rgb24', '-filter_complex', 'hstack,format=yuv420p', at('halves.mp4'));
  open('halves.mp4');
  const left = color(apply({ op: 'vertical', focus: 10 }).file); assert.ok(left[0] > 200 && left[2] < 40, `${left}`);
  edit(['undo']);
  const right = color(apply({ op: 'vertical', focus: 90 }).file); assert.ok(right[2] > 200 && right[0] < 40, `${right}`);
});

test('edits written as words, the way Claude sends them', () => {
  open('mute.mp4'); edit(['goto', '0']);
  const r = edit(['apply', 'trim', 'start=1', 'end=-0:01', 'text', "text=It's 100% = fine\\nTwo", 'position=top', 'background=true', 'crop', 'aspect=1:1']);
  assert.ok(r.ok, r.error);
  assert.equal(r.current.size, '360x360');
  assert.ok(Math.abs(r.current.seconds - 1) < 0.1);
  assert.match(edit(['apply', 'start=1']).error, /name of an edit/);
});
