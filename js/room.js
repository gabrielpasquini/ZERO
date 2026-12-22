// La stanza: esiste solo sul dispositivo di chi l'ha creata, che fa da arbitro.
// Riceve richieste dai giocatori, le controlla e manda a ognuno solo ciò che può vedere.
import { act, botMove, MAX_PLAYERS, MIN_PLAYERS, newGame, viewFor } from './engine.js';
import { randomId } from './net.js';

const BOT_NAMES = ['Limone', 'Arancia', 'Cedro', 'Lime', 'Pompelmo', 'Mandarino', 'Bergamotto'];
const OFFLINE_DELAY = 8000; // attesa prima che il computer giochi per chi è caduto

export const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 12);

export class Room {
  // send(conn, msg) spedisce a un ospite; onLocal(msg) consegna al padrone di casa.
  constructor({ send, drop, onLocal, onSave, saved, hostName }) {
    Object.assign(this, { send, drop, onLocal, onSave });
    this.code = saved?.code ?? null;
    this.phase = saved?.phase ?? 'lobby'; // lobby | game | end
    this.opts = saved?.opts ?? { stack: false };
    this.game = saved?.game ?? null;
    this.players = saved?.players ?? [];
    this.conns = new Map(); // id giocatore -> connessione
    if (saved) for (const p of this.players) p.on = p.bot || p.host;
    else this.addPlayer(hostName, { host: true });
    this.host = this.players.find((p) => p.host);
  }

  addPlayer(name, extra = {}) {
    const base = cleanName(name) || 'Giocatore';
    let unique = base;
    for (let n = 2; this.players.some((p) => p.name === unique); n++) unique = `${base.slice(0, 10)} ${n}`;
    const p = { id: randomId(6), token: randomId(), name: unique, wins: 0, on: true, bot: false, ...extra };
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
  }

  join(conn, { name, token, takeover }) {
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
      p = this.addPlayer(name);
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

  // Comandi del padrone di casa.
  kick(id) {
    const p = this.players.find((x) => x.id === id);
    if (p) this.remove(p);
  }

  addBot() {
    if (this.players.length >= MAX_PLAYERS) return;
    const free = BOT_NAMES.find((n) => !this.players.some((p) => p.name === n));
    this.addPlayer(free, { bot: true });
    this.update();
  }

  setStack(stack) {
    this.opts.stack = stack;
    this.update();
  }

  start() {
    const winner = this.game?.winner != null ? this.game.players[this.game.winner].id : null;
    this.players = this.players.filter((p) => !p.gone && p.on);
    if (this.players.length < MIN_PLAYERS) return this.toLobby();
    const first = winner ? this.players.findIndex((p) => p.id === winner) : -1;
    this.game = newGame(this.players, this.opts, first >= 0 ? first : Math.floor(Math.random() * this.players.length));
    this.phase = 'game';
    this.update();
  }

  toLobby() {
    this.phase = 'lobby';
    this.game = null;
    this.players = this.players.filter((p) => !p.gone && p.on);
    this.update();
  }

  act(p, a) {
    if (this.phase !== 'game') return;
    const error = act(this.game, this.seatOf(p), a);
    if (error) return this.deliver(p, { t: 'error', text: error });
    if (this.game.winner !== null) {
      this.players.find((x) => x.id === this.game.players[this.game.winner].id).wins++;
      this.phase = 'end';
    }
    this.update();
  }

  deliver(p, msg) {
    if (p.host) this.onLocal(msg);
    else if (this.conns.has(p.id)) this.send(this.conns.get(p.id), msg);
  }

  update() {
    const room = {
      code: this.code,
      phase: this.phase,
      opts: this.opts,
      players: this.players.map(({ id, name, bot, wins, on, host }) => ({ id, name, bot, wins, on, host: !!host })),
    };
    for (const p of this.players) {
      if (p.bot) continue;
      this.deliver(p, { t: 'state', you: p.id, room, game: this.game && viewFor(this.game, this.seatOf(p)) });
    }
    this.onSave({ code: this.code, phase: this.phase, opts: this.opts, game: this.game, players: this.players });
    this.scheduleBots();
  }

  scheduleBots() {
    clearTimeout(this.turnTimer);
    if (this.phase !== 'game') return;
    const player = (seat) => this.players.find((p) => p.id === this.game.players[seat].id);
    const seat = this.game.turn;
    const p = player(seat);
    if (p.bot || !p.on) {
      const delay = p.bot ? 1200 + Math.random() * 800 : OFFLINE_DELAY;
      this.turnTimer = setTimeout(() => this.act(p, botMove(this.game, seat)), delay);
    }

    // Ogni tanto un computer si accorge di chi ha dimenticato ULTIMA.
    const exposed = this.game.players.findIndex((x) => x.exposed);
    if (exposed < 0) {
      clearTimeout(this.catchTimer);
      this.catchTimer = null;
    } else if (!this.catchTimer) {
      const bot = this.players.find((x) => x.bot && this.seatOf(x) >= 0 && this.seatOf(x) !== exposed);
      if (bot) {
        this.catchTimer = setTimeout(() => {
          this.catchTimer = null;
          if (this.game?.players[exposed]?.exposed) this.act(bot, { type: 'catch', seat: exposed });
        }, 3000 + Math.random() * 3000);
      }
    }
  }

  close() {
    clearTimeout(this.turnTimer);
    clearTimeout(this.catchTimer);
    this.phase = 'closed';
  }
}
