import { CardState } from '../objects/cardStates.js';
import { cascadeShuffle, sidePileShuffle, riffleShuffle, createCombinedShuffle } from './ShuffleStrategies.js';

// Runs a shuffle strategy on a Deck. Only one shuffle runs at a time ('shuffle' owner key).
// The strategy interface (what a style must implement) is documented in ShuffleStrategies.js.
export class ShuffleAnimations {
  constructor({ manager, animation, cards }) {
    this.manager = manager;
    this.animation = animation; // runtime config.animation
    this.cards = cards;         // runtime config.cards
    this.strategies = {
      [cascadeShuffle.name]: cascadeShuffle,
      [sidePileShuffle.name]: sidePileShuffle,
      [riffleShuffle.name]: riffleShuffle,
    };
    this.strategies.combined = createCombinedShuffle(this.strategies);
  }

  get isRunning() { return this.manager.isRunning('shuffle'); }

  get strategyNames() { return Object.keys(this.strategies); }

  // Shuffles the deck's logical order immediately (Fisher-Yates), then animates the stack
  // into that order. Resolves true when finished, false when refused or cancelled.
  // A refused call (already shuffling, a deck card still moving, fewer than 2 cards,
  // unknown strategy) changes nothing.
  shuffle(deck, { strategy = this.animation.shuffle.strategy, rng = Math.random } = {}) {
    const impl = this.strategies[strategy];
    if (!impl || this.isRunning || deck.size < 2) return Promise.resolve(false);
    if (deck.cards.some((c) => c.state !== CardState.IDLE && c.state !== CardState.HOVERED)) {
      return Promise.resolve(false);
    }

    const oldOrder = [...deck.cards];
    for (const card of oldOrder) {
      // A hovered card is lifted and scaled: put it flat on the stack first (its home
      // is still the old one here) so the packets start from a clean pose.
      this.manager.cancel(`${card.id}:hover`);
      if (card.state === CardState.HOVERED) card.snapToHome();
      card.setState(CardState.ANIMATING);
      card.interactable = false;
    }
    // Where every card is right now: the first pass starts from here.
    const resting = new Map(oldOrder.map((c) => [c, c.root.position.clone()]));
    deck.shuffle(rng);          // logical order changes now ...
    deck.layout(false);         // ... so every card.home is already its final pose
    const newOrder = [...deck.cards];
    for (const card of oldOrder) card.interactable = false; // layout() re-flagged the top card

    const settings = this.animation.shuffle;
    return this.manager.run('shuffle', (tl) => {
      impl.build(tl, {
        oldOrder, newOrder, rng, settings,
        config: settings[impl.name], // 'combined' reads ctx.settings instead
        cardsConfig: this.cards,
        at: 0,
        from: (card) => resting.get(card),
      });
      tl.call(() => {
        for (const card of oldOrder) {
          card.snapToHome(); // exact final pose, removes float drift
          card.setState(CardState.IDLE);
        }
        deck.layout(false); // only the top card becomes interactable again
      });
    });
  }
}
