import * as THREE from 'three';
import { ATLAS, BLANK_CELL, CAMPFIRE_CELL, START_CELL, cellRect, digitSegments, numberBoxes, segmentEnds } from '../tabletop/trackModel.js';
import { createRng, hashSeed, jitterPoints, strokeSmooth, wobblyLine } from '../tabletop/variation.js';

// One greyscale texture with every track carving (rooms 1-15, campfire, start mark, a blank cell).
// Light = wood surface, dark = carved. It is used both as colour map (multiplies the plaque's wood colour)
// and as bump map (the carving is recessed). Drawn with wobbly strokes, so it needs a browser canvas.

const DARK = '#2e1f12';

function drawGrain(ctx, x, y, size, rng, amount) {
  ctx.fillStyle = '#f2ece4';
  ctx.fillRect(x, y, size, size);
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) { // faint streaks along the grain (horizontal, slightly wavy)
    const gy = y + rng() * size;
    ctx.strokeStyle = `rgba(90, 60, 30, ${0.05 + rng() * 0.1})`;
    ctx.lineWidth = 1 + rng() * 2;
    const pts = [[x, gy], [x + size * 0.33, gy + (rng() - 0.5) * 5 * (0.3 + amount)], [x + size * 0.66, gy + (rng() - 0.5) * 5 * (0.3 + amount)], [x + size, gy]];
    strokeSmooth(ctx, pts);
  }
}

function carve(ctx, width) {
  ctx.strokeStyle = DARK;
  ctx.fillStyle = DARK;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

function drawNumber(ctx, n, ox, oy, size, amount, seed) {
  carve(ctx, size * 0.075);
  numberBoxes(n, size).forEach((box, bi) => {
    digitSegments(box.digit).forEach((seg, si) => {
      const [p, q] = segmentEnds(seg).map(([u, v]) => [ox + box.x + u * box.w, oy + box.y + v * box.h]);
      const pts = wobblyLine(p, q, { amount, seed: seed + bi * 31 + si * 7, size, steps: 3 });
      strokeSmooth(ctx, pts);
    });
  });
}

function drawCampfire(ctx, ox, oy, size, amount, seed) {
  carve(ctx, size * 0.07);
  const c = (u, v) => [ox + u * size, oy + v * size];
  // Two crossed logs.
  strokeSmooth(ctx, wobblyLine(c(0.22, 0.82), c(0.78, 0.68), { amount, seed, size, steps: 3 }));
  strokeSmooth(ctx, wobblyLine(c(0.22, 0.68), c(0.78, 0.82), { amount, seed: seed + 1, size, steps: 3 }));
  // Flame: a closed teardrop.
  const flame = jitterPoints([c(0.5, 0.18), c(0.64, 0.38), c(0.62, 0.56), c(0.5, 0.64), c(0.38, 0.56), c(0.36, 0.38)], { amount, seed: seed + 2, size });
  strokeSmooth(ctx, flame, true);
}

function drawStart(ctx, ox, oy, size, amount, seed) {
  carve(ctx, size * 0.07);
  const ringPts = Array.from({ length: 10 }, (_, i) => [ox + size * (0.5 + 0.26 * Math.cos((i / 10) * Math.PI * 2)), oy + size * (0.5 + 0.26 * Math.sin((i / 10) * Math.PI * 2))]);
  strokeSmooth(ctx, jitterPoints(ringPts, { amount, seed, size }), true);
  ctx.beginPath();
  ctx.arc(ox + size * 0.5, oy + size * 0.5, size * 0.06, 0, Math.PI * 2);
  ctx.fill();
}

// -> { texture } ; the caller owns the texture and disposes it.
export function createTrackAtlas({ amount = 0.5, seed = 1, anisotropy = 4 } = {}) {
  const { cols, rows, cell } = ATLAS;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  const rng = createRng(hashSeed(`track-atlas:${seed}`));
  for (let i = 0; i < cols * rows; i++) {
    const ox = (i % cols) * cell, oy = Math.floor(i / cols) * cell;
    drawGrain(ctx, ox, oy, cell, rng, amount);
    if (i < 15) drawNumber(ctx, i + 1, ox, oy, cell, amount, seed * 97 + i);
    else if (i === CAMPFIRE_CELL) drawCampfire(ctx, ox, oy, cell, amount, seed * 97 + i);
    else if (i === START_CELL) drawStart(ctx, ox, oy, cell, amount, seed * 97 + i);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.userData.cells = { blank: cellRect(BLANK_CELL) };
  return { texture };
}
