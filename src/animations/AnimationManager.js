import gsap from 'gsap';

// Tracks one running GSAP timeline per "owner" key (e.g. a card id).
// Starting a new animation for the same owner cancels the previous one, so
// two animations never fight over the same transform. run() returns a
// Promise: true when the timeline finished, false when it was cancelled.
// Chaining = add to the timeline or await run(); parallel = add at position 0
// or start runs for different owners.
export class AnimationManager {
  constructor() {
    this.active = new Map(); // owner -> { tl, resolve }
  }

  run(owner, build) {
    this.cancel(owner);
    return new Promise((resolve) => {
      const tl = gsap.timeline({
        onComplete: () => {
          if (this.active.get(owner)?.tl === tl) this.active.delete(owner);
          resolve(true);
        },
      });
      this.active.set(owner, { tl, resolve });
      build(tl);
    });
  }

  cancel(owner) {
    const entry = this.active.get(owner);
    if (!entry) return false;
    this.active.delete(owner);
    entry.tl.kill();
    entry.resolve(false);
    return true;
  }

  killAll() {
    for (const owner of [...this.active.keys()]) this.cancel(owner);
  }

  isRunning(owner) { return this.active.has(owner); }
  get count() { return this.active.size; }

  // Live top-level GSAP timelines and tweens (0 when nothing is animating). Differs from
  // count only if something animates outside this manager, i.e. an orphan.
  get tweenCount() { return gsap.globalTimeline.getChildren(false, true, true).length; }

  // 1 = normal speed. Scales every GSAP animation in the app.
  setSpeed(speed) { gsap.globalTimeline.timeScale(speed); }
}
