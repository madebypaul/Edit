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
uniform sampler2D t, soft; uniform vec2 px, res, off; uniform vec4 box, part; uniform float unit, ground;
uniform float exposure, contrast, highlights, shadows, warmth, tint, color, vibrance, clarity, sharp, fade, grain, edges;
uniform vec3 lo, hi;
const vec3 L = vec3(.299,.587,.114);
float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float at(vec2 d){ vec4 s = texture(t, uv+d*px); return dot(s.a > .5 ? s.rgb : texture(t, uv).rgb, L); }
vec3 open(vec3 c){ return mix(c/12.92, pow((max(c,0.)+.055)/1.055, vec3(2.4)), step(.04045,c)); }
vec3 shut(vec3 c){ return mix(c*12.92, 1.055*pow(max(c,0.), vec3(1./2.4))-.055, step(.0031308,c)); }
vec3 lab(vec3 c){
  vec3 m = pow(max(mat3(.4122214708,.2119034982,.0883024619,.5363325363,.6806995451,.2817188376,.0514459929,.1073969566,.6299787005)*c, 0.), vec3(1./3.));
  return mat3(.2104542553,1.9779984951,.0259040371,.793617785,-2.428592205,.7827717662,-.0040720468,.4505937099,-.808675766)*m;
}
vec3 rgb(vec3 c){
  vec3 m = mat3(1.,1.,1.,.3963377774,-.1055613458,-.0894841775,.2158037573,-.0638541728,-1.291485548)*c;
  return mat3(4.0767416621,-1.2684380046,-.0041960863,-3.3077115913,2.6097574011,-.7034186147,.2309699292,-.3413193965,1.707614701)*(m*m*m);
}
void main(){
  vec4 s = texture(t, uv); vec3 c = s.rgb;
  if (s.a == 0.) { o = s; return; }
  float l = dot(c,L), base = l, fine = 0.;
  // The photo's large light and dark areas, without its detail. Light changes go here, so detail survives.
  if (ground > 0.) { vec2 k = texture(soft, part.xy+uv*part.zw).rg; base = clamp(k.r*l+k.g, 0., 1.); }
  if (sharp != 0.) {
    float r = max(1., unit/1500.), e = l-(at(vec2(r,0.))+at(vec2(-r,0.))+at(vec2(0.,r))+at(vec2(0.,-r)))*.25;
    fine += (sharp > 0. ? e*smoothstep(.002,.014,abs(e))*sharp*2.6 : e*sharp)*min(1., unit/1100.);
  }
  if (clarity != 0.) fine += (l-base)*clarity*(clarity > 0. ? 1.1 : .75)*smoothstep(0.,.2,l)*(1.-smoothstep(.8,1.,l));
  float b = base, u = 1.-base;
  b += shadows > 0. ? shadows*2.1*base*u*u*u : shadows*.85*base*u*u;
  b += highlights > 0. ? highlights*.85*u*base*base : highlights*.2*smoothstep(.35,1.,base);
  float m = max(0., l+b-base+fine);
  c = l > .004 ? mix(c+(m-l), c*(m/l), .65*smoothstep(.0,.12,l)) : c+(m-l);
  if (exposure != 0.) {
    vec3 e = open(clamp(c,0.,1.))*exp2(exposure*1.9);
    if (exposure > 0.) {
      float top = max(e.r,max(e.g,e.b)), from = mix(1., .55, min(1., exposure*2.)), to = top <= from ? top : from+(1.-from)*(1.-exp(-(top-from)/(1.-from+.0001)));
      vec3 each = mix(e, from+(1.-from)*(1.-exp(-(e-from)/(1.-from+.0001))), step(from, e));
      e = mix(e*(to/max(top,.0001)), each, .45);
    }
    c = shut(e);
  }
  if (contrast > 0.) { vec3 x = clamp(c,0.,1.); float p = 1.+contrast*.95; c = mix(.5*pow(2.*x,vec3(p)), 1.-.5*pow(2.-2.*x,vec3(p)), step(.5,x)); }
  else c = (c-.5)*(1.+contrast*.75)+.5;
  if (warmth != 0. || tint != 0.) {
    float was = dot(c,L); vec3 w = max(c,0.)*exp2(vec3(.34*warmth+.1*tint, .03*warmth-.16*tint, -.5*warmth+.12*tint));
    c = w*clamp(was/max(dot(w,L),.001), .7, 1.4);
  }
  if (color != 0. || vibrance != 0.) {
    vec3 k = lab(open(clamp(c,0.,1.))); float chroma = length(k.yz), hue = atan(k.z,k.y);
    float skin = smoothstep(.45,.0,abs(hue-.95))*smoothstep(.02,.05,chroma);
    k.yz *= max(0., (1.+color)*(1.+vibrance*(vibrance > 0. ? (1.-smoothstep(.02,.24,chroma))*(1.-.6*skin) : 1.)));
    c = shut(rgb(k));
  }
  c = clamp(c,0.,1.); u = dot(c,L);
  c += lo*(1.-u)*(1.-u)+hi*u*u;
  c = c*(1.-fade*.32)+fade*.17;
  vec2 q = uv*res;
  if (grain != 0.) { vec2 g = (q-off)/max(1.,unit/1100.); c += (noise(g)+noise(g*1.9+7.)-1.)*grain*.34*(.35+2.6*u*(1.-u)); }
  if (edges != 0.) {
    vec2 e = (q-box.xy-box.zw*.5)/(box.zw*.5);
    float v = smoothstep(.45,1.45,length(e));
    c = edges > 0. ? c*(1.-v*edges) : c+(1.-c)*v*-edges;
  }
  c += (hash(q)-hash(q+3.7))*.5/255.;
  o = vec4(clamp(c,0.,1.), s.a);
}`;

// Splits brightness into large areas and detail on a small copy: base = a * light + b at every spot.
const split = (cv, unit) => {
  const k = Math.min(1, 256 / Math.max(cv.width, cv.height)), w = Math.max(2, Math.round(cv.width * k)), h = Math.max(2, Math.round(cv.height * k)), n = w * h;
  const small = document.createElement('canvas'); small.width = w; small.height = h;
  const g = small.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data, r = Math.max(1, Math.round(unit * w / cv.width / 30)), one = new Float32Array(n), two = new Float32Array(n), much = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = (.299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]) / 255; much[i] = d[i * 4 + 3] > 127 ? 1 : .0001; one[i] = l * much[i]; two[i] = l * l * much[i]; }
  const mean = src => {
    const mid = new Float32Array(n), out = new Float32Array(n);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += src[y * w + x + r]; if (x - r - 1 >= 0) s -= src[y * w + x - r - 1]; if (x >= 0) mid[y * w + x] = s; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += mid[(y + r) * w + x]; if (y - r - 1 >= 0) s -= mid[(y - r - 1) * w + x]; if (y >= 0) out[y * w + x] = s; } }
    return out;
  };
  const N = mean(much), M = mean(one), Q = mean(two), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const m = M[i] / N[i], v = Math.max(0, Q[i] / N[i] - m * m), a = v / (v + .02); A[i] = a * much[i]; B[i] = m * (1 - a) * much[i]; }
  const a = mean(A), b = mean(B), out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { out[i * 4] = a[i] / N[i]; out[i * 4 + 1] = b[i] / N[i]; }
  return { w, h, out };
};

let gl, prog, loc, tex, base, lost = false;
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
  base = gl.createTexture();
  for (const one of [base, tex]) {
    gl.bindTexture(gl.TEXTURE_2D, one);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  gl.uniform1i(loc.t, 0); gl.uniform1i(loc.soft, 1);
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
  const ground = tone.shadows || tone.highlights || tone.clarity;
  if (ground) {
    const { w, h, out } = split(cv, unit);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, base);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, out);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  }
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
    gl.uniform1f(loc.ground, ground ? 1 : 0); gl.uniform4f(loc.part, X / cv.width, Y / cv.height, w / cv.width, h / cv.height);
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

// Looks at how dark, light and tinted a small copy is, and picks gentle sliders to balance it.
export const autoTone = cv => {
  const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, l = [], cast = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    l.push((.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]) / 255);
    const top = Math.max(d[i], d[i + 1], d[i + 2]);
    if (top > 20 && top < 245) for (let c = 0; c < 3; c++) cast[c] += (d[i + c] / 255) ** 6;
  }
  if (!l.length) return {};
  l.sort((a, b) => a - b);
  const q = t => l[Math.floor((l.length - 1) * t)], lim = (v, a, b) => Math.round(Math.min(b, Math.max(a, v)));
  const mid = q(.5), dark = q(.02), low = q(.15), high = q(.98), spread = high - dark;
  const wide = Math.max(0, high - .8) * 5, misty = dark > .3 && mid > .55;
  // A dark photo with bright parts needs its shadows opened. A photo that is dark all over needs more light.
  const lift = Math.max(0, .46 - mid), down = Math.max(0, mid - .62);
  const gain = cast.map(v => v ** (1 / 6)), even = (gain[0] + gain[1] + gain[2]) / 3 || 1, red = gain[0] / even - 1, green = gain[1] / even - 1, blue = gain[2] / even - 1;
  const strong = Math.max(Math.abs(red), Math.abs(green), Math.abs(blue)) > .2;
  return {
    exposure: lim(misty ? 0 : lift * 118 * (1 - Math.min(1, wide) * .75) + Math.max(0, .9 - high) * 45 * (mid < .5 ? 1 : 0) - down * 30, -12, 50),
    contrast: lim((.84 - spread) * (misty ? 18 : 45), 0, misty ? 8 : 22),
    shadows: lim(Math.max(0, .2 - low) * 110 + lift * 60 * Math.min(1, wide), 0, 48),
    highlights: lim(misty ? 0 : -(Math.max(0, q(.9) - .8) * 130), -30, 0),
    warmth: strong ? 0 : lim((blue - red) * 45, -12, 12), tint: strong ? 0 : lim(green * 45, -8, 8),
    vibrance: 16, clarity: misty ? 4 : 10,
  };
};
