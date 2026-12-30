import * as THREE from 'three';
import { createTableMaterial } from '../materials/TableMaterial.js';
import { RelicMaterialLibrary } from '../materials/RelicMaterial.js';
import { RelicToken, buildTokenGeometry } from './RelicToken.js';
import { CardState } from './cardStates.js';
import { boardSize, slotOffsets, slotPositions, entryPoint, arcPoint } from '../tabletop/relicModel.js';
import { resolveRelicLook } from '../tabletop/relicDefinitions.js';
import { RELIC_SLOTS } from '../tabletop/state/relics.js';
import { createRng, displaceGeometry, effectiveAmount, seedFor } from '../tabletop/variation.js';
import { DEG } from '../utils/math.js';

const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Carved wooden board: a box whose top is pushed down into 9 round hollows (3 x 3), slightly irregular by hand.
// Vertex colours darken the hollows (grime). Centred on the origin, bottom on y = 0.
function buildBoardGeometry(cfg, { amount, seed }) {
  const { board, token } = cfg;
  const size = boardSize(cfg);
  const segs = 72; // grid for carving the top (BoxGeometry also splits the bottom: keep this modest, ~21k triangles)
  const geometry = new THREE.BoxGeometry(size, board.height, size, segs, 1, segs);
  geometry.translate(0, board.height / 2, 0);
  const rng = createRng(seed);
  const irr = Math.min(1, Math.max(0, board.irregularity));
  const baseR = token.diameter / 2 + board.hollowClearance;
  const hollows = slotOffsets(board.slotSpacing).map(([x, z]) => ({
    x: x + (rng() * 2 - 1) * irr * 0.012, z: z + (rng() * 2 - 1) * irr * 0.012, // slightly off-grid, cut by hand
    r: baseR * (1 + (rng() * 2 - 1) * irr * 0.04),
    k: 2 + Math.floor(rng() * 3), ph: rng() * 6.28, // wobbly outline
    depth: board.hollowDepth * (1 + (rng() * 2 - 1) * irr * 0.15),
  }));
  const pos = geometry.attributes.position, nrm = geometry.attributes.normal;
  const colors = new Float32Array(pos.count * 3).fill(1);
  const wall = 0.03; // sloped hollow wall; must stay wider than the grid step (board size / segs)
  for (let i = 0; i < pos.count; i++) {
    if (nrm.getY(i) < 0.5) continue; // only the top face is carved
    const x = pos.getX(i), z = pos.getZ(i);
    let down = 0, grime = 0;
    for (const hl of hollows) {
      const dx = x - hl.x, dz = z - hl.z;
      const R = hl.r * (1 + irr * 0.03 * Math.sin(Math.atan2(dz, dx) * hl.k + hl.ph));
      const d = Math.hypot(dx, dz);
      if (d > R + 0.01) continue;
      const t = smoothstep(R, R - wall, d); // 0 at the rim, 1 on the floor
      down = Math.max(down, hl.depth * t);
      grime = Math.max(grime, t * (0.6 + 0.4 * (d / R))); // darkest in the corners of the floor
    }
    pos.setY(i, pos.getY(i) - down);
    const c = 1 - grime * board.grime;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = c;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  displaceGeometry(geometry, { amount: irr * amount * 2, seed: seed + 1, size, strength: 0.012, frequency: 2 });
  return geometry;
}

// The relic board view: board mesh + one RelicToken per filled slot. It plays the component animations
// (animate(kind, payload) from TabletopComponents) and keeps tokens hoverable/inspectable through the card
// SelectionManager. State lives in TabletopComponents; this only mirrors it.
export class RelicBoard {
  constructor({ scene, animationManager, selection, raycast, audio = null, config, zones, imperfection, envMap = null, relicsApi }) {
    this.scene = scene;
    this.manager = animationManager;
    this.selection = selection;
    this.audio = audio;
    this.config = config; // config.tabletop.relics
    this.zones = zones; // config.tabletop.zones (relicBoard, relicEntryEdge)
    this.imperfection = imperfection; // config.tabletop.imperfection
    this.relicsApi = relicsApi;
    this.materials = new RelicMaterialLibrary({ envMap });
    this.geometries = new Map(); // relicId -> token geometry
    this.customIcons = new Map(); // relicId -> { image, key }
    this.overrides = new Map(); // relicId -> { material, metalPreset }
    this.tokens = Array(RELIC_SLOTS).fill(null);
    this.leaving = new Set();
    this._lookVersion = 0;

    this.boardMaterial = createTableMaterial({ color: config.board.color, roughness: config.board.roughness, bumpScale: 0.3 });
    this.boardMaterial.vertexColors = true;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.boardMaterial);
    this.mesh.name = 'relicBoard';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);

    raycast.getExtraTargets = () => this.tokens.filter(Boolean).map((t) => t.body);
    // Clicking a token opens the card inspection; keep the component selection (relic:selected) in step.
    this.offs = [
      selection.on('inspect', (card) => { if (card.isRelic && relicsApi.get().selected !== card.relicId) relicsApi.select(card.relicId); }),
      selection.on('release', (card) => { if (card.isRelic && relicsApi.get().selected !== null) relicsApi.deselect(); }),
    ];
    this.rebuild();
  }

  get amount() { return effectiveAmount(this.imperfection.amount, this.config.token.imperfection >= 0 ? this.config.token.imperfection : undefined); }

  // Everything the board / token look depends on (not the motion settings).
  signature() {
    const { motion, inspectScale, allowDuplicates, compactAfterRemoval, ...look } = this.config;
    return JSON.stringify([look, this.zones.relicBoard, this.imperfection, this._lookVersion]);
  }

  // Called every frame: rebuilds after any look / layout change (panel edit, reset, preset, import).
  update() {
    if (this.signature() !== this._signature) this.rebuild();
  }

  // Board mesh, token geometry and materials from the config. Tokens keep their slot and animation.
  rebuild() {
    const cfg = this.config, zone = this.zones.relicBoard;
    this.mesh.geometry.dispose();
    this.mesh.geometry = buildBoardGeometry(cfg, { amount: this.amount, seed: seedFor('relic-board', this.imperfection.seed) });
    this.mesh.position.set(zone.x, 0, zone.z);
    this.mesh.rotation.y = (zone.rotation ?? 0) * DEG;
    this.boardMaterial.color.set(cfg.board.color);
    this.boardMaterial.roughness = cfg.board.roughness;

    for (const g of this.geometries.values()) g.dispose();
    this.geometries.clear();
    this.materials.clear();
    for (const token of [...this.tokens.filter(Boolean), ...this.leaving]) {
      token.setLook(this._geometry(token.relicId), this._materials(token.relicId));
    }
    this.tokens.forEach((token, slot) => {
      if (!token) return;
      this._setHome(token, slot);
      if (token.state === CardState.IDLE) token.snapToHome();
    });
    this._signature = this.signature();
  }

  _geometry(relicId) {
    if (!this.geometries.has(relicId)) {
      this.geometries.set(relicId, buildTokenGeometry(this.config.token, { amount: this.amount, seed: seedFor(relicId, this.imperfection.seed) }));
    }
    return this.geometries.get(relicId);
  }

  _materials(relicId) {
    const look = resolveRelicLook(relicId, this.config, this.overrides.get(relicId));
    const icon = this.customIcons.get(relicId);
    return this.materials.materialsFor(relicId, look, this.config, {
      image: icon?.image ?? null, imageKey: icon?.key ?? '', amount: this.amount, baseSeed: this.imperfection.seed,
    });
  }

  get homeY() { const { board, token } = this.config; return board.height - board.hollowDepth + token.thickness / 2 + 0.002; }

  _slotPos(slot) { return slotPositions(this.zones.relicBoard, this.config.board.slotSpacing)[slot]; }

  _setHome(token, slot) {
    const p = this._slotPos(slot);
    token.slot = slot;
    token.home.position.set(p.x, this.homeY, p.z);
    // A small seeded twist, so the icons are not all perfectly aligned (placed by hand).
    const twist = (createRng(seedFor(token.relicId, slot))() * 2 - 1) * 6 * this.amount;
    token.home.yaw = ((this.zones.relicBoard.rotation ?? 0) + twist) * DEG;
  }

  // ---- custom looks (Asset Playground) ----

  // image: ImageBitmap / HTMLImageElement (black icon on transparent); key: anything that identifies it (cache key).
  setCustomIcon(relicId, image, key) { this.customIcons.set(relicId, { image, key: String(key) }); this._lookVersion += 1; }
  clearCustomIcon(relicId) { if (this.customIcons.delete(relicId)) this._lookVersion += 1; }
  setOverride(relicId, override) {
    const clean = Object.fromEntries(Object.entries(override ?? {}).filter(([, v]) => v));
    if (Object.keys(clean).length) this.overrides.set(relicId, clean); else this.overrides.delete(relicId);
    this._lookVersion += 1;
  }

  // ---- animations (called through TabletopComponents' queue) ----

  animate(kind, payload) {
    this.update(); // a look change made this frame must apply before new tokens are built
    switch (kind) {
      case 'add': return this._enter(payload.relicId, payload.slot);
      case 'remove': return this._leave(payload.slot).then((done) => (payload.moves?.length ? this._compact(payload.moves) : done));
      case 'clear': return this._clear();
      case 'reset': this._removeAllNow(); return Promise.resolve(true);
      case 'select': return this._select(payload.relicId);
      case 'deselect': if (this.selection.inspected?.isRelic) this.selection.returnSelected(); return Promise.resolve(true);
      case 'refused': if (payload.reason === 'full') this.shake(); return Promise.resolve(true);
      default: return Promise.resolve(true);
    }
  }

  _sound(relicId) {
    const look = resolveRelicLook(relicId, this.config, this.overrides.get(relicId));
    this.audio?.play(look.material === 'metal' ? 'relic-clink' : 'relic-tap'); // silent until sounds are added
  }

  // Enters from the entry edge in an arc, turning face up on the way, and settles into the hollow.
  async _enter(relicId, slot) {
    const token = new RelicToken({ relicId, slot, geometry: this._geometry(relicId), materials: this._materials(relicId), config: this.config });
    this.tokens[slot] = token;
    this._setHome(token, slot);
    this.scene.add(token.root);
    token.forceState(CardState.ANIMATING);
    const home = token.home.position;
    const edge = entryPoint(this.zones.relicEntryEdge, this.zones.relicBoard, home);
    const start = { x: edge.x, y: this.config.token.thickness / 2 + 0.01, z: edge.z };
    const end = { x: home.x, y: home.y, z: home.z };
    const { duration, arcHeight, settleDepth, settleDuration } = this.config.motion;
    const startYaw = token.home.yaw + Math.PI * 0.5;
    const p = { t: 0 };
    const pose = () => {
      const q = arcPoint(start, end, p.t, arcHeight);
      token.root.position.set(q.x, q.y, q.z);
      token.root.rotation.set(Math.PI / 2 - Math.PI * smoothstep(0.15, 0.85, p.t), startYaw + (token.home.yaw - startYaw) * p.t, 0); // face down -> face up
    };
    pose();
    const done = await this.manager.run(token.id, (tl) => {
      tl.to(p, { t: 1, duration, ease: 'power1.inOut', onUpdate: pose })
        .call(() => this._sound(relicId))
        .to(token.root.position, { y: home.y - settleDepth, duration: settleDuration * 0.4, ease: 'power2.out' })
        .to(token.root.position, { y: home.y, duration: settleDuration * 0.6, ease: 'power2.inOut' });
    });
    if (token.disposed) return false;
    if (!done) token.snapToHome(); // finished early ("finish animations now"): put it in its slot
    token.forceState(CardState.IDLE);
    token.interactable = true;
    return done;
  }

  // Lifts out of the hollow and arcs back off the table edge, turning face down; then the token is removed.
  // delay (s): the token waits in its slot first (used for staggered clearing); its slot counts as empty at once.
  async _leave(slot, delay = 0) {
    const token = this.tokens[slot];
    this.tokens[slot] = null;
    if (!token) return true;
    this._release(token);
    this.leaving.add(token);
    const { duration, arcHeight, removeLift } = this.config.motion;
    const lifted = { x: token.home.position.x, y: this.homeY + removeLift, z: token.home.position.z };
    const edge = entryPoint(this.zones.relicEntryEdge, this.zones.relicBoard, token.home.position);
    const end = { x: edge.x, y: this.config.token.thickness / 2 + 0.01, z: edge.z };
    const p = { t: 0 };
    const yaw0 = token.home.yaw;
    const done = await this.manager.run(token.id, (tl) => {
      const lift = duration * 0.3, at = delay;
      tl.to(token.root.position, { x: lifted.x, y: lifted.y, z: lifted.z, duration: lift, ease: 'power2.out' }, at)
        .to(token.root.rotation, { x: token.restRotX, y: yaw0, z: 0, duration: lift, ease: 'power2.out' }, at)
        .to(token.root.scale, { x: 1, y: 1, z: 1, duration: lift }, at)
        .to(token.tilt.rotation, { x: 0, y: 0, z: 0, duration: lift }, at)
        .to(token, { highlight: 0, duration: lift }, at)
        .to(p, {
          t: 1, duration, ease: 'power1.inOut',
          onUpdate: () => {
            const q = arcPoint(lifted, end, p.t, arcHeight * 0.6);
            token.root.position.set(q.x, q.y, q.z);
            token.root.rotation.x = token.restRotX + Math.PI * smoothstep(0.2, 0.8, p.t);
            token.root.rotation.y = yaw0 - Math.PI * 0.5 * p.t;
          },
        });
    });
    this.leaving.delete(token);
    token.dispose();
    return done;
  }

  // Stops hover / inspection of a token that is about to move by itself.
  _release(token) {
    if (this.selection.inspected === token) this.selection.takeSelected();
    if (this.selection.hovered === token) this.selection.hovered = null;
    this.manager.cancel(`${token.id}:hover`);
    token.forceState(CardState.ANIMATING);
    token.interactable = false;
  }

  async _clear() {
    const { stagger } = this.config.motion;
    const slots = this.tokens.map((t, i) => (t ? i : -1)).filter((i) => i >= 0).reverse();
    const results = await Promise.all(slots.map((slot, i) => this._leave(slot, i * stagger)));
    return results.every(Boolean);
  }

  // "Compact after removal": the remaining tokens slide into the lowest free slots with a small hop.
  async _compact(moves) {
    const runs = moves.map(({ from, to }, i) => {
      const token = this.tokens[from];
      if (!token) return Promise.resolve(true);
      this.tokens[from] = null;
      this.tokens[to] = token;
      this._release(token);
      const a = { x: token.root.position.x, y: token.root.position.y, z: token.root.position.z };
      this._setHome(token, to);
      const b = { x: token.home.position.x, y: token.home.position.y, z: token.home.position.z };
      const p = { t: 0 };
      return this.manager.run(token.id, (tl) => {
        tl.to(p, { t: 1, duration: this.config.motion.duration * 0.6, delay: i * this.config.motion.stagger, ease: 'power2.inOut', onUpdate: () => {
          const q = arcPoint(a, b, p.t, 0.12);
          token.root.position.set(q.x, q.y, q.z);
        } })
          .to(token.root.rotation, { y: token.home.yaw, duration: 0.2 }, '<');
      }).then((done) => {
        if (token.disposed) return false;
        if (!done) token.snapToHome();
        token.forceState(CardState.IDLE);
        token.interactable = true;
        return done;
      });
    });
    return (await Promise.all(runs)).every(Boolean);
  }

  // Opens the card inspection for the token (API select). A click already did that: then nothing happens.
  async _select(relicId) {
    const token = this.tokens.find((t) => t && t.relicId === relicId);
    if (!token || this.selection.inspected === token) return true;
    if (this.selection.inspected) await this.selection.returnSelected();
    if (token.state !== CardState.IDLE && token.state !== CardState.HOVERED) return false;
    this.selection.inspect(token);
    return true;
  }

  // "Board full" feedback: a short sideways shake of the board and the tokens resting in it.
  shake() {
    const { shakeAmount, shakeDuration } = this.config.motion;
    const zone = this.zones.relicBoard;
    const p = { t: 0 };
    const apply = (dx) => {
      this.mesh.position.x = zone.x + dx;
      for (const token of this.tokens) if (token && token.state === CardState.IDLE) token.root.position.x = token.home.position.x + dx;
    };
    return this.manager.run('relicBoard:shake', (tl) => {
      tl.to(p, { t: 1, duration: shakeDuration, ease: 'none', onUpdate: () => apply(Math.sin(p.t * Math.PI * 6) * (1 - p.t) * shakeAmount) })
        .call(() => apply(0));
    }).then((done) => { if (!done) apply(0); return done; });
  }

  // After all animations were killed ("finish animations now", scene reset): tokens in slots go home, leaving ones vanish.
  settle() {
    for (const token of this.leaving) token.dispose();
    this.leaving.clear();
    this.mesh.position.x = this.zones.relicBoard.x;
    for (const token of this.tokens) {
      if (!token) continue;
      token.forceState(CardState.IDLE);
      token.snapToHome();
      token.interactable = true;
    }
  }

  _removeAllNow() {
    for (const token of this.tokens) {
      if (!token) continue;
      this._release(token);
      this.manager.cancel(token.id);
      token.dispose();
    }
    this.tokens.fill(null);
    for (const token of this.leaving) { this.manager.cancel(token.id); token.dispose(); }
    this.leaving.clear();
  }

  get tokenCount() { return this.tokens.filter(Boolean).length; }

  dispose() {
    this._removeAllNow();
    this.offs.forEach((off) => off());
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.boardMaterial.map?.dispose();
    this.boardMaterial.bumpMap?.dispose();
    this.boardMaterial.dispose();
    for (const g of this.geometries.values()) g.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}
