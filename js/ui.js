// Disegna lo stato ricevuto dalla stanza. Non conosce le regole: mostra e chiede.
import { arrowImage, backImage, cardImage, COLOR_NAMES, drawLogo, drawQr, suitImage, tileImage } from './sprites.js';
import { sound } from './sound.js';
import qrcode from '../vendor/qrcode.mjs';

export const $ = (id) => document.getElementById(id);
const VALUE_NAMES = { skip: 'Salta', rev: 'Cambio giro', wild: 'Jolly' };
const COLOR_ORDER = 'rygbw';

const cardName = (c) => `${VALUE_NAMES[c.value] ?? c.value}${c.color === 'w' ? '' : ' ' + COLOR_NAMES[c.color].toLowerCase()}`;
const plural = (n) => (n === 1 ? '1 carta' : `${n} carte`);

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function initUi() {
  document.body.style.backgroundImage = tileImage();
  document.querySelectorAll('.logo').forEach(drawLogo);
  $('deck').style.backgroundImage = backImage();
  $('dir').style.backgroundImage = arrowImage();
  const rules = [
    [{ color: 'b', value: 'skip' }, 'Salta: il prossimo giocatore perde il turno.'],
    [{ color: 'g', value: 'rev' }, 'Cambio giro: si gira nel verso opposto. In due vale come Salta.'],
    [{ color: 'r', value: '+2' }, 'Il prossimo pesca 2 carte e perde il turno.'],
    [{ color: 'w', value: 'wild' }, 'Jolly: si gioca sempre e scegli il colore.'],
    [{ color: 'w', value: '+4' }, 'Scegli il colore e il prossimo pesca 4 carte. Vale solo se non hai carte del colore in gioco.'],
  ];
  for (const [card, text] of rules) {
    const dt = el('dt', 'card');
    dt.style.backgroundImage = cardImage(card);
    $('rules-cards').append(dt, el('dd', '', text));
  }
}

export function show(screen) {
  for (const id of ['home', 'room', 'game']) $(id).hidden = id !== screen;
}

export function busy(text) {
  $('busy').hidden = !text;
  $('busy').firstElementChild.textContent = text ?? '';
}

let toastTimer;
export function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

const closeDialog = (id) => $(id).open && $(id).close();
const openDialog = (id) => $(id).open || $(id).showModal();

export function closeDialogs() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
}

function playerList(list, { room, you }, { isHost, kick }) {
  list.replaceChildren(
    ...room.players.map((p) => {
      const li = el('li');
      const who = el('span', 'who', p.name + ' ');
      const tag = p.id === you ? 'tu' : p.bot ? 'computer' : !p.on ? 'non collegato' : p.host ? 'ha creato la stanza' : '';
      if (tag) who.append(el('small', '', `(${tag})`));
      li.append(who);
      if (p.wins) li.append(el('small', '', p.wins === 1 ? '1 vittoria' : `${p.wins} vittorie`));
      if (isHost && !p.host) {
        const b = el('button', 'btn kick', 'Togli');
        b.setAttribute('aria-label', `Togli ${p.name}`);
        b.addEventListener('click', () => kick(p.id));
        li.append(b);
      }
      return li;
    }),
  );
}

let qrFor;
export function inviteUrl(code) {
  return `${location.origin}${location.pathname}#${code}`;
}

export function renderRoom(state, ctx) {
  const { room } = state;
  show('room');
  closeDialog('end');
  closeDialog('menu');
  closeDialog('picker');
  $('room-code').textContent = room.code;
  if (qrFor !== room.code) {
    qrFor = room.code;
    const qr = qrcode(0, 'M');
    qr.addData(inviteUrl(room.code));
    qr.make();
    drawQr($('qr'), qr);
  }
  $('room-count').textContent = `${room.players.length}/8`;
  playerList($('room-players'), state, ctx);
  $('host-tools').hidden = !ctx.isHost;
  $('stack').checked = room.opts.stack;
  $('add-bot').disabled = room.players.length >= 8;
  $('start').disabled = room.players.length < 2;
  $('room-wait').textContent = !ctx.isHost
    ? 'Aspetta che chi ha creato la stanza inizi la partita.'
    : room.players.length < 2
      ? 'Servono almeno 2 giocatori.'
      : '';
}

// ---------- Partita ----------

let last = null; // ultimo stato disegnato, per capire cosa animare

export function resetGame() {
  last = null;
  $('hand').replaceChildren();
  $('opponents').replaceChildren();
}

function describe(e, name) {
  const n = name(e.seat);
  const you = n === 'Tu';
  switch (e.type) {
    case 'play': {
      const chosen = e.card.color === 'w' ? ` e ${you ? 'scegli' : 'sceglie'} ${COLOR_NAMES[e.color].toLowerCase()}` : '';
      return `${you ? 'Giochi' : n + ' gioca'} ${cardName(e.card)}${chosen}`;
    }
    case 'draw': return `${you ? 'Peschi' : n + ' pesca'} ${plural(e.n)}`;
    case 'pass': return you ? 'Passi' : `${n} passa`;
    case 'skip': return you ? 'Salti il turno' : `${n} salta il turno`;
    case 'rev': return 'Si cambia giro';
    case 'call': return you ? 'Hai chiamato ULTIMA!' : `${n}: ULTIMA!`;
    case 'catch': return `${you ? 'Beccato! Peschi' : n + ' beccato! Pesca'} ${plural(e.n)}`;
    default: return '';
  }
}

function fly(image, from, to, delay = 0) {
  if (!from || !to || matchMedia('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();
  const c = el('div', 'card fly');
  c.style.backgroundImage = image;
  document.body.append(c);
  const at = (r) => `translate(${r.x + r.width / 2 - c.offsetWidth / 2}px, ${r.y + r.height / 2 - c.offsetHeight / 2}px)`;
  const anim = c.animate([{ transform: at(from) }, { transform: at(to) }], { duration: 260, delay, easing: 'steps(9)', fill: 'both' });
  // Se la scheda è in secondo piano l'animazione può non finire: non bloccare il gioco.
  return Promise.race([anim.finished, new Promise((r) => setTimeout(r, 400 + delay))]).then(() => c.remove());
}

const seatRect = (view, seat) =>
  (seat === view.seat ? $('hand') : document.querySelector(`.opp[data-seat="${seat}"]`))?.getBoundingClientRect();

export function renderGame(state, ctx) {
  const { room, game: v } = state;
  const byId = new Map(room.players.map((p) => [p.id, p]));
  const name = (seat) => (seat === v.seat ? 'Tu' : (byId.get(v.players[seat]?.id)?.name ?? '?'));
  const fresh = !last || last.seq > v.seq || last.players[0].id !== v.players[0].id;
  const events = fresh || last.seq === v.seq ? [] : v.events;
  const played = events.find((e) => e.type === 'play');
  const from = played && ($('hand').querySelector(`[data-id="${played.card.id}"]`) ?? null)?.getBoundingClientRect();
  if (fresh) resetGame();
  show('game');
  closeDialog('rules');

  renderOpponents(state, name, byId, ctx);
  renderHand(v, ctx);

  // Tavolo
  const mine = v.turn === v.seat && v.winner === null;
  const canDraw = mine && v.drawn === null;
  const topEl = $('top');
  const setTop = () => {
    topEl.style.backgroundImage = cardImage(v.top);
    topEl.setAttribute('aria-label', `Sul tavolo: ${cardName(v.top)}`);
  };
  if (played) {
    topEl.previousElementSibling.style.backgroundImage = topEl.style.backgroundImage;
    topEl.style.visibility = 'hidden';
    setTop();
    fly(cardImage(played.card), from ?? seatRect(v, played.seat), $('discard').getBoundingClientRect()).then(() => (topEl.style.visibility = ''));
  } else setTop();
  for (const e of events) {
    if (e.type !== 'draw' && e.type !== 'catch') continue;
    for (let i = 0; i < e.n; i++) fly(backImage(), $('deck').getBoundingClientRect(), seatRect(v, e.seat), i * 90);
  }
  $('color').firstElementChild.style.backgroundImage = suitImage(v.color);
  $('color').querySelector('span').textContent = COLOR_NAMES[v.color];
  // La freccia segue la fila degli avversari in alto.
  $('dir').hidden = v.players.length < 3;
  $('dir').classList.toggle('left', v.dir < 0);
  $('dir').setAttribute('aria-label', `Si gioca verso ${v.dir > 0 ? 'destra' : 'sinistra'}`);
  $('deck').disabled = !canDraw;
  $('deck').classList.toggle('hint', canDraw && !v.hand.some((c) => c.ok));

  // Messaggi e pulsanti
  const turn = $('turn');
  turn.classList.toggle('mine', mine);
  turn.textContent = v.seat < 0 ? 'Entri alla prossima partita' : mine ? 'Tocca a te' : `Tocca a ${name(v.turn)}`;
  const text = events.map((e) => describe(e, name)).filter(Boolean).join('. ');
  if (text || fresh) $('event').textContent = text;

  const draw = $('draw');
  draw.hidden = !mine;
  draw.textContent = v.drawn !== null ? 'Passa' : v.pending ? `Pesca ${v.pending}` : 'Pesca';
  const me = v.players[v.seat];
  $('call').hidden = !me || me.called || v.winner !== null || !(me.count === 1 || (me.count === 2 && mine && v.hand.some((c) => c.ok)));

  // Suoni
  const kinds = events.map((e) => e.type);
  if (kinds.includes('win')) sound('win');
  else if (kinds.includes('catch') || events.some((e) => e.type === 'draw' && e.penalty && e.seat === v.seat)) sound('bad');
  else if (kinds.includes('call')) sound('call');
  else if (mine && (fresh || last.turn !== v.seat)) sound('turn');
  else if (kinds.includes('play')) sound('play');
  else if (kinds.includes('draw')) sound('draw');

  if (!mine) closeDialog('picker');
  if ($('menu').open) renderMenu(state, ctx);
  if (room.phase === 'end') {
    closeDialog('menu');
    $('end-title').textContent = v.winner === v.seat ? 'Hai vinto!' : `Vince ${name(v.winner)}`;
    playerList($('end-players'), { ...state, room: { ...room, players: [...room.players].sort((a, b) => b.wins - a.wins) } }, { isHost: false });
    $('end-host').hidden = !ctx.isHost;
    $('end-wait').hidden = ctx.isHost;
    openDialog('end');
  } else closeDialog('end');
  last = v;
}

function renderOpponents(state, name, byId, ctx) {
  const { game: v } = state;
  const n = v.players.length;
  const seats = Array.from({ length: v.seat < 0 ? n : n - 1 }, (_, i) => (Math.max(v.seat, -1) + 1 + i) % n);
  $('opponents').classList.toggle('many', seats.length > 4);
  $('opponents').replaceChildren(
    ...seats.map((seat) => {
      const g = v.players[seat];
      const p = byId.get(g.id);
      const li = el('li', 'opp');
      li.dataset.seat = seat;
      li.classList.toggle('turn', v.turn === seat);
      li.classList.toggle('off', !p?.on);
      li.append(el('span', 'name', name(seat)));
      const count = el('span', 'count', g.count);
      count.setAttribute('aria-label', plural(g.count));
      const icon = el('i');
      icon.style.backgroundImage = backImage();
      count.prepend(icon);
      li.append(count);
      if (g.called && g.count === 1) li.append(el('span', 'badge', 'ULTIMA!'));
      if (g.exposed && v.seat >= 0 && v.winner === null) {
        const b = el('button', 'btn main', 'Beccato!');
        // pointerdown: conta chi tocca per primo.
        b.addEventListener('pointerdown', () => ctx.act({ type: 'catch', seat }));
        b.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && ctx.act({ type: 'catch', seat }));
        li.append(b);
      }
      return li;
    }),
  );
}

function renderHand(v, ctx) {
  const hand = $('hand');
  hand.classList.toggle('mine', v.turn === v.seat && v.winner === null);
  const old = new Map([...hand.children].map((b) => [Number(b.dataset.id), b]));
  const cards = [...v.hand].sort(
    (a, b) => COLOR_ORDER.indexOf(a.color) - COLOR_ORDER.indexOf(b.color) || a.value.localeCompare(b.value),
  );
  const nodes = cards.map((c) => {
    let b = old.get(c.id);
    if (!b) {
      b = el('button', 'card');
      b.type = 'button';
      b.dataset.id = c.id;
      b.style.backgroundImage = cardImage(c);
      b.setAttribute('aria-label', cardName(c));
      b.addEventListener('click', () => ctx.playCard(c));
    }
    b.classList.toggle('ok', c.ok);
    b.setAttribute('aria-disabled', !c.ok);
    return b;
  });
  // Tocca il DOM solo se serve, per non perdere un tocco in corso.
  const same = nodes.length === hand.children.length && nodes.every((b, i) => b === hand.children[i]);
  if (!same) hand.replaceChildren(...nodes);
  fitHand();
  const drawn = v.drawn !== null && nodes.find((b) => Number(b.dataset.id) === v.drawn);
  if (drawn) drawn.scrollIntoView({ inline: 'center', block: 'nearest' });
}

// Sovrappone le carte quanto basta, lasciando sempre visibili numero e seme.
export function fitHand() {
  const hand = $('hand');
  const n = hand.children.length;
  if (n < 2) return;
  const w = hand.children[0].offsetWidth;
  const free = (hand.clientWidth - 32 - w) / (n - 1) - w;
  hand.style.setProperty('--overlap', `${Math.max(-w * 0.58, Math.min(4, Math.floor(free)))}px`);
}

export function pickColor() {
  const dialog = $('picker');
  return new Promise((resolve) => {
    dialog.querySelector('.colors').replaceChildren(
      ...Object.entries(COLOR_NAMES).map(([color, label]) => {
        const b = el('button', 'btn', label);
        const i = el('i', 'suit');
        i.style.backgroundImage = suitImage(color);
        b.prepend(i);
        b.addEventListener('click', () => {
          resolve(color);
          dialog.close();
        });
        return b;
      }),
    );
    dialog.addEventListener('close', () => resolve(null), { once: true });
    dialog.showModal();
  });
}

export function renderMenu(state, ctx) {
  $('menu-code').textContent = state.room.code;
  playerList($('menu-players'), state, ctx);
}
