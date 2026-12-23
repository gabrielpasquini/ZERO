// Tutta la grafica è disegnata qui, pixel per pixel, e ingrandita dal CSS senza sfumature.
// I disegni si rileggono subito dopo: tenerli fuori dalla scheda video è molto più rapido.
import { AVATARS, BACKS, FOOL_ART, FRUITS, INKS, REACTIONS } from './looks.js';

const CPU = { willReadFrequently: true };

export const INK = '#1b1626';
export const CREAM = '#fbeecb';
export const PALETTE = {
  r: { base: '#d4322f', dark: '#9c1f33', light: '#ef5b45' },
  y: { base: '#eba92a', dark: '#bd7420', light: '#fccb52' },
  g: { base: '#3f9a4c', dark: '#246b4b', light: '#6dbd55' },
  b: { base: '#2c79c4', dark: '#23509a', light: '#53a5e0' },
  w: { base: '#2d2440', dark: '#1b1626', light: '#463a60' },
  // Lato scuro
  o: { base: '#d9622b', dark: '#8f3327', light: '#f58a3c' },
  p: { base: '#c93d86', dark: '#7d2268', light: '#ec6aa8' },
  t: { base: '#1f9a96', dark: '#156072', light: '#45c9b0' },
  v: { base: '#7a4fc0', dark: '#472c86', light: '#a37be6' },
};
// Modalità per daltonici: colori che si distinguono con ogni tipo di vista e, sulle carte, il seme in grande.
const SAFE = {
  r: { base: '#c8450c', dark: '#852a10', light: '#ee7a35' }, y: { base: '#f0d43c', dark: '#b8962a', light: '#fff08a' },
  g: { base: '#00806a', dark: '#00524c', light: '#3fc0a0' }, b: { base: '#2f6fd0', dark: '#1f3f8c', light: '#79b4f2' },
  o: { base: '#d9622b', dark: '#8f3327', light: '#f58a3c' }, p: { base: '#e08fbe', dark: '#a3557f', light: '#ffc4e2' },
  t: { base: '#0f7f86', dark: '#0c4a5c', light: '#45c9c0' }, v: { base: '#4b2f8f', dark: '#2b1a5c', light: '#8d6fd0' },
};
const USUAL = Object.fromEntries(Object.keys(SAFE).map((c) => [c, PALETTE[c]]));
export let bigSuits = false;
export function setBigSuits(on) {
  if (on === bigSuits) return;
  bigSuits = on;
  Object.assign(PALETTE, on ? SAFE : USUAL);
  cache.clear();
}

export const COLOR_NAMES = {
  r: 'Rosso', y: 'Giallo', g: 'Verde', b: 'Blu',
  o: 'Arancio', p: 'Rosa', t: 'Turchese', v: 'Viola',
};

export const CARD_W = 38;
export const CARD_H = 56;

const GLYPHS = {
  0: '.###.|#...#|#...#|#...#|#...#|#...#|.###.',
  1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
  2: '.###.|#...#|....#|...#.|..#..|.#...|#####',
  3: '.###.|#...#|....#|..##.|....#|#...#|.###.',
  4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.',
  5: '#####|#....|####.|....#|....#|#...#|.###.',
  6: '.###.|#....|#....|####.|#...#|#...#|.###.',
  7: '#####|....#|....#|...#.|..#..|..#..|..#..',
  8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.',
  9: '.###.|#...#|#...#|.####|....#|....#|.###.',
  '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
  Z: '#####|....#|...#.|..#..|.#...|#....|#####',
  E: '#####|#....|#....|####.|#....|#....|#####',
  R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
};
const SMALL = {
  0: '###|#.#|#.#|#.#|###',
  1: '.#.|##.|.#.|.#.|###',
  2: '###|..#|###|#..|###',
  3: '###|..#|.##|..#|###',
  4: '#.#|#.#|###|..#|..#',
  5: '###|#..|###|..#|###',
  6: '###|#..|###|#.#|###',
  7: '###|..#|..#|.#.|.#.',
  8: '###|#.#|###|#.#|###',
  9: '###|#.#|###|..#|###',
  '+': '...|.#.|###|.#.|...',
};

// I quattro semi: coppe, denari, bastoni e spade, così i colori si distinguono anche senza vederli.
const SUITS = {
  r: '#######|#.....#|#.....#|.#...#.|..###..|...#...|..###..', // coppa
  y: '..###..|.#...#.|#..#..#|#.###.#|#..#..#|.#...#.|..###..', // denaro
  g: '....##.|...####|...####|..####.|.###...|###....|##.....', // bastone
  b: '.....##|....###|#..###.|.####..|..##...|.#.##..|#....#.', // spada
  o: '...#...|..##...|..###..|.##.##.|.#...#.|.##.##.|..###..', // fiamma
  p: '.##.##.|#######|#######|#######|.#####.|..###..|...#...', // cuore
  t: '...#...|..###..|.#####.|#######|.#####.|..###..|...#...', // diamante
  v: '..###..|.###...|###....|###....|###...#|.#####.|..###..', // luna
};

// Piccoli segni in alto a destra.
const MARKS = {
  spin: '.####..|#....#.|#.##..#|#.#.#.#|#..##.#|.#....#|..####.',
  power: '...##..|..##...|.##....|.#####.|...##..|..##...|.##....',
  pass: '..#....|.######|..#....|.......|....#..|######.|....#..',
};

const parse = (text) => text.split('|').map((row) => [...row].map((c) => c === '#'));

// Scale3x / Scale2x: ingrandiscono un disegno arrotondando gli angoli, senza creare sfumature.
function scale(grid, k) {
  const at = (x, y) => !!grid[y]?.[x];
  const out = Array.from({ length: grid.length * k }, () => []);
  grid.forEach((row, y) =>
    row.forEach((e, x) => {
      const [a, b, c, d, f, g, h, i] = [at(x - 1, y - 1), at(x, y - 1), at(x + 1, y - 1), at(x - 1, y), at(x + 1, y), at(x - 1, y + 1), at(x, y + 1), at(x + 1, y + 1)];
      const db = d === b && d !== h && b !== f;
      const bf = b === f && b !== d && f !== h;
      const dh = d === h && d !== b && h !== f;
      const hf = h === f && d !== h && b !== f;
      const cell =
        k === 2
          ? [db ? d : e, bf ? f : e, dh ? d : e, hf ? f : e]
          : [
              db ? d : e, (db && e !== c) || (bf && e !== a) ? b : e, bf ? f : e,
              (db && e !== g) || (dh && e !== a) ? d : e, e, (bf && e !== i) || (hf && e !== c) ? f : e,
              dh ? d : e, (dh && e !== i) || (hf && e !== g) ? h : e, hf ? f : e,
            ];
      cell.forEach((v, n) => (out[y * k + Math.floor(n / k)][x * k + (n % k)] = v));
    }),
  );
  return out;
}

// Simboli grandi, costruiti con poche forme su una griglia di 21x21.
function shape(draw, size = 21) {
  const g = Array.from({ length: size }, () => Array(size).fill(false));
  const paint = (test, on = true) => g.forEach((row, y) => row.forEach((_, x) => test(x, y) && (row[x] = on)));
  draw({
    paint,
    disc: (cx, cy, r, on) => paint((x, y) => Math.hypot(x - cx, y - cy) <= r, on),
    ring: (cx, cy, r, w) => paint((x, y) => { const d = Math.hypot(x - cx, y - cy); return d <= r && d > r - w; }),
    rect: (x0, y0, w, h, on) => paint((x, y) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h, on),
    line: (x1, y1, x2, y2, w, on) => paint((x, y) => {
      const k = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2)));
      return Math.hypot(x - x1 - k * (x2 - x1), y - y1 - k * (y2 - y1)) <= w / 2;
    }, on),
    text: (value, k, cx, cy, on) => {
      const w = word(value, k);
      const x0 = Math.round(cx - w[0].length / 2), y0 = Math.round(cy - w.length / 2);
      w.forEach((row, y) => row.forEach((v, x) => v && g[y0 + y] && x0 + x >= 0 && x0 + x < size && (g[y0 + y][x0 + x] = on)));
    },
  });
  return g;
}

const arrow = (d, x1, y1, x2, y2, w = 3, head = 5) => {
  d.line(x1, y1, x2, y2, w);
  const a = Math.atan2(y2 - y1, x2 - x1);
  for (const s of [-1, 1]) d.line(x2, y2, x2 - head * Math.cos(a + s * 0.8), y2 - head * Math.sin(a + s * 0.8), w);
};
const cross = (d) => {
  d.ring(10, 10, 8, 2);
  for (const [a, b, c, e] of [[10, 0, 10, 5], [10, 15, 10, 20], [0, 10, 5, 10], [15, 10, 20, 10]]) d.line(a, b, c, e, 2);
};
const drop = (d) => {
  d.disc(10, 13, 7);
  d.paint((x, y) => y < 13 && y >= 0 && Math.abs(x - 10) <= (y + 1) * 0.52);
};
const burst = (d) => d.paint((x, y) => Math.hypot(x - 10, y - 10) <= 9 + 1.6 * Math.cos(Math.atan2(y - 10, x - 10) * 8));
const person = (d, x, y) => {
  d.disc(x, y, 3);
  d.paint((i, j) => j > y + 3 && j <= y + 10 && Math.hypot((i - x) / 5, (j - y - 9) / 5) <= 1);
};

const ICONS = {
  skip: (d) => { d.ring(10, 10, 10.4, 3.4); d.line(4, 4, 16, 16, 3); },
  rev: (d) => { arrow(d, 5, 6, 19, 6); arrow(d, 15, 14, 1, 14); },
  skipall: (d) => { d.ring(10, 10, 10.4, 2.4); d.ring(10, 10, 6, 2); d.line(3, 3, 17, 17, 3); },
  skip2: (d) => { d.ring(6, 6, 6.4, 2.4); d.line(3, 3, 9, 9, 2); d.ring(14, 14, 6.4, 2.4); d.line(11, 11, 17, 17, 2); },
  flip: (d) => { d.rect(4, 1, 13, 19); d.paint((x, y) => x > 5 && x < 15 && y > 2 && y < 18 && x + y * 0.5 > 15, false); },
  all: (d) => { for (const x of [0, 7, 14]) d.rect(x, 0, 6, 10); arrow(d, 10, 11, 10, 18, 3, 6); },
  roulette: (d) => { d.ring(10, 10, 10.4, 2); d.paint((x, y) => Math.hypot(x - 10, y - 10) < 8 && Math.floor((Math.atan2(y - 10, x - 10) / Math.PI + 1) * 4 + 0.01) % 2 === 0); d.disc(10, 10, 2.5); },
  swap: (d) => { arrow(d, 5, 19, 5, 2); arrow(d, 15, 1, 15, 18); },
  hit1: (d) => { burst(d); d.text('1', 1, 10.5, 10.5, false); },
  hit2: (d) => { burst(d); d.text('2', 1, 10.5, 10.5, false); },
  attack: (d) => { cross(d); d.disc(10, 10, 3); },
  revskip: (d) => { arrow(d, 3, 4, 18, 4); d.ring(10, 14, 6.4, 2.4); d.line(7, 11, 13, 17, 2); },
  allflip: (d) => { d.line(13, 0, 5, 11, 4); d.line(5, 11, 15, 9, 4); d.line(15, 9, 7, 20, 4); },
  spin: (d) => d.paint((x, y) => { const r = Math.hypot(x - 10, y - 10); return r <= 10.4 && (Math.atan2(y - 10, x - 10) / (2 * Math.PI) + 1 + r / 6.4) % 1 < 0.55; }),
  point: (d) => { d.rect(1, 7, 19, 5); d.rect(1, 7, 11, 12); d.rect(3, 4, 5, 4); for (const y of [12, 15]) d.rect(7, y, 5, 1, false); },
  pileup: (d) => [2, 7, 12, 17].forEach((y, i) => d.rect([4, 1, 5, 2][i], y, 14, 3)),
  together: (d) => { d.ring(6, 10, 6.4, 2.6); d.ring(14, 10, 6.4, 2.6); },
  team: (d) => { person(d, 5, 6); person(d, 15, 6); },
  two: (d) => { d.rect(2, 1, 11, 15); d.rect(4, 3, 7, 11, false); d.rect(8, 5, 11, 15); },
  clear: (d) => { for (const a of [0, 1, 2]) { const [x, y] = [Math.cos(a * Math.PI / 3 + Math.PI / 2) * 10, Math.sin(a * Math.PI / 3 + Math.PI / 2) * 10]; d.line(10 - x, 10 - y, 10 + x, 10 + y, 2); } d.ring(10, 10, 6, 1.6); },
  give: (d) => { d.rect(2, 8, 17, 12); d.rect(0, 5, 21, 5); d.rect(9, 5, 3, 15, false); d.ring(7, 3, 3.4, 1.8); d.ring(13, 3, 3.4, 1.8); },
  dare: (d) => { d.paint((x, y) => y <= 13 && Math.abs(x - 10) <= 3.6 - y * 0.14); d.disc(10, 18, 2.4); },
  until: (d) => { d.ring(8, 8, 8.4, 2.8); d.line(14, 14, 19, 19, 4); d.disc(8, 8, 2.6); },
  rain1: (d) => { drop(d); d.text('1', 1, 10.5, 13, false); },
  rain2: (d) => { drop(d); d.text('2', 1, 10.5, 13, false); },
};
ICONS.wdare = ICONS.dare;
// Cappello a sonagli
ICONS.fool = (d) => {
  for (const [x, y] of [[2, 9], [10, 2], [18, 9]]) {
    d.line(x, y, 10, 14, 5);
    d.disc(x, y, 2.4);
  }
  d.rect(3, 16, 15, 4);
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', CPU)];
}

function stamp(ctx, grid, x, y, color) {
  ctx.fillStyle = color;
  grid.forEach((row, j) => row.forEach((on, i) => on && ctx.fillRect(x + i, y + j, 1, 1)));
}

// Disegno chiaro con contorno scuro e ombra in basso.
function outlined(ctx, grid, x, y, color, shadow = 1) {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) stamp(ctx, grid, x + dx, y + dy, INK);
  for (let s = 1; s <= shadow; s++) for (const dx of [-1, 0, 1]) stamp(ctx, grid, x + dx, y + 1 + s, INK);
  stamp(ctx, grid, x, y, color);
}

function word(chars, k) {
  const grids = [...chars].map((c) => (k === 1 ? parse(GLYPHS[c]) : scale(parse(GLYPHS[c]), k)));
  return grids[0].map((_, y) => grids.flatMap((g, i) => (i ? [false, ...g[y]] : g[y])));
}

function rounded(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y, w - 4, h);
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillRect(x, y + 2, w, h - 4);
}

function blank(palette) {
  const [c, ctx] = canvas(CARD_W, CARD_H);
  rounded(ctx, 0, 0, CARD_W, CARD_H, INK);
  rounded(ctx, 1, 1, CARD_W - 2, CARD_H - 2, CREAM);
  rounded(ctx, 3, 3, CARD_W - 6, CARD_H - 6, palette.base);
  ctx.fillStyle = palette.light;
  ctx.fillRect(5, 3, CARD_W - 10, 1);
  ctx.fillRect(3, 5, 1, CARD_H - 10);
  // Retino in basso, come una stampa economica.
  ctx.fillStyle = palette.dark;
  for (let y = 34; y < CARD_H - 4; y++) {
    const gap = y < 40 ? 4 : 2;
    for (let x = 4; x < CARD_W - 4; x++) if ((x + (y % 2) * (gap / 2)) % gap === 0 && (gap === 2 || y % 2 === 0)) ctx.fillRect(x, y, 1, 1);
  }
  ctx.fillRect(5, CARD_H - 4, CARD_W - 10, 1);
  return [c, ctx];
}

function corners(ctx, label, main, other, onlyTop = false) {
  const draw = (suit) => {
    let x = 5;
    for (const ch of label) {
      stamp(ctx, parse(SMALL[ch]), x + 1, 6, INK);
      stamp(ctx, parse(SMALL[ch]), x, 5, CREAM);
      x += 4;
    }
    if (suit) {
      const y = label ? 11 : 5;
      stamp(ctx, parse(SUITS[suit]), 5, y + 1, INK);
      stamp(ctx, parse(SUITS[suit]), 4, y, CREAM);
    }
  };
  draw(main);
  if (onlyTop) return;
  ctx.save();
  ctx.translate(CARD_W, CARD_H);
  ctx.rotate(Math.PI);
  draw(other ?? main);
  ctx.restore();
}

// Spicchio d'arancia ovale: è lo zero del titolo e il dorso delle carte.
function slice(ctx, cx, cy, rx, ry, [rind, spot, pulp, heart] = BACKS.arancia.slice) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = Math.hypot(x / (rx + 0.4), y / (ry + 0.4));
      if (d > 1) continue;
      const a = Math.atan2(y / ry, x / rx);
      const seg = Math.abs(((a / (Math.PI / 4) + 8.5) % 1) - 0.5);
      let color = rind;
      if (d <= 0.86) color = CREAM;
      if (d <= 0.76) color = seg < 0.07 / Math.max(d, 0.2) ? CREAM : (x * 7 + y * 13) % 11 === 0 ? spot : d > 0.55 ? pulp : heart;
      if (d <= 0.16) color = CREAM;
      ctx.fillStyle = color;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

function quarters(ctx, colors) {
  const cx = 19, cy = 28;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sy], i) => {
    const c = colors[i];
    for (let y = 0; y < 17; y++)
      for (let x = 0; x < 13; x++) {
        if ((x / 13) ** 2 + (y / 17) ** 2 > 1) continue;
        ctx.fillStyle = PALETTE[c].base;
        ctx.fillRect(sx < 0 ? cx - 1 - x : cx + x, sy < 0 ? cy - 1 - y : cy + y, 1, 1);
      }
  });
}

// Simbolo centrale di una carta.
function symbol(value) {
  if (ICONS[value]) return shape(ICONS[value]);
  const plus = value.match(/\+\d+$/)?.[0] ?? { all1: '+1', all2: '+2' }[value];
  if (plus === '+10') {
    // Tre cifre: il più resta piccolo per stare nella carta.
    const small = parse(GLYPHS['+']);
    return word('10', 2).map((row, y) => [...(small[y - 4] ?? Array(5).fill(false)), ...row]);
  }
  if (plus) return word(plus, 2);
  return word(value, 3);
}

function drawCard({ color, value, mark, alt, night }) {
  const [c, ctx] = blank(PALETTE[color]);
  // Il seme in grande occupa il fondo della carta: il disegno centrale sale.
  const big = bigSuits && color !== 'w';
  const up = big ? 7 : 0;
  const put = (grid, cy = CARD_H / 2 - up) => outlined(ctx, grid, Math.round((CARD_W - grid[0].length) / 2), Math.round(cy - grid.length / 2), CREAM);
  const above = { 'r+4': 'rev', 't+2': 'attack', 't+4': 'attack', 'team+4': 'team', all1: 'team', all2: 'team' }[value];
  const label = /^\d$/.test(value) ? value : (value.match(/\+\d+$/)?.[0] ?? '');

  if (color === 'w') quarters(ctx, night ? 'optv' : 'rygb');
  if (alt && alt.color !== color) {
    // Carta flessibile: mezza carta dell'altro colore.
    ctx.fillStyle = PALETTE[alt.color].base;
    for (let y = 0; y < CARD_H - 8; y++) for (let x = 0; x < CARD_W - 8; x++) if (x + y * 0.66 > 32) ctx.fillRect(4 + x, 4 + y, 1, 1);
  }
  if (color === 'w' && value === 'wild') {
    [[9, 16], [22, 16], [9, 33], [22, 33]].forEach(([x, y], i) => stamp(ctx, parse(SUITS[(night ? 'optv' : 'rygb')[i]]), x, y, CREAM));
  } else if (above && !big) {
    put(symbol(above), 20);
    put(symbol(value), 40);
  } else put(symbol(value));
  if (big) {
    const suits = alt && alt.color !== color ? [color, alt.color] : [color];
    suits.forEach((c, i) => outlined(ctx, scale(parse(SUITS[c]), 2), suits.length > 1 ? 4 + i * 16 : 12, CARD_H - 18, CREAM));
  }
  corners(ctx, above && !big ? '' : label, color === 'w' ? null : color, alt && alt.color !== color ? alt.color : null, big);
  if (mark && MARKS[mark]) outlined(ctx, parse(MARKS[mark]), CARD_W - 13, 6, PALETTE.y.light);
  if (alt && alt.color === color) outlined(ctx, parse(MARKS.power), CARD_W - 13, 6, PALETTE.y.light);
  return c;
}

function drawBack({ base, slice: tones, tile, ink }) {
  const [c, ctx] = blank(PALETTE[base]);
  if (tones) {
    slice(ctx, 19, 28, 11, 17, tones);
    return c;
  }
  // Motivo ripetuto dentro una cornice.
  const grid = parse(tile);
  for (let row = 0; row < 5; row++) for (let col = 0; col < 3; col++) {
    stamp(ctx, grid, 7 + col * 9, 7 + row * 9, INK);
    stamp(ctx, grid, 6 + col * 9, 6 + row * 9, ink);
  }
  return c;
}

// Disegno a lettere di 14x14 (vedi looks.js), con il contorno scuro.
function painted(art, bg) {
  const [c, ctx] = canvas(16, 16);
  if (bg) rounded(ctx, 0, 0, 16, 16, bg);
  const rows = art.split('|').map((r) => (r.length === 7 ? r + [...r].reverse().join('') : r));
  for (const pass of bg ? [1] : [0, 1]) rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return;
    ctx.fillStyle = pass ? INKS[ch] : INK;
    if (pass) ctx.fillRect(x + 1, y + 1, 1, 1);
    else ctx.fillRect(x, y, 3, 3);
  }));
  return c;
}

function drawFruit(name) {
  const [c, ctx] = canvas(16, 16);
  const skin = FRUITS[name], dark = { y: 'Y', o: 'O', g: 'G', p: 'P', r: 'R', G: 'T' }[skin];
  rounded(ctx, 0, 0, 16, 16, '#33304f');
  const long = name === 'Limone' || name === 'Cedro' ? 1.2 : 1;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (Math.hypot((x - 7.5) / long, (y - 9)) > 5.4) continue;
    ctx.fillStyle = INKS[x + y > 20 || y > 12 ? dark : skin];
    ctx.fillRect(x, y, 1, 1);
  }
  const dot = (color, ...spots) => { ctx.fillStyle = INKS[color]; for (const s of spots) ctx.fillRect(...s); };
  dot('n', [8, 2, 1, 2]);
  dot('g', [9, 1, 4, 2], [10, 3, 2, 1]);
  dot('k', [5, 7, 1, 3], [10, 7, 1, 3], [7, 11, 2, 1]);
  dot('w', [4, 5, 2, 1]);
  return c;
}

// Ingrandita a pixel interi, così resta nitida anche quando la carta ruota.
function enlarge(c, k = 5) {
  const [big, ctx] = canvas(c.width * k, c.height * k);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, 0, 0, big.width, big.height);
  return big;
}

const cache = new Map();
const cached = (key, draw) => {
  if (!cache.has(key)) cache.set(key, `url(${draw().toDataURL()})`);
  return cache.get(key);
};

const cardKey = (c) => [c.color, c.value, c.mark, c.alt?.color, c.alt?.value, c.night].join();
// Le immagini restano della loro misura minima e le ingrandisce il CSS: meno memoria e nessuna attesa.
// dim: versione scurita per le carte non giocabili (un filtro CSS su ogni carta peserebbe sul telefono).
export const cardImage = (card, dim = false) =>
  cached(cardKey(card) + (dim ? 'dim' : ''), () => {
    const c = drawCard(card);
    if (dim) {
      const ctx = c.getContext('2d', CPU);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return c;
  });
export const backImage = (name) => cached('back' + (BACKS[name] ? name : 'arancia'), () => drawBack(BACKS[name] ?? BACKS.arancia));

export const avatarImage = (name) =>
  cached('avatar' + name, () => (FRUITS[name] ? drawFruit(name) : painted((AVATARS[name] ?? AVATARS.gatto).art, (AVATARS[name] ?? AVATARS.gatto).bg)));
// Un matto: figurina quadrata, o carta intera.
export const foolImage = (name, color) => cached('fool' + name, () => painted(FOOL_ART[name], PALETTE[color].dark));
export const foolCard = (name, color) =>
  cached('foolcard' + name, () => {
    const [c, ctx] = blank(PALETTE[color]);
    ctx.fillStyle = CREAM;
    ctx.fillRect(4, 13, 30, 30);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(painted(FOOL_ART[name], PALETTE.w.base), 1, 1, 14, 14, 5, 14, 28, 28);
    for (const y of [5, 46]) stamp(ctx, parse('#...#...#|##.###.##|#########|#########'), 14, y, PALETTE.y.light);
    return c;
  });
export const reactionImage = (k) => cached('reaction' + k, () => painted(REACTIONS[k].art));

// Carta in miniatura, per le mani degli altri: dorso o faccia.
export const miniImage = (card, back) =>
  cached('mini' + (card ? card.color : (BACKS[back] ? back : 'arancia') + 'back'), () => {
    const [c, ctx] = canvas(11, 16);
    const style = BACKS[back] ?? BACKS.arancia;
    const { base, light } = PALETTE[card?.color ?? style.base];
    ctx.fillStyle = INK;
    ctx.fillRect(1, 0, 9, 16);
    ctx.fillRect(0, 1, 11, 14);
    ctx.fillStyle = CREAM;
    ctx.fillRect(1, 1, 9, 14);
    ctx.fillStyle = base;
    ctx.fillRect(2, 2, 7, 12);
    ctx.fillStyle = card ? light : (style.slice?.[0] ?? style.ink);
    ctx.fillRect(4, 4, 3, 8);
    ctx.fillRect(3, 5, 5, 6);
    if (!card) {
      ctx.fillStyle = style.slice?.[2] ?? base;
      ctx.fillRect(4, 6, 3, 4);
    }
    return c;
  });

const tone = (hex, k) => `rgb(${[1, 3, 5].map((i) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k))).join()})`;

// Riquadro a pixel con angoli a gradini, usato come border-image a 9 parti (fette da 5 pixel).
// raised: pulsante con spessore; pressed: lo stesso, schiacciato; altrimenti pannello piatto.
export const frameImage = (fill, { edge, raised = false, pressed = false } = {}) =>
  cached(['frame', fill, edge, raised, pressed].join(), () => {
    const [c, ctx] = canvas(15, 15);
    const box = (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x + 2, y, w - 4, h);
      ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
      ctx.fillRect(x, y + 2, w, h - 4);
    };
    const top = pressed ? 2 : 0;
    if (raised) box(0, 2, 15, 13, tone(fill, 0.5));
    else if (edge) box(0, 1, 15, 14, 'rgba(8,10,16,.5)');
    const h = raised ? 13 : edge ? 14 : 15;
    box(0, top, 15, h, edge ?? fill);
    if (edge) box(1, top + 1, 13, h - 2, fill);
    if (raised) {
      ctx.fillStyle = tone(fill, 1.25);
      ctx.fillRect(2, top, 11, 1);
    }
    return enlarge(c, 8);
  });

export const suitImage = (color) =>
  cached('suit' + color, () => {
    const [c, ctx] = canvas(11, 11);
    rounded(ctx, 0, 0, 11, 11, INK);
    rounded(ctx, 1, 1, 9, 9, PALETTE[color].base);
    if (SUITS[color]) stamp(ctx, parse(SUITS[color]), 2, 2, CREAM);
    return enlarge(c);
  });

export const markImage = (name) =>
  cached('mark' + name, () => {
    const [c, ctx] = canvas(10, 11);
    outlined(ctx, parse(MARKS[name]), 1, 1, PALETTE.y.light);
    return c;
  });

export const homeImage = () =>
  cached('home', () => {
    const [c, ctx] = canvas(13, 12);
    outlined(ctx, parse('.....#.....|....###....|...#####...|..#######..|.#########.|###########|..#######..|..###.###..|..##...##..|..##...##..'), 1, 1, CREAM);
    return c;
  });

// Segnaposto che indica chi sta giocando.
export const tokenImage = () =>
  cached('token', () => {
    const [c, ctx] = canvas(15, 11);
    outlined(ctx, parse('#############|#############|.###########.|..#########..|...#######...|....#####....|.....###.....|......#......'), 1, 1, '#fccb52');
    return c;
  });

// Titolo: Z E R + spicchio d'arancia.
export function drawLogo(c) {
  const letters = ['Z', 'E', 'R'].map((l) => scale(parse(GLYPHS[l]), 3));
  c.width = 74;
  c.height = 28;
  const ctx = c.getContext('2d', CPU);
  letters.forEach((g, i) => outlined(ctx, g, 2 + i * 18, 3, [PALETTE.y.light, PALETTE.g.light, PALETTE.b.light][i], 2));
  ctx.fillStyle = INK;
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 2], [0, 3]])
    for (let y = -11; y <= 11; y++) {
      const w = Math.floor(8.4 * Math.sqrt(1 - (y / 11.4) ** 2));
      ctx.fillRect(64 - w + dx, 13 + y + dy, w * 2 + 1, 1);
    }
  slice(ctx, 64, 13, 8, 11);
}

export function drawQr(c, qr) {
  const n = qr.getModuleCount(), m = 3;
  c.width = c.height = n + m * 2;
  const ctx = c.getContext('2d', CPU);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = INK;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(x + m, y + m, 1, 1);
}

const WHEEL_LABELS = { swap: 'swap', discard: 'all', double: 'two', choose: 'until' };
function wheelBase(slots) {
  const [c, ctx] = canvas(60, 60);
  const R = 29, n = slots.length, colors = { swap: 'v', discard: 't', double: 'o', choose: 'p' };
  ctx.clearRect(0, 0, 60, 60);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    const d = Math.hypot(x - 29.5, y - 29.5);
    if (d > R + 0.5) continue;
    // Lo spicchio 0 è centrato in alto e si procede in senso orario.
    const turn = (Math.atan2(x - 29.5, 29.5 - y) / (2 * Math.PI) + 1 + 0.5 / n) % 1;
    const s = slots[Math.floor(turn * n)];
    ctx.fillStyle = d > R - 1.5 || d < 4 ? INK : d < 5.5 ? CREAM : PALETTE[colors[s] ?? s].base;
    ctx.fillRect(x, y, 1, 1);
  }
  slots.forEach((s, i) => {
    const a = (i / n) * 2 * Math.PI;
    const g = SUITS[s] ? parse(SUITS[s]) : shrink(shape(ICONS[WHEEL_LABELS[s]]));
    stamp(ctx, g, Math.round(29.5 + Math.sin(a) * 19 - g[0].length / 2), Math.round(29.5 - Math.cos(a) * 19 - g.length / 2), CREAM);
  });
  return c;
}
let wheel;
// Ruotata pixel per pixel, senza sfumature. angle in gradi.
export function drawWheel(c, slots, angle) {
  wheel ??= wheelBase(slots);
  const ctx = c.getContext('2d', CPU);
  const from = wheel.getContext('2d', CPU).getImageData(0, 0, 60, 60).data;
  const to = ctx.createImageData(60, 60);
  const a = (-angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    const dx = x - 29.5, dy = y - 29.5;
    const sx = Math.round(29.5 + dx * cos - dy * sin), sy = Math.round(29.5 + dx * sin + dy * cos);
    if (sx < 0 || sy < 0 || sx > 59 || sy > 59) continue;
    for (let k = 0; k < 4; k++) to.data[(y * 60 + x) * 4 + k] = from[(sy * 60 + sx) * 4 + k];
  }
  ctx.putImageData(to, 0, 0);
}
// Riduce a metà un simbolo grande.
const shrink = (g) => Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) => g[y * 2][x * 2] || g[y * 2 + 1][x * 2 + 1]));
