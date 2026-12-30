// Collegamento WebRTC. Chi crea la stanza riceve le connessioni di tutti gli altri (stella).
import { PEER_OPTIONS } from './config.js';
import { answerInvite, makeInvite } from './local.js';

const PREFIX = 'zero-carte-2-';
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'; // senza vocali: niente parole per caso
export const CODE_LENGTH = 4;

const PING_EVERY = 3000;
const DEAD_AFTER = 12000;
// Senza server non ci si può ricollegare da soli: prima di arrendersi si aspetta che il collegamento si riprenda.
const LOCAL_DEAD_AFTER = 45000;
const WEAK_AFTER = 8000;
const CONNECT_TIMEOUT = 12000;
const GIVE_UP_AFTER = 100000; // il server libera il codice di chi è sparito dopo circa un minuto

export function randomId(n = 20) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => (b % 36).toString(36)).join('');
}

function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => LETTERS[b % LETTERS.length]).join('');
}

export function cleanCode(text) {
  return text.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
}

// La libreria si scarica in anticipo (vedi index.html) ma si esegue solo quando serve, per partire prima.
let library;
export function loadPeer() {
  library ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = document.getElementById('peer-lib').href;
    s.onload = resolve;
    s.onerror = () => {
      library = null;
      s.remove();
      reject({ type: 'network' });
    };
    document.head.append(s);
  });
  return library;
}

const openPeer = async (id) => {
  await loadPeer();
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, PEER_OPTIONS) : new Peer(PEER_OPTIONS);
    const timer = setTimeout(() => fail({ type: 'timeout' }), CONNECT_TIMEOUT);
    const fail = (err) => {
      clearTimeout(timer);
      peer.destroy();
      reject(err);
    };
    peer.once('error', fail);
    peer.once('open', () => {
      clearTimeout(timer);
      peer.off('error', fail);
      resolve(peer);
    });
  });
};

// Come setInterval, ma dice a fn per quanto la pagina è rimasta ferma (schermo bloccato, altra app):
// quel tempo non conta come silenzio degli altri.
function tick(every, fn) {
  let last = Date.now();
  return setInterval(() => {
    const now = Date.now(), late = now - last - every;
    last = now;
    fn(late > 1500 ? late : 0);
  }, every);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Apre una stanza. Con `resume` riprende lo stesso codice, dopo un ricaricamento o al posto di chi è sparito.
// Il codice può averlo un solo dispositivo per volta: lo garantisce il server. onDeposed: ora ce l'ha un altro.
// offline: niente server, si entra solo con invite().
export async function openRoom({ resume, offline, onMessage, onLeave, onDeposed }) {
  let peer, code = resume ?? randomCode();
  for (let attempt = 0; !offline; attempt++) {
    code = resume ?? randomCode();
    try {
      peer = await openPeer(PREFIX + code);
      break;
    } catch (err) {
      // Il server può tenere occupato il vecchio codice per qualche secondo.
      if (err.type !== 'unavailable-id' || attempt >= 4) throw err;
      if (resume) await wait(1000);
    }
  }

  const conns = new Set();
  const drop = (conn) => {
    if (!conns.delete(conn)) return;
    conn.close();
    onLeave(conn);
  };

  const attach = (conn) => {
    conn.on('data', (msg) => {
      conn.lastSeen = Date.now();
      if (msg && typeof msg === 'object' && msg.t !== 'pong') onMessage(conn, msg);
    });
    conn.on('close', () => drop(conn));
    conn.on('error', () => drop(conn));
  };
  const add = (conn) => {
    conn.lastSeen = Date.now();
    conns.add(conn);
  };
  peer?.on('connection', (conn) => {
    conn.on('open', () => add(conn));
    attach(conn);
  });
  peer?.on('error', (err) => (err.type === 'unavailable-id' ? onDeposed?.() : console.warn('PeerJS:', err.type)));
  // Chi è già collegato resta collegato; serve solo a far entrare altri.
  peer?.on('disconnected', () => setTimeout(() => !peer.destroyed && peer.disconnected && peer.reconnect(), 2000));

  const timer = tick(PING_EVERY, (asleep) => {
    if (peer?.disconnected && !peer.destroyed) peer.reconnect();
    for (const conn of conns) {
      conn.lastSeen += asleep;
      if (Date.now() - conn.lastSeen > (conn.local ? LOCAL_DEAD_AFTER : DEAD_AFTER)) drop(conn);
      else conn.send({ t: 'ping' });
    }
  });

  const shut = () => {
    peer?.destroy();
    for (const conn of conns) if (conn.local) conn.close();
  };

  return {
    code,
    offline: !!offline,
    // Invito per un ospite senza Internet (vedi local.js).
    invite: () => makeInvite(code, (conn) => {
      attach(conn);
      add(conn);
    }),
    send: (conn, msg) => conns.has(conn) && conn.send(msg),
    drop,
    // La pagina si chiude: si libera subito il codice, così gli altri non devono aspettare che il server se ne accorga.
    vanish() {
      clearInterval(timer);
      shut();
    },
    // last: messaggio di saluto a chi è collegato.
    close(last = { t: 'closed' }) {
      clearInterval(timer);
      for (const conn of conns) conn.send(last);
      setTimeout(shut, 300);
    },
  };
}

// Entra in una stanza e resta collegato, riprovando se la linea cade.
// onStatus: 'connecting' | 'open' | 'retrying' | { failed: motivo }
// onGone(ms): nessuno risponde più a questo codice; se ritorna true si smette, perché la stanza la riapriamo noi.
// patient: la stanza esiste di sicuro, quindi si insiste anche al primo ingresso.
export function joinRoom(code, { hello, onMessage, onStatus, onGone, patient = false }) {
  let peer, conn, stopped = false, everOpen = patient, lostAt = patient ? Date.now() : 0, lastSeen = 0, attempt = 0;

  const stop = () => {
    stopped = true;
    clearInterval(timer);
    peer?.destroy();
  };
  const fail = (reason) => {
    if (stopped) return;
    stop();
    onStatus({ failed: reason });
  };

  async function connect() {
    const mine = ++attempt;
    const current = () => !stopped && mine === attempt;
    try {
      if (!peer || peer.destroyed || peer.disconnected) {
        peer?.destroy();
        const p = await openPeer();
        if (!current()) return p.destroy();
        peer = p;
      }
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject({ type: 'timeout' }), CONNECT_TIMEOUT);
        peer.removeAllListeners('error');
        peer.on('error', reject);
        const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        c.on('open', () => {
          clearTimeout(t);
          if (!current()) return c.close();
          conn = c;
          everOpen = true;
          lostAt = 0;
          lastSeen = Date.now();
          c.send({ t: 'join', ...hello() });
          onStatus('open');
          resolve();
        });
        c.on('data', (msg) => {
          if (conn !== c || stopped) return;
          lastSeen = Date.now();
          if (msg.t === 'ping') c.send({ t: 'pong' });
          else onMessage(msg);
        });
        c.on('close', () => conn === c && lost());
        c.on('error', reject);
      });
    } catch (err) {
      if (!current()) return;
      if (!everOpen) return fail(err.type);
      peer?.destroy();
      if (err.type === 'peer-unavailable' && onGone?.(Date.now() - lostAt)) return stop();
      if (Date.now() - lostAt > GIVE_UP_AFTER) return fail('lost');
      await wait(2000);
      if (current()) connect();
    }
  }

  function lost() {
    if (stopped) return;
    const old = conn;
    conn = null;
    old?.close();
    lostAt = Date.now();
    onStatus('retrying');
    connect();
  }

  const timer = setInterval(() => conn && Date.now() - lastSeen > DEAD_AFTER && lost(), 1000);

  onStatus('connecting');
  connect();
  return {
    send: (msg) => conn?.open && conn.send(msg),
    drop: stop, // chiude senza salutare
    stop() {
      if (conn?.open) conn.send({ t: 'leave' });
      // Lascia partire il messaggio prima di chiudere.
      stopped = true;
      clearInterval(timer);
      setTimeout(() => peer?.destroy(), 300);
    },
  };
}

// Entra con un invito letto dal QR, senza server. onAnswer(testo): codice da mostrare a chi ospita.
// Se la linea cade non si può riprovare da soli: serve un nuovo invito.
export function joinLocal(invite, { hello, onMessage, onStatus, onAnswer }) {
  let conn, reply, timer, stopped = false, lastSeen = 0, since = 0, weak = false;
  const stop = () => {
    stopped = true;
    clearInterval(timer);
    conn?.close();
    reply?.cancel();
  };
  const fail = (reason) => {
    if (stopped) return;
    const secs = (t) => Math.round((Date.now() - t) / 1000);
    const detail = conn && `after ${secs(since)}s, silent ${secs(lastSeen)}s, ${conn.state()}`;
    stop();
    onStatus({ failed: reason, detail });
  };
  answerInvite(invite, (c) => {
    if (stopped) return c.close();
    conn = c;
    since = lastSeen = Date.now();
    timer = tick(1000, (asleep) => {
      lastSeen += asleep;
      const silent = Date.now() - lastSeen;
      if (silent > LOCAL_DEAD_AFTER) fail('local-lost');
      else if (silent > WEAK_AFTER !== weak) onStatus((weak = !weak) ? 'weak' : 'back');
    });
    c.on('data', (msg) => {
      if (stopped) return;
      lastSeen = Date.now();
      if (msg.t === 'ping') c.send({ t: 'pong' });
      else onMessage(msg);
    });
    c.on('close', () => fail('local-lost'));
    c.send({ t: 'join', ...hello() });
    onStatus('open');
  }).then((r) => {
    reply = r;
    if (stopped) r.cancel();
    else onAnswer(r.text);
  }, (err) => fail(err.type ?? 'local-lost'));
  return {
    send: (msg) => conn?.send(msg),
    drop: stop,
    stop() {
      conn?.send({ t: 'leave' });
      stopped = true;
      clearInterval(timer);
      setTimeout(stop, 300);
    },
  };
}
