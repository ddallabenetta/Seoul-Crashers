# The campaign's foundations

> §5.27 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.27 — Five technical limits removed before writing a mission

This stage **adds nothing you can see**. It was for removing the points where the engine would have
resisted the campaign: five things that, left in place, would have been paid for at compound interest from
the first mission onwards.

The criterion they were chosen by: each one is a problem *of the engine*, not of the story, and each would
have been **more expensive later**. What depends on the script instead — panels, cutscenes, dialogue — was
left out on purpose.

---

**1. The event bus (`core/events.js`).** The world's facts were announced with eight fixed callbacks on
`Game` (`onPedKilled`, `onVehicleDestroyed`, …), called from thirteen places across `vehicle.js`,
`player.js`, `pedestrians.js`, `projectiles.js` and `shops.js`. It worked because there was **only one**
listener: `Game` itself. Twelve missions with five phases and two conditions per phase make about a hundred
triggers, and that way they would have been a hundred `if`s inside `main.js`.

The callbacks are still there and the callers weren't touched: each one **ends with an `emit`**. Whoever
wants to *observe* a fact subscribes. Two details aren't decorative: iteration runs over a **copy** of the
list (a subscriber that unsubscribes while being called is the normal case — a phase that closes on the very
event it was waiting for) and a subscriber's exception **doesn't stop the frame**, because a badly written
trigger mustn't switch the game off halfway through a chase.

The first real client is already in place: `ActorSystem` knows a character is dead because it's subscribed
to `pedKilled`, not because it checks every frame.

**2. The modes table (`core/modes.js`).** `paused` was a line in `main.update` with four `or`s in it, and
the game's modes were ten scattered booleans (`started`, `paused`, `indoors`, `menu.open`, `mapView.open`,
`shopMenu.open`, `metro.open`, `startMenu.open`, `shops.active`, `metro.inside`). It held while there were
two and a half of them: you're playing, there's a panel in front, you're looking at the title.

The modes the campaign needs are none of those three. A mission dialogue wants the world stopped like a
menu, the player stopped like a menu and **something animating anyway** like the game. Written with
booleans it would have been the fifth condition on that line **plus a branch in every place that reads
`game.paused`** — and those are in other files.

Now each mode declares what it allows (`worldRuns`, `playerRuns`, `duck`, `radioDuck`, `cursor`) and
**`game.paused` is derived**. Whoever read it works without knowing; `audio.updateBeds` and
`radio.contextGain` take the two `duck`s from the table instead of having the number written in-house. It
isn't a stack: the order of the list *is* the priority. It will become a stack the day two modes really
overlap, and that day that file changes and nothing else.

**3. The save is migrated instead of refusing (`core/save.js`).** It was the most dangerous and least
visible debt: `readSlot` threw away any slot with a `v` different from `VERSION`. That is, **the first new
field anyone added — story progress, persistent yards, an ending flag — would have wiped everyone's game.**

Now there's `MIGRATIONS`, a chain of `n → n+1` steps applied in a row: for a new format you write **only the
last step**, and whoever comes from three versions ago passes through on their own. A slot *from the future*
stays refused, because guessing what it contains is worse than saying “I can't read it”. The **seed** remains
the only reason to really throw one away: a different Seoul makes the saved coordinates meaningless.

Along with that, **who owns what** changed. `save.js` imported `WEATHERS` and read by hand the internal fields
of the player, clock, wanted level and shops; now every system has its own `snapshot()`/`restore()` —
`Player`, `DayCycle`, `WantedSystem`, `ShopSystem`, `ActorSystem` — and `save.js` no longer knows *what* they
contain, only where to put them. It was already the way `ShopSystem` handled emptied tills: now it holds for
everyone. The first step, `1 → 2`, is exactly this: the shop counters and the visited floor plans were in two
different keys and now they're together.

The save stays at **0.8 kB**.

**4. Named characters (`entities/actors.js`).** Everything that walks is pure streaming: it appears out of
frame, disappears beyond the ring, and if you go back it isn't the same person. That's fine for a crowd and
doesn't work for anyone with a name — someone waiting for you behind a counter can't vanish because you went
to fetch the car, nor be recreated alive after you killed him. The only precedent was `moored` vehicles.

The rule of the police and of NPC life applies: **no new entities**. An actor is a pedestrian from
`game.peds` with `p.actor`. What the system owns isn't the pedestrian, it's the **definition** — and the
whole difference lies there: the pedestrian is despawned like everyone else (with the wide ring of whoever
is inside a `life.js` event) and **recreated in its place** when you come back, because the position is in
the definition; what isn't recreated is **death**, which is also in the definition, comes from the bus and
ends up in the save. It doesn't run inside a building, where `game.peds` is swapped for the people on that
floor.

Today **no character is defined**: the first mission that needs one will define it. The mechanism, though, is
tested, and the test is in §9.

**5. The two small things.** A door can be closed **without it being closing time** (`shops.sealed`): it's
something that happened to *that* shop front — the shutter with the appraisal seal — not a property of the
business; it goes through `shopOpen`, which was already the only gate, and it's in the save. And
`game.markers` had always existed, read by `hud.drawMinimap` and `mapview.drawPanel`, **without anyone
writing it**: now there's `setMarker(id, …)`, with the `id` because the normal case is moving the blip, not
piling them up.

---

**What stays out, and why.** The comic panels and the opening cutscene were stage A of the plan in
`docs/storia/08-domande-aperte.md` and aren't here: they depend on the script and on rendering choices that
are agreed by looking at them, not deduced. They remain to be done, with their foundations already ready —
`ui/text.js` (automatic line wrapping at a fixed font size, which the game had never had) is the part of
that stage that was useful regardless, and indeed it stayed.
