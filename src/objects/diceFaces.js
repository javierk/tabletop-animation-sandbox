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
