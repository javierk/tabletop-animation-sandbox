import test from 'node:test';
import assert from 'node:assert/strict';
import { tabletopDefaults } from '../src/config/tabletopConfig.js';
import { ATLAS, BLANK_CELL, CAMPFIRE_CELL, START_CELL, TRACK_COUNT, atlasIndex, cellRect, digitSegments, layoutKey, markVisited, numberBoxes, plaqueTemplate, trackPositions } from '../src/tabletop/trackModel.js';

const cfg = () => structuredClone(tabletopDefaults.track);
const zone = tabletopDefaults.zones.roomTrack;

test('horizontal-top: 19 positions, straight line, start on the left, centred on the zone', () => {
  const p = trackPositions(cfg(), zone);
  assert.equal(p.length, TRACK_COUNT);
  assert.equal(TRACK_COUNT, 19);
  p.forEach((q, i) => { assert.ok(Math.abs(q.z - zone.z) < 1e-9); if (i) assert.ok(Math.abs(q.x - p[i - 1].x - 0.3) < 1e-9); });
  assert.ok(Math.abs((p[0].x + p[18].x) / 2 - zone.x) < 1e-9);
  assert.ok(p[0].x < p[18].x);
});

test('vertical-side: start near the player, runs away along -z, side flips x', () => {
  const c = { ...cfg(), layout: 'vertical-side' };
  const left = trackPositions(c, zone), right = trackPositions({ ...c, side: 'right' }, zone);
  assert.ok(left[0].x < 0 && right[0].x > 0);
  assert.equal(left[0].x, -right[0].x);
  left.forEach((q, i) => { assert.equal(q.x, left[0].x); if (i) assert.ok(Math.abs(q.z - (left[i - 1].z - 0.3)) < 1e-9); });
  assert.ok(left[0].z > left[18].z);
});

test('inset moves the line toward the table centre in both layouts', () => {
  const base = trackPositions(cfg(), zone)[0], moved = trackPositions({ ...cfg(), inset: 0.5 }, zone)[0];
  assert.ok(moved.z > base.z); // horizontal: toward the player (+z)
  const v = { ...cfg(), layout: 'vertical-side' };
  assert.ok(Math.abs(trackPositions({ ...v, inset: 0.5 }, zone)[0].x) < Math.abs(trackPositions(v, zone)[0].x));
});

test('layoutKey changes with position settings only', () => {
  const a = layoutKey(cfg(), zone);
  assert.notEqual(a, layoutKey({ ...cfg(), spacing: 0.4 }, zone));
  assert.notEqual(a, layoutKey({ ...cfg(), layout: 'vertical-side' }, zone));
  assert.equal(a, layoutKey({ ...cfg(), wood: { color: '#fff' } }, zone));
});

test('markVisited: forward, backward and multi-space moves; the starting space is not added', () => {
  assert.deepEqual([...markVisited(new Set(), 0, 1)], [1]);
  assert.deepEqual([...markVisited(new Set(), 0, 4)].sort((a, b) => a - b), [1, 2, 3, 4]);
  assert.deepEqual([...markVisited(new Set([1, 2, 3]), 3, 1)].sort(), [1, 2, 3]);
  assert.deepEqual([...markVisited(new Set(), 3, 0)].sort(), [0, 1, 2]);
  assert.equal(markVisited(new Set(), 5, 5).size, 0);
});

test('atlas cells: rooms 1-15 distinct, rests share the campfire, start has its own, all inside the atlas', () => {
  const cells = Array.from({ length: TRACK_COUNT }, (_, i) => atlasIndex(i));
  assert.equal(cells[0], START_CELL);
  for (const rest of [5, 10, 15]) assert.equal(cells[rest], CAMPFIRE_CELL);
  const rooms = cells.filter((_, i) => i && ![5, 10, 15].includes(i));
  assert.equal(rooms.length, 15);
  assert.deepEqual([...rooms], Array.from({ length: 15 }, (_, i) => i)); // room n -> cell n-1, in order
  assert.ok(BLANK_CELL < ATLAS.cols * ATLAS.rows && BLANK_CELL > START_CELL);
  const r = cellRect(BLANK_CELL);
  assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.v0 >= 0 && r.v1 <= 1 && r.u0 < r.u1 && r.v0 < r.v1);
});

test('digit strokes and number layout', () => {
  assert.equal(digitSegments(8).length, 7);
  assert.deepEqual(digitSegments(1), ['b', 'c']);
  assert.equal(numberBoxes(7, 128).length, 1);
  const two = numberBoxes(12, 128);
  assert.equal(two.length, 2);
  assert.ok(two[1].x > two[0].x + two[0].w); // second digit sits to the right, no overlap
  for (const n of [1, 9, 10, 15]) numberBoxes(n, 128).forEach((b) => assert.ok(b.x >= 0 && b.x + b.w <= 128 && b.y >= 0 && b.y + b.h <= 128));
});

test('plaque template: deterministic, irregular but bounded, normals point outward/up', () => {
  const opts = { size: 0.24, height: 0.035, amount: 0.5, seed: 7 };
  const a = plaqueTemplate(opts), b = plaqueTemplate(opts), c = plaqueTemplate({ ...opts, seed: 8 });
  assert.deepEqual(a.positions, b.positions);
  assert.notDeepEqual(a.positions, c.positions);
  a.radii.forEach((r) => assert.ok(r > 0.12 * 0.85 && r < 0.12 * 1.15));
  assert.ok(Math.max(...a.radii) > Math.min(...a.radii)); // not a perfect circle
  const clean = plaqueTemplate({ ...opts, amount: 0 });
  assert.ok(clean.radii.every((r) => Math.abs(r - 0.12) < 1e-12));
  // Face normals: every triangle faces up (top/bevel) or outward (side), never inward/down.
  const P = a.positions;
  for (let t = 0; t < a.indices.length; t += 3) {
    const [i, j, k] = [a.indices[t], a.indices[t + 1], a.indices[t + 2]];
    const v = (n) => [P[n * 3], P[n * 3 + 1], P[n * 3 + 2]];
    const [p, q, r] = [v(i), v(j), v(k)];
    const e1 = q.map((x, n) => x - p[n]), e2 = r.map((x, n) => x - p[n]);
    const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const centre = [(p[0] + q[0] + r[0]) / 3, (p[2] + q[2] + r[2]) / 3];
    assert.ok(nrm[1] >= -1e-12 && nrm[1] * 1 + (nrm[0] * centre[0] + nrm[2] * centre[1]) > 0, `triangle ${t / 3} faces the wrong way`);
  }
  // Notch quad faces up and lies inside the top.
  assert.equal(a.notch.length, 12);
  for (let v = 0; v < 4; v++) assert.ok(Math.hypot(a.notch[v * 3], a.notch[v * 3 + 2]) < 0.12 * 0.85);
});
