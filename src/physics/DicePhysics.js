import { D6_FACES } from '../objects/diceFaces.js';

// Dice-specific physics helpers. No three.js import and no Rapier import
// (Rapier comes through the die's PhysicsWorld), so readTopFace is Node-testable.

// Result of a resting die. Rotates each local face normal by the body's
// quaternion and picks the one pointing most upwards. Never uses Euler angles.
// `alignment` is that face's world-up component (1 = lying perfectly flat).
export function readTopFace(q, faces = D6_FACES) {
  let best = null;
  let bestUp = -Infinity;
  for (const { value, normal } of faces) {
    const up = rotateY(q, normal);
    if (up > bestUp) { bestUp = up; best = value; }
  }
  return { value: best, alignment: bestUp };
}

// World-space Y component of vector v rotated by unit quaternion q: y of (q * v * q^-1).
function rotateY(q, v) {
  const [vx, vy, vz] = v;
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (q.y * vz - q.z * vy);
  const ty = 2 * (q.z * vx - q.x * vz);
  const tz = 2 * (q.x * vy - q.y * vx);
  return vy + q.w * ty + (q.z * tx - q.x * tz);
}

// Throws dice from the player's side (+Z edge) toward the far side.
export class DicePhysics {
  constructor(physics, config) {
    this.physics = physics;
    this.config = config; // runtime config.dice
  }

  // Place the die at a random release point and launch it with a random spin.
  // Uses an impulse (mass * speed) plus a random angular velocity.
  throwDie(die, random = Math.random, slot = { index: 0, count: 1 }) {
    const t = this.config.throw;
    const jitter = (amount) => (random() * 2 - 1) * amount;
    const edgeZ = this.physics.tableConfig.depth / 2 - t.edgeMargin;
    const body = die.body;

    // Each die gets its own sideways lane so dice released together never spawn overlapping
    // (overlap makes the solver shove them apart violently, even into the table).
    const lane = (slot.index + 0.5) / slot.count * 2 - 1; // -1..1
    const laneWidth = t.spread / slot.count;
    const x = lane * t.spread + jitter(laneWidth * 0.3);
    body.setTranslation({ x, y: t.height, z: edgeZ }, true);
    body.setRotation(randomQuaternion(random), true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);

    const speed = t.force * (1 + jitter(t.forceJitter));
    const mass = body.mass();
    body.applyImpulse({
      x: mass * jitter(speed * 0.15), // slight sideways drift
      y: mass * speed * 0.1, // small hop so the die leaves the hand rather than skidding
      z: -mass * speed,
    }, true);
    body.setAngvel({
      x: jitter(t.angularVelocity),
      y: jitter(t.angularVelocity),
      z: jitter(t.angularVelocity),
    }, true);
    die.syncMesh();
  }
}

// Uniform random rotation (Shoemake), so no throw starts with a preferred face up.
function randomQuaternion(random) {
  const u1 = random(), u2 = random(), u3 = random();
  const a = Math.sqrt(1 - u1), b = Math.sqrt(u1);
  const p = 2 * Math.PI;
  return { x: a * Math.sin(p * u2), y: a * Math.cos(p * u2), z: b * Math.sin(p * u3), w: b * Math.cos(p * u3) };
}
