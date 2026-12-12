# The backlog round

> §5.12 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.12 The backlog round

Not a new stage: **nineteen items that §6 had been carrying for four phases**, taken as a block because together they
change the game more than a new feature would. They came from three parallel workstreams on separate files plus the
seams between one and another; here is the reasoning behind the choices, which is what you need in order to change them.

**The police wait for you outside.** It was the first item on the shops list, and it's the one you feel the most.
Going in with four stars and coming out a minute later gave you back the street exactly as it was. Now, while you're
inside, `police.siege` brings the units **to the door** (§3): you come out and find officers at 70-250 px and squad
cars in the lane in front. Three choices hold the piece up: the wanted level stays **frozen** (the door doesn't become a
hiding place); the siege moves the units by itself without restarting streaming, grids and collisions; reinforcements
arrive more slowly than on the street (1.4 s against 0.9), because from inside you can't see anything and filling the
street while you shop is a punishment for opening a menu. **Measured: `update` inside a shop stays at a 0.2 ms median,
the same as before.** The counterweight is the back door, which arrived in the same round (below): without it, the
siege would be a trap rather than a choice.

**Whoever gets out gets back in.** After `deployCrew` the squad car stayed put forever. Now, if you drive more than
750 px away or contact has been lost for 5 s, the surviving officers **walk** back to the car and get in (measured:
2.1 s from recall to moving off). They walk rather than vanish on the spot because that's the whole of this mechanic
that you get to see. If nobody gets back in, the squad car **doesn't move off**: an empty squad car ramming you is a
trap already paid for (§4).

**Police stations.** `city.stations`, four of them, computed like `city.hospitals` and without consuming rng, on the
**south** pavement while the hospital is on the north (on the same block they stay two different places, and two
blips a step apart on the minimap are one blip). A blue plate painted on the ground, a blip on the minimap and the
full map, and new squad cars set off from there when the station is within 1,600 px: that's what makes it believable
where the police come from.

**Escaping by air or by boat is no longer trivial.** The helicopter arrives **at three stars** instead of five when the
player is driving an aircraft or a boat (with 6 s of memory, or it would disappear every time a hull touched the
shore), and from three stars up to **two patrol boats** (경비정) set off from the nearest pier. They don't ram: they keep
170-300 px away and shoot, because a hull sinking you in the middle of the Han is a death with no appeal, and you can't
get off a boat out on the water.

**SWAT throw grenades**, and the two measurements that tuned this changed the design twice. “Only one grenade in the
air” **isn't** a rate cap: the fuse lasts 2.2 s, and with six men on the street that becomes the period — one went off
every 2.5 s. And with the old engagement distance (120-240 px) SWAT were almost always **too close** to throw, given
that the blast radius is 155 px. Now SWAT keep 190-320 px away and the real rate is 7.2-7.8 s. Measured side effect: a
player **standing still in the open** at five stars dies in 10-16 s instead of 8-15 (whoever keeps more distance
misses more shots), while whoever has holed up behind cover now gets flushed out. That was the point.

**Civilian traffic gets punctured by stingers.** Six vehicles per frame in rotation, only within 700 px of the player,
and testing **three points** along the bodywork instead of just the centre: with rotating sampling a 22 px strip is
crossed in 0.09 s and the centre would skip it one time in two. Measured: 2 cars punctured in 40 s on 4 strips.
Occasional, not continuous.

**Pedestrians shelter from the rain.** Above `rain 0.35`, whoever **has no umbrella** and is `shy` (75%) ducks under
the nearest doorway within 340 px and stays there for 40 s at most; whoever has an umbrella carries straight on, which
is why they carry it. Everyone quickens their pace (×1.12: any more reads as panic, not as rain). Coming back out has a
threshold **per pedestrian** plus a random delay, for the same reason as the umbrellas (§5.11): seeing them all set off
together would give the effect away. The 40 s cap isn't laziness — those standing still count towards the streaming
cap, and without rotation the pavement empties once and stays empty for the whole storm. Measured: 20 sheltering out
of 90 pedestrians in the storm, 0 after 11 s of clear sky.

**The rain also soaks what was already there.** It puts out molotov puddles — `life × (1 + rain² × 3.6)`, squared
because a drizzle should shorten them and a storm put them out: 9.7 s clear · 4.6 s rain · **2.1 s storm**, and the
puddle smokes as it dies. It washes away blood (~14 s in a storm) but **not scorch marks**: a circle of burnt tar
doesn't go away with water. And on foot you slip: stopping distance from 3.8 to 6.2 px (+63%). It had been tried at
+89% and on screen the sidestep started to skate — which is half of on-foot combat in this view. **Inside a building
`rain` is 0**: the storm outside doesn't put out a puddle in a 노래방.

**Fire spreads** (§3 for the mechanism). One molotov: a peak of 12-13 puddles, third generation, all out by itself in
10.5 s. Four molotovs together: cap held at 22, fps 32-39, and `projectiles.count` goes back to 0. **A car below 45% of
its bodywork sets the tarmac under it alight**, and that's what makes fire cross a row of parked cars instead of
stopping at the first bumper. It doesn't catch on water, inside a solid or under `rain > 0.35`.

**The minigun overheats.** 5.8 s from trigger to jam (100 rounds of the 600), 4.4 s to start again: a whole belt goes
from 27 to ~53 s and takes six jams. Heat rises **per shot** and not per second of trigger, so the tuning stays “the
useful burst” whatever rate of fire a future weapon has, and running out of ammo also cuts the overheating short. It
only applies to weapons with `spinUp`: the SMG doesn't jam. When jammed the barrels **slow down**, and the heat ring on
the crosshair flashes — a steady red there would be confused with the ring of a full spin-up, which twelve pixels away
means the exact opposite.

**The market has a price per neighbourhood** (§3). The pump-action costs 98,500 at the port and 188,500 in 강남; ammo
costs more in the countryside, where there's no competition. The price list says so (`시세 강남` next to the sign and
the difference on each row), because a price that changes without saying so is a bug in the eyes of whoever is
playing. **The best buy-and-resell round trip earns ~₩700 for crossing Seoul**, against the 20-90k of a till: it
exists on paper and it isn't a money printer.

**Stolen vehicles can be resold.** `F` in front of a 전당포 with a vehicle stopped within 108 px — nine metres, i.e. the
carriageway in front of the window, because a car pulled over has its centre half a lane from the door. You can sell
**only what you've driven yourself** (`v.hotwired`): otherwise, you could resell a stranger's parked car without
touching it. Price by type × condition (`0.35 + 0.65 × hp/maxHp`: a wreck is worth its parts) × tyres × market. A
squad car is refused **with an answer**, not with silence: it's the first thing anyone tries.

**Interiors change with the hour.** Three lists instead of one — `f.staff` (the roster, permanent), `f.crowd` (the
passing crowd, redone at every arrival on a floor), `f.kept` (dead customers, permanent); `f.people` is their sum and
stays what `game.peds`, melee, rays and shock waves read. Recomputing everything would put the knocked-down clerk back
on his feet, recomputing nothing was the flaw. A 술집 has 5 people at 22:00 and 2 at 03:00, a 사무실 is deserted at
18:30, a 편의점 has a single customer at night. There's still no light veil inside (§3): what changes is **the light
coming in through the door**, a white beam at noon and a wash of streetlamp orange at night.

**You sleep to let time pass.** On the futon of a 주택: 'sleep until 06:30 · 8h', fade, clock and day forward, full
health. `daycycle.advance` **runs** the Markov chain in 5 s steps (96 iterations for eight hours) instead of
teleporting the hour: waking up to the same storm that was there when you went to bed would mean that time hadn't
passed while you slept. Two targets and not a menu of times — dawn or this evening — because the question of whoever
goes to bed in a game is only one. **Sleeping doesn't clear the wanted level**, and above three stars you can't sleep
at all (“With sirens out there you can't sleep a wink”): the bed mustn't be the answer to the siege.

**The silent alarm.** A robbery with living witnesses starts a 17 s timer; when it runs out headquarters knows, and the
heat rises further, up to the second star. The caller has a red ring that empties and a phone handset above their head.
**A clerk already knocked down calls nobody**, and neither does someone armed who is shooting at you: robbing a 총포상
costs a firefight, robbing a 편의점 a report. Robbing without witnesses stays possible and it's the only way to get away
with it.

**The back door.** On the ground floor, a 44 px gap in the back wall that comes out behind the building. It sits **at
the end** of the wall and not in the middle, because that's the furniture wall and a gap in the centre would split it
into two short stubs (§4, the stairwell trap). The exit point is decided once and must be free, not in water, not on
the edge of the map: **if there's no room the gap isn't opened at all**, because a hole in the wall that leads nowhere
is worse than a wall. **42 shops out of 113 (37%) have one**; the other 71 have a building attached behind — measured,
that's always the reason, never water or the edge.

**The gangs trade** (§3 for `canDeal`). One 거래책 per turf, recognisable on sight by a ring in the gang's colour and a
floating diamond; you deal **only empty-handed and with no stars**, which is the same threshold `watchTurfs` uses to
decide whether to go after you. From here on that rule isn't just a way to get shot: it's the only way into a market
the shops don't have. Four trades, four different things — 백호파 sells weapons below market (including the sniper and
minigun, which aren't in any shop window), 흑사파 explosives and healing, 철마파 **buys** vehicles paying more than the
전당포, 황소파 buys weapons back at 56%. Weapons bought from a gang go **into the bag, not into your hand**: without
that line, buying a pistol from the 백호파 would mean getting shot by the 백호파 half a second after paying them. The
contact isn't invulnerable: knocking him down costs 18 s before someone else takes his place.

**There's something to pick up in the countryside.** The headlands of the fields and the ends of the piers, with
tables different from the urban ones (a hunting pump-action in a barn makes sense, a minigun doesn't) and a density
**an order of magnitude lower**: the countryside is empty by design and must stay a place you go to on purpose.
Pickups go from 36 to **43**, and now the spot is checked not to be walled in — which is how it was discovered that
**the guaranteed molotov in front of the safehouse had been inside a solid for three development phases**, and nobody
had ever picked it up.

**The traffic light cycle, finally measured — and left where it was.** `SIGNAL_CYCLE` was 15.5 s “from the days when
nobody stopped” (§6, old edition), and had never been tested with the real queues that §5.10 introduced. There was
also a silent flaw: the phases were three hand-written numbers that had nothing to do with `SIGNAL_CYCLE`, so changing
it **didn't change the green**. Now it's a single knob — amber is a safety interval and stays fixed at 1 s, green takes
whatever is left — and it can really be measured with `traffic-census.scene` (170 s over five areas, one tree per
configuration, in a row):

| cycle | bumps per minute | median flow (px/min) | vehicles practically stationary |
| --- | --- | --- | --- |
| 12 s | 36.0 | 4,323 | 4 of 172 |
| 12 s, **second run** | 33.5 | 4,035 | 8 of 184 |
| 15.5 s (the previous one) | 38.5 | 3,926 | 8 of 183 |
| 19 s | 34.2 | 3,084 (**−21%**) | 23 of 179 |

**The long cycle is out of the question**: a fifth less flow and three times as many stationary, because with 8.5 s of
green per axis the queue formed on red doesn't clear in a single cycle. But **between 12 and 15.5 there's no
difference**, and the row that proves it is the second: two runs of the *same* configuration differ by 7% on flow and
by double on stationary vehicles, i.e. more than what separates 12 from 15.5. The first measurement alone (+10% and
half the stationary vehicles) looked like a result; it's noise, and it's exactly the case §5.10 warns against — “a 10%
difference means nothing”. **The value stays 15.5.** What you take home is that the knob now works, that the long
direction has already been tried and isn't worth it, and that **the noise of this scene with a fixed configuration is
~7%**: whoever measures the next change to driving knows below which threshold not to believe themselves.

**Seams.** Five pieces straddled different files and were wired up separately: the heat ring on the crosshair; an
explosive's own weight in the wanted level (`blast` 6, i.e. twice a shot — two grenades on the street make a star);
`fx.update(dt, game)`, which brings blood fading back inside `Fx` instead of having `projectiles` call it only because
of the signature; the parking bay freed when a car sinks; the police station's ground plate.

**Cost, measured.** fps in the container's usual band (43-58 at rest, 32-39 with a 22-puddle fire), `update` on the
street from 1.0 to 0.9-1.0 ms median, `update` inside a shop unchanged at 0.2 ms. `city.stats` **identical**
(`buildings 418, props 1299, blocks 122, nodes 196, edges 279, doglegs 4, stairs 3`): none of this moved an `rng` call
in generation.
