import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { Room } from '../js/room.js';

function table(time) {
  let last;
  const room = new Room({ send() {}, drop() {}, onSave() {}, onLocal: (m) => m.t === 'state' && (last = m), hostName: 'Io' });
  room.addPlayer('Tu'); // un'altra persona, collegata
  room.setOptions({ time });
  room.start();
  return { room, state: () => last };
}

test('se il tempo scade si pesca e il turno passa', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { room, state } = table(15);
  const { turn } = room.game;
  const before = room.game.players[turn].hand.length;
  assert.equal(state().clock.total, 15000);
  mock.timers.tick(14900);
  assert.equal(room.game.turn, turn);
  mock.timers.tick(200);
  assert.notEqual(room.game.turn, turn);
  assert.equal(room.game.players[turn].hand.length, before + 1);
  assert.ok(state().clock.left > 14000);
  room.close();
  mock.timers.reset();
});

test('un aggiornamento qualsiasi non regala tempo, e senza limite non scade mai', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const a = table(30);
  mock.timers.tick(10000);
  a.room.update();
  assert.equal(a.state().clock.left, 20000);
  a.room.close();
  const b = table(0);
  const { turn } = b.room.game;
  mock.timers.tick(3600000);
  assert.equal(b.room.game.turn, turn);
  assert.equal(b.state().clock, null);
  b.room.close();
  mock.timers.reset();
});

test('con il tempo che scade sempre ogni versione va avanti senza bloccarsi', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  for (const edition of ['classic', 'flip', 'mercy', 'allwild', 'attack', 'flex', 'spin', 'party', 'triple', 'dare', 'h2o', 'fools']) {
    const { room } = table(15);
    room.setOptions({ edition });
    room.start();
    const from = room.game.seq;
    for (let i = 0; i < 40 && room.phase === 'game'; i++) mock.timers.tick(20000);
    assert.ok(room.phase === 'end' || room.game.seq >= from + 30, edition);
    room.close();
  }
  mock.timers.reset();
});

test('una stanza chiusa non riporta nessuno in partita quando gli ospiti si scollegano', () => {
  const seen = [];
  const room = new Room({ send() {}, drop() {}, onSave() {}, onLocal: (m) => seen.push(m), hostName: 'Io' });
  const conn = {};
  room.join(conn, { name: 'Tu' });
  room.start();
  room.close();
  const before = seen.length;
  room.onLeave(conn);
  assert.equal(seen.length, before);
});

test('aspetto e reazioni: solo valori esistenti, e niente raffiche', () => {
  const seen = [];
  const room = new Room({ send: (_, m) => seen.push(m), drop() {}, onSave() {}, onLocal() {}, hostName: 'Io', look: { avatar: 'constructor', back: 7 } });
  assert.deepEqual([room.host.avatar, room.host.back], ['gatto', 'arancia']);
  const conn = {};
  room.join(conn, { name: 'Tu', look: { avatar: 'volpe', back: 'lime' } });
  assert.equal(room.players[1].avatar, 'volpe');
  room.onMessage(conn, { t: 'look' });
  assert.equal(room.players[1].avatar, 'gatto');
  for (const k of ['0', -1, 999, 1.5, null, 3, 4]) room.onMessage(conn, { t: 'say', k });
  assert.deepEqual(seen.filter((m) => m.t === 'say').map((m) => m.k), [3]);
  room.close();
});

test('torneo: i punti si sommano, dopo l\'ultima partita ricomincia da capo', () => {
  const { room } = table(0);
  room.setOptions({ games: 3 });
  const [a, b] = room.players;
  const finish = (winner) => {
    room.start();
    const g = room.game;
    const seat = room.seatOf(winner);
    g.turn = seat;
    g.piles[0].cards = [{ id: 900, color: 'r', value: '1' }];
    g.piles[0].color = 'r';
    g.players[seat].hand = [{ id: 901, color: 'r', value: '5' }];
    g.players[1 - seat].hand = [{ id: 902, color: 'r', value: '7' }, { id: 903, color: 'g', value: 'skip' }, { id: 904, color: 'w', value: 'wild' }];
    room.act(winner, { type: 'play', id: 901 });
  };
  finish(a);
  assert.deepEqual([room.cup.played, room.cup.over, room.cup.points[a.id]], [1, false, 77]);
  finish(b);
  finish(a);
  assert.deepEqual([room.cup.over, room.cup.points[a.id], room.cup.points[b.id], room.cup.last[a.id]], [true, 154, 77, 77]);
  room.start();
  assert.deepEqual([room.cup.played, room.cup.points], [0, {}]);
  room.toLobby();
  assert.equal(room.cup, null);
  room.close();
});
