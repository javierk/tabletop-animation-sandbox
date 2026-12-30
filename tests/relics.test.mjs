import test from 'node:test';
import assert from 'node:assert/strict';
import { RelicsState } from '../src/tabletop/state/relics.js';
import { TabletopComponents } from '../src/tabletop/TabletopComponents.js';
import { boardSize, slotPositions, entryPoint, arcPoint } from '../src/tabletop/relicModel.js';
import { RELIC_DEFINITIONS, resolveRelicLook, relicDefinition } from '../src/tabletop/relicDefinitions.js';
import { createRuntimeConfig } from '../src/config/index.js';

const quiet = (fn) => { const w = console.warn; console.warn = () => {}; try { return fn(); } finally { console.warn = w; } };

test('relic model: 9 slots in a 3x3 grid, inside the board, rotation follows the zone', () => {
  const cfg = createRuntimeConfig().tabletop.relics;
  const zone = { x: 4, z: -3, rotation: 0 };
  const slots = slotPositions(zone, 0.42);
  assert.equal(slots.length, 9);
  assert.deepEqual(slots[0], { x: 4 - 0.42, z: -3 - 0.42 }); // far-left first
  assert.deepEqual(slots[4], { x: 4, z: -3 });
  const half = boardSize(cfg) / 2;
  for (const s of slotPositions(zone, cfg.board.slotSpacing)) {
    assert.ok(Math.abs(s.x - 4) + cfg.token.diameter / 2 < half, 'token fits inside the board');
  }
  const turned = slotPositions({ ...zone, rotation: 90 }, 0.42);
  assert.ok(Math.abs(turned[0].x - (4 - 0.42)) < 1e-9 && Math.abs(turned[0].z - (-3 + 0.42)) < 1e-9);
  // hollows never overlap: spacing > hollow diameter
  assert.ok(cfg.board.slotSpacing > cfg.token.diameter + 2 * cfg.board.hollowClearance);
});

test('relic model: entry point keeps the slot offset, arc starts/ends exactly and peaks in the middle', () => {
  const p = entryPoint({ x: 11, z: -3 }, { x: 4, z: -3 }, { x: 4.4, z: -2.6 });
  assert.deepEqual(p, { x: 11, z: -2.6 });
  const a = { x: 0, y: 0, z: 0 }, b = { x: 2, y: 0.1, z: 1 };
  assert.deepEqual(arcPoint(a, b, 0, 1), a);
  assert.deepEqual(arcPoint(a, b, 1, 1), b);
  assert.ok(Math.abs(arcPoint(a, b, 0.5, 1).y - 1.05) < 1e-9);
});

test('relics state: compact moves tokens to the lowest free slots, keeping order', () => {
  const r = new RelicsState();
  ['a', 'b', 'c', 'd'].forEach((id) => r.add(id));
  r.remove('b');
  assert.deepEqual(r.compact(), [{ relicId: 'c', from: 2, to: 1 }, { relicId: 'd', from: 3, to: 2 }]);
  assert.deepEqual(r.snapshot().slots.slice(0, 4), ['a', 'c', 'd', null]);
  assert.deepEqual(r.compact(), []);
});

test('relics api: full board warns and plays the "refused" feedback; remove compacts only when enabled', async () => {
  const config = createRuntimeConfig().tabletop;
  const calls = [];
  const c = new TabletopComponents({ config, animate: async (el, kind, payload) => { calls.push([el, kind, payload]); } });
  for (let i = 0; i < 9; i++) await c.relics.add(`r${i}`);
  assert.equal(await quiet(() => c.relics.add('r9')), false);
  assert.deepEqual(calls.at(-1), ['relics', 'refused', { relicId: 'r9', reason: 'full' }]);

  await c.relics.remove('r1');
  assert.deepEqual(calls.at(-1)[2].moves, []); // default: other tokens stay put
  assert.equal(c.relics.get().slots[2], 'r2');

  config.relics.compactAfterRemoval = true;
  await c.relics.remove('r3');
  const { moves } = calls.at(-1)[2];
  assert.equal(moves[0].relicId, 'r2');
  assert.deepEqual(c.relics.get().slots, ['r0', 'r2', 'r4', 'r5', 'r6', 'r7', 'r8', null, null]);
});

test('relic definitions: 9 unique ids, each with a name, description, icon and material; looks resolve', () => {
  assert.equal(RELIC_DEFINITIONS.length, 9);
  assert.equal(new Set(RELIC_DEFINITIONS.map((d) => d.id)).size, 9);
  for (const d of RELIC_DEFINITIONS) {
    assert.ok(d.name && d.description && d.icon && 'iconAssetId' in d);
    assert.ok(d.material === 'wood' || d.material === 'metal');
  }
  const cfg = createRuntimeConfig().tabletop.relics;
  assert.equal(resolveRelicLook('rune-stone', cfg).material, 'metal');
  assert.equal(resolveRelicLook('rune-stone', { ...cfg, materialMode: 'wood' }).material, 'wood'); // global override
  assert.equal(resolveRelicLook('spiral-charm', cfg, { material: 'metal' }).material, 'metal'); // per-relic choice
  assert.equal(resolveRelicLook('unknown-id', cfg).material, 'wood');
  assert.equal(resolveRelicLook('unknown-id', cfg).metalPreset, cfg.metalPreset);
  assert.equal(relicDefinition('nope'), null);
});
