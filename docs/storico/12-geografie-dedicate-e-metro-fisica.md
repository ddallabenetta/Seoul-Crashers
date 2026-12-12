# Dedicated geographies and a physical metro

> §5.23 of the project. Corrects and extends §5.22; general index and cross-reference map:
> [HANDOFF.md](../../HANDOFF.md).
>
> Historical state before §5.24: the counts and the entrance geometry below describe the first delivery of
> the dedicated maps, not the current revision.

### 5.23 — Three real maps and a station to walk through

The first regional pass had met the systemic contract, not the visual result: Busan and Jeju adapted
Seoul's grid, the capital grew mainly at the edges and the metro was a panel that opened near a marker.
This stage rebuilds all three points without changing compatibility with traffic, shops, police, saves
and travel.

**Seoul** goes from 5400×5400 to **7200×7200**: +77.8% in area. Four new outlying lobes bring roads,
blocks, buildings and props into the added area; building density over the total area increases instead
of thinning out. N Seoul Tower, COEX Mall, Gyeongbokgung, DDP, Lotte World Tower and City Hall are
guaranteed physical volumes. The deterministic result has 849 buildings, 234 blocks, 1,991 props and a
graph of 306 nodes/479 edges.

**Busan** neither imports nor calls `citygen`: its 6400×5600 generator builds an irregular coastal grid,
Busan Bay, the Nakdong estuary, four bridges, hills, piers and neighbourhoods of its own. Busan Tower,
Jagalchi, Centum City, Haeundae, Gwangalli and Gwangan Bridge are present in the world. The final graph
has 177 nodes and 300 connected edges; every edge is sampled along its span and none enters the water.

**Jeju** is a standalone 5400×5400 generator. `isWater` closes a superellipse on all four sides, Hallasan
raises the dry centre, and the two cities and the countryside share a connected network of 294 nodes/425
edges and 399 buildings. The map's four edges are sea; the airport, port, Dongmun, Seongsan, Jeju City and
Seogwipo have their own geometry.

The common contract no longer imposes Seoul's geography. `GroundRenderer` and the map texture sample
`city.isWater` for Busan and Jeju; the map uses separate horizontal and vertical scales, needed for the
non-square Busan. `regions.reindex` stays the only place that rebuilds the grids, and it gives all 30
stops a dry, clear and visible entrance.

**The metro is now a place.** On the street you see a staircase with an `M · 지하철` totem; `E` takes you
into a 1080×720 interior shared by the collisions, with a concourse, T-money machines, ticket gates,
technical rooms, benches, a platform, tracks, a train and an exit. The player has to walk through it: the
routes panel only appears near the train door. `Game.interiorFloor` makes the camera, minimap and
collisions independent of the interior type; `Game.leaveInterior` closes a shop or a station consistently
during travel, death, arrest and loading.

Final check: syntax of every module and `git diff --check`; repeated generation identical for the three
seeds; different topological signatures; 30/30 visible entrances and 30/30 dry and clear arrivals; Jeju's
perimeter wet in 164 samples; zero wet edges in Busan; a clear path from the metro entrance to the
platform. In the browser we tried the visible entrance, the interior, the departures board on the
platform, travel to Busan and Jeju and the three regional maps, with no console errors.

Still in §6: persistence of the regions' local state, a real graph of the lines and the staging of the
intercity journey after boarding (fare and KTX/ferry/plane sequence).
