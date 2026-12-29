import { mulberry32, DEG } from '../utils/math.js';
import { CardState } from './cardStates.js';

// Face-up pile of discarded cards (index 0 = bottom, last = top).
// Like Deck, it only owns order and home transforms; CardAnimations/DeckAnimations move the cards.
export class DiscardPile {
  constructor(config) {
    this.config = config; // runtime config.cards
    this.cards = [];
    this.jitter = new Map();
    this.rand = mulberry32(11);
  }

  get size() { return this.cards.length; }
  has(card) { return this.cards.includes(card); }

  add(card) {
    if (this.has(card)) return false;
    if (!this.jitter.has(card)) {
      this.jitter.set(card, { x: this.rand() * 2 - 1, z: this.rand() * 2 - 1, yaw: this.rand() * 2 - 1 });
    }
    this.cards.push(card);
    return true;
  }

  remove(card) {
    const i = this.cards.indexOf(card);
    if (i === -1) return false;
    this.cards.splice(i, 1);
    return true;
  }

  clear() { this.cards = []; }

  // Recompute every pile card's home transform; snap = true moves resting cards there.
  layout(snap = false) {
    const { discard, card: cardCfg } = this.config;
    this.cards.forEach((card, i) => {
      const j = this.jitter.get(card);
      card.home.position.set(
        discard.x + j.x * discard.misalignment,
        cardCfg.tableClearance + cardCfg.thickness / 2 + i * discard.separation,
        discard.z + j.z * discard.misalignment,
      );
      card.home.yaw = j.yaw * discard.rotationJitter * DEG;
      card.interactable = false; // discarded cards are out of play until returned
      const atRest = card.state === CardState.IDLE || card.state === CardState.HOVERED;
      if (snap && atRest) card.snapToHome();
    });
  }
}
