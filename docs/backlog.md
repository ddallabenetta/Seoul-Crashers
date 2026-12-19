# Backlog

> §6 of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

## 6.0 — TOP PRIORITY: the campaign stages

**This list comes before everything else in this file.** The framework is ready (§5.27: event
bus, mode table, save migrations, named characters, sealed doors, markers, multi-line text).
What's left is **content**, in this order and **one delivery at a time**. The framework
decisions are in [`storia/08-domande-aperte.md`](storia/08-domande-aperte.md) and must not be
derived from the script.

| # | Stage | What it contains | How to test it |
| --- | --- | --- | --- |
| ~~1~~ | ~~**A**~~ | ~~panel primitives + the opening cutscene~~ — **done**, §5.28 | — |
| ~~2~~ | ~~**B**~~ | ~~mission framework + M1 and M2~~, and with them **the 병원 thread** — **done**, §5.29 | — |
| ~~3~~ | ~~**C**~~ | ~~**persistent yards** (in the save, with an effect on trade)~~ — **done**, §5.31 | — |
| ~~4~~ | ~~**D**~~ | ~~Kkachi: station `91.45`, table with predicates, Act I's eight calls and the twelve service lines~~ — **done**, §5.32 | — |
| ~~5~~ | ~~**E**~~ | ~~the whole of Act I (M3, M4) + R1~~, and with them **tailing** and the **carried object** — **done**, §5.33 | — |
| ~~6~~ | ~~**F**~~ | ~~Act II (M5-M8) + R2, R3 + Act II's eight calls~~ — **done**, §5.40 (M5, M6, R2, three calls, Jo) and §5.42 (M7, M8, R3, the other five calls, the clerk) | — |
| ~~7~~ | ~~**G1**~~ | ~~M9 “Gyeongbu” and M10 “자갈치”~~, and with them **the talking passenger**, **the fog** and **the patrol boats that go round the coast** — **done**, §5.43 | `atto-3.scene` |
| ~~8~~ | ~~**G1b**~~ | ~~the optional encounter in Busan, Chun-sik after M9, the count of chances on Dulchae, calls 17 and 18~~ — **done**, §5.46 | `atto-3.scene` (at the end), `kkachi.scene` |
| 9 | **G2** | **M11** “The 04:10 ferry” (Jeju by sea: that's the only way there; **whoever has already boarded no longer finds the orange chairs**: it must be added to `possibile` in `story/terminale.js`), **R4** “The fourth save”, **M12** “한성”, and calls 19-24 (22 reads the save slots, 24 is the last journey). M12 reads `stats.deaths` for the 병원's bills and sets the `m12` flag, which starts the scene after it, already wired | `atto-3.scene` right to the end; the trip to Jeju must be driven by hand once |
| 10 | **H** | the three endings (A, B, and C with its three conditions, none of them signposted: the right question to Jo after M6, twenty calls out of twenty-four, **Dulchae never killed** in the three chances — M8, the Busan encounter, the siege of M12: the count is already there, it's §5.46's `dulchaeUcciso` flag, and M12 only has to call its actor `dulchae-assedio`), the **end credits** (with 까치's missed calls: it's the only place they appear; a mode with `frame` in `core/modes.js`, §5.45) and the scene after | a `finali.scene` that reaches the three endings from three prepared saves; and at that point Phase 3 is closed |

**How to work on these stages** (since PR #30 was closed): **one stage, one branch from `main`, one PR**. The
PR is opened when the stage begins and closed when its scenes and the regression scenes pass:
`impianto-campagna`, `missioni-run`, `kkachi`, `cortili`, `atto-1`, `atto-2`, `atto-3`, `arresto`, `guardie`,
`walkers-census`, `cutscene-run` (with `--menu`), plus `regioni-census` if you touch the geography. Two at a time
at most: with three probes in parallel `atto-1`, `arresto` and `guardie` give false `false`s (below, “Scenes that
sometimes fail”). New panels are checked with `cutscene-sheet` **and** `cutscene-panel`, because the thumbnails
deceive (`docs/trappole.md`).

**The 병원 thread is done** ([`storia/09-ospedale.md`](storia/09-ospedale.md), §5.29): it was
hooked onto B as planned, and from now on it accumulates. The death count **isn't a new
counter** — it's `stats.deaths`, which the save has carried since §5.15 — and M12 will have to
read that and nothing else. The scene after M12 is written and wired: it's only waiting for
someone to set the `m12` flag (`game.missions.setFlag('m12')`).

**What stage B (§5.29) has already got out of the way**, and which none of the remaining stages
has to deal with any more: a mission's **phases** and resuming them after a death or an arrest,
the **blip** that moves instead of accumulating, **interactive points** in the street and on a
floor (`ctx.point`, which ends up in the HUD's hints by itself), **in-scene dialogue** with the
world stopped and the city on screen (`ui/dialogue.js`), **progress in the save** with panels
already seen not shown again, named characters **inside** a building
(`actors.define({ indoor: true, … })`), the **door held open outside opening hours**
(`shops.hold`, without which every mission would depend on a shop's shutter), and the
**deterministic search for an address** (`story/places.js`: the story places nothing). Adding a
mission now is a file under `src/story/` and a line in `story/campaign.js`.

**What stage C (§5.31) has already got out of the way.** A yard **changes owner and remembers
it**: `game.turfs.claim(turf, gang, game, how)` moves the tag on the ground, the colour on both
maps, the stall's trade and who stands guard, and the `turfClaimed` event tells the bus. M5
doesn't have to write any of this — it has to **count to three** and choose how each `claim` is
reached; of its three ways, going in shooting and buying off the yard boss are already city
mechanics, and taking his work away is a phase that ends with a `claim`. The save carries it by
itself (v4, 92 bytes) and `places.findTurf` is no longer left without an objective if the player
has taken all of that gang's yards.

**What §5.30 has already got out of the way**: how you **reach** a destination. The blip is a
diamond visible on both maps, outside the minimap's clip it becomes an arrow with the distance,
and underneath runs the road to take (A* on the graph, `world/route.js`). A mission doesn't have
to do anything to get it: all it has to do is call `ctx.mark(x, y, { label })` as M1 and M2
already do — the label is the name that will appear on the map. A phase's street points that
**aren't** under the blip appear by themselves: the day a phase has two destinations, the map is
already ready and there's no need to go back to it.

**What §5.27's framework has already got out of the way**, and which none of these stages has to
deal with any more: mission triggers (the bus, `game.on('pedKilled', …)`), a new mode for a
dialogue (a line in `core/modes.js`), new state in the save (its own `snapshot()` and a step in
`MIGRATIONS`, without throwing away anyone's slots), characters who must be in one place
(`game.actors.define(...)` — Chun-sik at the 당구장 and Jo Ok-bun at the 전당포 in M1 and M2),
the blip on the map (`game.setMarker(...)`), and the sealed door at which M1 would have stopped
at point 4 of 5 (`game.shops.seal(...)`).

**What stage A left behind** (§5.28), and it applies to all the others. Panels are drawn with
`render/panelkit.js` (backgrounds, signs, rain, posters, dial) and `render/pixelkit.js` (the
characters); a panel stays **a function**, a cutscene stays **a file**. The pixel cast is there
— Jae-min, Chun-sik, the taxi driver, the clerk, Seo Dong-hyeok — with four expressions and
seven poses; adding a character is a 24×24 grid and a palette line. The **rules for writing
dialogue** (say it plainly once, the narrator translates the hangul that carries the plot, clues
are made visible and never explained) are at the top of `story/intro.js` and must be followed by
the missions' openings. **The script of the three acts has already been rewritten on those
rules**: whoever implements an opening finds the lines in their final form, with the `(note)`s
where the player needs help to *look*, and the table of already translated words at the top of
[`storia/README.md`](storia/README.md) — glossing the same word a second time is a mistake, not a
kindness.

**What stage D (§5.32) has already got out of the way.** 까치 exists, on `91.45`, and it's a
**table with predicates**: adding a call is a line in `story/kkachi.js` —
`{ id, when(game, k), lines }` — and the engine mustn't be touched. The sixteen calls of Acts II
and III (stages F and G) are therefore pure content. Also already paid for are the three Kkachi
lines that hung on an `hud.toast` (opening, M1, M2: there were three, not four — the fourth was
M1's dial panel, which was already a real panel), the count of calls heard in the save — which is
**one of the three conditions of ending C** and is now there — and the notice of the yard taken
while you were elsewhere. Whoever writes a call finds at the top of that file the rule that
matters: **every line is copied from someone else**, and the `// origin:` comment is the proof,
not a note.

**What stage D leaves behind:**
- ~~the opening's sound direction~~: **done**, §5.37 (`bed` and `sfx` fields on the panel). The
  M3 and M4 panels remain without sound, by choice;
- ~~Act I's eighth call is waiting for M3~~: **done**, §5.33 — that line now comes out, and the
  predicate wasn't touched;
- **the “visits that change”** (Jo after M6, Chun-sik after M9, the clerk after M8) are in the
  same chapter of the script but aren't radio calls: they stay with their missions' stages
  (Jo: **done**, §5.40).

**What stage E (§5.33) has already got out of the way**, and which stages F and G therefore
don't have to deal with any more — they're the two mechanics M1 and M2 had left behind, plus
three things that came up while writing the act:

- **tailing** (`core/tail.js`): two thresholds, two reservoirs, two events on the bus. M6 and M9
  switch it on with `game.tail.begin(game, vehicle, { label })` and listen to `tailLost` /
  `tailSpotted`; what failure means is up to them;
- **the carried object** (`core/carry.js`): one at a time, visible in the HUD, on death it stays
  on the ground where you were, and it's in the save (v6);
- **a story car that really arrives** (`traffic.spawnScripted` + `traffic.sendTo`): a
  destination, §5.30's A* calculated once, and at every junction the edge that leads there;
- **the appointment** (`ctx.waitUntil`): M6 starts at `14:00` and doesn't have to ask anyone to
  watch the clock go round;
- **the framing held by a scene** (`camera.holdZoom`) and **death by script** (`actors.die`),
  which is needed by anyone who has to drop a character in the middle of something else.

**What stage E leaves behind:**
- ~~**Jo answering differently after M6**~~ (the “visits that change”,
  [`storia/07-radio-kkachi.md`](storia/07-radio-kkachi.md)): **done**, §5.40 — and with it the
  mechanism (`missions.standing`, `afterRestore`) for the other two, which stay with their
  missions (Chun-sik after M9, the clerk after M8);
- **the crane can't be climbed.** It's the only thing in M4's script that couldn't be done: there
  is no walkable height, and you see the port from the crane because the camera widens. The day
  someone wants rooftops, that scene is its first customer;
- **a second object in hand together with the first**, the day a mission asks for two.

**What stage T7 (§5.40) leaves to the second half of F.** M5, M6 and R2 didn't ask anything new
of the engine beyond **fixed points** (`missions.standing`: a character who is always there and
answers differently), **a post-load hook** (`afterRestore`) and **an event** (`vehicleSold`).
What's missing for M7 and M8:

- **M7**: the interior of a police station and a walkable cell, and a mission that asks you to
  **get yourself** arrested (`busted` is there, §5.35: the cell scene is the missing piece);
- **M8**: a chase “by sight” with no marker, tailing **on foot** (`core/tail.js` wants a
  vehicle: `begin` only accepts that) and a second character with the player's sprite;
- **M6's tower** doesn't go up: the eighth and twentieth floors are the same floor, and the alarm
  has no squad car outside (§5.40, at the end). If M7 wants it, the place is the `allarme` phase
  of `story/m6.js`;
- **a roof to get in from**: M6's third way in.

**Left behind by 까치** (§5.32):
- **Missed calls aren't visible anywhere.** The count is there (`kkachi.missed`) and according to
  the script it appears **only** in the end credits, which are stage H: until then it's a number
  nobody reads.
- **The static doesn't know where you are.** It sounds the same in a tunnel, under an overpass
  and in the middle of a field. It's the same defect as the real radio (“it doesn't crackle in a
  tunnel”, below), and now there would be a bed to do it on.
- **Kkachi doesn't fall silent when someone else is speaking.** A mission dialogue pauses his
  line, but as soon as it ends he resumes from where he was: two voices at two different
  seconds is fine, real direction would have him wait a moment.

---

## 6.1 — After life in the blocks (§5.39)

- **Busan is still below Seoul for signs** (0.29 → ~0.62 per building against ~1.07): only 364
  buildings out of 815 face a street and almost all of them already had a sign. The rest will
  come from Busan's new shape (T9d): the `blocklife` pass only reads what it finds.
- **Park types are static**: nobody playing basketball, no stalls being served. Pedestrians
  don't know the playground or the market exist (`life.js` could give them a reason to go there).
- **The open countryside between the villages** (`campagna`, no `rural` block) gets no furniture: §5.52
  brought villages with vegetable gardens and biomes painted on the ground, but `blocklife` only furnishes
  blocks, and its functions work for any block with `fields`.
- **There are no animals**: the pastures have a fence and a trough, not cows.

## 6. Further backlog (already agreed with the user)

**Phase 3 — content.** Shops and interiors (§5.8), the map (§5.9), the day-night cycle (§5.11),
the two rounds of leftovers (§5.12 and §5.21), saving (§5.15), arrest (§5.16), the start menu
(§5.18), music (§5.19) and autosave (§5.20) are done; the traffic report is closed (§5.10) and so
is the one about cars you could walk through (§5.17, and since §5.21 it applies to pedestrians
too). Since §5.22-5.24 **extended Seoul, the standalone geographies of Busan and Jeju, the metro
interiors and the intercity links** are done as well: solid entrances off the lanes, passengers
and a kiosk in the stations, and refined coasts. Since §5.25 the three cities are **on the same
map**, laid out as in Korea: you reach Busan by driving on the Gyeongbu, Jeju by sea or by air.
Map, chart and saves are unified.
**The missions remain**, and they're the big job. **But the content is now there**: the full
script of the campaign — twelve missions in three acts, opening cutscene, links, endings and
twenty-four radio calls — is in [`storia/`](storia/), written and not implemented. **And the
framework has been decided**, with the user: text-only panels, a skippable cutscene, a single
blip on the active mission, failure that restarts from the last phase, one panel = one function,
persistent yards, three endings, Kkachi as a table with predicates (done, §5.32), story before
side activities. The decisions and the **eight stages** of work are in
[`storia/08-domande-aperte.md`](storia/08-domande-aperte.md); the **framework is ready** (§5.27)
and the order of the stages is that of §6.0, above. Only one question remains open: whether
missions can be replayed.

What follows is what's been left behind, in order of how much it's noticed. It's much shorter
than before: §5.12 paid off nineteen entries on this list, §5.13 closed the audio, §5.15-5.16 the
two entries that were at the top, §5.18-5.20 the three that had replaced them and §5.21 another
eleven — including the two that had come back to the top.

**The things most noticed, today:**
- ~~They don't put you in a squad car.~~ Done in §5.35 (`entities/arrest.js`). Left behind: in the ten places tried the squad car
  always arrives, but the slow cases (a distant spawn, 10-11 s) remain; there's no pixel panel of the
  moment they put you in.
- ~~Nobody overtakes.~~ Done in §5.34 (`traffic.OVERTAKE`): the lane follows the turn.

**Scenes that sometimes fail under load** (found during the rework):
- `atto-1.scene` → `gruSiSale` and `arresto.scene` → `attraversaLeFasi`/`campione9su10` each failed once
  with the machine loaded by other probes, and pass on retry (three out of three on `main` too). They wait in
  clock time, not simulation time: they should be moved to `game.loop` steps before making them a CI check.
- At the close of the rework (three probes in parallel): `gruSiSale` again, `campione9su10` (8/10, with an officer
  dying during the walk or a walk that doesn't reach the squad car: it also happens on the tree before G1,
  9/10) and once `guardie` → `poliziaNonPerPrime`. On their own they pass. `guardie.scene` has been made repeatable
  (§5.44); the other two haven't.

**Left behind by the seams** (§5.38):
- **Between Seoul's last block and the grass a strip of dark ground remains** (~150 px at zoom 1, to the south and
  east): the blending starts `GROUND_RIM` px inside the area's border, not from the edge of the last block. It must
  be anchored to the edge blocks. §5.52 extended four of those dead ends into provincial roads but didn't touch the strip.

**Left behind by the police** (§5.44):
- **Across Busan's bay the squad car still arrives later than the old greedy** (Gwangalli: ~34 s against ~27,
  with a lot of noise; Haeundae is even and Seoul is much better, 10 s against 17). The rest of the time is civilian
  traffic stopped on `netgen`'s little streets: the next thing to try is a squad car that **overtakes or pushes** a
  stopped car in front, not another weight on the A*.

**Left behind by Act III, first part** (§5.43):
- The scene teleports along the Gyeongbu: **the real drive from Seoul to Busan must be driven by hand** once,
  with Chun-sik on board, before closing the act. It's also the right place to hear whether the queue of lines
  holds up for four hundred kilometres.

**Left behind by the yards** (§5.31):
- **Your yard's guards follow you but can't be called** (§5.44): they escort and defend you inside the
  fence, but they don't leave with you and there's no command to send them somewhere.
- **Buying a yard is a price-list line, not a negotiation.** It works and it's understandable, but the
  yard boss who steps aside says nothing: that's the scene M5 will have and the city won't.
- **A yard produces no work, only an envelope.** It's the natural surface for side activities
  (deliveries, races), when they exist.

**Left behind by saving** (§5.15, §5.18, §5.20, §5.21):
- **The interiors' crowd doesn't remember the customers knocked down**: the staff do, those passing
  through don't (§5.15).
- **Whoever ran out into the street doesn't go into the save**: since §5.21 the fleeing clerk becomes
  a city pedestrian, and pedestrians are streamed — on reloading he's back at the counter even if the
  phone call had already gone out.

**Left behind by the acoustics** (§5.21):
- **The large space is missing.** `SPACES` has four entries because the 240 shop floor plans are all
  rooms (78k–117k px²): the first large interior will want a `hall`, that is the airport terminal when
  it has one.
- **The reverb doesn't know it's raining or night**: a shot in an alley in a thunderstorm sounds the
  same as a shot in the same alley in the sun.
- **The tail doesn't go through walls**: inside a shop you hear the room, but the street outside lets
  nothing through to the inside — an explosion two doors away arrives dry.
- **There are four voices and none of them speaks**: `VOICES` is only used for screaming and moaning.
  The missions will want at least a call-out.

**Left behind by the radio** (§5.14):
- **The three big Korean ones aren't there**: KBS, MBC and SBS broadcast in HLS with a token, and
  `<audio>` doesn't read HLS. The only way without libraries would be a TS→fMP4 demuxer written by
  hand on top of MSE: it's a lot of work for three stations, but they're *the* three stations.
- **No memory of what was playing**: the station is remembered (localStorage), the position isn't —
  obvious for a live broadcast, but it means every time you get in a car it starts buffering again.
- **The track title isn't shown**: Icecast servers send it in the metadata (`Icy-MetaData`), which
  can't be read from an `<audio>`. It would mean downloading the stream by hand.
- **The radio doesn't react to anything**: it doesn't turn down when the police arrive, it doesn't
  crackle in a tunnel, it doesn't switch off when the car catches fire.

**Left behind by the music** (§5.19):
- **There's no track for driving**: outside the menu and the chase the game has no music, and when
  the radio has no network it simply stays silent. A slow night track, which starts only in a car and
  only with the radio off, is the first thing to try — and the first to throw away if it gets tiring
  after ten minutes.
- **The chase doesn't know whether you're in a car or on foot**, nor whether you're fleeing or
  fighting: the layers grow with the stars and that's all.
- **There are two stings** (`go`, `busted`): the death one is missing (there's only
  `audio.playerDown`), as are a successful robbery's and everything the missions will want.
- **No music in interiors**: a 노래방 without music is a strange 노래방.

**Left behind by the audio** (§5.13):
- **The neon sign doesn't hum and the 편의점 doesn't have its jingle**: the urban background is a
  single bed and knows nothing about what's around it. A bed per lit prop would cost little (nearby
  signs are already indexed) and would give the neighbourhoods character at night.

**Left behind by the day-night cycle** (§5.11):
- **Traffic doesn't know it's raining**: it brakes at the same distances and on the wet it fishtails
  in corners (+30% side collisions). Making it slow down *in* the corner has already been tried and
  **measured as worse**. If anyone tries again, the missing piece is slowing down **before** the
  corner, that is looking at `nextChoice` one edge further ahead.
- **The sun doesn't enter into the choice of facade colours**: at sunset shadows are long but the lit
  side of a building is always the same. It costs invalidating `gradCache` at every notch of the sun,
  and it's the least noticeable thing on the whole list.
- **No snow, fog or seasons**, for the reasons in §5.11.

**Left behind by the shops** (§5.8) and interiors:
- **You can't enter or go upstairs from the back**: the service door is only an exit.
- **The crowd doesn't remember who was there**: two visits at the same hour have the same places
  but new people. Remembering them would mean a permanent list per time band, and it isn't noticed.
- **Gimpo still has no shopfront.** §5.21 guaranteed a 전당포 wherever *it was possible*; §5.23's
  expansion gave buildings and two shops to the Gyeonggi countryside too, but in Gimpo the volumes
  remain airport infrastructure without a commercial door. The `gimpo` row of `shops.MARKETS`
  (ammo 1.40!) can therefore only be read in the body shop's price until the terminal has an
  interior.

**Left behind by the police** (§5.5, §5.12, §5.16):
- **You don't walk out of the cell with something to do**: no bail to pay in advance, no choice
  between staying in and getting out at once, and police stations are still closed volumes even now
  that you respawn in front of them.
- **During a siege no roadblocks or spikes are laid**: on coming out you never find a barrier in
  front of the door. `manageObstacles` reasons on a velocity vector, and a door doesn't have one.
- **During a siege officers pass through walls** (no collisions, to save cost): for a frame you can
  see one inside a shop window before the steering puts him back in place.
- **You can't enter police stations**: there's no `police` `biz` in `interiors.js` — and now that the
  arrest wakes you up in front of one, it's more noticeable.
- **Patrol boats don't ram and don't set up water roadblocks**; there's no attack air unit other than
  the helicopter.
- **The grenade is SWAT-only and only at five stars**: no throwing from the car window.

**Left behind by the traffic** (§5.10):
- **Overtaking is done (§5.34) but cautious**: the optional one only triggers on long stretches,
  because edges are short. Since §5.50 angry drivers (15%) overtake far more readily; the others keep the
  cautious rule. 22% of cars are still in the wrong lane at the junction (queues at reds).
- **Traffic knows nothing about height**: a car going uphill slows down because of physics but
  doesn't expect it, and only opens the throttle afterwards.
- **`MAX_TRAFFIC` stays at 44, and now we know the traffic lights won't free it up.** §5.10 had
  lowered it from 54, pointing to the light cycle as the lever to raise it again; §5.12 measured it
  and the lever isn't there (shortening gives nothing, lengthening does damage). Whoever wants more
  density must find capacity elsewhere — priority between vehicles.
- **There's no priority between vehicles**: a bus (158 px) and a scooter (44 px) treat the junction
  the same way, and the first occupies it for twice as long.
- **Sirens make traffic give way and squad cars get through (§5.36), but cautiously**: the squad car
  overtakes from the opposite lane only if there's nobody for ~400 px over there, otherwise the brake
  at 60 remains. With dense oncoming traffic it doesn't get through; to get through anyway, oncoming
  drivers would need to stop (`sirenWatch` makes them slow down and move aside, not stop).
- **Traffic only gives way to squad cars with `driver === 'cop'`**: there are no ambulances or
  emergency vehicles, and a siren on the player's roof (the stolen squad car) makes nobody give way.
- **Pedestrians cross at the corners of the block, not on the zebra crossings**: `city.crosswalks`
  exists and is drawn, but `planCrossing` starts from the pavement and goes straight. Where the
  junction has crossings it would be right to use them, and it would change nothing for width or
  traffic lights.
- **The horn is heard by distance, not by line of sight**: a wall doesn't stop it (`hearHonk`,
  240 px). It costs nothing and is heard anyway, but it isn't a propagation model.
- **Pedestrians walk around stationary cars but not around each other**: since §5.21 a passer-by
  sidesteps a parked car, while two passers-by who meet interpenetrate. It's much less noticeable
  (same-sized silhouettes overlapping for an instant), but it's the same steering and would cost one
  more query per pedestrian per frame.

**Left behind by the regions, the metro and the single map** (§5.22-5.25):
- **The corridor has towns, not yet things to do.** Since §5.52 there are four towns, six villages,
  biomes and sixteen provincial roads with junctions on the Gyeongbu; toll booths are still missing. It's
  the best surface on which to put side activities (deliveries, races), and it must be decided together
  with them.
- **No sea or air link *staged*.** Jeju can really be reached by boat or by air, but there's no ferry
  leaving on a timetable or a scheduled route: you drive or fly on your own, or take the train from
  the metro.
- **The intercity metro stretch is still a functional cut.** Entrance, concourse, ticket gates,
  platform and train can be seen and walked through; after the choice, though, time advances and the
  character arrives with no fare, ticket or KTX sequence. Now, however, it's a convenience and not
  the only way, so it matters less than before.
- **A city's edge is still readable on the ground, but now it fades** (§5.38: no more per-tile bands
  or tarmac stubs; dead ends have a head). A real suburb would still want warehouses, interchanges
  and scattered houses. (§5.52 extended four dead ends into provincial roads by giving the node a second
  edge, so `accorciaStrade` doesn't cap it. T9d, done: §5.41; `accorciaStrade` regenerates the heads by
  itself.)
- **Leaving a city doesn't keep its local state.** `ShopSystem` and the interiors don't remember a
  city's emptied tills, purchases and sales when you're on the other side of the country. With a
  single map there's no longer a moment when you “leave a region”, so the defect is less visible but
  it isn't closed.
- **The lines are labels, not a graph.** The panel lets you choose any other station; it doesn't
  calculate changes, route, duration or intermediate stops. A real graph is only needed if the
  journey must become gameplay instead of quick navigation.
- **Markets and population mix reuse Seoul's canonical keys.** The names and visual identity are
  regional, but `hongdae`/`gangnam` remain the ids read by shops and traffic. Really different
  economic balancing per city requires `region:id` keys or a second level of configuration.

**Left behind by the map** (§5.9) and the explosives (§5.7):
- ~~No air or sea traffic~~ · ~~the gangs don't go to war~~ · ~~there's nobody in the
  countryside~~ — **done with §5.26**, and ~~a territory never changes owner~~ — **done with
  §5.31**. Three things remain open:
  - **robberies don't involve the player.** Passing by while one is happening is a show, not an
    opportunity: you can't rob the robber, report him or get hired. The natural surface is side
    activities;
  - **no ferry line or scheduled flight.** The piloted vehicles are traffic, not a service: they
    leave and arrive wherever, there's no timetable or route;
  - **in the countryside there's work being done but nothing to do**: side activities (deliveries,
    jumps, races) remain the best surface to put them on, and now they have extras.
- **The airport has no interiors**: terminal and hangars are closed volumes. Now two more things
  depend on it — the large acoustic space and the two `MARKETS` rows without a shopfront.
- **Fire doesn't catch on buildings**: it licks the facades and stops. Burning a building down would
  mean a state on the volumes and a way to draw it.

**Phase 3 — what remains.**
12 missions in 3 acts with **comic-strip panel** cutscenes — **written**, see [`storia/`](storia/),
and from here on the work is framework and drawing, not invention (the interiors are also the place
to set half of them: a meeting in a 노래방 needs nothing new, an appointment can have a time, and now
a gang also has a reason to talk to you); side activities (taxi, deliveries, jumps). **They're the
next big job**; the technical and polishing debts remain listed above. The missions will need five
things that are there now and weren't before — a place to start the game from (§5.18), a place to
resume it (§5.15), a defeat that isn't only death (§5.16), a music system to which you add a line to
start a track (§5.19: you touch `music.direct` and nothing else) and a way to start over without
reloading the page (§5.21: `game.newGame()`).

- **After T9d (§5.41).** (1) Bridges have pylons only at the edges of the deck and no high span: underneath, the boat is simply covered (§5.48 added a raised deck with ramps and pier heads every 120 px). (2) Density brought back above previous levels (§5.41). ~~(3) The terraced
  neighbourhoods are height only (`TERRACES`), no retaining walls~~ — done in §5.48 (painted retaining walls). (4) On Jeju a lighter vertical band
  remains in the sea (Seoul's sea gradient, already present before). (5) Two of Seoul's boats are
  aground (x≈2526, y 4120 and 4664): a pre-existing defect. (6) Busan and Jeju have no local shop state.

**Left behind by the more varied map and the countryside** (§5.48-5.53):
- **Cars can't jump over bumps**: the elevation field is too soft to lift a car off the ground; it would
  need purpose-built ramps, a gameplay choice to make with the user (§5.48).
- **Two provincial roads never meet outside a town or the Gyeongbu**, and the Gyeongbu's centre line doesn't
  break in front of its junctions (§5.52).
- **Buildings on the mountains project too tall** (`projHeight` uses the absolute elevation): it shows in
  Pyeongchang (§5.52).
- **No overpasses inside the cities**, and shots and explosions ignore levels (§5.53).
- **Gang followers don't filter between lanes** when queuing, so a busy junction can still split the gang (§5.50).
