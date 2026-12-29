// Pure life state: { current, max }. No three.js, no DOM, so it runs in Node tests.
// Every method returns { changed, from, to, max } (or false when the argument is invalid).
const toInt = (n) => (Number.isFinite(n) ? Math.trunc(n) : null);

export class LifeState {
  constructor({ max = 10, start = max, maxLimit = 30 } = {}) {
    this.maxLimit = maxLimit;
    this.current = 0;
    this.max = 1;
    this.reset({ max, start });
  }

  reset({ max = this.max, start = max } = {}) {
    this.max = Math.min(this.maxLimit, Math.max(1, toInt(max) ?? 1));
    this.current = Math.min(this.max, Math.max(0, toInt(start) ?? this.max));
  }

  snapshot() { return { current: this.current, max: this.max }; }

  _change(fn) {
    const from = this.current, fromMax = this.max;
    fn();
    return { changed: from !== this.current || fromMax !== this.max, from, to: this.current, max: this.max, fromMax };
  }

  set(n) {
    const v = toInt(n);
    return v === null ? false : this._change(() => { this.current = Math.min(this.max, Math.max(0, v)); });
  }

  damage(n = 1) { const v = toInt(n); return v === null || v < 0 ? false : this.set(this.current - v); }

  heal(n = 1) { const v = toInt(n); return v === null || v < 0 ? false : this.set(this.current + v); }

  // Lowering max also lowers current when needed. Raising max keeps current.
  setMax(n) {
    const v = toInt(n);
    return v === null ? false : this._change(() => {
      this.max = Math.min(this.maxLimit, Math.max(1, v));
      this.current = Math.min(this.current, this.max);
    });
  }
}
