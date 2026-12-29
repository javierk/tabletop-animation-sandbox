import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const DEG = Math.PI / 180;

// Fixed seated first-person camera. Position is derived from
// target + pitch + distance, so every value is tunable from the panel.
export class GameCamera {
  constructor(config, domElement) {
    this.config = config;
    this.camera = new THREE.PerspectiveCamera(config.fov, 1, 0.1, 100);
    this.target = new THREE.Vector3();
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enabled = false; // only for development inspection
    this.controls.enableDamping = true;
    this.aspect = 1;
    this.apply();
  }

  setAspect(aspect) {
    this.aspect = aspect;
    this.apply();
  }

  apply() {
    const c = this.config;
    // Portrait/narrow screens: pull back so the playing area still fits.
    const distance = c.distance * Math.max(1, c.referenceAspect / this.aspect);
    this.camera.fov = c.fov;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    this.target.set(c.targetX, 0, c.targetZ);
    this.controls.target.copy(this.target);
    // While orbiting, the user owns the camera transform.
    if (!c.devOrbit) {
      const pitch = c.pitch * DEG;
      this.camera.position.set(
        this.target.x,
        Math.sin(pitch) * distance,
        this.target.z + Math.cos(pitch) * distance,
      );
      this.camera.lookAt(this.target);
    }
  }

  setDevOrbit(enabled) {
    this.config.devOrbit = enabled;
    this.controls.enabled = enabled;
    if (!enabled) this.apply(); // snap back to the seated view
  }

  update() {
    if (this.controls.enabled) this.controls.update();
  }

  dispose() {
    this.controls.dispose();
  }
}
