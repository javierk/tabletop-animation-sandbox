import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { gemProfile, gemMaterialSpec, GEM_COLOR_PRESETS, cubeGemPoints } from '../tabletop/gemModel.js';

// All life gems: ONE shared geometry, ONE shared material, ONE InstancedMesh (a single draw call for any
// number of gems). Where each gem is comes from outside (LifeGems copies the physics poses in with setPoses()).
// Appearance only: nothing here touches physics, cards or dice.
export class GemSet {
  // config = config.gems; capacity = most gems ever shown at once.
  constructor({ scene, renderer, config, capacity = 30 }) {
    this.config = config;
    this.capacity = capacity;
    this.renderer = renderer;
    this.geometry = this._buildGeometry();
    this.material = new THREE.MeshPhysicalMaterial();
    this.environment = this._buildEnvironment();
    this.material.envMap = this.environment;
    this.mesh = new THREE.InstancedMesh(this.geometry, this.material, capacity);
    this.mesh.name = 'lifeGems';
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false; // instances are spread over the table; the shared bounding sphere would be wrong
    scene.add(this.mesh);
    this.onGeometryChange = null; // LifeGems rebuilds the colliders when the shape changes
    this.applyMaterial();
  }

  // Environment reflections for the glass only (not set on the scene, so cards and table look as before).
  _buildEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer.webgl);
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    this._envTarget = target;
    return target.texture;
  }

  _buildGeometry() {
    const g = this.config.geometry;
    // Square cut: hull of the bevelled-cube points, flat facets (ConvexGeometry gives one normal per face).
    if (g.shape === 'cube') return new ConvexGeometry(cubeGemPoints(g.cube).map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const points = gemProfile(g).map(([r, y]) => new THREE.Vector2(r, y));
    return new THREE.LatheGeometry(points, Math.max(6, Math.round(g.segments)));
  }

  // Panel edits to geometry: build the new shape, swap it in, free the old one.
  applyGeometry() {
    const old = this.geometry;
    this.geometry = this._buildGeometry();
    this.mesh.geometry = this.geometry;
    old.dispose();
    this.onGeometryChange?.();
  }

  // Panel edits to the material. 
  applyMaterial() {
    const spec = gemMaterialSpec(this.config.material);
    const m = this.material;
    for (const [key, value] of Object.entries(spec)) {
      if (m[key] && m[key].isColor) m[key].set(value);
      else m[key] = value;
    }
    // Recompile only when the shader variant changes (transmission or transparency switched on/off), not on every slider tick.
    const variant = `${m.transmission > 0}|${m.transparent}`;
    if (variant !== this._variant) { this._variant = variant; m.needsUpdate = true; }
  }

  // Picking a colour preset copies its colours into the config. Returns false for an unknown name.
  setColorPreset(name) {
    const preset = GEM_COLOR_PRESETS[name];
    if (!preset) return false;
    Object.assign(this.config.material, preset, { colorPreset: name });
    this.applyMaterial();
    return true;
  }

  // Re-read everything from the config (after a reset, preset or restore).
  applyConfig() {
    this.applyGeometry();
    this.applyMaterial();
  }

  // poses: [{ position, quaternion, scale }] (three.js Vector3 / Quaternion / number), one per visible gem.
  setPoses(poses) {
    const n = Math.min(poses.length, this.capacity);
    const m4 = new THREE.Matrix4(), s = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const p = poses[i];
      this.mesh.setMatrixAt(i, m4.compose(p.position, p.quaternion, s.setScalar(p.scale)));
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0; // an empty set must not cost a transmission pass every frame
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  clear() { this.setPoses([]); }
  get count() { return this.mesh.count; }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.mesh.dispose();
    this.geometry.dispose();
    this.material.dispose();
    this._envTarget.dispose();
  }
}
