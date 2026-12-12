# Overtaking, with the lane chosen according to the turn

> §5.34 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.34 — Stage T1 of the rework: the arterial road has two lanes, and now both get used

The first attempt (§5.10, in [04-traffico.md](04-traffico.md)) had been discarded with a diagnosis: “the
missing piece is choosing the lane **according to the next turn**”. This is that piece. Everything sits
behind `traffic.OVERTAKE` (`true`): with `false` the driving is the old one — checked by comparing vehicle
positions after 8 s on a starting tree and on the new one with the constant switched off, identical to
within the pixel of drift of the frame step.

## How it works

- **Whoever turns chooses the lane, not chance.** As soon as you enter an arterial edge the turn at the next
  junction is already decided (`nextChoice`, with traffic's seeded rng: before, it was chosen 150 px from the
  node). `turnOf(edge, dir, choice)` classifies it with the sign of the cross product (y downwards, so
  positive = right). Korea drives on the right and `lanePoint` puts the offset to the right of the direction
  of travel: **lane 1 (54 px) is the outer one, for turning right; lane 0 (18 px) is the inner one, for
  turning left.**
- **Whoever enters while turning enters the right lane**: turning right into 1, turning left into 0. It's
  the geometry of the turn itself, and without it more work is needed later.
- **Mandatory change** (`laneLogic`): if the lane isn't the one for the turn, you move over as soon as
  `laneProbe` says there's room. Arterial edges are ~290 px long (median), so `LANE.mandatory = 700` means
  “straight away”.
- **Optional overtaking**: only when going straight on, more than `noOptional` (200 px) from the junction,
  the leader travelling at least `slower` (75 px/s) below our target, the gap ahead on the other side ≥ 180
  px (and ≥ the leader's gap + 100) and whoever occupies it ≥ 40 px/s faster than our leader. Between two
  optional changes `minBetween` = 3 s pass.
- **Continuous sliding**: `ai.laneF` (fractional) chases `ai.lane` at `slide` = 1.1 lanes/s and the waypoint
  uses `laneF`. `laneOffset` became `18 + 36·lane`: identical to before for 0 and 1, and interpolable between
  the two.
- **`laneProbe`** looks at the target lane with `vehicleGrid` within 300 px: the lane is occupied by whoever
  is less than `window` = 26 px from its centre; ahead it needs `GAP_STOP + 12 + 0.9·(v − v_o)⁺`, behind
  `16 + 1.1·(v_o − v)⁺ + 0.1·v_o`. Whoever is forced (turn nearby) settles for 60% of the relative speed and
  less fixed space.
- **`senseAhead`** while sliding also looks at the target lane (window `lat ≈ Δ`), and stores
  `ai.leadGap`/`leadSpeed`, which are used to decide on overtaking.
- **Excluded**: `ai.scripted` (story cars, `spawnScripted`/`sendTo`), the police (they have `copAi` and their
  own `driveAI`) and `driver==='player'`. `reacquireLane` realigns `laneF` to `lane`.

## Measurement (side by side, `sorpasso.scene`, five runs per branch)

New scene `.claude/tools/scenes/sorpasso.scene`: the traffic census plus lane metrics, taken **from the
cars' physical position** (so it also holds on the starting tree). The noise between two runs of the *same*
code is huge: on the starting tree flow 3,452–3,971, stationary 15–26, collisions 26–34/min. Hence five runs
per side and the averages, not one run.

| | starting | new |
| --- | --- | --- |
| collisions/min | 30.7 | **27.6** |
| median flow px/min | 3,756 | **3,886** (+3.5%, below the noise) |
| minimum flow (worst zone) | 2,505 | **3,009** |
| stationary out of ~200 tracked | 19.2 | 19.0 |
| lane changes/min | 14.1 (hysteresis noise) | **51.8** |
| share of samples in the outer lane | 0.21 | **0.36** |
| cars in the wrong lane for their turn, 20–60 px from the node | 51% | **22%** |
| fps | 32 | 30 |

The gain isn't in the median flow (even, within the noise) but in the **minimum** — the zone that used to
queue behind the slow van — and in the fact that the outer lane is now used.

**What it took to get there** (three iterations, all measured):
1. loose optional overtaking (leader −40 px/s, no space limit beyond 110 px, gap barely better): flow 3,347
   (−12%), stationary 30. Worse, like the first time;
2. **mandatory changes only** (`LANE.optional = false`): flow 3,557, stationary 18, collisions 24. The damage
   came entirely from optional overtaking, not from lane choice;
3. tight optional overtaking (leader −75 px/s, ≥ 200 px from the junction, gap ≥ 180): the one in force.

22% of cars remain in the wrong lane: mostly those queuing at a red light in the other lane with no room to
move over, or those just out of a turn and still sliding.

## Things to know

- **Overtaking is a luxury of a few px**: edges are short (median 291 px, and ~70 are lost in the junction),
  so optional overtaking only fires on long stretches or just after a turn. Widening it costs flow
  (iteration 1).
- **`walkers-census` doesn't give 0 even on the starting tree** in this container (`dentroLamiera` 26 and 72
  in two runs): it's always **parked vehicles** with a pedestrian passing through them (the census discards
  vehicles with a driver). On the new branch 281–332, all from one parked van. It's chaotic, not systematic:
  changing `slide` from 1.1 to 1.0 takes the van from 36 samples to 3. It depends on where the parked cars'
  rng falls, which shifts here because the turn is decided earlier. Overtaking didn't cause it, but the “0”
  invariant isn't reliable regardless: it should be reopened with a scene that always uses the same cars.
- **Don't touch `ai.lane` from outside**: it's the *desired* lane; the real one is `ai.laneF`.
