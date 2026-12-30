// Schermate fuori dalla partita, finestre e pezzi comuni dell'interfaccia.
import { CARD_NAMES, cardText, DARES, EDITIONS, FOOLS, OPTIONS, OPTION_TEXT } from './editions.js';
import { CUPS, TIMES } from './room.js';
import { calm, mood, startBackground, startParticles } from './fx.js';
import { avatarImage, backImage, cardImage, COLOR_NAMES, drawLogo, drawQr, foolCard, foolImage, frameImage, homeImage, reactionImage } from './sprites.js';
import { AVATARS, BACKS, REACTIONS } from './looks.js';
import { favourite, goalOf, GOALS, profile, setLook, unlocked } from './profile.js';
import { MAX_PLAYERS } from './engine.js';

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function cardEl(card, tag = 'span') {
  const e = el(tag, card.color === 'w' ? 'card wild' : 'card');
  e.style.backgroundImage = cardImage(card);
  return e;
}

export function avatarEl(name, tag = 'i') {
  const e = el(tag, 'avatar');
  e.style.backgroundImage = avatarImage(name);
  return e;
}

export function foolEl(name, { card = false, tag = 'i' } = {}) {
  const e = el(tag, card ? 'card' : 'fool');
  e.style.backgroundImage = (card ? foolCard : foolImage)(name, FOOLS[name].color);
  return e;
}
export const likeText = (e) => (e.like ? `like ${e.like}` : 'only in ZERO');

export const cardName = (c) => `${c.color === 'w' ? '' : COLOR_NAMES[c.color] + ' '}${CARD_NAMES[c.value] ?? c.value}`;

// Spiegazione completa di una carta: nome, effetto, segni particolari.
export function explain(card, rules = {}, edition) {
  const says = (value) => cardText(edition, value);
  const lines = [];
  const active = !/^[07]$/.test(card.value) || rules.sevenZero;
  if (says(card.value) && active) lines.push(says(card.value));
  if (card.mark === 'spin') lines.push('It spins the wheel.');
  if (card.mark === 'power') lines.push('It turns your energy back on.');
  if (card.mark === 'pass') lines.push('You and your partner trade a card.');
  if (card.alt) {
    lines.push(card.alt.color !== card.color
      ? `With energy it also counts as ${COLOR_NAMES[card.alt.color].toLowerCase()}.`
      : `With energy: ${CARD_NAMES[card.alt.value]}. ${says(card.alt.value)}`);
  }
  return lines.join(' ');
}

// Misure dei pixel disegnati, arrotondate ai pixel veri dello schermo: così i bordi restano netti.
export let cardWidth = 76;
export let cardHeight = 112;
export function fitPixels() {
  const dpr = devicePixelRatio || 1;
  const snap = (v) => Math.max(1, Math.round(v * dpr)) / dpr;
  const large = innerWidth >= 900 && innerHeight >= 700;
  const root = document.documentElement.style;
  root.setProperty('--u', `${snap(1.5)}px`);
  root.setProperty('--t', `${snap(large ? 3 : 2)}px`);
  const p = snap(large ? 3 : 2);
  root.setProperty('--p', `${p}px`);
  [cardWidth, cardHeight] = [38 * p, 56 * p];
}

const PANEL = '#2c3d43', WELL = '#1b282d', EDGE = '#8fa3a6';
const FRAMES = {
  panel: [PANEL, { edge: EDGE }], well: [WELL], chosen: ['#3a4d2f', { edge: '#fccb52' }], mate: [WELL, { edge: '#6bb8ff' }], turn: ['#b9560f'],
  gold: ['#fccb52', { raised: true }], blue: ['#1f72c4', { raised: true }], red: ['#cf3b37', { raised: true }],
  orange: ['#b9560f', { raised: true }], dark: ['#47595f', { raised: true }], off: ['#3b4a50', { raised: true }],
};

export function initUi() {
  document.documentElement.style.setProperty('--home', homeImage());
  fitPixels();
  for (const [name, args] of Object.entries(FRAMES)) document.documentElement.style.setProperty(`--f-${name}`, frameImage(...args));
  startParticles($('fx'));
  document.querySelectorAll('.logo').forEach(drawLogo);
  // Prima compare la pagina, poi il contorno, un pezzo alla volta.
  requestAnimationFrame(() => setTimeout(() => {
    startBackground($('bg'));
    setTimeout(drawFan);
  }));
}

function drawFan() {
  const fan = Object.values(EDITIONS).map((e) => e.cover).filter((_, i) => i % 2 === 0).slice(0, 5);
  $('fan').append(...fan.map((c, i) => {
    const e = cardEl(c);
    e.style.transform = `translate(${(i - 2) * 42}%, ${Math.abs(i - 2) ** 2 * 5}px) rotate(${(i - 2) * 9}deg)`;
    e.style.animationDelay = `${-i * 0.7}s`;
    return e;
  }));
}

export function show(screen) {
  for (const id of ['home', 'room', 'game']) $(id).hidden = id !== screen;
  if (screen !== 'game') mood('menu');
}

export function busy(text) {
  $('busy').hidden = !text;
  $('busy').firstElementChild.textContent = text ?? '';
}

let toastTimer;
export function toast(text, ms = 3500) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms);
}

export const closeDialog = (id) => $(id).open && $(id).close();
export function openDialog(id) {
  const d = $(id);
  if (d.open) return;
  d.showModal();
  d.scrollTop = 0; // il primo pulsante prende il fuoco e farebbe scorrere in fondo
}
export function closeDialogs() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
}

const howList = (points) => points.map(([title, text]) => {
  const li = el('li');
  li.append(el('b', '', title), text);
  return li;
});

// onlyCards: nella stanza le particolarità della versione si leggono già nella pagina.
export function showRules(edition, rules, onlyCards = false) {
  const e = EDITIONS[edition];
  $('rules-title').textContent = e.name;
  $('rules-text').textContent = e.text;
  $('rules-text').hidden = $('rules-how').hidden = onlyCards;
  $('rules-how').replaceChildren(...howList(e.how));
  const extra = e.options.filter((o) => OPTIONS[o] && rules?.[o]).map((o) => [OPTIONS[o], OPTION_TEXT[o]]);
  $('rules-extra').hidden = !extra.length;
  $('rules-extra').lastElementChild.replaceChildren(...howList(extra));
  $('rules-time').hidden = !rules?.time;
  $('rules-time').replaceChildren(el('b', '', 'The timer. '), `You have ${rules?.time} seconds for each move. If time runs out, you draw and your turn ends.`);
  $('rules-base').hidden = edition === 'classic' || edition === 'allwild';
  const fools = e.fixed?.fools ? Object.entries(FOOLS).map(([id, f]) => ({ fool: id, label: f.name, text: f.text })) : [];
  $('rules-cards').replaceChildren(...[...sampleCards(edition), ...fools].flatMap((c) => {
    const dt = el('dt');
    dt.append(c.fool ? foolEl(c.fool, { card: true }) : cardEl(c));
    const dd = el('dd');
    dd.append(el('b', '', c.label + '. '), c.text);
    return [dt, dd];
  }));
  openDialog('rules');
}

// Una carta d'esempio per ogni regola particolare della versione.
function sampleCards(edition) {
  const e = EDITIONS[edition];
  const all = [...e.deck(), ...(e.dark?.() ?? [])];
  return e.rules.map((v) => {
    const card = all.find((c) => c.value === v && !c.alt) ?? all.find((c) => c.alt?.value === v) ?? all.find((c) => c.mark === v) ?? all.find((c) => c.value === v);
    const label = v === 'pass' ? 'Trade a Card' : (CARD_NAMES[v] ?? v);
    return { ...card, label, text: cardText(edition, v) };
  });
}

// ---------- Stanza ----------

// Punti nel torneo in corso.
export const cupPoints = (room, p) => room.cup?.points[p.id] ?? 0;

export function playerList(list, { room, you }, { isHost, kick }) {
  const teams = EDITIONS[room.opts.edition].players === 4 && room.phase !== 'end';
  list.replaceChildren(
    ...room.players.map((p, i) => {
      const li = el('li');
      if (teams) li.append(el('span', `tag ${i % 2 ? 'b' : 'a'}`, i % 2 ? 'B' : 'A'));
      li.append(avatarEl(p.avatar));
      const who = el('span', 'who', p.name + ' ');
      const tag = p.id === you ? 'you' : p.bot ? 'bot' : !p.on ? 'offline' : p.host ? 'host' : '';
      if (tag) who.append(el('small', '', `(${tag})`));
      li.append(who);
      if (room.cup) {
        const gain = room.phase === 'end' && room.cup.last[p.id];
        if (gain) li.append(el('b', '', `+${gain}`));
        li.append(el('small', '', `${cupPoints(room, p)} points`));
      } else if (p.wins) li.append(el('small', '', p.wins === 1 ? '1 win' : `${p.wins} wins`));
      if (isHost && !p.host) {
        const b = el('button', 'btn dark kick', 'Remove');
        b.setAttribute('aria-label', `Remove ${p.name}`);
        b.addEventListener('click', () => kick(p.id));
        li.append(b);
      }
      return li;
    }),
  );
}

let qrFor;
// width: larghezza a cui avvicinarsi, con quadretti di pixel interi così la fotocamera legge meglio.
export async function makeQr(canvas, text, level, width) {
  const { default: qrcode } = await import('../vendor/qrcode.mjs');
  const qr = qrcode(0, level);
  qr.addData(text);
  qr.make();
  drawQr(canvas, qr);
  const dpr = devicePixelRatio || 1;
  if (width) canvas.style.width = `${Math.floor((width * dpr) / canvas.width) * canvas.width / dpr}px`;
}
export const inviteUrl = (code) => `${location.origin}${location.pathname}#${code}`;

export function renderRoom(state, ctx) {
  const { room } = state;
  show('room');
  closeDialog('end');
  closeDialog('menu');
  $('room-code').textContent = room.code;
  $('room-code').hidden = $('qr').hidden = $('share').hidden = room.offline;
  $('invite-text').textContent = !room.offline ? 'Scan the QR code with another phone, or open the site and enter the code.'
    : ctx.isHost ? 'Offline room. Add your friends one at a time: you scan each other\'s QR code.' : 'Offline room. Stay on the same Wi-Fi or hotspot as the host.';
  $('add-local').hidden = !ctx.isHost;
  $('add-local').textContent = room.offline ? 'Add a player' : 'Add a player without Internet';
  $('add-local').className = `btn ${room.offline ? 'blue' : 'dark'}`;
  if (qrFor !== room.code && !room.offline) {
    qrFor = room.code;
    makeQr($('qr'), inviteUrl(room.code), 'M').catch(() => { qrFor = null; });
  }
  $('room-count').textContent = `${room.players.length}/${EDITIONS[room.opts.edition].players ?? MAX_PLAYERS}`;
  playerList($('room-players'), state, ctx);
  renderEditions(room.opts, ctx);
  prepare(room.opts.edition);
  $('host-tools').hidden = !ctx.isHost;
  $('add-bot').disabled = room.players.length >= MAX_PLAYERS;
  $('start').disabled = !!room.problem;
  $('times').lastElementChild.replaceChildren(...TIMES.map((s) => {
    const b = el('button', 'btn dark', s ? `${s}s` : 'None');
    b.type = 'button';
    b.setAttribute('aria-pressed', room.opts.time === s);
    b.disabled = !ctx.isHost;
    b.addEventListener('click', () => ctx.setOptions({ time: s }));
    return b;
  }));
  $('cups').lastElementChild.textContent = room.opts.games === 1
    ? 'Single game: the first to run out of cards wins.'
    : `${room.opts.games} games in a row. The winner scores the cards left in the other hands: numbers at face value, action cards 20, wilds 50.`;
  $('cups').children[1].replaceChildren(...CUPS.map((n) => {
    const b = el('button', 'btn dark', n === 1 ? 'No' : String(n));
    b.type = 'button';
    if (n > 1) b.setAttribute('aria-label', `${n} games`);
    b.setAttribute('aria-pressed', room.opts.games === n);
    b.disabled = !ctx.isHost;
    b.addEventListener('click', () => ctx.setOptions({ games: n }));
    return b;
  }));
  $('room-wait').textContent = room.problem ?? (ctx.isHost ? '' : 'Wait for the host to start the game.');
}

// Disegna le carte della versione nei momenti liberi, così all'inizio della partita sono già pronte.
let preparing;
export function prepare(edition) {
  if (preparing === edition) return;
  preparing = edition;
  const e = EDITIONS[edition];
  const seen = new Set();
  const todo = [...e.deck(), ...(e.dark?.() ?? [])].filter((c) => {
    const key = JSON.stringify(c);
    return !seen.has(key) && seen.add(key);
  }).flatMap((c) => [[c, true], [c, false]]);
  const idle = window.requestIdleCallback ?? ((fn) => setTimeout(() => fn({ timeRemaining: () => 0 }), 30));
  const step = (time) => {
    if (preparing !== edition) return;
    do cardImage(...todo.pop());
    while (todo.length && time.timeRemaining() > 5);
    if (todo.length) idle(step);
  };
  idle(step);
}

// Dopo un cambio di colori le carte vanno ridisegnate.
export function repaint() {
  preparing = drawnOptions = null;
  $('fan').replaceChildren();
  drawFan();
}

let drawnOptions;
function renderEditions(opts, ctx) {
  const key = JSON.stringify([opts, ctx.isHost]);
  if (key === drawnOptions) return;
  drawnOptions = key;
  const focused = document.activeElement?.dataset?.edition;
  $('editions').replaceChildren(
    ...Object.entries(EDITIONS).map(([id, e]) => {
      const b = el('button', 'edition');
      b.type = 'button';
      b.dataset.edition = id;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', id === opts.edition);
      b.disabled = !ctx.isHost && id !== opts.edition;
      b.append(cardEl(e.cover), el('span', '', e.name));
      b.addEventListener('click', () => ctx.setOptions({ edition: id }));
      return b;
    }),
  );
  if (focused) $('editions').querySelector(`[data-edition="${focused}"]`)?.focus();

  const e = EDITIONS[opts.edition];
  $('edition-name').replaceChildren(e.name + ' ', el('small', '', likeText(e)));
  $('edition-text').textContent = e.text;
  $('to-edition').textContent = `Version: ${e.name}`;
  $('edition-how').replaceChildren(...howList(e.how));
  $('edition-cards').replaceChildren(...sampleCards(opts.edition).map((c) => {
    const b = cardEl(c, 'button');
    b.type = 'button';
    b.setAttribute('aria-label', `${c.label}: ${c.text}`);
    attachTip(b, () => ({ title: c.label, text: c.text }));
    return b;
  }));
  const box = $('edition-options');
  box.replaceChildren();
  for (const o of e.options) {
    if (o === 'dares') {
      const seg = el('div', 'segments');
      for (const [id, d] of Object.entries(DARES)) {
        const b = el('button', 'btn dark', d.name);
        b.type = 'button';
        b.setAttribute('aria-pressed', opts.dares === id);
        b.disabled = !ctx.isHost;
        b.addEventListener('click', () => ctx.setOptions({ dares: id }));
        seg.append(b);
      }
      box.append(seg);
      continue;
    }
    const label = el('label', 'check');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = !!opts[o];
    input.disabled = !ctx.isHost;
    input.addEventListener('change', () => ctx.setOptions({ [o]: input.checked }));
    const words = el('span', '', OPTIONS[o]);
    words.append(el('small', '', OPTION_TEXT[o]));
    label.append(input, words);
    box.append(label);
  }
}

// Podio del torneo: salgono il terzo, il secondo e poi il primo.
export function renderPodium({ room }) {
  const box = $('podium');
  box.hidden = !room.cup?.over;
  if (box.hidden) return;
  const top = [...room.players].sort((a, b) => cupPoints(room, b) - cupPoints(room, a)).slice(0, 3);
  // A pari punti si sta sullo stesso gradino.
  const place = (p) => top.findIndex((x) => cupPoints(room, x) === cupPoints(room, p));
  box.replaceChildren(...[top[1], top[0], top[2]].filter(Boolean).map((p) => {
    const e = el('div', `step s${place(p) + 1}`);
    const block = el('div', 'block');
    block.append(el('b', '', place(p) + 1));
    e.append(avatarEl(p.avatar), el('span', '', p.name), block);
    return e;
  }));
}

// ---------- Personaggio, traguardi, reazioni ----------

// changed: chiamata quando l'aspetto cambia.
export function renderLook(changed) {
  $('my-look').style.backgroundImage = avatarImage(profile.avatar);
  const tell = (text) => ($('look-text').textContent = text);
  const fill = (box, kind, all, image) => box.replaceChildren(...Object.entries(all).filter(([, x]) => !x.soon).map(([id, { name }]) => {
    const open = unlocked(kind, id);
    const b = el('button', kind === 'avatar' ? 'avatar' : 'card');
    b.type = 'button';
    b.style.backgroundImage = image(id);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', profile[kind] === id);
    b.setAttribute('aria-label', open ? name : `${name}, locked`);
    b.classList.toggle('locked', !open);
    b.addEventListener('click', () => {
      if (!open) {
        const goal = goalOf(kind, id)[1];
        return tell(`${name}: ${goal.text[0].toLowerCase()}${goal.text.slice(1)} to unlock it (${Math.min(goal.goal, goal.now(profile.stats))}/${goal.goal}).`);
      }
      setLook(kind, id);
      renderLook(changed);
      tell(`${name}: selected!`);
      box.children[Object.keys(all).indexOf(id)].focus();
      changed();
    });
    return b;
  }));
  fill($('look-avatars'), 'avatar', AVATARS, avatarImage);
  fill($('look-backs'), 'back', BACKS, backImage);
  tell('The dark ones are unlocked with achievements. Tap them to see how.');
}

export function renderStats() {
  const s = profile.stats;
  const [top] = Object.entries(s.byCard).sort(([, a], [, b]) => b - a)[0] ?? [];
  const rows = [
    ['Games', s.games], ['Wins', s.games ? `${s.wins} (${Math.round((s.wins / s.games) * 100)}%)` : 0],
    ['Win streak', s.streak], ['Best streak', s.best],
    ['Cards played', s.cards], ['Cards drawn', s.drawn],
    ['Most played card', top === undefined ? '-' : (CARD_NAMES[top] ?? top)], ['Favorite version', favourite() ?? '-'],
  ];
  $('stats-numbers').replaceChildren(...rows.map(([label, value]) => {
    const div = el('div');
    div.append(el('dt', '', label), el('dd', '', value));
    return div;
  }));
  $('stats-goals').replaceChildren(...Object.entries(GOALS).map(([id, g]) => {
    const done = profile.done.includes(id);
    const li = el('li', done ? 'done' : '');
    const prize = g.avatar ? avatarEl(g.avatar) : el('i', 'card');
    if (g.back) prize.style.backgroundImage = backImage(g.back);
    const now = Math.min(g.goal, g.now(s));
    const words = el('span');
    words.append(el('b', '', g.name), el('span', '', g.text));
    const bar = el('span', 'bar');
    bar.append(el('i'));
    bar.firstChild.style.width = `${(done ? 1 : now / g.goal) * 100}%`;
    words.append(bar);
    li.append(prize, words, el('small', '', done ? 'Done!' : `${now}/${g.goal}`));
    return li;
  }));
}

// Pannello delle reazioni: si apre dal pulsante e si chiude dopo la scelta.
export function initSays(send) {
  const box = $('says'), button = $('say');
  const toggle = (on) => {
    box.hidden = !on;
    button.setAttribute('aria-expanded', on);
  };
  button.firstElementChild.style.backgroundImage = reactionImage(0);
  button.addEventListener('click', () => {
    if (!box.children.length) {
      box.append(...REACTIONS.map((r, k) => {
        const b = el('button', r.art ? 'icon' : 'btn dark', r.text);
        b.type = 'button';
        if (r.art) {
          b.style.backgroundImage = reactionImage(k);
          b.setAttribute('aria-label', r.name);
        }
        b.addEventListener('click', () => {
          toggle(false);
          send(k);
        });
        return b;
      }));
    }
    toggle(box.hidden);
  });
  addEventListener('pointerdown', (e) => !box.hidden && !e.target.closest('#says, #say') && toggle(false));
}

// Fumetto sopra un giocatore. Uno solo per volta a testa.
const bubbles = new Map();
export function bubble(id, rect, k) {
  if (!rect || document.hidden) return;
  bubbles.get(id)?.remove();
  const { art, text } = REACTIONS[k];
  const e = el('div', art ? 'bubble icon' : 'bubble well', text);
  if (art) e.style.backgroundImage = reactionImage(k);
  document.body.append(e);
  bubbles.set(id, e);
  const x = Math.max(6, Math.min(innerWidth - e.offsetWidth - 6, rect.x + rect.width / 2 - e.offsetWidth / 2));
  const y = Math.max(6, rect.y + rect.height / 2 - e.offsetHeight / 2);
  const at = (dy, s) => `translate(${x}px, ${y + dy}px) scale(${s})`;
  e.style.transform = at(0, 1);
  if (!calm()) e.animate([{ transform: at(14, 0.3) }, { transform: at(-5, 1.25), offset: 0.08 }, { transform: at(0, 1), offset: 0.14 }, { transform: at(0, 1), opacity: 1, offset: 0.9 }, { transform: at(-14, 0.8), opacity: 0 }], { duration: 2400 });
  setTimeout(() => {
    e.remove();
    if (bubbles.get(id) === e) bubbles.delete(id);
  }, 2380);
}

// ---------- Suggerimenti ----------

let tipFor, tipSays;
export function showTip(target, { title, text }) {
  if (!text && !title) return;
  const tip = $('tip');
  tip.children[0].textContent = title;
  tip.children[1].textContent = text;
  tip.children[1].hidden = !text;
  tip.hidden = false;
  const r = target.getBoundingClientRect();
  let x = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.x + r.width / 2 - tip.offsetWidth / 2));
  // In partita non copre il tempo che resta, se c'è posto di fianco.
  const turn = $('turn').getBoundingClientRect();
  const W = tip.offsetWidth;
  if (turn.width && x < turn.right + 8 && x + W > turn.left - 8 && target.closest('#hand')) {
    const right = turn.right + 10, left = turn.left - W - 10;
    const best = r.x + r.width / 2 > turn.x + turn.width / 2 ? [right, left] : [left, right];
    x = best.find((v) => v >= 8 && v + W <= innerWidth - 8) ?? x;
  }
  const above = r.y - tip.offsetHeight - 24;
  tip.style.transform = `translate(${x}px, ${above > 8 ? above : r.bottom + 14}px)`;
  tipFor = target;
  tipSays = { title, text };
}
// Rimette la spiegazione aperta al posto giusto quando il tavolo cambia.
export const refreshTip = () => tipFor?.isConnected && showTip(tipFor, tipSays);
export function hideTip(target) {
  if (target && tipFor !== target) return;
  $('tip').hidden = true;
  tipFor = null;
}

// Mouse: al passaggio. Dito: al tocco.
export function attachTip(e, content) {
  e.addEventListener('pointerenter', (ev) => ev.pointerType === 'mouse' && showTip(e, content()));
  e.addEventListener('pointerleave', (ev) => ev.pointerType === 'mouse' && hideTip(e));
  e.addEventListener('click', () => showTip(e, content()));
  e.addEventListener('focus', () => e.matches(':focus-visible') && showTip(e, content()));
  e.addEventListener('blur', () => hideTip(e));
}

// ---------- Scelte ----------

let closeChooser = null;

// options: [{ label, text, value, face, icon, fool }]. count: quante sceglierne.
export function choose({ title, text = '', options, count = 1, cancel = true }) {
  closeChooser?.(null);
  return new Promise((resolve) => {
    const picked = [];
    const done = (value) => {
      $('chooser').hidden = true;
      closeChooser = null;
      resolve(value);
    };
    closeChooser = done;
    $('chooser').classList.toggle('wide', options.some((o) => o.fool));
    $('chooser-title').textContent = title;
    $('chooser-text').textContent = text;
    $('chooser-options').replaceChildren(...options.map((o) => {
      const b = el('button', 'btn dark');
      b.type = 'button';
      if (o.face) b.style.setProperty('--f', o.face.startsWith('#') ? frameImage(o.face, { raised: true }) : o.face);
      if (o.fool) b.append(foolEl(o.fool, { card: true }));
      if (o.icon) {
        const i = el('i', 'suit');
        i.style.backgroundImage = o.icon;
        b.append(i);
      }
      const words = el('span', '', o.label);
      if (o.text) words.append(el('small', '', o.text));
      b.append(words);
      b.addEventListener('click', () => {
        if (count === 1) return done(o.value);
        const at = picked.indexOf(o.value);
        if (at >= 0) picked.splice(at, 1);
        else picked.push(o.value);
        b.setAttribute('aria-pressed', at < 0);
        if (picked.length === count) done(picked);
      });
      return b;
    }));
    $('chooser-cancel').hidden = !cancel;
    $('chooser').hidden = false;
    $('chooser-options').firstElementChild?.focus({ preventScroll: true });
  });
}
export const cancelChoice = () => closeChooser?.(null);
