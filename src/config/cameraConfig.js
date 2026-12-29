// Units: world units (1 unit = 10 cm), angles in degrees.
export const cameraDefaults = {
  fov: 38,            // vertical field of view
  pitch: 55,          // downward viewing angle
  distance: 11,       // camera distance from the target
  targetX: 0,
  targetZ: -0.5,      // look slightly past the table centre
  referenceAspect: 16 / 9, // narrower screens pull the camera back to keep framing
  devOrbit: false,    // development OrbitControls (off in normal use)
  // Optional head-movement effect: the camera shifts a little with the mouse, always as an
  // offset from the base position above. Amounts are world units (1 unit = 10 cm) at the
  // canvas edge with strength 1; they are small because the camera is ~11 units away.
  parallax: {
    enabled: false,
    strength: 1,              // global multiplier on all amounts
    horizontalAmount: 0.5,    // sideways, along the camera's right
    depthAmount: 0.35,        // pointer up = camera leans toward the far side of the table
    verticalAmount: 0,        // optional up/down
    smoothing: 6,             // follow speed while the pointer is active (1/s)
    returnSmoothing: 4,       // speed of settling back to the base position (1/s)
    deadZone: 0.05,           // central pointer area (0-1) that produces no movement
    inspectionMultiplier: 0,  // strength factor while a card is inspected
    disableOnTouch: true,     // ignore touch pointers
    disableOverUI: true,      // false = keep the last pointer position while over the panel
  },
};
