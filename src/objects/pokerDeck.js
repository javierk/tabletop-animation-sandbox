// The 44-card deck: spades and clubs 2..A (13 each), hearts and diamonds 2..10 (9 each).
// Pure data + filename parsing (no three.js), so it can be tested in Node.
export const SUITS = ['spades', 'clubs', 'hearts', 'diamonds'];
const FACE_NUMBER = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const FACE_LETTER = { J: 11, Q: 12, K: 13, A: 14 };
const rankOf = (n) => FACE_NUMBER[n] ?? String(n);

export const POKER_SPECS = SUITS.flatMap((suit) => {
  const top = suit === 'spades' || suit === 'clubs' ? 14 : 10; // red suits have no J, Q, K, A
  const specs = [];
  for (let number = 2; number <= top; number++) {
    specs.push({ id: `${rankOf(number)}-${suit}`, label: `${rankOf(number)} of ${suit}`, suit, number, rank: rankOf(number) });
  }
  return specs;
});

// "11_spades_01.png" -> "J-spades". Accepts a number 2-14 or J/Q/K/A, a suit word (singular or plural,
// any case), and ignores the trailing part and extension. Returns null when it does not match a card of this deck.
export function cardIdFromFilename(filename) {
  const m = /^(\d{1,2}|[jqka])[_\- ]+(spade|club|heart|diamond)s?(?:[_\-. ].*)?$/i.exec(String(filename).trim());
  if (!m) return null;
  const number = /^\d+$/.test(m[1]) ? Number(m[1]) : FACE_LETTER[m[1].toUpperCase()];
  const id = `${rankOf(number)}-${m[2].toLowerCase()}s`;
  return POKER_SPECS.some((s) => s.id === id) ? id : null;
}
