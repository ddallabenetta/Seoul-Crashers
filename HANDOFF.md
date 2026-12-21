# HANDOFF — Seoul Crashers

The entry point for picking up the work from a clean session. **This file is the index: it is
kept short on purpose.** The real content lives in `docs/`, and you open one document at a
time — not all of them. `README.md` describes the game and its controls; this file covers what
you need to *develop* it. Startup and constraints are in `CLAUDE.md`, which loads on its own.

Last update: **stage H, the endings** (§5.57): the choice at Ryu's desk (태워, 틀어, and 지워 only for
whoever earned it), three endings in panels, end credits over the living city with the missed calls, 2세대
and the black panel, then back on the street in Seoul. **Phase 3 is closed.** Before that, **stage G2, Act III up to the tower** (§5.56): M11 on Jeju by ferry, R4 and the fourth save
in the pause menu, M12's siege of Hongdae and Ryu's office, Kkachi's calls 19-24 and the appraised
districts hatched in grey on the map. Before that, **the game and its docs in English** (PR #41: game
text, docs, story, history and code comments) and **new screenshots and poster** for the README (PR #42).
Before that, **the tiled map**
(§5.55): a sharp minimap and pause map, a full map that zooms from
the neighbourhood to all of Korea, up to five navigator waypoints, an avatar with Jae-min's new head.
Before that, **layered landmarks and metro entrances** (§5.54): Seoul's six monuments drawn as
stacks of volumes, metro entrances on the pavement with a canopy and a line post. Before that,
**the overpass** (§5.53): the new Route 1 crosses over the Gyeongbu, with height per entity
instead of levels in the graph. Before that, **the audio rework wrapped up** (A4-A6 in
[`docs/rework-audio.md`](docs/rework-audio.md): people, interface, panels). Before that, **the
countryside between the cities** (§5.52): biomes, four towns and six villages, sixteen minor
roads with their junctions on the Gyeongbu. Before that, **map, traffic and encounters** (PR #35,
§5.47-5.51): blocks of varied shape, relief and bridges over the Han, the curving Gyeongbu,
calm and angry drivers with motorcycle gangs, street encounters. Before that, **stage G1b**
(PR #31, §5.46), the rework in PR #30 (§5.34-5.45) and stages §5.8-5.33.

> 📌 **The game and its docs are in English** (PR #41); new comments are written in English too.
> Doc file names and `§` numbers stay as they are.
>
> **Still to decide with the user**: the metro sound and the music, left outside the audio rework
> ([`docs/rework-audio.md`](docs/rework-audio.md)), and whether missions can be replayed (§6).
>
> **The campaign is complete**: stage H (§5.57) added the choice, the three endings, the credits and
> 2세대, and closed Phase 3. Still wanted by hand: the M12 siege's difficulty and one real drive to Jeju. The list of what each stage contains and how
> it is tested is **at the top of [`docs/backlog.md`](docs/backlog.md) (§6.0)**; the structural
> decisions made with the user are in [`docs/storia/08-domande-aperte.md`](docs/storia/08-domande-aperte.md).
>
> **One stage, one branch off `main`, one PR**, closed when the stage passes its scenes. The rule
> was born from PR #30, which stayed open for a month with eleven stages inside. Whoever writes a
> mission starts from §5.29 and §5.33 (a file under `src/story/`, a line in `story/campaign.js`)
> and extends `atto-3.scene` at the end; whoever writes a Kkachi line starts from §5.32, with its
> `// source:`; whoever draws panels starts from §5.28, and looks at them with `cutscene-sheet`
> and `cutscene-panel` *before* saying they work.

---

## Where things are

| If you need to… | Open |
| --- | --- |
| run the game and verify a change, or understand why "nothing changes" | [`docs/verifica.md`](docs/verifica.md) |
| touch rendering, the city, the graph, traffic, weapons, interiors — or find a file | [`docs/architettura.md`](docs/architettura.md) |
| diagnose strange behaviour — **before investigating from scratch** | [`docs/trappole.md`](docs/trappole.md) |
| tune a number (speed, density, damage, light, audio, grid) | [`docs/parametri.md`](docs/parametri.md) |
| know what comes next and what has already been decided | [`docs/backlog.md`](docs/backlog.md) |
| write or implement a mission, a cutscene, a dialogue | [`docs/storia/`](docs/storia/) — it is the index: open **one chapter at a time**, there are ~2,900 lines |
| write a date, an age or a count inside a scene | [`docs/storia/10-continuita.md`](docs/storia/10-continuita.md) **before** writing it |
| draw a panel, a pixel-art character or a new expression | `docs/storico/17-pannelli-e-cutscene.md` (§5.28) |
| **implement a mission**: phases, blips, points, dialogue, resuming | `docs/storico/18-missioni-m1-m2.md` (§5.29) |
| draw on the map or minimap, or touch the route to the blip | `docs/storico/44-carta-a-tasselli.md` (§5.55), then `docs/storico/19-itinerario-sulla-carta.md` (§5.30) |
| touch the ownership of a yard, its stall or its envelope | `docs/storico/20-cortili-persistenti.md` (§5.31) |
| give a sound to a panel (rustle, dog, distant siren) | `docs/storico/26-regia-sonora.md` (§5.37) |
| **touch road ends**, dead-end heads, the terrain around the cities or the edge of the world | `docs/storico/27-cuciture-della-mappa.md` (§5.38) |
| **add a village or a country road**, touch biomes, gradients, junctions on the Gyeongbu, the hanok style | `docs/storico/41-campagna.md` (§5.52) |
| **detail a landmark** (layered volumes, `model`) or touch **metro entrances** (placement, sprites, line colours) | `docs/storico/43-landmark-e-metro.md` (§5.54) |
| **run a road over another one** (overpass, ramps, `level`/`lz`, what collides and what doesn't) | `docs/storico/42-cavalcavia.md` (§5.53) |
| let the player do something with passers-by (lines, robberies, small problems to solve) | `docs/storico/40-incontri.md` (§5.51) |
| give drivers a temperament (calm, angry) or touch motorcycle gangs | `docs/storico/39-temperamenti-e-bande.md` (§5.50) |
| touch traffic lanes, lane changes or car-following | `docs/storico/23-sorpasso.md` (§5.34) |
| touch **sirens and traffic**, the horn, how pedestrians cross or why they end up under cars | `docs/storico/25-la-strada-reagisce.md` (§5.36) |
| touch the **arrest**: handcuffs, the officer walking you, the squad car leaving, `ESC` | `docs/storico/24-arresto-in-volante.md` (§5.35) |
| **make a curved road** (polylines, shape nodes, traffic on the chords) | `docs/storico/38-gyeongbu-curva.md` (§5.49) |
| **change the shape of Seoul's blocks** (long strips, offsets, L-shaped blocks with a square, car park or garden) | `docs/storico/36-isolati-vari.md` (§5.47) |
| **redo the geography** of Busan or Jeju, add a named place, a road, a bridge | `docs/storico/30-busan-e-jeju.md` (§5.41) |
| **furnish** a park, a field, a pier or a pavement; add signs or a prop type | `docs/storico/28-vita-negli-isolati.md` (§5.39) |
| **tail someone**, have an object carried, send a car somewhere | `docs/storico/22-atto-i-completo.md` (§5.33) |
| **count yards**, have files read, a fixed point like "Jo after M6", the Act II calls | `docs/storico/29-atto-ii-m5-m6-r2.md` (§5.40) |
| **a walkable cell or yard**, get arrested on purpose, **tail on foot** through a crowd, put another room behind a real door | `docs/storico/31-atto-ii-m7-m8-r3.md` (§5.42) |
| **a passenger who talks while you drive**, the fog, a boat race with patrol boats, cargo dropping on the shore | `docs/storico/32-atto-iii-m9-m10.md` (§5.43) |
| **an encounter without a mission** in an invented interior, a fixed point that acts on its own, **counting the chances on Dulchae** | `docs/storico/35-sedie-arancioni.md` (§5.46) |
| **a sea crossing** with a time jump, **allies** that fight beside you, a ghost save slot, a story-driven Kkachi silence, **grey hatching** on the map | `docs/storico/45-atto-iii-m11-r4-m12.md` (§5.56) |
| a **choice panel** with a timer, **end credits** as a game mode over the running city, a synthesized song, a return to free roam after the epilogue | `docs/storico/46-finali.md` (§5.57) |
| measure how much a frame costs per system, or add a mode that takes over the whole frame | `docs/storico/34-engine-e-prestazioni.md` (§5.45) |
| **graphics rework**: generate an asset with Picsart, cut it out, hook it to a sprite, the style guide | [`docs/rework-grafico.md`](docs/rework-grafico.md) |
| **audio rework**: generate a sound with ElevenLabs, prepare it, hook it to a bed or a hit, stages A1-A6 | [`docs/rework-audio.md`](docs/rework-audio.md) |
| know what the game looks like on screen, system by system, without opening the code | [`docs/il-gioco-oggi.md`](docs/il-gioco-oggi.md) |
| **touch how the police reach the player** (A* on the graph, staggered recalculation) or **the guards of your yard** (escort, defence) | `docs/storico/33-polizia-e-guardie.md` (§5.44) |
| **write a Kkachi line**, or touch the radio and the `91.45` | `docs/storico/21-kkachi.md` (§5.32) |
| verify headless, use `probe.mjs`, the scenes or the skills | [`docs/strumenti.md`](docs/strumenti.md) |
| understand *why* an existing part is built the way it is | [`docs/storico/`](docs/storico/) |

## `§` references — which file holds what

The documents keep their original numbering, so every `(§5.10)` scattered through the text and
the comments is still valid: it resolves here.

| § | File |
| --- | --- |
| §1 Context | below |
| §1 Startup · §7 Constraints and conventions | `CLAUDE.md` |
| §1 Quick verification | `docs/verifica.md` |
| §2 File map · §3 Concepts | `docs/architettura.md` |
| §4 Pitfalls · §4bis | `docs/trappole.md` |
| §5.1–5.3 Urban layout and relief | `docs/storico/01-urbanistica-e-rilievo.md` |
| §5.4–5.7 Phase 2 (combat, police, arsenal) | `docs/storico/02-fase-2-combattimento-polizia-arsenale.md` |
| §5.8–5.9 Shops, interiors, map | `docs/storico/03-fase-3-negozi-interni-mappa.md` |
| §5.10 Traffic | `docs/storico/04-traffico.md` |
| §5.11 Day-night and weather | `docs/storico/05-fase-3-giorno-notte-e-meteo.md` |
| §5.12 Round of leftovers | `docs/storico/06-giro-di-arretrati.md` |
| §5.13–5.14 Audio and radio | `docs/storico/07-audio-e-radio.md` |
| §5.15–5.17 Saving, arrest, bodywork damage | `docs/storico/08-salvataggio-arresto-lamiera.md` |
| §5.18–5.20 Menus, music, autosave | `docs/storico/09-menu-musica-autosave.md` |
| §5.21 Second round of leftovers | `docs/storico/10-secondo-giro-di-arretrati.md` |
| §5.22 Regions and metro | `docs/storico/11-regioni-e-metro.md` |
| §5.23 Dedicated geographies and a physical metro | `docs/storico/12-geografie-dedicate-e-metro-fisica.md` |
| §5.24 Clear roads, a living metro and borders | `docs/storico/13-strade-metro-confini.md` |
| §5.25 A single map of Korea | `docs/storico/14-mappa-unica-corea.md` |
| §5.26 NPC life | `docs/storico/15-vita-degli-npc.md` |
| §5.27 Campaign framework | `docs/storico/16-impianto-della-campagna.md` |
| §5.28 Panels, pixel art and the opening cutscene | `docs/storico/17-pannelli-e-cutscene.md` |
| §5.29 Mission framework, M1, M2 and the 병원 | `docs/storico/18-missioni-m1-m2.md` |
| §5.30 The route on the map | `docs/storico/19-itinerario-sulla-carta.md` |
| §5.31 Persistent yards | `docs/storico/20-cortili-persistenti.md` |
| §5.32 까치 on the `91.45` | `docs/storico/21-kkachi.md` |
| §5.33 Act I complete: M3, M4, R1, tailing and files | `docs/storico/22-atto-i-completo.md` |
| §5.34 Overtaking: lane by upcoming turn | `docs/storico/23-sorpasso.md` |
| §5.35 Arrest in the squad car | `docs/storico/24-arresto-in-volante.md` |
| §5.36 The street reacts: sirens, horns, crossings | `docs/storico/25-la-strada-reagisce.md` |
| §5.37 Sound direction for panels: `bed` and `sfx` | `docs/storico/26-regia-sonora.md` |
| §5.38 Map seams: spikes, road heads, dark band, world edges | `docs/storico/27-cuciture-della-mappa.md` |
| §5.39 Life in the blocks: parks and fields, street furniture, signs, piers | `docs/storico/28-vita-negli-isolati.md` |
| §5.40 Act II, first half: M5, M6, R2, three 까치 calls, Jo after M6 | `docs/storico/29-atto-ii-m5-m6-r2.md` |
| §5.41 The shape of Busan and Jeju: masked coasts, roads from tracings, Act III places | `docs/storico/30-busan-e-jeju.md` |
| §5.42 Act II, second half: M7, M8, R3, five 까치 calls, the clerk after M8 | `docs/storico/31-atto-ii-m7-m8-r3.md` |
| §5.43 Act III, first part: M9, M10, the passenger, the fog, the patrol boats | `docs/storico/32-atto-iii-m9-m10.md` |
| §5.44 Police and guards: squad cars with A*, guards of your yard who escort you | `docs/storico/33-polizia-e-guardie.md` |
| §5.45 Engine and performance: `costo.scene`, four savings, modes that take over the frame | `docs/storico/34-engine-e-prestazioni.md` |
| §5.46 The orange chairs, Chun-sik after M9, the tally on Dulchae, calls 17 and 18 | `docs/storico/35-sedie-arancioni.md` |
| §5.47 Varied blocks: wide spans, neighbourhood grain, offsets, compound blocks | `docs/storico/36-isolati-vari.md` |
| §5.48 Relief you can feel: Han bridges with ramps, shading, retaining walls, two hills | `docs/storico/37-rilievo.md` |
| §5.49 The curving Gyeongbu: oblique edges, shape nodes, turns by angle | `docs/storico/38-gyeongbu-curva.md` |
| §5.50 Driver temperaments and motorcycle gangs | `docs/storico/39-temperamenti-e-bande.md` |
| §5.51 Street encounters: talking, robbing, bag snatching, broken-down cars | `docs/storico/40-incontri.md` |
| §5.52 The countryside between the cities: biomes, villages, minor roads, gradients, hanok | `docs/storico/41-campagna.md` |
| §5.53 The overpass: Route 1 over the Gyeongbu, height per entity | `docs/storico/42-cavalcavia.md` |
| §5.54 Layered landmarks and metro entrances on the pavement | `docs/storico/43-landmark-e-metro.md` |
| §5.55 The tiled map: sharp minimap and map, navigator waypoints, avatar | `docs/storico/44-carta-a-tasselli.md` |
| §5.56 Act III to the tower: M11, R4, M12, calls 19-24, appraised districts | `docs/storico/45-atto-iii-m11-r4-m12.md` |
| §5.57 The endings: the choice, A/B/C, the credits, 2세대 | `docs/storico/46-finali.md` |
| §6 Backlog | `docs/backlog.md` |
| §8 Parameters | `docs/parametri.md` |
| §9 Tools (`.claude/`) | `docs/strumenti.md` |

---

## 1. Context on one page

A top-down 2.5D action web game set in Seoul, in the style of *GTA: Chinatown Wars*.
Pure Canvas 2D, native ES modules, **zero dependencies, no build step**. All graphics
(sprites, façades, terrain, map) are generated by code at runtime; the **graphics
rework** (stages R0-R5, all done, [`docs/rework-grafico.md`](docs/rework-grafico.md)) lays PNGs generated
with Picsart in `assets/` over them, always with the procedural version underneath as a fallback.
In parallel the **audio rework** ([`docs/rework-audio.md`](docs/rework-audio.md)) does the same
with sounds generated by ElevenLabs: all stages are done, A1-A6 (vehicles, ambience, weapons,
people, interface, panels); the metro and the music are still to be decided. Done: R0, R1, R3,
R4, R4b, R4c (PR #32); R5 (pedestrians and protagonist entirely from PNGs), R3b (weapons,
pickups, GTA VI-style HUD, logo) and R2 (the 16 panel characters and the call portraits), PR #34:
the method is at the end of that document.

Status: Phases 1, 1.5 and 2 complete; of Phase 3, done are shops and interiors, the map,
day-night, audio, radio, saving, menus and music, the three regions on the single map of Korea,
NPC life, the campaign framework and **two and a half acts**: M1-M10 with R1, R2, R3
(§5.28-5.43) and the Busan encounter (§5.46). M11, R4 and M12 followed (§5.56), then the choice, the three endings and the credits (§5.57): **Phase 3 is closed**.
~57,000 lines in 106 modules; 60 fps with ~44 vehicles and ~93 active pedestrians, even under a
burst of SMG fire. Where a frame's time goes is told by `costo.scene` (§5.45); full-screen
overlays still can't be measured honestly headless (§5.11).

**What the game looks like on screen**, system by system, is in [`docs/il-gioco-oggi.md`](docs/il-gioco-oggi.md).

---

## How to keep these documents in order

When you close a stage:

1. **History** → a new file `docs/storico/NN-name.md` with the `### 5.N` section you would have
   added here, and a line in the reference table above. Don't rewrite the files of past stages:
   they are an archive, and their value is that nobody rereads them.
2. **Pitfalls** → a line in `docs/trappole.md` for every bug that took a diagnosis.
3. **Parameters** → a line in `docs/parametri.md` for every new constant to tune.
4. **Architecture** → update `docs/architettura.md` only if you changed a *mechanism*
   (a new module, a new invariant), not for every feature.
5. **Backlog** → remove what you did, add what came up.
6. **Here** → update "Last update" and the 📌 box, and add the stage's paragraph to
   `docs/il-gioco-oggi.md`, not here. If this file grows past ~140 lines, what you added belongs in `docs/`.

General rule: every fact lives in **one** place only. If you feel like copying it, put a
reference there instead — that is what the `§` numbering is for.
