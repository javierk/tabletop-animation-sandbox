// Appearance only: which picture is on which face value of the D6. Never touches geometry, the
// collider, throwing or result reading. Faces are addressed by VALUE (1-6) and resolved to a
// material through the face normal (diceFaces.js), never by material index.
//
// All dice share one set of materials, so a face picture shows on every die (a skin is global).
// Pictures come from AssetManager, which owns the textures; this class holds one reference per face.
import { D6_FACES } from './diceFaces.js';

export const DEFAULT_SYMBOL = { rotation: 0, scale: 1, offsetX: 0, offsetY: 0 };

// Pure math, Node-testable. rotation in degrees, scale 1 = symbol fills the face (2 = twice as big,
// 0.5 = half size), offset in face widths (+x right, +y up). Transform is around the face centre.
export function symbolTransform({ rotation = 0, scale = 1, offsetX = 0, offsetY = 0 } = {}) {
  const s = scale > 0 ? scale : 1;
  return { rotation: (rotation * Math.PI) / 180, repeat: [1 / s, 1 / s], offset: [-offsetX / s, -offsetY / s] };
}

const INSPECTOR_TINTS = [0xff0000, 0xffa500, 0xffff00, 0x00ff00, 0x00aaff, 0xaa00ff]; // by value 1..6

import { FILTER_PRESETS, applyFilterPreset } from '../core/filterPresets.js';
import { refOf } from '../assets/sourceRefs.js';

export class DiceAppearance {
  constructor({ assets, resources }) {
    this.assets = assets;
    this.resources = resources;
    this.held = new Map(); // value -> asset key this class holds a reference to
    this.symbols = new Map(); // value -> symbol transform settings
    this.inspector = false;
    this.filterPreset = 'illustrated';
    this.sources = new Map(); // value -> source that is showing (persistence derives refs from it)
    this.onChange = () => {}; // called after any change worth saving
  }

  // 'illustrated' | 'pixel'. Applies to imported dice art only. Resolves false for an unknown name.
  setFilterPreset(name) {
    const ok = applyFilterPreset(this, name, new Set(this.held.values()));
    if (ok) this.onChange();
    return ok;
  }

  // Reverts every face showing the picture `ref` ('asset:<id>') to procedural art.
  clearAsset(ref) {
    for (const [value, src] of [...this.sources]) if (refOf(src) === ref) this.clearFace(value);
  }

  _valid(value) { return D6_FACES.some((f) => f.value === value); }

  _applyTransform(value) {
    const tex = this.resources.faceMaterial(value).map;
    if (!tex) return;
    const t = symbolTransform(this.symbols.get(value));
    tex.center.set(0.5, 0.5);
    tex.rotation = t.rotation;
    tex.repeat.set(...t.repeat);
    tex.offset.set(...t.offset);
  }

  // Show `source` (URL, File or Blob) on the face with this value. Resolves true when showing;
  // false = unknown value, failed load (face keeps what it had) or a newer request won.
  async setFace(value, source) {
    if (!this._valid(value)) return false;
    const result = await this.assets.loadTexture(source, { slot: `dice:face:${value}` });
    if (result.superseded) return false;
    if (result.error) {
      console.warn(`[DiceAppearance] could not load art for face ${value}:`, result.error?.message ?? 'image failed to load');
      return false;
    }
    this.assets.setFilter(result.key, FILTER_PRESETS[this.filterPreset]);
    const mat = this.resources.faceMaterial(value);
    const hadMap = !!mat.map;
    mat.map = result.texture;
    if (!hadMap) mat.needsUpdate = true; // USE_MAP changes, shader must be rebuilt once
    this._applyTransform(value);
    this.resources.pipMaterial(value).visible = false; // the picture replaces the procedural pips
    this._swapHeld(value, result.key);
    this.sources.set(value, source);
    this.onChange();
    return true;
  }

  // Procedural face again (pips back). Also cancels a load in flight for that face.
  clearFace(value) {
    if (!this._valid(value)) return false;
    this.assets.latest.set(`dice:face:${value}`, -1);
    const mat = this.resources.faceMaterial(value);
    if (mat.map) { mat.map = null; mat.needsUpdate = true; }
    this.resources.pipMaterial(value).visible = true;
    this._swapHeld(value, null);
    this.sources.delete(value);
    this.onChange();
    return true;
  }

  // { rotation (deg), scale, offsetX, offsetY }: any subset. Works before a picture exists too.
  setSymbolTransform(value, partial) {
    if (!this._valid(value)) return false;
    this.symbols.set(value, { ...DEFAULT_SYMBOL, ...this.symbols.get(value), ...partial });
    this._applyTransform(value);
    this.onChange();
    return true;
  }

  // { 1: src, 2: src, ... }: faces missing from the map are left alone. Resolves how many are showing.
  async setSkin(sources) {
    const entries = Object.entries(sources ?? {}).map(([v, src]) => [Number(v), src]);
    const results = await Promise.all(entries.map(([v, src]) => this.setFace(v, src)));
    return results.filter(Boolean).length;
  }

  _swapHeld(value, newKey) {
    const old = this.held.get(value);
    if (newKey) this.held.set(value, newKey); else this.held.delete(value);
    if (old) this.assets.release(old); // after the swap, so the old texture is never in use when freed
  }

  // Dev aid: tint each face (1 red, 2 orange, 3 yellow, 4 green, 5 blue, 6 purple) so the
  // value-to-face mapping can be checked by eye. Uses emissive, so art and body colour stay.
  setInspector(on) {
    this.inspector = !!on;
    for (const { value } of D6_FACES) {
      const mat = this.resources.faceMaterial(value);
      mat.emissive.set(this.inspector ? INSPECTOR_TINTS[value - 1] : 0x000000);
      mat.emissiveIntensity = this.inspector ? 0.35 : 1;
    }
  }

  // Dev aid: one row per value with its normal, material slot and whether art is showing.
  describeFaces() {
    return D6_FACES.map(({ value, normal }) => ({
      value,
      normal,
      hasArt: this.held.has(value),
      symbol: { ...DEFAULT_SYMBOL, ...this.symbols.get(value) },
    })).sort((a, b) => a.value - b.value);
  }

  // Back to procedural dice (releases every picture, resets symbols and inspector). Safe to call twice.
  restoreDefaults() {
    for (const { value } of D6_FACES) this.clearFace(value);
    this.symbols.clear();
    this.setInspector(false);
    this.onChange();
  }

  dispose() {
    this.restoreDefaults();
  }
}
