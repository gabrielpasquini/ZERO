# ZERO

Gioco di carte in pixel per 2-8 giocatori, dal browser. HTML, CSS e JavaScript, senza installare nulla.

## Giocare

1. Uno apre il sito, scrive il nome e tocca **Crea una stanza**.
2. Gli altri inquadrano il QR, oppure aprono il sito e scrivono il codice di 4 lettere.
3. Chi ha creato la stanza preme **Inizia la partita** e tiene aperta la pagina fino alla fine.

Si può giocare anche da soli contro il computer.

## Come si collegano i dispositivi

Le carte viaggiano direttamente tra i dispositivi con WebRTC. Il dispositivo che crea la stanza fa da arbitro: controlla le mosse e manda a ognuno solo le proprie carte.

WebRTC ha bisogno di un punto d'incontro iniziale, che GitHub Pages non può offrire: per questo si usa il server pubblico gratuito di [PeerJS](https://peerjs.com). Serve quindi Internet per entrare in una stanza. Se il collegamento diretto non riesce, PeerJS può far passare i dati (cifrati) da un suo relay. Per usare un server proprio basta modificare `js/config.js`.

Alcune reti Wi-Fi per ospiti (scuole, hotel) impediscono ai dispositivi di vedersi: in quel caso conviene usare l'hotspot di un telefono.

## Sviluppo

- `npm start` avvia il sito in locale, `npm test` prova le regole.
- `js/engine.js` regole, `js/room.js` arbitro e computer, `js/net.js` WebRTC, `js/ui.js` interfaccia, `js/sprites.js` grafica.

Librerie incluse: PeerJS (MIT), qrcode-generator (MIT). Caratteri: Press Start 2P e Pixelify Sans (OFL).
