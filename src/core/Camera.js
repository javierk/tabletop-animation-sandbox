import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const DEG = Math.PI / 180;
const MAX_DELTA = 0.1; // seconds; same clamp as the engine, kept here so the camera is safe on its own
const SNAP = 1e-4;     // offsets smaller than this (world units) snap to exactly zero
const _forward = new THREE.Vector3();

// Fixed seated first-person camera. Position is derived from
// target + pitch + distance, so every value is tunable from the panel.
//
// Rendered position = basePosition + parallaxOffset. The base is recomputed from the config
// every time and never receives the offset, so the effect cannot drift.
export class GameCamera {
  constructor(config, domElement) {
    this.config = config;
    this.camera = new THREE.PerspectiveCamera(config.fov, 1, 0.1, 100);
    this.target = new THREE.Vector3();
    this.basePosition = new THREE.Vector3();
    // Pose of the camera without parallax. Not a camera: used to place inspected cards so
    // they do not shift when the offset changes.
    this.baseRef = new THREE.Object3D();
    this.parallaxOffset = new THREE.Vector3();
    this._right = new THREE.Vector3(1, 0, 0);
    this._forward = new THREE.Vector3(0, 0, -1);
    this._desired = new THREE.Vector3();
    this.parallaxSource = null; // () => ({ pointer, inspecting }), set by main.js
    this._windowActive = true;
    this._pointerInWindow = true;
    this.controls = new OrbitControls(this.camera, domElement);
    this.controls.enabled = false; // only for development inspection
    this.controls.enableDamping = true;
    this.aspect = 1;

    this._onBlur = () => { this._windowActive = false; };
    this._onFocus = () => { this._windowActive = true; };
    this._onLeaveDoc = () => { this._pointerInWindow = false; };
    this._onEnterDoc = () => { this._pointerInWindow = true; };
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('focus', this._onFocus);
    document.documentElement.addEventListener('mouseleave', this._onLeaveDoc);
    document.documentElement.addEventListener('mouseenter', this._onEnterDoc);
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

    const pitch = c.pitch * DEG;
    this.basePosition.set(
      this.target.x,
      Math.sin(pitch) * distance,
      this.target.z + Math.cos(pitch) * distance,
    );
    this.baseRef.position.copy(this.basePosition);
    this.baseRef.lookAt(this.target);
    this.baseRef.updateMatrixWorld(true);
    // Horizontal directions relative to the base view, for the parallax offset.
    _forward.copy(this.target).sub(this.basePosition).setY(0).normalize();
    this._forward.copy(_forward);
    this._right.set(-_forward.z, 0, _forward.x);

    // While orbiting, the user owns the camera transform.
    if (!c.devOrbit) this._writeTransform();
  }

  setDevOrbit(enabled) {
    this.config.devOrbit = enabled;
    this.controls.enabled = enabled;
    this.parallaxOffset.set(0, 0, 0); // parallax is suspended while orbiting; no jump on return
    if (!enabled) this.apply(); // snap back to the seated view
  }

  // Where the parallax reads the pointer from (the existing InputManager).
  setParallaxSource(fn) {
    this.parallaxSource = fn;
  }

  update(delta = 0) {
    if (this.controls.enabled) {
      this.controls.update();
      return;
    }
    this._updateParallax(Math.min(delta, MAX_DELTA));
    this._writeTransform();
    // Raycasts later this frame must see the pose that will be rendered.
    this.camera.updateMatrixWorld();
  }

  _updateParallax(dt) {
    const p = this.config.parallax;
    const offset = this.parallaxOffset;
    const desired = this._desired.set(0, 0, 0);
    let rate = p.returnSmoothing;

    const src = p.enabled ? this.parallaxSource?.() : null;
    if (src && this._windowActive) {
      const { pointer, inspecting } = src;
      const touch = pointer.type === 'touch' && p.disableOnTouch;
      // Over the panel the canvas reports "outside"; optionally keep the last position then.
      const present = pointer.inside || (!p.disableOverUI && this._pointerInWindow && !touch);
      if (present && !touch) {
        const k = p.strength * (inspecting ? p.inspectionMultiplier : 1);
        const x = deadZone(pointer.ndc.x, p.deadZone);
        const y = deadZone(pointer.ndc.y, p.deadZone);
        desired.addScaledVector(this._right, x * p.horizontalAmount * k);
        desired.addScaledVector(this._forward, y * p.depthAmount * k);
        desired.y += y * p.verticalAmount * k;
        rate = p.smoothing;
      }
    }

    // Frame-rate independent exponential damping towards the target offset.
    const alpha = 1 - Math.exp(-rate * dt);
    offset.lerp(desired, alpha);
    if (desired.lengthSq() === 0 && offset.lengthSq() < SNAP * SNAP) offset.set(0, 0, 0);
  }

  _writeTransform() {
    if (this.config.devOrbit) return;
    this.camera.position.copy(this.basePosition).add(this.parallaxOffset);
    this.camera.lookAt(this.target);
  }

  dispose() {
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('focus', this._onFocus);
    document.documentElement.removeEventListener('mouseleave', this._onLeaveDoc);
    document.documentElement.removeEventListener('mouseenter', this._onEnterDoc);
    this.controls.dispose();
  }
}

// Clamp to -1..1, ignore the central dead zone, and rescale so movement starts from zero
// at the dead zone's edge (no sudden jump when leaving it).
function deadZone(v, zone) {
  const a = Math.min(Math.abs(v), 1);
  if (a <= zone) return 0;
  return Math.sign(v) * (a - zone) / (1 - zone);
}
