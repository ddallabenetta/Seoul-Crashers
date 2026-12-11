# Il rilievo che si sente

> §5.48 del progetto. Indice generale e mappa dei rimandi: [HANDOFF.md](../../HANDOFF.md).
> Prima: [§5.2](01-urbanistica-e-rilievo.md) (il campo di quota) e [§5.47](36-isolati-vari.md).

### 5.48 — Tappa 2 della mappa più varia

Il campo di quota c'era già (§5.2), ma a schermo non si leggeva. Quattro interventi:

- **Ponti sul Han con un impalcato vero** (`citygen.raiseBridges`, `BRIDGE_DECK` 30, `BRIDGE_RAMP` 300,
  `BRIDGE_SIDE` 60). In fondo a `generateCity` `city.elevationAt` viene avvolta: sulle verticali dei ponti
  la quota sale dalla riva all'impalcato con una rampa, e ai lati cala come la scarpata di un terrapieno.
  La fisica della pendenza la sente da sola (si rallenta salendo, si prende velocità scendendo), e
  l'ombreggiatura la disegna. Sull'acqua `ground.js` mette l'ombra dell'impalcato e le testate in cemento
  dei piloni ogni 120 px. `korea.elevationAt` chiama la funzione della regione a ogni campione, quindi
  l'avvolgimento vale anche nel mondo unico.
- **Ombreggiatura più forte** (`RELIEF_SLOPE` 0.062 → 0.042, `RELIEF_GAIN` 58) e **fascia di quota**
  (`RELIEF_HEIGHT` 18): le alture si schiariscono e i fondovalle si scuriscono anche dove il versante è dolce.
- **Muri di contenimento** (`ground.drawTerraces`, `TERRACE_MIN` 9): un isolato è un ripiano alla quota del
  suo centro; dove la strada oltre un lato se ne stacca di più di 9, sul marciapiede corre un muro di
  pietra con l'ombra dal lato basso. Solo pittura: non ferma nessuno.
- **Due colline nuove** in `districts.HILLS`: 인왕산 a nord-ovest del centro e 대모산 a sud di Gangnam.
  Diventano parchi come le altre (`onHill`) e le strade che le attraversano salgono davvero.

Rimasto fuori: il **salto sui dossi**. Il campo di quota è morbido (pendenza mediana 4 %, p99 22 %) e non ha
creste abbastanza secche da far staccare un'auto; servirebbero rampe disegnate apposta, ed è una scelta di
gioco da fare con l'utente.
