import { LifeState } from './state/life.js';
import { HeroState } from './state/hero.js';
import { RelicsState } from './state/relics.js';
import { createQueue } from './queue.js';

// Life tray, hero + room track, relic board: state model + per-element animation queue + events.
//
// State changes are instant (the state is the source of truth). The returned Promise resolves when the
// animation for that change has played; animations of one element never overlap (see queue.js).
// `animate(element, kind, payload)` is the hook the views plug into in later steps (8.2+); until then it
// is a no-op, so every Promise resolves right away. Events are emitted once the animation has finished,
// and are dropped if a reset cancelled it first.
//
// Events: life:changed {from,to,max} | hero:moved {from,to,space} | hero:enteredRest {space}
//         relic:added {relicId,slot} | relic:removed {relicId,slot} | relic:selected {relicId,previous}
// Refused actions resolve false (they never throw).
export class TabletopComponents {
  // config = config.tabletop (read at reset time, so panel edits apply on the next reset).
  constructor({ config, emit = () => {}, animate = async () => {} }) {
    this.config = config;
    this._emit = emit;
    this._animate = animate;
    this._queues = { life: createQueue(), hero: createQueue(), relics: createQueue() };
    this.state = {
      life: new LifeState(config.life),
      hero: new HeroState(),
      relics: new RelicsState(config.relics),
    };
    this.life = new LifeApi(this);
    this.hero = new HeroApi(this);
    this.relics = new RelicsApi(this);
  }

  // Plug in the views (main.js): fn(element, kind, payload) -> Promise. Elements without a view stay instant.
  setAnimator(fn) { this._animate = fn; }

  // Runs one change: queue the animation, then emit the events (unless cancelled meanwhile).
  _play(element, kind, payload, events) {
    const queue = this._queues[element];
    const gen = queue.generation;
    return queue.enqueue(async () => {
      await this._animate(element, kind, payload);
      if (queue.generation !== gen) return false;
      for (const [name, data] of events) this._emit(name, data);
      return true;
    });
  }

  // Stop pending animations of one element and put its state back to the start (no animation, no queue).
  // Events for the instant change are emitted so listeners stay in sync.
  resetLife() {
    this._queues.life.cancel();
    const from = this.state.life.current, fromMax = this.state.life.max;
    this.state.life.reset(this.config.life);
    if (from !== this.state.life.current || fromMax !== this.state.life.max) this._emit('life:changed', { from, to: this.state.life.current, max: this.state.life.max });
    this._animate('life', 'reset', this.state.life.snapshot());
  }

  resetHero() {
    this._queues.hero.cancel();
    const from = this.state.hero.position;
    this.state.hero.reset();
    if (from !== 0) this._emit('hero:moved', { from, to: 0, space: this.state.hero.getCurrentSpace() });
    this._animate('hero', 'reset', this.state.hero.snapshot());
  }

  resetRelics() {
    this._queues.relics.cancel();
    this.state.relics.allowDuplicates = this.config.relics.allowDuplicates;
    const board = this.state.relics.snapshot();
    this.state.relics.reset();
    board.slots.forEach((relicId, slot) => { if (relicId) this._emit('relic:removed', { relicId, slot }); });
    this._animate('relics', 'reset', this.state.relics.snapshot());
  }

  // Normal scene reset: starting state everywhere. Configuration and imported assets are untouched.
  resetAll() { this.resetLife(); this.resetHero(); this.resetRelics(); }

  // Drop animations that have not started (used on dispose).
  cancelAll() { for (const q of Object.values(this._queues)) q.cancel(); }
}

class LifeApi {
  constructor(owner) { this.o = owner; }

  get() { return this.o.state.life.snapshot(); }

  _do(result) {
    if (!result) return Promise.resolve(false);
    if (!result.changed) return Promise.resolve(true);
    const { from, to, max } = result;
    return this.o._play('life', 'change', { from, to, max }, [['life:changed', { from, to, max }]]);
  }

  set(n) { return this._do(this.o.state.life.set(n)); }
  damage(n = 1) { return this._do(this.o.state.life.damage(n)); }
  heal(n = 1) { return this._do(this.o.state.life.heal(n)); }
  setMax(n) { return this._do(this.o.state.life.setMax(n)); }
  reset() { this.o.resetLife(); return Promise.resolve(true); }
}

class HeroApi {
  constructor(owner) { this.o = owner; }

  get() { return this.o.state.hero.snapshot(); }
  getCurrentSpace() { return this.o.state.hero.getCurrentSpace(); }

  setHero(heroId) {
    if (!this.o.state.hero.setHero(heroId)) return Promise.resolve(false);
    return this.o._play('hero', 'setHero', { heroId }, []);
  }

  _move(result) {
    if (!result) return Promise.resolve(false);
    if (!result.changed) return Promise.resolve(true);
    const { from, to, space } = result;
    const events = [['hero:moved', { from, to, space }]];
    if (space.type === 'rest') events.push(['hero:enteredRest', { space }]);
    return this.o._play('hero', 'move', { from, to, space }, events);
  }

  stepForward() { return this._move(this.o.state.hero.stepForward()); }
  stepBack() { return this._move(this.o.state.hero.stepBack()); }
  moveTo(index) { return this._move(this.o.state.hero.moveTo(index)); }
  reset() { this.o.resetHero(); return Promise.resolve(true); }
}

class RelicsApi {
  constructor(owner) { this.o = owner; }

  get() { return this.o.state.relics.snapshot(); }

  // Refused adds log a warning; 'full' also plays the "board full" feedback (outside the queue, so it shows at once).
  add(relicId) {
    const r = this.o.state.relics.add(relicId);
    if (!r.ok) {
      console.warn(`[relics] add("${relicId}") refused: ${r.reason}`);
      this.o._animate('relics', 'refused', { relicId, reason: r.reason });
      return Promise.resolve(false);
    }
    return this.o._play('relics', 'add', r, [['relic:added', { relicId, slot: r.slot }]]);
  }

  // With config.relics.compactAfterRemoval the remaining tokens slide into the lowest free slots afterwards.
  remove(relicId) {
    const r = this.o.state.relics.remove(relicId);
    if (!r.ok) return Promise.resolve(false);
    const moves = this.o.config.relics.compactAfterRemoval ? this.o.state.relics.compact() : [];
    return this.o._play('relics', 'remove', { ...r, moves }, [['relic:removed', { relicId, slot: r.slot }]]);
  }

  clear() {
    const board = this.o.state.relics.snapshot();
    const removed = this.o.state.relics.clear();
    if (!removed.length) return Promise.resolve(true);
    const events = board.slots.flatMap((relicId, slot) => (relicId ? [['relic:removed', { relicId, slot }]] : []));
    return this.o._play('relics', 'clear', { removed }, events);
  }

  select(relicId) {
    const r = this.o.state.relics.select(relicId);
    if (!r.ok) return Promise.resolve(false);
    return this.o._play('relics', 'select', r, [['relic:selected', { relicId, previous: r.previous }]]);
  }

  deselect() {
    const r = this.o.state.relics.deselect();
    if (!r.ok) return Promise.resolve(true);
    return this.o._play('relics', 'deselect', r, [['relic:selected', { relicId: null, previous: r.previous }]]);
  }

  reset() { this.o.resetRelics(); return Promise.resolve(true); }
}
