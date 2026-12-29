// The four central card positions, in a row facing the player.
// Returns plain data: { x, z, yaw }. Units: world units, yaw in radians.
export function createSlots(config) {
  const { spacing, z } = config.slots;
  return [0, 1, 2, 3].map((i) => ({ x: (i - 1.5) * spacing, z, yaw: 0 }));
}
