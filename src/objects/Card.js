import * as THREE from 'three';
import { CardState, canTransition } from './cardStates.js';
import { createFaceMaterial } from '../materials/CardMaterial.js';

const FACE_OFFSET = 0.0004; // faces sit just outside the body to avoid z-fighting
let nextId = 1;

// One physical card. Hierarchy:
//   root  (position / yaw / flat-or-inspect pitch / scale   <- GSAP drives this)
//    └ tilt  (small hover / pointer tilt)
//       ├ body  (extruded rounded rectangle, edge material, casts shadow, raycast target)
//       ├ front (face texture, +Z)
//       └ back  (back texture, -Z)
// Face-up lying flat: root.rotation.x = -PI/2 (front faces +Y, top edge points away from player).
// No gameplay rules live here.
export class Card {
  constructor({ id, label, frontTexture, backTexture, resources, config }) {
    this.id = id ?? `card-${nextId++}`;
    this.label = label ?? this.id;
    this.config = config; // runtime config.cards.card
    this.state = CardState.IDLE;
    this.faceUp = false;
    this.interactable = false; // set by whoever owns the card (e.g. only the deck's top card)

    // Original resting transform on the table / deck.
    this.home = { position: new THREE.Vector3(), yaw: 0 };
    // Where the current move is heading (informational; written by CardAnimations).
    this.target = { position: new THREE.Vector3(), yaw: 0, rotX: 0, scale: 1 };

    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);

    // Procedural art is kept so custom art can always be removed again.
    this.proceduralFront = frontTexture;
    this.proceduralBack = backTexture;
    this.edgeMaterial = null; // own clone, only created when this card gets a custom edge
    this.sharedEdgeMaterial = resources.edgeMaterial;
    this.frontMaterial = createFaceMaterial(frontTexture, config);
    this.backMaterial = createFaceMaterial(backTexture, config);
    this.body = new THREE.Mesh(resources.bodyGeometry, resources.edgeMaterial);
    this.front = new THREE.Mesh(resources.faceGeometry, this.frontMaterial);
    this.back = new THREE.Mesh(resources.backGeometry, this.backMaterial);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.front.receiveShadow = this.back.receiveShadow = true;
    // Only the body is a raycast target, so a pointer hit always maps to one card.
    this.front.raycast = this.back.raycast = () => {};
    this.body.userData.card = this;
    this.tilt.add(this.body, this.front, this.back);
    this.applyResources(resources);

    this._highlight = 0;
  }

  applyResources(resources) {
    this.body.geometry = resources.bodyGeometry;
    this.front.geometry = resources.faceGeometry;
    this.back.geometry = resources.backGeometry;
    const half = this.config.thickness / 2 + FACE_OFFSET;
    this.front.position.z = half;
    this.back.position.z = -half;
  }

  // Rotation about X that lays the card flat with the right side up.
  get restRotX() {
    return this.faceUp ? -Math.PI / 2 : Math.PI / 2;
  }

  get highlight() { return this._highlight; }
  set highlight(v) {
    this._highlight = v;
    this.frontMaterial.emissiveIntensity = v;
    this.backMaterial.emissiveIntensity = v;
  }

  setRoughness(v) {
    this.frontMaterial.roughness = this.backMaterial.roughness = v;
  }

  // Swap the picture on one side ('front' | 'back'). null = back to the procedural art.
  // Only changes the material's map: geometry, transforms and animation are untouched.
  setFaceMap(side, texture) {
    const material = side === 'front' ? this.frontMaterial : this.backMaterial;
    material.map = texture ?? (side === 'front' ? this.proceduralFront : this.proceduralBack);
    material.needsUpdate = true;
  }

  // Own edge look for this card. Any field left out stays as it is. Cards that never call this
  // keep sharing the one edge material.
  setEdge({ color, roughness, metalness } = {}) {
    if (!this.edgeMaterial) {
      this.edgeMaterial = this.sharedEdgeMaterial.clone();
      this.body.material = this.edgeMaterial;
    }
    if (color !== undefined) this.edgeMaterial.color.set(color);
    if (roughness !== undefined) this.edgeMaterial.roughness = roughness;
    if (metalness !== undefined) this.edgeMaterial.metalness = metalness;
  }

  resetEdge() {
    if (!this.edgeMaterial) return;
    this.body.material = this.sharedEdgeMaterial;
    this.edgeMaterial.dispose();
    this.edgeMaterial = null;
  }

  // Validated state change. Returns false (and warns) for an illegal transition.
  setState(next) {
    if (!canTransition(this.state, next)) {
      console.warn(`[Card ${this.id}] illegal transition ${this.state} -> ${next}`);
      return false;
    }
    this.state = next;
    return true;
  }

  // Skip validation: only for resets, after all animations were killed.
  forceState(next) { this.state = next; }

  // A card held up to the camera would throw a huge distracting shadow on the
  // table, so CardAnimations turns it off while the card is in the air.
  setShadow(on) { this.body.castShadow = on; }

  // Instantly place the card at its home transform.
  snapToHome() {
    this.root.position.copy(this.home.position);
    this.root.rotation.set(this.restRotX, this.home.yaw, 0);
    this.root.scale.setScalar(1);
    this.tilt.rotation.set(0, 0, 0);
    this.highlight = 0;
    this.setShadow(true);
  }

  dispose() {
    this.root.removeFromParent();
    this.frontMaterial.dispose(); // textures are shared and owned by AssetManager
    this.backMaterial.dispose();
    this.edgeMaterial?.dispose();
  }
}
