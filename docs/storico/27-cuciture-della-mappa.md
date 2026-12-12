# The map's seams

> §5.38 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.38 — Stage T9a of the rework: where the city ends, the map must end well

An on-screen audit (26 points plus six close-ups) found six families of wrong seams between the three
cities, the countryside and the edge of the world. None is a logic bug: all were visible only by looking.
**Seoul's grid and the main rng were not touched**: `game.city.stats`, the dead ends (25, same coordinates)
and a hash of buildings, props, shops, nodes, blocks and territories inside Seoul are identical before and
after.

## What was there and what was done

- **70 ghost stubs** (`korea.accorciaStrade`). Seoul's and Busan's lines ran to the edge of their own map
  (100..7100), but the graph stops at the last junction: 138–172 px of tarmac remained without markings and
  not drivable, ending in bare earth. A pass after `finishGraph` and before `roadIndex` trims every end,
  **without rng**: if the node has an edge going outwards it isn't touched (the expressway connection); if
  it's a dead end the tarmac stops `TESTATA_LUNGHEZZA` (44 px) beyond the node; if it's a junction with a
  stub beyond it, it's cut at the edge of the junction.
- **Dead-end caps** (`korea.testate`, drawn in `ground.drawTestata`): a New Jersey barrier with reflectors
  and a yellow-and-black chevron band. For streets that already stopped at the node (Busan, Jeju) an apron is
  also painted up to the barrier, **without** lengthening the segment (lengthening it would have made
  buildings disappear in `regions.reindex`). **For T9c**: if a street becomes a provincial road,
  `rimuoviTestata(city, nodo)` removes that node's cap (then `ground.invalidateRect`) and the segment must be
  lengthened by hand.
- **Riverside access points** (`korea.accessiFiume`, `ground.drawAccessoFiume`): 18 stubs ended on the Han
  embankment without a bridge (citygen brings them “up to the embankment” on purpose). Now they're a small
  paved square with bollards, without markings: not drivable, and it shows.
- **Dark band around Seoul**. Two causes. (1) `drawGroundBase` interpolated four corners per tile: the
  gradient from the districts' dark ground to the green was a tile wide and started from a straight line.
  Now `drawGroundField` samples a continuous field of the distance from the edge (17×17 per tile, samples on
  the edges like the hillshade) with a ramp that starts `GROUND_RIM` px **inside** the city, where the blocks
  end. (2) On the east side the **hillshade** saturated: `korea.elevationAt` blended the elevation with a
  zero-derivative smoothstep (a sudden plateau after a 0.09 px/px descent → a light stripe at x=7200 and a
  dark wall). Now the elevation continues with the edge's slope (`EDGE_BLEND` 1300) and
  `reliefAttenuation` damps the relief near the edge. `drawCountryside` thins out the patches over
  `GROUND_BLEND*0.8`.
- **Revision after the first delivery.** (a) The grey band at the edge wasn't just colour: it was Seoul's
  bare earth, 250 px of “forecourt”. Now the ground becomes full lawn 130 px inside the border (`GROUND_RIM`
  260), the countryside soils are lighter (`#4d5d33` and the like in `countryDistricts`, only
  Busan/Jeju/corridor: Seoul's palette doesn't change) and along the city edge there's a painted **hedge**
  (`ground.drawSiepi`), which skips roads, blocks and water. The relief near the edge drops to 10%
  (`RELIEF_EDGE_MIN`). (b) Cars off the road: whoever turns round at the end of a dead end **overshoots** the
  node by ~100 px (76-wide street) or ~160 (arterial), measured; the first version cut the tarmac at 44 px
  and cars ended up on the grass. Now the tarmac covers the turn (`w + TESTATA_LUNGHEZZA`) and the barrier
  comes after it; the same overshoot already existed before, hidden by the stub. (c) The countryside fields
  are staggered within the cell (at a fixed step they made a chessboard) and `fillOutside` fills a single
  `Path2D` (the overlapping rectangles with alpha drew a grid of dark lines). (d) The sea beyond the
  northern limit uses the same gradient as Seoul, so the rectangle of a different tint is gone.
- **Seam in the water at the mouth of the Han**: `drawRegionalWater` also excluded Seoul from the land/water
  comparison, so the edge of the rectangle was a fake shore (the vertical line of foam). Now the shoreline is
  decided on the whole mask and only skipped inside Seoul; the river's colour fades into the sea's over
  `BLEND_FOCE` (260 px) and the bank goes from quay to sand.
- **Expressway link**: at the exit from Seoul there's no junction, but the markings broke off for ~160 px
  (junction padding). The exit line now starts from `exit.y - w/2` and its markings line up with Seoul's.
  The audit's “double white vs yellow” was just the antialiasing at 0.45× of two 2 px lines; the 132/144
  width in Busan produces no visible step (the corner overshoots flush), so it wasn't changed.
- **Edges of the world** (added to the scope). The map stopped one tile beyond the limit: the camera showed a
  black rectangle to the west, east and south. `getTile` now draws up to 8 tiles beyond; the sea beyond the
  limit is the real one (`isWater` extends with the edge values: `korea.isWater` clamps out-of-world
  coordinates), without the tint step of `fillOutside`, which now only darkens land. The physical limit
  (`isBoundary`, 64 px) is marked by **buoys** at sea, as it already was by the dashed line in the woods.
  The western sea's gradient starts from a fixed x (`SEA_X0`): before, it restarted on every tile and the sea
  read as a chequerboard. The camera doesn't stop before the edge: it's no longer needed, because beyond the
  edge there's always something believable.

## Check

`korea-census` (invariants at 0, `segnaleticaSenzaAsfalto` included), `impianto-campagna` `[]`,
`missioni-run` and `atto-1` with no `false`, dead ends 25 → 25, traffic in two pairs of simultaneous runs
within the noise. Before/after screenshots of C01–C04, C08, C15, C18, C20 and of the edges (B01–B14).
