# La carta a tasselli

> §5.55 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.30](19-itinerario-sulla-carta.md) (l'itinerario verso il blip, che resta com'era) e
> [§5.25](14-mappa-unica-corea.md) (la texture unica della Corea, che resta sotto come ripiego).

### 5.55 — Minimappa e mappa di pausa nitide, punti del navigatore, avatar nuovo

La minimappa e la mappa piena ritagliavano la stessa texture da 1200×1714 px per un mondo di 16.800×24.000:
0,07 px di carta per px di mondo. La minimappa ingrandiva una settantina di pixel fino a 196, la mappa piena al
massimo zoom faceva lo stesso, e tutte e due si vedevano sfocate.

- **Tasselli** (`world/maptiles.js`). La carta si disegna a pezzi da 256 px direttamente dai dati della città, a
  quattro livelli (`LEVELS`: 0,05 · 0,16 · 0,4 · 1 px di carta per px di mondo). `draw(ctx, wx, wy, scale, …)`
  sceglie il livello dalla scala **reale** (legge la trasformazione del contesto, quindi tiene conto di dpr e
  della minimappa rimpicciolita su mobile), mette in coda i tasselli che mancano e intanto copre i buchi col
  padre già pronto o con la texture vecchia. `tick()`, una volta per frame in `main.render`, ne costruisce
  entro `FRAME_BUDGET_MS` (7 ms); uno costa 1,5-2,5 ms. Cache di `CACHE_MAX` (180) tasselli, la meno usata esce.
- **Cosa c'è in un tassello**, dal basso: campo morbido di terra e biomi (`urbanAt`/`biomeAt` su 20×20, steso
  liscio), isolati con il marciapiede e gli spazi aperti (`decor`: prati, piazze, campi, stagni), acqua da
  `isWater` su 48×48 con una riva più chiara, moli e piazzali, strade in due passate (prima tutti i bordi
  scuri, poi tutti i pieni: incroci puliti), mezzeria tratteggiata dei viali e quella delle superstrade al
  livello fitto, piste, rilievo, alberi (da 0,4 in su, a secchi da 800 px), edifici con un'ombra corta e il
  tetto tinto appena col loro colore, più chiaro se alti. Palette in `MAP_STYLE`.
- **Il rilievo non è più soft-light**: su una carta scura schiariva tutto, strade comprese, e la città sembrava
  nella nebbia. Ombre e luci sono due veli separati (nero fino a α 60, bianco fino a 9).
- **Mappa piena** (`ui/mapview.js`). A tutto schermo, si apre centrata sul giocatore alla scala del quartiere
  (`OPEN_SPAN` 2600 px di mondo sulla media geometrica dei lati) e con la rotella si arriva a tutta la Corea
  (`minScale`), zoomando attorno al cursore. Trascinare sposta, WASD/frecce anche, Q/E o +/− zoomano, C
  ricentra, L nasconde la legenda. I nomi compaiono per scala: le tre città sotto 0,06, i quartieri sopra,
  i paesi da 0,025, metro e luoghi da 0,2-0,3, commissariati, ospedali e officine da 0,5, i negozi da 0,85; un
  filtro di collisione li fa cedere fra loro. Sotto 0,05 le icone dei servizi spariscono. Righello in basso a
  destra. L'anteprima del menu di pausa è `drawPanel`, lo stesso disegno in un riquadro senza comandi.
- **Punti del navigatore** (`world/waypoints.js`). Fino a `MAX_WAYPOINTS` (5), colore legato al numero.
  Tasto destro (tenere premuto su touch, `HOLD_S` 0,55 s) mette o toglie; un clic fermo su un punto lo
  attiva, ripremerlo lo spegne; un clic sul rombo della missione ridà il navigatore alla missione. Il nuovo
  punto diventa attivo. `RouteGuide.pick` preferisce il punto attivo al blip; arrivati entro 90 px si toglie da
  solo. A mappa aperta il mondo è fermo, quindi la carta chiama `route.update` da sé, o un punto appena messo
  resterebbe senza strada fino alla chiusura. Si salvano (`waypoints`, campo opzionale).
- **Minimappa** (`hud._drawMinimap`). Usa i tasselli; in auto si allarga con la velocità da 1000 a 1700 px di
  mondo (`MINIMAP_WORLD_FAST`), smussata. Mostra i punti dentro il ritaglio e quello attivo anche fuori, con
  la punta sul bordo e la distanza. L'itinerario prende il colore della meta.
- **Avatar.** Il cerchio sotto la minimappa usa la testa dei pannelli (`cast:jaemin:head-fermo`, R2); il
  ritratto di `getHeroPortrait` resta il ripiego senza PNG.
- A mappa aperta l'HUD non si disegna (la carta copre tutto, e chiederebbe i tasselli della minimappa); restano
  i suoi avvisi, `hud.drawToasts`.
