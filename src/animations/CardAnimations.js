import * as THREE from 'three';
import { CardState } from '../objects/cardStates.js';
import { DEG, alignAngle, lerp } from '../utils/math.js';

const _dir = new THREE.Vector3();

// Scripted (non-physics) card animations. Every duration / ease / distance
// comes from the animation and card configs, never from literals here.
// Animations tween from the card's *current* values to a pose computed from
// its flags, so interrupting one animation with another is always safe.
export class CardAnimations {
  constructor({ manager, animation, cards, getCamera }) {
    this.manager = manager;
    this.animation = animation; // runtime config.animation
    this.cards = cards;         // runtime config.cards
    this.getCamera = getCamera;
  }

  homePose(card) {
    return { position: card.home.position, yaw: card.home.yaw, rotX: card.restRotX, scale: 1 };
  }

  // Card held in front of the camera, facing it, large enough to read.
  inspectPose(card) {
    const camera = this.getCamera();
    const { distance, scale } = this.cards.inspect;
    camera.getWorldDirection(_dir);
    const pitch = Math.asin(-_dir.y); // camera angle below the horizon
    return {
      position: new THREE.Vector3().copy(camera.position).addScaledVector(_dir, distance),
      yaw: Math.atan2(-_dir.x, -_dir.z),
      rotX: card.faceUp ? -pitch : Math.PI - pitch,
      scale: scale * (card.inspectScale ?? 1), // relic tokens are small and enlarge more
    };
  }

  hover(card, on) {
    if (!card.setState(on ? CardState.HOVERED : CardState.IDLE)) return Promise.resolve(false);
    const { duration, ease } = this.animation.hover;
    const h = this.cards.hover;
    const s = on ? h.scale : 1;
    // A tilted card's lower edge dips by (half height * sin(tilt)); lift at least that
    // much so tall cards never clip into the table.
    const tiltDip = (card.hoverHalfHeight ?? this.cards.card.height / 2) * s * Math.sin(h.tilt * DEG) + 0.01;
    const lift = Math.max(h.height, tiltDip);
    return this.manager.run(`${card.id}:hover`, (tl) => {
      tl.to(card.root.position, { y: card.home.position.y + (on ? lift : 0), duration, ease }, 0)
        .to(card.tilt.rotation, { x: on ? h.tilt * DEG : 0, duration, ease }, 0)
        .to(card.root.scale, { x: s, y: s, z: s, duration, ease }, 0)
        .to(card, { highlight: on ? h.highlight : 0, duration, ease }, 0);
    });
  }

  pickup(card) {
    return this._moveTo(card, this.inspectPose(card), this.animation.pickup, CardState.INSPECTING);
  }

  release(card) {
    return this._moveTo(card, this.homePose(card), this.animation.release, CardState.IDLE);
  }

  _moveTo(card, pose, { duration, ease }, endState) {
    this.manager.cancel(`${card.id}:hover`);
    if (!card.setState(CardState.ANIMATING)) return Promise.resolve(false);
    const toHand = endState === CardState.INSPECTING;
    if (toHand) card.setShadow(false); // off while still low, so the change is barely visible
    card.target.position.copy(pose.position);
    Object.assign(card.target, { yaw: pose.yaw, rotX: pose.rotX, scale: pose.scale });
    // Pick the equivalent angles nearest to the destination: no long way round.
    card.root.rotation.x = alignAngle(card.root.rotation.x, pose.rotX);
    card.root.rotation.y = alignAngle(card.root.rotation.y, pose.yaw);
    return this.manager.run(card.id, (tl) => {
      tl.to(card.root.position, { x: pose.position.x, y: pose.position.y, z: pose.position.z, duration, ease }, 0)
        .to(card.root.rotation, { x: pose.rotX, y: pose.yaw, z: 0, duration, ease }, 0)
        .to(card.root.scale, { x: pose.scale, y: pose.scale, z: pose.scale, duration, ease }, 0)
        .to(card.tilt.rotation, { x: 0, y: 0, z: 0, duration, ease }, 0)
        .to(card, { highlight: 0, duration, ease }, 0)
        .call(() => card.setState(endState));
      // Returning to the table: shadow comes back when the card is close to it.
      if (!toHand) tl.call(() => card.setShadow(true), null, duration * 0.7);
    });
  }

  // Flip around the card's horizontal axis, hopping up so it never cuts the table.
  // Works on the table (IDLE / HOVERED) and while inspecting.
  flip(card) {
    if (card.flippable === false) return Promise.resolve(false); // relic tokens always stay face up
    const inspecting = card.state === CardState.INSPECTING;
    if (!inspecting && card.state !== CardState.IDLE && card.state !== CardState.HOVERED) {
      return Promise.resolve(false); // mid-animation: ignore instead of corrupting state
    }
    this.manager.cancel(`${card.id}:hover`);
    card.setState(CardState.ANIMATING);
    const { duration, ease, tableLift, inspectLift } = this.animation.flip;
    const root = card.root;
    const startX = root.rotation.x;
    const y0 = root.position.y;
    const s0 = root.scale.x;
    const tilt0 = card.tilt.rotation.x;
    const high0 = card.highlight;
    const endY = inspecting ? y0 : card.home.position.y;
    const endScale = inspecting ? s0 : 1;
    const lift = inspecting ? inspectLift : this.cards.card.height * s0 / 2 + tableLift;
    card.faceUp = !card.faceUp;
    const endState = inspecting ? CardState.INSPECTING : CardState.IDLE;
    const p = { t: 0 };

    return this.manager.run(card.id, (tl) => {
      tl.to(p, {
        t: 1, duration, ease,
        onUpdate: () => {
          root.rotation.x = startX + Math.PI * p.t;
          root.position.y = lerp(y0, endY, p.t) + lift * Math.sin(Math.PI * p.t);
          root.scale.setScalar(lerp(s0, endScale, p.t));
          if (!inspecting) card.tilt.rotation.x = tilt0 * (1 - p.t);
          card.highlight = high0 * (1 - p.t);
        },
      }, 0).call(() => {
        // land exactly on the clean pose for the new face
        root.rotation.x = inspecting ? this.inspectPose(card).rotX : card.restRotX;
        root.position.y = endY;
        root.scale.setScalar(endScale);
        card.setState(endState);
      });
    });
  }
}
