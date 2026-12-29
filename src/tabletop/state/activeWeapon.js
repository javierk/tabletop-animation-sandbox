// Pure "active weapon" state: at most ONE card id, or none. No three.js, so it runs in Node tests.
// The controller owns the card objects and the animations; this only holds the rule and tells listeners.
export class ActiveWeaponState {
  constructor() {
    this.cardId = null;
    this.listeners = new Set();
  }

  // fn({ cardId, previousCardId }) runs on every change. Returns an unsubscribe function.
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify(previousCardId) { this.listeners.forEach((fn) => fn({ cardId: this.cardId, previousCardId })); }

  get() { return this.cardId; }

  // Makes `cardId` the weapon. -> { changed, previous } (previous = the replaced id, which must be discarded) or false.
  set(cardId) {
    if (typeof cardId !== 'string' && typeof cardId !== 'number') return false;
    if (cardId === this.cardId) return { changed: false, previous: null };
    const previous = this.cardId;
    this.cardId = cardId;
    this._notify(previous);
    return { changed: true, previous };
  }

  // Empties the zone. -> { changed, previous }
  clear() {
    const previous = this.cardId;
    if (previous === null) return { changed: false, previous: null };
    this.cardId = null;
    this._notify(previous);
    return { changed: true, previous };
  }
}
