---
name: seoul-grafica
description: Le direttive grafiche di Seoul Crashers per ogni lavoro nuovo che tocca l'aspetto del gioco — sprite o asset generati con Picsart (veicoli, pedoni, arredo, oggetti, terreno), personaggi e illustrazioni delle cutscene, HUD, menu, loghi, icone. Usala prima di generare un'immagine, scrivere un prompt, ritagliare un foglio o disegnare un pezzo di interfaccia, anche quando la richiesta non nomina lo stile.
---

# Le direttive grafiche

Sono quelle fissate con l'utente nel rework grafico (R0-R5, R3b, R2; dettaglio e storia in
`docs/rework-grafico.md`, da aprire solo per la tappa che serve). Valgono per tutto il lavoro
nuovo: **un asset nuovo deve sembrare fatto insieme agli altri**, non meglio e non diverso.

## Due stili, e non si mescolano

| Dove | Stile | Riferimento |
| --- | --- | --- |
| **Il mondo di gioco** (vista dall'alto: veicoli, pedoni, protagonista, arredo, oggetti, terreno, tetti, interni) | *GTA: Chinatown Wars*: fumetto cel-shaded pulito, contorni a inchiostro, colori pieni con una sola ombra, luce da sinistra | gli asset già in `assets/` |
| **Le illustrazioni** (personaggi delle cutscene, ritratti, eventuali tavole) | noir coreano a fumetto: inchiostro pesante, tratteggio nelle ombre, retino leggero, colori spenti, proporzioni adulte realistiche | `docs/images/riferimento-stile-pannelli.jpg` (l'illustrazione dell'utente) e `docs/images/riferimento-foglio-cast.jpg` (scala e impaginazione del cast) |

Un pilota a fumetto pulito per i pannelli è stato **scartato** dall'utente: per le illustrazioni
vuole il noir della reference. Nel mondo dall'alto invece il noir non si legge a 20 px.

**Interfaccia** (HUD, menu): ispirata a GTA VI ma nella palette del gioco. Niente pannelli
pieni: testo con ombra direttamente sulla scena, fondi che sfumano, una riga di colore a
sinistra per i blocchi. Colori: giallo `#ffd23f` (soldi, missione), rosa `#ff5fa2` (titoli,
selezione), ciano `#38d6ff` (Kkachi, radio), ambra `#ffb163` (voci al telefono), carta
`#eef2f8`, inchiostro `#07080b`. Italiano per i testi, hangul per insegne e toponimi.

## I vincoli che non cambiano

- **PNG versionati in `assets/` ed elencati in `assets/manifest.js`, con il procedurale sotto.**
  Lo sprite disegnato da codice resta sempre: è il ripiego se il PNG manca e il confronto con
  `?procedurale`. Niente URL remoti a runtime.
- **Tutto o niente per soggetto**: un personaggio non ha mai metà PNG e metà codice (testa
  a pixel su un corpo illustrato, arma disegnata sopra uno sprite). Se un pezzo manca, si
  genera o si torna tutto al procedurale.
- **Niente alone chiaro attorno alle figure del mondo**: l'utente l'ha visto di notte e l'ha
  bocciato. Il contorno sottile `RIM` esiste solo nei pannelli.
- **Consultare l'utente sulle scelte di stile e fare un pilota** (uno o due soggetti, pochi
  crediti) prima di generare una serie intera; mostrare il pilota in gioco, non il foglio.

## Generare (Picsart)

- **Modello**: `gemini-nano-banana-3`, `thinkingLevel: "high"`, `background: "opaque"`, 2 crediti
  a immagine. 2K e 21:9 per i fogli di personaggi. Flux (scegli l'id con `picsart_model_catalog`) va per oggetti e arredo
  visti dall'alto, ma ha rifiutato più volte protagonista e pose armate.
- **Riferimenti con `imageUrls`**, e il prompt dice a cosa serve ciascuno: «Use the FIRST
  reference image only for the drawing style… Use the SECOND for the sheet layout, figure scale,
  camera and finish: match it exactly. Do NOT copy their characters or backgrounds.» Senza il
  riferimento di scala ogni foglio esce a una misura diversa. I file di `docs/images/` si caricano
  con `picsart_upload_local_files`.
- **Fogli, non immagini singole**: le pose di un soggetto si generano insieme, o non restano lo
  stesso soggetto. Fondo **bianco puro**, figure in fila con spazi larghi, «nothing overlapping,
  no text, no labels, no ground, no floor shadows».
- **Vista dall'alto**: «security camera on the ceiling, looking straight down», muso o testa
  verso il bordo alto. Gambe **a larghezza d'anca, una per lato**, o nel ciclo di camminata il
  piede avanti e quello dietro si sovrappongono e sembrano una gamba sola.
- **Colore tinto in gioco**: carrozzerie e giacche si generano **verde lime** e si ritagliano
  con `--paint`; il gioco moltiplica la maschera per il colore. Così un PNG copre tutte le tinte.
- **Batch**: `items` fino a 10 per chiamata; non si rilancia mai una chiamata che sembra
  appesa (ha già speso): si interroga il job. Prima di una serie, `picsart_balance`.

## Ritagliare

- `.claude/tools/asset-cut.py` per il mondo (veicoli, arredo, oggetti, pedoni): `--size` in px
  logici, `--fit`, `--rotate`, `--paint`, `--walk`/`--shoulders` per i cicli, `--blobs` per
  soggetti sovrapposti.
- `.claude/tools/cast-cut.py` per i personaggi delle illustrazioni: figure alla stessa scala coi
  piedi sul fondo, teste quadrate per i ritratti, palette a 256 colori, `--head`, `--holes`.
- Il fondo si toglie **riempiendo dal bordo**: il bianco dentro le sagome (camicie, lettere)
  resta, e il bordo sfuma nel nero dell'inchiostro, mai nel bianco o nel magenta della chiave.
- Le voci del manifesto sono **prefissi**: vince il più lungo. Per riscrivere il manifesto si
  filtrano le righe, non si usano regex che attraversano la `];` finale (è successo).

## Verificare (sempre a schermo)

```bash
node .claude/tools/sprite.mjs --expr "getPedSprite('swat',0,2)" --scale 8 --out /tmp/s.png
node .claude/tools/probe.mjs --seconds 5 --shot /tmp/scena.png            # di giorno
node .claude/tools/probe.mjs --seconds 5 --eval "game.dayCycle.hour=22.5" --shot /tmp/notte.png
node .claude/tools/probe.mjs --menu --procedurale --seconds 3 --shot /tmp/ripiego.png
```

Per i pannelli: `cutscene-sheet.scene` (tutta una scena) e `cutscene-panel.scene` (un pannello
a grandezza vera, `window.__SCENA` e `window.__PANEL`), descritti in `docs/strumenti.md`.
Controlla di giorno **e di notte**, desktop e verticale (`--size 720x1280`) e compatto
(`--size 640x360`), e che `?procedurale` riporti il disegno da codice senza errori.

**Trappole già pagate:** i busti dei pannelli tagliano la stessa *parte di corpo* della pixel art
(`ART_HEAD` in `pixelkit.js`), non la stessa altezza; il neonato ha una scala sua
(`ART_SCALE`); la cicatrice di Dong-hyeok il modello la mette dalla parte sbagliata, e i suoi
PNG sono specchiati (ricontrollare su `m4-7`); Jo Ok-bun ha sempre gli occhi chiusi; Dulchae si
distingue da Jae-min solo per la mano destra in tasca.

Alla fine: la sezione della tappa in `docs/rework-grafico.md`, la riga in `HANDOFF.md`, e gli
strumenti nuovi in `docs/strumenti.md`.
