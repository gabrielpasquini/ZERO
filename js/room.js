// La stanza: esiste solo sul dispositivo di chi l'ha creata, che fa da arbitro.
// Riceve richieste dai giocatori, le controlla e manda a ognuno solo ciò che può vedere.
import { act, botMove, canPass, MAX_PLAYERS, newGame, playersProblem, points, shuffle, viewFor } from './engine.js';
import { DARES, EDITIONS, OPTIONS } from './editions.js';
import { randomId } from './net.js';
import { AVATARS, BACKS, BOT_SAYS, REACTIONS } from './looks.js';

const BOT_NAMES = ['Lemon', 'Yuzu', 'Citron', 'Lime', 'Grapefruit', 'Tangerine', 'Bergamot', 'Clementine', 'Kumquat'];
export const TIMES = [15, 30, 60, 0]; // secondi per ogni mossa, 0 = senza limite
export const CUPS = [1, 3, 5, 7]; // partite di fila: 1 = partita singola, altrimenti torneo a punti
const JUDGE_TIME = 120; // chi giudica deve lasciare il tempo di fare la prova
const OFFLINE_DELAY = 8000; // attesa prima che il computer giochi per chi è caduto

const SAY_EVERY = 700; // una reazione ogni tanto, non a raffica
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Aspetto dichiarato da un giocatore: solo nomi che esistono.
const cleanLook = ({ avatar, back } = {}) => ({
  avatar: typeof avatar === 'string' && Object.hasOwn(AVATARS, avatar) ? avatar : 'gatto',
  back: typeof back === 'string' && Object.hasOwn(BACKS, back) ? back : 'arancia',
});

export const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 12);

// Copia della stanza da riaprire su un altro dispositivo, con un nuovo padrone di casa.
export function inherit(save, id) {
  return { ...save, players: save.players.map((p) => (p.id === id ? { ...p, host: true, bot: false, on: true } : p.host ? { ...p, host: undefined, on: false } : p)) };
}

export class Room {
  // send(conn, msg) spedisce a un ospite; onLocal(msg) consegna al padrone di casa.
  constructor({ send, drop, onLocal, onSave, saved, hostName, look }) {
    Object.assign(this, { send, drop, onLocal, onSave });
    this.code = saved?.code ?? null;
    this.offline = saved?.offline ?? false; // stanza senza server: si entra solo con il QR a vicenda
    this.phase = saved?.phase ?? 'lobby'; // lobby | game | end
    this.opts = saved?.opts ?? { edition: 'classic', dares: 'family' };
    this.opts.time ??= 30;
    this.opts.games ??= 1;
    this.cup = saved?.cup ?? null; // torneo in corso: { of, played, points, last, over }, con i punti per id
    this.deadline = null; // { at, total }: entro quando va fatta la mossa in corso
    this.game = saved?.game ?? null;
    this.key = saved?.key ?? null; // distingue una partita dall'altra
    this.players = saved?.players ?? [];
    this.conns = new Map(); // id giocatore -> connessione
    this.said = new Map(); // id giocatore -> ora dell'ultima reazione
    if (saved) for (const p of this.players) p.on = !!(p.bot || p.host);
    else this.addPlayer(hostName, { host: true, ...cleanLook(look) });
    this.host = this.players.find((p) => p.host);
    // Chi non rientra dopo un cambio di arbitro libera il posto.
    if (saved && this.phase === 'lobby') setTimeout(() => this.players.filter((p) => !p.on).forEach((p) => this.phase === 'lobby' && this.remove(p)), 25000);
  }

  addPlayer(name, extra = {}) {
    const base = cleanName(name) || 'Player';
    let unique = base;
    for (let n = 2; this.players.some((p) => p.name === unique); n++) unique = `${base.slice(0, 10)} ${n}`;
    const p = { id: randomId(6), token: randomId(), name: unique, wins: 0, on: true, bot: false, ...cleanLook(), ...extra };
    this.players.push(p);
    return p;
  }

  playerOf(conn) {
    for (const [id, c] of this.conns) if (c === conn) return this.players.find((p) => p.id === id);
  }

  // Messaggi dagli ospiti: non fidarsi di nulla.
  onMessage(conn, msg) {
    if (msg.t === 'join') return this.join(conn, msg);
    const p = this.playerOf(conn);
    if (!p) return;
    if (msg.t === 'leave') return this.remove(p);
    if (msg.t === 'act') this.act(p, msg.a);
    if (msg.t === 'say') this.say(p, msg.k);
    if (msg.t === 'look') this.setLook(p, msg.look);
  }

  setLook(p, look) {
    Object.assign(p, cleanLook(look ?? {}));
    this.update();
  }

  // Reazione visibile a tutti. k: posizione in REACTIONS.
  say(p, k) {
    if (!REACTIONS[k] || !Number.isInteger(k) || Date.now() - (this.said.get(p.id) ?? 0) < SAY_EVERY) return;
    this.said.set(p.id, Date.now());
    for (const x of this.players) if (!x.bot) this.deliver(x, { t: 'say', id: p.id, k });
  }

  // I computer ogni tanto commentano quello che succede.
  botsReact() {
    const { events, winners } = this.game;
    const bot = (seat) => this.playerAt(seat)?.bot && this.playerAt(seat);
    const hit = events.find((e) => e.type === 'draw' && e.penalty && e.n >= 2 && bot(e.seat));
    const [who, list, chance] = winners && bot(winners[0]) ? [bot(winners[0]), BOT_SAYS.win, 0.7]
      : hit ? [bot(hit.seat), hit.n > 4 ? BOT_SAYS.ouch : BOT_SAYS.hit, 0.3] : [];
    if (who && Math.random() < chance) setTimeout(() => this.phase !== 'closed' && this.say(who, pick(list)), 1200);
  }

  join(conn, { name, token, takeover, look }) {
    if (this.playerOf(conn)) return;
    let p = typeof token === 'string' && this.players.find((x) => x.token === token && !x.bot && !x.host);
    // Un secondo tab dello stesso browser è un nuovo giocatore, non un rientro.
    if (p && p.on && !takeover) p = null;
    if (p) {
      const old = this.conns.get(p.id);
      this.conns.set(p.id, conn);
      p.on = true;
      if (old) {
        this.send(old, { t: 'replaced' });
        setTimeout(() => this.drop(old), 300);
      }
    } else {
      if (this.players.length >= MAX_PLAYERS) {
        this.send(conn, { t: 'full' });
        setTimeout(() => this.drop(conn), 300);
        return;
      }
      p = this.addPlayer(name, cleanLook(look ?? {}));
      this.conns.set(p.id, conn);
    }
    this.send(conn, { t: 'welcome', token: p.token });
    this.update();
  }

  onLeave(conn) {
    const p = this.playerOf(conn);
    if (!p) return;
    this.conns.delete(p.id);
    p.on = false;
    // Fuori partita chi cade libera il posto dopo un po'; in partita gioca il computer finché non rientra.
    if (this.phase === 'lobby') setTimeout(() => !p.on && this.phase === 'lobby' && this.remove(p), 20000);
    this.update();
  }

  seatOf(p) {
    return this.game ? this.game.players.findIndex((x) => x.id === p.id) : -1;
  }

  remove(p) {
    if (p.host || !this.players.includes(p)) return;
    const conn = this.conns.get(p.id);
    this.conns.delete(p.id);
    if (conn) {
      this.send(conn, { t: 'kicked' });
      setTimeout(() => this.drop(conn), 300);
    }
    // A partita in corso il posto passa al computer fino alla fine del giro.
    if (this.phase === 'game' && this.seatOf(p) >= 0) Object.assign(p, { bot: true, on: true, gone: true, token: null });
    else this.players = this.players.filter((x) => x !== p);
    this.update();
  }

  // Chi può prendere il posto dell'arbitro: i primi due ospiti collegati, che ne tengono una copia.
  // Chi è entrato con il QR no: senza server gli altri non lo ritroverebbero.
  get heirs() {
    if (this.offline) return []; // senza un server certo, due dispositivi potrebbero ospitare insieme
    return this.players.filter((p) => !p.bot && !p.host && this.conns.has(p.id) && !this.conns.get(p.id).local).slice(0, 2);
  }

  snapshot() {
    return { code: this.code, offline: this.offline, phase: this.phase, opts: this.opts, game: this.game, players: this.players, cup: this.cup, key: this.key };
  }

  // Il padrone di casa esce: la stanza passa al primo erede. Ritorna false se non c'è nessuno.
  handOver() {
    const [heir] = this.heirs;
    if (!heir) return false;
    const playing = this.phase === 'game' && this.seatOf(this.host) >= 0;
    if (playing) Object.assign(this.host, { bot: true, gone: true, token: null });
    else this.players = this.players.filter((p) => p !== this.host);
    const save = inherit(this.snapshot(), heir.id);
    // Il posto lasciato lo gioca il computer.
    for (const p of save.players) if (p.gone) p.on = true;
    this.deliver(heir, { t: 'handover', save });
    return true;
  }

  // Comandi del padrone di casa.
  kick(id) {
    const p = this.players.find((x) => x.id === id);
    if (p) this.remove(p);
  }

  addBot() {
    if (this.players.length >= MAX_PLAYERS) return;
    const free = BOT_NAMES.find((n) => !this.players.some((p) => p.name === n));
    this.addPlayer(free, { bot: true, avatar: free, back: pick(Object.keys(BACKS)) });
    this.update();
  }

  setOptions(change) {
    const { edition = this.opts.edition, dares = this.opts.dares } = change;
    if (!EDITIONS[edition] || !DARES[dares]) return;
    Object.assign(this.opts, { edition, dares });
    if (TIMES.includes(change.time)) this.opts.time = change.time;
    if (CUPS.includes(change.games)) this.opts.games = change.games;
    for (const o of Object.keys(OPTIONS)) if (o in change) this.opts[o] = !!change[o];
    this.update();
  }

  // Cambia i posti a sedere (e quindi le squadre).
  shuffleSeats() {
    shuffle(this.players);
    this.update();
  }

  start() {
    const won = this.game?.winners?.map((i) => this.game.players[i].id) ?? [];
    this.players = this.players.filter((p) => !p.gone && p.on);
    if (playersProblem(this.opts.edition, this.players.length)) return this.toLobby();
    const first = this.players.findIndex((p) => won.includes(p.id));
    this.game = newGame(this.players, this.opts, first >= 0 ? first : Math.floor(Math.random() * this.players.length));
    if (this.opts.games === 1) this.cup = null;
    else if (!this.cup || this.cup.over) this.cup = { of: this.opts.games, played: 0, points: {}, last: {}, over: false };
    this.key = randomId(8);
    this.phase = 'game';
    this.deadline = null;
    this.update();
  }

  toLobby() {
    this.phase = 'lobby';
    this.game = null;
    this.cup = null;
    this.players = this.players.filter((p) => !p.gone && p.on);
    this.update();
  }

  act(p, a) {
    if (this.phase !== 'game') return;
    const error = act(this.game, this.seatOf(p), a);
    if (error) return this.deliver(p, { t: 'error', text: error });
    // Chiamare ULTIMA o beccare qualcuno non regala altro tempo.
    if (a.type !== 'call' && a.type !== 'catch') this.deadline = null;
    if (this.game.winners) {
      const { cup } = this;
      const gain = points(this.game);
      if (cup) {
        cup.last = {};
        cup.over = ++cup.played >= cup.of;
      }
      for (const i of this.game.winners) {
        const p = this.playerAt(i);
        p.wins++;
        if (cup) cup.points[p.id] = (cup.points[p.id] ?? 0) + (cup.last[p.id] = gain);
      }
      this.phase = 'end';
    }
    this.botsReact();
    this.update();
  }

  deliver(p, msg) {
    if (p.host) this.onLocal(msg);
    else if (this.conns.has(p.id)) this.send(this.conns.get(p.id), msg);
  }

  // Tempo scaduto: si pesca e il turno passa. Alle domande in sospeso risponde il computer.
  timeUp(seat) {
    const g = this.game;
    const p = this.playerAt(seat);
    const waits = () => this.phase === 'game' && (g.ask ? g.ask.seats.includes(seat) && g.ask.answers[seat] === undefined : g.turn === seat);
    this.deadline = null;
    this.late = seat;
    // Pescare può lasciare una carta giocabile: in quel caso si passa, o la si gioca se è obbligatorio.
    for (let i = 0; i < 4 && waits(); i++) {
      const seq = g.seq;
      this.act(p, g.ask ? botMove(g, seat) : canPass(g) ? { type: 'pass' } : g.drawn === null ? { type: 'draw' } : botMove(g, seat));
      if (g.seq === seq || g.ask) break;
    }
    this.late = undefined;
  }

  update() {
    if (this.phase === 'closed') return; // gli ospiti si scollegano dopo la chiusura
    this.schedule();
    const room = {
      code: this.code,
      offline: this.offline,
      phase: this.phase,
      key: this.key,
      opts: this.opts,
      cup: this.cup,
      heirs: this.heirs.map((p) => p.id),
      problem: playersProblem(this.opts.edition, this.players.length),
      players: this.players.map(({ id, name, bot, wins, on, host, avatar, back }) => ({ id, name, bot, wins, on, host: !!host, avatar, back })),
    };
    const clock = this.phase === 'game' && this.deadline ? { left: Math.max(0, this.deadline.at - Date.now()), total: this.deadline.total } : null;
    for (const p of this.players) {
      if (p.bot) continue;
      this.deliver(p, { t: 'state', you: p.id, room, game: this.game && viewFor(this.game, this.seatOf(p)), clock, late: this.late });
    }
    const save = this.snapshot();
    this.heirs.forEach((p, rank) => this.deliver(p, { t: 'backup', rank, save }));
    this.onSave(save);
  }

  playerAt(seat) {
    return this.players.find((p) => p.id === this.game.players[seat].id);
  }

  // Prepara la prossima mossa automatica: del computer, di chi è caduto o di chi lascia scadere il tempo.
  schedule() {
    clearTimeout(this.turnTimer);
    if (this.phase !== 'game') return;
    const { ask, turn, events } = this.game;
    // Tempo in più per far vedere le animazioni lunghe.
    const show = events.reduce((ms, e) => ms + ({ spin: 3400, flip: 900, launch: 450, overload: 700, swap: 500, rotate: 500 }[e.type] ?? 0), 0);
    const seats = ask ? ask.seats.filter((i) => ask.answers[i] === undefined) : [turn];
    const seat = seats.find((i) => this.playerAt(i).bot) ?? seats.find((i) => !this.playerAt(i).on);
    if (seat !== undefined) {
      const p = this.playerAt(seat);
      this.deadline = p.bot ? null : { at: Date.now() + OFFLINE_DELAY + show, total: OFFLINE_DELAY };
      const delay = p.bot ? (ask?.type === 'draft' ? 250 : 1100 + Math.random() * 700) : OFFLINE_DELAY;
      this.turnTimer = setTimeout(() => this.act(p, botMove(this.game, seat)), delay + show);
    } else if (this.opts.time) {
      const total = 1000 * (ask?.type === 'judge' ? Math.max(JUDGE_TIME, this.opts.time) : this.opts.time);
      // Chi rientra mentre il suo posto era del computer riparte con il tempo intero.
      if (!this.deadline || this.deadline.total !== total) this.deadline = { at: Date.now() + total + show, total };
      // Se devono rispondere in più di uno, il tempo scade per tutti insieme.
      this.turnTimer = setTimeout(() => seats.forEach((i) => this.timeUp(i)), this.deadline.at - Date.now());
    } else this.deadline = null;

    // Ogni tanto un computer si accorge di chi ha dimenticato ULTIMA.
    const exposed = this.game.players.findIndex((x) => x.exposed);
    if (exposed < 0) {
      clearTimeout(this.catchTimer);
      this.catchTimer = null;
    } else if (!this.catchTimer) {
      const bot = this.game.players.findIndex((x, i) => i !== exposed && !x.out && this.playerAt(i).bot && !(this.game.rules.teams && (i + 2) % 4 === exposed));
      if (bot >= 0) {
        this.catchTimer = setTimeout(() => {
          this.catchTimer = null;
          if (this.phase === 'game' && this.game.players[exposed]?.exposed) this.act(this.playerAt(bot), { type: 'catch', seat: exposed });
        }, 3500 + Math.random() * 3000);
      }
    }
  }

  close() {
    clearTimeout(this.turnTimer);
    clearTimeout(this.catchTimer);
    this.phase = 'closed';
  }
}
