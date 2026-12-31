#!/usr/bin/env node
// The command Claude runs. It starts the local page if needed and passes edits to it.
import fs from 'node:fs/promises';
import { openSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { findFfmpeg, installHint } from './ffmpeg.mjs';

const HOME = path.resolve(process.env.EDIT_HOME || path.join(os.homedir(), 'Edits'));
const VERSION = JSON.parse(await fs.readFile(new URL('../.claude-plugin/plugin.json', import.meta.url))).version;
const [command = 'help', ...rest] = process.argv.slice(2);
const flags = rest.filter((a) => a.startsWith('--')), args = rest.filter((a) => !a.startsWith('--'));
const print = (data) => console.log(JSON.stringify(data, null, 1));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = (message) => { print({ ok: false, error: message }); process.exit(1); };

async function running() {
  try {
    const { port } = JSON.parse(await fs.readFile(path.join(HOME, '.server.json'), 'utf8'));
    if (!port) return null;
    const url = `http://127.0.0.1:${port}`;
    const health = await (await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) })).json();
    return health.app === 'edit' && health.home === HOME ? { url, version: health.version, viewers: health.viewers } : null;
  } catch { return null; }
}

async function server() {
  let live = await running();
  if (live && live.version !== VERSION) { // left over from an older copy of the plugin
    await fetch(`${live.url}/api/shutdown`, { method: 'POST' }).catch(() => {});
    await sleep(500);
    live = null;
  }
  if (live) return live.url;
  await fs.mkdir(HOME, { recursive: true });
  const log = openSync(path.join(HOME, '.server.log'), 'a');
  spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], { detached: true, stdio: ['ignore', log, log], windowsHide: true, env: process.env }).unref();
  for (let i = 0; i < 80; i++) { await sleep(100); live = await running(); if (live) return live.url; }
  stop(`The editing page didn't start. Details are in ${path.join(HOME, '.server.log')}`);
}

async function call(url, route, data) {
  const res = await fetch(url + route, data === undefined ? {} : { method: 'POST', body: JSON.stringify(data) });
  const reply = await res.json();
  if (!res.ok) stop(reply.error);
  return reply;
}

async function act(route, data = {}) {
  const url = await server();
  const { job } = await call(url, route, data);
  for (;;) {
    const j = await call(url, `/api/job/${job}`);
    if (j.status === 'failed') stop(j.error);
    if (j.status === 'done') return report(url, j.project);
    await sleep(150);
  }
}

function report(url, project) {
  if (!project) return print({ ok: true, page: url, project: null });
  const show = ({ n, label, width, height, duration, sound, size, file, warnings }) => ({ version: n, label, size: `${width}x${height}`, ...(duration && { seconds: Number(duration.toFixed(2)), sound }), MB: Number((size / 1e6).toFixed(2)), file, ...(warnings?.length && { warnings }) });
  print({ ok: true, page: url, kind: project.kind, current: show(project.versions.find((v) => v.n === project.current)), history: project.versions.map((v) => `${v.n === project.current ? '> ' : ''}${v.n}: ${v.label}`) });
}

// Names that differ only by an invisible character (macOS screenshots do this) still match.
async function locate(given) {
  const file = path.resolve(given.replace(/^~(?=[/\\]|$)/, os.homedir()));
  if (await fs.stat(file).catch(() => null)) return file;
  const plain = (s) => s.normalize('NFC').replace(/\s/gu, ' ');
  const match = (await fs.readdir(path.dirname(file)).catch(() => [])).find((f) => plain(f) === plain(path.basename(file)));
  return match ? path.join(path.dirname(file), match) : stop(`I can't find a file at ${file}`);
}

function browse(url) {
  const [cmd, argv] = { darwin: ['open', [url]], win32: ['cmd', ['/c', 'start', '', url]] }[process.platform] ?? ['xdg-open', [url]];
  spawn(cmd, argv, { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
}

async function lacking() {
  const t = await findFfmpeg();
  return !t ? ['ffmpeg'] : [!t.video && 'MP4 video support in ffmpeg', !t.text && 'text drawing in ffmpeg'].filter(Boolean);
}

async function readInput() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

// Reads edits written as words: trim start=10 vertical mode=blur text text="Hello there"
function readWords(words) {
  const ops = [];
  for (const word of words) {
    const m = word.match(/^([A-Za-z]+)=([\s\S]*)$/);
    if (!m) { ops.push({ op: word }); continue; }
    if (!ops.length) stop(`Start with the name of an edit, before ${word}`);
    const [, key, raw] = m;
    ops.at(-1)[key] = key === 'text' ? raw.replace(/\\n/g, '\n') : /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : raw === 'true' ? true : raw === 'false' ? false : raw;
  }
  return ops;
}

switch (command) {
  case 'check': {
    const t = await findFfmpeg(), missing = await lacking();
    print({ ok: !missing.length, system: `${process.platform} ${process.arch}`, node: process.version, ffmpeg: t?.version ?? null, missing, ...(missing.length && { install: installHint() }) });
    break;
  }
  case 'page': case 'sample': case 'open': {
    if (command === 'open' && !args[0]) stop('Give me the path of a photo or video.');
    const file = command === 'open' && (await locate(args.join(' ')));
    const url = await server();
    // Open the page first, so there is something to look at straight away. One tab is enough.
    if (!flags.includes('--no-browser') && !(await running())?.viewers) browse(url);
    if (command === 'page') {
      const missing = await lacking();
      if (missing.length) { print({ ok: true, page: url, missing, install: installHint() }); break; }
    }
    if (file) await act('/api/open', { path: file });
    else if (command === 'sample') await act('/api/sample');
    else report(url, (await call(url, '/api/state')).project);
    break;
  }
  case 'apply': {
    let ops;
    if (rest.length) ops = readWords(rest);
    else try { ops = [].concat(JSON.parse(await readInput())); } catch (e) { stop(`The edits aren't valid JSON: ${e.message}`); }
    for (const op of ops) if (op?.op === 'captions' && op.file) { op.text = await fs.readFile(await locate(op.file), 'utf8'); delete op.file; }
    await act('/api/apply', { ops });
    break;
  }
  case 'undo': case 'redo': await act(`/api/${command}`); break;
  case 'frame': await act('/api/frame', { time: Number(args[0] ?? 0) }); break;
  case 'goto': await act('/api/goto', { n: Number(args[0]) }); break;
  case 'status': { const url = await server(); report(url, (await call(url, '/api/state')).project); break; }
  case 'stop': { const live = await running(); if (live) await fetch(`${live.url}/api/shutdown`, { method: 'POST' }); print({ ok: true, stopped: Boolean(live) }); break; }
  default: stop('Commands: check, open <file>, sample, page, apply, undo, redo, goto <n>, frame <seconds>, status, stop.');
}
