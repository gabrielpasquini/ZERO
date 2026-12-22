import { cleanCode, CODE_LENGTH, joinRoom, openRoom } from './net.js';
import { cleanName, Room } from './room.js';
import { isMuted, sound, toggleMute } from './sound.js';
import { $, busy, closeDialogs, fitHand, initUi, inviteUrl, pickColor, renderGame, renderMenu, renderRoom, resetGame, show, toast } from './ui.js';

const HOST_KEY = 'zero-stanza'; // stanza che questo tab sta ospitando
const TOKEN_KEY = 'zero-posto-'; // posto occupato in una stanza altrui

let session = null; // { isHost, act, leave }
let state = null; // ultimo stato ricevuto

const ctx = {
  get isHost() {
    return !!session?.isHost;
  },
  act: (a) => session?.act(a),
  kick: (id) => session?.room?.kick(id),
  async playCard(card) {
    // La carta può essere diventata giocabile dopo essere stata disegnata: conta lo stato attuale.
    const now = state?.game?.hand.find((c) => c.id === card.id);
    if (!now?.ok) return;
    const color = card.color === 'w' ? await pickColor() : undefined;
    if (color !== null) ctx.act({ type: 'play', id: card.id, color });
  },
};

function render(next) {
  state = next;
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
  full: 'La stanza è piena: il massimo è 8 giocatori.',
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

async function host(saved) {
  let cancelled = false;
  let net;
  const mine = { isHost: true, act: () => {}, leave: () => { cancelled = true; } };
  session = mine;
  busy(saved ? 'Riapro la stanza…' : 'Creo la stanza…');
  let room;
  try {
    net = await openRoom({
      resume: saved?.code,
      onMessage: (conn, msg) => room?.onMessage(conn, msg),
      onLeave: (conn) => room?.onLeave(conn),
    });
  } catch (err) {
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
    send: net.send,
    drop: net.drop,
    onLocal: (msg) => (msg.t === 'state' ? render(msg) : onNotice(msg)),
    onSave: (data) => sessionStorage.setItem(HOST_KEY, JSON.stringify(data)),
  });
  room.code = net.code;
  mine.room = room;
  mine.act = (a) => room.act(room.host, a);
  mine.leave = () => {
    room.close();
    net.close();
    sessionStorage.removeItem(HOST_KEY);
  };
  busy(null);
  history.replaceState(null, '', location.pathname);
  room.update();
}

// ---------- Entrare ----------

function join(code) {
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
  const link = joinRoom(code, {
    hello: () => ({ name: $('name').value, token, takeover }),
    onMessage(msg) {
      if (session !== mine) return;
      if (msg.t === 'state') {
        busy(null);
        render(msg);
      } else if (msg.t === 'welcome') {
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
      else if (s === 'retrying') busy('Collegamento perso, riprovo…');
    },
  });
  mine.act = (a) => link.send({ t: 'act', a });
  mine.leave = () => {
    link.stop();
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  };
}

const onNotice = (msg) => msg.t === 'error' && toast(msg.text);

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
on('start', () => session.room.start());
on('again', () => session.room.start());
on('to-lobby', () => session.room.toLobby());
$('stack').addEventListener('change', (e) => session.room.setStack(e.target.checked));
on('share', async () => {
  const url = inviteUrl(state.room.code);
  try {
    await navigator.clipboard.writeText(url);
    toast('Link copiato.');
  } catch {
    toast(url);
  }
});
on('deck', () => ctx.act({ type: 'draw' }));
on('draw', () => ctx.act({ type: state.game.drawn !== null ? 'pass' : 'draw' }));
on('call', () => ctx.act({ type: 'call' }));

const soundLabel = () => ($('sound').textContent = `Suoni: ${isMuted() ? 'no' : 'sì'}`);
on('open-menu', () => {
  renderMenu(state, ctx);
  $('menu').showModal();
});
on('sound', () => {
  toggleMute();
  soundLabel();
  sound('call');
});
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => $(b.dataset.open).showModal()));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', leave));
// La classifica finale resta aperta finché non si decide cosa fare.
$('end').addEventListener('cancel', (e) => e.preventDefault());
addEventListener('resize', fitHand);

initUi();
soundLabel();
$('name').value = localStorage.getItem('zero-nome') ?? '';

function fromLink() {
  const code = cleanCode(location.hash.slice(1));
  if (session || code.length !== CODE_LENGTH) return;
  $('code').value = code;
  // Dopo un ricaricamento si torna direttamente al proprio posto.
  if (sessionStorage.getItem(TOKEN_KEY + code) && $('name').value) join(code);
  else {
    $('home-form').classList.add('invited');
    $('join').classList.add('main');
    $('create').classList.remove('main');
  }
}
addEventListener('hashchange', fromLink);

const saved = sessionStorage.getItem(HOST_KEY);
if (saved) host(JSON.parse(saved));
else fromLink();
