// Config categories are *views* over the runtime config (config/index.js).
// Each category lists dotted paths; a path that points at an object includes
// everything below it. Consumers keep reading config.scene, config.dice, etc.
// unchanged, while presets, resets and saving work per category.
export const CATEGORIES = {
  animation: ['animation', 'cards.hover', 'cards.inspect'],
  camera: ['camera'],
  lighting: ['lighting', 'scene.backgroundColor', 'scene.render'],
  physics: [
    'dice.maxDice', 'dice.physics', 'dice.throw', 'dice.settle',
    'dice.die.mass', 'dice.die.friction', 'dice.die.restitution',
    'dice.die.linearDamping', 'dice.die.angularDamping',
  ],
  geometry: [
    'scene.table.width', 'scene.table.depth', 'scene.table.thickness',
    'cards.card.width', 'cards.card.height', 'cards.card.thickness',
    'cards.card.cornerRadius', 'cards.card.tableClearance',
    'cards.deck', 'cards.discard', 'cards.slots',
    'dice.die.size', 'dice.die.bevel',
  ],
  material: [
    'scene.table.color', 'scene.table.roughness', 'scene.table.bumpScale',
    'cards.card.roughness',
    'dice.die.color', 'dice.die.pipColor', 'dice.die.roughness',
  ],
  audio: ['audio'],
  layout: ['tabletop.zones'], // M8: where the life tray, bowl, track and relic board sit
  components: ['tabletop.life', 'tabletop.relics', 'tabletop.track', 'tabletop.hero', 'tabletop.imperfection'], // M8: component settings
  gems: ['gems'], // M8: life gem shape, glass material, quality level
  appearance: [], // reserved for Milestone 6 (artwork, skins); intentionally empty
  debugUI: ['debugUI'], // panel state: debugUI.closedFolders maps folder path -> closed?
};

// Session-only values that must never be saved.
const NEVER_SAVED = ['camera.devOrbit'];

const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function set(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  let o = obj;
  for (const k of keys) o = o[k] ??= {};
  o[last] = value;
}

// Copy of one category out of a config, as a nested object. Also serves as
// the "template" that says which keys and value types a save may contain.
export function extractCategory(config, name) {
  const out = {};
  for (const path of CATEGORIES[name]) {
    const value = get(config, path);
    if (value !== undefined) set(out, path, structuredClone(value));
  }
  for (const path of NEVER_SAVED) {
    const parent = get(out, path.split('.').slice(0, -1).join('.'));
    if (parent) delete parent[path.split('.').pop()];
  }
  return out;
}

// Overlay saved values onto config, but only where the category template
// has the same key with the same type. Missing keys stay as they are
// (defaults); unknown keys and mistyped values are ignored.
export function applyCategory(config, name, saved) {
  if (!saved || typeof saved !== 'object') return;
  overlay(config, extractCategory(config, name), saved);
}

function overlay(target, template, saved) {
  for (const key of Object.keys(template)) {
    const t = template[key];
    const s = saved[key];
    if (t && typeof t === 'object') {
      if (!s || typeof s !== 'object') continue;
      if (key === 'closedFolders') {
        // Dynamic map (keys unknown in advance): accept boolean entries only.
        for (const k of Object.keys(s)) if (typeof s[k] === 'boolean') target[key][k] = s[k];
      } else {
        overlay(target[key], t, s);
      }
    } else if (typeof s === typeof t && (typeof s !== 'number' || Number.isFinite(s))) {
      target[key] = s;
    }
  }
}
