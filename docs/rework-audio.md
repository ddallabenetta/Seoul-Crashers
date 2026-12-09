# Rework audio con ElevenLabs

> Indice generale e mappa dei rimandi: [HANDOFF.md](../HANDOFF.md).

Obiettivo: sostituire i suoni sintetizzati con **registrazioni vere** generate da ElevenLabs
(Sound Effects v3), **senza perdere il procedurale**: ogni suono resta anche fatto a oscillatori in
`audio.js`, e un file che manca, o `?procedurale` nell'indirizzo, lo fa tornare. È lo stesso patto
del rework grafico ([`rework-grafico.md`](rework-grafico.md)), applicato all'orecchio.

Decisione dell'utente (dicembre 2026): rework completo, a tappe, **partendo dai veicoli**.

## Le tappe

Una tappa, un ramo, una PR; l'utente ascolta prima di passare alla successiva. I crediti sono
stimati a 50 per un loop da 5 s, ~10 per un colpo da 1 s (piano free: 10.000 al mese).

| Tappa | Contenuto | Crediti | Stato |
| --- | --- | --- | --- |
| **A1** | veicoli: motori a due giri per 5 famiglie + barca e aereo, voci di passaggio delle auto vicine, sirene (lamento e yelp), rotore, gomme, traffico, urti, vetro, clacson, portiera | ~990 spesi | **fatta** |
| **A2** | ambiente: fondo urbano a quattro anelli (centro/campagna × giorno/notte), pioggia fuori e sotto un tetto, tre tuoni, vento, risacca, tono di stanza per 5 famiglie di locali | ~1270 spesi | **fatta** (metro esclusa: vedi sotto) |
| **A3** | armi: cinque bocche da fuoco + minigun a loop, colpo lontano, colpo a vuoto, cambio arma, fendente e tre tonfi (pugno, mazza, katana), lancio, due esplosioni, molotov, fuoco, canne della minigun | ~400 spesi | **fatta** (la ricarica non esiste nel gioco) |
| **A4** | persone: passi su asfalto, erba, interni, acqua; urla e lamenti per i 4 timbri di `VOICES`; caduta di un corpo; manette; il chiacchiericcio di `life.chatter` | ~400 | da fare |
| **A5** | interfaccia e gioco: menu, raccolta, soldi, stella del ricercato, squelch della radio, anteprima, bip; stacchi di vittoria e sconfitta | ~150 | da fare |
| **A6** | cutscene: i letti e gli sfx dei pannelli (§5.37: fruscio della `91.45`, cane, campana, sirena lontana) | ~200 | da fare |
| (fuori) | **metro** (annuncio a due note, treno che entra, §5.24): rimandata da A2 in attesa dell'utente | ~150 | da discutere |
| (fuori) | **musica** (`music.js`, tema e caccia): ElevenLabs Music può farla, ma cambia la natura della musica a passi programmati (§5.19). Da decidere con l'utente, non dentro questo rework | — | da discutere |

### A2 — com'è venuta

16 file in `assets/audio/ambiente/` (1,6 MB), tutti al primo tentativo: per i fondi il
generatore è molto più affidabile che per i motori.

- **Fondo urbano** (`ambientSamples`): quattro anelli incrociati a potenza costante —
  `city_day`, `city_night`, `rural_day` (uccelli), `rural_night` (grilli e rane delle risaie).
  Centro o campagna lo dice `urbanAt` (stirato: `u = urban×1,4 − 0,2`), giorno o notte
  `light.lamps`, cioè la stessa manopola che accende le insegne: il suono gira quando gira la
  luce. La campagna ha ×1,6 perché la formula del volume le lascia poco. Dentro si sentono solo
  i due anelli urbani, sotto un passa-basso a 500 Hz: i grilli filtrati diventano un ronzio.
- **Pioggia**: `rain_out` fuori, `rain_in` (sul vetro) dentro; cambio secco all'ingresso.
- **Vento** e **risacca**: un loop ciascuno, sul volume di sempre.
- **Tuoni**: `thunder_near/mid/far` scelti da `far`, col ritardo del lampo di sempre. I tre file
  sono allo stesso picco, quindi la distanza la rifà il livello (0,5 / 0,4 / 0,24).
- **Tono di stanza** (`updateRoom`, letto nuovo `room`): `ROOM_TONE` mappa ogni attività su
  `room_shop` (frigoriferi), `room_food` (cucina e chiacchiericcio), `room_noraebang` (attraverso
  il muro), `room_pc` (tastiere); il resto, e un locale chiuso, ha `room_quiet`. Con la radio del
  negozio accesa scende a ×0,55. Esiste solo coi campioni: senza file un interno resta com'era.

Livelli (`ambiente-census.scene`, campioni contro `--procedurale`, rms del letto): centro di
giorno 0,0147 / 0,0145, di notte 0,0103 / 0,0096, temporale 0,038 / 0,044, campagna un po' sopra
il ripiego (0,004-0,006 contro 0,003) perché uccelli e grilli devono sentirsi. Il mare oscilla
molto con l'onda: il suo livello è un compromesso fra media e creste.

### A3 — com'è venuta

19 file in `assets/audio/armi/` (450 KB), tutti al primo tentativo; due ritagliati (la minigun e le sue
canne avevano un buco nel loop) e il cambio arma spostato: lo scatto arrivava a 0,6 s dall'inizio del file.

- **Spari** (`shotSample`): da vicino il colpo registrato, con un passa-basso che si chiude con la
  distanza; da lontano entra `gun_far`, un colpo sentito fra i palazzi, che sostituisce la coda di rumore
  rosa. I colpi delle automatiche sono tagliati corti (`sfx-prep --len`: SMG 0,3 s, fucile 0,45 s), perché
  a 13 colpi al secondo una coda lunga diventa un muro. `GUN_SMP` aggiusta il livello per arma sopra il
  `gain` di `GUN_TONE`.
- **Minigun**: a 22 colpi al secondo un campione per colpo finirebbe le voci. Coi campioni il fuoco è un
  letto (`mini`) che resta acceso finché arrivano colpi; le canne (`spin`) sono un loop accelerato col giro.
- **Mischia**: il fendente sempre, il tonfo solo se prende — `MELEE_HIT` sceglie pugno, mazza o katana.
- **Esplosioni**: sotto `size` 0,85 lo scoppio corto (mina, granata), sopra il botto lungo coi detriti
  (auto, serbatoio). **Molotov**: il file è quasi tutto vampata, il vetro lo aggiunge `glass` di A1.
- **Fuoco**: il letto `fire` su un loop; gli scoppiettii sintetici restano solo nel ripiego.

Livelli (`armi-census.scene`, rms dei primi 300 ms, campioni contro `--procedurale`): pistola 0,058 /
0,043, pompa 0,086 / 0,08, SMG 0,033 / 0,026, fucile 0,064 / 0,044, precisione 0,119 / 0,099; raffica di
minigun 0,055 / 0,054; fuoco 0,009 / 0,008. I picchi restano quelli di prima (0,35-0,56). L'autobomba ha
rms 0,15 contro 0,1 con un picco più basso: un botto registrato è denso fino in fondo.

## Come funziona

- **`assets/audio/manifest.js`** elenca `{ nome: { src, prompt } }`. Il `prompt` è quello usato:
  serve a rifare un suono uguale o a cambiarne uno solo.
- **`src/core/samples.js`** (`SampleBank`) scarica e decodifica tutto al primo gesto
  dell'utente, quando nasce il contesto. Non blocca niente: un letto chiede `samples.get` a ogni
  frame, quindi un file arrivato tardi suona dal frame dopo. Un file che non arriva logga un
  `console.warn` e lascia il procedurale. `?procedurale` li spegne tutti.
- In `audio.js` ogni letto che ha un campione è diviso in due rami (`_split`): `syn` per gli
  oscillatori, `smp` per il registrato; uno dei due è a zero. Il guadagno del letto (`target`,
  `damp`) resta quello di prima e vale per entrambi. `_loop` attacca il campione la prima volta
  che serve; `_play` suona un colpo dentro una destinazione di `_at`, quindi distanza, panning,
  tetto delle voci e riverbero valgono identici.
- **Il motore** (`engineSamples`) è la tecnica classica dei giochi di guida con due registrazioni:
  un giro al minimo e uno a giri alti fissi, incrociati a potenza costante col contagiri finto
  (le 3,4 marce di sempre) e accelerati col `playbackRate`. `ENGINE` dice che famiglia usa ogni
  mezzo e il suo `pitch`; barca e aereo hanno un giro solo. Il passa-basso si apre col gas: è il
  *carico* che si sente, non i giri.
- **Le voci di passaggio** (`updatePassby`) sono nuove: le tre auto più vicine che si muovono
  hanno il loro motore, col panning, il Doppler e un passa-basso di distanza. Una voce si cede a
  un'altra auto solo quando è già sfumata. Esistono solo coi campioni.

## Generare e preparare un suono

1. Un nodo `sfx` con `eleven_text_to_sound_v3` su un flow ElevenLabs (A1: «Seoul Crashers —
   audio veicoli», A2: «… audio ambiente (A2)», A3: «… audio armi (A3)»). Prompt corto e concreto, una cosa sola, «no other sounds» in fondo. Per i
   letti `loop: true` e una durata (4-10 s); per i colpi la durata del colpo. `prompt_influence`
   0.6.
2. Scaricato l'mp3, **guardalo prima di usarlo**: inviluppo rms a finestre di 100 ms (vedi lo
   script in `trappole.md`). Il generatore fa sgasate nei minimi e pause nelle sgommate.
3. `python3 .claude/tools/sfx-prep.py loop|shot in.mp3 assets/audio/<tappa>/<nome>.mp3` porta il
   file a mono, rms 0.1 (loop) o picco 0.9 (colpi), mp3 96 kbps. `--start/--len` ritaglia un
   tratto buono e lo richiude ad anello; `--flatten` spiana il volume.
4. Una riga in `assets/audio/manifest.js`, il ramo `smp` in `audio.js`, e **il livello si
   misura**: `veicoli-census.scene` (`ambiente-census.scene` per i fondi, `armi-census.scene` per le armi) attacca un analizzatore a ogni letto, e va lanciata con e senza
   `--procedurale` per confrontare le colonne.

Chromium decodifica questi mp3 senza silenzio in testa (verificato: 5 s = 220.500 campioni
esatti), quindi i loop non fanno click alla cucitura.
