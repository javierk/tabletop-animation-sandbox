import * as THREE from 'three';
import { buildCarvedMaps, blankMask, drawBuiltInIcon, maskFromImage } from '../tabletop/relicIcons.js';
import { METAL_PRESETS } from '../tabletop/relicDefinitions.js';
import { seedFor } from '../tabletop/variation.js';

const HIGHLIGHT = new THREE.Color('#ffb454'); // same glow colour as the cards

// Builds and caches relic token materials: [side, face] per relic. The side/back uses a blank mask (no icon).
// Textures are made once per relic and look; clear() frees everything (on a config change or dispose).
// Tokens clone what they get (for their own hover glow); the clones share these textures.
export class RelicMaterialLibrary {
  constructor({ envMap = null } = {}) {
    this.envMap = envMap;
    this.cache = new Map(); // key -> material
  }

  // look: resolveRelicLook() result; cfg: config.tabletop.relics; icon: { image } (imported) or null (built-in).
  materialsFor(relicId, look, cfg, { image = null, imageKey = '', amount = 0.5, baseSeed = 1 } = {}) {
    const metal = look.material === 'metal';
    const preset = METAL_PRESETS[look.metalPreset];
    const fam = metal ? cfg.metal : cfg.wood;
    const opts = {
      family: metal ? 'metal' : 'wood',
      color: look.color ?? (metal ? preset.color : cfg.wood.color),
      patina: preset.patina,
      grime: metal ? fam.patina : fam.grime,
      wear: fam.wear,
      roughness: fam.roughness,
      iconGrime: cfg.icon.grime,
      seed: seedFor(relicId, baseSeed),
    };
    const sideKey = JSON.stringify(['side', opts.family, opts.color, opts.patina, opts.grime, opts.wear, opts.roughness]);
    const faceKey = JSON.stringify(['face', relicId, opts, imageKey, amount, cfg.icon.wobble, cfg.icon.depth]);
    const side = this._get(sideKey, () => this._make(blankMask(), { ...opts, seed: 7 }, metal, cfg));
    const face = this._get(faceKey, () => {
      const mask = image
        ? maskFromImage(image, { wobble: cfg.icon.wobble, seed: opts.seed })
        : drawBuiltInIcon(look.icon ?? relicId, { seed: opts.seed, amount });
      return this._make(mask, opts, metal, cfg);
    });
    return [side, face];
  }

  _get(key, build) {
    if (!this.cache.has(key)) this.cache.set(key, build());
    return this.cache.get(key);
  }

  _make(mask, opts, metal, cfg) {
    const maps = buildCarvedMaps(mask, opts);
    const tex = (canvas, srgb) => {
      const t = new THREE.CanvasTexture(canvas);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    return new THREE.MeshStandardMaterial({
      map: tex(maps.color, true),
      bumpMap: tex(maps.bump, false),
      bumpScale: 1.6 * cfg.icon.depth,
      roughnessMap: tex(maps.roughness, false),
      roughness: 1, // the map holds the real values
      metalness: metal ? 1 : 0,
      envMap: metal ? this.envMap : null,
      envMapIntensity: metal ? 1 : 0,
      emissive: HIGHLIGHT,
      emissiveIntensity: 0,
    });
  }

  get size() { return this.cache.size; }

  clear() {
    for (const m of this.cache.values()) {
      m.map?.dispose();
      m.bumpMap?.dispose();
      m.roughnessMap?.dispose();
      m.dispose();
    }
    this.cache.clear();
  }
}
