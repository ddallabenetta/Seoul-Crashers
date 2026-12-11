# La campagna fra le città

> §5.52 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.25](14-mappa-unica-corea.md) (la mappa unica), [§5.49](38-gyeongbu-curva.md) (le strade curve).

### 5.52 — Riempire il vuoto fra Seoul e Busan

Daniel: «lo spazio che collega Seoul a Busan è completamente vuoto e privo di vita: qualche cittadina
secondaria o villaggio, un bioma diverso, qualche strada secondaria». Tutto sta in `world/campagna.js`,
chiamato da `korea.createKorea` subito dopo la Gyeongbu e le aree di servizio.

**Biomi** (`makeBiomes`, nessun `rng`). Sette punteggi continui per punto — quota (`ruralElevation`),
distanza dalla costa occidentale, due rumori a scale diverse, la distanza da Boseong — e vince il più alto:
`campi` (con le serre di plastica, 비닐하우스), `risaie`, `frutteti` (a est, i meleti di Andong), `foresta`
(pinete sopra i ~95 px di quota), `altura` (le creste dei Taebaek, roccia e pini radi), `gaetbeol` (la piana
di marea lungo la costa ovest, coi canali), `te` (le terrazze attorno a Boseong).
- `korea.biomeAt(x, y)` dà il bioma (null dentro una città), `korea.groundAt(x, y)` la tinta del terreno,
  mescolata con pesi alla sesta: i biomi sfumano in un paio di centinaia di pixel.
- `ground.drawBiomeField` stende la tinta su un tile di campagna con lo stesso campionamento a 17 punti di
  `drawGroundField`; `drawCountryside` dipinge ogni cella da 128 px col disegno del suo bioma (`paintBiome`,
  `paintGreenhouses`). Il bioma della cella si legge in un punto spostato a caso di ±100 px: senza, i confini
  seguivano la griglia e si vedevano i quadrati.
- La carta (`maptexture.js`) colora la campagna con `BIOMI[b].map`.

**Paesi** (`PAESI`): quattro cittadine (Wonju, Gangneung, Daejeon, Jeonju) e sei villaggi (Pyeongchang, Icheon,
Cheonan, Andong, Buan, Boseong). Ognuno è una piccola città in coordinate locali, costruita come Busan e Jeju
e traslata con `shiftCity`:
- rete da `netgen.buildNetwork`: una griglia irregolare (`townLegs`) con qualche tratto tolto, i vicoli ciechi
  potati e solo la parte raggiungibile dalla prima porta; per ogni **porta** un moncone fino al bordo del
  rettangolo, dove si attacca la strada di campagna. Una porta da 144 fa di tutta la sua linea un viale;
- isolati solo dentro la griglia (le quattro fasce attorno sono `reserved`), così attorno resta la campagna
  dipinta col suo bioma. Cittadine con `makeBlocks` (corona di lotti, negozi, cortili); villaggi con
  `fillVillage`: case basse sul fronte strada, qualcuna dentro, il resto orto (`yard.garden`, disegnato a filari
  da `drawGarden`). Tetti di lamiera blu, verde e rosso mattone;
- **hanok**: uno stile di edificio nuovo (`facades.drawHanok`, `scene.drawHanokRoof`), intonaco fra pilastri di
  legno e tetto di coppi col colmo chiaro. Andong ne ha quasi solo, Jeonju, Pyeongchang e Icheon una parte;
- ogni paese ha un distretto suo (id `gyeonggi`, nome e hangul del paese): cartello all'ingresso, etichetta sulla
  carta, traffico e pedoni più fitti, `placeShops` per le vetrine. `korea.districtAt` e `urbanAt` guardano prima
  `korea.paesi`;
- **in piano**: `elevationAt` porta il terreno alla quota del paese (media di centro e quattro angoli) con un
  raccordo di `PIANO_PAESE` (800 px).

**Strade secondarie** (`STRADE`): sedici spezzate morbide come la Gyeongbu (stessi `chaikin` e `resample`, ora
esportati da `netgen.js`), nodi `shape` e archi `curve`, larghe 76 (una corsia per senso, mezzeria gialla
tratteggiata in `curveMarks`) o 144 dove partono da un viale di Seoul. Gli estremi sono di tre tipi:
- la porta di un paese;
- un **vicolo cieco sul bordo di Seoul** (sud 2104 e 5520, est 3930 e 4844): il nodo prende un secondo arco
  che esce dritto lungo l'asse, quindi `accorciaStrade` lo vede proseguire e non ci mette la testata. I vicoli
  ciechi di Seoul scendono da 12 a 8;
- un **innesto sulla Gyeongbu** (Cheonan, Daejeon, Icheon, Andong): il nodo di forma più vicino diventa un
  incrocio a T (`junction`, niente semaforo, larghezza d'incrocio 144), e la provinciale parte perpendicolare.

**Livellette** (`korea.livellette`): il profilo di quota lungo ogni provinciale si media su ±7 corde e il
terreno si raccorda al profilo su 200 px dalla carreggiata. Senza, la vecchia strada di Yeongdong saliva a
Pyeongchang con tratti al 41%; ora il massimo è il passo di Daegwallyeong, ~22% (la fisica lo tronca comunque
a `MAX_SLOPE`).

Misurato con `campagna-census` (asserzioni tutte vere, traffico su due innesti, due paesi e il passo),
`korea-census` (465 nodi di campagna, tutti raggiungibili da Seoul, Jeju sempre a zero), `regioni-census`
(`problemi` tutto vuoto), `itinerario`, `atto-3` e `kkachi`.

**Lasciato fuori.** Gli incroci fra due provinciali: le strade si toccano solo nei paesi o sulla Gyeongbu,
perché un incrocio a metà spezzata vuole un nodo comune che `addCampagna` non sa ancora piazzare. La
mezzeria della Gyeongbu non si interrompe davanti agli innesti. Gli edifici sui monti si proiettano alti come
quelli delle colline di Jeju (`projHeight` usa la quota assoluta): è la scelta del §5.48, non un difetto nuovo,
ma a Pyeongchang (quota ~200) si nota.

Per aggiungere un paese: una voce in `PAESI` (centro, taglia, porte) e una o più voci in `STRADE` che usano le
sue porte. Ogni porta deve avere una strada, o resta un moncone cieco sul bordo del paese.
