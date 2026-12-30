import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { ashtrayProfile, ashtrayDimensions, insideAshtray, metalAshtrayProfile, metalAshtrayDimensions, notchCut, applyNotches } from '../src/tabletop/ashtrayModel.js';
import { cubeGemPoints } from '../src/tabletop/gemModel.js';
import { gemDefaults } from '../src/config/gemConfig.js';
import { diceDefaults } from '../src/config/diceConfig.js';
import { LifeGems } from '../src/objects/LifeGems.js';

const cfg = () => structuredClone(gemDefaults);

test('ashtray profile: closed outline from the axis back to the axis, floor below rim, cavity inside', () => {
  const c = cfg().ashtray;
  const p = ashtrayProfile(c), d = ashtrayDimensions(c);
  assert.deepEqual(p[0], [0, 0]);
  assert.deepEqual(p.at(-1), [0, d.floorY]);
  assert.ok(d.floorY < d.height && d.floorR < d.rimInnerR && d.rimInnerR < d.outerR);
  assert.ok(p.every(([r, y]) => r >= 0 && r <= d.outerR + 1e-9 && y >= 0 && y <= d.height + 1e-9));
  assert.ok(insideAshtray(d, 0, d.floorY + 0.05, 0) && !insideAshtray(d, d.outerR + 0.1, 0.05, 0));
});

// Real Rapier world with the table slab and the ashtray trimesh; LifeGems driven by a fake engine.
// edit(config) may switch styles/shapes before the world is built.
async function setup(edit = () => {}) {
  await RAPIER.init();
  const config = cfg();
  edit(config);
  const metal = config.ashtray.style === 'metal', ac = metal ? config.ashtray.metal : config.ashtray;
  const world = new RAPIER.World({ x: 0, y: diceDefaults.physics.gravity, z: 0 });
  const slab = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(11, 2.5, 7.5).setTranslation(0, -2.5, 0), slab);
  const zone = { x: -4.6, z: -2.9 };
  const geometry = new THREE.LatheGeometry((metal ? metalAshtrayProfile(ac) : ashtrayProfile(ac)).map(([r, y]) => new THREE.Vector2(r, y)), ac.segments);
  if (metal) applyNotches(geometry.attributes.position.array, ac);
  const tray = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(zone.x, 0, zone.z));
  world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(geometry.attributes.position.array), new Uint32Array(geometry.index.array)), tray);
  const ashtray = { center: zone, dims: metal ? metalAshtrayDimensions(ac) : ashtrayDimensions(ac), needsRebuild: false };
  const fixed = [], frame = [];
  const engine = { addFixedUpdatable: (f) => fixed.push(f), addUpdatable: (f) => frame.push(f) };
  const gemSet = { setPoses() {}, material: null, geometry: null };
  const manager = { run: () => Promise.resolve(true), cancel() {} };
  const gems = new LifeGems({ scene: { add() {}, remove() {} }, engine, physics: { RAPIER, world }, animationManager: manager, gemSet, ashtray, config });
  const step = (seconds) => {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) { world.timestep = dt; world.step(); for (const f of fixed) f(dt); }
    for (const f of frame) f();
  };
  return { gems, step, world, ashtray };
}

const allInside = ({ gems, ashtray }) => gems.gems.every((g) => {
  const t = g.body.translation();
  return insideAshtray(ashtray.dims, t.x - ashtray.center.x, t.y, t.z - ashtray.center.z, 0.02);
});

test('30 gems dropped into the ashtray all end up inside and the drop promise resolves', async () => {
  const s = await setup();
  let done = null;
  s.gems.drop(30).then((v) => { done = v; });
  s.step(8);
  await Promise.resolve();
  assert.equal(done, true);
  assert.equal(s.gems.count, 30);
  assert.ok(allInside(s), 'every gem rests inside the ashtray');
  assert.equal(s.gems.escapes ?? 0, 0, 'no gem had to be rescued');
});

test('repeated drops never tunnel through the floor (10 rounds of 30)', async () => {
  let escapes = 0, outside = 0;
  for (let round = 0; round < 10; round++) {
    const s = await setup();
    s.gems.drop(30);
    s.step(7);
    escapes += s.gems.escapes ?? 0;
    if (!allInside(s)) outside++;
    s.world.free();
  }
  assert.equal(outside, 0);
  assert.ok(escapes <= 2, `rescued ${escapes} gems in 300 drops`);
});

test('taking gems not yet dropped cancels them; reset clears all bodies', async () => {
  const s = await setup();
  s.gems.drop(10);
  s.step(0.3);
  const spawned = s.gems.count;
  await s.gems.take(10 - spawned); // only the pending ones
  s.step(3);
  assert.equal(s.gems.count, spawned);
  const bodies = s.world.bodies.len();
  s.gems.reset(0);
  assert.equal(s.world.bodies.len(), bodies - spawned);
});

test('square-cut gem: 24 hull points, flat base on y = 0, inside the cube, top narrower than the base', () => {
  const c = { size: 0.17, cornerCut: 0.3, crown: 0.25 };
  const p = cubeGemPoints(c);
  assert.equal(p.length, 24);
  assert.ok(p.every(([x, y, z]) => Math.abs(x) <= 0.085 + 1e-9 && Math.abs(z) <= 0.085 + 1e-9 && y >= -1e-9 && y <= 0.17 + 1e-9));
  const base = p.filter((q) => q[1] === 0), top = p.filter((q) => Math.abs(q[1] - 0.17) < 1e-9);
  assert.equal(base.length, 4); assert.equal(top.length, 4);
  assert.ok(Math.abs(top[0][0]) < Math.abs(base[0][0]));
});

test('metal ashtray: closed profile, V notches only at the notch angles, notches lower the rim', () => {
  const c = cfg().ashtray.metal, d = metalAshtrayDimensions(c), p = metalAshtrayProfile(c);
  assert.deepEqual(p[0], [0, 0]); assert.deepEqual(p.at(-1), [0, d.floorY]);
  assert.ok(Math.max(...p.map((q) => q[1])) <= c.height + 1e-9);
  assert.equal(notchCut(0, c), c.notchDepth); // centre of the first notch
  assert.equal(notchCut(Math.PI / 3, c), 0); // half way between two of the three notches
  assert.equal(notchCut(0, { ...c, notches: 0 }), 0);
  const pos = new Float32Array([d.outerR, c.height, 0, 0, c.height, d.outerR]); // one point in a notch, one not
  applyNotches(pos, c);
  assert.ok(pos[1] < c.height - c.notchDepth * 0.9); assert.ok(Math.abs(pos[4] - c.height) < 1e-6);
});

test('30 square-cut gems into the metal ashtray: all inside, none rescued (5 rounds)', async () => {
  let escapes = 0, outside = 0;
  for (let round = 0; round < 5; round++) {
    const s = await setup((c) => { c.ashtray.style = 'metal'; c.geometry.shape = 'cube'; });
    let done = null;
    s.gems.drop(30).then((v) => { done = v; });
    s.step(8);
    await Promise.resolve();
    assert.equal(done, true);
    escapes += s.gems.escapes ?? 0;
    if (!allInside(s)) outside++;
    s.world.free();
  }
  assert.equal(outside, 0);
  assert.ok(escapes <= 1, `rescued ${escapes} gems in 150 drops`);
});
