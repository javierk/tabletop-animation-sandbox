// Units: world units (1 unit = 10 cm), seconds.
export const diceDefaults = {
  maxDice: 10, // upper limit for one roll
  physics: {
    gravity: -98.1, // 9.81 m/s^2 at 1 unit = 10 cm
    tableFriction: 0.6,
    tableRestitution: 0.3,
    wallHeight: 8, // invisible walls keep dice on the table
    areaFarZ: -5.6, // far wall: the camera's top edge is about z = -6.6 on a 16:9 window, so dice stay on screen
    areaHalfWidth: 6.5, // side walls at +/- this x (the debug panel covers the right edge, so not wider)
    wallThickness: 1,
    floorThickness: 5, // physics floor is much thicker than the visible table so hard hits cannot push a die through it
  },
  throw: {
    force: 22, // launch speed toward the far side (units/s)
    forceJitter: 0.25, // +/- fraction of random variation
    height: 2.2, // release height above the table
    spread: 1.6, // random sideways offset of the release point
    angularVelocity: 24, // max spin per axis (rad/s)
    edgeMargin: 1.2, // release point distance from the player's table edge
  },
  settle: {
    speedThreshold: 0.6, // below this linear speed (units/s) the die counts as resting
    spinThreshold: 0.8, // below this spin (rad/s) likewise
    restTime: 0.5, // seconds of rest before the result is read (Rapier sleep can fire sooner)
    stuckTimeout: 8, // give up waiting after this many seconds and read the die as it lies
    flatTolerance: 0.95, // top-face alignment (1 = perfectly flat); lower means cocked
  },
  die: {
    size: 0.7, // edge length (7 cm: bigger than a real die so it reads from the player's seat)
    bevel: 0.12, // corner rounding as a fraction of size
    mass: 1,
    friction: 0.5,
    restitution: 0.35,
    linearDamping: 0.1,
    angularDamping: 0.2,
    color: '#efe6d2', // ivory
    pipColor: '#1a1410',
    roughness: 0.35,
  },
};
