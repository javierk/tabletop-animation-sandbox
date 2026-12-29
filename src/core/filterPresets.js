import * as THREE from 'three';

// Texture filtering presets for IMPORTED art (procedural art is left alone).
//   illustrated  smooth: mipmaps + linear + anisotropy, good for painted art at any size
//   pixel        crisp: nearest, no mipmaps, so pixel-art keeps hard edges
export const FILTER_PRESETS = {
  illustrated: { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 },
  pixel: { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, anisotropy: 1 },
};

export const FILTER_PRESET_NAMES = Object.keys(FILTER_PRESETS);

// Shared by Card/Dice/TableAppearance: one preset per category, re-applied to the textures it holds.
export function applyFilterPreset(owner, name, heldKeys) {
  if (!FILTER_PRESETS[name]) return false;
  owner.filterPreset = name;
  for (const key of heldKeys) owner.assets.setFilter(key, FILTER_PRESETS[name]);
  return true;
}
