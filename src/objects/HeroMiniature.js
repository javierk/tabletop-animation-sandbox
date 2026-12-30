import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CardState } from './cardStates.js';
import { createTableMaterial } from '../materials/TableMaterial.js';
import { createRng, displaceGeometry, effectiveAmount } from '../tabletop/variation.js';
import { HERO_DEFINITIONS, resolveHero } from '../tabletop/heroDefinitions.js';
import { REST_INDICES } from '../tabletop/state/hero.js';

const DEG = Math.PI / 180;
const HIGHLIGHT = new THREE.Color('#ffb454'); // same glow colour as the cards
const METAL_COLORS = { pewter: '#8d9096', bronze: '#a8783f' };
const TONE = { body: 1, accent: 0.72, light: 1.25, dark: 0.42 }; // multipliers on the wood / metal colour
const MOVE = 'hero:move', SWAP = 'hero:swap', PULSE = 'hero:restPulse';

function partGeometry(p) {
  const [a, b, c] = p.size;
  switch (p.shape) {
    case 'cylinder': return new THREE.CylinderGeometry(a, b, c, p.segments ?? 7, 1);
    case 'cone': return new THREE.ConeGeometry(a, b, p.segments ?? 6, 1);
    case 'sphere': return new THREE.SphereGeometry(a, p.segments ?? 6, Math.max(3, (p.segments ?? 6) - 2));
    default: return new THREE.BoxGeometry(a, b, c);
  }
}

// One merged, flat-shaded mesh per hero: each part is a low-segment primitive, slightly skewed per seed,
// then the whole figure gets a low-frequency displacement (asymmetry, uneven base). Non-indexed, so
// computeVertexNormals gives one normal per facet: the "knife marks". Colours are vertex colours:
// tone per part, darker recesses (low / downward-facing), lighter polished or worn high points, and a
// small random shade per facet. Centred on its bounding box (the card inspect code holds objects by
// their centre); the base bottom is at -halfHeight.
export function buildHeroGeometry(def, { height, amount, seed, mode, baseColor, recess, highlight }) {
  const rng = createRng(def.seed + seed * 7919);
  const base = new THREE.Color(baseColor), rim = new THREE.Color(def.baseRimColour), tmp = new THREE.Color();
  const parts = def.parts.map((p) => {
    const g = partGeometry(p).toNonIndexed();
    const j = () => (rng() * 2 - 1) * amount;
    g.scale(1 + j() * 0.08, 1 + j() * 0.08, 1 + j() * 0.08);
    const r = p.rot ?? [0, 0, 0];
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(
      (r[0] + j() * 6) * DEG, (r[1] + j() * 10) * DEG, (r[2] + j() * 6) * DEG,
    )));
    g.translate(p.pos[0], p.pos[1], p.pos[2]);
    const color = p.tone === 'rim' ? rim : tmp.copy(base).multiplyScalar(TONE[p.tone]);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) { col[i] = color.r; col[i + 1] = color.g; col[i + 2] = color.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  const geometry = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  displaceGeometry(geometry, { amount, seed: def.seed + seed, size: 1, strength: 0.035, frequency: 5 });
  geometry.scale(def.proportions.width * height, def.proportions.height * height, def.proportions.width * height);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const top = box.max.y, bottom = box.min.y;

  // Shading baked into the vertex colours, one shade per triangle (3 vertices).
  const pos = geometry.attributes.position, nrm = geometry.attributes.normal, col = geometry.attributes.color;
  for (let t = 0; t < pos.count; t += 3) {
    const facet = 1 + (rng() * 2 - 1) * 0.07 * amount;
    for (let k = t; k < t + 3; k++) {
      const ny = nrm.getY(k), up = (pos.getY(k) - bottom) / (top - bottom);
      let f = facet * (1 - recess * 0.45 * Math.max(0, -ny) - recess * 0.35 * (1 - up) ** 2);
      f *= 1 + highlight * (mode === 'metal' ? 0.9 : 0.35) * Math.max(0, ny) ** 3 * up;
      col.setXYZ(k, col.getX(k) * f, col.getY(k) * f, col.getZ(k) * f);
    }
  }
  geometry.translate(0, -(top + bottom) / 2, 0);
  geometry.userData.halfHeight = (top - bottom) / 2;
  return geometry;
}

const lerp = (a, b, t) => a + (b - a) * t;
const shortestTo = (from, to) => from + ((((to - from + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;

// The hero miniature standing on the room track. Same shape of object as Card (root / tilt / body, state,
// home, highlight, snapToHome...), so SelectionManager + CardAnimations hover and inspect it like a card.
// State lives in TabletopComponents; animate(kind, payload) (element 'hero') plays the moves and keeps the
// track's visited marks in step (it calls roomTrack.markVisited / clearVisited).
export class HeroMiniature {
  constructor({ scene, animationManager, selection, raycast, roomTrack, heroApi, config, imperfection, envMap = null }) {
    this.scene = scene;
    this.manager = animationManager;
    this.selection = selection;
    this.roomTrack = roomTrack;
    this.heroApi = heroApi;
    this.config = config; // config.tabletop.hero
    this.imperfection = imperfection;
    this.id = 'hero-miniature';
    this.isHero = true;
    this.flippable = false;
    this.faceUp = true;
    this.state = CardState.IDLE;
    this.interactable = true;
    this.home = { position: new THREE.Vector3(), yaw: 0 };
    this.target = { position: new THREE.Vector3(), yaw: 0, rotX: 0, scale: 1 };
    this.geometries = new Map(); // hero id -> geometry (cleared when the look changes)
    this.heroId = resolveHero(heroApi.get().heroId).id;
    this.index = heroApi.get().position; // the space the figure stands on (or is heading to while moving)
    this._moving = false;
    this._moveTarget = null;
    this._facing = 1; // +1 faces forward along the track, -1 back (direction of the last move)
    this._version = 0; // bumped by reset / settle: running move loops stop
    this._highlight = 0;

    // Wood: the table's grain only as relief (its colour map would darken the figure and show plank seams).
    this.woodMaterial = createTableMaterial({ color: '#ffffff', roughness: config.wood.roughness, bumpScale: 0.12 });
    this.woodMaterial.map.dispose();
    this.woodMaterial.map = null;
    this.metalMaterial = new THREE.MeshStandardMaterial({ roughness: config.metal.roughness, metalness: 0.9, envMap, envMapIntensity: 1 });
    for (const m of [this.woodMaterial, this.metalMaterial]) Object.assign(m, { vertexColors: true, flatShading: true, emissive: HIGHLIGHT, emissiveIntensity: 0 });

    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.root.name = 'hero';
    this.tilt = new THREE.Group();
    this.root.add(this.tilt);
    this.body = new THREE.Mesh(new THREE.BufferGeometry(), this.woodMaterial);
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.body.userData.card = this; // RaycastManager maps a hit back to its owner through this
    this.tilt.add(this.body);
    scene.add(this.root);

    // Kept in the scene at intensity 0, so the pulse does not change the light count (no shader recompile).
    this.light = new THREE.PointLight(config.restPulse.color, 0, config.restPulse.distance, 2);
    scene.add(this.light);

    const previous = raycast.getExtraTargets;
    raycast.getExtraTargets = () => [...previous(), this.body];
    this.rebuild();
    this._followTrack(true);
    this.snapToHome();
  }

  get amount() { return effectiveAmount(this.imperfection.amount, this.config.imperfection >= 0 ? this.config.imperfection : undefined); }
  get definition() { return resolveHero(this.heroId); }

  // ---- card-like interface (hover / inspect) ----
  get restRotX() { return 0; }
  get inspectScale() { return this.config.inspectScale; }
  get hoverHalfHeight() { return this.body.geometry.userData.halfHeight ?? 0.15; }
  get highlight() { return this._highlight; }
  set highlight(v) { this._highlight = v; this.body.material.emissiveIntensity = v; }
  setState(next) { this.state = next; return true; } // the figure accepts any state the card code asks for
  forceState(next) { this.state = next; }
  setShadow(on) { this.body.castShadow = on; }
  snapToHome() {
    this.root.position.copy(this.home.position);
    this.root.rotation.set(0, this.home.yaw, 0);
    this.root.scale.setScalar(1);
    this.tilt.rotation.set(0, 0, 0);
    this.highlight = 0;
    this.setShadow(true);
  }

  // ---- look ----
  signature() {
    const { motion, restPulse, inspectScale, ...look } = this.config;
    return JSON.stringify([look, this.imperfection]);
  }

  // Called every frame: rebuilds after a look change, keeps the figure on its plaque (layout slides, spacing...).
  update() {
    if (this.signature() !== this._signature) this.rebuild();
    if (!this._moving) this._followTrack(false);
  }

  rebuild() {
    this._signature = this.signature();
    const cfg = this.config, metal = cfg.materialMode === 'metal';
    this.woodMaterial.roughness = cfg.wood.roughness;
    this.metalMaterial.roughness = cfg.metal.roughness;
    const material = metal ? this.metalMaterial : this.woodMaterial;
    if (this.body.material !== material) { this.body.material = material; this.highlight = this._highlight; }
    for (const g of this.geometries.values()) g.dispose();
    this.geometries.clear();
    this.body.geometry = this._geometry(this.heroId);
    this._followTrack(this.state === CardState.IDLE && !this._moving);
  }

  _geometry(heroId) {
    if (!this.geometries.has(heroId)) {
      const cfg = this.config, metal = cfg.materialMode === 'metal';
      this.geometries.set(heroId, buildHeroGeometry(resolveHero(heroId), {
        height: cfg.height,
        amount: this.amount,
        seed: this.imperfection.seed + cfg.seedOffset,
        mode: metal ? 'metal' : 'wood',
        baseColor: metal ? METAL_COLORS[cfg.metalPreset] ?? METAL_COLORS.pewter : cfg.wood.color,
        recess: metal ? cfg.metal.recess : cfg.wood.recess,
        highlight: metal ? cfg.metal.wear : cfg.wood.polish,
      }));
    }
    return this.geometries.get(heroId);
  }

  _standY(index) { return this.roomTrack.positionOf(index).y + this.hoverHalfHeight; }

  // Home = centre of the current plaque. snap: also move the figure there (when it is idle).
  _followTrack(snap) {
    const p = this.roomTrack.positionOf(this.index);
    this.home.position.set(p.x, this._standY(this.index), p.z);
    this.home.yaw = this._travelYaw(this._facing); // also re-faces the figure after a layout switch
    if (this.state === CardState.IDLE && (snap || !this.manager.isRunning(`${this.id}:hover`))) {
      this.root.position.copy(this.home.position);
      this.root.rotation.y = this.home.yaw;
    } else if (this.state === CardState.HOVERED) {
      this.root.position.x = p.x;
      this.root.position.z = p.z;
    }
  }

  // Yaw that faces along the track: sign +1 forward, -1 back. The figure's front is +Z.
  _travelYaw(sign) {
    const d = this.roomTrack.direction();
    return Math.atan2(d.x * sign, d.z * sign);
  }

  // Stop hover / inspection before the figure moves, so nothing fights the move.
  _release() {
    if (this.selection.inspected === this || this.selection.hovered === this) this.selection.takeSelected();
    this.manager.cancel(`${this.id}:hover`);
    this.manager.cancel(this.id);
    this.forceState(CardState.IDLE);
    this.interactable = false;
    this.root.scale.setScalar(1);
    this.tilt.rotation.set(0, 0, 0);
    this.highlight = 0;
  }

  // ---- component animation hook (TabletopComponents.setAnimator, element 'hero') ----
  animate(kind, payload) {
    switch (kind) {
      case 'move': return this._move(payload.from, payload.to);
      case 'setHero': return this._swap(payload.heroId);
      case 'reset': this._facing = 1; this.settle({ index: 0 }); this.roomTrack.clearVisited(); return Promise.resolve(true);
      default: return Promise.resolve(true);
    }
  }

  async _move(from, to) {
    const version = ++this._version;
    this._release();
    this._moving = true;
    this._moveTarget = to;
    this.index = from;
    const sign = to > from ? 1 : -1;
    for (let a = from; a !== to; a += sign) {
      if (a !== from) {
        const waited = await this.manager.run(MOVE, (tl) => tl.to({}, { duration: this.config.motion.moveDelay }));
        if (!waited || version !== this._version) return false;
      }
      const ok = await this._step(a, a + sign);
      if (!ok || version !== this._version) return false;
      this.index = a + sign;
      this.roomTrack.markVisited(a, a + sign);
    }
    this._finishMove();
    if (REST_INDICES.includes(to)) this.pulse(to);
    return true;
  }

  _finishMove() {
    this._moving = false;
    this._moveTarget = null;
    this.interactable = true;
    this._followTrack(true);
    this.root.rotation.set(0, this.home.yaw, 0);
    this.tilt.rotation.set(0, 0, 0);
  }

  // One space: turn to face the way, hop / slide / carry along an arc, lean into it, soft settle.
  // Positions are read from the track every frame, so a layout slide mid-hop still lands on the plaque.
  _step(a, b) {
    const m = this.config.motion, style = m.style;
    const sign = b > a ? 1 : -1;
    const hand = style === 'hand', slide = style === 'slide';
    const duration = hand ? m.handDuration : slide ? m.stepDuration * 1.2 : m.stepDuration;
    const arc = hand ? m.handHeight : slide ? 0.008 : m.hopHeight;
    const lean = (slide ? 0.4 : 1) * m.tilt * DEG;
    const yaw = shortestTo(this.root.rotation.y, this._travelYaw(sign));
    this._facing = sign;
    const p = { t: 0 };
    const place = () => {
      const A = this.roomTrack.positionOf(a), B = this.roomTrack.positionOf(b), s = Math.sin(Math.PI * p.t);
      this.root.position.set(lerp(A.x, B.x, p.t), lerp(this._standY(a), this._standY(b), p.t) + arc * s, lerp(A.z, B.z, p.t));
      this.tilt.rotation.x = lean * s;
      this.tilt.rotation.z = hand ? 0.12 * Math.sin(2 * Math.PI * p.t) : 0; // a little sway while carried
    };
    return this.manager.run(this.id, (tl) => {
      tl.to(this.root.rotation, { y: yaw, duration: m.turnDuration, ease: 'power1.out' }, 0)
        .to(p, { t: 1, duration, ease: hand ? 'sine.inOut' : 'power1.inOut', onUpdate: place }, m.turnDuration * 0.5);
      if (!slide && m.settleDepth > 0) {
        const land = { d: 0 };
        tl.to(land, {
          d: 1, duration: m.settleDuration, ease: 'none',
          onUpdate: () => { this.root.position.y = this._standY(b) - m.settleDepth * Math.sin(Math.PI * land.d); },
        });
      }
    });
  }

  // Lift, swap the figure at the top, place it back down. Works at any track position.
  async _swap(heroId) {
    const next = resolveHero(heroId).id;
    if (next === this.heroId) return true;
    const version = ++this._version;
    this._release();
    this._moving = true;
    const m = this.config.motion, half = m.swapDuration / 2, y0 = this.home.position.y;
    const up = await this.manager.run(SWAP, (tl) => {
      tl.to(this.root.position, { y: y0 + m.swapLift, duration: half, ease: 'power2.out' }, 0)
        .to(this.root.scale, { x: 0.05, y: 0.05, z: 0.05, duration: half, ease: 'power2.in' }, 0);
    });
    if (!up || version !== this._version) return false;
    this.heroId = next;
    this.body.geometry = this._geometry(next);
    const y1 = this._standY(this.index);
    const down = await this.manager.run(SWAP, (tl) => {
      tl.to(this.root.scale, { x: 1, y: 1, z: 1, duration: half, ease: 'power2.out' }, 0)
        .to(this.root.position, { y: y1, duration: half, ease: 'bounce.out' }, 0);
    });
    if (!down || version !== this._version) return false;
    this._finishMove();
    return true;
  }

  // Soft warm light on a rest plaque: a hook for future rest-area gameplay. Not awaited by the move.
  pulse(index) {
    const r = this.config.restPulse, p = this.roomTrack.positionOf(index);
    this.light.color.set(r.color);
    this.light.distance = r.distance;
    this.light.position.set(p.x, p.y + r.height, p.z);
    this.light.intensity = 0;
    return this.manager.run(PULSE, (tl) => {
      tl.to(this.light, { intensity: r.intensity, duration: r.duration * 0.3, ease: 'sine.out' })
        .to(this.light, { intensity: 0, duration: r.duration * 0.7, ease: 'sine.in' });
    });
  }

  // "Finish animations now" / scene reset / hero reset: land a running move or swap at its end, at once.
  settle({ index } = {}) {
    this._version += 1;
    for (const owner of [MOVE, SWAP, PULSE, this.id]) this.manager.cancel(owner);
    this.light.intensity = 0;
    if (index !== undefined) this.index = index;
    else if (this._moveTarget !== null) {
      this.roomTrack.markVisited(this.index, this._moveTarget);
      this.index = this._moveTarget;
    }
    const wanted = resolveHero(this.heroApi.get().heroId).id;
    if (wanted !== this.heroId) { this.heroId = wanted; this.body.geometry = this._geometry(wanted); }
    if (this.selection.inspected === this || this.selection.hovered === this) this.selection.takeSelected();
    this.manager.cancel(`${this.id}:hover`);
    this.forceState(CardState.IDLE);
    this._finishMove();
    this.snapToHome();
  }

  // Next hero in the list (debug helper).
  nextHeroId() {
    const i = HERO_DEFINITIONS.findIndex((h) => h.id === this.heroId);
    return HERO_DEFINITIONS[(i + 1) % HERO_DEFINITIONS.length].id;
  }

  dispose() {
    this.settle();
    this.scene.remove(this.root, this.light);
    for (const g of this.geometries.values()) g.dispose();
    this.geometries.clear();
    this.woodMaterial.map?.dispose();
    this.woodMaterial.bumpMap?.dispose();
    this.woodMaterial.dispose();
    this.metalMaterial.dispose();
  }
}
