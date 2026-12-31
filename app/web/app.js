const $ = (s, from = document) => from.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const MB = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(1)} MB`);
const clock = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const time = (text) => String(text).split(':').reduce((total, part) => total * 60 + Number(part), 0);

let project = null, tool = null, shown = '', version = null, waiting = false;
let home = false; // showing the start page although a file is open
let dirty = false; // the controls hold a change that hasn't been applied yet
const current = () => project.versions.find((v) => v.n === project.current);
const video = () => $('#media video');

// ---- talking to the local server ----

function say(text) { $('#message span').textContent = text; $('#message').hidden = !text; }
$('#message button').onclick = () => say('');

async function send(route, data, raw) {
  say(''); waiting = true; lock();
  try {
    const res = await fetch(route, { method: 'POST', body: raw ?? JSON.stringify(data ?? {}) });
    const reply = await res.json();
    if (!res.ok) throw new Error(reply.error);
    for (;;) {
      const job = await (await fetch(`/api/job/${reply.job}`)).json();
      if (job.status === 'failed' || job.error) throw new Error(job.error);
      if (job.status === 'done') { update(job); return true; }
      await new Promise((r) => setTimeout(r, 150));
    }
  } catch (e) {
    say(e instanceof TypeError ? 'The editor has stopped running. Type /edit in Claude to start it again.' : e.message);
    return false;
  } finally { waiting = false; busy(null); lock(); }
}

new EventSource('/api/events').onmessage = (e) => update(JSON.parse(e.data));

function busy(now) {
  $('#working').hidden = !now;
  if (!now) return;
  $('#working span').textContent = `${now.what}…`;
  const bar = $('#working progress');
  if (now.progress) bar.value = now.progress; else bar.removeAttribute('value');
}
$('#cancel').onclick = () => fetch('/api/cancel', { method: 'POST' });

function lock() {
  const off = waiting || !$('#working').hidden;
  for (const b of document.querySelectorAll('#panel button, #tools button, #versions button')) b.disabled = off;
  if ($('#reset')) $('#reset').hidden = !dirty;
  $('#fix').disabled = $('#snap').disabled = off;
  $('#undo').disabled = off || !(dirty || project?.canUndo);
  $('#redo').disabled = off || !project?.canRedo;
}
function touch() { dirty = true; lock(); }

function update(state) {
  if (version && state.version && state.version !== version) return location.reload();
  version = state.version ?? version;
  busy(state.busy);
  const key = JSON.stringify([state.project?.id, state.project?.current, state.project?.versions.length]);
  const changed = key !== shown || (home && !state.busy && waiting), opened = state.project?.id !== project?.id;
  const was = project && !opened && current();
  shown = key; project = state.project;
  if (changed) {
    home = false;
    if (opened) { tool = null; dirty = false; }
    // Claude changed something while a slider was half moved: keep the slider where it was if it still makes sense.
    const now = project && current(), draft = !waiting && dirty && now && was.width === now.width && was.height === now.height && was.duration === now.duration && keepDraft();
    draw();
    if (draft) draft();
    const warnings = now?.warnings;
    if (warnings?.length) say(warnings.join(' '));
  }
  lock();
}

function keepDraft() {
  const fields = [...$('#panel').elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? 'checked' : 'value', e.type === 'checkbox' ? e.checked : e.value]);
  const held = { box, range: { ...range }, spot: { ...spot } };
  return () => {
    for (const [name, key, v] of fields) { const e = $('#panel').elements[name]; if (e) { e[key] = v; e.dispatchEvent(new Event('input', { bubbles: true })); } }
    ({ box, range, spot } = held);
    touch(); overlays();
  };
}

// Applies a change that is still sitting in the controls, so moving on never loses it.
async function settle() {
  if (!dirty) return true;
  const ops = tools()[tool].ops();
  if (typeof ops === 'string') { dirty = false; return true; }
  return send('/api/apply', { ops });
}

// ---- the page ----

function draw() {
  const on = Boolean(project) && !home;
  $('#empty').hidden = on;
  for (const id of ['work', 'side', 'history-buttons', 'another', 'download']) $(`#${id}`).hidden = !on;
  $('#name').textContent = on ? project.name : 'Edit';
  $('#facts').textContent = '';
  document.title = on ? `${project.name} · Edit` : 'Edit';
  if (!on) { for (const place of ['#media', '#before']) fill(place); $('#compare').hidden = true; return showRecent(); }
  const v = current();
  $('#compare').hidden = !v.n;
  $('#compare').setAttribute('aria-pressed', false);
  $('#facts').textContent = [`${v.width} × ${v.height}`, v.duration && clock(v.duration), MB(v.size), v.format.toUpperCase()].filter(Boolean).join(' · ');
  $('#versions ol').replaceChildren(...project.versions.map((x) => el('li', {}, (() => {
    const b = el('button', { type: 'button', onclick: async () => { if (x.n !== project.current && await settle()) send('/api/goto', { n: x.n }); } },
      el('span', { textContent: x.n || '·' }), el('span', { className: 'label', textContent: x.label, title: x.label }), el('span', { className: 'size', textContent: MB(x.size) }));
    b.setAttribute('aria-current', x.n === project.current);
    return b;
  })())));
  // Stay at the same moment, unless the edit changed the timing.
  const wasAt = video()?.dataset.length === String(v.duration) ? video().currentTime : 0;
  fill('#before'); fill('#media', player(v, wasAt));
  $('#timeline').hidden = project.kind !== 'video';
  $('#mute').hidden = !v.sound;
  if (project.kind === 'video') drawTimeline(v);
  const list = tools();
  if (!tool || !list[tool]) tool = Object.keys(list)[0];
  pick(tool);
}

const source = (v) => `/media/${encodeURIComponent(project.id)}/${v.n}`;
function player(v, startAt = 0) {
  const isVideo = project.kind === 'video', src = source(v);
  const media = isVideo ? el('video', { playsInline: true, preload: 'auto', muted }) : el('img', { alt: v.label, draggable: false });
  // Some originals (HEVC, MKV, TIFF, HEIC) don't play in browsers, so ask for a converted preview.
  const fallback = () => { if (!media.src.includes('?preview')) media.src = `${src}?preview`; else say("I couldn't make a preview of this file, but editing it may still work."); };
  media.onerror = fallback;
  if (isVideo) media.onloadedmetadata = () => {
    if (!media.videoWidth) return fallback();
    media.currentTime = Math.min(startAt, Math.max(0, media.duration - 0.05));
  };
  media.src = src;
  media.dataset.length = v.duration;
  return media;
}

// A removed video keeps its connection open, and browsers allow only six. Let go of it properly.
function fill(place, ...media) {
  for (const old of document.querySelectorAll(`${place} video`)) { old.onerror = old.onloadedmetadata = null; old.removeAttribute('src'); old.load(); }
  $(place).replaceChildren(...media);
}

const comparing = () => $('#compare').getAttribute('aria-pressed') === 'true';
function layout() {
  if (!project) return;
  const v = current(), first = project.versions[0], stage = $('#stage'), pad = parseFloat(getComputedStyle(stage).paddingLeft) * 2;
  const roomW = stage.clientWidth - pad, roomH = stage.clientHeight - pad, most = project.kind === 'photo' ? 2 : 4;
  let k = Math.min(roomW / v.width, roomH / v.height, most), w = v.width * k, h = v.height * k;
  // Different shapes: make the frame big enough to show each of them whole.
  if (comparing() && Math.abs(v.width / v.height - first.width / first.height) > 0.01) {
    k = Math.min(roomW / first.width, roomH / first.height, most);
    w = Math.max(w, first.width * k); h = Math.max(h, first.height * k);
  }
  $('#frame').style.width = `${w}px`; $('#frame').style.height = `${h}px`;
}
new ResizeObserver(() => overlays()).observe($('#stage'));

$('#undo').onclick = () => (dirty ? pick(tool) : send('/api/undo'));
$('#redo').onclick = () => send('/api/redo');
$('#download').onclick = async (e) => {
  e.preventDefault();
  if (await settle()) el('a', { href: `${source(current())}?download`, download: '' }).click();
};
addEventListener('keydown', (e) => {
  if (!project || waiting || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range') return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); $(e.shiftKey ? '#redo' : '#undo').click(); }
  if (e.key === ' ' && video() && !/^(BUTTON|A)$/.test(e.target.tagName)) { e.preventDefault(); $('#play').click(); }
});

// ---- before / after ----

$('#compare').onclick = async () => {
  const on = !comparing();
  if (on && !(await settle())) return;
  $('#compare').setAttribute('aria-pressed', on);
  fill('#before', ...(on ? [player(project.versions[0], sourceTime(video()?.currentTime ?? 0))] : []));
  const old = $('#before video');
  if (old) { old.muted = true; if (!video().paused) old.play(); }
  overlays();
};
function splitAt(percent) {
  const at = Math.max(0, Math.min(100, percent));
  $('#split').style.setProperty('--at', `${at}%`);
  $('#split').setAttribute('aria-valuenow', Math.round(at));
  $('#before').style.clipPath = `inset(0 ${100 - at}% 0 0)`;
  $('#media').style.clipPath = comparing() ? `inset(0 0 0 ${at}%)` : '';
}
drag($('#split'), (e) => { const r = $('#split').getBoundingClientRect(), move = (m) => splitAt((m.clientX - r.left) / r.width * 100); move(e); return move; });
$('#split').onkeydown = (e) => { const d = { ArrowLeft: -5, ArrowRight: 5, Home: -100, End: 100 }[e.key]; if (d) { e.preventDefault(); splitAt(Number($('#split').getAttribute('aria-valuenow')) + d); } };

// Where a moment of the edited video comes from in the original.
function sourceTime(t) {
  for (const o of [...current().timing].reverse()) {
    if (o.op === 'speed') t *= o.factor;
    if (o.op === 'trim') t += o.start ?? 0;
    if (o.op === 'cut' && t >= o.start) t += o.end - o.start;
    if (o.op === 'silence') { let past = 0; for (const [a, b] of o.keep) { if (t < past + b - a) { t = a + t - past; break; } past += b - a; } }
  }
  return t;
}

// Follows the pointer until it is released. `start` returns the function to call on each move.
function drag(target, start) {
  target.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault(); e.stopPropagation(); target.focus({ preventScroll: true });
    const move = start(e);
    if (!move) return;
    target.setPointerCapture(e.pointerId);
    const end = () => { target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end); $('#guides').hidden = true; };
    target.addEventListener('pointermove', move); target.addEventListener('pointerup', end); target.addEventListener('pointercancel', end);
  });
}

// ---- timeline ----

let muted = false, range = null; // range: { s, e, cut, loop } in seconds, or null when the tool has no use for one
function drawTimeline(v) {
  const pic = (kind) => el('img', { src: `${source(v)}?${kind}`, alt: '', onerror() { this.remove(); } });
  $('#pictures').replaceChildren(pic('strip'), ...(v.sound ? [pic('wave')] : []));
}
function drawRange() {
  const v = current(), [left, right] = document.querySelectorAll('.dim');
  $('#range').hidden = left.hidden = right.hidden = !range;
  if (!range) return;
  const a = range.s / v.duration * 100, b = range.e / v.duration * 100;
  Object.assign($('#range').style, { left: `${a}%`, right: `${100 - b}%` });
  // Whatever will be removed is faded.
  Object.assign(left.style, range.cut ? { left: `${a}%`, right: `${100 - b}%` } : { left: 0, right: `${100 - a}%` });
  Object.assign(right.style, range.cut ? { left: '100%', right: 0 } : { left: `${b}%`, right: 0 });
  for (const h of $('#range').children) { h.setAttribute('aria-valuenow', range[h.dataset.r].toFixed(1)); h.setAttribute('aria-valuemin', 0); h.setAttribute('aria-valuemax', v.duration.toFixed(1)); h.setAttribute('aria-valuetext', clock(range[h.dataset.r])); }
  const f = $('#panel').elements;
  if (f.start && document.activeElement !== f.start) f.start.value = clock(range.s);
  if (f.end && document.activeElement !== f.end) f.end.value = clock(range.e);
  if ($('#length')) $('#length').textContent = clock(range.cut ? v.duration - (range.e - range.s) : range.e - range.s);
}
function setRange(end, t) {
  const v = current(), least = Math.min(0.1, v.duration / 4);
  t = Math.max(0, Math.min(v.duration, t));
  range[end] = end === 's' ? Math.min(t, range.e - least) : Math.max(t, range.s + least);
  touch(); drawRange(); seek(range[end]);
}
function seek(t) { const m = video(); if (m) { m.currentTime = Math.max(0, Math.min(t, m.duration - 0.03 || 0)); const o = $('#before video'); if (o) o.currentTime = sourceTime(m.currentTime); } }
const timeAt = (e) => { const r = $('#track').getBoundingClientRect(); return (e.clientX - r.left) / r.width * current().duration; };
drag($('#track'), (e) => { video().pause(); seek(timeAt(e)); return (m) => seek(timeAt(m)); });
$('#track').onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d && e.target === $('#track')) { e.preventDefault(); seek(video().currentTime + d * (e.shiftKey ? 1 : 0.1)); } };
for (const h of $('#range').children) {
  drag(h, (e) => { video().pause(); const off = range[h.dataset.r] - timeAt(e); return (m) => setRange(h.dataset.r, timeAt(m) + off); });
  h.onkeydown = (e) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); setRange(h.dataset.r, range[h.dataset.r] + d * (e.shiftKey ? 1 : 0.1)); } };
}
$('#play').onclick = () => {
  const m = video();
  if (!m.paused) return m.pause();
  if (range?.loop && !range.cut && (m.currentTime < range.s - 0.05 || m.currentTime >= range.e - 0.05)) seek(range.s);
  else if (m.currentTime >= m.duration - 0.05) seek(0);
  m.play();
};
$('#media').onclick = () => video() && !comparing() && $('#play').click();
$('#mute').onclick = () => { muted = !muted; if (video()) video().muted = muted; $('#mute').textContent = muted ? 'Unmute' : 'Mute'; };

// Moves the playhead, plays only the part being kept, and holds the original in step.
(function tick() {
  requestAnimationFrame(tick);
  const m = project && video();
  if (!m) return;
  const t = m.currentTime, v = current();
  $('#playhead').style.left = `${Math.min(100, t / v.duration * 100)}%`;
  const text = `${clock(t)} / ${clock(v.duration)}`;
  if ($('#clock').textContent !== text) { $('#clock').textContent = text; $('#track').setAttribute('aria-valuenow', t.toFixed(1)); $('#track').setAttribute('aria-valuetext', clock(t)); }
  const label = m.paused ? 'Play' : 'Pause';
  if ($('#play').textContent !== label) $('#play').textContent = label;
  if (range?.loop && !m.paused) {
    if (range.cut && t >= range.s && t < range.e) seek(range.e);
    if (!range.cut && t >= range.e) { m.pause(); seek(range.e); }
  }
  if (tool === 'Text' && !comparing()) $('#words').style.visibility = !range || (t >= range.s - 0.05 && t <= range.e) ? '' : 'hidden';
  const old = $('#before video');
  if (!old || !old.duration) return;
  const speed = v.timing.reduce((s, o) => s * (o.op === 'speed' ? o.factor : 1), 1);
  old.playbackRate = Math.max(0.0625, Math.min(16, speed));
  if (m.paused !== old.paused) m.paused ? old.pause() : old.play().catch(() => {});
  const want = sourceTime(t);
  if (Math.abs(old.currentTime - want) > (m.paused ? 0.04 : 0.15 * Math.max(1, speed)) && !old.seeking) old.currentTime = want;
})();

// ---- opening files ----

const upload = async (file) => {
  if (!file || waiting || !(await settle())) return;
  busy({ what: 'Opening' });
  send(`/api/upload?name=${encodeURIComponent(file.name)}`, null, file);
};
$('#file').onchange = (e) => { upload(e.target.files[0]); e.target.value = ''; };
$('#another').onclick = async () => { if (await settle()) { home = true; dirty = false; draw(); } };
async function showRecent() {
  const list = await (await fetch('/api/recent')).json();
  $('#recent').hidden = !list.length;
  $('#recent ul').replaceChildren(...list.map((r) => el('li', {}, el('button', { type: 'button', title: r.name, onclick: () => send('/api/resume', { id: r.id }) },
    el('img', { src: `/media/${encodeURIComponent(r.id)}/${r.current}?thumb`, alt: '', loading: 'lazy', onerror() { this.style.visibility = 'hidden'; } }), el('span', { textContent: r.name })))));
}
$('#fix').onclick = async () => { if (await settle()) send('/api/apply', { ops: [{ op: 'fix' }] }); };
$('#snap').onclick = async () => { const t = video().currentTime; if (await settle()) send('/api/frame', { time: t }); };
$('#sample').onclick = () => send('/api/sample');
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', (e) => {
  e.preventDefault(); document.body.classList.remove('dragging');
  const files = e.dataTransfer.files;
  if (files.length > 1) return say('One file at a time, please.');
  upload(files[0]);
});

// ---- form pieces ----

const field = (label, input, note = '') => el('label', {}, el('span', { className: 'name' }, label, el('output', { textContent: note })), input);
function slider(name, label, min, max, value, show = (v) => v, step = 1) {
  const input = el('input', { type: 'range', name, min, max, step, value });
  const f = field(label, input, show(value));
  input.addEventListener('input', () => { $('output', f).textContent = show(Number(input.value)); });
  return f;
}
const textInput = (name, label, value, props) => field(label, el('input', { name, value, ...props }));
const select = (name, label, options) => field(label, el('select', { name }, ...options.map(([v, t]) => el('option', { value: v, textContent: t }))));
const check = (name, label, on) => el('label', { className: 'check' }, el('input', { type: 'checkbox', name, checked: on }), label);
const picks = (className, options, on, start) => {
  const box = el('div', { className });
  for (const [value, text, title] of options) {
    const b = el('button', { type: 'button', textContent: text });
    if (title) { b.title = title; b.setAttribute('aria-label', title); }
    b.setAttribute('aria-pressed', value === start);
    b.onclick = () => { for (const o of box.children) o.setAttribute('aria-pressed', o === b); on(value); };
    box.append(b);
  }
  return box;
};
const reset = () => el('button', { type: 'button', id: 'reset', textContent: 'Reset', hidden: true, onclick: () => pick(tool) });
const signed = (v) => (v > 0 ? `+${v}` : v);
const value = (name) => { const i = $('#panel').elements[name]; return i.type === 'checkbox' ? i.checked : i.type === 'range' || i.type === 'number' ? Number(i.value) : i.value; };

// ---- crop box ----

let box = null, shape = 0, spot = { x: 50, y: 50 }; // box is in picture pixels; shape is width / height, or 0 for free; spot is the middle of the text, in percent
function setShape(r) {
  const v = current(); shape = r;
  const w = r ? Math.min(v.width, v.height * r) : v.width * 0.9, h = r ? w / r : v.height * 0.9;
  box = { x: (v.width - w) / 2, y: (v.height - h) / 2, w, h };
  overlays();
}
function changeBox(start, dx, dy, handle) {
  const v = current(), min = 16;
  let { x, y, w, h } = start;
  if (!handle) { x = Math.max(0, Math.min(v.width - w, x + dx)); y = Math.max(0, Math.min(v.height - h, y + dy)); }
  else {
    const west = handle.includes('w'), north = handle.includes('n');
    const right = x + w, bottom = y + h;
    const maxW = west ? right : v.width - x, maxH = north ? bottom : v.height - y;
    w = Math.max(min, Math.min(maxW, w + (west ? -dx : dx)));
    h = Math.max(min, Math.min(maxH, h + (north ? -dy : dy)));
    if (shape) { w = Math.min(w, maxH * shape); h = w / shape; }
    if (west) x = right - w;
    if (north) y = bottom - h;
  }
  box = { x, y, w, h };
  touch(); overlays();
}
drag($('#crop'), (e) => {
  const start = { ...box }, k = current().width / $('#frame').clientWidth, { clientX, clientY } = e, handle = e.target.dataset.h;
  return (m) => changeBox(start, (m.clientX - clientX) * k, (m.clientY - clientY) * k, handle);
});
$('#crop').onkeydown = (e) => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d) return;
  e.preventDefault();
  const step = current().width / 100;
  changeBox(box, d[0] * step, d[1] * step, e.shiftKey && tool === 'Crop' ? 'se' : undefined);
};

// ---- live previews on top of the picture ----

// Breaks lines exactly where the saved file will (see wrap in font.mjs).
const pen = document.createElement('canvas').getContext('2d');
function wrap(text, most) {
  pen.font = '700 100px "Inter Caption", sans-serif'; pen.fontKerning = 'none';
  const wide = (t) => pen.measureText(t).width / 100, lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (wide(joined) <= most) { line = joined; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) { if (line && wide(line + ch) > most) { lines.push(line); line = ''; } line += ch; }
    }
    lines.push(line);
  }
  return lines.join('\n').replace(/^\n+|\n+$/g, '');
}

function overlays() {
  if (!project) return;
  layout();
  const live = !comparing(), v = current(), frame = $('#frame'), k = frame.clientWidth / v.width;
  $('#before').hidden = $('#split').hidden = live; frame.classList.toggle('comparing', !live);
  splitAt(Number($('#split').getAttribute('aria-valuenow') ?? 50));
  const crop = live && box && (tool === 'Crop' || (tool === 'Export' && value('mode') === 'fill'));
  $('#crop').hidden = !crop; $('#crop').classList.toggle('fixed', tool === 'Export');
  if (crop) Object.assign($('#crop').style, { left: `${box.x * k}px`, top: `${box.y * k}px`, width: `${box.w * k}px`, height: `${box.h * k}px` });
  if ($('#cropsize') && box) $('#cropsize').textContent = `${Math.round(box.w)} × ${Math.round(box.h)}`;
  if (project.kind === 'video') drawRange();

  const color = live && tool === 'Color';
  $('#media').classList.toggle('live', color);
  if (color) colorFilter(...COLORS.map((n) => value(n) / 100));

  const text = live && tool === 'Text' && value('text').trim();
  $('#words').hidden = !text;
  if (text) {
    const words = $('#words'), px = Math.max(8, Math.round(Math.min(v.width, v.height) * value('size') / 100)), solid = value('background');
    words.textContent = wrap(value('text'), v.width * 0.88 / px);
    Object.assign(words.style, { fontSize: `${px * k}px`, color: value('color'), background: solid ? 'rgb(0 0 0 / .6)' : '', boxShadow: solid ? `0 0 0 ${px * k * 0.35}px rgb(0 0 0 / .6)` : '', webkitTextStroke: solid ? '' : `${px * k / 8}px rgb(0 0 0 / .75)`, paintOrder: 'stroke fill' });
    const place = (percent, room, size) => Math.max(0, Math.min(room - size, percent / 100 * room - size / 2));
    words.style.left = `${place(spot.x, frame.clientWidth, words.offsetWidth)}px`;
    words.style.top = `${place(spot.y, frame.clientHeight, words.offsetHeight)}px`;
  }
}

// Moves the text, keeping it inside the picture and catching on the middle lines.
function moveText(x, y, snap) {
  const f = $('#frame'), w = $('#words'), half = [w.offsetWidth / f.clientWidth * 50, w.offsetHeight / f.clientHeight * 50];
  const keep = (at, h) => { const p = Math.max(h, Math.min(100 - h, at)); return snap && Math.abs(p - 50) < 1.5 ? 50 : h > 50 ? 50 : p; };
  spot = { x: keep(x, half[0]), y: keep(y, half[1]) };
  const [down, across] = $('#guides').children;
  $('#guides').hidden = !snap; down.classList.toggle('on', spot.x === 50); across.classList.toggle('on', spot.y === 50);
  touch(); overlays();
}
drag($('#words'), (e) => {
  const from = { ...spot }, f = $('#frame'), { clientX, clientY } = e;
  return (m) => moveText(from.x + (m.clientX - clientX) / f.clientWidth * 100, from.y + (m.clientY - clientY) / f.clientHeight * 100, true);
});
$('#words').onkeydown = (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); moveText(spot.x + d[0], spot.y + d[1]); } };

// Same maths as OPS.adjust in ops.mjs, so what you see is what gets saved. Change both together.
function colorFilter(b, c, s, w) {
  const [gamma, line] = document.querySelectorAll('#live feComponentTransfer');
  for (const f of gamma.children) f.setAttribute('exponent', 2 ** -b);
  for (const f of line.children) { f.setAttribute('slope', 2 ** c); f.setAttribute('intercept', 0.5 - 0.5 * 2 ** c); }
  const k = 1 + s, luma = [0.2126, 0.7152, 0.0722], gain = [1 + 0.2 * w, 1, 1 - 0.2 * w];
  $('#live feColorMatrix').setAttribute('values', [0, 1, 2].map((r) => [...[0, 1, 2].map((i) => (luma[i] * (1 - k) + (r === i ? k : 0)) * gain[i]), 0, 0].join(' ')).join(' ') + ' 0 0 0 1 0');
}

// ---- the tools ----
// Each has `build` (the controls) and `ops` (the edits to send, or a string saying what is missing).

// Same sizes as EXPORTS in ops.mjs.
const PLACES = {
  youtube: [1920, 1080, 'YouTube'], tiktok: [1080, 1920, 'TikTok, Reels, Shorts'], instagram: [1080, 1350, 'Instagram post'],
  square: [1080, 1080, 'Square post'], thumbnail: [1280, 720, 'YouTube thumbnail', 'photo'],
};
const COLORS = ['brightness', 'contrast', 'saturation', 'warmth'];
const LEVELS = [['medium', 'Medium: good for sharing'], ['light', 'Light: barely visible'], ['strong', 'Strong: smallest file']];

function tools() {
  const v = current(), isVideo = project.kind === 'video';
  const round = (t) => Math.round(t * 1000) / 1000;
  const timeInputs = () => {
    const input = (name, label, end) => { const i = el('input', { name, onchange: () => { const t = time(i.value); if (Number.isFinite(t)) setRange(end, t); drawRange(); } }); return field(label, i); };
    return el('div', { className: 'pair' }, input('start', 'Start', 's'), input('end', 'End', 'e'));
  };
  const Trim = {
    build() {
      range = { s: 0, e: v.duration, cut: false, loop: true };
      const here = (label, end) => el('button', { type: 'button', textContent: label, onclick: () => setRange(end, video().currentTime) });
      return [el('p', { textContent: 'Drag the yellow handles on the timeline.' }), picks('picks', [[false, 'Keep this part'], [true, 'Cut it out']], (cut) => { range.cut = cut; if (cut && range.s === 0 && range.e === v.duration) { range.s = v.duration * 0.4; range.e = v.duration * 0.6; } touch(); drawRange(); }, false),
        timeInputs(), el('div', { className: 'pair' }, here('Start at playhead', 's'), here('End at playhead', 'e')), el('p', {}, 'New length: ', el('span', { id: 'length' }))];
    },
    ops() {
      const { s, e, cut } = range, atStart = s < 0.01, atEnd = e > v.duration - 0.01;
      if (atStart && atEnd) return 'Drag a yellow handle on the timeline first.';
      return [cut ? { op: 'cut', start: round(s), end: round(e) } : { op: 'trim', ...(!atStart && { start: round(s) }), ...(!atEnd && { end: round(e) }) }];
    },
  };
  const Crop = {
    build() {
      setTimeout(() => setShape(0));
      return [picks('picks', [[0, 'Free'], [1, '1:1'], [4 / 5, '4:5'], [16 / 9, '16:9'], [9 / 16, '9:16']], (r) => { setShape(r); touch(); }, 0), el('p', {}, 'Drag the box or its corners. Size: ', el('span', { id: 'cropsize' }))];
    },
    ops: () => { const x = Math.floor(box.x), y = Math.floor(box.y); return [{ op: 'crop', x, y, width: Math.max(2, Math.min(v.width - x, Math.round(box.w))), height: Math.max(2, Math.min(v.height - y, Math.round(box.h))) }]; },
  };
  const Export = {
    button: 'Export and download',
    build() {
      const aim = () => { const [w, h] = PLACES[value('for')]; setShape(w / h); };
      setTimeout(aim);
      const place = select('for', 'Where is it going?', Object.entries(PLACES).filter(([, p]) => !p[3] || p[3] === project.kind).map(([k, p]) => [k, `${p[2]} (${p[0]} × ${p[1]})`]));
      $('select', place).onchange = aim;
      return [place, select('mode', 'If the shape is different', [['fill', 'Crop to fill'], ['blur', 'Show all, blurred edges'], ['bars', 'Show all, black bars']]), el('p', { textContent: 'When cropping, drag the box to choose what to keep.' })];
    },
    ops() {
      const roomX = v.width - box.w, roomY = v.height - box.h, at = roomX > roomY ? box.x / roomX : roomY > 0 ? box.y / roomY : 0.5;
      return [{ op: 'export', for: value('for'), mode: value('mode'), ...(value('mode') === 'fill' && { focus: Math.round(Math.max(0, Math.min(1, at)) * 1000) / 10 }) }];
    },
    after: () => $('#download').click(),
  };
  const Sound = {
    build: () => (v.sound ? [slider('volume', 'Volume', 0, 300, 100, (x) => (x ? `${x}%` : 'Muted'), 5)] : [el('p', { textContent: 'This video has no sound.' })]),
    ops: () => (!v.sound ? 'This video has no sound.' : value('volume') === 100 ? 'Move the slider first.' : [{ op: 'sound', volume: value('volume') }]),
  };
  const Resize = {
    build() {
      const w = el('input', { type: 'number', name: 'width', value: v.width, min: 2 }), h = el('input', { type: 'number', name: 'height', value: v.height, min: 2 });
      w.oninput = () => { h.value = Math.round(w.value * v.height / v.width); };
      h.oninput = () => { w.value = Math.round(h.value * v.width / v.height); };
      return [el('div', { className: 'pair' }, field('Width', w), field('Height', h)), picks('picks', [[0.25, '25%'], [0.5, '50%'], [0.75, '75%'], [2, '200%']], (k) => { w.value = Math.round(v.width * k); w.oninput(); touch(); })];
    },
    ops: () => (value('width') === v.width ? 'Enter a new size first.' : [{ op: 'resize', width: value('width'), height: value('height'), mode: 'stretch' }]),
  };
  const Rotate = {
    quick: true,
    build: () => [picks('picks', [[-90, 'Left'], [90, 'Right'], [180, 'Upside down']], async (degrees) => send('/api/apply', { ops: [{ op: 'rotate', degrees }] }))],
  };
  const Speed = {
    build: () => [slider('factor', 'Speed', 0.25, 4, 1, (x) => `${x}x`, 0.05), el('p', { textContent: 'Voices keep their normal pitch.' })],
    ops: () => (value('factor') === 1 ? 'Move the slider first.' : [{ op: 'speed', factor: value('factor') }]),
  };
  const Silence = {
    build: () => [slider('min', 'Cut pauses longer than', 0.2, 3, 0.6, (x) => `${x} s`, 0.1), slider('threshold', 'Counts as silent below', -60, -15, -35, (x) => `${x} dB`), el('p', { textContent: 'If the room is noisy, move the second slider to the right.' })],
    ops: () => (v.sound ? [{ op: 'silence', min: value('min'), threshold: value('threshold') }] : 'This video has no sound, so there are no silences to find.'),
  };
  const Color = {
    build: () => COLORS.map((n) => slider(n, n[0].toUpperCase() + n.slice(1), -100, 100, 0, signed)),
    ops() {
      const set = Object.fromEntries(COLORS.map((n) => [n, value(n)]).filter(([, x]) => x));
      return Object.keys(set).length ? [{ op: 'adjust', ...set }] : 'Move a slider first.';
    },
  };
  const Text = {
    build() {
      spot = { x: 50, y: 85 };
      if (isVideo) range = { s: 0, e: v.duration };
      return [field('Words', el('textarea', { name: 'text', placeholder: 'Type your text' })), el('p', { textContent: isVideo ? 'Drag the text on the video. Drag the yellow handles to choose when it shows.' : 'Drag the text on the photo to place it.' }),
        slider('size', 'Size', 2, 25, 7), field('Color', el('input', { type: 'color', name: 'color', value: '#ffffff' })), check('background', 'Dark background', false), ...(isVideo ? [timeInputs()] : [])];
    },
    ops() {
      if (!value('text').trim()) return 'Type some text first.';
      const part = range && (range.s > 0.01 || range.e < v.duration - 0.01);
      return [{ op: 'text', text: value('text'), x: round(spot.x), y: round(spot.y), size: value('size'), color: value('color'), background: value('background'), ...(part && { start: round(range.s), end: round(range.e) }) }];
    },
  };
  const Captions = {
    build: () => [field('One caption per line', el('textarea', { name: 'text', rows: 7, placeholder: '0:00 - 0:03 Hello there\n0:03 - 0:06 Welcome back' })), el('p', { textContent: 'You can also paste the contents of an SRT file.' })],
    ops: () => (value('text').trim() ? [{ op: 'captions', text: value('text') }] : 'Type some captions first.'),
  };
  const Compress = {
    build: () => [select('level', 'How much', LEVELS), textInput('target', 'Or stay under this many MB', '', { type: 'number', min: 0, step: 'any', placeholder: 'For example 25' }), ...(!isVideo && v.format === 'png' ? [el('p', { textContent: 'PNG files can\'t be compressed this way. Use Convert to make a JPG or WebP first.' })] : [])],
    ops: () => [{ op: 'compress', ...(value('target') > 0 ? { targetMB: value('target') } : { level: value('level') }) }],
  };
  const Convert = {
    build: () => [select('format', 'Save as', [['jpg', 'JPG: photos, works everywhere'], ['png', 'PNG: exact, larger'], ['webp', 'WebP: small, for websites']].filter(([f]) => f !== v.format)), el('p', { textContent: `This photo is ${v.format.toUpperCase()} now.` })],
    ops: () => [{ op: 'convert', format: value('format') }],
  };
  return isVideo ? { Trim, Crop, Text, Captions, Color, Sound, Silence, Speed, Rotate, Resize, Compress, Export } : { Color, Crop, Text, Rotate, Resize, Compress, Convert, Export };
}

function pick(name) {
  tool = name; box = null; range = null; dirty = false;
  const list = tools(), chosen = list[name];
  $('#tools').replaceChildren(...Object.keys(list).map((t) => {
    const b = el('button', { type: 'button', textContent: t, onclick: async () => { if (!(await settle())) return; if (comparing()) $('#compare').click(); pick(t); } });
    b.setAttribute('aria-pressed', t === name);
    return b;
  }));
  $('#panel').replaceChildren(...chosen.build(), ...(chosen.quick ? [] : [el('div', { className: 'actions' }, reset(), el('button', { type: 'submit', className: 'primary', textContent: chosen.button ?? 'Apply' }))]));
  overlays(); lock();
}
$('#panel').addEventListener('input', () => { touch(); if (comparing()) $('#compare').setAttribute('aria-pressed', false); overlays(); });
$('#panel').onsubmit = (e) => {
  e.preventDefault();
  const ops = tools()[tool].ops(), after = tools()[tool].after;
  if (typeof ops === 'string') say(ops); else send('/api/apply', { ops }).then((done) => { if (done) after?.(); });
};
document.fonts.load('700 20px "Inter Caption"').then(overlays);
fetch('/api/check').then((r) => r.json()).then((c) => {
  $('#missing').hidden = c.ffmpeg && c.text && c.video;
  $('#missing').textContent = c.ffmpeg ? 'The ffmpeg on this computer is missing some features, so some edits won\'t work. Ask Claude to help you install the full version.' : 'One free tool, ffmpeg, still has to be installed before you can edit. Ask Claude to help you install it.';
});
