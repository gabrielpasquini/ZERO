import { cleanCode, CODE_LENGTH, joinRoom, loadPeer, openRoom } from './net.js';
import { cleanName, inherit, Room } from './room.js';
import { calm, isLite, setLite } from './fx.js';
import { follow, look } from './profile.js';
import { setBigSuits } from './sprites.js';
import { isOn, sound, toggle } from './sound.js';
import { colorOptions, fitHand, fitRing, letGoAll, pickPile, playerOptions, redraw, renderGame, resetGame, showSay } from './table.js';
import { $, busy, cancelChoice, choose, closeDialogs, explain, fitPixels, initSays, initUi, inviteUrl, openDialog, playerList, renderLook, renderRoom, renderStats, repaint, show, showRules, toast } from './ui.js';

const HOST_KEY = 'zero-stanza-2'; // stanza che questo tab sta ospitando
const TOKEN_KEY = 'zero-posto-'; // posto occupato in una stanza altrui
const HEIR_WAIT = [6000, 20000]; // quanto aspettano gli eredi che chi ospitava torni, prima di prenderne il posto

let session = null; // { isHost, act, leave }
let state = null; // ultimo stato ricevuto
let sentAt = -1; // stato per cui è già partita una mossa

const ctx = {
  get isHost() {
    return !!session?.isHost;
  },
  act(a) {
    // Una sola mossa per stato ricevuto: i tocchi ripetuti non contano.
    if (!state?.game) return;
    if (a.type !== 'call' && a.type !== 'catch') {
      if (sentAt === state.game.seq) return;
      sentAt = state.game.seq;
    }
    session?.act(a);
  },
  kick: (id) => session?.room?.kick(id),
  setOptions: (o) => session?.room?.setOptions(o),
  answer: (value) => ctx.act({ type: 'answer', value }),
  // Ritorna true se la mossa è partita. pile: dove è stata trascinata la carta.
  async playCard(card, pile) {
    // Conta lo stato attuale, non quello di quando la carta è stata disegnata.
    const v = state?.game;
    const now = v?.hand.find((c) => c.id === card.id);
    if (!now?.ok) return false;
    const names = new Map(state.room.players.map((p) => [p.id, p.name]));
    const name = (seat) => (seat === v.seat ? 'Tu' : names.get(v.players[seat].id));
    const a = { type: 'play', id: card.id };

    a.flex = !now.plain;
    if (now.plain && now.flex) {
      a.flex = await choose({
        title: 'Come la giochi?', text: explain(now, state.game.rules, state.game.edition),
        options: [{ label: 'Normale', value: false, face: '#1f72c4' }, { label: 'Con energia', value: true, face: '#b9560f' }],
      });
      if (a.flex === null) return false;
    }
    if (now.piles?.includes(pile)) a.pile = pile;
    else if (now.piles && (a.pile = await pickPile(now.piles)) === null) return false;
    for (const need of a.flex ? now.flexNeeds : now.needs) {
      a[need] = await choose(
        need === 'color' ? { title: 'Scegli il colore', options: colorOptions(v.side) }
        : need === 'target' ? { title: 'Su chi?', options: playerOptions(v, name) }
        : { title: 'Chi incateni?', text: 'Scegli due giocatori.', count: 2, options: playerOptions(v, name, true) },
      );
      if (a[need] === null) return false;
    }
    ctx.act(a);
    return true;
  },
};

function render(next) {
  if (next.game?.seq !== state?.game?.seq) sentAt = -1;
  // Il tempo rimasto si conta da quando arriva il messaggio: gli orologi dei dispositivi non coincidono.
  if (next.clock) next.clock.end = performance.now() + next.clock.left;
  if (next.late !== undefined && next.late === next.game?.seat) toast('Tempo scaduto!');
  state = next;
  const goals = follow(state).map((g) => `Traguardo: ${g.name}!`);
  // Alla fine della partita si leggono con la classifica, senza rovinare la sorpresa.
  if (state.room.phase !== 'end') {
    $('end-goals').textContent = '';
    if (goals.length) toast(goals.join(' '));
  } else if (goals.length) $('end-goals').textContent = goals.join(' ');
  if (state.game) renderGame(state, ctx);
  else {
    resetGame();
    renderRoom(state, ctx);
  }
  keepAwake();
}

const PROBLEMS = {
  'peer-unavailable': 'Nessuna stanza con questo codice. Controllalo e riprova.',
  'browser-incompatible': 'Questo browser non supporta WebRTC. Prova con Chrome, Firefox o Safari aggiornati.',
  timeout: 'Collegamento non riuscito. Controllate di essere sulla stessa rete Wi-Fi e riprovate.',
  lost: 'La stanza non risponde più. Chi l\'ha creata potrebbe aver chiuso la pagina.',
  closed: 'Chi ha creato la stanza l\'ha chiusa.',
  kicked: 'Sei fuori dalla stanza.',
  full: 'La stanza è piena: il massimo è 10 giocatori.',
  replaced: 'Stai giocando da un\'altra scheda.',
};

function goHome(problem) {
  session = null;
  state = null;
  busy(null);
  closeDialogs();
  resetGame();
  show('home');
  history.replaceState(null, '', location.pathname);
  if (problem) toast(PROBLEMS[problem] ?? 'Server di collegamento non raggiungibile. Controlla la connessione a Internet e riprova.');
}

// ---------- Ospitare ----------

// taken: la stanza era di un altro e la riapriamo noi.
async function host(saved, taken = false) {
  let cancelled = false;
  let net;
  const mine = { isHost: true, act: () => {}, leave: () => { cancelled = true; } };
  session = mine;
  busy(taken ? 'Ora la stanza passa a te…' : saved ? 'Riapro la stanza…' : 'Creo la stanza…');
  let room;
  try {
    net = await openRoom({
      resume: saved?.code,
      onMessage: (conn, msg) => room?.onMessage(conn, msg),
      onLeave: (conn) => room?.onLeave(conn),
      // Eravamo spariti e la stanza la ospita già un altro: si rientra da ospiti.
      onDeposed() {
        if (session !== mine || !room) return;
        const save = room.snapshot();
        room.close();
        net.close({ t: 'moving' });
        returnAsGuest(save);
      },
    });
  } catch (err) {
    if (!cancelled && saved && err.type === 'unavailable-id') return returnAsGuest(saved);
    if (!cancelled) {
      sessionStorage.removeItem(HOST_KEY);
      goHome(err.type);
    }
    return;
  }
  if (cancelled) return net.close();
  room = new Room({
    saved,
    hostName: $('name').value,
    look: look(),
    send: net.send,
    drop: net.drop,
    onLocal: (msg) => (msg.t === 'state' ? render(msg) : onNotice(msg)),
    onSave: (data) => sessionStorage.setItem(HOST_KEY, JSON.stringify(data)),
  });
  room.code = net.code;
  localStorage.setItem(TOKEN_KEY + net.code, room.host.token); // per ritrovare il posto se la stanza passa a un altro
  mine.room = room;
  mine.act = (a) => room.act(room.host, a);
  mine.say = (k) => room.say(room.host, k);
  mine.look = (l) => room.setLook(room.host, l);
  mine.vanish = () => net.vanish();
  mine.leave = () => {
    const moving = room.handOver();
    room.close();
    net.close(moving ? { t: 'moving' } : undefined);
    sessionStorage.removeItem(HOST_KEY);
  };
  busy(null);
  history.replaceState(null, '', location.pathname);
  room.update();
}

// ---------- Entrare ----------

// Chi ospitava torna nella propria stanza, ora ospitata da un altro. save serve se anche quello sparisce.
function returnAsGuest(save) {
  sessionStorage.removeItem(HOST_KEY);
  sessionStorage.setItem(TOKEN_KEY + save.code, save.players.find((p) => p.host).token);
  join(save.code, { rank: 0, save });
}

// backup: copia della stanza, se siamo tra quelli che possono riaprirla.
function join(code, backup = null) {
  const patient = !!backup;
  const key = TOKEN_KEY + code;
  // sessionStorage: questo tab era già seduto. localStorage: forse era un tab chiuso.
  let token = sessionStorage.getItem(key) ?? localStorage.getItem(key);
  let takeover = !!sessionStorage.getItem(key);
  const mine = { isHost: false };
  const end = (reason) => {
    if (session !== mine) return;
    link.stop();
    sessionStorage.removeItem(key);
    goHome(reason);
  };
  session = mine;
  history.replaceState(null, '', '#' + code);
  let moving = false;
  const takeOver = (save) => {
    sessionStorage.removeItem(key);
    host(save, true);
  };
  const link = joinRoom(code, {
    patient,
    onGone(ms) {
      if (session !== mine || !backup || ms < HEIR_WAIT[backup.rank]) return false;
      const me = backup.save.players.find((p) => p.token === (token ?? sessionStorage.getItem(key)));
      if (!me) return false;
      setTimeout(() => takeOver(inherit(backup.save, me.id)));
      return true;
    },
    hello: () => ({ name: $('name').value, token, takeover, look: look() }),
    onMessage(msg) {
      if (session !== mine) return;
      if (msg.t === 'state') {
        if (moving) toast('La partita continua con un nuovo arbitro.');
        moving = false;
        if (!msg.room.heirs?.includes(msg.you)) backup = null;
        busy(null);
        render(msg);
      } else if (msg.t === 'backup') backup = msg;
      else if (msg.t === 'moving') moving = true;
      else if (msg.t === 'handover') {
        link.drop();
        takeOver(msg.save);
      } else if (msg.t === 'welcome') {
        sentAt = -1; // una mossa partita mentre cadeva la linea è andata persa
        letGoAll();
        token = msg.token;
        takeover = true;
        sessionStorage.setItem(key, token);
        localStorage.setItem(key, token);
      } else if (['closed', 'kicked', 'full', 'replaced'].includes(msg.t)) end(msg.t);
      else onNotice(msg);
    },
    onStatus(s) {
      if (session !== mine) return;
      if (s.failed) end(s.failed);
      else if (s === 'connecting') busy(`Entro nella stanza ${code}…`);
      else if (s === 'retrying') busy(moving ? 'Chi ospitava è uscito: passo la stanza a un altro…' : 'Collegamento perso, riprovo…');
    },
  });
  mine.act = (a) => link.send({ t: 'act', a });
  mine.say = (k) => link.send({ t: 'say', k });
  mine.look = (l) => link.send({ t: 'look', look: l });
  mine.leave = () => {
    link.stop();
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  };
}

function onNotice(msg) {
  if (msg.t === 'say' && (hearing || msg.id === state?.you)) return showSay(msg.id, msg.k);
  if (msg.t !== 'error') return;
  sentAt = -1;
  letGoAll();
  toast(msg.text);
}

// Chiede conferma quando uscire rovinerebbe qualcosa.
function askLeave() {
  const others = state?.room.players.some((p) => !p.bot && p.on && p.id !== state.you);
  const playing = state?.room.phase === 'game' && state.game?.seat >= 0;
  if (!playing && !(session?.isHost && others)) return leave();
  $('quit-text').textContent = session.isHost
    ? (others ? `Gli altri continuano senza di te: la stanza passa a ${state.room.players.find((p) => p.id === state.room.heirs?.[0])?.name ?? 'un altro'}.` : 'La partita in corso andrà persa.')
    : 'La partita continua senza di te: al tuo posto gioca il computer.';
  if ($('menu').open) $('menu').close();
  openDialog('quit');
}

function leave() {
  session?.leave();
  goHome();
}

// ---------- Schermo acceso durante la partita ----------

let wakeLock;
async function keepAwake() {
  if (!state || document.hidden || (wakeLock && !wakeLock.released)) return;
  wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
}
document.addEventListener('visibilitychange', keepAwake);

// ---------- Comandi ----------

function readName() {
  const name = cleanName($('name').value);
  if (!name) {
    $('name').focus();
    toast('Scrivi prima il tuo nome.');
    return false;
  }
  $('name').value = name;
  localStorage.setItem('zero-nome', name);
  return true;
}

function tryJoin() {
  const code = cleanCode($('code').value);
  if (code.length !== CODE_LENGTH) {
    $('code').focus();
    return toast('Il codice ha 4 lettere.');
  }
  if (readName()) join(code);
}

function create() {
  if (readName()) host();
}

const on = (id, fn) => $(id).addEventListener('click', fn);

$('home-form').noValidate = true;
$('home-form').addEventListener('submit', (e) => {
  e.preventDefault();
  tryJoin();
});
$('name').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if ($('code').value) tryJoin();
  else create();
});
on('create', create);
on('busy-cancel', leave);
on('add-bot', () => session.room.addBot());
on('shuffle', () => session.room.shuffleSeats());
on('start', () => session.room.start());
on('again', () => session.room.start());
on('to-lobby', () => session.room.toLobby());
on('share', async () => {
  const url = inviteUrl(state.room.code);
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiato.');
  } catch {
    toast(url);
  }
});
on('deck', () => state.game.canDraw && ctx.act({ type: 'draw' }));
on('draw', () => {
  const v = state.game;
  if (v.ask?.kind === 'second' && v.ask.waiting.includes(v.seat)) ctx.answer(null); // rinuncia alla seconda carta
  else if (v.canPass || v.canDraw) ctx.act({ type: v.canPass ? 'pass' : 'draw' });
});
on('call', () => state.game.canCall && ctx.act({ type: 'call' }));
on('chooser-cancel', cancelChoice);

// Reazioni degli altri: si possono spegnere.
let hearing = localStorage.getItem('zero-reazioni') !== '0';
on('hear', () => {
  hearing = !hearing;
  localStorage.setItem('zero-reazioni', hearing ? '1' : '0');
  labels();
});
let blind = localStorage.getItem('zero-daltonici') === '1';
on('blind', () => {
  blind = !blind;
  localStorage.setItem('zero-daltonici', blind ? '1' : '0');
  setBigSuits(blind);
  repaint();
  if (state?.game) redraw(state, ctx);
  else if (state) renderRoom(state, ctx);
  labels();
});

const labels = () => {
  $('blind').textContent = `Simboli per daltonici: ${blind ? 'sì' : 'no'}`;
  $('full').textContent = `Schermo intero: ${document.fullscreenElement ? 'sì' : 'no'}`;
  $('hear').textContent = `Reazioni degli altri: ${hearing ? 'sì' : 'no'}`;
  for (const b of document.querySelectorAll('[data-toggle]')) {
    const what = b.dataset.toggle;
    b.textContent = `${what === 'fx' ? 'Suoni' : 'Musica'}: ${isOn(what) ? 'sì' : 'no'}`;
  }
  $('motion').textContent = `Sfondo in movimento: ${isLite() ? 'no' : 'sì'}`;
  $('crt').textContent = `Effetto schermo: ${document.body.classList.contains('crt') ? 'sì' : 'no'}`;
};
document.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
  toggle(b.dataset.toggle);
  labels();
}));
on('motion', () => {
  setLite(!isLite(), true);
  localStorage.setItem('zero-moto', isLite() ? '0' : '1');
  labels();
});
on('crt', () => {
  localStorage.setItem('zero-crt', document.body.classList.toggle('crt') ? '1' : '0');
  labels();
});
on('open-menu', () => {
  $('menu-code').textContent = state.room.code;
  playerList($('menu-players'), state, ctx);
  openDialog('menu');
});
on('my-look', () => document.querySelector('[data-open=look]').click());
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.open === 'stats') renderStats();
  if (b.dataset.open === 'look') renderLook(lookChanged);
  openDialog(b.dataset.open);
}));
// Vale anche per una ricarica: chi ospita ha qualche secondo per riprendersi la stanza.
addEventListener('pagehide', () => session?.vanish?.());
addEventListener('pageshow', (e) => e.persisted && session?.vanish && location.reload());

// App nella schermata Home. Su iPhone il browser non lo propone da solo: si spiega come fare.
const isApp = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || navigator.standalone;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installer = null;
$('install').hidden = isApp || !isApple;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer = e;
  $('install').hidden = false;
});
addEventListener('appinstalled', () => {
  installer = null;
  $('install').hidden = true;
});
on('install', async () => {
  if (!installer) return openDialog('install-how');
  const ask = installer;
  installer = null; // il browser lo lascia usare una volta sola
  $('install').hidden = true;
  await ask.prompt();
});
$('full').hidden = !document.fullscreenEnabled;
on('full', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('Qui lo schermo intero non è disponibile.')));
document.addEventListener('fullscreenchange', () => labels());
const lookChanged = () => session?.look?.(look());
on('to-edition', () => document.querySelector('.choose').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }));
on('edition-rules', () => showRules(state.room.opts.edition, state.room.opts, true));
on('open-rules', () => {
  $('menu').close();
  showRules(state.room.opts.edition, state.room.opts);
});
document.addEventListener('click', (e) => e.target.closest('.btn, .edition') && sound('click'));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', askLeave));
on('quit-yes', leave);
// La classifica finale resta aperta finché non si decide cosa fare.
$('end').addEventListener('cancel', (e) => e.preventDefault());
addEventListener('resize', () => {
  fitPixels();
  fitHand();
  fitRing();
});

// Le righe da vecchio schermo coprono tutta la pagina: sui telefoni si accendono solo su richiesta.
document.body.classList.toggle('crt', (localStorage.getItem('zero-crt') ?? (matchMedia('(pointer: coarse)').matches ? '0' : '1')) === '1');
if (localStorage.getItem('zero-moto')) setLite(localStorage.getItem('zero-moto') === '0', true);
setBigSuits(blind);
initUi();
renderLook(lookChanged);
initSays((k) => session?.say?.(k));
labels();
$('name').value = localStorage.getItem('zero-nome') ?? '';

function fromLink() {
  const code = cleanCode(location.hash.slice(1));
  if (session || code.length !== CODE_LENGTH) return;
  $('code').value = code;
  // Dopo un ricaricamento si torna direttamente al proprio posto.
  if (sessionStorage.getItem(TOKEN_KEY + code) && $('name').value) join(code);
  else {
    $('home-form').classList.add('invited');
  }
}
addEventListener('hashchange', fromLink);

const saved = sessionStorage.getItem(HOST_KEY);
if (saved) host(JSON.parse(saved));
else fromLink();
window.zeroReady = true;
(window.requestIdleCallback ?? setTimeout)(() => loadPeer().catch(() => {}));
