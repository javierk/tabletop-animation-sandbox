import * as THREE from 'three';

// Texture cache with ownership. Every texture it hands out is marked
// `userData.managed = true`, so other code (Card, Table) knows NOT to dispose it.
//
// Two ways to get a texture:
//  - getTexture(key, factory): sync, pinned for the app's lifetime (procedural art).
//  - loadTexture(source, opts): async (URL string, File or Blob), reference counted.
//    Call acquire-style: each successful load adds one reference; release(key) removes
//    one and disposes the GPU texture at zero. Pinned entries are never released.

const DEFAULT_FILTER = { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 };

export function applyTextureSettings(tex, { colorSpace = THREE.SRGBColorSpace, filter = DEFAULT_FILTER } = {}) {
  tex.colorSpace = colorSpace;
  tex.minFilter = filter.minFilter ?? DEFAULT_FILTER.minFilter;
  tex.magFilter = filter.magFilter ?? DEFAULT_FILTER.magFilter;
  tex.anisotropy = filter.anisotropy ?? DEFAULT_FILTER.anisotropy;
  tex.generateMipmaps = tex.minFilter !== THREE.NearestFilter && tex.minFilter !== THREE.LinearFilter;
  tex.needsUpdate = true;
}

// Default image loader: resolves to a THREE.Texture. Tests inject a fake one.
function defaultLoadImage(url) {
  return new Promise((resolve, reject) => new THREE.TextureLoader().load(url, resolve, undefined, reject));
}

export class AssetManager {
  // loadImage(url) -> Promise<texture>; createObjectURL/revokeObjectURL are injectable for Node tests.
  constructor({ loadImage = defaultLoadImage, createObjectURL, revokeObjectURL } = {}) {
    this.entries = new Map(); // key -> { texture, refs, pinned }
    this.pending = new Map(); // key -> Promise (so two loads of one key share one request)
    this.latest = new Map(); // slot -> request number (latest request wins)
    this._counter = 0;
    this._loadImage = loadImage;
    this._createObjectURL = createObjectURL ?? ((b) => URL.createObjectURL(b));
    this._revokeObjectURL = revokeObjectURL ?? ((u) => URL.revokeObjectURL(u));
  }

  // Back-compat sync API used by the procedural cards.
  getTexture(key, factory) {
    let e = this.entries.get(key);
    if (!e) {
      const texture = factory();
      texture.userData.managed = true;
      e = { texture, refs: 0, pinned: true };
      this.entries.set(key, e);
    }
    return e.texture;
  }

  // Stable cache key for a source: URLs by address, files by name+size+date.
  static keyFor(source) {
    if (typeof source === 'string') return `url:${source}`;
    return `file:${source.name ?? 'blob'}:${source.size}:${source.lastModified ?? 0}`;
  }

  // Load an image. `slot` names what the texture is for (e.g. "card:3:front"): if a newer
  // request for the same slot starts, the older one resolves with { superseded: true } and
  // its texture reference is released, so a slow load can never overwrite a newer choice.
  // Never rejects: failures resolve { error }, and the caller keeps its procedural art.
  // Success: { key, texture }. The caller owns one reference and must release(key) later.
  async loadTexture(source, { slot = null, colorSpace, filter } = {}) {
    const ticket = ++this._counter;
    if (slot !== null) this.latest.set(slot, ticket);
    const key = AssetManager.keyFor(source);
    try {
      const texture = await this._fetch(key, source, { colorSpace, filter });
      if (slot !== null && this.latest.get(slot) !== ticket) {
        this.release(key);
        return { superseded: true };
      }
      return { key, texture };
    } catch (error) {
      return { error };
    }
  }

  async _fetch(key, source, settings) {
    let e = this.entries.get(key);
    if (!e) {
      if (!this.pending.has(key)) {
        const url = typeof source === 'string' ? source : this._createObjectURL(source);
        const p = this._loadImage(url)
          .then((texture) => {
            applyTextureSettings(texture, settings);
            texture.userData.managed = true;
            this.entries.set(key, { texture, refs: 0, pinned: false });
          })
          .finally(() => {
            this.pending.delete(key);
            if (typeof source !== 'string') this._revokeObjectURL(url); // decoded already
          });
        this.pending.set(key, p);
      }
      await this.pending.get(key);
      e = this.entries.get(key);
    }
    e.refs++;
    return e.texture;
  }

  // Re-apply filter settings (used by filtering presets later). Does not change refs.
  setFilter(key, filter) {
    const e = this.entries.get(key);
    if (e) applyTextureSettings(e.texture, { colorSpace: e.texture.colorSpace, filter });
  }

  // Drop one reference; dispose the texture at zero. Pinned/unknown keys are ignored.
  release(key) {
    const e = this.entries.get(key);
    if (!e || e.pinned || e.refs === 0) return;
    if (--e.refs === 0) {
      e.texture.dispose();
      this.entries.delete(key);
    }
  }

  refCount(key) {
    return this.entries.get(key)?.refs ?? 0;
  }

  get size() {
    return this.entries.size;
  }

  dispose() {
    for (const e of this.entries.values()) e.texture.dispose();
    this.entries.clear();
    this.pending.clear();
    this.latest.clear();
  }
}
