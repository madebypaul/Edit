// Makes sense of a drawing: tidies rough strokes, and writes the page out as a short outline.
const reading = (() => {
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const long = p => { var s = 0; for (var k = 1; k < p.length; k++) s += far(p[k - 1], p[k]); return s; };
  const around = p => { var x = 1e9, y = 1e9, X = -1e9, Y = -1e9; for (const q of p) { x = Math.min(x, q[0]); y = Math.min(y, q[1]); X = Math.max(X, q[0]); Y = Math.max(Y, q[1]); } return [x, y, X, Y]; };
  const near = (p, a, b) => { const w = b[0] - a[0], h = b[1] - a[1], n = w * w + h * h, k = n ? Math.max(0, Math.min(1, ((p[0] - a[0]) * w + (p[1] - a[1]) * h) / n)) : 0; return Math.hypot(p[0] - a[0] - k * w, p[1] - a[1] - k * h); };
  const gap = (p, b) => Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3]));
  const size = b => (b[2] - b[0]) * (b[3] - b[1]);
  const thin = (p, e) => {
    if (p.length < 3) return p;
    var most = 0, n = 0;
    for (var k = 1; k < p.length - 1; k++) { const d = near(p[k], p[0], p[p.length - 1]); if (d > most) { most = d; n = k; } }
    return most > e ? thin(p.slice(0, n + 1), e).slice(0, -1).concat(thin(p.slice(n), e)) : [p[0], p[p.length - 1]];
  };
  const even = (p, n) => {
    const step = long(p) / (n - 1), out = [p[0]];
    var left = step;
    for (var k = 1; k < p.length; k++) {
      var a = p[k - 1], d = far(a, p[k]);
      while (d >= left && d > 0 && out.length < n) {
        a = [a[0] + (p[k][0] - a[0]) * left / d, a[1] + (p[k][1] - a[1]) * left / d];
        out.push(a); d = far(a, p[k]); left = step;
      }
      left -= d;
    }
    while (out.length < n) out.push(p[p.length - 1]);
    return out;
  };

  // One finished stroke to a clean shape, or null when it is not clearly one.
  const tidy = p => {
    const b = around(p), w = b[2] - b[0], h = b[3] - b[1], all = long(p);
    if (Math.max(w, h) < 25) return null;
    const r = even(p, 64), a = r[0];
    if (far(a, r[63]) > all * .15) {
      var tip = a, m = 0;
      for (const q of r) if (far(a, q) > m) { m = far(a, q); tip = q; }
      const off = q => Math.abs((tip[0] - a[0]) * (q[1] - a[1]) - (tip[1] - a[1]) * (q[0] - a[0])) / m;
      if (r.some(q => far(q, tip) > m / 2 && off(q) > m * .15)) return null;
      const head = all - m > m * .15 && r.some(q => far(q, tip) <= m / 2 && off(q) > m * .05);
      if (!head && r.some(q => off(q) > m * .15)) return null;
      return {t: head ? 'arrow' : 'line', p: [a, tip]};
    }
    const turns = [];
    for (var k = 3; k < 61; k++) {
      const e = r[k][0] - r[k - 3][0], f = r[k][1] - r[k - 3][1], g = r[k + 3][0] - r[k][0], i = r[k + 3][1] - r[k][1];
      turns.push(Math.abs(Math.atan2(e * i - f * g, e * g + f * i)));
    }
    const total = turns.reduce((s, v) => s + v, 0);
    var sharp = 0, area = 0;
    for (var c = 0; c < 4; c++) { const at = turns.indexOf(Math.max(...turns)); for (var j = Math.max(0, at - 3); j <= at + 3 && j < turns.length; j++) { sharp += turns[j]; turns[j] = 0; } }
    for (var n = 0; n < 64; n++) { const u = r[n], v = r[(n + 1) % 64]; area += u[0] * v[1] - v[0] * u[1]; }
    const fill = Math.abs(area / 2) / (w * h), part = sharp / total, box = Math.hypot((fill - 1) / .2, (part - .95) / .2), oval = Math.hypot((fill - .785) / .2, (part - .55) / .2);
    return Math.min(box, oval) > 1.5 ? null : {t: box < oval ? 'box' : 'circle', p: [[b[0], b[1]], [b[2], b[3]]]};
  };

  // Do these strokes together trace a rectangle? Points must hug the edges, and every side must be there.
  const square = strokes => {
    const b = around(strokes.flat()), w = b[2] - b[0], h = b[3] - b[1], q = Math.min(w, h), m = Math.min(Math.max(10, q * .14), q * .25), dots = [];
    if (q < 20) return false;
    for (const s of strokes) for (var k = 1; k < s.length; k++) { const n = Math.ceil(far(s[k - 1], s[k]) / 6) || 1; for (var j = 0; j < n; j++) dots.push([0, 1].map(d => s[k - 1][d] + (s[k][d] - s[k - 1][d]) * j / n)); }
    const edges = p => [p[1] - b[1], b[2] - p[0], b[3] - p[1], p[0] - b[0]];
    if (dots.filter(p => Math.min(...edges(p)) < m).length < dots.length * .92) return false;
    return [0, 1, 2, 3].every(s => new Set(dots.filter(p => edges(p)[s] < m).map(p => Math.floor((p[s % 2] - b[s % 2]) / (s % 2 ? h : w) * 9.99))).size >= 7);
  };
  const kind = p => {
    const b = around(p), w = b[2] - b[0], h = b[3] - b[1], all = long(p), a = p[0], z = p[p.length - 1], c = far(a, z);
    if (Math.hypot(w, h) < 10) return 'dot';
    if (c > 30 && all / c < 1.15 && Math.max(...p.map(q => near(q, a, z))) < Math.max(5, c * .08)) return 'line';
    if (c < all * .15 || c < 20 && all > 100) {
      const r = even(p, 64);
      var area = 0;
      for (var n = 0; n < 64; n++) { const u = r[n], v = r[(n + 1) % 64]; area += u[0] * v[1] - v[0] * u[1]; }
      const fill = Math.abs(area / 2) / (w * h), out = r.map(q => Math.hypot((q[0] - (b[0] + b[2]) / 2) / (w / 2), (q[1] - (b[1] + b[3]) / 2) / (h / 2))), mid = out.reduce((s, v) => s + v, 0) / 64;
      if (Math.min(w, h) > 16 && fill > .66 && fill < .86 && Math.sqrt(out.reduce((s, v) => s + (v - mid) ** 2, 0) / 64) < .1) return 'circle';
      if (fill > .75 && square([p])) return 'box';
    }
    const q = thin(p, 3), turns = [];
    var last = 0;
    for (var k = 1; k < q.length; k++) { const s = Math.sign(q[k][1] - q[k - 1][1]); if (s && last && s != last) turns.push(q[k - 1][1]); last = s || last; }
    if (w > 2.5 * h && c > .8 * w && turns.length >= 5) {
      const g = turns.slice(1).map((v, i) => Math.abs(v - turns[i])), m = g.reduce((s, v) => s + v, 0) / g.length;
      if (Math.sqrt(g.reduce((s, v) => s + (v - m) ** 2, 0) / g.length) / m < .25) return 'scribble';
    }
    return 'pen';
  };

  const trace = i => {
    const a = i.p[0], b = i.p[1], out = [];
    if (!['line', 'arrow', 'box', 'circle'].includes(i.t)) return i.p;
    if (i.t == 'circle') { for (var k = 0; k <= 48; k++) out.push([(a[0] + b[0]) / 2 + (b[0] - a[0]) / 2 * Math.cos(k * Math.PI / 24), (a[1] + b[1]) / 2 + (b[1] - a[1]) / 2 * Math.sin(k * Math.PI / 24)]); return out; }
    const c = i.t == 'box' ? [a, [b[0], a[1]], b, [a[0], b[1]], a] : [a, b];
    for (var n = 1; n < c.length; n++) for (var s = 0; s <= 24; s++) out.push([0, 1].map(d => c[n - 1][d] + (c[n][d] - c[n - 1][d]) * s / 24));
    return out;
  };

  // What is left to see once rubbed-out and covered parts are gone, in page units of 1000 across.
  const seen = (items, scale, bounds) => {
    const out = [], covers = items.filter(i => i.t == 'cover').map(bounds), put = (i, k, p, more) => out.push(Object.assign({k, c: i.c, p, b: around(p), of: i}, more));
    const unit = p => p.map(q => [q[0] * scale, q[1] * scale]), ends = b => [[b[0], b[1]], [b[2], b[3]]];
    var pins = 0;
    items.forEach((i, n) => {
      if (i.t == 'eraser') return;
      const b = bounds(i), rub = items.slice(n + 1).filter(j => j.t == 'eraser');
      const under = p => covers.some(c => p[0] > c[0] && p[0] < c[2] && p[1] > c[1] && p[1] < c[3]);
      const gone = p => under(p) || rub.some(j => j.p.some((q, k) => near(p, q, j.p[k + 1] || q) < j.w * 2)), mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const touched = covers.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]);
      if (i.t == 'cover' || i.t == 'picture') put(i, i.t, unit(ends(b)));
      else if (i.t == 'pin') { pins++; if (!under(i.p[0])) put(i, 'pin', unit(i.p), {s: i.s, n: pins}); }
      else if (i.t == 'text') { if (!touched && !gone(mid)) put(i, 'text', unit(ends(b)), {s: i.s}); }
      else if (i.t == 'stamp') { if (!under(mid)) put(i, i.k, unit(ends(b)), {s: touched ? '' : i.s}); }
      else {
        const all = trace(i), lost = all.filter(gone).length / all.length, shape = all != i.p;
        if (shape && lost < .4) { put(i, i.t, unit(i.t == 'line' || i.t == 'arrow' ? i.p : ends(b)), {s: touched ? '' : i.s, part: lost > 0}); return; }
        var run = [];
        for (const p of all.concat([null])) {
          if (p && !gone(p)) { run.push(p); continue; }
          if (run.length) { const q = unit(run); put(i, i.t == 'marker' ? 'marker' : kind(q), q, {ink: i.t != 'marker'}); }
          run = [];
        }
      }
    });
    return out;
  };
  const join = list => {
    const o = list.slice(), both = (i, n, k, more) => { const g = o.slice(i, i + n); o.splice(i, n, Object.assign({}, g[0], {k, b: around(g.flatMap(x => x.p)), all: g.map(x => x.of)}, more)); };
    for (var i = 0; i < o.length; i++) for (var n = 4; n > 1; n--) {
      const g = o.slice(i, i + n);
      if (g.length == n && g.every(x => x.ink && x.c == g[0].c && ['line', 'pen'].includes(x.k)) && square(g.map(x => x.p))) { both(i, n, 'box'); break; }
    }
    const ends = x => [x.p[0], x.p[x.p.length - 1]], span = x => far(...ends(x)), mid = x => { const e = ends(x); return [(e[0][0] + e[1][0]) / 2, (e[0][1] + e[1][1]) / 2]; }, lean = x => { const e = ends(x); return Math.atan2(e[1][1] - e[0][1], e[1][0] - e[0][0]); };
    for (i = 0; i + 1 < o.length; i++) {
      const x = o[i], y = o[i + 1];
      if (x.k != 'line' || y.k != 'line' || x.c != y.c) continue;
      const d = Math.abs(lean(x) - lean(y)) % Math.PI;
      if (far(mid(x), mid(y)) < Math.min(span(x), span(y)) * .2 && Math.min(d, Math.PI - d) > .5) both(i, 2, 'cross');
    }
    for (i = 0; i + 1 < o.length; i++) {
      const x = o[i], v = o[i + 1];
      if (!x.ink || v.k != 'pen' || v.c != x.c || long(x.p) < 60 || long(x.p) > 1.3 * span(x)) continue;
      const q = thin(v.p, 4), e = ends(x);
      if (q.length == 3 && long(v.p) < span(x) * .8 && Math.min(far(q[1], e[0]), far(q[1], e[1])) < Math.max(12, span(x) * .12)) both(i, 2, 'arrow', {p: far(q[1], e[1]) < far(q[1], e[0]) ? e : [e[1], e[0]]});
    }
    for (const c of o.filter(x => x.k == 'cross')) {
      const f = o.find(x => x.k == 'box' && gap([c.b[0], c.b[1]], x.b) < 9 && gap([c.b[2], c.b[3]], x.b) < 9 && c.b[2] - c.b[0] > .7 * (x.b[2] - x.b[0]) && c.b[3] - c.b[1] > .7 * (x.b[3] - x.b[1]));
      if (f) { f.k = 'image'; o.splice(o.indexOf(c), 1); }
    }
    const small = x => { const w = x.b[2] - x.b[0], h = x.b[3] - x.b[1]; return x.ink && w < 220 && h < 90 && (x.k == 'pen' || x.k == 'dot' || ['circle', 'line', 'cross', 'box'].includes(x.k) && h < 60 && w < 60); };
    for (i = 0; i < o.length; i++) {
      if (!small(o[i])) continue;
      var b = o[i].b, c = 1;
      while (o[i + c] && small(o[i + c]) && o[i + c].c == o[i].c) {
        const e = o[i + c].b;
        if (e[0] - b[2] > Math.max(30, (b[3] - b[1]) * 1.3) || e[0] < b[0] - 10 || e[1] > b[3] + 8 || e[3] < b[1] - 8) break;
        b = around([[b[0], b[1]], [b[2], b[3]], [e[0], e[1]], [e[2], e[3]]]); c++;
      }
      if (c > 1 && o.slice(i, i + c).some(x => x.k == 'pen')) { const strokes = o.slice(i, i + c).map(x => x.p); both(i, c, 'hand', {strokes}); }
    }
    return o;
  };

  const colors = {red: [240, 68, 68], orange: [245, 140, 40], yellow: [250, 210, 40], green: [50, 170, 90], blue: [60, 130, 245], purple: [140, 80, 220], pink: [240, 110, 180], brown: [130, 80, 50], black: [20, 20, 20], gray: [130, 130, 130], white: [250, 250, 250]};
  const color = c => {
    const v = [1, 3, 5].map(k => parseInt((c || '#f04444').slice(k, k + 2), 16));
    const name = Object.keys(colors).sort((a, b) => Math.hypot(...colors[a].map((n, k) => n - v[k])) - Math.hypot(...colors[b].map((n, k) => n - v[k])))[0];
    return name == 'red' ? '' : name + ' ';
  };
  const names = {text: 'words', marker: 'highlighter', hand: 'handwriting', cover: 'covered area', phone: 'phone screen', menu: 'menu bar'};
  const holds = ['box', 'image', 'picture', 'phone', 'menu', 'circle', 'button', 'input', 'list'];

  const outline = (marks, rough, fine) => {
    const o = marks.slice(), r = Math.round, out = [], ids = new Map(), inside = (x, f) => { const w = Math.min(x.b[2], f.b[2]) - Math.max(x.b[0], f.b[0]), h = Math.min(x.b[3], f.b[3]) - Math.max(x.b[1], f.b[1]); return w > 0 && h >= 0 && w * Math.max(h, 1) >= .85 * Math.max(1, x.b[2] - x.b[0]) * Math.max(1, x.b[3] - x.b[1]); };
    const frames = o.filter(x => holds.includes(x.k)).sort((a, b) => size(a.b) - size(b.b)), loose = x => x.k == 'arrow' || x.k == 'pin';
    const up = new Map(o.map(x => [x, loose(x) ? null : frames.find(f => f != x && size(f.b) > size(x.b) * 1.05 && inside(x, f)) || null])), kids = f => o.filter(x => !loose(x) && up.get(x) == f);
    const words = x => { if (x.s) return ' ' + JSON.stringify(x.s); const t = o.find(y => y.k == 'text' && up.get(y) == x); return t ? ' ' + JSON.stringify(t.s) : ''; };
    const spot = p => r(p[0]) + ',' + r(p[1]), place = x => spot(x.b) + ' ' + r(x.b[2] - x.b[0]) + 'x' + r(x.b[3] - x.b[1]);
    frames.filter(x => x.k != 'picture').sort((a, b) => a.b[1] - b.b[1] || a.b[0] - b.b[0]).forEach((x, n) => ids.set(x, String.fromCharCode(65 + n % 26) + (n > 25 ? Math.floor(n / 26) : '')));
    const rows = a => {
      const all = [];
      for (const x of a.slice().sort((p, q) => p.b[1] - q.b[1])) {
        const row = all[all.length - 1];
        if (row && row.some(y => Math.min(x.b[3], y.b[3]) - Math.max(x.b[1], y.b[1]) > .5 * Math.min(x.b[3] - x.b[1], y.b[3] - y.b[1]))) row.push(x); else all.push([x]);
      }
      return all.map(q => q.sort((p, n) => p.b[0] - n.b[0]));
    };
    const put = (x, d) => {
      var line = '  '.repeat(d), inner = kids(x);
      const name = names[x.k] || x.k, hue = color(x.c);
      if (x.k == 'text') line += hue + 'words ' + JSON.stringify(x.s) + ' ' + place(x);
      else if (x.k == 'line') line += hue + 'line ' + spot(x.p[0]) + ' to ' + spot(x.p[x.p.length - 1]);
      else if (x.k == 'hand') {
        const z = 100 / Math.max(x.b[3] - x.b[1], 1);
        line += x.said ? hue + 'words ' + JSON.stringify(x.said) + ' (handwritten) ' + place(x) : hue + 'handwriting ' + place(x) + ', strokes: ' + x.strokes.map(p => thin(p, (x.b[3] - x.b[1]) * fine).map(q => r((q[0] - x.b[0]) * z) + ',' + r((q[1] - x.b[1]) * z)).join(' ')).join(' / ');
      } else if (x.k == 'pen' || x.k == 'marker') line += hue + name + ' ' + thin(x.p, rough).map(spot).join(' ');
      else {
        var label = x.s || '';
        if (!label && x.k != 'picture' && inner.length == 1 && inner[0].k == 'text') { label = inner[0].s; inner = []; }
        line += (x.k == 'picture' || x.k == 'cover' ? '' : hue) + name + (ids.has(x) ? ' ' + ids.get(x) : '') + (label ? ' ' + JSON.stringify(label) : '') + ' ' + place(x) + (x.part ? ' (partly rubbed out)' : '');
      }
      out.push(line);
      group(inner, d + 1);
    };
    const group = (a, d) => { for (const q of rows(a)) { if (q.length > 1) { out.push('  '.repeat(d) + 'row of ' + q.length + ':'); for (const x of q) put(x, d + 1); } else put(q[0], d); } };
    group(kids(null), 0);
    const target = (p, reach) => { const all = o.filter(x => ids.has(x) || x.k == 'text').sort((a, b) => size(a.b) - size(b.b)), t = all.find(x => gap(p, x.b) < 12) || all.filter(x => gap(p, x.b) < reach).sort((a, b) => gap(p, a.b) - gap(p, b.b))[0]; return t ? (ids.get(t) || 'the words') + words(t) + (t.k == 'text' ? ' ' + JSON.stringify(t.s) : '') : ''; };
    for (const x of o.filter(x => x.k == 'arrow')) {
      const e = [x.p[0], x.p[x.p.length - 1]], t = e.map(p => target(p, 40));
      out.push(color(x.c) + 'arrow ' + spot(e[0]) + ' to ' + spot(e[1]) + (x.s ? ' ' + JSON.stringify(x.s) : '') + (t[0] || t[1] ? ' (' + (t[0] ? 'from ' + t[0] : '') + (t[0] && t[1] ? ' ' : '') + (t[1] ? 'to ' + t[1] : '') + ')' : ''));
    }
    for (const x of o.filter(x => x.k == 'pin')) { const t = target(x.p[0], 1); out.push('pin ' + x.n + ' at ' + spot(x.p[0]) + (t ? ' on ' + t : '') + ': ' + (x.s ? JSON.stringify(x.s) : 'no note')); }
    return out.join('\n');
  };

  const write = (marks, tall, want, sent) => {
    const has = k => marks.some(x => x.k == k), head = [
      (want || (has('picture') ? 'Change what I marked.' : 'Build what I drew.')), '',
      'My drawing, written out. The page is 1000 wide and ' + Math.round(tall) + ' tall. Places are left,top then width x height. Indented things sit inside the line above. Letters are only names. Marks are red unless a color is given.',
      has('image') ? 'An image is a box with a cross through it.' : '', has('scribble') ? 'A scribble stands for a line of text.' : '',
      marks.some(x => x.k == 'hand' && !x.said) ? 'Handwriting is given as pen strokes in a frame 100 tall. Say what you read, and ask me if unsure.' : '',
      has('picture') && !sent ? 'The picture itself is not in this text, only where my marks fall on it. Ask me for it if you need it.' : '', has('cover') ? 'I covered some parts on purpose.' : ''
    ].filter((s, k) => s || k == 1).join('\n');
    for (const step of [[4, .04], [8, .04], [14, .05], [24, .07], [40, .1]]) { const t = head + '\n\n' + outline(marks, step[0], step[1]); if (t.length <= 7800) return t; }
    return '';
  };
  return {tidy, near, gap, around, thin, far, read: (items, scale, bounds) => join(seen(items, scale, bounds)), write};
})();
