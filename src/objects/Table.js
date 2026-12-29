import * as THREE from 'three';
import { createTableMaterial, applyTableMaterialConfig } from '../materials/TableMaterial.js';

// Wooden slab whose top face sits at Y = 0. Dimensions come from config;
// call rebuild() after changing width/depth/thickness.
export class Table {
  constructor(scene, config) {
    this.scene = scene;
    this.config = config;
    this.material = createTableMaterial(config);
    this.overrides = {}; // appearance-only: { tint, roughness, metalness }, see TableAppearance
    this.mesh = new THREE.Mesh(this._createGeometry(), this.material);
    this.mesh.receiveShadow = true;
    this._place();
    scene.add(this.mesh);
  }

  _createGeometry() {
    const { width, thickness, depth } = this.config;
    return new THREE.BoxGeometry(width, thickness, depth);
  }

  _place() {
    this.mesh.position.y = -this.config.thickness / 2; // top face at Y = 0
  }

  rebuild() {
    this.mesh.geometry.dispose();
    this.mesh.geometry = this._createGeometry();
    this._place();
  }

  applyMaterialConfig() {
    applyTableMaterialConfig(this.material, this.config, this.overrides);
  }

  // Replace the material (e.g. a final texture set). The old one is disposed.
  setMaterial(material) {
    this._disposeMaterial();
    this.material = material;
    this.mesh.material = material;
  }

  _disposeMaterial() {
    // Textures owned by AssetManager (userData.managed) may be shared: never dispose them here.
    for (const key of ['map', 'bumpMap', 'normalMap', 'roughnessMap']) {
      const tex = this.material[key];
      if (tex && !tex.userData.managed) tex.dispose();
    }
    this.material.dispose();
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this._disposeMaterial();
  }
}
