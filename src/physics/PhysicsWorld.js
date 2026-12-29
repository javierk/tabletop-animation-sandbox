import RAPIER from '@dimforge/rapier3d-compat';

// Rapier world used only by dice. Cards never get colliders here.
// Rapier is loaded as WebAssembly, so creation is async: use PhysicsWorld.create().
export class PhysicsWorld {
  static async create(engine, diceConfig, tableConfig) {
    await RAPIER.init();
    return new PhysicsWorld(engine, diceConfig, tableConfig);
  }

  constructor(engine, diceConfig, tableConfig) {
    this.RAPIER = RAPIER;
    this.config = diceConfig.physics;
    this.tableConfig = tableConfig;
    this.world = new RAPIER.World({ x: 0, y: this.config.gravity, z: 0 });
    this.staticBody = null;
    this.buildStatic();
    // Fixed-step wiring: the Engine calls this with a constant delta.
    engine.addFixedUpdatable((dt) => this.step(dt));
  }

  step(dt) {
    this.world.timestep = dt;
    this.world.step();
  }

  // Table top plus four invisible walls on one fixed body. Rebuilt when the table size changes.
  buildStatic() {
    if (this.staticBody) this.world.removeRigidBody(this.staticBody); // also removes its colliders
    const { width, depth } = this.tableConfig;
    const { wallHeight, wallThickness, floorThickness, tableFriction, tableRestitution } = this.config;
    this.staticBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    const add = (hx, hy, hz, x, y, z, friction, restitution) => {
      const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setTranslation(x, y, z)
        .setFriction(friction)
        .setRestitution(restitution);
      this.world.createCollider(desc, this.staticBody);
    };

    // Tabletop surface is y = 0, so the slab sits below it.
    add(width / 2, floorThickness / 2, depth / 2, 0, -floorThickness / 2, 0, tableFriction, tableRestitution);

    const t = wallThickness / 2;
    const h = wallHeight / 2;
    const wallY = wallHeight / 2;
    // Far and side walls form a dice area inside the part of the table the camera sees;
    // they are clamped so they never sit outside the table itself. The near wall stays at the table edge.
    const halfW = Math.min(this.config.areaHalfWidth, width / 2);
    const farZ = Math.max(this.config.areaFarZ, -depth / 2);
    add(t, h, depth / 2 + wallThickness, -(halfW + t), wallY, 0, 0.1, 0.4); // left
    add(t, h, depth / 2 + wallThickness, halfW + t, wallY, 0, 0.1, 0.4); // right
    add(halfW + wallThickness, h, t, 0, wallY, farZ - t, 0.1, 0.4); // far (-Z)
    add(halfW + wallThickness, h, t, 0, wallY, depth / 2 + t, 0.1, 0.4); // near (+Z)
  }

  // Called after config changes and "Restore defaults".
  applyConfig() {
    this.world.gravity = { x: 0, y: this.config.gravity, z: 0 };
    this.buildStatic();
  }

  get bodyCount() { return this.world.bodies.len(); }
  get colliderCount() { return this.world.colliders.len(); }

  dispose() {
    this.world.free();
    this.world = null;
  }
}
