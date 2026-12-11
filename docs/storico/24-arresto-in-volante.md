# Arrest in a squad car

> §5.35 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.35 — Stage T3 of the rework: they load you into a squad car

Before, the arrest bar reached the end and `updateArrest` called `game.bustPlayer()`: handcuffs, black, police
station (§5.16). Now those six to eight seconds can be **seen**: the officer cuffs you, takes you to a squad car,
loads you in, and the squad car pulls away into traffic with its siren on. Decisions made with the user:
**in-world** (the world and the traffic don't stop, there's no cut to black except at the end), `ESC` skips, and
it **always** closes in `bustPlayer()`, which stays the single closing point (bail, police station,
`wanted.reset`, `busted` event, autosave).

## How it works

A single module, `entities/arrest.js` (`game.arrest`, class `ArrestSequence`), plus three hooks in `police.js`. The
phases. Measured in **ten different places at levels 1–3** (`arresto.scene`, section 6): **10 out of 10 reach the
end, median duration 7.8 s** (5.9–8.0 s in seven cases, 9.8 and 11.4 s in the two where the squad car arrived late
and the wait expired at 5 s), against the 3 failures out of 8 of the first version. With a squad car already there
(2–3 stars, crew out) 5–6 s.

| phase | what happens | duration |
| --- | --- | --- |
| `cuff` | the player loses control, **handcuffed** pose (`getHeroSprite(f,'cuffed')`), handcuff sound (`audio.handcuffs`), zoom to 1.8. The officer steps alongside | 0.7 s |
| `wait` | the squad car **spawns at 0.3 s** (with the zoom already tight, see below) and arrives; meanwhile officer and player are **already walking** to the loading point. It ends when the squad car stops (`escort.state === 'hold'`) | 1.5–4 s |
| `walk` | the officer goes to the front door, the player follows and goes to the rear one, on the same side they're on. They get in as soon as both are within 50 px of the car | 0–2 s |
| `board` | door, the player disappears, the officer gets in (`police.boardCop`) | 0.8 s |
| `drive` | the squad car pulls away along the road it's on; the camera follows it and tightens to 2.0 (`holdZoom`) | 1.6 s |
| `fade` | fade to black and `bustPlayer()`; at the police station it comes back in 0.9 s | 0.6 s |

- **The squad car.** The nearest one already there is used (`police.cars`, within 380 px and in line of sight).
  Otherwise one spawns **just out of frame** (`arrest.spawnCar`, 250–420 px, then 250–900), **not before 0.3 s**:
  `trySpawnCar` excludes points in view using the camera box *of that moment*, and at zoom 1.12 the field is
  twice as wide as it will be at 1.8. The spawn filter wants a point **in the lane, ≥ 90 px from a junction**,
  nose towards the loading point, **with no stopped cars ahead** (a queue at the lights can't be jumped) and with
  an A* no longer than 1.4× the straight line + 120 px.
- **Where it stops.** `arrest.stopPoint`: the road point nearest the player **moved ≥ 150 px from the node**
  (never on the junction box or on the crossing; halfway if the edge is short). The squad car brakes from a
  distance (`driveEscort`) and stops ~60 px from there (the difference is the lane offset).
- **If it gets stuck.** Speed ~0 for more than 1.2 s without having arrived: `arrest.respawn` removes it and spawns
  another (up to 3 times, and only if > 0.8 s remain before the wait limit).
- **It isn't entering a vehicle.** `player.enterVehicle` counts as theft and emits `onEnterVehicle`: here the player
  stays `onFoot` with `vehicle === null` (radio and speedometer don't switch on) and isn't drawn (`arrest.hidden`).
  **Inside the squad car their coordinates follow the car's**: that's how the camera follows it without a branch
  in `cameraTarget`.
- **The `arrest` mode** in `core/modes.js`: `worldRuns` yes, `playerRuns` no, below `menu` (opening the pause menu
  also stops the scene). There's no new branch in `main.update`: `const live = this.mode.playerRuns` and with
  `live` false `player.update`, missions/tailing/carrying, yards, shops and the metro don't run, and
  `wanted.update` freezes. The only extra line is `ESC` → `arrest.skip(this)`.
- **The police.** In arrest mode `copBehavior` shoots nobody and gives the escorting officer their order
  (`arrest.copOrder`); `driveCar` holds the other squad cars still and drives the arrest one with
  `police.driveEscort` (three states: `approach`, `hold`, `leave`).
- **The officer.** It's the one nearest the player when the bar closes (`updateArrest`). They reach the door with
  `p.escort`, a flag that switches off `deflectAroundCars`: they need to go right up to that bodywork. The player
  instead avoids every car except theirs.

**The handcuff sound** (`audio.handcuffs`): three ratchet clicks getting closer together and the clack of the tooth
catching, all short and high, with no tail. Measured with `audio-census`'s analyser: peak **0.27** against a floor
of 0.05 (a car door, `doorClose`, makes 0.22; a pistol shot 0.30–0.60). The squad car's door reuses `doorClose`.

## Fallbacks and abnormal exits

Everything ends in `bustPlayer()`, except one case:

- **No reachable squad car** (no road within 300 px, no good spawn point within 1.8 s, it doesn't arrive in 5 s, or
  the walk takes more than 5 s): no teleports, you stay in handcuffs and go to the fade (`mode: 'short'`, or jump
  to `fade`).
- **Officer dead before getting in, squad car destroyed or removed from the list, 12 s timeout**: `finish`.
- **`ESC` in any phase**: `skip` → `finish` → `bustPlayer`.
- **The player dies in handcuffs** (someone else hit them): `abort`, death takes over. It's the only case in which
  the scene doesn't close with an arrest.
- **Autosave**: `canAutosave` is false with `game.arrest.active`; the only save is `bustPlayer`'s, once the sequence
  is closed.

## The bug lurking underneath

`arresting`/`bustT` are only updated in `police.update`, which **doesn't run in interiors**: going into a shop with
the bar half full left it frozen (and with it, back on the street, the arrest resuming from where it was).
Reproduced with `probe.mjs` (bar at 0.5 inside the shop, `bustProgress` 0.36) and fixed in `police.siege`, which
clears `arresting` and `bustT`: going into a shop is an escape in every respect.

## How to check it

```bash
node .claude/tools/probe.mjs --seconds 1 --quiet --shot-dir /tmp/arresto \
  --script .claude/tools/scenes/arresto.scene \
  --eval "Object.entries(window.__OUT).filter(([k,v]) => v===false).map(([k])=>k)"
```

`arresto.scene` asserts and **takes a screenshot at every phase change** (`--shot-dir` is new in `probe.mjs`: the
scene calls `await window.__shot('name')`). Invariants: `finisceInBust`, `escSalta`, `nessunAutosaveDurante`,
`barraSiAzzeraNelNegozio`. The noise between runs is real — one squad car in four gets stuck (a queue, a junction)
and the scene falls into the fallback —, so **an `attraversaLeFasi: false` should be rerun before investigating**,
and `comeFinisce` says why it ended (`dissolvenza`, `esc`, `timeout`, `agenteMorto`, `volanteDistrutta`,
`volanteSparita`). The scene retries by itself if the officer dies in the first half second (an armed passer-by, a
car).

## Things to know

- The sequence is looked at on screen, not deduced: the player's sprites are ~40 px and at zoom 1 two people and a
  squad car are blobs. Hence the zoom to 1.45 during the scene.
- The player **isn't really still**: `player.update` doesn't run, but `arrest.update` writes their position, speed
  and angle. Whoever reads `player.vx/vy` (the camera, the footsteps) finds them consistent.
- A squad car already there (crew out, perhaps stopped at an angle) starts with `copAi.edge = null`: `followRoads`
  reattaches it to the lane most compatible with its nose instead of driving from an edge that's no longer its own.
- `ArrestSequence.fade` also decays once the sequence is over: it's the return from black. A change that clears
  `game.arrest` without `reset()` leaves the screen black for 0.9 s.
