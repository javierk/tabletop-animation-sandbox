import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createDiceMaterials, applyDiceMaterialConfig } from '../materials/DiceMaterial.js';
import { D6_FACES, PIP_LAYOUTS, groupIndexForValue, faceIndexForValue } from './diceFaces.js';

const PIP_RADIUS = 0.085; // in unit-cube space, scaled by die size
const PIP_SPACING = 0.25; // distance of an outer pip from the face centre
const PIP_LIFT = 0.002; // keeps the flat pip disc from z-fighting with the face

// Geometry and materials shared by every die. Geometry is built for a die of
// edge 1 and scaled per die, so changing the size never rebuilds it.
// Rebuild (new DiceResources) only if the bevel changes.
export class DiceResources {
  constructor(config) {
    this.config = config;
    this.materials = createDiceMaterials(config);
    this.bodyGeometry = new RoundedBoxGeometry(1, 1, 1, 4, config.bevel);
    this.pipGeometry = buildPipGeometry();
  }

  applyConfig() {
    applyDiceMaterialConfig(this.materials, this.config);
  }

  // Body material of the face that holds `value` (looked up by normal, never by index = value).
  faceMaterial(value) { return this.materials.faces[groupIndexForValue(value)]; }

  // Pip material of that face; hiding it hides only that face's pips.
  pipMaterial(value) { return this.materials.pips[faceIndexForValue(value)]; }

  dispose() {
    this.bodyGeometry.dispose();
    this.pipGeometry.dispose();
    this.materials.faces.forEach((m) => m.dispose());
    this.materials.pips.forEach((m) => m.dispose());
  }
}

// All 21 pips merged into one geometry with one group per face (group i = D6_FACES[i], so it
// matches materials.pips). Still one draw call per face for the pips of a die.
function buildPipGeometry() {
  const disc = new THREE.CircleGeometry(PIP_RADIUS, 20); // faces +Z
  const perFace = [];
  const forward = new THREE.Vector3(0, 0, 1);
  for (const { value, normal } of D6_FACES) {
    const n = new THREE.Vector3(...normal);
    const q = new THREE.Quaternion().setFromUnitVectors(forward, n);
    const parts = [];
    for (const [px, py] of PIP_LAYOUTS[value]) {
      const offset = new THREE.Vector3(px * PIP_SPACING * 2, py * PIP_SPACING * 2, 0).applyQuaternion(q);
      const matrix = new THREE.Matrix4().compose(
        offset.addScaledVector(n, 0.5 + PIP_LIFT),
        q,
        new THREE.Vector3(1, 1, 1),
      );
      parts.push(disc.clone().applyMatrix4(matrix));
    }
    perFace.push(mergeGeometries(parts));
    parts.forEach((p) => p.dispose());
  }
  disc.dispose();
  const merged = mergeGeometries(perFace, true); // useGroups: one group per face
  perFace.forEach((g) => g.dispose());
  return merged;
}

// One D6: a bevelled mesh plus a Rapier body whose collider matches it.
// Needs the PhysicsWorld; moving/throwing is step 3 (DicePhysics).
export class Dice {
  constructor({ scene, physics, resources, config, position = { x: 0, y: 2, z: 0 } }) {
    this.scene = scene;
    this.physics = physics;
    this.config = config; // runtime config.dice.die
    this.type = 'd6';

    this.mesh = new THREE.Group();
    const body = new THREE.Mesh(resources.bodyGeometry, resources.materials.faces);
    const pips = new THREE.Mesh(resources.pipGeometry, resources.materials.pips);
    body.castShadow = pips.castShadow = true;
    body.receiveShadow = pips.receiveShadow = true;
    this.mesh.add(body, pips);
    scene.add(this.mesh);

    const { RAPIER, world } = physics;
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(position.x, position.y, position.z)
        .setLinearDamping(config.linearDamping)
        .setAngularDamping(config.angularDamping)
        .setCcdEnabled(true), // fast throws must not tunnel through the table
    );
    this.collider = world.createCollider(this._colliderDesc(), this.body);
    this.applySize();
    this.syncMesh();
  }

  // Rounded cuboid = box with the same corner radius as the mesh bevel.
  _colliderDesc() {
    const { RAPIER } = this.physics;
    const { size, bevel, mass, friction, restitution } = this.config;
    const r = bevel * size;
    const h = size / 2 - r;
    return RAPIER.ColliderDesc.roundCuboid(h, h, h, r)
      .setMass(mass)
      .setFriction(friction)
      .setRestitution(restitution);
  }

  // Re-read size/friction/restitution/mass from config (panel or restore defaults).
  applyConfig() {
    this.physics.world.removeCollider(this.collider, true);
    this.collider = this.physics.world.createCollider(this._colliderDesc(), this.body);
    this.body.setLinearDamping(this.config.linearDamping);
    this.body.setAngularDamping(this.config.angularDamping);
    this.applySize();
  }

  applySize() {
    this.mesh.scale.setScalar(this.config.size);
  }

  // Copy the physics pose to the mesh (call every frame while the die is alive).
  syncMesh() {
    const t = this.body.translation();
    const r = this.body.rotation();
    this.mesh.position.set(t.x, t.y, t.z);
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  dispose() {
    this.scene.remove(this.mesh);
    // Removing the body also removes its collider; geometry/materials are shared, not freed here.
    this.physics.world.removeRigidBody(this.body);
    this.body = null;
    this.collider = null;
  }
}
