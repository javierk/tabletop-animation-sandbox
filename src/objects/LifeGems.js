import * as THREE from 'three';
import { gemProfile, gemVariation } from '../tabletop/gemModel.js';
import { insideAshtray } from '../tabletop/ashtrayModel.js';

const speed = (v) => Math.hypot(v.x, v.y, v.z);

// Life gems as loose physics objects in the ashtray (M8 redesign of step 8.3, see docs/MILESTONE_8_PLAN.md).
// - drop(n): gems are released above the ashtray one after another and fall in (Rapier).
// - take(n): the top-most gem lifts out and fades away (GSAP through AnimationManager), one after another.
// - reset(n): remove every gem at once, then drop n.
// Drawing: GemSet (one InstancedMesh); every frame the bodies' poses are copied into it.
// A fading gem is drawn by its own temporary mesh (shared geometry, a material clone that is freed afterwards),
// because one InstancedMesh cannot fade a single instance.
export class LifeGems {
  constructor({ scene, engine, physics, animationManager, gemSet, ashtray, config }) {
    this.scene = scene;
    this.physics = physics;
    this.manager = animationManager;
    this.gemSet = gemSet;
    this.ashtray = ashtray;
    this.config = config; // config.gems
    this.gems = []; // { id, body, scale, position, quaternion }
    this.pending = 0; // gems still to be dropped
    this._spawnTimer = 0;
    this._serial = 0;
    this._calmTime = 0;
    this._sinceSpawn = 0;
    this._waiters = []; // resolve functions of drops waiting for the pile to settle
    this._fades = new Set(); // owner keys of running fades
    this._hull = this._buildHull();
    gemSet.onGeometryChange = () => this.rebuildColliders();
    engine.addFixedUpdatable((dt) => this._fixed(dt)); // spawning and settle detection use physics time
    engine.addUpdatable(() => this._sync());
  }

  get count() { return this.gems.length; }

  // ---- public actions ----

  // Resolves true once all n gems are in and the pile has settled (or after a 3 s safety timeout).
  drop(n) {
    n = Math.max(0, Math.floor(n));
    if (!n) return Promise.resolve(true);
    if (this.pending === 0) this._spawnTimer = 0; // first gem goes right away
    this.pending += n;
    return new Promise((resolve) => this._waiters.push(resolve));
  }

  // Resolves true when the last fade has finished, false if it was cancelled (the gems are then removed at once).
  async take(n) {
    n = Math.max(0, Math.floor(n));
    const fromPending = Math.min(n, this.pending); // gems that have not been dropped yet simply never appear
    this.pending -= fromPending;
    n -= fromPending;
    if (!n) return true;
    const { stagger, duration } = this.config.remove;
    let lifted = 0;
    const fades = [];
    const ok = await this.manager.run('lifeGems:take', (tl) => {
      for (let i = 0; i < n; i++) tl.call(() => { lifted++; fades.push(this._liftOne()); }, null, i * stagger);
      tl.to({}, { duration }, (n - 1) * stagger); // keep the timeline alive until the last fade ends
    });
    if (!ok) for (; lifted < n; lifted++) this._removeTop(); // cancelled: the state already says they are gone
    await Promise.all(fades);
    return ok;
  }

  // Everything gone at once (no animation); waiting drops resolve false.
  clear() {
    this.pending = 0;
    this.manager.cancel('lifeGems:take');
    for (const owner of [...this._fades]) this.manager.cancel(owner);
    for (const g of this.gems) this.physics.world.removeRigidBody(g.body);
    this.gems = [];
    this._resolveWaiters(false);
    this._sync();
  }

  reset(n) {
    this.clear();
    return this.drop(n);
  }

  // Hook for TabletopComponents (element 'life'): plays a state change.
  animate(kind, payload) {
    if (kind === 'change') {
      const diff = payload.to - payload.from;
      return diff > 0 ? this.drop(diff) : diff < 0 ? this.take(-diff) : Promise.resolve(true);
    }
    if (kind === 'reset') this.reset(payload.current); // not awaited: a reset is instant for the state
    return Promise.resolve(true);
  }

  // After a gem shape or gem physics edit: new colliders (and damping) for every gem.
  rebuildColliders() {
    this._hull = this._buildHull();
    const { world } = this.physics;
    for (const g of this.gems) {
      world.removeCollider(g.body.collider(0), false);
      world.createCollider(this._colliderDesc(g.scale), g.body);
      g.body.setLinearDamping(this.config.physics.linearDamping);
      g.body.setAngularDamping(this.config.physics.angularDamping);
      g.body.wakeUp();
    }
  }

  dispose() {
    this.clear();
    this.gemSet.onGeometryChange = null;
  }

  // ---- internals ----

  // Convex hull points of the gem at scale 1 (a coarser lathe than the mesh: plenty for collisions).
  _buildHull() {
    const g = this.config.geometry;
    const profile = gemProfile({ ...g, segments: 10 });
    const steps = 12, pts = [];
    for (const [r, y] of profile) {
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        pts.push(r * Math.cos(a), y, r * Math.sin(a));
        if (r === 0) break; // points on the axis only once
      }
    }
    return new Float32Array(pts);
  }

  _colliderDesc(scale) {
    const { RAPIER } = this.physics;
    const p = this.config.physics;
    const pts = this._hull.map((v) => v * scale);
    const g = this.config.geometry;
    const desc = RAPIER.ColliderDesc.convexHull(pts)
      ?? RAPIER.ColliderDesc.cylinder((g.height * scale) / 2, (g.diameter * scale) / 2); // fallback if the hull fails
    return desc.setMass(p.mass).setFriction(p.friction).setRestitution(p.restitution);
  }

  _spawnOne() {
    const { RAPIER, world } = this.physics;
    const { x, z } = this.ashtray.center;
    const dims = this.ashtray.dims;
    const id = this._serial++;
    const scale = gemVariation(id, this.config.variation).scale;
    const gemR = (this.config.geometry.diameter * scale) / 2;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * this.config.drop.spread * Math.max(dims.rimInnerR - gemR, 0);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3));
    const p = this.config.physics;
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x + Math.cos(a) * r, dims.height + this.config.drop.height, z + Math.sin(a) * r)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setAngvel({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 8 })
        .setLinearDamping(p.linearDamping)
        .setAngularDamping(p.angularDamping)
        .setCcdEnabled(true), // small and fast: must not pass through the ashtray walls
    );
    world.createCollider(this._colliderDesc(scale), body);
    this.gems.push({ id, body, scale, position: new THREE.Vector3(), quaternion: new THREE.Quaternion() });
  }

  // The highest gem, taken out of the physics world. Returns its record (with its last pose) or null.
  _removeTop() {
    if (!this.gems.length) return null;
    let top = 0;
    for (let i = 1; i < this.gems.length; i++) {
      if (this.gems[i].body.translation().y > this.gems[top].body.translation().y) top = i;
    }
    const [g] = this.gems.splice(top, 1);
    this._readPose(g);
    for (const other of this.gems) other.body.wakeUp(); // gems that leaned on it may need to move
    this.physics.world.removeRigidBody(g.body);
    return g;
  }

  // Lift-and-fade of the top gem. Returns a Promise that resolves when the fade is over or cancelled.
  _liftOne() {
    const g = this._removeTop();
    if (!g) return Promise.resolve(false);
    const material = this.gemSet.material.clone();
    material.transparent = true;
    material.depthWrite = false;
    const mesh = new THREE.Mesh(this.gemSet.geometry, material);
    mesh.position.copy(g.position);
    mesh.quaternion.copy(g.quaternion);
    mesh.scale.setScalar(g.scale);
    this.scene.add(mesh);
    const { lift, duration } = this.config.remove;
    const owner = `lifeGems:fade:${g.id}`;
    this._fades.add(owner);
    return this.manager.run(owner, (tl) => {
      tl.to(mesh.position, { y: mesh.position.y + lift, duration, ease: 'power2.out' }, 0);
      tl.to(material, { opacity: 0, duration, ease: 'power1.in' }, 0);
    }).then((finished) => {
      this._fades.delete(owner);
      this.scene.remove(mesh);
      material.dispose(); // geometry and textures are shared, never freed here
      return finished;
    });
  }

  _fixed(dt) {
    if (this.pending > 0) {
      this._spawnTimer -= dt;
      if (this._spawnTimer <= 0) {
        this._spawnOne();
        this.pending--;
        this._spawnTimer = this.config.drop.stagger;
        this._sinceSpawn = 0;
      }
    }
    this._rescueEscapees();
    if (!this._waiters.length) return;
    this._sinceSpawn += dt;
    const calm = this.pending === 0 && this.gems.every((g) => g.body.isSleeping() || (speed(g.body.linvel()) < 0.15 && speed(g.body.angvel()) < 1.5));
    this._calmTime = calm ? this._calmTime + dt : 0;
    if (this.pending === 0 && (this._calmTime > 0.25 || this._sinceSpawn > 3)) this._resolveWaiters(true);
  }

  // A gem that bounced out of the ashtray and came to rest (or fell off the table) is dropped in again.
  _rescueEscapees() {
    const { x, z } = this.ashtray.center;
    for (const g of this.gems) {
      const t = g.body.translation();
      const out = t.y < -2 || (g.body.isSleeping() && !insideAshtray(this.ashtray.dims, t.x - x, t.y, t.z - z, 0.02));
      if (!out) continue;
      g.body.setTranslation({ x, y: this.ashtray.dims.height + this.config.drop.height, z }, true);
      g.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.escapes = (this.escapes ?? 0) + 1; // counted so tests can see how often it happens
    }
  }

  _resolveWaiters(value) {
    const waiters = this._waiters;
    this._waiters = [];
    this._calmTime = 0;
    for (const resolve of waiters) resolve(value);
  }

  _readPose(g) {
    const t = g.body.translation(), r = g.body.rotation();
    g.position.set(t.x, t.y, t.z);
    g.quaternion.set(r.x, r.y, r.z, r.w);
  }

  _sync() {
    if (this.ashtray.needsRebuild) { // moved or reshaped: rebuild it and drop the same number of gems in again
      const n = this.gems.length + this.pending;
      this.ashtray.rebuild();
      this.reset(n);
    }
    for (const g of this.gems) this._readPose(g);
    this.gemSet.setPoses(this.gems);
  }
}
