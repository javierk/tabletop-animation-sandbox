import { createRng, hashSeed, jitterPoints, wobblyLine, strokeSmooth, clamp01 } from './variation.js';

// Carved relic icons (browser only: Canvas 2D).
// 1. An icon MASK: black background, white where the wood/metal is cut away. Built-in placeholders are drawn
//    with jittered, wobbly hand-cut strokes; imported images (black on transparent) are converted to the same mask.
// 2. buildCarvedMaps() turns a mask into a colour map (grime/patina in the recess, worn lighter rim), a bump map
//    (recessed lines of uneven depth) and a roughness map. The texture spans the whole token face.

export const TEX_SIZE = 256;
export const ICON_NAMES = ['spiral', 'rune', 'tree', 'fish', 'sword', 'eye', 'skull', 'moon', 'key'];
const ICON_AREA = 0.6; // the icon fills the central 60% of the face

function canvas2d(size = TEX_SIZE) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

const circlePoints = (cx, cy, r, n = 10) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * r]);
const arcPoints = (cx, cy, r, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

// Each icon: list of strokes in a -50..50 box. { pts, closed } is a smooth curve, { line: [a, b] } a wobbly straight cut,
// { dot: [x, y, r] } a small filled hole.
const ICONS = {
  spiral: () => [{ pts: Array.from({ length: 44 }, (_, i) => { const t = i / 43, a = t * Math.PI * 2 * 3.1, r = 3 + t * 40; return [Math.cos(a) * r, Math.sin(a) * r]; }) }],
  rune: () => [
    { line: [[0, -42], [0, 42]] }, { line: [[0, -42], [24, -20]] }, { line: [[0, -8], [-24, 14]] }, { line: [[0, 12], [24, 34]] },
  ],
  tree: () => [
    { line: [[0, 42], [0, -8]] }, { line: [[0, 14], [-26, -12]] }, { line: [[0, 4], [26, -22]] }, { line: [[0, -8], [-12, -40]] },
    { line: [[0, -8], [12, -42]] }, { line: [[-13, -6], [-30, -22]] }, { line: [[0, 42], [-20, 46]] }, { line: [[0, 42], [20, 47]] },
  ],
  fish: () => [
    { pts: [[-36, 0], [-12, -18], [16, -14], [32, 0], [16, 14], [-12, 18]], closed: true },
    { line: [[32, 0], [46, -16]] }, { line: [[32, 0], [46, 16]] }, { line: [[46, -16], [46, 16]] }, { dot: [-20, -3, 3.5] },
  ],
  sword: () => [
    { line: [[0, -46], [0, 20]], width: 1.5 }, { line: [[-20, 20], [20, 20]] }, { line: [[0, 20], [0, 38]] }, { pts: circlePoints(0, 43, 5, 8), closed: true },
  ],
  eye: () => [
    { pts: [[-44, 0], [-22, -19], [0, -23], [22, -19], [44, 0]] }, { pts: [[-44, 0], [-22, 19], [0, 23], [22, 19], [44, 0]] },
    { pts: circlePoints(0, 0, 12, 10), closed: true }, { dot: [0, 0, 5] },
  ],
  skull: () => [
    { pts: [[-30, 6], [-33, -20], [-16, -40], [16, -40], [33, -20], [30, 6], [18, 16], [18, 32], [-18, 32], [-18, 16]], closed: true },
    { pts: circlePoints(-12, -9, 8, 8), closed: true }, { pts: circlePoints(12, -9, 8, 8), closed: true },
    { pts: [[0, 2], [-5, 11], [5, 11]], closed: true }, { line: [[-8, 22], [-8, 32]] }, { line: [[0, 22], [0, 32]] }, { line: [[8, 22], [8, 32]] },
  ],
  moon: () => [{ pts: [...arcPoints(0, 0, 40, 0.75, Math.PI * 2 - 0.75, 14), ...arcPoints(15, -3, 31, Math.PI * 2 - 1.05, 1.05, 12).reverse()], closed: true }],
  key: () => [
    { pts: circlePoints(-26, 0, 14, 10), closed: true }, { line: [[-12, 0], [44, 0]] }, { line: [[31, 0], [31, 15]] }, { line: [[41, 0], [41, 12]] },
  ],
};

// Built-in icon for a relic: `name` from ICON_NAMES, or a seeded pick when the name is unknown.
// amount = hand-cut wobble (0 clean - 1 rough); same seed -> same strokes.
export function drawBuiltInIcon(name, { seed = 1, amount = 0.5 } = {}) {
  const key = ICONS[name] ? name : ICON_NAMES[hashSeed(name ?? seed) % ICON_NAMES.length];
  const [c, ctx] = canvas2d();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  ctx.translate(TEX_SIZE / 2, TEX_SIZE / 2);
  ctx.scale((TEX_SIZE * ICON_AREA) / 100, (TEX_SIZE * ICON_AREA) / 100);
  ctx.strokeStyle = ctx.fillStyle = '#fff';
  ctx.lineCap = ctx.lineJoin = 'round';
  const rng = createRng(seed);
  for (const s of ICONS[key]()) {
    const sub = Math.floor(rng() * 1e9);
    ctx.lineWidth = 5.2 * (s.width ?? 1) * (0.8 + rng() * 0.4);
    if (s.dot) {
      const [x, y, r] = s.dot;
      ctx.beginPath();
      ctx.arc(x, y, r * (0.85 + rng() * 0.3), 0, Math.PI * 2);
      ctx.fill();
    } else if (s.line) {
      strokeSmooth(ctx, wobblyLine(s.line[0], s.line[1], { amount, seed: sub, size: 100, steps: 4 }));
    } else {
      strokeSmooth(ctx, jitterPoints(s.pts, { amount, seed: sub, size: 100, strength: 0.025 }), !!s.closed);
    }
  }
  return c;
}

// An empty mask (no carving): used for the token sides and back.
export function blankMask() {
  const [c, ctx] = canvas2d();
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  return c;
}

// Imported image (black icon on transparent; ImageBitmap or HTMLImageElement) -> mask. Dark, opaque pixels are carved.
// wobble (0..1) bends the lines with a smooth seeded displacement, like a hand-cut copy of the drawing.
export function maskFromImage(image, { wobble = 0, seed = 1 } = {}) {
  const [src, sctx] = canvas2d();
  const box = TEX_SIZE * ICON_AREA;
  const k = Math.min(box / image.width, box / image.height);
  const w = image.width * k, h = image.height * k;
  sctx.drawImage(image, (TEX_SIZE - w) / 2, (TEX_SIZE - h) / 2, w, h);
  const s = sctx.getImageData(0, 0, TEX_SIZE, TEX_SIZE).data;
  const amount = new Float32Array(TEX_SIZE * TEX_SIZE);
  for (let i = 0; i < amount.length; i++) {
    const lum = (s[i * 4] * 0.299 + s[i * 4 + 1] * 0.587 + s[i * 4 + 2] * 0.114) / 255;
    amount[i] = (s[i * 4 + 3] / 255) * (1 - lum);
  }
  // Seeded smooth displacement field (two sine waves per axis), at most ~5 px at wobble 1.
  const rng = createRng(seed);
  const waves = Array.from({ length: 4 }, () => ({ f: 0.02 + rng() * 0.04, p: rng() * 6.28, dir: rng() * 6.28 }));
  const reach = clamp01(wobble) * 5;
  const [out, octx] = canvas2d();
  const img = octx.createImageData(TEX_SIZE, TEX_SIZE);
  for (let y = 0; y < TEX_SIZE; y++) {
    for (let x = 0; x < TEX_SIZE; x++) {
      let dx = 0, dy = 0;
      if (reach > 0) {
        waves.forEach((wv, i) => {
          const v = Math.sin((x * Math.cos(wv.dir) + y * Math.sin(wv.dir)) * wv.f + wv.p) * reach * 0.5;
          if (i % 2) dx += v; else dy += v;
        });
      }
      const sx = Math.min(TEX_SIZE - 1, Math.max(0, Math.round(x + dx))), sy = Math.min(TEX_SIZE - 1, Math.max(0, Math.round(y + dy)));
      const v = Math.round(amount[sy * TEX_SIZE + sx] * 255);
      const o = (y * TEX_SIZE + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
      img.data[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

const hexRgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Mask -> { color, bump, roughness } canvases.
// family 'wood': base = wood colour with grain; recess = dark grime; rim and carving edges lighter (worn).
// family 'metal': base = metal colour with soft mottling; recess = patina colour; worn high points brighter.
export function buildCarvedMaps(mask, { family, color, patina = '#3f6b55', grime = 0.7, wear = 0.4, roughness = 0.8, iconGrime = 1, seed = 1 }) {
  const N = TEX_SIZE;
  const m = mask.getContext('2d').getImageData(0, 0, N, N).data;
  // Soft copy of the mask: gives the cut walls a slope and finds the carving edges.
  const [blurC, bctx] = canvas2d();
  bctx.filter = 'blur(2.5px)';
  bctx.drawImage(mask, 0, 0);
  const b = bctx.getImageData(0, 0, N, N).data;

  const rng = createRng(seed);
  const base = hexRgb(color), pat = hexRgb(patina);
  // Wood grain: wavy bands along x. Metal: soft blotches. Both from a few seeded sine waves (cheap, tileable enough).
  const g = Array.from({ length: 4 }, () => ({ k: 1 + rng() * 3, a: 2 + rng() * 5, ph: rng() * 6.28, f: 0.18 + rng() * 0.25 }));
  const depthWaves = Array.from({ length: 2 }, () => ({ fx: 0.02 + rng() * 0.04, fy: 0.02 + rng() * 0.04, ph: rng() * 6.28 }));

  const [colC, cctx] = canvas2d();
  const [bumpC, bpctx] = canvas2d();
  const [roughC, rctx] = canvas2d();
  const col = cctx.createImageData(N, N), bump = bpctx.createImageData(N, N), rough = rctx.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x, o = i * 4;
      const r = Math.hypot(x - N / 2, y - N / 2) / (N / 2); // 0 centre, 1 = token edge
      // Uneven carving depth (0.65..1) along the lines.
      let dv = 0;
      for (const w of depthWaves) dv += Math.sin(x * w.fx + y * w.fy + w.ph);
      const depth = 0.82 + 0.18 * (dv / depthWaves.length);
      const cut = clamp01(m[o] / 255 * 0.55 + b[o] / 255 * 0.6) * depth; // groove: sloped walls, deeper in the middle
      const edge = clamp01(b[o] / 255 - m[o] / 255) ; // just outside the cut: polished by handling
      const rim = smooth(0.8, 0.98, r);

      let tone; // grain / mottling factor around 1
      if (family === 'wood') {
        let yy = y;
        for (const w of g) yy += w.a * Math.sin((x / N) * Math.PI * 2 * w.k + w.ph);
        tone = 0.86 + 0.14 * Math.sin(yy * g[0].f) * Math.sin(yy * g[1].f * 0.37 + 1.3);
      } else {
        tone = 0.94 + 0.06 * Math.sin(x * 0.05 + g[0].ph) * Math.sin(y * 0.043 + g[1].ph);
      }
      const light = 1 + (rim * 0.35 + edge * 0.25) * wear; // worn = lighter / brighter
      const dark = cut * iconGrime;
      for (let c = 0; c < 3; c++) {
        let v = base[c] * tone * light;
        if (family === 'wood') v *= 1 - dark * grime * 0.8; // grime in the recess
        else v = v * (1 - dark * grime) + pat[c] * dark * grime * 0.9; // patina in the recess
        col.data[o + c] = Math.max(0, Math.min(255, v));
      }
      col.data[o + 3] = 255;

      const h = 0.78 - cut * 0.62 - rim * 0.08 + (family === 'wood' ? (tone - 0.86) * 0.5 : 0);
      bump.data[o] = bump.data[o + 1] = bump.data[o + 2] = Math.round(clamp01(h) * 255);
      bump.data[o + 3] = 255;

      const ro = family === 'wood'
        ? roughness + cut * 0.1 - rim * wear * 0.15
        : roughness + cut * 0.35 - (rim + edge) * wear * 0.25;
      rough.data[o] = rough.data[o + 1] = rough.data[o + 2] = Math.round(clamp01(ro) * 255);
      rough.data[o + 3] = 255;
    }
  }
  cctx.putImageData(col, 0, 0);
  bpctx.putImageData(bump, 0, 0);
  rctx.putImageData(rough, 0, 0);
  blurC.width = 0; // free the scratch canvas
  return { color: colC, bump: bumpC, roughness: roughC };
}
