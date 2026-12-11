# The curving Gyeongbu

> §5.49 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.25](14-mappa-unica-corea.md) (the single map and the expressway in three straights) and [§5.48](37-rilievo.md).

### 5.49 — Stage 3 of the more varied map: the first curved road

Until now every road in the game was an axis (`vLines`/`hLines`), and the Gyeongbu was three straights
joined at right angles. Now it's a smooth polyline: it leaves Seoul heading straight south, turns east
with a sweeping bend, makes three wide loops through the rice paddies and comes down into Busan with a
second sweeping bend.

- **Route** (`korea.addExpressway`): a control polygon with elbows, smoothed with Chaikin (5 passes) and
  resampled into chords of `CURVE_STEP` (120 px). The elbows become sweeping bends; the intermediate
  vertices, alternated by ±1.6·`CURVE_WAVE`, become the loops (actual amplitude ±250 px). No `rng`: Seoul
  doesn't move.
- **Graph**: each chord is an edge with `curve: true`; the intermediate nodes are `shape: true`, shape
  points rather than junctions (no traffic light, `hWidth`/`vWidth` at 0). `edge.axis` stays, chosen from
  the prevailing direction, for whoever still reads it.
- **Traffic**: `turnOf` classifies the turn **by angle** (a dot product > 0.7 is straight on), not by
  axis; on the orthogonal grid the result is identical. On `shape` nodes the junction half-width is zero
  and no junction logic runs (`boxBlocked`, reservation). Police roadblocks and spike strips skip the
  chords (`e.curve`): they belong where the road is straight.
- **Drawing**: `korea.curves` is a list of polylines with a width; `ground.js` lays tarmac (a thick
  stroke, round joins, the same grain) and road markings (parallel lines, `offsetPts`), and the minimap
  traces them in `maptexture.js`.
- **Lookups**: `roadIndex` receives each chord with its bounding box plus the segment; `isOnRoad` answers
  on the distance from the segment, `roadclearance` uses the box (conservative).
- **Whoever looked for the Gyeongbu at a fixed y** now asks `expressway.yAt(x)`: M9 (fog, restart,
  convoy, phase cuts), Kkachi (`sullaGyeongbu`), the service areas (on the flattest stretch near 0.3 and
  0.68) and the `atto-3` and `korea-census` scenes.

Measured: 60 cars passed over the chords in 60 s, none off the tarmac, 3 stopped samples out of 909.
`atto-3`, `kkachi`, `korea-census` (zero walls, zero road in the water), `regioni-census` and `itinerario`
pass.

**Left out: the flyover.** A grade-separated junction needs two edges that cross without a node, at
different heights: the graph has no levels, and collisions, `senseAhead` and pedestrians assume that two
things at the same point touch. It's engine work, not map work; so far the bridges over the Han from
§5.48 are the game's only “above and below”.

To make another curved road: a polyline in `korea.curves` (or `city.curves`) with `pts`, `width`,
`arterial`, and a chain of `curve` edges with `shape` nodes, as in `addExpressway`.
