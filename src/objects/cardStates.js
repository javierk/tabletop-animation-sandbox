// Pure data, no three.js: easy to unit test.
//   SELECTED and HELD are reserved for later milestones (API selection, dragging).
export const CardState = Object.freeze({
  IDLE: 'IDLE',
  HOVERED: 'HOVERED',
  SELECTED: 'SELECTED',
  HELD: 'HELD',
  INSPECTING: 'INSPECTING',
  ANIMATING: 'ANIMATING',
  DISABLED: 'DISABLED',
});

const S = CardState;
const TRANSITIONS = {
  [S.IDLE]: [S.HOVERED, S.SELECTED, S.ANIMATING, S.DISABLED],
  [S.HOVERED]: [S.IDLE, S.SELECTED, S.ANIMATING, S.DISABLED],
  [S.SELECTED]: [S.IDLE, S.HELD, S.INSPECTING, S.ANIMATING, S.DISABLED],
  [S.HELD]: [S.IDLE, S.ANIMATING],
  [S.INSPECTING]: [S.ANIMATING, S.IDLE],
  [S.ANIMATING]: [S.ANIMATING, S.IDLE, S.HOVERED, S.SELECTED, S.INSPECTING, S.DISABLED],
  [S.DISABLED]: [S.IDLE],
};

export function canTransition(from, to) {
  return from === to || (TRANSITIONS[from]?.includes(to) ?? false);
}
