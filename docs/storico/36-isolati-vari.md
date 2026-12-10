# Isolati vari

> §5.47 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: l'urbanistica dinamica di [§5.1](01-urbanistica-e-rilievo.md).

### 5.47 — Tappa 1 della mappa più varia: isolati che non sono più quadrati

Il problema, visto dall'utente: «i blocchi di edifici e parchi sono perfettamente quadrati». Sui 154 isolati
urbani di Seoul il 58 % aveva un rapporto fra i lati sotto 1,35, e i disassamenti erano **uno**. La tappa resta
dentro il modello di §5.1 (tutto è `on[]`, gli isolati restano rettangoli): niente a valle ha dovuto cambiare.

Quattro leve, tutte in `citygen.js`:

- **Campata larga** (`WIDE_SPAN`). In `genLines` una via secondaria su quattro prende un passo ×1,55-1,9.
  Due effetti: isolati lunghi in una direzione, e il varco che serve a un disassamento.
- **Grana del quartiere** (`GRAIN`). In `carveMesh` un campo di rumore (non rng: non sposta niente a valle)
  decide, zona per zona, quale asse si spegne di preferenza. Spegnendo le vie di un asse solo, le celle si
  fondono **in fila** e diventano strisce, invece che quadrati più grandi. Sull'asse favorito la probabilità
  di superblocco sale di 0,42 × grana, sull'altro scende in proporzione.
- **Più disassamenti** (`JOG_BOOST`). La `jog` dei distretti è mediata su cinque sonde e i distretti larghi
  la tiravano giù: ×1,9 (tetto 0,85) li porta da 1 a 9.
- **Isolati composti** (`COMPOSITE`, `splitComposite`). Un isolato urbano di almeno 230×230 su tre si divide
  in due o tre rettangoli **senza strada in mezzo**: uno è aperto (giardino, parcheggio a raso, piazza
  lastricata) e gli altri gli girano attorno a L, o lo affiancano a fascia. Fra due pezzi resta il
  marciapiede di entrambi, che si legge come un passaggio pedonale. Il giardino è un normale `park` e
  riceve la sua tipologia da `blocklife` (§5.39); il parcheggio è un cortile `reachable`, quindi il traffico
  ci mette le auto in sosta; la piazza è un isolato urbano senza edifici, con un filare d'alberi e panchine.

Risultato sullo stesso seme: isolati quasi quadrati dal 58 % al 27 %, quelli lunghi più del triplo dal 6 % al
17 %. Vicoli ciechi solo sul bordo, come prima.

**Traffico** (`traffic-census`, due giri per albero): urti al minuto 28/26 contro 31/30, auto immobili 32/16
contro 17/16 (il rumore fra giri è grande), flusso mediano ~3200 contro ~3800 px/min. Il calo di flusso è
probabilmente il prezzo di più incroci a T e di tratti più corti fra due disassamenti: è da riguardare con la
revisione del traffico.

**Due difetti che la mappa nuova ha fatto venire a galla**, tutti e due già possibili prima:

- `places.anelloMarciapiede` metteva l'anello sempre a `SIDEWALK × 0,78` dal bordo. Su un isolato stretto
  (qui il 분식 di M8 è finito su una striscia alta 68 px) il marciapiede si assottiglia e l'anello passava
  dentro le facciate: Dulchae restava incastrato e non arrivava mai al portone. Ora l'anello segue lo stesso
  `pad` di `fillUrbanBlock`.
- `placeTurfs` sceglieva il cortile in base al distretto **dell'isolato**: un isolato rurale enorme è di
  Gyeonggi anche quando il suo piazzale cade già nei moli, e la banda di 철마 finiva fuori dalla campagna
  (la chiamata 9 di 까치 non scattava). Ora conta anche il distretto del cortile, in campagna basta l'aia di
  una cascina (100×74, come in città), e parcheggi e piazze degli isolati composti non sono candidati. Con
  questo i sei cortili di Seoul stanno tutti nel loro distretto (prima i 백호 di Hongdae erano ai moli).

**Scene**: `atto-1` cercava un'auto ferma qualunque e qui attorno allo spawn non ci sono più stalli; ora ne
mette una accanto, come già faceva `atto-2`. `itinerario` entrava nel negozio più vicino, che con la mappa
nuova è un'armeria chiusa alle 8:30: ora sceglie il più vicino aperto.
`guardie` si avvicinava al cortile da 520 px più a nord, che per il piazzale dei moli scelto adesso è il Han
(a piedi si annega), e lo attraversava tutto da un lato all'altro: ora arriva dal lato asciutto, parte dal
punto libero più vicino al centro e cammina al massimo 220 px per parte.
