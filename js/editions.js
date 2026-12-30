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
    name: 'Classic', like: 'UNO', color: '#d4322f', cover: { color: 'r', value: '0' },
    text: 'The game everyone knows: get rid of your cards before anybody else.',
    how: [
      ['Your turn', 'Play a card that matches the color, number or symbol of the one on the table. If you can\'t, you draw one: if it fits you can play it right away, otherwise you pass.'],
      ['The +4 has a catch', 'You can only use it when you have no cards of the current color.'],
      ['House rules', 'Below you can switch on the extra rules friends usually play with.'],
    ],
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => CLASSIC,
    rules: ['skip', 'rev', '+2', 'wild', '+4'],
  },
  flip: {
    name: 'Two Sides', like: 'UNO Flip!', color: '#7a4fc0', cover: { color: 't', value: 'flip' },
    text: 'Every card has two faces. You start on the light side, but a single Flip card sends everyone to the dark one, which is much meaner.',
    how: [
      ['The Flip card', 'It turns over the deck, the discard pile and everyone\'s hand at once. The cards you were holding become different ones.'],
      ['Light side', 'The penalties are mild: +1 and Wild +2.'],
      ['Dark side', 'The colors change, and in come the +5, Skip All and Color Hunt, which makes you draw until the chosen color turns up.'],
      ['Watch the backs', 'You can see the other face of your opponents\' cards: that\'s what they will hold after the next Flip.'],
    ],
    cards: {
      flip: 'The deck, the discard pile and all hands turn over. If a wild ends up on top, you choose the color.',
      until: 'Dark side only. Choose a color: the next player draws until they find it and loses their turn. Only allowed if you have no cards of the current color.',
    },
    options: [],
    // I due lati vengono abbinati a caso in newGame.
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), '+1': 2, rev: 2, skip: 2, flip: 2 }), ...wilds({ wild: 4, 'w+2': 4 })],
    dark: () => [...each(DARK, { ...numbers(1, 9, 2), '+5': 2, rev: 2, skipall: 2, flip: 2 }), ...wilds({ wild: 4, until: 4 }).map((c) => ({ ...c, night: true }))],
    rules: ['+1', 'skip', 'rev', 'flip', 'w+2', '+5', 'skipall', 'until'],
  },
  mercy: {
    name: 'Brutal', like: 'UNO Show \'em No Mercy', color: '#1b1626', cover: { color: 'w', value: '+10' },
    text: 'The cruelest version: draws add up, hands move around the table, and anyone holding too many cards is knocked out.',
    how: [
      ['25 cards and you\'re out', 'Reach 25 cards and you are knocked out. You win by emptying your hand or by being the last one left.'],
      ['Draws add up', 'Hit by a +2? Answer with another draw card of equal or higher value, in any color. Whoever can\'t answer draws the whole total and loses their turn.'],
      ['Draw until you can play', 'With nothing to play, you keep drawing until you find a card that fits, and you have to play it.'],
      ['The 7 and the 0', 'A 7 swaps your hand with any player you like. With a 0, everyone passes their hand to the next player.'],
    ],
    cards: {
      '+2': 'The next player draws 2 cards and loses their turn, unless they answer with an equal or higher draw card. Then the draws add up.',
      '+4': 'The next player draws 4 cards and loses their turn, unless they answer with an equal or higher draw card. Then the draws add up.',
      '+6': 'The next player draws 6 cards and loses their turn, unless they answer with an equal or higher draw card. Then the draws add up.',
      '+10': 'The next player draws 10 cards and loses their turn, unless they answer with an equal or higher draw card. Then the draws add up.',
      'r+4': 'Play changes direction and the new next player has to draw 4, or answer. Careful: with two players, the +4 comes back to you.',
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
    name: 'Pure Wilds', like: 'UNO All Wild!', color: '#e0663a', cover: { color: 'w', value: 'swap' },
    text: 'No colors and no numbers. Every card can always be played, so all that matters is who you hit and when.',
    how: [
      ['Always a move', 'Any card works at any time. You never get stuck.'],
      ['Choose well', 'Half of the cards are plain wilds with no effect. The others skip, make people draw or steal a hand: save them for the right moment.'],
      ['Stop whoever is about to win', 'Players with few cards finish fast. Make them draw with a Target, or take their hand with a Swap.'],
    ],
    cards: {
      '+4': 'The next player draws 4 cards and loses their turn.',
      wild: 'No effect: it just gets rid of a card.',
      swap: 'You swap hands with a player of your choice. You have to do it, even if it\'s a bad deal.',
    },
    options: [],
    fixed: { allWild: true },
    deck: () => wilds({ wild: 54, rev: 14, skip: 14, '+2': 10, skip2: 6, '+4': 6, 't+2': 4, swap: 4 }),
    rules: ['wild', 'rev', 'skip', 'skip2', '+2', '+4', 't+2', 'swap'],
  },
  attack: {
    name: 'Card Cannon', like: 'UNO Attack / Extreme', color: '#2c79c4', cover: { color: 'b', value: 'hit2' },
    text: 'The deck is a machine that shoots cards. Each time you press it, either nothing happens or you get blasted.',
    how: [
      ['The cannon', 'When you would normally draw, you press the cannon instead, and then your turn ends. If it fires, you get 1 to 6 cards.'],
      ['The tension builds', 'The first press fires one time in five. Every press that doesn\'t fire raises the risk, and the fifth in a row always fires.'],
      ['Hits add up', 'A Hit forces the next player to press once or twice. They can escape by playing another Hit: the presses add up and move on.'],
    ],
    cards: {
      hit1: 'The next player presses the cannon once and loses their turn. If they play another Hit, the presses add up and move on.',
      hit2: 'The next player presses the cannon twice and loses their turn. If they play another Hit, the presses add up and move on.',
      attack: 'Choose the color and a player, who presses twice. Then play goes on from the player after them.',
    },
    options: [],
    fixed: { launcher: true, stack: true },
    deck: () => [...each(LIGHT, { ...numbers(1, 9, 2), rev: 1, skip: 2, all: 2, hit1: 1, hit2: 2 }), ...wilds({ wild: 4, attack: 4 })],
    rules: ['hit1', 'hit2', 'attack', 'all', 'skip', 'rev', 'wild'],
  },
  flex: {
    name: 'Energy', like: 'UNO Flex', color: '#3f9a4c', cover: { color: 'g', value: '4', alt: { color: 'y', value: '4' } },
    text: 'Many cards have a second use, stronger or handier. To use it, you spend your energy.',
    how: [
      ['Your energy', 'Everyone starts with it on. Using a card\'s second mode turns it off.'],
      ['Getting it back', 'Play a number with a lightning bolt. If everybody runs out, it comes back on for everyone.'],
      ['Two-color numbers', 'With energy they also count as their second color: handy when you don\'t have the right one.'],
      ['Boosted action cards', 'With energy, a +2 makes everyone else draw one card and a Skip skips everybody. When you play the card, you are asked how to use it.'],
    ],
    cards: {
      allflip: 'Players with energy lose it, and players without it get it back. You also choose the color.',
      't+2': 'Instead of a Wild: choose the color and who draws 2 cards.',
      't+4': 'Instead of a +4: choose the color and who draws 4 cards.',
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
    name: 'The Wheel', like: 'UNO Spin', color: '#eba92a', cover: { color: 'y', value: '3', mark: 'spin' },
    text: 'Some cards spin a wheel with eight slices. It can clear half your hand or fill it up.',
    how: [
      ['When it spins', 'When you play a number with a spiral or a Wild Spin. Whoever played the card spins it.'],
      ['Five bad slices', 'Four make you draw until the color shown turns up. On the fifth you pick the color, but you still draw until you find it.'],
      ['Three good slices', 'You swap hands with any player, you discard all your cards of one color, or you get Double.'],
      ['Double', 'It works for everyone until the next spin: after a number, you can play a second card right away.'],
    ],
    options: [],
    deck: () => [
      ...mark(each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), '+2': 2, rev: 2, skip: 2 }), range(1, 5), 'spin'),
      ...wilds({ wild: 4, spin: 4, '+4': 4 }),
    ],
    rules: ['spin', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  party: {
    name: 'House Party', like: 'UNO Party!', color: '#d64a8c', cover: { color: 'w', value: 'pileup' },
    text: 'Made for crowded tables: you can play even when it\'s not your turn, and you all decide together who gets punished.',
    how: [
      ['Out of turn', 'If you have the same number in the same color as the card on the table, play it right away. The game goes on from you.'],
      ['Point Fingers', 'Everyone secretly picks a player. Each player draws one card for every finger pointed at them.'],
      ['The Pile-Up', 'A second pile opens. Players take turns adding a card of the same color or a wild, and the first one who can\'t takes it all.'],
      ['Chained', 'Two players get tied together: when one draws, so does the other. It lasts until another Chained or a Point Fingers is played.'],
    ],
    cards: {
      point: 'Everyone secretly points at another player. You draw one card for each finger pointed at you, up to 5. With two players, you both draw one card.',
      pileup: 'A second pile opens with a card from the deck. Players take turns adding a card of the same color or a wild, with no effects. Whoever can\'t takes the whole pile.',
      together: 'Choose the color and two players to chain: when one draws, so does the other.',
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
    name: 'Duos', like: 'UNO Teams!', color: '#2a9d9a', cover: { color: 'w', value: 'team' },
    text: 'Two against two, with your partner sitting across from you. Emptying your own hand isn\'t enough: you both have to do it.',
    how: [
      ['Win as a pair', 'The team that empties both of its hands wins.'],
      ['If you finish first', 'Your partner gives you half of their cards and you\'re back in the game. If they only have one left, you wait and it\'s up to them to finish.'],
      ['Help each other', 'Numbers with arrows let you trade a card. With Teamwork you choose the color and your partner plays right away.'],
      ['LAST CARD! for two', 'If your partner is down to one card and forgets, you can press the button for them.'],
    ],
    cards: {
      pass: 'It\'s a normal number, but after you play it you and your partner trade a card of your choice.',
      team: 'Choose the color and your partner plays right away. If they have nothing to play, you draw 2 cards and their turn is skipped.',
      'team+4': 'Choose the color. The next player and their partner draw 2 cards each, and the next player loses their turn.',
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
    name: 'Three Piles', like: 'UNO Triple Play', color: '#8a5a34', cover: { color: 'g', value: 'two' },
    text: 'Three discard piles instead of one. Every card heats them up, and if one blows up, you draw the cards.',
    how: [
      ['Lit piles', 'You can only play on the lit piles, which change every turn. You choose which one.'],
      ['The heat', 'Every card played fills the bar under the pile. The limit changes every time: a pile can take 4 to 9 cards.'],
      ['The explosion', 'Whoever pushes it over the limit draws 1 to 4 cards, then the pile cools down.'],
      ['Drawing won\'t save you', 'If you draw and don\'t play, a random lit pile heats up anyway.'],
    ],
    cards: {
      wild: 'Goes on any lit pile. After that, the pile accepts any color.',
      two: 'You can add another card of the same color right away. For the pile, they count as one.',
      clear: 'The pile cools down completely and accepts any color.',
      give: 'If this card makes the pile blow up, a player of your choice draws the cards. After that, the pile accepts any color.',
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
    name: 'Dare or Draw', like: 'UNO Dare!', color: '#a81f36', cover: { color: 'r', value: 'dare' },
    text: 'No +2 and no +4: whoever gets hit chooses between drawing cards and doing a live dare. Best when you\'re all in the same room.',
    how: [
      ['Dare or draw', 'Whoever gets a Dare reads it and decides: draw 2 cards, or accept and do it.'],
      ['Who judges', 'Whoever played the card decides if the dare was done. If it failed, you draw the 2 cards anyway.'],
      ['You lose your turn anyway', 'Doing the dare saves you from the cards, but not from losing your turn.'],
      ['Types of dares', 'Whoever created the room picks one of three collections below.'],
    ],
    cards: {
      dare: 'The next player chooses: do a live dare or draw 2 cards. Either way, they lose their turn.',
      wdare: 'Like a Dare, but it can always be played and you also choose the color.',
    },
    options: ['dares'],
    fixed: {},
    deck: () => [...each(LIGHT, { ...numbers(0, 0, 1), ...numbers(1, 9, 2), rev: 2, skip: 2, dare: 2 }), ...wilds({ wdare: 8 })],
    rules: ['dare', 'wdare', 'skip', 'rev'],
  },
  h2o: {
    name: 'Soaked', like: 'UNO H2O', color: '#53a5e0', cover: { color: 'w', value: 'rain2' },
    text: 'Classic with four extra wilds that soak all your opponents at once.',
    how: [
      ['Downpour wilds', 'Everyone else draws 1 or 2 cards together, and you choose the color.'],
      ['Nobody loses a turn', 'After a downpour the next player plays as usual, unlike with a +2 or a +4.'],
      ['The more, the wetter', 'In a big group a Downpour 2 hands out a lot of cards: save it for when someone is about to win.'],
      ['House rules', 'Just like in Classic, you can switch them on below.'],
    ],
    cards: {
      rain1: 'Choose the color, and everyone else draws one card. Nobody loses their turn.',
      rain2: 'Choose the color, and everyone else draws 2 cards. Nobody loses their turn.',
    },
    options: ['stack', 'sevenZero', 'jumpIn', 'drawUntil'],
    deck: () => [...CLASSIC, ...wilds({ rain1: 2, rain2: 2 })],
    rules: ['rain1', 'rain2', 'skip', 'rev', '+2', 'wild', '+4'],
  },
  fools: {
    name: 'Fools', like: null, color: '#a3306f', cover: { color: 'w', value: 'fool' },
    text: 'A version you\'ll only find in ZERO, inspired by Balatro\'s jokers. Everyone has a fool with a different power, which bends the rules for them alone.',
    how: [
      ['Choose your fool', 'Before the game you see three at random and keep one. Its power is always on, you don\'t have to do anything.'],
      ['Wilds let you change it', 'When you play a plain Wild you can keep your fool or take one of two new ones.'],
      ['Look at the others', 'Fools are face up. Tap a player, or hover over them with the mouse, to read their power.'],
      ['The +4 is free', 'Here you can always play it, even if you have cards of the current color.'],
    ],
    cards: {
      wild: 'Choose the color, then decide whether to keep your fool or change it.',
      '+4': 'Choose the color. The next player draws 4 cards and loses their turn. It can always be played.',
    },
    options: [],
    fixed: { fools: true },
    deck: () => [...CLASSIC, ...wilds({ wild: 4 })],
    rules: ['wild', '+4', '+2', 'skip', 'rev'],
  },
};

// I matti: ognuno ne ha uno, e il suo potere piega le regole. A dare effetto ai poteri è engine.js.
export const FOOLS = {
  camaleonte: { name: 'Chameleon', color: 'g', text: 'For you, red and yellow are the same color.' },
  scala: { name: 'Climber', color: 'o', text: 'You can also play a number one higher or one lower, in any color.' },
  gemelli: { name: 'Twins', color: 'b', text: 'When you play a number, you also discard all the matching ones in your hand.' },
  giocoliere: { name: 'Juggler', color: 'p', text: 'With every wild you also discard another random card, but never your last one.' },
  scudo: { name: 'Shield', color: 't', text: 'A +2 or +4 makes you draw only half the cards.' },
  specchio: { name: 'Mirror', color: 'v', text: 'One time in three, a +2 or +4 bounces back to whoever played it, and you take your turn.' },
  martello: { name: 'Hammer', color: 'r', text: 'Your +2 and +4 make people draw one extra card.' },
  ladro: { name: 'Thief', color: 'w', text: 'With every Skip, you slip one of your cards, at random, to whoever is skipped.' },
  trottola: { name: 'Spinning Top', color: 'y', text: 'After a Reverse, you play again right away.' },
  quadrifoglio: { name: 'Lucky Clover', color: 'b', text: 'When you draw on your turn, you find a playable card, if the deck has one.' },
  vulcano: { name: 'Volcano', color: 'r', text: 'When you play a 0 or a 7, everyone else draws one card.' },
  fantasma: { name: 'Ghost', color: 'v', text: 'Skips don\'t stop you, and you never have to call LAST CARD.' },
};

export const OPTIONS = {
  stack: '+2 and +4 cards add up',
  sevenZero: '7 and 0 move hands around',
  jumpIn: 'Identical cards out of turn',
  drawUntil: 'Draw until you can play',
};

export const CARD_NAMES = {
  skip: 'Skip', rev: 'Reverse', wild: 'Wild', flip: 'Flip', skipall: 'Skip All', skip2: 'Skip Two',
  'w+2': 'Wild +2', '+4': '+4', until: 'Color Hunt', all: 'Discard All', 'r+4': 'Reverse +4', roulette: 'Roulette',
  't+2': 'Target +2', 't+4': 'Target +4', swap: 'Swap', hit1: 'Hit 1', hit2: 'Hit 2', attack: 'Attack',
  all1: 'All +1', all2: 'All +2', revskip: 'Reverse and Skip', allflip: 'Energy Switch', spin: 'Wild Spin', point: 'Point Fingers',
  pileup: 'Pile-Up', together: 'Chained', team: 'Teamwork', 'team+4': 'Team +4', two: 'Play Two', clear: 'Cool Down',
  give: 'Gift', dare: 'Dare', wdare: 'Wild Dare', rain1: 'Downpour 1', rain2: 'Downpour 2',
};

const DRAW_LOSE = (n) => `The next player draws ${n === 1 ? 'one card' : n + ' cards'} and loses their turn.`;
export const CARD_TEXT = {
  skip: 'The next player loses their turn.',
  rev: 'Play goes the other way around. With two players it works like a Skip.',
  wild: 'It can always be played, and you choose the color.',
  '+1': DRAW_LOSE(1), '+2': DRAW_LOSE(2), '+5': DRAW_LOSE(5), '+6': DRAW_LOSE(6), '+10': DRAW_LOSE(10),
  '+4': `Choose the color. ${DRAW_LOSE(4)} Only allowed if you have no cards of the current color.`,
  'w+2': 'Choose the color, and the next player draws 2. Only allowed if you have no cards of the current color.',
  flip: 'The deck, the discard pile and all hands turn over to the other side.',
  skipall: 'Everyone else is skipped: it\'s your turn again.',
  skip2: 'The next two players lose their turn.',
  until: 'Choose a color: the next player draws until they find it.',
  all: 'You discard all your cards of that color at once.',
  'r+4': 'Play changes direction and the new next player draws 4. With two players, you are the one who has to answer.',
  roulette: 'The next player chooses a color and draws until they find it.',
  pass: 'You and your partner trade a card.',
  7: 'You swap hands with any player you like.',
  0: 'Everyone passes their hand to the next player.',
  't+2': 'Choose who draws 2 cards.', 't+4': 'Choose who draws 4 cards.',
  swap: 'You have to swap hands with another player.',
  hit1: 'The next player presses the cannon once. They can answer with another Hit.',
  hit2: 'The next player presses the cannon twice. They can answer with another Hit.',
  attack: 'Choose who presses twice. Then play goes on from the player after them.',
  all1: 'Instead of a +2: everyone else draws one card.',
  all2: 'Instead of a Wild: everyone else draws 2 cards.',
  revskip: 'Instead of a Reverse: play changes direction and the first player is skipped.',
  allflip: 'Everyone\'s energy switches: on becomes off, off becomes on.',
  spin: 'Choose the color and spin the wheel, just like with the spiral numbers.',
  point: 'Everyone points at another player: you draw one card for each finger pointed at you, up to 5.',
  pileup: 'A small pile starts: players take turns adding a card of the same color. Whoever can\'t takes it all.',
  together: 'You chain two players: when one draws, so does the other.',
  team: 'Choose the color and your partner plays right away. If they can\'t, you draw 2.',
  'team+4': 'The next player and their partner draw 2 cards each.',
  two: 'You can add another card of the same color right away.',
  clear: 'The pile cools down and accepts any card.',
  give: 'If the pile blows up, you give the cards to someone else.',
  dare: 'The next player does the dare or draws 2 cards.',
  wdare: 'Like a Dare, and you also choose the color.',
  rain1: 'Everyone else draws one card.', rain2: 'Everyone else draws 2 cards.',
};

// Cosa fa una carta in una certa versione.
export const cardText = (edition, value) => EDITIONS[edition]?.cards?.[value] ?? CARD_TEXT[value];

// Spiegazione estesa delle varianti.
export const OPTION_TEXT = {
  stack: 'If someone makes you draw, you can answer with an equal or higher draw card: the total moves on to the next player.',
  sevenZero: 'A 7 swaps your hand with any player you like, and with a 0 everyone passes their hand to the next player.',
  jumpIn: 'If you have a card with the same color and symbol as the one on the table, you can play it even when it\'s not your turn.',
  drawUntil: 'If you can\'t play, you keep drawing until you find a card that fits, and you play it.',
};

// La ruota (spicchi in ordine).
export const WHEEL = ['r', 'swap', 'y', 'discard', 'g', 'double', 'b', 'choose'];
export const WHEEL_TEXT = {
  r: 'Draw until you find a red', y: 'Draw until you find a yellow', g: 'Draw until you find a green', b: 'Draw until you find a blue',
  swap: 'Swap hands with any player', discard: 'Discard all your cards of one color',
  double: 'Double: after a number, you can play a second card', choose: 'Choose a color and draw until you find it',
};

export const DARES = {
  family: {
    name: 'Family',
    list: [
      'Stay still like a statue until your next turn.',
      'Speak only in rhyme until your next turn.',
      'Act out an animal: the others have to guess it.',
      'Count down from 20 without a mistake.',
      'Give every player a sincere compliment.',
      'Tell a joke. Somebody has to laugh.',
      'Keep one arm up until your next turn.',
      'Say a tongue twister three times in a row.',
      'Play your next turn with the hand you never use.',
      'Name 8 fruits in 10 seconds.',
    ],
  },
  show: {
    name: 'Showtime',
    list: [
      'Sing the chorus of a song chosen by the others.',
      'Dance for 15 seconds without music.',
      'Imitate someone here until the others guess who it is.',
      'Commentate the next turn like a sports match.',
      'Act out a dramatic scene holding your cards.',
      'Do a catwalk to the door and back.',
      'Introduce the player on your right like a star.',
      'Play an air guitar solo.',
      'Sell an object in the room like on TV.',
      'Talk in a cartoon voice until your next turn.',
    ],
  },
  brave: {
    name: 'Daring',
    list: [
      'Balance on one foot for 30 seconds.',
      'Show the last photo you took with your phone.',
      'Do 10 squats.',
      'Don\'t laugh for a minute while the others try to make you.',
      'Tell your most embarrassing story.',
      'Play your next turn with your cards face up.',
      'Answer honestly one question from whoever dared you.',
      'Have a staring contest with a player: whoever laughs first loses.',
      'Speak with an accent chosen by the others for two turns.',
      'Let the player next to you pick a hairstyle for you, and keep it.',
    ],
  },
};
