import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { inherit, Room } from '../js/room.js';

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

test('se chi ospita esce la stanza passa a un altro, che la riapre com\'era', () => {
  const sent = [];
  const make = (extra) => new Room({ send: (c, m) => sent.push([c, structuredClone(m)]), drop() {}, onSave() {}, onLocal() {}, hostName: 'Io', ...extra });
  const room = make();
  assert.equal(room.handOver(), false);
  const [c1, c2] = ['c1', 'c2'];
  room.join(c1, { name: 'Uno' });
  room.join(c2, { name: 'Due' });
  room.start();
  const backups = sent.filter(([, m]) => m.t === 'backup').slice(-2);
  assert.deepEqual(backups.map(([c, m]) => [c, m.rank]), [[c1, 0], [c2, 1]]);
  const hands = room.game.players.map((p) => p.hand.map((c) => c.id));
  assert.equal(room.handOver(), true);
  const [to, { save }] = sent.find(([, m]) => m.t === 'handover');
  room.close();
  assert.equal(to, c1);
  const next = make({ saved: save });
  assert.equal(next.host.name, 'Uno');
  assert.deepEqual(next.game.players.map((p) => p.hand.map((c) => c.id)), hands);
  assert.deepEqual(next.players.map((p) => [p.name, p.on, p.bot]), [['Io', true, true], ['Uno', true, false], ['Due', false, false]]);
  next.join(c2, { name: 'Due', token: save.players[2].token, takeover: true });
  assert.equal(next.players.length, 3);
  assert.equal(next.players[2].on, true);
  next.close();
});

test('se chi ospitava sparisce può rientrare al suo posto', () => {
  let save;
  const room = new Room({ send: (_, m) => m.t === 'backup' && (save = structuredClone(m.save)), drop() {}, onSave() {}, onLocal() {}, hostName: 'Io' });
  room.join('c1', { name: 'Uno' });
  room.start();
  room.close();
  const next = new Room({ send() {}, drop() {}, onSave() {}, onLocal() {}, saved: inherit(save, save.players[1].id) });
  assert.deepEqual(next.players.map((p) => [!!p.host, p.on]), [[false, false], [true, true]]);
  next.join('c2', { name: 'Io', token: save.players[0].token });
  assert.deepEqual([next.players.length, next.players[0].on], [2, true]);
  next.close();
});
