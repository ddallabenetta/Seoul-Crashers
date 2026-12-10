# Rework grafico con Picsart

> Indice generale e mappa dei rimandi: [HANDOFF.md](../HANDOFF.md).

Obiettivo: portare la grafica verso il look di *GTA: Chinatown Wars* (fumetto cel-shaded,
contorni a inchiostro, colori pieni) con immagini generate su Picsart, **senza perdere il
procedurale**: ogni sprite resta disegnato anche da codice, e un PNG che manca lo fa tornare.

Decisioni prese con l'utente (dicembre 2026): PNG versionati nel repo sì; stile Chinatown
Wars; il procedurale resta come ripiego permanente; budget iniziale ~450 crediti.

## Le tappe

Una tappa, un ramo, una PR; l'utente prova prima di passare alla successiva.

| Tappa | Contenuto | Stato |
| --- | --- | --- |
| **R0** | caricatore `assets.js`, `asset-cut.py`, `--procedurale` negli strumenti, prove di stile, 4 veicoli di prova | fatta |
| **R1** | i 17 veicoli e i relitti, con **tinta della carrozzeria** (i colori di `VEHICLE_COLORS`) | fatta |
| **R2** | personaggi dei pannelli e ritratti delle chiamate da PNG (gli sfondi restano procedurali) | fatta: i 16 personaggi (PR #34) |
| **R3** | arredo urbano: 38 tipi, varianti di alberi, cespugli, frutteti e balle; bancarelle e ombrelloni tinti | fatta |
| **R3b** | pickup, icone armi, HUD, menu e titolo | fatto (PR #34) |
| **R4** | terreno: asfalto, marciapiedi, erba, campagna, cemento del porto, acqua | fatta |
| **R4b** | tetti e colature sulle facciate, pavimenti degli interni, atrio e massicciata della metro | fatta |
| **R4c** | piani dei mobili di interni e metro (scaffali, banconi, cucine, tavoli, biliardi, letti, scrivanie, colonne, tornelli, biglietterie, panche, locali di servizio) | fatta |
| **R5** | protagonista e pedoni interamente da PNG: due pose del passo per foglio, il resto con lo specchio | fatta: tutti gli otto tipi e il protagonista (vedi in fondo) |

## Come funziona

- **`assets/manifest.js`** elenca le voci `{ key, src }`. `key` è il *prefisso* della chiave di
  cache dello sprite in `sprites.js` (`veh:sedan:` copre ogni `veh:sedan:<colore>`); vince il
  prefisso più lungo, quindi una variante si può sovrascrivere da sola.
- **`src/render/assets.js`** carica il manifesto durante il boot, *prima* di `preloadSprites`:
  la cache degli sprite si riempie una volta sola, un'immagine arrivata dopo non verrebbe usata.
  Un file che non arriva logga un `console.warn` (non un errore: il probe non fallisce) e lascia
  il procedurale. Timeout di 8 s sul totale.
- **`sprite(key, w, h, draw, box)`** in `sprites.js`: se c'è un asset lo disegna nel riquadro
  `box` (coordinate logiche) invece di chiamare `draw`. I veicoli passano la carrozzeria
  `[pad/2, pad*0.8, len, wid]`, così il margine attorno resta vuoto come prima.
- **`?procedurale`** nell'URL spegne tutti gli asset. Gli strumenti hanno lo stesso interruttore:

```bash
node .claude/tools/sprite.mjs --expr "['sedan','taxi'].map(k=>getVehicleSprite(k,0))" --scale 4 --out /tmp/nuovi.png
node .claude/tools/sprite.mjs --procedurale --expr "['sedan','taxi'].map(k=>getVehicleSprite(k,0))" --scale 4 --out /tmp/vecchi.png
node .claude/tools/probe.mjs --procedurale --seconds 4 --shot /tmp/prima.png
```

## Dal prompt al PNG

1. **Generare un foglio, non un'immagine per soggetto**: 4-6 soggetti in fila su bianco pieno
   costano quanto uno e escono nello stesso stile e alla stessa scala.
2. **Ritagliare** con `.claude/tools/asset-cut.py` (Pillow; è uno strumento, la pagina non lo
   carica): toglie il fondo riempiendo dal bordo, separa i soggetti sulle colonne vuote, ruota
   il muso verso +x, porta alla misura logica × `--scale` (4 di default).

```bash
python3 .claude/tools/asset-cut.py foglio.jpg --names sedan,taxi,police,scooter \
    --rotate 270 --size 78x32,78x32,82x34,44x17 --fit contain --out assets/veicoli
```

3. **Guardarlo ingrandito e in strada**, con e senza `--procedurale`, prima di dire che va.

## Guida di stile

Esito delle prove R0 (stesso prompt su tre modelli, ~16 crediti):

| Uso | Modello | Perché | Costo |
| --- | --- | --- | --- |
| sprite dall'alto (veicoli, arredo, pickup) | **`flux-3.1-image`** | l'unico con una vista zenitale vera e il cel-shading chiesto; Nano Banana 2 ha messo le auto di profilo, Nano Banana Pro è andato in pixel art | 1 cr |
| pannelli e ritratti | **`gemini-3.1-flash-image`** (Nano Banana 2), scelto dall'utente: fumetto con vignetta, retino leggero | | 2 cr |

Coda di stile da tenere uguale in ogni prompt degli sprite:

> Strictly top-down orthographic view, camera directly overhead at 90 degrees, no perspective.
> […soggetti…] in a single row, evenly spaced, same scale, on a flat pure white background.
> Comic-book cel-shaded style of a Nintendo DS era crime action game: bold black ink outlines,
> flat saturated colors with two-tone cel shading, crisp white highlights. No ground shadow,
> no text, no background elements.

Cose imparate:

- Flux disegna i veicoli **col muso in alto**: `--rotate 270`.
- Le proporzioni escono più tozze del gioco (berlina ~1,75:1 contro 2,44:1): con `--fit contain`
  l'auto è più corta della sua scatola di collisione. In R1 va chiesto esplicitamente
  ("long narrow sedan, about 2.4 times longer than wide") o accettato uno stretch parziale.
- **Il testo generato è finto**: insegne in pseudo-hangul illeggibile. Nei pannelli si chiede
  "signs without letters" e l'hangul vero lo scrive il codice sopra, come oggi.
- `count: 2` su Flux non dà due immagini per voce nel riassunto della chiamata, ma il job sì
  (`results` ne ha due): leggerle da `picsart_job_status`.

## R1 — veicoli

Sei fogli Flux (12 crediti con le varianti): auto, taxi/furgone/scooter/trattore,
camion/autobus, volante/SWAT, elicottero/aereo, barche. Prompt in coda di stile più:

- **carrozzeria verde lime** ("all bodies painted in the same solid bright lime green
  paint") su tutto quello che ha colori variabili; volante, SWAT e motovedetta nei loro
  colori veri;
- **elicottero senza pale e aereo senza eliche**: rotore ed elica li disegna `scene.js`
  sopra lo sprite, girano;
- proporzioni chieste nel prompt ("about 2.4 times longer than wide"): Flux ne tiene conto
  poco, le auto escono ~1,8-2:1.

Ritaglio, con i fogli in `--rotate 270 --fit contain --stretch-max 1.2 --paint`:
fino al 20% di allungamento, oltre resta margine nella scatola di collisione.

**La tinta.** `asset-cut.py --paint` separa la vernice (verde dominante e saturo) in
`nome.paint.png`, grigio normalizzato col tono pieno quasi bianco; nella base il verde
diventa grigio anche dove la maschera è parziale (un alone verde su un'auto rossa si vede
più di un bordo grigio). A runtime `drawAsset` moltiplica la vernice per il colore che
`getVehicleSprite` avrebbe usato, e la ritaglia sulla maschera: i riflessi bianchi restano
bianchi su ogni colore. Un veicolo senza verde ha la vernice vuota e la tinta non fa niente.

**Relitti.** Non c'è un PNG: `getWreckSprite` riusa quello del veicolo, tinto grigio scuro,
velato di nero e con bruciature di misura fissa (in proporzione, sull'autobus sembravano
una mimetica).

Peso: 2,2 MB per 34 PNG a scala 4. Frame rate invariato (52 fps headless con 100 veicoli,
uguale con `--procedurale`).

⚠️ `sprite.mjs` sul relitto della volante ha mostrato un grigio chiaro che nel gioco non c'è
(campionato in partita: scuro). I relitti si giudicano in gioco, con `probe.mjs`.

## R3 — arredo

Dieci fogli Flux più due rifatti (12 crediti). Restano al procedurale: `lamp` e `crane`
(`scene.js` li stira lungo la proiezione, `POLE_PROPS`), `kiosk` e `metro_entrance` (hanno
scritte, l'hangul lo scrive il codice), `goal`, `traffic_light`, e gli oggetti degli interni.

- **Varianti che cambiano forma** (tre alberi, tre cespugli, tre frutteti, due balle): un PNG
  per tinta, chiave `prop:tree:1:`. **Varianti di solo colore** (bancarella, ombrellone):
  verde lime + `--paint`, e `getPropSprite` passa la tinta a `sprite()`.
- ⚠️ `--paint` vale per tutto il foglio: la fioriera, nello stesso foglio della bancarella,
  aveva la pianta diventata grigia. Gli oggetti senza vernice si ritagliano a parte.
- **Ombra**: `shadow: true` nel manifesto fa disegnare a `drawAsset` la sagoma nera al 30%
  spostata di 2 px, come quella che il procedurale si disegnava da sé.
- **Il "dall'alto" per i giochi del parco** non viene con il prompt standard: altalena,
  scivolo e bilico escono di profilo. Funziona meglio "drone photo angle: camera pointing
  straight down… we only see the tops of objects, like a map" e descrivere la forma vista
  dall'alto ("a long horizontal bar with two small rectangles"). Il padiglione 정자 è venuto
  giusto solo così ("no walls, no columns, no front facade visible").

Frame rate headless nel porto di Jeju: 44-52 con gli asset, 50-54 con `--procedurale`, molto
rumoroso fra un giro e l'altro; gli sprite hanno la stessa misura di prima. Da rimisurare in
un browser vero.

## R4 — terreno

Sei texture Flux 1:1 (6 crediti): asfalto, marciapiede, erba, terra, cemento, acqua.
**Non sostituiscono i colori**: `asset-tile.py` le porta in scala di grigi con la media a
128, e `ground.js` le fonde in `overlay` (funzione `detail`) sopra quello che c'era. Il grigio
medio in overlay non cambia niente, quindi palette dei distretti, notte, pioggia e
segnaletica restano quelle di prima; la texture aggiunge solo la materia (crepe, fughe,
ciuffi, onde). Senza PNG `detail` restituisce `false` e il procedurale fa da sé.

- Dove: strade e cortili (asfalto), marciapiedi degli isolati (le fughe ogni 14 px le
  disegnava il codice: con la texture si saltano), parchi, prato dell'aeroporto e lungofiume
  (erba), campagna fuori dalle città (erba al 55%, ritagliata in `evenodd` fuori dai
  rettangoli delle città perché sul bordo del tile non resti una cucitura), isolati rurali
  (terra), porto (cemento), Han e mare regionale (acqua al 70%, ritagliata sulle celle
  bagnate raccolte in un `Path2D`).
- **Mai "seamless" davvero**: `asset-tile.py` cuce i bordi sovrapponendo la texture a sé
  stessa spostata di mezzo lato. Funziona per i materiali senza ordine (asfalto, erba,
  terra, acqua, mattonelle piccole); **sulle griglie larghe sdoppia i giunti** — il cemento
  a lastre è stato preso dall'interno di una lastra (`--box`) e i giunti restano al codice.
- Misura di un tile: la texture si ripete ogni 256-384 px di mondo; le crepe dell'asfalto
  a 384 px si riconoscono se si cerca la ripetizione, non giocando.
- **Asfalto più calmo** (richiesta dell'utente dopo la prima prova: troppo contrasto, le
  crepe rubavano la scena alle auto): rifatto con `--contrast 12 --soft 1.5` invece di
  `--contrast 24`. `--soft` schiaccia i picchi con una `tanh`, così le crepe restano
  leggibili ma non nere. Il sorgente Flux è lo stesso, non è servito rigenerare.
- Costo: `renderTile` 2,2 ms per tile con le texture contro 3,1 ms senza (le fughe a righe
  del marciapiede costavano più di un riempimento a pattern).

## R4b — edifici, interni, metro

Sette texture Flux (7 crediti, il tetto rifatto una volta), tutte mappe grigie come in R4:

| Texture | Dove | Note |
| --- | --- | --- |
| `edifici/tetto` | tetti di tutti gli stili tranne torre, colline, serre e cinture | la prima prova era in prospettiva; la seconda zenitale ma con gessetti e giunti: preso l'interno di una lastra (`--box`) |
| `edifici/sporco` | colature di pioggia su cemento, pannelli, mattoni, pietra, capannoni | vetro, serre e container restano puliti |
| `interni/parquet` | locali in legno (armeria, pegni, vestiti, ristoranti, bar, caffè, appartamenti) | niente griglia delle piastrelle sopra |
| `interni/moquette` | sale giochi, uffici, karaoke, biliardo | idem |
| `interni/terrazzo` | tutto il resto (minimarket, farmacia, ospedale, carcere…) e l'atrio della metro (al 50%) | la griglia da 32 px resta: sono quadrotte |
| `interni/ghiaia` | massicciata dei binari della metro | il fondo si schiarisce prima: su un quasi-nero l'overlay non ha niente da modulare |

Condizionatori e serbatoi sui tetti usano gli sprite `prop:ac_unit` e `prop:tank` di R3 se ci
sono i PNG; altrimenti restano i rettangoli di prima.

- **L'overlay a ogni frame costa.** Facciate e tetti si ridisegnano a ogni frame (la
  proiezione cambia con la camera), e un `overlay` su ogni muro di ogni palazzo toglieva
  5-15 fps nel probe. `flatDetail()` in `assets.js` converte una volta la mappa grigia in
  uno strato nero/bianco con alfa, che si stende in `source-over`: le colature finiscono
  nella cache di `facadeTexture` (una per stile/colonne/piani/variante), la trama del tetto
  in un pattern. Dopo la conversione il probe misura lo stesso fps del procedurale. Il
  terreno e i pavimenti degli interni restano in `overlay`: il terreno è in cache per tile,
  il pavimento è un solo rettangolo a frame.
- **…e neanche quello.** L'utente ha visto calare il frame rate in metro: l'`overlay` del
  terrazzo e della ghiaia su tutta la stazione, a ogni frame, costava ~4 ms. Pavimento,
  fasce e binari di metro e interni ora si disegnano **una volta** in un canvas al doppio
  della risoluzione (`baseLayer` / `floorLayer`) e a ogni frame se ne fa una copia; restano
  dinamiche solo le frecce che pulsano e la luce dei binari. Misura: 4,0 ms a frame in
  metro con gli asset, come col procedurale.
- **La trama del tetto è ancorata al tetto**, non al mondo (`translate(ox, oy)`): il tetto
  scorre con la parallasse, e una trama ferma gli scivolerebbe sotto.
- `detail()` è passata da `ground.js` ad `assets.js`, perché la usano anche interni e metro.

## R4c — mobili

Sedici immagini Flux (16 crediti), una per mobile più un foglio di cinque oggetti piccoli
(cassa, pianta, sedia, sgabello, TV), tutte riuscite al primo colpo con la coda di stile
solita; per i pezzi della metro è servito il "drone photo angle" di R3.

- **Niente scatola sotto il PNG.** La prima versione teneva i fianchi estrusi da `drawBox`
  nei colori del locale e stendeva il PNG sul piano spostato di tutta la proiezione.
  L'utente l'ha bocciata: un'immagine che ha già il suo volume (lo schienale del divano, il
  bordo rialzato del locale tecnico) sopra fianchi a tinta piatta sembra un adesivo su un
  pacco, e la parallasse del solo piano sfalsa la prospettiva. Ora, con il PNG, il mobile è
  trattato come l'arredo di strada: niente fianchi, `drawTop` (in `assets.js`) lo appoggia a
  **metà** proiezione, e l'ombra a terra è la sua sagoma (`shadow: true`) spostata col sole,
  disegnata nel passaggio delle ombre prima dei volumi. Senza PNG resta la scatola estrusa.
  Chiave `furni:<tipo>`.
- **Orientamento**: le immagini hanno il lato lungo in orizzontale (tornelli e biglietterie
  in verticale); un mobile girato dall'altra parte ruota l'immagine di 90°.
- **Mobili lunghi ripetuti, non stirati** (`shelf`, `rail`, `kitchen`, `counter`, panche
  della metro): gli scaffali vanno da 147 a 203 px, i banconi da 45 a 173. Si ripete un
  tratto alla sua proporzione; se il mobile è più corto di un tratto se ne prende il centro.
  Ritagliati con `--fit stretch` alla proporzione della sorgente.
- **Mobili fissi** in `--fit contain --stretch-max 1.25`: dove l'immagine non arriva si vede
  il colore del piano di prima.
- Schermi del 피시방 e TV tengono la luce che pulsa (`glow` nella tabella `FURNITURE`),
  sopra l'immagine in `lighter`.
- Restano disegnati: la rastrelliera (`rack`, che è sia armeria sia portastecche del
  biliardo), distributori, chiosco e biglietteria con le scritte (la biglietteria ha il PNG
  ma la scritta T-MONEY la rimette il codice), le stanze della storia (carcere, cortile,
  sala d'attesa).
- I locali di servizio della metro (190×122) sono arrivati dopo, su richiesta: un tetto
  tecnico con ventole, canalina e botola (2 crediti, due varianti). A scala 2, non 4: a
  scala 4 il PNG pesava 384 KB per un blocco che a schermo non guadagna niente. I due
  locali sono lo stesso disegno: quello a destra dell'atrio è specchiato (`flip`).
- ⚠️ Prima prova sbagliata: l'appendiabiti era finito su `rack`, e la sala biliardo aveva i
  vestiti appesi al muro. `rack` è la rastrelliera, l'appendiabiti è `rail`.

## Prompt di R4b e R4c

Le immagini sorgente non sono nel repo (stanno nello scratchpad della sessione, che sparisce, e
i link Picsart sono temporanei): per rifarne una si rilancia il prompt. Tutti su
`flux-3.1-image`, 1 credito.

- **Texture** (1:1), poi `asset-tile.py`. Schema: *"Seamless texture, straight top-down view
  of <materiale>… Uniform even lighting, no shadows, no objects, fills the whole frame, flat
  material texture for a video game."* Materiali: *wooden plank floor, long narrow
  horizontal oak planks with staggered joints* (parquet, `--contrast 18`); *polished terrazzo,
  grey cement base with small speckles and chips, no grout lines* (`--box 0.2,0.2,0.55,0.55
  --contrast 16 --soft 1.8`); *low-pile commercial office carpet* (`--box 0.2,0.2,0.5,0.5
  --contrast 16`); *railway track ballast, angular crushed grey stones* (`--contrast 30`);
  *weathered grey concrete wall… long vertical dark rain streaks* (sporco, "seen straight
  on", `--contrast 20 --soft 1.5`).
- **Tetto**: il "top-down view" ha dato una prospettiva inclinata. Andato bene: *"Flat lay
  texture photo, camera pointing exactly straight down with no perspective: a continuous grey
  rolled bitumen roofing membrane…"*, poi `--box 0.02,0.25,0.42,0.65` (dentro una lastra, i
  gessetti fuori) `--size 320 --contrast 16 --soft 1.5`.
- **Mobili** (16:9): coda di stile normale e *"A single <mobile> lying horizontally, about N
  times longer than wide, seen only from above: <cosa c'è sopra>. Centered on a flat pure
  white background."* Per i pezzi della metro (colonna, tornello, biglietteria, locale di
  servizio) l'apertura *"Drone photo angle: camera pointing straight down, we only see the
  top of the object, like a map"*. Gli oggetti piccoli in un foglio solo, "in a single row".

## Stato a fine sessione (dicembre 2026)

Fatte R0, R1, R3, R4, R4b, R4c, tutte nella PR #32 (ramo `claude/tender-curie-ds0oq8`).
Crediti Picsart rimasti: **374** (ricarica del piano il 14/12). Asset: 5,5 MB.

Riscontri dell'utente già incorporati: asfalto meno contrastato (`--soft`); frame rate della
metro (pavimenti in cache); mobili senza scatola estrusa sotto il PNG.

Il rework grafico è completo: R0-R5.

## R5 — pedoni e protagonista

Scelta dell'utente: **niente ibrido**. Un personaggio è tutto PNG o tutto procedurale, mai
busto generato su gambe disegnate da codice.

**Il ciclo.** Otto frame generati uno per uno non restano coerenti; tre generati insieme sì.
Ogni foglio ha lo stesso personaggio in fila: fermo, mezzo passo, falcata. `WALK_CYCLE` in
`sprites.js` ne fa gli 8 frame di `PED_FRAMES` con le prime due pose (fermo, passo, passo,
passo, e poi gli stessi specchiati sull'asse di marcia, che scambia il piede avanti). La
falcata piena resta nel prompt perché aiuta Flux a fare un mezzo passo pulito, ma non si usa:
a schermo era il doppio del passo procedurale (riscontro dell'utente). `walkSprite()` disegna il frame dal PNG
con la giacca tinta dalla vernice, come le carrozzerie: un foglio copre tutti i colori di
`coats` e tutti i bomber di `HERO_OUTFITS`. Manca il PNG → `getPedSprite`/`getHeroSprite`
tornano al disegno da codice, intero.

**Chiavi.** `pedframe:<tipo>:<0|1|2>` per i pedoni (`assets/pedoni/<tipo><n>.png`),
`pedframe:hero-<posa>:<n>` per il protagonista. Il protagonista ha un foglio per posa (`walk`,
`aim`, `cuffed`, `pocket`); `pocket` **non si specchia**, perché la mano in tasca passerebbe dall'altra parte a
ogni mezzo passo, e quindi avanza sempre lo stesso piede.

**Misure.** Pedone 40×30 logici (era 34×30: la falcata ha bisogno di posto), protagonista
44×34 (era 40×34). Le spalle restano quelle del procedurale, ~20 px il pedone, ~21 il
protagonista: `asset-cut.py --walk` mette le spalle al centro del riquadro con una scala unica
per tutto il foglio, e `--shoulders N` fissa quella scala sulla larghezza delle spalle, così
fogli diversi dello stesso personaggio combaciano.

**Prompt che funziona** (Flux 3.1, inquadratura zenitale):
`Bird's eye view from directly above the head, like a security camera on the ceiling pointing
straight down, 90 degrees, no perspective, nothing seen from the side or from behind. Video
game sprite sheet: the same walking man drawn three times in a single row, evenly spaced,
same scale, all three walking straight toward the top edge of the image, nose pointing up,
perfectly vertical, not rotated.` + la persona descritta come geometria vista dall'alto
(testa tonda al centro, spalle che fanno un ovale largo con la giacca *solid bright lime
green*, solo le scarpe che sbucano sopra e sotto) + le tre pose + lo stile solito. Poi
`asset-cut.py --rotate 270 --walk --paint`. Senza "security camera" e "toward the top edge"
Flux disegna persone viste da dietro o di tre quarti, ognuna girata a modo suo.

**Gambe a larghezza d'anca.** Nei fogli di Flux il piede avanti e quello dietro stavano
sulla stessa linea, al centro del corpo (misurato: entro 1 px): dall'alto si legge come una
gamba sola che passa sotto il busto, e lo specchio non cambia niente. Riscontro dell'utente.
Ogni foglio è stato ridisegnato da **Nano Banana 3** (`gemini-nano-banana-3`,
`thinkingLevel: high`, 2 crediti) con l'originale come `imageUrls` e il prompt "Redraw this
sprite sheet keeping everything identical… Fix only the legs and shoes so the walk reads from
above: the two legs are side by side at hip width, one under the left half of the body and
one under the right half, never both on the centre line. Pose 2: the left shoe a short step
ahead on the left side, the right shoe a short step behind on the right side…". Dopo, il piede
arretrato sta 2-3 px di lato, e lo specchio lo porta dall'altra parte a ogni mezzo passo.

**Protagonista.** La prima versione (Flux + Nano Banana 2) era da rifare: inquadratura di tre
quarti, passo che zoppicava, e un filo di luce attorno alla sagoma che di notte faceva da
alone (tolto). Flux rifiutava quattro fogli su sei (`content_policy_violation`, senza motivo).
Rifatto con Nano Banana 3 dandogli come riferimento un foglio dei pedoni (`office`) "only for
the camera, the layout and the drawing style": esce con la stessa inquadratura e la stessa
scala dei pedoni, in tutte e quattro le pose, poi passato dalla stessa correzione delle gambe.
La fascia rossa, dall'alto, si legge come le due code annodate sulla nuca.

**Fatto:** tutti gli otto tipi di `PED_KINDS` e il protagonista (`walk`, `aim`, `cuffed`,
`pocket`). I segni di ciascun tipo sono nel foglio: valigetta (`office`), zaino (`student`),
cappellino rosso e tracolla (`tourist`), casco giallo (`worker`), cappotto lungo
(`gangster`), berretto blu e bretelle chiare (`cop`), casco nero e corazza grigia (`swat`).
Tutti ritagliati con `--size 40x30 --shoulders 20`, il protagonista con `--size 44x34
--shoulders 21` (mira 19,2: lì la colonna più alta prende le braccia tese).

## R3b — armi e raccoglibili

Un PNG per oggetto (`item:<id>` nel manifesto, `assets/oggetti/`), e lo stesso disegno serve
ovunque l'oggetto compare: raccoglibile a terra (`getPickupSprite`, con l'ombra), icona della
barra armi (`getWeaponIcon`, con un bordo chiaro, perché le armi sono quasi nere e sul pannello
scuro sparirebbero), arma in volo (`getThrownSprite`) e arma in mano (`drawHeldWeapon` in
`scene.js` via `getItemSprite`). Niente più arma disegnata da codice sopra una sprite.

**Di profilo, non dall'alto.** Flux disegna le armi di fianco anche col prompt zenitale, ed è
giusto così: un'arma appoggiata a terra mostra il fianco, e un'icona si legge di profilo. In mano
il PNG si schiaccia di traverso (`squash` 0,55): dall'alto un fucile è una striscia.

**Misure.** A terra le proporzioni sono quelle vere ma la scala no (`ITEM_GROUND`: pistola 15 px,
fucile di precisione 34): a 9 px una pistola sull'asfalto non si vedrebbe. In mano `HELD_LEN`.
In mira l'arma parte dai pugni del protagonista, davanti al petto (x 10, al centro); altrimenti
pende di lato dalla mano destra (agenti armati, mazza, katana).

**Ritaglio.** Due fogli, oggetti in colonna: le armi di lunghezze diverse si sovrappongono sia in
riga sia in colonna, quindi `asset-cut.py --blobs` (macchie separate, dall'alto in basso; `--gap`
regola quanto vicine si fondono: 4 per le armi, 12 per il foglio con la fiamma della molotov).

**Resta procedurale** solo la rotazione delle canne della minigun in mano (il PNG è fermo).
L'icona dei pugni è `oggetti/fists.png` (Nano Banana 3, un pugno fasciato di profilo).

## R3b — HUD, menu e titolo

Scelte dell'utente: HUD ispirato a quello di GTA VI ma nella palette attuale, logo disegnato,
città viva dietro al menu.

**HUD senza pannelli.** Testo con ombra direttamente sulla scena, come in GTA VI: in alto a
destra arma (icona ingrandita, munizioni grandi, nome sotto), soldi in giallo e stelle; in alto a
sinistra ora e meteo, sotto la missione su un fondo che sfuma con la riga gialla; in basso a
sinistra la minimappa con sotto ritratto tondo e barra della salute sottile (pulsa di rosso
quando si è feriti). La barra delle armi compare solo per 1,8 s dopo un cambio (`weaponT`):
l'arma in uso sta già in alto a destra. Su touch la barra resta ai controlli mobili.

**Logo.** `ui/logo.png` (chiave `ui:logo`), Nano Banana 3, ritagliato riempiendo il bianco dal
bordo (il contorno nero chiude le lettere bianche di SEOUL). Il menu lo disegna al posto delle
scritte, che restano come ripiego con `?procedurale`; dietro c'è sempre la città che gira.

## R2 — personaggi dei pannelli

Scelte dell'utente: solo i personaggi (sfondi, pioggia, insegne e testi restano da codice e
animati), ritratti anche nelle chiamate, e lo **stile della sua illustrazione di riferimento**:
noir coreano a fumetto, inchiostro pesante, tratteggio nelle ombre, retino leggero, colori
spenti. Un primo pilota a fumetto pulito (contorni e tinte piatte, come i pedoni) è stato
scartato: per i pannelli voleva qualcosa di più adulto.

**Prompt.** Due riferimenti: la sua illustrazione «solo per lo stile», e il foglio di Jae-min
«per impaginazione, scala, inquadratura e finitura». Senza il secondo ogni foglio esce con una
scala diversa. Dulchae ha il foglio di Jae-min come soggetto («lo stesso uomo, gli stessi
vestiti») e la mano destra in tasca in tutte e tre le pose. Dong-hyeok ha la cicatrice sulla
guancia sinistra, quindi a destra di chi guarda: è la foto specchiata del funerale, come nella
pixel art (l'indizio di M4 è il `flip`). Il modello l'ha messa comunque dall'altra parte,
quindi i PNG di `donghyeok` sono specchiati dopo il ritaglio: va ricontrollato su `m4-7` a ogni
rigenerazione, la didascalia dice da che parte deve stare. Jo Ok-bun ha gli occhi chiusi in ogni figura.

**Un foglio per personaggio**, Nano Banana 3 a 2K in 21:9: una fila di figure intere di fronte,
stessa scala, piedi sulla stessa linea — in piedi con quattro facce (ferma, parla, ride, occhi
bassi), seduto, di spalle, più le pose sue (Chun-sik: `lean`, `hug`). Le facce sono figure intere
a parte e non teste incollate: una testa generata a parte non torna mai alla stessa scala.

**Ritaglio**: `.claude/tools/cast-cut.py` (fondo tolto dal bordo, il bianco chiuso grande nella
metà bassa del foglio tolto da solo — è il fondo fra le gambe di uno sgabello —, `--holes` per
i casi che sfuggono, `--head` per la testa del neonato, figure divise sulle colonne vuote o nella colonna più vuota se si
toccano). Ogni figura esce alta quanto il personaggio in piedi con i piedi sul fondo; le teste
sono quadrati tagliati dalle quattro figure in piedi. Palette a 256 colori: un sesto del peso.

**In gioco** (`pixelkit.js`): `figure()` e `head()` usano `cast:<id>:<posa>` se c'è, tutto
o niente per personaggio. Un mezzo busto taglia la stessa *parte di corpo* dei pixel (testa e
petto), non la stessa altezza: a pixel la testa è mezza figura, nel PNG un quinto (`ART_HEAD`).
`portrait()` disegna il volto tondo accanto ai riquadri delle chiamate (`passengercall.js`,
`radiocall.js`) per i nomi del cast; Kkachi e le voci senza nome restano senza volto.
