// Il tavolo di gioco: disegna lo stato ricevuto e anima ciò che è successo. Non conosce le regole.
import { CARD_NAMES, DARES, EDITIONS, FOOLS, WHEEL, WHEEL_TEXT } from './editions.js';
import { animate, burst, calm, confetti, isLite, mood, pop, popup, quiet, shake, wait } from './fx.js';
import { backImage, cardImage, COLOR_NAMES, drawWheel, frameImage, markImage, miniImage, PALETTE, suitImage, tokenImage } from './sprites.js';
import { sound } from './sound.js';
import { draggable, dragging, targetOf } from './drag.js';
import { $, attachTip, avatarEl, bubble, cancelChoice, cardEl, cardHeight, cardName, cardWidth, choose, closeDialog, cupPoints, el, explain, foolEl, hideTip, likeText, openDialog, playerList, prepare, refreshTip, renderPodium, show, showTip } from './ui.js';

const COLOR_ORDER = 'rygboptvw';
const cards = (n) => (n === 1 ? '1 carta' : `${n} carte`);
const RED = '#ff7a66', GOLD = '#fccb52', BLUE = '#8fd0ff';

let shown = null; // ultimo stato disegnato
let queue = [];
let running = false;
let handPick = null; // carte che si possono scegliere per rispondere a una domanda: Set di id
let askShown = null;
let pilePick = null;
let enterFrom = null; // da dove arrivano le nuove carte in mano
let manual = false; // il giocatore ha riordinato la mano
let order = []; // ordine della mano scelto trascinando
let turnRoom = 0;
let ringKey = ''; // ultima disposizione del cerchio
let seatsKey = ''; // ultimo contenuto dei posti
let api = null; // funzioni di main.js
let people = new Map(); // id giocatore -> nome, aspetto

const personAt = (seat, v = shown) => people.get(v?.players[seat]?.id);
const backOf = (seat) => backImage(personAt(seat)?.back);
const myBack = () => backOf(shown?.seat);

export function resetGame() {
  shown = askShown = handPick = pilePick = enterFrom = null;
  order = [];
  manual = false;
  queue = [];
  cancelChoice();
  hideTip();
  setClock(null);
  $('wheel').hidden = true;
  ringKey = seatsKey = '';
  track.points = [];
  for (const id of ['hand', 'opponents', 'piles', 'log']) $(id).replaceChildren();
}

// Reazione di un giocatore: un fumetto sul suo posto.
export function showSay(id, k) {
  if ($('game').hidden || !shown) return;
  const seat = shown.players.findIndex((p) => p.id === id);
  bubble(id, seat < 0 || !seatEl(seat) ? rectOf($('table')) : seat === shown.seat ? rectOf($('say')) : seatRect(seat), k);
  sound('hover');
}

// Ridisegna tutto con lo stesso stato, per esempio dopo aver cambiato i colori.
export function redraw(state, ctx) {
  if (!shown || running) return;
  resetGame();
  renderGame(state, ctx);
}

export function renderGame(state, ctx) {
  queue.push([state, ctx]);
  if (!running) run();
}

async function run() {
  running = true;
  while (queue.length) {
    const [state, ctx] = queue.shift();
    api = ctx;
    const v = state.game;
    const fresh = !shown || shown.seq > v.seq || shown.edition !== v.edition || shown.players.map((p) => p.id).join() !== v.players.map((p) => p.id).join();
    if (fresh) {
      const rest = queue;
      resetGame();
      queue = rest;
    }
    show('game');
    if (fresh) prepare(v.edition);
    // Se siamo rimasti indietro si salta alle ultime mosse.
    const live = !fresh && v.seq === shown.seq + 1 && queue.length < 3 && !document.hidden;
    const names = nameOf(state);
    people = new Map(state.room.players.map((p) => [p.id, p]));
    if (!fresh && v.seq !== shown.seq) addLog(v, names);
    try {
      if (live) await play(state, names);
    } catch (err) {
      console.error(err);
    }
    if (!$('game').hidden) draw(state, ctx, fresh, names);
  }
  running = false;
}

const nameOf = ({ room, game }) => {
  const byId = new Map(room.players.map((p) => [p.id, p.name]));
  return (seat) => (seat === game.seat ? 'Tu' : (byId.get(game.players[seat]?.id) ?? '?'));
};

// ---------- Racconto ----------

function describe(e, name) {
  const n = name(e.seat ?? e.a ?? e.by);
  const you = n === 'Tu';
  const to = (seat) => (name(seat) === 'Tu' ? 'te' : name(seat));
  const say = (mine, other) => (you ? mine : `${n} ${other}`);
  switch (e.type) {
    case 'play': {
      const wildColor = e.card.color === 'w' && COLOR_NAMES[e.color] ? `, ${COLOR_NAMES[e.color].toLowerCase()}` : '';
      const label = e.flex ? (CARD_NAMES[e.card.alt.value] ?? cardName(e.card)) + ' con energia' : cardName(e.card);
      return `${say('Giochi', 'gioca')} ${label}${wildColor}${e.target !== undefined ? ` su ${to(e.target)}` : ''}`;
    }
    case 'jump': return say('Entri fuori turno!', 'entra fuori turno!');
    case 'draw': return e.n ? `${say('Peschi', 'pesca')} ${cards(e.n)}${e.linked ? ' per la catena' : ''}` : '';
    case 'launch': return e.n ? `Il lanciacarte colpisce: ${cards(e.n)}!` : `${say('Premi', 'preme')}: niente!`;
    case 'pass': return say('Passi', 'passa');
    case 'skip': return say('Salti il turno', 'salta il turno');
    case 'skipall': return 'Saltano tutti';
    case 'rev': return 'Si cambia verso';
    case 'call': return say('Hai chiamato ULTIMA!', 'chiama ULTIMA!');
    case 'catch': return you ? 'Ti hanno beccato!' : `${n} si è fatto beccare`;
    case 'out': return say('Sei fuori: troppe carte!', 'è fuori: troppe carte!');
    case 'dump': return e.n ? `${say('Scarti', 'scarta')} ${e.n === 1 ? 'un\'altra carta' : `altre ${cards(e.n)}`}` : '';
    case 'swap': return `Scambio di mani: ${n} e ${name(e.b)}`;
    case 'rotate': return 'Tutte le mani girano';
    case 'flip': return e.side ? 'Si passa al lato scuro!' : 'Si torna al lato chiaro';
    case 'chose': return `${say('Scegli', 'sceglie')} ${COLOR_NAMES[e.color].toLowerCase()}`;
    case 'spin': return `Ruota: ${WHEEL_TEXT[WHEEL[e.slot]].toLowerCase()}`;
    case 'allflip': return 'Energia capovolta per tutti';
    case 'recharge': return 'Energia riaccesa a tutti';
    case 'pointed': return 'Dita puntate!';
    case 'pileup': return e.card ? `Nasce un mucchio ${COLOR_NAMES[e.card.color].toLowerCase()}` : '';
    case 'takepile': return `${say('Prendi', 'prende')} il mucchio: ${cards(e.n)}`;
    case 'link': return `Incatenati: ${name(e.pair[0])} e ${name(e.pair[1])}`;
    case 'team': return e.can ? `Tocca al compagno: ${name(e.to)}` : `${name(e.to)} non può giocare`;
    case 'teamout': return say('Hai finito le carte!', 'ha finito le carte!');
    case 'share': return `${say('Passi', 'passa')} ${cards(e.n)} al compagno`;
    case 'passcard': return `${n} e ${name(e.b)} si passano una carta`;
    case 'overload': return `La pila esplode: ${cards(e.n)}!`;
    case 'cool': return 'Pila raffreddata';
    case 'dared': return say('Accetti la prova', 'accetta la prova');
    case 'judged': return e.ok ? say('Prova superata!', 'supera la prova!') : say('Prova fallita', 'fallisce la prova');
    case 'fool': return `${you ? 'Il tuo matto' : `Il matto di ${n}`}: ${FOOLS[e.fool].name}`;
    case 'fools': return 'Ognuno ha il suo matto';
    case 'gave': return `${say('Rifili', 'rifila')} una carta a ${to(e.to)}`;
    case 'shuffle': return 'Si rimescola il mazzo';
    default: return '';
  }
}

function addLog(v, name) {
  const text = v.events.map((e) => describe(e, name)).filter(Boolean).join('. ').replaceAll('!.', '!');
  if (!text) return;
  $('log').prepend(el('li', '', text));
  while ($('log').children.length > 12) $('log').lastChild.remove();
}

// ---------- Animazioni ----------

const rectOf = (e) => e?.getBoundingClientRect();
const seatEl = (seat) => (seat === shown?.seat ? $('hand') : document.querySelector(`.opp[data-seat="${seat}"]`));
const seatRect = (seat) => rectOf(seatEl(seat));

const center = (r) => [r.x + r.width / 2, r.y + r.height / 2];

function flyer(image) {
  const c = typeof image === 'string' ? el('span', 'card') : cardEl(image);
  if (typeof image === 'string') c.style.backgroundImage = image;
  c.classList.add('fly');
  document.body.append(c);
  return c;
}

// Passaggio semplice da un punto all'altro, per carte pescate e scambiate.
async function fly(image, from, to, { delay = 0, ms = 260 } = {}) {
  if (!from || !to) return;
  quiet(ms + delay);
  const c = flyer(image);
  const w = c.offsetWidth, h = c.offsetHeight;
  const at = (r) => `translate(${center(r)[0] - w / 2}px, ${center(r)[1] - h / 2}px) scale(${Math.min(1, Math.max(0.4, r.height / h))})`;
  c.style.opacity = 0;
  await animate(c, [{ transform: at(from), opacity: 1 }, { transform: at(to), opacity: 1 }], { duration: ms, delay, easing: 'cubic-bezier(.3, .1, .3, 1)' });
  c.remove();
}

// Carta giocata: una molla la tira sul mazzo di scarto, inclinandola secondo la velocità.
// Se è stata lanciata parte già con lo slancio della mano.
function toss(card, from, to, { vx = 0, vy = 0, angle = 0 } = {}) {
  if (!from || !to || calm() || document.hidden) return Promise.resolve();
  quiet(700);
  const c = flyer(card);
  const w = c.offsetWidth, h = c.offsetHeight;
  let [x, y] = center(from);
  const [tx, ty] = center(to);
  let size = Math.min(1.08, Math.max(0.35, from.height / h));
  let last = performance.now();
  const begin = last;
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(guard);
      c.remove();
      resolve();
    };
    const guard = setTimeout(done, 900);
    const step = (now) => {
      if (!c.isConnected) return;
      let dt = Math.min(40, now - last) / 1000;
      last = now;
      for (; dt > 0; dt -= 0.008) {
        const s = Math.min(dt, 0.008);
        vx += ((tx - x) * 520 - vx * 38) * s;
        vy += ((ty - y) * 520 - vy * 38) * s;
        x += vx * s;
        y += vy * s;
      }
      angle += (Math.max(-22, Math.min(22, vx * 0.012)) - angle) * 0.3;
      size += (1 - size) * 0.25;
      c.style.transform = `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${angle}deg) scale(${size})`;
      if (Math.hypot(tx - x, ty - y) < 3 && now - begin > 60) done();
      else requestAnimationFrame(step);
    };
    step(last);
  });
}

// La carta si schiaccia toccando il tavolo.
const land = (e) => animate(e, [{ scale: '1.1 .9' }, { scale: '.96 1.05' }, { scale: '1 1' }], { duration: 170 });

const LABELS = { skipall: 'Salta tutti!', rev: 'Cambio giro!', swap: 'Scambio!', rotate: 'Si gira!', flip: 'Gira!', dump: 'Scarta tutto!', recharge: 'Energia!', cool: 'Fresca!' };

// Mostra in sequenza gli eventi dell'ultima mossa, partendo dallo stato ancora disegnato.
async function play({ game: v }, name) {
  const pileEl = (i = 0) => $('piles').children[i];
  for (const e of v.events) {
    const mine = e.seat === v.seat;
    const at = e.seat !== undefined ? seatRect(e.seat) : rectOf($('table'));
    switch (e.type) {
      case 'jump':
        popup('Fuori turno!', at, GOLD);
        sound('power');
        break;
      case 'play': {
        const slot = $('hand').querySelector(`[data-id="${e.card.id}"]`);
        const from = rectOf(slot?.querySelector('.card')) ?? at;
        const goal = e.mini ? $('mini') : pileEl(e.pile);
        const push = slot?.push;
        slot?.remove();
        if (slot) fitHand();
        await toss(e.card, from, rectOf(goal), push);
        if (!e.mini) setPile(goal, e.card);
        land(goal);
        const special = !/^\d$/.test(e.card.value);
        sound(special ? 'power' : 'play');
        if (special) sound('play');
        burst(rectOf(goal), e.color, special ? 34 : 12, special ? 2.2 : 1.2);
        if (special) {
          shake($('felt'), 7);
          popup(CARD_NAMES[e.flex ? e.card.alt.value : e.card.value] ?? e.card.value, rectOf(goal), GOLD);
        }
        if (!e.mini && PALETTE[e.color]) mood(e.color);
        await wait(special ? 220 : 40);
        break;
      }
      case 'draw':
        if (!e.n) break;
        popup(`+${e.n}`, at, e.penalty || e.launched ? RED : BLUE);
        if (e.penalty || e.launched) {
          shake(seatEl(e.seat), 5 + Math.min(8, e.n));
          sound('bad');
        }
        if (mine) break; // le carte entrano nella mano al prossimo disegno
        for (let i = 0; i < Math.min(e.n, 8); i++) {
          setTimeout(() => sound('draw'), i * 70);
          fly(myBack(), rectOf($('deck')), at, { delay: i * 70 });
        }
        await wait(280 + Math.min(e.n, 8) * 70);
        break;
      case 'launch':
        shake($('deck'), e.n ? 16 : 5);
        sound(e.n ? 'boom' : 'dud');
        if (e.n) burst(rectOf($('deck')), null, 40, 2.6);
        else popup('Click!', rectOf($('deck')), BLUE);
        await wait(e.n ? 300 : 480);
        break;
      case 'skip':
        popup('Salta!', at, RED);
        shake(seatEl(e.seat));
        await wait(150);
        break;
      case 'fool':
        popup(`${FOOLS[e.fool].name}!`, at, GOLD);
        sound('power');
        burst(at, FOOLS[e.fool].color, 18);
        await wait(420);
        break;
      case 'gave':
        if (e.to === v.seat) enterFrom = at;
        sound('draw');
        await fly(backOf(e.seat), at, seatRect(e.to), { ms: 380 });
        break;
      case 'call':
        popup('ULTIMA!', at, GOLD);
        burst(at, null, 26);
        sound('call');
        await wait(300);
        break;
      case 'catch':
        popup('Beccato!', at, RED);
        sound('bad');
        await wait(500);
        break;
      case 'out':
      case 'teamout':
        popup(e.type === 'out' ? 'Eliminato!' : 'Finite!', at, e.type === 'out' ? RED : GOLD);
        burst(at, null, 50, 3);
        sound(e.type === 'out' ? 'boom' : 'call');
        await wait(600);
        break;
      case 'swap':
      case 'share':
      case 'passcard': {
        const [a, b] = e.type === 'share' ? [e.seat, e.to] : [e.a, e.b];
        if (v.seat === a || v.seat === b) enterFrom = seatRect(v.seat === a ? b : a);
        if (e.type === 'swap') popup(LABELS.swap, rectOf($('table')), GOLD);
        sound('draw');
        for (let i = 0; i < (e.type === 'passcard' ? 1 : 3); i++) {
          fly(backOf(a), seatRect(a), seatRect(b), { delay: i * 60, ms: 420 });
          if (e.type !== 'share') fly(backOf(b), seatRect(b), seatRect(a), { delay: i * 60, ms: 420 });
        }
        await wait(560);
        break;
      }
      case 'rotate': {
        popup(LABELS.rotate, rectOf($('table')), GOLD);
        const seats = v.players.flatMap((p, i) => (p.out ? [] : [i]));
        seats.forEach((s, k) => {
          const to = seats[(k + v.dir + seats.length) % seats.length];
          if (to === v.seat) enterFrom = seatRect(s);
          for (let i = 0; i < 3; i++) fly(backOf(s), seatRect(s), seatRect(to), { delay: i * 60, ms: 420 });
        });
        sound('draw');
        await wait(560);
        break;
      }
      case 'flip':
        sound('flip');
        mood(e.side ? 'v' : 'w');
        popup(LABELS.flip, rectOf($('table')), GOLD);
        shake($('game'), 10);
        await animate($('game'), [{ transform: 'perspective(900px) rotateY(0)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 260, easing: 'ease-in' });
        flipIn = true;
        break;
      case 'spin':
        await spinWheel(e.slot, name(e.seat));
        break;
      case 'overload':
        sound('boom');
        burst(rectOf(pileEl(e.pile)), null, 70, 3.4);
        shake($('game'), 14);
        popup('BOOM!', rectOf(pileEl(e.pile)), RED);
        await wait(500);
        break;
      case 'pointed':
        for (const [from, to] of Object.entries(e.answers)) flyFinger(seatRect(Number(from)), seatRect(to));
        await wait(700);
        break;
      case 'chose':
        popup(COLOR_NAMES[e.color], at, PALETTE[e.color].light);
        mood(e.color);
        await wait(300);
        break;
      case 'link':
        for (const s of e.pair) popup('Incatenati!', seatRect(s), GOLD);
        await wait(300);
        break;
      case 'judged':
        popup(e.ok ? 'Superata!' : 'Fallita!', at, e.ok ? GOLD : RED);
        sound(e.ok ? 'call' : 'bad');
        await wait(400);
        break;
      case 'win':
        sound('win');
        confetti();
        await wait(500);
        break;
      default:
        if (LABELS[e.type]) popup(LABELS[e.type], at, GOLD);
    }
  }
}
let flipIn = false;

function flyFinger(from, to) {
  if (!from || !to) return;
  const e = el('div', 'popup', '!');
  e.style.color = RED;
  document.body.append(e);
  const at = (r) => `translate(${r.x + r.width / 2}px, ${r.y + r.height / 2}px)`;
  animate(e, [{ transform: at(from) }, { transform: at(to) }], { duration: 600, easing: 'ease-in', fill: 'both' }).then(() => e.remove());
}

async function spinWheel(slot, who) {
  const box = $('wheel');
  const [canvas, text] = box.children;
  drawWheel(canvas, WHEEL, 0);
  text.textContent = who === 'Tu' ? 'Giri la ruota…' : `${who} gira la ruota…`;
  box.hidden = false;
  const step = 360 / WHEEL.length;
  const end = 360 * 4 - slot * step;
  const begin = performance.now();
  let ticks = 0;
  if (!calm() && !document.hidden) {
    await Promise.race([wait(2400), new Promise((resolve) => {
      const turn = (now) => {
        const k = Math.min(1, (now - begin) / 2000);
        const angle = end * (1 - (1 - k) ** 3);
        drawWheel(canvas, WHEEL, angle);
        const n = Math.floor(angle / step);
        if (n !== ticks) sound('tick');
        ticks = n;
        if (k < 1) requestAnimationFrame(turn);
        else resolve();
      };
      requestAnimationFrame(turn);
    })]);
  }
  drawWheel(canvas, WHEEL, end);
  text.textContent = WHEEL_TEXT[WHEEL[slot]];
  sound('power');
  pop(canvas, 1.1);
  await wait(1100);
  box.hidden = true;
}

// ---------- Disegno ----------

function setPile(pile, card) {
  const old = pile.querySelector('.top');
  pile.querySelector('.under')?.remove();
  if (old) old.className = old.className.replace('top', 'under');
  const e = cardEl(card);
  e.classList.add('top');
  e.dataset.id = card.id;
  pile.insertBefore(e, pile.querySelector('.heat'));
  pile.setAttribute('aria-label', `Sul tavolo: ${cardName(card)}`);
}

function draw(state, ctx, fresh, name) {
  const { room, game: v } = state;
  const e = EDITIONS[v.edition];
  const mine = v.turn === v.seat && !v.winners && !v.ask;
  $('game').classList.toggle('triple', !!v.lit);
  $('game').classList.toggle('crowd', v.players.length > 7);

  // Pannello
  const [title, like] = $('banner').children;
  title.textContent = e.name;
  like.textContent = likeText(e);
  $('banner').style.setProperty('--f', frameImage(e.color));
  const color = v.mini?.color ?? v.piles[0].color;
  const plain = !COLOR_NAMES[color] || v.lit;
  $('stat-color').hidden = !!plain;
  if (!plain) {
    $('stat-color').querySelector('i').style.backgroundImage = suitImage(color);
    $('stat-color').lastElementChild.textContent = COLOR_NAMES[color];
  }
  $('stat-pending').hidden = !v.pending;
  $('stat-pending').classList.toggle('hot', !!v.pending);
  $('stat-pending').lastElementChild.textContent = v.rules.launcher ? `${v.pending} colpi` : `+${v.pending}`;
  $('stat-deck').lastElementChild.textContent = v.deck;
  mood(plain ? (v.side ? 'v' : 'w') : color);

  // Tavolo
  const deck = $('deck');
  if (v.deckBack) deck.style.backgroundImage = cardEl(v.deckBack).style.backgroundImage;
  else deck.style.backgroundImage = backImage(personAt(v.seat, v)?.back);
  deck.disabled = !v.canDraw;
  deck.classList.toggle('hint', v.canDraw && !v.hand.some((c) => c.ok));
  drawPiles(v);

  drawOpponents(state, name, ctx);

  // Turno e pulsanti
  const turn = $('turn');
  const asked = !!v.ask?.waiting.includes(v.seat);
  turn.classList.toggle('mine', mine || asked);
  const label = v.winners ? '' : v.seat < 0 ? 'Entri alla prossima partita' : v.players[v.seat].out && !v.rules.teams ? 'Sei fuori: guarda come va a finire'
    : asked ? 'Scegli!' : v.ask ? `${v.ask.waiting.length === 1 ? name(v.ask.waiting[0]) : 'Gli altri'} ${v.ask.waiting.length === 1 ? 'sta' : 'stanno'} scegliendo…`
    : mine ? (v.canPass && !v.canDraw && v.drawn === null ? 'Puoi giocarne un\'altra!' : 'Tocca a te!') : `Tocca a ${name(v.turn)}`;
  const words = $('turn-text');
  if (words.textContent !== label) {
    words.textContent = label;
    turn.hidden = !label;
    pop(turn, 1.15);
    if (mine || asked) sound('turn');
  }
  setClock(state.clock, mine || asked);
  const drawBtn = $('draw');
  const skipSecond = asked && v.ask.kind === 'second';
  drawBtn.hidden = !(v.canDraw || v.canPass || skipSecond);
  drawBtn.textContent = skipSecond ? 'Basta così' : v.canPass ? 'Passa' : v.mini ? 'Prendi il mucchio' : v.rules.launcher ? (v.pending ? `Premi ${v.pending} volte` : 'Premi il lanciacarte') : v.pending ? `Pesca ${v.pending}` : 'Pesca';
  $('call').hidden = !v.canCall;
  const me = $('me');
  me.replaceChildren();
  if (v.players[v.seat]?.power !== undefined) {
    const i = el('i', v.players[v.seat].power ? '' : 'no');
    i.style.backgroundImage = markImage('power');
    me.append(i, el('span', '', v.players[v.seat].power ? 'Energia accesa' : 'Energia spenta'));
  }

  const { fool } = v.players[v.seat] ?? {};
  if (fool) {
    const b = foolEl(fool, { tag: 'button' });
    b.type = 'button';
    b.setAttribute('aria-label', `Il tuo matto: ${FOOLS[fool].name}`);
    attachTip(b, () => foolTip(fool));
    me.append(b, el('span', 'fool-name', FOOLS[fool].name));
  }

  // Dopo i pulsanti, che in orizzontale restringono lo spazio per la mano.
  drawHand(v, fresh);

  ask(v, ctx, name);
  if (!mine) {
    pilePick?.(null);
    if (!asked) cancelChoice();
  }
  fitRing(v);
  refreshTip();
  if ($('menu').open) playerList($('menu-players'), state, ctx);

  if (room.phase === 'end' && v.winners) {
    closeDialog('menu');
    closeDialog('rules');
    const won = v.winners.includes(v.seat);
    const { cup } = room;
    const best = cup?.over ? Math.max(...room.players.map((p) => cupPoints(room, p))) : 0;
    const champions = cup?.over ? room.players.filter((p) => cupPoints(room, p) === best) : [];
    renderPodium(state);
    $('end-cup').textContent = !cup ? '' : cup.over ? 'Classifica finale del torneo' : `Torneo: partita ${cup.played} di ${cup.of}`;
    $('again').textContent = !cup ? 'Altra partita' : cup.over ? 'Nuovo torneo' : 'Prossima partita';
    $('to-lobby').textContent = cup && !cup.over ? 'Interrompi il torneo' : 'Cambia versione';
    $('end').classList.toggle('final', !!cup?.over);
    $('end-title').textContent = champions.length ? (champions.some((p) => p.id === state.you) ? 'Il torneo è tuo!' : `Torneo a ${champions.map((p) => p.name).join(' e ')}`) : won ? 'Hai vinto!' : v.winners.length > 1 ? `Vincono ${v.winners.map(name).join(' e ')}` : `Vince ${name(v.winners[0])}`;
    playerList($('end-players'), { ...state, room: { ...room, players: [...room.players].sort((a, b) => (cup ? cupPoints(room, b) - cupPoints(room, a) : b.wins - a.wins)) } }, { isHost: false });
    $('end-host').hidden = !ctx.isHost;
    $('end-wait').hidden = ctx.isHost;
    if (cup?.over && !$('end').open) {
      sound('win');
      confetti();
    }
    openDialog('end');
  } else closeDialog('end');

  if (flipIn) {
    flipIn = false;
    animate($('game'), [{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0)' }], { duration: 300, easing: 'ease-out' });
  }
  if (fresh && room.cup && v.seq < 2 && !v.winners) popup(`Partita ${room.cup.played + 1} di ${room.cup.of}`, rectOf($('table')), GOLD);
  shown = v;
}

// ---------- Il tempo ----------

let clock = null; // { end, total, mine, shown }
let clockTimer;

function setClock(c, mine) {
  clearInterval(clockTimer);
  clock = c && { ...c, mine };
  $('time').hidden = $('time-bar').hidden = !c;
  $('turn').classList.remove('hurry');
  if (!c) return;
  tickClock();
  clockTimer = setInterval(tickClock, 250);
}

function tickClock() {
  const left = Math.max(0, Math.min(clock.total, clock.end - performance.now()));
  const s = Math.ceil(left / 1000);
  // Tacche intere, come tutto il resto: 20 per l'intero tempo.
  const notches = Math.ceil((left / clock.total) * 20);
  if (notches !== clock.notches) {
    clock.notches = notches;
    const bar = $('time-bar').firstElementChild;
    bar.style.transform = `scaleX(${notches / 20})`;
    bar.className = notches > 10 ? '' : notches > 5 ? 'warm' : 'hot';
  }
  if (s === clock.s) return;
  clock.s = s;
  $('time').textContent = s;
  const hurry = s <= 5;
  $('turn').classList.toggle('hurry', hurry);
  if (hurry && s > 0 && clock.mine) sound('tick');
  if (!left) clearInterval(clockTimer);
}

function drawPiles(v) {
  const box = $('piles');
  if (box.children.length !== v.piles.length) {
    box.replaceChildren(...v.piles.map((_, i) => {
      const b = el(v.lit ? 'button' : 'div', 'pile');
      if (v.lit) {
        b.type = 'button';
        b.append(el('span', 'heat'));
        b.firstChild.append(el('i'));
        b.addEventListener('click', () => b.classList.contains('pick') && pilePick?.(i));
      }
      return b;
    }));
  }
  v.piles.forEach((p, i) => {
    const pile = box.children[i];
    if (Number(pile.querySelector('.top')?.dataset.id) !== p.top.id || shown?.side !== v.side) setPile(pile, p.top);
    if (!v.lit) return;
    pile.classList.toggle('dark', !v.lit.includes(i));
    const heat = pile.querySelector('.heat');
    heat.className = `heat ${p.load > 0.75 ? 'hot' : p.load > 0.45 ? 'warm' : ''}`;
    // Quanto manca di preciso non si sa: la barra è solo un'indicazione.
    heat.firstChild.style.width = `${Math.round(p.load * 4) * 25}%`;
  });
  const mini = $('mini');
  mini.hidden = !v.mini;
  if (v.mini) mini.replaceChildren(cardEl(v.mini.top), el('span', '', `Mucchio: ${v.mini.n}`));
}

// ---------- Il cerchio ----------

// Ellisse un po' squadrata, che sfrutta meglio gli angoli dello schermo. k: 0 = io, in basso; poi in senso orario.
// La metà bassa (down) arriva fino alla scritta del turno, che è il mio posto. square: più è basso, più è un rettangolo.
function onRing(k, n, { rx, ry, down, square = 0.75 }) {
  const a = Math.PI / 2 + (k * Math.PI * 2) / n;
  const bend = (x) => Math.sign(x) * Math.abs(x) ** square;
  const y = bend(Math.sin(a));
  return { x: rx * bend(Math.cos(a)), y: y * (y > 0 ? down : ry) };
}

// L'anello: una riga in pixel che passa dietro ai giocatori, con scie luminose che corrono nel verso del giro.
const TRAILS = 3;
const TONES = ['#fff3cf', '#fccb52', '#d98a2b', '#8a5526']; // dalla testa alla coda
const track = { points: [], at: 0, dir: 1, flash: 0 };
let trackTimer;

function layTrack(shape, W, H, cy, dir) {
  const p = cardWidth / 38;
  if (track.points.length && dir !== track.dir) track.flash = 8; // cambio giro: tutto l'anello lampeggia
  track.dir = dir;
  const key = JSON.stringify([shape, W, H, cy, p]);
  if (track.points.length && key === track.key) return; // stessa forma: basta il nuovo verso
  const points = [];
  for (let i = 0; i < 1440; i++) {
    const { x, y } = onRing(i, 1440, shape);
    const spot = [Math.round((W / 2 + x) / p), Math.round((cy + y) / p)];
    const last = points.at(-1);
    if (!last || last[0] !== spot[0] || last[1] !== spot[1]) points.push(spot);
  }
  Object.assign(track, { points, key, drawn: '' });
  for (const c of $('ring').children) {
    c.width = Math.ceil(W / p);
    c.height = Math.ceil(H / p);
    c.style.width = `${c.width * p}px`;
    c.style.height = `${c.height * p}px`;
  }
  const line = $('ring').firstElementChild.getContext('2d');
  for (const [color, grow] of [['rgba(8,10,16,.45)', 1], ['#8fa3a6', 0]]) {
    line.fillStyle = color;
    for (const [x, y] of points) line.fillRect(x - grow, y - grow, 2 + grow * 2, 2 + grow * 2);
  }
  runTrack();
  trackTimer ??= setInterval(runTrack, 50);
}

function runTrack() {
  if ($('game').hidden) {
    clearInterval(trackTimer);
    trackTimer = undefined;
    return;
  }
  const { points, dir } = track;
  const n = points.length;
  if (!n || document.hidden) return;
  const pen = $('ring').lastElementChild.getContext('2d');
  // Da fermo la scia indica comunque il verso: è piena in testa e si spegne in coda.
  const still = calm();
  if (still && track.drawn === `${n}${dir}` && !track.flash) return;
  // In modalità leggera la scia avanza alla stessa velocità, ma con metà dei disegni.
  track.tick = !track.tick;
  const light = isLite();
  if (light && track.tick && !track.flash) return;
  track.drawn = still ? `${n}${dir}` : '';
  if (!still) track.at = (track.at + dir * (light ? 4 : 2) + n) % n;
  pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
  if (track.flash) {
    track.flash--;
    if (track.flash % 4 > 1) {
      pen.fillStyle = TONES[1];
      for (const [x, y] of points) pen.fillRect(x, y, 2, 2);
      return;
    }
  }
  const length = Math.min(90, Math.floor((n / TRAILS) * 0.6));
  // Dalla coda alla testa, così la parte più chiara resta sopra.
  for (let i = length; i >= 0; i--) {
    pen.fillStyle = TONES[i < 4 ? 0 : 1 + Math.min(2, Math.floor((i / length) * 3))];
    // Verso la coda la riga si assottiglia e poi si spezza.
    if (i > length * 0.75 && i % 4 > 1) continue;
    const size = i < 5 ? 4 : i < length * 0.4 ? 3 : 2;
    const off = size > 2 ? 1 : 0;
    for (let k = 0; k < TRAILS; k++) {
      const [x, y] = points[(((track.at + Math.floor((k * n) / TRAILS) - dir * i) % n) + n) % n];
      pen.fillRect(x - off, y - off, size, size);
    }
  }
}

// Mette i giocatori attorno al mazzo, nell'ordine in cui giocano, e disegna l'anello che li unisce.
export function fitRing(v = shown) {
  const felt = $('felt');
  if (!v || !felt.clientWidth) return;
  const seats = [...$('opponents').children];
  const sizes = seats.map((e) => [e.offsetWidth, e.offsetHeight]);
  const turn = $('turn');
  const W = felt.clientWidth, H = felt.clientHeight;
  const table = [$('table').offsetWidth, $('table').offsetHeight];
  const me = [turn.offsetWidth, turn.offsetHeight];
  const key = JSON.stringify([W, H, table, me, sizes, v.seat, v.turn, v.dir, v.ask?.waiting, !!v.winners]);
  if (key === ringKey) return;
  ringKey = key;

  // Coordinate dal centro del tavolo, che sta un po' più su per lasciare posto alla scritta del turno.
  turnRoom = Math.max(turnRoom, me[1]); // con e senza barra del tempo il cerchio non deve saltare
  let cy = (H - turnRoom) / 2;
  const watching = v.seat < 0;
  const n = v.players.length;
  const slotAt = (seat) => (watching ? seat + 0.5 : (seat - v.seat + n) % n);
  const wide = Math.max(0, ...sizes.map((s) => s[0])), tall = Math.max(0, ...sizes.map((s) => s[1]));
  const ry = cy - tall / 2 - 12;
  const rx = Math.min(W / 2 - wide / 2, Math.max(ry * 1.5, table[0] / 2 + wide));
  let shape = { rx, ry, down: H - me[1] / 2 - cy };
  let boxes = seats.map((e, i) => ({ ...onRing(slotAt(Number(e.dataset.seat)), n, shape), w: sizes[i][0] + 6, h: sizes[i][1] + 6 }));
  const fixed = [
    { x: 0, y: 0, w: table[0] + 10, h: table[1] + 10 },
    { x: 0, y: H - me[1] / 2 - cy, w: me[0] + 10, h: me[1] + 6 },
  ];
  const overlap = (a, b) => [(a.w + b.w) / 2 - Math.abs(a.x - b.x), (a.h + b.h) / 2 - Math.abs(a.y - b.y)];
  // Chi si sovrappone si sposta di quel tanto che basta, restando nel riquadro.
  let moved = true;
  for (let round = 0; round < 40 && moved; round++) {
    moved = false;
    boxes.forEach((a, i) => {
      for (const b of [...boxes.slice(i + 1), ...fixed]) {
        const [ox, oy] = overlap(a, b);
        if (ox <= 0.5 || oy <= 0.5) continue;
        moved = true;
        // Di lato solo se c'è posto prima del bordo.
        const side = !fixed.includes(b) || Math.abs(b.x) + b.w / 2 + a.w <= W / 2;
        const axis = ox < oy && side ? 'x' : 'y';
        const push = Math.min(ox, oy) * (Math.sign(Math.round(a[axis] - b[axis])) || (fixed.includes(b) ? 1 : -1)); // a pari altezza del mazzo si scende, dove c'è posto
        if (fixed.includes(b)) a[axis] += push;
        else {
          a[axis] += push / 2;
          b[axis] -= push / 2;
        }
      }
    });
    for (const a of boxes) {
      a.x = Math.max(a.w / 2 - W / 2, Math.min(W / 2 - a.w / 2, a.x));
      a.y = Math.max(a.h / 2 - cy, Math.min(H - cy - a.h / 2, a.y));
    }
  }
  if (moved && seats.length > 1) {
    // Troppo poco spazio per un cerchio: colonna a sinistra, fila in alto, colonna a destra.
    const m = seats.length, w = wide + 6, h = tall + 6;
    const inRow = Math.max(1, Math.floor((W - 2 * w) / w));
    const col = Math.min(Math.floor((m - 1) / 2), Math.max(Math.ceil((m - inRow) / 2), Math.floor(m / 3)));
    const row = m - 2 * col;
    const room = H - turnRoom;
    const step = Math.min(h, room / Math.max(col, 1));
    cy = Math.min(room - table[1] / 2, h + (room - h) / 2 + 2);
    const low = (room + step * col) / 2 - step / 2;
    boxes = seats.map((e, i) => {
      const side = i < col ? -1 : i >= col + row ? 1 : 0;
      const up = i < col ? i : m - 1 - i;
      return { x: side ? side * (W / 2 - sizes[i][0] / 2) : (i - col - (row - 1) / 2) * w, y: (side ? low - up * step : h / 2) - cy, w, h: side ? step : h };
    });
    fixed[1].y = H - me[1] / 2 - cy;
    shape = { rx: W / 2 - w / 2, ry: row ? cy - h / 2 : cy - (low - step * (col - 1)), down: H - me[1] / 2 - cy, square: 0.3 };
  }
  seats.forEach((e, i) => {
    const [w, h] = sizes[i];
    e.style.transform = `translate(${Math.round(W / 2 + boxes[i].x - w / 2)}px, ${Math.round(cy + boxes[i].y - h / 2)}px)`;
  });
  $('table').style.top = `${Math.round(cy)}px`;

  const p = cardWidth / 38;
  layTrack(shape, W, H, cy, v.dir);

  // Il segnaposto scivola da un giocatore all'altro.
  const token = $('token');
  token.style.backgroundImage = tokenImage();
  const at = v.winners || v.ask ? -1 : seats.findIndex((e) => Number(e.dataset.seat) === v.turn);
  const spot = at >= 0 ? { x: boxes[at].x, y: boxes[at].y - boxes[at].h / 2 } : { x: 0, y: fixed[1].y - fixed[1].h / 2 };
  token.hidden = !!v.winners || !!v.ask;
  token.style.transform = `translate(${Math.round(W / 2 + spot.x - 7.5 * p)}px, ${Math.round(cy + spot.y - 8 * p)}px)`;
}

const foolTip = (fool) => ({ title: FOOLS[fool].name, text: FOOLS[fool].text });

function drawOpponents({ room, game: v }, name, ctx) {
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const n = v.players.length;
  const seats = Array.from({ length: v.seat < 0 ? n : n - 1 }, (_, i) => (Math.max(v.seat, -1) + 1 + i) % n);
  // Si ricostruisce solo se è cambiato qualcosa.
  const key = JSON.stringify([v.seat, v.turn, v.ask?.waiting, v.winners, v.players, room.players.map((p) => [p.name, p.on, p.avatar, p.back])]);
  if (key === seatsKey) return;
  seatsKey = key;
  ringKey = ''; // i riquadri nuovi vanno rimessi al loro posto, anche se le misure non cambiano
  $('opponents').classList.toggle('many', seats.length > 4);
  $('opponents').replaceChildren(
    ...seats.map((seat) => {
      const g = v.players[seat];
      const li = el('li', 'opp');
      li.dataset.seat = seat;
      li.classList.toggle('turn', v.ask ? v.ask.waiting.includes(seat) : v.turn === seat);
      li.classList.toggle('off', !byId.get(g.id)?.on);
      li.classList.toggle('out', g.out);
      li.classList.toggle('mate', !!v.rules.teams && v.seat >= 0 && (v.seat + 2) % 4 === seat);

      const fan = el('span', 'fan');
      const k = Math.min(g.count, 8);
      for (let i = 0; i < k; i++) {
        const c = el('i');
        c.style.backgroundImage = miniImage(g.backs?.[i], byId.get(g.id)?.back);
        c.style.transform = `translate(calc(${(i - (k - 1) / 2) * 3} * var(--p)), calc(${Math.round(Math.abs(i - (k - 1) / 2) / 2.5)} * var(--p)))`;
        fan.append(c);
      }
      const label = el('span', 'name');
      label.append(el('span', '', name(seat)));
      const count = el('b', '', g.count);
      count.setAttribute('aria-label', cards(g.count));
      label.append(count);
      if (g.power !== undefined) {
        const i = el('i', g.power ? 'energy' : 'energy no');
        i.style.backgroundImage = markImage('power');
        label.append(i);
      }
      if (g.fool) {
        label.append(foolEl(g.fool));
        attachTip(li, () => foolTip(g.fool));
      }
      const top = el('span', 'top');
      top.append(avatarEl(byId.get(g.id)?.avatar), fan);
      li.append(top, label);
      const badge = g.out && !v.rules.teams ? 'Fuori' : g.called && g.count === 1 ? 'ULTIMA!' : g.linked ? 'Incatenato' : '';
      if (badge) li.append(el('span', 'badge', badge));
      if (g.exposed && v.seat >= 0 && !v.winners && !v.players[v.seat].out) {
        const b = el('button', 'btn red', 'Beccato!');
        b.type = 'button';
        // pointerdown: conta chi tocca per primo.
        b.addEventListener('pointerdown', () => ctx.act({ type: 'catch', seat }));
        b.addEventListener('keydown', (ev) => (ev.key === 'Enter' || ev.key === ' ') && ctx.act({ type: 'catch', seat }));
        li.append(b);
      }
      return li;
    }),
  );
}

// ---------- Mano ----------

const usable = (b) => (handPick ? handPick.has(b.card.id) : b.card.ok);

function makeSlot(c) {
  const b = el('button', 'slot');
  b.type = 'button';
  b.dataset.id = c.id;
  const sway = el('span', 'sway');
  sway.style.animationDelay = `${-Math.random() * 4.5}s`;
  const card = cardEl(c);
  card.style.setProperty('--face', cardImage(c));
  card.style.setProperty('--dim', cardImage(c, true));
  card.style.backgroundImage = '';
  sway.append(card);
  b.append(sway);
  b.card = c;
  draggable(b, { tap, hold: read, release: unread, start: lift, move: aim, drop });
  b.addEventListener('pointerenter', (ev) => {
    if (ev.pointerType !== 'mouse' || dragging()) return;
    sound('hover');
    tipOn(b);
  });
  b.addEventListener('pointerleave', () => hideTip(b));
  return b;
}

const tipOn = (b) => showTip(b, { title: cardName(b.card), text: explain(b.card, shown?.rules, shown?.edition) });

// Dito tenuto fermo: la carta si alza e si legge cosa fa, senza giocarla.
function read(b) {
  b.classList.add('reading');
  tipOn(b);
}
function unread(b) {
  b.classList.remove('reading');
  hideTip(b);
}

// Un tocco gioca subito la carta.
function tap(b) {
  if (usable(b)) return use(b);
  sound('dud');
  animate(b.querySelector('.card'), [{ translate: '-6px 0' }, { translate: '6px 0' }, { translate: '-3px 0' }, { translate: '0 0' }], { duration: 200 });
}

async function use(b, pile) {
  hideTip();
  const sent = handPick ? (api.answer(b.card.id), true) : await api.playCard(b.card, pile);
  if (!sent) letGo(b);
  // Se la mossa viene rifiutata la carta torna comunque in mano.
  else setTimeout(() => b.isConnected && !queue.length && !running && letGo(b), 1500);
}

function letGo(b) {
  b.classList.remove('held');
  b.push = undefined;
  fitHand();
}
export const letGoAll = () => $('hand').querySelectorAll('.held').forEach((b) => b !== dragging() && letGo(b));

let pileRects = []; // misurati quando si alza una carta
const pilesNow = () => (shown?.mini ? [$('mini')] : [...$('piles').children]);

function lift(b) {
  b.classList.remove('reading');
  hideTip();
  pileRects = pilesNow().map(rectOf);
  document.body.classList.add('dragging');
  sound('draw');
  if (usable(b)) pilesNow().forEach((p) => p.classList.add('drop'));
}

function aim(b, x, y) {
  quiet(120);
  const over = targetOf(pileRects, { x, y });
  pilesNow().forEach((p, i) => p.classList.toggle('over', i === over));
}

function drop(b, d) {
  document.body.classList.remove('dragging');
  pilesNow().forEach((p) => p.classList.remove('drop', 'over'));
  if (!b.isConnected) return; // scartata nel frattempo da un'altra carta
  const at = d.cancelled ? -1 : targetOf(pilesNow().map(rectOf), d);
  if (at < 0) {
    reorder(b, d);
    return letGo(b);
  }
  if (!usable(b)) {
    sound('dud');
    popup('Non si può!', rectOf(b), RED);
    return letGo(b);
  }
  // Resta dove è stata lasciata finché la mossa non è confermata, poi parte con lo slancio.
  b.push = { vx: d.vx * 1000, vy: d.vy * 1000 };
  use(b, shown.lit ? at : undefined);
}

// Posata sulla mano: cambia l'ordine delle carte.
function reorder(b, { x, y }) {
  const hand = rectOf($('hand'));
  if (y < hand.top - 30) return;
  const rest = sorted().filter((s) => s !== b);
  const spot = rest.findIndex((s) => center(rectOf(s))[0] > x && rectOf(s).bottom > y);
  rest.splice(spot < 0 ? rest.length : spot, 0, b);
  order = rest.map((s) => s.card.id);
  manual = true;
}

const natural = (a, b) => COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color) || (a.value < b.value ? -1 : a.value > b.value ? 1 : 0);
// Le carte nella posizione scelta; quelle nuove entrano accanto alle loro simili.
function sorted() {
  const slots = [...$('hand').children];
  if (!manual) order = [];
  const known = order.map((id) => slots.find((s) => s.card.id === id)).filter(Boolean);
  for (const s of slots.filter((x) => !known.includes(x)).sort((a, b) => natural(a.card, b.card))) {
    const spot = known.findIndex((k) => natural(k.card, s.card) > 0);
    known.splice(spot < 0 ? known.length : spot, 0, s);
  }
  order = known.map((s) => s.card.id);
  return known;
}

function drawHand(v, fresh) {
  const hand = $('hand');
  const q = v.ask?.waiting.includes(v.seat) ? v.ask : null;
  handPick = q?.kind === 'card' ? new Set(v.hand.map((c) => c.id)) : q?.kind === 'second' ? new Set(v.hand.filter((c) => c.color === q.color).map((c) => c.id)) : null;
  const active = !!handPick || (v.turn === v.seat && !v.winners && !v.ask);
  const old = shown?.side === v.side ? new Map([...hand.children].map((b) => [Number(b.dataset.id), b])) : new Map();
  const added = [];
  const nodes = v.hand.map((c) => {
    let b = old.get(c.id);
    if (!b) added.push((b = makeSlot(c)));
    b.card = c;
    const ok = handPick ? handPick.has(c.id) : c.ok;
    b.classList.toggle('ok', ok);
    b.classList.toggle('no', active && !ok);
    b.setAttribute('aria-label', cardName(c));
    b.setAttribute('aria-disabled', !ok);
    return b;
  });
  // Non si spostano i nodi già presenti: interromperebbe un trascinamento in corso.
  for (const b of [...hand.children]) if (!nodes.includes(b)) {
    hideTip(b);
    b.remove();
  }
  hand.append(...added);
  fitHand();
  if (shown?.side !== v.side && !fresh) return;
  const from = enterFrom ?? rectOf($('deck'));
  enterFrom = null;
  const home = rectOf(hand);
  added.slice(0, 20).forEach((b, i) => {
    const goal = b.style.transform;
    const w = b.offsetWidth, h = b.offsetHeight;
    const start = `translate(${from.x + from.width / 2 - home.x - w / 2}px, ${from.y + from.height / 2 - home.bottom + h / 2}px) rotate(-30deg) scale(.6)`;
    setTimeout(() => sound('draw'), i * 60);
    animate(b, [{ transform: start, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: goal, opacity: 1 }], { duration: 340, delay: i * 60, easing: 'cubic-bezier(.2, .9, .3, 1.15)', fill: 'backwards' });
  });
}

// Ventaglio: le carte si sovrappongono quanto basta; se sono troppe vanno su più file.
// La larghezza la dice il browser quando cambia: chiederla a ogni mossa lo costringe a rifare i conti.
let handWidth = 0;
new ResizeObserver(([e]) => {
  if (Math.abs(e.contentRect.width - handWidth) < 1 || !e.contentRect.width) return;
  handWidth = e.contentRect.width;
  fitHand();
}).observe($('hand'));

export function fitHand() {
  const slots = sorted();
  if (!slots.length) return;
  const w = cardWidth, h = cardHeight;
  const width = (handWidth ||= $('hand').clientWidth);
  const min = w * 0.4;
  const perRow = Math.max(4, Math.floor((width - w) / min) + 1);
  const rows = Math.min(3, Math.ceil(slots.length / perRow));
  const size = Math.ceil(slots.length / rows);
  const lift = h * 0.42;
  const tall = `${h + 26 + (rows - 1) * lift}px`;
  if ($('hand').style.height !== tall) $('hand').style.height = tall;
  slots.forEach((b, i) => {
    b.style.zIndex = i;
    if (b.classList.contains('held')) return; // la sta tenendo il giocatore
    const row = Math.floor(i / size);
    const n = Math.min(size, slots.length - row * size);
    const k = i - row * size;
    const step = n > 1 ? Math.min(w * 0.86, (width - w) / (n - 1)) : 0;
    const off = k - (n - 1) / 2;
    const angle = rows > 1 ? 0 : off * Math.min(3, 26 / n);
    const drop = rows > 1 ? 0 : (off / Math.max(1, n / 2)) ** 2 * 12;
    const place = `translate(${width / 2 - w / 2 + off * step}px, ${drop - 4 - (rows - 1 - row) * lift}px) rotate(${angle}deg)`;
    if (b.style.transform !== place) b.style.transform = place;
  });
}

// ---------- Domande ----------

export const colorOptions = (side) =>
  [...(side ? 'optv' : 'rygb')].map((c) => ({ label: COLOR_NAMES[c], value: c, icon: suitImage(c), face: PALETTE[c].dark }));

export function playerOptions(v, name, self = false) {
  return v.players.flatMap((p, i) => (p.out || (i === v.seat && !self) ? [] : [{ label: `${name(i)} (${p.count})`, value: i }]));
}

const ASK_TITLES = {
  roulette: ['Roulette!', 'Scegli un colore: pescherai finché non lo trovi.'],
  flipcolor: ['Scegli il colore', 'La nuova carta sul tavolo è un jolly.'],
  'spin-choose': ['Scegli un colore', 'Pescherai finché non lo trovi.'],
  'spin-discard': ['Scarta un colore', 'Butti via tutte le carte del colore scelto.'],
  'spin-swap': ['Scambio di mani', 'Con chi scambi le carte?'],
  point: ['Punta il dito!', 'Chi riceve più dita pesca più carte.'],
  gift: ['Regalo!', 'La pila è esplosa: a chi dai le carte?'],
};

async function ask(v, ctx, name) {
  const q = v.ask;
  const asked = q?.waiting.includes(v.seat);
  const key = asked ? `${v.seq}:${q.type}` : null;
  if (!asked) return void (askShown = null);
  if (queue.length) return; // c'è già uno stato più recente da disegnare
  if (askShown?.split(':')[1] === q.type && !$('chooser').hidden) return;
  if (key === askShown) return;
  askShown = key;
  let value;
  if (q.kind === 'card' || q.kind === 'second') {
    $('turn-text').textContent = q.kind === 'card' ? 'Scegli una carta per il compagno' : 'Aggiungi una carta dello stesso colore?';
    return;
  }
  if (q.kind === 'fool') {
    const draft = q.type === 'draft';
    value = await choose({
      title: draft ? 'Scegli il tuo matto' : 'Cambi matto?',
      cancel: false,
      options: q.offers.map((id) => ({ label: FOOLS[id].name + (id === v.players[v.seat].fool ? ' (è il tuo)' : ''), text: FOOLS[id].text, value: id, fool: id })),
    });
  } else if (q.kind === 'color' || q.kind === 'target') {
    const [title, text] = ASK_TITLES[q.type];
    value = await choose({ title, text, cancel: false, options: q.kind === 'color' ? colorOptions(v.side) : playerOptions(v, name) });
  } else {
    const dare = (DARES[v.rules.dares] ?? DARES.family).list[q.dare];
    value = await choose(q.type === 'dare'
      ? { title: 'Obbligo o pesca?', text: dare, cancel: false, options: [{ label: 'Accetto!', value: true, face: '#cf3b37' }, { label: 'Pesco 2', value: false, face: '#1f72c4' }] }
      : { title: `${name(q.victim)} ce l'ha fatta?`, text: dare, cancel: false, options: [{ label: 'Superata', value: true, face: '#2c7d52' }, { label: 'Fallita', value: false, face: '#cf3b37' }] });
  }
  if (value !== null) ctx.answer(value);
}

// Chiede su quale pila giocare.
export function pickPile(piles) {
  if (piles.length === 1) return Promise.resolve(piles[0]);
  pilePick?.(null);
  $('turn-text').textContent = 'Su quale pila?';
  const all = [...$('piles').children];
  all.forEach((p, i) => p.classList.toggle('pick', piles.includes(i)));
  return new Promise((resolve) => {
    pilePick = (value) => {
      pilePick = null;
      all.forEach((p) => p.classList.remove('pick'));
      resolve(value);
    };
  });
}
