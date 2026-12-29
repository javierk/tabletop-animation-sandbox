// Shortcuts is DOM-free apart from window.addEventListener, so a tiny fake window is enough.
import test from 'node:test';
import assert from 'node:assert/strict';

let listener;
globalThis.window = {
  addEventListener: (_type, fn) => { listener = fn; },
  removeEventListener: () => { listener = null; },
};
const { Shortcuts, SHORTCUT_HELP } = await import('../src/sandbox/Shortcuts.js');

const press = (key, extra = {}) => {
  let prevented = false;
  listener({ key, target: { tagName: 'BODY' }, preventDefault: () => { prevented = true; }, ...extra });
  return prevented;
};

test('Q, 1, 2, 3 and 5 call their handlers', () => {
  const calls = [];
  new Shortcuts({
    Q: () => calls.push('discard'),
    1: () => calls.push(1), 2: () => calls.push(2), 3: () => calls.push(3), 5: () => calls.push(5),
  });
  for (const k of ['q', 'Q', '1', '2', '3', '5']) assert.ok(press(k));
  assert.deepEqual(calls, ['discard', 'discard', 1, 2, 3, 5]);
});

test('keys are ignored while typing, with modifiers, and on auto-repeat', () => {
  let n = 0;
  new Shortcuts({ Q: () => n++ });
  press('q', { target: { tagName: 'INPUT' } });
  press('q', { ctrlKey: true });
  press('q', { repeat: true });
  assert.equal(n, 0);
});

test('help lists the new keys', () => {
  const keys = SHORTCUT_HELP.map(([k]) => k);
  for (const k of ['Q', '1', '2', '3', '5']) assert.ok(keys.includes(k), k);
});
