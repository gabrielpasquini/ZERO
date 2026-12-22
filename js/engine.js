// Regole del gioco. Nessun accesso a rete o DOM: gira solo sul dispositivo che ospita la stanza.

export const COLORS = ['r', 'y', 'g', 'b'];
export const HAND_SIZE = 7;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

export function buildDeck() {
  const deck = [];
  const add = (color, value) => deck.push({ id: deck.length, color, value });
  for (const c of COLORS) {
    add(c, '0');
    for (let copy = 0; copy < 2; copy++) {
      for (let n = 1; n <= 9; n++) add(c, String(n));
      add(c, 'skip');
      add(c, 'rev');
      add(c, '+2');
    }
  }
  for (let i = 0; i < 4; i++) {
    add('w', 'wild');
    add('w', '+4');
  }
  return deck;
}

export function shuffle(cards, rng = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

// players: [{ id, name }]. opts.stack: i +2 e i +4 si possono accumulare.
export function newGame(players, opts = {}, startSeat = 0, rng = Math.random) {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) throw new Error('Numero di giocatori non valido');
  const s = {
    players: players.map((p) => ({ id: p.id, hand: [], called: false, exposed: false })),
    deck: shuffle(buildDeck(), rng),
    discard: [],
    color: null,
    turn: startSeat % players.length,
    dir: 1,
    pending: 0, // carte da pescare accumulate (solo con opts.stack)
    drawn: null, // id della carta appena pescata, ancora giocabile
    winner: null,
    opts: { stack: !!opts.stack },
    seq: 0,
    events: [],
  };
  for (let i = 0; i < HAND_SIZE; i++) for (const p of s.players) p.hand.push(s.deck.pop());
  // La prima carta scoperta è sempre un numero.
  const first = s.deck.findLastIndex((c) => /^\d$/.test(c.value));
  s.discard.push(...s.deck.splice(first, 1));
  s.color = s.discard[0].color;
  return s;
}

export const top = (s) => s.discard[s.discard.length - 1];
const step = (s, n = 1) => (s.turn + s.dir * n + s.players.length * n) % s.players.length;

export function canPlay(s, seat, card) {
  if (s.winner !== null || s.turn !== seat) return false;
  if (s.drawn !== null && card.id !== s.drawn) return false;
  if (s.pending) return card.value === '+4' || (card.value === '+2' && top(s).value === '+2');
  if (card.value === 'wild') return true;
  // Il +4 vale solo se non hai carte del colore in gioco.
  if (card.value === '+4') return !s.players[seat].hand.some((c) => c.color === s.color);
  return card.color === s.color || card.value === top(s).value;
}

export const playable = (s, seat) => s.players[seat].hand.filter((c) => canPlay(s, seat, c));

function give(s, seat, n, rng) {
  let got = 0;
  for (; got < n; got++) {
    if (!s.deck.length) {
      const last = s.discard.pop();
      s.deck = shuffle(s.discard, rng);
      s.discard = [last];
      if (!s.deck.length) break; // tutte le carte sono in mano ai giocatori
    }
    s.players[seat].hand.push(s.deck.pop());
  }
  const p = s.players[seat];
  if (p.hand.length > 1) p.called = p.exposed = false;
  return got;
}

function setTurn(s, seat) {
  s.turn = seat;
  s.drawn = null;
  // Chi torna di turno senza essere stato scoperto è salvo.
  s.players[seat].exposed = false;
}

// Applica una mossa. Ritorna null se è valida, altrimenti il motivo del rifiuto.
export function act(s, seat, a, rng = Math.random) {
  if (s.winner !== null) return 'La partita è finita';
  const me = s.players[seat];
  if (!me || !a) return 'Mossa non valida';
  const events = [];
  const done = () => {
    s.seq++;
    s.events = events;
    return null;
  };

  if (a.type === 'call') {
    const early = me.hand.length === 2 && s.turn === seat;
    if (me.called || !(me.hand.length === 1 || early)) return 'Non è il momento di chiamare ULTIMA';
    me.called = true;
    me.exposed = false;
    events.push({ type: 'call', seat });
    return done();
  }

  if (a.type === 'catch') {
    const target = s.players[a.seat];
    if (!target || a.seat === seat || !target.exposed) return 'Troppo tardi';
    const n = give(s, a.seat, 2, rng);
    events.push({ type: 'catch', seat: a.seat, by: seat, n });
    return done();
  }

  if (s.turn !== seat) return 'Non è il tuo turno';

  if (a.type === 'draw') {
    if (s.drawn !== null) return 'Hai già pescato';
    const penalty = s.pending;
    const n = give(s, seat, penalty || 1, rng);
    s.pending = 0;
    events.push({ type: 'draw', seat, n, penalty: penalty > 0 });
    const card = me.hand[me.hand.length - 1];
    if (!penalty && n) {
      s.drawn = card.id;
      if (!canPlay(s, seat, card)) setTurn(s, step(s));
    } else setTurn(s, step(s));
    return done();
  }

  if (a.type === 'pass') {
    if (s.drawn === null) return 'Prima devi pescare';
    events.push({ type: 'pass', seat });
    setTurn(s, step(s));
    return done();
  }

  if (a.type === 'play') {
    const card = me.hand.find((c) => c.id === a.id);
    if (!card || !canPlay(s, seat, card)) return 'Questa carta non si può giocare';
    const wild = card.color === 'w';
    if (wild && !COLORS.includes(a.color)) return 'Scegli un colore';

    me.hand.splice(me.hand.indexOf(card), 1);
    s.discard.push(card);
    s.color = wild ? a.color : card.color;
    events.push({ type: 'play', seat, card, color: s.color });

    if (!me.hand.length) {
      s.winner = seat;
      events.push({ type: 'win', seat });
      return done();
    }
    if (me.hand.length === 1) me.exposed = !me.called;
    else me.called = false;

    let skip = 1;
    if (card.value === 'rev') {
      s.dir = -s.dir;
      events.push({ type: 'rev' });
      if (s.players.length === 2) skip = 2;
    } else if (card.value === 'skip') {
      events.push({ type: 'skip', seat: step(s) });
      skip = 2;
    } else if (card.value === '+2' || card.value === '+4') {
      const n = Number(card.value);
      if (s.opts.stack) s.pending += n;
      else {
        const victim = step(s);
        const got = give(s, victim, n, rng);
        events.push({ type: 'draw', seat: victim, n: got, penalty: true });
        skip = 2;
      }
    }
    const wasExposed = me.exposed;
    setTurn(s, step(s, skip));
    // In due, un "salta" ridà subito il turno: resta comunque scopribile.
    if (s.turn === seat) me.exposed = wasExposed;
    return done();
  }

  return 'Mossa non valida';
}

// Ciò che un giocatore può vedere: le mani altrui diventano solo un numero.
// seat -1 = spettatore.
export function viewFor(s, seat) {
  return {
    seat,
    hand: (s.players[seat]?.hand ?? []).map((c) => ({ ...c, ok: canPlay(s, seat, c) })),
    players: s.players.map((p) => ({ id: p.id, count: p.hand.length, called: p.called, exposed: p.exposed })),
    top: top(s),
    color: s.color,
    turn: s.turn,
    dir: s.dir,
    pending: s.pending,
    drawn: s.turn === seat ? s.drawn : null,
    deck: s.deck.length,
    winner: s.winner,
    seq: s.seq,
    events: s.events,
  };
}

// Mossa del computer: preferisce il colore che ha di più e tiene i jolly per ultimi.
export function botMove(s, seat) {
  const me = s.players[seat];
  const options = playable(s, seat);
  if (me.hand.length === 2 && options.length && !me.called) return { type: 'call' };
  if (!options.length) return { type: s.drawn !== null ? 'pass' : 'draw' };
  const count = (c) => me.hand.filter((x) => x.color === c).length;
  const next = s.players[step(s)].hand.length;
  const score = (c) => {
    if (c.value === '+4') return next <= 2 ? 50 : -20;
    if (c.color === 'w') return -10;
    return count(c.color) + (/^\d$/.test(c.value) ? 0 : next <= 2 ? 20 : 1);
  };
  const card = options.reduce((a, b) => (score(b) > score(a) ? b : a));
  const best = COLORS.reduce((a, b) => (count(b) > count(a) ? b : a));
  return { type: 'play', id: card.id, color: card.color === 'w' ? best : undefined };
}
