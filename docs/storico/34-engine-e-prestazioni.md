# Engine and performance: measure per system, only touch what shows

> §5.45 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The modes table: [§5.27](16-impianto-della-campagna.md).

### 5.45 — Stage T4 of the rework: an honest measurement, four savings and three fewer branches

The stage had been agreed as **“measure per system, then only where it shows”**, not as a hunt for
milliseconds. The game runs at 60 fps on real machines: the aim was to know **where** a frame's time goes,
so that the content stages (Act III, endings, corridor) don't spend it blindly. The savings made are the
ones the measurement pointed to and that don't change a pixel on screen.

---

## 1. The measurement: `costo.scene`

Four fixed scenarios: `centro` (Seoul by day, on foot), `inseguimento` (in a car with stars), `notte`
(thunderstorm) and `busan`. They're repeatable because the scene **stops the real loop and drives the frames
by hand** (`update(1/60)` + `render()`), replaces `Math.random` with a fixed-seed LCG and locks the time and
weather. Every interesting method is wrapped in a stopwatch, and for each entry **the best block of 100
frames** after 240 of warm-up is taken: the machine's load dirties the average, the minimum holds.

What it **isn't**: it's JS time in headless mode with software rasterisation, where drawing on a canvas costs
much more than on a GPU. It's for comparing before and after, never for predicting a real machine's fps.
Honest comparison: two trees, runs in simultaneous pairs, at least three pairs. `performance.now()` has a
100 µs resolution, so sums over hundreds of frames hold up and single frames don't.

## 2. What the measurement pointed to

- **`SpatialGrid.queryRect`** was the highest pure-JS entry. It deduplicated results with an object→query
  `Map`, written for every object of every query. Now deduplication is an integer on the object (`_gq`), with
  a single counter for all the grids, because a building sits in both `buildingGrid` and `solidGrid`.
  Point-only grids (vehicles and pedestrians, rebuilt every frame) don't deduplicate at all, because a point
  sits in a single cell. The order of results doesn't change, so nothing that depends on the order changes.
- **The scene's depth queue** (`render/scene.js`) created a few hundred `{t,o,d}` literals every frame: now
  the entries are reused from a pool (`_pool`, `entry`).
- **The ground marks** (`fx.drawDecals`) did save/translate/rotate/restore even a thousand pixels off screen,
  and after a chase the tyre marks number in the hundreds: now those outside the framed rectangle are skipped,
  with a margin equal to their diagonal.
- **`won()`** called `toLocaleString` every frame with the same number, for the HUD: a small cache, cleared
  above 512 entries.

### How much was gained

Three pairs in parallel, the tree before T4 against the tree after (which also contains G1 and the guards
fix: of G1, the drawing only has the fog veil, which is off outside M9), median of the three, ms of JS per
frame:

| Scenario | total `update` | `render.scena` | Note |
| --- | --- | --- | --- |
| centro | 0.67 → 0.61 | 11.4 → 12.4 | drawing swings by ±1 ms between pairs: even |
| inseguimento | 0.84 → 0.81 | 18.6 → 16.8 | this is where off-screen marks weigh: −1.7 ms |
| notte | 0.37 → 0.37 | 14.4 → 12.3 | one pair in three noisy (19 against 12) |

**The gain is small**, and honestly outside the noise only in the chase. That's what the measurement said
before touching anything: the simulation's JS stays under a millisecond, and the rest is canvas drawing,
which in headless mode costs much more than on a GPU. In two pairs out of three the `busan` scenario had
measured a mode other than `play` for a whole block (all zeros): the scene now writes `modi`, the count of
frames per mode, and a result only counts if it's `play: 800`.

## 3. Three fewer branches in `main.js`

`main.update` had three hand-written branches (cutscene, title, dialogue) and `main.render` two. Now the
modes table (`core/modes.js`, §5.27) has three optional fields:

- `step(game, dt)`: the mode takes over the whole update, and closes the frame itself;
- `frame(game, ctx)`: it takes over the whole drawing, without the city underneath (the panels);
- `overlay(game, ctx)`: the city is drawn and then this is drawn instead of the HUD and panels (the title).

A mode without these fields runs like the game. Adding a new one that takes over the frame, like the end
credits of stage H, is therefore a line in the table and not one more `if`.

## 4. Things to know

- **The measurement isn't in CI.** It's run by hand when a stage adds something that runs every frame, and
  compared with the previous tree.
- **The full-screen veils** (light, rain) remain impossible to measure honestly in headless mode, as already
  said in §5.11.
