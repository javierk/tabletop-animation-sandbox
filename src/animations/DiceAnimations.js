import { DicePhysics, readTopFace } from '../physics/DicePhysics.js';

// Runs rolls: throws the dice, watches them until they rest (or time out) and
// resolves with the result read from the final orientation.
// Dice motion is driven by Rapier, not GSAP, so this does not use AnimationManager;
// step 4 plugs cancelAll() into the controller's cancel/reset paths instead.
export class DiceAnimations {
  constructor({ engine, physics, config }) {
    this.config = config; // runtime config.dice
    this.dicePhysics = new DicePhysics(physics, config);
    this.rolls = new Set(); // dice currently in flight
    engine.addFixedUpdatable((dt) => this._watch(dt)); // rest detection uses physics time
    engine.addUpdatable(() => this._sync()); // meshes follow bodies every rendered frame
  }

  get activeCount() { return this.rolls.size; }

  // Throw one die. Resolves { value, alignment, cocked, timedOut, cancelled }.
  roll(die, random = Math.random, slot) {
    this._finish(die, { cancelled: true }); // re-rolling a die in flight ends its old roll first
    return new Promise((resolve) => {
      const entry = { die, resolve, elapsed: 0, rest: 0 };
      die.body.wakeUp();
      this.dicePhysics.throwDie(die, random, slot);
      this.rolls.add(entry);
    });
  }

  rollMany(dice, random = Math.random) {
    return Promise.all(dice.map((d, index) => this.roll(d, random, { index, count: dice.length })));
  }

  // Ends the roll of one die (e.g. it is about to be removed). Its promise resolves as cancelled.
  cancel(die) { this._finish(die, { cancelled: true }); }

  // Ends every roll now. Each die is frozen where it is and reported as cancelled
  // (the value is still read from its pose, but should not be treated as a real result).
  cancelAll() {
    for (const entry of [...this.rolls]) this._finish(entry.die, { cancelled: true });
  }

  _watch(dt) {
    const s = this.config.settle;
    for (const entry of [...this.rolls]) {
      const { die } = entry;
      entry.elapsed += dt;
      const v = die.body.linvel();
      const w = die.body.angvel();
      const resting = Math.hypot(v.x, v.y, v.z) < s.speedThreshold
        && Math.hypot(w.x, w.y, w.z) < s.spinThreshold;
      entry.rest = resting ? entry.rest + dt : 0;

      if (die.body.isSleeping() || entry.rest >= s.restTime) this._finish(die, {});
      else if (entry.elapsed >= s.stuckTimeout) this._finish(die, { timedOut: true });
    }
  }

  _sync() {
    for (const { die } of this.rolls) die.syncMesh();
  }

  _finish(die, flags) {
    const entry = [...this.rolls].find((e) => e.die === die);
    if (!entry) return;
    this.rolls.delete(entry);
    // A die that came to rest on its own is left to Rapier. Freezing only the forced endings avoids
    // putting a die to sleep while another one is still tumbling into it.
    if (flags.cancelled || flags.timedOut) {
      die.body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      die.body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      die.body.sleep();
    }
    die.syncMesh();
    const { value, alignment } = readTopFace(die.body.rotation());
    entry.resolve({
      value,
      alignment,
      cocked: alignment < this.config.settle.flatTolerance, // leaning on something: not a clean result
      timedOut: false,
      cancelled: false,
      ...flags,
    });
  }
}
