import test from 'node:test';
import assert from 'node:assert/strict';
import { gemProfile, gemMaterialSpec, gemVariation, GEM_COLOR_PRESETS, GEM_QUALITIES } from '../src/tabletop/gemModel.js';
import { gemDefaults } from '../src/config/gemConfig.js';
import { createRuntimeConfig } from '../src/config/index.js';
import { extractCategory } from '../src/config/categories.js';

const g = gemDefaults.geometry;

test('gem profile: starts on the axis, ends on the axis at full height, never wider than the radius', () => {
  const p = gemProfile(g);
  assert.deepEqual(p[0], [0, 0]);
  assert.equal(p.at(-1)[0], 0);
  assert.ok(Math.abs(p.at(-1)[1] - g.height) < 1e-9);
  assert.ok(p.every(([r, y]) => r >= 0 && r <= g.diameter / 2 + 1e-9 && y >= 0 && y <= g.height + 1e-9));
  assert.ok(Math.max(...p.map((q) => q[0])) > g.diameter / 2 - 1e-9); // reaches the full diameter
});

test('gem profile: height never decreases along the dome, and edge/curvature/segments change it', () => {
  const p = gemProfile(g);
  for (let i = 1; i < p.length; i++) assert.ok(p[i][1] >= p[i - 1][1] - 1e-9);
  assert.notDeepEqual(gemProfile({ ...g, curvature: 2 }), p);
  assert.ok(gemProfile({ ...g, segments: 48 }).length > p.length);
  assert.ok(gemProfile({ ...g, edgeRoundness: 0 }).length < p.length);
});

test('quality levels: only high uses transmission; medium is see-through; low is opaque', () => {
  const m = gemDefaults.material;
  const high = gemMaterialSpec(m, 'high'), medium = gemMaterialSpec(m, 'medium'), low = gemMaterialSpec(m, 'low');
  assert.ok(high.transmission > 0 && !high.transparent);
  assert.equal(medium.transmission, 0); assert.ok(medium.transparent && medium.opacity < 1 && medium.emissiveIntensity > high.emissiveIntensity);
  assert.equal(low.transmission, 0); assert.ok(!low.transparent && low.opacity === 1);
  assert.deepEqual(GEM_QUALITIES, ['high', 'medium', 'low']);
});

test('colour presets: red, blue, green, amber, clear, purple, each with both colours', () => {
  assert.deepEqual(Object.keys(GEM_COLOR_PRESETS), ['red', 'blue', 'green', 'amber', 'clear', 'purple']);
  for (const p of Object.values(GEM_COLOR_PRESETS)) assert.match(p.color + p.attenuationColor, /^#[0-9a-f]{6}#[0-9a-f]{6}$/i);
});

test('variation: deterministic per index and seed, within +-5% scale, zero amount = identical gems', () => {
  const a = gemVariation(3, { amount: 1, seed: 7 });
  assert.deepEqual(a, gemVariation(3, { amount: 1, seed: 7 }));
  assert.notDeepEqual(a, gemVariation(4, { amount: 1, seed: 7 }));
  assert.notDeepEqual(a, gemVariation(3, { amount: 1, seed: 8 }));
  for (let i = 0; i < 30; i++) { const v = gemVariation(i, { amount: 1, seed: 1 }); assert.ok(Math.abs(v.scale - 1) <= 0.05 + 1e-9); }
  const flat = gemVariation(5, { amount: 0, seed: 1 });
  assert.equal(flat.scale, 1); assert.equal(Math.abs(flat.tiltX), 0); assert.equal(Math.abs(flat.tiltZ), 0);
});

test('gems config is its own category and defaults round-trip', () => {
  const cfg = createRuntimeConfig();
  assert.deepEqual(extractCategory(cfg, 'gems'), { gems: gemDefaults });
});
