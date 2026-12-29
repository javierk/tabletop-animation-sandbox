import test from 'node:test';
import assert from 'node:assert/strict';
import { LifeState } from '../src/tabletop/state/life.js';
import { HeroState, spaceAt, TRACK_SPACES } from '../src/tabletop/state/hero.js';
import { RelicsState } from '../src/tabletop/state/relics.js';
import { createQueue } from '../src/tabletop/queue.js';
import { TabletopComponents } from '../src/tabletop/TabletopComponents.js';
import { zoneCorners, zonesOverlap, ZONE_NAMES } from '../src/tabletop/zones.js';
import { ActiveWeaponState } from '../src/tabletop/state/activeWeapon.js';
import { SlayedMonstersState, slayedPosition, MAX_SLAYED } from '../src/tabletop/state/slayedMonsters.js';
import { createRuntimeConfig } from '../src/config/index.js';

test('life: clamps to 0..max, damage/heal, setMax lowers current', () => {
  const l = new LifeState({ max: 5, start: 5 });
  assert.equal(l.damage(2).to, 3);
  assert.equal(l.heal(99).to, 5);
  assert.equal(l.damage(99).to, 0);
  assert.equal(l.set(4).to, 4);
  l.setMax(2);
  assert.deepEqual(l.snapshot(), { current: 2, max: 2 });
  assert.equal(l.set('x'), false);
  assert.equal(l.damage(-1), false);
  assert.equal(new LifeState({ max: 99, maxLimit: 30 }).max, 30);
});

test('hero: track spaces, rests at 5/10/15, rooms numbered 1..15', () => {
  assert.deepEqual(spaceAt(0), { index: 0, type: 'start' });
  assert.deepEqual(spaceAt(4), { index: 4, type: 'room', roomNumber: 4 });
  assert.deepEqual(spaceAt(5), { index: 5, type: 'rest', restNumber: 1 });
  assert.deepEqual(spaceAt(6), { index: 6, type: 'room', roomNumber: 5 });
  assert.deepEqual(spaceAt(15), { index: 15, type: 'rest', restNumber: 3 });
  assert.deepEqual(spaceAt(18), { index: 18, type: 'room', roomNumber: 15 });
  const rooms = Array.from({ length: TRACK_SPACES }, (_, i) => spaceAt(i + 1)).filter((s) => s.type === 'room');
  assert.equal(rooms.length, 15);
});

test('hero: moves are clamped to the track', () => {
  const h = new HeroState();
  assert.equal(h.stepBack().changed, false);
  assert.equal(h.moveTo(99).to, TRACK_SPACES);
  assert.equal(h.stepForward().changed, false);
  assert.equal(h.moveTo(1.5), false);
  assert.equal(h.setHero(''), false);
  assert.ok(h.setHero('knight'));
});

test('relics: 9 slots, no duplicates by default, full board, selection follows removal', () => {
  const r = new RelicsState();
  assert.deepEqual(r.add('a'), { ok: true, relicId: 'a', slot: 0 });
  assert.equal(r.add('a').reason, 'duplicate');
  for (const id of 'bcdefghi') assert.ok(r.add(id).ok);
  assert.equal(r.add('z').reason, 'full');
  assert.ok(r.select('c').ok);
  assert.equal(r.select('nope').ok, false);
  r.remove('c');
  assert.equal(r.selected, null);
  assert.equal(r.add('z').slot, 2); // freed slot is reused
  assert.equal(r.clear().length, 9);
  assert.ok(new RelicsState({ allowDuplicates: true }).add('a').ok);
});

test('queue: jobs run one at a time, cancel drops pending ones, an error does not block', async () => {
  const q = createQueue();
  const order = [];
  const slow = q.enqueue(async () => { order.push('a-start'); await new Promise((r) => setTimeout(r, 20)); order.push('a-end'); return 'a'; });
  const second = q.enqueue(() => { order.push('b'); return 'b'; });
  const dropped = q.enqueue(() => 'never');
  await new Promise((r) => setTimeout(r, 5)); // let job a start: a running job is not cancelled
  q.cancel();
  const after = q.enqueue(() => 'after');
  assert.equal(await slow, 'a');
  assert.equal(await second, false); // queued before cancel(), never started
  assert.equal(await dropped, false);
  assert.equal(await after, 'after');
  assert.deepEqual(order, ['a-start', 'a-end']);
  await q.enqueue(() => { throw new Error('boom'); }).catch(() => {});
  assert.equal(await q.enqueue(() => 'ok'), 'ok');
});

function make(overrides = {}) {
  const events = [];
  const log = [];
  const config = createRuntimeConfig().tabletop;
  Object.assign(config.life, overrides.life);
  const c = new TabletopComponents({
    config,
    emit: (name, data) => events.push([name, data]),
    animate: async (el, kind) => { log.push(`${el}:${kind}`); },
  });
  return { c, events, log };
}

test('components: state changes at call time, promise and event come after the animation', async () => {
  const { c, events } = make();
  const p = c.life.damage(3);
  assert.equal(c.life.get().current, 7); // already changed
  assert.equal(events.length, 0); // event not yet (animation pending)
  assert.equal(await p, true);
  assert.deepEqual(events, [['life:changed', { from: 10, to: 7, max: 10 }]]);
  assert.equal(await c.life.damage(0), true); // no change: no event
  assert.equal(events.length, 1);
  assert.equal(await c.life.set('x'), false);
});

test('components: fast repeated calls keep order and play one animation at a time', async () => {
  const { c, events, log } = make();
  await Promise.all([c.hero.stepForward(), c.hero.stepForward(), c.hero.stepForward(), c.hero.stepForward(), c.hero.stepForward()]);
  assert.equal(c.hero.get().position, 5);
  assert.deepEqual(events.map((e) => e[0]), ['hero:moved', 'hero:moved', 'hero:moved', 'hero:moved', 'hero:moved', 'hero:enteredRest']);
  assert.equal(log.length, 5);
});

test('components: relic events and refusals', async () => {
  const { c, events } = make();
  assert.equal(await c.relics.add('ring'), true);
  assert.equal(await c.relics.add('ring'), false); // duplicate
  assert.equal(await c.relics.select('ring'), true);
  assert.equal(await c.relics.remove('ring'), true);
  assert.deepEqual(events.map((e) => e[0]), ['relic:added', 'relic:selected', 'relic:removed']);
});

test('components: reset cancels pending animations and restores the start state', async () => {
  const { c, events } = make({ life: { max: 6, start: 4 } });
  assert.deepEqual(c.life.get(), { current: 4, max: 6 });
  const pending = c.life.heal(2);
  c.relics.add('a');
  c.resetAll();
  assert.equal(await pending, false); // cancelled before its animation started, so no event
  assert.deepEqual(c.life.get(), { current: 4, max: 6 });
  assert.deepEqual(c.relics.get().slots, Array(9).fill(null));
  assert.equal(events.filter((e) => e[0] === 'life:changed' && e[1].to === 6).length, 0);
});

test('zones: default layout has every zone, none of the card-side zones overlap each other', () => {
  const zones = createRuntimeConfig().tabletop.zones;
  assert.deepEqual(Object.keys(zones).sort(), [...ZONE_NAMES].sort());
  const names = ['lifeTray', 'reserveBowl', 'roomTrack', 'relicBoard', 'activeWeapon', 'slayedMonsters'];
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    assert.equal(zonesOverlap(zones[names[i]], zones[names[j]]), false, `${names[i]} overlaps ${names[j]}`);
  }
});

test('zones: rotation moves the corners', () => {
  const [a] = zoneCorners({ x: 0, z: 0, rotation: 90, width: 2, depth: 1 });
  assert.ok(Math.abs(a[0] - -0.5) < 1e-9 && Math.abs(a[1] - 1) < 1e-9);
});

test('activeWeapon: holds one card, replacing reports the old one, same card is a no-op', () => {
  const w = new ActiveWeaponState();
  const events = [];
  w.onChange((e) => events.push(e));
  assert.deepEqual(w.set('a'), { changed: true, previous: null });
  assert.deepEqual(w.set('a'), { changed: false, previous: null });
  assert.deepEqual(w.set('b'), { changed: true, previous: 'a' }); // 'a' must be discarded by the caller
  assert.equal(w.get(), 'b');
  assert.equal(w.set(null), false);
  assert.equal(w.set(undefined), false);
  assert.deepEqual(w.clear(), { changed: true, previous: 'b' });
  assert.deepEqual(w.clear(), { changed: false, previous: null });
  assert.deepEqual(events, [
    { cardId: 'a', previousCardId: null },
    { cardId: 'b', previousCardId: 'a' },
    { cardId: null, previousCardId: 'b' },
  ]);
});

test('activeWeapon: listeners can unsubscribe', () => {
  const w = new ActiveWeaponState();
  let n = 0;
  const off = w.onChange(() => { n += 1; });
  w.set('a');
  off();
  w.set('b');
  assert.equal(n, 1);
});

test('activeWeapon zone sits outside the dice area and clear of the card slots', () => {
  const c = createRuntimeConfig();
  const z = c.tabletop.zones.activeWeapon;
  assert.ok(z.x - z.width / 2 > c.dice.physics.areaHalfWidth, 'left edge must be right of the dice wall');
  const lastSlotRight = (c.cards.slots.spacing * 1.5) + c.cards.card.width / 2;
  assert.ok(z.x - z.width / 2 > lastSlotRight);
});

test('slayedMonsters: ordered pile, max 9, no duplicates, refuses when full', () => {
  const p = new SlayedMonstersState();
  const events = [];
  p.onChange((e) => events.push(e));
  for (let i = 0; i < MAX_SLAYED; i++) assert.deepEqual(p.add(`c${i}`), { ok: true, index: i });
  assert.equal(p.isFull, true);
  assert.equal(p.add('extra').reason, 'full');
  assert.equal(p.add('c3').reason, 'duplicate'); // a card already in the pile is reported as a duplicate even when full
});

test('slayedMonsters: duplicate and invalid ids, remove, removeTop, clear', () => {
  const p = new SlayedMonstersState();
  assert.equal(p.add(null).reason, 'invalid');
  p.add('a'); p.add('b'); p.add('c');
  assert.equal(p.add('b').reason, 'duplicate');
  assert.equal(p.top, 'c');
  assert.deepEqual(p.removeTop(), { ok: true, index: 2, id: 'c' });
  assert.deepEqual(p.remove('a'), { ok: true, index: 0 });
  assert.deepEqual(p.get(), ['b']); // the card above moved down
  assert.equal(p.remove('zzz').ok, false);
  assert.equal(p.clear(), true);
  assert.equal(p.clear(), false);
  assert.equal(p.removeTop().ok, false);
});

test('slayedMonsters: change events carry the new list', () => {
  const p = new SlayedMonstersState();
  const events = [];
  p.onChange((e) => events.push(e));
  p.add('a'); p.add('b'); p.remove('a');
  assert.deepEqual(events, [
    { cardIds: ['a'], added: 'a', removed: null },
    { cardIds: ['a', 'b'], added: 'b', removed: null },
    { cardIds: ['b'], added: null, removed: 'a' },
  ]);
});

test('slayedPosition: first card at the left end, 9th at the right end, each shifted right', () => {
  const zone = { x: 5, z: 2.7, rotation: 0, width: 1.95 };
  const cw = 0.63;
  const first = slayedPosition(zone, 0, cw), last = slayedPosition(zone, 8, cw), second = slayedPosition(zone, 1, cw);
  assert.ok(Math.abs(first.x - (5 - 1.95 / 2 + cw / 2)) < 1e-9);
  assert.ok(Math.abs(last.x - (5 + 1.95 / 2 - cw / 2)) < 1e-9); // the pile exactly fills the zone
  assert.ok(second.x > first.x);
  assert.ok(first.step > 0.1 && first.step < cw); // each card still shows part of the one below
  assert.equal(first.z, 2.7);
  const rotated = slayedPosition({ ...zone, rotation: 90 }, 8, cw);
  assert.ok(Math.abs(rotated.x - 5) < 1e-9 && rotated.z < 2.7); // rotated zone: the pile runs along z
});

test('slayedMonsters zone: outside the dice area, not overlapping the weapon zone', () => {
  const c = createRuntimeConfig();
  const z = c.tabletop.zones.slayedMonsters;
  assert.ok(z.x - z.width / 2 > c.dice.physics.areaHalfWidth);
  assert.equal(zonesOverlap(z, c.tabletop.zones.activeWeapon), false);
  assert.ok(Math.abs(z.width - 3 * c.cards.card.width) < 0.1); // about 3 card widths
});
