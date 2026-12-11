# Strumenti per chi sviluppa

> §9 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../HANDOFF.md).

## 9. Strumenti per chi sviluppa (`.claude/`)

Il gioco resta senza dipendenze e senza build step: **niente di quello che c'è qui dentro
viene caricato dalla pagina**. Sono strumenti per chi lavora al progetto — pensati per un
agente che non ha uno schermo, ma comodi anche a mano. Usano `python3` (il server statico) e
il `playwright` già installato globalmente nell'ambiente.

### `tools/probe.mjs` — far girare il gioco e guardarci dentro

Alza un server su una porta libera, apre Chromium headless, aspetta il boot ed esegue quello
che gli chiedi nella pagina. **Esce con codice 1 se la pagina ha sollevato un errore JS o
loggato un `console.error`**, quindi vale come check secco dopo una modifica.

```bash
node .claude/tools/probe.mjs --seconds 5 --eval "game.city.stats"
node .claude/tools/probe.mjs --seconds 6 --shot /tmp/s.png --zoom 2 --clip 420,590,440,110
node .claude/tools/probe.mjs --seconds 3 --script /tmp/scena.js --shot /tmp/scena.png
node .claude/tools/probe.mjs --shot-dir /tmp/fasi --script /tmp/sequenza.js   # la scena chiama await window.__shot('nome')
```

`--script` inietta un file come corpo di funzione **async**: è così che si prepara una scena
(armi addosso, cinque stelle, un lancio) e si aspetta il risultato — il loop continua a
girare mentre lo script attende. Dentro c'è `game`, e si può `await import('/src/...')`.

La pagina viene aperta con **`?autostart=1`**, che salta il menu iniziale (§5.18): una scena
deve trovare il gioco in strada, con il giocatore che risponde ai comandi. Con **`--menu`** si
resta sul titolo — è l'unico modo di fotografarlo e di misurare il tema (`music-census`).

Chromium parte con `--autoplay-policy=no-user-gesture-required` e `--mute-audio`: l'audio è
**misurabile anche headless** (basta `game.audio.unlock()` in testa alla scena) ma non viene
mandato a una scheda audio, che in un container non c'è.

⚠️ **Una scena che accende la radio fa uscire `probe.mjs` con codice 1** se la rete è chiusa:
il browser logga da sé un `net::ERR_...` per ogni richiesta bloccata e il probe conta i
`console.error`. Non è un errore JS e non è un difetto del gioco (§5.14). Per provare la
radio senza rete si inietta una stazione finta — un WAV generato al volo dentro un `blob:` —
in `game.radio.stations`, che è esattamente come è stata verificata.

Le trappole delle prove scriptate (mira dal cursore, camera smorzata, griglie ricostruite ogni
frame, il giocatore fermo che muore) sono in §4, in fondo: leggerle prima di dare la colpa al
codice.

### `tools/scenes/` — scene pronte

Una scena è il **corpo di una funzione async**, non un modulo: dentro c'è `game`, si può fare
`await import('/src/…')` e si termina con `return` di quello che si vuole leggere. Per questo
l'estensione è `.scene` e non `.js` — l'hook su Write/Edit passa `node --check` su ogni `.js`,
e un `return` a livello di file lo farebbe fallire.

| Scena | Cosa misura |
| --- | --- |
| `traffic-census.scene` | urti al minuto e loro tipo, flusso in px/min per veicolo, su cinque zone. È la misura con cui è stato tarato §5.10 — e l'unica onesta per giudicare una modifica alla guida AI **o al ciclo del semaforo** (`roadgraph.SIGNAL_CYCLE`, che dalla §5.12 è una manopola sola: il giallo è fisso e il verde si prende quello che avanza) |
| `sorpasso.scene` | **il sorpasso** (§5.34): lo stesso censimento di `traffic-census` più cambi di corsia al minuto, quota in corsia esterna e auto in corsia sbagliata per la svolta, misurati dalla posizione fisica (vale anche su un albero senza sorpasso). Il rumore fra run dello stesso codice è enorme: cinque run per ramo |
| `sirene.scene` | **la strada che reagisce** (§5.36), presa dall'esterno così gira uguale sull'albero di partenza: (a) una volante a sirena su un tratto di arteria con berline lente — tempo e velocità media, minima, danni, quante si sono scostate; sull'albero nuovo due volte, con `YIELD.on` spento e acceso; (b) pedoni: attraversamenti partiti, arrivati, tornati (e quanti **a metà carreggiata**), e passanti fermi in strada; (c) un clacson accanto al passante più circondato contro un controllo senza. Misura in tempo di gioco, non di muro. Tre coppie, base e nuovo **in contemporanea** Prefissi: `window.__SOLO` (`volante`/`pedoni`/`clacson`), `__SOLOON` (salta la prova con `YIELD` spento), `__EDGE` (indice dell'arco). Dura ~6 min per albero. |
| `daylight-sweep.scene` | la luce ora per ora su tutto il giro, più quattro campioni col temporale. Serve a vedere in una tabella quello che altrimenti vuole ventiquattro screenshot: tinta, velo caldo, lampioni, ombre, popolamento |
| `audio-census.scene` | **livelli veri dell'audio**: un analizzatore sul master dà rms e picco di ogni scenario (ambiente, temporale, motore, caccia) e il picco di ogni arma, più voci vive e costo in ms. È l'unico modo di bilanciare senza una cassa, ed è quello che ha trovato l'ambiente tarato tre volte troppo alto (§5.13) |
| `music-census.scene` | **livello e regia della musica** (§5.19): rms e picco del tema e della caccia ai due gradini di stelle, e la verifica che il pezzo *taccia* dove deve — in strada da puliti e con la radio accesa. Va lanciata con `--menu`, o il tema non suona |
| `walkers-census.scene` | **i pedoni contro le lamiere ferme** (§5.21): quanti passanti finiscono *dentro* una carrozzeria, quanti restano piantati, e quanta strada fanno, su quattro zone. Una delle sue cifre non si interpreta — `dentroLamiera` è un invariante e **deve essere 0** Dal §5.36 dà anche `colpevoli` (chi è dentro, e in che stato) e `correSulPosto` (pedoni che vanno a >30 px/s e in 1 s si spostano <10 px, misurato da fuori: `piantati` dipende da `stuckT`, che cambia definizione fra alberi). |
| `life-census.scene` | **la vita degli NPC** (§5.26): le cinque cose di `life.js` una dopo l'altra, ognuna nel posto in cui può succedere davvero — decolli e atterraggi, navigazione, braccianti che rincasano, capannelli, una rapina e una guerra fra bande. Tre cifre sono invarianti: un velivolo pilotato deve staccare da terra, una rapina deve arrivare almeno a `escape`, una guerra senza caduti non è una guerra |
| `impianto-campagna.scene` | **l'impianto del §5.27**, e non misura: *asserisce*. Round-trip del salvataggio, migrazione di uno slot v1, rifiuto di uno slot dal futuro, un attore che resta al suo posto e non risorge, una porta sigillata, un blip che si sposta invece di accumularsi. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto |
| `cast-sheet.scene` | **il cast dei pannelli ingrandito** (§5.28): ogni personaggio con le sue quattro espressioni e le sue sei pose, più folla e cane. Con `echo 'window.__CAST = ["pyo", "bambino"];'` davanti mostra solo quelli. È il `sprite.mjs` dei volti, e serve *prima* di disegnare un pannello: una griglia 24×24 nel sorgente non dice niente su come si legge a schermo. Ha trovato metà cast invisibile e Chun-sik che ringhiava invece di ridere |
| `cutscene-sheet.scene` | **i pannelli di una scena in una griglia sola.** Uno scatto, e si vede quale tavola è una macchia e quale ha il testo sopra la faccia. Di suo mostra l'apertura (si lancia con `--menu`); con `echo 'window.__SCENA="m2";'` davanti mostra le tavole di una missione, di un raccordo o del 병원 — `intro` · `m1` · `m2` · `m3` · `m4` · `r1` · `m5` · `m6` · `r2` · `m7` · `m8` · `r3` · `ospedale` |
| `missioni-run.scene` | **M1 e M2 giocate davvero**, dall'auto ai pannelli di chiusura (§5.29), e *asserisce*: fasi che si chiudono, blip che si sposta, porta tenuta aperta fuori orario, serranda sigillata, ripresa dall'ultima fase dopo una morte, salvataggio che si ricorda a che punto è la storia, i tre pegni, la rapina, e le battute del 병원 che non si ripetono. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; `window.__LOG` è la fila delle fasi attraversate |
| `atto-1.scene` | **M3, M4 e R1 giocati davvero** (§5.33), e *asserisce*: l'appuntamento delle quattro aspettato invece che guardato, le due auto che arrivano davvero dove sono mandate, il pedinamento che si perde restando indietro e salta stando addosso, il volume che scende quando Kkachi lo chiede, i fogli che restano per terra dove sei caduto e tornano dal salvataggio, Oh Se-jung che muore senza un pannello, la camera della gru, le tre stelle della fuga in barca e uno slot v5 che si migra. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; cinque voci sono invarianti — `unBlipSolo`, `corriereArriva`, `pedinamentoSiPerde`, `fogliRestanoDoveSeiCaduto`, `fogliTornanoDalSalvataggio` |
| `atto-2.scene` | **tutto l'Atto II giocato davvero** (§5.40 e §5.42: M5, M6, R2, M7, M8, R3), e *asserisce* — **287 voci** (le 137 della prima metà più M7 con l'arresto **vero** e la cella salvata a metà, M8 con il pedinamento a piedi perso/scoperto/riuscito e il cortile dietro la porta, la ripresa dopo morte e arresto, il commesso, R3, nessuna missione appesa al passaggio all'Atto III e le cinque chiamate di 까치 a radio accesa e spenta). Della prima metà, in dettaglio — 137 voci: R1 che passa da solo a M5, i tre cortili presi **nei tre modi** (sgombero a sei secondi veri, acquisto, tre auto vendute) con un salvataggio e una morte in mezzo, la rovinata che si rimpiazza, M6 dall'auto alle 14:00 del giorno dopo, la porta che rimbalza senza completo, il pedinamento **perso, scoperto e riuscito** (andata al 편의점, sosta, ritorno), i sette faldoni con la pagina che esce dopo la cessione, il salvataggio che non li rilegge, lo sparo che chiude l'archivio fino al giorno dopo, la ripresa dopo una morte **e dopo un arresto** (`busted`), Ryu, R2, Jo e l'accendino, e le tre chiamate di 까치 a radio accesa e spenta. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; `window.__LOG` è la fila delle fasi; con `--shot-dir` fa sette scatti di momenti giocati (cortile con le auto, Pyo, pedinamento col cursore, faldone col suggerimento, pagina del 1992, Ryu, Jo). Sei voci sono invarianti: `unBlipSolo`, `contaFinoATre`, `treStradeStessaClaim`, `pedinamentoSiPerde`, `pedinamentoTiVede`, `faldoniNonTornanoDopoIlSalvataggio`, `kkachiTaceARadioSpenta`. Se si ferma a metà, `__errore` e `__fase` dicono dove |
| `itinerario.scene` | **la strada verso il blip** (§5.30), e *asserisce*: il percorso parte dal giocatore e finisce *sulla* meta, non è più corto della linea d'aria né più lungo del doppio e mezzo, non fa salti fra due punti consecutivi, Jeju resta in linea d'aria perché su gomma non ci si arriva, dentro un negozio non si ricalcola, e senza blip non resta una linea appesa. Misura anche il caso peggiore (Seoul → Busan): sopra il mezzo millisecondo, l'itinerario ha smesso di essere gratis. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto |
| `kkachi.scene` | **까치 sulla `91.45`** (§5.32), e *asserisce*: la stazione che c'è prima della rete e non ne ha bisogno, il silenzio a piedi, la radio vera che vince, una riga di servizio salendo in macchina con l'ora **vera** dentro, una chiamata innescata guidandoci sopra davvero, la chiamata persa scendendo che non torna mai più, il silenzio sotto le stelle, la battuta di trama che a radio spenta non la dice nessuno, il round-trip del salvataggio e uno slot v4 che si migra. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; quattro voci sono invarianti — `nienteReteSuNoveUnoQuattroCinque`, `zittoAPiedi`, `persaNonTornaMai`, `zittoSottoLeStelle` |
| `cortili.scene` | **i cortili che cambiano padrone** (§5.31), e *asserisce*: la barra della presa che sale, il tag che cambia colore, il banco che passa al listino del padrone nuovo, la busta che cresce sull'orologio e si ferma al tetto, il round-trip del salvataggio, uno slot v3 che si migra invece di essere buttato, l'acquisto che paga davvero, la guerra persa che riporta indietro il cortile. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; tre voci sono invarianti — `restaTuoDopoRicarica` (è **la** prova della tappa C), `nuovaPartitaRimetteLaSeed`, `bustaHaUnTetto` |
| `arresto.scene` | **l'arresto in volante** (§5.35), e *asserisce* **e fotografa**: la sequenza intera (manette, volante, portiera, partenza, dissolvenza) con uno scatto a ogni cambio di fase in `--shot-dir`, `ESC` in due fasi diverse, il fallback senza volante, l'agente che muore prima di salire, un arresto durante M1 che la riprende, e il bug della barra del fermo congelata dentro un negozio. Si lancia con `--shot-dir /tmp/arresto` e filtrando i `false`; `[]` vuol dire tutto a posto. Quattro voci sono invarianti — `finisceInBust`, `escSalta`, `nessunAutosaveDurante`, `barraSiAzzeraNelNegozio` — e un `attraversaLeFasi: false` isolato è la volante che si pianta, da rilanciare (`comeFinisce` dice perché) |
| `atto-3.scene` | **M9 e M10 giocati davvero** (§5.43), e *asserisce* — 45 voci: R3 che accende M9, l'alba aspettata con `F`, la nebbia fitta con Chun-sik che parla, il silenzio a piedi, la morte che riporta all'area di servizio con lui a bordo, il convoglio di quattro mezzi senza stelle, la confessione in silenzio (`hush`), il blocco a quattro stelle, M10 che parte da sola, Ko che riceve solo alle quattro, la cassa che in mare cade **a riva**, il colpo al motore dopo la risata e la chiusura a mani vuote. Si lancia filtrando i `false`, e `[]` vuol dire tutto a posto; con `--shot-dir` cinque scatti. Cinque invarianti: `unBlipSolo`, `m9MorteRiparteDallArea`, `m9ConfessioneInSilenzio`, `m10CassaCadeARiva`, `m10ColpoAlMotore`. Si allunga in coda quando arrivano l'incontro di Busan, M11, R4 e M12 |
| `guardie.scene` | **le guardie del cortile tuo** (§5.44), e *asserisce*: ti seguono a distanza senza bloccarti, non si rivoltano a un tuo sparo, ingaggiano un ostile e l'agente che ti ha a tiro (non quello che non ti vede), non fanno salire il ricercato, non ti seguono fuori e tornano alla ronda; con `GUARD_TUNE.escort` spento è tutto com'era. Spegne la cronaca nera di `life.js` per essere ripetibile. `[]` vuol dire tutto a posto |
| `inseguimento.scene` | **quanto ci mette una volante** (§5.44): sette posti (cinque a Seoul, due a Busan di là da una baia), a 3 e 5 stelle, secondi al contatto, distanza media e secondi persi in un minimo locale, misurati da fuori così gira uguale su ogni albero. **Misura, non asserisce**, e il rumore è grande: per un confronto si usa `window.__SOLO` (un posto) e `__REP = 3` su due alberi in parallelo. ~12 minuti per albero |
| `costo.scene` | **ms di JS per frame, per sistema** (§5.45), su quattro scenari fissi (`centro`, `inseguimento`, `notte`, `busan`): il loop vero è fermato, i frame si guidano a mano con `Math.random` a seme fisso, e per ogni voce vale il miglior blocco da 100 frame. Serve a confrontare due alberi in coppia, non a prevedere i fps di una macchina vera |
| `campagna-census.scene` | **la campagna** (§5.52): *asserisce* (ogni strada costruita, nessun incrocio senza nodo, niente strada in acqua o in città, case in ogni paese, porte collegate, provinciali sotto il 25%) e poi *misura* il traffico come `traffic-census` su due innesti della Gyeongbu, Wonju, Daejeon e il passo di Daegwallyeong, più `fuoriStrada` (auto in moto fuori dall'asfalto, deve restare ~0). ~4 minuti |
| `cavalcavia.scene` | **il cavalcavia** (§5.53), e *asserisce*: un'auto guidata sopra sale all'impalcato e riscende senza urti, due sotto nei due sensi restano a terra, di lato contro la rampa ci si ferma sul terrapieno, a piedi i parapetti tengono e dal piede si sale, sotto l'impalcato si resta sotto, e in un minuto di traffico passano auto sopra e sotto e nessuna su un arco `deck` sta al livello sbagliato. Si lancia filtrando i `false`, `[]` vuol dire tutto a posto. ~2 minuti |
| `regioni-census.scene` | **le tre regioni** (§5.41): fermate, ingressi, bordi, edifici e prop sulla carreggiata, strade in acqua, barche e moli, i luoghi di Busan di `story/places.js` (asciutti, fuori dai solidi, raggiungibili guidando da Seoul), vicoli ciechi senza testata. `problemi` deve essere tutto `[]`/0. `traffic-census` accetta `window.__AREA = "busan"` davanti |
| `cutscene-panel.scene` | **un pannello solo, fermo, a grandezza vera** — è qui che si capisce *perché* una tavola non si legge, e l'unico modo di vedere che il riquadro delle battute copre una faccia o esce dal pannello (§5.33). Si sceglie con uno script di una riga davanti: `echo 'window.__PANEL = 11;' > /tmp/p.js`, e con `window.__SCENA` (`m1` … `r1`, `m5`, `m6`, `r2`, `m7`, `m8`, `r3`, `ospedale`) `__PANEL` diventa l'id del pannello (`'m4-7'`) o la sua posizione |
| `cutscene-audio.scene` | **la regia sonora dei pannelli misurata** (§5.37): rms e picco sul master per ogni pannello agganciato, controlli sui pannelli muti, e il livello 0,3 s dopo `ESC`. Si lancia con `--menu --seconds 40` |
| `cutscene-run.scene` | **l'apertura fatta girare davvero**, dal menu al gioco, e *asserisce*: modalità, mondo fermo, tema dell'apertura che suona, avanzamento, `ESC` che salta, e il passaggio di consegne (08:24, asfalto bagnato, l'auto lì davanti). Va lanciata con `--menu`, o la cutscene non parte da dove parte davvero |
| `reverb-census.scene` | **le code del riverbero** (§5.21): quanto dura e quanto pesa la coda dello stesso sparo in ognuno dei quattro spazi. Ferma il mondo col menu di pausa e azzera i letti, o quello che misura è la città |

⚠️ **Una misura alla volta.** La scena cambia zona a tempo di *orologio*, non di simulazione:
due censimenti che girano insieme sulla stessa macchina si rubano la CPU e i teletrasporti
cadono in istanti diversi. Ancora peggio se condividono l'albero, perché ognuno riscrive il
parametro che l'altro sta misurando — è un modo silenzioso di produrre numeri che sembrano buoni
e non vogliono dire niente. Un albero per configurazione (`git worktree add`), e in fila.

Per forzare ora e meteo in una scena qualunque: `game.dayCycle.hour = 21.5`,
`game.dayCycle.setWeather('storm')`, `game.dayCycle.paused = true`. Per misurare qualcosa che
dipende dal traffico **a tempo fermo**, incolla le prime due righe davanti a
`traffic-census.scene` — è così che è stato misurato il traffico sotto la pioggia in §5.11.

### `tools/sprite.mjs` — guardare uno sprite ingrandito

```bash
node .claude/tools/sprite.mjs --expr "getHeroSprite(2,'aim')" --scale 8 --out /tmp/hero.png
node .claude/tools/sprite.mjs --expr "WEAPON_IDS.map(getWeaponIcon)" --scale 6 --cols 4
```

Nell'espressione sono in scope tutti gli export di `sprites.js` più `WEAPON_IDS`. Fondo a
scacchi per vedere dove finisce la sagoma, `--bg` per provarla sul colore su cui vivrà
davvero. È la procedura con cui il protagonista è stato rifatto tre volte, automatizzata.

### Hook (`.claude/settings.json` + `hooks/`)

- **PostToolUse su Write/Edit** → `check-js.mjs`: `node --check` sul file toccato, passato come
  modulo (`--input-type=module`, vedi `trappole.md`) (un errore
  di sintassi qui si presenta come "schermata di caricamento ferma", che è il sintomo più
  costoso da diagnosticare), e un promemoria automatico quando si tocca la generazione della
  città (determinismo dell'rng, cache dei tile, `Math.random()` fuori posto).
- **SessionStart** → `session-brief.mjs`: quattro righe di briefing (leggi HANDOFF, i vincoli,
  come si verifica) e un controllo che `python3` e `playwright` ci siano davvero.

### Skill

Sei, invocabili anche a mano con `/nome`:

| Skill | Quando |
| --- | --- |
| `/seoul-verifica` | dopo aver toccato `src/`, e prima di dire che qualcosa funziona |
| `/seoul-arma` | aggiungere o bilanciare un'arma: i sette punti che devono combaciare |
| `/seoul-sprite` | disegnare o correggere uno sprite generato |
| `/seoul-grafica` | qualunque lavoro sull'aspetto: i due stili, i prompt Picsart, il ritaglio, le verifiche |
| `/seoul-citta` | toccare la generazione senza rompere il determinismo o il traffico |
| `/seoul-suono` | aggiungere o bilanciare un suono: colpo secco o letto continuo, e come si misura |

### `tools/asset-cut.py` e `--procedurale` — il rework grafico

`asset-cut.py` ritaglia un foglio generato con Picsart in PNG alla misura degli sprite (con
`--walk` i frame di un ciclo di camminata: scala unica e spalle al centro, `--shoulders` per
allineare fogli diversi; `--blobs` per soggetti che si sovrappongono sia in riga sia in colonna);
`cast-cut.py` fa lo stesso con il foglio di un personaggio dei pannelli (figure alla stessa scala
coi piedi sul fondo, più le teste quadrate per i ritratti);
`asset-tile.py` fa di una foto una texture di terreno (grigi a media 128, bordi cuciti,
`--contrast` e `--soft` per quanto si fa notare); `--procedurale` (su `probe.mjs` e `sprite.mjs`) spegne gli asset di `assets/` per il confronto
prima/dopo. Tutto il flusso sta in [`rework-grafico.md`](rework-grafico.md).

### `tools/sfx-prep.py` e i censimenti `veicoli`, `ambiente`, `armi` — il rework audio

`sfx-prep.py` porta un effetto generato con ElevenLabs alla forma di `assets/audio/`: mono, loop a rms
0.1 (con `--start/--len` per richiudere ad anello un tratto buono, `--flatten` per spianarne il
volume), colpi a picco 0.9 (con `--len` tagliati corti, per le armi automatiche). `veicoli-census.scene` misura ogni letto dei veicoli da solo, con un
analizzatore sul suo nodo; `--procedurale` su `probe.mjs` spegne anche i suoni, e le due corse vanno
lette affiancate. `ambiente-census.scene` fa lo stesso coi fondi (città, pioggia, vento, mare,
stanza) in centro e campagna, di giorno e di notte, col temporale, sulla battigia e dentro un locale
per famiglia, salendo le scale per 노래방 e 피시방; più il picco dei tre tuoni. `armi-census.scene`
misura picco e rms di ogni colpo da vicino e a 700 px, le raffiche, mischia ed esplosioni, e i letti di
fuoco e canne; i colpi piccoli (a vuoto, cambio arma) ballano fra due corse per quello che succede in strada. Le stanze con
`duck` sotto 1 sono sotto un pannello della prima visita: non contano. Il flusso sta in [`rework-audio.md`](rework-audio.md).
