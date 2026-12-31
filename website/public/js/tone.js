// Light and color, worked out on the graphics chip so sliders stay smooth.
export const TONES = {
  exposure: 'Brightness', contrast: 'Contrast', highlights: 'Highlights', shadows: 'Shadows',
  warmth: 'Warmth', tint: 'Tint', color: 'Color', vibrance: 'Vibrance',
  clarity: 'Clarity', sharp: 'Sharpness', fade: 'Fade', grain: 'Grain', edges: 'Edges',
};
export const flat = () => Object.fromEntries(Object.keys(TONES).map(k => [k, 0]));

// Each look is a set of slider values plus a color for the dark parts (lo) and the bright parts (hi).
export const LOOKS = {
  Original: {},
  Auto: {},
  Vivid: { contrast: 14, color: 18, vibrance: 30, clarity: 12, sharp: 10 },
  Golden: { exposure: 5, warmth: 34, contrast: 8, color: 8, highlights: -10, hi: [12, 6, -8] },
  Warm: { exposure: 3, warmth: 26, contrast: 5, color: 8 },
  Cool: { warmth: -26, contrast: 8, tint: 3 },
  Film: { contrast: 12, fade: 28, color: -10, grain: 24, lo: [-4, 4, 10], hi: [10, 5, -8] },
  Teal: { contrast: 14, color: 6, lo: [-16, 4, 14], hi: [16, 4, -14] },
  Soft: { exposure: 8, contrast: -20, shadows: 22, color: -8, warmth: 6, clarity: -18 },
  Matte: { contrast: -8, fade: 46, color: -18, shadows: 10 },
  Drama: { contrast: 22, clarity: 32, color: -18, highlights: -14, shadows: 10, edges: 42 },
  Night: { exposure: -14, contrast: 18, warmth: -20, color: -8, edges: 34, lo: [-6, 0, 14] },
  Retro: { warmth: 20, fade: 34, color: -14, grain: 18, edges: 22, lo: [10, -2, 12], hi: [8, 8, -14] },
  Mono: { color: -100, contrast: 12, clarity: 8 },
  Noir: { color: -100, contrast: 42, clarity: 26, edges: 46, grain: 20 },
  Sepia: { color: -100, contrast: 2, fade: 14, edges: 18, lo: [12, 2, -12], hi: [16, 6, -20] },
};

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; uv.y = 1.-uv.y; gl_Position = vec4(p,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D t; uniform vec2 px, res, off; uniform vec4 box; uniform float unit;
uniform float exposure, contrast, highlights, shadows, warmth, tint, color, vibrance, clarity, sharp, fade, grain, edges;
uniform vec3 lo, hi;
const vec3 L = vec3(.299,.587,.114);
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec3 at(vec2 d){ vec4 s = texture(t, uv+d*px); return s.a > .5 ? s.rgb : texture(t, uv).rgb; }
void main(){
  vec4 s = texture(t, uv); vec3 c = s.rgb;
  if (s.a == 0.) { o = s; return; }
  if (sharp != 0.) {
    float r = max(1., unit/1500.);
    vec3 n = (at(vec2(r,0.))+at(vec2(-r,0.))+at(vec2(0.,r))+at(vec2(0.,-r)))*.25;
    c += (c-n)*(sharp > 0. ? sharp*2.4 : sharp*.9);
  }
  if (clarity != 0.) {
    float r = unit/90.; vec3 n = vec3(0.);
    for (int i = 0; i < 16; i++) { float a = float(i)*2.39996, d = r*sqrt((float(i)+.5)/16.); n += at(vec2(cos(a),sin(a))*d); }
    float l = dot(c,L), m = dot(n/16.,L), mid = 1.-pow(abs(2.*l-1.),2.);
    c += (l-m)*clarity*(clarity > 0. ? 1.1 : .7)*mid;
  }
  c *= exp2(exposure*1.4);
  c = (c-.5)*(1.+contrast*(contrast > 0. ? 1. : .8))+.5;
  float l = dot(c,L), u = clamp(l,0.,1.);
  c += 3.*u*(1.-u)*(shadows*(1.-u)+highlights*u)*.55;
  c += vec3(warmth*.16, warmth*.03, -warmth*.16) + vec3(tint*.08, -tint*.1, tint*.08);
  l = dot(c,L);
  float sat = max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  c = l+(c-l)*max(0., (1.+color)*(1.+vibrance*(1.-clamp(sat*1.6,0.,1.))));
  u = clamp(l,0.,1.);
  c += lo*(1.-u)*(1.-u)+hi*u*u;
  c = c*(1.-fade*.32)+fade*.17;
  vec2 q = uv*res;
  if (grain != 0.) c += (hash(floor((q-off)/max(1.,unit/1600.)))-.5)*grain*.32*(1.-.5*u);
  if (edges != 0.) {
    vec2 e = (q-box.xy-box.zw*.5)/(box.zw*.5);
    float v = smoothstep(.45,1.45,length(e));
    c = edges > 0. ? c*(1.-v*edges) : c+(1.-c)*v*-edges;
  }
  o = vec4(clamp(c,0.,1.), s.a);
}`;

let gl, prog, loc, tex, lost = false;
const setup = () => {
  const cv = document.createElement('canvas');
  gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false });
  if (!gl) return;
  cv.addEventListener('webglcontextlost', () => { lost = true; });
  prog = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  loc = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(prog, k) });
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  lost = false;
};

// tone: slider values. box: the crop on this canvas. unit: long side of the photo at this scale. off: where the photo starts.
export const applyTone = (cv, tone, { box, unit, off }) => {
  const lo = tone.lo || [0, 0, 0], hi = tone.hi || [0, 0, 0];
  if (!Object.keys(TONES).some(k => tone[k]) && !lo.some(Boolean) && !hi.some(Boolean)) return;
  if (!gl || lost) setup();
  if (!gl) throw new Error('This browser has no WebGL 2, so light and color can\'t be changed.');
  const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096), pad = Math.ceil(unit / 90) + 2, step = max - 2 * pad;
  const out = cv.width <= max && cv.height <= max ? null : document.createElement('canvas');
  if (out) { out.width = cv.width; out.height = cv.height; }
  const to = (out || cv).getContext('2d'), tile = out ? document.createElement('canvas') : cv;
  for (let y = 0; y < cv.height; y += out ? step : cv.height) for (let x = 0; x < cv.width; x += out ? step : cv.width) {
    const X = out ? Math.max(0, x - pad) : 0, Y = out ? Math.max(0, y - pad) : 0;
    const w = Math.min(cv.width - X, out ? max : cv.width), h = Math.min(cv.height - Y, out ? max : cv.height);
    if (out) { tile.width = w; tile.height = h; tile.getContext('2d').drawImage(cv, -X, -Y); }
    if (gl.canvas.width !== w || gl.canvas.height !== h) { gl.canvas.width = w; gl.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile);
    gl.uniform2f(loc.px, 1 / w, 1 / h); gl.uniform2f(loc.res, w, h); gl.uniform2f(loc.off, off[0] - X, off[1] - Y);
    gl.uniform4f(loc.box, box[0] - X, box[1] - Y, box[2], box[3]); gl.uniform1f(loc.unit, unit);
    for (const k in TONES) gl.uniform1f(loc[k], (tone[k] || 0) / 100);
    gl.uniform3f(loc.lo, ...lo.map(v => v / 100)); gl.uniform3f(loc.hi, ...hi.map(v => v / 100));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    to.save(); to.setTransform(1, 0, 0, 1, 0, 0); to.globalCompositeOperation = 'copy';
    if (out) { to.globalCompositeOperation = 'source-over'; const sx = x - X, sy = y - Y, sw = Math.min(step, cv.width - x), sh = Math.min(step, cv.height - y); to.drawImage(gl.canvas, sx, sy, sw, sh, x, y, sw, sh); }
    else to.drawImage(gl.canvas, 0, 0);
    to.restore();
  }
  if (out) { const g = cv.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(out, 0, 0); g.restore(); }
};

// Looks at how dark, light and tinted a small copy is, and picks sliders to balance it.
export const autoTone = cv => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, l = [];
  let red = 0, blue = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; l.push(.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]); red += d[i]; blue += d[i + 2]; n++; }
  if (!n) return {};
  l.sort((a, b) => a - b);
  const q = t => l[Math.floor((l.length - 1) * t)] / 255, lim = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)));
  const mid = q(.5), spread = q(.98) - q(.02);
  return {
    exposure: lim(Math.log2(.47 / Math.max(.08, mid)) * 45, -25, 38), contrast: lim((.88 - spread) * 60, -6, 30),
    shadows: lim((.12 - q(.1)) * 160, 0, 24), highlights: lim((.86 - q(.95)) * 80, -24, 0),
    warmth: lim((blue - red) / n * .28, -14, 14), vibrance: 14, clarity: 6,
  };
};
