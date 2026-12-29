import * as THREE from 'three';

// "Handmade" variation helpers shared by relic tokens, track plaques and the hero.
// Everything is deterministic: the same seed (or the same object id) gives the same result after every reload.
// `amount` is the imperfection strength: 0 = clean, 1 = very rough. Use effectiveAmount() for per-element overrides.

export const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Per-element override wins over the global amount.
export const effectiveAmount = (global, override) => clamp01(Number.isFinite(override) ? override : global);

// String or number -> 32-bit seed (FNV-1a), so a relic id like "ember-ring" always maps to the same seed.
export function hashSeed(value) {
  const s = String(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Seed for one object: mixes the global seed with the object's id.
export const seedFor = (id, baseSeed = 0) => hashSeed(`${baseSeed}:${id}`);

// Seeded random generator (mulberry32). Returns () => number in [0, 1).
export function createRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Random number in [-1, 1) from a generator.
const signed = (rng) => rng() * 2 - 1;

// Smooth low-frequency vector field: a few sine waves with random direction, frequency and phase per axis.
// It depends only on the position, so vertices that share a position (seams) move together and stay closed.
function createField(rng, frequency) {
  const waves = Array.from({ length: 3 }, () => Array.from({ length: 3 }, () => ({
    dir: new THREE.Vector3(signed(rng), signed(rng), signed(rng)).normalize(),
    freq: frequency * (0.6 + rng() * 0.8),
    phase: rng() * Math.PI * 2,
  })));
  const out = new THREE.Vector3();
  return (p) => {
    const v = [0, 0, 0];
    waves.forEach((axisWaves, axis) => {
      for (const w of axisWaves) v[axis] += Math.sin(w.dir.dot(p) * w.freq + w.phase) / axisWaves.length;
    });
    return out.set(v[0], v[1], v[2]);
  };
}

// Low-frequency vertex displacement for irregular shapes. `size` is the object's rough diameter (so the
// strength scales with it); the largest shift is about amount * strength * size. Normals are recomputed.
export function displaceGeometry(geometry, { amount = 0.5, seed = 1, size = 1, strength = 0.06, frequency = 2.5 } = {}) {
  const a = clamp01(amount);
  if (a === 0) return geometry;
  const field = createField(createRng(seed), frequency / size);
  const pos = geometry.attributes.position;
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    p.addScaledVector(field(p), a * strength * size);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Slight ovality (x and z scaled in opposite directions) and uneven thickness (y varies across the surface).
// Both are small: at amount 1 the shape is stretched by about 8% and the thickness varies by about 20%.
export function shapeGeometry(geometry, { amount = 0.5, seed = 1, ovality = 0.08, thicknessVariation = 0.2 } = {}) {
  const a = clamp01(amount);
  if (a === 0) return geometry;
  const rng = createRng(seed);
  const stretch = 1 + signed(rng) * ovality * a;
  const angle = rng() * Math.PI;
  const phaseX = rng() * Math.PI * 2, phaseZ = rng() * Math.PI * 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const pos = geometry.attributes.position;
  geometry.computeBoundingBox();
  const size = Math.max(geometry.boundingBox.getSize(new THREE.Vector3()).x, 1e-6);
  for (let i = 0; i < pos.count; i++) {
    // Stretch along a random axis in the XZ plane.
    const x = pos.getX(i), z = pos.getZ(i);
    const u = x * cos + z * sin, v = -x * sin + z * cos;
    const su = u * stretch, sv = v / stretch;
    const nx = su * cos - sv * sin, nz = su * sin + sv * cos;
    const thick = 1 + thicknessVariation * a * 0.5 * (Math.sin((x / size) * 4 + phaseX) + Math.sin((z / size) * 4 + phaseZ));
    pos.setXYZ(i, nx, pos.getY(i) * thick, nz);
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

// Edge chips: pulls a few spots on the outer rim (in the XZ plane) inward. -> number of rim vertices moved.
export function chipEdges(geometry, { amount = 0.5, seed = 1, maxChips = 3, depth = 0.06, radius = 0.12 } = {}) {
  const a = clamp01(amount);
  const count = Math.round(maxChips * a);
  if (!count) return 0;
  const rng = createRng(seed);
  const pos = geometry.attributes.position;
  let maxR = 0;
  for (let i = 0; i < pos.count; i++) maxR = Math.max(maxR, Math.hypot(pos.getX(i), pos.getZ(i)));
  if (maxR === 0) return 0;
  const rim = [];
  for (let i = 0; i < pos.count; i++) if (Math.hypot(pos.getX(i), pos.getZ(i)) > maxR * 0.9) rim.push(i);
  if (!rim.length) return 0;
  const reach = radius * maxR * 2;
  const moved = new Set();
  for (let c = 0; c < count; c++) {
    const centre = rim[Math.floor(rng() * rim.length)];
    const cx = pos.getX(centre), cz = pos.getZ(centre);
    for (const i of rim) {
      const d = Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz);
      if (d >= reach) continue;
      const pull = depth * maxR * a * (1 - d / reach);
      const r = Math.hypot(pos.getX(i), pos.getZ(i));
      pos.setX(i, pos.getX(i) * (1 - pull / r));
      pos.setZ(i, pos.getZ(i) * (1 - pull / r));
      moved.add(i);
    }
  }
  pos.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return moved.size;
}

// Jittered points for wobbly Canvas 2D carvings. points = [[x, y], ...]; `size` is the drawing's scale in
// pixels; each point moves by up to about amount * strength * size. Same seed -> same jitter.
export function jitterPoints(points, { amount = 0.5, seed = 1, size = 100, strength = 0.02 } = {}) {
  const rng = createRng(seed);
  const reach = clamp01(amount) * strength * size;
  return points.map(([x, y]) => [x + signed(rng) * reach, y + signed(rng) * reach]);
}

// Wobbly straight line: `steps` extra points between a and b, each pushed sideways by a seeded amount.
export function wobblyLine(a, b, { amount = 0.5, seed = 1, size = 100, steps = 6 } = {}) {
  const pts = Array.from({ length: steps + 2 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / (steps + 1), a[1] + ((b[1] - a[1]) * i) / (steps + 1)]);
  const jittered = jitterPoints(pts, { amount, seed, size });
  jittered[0] = pts[0]; // ends stay where they were asked to be
  jittered[jittered.length - 1] = pts[pts.length - 1];
  return jittered;
}

// Draws points as a smooth open or closed curve on a 2D canvas context (quadratic curves through midpoints).
export function strokeSmooth(ctx, points, closed = false) {
  if (points.length < 2) return;
  ctx.beginPath();
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const start = closed ? mid(points[points.length - 1], points[0]) : points[0];
  ctx.moveTo(start[0], start[1]);
  const last = closed ? points.length : points.length - 1;
  for (let i = closed ? 0 : 1; i < last; i++) {
    const m = mid(points[i], points[(i + 1) % points.length]);
    ctx.quadraticCurveTo(points[i][0], points[i][1], m[0], m[1]);
  }
  if (closed) ctx.closePath(); else ctx.lineTo(points[last][0], points[last][1]);
  ctx.stroke();
}
