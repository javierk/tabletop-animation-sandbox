import * as THREE from 'three';
import { Emitter } from '../utils/helpers.js';

// Turns raw DOM events into: pointer position (NDC) + 'primary' | 'secondary' | 'key'.
// Listens on the canvas only, so clicks on the debug panel never reach the table.
export class InputManager extends Emitter {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.pointer = { ndc: new THREE.Vector2(), inside: false, type: 'mouse' };

    this._onMove = (e) => this._track(e, true);
    this._onLeave = () => { this.pointer.inside = false; };
    this._onDown = (e) => {
      this._track(e, true);
      if (e.button === 2) this.emit('secondary');
      else if (e.button === 0) this.emit('primary');
    };
    this._onUp = (e) => { if (e.pointerType === 'touch') this.pointer.inside = false; };
    this._onContext = (e) => e.preventDefault(); // right click flips, no browser menu
    this._onKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      this.emit('key', e);
    };

    canvas.addEventListener('pointermove', this._onMove);
    canvas.addEventListener('pointerleave', this._onLeave);
    canvas.addEventListener('pointercancel', this._onLeave);
    canvas.addEventListener('pointerdown', this._onDown);
    canvas.addEventListener('pointerup', this._onUp);
    canvas.addEventListener('contextmenu', this._onContext);
    window.addEventListener('keydown', this._onKey);
  }

  _track(e, inside) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.pointer.inside = inside;
    this.pointer.type = e.pointerType;
  }

  dispose() {
    const c = this.canvas;
    c.removeEventListener('pointermove', this._onMove);
    c.removeEventListener('pointerleave', this._onLeave);
    c.removeEventListener('pointercancel', this._onLeave);
    c.removeEventListener('pointerdown', this._onDown);
    c.removeEventListener('pointerup', this._onUp);
    c.removeEventListener('contextmenu', this._onContext);
    window.removeEventListener('keydown', this._onKey);
    this.clear();
  }
}
