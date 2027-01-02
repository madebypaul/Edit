import { doc, pics, fresh, make, clamp, size, outer, matrix, apply, upright, itemMatrix, reach, touches, paint, finish, findPatch, forget, toneOf, zoomFor, FONTS, MOST, blurred } from './engine.js';
import { TONES, LOOKS, flat, applyTone, autoTone } from './tone.js';
import { understand, IDEAS } from './say.js';
import { ICONS } from './icons.js';

const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const icon = n => { const s = el('span', { className: 'i', innerHTML: ICONS[n] || '' }); s.ariaHidden = 'true'; return s; };
const btn = (label, act, { i, cls = '', title } = {}) => { const b = el('button', { type: 'button', className: cls, onclick: act }); if (i) b.append(icon(i)); if (label) b.append(label); if (title || !label) { b.title = title || ''; b.ariaLabel = title || label; } return b; };
const view = $('view'), over = $('over'), stage = $('stage'), panel = $('panel');
const S = () => doc.S;
let tool = 'looks', sel = null, past = [], now = 0, drag = null, z = 1, pan = [0, 0], compare = false, brush = { pen: 6, blur: 14, erase: 8, mask: 10, light: 16 }, lit = '', litOff = false, pen = { shape: 'Pen', color: '#ff4f1f', fill: false }, blurStyle = 'Soft', maskMode = '', ratio = '', guides = [], space = false, busy = 0;

// ---- Little helpers
let noteTimer; const note = (t, stay) => { $('note').textContent = t; $('note').classList.toggle('on', !!t); clearTimeout(noteTimer); if (t && !stay) noteTimer = setTimeout(() => note(''), 3800); };
const real = s => ({ ...s, items: s.items.filter(o => o.type === 'text' ? o.text.trim() : o.type === 'fix' ? o.from : o.type === 'light' ? o.strokes.length : true) });
const keep = () => { const j = JSON.stringify(real(S())); if (j !== past[now]) { past.length = ++now; past[now] = j; if (past.length > 120) { past.shift(); now--; } } marks(); store(); };
const step = n => { if (drag) return; const j = JSON.stringify(real(S())); if (n < 0 && j !== past[now]) keep(); if (past[now + n] === undefined) return; now += n; const id = sel && sel.id; doc.S = JSON.parse(past[now]); sel = S().items.find(o => o.id === id) || null; render(); marks(); store(); };
const marks = () => { $('undo').disabled = now < 1; $('redo').disabled = now >= past.length - 1; };
let made = 0; const uid = () => `${Date.now().toString(36)}${(made++).toString(36)}`;
const isWide = () => matchMedia('(min-width: 860px)').matches;

// ---- Where the photo sits on screen
const dpr = () => Math.min(2, devicePixelRatio || 1);
const whole = () => tool === 'crop';
const region = () => whole() ? { x: 0, y: 0, w: 1, h: 1 } : outer(S());
const look = () => {
  const s = S(), [W, H] = size(s), R = region(), d = dpr(), pad = (isWide() ? 36 : 14) * d, foot = (isWide() ? 92 : 74) * d, w = view.width, h = view.height;
  const fit = Math.min((w - 2 * pad) / (R.w * W), (h - pad - foot) / (R.h * H), 4 * d), k = fit * z;
  return { k, x: w / 2 + pan[0] * d - (R.x + R.w / 2) * W * k, y: (h - foot + pad) / 2 + pan[1] * d - (R.y + R.h / 2) * H * k };
};
const M = () => matrix(S(), look());
const toPhoto = e => { const r = over.getBoundingClientRect(), d = view.width / r.width; return apply(M().inverse(), (e.clientX - r.left) * d, (e.clientY - r.top) * d); };
const toCanvas = e => { const r = over.getBoundingClientRect(), d = view.width / r.width; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d]; };

// The checks that show where a photo is see-through.
const check = make(32, 32); { const g = check.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#dcdcda'; g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16); }
let queued = false;
const render = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); };
const draw = () => {
  if (!doc.img) return;
  const d = dpr(), w = Math.round(stage.clientWidth * d), h = Math.round(stage.clientHeight * d);
  if (view.width !== w || view.height !== h) { view.width = over.width = w; view.height = over.height = h; }
  const s = compare ? fresh() : S(), v = look();
  if (compare) { s.crop = S().crop; s.rot = S().rot; s.flip = S().flip; s.tilt = S().tilt; }
  try { paint(view, s, v, { whole: whole() || compare && false, keep: true }); } catch (e) { note(e.message); }
  if (clearBits()) { const g = view.getContext('2d'), [W, H] = size(s), A = whole() ? { x: 0, y: 0, w: 1, h: 1 } : outer(s); g.globalCompositeOperation = 'destination-over'; g.fillStyle = g.createPattern(check, 'repeat'); g.fillRect(v.x + A.x * W * v.k, v.y + A.y * H * v.k, A.w * W * v.k, A.h * H * v.k); g.globalCompositeOperation = 'source-over'; }
  drawOver(v); syncPanel(); placeBar(v);
};
const drawOver = v => {
  const g = over.getContext('2d'), d = dpr(); g.clearRect(0, 0, over.width, over.height); if (compare) return;
  const [W, H] = size(S());
  if (tool === 'crop') {
    const C = S().crop, X = v.x + C.x * W * v.k, Y = v.y + C.y * H * v.k, w = C.w * W * v.k, h = C.h * H * v.k;
    g.fillStyle = '#000a'; g.beginPath(); g.rect(v.x, v.y, W * v.k, H * v.k); g.rect(X, Y, w, h); g.fill('evenodd');
    g.strokeStyle = '#ffffff70'; g.lineWidth = d; for (const t of [1 / 3, 2 / 3]) { g.beginPath(); g.moveTo(X + t * w, Y); g.lineTo(X + t * w, Y + h); g.moveTo(X, Y + t * h); g.lineTo(X + w, Y + t * h); g.stroke(); }
    g.strokeStyle = '#fff'; g.lineWidth = 1.5 * d; g.strokeRect(X, Y, w, h);
    g.lineWidth = 4 * d; g.lineCap = 'round'; const n = Math.min(22 * d, w / 3, h / 3);
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = X + a * w, y = Y + b * h, p = a ? -1 : 1, q = b ? -1 : 1; g.beginPath(); g.moveTo(x + p * n, y); g.lineTo(x, y); g.lineTo(x, y + q * n); g.stroke(); }
    return;
  }
  g.strokeStyle = '#ff4f1f'; g.lineWidth = d;
  for (const [a, b, c, e] of guides) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke(); }
  if (!sel) return;
  const m = M().multiply(itemMatrix(S(), sel)), q = corners(m, sel);
  g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.lineWidth = 3 * d; g.strokeStyle = '#0005'; g.stroke(); g.lineWidth = 1.5 * d; g.strokeStyle = '#fff'; g.stroke();
  for (const p of q.concat([spinKnob(q)])) { g.beginPath(); g.arc(...p, 6 * d, 0, 7); g.fillStyle = '#fff'; g.shadowColor = '#0006'; g.shadowBlur = 5 * d; g.fill(); g.shadowBlur = 0; g.lineWidth = 1.5 * d; g.strokeStyle = '#ff4f1f'; g.stroke(); }
};
const corners = (m, o) => { const [w, h] = reach(o); return [[-w, -h], [w, -h], [w, h], [-w, h]].map(p => apply(m, ...p)); };
const spinKnob = q => { const mid = q.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]); const e = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b]) => [(q[a][0] + q[b][0]) / 2, (q[a][1] + q[b][1]) / 2]).sort((a, b) => b[1] - a[1])[0], l = Math.hypot(e[0] - mid[0], e[1] - mid[1]) || 1, n = 26 * dpr(); return [e[0] + (e[0] - mid[0]) / l * n, e[1] + (e[1] - mid[1]) / l * n]; };

// The small bar that follows whatever is picked, with the next likely step on it.
const bar = $('bar');
const placeBar = v => {
  const show = sel && !drag && tool !== 'crop' && !compare; bar.hidden = !show; if (!show) return;
  if (bar.dataset.for !== sel.id + sel.type) {
    bar.dataset.for = sel.id + sel.type; const o = () => sel;
    bar.replaceChildren(...[
      ['text', 'pen'].includes(sel.type) ? el('input', { type: 'color', value: sel.color, title: 'Color', ariaLabel: 'Color', oninput: e => { o().color = e.target.value; render(); }, onchange: keep }) : null,
      sel.type === 'text' ? btn('Edit', () => { pickTool('text'); const t = $('words'); if (t) { t.focus(); t.select(); } }, { i: 'typography' }) : null,
      btn('', () => { copyItem(); }, { i: 'copy', title: 'Duplicate' }),
      btn('', () => order(1), { i: 'chevron-up', title: 'Bring forward' }), btn('', () => order(-1), { i: 'chevron-down', title: 'Send back' }),
      btn('', drop, { i: 'trash', title: 'Delete' }),
    ].filter(Boolean));
  }
  const q = corners(M().multiply(itemMatrix(S(), sel)), sel), d = dpr(), top = Math.min(...q.map(p => p[1])) / d, x = q.reduce((n, p) => n + p[0] / 4, 0) / d, w = bar.offsetWidth;
  const low = Math.max(...q.map(p => p[1]), spinKnob(q)[1]) / d; let y = top - 56; if (y < 8) y = Math.min(low + 16, stage.clientHeight - 130);
  bar.style.transform = `translate(${clamp(x - w / 2, 8, Math.max(8, stage.clientWidth - w - 8))}px,${Math.max(8, y)}px)`;
};
const drop = () => { if (!sel) return; const s = S(); s.items = s.items.filter(o => o !== sel); sel = null; keep(); render(); };
const copyItem = () => { if (!sel) return; const step = Math.max(...size(S())) * .03, o = { ...structuredClone(sel), id: uid(), x: sel.x + step, y: sel.y + step }; S().items.push(o); sel = o; keep(); render(); };
const order = n => { const a = S().items, i = a.indexOf(sel), j = i + n; if (i < 0 || j < 0 || j >= a.length) return; a.splice(i, 1); a.splice(j, 0, sel); keep(); render(); };

// ---- Opening a photo
const bitmap = async (f, long) => { const b = await createImageBitmap(f); if (!long || Math.max(b.width, b.height) <= long) return b; return shrink(b, long / Math.max(b.width, b.height)); };
const shrink = (b, k) => { const c = make(b.width * k, b.height * k), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); return c; };
const mode = on => { document.body.classList.toggle('editing', on); (on ? stage : $('heroask')).append($('say')); scrollTo(0, 0); if (on) render(); };
let loading = 0;
const open = async (f, kept) => {
  if (!f) return; const mine = ++loading; note('Opening your photo', true);
  let img; try { img = await bitmap(f); } catch { if (mine === loading) note(/\.hei[cf]$/i.test(f.name || '') ? 'This browser can\'t open HEIC photos. Export it as a JPG first, or use Safari.' : 'That file couldn\'t be opened. Try a JPG, PNG or WebP.'); return; }
  if (mine !== loading) return;
  if (img.width * img.height > MOST) img = shrink(img, Math.sqrt(MOST / img.width / img.height) * .999);
  const k = Math.min(1, 1800 / Math.max(img.width, img.height)), small = make(img.width * k, img.height * k), g = small.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, small.width, small.height);
  if (mine !== loading) return;
  forget(); Object.assign(doc, { img, small, id: uid(), file: f, name: (f.name || 'photo').replace(/\.\w+$/, ''), type: f.type === 'image/png' ? 'image/png' : 'image/jpeg', S: fresh(), mask: '' });
  if (!kept) for (const p in pics) delete pics[p];
  const t = make(200 * small.width / Math.max(small.width, small.height), 200 * small.height / Math.max(small.width, small.height)); t.getContext('2d').drawImage(small, 0, 0, t.width, t.height); doc.auto = autoTone(t);
  if (kept) doc.S = { ...fresh(), ...kept };
  sel = null; z = 1; pan = [0, 0]; past = [JSON.stringify(S())]; now = 0; thumbKey = ''; maskMode = '';
  mode(true); note(''); pickTool('looks'); marks(); store();
  if (wanted) { const w = wanted; wanted = ''; run(w); }
};
let wanted = '';
const addPic = async f => {
  try {
    const b = await bitmap(f, 3000), id = 'p' + uid(); pics[id] = b;
    const [W, H] = size(S()), C = S().crop, v = { k: 1, x: 0, y: 0 }, k = Math.min(C.w * W * .45 / b.width, C.h * H * .45 / b.height), [x, y] = apply(matrix(S(), v).inverse(), (C.x + C.w / 2) * W, (C.y + C.h / 2) * H);
    sel = { id: uid(), type: 'pic', pic: id, x, y, a: upright(S()), s: k / zoomFor(S()), m: S().flip, w: b.width, h: b.height, alpha: 100 }; S().items.push(sel); pickTool('pic', true); keep(); render();
  } catch { note('That picture couldn\'t be opened. Try a JPG, PNG or WebP.'); }
};

// ---- Saving work on this device, so a refresh doesn't lose it
const db = () => new Promise((y, n) => { const r = indexedDB.open('edit', 1); r.onupgradeneeded = () => r.result.createObjectStore('work'); r.onsuccess = () => y(r.result); r.onerror = () => n(r.error); });
const put = async (k, v) => { const d = await db(); return new Promise((y, n) => { const t = d.transaction('work', 'readwrite'); v === undefined ? t.objectStore('work').delete(k) : t.objectStore('work').put(v, k); t.oncomplete = y; t.onerror = n; }); };
const get = async k => { const d = await db(); return new Promise((y, n) => { const r = d.transaction('work').objectStore('work').get(k); r.onsuccess = () => y(r.result); r.onerror = n; }); };
let storeTimer; const blobs = {};
const store = () => { clearTimeout(storeTimer); storeTimer = setTimeout(async () => {
  if (!doc.img) return;
  try {
    const s = real(S()), used = {}; for (const id of [s.cut, s.backPic, ...s.items.map(o => o.pic)].filter(Boolean)) { if (!pics[id]) continue; if (!blobs[id]) { const c = make(pics[id].width, pics[id].height); c.getContext('2d').drawImage(pics[id], 0, 0); blobs[id] = await new Promise(r => c.toBlob(r, 'image/png')); } used[id] = blobs[id]; }
    await put('last', { file: doc.file, S: s, pics: used, at: Date.now() });
  } catch { /* private windows can refuse storage, and editing still works */ }
}, 900); };
const resume = async w => { for (const id in w.pics) { blobs[id] = w.pics[id]; const b = await createImageBitmap(w.pics[id]), c = make(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); pics[id] = c; } await open(w.file, w.S); };

// ---- The AI models
const brains = {}; const jobs = {}; let jobId = 0;
const quit = (kind, why) => { const b = brains[kind]; if (!b) return; clearTimeout(b.rest); b.terminate(); delete brains[kind]; for (const i in jobs) if (jobs[i].kind === kind) { jobs[i].no(new Error(why || 'stopped')); delete jobs[i]; } };
const think = (kind, w, h, pixels, mask) => new Promise((yes, no) => {
  let b = brains[kind];
  if (!b) {
    b = brains[kind] = new Worker('/js/brain.js', { type: 'module' });
    b.onmessage = ({ data: m }) => {
      if (m.progress !== undefined) { if (m.progress < 1) note(`Getting the ${kind === 'erase' ? 'eraser' : 'cut-out tool'} ready, first time only: ${Math.round(m.progress * 100)}%`, true); else note('Almost ready', true); return; }
      if (m.working) { note(kind === 'erase' ? 'Erasing' : 'Finding the subject', true); return; }
      const j = jobs[m.id]; delete jobs[m.id]; if (!j) return; if (m.error) j.no(new Error(m.error)); else j.yes(m);
      // Hand the memory back once it's been quiet for a while.
      clearTimeout(b.rest); b.rest = setTimeout(() => { if (!Object.values(jobs).some(j => j.kind === kind)) quit(kind); }, 45000);
    };
    b.onerror = e => quit(kind, e.message || 'failed');
  }
  clearTimeout(b.rest); const id = ++jobId; jobs[id] = { yes, no, kind }; b.postMessage({ id, kind, w, h, pixels, mask }, [pixels, ...(mask ? [mask] : [])]);
});
let cutKind = matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory || 8) < 4 ? 'lite' : 'cut';
const work = async f => { busy++; document.body.classList.add('busy'); try { return await f(); } finally { if (!--busy) document.body.classList.remove('busy'); } };
const cutOut = back => work(async () => {
  const s = S(), id = doc.id;
  if (!s.cut) {
    if (!doc.mask) {
      const c = make(doc.small.width * Math.min(1, 1536 / Math.max(doc.small.width, doc.small.height)), doc.small.height * Math.min(1, 1536 / Math.max(doc.small.width, doc.small.height))), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(doc.small, 0, 0, c.width, c.height);
      const ask = kind => think(kind, c.width, c.height, g.getImageData(0, 0, c.width, c.height).data.buffer);
      let r; try { try { r = await ask(cutKind); } catch (e) { if (cutKind === 'lite') throw e; quit('cut'); cutKind = 'lite'; r = await ask('lite'); } } catch (e) { console.error(e); quit(cutKind); note(navigator.onLine === false ? 'You\'re offline. The background tool needs to load once first.' : 'The background tool couldn\'t load. Check your connection and try again.'); return false; }
      if (doc.id !== id) return false; if (r.empty) { note('I couldn\'t find a clear subject in this photo.'); return false; }
      const m = make(r.w, r.h); m.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.result), r.w, r.h), 0, 0);
      doc.mask = 'm' + uid(); pics[doc.mask] = m;
    }
    S().cut = doc.mask;
  }
  if (back) Object.assign(S(), back); note(''); keep(); render(); if (tool === 'cut') buildPanel(); return true;
});
const erase = o => work(async () => {
  const s = S(), long = Math.max(doc.img.width, doc.img.height), id = doc.id; o.type = 'fix';
  // Small spots are quick: borrow a matching patch from nearby.
  if (o.w * o.s < long * .035 && Math.max(...reach(o)) * o.s < long * .06 && findPatch(o, s.items.filter(i => i !== o))) { keep(); render(); return; }
  delete o.from; render();
  const W = doc.img.width, H = doc.img.height, m0 = itemMatrix(s, o), pts = o.p.map(p => apply(m0, ...p)), r = o.w * o.s / 2, xs = pts.map(p => p[0] + W / 2), ys = pts.map(p => p[1] + H / 2);
  const bw = Math.max(...xs) - Math.min(...xs) + 2 * r, bh = Math.max(...ys) - Math.min(...ys) + 2 * r, side = Math.min(Math.max(W, H), Math.max(256, bw * 2.4, bh * 2.4)), cw = Math.min(W, side), ch = Math.min(H, side);
  const x = clamp((Math.max(...xs) + Math.min(...xs)) / 2 - cw / 2, 0, W - cw), y = clamp((Math.max(...ys) + Math.min(...ys)) / 2 - ch / 2, 0, H - ch), k = Math.min(1, 768 / Math.max(cw, ch)), w = Math.max(8, Math.round(cw * k)), h = Math.max(8, Math.round(ch * k));
  const src = make(w, h), g = src.getContext('2d', { willReadFrequently: true }), v = { k, x: -x * k, y: -y * k }, base = { ...fresh(), items: s.items.filter(i => i !== o && (i.type === 'patch' || i.type === 'blur' || i.type === 'fix' && i.from)) };
  paint(src, base, v); const hole = make(w, h), q = hole.getContext('2d', { willReadFrequently: true });
  const stroke = (c, grow) => { c.setTransform(new DOMMatrix().translate(v.x, v.y).scale(k).translate(W / 2, H / 2).multiply(m0)); c.lineCap = c.lineJoin = 'round'; c.lineWidth = o.w * grow; c.beginPath(); o.p.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p)); c.stroke(); c.setTransform(1, 0, 0, 1, 0, 0); };
  stroke(q, 1.25);
  let out; try { out = await think('erase', w, h, g.getImageData(0, 0, w, h).data.buffer, q.getImageData(0, 0, w, h).data.buffer); } catch (e) { console.error(e); }
  if (doc.id !== id) return;
  const at = S().items.findIndex(i => i.id === o.id);
  if (!out) { if (at >= 0) S().items.splice(at, 1); note('The eraser couldn\'t load. Check your connection and try again.'); render(); return; }
  if (at < 0) { note(''); return; }
  const done = make(w, h), c = done.getContext('2d'), hard = make(w, h); c.putImageData(new ImageData(new Uint8ClampedArray(out.result), w, h), 0, 0);
  stroke(hard.getContext('2d'), 1.18); c.globalCompositeOperation = 'destination-in'; c.drawImage(blurred(hard, Math.max(1, r * k * .1)), 0, 0);
  const name = 'e' + uid(); pics[name] = done;
  S().items[at] = { id: o.id, type: 'patch', pic: name, x: x + cw / 2 - W / 2, y: y + ch / 2 - H / 2, a: 0, s: 1, w: cw, h: ch }; note(''); keep(); render();
});

// ---- Things people can do
const turn = n => { const s = S(); for (let i = 0; i < n; i++) { const c = s.crop; s.rot = (s.rot + (s.flip ? 3 : 1)) % 4; s.crop = { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w }; } keep(); render(); };
const flip = () => { const s = S(); s.flip = !s.flip; s.tilt = -s.tilt; s.crop.x = 1 - s.crop.x - s.crop.w; keep(); render(); };
const shape = r => { const s = S(), [W, H] = size(s); if (!r) { s.crop = { x: 0, y: 0, w: 1, h: 1 }; return; } const [a, b] = r.split(':'), q = a / b * H / W, w = Math.min(1, q), h = w / q; s.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h }; };
const addText = (text, { at = 'middle', side, color = '#ffffff', big = 1, font = 'Clean', style } = {}) => {
  const v = parseInt(color.slice(1), 16); style ||= .3 * (v >> 16) + .59 * (v >> 8 & 255) + .11 * (v & 255) < 110 ? 'Plain' : 'Shadow';
  const s = S(), [W, H] = size(s), A = outer(s), w = A.w * W, h = A.h * H, o = { id: uid(), type: 'text', text, font, color, style, a: upright(s), alpha: 100, x: 0, y: 0, s: 1 };
  const [rw, rh] = reach(o), fit = Math.min(Math.min(w, h * 1.3) * .16 / 100 * big, w * .92 / (2 * rw), h * .9 / (2 * rh)), px = side === 'left' ? rw * fit + w * .04 : side === 'right' ? w - rw * fit - w * .04 : w / 2, py = at === 'top' ? rh * fit + h * .05 : at === 'bottom' ? h - rh * fit - h * .05 : h / 2;
  [o.x, o.y] = apply(matrix(s, { k: 1, x: 0, y: 0 }).inverse(), A.x * W + px, A.y * H + py); o.s = fit / zoomFor(s); s.items.push(o); sel = o; return o;
};
const run = async words => {
  const list = understand(words); if (!list.length) { note('I didn\'t get that. Try "moody and square" or "remove the background".'); return false; }
  const did = []; let next = null;
  for (const { act, value: v, label } of list) {
    const s = S(); did.push(label);
    if (act === 'look') { s.look = v; s.much = 100; } if (act === 'tone') for (const k in v) s.tone[k] = clamp(s.tone[k] + v[k], -100, 100);
    if (act === 'crop') shape(v); if (act === 'fit') { s.fit = v; } if (act === 'rim') { if (!(v === 'blur' && s.fit)) s.rim = s.rim || 6; if (v === 'blur') s.fill = 'blur'; else { s.fill = 'color'; s.fillColor = v; } }
    if (act === 'turn') turn(v); if (act === 'flip') flip(); if (act === 'tilt') { if (v == null) next = 'crop'; else s.tilt = clamp(v, -45, 45); }
    if (act === 'text') { await document.fonts.load('700 40px "Instrument Sans"').catch(() => 0); addText(v.text, { at: v.at, side: v.side, color: v.color || '#ffffff', big: v.big }); next ||= 'text'; }
    if (act === 'back') { const ok = await cutOut({ back: v.back, ...(v.color ? { backColor: v.color } : {}), ...(v.ring ? { ring: v.ring } : {}) }); if (!ok) return true; next ||= 'cut'; }
    if (act === 'backpic') { $('back').click(); next ||= 'cut'; }
    if (act === 'tool') { if (v === 'pixels') { blurStyle = 'Pixels'; next = 'blur'; } else next = v; }
    if (act === 'undo') step(-1); if (act === 'redo') step(1); if (act === 'reset') { doc.S = fresh(); sel = null; }
    if (act === 'pic') $('add').click(); if (act === 'save') openSave();
  }
  if (list.every(a => a.act === 'undo' || a.act === 'redo')) return true;
  next ||= { look: 'looks', tone: 'adjust', fit: 'frame', rim: 'frame' }[list[0].act] || (tool === 'crop' && list[0].act === 'crop' ? '' : null); keep(); z = 1; pan = [0, 0]; if (next) pickTool(next, true); else { buildPanel(); render(); }
  note('Done: ' + did.map(t => t[0].toLowerCase() + t.slice(1)).join(', ')); return true;
};

// ---- Panels
const TOOLS = { looks: ['wand', 'Filters'], adjust: ['adjustments', 'Adjust'], light: ['brush', 'Light brush'], crop: ['crop', 'Crop'], cut: ['scissors', 'Background'], erase: ['eraser', 'Erase'], text: ['typography', 'Text'], pic: ['photo-plus', 'Picture'], draw: ['pencil', 'Draw'], blur: ['blur', 'Blur'], frame: ['frame', 'Frame'], layers: ['stack-2', 'Layers'] };
for (const t in TOOLS) { const b = btn(TOOLS[t][1], () => pickTool(t), { i: TOOLS[t][0] }); b.dataset.t = t; $('tools').append(b); }
const pickTool = (t, same) => { if (!doc.img) return; if (tool === 'crop' && t !== 'crop' || t === 'crop' && tool !== 'crop') { z = 1; pan = [0, 0]; } tool = t; maskMode = ''; if (!same) { if (['draw', 'blur', 'erase', 'crop', 'cut', 'light'].includes(t)) { sel = null; if (t === 'light') { lit = ''; litOff = false; } } } for (const b of $('tools').children) b.ariaPressed = b.dataset.t === t; if (!isWide()) $('tools').querySelector(`[data-t=${t}]`).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); over.style.cursor = ['draw', 'blur', 'erase', 'light'].includes(t) ? 'crosshair' : ''; buildPanel(); render(); };
let syncs = [];
const slider = (label, read, write, { min = -100, max = 100, step = 1, zero = 0, done = keep } = {}) => {
  const id = 'r' + uid(), r = el('input', { type: 'range', id, min, max, step }), n = el('output'), fill = () => { const v = +r.value, a = (zero - min) / (max - min) * 100, b = (v - min) / (max - min) * 100; r.style.setProperty('--a', Math.min(a, b) + '%'); r.style.setProperty('--b', Math.max(a, b) + '%'); n.textContent = Math.round(v * 10) / 10; };
  r.oninput = () => { write(+r.value); fill(); render(); }; r.onchange = () => done(); r.ondblclick = () => { r.value = zero; r.oninput(); done(); }; r.title = 'Double-click to reset';
  syncs.push(() => { if (document.activeElement !== r || !drag) { const v = read(); if (v !== undefined && +r.value !== v) r.value = v; fill(); } });
  return el('div', { className: 'slide' }, el('label', { htmlFor: id, textContent: label }), n, r);
};
const chips = (list, read, write, cls = '') => { const w = el('div', { className: 'chips ' + cls }); for (const [v, name, i] of list) { const b = btn(name, () => { write(v); keep(); render(); }, { i }); syncs.push(() => { b.ariaPressed = read() === v; }); w.append(b); } return w; };
const swatches = (read, write) => { const w = el('div', { className: 'swatches' }), custom = el('input', { type: 'color', title: 'Pick any color', ariaLabel: 'Pick any color', oninput: e => { write(e.target.value); render(); }, onchange: keep }); for (const c of ['#ffffff', '#111111', '#ff4f1f', '#ffd23f', '#2fa84f', '#2f6bff', '#ff6fae', '#eadfce']) { const b = btn('', () => { write(c); keep(); render(); }, { title: c }); b.style.background = c; syncs.push(() => { b.ariaPressed = read() === c; }); w.append(b); } syncs.push(() => { const v = read(); if (v) custom.value = v; }); w.append(custom); return w; };
const h = t => el('h3', { textContent: t }), hint = t => el('p', { className: 'hint', textContent: t });
let thumbKey = '';
const BRUSHES = { Lighter: { exposure: 40, shadows: 10 }, Darker: { exposure: -45 }, Colorful: { color: 50, clarity: 10 }, Warmer: { warmth: 45 }, 'B&W': { color: -100 }, Softer: { clarity: -70, sharp: -60 } };
let litTone = { ...BRUSHES.Lighter };
const PANELS = {
  looks: () => { const w = el('div', { className: 'looks' }); for (const L in LOOKS) { const c = make(150, 150); c.dataset.look = L; const b = el('button', { type: 'button', onclick: () => { const s = S(); s.look = L; s.much = 100; keep(); render(); } }, c, L); syncs.push(() => { b.ariaPressed = S().look === L; }); w.append(b); } const much = slider('Strength', () => S().much, v => { S().much = v; }, { min: 0, zero: 100 }); syncs.push(() => { much.hidden = S().look === 'Original'; }); setTimeout(thumbs); return [much, w]; },
  adjust: () => [...Object.entries(TONES).map(([k, n]) => slider(n, () => S().tone[k], v => { S().tone[k] = v; })), btn('Reset', () => { S().tone = flat(); keep(); render(); }, { cls: 'wide' })],
  light: () => {
    // Everything painted in one go shares the same sliders. New area starts a separate one.
    const L = () => S().items.find(o => o.id === lit && o.type === 'light'), set = t => { const o = L(); litTone = { ...t }; if (o) o.tone = { ...t }; };
    const same = t => { const o = L() ? L().tone : litTone; return [...new Set([...Object.keys(t), ...Object.keys(o)])].every(k => (o[k] || 0) === (t[k] || 0)); };
    return [chips(Object.keys(BRUSHES).map(n => [n, n]), () => Object.keys(BRUSHES).find(n => same(BRUSHES[n])), n => set(BRUSHES[n])),
      slider('Brush size', () => brush.light, v => { brush.light = v; }, { min: 2, max: 60, zero: 16, done: () => 0 }),
      chips([['', 'Paint'], ['off', 'Rub out']], () => litOff ? 'off' : '', v => { litOff = !!v; }),
      ...['exposure', 'contrast', 'highlights', 'shadows', 'warmth', 'color', 'clarity'].map(k => slider(TONES[k], () => (L() ? L().tone : litTone)[k] || 0, v => { set({ ...(L() ? L().tone : litTone), [k]: v }); })),
      btn('New area', () => { lit = ''; litOff = false; render(); }, { i: 'plus', cls: 'wide' }),
      hint('Paint over part of the photo and only that part changes. Move the sliders after to get it right.')];
  },
  crop: () => [chips([['', 'Free'], ['1:1', '1:1'], ['4:5', '4:5'], ['3:2', '3:2'], ['4:3', '4:3'], ['16:9', '16:9'], ['9:16', '9:16']], () => ratio, v => { ratio = v; if (v) shape(v); }), slider('Straighten', () => S().tilt, v => { S().tilt = v; }, { min: -45, max: 45, step: .5 }), el('div', { className: 'chips' }, btn('Left', () => turn(3), { i: 'rotate-2' }), btn('Right', () => turn(1), { i: 'rotate-clockwise-2' }), btn('Flip', flip, { i: 'flip-vertical' })), el('div', { className: 'chips' }, btn('Whole photo', () => { ratio = ''; shape(''); S().tilt = 0; keep(); render(); }), btn('Done', () => pickTool('looks'), { cls: 'main' }))],
  cut: () => {
    if (!S().cut) return [btn('Remove background', () => cutOut({ back: 'clear' }), { i: 'scissors', cls: 'main wide' }), btn('Blur background', () => cutOut({ back: 'blur' }), { i: 'blur', cls: 'wide' }), btn('Use a picture instead', () => $('back').click(), { i: 'photo', cls: 'wide' }), btn('Color subject, B&W background', () => cutOut({ back: 'mono' }), { cls: 'wide' }), btn('Sticker', () => cutOut({ back: 'clear', ring: 30 }), { cls: 'wide' }), hint('Finds the subject by itself. It runs on your device, and the first time takes a little longer while it loads.')];
    const color = swatches(() => S().back === 'color' && S().backColor, c => { S().back = 'color'; S().backColor = c; }), soft = slider('Blur', () => S().backBlur, v => { S().backBlur = v; }, { min: 5, zero: 45 }), size = slider('Brush size', () => brush.mask, v => { brush.mask = v; }, { min: 1, max: 40, zero: 10, done: () => 0 });
    syncs.push(() => { color.hidden = S().back !== 'color'; soft.hidden = S().back !== 'blur'; size.hidden = !maskMode; });
    return [chips([['clear', 'Clear'], ['color', 'Color'], ['blur', 'Blur'], ['mono', 'B&W'], ['dark', 'Dark'], ['pic', 'Picture']], () => S().back, v => { if (v === 'pic') { if (!S().backPic || S().back === 'pic') $('back').click(); if (!S().backPic) return; } S().back = v; }), color, soft, slider('Sticker outline', () => S().ring || 0, v => { S().ring = v; }, { min: 0 }), h('Touch up the edges'), chips([['add', 'Bring back'], ['cut', 'Rub out']], () => maskMode, v => { maskMode = maskMode === v ? '' : v; over.style.cursor = maskMode ? 'crosshair' : ''; }), size, btn('Put the background back', () => { S().cut = ''; keep(); buildPanel(); render(); }, { cls: 'wide' })];
  },
  erase: () => [slider('Brush size', () => brush.erase, v => { brush.erase = v; }, { min: 1, max: 40, zero: 8, done: () => 0 }), hint('Paint over anything you want gone. Small spots are instant. Bigger things take a few seconds, and the first one loads the eraser.')],
  text: () => {
    const T = () => sel && sel.type === 'text' ? sel : null; if (!T()) return [btn('Add text', () => { addText('Your text'); keep(); pickTool('text', true); const t = $('words'); t.focus(); t.select(); }, { i: 'plus', cls: 'main wide' }), hint('Or click words already on the photo to change them.')];
    const box = el('textarea', { id: 'words', rows: 2, value: T().text, ariaLabel: 'Words', oninput: e => { if (T()) { T().text = e.target.value; render(); } }, onchange: keep }); syncs.push(() => { if (T() && document.activeElement !== box) box.value = T().text; });
    const fonts = el('div', { className: 'chips fonts' }); for (const f in FONTS) { const b = btn(f, () => { if (T()) { T().font = f; keep(); render(); } }); b.style.fontFamily = FONTS[f][0]; b.style.fontWeight = FONTS[f][1]; syncs.push(() => { b.ariaPressed = T() && T().font === f; }); fonts.append(b); }
    return [box, fonts, chips([['Shadow', 'Shadow'], ['Outline', 'Outline'], ['Label', 'Label'], ['Plain', 'Plain']], () => T() && T().style, v => { if (T()) T().style = v; }), swatches(() => T() && T().color, c => { if (T()) T().color = c; }), slider('See-through', () => T() ? 100 - T().alpha : 0, v => { if (T()) T().alpha = 100 - v; }, { min: 0, max: 95 }), btn('Add more text', () => { addText('Your text'); keep(); buildPanel(); render(); const t = $('words'); t.focus(); t.select(); }, { i: 'plus', cls: 'wide' })];
  },
  pic: () => { const P = () => sel && sel.type === 'pic' ? sel : null; return [btn('Add a picture', () => $('add').click(), { i: 'photo-plus', cls: 'main wide' }), ...(P() ? [slider('See-through', () => P() ? 100 - P().alpha : 0, v => { if (P()) P().alpha = 100 - v; }, { min: 0, max: 95 })] : [hint('Put a logo, sticker or another photo on top. You can also paste one.')])]; },
  draw: () => { const o = () => sel && sel.type === 'pen' ? sel : pen; return [chips(['Pen', 'Highlighter', 'Line', 'Arrow', 'Box', 'Circle'].map(s => [s, s]), () => pen.shape, v => { pen.shape = v; sel = null; }), swatches(() => o().color, c => { o().color = c; pen.color = c; }), slider('Size', () => brush.pen, v => { brush.pen = v; }, { min: 1, max: 40, zero: 6, done: () => 0 }), hint('Draw on the photo. Click a finished mark in Layers to move or change it.')]; },
  blur: () => [chips([['Soft', 'Soft'], ['Pixels', 'Pixels']], () => sel && sel.type === 'blur' ? sel.style : blurStyle, v => { blurStyle = v; if (sel && sel.type === 'blur') sel.style = v; }), chips([['Pen', 'Brush'], ['Box', 'Box'], ['Circle', 'Circle']], () => blurShape, v => { blurShape = v; }), slider('Size', () => brush.blur, v => { brush.blur = v; }, { min: 2, max: 40, zero: 14, done: () => 0 }), hint('Paint over a face, a name or a number. It is really gone from the photo you save.')],
  frame: () => { const color = swatches(() => S().fill === 'color' && S().fillColor, c => { S().fill = 'color'; S().fillColor = c; }); return [h('Fit the whole photo in'), chips([['', 'Photo'], ['1:1', '1:1'], ['4:5', '4:5'], ['16:9', '16:9'], ['9:16', '9:16']], () => S().fit, v => { S().fit = v; }), slider('Border', () => S().rim, v => { if (!S().rim && v && !S().fit) S().fill = 'color'; S().rim = v; }, { min: 0, max: 40 }), slider('Round corners', () => S().round, v => { S().round = v; }, { min: 0, max: 100 }), h('Behind it'), chips([['blur', 'Blur'], ['color', 'Color'], ['clear', 'Clear']], () => S().fill, v => { S().fill = v; }), color]; },
  layers: () => { const w = el('div', { className: 'layers' }); syncs.push(() => { const key = S().items.map(o => o.id + o.hide + (o.text || '')).join() + (sel && sel.id); if (w.dataset.k === key) return; w.dataset.k = key; const NAME = { pic: 'Picture', pen: 'Drawing', blur: 'Blur', fix: 'Erased spot', patch: 'Erased spot', light: 'Light brush' }; w.replaceChildren(...S().items.filter(o => o.type !== 'fix' || o.from).slice().reverse().map(o => { const row = el('div', { className: 'layer' }), a = btn(o.type === 'text' ? o.text.replace(/\n/g, ' ') : o.shape && o.type === 'pen' ? o.shape : NAME[o.type], () => { if (o.type === 'light') { pickTool('light'); lit = o.id; litTone = { ...o.tone }; render(); return; } sel = ['fix', 'patch'].includes(o.type) ? null : o; render(); }, { i: { text: 'typography', pic: 'photo', pen: 'pencil', blur: 'blur', light: 'brush' }[o.type] || 'eraser' }); row.ariaCurrent = o === sel; row.append(a, btn('', () => { o.hide = !o.hide; keep(); render(); }, { i: o.hide ? 'eye-off' : 'eye', title: o.hide ? 'Show' : 'Hide' }), btn('', () => { S().items = S().items.filter(i => i !== o); if (sel === o) sel = null; keep(); render(); }, { i: 'trash', title: 'Delete' })); return row; })); if (!w.children.length) w.append(hint('Text, pictures, drawings and blurs you add show up here. You can change or delete each one any time.')); }); return [w]; },
};
let blurShape = 'Pen';
const buildPanel = () => { syncs = []; panel.replaceChildren(el('h2', { textContent: TOOLS[tool][1] }), ...PANELS[tool]()); panel.dataset.sel = sel ? sel.id : ''; panel.scrollTop = panel.scrollLeft = 0; };
const syncPanel = () => { if (['text', 'pic'].includes(tool) && panel.dataset.sel !== (sel ? sel.id : '') && !drag) buildPanel(); for (const f of syncs) f(); if (tool === 'looks') thumbs(); };
let thumbTimer; const thumbs = () => {
  const s = S(), key = JSON.stringify([doc.id, s.rot, s.flip, s.crop, s.tone, s.items.filter(o => o.type === 'patch').length]); if (key === thumbKey && !panel.querySelector('canvas:not([data-done])')) return; clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => { thumbKey = key; const [W, H] = size(s), C = s.crop, k = 150 / Math.min(C.w * W, C.h * H), v = { k, x: 75 - (C.x + C.w / 2) * W * k, y: 75 - (C.y + C.h / 2) * H * k }; for (const c of panel.querySelectorAll('[data-look]')) { try { paint(c, { ...s, look: c.dataset.look, much: 100, cut: '', fit: '', rim: 0, round: 0, items: [] }, v, { items: false }); c.dataset.done = 1; } catch { return; } } }, 60);
};

// ---- Touch, mouse and pen on the photo
const fingers = new Map(); let pinch = null;
const strokeStart = (e, type) => {
  const s = S(), v = look(), p = toPhoto(e), [W, H] = size(s), C = s.crop, k = zoomFor(s), long = Math.max(C.w * W, C.h * H);
  const w = type === 'pen' ? brush.pen / 400 * long * (pen.shape === 'Highlighter' ? 3 : 1) : brush[type] / 200 * long;
  const o = { id: uid(), type: type === 'erase' ? 'fix' : type, raw: [p], a: upright(s), s: 1, w: w / k / Math.sqrt(z), x: 0, y: 0, p: [], shape: type === 'pen' ? pen.shape : type === 'blur' ? blurShape : 'Pen', color: pen.color, alpha: 100 }; if (type === 'blur') o.style = blurStyle;
  settle(o); s.items.push(o); return o;
};
const spin = ([x, y], a) => { const t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c]; };
const settle = o => { const q = o.raw.map(p => spin(p, -o.a)), xs = q.map(p => p[0]), ys = q.map(p => p[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; [o.x, o.y] = spin(mid, o.a); o.p = q.map(p => [+(p[0] - mid[0]).toFixed(1), +(p[1] - mid[1]).toFixed(1)]); if (o.p.length < 2) o.p.push([o.p[0][0] + .1, o.p[0][1]]); };
const near = (a, b, r = 16) => Math.hypot(a[0] - b[0], a[1] - b[1]) < r * dpr();
over.onpointerdown = e => {
  if (!doc.img || compare) return; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  fingers.set(e.pointerId, [e.clientX, e.clientY]); try { over.setPointerCapture(e.pointerId); } catch { /* the pointer already left */ }
  if (fingers.size === 2) { if (drag && drag.o && drag.fresh) S().items = S().items.filter(i => i !== drag.o); else if (drag && drag.undo) { doc.S = JSON.parse(drag.undo); sel = null; } drag = null; const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], pan: [...pan] }; render(); return; }
  if (fingers.size > 2) return;
  if (e.button === 1 || space) { drag = { pan: [...pan], from: [e.clientX, e.clientY] }; return; } if (e.button) return;
  const c = toCanvas(e), v = look(), undo = JSON.stringify(S());
  if (tool === 'crop') {
    const [W, H] = size(S()), C = S().crop, X = v.x + C.x * W * v.k, Y = v.y + C.y * H * v.k, w = C.w * W * v.k, h = C.h * H * v.k, r = 22 * dpr();
    const side = (p, a, b) => Math.abs(p - a) < Math.min(r, (b - a) / 3) ? 0 : Math.abs(p - b) < Math.min(r, (b - a) / 3) ? 1 : p > a && p < b ? .5 : -1, a = side(c[0], X, X + w), b = side(c[1], Y, Y + h);
    if (a < 0 || b < 0) return; drag = { crop: { ...C }, a, b, from: c, undo }; return;
  }
  if (tool === 'draw' || tool === 'blur' || tool === 'erase') { sel = null; const o = strokeStart(e, tool === 'draw' ? 'pen' : tool); drag = { o, fresh: true }; render(); return; }
  if (tool === 'light') {
    const s = S(); let o = s.items.find(i => i.id === lit && i.type === 'light' && !i.hide);
    if (!o) { if (litOff) return note('Paint an area first, then rub out the parts you don\'t want.'); o = { id: uid(), type: 'light', strokes: [], tone: { ...litTone }, x: 0, y: 0, a: 0, s: 1 }; s.items.push(o); lit = o.id; }
    const [W, H] = size(s), C = s.crop, q = { p: [toPhoto(e).map(n => +n.toFixed(1))], w: brush.light / 200 * Math.max(C.w * W, C.h * H) / zoomFor(s) / Math.sqrt(z) }; if (litOff) q.off = 1;
    o.strokes.push(q); drag = { q, undo }; render(); return;
  }
  if (tool === 'cut' && maskMode && S().cut) { const old = pics[S().cut], m = make(old.width, old.height), g = m.getContext('2d'); g.drawImage(old, 0, 0); const id = 'm' + uid(); pics[id] = m; S().cut = id; drag = { mask: g, last: toPhoto(e), undo }; maskLine(toPhoto(e)); return; }
  if (sel) {
    const m = M().multiply(itemMatrix(S(), sel)), q = corners(m, sel), mid = apply(M(), sel.x, sel.y);
    if (near(c, spinKnob(q))) { drag = { o: sel, turn: Math.atan2(c[1] - mid[1], c[0] - mid[0]), a: sel.a, undo }; return; }
    if (q.some(p => near(c, p))) { drag = { o: sel, scale: Math.max(4, Math.hypot(c[0] - mid[0], c[1] - mid[1])), s: sel.s, undo }; return; }
  }
  const p = toPhoto(e), slack = 8 * dpr() / v.k / zoomFor(S()), hits = S().items.filter(o => !o.hide && !['fix', 'patch', 'light'].includes(o.type) && touches(S(), o, ...p, slack)), hit = sel && hits.includes(sel) ? sel : hits[hits.length - 1];
  if (hit) {
    // A blur moves only once it is picked, so a stray drag can't uncover anything.
    const was = sel === hit; sel = hit; if (hit.type === 'text' && tool !== 'text') pickTool('text', true); if (hit.type === 'pic' && tool !== 'pic') pickTool('pic', true);
    drag = hit.type === 'blur' && !was ? { idle: true } : { o: hit, grab: [p[0] - hit.x, p[1] - hit.y], undo }; render(); return;
  }
  const had = sel; sel = null; drag = { pan: [...pan], from: [e.clientX, e.clientY] }; if (had) render();
};
const maskLine = p => { const { mask: g, last } = drag, k = g.canvas.width / doc.img.width, r = brush.mask / 200 * Math.max(doc.img.width, doc.img.height) / Math.sqrt(z); g.setTransform(k, 0, 0, k, g.canvas.width / 2, g.canvas.height / 2); g.globalCompositeOperation = maskMode === 'cut' ? 'destination-out' : 'source-over'; g.lineCap = 'round'; g.lineWidth = r; g.strokeStyle = '#000'; g.shadowBlur = 0; g.beginPath(); g.moveTo(...last); g.lineTo(p[0] + .01, p[1]); g.stroke(); drag.last = p; forget(); render(); };
over.onpointermove = e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; zoomAt(clamp(pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d, .5, 12), pinch.c, pinch.z, pinch.pan); pan[0] += c[0] - pinch.c[0]; pan[1] += c[1] - pinch.c[1]; render(); return; }
  if (!drag) { hover(e); return; } const c = toCanvas(e);
  if (drag.from && drag.pan) { pan = [drag.pan[0] + e.clientX - drag.from[0], drag.pan[1] + e.clientY - drag.from[1]]; drag.moved = true; if (z > 1.01 || space) render(); else pan = [0, 0]; return; }
  if (drag.crop) { cropTo(c); render(); return; }
  if (drag.mask) { maskLine(toPhoto(e)); return; }
  if (drag.q) { const list = e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e], v = look(); for (const q of list) { const p = toPhoto(q), l = drag.q.p[drag.q.p.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) * v.k > 2.5 * dpr()) drag.q.p.push(p.map(n => +n.toFixed(1))); } render(); return; }
  if (drag.fresh) { const list = e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]; for (const q of list) { const p = toPhoto(q); if (['Pen', 'Highlighter'].includes(drag.o.shape)) { const l = drag.o.raw[drag.o.raw.length - 1], v = look(); if (Math.hypot(p[0] - l[0], p[1] - l[1]) * v.k > 1.5) drag.o.raw.push(p); } else drag.o.raw = [drag.o.raw[0], e.shiftKey ? square(drag.o.raw[0], p) : p]; } settle(drag.o); render(); return; }
  const o = drag.o; if (!o) return; const mid = apply(M(), o.x, o.y);
  if (drag.turn !== undefined) { let t = (Math.atan2(c[1] - mid[1], c[0] - mid[0]) - drag.turn) * 180 / Math.PI * (S().flip ? -1 : 1), a = drag.a + t, level = upright(S()), off = ((a - level) % 45 + 67.5) % 45 - 22.5; if (Math.abs(off) < 4) a -= off; o.a = a; }
  else if (drag.scale) o.s = Math.max(drag.s * Math.hypot(c[0] - mid[0], c[1] - mid[1]) / drag.scale, drag.s * .03);
  else if (drag.grab) {
    const p = toPhoto(e), v = look(), s = S(), [W, H] = size(s), A = outer(s), m = M(); let [X, Y] = apply(m, p[0] - drag.grab[0], p[1] - drag.grab[1]); const cx = v.x + (A.x + A.w / 2) * W * v.k, cy = v.y + (A.y + A.h / 2) * H * v.k, l = v.x + A.x * W * v.k, r = l + A.w * W * v.k, t = v.y + A.y * H * v.k, b = t + A.h * H * v.k;
    guides = []; if (!e.altKey) { if (Math.abs(X - cx) < 7 * dpr()) { X = cx; guides.push([cx, t, cx, b]); } if (Math.abs(Y - cy) < 7 * dpr()) { Y = cy; guides.push([l, cy, r, cy]); } }
    [o.x, o.y] = apply(m.inverse(), clamp(X, l, r), clamp(Y, t, b)); drag.moved = true;
  }
  render();
};
const square = (a, b) => { const r = upright(S()), d = spin([b[0] - a[0], b[1] - a[1]], -r), n = Math.max(Math.abs(d[0]), Math.abs(d[1])), q = spin([Math.sign(d[0]) * n, Math.sign(d[1]) * n], r); return [a[0] + q[0], a[1] + q[1]]; };
const cropTo = c => {
  const s = S(), v = look(), [W, H] = size(s), { crop: C, a, b, from } = drag, dx = (c[0] - from[0]) / v.k / W, dy = (c[1] - from[1]) / v.k / H;
  if (a === .5 && b === .5) { s.crop = { ...C, x: clamp(C.x + dx, 0, 1 - C.w), y: clamp(C.y + dy, 0, 1 - C.h) }; return; }
  let l = C.x, t = C.y, r = C.x + C.w, m = C.y + C.h; const min = .03;
  if (a === 0) l = clamp(l + dx, 0, r - min); if (a === 1) r = clamp(r + dx, l + min, 1); if (b === 0) t = clamp(t + dy, 0, m - min); if (b === 1) m = clamp(m + dy, t + min, 1);
  if (ratio) {
    const [p, q] = ratio.split(':'), k = p / q * H / W; let w = r - l, h = m - t; if (a === .5) w = h * k; else h = w / k;
    const mw = a === .5 ? 2 * Math.min(C.x + C.w / 2, 1 - C.x - C.w / 2) : a ? 1 - C.x : C.x + C.w, mh = b === .5 ? 2 * Math.min(C.y + C.h / 2, 1 - C.y - C.h / 2) : b ? 1 - C.y : C.y + C.h, f = Math.min(1, mw / w, mh / h); w *= f; h *= f;
    l = a === .5 ? C.x + C.w / 2 - w / 2 : a ? C.x : C.x + C.w - w; t = b === .5 ? C.y + C.h / 2 - h / 2 : b ? C.y : C.y + C.h - h; r = l + w; m = t + h;
  }
  s.crop = { x: l, y: t, w: r - l, h: m - t };
};
const end = e => {
  fingers.delete(e.pointerId); if (pinch) { if (fingers.size < 2) pinch = null; if (z < 1.02) { z = 1; pan = [0, 0]; } render(); return; }
  if (!drag) return; const d = drag; drag = null; guides = [];
  if (d.fresh) { delete d.o.raw; const o = d.o; if (o.type === 'fix') { erase(o); render(); return; } if (['Box', 'Circle', 'Line', 'Arrow'].includes(o.shape) && Math.max(...reach(o)) < o.w * .8) S().items = S().items.filter(i => i !== o); keep(); render(); return; }
  if (d.mask || d.crop || d.o || d.q) keep(); render();
};
over.onpointerup = over.onpointercancel = end;
over.ondblclick = e => { if (sel && sel.type === 'text') { pickTool('text', true); const t = $('words'); if (t) { t.focus(); t.select(); } } };
const hover = e => { if (e.pointerType === 'touch') return; const c = toCanvas(e); let k = ['draw', 'blur', 'erase', 'light'].includes(tool) || maskMode ? 'crosshair' : space ? 'grab' : ''; if (!k && sel && tool !== 'crop') { const q = corners(M().multiply(itemMatrix(S(), sel)), sel); if (near(c, spinKnob(q))) k = 'grab'; else if (q.some(p => near(c, p))) k = 'nwse-resize'; } if (!k && tool !== 'crop') { const p = toPhoto(e), v = look(); if (S().items.some(o => !o.hide && !['fix', 'patch', 'light'].includes(o.type) && touches(S(), o, ...p, 6 / v.k))) k = 'move'; } if (tool === 'crop') k = 'move'; over.style.cursor = k; };
const zoomAt = (n, [cx, cy], z0 = z, p0 = pan) => { const r = stage.getBoundingClientRect(), foot = isWide() ? 92 : 74, pad = isWide() ? 36 : 14, x = cx - r.left - r.width / 2, y = cy - r.top - (r.height - foot + pad) / 2; z = n; pan = [x - (x - p0[0]) * n / z0, y - (y - p0[1]) * n / z0]; };
stage.addEventListener('wheel', e => { if (!doc.img) return; e.preventDefault(); if (e.ctrlKey || e.metaKey || !e.shiftKey && Math.abs(e.deltaY) >= 50 && !e.deltaX) zoomAt(clamp(z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), .5, 12), [e.clientX, e.clientY]); else if (z > 1) pan = [pan[0] - e.deltaX, pan[1] - e.deltaY]; else return; if (z < 1.02 && z > .98) { z = 1; pan = [0, 0]; } render(); }, { passive: false });

// ---- Saving the photo
const save = $('save'), KIND = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' }; let kind = 'image/jpeg', long = 0, saved;
const clearBits = () => { const s = S(); return s.cut && s.back === 'clear' && !(s.fill !== 'clear' && (s.fit || s.rim)) || s.fill === 'clear' && (s.fit || s.rim || s.round) || s.round > 0 && s.fill !== 'color' && !s.fit && !s.rim; };
const openSave = () => { if (!doc.img) return; if (sel && sel.type === 'text' && !sel.text.trim()) drop(); kind = clearBits() || doc.type === 'image/png' ? 'image/png' : 'image/jpeg'; long = 0; buildSave(); save.showModal(); };
const buildSave = () => {
  const s = S(), [W, H] = size(s), A = outer(s), w = A.w * W, t = A.h * H, big = Math.max(w, t), dims = l => { const k = l ? Math.min(1, l / big) : Math.min(1, Math.sqrt(MOST / (w * t)), 16000 / big); return `${Math.round(w * k)} × ${Math.round(t * k)}`; };
  const pickKind = el('div', { className: 'chips' }), pickSize = el('div', { className: 'chips' });
  for (const k in KIND) { const b = btn(KIND[k], () => { kind = k; buildSave(); }); b.ariaPressed = kind === k; pickKind.append(b); }
  for (const [l, n] of [[0, 'Full size'], [2048, 'Large'], [1080, 'Social']]) { if (l && l >= big) continue; const b = btn(n, () => { long = l; buildSave(); }); b.ariaPressed = long === l; pickSize.append(b); }
  save.replaceChildren(el('h2', { textContent: 'Save your photo' }), h('Type'), pickKind, kind === 'image/jpeg' && clearBits() ? hint('JPG can\'t be see-through, so the clear parts will be white. Use PNG to keep them clear.') : null, h('Size'), pickSize, el('p', { className: 'hint', textContent: dims(long) + ' pixels' }), btn('Download', () => download(), { i: 'download', cls: 'main wide' }), el('div', { className: 'chips' }, navigator.clipboard && window.ClipboardItem ? btn('Copy', copyOut, { i: 'copy' }) : null, navigator.canShare && matchMedia('(pointer: coarse)').matches ? btn('Share', shareOut, { i: 'share' }) : null, btn('Close', () => save.close())));
  save.replaceChildren(...[...save.childNodes].filter(n => n.nodeType === 1));
};
const produce = async type => { await document.fonts.ready; await new Promise(r => setTimeout(r, 30)); let cv = finish(real(S()), long); if (type === 'image/jpeg') { const c = make(cv.width, cv.height), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0); cv = c; } const b = await new Promise(r => cv.toBlob(r, type, .93)); if (!b) throw new Error('empty'); return b; };
const attempt = f => work(async () => { note('Getting your photo ready', true); try { await f(); } catch (e) { console.error(e); note('That didn\'t work. Try a smaller size.'); } });
const fileName = t => `${doc.name}-edit.${{ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[t]}`;
const download = () => attempt(async () => { const b = await produce(kind), a = el('a', { href: URL.createObjectURL(b), download: fileName(b.type) }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); saved = past[now]; save.close(); note('Saved. Your original is unchanged.'); });
const copyOut = () => attempt(async () => { await navigator.clipboard.write([new ClipboardItem({ 'image/png': produce('image/png') })]); save.close(); note('Copied. Paste it anywhere.'); });
const shareOut = () => attempt(async () => { const b = await produce(kind), f = new File([b], fileName(b.type), { type: b.type }); note(''); try { await navigator.share({ files: [f] }); save.close(); } catch (e) { if (e.name !== 'AbortError') throw e; } });
save.onclick = e => { if (e.target === save) save.close(); };

// ---- The "/" bar
const say = $('say'), ask = $('ask'), ideas = $('ideas'); let pickAt = -1;
const suggest = () => {
  const t = ask.value.trim(), list = understand(t); pickAt = -1;
  const show = document.activeElement === ask; ideas.hidden = !show; if (!show) return;
  ideas.replaceChildren(...(t ? list.length ? [el('div', { className: 'plan' }, ...list.map(a => el('span', { textContent: a.label })), el('kbd', { textContent: 'Enter' }))] : [el('div', { className: 'plan none', textContent: 'Keep typing. Try "warmer", "square" or "remove the background".' })] : IDEAS.map(i => btn(i, () => { ask.value = i; ask.focus(); go(); }))));
};
const go = async () => { const t = ask.value.trim(); if (!t) return; if (!doc.img) { wanted = t; $('file').click(); note('Now pick a photo, and I\'ll do that to it.'); return; } if (await run(t)) { ask.value = ''; ideas.hidden = true; } else suggest(); };
say.onsubmit = e => { e.preventDefault(); go(); }; ask.oninput = suggest; ask.onfocus = suggest; ask.onblur = () => setTimeout(() => { ideas.hidden = true; }, 160); ideas.onpointerdown = e => e.preventDefault();

// ---- Buttons, keys, files
$('undo').onclick = () => step(-1); $('redo').onclick = () => step(1); $('open').onclick = () => $('file').click(); $('savebtn').onclick = openSave;
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && editing() && now > 0 && past[now] !== saved && !confirm('Open a new photo? You haven\'t saved your changes to this one.')) return; open(f); }; $('add').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) addPic(f); };
$('back').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f || !doc.img) return; try { const id = 'b' + uid(); pics[id] = await bitmap(f, 3000); cutOut({ back: 'pic', backPic: id }); } catch { note('That picture couldn\'t be opened. Try a JPG, PNG or WebP.'); } };
// A blank page to make something from nothing.
const blank = $('blank'); let page = ['Square', 2000, 2000], paper = '#ffffff';
const buildBlank = () => {
  const sizes = el('div', { className: 'chips' }), colors = el('div', { className: 'swatches' }), custom = el('input', { type: 'color', value: paper, title: 'Pick any color', ariaLabel: 'Pick any color', oninput: e => { paper = e.target.value; } });
  for (const s of [['Square', 2000, 2000], ['Portrait', 1600, 2000], ['Story', 1350, 2400], ['Wide', 2400, 1350]]) { const b = btn(s[0], () => { page = s; buildBlank(); }); b.ariaPressed = page[0] === s[0]; sizes.append(b); }
  for (const c of ['#ffffff', '#111111', '#ff4f1f', '#ffd23f', '#2fa84f', '#2f6bff', '#ff6fae', '#eadfce']) { const b = btn('', () => { paper = c; buildBlank(); }, { title: c }); b.style.background = c; b.ariaPressed = paper === c; colors.append(b); }
  colors.append(custom); blank.replaceChildren(el('h2', { textContent: 'Start with a blank page' }), h('Shape'), sizes, h('Color'), colors, btn('Start', async () => { blank.close(); const c = make(page[1], page[2]), g = c.getContext('2d'); g.fillStyle = paper; g.fillRect(0, 0, c.width, c.height); await open(new File([await new Promise(r => c.toBlob(r, 'image/png'))], page[0].toLowerCase() + '.png', { type: 'image/png' })); if (editing()) pickTool('text'); }, { cls: 'main wide' }), btn('Close', () => blank.close(), { cls: 'wide' }));
};
$('newpage').onclick = () => { buildBlank(); blank.showModal(); }; blank.onclick = e => { if (e.target === blank) blank.close(); };
const cmp = $('compare'); cmp.onpointerdown = e => { cmp.setPointerCapture(e.pointerId); compare = true; render(); }; cmp.onpointerup = cmp.onpointercancel = () => { compare = false; render(); }; cmp.onkeydown = e => { if ([' ', 'Enter'].includes(e.key) && !e.repeat) { e.preventDefault(); compare = true; render(); } }; cmp.onkeyup = () => { compare = false; render(); }; cmp.oncontextmenu = e => e.preventDefault();
$('home').onclick = async e => { e.preventDefault(); if (editing()) { mode(false); await offer(); } };
const typing = e => /^(TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.tagName === 'INPUT' && e.target.type === 'text';
addEventListener('keydown', e => {
  if (save.open || blank.open) return; const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { if (document.activeElement === ask) ask.blur(); else if (e.target.id === 'words') e.target.blur(); else { sel = null; render(); } return; }
  if (typing(e)) return; if (e.key === '/' && !cmd) { e.preventDefault(); ask.focus(); return; } if (!doc.img) return;
  if (cmd && k === 'z') { e.preventDefault(); step(e.shiftKey ? 1 : -1); } else if (cmd && k === 'y') { e.preventDefault(); step(1); } else if (cmd && k === 's') { e.preventDefault(); openSave(); } else if (cmd && k === 'd') { e.preventDefault(); copyItem(); }
  else if (cmd && k === '0') { e.preventDefault(); z = 1; pan = [0, 0]; render(); } else if (cmd) return;
  else if (e.key === ' ' && e.target === document.body) { e.preventDefault(); space = true; over.style.cursor = 'grab'; }
  else if (sel && ['Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); drop(); }
  else if (sel && e.key.startsWith('Arrow') && e.target.type !== 'range') { e.preventDefault(); const n = (e.shiftKey ? 10 : 1) * 2 * dpr(), m = M(), [X, Y] = apply(m, sel.x, sel.y), q = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key]; [sel.x, sel.y] = apply(m.inverse(), X + q[0], Y + q[1]); keep(); render(); }
  else if (k === '[' || k === ']') { const b = { draw: 'pen', blur: 'blur', erase: 'erase', cut: 'mask' }[tool]; if (b) { brush[b] = clamp(brush[b] + (k === ']' ? 2 : -2), 1, 40); render(); } }
});
addEventListener('keyup', e => { if (e.key === ' ') { space = false; over.style.cursor = ''; } });
const editing = () => document.body.classList.contains('editing') && doc.img;
const take = files => { const f = [...files].find(f => f.type.startsWith('image/') || /\.(hei[cf]|jpe?g|png|webp|gif|avif)$/i.test(f.name)); if (!f) return false; if (editing()) addPic(f); else open(f); return true; };
document.addEventListener('paste', e => { if (take(e.clipboardData.files)) e.preventDefault(); });
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('over'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('over'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('over'); take(e.dataTransfer.files); });
new ResizeObserver(render).observe(stage); document.fonts.addEventListener('loadingdone', () => { forget(); render(); });
for (const b of document.querySelectorAll('[data-try]')) b.onclick = async () => { const r = await fetch(b.dataset.try), f = new File([await r.blob()], b.dataset.try.split('/').pop(), { type: 'image/jpeg' }); if (b.dataset.say) wanted = b.dataset.say; open(f); };
const offer = async () => { try { const w = await get('last'); $('resume').hidden = !w; if (w) $('resume').onclick = () => doc.img && doc.file === w.file ? (mode(true), render()) : resume(w).catch(() => note('Your last photo couldn\'t be opened again.')); } catch { $('resume').hidden = true; } };
$('undo').append(icon('arrow-back-up')); $('redo').append(icon('arrow-forward-up')); $('compare').prepend(icon('eye')); $('pick').onclick = () => $('file').click(); $('heroask').append(say);
$('forget').onclick = async () => { await put('last').catch(() => 0); $('resume').hidden = true; $('forget').replaceWith('Forgotten.'); };

// The front page demo: every picture in it was made by typing that line into this editor.
const DEMO = ['the original', 'golden', 'blur the background', 'make the background sky blue', 'black and white', 'write "FIVE MORE MINUTES" at the bottom'];
(async () => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.querySelector('.shots'), words = $('typed'), wait = ms => new Promise(r => setTimeout(r, ms)); let seen = true; new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(box);
  for (let i = 1; ; i = (i + 1) % DEMO.length) {
    await wait(i === 1 ? 1600 : 2600); while (!seen || document.hidden || editing()) await wait(500);
    const img = el('img', { src: `/img/demo-${i}.webp`, alt: '' }); await img.decode().catch(() => 0);
    if (i) for (let n = 0; n <= DEMO[i].length; n++) { words.textContent = DEMO[i].slice(0, n); await wait(38); } else words.textContent = DEMO[0];
    await wait(260); img.className = 'new'; box.append(img); await wait(950); while (box.children.length > 1) box.firstChild.remove();
  }
})();
offer(); marks(); document.fonts.load('400 20px Anton').catch(() => 0);
if (location.search.includes('test')) window.__edit = { doc, pics, run, S, draw, look, M, pickTool, finish, open, cutOut, erase, get sel() { return sel; }, set sel(o) { sel = o; }, keep, apply, itemMatrix, corners, upright };
