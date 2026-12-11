# Incontri per strada

> §5.51 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.50](39-temperamenti-e-bande.md). Gli eventi di `life.js` (rapine, guerre fra bande,
> capannelli) sono del §5.29-§5.36.

### 5.51 — Poter fare qualcosa con la gente

Daniel: «mancano interazioni con gli NPC: eventi casuali, poterci interagire». I fatti di `life.js`
c'erano già, ma il giocatore li poteva solo guardare o sparargli dentro. `entities/encounters.js`
(`EncounterSystem`, `game.encounters`) aggiunge quello che si fa **di persona**, senza entità nuove:
il passante è un pedone di `game.peds`, la battuta è la nuvoletta che `scene.drawBubble` disegnava già
(`talkT`) più una riga nell'HUD, l'auto in panne è un'auto in sosta.

**A piedi, accanto a un passante** (46 px):
- **F — parla.** Si ferma, si gira, nuvoletta, una battuta del suo tipo (impiegato, studente, operaio,
  turista, teppista), più quelle della notte e della pioggia. Se c'è un fatto di `life` entro 1400 px ne
  parla e dice da che parte (`compass`). Alla quarta volta ha da fare. Un teppista su tre la prende male
  e diventa ostile. Il turista chiede una foto e lascia ₩3.000. Con le stelle addosso la gente scappa.
- **G — rapina**, solo con un'arma da fuoco in mano (`KeyG` aggiunto a `GAME_KEYS`; sul touch non c'è).
  ₩2.000–60.000 secondo il tipo, la vittima scappa, **una stella** (`robHeat` 12). Un teppista, e un
  operaio su tre, reagiscono invece di pagare. Uno stesso passante si rapina una volta.

**Due fatti** (uno alla volta, ogni 40–80 s, mai con le stelle o durante un pedinamento):
- **Scippo** (소매치기): accanto a un passante **in vista** nasce uno scippatore che scappa; triangolo
  rosso sulla testa (`p.encounter === 'thief'`). Raggiunto o colpito molla la borsa; **F** accanto alla
  vittima la restituisce: ₩20.000. Se si allontana oltre 1500 px la fa franca.
- **Auto in panne** (고장): cofano che fuma e guidatore accanto, in uno stallo libero, nel cortile di un
  isolato-parcheggio (§5.47) o, se non ce ne sono, sulla corsia esterna di un'arteria con le **quattro
  frecce** (`v.hazard`, disegnate in `scene.drawVehicle`). Chi arriva dietro la scansa anche se deve
  svoltare (`ai.leadBroken` in `laneLogic`). **F** e 2,4 s restando vicino: ₩12.000, il guidatore sale e
  l'auto torna traffico (`traffic.adopt`).

Precedenze del tasto: i punti di missione e i cortili vincono (`game.encounters.update` gira dopo
`turfs` e non offre niente se loro hanno un'azione), e `enterCooldown` evita il doppio uso.

Verifica: `.claude/tools/scenes/incontri.scene` (20 voci, tutte vere).

**Ritocchi scoperti nel giro finale delle scene** (dopo i ridisegni della mappa):
- M8: dal §5.47 un isolato grande può avere la porta del 분식 su un cortile interno, o un'uscita della
  metro piantata davanti; Dulchae ci correva contro e restava fermo. `findShop` accetta un requisito
  `accept`, e M8 chiede `places.portaSulBordo` (porta sul bordo dell'isolato, marciapiede libero davanti).
- I pedoni con una fila di punti (`goto`, M8) si scansano di lato quando sono incastrati, come `errand`,
  e scelgono il lato libero: un muro è peggio della carreggiata, la carreggiata del marciapiede.
- `atto-2.scene` sale fino al piano della torre (`torre.level`), che dopo il ridisegno è il secondo.
