# A single map of Korea

> §5.25 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.25 — One map: Seoul, Busan and Jeju in the same space

Up to §5.24 the three cities were three mutually exclusive worlds: you went from one to the other by rebuilding
everything — scene, traffic, police, shops, HUD — and the intercity link was a menu entry, not a place. Now they're
**three portions of the same coordinate space**, laid out as they really are.

```
 (0,0)                                              (16800, 0)
   ┌───────────────┬──────────────────────────────────┐
   │    SEOUL      │            강원 GANGWON           │
   │   7200×7200   │        (Taebaek ridge)            │
   ├───────────────┴──────┐                            │
   │   충청 CHUNGCHEONG    │  ── 경부고속도로 ──────┐    │
   │      호남 HONAM       │                      │    │
   │                      └──────────┬───────────┘    │
   │  ~~~~~~~ southern sea ~~~~~~~   │  BUSAN 6400×5600│
   │        ~~~~~~~~~~~~~~~~~~~~~~~~~└─────────────────┤
   │    ┌──────────┐   ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ │
   │    │   JEJU   │  5400×5400 — island               │
   │    └──────────┘                                   │
   └───────────────────────────────────────────────────┘
                                              (16800, 24000)
```

Origins: Seoul `(0, 0)`, Busan `(9600, 10400)`, Jeju `(3200, 17800)`. The distances are compressed — like everything
else in the game, where twelve pixels make a metre — but the proportions hold on a map: Busan is to the south-east,
Jeju is south-west of Busan and detached from the coast.

**You reach Busan by driving.** The Gyeongbu expressway (경부고속도로) isn't a shortcut between two menus: it's made
of three orthogonal straights with a drawn carriageway, lanes and graph edges like all the others, so civilian
traffic, squad cars and anyone chasing anyone else use it. It leaves Seoul's southern edge, runs at `y = 9200`
through open countryside and comes back in at Busan's northern edge. It has two service areas (휴게소) to pull into,
because seven thousand pixels with nothing to look at is a corridor, not a journey.

**Jeju stays an island.** No edge reaches it: you get there by sea from Busan's quays or by air from the airfields.
It's the only one of the three not linked by road, and that's a property of the geography — not a ban written
somewhere.

#### How it fits together

The new piece is `world/korea.js`. The three generators stay intact and keep working in local coordinates; `korea.js`
does four things.

**It translates the data, not the references.** Buildings, blocks, props, grid, graph, shops, territories, stops:
everything is moved into world space. What stays **local** is `piers`, `river`, `coastAt`, `waterX`/`quayX`, `w`/`h`:
these are the fields that each region's geographic closures (`isWater`, `elevationAt`) read *by reference on every
call*, and translating them would break them silently. It's the only way to reuse those functions instead of
rewriting them: the composite functions convert world → local and delegate. The object graph is full of aliases — a
block's courtyard is also one of its `yards`, a gang's territory is the yard it's painted on — so translation goes
through a `WeakSet`: moving the same rectangle twice would send it somewhere else.

**It composes the geographic fields.** `isWater`, `elevationAt`, `urbanAt` and `districtAt` first look for which of
the three rectangles the point falls in and delegate; outside, the coastline mask and the countryside relief answer.
The coastline curves are written by hand and chosen so that they **match the edge of the cities**: the west coast
picks up Seoul's shoreline exactly where the capital's map ends, Jinhae Bay extends westwards the water Busan already
has on its edge, and the Han doesn't break off at the side of a rectangle — it narrows until it vanishes among the
hills. The §3 rule applies: *downstream nobody knows anything about shapes, only the field is read*.

**It merges the graphs.** The three regional graphs are renumbered and put together, then the expressway's nodes and
edges are attached. `nearestNode` no longer scans the list: it goes through a spatial index, because on a world
24,000 px long a linear scan starts to weigh.

**It gives the countryside an identity.** Three districts — 충청 Chungcheong (the corridor), 호남 Honam (the plains
to the south-west), 강원 Gangwon (the ridge to the east) — with the canonical `id` `gyeonggi`, because that's the key
markets and statistics index the world by: what changes is the name the player reads on the sign.

#### What changed around it

- **`main.js` no longer rebuilds anything when travelling.** `travelTo` moves the player between two stops on the
  same map: no `regionCache`, no `new Scene`, no recreated systems. What remains is emptying the world around,
  reattaching the camera and repopulating the streaming at the destination.
- **`ground.js` draws water from `isWater` everywhere**, and the editorial drawing of the Han and Seoul's coast
  (riverside, tidal flat, quay) goes **on top**, clipped to the capital's rectangle. Road markings are no longer
  derived from `l.on[j]`: that index identified a perpendicular line, and with three grids in the same array it
  no longer identifies anything. The stretches to mark (`l.marks`) are computed at merge time, while the indices
  are still the region's.
- **A tile's background colour is interpolated over the four corners.** With the countryside attached to Seoul's
  edge, a flat fill with the central district's colour produced a straight line the length of the map.
- **The map is no longer square.** `MAP_W`/`MAP_H` keep the peninsula's proportions; the minimap and the full map use
  two separate scales.
- **There's a single metro network**, sorted by area: first the stops of the city you're in, then the others. The
  intercity service remains the fast way, no longer the only one.
- **Old saves are migrated.** A slot written before this stage contains coordinates *local to its region*: a save in
  Busan said `3000/2000`, which in the new world is a yard in Seoul. The `world` field tells the two formats apart
  and the origins do the rest.
- **`DynamicGrid` only clears the cells it touched** instead of reallocating the array. While the world was a single
  city the cells were a couple of thousand and it went unnoticed; here there are tens of thousands per grid, and that
  reallocation sixty times a second on its own was worth more than half the frame rate.

#### Three defects found by trying it, not by reading it

They're the reason `korea-census.scene` contains three checks that must stay at zero.

- **You couldn't drive out of Seoul.** `citygen` closes the capital with a belt of solid volumes along the four edges:
  it was the playable edge when Seoul *was* the world. With the countryside attached to that edge it became an
  invisible wall, and on screen it was a green strip with cars queued against it. The belt is removed at merge time.
- **Road markings scattered over the sea.** `shiftCity` translated `l.segments` but not `l.marks`: Busan's and Jeju's
  white lines, yellow lines and 버스 lettering ended up in the space where those cities *had been*, i.e. over Seoul
  and on the water, without a pixel of tarmac underneath. No console error: every single piece was formally valid.
- **The expressway junction was misaligned.** The horizontal stretch started on the vertical one's axis instead of on
  its outer edge, leaving at the corner a quadrant of earth the size of a quarter of a junction; and the connection
  could land on a 76 px minor street, attached to a 144 carriageway. Now each stretch overshoots into the other by
  half a carriageway, the connection insists on an arterial and the width is dictated by the city it attaches to.

#### Check

Headless, with `probe.mjs`:

| What | Result |
| --- | --- |
| World | 16,800 × 24,000 px · 1,962 buildings · 4,847 props · 612 blocks · 30 stops |
| Graph | 779 useful nodes, 1,207 edges |
| Reachability by road from Seoul | Seoul 306/306 · Busan 177/177 · **Jeju 0/294** · countryside 2/2 |
| Water | corridor dry · expressway dry · southern sea, Busan–Jeju channel and East Sea wet |
| Expressway | 10 vehicles in transit, all moving · **60 fps** |
| Metro journeys Seoul → Busan → Jeju → Seoul | correct districts, no console errors |
| Save, reload, old Busan slot | `3000/2000` → `12562/12400`, Seomyeon |
| Markings with no tarmac underneath · road in the water · walls on the Seoul–Busan route | 0 · 0 · 0 |
| Driving out of Seoul | from the connection at `y = 7451`, into the countryside, with the game's controls |

The frame rate in a headless container without a GPU sits between 25 and 26 fps **on the previous branch too**: it's
the cost of software compositing, not of the map. In the countryside, where drawing is light, a full 60 fps is
measured.
