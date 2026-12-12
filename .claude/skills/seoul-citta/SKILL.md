---
name: seoul-citta
description: Touch Seoul Crashers' city generation — street grid, blocks, buildings, street furniture, terrain height, graph and lanes — without breaking the seed's determinism or the traffic. Use it when the request is about urban layout, streets, junctions, blocks, alleys, stairways, relief, the map or "the city should…".
---

# Touching generation

The city is born from `new Rng(20260730)` in `citygen.generateCity`. Two consequences govern all
the work in here:

**1. Any extra `rng` call (or one fewer, or one moved) redraws all of Seoul downstream.** It isn't
a bug and it's sometimes unavoidable, but you need to know: after the change the counts won't match,
and the traffic tuning has to be redone. If you can get the same effect **without consuming a
different rng** (computing from data already generated, like `city.hospitals`), do that.

```bash
node .claude/tools/probe.mjs --seconds 4 --eval "game.city.stats"
# expected, current seed: buildings 424, props 796, blocks 119, nodes 179, edges 261,
# doglegs 3, stairs 8   (+ game.pickups.items.length = 43)
# shops 139, venues 369, garages 5 come from an rng of their own (`placeShops`, `placeGarages`,
# created AFTER generation): they only move if you touch those two functions.
```

`placeShops` is the example to copy when you need to add things to the city without redrawing it:
it runs at the end of `generateCity`, builds its own `new Rng` and only reads data already
generated (`b.edges`, `b.h3d`, `city.hospitals`).

**2. Never `Math.random()` in generation.** It's only fine in runtime effects.

## The mental model

The grid **isn't geometry, it's data**: `vLines`/`hLines` are lines with a centre, a width, an
arterial flag and an `on[]` array — `l.on[j]` says whether that line exists in cell `j`. Tarmac,
graph edges, blocks, road markings and stripes all derive from `on[]`. Three different phenomena
are the same mechanism: **superblocks** (a stretch switched off), **offsets** (the street switches
off halfway and a twin switches on), **the river** (verticals switched off where the Han runs).
*If you add a new phenomenon, express it in `on[]`* — downstream there are no special cases, and
none should appear.

Blocks are **only rectangles**, from a greedy merge of the free cells. It's an intended constraint:
collisions, terrain tiles, pedestrian pavements and car parks all assume rectangles. Polygonal blocks
are a job of a different scale.

The terrain stays **drawn in plan**: the height difference is read from shading by slope, the
projection height of volumes (`h3d + elev`) and the physics of climbs.

## Checklist

- When changing something visible in the terrain: **invalidate the tile cache**,
  `game.scene.ground.tiles.clear()`, otherwise you're looking at the old drawing and you'll go mad.
- A new solid that must stop cars but not feet goes into `city.solidGrid` with
  `vehicleOnly: true` — and whoever queries the grid on foot must skip it: there are three places
  (`player.resolveCollisions`, the anti-wall block in `pedestrians.updatePed`, the rays in
  `weapons.rayCast`/`hasLineOfSight`). If it is created at runtime it also has to be **removed**
  (`SpatialGrid.removeRect`): leaving it in means invisible walls for the rest of the game.
- After touching the grid, check the dead ends: there must be 0-2 of them and **only on the map
  edge** (x or y ≈ 188).

```js
game.city.graph.usableNodes.filter(n => n.out.length === 1).map(n => [n.x|0, n.y|0])
```

- The geometry of roads and vehicles is **coupled**: narrowing the carriageways or widening the
  vehicles makes two cars crossing each other collide, and traffic jams. Boulevard 144 px (2 lanes
  each way at 18 and 54), street 76 px (one at 19).
- Then measure traffic for at least 90 s and compare with the same scenario before the change (see
  `/seoul-verifica`): the honest way is a `git worktree add /tmp/base HEAD` and running the same
  scene on both trees.
