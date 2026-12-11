# The street reacts: sirens, horns, crossings

> §5.36 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.36 — Stage T2 of the rework: whoever is on the street notices who's coming

Up to §5.34 traffic drove as if the city were empty of events: a squad car with its siren on stayed at 60 px/s
behind the hatchback in front of it, a horn was just a sound, and a pedestrian crossed a 175 px arterial road with a
fixed target at 110. This stage closes the three holes and finds a fourth, the bug of passers-by inside bodywork.
**Every behaviour sits behind a switch** (`traffic.YIELD.on`, `pedestrians.PED_TUNE.react` and `.crossSmart`) that a
scene can flip at runtime to compare with and without on the same tree.

## 1. Traffic gives way to sirens

Every frame `TrafficSystem.update` gathers the squad cars with sirens **on the move** (`siren`, driven by an officer,
crew not out, not a roadblock, more than 30 px/s). Then, in `driveAI`:

- **`sirenWatch`**: a squad car within `YIELD.range` = 430 px behind and in the same direction (cosine of the angle >
  0.7), or oncoming within 70% of that distance, with less than `YIELD.band` = 60 px of lateral offset. The fact
  lasts `YIELD.hold` = 1.4 s beyond the last time it was seen (`ai.yieldT`): without that, you give way and resume
  every frame the squad car leaves the band.
- **Whoever gives way slows down** to `YIELD.slow` = 100 px/s.
- **On arterial roads** (two lanes) whoever is in the inner lane moves to the outer one if `laneProbe` says there's
  room: it's T1's sliding, and `laneLogic` takes no other decisions while the courtesy lasts.
- **On single-lane roads** there's no other lane: the car slides `YIELD.bias` = 7 px towards the kerb (`ai.bias`,
  which `wayPoint` adds to the waypoint). Seven and no more: the 76 px carriageway leaves 3 px of margin and beyond
  that you're on the pavement.
- **You don't pull out of a junction towards the squad car** (`sirenCrossing`): whoever is about to enter a junction
  with a squad car less than `nodeR` = 330 px away approaching from another road or oncoming waits at the line.
  Squad cars don't look at traffic lights, so a green protects nobody. **Courtesy has a ceiling** (`nodeHold` = 4 s,
  per junction): two squad cars in a row mustn't be able to hold a junction still forever.

## 2. The squad car gets through

Giving way isn't enough: in the inner lane of an arterial road, or in a street's only lane, the squad car still stays
behind. `PoliceSystem.followRoads` now **overtakes from the opposite lane**:

- whoever blocks it in its lane (the same 26 px band as before) triggers `oppositeClear`: the mirror lane (`-2 ·
  laneOffset`, left of the axis) must be clear for `len/2 + 170 + 0.75·v` px, with each vehicle's band narrowed by
  4 px — the obstacle being overtaken is a width away and doesn't count;
- if it's clear it moves over at 120 px/s (`ai.bias`) with a cap of 280 px/s; **if it isn't, the old brake at 60
  remains**: overtaking on the wrong side without a clear band is a head-on collision;
- while the obstacle is alongside (`beside`) the bias stays even if the band has become occupied: pulling back with
  the side of the car next to it would be worse.

## 3. Pedestrians hear

A horn is an event on the bus: `game.emit('honk', vehicle)` (from the H key in `player.js`, from braking in front of
the player on foot in `traffic.senseAhead`), and `main.js` passes it to `pedSystem.hearHonk`, which queries **the
pedestrian grid** (no loop over everyone, no O(n²)) within `PED_TUNE.hornR` = 240 px:

- whoever **is crossing**: in the second half they lengthen their stride (`hurryT`, ×2.0 instead of ×1.45 for
  1.8 s), in the first half — and with the horn close by — they go back to where they stepped off (`crossSX/SY`);
- whoever is **on the pavement** with the horn within 120 px turns towards the noise, stops for 0.45–1 s and takes
  half a step back. The timings are staggered by the pedestrian's `id` and not by the rng;
- nobody reacts twice within 2 s (`reactT`), and whoever is panicking, busy with a task or in uniform ignores it.

**Sirens** need no event: `PedestrianSystem.update` gathers every frame the same squad cars traffic sees, and a
pedestrian **on the carriageway** within `sirenR` = 320 px clears off to the nearest pavement, running; whoever is on
the pavement **doesn't start crossing** (`crossingVerdict`).

## 4. Crossings

- **Target based on the carriageway** (`planCrossing`): you walk along the side's normal to the first block beyond
  the road, and step onto its pavement. A 76 px street is ~112 px, a 144 arterial ~175: the fixed target at 110 left
  the whole second half of the city halfway across, and the pedestrian, not finding a block within 40 px, “went back
  to walking” in the middle of the lanes. Where there's no block beyond the road (the river, the edge of the map) no
  crossing happens.
- **Traffic lights** (`roadgraph.trafficRed`, `signalNear`): you only set off if the cars on the road being crossed
  have a red, and with enough red to *get to the other side* plus `greenMargin` = 1 s. Otherwise you wait
  (`crossPend`: after waiting you cross without rolling the 16% die again), but not beyond `maxWait` = 10 s and no
  more than twice — then you turn the corner as before.
- **A safety window to the sides as well** (`pathClear`): every moving vehicle within the crossing is followed for its
  whole duration, in 0.25 s steps, against the pedestrian's position along their path. The old check only looked at
  whoever was coming *head-on*, and didn't see a car passing sideways in the lane to be crossed.

## 5. The `dentroLamiera` bug

`walkers-census` should have given 0 and gave 2, 26, 46, 72, 144, 290 depending on the run: always a pedestrian inside
a **parked** car. It was found with a scene recording *who* and *for how long* (the first two pairs of runs were the
noise of isolated samples, the tail was a single pedestrian stuck for tens of seconds):

1. **Who**: the **robbers** from `life.startRobbery`, but also, more rarely, any passer-by between a wall and a parked
   van.
2. **Why they stayed**: robbers spawned ±26 px from the centre of the getaway car, i.e. *inside* the solid circle
   (22 px). `pushOutOfCars` pushed them out on the shortest side, which in a yard or alley faces a wall: stuck between
   wall and bodywork for the whole robbery.
3. **Why they didn't leave**: the anti-sticking valve (`stuckT`) measured *speed* and not *displacement*, and the speed
   against a wall or bodywork was never removed: the pedestrian was “running on the spot” at full pace and `stuckT`
   stayed at zero. The same held for walls, and for the 15 s of a robber stuck 160 px from the getaway car seen in the
   test.
4. **Why it counted as “inside” and not “touching”**: `pushOutOfCars` only got out of the most deeply overlapping
   circle, but a van's three circles overlap, and getting out of the central one leaves a pixel or two inside its
   neighbour.

The fix is four lines said in four places: robbers spawn **beside** the car (`life.besideCar`: side, then nose and
tail, discarding points inside a solid); `pushOutOfCars` gets out of **all** the circles (two passes, one circle at a
time: adding them up shoots the pedestrian away) and **removes the velocity component against the bodywork**; the
valve measures **displacement**.

## 6. Side-by-side measurement

Two trees (`origin/claude/rework-t1-sorpasso` and this one), runs **in simultaneous pairs**, three pairs, averages.
The absolute numbers depend on the machine and below 7% is noise.

| Measure | Before | After |
| --- | --- | --- |
| Squad car with siren on a stretch of arterial with 5 slow saloons (`sirene.scene`, 2 pairs) | 15.8 s, 2 arrived out of 5, 69 px/s | **3.5 s, 5 out of 5**, 180 px/s (with `YIELD.on = false` on the same tree: 15.6 s, 2 out of 5) |
| Damage to the squad car getting through | 3 | 6–10: it passes at 200+ km/h brushing the saloons, the price of overtaking |
| Crossings started with green for the cars | 29 | **0** |
| Crossings started / completed / turned back (4 areas, 18 s each) | 128 / 76 / 26 | 78 / 58 / 14: people wait for the green and turn back less |
| Pedestrians changing course at a nearby horn (share, 3 runs) | = control | turned towards the noise 3, 4, 13 against 0, 0, 1 |
| `traffic-census`: collisions/min · median flow · fps | 31 · 3,700 · 37 | 28 · 3,860 · 36 (within the noise) |
| `traffic-census`: stationary cars (3 pairs) | 11 | 19 (on the tree with everything off 21–28, with only pedestrians off 20–24, with everything on in two other runs 9 and 14: the spread between runs is 9–24 on the starting tree too, it can't be attributed to a switch) |
| `walkers-census`: `dentroLamiera` (6 runs) | 50, 0, 0, 18, 114, 204 | **0, 0, 0, 0, 0, 0** |
| `walkers-census`: pedestrians “running on the spot” (px/s > 30, moved < 10 px in 1 s) | 5.0 | **2.6** |

`walkers-census`'s `piantati` rises from 0.03 to 0.7: it isn't a worsening but a different measurement. `stuckT` now
looks at displacement (§5), and counts those who were running on the spot against a wall and didn't show up before;
the `correSulPosto` column, computed from outside and identical on every tree, says there are half as many.



## Things to know

- **`YIELD.on` switches everything off**, including squad cars overtaking from the opposite lane: a scene that wants
  the old behaviour sets it to `false` and touches nothing else. With `OVERTAKE` off arterial roads don't change lane
  and only the slowing down and the bias remain.
- **The squad car's overtaking is cautious**: with dense traffic in the other lane (the band must be clear for about
  400 px at 300 px/s) the old brake at 60 remains. It's the right compromise until squad cars can stop oncoming
  traffic, and they won't be able to until someone decides that a siren is worth a head-on collision.
- **Pedestrians react to a horn within 240 px, not by line of sight**: a wall doesn't stop it. It costs nothing and
  is heard anyway (the audio is already positional), but it's a simplification.
- **`stuckT` measures displacement**: whoever is really walking but very slowly (up a steep slope, in heavy rain)
  isn't affected, because the threshold is 28% of the desired speed *per frame*.
- **The AI's horns only fire in front of the player on foot**, so `hearHonk` receives little: the reaction shows
  mostly with the H key.
