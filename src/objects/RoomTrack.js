import * as THREE from 'three';
import { createTrackAtlas } from '../materials/TrackAtlas.js';
import { BLANK_CELL, TRACK_COUNT, atlasIndex, cellRect, layoutKey, markVisited, plaqueTemplate, trackFrame, trackPositions } from '../tabletop/trackModel.js';
import { spaceAt } from '../tabletop/state/hero.js';
import { createRng, effectiveAmount, seedFor } from '../tabletop/variation.js';
import { DEG } from '../utils/math.js';

const LAYOUT_OWNER = 'roomTrack:layout';

// The room track view: start marker + 18 plaques in a straight line, drawn as ONE merged mesh with ONE
// atlas texture (one draw call). Each plaque has its own seeded irregular outline and slight yaw.
// State lives in TabletopComponents; `animate(kind, payload)` mirrors hero moves into the "visited" marks.
// Positions come from trackModel (origin + direction * index * spacing); switching layout slides the plaques.
export class RoomTrack {
  constructor({ scene, animationManager, config, zones, imperfection }) {
    this.scene = scene;
    this.manager = animationManager;
    this.config = config; // config.tabletop.track
    this.zones = zones; // config.tabletop.zones (roomTrack)
    this.imperfection = imperfection; // config.tabletop.imperfection
    this.visited = new Set();
    this.display = trackPositions(config, zones.roomTrack); // what is drawn now: [{x, z}] per index
    this._layoutVersion = 0;
    this._lookKey = null;
    this._layoutKey = layoutKey(config, zones.roomTrack);
    this._side = `${config.layout}|${config.side}`;

    this.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: config.wood.roughness });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.name = 'roomTrack';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // vertices move every frame during a layout slide
    scene.add(this.mesh);
    this.rebuild();
  }

  get amount() { return effectiveAmount(this.imperfection.amount); }

  // Everything that changes the look of the plaques (not where they are).
  lookKey() {
    const { layout, side, inset, spacing, verticalX, verticalStartZ, transition, ...look } = this.config;
    return JSON.stringify([look, this.imperfection]);
  }

  // Called every frame: rebuilds after a look change, repositions after a layout change.
  update() {
    if (this.lookKey() !== this._lookKey) this.rebuild();
    const key = layoutKey(this.config, this.zones.roomTrack);
    if (key !== this._layoutKey) this._relayout(key);
  }

  // Position of a space right now (hero code puts the miniature here). y is the top surface of the plaque.
  positionOf(index) {
    const p = this.display[Math.min(TRACK_COUNT - 1, Math.max(0, index))];
    return { x: p.x, y: this.config.plaque.height, z: p.z };
  }

  // Unit direction of travel along the track in the active layout: { x, z }.
  direction() { return trackFrame(this.config, this.zones.roomTrack).dir; }

  _color(index, tone) {
    const cfg = this.config, space = spaceAt(index);
    const c = new THREE.Color(space.type === 'rest' ? cfg.wood.restColor : cfg.wood.color);
    c.multiplyScalar(tone);
    if (this.visited.has(index) && cfg.visited.mode === 'darker') c.multiplyScalar(1 - cfg.visited.amount);
    return c;
  }

  rebuild() {
    const cfg = this.config, { size, height } = cfg.plaque, amount = this.amount;
    this.mesh.geometry.dispose();
    this.atlas?.texture.dispose();
    this.atlas = createTrackAtlas({ amount, seed: this.imperfection.seed });
    const map = this.atlas.texture;
    this.material.map = map;
    this.material.bumpMap = map;
    this.material.bumpScale = cfg.wood.carveDepth;
    this.material.roughness = cfg.wood.roughness;
    this.material.needsUpdate = true;

    const blank = cellRect(BLANK_CELL);
    const positions = [], uvs = [], colors = [], indices = [];
    this._local = []; // per plaque: { start, template (rotated), tone }
    for (let i = 0; i < TRACK_COUNT; i++) {
      const seed = seedFor(`track-${i}`, this.imperfection.seed);
      const rng = createRng(seed ^ 0x9e3779b9);
      const t = plaqueTemplate({ size, height, amount, seed });
      const yaw = (rng() * 2 - 1) * amount * 9 * DEG, cos = Math.cos(yaw), sin = Math.sin(yaw);
      const rotate = (arr) => { const out = arr.slice(); for (let k = 0; k < out.length; k += 3) { const x = out[k], z = out[k + 2]; out[k] = x * cos + z * sin; out[k + 2] = -x * sin + z * cos; } return out; };
      const local = rotate(t.positions), notch = rotate(t.notch);
      const rect = cellRect(atlasIndex(i));
      const start = positions.length / 3;
      for (let v = 0; v < t.vertexCount; v++) {
        positions.push(0, 0, 0);
        const u = t.uv[v * 2], w = t.uv[v * 2 + 1];
        if (t.uvTop[v]) uvs.push(rect.u0 + u * (rect.u1 - rect.u0), rect.v0 + w * (rect.v1 - rect.v0));
        else uvs.push((blank.u0 + blank.u1) / 2, (blank.v0 + blank.v1) / 2);
      }
      for (let v = 0; v < 4; v++) { positions.push(0, 0, 0); uvs.push((blank.u0 + blank.u1) / 2, (blank.v0 + blank.v1) / 2); }
      for (const idx of t.indices) indices.push(start + idx);
      for (const idx of t.notchIndices) indices.push(start + t.vertexCount + idx);
      for (let v = 0; v < t.vertexCount + 4; v++) colors.push(1, 1, 1);
      this._local.push({ start, local, notch, count: t.vertexCount, tone: 1 + (rng() * 2 - 1) * 0.1 * (0.4 + amount), height });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    this.mesh.geometry = g;
    this._writePositions();
    this._writeColors();
    this._lookKey = this.lookKey();
  }

  // Vertex positions = rotated template + the plaque's current centre. Notch vertices collapse unless shown.
  _writePositions() {
    const pos = this.mesh.geometry.attributes.position, notchMode = this.config.visited.mode === 'notch';
    this._local.forEach((p, i) => {
      const { x: cx, z: cz } = this.display[i];
      for (let v = 0; v < p.count; v++) pos.setXYZ(p.start + v, cx + p.local[v * 3], p.local[v * 3 + 1], cz + p.local[v * 3 + 2]);
      const show = notchMode && this.visited.has(i);
      for (let v = 0; v < 4; v++) {
        if (show) pos.setXYZ(p.start + p.count + v, cx + p.notch[v * 3], p.notch[v * 3 + 1], cz + p.notch[v * 3 + 2]);
        else pos.setXYZ(p.start + p.count + v, cx, p.height, cz);
      }
    });
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  _writeColors() {
    const col = this.mesh.geometry.attributes.color, dark = new THREE.Color(this.config.visited.notchColor);
    this._local.forEach((p, i) => {
      const c = this._color(i, p.tone);
      for (let v = 0; v < p.count; v++) col.setXYZ(p.start + v, c.r, c.g, c.b);
      for (let v = 0; v < 4; v++) col.setXYZ(p.start + p.count + v, dark.r, dark.g, dark.b);
    });
    col.needsUpdate = true;
  }

  // Slides to the new positions when layout or side changed; other position edits (spacing, inset, zone) snap.
  _relayout(key) {
    const to = trackPositions(this.config, this.zones.roomTrack);
    const side = `${this.config.layout}|${this.config.side}`;
    const slide = side !== this._side && this.config.transition.duration > 0;
    this._layoutKey = key;
    this._side = side;
    const version = ++this._layoutVersion;
    this.manager.cancel(LAYOUT_OWNER);
    if (!slide) { this._snap(to); return; }
    const from = this.display.map((p) => ({ ...p })), p = { t: 0 };
    this.manager.run(LAYOUT_OWNER, (tl) => {
      tl.to(p, {
        t: 1, duration: this.config.transition.duration, ease: 'power2.inOut',
        onUpdate: () => { this.display = from.map((a, i) => ({ x: a.x + (to[i].x - a.x) * p.t, z: a.z + (to[i].z - a.z) * p.t })); this._writePositions(); },
      });
    }).then((done) => { if (!done && version === this._layoutVersion) this._snap(to); });
  }

  _snap(to) {
    this.display = to.map((p) => ({ ...p }));
    this._writePositions();
  }

  // Component animation hook (TabletopComponents.setAnimator, element 'hero').
  animate(kind, payload) {
    if (kind === 'move') this.markVisited(payload.from, payload.to);
    else if (kind === 'reset') this.clearVisited();
    return Promise.resolve(true);
  }

  markVisited(from, to) {
    markVisited(this.visited, from, to);
    this._refreshVisited();
  }

  clearVisited() {
    if (!this.visited.size) return;
    this.visited.clear();
    this._refreshVisited();
  }

  _refreshVisited() {
    this._writeColors();
    this._writePositions(); // shows or hides the notch bars
  }

  // Scene reset or "finish animations now": land the layout slide at its end.
  settle() {
    this.manager.cancel(LAYOUT_OWNER);
    this._snap(trackPositions(this.config, this.zones.roomTrack));
  }

  dispose() {
    this.manager.cancel(LAYOUT_OWNER);
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.atlas?.texture.dispose();
    this.material.dispose();
  }
}
