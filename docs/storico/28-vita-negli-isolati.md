# Life in the blocks

> §5.39 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.39 — Stage T9b of the rework: parks, fields, pavements and piers stop all being the same

The map audit had measured the problem: a park had 14–18 props of 1.5–4.5 types (trees, a path, a few cones), all
identical; Jeju and Busan had 95 and 30 `park`/`rural` blocks with no building; Busan had 9 prop types against
Seoul's 21 and 0.29 signs per building against 1.11; Seoul's docks were sheds without a single written word. This
stage adds **life** without changing the shape of anything.

**The constraint that governs everything.** Seoul's grid isn't touched and the main rng (`new Rng(20260730)`)
doesn't consume a single extra number. So everything runs in **one trailing pass**, `vitaNegliIsolati(city)` in
`src/world/blocklife.js`, called by `regions.createRegion` **after** `reindex` (metro entrances, parking bays and
shops are already in place) and with its own rngs: **one per block**, derived from the position (`blockRng`), not
from the order of visit. Before/after identical: `stats.blocks/nodes/edges`, hash of `shops`, `garages`, `turfs`,
stops, metro entrances, hospitals, blocks, nodes and `traffic.parkingSpots` (90). Only `buildings` and `props`
change, and the pass leaves `stats.base` with the old values and `stats.vita` with what it added.

**Reusable.** No function knows about a region: they work on any block of any `city`. What depends on the region is
a table of weights (`RURAL_THEMES`) and the sign words (`REGION_WORDS`). When T9d redoes Busan and Jeju and T9c
populates the countryside, it's enough that their blocks have `type`, `fields` and `yards` as today.

#### What it does

- **Parks** (`type: 'park'`): each block chooses a type compatible with its size — a pond with banks and water
  lilies, a basketball or football pitch with lines and a fence, a 정자 on a forecourt, a playground (swing,
  slide, seesaw) with a sandpit and fence, an open-air market (tarpaulin stalls facing each other, 평상 tables and
  parasols), urban allotments, a forecourt with benches and planters, and the usual wood (with bushes and
  boulders) as a fallback. The choice is weighted and **discourages the neighbours' type** within 900 px: two
  adjacent parks aren't the same.
- **Countryside** (`type: 'rural'`, per plot of `block.fields`): orchard (tangerines in Jeju, pears and persimmons
  elsewhere), 비닐하우스 greenhouses, a farmhouse with a yard, stubble with 곤포 bales, fenced pasture with
  troughs, rice paddies with seedlings in rows. Each block has a dominant theme (weights per region) and a share
  of different plots.
- **Piers** (`dock`, `port`): signs on warehouses that had none (port words), striped bands in front of the doors,
  **gantry cranes** on the side facing the water (`harborcrane`, never `crane`: M4 looks for the `crane` nearest
  the pier and moving it would move the mission), containers stacked in the gaps of the original grid (some
  crosswise), forklifts, trolleys, a mobile crane, pallets and crates.
- **Street furniture** along the edges of the blocks: hydrants, bins, benches, bus stops, vending machines, kiosks
  with a hangul sign, post boxes, bike racks, planters, barriers. Seoul is the reference: furniture density per
  1,000 px of pavement is measured (`furnitureDensity`) and the other regions get furniture in proportion to their
  shortfall. Seoul gets none.
- **Signs** (`addSigns`): the same idea, on the number of signs per building; a building on the street carries up
  to two, one in the yard one. Seoul's words plus the region's (돼지국밥, 밀면, 횟집 in Busan; 흑돼지, 감귤, 해녀 in
  Jeju).

#### Where things live

- **Flat paint** (ponds, fields, forecourts, allotments, fences, rice paddies, stripes): `block.decor`, drawn by
  `src/render/blockdecor.js` **inside the ground tile** (a single hook in `ground.js`). Per-frame cost: zero. If a
  block has `decor` the park's generic path isn't drawn (the type draws it).
- **New props** in `src/render/sprites.js` (`getPropSprite`): `stall`, `parasol`, `pavilion`, `swing`, `slide`,
  `seesaw`, `hoop`, `goal`, `bush`, `rock`, `hay`, `orchard`, `forklift`, `trolley`, `bikerack`, `planter`,
  `mailbox`, `bedplat`, `trough`, `harborcrane`, `mobilecrane`. Looked at enlarged with `sprite.mjs`. The pass's
  props carry `life: true`.
- **New buildings** (greenhouses, farmhouses, containers): `ctx.addBuilding`, with `elev` computed and inserted
  into the indices; they have `edges: []`, so they never become shops.

#### What the pass respects (and how)

`makeCtx` builds a grid of **forbidden zones**: shop doors (40 px), metro entrances (+44) and arrival points, bus
stops, garages, hospitals, landmarks, plane and boat stands, pedestrian crossings, stairs, **every possible
position of the parking bays** (the same formula as `traffic.collectParkingSpots`, without the 60% probability) and
the **centre** (56%) of every gang yard: that's where you clear and stay six seconds (§5.31), on the margins
furniture can go. Beyond that: no water, no carriageway (`rectIntersectsRoad`), no overlap with existing buildings
and props. The indices (`propGrid`, `solidGrid`) are rebuilt at the end (`rebuildIndices`) because the pass also
**removes** props: the trees under a type and the Jeju yards' air-conditioning units that ended up in the middle
of the fields.

The new **solid** props are few and small (stalls in a park market, bales, silos, kiosks and vending machines): on
the pavement the new furniture is almost all non-solid, because the pedestrian lane is at `SIDEWALK × 0.78` from the
edge and a solid prop with a radius of 12 blocks it.

#### Measurements (before → after)

The same harness as the audit, on the starting code and on the new one, same coordinates (M01 Jeju interior, M02
Jeju south, M03/M04/M14 Busan east and north-east, M05 Seoul's west docks, M12 Jeju east).

| Region | Prop types | Props | Signs / building |
| --- | --- | --- | --- |
| Seoul | 21 → **37** | 1,987 → 2,422 | 1.13 → 1.07 |
| Busan | 9 → **35** | 1,456 → 2,214 | 0.29 → **0.62** |
| Jeju | 15 → **33** | 1,376 → 1,390 | 0.99 → 0.96 |

Signs per building in Seoul and Jeju drop very slightly because the pass adds buildings (greenhouses, farmhouses,
containers) and puts no signs on them; the absolute number of signs goes up. Seoul total: `buildings` 1,958 →
2,126, `props` 4,847 → 6,054 across the whole of Korea; **blocks, nodes, edges, shops (509), garages, yards, stops,
metro entrances, hospitals and bays (90) identical**.

Cost: no new per-frame cost (the flat paint is in the tile). Median of `scene.render` in JS, camera still at zoom 1,
two runs each: Hongdae 2.2–2.5 → 2.2–2.9 ms; Seoul docks 1.2 → 1.6–1.8; Seoul parks 0.8 → 1.2–1.6; Busan east
2.0–2.3 → 2.2–2.4; Jeju 0.9–1.0 → 0.9–1.6. The cost is that of the extra props in the field of view (docks 88 →
138). The fps measured by eye with `requestAnimationFrame` swing between 15 and 60 on this shared machine, before
and after in the same way: they say nothing. Checks: `korea-census` unchanged (Jeju 0 reachable),
`impianto-campagna`, `missioni-run` and `atto-1` `[]`, `walkers-census` with no stuck pedestrians (`piantati: 0`;
`dentroLamiera` 147 before, 146 after: it's the defect that was already there, see backlog), side-by-side traffic
census within the noise (a single pair: collisions/min 25 and 33, median flow 3,793 and 3,240).

#### Traps born here

- **The grid's `queryRect` returns the cells' candidates, not only what overlaps**: a check “is there a building in
  this rectangle?” has to be redone by hand on the result (`ctx.hasSolid`). The first pass had made me believe
  Jeju's rural blocks were already full of buildings.
- **Jeju's `rural` blocks carry solid `ac_unit`s from the yards** (`decorateYards`): counting them as “there's
  already something” skipped two thirds of the fields. In the fields they're removed.
- **A `turf` can cover a pier's whole forecourt** (the port of Incheon): if the forbidden zone is the entire yard,
  the pier gets nothing. The centre is forbidden instead.
- **The number of signs per building can't go above a threshold with only one sign per façade**: Busan has only 364
  buildings out of 815 with a side on the street, almost all already with a sign. Getting close to Seoul needs the
  second sign and the ones on the yard buildings.
