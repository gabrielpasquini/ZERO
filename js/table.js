// Il tavolo di gioco: disegna lo stato ricevuto e anima ciò che è successo. Non conosce le regole.
import { CARD_NAMES, DARES, EDITIONS, WHEEL, WHEEL_TEXT } from './editions.js';
import { animate, burst, confetti, mood, pop, popup, shake, wait } from './fx.js';
import { arrowImage, backImage, COLOR_NAMES, drawWheel, markImage, PALETTE, suitImage } from './sprites.js';
import { sound } from './sound.js';
import { $, attachTip, cancelChoice, cardEl, cardName, choose, closeDialog, el, explain, hideTip, openDialog, playerList, show } from './ui.js';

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

export function resetGame() {
  shown = askShown = handPick = pilePick = enterFrom = null;
  queue = [];
  cancelChoice();
  hideTip();
  $('wheel').hidden = true;
  for (const id of ['hand', 'opponents', 'piles', 'log']) $(id).replaceChildren();
}

export function renderGame(state, ctx) {
  queue.push([state, ctx]);
  if (!running) run();
}

async function run() {
  running = true;
  while (queue.length) {
    const [state, ctx] = queue.shift();
    const v = state.game;
    const fresh = !shown || shown.seq > v.seq || shown.edition !== v.edition || shown.players.map((p) => p.id).join() !== v.players.map((p) => p.id).join();
    if (fresh) {
      const rest = queue;
      resetGame();
      queue = rest;
    }
    show('game');
    // Se siamo rimasti indietro si salta alle ultime mosse.
    const live = !fresh && v.seq === shown.seq + 1 && queue.length < 3 && !document.hidden;
    const names = nameOf(state);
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
  const say = (mine, other) => (you ? mine : `${n} ${other}`);
  switch (e.type) {
    case 'play': {
      const wildColor = e.card.color === 'w' && COLOR_NAMES[e.color] ? `, ${COLOR_NAMES[e.color].toLowerCase()}` : '';
      const label = e.flex ? (CARD_NAMES[e.card.alt.value] ?? cardName(e.card)) + ' con energia' : cardName(e.card);
      return `${say('Giochi', 'gioca')} ${label}${wildColor}${e.target !== undefined ? ` su ${name(e.target)}` : ''}`;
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
    case 'dump': return e.n ? `${say('Scarti', 'scarta')} altre ${cards(e.n)}` : '';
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

async function fly(image, from, to, { delay = 0, ms = 300, spin = 0 } = {}) {
  if (!from || !to) return;
  const c = typeof image === 'string' ? el('span', 'card') : cardEl(image);
  if (typeof image === 'string') c.style.backgroundImage = image;
  c.classList.add('fly');
  c.style.opacity = 0;
  document.body.append(c);
  const w = c.offsetWidth, h = c.offsetHeight;
  const at = (r, s, a, dy = 0) => `translate(${r.x + r.width / 2 - w / 2}px, ${r.y + r.height / 2 - h / 2 + dy}px) scale(${s}) rotate(${a}deg)`;
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, width: (from.width + to.width) / 2, height: (from.height + to.height) / 2 };
  const size = Math.min(1, Math.max(0.35, from.height / h));
  await animate(c, [
    { transform: at(from, size, 0), opacity: 1, easing: 'ease-out' },
    { transform: at(mid, 1.15, spin / 2, -40), opacity: 1, easing: 'ease-in' },
    { transform: at(to, to.height < h * 0.8 ? 0.4 : 1, spin), opacity: 1 },
  ], { duration: ms, delay, fill: 'both' });
  c.remove();
}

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
        if (slot) slot.style.visibility = 'hidden';
        await fly(e.card, from, rectOf(goal), { spin: Math.random() * 16 - 8 });
        slot?.remove();
        if (!e.mini) setPile(goal, e.card);
        const special = !/^\d$/.test(e.card.value);
        sound(special ? 'power' : 'play');
        if (special) sound('play');
        pop(goal, special ? 1.25 : 1.12);
        burst(rectOf(goal), e.color, special ? 34 : 12, special ? 2.2 : 1.2);
        if (special) {
          shake($('felt'), 7);
          popup(CARD_NAMES[e.flex ? e.card.alt.value : e.card.value] ?? e.card.value, rectOf(goal), GOLD);
        }
        if (!e.mini && PALETTE[e.color]) mood(e.color);
        await wait(special ? 260 : 60);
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
          fly(backImage(), rectOf($('deck')), at, { delay: i * 70, spin: 120 });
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
          fly(backImage(), seatRect(a), seatRect(b), { delay: i * 60, ms: 420 });
          if (e.type !== 'share') fly(backImage(), seatRect(b), seatRect(a), { delay: i * 60, ms: 420 });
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
          for (let i = 0; i < 3; i++) fly(backImage(), seatRect(s), seatRect(to), { delay: i * 60, ms: 420 });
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
  drawWheel(canvas, WHEEL);
  text.textContent = who === 'Tu' ? 'Giri la ruota…' : `${who} gira la ruota…`;
  box.hidden = false;
  const step = 360 / WHEEL.length;
  const end = 360 * 4 - slot * step;
  for (let i = 0; i < 14; i++) setTimeout(() => sound('tick'), 1900 * (1 - (1 - i / 14) ** 0.45));
  canvas.style.transform = `rotate(${end}deg)`;
  await animate(canvas, [{ transform: 'rotate(0)' }, { transform: `rotate(${end}deg)` }], { duration: 2000, easing: 'cubic-bezier(.12, .7, .2, 1)' });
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

  // Pannello
  const [title, like] = $('banner').children;
  title.textContent = e.name;
  like.textContent = `come ${e.like}`;
  $('banner').style.setProperty('--tint', e.color);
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
  $('dir').style.backgroundImage = arrowImage();
  $('dir').hidden = v.players.length < 3;
  $('dir').classList.toggle('left', v.dir < 0);
  $('dir').setAttribute('aria-label', `Si gioca verso ${v.dir > 0 ? 'destra' : 'sinistra'}`);
  const deck = $('deck');
  if (v.deckBack) deck.style.backgroundImage = cardEl(v.deckBack).style.backgroundImage;
  else deck.style.backgroundImage = backImage();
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
  if (turn.textContent !== label) {
    turn.textContent = label;
    pop(turn, 1.15);
    if (mine || asked) sound('turn');
  }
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

  // Dopo i pulsanti, che in orizzontale restringono lo spazio per la mano.
  drawHand(v, ctx, fresh);

  ask(v, ctx, name);
  if (!mine) {
    pilePick?.(null);
    if (!asked) cancelChoice();
  }
  if ($('menu').open) playerList($('menu-players'), state, ctx);

  if (room.phase === 'end' && v.winners) {
    closeDialog('menu');
    closeDialog('rules');
    const won = v.winners.includes(v.seat);
    $('end-title').textContent = won ? 'Hai vinto!' : v.winners.length > 1 ? `Vincono ${v.winners.map(name).join(' e ')}` : `Vince ${name(v.winners[0])}`;
    playerList($('end-players'), { ...state, room: { ...room, players: [...room.players].sort((a, b) => b.wins - a.wins) } }, { isHost: false });
    $('end-host').hidden = !ctx.isHost;
    $('end-wait').hidden = ctx.isHost;
    openDialog('end');
  } else closeDialog('end');

  if (flipIn) {
    flipIn = false;
    animate($('game'), [{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0)' }], { duration: 300, easing: 'ease-out' });
  }
  shown = v;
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

function drawOpponents({ room, game: v }, name, ctx) {
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const n = v.players.length;
  const seats = Array.from({ length: v.seat < 0 ? n : n - 1 }, (_, i) => (Math.max(v.seat, -1) + 1 + i) % n);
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
      const k = Math.min(g.count, 12);
      for (let i = 0; i < k; i++) {
        const c = el('i');
        c.style.backgroundImage = g.backs ? cardEl(g.backs[i]).style.backgroundImage : backImage();
        c.style.transform = `translateX(${(i - (k - 1) / 2) * 6}px) rotate(${(i - (k - 1) / 2) * 5}deg)`;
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
      li.append(fan, label);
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

function makeSlot(c, ctx) {
  const b = el('button', 'slot');
  b.type = 'button';
  b.dataset.id = c.id;
  const sway = el('span', 'sway');
  sway.style.animationDelay = `${-Math.random() * 4.5}s`;
  sway.append(cardEl(c));
  b.append(sway);
  b.card = c;
  attachTip(b, () => ({ title: cardName(b.card), text: explain(b.card, shown?.rules) }));
  b.addEventListener('click', () => {
    if (handPick) return handPick.has(b.card.id) ? ctx.answer(b.card.id) : shake(b, 4);
    ctx.playCard(b.card);
  });
  b.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--ty', `${((ev.clientX - r.x) / r.width - 0.5) * 26}deg`);
    b.style.setProperty('--tx', `${(0.5 - (ev.clientY - r.y) / r.height) * 20}deg`);
  });
  b.addEventListener('pointerenter', (ev) => ev.pointerType === 'mouse' && sound('hover'));
  return b;
}

function drawHand(v, ctx, fresh) {
  const hand = $('hand');
  const q = v.ask?.waiting.includes(v.seat) ? v.ask : null;
  handPick = q?.kind === 'card' ? new Set(v.hand.map((c) => c.id)) : q?.kind === 'second' ? new Set(v.hand.filter((c) => c.color === q.color).map((c) => c.id)) : null;
  const active = !!handPick || (v.turn === v.seat && !v.winners && !v.ask);
  const old = shown?.side === v.side ? new Map([...hand.children].map((b) => [Number(b.dataset.id), b])) : new Map();
  const sorted = [...v.hand].sort((a, b) => COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color) || a.value.localeCompare(b.value));
  const added = [];
  const nodes = sorted.map((c) => {
    let b = old.get(c.id);
    if (!b) added.push((b = makeSlot(c, ctx)));
    b.card = c;
    b.style.visibility = '';
    const ok = handPick ? handPick.has(c.id) : c.ok;
    b.classList.toggle('ok', ok);
    b.classList.toggle('no', active && !ok);
    b.setAttribute('aria-label', cardName(c));
    b.setAttribute('aria-disabled', !ok);
    return b;
  });
  // Tocca il DOM solo se serve, per non perdere un tocco in corso.
  const same = nodes.length === hand.children.length && nodes.every((b, i) => b === hand.children[i]);
  if (!same) hand.replaceChildren(...nodes);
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
export function fitHand() {
  const slots = [...$('hand').children];
  if (!slots.length) return;
  const w = slots[0].offsetWidth, h = slots[0].offsetHeight;
  const width = $('hand').clientWidth;
  const min = w * 0.4;
  const perRow = Math.max(4, Math.floor((width - w) / min) + 1);
  const rows = Math.min(3, Math.ceil(slots.length / perRow));
  const size = Math.ceil(slots.length / rows);
  const lift = h * 0.42;
  $('hand').style.height = `${h + 26 + (rows - 1) * lift}px`;
  slots.forEach((b, i) => {
    const row = Math.floor(i / size);
    const n = Math.min(size, slots.length - row * size);
    const k = i - row * size;
    const step = n > 1 ? Math.min(w * 0.86, (width - w) / (n - 1)) : 0;
    const off = k - (n - 1) / 2;
    const angle = rows > 1 ? 0 : off * Math.min(3, 26 / n);
    const drop = rows > 1 ? 0 : (off / Math.max(1, n / 2)) ** 2 * 12;
    b.style.transform = `translate(${width / 2 - w / 2 + off * step}px, ${drop - 4 - (rows - 1 - row) * lift}px) rotate(${angle}deg)`;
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
    $('turn').textContent = q.kind === 'card' ? 'Scegli una carta per il compagno' : 'Aggiungi una carta dello stesso colore?';
    return;
  }
  if (q.kind === 'color' || q.kind === 'target') {
    const [title, text] = ASK_TITLES[q.type];
    value = await choose({ title, text, cancel: false, options: q.kind === 'color' ? colorOptions(v.side) : playerOptions(v, name) });
  } else {
    const dare = (DARES[v.rules.dares] ?? DARES.family).list[q.dare];
    value = await choose(q.type === 'dare'
      ? { title: 'Obbligo o pesca?', text: dare, cancel: false, options: [{ label: 'Accetto!', value: true, face: 'var(--red)' }, { label: 'Pesco 2', value: false, face: 'var(--blue)' }] }
      : { title: `${name(q.victim)} ce l'ha fatta?`, text: dare, cancel: false, options: [{ label: 'Superata', value: true, face: '#2c7d52' }, { label: 'Fallita', value: false, face: 'var(--red)' }] });
  }
  if (value !== null) ctx.answer(value);
}

// Chiede su quale pila giocare.
export function pickPile(piles) {
  if (piles.length === 1) return Promise.resolve(piles[0]);
  pilePick?.(null);
  $('turn').textContent = 'Su quale pila?';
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
