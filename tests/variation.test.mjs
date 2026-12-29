import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRng, hashSeed, seedFor, effectiveAmount, displaceGeometry, shapeGeometry, chipEdges, jitterPoints, wobblyLine } from '../src/tabletop/variation.js';

const positions = (g) => Array.from(g.attributes.position.array);

test('rng: same seed -> same sequence, different seed -> different, range [0, 1)', () => {
  const a = createRng(42), b = createRng(42), c = createRng(43);
  const sa = Array.from({ length: 5 }, a), sb = Array.from({ length: 5 }, b), sc = Array.from({ length: 5 }, c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  assert.ok(sa.every((v) => v >= 0 && v < 1));
});

test('seeds: stable per id, string ids hash the same way every time', () => {
  assert.equal(hashSeed('ember-ring'), hashSeed('ember-ring'));
  assert.notEqual(seedFor('a', 1), seedFor('b', 1));
  assert.notEqual(seedFor('a', 1), seedFor('a', 2));
});

test('effectiveAmount: override wins, result clamped to 0..1', () => {
  assert.equal(effectiveAmount(0.5, undefined), 0.5);
  assert.equal(effectiveAmount(0.5, 0.9), 0.9);
  assert.equal(effectiveAmount(0.5, 7), 1);
  assert.equal(effectiveAmount(-1, undefined), 0);
});

test('displaceGeometry: deterministic per seed, amount 0 changes nothing, seams stay closed', () => {
  const make = () => new THREE.CylinderGeometry(0.15, 0.15, 0.05, 24);
  const base = positions(make());
  const g1 = displaceGeometry(make(), { amount: 0.8, seed: 7, size: 0.3 });
  const g2 = displaceGeometry(make(), { amount: 0.8, seed: 7, size: 0.3 });
  const g3 = displaceGeometry(make(), { amount: 0.8, seed: 8, size: 0.3 });
  assert.deepEqual(positions(g1), positions(g2));
  assert.notDeepEqual(positions(g1), positions(g3));
  assert.notDeepEqual(positions(g1), base);
  assert.deepEqual(positions(displaceGeometry(make(), { amount: 0, seed: 7, size: 0.3 })), base);
  // vertices that shared a position before must still share it
  const pos = g1.attributes.position;
  const orig = make().attributes.position;
  const byKey = new Map();
  for (let i = 0; i < orig.count; i++) {
    const key = `${orig.getX(i).toFixed(5)},${orig.getY(i).toFixed(5)},${orig.getZ(i).toFixed(5)}`;
    const now = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
    if (byKey.has(key)) assert.equal(byKey.get(key), now); else byKey.set(key, now);
  }
  // normals are valid unit vectors (recomputed)
  const n = g1.attributes.normal;
  for (let i = 0; i < n.count; i++) assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 1e-4);
  // displacement stays small
  const maxShift = Math.max(...positions(g1).map((v, i) => Math.abs(v - base[i])));
  assert.ok(maxShift < 0.3 * 0.06 * 2);
});

test('shapeGeometry and chipEdges: deterministic, amount 0 is a no-op', () => {
  const make = () => new THREE.CylinderGeometry(0.15, 0.15, 0.05, 24);
  const base = positions(make());
  assert.deepEqual(positions(shapeGeometry(make(), { amount: 0, seed: 1 })), base);
  assert.deepEqual(positions(shapeGeometry(make(), { amount: 1, seed: 3 })), positions(shapeGeometry(make(), { amount: 1, seed: 3 })));
  assert.notDeepEqual(positions(shapeGeometry(make(), { amount: 1, seed: 3 })), base);
  assert.equal(chipEdges(make(), { amount: 0, seed: 1 }), 0);
  const a = make(), b = make();
  const moved = chipEdges(a, { amount: 1, seed: 5 });
  assert.ok(moved > 0);
  chipEdges(b, { amount: 1, seed: 5 });
  assert.deepEqual(positions(a), positions(b));
});

test('jitterPoints and wobblyLine: deterministic, ends stay put, amount 0 keeps the points', () => {
  const pts = [[0, 0], [10, 0], [10, 10]];
  assert.deepEqual(jitterPoints(pts, { amount: 0, seed: 1 }), pts);
  assert.deepEqual(jitterPoints(pts, { amount: 1, seed: 2, size: 50 }), jitterPoints(pts, { amount: 1, seed: 2, size: 50 }));
  assert.notDeepEqual(jitterPoints(pts, { amount: 1, seed: 2, size: 50 }), pts);
  const line = wobblyLine([0, 0], [100, 0], { amount: 1, seed: 4 });
  assert.deepEqual(line[0], [0, 0]);
  assert.deepEqual(line.at(-1), [100, 0]);
  assert.equal(line.length, 8);
});
