import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CardState, canTransition } from './cardStates.js';
import { createRng, shapeGeometry, chipEdges, displaceGeometry } from '../tabletop/variation.js';

let nextId = 1;

// Handmade token geometry: low-segment lathe (disc with an irregular bevel), then slight ovality, uneven thickness,
// edge chips and surface unevenness, all seeded by the relic id. Built lying in XZ, then turned so the carved face
// points along +Z (like a card front), so the card hover/inspect code can drive it unchanged.
// Groups: 0 = sides + back (plain material), 1 = top face (carved icon).
export function buildTokenGeometry({ diameter, thickness, bevel, chipCount, chipSize }, { amount, seed }) {
  const rng = createRng(seed);
  const r = diameter / 2, h = thickness / 2;
  const bt = bevel * (0.6 + rng() * 0.8), bb = bevel * (0.6 + rng() * 0.8); // uneven top / bottom bevel
  const profile = [
    [0, -h], [r * 0.5, -h], [r - bb, -h], [r, -h + bb], [r, h - bt], [r - bt, h], [r * 0.7, h], [r * 0.4, h], [0, h],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const firstFace = 5; // profile segments from [r - bt, h] inwards are the top face
  const segments = 22;
  const lathe = new THREE.LatheGeometry(profile, segments);

  // Reorder triangles so the face ones form their own group. Lathe order: per segment i, per profile segment j, 2 triangles.
  const src = lathe.index.array, perSeg = profile.length - 1;
  const side = [], face = [];
  for (let t = 0; t < src.length / 3; t++) {
    const j = Math.floor((t % (perSeg * 2)) / 2);
    (j >= firstFace ? face : side).push(src[t * 3], src[t * 3 + 1], src[t * 3 + 2]);
  }
  lathe.setIndex([...side, ...face]);

  // Planar UVs seen from above: the texture spans the token face; canvas top = far edge (-Z).
  const pos = lathe.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = 0.5 + pos.getX(i) / diameter;
    uv[i * 2 + 1] = 0.5 - pos.getZ(i) / diameter;
  }
  lathe.deleteAttribute('normal');
  lathe.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const geometry = mergeVertices(lathe); // closes the lathe seam so normals are smooth
  lathe.dispose();
  geometry.clearGroups();
  geometry.addGroup(0, side.length, 0);
  geometry.addGroup(side.length, face.length, 1);

  shapeGeometry(geometry, { amount, seed: seed + 1 });
  chipEdges(geometry, { amount, seed: seed + 2, maxChips: chipCount, radius: chipSize });
  displaceGeometry(geometry, { amount, seed: seed + 3, size: diameter, strength: 0.025, frequency: 3 });
  geometry.rotateX(Math.PI / 2); // +Y (face) -> +Z
  geometry.computeVertexNormals();
  return geometry;
}

// One relic token. Same shape of object as Card (root / tilt / body, state, home, highlight, snapToHome...), so
// SelectionManager + CardAnimations hover and inspect it exactly like a card. Never flips (flippable = false).
export class RelicToken {
  constructor({ relicId, slot, geometry, materials, config }) {
    this.id = `relic-${nextId++}:${relicId}`;
    this.relicId = relicId;
    this.slot = slot;
    this.isRelic = true;
    this.flippable = false;
    this.config = config; // config.tabletop.relics
    this.state = CardState.IDLE;
    this.faceUp = true;
    this.interactable = false;
    this.disposed = false;
    this.home = { position: new THREE.Vector3(), yaw: 0 };
    this.target = { position: new THREE.Vector3(), yaw: 0, rotX: 0, scale: 1 };

    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.root.name = `relic:${relicId}`;
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.body = new THREE.Mesh(geometry, []);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.body.userData.card = this; // RaycastManager maps a hit back to its owner through this
    this.tilt.add(this.body);
    this._highlight = 0;
    this.setLook(geometry, materials);
  }

  // Shared geometry + library materials; the token keeps its own material clones (for its hover glow).
  setLook(geometry, [side, face]) {
    for (const m of this.body.material) m.dispose();
    this.body.geometry = geometry;
    this.body.material = [side.clone(), face.clone()];
    this.highlight = this._highlight;
  }

  get restRotX() { return -Math.PI / 2; } // always face up
  get inspectScale() { return this.config.inspectScale; } // extra enlargement while inspected (tokens are small)
  get hoverHalfHeight() { return this.config.token.diameter / 2; } // for the hover lift that avoids clipping

  get highlight() { return this._highlight; }
  set highlight(v) {
    this._highlight = v;
    for (const m of this.body.material) m.emissiveIntensity = v;
  }

  setState(next) {
    if (!canTransition(this.state, next)) {
      console.warn(`[RelicToken ${this.id}] illegal transition ${this.state} -> ${next}`);
      return false;
    }
    this.state = next;
    return true;
  }

  forceState(next) { this.state = next; }
  setShadow(on) { this.body.castShadow = on; }

  snapToHome() {
    this.root.position.copy(this.home.position);
    this.root.rotation.set(this.restRotX, this.home.yaw, 0);
    this.root.scale.setScalar(1);
    this.tilt.rotation.set(0, 0, 0);
    this.highlight = 0;
    this.setShadow(true);
  }

  // Geometry and textures belong to the board's caches; only the material clones are the token's own.
  dispose() {
    this.disposed = true;
    this.interactable = false;
    this.root.removeFromParent();
    for (const m of this.body.material) m.dispose();
  }
}
