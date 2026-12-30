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

// ---- Metal ashtray (stamped steel: thin tall wall, rolled lip, stacking ring, V notches in the rim) ----

export function metalAshtrayDimensions({ diameter, height, wallThickness, floorThickness }) {
  const outerR = diameter / 2;
  const rimInnerR = outerR - wallThickness;
  return { outerR, rimInnerR, floorR: rimInnerR, floorY: floorThickness, height, depth: height - floorThickness };
}

export function metalAshtrayProfile(c) {
  const { outerR: R, floorY, height: H } = metalAshtrayDimensions(c);
  const t = c.wallThickness, step = Math.min(c.baseStep, R * 0.2), base = Math.min(H * 0.18, 0.07);
  const lip = t * 1.6; // radius of the rolled lip
  const pts = [[0, 0], [R - step, 0], [R - step, base * 0.7], [R, base]];
  // Outer wall with extra rows near the top so the notches can bend the rim smoothly.
  for (const f of [0.4, 0.6, 0.75, 0.85, 0.93]) pts.push([R, base + (H - lip - base) * f]);
  pts.push([R, H - lip]);
  for (let i = 1; i <= 5; i++) { // rolled lip: half circle over the top, outside to inside
    const a = (i / 5) * Math.PI;
    pts.push([R - t / 2 + Math.cos(a) * (t / 2 + lip * 0.25), H - lip + Math.sin(a) * lip]);
  }
  const inR = R - t;
  for (const f of [0.93, 0.85, 0.75, 0.6, 0.4]) pts.push([inR, floorY + (H - lip - floorY) * f]);
  pts.push([inR, floorY + t], [inR - t, floorY], [inR * 0.8, floorY], [inR * 0.8 - t, floorY - t * 0.3], [inR * 0.8 - 2 * t, floorY], [0, floorY]); // pressed ring on the floor
  return pts;
}

// How far (down) the rim is cut at this angle: V shapes centred on `notches` evenly spaced angles.
export function notchCut(angle, { notches, notchWidth, notchDepth, diameter }) {
  if (!notches) return 0;
  const halfAngle = notchWidth / diameter; // half the notch width as an angle on the rim
  const spacing = (Math.PI * 2) / notches;
  let d = ((angle % spacing) + spacing) % spacing;
  d = Math.min(d, spacing - d);
  return d >= halfAngle ? 0 : notchDepth * (1 - d / halfAngle);
}

// Bend the upper part of the lathe down inside each notch. positions: flat [x, y, z, ...] array, edited in place.
// Points above `from` move down by the cut, scaled from 0 at `from` to 1 at the top, so the rolled lip follows the V.
export function applyNotches(positions, c) {
  const from = c.height - c.notchDepth * 1.8;
  for (let i = 0; i < positions.length; i += 3) {
    const y = positions[i + 1];
    if (y <= from) continue;
    const cut = notchCut(Math.atan2(positions[i + 2], positions[i]), c);
    if (cut) positions[i + 1] = y - cut * Math.min(1, (y - from) / (c.height - from));
  }
  return positions;
}
