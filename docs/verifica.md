# Verification and diagnosis

> §1 of the project. General index and reference map: [HANDOFF.md](../HANDOFF.md).

**If you have no screen** (agent, remote session, CI), the game can be started and queried
headless — it's the normal way to verify, see §9:

```bash
node .claude/tools/probe.mjs --seconds 5 --eval "game.city.stats" --shot /tmp/seoul.png
```

> **Watch out for the module cache.** `python3 -m http.server` doesn't send `Cache-Control`, so the
> browser applies heuristic freshness: a file touched days ago is considered valid for days and **the
> changes you've just made aren't loaded**, not even with a reload. The symptom is sneaky: the page
> starts, gives no errors, and behaves as before.
>
> The remedy that always works, from the console before reloading, is to force revalidation of every
> module and then reload (`cache: 'reload'` also updates the cache entry, which `location.reload()`
> doesn't):
>
> ```js
> const files = [...document.querySelectorAll('script[src]')].map(s => s.src);
> // or the full list of modules; then:
> await Promise.all(files.map(f => fetch(f, { cache: 'reload' })));
> location.reload();
> ```
>
> One-off shortcut: changing origin (`http://127.0.0.1:8123` instead of `localhost`) gives a clean
> cache. It only works for the first round, though — files touched **after** that load fall behind
> again. Don't try `127.0.0.2`: on macOS that loopback alias doesn't exist and the request hangs.

### Does the single map still hold? (§5.25)

Before saying a change to the geography works, the check that counts is **where you can get by
driving**. A breadth-first visit on the graph tells you in a second, and catches the mistake you
can't see on screen: one edge too many that turns Jeju into a peninsula.

```bash
node .claude/tools/probe.mjs --seconds 0 --quiet \
  --script .claude/tools/scenes/korea-census.scene
```

The invariants to defend:

| | expected |
| --- | --- |
| Seoul and Busan nodes reachable on wheels from Seoul | **all** (306/306 and 177/177) |
| Jeju nodes reachable on wheels | **zero** out of 294 — it's an island |
| corridor and expressway bed | dry |
| southern sea, Busan–Jeju channel, East Sea | wet |
| road markings without tarmac underneath | **zero** (`marks` and `segments` must stay aligned) |
| carriageway samples in the water | **zero** |
| walls on the Seoul → Busan route | **zero** (`citygen`'s belt has to be removed at the merge) |

The exact counts shift with every extra `rng` consumed in generation (see determinism in
`CLAUDE.md`): what mustn't change are the **ratios** — everything reachable on the mainland,
nothing on Jeju.

To look at it rather than count it, the full-screen map is the most informative view:

```bash
node .claude/tools/probe.mjs --seconds 2 --shot /tmp/korea.png --size 1400x900 \
  --script /dev/stdin <<'EOF'
game.mapView.open = true; game.paused = true;
await new Promise((r) => setTimeout(r, 300));
EOF
```

---

### Quick check that everything runs

`F3` in game shows fps, entities, position. From the browser console `window.game` is exposed:

```js
// traffic state, snapshot
const ai = game.vehicles.filter(v => v.driver === 'ai');
const sp = ai.map(v => Math.abs(v.speed)).sort((a, b) => a - b);
({ fps: game.loop.fps, n: ai.length,
   stop: sp.filter(s => s < 8).length, move: sp.filter(s => s > 25).length,
   med: Math.round(sp[sp.length >> 1]),
   why: ai.filter(v => Math.abs(v.speed) < 8).reduce((a, v) => (a[v.ai.why] = (a[v.ai.why]||0)+1, a), {}) })
```

`ai.why` is `incrocio` (waiting for green, its turn or for the exit to clear) / `coda` (queued) /
`curva` (bend) / `sblocco` (forcing its way out of a jam, §5.10) / `libero` (free). **`libero` on a
stopped vehicle means it's physically stuck**: that's the symptom to chase.

> ⚠️ **This snapshot is no longer a verdict on traffic.** Since cars keep a real safety distance
> (§5.10) they stop at lights and queue *by design*: `stop 20-30` out of 44 vehicles is normal, and
> before §5.10 it was `stop 3-6` only because cars drove through each other. What counts is **how far
> they travel**, and to measure that there's `.claude/tools/scenes/traffic-census.scene` (§9):
> collisions per minute, type of collision and px travelled per minute per vehicle, over five
> different areas.
>
> ```bash
> node .claude/tools/probe.mjs --seconds 0 --quiet \
>   --script .claude/tools/scenes/traffic-census.scene
> ```
>
> Reference values (headless Chromium in a container, 170 s over 5 areas), measured side by side with
> `git worktree add /tmp/base origin/main`:
>
> | | `main` before §5.10 | now |
> | --- | --- | --- |
> | collisions per minute | 235–266 | **36–40** |
> | of which rear-end (over 170 s) | 358–414 | 6–8 |
> | median flow (px/min per vehicle) | 4047–4245 | 3450–3811 |
> | vehicles practically stopped | 0–5 out of ~230 | 11–12 out of ~190 |
>
> **Absolute numbers depend on the machine: only compare them side by side**, and they're ranges
> over two runs because this scene changes area on wall-clock time, not simulation time: under a
> different load the teleports land at different moments. The orders of magnitude are stable though —
> a 10% difference means nothing, a 200% one does. **Measured on purpose in §5.12: two runs of the
> exact same configuration differ by ~7% on flow and twice that on stopped vehicles.** That's the
> threshold below which there's nothing to read, and once it was already enough to make noise look
> like a result. Watch out for one more thing: **any** change to driving shifts the trajectories and
> therefore changes the scenario, which is why it's measured over five areas and not one (on a single
> one the count of stopped vehicles jumps from 0 to 10 without the driving law getting better or
> worse — I lost half a session over it).

**Wait at least 90 s before judging.** The `prewarm` injects 72 cars even in the field of view: if
the player stays still there the clump is never despawned (`hopeless` requires `outsideView`) and it
takes ~1 minute to thin out.

`med` swings quite a bit: it depends on how much traffic is going uphill — and how much is on the
countryside provincial roads, where you travel much faster. The slope alone is worth ~15 px/s of
median, and you can check it by switching it off live:

```js
window._elev = game.city.elevationAt; game.city.elevationAt = () => 0; // A/B: slope off
game.city.elevationAt = window._elev;                                  // restore
```

After touching generation, also check the health of the grid:

```js
// real dead ends: Seoul has 16 and they're all on the edge (x/y ≈ 238 or 6928)
game.city.graph.usableNodes.filter(n => n.out.length === 1).map(n => [n.x | 0, n.y | 0])
// how much street the superblocks removed, and how many offsets were created
game.city.stats // { buildings, props, blocks, nodes, edges, doglegs, stairs }
```

Expected values with the current seeds (§5.24): Seoul `7200×7200`, 842 buildings, 1987 props, 234
blocks and graph `306/479`; Busan `6400×5600`, 741 buildings, 1456 props, 150 blocks and graph
`177/300`; Jeju `5400×5400`, 377 buildings, 1376 props, 226 blocks and graph `294/425`. They are
three deterministic generators with distinct topological signatures: Busan and Jeju don't call
`generateCity`. Seoul has 16 stations; the other two 7 each. Every station must have an
`entrance.visible`, a solid `metro_entrance` prop and an arrival point that's dry, clear and off the
road.

For the route to the blip (§5.30):

```js
// where the map is leading, how long the road is and how many stretches it's made of
({ target: game.route.target, points: game.route.points.length,
   road: Math.round(game.route.length), asTheCrowFlies: game.route.direct })
// cold test: a distant blip and the route recalculated by hand
game.setMarker('mission', game.player.x + 2400, game.player.y + 2600, { label: '당구장' });
game.route.build(game, game.route.pick(game));
```

`direct: true` **isn't a defect**: it means the roads don't get there, and it's the right answer for
Jeju and for a blip in the middle of the sea. `points: 0` with an active mission is: either there's no
blip, or you're inside a building (the route stops there on purpose, §3). The full check, with the
assertions and the cost of the worst case, is `.claude/tools/scenes/itinerario.scene` (§9).

For the yards (§5.31):

```js
// who runs where, and how much there is to collect
game.city.turfs.map((t) => `${t.place}: ${t.hangul}${t.held ? ' (yours)' : ''} · ${Math.round(t.pot)}`)
// cold test: a yard changes hands without a shot fired
game.turfs.claim(game.city.turfs[0], 'baekho', game, 'deal')
```

If the tag on the ground stays the old colour, it isn't the `claim`: it's the terrain tile cache
(§4). The full check, with the save round-trip and the assertions, is
`.claude/tools/scenes/cortili.scene` (§9).

For regions and the metro (§5.22-5.24):

```js
// identity and consistency of the active region
({ region: game.city.region, buildings: game.city.buildings.length,
   blocks: game.city.blocks.length, nodes: game.city.graph.usableNodes.length,
   shops: game.city.shops.length, landmarks: game.city.landmarks.length,
   stations: game.city.transitStations.length })

// every exit must be within the borders, dry, off the road and outside solids
game.city.transitStations.filter((s) =>
  s.arrivalX < 0 || s.arrivalY < 0 || s.arrivalX > game.city.w || s.arrivalY > game.city.h ||
  game.city.isWater(s.arrivalX, s.arrivalY) || game.city.isOnRoad(s.arrivalX, s.arrivalY) ||
  game.city.solidGrid.queryCircle(s.arrivalX, s.arrivalY, 12).some((o) =>
    s.arrivalX > o.x - 12 && s.arrivalX < o.x + o.w + 12 &&
    s.arrivalY > o.y - 12 && s.arrivalY < o.y + o.h + 12))
// expected: [] in all three regions

// every station has a physical entrance tied to the map marker
game.city.transitStations.filter((s) =>
  !s.entrance?.visible ||
  !game.city.props.some((p) => p.stationId === s.id && p.type === 'metro_entrance' &&
    p.solid && p.collisionW === s.entrance.w && p.collisionH === s.entrance.h))
// expected: []

// the physical edge must exist at all four corners
[[1, 1], [game.city.w - 1, 1], [1, game.city.h - 1],
 [game.city.w - 1, game.city.h - 1]].filter(([x, y]) =>
  !game.city.solidGrid.queryCircle(x, y, 1).some((o) => o.isBoundary))
// expected: []

// cold region change; keeps inventory and clock, rebuilds the city systems
game.travelTo('busan'); game.travelTo('jeju'); game.travelTo('seoul');
```

Expected values in the order buildings / blocks / nodes / edges / shops / landmarks / stations:
Seoul `842 / 234 / 306 / 479 / 240 / 21 / 16`, Busan `741 / 150 / 177 / 300 / 140 / 6 / 7`, Jeju
`377 / 226 / 294 / 425 / 129 / 8 / 7`.

Minimum browser check: in Seoul find the `M · 지하철` sign outside the lanes, check it can't be walked
through, press `E`, watch the passengers move, buy at the kiosk and walk through the turnstiles to the
platform. The board only opens in front of the train. Then travel to Busan and Jeju and open both maps:
Busan shows the bay/Nakdong and Jeju the sea on all four edges. The local hooks are
`?regiontest=busan|jeju`, `?metrotest=entrance|kiosk|platform` and `?edgetest=east`; they're only for
tests and don't change the normal path. The console must stay free of errors. The turnstiles must
refuse entry with at least one star.

After any change to generators, landmarks or street furniture, the `isOnRoad` query alone isn't
enough: run a rectangular audit with `roadclearance.rectIntersectsRoad`, including the width and
rotation of every volume. The expected result is zero for ordinary buildings, solid props and the 30
metro entrances in all three regions.

For combat:

```js
// player state
const p = game.player;
({ hp: p.hp, weapon: p.weapon, shots: p.shots, weapons: [...p.owned], dying: p.dying })
// who's after you, and how many bodies are left around
({ hostile: game.peds.filter(q => q.hostile).length,
   bodies: game.peds.filter(q => q.dead).length,
   blood: game.fx.decals.filter(d => d.type === 'blood').length })
```

For the chase (stage B). `F3` shows the same things in two lines.

```js
// wanted: heat, sighting, escape timer
({ stars: game.wanted.level, heat: Math.round(game.wanted.heat),
   seen: game.wanted.seen, escape: +game.wanted.unseenT.toFixed(1),
   cooling: +game.wanted.cooling.toFixed(2) })
// units in the field and how far away they are
const P = game.police, pl = game.player, d = o => Math.round(Math.hypot(o.x - pl.x, o.y - pl.y));
({ officers: P.cops.map(d).sort((a,b)=>a-b), squadCars: P.cars.map(d).sort((a,b)=>a-b),
   deployed: P.cars.filter(v => v.deployed).length,
   roadblocks: P.blocks.length, spikes: P.spikes.length, helicopter: !!P.chopper })
// cold test: five stars at once (and then back to clean)
game.wanted.add(200, game);   game.wanted.reset();
```

Healthy values at 5 stars: `officers ≤ 16`, `squadCars ≤ 6`, `roadblocks ≤ 3`, `spikes ≤ 2`. If they
grow beyond that, a cap in `police.reinforce`/`addCop` has broken. With `stars 0` everything must go
back to zero within a couple of seconds (`standDown`).

For shops and interiors (phase 3):

```js
// where you are and what's in the room
({ indoors: game.indoors, venue: game.shops.floor?.biz.id,
   floor: game.shops.active && `${game.shops.active.cur + 1}/${game.shops.active.floors.length}`,
   people: game.shops.floor?.people.length, till: game.shops.floor?.till,
   actions: game.shops.actions.map((a) => `${a.key}: ${a.text}`) })
// cash and counts
({ money: game.player.money, outfit: game.player.outfit,
   robberies: game.stats.robberies, visits: game.stats.visits })
// cold test: enter the nearest shop and go up a floor
(() => { const p = game.player;
  const s = game.city.shops.reduce((b, q) =>
    Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y) ? q : b);
  game.shops.enter(s, game); game.shops.useStairs(1, game); return game.shops.floor.biz.id; })()
```

`game.indoors` is the right question to ask almost always: if it's true, traffic, pedestrians, the
wanted level and pickups **aren't running**, and `game.area()` returns the floor plan instead of the
city. **There are two exceptions**: the clock, which runs anyway (§5.11), and the police, who since
§5.12 besiege the door instead of disappearing — but with a reduced version of themselves
(`police.siege`), not by restarting the city.

For gangs, the market and the siege (§5.12):

```js
// a gang's stall: who the contact is, and what it sells today
const t = game.city.turfs[0];
const S = await import('/src/entities/shops.js');
({ gang: `${t.hangul} ${t.trade}`, contact: !!game.shops.dealerOf(t),
   goods: game.shops.dealerOf(t) ? S.gangStock(t, game).map((i) => `${i.label} ${i.price}`) : [] })
// you only deal empty-handed and without stars: with the bat in hand the stall disappears
game.shops.actions.map((a) => `${a.key}: ${a.text}`)
// how much the same thing costs in the seven neighbourhoods
S.MARKETS && Object.entries(S.MARKETS).map(([k, m]) => [k, m.guns, m.pawn])
// siege: go in with four stars and see who you find at the exit
game.wanted.add(100, game); game.shops.enter(game.city.shops[0], game);
// ... a few seconds ...
game.shops.leave(game);
const dp = (o) => Math.round(Math.hypot(o.x - game.player.x, o.y - game.player.y));
({ officers: game.police.cops.map(dp).sort((a, b) => a - b),
   squadCars: game.police.cars.map(dp).sort((a, b) => a - b),
   patrolBoats: game.police.boats.length })
```

For pedestrians against stationary bodywork (§5.21):

```js
// nobody must be stuck, and nobody inside a car
({ stuck: game.peds.filter((p) => p.stuckT > 1).length,
   insideACar: game.peds.filter((p) => !p.dead && game.vehicleGrid
     .queryCircle(p.x, p.y, 60).some((v) => !v.driver && Math.hypot(p.x - v.x, p.y - v.y) < 14)).length })
```

`insideACar` **must be 0**: it isn't a tuning, it's an invariant. For the real measurement, over 880
samples in four areas, there's `.claude/tools/scenes/walkers-census.scene` (§9).

For acoustic spaces and voices (§5.21):

```js
// which space is playing, and how much return there is in the middle of the scene
game.audio.unlock();
game.audio.stats     // { …, spazio, verso, riverbero } (space, heading to, reverb)
// where you are, without waiting for the periodic reading (one every 0.3 s)
game.audio.pickSpace(game)
// force one: the change goes through a fade, it isn't immediate
game.audio.wantSpace = 'alley';
// the four voices, and who has them
(async () => { const A = await import('/src/core/audio.js'); return Object.keys(A.SPACES); })()
game.peds.reduce((a, p) => (a[p.voice] = (a[p.voice] || 0) + 1, a), {})
game.audio.scream(game.camera.cx, game.camera.cy, 'anziano');
```

`spazio: null` means the audio context never started (`updateSpace` only runs with the context on):
you need `unlock()`. `verso` different from `spazio` means it's in the middle of the change. For
measured tails there's `.claude/tools/scenes/reverb-census.scene` (§9).

For a new game and going back to the title (§5.21):

```js
// from scratch without reloading the page; `toTitle` is `newGame` plus the menu in front
game.newGame();   game.toTitle();
// what must go back to how it was
({ money: game.player.money, weapons: game.player.owned.size, hp: game.player.hp,
   hour: +game.dayCycle.hour.toFixed(1), weather: game.dayCycle.weather.id,
   stars: game.wanted.level, km: Math.round(game.stats.distance),
   started: game.started, vehicles: game.vehicles.length, peds: game.peds.length })
```

Expected after `newGame`: ₩60,000, 2 weapons, 100 HP, 8:24, `clear`, 0 stars, 0 km, and the city
repopulated (~60 vehicles, ~40 pedestrians). `started` stays true with `newGame` and becomes false
with `toTitle`.

For saving (§5.15) and arrest (§5.16):

```js
// what's in the three slots, without loading them
const S = await import('/src/core/save.js');
[0, 1, 2].map((i) => { const d = S.readSlot(i); return d && S.describe(d, game); })
// the three autosave generations: 0 is the most recent (§5.21)
[0, 1, 2].map((g) => { const d = S.readSlot(S.AUTO_SLOT, g); return d && S.describe(d, game); })
// write, reload, delete (in game: ESC → Saves)
S.writeSlot(0, game);   S.apply(game, S.readSlot(0));   S.clearSlot(0);
// how much it really weighs, and what's inside
JSON.stringify(S.snapshot(game)).length / 1024
// arrest: the frame's condition and the handcuff timer
({ cuffable: game.police.arresting, bar: +game.police.bustProgress.toFixed(2),
   cells: game.stats.busted })
// cold test: two stars, fists in hand, and an officer on you
game.player.setWeapon('fists'); game.wanted.add(30, game);
// ... wait for a patrol to arrive, then ...
game.police.cops[0] && Object.assign(game.police.cops[0], { x: game.player.x + 30, y: game.player.y });
```

`arresting` false with a patrol on you has **four** explanations and they're all intended: you have a
firearm in hand, you're above three stars, the officer is SWAT, or you're hitting someone
(`player.swingT > 0`, §5.21 — a bat *in hand* lets you be cuffed, a bat *in motion* doesn't). **The
timer lives on the system and not on the officer**: the condition belongs to the player, not to
whoever is on them.

For the title menu (§5.18) and autosave (§5.20):

```js
// where the start-up is: `started` false = you're looking at the title
({ started: game.started, items: game.startMenu.items.map((i) => i.label),
   panel: game.startMenu.tab, time: +game.attractT.toFixed(1) })
// start the game from the console (it's what Enter does on the menu)
game.start(false);
// autosave: how long until the next, whether the moment is good, and what's in the slot
const S = await import('/src/core/save.js');
({ in: Math.round(game.autoT), canSave: S.canAutosave(game), on: S.autosaveOn(),
   inside: S.readSlot(S.AUTO_SLOT) && S.describe(S.readSlot(S.AUTO_SLOT), game) })
S.autosave(game, 'test');   S.toggleAutosave();   S.latestSlot();
```

**`canAutosave` false isn't a defect**: with stars on you, nearly dead or with the handcuffs closing,
the autosave *must* refuse (§5.20). `game.autoT` goes down 20 s at a time until the moment is good
again.

For music (§5.19):

```js
// which track is playing, how loud it is, how many layers it has
game.audio.music.stats     // { pezzo, verso, volume, intensita, voci, bpm, battuta }
// try it cold: the theme, then the chase (`pezzo` changes after a ~2 s fade)
game.audio.unlock();  game.wanted.add(60, game);
// stings play even with the music off: they have a bus of their own
game.audio.music.sting('go');   game.audio.music.sting('busted');
```

`pezzo: null` (track) on the street **is the right behaviour**: music only plays on the menu and in a
chase. `verso` different from `pezzo` means it's in the middle of a fade; `verso: null` with three
stars on you means the radio is on, and it always wins.

For time, light and weather (phase 3, third stage):

```js
// what time it is, what the weather is, and what follows from it
const dc = game.dayCycle;
({ time: dc.clock, day: dc.day, phase: dc.phase, night: dc.isNight,
   weather: dc.weather.label, rain: +dc.rain.toFixed(2), wet: +dc.wet.toFixed(2),
   clouds: +dc.cloudiness.toFixed(2), traffic: +dc.trafficScale.toFixed(2) })
// the light of the moment: it's all the scene reads
dc.light   // { amb:[r,g,b], k, warm:[r,g,b], w, sx, sy, shadow, lamps }
// commands: move the time, force the weather, stop the clock
dc.hour = 21.5;  dc.setWeather('storm');  dc.paused = true;
// shops: who's open now
game.city.shops.filter((s) => game.shops.shopOpen(s, game)).length   // out of 240 in Seoul
game.shops.isOpen('guns', game)          // a type of business
game.shops.nextOpening(s, game)          // { biz, at, wait } of the floor that reopens first
```

For audio (§5.13):

```js
// synthesizer state: context, live short voices (cap 24), continuous beds
game.audio.stats
// if `stato` isn't "running" nothing is playing: in the browser you need a click,
// in a scripted test you call unlock() by hand
game.audio.unlock();
// mix: master / sfx / ambient / ui, in [0,1]. They stay in localStorage.
game.audio.setVolume('master', 0.4);   game.audio.toggleMute();
// try a sound cold, at the camera centre
(async () => { const W = await import('/src/entities/weapons.js');
  game.audio.shot(W.WEAPONS.shotgun, game.camera.cx, game.camera.cy, true); })()
```

For the radio (§5.14):

```js
// what it's doing: off | cerco (searching) | sintonizzo (tuning) | acceso (on), and how many stations it found
game.radio.stats
// switch on, change, switch off from the console (in game: R and Shift+R)
game.radio.next(game);   game.radio.off(game);
// pin a station of your own: it survives the directory and wins over it
localStorage.setItem('seoul.radio.stations', JSON.stringify([{ name: 'mine', url: 'https://…' }]))
```

`stato: cerco` that never changes means the directory isn't answering (network, or mirror down);
`rotte` (broken) growing means the stations are there but send no audio — almost always because
they're disguised HLS. **The radio doesn't enter `audio.js`'s graph**: its volume is
`mix.master × mix.radio` written to an `<audio>`, see §5.14.

`letti` are the continuous sounds with their current gain: `citta pioggia vento mare motore traffico
sirena rotore fuoco gomme canne` (city, rain, wind, sea, engine, traffic, siren, rotor, fire, tyres,
barrels). **They're the right diagnosis**: if `motore` is 0 while driving, the bed isn't hooked to the
player's vehicle; if `sirena` stays at 0 with three squad cars on you, `police.cars` has no `siren`.
For real levels (RMS and peak) there's `.claude/tools/scenes/audio-census.scene` (§9), which is the
only honest way to balance without a speaker.

`dc.light.lamps` (0..1) is the knob everything that lights up comes down from: headlights, street
lamps, signs, windows. `isNight` is just `lamps > 0.5`. For a full 24-hour cycle in the form of a
table, without looking at twenty-four screenshots, there's
`.claude/tools/scenes/daylight-sweep.scene` (§9).

For the heavy arsenal (stage C):

```js
// what's in the air, on the ground and on fire
({ inFlight: game.projectiles.items.length, mines: game.projectiles.mines.length,
   pools: game.projectiles.fires.length, blasts: game.stats.blasts })
// the player's arsenal
const p = game.player;
({ weapon: p.weapon, shots: p.shots, spin: +p.spin.toFixed(2), scope: p.scoping,
   weapons: [...p.owned], ammo: p.ammo })
// cold test: the whole arsenal on you
(async () => { const W = await import('/src/entities/weapons.js');
  for (const id of W.WEAPON_ORDER) game.player.giveWeapon(id, 40); })()
```

With `stars 0` and no explosives around, `game.projectiles.count` must be 0: if something remains, a
projectile wasn't removed from its list and will keep running forever.

For the new map (phase 3, second stage):

```js
// where the city ends: 0 = countryside, 1 = centre. Below 0.26 there's no dense grid any more.
const c = game.city;
({ urbanity: +c.urbanAt(game.player.x, game.player.y).toFixed(2),
   inWater: c.isWater(game.player.x, game.player.y),
   coast: [c.waterX | 0, c.quayX | 0], airport: c.airport && [c.airport.w | 0, c.airport.h | 0],
   port: c.port && [c.port.w | 0, c.port.h | 0], piers: c.piers.length })
// aircraft and boats: they're born at boot and never go through streaming
game.vehicles.filter(v => v.moored || ['plane','heli','boat','ferry'].includes(v.kind))
  .reduce((a, v) => (a[v.kind] = (a[v.kind] || 0) + 1, a), {})
// in flight: altitude, speed, whether it's still attached to the ground
const v = game.player.vehicle;
v && ({ kind: v.kind, z: Math.round(v.z), vz: Math.round(v.vz), v: Math.round(v.speed) })
// gangs: territories, guards in the field and who's already hostile
({ territories: game.city.turfs.map(t => `${t.hangul} ${t.place}`),
   guards: game.peds.filter(p => p.turf).length,
   hostile: game.peds.filter(p => p.turf && p.hostile).length })
```

**In a scripted test, controls are given through `game.input.down`, not by writing on the vehicle:**
`player.updateDriving` rewrites `throttle`, `steer` and `climb` every frame from the input, so setting
them by hand does nothing (it's the same pitfall as aiming, §4). And **don't teleport the player onto
a boat**: on foot in the water you drown before managing to get in: stand on the pier and call
`enterVehicle`.

The real cost of the chase, measured by instrumenting the loop: **simulation time doesn't change**
(0.91 → 0.86 ms per step), rendering time **doubles** (3.9 → 6.4 ms per frame) because of sirens,
searchlight, tracers and blood. Stage B's bottleneck is drawing, not the AI.

---
