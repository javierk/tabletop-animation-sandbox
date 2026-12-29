import { AssetManager } from '../core/AssetManager.js';
import { CardResources } from '../objects/CardResources.js';
import { createPlaceholderCards } from '../objects/placeholderCards.js';
import { CardAppearance } from '../objects/CardAppearance.js';
import { Deck } from '../objects/Deck.js';
import { DiscardPile } from '../objects/DiscardPile.js';
import { DeckAnimations } from '../animations/DeckAnimations.js';
import { ShuffleAnimations } from '../animations/ShuffleAnimations.js';
import { createSlots } from '../objects/CardSlot.js';
import { CardState } from '../objects/cardStates.js';
import { AnimationManager } from '../animations/AnimationManager.js';
import { CardAnimations } from '../animations/CardAnimations.js';
import { InputManager } from '../interaction/InputManager.js';
import { RaycastManager } from '../interaction/RaycastManager.js';
import { SelectionManager } from '../interaction/SelectionManager.js';
import { InspectionControls } from '../interaction/InspectionControls.js';
import { DEG } from '../utils/math.js';
import { Dice, DiceResources } from '../objects/Dice.js';
import { DiceAppearance } from '../objects/DiceAppearance.js';
import { TableAppearance } from '../objects/TableAppearance.js';
import { DiceAnimations } from '../animations/DiceAnimations.js';

// Composes the card systems and exposes the actions the debug panel calls.
// (Milestone 5 moves these behind the public Tabletop API.)
export class SandboxController {
  constructor({ scene, engine, gameCamera, canvas, config, physics, audio, table }) {
    this.audio = audio;
    this.config = config;
    this.scene = scene;
    this.physics = physics;
    this.assets = new AssetManager();
    this.tableAppearance = new TableAppearance({ assets: this.assets, table });
    this.resources = new CardResources(config.cards.card);
    this.cards = createPlaceholderCards(this.assets, this.resources, config.cards.card);
    this.deck = new Deck(scene, this.cards, config.cards);
    this.cardAppearance = new CardAppearance({
      assets: this.assets,
      cards: this.cards,
      getDeckCards: () => this.deck.cards,
      cardConfig: config.cards.card,
    });
    this.discard = new DiscardPile(config.cards);
    // Four fixed slots (null = empty), so removing one card never shifts the others.
    // Every card is in exactly one place: deck, a slot, or the discard pile. Bookkeeping
    // changes the moment an action starts; the animation then catches the visuals up.
    this.slotCards = [null, null, null, null];

    this.animationManager = new AnimationManager();
    this.animations = new CardAnimations({
      manager: this.animationManager,
      animation: config.animation,
      cards: config.cards,
      getCamera: () => gameCamera.baseRef, // base pose: inspected cards ignore the parallax offset
    });
    this.deckAnimations = new DeckAnimations({
      manager: this.animationManager,
      animation: config.animation,
      cards: config.cards,
    });
    this.shuffleAnimations = new ShuffleAnimations({
      manager: this.animationManager,
      animation: config.animation,
      cards: config.cards,
    });

    // Dice live in their own Rapier world: they never touch card objects.
    this.diceResources = new DiceResources(config.dice.die);
    this.diceAppearance = new DiceAppearance({ assets: this.assets, resources: this.diceResources });
    this.diceAnimations = new DiceAnimations({ engine, physics, config: config.dice });
    this.dice = [];
    this.lastDiceResults = [];

    this.input = new InputManager(canvas);
    this.raycast = new RaycastManager(gameCamera.camera, this.cards, () => this.dice.map((d) => d.mesh));
    this.selection = new SelectionManager({
      input: this.input,
      raycast: this.raycast,
      animations: this.animations,
      cardsConfig: config.cards,
    });
    this.controls = new InspectionControls(this.selection);

    engine.addUpdatable((delta) => this.selection.update(delta));
    this.applyAll();
  }

  // Re-apply every config value after a restore/import.
  applyAll() {
    this.applyAnimationSettings();
    this.rebuildCards();
    this.applyCardMaterial();
    this.applyDice();
  }

  // Push dice config (size, friction, colors...) to existing dice. A bevel change would need new DiceResources.
  applyDice() {
    this.diceResources.applyConfig();
    for (const die of this.dice) die.applyConfig();
  }

  applyAnimationSettings() {
    this.animationManager.setSpeed(this.config.animation.globalSpeed);
  }

  applyCardMaterial() {
    const { card } = this.config.cards;
    this.resources.edgeMaterial.roughness = card.roughness;
    for (const c of this.cards) c.setRoughness(card.roughness);
  }

  // Card dimensions changed: rebuild the shared geometry once, then re-seat cards.
  rebuildCards() {
    this.resources.rebuild(this.cards);
    this.relayout();
  }

  // Cards currently in the central slots (read-only view).
  get tableCards() { return this.slotCards.filter(Boolean); }

  relayout() {
    this.deck.layout(true);
    this.discard.layout(true);
    this.slotCards.forEach((card, i) => {
      if (!card) return;
      this._setSlotPosition(card, i);
      if (card.state === CardState.IDLE || card.state === CardState.HOVERED) card.snapToHome();
    });
  }

  _setSlotPosition(card, slot) {
    const { x, z } = createSlots(this.config.cards)[slot];
    const { thickness, tableClearance } = this.config.cards.card;
    card.home.position.set(x, tableClearance + thickness / 2, z);
  }

  // ---- Deck actions (animated) ----

  // Take the card out of whichever place it is in. Cards above a removed deck card
  // would drop one step, so resting deck cards are re-seated right away.
  _detach(card) {
    this.deck.remove(card);
    this.discard.remove(card);
    const i = this.slotCards.indexOf(card);
    if (i !== -1) this.slotCards[i] = null;
    this.deck.layout(true);
    this.discard.layout(true);
  }

  _dealToSlot(slot, { faceUp = true, delay = 0 } = {}) {
    const card = this.deck.draw();
    this.deck.layout(true); // new top card becomes interactable
    this.slotCards[slot] = card;
    card.interactable = false; // not clickable while in the air
    this._setSlotPosition(card, slot);
    card.home.yaw = (Math.random() * 2 - 1) * this.config.animation.draw.rotationVariation * DEG;
    return this.deckAnimations.fly(card, { faceUp, delay, onLand: (c) => { c.interactable = true; } });
  }

  // Draw the top card into the first free slot. Resolves false (nothing changed)
  // when the deck is empty or every slot is taken.
  drawOne({ faceUp = true } = {}) {
    const slot = this.slotCards.indexOf(null);
    if (this.isShuffling || slot === -1 || this.deck.size === 0) return Promise.resolve(false);
    return this._dealToSlot(slot, { faceUp });
  }

  // Deal into the free slots, staggered. Deals as many as fit (free slots, cards left).
  // Resolves with the number of cards that landed.
  dealCards({ count = 4, faceUp = true, stagger = this.config.animation.deal.stagger } = {}) {
    if (this.isShuffling) return Promise.resolve(0);
    const flights = [];
    for (let slot = 0; slot < this.slotCards.length && flights.length < count; slot++) {
      if (this.slotCards[slot] || this.deck.size === 0) continue;
      flights.push(this._dealToSlot(slot, { faceUp, delay: flights.length * stagger }));
    }
    return Promise.all(flights).then((done) => done.filter(Boolean).length);
  }

  _sendToDeck(card, delay = 0) {
    this._detach(card);
    this.deck.add(card); // on top; its home is the next stack position
    this.deck.layout(false);
    card.interactable = false;
    return this.deckAnimations.fly(card, {
      faceUp: false,
      delay,
      onLand: () => this.deck.layout(false), // the card on top becomes interactable
    });
  }

  _sendToDiscard(card) {
    this._detach(card);
    this.discard.add(card);
    this.discard.layout(false);
    return this.deckAnimations.fly(card, { faceUp: true });
  }

  cardById(id) { return this.cards.find((c) => c.id === id) ?? null; }

  // The card an action works on: the given card, or the selected one when none is given.
  // A given card that is mid-animation is refused (null).
  _claim(card) {
    const sel = this.selection;
    if (!card || card === (sel.inspected ?? sel.hovered)) return sel.takeSelected();
    if (sel.hovered === card) sel.hovered = null;
    return card.state === CardState.IDLE || card.state === CardState.HOVERED ? card : null;
  }

  // Return the selected (inspected / hovered) card to the top of the deck.
  returnSelectedToDeck(target) {
    if (this.isShuffling) return Promise.resolve(false);
    const card = this._claim(target);
    if (!card) return Promise.resolve(false);
    if (this.deck.has(card)) return this.animations.release(card); // already a deck card
    return this._sendToDeck(card);
  }

  discardSelected(target) {
    if (this.isShuffling) return Promise.resolve(false);
    const card = this._claim(target);
    if (!card) return Promise.resolve(false);
    return this._sendToDiscard(card);
  }

  // Slot cards (left to right), then the discard pile from the top down, staggered.
  returnAllToDeck() {
    if (this.isShuffling) return Promise.resolve(0);
    const { stagger } = this.config.animation.deal;
    const cards = [...this.slotCards.filter(Boolean), ...[...this.discard.cards].reverse()];
    const flights = cards.map((card, i) => this._sendToDeck(card, i * stagger));
    return Promise.all(flights).then((done) => done.filter(Boolean).length);
  }

  get isShuffling() { return this.shuffleAnimations.isRunning; }

  // Shuffle the deck. Resolves true when done, false when refused (already shuffling,
  // fewer than two cards, a deck card still moving) or cancelled by a reset.
  // Drawing, dealing, returning and discarding are blocked while it runs.
  async shuffleDeck({ strategy } = {}) {
    if (this.isShuffling) return false;
    const inspected = this.selection.inspected;
    if (inspected && this.deck.has(inspected)) {
      // A deck card held up to the camera must be put back first.
      if (!(await this.selection.returnSelected())) return false;
      if (this.isShuffling) return false;
    }
    return this.shuffleAnimations.shuffle(this.deck, { strategy });
  }

  // Flip every card in the slots (cards mid-flight ignore the flip).
  flipAllDealt() {
    return Promise.all(this.slotCards.filter(Boolean).map((c) => this.animations.flip(c)));
  }

  flipSelected() { return this.selection.flipSelected(); }
  returnSelected() { return this.selection.returnSelected(); }

  // Roll `count` dice. Existing dice are re-thrown (reroll) and dice are added or removed to match
  // the count. Resolves with one result per die, or with cancelled results if interrupted.
  async rollDice(count = 1) {
    const wanted = Math.max(1, Math.min(this.config.dice.maxDice, Math.floor(count)));
    while (this.dice.length > wanted) {
      const die = this.dice.pop();
      this.diceAnimations.cancel(die);
      die.dispose();
    }
    while (this.dice.length < wanted) {
      this.dice.push(new Dice({
        scene: this.scene, physics: this.physics, resources: this.diceResources, config: this.config.dice.die,
      }));
    }
    this.audio?.playImpact('dice-throw', this.config.dice.throw.force);
    const results = await this.diceAnimations.rollMany(this.dice);
    // A newer roll or a reset may have replaced these dice while we waited: keep only a finished roll.
    if (!results.some((r) => r.cancelled)) this.lastDiceResults = results;
    return results;
  }

  // Remove every die and its physics body.
  clearDice() {
    this.diceAnimations.cancelAll();
    for (const die of this.dice) die.dispose();
    this.dice.length = 0;
    this.lastDiceResults = [];
  }

  // Kill every animation and restore a clean, idle interaction state.
  resetInteraction() {
    this.animationManager.killAll();
    this.diceAnimations.cancelAll(); // dice stop where they lie; nothing is removed
    this.selection.reset();
    for (const card of this.cards) {
      card.forceState(CardState.IDLE);
      card.snapToHome();
    }
  }

  // Cancel every running animation and put each card straight at the place it was
  // heading to (its home), so the table stays valid: a half-dealt card lands in its
  // slot, a half-shuffled deck is already in its new order. Nothing is un-done.
  cancelAnimations() {
    this.resetInteraction(); // kills all timelines, clears selection, cards -> IDLE at their homes
    this.deck.layout(true);  // only the top deck card is interactable again
    this.discard.layout(true);
    for (const card of this.slotCards) if (card) card.interactable = true;
  }

  // Cards back to the deck (idle, original order); dice and settings are kept.
  resetCards() {
    this.resetInteraction();
    this.slotCards.fill(null);
    this.discard.clear();
    this.deck.resetAll();
    this.deck.layout(true);
  }

  // Remove all dice and their physics bodies; cards are kept.
  resetDice() {
    this.clearDice();
  }

  resetTable() {
    this.resetInteraction();
    this.slotCards.fill(null);
    this.discard.clear();
    this.deck.resetAll();
    this.deck.layout(true);
    this.clearDice();
  }

  dispose() {
    this.animationManager.killAll();
    this.clearDice();
    this.diceAppearance.dispose();
    this.diceResources.dispose();
    this.controls.dispose();
    this.selection.dispose();
    this.input.dispose();
    this.cardAppearance.dispose();
    this.tableAppearance.dispose();
    this.cards.forEach((c) => c.dispose());
    this.resources.dispose();
    this.assets.dispose();
  }
}
