// Pure data (no three.js): which value sits on which local face of a D6.
// Opposite faces sum to 7. Step 3 reads the result by comparing these local
// normals with world up, never with Euler angles.
export const D6_FACES = [
  { value: 1, normal: [0, 1, 0] },
  { value: 6, normal: [0, -1, 0] },
  { value: 2, normal: [0, 0, 1] },
  { value: 5, normal: [0, 0, -1] },
  { value: 3, normal: [1, 0, 0] },
  { value: 4, normal: [-1, 0, 0] },
];

// Normals of the six geometry groups of BoxGeometry / RoundedBoxGeometry, in group order
// (materialIndex 0..5). Checked against the real geometry by a test, because the value of a face
// must always come from its normal, never from the material index.
export const BOX_GROUP_NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const sameNormal = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

// Geometry group (material slot) that holds the given value, or -1 for an unknown value.
export function groupIndexForValue(value) {
  const face = D6_FACES.find((f) => f.value === value);
  return face ? BOX_GROUP_NORMALS.findIndex((n) => sameNormal(n, face.normal)) : -1;
}

// Index in D6_FACES (also the pip group/material slot) for a value, or -1.
export function faceIndexForValue(value) {
  return D6_FACES.findIndex((f) => f.value === value);
}

// Pip positions on a face in units of the face's half-width, as [x, y] offsets.
const L = 0.5;
export const PIP_LAYOUTS = {
  1: [[0, 0]],
  2: [[-L, L], [L, -L]],
  3: [[-L, L], [0, 0], [L, -L]],
  4: [[-L, L], [L, L], [-L, -L], [L, -L]],
  5: [[-L, L], [L, L], [0, 0], [-L, -L], [L, -L]],
  6: [[-L, L], [L, L], [-L, 0], [L, 0], [-L, -L], [L, -L]],
};
