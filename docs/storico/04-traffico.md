# Traffic moves properly

> §5.10 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.10 Traffic moves properly

Closes the user's report (§4bis). Measured over 170 s in five different areas, two runs per tree, side by
side with `main`:

| | `main` | now |
| --- | --- | --- |
| collisions per minute | 235–266 | **36–40** (−85%) |
| of which rear-end (over 170 s) | 358–414 | **6–8** (−98%) |
| of which side-on at junctions | 149–155 | 42–45 |
| of which head-on | 79–83 | 4–7 |
| of which against a solid | 51–67 | 39–52 |
| median flow, px/min per vehicle | 4047–4245 | 3450–3811 (−13%) |
| vehicles practically stationary | 0–5 of ~230 | 11–12 of ~190 |

**What still lags behind, stated plainly:** the median flow is ~13% below `main` and 6% of vehicles don't
move in half a minute, against 1% before. They aren't permanent jams — watched on screen they're queues at
traffic lights that clear — but it's the price paid for cars that give way to each other instead of
driving through each other. If anyone wants to reduce it, the two levers measured are the traffic-light
cycle and overtaking (§6), not the safety distance.

**The cause was a single line of geometry.** The safety distance was measured between the centres of the
two vehicles, not between their bodies: a saloon is 78 px long, so braking started with the bumpers
already touching. 78% of vehicles declared themselves `libero` (clear) at the very moment they rear-ended
someone. With that corrected, rear-end collisions disappeared (110 → 4 in the first measurement) — and all
the defects the earlier chaos had hidden came to the surface, because cars started forming **real
queues** instead of driving through each other. They're in §4, one per line; here is the why of the
choices, which is what you need in order to change them:

- **A car-following law instead of a braking factor.** You aim for the speed of whoever is in front,
  corrected by the distance error (`lead + (gap − want) × 2.6`). Multiplying the desired speed by how much
  room is missing — which is what was done before — is unstable: whoever brakes too much makes whoever is
  behind brake even more, and the queue stops by itself with nothing in front. It's the difference between
  a queue that flows and one that pulses.
- **Three rules at the junction, and all of them are needed.** “Is there room on the other side?”
  (`boxBlocked`), “is it my turn?” (axis reservation, **only where there's no traffic light**), and a time
  limit that unlocks both. Without the first the junction clogs; without the third you reach a courtesy
  deadlock in which everyone gives way to whoever is giving way to them — and on a dense grid, where a
  junction's exit is already the queue of the next one, it happens straight away.
- **Traffic dropped from 54 to 44 vehicles.** It isn't giving up: with a real safety distance, 54 cars in
  the streaming ring ask more of the signalled junctions than they can clear in one cycle, and the queues
  grow until they no longer clear. Measured: at 48 the median flow drops by 23%, at 44 by 6%. The capacity
  limit lies in between. If you want more density, the real lever is the traffic-light cycle, not
  `MAX_TRAFFIC`. §5.12 then measured it: shortening it gives nothing, lengthening it does damage.
- **The unsticking manoeuvre looks where it's going.** Before, it reversed with random steering: in a queue
  it set off the next pile-up, against a building it wrecked the car and stayed stuck anyway. Now it checks
  vehicles and solids behind; if it's blocked it forces its way into the junction instead of reversing,
  and the third time it reverses anyway but gently — a gentle push to whoever is behind costs a light
  bump, staying stuck costs that street for the rest of the game.
- **The police only took the geometric correction** (`police.followRoads`): squad cars brake for whoever is
  really in front of them, but stay without the civilian traffic's caution, which is half the character of
  a chase. Checked that at five stars officers, squad cars, roadblocks and the helicopter arrive, and that
  `wanted.reset()` takes them all down.

**Tried and discarded: overtaking.** An arterial road has two lanes in each direction and nobody uses them,
so half the city ends up queued behind the first slow van. Implemented (lane change sliding on a fractional
`laneOffset`, three checkpoints on the adjacent lane) and **measured worse**: median flow from 3,311 to
2,191 px/min and from 1 to 9 stationary vehicles. The cars all move into the free lane, find themselves
side by side at the junction where the two lanes merge, and the gain on the straight is all lost there. If
anyone tries again, the missing piece is choosing the lane **according to the next turn**: without that,
overtaking is a debt paid at the next junction.

*Taken up again and done in §5.34 ([23-sorpasso.md](23-sorpasso.md)): lane chosen according to the turn.*
