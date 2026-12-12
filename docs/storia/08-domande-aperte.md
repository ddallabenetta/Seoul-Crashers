# Decisions taken — and the only one still open

> Index: [`README.md`](README.md). This document was the list of questions to ask the user before
> touching the code. **Nine out of ten have an answer**, given explicitly: they stay written here
> as decisions, with the consequences they carry. Whoever implements starts from here, not from
> their own preferences.

---

## 1. Do the panels talk or not? → **Text only. Decided.**

No voices, no grunts, no speech. The panels are read.

**Consequences to keep in mind while writing:**

- **Lines must be shortened.** A dialogue that works when acted is too long when read. The
  exchanges in the three acts are already written short on purpose; if at drawing time a panel
  turns out full of text, the line gets cut, **the font size does not get smaller**.
- **Kkachi can no longer be told apart by timbre**, and telling it apart matters: it's the main
  clue to the seventh twist. It has to be done in writing — its lines don't carry a name in front
  like the others, but the frequency dial, and they always stand alone in the panel. The radio
  already has its static (§5.13): that stays and acts as its voice.
- **Silence has to be written**, because it can no longer be heard. Where the script says “seven
  seconds of static” (R4, M10) a still panel with nothing in it is needed, and it must be kept:
  it's half the character.

## 2. Can the opening cutscene be skipped? → **Yes. Decided.**

Always skippable, from the first launch.

**Consequence, already covered:** the three clue panels must not be lost, and they don't get lost
on their own. Panel 11 (the mirrored photograph) **comes back in M4**, next to the real photo;
panel 19 (the right hand in the pocket) comes back in M7 and M8; panel 26 (Kkachi's first line) is
repeated by Kkachi itself in M4 and R4. Whoever skips the opening reaches the same reversals
through another door. **No album to build in the menu.**

## 3. How is a mission started? → **One blip for the active mission. Decided.**

Just one, on the mission in progress. No list of errands on the map.

**Consequence:** missions the script triggers by a place or a time (M3 at `03:20`, M6 at `14:00`)
put the blip **where you are expected**, not where it starts — the blip is the destination, and
the time is given by the opening panel or by Kkachi.

## 4. What happens when a mission fails? → **It restarts from the last phase. Decided.**

The phases are already written, numbered, under the “Playthrough” heading of each mission.

**Consequences:**
- **Cutscenes are never shown twice.** Resuming from a phase doesn't replay the panels.
- **The two exceptions already in the script remain**, and they were written before the decision,
  so they hold: **M9** repeats the dialogue of the stretch (it's the only possible penalty in a
  mission made of conversation) and **M12** restarts with fewer people alive beside you, because
  the ending counts the living.

## 5. Can missions be replayed? → **still to be decided**

It's the only one left, and it blocks nothing: the whole system can be implemented without an
answer, and the answer given at the end.

The proposal stays the same as before: **no** within the game in progress (it would spoil the
story, and the save is small on purpose — §5.15), **yes** from a “Rewatch” entry in the menu that
replays only the panels, without replaying anything. It costs a list of panels seen, in the save.

## 6. How heavy is a panel? → **One panel = one function. Decided.**

Like a sprite (§5.4): a function that draws onto an offscreen canvas, with shared primitives
(silhouette, sign, rain, neon, glass, interiors). The cost is source code, not memory: drawn on the
spot and thrown away.

**Consequence:** ~110 panels in the whole script, and they must be split — **one file per act**,
plus one for the opening cutscene, plus one for endings and epilogue. A single three-thousand-line
`panels.js` is exactly the file this project has never had.

## 7. Does yard ownership become persistent? → **Yes. Decided.**

State on the turf, inside the save, with an effect on trade.

**Consequence, and it's the most important of all:** **it must be done before the missions, not
inside M5.** It's the only thing in the campaign that changes the world permanently, it touches
the save (§5.15) and the prices (§5.8), and M5 merely uses it. It was already listed in §6 as open
debt: now it has a reason and a date.

## 8. Three endings or one? → **Three. Decided.**

A (태워), B (틀어) and the hidden C (지워).

**Consequence:** **the twenty-four radio calls become mandatory content**, not optional for whoever
develops the game. One of the three conditions of ending C is having listened to twenty of them;
without the calls, C would be a reward for nothing. Also needed: an ending flag in the save (for
the post-credits scene) and the three hidden conditions to track.

## 9. Is Kkachi a system or written by hand? → **A table of lines with predicates. Decided.**

Like `WEAPONS` or `BUSINESSES`: each row is a call with its condition (place, time, weather, first
occurrence of an event, story progress) and its text.

**Consequence:** the system also serves **the service lines** (the twelve lines when getting into
a car, getting out of prison, the five stars during which Kkachi stays quiet) and will stay useful
for side activities. It's tuned like everything else, and goes into `docs/parametri.md` once it
exists.

## 10. Missions first or side activities first? → **The story first. Decided.**

Deliveries, taxis and races afterwards. The Seoul–Busan corridor gets its meaning from M9 and
keeps it.

---

## The stages, now that the answers are in

Confirmed as the work plan. Each stage can be tried on its own, which is how this project works
(§7), and **they're delivered one at a time**.

| Stage | What it contains | How to try it |
| --- | --- | --- |
| **A** | panel primitives + **the opening cutscene** (28 panels, skippable) | start the game and watch |
| **B** | mission system: single blip, phases, resume from the last phase + **M1 and M2** | two complete missions, one on the street and one indoors |
| **C** | **persistent yards** (in the save, with an effect on trade) | take a yard, quit, reload, it's still yours |
| **D** | Kkachi: `91.45` station, table with predicates, the eight Act I calls and the twelve service lines | drive around Seoul with the radio on |
| **E** | complete Act I (M3, M4) + R1 | the first reversal in the player's hands |
| **F** | Act II (M5–M8) + R2, R3 + the eight Act II calls | the act that asks the most new things of the engine |
| **G** | Act III (M9–M12) + R4 + the eight Act III calls and the optional Busan encounter | the journey: it needs everything that came before |
| **H** | the three endings, the end credits, the scene after | and at that point Phase 3 is closed |

**One thing changes compared with the first draft:** persistent yards move up to stage C, before
the missions that use them, for the reason given in point 7.

**And one thing isn't in the queue:** the 병원 thread ([`09-ospedale.md`](09-ospedale.md)) must
be hooked into **B**, because it builds up over the whole game and at H it would be too late. It
costs one integer in the save and nothing else.

**We start with A.**
