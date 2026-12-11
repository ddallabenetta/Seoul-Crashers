# Architecture — file map and concepts

> §2 and §3 of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

## 2. File map

```
index.html            loading screen + canvas
src/main.js           Game class: boot, loop, world callbacks, statistics

src/core/
  loop.js             fixed 1/60 step with an accumulator, free rendering
  input.js            keyboard/mouse, continuous state + edges (wasPressed)
  events.js           the bus: `game.on/once/off/emit`, which the world's facts go through
  modes.js            which mode the game is running in and what it allows (`game.mode`, `paused`)
  missions.js         phases, blips, points, resuming, appointments: the mission engine,
                      which knows nothing about the campaign
  tail.js             tailing: two distance thresholds, two reservoirs, and two events
                      on the bus — it doesn't know **who** is following whom
  carry.js            the mission object carried in your hands, which on death falls
                      to the ground (on the nearest shore, if you die in the water) instead of vanishing
  passenger.js        the passenger who talks while you drive: a queue of lines that scrolls
                      by itself only in the car, `phone` and `hush` (§5.43) — the third way of
                      speaking, after dialogue and 까치
  audio.js            WebAudio synthesiser: one-shot hits + continuous beds, mix, mute;
                      with the recorded samples on top and the synthesised sound underneath as a fallback
  samples.js          loads and decodes `assets/audio/manifest.js` (audio rework)
  music.js            generated music: menu theme, chase, opening, stings — and the direction
  radio.js            streamed Korean stations (`<audio>`, outside the audio graph)
                      plus `91.45`, which isn't a stream and never breaks
  kkachi.js           까치: the table with predicates, the script's rules, the count
                      of the calls — and not a single line
  save.js             saving to localStorage: 3 slots + autosave, snapshot and restore
  math.js             angles, damp, circleRectPush, pointSegment, KMH, PX_PER_M
  rng.js              deterministic mulberry32 (same seed = same Seoul)
  spatial.js          SpatialGrid (static) and DynamicGrid (rebuilt every frame)

src/world/
  districts.js        the 7 districts (with their grid parameters), RIVER, SEA, HILLS,
                      URBAN_BLOBS (the city's outline), GANGS, signs
  citygen.js          terrain height, urbanity field, road grid, sea and coast,
                      blocks (urban, rural, airport, port), buildings, props, indices,
                      shopfronts (`placeShops`), body shops (`placeGarages`), gangs (`placeTurfs`)
  korea.js            the single map: translates and merges the three regions, coasts and countryside
                      of the corridor, the Gyeongbu expressway, service areas
  regions.js          common finishing: carriageway, metro entrances, indices, limits
  seoul_expansion.js  real landmarks, metropolitan belt and the capital's 16 stations
  busan.js            standalone generator: coastal wedge, mountains, port, Suyeong bay, Act III locations (§5.41)
  jeju.js             standalone generator: island with a rugged coast, Hallasan, coastal ring road, two towns (§5.41)
  coastmask.js        land/water mask from polygons + distance from the shore (Busan, Jeju)
  netgen.js           road networks from axial traces, `staircase`, blocks from free space
  regionkit.js        buildings, blocks, shopfronts, landmarks shared by Busan and Jeju
  roadclearance.js    carriageway footprint and search for the nearest active lines
  daycycle.js         clock, hour-by-hour light table, Markov-chain weather
  interiors.js        catalogue of businesses (with opening hours) + floor plan of each floor
  roadgraph.js        nodes/edges, lanes, traffic lights, junction booking
  route.js            A* on the graph towards the blip, and when to redo it: the road that
                      minimap and map draw
  maptexture.js       1100×1100 map texture, with hillshade (minimap + full map)

src/render/
  camera.js           2.5D camera, PROJ, SUN, applyUI (DPR), shake, bounds
  sprites.js          VEHICLE_TYPES, PED_KINDS, generated sprites and cache
  facades.js          facade textures (overlay), gradients, signs
  ground.js           GroundRenderer: 512 px tiles, hillshade, coasts and world borders
  scene.js            rendering passes, extrusion, radial sorting
  fx.js               decals (rubber, blood, scorch marks) and particles
  interiorscene.js    drawing a floor: flooring, extruded walls, furniture, stairs
  metroscene.js       station interior: crowd, kiosk, concourse, ticket gates, platform and train
  panelkit.js         panel primitives: backgrounds, buildings, signs, rain, posters,
                      a car, the radio dial, narrator and lines
  pixelkit.js         the panels' characters in pixel art: hand-drawn 24×24 heads,
                      parametric body and poses, four expressions, crowd and dog

src/entities/
  vehicle.js          arcade physics, slopes, three-circle collisions, flat tyres,
                      flight (`updateAircraft`), sailing (`resolveMarine`), sinking
  player.js           on foot / driving, getting in and out, aiming, firing, health, death
  traffic.js          streaming, driving AI, parking
  pedestrians.js      streaming, pavements, crossings, panic, hostiles, ragdoll
  weapons.js          weapon table, raycast, aim magnetism, melee
  pickups.js          weapons/ammo/medkits on the ground, with respawning
  wanted.js           heat, 5 wanted levels, cooling while out of sight
  police.js           patrols, squad cars, unloading, roadblocks, spikes, SWAT, helicopter
  boatnav.js          the patrol boats' course: water grid and breadth-first search, only
                      to know which way to turn when the straight line is wet (§5.43)
  projectiles.js      explosives with real projectiles: grenades, molotovs, mines, shockwave
  shops.js            interiors: entering/leaving, floors, people inside, tills, price lists, body shops
  turfs.js            the gangs' yards: who's in charge, how they're taken, the envelope
  life.js             other people's lives: flights and boats with a pilot, a countryside that
                      works and goes home, groups that chat, robberies and gang wars
  actors.js           named characters: a definition that survives streaming

src/ui/
  hud.js              minimap, speedometer, weapon bar, district sign, toasts, debug
  mapview.js          full-screen map (panel reused by the menu)
  menu.js             pause menu (map, saves, audio, controls, statistics, title)
  startmenu.js        start menu over the running city (attract mode)
  saveslots.js        the save cards, shared by the two menus
  mixer.js            the volume panel, shared by the two menus
  shopmenu.js         price list panel (buy/sell)
  metro.js            entering/leaving, physical floor plan and local/intercity network
  text.js             word wrapping and paragraphs: fixed body size, shared measurement
  cutscene.js         the panel player: advancing, cuts, skipping with ESC
  dialogue.js         two people talking without leaving the game: world stopped, city on screen
  passengercall.js    the passenger's and the phone call's box (§5.43)
  radiocall.js        까치's box: dial, one line, and the static underneath

src/story/
  campaign.js         who's there and in what order: the only file that knows all the missions
  intro.js            “12년”, the opening's 28 panels and the handover
  places.js           where things happen: the story doesn't place addresses, it looks them up
  m1.js … m4.js       one mission per file: its phases and its panels
  m5.js, m6.js        Act II, first half: three yards to count, the tower and the files (§5.40)
  r1.js, r2.js        the links: a mission with a single phase and its panels
  visite.js           the “visits that change”: a fixed point, not a phase one (Jo, the clerk, Chun-sik)
  terminale.js        Busan's orange chairs: an invented shopfront, no mission (§5.46)
  dulchae.js          the count of chances on Dulchae: a flag, from the bus (`pedKilled`)
  hospital.js         the 병원 “성심”: a line at every death, and four panels
  kkachi.js           what 까치 says and when: the calls and the service lines

.claude/              developer tools (not part of the game), see §9
  tools/probe.mjs     starts the game headless, runs scenes, measures, takes screenshots
  tools/sprite.mjs    looks at a generated sprite up close
  tools/scenes/       ready-made scenes to give to `probe.mjs --script`
  hooks/              syntax check + session briefing
  skills/             /seoul-verifica /seoul-arma /seoul-sprite /seoul-citta /seoul-suono
```

---

## 3. Concepts to know before touching anything

**2.5D projection.** `PROJ = 880` in `camera.js`. A point at height `z` is drawn with an
offset of `(pos − camera) * z / PROJ`, **linear in z**, not perspective. It's a choice: it keeps
facades as parallelograms, so in `scene.drawBuilding` you can use `ctx.transform(...)` and
fill them with an affine texture. If you switch to a real perspective projection, facades
become trapezoids and the whole texture pipeline breaks.

**Visible faces.** The roof shifts *towards the outside* of the screen, so the visible facade
is the one facing *towards* the camera's centre: `oy < 0 → 'bottom'`, `oy > 0 → 'top'`,
`ox < 0 → 'right'`, `ox > 0 → 'left'`. Getting them wrong is the classic "building that opens
inside out".

**Sorting.** A single list (buildings + props + vehicles + pedestrians + player) sorted by
**decreasing** radial distance from the camera's centre: whatever is far from the centre is
further from the camera, so it must be drawn first. Shadows all go in an earlier pass.

**Tiled ground.** `GroundRenderer` renders 512 px squares into cached canvases (LRU 96). The
tile draws, in order: district base → river and riverside → tarmac → road markings →
blocks → zebra crossings → **hillshade**. **If you change anything that affects the ground
you must invalidate the cache** (`game.scene.ground.tiles.clear()`), otherwise you see the old
drawing.

**The road grid is data, not geometry.** `vLines` and `hLines` are straight lines with a
centre `c`, a width and an arterial flag, **plus an `on[]` array**: `l.on[j]` says whether that
line really exists in cell `j` (between perpendicular `j` and `j+1`). *Everything* derives
from `on[]`: the tarmac segments, the graph's edges, the blocks, the road markings, the
crossings. Three different phenomena are the same mechanism:

- **superblocks** — a minor street skips one or two stretches, and the cells merge;
- **offsets (doglegs)** — the street switches off halfway and a *twin* alongside switches on
  for the rest, with the jump anchored to an arterial;
- **river** — the vertical lines without a bridge are switched off in the cell containing the Han.

There are no special cases downstream: if you add a new phenomenon, express it in `on[]`.

**Blocks by merging.** Free cells are merged with a greedy algorithm that **only produces
rectangles**: it's a deliberate constraint, because collisions, tiles, pedestrian pavements and
parking all assume rectangular blocks (polygonal blocks would be a job on an entirely
different scale). Growth starts from the cell's short side: always growing horizontally first
turned an offset's slit into a strip half the city long.

**Road graph.** Nodes at every junction of the grid, edges only where `on[]` is true. Lanes
with `laneOffset`: boulevards (144 px) have 2 lanes each way at 18 and 54, normal streets
(76 px) one at 19. `lanePoint` returns the lane point given `(edge, dir, lane, s)`. **The
geometry of roads and vehicles is coupled**: if you narrow the carriageways or widen the
vehicles, two cars passing each other start colliding and the traffic jams.

**The graph is flat; height is carried by whoever moves** (§5.53). An overpass is two roads that cross
without a common node; what the graph doesn't know lives on every vehicle, pedestrian and on the player: `level` (0 on the ground,
1 on the road above) and `lz` (the height right now). You only climb from the foot of the ramp (`overpass.updateLevel`).
**Every new "two nearby things touch" check** — a collision, a car braking for someone, a pedestrian
running away — **must go through `sameLevel`**, or a car on the deck brakes for the one passing underneath. Shots
don't, by choice.

**Relief.** `city.elevationAt(x, y)` is a deterministic, allocation-free height field
(0 on the Han, ~30 in the city, ~120 on Namsan). **The drawn ground stays flat**: the
difference in height is read from three things put together — the slope shading in the tile,
the projection height of the volumes (`h3d + b.elev`) and the physics of climbs. Really
deforming the ground would mean shifting each tile by its height (steps at the seams) or giving
up the cache: it's a conscious choice, not an oversight.

**The city's shape is a field, not an outline.** `city.urbanAt(x, y)` is 1 in the centre of
the neighbourhoods and 0 in the countryside: it's the sum of twelve hand-written blobs
(`URBAN_BLOBS` in `districts.js`) plus noise that frays the edge. Below `RURAL_U` (0.26) the
dense grid doesn't exist: **one arterial in two** and a few dirt roads remain, and blocks
become fields. It's the only place where *where Seoul ends* is decided — downstream nobody
knows anything about shapes, they only read this field. Raising the noise amplitude makes rice
paddies appear in the middle of Gangnam: the edge must be frayed, not holed.

**There's a single `city`, and inside it there are three cities.** Since §5.25 Seoul, Busan and
Jeju share the same coordinate space (16,800×24,000). The three generators haven't changed and
keep producing local worlds: `korea.js` **translates** them into the common space and merges
their data. The rule to know before touching it is which half moves and which doesn't. The data
the game draws and queries is translated — buildings, blocks, props, grid, graph, shops,
stations. `piers`, `river`, `coastAt`, `waterX`/`quayX`, `w`/`h` are **not** translated: they're
the fields that the region's geographical closures (`isWater`, `elevationAt`) re-read *from
`city` on every call*, and moving them would break them without an error. The composite
functions convert world → local and delegate; the world instead needs already-translated
**copies** of those few fields. The object graph is full of aliases — a block's yard is also one
of its `yards` — so the translation goes through a `WeakSet`: moving the same rectangle twice
would send it somewhere else.

**`city.areaAt(x, y)`** says which of the three cities a point falls in, or `null` for
countryside and sea, and it's the branch that `isWater`, `elevationAt`, `urbanAt` and
`districtAt` rely on. Outside the rectangles, the coast mask and the countryside relief written
in `korea.js` answer. The curves are chosen so that they **match the cities' edges**: the west
coast picks up Seoul's shoreline where its map ends, Jinhae bay extends the water Busan already
has on its own edge, the Han narrows instead of stopping on one side. The rule of Seoul's
outline applies: downstream nobody knows anything about shapes, they only read the field.

**The expressway is an edge, not a shortcut.** The Gyeongbu links Seoul and Busan with normal
graph nodes and edges, so civilian traffic, squad cars and chases all use it. It's made of
three orthogonal straights because all of the game's geometry is: a diagonal would have
neither a carriageway (`vLines`/`hLines` are axes) nor lanes. **Jeju has no edge reaching
it**: it's an island by geography, not by prohibition, and you get there by sea or by air.

**`regions.js` remains the common finishing step**: it validates the whole footprint of the
roads, places and indexes the solid metro entrances, rebuilds the spatial indices once and puts
colliders at the limits of the **world** (no longer at each city's, which you now drive
through). Adding a physical landmark without that pass would make it visible but not solid.
`roadclearance.js` is the shared authority on carriageway width: the graph's axis alone isn't
enough to decide whether a volume intrudes on a lane, and with three overlapping grids it goes
through `city.roadIndex` instead of scanning every line.

**Water is a single field.** `GroundRenderer` and `maptexture.js` sample `city.isWater(x, y)`
for the whole world — the Han, the western sea, Busan's bay, the East Sea, the Jeju channel.
The editorial drawing of the Han and Seoul's coast (riverside, tidal flat, quay) hasn't gone:
it goes **on top**, clipped to `city.seoulArea`, because outside that rectangle those
coordinates mean nothing. `maptexture.js` uses separate `MAP_W`/`MAP_H` and distinct `kx`,
`ky` scales: the peninsula isn't square and a single scale would squash it.

**Road markings travel with the line.** The stretches to mark live in `l.marks`, calculated at
the merge. Deriving them from `l.on[j]` meant indexing the perpendicular, and with three grids
in the same array that index no longer identifies anything.

**An interior is a floor plan, not necessarily a shop.** `Game.interiorFloor` returns the
active floor plan to the camera, collisions and minimap. Shops still use `InteriorScene`; the
metro uses `MetroScene`, but the player moves through the same `SpatialGrid`. `MetroSystem`
saves the outside point that's really free, moves the player into the 1080×720 concourse,
updates ten passengers on deterministic paths plus the shopkeeper and shows the route choice
only near the train door. The kiosk is a solid fixture of the floor plan and a game action, not
a decoration. Exit, death, arrest, saving and region change all go through
`Game.leaveInterior`, so local and city coordinates don't get mixed.

**Arterials are no longer untouchable.** Before, they were continuous by definition; now in the
countryside only one in two survives, otherwise the grid reaches the edge of the map unchanged
and the city has no profile. Only lines with **`keep`** stay continuous: the seafront and the
Han's two embankments. Bridges don't — their span over the river is forced downstream (step 3
of `carveMesh`) and the embankments, which are continuous, pick it up. As a consequence
`trimDeadEnds` now works on arterials too (it only skips the `keep` ones): an arterial stub is
possible.

**The sea is the river, rotated.** West of `city.quayX` nothing passes any more: `carveMesh`
switches off every line west of the **seafront** (`city.coastLine`, promoted to arterial like
the Han's embankments) and the cells become water instead of blocks. The shoreline
`city.coastAt(y)` wanders by up to half a kilometre but **always west of `city.waterX`**: the
grid was cut at that value, and a coast that strayed over it would drown the road. Between
shoreline and quay lies the tidal flat (갯벌).

**The airport and the port are spans, not special cases.** `planPlatform` chooses the rectangle
of cells between two arterials, `carveMesh` switches off everything inside and **switches the
four border arterials back on**; the greedy merging of blocks returns a single rectangle by
itself. If you forget to switch the edges back on, the platform swallows half a province.
Runway, taxiways, apron and helipads are **painted surfaces** (`city.runways` and co.), like
zebra crossings: they don't stop anything and don't enter the radial sorting.

**Flying is the same physics with a height.** `v.z` lives in the buildings' projection, so an
aircraft at 300 px looks shifted relative to its shadow — and it's the shadow that says where
it really is. In flight **only volumes taller than the altitude** stay solid
(`resolveAirCollisions`): you pass over Hongdae and crash into Gangnam's towers. The two
differences between rotor and wing are all in `updateAircraft`: the rotor lifts off from a
standstill and **holds its altitude by itself** (in a top-down view a helicopter that sinks
while you aim is unplayable), the wing needs `spec.rotate` of speed and falls if it loses it.
Whoever *chooses* to descend always touches down (ground effect); what breaks the landing gear
is the fall, not the landing.

**For a boat buildings don't exist: the shore does.** `resolveMarine` samples `isWater`
around the hull's three points and pushes towards the water. The very low lateral grip
(`spec.grip` 0.26-0.34) is what makes the stern slide out in a turn, and it's half of the
reason a boat feels different from a car.

**Water is a real boundary.** On foot you drown (`player.updateOnFoot`), a land vehicle that
ends up in it sinks without exploding (`sink` → `main.onVehicleSunk`), you can't get out of a
boat in the middle of the sea. **The drowning check must be skipped when inside a
building**: a floor plan's coordinates are small and all fall in the sea, in the north-west
corner.

**A territory is a place that already existed.** `placeTurfs` doesn't create geometry: it takes
a yard, a lot or a shed that were there, paints the gang's tag on it and puts `props` in it. The
guards are pedestrians with `p.turf` and the `guard` state, who walk around inside the rectangle
and don't leave it. They become hostile when the player enters **with a weapon other than fists
or already wanted** (`pedestrians.watchTurfs`): you can pass through unarmed and quickly, and
it's the only way to go there and negotiate when there are missions.

**Streaming.** Vehicles and pedestrians appear **outside the framed rectangle** (`outsideView`)
and fade out beyond `ring.despawn`. The `prewarm` at boot is the only thing that can spawn in
view. **Two exceptions:** aircraft and boats (`v.moored`, `protect`) are born once at boot and
never disappear — an airport without planes is an empty apron, and they're the only way to
reach it; and a territory's guards, who appear even in view as long as they're more than 300 px
away, because a hundred-pixel enclosure is never out of sight.

**Parked cars.** They have a `spot` and sleep (`updateVehicle` exits immediately) until they're
bumped or stolen: `awake = true`. This is to avoid paying for CPU and to stop them vibrating.

**Physics.** `v.speed` is the engine's speed along the nose; `(vx, vy)` follows it with lateral
grip, and the difference is the drift. **`speed` is realigned to the real velocity only after
an impact** (`v._hit`): doing it every frame damps acceleration by 87% (a bug already paid for,
see below).

**`vehicleOnly` solids.** `city.solidGrid` contains three categories: buildings, solid props and
**solids that only stop vehicles** (`s.vehicleOnly === true`). Today the stairways go there; in
stage C spikes and roadblocks will go there. **Whoever queries the grid on foot must skip
them**, and there are three places: `player.resolveCollisions`, the anti-wall block in
`pedestrians.updatePed` and the rays in `weapons.rayCast` / `hasLineOfSight` (you shoot over
them). `vehicle.resolveVehicleCollisions` instead does **not** skip them: that's the whole point.

**Shots are rays, not projectiles.** `weapons.rayCast` resolves the shot in the same frame
against solids (AABB, slab method), pedestrians (circle r=11), vehicles (the same three circles
as the physics) and the player. Only the drawn tracer flies. At a range of 500-900 px a real
bullet would arrive in the same frame anyway. **Piercing is no exception**: it's the same ray
relaunched from where it went through, with a `Set` of those already pierced passed to
`rayCast` as `skip`. Only pedestrians are pierced — a wall stops everything.

**Explosives are the only exception, and not for precision.** For a grenade the **flight time
is the weapon**: the one that bounces round the corner and the molotov that falls short are the
reason they exist. So in `projectiles.js` they have a position, a velocity and a height `z`
that serves two purposes: clearing low solids (the `vehicleOnly` ones — barriers and steps —
only count below 14 px of height) and projecting a shadow that says **where they will land**,
without which a parabola is unreadable in a top-down view. The throw's horizontal speed isn't
fixed: it's derived from the flight time so that the object lands *where the cursor points*,
which is the only way to make a flying weapon aimable.

**A single shockwave.** `projectiles.explode` damages pedestrians, the player and vehicles with
a linear falloff over the radius, and vehicles caught inside can blow up in turn: chains of
explosions aren't code, they're a consequence. Shut inside a car you take 45%.

**The scope widens, it doesn't narrow.** With the sniper rifle (right button) the camera
*pulls back* (`zoom 1.12 → 0.49`) and slides towards the cursor. In a top-down view an optical
zoom would be absurd: the target at 1500 px isn't small, it's **off screen**. Watch out for the
vicious circle — the cursor's position in world coordinates depends on the camera, so the
offset must be limited (`SCOPE_LEAD 0.5` and a cap of 300 px in `player.cameraTarget`),
otherwise camera and cursor chase each other and the view runs away.

**A weapon bar, not keys.** From five weapons upwards one key per weapon isn't enough, and a
single wheel over eleven entries is unplayable: `WEAPONS[].slot` and `WEAPON_SLOTS` define six
rows (keys 1-6), pressing a key again cycles through the row, the wheel cycles through the
whole arsenal you own. `WEAPON_ORDER` is the bar read from left to right and is **derived**
from `WEAPON_SLOTS`: it mustn't be kept aligned by hand.

**Aim magnetism.** `weapons.assistAim` bends the cursor's direction by **at most 0.09 rad**
towards the best-aligned target within a 0.17 rad cone, and only with a clear line of fire.
The two numbers are a compromise chosen with the user: without assistance you almost always
miss a 20 px wide pedestrian at 400 px, with a hard lock you stop aiming. Whoever is `hostile`
takes precedence over the passer-by standing behind him.

**Inside a building you change world, not engine.** `game.indoors` is true when
`shops.active` exists. From there on two indirections do all the work:
`game.area()` returns `{ grid, x0, y0, x1, y1 }` — the city or the floor plan — and it's used
by `player.resolveCollisions`, `weapons.rayCast`, `hasLineOfSight` and the explosives'
bouncing; `game.peds` is **swapped** with the list of people on the floor, so the dynamic grid
rebuilt every frame contains them and melee, rays, aim magnetism and shockwaves work without
knowing where they are. There's no "interior engine": there's the same geometry in a different
coordinate space, from (0,0) to (w,h) of the room.

**An interior's coordinates mean nothing outside.** They're small (200-470) and in the city
they fall in the north-west corner. So everything that lives in the world must be reset when
going through the door: `fx.clear()` and `projectiles.clear()` in `enter`/`leave`/`useStairs`.
Without the second, a mine left in a 노래방 stays armed in the corner of the map for the rest of
the game. For the same reason `player.update` skips the district change and the slope when
inside, and `main` doesn't count kilometres during the transition.

**The camera frames the room, not the character.** Inside, `player.cameraTarget(game)`
returns the centre of the floor and `shops.roomZoom` chooses the zoom that fits everything in:
a camera sliding behind the player in a 300 px space only gives you seasickness. It's also why
a scripted test can aim with the mouse without waiting for the camera.

**A tall building is a stack of businesses, and you can read it from outside.** `placeShops`
decides how many businesses from the **volume's height** (`1 + (h3d-30)/46`, max 4) and
`drawBuilding` draws the column of signs plus the front door on the facade on the right side.
It's how in Seoul you understand what's on the third floor, and it's the only information the
player has before going in.

**NPC life has no entities of its own, and not even an engine of its own** (§5.26). `life.js`
pilots planes, boats and tractors by writing `ai.mode` on normal vehicles — `traffic.driveAI`
has a line at the top that hands over to it and the physics stays the same — and it moves
robbers, raiders, defenders and neighbourhood officers with **a single pedestrian state**,
`errand`, which asks `life.order` where to go exactly as `duty` asks `police.copBehavior`.
Three consequences follow that are worth knowing before touching it. **`life.update` goes
between `police.update` and `traffic.update`**, for the same reason as the police: it writes
throttle and steering, and the traffic integrates the physics. **Whoever is in `errand` doesn't
panic** (neither at shots nor at cars) and **whoever hits him becomes his target** instead of
his fright: without these two rules an event dissolved at the first bullet. And **the
neighbourhood squad cars aren't `police.cars`**: that list is the hunt for the player, with
wanted level, siege and arrest inside it; here only what is already generic is reused
(`followRoads`, `snapToRoad`) and a separate list is kept, `life.units`, which the audio reads
for the siren.

**The world's facts are said once and whoever wants listens** (§5.27). The eight callbacks on
`Game` — `onPedKilled`, `onVehicleDestroyed`, `onEnterVehicle`, … — are still there and their
thirteen callers haven't changed: what has changed is that each one **ends with an `emit`**.
Whoever wants to *observe* subscribes (`game.on`), instead of having an `if` added inside
`main.js`. It's needed by the missions and by Kkachi's table, which need the same events for
different reasons. Two of the bus's rules aren't decorative: it iterates over a **copy** of the
list (a subscriber unsubscribing while being called is the normal case) and a subscriber's
exception **doesn't stop the frame**.

**Which mode the game runs in is stated by a table, not ten booleans** (§5.27). `core/modes.js`
lists the modes in order of priority and each one **declares what it allows**: whether the
world advances (`worldRuns`), whether the player responds (`playerRuns`), how much the audio
ducks (`duck`, and the radio has its own `radioDuck` because it's the music the player chose),
whether the pointer is visible. **`game.paused` is derived** from `worldRuns`, so all the places
that read it work without knowing anything has changed — but **it can no longer be assigned**
(§4). Adding a mode (a mission dialogue: world stopped, player stopped, but something animating)
is a line in that file, instead of one more condition here and a branch in each of the places
that read `game.paused`. It isn't a stack, and that's written there because the day two modes
really overlap you change that file and nothing else.

**A panel is a function, a cutscene is a file, a character is a grid** (§5.28).
`ui/cutscene.js` is the **player**, and knows nothing about the story it's telling: it receives
an array of `{ id, draw(P), hold?, music? }` and shows it: the player advances it (`hold` only
where there's nothing to read), `ESC` always skips, and `onDone` — decided by the caller, not by
it — is what comes next. Missions will use the same object. Underneath there are **two separate
kits, and the division is clean**: `render/panelkit.js` draws the panel's world (backgrounds,
buildings, neon signs, rain, wet tarmac, posters, a car, the radio dial, narrator and lines),
`render/pixelkit.js` draws **the people**, in pixel art. There, identity lives in the
**head** — a 24×24 character grid per character, cached like a sprite (§5.4) — while body,
arms, legs and poses are parametric, so an extra pose costs four lines instead of a new grid;
expressions **overwrite** the cells the model reserves for eyes and mouth, and four states are
enough. The crowd stays a silhouette on purpose. A scene's actual panels all live in a file of
their own under `src/story/`, which is also the only place where the game knows anything about
the plot.

**A mission is a row of phases, and a phase sets the table instead of checking** (§5.29).
`core/missions.js` sits next to `events.js` and `modes.js` and not under `story/` for the same
reason that `ui/cutscene.js` knows nothing about “12년”: it's an engine, and the plot is
registered with it by `story/campaign.js`. `enter` puts down blips, interactive points and bus
subscriptions; from there the phase sleeps until the fact it was waiting for arrives, and
`tick` is only for what an event can't say. **Whatever a phase sets up is taken down by the
phase change**: `ctx.on` and `ctx.point` undo themselves, or a mission resumed three times
leaves three subscribers on the same event. The campaign's three rules are wired in there and
not in the missions — **a single blip** (same id, so `setMarker` moves it), **failure restarts
from the last phase** (subscribed to `respawn` and `busted`, not `playerDeath`: when those two
arrive the player has already been moved), **a cutscene is never seen twice** (`seen`, which is
in the save). What goes into the save is the *position* in the story, not the story: ~122
bytes, and restoring **re-enters the phase** instead of skipping it.

**Not everything the story does lives in a phase** (§5.40). A character who answers differently
depending on how far the story has advanced (Jo after M6) is there **always**, with or without a
mission in progress: `MissionSystem.standing(p)` is an interactive point **outside the phases**,
which isn't taken down at the change and has a `when(game)` saying when it applies; and
`MissionSystem.afterRestore(fn)` redoes after every load what `prepare` — which only runs for
the current mission — no longer redoes: an actor definition born in a finished mission doesn't
survive a save. These are the two things the visits of Chun-sik and the clerk also need. A fixed
point can also have a `tick(dt, game)`, which runs every frame (§5.46): it's the place for
whoever, outside any phase, must do something by themselves — Dulchae leaving the waiting room.
The rest of the bus has gained an event, `vehicleSold(v, place, price)`, from which M5 counts the
cars taken away from a yard: **the mission listens, the yard system (`turfs.claim`) decides who
the owner is**.

**Following someone and carrying something aren't missions: they're two systems** (§5.33).
`core/tail.js` keeps **two** reservoirs — “you lost him” and “he saw you” — and when one runs
out it sends `tailLost` or `tailSpotted` on the bus: what that means is up to the mission, which
in M3 resets the phase and in M9 might not even call it failure. `core/carry.js` keeps the
**only** object you can have in your hands, and the one thing distinguishing it from a box in a
notebook is that it can be lost: dying or getting arrested leaves it on the ground at the last
good spot where you were seen — not on the corpse and not in limbo — and you go back from there
to collect it. Both live in the engine because they come back (M6, M9), and both are **one at a
time**, like the blip: two would mean an inventory and a list of targets, two things this game
doesn't have. Underneath, the traffic has learnt only one more thing: a story car can receive
**a destination** (`traffic.sendTo`, §5.30's A* calculated once) and at every junction take the
edge that leads there, instead of choosing at random like all the others.

**A staged room doesn't change the city** (§5.42). M7 and M8 need two places Seoul doesn't have — a
walkable cell and a blind courtyard — and **neither of them is a new shopfront in the generation**
(`jail` and `yard` are in `BUSINESSES` with `where: 'story'`, in no row of `DISTRICT_MIX`: the rng
doesn't shift). The cell is an **invented** shopfront (`id: 'm7-cella'`) in front of the police
station's point; the courtyard is behind a **real** door in Myeongdong via
`shops.stageShop(id, alt)`: same `id`, another floor plan, cached under `stage:<id>`, and `unstage`
restores the previous one. A phase can take over the arrest (`phase.busted(ctx)`) instead of
re-entering, and hide its own box (`phase.quiet`). Whoever walks in a scene on foot uses the
pedestrians' `goto` state (a row of points, `p.goto.arrived`) and `tail.begin` accepts a
pedestrian: the mission passes the thresholds.

**A dialogue isn't a cutscene: it's the same scene, stopped** (§5.29). Half the missions' script
is two-line exchanges *in the place where they happen*, and covering that place with a sheet
removes the only thing that distinguishes them from a panel. `ui/dialogue.js` is the mode that
`core/modes.js` had planned for and nobody had written: world and player stopped as in a menu,
but the city stays drawn under the box — so it ducks less than a cutscene (`duck` 0.4 against
0.12). It can't be skipped: two lines get read.

**And a radio is neither one nor the other: it talks while you drive** (§5.32). 까치 on `91.45`
is the game's third form of speech, and the only one that **stops nothing**: no mode in
`core/modes.js`, no key to advance, the lines scroll at reading speed and the world carries on.
`core/kkachi.js` is the engine and **doesn't know a single line**; `story/kkachi.js` is the
table and doesn't know how they're chosen — the same division as `missions.js` / `m1.js`, and
for the same reason: sixteen calls coming with stages F and G, and none of them must touch the
engine. A row is `{ id, when(game, k), lines }`, and the predicates are checked twice a second
**only while Kkachi can speak**. What a predicate can't read from the game state — “with
witnesses”, “leaving the 병원” — it reads from **recent facts**: the table subscribes to the bus
and writes `k.mark(tag)`, the predicate asks `k.since(tag)`. No game system knows there's a
radio watching it, and it's the second of the two jobs the §5.27 bus was written for. The
script's rules that apply to all calls live **in the engine** — only in the car and only on that
frequency, the real radio always winning, and “interrupted = lost”, which is true because the
call is marked **at the start** and not at the end.

**A named character can be inside a building, and then it isn't streaming that takes care of
them** (§5.29). An `indoor` definition doesn't go through `actors.update` — there `game.peds` is
the people on the floor (§3) — but through `shops.refreshCrowd`, which asks `actors.populate`
who's on this floor of this address. The pedestrian **isn't rebuilt** between one visit and the
next: same wounds, same position, and the same body on the ground. An actor stays even when the
venue is closed, because someone waiting for you waits for you. Whoever doesn't know the floor
plan's coordinates — the normal case, floor plans are generated — passes `place(floor)` and
receives them at the first opening.

**A door can be open because the story says so** (§5.29). `shops.hold` is the exact opposite of
`seal`: the 당구장 opens at 15:00 and M1 starts at 08:24, and without a way to say so half the
campaign would have to be moved to a shop's opening hours. It opens the **address** and not the
floor, because what's open is the front door and the stairs belong to the building; it goes
through `floorOpen`, which is `isOpen` plus this fact, and it goes in the save like the seals.

**A save is migrated, not rejected** (§5.27). Before, a slot with a `v` different from `VERSION`
was thrown away: the first new field anyone added would have erased everyone's game. Now
`readSlot` goes through `migrate`, which applies the steps of `MIGRATIONS` in sequence — for a
new format you write **only the last step**, and whoever comes from three versions ago goes
through them by themselves. A slot *from the future* is still rejected (guessing is worse than
saying “I can't read it”), and the **seed** remains the only reason to really throw one away: a
different Seoul makes the saved coordinates meaningless. Along with this, **who owns what** has
changed: every system has its own `snapshot()`/`restore()` — `Player`, `DayCycle`,
`WantedSystem`, `ShopSystem`, `ActorSystem` — and `save.js` no longer knows what fields they
have, it knows where to put them. Whoever adds a state adds it in their own system and doesn't
touch `save.js`.

**A named character is a pedestrian with a definition that outlives him** (§5.27). The same rule
applies as for the police and NPC life: no new entity, a pedestrian in `game.peds` with
`p.actor`. What `entities/actors.js` owns isn't the pedestrian — it's the **definition**, and
that's the whole difference: the pedestrian is despawned like everyone else (with the wide ring
of those inside an event) and **recreated in his place** when you come back, because the position
lives in the definition; what isn't recreated is **death**, which also lives in the definition,
arrives from the bus (`pedKilled`) and ends up in the save. It doesn't run inside a building,
where `game.peds` is swapped with the people on the floor.

**The route to the blip is the only place where the graph is really traversed** (§5.30). Traffic
chooses at every junction and the police go greedy towards the target: that's enough for a
pursuer, not for a map — on this grid greedy gets into the stubs. `world/route.js` does a real A*
(closed set, costs from `edge.len`, Euclidean heuristic) and costs 0.26 ms in the worst case,
because the whole of Korea's graph is under a thousand nodes. What needs tuning isn't the
calculation but **how often it's redone**: three thresholds (0.4 s, 45 px of the player, 12 px of
the blip), and a new blip is plotted at once. `RouteGuide` **isn't a world system** — it doesn't
move anything and nobody queries it during a frame: the minimap and the map read it, which are
the two surfaces on which it exists. Inside a building it stops by itself, for the same reason as
`police.focus`: a floor plan's coordinates fall in the north-west corner of the map. And when the
destination is in another component of the graph — **Jeju has no edge reaching it** — a dashed
straight line remains instead of an invented road.

**A door can be closed without it being closing time.** `shops.sealed` is something that happened
to *that* shopfront — the shutter with the appraisal seal — and not a property of the business: a
술집 stays a 술집. It goes through `shopOpen`, which was already the only gateway, and it goes in
the save. `game.markers`, on the other hand, had always existed and was read by the HUD and the
map without anyone writing it: now there's `setMarker(id, …)`, with the `id` because the normal
case is **moving** the blip, not accumulating them.

**The police have no entities of their own.** An officer is a pedestrian in `game.peds` with
`p.cop = true` and the `duty` state: `pedestrians.updatePed` asks `police.copBehavior` where to go
and then uses the same steering as everyone else (slopes, collisions, blood, ragdoll: for free). A
squad car is a vehicle in `game.vehicles` with `driver === 'cop'`: `police.driveCar` only writes
`throttle` and `steer`, and the physics is integrated by `traffic.update` — **so `police.update`
must run before `traffic.update`**, and it does in `main.update`. Corollary: squad cars have
`protect = true`, otherwise traffic streaming takes them away mid-chase.

**Traffic reasons in free space, not distance.** All of `driveAI`'s thresholds are **between the
bodies** (`gap = forward − (len + olen) / 2`), never between centres: two touching saloons have
their centres 78 px apart, so a "centre-to-centre" threshold of 78 px means braking after the
collision has happened. Three rules come out of this that must be read together:
`senseAhead` returns a **speed cap** (it follows the speed of whoever is in front, corrected by
the distance error — reducing the desired speed instead generates stop-and-go waves);
`boxBlocked` says whether **beyond** the junction there's room for the whole body, and it's the
rule that stops the junction being plugged; the axis booking says **whose turn it is**, and only
applies where there are no lights — where there are, the lantern already assigns the turn and
adding a booking stops whoever has green. Each of these, on its own, produces a stall: all three
are needed, plus the time limit that unblocks them (§5.10).

**The street reacts (§5.36).** Two channels, chosen to cost almost nothing. **Sirens** are a
*state* and not an event: `TrafficSystem.update` and `PedestrianSystem.update` each collect, every
frame and on their own, the moving squad cars with sirens on (`siren`, `driver === 'cop'`, neither
`blockCar` nor `deployed`), and whoever drives or walks checks them by distance. The **horn** is an
*event*: `game.emit('honk', vehicle)` (the H key and braking in front of the player on foot), and
`pedSystem.hearHonk` responds by querying `pedGrid` — no loop over all pedestrians. Each behaviour
has its own switch in an exported object (`traffic.YIELD.on`, `pedestrians.PED_TUNE.react` and
`.crossSmart`), which a scene changes at runtime to compare. **New invariant:** the pedestrians'
anti-jam valve measures *displacement*, not speed, and the push out of a car body also removes the
velocity component against it (`pedestrians.pushOutOfCars`): without that, whoever is stuck runs on
the spot for ever. Whoever has a task (`errand`) steps sideways for 1.2 s when stuck, because
`life`'s order always points at the same spot and knows nothing of walls.

**Chasing without pathfinding.** At every node `police.chooseEdge` takes the edge whose far end is
closest to the target (greedy, ten comparisons). On an orthogonal grid it almost always gets there;
when it goes wrong the same anti-jam as civilian traffic steps in (stopped 1.6 s → reverse 0.9 s →
`snapToRoad`). Below 460 px, in sight and with the player in a car, it switches to direct ramming.
**Reprojecting `ai.s` on changing edge is mandatory** here too: it's the pitfall traffic already
paid for.

**Wanted = heat + level.** `wanted.heat` accumulates crimes, `wanted.level` is the reading in stars
(thresholds in `LEVEL_HEAT`). It only goes down **by staying unseen**: `police.spotted` (a patrol
within 470/640 px with a clear line of sight, or the searchlight on you) resets `unseenT`, and after
`COOL_TIME[level]` seconds a star drops. Below the first star heat drains by itself at 0.6/s: slow
enough to add up four shots fired in a row, fast enough that a squad car doesn't come for a brawl
from ten minutes earlier.

**Spikes and roadblocks are `vehicleOnly`.** Barriers go into `city.solidGrid` like the stairways:
they stop wheels, and let feet and bullets through. They're born at runtime, so **they must be
removed** when the roadblock is dismantled (`SpatialGrid.removeRect`, added for this purpose):
leaving them in would mean invisible walls for the rest of the game. Spike strips, on the other
hand, aren't in the grid: they're a rectangle checked only against the player's vehicle
(`police.updateSpikes`), because nobody looks at civilian traffic getting a puncture and it would
cost one test per vehicle per frame.

**Light is a veil, not an engine.** The ground is made of cached 512 px tiles: if lighting went
into the drawing, every clock minute would throw away the cache and redraw the city. So the scene
is **always drawn at noon** and at the end (`scene.drawLight`, step 8) a full-screen veil goes over
it: a `multiply` tint for the hour, a warm `lighter` veil for dawn and sunset, an `overlay` one for
wet weather. One thing follows that's worth knowing before being surprised: **everything drawn
after the veil isn't lit** — HUD, map and menus are outside it on purpose, and tint themselves if
needed (`hud.drawMinimap`, `mapview.drawPanel`). And **inside a building there's no veil**: an
interior's light is artificial, an open shop looks the same at three in the morning and at noon.
What changes is whether the switch is on, and the opening hours say that (`floor.openNow`), not
the sun.

**Shadows move in jumps, relief doesn't move at all.** A volume's shadow is a polygon cached on the
building (`b._shadow`): following it continuously would mean a hull per building per frame. The
sun's direction is therefore rounded to a grid (`SUN_STEP`) and shadows are redone only when the
notch clicks — every 30-50 real seconds. The **hillshade** of the ground and of the map instead
stays fixed on `camera.js`'s fixed `SUN`: it's a reading of the relief, not the time of day, and
rotating it would mean invalidating the tile cache. That's why `daycycle`'s shadow vector equals
exactly `SUN` at noon: **noon is the reference frame**, and from there the day moves away forwards
and backwards.

**The shadow vector is interpolated, the angle isn't.** In `KEYS` the light is `(sx, sy)` =
direction times length, not an angle with a separate length. Interpolating the angle, at sunset the
shadow would rotate backwards across the whole day to come back at dawn; interpolating the vector
it shortens until it disappears and reappears on the other side, which is what the sun does when
it passes below the horizon.

**Weather is a chain, not a die.** `NEXT` in `daycycle.js` says what can come after what: from
clear you never go straight to a storm, the sky clouds over first. It's there to avoid a wall of
water appearing in two seconds over a sunny city. The transition lasts 25 s and `blend` goes
**from `weather` (0) to `next` (1)**: getting the direction wrong makes a transition that runs
backwards and ends with a jolt, and it's a bug that reads as correct in the source.

**The siege doesn't restart the city.** Since §5.12 the police keep working while you're inside a
shop, but not because `main` has removed the `if (!this.indoors)` branch: `police.siege` runs,
which is something else. Inside a building `game.peds` is **swapped** with the people on the floor
and `traffic.update` doesn't run, so neither the officers (who are pedestrians) nor the squad cars
(whose physics is integrated by the traffic) would have anyone to move them: the siege moves them,
with a point-and-velocity steering without collisions or grids. The player isn't watching, and on
leaving `snapToRoad` puts the squad cars back on the carriageway. **The wanted level, on the other
hand, stays frozen**: if it cooled inside, the door would become the hiding place that §5.8 had
decided not to make it.

**A single reference point, `police.focus(game)`.** `prune`, `spawnCar`, `spawnFootCop` and
`updateChopper` all read `player.x/y`, and inside a building those coordinates are the floor
plan's (200-470 px), which in the city fall in the north-west corner of the map. Every one that
forgets it sends a unit to Gimpo: a single point to go through is the only possible defence
against that pitfall.

**A contact is a place, not a state.** A gang's 거래책 is recognised by `canDeal`, which looks at
**where he is** — alive, not hostile, inside his fence — and not at `state === 'guard'`. The state
seems safer and closes the stall at the first fright: a car pulling up, a rear-end collision two
blocks away, a distant alarm. And since you reach the 철마파 **by driving**, the version with the
state broke in exactly the case it existed for.

**A yard's owner is written on the yard** (§5.31). `entities/turfs.js` doesn't keep an ownership
table: `claim()` rewrites the fields the territory already had — `gang`, `name`, `hangul`,
`color`, `trade` — and in one go the tag on the tarmac, the rectangles on both maps, the ring
under his men's feet, the stall's price list and the gang of the next men born there all change.
A second truth about the owner would have meant teaching six different places that what they read
is no longer right. The module adds only one field, `held`: **“of the 백호파” doesn't mean
“yours”**, because the yards the father's gang has from the seed don't answer to Jae-min. Only the
difference from the birth owner (`gang0`) goes into the save, and the tag on the ground lives in a
cached tile — whoever changes owner throws away the tiles the yard touches
(`ground.invalidateRect`), not the whole cache.

**Fire burns itself out, the cap is only a safety net.** Every pool can spawn another, but the
offspring is born shorter-lived and weaker than the parent (`× 0.62` of life) and below 1.8 s it
stops spawning: it's those fractions that put out a fire, not `MAX_FIRES`. With only the cap the
fire would stay lit at the maximum allowed as long as there's tarmac. A minimum distance between
two pools is also needed, or the fire piles up where it is instead of spreading — and twenty
overlapping pools are a single pool doing 20× the damage.

**The price of a thing depends on where you buy it.** `shops.MARKETS` is a hand-written table,
seven districts × four categories plus the buyback percentage: a random multiplier on the seed
would be indistinguishable from a wrong price, while these can be explained by looking at the
neighbourhood. The numbers aren't free: put together with the gangs' discount they must keep the
chain **at a loss**, or buying in one place and reselling in another becomes a mint. What the
market really pays for is stuff you didn't buy — ground pickups, dead men's weapons, stolen cars.

**The helicopter lives in the projection.** It flies at `z = 210`, so on screen it's where the
parallax puts it, not above its vertical. Two consequences: you hit it at the projected position
(there's a dedicated case in `weapons.rayCast`, and it's the only target that depends on the
camera), and its burst **doesn't go through the raycast** — a ray grazing the ground plane would
plant itself in the first building. It fires by estimate around the target, and whoever stays
within 13 px takes the hit.

**Audio has two families, and confusing them is the first mistake.** A **one-shot hit** (`shot`,
`explosion`, `ui`) builds two or three nodes, schedules them on the context's clock and dies; a
**continuous bed** (engine, siren, rain, city) is on for ever and what changes is the gain,
written every frame. A sound that depends on a *state* and lasts more than half a second must be
a bed: switching an oscillator back on sixty times a second is costly and clicks. Hits have a cap
(`MAX_VOICES` 24) because a minigun burst inside a fire, with the crowd screaming, would ask for
hundreds — and what would give way is the frame rate.

**The listener is the camera, not the player.** With the sniper rifle's scope the camera slides
towards the cursor, and at that moment what you hear must be what you see. Distance → volume
(beyond 1500 px the sound isn't even built), horizontal offset → panning. Inside a building it
works identically without a line of special cases, because the floor plan's and the camera's
coordinates are the same: only the filters' cut-off changes, which is the wall. A corollary that
has already cost a silent sound: **a sound generated before a `snapTo`** (a door, a teleport)
comes out half of Seoul away and is discarded — it must be called afterwards, as
`shops.stepOutside` does.

**The radio is the only network dependency, and it must be treated as such.** All the rest of the
game is deterministic and offline; `radio.js` isn't. Three constraints follow that apply to anyone
who touches it: it must **never** be on the path of the boot or of a frame (it's entirely
asynchronous and failure-tolerant), it must **never** open a connection nobody is listening to (it
only loads in a car or in a venue that has one) and it must **never** trust a URL (a station that
doesn't respond within 11 s is flagged and skipped). If one day a second piece that goes online
were needed, the same discipline or nothing.

**A suspended audio context isn't harmless.** Until the user touches something the browser keeps
it stopped, and a stopped context has a stopped clock: everything scheduled in it stays queued and
piles up. That's why `audio.ready` checks `ctx.state === 'running'` and not "I've built it", and
while it's false every call to `audio.js` does nothing.

**Space is a third bus, not a property of sounds.** The reverb (§5.21) is **a parallel send from
the `sfx` bus only**: the dry signal keeps reaching the compressor on its own and the convolver
adds the wet to it. Three consequences follow that are worth knowing before touching it. The
first: the beds attached to `sfx` (engine, siren, rotor, tyres) go through it and **that's
deliberate** — an engine booming in an alley is half the effect; those attached to `amb` (rain,
city, wind, sea) don't, and passed through a tail they'd be mud. The second: **a `ConvolverNode`'s
tail can't be changed on the fly**, so the space is switched like the music track — the return is
faded to zero and only then is the buffer replaced. The third: the four impulse responses are
**normalised to unit energy**, so the `wet` values in `SPACES` can be compared with each other;
without that, the tail's length would become a volume.

**A game can be restarted without reloading the page.** The city has nothing to do with it: it's
born from a fixed seed and never changes. What has a life cycle is everything else, and it lives
in three `Game` methods (§5.21): `clearWorld` empties what is streamed (traffic, pedestrians,
police, explosives, effects) leaving aircraft and boats alone, which are born at boot and wouldn't
be recreated by anyone; `newGame` adds the reset of whatever has a state — `Player.reset`,
`DayCycle.reset`, `ShopSystem.reset`, `wanted`, `stats` — and repopulates; `toTitle` is `newGame`
plus the start menu in front. **`save.apply` shares `clearWorld`**: loading and restarting have the
same problem, namely that what's in the street belongs to a game that is about to stop existing.
And systems are **cleaned up**, not rebuilt: scene, HUD, police and saving hold direct references
to the player and his systems.

---
