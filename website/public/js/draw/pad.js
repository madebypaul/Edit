(() => {
const el = id => document.getElementById(id), art = el('art'), top = el('top'), words = el('words'), page = el('page'), chosen = el('chosen');
const small = innerWidth < 560, W = small ? 640 : 1200, tall = small ? 640 : 900, U = small ? .7 : 1, view = art.getContext('2d'), over = top.getContext('2d');
const pics = Object.assign({
  'arrow-back-up': 'M9 14l-4 -4l4 -4 M5 10h11a4 4 0 1 1 0 8h-1',
  'arrow-forward-up': 'M15 14l4 -4l-4 -4 M19 10h-11a4 4 0 1 0 0 8h1',
  'arrow-up-right': 'M17 7l-10 10 M8 7l9 0l0 9',
  'arrows-diagonal': 'M16 4l4 0l0 4 M14 10l6 -6 M8 20l-4 0l0 -4 M4 20l6 -6',
  'circle': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0',
  'eraser': 'M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3 M18 13.3l-6.3 -6.3',
  'highlight': 'M3 19h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4 M12.5 5.5l4 4 M4.5 13.5l4 4 M21 15v4h-8l4 -4l4 0',
  'line': 'M4 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M16 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M7.5 16.5l9 -9',
  'pencil': 'M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4 M13.5 6.5l4 4',
  'photo': 'M15 8h.01 M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12 M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5 M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3',
  'square': 'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14',
  'trash': 'M4 7l16 0 M10 11l0 6 M14 11l0 6 M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12 M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3',
  'typography': 'M4 20l3 0 M14 20l7 0 M6.9 15l6.9 0 M10.2 6.3l5.8 13.7 M5 20l6 -16l2 0l7 16'
}, {
  select: 'M5 3l14 8l-6.5 1.5l-3 6.5z', pin: 'M12 21c-4 -5 -6 -8 -6 -11a6 6 0 0 1 12 0c0 3 -2 6 -6 11z M12 10h.01', cover: 'M4 8h16v8h-16z M7 16l5 -8 M12 16l5 -8',
  kit: 'M4 4h7v7h-7z M13 4h7v4h-7z M13 11h7v9h-7z M4 14h7v6h-7z', copy: 'M9 9h11v11h-11z M5 15h-1v-11h11v1', words: 'M4 20h4l10.5 -10.5a2.8 2.8 0 1 0 -4 -4l-10.5 10.5v4'
});
const tools = [['select', 'select', 'Pick and move', 'v'], ['pen', 'pencil', 'Pen', 'p'], ['marker', 'highlight', 'Highlighter', 'h'], ['eraser', 'eraser', 'Eraser', 'e'], ['line', 'line', 'Line', 'l'], ['arrow', 'arrow-up-right', 'Arrow', 'a'], ['box', 'square', 'Box', 'b'], ['circle', 'circle', 'Circle', 'c'], ['text', 'typography', 'Words', 't'], ['pin', 'pin', 'Numbered note', 'n'], ['cover', 'cover', 'Cover something up', 'x']];
const kits = {phone: [330, 660, ''], button: [220, 68, 'Button'], input: [270, 68, 'Type here'], image: [270, 180, ''], menu: [600, 80, 'Home   Shop   About'], list: [270, 230, '']};
const sizes = {box: [260, 150], circle: [200, 200], line: [240, 0], arrow: [240, 0], cover: [240, 70]};
const dragged = ['line', 'arrow', 'box', 'circle', 'cover'], drawn = ['pen', 'marker', 'eraser'];
var items = [], H = tall, K = 1, past = [{items, H}], at = 0, tool = 'pen', live = null, act = null, pick = null, off = false, penOnly = false, writing = null, slot = '', asked = false, stale = true;
const fingers = new Map(), said = new Map();

const note = t => { el('note').textContent = t; };
const hear = t => { el('heard').textContent = t; };
const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const font = w => w * 5 + 'px system-ui,sans-serif';
const measure = (s, w) => { view.save(); view.setTransform(1, 0, 0, 1, 0, 0); view.font = font(w); const n = Math.max(...s.split('\n').map(l => view.measureText(l).width)); view.restore(); return n; };
const bounds = i => i.t == 'text' ? [i.p[0][0], i.p[0][1], i.p[0][0] + measure(i.s, i.w), i.p[0][1] + i.s.split('\n').length * i.w * 6] : i.t == 'pin' ? [i.p[0][0] - 22, i.p[0][1] - 22, i.p[0][0] + 22, i.p[0][1] + 22] : reading.around(i.p);

// Drawing one thing. g is already scaled to page units.
const label = (g, s, b, w, c) => {
  const lines = s.split('\n');
  var z = Math.min(w * 5, (b[3] - b[1]) / lines.length / 1.2);
  g.font = z + 'px system-ui,sans-serif';
  const wide = Math.max(...lines.map(l => g.measureText(l).width));
  if (wide > (b[2] - b[0]) * .9) { z *= (b[2] - b[0]) * .9 / wide; g.font = z + 'px system-ui,sans-serif'; }
  g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, k) => g.fillText(l, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2 + (k - (lines.length - 1) / 2) * z * 1.2));
};
const curve = (g, p) => {
  g.beginPath(); g.moveTo(p[0][0], p[0][1]);
  for (var k = 1; k < p.length - 1; k++) g.quadraticCurveTo(p[k][0], p[k][1], (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2);
  const z = p[p.length - 1];
  g.lineTo(z[0], z[1] + (p.length < 2 ? .1 : 0)); g.stroke();
};
const paint = (g, i, n) => {
  const b = bounds(i), x = b[0], y = b[1], w = b[2] - x, h = b[3] - y, r = Math.min(w, h);
  g.save();
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = i.w || 6; g.strokeStyle = g.fillStyle = i.c || '#000';
  if (i.t == 'picture') { g.imageSmoothingQuality = 'high'; if (i.image) g.drawImage(i.image, x, y, w, h); }
  else if (i.t == 'cover') { g.fillStyle = '#000'; g.fillRect(x, y, w, h); }
  else if (i.t == 'text') { g.font = font(i.w); g.textBaseline = 'top'; i.s.split('\n').forEach((l, k) => g.fillText(l, x, y + i.w * (.4 + k * 6))); }
  else if (i.t == 'pin') {
    const p = i.p[0];
    if (i.s) {
      g.font = '28px system-ui,sans-serif'; g.textBaseline = 'middle';
      const most = small ? 28 : 46, s = i.s.length > most ? i.s.slice(0, most - 1) + '…' : i.s, t = g.measureText(s).width + 28, left = p[0] + 30 + t > W ? p[0] - 30 - t : p[0] + 30;
      g.fillStyle = '#fff'; g.strokeStyle = '#0003'; g.lineWidth = 2;
      g.beginPath(); g.roundRect(left, p[1] - 22, t, 44, 12); g.fill(); g.stroke();
      g.fillStyle = '#222'; g.fillText(s, left + 14, p[1] + 1);
    }
    g.beginPath(); g.arc(p[0], p[1], 22, 0, 7); g.fillStyle = i.c; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
    g.fillStyle = light(i.c) ? '#111' : '#fff'; g.font = '600 26px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, p[0], p[1] + 1);
  } else if (i.t == 'stamp') {
    g.lineWidth = 4;
    const line = (a, b, c, d) => { g.moveTo(x + a * w, y + b * h); g.lineTo(x + c * w, y + d * h); };
    g.beginPath(); g.roundRect(x, y, w, h, i.k == 'phone' ? r * .14 : i.k == 'image' || i.k == 'list' ? 6 : Math.min(18, r * .3));
    if (i.k == 'button') g.fill(); g.stroke(); g.beginPath();
    if (i.k == 'phone') line(.36, .03, .64, .03);
    if (i.k == 'image') { line(0, 0, 1, 1); line(1, 0, 0, 1); }
    if (i.k == 'list') for (const k of [1, 2, 3, 4]) { line(.08, k / 5, .14, k / 5); line(.24, k / 5, .9, k / 5); }
    g.stroke();
    if (i.s) label(g, i.s, b, 6, i.k == 'button' ? light(i.c) ? '#111' : '#fff' : i.c);
  } else if (drawn.includes(i.t)) {
    if (i.t == 'eraser') g.globalCompositeOperation = 'destination-out';
    if (i.t == 'marker') g.globalAlpha = .4;
    if (i.t != 'pen') g.lineWidth = i.w * 4;
    if (i.t == 'pen' && i.p[0].length > 2) for (var k = 1; k < i.p.length; k++) { const a = i.p[k - 1], c = i.p[k]; g.lineWidth = i.w * (.45 + 1.1 * (a[2] + c[2]) / 2); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke(); }
    else curve(g, i.p);
  } else {
    const a = i.p[0], e = i.p[1];
    g.beginPath();
    if (i.t == 'box') g.rect(x, y, w, h);
    else if (i.t == 'circle') g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
    else {
      g.moveTo(a[0], a[1]); g.lineTo(e[0], e[1]);
      if (i.t == 'arrow') { const d = Math.atan2(e[1] - a[1], e[0] - a[0]), z = 18 + i.w * 1.6; for (const s of [2.55, -2.55]) { g.moveTo(e[0], e[1]); g.lineTo(e[0] + z * Math.cos(d + s), e[1] + z * Math.sin(d + s)); } }
    }
    g.stroke();
    if (i.s) label(g, i.s, i.t == 'line' || i.t == 'arrow' ? [x + w / 2 - 200, y + h / 2 - 60, x + w / 2 + 200, y + h / 2 - 10] : b, 7, i.c);
  }
  g.restore();
};
const light = c => { const v = [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); return v[0] * .3 + v[1] * .59 + v[2] * .11 > 160; };

// Pictures at the bottom, then ink that can be rubbed out, then covers, then pins.
const whole = (g, k, skip, rub) => {
  const c = g.canvas, ink = sheet(c.width, c.height), i = ink.getContext('2d');
  g.setTransform(k, 0, 0, k, 0, 0); i.setTransform(k, 0, 0, k, 0, 0);
  const show = items.filter(x => x != skip);
  for (const x of show) if (x.t == 'picture') paint(g, x);
  for (const x of show.concat(rub || [])) if (!['picture', 'cover', 'pin'].includes(x.t)) paint(i, x);
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(ink, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
  for (const x of show) if (x.t == 'cover') paint(g, x);
  var n = 0;
  for (const x of items) if (x.t == 'pin') { n++; if (x != skip) paint(g, x, n); }
};
const count = i => items.filter(x => x.t == 'pin').indexOf(i) + 1;
const handles = i => { const b = bounds(i); return i.t == 'pin' ? [] : i.t == 'line' || i.t == 'arrow' ? i.p : [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]; };
const frame = () => {
  asked = false;
  if (stale || live && live.t == 'eraser') {
    view.setTransform(1, 0, 0, 1, 0, 0); view.clearRect(0, 0, art.width, art.height);
    whole(view, K, act && act.now ? pick : null, live && live.t == 'eraser' ? [live] : null);
    stale = false;
  }
  over.setTransform(1, 0, 0, 1, 0, 0); over.clearRect(0, 0, top.width, top.height); over.setTransform(K, 0, 0, K, 0, 0);
  if (live && live.t != 'eraser') paint(over, live, 1);
  if (pick) {
    const i = act && act.now || pick, b = bounds(i), px = W / art.clientWidth;
    if (act && act.now) paint(over, i, count(pick));
    over.strokeStyle = '#c15f3c'; over.lineWidth = 1.5 * px; over.setLineDash([6 * px, 4 * px]);
    if (i.t != 'line' && i.t != 'arrow') over.strokeRect(b[0] - 4, b[1] - 4, b[2] - b[0] + 8, b[3] - b[1] + 8);
    over.setLineDash([]); over.fillStyle = '#fff';
    for (const h of handles(i)) { over.beginPath(); over.arc(h[0], h[1], 5 * px, 0, 7); over.fill(); over.stroke(); }
  }
};
const soon = () => { if (!asked) { asked = true; requestAnimationFrame(frame); } };
const fresh = () => { stale = true; soon(); };
const fit = () => {
  page.style.aspectRatio = W + '/' + H;
  const w = Math.round(Math.min(W * 2, Math.max(1, art.clientWidth) * (devicePixelRatio || 1)));
  if (art.width != w || art.height != Math.round(w * H / W)) { K = w / W; art.width = top.width = w; art.height = top.height = Math.round(w * H / W); stale = true; }
  bar(); soon();
};

const keep = () => {
  if (!slot) return;
  const plain = pics => JSON.stringify({H, items: items.filter(i => pics || i.t != 'picture').map(i => Object.assign({}, i, {image: undefined}))});
  try { localStorage.setItem(slot, plain(true)); } catch { try { localStorage.setItem(slot, plain(false)); } catch {} }
};
const change = (next, h) => {
  items = next; if (h) H = h;
  past = past.slice(Math.max(0, at - 99), at + 1); past.push({items, H}); at = past.length - 1;
  if (!items.includes(pick)) pick = null;
  after();
};
const after = () => { stale = true; fit(); keep(); doing(); };
const step = n => { stop(); if (!past[at + n]) return; at += n; items = past[at].items; H = past[at].H; pick = null; after(); hear(n < 0 ? 'Undone' : 'Redone'); };
const swap = (was, now) => { const next = items.map(i => i == was ? now : i); if (pick == was) pick = now; change(next); };
const doing = () => { for (const [id, n] of [['undo', -1], ['redo', 1]]) el('tools').querySelector('[data-id=' + id + ']').disabled = !past[at + n]; };

const bar = () => {
  chosen.hidden = !pick || !!act || !!writing || off;
  if (chosen.hidden) return;
  chosen.querySelector('[data-id=edit]').hidden = !can(pick);
  const b = bounds(pick), k = art.clientWidth / W, w = chosen.offsetWidth, h = chosen.offsetHeight, y = b[1] * k - h - 12;
  chosen.style.left = Math.max(4, Math.min(art.clientWidth - w - 4, (b[0] + b[2]) / 2 * k - w / 2)) + 'px';
  chosen.style.top = (y > 4 ? y : Math.min(art.clientHeight - h - 4, b[3] * k + 12)) + 'px';
};
const can = i => ['text', 'box', 'circle', 'pin', 'arrow', 'line'].includes(i.t) || i.t == 'stamp' && ['button', 'input', 'menu'].includes(i.k);
const choose = i => { pick = i; if (i && i.c) el('color').value = i.c; bar(); soon(); if (i) hear((i.k || i.t) + (i.s ? ' ' + i.s : '') + ' picked, ' + (items.indexOf(i) + 1) + ' of ' + items.length); };
const use = t => {
  stop();
  tool = t; if (t != 'select') choose(null);
  for (const b of document.querySelectorAll('[aria-pressed][data-id]')) b.setAttribute('aria-pressed', b.dataset.id == t || b.dataset.id == 'kit' && t.startsWith('kit:'));
  art.style.cursor = off ? '' : t == 'select' ? 'default' : t == 'text' ? 'text' : 'crosshair';
};
const copy = i => { const n = Object.assign({}, i, {p: i.p.map(q => [q[0] + 24, q[1] + 24].concat(q.slice(2)))}); change(items.concat(n)); choose(n); };
const drop = i => { change(items.filter(x => x != i)); choose(null); hear('Deleted'); };

// Typing on the page: new words, words inside a shape, or the note on a pin.
const write = (i, isNew) => {
  stop();
  const b = bounds(i), k = art.clientWidth / W, pin = i.t == 'pin', free = i.t == 'text', z = (pin ? 30 : free ? i.w * 5 : 34) * k;
  writing = {i, isNew}; words.value = i.s || ''; words.className = pin ? 'note' : '';
  words.placeholder = pin ? 'What should change here?' : free ? '' : 'Words';
  words.style.cssText = 'font:' + Math.max(z, pin ? 14 : 8) + 'px/1.2 system-ui,sans-serif;color:' + (pin ? '#222' : i.t == 'stamp' && i.k == 'button' ? light(i.c) ? '#111' : '#fff' : i.c) + ';left:' + (free ? b[0] : pin ? Math.min(b[2] + 8, W - 420 * U) : b[0] + 12) * k + 'px;top:' + (free ? b[1] : pin ? b[1] : (b[1] + b[3]) / 2 - 20) * k + 'px;min-width:' + (pin ? 190 : 40) + 'px;max-width:' + (free ? W - b[0] : pin ? 420 * U : Math.max(60, b[2] - b[0] - 24)) * k + 'px';
  words.hidden = false; bar(); words.focus(); words.select();
};
const stop = () => {
  if (!writing) return;
  const w = writing, s = words.value.replace(/\s+$/, '');
  writing = null; words.hidden = true;
  if (w.i.t == 'text' && !s) { if (items.includes(w.i)) change(items.filter(i => i != w.i)); }
  else if (!items.includes(w.i)) change(items.concat(Object.assign({}, w.i, {s})));
  else if (s != (w.i.s || '')) swap(w.i, Object.assign({}, w.i, {s}));
  bar();
};
words.onblur = stop;
words.onkeydown = e => {
  e.stopPropagation();
  if (e.key == 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); stop(); art.focus(); }
  if (e.key == 'Escape') { words.value = writing && writing.i.s || ''; stop(); art.focus(); }
};

const inside = (p, b) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const area = i => { const b = bounds(i); return (b[2] - b[0]) * (b[3] - b[1]); };
const hit = (p, touch) => {
  const reach = (touch ? 22 : 10) * W / art.clientWidth, list = items.filter(i => i.t != 'eraser').reverse(), b = i => bounds(i);
  const edge = i => {
    const w = (i.w || 6) * (i.t == 'marker' ? 2 : .5), q = i.p, c = b(i);
    if (i.t == 'box') return [[c[0], c[1], c[2], c[1]], [c[2], c[1], c[2], c[3]], [c[2], c[3], c[0], c[3]], [c[0], c[3], c[0], c[1]]].some(s => reading.near(p, [s[0], s[1]], [s[2], s[3]]) < reach + w);
    if (i.t == 'circle') { const rx = (c[2] - c[0]) / 2 || 1, ry = (c[3] - c[1]) / 2 || 1; return Math.abs(Math.hypot((p[0] - c[0] - rx) / rx, (p[1] - c[1] - ry) / ry) - 1) * Math.min(rx, ry) < reach + w; }
    return q.some((a, k) => reading.near(p, a, q[k + 1] || a) < reach + w);
  };
  const solid = i => ['text', 'pin', 'stamp', 'cover', 'picture'].includes(i.t) && i.k != 'phone';
  const small = a => a.filter(i => inside(p, b(i))).sort((x, y) => area(x) - area(y))[0];
  return list.find(i => i.t == 'pin' && reading.gap(p, b(i)) < reach / 2) || list.find(i => !solid(i) && i.t != 'stamp' && edge(i)) || small(list.filter(i => solid(i) && i.t != 'picture')) || small(list.filter(i => !solid(i) && !drawn.includes(i.t))) || small(list);
};
const point = e => { const r = art.getBoundingClientRect(), q = [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; return q; };
const lined = (a, b, t) => {
  const w = b[0] - a[0], h = b[1] - a[1], m = Math.max(Math.abs(w), Math.abs(h));
  if (t != 'line' && t != 'arrow') return [a[0] + (w < 0 ? -m : m), a[1] + (h < 0 ? -m : m)];
  const r = Math.round(Math.atan2(h, w) * 4 / Math.PI) * Math.PI / 4, n = Math.hypot(w, h);
  return [a[0] + n * Math.cos(r), a[1] + n * Math.sin(r)];
};
const sized = (i, n, p, free) => {
  if (i.t == 'line' || i.t == 'arrow') return Object.assign({}, i, {p: i.p.map((q, k) => k == n ? p : q)});
  const b = bounds(i), h = handles(i), o = h[(n + 2) % 4], a = h[n], same = i.t == 'text' || i.t == 'picture' || free;
  var x = (p[0] - o[0]) / ((a[0] - o[0]) || 1), y = (p[1] - o[1]) / ((a[1] - o[1]) || 1);
  x = Math.max(x, 12 / Math.max(1, b[2] - b[0])); y = Math.max(y, 12 / Math.max(1, b[3] - b[1]));
  if (same) x = y = Math.max(x, y);
  if (i.t == 'text') { const w = Math.max(2, Math.min(80, i.w * x)), f = w / i.w; return Object.assign({}, i, {w, p: [[o[0] + (b[0] - o[0]) * f, o[1] + (b[1] - o[1]) * f]]}); }
  return Object.assign({}, i, {p: i.p.map(q => [o[0] + (q[0] - o[0]) * x, o[1] + (q[1] - o[1]) * y].concat(q.slice(2)))});
};
const shift = (i, x, y) => Object.assign({}, i, {p: i.p.map(q => [q[0] + x, q[1] + y].concat(q.slice(2)))});
const made = (t, p) => {
  const c = el('color').value, w = +el('size').value, k = t.startsWith('kit:') && t.slice(4), z = (k ? kits[k] : sizes[t] || [0, 0]).map((v, n) => n < 2 ? v * U : v);
  const a = [Math.max(0, Math.min(W - z[0], p[0] - z[0] / 2)), Math.max(0, Math.min(H - z[1], p[1] - z[1] / 2))];
  if (t == 'text') return {t, c, w, s: '', p: [[Math.min(p[0], W * .9), Math.max(0, p[1] - w * 3)]]};
  if (t == 'pin') return {t, c, s: '', p: [p]};
  return Object.assign({t: k ? 'stamp' : t, c, w, p: [a, [a[0] + z[0], a[1] + z[1]]]}, k ? {k, s: z[2]} : {});
};
const put = p => {
  if (tool == 'text') {
    const t = items.slice().reverse().find(i => (i.t == 'text' || can(i) && i.t != 'pin' && i.t != 'line' && i.t != 'arrow' && !i.s) && inside(p, bounds(i)));
    write(t || made('text', p), !t); return;
  }
  const i = made(tool, p);
  change(items.concat(i));
  if (tool == 'pin') write(i, true);
  else if (tool.startsWith('kit:')) { use('select'); choose(i); }
};

const settle = () => {
  if (!live || live.t != 'pen' || live.p.length < 6) return;
  const s = reading.tidy(live.p);
  if (!s) return;
  const e = act.last, p = s.p;
  // Keep dragging from the corner closest to the pointer.
  if (s.t == 'box' || s.t == 'circle') { const b = reading.around(p), x = Math.abs(e[0] - b[0]) < Math.abs(e[0] - b[2]), y = Math.abs(e[1] - b[1]) < Math.abs(e[1] - b[3]); s.p = [[x ? b[2] : b[0], y ? b[3] : b[1]], [x ? b[0] : b[2], y ? b[1] : b[3]]]; }
  act.rough = live; act.from = e; act.end = s.p[1];
  live = {t: s.t, c: live.c, w: live.w, p: s.p};
  note('Tidied. Undo brings your own line back.'); soon();
};
const begin = e => {
  const p = point(e), touch = e.pointerType == 'touch', flip = e.button == 5;
  act = {id: e.pointerId, type: e.pointerType, from: p, last: p, x: e.clientX, y: e.clientY, far: 0};
  if (tool == 'select' && !flip) {
    const reach = (touch ? 22 : 12) * W / art.clientWidth, h = pick ? handles(pick).findIndex(q => reading.far(q, p) < reach) : -1;
    if (h >= 0) act.handle = h; else { const i = hit(p, touch); if (e.altKey && i) act.copy = true; choose(i || null); }
    bar(); return;
  }
  const t = flip ? 'eraser' : tool;
  if (!drawn.includes(t) && !dragged.includes(t)) return;
  live = {t, c: el('color').value, w: +el('size').value, p: dragged.includes(t) ? [p, p] : [e.pointerType == 'pen' && t == 'pen' ? p.concat(e.pressure || .5) : p]};
  act.timer = setTimeout(settle, 500); soon();
};
const halt = () => { if (!act) return; clearTimeout(act.timer); act = null; live = null; fresh(); bar(); };
art.onpointerdown = e => {
  if (off || e.button && e.button != 5) return;
  if (e.pointerType == 'touch') {
    fingers.set(e.pointerId, [e.clientX, e.clientY, performance.now()]);
    if (fingers.size > 1) { if (act && act.type == 'touch') { const quick = performance.now() - [...fingers.values()][0][2] < 250; if (quick || !live) halt(); } art.taps = Math.max(art.taps || 0, fingers.size); return; }
    art.taps = 1;
    if (penOnly) return;
  }
  // A pen wins over a palm that touched first, and from then on fingers stop drawing.
  if (e.pointerType == 'pen' && !penOnly) { penOnly = true; el('finger').hidden = false; el('finger').setAttribute('aria-pressed', 'false'); }
  if (act) { if (e.pointerType == 'pen' && act.type == 'touch') halt(); else return; }
  if (writing) { stop(); if (tool == 'text' || tool == 'select') { e.preventDefault(); return; } }
  art.setPointerCapture(e.pointerId); begin(e);
};
art.addEventListener('touchstart', e => { if (!off) e.preventDefault(); }, {passive: false});
art.onpointermove = e => {
  const f = fingers.get(e.pointerId);
  if (f && Math.hypot(e.clientX - f[0], e.clientY - f[1]) > 16) art.taps = 0;
  if (!act || e.pointerId != act.id) return;
  const p = point(e), moved = Math.hypot(e.clientX - act.x, e.clientY - act.y);
  act.far = Math.max(act.far, moved);
  if (live) {
    if (act.rough) { const q = [act.end[0] + p[0] - act.from[0], act.end[1] + p[1] - act.from[1]]; live.p = [live.p[0], e.shiftKey ? lined(live.p[0], q, live.t) : q]; }
    else if (dragged.includes(live.t)) live.p = [live.p[0], e.shiftKey ? lined(live.p[0], p, live.t) : p];
    else {
      const many = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      for (const c of many.length ? many : [e]) {
        const q = point(c), l = live.p[live.p.length - 1], n = live.p.length < 3 ? 1 : .6;
        const m = [l[0] + (q[0] - l[0]) * n, l[1] + (q[1] - l[1]) * n];
        if (reading.far(l, m) > 1.5) live.p.push(l.length > 2 ? m.concat(l[2] + ((c.pressure || .5) - l[2]) * .5) : m);
      }
      if (reading.far(act.last, p) * art.clientWidth / W > 4) { clearTimeout(act.timer); act.timer = setTimeout(settle, 500); } else { return soon(); }
    }
    act.last = p; soon();
  } else if (pick && tool == 'select' && act.far > (act.type == 'touch' ? 6 : 4)) {
    if (!act.now) stale = true;
    act.now = act.handle >= 0 ? sized(pick, act.handle, p, e.shiftKey) : shift(pick, p[0] - act.from[0], p[1] - act.from[1]);
    soon();
  }
};
const end = (e, lost) => {
  const was = fingers.get(e.pointerId);
  if (was) {
    fingers.delete(e.pointerId);
    if (!fingers.size) { const n = art.taps; art.taps = 0; if (n > 1 && performance.now() - was[2] < 350 && !lost) { halt(); step(n == 2 ? -1 : 1); return; } }
  }
  if (!act || e.pointerId != act.id) return;
  clearTimeout(act.timer);
  const a = act, i = live, p = point(e);
  act = null; live = null;
  if (lost) { fresh(); bar(); return; }
  if (a.now) { if (a.copy) { change(items.concat(a.now)); choose(a.now); } else swap(pick, a.now); bar(); return; }
  if (i) {
    if (dragged.includes(i.t) && !a.rough && a.far < 5) { change(items.concat(made(i.t, p))); return; }
    if (a.rough) { change(items.concat(a.rough)); change(items.slice(0, -1).concat(i)); return; }
    if (drawn.includes(i.t)) { const l = i.p[i.p.length - 1]; if (reading.far(l, p) > .5) i.p.push(l.length > 2 ? p.concat(l[2]) : p); }
    change(items.concat(i)); return;
  }
  if (tool != 'select' && a.far < 12) put(p);
  bar(); soon();
};
art.onpointerup = e => end(e);
art.onpointercancel = e => end(e, true);
art.ondblclick = e => { if (off || tool != 'select') return; const i = hit(point(e)); if (i && can(i)) { choose(i); write(i); } };

const add = async f => {
  if (!f || off) return;
  if (!f.type.startsWith('image/')) { note('That is not a picture.'); return; }
  try {
    const image = await createImageBitmap(f), ratio = image.height / image.width, first = !items.length, h = first ? Math.round(Math.max(W * .35, Math.min(W * (small ? 1.5 : 1.1), W * ratio))) : H;
    const k = Math.min(W / image.width, h / image.height, first ? 9 : Math.max(1, W / 3 / image.width)), w = image.width * k, t = image.height * k, x = (W - w) / 2, y = (h - t) / 2;
    const c = sheet(Math.min(1400, image.width), 1); c.height = Math.round(c.width * ratio); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(image, 0, 0, c.width, c.height);
    const i = {t: 'picture', image, src: c.toDataURL('image/jpeg', .8), p: [[x, y], [x + w, y + t]]};
    change(items.concat(i), h); note(first ? 'Now mark what you mean. Numbered notes work best.' : '');
    if (first) use('pin'); else { use('select'); choose(i); }
  } catch { note('This picture could not be opened. Try a JPG or PNG.'); }
};
el('file').onchange = () => { add(el('file').files[0]); el('file').value = ''; };
document.onpaste = e => { const f = e.clipboardData.files[0]; if (f) { e.preventDefault(); add(f); } };
document.ondragover = e => { e.preventDefault(); art.classList.add('over'); };
document.ondragleave = () => art.classList.remove('over');
document.ondrop = e => { e.preventDefault(); art.classList.remove('over'); add(e.dataTransfer.files[0]); };

const button = (where, id, icon, text, run, press) => {
  const b = document.createElement('button');
  b.type = 'button'; b.dataset.id = id; b.title = text; b.setAttribute('aria-label', text.replace(/ \(.\)$/, ''));
  if (icon) b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + pics[icon] + '"/></svg>'; else b.textContent = text;
  if (press) b.setAttribute('aria-pressed', 'false');
  b.onpointerdown = e => { if (writing && where == chosen) e.preventDefault(); };
  b.onclick = run; where.append(b); return b;
};
const box = el('tools'), extra = (type, id, more) => { const i = document.createElement('input'); Object.assign(i, {type, id}, more); i.setAttribute('aria-label', id == 'color' ? 'Color' : 'Size'); box.append(i); return i; };
for (const t of tools) button(box, t[0], t[1], t[2] + ' (' + t[3].toUpperCase() + ')', () => use(t[0]), true);
button(box, 'kit', 'kit', 'Screen parts', () => { el('kit').hidden = !el('kit').hidden; }, true);
extra('color', 'color', {value: '#f04444'}).oninput = e => { if (pick && pick.c) { pick = Object.assign({}, pick, {c: e.target.value}); items = items.map(i => i.p == pick.p ? pick : i); fresh(); } };
el('color').onchange = () => { if (pick && past[at].items != items) change(items); };
extra('range', 'size', {min: 3, max: 25, value: 8}).onchange = e => { if (pick && pick.w && pick.t != 'stamp') swap(pick, Object.assign({}, pick, {w: +e.target.value})); };
button(box, 'picture', 'photo', 'Add a picture', () => el('file').click());
button(box, 'undo', 'arrow-back-up', 'Undo', () => step(-1)); button(box, 'redo', 'arrow-forward-up', 'Redo', () => step(1));
button(box, 'clear', 'trash', 'Clear', () => { stop(); if (items.length) change([], tall); });
for (const k in kits) button(el('kit'), 'kit:' + k, '', {phone: 'Phone', button: 'Button', input: 'Input', image: 'Image', menu: 'Menu', list: 'List'}[k], () => use('kit:' + k), true);
button(chosen, 'edit', 'words', 'Change the words', () => write(pick)); button(chosen, 'twin', 'copy', 'Make a copy', () => copy(pick)); button(chosen, 'drop', 'trash', 'Delete', () => drop(pick));

art.onkeydown = e => {
  if (off) return;
  const k = e.key, l = k.toLowerCase(), n = e.shiftKey ? 10 : 1, go = {ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n]}[k], t = tools.find(t => t[3] == l);
  const done = () => e.preventDefault();
  if (e.ctrlKey || e.metaKey) { if (l == 'z') { done(); step(e.shiftKey ? 1 : -1); } else if (l == 'y') { done(); step(1); } else if (l == 'd' && pick) { done(); copy(pick); } return; }
  if (e.altKey) return;
  if (pick && go) { done(); swap(pick, shift(pick, go[0] * 2, go[1] * 2)); }
  else if (pick && (k == 'Delete' || k == 'Backspace')) { done(); drop(pick); }
  else if (pick && k == 'Enter') { done(); if (can(pick)) write(pick); }
  else if (k == 'Escape') { if (act) halt(); else choose(null); }
  else if (k == 'Enter' && !drawn.includes(tool) && tool != 'select') { done(); put([W / 2, H / 2]); }
  else if (k == 'Tab' && items.length) { const all = items.filter(i => i.t != 'eraser'), i = all.indexOf(pick) + (e.shiftKey ? -1 : 1); if (all[i]) { done(); use('select'); choose(all[i]); } else choose(null); }
  else if (t) use(t[0]);
};
addEventListener('keydown', e => { if (e.target == document.body && (e.ctrlKey || e.metaKey) && !off) art.onkeydown(e); });
el('done').onclick = () => { stop(); choose(null); off = !off; el('done').textContent = off ? 'Draw' : 'Done'; art.classList.toggle('off', off); el('tools').hidden = off; if (off) el('kit').hidden = true; use(tool); };
el('finger').onclick = () => { penOnly = !penOnly; el('finger').setAttribute('aria-pressed', !penOnly); };

// The finished page as a file, as sharp as the pictures in it.
const finish = (most, kind, q) => new Promise(done => {
  const best = Math.max(1800, ...items.filter(i => i.t == 'picture').map(i => i.image ? i.image.width * W / (bounds(i)[2] - bounds(i)[0]) : 0)), w = Math.round(Math.min(most, best, 16e6 / H / 1)), c = sheet(w, Math.round(w * H / W)), g = c.getContext('2d');
  g.fillStyle = getComputedStyle(art).getPropertyValue('--solid') || getComputedStyle(page).backgroundColor; g.fillRect(0, 0, c.width, c.height);
  whole(g, w / W); c.toBlob(done, kind, q);
});
const marks = () => { const m = reading.read(items, 1000 / W, bounds); for (const x of m) if (x.k == 'hand') x.said = said.get(x.of); return m; };
const question = all => {
  const f = el('ask-words'); f.textContent = '';
  const p = document.createElement('p'); p.textContent = 'What does your handwriting say? Claude gets words, not the picture.'; f.append(p);
  const boxes = all.map(x => {
    const l = document.createElement('label'), c = sheet(260, 112), g = c.getContext('2d'), b = x.b.map(v => v * W / 1000), k = Math.min(240 / (b[2] - b[0] || 1), 92 / (b[3] - b[1] || 1)), i = document.createElement('input');
    g.setTransform(k, 0, 0, k, 130 - (b[0] + b[2]) / 2 * k, 56 - (b[1] + b[3]) / 2 * k); for (const s of x.all || [x.of]) paint(g, s);
    i.setAttribute('aria-label', 'What this says'); l.append(c, i); f.append(l); return [x, i];
  });
  const r = document.createElement('div'), tell = () => { for (const q of boxes) said.set(q[0].of, q[1].value.trim()); send(); };
  r.className = 'row';
  for (const t of ['Skip', 'Send']) { const b = document.createElement('button'); b.textContent = t; b.type = 'button'; if (t == 'Send') { b.className = 'main'; b.onclick = tell; } else b.onclick = () => { for (const q of boxes) said.set(q[0].of, ''); send(); }; r.append(b); }
  f.append(r); f.hidden = false; f.onkeydown = e => { if (e.key == 'Enter' && e.target.matches('input') && !e.isComposing) tell(); }; boxes[0][1].focus();
};
const send = async () => {
  stop(); choose(null);
  if (!items.some(i => i.t != 'eraser')) { note('Draw something first.'); return; }
  const m = marks(), hand = m.filter(x => x.k == 'hand' && x.said === undefined).slice(0, 6), want = el('ask').value.trim();
  if (hand.length && !app.can.see) { question(hand); return; }
  el('ask-words').hidden = true; el('go').disabled = true;
  try {
    const seen = app.can.see && await app.see(() => finish(1400, 'image/jpeg', .85)).then(r => r || true, () => false);
    const text = reading.write(m, H * 1000 / W, want, !!seen) || (seen ? want || 'Build what I drew.' : '');
    if (!text) { note('There is too much on this page to send. Clear some of it' + (app.can.save ? ', or press Save and add the file to your message.' : '.')); return; }
    await app.say(typeof seen == 'string' ? text + '\n\n' + seen : text);
    note('Ready. Send it from your message box, or allow it if Claude asks.' + (items.some(i => i.t == 'picture') && !seen ? ' Claude gets your marks but not the picture, so add the picture to your message too.' : ''));
  } catch { note('Claude did not take it. Press Send to try again.'); }
  finally { el('go').disabled = false; }
};
el('go').onclick = send;
el('save').onclick = async () => {
  stop(); choose(null); note('Getting it ready');
  const photo = items.some(i => i.t == 'picture');
  try { note(await app.save(await finish(3000, photo ? 'image/jpeg' : 'image/png', .94), photo ? 'drawing.jpg' : 'drawing.png') ? 'Saved.' : 'It was not saved.'); }
  catch { note('It was not saved. Press Save to try again.'); }
};
el('copy').onclick = async () => { stop(); note('Getting it ready'); try { await app.copy(finish(2400, 'image/png')); note('Copied. Paste it anywhere.'); } catch { note('Copying is not allowed here. Use Save.'); } };
el('grow').onclick = () => app.grow().catch(() => note('Full screen is not available here.'));

app.changed = full => {
  stop();
  const room = full ? innerHeight - (innerWidth < 560 ? 260 : 190) - (app.taken || 0) : 0;
  el('pad').style.setProperty('--wide', full ? Math.max(Math.min(300, innerWidth - 24), Math.min(innerWidth - 24, Math.max(room, 300) * W / H)) + 'px' : '760px');
  el('grow').textContent = full ? 'Smaller' : 'Full screen'; fit();
};
app.ready = async id => {
  el('grow').hidden = !app.can.grow; el('save').hidden = !app.can.save; el('copy').hidden = !app.can.copy;
  if (app.can.say === false) { el('go').hidden = el('ask').hidden = true; }
  if (!id) return;
  slot = 'drawing-' + W + '-' + id;
  try {
    const old = JSON.parse(localStorage.getItem(slot));
    if (!old || !old.items.length || items.length) return;
    for (const i of old.items) if (i.src) i.image = await createImageBitmap(await new Promise((r, x) => { const m = new Image(); m.onload = () => r(m); m.onerror = x; m.src = i.src; }));
    if (!items.length) change(old.items.filter(i => i.t != 'picture' || i.image), old.H);
  } catch {}
};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', fresh);
new ResizeObserver(() => requestAnimationFrame(fit)).observe(page);
use('pen'); doing(); fit();
})();
