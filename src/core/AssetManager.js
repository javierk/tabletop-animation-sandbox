// Texture cache keyed by name. Procedural textures and (later) loaded
// images both go through here so they are created once and disposed once.
export class AssetManager {
  constructor() {
    this.textures = new Map();
  }

  getTexture(key, factory) {
    if (!this.textures.has(key)) this.textures.set(key, factory());
    return this.textures.get(key);
  }

  dispose() {
    for (const tex of this.textures.values()) tex.dispose();
    this.textures.clear();
  }
}
