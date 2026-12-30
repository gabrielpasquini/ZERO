# ZERO

A pixel card game for 2-10 players, right in the browser, in 13 versions. HTML, CSS and JavaScript, nothing to install.

**Play it here: https://gabrielpasquini.github.io/ZERO/**

## How to play

1. One player opens the site, enters a name and taps **Create a room**.
2. The others scan the QR code, or open the site and enter the 4-letter code.
3. Whoever created the room presses **Play**. If they leave or lose the connection, the game passes to another player and goes on.

You can also play alone against the computer.

### Without Internet

Open ZERO once with Internet on every device: from then on it also opens offline. Connect everyone to the same Wi-Fi or to one phone's hotspot (no Internet needed), then tap **Play without Internet**. The host creates an offline room and adds friends one at a time: the friend scans the host's QR code, then the host scans the one that appears on the friend's phone. If either phone still gets a little Internet, one scan is enough and lost connections come back by themselves. With no Internet at all, whoever drops out scans again and gets their seat back. In an offline room the game can't pass to another player, so the host has to stay.

There are also tournaments of 3, 5 or 7 games, quick reactions, characters and card backs to unlock, statistics (saved only on your device), color blind symbols, and a way to install the game as an app on your Home Screen.

## Versions

| Version | Inspired by | In short |
| --- | --- | --- |
| Classic | UNO | The usual rules, with house rules: stacking, 7 and 0, jump in, draw until you can play |
| Two Sides | UNO Flip! | A light side and a dark side |
| Brutal | UNO Show 'em No Mercy | Up to +10, knocked out at 25 cards |
| Pure Wilds | UNO All Wild! | Every card is a wild |
| Card Cannon | UNO Attack / Extreme | The cannon may fire or misfire |
| Energy | UNO Flex | Cards with a second mode, as long as you have energy |
| The Wheel | UNO Spin | Cards that spin the wheel |
| House Party | UNO Party! | Out-of-turn plays, pointed fingers, chains |
| Duos | UNO Teams! | Two against two |
| Three Piles | UNO Triple Play | Three piles that blow up |
| Dare or Draw | UNO Dare! | Live dares, with original texts |
| Soaked | UNO H2O | Wilds that make everyone draw |
| Fools | only in ZERO | Everyone has a power that bends the rules |

The rules follow the official manuals with a few simplifications: the Wild +4 can only be played when it is allowed (no challenge), the first card is always a number, and wins are counted, with points only in tournaments. For Energy, House Party and Soaked the manuals don't list every quantity, so the deck is a reconstruction. The odds of the cannon and the wheel are our own choice.

Fan-made game, not affiliated with Mattel. UNO is a Mattel trademark. Graphics, texts and sounds are original.

## How the devices connect

Cards travel directly between devices over WebRTC. The device that creates the room is the referee: it checks the moves and sends each player only their own cards. The first two guests are an exception: their devices keep a full copy of the game, everyone's cards included, so they can carry on if the referee disappears. The game never shows it, but someone who knows the browser's tools could read it.

WebRTC needs a meeting point to get started, which GitHub Pages can't provide, so the game uses the free public [PeerJS](https://peerjs.com) server. This means you need the Internet to join a room. If a direct connection isn't possible, PeerJS can pass the (encrypted) data through one of its relays. To use your own server, just edit `js/config.js`.

Some guest Wi-Fi networks (schools, hotels) keep devices from seeing each other: in that case, use a phone's hotspot.

## Development

- `npm start` runs the site locally, `npm test` checks the rules.
- After every change to js or css: `npm run version`, so browsers never mix old and new files.
- `js/editions.js` decks and texts of the versions, `js/engine.js` rules, `js/room.js` referee and computer players, `js/net.js` WebRTC.
- `js/ui.js` room and dialogs, `js/table.js` table and animations, `js/sprites.js` cards, `js/fx.js` background and effects, `js/sound.js` sounds and music.
- `js/local.js` and `js/scan.js` offline connection by QR code, `sw.js` copy of the game kept on the device (its first three lines are written by `npm run version`).
- `js/looks.js` characters, card backs and reactions, `js/profile.js` statistics and achievements, `tools/icons.py` app icons.

Bundled libraries: PeerJS (MIT), qrcode-generator (MIT), jsQR (Apache 2.0). Font: Jersey 10 (OFL).
