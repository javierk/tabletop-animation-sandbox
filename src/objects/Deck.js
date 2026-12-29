import { mulberry32, DEG } from '../utils/math.js';
import { CardState } from './cardStates.js';

// An ordered stack of cards (index 0 = bottom, last = top).
// Logic only: these methods change order and membership. Positions are
// recomputed by layout(), so call it after any change.
export class Deck {
  constructor(scene, cards, config) {
    this.config = config; // runtime config.cards
    this.allCards = [...cards];
    this.cards = [...cards];
    // Fixed per-card random offsets, so the stack looks hand-placed but stable.
    this.jitter = new Map();
    const rand = mulberry32(7);
    for (const card of this.allCards) {
      this.jitter.set(card, { x: rand() * 2 - 1, z: rand() * 2 - 1, yaw: rand() * 2 - 1 });
      scene.add(card.root);
    }
  }

  get top() { return this.cards[this.cards.length - 1] ?? null; }
  get size() { return this.cards.length; }

  has(card) { return this.cards.includes(card); }

  remove(card) {
    const i = this.cards.indexOf(card);
    if (i === -1) return false;
    this.cards.splice(i, 1);
    return true;
  }

  // Remove and return the top card, or null when the deck is empty (state unchanged).
  draw() {
    if (this.cards.length === 0) return null;
    return this.cards.pop();
  }

  // Put a card from this deck's set back into the deck. index defaults to the top.
  // Returns false (and changes nothing) if the card belongs to another deck,
  // is already in this deck, or the index is out of range.
  add(card, index = this.cards.length) {
    if (!this.allCards.includes(card)) return false;
    if (this.has(card)) return false;
    if (!Number.isInteger(index) || index < 0 || index > this.cards.length) return false;
    this.cards.splice(index, 0, card);
    return true;
  }

  // Fisher-Yates shuffle, in place. rng returns numbers in [0, 1).
  shuffle(rng = Math.random) {
    const a = this.cards;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }

  // True when there are no duplicates and every card belongs to this deck's set.
  isValid() {
    const seen = new Set(this.cards);
    return seen.size === this.cards.length && this.cards.every((c) => this.allCards.includes(c));
  }

  // Recompute every deck card's home transform. With snap = true, cards that
  // are at rest jump there immediately. Only the top card is interactable.
  layout(snap = false) {
    const { deck, card: cardCfg } = this.config;
    this.cards.forEach((card, i) => {
      const j = this.jitter.get(card);
      card.home.position.set(
        deck.x + j.x * deck.misalignment,
        cardCfg.tableClearance + cardCfg.thickness / 2 + i * deck.separation,
        deck.z + j.z * deck.misalignment,
      );
      card.home.yaw = j.yaw * deck.rotationJitter * DEG;
      card.interactable = i === this.cards.length - 1;
      const atRest = card.state === CardState.IDLE || card.state === CardState.HOVERED;
      if (snap && atRest) card.snapToHome();
    });
  }

  // Put every card back in its original order.
  resetAll() {
    this.cards = [...this.allCards];
    for (const card of this.allCards) card.faceUp = false;
    this.layout(false);
  }
}
