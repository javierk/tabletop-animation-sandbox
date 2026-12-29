import { CATEGORIES, applyCategory } from './categories.js';

// Preset registry (values are rooted at config paths, e.g. { animation: { globalSpeed } }): presets[category][name] = partial values (same nested shape
// as the category). Applying one goes through applyCategory, so it can only
// change keys that belong to its own category; everything else is untouched.
const presets = {};
for (const name of Object.keys(CATEGORIES)) presets[name] = {};

export function registerPreset(category, name, values) {
  if (!presets[category]) throw new Error(`Unknown preset category: ${category}`);
  presets[category][name] = values;
}

export const listPresets = (category) => Object.keys(presets[category] ?? {});

export function applyPreset(config, category, name) {
  const values = presets[category]?.[name];
  if (!values) return false;
  applyCategory(config, category, structuredClone(values));
  return true;
}

// ---- Animation presets (real config values; tune by feel) ----
registerPreset('animation', 'Realistic', { animation: {
  globalSpeed: 1,
  pickup: { duration: 0.25, ease: 'power3.out' },
  release: { duration: 0.3, ease: 'power2.inOut' },
  flip: { duration: 0.35, ease: 'power2.inOut' },
  draw: { duration: 0.5, arcHeight: 1.1, overshoot: 0.1, ease: 'power2.inOut' },
  deal: { stagger: 0.12 },
} });
registerPreset('animation', 'Snappy', { animation: {
  globalSpeed: 1.6,
  pickup: { duration: 0.15, ease: 'power2.out' },
  release: { duration: 0.18, ease: 'power2.out' },
  flip: { duration: 0.22, ease: 'power2.out' },
  draw: { duration: 0.32, arcHeight: 0.7, overshoot: 0.05, ease: 'power2.out' },
  deal: { stagger: 0.07 },
} });
registerPreset('animation', 'Cinematic', { animation: {
  globalSpeed: 0.7,
  pickup: { duration: 0.4, ease: 'power3.inOut' },
  release: { duration: 0.5, ease: 'power3.inOut' },
  flip: { duration: 0.6, ease: 'sine.inOut' },
  draw: { duration: 0.85, arcHeight: 1.6, overshoot: 0.15, ease: 'sine.inOut' },
  deal: { stagger: 0.25 },
} });

// ---- Visual presets: a "look" is one preset per category it touches ----
// Colours and lights only (no background/fog change beyond lighting's own keys).
export const VISUAL_LOOKS = {
  'Dark Dungeon': {
    lighting: { lighting: {
      key: { color: '#ff9f55', intensity: 3.6 },
      ambient: { skyColor: '#3a4468', groundColor: '#1a0f08', intensity: 0.45 },
      fill: { color: '#5a6fa0', intensity: 0.2 },
    } },
    material: {
      scene: { table: { color: '#2a1a10', roughness: 0.9 } },
      dice: { die: { color: '#d8c9a8', pipColor: '#120c08', roughness: 0.4 } },
    },
  },
  'Dark Minimalist': {
    lighting: { lighting: {
      key: { color: '#e8ecf5', intensity: 2.6 },
      ambient: { skyColor: '#8090a8', groundColor: '#202428', intensity: 0.8 },
      fill: { color: '#a0b0d0', intensity: 0.4 },
    } },
    material: {
      scene: { table: { color: '#1c1e22', roughness: 0.6 } },
      dice: { die: { color: '#f2f2f0', pipColor: '#16181c', roughness: 0.3 } },
    },
  },
};
for (const [look, cats] of Object.entries(VISUAL_LOOKS)) {
  for (const [cat, values] of Object.entries(cats)) registerPreset(cat, look, values);
}

// Applies every category preset that carries this look's name.
export function applyLook(config, look) {
  let any = false;
  for (const cat of Object.keys(VISUAL_LOOKS[look] ?? {})) any = applyPreset(config, cat, look) || any;
  return any;
}
