import * as THREE from 'three';
import { ZONE_NAMES, ZONE_COLORS, zoneCorners, zonesSignature } from './zones.js';

// Debug view: a coloured outline on the table for every zone. Hidden by default.
export class ZoneOutlines {
  constructor(scene, zonesConfig) {
    this.zones = zonesConfig;
    this.group = new THREE.Group();
    this.group.name = 'zoneOutlines';
    this.group.visible = false;
    scene.add(this.group);
    this.signature = '';
    this.sync();
  }

  get visible() { return this.group.visible; }
  set visible(v) { this.group.visible = !!v; }

  // Redraw only when a zone changed (cheap enough to call every frame).
  sync() {
    const sig = zonesSignature(this.zones);
    if (sig === this.signature) return;
    this.signature = sig;
    this._clear();
    for (const name of ZONE_NAMES) {
      const points = zoneCorners(this.zones[name]).map(([x, z]) => new THREE.Vector3(x, 0.03, z));
      const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
        new THREE.LineBasicMaterial({ color: ZONE_COLORS[name] }));
      line.name = `zone:${name}`;
      this.group.add(line);
    }
  }

  _clear() {
    for (const line of [...this.group.children]) {
      this.group.remove(line);
      line.geometry.dispose();
      line.material.dispose();
    }
  }

  dispose() {
    this._clear();
    this.group.removeFromParent();
  }
}
