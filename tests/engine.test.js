import test from 'node:test';
import assert from 'node:assert/strict';
import { act, botMove, buildDeck, canPlay, newGame, options, viewFor } from '../js/engine.js';
import { CARD_NAMES, CARD_TEXT, cardText, EDITIONS } from '../js/editions.js';

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i }));
let uid = 1000;
const card = (c) => (typeof c === 'string' ? { id: uid++, color: c[0], value: c.slice(1) } : { id: uid++, ...c });

// Partita con mani scelte: setup('classic', ['r5 g3', 'b1 b2'], 'r9')
function setup(edition, hands, top, opts) {
  const s = newGame(people(hands.length), { edition, ...opts }, 0, rng(1));
  hands.forEach((h, i) => (s.players[i].hand = (Array.isArray(h) ? h : h.split(' ')).map(card)));
  s.piles[0].cards = [card(top)];
  s.piles[0].color = top[0];
  return s;
}
const r0 = rng(5);
const play = (s, seat, i = 0, extra = {}) => act(s, seat, { type: 'play', id: s.players[seat].hand[i].id, ...extra }, r0);
const sizes = (s) => s.players.map((p) => p.hand.length);
const cards = (s) => [...s.deck, ...s.aside, ...(s.mini?.cards ?? []), ...s.piles.flatMap((p) => p.cards), ...s.players.flatMap((p) => p.hand)];

test('i mazzi hanno il numero giusto di carte', () => {
  const want = { classic: 108, flip: 112, mercy: 168, allwild: 112, attack: 112, flex: 104, spin: 112, party: 168, teams: 112, triple: 112, dare: 108, h2o: 112, fools: 112 };
  for (const [id, n] of Object.entries(want)) assert.equal(buildDeck(id).length, n, id);
  assert.deepEqual(Object.keys(want).sort(), Object.keys(EDITIONS).sort());
});

test('ogni carta speciale ha nome e spiegazione', () => {
  for (const [id, e] of Object.entries(EDITIONS)) {
    for (const c of [...e.deck(), ...(e.dark?.() ?? [])].flatMap((c) => (c.alt ? [c, c.alt] : [c]))) {
      if (/^\d$/.test(c.value)) continue;
      assert.ok(CARD_TEXT[c.value], `${id} ${c.value}`);
      assert.ok(CARD_NAMES[c.value] || /^\+\d+$/.test(c.value), `${id} ${c.value}`);
    }
    for (const v of e.rules) assert.ok(CARD_TEXT[v], `${id} ${v}`);
  }
});

test('classica: colore, valore, turno, salta, giro, +2, +4', () => {
  let s = setup('classic', ['r5 g9 g3', 'r1 r2'], 'r9');
  assert.deepEqual(options(s, 0).map((c) => c.ok), [true, true, false]);
  assert.ok(play(s, 1));
  assert.equal(play(s, 0, 1), null);
  assert.equal(s.piles[0].color, 'g');
  assert.equal(s.turn, 1);
  s = setup('classic', ['rskip r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 2);
  s = setup('classic', ['rrev r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 2);
  s = setup('classic', ['rrev r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 0);
  s = setup('classic', ['r+2 r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.deepEqual(sizes(s), [2, 4, 2]);
  assert.equal(s.turn, 2);
  s = setup('classic', ['w+4 r1', 'b1 b1'], 'r9');
  assert.ok(play(s, 0, 0, { color: 'b' }));
  s = setup('classic', ['w+4 g1 g2', 'b1 b1', 'b1 b1'], 'r9');
  assert.ok(play(s, 0));
  assert.ok(play(s, 0, 0, { color: 'viola' }));
  assert.equal(play(s, 0, 0, { color: 'b' }), null);
  assert.deepEqual(sizes(s), [2, 6, 2]);
});

test('varianti: accumulo, 7 e 0, fuori turno', () => {
  let s = setup('classic', ['r+2 r1 r1', 'b+2 b1 b1', 'g1 g1'], 'r9', { stack: true });
  play(s, 0);
  assert.ok(play(s, 1, 1));
  assert.equal(play(s, 1), null);
  assert.equal(act(s, 2, { type: 'draw' }), null);
  assert.deepEqual(sizes(s), [2, 2, 6]);
  assert.equal(s.turn, 0);
  s = setup('classic', ['r7 r1 r1', 'b1 b1 b1 b1', 'g1 g1'], 'r9', { sevenZero: true });
  assert.ok(play(s, 0));
  assert.equal(play(s, 0, 0, { target: 1 }), null);
  assert.deepEqual(sizes(s), [4, 2, 2]);
  s = setup('classic', ['r0 r1', 'b1 b1 b1 b1', 'g1 g1 g1'], 'r9', { sevenZero: true });
  play(s, 0);
  assert.deepEqual(sizes(s), [3, 1, 4]);
  s = setup('classic', ['r1 r2 r3', 'b1 b2', 'r9 g1 g2'], 'r9', { jumpIn: true });
  assert.ok(play(s, 1));
  assert.equal(play(s, 2), null);
  assert.equal(s.turn, 0);
});

test('dopo la pesca si gioca solo la carta pescata, o si passa', () => {
  const s = setup('classic', ['r5 g3', 'b1 b2'], 'r9');
  s.deck.push(card('r7'));
  assert.ok(act(s, 0, { type: 'pass' }));
  assert.equal(act(s, 0, { type: 'draw' }), null);
  assert.ok(play(s, 0));
  assert.equal(act(s, 0, { type: 'pass' }), null);
  assert.equal(s.turn, 1);
});

test('ULTIMA: si può essere scoperti finché non torna il proprio turno', () => {
  let s = setup('classic', ['r5 r3', 'r1 r2 r4'], 'r9');
  play(s, 0);
  assert.equal(act(s, 1, { type: 'catch', seat: 0 }), null);
  assert.equal(s.players[0].hand.length, 3);
  s = setup('classic', ['r5 r3', 'r1 r2 r4'], 'r9');
  play(s, 0);
  play(s, 1);
  assert.ok(act(s, 1, { type: 'catch', seat: 0 }));
  s = setup('classic', ['r5 r3', 'r1 r2 r4'], 'r9');
  assert.equal(act(s, 0, { type: 'call' }), null);
  play(s, 0);
  assert.ok(act(s, 1, { type: 'catch', seat: 0 }));
});

test('doppia faccia: Gira ribalta tutto e i colori scuri sono altri', () => {
  const s = newGame(people(3), { edition: 'flip' }, 0, rng(2));
  const f = s.deck.findIndex((c) => c.faces[0].value === 'flip' && c.faces[0].color === s.piles[0].color);
  const flip = f >= 0 ? s.deck.splice(f, 1)[0] : { id: 900, faces: [{ color: s.piles[0].color, value: 'flip' }, { color: 'o', value: '1' }] };
  s.players[0].hand.push(flip);
  assert.equal(act(s, 0, { type: 'play', id: flip.id }), null);
  assert.equal(s.side, 1);
  assert.ok(options(s, 1).every((c) => 'optvw'.includes(c.color)));
  assert.ok(viewFor(s, 1).players[0].backs.every((c) => 'rygbw'.includes(c.color)));
});

test('senza pietà: accumulo con valore uguale o maggiore, eliminazione a 25', () => {
  const s = setup('mercy', ['w+6 r1 r1', 'r+4 w+10 b1', Array(20).fill('g1')], 'r9');
  play(s, 0, 0, { color: 'g' });
  assert.ok(play(s, 1, 0));
  assert.equal(play(s, 1, 1, { color: 'b' }), null);
  assert.equal(s.pending, 16);
  act(s, 2, { type: 'draw' }, r0);
  assert.ok(s.players[2].out);
  assert.equal(s.turn, 0);
});

test('senza pietà: scarta tutto e roulette', () => {
  let s = setup('mercy', ['rall r1 r2 g1 g2', 'b1 b2'], 'r9');
  play(s, 0);
  assert.equal(s.players[0].hand.length, 2);
  s = setup('mercy', ['wroulette r1 r2', 'b1 b2', 'b1 b2'], 'r9');
  play(s, 0);
  assert.ok(act(s, 2, { type: 'answer', value: 'g' }));
  assert.equal(act(s, 1, { type: 'answer', value: 'g' }, r0), null);
  assert.equal(s.players[1].hand.at(-1).color, 'g');
  assert.equal(s.turn, 2);
});

test('squadre: metà mano al compagno rimasto senza, vittoria in due', () => {
  let s = setup('teams', ['r5', 'b1 b2', 'g1 g2 g3 g4 g5', 'b3 b4'], 'r9');
  play(s, 0);
  assert.deepEqual(sizes(s), [2, 2, 3, 2]);
  assert.equal(s.winners, null);
  s = setup('teams', ['r5', 'b1 b2', 'r1', 'b3 b4'], 'r9');
  play(s, 0);
  assert.ok(s.players[0].out);
  s.turn = 2;
  play(s, 2);
  assert.deepEqual(s.winners.toSorted(), [0, 2]);
});

test('squadre: il +4 di squadra fa rientrare chi era uscito', () => {
  const s = setup('teams', ['wteam+4 r1 r2', 'b1', 'g1 g2', 'b3'], 'r9');
  s.players[3].hand = [];
  s.players[3].out = true;
  assert.equal(play(s, 0, 0, { color: 'g' }), null);
  assert.ok(!s.players[3].out);
  assert.ok(s.players[3].hand.length >= 2);
});

test('flessibile: il secondo modo spegne l\'energia', () => {
  const s = setup('flex', [[{ color: 'g', value: '3', alt: { color: 'r', value: '3' } }, 'g1', 'g2'], 'b1 b2', 'b1 b2'], 'r9');
  assert.ok(play(s, 0));
  assert.equal(play(s, 0, 0, { flex: true }), null);
  assert.equal(s.piles[0].color, 'g');
  assert.equal(s.players[0].power, false);
});

test('prova: chi rifiuta pesca 2, chi accetta viene giudicato', () => {
  let s = setup('dare', ['rdare r1 r2', 'b1 b2', 'b1 b2'], 'r9');
  play(s, 0);
  act(s, 1, { type: 'answer', value: false });
  assert.deepEqual(sizes(s), [2, 4, 2]);
  s = setup('dare', ['rdare r1 r2', 'b1 b2', 'b1 b2'], 'r9');
  play(s, 0);
  act(s, 1, { type: 'answer', value: true });
  assert.ok(act(s, 1, { type: 'answer', value: true }));
  act(s, 0, { type: 'answer', value: true });
  assert.deepEqual(sizes(s), [2, 2, 2]);
  assert.equal(s.turn, 2);
});

test('festa: dito puntato, mucchio e catena', () => {
  let s = setup('party', ['rpoint r1 r2', 'b1 b2', 'b1 b2'], 'r9');
  play(s, 0);
  for (const [i, v] of [[0, 1], [1, 2], [2, 1]]) assert.equal(act(s, i, { type: 'answer', value: v }), null);
  assert.deepEqual(sizes(s), [2, 4, 3]);
  s = setup('party', ['wpileup r1 r2', 'b1 b2', 'g1 g2'], 'r9');
  s.deck.push(card('b5'));
  play(s, 0);
  assert.equal(play(s, 1), null);
  assert.ok(play(s, 2));
  act(s, 2, { type: 'draw' });
  assert.deepEqual(sizes(s), [2, 1, 4]);
  s = setup('party', ['wtogether r1 r2', 'b1 b2', 'g1 g2'], 'r9');
  assert.equal(play(s, 0, 0, { color: 'y', pair: [1, 2] }), null);
  s.deck.push(card('g1'), card('g2'));
  act(s, 1, { type: 'draw' });
  assert.deepEqual(sizes(s), [2, 3, 3]);
});

test('la vista non rivela le mani degli altri né il mazzo', () => {
  for (const edition of Object.keys(EDITIONS)) {
    const s = newGame(people(4), { edition }, 0, rng(3));
    const ids = [...JSON.stringify(viewFor(s, 0)).matchAll(/"id":(\d+)/g)].map((m) => Number(m[1]));
    for (const c of [...s.players.slice(1).flatMap((p) => p.hand), ...s.deck]) assert.ok(!ids.includes(c.id), edition);
  }
});

for (const edition of Object.keys(EDITIONS)) {
  test(`${edition}: 400 partite tra computer finiscono senza perdere carte`, () => {
    for (let g = 0; g < 400; g++) {
      const r = rng(g + 1);
      const n = EDITIONS[edition].players ?? 2 + (g % 9);
      const s = newGame(people(n), { edition, stack: g % 2, sevenZero: g % 3 === 0, jumpIn: g % 5 === 0, drawUntil: g % 4 === 0 }, g, r);
      const all = cards(s).length;
      let moves = 0;
      while (!s.winners) {
        const waiting = s.ask ? s.ask.seats.find((i) => s.ask.answers[i] === undefined) : s.turn;
        const m = botMove(s, waiting, r);
        const err = act(s, waiting, m, r);
        assert.equal(err, null, `${err} ${JSON.stringify(m)} partita ${g}`);
        const now = cards(s);
        assert.equal(now.length, all);
        assert.equal(new Set(now.map((c) => c.id)).size, all);
        for (let i = 0; i < n; i++) JSON.stringify(viewFor(s, i));
        assert.ok(++moves < 6000, `partita infinita ${g}`);
      }
      if (!s.rules.mercy) for (const w of s.winners) assert.equal(s.players[w].hand.length, 0);
    }
  });
}

test('ogni versione spiega le sue regole e tutte le sue carte', () => {
  for (const [id, e] of Object.entries(EDITIONS)) {
    assert.ok(e.text && e.how.length >= 3, id);
    for (const [title, text] of e.how) assert.ok(title && text, id);
    const values = [...e.deck(), ...(e.dark?.() ?? [])].flatMap((c) => [c.value, c.alt?.value]).filter((v) => v && !/^\d$/.test(v));
    for (const v of [...e.rules, ...values]) assert.ok(cardText(id, v), `${id}: ${v}`);
    for (const v of Object.keys(e.cards ?? {})) assert.ok(e.rules.includes(v), `${id}: ${v} non compare tra le carte speciali`);
  }
});

// Partita con i matti già scelti.
function fools(names, hands, top) {
  const s = setup('fools', hands, top);
  s.ask = null;
  names.forEach((f, i) => (s.players[i].fool = f));
  return s;
}

test('matti: si scelgono prima di iniziare, solo tra i tre offerti', () => {
  const s = newGame(people(3), { edition: 'fools' }, 1, rng(2));
  assert.ok(act(s, 1, { type: 'play', id: s.players[1].hand[0].id }));
  assert.ok(act(s, 0, { type: 'answer', value: 'constructor' }));
  assert.equal(viewFor(s, 2).ask.offers.length, 3);
  assert.equal(viewFor(s, -1).ask.offers, undefined);
  for (const i of [2, 0, 1]) assert.equal(act(s, i, { type: 'answer', value: s.ask.offers[i][1] }), null);
  assert.equal(s.ask, null);
  assert.equal(s.turn, 1);
  assert.ok(s.players.every((p) => p.fool));
});

test('matti: ogni potere fa quello che dice', () => {
  const ok = (name, hand, top) => options(fools([name, 'scudo'], [hand, 'r1 r1'], top), 0).map((c) => c.ok);
  assert.deepEqual(ok('camaleonte', 'y3 b3 g3', 'r9'), [true, false, false]);
  assert.deepEqual(ok('scala', 'g4 b6 y7 g5', 'r5'), [true, true, false, true]);

  let s = fools(['gemelli', 'scudo'], ['r5 g5 b5 y1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.deepEqual(sizes(s), [1, 2]);
  assert.equal(s.piles[0].color, 'r');
  s = fools(['gemelli', 'scudo'], ['r5 g5', 'r1 r1'], 'r9');
  play(s, 0);
  assert.deepEqual(s.winners, [0]);

  s = fools(['martello', 'scudo', 'ladro'], ['r+2 r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0); // 3 carte, metà per lo scudo
  assert.deepEqual(sizes(s), [2, 4, 2]);

  s = fools(['ladro', 'fantasma', 'scudo'], ['rskip r1 r1', 'r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.deepEqual([sizes(s), s.turn], [[1, 2, 2], 1]);

  s = fools(['trottola', 'scudo', 'scudo'], ['rrev r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.turn, 0);

  s = fools(['vulcano', 'scudo', 'scudo'], ['r7 r1 r1', 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.deepEqual([sizes(s), s.turn], [[2, 3, 3], 1]);

  s = fools(['fantasma', 'scudo'], ['r7 r1', 'r1 r1'], 'r9');
  play(s, 0);
  assert.equal(s.players[0].exposed, false);

  s = fools(['quadrifoglio', 'scudo'], ['b1', 'r1 r1'], 'r9');
  act(s, 0, { type: 'draw' }, r0);
  assert.notEqual(s.drawn, null);

  let back = 0;
  for (let i = 0; i < 300; i++) {
    s = fools(['scudo', 'specchio'], ['r+2 r1 r1', 'r1 r1'], 'r9');
    play(s, 0);
    if (sizes(s)[0] === 4) {
      back++;
      assert.equal(s.turn, 1);
    }
  }
  assert.ok(back > 60 && back < 140, String(back));
});

test('matti: il jolly permette di cambiare', () => {
  const s = fools(['scudo', 'ladro', 'ladro'], [[{ color: 'w', value: 'wild' }, 'r1', 'r1'], 'r1 r1', 'r1 r1'], 'r9');
  play(s, 0, 0, { color: 'g' });
  assert.equal(s.ask.offers[0][0], 'scudo');
  act(s, 0, { type: 'answer', value: s.ask.offers[0][2] });
  assert.deepEqual([s.players[0].fool === 'scudo', s.turn, s.piles[0].color], [false, 1, 'g']);
});
