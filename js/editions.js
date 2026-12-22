// Le versioni del gioco: mazzo, regole particolari e testi. Nessuna logica qui.

export const LIGHT = ['r', 'y', 'g', 'b'];
export const DARK = ['o', 'p', 't', 'v'];

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));

// each(colori, { valore: copie })
function each(colors, counts) {
  return colors.flatMap((color) =>
    Object.entries(counts).flatMap(([value, n]) => Array.from({ length: n }, () => ({ color, value }))),
  );
}
const wilds = (counts) => each(['w'], counts);
const numbers = (from, to, n) => Object.fromEntries(range(from, to).map((v) => [v, n]));

// Mette un segno particolare sulla prima copia di alcuni numeri per ogni colore.
function mark(cards, values, name, extra = () => ({})) {
  const seen = new Set();
  return cards.map((c) => {
    const key = c.color + c.value;
    if (!values.includes(c.value) || seen.has(key)) return c;
    seen.add(key);
    return { ...c, mark: name, ...extra(c) };
  });
}

const CLASSIC = [
  ...each(LIGHT, { 0: 1, ...numbers(1, 9, 2), skip: 2, rev: 2, '+2': 2 }),
  ...wilds({ wild: 4, '+4': 4 }),
];

export const EDITIONS = {
  classic: {
    name: 'Classica', like: 'UNO', color: '#d4322f', cover: { color: 'r', value: '0' },
    text: 'Le regole di sempre. Puoi aggiungere le varianti di casa.',
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => CLASSIC,
    rules: ['skip', 'rev', '+2', 'wild', '+4'],
  },
  flip: {
    name: 'Doppia faccia', like: 'UNO Flip!', color: '#7a4fc0', cover: { color: 't', value: 'flip' },
    text: 'Ogni carta ha un lato chiaro e uno scuro, molto più cattivo. Una carta Gira ribalta tutto.',
    options: [],
    // I due lati vengono abbinati a caso in newGame.
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), '+1': 2, rev: 2, skip: 2, flip: 2 }), ...wilds({ wild: 4, 'w+2': 4 })],
    dark: () => [...each(DARK, { ...numbers(1, 9, 2), '+5': 2, rev: 2, skipall: 2, flip: 2 }), ...wilds({ wild: 4, until: 4 }).map((c) => ({ ...c, night: true }))],
    rules: ['+1', 'skip', 'rev', 'flip', 'w+2', '+5', 'skipall', 'until'],
  },
  mercy: {
    name: 'Senza pietà', like: 'UNO Show \'em No Mercy', color: '#1b1626', cover: { color: 'w', value: '+10' },
    text: 'Pescate che si accumulano fino a +10, mani scambiate. Con 25 carte sei eliminato.',
    options: [],
    fixed: { stack: true, sevenZero: true, drawUntil: true, mercy: 25 },
    deck: () => [
      ...each(LIGHT, { ...numbers(0, 9, 2), skip: 3, rev: 3, '+2': 3, all: 3, '+4': 2, skipall: 2 }),
      ...wilds({ 'r+4': 8, '+6': 4, '+10': 4, roulette: 8 }),
    ],
    rules: ['+2', '+4', 'r+4', '+6', '+10', 'all', 'skipall', 'roulette', '7', '0'],
  },
  allwild: {
    name: 'Tutti jolly', like: 'UNO All Wild!', color: '#e0663a', cover: { color: 'w', value: 'swap' },
    text: 'Ogni carta è un jolly: si gioca sempre. Conta solo chi colpisci.',
    options: [],
    fixed: { allWild: true },
    deck: () => wilds({ wild: 54, rev: 14, skip: 14, '+2': 10, skip2: 6, '+4': 6, 't+2': 4, swap: 4 }),
    rules: ['wild', 'rev', 'skip', 'skip2', '+2', '+4', 't+2', 'swap'],
  },
  attack: {
    name: 'Lanciacarte', like: 'UNO Attack / Extreme', color: '#2c79c4', cover: { color: 'b', value: 'hit2' },
    text: 'Non si pesca: si preme il lanciacarte. Può non uscire nulla, o una raffica.',
    options: [],
    fixed: { launcher: true, stack: true },
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), rev: 1, skip: 2, all: 2, hit1: 1, hit2: 2 }), ...wilds({ wild: 4, attack: 4 })],
    rules: ['hit1', 'hit2', 'attack', 'all', 'skip', 'rev', 'wild'],
  },
  flex: {
    name: 'Flessibile', like: 'UNO Flex', color: '#3f9a4c', cover: { color: 'g', value: '4', alt: { color: 'y', value: '4' } },
    text: 'Con la carta energia accesa puoi usare le carte nel loro secondo modo.',
    options: [],
    fixed: { flex: true },
    deck: () => [
      ...mark(
        mark(each(LIGHT, numbers(1, 9, 2)), range(1, 5), null, (c) => ({
          alt: { color: LIGHT[(LIGHT.indexOf(c.color) + 1 + (Number(c.value) % 3)) % 4], value: c.value },
        })),
        range(6, 9), 'power',
      ),
      ...LIGHT.flatMap((color) =>
        [['+2', 'all1'], ['skip', 'skipall'], ['rev', 'revskip']].flatMap(([value, alt]) =>
          Array.from({ length: 2 }, () => ({ color, value, alt: { color, value: alt } })),
        ),
      ),
      ...wilds({ allflip: 2 }),
      ...[['wild', 't+2'], ['wild', 'all2'], ['+4', 't+4']].flatMap(([value, alt]) =>
        Array.from({ length: 2 }, () => ({ color: 'w', value, alt: { color: 'w', value: alt } })),
      ),
    ],
    rules: ['all1', 'skipall', 'revskip', 't+2', 'all2', 't+4', 'allflip'],
  },
  spin: {
    name: 'La ruota', like: 'UNO Spin', color: '#eba92a', cover: { color: 'y', value: '3', mark: 'spin' },
    text: 'Le carte con la spirale fanno girare la ruota: può andarti bene o malissimo.',
    options: [],
    deck: () => [
      ...mark(each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), '+2': 2, rev: 2, skip: 2 }), range(1, 5), 'spin'),
      ...wilds({ wild: 4, spin: 4, '+4': 4 }),
    ],
    rules: ['spin', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  party: {
    name: 'Festa', like: 'UNO Party!', color: '#d64a8c', cover: { color: 'w', value: 'pileup' },
    text: 'Per tanti giocatori: si gioca fuori turno, ci si indica, ci si incatena.',
    options: [],
    fixed: { jumpIn: 'numbers' },
    deck: () => [
      ...each(LIGHT, { ...numbers(0, 9, 3), '+2': 2, point: 2, rev: 2, skip: 2 }),
      ...wilds({ wild: 4, '+4': 4, pileup: 4, together: 4 }),
    ],
    rules: ['point', 'pileup', 'together', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  teams: {
    name: 'A squadre', like: 'UNO Teams!', color: '#2a9d9a', cover: { color: 'w', value: 'team' },
    text: 'Due contro due, seduti di fronte. Si vince solo se finite le carte entrambi.',
    options: [],
    players: 4,
    fixed: { teams: true },
    deck: () => [
      ...mark(each(LIGHT, { ...numbers(1, 9, 2), '+2': 2, rev: 2, skip: 2 }), range(1, 5), 'pass'),
      ...wilds({ wild: 4, team: 8, 'team+4': 4 }),
    ],
    rules: ['pass', 'team', 'team+4', 'skip', 'rev', '+2', 'wild'],
  },
  triple: {
    name: 'Tre mazzi', like: 'UNO Triple Play', color: '#8a5a34', cover: { color: 'g', value: 'two' },
    text: 'Tre pile di scarto che si accendono e si surriscaldano. Chi le fa esplodere pesca.',
    options: [],
    fixed: { triple: true },
    deck: () => [
      ...each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), two: 2, rev: 2, skip: 2 }),
      ...wilds({ wild: 4, clear: 4, give: 4 }),
    ],
    rules: ['two', 'clear', 'give', 'wild', 'skip', 'rev'],
  },
  dare: {
    name: 'Obbligo o pesca', like: 'UNO Dare!', color: '#a81f36', cover: { color: 'r', value: 'dare' },
    text: 'Chi viene colpito sceglie: pescare 2 carte o superare una prova dal vivo.',
    options: ['dares'],
    fixed: {},
    deck: () => [...each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), rev: 2, skip: 2, dare: 2 }), ...wilds({ wdare: 8 })],
    rules: ['dare', 'wdare', 'skip', 'rev'],
  },
  h2o: {
    name: 'Acquazzone', like: 'UNO H2O', color: '#53a5e0', cover: { color: 'w', value: 'rain2' },
    text: 'La classica con i jolly Acquazzone, che bagnano tutti gli altri in un colpo solo.',
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => [...CLASSIC, ...wilds({ rain1: 2, rain2: 2 })],
    rules: ['rain1', 'rain2', 'skip', 'rev', '+2', 'wild', '+4'],
  },
};

export const OPTIONS = {
  stack: 'I +2 e i +4 si accumulano',
  sevenZero: '7 scambia le mani, 0 le fa girare',
  jumpIn: 'Carta identica: si gioca fuori turno',
  drawUntil: 'Si pesca finché non si può giocare',
};

export const CARD_NAMES = {
  skip: 'Salta', rev: 'Cambio giro', wild: 'Jolly', flip: 'Gira', skipall: 'Salta tutti', skip2: 'Salta due',
  'w+2': 'Jolly +2', '+4': '+4', until: 'Pesca colore', all: 'Scarta tutto', 'r+4': 'Cambio giro +4', roulette: 'Roulette',
  't+2': 'Mirino +2', 't+4': 'Mirino +4', swap: 'Scambio', hit1: 'Colpo 1', hit2: 'Colpo 2', attack: 'Attacco',
  all1: 'Tutti +1', all2: 'Tutti +2', revskip: 'Cambio e salta', allflip: 'Energia a tutti', spin: 'Jolly ruota', point: 'Puntate il dito',
  pileup: 'Mucchio', together: 'Incatenati', team: 'Gioco di squadra', 'team+4': 'Squadra +4', two: 'Scarta due', clear: 'Raffredda',
  give: 'Regala', dare: 'Prova', wdare: 'Jolly prova', rain1: 'Acquazzone 1', rain2: 'Acquazzone 2',
};

const DRAW_LOSE = (n) => `Il prossimo pesca ${n === 1 ? 'una carta' : n + ' carte'} e perde il turno.`;
export const CARD_TEXT = {
  skip: 'Il prossimo giocatore perde il turno.',
  rev: 'Si gira nel verso opposto. In due vale come Salta.',
  wild: 'Si gioca sempre e scegli il colore.',
  '+1': DRAW_LOSE(1), '+2': DRAW_LOSE(2), '+5': DRAW_LOSE(5), '+6': DRAW_LOSE(6), '+10': DRAW_LOSE(10),
  '+4': DRAW_LOSE(4),
  'w+2': 'Scegli il colore, il prossimo pesca 2. Vale solo se non hai carte del colore in gioco.',
  flip: 'Mazzo, scarti e mani si ribaltano sull\'altro lato.',
  skipall: 'Tutti saltano il turno: tocca di nuovo a te.',
  skip2: 'I prossimi due giocatori perdono il turno.',
  until: 'Scegli un colore: il prossimo pesca finché non lo trova.',
  all: 'Scarti insieme tutte le tue carte di quel colore.',
  'r+4': 'Si cambia verso e il nuovo prossimo pesca 4. In due tocca a te rispondere.',
  roulette: 'Il prossimo sceglie un colore e pesca finché non lo trova.',
  7: 'Scambi la mano con chi vuoi.',
  0: 'Tutti passano la mano al vicino.',
  't+2': 'Scegli chi pesca 2 carte.', 't+4': 'Scegli chi pesca 4 carte.',
  swap: 'Scambi la mano con un giocatore, per forza.',
  hit1: 'Il prossimo preme una volta il lanciacarte. Si può rispondere con un altro Colpo.',
  hit2: 'Il prossimo preme due volte il lanciacarte. Si può rispondere con un altro Colpo.',
  attack: 'Scegli chi preme due volte. Poi gioca chi viene dopo di lui.',
  all1: 'Al posto del +2: tutti gli altri pescano una carta.',
  all2: 'Al posto del Jolly: tutti gli altri pescano 2 carte.',
  revskip: 'Al posto del Cambio giro: si gira e il primo salta.',
  allflip: 'Le carte energia di tutti si capovolgono.',
  spin: 'Scegli il colore e fai girare la ruota, come con i numeri a spirale.',
  point: 'Ognuno indica un altro: si pesca una carta per ogni dito ricevuto, fino a 5.',
  pileup: 'Nasce un mucchietto: a turno si aggiunge una carta dello stesso colore. Chi non può lo prende tutto.',
  together: 'Incateni due giocatori: quando uno pesca, pesca anche l\'altro.',
  pass: 'Numeri con le frecce: tu e il compagno vi passate una carta.',
  team: 'Scegli il colore e tocca subito al compagno. Se non può giocare, peschi 2.',
  'team+4': 'Il prossimo e il suo compagno pescano 2 carte ciascuno.',
  two: 'Puoi aggiungere subito un\'altra carta dello stesso colore.',
  clear: 'La pila torna fredda e accetta qualsiasi carta.',
  give: 'Se la pila esplode, regali tu le carte a un altro.',
  dare: 'Il prossimo supera la prova oppure pesca 2 carte.',
  wdare: 'Come Prova, e in più scegli il colore.',
  rain1: 'Tutti gli altri pescano una carta.', rain2: 'Tutti gli altri pescano 2 carte.',
};

// La ruota (spicchi in ordine).
export const WHEEL = ['r', 'swap', 'y', 'discard', 'g', 'double', 'b', 'choose'];
export const WHEEL_TEXT = {
  r: 'Peschi finché trovi un rosso', y: 'Peschi finché trovi un giallo', g: 'Peschi finché trovi un verde', b: 'Peschi finché trovi un blu',
  swap: 'Scambi la mano con chi vuoi', discard: 'Scarti tutte le carte di un colore',
  double: 'Doppio: dopo un numero si può giocare una seconda carta', choose: 'Scegli un colore e pesca finché lo trovi',
};

export const DARES = {
  family: {
    name: 'In famiglia',
    list: [
      'Resta immobile come una statua fino al tuo prossimo turno.',
      'Parla solo in rima fino al tuo prossimo turno.',
      'Imita un animale: gli altri devono indovinarlo.',
      'Conta alla rovescia da 20 senza sbagliare.',
      'Fai un complimento sincero a ogni giocatore.',
      'Racconta una barzelletta. Qualcuno deve ridere.',
      'Tieni un braccio in alto fino al tuo prossimo turno.',
      'Dì uno scioglilingua tre volte di fila.',
      'Gioca il prossimo turno con la mano che non usi mai.',
      'Nomina 8 frutti in 10 secondi.',
    ],
  },
  show: {
    name: 'Da palcoscenico',
    list: [
      'Canta il ritornello di una canzone scelta dagli altri.',
      'Balla per 15 secondi senza musica.',
      'Imita uno dei presenti finché non indovinano chi è.',
      'Fai la telecronaca del prossimo turno.',
      'Recita una scena drammatica con in mano le tue carte.',
      'Fai una sfilata fino alla porta e ritorno.',
      'Presenta il giocatore alla tua destra come una star.',
      'Suona un assolo di chitarra immaginaria.',
      'Vendi un oggetto della stanza come in televisione.',
      'Parla con voce da cartone animato fino al tuo prossimo turno.',
    ],
  },
  brave: {
    name: 'Per coraggiosi',
    list: [
      'Resta in equilibrio su un piede per 30 secondi.',
      'Mostra l\'ultima foto scattata con il telefono.',
      'Fai 10 piegamenti sulle gambe.',
      'Non ridere per un minuto mentre gli altri ci provano.',
      'Racconta la tua figuraccia più grande.',
      'Gioca il prossimo turno mostrando a tutti le tue carte.',
      'Rispondi sinceramente a una domanda di chi ti ha sfidato.',
      'Fissa negli occhi un giocatore: chi ride per primo perde.',
      'Parla con un accento scelto dagli altri per due turni.',
      'Fatti scegliere una pettinatura dal vicino e tienila.',
    ],
  },
};
