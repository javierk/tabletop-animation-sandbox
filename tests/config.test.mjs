import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntimeConfig } from '../src/config/index.js';
import { CATEGORIES, extractCategory, applyCategory } from '../src/config/categories.js';
import { buildSave, applySave, SAVE_VERSION } from '../src/config/persistence.js';
import { exportSettingsJson, importSettingsJson } from '../src/config/exportImport.js';
import { registerPreset, listPresets, applyPreset, applyLook, VISUAL_LOOKS } from '../src/config/presets.js';
import { resetCategoryValues } from '../src/config/resets.js';

test('runtime config is an independent deep copy of the defaults', () => {
  const a = createRuntimeConfig(), b = createRuntimeConfig();
  a.animation.globalSpeed = 99;
  assert.notEqual(b.animation.globalSpeed, 99);
});

test('save round trip: build -> JSON -> apply reproduces the changes', () => {
  const a = createRuntimeConfig();
  a.animation.globalSpeed = 2.5;
  a.scene.table.color = '#123456';
  const b = createRuntimeConfig();
  assert.ok(applySave(b, JSON.parse(JSON.stringify(buildSave(a)))));
  assert.equal(b.animation.globalSpeed, 2.5);
  assert.equal(b.scene.table.color, '#123456');
});

test('save never contains camera.devOrbit', () => {
  const c = createRuntimeConfig();
  c.camera.devOrbit = true;
  assert.equal(JSON.stringify(buildSave(c)).includes('devOrbit'), false);
});

test('tolerant load: unknown categories, unknown keys, wrong types and NaN are ignored', () => {
  const c = createRuntimeConfig();
  const before = structuredClone(c);
  applySave(c, { version: 1, categories: {
    futureThing: { x: 1 },
    animation: { animation: { globalSpeed: 'fast', nope: 5 } },
    physics: { dice: { physics: { gravity: NaN } } },
  } });
  assert.deepEqual(c, before);
});

test('missing categories keep defaults; garbage saves are rejected', () => {
  const c = createRuntimeConfig();
  assert.equal(applySave(c, { version: 1, categories: {} }), true);
  for (const bad of [null, undefined, 5, 'x', {}, { categories: 5 }]) assert.equal(applySave(c, bad), false);
});

test('applyCategory only touches its own category', () => {
  const c = createRuntimeConfig();
  const lighting = extractCategory(c, 'lighting');
  lighting.lighting.key.intensity = 77;
  applyCategory(c, 'animation', lighting); // wrong category: no matching keys
  assert.notEqual(c.lighting.key.intensity, 77);
  applyCategory(c, 'lighting', lighting);
  assert.equal(c.lighting.key.intensity, 77);
});

test('closedFolders accepts boolean entries only', () => {
  const c = createRuntimeConfig();
  applyCategory(c, 'debugUI', { debugUI: { closedFolders: { A: true, B: 'yes', C: false } } });
  assert.deepEqual(c.debugUI.closedFolders, { A: true, C: false });
});

test('every category path exists in the runtime config (no typos)', () => {
  const c = createRuntimeConfig();
  const get = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
  for (const [name, paths] of Object.entries(CATEGORIES)) {
    for (const p of paths) assert.notEqual(get(c, p), undefined, `${name}: ${p}`);
  }
});

test('resetCategoryValues resets one category in place, leaves others', () => {
  const c = createRuntimeConfig();
  const ref = c.animation;
  c.animation.globalSpeed = 3;
  c.lighting.key.intensity = 9;
  resetCategoryValues(c, 'animation');
  assert.equal(c.animation, ref, 'same object (other modules hold references)');
  assert.equal(c.animation.globalSpeed, createRuntimeConfig().animation.globalSpeed);
  assert.equal(c.lighting.key.intensity, 9);
});

test('settings file import validates everything before changing anything', () => {
  const c = createRuntimeConfig();
  const before = structuredClone(c);
  for (const bad of ['not json', '[]', 'null', '{"version":99,"categories":{}}', `{"version":${SAVE_VERSION}}`, `{"version":${SAVE_VERSION},"categories":[]}`]) {
    const r = importSettingsJson(c, bad);
    assert.equal(r.ok, false, bad);
    assert.ok(r.error);
  }
  assert.deepEqual(c, before);
});

test('settings export -> import works and reports unknown categories', () => {
  const a = createRuntimeConfig();
  a.animation.globalSpeed = 1.9;
  const file = JSON.parse(exportSettingsJson(a));
  file.categories.mystery = {};
  const b = createRuntimeConfig();
  const r = importSettingsJson(b, JSON.stringify(file));
  assert.deepEqual(r, { ok: true, ignored: ['mystery'] });
  assert.equal(b.animation.globalSpeed, 1.9);
});

test('presets: Realistic/Snappy/Cinematic change only animation values', () => {
  assert.deepEqual(listPresets('animation').sort(), ['Cinematic', 'Realistic', 'Snappy']);
  const c = createRuntimeConfig();
  const lightingBefore = structuredClone(c.lighting);
  assert.equal(applyPreset(c, 'animation', 'Snappy'), true);
  assert.equal(c.animation.globalSpeed, 1.6);
  assert.deepEqual(c.lighting, lightingBefore);
  assert.equal(applyPreset(c, 'animation', 'Missing'), false);
});

test('a preset cannot write outside its category', () => {
  registerPreset('lighting', '__test__', { animation: { globalSpeed: 42 } });
  const c = createRuntimeConfig();
  applyPreset(c, 'lighting', '__test__');
  assert.notEqual(c.animation.globalSpeed, 42);
  assert.throws(() => registerPreset('nope', 'x', {}));
});

test('looks change lighting and material only', () => {
  for (const look of Object.keys(VISUAL_LOOKS)) {
    const c = createRuntimeConfig();
    const anim = structuredClone(c.animation), dice = structuredClone(c.dice.physics);
    assert.equal(applyLook(c, look), true);
    assert.deepEqual(c.animation, anim);
    assert.deepEqual(c.dice.physics, dice);
  }
  assert.equal(applyLook(createRuntimeConfig(), 'Nope'), false);
});
