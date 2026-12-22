# ZERO

Gioco di carte in pixel per 2-10 giocatori, dal browser, in 12 versioni. HTML, CSS e JavaScript, senza installare nulla.

## Giocare

1. Uno apre il sito, scrive il nome e tocca **Crea una stanza**.
2. Gli altri inquadrano il QR, oppure aprono il sito e scrivono il codice di 4 lettere.
3. Chi ha creato la stanza preme **Inizia la partita** e tiene aperta la pagina fino alla fine.

Si può giocare anche da soli contro il computer.

## Versioni

| Versione | Ispirata a | In breve |
| --- | --- | --- |
| Classica | UNO | Regole di sempre, con varianti: accumulo, 7 e 0, fuori turno, pesca finché puoi |
| Doppia faccia | UNO Flip! | Lato chiaro e lato scuro |
| Senza pietà | UNO Show 'em No Mercy | Fino a +10, eliminati a 25 carte |
| Tutti jolly | UNO All Wild! | Ogni carta è un jolly |
| Lanciacarte | UNO Attack / Extreme | Il lanciacarte può sparare o fare cilecca |
| Flessibile | UNO Flex | Carte con un secondo modo, finché hai energia |
| La ruota | UNO Spin | Carte che fanno girare la ruota |
| Festa | UNO Party! | Fuori turno, dita puntate, catene |
| A squadre | UNO Teams! | Due contro due |
| Tre mazzi | UNO Triple Play | Tre pile che esplodono |
| Obbligo o pesca | UNO Dare! | Prove dal vivo, con testi originali |
| Acquazzone | UNO H2O | Jolly che fanno pescare tutti |

Le regole seguono i manuali ufficiali con qualche semplificazione: il jolly +4 si può giocare solo quando è valido (niente sfida), la prima carta è sempre un numero, non si contano i punti ma le vittorie. Per Flessibile, Festa e Acquazzone i manuali non elencano tutte le quantità, quindi il mazzo è una ricostruzione. Le probabilità del lanciacarte e della ruota sono scelte nostre.

Gioco amatoriale, non affiliato a Mattel. UNO è un marchio di Mattel. Grafica, testi e suoni sono originali.

## Come si collegano i dispositivi

Le carte viaggiano direttamente tra i dispositivi con WebRTC. Il dispositivo che crea la stanza fa da arbitro: controlla le mosse e manda a ognuno solo le proprie carte.

WebRTC ha bisogno di un punto d'incontro iniziale, che GitHub Pages non può offrire: per questo si usa il server pubblico gratuito di [PeerJS](https://peerjs.com). Serve quindi Internet per entrare in una stanza. Se il collegamento diretto non riesce, PeerJS può far passare i dati (cifrati) da un suo relay. Per usare un server proprio basta modificare `js/config.js`.

Alcune reti Wi-Fi per ospiti (scuole, hotel) impediscono ai dispositivi di vedersi: in quel caso conviene usare l'hotspot di un telefono.

## Sviluppo

- `npm start` avvia il sito in locale, `npm test` prova le regole.
- Dopo ogni modifica a js o css: `npm run version`, così i browser non mescolano file vecchi e nuovi.
- `js/editions.js` mazzi e testi delle versioni, `js/engine.js` regole, `js/room.js` arbitro e computer, `js/net.js` WebRTC.
- `js/ui.js` stanza e finestre, `js/table.js` tavolo e animazioni, `js/sprites.js` carte, `js/fx.js` sfondo ed effetti, `js/sound.js` suoni e musica.

Librerie incluse: PeerJS (MIT), qrcode-generator (MIT). Caratteri: Press Start 2P e Pixelify Sans (OFL).
