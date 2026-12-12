# Saving, arrest and solid bodywork

> §5.15–5.17 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.15 Saving: three slots, 0.7 kB

It was the first item in §6: with money in your pocket, a purchased arsenal, a clock that moves forward and
interiors that remember, closing the page threw everything away.

**The save is small because the city is deterministic.** Roads, buildings, shop fronts, garages and territories are
born from `new Rng(20260730)` and are identical at every launch: they don't need to be in a file. Traffic and
pedestrians are pure streaming around the player, and rebuild themselves. What remains is **only what the player
has changed** — themselves, the vehicle they were driving, the clock with its weather, the wanted level, the
statistics and the few things interiors remember. Measured: **0.7 kB per slot**, and the figure doesn't grow with
the map.

The choices, all in `src/core/save.js`:

- **Three manual slots from the pause menu, no autosave.** Saving in three places of your choosing is the player's
  decision; an autosave that fires by itself while you have four stars on you is a trap. Overwriting and deleting
  need **two presses of Enter**.
- **Saving inside a shop records the shop front, not the floor plan.** An interior's coordinates are numbers of
  200–470 px that in the city all fall in the north-west corner of the map: it's the same trap as `wanted.add`
  (§4). You reload on the street, in front of the door.
- **The vehicle is saved as a description** (type, colour, HP, tyres) and on reload a new one spawns under the
  player, with `protect` written by hand because `onEnterVehicle` isn't called. Saving the list of vehicles would
  mean saving half the city to get back the car you were sitting in.
- **The wanted level is kept.** Whoever saves in the middle of a chase finds it again: it's consistent with a door
  that has never been a hiding place (§5.8).
- **Interiors stay lazy.** The save remembers for each address the emptied till and the staff knocked down;
  `shops.interiorOf` applies the memory **on the first visit after loading** (`shops.pending`), instead of
  rebuilding 369 floor plans nobody will look at. Customers killed are left out: the passing crowd is born from
  the time of day, so an index into that list would mean nothing on loading.
- **A slot with a different seed is refused.** A change to generation shifts everything downstream, and the player
  would respawn inside a wall. **If you touch `citygen`, old saves must stop loading** — that's what the check on
  `SEED` does.
- **Loading empties the world before moving the player and repopulates it afterwards.** The other way round you'd
  carry the starting point's traffic along. It costs **2.7 ms** and leaves no aftermath: 36 fps before, 37 six
  seconds after.

What *isn't* in the file, and that's fine: pickups on the ground (they reappear by themselves, and `pickups.reset()`
puts them all back in play on loading), traffic state, pedestrian positions, audio mix and radio station (which
already have their own `localStorage` key).

### 5.16 Arrest: the uniform cuffs instead of shooting

The second item in §6, postponed from stage B with a reason written in §5.5 — being busted doubles the end-of-game
flows. Here the extra flow is **just one**, and it reuses what was already there: `player.revive` confiscates the
arsenal as in hospital, `daycycle.advance` makes the hours pass like the safehouse bed, and police stations have
existed since §5.12.

**When you get handcuffed.** The uniform stops shooting and closes the distance in only two situations: you have
**your fists or a bat** in hand — shooting someone without a firearm isn't what a patrol does — or you're **nearly
down** (HP ≤ 25), and then the arrest is the short way. Above **three stars** nobody arrests any more, and SWAT never
arrests: at that point on the street there's ramming, spike strips and the helicopter, and stopping to cuff would
be a step back in the escalation. It's also what makes the arrest **the player's choice** rather than an accident:
putting the pistol away with one star is surrendering, with five it's no use.

**The timer lives on the system, not on the officer** (`police.bustT`): the condition belongs to the player, and
whether they surrender doesn't depend on which patrol is on them. 1.4 s with an officer within 46 px, and it's broken
in four ways that are all actions — moving away, getting into a car, drawing a firearm, knocking the officer down.
Contact is lost twice as fast as it's gained: two steps back must be enough.

**What it costs, and why it isn't death.** It has to cost *differently*, or you might as well die: the hospital takes
a quarter of your cash and puts you back on your feet straight away, the cell takes **a fifth** (the bail) but **six
hours**. Losing a night of Seoul is a price the game already knows how to make felt — the light changes, the weather
changes, places close — and a new one wasn't needed. The clock must be **run forward** with `advance`, not moved, or
the weather on the way out would be the one from when you went in (§4). You wake up in front of the nearest police
station, which is finally something police stations *do*; where there are none (countryside, airport) they take you
to the district hospital.

The HUD shows the bar filling up and what to do to break it: a second and a half with nothing on screen would be an
arrest out of nowhere. It sits **below the centre** and not in the top third, which is already taken by the district
sign and messages.

### 5.17 Bodywork is solid on foot too

**User report:** *“the player clips into cars and can walk on top of them”*. `player.resolveCollisions` only queried
`area.grid` — buildings, solid props and limits: vehicles had never been in it, in any phase. In a top-down view, where
a car's roof is drawn higher than the pavement, the result wasn't “I walk through it” but “I walk on top of it”, which
is worse.

- **The outline is the three circles of `collisionCircles`** (now exported from `vehicle.js`), the same ones vehicles
  use to collide with each other. Not the rectangular footprint: with that, a saloon at an angle would stick out at
  the corners.
- **Only the most deeply overlapping circle is resolved.** Adding up all three shoots the player away, and it's the
  same reason vehicle physics does it (§4).
- **Bodywork before walls.** In the reverse order, a car pinning you against a shop window would push you *into* the
  window, which of the two ways of getting stuck is the one that shows on screen.
- **Standing still it pushes, moving it runs you over**: the same collision read twice. Damage looks **only at how
  much the bodywork advances towards you**, not at the relative speed — otherwise sprinting into a parked car would
  hurt, and in a city of parked cars you bump into them all the time. Below 70 px/s (21 km/h) it just pushes; above,
  it does `(v − 70) × 0.3` damage, at most once every half second so that a car dragging you against a wall doesn't
  apply the damage sixty times a second.

Measured headless: from the centre of a saloon you're expelled at 24 px (the geometric minimum), a van at 90 km/h
takes off 58 HP, sprinting into stationary bodywork takes off 0 and you stop 52 px from the centre. Standing on a
pavement for 45 s in the middle of traffic: **no spurious damage**.

> **Pedestrians**, on the other hand, still walk through parked cars, and that's intended for now: a pedestrian
> getting stuck against a parked car while crossing would stay there forever, and the remedy (going round the
> obstacle) is steering work, not collision work. It's in §6.
