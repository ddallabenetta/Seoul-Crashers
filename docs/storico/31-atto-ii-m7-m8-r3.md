# Act II, second half: M7, M8, R3 and the missing calls

> §5.42 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The script: [`docs/storia/04-atto-2.md`](../storia/04-atto-2.md). The first half: [§5.40](29-atto-ii-m5-m6-r2.md).

### 5.42 — Stage T8 of the rework (second half of F): the cell, the crowd and the nine drives

Act II is closed. This stage brings **M7** ('Six Hours': getting arrested on purpose), **M8** ('The Face in the Crowd':
tailing on foot through the crowd, and the second twist), the link **R3** ('The Nine Drives'), the **five 까치 calls**
that were missing (9, 10, 13, 15, 16) and the **clerk's** “visit that changes” after M8. As for the first half,
whatever applies to more than one mission lives in the engine and whatever knows the plot lives under `src/story/`:
**no new state in the save** (format `v6`, no migration step). Everything the three missions remember is in the
notebook (`missions.state`), in the facts (`flags`: `cella`, `dulchae`, `sorella`, `commesso`, `dischi`, `atto2`) and
in `stats.metro`, which `stats` already carries whole.

---

## 1. M7: six hours, and a cell you can walk around in

M7 **writes nothing of what an arrest does**: the squad-car sequence (§5.35) is the usual one, and it ends in
`game.bustPlayer()` as always — bail, arsenal, six hours, `busted` event. What the engine couldn't do was **hand the
event to whoever is waiting for it**: `MissionSystem.attach` always re-entered the phase, and now `phase.busted(ctx)`,
if the phase defines it, takes it instead of the re-entry. It's the only hook that was needed, and it's generic
(`busted(ctx) { ctx.next(); }`).

**The cell is an invented shop front.** Seoul's police stations are a point on the pavement, not a building, so the
mission places in front of that point a shop front that isn't in `city.shops` (`id: 'm7-cella'`, `biz: ['jail']`) and
enters it with `shops.enter(shop, game, { silent: true })`. `jail` and `yard` are two new rows of `BUSINESSES`
(`where: 'story'`: no row of `DISTRICT_MIX` picks them, so generation doesn't shift by a single `rng` call), with two
`LAYOUTS` (`cells`, `yard`) and five new pieces of furniture (`grate`, `cot`, `crate`, `drum`, `cam`). Two cells side
by side at the top, a corridor below with the guard's desk: **the bars are solid**, so you can't get out of the cell
and the engine needs no lock. The left one is yours; **Byeon** (an interior actor, `kind: 'worker'`, with his helmet)
is in the right one.

**The silence** is what the script asks for (“no radio, no music, no mission HUD”): the floor plan has no
`radio: true`, 까치 doesn't speak inside a building (rule 1), the door chime is skipped (`opts.silent`), the mission
box disappears (`quiet: true` on the phase, read by `hud.drawMission`) and **the clock is stopped**
(`dayCycle.paused`) the whole time. The six hours have already passed in `bustPlayer`; at the end the mission takes the
clock straight to **06:10** (`waitUntil`) and, after the closing scene, to nine (panel 6 says so).

### Five choices the script doesn't make

- **The arrest happens in the evening, between 20:00 and midnight.** `10-continuita.md` fixes **06:10** (release) and
  **06:40** (Byeon's death): with `bustPlayer`'s six hours this only holds if you get caught in that window. Before
  it, the phase waits for the evening as M6 waits for 14:00 (`ctx.waitUntil`); after midnight it's “No more arrests
  tonight. Tomorrow evening.” and you start again from the next evening (`ctx.goto('sera')`). Ha-eun sends her only
  line — “You have four hours left.” (or three, or two: the number is the real time) — after 45 seconds of being free.
  **Failure** doesn't exist, as per the script: dying resumes the same phase.
- **The police station is the one nearest to where you're caught** (`bustPlayer`), and the blip goes to the Myeongdong
  one, the most central: 종로 isn't a Seoul district. The cell is the same wherever you are.
- **“Here you demolish without a crane” is Byeon's, not Ryu's.** The script gives call 9 to Ryu in M6, but Ryu doesn't
  say it in any line of M6; rule 3 requires the original to **exist**, and a site foreman who refuses to talk is the
  right place for it. The `// origine:` of `a2-campagna` says so.
- **Kkachi doesn't “disappear” after M7.** The script has him say it (“for the last time before disappearing”), but
  calls 13, 15 and 16 all belong to Act II: “disappearing” here is about *where he lives* (not inside a building), not
  three missions of silence. Panel 2 is split into two panels (the second with the hiss slightly higher, `bed 0.045`:
  the swallowed syllable), because five lines don't fit under one face.
- **The car is where they caught you.** The “walk back to the car, at dawn” is the walk out of the gate (130 px), and
  the closing scene starts there. No blip on the car: it isn't a mission's job to know where it is.

Six panels (`m7-1…m7-6`): the entrance with the four squad cars parked, 까치's two panels, the yard at dawn with the
envelope of belongings (and inside it **the watch**), the black saloon from the gate with **its right hand in its
pocket**, the phone with the news and the narrator doing the maths (06:10, 06:40).

## 2. M8: into the crowd, and then into a yard

**Tailing on foot.** `core/tail.js` no longer requires a vehicle: if the target isn't in `game.vehicles` it's on foot
(`tail.foot`), it's also lost if it dies or if streaming takes it away (`gone`), and the thresholds are passed by the
caller — here `spot: 62`, `lose: 360`. M3 and M6 haven't changed by a single line. **A pedestrian following a row of
points** (`state: 'goto'` in `entities/pedestrians.js`, with `p.goto = { path, i, loop, speed }`): it doesn't get
frightened, doesn't react to hits, and when it reaches the end it stops, leaving `goto.arrived` for whoever reads it.
**The other Jae-min** is a pedestrian with `look: 'hero'`: the same sprite as the player (`getHeroSprite`) in a new
pose, `pocket`, with his right hand in his pocket.

**I put the crowd there**: sixteen passers-by and **four thugs in black without the gang's band**, around the block
(`createPed` with the actors' rng, which doesn't shift streaming). That's what makes recognising him a choice: “a black
jacket” isn't enough. **No marker** from the moment the phase starts (`ctx.unmark()`); the blip leads to the block and
no further.

**The round and the run.** He walks clockwise around the ring of pavement of his block (`places.anelloMarciapiede`: the
four corners of the `SIDEWALK * 0.78` band and the door projected onto its side). After 36 seconds of tailing **and**
when the door is less than 520 px away, or as soon as he sees you (`tailSpotted`), he notices: the tail switches off,
he runs (86 px/s, against Jae-min's sprint of 126) along the same band to the doorway, and the wanted level rises to
two stars. The police radio gives **his name: yours** — it's the moment the story and the wanted system become the
same thing. Whoever stays more than 470 px away for more than 6.5 seconds loses him, and the phase starts again
(`cerca`, with another Dulchae), as in M3 and M6.

**The dead-end yard.** The city has no alleys to get lost in at Myeongdong: floor plans with a reachable yard number
twelve in the whole of Seoul (`b.alleys`), and none is there. The door of a **Myeongdong 분식** opens onto the yard
**for the duration of the mission**: `shops.stageShop(id, alt)` says that behind *that* door there's another floor plan
(same sign, same `id`, cache under a key of its own), `unstage` restores the real one. The yard has four walls, crates
and drums, **a camera in each corner** (with a blinking LED) and no back exit (`building: null`). Dulchae is an
interior actor at the far end, facing the door; when the player comes in, the eight-panel sequence starts after 1.3 s,
and at the end of the panels Dulchae leaves (it's `undefine`, and the floor loses him). You leave by the same door with
the stars waiting outside.

### Choices the script doesn't make

- **On foot, and that's all.** The script sends the chase across the rooftops, then into a car, then into the metro
  (“if the player is slow”). Here you run through the streets of the block: rooftops don't exist, the car is another
  mission and with stars on you the turnstiles stay shut (`metro.enterStation`).
- **There's no choice to shoot.** `10-continuita.md` counts the dead-end yard among the three chances to kill Dulchae:
  here it's a sequence of panels, and that decision is left to the endings (stage H).
- **The 피시방 is opened by the story** (`shops.hold`): at eleven in the morning it never opens, and you wait for
  opening time as in M6. The script says **third floor**, and `findShop` now has a floor preference (`level`); but in
  Hongdae there isn't one on the third (those on the third are in Myeongdong and Gangnam), and **the neighbourhood
  beats the floor**: it's on the second, and the phase hint gives the real floor.
- **“Myeongdong” is what the HUD says.** Generation's `shop.district` labels and `districtAt` don't match at the edges
  (the first door found was, for the HUD, in Hongdae): `findShop` has a new option, `visible`, which asks for the
  district **as the player reads it**.
- **The opening message** is the script's — an unknown number, which knows what you ate.
- **Absolute dates.** The nine frames run from 9 October 2014 to 22 July 2026, including 14 September 2025 (M6's
  countersignature) and 9 May 2024 (Busan): the three Mi-rae names are also the three LAX stamps in panel 3. The
  registration number is masked (`920***-1******`), because real documents mask it.

Fourteen panels (`m8-1…m8-14`; six opening, eight closing): Mi-rae's line over three panels and Dulchae's over three,
because neither fits under one face. Three new things in the pixel cast (`pixelkit.CAST`): **Mi-rae** (long hair and
a straight fringe, the narrowest head in the cast; the hair clip and cyan headphones), **Dulchae** (the same head as
Jae-min, the same bomber jacket, and a new `figure` option, `pocket`, that puts that hand in the pocket) and the
**headphones**, drawn by the panel because they sit on the body.

## 3. R3: tonight, drives on

A travel phase (the blip, and **you wait for the night** as in M6: 23:00), entering the 피시방 and the panels. The link
has **five** panels, not three: Mi-rae's long answer about the nature of 까치 is split in two (the monitor with the
waveform is the subject, and the text was eating it), and the three lines that “matter” — *whose voice it is* — have a
panel of their own. The last one is the `91.45` dial, still, for **five seconds** (`hold`), with the usual hiss. **The
act is over**: R3 raises `dischi` and `atto2` and leaves nothing in progress.

## 4. 까치: Act II's eight are all here

Like the others, each one comes out **only with the radio on**, and an interrupted call is lost for good
(`atto-2.scene` checks this with call 16 both ways).

| Call | Triggers | Origin |
| --- | --- | --- |
| `a2-campagna` (9) | driving in the 경기도 district or outside any city, **M7 finished** | Byeon, M7 — **moved** from Ryu (see above) |
| `a2-volo` (10) | in flight (`airborne`), **R1 finished** | none; **the answer is empty**, and it's the first time |
| `a2-metro` (13) | approaching a Seoul metro staircase by car, **never been down before**, M7 finished | Kkachi, M7 |
| `a2-mezzanotte` (15) | ten minutes of play between midnight and five, driving and with no stars | Jo, M2 (silence as an answer) |
| `a2-funerale` (16) | driving less than 260 px from the hall of the Hongdae hospital, R1 finished | the narrator, panel 12 of the cutscene — **moved** from Chun-sik |

- **Call 13** is heard *before* going down, because on foot 까치 doesn't speak: going down counts (`stats.metro`,
  written by `metro.enterStation` and carried by the save) and after the first time it's gone. **The second half** —
  seven seconds on the platform, no answer — isn't a radio line but a Jae-min toast
  (`Jae-min: “…Kkachi?” — no answer`) sent by the `metroDwell` event, and it's recorded as `a2-metro-vuoto` among the
  calls that have played (it doesn't count for the ending: `heard` doesn't change).
- **Call 15** is the only predicate in the table with state: `pickCall` only evaluates while driving and with no
  stars, so “ten minutes” is the time across consecutive evaluations; a gap of over 20 seconds resets the count. It
  lives in a closure in `story/kkachi.js`, not in the engine.
- **Call 16**: the game has no building called 장례식장, and Korean funerals are held in the halls attached to
  hospitals — it's the district's one. **The script gives the origin to Chun-sik in R1, who never mentions those
  envelopes**: the real original is the funeral-room panel (“Condolence envelopes. Three of them. The thickest is from
  한성개발.”), and the `// origine:` says so.

## 5. The clerk, after M8

“Oh, you're the other one.” — and he adds nothing, ever. **It isn't a point to press**: the 편의점 already has its own
`E` (the price list), and a permanent visit on the same counter would have taken it away from whoever is hungry. He
speaks by himself the first time you enter the Itaewon 편의점 after M8, **only once** (`flag commesso`). The line from
before M8, “…again?”, is already in the cutscene and in M3: it isn't repeated. **Our choice.** Chun-sik after M9 comes
with M9.

## 6. The engine

- `phase.busted(ctx)` and `phase.quiet` (`core/missions.js`, `ui/hud.js`); `ctx.goto(id)` / `MissionSystem.goto` to
  jump to a phase by id (M6 had its own `torna`, which stays).
- `tail.begin` accepts a pedestrian (`tail.foot`).
- `state: 'goto'` and `p.look` (`pedestrians`, `scene.drawPed`, `actors`); `getHeroSprite(..., 'pocket')`.
- `shops.stageShop` / `unstage`, `enter(shop, game, { silent })`, and the non-numeric cache keys that `snapshot`
  skips.
- `jail` and `yard` in `world/interiors.js` and the five pieces of furniture in `render/interiorscene.js`.
- `places.findShop` has two options (`level`, `visible`) and `places.anelloMarciapiede`.
- `pixelkit.CAST` gains `mirae` and `dulchae`; `figure` gains the `pocket` option.
- Two events on the bus: `metroEnter` and `metroDwell`.

## 7. What this stage found on screen, and not in the source

- **`put()` silently discards whatever touches a piece of furniture already placed.** The partition between the two
  cells vanished: it was touching the bars at the front, and on screen there was only one cell. Now the partition is
  placed first and stops two pixels short.
- **`shop.district` isn't the district the player reads.** The first “Myeongdong door” was in Hongdae: the generation
  label and `districtAt` diverge at the edges.
- **A small black window at the bottom of a panel is a dead panel.** The window of the M7 saloon was at first a dark
  rectangle with a skin-coloured block: the wrist in the pocket only reads if the sleeve comes from the shoulder, the
  glass is light and the pocket is a slit.
- **A panel with three long lines has no face.** Mi-rae and Dulchae ended up behind the box: the panels are split, and
  the figures are made smaller and higher (top at 0.2).
- **`actors.restore` clears `d.ped` even for those born during the load.** Byeon, defined by the phase while
  `missions.restore` re-enters, has his pedestrian on the floor but `actors.get('byeon')` says `null`: the dialogue
  point doesn't depend on it, but a test has to look at `floor.people`.
- **Resuming during the cell and after an arrest in M8.** Both resume the same phase, and `stageShop` sets itself back
  up (`shops.restore` empties `stage`, the phase sets it again).

## How to test it

```bash
node .claude/tools/probe.mjs --seconds 1 --quiet \
  --shot-dir /tmp/atto2 --script .claude/tools/scenes/atto-2.scene \
  --eval "Object.entries(window.__OUT).filter(([k,v]) => v===false).map(([k])=>k)"
```

`[]` means everything is fine. **287 entries**: besides those of the first half, the whole of M7 (the evening
appointment, the **real** arrest — handcuffs, squad car, `busted` —, the cell with Byeon, the save **inside the cell**,
dawn, the closing scene at nine), the whole of M8 (the tail on foot **lost, spotted and successful**, the run, the yard
behind the door, resuming after a death **and after an arrest**, the save outside the door, the door going back to
what it was), the clerk, R3, **no mission left hanging on the move to Act III** and the five calls with the radio on
and off. `window.__LOG` is the sequence of phases. With `--shot-dir` it photographs sixteen played moments
(`m7-1-cella`, `m7-2-byeon`, `m7-3-alba`, `r3-0-notte`, `m8-0-pcbang`, `m8-1-pedina`, `m8-2-fuga`, `m8-3-cortile`,
`m8-4-cortile-vuoto` and those of the first half). The panels are viewed with `cutscene-sheet.scene` and
`cutscene-panel.scene` (`window.__SCENA = 'm7' | 'm8' | 'r3'`), the two new characters with `cast-sheet.scene`
(`window.__CAST = ['mirae', 'dulchae']`) and the hiss with `cutscene-audio.scene` (new section 4: M7-2 rms 0.0048, M7-3
0.0070, R3 from 0.0035 to 0.0063, against 0.0023 for silence and a maximum peak of 0.025). `kkachi.scene` counts
sixteen calls (eight + eight).

## What this stage leaves behind

- **Act III**: M9 (Chun-sik orders food for one and speaks in the past tense: his “visit that changes” is there), M10,
  M11, M12, R4, the eight Act III calls and the endings. Dulchae's thread continues: the three chances to kill him
  (`10-continuita.md`) are in the endings, and the count for the dead-end yard isn't kept anywhere.
- **A scripted alarm with squad cars outside in M6** and **something that reads `proroga`** (M5): Act II's script
  doesn't ask for them, and they remain two lines of dialogue and an hour's work if needed.
- **A tower you really go up** and **the roof** as a third way in (§5.40): unchanged.
- **Dulchae by day in the crowd after M8**: the actor doesn't exist outside the mission. If Act III wants his face on
  the street, `look: 'hero'` and `state: 'goto'` are already there.

## Relies on

Missions and phases framework (§5.29) · yards (§5.31) · 까치 (§5.32) · tailing (§5.33) · squad-car arrest, which ends
in `busted` (§5.35) · panel sound direction (§5.37) · Act II, first half (§5.40) · shops, floors and interiors (§5.8) ·
clock and weather (§5.11).
