import { CardState } from '../objects/cardStates.js';
import { Emitter } from '../utils/helpers.js';
import { DEG } from '../utils/math.js';

const atRest = (card) => card.state === CardState.IDLE || card.state === CardState.HOVERED;

// Decides what pointer / keyboard input means for cards:
// hover -> pick up & inspect -> flip / return. One card can be inspected at a time.
// Emits: 'inspect', 'release', 'flip' (payload: card).
export class SelectionManager extends Emitter {
  constructor({ input, raycast, animations, cardsConfig }) {
    super();
    this.input = input;
    this.raycast = raycast;
    this.animations = animations;
    this.cardsConfig = cardsConfig; // runtime config.cards
    this.hovered = null;
    this.inspected = null;

    this.offs = [
      input.on('primary', () => this._onPrimary()),
      input.on('secondary', () => this.flipSelected()),
      input.on('key', (e) => {
        if (e.key === 'Escape') this.returnSelected();
        else if (e.key === 'f' || e.key === 'F') this.flipSelected();
      }),
    ];
  }

  // Called every frame by the engine.
  update(delta) {
    const ptr = this.input.pointer;
    // Hover only for mouse-like pointers, and not while a card is inspected.
    const candidate = ptr.inside && ptr.type !== 'touch' && !this.inspected ? this.raycast.pick(ptr.ndc) : null;
    this._setHovered(candidate && atRest(candidate) ? candidate : null);

    const card = this.inspected;
    if (card && card.state === CardState.INSPECTING) {
      const max = this.cardsConfig.inspect.tilt * DEG;
      const tx = ptr.inside ? -ptr.ndc.y * max : 0;
      const ty = ptr.inside ? ptr.ndc.x * max : 0;
      const k = 1 - Math.exp(-12 * delta); // frame-rate independent smoothing
      card.tilt.rotation.x += (tx - card.tilt.rotation.x) * k;
      card.tilt.rotation.y += (ty - card.tilt.rotation.y) * k;
    }
  }

  _setHovered(card) {
    if (card === this.hovered) return;
    const old = this.hovered;
    this.hovered = card;
    if (old && old.state === CardState.HOVERED) this.animations.hover(old, false);
    if (card && card.state === CardState.IDLE) this.animations.hover(card, true);
  }

  _onPrimary() {
    if (this.inspected) { this.returnSelected(); return; }
    const card = this.raycast.pick(this.input.pointer.ndc);
    if (card && atRest(card)) this.inspect(card);
  }

  inspect(card) {
    if (this.inspected || !atRest(card)) return Promise.resolve(false);
    this.hovered = null;
    this.inspected = card;
    this.emit('inspect', card);
    return this.animations.pickup(card);
  }

  returnSelected() {
    const card = this.inspected;
    if (!card) return Promise.resolve(false);
    this.inspected = null;
    this.emit('release', card);
    return this.animations.release(card);
  }

  // Hand the selected card (inspected, else hovered) to a caller that moves it itself,
  // e.g. returning it to the deck. Clears the selection so nothing fights the new move.
  takeSelected() {
    const card = this.inspected ?? this.hovered;
    if (!card) return null;
    if (this.inspected) this.emit('release', card);
    this.inspected = null;
    this.hovered = null;
    return card;
  }

  flipSelected() {
    const ptr = this.input.pointer;
    const card = this.inspected ?? this.hovered ?? (ptr.inside ? this.raycast.pick(ptr.ndc) : null);
    if (!card) return Promise.resolve(false);
    this.emit('flip', card);
    return this.animations.flip(card);
  }

  // Forget all selection state (used by reset after animations were killed).
  reset() {
    const had = this.inspected;
    this.hovered = null;
    this.inspected = null;
    if (had) this.emit('release', had);
  }

  dispose() {
    this.offs.forEach((off) => off());
    this.clear();
  }
}
