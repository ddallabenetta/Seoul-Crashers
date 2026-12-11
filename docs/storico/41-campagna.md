# The countryside between the cities

> §5.52 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.25](14-mappa-unica-corea.md) (the single map), [§5.49](38-gyeongbu-curva.md) (curved roads).

### 5.52 — Filling the void between Seoul and Busan

Daniel: “the space linking Seoul to Busan is completely empty and lifeless: a few secondary towns or
villages, a different biome, a few secondary roads”. It all lives in `world/campagna.js`, called by
`korea.createKorea` right after the Gyeongbu and the service areas.

**Biomes** (`makeBiomes`, no `rng`). Seven continuous scores per point — elevation (`ruralElevation`),
distance from the west coast, two noises at different scales, distance from Boseong — and the highest wins:
`campi` (fields, with plastic greenhouses, 비닐하우스), `risaie` (rice paddies), `frutteti` (orchards, in
the east: the apple orchards of Andong), `foresta` (pine forest above ~95 px of elevation), `altura`
(uplands: the Taebaek ridges, rock and sparse pines), `gaetbeol` (the tidal flat along the west coast,
with channels), `te` (tea: the terraces around Boseong).
- `korea.biomeAt(x, y)` gives the biome (null inside a city), `korea.groundAt(x, y)` the ground colour,
  blended with sixth-power weights: biomes fade into each other over a couple of hundred pixels.
- `ground.drawBiomeField` lays the colour on a countryside tile with the same 17-point sampling as
  `drawGroundField`; `drawCountryside` paints every 128 px cell with its biome's pattern (`paintBiome`,
  `paintGreenhouses`). The cell's biome is read at a point randomly shifted by ±100 px: without that, the
  borders followed the grid and you could see the squares.
- The map (`maptexture.js`) colours the countryside with `BIOMI[b].map`.

**Towns** (`PAESI`): four towns (Wonju, Gangneung, Daejeon, Jeonju) and six villages (Pyeongchang, Icheon,
Cheonan, Andong, Buan, Boseong). Each is a small city in local coordinates, built like Busan and Jeju and
translated with `shiftCity`:
- network from `netgen.buildNetwork`: an irregular grid (`townLegs`) with some stretches removed, dead ends
  pruned and only the part reachable from the first gate kept; for each **gate** a stub out to the edge of
  the rectangle, where the country road attaches. A 144-wide gate makes its whole line an avenue;
- blocks only inside the grid (the four strips around it are `reserved`), so the countryside painted with
  its biome remains around it. Towns use `makeBlocks` (a ring of plots, shops, yards); villages use
  `fillVillage`: low houses on the street front, some further in, the rest vegetable garden
  (`yard.garden`, drawn in rows by `drawGarden`). Blue, green and brick-red sheet-metal roofs;
- **hanok**: a new building style (`facades.drawHanok`, `scene.drawHanokRoof`), plaster between wooden
  pillars and a tiled roof with a light ridge. Andong has almost nothing else, Jeonju, Pyeongchang and
  Icheon have some;
- each town has its own district (id `gyeonggi`, the town's name and hangul): a sign at the entrance, a
  label on the map, denser traffic and pedestrians, `placeShops` for the shop fronts. `korea.districtAt`
  and `urbanAt` look at `korea.paesi` first;
- **levelled**: `elevationAt` brings the ground to the town's elevation (average of the centre and the four
  corners) with a blend over `PIANO_PAESE` (800 px).

**Secondary roads** (`STRADE`): sixteen smooth polylines like the Gyeongbu (the same `chaikin` and
`resample`, now exported from `netgen.js`), `shape` nodes and `curve` edges, 76 wide (one lane each way,
dashed yellow centre line in `curveMarks`) or 144 where they start from a Seoul avenue. The ends are of
three kinds:
- a town's gate;
- a **dead end on the edge of Seoul** (south 2104 and 5520, east 3930 and 4844): the node gets a second
  edge leaving straight along the axis, so `accorciaStrade` sees it carry on and doesn't put an end cap on
  it. Seoul's dead ends go down from 12 to 8;
- a **junction on the Gyeongbu** (Cheonan, Daejeon, Icheon, Andong): the nearest shape node becomes a
  T-junction (`junction`, no traffic light, junction width 144), and the provincial road leaves
  perpendicular to it.

**Gradients** (`korea.livellette`): the elevation profile along each provincial road is averaged over ±7
chords and the ground blends into the profile over 200 px from the carriageway. Without it, the old
Yeongdong road climbed to Pyeongchang with stretches at 41%; now the maximum is the Daegwallyeong pass,
~22% (physics caps it at `MAX_SLOPE` anyway).

Measured with `campagna-census` (all assertions true, traffic on two junctions, two towns and the pass),
`korea-census` (465 countryside nodes, all reachable from Seoul, Jeju always at zero), `regioni-census`
(`problemi` all empty), `itinerario`, `atto-3` and `kkachi`.

**Left out.** Junctions between two provincial roads: roads only meet in towns or on the Gyeongbu, because
a junction in the middle of a polyline needs a shared node that `addCampagna` can't yet place. The
Gyeongbu's centre line doesn't break in front of the junctions. Buildings on the mountains project as tall
as those on Jeju's hills (`projHeight` uses the absolute elevation): it's the §5.48 choice, not a new
defect, but in Pyeongchang (elevation ~200) it shows.

To add a town: an entry in `PAESI` (centre, size, gates) and one or more entries in `STRADE` using its
gates. Every gate must have a road, or it stays a dead-end stub on the edge of the town.
