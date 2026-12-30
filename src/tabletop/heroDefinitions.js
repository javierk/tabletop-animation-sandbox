// Placeholder hero miniatures (M8.5b). Pure data, no three.js, so Node tests can check it.
// The user will rename / replace these with the real roguelite heroes.
//
// Units: the figure is built about 1.0 tall (base bottom at y = 0, front facing +Z), then scaled to
// config.tabletop.hero.height. Each part is one low-segment primitive:
//   { shape: 'cylinder' | 'cone' | 'sphere' | 'box', size, pos: [x, y, z], rot?: [deg x, y, z], tone, segments? }
//   size: cylinder [radiusTop, radiusBottom, height] | cone [radius, height] | sphere [radius] | box [w, h, d]
//   tone: colour role, multiplied onto the wood or metal colour: 'body' | 'accent' | 'light' | 'dark' | 'rim'
//   ('rim' uses the hero's baseRimColour, so each hero is also told apart by the ring round its base).
// proportions: { width, height } stretch the whole figure (x/z and y) before scaling.

export const HERO_PART_SHAPES = ['cylinder', 'cone', 'sphere', 'box'];
export const HERO_TONES = ['body', 'accent', 'light', 'dark', 'rim'];

// Shared base: an uneven disc with a coloured rim. The figure stands on y = 0.08.
const base = (radius = 0.36) => [
  { shape: 'cylinder', size: [radius * 0.96, radius, 0.08], pos: [0, 0.04, 0], tone: 'accent', segments: 9 },
  { shape: 'cylinder', size: [radius * 1.02, radius * 1.04, 0.03], pos: [0, 0.015, 0], tone: 'rim', segments: 9 },
];

export const HERO_DEFINITIONS = [
  {
    id: 'warrior',
    name: 'Warrior',
    proportions: { width: 1, height: 1 },
    material: 'wood',
    baseRimColour: '#9b2f25',
    seed: 11,
    parts: [
      ...base(),
      { shape: 'cylinder', size: [0.15, 0.2, 0.44], pos: [0, 0.3, 0], tone: 'body', segments: 7 }, // body + legs
      { shape: 'sphere', size: [0.08], pos: [-0.15, 0.5, 0], tone: 'light', segments: 5 }, // shoulders
      { shape: 'sphere', size: [0.08], pos: [0.15, 0.5, 0], tone: 'light', segments: 5 },
      { shape: 'sphere', size: [0.1], pos: [0, 0.62, 0], tone: 'body', segments: 6 }, // head
      { shape: 'cylinder', size: [0.105, 0.115, 0.08], pos: [0, 0.67, 0], tone: 'light', segments: 7 }, // helmet
      { shape: 'cone', size: [0.04, 0.09], pos: [0, 0.75, 0], tone: 'light', segments: 5 }, // helmet spike
      { shape: 'cylinder', size: [0.17, 0.17, 0.04], pos: [-0.2, 0.36, 0.06], rot: [0, 0, 90], tone: 'accent', segments: 8 }, // round shield, left arm
      { shape: 'sphere', size: [0.045], pos: [-0.23, 0.36, 0.06], tone: 'light', segments: 4 }, // shield boss
      { shape: 'box', size: [0.035, 0.46, 0.018], pos: [0.23, 0.5, 0.06], tone: 'light' }, // sword blade, raised
      { shape: 'box', size: [0.15, 0.028, 0.035], pos: [0.23, 0.27, 0.06], tone: 'accent' }, // crossguard
      { shape: 'cylinder', size: [0.018, 0.018, 0.09], pos: [0.23, 0.21, 0.06], tone: 'dark', segments: 5 }, // grip
    ],
  },
  {
    id: 'rogue',
    name: 'Rogue',
    proportions: { width: 0.9, height: 0.95 },
    material: 'wood',
    baseRimColour: '#2f6b3a',
    seed: 23,
    parts: [
      ...base(0.33),
      { shape: 'cylinder', size: [0.1, 0.21, 0.56], pos: [0, 0.36, -0.01], tone: 'body', segments: 7 }, // cloak
      { shape: 'cone', size: [0.135, 0.3], pos: [0, 0.76, -0.02], rot: [-12, 0, 0], tone: 'body', segments: 6 }, // pointed hood
      { shape: 'sphere', size: [0.075], pos: [0, 0.67, 0.045], tone: 'dark', segments: 5 }, // shadowed face
      { shape: 'box', size: [0.024, 0.2, 0.012], pos: [-0.15, 0.36, 0.1], rot: [0, 0, 35], tone: 'light' }, // dagger left
      { shape: 'box', size: [0.024, 0.2, 0.012], pos: [0.15, 0.36, 0.1], rot: [0, 0, -35], tone: 'light' }, // dagger right
      { shape: 'box', size: [0.06, 0.02, 0.025], pos: [-0.1, 0.28, 0.1], rot: [0, 0, 35], tone: 'dark' }, // guards
      { shape: 'box', size: [0.06, 0.02, 0.025], pos: [0.1, 0.28, 0.1], rot: [0, 0, -35], tone: 'dark' },
      { shape: 'box', size: [0.3, 0.03, 0.2], pos: [0, 0.3, 0], tone: 'accent' }, // belt
    ],
  },
  {
    id: 'mage',
    name: 'Mage',
    proportions: { width: 0.95, height: 1.05 },
    material: 'wood',
    baseRimColour: '#2d4e9a',
    seed: 37,
    parts: [
      ...base(0.34),
      { shape: 'cylinder', size: [0.11, 0.24, 0.52], pos: [0, 0.34, 0], tone: 'body', segments: 7 }, // robe
      { shape: 'sphere', size: [0.095], pos: [0, 0.65, 0], tone: 'light', segments: 6 }, // head
      { shape: 'cone', size: [0.07, 0.2], pos: [0, 0.52, 0.07], rot: [180, 0, 0], tone: 'light', segments: 5 }, // beard
      { shape: 'cylinder', size: [0.2, 0.2, 0.025], pos: [0, 0.71, 0], tone: 'accent', segments: 8 }, // hat brim
      { shape: 'cone', size: [0.14, 0.44], pos: [0.02, 0.93, -0.01], rot: [0, 0, -10], tone: 'accent', segments: 6 }, // tall bent hat
      { shape: 'cylinder', size: [0.018, 0.02, 0.98], pos: [0.25, 0.57, 0.04], tone: 'dark', segments: 5 }, // staff
      { shape: 'sphere', size: [0.055], pos: [0.25, 1.08, 0.04], tone: 'light', segments: 5 }, // staff orb
    ],
  },
  {
    id: 'brute',
    name: 'Brute',
    proportions: { width: 1.15, height: 0.9 },
    material: 'wood',
    baseRimColour: '#b07a1e',
    seed: 41,
    parts: [
      ...base(0.38),
      { shape: 'cylinder', size: [0.26, 0.2, 0.42], pos: [0, 0.29, 0], tone: 'body', segments: 7 }, // barrel body
      { shape: 'box', size: [0.6, 0.14, 0.26], pos: [0, 0.5, 0], tone: 'body' }, // huge shoulders
      { shape: 'sphere', size: [0.09], pos: [0, 0.6, 0.05], tone: 'light', segments: 5 }, // small hunched head
      { shape: 'cone', size: [0.03, 0.08], pos: [-0.08, 0.68, 0.05], rot: [0, 0, 30], tone: 'light', segments: 4 }, // horns
      { shape: 'cone', size: [0.03, 0.08], pos: [0.08, 0.68, 0.05], rot: [0, 0, -30], tone: 'light', segments: 4 },
      { shape: 'cylinder', size: [0.026, 0.026, 0.8], pos: [0.33, 0.48, 0.05], rot: [0, 0, -12], tone: 'dark', segments: 5 }, // axe handle
      { shape: 'box', size: [0.26, 0.22, 0.035], pos: [0.27, 0.8, 0.05], rot: [0, 0, -12], tone: 'light' }, // big axe head
      { shape: 'box', size: [0.5, 0.05, 0.3], pos: [0, 0.2, 0], tone: 'accent' }, // belt
    ],
  },
];

export const heroDefinition = (id) => HERO_DEFINITIONS.find((h) => h.id === id) ?? null;

// The definition to draw for a hero id; unknown ids (e.g. the state default 'default') use the first hero.
export const resolveHero = (id) => heroDefinition(id) ?? HERO_DEFINITIONS[0];

const SIZE_LENGTH = { cylinder: 3, cone: 2, sphere: 1, box: 3 };
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

// -> list of problems (empty = valid).
export function validateHeroDefinition(def) {
  const errors = [];
  if (!def || typeof def.id !== 'string' || !def.id) errors.push('missing id');
  if (typeof def?.name !== 'string' || !def.name) errors.push('missing name');
  if (!/^#[0-9a-f]{6}$/i.test(def?.baseRimColour ?? '')) errors.push('baseRimColour must be #rrggbb');
  if (!['wood', 'metal'].includes(def?.material)) errors.push('material must be wood or metal');
  if (!Number.isInteger(def?.seed)) errors.push('seed must be an integer');
  if (!(def?.proportions?.width > 0 && def?.proportions?.height > 0)) errors.push('proportions need width and height > 0');
  if (!Array.isArray(def?.parts) || def.parts.length < 4) errors.push('needs at least 4 parts');
  (def?.parts ?? []).forEach((p, i) => {
    if (!HERO_PART_SHAPES.includes(p.shape)) errors.push(`part ${i}: unknown shape ${p.shape}`);
    else if (!Array.isArray(p.size) || p.size.length !== SIZE_LENGTH[p.shape] || !p.size.every((v) => v > 0)) errors.push(`part ${i}: bad size`);
    if (!isVec3(p.pos)) errors.push(`part ${i}: bad pos`);
    if (p.rot !== undefined && !isVec3(p.rot)) errors.push(`part ${i}: bad rot`);
    if (!HERO_TONES.includes(p.tone)) errors.push(`part ${i}: unknown tone ${p.tone}`);
  });
  return errors;
}

// Rough silhouette numbers (normalised units) for the distinctness test: height, width, part signature.
export function heroSilhouette(def) {
  let top = 0, half = 0;
  for (const p of def.parts) {
    const r = p.shape === 'box' ? Math.max(p.size[0], p.size[2]) / 2 : p.size[0];
    const h = p.shape === 'sphere' ? p.size[0] : p.shape === 'cone' ? p.size[1] / 2 : p.size[1] / 2;
    top = Math.max(top, p.pos[1] + (p.shape === 'cylinder' ? p.size[2] / 2 : h));
    half = Math.max(half, Math.abs(p.pos[0]) + r);
  }
  return {
    height: top * def.proportions.height,
    width: half * 2 * def.proportions.width,
    signature: def.parts.map((p) => p.shape).sort().join(','),
  };
}
