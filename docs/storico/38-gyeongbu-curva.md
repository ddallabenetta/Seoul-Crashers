# La Gyeongbu curva

> §5.49 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.25](14-mappa-unica-corea.md) (la mappa unica e l'autostrada a tre rettilinei) e [§5.48](37-rilievo.md).

### 5.49 — Tappa 3 della mappa più varia: la prima strada curva

Fino a qui ogni strada del gioco era un asse (`vLines`/`hLines`), e la Gyeongbu era tre rettilinei a
gomito. Ora è una spezzata morbida: esce da Seoul dritta verso sud, piega verso est con un curvone, fa
tre anse larghe fra le risaie e scende su Busan con un secondo curvone.

- **Tracciato** (`korea.addExpressway`): un poligono di controllo a gomiti, smussato con Chaikin (5 passi)
  e ricampionato in corde di `CURVE_STEP` (120 px). I gomiti diventano curvoni; i vertici intermedi,
  alternati di ±1,6·`CURVE_WAVE`, le anse (ampiezza reale ±250 px). Nessun `rng`: Seoul non si muove.
- **Grafo**: ogni corda è un arco con `curve: true`; i nodi intermedi sono `shape: true`, punti di
  forma e non incroci (niente semaforo, `hWidth`/`vWidth` a 0). `edge.axis` resta, scelto dalla
  direzione prevalente, per chi lo legge ancora.
- **Traffico**: `turnOf` classifica la svolta **per angolo** (prodotto scalare > 0,7 è dritto), non
  per asse; sulla maglia ortogonale il risultato è identico. Sui nodi `shape` la mezza larghezza
  d'incrocio è zero e non si fa la logica d'incrocio (`boxBlocked`, prenotazione). I posti di blocco e
  i chiodi della polizia saltano le corde (`e.curve`): vanno messi dove la strada è dritta.
- **Disegno**: `korea.curves` è una lista di spezzate con larghezza; `ground.js` stende asfalto
  (tratto spesso, giunti tondi, la stessa grana) e segnaletica (righe parallele, `offsetPts`), la
  minimappa le traccia in `maptexture.js`.
- **Ricerche**: `roadIndex` riceve ogni corda col suo riquadro più il segmento; `isOnRoad` risponde
  sulla distanza dal segmento, `roadclearance` usa il riquadro (prudente).
- **Chi cercava la Gyeongbu a quota fissa** ora chiede `expressway.yAt(x)`: M9 (nebbia, ripartenza,
  convoglio, tagli di fase), Kkachi (`sullaGyeongbu`), le aree di servizio (sul tratto più piatto
  vicino a 0,3 e 0,68) e le scene `atto-3` e `korea-census`.

Misurato: 60 auto passate sulle corde in 60 s, nessuna fuori dall'asfalto, 3 campioni fermi su 909.
`atto-3`, `kkachi`, `korea-census` (zero muri, zero strada in acqua), `regioni-census` e `itinerario`
passano.

**Lasciato fuori: il cavalcavia.** Un incrocio a livelli separati vuole due archi che si incrociano
senza nodo, a quote diverse: il grafo non ha livelli, e collisioni, `senseAhead` e pedoni assumono
che due cose nello stesso punto si tocchino. È un lavoro del motore, non della mappa; i ponti sul Han
del §5.48 sono finora l'unico "sopra e sotto" del gioco.

Per fare un'altra strada curva: una spezzata in `korea.curves` (o `city.curves`) con `pts`, `width`,
`arterial`, e una catena di archi `curve` con nodi `shape`, come in `addExpressway`.
