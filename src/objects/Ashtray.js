import * as THREE from 'three';
import { createTableMaterial } from '../materials/TableMaterial.js';
import { ashtrayProfile, ashtrayDimensions } from '../tabletop/ashtrayModel.js';

// Wooden ashtray that holds the life gems: a lathe mesh plus a fixed Rapier body with a triangle-mesh
// collider built from the same geometry, so gems rest exactly on what you see.
// Position = centre of the lifeTray zone (config.tabletop.zones.lifeTray); rotation is irrelevant (it is round).
export class Ashtray {
  constructor({ scene, physics, config, zone }) {
    this.scene = scene;
    this.physics = physics;
    this.config = config; // config.gems.ashtray
    this.zone = zone;
    // Same procedural wood as the table, own instance so colour/roughness can differ.
    this.material = createTableMaterial({ color: config.color, roughness: config.roughness, bumpScale: 0.3 });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.name = 'ashtray';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.body = null;
    this.rebuild();
  }

  get center() { return { x: this.zone.x, z: this.zone.z }; }

  // Shape, collider and position from the config (after a panel edit, reset or zone move).
  rebuild() {
    this.dims = ashtrayDimensions(this.config);
    const points = ashtrayProfile(this.config).map(([r, y]) => new THREE.Vector2(r, y));
    const geometry = new THREE.LatheGeometry(points, Math.max(12, Math.round(this.config.segments)));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.mesh.position.set(this.zone.x, 0, this.zone.z);
    this.material.color.set(this.config.color);
    this.material.roughness = this.config.roughness;

    const { RAPIER, world } = this.physics;
    if (this.body) world.removeRigidBody(this.body); // also removes its collider
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(this.zone.x, 0, this.zone.z));
    const vertices = new Float32Array(geometry.attributes.position.array);
    const indices = new Uint32Array(geometry.index.array);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(0.6).setRestitution(0.1), this.body);
    this._signature = this.signature();
  }

  // Colour / roughness only (no new collider).
  applyMaterial() {
    this.material.color.set(this.config.color);
    this.material.roughness = this.config.roughness;
  }

  // Changes when anything the shape or position depends on changes.
  signature() {
    const c = this.config;
    return [this.zone.x, this.zone.z, c.diameter, c.height, c.rimWidth, c.floorThickness, c.wallSlope, c.segments].join(',');
  }

  get needsRebuild() { return this.signature() !== this._signature; }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.map?.dispose();
    this.material.bumpMap?.dispose();
    this.material.dispose();
    if (this.body) this.physics.world.removeRigidBody(this.body);
    this.body = null;
  }
}
