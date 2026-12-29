import { Card } from './Card.js';
import { CARD_SPECS, createFrontTexture, createBackTexture } from '../materials/CardTextures.js';

// Builds the 44 placeholder cards. To use final artwork, replace the texture
// factories below with images loaded through the AssetManager.
export function createPlaceholderCards(assets, resources, config) {
  const back = assets.getTexture('card-back', createBackTexture);
  return CARD_SPECS.map((spec) => new Card({
    id: spec.id,
    label: spec.label,
    frontTexture: assets.getTexture(`card-front-${spec.id}`, () => createFrontTexture(spec)),
    backTexture: back,
    resources,
    config,
  }));
}
