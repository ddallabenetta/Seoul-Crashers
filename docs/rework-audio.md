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
| **A2** | ambiente: fondo urbano giorno e notte, pioggia (fuori e sotto un tetto), temporale e tuoni, vento, risacca, campagna, interni (negozio, 노래방), metro | ~700 | **prossima** (vedi sotto) |
| **A3** | armi: sei bocche da fuoco a mano (`GUN_TONE`) + coda lontana, ricarica, colpo a vuoto, cambio arma, mischia, lancio, granata, molotov, incendio, minigun che prende giro | ~400 | da fare |
| **A4** | persone: passi su asfalto, erba, interni, acqua; urla e lamenti per i 4 timbri di `VOICES`; caduta di un corpo; manette; il chiacchiericcio di `life.chatter` | ~400 | da fare |
| **A5** | interfaccia e gioco: menu, raccolta, soldi, stella del ricercato, squelch della radio, anteprima, bip; stacchi di vittoria e sconfitta | ~150 | da fare |
| **A6** | cutscene: i letti e gli sfx dei pannelli (§5.37: fruscio della `91.45`, cane, campana, sirena lontana) | ~200 | da fare |
| (fuori) | **musica** (`music.js`, tema e caccia): ElevenLabs Music può farla, ma cambia la natura della musica a passi programmati (§5.19). Da decidere con l'utente, non dentro questo rework | — | da discutere |

### A2 — la scheda di partenza

L'ambiente è il secondo per peso: è *sempre* acceso, quindi è la cosa che si sente di più in
assoluto. I letti procedurali di oggi sono rumore filtrato, e si sente.

| Letto oggi | Cosa generare | Note |
| --- | --- | --- |
| `city` | due loop da 10 s: centro di giorno (brusio, passi, voci lontane indistinte), centro di notte (più vuoto, un neon che ronza) | incrociati con `dayCycle`; `urbanAt` resta il volume |
| `rain` | pioggia su asfalto, pioggia sentita da dentro (sul vetro) | oggi è lo stesso rumore con un filtro diverso: due file veri cambiano la scena |
| `thunder` | 3 varianti di tuono, vicino e lontano | colpo secco, già sfasato dal lampo in `updateThunder` |
| `wind` | vento in campagna, vento fra i palazzi | |
| `sea` | risacca su scogli (Busan) e sul molo | `coastAt` resta il volume |
| nuovo | campagna: grilli di notte, uccelli di giorno | oggi la campagna ha solo il vento |
| nuovo | interni: brusio di 편의점 (frigoriferi, bip di cassa), 노래방 attraverso il muro | si sceglie con `SPACES.room` e il tipo di negozio |
| nuovo | metro: annuncio a due note, treno che entra | da valutare con l'utente: è già il §5.24 |

Attenzione per A2: **niente voci intelligibili** nei fondi (il gioco è in italiano, Seoul parla
coreano, e una frase inglese generata rompe tutto). Nel prompt: «indistinct», «no speech».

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
   audio veicoli»). Prompt corto e concreto, una cosa sola, «no other sounds» in fondo. Per i
   letti `loop: true` e una durata (4-10 s); per i colpi la durata del colpo. `prompt_influence`
   0.6.
2. Scaricato l'mp3, **guardalo prima di usarlo**: inviluppo rms a finestre di 100 ms (vedi lo
   script in `trappole.md`). Il generatore fa sgasate nei minimi e pause nelle sgommate.
3. `python3 .claude/tools/sfx-prep.py loop|shot in.mp3 assets/audio/<tappa>/<nome>.mp3` porta il
   file a mono, rms 0.1 (loop) o picco 0.9 (colpi), mp3 96 kbps. `--start/--len` ritaglia un
   tratto buono e lo richiude ad anello; `--flatten` spiana il volume.
4. Una riga in `assets/audio/manifest.js`, il ramo `smp` in `audio.js`, e **il livello si
   misura**: `veicoli-census.scene` attacca un analizzatore a ogni letto, e va lanciata con e senza
   `--procedurale` per confrontare le colonne.

Chromium decodifica questi mp3 senza silenzio in testa (verificato: 5 s = 220.500 campioni
esatti), quindi i loop non fanno click alla cucitura.
