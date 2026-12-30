// Pure relic board state: 9 slots (3 x 3), each a relic id or null, plus one optional selection.
export const RELIC_SLOTS = 9;

export class RelicsState {
  constructor({ allowDuplicates = false } = {}) {
    this.allowDuplicates = allowDuplicates;
    this.slots = Array(RELIC_SLOTS).fill(null);
    this.selected = null;
  }

  reset() {
    this.slots.fill(null);
    this.selected = null;
  }

  snapshot() { return { slots: [...this.slots], selected: this.selected }; }

  has(relicId) { return this.slots.includes(relicId); }

  // -> { ok: true, relicId, slot } or { ok: false, reason: 'invalid' | 'duplicate' | 'full' }
  add(relicId) {
    if (typeof relicId !== 'string' || !relicId) return { ok: false, reason: 'invalid' };
    if (!this.allowDuplicates && this.has(relicId)) return { ok: false, reason: 'duplicate' };
    const slot = this.slots.indexOf(null);
    if (slot < 0) return { ok: false, reason: 'full' };
    this.slots[slot] = relicId;
    return { ok: true, relicId, slot };
  }

  // Removes the last copy of the id (relevant only when duplicates are allowed).
  remove(relicId) {
    const slot = this.slots.lastIndexOf(relicId);
    if (slot < 0 || relicId === null) return { ok: false, reason: 'missing' };
    this.slots[slot] = null;
    if (this.selected === relicId && !this.has(relicId)) this.selected = null;
    return { ok: true, relicId, slot };
  }

  // -> the removed ids
  clear() {
    const removed = this.slots.filter((id) => id !== null);
    this.reset();
    return removed;
  }

  // Move every token into the lowest free slots, keeping their order. -> moves [{ relicId, from, to }]
  compact() {
    const ids = this.slots.filter((id) => id !== null);
    const moves = [];
    let to = 0;
    this.slots.forEach((id, from) => {
      if (id === null) return;
      if (from !== to) moves.push({ relicId: id, from, to });
      to += 1;
    });
    this.slots = [...ids, ...Array(RELIC_SLOTS - ids.length).fill(null)];
    return moves;
  }

  select(relicId) {
    if (!this.has(relicId) || relicId === null) return { ok: false, reason: 'missing' };
    const previous = this.selected;
    this.selected = relicId;
    return { ok: true, relicId, previous };
  }

  deselect() {
    const previous = this.selected;
    this.selected = null;
    return { ok: previous !== null, previous };
  }
}
