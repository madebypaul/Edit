// Turns plain words into edits. No AI and no server: it matches words it knows.
const LOOK_WORDS = { vivid: 'Vivid|pop|punchy|colou?rful|vibrant', Golden: 'golden|sunset|golden hour', Film: 'film|analog|cinematic grain', Teal: 'teal|cinematic|movie', Soft: 'soft|dreamy|gentle', Matte: 'matte|faded|washed', Drama: 'drama|dramatic|moody|intense', Night: 'night|midnight', Retro: 'retro|vintage|old school|90s|80s|70s', Noir: 'noir', Mono: 'mono|black ?(?:and|&) ?white|b ?& ?w|bw|greyscale|grayscale', Sepia: 'sepia|old photo|antique', Auto: 'auto|enhance|make it (?:look )?(?:good|better|nice)|fix (?:the )?(?:light|lighting|colou?rs?)|improve' };
const SLIDES = [
  ['exposure', 1, 'bright(?:er|en)?|lighter|lighten|more light|too dark'], ['exposure', -1, 'dark(?:er|en)?|dimmer|less light|too bright'],
  ['contrast', 1, '(?:more |add |higher )?contrast'], ['contrast', -1, '(?:less|lower|reduce|no) contrast|flatter'],
  ['warmth', 1, 'warm(?:er|th)?|more warm|too cold'], ['warmth', -1, 'cool(?:er)?|cold(?:er)?|bluer|too warm|too yellow'],
  ['color', 1, '(?:more|add) (?:colou?r|saturation)|saturate'], ['color', -1, '(?:less|reduce) (?:colou?r|saturation)|desaturate|muted'],
  ['sharp', 1, 'sharp(?:er|en)?|crisp(?:er)?|less blurry'], ['clarity', 1, 'clarity|more detail|texture'], ['clarity', -1, 'smooth(?:er)?|soften skin'],
  ['shadows', 1, '(?:lift|raise|lighter|brighter|open) (?:the )?shadows'], ['shadows', -1, '(?:darker|deeper) shadows'], ['highlights', -1, '(?:lower|reduce|less|recover) (?:the )?highlights|blown out'],
  ['fade', 1, 'fade'], ['grain', 1, 'grain(?:y)?|noise'], ['edges', 1, 'vignette|dark(?:er)? edges'],
];
const NAMES = { red: '#e5342b', orange: '#ff7a1a', yellow: '#ffd23f', green: '#2fa84f', blue: '#2f6bff', navy: '#14213d', purple: '#7b3ff2', pink: '#ff6fae', white: '#ffffff', black: '#111111', grey: '#8c8c90', gray: '#8c8c90', beige: '#eadfce', cream: '#f7f0e0', brown: '#7a4a2b', teal: '#128c8c', gold: '#d4a72c', mint: '#b8f0d2', lavender: '#cfc3ff', 'light blue': '#bfe0ff', 'sky blue': '#8fd0ff' };
const hue = t => { const hex = t.match(/#[0-9a-f]{6}\b/i); if (hex) return hex[0].toLowerCase(); const n = Object.keys(NAMES).sort((a, b) => b.length - a.length).find(n => new RegExp(`\\b${n}\\b`).test(t)); return n && NAMES[n]; };
const amount = t => /\b(a (?:tiny )?bit|slightly|a little|little|subtle|touch|tad)\b/.test(t) ? 12 : /\b(a lot|way|much|very|super|really|extra|max|strong(?:ly)?)\b/.test(t) ? 45 : 24;

export const understand = input => {
  const out = [], kept = []; let raw = ' ' + input.trim() + ' ';
  const add = (act, label, value) => out.push({ act, label, value });
  // Words to write on the photo come out first, so they aren't read as commands.
  raw = raw.replace(/["“”]([^"“”]+)["“”]/g, (m, w) => { kept.push(w); return ` §${kept.length - 1} `; });
  raw = raw.replace(/\b(write|type|caption|say|put|add)\s+(?:the\s+|a\s+)?(words?|text|title|caption)?\s*(?:saying|that says|:)?\s*([A-Z0-9][^,.§]*?)(?=\s+(?:on|at|in|to|across|over)\b|\s+and\s|,|\.\s|\s*$)/g, (m, v, named, w) => {
    if (!named && /^(put|add)$/i.test(v) && !/[A-Z]{2}|\d/.test(w)) return m; kept.push(w.trim()); return ` write §${kept.length - 1} `;
  });
  let t = raw.toLowerCase().replace(/\btoo (dark|bright|cold|warm|yellow|blue)\b/g, (m, w) => ({ dark: 'brighter', bright: 'darker', cold: 'warmer', warm: 'cooler', yellow: 'cooler', blue: 'warmer' })[w]);
  const eat = (re, f) => { const m = t.match(re); if (m) { t = t.replace(m[0], ' '); f(m); return true; } return false; };
  const W = s => new RegExp(`\\b(?:${s})\\b`);

  const early = !/(?:white|w|bw|mono|scale) (?:background|bg)|(?:background|bg) (?:black|b|bw|gr)/.test(t) && t.match(W('mono|black ?(?:and|&) ?white|b ?& ?w|bw|greyscale|grayscale')); if (early && !/background|bg|border|text/.test(t.slice(early.index + early[0].length, early.index + early[0].length + 12))) { t = t.replace(early[0], ' '); add('look', 'Mono look', 'Mono'); }
  const where = /\b(?:at|on|in|to) (?:the )?(top|bottom|middle|cent(?:er|re))(?: (left|right))?/;
  let spot = t.match(where); if (kept.length && spot) t = t.replace(spot[0], ' ');
  const words = [...t.matchAll(/§(\d+)/g)].map(m => kept[+m[1]]);
  if (words.length) {
    let rest = t, color = null; const c = rest.match(/§\d+\s*(?:in|with)?\s*(?:a )?((?:light |sky )?[a-z]+)(?: (?:text|letters|font))?/); if (c && NAMES[c[1]]) { color = NAMES[c[1]]; t = t.replace(new RegExp('\\b(in )?' + c[1] + '\\b'), ' '); }
    const big = eat(/\b(big|huge|large|giant)\b/, () => {}), small = eat(/\b(small|tiny)\b/, () => {});
    for (const w of words) add('text', `Write “${w}”`, { text: w, at: spot ? spot[1] : 'bottom', side: spot && spot[2], color, big: big ? 1.6 : small ? .6 : 1 });
    t = t.replace(/§\d+/g, ' ').replace(/\b(write|type|caption|say|put|add|text|words?|title)\b/g, ' ');
  }

  eat(W('start over|reset(?: (?:it|everything|all))?|undo everything'), () => add('reset', 'Start over'));
  eat(W('undo|go back'), () => add('undo', 'Undo')); eat(W('redo'), () => add('redo', 'Redo'));
  eat(W('save|download|export'), () => add('save', 'Save'));

  eat(/\b(?:make |turn )?(?:the |my |a )?(?:black ?(?:and|&) ?white|b ?& ?w|bw|mono|gr[ae]y ?scale) (?:background|bg)|\b(?:background|bg) (?:black ?(?:and|&) ?white|b ?& ?w|bw|gr[ae]y ?scale)|\bcolou?r (?:pop|splash)|\bselective colou?r/, () => add('back', 'Black and white background', { back: 'mono' }));
  eat(/\b(?:darken|dim|darker) (?:the |my )?(?:background|bg)|\b(?:background|bg) darker|\bdark (?:background|bg)/, () => add('back', 'Darken the background', { back: 'dark' }));
  eat(/\b(?:replace|swap|change|new) (?:the |my )?(?:background|bg)(?! (?:to )?(?:[a-z]+|#[0-9a-f]{6}))|\b(?:put |use )?(?:a |another |my )?(?:photo|picture|image) (?:as|for|in|behind) (?:the |my )?(?:background|bg)/, () => add('backpic', 'Pick a new background'));
  if (!/\badd (?:a )?sticker/.test(t)) eat(/\b(?:make |turn )?(?:it |this |me )?(?:into )?(?:a )?sticker\b(?: outline)?/, () => add('back', 'Turn it into a sticker', { back: 'clear', ring: 30 }));
  eat(/\bblur(?:ry|red)? (?:the |my )?(?:background|bg)|(?:background|bg) blur|portrait mode|bokeh/, () => add('back', 'Blur the background', { back: 'blur' }));
  eat(/\b(?:remove|delete|erase|cut out|clear|no|transparent|drop)\b[^,]*\b(?:background|bg|backdrop)\b|\bcut ?out\b/, () => add('back', 'Remove the background', { back: 'clear' }));
  eat(/\b(?:make |change |turn |set |with |a |on )*(?:the |my )?(?:((?:light |sky )?[a-z]+|#[0-9a-f]{6}) (?:background|bg|backdrop)|(?:background|bg|backdrop) (?:to |into )?(?:be )?((?:light |sky )?[a-z]+|#[0-9a-f]{6}))\b/, m => {
    const c = hue(m[1] || m[2] || ''); if (c) add('back', `Make the background ${m[1] || m[2]}`, { back: 'color', color: c });
    else if (/remove|delete|erase|clear|no|transparent|cut|without|the|out|gone/.test(m[0])) add('back', 'Remove the background', { back: 'clear' });
  });

  const SHAPES = [['1:1', 'square|1:1|1x1|profile (?:pic|picture)', 'Square'], ['9:16', 'story|stories|reels?|tiktok|shorts?|phone wallpaper|vertical|9:16', 'Story shape'], ['16:9', 'widescreen|wide|youtube|thumbnail|landscape|banner|16:9', 'Wide'], ['4:5', 'portrait|instagram(?: post)?|insta|4:5', 'Portrait 4:5'], ['3:2', '3:2'], ['4:3', '4:3'], ['2:3', '2:3']];
  const framing = /\b(frame|border|fit|without cropping|don'?t crop|padding|blurred (?:sides|edges|border))\b/.test(t);
  for (const [r, words, name] of SHAPES) if (eat(W(words), () => add(framing ? 'fit' : 'crop', `${framing ? 'Fit in' : 'Crop'} ${name || r}`, r))) break;
  if (framing) {
    const haze = /blur(?:red|ry)? (?:sides|edges|border|frame)/.test(t), c = !haze && hue(t), wantsBorder = /border|frame|padding/.test(t); t = t.replace(/\b(frame|border|fit|padding|without cropping|don'?t crop|blurred (?:sides|edges|border))\b/g, ' ');
    if (haze) { t = t.replace(/\bblur(?:red|ry)?\b/, ' '); add('rim', 'Blur the border', 'blur'); } else if (c || wantsBorder) add('rim', `Add a ${c ? Object.keys(NAMES).find(n => NAMES[n] === c) || '' : 'white'} border`.replace('  ', ' '), c || '#ffffff');
    if (c) t = t.replace(W(Object.keys(NAMES).join('|')), ' ');
  }
  eat(/\b(?:rotate|turn)(?: it)?(?: 90)?(?: to the)? (left|counter ?clockwise)|\b(?:rotate|turn) (?:it )?(upside down)/, m => add('turn', m[2] ? 'Turn upside down' : 'Turn left', m[2] ? 2 : 3));
  eat(/\b(?:rotate|turn)(?: it| 90)?(?: to the)?(?: right| clockwise)?(?= |$)/, () => add('turn', 'Turn right', 1));
  eat(W('flip|mirror'), () => add('flip', 'Flip'));
  eat(/\b(?:straighten|tilt)(?: it)?(?: by)? ?(-?\d+(?:\.\d+)?)?/, m => add('tilt', m[1] ? `Straighten by ${m[1]}°` : 'Straighten', m[1] ? +m[1] : null));
  eat(/\b(?:erase|remove|delete|get rid of|heal|clean up)\b[^,]*/, () => add('tool', 'Pick up the eraser', 'erase'));
  eat(/\b(?:blur|hide|censor|pixelate|cover)\b[^,]*/, m => add('tool', 'Pick up the blur brush', /pixel|censor/.test(m[0]) ? 'pixels' : 'blur'));
  eat(/\b(?:light brush|dodge|burn|(?:brighten|lighten|darken) (?:just |only )?(?:a |one |this |some |that )?(?:part|area|spot|bit)s?)\b[^,]*/, () => add('tool', 'Pick up the light brush', 'light'));
  eat(W('draw|sketch|arrow|circle|highlight(?:er)?'), m => add('tool', 'Pick up the pen', 'draw'));
  eat(W('add (?:a )?(?:logo|picture|photo|image|sticker)|logo|sticker'), () => add('pic', 'Add a picture'));

  for (const part of t.split(/,|\band\b|\bthen\b|\bbut\b|;|\+/)) {
    let p = part; const n = part.match(/(-?\d{1,3})\s*%?/), size = n ? Math.min(100, Math.abs(+n[1])) : amount(part);
    for (const [name, sign, re] of [...SLIDES].sort((a, b) => a[1] - b[1])) {
      const m = p.match(W(re)); if (!m) continue; p = p.replace(m[0], ' ');
      const less = /\b(less|lower|reduce|not so|not as|remove)\b/.test(p) && !/less|lower|reduce/.test(m[0]) ? -1 : 1, v = sign * less * size;
      add('tone', `${{ exposure: v > 0 ? 'Brighter' : 'Darker', warmth: v > 0 ? 'Warmer' : 'Cooler', sharp: 'Sharper', color: v > 0 ? 'More color' : 'Less color', contrast: v > 0 ? 'More contrast' : 'Less contrast' }[name] || (v > 0 ? 'More ' : 'Less ') + name}`, { [name]: v });
    }
    for (const L in LOOK_WORDS) { const m = p.match(W(LOOK_WORDS[L].toLowerCase())); if (m) { p = p.replace(m[0], ' '); const name = L[0].toUpperCase() + L.slice(1); add('look', name === 'Auto' ? 'Balance the light' : `${name} look`, name); } }
  }
  return out;
};
export const IDEAS = ['moody and square', 'remove the background', 'turn it into a sticker', 'black and white background', 'brighter and a bit warmer', 'write "HELLO" at the top', 'blur the background', 'fit in a story', 'black and white with a white border', 'make the background sky blue'];
