# Tools for developers

> §9 of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

## 9. Tools for developers (`.claude/`)

The game stays dependency-free and without a build step: **nothing in here is loaded by the
page**. These are tools for whoever works on the project — designed for an agent without a screen,
but handy by hand too. They use `python3` (the static server) and the `playwright` already installed
globally in the environment.

### `tools/probe.mjs` — running the game and looking inside

It starts a server on a free port, opens headless Chromium, waits for the boot and runs whatever you
ask in the page. **It exits with code 1 if the page raised a JS error or logged a `console.error`**,
so it works as a plain check after a change.

```bash
node .claude/tools/probe.mjs --seconds 5 --eval "game.city.stats"
node .claude/tools/probe.mjs --seconds 6 --shot /tmp/s.png --zoom 2 --clip 420,590,440,110
node .claude/tools/probe.mjs --seconds 3 --script /tmp/scene.js --shot /tmp/scene.png
node .claude/tools/probe.mjs --shot-dir /tmp/steps --script /tmp/sequence.js   # the scene calls await window.__shot('name')
```

`--script` injects a file as the body of an **async** function: that's how you set up a scene
(weapons on you, five stars, a throw) and wait for the result — the loop keeps running while the
script waits. `game` is available inside, and you can `await import('/src/...')`.

The page is opened with **`?autostart=1`**, which skips the title menu (§5.18): a scene must find the
game on the street, with the player responding to input. With **`--menu`** you stay on the title —
it's the only way to photograph it and to measure the theme (`music-census`).

Chromium starts with `--autoplay-policy=no-user-gesture-required` and `--mute-audio`: audio is
**measurable headless too** (just `game.audio.unlock()` at the top of the scene) but isn't sent to a
sound card, which a container doesn't have.

⚠️ **A scene that turns on the radio makes `probe.mjs` exit with code 1** if the network is closed:
the browser itself logs a `net::ERR_...` for every blocked request and the probe counts
`console.error`s. It isn't a JS error and it isn't a defect of the game (§5.14). To test the radio
without a network, inject a fake station — a WAV generated on the fly inside a `blob:` — into
`game.radio.stations`, which is exactly how it was verified.

The pitfalls of scripted tests (aiming from the cursor, the damped camera, grids rebuilt every
frame, the stationary player who dies) are in §4, at the end: read them before blaming the code.

### `tools/scenes/` — ready-made scenes

A scene is the **body of an async function**, not a module: `game` is available inside, you can
`await import('/src/…')` and you end with `return` of whatever you want to read. That's why the
extension is `.scene` and not `.js` — the Write/Edit hook runs `node --check` on every `.js`, and a
file-level `return` would make it fail.

Many scenes *assert* rather than measure: they return an object of named checks (the names are the
original Italian identifiers, such as `unBlipSolo`), and you run them filtering for `false` values.

| Scene | What it measures |
| --- | --- |
| `traffic-census.scene` | collisions per minute and their type, flow in px/min per vehicle, over five areas. It's the measurement §5.10 was tuned with — and the only honest one for judging a change to the AI driving **or to the traffic light cycle** (`roadgraph.SIGNAL_CYCLE`, which since §5.12 is a single knob: amber is fixed and green takes whatever is left) |
| `sorpasso.scene` | **overtaking** (§5.34): the same census as `traffic-census` plus lane changes per minute, share in the outer lane and cars in the wrong lane for their turn, measured from the physical position (it also works on a tree without overtaking). The noise between runs of the same code is huge: five runs per branch |
| `sirene.scene` | **the street that reacts** (§5.36), taken from outside so it runs the same on the base tree: (a) a squad car with its siren on a stretch of arterial road with slow sedans — time and average speed, minimum speed, damage, how many moved aside; on the new tree twice, with `YIELD.on` off and on; (b) pedestrians: crossings started, finished, turned back (and how many **halfway across**), and passers-by standing in the road; (c) a horn next to the most surrounded passer-by against a control without one. It measures in game time, not wall time. Three pairs, base and new **at the same time**. Prefixes: `window.__SOLO` (`volante`/`pedoni`/`clacson`), `__SOLOON` (skips the test with `YIELD` off), `__EDGE` (edge index). Takes ~6 min per tree. |
| `daylight-sweep.scene` | the light hour by hour over the whole cycle, plus four samples during a storm. It shows in a table what would otherwise take twenty-four screenshots: tint, warm veil, street lamps, shadows, population |
| `audio-census.scene` | **real audio levels**: an analyser on the master gives the RMS and peak of each scenario (ambience, storm, engine, chase) and the peak of each weapon, plus live voices and cost in ms. It's the only way to balance without a speaker, and it's what found the ambience tuned three times too loud (§5.13) |
| `music-census.scene` | **music level and direction** (§5.19): RMS and peak of the theme and of the chase at two star levels, and a check that the track *is silent* where it should be — on the street when clean and with the radio on. It must be run with `--menu`, or the theme doesn't play |
| `walkers-census.scene` | **pedestrians against stationary bodywork** (§5.21): how many passers-by end up *inside* a car body, how many stay stuck, and how far they walk, over four areas. One of its figures isn't up for interpretation — `dentroLamiera` is an invariant and **must be 0**. Since §5.36 it also gives `colpevoli` (who is inside, and in what state) and `correSulPosto` (pedestrians going >30 px/s who move <10 px in 1 s, measured from outside: `piantati` depends on `stuckT`, whose definition changes between trees). |
| `life-census.scene` | **NPC life** (§5.26): the five things in `life.js` one after the other, each in the place where it can really happen — take-offs and landings, sailing, farm hands heading home, groups of people, a robbery and a gang war. Three figures are invariants: a piloted aircraft must leave the ground, a robbery must at least reach `escape`, a war without casualties isn't a war |
| `impianto-campagna.scene` | **the §5.27 framework**, and it doesn't measure: it *asserts*. Save round-trip, migration of a v1 slot, rejection of a slot from the future, an actor who stays in place and doesn't come back to life, a sealed door, a blip that moves instead of piling up. Run it filtering for `false`; `[]` means everything is fine |
| `cast-sheet.scene` | **the panel cast magnified** (§5.28): every character with their four expressions and six poses, plus crowd and dog. With `echo 'window.__CAST = ["pyo", "bambino"];'` in front it shows only those. It's the `sprite.mjs` of faces, and it's needed *before* drawing a panel: a 24×24 grid in the source tells you nothing about how it reads on screen. It found half the cast invisible and Chun-sik snarling instead of laughing |
| `cutscene-sheet.scene` | **a scene's panels in a single grid.** One shot, and you see which panel is a blob and which has the text over a face. On its own it shows the opening (run it with `--menu`); with `echo 'window.__SCENA="m2";'` in front it shows the panels of a mission, a link scene or the 병원 — `intro` · `m1` · `m2` · `m3` · `m4` · `r1` · `m5` · `m6` · `r2` · `m7` · `m8` · `r3` · `ospedale` |
| `missioni-run.scene` | **M1 and M2 really played**, from the car to the closing panels (§5.29), and it *asserts*: phases closing, the blip moving, a door held open after hours, the sealed shutter, resuming from the last phase after a death, the save remembering where the story is, the three pledges, the robbery, and the 병원 lines that never repeat. Run it filtering for `false`; `[]` means everything is fine; `window.__LOG` is the list of phases passed through |
| `atto-1.scene` | **M3, M4 and R1 really played** (§5.33), and it *asserts*: the four o'clock appointment waited for instead of watched, the two cars really arriving where they're sent, tailing that is lost by falling behind and blown by staying too close, the volume going down when Kkachi asks, the papers staying on the ground where you fell and coming back from the save, Oh Se-jung dying without a panel, the crane camera, the three stars of the boat escape and a v5 slot being migrated. Run it filtering for `false`; `[]` means everything is fine; five entries are invariants — `unBlipSolo`, `corriereArriva`, `pedinamentoSiPerde`, `fogliRestanoDoveSeiCaduto`, `fogliTornanoDalSalvataggio` |
| `atto-2.scene` | **all of Act II really played** (§5.40 and §5.42: M5, M6, R2, M7, M8, R3), and it *asserts* — **287 entries** (the 137 of the first half plus M7 with the **real** arrest and the cell saved halfway, M8 with tailing on foot lost/spotted/successful and the yard behind the door, resuming after death and arrest, the clerk, R3, no mission left hanging when moving to Act III and the five 까치 calls with the radio on and off). In detail, the first half — 137 entries: R1 moving on to M5 by itself, the three yards taken **in the three ways** (clearing at six real seconds, purchase, three cars sold) with a save and a death in between, the ruined one being replaced, M6 from the car at 14:00 the next day, the door bouncing you without a suit, tailing **lost, spotted and successful** (out to the 편의점, a stop, back), the seven files with the page that comes out after the handover, the save that doesn't reread them, the shot that closes the archive until the next day, resuming after a death **and after an arrest** (`busted`), Ryu, R2, Jo and the lighter, and the three 까치 calls with the radio on and off. Run it filtering for `false`; `[]` means everything is fine; `window.__LOG` is the list of phases; with `--shot-dir` it takes seven shots of played moments (yard with the cars, Pyo, tailing with the cursor, file with the prompt, the 1992 page, Ryu, Jo). These entries are invariants: `unBlipSolo`, `contaFinoATre`, `treStradeStessaClaim`, `pedinamentoSiPerde`, `pedinamentoTiVede`, `faldoniNonTornanoDopoIlSalvataggio`, `kkachiTaceARadioSpenta`. If it stops halfway, `__errore` and `__fase` say where |
| `itinerario.scene` | **the route to the blip** (§5.30), and it *asserts*: the route starts from the player and ends *on* the target, isn't shorter than the straight line nor longer than two and a half times it, doesn't jump between two consecutive points, Jeju stays as the crow flies because you can't get there on wheels, it isn't recalculated inside a shop, and without a blip no line is left hanging. It also measures the worst case (Seoul → Busan): above half a millisecond, the route has stopped being free. Run it filtering for `false`; `[]` means everything is fine |
| `kkachi.scene` | **까치 on the `91.45`** (§5.32), and it *asserts*: the station exists before the network and doesn't need it, silence on foot, the real radio winning, a service line when getting into the car with the **real** time in it, a call triggered by really driving over it, the call lost by getting out that never comes back, silence under the stars, the story line nobody says with the radio off, the save round-trip and a v4 slot being migrated. Run it filtering for `false`; `[]` means everything is fine; four entries are invariants — `nienteReteSuNoveUnoQuattroCinque`, `zittoAPiedi`, `persaNonTornaMai`, `zittoSottoLeStelle` |
| `cortili.scene` | **yards changing hands** (§5.31), and it *asserts*: the capture bar rising, the tag changing colour, the stall switching to the new owner's price list, the envelope growing with the clock and stopping at the cap, the save round-trip, a v3 slot being migrated instead of thrown away, the purchase that really costs money, the lost war that takes the yard back. Run it filtering for `false`; `[]` means everything is fine; three entries are invariants — `restaTuoDopoRicarica` (it's **the** test of stage C), `nuovaPartitaRimetteLaSeed`, `bustaHaUnTetto` |
| `arresto.scene` | **the arrest in the squad car** (§5.35), and it *asserts* **and photographs**: the whole sequence (handcuffs, squad car, door, departure, fade) with a shot at every phase change in `--shot-dir`, `ESC` in two different phases, the fallback without a squad car, the officer dying before getting in, an arrest during M1 that resumes it, and the bug of the arrest bar frozen inside a shop. Run it with `--shot-dir /tmp/arresto` filtering for `false`; `[]` means everything is fine. Four entries are invariants — `finisceInBust`, `escSalta`, `nessunAutosaveDurante`, `barraSiAzzeraNelNegozio` — and an isolated `attraversaLeFasi: false` is the squad car getting stuck; run it again (`comeFinisce` says why) |
| `atto-3.scene` | **M9 and M10 really played** (§5.43), and it *asserts* — 45 entries: R3 starting M9, dawn waited for with `F`, the thick fog with Chun-sik talking, silence on foot, death taking you back to the rest area with him on board, the four-vehicle convoy without stars, the confession in silence (`hush`), the four-star roadblock, M10 starting on its own, Ko only receiving at four, the crate falling **on the shore** at sea, the shot to the engine after the laugh and the empty-handed ending. Run it filtering for `false`; `[]` means everything is fine; with `--shot-dir`, five shots. Five invariants: `unBlipSolo`, `m9MorteRiparteDallArea`, `m9ConfessioneInSilenzio`, `m10CassaCadeARiva`, `m10ColpoAlMotore`. It gets extended at the end when the Busan encounter, M11, R4 and M12 arrive |
| `guardie.scene` | **the guards of your yard** (§5.44), and it *asserts*: they follow you at a distance without blocking you, don't turn on you when you fire, engage a hostile and the officer who has you in sight (not the one who can't see you), don't raise your wanted level, don't follow you outside and go back to their rounds; with `GUARD_TUNE.escort` off everything is as before. It switches off `life.js`'s street crime to be repeatable. `[]` means everything is fine |
| `inseguimento.scene` | **how long a squad car takes** (§5.44): seven places (five in Seoul, two in Busan across a bay), at 3 and 5 stars, seconds to contact, average distance and seconds lost in a local minimum, measured from outside so it runs the same on every tree. **It measures, it doesn't assert**, and the noise is large: for a comparison use `window.__SOLO` (one place) and `__REP = 3` on two trees in parallel. ~12 minutes per tree |
| `costo.scene` | **JS ms per frame, per system** (§5.45), on four fixed scenarios (`centro`, `inseguimento`, `notte`, `busan`): the real loop is stopped, frames are driven by hand with a fixed-seed `Math.random`, and for each entry the best block of 100 frames counts. It's for comparing two trees in a pair, not for predicting the fps of a real machine |
| `campagna-census.scene` | **the countryside** (§5.52): it *asserts* (every road built, no junction without a node, no road in the water or in a city, houses in every village, doors connected, provincial roads under 25%) and then *measures* traffic like `traffic-census` on two Gyeongbu junctions, Wonju, Daejeon and the Daegwallyeong pass, plus `fuoriStrada` (moving cars off the tarmac, must stay ~0). ~4 minutes |
| `cavalcavia.scene` | **the overpass** (§5.53), and it *asserts*: a car driven over it climbs to the deck and comes back down without collisions, two underneath in both directions stay on the ground, sideways against the ramp you stop on the embankment, on foot the parapets hold and you can climb from the foot, under the deck you stay underneath, and in a minute of traffic cars pass over and under and none on a `deck` edge is at the wrong level. Run it filtering for `false`; `[]` means everything is fine. ~2 minutes |
| `regioni-census.scene` | **the three regions** (§5.41): stops, entrances, edges, buildings and props on the carriageway, roads in the water, boats and piers, the Busan places in `story/places.js` (dry, outside solids, reachable by driving from Seoul), dead ends without a head. `problemi` must be all `[]`/0. `traffic-census` accepts `window.__AREA = "busan"` in front |
| `cutscene-panel.scene` | **a single panel, still, at full size** — it's where you understand *why* a panel doesn't read, and the only way to see that the dialogue box covers a face or spills out of the panel (§5.33). Pick it with a one-line script in front: `echo 'window.__PANEL = 11;' > /tmp/p.js`, and with `window.__SCENA` (`m1` … `r1`, `m5`, `m6`, `r2`, `m7`, `m8`, `r3`, `ospedale`) `__PANEL` becomes the panel's id (`'m4-7'`) or its position |
| `cutscene-audio.scene` | **the panels' sound direction measured** (§5.37): RMS and peak on the master for each hooked panel, checks on silent panels, and the level 0.3 s after `ESC`. Run it with `--menu --seconds 40` |
| `cutscene-run.scene` | **the opening really run**, from the menu to the game, and it *asserts*: mode, world stopped, the opening theme playing, advancing, `ESC` skipping, and the handover (08:24, wet tarmac, the car right there). It must be run with `--menu`, or the cutscene doesn't start from where it really starts |
| `reverb-census.scene` | **the reverb tails** (§5.21): how long and how heavy the tail of the same shot is in each of the four spaces. It stops the world with the pause menu and zeroes the beds, or what it measures is the city |

⚠️ **One measurement at a time.** The scene changes area on *wall-clock* time, not simulation time:
two censuses running together on the same machine steal each other's CPU and the teleports land at
different moments. Even worse if they share the tree, because each one rewrites the parameter the
other is measuring — a silent way of producing numbers that look good and mean nothing. One tree per
configuration (`git worktree add`), and one after the other.

To force time and weather in any scene: `game.dayCycle.hour = 21.5`,
`game.dayCycle.setWeather('storm')`, `game.dayCycle.paused = true`. To measure something that
depends on traffic **with time stopped**, paste the first two lines in front of
`traffic-census.scene` — that's how traffic in the rain was measured in §5.11.

### `tools/sprite.mjs` — looking at a sprite magnified

```bash
node .claude/tools/sprite.mjs --expr "getHeroSprite(2,'aim')" --scale 8 --out /tmp/hero.png
node .claude/tools/sprite.mjs --expr "WEAPON_IDS.map(getWeaponIcon)" --scale 6 --cols 4
```

All of `sprites.js`'s exports plus `WEAPON_IDS` are in scope in the expression. A checkerboard
background shows where the silhouette ends, `--bg` tries it on the colour it will really live on.
It's the procedure the protagonist was redrawn with three times, automated.

### Hooks (`.claude/settings.json` + `hooks/`)

- **PostToolUse on Write/Edit** → `check-js.mjs`: `node --check` on the touched file, passed as a
  module (`--input-type=module`, see `trappole.md`) (a syntax error here shows up as a "stuck loading
  screen", which is the most expensive symptom to diagnose), and an automatic reminder when you touch
  city generation (rng determinism, tile cache, a misplaced `Math.random()`).
- **SessionStart** → `session-brief.mjs`: four lines of briefing (read HANDOFF, the constraints, how
  to verify) and a check that `python3` and `playwright` are really there.

### Skills

Six of them, which can also be invoked by hand with `/name`:

| Skill | When |
| --- | --- |
| `/seoul-verifica` | after touching `src/`, and before saying something works |
| `/seoul-arma` | adding or balancing a weapon: the seven places that have to match |
| `/seoul-sprite` | drawing or fixing a generated sprite |
| `/seoul-grafica` | any work on the look: the two styles, Picsart prompts, cutting out, the checks |
| `/seoul-citta` | touching generation without breaking determinism or traffic |
| `/seoul-suono` | adding or balancing a sound: one-shot hit or continuous bed, and how to measure it |

### `tools/asset-cut.py` and `--procedurale` — the graphics rework

`asset-cut.py` cuts a sheet generated with Picsart into PNGs at sprite size (with `--walk` the frames
of a walk cycle: a single scale and shoulders centred, `--shoulders` to align different sheets;
`--blobs` for subjects that overlap both in a row and in a column); `cast-cut.py` does the same with
the sheet of a panel character (figures at the same scale with their feet on the bottom, plus square
heads for the portraits); `asset-tile.py` turns a photo into a terrain texture (greys averaging 128,
seamless edges, `--contrast` and `--soft` for how much it stands out); `--procedurale` (on `probe.mjs`
and `sprite.mjs`) switches off the assets in `assets/` for the before/after comparison. The whole
flow is in [`rework-grafico.md`](rework-grafico.md).

### `tools/sfx-prep.py` and the `veicoli`, `ambiente`, `armi` censuses — the audio rework

`sfx-prep.py` brings an effect generated with ElevenLabs into the shape of `assets/audio/`: mono,
loops at RMS 0.1 (with `--start/--len` to close a good stretch into a loop, `--flatten` to even out
its volume), hits at peak 0.9 (cut short with `--len`, for automatic weapons). `veicoli-census.scene`
measures each vehicle bed on its own, with an analyser on its node; `--procedurale` on `probe.mjs`
switches off the sounds too, and the two runs are read side by side. `ambiente-census.scene` does the
same with the backgrounds (city, rain, wind, sea, room) in the centre and the countryside, by day and
by night, during a storm, on the shoreline and inside one venue per family, climbing the stairs for
노래방 and 피시방; plus the peak of the three thunderclaps. `armi-census.scene` measures the peak and
RMS of every shot up close and at 700 px, the bursts, melee and explosions, and the beds of fire and
barrels; the small hits (dry fire, weapon switch) vary between two runs because of what happens in
the street. Rooms with `duck` under 1 are under a first-visit panel: they don't count. The flow is in
[`rework-audio.md`](rework-audio.md).
