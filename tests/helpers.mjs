// Shared fakes for the Node tests (no three.js, no browser).
import { CardState } from '../src/objects/cardStates.js';

export function fakeCard(id) {
  return {
    id, root: {}, state: CardState.IDLE, interactable: false, faceUp: false,
    home: { position: { set() {} }, yaw: 0 }, snapToHome() {},
  };
}
export const fakeScene = { add() {} };
export const deckConfig = {
  deck: { x: 0, z: 0, misalignment: 0.02, rotationJitter: 2, separation: 0.01 },
  card: { tableClearance: 0.01, thickness: 0.01 },
};
export const sorted = (cards) => cards.map((c) => c.id).sort();
