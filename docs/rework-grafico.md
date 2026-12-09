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
| **R1** | i 18 veicoli e i relitti, con **tinta della carrozzeria** (i colori di `VEHICLE_COLORS`) e proporzioni giuste | da fare |
| **R2** | cutscene e ritratti: scheda bloccata per ogni personaggio, poi i pannelli | da fare |
| **R3** | arredo urbano (~40 tipi), pickup, icone armi, HUD, menu e titolo | da fare |
| **R4** | ambiente: texture di terreno e facciate come strato sopra la geometria, interni, metro | da fare |
| **R5** | protagonista e pedoni: ibrido (busto e testa da PNG, arti animati da codice) o niente | da decidere dopo R1-R3 |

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
| pannelli e ritratti | da scegliere in R2 fra `gemini-3-pro-image` (più graphic novel, coglie il gesto) e `flux-3.1-image` (più saturo e "videogioco") | | 5 / 1 cr |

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
- Un PNG ha **un colore solo**: i 10 colori di carrozzeria di `VEHICLE_COLORS` vanno rifatti
  con una maschera di vernice in scala di grigi tinta a runtime (R1). Fino ad allora le
  berline sono tutte blu e gli scooter tutti rossi: è il limite noto dei quattro di prova.
