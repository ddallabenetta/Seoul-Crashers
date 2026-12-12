# §5.21 — Second round of backlog

> History. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

As in §5.12: no new stage, eleven items from §6 paid off in one session. The missions stay where they were, because
they're directing choices to be agreed and not backlog to clear.

The order below is the one in which they're noticed, not the one in which they were done.

---

## Parked cars are solid for pedestrians too

It was **the most visible thing left on screen**. Since §5.17 bodywork stops the player; for passers-by it had never
been solid, and someone crossing the road walked into a parked car and came out the other side.

The same push as the player's isn't enough, and §6 already said so: the player steers by themselves, a pedestrian
heads straight for the pavement opposite and against an obstacle would stay there forever. Three things are needed
together, and none of the three works on its own.

1. **`deflectAroundCars`** moves the target sideways just enough to get past. It looks **only at the first bodywork**
   along the direction of travel: avoiding all of them at once gives a resultant pointing into the pile, and it's the
   classic steering that looks well reasoned in the source and bumps into things on screen. It uses the same trio of
   circles as vehicle physics, not the rectangular footprint — with that, a saloon at an angle sticks out at the
   corners and pedestrians avoid it from three metres away.
2. **`pushOutOfCars`** resolves the overlap, with the same reading as §5.17: only the most deeply overlapping circle,
   or adding up the three sends the pedestrian off at a tangent.
3. **An anti-sticking valve.** Whoever wants to walk and for 2.2 s doesn't really move changes target: whoever was
   crossing goes back to the pavement they stepped off, whoever was walking turns round, whoever was under an awning
   gets back on the street. It isn't polish: **traffic brakes for pedestrians** (`traffic.senseAhead`), so a
   pedestrian stuck in the carriageway isn't ugly, it's a closed lane.

The choice that holds it all together is **which bodywork is solid**: only cars *with nobody at the wheel* — parked,
abandoned, or left there by the player. Making driven cars solid too would have closed the lane from the other side: a
pedestrian stuck in front of a bonnet never leaves, and the bonnet never moves off.

**Measurement.** `.claude/tools/scenes/walkers-census.scene`, new, samples 880 snapshots over four areas and counts
how many pedestrians are *inside* a car body.

| | `main` | now |
| --- | --- | --- |
| pedestrians inside bodywork | 60 | **0** |
| distance walked (median, px) | 1,670 | 1,656 |
| stationary for the whole area | 3 of 243 | 5 of 242 |

`dentroLamiera` isn't a tuning value: it's an **invariant**, and it must stay 0.

## You can quit to the title, and “New game” really starts again

There was no way to put Jae-min, the clock and the statistics back as they were at boot. Without that, “Quit to title”
would have been a disguised `location.reload()`, and that was why the entry wasn't there.

Now there's `Game.newGame()`, and under it `Player.reset`, `DayCycle.reset`, `ShopSystem.reset` and `Game.clearWorld`.
Two notes worth more than the code:

- **The player's initial state moves out of the constructor and becomes a method.** Scene, HUD, police and save all
  hold a reference to *that* player: building a new one would leave a ghost protagonist around that nobody draws any
  more.
- **`clearWorld` lives in `Game` and is shared with `save.apply`.** They were the same emptying written twice, and one
  of the two would have aged.

A side effect that was a real bug: from the title, “New game” after loading a save *continued the loaded game*.

Quitting throws away whatever isn't saved, so it needs two presses of Enter, and the saves card appears next to the
question — whoever realises now that they haven't saved has the place right in front of them.

## The mixer before playing too

The volume panel has existed since §5.13 but was only in the pause menu: whoever opened the game and found it too
loud had to start playing to turn it down. Now it's `ui/mixer.js`, as was done with `saveslots.js` in §5.18 and for
the same reason — there are two places to adjust the audio from and they're the same panel with the same keys.

## Autosave keeps three generations

A single slot being rewritten was a trap in reverse: whoever realised late that they'd taken a wrong turn found the
mistake already saved over the moment before they made it.

Now it rolls. **The strings are moved instead of keeping a cursor** somewhere: it costs two 0.7 kB copies every four
minutes, and in exchange generation 0 is *always* the most recent, with no index to save, reread and keep in line with
what's really in the browser. Generation 0 keeps the historical key (`seoul.save.auto`), so whoever updates the game
finds their autosave where it was.

The panel doesn't need an extra card, and it wouldn't fit: on the `AUTO` row the save button was greyed out by
definition — the game writes it — and it becomes **Older**. Same keys, a label that says `AUTO 2/3`.

## Seoul has acoustics

It was **what the audio missed most**: an alley, a 노래방 and the Gimpo forecourt all sounded in the same space, that
is, in none.

A `ConvolverNode` wants an impulse response, i.e. a file, and here files don't exist (§7). So the tail is generated
like everything else, in `audio.makeImpulse`: discrete early reflections plus decaying noise. Three things that look
like details and aren't — they're commented in place because each one cost an attempt:

- **The two channels must be different noise.** With the same noise left and right the tail collapses to the centre:
  it sounds louder, not wider.
- **The filter must be applied while the tail decays**, not afterwards. A wall eats the highs before the lows; white
  noise that dies away without losing brightness sounds like a spring reverb, not like a room.
- **Each tail must be normalised to unit energy.** Energy grows with duration: without normalising, going from a room
  to a shed raises the volume instead of widening the space, and the numbers in the table mean nothing.

The send starts **from the `sfx` bus only**: rain and the city's rumble passed through a tail are mud, and the
interface isn't in any space. Changing space uses the music's idiom (§5.19): the return fades to zero and *only then*
is the new tail put in.

**Where you are is given by the number of sides the walls come from, not by how many walls there are.** With a simple
count 45% of pavements came out as an alley, because any pavement has three buildings nearby — all on the same side,
though. What makes an alley is being *in between*.

| | pavements | Gimpo | countryside | Gangnam |
| --- | --- | --- | --- | --- |
| open | 23% | 100% | 72% | 14% |
| street | 56% | — | 27% | 51% |
| alley | 21% | — | 1% | 35% |

**There's no `hall` space.** The game's 114 floor plans range from 78k to 117k px²: they're all rooms, and a space
nobody selects is dead code. The first large interior will want it, which will be the airport terminal when it has
one.

Measured with `.claude/tools/scenes/reverb-census.scene`, new — the tail of an identical shot: `open` 192 ms, `room`
248, `street` 457, `alley` 632. Cost: median fps 46 against 48 under continuous SMG fire, i.e. within the measurement's
noise.

## A distant shot isn't a quiet shot

Enemy weapons were yours multiplied by 0.85. But distance doesn't take away volume — attenuation already does that
— **it takes away highs**: two hundred metres from a shot what arrives is the boom, not the crack.

`audio.shot` looks at how far it is from the listener and from there brings down the crack's band, lowers its peak,
leaves the low thump alone (bass travels) and lengthens the tail by up to half a second, delayed and darker. Your own
weapon always stays at your ear, even with the scope taking the camera away: you're the one pulling the trigger.

Spectral centroid of a rifle shot at 0 · 600 · 900 px from the camera centre: 3,316 · 3,058 · 2,178 Hz. Yours, 4,183.

## Seoul's voices aren't just one

The screams were a single formant with `f0` moved at random, i.e. the same timbre sung higher. **A scream is
recognised by the vocal tract's two resonances**, not by pitch.

Four voices in `audio.VOICES` — `uomo` (man), `donna` (woman), `giovane` (young), `anziano` (elderly) — with their own
f1, f2, rasp and tremolo. Who has which is decided at spawn, with a weight per pedestrian type
(`pedestrians.VOICE_MIX`): in an office more men than women, on a building site almost only men, the elderly among
ordinary people. The grunt of someone taking a hit uses the same throat.

Measured centroids: 1,203 · 2,002 · 2,314 · 1,156 Hz.

## Whoever flees a robbery really goes out into the street

The silent alarm had existed since §5.8, but the clerk running to the door vanished on the threshold: outside nobody
noticed, and a robbery stayed a private matter between the player and a room.

`shops.spillOutside` puts him back on the street in front of the door — **the same individual**, moved between lists,
not a new one: recreating him would break the `alarmCaller` reference, and chasing outside whoever is on the phone is
exactly what this exit makes possible. He screams and whoever is on the pavement gets frightened; `source` is null on
purpose, because someone running away isn't an attacker and passing the player would make every thug on the block
hostile over a till emptied two doors down.

The move is made **where the room removes him from the roster**, not where `gone` is raised: on the first attempt, made
in the wrong place, the clerk stayed in both lists and the room kept walking him around with the city's coordinates on
him.

## Swinging isn't holding

`WEAPONS[].melee` doesn't distinguish between *having* a bat and *using* it, and the uniform tried to handcuff even
whoever was bringing it down on their head. Now there's `player.swingT`, a timer lasting a little longer than a swing:
whoever keeps hitting stays someone to shoot at, whoever stops becomes cuffable again within a second. Fists don't
count — whoever throws punches is unarmed anyway.

## A 전당포 per district

`shops.MARKETS` gives each of the seven neighbourhoods its own buy-back percentage, but `pawn` was an entry in the mix
like the others and chance left three districts without one. `placeShops` now fills the gaps as it already did for the
clinic: first it tries to change the trade of an existing shop front — one more door is one more sign on a façade that
already had its own — and only if the district has none does it open one. Clinics and 총포상 stay untouchable.

The result is **5 districts out of 5 possible, not 7**: in Gimpo there are five buildings and they're all airport
volumes, in the countryside there's none that can hold a shop front. Those two rows of `MARKETS` remain reachable only
through the garage's price until the airport has interiors. On the other hand **the port now has its very first shop**,
and it's the counter with the worst buy-back in Seoul (0.34).

`shops` goes from 113 to 114 and `venues` from 324 to 325; the rest of the city doesn't move by a single unit, because
`placeShops` has its own rng.

## The futon no longer heals completely

It was free and restored you fully, which left the 병원 and the pharmacy with nothing to do: nobody buys a ₩14,000
dressing when they can sleep. Now rest goes up to 70% and no further, at 9 points per hour slept — a full night fills
from zero up to the cap, a nap doesn't. The last third of health has to be paid for, and it's the only thing that gives
the clinic a purpose.

---
