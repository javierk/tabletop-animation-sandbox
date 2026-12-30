import { TRACK_SPACES, spaceAt } from './state/hero.js';
import { createRng, clamp01 } from './variation.js';

// Pure model of the room track view (no canvas, no scene): layout maths, plaque outline, atlas cells,
// digit strokes and the visited set. Node-testable; RoomTrack.js and TrackAtlas.js use it.

export const TRACK_LAYOUTS = ['horizontal-top', 'vertical-side'];
export const TRACK_COUNT = TRACK_SPACES + 1; // start marker + 18 spaces

// ---- Layout: one code path, position = origin + direction * index * spacing ------------------------------

// horizontal-top: centred on the roomTrack zone, start on the left, runs to the right.
// vertical-side: along the left or right side, start near the player (+Z), runs away from the player.
// `inset` moves the whole line toward the table centre (positive) or toward the edge (negative).
// The zone's rotation, width and depth are ignored: the size comes from spacing.
export function trackFrame(cfg, zone) {
  if (cfg.layout === 'vertical-side') {
    const sign = cfg.side === 'right' ? 1 : -1;
    return { origin: { x: sign * (cfg.verticalX - cfg.inset), z: cfg.verticalStartZ }, dir: { x: 0, z: -1 } };
  }
  const span = TRACK_SPACES * cfg.spacing;
  return { origin: { x: zone.x - span / 2, z: zone.z + cfg.inset }, dir: { x: 1, z: 0 } };
}

export function trackPositions(cfg, zone) {
  const { origin, dir } = trackFrame(cfg, zone);
  return Array.from({ length: TRACK_COUNT }, (_, i) => ({ x: origin.x + dir.x * i * cfg.spacing, z: origin.z + dir.z * i * cfg.spacing }));
}

// Settings that move the plaques (a change here repositions, no rebuild). `animated` = layout or side changed.
export function layoutKey(cfg, zone) {
  return JSON.stringify([cfg.layout, cfg.side, cfg.inset, cfg.spacing, cfg.verticalX, cfg.verticalStartZ, zone.x, zone.z]);
}

// ---- Visited spaces ----------------------------------------------------------------------------------------

// The spaces the hero passes over or lands on while moving from -> to (the starting space is not added).
export function markVisited(visited, from, to) {
  const step = to >= from ? 1 : -1;
  for (let i = from + step; step > 0 ? i <= to : i >= to; i += step) visited.add(i);
  return visited;
}

// ---- Atlas: one texture holds every carving. Cells are numbered row by row from the top-left. -------------

export const ATLAS = { cols: 5, rows: 4, cell: 128 };
export const CAMPFIRE_CELL = 15;
export const START_CELL = 16;
export const BLANK_CELL = 17;

// Rooms 1..15 -> cells 0..14, rest -> campfire, start -> start mark.
export function atlasIndex(index) {
  const s = spaceAt(index);
  if (s.type === 'room') return s.roomNumber - 1;
  return s.type === 'rest' ? CAMPFIRE_CELL : START_CELL;
}

// UV rectangle of a cell (texture v runs upward, canvas rows downward).
export function cellRect(cell) {
  const col = cell % ATLAS.cols, row = Math.floor(cell / ATLAS.cols);
  return { u0: col / ATLAS.cols, u1: (col + 1) / ATLAS.cols, v0: 1 - (row + 1) / ATLAS.rows, v1: 1 - row / ATLAS.rows };
}

// Seven-segment strokes (a top, b top-right, c bottom-right, d bottom, e bottom-left, f top-left, g middle).
const DIGIT_SEGMENTS = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
export const digitSegments = (d) => DIGIT_SEGMENTS[d].split('');

// End points of a segment inside a digit box (x, y in 0..1, y down).
const SEGMENT_ENDS = {
  a: [[0, 0], [1, 0]], b: [[1, 0], [1, 0.5]], c: [[1, 0.5], [1, 1]], d: [[0, 1], [1, 1]],
  e: [[0, 0.5], [0, 1]], f: [[0, 0], [0, 0.5]], g: [[0, 0.5], [1, 0.5]],
};
export const segmentEnds = (segment) => SEGMENT_ENDS[segment];

// Where the digits of a room number go inside a cell of `size` px: [{ digit, x, y, w, h }]. One or two digits, centred.
export function numberBoxes(n, size) {
  const digits = String(n).split('').map(Number);
  const h = size * (digits.length === 1 ? 0.5 : 0.46), w = h * 0.52;
  const gap = w * 0.5, total = digits.length * w + (digits.length - 1) * gap;
  const x0 = (size - total) / 2, y0 = (size - h) / 2;
  return digits.map((digit, i) => ({ digit, x: x0 + i * (w + gap), y: y0, w, h }));
}

// ---- Plaque shape ---------------------------------------------------------------------------------------------

// One plaque: a flat, slightly irregular disc with a bevelled rim, standing on y = 0.
// Vertices: 0 = centre of the top, then ring A (top edge), ring B (bevel foot), ring C (bottom of the side).
// uv = [u, v] in 0..1 across the plaque top (planar, z up the page = away from the player), `uvTop` marks
// vertices that show the carving (the rest show a blank wood cell). The notch is a small quad on top that is
// only shown for visited spaces in "notch" mode.
export function plaqueTemplate({ size, height, amount = 0.5, seed = 1, segments = 16 }) {
  const a = clamp01(amount), rng = createRng(seed);
  const r = size / 2, bevel = height * 0.45;
  const phi1 = rng() * Math.PI * 2, phi2 = rng() * Math.PI * 2;
  const radii = Array.from({ length: segments }, (_, i) => {
    const t = (i / segments) * Math.PI * 2;
    return r * (1 + a * 0.07 * (0.6 * Math.sin(2 * t + phi1) + 0.4 * Math.sin(3 * t + phi2)) + a * 0.025 * (rng() * 2 - 1));
  });
  const reach = r * 1.12; // planar uv scale: the carving area covers the whole top
  const positions = [0, height, 0], uv = [0.5, 0.5], uvTop = [1];
  const ring = (radiusOf, y, top) => radii.forEach((R, i) => {
    const t = (i / segments) * Math.PI * 2, rr = radiusOf(R);
    const x = rr * Math.cos(t), z = rr * Math.sin(t);
    positions.push(x, y, z);
    uv.push(0.5 + x / (2 * reach), 0.5 - z / (2 * reach));
    uvTop.push(top ? 1 : 0);
  });
  ring((R) => R - bevel, height, true); // A
  ring((R) => R, height - bevel, true); // B
  ring((R) => R, 0, false); // C
  const A = (i) => 1 + (i % segments), B = (i) => 1 + segments + (i % segments), C = (i) => 1 + 2 * segments + (i % segments);
  const indices = [];
  for (let i = 0; i < segments; i++) {
    indices.push(0, A(i + 1), A(i)); // top fan
    indices.push(A(i), A(i + 1), B(i), A(i + 1), B(i + 1), B(i)); // bevel
    indices.push(B(i), B(i + 1), C(i), B(i + 1), C(i + 1), C(i)); // side
  }
  // Notch: a small dark bar near the far (-z) rim, a hair above the top so it never z-fights.
  const w = size * 0.1, z0 = -r * 0.68, z1 = -r * 0.42, yn = height + 0.0008;
  const notch = [-w, yn, z0, w, yn, z0, w, yn, z1, -w, yn, z1];
  return { positions, uv, uvTop, indices, notch, notchIndices: [0, 2, 1, 0, 3, 2], vertexCount: 1 + 3 * segments, radii, bevel };
}
