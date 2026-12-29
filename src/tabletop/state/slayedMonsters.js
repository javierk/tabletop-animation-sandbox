// Pure SlayedMonsters pile state: an ordered list of card ids (first = bottom, last = top), at most MAX_SLAYED.
// No three.js, so it runs in Node tests. The controller owns the card objects, positions and animations.
export const MAX_SLAYED = 9;

export class SlayedMonstersState {
  constructor(max = MAX_SLAYED) {
    this.max = max;
    this.ids = [];
    this.listeners = new Set();
  }

  // fn({ cardIds, added, removed }) runs on every change. Returns an unsubscribe function.
  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _notify(added, removed) {
    const cardIds = [...this.ids];
    this.listeners.forEach((fn) => fn({ cardIds, added, removed }));
  }

  get count() { return this.ids.length; }
  get isFull() { return this.ids.length >= this.max; }
  get top() { return this.ids.length ? this.ids[this.ids.length - 1] : null; }
  has(id) { return this.ids.includes(id); }
  get() { return [...this.ids]; }

  // -> { ok: true, index } or { ok: false, reason: 'invalid' | 'duplicate' | 'full' }
  add(id) {
    if (typeof id !== 'string' && typeof id !== 'number') return { ok: false, reason: 'invalid' };
    if (this.has(id)) return { ok: false, reason: 'duplicate' };
    if (this.isFull) return { ok: false, reason: 'full' };
    this.ids.push(id);
    this._notify(id, null);
    return { ok: true, index: this.ids.length - 1 };
  }

  // Removes any card; the ones above it move down one place. -> { ok, index }
  remove(id) {
    const index = this.ids.indexOf(id);
    if (index < 0) return { ok: false };
    this.ids.splice(index, 1);
    this._notify(null, id);
    return { ok: true, index };
  }

  removeTop() {
    const id = this.top; // read before removing
    return id === null ? { ok: false } : { ...this.remove(id), id };
  }

  clear() {
    if (!this.ids.length) return false;
    const removed = this.ids;
    this.ids = [];
    this.listeners.forEach((fn) => fn({ cardIds: [], added: null, removed: removed[removed.length - 1] }));
    return true;
  }
}

// Home position of pile card `index` inside a zone: cards are spread along the zone's width so that the first
// sits at the left end and the last (at max) at the right end; each card covers the one before it.
// Pure function: zone = { x, z, rotation (deg), width }, cardWidth in world units.
export function slayedPosition(zone, index, cardWidth, max = MAX_SLAYED) {
  const step = max > 1 ? Math.max(0, (zone.width - cardWidth) / (max - 1)) : 0;
  const local = -zone.width / 2 + cardWidth / 2 + index * step;
  const a = (zone.rotation * Math.PI) / 180;
  return { x: zone.x + local * Math.cos(a), z: zone.z - local * Math.sin(a), step };
}
