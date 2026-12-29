// Units: world units (1 unit = 10 cm), angles in degrees.
export const cameraDefaults = {
  fov: 38,            // vertical field of view
  pitch: 55,          // downward viewing angle
  distance: 11,       // camera distance from the target
  targetX: 0,
  targetZ: -0.5,      // look slightly past the table centre
  referenceAspect: 16 / 9, // narrower screens pull the camera back to keep framing
  devOrbit: false,    // development OrbitControls (off in normal use)
};
