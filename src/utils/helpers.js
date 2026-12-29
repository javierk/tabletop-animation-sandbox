// Minimal event emitter. on() returns an unsubscribe function.
export class Emitter {
  constructor() { this.listeners = new Map(); }

  on(name, fn) {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
    return () => this.listeners.get(name)?.delete(fn);
  }

  emit(name, data) {
    this.listeners.get(name)?.forEach((fn) => fn(data));
  }

  clear() { this.listeners.clear(); }
}
