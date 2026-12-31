// Every edit the tool knows. Each one checks its settings, then adds ffmpeg filters to `ctx`.
//
// ctx = { kind, width, height, duration, audio, v: [video filters], a: [audio filters],
//         out: { format, level, targetMB }, files: { name: text or {copy} }, tool, warnings }
//
// To add a new kind of edit, add an entry to OPS.
import { UserError } from './ffmpeg.mjs';
import { fontFor, wrap } from './font.mjs';
import { diagnose, describe } from './fix.mjs';

const fail = (message) => { throw new UserError(message); };
const n = (x) => String(Number(x.toFixed(4)));
const even = (x) => Math.max(2, Math.round(x / 2) * 2);

export function seconds(value, name = 'time') {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const m = String(value ?? '').trim().replace(',', '.').match(/^(-)?(?:(?:(\d+):)?(\d+):)?(\d+(?:\.\d+)?)$/);
  if (!m) fail(`I don't understand the ${name} "${value}". Use seconds, or minutes:seconds like 1:30.`);
  return (m[1] ? -1 : 1) * ((Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) * 60 + Number(m[4]));
}

export function clock(s) {
  const t = Math.round(s * 10) / 10, rest = Math.round((t % 60) * 10) / 10;
  return `${Math.floor(t / 60)}:${rest < 10 ? '0' : ''}${rest}`;
}

function number(value, name, min, max, fallback) {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(`"${name}" has to be a number.`);
  if (value < min || value > max) fail(`"${name}" has to be between ${min} and ${max}.`);
  return value;
}

function choice(value, name, options, fallback) {
  if (value === undefined) return fallback;
  if (!options.includes(value)) fail(`"${name}" has to be one of: ${options.join(', ')}.`);
  return value;
}

export const EXPORTS = {
  youtube: { name: 'YouTube', width: 1920, height: 1080 },
  tiktok: { name: 'TikTok, Reels and Shorts', width: 1080, height: 1920 },
  instagram: { name: 'Instagram post', width: 1080, height: 1350 },
  square: { name: 'square post', width: 1080, height: 1080 },
  thumbnail: { name: 'YouTube thumbnail', width: 1280, height: 720, only: 'photo', format: 'jpg', targetMB: 1.9 },
};

const FOCUS = { center: [0.5, 0.5], left: [0, 0.5], right: [1, 0.5], top: [0.5, 0], bottom: [0.5, 1] };
// A named side, or how far across to look: 0 is the left or top edge, 100 the right or bottom.
const focusOf = (value) => (typeof value === 'number' ? Array(2).fill(number(value, 'focus', 0, 100) / 100) : FOCUS[choice(value, 'focus', Object.keys(FOCUS), 'center')]);

// ---- shared pieces -------------------------------------------------------

function cropTo(ctx, w, h, x, y) {
  if (ctx.kind === 'video') { w = Math.min(even(w), ctx.width); h = Math.min(even(h), ctx.height); }
  w = Math.round(w); h = Math.round(h);
  x = Math.max(0, Math.min(Math.round(x), ctx.width - w));
  y = Math.max(0, Math.min(Math.round(y), ctx.height - h));
  ctx.v.push(`crop=${w}:${h}:${x}:${y}`);
  ctx.width = w; ctx.height = h;
}

function cropAspect(ctx, aspect, focus) {
  const [fx, fy] = focusOf(focus);
  const w = Math.min(ctx.width, ctx.height * aspect), h = Math.min(ctx.height, ctx.width / aspect);
  cropTo(ctx, w, h, (ctx.width - w) * fx, (ctx.height - h) * fy);
}

function scaleTo(ctx, w, h) {
  const limit = ctx.kind === 'video' ? 7680 : 16000;
  if (ctx.kind === 'video') { w = even(w); h = even(h); } else { w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); }
  if (w > limit || h > limit) fail(`${w} x ${h} is too big. The limit is ${limit} pixels on a side.`);
  ctx.v.push(`scale=${w}:${h}:flags=lanczos,setsar=1`);
  ctx.width = w; ctx.height = h;
}

// Fits the picture into an exact frame: fill crops it, blur and bars show all of it.
function frameTo(ctx, W, H, p) {
  const mode = choice(p.mode, 'mode', ['fill', 'blur', 'bars'], 'fill');
  if (mode === 'fill' || Math.abs(ctx.width / ctx.height - W / H) < 0.01) { cropAspect(ctx, W / H, p.focus); return scaleTo(ctx, W, H); }
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,setsar=1`;
  if (mode === 'bars') ctx.v.push(fit, `pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:black`);
  else {
    const id = ctx.v.length, w = even(W / 4), h = even(H / 4);
    ctx.v.push(`split[bg${id}][fg${id}];[bg${id}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=12,scale=${W}:${H},setsar=1[soft${id}];[fg${id}]${fit}[sharp${id}];[soft${id}][sharp${id}]overlay=(W-w)/2:(H-h)/2`);
  }
  ctx.width = W; ctx.height = H;
}

// Adds terms as a balanced tree: ffmpeg refuses very deeply nested sums.
const sum = (terms) => (terms.length === 1 ? terms[0] : `(${sum(terms.slice(0, terms.length >> 1))}+${sum(terms.slice(terms.length >> 1))})`);

// Keeps only the given [start, end] ranges, and closes the gaps with picture and sound in step.
function keepRanges(ctx, ranges) {
  const inside = sum(ranges.map(([a, b]) => `gte(t,${n(a)})*lt(t,${n(b)})`));
  const gaps = ranges.map(([a], i) => [a, a - (i ? ranges[i - 1][1] : 0)]).filter(([, gap]) => gap > 0);
  const removed = gaps.length ? sum(gaps.map(([a, gap]) => `gte(T,${n(a - 0.0005)})*${n(gap)}`)) : '0';
  ctx.v.push(`select='${inside}'`, `setpts='PTS-${removed}/TB'`);
  if (ctx.audio) ctx.a.push('asetnsamples=n=256:p=0', `aselect='${inside}'`, `asetpts='PTS-${removed}/TB'`, 'aresample=async=1:first_pts=0');
  ctx.duration = ranges.reduce((total, [a, b]) => total + b - a, 0);
}

const POSITIONS = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
const SIZES = { small: 4, medium: 6, large: 10 }; // percent of the shorter side

function textStyle(p, position, size) {
  const color = p.color ?? 'white';
  if (!/^(#[0-9a-f]{6}|[a-z]+)$/i.test(color)) fail(`I don't know the color "${color}". Use a name like yellow, or a code like #ffcc00.`);
  return {
    color: color.replace('#', '0x'),
    background: p.background === true,
    position: choice(p.position, 'position', POSITIONS, position),
    at: p.x === undefined && p.y === undefined ? null : [number(p.x, 'x', 0, 100, 50) / 100, number(p.y, 'y', 0, 100, 50) / 100],
    size: typeof p.size === 'string' ? SIZES[choice(p.size, 'size', Object.keys(SIZES))] : number(p.size, 'size', 1, 50, size),
  };
}

function drawText(ctx, text, style, from, to) {
  if (!ctx.tool.text) fail("The ffmpeg on this computer was built without text drawing, so I can't add text or captions. A fuller version of ffmpeg is needed.");
  const clean = String(text ?? '').replace(/\r/g, '').replace(/\t/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u200b\ufeff]/g, '');
  if (!clean.trim()) fail('The text is empty.');
  const font = fontFor(clean);
  const { width: W, height: H } = ctx;
  const px = Math.max(8, Math.round((Math.min(W, H) * style.size) / 100));
  const lines = wrap(font, clean, (W * 0.88) / px);
  const step = px * 1.25, block = step * lines.length;
  const marginX = W * 0.06, marginY = H * (H > W * 1.5 ? 0.12 : 0.06); // phone apps cover the edges of tall videos
  if (block > H - marginY) fail('That text is too long to fit. Use a smaller size or fewer words.');
  const widest = Math.max(...lines.map((l) => font.width(l))) * px;
  // `at` is the middle of the text, kept inside the picture.
  const inside = (middle, size, room) => Math.max(0, Math.min(room - size, middle * room - size / 2));
  const middle = style.at && inside(style.at[0], widest, W) + widest / 2;
  const top = style.at ? inside(style.at[1], block, H) : style.position.startsWith('top') ? marginY : style.position.startsWith('bottom') ? H - marginY - block : (H - block) / 2;
  const side = style.at ? 'center' : style.position.endsWith('left') ? 'left' : style.position.endsWith('right') ? 'right' : 'center';
  const enable = from === undefined ? '' : `:enable='gte(t,${n(from)})*lt(t,${n(to)})'`;

  if (style.background) {
    const pad = px * 0.45, wide = widest;
    const left = side === 'left' ? marginX : side === 'right' ? W - marginX - wide : (middle ?? W / 2) - wide / 2;
    const x = Math.max(0, Math.round(left - pad)), y = Math.max(0, Math.round(top - pad * 0.6));
    ctx.v.push(`drawbox=x=${x}:y=${y}:w=${Math.min(W - x, Math.round(wide + pad * 2))}:h=${Math.min(H - y, Math.round(block + pad * 1.2))}:color=black@0.6:t=fill${enable}`);
  }
  // Files sit in ffmpeg's working folder, so no text or path ever needs escaping.
  ctx.fonts ??= new Map();
  if (!ctx.fonts.has(font.file)) {
    ctx.fonts.set(font.file, `font${ctx.fonts.size}`);
    ctx.files[ctx.fonts.get(font.file)] = { copy: font.file };
  }
  lines.forEach((line, i) => {
    if (!line) return;
    const name = `text${Object.keys(ctx.files).length}.txt`;
    ctx.files[name] = line;
    const x = { left: n(marginX), right: `w-text_w-${n(marginX)}`, center: `${n(middle ?? W / 2)}-text_w/2` }[side];
    const outline = style.background ? '' : `:borderw=${Math.max(1, Math.round(px / 16))}:bordercolor=black@0.75`;
    ctx.v.push(`drawtext=fontfile=${ctx.fonts.get(font.file)}:textfile=${name}:expansion=none:fontsize=${px}:fontcolor=${style.color}${outline}:x=${x}:y=${n(top + step * i + px * 0.95)}-ascent${enable}`);
  });
}

// Accepts SRT, VTT, or simple lines like "0:01 - 0:04 Hello there".
export function parseCaptions(text) {
  const time = String.raw`(?:\d+:)?\d+(?::\d+)?(?:[.,]\d+)?`;
  const range = new RegExp(`^\\s*(${time})\\s*(?:-->|-|–|—|to)\\s*(${time})\\s*(.*)$`);
  const items = [];
  let open = null;
  const lines = text.replace(/^\ufeff/, '').replace(/\r/g, '').split('\n');
  lines.forEach((line, i) => {
    const m = line.match(range);
    if (m) {
      const arrow = line.includes('-->');
      open = { start: seconds(m[1]), end: seconds(m[2]), text: arrow ? '' : m[3] };
      items.push(open);
    } else if (!line.trim()) open = null;
    else if (open) open.text += (open.text ? '\n' : '') + line.replace(/<[^>]+>/g, '').trim();
    else if (!/^\s*\d+\s*$/.test(line) && !/^(WEBVTT|NOTE|STYLE)/.test(line) && !/-->/.test(lines[i + 1] ?? '')) fail(`I can't tell when to show "${line.trim()}". Write each caption like: 0:01 - 0:04 Hello there`);
  });
  if (!items.length) fail('I found no captions there. Write each one like: 0:01 - 0:04 Hello there');
  return items;
}

// ---- the edits -----------------------------------------------------------

export const OPS = {
  trim: {
    kinds: ['video'], params: ['start', 'end'],
    label: (p) => (p.end === undefined ? `Start at ${clock(seconds(p.start))}` : p.start === undefined ? `End at ${clock(seconds(p.end))}` : `Trim ${clock(seconds(p.start))} to ${clock(seconds(p.end))}`),
    // Turned into plain start and end times once, so later renders repeat it exactly.
    resolve(ctx, p) {
      const fromEnd = (v) => (v < 0 ? ctx.duration + v : v);
      const start = p.start === undefined ? 0 : fromEnd(seconds(p.start, 'start'));
      const end = p.end === undefined ? ctx.duration : Math.min(ctx.duration, fromEnd(seconds(p.end, 'end')));
      if (start < 0 || end < 0 || start >= ctx.duration) fail(`This video is only ${clock(ctx.duration)} long, so I can't trim it that way.`);
      if (end - start < 0.1) fail('That trim would leave nothing. The end has to come after the start.');
      if (start === 0 && end === ctx.duration) fail('That trim covers the whole video, so nothing would change.');
      return { ...(start > 0 && { start }), ...(end < ctx.duration && { end }) };
    },
    build(ctx, { start = 0, end = ctx.duration }) {
      if (!ctx.v.length && !ctx.seek) ctx.seek = { start, length: end - start }; // first edit: jump straight there, much faster
      else {
        ctx.v.push(`trim=start=${n(start)}:end=${n(end)}`, `setpts=PTS-${n(start)}/TB`);
        if (ctx.audio) ctx.a.push(`atrim=start=${n(start)}:end=${n(end)}`, `asetpts=PTS-${n(start)}/TB`);
      }
      ctx.duration = end - start;
    },
  },

  cut: {
    kinds: ['video'], params: ['start', 'end'],
    label: (p) => `Cut out ${clock(seconds(p.start))} to ${clock(seconds(p.end))}`,
    resolve(ctx, p) {
      const start = Math.max(0, seconds(p.start, 'start')), end = Math.min(ctx.duration, seconds(p.end, 'end'));
      if (start >= ctx.duration) fail(`This video is only ${clock(ctx.duration)} long, so there is nothing to cut there.`);
      if (end <= start) fail('The end of the cut has to come after the start.');
      if (ctx.duration - (end - start) < 0.1) fail('That would cut out the whole video.');
      return { start, end };
    },
    build: (ctx, { start, end }) => keepRanges(ctx, [[0, start], [end, ctx.duration]].filter(([a, b]) => b - a > 0.02)),
  },

  silence: {
    kinds: ['video'], params: ['threshold', 'min', 'pad'],
    label: (p) => `Cut ${p.keep.length > 1 || p.keep[0][0] > 0 ? 'silences' : 'silence'}`,
    async resolve(ctx, p, { detectSilence }) {
      if (!ctx.audio) fail('This video has no sound, so there are no silences to find.');
      const threshold = number(p.threshold, 'threshold', -90, -5, -35);
      const min = number(p.min, 'min', 0.1, 30, 0.6), pad = number(p.pad, 'pad', 0, 2, 0.1);
      const quiet = (await detectSilence(threshold, min)).map(([a, b]) => [a <= 0.05 ? 0 : a + pad, b >= ctx.duration - 0.05 ? ctx.duration : b - pad]).filter(([a, b]) => b - a > 0.05);
      if (!quiet.length) fail(`I found no silences longer than ${min} seconds, so I changed nothing. If there is background noise, try a higher threshold such as ${Math.min(-5, threshold + 10)}.`);
      const keep = [];
      let at = 0;
      for (const [a, b] of [...quiet, [ctx.duration, ctx.duration]]) { if (a - at > 0.05) keep.push([+at.toFixed(3), +a.toFixed(3)]); at = b; }
      if (!keep.length) fail('The whole video counts as silent, so I changed nothing.');
      return { keep };
    },
    build: (ctx, { keep }) => keepRanges(ctx, keep),
  },

  speed: {
    kinds: ['video'], params: ['factor'],
    label: (p) => `Speed ${p.factor}x`,
    build(ctx, p) {
      const factor = number(p.factor, 'factor', 0.1, 10);
      if (factor === 1) fail('A speed of 1 is normal speed, so nothing would change.');
      ctx.v.push(`setpts=PTS/${n(factor)}`);
      if (ctx.audio) {
        let left = factor; // each step can only halve or double
        while (left > 2) { ctx.a.push('atempo=2'); left /= 2; }
        while (left < 0.5) { ctx.a.push('atempo=0.5'); left /= 0.5; }
        ctx.a.push(`atempo=${n(left)}`);
      }
      ctx.duration /= factor;
    },
  },

  crop: {
    kinds: ['photo', 'video'], params: ['x', 'y', 'width', 'height', 'aspect', 'focus'],
    label: (p) => (p.aspect ? `Crop to ${p.aspect}` : `Crop to ${p.width} x ${p.height}`),
    build(ctx, p) {
      if (p.aspect !== undefined) {
        const m = String(p.aspect).match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
        if (!m || !+m[1] || !+m[2]) fail('Write the shape like 1:1, 4:5 or 16:9.');
        return cropAspect(ctx, m[1] / m[2], p.focus);
      }
      const w = number(p.width, 'width', 2, 1e5), h = number(p.height, 'height', 2, 1e5);
      const x = number(p.x, 'x', 0, 1e5, (ctx.width - w) / 2), y = number(p.y, 'y', 0, 1e5, (ctx.height - h) / 2);
      if (x < 0 || y < 0 || x + w > ctx.width + 1 || y + h > ctx.height + 1) fail(`That crop goes outside the picture, which is ${ctx.width} x ${ctx.height}.`);
      cropTo(ctx, w, h, x, y);
    },
  },

  vertical: {
    kinds: ['photo', 'video'], params: ['mode', 'focus'],
    label: (p) => ({ blur: 'Make vertical, blurred edges', bars: 'Make vertical, black bars' })[p.mode] ?? 'Make vertical',
    build(ctx, p) {
      if (Math.abs(ctx.width / ctx.height - 9 / 16) < 0.01) fail('This is already vertical (9:16).');
      frameTo(ctx, ...(Math.min(ctx.width, ctx.height) >= 720 ? [1080, 1920] : [720, 1280]), p);
    },
  },

  // The right shape and size for a place to post it.
  export: {
    kinds: ['photo', 'video'], params: ['for', 'mode', 'focus'],
    label: (p) => `For ${EXPORTS[p.for].name}`,
    build(ctx, p) {
      const { width, height, only, format, targetMB } = EXPORTS[choice(p.for, 'for', Object.keys(EXPORTS)) ?? fail(`Tell me where it is for: ${Object.keys(EXPORTS).join(', ')}.`)];
      if (only && only !== ctx.kind) fail('A thumbnail is a picture. Save a frame of the video first, then export that.');
      frameTo(ctx, width, height, p);
      if (format) Object.assign(ctx.out, { format, targetMB, level: undefined });
    },
  },

  resize: {
    kinds: ['photo', 'video'], params: ['width', 'height', 'percent', 'mode'],
    label: (p) => (p.percent ? `Resize to ${p.percent}%` : `Resize to ${p.width ?? 'auto'} x ${p.height ?? 'auto'}`),
    build(ctx, p) {
      const mode = choice(p.mode, 'mode', ['fit', 'fill', 'stretch'], 'fit');
      const { width, height } = ctx;
      if (p.percent !== undefined) { const k = number(p.percent, 'percent', 1, 1000) / 100; return scaleTo(ctx, width * k, height * k); }
      const w = p.width === undefined ? undefined : number(p.width, 'width', 2, 16000);
      const h = p.height === undefined ? undefined : number(p.height, 'height', 2, 16000);
      if (w === undefined && h === undefined) fail('Tell me the new width, height or percent.');
      if (w && h && mode === 'stretch') return scaleTo(ctx, w, h);
      if (w && h && mode === 'fill') { cropAspect(ctx, w / h, 'center'); return scaleTo(ctx, w, h); }
      const k = Math.min(w ? w / width : Infinity, h ? h / height : Infinity);
      scaleTo(ctx, width * k, height * k);
    },
  },

  rotate: {
    kinds: ['photo', 'video'], params: ['degrees'],
    label: (p) => (p.degrees === 180 || p.degrees === -180 ? 'Turn upside down' : p.degrees === 90 || p.degrees === -270 ? 'Rotate right' : 'Rotate left'),
    build(ctx, p) {
      const turn = ((number(p.degrees, 'degrees', -360, 360) % 360) + 360) % 360;
      if (![90, 180, 270].includes(turn)) fail('I can only turn by 90, 180 or 270 degrees.');
      ctx.v.push({ 90: 'transpose=1', 180: 'hflip,vflip', 270: 'transpose=2' }[turn]);
      if (turn !== 180) [ctx.width, ctx.height] = [ctx.height, ctx.width];
    },
  },

  adjust: {
    kinds: ['photo', 'video'], params: ['brightness', 'contrast', 'saturation', 'warmth'],
    label: (p) => Object.entries(p).filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)} ${v > 0 ? '+' : ''}${v}`).join(', '),
    // The page previews this with the same maths (see colorFilter in web/app.js). Change both together.
    build(ctx, p) {
      const [b, c, s, w] = OPS.adjust.params.map((k) => number(p[k], k, -100, 100, 0) / 100);
      if (!b && !c && !s && !w) fail('Tell me what to change: brightness, contrast, saturation or warmth.');
      const curve = `'clip((pow(val/maxval,${n(2 ** -b)})-0.5)*${n(2 ** c)}+0.5,0,1)*maxval'`;
      ctx.v.push(`format=${ctx.alpha ? 'gbrap' : 'gbrp'}`);
      if (b || c) ctx.v.push(`lutrgb=r=${curve}:g=${curve}:b=${curve}`);
      if (s || w) {
        const k = 1 + s, luma = [0.2126, 0.7152, 0.0722], gain = [1 + 0.2 * w, 1, 1 - 0.2 * w];
        const cells = [0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => `${'rgb'[row]}${'rgb'[col]}=${n((luma[col] * (1 - k) + (row === col ? k : 0)) * gain[col])}`));
        ctx.v.push(`colorchannelmixer=${cells.join(':')}`);
      }
    },
  },

  // Measures the file and corrects only what is off.
  fix: {
    kinds: ['photo', 'video'], params: [],
    label: (p) => `Fix: ${describe(p)}`,
    async resolve(ctx, p, { measure }) {
      const found = diagnose(...await measure());
      if (!Object.keys(found).length) fail(`I measured the ${ctx.kind === 'video' ? 'light, color and sound' : 'light and color'} and they already look balanced, so I changed nothing.`);
      return found;
    },
    build(ctx, { gain, ...look }) {
      if (Object.keys(look).length) OPS.adjust.build(ctx, look);
      if (gain && ctx.audio) ctx.a.push(`volume=${gain}dB`, 'alimiter=limit=0.89:level=false');
    },
  },

  sound: {
    kinds: ['video'], params: ['volume'],
    label: (p) => (p.volume === 0 ? 'Mute' : `Volume ${p.volume}%`),
    build(ctx, p) {
      if (!ctx.audio) fail('This video has no sound.');
      const volume = number(p.volume, 'volume', 0, 400);
      if (volume === 100) fail('A volume of 100 is unchanged.');
      if (volume === 0) { ctx.audio = false; ctx.a = []; }
      else ctx.a.push(`volume=${n(volume / 100)}`, ...(volume > 100 ? ['alimiter=limit=0.95:level=false'] : []));
    },
  },

  text: {
    kinds: ['photo', 'video'], params: ['text', 'position', 'x', 'y', 'size', 'color', 'background', 'start', 'end'],
    label: (p) => `Text "${p.text.length > 24 ? `${p.text.slice(0, 24)}…` : p.text}"`,
    build(ctx, p) {
      if (typeof p.text !== 'string') fail('Tell me what the text should say.');
      let from, to;
      if (p.start !== undefined || p.end !== undefined) {
        if (ctx.kind === 'photo') fail('Photos have no timeline, so text there has no start or end.');
        from = seconds(p.start ?? 0, 'start'); to = p.end === undefined ? ctx.duration + 1 : seconds(p.end, 'end');
        if (from < 0 || from >= ctx.duration || to <= from) fail(`Those times don't fit. The video is ${clock(ctx.duration)} long.`);
      }
      drawText(ctx, p.text, textStyle(p, 'bottom', SIZES.medium), from, to);
    },
  },

  captions: {
    kinds: ['video'], params: ['items', 'text', 'position', 'size', 'color', 'background'],
    label: (p) => `${p.items.length} caption${p.items.length === 1 ? '' : 's'}`,
    resolve(ctx, { text, ...p }) {
      const items = (text !== undefined ? parseCaptions(String(text)) : Array.isArray(p.items) ? p.items : fail('Give me the captions with their times.'))
        .map((c) => ({ start: seconds(c.start, 'caption start'), end: seconds(c.end, 'caption end'), text: String(c.text ?? '') }));
      if (!items.length) fail('There are no captions there.');
      for (const c of items) {
        if (c.end <= c.start || c.start < 0) fail(`The times for the caption "${c.text}" are the wrong way round.`);
        if (c.start >= ctx.duration) fail(`The caption "${c.text}" starts at ${clock(c.start)}, but the video is only ${clock(ctx.duration)} long.`);
      }
      return { ...p, items };
    },
    build(ctx, p) {
      const style = textStyle({ background: true, ...p }, 'bottom', 5);
      for (const c of p.items) drawText(ctx, c.text, style, c.start, c.end);
    },
  },

  compress: {
    kinds: ['photo', 'video'], params: ['level', 'targetMB'],
    label: (p) => (p.targetMB ? `Compress to under ${p.targetMB} MB` : `Compress (${p.level ?? 'medium'})`),
    build(ctx, p) {
      if (p.targetMB !== undefined && p.level !== undefined) fail('Choose a level or a target size, not both.');
      ctx.out.targetMB = p.targetMB === undefined ? undefined : number(p.targetMB, 'targetMB', 0.01, 100000);
      ctx.out.level = p.targetMB === undefined ? choice(p.level, 'level', ['light', 'medium', 'strong'], 'medium') : undefined;
    },
  },

  convert: {
    kinds: ['photo'], params: ['format'],
    label: (p) => `Convert to ${String(p.format).toUpperCase()}`,
    build(ctx, p) {
      const format = p.format === 'jpeg' ? 'jpg' : p.format;
      if (!['jpg', 'png', 'webp'].includes(format)) fail('I can convert photos to jpg, png or webp.');
      if (format === 'webp' && !ctx.tool.webp) fail("The ffmpeg on this computer can't write WebP. Use jpg or png.");
      ctx.out.format = format;
    },
  },
};

export function checkOp(kind, op) {
  if (!op || typeof op !== 'object' || !Object.hasOwn(OPS, op.op)) fail(`I don't have an edit called "${op?.op}". I can do: ${Object.keys(OPS).join(', ')}.`);
  const def = OPS[op.op];
  if (!def.kinds.includes(kind)) fail(op.op === 'convert' ? 'Videos are always saved as MP4, so there is no other format to convert to.' : `"${op.op}" only works on videos, and this is a photo.`);
  const unknown = Object.keys(op).filter((k) => k !== 'op' && !def.params.includes(k));
  if (unknown.length) fail(`"${op.op}" has no setting called ${unknown.join(', ')}. It has: ${def.params.join(', ')}.`);
  return def;
}
