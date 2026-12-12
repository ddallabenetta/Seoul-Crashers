# The life of the NPCs

> §5.26 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.26 — Sky, sea, countryside, huddles and crime news

Up to §5.25 Korea was full of things and empty of *events*. The streets had traffic, the pavements had people, but
everything that happened happened because the player made it happen: the only possible shoot-out was theirs, the only
hunt was the one on their tail, the planes on the Gimpo apron were furniture and the boats at their moorings had never
left the port. The countryside, for its part, was scenery: fields, greenhouses and farmhouses with nobody in them.

This stage adds a single module — **`src/entities/life.js`** — and inside it are five things the inhabitants do on
their own.

**One module, no new entity.** It's the choice that holds up everything else: a pilot is a vehicle in `game.vehicles`
with an `ai.mode`, a robber is a pedestrian in `game.peds` in the `errand` state. Adding a second kind of inhabitant
would have meant redoing rendering, radial sorting, collisions, audio, streaming and saving — and none of the five
things below needs anything that a pedestrian or a vehicle can't already do.

#### The sky and the sea have someone on board

`traffic.driveAI` has a new line at the top: if the vehicle has an `ai.mode`, its driving is written by `life.drive`
and the physics stays the same as everyone else's. Four trades go through there — `air`, `marine`, `field`, `flee`.

**Air traffic** is two different state machines put together. The *flyover* crosses the frame at cruising altitude
(300-400 px for a fixed wing, 165-235 for a rotor) and never touches the ground: it's there to give the map a sky, it
costs one vehicle and it passes over everything. *Airport movement* exists only if there's a runway within 3,000 px,
and it's the same straight line — the runway axis — travelled in both directions: `roll` (full throttle until
`spec.rotate` is reached, then pull up), or `final` → `rollout` → `taxi`, i.e. descent along the axis, braking and
taxiing to the apron. Whoever arrives **parks and stays there**: it stops belonging to this file and becomes one of the
stationary vehicles that anybody can steal, identical to the ones placed at boot.

**Boats** have no graph to follow, because on water there isn't one. They navigate by sight, and the only nautical
chart this game has is `city.isWater`: a waypoint is accepted only if the segment leading to it is water at **eight
samples**, and ahead of the bow the shore is felt for at 130 px + half a second of speed. That number was tuned and
isn't cosmetic: with a sensor twice as long (`170 + 0.55 × v`) the boat always found the other bank of the Han — 300 px
wide — and spent its life dodging a shore it wasn't about to touch, reaching **112 px/s against a cruising 208**.

#### The countryside works and goes home

A field (`block.fields`) is a painted rectangle, not a solid: you can stand inside it, and that's all it takes to have
somebody work there. Farmhands have two new states in `pedestrians.js` — `work` and `commute` — and the clock sets the
shift: from 6 to 19 they stay in the field, moving slowly from one spot to another with long pauses, and two who stop
near each other exchange a word. At 19 they go home: `commute` takes them to the door of a farmhouse on the block, and
there they disappear — what lies behind it is a façade, and letting them in would mean one floor plan per farmhouse.

It's also the only way to make the day-night cycle *felt* outside the city, where there are no signs lighting up. In
the field there's also a **tractor**, which doesn't wander: it ploughs furrows, back and forth along the long side,
shifting by one row at each headland. A tractor driving at random around a field doesn't read as work, it reads as a
breakdown.

#### People gather and talk

A huddle spawns nobody: it takes people who were already passing by (state `walk` or `idle`, not panicking, not on
guard) and gives them a place and something to say. Only two shapes, because they're two different things: the
**circle**, in which everyone looks at the centre, and the **queue** in front of a shop window, which is the only
gathering with a front. They speak **one at a time**: two speech bubbles at once seen from above read as a drawing
error, and a conversation in which everyone talks at once isn't a conversation.

The bubble (`scene.drawBubble`) has three dots and no text. A written line would have to be read, and from a top-down
view, in the middle of traffic, nothing can be read: what's needed is to say *that* they're talking, not *what*. It
lifts off in projection like the umbrella, because it's something above the head. The sound is new and lives in
`audio.chatter`: the same throat as the scream at conversation volume — lower fundamental, a single formant, no
vibrato — and **two syllables**, because one sounds like a grunt and three are a sentence, and a sentence would want
words.

#### Robberies, gang wars and the squad car that arrives

Two crime-news events, with the same scaffolding underneath.

The **robbery** (강도) has four beats: they reach the shop window, fire a shot into the air, return to the car and
escape. The shot into the air has no line of code of its own: `weapons.shoot` already calls `game.alarm`, so the street
empties by itself — and that's also how the player understands from two blocks away that something is happening. The
squad car arrives **while they're still inside**, not afterwards: it's the only way to show the whole scene instead of
just the ending. Whoever reaches the car door gets in and disappears; the car pulls away with `ai.mode = 'flee'` and
from there it's a real chase, on the road, with the siren.

The getaway car **doesn't wait in the middle of the lane**, and that's a lesson paid for on screen: a stationary car on
a 76 px street closes it, civilian traffic brakes behind it and in twenty seconds half the neighbourhood is queuing. It
first looks for one of the bays that traffic already uses (`traffic.parkingSpots`: yards and alleys, off the
carriageway by construction — and a car waiting in the alley behind the shop is also the right scene), and only failing
that does it fall back on a boulevard, where three lanes stay free.

The **gang war** (전쟁) doesn't create a place: it uses a turf that was already there (`city.turfs`) with its men
inside, and sends a handful from a rival gang in from **one side only** — two small groups converging from opposite
points read as a spawn, not as a raid. The guards don't become the player's enemies: they change target for the length
of the shoot-out and whoever is left standing goes back to their patrol round. After twelve seconds of gunfire the
squad car arrives, and from that moment both sides are in trouble.

**A single state for whoever has a task.** `errand` knows nothing about robberies: it asks `life.order` where to go and
at what speed, exactly as `duty` asks `police.copBehavior`. The four trades (robber, raider, defender, beat officer)
all live in there, and `pedestrians.js` doesn't know they exist. Three side rules are what keep a shoot-out between
NPCs standing, and each one comes from a way in which it fell apart by itself:

- whoever is in `errand` **doesn't panic** — neither at gunfire (`alarm` skips them, as it skips the uniform) nor at
  passing traffic. Without that, a robbery beside a boulevard ended before it began, broken up by a car rather than by
  the police;
- whoever is hit by another NPC **doesn't run**: they turn their gun on whoever hit them (`p.aggro`, written by
  `pedestrians.hurt`). Without that, the first bullet turned the event into people running;
- the player remains a special case: if you shoot a thug, the old rule applies and he turns hostile **towards you**.

**The events' police aren't the player's police.** `PoliceSystem` works on a single target — you — and widening it to
N targets would have brought back into play wanted level, siege, arrest, stingers and sirens. The neighbourhood squad
cars live in a separate list (`life.units`) and reuse only what is already generic: `police.followRoads` and
`police.snapToRoad`, which know nothing about targets. Officers who get out are pedestrians **with `cop = true`** —
blue ring, no panic at cars, and if you shoot them you're the one who ends up on headquarters' records — but in the
`errand` state and not `duty`, so they never go through `copBehavior`. Whoever is wounded below 45% health isn't
finished off: they're handcuffed.

The only line of `audio.js` that knows about them is the siren: `updatePolice` also goes over `game.life.units`, or a
chase that doesn't involve the player would be silent.

#### Update order

`life.update` runs **after `police.update` and before `traffic.update`**, for the same reason the police run there: it
writes throttle and steering for the vehicles it drives, and traffic integrates their physics. It also runs behind the
title menu — a plane going over and a huddle on the corner are half of what you see from there. And it goes through
`clearWorld`: it holds references to vehicles and pedestrians that are about to disappear, and a surviving event would
keep giving orders to ghosts.

#### Measurements

`.claude/tools/scenes/life-census.scene` sets the five things up one after another, each in a place where it can
really happen. On the current world:

| | |
| --- | --- |
| maximum altitude reached by a piloted aircraft | 397 px |
| flight phases observed | `roll, cruise, final, rollout, taxi` |
| boats under way · average speed · samples stuck | 3 · 150-220 px/s · 0-1 of 180 |
| farmhands in the fields at 10 · tractors | 8 · 1 |
| farmhands still in the fields at 20 | **0** (all gone home) |
| huddles · members of the largest · samples with someone talking | 2 · 6 · 66 of 70 |
| robbery: phases gone through | `arrive > rob > escape [> chase]` |
| six robberies in a row: squad cars arrived · reached the getaway car | 6 of 6 · 5 of 6 |
| distance between the getaway car and the shop window | 231-325 px |
| gang war: fallen · squad cars arrived | 3-4 of 6 · 1 (2 runs out of 2) |
| civilian cars stuck for over 6 s, **without** events in progress | 7.65 on average · 16 at worst |
| the same **with** events in progress | 8.53 on average · 13 at worst |
| fps with everything on | 58-60 (45 headless, as without) |

The two rows about stuck cars answer the only question that could have made this stage end badly: **a directed scene
must not close a road.** The difference between the two scenarios is within the noise of normal traffic — and before
the fix to the getaway car it wasn't at all.

Three figures aren't to be interpreted, they're invariants: a piloted aircraft **must** leave the ground, a robbery
**must** reach at least `escape`, and a gang war in which nobody falls isn't a war. A robbery reaching `chase`, on the
other hand, isn't required: if the robber stays down or the squad car wrecks his car, the escape doesn't start — and
that's a legitimate ending, not a defect.

The census also found **the worst bug of this stage, and it was the only thing that found it**: `life.foes` built the
list of enemies as “everyone except mine”, and in a robbery — where one's own group *is* `ev.crew` — a robber found
his accomplice among the targets, and with a one-man crew, himself. In the source it reads as correct: the missing line
is the one that matters. Now the list is written by role, and `pickFoe` discards itself just in case.

Three numbers were **moved because of a measurement**, and they're the three points where this stage was wrong by eye
and right in the source: the boats' shore feeler (§ above), the police call in a gang war — at twelve seconds the
squad car always set off after it was all over, **zero squad cars in three runs** — and the engagement range of a
fleeing robber, which at 380 px kept him duelling with the officer from one end of the street to the other instead of
running to the car: a full minute of shots and nobody down.
