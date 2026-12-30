// Tiene una copia completa del gioco sul dispositivo: si apre subito e anche senza Internet.
// La copia contiene sempre file della stessa versione. Le tre righe qui sotto le scrive tools/version.js.
const VERSION = '01582a0d';
const INDEX = 'd790a89e5380ffd7b75caf58de5339659aecbb08099a310ab101d1c13606b844';
const FILES = ["js/config.js?v=9e5f60e6","js/drag.js?v=9e5f60e6","js/editions.js?v=9e5f60e6","js/engine.js?v=9e5f60e6","js/fx.js?v=9e5f60e6","js/local.js?v=9e5f60e6","js/looks.js?v=9e5f60e6","js/main.js?v=9e5f60e6","js/net.js?v=9e5f60e6","js/profile.js?v=9e5f60e6","js/room.js?v=9e5f60e6","js/scan.js?v=9e5f60e6","js/sound.js?v=9e5f60e6","js/sprites.js?v=9e5f60e6","js/table.js?v=9e5f60e6","js/ui.js?v=9e5f60e6","css/style.css?v=9e5f60e6","vendor/jsqr.min.js?v=9e5f60e6","vendor/peerjs.min.js?v=9e5f60e6","vendor/qrcode.mjs?v=9e5f60e6","fonts/jersey-10-latin-400-normal.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-32.png","icons/icon-512.png","manifest.webmanifest"];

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
