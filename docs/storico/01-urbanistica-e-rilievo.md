# Phase 1.5 — dynamic urban planning and relief

> §5.1–5.3 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.1 Dynamic urban planning

- **Variable spacing per district** (`DISTRICTS[].grid.step`, `citygen.meshAt`). A line's global spacing
  follows the **densest** district it crosses, not the average: a dense grid can be thinned out by
  removing stretches, a wide one can't be made denser afterwards. Gangnam and the piers become wide thanks
  to superblocks, not to the spacing.
- **Superblocks** (`DISTRICTS[].grid.superblock`, `citygen.carveMesh`). A probability per cell, sampled
  on the cell's district. Today ~30% of vertical stretches and ~20% of horizontal ones are removed.
- **Doglegs** (`DISTRICTS[].grid.jog`, `citygen.planDoglegs`). They're cheap because they reuse `on[]`,
  but **only 2–4 appear on the whole map**: they need a ~230 px gap to leave two decent blocks either side
  of the twin, and with the dense grid few gaps manage it. If you want more, the only real lever is
  `MIN_BLOCK` in `planDoglegs`. The narrow strip the twin leaves beside it **isn't waste**: it becomes a
  long, low row of shops (the pavement gets thinner, `pad` in `fillUrbanBlock`), which is exactly how a
  상가 reads from above. Only below 64 px does it become a patch of green.
- **Through alleys** (골목). A block wider than 320 px is cut by a 38–54 px slit of tarmac: it isn't a
  graph road, it's a `yard`. It breaks up the single block and shows up very well from above, without
  touching the graph or collisions.
- **Riverside roads promoted to arterials.** The two roads along the Han are continuous by definition:
  authentic, and it stops the vertical arterials from dead-ending on the embankment.
- **`trimDeadEnds`** shortens stretches that would end where no cross street passes. The only dead ends
  left are the stubs towards the map edge, where the impassable belt is.

### 5.2 Relief

- **`city.elevationAt(x, y)`** (`citygen.makeElevation`): the Han is elevation zero, the ground rises
  moving away from it (~34), two octaves of value noise give the local relief (±23 and ±8), and Namsan is
  a 110-high dome. Deterministic from the seed, no allocations.
- **Hillshade** in the ground tile (`ground.drawRelief`) and in the map texture (`maptexture.drawRelief`):
  a slope rising towards the sun gets lighter. Sampling is low resolution (33×33 per tile) and scaled up
  with interpolation; **the half-step offset in `drawImage` is what makes adjacent tiles line up**, without
  it you see a step at the seams.
- **Taller volumes at altitude**: `scene.projHeight(b) = b.h3d + b.elev`, used both in the extrusion and
  in `buildingShadow` (which is cached: if the two diverge, shadow and volume come apart). `b.elev` is
  computed once during generation; walls, embankments and the belt have `flat: true` and stay at zero
  because their centre means nothing.
- **Slope physics** in `updateVehicle` (`SLOPE_G = 780`, slope capped at 0.14) and, more lightly, on
  pedestrians and the player on foot. Measured on a 20% slope (Namsan), at full throttle after 1 s: **90
  px/s uphill, 179 on the flat, 268 downhill**; in neutral, uphill, you stop in two seconds. It's also why
  the median traffic speed dropped from ~60 to ~46–58: cars going uphill really are slower.

### 5.3 What was left out of urban planning, and why

**Squares and roundabouts** (they need curved edges in the graph) and **non-rectangular blocks** (polygonal
footprints: collisions and façades all different). They were already marked as postponable in the earlier
plan and nothing has changed to make them easier.
