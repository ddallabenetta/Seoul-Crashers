# The orange chairs, Chun-sik after M9, the tally on Dulchae

> §5.46 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The script: [`docs/storia/05-atto-3.md`](../storia/05-atto-3.md) (“The orange chairs”) and
> [`07-radio-kkachi.md`](../storia/07-radio-kkachi.md). The previous stage: [§5.43](32-atto-iii-m9-m10.md).

### 5.46 — Stage G1b: the optional things in Act III that don't wait for M11

This stage brings four things the script gives as **optional and unflagged**: the Busan encounter, the third
“visit that changes”, the tally of the chances at Dulchae and calls 17 and 18. None has a blip. It's the
first stage born under the rule “one stage, one branch, one PR” (PR #31).

The choices the script doesn't make were **proposed to the user before the code**, and they're the ones
written below. They're also at the top of the files.

---

## 1. The orange chairs (`story/terminale.js`)

- **The door.** The 부산항 terminal is a landmark (`world/busan.js`) and landmarks have no shop fronts. The
  waiting room is an **invented shop front** (`busan-attesa`), like M7's cell (§5.42). It sits on the side
  of the building nearest the road node of `findBusan('traghetti')` and never in the water. It's a fixed
  point (`sala-porta`) **always open**: even before M10, and then the room is empty.
- **Who is already waiting.** Between **02:30 and 04:10**, once M10 is done, Dulchae is sitting in the middle
  row, in the second seat (`dulchae-terminale`, an interior actor defined *before* `shops.enter`). The
  player's chair is the fifth, **three seats along**. Whoever comes in before 02:30 finds the room empty.
  Sitting down (`sala-sedia`, `E`) runs the clock to **03:31**, the narrator's time, and when the curtain
  rises he's there. Whoever arrives after 03:31 just sits down.
- **Four panels** (`sedie-1…4`), once only (`missions.playOnce`, flag `sedie`). Then he gets up and **walks
  to the door**, and there he disappears: he doesn't go out into the street.
- **The game does nothing to prevent it.** You can shoot him while he's sitting, before sitting down
  yourself: then the scene no longer exists, because the chair only exists if he's alive. Or you can shoot
  him as he leaves.
- **“Between M10 and M11”.** The chair is there from the end of M10 onwards. M11 (G2) will have to add a
  condition: whoever has already boarded no longer finds him.

There's only one new mechanism: **a fixed point can have a `tick(dt, game)`** (`MissionSystem.update`).
Whoever leaves the room doesn't belong to any phase, and a fixed point had nowhere else to watch him walk.

## 2. The tally on Dulchae (`story/dulchae.js`)

**Only death counts**: flags `dulchaeUcciso` and `dulchae@m8`, `dulchae@busan`, later `dulchae@m12`, raised
by `pedKilled` on every actor that is him (`dulchae`, `dulchae-cortile`, `dulchae-terminale`,
`dulchae-assedio`). The chances you were present for aren't counted.

The tally **isn't kept in the actors**: each chance has its own actor, and once the scene is over it's
removed with `undefine`, which would take its death away with it. The story flags are already in the save,
so no step in `MIGRATIONS` is needed.

**M8 becomes a real chance.** Before this stage the blind yard was only panels, and he vanished as soon as
they ended. Now, until the panels, he has 9999 `hp` as on the street; afterwards (phase `fuori`) he has 30
`hp`, walks to the only door and disappears there: it's plate 9 of the script, “he walks away”. If you shoot
at him and miss, he runs off (`flee`) and ends up in the street like any frightened customer. Once he's dead
in M8, the room in Busan stays empty.

## 3. Chun-sik at the 당구장 (`story/visite.js`)

It's an `E` point like Jo's (`chunsik-visita`). **Before M9** he orders two 짜장면: “The one without onion is
your father's. He always has it like that.” **After** he orders one, and says a single line: “Your father
used to have it without onion. I can say that now.”

After M9 he stays in Busan, where he gets off at 서면. That's why **he isn't on his stool** from the start of
M9 to the end of M10: the time it takes for a train. The `chunsik` actor is now also put back after a load
(`afterRestore`, `missionStart`, `missionDone`); before this stage it only existed in the session in which
M1 had been played. `defineChunsik` and `poolSite` move out of `story/m1.js`.

## 4. Calls 17 and 18 (`story/kkachi.js`)

- **17 · `a3-gyeongbu`**: “Four hundred kilometres and nothing changes…”. The script copied it from Ko, M10,
  but Ko didn't say that sentence: rule 3 requires the original to exist, and so **Ko now says it**, in M10,
  at the workshop. The call waits for M10 and fires on the Gyeongbu outside the cities (`sullaGyeongbu`,
  ±400 px from the carriageway). “Alone” isn't an extra check: with a passenger on board 까치 is already
  silent.
- **18 · `a3-busan`**: the first time in Busan **in a car and alone**, once M9 is done. During M9 Chun-sik is
  on board and the radio is silent; and only someone who has heard the confession can say “Used to say.”
  Kkachi answers “Says.”: it corrects itself the wrong way round.

There are now **eighteen** calls in the table.

## 5. How to check it

- `atto-3.scene`, **at the end**: Chun-sik back in his place after M10 and his line in the past tense; the
  room's door, the empty room at one o'clock, the chair, 03:31, the four panels, him leaving and
  disappearing, the flag. Then from the top: at three he's already there, he's shot with the real pistol,
  the tally says `busan` and it survives a round of `snapshot`/`restore`. It takes two extra screenshots
  (`g1b-1-sala`, `g1b-2-se-ne-va`).
- `atto-2.scene`, in M8: untouchable before the panels, then he walks, and when hit he counts as `m8`. The
  entry `m8DulchaeSeNeVa` has changed meaning: before it meant “vanished”, now it means “walks”. After the
  shot the scene resets the wanted level: with stars on you the ticket gates stay closed, and two entries of
  call 13, much further down, failed without any defect in the game.
- Regression, at most two probes at a time: `impianto-campagna`, `missioni-run`, `kkachi`, `cortili`,
  `atto-1`, `atto-2`, `atto-3`, `arresto`, `guardie`, `walkers-census` (`dentroLamiera` 0) and `cutscene-run`
  with `--menu` (19 out of 19). All pass.
- `kkachi.scene`: 17 doesn't fire before M10, it fires after; 18 fires in Busan and corrects itself the wrong
  way round.
- `cutscene-sheet` and `cutscene-panel` accept `terminale`. The thumbnails showed that in three plates out of
  four the dialogue box covered the figures and the hands: the composition now sits in the upper half.

## 6. Things to know

- **The real journey from Seoul to Busan for call 17** isn't tested: the scene teleports onto the
  carriageway.
- **The room has no sound**: no `bed` on the four panels. If one day there's a hum from the vending machine,
  it should be measured as in §5.37.
- The floor plan's vending machine (`vend`) is the generic one from all interiors; in the panels it's red.
