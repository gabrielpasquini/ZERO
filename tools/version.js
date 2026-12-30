// Aggiorna in index.html l'impronta dei file. Da eseguire (npm run version) dopo ogni modifica a js o css.
// Così il browser non mescola mai file vecchi in cache con file nuovi.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');

export function versioned(html = read('index.html')) {
  const files = [...readdirSync(new URL('js/', root)).sort().map((f) => `js/${f}`), 'vendor/qrcode.mjs'];
  const hash = createHash('sha256');
  for (const f of [...files, 'css/style.css', 'vendor/peerjs.min.js', 'vendor/jsqr.min.js']) hash.update(read(f));
  const v = hash.digest('hex').slice(0, 8);
  const imports = Object.fromEntries(files.map((f) => [`./${f}`, `./${f}?v=${v}`]));
  // I moduli si scaricano tutti insieme invece che uno dopo l'altro.
  const preloads = files.filter((f) => f !== 'vendor/qrcode.mjs').map((f) => `<link rel="modulepreload" href="${f}?v=${v}">`).join('');
  return html
    .replace(/<script type="importmap">[^]*?<\/script>(<link rel="modulepreload"[^>]*>)*/, `<script type="importmap">${JSON.stringify({ imports })}</script>${preloads}`)
    .replace(/(css\/style\.css|vendor\/peerjs\.min\.js|js\/main\.js)(\?v=\w+)?(?="(?: ?>|><))/g, `$1?v=${v}`);
}

// Il service worker con l'elenco dei file da tenere sul dispositivo.
export function worker(html, sw = read('sw.js')) {
  const v = html.match(/js\/main\.js\?v=(\w+)/)[1];
  const still = [...['fonts', 'icons'].flatMap((d) => readdirSync(new URL(d + '/', root)).sort().map((f) => `${d}/${f}`)).filter((f) => /\.(woff2|png)$/.test(f)), 'manifest.webmanifest'];
  const files = [...readdirSync(new URL('js/', root)).sort().map((f) => `js/${f}`), 'css/style.css', 'vendor/jsqr.min.js', 'vendor/peerjs.min.js', 'vendor/qrcode.mjs'].map((f) => `${f}?v=${v}`);
  const index = createHash('sha256').update(html).digest('hex');
  const all = createHash('sha256').update(html);
  for (const f of still) all.update(readFileSync(new URL(f, root)));
  return sw
    .replace(/^const VERSION = .*$/m, `const VERSION = '${all.digest('hex').slice(0, 8)}';`)
    .replace(/^const INDEX = .*$/m, `const INDEX = '${index}';`)
    .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify([...files, ...still])};`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = versioned();
  writeFileSync(new URL('index.html', root), html);
  writeFileSync(new URL('sw.js', root), worker(html));
}
