// Life gems (M8): glass gems in an ashtray. Units: world units (1 unit = 10 cm).
export const gemDefaults = {
  geometry: {
    shape: 'cabochon', // 'cabochon' (round dome) or 'cube' (square cut, faceted)
    // Square cut: a cube whose edges and corners are cut off, with a sloped band around the top face.
    cube: {
      size: 0.17, // edge length (about the cabochon's footprint)
      cornerCut: 0.3, // how much of each edge is cut away (0 = sharp cube, 0.6 = very rounded)
      crown: 0.25, // extra slope around the top face only (step-cut look)
    },
    diameter: 0.19,
    height: 0.09,
    curvature: 1, // dome shape: 1 = round, below 1 = pointier, above 1 = flatter top
    edgeRoundness: 0.25, // 0 = sharp bottom edge, 1 = fully rounded (fraction of the height)
    segments: 24, // around the gem; the dome profile uses about half as many rings
  },
  variation: {
    amount: 0.5, // 0 = identical gems, 1 = size +-5% (orientation comes from the physics)
    seed: 1,
  },
  // Ashtray that holds the gems. Sits at the centre of the lifeTray zone.
  // style picks the model; the wood values are the top-level ones (kept there so older saves still load).
  ashtray: {
    style: 'wood', // 'wood' or 'metal'
    metal: {
      diameter: 1.25,
      height: 0.36, // taller walls than the wooden one
      wallThickness: 0.02,
      floorThickness: 0.03,
      baseStep: 0.04, // the narrower ring at the bottom (stacking ring)
      notches: 3, // V cuts in the rim (cigarette rests); 0 = none
      notchWidth: 0.16,
      notchDepth: 0.07,
      segments: 96, // high, so the notches come out sharp
      color: '#c9ccd1',
      roughness: 0.32,
    },
    diameter: 1.35,
    height: 0.24,
    rimWidth: 0.1, // flat top of the rim
    floorThickness: 0.05,
    wallSlope: 0.6, // 0 = vertical inner wall, 1 = wall leans in as far as it is deep
    segments: 48,
    color: '#9a6a40',
    roughness: 0.65,
  },
  // Adding life: each gem is released above the ashtray and falls in.
  drop: {
    height: 0.6, // above the rim
    spread: 0.5, // release point: fraction of the inner radius (0 = always the centre)
    stagger: 0.12, // seconds between gems
  },
  // Taking life: the top gem lifts out and fades away.
  remove: {
    lift: 0.5,
    duration: 0.5,
    stagger: 0.12,
  },
  physics: {
    mass: 0.02,
    friction: 0.5,
    restitution: 0.2,
    linearDamping: 0.3,
    angularDamping: 0.8,
  },
  counter: {
    show: true, // "8 / 20" text below the ashtray
  },
  material: {
    quality: 'high', // 'high' = real transmission, 'medium' = see-through glossy with inner glow, 'low' = opaque glossy
    colorPreset: 'red', // a name from GEM_COLOR_PRESETS, or 'custom' once the colour is picked by hand
    color: '#c4122f',
    attenuationColor: '#8a0a1c',
    attenuationDistance: 0.3,
    transmission: 1,
    thickness: 0.06,
    ior: 1.5,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envIntensity: 1.2,
    glow: 0.6, // inner glow (emissive, in the depth colour): keeps the glass coloured on a dark table
  },
};
