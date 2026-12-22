// Tutta la grafica è disegnata qui, pixel per pixel, e ingrandita dal CSS senza sfumature.

export const INK = '#1b1626';
export const CREAM = '#fbeecb';
export const PALETTE = {
  r: { base: '#d4322f', dark: '#9c1f33', light: '#ef5b45' },
  y: { base: '#eba92a', dark: '#bd7420', light: '#fccb52' },
  g: { base: '#3f9a4c', dark: '#246b4b', light: '#6dbd55' },
  b: { base: '#2c79c4', dark: '#23509a', light: '#53a5e0' },
  w: { base: '#2d2440', dark: '#1b1626', light: '#463a60' },
};
export const COLOR_NAMES = { r: 'Rosso', y: 'Giallo', g: 'Verde', b: 'Blu' };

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
};

// Simboli grandi disegnati alla risoluzione finale.
const BIG = {
  skip:
    '......#########......|....#############....|...###############...|..#####.......#####..|.#####..........####.|.######.........####.|####.###........#####|####..###........####|###....###........###|###.....###.......###|###......###......###|###.......###.....###|###........###....###|####........###..####|#####........###.####|.####.........######.|.####..........#####.|..#####.......#####..|...###############...|....#############....|......#########......',
  rev:
    '......####...........|.....#####...........|....######...........|...##############....|..################...|.##################..|..################...|...##############....|....######...........|.....#####...........|......####.####......|...........#####.....|...........######....|....##############...|...################..|..##################.|...################..|....##############...|...........######....|...........#####.....|...........####......',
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

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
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
  const grids = [...chars].map((c) => scale(parse(GLYPHS[c]), k));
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

function corners(ctx, label, suit) {
  const draw = () => {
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
  draw();
  ctx.save();
  ctx.translate(CARD_W, CARD_H);
  ctx.rotate(Math.PI);
  draw();
  ctx.restore();
}

// Spicchio d'arancia ovale: è lo zero del titolo e il dorso delle carte.
function slice(ctx, cx, cy, rx, ry) {
  for (let y = -ry; y <= ry; y++) {
    for (let x = -rx; x <= rx; x++) {
      const d = Math.hypot(x / (rx + 0.4), y / (ry + 0.4));
      if (d > 1) continue;
      const a = Math.atan2(y / ry, x / rx);
      const seg = Math.abs(((a / (Math.PI / 4) + 8.5) % 1) - 0.5);
      let color = '#f0642a';
      if (d <= 0.86) color = CREAM;
      if (d <= 0.76) color = seg < 0.07 / Math.max(d, 0.2) ? CREAM : (x * 7 + y * 13) % 11 === 0 ? '#f28a3c' : d > 0.55 ? '#d4322f' : '#a81f36';
      if (d <= 0.16) color = CREAM;
      ctx.fillStyle = color;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

function quarters(ctx) {
  const cx = 19, cy = 28;
  [['r', -1, -1], ['y', 1, -1], ['g', -1, 1], ['b', 1, 1]].forEach(([c, sx, sy]) => {
    for (let y = 0; y < 17; y++)
      for (let x = 0; x < 13; x++) {
        if ((x / 13) ** 2 + (y / 17) ** 2 > 1) continue;
        ctx.fillStyle = PALETTE[c].base;
        ctx.fillRect(sx < 0 ? cx - 1 - x : cx + x, sy < 0 ? cy - 1 - y : cy + y, 1, 1);
      }
  });
}

function drawCard({ color, value }) {
  const [c, ctx] = blank(PALETTE[color]);
  const center = (grid, tint = CREAM) =>
    outlined(ctx, grid, Math.round((CARD_W - grid[0].length) / 2), Math.round((CARD_H - grid.length) / 2), tint);

  if (color === 'w') {
    quarters(ctx);
    if (value === '+4') {
      center(word('+4', 2));
      corners(ctx, '+4');
    } else {
      [['r', 9, 16], ['y', 22, 16], ['g', 9, 33], ['b', 22, 33]].forEach(([s, x, y]) => stamp(ctx, parse(SUITS[s]), x, y, CREAM));
    }
    return c;
  }
  if (BIG[value]) center(parse(BIG[value]));
  else if (value === '+2') center(word('+2', 2));
  else center(word(value, 3));
  corners(ctx, BIG[value] ? '' : value, color);
  return c;
}

function drawBack() {
  const [c, ctx] = blank(PALETTE.w);
  slice(ctx, 19, 28, 11, 17);
  return c;
}

const cache = new Map();
const cached = (key, draw) => {
  if (!cache.has(key)) cache.set(key, `url(${draw().toDataURL()})`);
  return cache.get(key);
};

export const cardImage = (card) => cached(card.color + card.value, () => drawCard(card));
export const backImage = () => cached('back', drawBack);

export const suitImage = (color) =>
  cached('suit' + color, () => {
    const [c, ctx] = canvas(11, 11);
    rounded(ctx, 0, 0, 11, 11, INK);
    rounded(ctx, 1, 1, 9, 9, PALETTE[color].base);
    stamp(ctx, parse(SUITS[color]), 2, 2, CREAM);
    return c;
  });

export const arrowImage = () =>
  cached('arrow', () => {
    const [c, ctx] = canvas(17, 11);
    outlined(ctx, parse('........##.....|........####...|.############..|.#############.|.############..|........####...|........##.....'), 1, 1, CREAM);
    return c;
  });

// Piastrella di maiolica per lo sfondo.
export const tileImage = () =>
  cached('tile', () => {
    const [c, ctx] = canvas(32, 32);
    ctx.fillStyle = '#15324a';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#1b3d58';
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 32; x++) {
        const u = Math.abs(x - 15.5), v = Math.abs(y - 15.5);
        const diamond = Math.floor(u + v);
        const petal = Math.min(u, v) < 1 + Math.max(u, v) / 3 && u + v < 9;
        if (diamond === 14 || diamond === 15 || petal || diamond > 27) ctx.fillRect(x, y, 1, 1);
      }
    ctx.fillStyle = '#112a40';
    ctx.fillRect(0, 0, 32, 1);
    ctx.fillRect(0, 0, 1, 32);
    return c;
  });

// Titolo: Z E R + spicchio d'arancia.
export function drawLogo(c) {
  const letters = ['Z', 'E', 'R'].map((l) => scale(parse(GLYPHS[l]), 3));
  c.width = 74;
  c.height = 28;
  const ctx = c.getContext('2d');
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
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = INK;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) ctx.fillRect(x + m, y + m, 1, 1);
}
