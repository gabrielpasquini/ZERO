// Personaggi, dorsi delle carte e reazioni: disegni in caratteri e testi. Li dipinge sprites.js.

// Una lettera per colore; il punto è trasparente.
export const INKS = {
  k: '#1b1626', w: '#fbeecb', r: '#d4322f', R: '#8f1f33', o: '#f0803a', O: '#b9560f', y: '#fccb52', Y: '#c98a25',
  g: '#5cb04f', G: '#246b4b', b: '#53a5e0', B: '#23509a', p: '#ec6aa8', P: '#a3306f', v: '#a37be6', V: '#5b379f',
  t: '#45c9b0', T: '#156072', s: '#b9c4c9', S: '#5f7078', n: '#a8683a', N: '#5e3626',
};

// Disegni di 14x14. Le righe di 7 caratteri sono metà: l'altra metà è allo specchio.
export const AVATARS = {
  gatto: { name: 'Gatto', bg: '#23509a', art: '.o.....|.oo....|.opo...|.oooooO|ooooooO|ooooooo|ookwooo|ookkooo|ooooooo|owwwwwp|OOwwwwk|.owwwkw|..oowww|...oooo' },
  volpe: { name: 'Volpe', bg: '#246b4b', art: 'R......|rR.....|rkr....|rkrr...|rrrrrrr|rrrrrrr|rrkwrrr|rrkkrrr|wrrrrrr|wwwrrrr|.wwwwrr|..wwwwr|...wwwk|....wwk' },
  rana: { name: 'Rana', bg: '#7d2268', art: '.......|..ggg..|.gwwwg.|.gwkkg.|.gwkkgg|.gggggg|ggggggg|gggggGg|gpggggg|gkggggg|ggkkkkk|.gggggg|..GGGGG|...GGGG' },
  robot: { name: 'Robot', bg: '#8f3327', art: '......r|......s|.sssssS|sssssss|sSSSSSS|sSttSSS|sStwSSS|rSttSSS|rSSSSSS|sssssss|sskwkwk|ssskkkk|.ssssss|..SSSSS' },
  fantasma: { name: 'Fantasma', bg: '#472c86', art: '...wwww|..wwwww|.wwwwww|.wwwwww|wwwkkww|wwwkkww|wwwkkww|wpwwwww|wpwwwkk|wwwwwkk|wwwwwww|wwwwwww|ww.wwww|w...ww.' },
  gufo: { name: 'Gufo', bg: '#156072', art: 'N......|nN.....|nnnnn.n|nwwwwnn|nwwwwwn|nwwkkwn|nwwkkwy|nwwwwny|nnnnnny|NnnwnnY|NnwnwnN|NnnwnwN|.NnnnnN|...yy..' },
  polpo: { name: 'Polpo', bg: '#1b5e61', art: '...pppp|..ppppp|.ppwppp|.pppppp|.pppppp|.ppwkpp|.ppkkpp|.pppppp|PpppPkk|ppppppp|pPpppPp|p.pP.pp|pp.p.pP|.p.pp.p' },
  panda: { name: 'Panda', bg: '#9c1f33', art: 'kk.....|kkkwwww|kkwwwww|.wwwwww|wwwwwww|wwkkkww|wkkwkww|wkkkkww|wwkkwww|wwwwwwk|wpwwwwk|.wwwwkw|..wwwww|...ssss' },
  drago: { name: 'Drago', bg: '#5e1f2b', art: 'y......|yy...G.|.yy.tGt|..ttttt|.tttttt|ttttttt|ttkyttt|ttkkttt|ttttttt|Ttttttt|.Tttktt|.Tttttt|..wkwkw|..Ttttt' },
  re: { name: 'Re', bg: '#5b379f', art: 'y..y..y|yy.yy.y|yyyyyyr|yYyrYyy|yyyyyyy|.owwwww|.wwwwww|.wwkwww|.wwkwww|nwwwwwo|nnnnnnn|nnnkkkk|.nnnnnn|...nnnn' },
  alieno: { name: 'Alieno', bg: '#1b1626', art: '...gggg|..ggggg|.gggggg|ggggggg|gkkgggg|gkkkkgg|gkwkkkg|ggkkkkg|.ggkkkg|.gggggg|..ggggg|...gggk|....ggg|.....gg' },
  ninja: { name: 'Ninja', bg: '#b9560f', art: '...SSSS|..SSSSS|.SSSSSS|SSSSSSS|rrrrrrr|RRRRRRR|Swwwwww|Swwkkww|Swwwwww|SSSSSSS|SSSSSSS|.SSSSSS|..SSSSS|...kkkk' },
  mago: { name: 'Mago', bg: '#23509a', art: '......v|.....vv|....vvv|...vvvy|...vvvv|..Vyyyy|vvvvvvv|.wwwwww|.wwkwww|.swkwwo|.ssssss|.sssskk|..sssss|....sss' },
  teschio: { name: 'Teschio', bg: '#3b4a50', art: '...wwww|..wwwww|.wwwwww|wwwwwww|wwkkkww|wwkrkww|wwkkkww|wwwwwwk|.wwwwwk|..wwwww|...wkwk|...wkwk|...wwww|....sss' },
  giullare: { name: 'Giullare', bg: '#246b4b', art: '.y.....|.rr...b|rrrr.bb|rrrrrbb|y.rrrbb|..yyyyy|.wwwwww|.wwkwww|.wBkwww|.wwwwwr|.wkwwwr|.wwkkkk|..wwwww|....www' },
};
// I computer hanno nomi di agrumi e il frutto come personaggio.
export const FRUITS = { Limone: 'y', Arancia: 'o', Cedro: 'g', Lime: 'g', Pompelmo: 'p', Mandarino: 'o', Bergamotto: 'y', Clementina: 'r', Chinotto: 'G' };

// Dorsi: fondo della carta e motivo.
export const BACKS = {
  arancia: { name: 'Arancia', base: 'w', slice: ['#f0642a', '#f28a3c', '#d4322f', '#a81f36'] },
  limone: { name: 'Limone', base: 'b', slice: ['#fccb52', '#fff0a0', '#eba92a', '#bd7420'] },
  lime: { name: 'Lime', base: 'p', slice: ['#6dbd55', '#c9ef8e', '#3f9a4c', '#246b4b'] },
  mirtillo: { name: 'Mirtillo', base: 't', slice: ['#5b379f', '#a37be6', '#472c86', '#2d2440'] },
  stelle: { name: 'Stelle', base: 'v', tile: '...#...|...#...|#######|.#####.|..###..|.##.##.|.#...#.', ink: '#fccb52' },
  fiamme: { name: 'Fiamme', base: 'o', tile: '...#...|..##...|..###..|.##.##.|.#...#.|.##.##.|..###..', ink: '#fccb52' },
  onde: { name: 'Onde', base: 'b', tile: '.......|..###..|.#...#.|#.....#|.......|..###..|##...##', ink: '#8fd0ff' },
  rombi: { name: 'Rombi', base: 'r', tile: '...#...|..###..|.#####.|#######|.#####.|..###..|...#...', ink: '#fbeecb' },
  teschi: { name: 'Teschi', base: 'w', tile: '.#####.|#######|#..#..#|#..#..#|###.###|.#####.|.#.#.#.', ink: '#fbeecb' },
  corona: { name: 'Corona', base: 'g', tile: '.......|#..#..#|##.#.##|#######|#######|.......|#######', ink: '#fccb52' },
};

// I matti (vedi FOOLS in editions.js). Le righe di 14 caratteri sono disegni interi.
export const FOOL_ART = {
  camaleonte: '....rrryyy....|..rrrrryyyyy..|.rrrrrryyyyyy.|.rrrwrryywyyy.|rrrrkrryykyyyy|rrrrrrryyyyyyy|rrrrrrryyyyyyy|rrrrrrryyyyyyy|rrkrrrryyyykyy|rrrkkkkkkkkyyy|.rrrrrryyyyyy.|.rrrrrryyyyyy.|..rrrrryyyyy..|....rrryyy....',
  scala: '...........w..|..........www.|.........wwwww|...........w..|.........yyyyy|.........yyyyy|......yyyYYYYY|......yyyYYYYY|...yyyYYYYYYYY|...yyyYYYYYYYY|yyyYYYYYYYYYYY|yyyYYYYYYYYYYY|YYYYYYYYYYYYYY|YYYYYYYYYYYYYY',
  gemelli: '..............|.wwwwww.......|.wrrrrw.......|.wrrrrw.wwwww.|.wrwwrw.wrrrw.|.wrrwrw.wrwrw.|.wrrwrw.wrwrw.|.wrrwrw.wrwrw.|.wrwwww.wrwrw.|.wrrrrw.wrwrw.|.wrrrrw.wrrrw.|.wwwwww.wrrrw.|........wwwww.|..............',
  giocoliere: '.....rr|....rrw|....rrr|.....rr|.bb....|bbwb...|bbbb...|.bb..ww|....www|....wkw|w..wwww|wwwwwww|.wwwwww|...pppp',
  scudo: 'ssss..s|sbbssss|sbbbbbw|sbbbbbw|sbbbbbw|swwwwww|swwwwww|sBBBBBw|sBBBBBw|.sBBBBw|.sBBBBw|..sBBBw|...sBBw|....sss',
  specchio: '...yyyy|..yyttt|.yyttww|.yttwwt|.yttwtt|.yttttt|.yttttt|.yytttt|..yyttt|...yyyy|.....yy|.....YY|.....YY|.....YY',
  martello: '..............|..sssssssss...|.sssssssssss..|.swwwwwwwwss..|.ssssssssssss.|.SSSSSSSSSSS..|..SSSSSSSSS...|......nn......|......nn......|......nN......|......nN......|......nN......|......nN......|......NN......',
  ladro: '...SSSS|..SSSSS|.SSSSSS|.SSSSSS|.wwwwww|kkkkkkk|kkwwkkk|kkwkkkk|.kkkkkk|.wwwwww|.wwwkkk|..wwwww|..kwkwk|..wkwkw',
  trottola: '......r|......r|.....rr|.....rr|.yyyyyy|yyyyyyy|rrrrrrr|rrrrrrr|.bbbbbb|..bbbbb|...yyyy|....yyy|.....ss|......s',
  quadrifoglio: '...gg..|..gggg.|..ggggg|.gggggg|ggggggg|gggGGgG|.ggggGG|.gggGgG|ggggGgg|ggggggg|.ggg.GG|..g...G|......G|......G',
  vulcano: '...o...|.o...yo|....oyy|..o..yy|.....oy|....rrr|....rro|...nrro|...nnrn|..nnnrn|..nnnnn|.nnnnnn|NNnnnnn|NNNNNNN',
  fantasma: '...wwww|..wwwww|.wwwwww|.wwwwww|wwwkkww|wwwkkww|wwwkkww|wwwwwww|wwwwwkk|wwwwwkk|wwwwwww|wwwwwww|ww.wwww|w...ww.',
};

const FACE = '....yyy|..yyyyy|.yyyyyy|.yyyyyy|yyyyyyy|yyyyyyy|yyyyyyy|yyyyyyy|yyyyyyy|yyyyyyy|.yyyyyy|.yyyyyy|..YYYYY|....YYY';
// Faccia con qualche riga sovrapposta: lo spazio lascia vedere quella sotto.
const face = (rows, skin = 'yY') => FACE.replaceAll('Y', '#').replaceAll('y', skin[0]).replaceAll('#', skin[1]).split('|')
  .map((row, y) => [...row].map((c, x) => (rows[y]?.[x] ?? ' ').trim() || c).join('')).join('|');

// Reazioni: prima i disegni, poi le frasi. In rete viaggia solo la posizione nell'elenco.
export const REACTIONS = [
  { name: 'Risata', art: face({ 4: '   kk  ', 5: '  k  k ', 8: '  kkkkk', 9: '  kwwww', 10: '   krrr', 11: '    kkk' }) },
  { name: 'Pianto', art: face({ 4: '  k  k ', 5: '   kk  ', 6: '   bb  ', 7: '   bb  ', 8: '   bb  ', 9: '   bbkk', 10: '   bk  ', 11: '   b   ' }) },
  { name: 'Rabbia', art: face({ 3: '  kk   ', 4: '   kkk ', 5: '   wkk ', 6: '   wk  ', 9: '   kkkk', 10: '  kwkwk', 11: '  kkkkk' }, 'rR') },
  { name: 'Sorpresa', art: face({ 3: '  www  ', 4: '  wkw  ', 5: '  wkw  ', 6: '  www  ', 8: '     kk', 9: '    kkk', 10: '    krr', 11: '     kk' }) },
  { name: 'Grande', art: face({ 4: 'kkkkkkk', 5: ' kwkkkk', 6: ' kkkkk ', 7: '  kkk  ', 10: '   kkkk' }) },
  { name: 'Cuore', art: '.......|.rrr...|rrrrr..|rwwrrr.|rwrrrrr|rrrrrrr|rrrrrrr|.rrrrrr|..rrrrr|...rrrr|....rrr|.....rr|......r|.......' },
  { name: 'Fuoco', art: '.....r........|.....rr.......|....rrr..r....|...rrrr..rr...|...rrorr.rr...|..rroorrrrrr..|..rrooorrorr..|.rrrooooorrr..|.rroooyoorrr..|.rrooyyyoorr..|.rrooyyyyorr..|..rroyyyyor...|..rrroyyorr...|....rrrrrr....' },
  { name: 'Mi piace', art: '......yy......|.....yyy......|.....yyy......|....yyyy......|....yyy.......|bb.yyyyyyyy...|bbyyyyyyyyyy..|bbyyyyyyyyyy..|bbyyyyyyyyyy..|bbyyyyyyyyy...|bbyyyyyyyyy...|bbyyyyyyyy....|bb.YYYYYY.....|..............' },
  { text: 'Bella mossa!' }, { text: 'Nooo!' }, { text: 'State pronti!' }, { text: 'Dai, muoviti!' }, { text: 'Che fortuna!' }, { text: 'Scusa!' }, { text: 'Me la pagherai' }, { text: 'Rivincita!' },
];
// Quelle che usano i computer.
export const BOT_SAYS = { hit: [1, 2, 9, 14], win: [0, 4], ouch: [3] };
