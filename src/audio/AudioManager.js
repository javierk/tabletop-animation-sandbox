import { Howl, Howler } from 'howler';

// Sound files this project knows about: name -> list of URLs (several = variations,
// one is picked at random per play). Empty on purpose: the sandbox ships no audio and
// stays silent. To add sounds see docs/AUDIO.md.
export const SOUND_MANIFEST = {
  // 'dice-throw': ['/sounds/dice-throw-1.mp3', '/sounds/dice-throw-2.mp3'],
  // 'dice-impact': ['/sounds/dice-impact.mp3'],
  // 'card-flip': ['/sounds/card-flip.mp3'],
};

// Thin Howler wrapper. Rules: never throw, never log for a missing file, do nothing
// until the first user gesture (browsers block audio before that).
export class AudioManager {
  constructor(config, manifest = SOUND_MANIFEST) {
    this.config = config;
    this.manifest = manifest;
    this.howls = new Map(); // name -> Howl[] (only files that loaded)
    this.failed = new Set(); // URLs that could not be loaded
    this.unlocked = false;
    // Howler's own autoUnlock would also work; we load files only after a real gesture.
    const onGesture = () => this._unlock();
    for (const type of ['pointerdown', 'keydown', 'touchstart']) {
      window.addEventListener(type, onGesture, { once: true, passive: true });
    }
    this.applyConfig();
  }

  _unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    for (const [name, urls] of Object.entries(this.manifest)) this.register(name, urls);
  }

  // Add (or extend) a sound at runtime. Bad or missing files are skipped silently.
  register(name, urls) {
    if (!this.unlocked) { this.manifest[name] = urls; return; } // loaded at first gesture
    const list = this.howls.get(name) ?? [];
    for (const url of urls) {
      const howl = new Howl({ src: [url], preload: true, html5: false });
      howl.once('load', () => { list.push(howl); this.howls.set(name, list); });
      const fail = () => { this.failed.add(url); howl.unload(); };
      howl.once('loaderror', fail);
      howl.once('playerror', fail);
    }
  }

  applyConfig() {
    Howler.volume(this.config.masterVolume);
    Howler.mute(this.config.muted);
  }

  // strength 0..1 scales the volume (e.g. dice impact speed). Returns true if something played.
  play(name, { strength = 1 } = {}) {
    const list = this.howls.get(name);
    if (!list || list.length === 0 || this.config.muted) return false;
    const c = this.config;
    const howl = list[Math.floor(Math.random() * list.length)];
    const id = howl.play();
    const jitter = (amount) => 1 + (Math.random() * 2 - 1) * amount;
    howl.volume(Math.max(0, Math.min(1, strength * jitter(c.volumeVariation))), id);
    howl.rate(jitter(c.pitchVariation), id);
    return true;
  }

  // Dice hook: impactSpeed in world units/s; louder when faster. Nothing calls this per
  // collision yet (that needs Rapier collision events); the controller uses it at throw time.
  playImpact(name, impactSpeed, maxSpeed = 30) {
    return this.play(name, { strength: Math.min(1, impactSpeed / maxSpeed) });
  }

  get loadedCount() { return this.howls.size; }

  dispose() {
    for (const list of this.howls.values()) for (const h of list) h.unload();
    this.howls.clear();
  }
}
