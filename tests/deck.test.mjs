import test from 'node:test';
import assert from 'node:assert/strict';
import { Deck } from '../src/objects/Deck.js';
import { mulberry32 } from '../src/utils/math.js';
import { fakeCard, fakeScene, deckConfig, sorted } from './helpers.mjs';

const makeDeck = (n = 10) => {
  const cards = Array.from({ length: n }, (_, i) => fakeCard(`c${i}`));
  return { cards, deck: new Deck(fakeScene, cards, deckConfig) };
};

test('draw takes the top card; empty deck returns null and changes nothing', () => {
  const { cards, deck } = makeDeck(2);
  assert.equal(deck.draw(), cards[1]);
  assert.equal(deck.draw(), cards[0]);
  assert.equal(deck.draw(), null);
  assert.equal(deck.size, 0);
});

test('remove: existing card leaves, missing card returns false', () => {
  const { cards, deck } = makeDeck(4);
  assert.equal(deck.remove(cards[1]), true);
  assert.equal(deck.remove(cards[1]), false);
  assert.deepEqual(deck.cards.map((c) => c.id), ['c0', 'c2', 'c3']);
});

test('add: top by default, at an index, and refuses bad input', () => {
  const { cards, deck } = makeDeck(4);
  deck.remove(cards[1]); deck.remove(cards[2]);
  assert.equal(deck.add(cards[1]), true);
  assert.equal(deck.top, cards[1]);
  assert.equal(deck.add(cards[2], 0), true);
  assert.equal(deck.cards[0], cards[2]);
  assert.equal(deck.add(cards[2]), false, 'already in the deck');
  assert.equal(deck.add(fakeCard('stranger')), false, 'card of another deck');
  deck.remove(cards[3]);
  assert.equal(deck.add(cards[3], 99), false, 'index out of range');
  assert.equal(deck.add(cards[3], -1), false);
  assert.equal(deck.add(cards[3], 1.5), false);
  assert.ok(deck.isValid());
});

test('shuffle keeps the same cards, is deterministic per seed, and actually reorders', () => {
  const a = makeDeck(44), b = makeDeck(44);
  const before = a.deck.cards.map((c) => c.id);
  a.deck.shuffle(mulberry32(5));
  b.deck.shuffle(mulberry32(5));
  assert.deepEqual(a.deck.cards.map((c) => c.id), b.deck.cards.map((c) => c.id));
  assert.notDeepEqual(a.deck.cards.map((c) => c.id), before);
  assert.deepEqual(sorted(a.deck.cards), sorted(a.cards));
  assert.ok(a.deck.isValid());
});

test('shuffle stays valid over many seeds and sizes (1, 2, 44 cards)', () => {
  for (const n of [1, 2, 44]) {
    for (let seed = 1; seed <= 200; seed++) {
      const { cards, deck } = makeDeck(n);
      deck.shuffle(mulberry32(seed));
      assert.equal(deck.size, n);
      assert.deepEqual(sorted(deck.cards), sorted(cards));
      assert.ok(deck.isValid());
    }
  }
});

test('isValid detects a duplicate and a foreign card', () => {
  const { cards, deck } = makeDeck(3);
  deck.cards.push(cards[0]);
  assert.equal(deck.isValid(), false);
  deck.cards.pop();
  deck.cards.push(fakeCard('x'));
  assert.equal(deck.isValid(), false);
});

test('layout: only the top card is interactable; heights rise with index', () => {
  const { deck } = makeDeck(3);
  const ys = [];
  deck.cards.forEach((c) => { c.home.position.set = (x, y) => ys.push(y); });
  deck.layout();
  assert.deepEqual(deck.cards.map((c) => c.interactable), [false, false, true]);
  assert.ok(ys[0] < ys[1] && ys[1] < ys[2]);
});

test('resetAll restores the original order and turns cards face down', () => {
  const { cards, deck } = makeDeck(5);
  deck.shuffle(mulberry32(3));
  deck.draw();
  cards[0].faceUp = true;
  deck.resetAll();
  assert.deepEqual(deck.cards, cards);
  assert.ok(cards.every((c) => c.faceUp === false));
});
