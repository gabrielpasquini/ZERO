// Tiene una copia completa del gioco sul dispositivo: si apre subito e anche senza Internet.
// La copia contiene sempre file della stessa versione. Le tre righe qui sotto le scrive tools/version.js.
const VERSION = '1aa12e76';
const INDEX = 'c57e0602aae184d7b76d5bd5c59e72f3428c8e8778a000cc2ffdbd36b7af9dfe';
const FILES = ["js/config.js?v=36fad50d","js/drag.js?v=36fad50d","js/editions.js?v=36fad50d","js/engine.js?v=36fad50d","js/fx.js?v=36fad50d","js/local.js?v=36fad50d","js/looks.js?v=36fad50d","js/main.js?v=36fad50d","js/net.js?v=36fad50d","js/profile.js?v=36fad50d","js/room.js?v=36fad50d","js/scan.js?v=36fad50d","js/sound.js?v=36fad50d","js/sprites.js?v=36fad50d","js/table.js?v=36fad50d","js/ui.js?v=36fad50d","css/style.css?v=36fad50d","vendor/jsqr.min.js?v=36fad50d","vendor/peerjs.min.js?v=36fad50d","vendor/qrcode.mjs?v=36fad50d","fonts/jersey-10-latin-400-normal.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-32.png","icons/icon-512.png","manifest.webmanifest"];

const CACHE = 'zero-' + VERSION;

self.addEventListener('install', (e) => e.waitUntil((async () => {
  // Se il sito è aggiornato solo a metà ci si ferma: si riproverà alla prossima visita.
  const index = await fetch('./', { cache: 'reload' });
  const hash = await crypto.subtle.digest('SHA-256', await index.clone().arrayBuffer());
  if (Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('') !== INDEX) throw new Error('versione incompleta');
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
  await cache.put('./', index);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith('zero-') && key !== CACHE) await caches.delete(key);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = request.mode === 'navigate' ? await cache.match('./') : await cache.match(request);
    if (kept) return kept;
    // Una pagina aperta prima di un aggiornamento può chiedere un file della versione vecchia.
    return fetch(request).catch(async () => (await cache.match(request, { ignoreSearch: true })) ?? Response.error());
  })());
});
