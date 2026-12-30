// Collegamento senza Internet: i due dispositivi si scambiano i dati di WebRTC mostrandosi un QR a vicenda.
// Il QR contiene solo l'indispensabile, il resto della descrizione si ricostruisce da un modello.

const GATHER_TIME = 3000;
const OPEN_TIME = 20000; // dopo la lettura della risposta
const MARK = '~';

// Prima gli indirizzi della rete locale, poi quelli nascosti dal browser (.local), poi gli altri.
const rank = (ip) => (/^(192\.168|10|172\.(1[6-9]|2\d|3[01]))\./.test(ip) ? 0 : ip.endsWith('.local') ? 1 : ip.includes(':') ? 3 : 2);

const toBytes = (hex) => hex.split(':').map((h) => parseInt(h, 16));
const encode = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const decode = (text) => [...atob(text.replaceAll('-', '+').replaceAll('_', '/'))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');

// code: stanza. id: quale invito, per non accettare la risposta a uno vecchio.
export function pack(sdp, { code, id }) {
  const get = (re) => sdp.match(re)?.[1] ?? '';
  const spots = [...sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)]
    .map(([, ip, port]) => ({ ip, port }))
    .filter(({ ip }) => !/^(fe80|169\.254|127\.|::1$)/i.test(ip))
    .sort((a, b) => rank(a.ip) - rank(b.ip))
    .slice(0, 4);
  if (!spots.length) throw { type: 'no-network' };
  return [
    '', code, id, get(/^a=ice-ufrag:(\S+)/m), get(/^a=ice-pwd:(\S+)/m), encode(toBytes(get(/^a=fingerprint:sha-256 (\S+)/im))),
    spots.map(({ ip, port }) => `${ip}_${port}`).join(','),
  ].join(MARK);
}

// Accetta anche un indirizzo completo con il codice dopo il #. Ritorna null se non è un nostro codice.
export function unpack(text) {
  const m = String(text).match(/~([A-Z]{4})~(\w{1,8})~([\w+/]{4,256})~([\w+/]{22,256})~([\w-]{43})~([\w.:,-]+)$/);
  if (!m) return null;
  const [, code, id, ufrag, pwd, print, places] = m;
  const spots = places.split(',').map((s) => s.match(/^([\w.:-]+)_(\d{1,5})$/)).filter(Boolean).slice(0, 8);
  if (!spots.length) return null;
  return { code, id, ufrag, pwd, print: decode(print), spots: spots.map(([, ip, port]) => ({ ip, port })) };
}

// L'iPhone che fa da hotspot non dice il proprio indirizzo sulla rete che crea, e gli ospiti spesso lo nascondono.
// Quella rete però usa sempre gli stessi: 172.20.10.1 il telefono, da .2 a .14 chi si collega. Si provano tutti.
export function guesses(type, spots) {
  if (spots.some(({ ip }) => ip.startsWith('172.20.10.'))) return [];
  const last = type === 'offer' ? [1] : Array.from({ length: 13 }, (_, i) => i + 2);
  const ports = [...new Set(spots.filter(({ ip }) => !ip.includes(':')).map(({ port }) => port))].slice(0, 2);
  return ports.flatMap((port) => last.map((n) => ({ ip: `172.20.10.${n}`, port })));
}

const describe = (type, { ufrag, pwd, print, spots }) => ({
  type,
  sdp: [
    'v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, `a=fingerprint:sha-256 ${print}`,
    `a=setup:${type === 'offer' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144',
    ...[...spots, ...guesses(type, spots)].map(({ ip, port }, i) => `a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${ip} ${port} typ host`),
    '',
  ].join('\r\n'),
});

const gathered = (pc) => new Promise((resolve) => {
  if (pc.iceGatheringState === 'complete') return resolve();
  setTimeout(resolve, GATHER_TIME);
  pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && resolve());
});

// Stessa forma delle connessioni di PeerJS usata da net.js.
function wire(pc, channel) {
  // I messaggi possono arrivare prima che chi li aspetta sia pronto: si tengono da parte.
  const early = [];
  const on = { data: (msg) => early.push(msg), close() {} };
  let closed = false;
  // Un indirizzo che spunta dopo (l'iPhone si accorge tardi della rete dell'hotspot) passa dal canale già aperto.
  const send = (msg) => channel.readyState === 'open' && channel.send(JSON.stringify(msg));
  const late = [];
  const tell = () => channel.readyState === 'open' && late.splice(0).forEach((spot) => send({ spot }));
  pc.addEventListener('icecandidate', ({ candidate }) => {
    if (!candidate?.candidate) return;
    late.push(candidate.toJSON());
    tell();
  });
  channel.addEventListener('open', tell);
  const close = () => {
    if (closed) return;
    closed = true;
    pc.close();
    on.close();
  };
  channel.onmessage = (e) => {
    try {
      const msg = JSON.parse(e.data);
      if (msg?.spot) pc.addIceCandidate(msg.spot).catch(() => {});
      else on.data(msg);
    } catch (err) {
      console.warn('Messaggio non valido:', err);
    }
  };
  channel.onclose = close;
  return {
    local: true,
    on(type, fn) {
      on[type] = fn;
      if (type === 'data') queueMicrotask(() => early.splice(0).forEach(fn));
    },
    send,
    // Per capire che cosa non va quando la linea cade.
    state: () => pc.iceConnectionState,
    close,
  };
}

// Chi ospita: prepara un invito per un solo ospite. onOpen(conn) arriva quando è collegato.
export async function makeInvite(code, onOpen) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  const channel = pc.createDataChannel('zero');
  const conn = wire(pc, channel);
  let open;
  const opened = new Promise((resolve) => (open = resolve));
  channel.onopen = () => {
    onOpen(conn);
    open();
  };
  const id = Math.random().toString(36).slice(2, 5);
  try {
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const text = pack(pc.localDescription.sdp, { code, id });
    let used = false;
    return {
      text,
      // Ritorna false se il codice letto non risponde a questo invito.
      async accept(answer) {
        const a = unpack(answer);
        if (used || !a || a.code !== code || a.id !== id) return false;
        used = true;
        await pc.setRemoteDescription(describe('answer', a));
        // In caso di errore, gli indirizzi dei due telefoni aiutano a capire che cosa non va.
        const places = [unpack(text), a].map((x) => x.spots.map(({ ip }) => (ip.endsWith('.local') ? 'hidden' : ip)).join(' ')).join(' / ');
        await Promise.race([opened, new Promise((_, reject) => setTimeout(() => reject({ type: 'timeout', places }), OPEN_TIME))]);
        return true;
      },
      // Butta un invito rimasto senza risposta.
      cancel: () => channel.readyState !== 'open' && conn.close(),
    };
  } catch (err) {
    conn.close();
    throw err;
  }
}

// L'ospite: prepara la risposta all'invito letto. onOpen(conn) arriva quando chi ospita l'ha letta.
export async function answerInvite(invite, onOpen) {
  const pc = new RTCPeerConnection({ iceServers: [] });
  pc.ondatachannel = ({ channel }) => {
    const conn = wire(pc, channel);
    if (channel.readyState === 'open') onOpen(conn);
    else channel.onopen = () => onOpen(conn);
  };
  try {
    await pc.setRemoteDescription(describe('offer', invite));
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    return { text: pack(pc.localDescription.sdp, invite), cancel: () => pc.close() };
  } catch (err) {
    pc.close();
    throw err;
  }
}
