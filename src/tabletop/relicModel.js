// Pure relic board geometry (no three.js): slot positions, board size, entry points, arc path.
// Slot order: row by row from the far-left slot (seen from the player) to the near-right one.

// The board's outer size (square) for the given relic config.
export function boardSize({ board, token }) {
  const hollowR = token.diameter / 2 + board.hollowClearance;
  return 2 * board.slotSpacing + 2 * hollowR + 2 * board.margin;
}

// Local slot offsets [x, z] relative to the board centre, before rotation.
export function slotOffsets(spacing) {
  const out = [];
  for (let row = 0; row < 3; row++) for (let col = 0; col < 3; col++) out.push([(col - 1) * spacing, (row - 1) * spacing]);
  return out;
}

// Local offset -> world [x, z] (same rotation convention as zones.js: degrees, counter-clockwise seen from above).
export function toWorld(zone, [px, pz]) {
  const a = ((zone.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  return [zone.x + px * cos + pz * sin, zone.z - px * sin + pz * cos];
}

// World positions { x, z } of the 9 slots.
export function slotPositions(zone, spacing) {
  return slotOffsets(spacing).map((o) => { const [x, z] = toWorld(zone, o); return { x, z }; });
}

// Where a token for this slot enters / leaves: on the entry edge, at the same sideways offset as its slot,
// so tokens fly in parallel lines instead of all from one point.
export function entryPoint(edgeZone, boardZone, slotPos) {
  return { x: edgeZone.x, z: edgeZone.z + (slotPos.z - boardZone.z) };
}

// Point on a parabolic arc from a to b ({x, y, z}); t in [0, 1]; height = extra lift at the middle.
export function arcPoint(a, b, t, height) {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t + height * 4 * t * (1 - t),
    z: a.z + (b.z - a.z) * t,
  };
}
