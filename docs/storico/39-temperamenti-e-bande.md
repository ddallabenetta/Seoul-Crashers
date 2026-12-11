# Temperamenti e bande di motociclisti

> §5.50 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.10](04-traffico.md) (la guida AI), [§5.34](23-sorpasso.md) (sorpasso e corsie) e [§5.49](38-gyeongbu-curva.md).

### 5.50 — Il traffico che non va tutto alla stessa velocità

Daniel: «gli NPC guidano male e vanno tutti alla stessa velocità; vorrei quelli arrabbiati che corrono
e sorpassano, e bande di motociclisti in gruppo». Prima ogni auto aveva un `aggression` fra 0,75 e 1,2:
un ±20% che a schermo non si distingue.

**Temperamenti** (`traffic.TEMPER`, `pickTemper`). Ogni auto del traffico nasce con uno di tre:

| | quota | aggressività | distanza in marcia | sorpasso | clacson |
|---|---|---|---|---|---|
| calmo | 22% | 0,70–0,84 | ×1,3 | solo se il leader va 140 px/s sotto, ogni 6 s | mai |
| normale | 63% | 0,92–1,08 | ×1 | come prima (75 px/s, ogni 3 s) | mai |
| arrabbiato | 15% | 1,30–1,48 | ×0,62 | basta 22 px/s, ogni 1,1 s, buchi più corti | in coda, ogni ~2,4 s |

La velocità desiderata ha ora un tetto (`topSpeed` × 0,9): l'aggressività alta non deve spingere un
furgone oltre quello che il motore regge. `TEMPER.on = false` rimette la guida di prima.

**Bande** (`traffic.GANG`, `spawnGang`). Ogni 40–85 s, appena fuori vista su un'arteria, nasce un capo
con quattro-sei scooter dietro, a coppie, uno per corsia, tutti dello stesso colore e coi fari accesi.
- Il capo si ricorda gli ultimi dieci incroci (`gang.trail`, con l'ora); i gregari, arrivati a uno di
  quegli incroci, prendono la stessa uscita. Fuori dalla sua scia cercano con `route.solve` la strada più
  corta verso di lui.
- **Passano col rosso** se il capo è passato da meno di 14 s (`gangThrough`): una banda che si spezza al
  primo semaforo non è una banda.
- Il passo lo regola `gangPace`: chi è indietro accelera (aggressività 1,45), chi è addosso al capo
  rallenta, il capo frena (×0,55) se la coda è a più di 220 px. Oltre 1000 px un gregario si perde e
  da lì è un arrabbiato qualunque.
- Limite noto: in coda dietro alle auto i gregari non si infilano fra le corsie, quindi un incrocio
  trafficato può ancora staccarne uno o due.

Misurato con `traffic-census`, fianco a fianco sullo stesso ramo (prima / dopo):

| | prima | dopo |
|---|---|---|
| urti al minuto | 26,8 | 24,0 |
| flusso mediano | 3380 | 3352 |
| flusso della zona peggiore | 1723 | 2948 |
| immobili | 23 | 19 |

Il flusso mediano resta lo stesso, ma la zona peggiore smette di ingorgarsi: gli arrabbiati sorpassano
chi tappa una corsia e i calmi lasciano spazio. Fps headless invariati (56–58 con e senza).
