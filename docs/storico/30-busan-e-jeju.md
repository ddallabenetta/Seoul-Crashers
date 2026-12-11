# The shape of Busan and Jeju

> §5.41 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.41 — Stage T9d of the rework: two cities that are no longer Seoul on another coast

A measured audit had found Jeju to be a rectangle with rounded corners on a uniform grid (95 blocks out of 226
with no buildings), Busan a chessboard with the coast to the west and empty countryside to the east, and the
seven districts **cloned** from Seoul with the same colours and the same shops. **Seoul and the `new
Rng(20260730)` rng were not touched**: a hash of buildings, props, shops, garages, yards, blocks, nodes,
hospitals, stops and landmarks *inside Seoul* is identical before and after (`stats` and the locations of
missions M1–M4 included). Busan and Jeju have their own seeds and were rewritten from scratch.

## The new mechanism (three modules, no dependencies)

- **`world/coastmask.js`** — the coast is a set of *polygons* (land, bays, islets) rasterised into an 8 px mask
  (`createMask`, `paint`, `blobPoly`, midpoint `roughen`). `isWater` becomes a memory read; `shoreDist` (16 px
  chamfer) says how far a land point is from the sea. `contour` casts rays from a pivot and gives a curve
  parallel to the shore.
- **`world/netgen.js`** — the road network is born from **paths** (polylines with axis-aligned sides), not from a
  grid with `on[]`: `buildNetwork` derives lines, graph (`roadgraph.graphFromParts`, extracted from
  `buildRoadGraph`), junctions and markings. `staircase` follows a curve with hysteresis (long legs where it's
  straight, steps ≥ `thr` where it runs diagonally: **never below the sum of the half-carriageways**).
  `carveBlocks` cuts the blocks out of the **free space** (a grid compressed onto the road edges, passes at
  decreasing step for the shoreline): no block in the water or on a road, by construction. Lines carry their
  own `marks`; `korea.buildLaneMarks` leaves them alone.
- **`world/regionkit.js`** — a single implementation of buildings, urban/park/field/port blocks, shop fronts,
  garages, hospitals, gangs, stops and landmarks (before there were two diverging copies). What changes between
  regions lives in the **districts**: palette, shop `mix`, `signWords`, `lotScale`/`gapScale`.

## Jeju

An island of 7200×4800 (it was 5400²): a long ellipse with a rugged coast, the Seongsan headland and four
islets. **Hallasan** is a cone (elevation 300, craters and 14 parasitic *oreum*) with no road above the high
ground. **일주도로**: a stepped ring ~400–700 px from the shore, straight where it crosses Jeju-si (north, with a
seafront and a port with three piers and cranes) and Seogwipo (south); the **airport** sits between the coast
and the ring (760 px runway, apron, heliport, terminal on the road). An inner ring around the cone, country
roads bridging between two stretches, six villages (Aewol…), the headland road (a dead end with a cap). Tangerine
fields with **basalt walls** (`stonewall` in `blockdecor`), sand or basalt beaches (`ground.drawRegionalWater`
colours the land within 120 px of the water, `shoreKind`), a `stone` façade style. It's still an island: 0 nodes
reachable from Seoul.

## Busan

A wedge pointing south-east (6400×5600): the Nakdong estuary to the west, the port with Yeongdo island (bridge),
Suyeong Bay with the **Gwangan Bridge**, the Marine City peninsula, Haeundae beach to the east. Eight mountains
(Geumjeongsan, Hwangnyeongsan, Jangsan…) break up the chessboard; the main roads are staircases following the
valley floor (Gyeongbu → Dongnae → Seomyeon → Nampo axis), the neighbourhood grids have a closed perimeter (no
dead ends). **Terraces**: in the `TERRACES` zones the elevation rises in steps (`makeElevation`), so buildings on
the slopes sit at different heights. A western sea front with five piers (two container, ferries, Jagalchi,
Nampo). **Seams with the world**: `busan.SEAM` fixes where the western and eastern sea meet the edge; in
`korea.makeGeography` the south and east coasts are blended (south of Busan it's all sea, the Gyeongbu enters from
the north at local x 3700, a 144-wide arterial).

**A bridge is a bridge (second pass).** The Act III script (“Under the 광안대교 bridge”) asks for boats
*underneath* and cars *on top*. `bridgeDecks` (busan.js) derives from the spans crossing the water the **decks**
(`city.bridges`, not `isWater`: cars don't sink) and the **pylons** (`city.pylons`, 28 px squares at both edges,
one every ~260 px of span longer than 120). `city.underDeck(x,y)` is true on the sea under a deck outside the
pylons; `korea.isNavigable` = `isWater || underDeck` and is what `vehicle.resolveMarine` and `life.js`'s
navigation read. The pylons are solid **only** for boats (a corridor between one and the next). The drawing is in
`ground.js` (deck, kerbs, pylons, no shoreline on the edges) and in `scene.drawUnderDeck`: a boat whose centre is
under a deck is drawn *first* and then the ground is repainted, clipped to the bridge's rectangle, so the deck
covers it and the cars on the bridge stay on top. Checked with a boat entering from the north and leaving from the
south at x 13820 and a saloon driven by the player from one bank to the other at 330 px/s without sinking.

## Density and Seomyeon (second pass)

Busan 757 buildings and 200 shops (before the rework 741 and 140; first pass 450/90), Jeju 411 and 131 (377/129;
first pass 150/40). More grids (`GRIDS`: oncheon, gimhae, daeyeon), narrower plots, **rows of buildings in the
heart of large blocks** (`fillUrban` with `inner`), inhabited suburbs in Jeju (`SUBURBS`), more filled villages,
`shopScale` for shops. **Seomyeon**: cells of 380–480 px (3×2 blocks instead of 5×4), buildings from 70 to 230 px;
the forecourt (`PLAZA`) follows the central block. Busan has 129 nodes (it had 163): fewer junctions, and all
reachable.

## Identity

Palette, shop mix (new premises `hoe` 횟집, `heuk` 흑돼지, `cafe`, `gukbap` 돼지국밥, which don't appear in Seoul's
mixes), sign words and `lotScale` per district, in `busan.js` and `jeju.js`. `traffic.js` and `pedestrians.js` read
the mix **of the region's district** (identical for Seoul).

## Act III: the places in Busan

`story/places.js` → `findBusan(game, chiave)` (and `findShop`/`findTurf` accept `area:'busan'`). Nothing is
searched for: the places **exist** as `city.landmarks` with a fixed id, always in the same spot. `ingresso`
(`busan-checkpoint`, M9 roadblock) · `piazzale` (`seomyeon-square`, M9) · `mercato` (`jagalchi-market`, M10) ·
`moli` (`nampo-piers`) · `officina` (`sasang-workshop`, Ko Eun-bi) · `baia` (`busan-bay`) · `ponte`
(`gwangan-bridge`) · `traghetti` (`busan-ferry-terminal`, M11 and the optional encounter) · `container` ·
`spiaggia`. The result has `approach`, the nearest road node (landmarks with a building have their centre in a
solid). `regioni-census.scene` checks them: dry, outside solids, reachable by driving from Seoul.

## Seams redone (T9a/T9b on the new shape)

- **Caps**: `accorciaStrade` regenerates them (Busan 2, Jeju 1; only intended dead ends).
- **Hedges**: Seoul stays on the rectangle; Busan and Jeju have `korea.siepi`, computed where an urban block borders
  a field or open land (`calcolaSiepi`).
- **blocklife** runs on the new blocks (`theme` forces the type: the Seomyeon forecourt; Jeju fields with walls).
- A save with the player in the water where there used to be land brings them back to the nearest stop.

## Check

`korea-census` (Busan 163/163 nodes reachable, Jeju 0, all invariants at 0), `regioni-census` (new, all `[]`),
`impianto-campagna`/`missioni-run`/`atto-1` with no `false`, `walkers-census`, traffic in Busan (`window.__AREA`),
`life-census`, Seoul hash identical.

## Traps born here

- `staircase` with `thr` below 2×(width/2) overlaps the tarmac; forced blends (`force`) create small steps: choose
  heights close to the natural ones.
- An arterial road crossing a grid diagonally ruins it: the free path must **attach to a grid line** (`exactEnd`)
  and cross it straight.
- A landmark near the shore must be reserved **before** `carveBlocks`; afterwards, `regions.reindex` throws
  “Landmark sulla carreggiata” (landmark on the carriageway).
- Blocks smaller than ~70 px are strips with no doors: `minSize 72`.
