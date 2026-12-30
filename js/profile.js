// Il giocatore su questo dispositivo: aspetto scelto, statistiche e traguardi. Nulla esce dal browser, tranne l'aspetto.
import { AVATARS, BACKS } from './looks.js';
import { EDITIONS } from './editions.js';

const KEY = 'zero-profilo';
const SEEN = 'zero-contate'; // ultima mossa già contata, per non contarla due volte dopo un ricaricamento
const EMPTY = { games: 0, wins: 0, streak: 0, best: 0, cards: 0, specials: 0, drawn: 0, calls: 0, catches: 0, comeback: 0, cups: 0, byCard: {}, byEdition: {} };

const read = (store, key) => {
  try {
    return JSON.parse(store.getItem(key)) ?? {};
  } catch {
    return {};
  }
};
const stored = read(localStorage, KEY);
export const profile = { avatar: 'gatto', back: 'arancia', done: [], ...stored, stats: { ...EMPTY, ...stored.stats } };
if (!stored.avatar) profile.avatar = Object.keys(AVATARS)[Math.floor(Math.random() * 8)]; // uno a caso tra quelli liberi

const save = () => localStorage.setItem(KEY, JSON.stringify(profile));
save();

const played = (s) => Object.keys(s.byEdition).length;
const wonIn = (s) => Object.values(s.byEdition).filter(([, wins]) => wins).length;

// Ogni traguardo regala un personaggio o un dorso.
export const GOALS = {
  first: { name: 'Off we go', text: 'Win a game', goal: 1, now: (s) => s.wins, avatar: 'drago' },
  five: { name: 'Getting the hang of it', text: 'Win 5 games', goal: 5, now: (s) => s.wins, back: 'stelle' },
  twenty: { name: 'Your Majesty', text: 'Win 20 games', goal: 20, now: (s) => s.wins, avatar: 're' },
  streak: { name: 'On fire', text: 'Win 3 games in a row', goal: 3, now: (s) => s.best, back: 'fiamme' },
  games: { name: 'Out of this world', text: 'Finish 25 games', goal: 25, now: (s) => s.games, avatar: 'alieno' },
  calls: { name: 'Loud and clear', text: 'Call LAST CARD 10 times', goal: 10, now: (s) => s.calls, back: 'onde' },
  catches: { name: 'In the shadows', text: 'Catch 5 players who forgot to call LAST CARD', goal: 5, now: (s) => s.catches, avatar: 'ninja' },
  curious: { name: 'Curious', text: 'Finish a game in 6 different versions', goal: 6, now: played, back: 'rombi' },
  master: { name: 'Full of tricks', text: 'Win in 6 different versions', goal: 6, now: wonIn, avatar: 'mago' },
  comeback: { name: 'Back from the dead', text: 'Win after holding 15 cards', goal: 1, now: (s) => s.comeback, avatar: 'teschio' },
  specials: { name: 'Pure evil', text: 'Play 100 special cards', goal: 100, now: (s) => s.specials, back: 'teschi' },
  fools: { name: 'Fooling around', text: 'Win a game of Fools', goal: 1, now: (s) => s.byEdition.fools?.[1] ?? 0, avatar: 'giullare' },
  cup: { name: 'On the podium', text: 'Win a tournament', goal: 1, now: (s) => s.cups, back: 'corona' },
};
export const goalOf = (kind, name) => Object.entries(GOALS).find(([, g]) => g[kind] === name);
export const unlocked = (kind, name) => {
  const goal = goalOf(kind, name);
  return !goal || profile.done.includes(goal[0]);
};

export const look = () => ({ avatar: profile.avatar, back: profile.back });
export function setLook(kind, name) {
  if (!({ avatar: AVATARS, back: BACKS })[kind][name] || !unlocked(kind, name)) return false;
  profile[kind] = name;
  save();
  return true;
}

// Conta ciò che è successo nell'ultima mossa. Ritorna i traguardi appena raggiunti.
export function follow({ room, game, you }) {
  if (!game || game.seat < 0 || !room.key) return [];
  let seen = read(sessionStorage, SEEN);
  if (seen.key !== room.key) seen = { key: room.key, seq: 0, most: 0 };
  if (game.seq <= seen.seq) return [];
  const s = profile.stats;
  const me = game.seat;
  for (const e of game.events) {
    if (e.type === 'play' && e.seat === me) {
      const { value } = e.card;
      s.cards++;
      if (!/^\d$/.test(value)) s.specials++;
      s.byCard[value] = (s.byCard[value] ?? 0) + 1;
    } else if (e.type === 'draw' && e.seat === me) s.drawn += e.n;
    else if (e.type === 'call' && e.seat === me) s.calls++;
    else if (e.type === 'catch' && e.by === me) s.catches++;
  }
  seen.seq = game.seq;
  seen.most = Math.max(seen.most, game.hand.length);
  if (game.winners && !seen.over) {
    seen.over = true;
    const won = game.winners.includes(me);
    s.games++;
    const row = (s.byEdition[game.edition] ??= [0, 0]);
    row[0]++;
    if (won) {
      row[1]++;
      s.wins++;
      s.streak++;
      s.best = Math.max(s.best, s.streak);
      if (seen.most >= 15) s.comeback++;
    } else s.streak = 0;
    const { cup } = room;
    if (cup?.over && cup.points[you] && cup.points[you] === Math.max(...Object.values(cup.points))) s.cups++;
  }
  sessionStorage.setItem(SEEN, JSON.stringify(seen));
  return reached();
}

export function reached() {
  const fresh = Object.keys(GOALS).filter((id) => !profile.done.includes(id) && GOALS[id].now(profile.stats) >= GOALS[id].goal);
  profile.done.push(...fresh);
  save();
  return fresh.map((id) => GOALS[id]);
}

// La versione giocata più spesso.
export const favourite = () => {
  const [id] = Object.entries(profile.stats.byEdition).sort(([, a], [, b]) => b[0] - a[0])[0] ?? [];
  return EDITIONS[id]?.name;
};
