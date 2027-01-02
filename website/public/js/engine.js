// The photo, everything added to it, and how it is all painted.
// Items are stored in photo pixels measured from the photo's middle, so they stick to the photo however it is turned.
import { applyTone, flat, LOOKS, TONES } from './tone.js';

export const make = (w = 1, h = 1) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// iPhones and iPads can't hold a picture bigger than this.
export const MOST = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 ? 1.6e7 : 6e7;
// Our own blur, because Safari has none for canvases. Shrinks first, so a big blur is as quick as a small one.
export const blurred = (src, r) => {
  const k = Math.min(1, 5 / Math.max(r, .01)), w = Math.max(1, Math.ceil(src.width * k)), h = Math.max(1, Math.ceil(src.height * k));
  let from = src; while (from.width > w * 2 && from.height > h * 2) { const t = make(from.width / 2, from.height / 2), c = t.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(from, 0, 0, t.width, t.height); from = t; }
  const small = make(w, h), g = small.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, w, h);
  const im = g.getImageData(0, 0, w, h), d = im.data, n = w * h, a = new Float32Array(n * 4), b = new Float32Array(n * 4), R = Math.max(1, Math.round(r * k * .98));
  for (let i = 0; i < n * 4; i += 4) { const t = d[i + 3] / 255; a[i] = d[i] * t; a[i + 1] = d[i + 1] * t; a[i + 2] = d[i + 2] * t; a[i + 3] = d[i + 3]; }
  const run = (s, o, lines, len, line, step) => { for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) { const at = i => (l * line + Math.min(len - 1, Math.max(0, i)) * step) * 4 + c; let t = 0; for (let i = -R; i <= R; i++) t += i < 0 || i >= len ? 0 : s[at(i)]; for (let i = 0; i < len; i++) { o[at(i)] = t / (2 * R + 1); if (i + R + 1 < len) t += s[at(i + R + 1)]; if (i - R >= 0) t -= s[at(i - R)]; } } };
  for (let i = 0; i < 3; i++) { run(a, b, h, w, w, 1); run(b, a, w, h, 1, w); }
  for (let i = 0; i < n * 4; i += 4) { const t = a[i + 3] / 255 || 1; d[i] = a[i] / t; d[i + 1] = a[i + 1] / t; d[i + 2] = a[i + 2] / t; d[i + 3] = a[i + 3]; }
  g.putImageData(im, 0, 0); if (k === 1) return small;
  const out = make(src.width, src.height), c = out.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, out.width, out.height); return out;
};
const rad = d => d * Math.PI / 180;

export const FONTS = {
  Clean: ['"Instrument Sans"', 700], Poster: ['Anton', 400], Classic: ['"Playfair Display"', 700], Round: ['Fredoka', 600],
  Marker: ['"Permanent Marker"', 400], Script: ['Pacifico', 400], Neat: ['Caveat', 700], Typed: ['"Space Mono"', 700],
};

export const fresh = () => ({
  rot: 0, flip: false, tilt: 0, crop: { x: 0, y: 0, w: 1, h: 1 },
  tone: flat(), look: 'Original', much: 100,
  cut: '', back: 'clear', backColor: '#ffffff', backBlur: 45, backPic: '', ring: 0,
  fit: '', rim: 0, round: 0, fill: 'blur', fillColor: '#ffffff', items: [],
});

export const pics = {};            // pictures and masks by name, kept out of the undo history
export const doc = { img: null, small: null, S: fresh(), auto: {}, name: 'photo', type: 'image/jpeg' };

export const size = S => { const { width: w, height: h } = doc.img; return S.rot % 2 ? [h, w] : [w, h]; };
export const zoomFor = S => { const [W, H] = size(S), a = rad(Math.abs(S.tilt)); return Math.cos(a) + Math.sin(a) * Math.max(W / H, H / W); };

// The crop plus any frame round it, in parts of the turned photo.
export const outer = S => {
  const C = S.crop, [W, H] = size(S), edge = S.rim / 50 * Math.max(C.w * W, C.h * H);
  let w = C.w * W + edge, h = C.h * H + edge;
  if (S.fit) { const [a, b] = S.fit.split(':'); if (w / h < a / b) w = h * a / b; else h = w * b / a; }
  return { x: C.x + (C.w - w / W) / 2, y: C.y + (C.h - h / H) / 2, w: w / W, h: h / H };
};

// Photo pixels to canvas pixels. v = { k, x, y }: scale, and where the turned photo's corner sits.
export const matrix = (S, v) => {
  const [W, H] = size(S), z = zoomFor(S);
  return new DOMMatrix().translate(v.x + W * v.k / 2, v.y + H * v.k / 2).scale(v.k).rotate(S.tilt).scale(z).scale(S.flip ? -1 : 1, 1).rotate(S.rot * 90);
};
export const apply = (m, x, y) => { const p = m.transformPoint({ x, y }); return [p.x, p.y]; };
// The angle that makes something look level on screen right now.
export const upright = S => S.flip ? S.tilt - S.rot * 90 : -(S.tilt + S.rot * 90);
export const itemMatrix = (S, o) => new DOMMatrix().translate(o.x, o.y).rotate(o.a).scale(o.s).scale((o.type === 'text' ? S.flip : o.m) ? -1 : 1, 1);

const probe = make().getContext('2d');
export const setFont = (g, o) => { const [f, w] = FONTS[o.font] || FONTS.Clean; g.font = `${w} 100px ${f}, sans-serif`; };
export const LINE = 118;
// Half width and half height of an item before it is turned or scaled.
export const reach = o => {
  if (o.type === 'pic') return [o.w / 2, o.h / 2];
  if (o.type === 'text') {
    setFont(probe, o); const lines = o.text.split('\n');
    return [Math.max(20, ...lines.map(t => probe.measureText(t).width)) / 2 + 34, lines.length * LINE / 2 + 12];
  }
  let w = 0, h = 0; for (const [x, y] of o.p) { w = Math.max(w, Math.abs(x)); h = Math.max(h, Math.abs(y)); }
  return [w + o.w / 2, h + o.w / 2];
};

const inkPath = (g, o) => {
  const [a, b] = [o.p[0], o.p[o.p.length - 1]];
  g.beginPath(); g.lineCap = g.lineJoin = 'round'; g.lineWidth = o.w;
  if (o.shape === 'Box') g.roundRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), o.w * .6);
  else if (o.shape === 'Circle') g.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, 7);
  else if (o.shape === 'Line' || o.shape === 'Arrow') {
    g.moveTo(...a); g.lineTo(...b);
    if (o.shape === 'Arrow') {
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.min(o.w * 4.2, Math.hypot(b[0] - a[0], b[1] - a[1]) * .6);
      for (const d of [2.55, -2.55]) { g.moveTo(...b); g.lineTo(b[0] + Math.cos(t + d) * l, b[1] + Math.sin(t + d) * l); }
    }
  } else {
    g.moveTo(...a);
    for (let i = 1; i < o.p.length - 1; i++) { const [x, y] = o.p[i], [X, Y] = o.p[i + 1]; g.quadraticCurveTo(x, y, (x + X) / 2, (y + Y) / 2); }
    g.lineTo(b[0], b[1] + (o.p.length < 3 ? .01 : 0));
  }
};
// Does this photo point touch the item?
export const touches = (S, o, x, y, slack) => {
  const [X, Y] = apply(itemMatrix(S, o).inverse(), x, y), [w, h] = reach(o);
  if (Math.abs(X) > w + slack / o.s || Math.abs(Y) > h + slack / o.s) return false;
  if (o.type === 'text' || o.type === 'pic') return true;
  inkPath(probe, o); probe.lineWidth = Math.max(o.w, 2 * slack / o.s);
  if (probe.isPointInStroke(X, Y)) return true;
  return o.fill ? probe.isPointInPath(X, Y) : false;
};

const setM = (g, m) => g.setTransform(m);
// Swaps what is under a stroke for something else, leaving nothing behind.
const swap = (g, layer, fill) => {
  const c = layer.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out'; g.drawImage(layer, 0, 0);
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-in'; fill(c);
  g.globalCompositeOperation = 'lighter'; g.drawImage(layer, 0, 0); g.globalCompositeOperation = 'source-over';
};

const ink = o => { const v = parseInt(o.slice(1), 16); return .3 * (v >> 16) + .59 * (v >> 8 & 255) + .11 * (v & 255) > 145 ? '#111' : '#fff'; };
const paintItem = (g, S, M, o) => {
  const m = M.multiply(itemMatrix(S, o)), cv = g.canvas;
  if (o.type === 'blur') {
    const layer = make(cv.width, cv.height), c = layer.getContext('2d');
    setM(c, m); inkPath(c, o); c.strokeStyle = '#000'; c.stroke();
    if (o.shape === 'Box' || o.shape === 'Circle') { c.fill(); }
    const u = Math.hypot(m.a, m.b) / o.s, long = Math.max(doc.img.width, doc.img.height) * u;
    // At least a twelfth of the photo, so big letters can't be read through it.
    const block = Math.max(o.w * o.s * u / 2, long / 12) * (o.style === 'Pixels' ? .5 : 1), tiny = make(Math.ceil(cv.width / block) + 1, Math.ceil(cv.height / block) + 1), t = tiny.getContext('2d');
    // The grid hangs on the photo, so the screen and the saved file match.
    const [ax, ay] = [((M.e % block) + block) % block - block, ((M.f % block) + block) % block - block];
    t.imageSmoothingQuality = 'high';
    const mid = make(tiny.width * 8, tiny.height * 8), n = mid.getContext('2d'); n.imageSmoothingQuality = 'high';
    n.drawImage(cv, -ax / block * 8, -ay / block * 8, cv.width / block * 8, cv.height / block * 8); t.drawImage(mid, 0, 0, tiny.width, tiny.height);
    swap(g, layer, c => { c.imageSmoothingEnabled = o.style !== 'Pixels'; c.imageSmoothingQuality = 'high'; c.drawImage(tiny, ax, ay, tiny.width * block, tiny.height * block); });
    return;
  }
  setM(g, m); g.globalAlpha = (o.alpha ?? 100) / 100;
  if (o.type === 'pic') { if (pics[o.pic]) { g.imageSmoothingQuality = 'high'; g.drawImage(pics[o.pic], -o.w / 2, -o.h / 2, o.w, o.h); } }
  else if (o.type === 'text') {
    const lines = o.text.split('\n'), [w, h] = reach(o);
    setFont(g, o); g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
    if (o.style === 'Label') { g.fillStyle = o.color; g.beginPath(); g.roundRect(-w, -h, 2 * w, 2 * h, 26); g.fill(); }
    lines.forEach((t, i) => {
      const y = (i - (lines.length - 1) / 2) * LINE + 4;
      if (o.style === 'Outline') { g.lineWidth = 12; g.strokeStyle = ink(o.color) === '#fff' ? '#ffffffd0' : '#000000c0'; g.strokeText(t, 0, y); }
      if (o.style === 'Shadow') { const u = Math.hypot(m.a, m.b); g.shadowColor = '#000b'; g.shadowBlur = 22 * u; g.shadowOffsetY = 5 * u; }
      g.fillStyle = o.style === 'Label' ? ink(o.color) : o.color; g.fillText(t, 0, y); g.shadowColor = '#0000'; g.shadowBlur = g.shadowOffsetY = 0;
    });
  } else {
    inkPath(g, o); g.strokeStyle = g.fillStyle = o.color;
    if (o.shape === 'Highlighter') { g.globalAlpha *= .42; g.globalCompositeOperation = 'multiply'; g.lineCap = 'butt'; }
    if (o.fill) g.fill(); g.stroke(); g.globalCompositeOperation = 'source-over';
  }
  g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0);
};

// ---- Fix: covers a spot with the nearby patch whose surroundings match best.
const strokeOf = (o, k, grow = 1) => { const c = make(doc.img.width * k, doc.img.height * k), g = c.getContext('2d'); g.setTransform(new DOMMatrix().scale(k).translate(doc.img.width / 2, doc.img.height / 2).multiply(itemMatrix(doc.S, o))); inkPath(g, o); g.lineWidth = o.w * grow; g.stroke(); return c; };
const mend = (cv, o, k) => {
  const g = cv.getContext('2d', { willReadFrequently: true }), W = doc.img.width, H = doc.img.height, r = o.w * o.s / 2;
  const pts = o.p.map(p => apply(itemMatrix(doc.S, o), ...p)), xs = pts.map(p => p[0] + W / 2), ys = pts.map(p => p[1] + H / 2);
  const x = Math.floor((Math.min(...xs) - 2 * r) * k), y = Math.floor((Math.min(...ys) - 2 * r) * k), w = Math.ceil((Math.max(...xs) + 2 * r) * k) - x, h = Math.ceil((Math.max(...ys) + 2 * r) * k) - y;
  const hard = make(w, h), c0 = hard.getContext('2d', { willReadFrequently: true });
  c0.setTransform(new DOMMatrix().translate(-x, -y).scale(k).translate(W / 2, H / 2).multiply(itemMatrix(doc.S, o))); inkPath(c0, o); c0.stroke();
  const layer = blurred(hard, r * k / 6), c = layer.getContext('2d');
  const patch = make(w, h), q = patch.getContext('2d', { willReadFrequently: true });
  q.drawImage(cv, -x - o.from[0] * k, -y - o.from[1] * k);
  const d = q.getImageData(0, 0, w, h), a = d.data;
  for (let i = 0; i < a.length; i += 4) { a[i] += o.shift[0]; a[i + 1] += o.shift[1]; a[i + 2] += o.shift[2]; }
  q.putImageData(d, 0, 0);
  g.save(); g.setTransform(1, 0, 0, 1, x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.globalCompositeOperation = 'destination-out'; g.drawImage(layer, 0, 0);
  c.globalCompositeOperation = 'source-in'; c.drawImage(patch, 0, 0);
  g.globalCompositeOperation = 'lighter'; g.drawImage(layer, 0, 0); g.restore();
};
export const findPatch = (o, others) => {
  const W = doc.img.width, H = doc.img.height, k = Math.min(1, 420 / Math.max(W, H)), cv = mended(others.filter(isMend), k), w = cv.width, h = cv.height;
  const d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, R = Math.max(2, o.w * o.s / 2 * k), P = [], ring = [];
  for (const p of o.p) {
    const [x, y] = apply(itemMatrix(doc.S, o), ...p), X = (x + W / 2) * k, Y = (y + H / 2) * k, [a, b] = P[P.length - 1] || [X - .1, Y], n = Math.max(1, Math.ceil(Math.hypot(X - a, Y - b) / R));
    for (let i = 1; i <= n; i++) P.push([a + (X - a) * i / n, b + (Y - b) * i / n]);
  }
  // Never copy from under a blur.
  const veil = make(w, h), v = veil.getContext('2d', { willReadFrequently: true });
  for (const b of doc.S.items.filter(i => i.type === 'blur')) { v.drawImage(strokeOf(b, k, 1 + 1.5 * o.w * o.s / (b.w * b.s)), 0, 0, w, h); if (b.shape === 'Box' || b.shape === 'Circle') { v.setTransform(new DOMMatrix().scale(k).translate(W / 2, H / 2).multiply(itemMatrix(doc.S, b))); inkPath(v, b); v.fill(); v.setTransform(1, 0, 0, 1, 0, 0); } }
  const hidden = v.getImageData(0, 0, w, h).data;
  const away = (x, y, r) => P.every(([a, b]) => Math.hypot(x - a, y - b) > r), inside = (x, y, r = 0) => Math.min(x, y, w - 1 - x, h - 1 - y) >= r, at = (x, y) => (Math.round(y) * w + Math.round(x)) * 4;
  for (const [a, b] of P) for (let t = 0; t < 6.2; t += .4) { const x = a + Math.cos(t) * R * 1.35, y = b + Math.sin(t) * R * 1.35; if (inside(x, y) && away(x, y, R * 1.25)) ring.push([x, y]); }
  if (!ring.length) return false;
  const middle = a => a.sort((x, y) => x - y)[a.length >> 1];
  const usual = P.map(([a, b]) => { const near = ring.filter(([x, y]) => Math.hypot(x - a, y - b) < R * 2), by = near.length ? near : ring; return [0, 1, 2].map(c => middle(by.map(([x, y]) => d[at(x, y) + c]))); });
  const inner = [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]].map(([x, y]) => [x * R, y * R]);
  let best = 1e9; delete o.from;
  for (let far = 2.4; far < 40; far *= 1.2) for (let t = 0; t < 6.2; t += .2) {
    const X = Math.cos(t) * R * far, Y = Math.sin(t) * R * far;
    if (!P.every(([a, b]) => inside(a + X, b + Y, R * 1.4) && away(a + X, b + Y, R * 2.2) && !hidden[at(a + X, b + Y) + 3])) continue;
    const pairs = ring.filter(([x, y]) => inside(x + X, y + Y)).map(([x, y]) => [at(x, y), at(x + X, y + Y)]);
    if (!pairs.length) continue;
    const shift = [0, 1, 2].map(c => clamp(middle(pairs.map(([i, j]) => d[i + c] - d[j + c])), -40, 40));
    let cost = far, odd = 0;
    for (const c of [0, 1, 2]) {
      cost += Math.abs(shift[c]) * .3 + pairs.reduce((n, [i, j]) => n + Math.abs(d[i + c] - d[j + c] - shift[c]), 0) / pairs.length;
      P.forEach(([a, b], i) => { for (const [x, y] of inner) odd = Math.max(odd, Math.abs(d[at(a + X + x, b + Y + y) + c] + shift[c] - usual[i][c])); });
    }
    cost += odd * .4;
    if (cost < best) { best = cost; o.shift = shift; o.from = [X / k, Y / k]; }
  }
  return !!o.from;
};
// Spots that change the photo itself: a borrowed patch, or one the eraser model drew.
const isMend = o => !o.hide && (o.type === 'fix' && !!o.from || o.type === 'patch');
let mendKey, mendCv;
const mended = (fixes, k) => {
  const key = JSON.stringify([doc.id, k, fixes.map(f => [f.p, f.w, f.x, f.y, f.s, f.a, f.from, f.pic])]);
  if (key === mendKey) return mendCv;
  const src = k <= .999 && doc.small && doc.small.width >= doc.img.width * k - 1 ? doc.small : doc.img, cv = make(doc.img.width * k, doc.img.height * k), g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, cv.width, cv.height);
  for (const f of fixes) { if (f.type === 'fix') mend(cv, f, k); else if (pics[f.pic]) g.drawImage(pics[f.pic], (f.x - f.w / 2 + doc.img.width / 2) * k, (f.y - f.h / 2 + doc.img.height / 2) * k, f.w * k, f.h * k); }
  if (k > .5) { mendKey = key; mendCv = cv; }
  return cv;
};

export const toneOf = S => {
  const L = S.look === 'Auto' ? doc.auto : LOOKS[S.look] || {}, t = S.much / 100, out = {};
  for (const k in TONES) out[k] = clamp((L[k] || 0) * t + (S.tone[k] || 0), -100, 100);
  if (L.lo) out.lo = L.lo.map(v => v * t); if (L.hi) out.hi = L.hi.map(v => v * t);
  return out;
};

const rectOn = (S, v, C) => { const [W, H] = size(S); return [v.x + C.x * W * v.k, v.y + C.y * H * v.k, C.w * W * v.k, C.h * H * v.k]; };
const clean = (q, v) => { const [x, y, w, h] = q; return v ? q : [Math.round(x), Math.round(y), Math.round(x + w) - Math.round(x), Math.round(y + h) - Math.round(y)]; };

// Light and color changed only where it was painted. Strokes are kept in photo positions, so they turn and crop with it.
const isLight = o => o.type === 'light' && !o.hide && o.strokes.length > 0 && Object.values(o.tone).some(Boolean);
const paintLight = (cv, S, M, o, at) => {
  const k = Math.min(1, 900 / Math.max(cv.width, cv.height)), mask = make(cv.width * k, cv.height * k), m = mask.getContext('2d'), grow = Math.hypot(M.a, M.b) * k;
  m.setTransform(new DOMMatrix().scale(mask.width / cv.width, mask.height / cv.height).multiply(M)); m.lineCap = m.lineJoin = 'round';
  let wide = 0;
  for (const q of o.strokes) { m.globalCompositeOperation = q.off ? 'destination-out' : 'source-over'; m.lineWidth = q.w; wide = Math.max(wide, q.w); m.beginPath(); q.p.forEach((p, i) => m[i ? 'lineTo' : 'moveTo'](...p)); if (q.p.length < 2) m.lineTo(q.p[0][0] + .1, q.p[0][1]); m.stroke(); }
  const soft = blurred(mask, Math.max(1, wide * grow * .16)), lit = make(cv.width, cv.height), l = lit.getContext('2d'), g = cv.getContext('2d');
  l.drawImage(cv, 0, 0); applyTone(lit, { ...flat(), ...o.tone }, at);
  l.globalCompositeOperation = 'destination-in'; l.imageSmoothingQuality = 'high'; l.drawImage(soft, 0, 0, cv.width, cv.height);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-atop'; g.drawImage(lit, 0, 0); g.restore();
};

// The photo itself: fixes, light, background and frame, but nothing added on top.
const paintGround = (cv, S, v, { whole = false } = {}) => {
  const g = cv.getContext('2d'), [W, H] = size(S), M = matrix(S, v), z = zoomFor(S), iw = doc.img.width, ih = doc.img.height;
  const crop = clean(rectOn(S, v, whole ? { x: 0, y: 0, w: 1, h: 1 } : S.crop)), all = clean(rectOn(S, v, whole ? { x: 0, y: 0, w: 1, h: 1 } : outer(S)));
  const fixes = S.items.filter(isMend), full = Math.min(1, 2600 / Math.max(iw, ih));
  const src = fixes.length ? mended(fixes, v.k * z <= full * 1.05 ? full : 1) : v.k * z <= doc.small.width / iw * 1.05 ? doc.small : doc.img;
  const put = c => { c.imageSmoothingQuality = 'high'; c.setTransform(M); c.drawImage(src, -iw / 2, -ih / 2, iw, ih); c.setTransform(1, 0, 0, 1, 0, 0); };
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); put(g);
  applyTone(cv, toneOf(S), { box: crop, unit: Math.max(W, H) * v.k, off: [v.x, v.y] });
  for (const o of S.items) if (isLight(o)) paintLight(cv, S, M, o, { box: crop, unit: Math.max(W, H) * v.k, off: [v.x, v.y] });
  const mask = S.cut && pics[S.cut];
  let behind;
  if (mask) {
    if (['blur', 'mono', 'dark'].includes(S.back)) { behind = make(cv.width, cv.height); behind.getContext('2d').drawImage(cv, 0, 0); }
    if (S.back === 'mono' || S.back === 'dark') applyTone(behind, { ...flat(), ...(S.back === 'mono' ? { color: -100 } : { exposure: -62, color: -22 }) }, { box: crop, unit: Math.max(W, H) * v.k, off: [v.x, v.y] });
    g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.setTransform(M); g.drawImage(mask, -iw / 2, -ih / 2, iw, ih); g.setTransform(1, 0, 0, 1, 0, 0);
  }
  if (mask && S.ring) {
    // A white edge round the subject, like a cut-out sticker.
    const edge = make(cv.width, cv.height), e = edge.getContext('2d'), shape = make(cv.width, cv.height), q = shape.getContext('2d'), r = S.ring / 100 * Math.max(W, H) * v.k / 24;
    q.drawImage(cv, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff'; q.fillRect(0, 0, cv.width, cv.height);
    for (const d of [r, r * .5]) for (let i = 0; i < 36; i++) e.drawImage(shape, Math.cos(i * Math.PI / 18) * d, Math.sin(i * Math.PI / 18) * d);
    g.globalCompositeOperation = 'destination-over'; g.drawImage(edge, 0, 0);
  }
  const framed = !whole && (S.fit || S.rim), rr = framed || S.round ? S.round / 100 * Math.min(crop[2], crop[3]) / 2 : 0;
  g.globalCompositeOperation = 'destination-over';
  if (mask && S.back === 'color') { g.fillStyle = S.backColor; g.fillRect(...crop); }
  if (mask && (S.back === 'mono' || S.back === 'dark')) g.drawImage(behind, 0, 0);
  if (mask && S.back === 'pic' && pics[S.backPic]) { const p = pics[S.backPic], k = Math.max(crop[2] / p.width, crop[3] / p.height), w = p.width * k, h = p.height * k; g.save(); g.beginPath(); g.rect(...crop); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(p, crop[0] + (crop[2] - w) / 2, crop[1] + (crop[3] - h) / 2, w, h); g.restore(); }
  if (mask && S.back === 'blur') soften(g, behind, crop, S.backBlur / 100 * Math.max(W, H) * v.k / 22);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000'; g.beginPath(); g.roundRect(...crop, whole ? 0 : rr); g.fill();
  g.globalCompositeOperation = 'destination-over';
  if (framed) {
    if (S.fill === 'color') { g.fillStyle = S.fillColor; g.fillRect(...all); }
    if (S.fill === 'blur') {
      const k = 220 / Math.max(S.crop.w * W, S.crop.h * H), small = make(S.crop.w * W * k, S.crop.h * H * k);
      paintGround(small, { ...S, fit: '', rim: 0, round: 0, back: S.back === 'clear' ? 'color' : S.back }, { k, x: -S.crop.x * W * k, y: -S.crop.y * H * k });
      // Anything blurred out stays blurred out in the border too.
      for (const o of S.items) if (o.type === 'blur' && !o.hide) paintItem(small.getContext('2d'), S, matrix(S, { k, x: -S.crop.x * W * k, y: -S.crop.y * H * k }), o);
      const pad = Math.max(all[2], all[3]) * .16, big = Math.max((all[2] + pad) / small.width, (all[3] + pad) / small.height), w = small.width * big, h = small.height * big;
      const haze = blurred(small, Math.max(all[2], all[3]) / 38 / big);
      g.save(); g.beginPath(); g.rect(...all); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(haze, all[0] + (all[2] - w) / 2, all[1] + (all[3] - h) / 2, w, h); g.restore();
    }
  }
  g.globalCompositeOperation = 'source-over';
};
// Blurs a picture without letting its edges fade out.
const soften = (g, src, box, r) => {
  const k = Math.min(1, 6 / Math.max(r, .1)), pad = Math.ceil(r * k * 3), w = Math.ceil(box[2] * k), h = Math.ceil(box[3] * k), c = make(w + 2 * pad, h + 2 * pad), q = c.getContext('2d');
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) { q.save(); q.translate(pad + (x ? (x > 0 ? 2 * w : 0) : 0), pad + (y ? (y > 0 ? 2 * h : 0) : 0)); q.scale(x ? -1 : 1, y ? -1 : 1); q.drawImage(src, ...box, 0, 0, w, h); q.restore(); }
  const f = blurred(c, r * k);
  g.imageSmoothingQuality = 'high'; g.drawImage(f, pad, pad, w, h, ...box);
};

let groundKey, ground;
export const forget = () => { groundKey = mendKey = null; };
export const paint = (cv, S, v, { whole = false, items = true, keep = false, skip } = {}) => {
  const g = cv.getContext('2d');
  if (keep) {
    const { items: list, ...rest } = S, key = JSON.stringify([doc.id, rest, list.filter(o => isMend(o) || isLight(o) || o.type === 'blur' && S.fill === 'blur' && (S.fit || S.rim)), v, whole, cv.width, cv.height]);
    if (key !== groundKey) { ground ||= make(); if (ground.width !== cv.width || ground.height !== cv.height) { ground.width = cv.width; ground.height = cv.height; } paintGround(ground, S, v, { whole }); groundKey = key; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(ground, 0, 0);
  } else paintGround(cv, S, v, { whole });
  if (!items) return;
  const M = matrix(S, v), all = rectOn(S, v, whole ? { x: 0, y: 0, w: 1, h: 1 } : outer(S));
  g.save(); g.beginPath(); g.rect(...clean(all)); g.clip();
  for (const o of S.items) {
    if (o === skip || o.hide || o.type === 'patch' || o.type === 'light') continue;
    if (o.type === 'fix') { if (o.from) continue; g.globalAlpha = .5; setM(g, M.multiply(itemMatrix(S, o))); inkPath(g, o); g.strokeStyle = '#ff5a36'; g.stroke(); g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); continue; }
    paintItem(g, S, M, o);
  }
  g.restore();
};

// The finished photo. long: the longest side wanted, or 0 for full size.
export const finish = (S, long = 0) => {
  const [W, H] = size(S), A = outer(S), w = A.w * W, h = A.h * H, k = Math.min(long ? long / Math.max(w, h) : 1, Math.sqrt(MOST / (w * h)), 16000 / Math.max(w, h), long ? 1 : 1);
  const cv = make(w * k, h * k); paint(cv, S, { k, x: -A.x * W * k, y: -A.y * H * k }); return cv;
};
