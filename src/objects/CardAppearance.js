// Appearance only: which picture is on which card side. Never touches geometry, transforms,
// animation or physics. Pictures come from AssetManager (which owns the textures); this class
// owns one reference per card side and releases it when the picture is replaced or removed.
//
// Fit modes (art ratio vs card ratio):
//   stretch  image is squeezed onto the whole face
//   cover    image fills the face, the overflow is cropped (centered)
//   contain  whole image visible, uncovered parts show the card body (shader discards them)
import { FILTER_PRESETS, applyFilterPreset } from '../core/filterPresets.js';
import { refOf } from '../assets/sourceRefs.js';

export const FIT_MODES = ['contain', 'cover', 'stretch'];

// Pure math, Node-testable: returns { repeat: [x, y], offset: [x, y] } for a texture.
export function fitTransform(mode, imageRatio, cardRatio) {
  let rx = 1, ry = 1;
  if (mode === 'cover') {
    if (imageRatio > cardRatio) rx = cardRatio / imageRatio; else ry = imageRatio / cardRatio;
  } else if (mode === 'contain') {
    if (imageRatio > cardRatio) ry = imageRatio / cardRatio; else rx = cardRatio / imageRatio;
  }
  return { repeat: [rx, ry], offset: [(1 - rx) / 2, (1 - ry) / 2] };
}

export class CardAppearance {
  constructor({ assets, cards, getDeckCards, cardConfig }) {
    this.assets = assets;
    this.cards = cards;
    this.getDeckCards = getDeckCards; // () => cards currently in the deck
    this.cardConfig = cardConfig; // for the card width/height ratio
    this.fit = 'cover';
    this.held = new Map(); // `${cardId}:${side}` -> asset key this class holds a reference to
    this.defaultBack = null; // source used for cards added later (informational for now)
    this.filterPreset = 'illustrated';
    this.sources = new Map(); // `${cardId}:${side}` -> source that is showing (persistence derives refs from it)
    this.edges = new Map(); // cardId -> edge settings (persistence)
    this.onChange = () => {}; // called after any change worth saving
  }

  // 'illustrated' | 'pixel'. Applies to imported card art only. Resolves false for an unknown name.
  setFilterPreset(name) {
    const ok = applyFilterPreset(this, name, new Set(this.held.values()));
    if (ok) this.onChange();
    return ok;
  }

  setEdge(card, opts) {
    if (!card) return false;
    card.setEdge(opts);
    this.edges.set(card.id, { ...this.edges.get(card.id), ...opts });
    this.onChange();
    return true;
  }

  // Reverts every side showing the picture `ref` ('asset:<id>') to procedural art.
  clearAsset(ref) {
    for (const [k, src] of [...this.sources]) {
      if (refOf(src) !== ref) continue;
      const [id, side] = k.split(':');
      this.clearFace(this.cards.find((c) => c.id === id), side);
    }
  }

  get cardRatio() { return this.cardConfig.width / this.cardConfig.height; }

  _applyFit(texture) {
    const img = texture.image;
    if (!img || !img.width || !img.height) return;
    const { repeat, offset } = fitTransform(this.fit, img.width / img.height, this.cardRatio);
    texture.repeat.set(...repeat);
    texture.offset.set(...offset);
  }

  // Load `source` (URL, File or Blob) and show it on one side of one card.
  // Resolves true when it is showing. false = failed (card keeps what it had), or a newer
  // request for the same card side won. A card id that does not exist resolves false.
  async setFace(card, side, source) {
    if (!card || (side !== 'front' && side !== 'back')) return false;
    const result = await this.assets.loadTexture(source, { slot: `card:${card.id}:${side}` });
    if (result.superseded) return false;
    if (result.error) {
      console.warn(`[CardAppearance] could not load art for ${card.id} ${side}:`, result.error?.message ?? 'image failed to load');
      return false;
    }
    this.assets.setFilter(result.key, FILTER_PRESETS[this.filterPreset]);
    this._applyFit(result.texture);
    card.setFaceMap(side, result.texture);
    this._swapHeld(card, side, result.key);
    this.sources.set(`${card.id}:${side}`, source);
    this.onChange();
    return true;
  }

  // Back to the procedural art for one side (releases the picture). Also cancels a load in flight.
  clearFace(card, side) {
    if (!card) return false;
    this.assets.latest.set(`card:${card.id}:${side}`, -1); // any pending load for this side loses
    card.setFaceMap(side, null);
    this._swapHeld(card, side, null);
    this.sources.delete(`${card.id}:${side}`);
    this.onChange();
    return true;
  }

  _swapHeld(card, side, newKey) {
    const k = `${card.id}:${side}`;
    const old = this.held.get(k);
    if (newKey) this.held.set(k, newKey); else this.held.delete(k);
    if (old) this.assets.release(old); // after the swap, so the old texture is never in use when freed
  }

  async _many(cards, side, source) {
    const results = await Promise.all(cards.map((c) => this.setFace(c, side, source)));
    return results.filter(Boolean).length; // how many cards now show it
  }

  setBacks(cards, source) { return this._many(cards, 'back', source); }
  setAllBacks(source) { this.defaultBack = source; return this._many(this.cards, 'back', source); }
  setDeckBack(source) { return this._many(this.getDeckCards(), 'back', source); }

  clearAllBacks() {
    this.defaultBack = null;
    this.cards.forEach((c) => this.clearFace(c, 'back'));
  }

  // Change the fit mode and re-fit every picture that is currently shown.
  setFit(mode) {
    if (!FIT_MODES.includes(mode)) return false;
    this.fit = mode;
    this.onChange();
    for (const card of this.cards) {
      for (const side of ['front', 'back']) {
        const mat = side === 'front' ? card.frontMaterial : card.backMaterial;
        if (this.held.has(`${card.id}:${side}`)) this._applyFit(mat.map);
      }
    }
    return true;
  }

  // Back to fully procedural cards (releases every picture, resets edges). Safe to call twice.
  restoreDefaults() {
    for (const card of this.cards) {
      this.clearFace(card, 'front');
      this.clearFace(card, 'back');
      card.resetEdge();
    }
    this.edges.clear();
    this.defaultBack = null;
    this.onChange();
  }

  dispose() {
    this.restoreDefaults();
  }
}
