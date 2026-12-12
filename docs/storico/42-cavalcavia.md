# The flyover

> §5.53 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.49](38-gyeongbu-curva.md) (curved roads, where the flyover had been left out) and
> [§5.52](41-campagna.md) (the provincial roads).

### 5.53 — Two roads that cross without touching

§5.49 had postponed it: “the graph has no levels, and collisions, `senseAhead` and pedestrians assume that
two things at the same point touch”. The solution keeps the graph flat and puts the level on the entities.

- **The graph doesn't change.** The two roads cross without a shared node, and that's enough for traffic,
  the police A* and the route not to connect them. The edges of the upper road that pass over the ramp have
  `deck` (the flyover's id).
- **Every entity carries `level` and `lz`** (`world/overpass.js`). `level` is 0 on the ground and 1 on the
  upper road, `lz` the height it's at. You switch to 1 **only from the foot of the ramp**, entering the
  carriageway where the deck is below `STEP` (10 px); you return to 0 coming down the other foot.
  `updateLevel` computes it for vehicles (`resolveVehicleCollisions`), the player on foot
  (`resolveCollisions`) and pedestrians (after the vehicles); outside a flyover's box it resets and costs
  nothing.
- **Two things only touch at the same height**: `sameLevel` compares the `lz` values (maximum gap 16 px).
  It's used by vehicle collisions, cars against the player, a pedestrian fleeing or being run over,
  `crossingIsSafe`, and in `traffic.js` by `senseAhead` (vehicles, pedestrians, player), `laneProbe`,
  `boxBlocked` and `startRecovery`. Comparing heights rather than levels means that at the foot of the ramp,
  where `lz` is almost zero, whoever is climbing and whoever is following can still see each other.
- **What you bump into** (`levelPush`): whoever is on top has the parapets at `hw` from the centre line;
  whoever is underneath finds the ramp like an embankment (pushed out sideways) and, under the deck, the
  bridge abutments at the edge of the lower road's corridor (half the carriageway plus `PAD`, 26 px). For
  vehicles the push goes through `applyImpact` like a wall.
- **Whoever spawns on top.** A traffic car that appears on a `deck` edge, aligned with it, goes up straight
  away (`deckHint`): without that, it spawned on the ground inside the embankment and got spat out sideways.
  The player getting out of a car takes the car's height; the save records `level` (optional field: old
  slots count as 0).
- **Gradient.** Whoever is on top also feels the ramp (`deckRise`, added to the elevation field). The
  profile is straight with two parabolic blends (`EASE` 0.2): deck at `DECK_Z` 40, ramps of `RAMP` 520 px,
  maximum gradient ~9.6%. With a smoothstep and 420 ramps it reached 14% and tractors (accel 105) got stuck
  halfway up.
- **Drawing** (`render/overpassdraw.js`). The road painted on the ground skips the stretch (`curve.gaps`,
  `overpass.splitAround`, used by `ground.js` for tarmac and markings); the scene draws it as a volume in the
  same linear projection as the buildings: piers, embankment walls (over the lower road only the deck's
  band), road surface with a dark halo, markings, joints and parapets. The deck's shadow and a fixed dark band
  go into the shadow pass, under everything on the ground; whoever has `level` 1 leaves the sorted queue and
  is drawn after the decks, with the shadow on the surface and `lz` added to their projection height. The map
  stays as it was: the provincial road is drawn after the Gyeongbu and passes over it by itself.

**Where it is.** Every provincial road in `campagna.STRADE` that cuts across the Gyeongbu gets one
automatically (`campagna.cavalcavia` → `overpass.findOverpasses`, with the crossing at more than ~0.35 sine
and room for both ramps). Today there's one: the new **Route 1**, from Cheonan (west gate, new) to Jeonju
(north gate, new), which passes over the Gyeongbu at `(4979, 9163)`. Cheonan and Jeonju change layout for the
extra gates; Seoul doesn't.

Measured: a car driven over it climbs to 40 and comes down without a scratch, two underneath (in both
directions) stay at 0; side-on against the ramp you stop with your nose on the embankment; on foot the
parapets hold at 29 px from the centre line (`hw` 38 minus the radius), from the foot you climb to the top
and under the deck you stay on the ground. In 60 s of traffic near the crossing, 24 vehicles, 15 went over
and 8 under, none at the wrong level on a `deck` edge and none stopped for more than 6 s. `campagna-census`
(with the exception of the crossing under the flyover), `korea-census`, `regioni-census`, `atto-3` (66
entries), `kkachi`, `itinerario` pass; the new scene is `cavalcavia.scene`.

**Left out.** Shots and explosions ignore levels: from above you can shoot whoever passes underneath and vice
versa, which is plausible and costs nothing. No flyovers inside the cities: Seoul's grid is a lattice with a
node at every junction, and an elevated road would need node-less edges a neighbourhood long. A tall building
next to a deck would be covered by the deck (it's drawn after the sorted queue): in the countryside there are
none.

To add another: a provincial road in `STRADE` that cuts across the Gyeongbu away from the junctions. To do it
between any two roads, `findOverpasses(sopra, sotto)` wants two polylines with `pts` and `width`; then the
upper edges must be marked `deck` and the upper curve gets `gaps`, as in `campagna.cavalcavia`.
