// Run with: node --test test/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { at, edit, open, apply, refuse, hash, color, near } from './_helpers.mjs';

test('trim the first 10 seconds and make it vertical, leaving the original alone', () => {
  const was = hash(at('My clip.mp4'));
  open('My clip.mp4');
  const now = apply({ op: 'trim', start: 10 }, { op: 'vertical' });
  assert.equal(now.size, '1080x1920');
  assert.ok(Math.abs(now.seconds - 2) < 0.1, `${now.seconds}s`);
  near(color(now.file), [0, 0, 255]);
  assert.equal(hash(at('My clip.mp4')), was);
});

test('undo, redo and going back never delete a version', () => {
  const v1 = open('My clip.mp4');
  assert.equal(v1.current.version, 1, 'reopening the same file continues where it was');
  assert.equal(edit(['undo']).current.version, 0);
  assert.match(edit(['undo']).error, /nothing to undo/);
  assert.equal(edit(['redo']).current.version, 1);
  edit(['goto', '0']);
  assert.equal(apply({ op: 'rotate', degrees: 90 }).version, 2);
  assert.ok(fs.existsSync(v1.current.file));
  assert.equal(edit(['goto', '0']).history.length, 3);
});

test('cut the middle out, with picture and sound still in step', () => {
  edit(['goto', '0']);
  const now = apply({ op: 'cut', start: '0:04', end: '0:08' });
  assert.ok(Math.abs(now.seconds - 8) < 0.1, `${now.seconds}s`);
  near(color(now.file, { t: 3.8 }), [255, 0, 0]); near(color(now.file, { t: 4.2 }), [0, 0, 255]);
});

test('cutting the end off does not freeze the last frame', () => {
  edit(['goto', '0']);
  const now = apply({ op: 'cut', start: 6, end: 12 });
  assert.ok(Math.abs(now.seconds - 6) < 0.1, `${now.seconds}s`);
});

test('cut silences', () => {
  edit(['goto', '0']);
  const now = apply({ op: 'silence' });
  assert.ok(Math.abs(now.seconds - 8.2) < 0.2, `${now.seconds}s`);
  assert.match(refuse({ op: 'silence' }), /no silences/);
});

test('speed up and slow down', () => {
  edit(['goto', '0']);
  assert.ok(Math.abs(apply({ op: 'speed', factor: 4 }).seconds - 3) < 0.1);
  assert.ok(Math.abs(apply({ op: 'speed', factor: 0.25 }).seconds - 12) < 0.2);
});

test('edits stack in order: trim after speed uses the new timing', () => {
  edit(['goto', '0']);
  apply({ op: 'speed', factor: 2 });
  const now = apply({ op: 'trim', start: 4, end: -0.5 });
  assert.ok(Math.abs(now.seconds - 1.5) < 0.1, `${now.seconds}s`);
  near(color(now.file), [0, 0, 255]);
});
