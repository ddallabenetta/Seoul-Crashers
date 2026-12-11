# Temperaments and motorbike gangs

> §5.50 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.10](04-traffico.md) (AI driving), [§5.34](23-sorpasso.md) (overtaking and lanes) and [§5.49](38-gyeongbu-curva.md).

### 5.50 — Traffic that doesn't all go at the same speed

Daniel: “the NPCs drive badly and all go at the same speed; I'd like angry ones who speed and overtake,
and gangs of bikers riding together”. Before, every car had an `aggression` between 0.75 and 1.2: a ±20%
that can't be told apart on screen.

**Temperaments** (`traffic.TEMPER`, `pickTemper`). Every traffic car is born with one of three:

| | share | aggression | following distance | overtaking | horn |
|---|---|---|---|---|---|
| calm | 22% | 0.70–0.84 | ×1.3 | only if the leader is 140 px/s slower, every 6 s | never |
| normal | 63% | 0.92–1.08 | ×1 | as before (75 px/s, every 3 s) | never |
| angry | 15% | 1.30–1.48 | ×0.62 | 22 px/s is enough, every 1.1 s, shorter gaps | in a queue, every ~2.4 s |

The desired speed now has a ceiling (`topSpeed` × 0.9): high aggression mustn't push a van beyond what
its engine can manage. `TEMPER.on = false` restores the old driving.

**Gangs** (`traffic.GANG`, `spawnGang`). Every 40–85 s, just out of view on an arterial road, a leader
spawns with four to six scooters behind, in pairs, one per lane, all the same colour and with their
headlights on.
- The leader remembers the last ten junctions (`gang.trail`, with the time); the followers, on reaching
  one of those junctions, take the same exit. Off his trail they use `route.solve` to find the shortest
  way to him.
- **They run red lights** if the leader went through less than 14 s earlier (`gangThrough`): a gang that
  breaks up at the first traffic light isn't a gang.
- The pace is set by `gangPace`: whoever is behind speeds up (aggression 1.45), whoever is right on the
  leader slows down, and the leader brakes (×0.55) if the tail is more than 220 px back. Beyond 1,000 px a
  follower gets lost and from then on is just another angry driver.
- Known limit: when queuing behind cars the followers don't filter between lanes, so a busy junction can
  still split off one or two.

Measured with `traffic-census`, side by side on the same branch (before / after):

| | before | after |
|---|---|---|
| collisions per minute | 26.8 | 24.0 |
| median flow | 3,380 | 3,352 |
| flow in the worst zone | 1,723 | 2,948 |
| stationary | 23 | 19 |

The median flow stays the same, but the worst zone stops jamming: angry drivers overtake whoever is
blocking a lane and calm ones leave room. Headless fps unchanged (56–58 with and without).
