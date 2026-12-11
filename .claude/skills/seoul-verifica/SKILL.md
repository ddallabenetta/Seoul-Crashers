---
name: seoul-verifica
description: Verify a change to Seoul Crashers by really running it in a headless browser — fps, traffic health, wanted level and police state, screenshots, console errors. Use it every time you've touched something under src/ and before saying a change works, and when you need to reproduce a behaviour (a chase, an explosion, a traffic jam) without a screen.
---

# Verifying a change

The game has no unit tests and doesn't want any: it's a canvas running at 60 fps. Verifying means
**starting it and looking inside**. Several bugs in this project (cars stopped with the throttle
floored, invisible signs, a stretched street lamp) were invisible in the source and obvious on
screen — rereading the code would never have found them.

## The tool

`.claude/tools/probe.mjs` starts a static server on a free port, opens headless Chromium, waits for
the boot and then runs whatever you ask inside the page. **It exits with code 1 if the page raised
a JS error or logged a `console.error`**, so it also works as a plain check after a change.

```bash
# the bare minimum after touching src/: does it start? are there errors?
node .claude/tools/probe.mjs --seconds 5 --eval "game.loop.fps"

# a look
node .claude/tools/probe.mjs --seconds 6 --shot /tmp/seoul.png
node .claude/tools/probe.mjs --seconds 6 --shot /tmp/hud.png --zoom 2 --clip 420,590,440,110
```

Options: `--seconds N` (seconds of play before evaluating), `--eval "expr"` (repeatable, `game` in
scope, prints JSON), `--script file.js` (an async function body: it's for **setting up the scene**),
`--shot`, `--clip x,y,w,h`, `--zoom N`, `--size WxH`, `--menu`.

Since §5.18 the game opens on a **title menu**. The probe skips it by itself (`?autostart=1`): a
scene must find the game on the street, or the player responds to nothing because `player.update`
isn't called. `--menu` leaves the title on screen — it's only for photographing it, trying
"Continue" and measuring the music theme.

## Setting up a scene

An injected script can arm the player, raise the stars, teleport, wait. `game` is available inside,
you can `await import('/src/...')` and you can wait: the loop keeps running while you wait.

```js
// /tmp/scene.js — five stars and a grenade in the middle of the street
const pl = game.player;
const W = await import('/src/entities/weapons.js');
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
for (const id of W.WEAPON_ORDER) pl.giveWeapon(id, 40);
game.wanted.add(200, game);
pl.setWeapon('grenade');
pl.fireCd = 0;
pl.aimX = pl.x + 240; pl.aimY = pl.y;
pl.angle = pl.aimAngle = 0;
pl.attack(game, W.WEAPONS.grenade);
await wait(3);
return { blasts: game.stats.blasts, stars: game.wanted.level, hp: Math.round(pl.hp) };
```

```bash
node .claude/tools/probe.mjs --seconds 3 --script /tmp/scene.js --shot /tmp/scene.png
```

**Three pitfalls that make something that works look broken.** Each one costs an hour:

- The grids (`game.pedGrid`, `game.vehicleGrid`) are **rebuilt every frame**. If you teleport an
  entity and shoot in the same instant, the grid still has the old position and the shot "misses".
  After a teleport, wait a frame (`await wait(0.05)`).
- **Don't set `player.angle`**: on foot it's rewritten every frame towards the cursor. To aim, move
  the mouse — `game.input.mouse.x/y`, in screen pixels:
  `const s = game.camera.worldToScreen(wx, wy); game.input.mouse.x = s.x; ...`
- After teleporting the **player**, the camera gets there with damping: the world→screen conversion
  from an instant earlier is no longer valid, and the aim points elsewhere. Call
  `game.camera.snapTo(pl.x, pl.y)` and wait a tenth of a second before aiming.

## The measurements that matter

```js
// traffic (wait 90 s: the prewarm clump takes a minute to clear)
const ai = game.vehicles.filter(v => v.driver === 'ai');
const sp = ai.map(v => Math.abs(v.speed)).sort((a, b) => a - b);
({ fps: game.loop.fps, n: ai.length, stop: sp.filter(s => s < 8).length,
   move: sp.filter(s => s > 25).length, med: Math.round(sp[sp.length >> 1]),
   why: ai.filter(v => Math.abs(v.speed) < 8).reduce((a, v) => (a[v.ai.why] = (a[v.ai.why]||0)+1, a), {}) })
```

Healthy: `n ~49`, `move 31-35`, `stop < 15`, `med 46-58`. `why: libero` on a stopped car means
**physically stuck**, and it's the symptom to chase.

```js
game.city.stats            // 424/796/119/179/261/3/8 + shops 139/venues 369/garages 5
game.wanted.level          // stars
game.police.cops.length    // ≤16 at five stars; squad cars ≤6, roadblocks ≤3, spike strips ≤2
game.projectiles.count     // explosives in flight + mines + pools of fire
game.indoors               // inside a shop: half the systems are NOT running
```

The first seven numbers in `city.stats` only change if you moved an `rng` call in generation; the
last three come from a separate rng (`placeShops`) and only move if you touch that.

## Verifying an interior

Inside a building nothing of the city runs: traffic, pedestrians, police, wanted level and pickups
are frozen, and `game.area()` returns the floor plan instead of the city. So a test on an interior
is **not** done by waiting for the world to settle: you go in and look straight away.

```js
// /tmp/interior.js — enter the nearest shop, go up a floor, see what's there
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const pl = game.player;
const shop = game.city.shops.find((x) => x.biz.length >= 3);
pl.x = shop.x; pl.y = shop.y;
game.shops.enter(shop, game);
await wait(0.2);
game.shops.useStairs(1, game);
await wait(0.2);
const f = game.shops.floor;
return { venue: f.biz.id, room: [f.w, f.h], walls: f.walls.length,
         furniture: f.furni.length, people: f.people.length, till: !!f.till,
         actions: game.shops.actions.map((a) => `${a.key}: ${a.text}`) };
```

What to look at, and what it means if it's wrong:

- **`furniture` under 4** = an empty floor plan. It's almost always `put()` discarding everything
  because the piece steps on a stairwell: floor plans must use `f.band` and `f.body`, not the whole
  area.
- **`actions` empty** while standing at the counter = the venue has no `shop` in the catalogue, or
  you're further away than `DESK_REACH` (54 px).
- **A screenshot is worth double here**: the camera frames the whole room (`roomZoom`), so a wrong
  floor plan shows up all at once.
- After `leave()`, `game.projectiles.count` must be **0**: explosives don't go through the door, and
  a mine left armed lives in coordinates that, outside, fall in a corner of the map.

The full expected values are in `docs/verifica.md` (§1) and `docs/parametri.md` (§8). Always compare
them **before and after** the change: headless, absolute fps are lower than on a real machine (48-54
instead of 60), so the delta counts, not the number.

## Verifying audio

`probe.mjs` starts Chromium with `--autoplay-policy=no-user-gesture-required`, so audio **can be
measured headless too**: just call `game.audio.unlock()` at the start of the scene (in the real game
the first click does it). You don't listen, you measure — an analyser attached to the master gives
the RMS and the peak:

```bash
node .claude/tools/probe.mjs --seconds 2 --quiet \
  --script .claude/tools/scenes/audio-census.scene
```

`game.audio.stats` is the console snapshot: context state, live voices (cap 24) and the gain of each
continuous bed. If the state isn't `running`, nothing has started and every other measurement is
zero for a reason unrelated to the change. Details and thresholds in `/seoul-suono`.

## Rule

Don't say a change works if you haven't seen it work. A screenshot or a measurement in the final
message is worth more than three paragraphs of explanation.
