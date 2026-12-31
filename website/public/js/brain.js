// Runs one AI model on this device, off the main thread. Nothing is sent anywhere.
import * as ort from '/lib/ort.wasm.min.mjs';
ort.env.wasm.wasmPaths = '/lib/';
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(6, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
ort.env.logLevel = 'error';
const MODELS = { cut: [6, 50604907], lite: [5, 44286523], erase: [3, 28079181] };
let ready;
const part = async (url, tick) => {
  const box = await caches.open('models-1').catch(() => null), hit = box && await box.match(url).catch(() => null);
  if (hit) { const b = new Uint8Array(await hit.arrayBuffer()); tick(b.length); return b; }
  const r = await fetch(url); if (!r.ok) throw new Error('model ' + r.status);
  const reader = r.body.getReader(), bits = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; bits.push(value); n += value.length; tick(value.length); }
  const all = new Uint8Array(n); let at = 0; for (const p of bits) { all.set(p, at); at += p.length; }
  if (box) box.put(url, new Response(all)).catch(() => {});
  return all;
};
const load = kind => ready ??= (async () => {
  const [count, bytes] = MODELS[kind]; let got = 0; const tick = n => { got += n; postMessage({ kind, progress: Math.min(1, got / bytes) }); };
  const all = new Uint8Array(bytes), parts = await Promise.all(Array.from({ length: count }, (_, i) => part(`/models/${kind}1.${i}`, tick)));
  if (parts.reduce((n, p) => n + p.length, 0) !== bytes) throw new Error('model is incomplete');
  let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
  return ort.InferenceSession.create(all, { executionProviders: ['wasm'], logSeverityLevel: 3, extra: { session: { disable_quant_qdq: '1' } } });
})().catch(e => { ready = null; throw e; });

// Pulls the rough outline onto the photo's real edges (a guided filter).
const hug = (px, a, w, h) => {
  const n = w * h, r = Math.max(2, Math.round(Math.max(w, h) / 190)), eps = 4e-4, I = new Float32Array(n);
  for (let i = 0; i < n; i++) I[i] = (px[i * 4] * .299 + px[i * 4 + 1] * .587 + px[i * 4 + 2] * .114) / 255;
  const box = src => {
    const t = new Float32Array(n), o = new Float32Array(n);
    for (let y = 0; y < h; y++) { let s = 0, c = 0; for (let x = 0; x < Math.min(r, w); x++) { s += src[y * w + x]; c++; } for (let x = 0; x < w; x++) { if (x + r < w) { s += src[y * w + x + r]; c++; } if (x - r - 1 >= 0) { s -= src[y * w + x - r - 1]; c--; } t[y * w + x] = s / c; } }
    for (let x = 0; x < w; x++) { let s = 0, c = 0; for (let y = 0; y < Math.min(r, h); y++) { s += t[y * w + x]; c++; } for (let y = 0; y < h; y++) { if (y + r < h) { s += t[(y + r) * w + x]; c++; } if (y - r - 1 >= 0) { s -= t[(y - r - 1) * w + x]; c--; } o[y * w + x] = s / c; } }
    return o;
  };
  const mul = (p, q) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = p[i] * q[i]; return o; };
  const mI = box(I), mP = box(a), IP = box(mul(I, a)), II = box(mul(I, I)), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { A[i] = (IP[i] - mI[i] * mP[i]) / (II[i] - mI[i] * mI[i] + eps); B[i] = mP[i] - A[i] * mI[i]; }
  const mA = box(A), mB = box(B); for (let i = 0; i < n; i++) A[i] = mA[i] * I[i] + mB[i];
  return A;
};
const outline = async (s, kind, cv, [x, y, w, h]) => {
  const side = kind === 'cut' ? 512 : 1024, c = new OffscreenCanvas(side, side), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(cv, x, y, w, h, 0, 0, side, side);
  const d = g.getImageData(0, 0, side, side).data, n = side * side, t = new Float32Array(3 * n), mean = [.485, .456, .406], dev = [.229, .224, .225];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) t[k * n + i] = kind === 'cut' ? (d[i * 4 + k] / 255 - mean[k]) / dev[k] : d[i * 4 + k] / 255 - .5;
  const v = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, side, side]) }))[s.outputNames[0]].data, im = g.createImageData(side, side);
  let lo = 0, hi = 1; if (kind !== 'cut') { lo = 1; hi = 0; for (let i = 0; i < n; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; } }
  for (let i = 0; i < n; i++) im.data[i * 4 + 3] = 255 * (kind === 'cut' ? 1 / (1 + Math.exp(-v[i])) : (v[i] - lo) / (hi - lo || 1));
  g.putImageData(im, 0, 0); return c;
};

onmessage = async ({ data }) => {
  const { id, kind, w, h, pixels, mask } = data;
  try {
    const s = await load(kind); postMessage({ kind, working: true });
    const n = w * h, px = new Uint8ClampedArray(pixels), a = new Uint8ClampedArray(n * 4);
    if (kind !== 'erase') {
      const cv = new OffscreenCanvas(w, h), out = new OffscreenCanvas(w, h), q = out.getContext('2d', { willReadFrequently: true }); cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0); q.imageSmoothingQuality = 'high';
      q.drawImage(await outline(s, kind, cv, [0, 0, w, h]), 0, 0, w, h);
      const read = () => { const d = q.getImageData(0, 0, w, h).data, f = new Float32Array(n); for (let i = 0; i < n; i++) f[i] = d[i * 4 + 3] / 255; return f; };
      let f = read(), x0 = w, y0 = h, x1 = 0, y1 = 0; for (let i = 0; i < n; i++) if (f[i] > .4) { const x = i % w, y = i / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0) { postMessage({ id, empty: true }); return; }
      // A small subject gets a second, closer look.
      if ((x1 - x0) * (y1 - y0) < n * .4) {
        const m = Math.max(x1 - x0, y1 - y0) * .22 + 8; x0 = Math.max(0, x0 - m | 0); y0 = Math.max(0, y0 - m | 0); x1 = Math.min(w, x1 + m | 0); y1 = Math.min(h, y1 + m | 0);
        const near = await outline(s, kind, cv, [x0, y0, x1 - x0, y1 - y0]), t = new OffscreenCanvas(w, h), g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(near, x0, y0, x1 - x0, y1 - y0);
        const d = g.getImageData(0, 0, w, h).data; let was = 0, both = 0; for (let i = 0; i < n; i++) { was += f[i]; both += Math.min(f[i], d[i * 4 + 3] / 255); }
        if (both > was * .7) for (let i = 0; i < n; i++) f[i] = d[i * 4 + 3] / 255;
      }
      f = hug(px, f, w, h); for (let i = 0; i < n; i++) { const t = Math.min(1, Math.max(0, (f[i] - .16) / .7)); a[i * 4 + 3] = t * t * (3 - 2 * t) * 255; }
    } else {
      const img = new Uint8Array(3 * n), m = new Uint8Array(n), k = new Uint8ClampedArray(mask);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) img[c * n + i] = px[i * 4 + c]; m[i] = k[i * 4 + 3] > 20 ? 0 : 255; }
      const out = (await s.run({ image: new ort.Tensor('uint8', img, [1, 3, h, w]), mask: new ort.Tensor('uint8', m, [1, 1, h, w]) })).result.data;
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) a[i * 4 + c] = out[c * n + i]; a[i * 4 + 3] = 255; }
    }
    postMessage({ id, result: a.buffer, w, h }, [a.buffer]);
  } catch (e) { postMessage({ id, error: String(e && e.message || e) }); }
};
