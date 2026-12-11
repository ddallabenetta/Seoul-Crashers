# Landmark a strati e ingressi metro

> §5.54 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.23](12-geografie-dedicate-e-metro-fisica.md) e [§5.24](13-strade-metro-confini.md) (la metro
> fisica e gli accessi solidi), [§5.25](14-mappa-unica-corea.md) (le fermate nella mappa unica).

### 5.54 — Monumenti riconoscibili, accessi metro sul marciapiede

L'utente: «le landmark sono molto abbozzate» (la N Seoul Tower era un parallelepipedo grigio con un disco, il
경복궁 una lastra di pietra alta 26) e «alcuni ingressi della metro sono posizionati in modo abbastanza casuale
e lo sprite sembra strano». Prima tappa: i sei landmark di Seoul e gli accessi di tutte le città. Busan e Jeju
dopo, con lo stesso impianto.

**Landmark** (`render/landmarks.js`)

- Un edificio con `model` (messo in `seoul_expansion.js`, senza consumare `rng`) non passa da `drawBuilding`
  ma da `drawLandmark`: il modello è una lista di **volumi** — prismi, cilindri, tronchi rastremati con pianta
  in basso e in alto — ognuno con le sue quote `z0`/`z1`, proiettati con la stessa parallasse lineare dei
  palazzi (`PROJ`). La collisione resta il rettangolo dell'edificio.
- Una voce del modello è un volume o una **pila** (array, dal basso): le voci si disegnano dalla più lontana
  alla più vicina alla camera, la pila in ordine. Le facce si scartano col verso del quadrilatero proiettato
  (piante in senso orario a schermo), e si ombreggiano con la luce da nord-ovest.
- **La quota del terreno** si somma a ogni quota sopra zero, come per i palazzi (`projHeight`): il piede di un
  volume che parte da 0 scende fino a terra. Per questo il palazzo reale ha un **basamento** (`base: true`,
  0→0,5) che sul pendio diventa muro di sostegno e in piano sparisce, e la torre sta su un tronco verde che fa
  da cima del Namsan. Il cortile è il tetto del basamento, non il terreno: altrimenti sul pendio era una fossa.
- Decorazioni di faccia (`glass`, `columns` con il 단청, `arches`, `panels`, `lattice`, `screen` animato…) e di
  copertura (`hanok` usa `drawHanokRoof`, spostata qui da `scene.js`; `gravel`, `water`, `vault`, `glassroof`,
  `ddp`, `plaza` con i lucchetti, `beacon` che lampeggia). Di notte le facce `lit` accendono le fasce in
  `lighter`; la torre ha un velo colorato sul fusto che cambia tinta.
- **Ombra**: l'unione delle ombre dei volumi, tutte nello stesso path (`landmarkShadow`), cachata come le altre.
- Dentro la pianta di un monumento si tolgono gli alberi del parco (`expandSeoul`): disegnati dopo, finivano
  sopra i padiglioni.
- I sei modelli: `nseoultower`, `lotteworldtower`, `gyeongbokgung` (mura, 광화문, 근정전 su due terrazze,
  corridoi, 경회루 sullo stagno), `ddp`, `coex` (volta dell'atrio, schermo LED d'angolo), `cityhall` (l'onda di
  vetro dietro il municipio del 1926).

**Ingressi metro** (`world/regions.js`, `render/sprites.js`, `world/metrolines.js`)

- Il ripiego radiale dava angoli qualsiasi: 5 accessi su 30 erano di sbieco in mezzo a un parco, a volte a
  centinaia di metri. Ora `entranceSpot` prova solo posti **sul marciapiede, col lato lungo parallelo al
  cordolo**: gli angoli dell'incrocio della fermata, poi a passi di 40 px lungo le stesse due strade, i più
  vicini prima; poi la stessa lista togliendo al massimo due volumi qualunque (entro 200 px); l'ultimo ripiego
  radiale resta in asse.
- Pianta più stretta, 74×36 (era 86×58): ci sta su più marciapiedi. Nel riferimento dello sprite la strada è in
  basso e la bocca della scala a sinistra; `rot` porta la strada sotto, `flip` specchia perché la bocca guardi
  l'incrocio. Prima i due assi avevano versi opposti, ed è metà del «messi a caso».
- Sprite nuovo: vano coi gradini che scuriscono scendendo, muretto di granito sui tre lati chiusi, pensilina di
  vetro con le centine e la fascia del colore della linea. Il **palo** col pallino della linea (`metro_sign`) si
  disegna a parte, **sempre diritto**, all'angolo della bocca verso la strada.
- `metroLine(region, line)` dà colore e sigla della prima linea della fermata: i colori veri di Seoul e Busan;
  Jeju, che non ha metro, ha il cartello verde 버스.
- Chi esce dalla metro compare **davanti alla bocca della scala** se lì c'è posto (`mouth`), altrimenti dove
  lo metteva `freeArrival`.

Verifica: screenshot di giorno e di notte dei sei landmark e di otto accessi; le scene delle missioni e i
censimenti di regioni e traffico (vedi la PR).
