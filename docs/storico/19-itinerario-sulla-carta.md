# The route on the map: the destination and the road to get there

> §5.30 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.30 — A blip you can see, and the road to take to reach it

Stage B (§5.29) had given missions a blip. But the blip was **a four-pixel dot**, the same on the minimap and
the map, and when the destination left the crop it was squashed onto the edge: it said “there's something”
and said neither *where* nor *how far*. In a city with an orthogonal grid and a river through the middle,
“where” and “how far” are the information.

This stage adds no content: it adds **readability**. Three things, in the order they appear on screen — the
destination stands out, the road to get there is drawn, and the distance is written where it's needed.

---

## 1. The route (`world/route.js`)

The road graph had existed since §5.3 and **nobody had ever searched it for a route**: traffic chooses at
each junction (`nextLane`) and the police go greedily towards the target (`police.chooseEdge`), which is all a
pursuer needs. A road to *show* is a different problem: it has to really arrive, and on the Korean grid the
greedy approach slips into the stubs left by `trimDeadEnds` and stays there.

So a real A*, with a closed set, costs taken from `edge.len` and the Euclidean heuristic. It isn't a luxury:
the graph of the whole of Korea is **951 nodes and 1,207 edges**, each node is expanded at most once, and the
worst measured case — Seoul → Busan, thirty junctions of route — costs **0.26 ms**. The four buffers are
indexed by `node.id`, live as long as the object and are marked with a **generation** instead of being
cleared: one computation doesn't touch a thousand cells to rewrite thirty.

The real cost isn't the A*, it's **how often you redo it**, and there are three thresholds:

- `RECALC` 0.4 s — below it, you keep what you have;
- `MOVED` 45 px of the player — standing still talking, the route is **never** recalculated;
- `TARGET_MOVED` 12 px of the blip — and a new blip is traced **straight away**, without waiting for
  `RECALC`: half a second's delay on a phase change shows.

Measured over twenty seconds of play on foot: **23 recalculations, 2.7 ms in all**. At 60 fps that's 0.013 ms
per frame.

Two things the route does that seem like details until you look at the map. First: **the first and last nodes
are trimmed** when they're behind you — the junction just passed and the one beyond the door produce two
backward segments that on screen read as a route error, not as the graph's geometry. Second: when the
destination is in another component of the graph, `solve` returns `null` and the **straight line** remains,
with shorter dashes so it doesn't read as a road. It isn't a fallback: **no edge reaches Jeju** (§3), and it's
right that the map says so instead of inventing a bridge.

`RouteGuide` isn't a world system — it moves nothing and nobody queries it during a game frame. It's read by
the minimap and the map, which are the two surfaces on which it exists. It runs in `main.update` **right
after `missions.update`**: a phase that has just changed has already moved the blip, and the route drawn in
that frame is already the new destination's.

**Inside a building it stops by itself.** A floor plan's coordinates are small and in the city they fall in
the north-west corner (§3): a route recalculated from there would start from Gimpo. The one you came in with
stays, which is also the one you need as soon as you come out. It's the same trap already paid for by
`wanted.add` and `police.focus`, and the defence is the same — a single point to go through.

## 2. How it reads (`ui/hud.js`, `ui/mapview.js`)

Three shared primitives, exported from `hud.js` as `roundPath` already was, because the minimap and the full
map must draw **the same thing** at two different scales:

- **`drawRoutePath`** — three passes on the same track: a dark outline (a yellow line on a yellow road
  disappears), a muted fill that says *where* you go, and on top the dashes that **flow towards the
  destination**. On a still map that movement is the only thing that says which way to go, and it costs one
  number (`lineDashOffset`).
- **`drawMissionPin`** — a diamond with a pulsing halo. The shape isn't decorative: on the map squares are
  shops and police stations, circles are metro and squad cars, triangles are landmarks. A diamond doesn't
  belong to anyone yet.
- **`drawEdgeArrow`** — when the destination is outside the minimap's crop, a tip on the edge that **points
  at the destination** with the distance written beside it. Two details paid for on screen: the tip sits
  16 px inside the edge (in the corner the crop is rounded and a tip resting on the vertex gets cut in half)
  and the label goes **towards the centre** of the map — under the tip, on the bottom edge, it ends up
  outside the crop.

The distance appears in three places and means two different things, on purpose: next to the tip on the
edge and in the mission box it's the distance **as the crow flies** (how far the thing is), in the full map's
column it's the **road to cover** (how far you drive), with a label that says so. When the roads don't get
there, the label becomes “as the crow flies” instead of making a straight line over the sea look navigable.

**An interior's floor plan has its points too.** Inside a building the minimap is the floor plan
(`hud.drawFloorPlan`) and the street blip stays outside the door: the phase's points that count *here* —
those for which `missions.pointHere` is true — appear on it with the same diamond. Without that, M2's third
pledge is groped for in a six-metre room.

## 3. What **hasn't** changed

The decision taken with the user stands: **a single blip, on the mission in progress**, no list of errands on
the map ([`storia/08-domande-aperte.md`](../storia/08-domande-aperte.md), point 3). No destinations are added
here: the one there is is made readable.

The points of the current phase that are on the street are drawn **only if they aren't already under the
blip**, and the normal case is that they are (you collect where you go in). It's the line that will make a
second destination appear by itself the day a phase has two, without anyone having to come back here.

## 4. How to check it

`.claude/tools/scenes/itinerario.scene` (§9) doesn't just measure: it **asserts**, and every `false` entry is
a defect. The route starts from the player and ends *on* the destination (not near it), is never shorter than
the straight line nor longer than two and a half times it, has no jumps over 1,800 px between two consecutive
points (above that, two points aren't an edge), recalculation stays under half a millisecond, Jeju stays as
the crow flies, inside a shop it isn't recalculated, and without a blip no stray line is left hanging.
