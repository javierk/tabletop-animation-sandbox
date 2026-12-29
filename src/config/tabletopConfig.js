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
  },
  // "Handmade" look shared by tokens, track plaques and the hero: 0 = clean, 1 = very rough.
  imperfection: {
    amount: 0.5,
    seed: 1,
  },
};
