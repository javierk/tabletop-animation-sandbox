import test from 'node:test';
import assert from 'node:assert/strict';
import { CardState, canTransition } from '../src/objects/cardStates.js';

const S = CardState;

test('legal transitions are allowed', () => {
  const legal = [[S.IDLE, S.HOVERED], [S.HOVERED, S.IDLE], [S.IDLE, S.ANIMATING], [S.ANIMATING, S.IDLE],
    [S.ANIMATING, S.INSPECTING], [S.INSPECTING, S.ANIMATING], [S.SELECTED, S.HELD], [S.DISABLED, S.IDLE]];
  for (const [from, to] of legal) assert.ok(canTransition(from, to), `${from} -> ${to}`);
});

test('illegal transitions are refused', () => {
  const illegal = [[S.IDLE, S.INSPECTING], [S.IDLE, S.HELD], [S.HOVERED, S.INSPECTING], [S.INSPECTING, S.HOVERED],
    [S.DISABLED, S.ANIMATING], [S.HELD, S.INSPECTING], [S.DISABLED, S.HOVERED]];
  for (const [from, to] of illegal) assert.equal(canTransition(from, to), false, `${from} -> ${to}`);
});

test('staying in the same state is always fine; unknown states are refused', () => {
  for (const s of Object.values(S)) assert.ok(canTransition(s, s));
  assert.equal(canTransition('NOPE', S.IDLE), false);
  assert.equal(canTransition(S.IDLE, 'NOPE'), false);
});

test('every state can eventually return to IDLE (no dead ends)', () => {
  for (const start of Object.values(S)) {
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift();
      for (const next of Object.values(S)) if (!seen.has(next) && canTransition(cur, next)) { seen.add(next); queue.push(next); }
    }
    assert.ok(seen.has(S.IDLE), `${start} cannot reach IDLE`);
  }
});
