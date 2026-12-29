// Pure hero + room track state. Position 0 = start marker, 1..18 = track spaces.
// Spaces 5, 10 and 15 are rest spaces (campfires); the others are rooms numbered 1..15.
export const TRACK_SPACES = 18;
export const REST_INDICES = [5, 10, 15];

// -> { index, type: 'start' } | { index, type: 'room', roomNumber } | { index, type: 'rest', restNumber }
export function spaceAt(index) {
  if (index === 0) return { index, type: 'start' };
  const restNumber = REST_INDICES.indexOf(index) + 1;
  if (restNumber > 0) return { index, type: 'rest', restNumber };
  return { index, type: 'room', roomNumber: index - REST_INDICES.filter((r) => r < index).length };
}

export class HeroState {
  constructor({ heroId = 'default' } = {}) {
    this.heroId = heroId;
    this.position = 0;
  }

  reset() { this.position = 0; }

  snapshot() { return { heroId: this.heroId, position: this.position }; }

  getCurrentSpace() { return spaceAt(this.position); }

  setHero(heroId) {
    if (typeof heroId !== 'string' || !heroId) return false;
    this.heroId = heroId;
    return true;
  }

  // Positions are clamped to the track. -> { changed, from, to, space } or false for a non-integer.
  moveTo(index) {
    if (!Number.isInteger(index)) return false;
    const from = this.position;
    this.position = Math.min(TRACK_SPACES, Math.max(0, index));
    return { changed: from !== this.position, from, to: this.position, space: this.getCurrentSpace() };
  }

  stepForward() { return this.moveTo(this.position + 1); }

  stepBack() { return this.moveTo(this.position - 1); }
}
