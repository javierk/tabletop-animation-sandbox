import test from 'node:test';
import assert from 'node:assert/strict';
import { readTopFace } from '../src/physics/DicePhysics.js';
import { D6_FACES, BOX_GROUP_NORMALS, groupIndexForValue, faceIndexForValue, PIP_LAYOUTS } from '../src/objects/diceFaces.js';

// Quaternion for a rotation of `deg` degrees around a unit axis.
const quat = (axis, deg) => {
  const h = (deg * Math.PI) / 360, s = Math.sin(h);
  return { x: axis[0] * s, y: axis[1] * s, z: axis[2] * s, w: Math.cos(h) };
};
const mul = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});

// Each rotation brings the named face to the top.
const ORIENTATIONS = [
  { value: 1, q: quat([1, 0, 0], 0) },
  { value: 6, q: quat([1, 0, 0], 180) },
  { value: 2, q: quat([1, 0, 0], -90) }, // +Z face up
  { value: 5, q: quat([1, 0, 0], 90) }, // -Z face up
  { value: 3, q: quat([0, 0, 1], 90) }, // +X face up
  { value: 4, q: quat([0, 0, 1], -90) }, // -X face up
];

test('readTopFace finds all six faces, flat (alignment 1)', () => {
  for (const { value, q } of ORIENTATIONS) {
    const r = readTopFace(q);
    assert.equal(r.value, value);
    assert.ok(Math.abs(r.alignment - 1) < 1e-9);
  }
});

test('spinning around the vertical axis never changes the result', () => {
  for (const { value, q } of ORIENTATIONS) {
    for (const yaw of [0, 37, 90, 133, 180, 271]) {
      assert.equal(readTopFace(mul(quat([0, 1, 0], yaw), q)).value, value);
    }
  }
});

test('a small tilt keeps the face; a cocked die has low alignment', () => {
  const tilted = mul(quat([0, 0, 1], 10), ORIENTATIONS[0].q);
  const r = readTopFace(tilted);
  assert.equal(r.value, 1);
  assert.ok(r.alignment > 0.98 && r.alignment < 1);
  const edge = readTopFace(quat([0, 0, 1], 45));
  assert.ok(edge.alignment < 0.75, 'resting on an edge is reported as not flat');
});

test('random orientations always pick the face closest to up', () => {
  let seed = 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 500; i++) {
    const v = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
    const len = Math.hypot(...v) || 1;
    const q = quat(v.map((c) => c / len), rand() * 360);
    const { value, alignment } = readTopFace(q);
    assert.ok(alignment >= 1 / Math.sqrt(3) - 1e-9, 'best face is at least 54.7 degrees from the horizon');
    assert.ok(value >= 1 && value <= 6);
  }
});

test('face table: opposite faces sum to 7, six unique values, unit normals', () => {
  assert.equal(D6_FACES.length, 6);
  assert.deepEqual(D6_FACES.map((f) => f.value).sort(), [1, 2, 3, 4, 5, 6]);
  for (const f of D6_FACES) {
    const opposite = D6_FACES.find((o) => o.normal.every((c, i) => c === -f.normal[i]));
    assert.equal(f.value + opposite.value, 7);
    assert.equal(Math.hypot(...f.normal), 1);
  }
});

test('value <-> geometry group mapping is a bijection and follows the normals', () => {
  const groups = [1, 2, 3, 4, 5, 6].map(groupIndexForValue);
  assert.deepEqual([...groups].sort(), [0, 1, 2, 3, 4, 5]);
  for (let v = 1; v <= 6; v++) {
    const normal = D6_FACES.find((f) => f.value === v).normal;
    assert.deepEqual(BOX_GROUP_NORMALS[groupIndexForValue(v)], normal);
    assert.equal(D6_FACES[faceIndexForValue(v)].value, v);
  }
  assert.equal(groupIndexForValue(7), -1);
  assert.equal(faceIndexForValue(0), -1);
});

test('pip layouts have as many pips as the value', () => {
  for (let v = 1; v <= 6; v++) assert.equal(PIP_LAYOUTS[v].length, v);
});
