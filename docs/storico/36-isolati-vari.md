# Varied blocks

> §5.47 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: the dynamic urban planning of [§5.1](01-urbanistica-e-rilievo.md).

### 5.47 — Stage 1 of the more varied map: blocks that are no longer square

The problem, as the user saw it: “the blocks of buildings and parks are perfectly square”. Of Seoul's 154
urban blocks, 58% had a side ratio below 1.35, and there was **one** dogleg. The stage stays within the
§5.1 model (everything is `on[]`, blocks stay rectangles): nothing downstream had to change.

Four levers, all in `citygen.js`:

- **Wide span** (`WIDE_SPAN`). In `genLines` one minor street in four gets a ×1.55–1.9 spacing. Two
  effects: blocks that are long in one direction, and the gap a dogleg needs.
- **Neighbourhood grain** (`GRAIN`). In `carveMesh` a noise field (not rng: it moves nothing downstream)
  decides, area by area, which axis is preferably switched off. Switching off the streets of one axis
  only, cells merge **in a row** and become strips instead of bigger squares. On the favoured axis the
  superblock probability rises by 0.42 × grain, and on the other it drops in proportion.
- **More doglegs** (`JOG_BOOST`). The districts' `jog` is averaged over five probes and the wide districts
  dragged it down: ×1.9 (capped at 0.85) takes them from 1 to 9.
- **Composite blocks** (`COMPOSITE`, `splitComposite`). One urban block in three of at least 230×230 is
  split into two or three rectangles **with no road in between**: one is open (garden, surface car park,
  paved square) and the others wrap round it in an L, or sit beside it as a strip. Between two pieces the
  pavements of both remain, which reads as a pedestrian passage. The garden is a normal `park` and gets
  its type from `blocklife` (§5.39); the car park is a `reachable` yard, so traffic parks cars in it; the
  square is an urban block with no buildings, with a row of trees and benches.

Result on the same seed: nearly square blocks from 58% to 27%, blocks more than three times as long as
they are wide from 6% to 17%. Dead ends only at the edge, as before.

**Traffic** (`traffic-census`, two runs per tree): collisions per minute 28/26 against 31/30, stationary
cars 32/16 against 17/16 (the noise between runs is large), median flow ~3,200 against ~3,800 px/min. The
drop in flow is probably the price of more T-junctions and shorter stretches between two doglegs: it should
be looked at again in the traffic review.

**Two defects the new map brought to the surface**, both already possible before:

- `places.anelloMarciapiede` always put the ring at `SIDEWALK × 0.78` from the edge. On a narrow block
  (here M8's 분식 ended up on a strip 68 px tall) the pavement gets thinner and the ring went through the
  façades: Dulchae got stuck and never reached the door. Now the ring follows the same `pad` as
  `fillUrbanBlock`.
- `placeTurfs` chose the yard based on the **block's** district: a huge rural block belongs to Gyeonggi
  even when its forecourt already falls in the docks, and the 철마 gang ended up outside the countryside
  (까치's call 9 didn't fire). Now the yard's district counts too, in the countryside a farmyard is enough
  (100×74, as in the city), and the car parks and squares of composite blocks aren't candidates. With this,
  Seoul's six yards all sit in their own district (before, Hongdae's 백호 were at the docks).

**Scenes**: `atto-1` looked for any parked car and here, around the spawn, there are no more bays; now it
puts one alongside, as `atto-2` already did. `itinerario` went into the nearest shop, which with the new map
is a gun shop closed at 8:30: now it picks the nearest open one. `guardie` approached the yard from 520 px
further north, which for the docks forecourt now chosen is the Han (on foot you drown), and crossed it
from one side to the other: now it arrives from the dry side, starts from the clear point nearest the
centre and walks at most 220 px each way.
