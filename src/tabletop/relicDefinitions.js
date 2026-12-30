// Relic definitions (data only). iconAssetId: an imported image ('asset:<id>') or null for the built-in icon.
// icon: which built-in placeholder is drawn when there is no imported image (see relicIcons.js).
// material: 'wood' | 'metal'; materialOverrides: optional { color, metalPreset, roughness }.
export const RELIC_DEFINITIONS = [
  { id: 'spiral-charm', name: 'Spiral Charm', description: 'A whorl cut deep into old oak. It never stops turning in the mind.', icon: 'spiral', iconAssetId: null, material: 'wood', materialOverrides: {} },
  { id: 'rune-stone', name: 'Rune Stone', description: 'A rune nobody can read, yet everyone recognises.', icon: 'rune', iconAssetId: null, material: 'metal', materialOverrides: { metalPreset: 'iron' } },
  { id: 'elder-tree', name: 'Elder Tree', description: 'Roots below, branches above, and the bearer in between.', icon: 'tree', iconAssetId: null, material: 'wood', materialOverrides: {} },
  { id: 'river-fish', name: 'River Fish', description: 'Swims against the current of fate.', icon: 'fish', iconAssetId: null, material: 'wood', materialOverrides: { color: '#6f5236' } },
  { id: 'broken-blade', name: 'Broken Blade', description: 'Half a sword still cuts.', icon: 'sword', iconAssetId: null, material: 'metal', materialOverrides: { metalPreset: 'iron' } },
  { id: 'watching-eye', name: 'Watching Eye', description: 'It sees the room before you enter it.', icon: 'eye', iconAssetId: null, material: 'metal', materialOverrides: { metalPreset: 'brass' } },
  { id: 'grinning-skull', name: 'Grinning Skull', description: 'Death laughs; so should you.', icon: 'skull', iconAssetId: null, material: 'wood', materialOverrides: { color: '#5e4430' } },
  { id: 'pale-moon', name: 'Pale Moon', description: 'Light for the long nights between rooms.', icon: 'moon', iconAssetId: null, material: 'metal', materialOverrides: { metalPreset: 'bronze' } },
  { id: 'iron-key', name: 'Iron Key', description: 'Opens one door. Nobody knows which.', icon: 'key', iconAssetId: null, material: 'metal', materialOverrides: { metalPreset: 'brass' } },
];

export const relicDefinition = (id) => RELIC_DEFINITIONS.find((d) => d.id === id) ?? null;

// Metal colour presets: base colour + patina (in recesses) colour.
export const METAL_PRESETS = {
  bronze: { color: '#b07a45', patina: '#3f6b55' },
  brass: { color: '#c9a252', patina: '#5a5a2e' },
  iron: { color: '#8c8c8a', patina: '#4a3020' },
};

// The material family and look for one relic, after the global mode. Unknown ids (e.g. typed in the debug panel)
// get a plain wood token with a seeded built-in icon.
export function resolveRelicLook(relicId, config, userOverride = {}) {
  const def = relicDefinition(relicId);
  const overrides = { ...(def?.materialOverrides ?? {}), ...userOverride };
  const own = userOverride.material ?? def?.material ?? 'wood';
  const material = config.materialMode === 'wood' || config.materialMode === 'metal' ? config.materialMode : own;
  const metalPreset = METAL_PRESETS[overrides.metalPreset] ? overrides.metalPreset : (METAL_PRESETS[config.metalPreset] ? config.metalPreset : 'bronze');
  return { material, metalPreset, color: overrides.color ?? null, icon: def?.icon ?? null };
}
