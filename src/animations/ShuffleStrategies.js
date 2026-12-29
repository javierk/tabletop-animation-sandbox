import { DEG, alignAngle, lerp } from '../utils/math.js';

// ---- Strategy interface -----------------------------------------------------
// A shuffle strategy is a plain object:
//   { name: string, build(tl, ctx): void }
// ShuffleAnimations has already shuffled the deck's logical order and re-laid its
// home transforms, so when build() runs every card.home is its FINAL pose.
// build() adds tweens to the GSAP timeline `tl`, starting at time ctx.at, and must
// leave every card in ctx.oldOrder at card.home when its last tween ends. The caller
// then snaps to the exact home and returns the cards to IDLE.
// ctx = {
//   oldOrder: Card[]       the physical stack before the shuffle, bottom -> top
//   newOrder: Card[]       the shuffled logical order, bottom -> top
//   config:   this strategy's settings (config.animation.shuffle[name]); may be a
//             time-scaled copy when the strategy runs as one pass of 'combined'
//   settings: the whole config.animation.shuffle block
//   cardsConfig: runtime config.cards
//   rng:      () => number in [0, 1)
//   at:       time in the timeline where this strategy starts (seconds)
//   from:     (card) => {x, y, z} where the card is when this strategy starts
// }
// A future riffle / spread / magical shuffle only needs this shape and a line in
// ShuffleAnimations.strategies. Its length is config.duration.

const smooth = (q) => q * q * (3 - 2 * q);

// Copy of a style's settings with every time (duration, *Time) multiplied by `scale`.
export function scaleTimes(config, scale) {
  const out = { ...config };
  for (const [key, value] of Object.entries(config)) {
    if (typeof value === 'number' && (key === 'duration' || key.endsWith('Time'))) out[key] = value * scale;
  }
  return out;
}

// Splits n cards into `count` packets (each at least 1 card, summing to n).
// variation 0 = equal packets; larger values vary the sizes randomly.
export function splitIntoPackets(n, count, variation, rng) {
  const weights = Array.from({ length: count }, () => Math.max(0.1, 1 + variation * (rng() * 2 - 1)));
  const total = weights.reduce((a, b) => a + b, 0);
  const sizes = weights.map((w) => Math.max(1, Math.round((n * w) / total)));
  // Rounding can leave the sum off by a few: fix it up on the smallest / largest packets.
  let diff = n - sizes.reduce((a, b) => a + b, 0);
  while (diff !== 0) {
    const i = diff > 0 ? sizes.indexOf(Math.min(...sizes)) : sizes.indexOf(Math.max(...sizes));
    if (diff < 0 && sizes[i] <= 1) break; // cannot shrink below one card (count <= n guarantees this ends)
    sizes[i] += Math.sign(diff);
    diff -= Math.sign(diff);
  }
  return sizes;
}

// Shared set-up: packets cut off the top of the physical stack (the first packet ends up
// at the bottom of the new pile; cards keep their order inside a packet), the start poses,
// and the random landing offsets that the settle phase corrects.
function prepare({ oldOrder, config: cfg, cardsConfig, rng, from }) {
  const n = oldOrder.length;
  const packetCount = Math.min(Math.max(1, Math.round(cfg.packetCount)), n);
  const sizes = splitIntoPackets(n, packetCount, cfg.packetVariation, rng);
  const { thickness, tableClearance } = cardsConfig.card;
  const baseY = tableClearance + thickness / 2;
  const sep = cardsConfig.deck.separation;

  const start = new Map(oldOrder.map((c) => { const p = from(c); return [c, { x: p.x, y: p.y, z: p.z }]; }));
  const packets = [];
  const pileIndex = new Map();
  let top = n;
  let k = 0;
  for (const size of sizes) {
    const packet = oldOrder.slice(top - size, top);
    top -= size;
    packet.forEach((card) => pileIndex.set(card, k++));
    packets.push(packet);
  }
  const off = new Map(oldOrder.map((c) => [c, {
    x: (rng() * 2 - 1) * cfg.misalignment,
    z: (rng() * 2 - 1) * cfg.misalignment,
    yaw: (rng() * 2 - 1) * cfg.yawMisalignment * DEG,
  }]));
  const startYaw = new Map(oldOrder.map((c) => [c, alignAngle(c.root.rotation.y, c.home.yaw)]));
  for (const card of oldOrder) card.root.rotation.y = startYaw.get(card);

  return { n, packetCount, packets, start, off, startYaw, baseY, sep, pileIndex };
}

// ---- Tilted cascade ---------------------------------------------------------
// The deck is lifted and tilted towards the camera as one rigid block, like a deck held in
// a hand above the table. Small packets slide off its low edge one after another (their
// falls overlap) and drop onto a pile that builds up on the deck spot.
// A real overhand shuffle always gives the same kind of permutation; ours must match the
// Fisher-Yates order, so the pile is built in overhand order and then re-sorted into the
// final order during the settle (the pile is only ~0.16 thick, so this is a small move).
export const cascadeShuffle = {
  name: 'cascade',

  build(tl, ctx) {
    const { oldOrder, config: cfg, at = 0 } = ctx;
    const { n, packetCount, packets, start, off, startYaw, baseY, sep, pileIndex } = prepare(ctx);
    const pileY = (card) => baseY + pileIndex.get(card) * sep;
    const theta = cfg.tiltAngle * DEG;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);

    // Centre of the resting stack.
    let cx = 0; let cy = 0; let cz = 0;
    for (const s of start.values()) { cx += s.x; cy += s.y; cz += s.z; }
    cx /= n; cy /= n; cz /= n;

    // The held pose: the whole stack rotated by theta about the X axis around its centre
    // (far edge up, near edge down), moved up and a bit away from the camera.
    // liftHeight is a fixed world distance: with big cards the tilted low edge (height/2 * sin
    // below the centre) would dip into the table, so the lift grows to what the card size
    // needs (plus half the stack height for the pile building up). Default-size cards keep
    // the configured value.
    const { thickness, height } = ctx.cardsConfig.card;
    let lowest = 0; // lowest card centre in the tilted deck, relative to the lift height
    const held = new Map(oldOrder.map((c) => {
      const s = start.get(c);
      const oy = s.y - cy;
      const oz = s.z - cz;
      const rel = oy * cos - oz * sin;
      lowest = Math.min(lowest, rel);
      return [c, { x: s.x, y: rel, z: cz - cfg.holdBack + oy * sin + oz * cos }];
    }));
    const dip = (height / 2) * Math.abs(sin) + (thickness / 2) * cos;
    const lift = Math.max(cfg.liftHeight, baseY + 0.02 + dip + (n * sep) / 2 - lowest);
    for (const pose of held.values()) pose.y += lift;

    // 1) Lift and tilt the whole deck.
    const h = { t: 0 };
    tl.to(h, {
      t: 1, duration: cfg.liftTime, ease: cfg.liftEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const s = start.get(card);
          const e = held.get(card);
          card.root.position.set(lerp(s.x, e.x, h.t), lerp(s.y, e.y, h.t), lerp(s.z, e.z, h.t));
          card.tilt.rotation.x = theta * h.t;
        }
      },
    }, at);

    // 2) Cascade: packets start a little apart in time, so their falls overlap.
    const cascade = Math.max(0, cfg.duration - cfg.liftTime - cfg.settleTime);
    const fall = cfg.fallTime;
    const step = packetCount > 1 ? Math.max(0.02, (cascade - fall - cfg.bounceTime) / (packetCount - 1)) : 0;
    packets.forEach((packet, j) => {
      const t0 = at + cfg.liftTime + j * step;
      const p = { t: 0 };
      tl.to(p, {
        t: 1, duration: fall, ease: cfg.ease,
        onUpdate: () => {
          for (const card of packet) {
            const s = held.get(card);
            const o = off.get(card);
            card.root.position.set(
              lerp(s.x, card.home.position.x + o.x, p.t),
              lerp(s.y, pileY(card), p.t) + cfg.packetLift * Math.sin(Math.PI * p.t),
              lerp(s.z, card.home.position.z + o.z, p.t),
            );
            card.root.rotation.y = lerp(startYaw.get(card), card.home.yaw + o.yaw, p.t);
            card.tilt.rotation.x = theta * (1 - smooth(p.t)); // levels out as it lands
          }
        },
      }, t0);

      const b = { t: 0 };
      tl.to(b, {
        t: 1, duration: cfg.bounceTime, ease: 'none',
        onUpdate: () => {
          const hop = cfg.bounceHeight * Math.sin(Math.PI * b.t) * (1 - b.t);
          for (const card of packet) card.root.position.y = pileY(card) + hop;
        },
      }, t0 + fall);
    });

    // 3) Settle: re-sort the pile into the final order and slide every card square.
    const lastLanding = cfg.liftTime + (packetCount - 1) * step + fall + cfg.bounceTime;
    const settleAt = at + Math.max(cfg.liftTime + cascade, lastLanding);
    const l = { t: 0 };
    tl.to(l, {
      t: 1, duration: cfg.settleTime, ease: cfg.landEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const o = off.get(card);
          card.root.position.set(
            card.home.position.x + o.x * (1 - l.t),
            lerp(pileY(card), card.home.position.y, l.t),
            card.home.position.z + o.z * (1 - l.t),
          );
          card.root.rotation.y = card.home.yaw + o.yaw * (1 - l.t);
        }
      },
    }, settleAt);
  },
};

// ---- Side pile ----------------------------------------------------------------
// Lift the deck, cut packets off the top and carry each one to a pile beside the deck,
// then carry that pile back and drop every card into its final slot.
export const sidePileShuffle = {
  name: 'sidePile',

  build(tl, ctx) {
    const { oldOrder, config: cfg, at = 0 } = ctx;
    const { packetCount, packets, start, off, baseY, sep, pileIndex } = prepare(ctx);
    const lifted = (c) => start.get(c).y + cfg.liftHeight;
    const sidePose = (c) => ({
      x: start.get(c).x + cfg.sideOffset,
      y: baseY + pileIndex.get(c) * sep + cfg.liftHeight,
      z: start.get(c).z,
    });

    // 1) Lift the whole deck.
    const h = { t: 0 };
    tl.to(h, {
      t: 1, duration: cfg.liftTime, ease: cfg.landEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const s = start.get(card);
          card.root.position.set(s.x, lerp(s.y, lifted(card), h.t), s.z);
        }
      },
    }, at);

    // 2) Cut packets off the top, one after another, and carry each to the side pile.
    const fixed = cfg.liftTime + cfg.reassembleTime + cfg.settleTime;
    const per = Math.max(0.05, (cfg.duration - fixed) / packetCount);
    packets.forEach((packet, j) => {
      const p = { t: 0 };
      tl.to(p, {
        t: 1, duration: per, ease: cfg.ease,
        onUpdate: () => {
          for (const card of packet) {
            const s = start.get(card);
            const e = sidePose(card);
            card.root.position.set(
              lerp(s.x, e.x, p.t),
              lerp(lifted(card), e.y, p.t) + cfg.packetLift * Math.sin(Math.PI * p.t),
              lerp(s.z, e.z, p.t),
            );
          }
        },
      }, at + cfg.liftTime + j * per);
    });

    // 3) Carry the side pile back; every card lands slightly off its final slot.
    const q = { t: 0 };
    const tReassemble = at + cfg.liftTime + packetCount * per;
    tl.to(q, {
      t: 1, duration: cfg.reassembleTime, ease: cfg.ease,
      onUpdate: () => {
        for (const card of oldOrder) {
          const s = sidePose(card);
          const o = off.get(card);
          card.root.position.set(
            lerp(s.x, card.home.position.x + o.x, q.t),
            lerp(s.y, card.home.position.y, q.t) + cfg.packetLift * 0.5 * Math.sin(Math.PI * q.t),
            lerp(s.z, card.home.position.z + o.z, q.t),
          );
        }
      },
    }, tReassemble);

    // 4) Correct the misalignment: slide square and settle.
    const l = { t: 0 };
    tl.to(l, {
      t: 1, duration: cfg.settleTime, ease: cfg.landEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const o = off.get(card);
          card.root.position.x = card.home.position.x + o.x * (1 - l.t);
          card.root.position.z = card.home.position.z + o.z * (1 - l.t);
          card.root.rotation.y = card.home.yaw + o.yaw * (1 - l.t);
        }
      },
    }, tReassemble + cfg.reassembleTime);
  },
};

// ---- Riffle -----------------------------------------------------------------
// The deck is cut near the middle. The two halves move apart, lift, lean towards the camera
// and turn so their near corners meet. Then cards peel off the bottoms of both halves and
// fall onto one pile on the deck spot, interleaving as they go. Which half releases next is
// random, weighted by how many cards each half has left (the usual riffle model), and the
// order inside each half is kept. As with the overhand styles, the pile is then re-sorted
// into the Fisher-Yates order during the settle.
export const riffleShuffle = {
  name: 'riffle',

  build(tl, ctx) {
    const { oldOrder, config: cfg, cardsConfig, rng, from, at = 0 } = ctx;
    const n = oldOrder.length;
    const { thickness, tableClearance, width, height } = cardsConfig.card;
    const sep = cardsConfig.deck.separation;
    const baseY = tableClearance + thickness / 2;
    const theta = cfg.tiltAngle * DEG;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const phi = cfg.splitAngle * DEG;
    // liftHeight and splitDistance are fixed world distances, so big cards would dip into the
    // table (the tilt lowers a card's edge by height/2 * sin) and the two turned halves would
    // cross each other. Grow both to what the card size needs; default-size cards keep the
    // configured values.
    const split = Math.max(cfg.splitDistance, 1.05 * ((width / 2) * Math.cos(phi) + (height / 2) * Math.sin(phi)));

    const start = new Map(oldOrder.map((c) => { const p = from(c); return [c, { x: p.x, y: p.y, z: p.z }]; }));
    const startYaw = new Map(oldOrder.map((c) => [c, alignAngle(c.root.rotation.y, c.home.yaw)]));
    for (const card of oldOrder) card.root.rotation.y = startYaw.get(card);
    const off = new Map(oldOrder.map((c) => [c, {
      x: (rng() * 2 - 1) * cfg.misalignment,
      z: (rng() * 2 - 1) * cfg.misalignment,
      yaw: (rng() * 2 - 1) * cfg.yawMisalignment * DEG,
    }]));

    // Cut: the lower part goes left, the upper part right (at least one card in each).
    const cut = Math.min(n - 1, Math.max(1, Math.round(n * (0.5 + cfg.cutVariation * (rng() * 2 - 1)))));
    const left = oldOrder.slice(0, cut);
    const right = oldOrder.slice(cut);

    // Held poses: each half is a rigid block, shifted sideways, raised, tilted and turned.
    const held = new Map();
    const heldYaw = new Map();
    let lowest = 0; // lowest card centre inside a tilted half, relative to the lift height
    for (const [cards, dir] of [[left, -1], [right, 1]]) {
      let cy = 0; let cz = 0;
      for (const c of cards) { cy += start.get(c).y; cz += start.get(c).z; }
      cy /= cards.length; cz /= cards.length;
      for (const c of cards) {
        const s = start.get(c);
        const oy = s.y - cy;
        const oz = s.z - cz;
        const rel = oy * cos - oz * sin;
        lowest = Math.min(lowest, rel);
        held.set(c, { x: s.x + dir * split, y: rel, z: cz + oy * sin + oz * cos });
        heldYaw.set(c, startYaw.get(c) - dir * phi);
      }
    }
    // The tilted edge dips height/2 * sin below a card's centre; leave room for the pile
    // growing under the falling cards too (half the stack height).
    const dip = (height / 2) * Math.abs(sin) + (thickness / 2) * cos;
    const lift = Math.max(cfg.liftHeight, baseY + 0.02 + dip + (n * sep) / 2 - lowest);
    for (const pose of held.values()) pose.y += lift;

    // Release order = pile order, bottom to top: a random interleave of the two halves.
    const merged = [];
    let i = 0;
    let j = 0;
    while (i < left.length || j < right.length) {
      const leftLeft = left.length - i;
      const rightLeft = right.length - j;
      const takeLeft = rightLeft === 0 || (leftLeft > 0 && rng() < leftLeft / (leftLeft + rightLeft));
      merged.push(takeLeft ? left[i++] : right[j++]);
    }
    const pileIndex = new Map(merged.map((c, k) => [c, k]));
    const pileY = (card) => baseY + pileIndex.get(card) * sep;

    // 1) Cut: the halves separate, lift and tilt.
    const h = { t: 0 };
    tl.to(h, {
      t: 1, duration: cfg.liftTime, ease: cfg.liftEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const s = start.get(card);
          const e = held.get(card);
          card.root.position.set(lerp(s.x, e.x, h.t), lerp(s.y, e.y, h.t), lerp(s.z, e.z, h.t));
          card.root.rotation.y = lerp(startYaw.get(card), heldYaw.get(card), h.t);
          card.tilt.rotation.x = theta * h.t;
        }
      },
    }, at);

    // 2) Riffle: one card released every `step` seconds, so many falls overlap.
    const span = Math.max(0, cfg.duration - cfg.liftTime - cfg.settleTime);
    const fall = cfg.fallTime;
    const step = n > 1 ? Math.max(0.008, (span - fall) / (n - 1)) : 0;
    merged.forEach((card, k) => {
      const p = { t: 0 };
      const o = off.get(card);
      tl.to(p, {
        t: 1, duration: fall, ease: cfg.ease,
        onUpdate: () => {
          const s = held.get(card);
          card.root.position.set(
            lerp(s.x, card.home.position.x + o.x, p.t),
            lerp(s.y, pileY(card), p.t),
            lerp(s.z, card.home.position.z + o.z, p.t),
          );
          card.root.rotation.y = lerp(heldYaw.get(card), card.home.yaw + o.yaw, p.t);
          card.tilt.rotation.x = theta * (1 - p.t);
        },
      }, at + cfg.liftTime + k * step);
    });

    // 3) Settle: re-sort the pile into the final order and slide every card square.
    const lastLanding = cfg.liftTime + (n - 1) * step + fall;
    const settleAt = at + Math.max(cfg.liftTime + span, lastLanding);
    const l = { t: 0 };
    tl.to(l, {
      t: 1, duration: cfg.settleTime, ease: cfg.landEase,
      onUpdate: () => {
        for (const card of oldOrder) {
          const o = off.get(card);
          card.root.position.set(
            card.home.position.x + o.x * (1 - l.t),
            lerp(pileY(card), card.home.position.y, l.t),
            card.home.position.z + o.z * (1 - l.t),
          );
          card.root.rotation.y = card.home.yaw + o.yaw * (1 - l.t);
        }
      },
    }, settleAt);
  },
};

// ---- Combined ---------------------------------------------------------------
// Several passes back to back, each one of the other styles (settings.combined.first /
// second / third; a name that is not a style, such as 'none', skips that pass).
// Every pass ends with all cards at their final homes, so the next pass simply starts from
// there. Each pass uses its own style's settings with all times scaled by durationScale.
export function createCombinedShuffle(strategies) {
  return {
    name: 'combined',

    build(tl, ctx) {
      const { first, second, third, durationScale } = ctx.settings.combined;
      let at = ctx.at ?? 0;
      let firstBuilt = true;
      [first, second, third].forEach((name) => {
        const strategy = strategies[name];
        if (!strategy || strategy.name === 'combined') return; // unknown or self-referencing: skip the pass
        const config = scaleTimes(ctx.settings[name], durationScale);
        // The first pass starts where the cards are now; later passes start at the homes.
        const from = firstBuilt ? ctx.from : (card) => card.home.position;
        strategy.build(tl, { ...ctx, config, at, from });
        firstBuilt = false;
        at += config.duration;
      });
    },
  };
}
