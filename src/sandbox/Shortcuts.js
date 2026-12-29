// Keyboard shortcuts for the sandbox. Esc (put the card back) and F (flip) already live in
// SelectionManager, so they are listed in the help but not handled here.
export const SHORTCUT_HELP = [
  ['S', 'Shuffle deck'],
  ['D', 'Draw one card'],
  ['4', 'Deal four cards'],
  ['Q', 'Discard selected card'],
  ['1', 'Roll 1 die'],
  ['2', 'Roll 2 dice'],
  ['3', 'Roll 3 dice'],
  ['5', 'Roll 5 dice'],
  ['F', 'Flip selected card'],
  ['Esc', 'Put selected card back'],
  ['R', 'Reset table'],
  ['X', 'Finish animations now'],
  ['Y', 'Replay last action'],
  ['T', 'Show / hide this panel'],
  ['H', 'Show / hide this help'],
  ['P', 'Open / close Presets & Resets'],
  ['O', 'Open / close Animation settings (easing)'],
];

// handlers: { S, D, '4', R, X, T, H, P, O } -> function. Keys are matched case-insensitively.
export class Shortcuts {
  constructor(handlers) {
    this.handlers = Object.fromEntries(Object.entries(handlers).map(([k, fn]) => [k.toLowerCase(), fn]));
    this._onKey = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return; // leave browser shortcuts alone
      const t = e.target;
      if (t?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t?.tagName)) return; // typing
      const fn = this.handlers[e.key.toLowerCase()];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', this._onKey);
  }

  dispose() {
    window.removeEventListener('keydown', this._onKey);
  }
}
