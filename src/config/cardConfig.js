// Units: world units (1 unit = 10 cm), angles in degrees.
export const cardDefaults = {
  card: {
    width: 0.63,
    height: 0.88,
    thickness: 0.003,
    cornerRadius: 0.025,
    roughness: 0.85,
    tableClearance: 0.002, // gap between table and card underside (avoids z-fighting)
  },
  hover: {
    height: 0.14,   // lift above the table
    tilt: 9,        // tilt towards the camera
    scale: 1.06,
    highlight: 0.14, // emissive glow strength, 0..1
  },
  inspect: {
    distance: 5,    // from the camera, along its view direction
    scale: 2.4,
    tilt: 10,       // max pointer-driven tilt
  },
  deck: {
    x: -4.6, // left side: the debug panel covers the right edge of the screen
    z: 1.4,
    separation: 0.008,  // vertical distance between stacked cards
    misalignment: 0.012, // random x/z offset per card
    rotationJitter: 1.2, // random yaw per card
  },
  discard: {
    x: -4.6, // left column, above the deck, clear of the debug panel
    z: -0.8,
    separation: 0.008,
    misalignment: 0.02,
    rotationJitter: 5,
  },
  slots: {
    z: -0.8,
    spacing: 1.35, // distance between the four central card slots
  },
};
