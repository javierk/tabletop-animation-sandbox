// Table zones: named rectangles on the table (position, rotation, size), kept in config.tabletop.zones.
// Pure functions, no three.js, so they run in Node tests.
export const ZONE_NAMES = ['lifeTray', 'reserveBowl', 'roomTrack', 'relicBoard', 'relicEntryEdge', 'activeWeapon', 'slayedMonsters'];

// Outline colours for the debug view (one per zone so they can be told apart without labels).
export const ZONE_COLORS = {
  lifeTray: '#ff5a5a', reserveBowl: '#ffb347', roomTrack: '#5ad1ff', relicBoard: '#b48aff', relicEntryEdge: '#7dff7d', activeWeapon: '#ffe14d', slayedMonsters: '#ff7ab8',
};

// The four corners [x, z] of a zone, in order, after applying its rotation (degrees, counter-clockwise seen from above).
export function zoneCorners({ x, z, rotation = 0, width, depth }) {
  const a = (rotation * Math.PI) / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  const hw = width / 2, hd = depth / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([px, pz]) => [x + px * cos + pz * sin, z - px * sin + pz * cos]);
}

// Axis-aligned bounds of the rotated zone: { minX, maxX, minZ, maxZ }.
export function zoneBounds(zone) {
  const xs = zoneCorners(zone).map((c) => c[0]), zs = zoneCorners(zone).map((c) => c[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

// True when two zones' bounding boxes overlap (a quick layout sanity check; touching edges do not count).
export function zonesOverlap(a, b) {
  const p = zoneBounds(a), q = zoneBounds(b);
  return p.minX < q.maxX && q.minX < p.maxX && p.minZ < q.maxZ && q.minZ < p.maxZ;
}

// Changes when any zone value changes; the debug view uses it to know when to redraw.
export function zonesSignature(zones) {
  return ZONE_NAMES.map((n) => { const z = zones[n]; return `${z.x},${z.z},${z.rotation},${z.width},${z.depth}`; }).join('|');
}
