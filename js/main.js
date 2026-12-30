import { cleanCode, CODE_LENGTH, joinLocal, joinRoom, loadPeer, openRoom } from './net.js';
import { unpack } from './local.js';
import { startScan } from './scan.js';
import { cleanName, inherit, Room } from './room.js';
import { calm, isLite, setLite } from './fx.js';
import { follow, look } from './profile.js';
import { setBigSuits } from './sprites.js';
import { isOn, sound, toggle } from './sound.js';
import { colorOptions, fitHand, fitRing, letGoAll, pickPile, playerOptions, redraw, renderGame, resetGame, showSay } from './table.js';
import { $, busy, cancelChoice, choose, closeDialogs, explain, fitPixels, initSays, initUi, inviteUrl, makeQr, openDialog, playerList, renderLook, renderRoom, renderStats, repaint, show, showRules, toast } from './ui.js';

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
    const name = (seat) => (seat === v.seat ? 'You' : names.get(v.players[seat].id));
    const a = { type: 'play', id: card.id };

    a.flex = !now.plain;
    if (now.plain && now.flex) {
      a.flex = await choose({
        title: 'How do you play it?', text: explain(now, state.game.rules, state.game.edition),
        options: [{ label: 'Normal', value: false, face: '#1f72c4' }, { label: 'With energy', value: true, face: '#b9560f' }],
      });
      if (a.flex === null) return false;
    }
    if (now.piles?.includes(pile)) a.pile = pile;
    else if (now.piles && (a.pile = await pickPile(now.piles)) === null) return false;
    for (const need of a.flex ? now.flexNeeds : now.needs) {
      a[need] = await choose(
        need === 'color' ? { title: 'Choose the color', options: colorOptions(v.side) }
        : need === 'target' ? { title: 'Who gets it?', options: playerOptions(v, name) }
        : { title: 'Who do you chain?', text: 'Choose two players.', count: 2, options: playerOptions(v, name, true) },
      );
      if (a[need] === null) return false;
    }
    ctx.act(a);
    return true;
  },
};

let seated; // chi c'era all'ultimo aggiornamento, per annunciare chi entra
function render(next) {
  if (next.game?.seq !== state?.game?.seq) sentAt = -1;
  // Il tempo rimasto si conta da quando arriva il messaggio: gli orologi dei dispositivi non coincidono.
  if (next.clock) next.clock.end = performance.now() + next.clock.left;
  if (next.late !== undefined && next.late === next.game?.seat) toast('Time\'s up!');
  state = next;
  const goals = follow(state).map((g) => `Achievement: ${g.name}!`);
  // Alla fine della partita si leggono con la classifica, senza rovinare la sorpresa.
  if (state.room.phase !== 'end') {
    $('end-goals').textContent = '';
    if (goals.length) toast(goals.join(' '));
  } else if (goals.length) $('end-goals').textContent = goals.join(' ');
  if ($('link').open) {
    const fresh = state.room.players.filter((p) => !p.bot && !seated?.has(p.id));
    if (seated && fresh.length) toast(`${fresh[0].name} is in!`);
  }
  seated = new Set(state.room.players.map((p) => p.id));
  if (state.game) renderGame(state, ctx);
  else {
    resetGame();
    renderRoom(state, ctx);
  }
  keepAwake();
}

const PROBLEMS = {
  'peer-unavailable': 'No room with this code. Check it and try again.',
  'browser-incompatible': 'This browser doesn\'t support WebRTC. Try an up-to-date Chrome, Firefox or Safari.',
  timeout: 'Couldn\'t connect. Check that you are all on the same Wi-Fi network and try again.',
  lost: 'The room stopped responding. Whoever created it may have closed the page.',
  closed: 'The room was closed by whoever created it.',
  kicked: 'You\'re out of the room.',
  full: 'The room is full: 10 players at most.',
  replaced: 'You\'re playing in another tab.',
  camera: 'ZERO can\'t use the camera. Allow it in your browser\'s settings and try again.',
  reader: 'The QR reader isn\'t saved on this device yet. Open ZERO once with Internet.',
  'no-network': 'Connect to the same Wi-Fi or hotspot first. It doesn\'t need Internet.',
  'local-lost': 'Connection with the host lost. Scan their code again to get your seat back.',
};

function goHome(problem, detail) {
  session = null;
  state = seated = null;
  busy(null);
  closeDialogs();
  resetGame();
  show('home');
  history.replaceState(null, '', location.pathname);
  if (problem) toast((PROBLEMS[problem] ?? 'Can\'t reach the connection server. Check your Internet connection and try again.') + (detail ? ` (${detail})` : ''), detail && 15000);
}

// ---------- Ospitare ----------

const NO_SERVER = ['network', 'timeout', 'server-error', 'socket-error', 'socket-closed'];

// taken: la stanza era di un altro e la riapriamo noi.
// offline: senza server, gli ospiti entrano solo con il QR.
async function host(saved, taken = false, offline = saved?.offline ?? false) {
  let cancelled = false;
  let net;
  const mine = { isHost: true, act: () => {}, leave: () => { cancelled = true; } };
  session = mine;
  busy(taken ? 'You are taking over the room…' : saved ? 'Reopening the room…' : 'Creating the room…');
  let room;
  try {
    net = await openRoom({
      resume: saved?.code,
      offline,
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
    // Senza Internet la stanza si apre lo stesso: si entra con il QR.
    if (!cancelled && !taken && NO_SERVER.includes(err.type)) {
      toast('No connection to the server: this is now an offline room.');
      return host(saved, false, true);
    }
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
  room.offline = net.offline;
  localStorage.setItem(TOKEN_KEY + net.code, room.host.token); // per ritrovare il posto se la stanza passa a un altro
  mine.room = room;
  mine.act = (a) => room.act(room.host, a);
  mine.say = (k) => room.say(room.host, k);
  mine.look = (l) => room.setLook(room.host, l);
  mine.invite = net.invite;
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
// invite: invito letto dal QR, per entrare senza server.
function join(code, backup = null, invite = null) {
  const patient = !!backup;
  const key = TOKEN_KEY + code;
  // sessionStorage: questo tab era già seduto. localStorage: forse era un tab chiuso.
  let token = sessionStorage.getItem(key) ?? localStorage.getItem(key);
  let takeover = !!(sessionStorage.getItem(key) || invite);
  const mine = { isHost: false };
  const end = (reason, detail) => {
    if (session !== mine) return;
    link.stop();
    sessionStorage.removeItem(key);
    goHome(reason, detail);
  };
  session = mine;
  history.replaceState(null, '', invite ? location.pathname : '#' + code);
  let moving = false, down = false;
  const takeOver = (save) => {
    sessionStorage.removeItem(key);
    host(save, true);
  };
  const link = (invite ? joinLocal : joinRoom)(invite ?? code, {
    patient,
    onAnswer: showReply,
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
        if (moving) toast('The game goes on with a new host.');
        moving = false;
        if (!msg.room.heirs?.includes(msg.you)) backup = null;
        busy(null);
        $('reply').close();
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
      down = s === 'retrying' || s === 'weak';
      if (s.failed) end(s.failed, s.detail);
      else if (s === 'weak') busy('Weak connection, hold on. Keep both phones close, with the screen on…');
      else if (s === 'back') busy(null);
      else if (s === 'connecting') busy(`Joining room ${code}…`);
      else if (s === 'retrying') busy(invite ? 'Connection lost, reconnecting… If it takes too long, tap Cancel and scan the host\'s code again.' : moving ? 'The host left: passing the room to someone else…' : 'Connection lost, trying again…');
    },
  });
  mine.act = (a) => link.send({ t: 'act', a });
  mine.say = (k) => link.send({ t: 'say', k });
  mine.look = (l) => link.send({ t: 'look', look: l });
  mine.leave = () => {
    link.stop();
    sessionStorage.removeItem(key);
    // Chi annulla mentre la linea è caduta ritrova il suo posto con un nuovo QR.
    if (!down) localStorage.removeItem(key);
  };
}

// ---------- Senza Internet: ci si collega con due QR ----------

// Chi ospita mostra un invito e legge la risposta, un ospite dopo l'altro.
let linking = 0;
async function addLocal() {
  const mine = session, turn = ++linking;
  const current = () => turn === linking && session === mine && $('link').open;
  const status = (text) => ($('link-status').textContent = text);
  let invite, stop;
  const done = () => {
    linking++;
    invite?.cancel();
    stop?.();
  };
  $('menu').close();
  openDialog('link');
  $('link-qr').hidden = true;
  status('Starting the camera…');
  $('link').addEventListener('close', done, { once: true });
  const next = async () => {
    invite = await mine.invite();
    if (!current()) return invite.cancel();
    await makeQr($('link-qr'), `${location.origin}${location.pathname}#${invite.text}`, 'L', 280);
    $('link-qr').hidden = false;
    status('Waiting for your friend\'s code…');
  };
  try {
    // Prima la fotocamera: finché è accesa il browser lascia vedere gli indirizzi della rete locale, e il collegamento è più sicuro.
    let reading = false;
    stop = await startScan($('link-video'), async (text) => {
      if (reading || !invite || !current()) return;
      reading = true;
      try {
        const waiting = setTimeout(() => status('Code read, connecting…'), 60);
        const ok = await invite.accept(text).finally(() => clearTimeout(waiting));
        if (ok && current()) {
          toast('Connected!');
          await next();
        } else if (current() && text.startsWith('~')) status('That code is for an older invite. Your friend has to scan this one again.');
      } catch (err) {
        if (!current()) return;
        await next();
        status(`Couldn't connect. On your friend's phone, turn off mobile data and keep Wi-Fi on. Then they tap Cancel and scan this new code with "Scan the host's code" in the game. (${err.places ?? err.message ?? err.type})`);
      } finally {
        reading = false;
      }
    });
    if (!current()) return stop();
    await next();
  } catch (err) {
    if (!current()) return;
    $('link').close();
    toast(PROBLEMS[err.type] ?? 'Something went wrong. Try again.');
  }
}

// L'ospite: legge l'invito con la fotocamera del gioco. Con quella del telefono si arriva da fromLink.
let stopReading;
async function readInvite() {
  if (!readName()) return $('offline').close();
  $('offline').close();
  $('reply-title').textContent = 'Scan the host\'s code';
  $('reply-text').textContent = 'Point the camera at the QR code on the host\'s screen.';
  $('reply-video').hidden = false;
  $('reply-qr').hidden = true;
  openDialog('reply');
  try {
    let found = false;
    const stop = await startScan($('reply-video'), (text) => {
      const invite = unpack(text);
      if (!invite || found) return;
      found = true;
      join(invite.code, null, invite);
    });
    stopReading = stop;
    if (!$('reply').open) stop();
  } catch (err) {
    $('reply').close();
    toast(PROBLEMS[err.type] ?? 'Something went wrong. Try again.');
  }
}

async function showReply(text) {
  stopReading?.();
  busy(null);
  await makeQr($('reply-qr'), text, 'L', 280);
  $('reply-title').textContent = 'Now show this to the host';
  $('reply-text').textContent = 'The host points their camera at this code. Keep it on the screen until the room opens.';
  $('reply-video').hidden = true;
  $('reply-qr').hidden = false;
  openDialog('reply');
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
    ? (others && !state.room.heirs?.length ? 'The room will close for everyone.' : others ? `The others will play on without you: the room passes to ${state.room.players.find((p) => p.id === state.room.heirs?.[0])?.name ?? 'someone else'}.` : 'The current game will be lost.')
    : 'The game goes on without you: the computer plays in your place.';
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
    toast('Enter your name first.');
    return false;
  }
  $('name').value = name;
  localStorage.setItem('zero-nome', name);
  return true;
}

let invited; // invito aperto con la fotocamera del telefono, in attesa del nome
function tryJoin() {
  if (invited && invited.code === cleanCode($('code').value)) {
    const invite = invited;
    if (!readName()) return;
    invited = null;
    return join(invite.code, null, invite);
  }
  const code = cleanCode($('code').value);
  if (code.length !== CODE_LENGTH) {
    $('code').focus();
    return toast('The code has 4 letters.');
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
on('offline-create', () => {
  $('offline').close();
  if (readName()) host(null, false, true);
});
on('offline-join', readInvite);
on('add-local', addLocal);
on('menu-local', addLocal);
on('reply-cancel', () => $('reply').close());
$('reply').addEventListener('close', () => {
  stopReading?.();
  stopReading = null;
  if (session && !session.isHost && !state) leave();
});
on('add-bot', () => session.room.addBot());
on('shuffle', () => session.room.shuffleSeats());
on('start', () => session.room.start());
on('again', () => session.room.start());
on('to-lobby', () => session.room.toLobby());
on('share', async () => {
  const url = inviteUrl(state.room.code);
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copied.');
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
  $('blind').textContent = `Color blind symbols: ${blind ? 'on' : 'off'}`;
  $('full').textContent = `Full screen: ${document.fullscreenElement ? 'on' : 'off'}`;
  $('hear').textContent = `Other players' reactions: ${hearing ? 'on' : 'off'}`;
  for (const b of document.querySelectorAll('[data-toggle]')) {
    const what = b.dataset.toggle;
    b.textContent = `${what === 'fx' ? 'Sounds' : 'Music'}: ${isOn(what) ? 'on' : 'off'}`;
  }
  $('motion').textContent = `Moving background: ${isLite() ? 'off' : 'on'}`;
  $('crt').textContent = `Old screen effect: ${document.body.classList.contains('crt') ? 'on' : 'off'}`;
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
  $('menu-code').textContent = state.room.offline ? 'offline' : state.room.code;
  $('menu-local').hidden = !session.isHost;
  playerList($('menu-players'), state, ctx);
  openDialog('menu');
});
on('my-look', () => document.querySelector('[data-open=look]').click());
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => {
  if (b.dataset.open === 'stats') renderStats();
  if (b.dataset.open === 'offline') checkOffline();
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
on('full', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast('Full screen isn\'t available here.')));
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
  const invite = unpack(location.hash);
  if (invite && !session) {
    history.replaceState(null, '', location.pathname);
    $('code').value = invite.code;
    if (cleanName($('name').value)) return join(invite.code, null, invite);
    invited = invite;
    $('home-form').classList.add('invited');
    toast('Enter your name, then tap Join.');
    return;
  }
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

// ---------- Copia del gioco sul dispositivo ----------

const worker = navigator.serviceWorker;
const updating = !!worker?.controller; // false alla prima visita: non c'è una versione vecchia da sostituire
worker?.register('sw.js', { updateViaCache: 'none' }).catch((err) => console.warn('Copia non riuscita:', err));
// Arrivata una versione nuova: si passa subito a quella, se non si sta facendo altro.
worker?.addEventListener('controllerchange', () => {
  if (updating && !session && !document.querySelector('dialog[open], input:focus')) location.reload();
});
function checkOffline() {
  const tell = (text) => ($('offline-ready').textContent = text);
  if (!worker) return tell('This browser can\'t save the game, so you need Internet to open it.');
  if (worker.controller) return tell('This device is ready: ZERO opens even without Internet.');
  tell('Saving the game on this device…');
  worker.ready.then(() => tell('This device is ready: ZERO opens even without Internet.'));
}
(window.requestIdleCallback ?? setTimeout)(() => loadPeer().catch(() => {}));
