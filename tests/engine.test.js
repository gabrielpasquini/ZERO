import test from 'node:test';
import assert from 'node:assert/strict';
import { act, botMove, buildDeck, canPlay, newGame, viewFor } from '../js/engine.js';

function rng(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i }));
let uid = 1000;
const card = (s) => ({ id: uid++, color: s[0], value: s.slice(1) });

// Partita con mani scelte: setup(['r5 g3', 'b1 b2'], 'r9')
function setup(hands, topCard, opts) {
  const s = newGame(people(hands.length), opts, 0, rng(1));
  hands.forEach((h, i) => (s.players[i].hand = h.split(' ').map(card)));
  s.discard = [card(topCard)];
  s.color = topCard[0];
  return s;
}
const play = (s, seat, i = 0, color) => act(s, seat, { type: 'play', id: s.players[seat].hand[i].id, color });
const total = (s) => s.deck.length + s.discard.length + s.players.reduce((n, p) => n + p.hand.length, 0);

test('il mazzo ha 108 carte con id unici', () => {
  const d = buildDeck();
  assert.equal(d.length, 108);
  assert.equal(new Set(d.map((c) => c.id)).size, 108);
  assert.equal(d.filter((c) => c.color === 'w').length, 8);
});

test('si gioca per colore o per valore, solo nel proprio turno', () => {
  const s = setup(['r5 g9 g3', 'r1 r2'], 'r9');
  const [a, b, c] = s.players[0].hand;
  assert.ok(canPlay(s, 0, a));
  assert.ok(canPlay(s, 0, b));
  assert.ok(!canPlay(s, 0, c));
  assert.ok(play(s, 1));
  assert.equal(play(s, 0, 1), null);
  assert.equal(s.color, 'g');
  assert.equal(s.turn, 1);
});

test('salta, cambio giro e +2', () => {
  let s = setup(['rskip r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 2);
  s = setup(['rrev r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 2);
  assert.equal(s.dir, -1);
  s = setup(['r+2 r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.players[1].hand.length, 4);
  assert.equal(s.turn, 2);
});

test('in due il cambio giro vale come salta', () => {
  const s = setup(['rrev r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 0);
});

test('+4 solo senza carte del colore in gioco, e serve un colore', () => {
  let s = setup(['w+4 r1', 'b1 b1', 'b1 b1'], 'r9');
  assert.ok(play(s, 0, 0, 'b'));
  s = setup(['w+4 g1 g2', 'b1 b1', 'b1 b1'], 'r9');
  assert.ok(play(s, 0));
  assert.ok(play(s, 0, 0, 'viola'));
  assert.equal(play(s, 0, 0, 'b'), null);
  assert.equal(s.players[1].hand.length, 6);
  assert.equal(s.color, 'b');
  assert.equal(s.turn, 2);
});

test('accumulo: il +2 passa la penalità al successivo', () => {
  const s = setup(['r+2 r1 r1', 'b+2 b1 b1', 'g1 g1'], 'r9', { stack: true });
  play(s, 0);
  assert.equal(s.pending, 2);
  assert.ok(play(s, 1, 1));
  assert.equal(play(s, 1, 0), null);
  assert.equal(s.pending, 4);
  assert.equal(act(s, 2, { type: 'draw' }), null);
  assert.equal(s.players[2].hand.length, 6);
  assert.equal(s.pending, 0);
  assert.equal(s.turn, 0);
});

test('dopo la pesca si può giocare solo la carta pescata, oppure passare', () => {
  const s = setup(['r5 g3', 'b1 b2'], 'r9');
  s.deck.push(card('r7'));
  assert.ok(act(s, 0, { type: 'pass' }));
  assert.equal(act(s, 0, { type: 'draw' }), null);
  assert.equal(s.turn, 0);
  assert.ok(play(s, 0, 0));
  assert.ok(act(s, 0, { type: 'draw' }));
  assert.equal(act(s, 0, { type: 'pass' }), null);
  assert.equal(s.turn, 1);
});

test('chi dimentica ULTIMA può essere scoperto finché non torna il suo turno', () => {
  let s = setup(['r5 r3', 'r1 r2 r4'], 'r9');
  play(s, 0);
  assert.equal(act(s, 1, { type: 'catch', seat: 0 }), null);
  assert.equal(s.players[0].hand.length, 3);
  assert.ok(act(s, 1, { type: 'catch', seat: 0 }));

  s = setup(['r5 r3', 'r1 r2 r4'], 'r9');
  play(s, 0);
  play(s, 1);
  assert.ok(act(s, 1, { type: 'catch', seat: 0 }));

  s = setup(['r5 r3', 'r1 r2 r4'], 'r9');
  assert.equal(act(s, 0, { type: 'call' }), null);
  play(s, 0);
  assert.ok(act(s, 1, { type: 'catch', seat: 0 }));
});

test('la vista non rivela le mani degli altri né il mazzo', () => {
  const s = newGame(people(3), {}, 0, rng(3));
  const v = JSON.stringify(viewFor(s, 0));
  const ids = [...v.matchAll(/"id":(\d+)/g)].map((m) => Number(m[1]));
  for (const c of [...s.players[1].hand, ...s.players[2].hand, ...s.deck]) assert.ok(!ids.includes(c.id));
});

test('2000 partite tra computer finiscono senza perdere carte', () => {
  for (let g = 0; g < 2000; g++) {
    const r = rng(g + 1);
    const s = newGame(people(2 + (g % 7)), { stack: g % 2 === 1 }, g, r);
    let n = 0;
    while (s.winner === null) {
      assert.equal(act(s, s.turn, botMove(s, s.turn), r), null);
      assert.equal(total(s), 108);
      assert.ok(++n < 5000, 'partita infinita');
    }
    assert.equal(s.players[s.winner].hand.length, 0);
  }
});
