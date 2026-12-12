# Phase 3 — time passes: day-night cycle and weather

> §5.11 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.11 Phase 3, third stage — time passes

Seoul has a clock, four weather conditions and shops that close. It all comes from a single module,
`world/daycycle.js`, which is the single source of truth on what time it is and what the weather is: scene, HUD,
shops, police and traffic read from there and keep no state of their own.

The design choices made here — changing them is cheap, and every place is pointed out:

- **A full day lasts 24 real minutes**, that is one clock minute per second (`DAY_SECONDS`). It's GTA III's scale,
  and it's the compromise that holds: any slower and you never see night in a session, any faster and the sky
  flickers. You start at 8:24 in the morning.
- **The clock is the only system that runs inside a shop too.** Everything else is stopped by design (§5.8), but a
  clock that stops is a clock the player stops believing in, and staying under cover waiting for daylight has to be
  able to work.
- **Light is a full-screen veil, not an engine** (§3). The alternative — lighting the ground tiles — would mean
  throwing away the cache every clock minute: it was discarded before trying it, and that's no loss, because this
  game's parallax has no normals for real light to fall on.
- **The sky colour is a table, not a formula** (`KEYS`). The deep blue of night, the violet of dawn and the orange
  of sunset are choices: in a table you change them by looking at the game, in a sine wave you change them by
  redoing the maths. A full cycle can be read with `daylight-sweep.scene` (§9).
- **Shadows turn with the sun, the relief doesn't** (§3). Long, grazing shadows at dawn and sunset, short at noon,
  almost none at night; the ground's hillshade stays still because it's a reading of the relief and not the time of
  day. It's the same deliberate choice as the “ground drawn in plan”.
- **Windows light up.** Every façade has a second texture layer (`facades.facadeLights`) drawn in `lighter` with the
  evening's intensity: warm yellow for houses, cold white for offices, entire floors for the glass skyscrapers, the
  crown of N Seoul Tower, and the countryside greenhouses that become lanterns at night. Without it, a building at
  night is a black silhouette.
- **Four weather conditions, chained together** (§3): clear · cloudy · rain · thunderstorm. They last from 2 to 22
  game hours, and the transition takes 25 s.
- **You feel the rain at the wheel.** Lateral grip −17% and braking −14% on the wet, and the tarmac **dries slowly**
  after it has stopped (the reflections and reduced grip linger for a while). The numbers are deliberately modest:
  civilian traffic brakes at distances tuned for the dry (§5.10) and doesn't know it's raining — doubling the
  braking distance would put back on the street the rear-end collisions that cost a whole session. Measured, below:
  it doesn't put them back.
- **At night and in the rain the police see less far** (`police.visionScale`, up to −26% in the dark and −20% in a
  thunderstorm, cumulative). It's what gives the cycle a *gameplay* meaning: shaking off a chase at night in the
  rain really is easier. The helicopter's searchlight stays absolute — it's made precisely for seeing at night.
- **The city fills up by time of day.** `dayCycle.trafficScale`/`pedScale` write into
  `game.trafficScale`/`pedScale`, which traffic and pedestrians already read: rush hour in the evening (×1.15), the
  dead of night deserted (×0.34 traffic, ×0.2 pedestrians), and in the rain pavements empty much more than the
  roads (−55% against −18%).
- **Umbrellas.** In a top-down view a passer-by in the rain *is* an umbrella: 62% of pedestrians have one, decided
  at spawn and not when it starts raining (seeing them all appear at once would give away that they're an effect).
  Police officers, hostiles, the guards of a territory and anyone panicking don't have theirs open.
- **Premises have opening hours.** 편의점 and 병원 twenty-four hours (the latter is also the wake-up point after
  death: closing it would close the game), shops by day, 술집 · 노래방 · 피시방 · 당구장 in the evening and at night.
  Outside opening hours the door doesn't open and the sign says when it reopens. **The door follows the building,
  not the shop**: the staircase is shared, so if the ground floor is closed but there's an open 당구장 upstairs you
  can still go in, and the closed floor is crossed dark and empty — a door that won't open without even a lock to
  look at is an invisible wall, a dark room explains itself.
- **A closed shop has no till and no price list.** Without that, a 총포상 at three in the morning would be free cash
  with nobody to defend it.
- **The lit threshold has three states**, not two: open · closed but with something open upstairs (half intensity)
  · all closed (off). A lowered shutter must be visible from as far away as a lit sign, or at night you cross half
  of Seoul for nothing.
- **The minimap is tinted, the full map half tinted.** An open map has to be read, and there's no scene around it
  to give the context of the time.

**What it costs, measured.** Instrumenting the loop, per frame:

| | clear noon | night + thunderstorm |
| --- | --- | --- |
| `scene.render` | 2.25 ms | 2.99 ms |
| `hud.draw` | 0.40 ms | 0.45 ms |
| `update` | 1.61 ms | 2.29 ms |
| **JS per frame** | **4.3 ms** | **5.8 ms** |

That is, the worst case costs **1.5 ms more JS**, and `scene.render` stays below what `main` measures on the same
tree (3.0 ms). ⚠️ **Wall-clock time, however, in a container, goes from 23 to 32 ms per frame**, and those ~8 ms
aren't ours: they're headless Chromium's software rasteriser paying for the full-screen fills in
`multiply`/`lighter`/`overlay` and all the `lighter` blending of headlights, halos and windows. **On a real GPU those
passes are essentially free, but in this environment it can't be checked**: if someone has a screen, the first
thing to check is `F3` at night in a thunderstorm. If it really did cost, there's only one lever — merging the
veils, today there are up to three full-screen `fillRect`s in `drawLight`.

**The rain's toll on traffic, measured.** With `traffic-census.scene` (§9), 170 s over five areas, clock stopped at
8:24. Be careful to read the right column: **the thunderstorm alone removes 18% of vehicles** (`trafficScale`), so
the honest comparison is the third column, where the number of cars was brought back by hand to the clear-weather
figure.

| | clear | thunderstorm | thunderstorm, **same traffic** |
| --- | --- | --- | --- |
| vehicles tracked | 188 | 149 | 172 |
| collisions per minute | 32.1 | 31.9 | **41.6** |
| of which rear-end | 4 | 4 | 5 |
| of which side-on at junctions | 39 | 37 | 51 |
| median flow (px/min) | 3,818 | 4,402 | 4,390 |

In plain terms: **on the wet, traffic touches 30% more, but doesn't rear-end.** The extra collisions are side-on and
head-on, i.e. cars sliding on bends — which is exactly what a car with less grip should do. The defect closed in
§5.10 (the safety distance) doesn't reopen, because braking is almost intact (−14%) and the car-following law wasn't
touched.

**Tried and discarded, two.** *(1)* **Making the AI slow down on bends when it rains** (`driveAI`, turning target ×
0.78): −12% collisions, but **−22% median flow** and *more* rear-end collisions, because a line slowing down on a
bend gets hit by whoever is behind. By §5.10's criteria — flow counts more than the collision count, and rear-end
collisions are the real defect — it's a bad deal. *(2)* **Lowering wet grip** from 0.17 to 0.11: measured 44.1
collisions/min, i.e. *worse* than the highest value. It isn't a paradox, it's this scene's noise: any change to
driving shifts the trajectories and changes the scenario, and HANDOFF has said so since §5.10 — “a 10% difference
means nothing”. Between two values indistinguishable by measurement you keep the one that feels better at the wheel,
and that's 0.17.

**What wasn't done, and why.** No snow or fog: the first would need accumulation on the ground (i.e. touching the
tiles, i.e. the cache), the second in a top-down view only removes information. No seasons. Opening hours don't
change a venue's *content*: a 술집 at nine in the evening has the same people as one at two in the morning.
