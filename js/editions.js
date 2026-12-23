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

// how: cosa cambia rispetto alla Classica. cards: testi delle carte quando qui si comportano in modo particolare.
export const EDITIONS = {
  classic: {
    name: 'Classica', like: 'UNO', color: '#d4322f', cover: { color: 'r', value: '0' },
    text: 'Il gioco che conoscono tutti: liberati delle carte prima degli altri.',
    how: [
      ['Il turno', 'Gioca una carta dello stesso colore, numero o simbolo di quella sul tavolo. Se non puoi, ne peschi una: se va bene la giochi subito, altrimenti passi.'],
      ['Il +4 non è libero', 'Puoi usarlo solo se non hai in mano carte del colore in gioco.'],
      ['Varianti di casa', 'Qui sotto puoi accendere le regole che si aggiungono di solito tra amici.'],
    ],
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => CLASSIC,
    rules: ['skip', 'rev', '+2', 'wild', '+4'],
  },
  flip: {
    name: 'Doppia faccia', like: 'UNO Flip!', color: '#7a4fc0', cover: { color: 't', value: 'flip' },
    text: 'Ogni carta ha due facce. Si comincia dal lato chiaro, ma basta una carta Gira per finire tutti in quello scuro, molto più cattivo.',
    how: [
      ['La carta Gira', 'Ribalta insieme il mazzo, gli scarti e le mani di tutti. Le carte che avevi diventano altre.'],
      ['Lato chiaro', 'Le penalità sono leggere: +1 e Jolly +2.'],
      ['Lato scuro', 'Cambiano i colori e arrivano il +5, il Salta tutti e il Pesca colore, che fa pescare finché non esce il colore scelto.'],
      ['Occhio al retro', 'Degli avversari vedi l\'altra faccia delle carte: è quello che avranno in mano dopo il prossimo Gira.'],
    ],
    cards: {
      flip: 'Mazzo, scarti e mani di tutti si ribaltano sull\'altra faccia. Se in cima esce un jolly, il colore lo scegli tu.',
      until: 'Solo lato scuro. Scegli un colore: il prossimo pesca finché non lo trova e perde il turno. Vale solo se non hai carte del colore in gioco.',
    },
    options: [],
    // I due lati vengono abbinati a caso in newGame.
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), '+1': 2, rev: 2, skip: 2, flip: 2 }), ...wilds({ wild: 4, 'w+2': 4 })],
    dark: () => [...each(DARK, { ...numbers(1, 9, 2), '+5': 2, rev: 2, skipall: 2, flip: 2 }), ...wilds({ wild: 4, until: 4 }).map((c) => ({ ...c, night: true }))],
    rules: ['+1', 'skip', 'rev', 'flip', 'w+2', '+5', 'skipall', 'until'],
  },
  mercy: {
    name: 'Senza pietà', like: 'UNO Show \'em No Mercy', color: '#1b1626', cover: { color: 'w', value: '+10' },
    text: 'La versione più crudele: le pescate si sommano, le mani girano e chi ha troppe carte viene eliminato.',
    how: [
      ['25 carte e sei fuori', 'Chi arriva a 25 carte è eliminato. Si vince finendo le carte oppure restando l\'ultimo in gioco.'],
      ['Le pescate si sommano', 'Se ti tirano un +2 puoi rispondere con un\'altra carta che fa pescare, di valore uguale o più alto e di qualsiasi colore. Chi non risponde pesca tutto il totale e perde il turno.'],
      ['Si pesca a oltranza', 'Se non hai niente da giocare peschi finché trovi una carta buona, e quella la devi giocare.'],
      ['Il 7 e lo 0', 'Con il 7 scambi la mano con chi vuoi. Con lo 0 tutti passano la mano al vicino.'],
    ],
    cards: {
      '+2': 'Il prossimo pesca 2 carte e perde il turno, a meno che risponda con una pescata uguale o più alta: allora si sommano.',
      '+4': 'Il prossimo pesca 4 carte e perde il turno, a meno che risponda con una pescata uguale o più alta: allora si sommano.',
      '+6': 'Il prossimo pesca 6 carte e perde il turno, a meno che risponda con una pescata uguale o più alta: allora si sommano.',
      '+10': 'Il prossimo pesca 10 carte e perde il turno, a meno che risponda con una pescata uguale o più alta: allora si sommano.',
      'r+4': 'Si cambia verso e tocca pescare 4 al nuovo prossimo, che può rispondere. Attento: in due giocatori il +4 torna a te.',
    },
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
    text: 'Non esistono colori né numeri. Ogni carta si può sempre giocare, quindi conta solo chi colpisci e quando.',
    how: [
      ['Sempre una mossa', 'Qualsiasi carta va bene in qualsiasi momento. Non resti mai bloccato.'],
      ['Conta la scelta', 'Metà delle carte sono jolly semplici, senza effetto. Le altre saltano, fanno pescare o rubano la mano: usale al momento giusto.'],
      ['Ferma chi sta per finire', 'Chi ha poche carte vince in fretta. Fallo pescare con il Mirino, oppure prendigli la mano con lo Scambio.'],
    ],
    cards: {
      '+4': 'Il prossimo pesca 4 carte e perde il turno.',
      wild: 'Nessun effetto: serve solo a liberarti di una carta.',
      swap: 'Scambi la tua mano con quella di un giocatore a scelta. Sei obbligato a farlo, anche se ci perdi.',
    },
    options: [],
    fixed: { allWild: true },
    deck: () => wilds({ wild: 54, rev: 14, skip: 14, '+2': 10, skip2: 6, '+4': 6, 't+2': 4, swap: 4 }),
    rules: ['wild', 'rev', 'skip', 'skip2', '+2', '+4', 't+2', 'swap'],
  },
  attack: {
    name: 'Lanciacarte', like: 'UNO Attack / Extreme', color: '#2c79c4', cover: { color: 'b', value: 'hit2' },
    text: 'Il mazzo è una macchina che spara carte. Ogni volta che la premi può non succedere niente, oppure arrivarti una raffica.',
    how: [
      ['Il lanciacarte', 'Quando dovresti pescare premi il lanciacarte, poi il turno passa. Se spara, ricevi da 1 a 6 carte.'],
      ['La tensione sale', 'La prima volta spara una volta su cinque. Ogni volta che non spara il rischio cresce, e al quinto tocco di fila spara di sicuro.'],
      ['I Colpi si sommano', 'Un Colpo costringe il prossimo a premere una o due volte. Può salvarsi giocando un altro Colpo: i tocchi si sommano e passano avanti.'],
    ],
    cards: {
      hit1: 'Il prossimo preme una volta il lanciacarte e perde il turno. Se gioca un altro Colpo, i tocchi si sommano e passano avanti.',
      hit2: 'Il prossimo preme due volte il lanciacarte e perde il turno. Se gioca un altro Colpo, i tocchi si sommano e passano avanti.',
      attack: 'Scegli il colore e un giocatore, che preme due volte. Poi gioca chi viene dopo di lui.',
    },
    options: [],
    fixed: { launcher: true, stack: true },
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), rev: 1, skip: 2, all: 2, hit1: 1, hit2: 2 }), ...wilds({ wild: 4, attack: 4 })],
    rules: ['hit1', 'hit2', 'attack', 'all', 'skip', 'rev', 'wild'],
  },
  flex: {
    name: 'Flessibile', like: 'UNO Flex', color: '#3f9a4c', cover: { color: 'g', value: '4', alt: { color: 'y', value: '4' } },
    text: 'Molte carte hanno un secondo uso, più forte o più comodo. Per sfruttarlo devi spendere la tua energia.',
    how: [
      ['La tua energia', 'All\'inizio ognuno ce l\'ha accesa. Usare il secondo modo di una carta la spegne.'],
      ['Come si riaccende', 'Gioca un numero con il fulmine. Se restano tutti senza, si riaccende a tutti.'],
      ['Numeri a due colori', 'Con l\'energia valgono anche come il secondo colore: comodi quando non hai quello giusto.'],
      ['Carte speciali potenziate', 'Con l\'energia un +2 fa pescare una carta a tutti gli altri e un Salta fa saltare tutti. Quando giochi la carta ti viene chiesto in che modo usarla.'],
    ],
    cards: {
      allflip: 'Chi ha l\'energia accesa la perde, chi ce l\'ha spenta la riaccende. Scegli anche il colore.',
      't+2': 'Al posto del Jolly: scegli il colore e chi pesca 2 carte.',
      't+4': 'Al posto del +4: scegli il colore e chi pesca 4 carte.',
    },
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
    text: 'Alcune carte fanno girare una ruota con otto spicchi. Può liberarti di mezza mano o riempirtela.',
    how: [
      ['Quando si gira', 'Quando giochi un numero con la spirale o il Jolly ruota. La gira chi ha giocato la carta.'],
      ['Cinque spicchi cattivi', 'Quattro ti fanno pescare finché esce il colore indicato. Con il quinto il colore lo scegli tu, ma peschi lo stesso finché lo trovi.'],
      ['Tre spicchi buoni', 'Scambi la mano con chi vuoi, scarti tutte le carte di un colore, oppure esce Doppio.'],
      ['Doppio', 'Vale per tutti fino al prossimo giro di ruota: dopo un numero puoi giocare subito una seconda carta.'],
    ],
    options: [],
    deck: () => [
      ...mark(each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), '+2': 2, rev: 2, skip: 2 }), range(1, 5), 'spin'),
      ...wilds({ wild: 4, spin: 4, '+4': 4 }),
    ],
    rules: ['spin', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  party: {
    name: 'Festa', like: 'UNO Party!', color: '#d64a8c', cover: { color: 'w', value: 'pileup' },
    text: 'Pensata per tavoli affollati: si gioca anche quando non tocca a te e si decide insieme chi punire.',
    how: [
      ['Fuori turno', 'Se hai lo stesso numero e lo stesso colore della carta sul tavolo, giocala subito. Il gioco riparte da te.'],
      ['Puntate il dito', 'Tutti scelgono in segreto un giocatore. Ognuno pesca una carta per ogni dito che ha ricevuto.'],
      ['Il Mucchio', 'Si apre una seconda pila. A turno si aggiunge una carta dello stesso colore o un jolly, e il primo che non può la prende tutta.'],
      ['Incatenati', 'Due giocatori restano legati: quando uno pesca, pesca anche l\'altro. Dura finché esce un altro Incatenati o un Puntate il dito.'],
    ],
    cards: {
      point: 'Tutti indicano in segreto un altro giocatore. Si pesca una carta per ogni dito ricevuto, fino a 5. In due pescate una carta a testa.',
      pileup: 'Si apre una seconda pila con una carta del mazzo. A turno si aggiunge una carta dello stesso colore o un jolly, senza effetti. Chi non può prende tutta la pila.',
      together: 'Scegli il colore e due giocatori da incatenare: quando uno pesca, pesca anche l\'altro.',
    },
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
    text: 'Due contro due, con il compagno seduto di fronte. Non basta finire le tue carte: dovete finirle entrambi.',
    how: [
      ['Si vince in coppia', 'Vince la squadra che resta senza carte in tutte e due le mani.'],
      ['Se finisci per primo', 'Il compagno ti passa metà delle sue carte e rientri in gioco. Se gliene resta una sola, aspetti e tocca a lui chiudere.'],
      ['Aiutatevi', 'Con i numeri con le frecce vi scambiate una carta. Con Gioco di squadra scegli il colore e fai giocare subito il compagno.'],
      ['ULTIMA! in due', 'Se il compagno resta con una carta e se ne dimentica, puoi premere il pulsante tu per lui.'],
    ],
    cards: {
      pass: 'È un numero normale, ma dopo averlo giocato tu e il compagno vi scambiate una carta a scelta.',
      team: 'Scegli il colore e tocca subito al compagno. Se non ha carte da giocare, peschi 2 carte tu e il suo turno salta.',
      'team+4': 'Scegli il colore. Il prossimo e il suo compagno pescano 2 carte ciascuno, e il prossimo perde il turno.',
    },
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
    text: 'Tre pile di scarto invece di una. Ogni carta le scalda e, se una esplode, le carte le peschi tu.',
    how: [
      ['Pile accese', 'Puoi giocare solo sulle pile accese, che cambiano a ogni turno. Scegli tu su quale.'],
      ['Il calore', 'Ogni carta giocata riempie la barra sotto la pila. Il limite cambia ogni volta: può reggere da 4 a 9 carte.'],
      ['L\'esplosione', 'Chi fa superare il limite pesca da 1 a 4 carte, poi la pila torna fredda.'],
      ['Pescare non salva', 'Se peschi e non giochi, si scalda comunque una pila accesa a caso.'],
    ],
    cards: {
      wild: 'Va su qualsiasi pila accesa. Poi quella pila accetta qualsiasi colore.',
      two: 'Puoi aggiungere subito un\'altra carta dello stesso colore. Per la pila contano come una sola.',
      clear: 'La pila torna completamente fredda e accetta qualsiasi colore.',
      give: 'Se con questa carta la pila esplode, le carte le pesca un altro a tua scelta. Poi la pila accetta qualsiasi colore.',
    },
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
    text: 'Niente +2 e +4: chi viene colpito sceglie se pescare o superare una prova dal vivo. Meglio se siete nella stessa stanza.',
    how: [
      ['Obbligo o pesca', 'Chi riceve una Prova la legge e decide: pesca 2 carte, oppure accetta di farla.'],
      ['Chi giudica', 'Decide se la prova è riuscita chi ha giocato la carta. Se è fallita, si pescano le 2 carte lo stesso.'],
      ['Il turno salta comunque', 'Superare la prova evita le carte, ma il turno è perso.'],
      ['Il tipo di prove', 'Chi ha creato la stanza sceglie qui sotto tra tre raccolte.'],
    ],
    cards: {
      dare: 'Il prossimo sceglie: supera una prova dal vivo o pesca 2 carte. In ogni caso perde il turno.',
      wdare: 'Come Prova, ma si gioca sempre e scegli anche il colore.',
    },
    options: ['dares'],
    fixed: {},
    deck: () => [...each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), rev: 2, skip: 2, dare: 2 }), ...wilds({ wdare: 8 })],
    rules: ['dare', 'wdare', 'skip', 'rev'],
  },
  h2o: {
    name: 'Acquazzone', like: 'UNO H2O', color: '#53a5e0', cover: { color: 'w', value: 'rain2' },
    text: 'La Classica con quattro jolly in più, che bagnano tutti gli avversari in un colpo solo.',
    how: [
      ['I jolly Acquazzone', 'Tutti gli altri pescano 1 o 2 carte insieme, e tu scegli il colore.'],
      ['Nessuno perde il turno', 'Dopo l\'acquazzone il prossimo gioca normalmente, a differenza del +2 e del +4.'],
      ['Più siete, più conta', 'In tanti un Acquazzone 2 mette in giro moltissime carte: tienilo per quando qualcuno sta per finire.'],
      ['Varianti di casa', 'Come nella Classica, puoi accenderle qui sotto.'],
    ],
    cards: {
      rain1: 'Scegli il colore e tutti gli altri pescano una carta. Nessuno perde il turno.',
      rain2: 'Scegli il colore e tutti gli altri pescano 2 carte. Nessuno perde il turno.',
    },
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => [...CLASSIC, ...wilds({ rain1: 2, rain2: 2 })],
    rules: ['rain1', 'rain2', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  fools: {
    name: 'Matti', like: null, color: '#a3306f', cover: { color: 'w', value: 'fool' },
    text: 'Una versione che esiste solo su ZERO, ispirata ai jolly di Balatro. Ognuno ha un matto con un potere diverso, che cambia le regole soltanto per lui.',
    how: [
      ['Scegli il tuo matto', 'Prima di iniziare ne vedi tre a caso e ne tieni uno. Il suo potere è sempre acceso, non devi fare nulla.'],
      ['Il jolly lo cambia', 'Quando giochi un Jolly semplice puoi tenere il tuo matto oppure prenderne uno tra due nuovi.'],
      ['Guarda quelli degli altri', 'I matti sono scoperti. Tocca un giocatore, o passaci sopra con il mouse, per leggere il suo potere.'],
      ['Il +4 è libero', 'Qui puoi giocarlo sempre, anche se hai carte del colore in gioco.'],
    ],
    cards: {
      wild: 'Scegli il colore, poi decidi se tenere il tuo matto o cambiarlo.',
      '+4': 'Scegli il colore. Il prossimo pesca 4 carte e perde il turno. Si può giocare sempre.',
    },
    options: [],
    fixed: { fools: true },
    deck: () => [...CLASSIC, ...wilds({ wild: 4 })],
    rules: ['wild', '+4', '+2', 'skip', 'rev'],
  },
};

// I matti: ognuno ne ha uno, e il suo potere piega le regole. A dare effetto ai poteri è engine.js.
export const FOOLS = {
  camaleonte: { name: 'Camaleonte', color: 'g', text: 'Per te il rosso e il giallo sono lo stesso colore.' },
  scala: { name: 'Scalatore', color: 'o', text: 'Puoi giocare anche un numero più alto o più basso di uno, di qualsiasi colore.' },
  gemelli: { name: 'Gemelli', color: 'b', text: 'Quando giochi un numero scarti anche tutti quelli uguali che hai in mano.' },
  giocoliere: { name: 'Giocoliere', color: 'p', text: 'Con ogni jolly scarti anche un\'altra carta a caso, ma non l\'ultima.' },
  scudo: { name: 'Scudo', color: 't', text: 'I +2 e i +4 ti fanno pescare metà delle carte.' },
  specchio: { name: 'Specchio', color: 'v', text: 'Una volta su tre i +2 e i +4 tornano a chi li ha tirati, e tu giochi.' },
  martello: { name: 'Martello', color: 'r', text: 'I tuoi +2 e +4 fanno pescare una carta in più.' },
  ladro: { name: 'Ladro', color: 'w', text: 'Con ogni Salta rifili una tua carta a caso a chi salta.' },
  trottola: { name: 'Trottola', color: 'y', text: 'Dopo un Cambio giro giochi subito di nuovo.' },
  quadrifoglio: { name: 'Quadrifoglio', color: 'b', text: 'Quando peschi al tuo turno trovi una carta giocabile, se nel mazzo c\'è.' },
  vulcano: { name: 'Vulcano', color: 'r', text: 'Quando giochi uno 0 o un 7, tutti gli altri pescano una carta.' },
  fantasma: { name: 'Fantasma', color: 'v', text: 'I Salta non ti fermano e non devi mai chiamare ULTIMA.' },
};

export const OPTIONS = {
  stack: 'I +2 e i +4 si sommano',
  sevenZero: 'Il 7 e lo 0 spostano le mani',
  jumpIn: 'Carte identiche fuori turno',
  drawUntil: 'Si pesca finché si può giocare',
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
  '+4': `Scegli il colore. ${DRAW_LOSE(4)} Vale solo se non hai carte del colore in gioco.`,
  'w+2': 'Scegli il colore, il prossimo pesca 2. Vale solo se non hai carte del colore in gioco.',
  flip: 'Mazzo, scarti e mani si ribaltano sull\'altro lato.',
  skipall: 'Tutti saltano il turno: tocca di nuovo a te.',
  skip2: 'I prossimi due giocatori perdono il turno.',
  until: 'Scegli un colore: il prossimo pesca finché non lo trova.',
  all: 'Scarti insieme tutte le tue carte di quel colore.',
  'r+4': 'Si cambia verso e il nuovo prossimo pesca 4. In due tocca a te rispondere.',
  roulette: 'Il prossimo sceglie un colore e pesca finché non lo trova.',
  pass: 'Tu e il compagno vi passate una carta.',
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
  team: 'Scegli il colore e tocca subito al compagno. Se non può giocare, peschi 2.',
  'team+4': 'Il prossimo e il suo compagno pescano 2 carte ciascuno.',
  two: 'Puoi aggiungere subito un\'altra carta dello stesso colore.',
  clear: 'La pila torna fredda e accetta qualsiasi carta.',
  give: 'Se la pila esplode, regali tu le carte a un altro.',
  dare: 'Il prossimo supera la prova oppure pesca 2 carte.',
  wdare: 'Come Prova, e in più scegli il colore.',
  rain1: 'Tutti gli altri pescano una carta.', rain2: 'Tutti gli altri pescano 2 carte.',
};

// Cosa fa una carta in una certa versione.
export const cardText = (edition, value) => EDITIONS[edition]?.cards?.[value] ?? CARD_TEXT[value];

// Spiegazione estesa delle varianti.
export const OPTION_TEXT = {
  stack: 'Se ti tirano una pescata puoi rispondere con una uguale o più alta: il totale passa al prossimo.',
  sevenZero: 'Con il 7 scambi la mano con chi vuoi, con lo 0 tutti la passano al vicino.',
  jumpIn: 'Se hai una carta uguale per colore e simbolo a quella sul tavolo, la giochi anche se non tocca a te.',
  drawUntil: 'Se non puoi giocare continui a pescare finché trovi una carta buona, e la giochi.',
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
