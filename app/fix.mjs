// Works out what is wrong with a picture or its sound, from measurements only.
// `pixels` is raw RGB, `loudness` is in LUFS (or null). Returns gentle settings for "adjust", plus a sound gain in dB.
export function diagnose(pixels, loudness) {
  const lum = [], n = pixels.length / 3, pale = [];
  let sat = 0;
  for (let i = 0; i < pixels.length; i += 3) {
    const [r, g, b] = [pixels[i] / 255, pixels[i + 1] / 255, pixels[i + 2] / 255];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b, high = Math.max(r, g, b), low = Math.min(r, g, b);
    lum.push(l);
    const s = high ? (high - low) / high : 0;
    sat += s / n;
    if (l > 0.1 && high < 0.99 && s < 0.4) pale.push({ l, r, b });
  }
  lum.sort((a, b) => a - b);
  const at = (p) => Math.max(0.004, lum[Math.min(n - 1, Math.floor(p * n))]);
  const clamp = (v, low, high) => Math.round(Math.max(low, Math.min(high, v)));
  const found = {};

  // Even one flat color has nothing to correct.
  const spread = at(0.98) - at(0.02), middle = at(0.5);
  if (spread > 0.03) {
    const goal = middle < 0.36 ? 0.44 : middle > 0.68 ? 0.58 : middle;
    // Contrast pushes dark areas darker, so the two are worked out together.
    let brightness = 0, contrast = 0;
    for (let i = 0; i < 6; i++) {
      const aim = goal === middle && !contrast ? middle : (goal - 0.5) / 2 ** (contrast / 100) + 0.5;
      brightness = clamp(-Math.log2(Math.log(aim) / Math.log(Math.min(0.98, middle))) * 100, -45, 85);
      if (Math.abs(brightness) < 6) brightness = 0;
      const curve = 2 ** (-brightness / 100), range = at(0.98) ** curve - at(0.02) ** curve;
      contrast = range < 0.72 ? clamp(Math.log2(0.85 / range) * 100, 0, 60) : 0;
    }
    if (brightness) found.brightness = brightness;
    if (contrast) found.contrast = contrast;
    // The brightest pale areas are usually white things, so their tint is the tint of the light.
    const white = pale.filter((p) => p.l >= at(0.85));
    if (white.length / n > 0.03) {
      const red = white.reduce((t, p) => t + p.r, 0), blue = white.reduce((t, p) => t + p.b, 0);
      const warmth = clamp(((blue - red) / (0.2 * (red + blue))) * 70, 0, 60);
      // Only cold tints are corrected. Warm light is often there on purpose, and measuring can't tell.
      if (warmth >= 12) found.warmth = warmth;
    }
    if (sat > 0.03 && sat < 0.14) found.saturation = 20;
  }
  const gain = loudness !== null && loudness > -60 && loudness < -20 ? Math.round(Math.min(20, -16 - loudness)) : 0;
  return { ...found, ...(gain && { gain }) };
}

export function describe({ brightness = 0, contrast = 0, warmth = 0, saturation = 0, gain = 0 }) {
  return [brightness > 0 && 'brighter', brightness < 0 && 'darker', contrast > 0 && 'more contrast', warmth > 0 && 'warmer', saturation > 0 && 'richer color', gain > 0 && 'louder'].filter(Boolean).join(', ');
}
