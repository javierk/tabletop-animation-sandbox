import * as THREE from 'three';
import { FILTER_PRESETS, applyFilterPreset } from '../core/filterPresets.js';
import { refOf } from '../assets/sourceRefs.js';

// Appearance only: which picture covers the tabletop and how it is mapped. Never touches the
// table geometry, the physics collider, shadows or anything placed on the table.
// The procedural wood stays the default and the fallback. The picture comes from AssetManager,
// which owns the texture; this class holds one reference and releases it when replaced/removed.

const DEFAULT_TRANSFORM = { repeatX: 1, repeatY: 1, rotation: 0, scale: 1 };

// Pure math, Node-testable. `scale` zooms in (2 = the picture appears twice as big, so half
// as many tiles). Rotation is given in degrees and returned in radians.
export function tableTransform({ repeatX, repeatY, rotation, scale }) {
  const s = scale > 0 ? scale : 1;
  const rx = repeatX > 0 ? repeatX : 1;
  const ry = repeatY > 0 ? repeatY : 1;
  return { repeat: [rx / s, ry / s], rotation: (rotation * Math.PI) / 180 };
}

export class TableAppearance {
  constructor({ assets, table }) {
    this.assets = assets;
    this.table = table;
    // The procedural textures, kept so restoreDefaults() can put them back untouched.
    this.proceduralMap = table.material.map;
    this.proceduralBump = table.material.bumpMap;
    this.heldKey = null; // asset key this class holds a reference to
    this.transform = { ...DEFAULT_TRANSFORM };
    this.filterPreset = 'illustrated';
    this.source = null; // source that is showing (persistence derives a ref from it)
    this.onChange = () => {}; // called after any change worth saving
  }

  // 'illustrated' | 'pixel'. Applies to the imported table art only. Resolves false for an unknown name.
  setFilterPreset(name) {
    const ok = applyFilterPreset(this, name, this.heldKey ? [this.heldKey] : []);
    if (ok) this.onChange();
    return ok;
  }

  // Drops the picture if it is the asset `ref` ('asset:<id>'); the table goes back to procedural wood.
  clearAsset(ref) {
    if (this.source && refOf(this.source) === ref) this.restoreDefaults();
  }

  get material() { return this.table.material; }

  // Load `source` (URL, File or Blob) and show it on the table top. Resolves true when showing.
  // false = failed (table keeps what it had) or a newer request won.
  async setTexture(source) {
    const result = await this.assets.loadTexture(source, { slot: 'table:map' });
    if (result.superseded) return false;
    if (result.error) {
      console.warn('[TableAppearance] could not load table texture:', result.error?.message ?? 'image failed to load');
      return false;
    }
    const tex = result.texture;
    this.assets.setFilter(result.key, FILTER_PRESETS[this.filterPreset]);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.center.set(0.5, 0.5);
    tex.needsUpdate = true;
    this._applyTransform(tex);

    const mat = this.material;
    mat.map = tex;
    mat.bumpMap = null; // the wood grain bump would be wrong under other art
    mat.needsUpdate = true;
    if (this.table.overrides.tint === undefined) this.table.overrides.tint = '#ffffff'; // show true colours
    this.table.applyMaterialConfig();

    const old = this.heldKey;
    this.heldKey = result.key;
    if (old) this.assets.release(old); // after the swap, so the old texture is never in use when freed
    this.source = source;
    this.onChange();
    return true;
  }

  // { repeatX, repeatY, rotation (degrees), scale } (any subset). Returns false for bad input.
  setTransform(opts = {}) {
    const next = { ...this.transform };
    for (const k of Object.keys(DEFAULT_TRANSFORM)) {
      if (opts[k] === undefined) continue;
      if (!Number.isFinite(opts[k])) return false;
      next[k] = opts[k];
    }
    this.transform = next;
    if (this.heldKey) this._applyTransform(this.material.map);
    this.onChange();
    return true;
  }

  _applyTransform(tex) {
    const { repeat, rotation } = tableTransform(this.transform);
    tex.repeat.set(...repeat);
    tex.rotation = rotation;
  }

  // { tint (css colour), roughness 0..1, metalness 0..1 } (any subset). Works on procedural wood too.
  setMaterial({ tint, roughness, metalness } = {}) {
    const o = this.table.overrides;
    if (tint !== undefined) o.tint = '#' + new THREE.Color(tint).getHexString();
    if (roughness !== undefined) o.roughness = THREE.MathUtils.clamp(roughness, 0, 1);
    if (metalness !== undefined) o.metalness = THREE.MathUtils.clamp(metalness, 0, 1);
    this.table.applyMaterialConfig();
    this.onChange();
    return true;
  }

  // Back to the procedural wood and the config values. Cancels a load in flight. Safe to call twice.
  restoreDefaults() {
    this.assets.latest.set('table:map', -1);
    const mat = this.material;
    mat.map = this.proceduralMap;
    mat.bumpMap = this.proceduralBump;
    mat.needsUpdate = true;
    this.table.overrides = {};
    this.transform = { ...DEFAULT_TRANSFORM };
    this.table.applyMaterialConfig();
    if (this.heldKey) {
      this.assets.release(this.heldKey);
      this.heldKey = null;
    }
    this.source = null;
    this.onChange();
  }

  dispose() {
    this.restoreDefaults();
  }
}
