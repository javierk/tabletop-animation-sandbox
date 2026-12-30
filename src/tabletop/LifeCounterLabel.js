import * as THREE from 'three';

// Plain-text "current / max" shown on screen just below the ashtray (a carved or painted number on the
// table could replace it later). It follows the ashtray through the camera, including parallax.
export class LifeCounterLabel {
  constructor({ camera, canvas, ashtray, config }) {
    this.camera = camera;
    this.canvas = canvas;
    this.ashtray = ashtray;
    this.config = config; // config.gems.counter
    this.el = document.createElement('div');
    this.el.className = 'life-counter';
    document.body.appendChild(this.el);
    this._p = new THREE.Vector3();
  }

  setValue({ current, max }) { this.el.textContent = `${current} / ${max}`; }

  // Every frame: place the text under the ashtray's near edge.
  update() {
    this.el.style.display = this.config.show ? '' : 'none';
    if (!this.config.show) return;
    const { x, z } = this.ashtray.center;
    this._p.set(x, 0, z + this.ashtray.dims.outerR + 0.12).project(this.camera);
    const rect = this.canvas.getBoundingClientRect();
    const sx = rect.left + ((this._p.x + 1) / 2) * rect.width;
    const sy = rect.top + ((1 - this._p.y) / 2) * rect.height;
    this.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, 0)`;
  }

  dispose() { this.el.remove(); }
}
