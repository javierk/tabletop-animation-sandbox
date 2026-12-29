import * as THREE from 'three';
import { createEdgeMaterial } from '../materials/CardMaterial.js';

function roundedRectShape(w, h, r) {
  const x = -w / 2, y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// Map the face's xy position to 0..1 UVs so a texture covers the whole card.
function applyFaceUVs(geometry, w, h) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  uv.needsUpdate = true;
}

// Geometry and edge material shared by every card (one copy, not one per card).
// Card = extruded body (edge material) + a thin front face + a thin back face.
export class CardResources {
  constructor(config) {
    this.config = config;
    this.edgeMaterial = createEdgeMaterial(config);
    this._build();
  }

  _build() {
    const { width: w, height: h, thickness: t, cornerRadius: r } = this.config;
    const shape = roundedRectShape(w, h, r);
    this.bodyGeometry = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 8 });
    this.bodyGeometry.translate(0, 0, -t / 2);
    this.faceGeometry = new THREE.ShapeGeometry(shape, 8);
    applyFaceUVs(this.faceGeometry, w, h);
    this.backGeometry = new THREE.ShapeGeometry(shape, 8);
    this.backGeometry.rotateY(Math.PI); // faces -Z; UVs computed after so the art is not mirrored
    applyFaceUVs(this.backGeometry, w, h);
  }

  _disposeGeometry() {
    this.bodyGeometry.dispose();
    this.faceGeometry.dispose();
    this.backGeometry.dispose();
  }

  // Rebuild after width/height/thickness/radius changed, and update all cards.
  rebuild(cards) {
    const oldBody = this.bodyGeometry, oldFace = this.faceGeometry, oldBack = this.backGeometry;
    this._build();
    for (const card of cards) card.applyResources(this);
    oldBody.dispose(); oldFace.dispose(); oldBack.dispose();
  }

  dispose() {
    this._disposeGeometry();
    this.edgeMaterial.dispose();
  }
}
