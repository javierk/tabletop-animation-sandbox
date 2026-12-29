// All durations in seconds. globalSpeed scales every GSAP animation (1 = normal).
export const animationDefaults = {
  globalSpeed: 1,
  hover:   { duration: 0.12, ease: 'power2.out' },
  pickup:  { duration: 0.25, ease: 'power3.out' },
  release: { duration: 0.30, ease: 'power2.inOut' },
  flip:    {
    duration: 0.35,
    ease: 'power2.inOut',
    tableLift: 0.04,   // extra clearance above half the card height while flipping on the table
    inspectLift: 0.15, // small hop while flipping an inspected card
  },
  // One card flying between deck, slots and discard pile (draw, deal, return, discard).
  // duration = anticipation + travel + landing; travel is whatever is left.
  draw: {
    duration: 0.5,
    anticipation: 0.06,       // small dip on the stack before leaving it
    landing: 0.1,             // slide correction + settle after touching down
    dip: 0.006,               // how far the card presses down during anticipation
    arcHeight: 1.1,           // peak height above the straight line, world units
    ease: 'power2.inOut',     // travel easing
    landEase: 'power2.out',   // landing slide / settle easing
    overshoot: 0.1,           // lands this far past the target, then slides back
    flipStart: 0.2,           // flip window as a fraction of the travel (when the face changes)
    flipEnd: 0.75,
    settleTilt: 2.5,          // degrees: card touches down slightly tilted, then flattens
    rotationVariation: 3,     // +/- degrees of random yaw at the destination
    durationVariation: 0.08,  // +/- fraction of random duration variation per card
  },
  deal: { stagger: 0.12 },    // delay between consecutive cards (deal four, return all)
  // Deck shuffle. `strategy` picks the style: 'cascade' | 'sidePile' | 'riffle' | 'combined'.
  // Each style has its own settings block (their values differ). All times are seconds.
  shuffle: {
    strategy: 'cascade',

    // Tilted cascade: the deck is held tilted above the deck spot; small packets slide
    // off its low edge and drop onto a pile that builds up below.
    cascade: {
      duration: 1.3,
      packetCount: 8,           // small packets that slide off the held deck, one after another
      packetVariation: 0.4,     // random +/- spread of packet sizes (0 = equal packets)
      liftTime: 0.2,            // the deck rises and tilts into the "hand"
      settleTime: 0.15,         // pile re-sorts into its final order and slides square
      fallTime: 0.18,           // one packet sliding off the deck and dropping onto the pile
      bounceTime: 0.06,         // the little hop after a packet lands
      bounceHeight: 0.03,
      liftHeight: 0.9,          // height of the held deck's centre above the table
      tiltAngle: 40,            // degrees the held deck leans towards the camera
      holdBack: 0.25,           // the held deck sits this far behind the pile (away from the camera)
      packetLift: 0.1,          // small extra arc while a packet falls
      misalignment: 0.04,       // random x/z offset at touchdown, corrected during settle
      yawMisalignment: 2,       // degrees, same idea
      liftEase: 'power2.out',
      ease: 'power2.in',        // packet fall: slides slowly off the edge, then drops
      landEase: 'power2.out',
    },

    // Side pile: lift the deck, carry packets one by one to a pile beside it, then carry
    // that pile back and drop every card into its final slot.
    sidePile: {
      duration: 1.25,
      packetCount: 5,
      packetVariation: 0.4,
      liftTime: 0.12,           // whole deck rises off the table
      reassembleTime: 0.25,     // the side pile carries back and drops onto the deck spot
      settleTime: 0.12,         // misaligned landing slides square
      liftHeight: 0.35,         // how high the held deck rides above the table
      packetLift: 0.5,          // extra arc height while a packet crosses over
      sideOffset: 1.1,          // sideways distance to the receiving pile (towards table centre)
      misalignment: 0.04,
      yawMisalignment: 2,
      ease: 'power1.inOut',
      landEase: 'power2.out',
    },

    // Riffle: the deck is cut in two, the halves split apart and tilt, then cards peel off
    // the bottoms of both halves and interleave as they fall onto one pile.
    riffle: {
      duration: 1.3,
      liftTime: 0.22,           // cut: halves separate, lift and tilt
      settleTime: 0.15,         // pile re-sorts into its final order and slides square
      fallTime: 0.14,           // one card falling from a half onto the pile
      cutVariation: 0.1,        // the cut lands within +/- this fraction of the middle
      liftHeight: 0.35,         // height of the held halves' centres above the table
      splitDistance: 0.55,      // how far each half moves sideways from the deck spot
      splitAngle: 18,           // degrees each half turns, so the near corners meet
      tiltAngle: 12,            // degrees the halves lean towards the camera
      misalignment: 0.03,
      yawMisalignment: 2,
      liftEase: 'power2.out',
      ease: 'power2.in',        // a released card falls with gravity-like acceleration
      landEase: 'power2.out',
    },

    // Combined: three passes back to back, each one of the styles above (use 'none' to skip
    // a pass). Every pass ends in the same final order. Each pass uses its own style's
    // settings, with every time multiplied by durationScale so the total stays reasonable.
    combined: {
      first: 'riffle',
      second: 'sidePile',
      third: 'cascade',
      durationScale: 0.45,
    },
  },
};
