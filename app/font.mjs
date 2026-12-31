// Reads just enough of a font file to know which characters it can draw and how
// wide they are, so text can be wrapped, and refused if it would come out as boxes.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { UserError } from './ffmpeg.mjs';

export const BUNDLED = fileURLToPath(new URL('./fonts/Inter-Bold.otf', import.meta.url));

// Tried in order when the bundled font lacks a character (Chinese, Arabic, and so on).
const SYSTEM = [
  '/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/Library/Fonts/Arial Unicode.ttf',
  '/System/Library/Fonts/Hiragino Sans GB.ttc', '/System/Library/Fonts/AppleSDGothicNeo.ttc',
  'C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/msyhbd.ttc', 'C:/Windows/Fonts/YuGothB.ttc',
  'C:/Windows/Fonts/malgunbd.ttf', 'C:/Windows/Fonts/Nirmala.ttf', 'C:/Windows/Fonts/seguisym.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
];

const loaded = new Map();
function load(file) {
  if (loaded.has(file)) return loaded.get(file);
  let font = null;
  try { font = parse(fs.readFileSync(file)); } catch { /* missing or unreadable: skip it */ }
  if (font) font.file = file;
  loaded.set(file, font);
  return font;
}

function parse(b) {
  const start = b.toString('latin1', 0, 4) === 'ttcf' ? b.readUInt32BE(12) : 0;
  const tables = {};
  for (let i = 0, n = b.readUInt16BE(start + 4); i < n; i++) {
    const r = start + 12 + i * 16;
    tables[b.toString('latin1', r, r + 4)] = b.readUInt32BE(r + 8);
  }
  const unitsPerEm = b.readUInt16BE(tables.head + 18);
  const metrics = b.readUInt16BE(tables.hhea + 34);
  const cmap = tables.cmap;
  let sub = null;
  for (let i = 0, n = b.readUInt16BE(cmap + 2); i < n; i++) {
    const at = cmap + b.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = b.readUInt16BE(at);
    if (format === 12 || (format === 4 && sub?.format !== 12)) sub = { at, format };
  }
  const glyph = (code) => {
    const { at, format } = sub;
    if (format === 12) {
      for (let i = 0, n = b.readUInt32BE(at + 12); i < n; i++) {
        const g = at + 16 + i * 12, from = b.readUInt32BE(g);
        if (code >= from && code <= b.readUInt32BE(g + 4)) return b.readUInt32BE(g + 8) + code - from;
      }
      return 0;
    }
    if (code > 0xffff) return 0;
    const segs = b.readUInt16BE(at + 6); // twice the segment count
    for (let i = 0; i < segs; i += 2) {
      if (code > b.readUInt16BE(at + 14 + i)) continue;
      const from = b.readUInt16BE(at + 16 + segs + i);
      if (code < from) return 0;
      const delta = b.readUInt16BE(at + 16 + segs * 2 + i);
      const rangeAt = at + 16 + segs * 3 + i, range = b.readUInt16BE(rangeAt);
      if (!range) return (code + delta) & 0xffff;
      const g = b.readUInt16BE(rangeAt + range + (code - from) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const widths = new Map();
  return {
    has: (ch) => glyph(ch.codePointAt(0)) !== 0,
    width(text) { // in ems
      let sum = 0;
      for (const ch of text) {
        if (!widths.has(ch)) widths.set(ch, b.readUInt16BE(tables.hmtx + Math.min(glyph(ch.codePointAt(0)), metrics - 1) * 4) / unitsPerEm);
        sum += widths.get(ch);
      }
      return sum;
    },
  };
}

export function fontFor(text) {
  const chars = [...new Set(text)].filter((c) => !/\s/.test(c));
  const missing = chars.filter((c) => !load(BUNDLED).has(c));
  if (!missing.length) return load(BUNDLED);
  // Windows has a font that would draw emoji as bare outlines, unlike the preview on the page.
  const emoji = text.match(/\p{Emoji_Presentation}|\p{Emoji}\ufe0f/gu);
  for (const file of emoji ? [] : SYSTEM) {
    const font = load(file);
    if (font && chars.every((c) => font.has(c))) return font;
  }
  throw new UserError(`These characters can't be drawn with the fonts available: ${[...new Set(emoji ?? missing)].join(' ')}. Emoji aren't supported. Please leave them out.`);
}

export function wrap(font, text, maxEms) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    // Break at spaces, or anywhere if a single word is too long for the line.
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (font.width(joined) <= maxEms) { line = joined; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (line && font.width(line + ch) > maxEms) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line);
  }
  while (lines.length && !lines.at(-1)) lines.pop();
  while (lines.length && !lines[0]) lines.shift();
  return lines;
}
