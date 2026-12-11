# Act I complete: M3, M4, R1, tailing and the papers

> §5.33 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.33 — Stage E: the first reversal, put in the player's hands

Stage B had given the engine missions; this one gives it **a whole act**. M3, M4 and the link R1 close Act I — from
the envelope going down into a Gangnam car park to the soaked report at the bottom of a boat — and with them come the
two mechanics the script had been asking for over two stages: **tailing with a distance threshold** and the
**carriable mission object**.

The criterion is the usual one: what holds for more than one mission lives in the engine, what knows the plot lives
under `src/story/`.

---

## 1. Tailing (`core/tail.js`)

A rule with **two ends**: too far and you lose him, too close and he sees you. In between there's a wide band in
which nothing happens, and that's where the player has to learn to stay — which is why the indicator isn't a bar that
fills but **a slider between two red edges**: it says which way you're going wrong before it says by how much.

Two decisions that look like details and aren't:

- **nothing resets suddenly.** Leaving the band fills a tank and coming back drains it, twice as fast. One missed
  traffic light doesn't make a four-minute scene fail;
- **what gets you noticed isn't just distance.** Headlights on at night, touching bodywork and sirens on you weigh as
  much as sitting on his bumper, and they're the three things a player does without realising. The indicator names
  them, because a failure that can't be seen on screen looks like a bug.

The system **doesn't decide what failing means**: it raises the two tanks and sends `tailLost` or `tailSpotted` on the
bus. In M3 “you've lost him” resets the phase; in M9 it might not even be a failure.

**Why a car that actually arrives was needed.** Traffic chooses at random at each junction (§5.10): none of those
drivers is going anywhere, and a tail behind someone turning at random isn't a scene. Now `traffic.spawnScripted` puts
a story car on the road and `traffic.sendTo` gives it **a row of junctions** — the same A* that draws the route on
the map (§5.30), computed once at departure. From then on the car doesn't search for anything: at each junction it
takes the edge leading to the next node. All the rest of traffic still applies to it — traffic lights, safety
distance, queues — and that's what makes it look like a car and not a rail.

## 2. The carriable object (`core/carry.js`)

M2's three pledges were three boxes in a notebook: they couldn't be seen on you and couldn't be lost. That's fine for
a shopping list and not fine for the **two papers from pier 7**, which are the evidence the act turns on and which
you carry across half the port under fire.

The whole difference is in one line: **a carriable object can be lost.** Dying or getting arrested leaves it on the
ground where you were — nobody confiscates it, the uniform takes the arsenal (§5.16) and not a cargo register — and it
never vanishes: disappearing would be a failure with nowhere to go and put it right. The point where it falls **isn't**
where the player is when `respawn` arrives: by then they're already on the ward. It's the last good point where they
were seen, which the system keeps updated every frame for that line alone.

There's **one at a time**, like the blip and like tailing: two would mean an inventory, and this game doesn't have one.
It's in the save (v6, two fields) and the HUD writes it under the mission title, not in a box of its own — outside a
mission you don't carry any.

## 3. Three things the engine didn't have

**The appointment** (`ctx.waitUntil`). The script starts M3 at `03:20` and M6 at `14:00`, and the decision taken with
the user is that the blip leads **where you're expected**, not where it starts. Whoever reaches the junction at three
in the afternoon can't spend twelve real minutes staring at the clock: they settle there and the night passes. The
clock is **run forward**, not moved (`dayCycle.advance`), or the weather at dawn would be midnight's — and the black
curtain is the futon's, which is already the way this game says “hours have passed”.

**The framing held by a scene** (`camera.holdZoom`). From the top of M4's crane you need to see how big the port is.
There's no walkable height and this isn't the stage that adds one, but the camera can widen — except that **the player
rewrites the target every frame** (`player.update`), so without a lock a mission can't hold a framing for even half a
second.

**Death by script** (`actors.die`). Oh Se-jung falls halfway through the shoot-out and must fall even if he isn't on
screen at that moment: his pedestrian may have been despawned while you were on the other side of the forecourt, and a
death that depends on where you're looking isn't a death.

## 4. The two missions and the link

**M3 · “The Night Shift”** — ten phases, five panels. An appointment at four in front of an Itaewon 편의점 in the
rain, two cars that never meet, and a tail with headlights off up to a glass tower in Gangnam. It states **the fact of
Act I** and states it quietly: the 백호파 doesn't collect from 한성개발, it pays it. Losing her isn't game over — the
round repeats on Tuesdays and Fridays, so the saloon comes past again.

**And the volume really drops.** When Kkachi says “Turn it down”, the game turns down the mixer's real knob — the
radio's and the music's — and **doesn't turn it back up**. It's the piece from `00-soggetto.md` §6, and it's the only
scene in which keeping quiet *is* the mechanic.

**M4 · “Pier 7”** — eight phases, ten panels. The crane's register, the ambush among the containers, the crane, the
boat and the patrol boats. Oh Se-jung dies badly and **the game doesn't make a panel of it**: you just hear it (tone
rule — don't add one). The close is the first reversal: `171 cm` on a report, and a photograph that isn't mirrored
like the one at the funeral.

**R1 · “Cold Tea”** — one phase and three panels, and it's **a mission like the others**: a link with a system of its
own would be a second engine to maintain for four scenes. What it does fits in one word: Chun-sik says “says” instead
of “said”, and nobody corrects him.

Two new pixel characters: **Yoon Ha-eun** (her tied-back hair is her face: the bun sticks out of the profile, and
it's the only silhouette in the cast that breaks out of the head) and **Oh Se-jung** (the grey moustache, on a row the
expressions don't rewrite).

## 5. The continuity of the scar

M4's script says that in the funeral portrait the scar is on the left. **On screen it's been on the right** since
§5.28, and it's written in `pixelkit`'s grid that the print is the mirrored one. The panel and the narrator say what
can be seen — left and right swapped compared with the script — because the clue has to hold for whoever *looks*, and
the opening cutscene has been on screen for two stages already. Whoever touches `m4-7` should look at panel 11 of the
opening before turning a `flip`.

---

## What this stage found on screen, and not in the source

- **The figures ended up under the dialogue box.** Ha-eun, Oh Se-jung and both of R1's characters were drawn full
  length with their feet at the bottom of the panel: the text gradient takes the lower third, and not a pixel of them
  could be seen. A panel with three lines has room for a face **above**, and for nothing else.
- **The dialogue box can spill out of the panel.** Five Kkachi lines in a single plate and the first line ended up
  **beyond the top edge**. The rule written in `08-domande-aperte.md` really holds: if a panel turns out full of text
  the line is cut — or, as here, it's split into two plates, and the three seconds of static become the almost empty
  panel the script wanted.
- **The condensation was below the car window.** A light veil placed by eye “near” `car()`'s glass isn't a
  misted-up window: it's a broken window with a piece of plywood in its place. The window has to be computed from the
  same numbers `car()` uses.
- **The back of a head without shoulders is a vase.** `figure(..., 'back')` with a short `crop` draws only the hair's
  silhouette, and on screen it looks like an object on the table.
- **At night a dark crane disappears.** On the port forecourt the lattices must be **lighter** than the background,
  not darker.
- **A convenience store without shelves is a poster.** A light rectangle hung on a wall isn't a shop window: it needs
  the sign band above the glass, the mullions, and something dark inside.

And four defects that **only the test scene could see**, because in the source they're correct:

- **`ai.arrived` survives the phase.** The saloon collecting the envelope arrives *at the convenience store*, so the
  tail found it already “arrived” and ended in the frame it started.
- **An ambush spawned when the phase starts isn't there when you arrive.** Dying sent six men to guard an empty
  forecourt: streaming took them away while you were on the ward, and on your return the shoot-out closed by itself
  without you firing a shot. Now it spawns when you're there, and pauses when you move away.
- **Bodywork touched by traffic isn't bodywork touched by you.** With `hp < maxHp` the tail broke because of a
  collision between two strangers on the other side of the junction.
- **The player rewrites the zoom every frame**, so the crane camera lasted one frame.

## Relies on

Mission system, phases, blips and resuming (§5.29) · route on the map and A* on the graph (§5.30) · 까치 and `91.45`
(§5.32) · traffic AI driving (§5.10) · clock, rain and wet braking (§5.11) · port, piers and boats (§5.9) · patrol
boats and helicopter (§5.5) · waking up on the ward (§5.16) · panels, `panelkit` and `pixelkit` (§5.28).

## Would need

- **A walkable height**, which is the only thing in M4's script that couldn't be done: you don't climb the crane, you
  get to the bottom of it.
- **A different answer from Jo after M6** (the “visits that change”), left behind from B.
- **A second carriable object alongside the first**, the day a mission asks for two: today there's one, and for M4
  that's enough.
