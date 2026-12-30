// Tiene una copia completa del gioco sul dispositivo: si apre subito e anche senza Internet.
// La copia contiene sempre file della stessa versione. Le tre righe qui sotto le scrive tools/version.js.
const VERSION = 'c772bae1';
const INDEX = 'd9e240606b96f08139853e78e1a3172a20f48811000903edc4f9a996b2e60d94';
const FILES = ["js/config.js?v=e6e8bb17","js/drag.js?v=e6e8bb17","js/editions.js?v=e6e8bb17","js/engine.js?v=e6e8bb17","js/fx.js?v=e6e8bb17","js/local.js?v=e6e8bb17","js/looks.js?v=e6e8bb17","js/main.js?v=e6e8bb17","js/net.js?v=e6e8bb17","js/profile.js?v=e6e8bb17","js/room.js?v=e6e8bb17","js/scan.js?v=e6e8bb17","js/sound.js?v=e6e8bb17","js/sprites.js?v=e6e8bb17","js/table.js?v=e6e8bb17","js/ui.js?v=e6e8bb17","css/style.css?v=e6e8bb17","vendor/jsqr.min.js?v=e6e8bb17","vendor/peerjs.min.js?v=e6e8bb17","vendor/qrcode.mjs?v=e6e8bb17","fonts/jersey-10-latin-400-normal.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-32.png","icons/icon-512.png","manifest.webmanifest"];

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
