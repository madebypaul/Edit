// The local web page and the only thing that writes to projects. It listens on this
// computer only (127.0.0.1) and never contacts the internet.
import http from 'node:http';
import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { UserError, findFfmpeg } from './ffmpeg.mjs';
import { Project, HOME } from './project.mjs';
import { BUNDLED } from './font.mjs';

export const VERSION = JSON.parse(await fs.readFile(new URL('../.claude-plugin/plugin.json', import.meta.url))).version;
const PORT = Number(process.env.EDIT_PORT || 4820);
const WEB = fileURLToPath(new URL('./web/', import.meta.url));
const SAMPLE = fileURLToPath(new URL('./sample/coffee.jpg', import.meta.url));
const STATE = path.join(HOME, '.server.json');
const IDLE_MS = 60 * 60 * 1000;
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', otf: 'font/otf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };

let project = null, job = null, jobs = 0, lastUsed = Date.now(), port = PORT;
let queue = Promise.resolve();
const listeners = new Set();

const state = () => ({ version: VERSION, project: project?.summary() ?? null, busy: job?.status === 'working' ? { what: job.what, progress: job.progress } : null });
function announce() { const text = `data: ${JSON.stringify(state())}\n\n`; for (const res of listeners) res.write(text); }
const remember = () => fs.writeFile(STATE, JSON.stringify({ port, pid: process.pid, project: project?.data.id ?? null }));

// Edits run one at a time, in the order they were asked for.
const finished = new Map();
function start(what, task) {
  const mine = { id: ++jobs, what, status: 'waiting', progress: 0, abort: new AbortController() };
  finished.set(mine.id, mine);
  if (finished.size > 50) finished.delete(finished.keys().next().value);
  queue = queue.then(async () => {
    if (mine.abort.signal.aborted) { mine.status = 'failed'; mine.error = 'Cancelled.'; return; }
    job = mine; mine.status = 'working'; announce();
    let shown = 0;
    try {
      await task({ signal: mine.abort.signal, onProgress: (p) => { mine.progress = p; if (Date.now() - shown > 200) { shown = Date.now(); announce(); } } });
      mine.status = 'done';
    } catch (e) {
      mine.status = 'failed';
      mine.error = e.name === 'AbortError' ? 'Cancelled.' : e instanceof UserError ? e.message : `Something went wrong: ${e.message}`;
      if (!(e instanceof UserError) && e.name !== 'AbortError') console.error(e);
    }
    lastUsed = Date.now();
    announce();
  });
  return mine;
}

const need = () => { if (!project) throw new UserError('Open a photo or video first.'); return project; };
async function use(opened) { project = opened; await remember(); }

async function body(req) {
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 5e6) throw new UserError('That request is too large.'); }
  try { return text ? JSON.parse(text) : {}; } catch { throw new UserError("That isn't valid JSON."); }
}

const json = (res, code, data) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };

async function sendFile(req, res, file, { download, cache = 'no-cache' } = {}) {
  const stat = await fs.stat(file).catch(() => null);
  if (!stat) return json(res, 404, { error: 'That file is no longer there.' });
  const headers = { 'content-type': TYPES[path.extname(file).slice(1).toLowerCase()] ?? 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': cache };
  if (download) headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(download)}`;
  let start = 0, end = stat.size - 1, code = 200;
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = Number(range[1]); if (range[2]) end = Math.min(end, Number(range[2])); } else start = Math.max(0, stat.size - Number(range[2]));
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${stat.size}` }); return res.end(); }
    code = 206; headers['content-range'] = `bytes ${start}-${end}/${stat.size}`;
  }
  headers['content-length'] = end - start + 1;
  res.writeHead(code, headers);
  if (req.method === 'HEAD') return res.end();
  createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

const post = {
  '/api/open': async (req) => { const { path: file } = await body(req); return start('Opening', async () => use(await Project.open(path.resolve(String(file))))); },
  '/api/resume': async (req) => { const { id } = await body(req); return start('Opening', async () => { const known = await Project.load(id); if (!known) throw new UserError('That one is no longer there.'); await use(known); }); },
  '/api/frame': async (req) => { const { time } = await body(req); need(); return start('Saving the frame', async () => use(await need().frame(Number(time) || 0))); },
  '/api/sample': async () => start('Opening', async () => use(await Project.open(SAMPLE))),
  '/api/apply': async (req) => { const { ops } = await body(req); need(); return start('Editing', (io) => need().apply(ops, io)); },
  '/api/undo': async () => { need(); return start('Undoing', () => need().undo()); },
  '/api/redo': async () => { need(); return start('Redoing', () => need().redo()); },
  '/api/goto': async (req) => { const { n } = await body(req); need(); return start('Switching', () => need().goto(n)); },
};

async function handle(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('cross-origin-resource-policy', 'same-origin');
  // Refuse anything that comes from another website open in the same browser.
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
  const { host, origin } = req.headers;
  if (!hosts.includes(host) || (origin && !hosts.includes(origin.replace('http://', ''))) || (req.headers['sec-fetch-site'] === 'cross-site' && url.pathname !== '/')) return json(res, 403, { error: 'Refused.' });
  if (url.pathname !== '/api/health') lastUsed = Date.now();

  if (req.method === 'POST') {
    if (url.pathname === '/api/upload') {
      const opened = await Project.upload(url.searchParams.get('name') || 'untitled', req);
      return json(res, 200, { job: start('Opening', () => use(opened)).id });
    }
    if (url.pathname === '/api/cancel') { job?.abort.abort(); return json(res, 200, {}); }
    if (url.pathname === '/api/shutdown') { json(res, 200, {}); return void setTimeout(quit, 50); }
    if (post[url.pathname]) return json(res, 200, { job: (await post[url.pathname](req)).id });
    return json(res, 404, { error: 'Not found.' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed.' });

  if (url.pathname === '/api/health') return json(res, 200, { app: 'edit', version: VERSION, home: HOME, pid: process.pid, viewers: listeners.size });
  if (url.pathname === '/api/state') return json(res, 200, state());
  if (url.pathname === '/api/recent') return json(res, 200, await Project.recent());
  if (url.pathname === '/api/check') { const t = await findFfmpeg(); return json(res, 200, { ffmpeg: Boolean(t), text: Boolean(t?.text), video: Boolean(t?.video) }); }
  if (url.pathname.startsWith('/api/job/')) {
    const j = finished.get(Number(url.pathname.slice(9)));
    return j ? json(res, 200, { status: j.status, progress: j.progress, error: j.error, ...(j.status === 'done' && state()) }) : json(res, 404, { error: 'No such job.' });
  }
  if (url.pathname === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write(`data: ${JSON.stringify(state())}\n\n`);
    listeners.add(res);
    return void res.on('close', () => listeners.delete(res));
  }
  if (url.pathname.startsWith('/media/')) {
    const [, , id, n] = url.pathname.split('/').map(decodeURIComponent);
    const p = project?.data.id === id ? project : await Project.load(id);
    const version = p?.version(Number(n));
    if (!version) return json(res, 404, { error: 'No such version.' });
    const kind = ['preview', 'strip', 'wave', 'thumb'].find((k) => url.searchParams.has(k));
    if (kind === 'strip' && p.data.kind !== 'video' || kind === 'wave' && version.info.audio == null) return json(res, 404, { error: 'There is none.' });
    if (kind) return sendFile(req, res, await p.derived(kind, version.n));
    return sendFile(req, res, p.fileOf(version.n), { download: url.searchParams.has('download') && (version.n ? version.file : p.data.name + path.extname(version.file)) });
  }
  const page = { '/': 'index.html', '/app.js': 'app.js', '/style.css': 'style.css' }[url.pathname];
  if (page) {
    res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    return sendFile(req, res, path.join(WEB, page));
  }
  if (url.pathname === '/sample.jpg') return sendFile(req, res, SAMPLE);
  if (url.pathname === '/font.otf') return sendFile(req, res, BUNDLED);
  json(res, 404, { error: 'Not found.' });
}

async function quit() {
  job?.abort.abort();
  const saved = await fs.readFile(STATE, 'utf8').then(JSON.parse, () => null);
  if (saved?.pid === process.pid) await fs.writeFile(STATE, JSON.stringify({ project: saved.project }));
  process.exit(0);
}

const server = http.createServer((req, res) => handle(req, res).catch((e) => {
  if (!(e instanceof UserError)) console.error(e);
  if (res.headersSent) return res.destroy();
  json(res, e instanceof UserError ? 400 : 500, { error: e instanceof UserError ? e.message : `Something went wrong: ${e.message}` });
}));
server.requestTimeout = 0; // large videos can take a while to copy in

await fs.mkdir(HOME, { recursive: true });
project = await Project.load(await fs.readFile(STATE, 'utf8').then((t) => JSON.parse(t).project, () => null));
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < PORT + 20) server.listen(++port, '127.0.0.1'); else { console.error(e); process.exit(1); } });
server.on('listening', () => remember());
server.listen(port, '127.0.0.1');
process.on('SIGTERM', quit).on('SIGINT', quit);
setInterval(() => { if (!listeners.size && job?.status !== 'working' && Date.now() - lastUsed > IDLE_MS) quit(); }, 60000);
