// A project is a folder holding a copy of the original, every version, and project.json.
// Versions are only ever added. Undo just moves a pointer.
import fs from 'node:fs/promises';
import { constants, createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import os from 'node:os';
import { UserError } from './ffmpeg.mjs';
import { prepare } from './media.mjs';
import { render, renderPreview, renderStrip, renderWave, renderFrame, renderThumb } from './render.mjs';

export const HOME = path.resolve(process.env.EDIT_HOME || path.join(os.homedir(), 'Edits'));

const cleanName = (name) => path.parse(name).name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.()-]+/gu, '-').replace(/^[-. ]+|[-. ]+$/g, '').slice(0, 60) || 'untitled';
const exists = (p) => fs.access(p).then(() => true, () => false);

export class Project {
  constructor(dir, data) { this.dir = dir; this.data = data; this.made = new Map(); }

  static async load(id) {
    if (!id || id !== path.basename(id)) return null;
    const dir = path.join(HOME, id);
    try { return new Project(dir, JSON.parse(await fs.readFile(path.join(dir, 'project.json'), 'utf8'))); } catch { return null; }
  }

  static async create(name, fill, source) {
    const clean = cleanName(name), ext = path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    await fs.mkdir(HOME, { recursive: true });
    let id = clean;
    for (let i = 2; ; i++) {
      try { await fs.mkdir(path.join(HOME, id)); break; } catch (e) { if (e.code !== 'EEXIST') throw e; id = `${clean} ${i}`; }
    }
    const dir = path.join(HOME, id), original = `original${ext}`;
    try {
      await fill(path.join(dir, original));
      const { base, info } = await prepare(dir, original);
      await fs.chmod(path.join(dir, original), 0o444);
      const project = new Project(dir, {
        id, name: clean, kind: info.kind, source, base, info, current: 0,
        versions: [{ n: 0, file: original, label: 'Original', ops: [], parent: null, info: { ...info, size: (await fs.stat(path.join(dir, original))).size } }],
      });
      await project.save();
      return project;
    } catch (e) { await fs.rm(dir, { recursive: true, force: true }); throw e; }
  }

  // Opening the same unchanged file again picks up where it was left.
  static async open(file) {
    const stat = await fs.stat(file).catch(() => null);
    if (!stat) throw new UserError(`I can't find a file at ${file}`);
    if (!stat.isFile()) throw new UserError(`${file} is a folder, not a photo or video.`);
    const source = { path: file, size: stat.size, modified: stat.mtimeMs };
    for (const id of await fs.readdir(HOME).catch(() => [])) {
      const known = await Project.load(id);
      const s = known?.data.source;
      if (s && s.path === file && s.size === stat.size && s.modified === stat.mtimeMs) return known;
    }
    return Project.create(path.basename(file), (to) => fs.copyFile(file, to, constants.COPYFILE_FICLONE), source);
  }

  // Everything opened before, newest first.
  static async recent() {
    const found = [];
    for (const id of await fs.readdir(HOME).catch(() => [])) {
      const stat = await fs.stat(path.join(HOME, id, 'project.json')).catch(() => null);
      if (stat) found.push([stat.mtimeMs, id]);
    }
    const projects = await Promise.all(found.sort((a, b) => b[0] - a[0]).slice(0, 8).map(([, id]) => Project.load(id)));
    return projects.filter(Boolean).map(({ data }) => ({ id: data.id, name: data.name, kind: data.kind, current: data.current }));
  }

  // Saves one moment of a video as a new photo.
  frame(time) {
    if (this.data.kind !== 'video') throw new UserError('This is already a photo.');
    return Project.create(`${this.data.name} frame.png`, (to) => this.withWork((work) => renderFrame({ input: this.fileOf(this.data.current), info: this.version().info, time, output: to, work })), null);
  }

  static upload(name, stream) {
    return Project.create(name, (to) => pipeline(stream, createWriteStream(to)), null);
  }

  async save() {
    const file = path.join(this.dir, 'project.json');
    await fs.writeFile(`${file}.tmp`, JSON.stringify(this.data, null, 2));
    await fs.rename(`${file}.tmp`, file);
  }

  version(n = this.data.current) { return this.data.versions.find((v) => v.n === n); }
  fileOf(n) { const v = this.version(n); return v && path.join(this.dir, v.file); }

  async withWork(task) {
    const work = await fs.mkdtemp(path.join(this.dir, '.working-'));
    try { return await task(work); } finally { await fs.rm(work, { recursive: true, force: true }); }
  }

  async apply(added, { signal, onProgress } = {}) {
    if (!Array.isArray(added) || !added.length) throw new UserError('No edits were given.');
    const { data } = this, from = this.version();
    return this.withWork(async (work) => {
      // Exporting for one place, then another, starts from the same edit rather than stacking.
      const last = from.ops.at(-1)?.op === 'export' && added[0]?.op === 'export';
      const { ops, label, output, result, warnings } = await render({ input: path.join(this.dir, data.base), info: data.info, done: last ? from.ops.slice(0, -1) : from.ops, added, work, signal, onProgress });
      const n = data.versions.at(-1).n + 1;
      const file = `${data.name}-v${n}${path.extname(output)}`;
      if (await exists(path.join(this.dir, file))) throw new UserError(`${file} already exists, so I stopped rather than replace it.`);
      await fs.rename(output, path.join(this.dir, file));
      if (added.some((o) => o.op === 'compress') && result.size >= from.info.size) warnings.push('This came out no smaller than before. The file was already well compressed.');
      data.versions.push({ n, file, label, ops, parent: from.n, info: result, warnings, created: new Date().toISOString() });
      data.current = n;
      await this.save();
    });
  }

  async goto(n) {
    if (!this.version(n)) throw new UserError(`There is no version ${n}.`);
    this.data.current = n;
    await this.save();
  }

  undo() {
    const { parent } = this.version();
    if (parent === null) throw new UserError('This is the original. There is nothing to undo.');
    return this.goto(parent);
  }

  get redoTarget() { return this.data.versions.filter((v) => v.parent === this.data.current).at(-1)?.n ?? null; }
  redo() {
    if (this.redoTarget === null) throw new UserError('There is nothing to redo.');
    return this.goto(this.redoTarget);
  }

  // Made on demand and kept: a playable copy for files the browser can't show, and the timeline pictures.
  derived(kind, n) {
    const type = { preview: this.data.kind === 'video' ? 'mp4' : 'png', strip: 'jpg', wave: 'png', thumb: 'jpg' }[kind];
    const name = `.${kind}-${n}.${type}`, file = path.join(this.dir, name);
    if (!this.made.has(name)) {
      const make = (async () => {
        if (await exists(file)) return file;
        await this.withWork(async (work) => {
          const output = path.join(work, name.slice(1)), info = n ? this.version(n).info : this.data.info;
          const input = !n && (kind === 'preview' || kind === 'thumb') ? path.join(this.dir, this.data.base) : this.fileOf(n);
          await { preview: renderPreview, strip: renderStrip, wave: renderWave, thumb: renderThumb }[kind]({ input, info, output, work });
          await fs.rename(output, file);
        });
        return file;
      })();
      make.catch(() => this.made.delete(name));
      this.made.set(name, make);
    }
    return this.made.get(name);
  }

  summary() {
    const { id, name, kind, versions, current, source } = this.data;
    const timing = ['trim', 'cut', 'silence', 'speed']; // lets the page line up before and after
    const brief = ({ n, file, label, parent, info, warnings, ops }) => ({ n, timing: ops.filter((o) => timing.includes(o.op)), file: path.join(this.dir, file), label, parent, width: info.width, height: info.height, duration: info.duration, sound: info.audio != null, size: info.size, format: path.extname(file).slice(1), warnings });
    return { id, name, kind, folder: this.dir, original: source?.path ?? null, current, canUndo: this.version().parent !== null, canRedo: this.redoTarget !== null, versions: versions.map(brief) };
  }
}
