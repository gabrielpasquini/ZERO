// Regole di tutte le versioni. Nessun accesso a rete o DOM: gira solo sul dispositivo che ospita la stanza.
import { DARES, DARK, EDITIONS, FOOLS, LIGHT, WHEEL } from './editions.js';

export const HAND_SIZE = 7;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;

const isNumber = (v) => /^\d$/.test(v);
const DRAWS = { '+1': 1, '+2': 2, 'w+2': 2, '+4': 4, 'r+4': 4, '+5': 5, '+6': 6, '+10': 10, hit1: 1, hit2: 2 };
// Jolly che si giocano solo senza carte del colore in gioco.
const STRICT = { classic: ['+4'], h2o: ['+4'], flip: ['w+2', 'until'], flex: ['+4'], spin: ['+4'], party: ['+4'] };

export function shuffle(cards, rng = Math.random) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function buildDeck(edition, rng = Math.random) {
  const e = EDITIONS[edition];
  const front = e.deck();
  const back = e.dark && shuffle(e.dark(), rng);
  return front.map((c, id) => (back ? { id, faces: [c, back[id]] } : { id, ...c }));
}

export function playersProblem(edition, n) {
  const need = EDITIONS[edition].players;
  if (need && n !== need) return `Questa versione si gioca esattamente in ${need}.`;
  if (n < MIN_PLAYERS) return 'Servono almeno 2 giocatori.';
  if (n > MAX_PLAYERS) return `Al massimo ${MAX_PLAYERS} giocatori.`;
  return null;
}

// ---------- Stato ----------

// players: [{ id }]. opts: { edition, stack, sevenZero, jumpIn, drawUntil, dares }
export function newGame(players, opts = {}, startSeat = 0, rng = Math.random) {
  const edition = opts.edition ?? 'classic';
  const e = EDITIONS[edition];
  const problem = playersProblem(edition, players.length);
  if (problem) throw new Error(problem);
  const rules = { ...e.fixed };
  for (const o of e.options) if (opts[o]) rules[o] = opts[o];
  const s = {
    edition,
    rules,
    side: 0,
    players: players.map((p) => ({ id: p.id, hand: [], called: false, exposed: false, out: false, power: true })),
    deck: shuffle(buildDeck(edition, rng), rng),
    piles: [],
    aside: [], // mani degli eliminati, tornano in gioco al prossimo rimescolamento
    turn: startSeat % players.length,
    dir: 1,
    pending: 0, // carte (o colpi) accumulati da subire
    pendingMin: 0,
    drawn: null, // id della carta appena pescata, unica giocabile
    second: false, // ruota: seconda carta dello stesso turno
    double: false,
    heat: 0, // lanciacarte: quante volte ha fatto cilecca
    lit: null, // tre mazzi: pile accese
    mini: null, // mucchio della versione Festa
    link: null,
    ask: null, // scelta in sospeso: { type, seats, answers, ... }
    winners: null,
    seq: 0,
    events: [],
  };
  for (let i = 0; i < HAND_SIZE; i++) for (const p of s.players) p.hand.push(s.deck.pop());
  // Le prime carte scoperte sono sempre numeri (o jolly semplici, se tutto è jolly).
  for (let i = 0; i < (rules.triple ? 3 : 1); i++) {
    const at = s.deck.findLastIndex((c) => (rules.allWild ? face(s, c).value === 'wild' : isNumber(face(s, c).value) && !c.mark));
    const [card] = s.deck.splice(at, 1);
    s.piles.push({ cards: [card], color: face(s, card).color, load: 0, limit: newLimit(rng) });
  }
  if (rules.triple) light(s, rng);
  if (rules.fools) {
    // Prima di cominciare ognuno sceglie il suo matto tra tre.
    const seats = s.players.map((_, i) => i);
    s.ask = { type: 'draft', seats, answers: {}, offers: Object.fromEntries(seats.map((i) => [i, someFools(3, rng)])) };
  }
  return s;
}

const someFools = (n, rng, except) => shuffle(Object.keys(FOOLS).filter((f) => f !== except), rng).slice(0, n);
// Il giocatore ha questo matto?
const isFool = (s, seat, name) => s.players[seat].fool === name;
// Per il Camaleonte questi due colori sono uno solo.
const PAIRS = { r: 'y', y: 'r' };

const newLimit = (rng) => 4 + Math.floor(rng() * 6);

function light(s, rng) {
  const on = [0, 1, 2].filter(() => rng() < 0.6);
  s.lit = on.length ? on : [Math.floor(rng() * 3)];
}

export const face = (s, c) => (c.faces ? { id: c.id, ...c.faces[s.side] } : c);
export const colorsOf = (s) => (s.side ? DARK : LIGHT);
const topFace = (s, pile = 0) => face(s, s.piles[pile].cards.at(-1));
const handOf = (s, seat) => s.players[seat].hand.map((c) => face(s, c));
const active = (s) => s.players.flatMap((p, i) => (p.out ? [] : [i]));
const others = (s, seat) => active(s).filter((i) => i !== seat);

// Il giocatore attivo successivo a `seat` nel verso di gioco.
function after(s, seat) {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const next = (((seat + s.dir * i) % n) + n) % n;
    if (!s.players[next].out) return next;
  }
  return seat;
}
const partner = (s, seat) => (seat + 2) % 4;

// ---------- Cosa si può giocare ----------

function matches(s, seat, f, pile) {
  const { color } = s.piles[pile];
  if (s.rules.allWild || f.color === 'w' || color === 'w') return true;
  const top = topFace(s, pile);
  if (isFool(s, seat, 'camaleonte') && PAIRS[f.color] === color) return true;
  if (isFool(s, seat, 'scala') && isNumber(f.value) && isNumber(top.value) && Math.abs(f.value - top.value) === 1) return true;
  return f.color === color || f.value === top.value;
}

// Carta usata nel modo normale o, nella versione Flessibile, nel secondo modo.
const used = (f, flex) => (flex ? f.alt : f);

export function canPlay(s, seat, card, { flex = false, pile = 0 } = {}) {
  if (s.winners || s.ask || s.players[seat]?.out) return false;
  const f = face(s, card);
  if (flex && (!f.alt || !s.players[seat].power)) return false;
  const u = used(f, flex);

  if (s.turn !== seat) {
    // Fuori turno: solo una carta identica a quella sul tavolo.
    const t = topFace(s);
    return !!s.rules.jumpIn && !s.pending && !s.mini && s.drawn === null && !flex && f.color !== 'w' &&
      f.color === t.color && f.value === t.value && s.piles[0].color === f.color && (s.rules.jumpIn !== 'numbers' || isNumber(f.value));
  }
  if (s.drawn !== null && card.id !== s.drawn) return false;
  if (s.lit && !s.lit.includes(pile)) return false;
  if (s.mini) return f.color === 'w' || f.color === s.mini.color;
  if (s.pending) {
    if (s.rules.launcher) return u.value === 'hit1' || u.value === 'hit2';
    return (DRAWS[u.value] ?? 0) >= s.pendingMin;
  }
  if (u.color === 'w' && !flex && STRICT[s.edition]?.includes(u.value)) {
    const { color } = s.piles[pile];
    if (handOf(s, seat).some((c) => c.color === color)) return false;
  }
  return matches(s, seat, u, pile);
}

// Scelte che la carta richiede prima di essere giocata: 'color', 'target', 'pair'.
function needsOf(s, seat, u) {
  if (s.mini) return [];
  const needs = [];
  if (u.color === 'w' && !s.rules.allWild && !s.rules.triple && !['roulette', 'pileup'].includes(u.value)) needs.push('color');
  const many = active(s).length > 2;
  const last = s.players[seat].hand.length === 1;
  const swaps = (u.value === '7' && s.rules.sevenZero) || u.value === 'swap';
  if (many && ((swaps && !last) || ['t+2', 't+4', 'attack'].includes(u.value))) needs.push('target');
  if (many && u.value === 'together') needs.push('pair');
  return needs;
}

export function options(s, seat) {
  return s.players[seat].hand.map((card) => {
    const f = face(s, card);
    const piles = s.piles.map((_, i) => i).filter((pile) => canPlay(s, seat, card, { pile }));
    const flex = !!f.alt && canPlay(s, seat, card, { flex: true });
    return {
      ...f,
      ok: piles.length > 0 || flex,
      plain: piles.length > 0,
      piles: s.lit ? piles : undefined,
      flex,
      needs: needsOf(s, seat, f),
      flexNeeds: flex ? needsOf(s, seat, f.alt) : undefined,
    };
  });
}

// ---------- Azioni ----------

// Applica una mossa. Ritorna null se è valida, altrimenti il motivo del rifiuto.
export function act(s, seat, a, rng = Math.random) {
  if (s.winners) return 'La partita è finita';
  if (!s.players[seat] || !a || typeof a !== 'object') return 'Mossa non valida';
  const turn = new Turn(s, rng);
  const error = turn.run(seat, a);
  if (error) return error;
  turn.settle();
  s.seq++;
  s.events = turn.events;
  return null;
}

class Turn {
  constructor(s, rng) {
    this.s = s;
    this.rng = rng;
    this.events = [];
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  run(seat, a) {
    const { s } = this;
    if (a.type === 'call') return this.call(seat);
    if (a.type === 'catch') return this.catch(seat, a.seat);
    if (s.ask) return a.type === 'answer' ? this.answer(seat, a) : 'Prima bisogna completare la scelta in corso';
    if (a.type === 'play') return this.play(seat, a);
    if (s.turn !== seat) return 'Non è il tuo turno';
    if (a.type === 'draw') return this.drawAction(seat);
    if (a.type === 'pass') return this.pass(seat);
    return 'Mossa non valida';
  }

  call(seat) {
    const { s } = this;
    // A squadre anche il compagno può chiamare.
    const who = s.rules.teams && !this.canCall(seat) ? partner(s, seat) : seat;
    if (!this.canCall(who)) return 'Non è il momento di chiamare ULTIMA';
    Object.assign(s.players[who], { called: true, exposed: false });
    this.emit('call', { seat: who });
    return null;
  }

  canCall(seat) {
    return canCall(this.s, seat);
  }

  catch(seat, targetSeat) {
    const target = this.s.players[targetSeat];
    if (!target || targetSeat === seat || !target.exposed || this.s.players[seat].out) return 'Troppo tardi';
    this.emit('catch', { seat: targetSeat, by: seat });
    this.penalty(targetSeat, 2);
    return null;
  }

  // ---------- Pescare ----------

  next(reveal) {
    const { s } = this;
    if (!s.deck.length) {
      const old = [...s.aside];
      s.aside = [];
      for (const p of s.piles) old.push(...p.cards.splice(0, p.cards.length - 1));
      s.deck = shuffle(old, this.rng);
      if (s.deck.length) this.emit('shuffle');
    }
    return s.deck.length ? s.deck.pop() : null;
  }

  // Dà n carte a un giocatore; se è incatenato pesca anche l'altro.
  give(seat, n, { chain = true, ...data } = {}) {
    const { s } = this;
    const p = s.players[seat];
    let got = 0;
    for (; got < n; got++) {
      const c = this.next();
      if (!c) break; // tutte le carte sono in mano ai giocatori
      p.hand.push(c);
    }
    this.emit('draw', { seat, n: got, ...data });
    this.received(seat);
    if (chain && s.link?.includes(seat)) {
      const other = s.link.find((x) => x !== seat);
      if (!s.players[other].out) this.give(other, n, { chain: false, linked: true });
    }
    return got;
  }

  // Pesca finché una carta non soddisfa la condizione.
  giveUntil(seat, test, data) {
    const { s } = this;
    let n = 0;
    for (;;) {
      const c = this.next();
      if (!c) break;
      s.players[seat].hand.push(c);
      n++;
      if (test(face(s, c), c)) break;
      if (s.rules.mercy && s.players[seat].hand.length >= s.rules.mercy) break;
    }
    this.emit('draw', { seat, n, ...data });
    this.received(seat);
    return n;
  }

  // Preme il lanciacarte n volte.
  launch(seat, presses) {
    const { s } = this;
    for (let i = 0; i < presses; i++) {
      const fires = this.rng() < 0.2 + 0.2 * s.heat;
      const n = fires ? 1 + Math.floor(this.rng() * 6) : 0;
      s.heat = fires ? 0 : s.heat + 1;
      this.emit('launch', { seat, n });
      if (n) this.give(seat, n, { launched: true });
    }
  }

  penalty(seat, n) {
    if (this.s.rules.launcher) this.launch(seat, n);
    else this.give(seat, n, { penalty: true });
  }

  // Conseguenze di aver ricevuto carte.
  received(seat) {
    const { s } = this;
    const p = s.players[seat];
    if (p.hand.length > 1) p.called = p.exposed = false;
    if (s.rules.mercy && p.hand.length >= s.rules.mercy) {
      s.aside.push(...p.hand);
      p.hand = [];
      p.out = true;
      this.emit('out', { seat });
    }
    if (s.rules.teams && p.hand.length) {
      p.out = false;
      this.share(seat);
    }
  }

  // A squadre: chi ha carte ne passa metà al compagno rimasto senza.
  share(seat) {
    const { s } = this;
    const p = s.players[seat];
    const mate = s.players[partner(s, seat)];
    const n = Math.floor(p.hand.length / 2);
    if (mate.hand.length || !n) return;
    shuffle(p.hand, this.rng);
    mate.hand = p.hand.splice(0, n);
    for (const x of [p, mate]) Object.assign(x, { called: false, exposed: false });
    mate.out = false;
    this.emit('share', { seat, to: partner(s, seat), n });
  }

  drawAction(seat) {
    const { s } = this;
    if (s.drawn !== null || s.second) return 'Hai già pescato';
    const p = s.players[seat];

    if (s.mini) {
      p.hand.push(...s.mini.cards);
      this.emit('takepile', { seat, n: s.mini.cards.length });
      s.mini = null;
      this.received(seat);
      this.goto(after(s, seat));
      return null;
    }
    if (s.pending) {
      const n = s.pending;
      s.pending = s.pendingMin = 0;
      this.penalty(seat, n);
      this.goto(after(s, seat));
      return null;
    }
    if (s.rules.launcher) {
      this.launch(seat, 1);
      this.goto(after(s, seat));
      return null;
    }
    const before = p.hand.length;
    const playable = (c) => s.piles.some((_, pile) => canPlay(s, seat, c, { pile })) || canPlay(s, seat, c, { flex: true });
    if (isFool(s, seat, 'quadrifoglio')) {
      const lucky = s.deck.findLastIndex(playable);
      if (lucky >= 0) s.deck.push(...s.deck.splice(lucky, 1));
    }
    if (s.rules.drawUntil) this.giveUntil(seat, (_, c) => playable(c));
    else this.give(seat, 1);
    const card = p.hand.length > before && !p.out ? p.hand.at(-1) : null;
    if (card && playable(card)) s.drawn = card.id;
    else {
      if (s.lit) this.press(seat, s.lit[Math.floor(this.rng() * s.lit.length)]);
      if (!s.ask) this.goto(after(s, seat));
    }
    return null;
  }

  pass(seat) {
    const { s } = this;
    if (!canPass(s)) return s.drawn === null ? 'Prima devi pescare' : 'Devi giocare la carta pescata';
    this.emit('pass', { seat });
    if (s.lit) this.press(seat, s.lit[Math.floor(this.rng() * s.lit.length)]);
    if (!s.ask) this.goto(after(s, seat));
    return null;
  }

  // ---------- Giocare ----------

  play(seat, a) {
    const { s } = this;
    const p = s.players[seat];
    const card = p.hand.find((c) => c.id === a.id);
    const pile = s.lit ? a.pile : 0;
    const flex = !!a.flex;
    if (!card || !s.piles[pile]) return 'Mossa non valida';
    if (!canPlay(s, seat, card, { flex, pile })) return s.turn === seat ? 'Questa carta non si può giocare' : 'Non è il tuo turno';
    const f = face(s, card);
    const u = used(f, flex);

    const needs = needsOf(s, seat, u);
    if (needs.includes('color') && !colorsOf(s).includes(a.color)) return 'Scegli un colore';
    const foes = others(s, seat);
    if (needs.includes('target') && !foes.includes(a.target)) return 'Scegli un giocatore';
    const target = needs.includes('target') ? a.target : foes[0];
    let pair = active(s).slice(0, 2);
    if (needs.includes('pair')) {
      if (!Array.isArray(a.pair) || a.pair.length !== 2 || a.pair[0] === a.pair[1] || !a.pair.every((x) => active(s).includes(x))) return 'Scegli due giocatori';
      pair = [...a.pair];
    }

    if (s.turn !== seat) {
      this.emit('jump', { seat });
      this.setTurn(seat);
    }
    p.hand.splice(p.hand.indexOf(card), 1);
    s.drawn = null;

    if (s.mini) {
      s.mini.cards.push(card);
      this.emit('play', { seat, card: f, mini: true });
      if (this.emptied(seat)) return null;
      this.expose(seat);
      this.goto(after(s, seat));
      return null;
    }

    const pl = s.piles[pile];
    pl.cards.push(card);
    pl.color = needs.includes('color') ? a.color : u.color === 'w' && !s.rules.triple && !s.rules.allWild ? pl.color : f.color;
    this.emit('play', { seat, card: f, flex, pile, color: pl.color, target: needs.includes('target') ? target : undefined });

    if (flex) p.power = false;
    if (f.mark === 'power') p.power = true;

    if (u.value === 'all') {
      const same = p.hand.filter((c) => face(s, c).color === f.color);
      if (same.length) {
        p.hand = p.hand.filter((c) => !same.includes(c));
        pl.cards.splice(-1, 0, ...same);
        this.emit('dump', { seat, n: same.length });
      }
    }

    // Matti che fanno scartare altre carte insieme a quella giocata.
    const extra = isFool(s, seat, 'gemelli') && isNumber(u.value) ? p.hand.filter((c) => face(s, c).value === u.value)
      : isFool(s, seat, 'giocoliere') && u.color === 'w' && p.hand.length > 1 ? [p.hand[Math.floor(this.rng() * p.hand.length)]] : [];
    if (extra.length) {
      p.hand = p.hand.filter((c) => !extra.includes(c));
      pl.cards.splice(-1, 0, ...extra);
      this.fool(seat);
      this.emit('dump', { seat, n: extra.length });
    }

    if (s.lit) return this.playTriple(seat, u, pile);
    if (this.emptied(seat)) return null;
    this.expose(seat);
    this.effect(seat, u, { color: a.color, target, pair, card: f });
    if (s.rules.flex && active(s).every((i) => !s.players[i].power)) {
      for (const i of active(s)) s.players[i].power = true;
      this.emit('recharge');
    }
    return null;
  }

  // Si vede quando un matto fa effetto.
  fool(seat) {
    this.emit('fool', { seat, fool: this.s.players[seat].fool });
  }

  // Effetto della carta e passaggio del turno.
  effect(seat, u, { color, target, pair, card }) {
    const { s } = this;
    const next = after(s, seat);
    const everyone = (n) => {
      for (const i of others(s, seat)) if (!s.players[i].out) this.give(i, n, { penalty: true });
      this.goto(after(s, seat), seat);
    };

    if (DRAWS[u.value]) {
      let victim = next;
      if (u.value === 'r+4') {
        s.dir = -s.dir;
        this.emit('rev');
        // In due il cambio di verso fa ricadere la pescata su chi l'ha giocata.
        victim = active(s).length === 2 ? seat : after(s, seat);
      }
      if (s.rules.stack) {
        s.pending += DRAWS[u.value];
        s.pendingMin = DRAWS[u.value];
        return this.goto(victim, seat);
      }
      let n = DRAWS[u.value];
      if (s.rules.fools) {
        if (isFool(s, seat, 'martello')) {
          n++;
          this.fool(seat);
        }
        if (isFool(s, victim, 'specchio') && this.rng() < 1 / 3) {
          this.fool(victim);
          this.penalty(seat, n);
          return this.goto(victim, seat);
        }
        if (isFool(s, victim, 'scudo')) {
          n = Math.ceil(n / 2);
          this.fool(victim);
        }
      }
      this.penalty(victim, n);
      return this.goto(after(s, victim), seat);
    }

    switch (u.value) {
      case 'rev':
        s.dir = -s.dir;
        this.emit('rev');
        if (isFool(s, seat, 'trottola') && active(s).length > 2) {
          this.fool(seat);
          return this.goto(seat, seat);
        }
        return this.goto(active(s).length === 2 ? seat : after(s, seat), seat);
      case 'revskip': {
        s.dir = -s.dir;
        this.emit('rev');
        const skipped = after(s, seat);
        this.emit('skip', { seat: skipped });
        return this.goto(after(s, skipped), seat);
      }
      case 'skip':
        if (isFool(s, seat, 'ladro') && s.players[seat].hand.length > 1) {
          const { hand } = s.players[seat];
          s.players[next].hand.push(...hand.splice(Math.floor(this.rng() * hand.length), 1));
          this.fool(seat);
          this.emit('gave', { seat, to: next });
          this.received(next);
          this.expose(seat);
        }
        if (isFool(s, next, 'fantasma')) {
          this.fool(next);
          return this.goto(next, seat);
        }
        this.emit('skip', { seat: next });
        return this.goto(after(s, next), seat);
      case 'skip2': {
        const second = after(s, next);
        this.emit('skip', { seat: next });
        this.emit('skip', { seat: second });
        return this.goto(after(s, second), seat);
      }
      case 'skipall':
        this.emit('skipall', { seat });
        return this.goto(seat, seat);
      case 'flip':
        return this.flip(seat);
      case 'until':
        this.giveUntil(next, (f) => f.color === color, { penalty: true });
        return this.goto(after(s, next), seat);
      case 'roulette':
        return this.question('roulette', [next], { by: seat });
      case 't+2':
      case 't+4':
        this.give(target, Number(u.value.slice(1)), { penalty: true });
        return this.goto(after(s, seat), seat);
      case 'attack':
        this.launch(target, 2);
        return this.goto(after(s, target), seat);
      case 'swap':
        this.swap(seat, target);
        return this.goto(after(s, seat), seat);
      case 'all1':
      case 'rain1':
        return everyone(1);
      case 'all2':
      case 'rain2':
        return everyone(2);
      case 'allflip':
        for (const i of active(s)) s.players[i].power = !s.players[i].power;
        this.emit('allflip');
        return this.goto(next, seat);
      case 'point':
        s.link = null;
        if (active(s).length === 2) {
          for (const i of active(s)) this.give(i, 1, { penalty: true });
          return this.goto(next, seat);
        }
        return this.question('point', active(s), { by: seat });
      case 'pileup': {
        const cards = [];
        let c;
        do {
          c = this.next();
          if (c) cards.push(c);
        } while (c && face(s, c).color === 'w');
        if (c) s.mini = { cards, color: face(s, c).color };
        else s.deck.push(...cards);
        this.emit('pileup', { seat, card: c && face(s, c) });
        return this.goto(next, seat);
      }
      case 'together':
        s.link = pair;
        this.emit('link', { pair });
        return this.goto(next, seat);
      case 'team': {
        const mate = partner(s, seat);
        if (s.players[mate].out) return this.goto(next, seat);
        const can = s.players[mate].hand.some((c) => matches(s, mate, face(s, c), 0));
        this.emit('team', { seat, to: mate, can });
        if (can) return this.goto(mate, seat);
        this.give(seat, 2, { penalty: true });
        return this.goto(after(s, mate), seat);
      }
      case 'team+4':
        this.give(next, 2, { penalty: true });
        this.give(partner(s, next), 2, { penalty: true });
        return this.goto(after(s, next), seat);
      case 'dare':
      case 'wdare': {
        const { list } = DARES[s.rules.dares] ?? DARES.family;
        return this.question('dare', [next], { by: seat, dare: Math.floor(this.rng() * list.length) });
      }
      case 'spin':
        return this.spin(seat);
      case 'wild':
        if (s.rules.fools) return this.question('fool', [seat], { by: seat, offers: { [seat]: [s.players[seat].fool, ...someFools(2, this.rng, s.players[seat].fool)] } });
        break;
      case '7':
        if (isFool(s, seat, 'vulcano')) {
          this.fool(seat);
          return everyone(1);
        }
        if (s.rules.sevenZero) this.swap(seat, target);
        break;
      case '0':
        if (isFool(s, seat, 'vulcano')) {
          this.fool(seat);
          return everyone(1);
        }
        if (s.rules.sevenZero) this.rotate();
        break;
    }
    if (card.mark === 'spin') return this.spin(seat);
    if (card.mark === 'pass') {
      const mate = partner(s, seat);
      if (s.players[mate].hand.length && s.players[seat].hand.length) return this.question('passcard', [seat, mate], { by: seat });
    }
    if (s.double && !s.second && isNumber(u.value) && s.players[seat].hand.some((c) => canPlay(s, seat, c))) {
      s.second = true;
      return;
    }
    this.goto(next, seat);
  }

  swap(a, b) {
    const { s } = this;
    const [x, y] = [s.players[a], s.players[b]];
    [x.hand, y.hand] = [y.hand, x.hand];
    for (const p of [x, y]) Object.assign(p, { called: p.hand.length === 1, exposed: false });
    this.emit('swap', { a, b });
  }

  rotate() {
    const { s } = this;
    const seats = active(s);
    const hands = seats.map((i) => s.players[i].hand);
    const n = seats.length;
    seats.forEach((_, k) => {
      const p = s.players[seats[(k + s.dir + n) % n]];
      Object.assign(p, { hand: hands[k], called: hands[k].length === 1, exposed: false });
    });
    this.emit('rotate');
  }

  flip(seat) {
    const { s } = this;
    s.side = 1 - s.side;
    s.deck.reverse();
    const [pile] = s.piles;
    pile.cards.reverse();
    this.emit('flip', { side: s.side });
    const top = topFace(s);
    if (top.color === 'w') return this.question('flipcolor', [seat], { by: seat });
    pile.color = top.color;
    this.goto(after(s, seat), seat);
  }

  spin(seat) {
    const { s } = this;
    s.double = false;
    const slot = Math.floor(this.rng() * WHEEL.length);
    const result = WHEEL[slot];
    this.emit('spin', { seat, slot });
    if (LIGHT.includes(result)) this.giveUntil(seat, (f) => f.color === result, { penalty: true });
    else if (result === 'double') s.double = true;
    else if (result === 'swap' && active(s).length === 2) this.swap(seat, others(s, seat)[0]);
    else return this.question('spin-' + result, [seat], { by: seat });
    this.goto(after(s, seat), seat);
  }

  // ---------- Tre mazzi ----------

  playTriple(seat, u, pile) {
    const { s } = this;
    const pl = s.piles[pile];
    if (u.value === 'clear') {
      Object.assign(pl, { load: 0, limit: newLimit(this.rng) });
      this.emit('cool', { pile });
    } else if (u.value === 'two') {
      const color = pl.color;
      if (s.players[seat].hand.some((c) => face(s, c).color === color)) return this.question('second', [seat], { by: seat, pile, color }), null;
      this.press(seat, pile);
    } else this.press(seat, pile, u.value === 'give');
    if (!s.ask) this.afterTriple(seat, u);
    return null;
  }

  // Conta una carta (o un tocco) su una pila; oltre il limite esplode.
  press(seat, pile, gift = false) {
    const { s } = this;
    const pl = s.piles[pile];
    if (++pl.load <= pl.limit) return;
    const n = 1 + Math.floor(this.rng() * 4);
    Object.assign(pl, { load: 0, limit: newLimit(this.rng) });
    this.emit('overload', { seat, pile, n });
    if (!gift) this.give(seat, n, { penalty: true });
    else if (active(s).length === 2) this.give(others(s, seat)[0], n, { penalty: true });
    else this.question('gift', [seat], { by: seat, n });
  }

  afterTriple(seat, u) {
    const { s } = this;
    if (this.emptied(seat)) return;
    this.expose(seat);
    if (u.value === 'rev' || u.value === 'skip') this.effect(seat, u, {});
    else this.goto(after(s, seat), seat);
  }

  // ---------- Scelte in sospeso ----------

  question(type, seats, data) {
    this.s.ask = { type, seats, answers: {}, ...data };
  }

  answer(seat, a) {
    const { s } = this;
    const q = s.ask;
    if (!q.seats.includes(seat) || q.answers[seat] !== undefined) return 'Non devi scegliere tu';
    const v = a.value;
    const kind = askKind(q.type);
    if (kind === 'color' && !colorsOf(s).includes(v)) return 'Scegli un colore';
    if (kind === 'target' && !others(s, seat).includes(v)) return 'Scegli un giocatore';
    if (kind === 'card' && !s.players[seat].hand.some((c) => c.id === v)) return 'Scegli una carta';
    if (kind === 'fool' && !q.offers[seat].includes(v)) return 'Scegli un matto';
    if (kind === 'yesno' && typeof v !== 'boolean') return 'Scegli una risposta';
    if (kind === 'second' && v !== null && !s.players[seat].hand.some((c) => c.id === v && face(s, c).color === q.color)) return 'Scegli una carta dello stesso colore';

    q.answers[seat] = v;
    if (Object.keys(q.answers).length < q.seats.length) return null;
    s.ask = null;
    this.resolve(q, v);
    return null;
  }

  resolve(q, v) {
    const { s } = this;
    const [seat] = q.seats;
    const { by } = q;
    switch (q.type) {
      case 'draft':
        for (const i of q.seats) s.players[i].fool = q.answers[i];
        this.emit('fools');
        return;
      case 'fool':
        if (v !== s.players[seat].fool) {
          s.players[seat].fool = v;
          this.fool(seat);
          this.expose(seat); // il Fantasma non deve chiamare ULTIMA, gli altri sì
        }
        return this.goto(after(s, seat), by);
      case 'roulette':
        s.piles[0].color = v;
        this.emit('chose', { seat, color: v });
        this.giveUntil(seat, (f) => f.color === v, { penalty: true });
        return this.goto(after(s, seat), by);
      case 'flipcolor':
        s.piles[0].color = v;
        this.emit('chose', { seat, color: v });
        return this.goto(after(s, seat), by);
      case 'spin-choose':
        this.emit('chose', { seat, color: v });
        this.giveUntil(seat, (f) => f.color === v, { penalty: true });
        return this.goto(after(s, seat), by);
      case 'spin-discard': {
        const p = s.players[seat];
        const same = p.hand.filter((c) => face(s, c).color === v);
        p.hand = p.hand.filter((c) => !same.includes(c));
        s.piles[0].cards.unshift(...same);
        this.emit('chose', { seat, color: v });
        this.emit('dump', { seat, n: same.length });
        if (this.emptied(seat)) return;
        this.expose(seat);
        return this.goto(after(s, seat), by);
      }
      case 'spin-swap':
        this.swap(seat, v);
        return this.goto(after(s, seat), by);
      case 'point': {
        const count = {};
        for (const t of Object.values(q.answers)) count[t] = (count[t] ?? 0) + 1;
        this.emit('pointed', { answers: q.answers });
        for (const i of q.seats) if (count[i]) this.give(i, Math.min(5, count[i]), { penalty: true });
        return this.goto(after(s, by), by);
      }
      case 'passcard': {
        const [a, b] = q.seats;
        const take = (i) => {
          const { hand } = s.players[i];
          return hand.splice(hand.findIndex((c) => c.id === q.answers[i]), 1)[0];
        };
        const [x, y] = [take(a), take(b)];
        s.players[a].hand.push(y);
        s.players[b].hand.push(x);
        this.emit('passcard', { a, b });
        return this.goto(after(s, by), by);
      }
      case 'dare':
        if (v) {
          this.emit('dared', { seat });
          return this.question('judge', [by], { by, victim: seat, dare: q.dare });
        }
        this.give(seat, 2, { penalty: true });
        return this.goto(after(s, seat), by);
      case 'judge':
        this.emit('judged', { seat: q.victim, ok: v });
        if (!v) this.give(q.victim, 2, { penalty: true });
        return this.goto(after(s, q.victim), by);
      case 'gift':
        this.give(v, q.n, { penalty: true });
        return this.afterTriple(seat, {});
      case 'second': {
        const pl = s.piles[q.pile];
        let u = {};
        if (v !== null) {
          const { hand } = s.players[seat];
          const [card] = hand.splice(hand.findIndex((c) => c.id === v), 1);
          u = face(s, card);
          pl.cards.push(card);
          this.emit('play', { seat, card: u, pile: q.pile, color: pl.color });
        }
        this.press(seat, q.pile);
        return this.afterTriple(seat, u);
      }
    }
  }

  // ---------- Fine turno ----------

  // Il giocatore è rimasto senza carte? Ritorna true se il turno è già stato sistemato.
  emptied(seat) {
    const { s } = this;
    const p = s.players[seat];
    if (p.hand.length) return false;
    if (!s.rules.teams) {
      this.win([seat]);
      return true;
    }
    const mate = partner(s, seat);
    p.called = p.exposed = false;
    p.out = true;
    if (!s.players[mate].hand.length) {
      this.win([seat, mate]);
      return true;
    }
    this.emit('teamout', { seat });
    this.share(mate);
    this.goto(after(s, seat), seat);
    return true;
  }

  expose(seat) {
    const p = this.s.players[seat];
    if (p.hand.length === 1) p.exposed = !p.called && p.fool !== 'fantasma';
    else p.called = false;
  }

  win(seats) {
    this.s.winners = seats;
    this.s.ask = null;
    this.emit('win', { seats });
  }

  setTurn(seat, by) {
    const { s } = this;
    s.turn = seat;
    s.drawn = null;
    s.second = false;
    // Chi torna di turno senza essere stato scoperto è salvo; non chi rigioca subito.
    if (seat !== by) s.players[seat].exposed = false;
  }

  goto(seat, by) {
    if (this.s.winners) return;
    this.setTurn(seat, by);
    if (this.s.lit) light(this.s, this.rng);
  }

  // Controlli finali comuni a tutte le mosse.
  settle() {
    const { s } = this;
    if (s.winners) return;
    const left = active(s);
    if (s.rules.mercy && left.length === 1) return this.win(left);
    if (s.players[s.turn].out && !s.ask) this.goto(after(s, s.turn));
    if (s.link?.some((i) => s.players[i].out)) s.link = null;
  }
}

// Punti di chi vince: le carte rimaste in mano agli altri. Numeri al loro valore, azioni 20, jolly 50, eliminati 50.
export function points(s) {
  const worth = (f) => (f.color === 'w' ? 50 : isNumber(f.value) ? Number(f.value) : 20);
  return s.players.reduce((sum, p, i) => sum + (s.winners?.includes(i) ? 0 : p.hand.reduce((n, c) => n + worth(face(s, c)), p.out && s.rules.mercy ? 50 : 0)), 0);
}

// ---------- Informazioni per l'interfaccia ----------

export function canCall(s, seat) {
  const p = s.players[seat];
  if (!p || p.called || p.out || p.fool === 'fantasma') return false;
  return p.hand.length === 1 || (p.hand.length === 2 && s.turn === seat && !s.ask && p.hand.some((c) => s.piles.some((_, pile) => canPlay(s, seat, c, { pile })) || canPlay(s, seat, c, { flex: true })));
}

export function canPass(s) {
  if (s.ask || s.winners) return false;
  return s.second || (s.drawn !== null && !s.rules.drawUntil);
}

// Tipo di risposta richiesta da ogni domanda.
export const askKind = (type) =>
  ({ roulette: 'color', flipcolor: 'color', 'spin-choose': 'color', 'spin-discard': 'color', 'spin-swap': 'target', point: 'target', gift: 'target', passcard: 'card', second: 'second', dare: 'yesno', judge: 'yesno', draft: 'fool', fool: 'fool' })[type];

// Ciò che un giocatore può vedere: le mani altrui diventano solo un numero. seat -1 = spettatore.
export function viewFor(s, seat) {
  const mine = s.turn === seat && !s.winners && !s.ask;
  const q = s.ask;
  return {
    edition: s.edition,
    rules: s.rules,
    side: s.side,
    seat,
    hand: s.players[seat] ? options(s, seat) : [],
    players: s.players.map((p, i) => ({
      id: p.id,
      count: p.hand.length,
      called: p.called,
      exposed: p.exposed,
      out: p.out,
      power: s.rules.flex ? p.power : undefined,
      linked: !!s.link?.includes(i),
      fool: p.fool,
      // Carte a due facce: gli altri vedono il retro, come al tavolo. Ordine mescolato per id del retro.
      backs: i !== seat && p.hand[0]?.faces
        ? p.hand.map((c) => c.faces[1 - s.side]).sort((a, b) => (a.color + a.value).localeCompare(b.color + b.value))
        : undefined,
    })),
    piles: s.piles.map((p) => ({ top: face(s, p.cards.at(-1)), color: p.color, load: s.lit ? p.load / p.limit : undefined })),
    lit: s.lit,
    deckBack: s.deck.at(-1)?.faces?.[1 - s.side],
    mini: s.mini && { top: face(s, s.mini.cards.at(-1)), color: s.mini.color, n: s.mini.cards.length },
    turn: s.turn,
    dir: s.dir,
    pending: s.pending,
    drawn: s.turn === seat ? s.drawn : null,
    double: s.double,
    canDraw: mine && s.drawn === null && !s.second,
    canPass: mine && canPass(s),
    canCall: canCall(s, seat) || (!!s.rules.teams && seat >= 0 && s.players[partner(s, seat)].hand.length === 1 && canCall(s, partner(s, seat))),
    ask: q && {
      type: q.type, kind: askKind(q.type), by: q.by, victim: q.victim, dare: q.dare, n: q.n, color: q.color, offers: q.offers?.[seat],
      waiting: q.seats.filter((i) => q.answers[i] === undefined),
    },
    deck: s.deck.length,
    winners: s.winners,
    seq: s.seq,
    events: s.events,
  };
}

// ---------- Computer ----------

export function botMove(s, seat, rng = Math.random) {
  const hand = handOf(s, seat);
  const count = (c) => hand.filter((x) => x.color === c).length;
  const best = colorsOf(s).reduce((a, b) => (count(b) > count(a) ? b : a));
  const mate = s.rules.teams ? partner(s, seat) : -1;
  const foes = others(s, seat).filter((i) => i !== mate);
  const size = (i) => s.players[i].hand.length;
  const weakest = foes.reduce((a, b) => (size(b) < size(a) ? b : a), foes[0]);

  const q = s.ask;
  if (q) {
    const value = {
      color: () => (q.type === 'spin-discard' || !q.type.startsWith('spin') ? best : best),
      target: () => (q.type === 'point' ? foes[Math.floor(rng() * foes.length)] : weakest),
      card: () => hand.reduce((a, b) => (count(b.color) < count(a.color) ? b : a)).id,
      second: () => hand.find((c) => c.color === q.color)?.id ?? null,
      fool: () => q.offers[seat][q.type === 'fool' && rng() < 0.6 ? 0 : Math.floor(rng() * q.offers[seat].length)],
      yesno: () => q.type === 'judge', // il computer non fa le prove, ma è un giudice buono
    }[askKind(q.type)]();
    return { type: 'answer', value };
  }
  if (canCall(s, seat)) return { type: 'call' };

  const next = after(s, seat);
  const danger = next !== mate && size(next) <= 2;
  const moves = options(s, seat).flatMap((c) => {
    const list = c.plain ? (c.piles ?? [undefined]).map((pile) => ({ c, u: c, pile, needs: c.needs })) : [];
    if (c.flex) list.push({ c, u: c.alt, flex: true, needs: c.flexNeeds });
    return list;
  });
  if (!moves.length) return { type: canPass(s) ? 'pass' : 'draw' };

  const score = ({ c, u, pile, flex }) => {
    let n = c.color === 'w' ? -4 : count(c.color);
    if (flex) n -= 1;
    if (!isNumber(u.value) && u.value !== 'wild') n += danger ? 15 : 1;
    if (u.value === 'swap' || (u.value === '7' && s.rules.sevenZero)) n += hand.length - 1 > size(weakest) ? 12 : -12;
    if (u.value === 'all') n += count(c.color) * 2;
    if (pile !== undefined) n -= (s.piles[pile].load / s.piles[pile].limit) * 6;
    return n;
  };
  const m = moves.reduce((a, b) => (score(b) > score(a) ? b : a));
  return {
    type: 'play', id: m.c.id, pile: m.pile, flex: m.flex,
    color: m.needs.includes('color') ? best : undefined,
    target: m.needs.includes('target') ? weakest : undefined,
    pair: m.needs.includes('pair') ? foes.slice(0, 2) : undefined,
  };
}
