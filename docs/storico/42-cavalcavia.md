# Il cavalcavia

> §5.53 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.49](38-gyeongbu-curva.md) (le strade curve, dove il cavalcavia era stato lasciato fuori) e
> [§5.52](41-campagna.md) (le provinciali).

### 5.53 — Due strade che si incrociano senza toccarsi

Il §5.49 l'aveva rinviato: «il grafo non ha livelli, e collisioni, `senseAhead` e pedoni assumono che due cose
nello stesso punto si tocchino». La soluzione tiene il grafo piatto e mette il livello sulle entità.

- **Il grafo non cambia.** Le due strade si incrociano senza un nodo comune, e questo basta perché traffico, A*
  della polizia e itinerario non le colleghino. Gli archi della strada di sopra che passano sotto la rampa
  hanno `deck` (l'id del cavalcavia).
- **Ogni entità porta `level` e `lz`** (`world/overpass.js`). `level` è 0 a terra e 1 sulla strada di sopra,
  `lz` l'altezza a cui sta. Si passa a 1 **solo dal piede della rampa**, entrando nella carreggiata dove
  l'impalcato è sotto `STEP` (10 px); si torna a 0 scendendo dall'altro piede. `updateLevel` lo calcola per
  veicoli (`resolveVehicleCollisions`), giocatore a piedi (`resolveCollisions`) e pedoni (dopo le lamiere);
  fuori dal riquadro di un cavalcavia azzera e non costa niente.
- **Due cose si toccano solo alla stessa quota**: `sameLevel` confronta le `lz` (scarto massimo 16 px). Lo usano
  l'urto fra veicoli, le auto contro il giocatore, il pedone che scappa o viene investito, `crossingIsSafe`, e
  in `traffic.js` `senseAhead` (veicoli, pedoni, giocatore), `laneProbe`, `boxBlocked` e `startRecovery`.
  Confrontare le quote e non i livelli fa sì che al piede della rampa, dove `lz` è quasi zero, chi sale e chi
  lo segue si vedano ancora.
- **Dove sbattere** (`levelPush`): chi sta sopra ha i parapetti a `hw` dalla mezzeria; chi sta sotto trova la
  rampa come un terrapieno (spinto fuori di lato) e, sotto l'impalcato, le spalle del ponte al bordo del
  corridoio della strada di sotto (mezza carreggiata più `PAD`, 26 px). Per i veicoli la spinta passa da
  `applyImpact` come un muro.
- **Chi nasce sopra.** Un'auto del traffico che compare su un arco `deck`, allineata con lui, sale subito
  (`deckHint`): senza, nasceva a terra dentro il terrapieno e veniva sputata di lato. Il giocatore che scende
  da un'auto prende la quota dell'auto; il salvataggio registra `level` (campo opzionale: gli slot vecchi
  valgono 0).
- **Pendenza.** Chi sta sopra sente anche la rampa (`deckRise`, sommata al campo di quota). Il profilo è dritto
  con due raccordi parabolici (`EASE` 0,2): impalcato a `DECK_Z` 40, rampe da `RAMP` 520 px, pendenza massima
  ~9,6%. Con una smoothstep e rampe da 420 si arrivava al 14% e i trattori (accel 105) restavano piantati a metà.
- **Disegno** (`render/overpassdraw.js`). La strada dipinta a terra salta il tratto (`curve.gaps`,
  `overpass.splitAround`, usati da `ground.js` per asfalto e segnaletica); la scena lo disegna come un volume
  nella stessa proiezione lineare dei palazzi: pile, muri dei terrapieni (sopra la strada di sotto solo la
  fascia dell'impalcato), piano stradale con alone scuro, segnaletica, giunti e parapetti. L'ombra
  dell'impalcato e una fascia buia fissa vanno nel passaggio delle ombre, sotto tutto quello che sta a terra;
  chi ha `level` 1 esce dalla fila ordinata e si disegna dopo gli impalcati, con l'ombra sul piano e
  `lz` aggiunta alla sua quota di proiezione. La carta resta com'era: la provinciale è disegnata dopo la
  Gyeongbu e ci passa sopra da sé.

**Dove sta.** Ogni provinciale di `campagna.STRADE` che taglia la Gyeongbu ne riceve uno da sé
(`campagna.cavalcavia` → `overpass.findOverpasses`, con l'incrocio a più di ~0,35 di seno e spazio per le due
rampe). Oggi ce n'è uno: la **Statale 1** nuova, da Cheonan (porta ovest, nuova) a Jeonju (porta nord, nuova),
che passa sopra la Gyeongbu a `(4979, 9163)`. Cheonan e Jeonju cambiano disegno per le porte in più; Seoul no.

Misurato: un'auto guidata sopra sale a 40 e scende senza un graffio, due sotto (nei due sensi) restano a 0;
di lato contro la rampa ci si ferma col muso sul terrapieno; a piedi i parapetti tengono a 29 px dalla mezzeria
(`hw` 38 meno il raggio), dal piede si sale fino in cima e sotto l'impalcato si resta a terra. In 60 s di
traffico vicino all'incrocio 24 mezzi, 15 passati sopra e 8 sotto, nessuno al livello sbagliato su un arco
`deck` e nessuno fermo più di 6 s. `campagna-census` (con l'eccezione dell'incrocio sotto il cavalcavia),
`korea-census`, `regioni-census`, `atto-3` (66 voci), `kkachi`, `itinerario` passano; la scena nuova è `cavalcavia.scene`.

**Lasciato fuori.** I colpi e le esplosioni ignorano i livelli: da sopra si spara a chi passa sotto e viceversa,
che è plausibile e costa zero. Nessun cavalcavia dentro le città: la maglia di Seoul è un reticolo di nodi a
ogni incrocio, e una sopraelevata vorrebbe archi senza nodi lunghi un quartiere. Un edificio alto vicino a un
impalcato verrebbe coperto dall'impalcato (si disegna dopo la fila ordinata): in campagna non ce ne sono.

Per aggiungerne un altro: una provinciale in `STRADE` che tagli la Gyeongbu lontano dagli innesti. Per farlo fra
due strade qualunque, `findOverpasses(sopra, sotto)` vuole due spezzate con `pts` e `width`; poi gli archi di
sopra vanno marcati `deck` e la curva di sopra riceve `gaps`, come in `campagna.cavalcavia`.
