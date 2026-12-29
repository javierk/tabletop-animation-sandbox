import { CardState } from '../objects/cardStates.js';
import { DEG, alignAngle, lerp } from '../utils/math.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (q) => q * q * (3 - 2 * q);

// Moves one card from wherever it is now to its home transform along a curved arc.
// Used for draw, deal, return to deck and discard: the caller decides the destination
// by setting card.home (and the target face) before calling fly().
// Like CardAnimations it tweens from the card's *current* pose, so it is safe to
// start while another animation (or an inspection) is still running on the card.
export class DeckAnimations {
  constructor({ manager, animation, cards }) {
    this.manager = manager;
    this.animation = animation; // runtime config.animation
    this.cards = cards;         // runtime config.cards
  }

  // options: faceUp (destination face), delay (seconds, for staggering), onLand (called on touchdown).
  // Resolves true when the card landed, false when the move was cancelled.
  fly(card, { faceUp = card.faceUp, delay = 0, onLand } = {}) {
    const cfg = this.animation.draw;
    this.manager.cancel(`${card.id}:hover`);
    const wasInspecting = card.state === CardState.INSPECTING;
    if (!card.setState(CardState.ANIMATING)) return Promise.resolve(false);

    const faceChanged = faceUp !== card.faceUp;
    card.faceUp = faceUp;
    const root = card.root;
    const home = card.home;

    // Timing. A card held in the air has nothing to press down on, so it skips anticipation.
    const variation = 1 + (Math.random() * 2 - 1) * cfg.durationVariation;
    const total = cfg.duration * variation;
    const antic = wasInspecting ? 0 : cfg.anticipation;
    const dip = wasInspecting ? 0 : cfg.dip;
    const landing = cfg.landing;
    const travel = Math.max(0.1, total - antic - landing);

    // Start pose (captured now) and end pose.
    const x0 = root.position.x;
    const y0 = root.position.y;
    const z0 = root.position.z;
    const s0 = root.scale.x;
    const endRotX = card.restRotX;
    let startRotX = alignAngle(root.rotation.x, endRotX);
    // Rest poses are exactly PI apart, which has no shortest direction: always turn forward.
    if (faceChanged && Math.abs(endRotX - startRotX) > Math.PI - 0.2) startRotX = endRotX - Math.PI;
    const startYaw = alignAngle(root.rotation.y, home.yaw);
    root.rotation.x = startRotX;
    root.rotation.y = startYaw;
    const tiltX0 = card.tilt.rotation.x;
    const tiltY0 = card.tilt.rotation.y;
    const highlight0 = card.highlight;

    // Touch down slightly tilted past the target, then slide back and flatten.
    // The tilted card's low edge would dig into the table, so the centre rides a little higher.
    const settle = cfg.settleTilt * DEG;
    const landLift = (this.cards.card.height / 2) * Math.sin(settle);
    const dx = home.position.x - x0;
    const dz = home.position.z - z0;
    const dist = Math.hypot(dx, dz);
    const over = dist > 1e-4 ? Math.min(cfg.overshoot, dist * 0.5) / dist : 0;
    const ox = home.position.x + dx * over;
    const oz = home.position.z + dz * over;
    const yStart = y0 - dip;

    const p = { t: 0 }; // travel progress (eased by the tween)
    const l = { t: 0 }; // landing progress

    return this.manager.run(card.id, (tl) => {
      if (delay > 0) tl.delay(delay);
      if (antic > 0) tl.to(root.position, { y: yStart, duration: antic, ease: 'power1.out' }, 0);

      tl.to(p, {
        t: 1, duration: travel, ease: cfg.ease,
        onUpdate: () => {
          const t = p.t;
          root.position.set(
            lerp(x0, ox, t),
            lerp(yStart, home.position.y + landLift, t) + cfg.arcHeight * Math.sin(Math.PI * t),
            lerp(z0, oz, t),
          );
          // Face changes happen inside the flip window, high above the table.
          const q = faceChanged ? smooth(clamp01((t - cfg.flipStart) / (cfg.flipEnd - cfg.flipStart))) : t;
          root.rotation.x = lerp(startRotX, endRotX, q);
          root.rotation.y = lerp(startYaw, home.yaw, t);
          root.scale.setScalar(lerp(s0, 1, t));
          card.tilt.rotation.set(lerp(tiltX0, settle, t), lerp(tiltY0, 0, t), 0);
          card.highlight = highlight0 * (1 - t);
        },
      }, antic);

      // Shadow was switched off while inspecting; bring it back as the card nears the table.
      tl.call(() => card.setShadow(true), null, antic + travel * 0.7);

      tl.to(l, {
        t: 1, duration: landing, ease: cfg.landEase,
        onUpdate: () => {
          root.position.set(
            lerp(ox, home.position.x, l.t),
            home.position.y + landLift * (1 - l.t),
            lerp(oz, home.position.z, l.t),
          );
          card.tilt.rotation.x = settle * (1 - l.t);
        },
      }, antic + travel);

      tl.call(() => {
        card.snapToHome(); // exact clean pose, removes any float drift
        card.setState(CardState.IDLE);
        onLand?.(card);
      });
    });
  }
}
