import { Emitter } from '../utils/helpers.js';

// Public facade over the sandbox. The debug panel and shortcuts call ONLY this, so anything the
// panel can do, outside code can do too. It adds no behaviour of its own except: argument
// checking, events, and remembering the last action for replay.
//
// Cards are addressed by id (card.id); omit the id to mean "the selected card" (inspected, else hovered).
// Every action returns a Promise. Refused actions resolve false / 0, they never throw
// (except rollDice with an unsupported dice type, which rejects).
//
// Events (tabletop.on(name, fn) returns an unsubscribe function):
//   'inspect' | 'release' | 'flip'  -> { cardId }          (from the player or from the API)
//   'shuffle' | 'draw' | 'deal' | 'discard' | 'returnToDeck' | 'move' -> { result }
//   'roll' -> { type, results }     'reset' -> {}           (fired when the action finishes)
const SUPPORTED_DICE = ['D6'];
const NOT_REPLAYABLE = ['reset', 'dispose', 'replayLast', 'initialize', 'cancelAnimations'];

export class Tabletop extends Emitter {
  constructor({ controller, engine }) {
    super();
    this.controller = controller;
    this.engine = engine;
    this.lastAction = null; // { name, args } of the last replayable action
    this.initialized = false;
    this._offs = ['inspect', 'release', 'flip'].map((name) =>
      controller.selection.on(name, (card) => this.emit(name, { cardId: card.id })));
  }

  // Starts the render/physics loop. Safe to call twice.
  initialize() {
    if (this.initialized) return this;
    this.initialized = true;
    this.engine.start();
    return this;
  }

  _run(name, args, fn, event = name) {
    if (!NOT_REPLAYABLE.includes(name)) this.lastAction = { name, args };
    return Promise.resolve(fn()).then((result) => {
      if (event) this.emit(event, { result });
      return result;
    });
  }

  _card(id) { return id == null ? null : this.controller.cardById(id); }

  shuffleDeck(opts = {}) { return this._run('shuffleDeck', [opts], () => this.controller.shuffleDeck(opts), 'shuffle'); }

  drawCard(opts = {}) { return this._run('drawCard', [opts], () => this.controller.drawOne(opts), 'draw'); }

  dealCards(opts = {}) { return this._run('dealCards', [opts], () => this.controller.dealCards(opts), 'deal'); }

  // Inspect (hold up to the camera) a card that is at rest. Resolves true when it is in the air.
  pickCard(id) {
    const card = this._card(id);
    return this._run('pickCard', [id], () => (card ? this.controller.selection.inspect(card) : false), null);
  }

  // Put the inspected card back where it came from.
  releaseCard() { return this._run('releaseCard', [], () => this.controller.returnSelected(), null); }

  // Flip one card, or the selected card when no id is given.
  flipCard(id) {
    const card = this._card(id);
    return this._run('flipCard', [id], () => {
      if (id == null) return this.controller.flipSelected(); // the selection emits 'flip' itself
      if (!card) return false;
      this.emit('flip', { cardId: card.id });
      return this.controller.animations.flip(card);
    }, null);
  }

  discardCard(id) {
    return this._run('discardCard', [id], () => this.controller.discardSelected(this._card(id)), 'discard');
  }

  returnCardToDeck(id) {
    return this._run('returnCardToDeck', [id], () => this.controller.returnSelectedToDeck(this._card(id)), 'returnToDeck');
  }

  // Move a card to 'deck' (top) or 'discard'. Other destinations (e.g. a table position) are not supported yet.
  moveCard(id, { to } = {}) {
    const dest = { deck: () => this.returnCardToDeck(id), discard: () => this.discardCard(id) }[to];
    if (!dest) return Promise.resolve(false);
    return this._run('moveCard', [id, { to }], dest, 'move');
  }

  // Throws real physics dice. Resolves with one result per die: { value, alignment, cocked, timedOut, cancelled }.
  async rollDice({ type = 'D6', count = 1 } = {}) {
    if (!SUPPORTED_DICE.includes(type)) throw new RangeError(`Unsupported dice type "${type}". Supported: ${SUPPORTED_DICE.join(', ')}`);
    this.lastAction = { name: 'rollDice', args: [{ type, count }] };
    const results = await this.controller.rollDice(count);
    this.emit('roll', { type, results });
    return results;
  }

  clearDice() { this.controller.clearDice(); return Promise.resolve(true); }

  flipAllDealt() { return this._run('flipAllDealt', [], () => this.controller.flipAllDealt(), null); }

  returnAllToDeck() { return this._run('returnAllToDeck', [], () => this.controller.returnAllToDeck(), 'returnToDeck'); }

  // Finish every running animation where it was heading.
  cancelAnimations() { this.controller.cancelAnimations(); return Promise.resolve(true); }

  // Cards back in the deck, dice removed, animations killed. Settings and saved data are kept.
  reset() {
    this.controller.resetTable();
    this.emit('reset', {});
    return Promise.resolve(true);
  }

  // Repeat the last action with the same arguments (random parts, like a shuffle or a throw, differ).
  replayLast() {
    if (!this.lastAction) return Promise.resolve(false);
    const { name, args } = this.lastAction;
    return this[name](...args);
  }

  get canReplay() { return this.lastAction !== null; }

  dispose() {
    this._offs.forEach((off) => off());
    this.clear();
    this.controller.dispose();
    this.engine.stop();
  }
}
