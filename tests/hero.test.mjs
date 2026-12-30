import test from 'node:test';
import assert from 'node:assert/strict';
import { HERO_DEFINITIONS, validateHeroDefinition, heroSilhouette, resolveHero } from '../src/tabletop/heroDefinitions.js';
import { buildHeroGeometry } from '../src/objects/HeroMiniature.js';

test('hero definitions: 4 heroes, all valid, unique ids, names, seeds and rim colours', () => {
  assert.equal(HERO_DEFINITIONS.length, 4);
  for (const def of HERO_DEFINITIONS) assert.deepEqual(validateHeroDefinition(def), [], def.id);
  for (const key of ['id', 'name', 'seed', 'baseRimColour']) {
    assert.equal(new Set(HERO_DEFINITIONS.map((d) => d[key])).size, 4, `unique ${key}`);
  }
});

test('hero definitions: silhouettes are distinct (height, width or part mix differ clearly)', () => {
  const s = HERO_DEFINITIONS.map((d) => ({ id: d.id, ...heroSilhouette(d) }));
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      const a = s[i], b = s[j];
      const differ = Math.abs(a.height - b.height) > 0.08 || Math.abs(a.width - b.width) > 0.08 || a.signature !== b.signature;
      assert.ok(differ, `${a.id} vs ${b.id} look too alike`);
    }
  }
  assert.equal(new Set(s.map((x) => x.signature)).size, 4, 'each hero has its own mix of parts');
});

test('hero definitions: the validator catches broken definitions', () => {
  const bad = { ...HERO_DEFINITIONS[0], baseRimColour: 'red', parts: [{ shape: 'torus', size: [1], pos: [0, 0], tone: 'x' }] };
  const errors = validateHeroDefinition(bad);
  assert.ok(errors.some((e) => e.includes('baseRimColour')));
  assert.ok(errors.some((e) => e.includes('at least 4 parts')));
  assert.ok(errors.some((e) => e.includes('unknown shape')));
});

test('resolveHero: unknown ids (the state default) fall back to the first hero', () => {
  assert.equal(resolveHero('default').id, HERO_DEFINITIONS[0].id);
  assert.equal(resolveHero('mage').id, 'mage');
});

test('hero geometry: centred, scaled to the height, deterministic per seed, different per seed', () => {
  const opts = { height: 0.3, amount: 0.5, seed: 1, mode: 'wood', baseColor: '#a87a4c', recess: 0.45, highlight: 0.25 };
  for (const def of HERO_DEFINITIONS) {
    const g = buildHeroGeometry(def, opts);
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    assert.ok(Math.abs(min.y + max.y) < 1e-6, `${def.id} centred vertically`);
    assert.ok(Math.abs(g.userData.halfHeight - (max.y - min.y) / 2) < 1e-6);
    assert.ok(max.y - min.y > 0.2 && max.y - min.y < 0.45, `${def.id} height ${max.y - min.y}`);
    const col = g.attributes.color.array;
    assert.ok(col.every(Number.isFinite) && g.attributes.position.array.every(Number.isFinite));
    const again = buildHeroGeometry(def, opts);
    assert.deepEqual(Array.from(again.attributes.position.array), Array.from(g.attributes.position.array), 'same seed, same figure');
    const other = buildHeroGeometry(def, { ...opts, seed: 2 });
    assert.notDeepEqual(Array.from(other.attributes.position.array), Array.from(g.attributes.position.array), 'new seed, new figure');
  }
});
