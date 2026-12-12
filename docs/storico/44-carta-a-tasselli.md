# The tiled map

> §5.55 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.30](19-itinerario-sulla-carta.md) (the route to the blip, which stays as it was) and
> [§5.25](14-mappa-unica-corea.md) (the single texture of Korea, which stays underneath as a fallback).

### 5.55 — Sharp minimap and pause map, navigator waypoints, new avatar

The minimap and the full map cropped the same 1200×1714 px texture for a 16,800×24,000 world: 0.07 px of
map per px of world. The minimap blew up about seventy pixels to 196, the full map at maximum zoom did the
same, and both looked blurry.

- **Tiles** (`world/maptiles.js`). The map is drawn in 256 px pieces straight from the city data, at four
  levels (`LEVELS`: 0.05 · 0.16 · 0.4 · 1 px of map per px of world). `draw(ctx, wx, wy, scale, …)` picks
  the level from the **actual** scale (it reads the context's transform, so it accounts for dpr and for the
  minimap shrunk on mobile), queues the missing tiles and meanwhile covers the holes with a parent that's
  already ready or with the old texture. `tick()`, once per frame in `main.render`, builds them within
  `FRAME_BUDGET_MS` (7 ms); one costs 1.5–2.5 ms. A cache of `CACHE_MAX` (180) tiles, least recently used
  goes first.
- **What's in a tile**, from the bottom: a soft field of land and biomes (`urbanAt`/`biomeAt` on 20×20,
  laid smooth), blocks with their pavement and open spaces (`decor`: lawns, squares, fields, ponds), water
  from `isWater` on 48×48 with a lighter shoreline, piers and forecourts, roads in two passes (first all the
  dark edges, then all the fills: clean junctions), the dashed centre line of the avenues and of the
  expressways at the detailed level, runways, relief, trees (from 0.4 up, in 800 px buckets), buildings with
  a short shadow and a roof barely tinted with their colour, lighter if tall. Palette in `MAP_STYLE`.
- **The relief is no longer soft-light**: on a dark map it lightened everything, roads included, and the
  city looked like it was in fog. Shadows and highlights are two separate veils (black up to α 60, white up
  to 9).
- **Full map** (`ui/mapview.js`). Full screen, it opens centred on the player at neighbourhood scale
  (`OPEN_SPAN` 2600 px of world over the geometric mean of the sides) and the wheel goes out to the whole of
  Korea (`minScale`), zooming around the cursor. Dragging pans, so do WASD/arrows, Q/E or +/− zoom, C
  recentres, L hides the legend. Names appear by scale: the three cities below 0.06, the neighbourhoods
  above, towns from 0.025, metro and places from 0.2–0.3, police stations, hospitals and garages from 0.5,
  shops from 0.85; a collision filter makes them give way to each other. Below 0.05 the service icons
  disappear. A scale bar at the bottom right. The pause menu's preview is `drawPanel`, the same drawing in a
  frame without controls.
- **Navigator waypoints** (`world/waypoints.js`). Up to `MAX_WAYPOINTS` (5), colour tied to the number.
  Right click (press and hold on touch, `HOLD_S` 0.55 s) places or removes one; a still click on a point
  activates it, clicking it again switches it off; a click on the mission diamond gives the navigator back
  to the mission. The new point becomes active. `RouteGuide.pick` prefers the active point to the blip;
  once within 90 px it removes itself. With the map open the world is paused, so the map calls
  `route.update` itself, or a point just placed would stay without a route until it closes. They're saved
  (`waypoints`, optional field).
- **Minimap** (`hud._drawMinimap`). It uses the tiles; in a car it widens with speed from 1,000 to 1,700 px
  of world (`MINIMAP_WORLD_FAST`), smoothed. It shows the points inside the crop and the active one outside
  too, with the tip on the edge and the distance. The route takes the colour of the destination.
- **Avatar.** The circle under the minimap uses the panels' head (`cast:jaemin:head-fermo`, R2); the
  `getHeroPortrait` portrait stays as the fallback without PNGs.
- With the map open the HUD isn't drawn (the map covers everything, and it would request the minimap's
  tiles); its notices remain, `hud.drawToasts`.
