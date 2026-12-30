import * as THREE from 'three';
import { createTableMaterial } from '../materials/TableMaterial.js';
import { ashtrayProfile, ashtrayDimensions, metalAshtrayProfile, metalAshtrayDimensions, applyNotches } from '../tabletop/ashtrayModel.js';

// Ashtray that holds the life gems: a lathe mesh plus a fixed Rapier body with a triangle-mesh collider built
// from the same geometry, so gems rest exactly on what you see (including the metal rim notches).
// Two styles (config.style): 'wood' (top-level config values) and 'metal' (config.metal).
// Position = centre of the lifeTray zone (config.tabletop.zones.lifeTray).
export class Ashtray {
  // envMap: reflections for the metal (the gems' environment map is reused, nothing new is created).
  constructor({ scene, physics, config, zone, envMap = null }) {
    this.scene = scene;
    this.physics = physics;
    this.config = config; // config.gems.ashtray
    this.zone = zone;
    // One material per style, made once. Wood = the table's procedural wood, own instance.
    this.materials = {
      wood: createTableMaterial({ color: config.color, roughness: config.roughness, bumpScale: 0.3 }),
      metal: new THREE.MeshStandardMaterial({ metalness: 1, envMap }),
    };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.materials.wood);
    this.mesh.name = 'ashtray';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.body = null;
    this.rebuild();
  }

  get center() { return { x: this.zone.x, z: this.zone.z }; }
  get style() { return this.config.style === 'metal' ? 'metal' : 'wood'; }

  // Shape, collider and position from the config (after a panel edit, reset or zone move).
  rebuild() {
    const metal = this.style === 'metal';
    const c = metal ? this.config.metal : this.config;
    this.dims = metal ? metalAshtrayDimensions(c) : ashtrayDimensions(c);
    const profile = (metal ? metalAshtrayProfile(c) : ashtrayProfile(c)).map(([r, y]) => new THREE.Vector2(r, y));
    const geometry = new THREE.LatheGeometry(profile, Math.max(12, Math.round(c.segments)));
    if (metal && c.notches > 0) {
      applyNotches(geometry.attributes.position.array, c);
      geometry.computeVertexNormals();
    }
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    this.mesh.material = this.materials[this.style];
    this.mesh.position.set(this.zone.x, 0, this.zone.z);
    this.applyMaterial();

    const { RAPIER, world } = this.physics;
    if (this.body) world.removeRigidBody(this.body); // also removes its collider
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(this.zone.x, 0, this.zone.z));
    const vertices = new Float32Array(geometry.attributes.position.array);
    const indices = new Uint32Array(geometry.index.array);
    world.createCollider(RAPIER.ColliderDesc.trimesh(vertices, indices).setFriction(metal ? 0.35 : 0.6).setRestitution(metal ? 0.25 : 0.1), this.body);
    this._signature = this.signature();
  }

  // Colour / roughness only (no new collider).
  applyMaterial() {
    const c = this.style === 'metal' ? this.config.metal : this.config;
    const m = this.materials[this.style];
    m.color.set(c.color);
    m.roughness = c.roughness;
  }

  // Changes when anything the shape or position depends on changes.
  signature() {
    const c = this.config, m = c.metal;
    return [this.zone.x, this.zone.z, c.style, c.diameter, c.height, c.rimWidth, c.floorThickness, c.wallSlope, c.segments,
      m.diameter, m.height, m.wallThickness, m.floorThickness, m.baseStep, m.notches, m.notchWidth, m.notchDepth, m.segments].join(',');
  }

  get needsRebuild() { return this.signature() !== this._signature; }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    const wood = this.materials.wood;
    wood.map?.dispose();
    wood.bumpMap?.dispose();
    wood.dispose();
    this.materials.metal.dispose();
    if (this.body) this.physics.world.removeRigidBody(this.body);
    this.body = null;
  }
}
