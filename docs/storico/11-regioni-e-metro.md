# Regions and the metro

> §5.22 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Historical state: topologies, sizes and the metro were replaced by §5.23.

### 5.22 — Greater Seoul, Busan, Jeju and the travel network

The world is no longer a single instance of Seoul. `world/regions.js` exposes three regions compatible
with the same contract as `citygen`: **Seoul**, **Busan** and **Jeju**, each 5400×5400 and complete with
roads, graph, relief, buildings, shops, traffic, pedestrians, police, port and airport. Geometries and map
textures are created on the first visit and cached; dynamic entities stay streamed and are rebuilt on
arrival.

**Seoul** now has guaranteed landmarks spread over the whole area: N Seoul Tower, COEX Mall,
Gyeongbokgung, Dongdaemun Design Plaza, Lotte World Tower and City Hall, plus the references for the
Incheon, Suwon, Bukhansan, Gyeonggi and Namyangju belt. N Seoul Tower no longer depends on a block
happening to exist close enough to the centre of Namsan.

**Busan** and **Jeju** use separate seeds and regional adapters that clone the districts without touching
the global definitions. Busan includes Busan Tower, Jagalchi, Centum City, Haeundae, Gwangalli and the
port's identity; Jeju includes Hallasan, Dongmun Market, Seongsan Ilchulbong, Jeju City, Seogwipo, the
airport and the ferry terminal. The canonical ids of the seven districts stay the historical ones,
because traffic, markets and shops use them as keys.

The new `MetroSystem` publishes a contextual action near the stops, shows a network in one or two columns
and allows both local journeys and Seoul–Busan–Jeju links. The ticket gates stay closed while a wanted
level is active. Travelling keeps the protagonist, inventory, money, statistics and clock; intercity links
move time forward. The save also records the region and stays backwards compatible: a historical slot
without that field is read as Seoul.

**New invariants:** `city.stations` still means police stations; the stops are in `city.transitStations`.
An adapter may add volumes after `generateCity`, but before play `regions.js` must rebuild `buildingGrid`,
`solidGrid`, `propGrid` and `blockGrid`. A stop's editorial coordinates are snapped to the nearest road
node and get an `arrivalX/Y` point clear of solids and water within 120 px.

Final check: 424 buildings and 16 stops in Seoul, 410 and 7 in Busan, 457 and 7 in Jeju; all the required
landmarks are present, the 30 exits are within the borders, dry and not walled in, and two consecutive
generations return the same coordinates. In the browser we tried Hongik–Samseong, Seoul–Busan and
Busan–Jeju, including the three regional maps, with no console errors.

Three explicit debts remain, now in §6: the geographies of Busan and Jeju are adaptations of the common
procedural topology instead of purpose-drawn coastlines; the local state of shops and interiors isn't yet
kept when you leave and revisit a region; travel is an immediate scene change, with no fare and no visible
train, ferry or plane sequence.
