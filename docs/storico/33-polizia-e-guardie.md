# Police with A* and guards of your own

> §5.44 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The original police: [§5.5–5.6](02-fase-2-combattimento-polizia-arsenale.md). The route on the map: [§5.30](19-itinerario-sulla-carta.md).

### 5.44 — Stage T5 of the rework: squad cars go round the bay, and the guards are yours

Two defects that showed while playing, and that weren't in the same file just by chance: **a squad car in front
of a river or a bay got stuck**, in sight of the player and never arriving; and **the guards of a captured yard**
(§5.31) just stood there, without following you or defending anything. Both fixes have a constant that switches
them off and restores the old behaviour: `police.CHASE.on` and `pedestrians.GUARD_TUNE.escort`.

---

## 1. Greedy up close, A* from afar

The squad car's driving stays the §5.5 one: at each junction, the edge that brings it closest. On an orthogonal
grid it almost always works and costs a dozen comparisons. In front of water, though, the best local choice is
the bank: the squad car gets there, the distance stops shrinking, and ramming (`tier.ram`, which aims as the crow
flies when there's line of sight) sends it straight into the Han.

Now the squad car keeps an **A* route** on the graph (`route.solve`, the same as §5.30), and `chooseEdge` follows
it when there is one. Non-arterial edges weigh `CHASE.side` times their length: a pursuer prefers wide roads,
because on a narrow street one stopped car blocks everything. It switches on in two cases:

- **from afar**: beyond `CHASE.near` (520 px) from the target, and it switches off below 70% of that distance
  (hysteresis). Up close direct driving is more responsive, and a route redone every second on a moving target
  adds nothing;
- **when stalled**: `chaseProgress` measures how long the squad car has gone without gaining 30 px
  (`ai.stallT`). After `CHASE.stall` (3.5 s) it's a local minimum, and while it lasts **ramming is suspended**:
  the route beats the aim. A target that's escaping (distance growing by 260 px) resets the count, because
  there the squad car isn't stuck.

**The cost is staggered.** Each squad car has an out-of-phase clock (`CHASE.every` ±20%), the route is redone
when the target has moved by `CHASE.moved` (160 px), and the whole police force is allowed **one** computation
per frame (`perFrame`). `route.solve` writes into a buffer of the squad car (`ai.pathBuf`): no allocation per
computation. `police.chaseStats` counts the number, sum and peak of milliseconds, and the scene reads them.

**Two details that needed a diagnosis** (they're also in `docs/trappole.md`):
- the route starts from the **node ahead** of the squad car, not the one behind, and from there forbids the edge
  it's arriving from (`route.solve(…, avoid)`): without the ban you get a U-turn in the middle of the junction;
- with the destination in another component of the graph (Jeju) `solve` returns `null`: greedy remains and it
  tries again next round.

The arrest escort (§5.35) already has its own A* (`escortWaypoint`) and clears `ai.path` so as not to keep two.

## 2. The guards of your yard

`watchYard` runs once per frame and prepares two lists: **who escorts you** (up to `GUARD_TUNE.max`, in id
order, without the 거래책 who stays at his counter) and **who is hostile**. The hostile list is **by role**:
whoever is `hostile` inside the enclosure widened by `foeMargin`, and the officer who has you in range
(`copRange`) while you're wanted and they're not already handcuffing you. It isn't “everyone except mine”, so a
guard never mistakes a comrade for an enemy.

`guardOrder` decides each guard's move: first the nearest hostile, with the same manoeuvre as the `life.js`
events (`life.engage`: keeps firing distance and goes round the corner if there's a wall); then the escort, on a
**fan-shaped ring behind you** (±0.8 and ±1.6 rad from the rear, at `ringMin` + `ringStep` per guard). The spot
stays inside the enclosure. Too close, the guard takes a step back; in position, it turns to face outwards. You
join the escort at the enclosure and leave it `leave` px beyond (hysteresis): outside the yard the guards go back
to patrolling.

Three choices:

- **They don't attack the police first.** With zero stars an officer in the yard isn't touched; and if the
  guards take down an officer who has you in range, the wanted level doesn't rise, because the crime isn't yours.
- **They don't follow you outside.** The script doesn't ask for it, and a gang leaving its yard is a `life.js`
  event, not an escort.
- **Your own shot doesn't scare them.** Before, `pedestrians.alarm` made anyone with `fights` near a shot
  hostile, and under a burst the escort turned on you or ran away: the guards of a yard of yours are excluded
  from the alarm.

The patrol (`postX`, `idleT`) used `Math.random`: now it uses `this.rng`, like the rest of the pedestrians.

## 3. How to check it

- `inseguimento.scene` **measures**, from the outside, so it runs the same on the starting tree: seven places
  (five in Seoul, two in Busan across a bay), at 3 and 5 stars, with the seconds to first contact and the
  seconds lost in a local minimum. About 12 minutes per tree.
- `guardie.scene` **asserts**: `[]` means all is well. Two entries are invariants, `nonTiBloccano` and
  `nonHostili`: an escort that stops you getting past, or that turns hostile after your shot, is worse than no
  escort.

### The numbers

`inseguimento.scene` on the starting tree (pure greedy) and on the final one (A* with `side` 1.6), one full pass
per tree, game seconds to first contact and seconds lost in a local minimum:

| Group | Greedy | A* |
| --- | --- | --- |
| Seoul, nearby (10 tests) | 17.5 s · 5.4 s lost | **10.2 s · 0.6 s lost** |
| across a river or a bay (4) | 31.0 s · 1 didn't arrive | 34.1 s · 2 didn't arrive |
| Busan (4) | 38.1 s · 1 didn't arrive | 29.3 s · 1 didn't arrive |

**Pure** A* (without `side`) did worse than greedy in Busan: over six tests per place, Haeundae 31 s against 23
and Gwangalli 45 against 27, with one squad car not arriving. The reason and the fix are in `docs/trappole.md`;
after the fix Haeundae is even (26 s, 6/6) and Gwangalli drops to ~34 s. The gap across the bay stays in the
backlog. The noise is large: for a comparison, a single place (`__SOLO`) and `__REP = 3` on two trees in
parallel. The A* costs at most 0.2 ms in a frame.

## 4. Things to know

- **A guard hit by an enemy stays and fights back** instead of running away (before, the escort emptied at the
  first shot). A guard on the edge of the yard, on the other hand, keeps dodging cars like any passer-by.
- **Guards can't be called.** They only escort you inside the yard; a command to send them somewhere is in the
  backlog (§6, “Left behind from the yards”).
- **Patrol boats** aren't touched by this stage: for the water there's a separate navigator
  (`entities/boatnav.js`), which arrived with M10 (§5.43).
