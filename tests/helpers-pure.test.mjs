import test from 'node:test';
import assert from 'node:assert/strict';
import { POKER_SPECS, cardIdFromFilename } from '../src/objects/pokerDeck.js';
import { refOf, resolveSource, isAssetRef, assetIdOf } from '../src/assets/sourceRefs.js';
import { pickCategories, refsInSkin, SkinManager } from '../src/assets/SkinManager.js';
import { splitIntoPackets, scaleTimes } from '../src/animations/ShuffleStrategies.js';
import { fitTransform } from '../src/objects/CardAppearance.js';
import { symbolTransform } from '../src/objects/DiceAppearance.js';
import { tableTransform } from '../src/objects/TableAppearance.js';
import { APPEARANCE_VERSION } from '../src/assets/appearancePersistence.js';
import { mulberry32, alignAngle } from '../src/utils/math.js';

test('poker deck: 44 unique ids, red suits stop at 10', () => {
  assert.equal(POKER_SPECS.length, 44);
  assert.equal(new Set(POKER_SPECS.map((s) => s.id)).size, 44);
  assert.ok(POKER_SPECS.some((s) => s.id === 'A-spades'));
  assert.equal(POKER_SPECS.some((s) => s.id === 'J-hearts'), false);
});

test('cardIdFromFilename parses numbers, letters, plurals; rejects non-cards', () => {
  assert.equal(cardIdFromFilename('11_spades_01.png'), 'J-spades');
  assert.equal(cardIdFromFilename('14_clubs_01.png'), 'A-clubs');
  assert.equal(cardIdFromFilename('10_hearts_01.png'), '10-hearts');
  assert.equal(cardIdFromFilename('q-Club.webp'), 'Q-clubs');
  for (const bad of ['11_hearts_01.png', '1_spades_01.png', 'readme.txt', '', '15_spades.png']) assert.equal(cardIdFromFilename(bad), null, bad);
});

test('refOf: URLs and stored assets are saveable; blobs and raw files are not', () => {
  assert.equal(refOf('/assets/a.png'), '/assets/a.png');
  assert.equal(refOf({ name: 'asset-123' }), 'asset:asset-123');
  assert.equal(refOf('blob:http://x/1'), null);
  assert.equal(refOf('data:image/png;base64,AA'), null);
  assert.equal(refOf({ name: 'photo.png' }), null);
  assert.equal(refOf(''), null);
  assert.ok(isAssetRef('asset:abc'));
  assert.equal(assetIdOf('asset:abc'), 'abc');
});

test('resolveSource passes URLs through and falls back (null) for a missing asset', async () => {
  assert.equal(await resolveSource('/x.png', null), '/x.png');
  assert.equal(await resolveSource('asset:x', null), null);
  const warn = console.warn; console.warn = () => {};
  try {
    assert.equal(await resolveSource('asset:x', { getFile: async () => ({ error: { code: 'not-found' } }) }), null);
  } finally { console.warn = warn; }
  const file = { name: 'asset-x' };
  assert.equal(await resolveSource('asset:x', { getFile: async () => ({ file }) }), file);
});

test('splitIntoPackets: sums to n, each packet >= 1, over many inputs', () => {
  const rng = mulberry32(11);
  for (let n = 1; n <= 44; n++) {
    for (let count = 1; count <= Math.min(n, 8); count++) {
      for (const variation of [0, 0.5, 2]) {
        const sizes = splitIntoPackets(n, count, variation, rng);
        assert.equal(sizes.length, count);
        assert.equal(sizes.reduce((a, b) => a + b, 0), n, `n=${n} count=${count}`);
        assert.ok(sizes.every((s) => s >= 1));
      }
    }
  }
});

test('scaleTimes scales only duration and *Time keys', () => {
  const out = scaleTimes({ duration: 2, liftTime: 1, packetCount: 3, ease: 'x' }, 0.5);
  assert.deepEqual(out, { duration: 1, liftTime: 0.5, packetCount: 3, ease: 'x' });
});

test('fitTransform: stretch fills; cover crops; contain shrinks the art', () => {
  const card = 63 / 88;
  assert.deepEqual(fitTransform('stretch', 2, card), { repeat: [1, 1], offset: [0, 0] });
  const exact = fitTransform('cover', card, card);
  assert.deepEqual(exact.repeat, [1, 1]);
  const wide = fitTransform('cover', 2, card);
  assert.ok(wide.repeat[0] < 1 && wide.repeat[1] === 1);
  assert.ok(Math.abs(wide.offset[0] - (1 - wide.repeat[0]) / 2) < 1e-12, 'centered');
  const cont = fitTransform('contain', 2, card);
  assert.ok(cont.repeat[1] > 1 && cont.offset[1] < 0, 'body shows around the art');
});

test('symbolTransform and tableTransform guard against zero/negative scale', () => {
  assert.deepEqual(symbolTransform().repeat, [1, 1]);
  assert.deepEqual(symbolTransform({ scale: 0 }).repeat, [1, 1]);
  assert.ok(Math.abs(symbolTransform({ rotation: 180 }).rotation - Math.PI) < 1e-12);
  assert.deepEqual(symbolTransform({ scale: 2 }).repeat, [0.5, 0.5]);
  assert.deepEqual(tableTransform({ repeatX: 2, repeatY: 0, rotation: 90, scale: -1 }).repeat, [2, 1]);
  assert.deepEqual(tableTransform({ repeatX: 4, repeatY: 2, rotation: 0, scale: 2 }).repeat, [2, 1]);
});

test('alignAngle picks the equivalent angle closest to the target', () => {
  const t = 1;
  for (const a of [0, 7, -7, 20, -20]) {
    const r = alignAngle(a, t);
    assert.ok(Math.abs(r - t) <= Math.PI + 1e-9);
    assert.ok(Math.abs(Math.cos(r) - Math.cos(a)) < 1e-9);
  }
});

const memStorage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test('skins: save/overwrite/duplicate/rename/delete, persisted in storage', () => {
  const storage = memStorage();
  const s = new SkinManager({ storage });
  const data = { cards: { slots: { 'J-spades': 'asset:a' }, defaultBack: '/b.png' }, dice: { faces: { 1: 'asset:d' } }, table: { texture: 'asset:t' } };
  const saved = s.save('One', data);
  assert.ok(saved);
  s.save('One', data); // same name overwrites
  assert.equal(s.list().length, 1);
  const dup = s.duplicate('One');
  assert.ok(dup);
  assert.equal(s.list().length, 2);
  assert.equal(new SkinManager({ storage }).list().length, 2, 'survives a reload');
  s.delete('One');
  assert.equal(s.list().length, 1);
});

test('skins: refs, category picking, export/import validation', () => {
  const data = { version: APPEARANCE_VERSION, cards: { slots: { a: 'asset:1' }, defaultBack: 'asset:2' }, dice: { faces: { 1: 'asset:3' } }, table: { texture: 'asset:4' } };
  assert.deepEqual([...refsInSkin(data)].sort(), ['asset:1', 'asset:2', 'asset:3', 'asset:4']);
  const onlyTable = pickCategories(data, ['table', 'bogus']);
  assert.deepEqual(Object.keys(onlyTable).sort(), ['table', 'version']);
  const s = new SkinManager({ storage: memStorage() });
  s.save('A', data);
  const text = s.exportJson();
  const t = new SkinManager({ storage: memStorage() });
  assert.equal(t.importJson(text).added.length, 1);
  for (const bad of ['nope', '{}', '{"type":"other","skins":[]}']) {
    const r = t.importJson(bad);
    assert.ok(r.error, bad);
  }
  assert.equal(t.list().length, 1, 'failed imports add nothing');
});
