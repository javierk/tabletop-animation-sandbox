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
import { ActiveWeaponState } from '../tabletop/state/activeWeapon.js';
import { SlayedMonstersState, slayedPosition } from '../tabletop/state/slayedMonsters.js';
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
    this.resetHooks = []; // called by resetTable(); the table components (M8) restore their start state here
    this.interactionHooks = []; // called by resetInteraction() after every animation was killed (relic tokens settle here)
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
    // The active weapon zone (M8, step 8.1b) holds at most ONE face-up card. The state holds its id; the card
    // object is looked up on demand. A weapon card is not in slotCards, the deck or the discard pile.
    this.weapon = new ActiveWeaponState();
    // SlayedMonsters zone: pile of up to 9 face-up cards (ids in order, last = top). Only the top card is interactable.
    this.slayed = new SlayedMonstersState();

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
    this.controls = new InspectionControls(this.selection, {
      onAddWeapon: () => this.setActiveWeapon(),
      isWeapon: (card) => card.isRelic || card.isHero || this.weapon.get() === card.id, // true hides the button (relic tokens: Return only)
      onSlay: () => this.slayCard(),
      canSlay: (card) => !card.isRelic && !card.isHero && !this.slayed.has(card.id) && !this.slayed.isFull,
    });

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

  get slayedCards() { return this.slayed.get().map((id) => this.cardById(id)).filter(Boolean); }

  get weaponCard() { const id = this.weapon.get(); return id === null ? null : this.cardById(id); }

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
    this._layoutSlayed(true);
    const weapon = this.weaponCard;
    if (weapon) {
      this._setWeaponPosition(weapon);
      if (weapon.state === CardState.IDLE || weapon.state === CardState.HOVERED) weapon.snapToHome();
    }
  }

  // Home transform of every pile card; all can be hovered or inspected (only when at rest).
  // snap = true moves resting cards to their homes.
  _layoutSlayed(snap = false) {
    const zone = this.config.tabletop.zones.slayedMonsters;
    const { width, thickness, tableClearance } = this.config.cards.card;
    const { separation } = this.config.cards.discard;
    const cards = this.slayedCards;
    cards.forEach((card, i) => {
      const { x, z } = slayedPosition(zone, i, width);
      card.home.position.set(x, tableClearance + thickness / 2 + i * separation, z);
      card.home.yaw = zone.rotation * DEG;
      const atRest = card.state === CardState.IDLE || card.state === CardState.HOVERED;
      card.interactable = atRest; // every pile card can be hovered / selected
      if (snap && atRest) card.snapToHome();
    });
  }

  _setWeaponPosition(card) {
    const zone = this.config.tabletop.zones.activeWeapon;
    const { thickness, tableClearance } = this.config.cards.card;
    card.home.position.set(zone.x, tableClearance + thickness / 2, zone.z);
    card.home.yaw = zone.rotation * DEG;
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
    const leavesWeaponZone = this.weapon.get() === card.id;
    if (leavesWeaponZone) this.weapon.clear();
    if (this.slayed.remove(card.id).ok) this._layoutSlayed(true);
    this.deck.layout(true);
    this.discard.layout(true);
    if (leavesWeaponZone) this._discardAllSlayed();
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

  _sendToDiscard(card, delay = 0) {
    this._detach(card);
    this.discard.add(card);
    this.discard.layout(false);
    return this.deckAnimations.fly(card, { faceUp: true, delay });
  }

  // Rule: when a weapon leaves the ActiveWeapon zone, every card in the SlayedMonsters pile at that moment goes
  // to the discard pile (top card first, staggered).
  _discardAllSlayed() {
    const { stagger } = this.config.animation.deal;
    [...this.slayedCards].reverse().forEach((card, i) => this._sendToDiscard(card, i * stagger));
  }

  cardById(id) { return this.cards.find((c) => c.id === id) ?? null; }

  // The card an action works on: the given card, or the selected one when none is given.
  // A given card that is mid-animation is refused (null).
  // Relic tokens and the hero are never claimed: card actions (discard, return to deck, weapon, slay) do not apply to them.
  _claim(card) {
    const sel = this.selection;
    const notACard = (c) => c?.isRelic || c?.isHero;
    if (notACard(card) || (!card && notACard(sel.inspected ?? sel.hovered))) return null;
    if (!card || card === (sel.inspected ?? sel.hovered)) return sel.takeSelected();
    if (sel.hovered === card) sel.hovered = null;
    return card.state === CardState.IDLE || card.state === CardState.HOVERED ? card : null;
  }

  // Put the card (default: the selected one) into the active weapon zone, face up. A weapon already there is
  // discarded first (face-up pile). Resolves false when refused (shuffling, no card, card mid-animation).
  setActiveWeapon(target) {
    if (this.isShuffling) return Promise.resolve(false);
    const card = this._claim(target);
    if (!card) return Promise.resolve(false);
    if (this.weapon.get() === card.id) return this.animations.release(card); // already the weapon: just put it back
    const previous = this.weaponCard;
    this._detach(card);
    this.weapon.set(card.id); // before the discard, so only one change event fires
    this._setWeaponPosition(card);
    card.interactable = false; // not clickable while in the air
    // The weapon is already replaced here, so _detach() won't see the old one leave: apply the slayed rule by hand.
    const discarding = previous ? this._sendToDiscard(previous) : null;
    if (previous) this._discardAllSlayed();
    const flight = this.deckAnimations.fly(card, {
      faceUp: true,
      delay: previous ? this.config.animation.deal.stagger : 0,
      onLand: (c) => { c.interactable = true; },
    });
    return Promise.all([discarding, flight]).then(([, landed]) => landed);
  }

  // Empty the weapon zone: the card goes to the discard pile (default) or to the top of the deck.
  clearActiveWeapon({ to = 'discard' } = {}) {
    if (this.isShuffling) return Promise.resolve(false);
    const weapon = this.weaponCard;
    const card = weapon && this._claim(weapon);
    if (!card) return Promise.resolve(false);
    return to === 'deck' ? this._sendToDeck(card) : this._sendToDiscard(card);
  }

  // Put the card (default: the selected one) on top of the SlayedMonsters pile, face up, shifted right of the one
  // below. Resolves false when refused: pile full (9), card already in the pile, shuffling, or card mid-animation.
  slayCard(target) {
    if (this.isShuffling || this.slayed.isFull) return Promise.resolve(false);
    const candidate = target ?? this.selection.inspected ?? this.selection.hovered;
    if (!candidate || this.slayed.has(candidate.id)) return Promise.resolve(false);
    const card = this._claim(target);
    if (!card) return Promise.resolve(false);
    this._detach(card);
    this.slayed.add(card.id);
    this._layoutSlayed(false);
    card.interactable = false; // not clickable while in the air
    return this.deckAnimations.fly(card, { faceUp: true, onLand: () => this._layoutSlayed(false) });
  }

  // Take the top card off the pile: to the discard pile (default) or to the top of the deck.
  removeTopSlayed({ to = 'discard' } = {}) {
    if (this.isShuffling) return Promise.resolve(false);
    const top = this.slayedCards.at(-1);
    const card = top && this._claim(top);
    if (!card) return Promise.resolve(false);
    return to === 'deck' ? this._sendToDeck(card) : this._sendToDiscard(card);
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
    const cards = [...this.slotCards.filter(Boolean), ...(this.weaponCard ? [this.weaponCard] : []), ...[...this.slayedCards].reverse(), ...[...this.discard.cards].reverse()];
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
    for (const hook of this.interactionHooks) hook();
  }

  // Cancel every running animation and put each card straight at the place it was
  // heading to (its home), so the table stays valid: a half-dealt card lands in its
  // slot, a half-shuffled deck is already in its new order. Nothing is un-done.
  cancelAnimations() {
    this.resetInteraction(); // kills all timelines, clears selection, cards -> IDLE at their homes
    this.deck.layout(true);  // only the top deck card is interactable again
    this.discard.layout(true);
    for (const card of this.slotCards) if (card) card.interactable = true;
    if (this.weaponCard) this.weaponCard.interactable = true;
    this._layoutSlayed(true);
  }

  // Cards back to the deck (idle, original order); dice and settings are kept.
  resetCards() {
    this.resetInteraction();
    this.slotCards.fill(null);
    this.weapon.clear();
    this.slayed.clear();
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
    this.weapon.clear();
    this.slayed.clear();
    this.discard.clear();
    this.deck.resetAll();
    this.deck.layout(true);
    this.clearDice();
    for (const hook of this.resetHooks) hook();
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
