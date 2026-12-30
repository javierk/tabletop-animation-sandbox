// Table components (M8). Units: world units (1 unit = 10 cm), XZ is the table, rotation in degrees.
// Zone layout is sized for the default camera and the shrunk dice area (see docs/MILESTONE_8_PLAN.md).
// width = size along x, depth = size along z (before rotation).
export const tabletopDefaults = {
  zones: {
    lifeTray: { x: -4.6, z: -2.9, rotation: 0, width: 1.35, depth: 1.6 }, // 5 columns x 6 rows
    reserveBowl: { x: -6.2, z: -2.9, rotation: 0, width: 1.2, depth: 1.2 }, // round: width = diameter
    roomTrack: { x: 0, z: -5.3, rotation: 0, width: 6.4, depth: 0.5 }, // 19 positions in a straight line
    relicBoard: { x: 4.0, z: -3.0, rotation: 0, width: 1.3, depth: 1.3 }, // 3 x 3 slots
    relicEntryEdge: { x: 11, z: -3.0, rotation: 0, width: 0.4, depth: 1.3 }, // table edge where tokens enter and leave
    activeWeapon: { x: 3.7, z: -0.8, rotation: 0, width: 0.8, depth: 1.05 }, // ONE face-up card, right of the four slots
    slayedMonsters: { x: 5.0, z: 2.7, rotation: 0, width: 1.95, depth: 0.95 }, // pile of up to 9 face-up cards, each shifted right
  },
  life: {
    max: 10, // starting maximum
    start: 10, // starting value (clamped to max)
    maxLimit: 30, // the tray holds 5 x 6 gems
  },
  relics: {
    allowDuplicates: false,
    compactAfterRemoval: false, // off: the other tokens keep their slots, so the player's mental map stays stable
    materialMode: 'perRelic', // 'perRelic' (each definition's material) | 'wood' | 'metal' (global override)
    metalPreset: 'bronze', // 'bronze' | 'brass' | 'iron': for metal relics without their own preset
    board: {
      height: 0.09,
      margin: 0.09, // wood around the outer hollows
      slotSpacing: 0.42, // centre to centre
      hollowDepth: 0.022,
      hollowClearance: 0.022, // hollow radius = token radius + this
      irregularity: 0.5, // hand-carved unevenness of the board and its hollows (0 clean - 1 rough)
      color: '#6e4b2c', // aged wood
      roughness: 0.85,
      grime: 0.45, // darkening inside the hollows
    },
    token: {
      diameter: 0.34,
      thickness: 0.065,
      bevel: 0.014,
      imperfection: -1, // -1 = use the global "Handmade look" amount
      chipCount: 3,
      chipSize: 0.12,
    },
    wood: { color: '#8a6440', roughness: 0.88, grime: 0.75, wear: 0.4 },
    metal: { roughness: 0.42, patina: 0.6, wear: 0.5 },
    icon: { depth: 1.0, grime: 1.0, wobble: 0.5 }, // depth = bump strength of the carving; wobble = hand-cut filter for imported icons
    motion: {
      duration: 0.75, // entry / exit arc
      arcHeight: 0.8,
      settleDepth: 0.012, // small dip into the hollow on landing
      settleDuration: 0.16,
      removeLift: 0.22, // lift out of the hollow before leaving
      stagger: 0.12, // between tokens when clearing
      shakeAmount: 0.035, // "board full" shake
      shakeDuration: 0.35,
    },
    inspectScale: 1.8, // tokens are small: extra enlargement on top of the card inspect scale
  },
  // Room track (8.5a): start marker + 18 plaques in a straight line. See tabletop/trackModel.js.
  track: {
    layout: 'horizontal-top', // 'horizontal-top' (start left, along the far edge) | 'vertical-side' (start near the player)
    side: 'left', // vertical-side only: 'left' | 'right'
    inset: 0, // moves the line toward the table centre (+) or the edge (-)
    spacing: 0.3, // centre to centre
    verticalX: 5.7, // vertical-side: distance of the line from the table centre
    verticalStartZ: 1.6, // vertical-side: z of the start marker
    plaque: { size: 0.24, height: 0.035 },
    wood: { color: '#8a6440', restColor: '#b08040', roughness: 0.85, carveDepth: 0.8 },
    visited: { mode: 'darker', amount: 0.4, notchColor: '#2a1c10' }, // mode: 'darker' | 'notch' | 'none'
    transition: { duration: 0.5 }, // slide when the layout or side changes
  },
  // Hero miniature (8.5b). Definitions: tabletop/heroDefinitions.js. View: objects/HeroMiniature.js.
  hero: {
    height: 0.36, // figure height incl. base (plaque is 0.24 wide); 0.3 was hard to read from the seated camera
    materialMode: 'wood', // 'wood' (carved, default) | 'metal' (cast)
    metalPreset: 'pewter', // 'pewter' | 'bronze'
    wood: { color: '#d4a872', roughness: 0.72, recess: 0.45, polish: 0.25 }, // recess = darker low / hidden parts; polish = lighter high points
    metal: { roughness: 0.4, recess: 0.6, wear: 0.5 }, // wear = bright upward-facing edges
    imperfection: -1, // -1 = use the global "Handmade look" amount
    seedOffset: 0, // "Regenerate seed" adds 1
    inspectScale: 2.6, // small figure: extra enlargement on top of the card inspect scale
    motion: {
      style: 'hop', // 'hop' | 'slide' | 'hand' (picked up by hand: higher arc, slower)
      stepDuration: 0.34,
      hopHeight: 0.12,
      tilt: 10, // degrees, lean into the move
      turnDuration: 0.12, // turn to face the direction of travel
      settleDepth: 0.012, // small squash on landing
      settleDuration: 0.12,
      moveDelay: 0.06, // pause between hops of a multi-space move
      handDuration: 0.8,
      handHeight: 0.55,
      swapLift: 0.45, // hero switch: lift, swap, place
      swapDuration: 0.6,
    },
    restPulse: { color: '#ffb060', intensity: 0.08, height: 0.2, distance: 0.9, duration: 1.0 }, // warm point light above a rest plaque (intensity in candela: small because it is very close)
  },
  // "Handmade" look shared by tokens, track plaques and the hero: 0 = clean, 1 = very rough.
  imperfection: {
    amount: 0.5,
    seed: 1,
  },
};
