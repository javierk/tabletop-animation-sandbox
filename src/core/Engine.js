import gsap from 'gsap';

const MAX_DELTA = 0.1;       // seconds; clamps huge frames (tab switch, breakpoints)
const PHYSICS_STEP = 1 / 60; // seconds
const MAX_PHYSICS_STEPS = 5; // catch-up limit per frame

// The single application loop. Order each frame:
//   fixed physics steps -> GSAP -> variable updatables -> render.
// Nothing else in the app may call requestAnimationFrame.
export class Engine {
  constructor({ renderer, scene, camera }) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.updatables = []; // (delta, elapsed) => void
    this.fixedUpdatables = []; // (fixedDelta) => void  (physics, Milestone 4)
    this.accumulator = 0;
    this.elapsed = 0;
    this.lastTime = null;
    this.running = false;
    this.stats = { fps: 0, frameMs: 0 };
    this._fpsFrames = 0;
    this._fpsTime = 0;

    // GSAP is driven from our loop instead of its own ticker, so timing
    // matches the delta-clamped clock and pauses with the page.
    gsap.ticker.remove(gsap.updateRoot);

    this._onFrame = this._onFrame.bind(this);
    this._onVisibility = () => { this.lastTime = null; }; // avoid a big delta on return
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  addUpdatable(fn) { this.updatables.push(fn); }
  addFixedUpdatable(fn) { this.fixedUpdatables.push(fn); }

  start() {
    if (this.running) return;
    this.running = true;
    // setAnimationLoop uses requestAnimationFrame, which browsers pause in hidden tabs.
    this.renderer.webgl.setAnimationLoop(this._onFrame);
  }

  stop() {
    this.running = false;
    this.renderer.webgl.setAnimationLoop(null);
  }

  _onFrame(now) {
    const t0 = performance.now();
    const seconds = now / 1000;
    const delta = this.lastTime === null ? 0 : Math.min(seconds - this.lastTime, MAX_DELTA);
    this.lastTime = seconds;
    this.elapsed += delta;

    this.accumulator += delta;
    let steps = 0;
    while (this.accumulator >= PHYSICS_STEP && steps < MAX_PHYSICS_STEPS) {
      for (const fn of this.fixedUpdatables) fn(PHYSICS_STEP);
      this.accumulator -= PHYSICS_STEP;
      steps++;
    }
    if (steps === MAX_PHYSICS_STEPS) this.accumulator = 0; // drop backlog instead of spiralling

    gsap.updateRoot(this.elapsed);
    for (const fn of this.updatables) fn(delta, this.elapsed);
    this.renderer.render(this.scene, this.camera);

    this._updateStats(delta, performance.now() - t0);
  }

  _updateStats(delta, cpuMs) {
    this.stats.frameMs = cpuMs;
    this._fpsFrames++;
    this._fpsTime += delta;
    if (this._fpsTime >= 0.5) {
      this.stats.fps = this._fpsFrames / this._fpsTime;
      this._fpsFrames = 0;
      this._fpsTime = 0;
    }
  }

  dispose() {
    this.stop();
    document.removeEventListener('visibilitychange', this._onVisibility);
    gsap.ticker.add(gsap.updateRoot); // hand GSAP back its default ticker
  }
}
