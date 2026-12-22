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
  for (const f of [...files, 'css/style.css', 'vendor/peerjs.min.js']) hash.update(read(f));
  const v = hash.digest('hex').slice(0, 8);
  const imports = Object.fromEntries(files.map((f) => [`./${f}`, `./${f}?v=${v}`]));
  // I moduli si scaricano tutti insieme invece che uno dopo l'altro.
  const preloads = files.filter((f) => f !== 'vendor/qrcode.mjs').map((f) => `<link rel="modulepreload" href="${f}?v=${v}">`).join('');
  return html
    .replace(/<script type="importmap">[^]*?<\/script>(<link rel="modulepreload"[^>]*>)*/, `<script type="importmap">${JSON.stringify({ imports })}</script>${preloads}`)
    .replace(/(css\/style\.css|vendor\/peerjs\.min\.js|js\/main\.js)(\?v=\w+)?(?="(?: ?>|><))/g, `$1?v=${v}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(new URL('index.html', root), versioned());
