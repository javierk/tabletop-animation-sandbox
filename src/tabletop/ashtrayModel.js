// Pure ashtray shape (no three.js, runs in Node tests). Profile for LatheGeometry as [radius, y] pairs:
// bottom centre -> outer edge -> up the outer wall -> across the rim -> down the inner wall -> across the
// floor to the centre. That order makes every face point out of the wood (into the cavity on the inside).
export function ashtrayDimensions({ diameter, height, rimWidth, floorThickness, wallSlope }) {
  const outerR = diameter / 2;
  const rimInnerR = Math.max(outerR - rimWidth, outerR * 0.3);
  const floorY = Math.min(Math.max(floorThickness, 0.005), height * 0.8);
  const depth = height - floorY;
  const floorR = Math.max(rimInnerR - Math.min(Math.max(wallSlope, 0), 1) * depth, rimInnerR * 0.3);
  return { outerR, rimInnerR, floorR, floorY, height, depth };
}

export function ashtrayProfile(config) {
  const { outerR, rimInnerR, floorR, floorY, height } = ashtrayDimensions(config);
  const bevel = Math.min(0.015, (outerR - rimInnerR) / 4, height / 8); // small round-off so the edges catch light
  return [
    [0, 0],
    [outerR - bevel, 0],
    [outerR, bevel],
    [outerR * 0.985, height - bevel], // outer wall leans in a little
    [outerR * 0.985 - bevel, height],
    [rimInnerR + bevel, height],
    [rimInnerR, height - bevel],
    [floorR + (rimInnerR - floorR) * 0.1, floorY + bevel * 2], // inner wall, curving into the floor
    [floorR, floorY],
    [0, floorY],
  ];
}

// Is a point (relative to the ashtray centre, y measured from the table) inside the cavity?
// Used by tests and to spot gems that bounced out.
export function insideAshtray(dims, x, y, z, margin = 0) {
  const r = Math.hypot(x, z);
  return y > dims.floorY - margin - 0.05 && y < dims.height + 0.5 && r < dims.rimInnerR + margin;
}
