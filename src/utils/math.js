// Small seeded PRNG: same seed -> same sequence (used for procedural art).
export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const DEG = Math.PI / 180;

// Returns an angle equivalent to `angle` (mod 2*PI) that is closest to `target`,
// so a tween never spins the long way round.
export function alignAngle(angle, target) {
  const twoPi = Math.PI * 2;
  let d = (angle - target) % twoPi;
  if (d > Math.PI) d -= twoPi;
  if (d < -Math.PI) d += twoPi;
  return target + d;
}
