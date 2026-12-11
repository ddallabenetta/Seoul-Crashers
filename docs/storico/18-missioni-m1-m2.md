# The mission system, M1 and M2, and the 병원 thread

> §5.29 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.29 — Stage B: two complete missions, and the engine that runs them

Stage A (§5.28) had put the campaign's first thing on screen. This one puts the first **playable** thing on screen:
two complete missions, one on the street and one indoors, with the system that runs them and that will have to carry
the other ten.

The criterion is the usual one: what holds for all twelve lives in the engine and not in the missions, and what knows
the plot lives under `src/story/` and nowhere else.

---

## 1. The engine (`core/missions.js`)

A mission is a **row of phases**, and a phase is a function that *sets up*, not a loop that checks: `enter` places
the blip, the interactive points and the bus subscriptions, then the phase sleeps until the fact it was waiting for
happens. `tick` exists for the few conditions an event can't express — having arrived somewhere, three seconds having
passed — and only for those.

Three decisions taken with the user ([`storia/08-domande-aperte.md`](../storia/08-domande-aperte.md)) are wired in
there, because they hold for all of them:

- **a single blip.** The marker always has the same id, so `setMarker` *moves* it instead of piling them up (§5.27).
  The invariant is checked by the scene: the markers on screen never exceed one;
- **failure restarts from the last phase**, not from the mission. It subscribes to `respawn` and `busted` and not to
  `playerDeath`, because when those two arrive the player has **already been moved**: re-entering earlier would mean
  setting up the phase around a corpse;
- **cutscenes are never shown twice.** `seen` is a list of sequences already played, it's in the save, and it holds
  both for resuming after a death and for a load.

**Everything a phase sets up is taken down by itself.** `ctx.on` and `ctx.point` are undone at the phase change:
without that, a mission resumed three times would leave three subscribers on the same event and the third pledge would
collect itself. It's why the context (`ctx`) is rebuilt on every call instead of being an object kept aside — a dead
phase can't move the next one's blip.

What goes into the save is **the position in the story**, not the story: mission, phase, the phase's notebook, and the
three lists that mustn't repeat (done, seen, facts acquired). It's 122 bytes, and restoring **re-enters the phase**
instead of skipping it — the same path as resuming after a death, and it's meant to be the same.

## 2. Dialogue (`ui/dialogue.js`)

`core/modes.js` had anticipated this mode and nobody had written it yet: the world stopped as in a menu, the player
stopped as in a menu, and **the city staying on screen under the box**. It was needed: half the missions' script is
two-line exchanges in the place where they happen, and covering that place with a hand-drawn plate removes the only
thing that sets them apart from a cutscene.

It costs a row in `MODES` (`duck` 0.4 instead of 0.12, because the world is still visible) and a box. It can't be
skipped: two lines get read.

## 3. Three things the engine didn't have, and that a mission demands

**A named character inside a building.** `ActorSystem` (§5.27) didn't go into shops, for a good reason — there
`game.peds` is swapped for the people on the floor. But Jo Ok-bun *is* behind a counter, and Chun-sik *is* in a pool
hall. Now a definition can declare itself `indoor`, and then it isn't the streaming that deals with it but the floor:
`shops.refreshCrowd` asks `actors.populate` who's there, the pedestrian **isn't rebuilt** between one visit and the
next (so you find the same wounds, the same position and the same body on the floor), and an actor stays in place even
when the premises are closed — someone waiting for you waits for you. Whoever doesn't know the floor plan's
coordinates in advance — the normal case, because floor plans are generated — passes `place(floor)` and receives them
the first time that floor is opened.

**A door held open by the story** (`shops.hold`). It's the exact opposite of `seal` (§5.27), and it comes from a
problem that would have come back with every mission: the 당구장 opens at 15:00, the 술집 at 17:00, the 노래방 at
16:00, and M1 starts at `08:24`. It isn't an oversight in the script — in that room the protection money is counted on
Tuesday morning with the shutter down — but without a way of saying so half the campaign would have to be moved to a
shop's opening time. `hold` opens the **address**, not the floor, because what's open is the front door and the
staircase belongs to the building. It's in the save like the seals.

**Three more events on the bus**: `shopEnter`, `shopLeave`, `floorShown`. The last is the one really needed:
`showFloor` is the single gateway to a floor — door, stairs, waking up on the futon — so it's the only place a phase
can learn where you are from.

## 4. Where things happen (`story/places.js`)

The script says “a 당구장 in Hongdae” and can't say more: the city is born from a seed and nobody chose the building
by hand. **The story places nothing: it searches.** The search is deterministic (same seed, same addresses), and it
isn't in the save on purpose — deriving an address is safer than remembering it, because a saved one would survive a
change to generation and point to a building that has meanwhile become a different one.

The real risk isn't finding the wrong address: it's **finding none** and leaving a phase without a target. So every
search has a fallback that widens the criterion (outside the neighbourhood, no minimum distance) instead of returning
`null`.

## 5. The two missions

**M1 · “Another Man's Coat”** — eight phases, five panels. It teaches driving and going into a place; the second point
says the line that's worth the whole mission (“But you already collected last night. You. Yesterday.”) and the third
**doesn't pay**: it's a shutter with the appraisal seal, and it's the story's first wall. It stays sealed for the rest
of the game.

**M2 · “What Stays Pawned”** — nine phases, five panels. It teaches the city on foot with three pledges scattered
about, which are **a single phase with three boxes** and not three phases: the player chooses the order and the blip
follows whichever is nearest, which is what “a single blip” means when there are three targets. The robbery at the
counter isn't a hand-written scene: it's two normal pedestrians placed among the people on the floor, so melee, rays,
aim assist and shock waves find them without knowing anything about this scene.

Two new pixel characters: **Jo Ok-bun** (eyes closed **in the grid**, not in the expression — she's blind, and in the
panels she never opens them) and **Jeong Han-su** (the glasses are his face, and the white coat is the only
light-coloured garment in the cast).

## 6. The 병원 thread

Outside the queue of stages, and hooked in here because **it builds up over the whole game**: if it arrived at the end,
all the deaths before it would have been silent for nothing. It's all text hung on `respawn`, which has existed since
§5.27.

The death count **isn't a new counter**: it's `stats.deaths`, which the game has kept since §5.15 and the save already
carries. Having two would mean having one that's wrong, and the M12 scene rests on that number. Almost every awakening
is a line at the end of the hospital message; four are a panel (the first, the third, the tenth, the first after M12)
and they close by themselves, or they'd become something you skip from memory. Lines never repeat: once they run out,
it switches to the form with the number.

The scene after M12 is written and wired: it's only waiting for someone to raise the `m12` flag.

---

## What this stage found on screen, and not in the source

Five panels out of ten were redone after the first proof, and none of the five read as wrong in the code:

- **M1's alley was black.** A light `wash` with four `block`s on top covering from 6% down isn't “an alley in shadow”,
  it's a switched-off screen: the sky must be left uncovered in the middle, or the next morning looks like the night
  before. And the car had a scale of `P.h * 0.0042` instead of `P.w * 0.46` — `car()` wants the **length in pixels**,
  not a factor;
- **Jo Ok-bun was a hat.** The counter drawn *after* the figure reached up to her forehead. Whoever puts a character
  behind a piece of furniture draws the furniture second, always;
- **the `구만기` engraving couldn't be read**: nine concentric circles ran under the name, and the highlight was a
  second overlapping pass instead of one shifted up by a pixel. It's a panel with **a single job** — making that name
  readable — and it was failing at it;
- **the nine objects on the shelf were nine dashes.** They have to be counted (in M10 another nine arrive, in M12 they
  make eighteen), so they have to be big;
- **four fingers in a row are a fence.** They need rounded fingertips and a thumb at the side, or it isn't a hand.

## Relies on

Event bus, modes table, save migrations, named actors, sealed doors and markers (§5.27) · panel player, `panelkit`,
`pixelkit` and the six writing rules (§5.28) · shops, floors and opening hours (§5.8, §5.11) · waking up on the ward
(§5.16) · gang yards (§5.12) · spontaneous robberies (§5.26).

## Would need

- **Kkachi**, which is stage D: the three radio lines in M1 and M2 are `hud.toast` until the `91.45` station exists, and
  they're the only point in these two missions that stage will have to come back to.
- **A carriable mission object.** M2's three pledges are three boxes in a notebook, not three things in hand: they
  can't be seen on you and can't be lost.
- **A tail with a distance threshold** (“he's seen you / you've lost him”), which M3 asks for straight away and which
  returns in M6 and M9.
- **A different answer from Jo after M6** (the “visits that change”,
  [`storia/07-radio-kkachi.md`](../storia/07-radio-kkachi.md)): today the counter always says the same things once M2
  is over.
