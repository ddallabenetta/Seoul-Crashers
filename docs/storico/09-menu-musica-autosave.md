# Start menu, music and autosave

> §5.18–5.20 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.18 The start menu: Seoul runs behind the title

It had been in §6 since saving existed: *“there's no start screen: the game starts on the street and an existing
save is announced with a toast”*. Whoever came back the next day had to know that “ESC → Saves” was the place to
resume. Now the first thing you see is a front door, and **“Continue” is the first entry** — it's only there if
there's something to continue, because a greyed-out entry at the top of a four-line menu is worse than an entry
that isn't there.

**The background is the game, not a picture.** At boot the world is already on and the loop is already running:
traffic, pedestrians, effects and lights move behind the title (`Game.updateAttract`), and the camera makes a slow
circuit around the starting point. It costs as much as a game frame — which would have been drawn anyway — and the
first impression is a Seoul that moves instead of a postcard.

The two things that **don't** run, and they're choices:

- **The player.** `player.update` isn't called, so they don't respond to controls, don't get run over and don't
  drown. Blocking input upstream would have been more invasive: the menu uses that input.
- **The clock.** Ten minutes spent reading the menu are ten game hours (§5.11), and the game would start at a time
  decided by how long it took to press Enter.

**The camera circles tightly on purpose** (250 × 170 px, one lap every ~40 s). Streaming injects traffic around the
**player** and despawns it based on distance from the player (§3): a camera that wandered off would frame empty
streets with cars vanishing in plain view. A flight over the city would need a second population system, and it's
not worth the price.

**The save cards are the same** as in the pause menu: they ended up in `src/ui/saveslots.js` (`SaveSlots`), which
both menus instantiate with the only difference that matters — from the start menu you can't *write*, because there's
no game to save yet. Two separate lists would have drifted apart at the first change. The same goes for the list of
controls (`CONTROLS` and `drawControlsList`, exported from `menu.js`).

**`?autostart` skips the menu.** `probe.mjs` passes it by itself: a test scene must find the game on the street, with
the player responding to controls, exactly as before the menu existed. To photograph the title there's `--menu` (§9).
Without this, every existing scene would have found itself facing a player who doesn't move, and the way of finding
out would have been half an hour lost wondering why.

A welcome side effect: the gesture browsers demand before starting audio (§5.13) now comes **before** the game, not
during it. You press a key to navigate the menu, and the theme starts there.

### 5.19 Music: two pieces, and above all a direction

It was at the top of §6 and in a note at the head of this file: *“a theme is missing, and so are the pieces that
accompany a mission or an escape. It's a matter of direction and must be agreed”*. The technical side wasn't the
problem — `audio.js` already plays eleven weapons from oscillators — and indeed `src/core/music.js` is the short file
of this round. **The real question isn't what it sounds like: it's when it starts and when it goes quiet.**

The three rules, and all three are renunciations:

1. **Nothing plays on the street.** Seoul already has its own background — traffic, rain, signs, sirens — and
   covering it with a continuous bed would take away, not add.
2. **It plays where the game talks about itself**: the start menu and the chase. They're the two moments when
   there's nothing to listen to *in* the world and everything to feel *about* the world.
3. **The radio always wins.** If the player has switched on their station (§5.14), the game's music doesn't overlap
   even with five stars on them. The radio is *chosen* music.

**The two pieces.** Both run on four bars in A minor, with the pentatonic as the reference scale — five notes, and
it's also the scale of traditional Korean music.

| | theme (menu) | chase |
| --- | --- | --- |
| pace | 84 bpm, i-VI-III-VII | 148 bpm, i-i-VI-VII |
| what's in it | a pad holding the chord, bass, arpeggio, no real drums | kick on the quarters, snare on 2 and 4, bass in quavers |
| layers | — | chords from 3 stars, refrain from 4 |
| when | `!game.started` | `wanted.level ≥ 2`, outside a building, radio off |

The layers that come in with the stars are what you hear most: **the music tells you how much trouble you're in
before you count the stars on the HUD**. The piece's volume rises with them (`0.72 + 0.28 × intensity`).

**Two stings** (`music.sting`), which aren't music but punctuation: `go` when leaving the menu — three rising notes
and a thud, the only thing that says “you're in control now” — and `busted` on arrest. They have **their own bus that
never fades**: they play exactly where the music is silent, and on the piece's bus they would come in at the volume of
whatever was there before.

**Technically it's a look-ahead scheduler**, not a sound per frame. Each `update` round schedules the next 0.25 s of
notes on the context's clock. Playing at the game loop's `dt` would mean a long frame is a late note, and sixteen late
notes are a song that limps: **the loop decides what, the audio clock decides when.** If the context has moved on
without us (tab in the background, unmuted) it restarts from now instead of firing all the backlogged notes at once.

**Changing piece goes through silence.** The old one fades (half-life 0.3 s, ~1.9 s in all), and only below 0.01 does
the pattern change and restart from bar one. Cutting mid-bar sounds like a fault — it's the same reason the beds
drop in the pause menu instead of switching off (§5.13).

**The music bus goes through the compressor**, unlike the interface bus: when a grenade goes off the music must drop
like everything else, or a piece carrying on regardless over an explosion makes it seem small. The mixer has a
**Music** row (`mix.music`, default 0.7), and its test sample is a chord and not a click — almost always nothing is
playing at that moment.

**Measured** with `.claude/tools/scenes/music-census.scene` (§9), which is to the music census what audio-census is
to the mix:

| | rms | peak |
| --- | --- | --- |
| theme, on the menu | 0.045 | 0.26 |
| on the street, clean | 0.015 | 0.06 |
| chase at 3 stars | 0.034 | 0.24 |
| chase at 5 stars (with sirens and lead) | 0.069 | 0.60 |

The reference stays that of §5.13: **ambience against hit**. The music sits above the urban background (0.015) and
below the peak of a pistol (0.44). The first tuning had the chase at 0.077 rms in the audio census's worst scenario,
i.e. 40% above the value without music: the piece came down to `LEVEL.chase 0.5` and the kick to 0.42, and that
scenario now sits at 0.068. **JS cost: 0.001–0.003 ms per frame**, i.e. nothing — the notes are played by the graph
on its own thread.

**Left out, and why.** No piece for quiet driving: that's the radio, and when there's no network silence is still
better than a loop going round for twenty minutes. No music in interiors (the 노래방 would have some, but it would
need a piece per venue). No mission music: it'll be written together with the missions, because mission music
without the mission is a track that doesn't know where to start and where to end.

### 5.20 Autosave: one more slot, and only where you can restart

§5.15 had chosen **not** to have it, for a good reason that's still true: *“an autosave that fires by itself while you
have four stars on you is a trap”*. But the reason doesn't say “never save on your own”: it says **where**. The
automatic save here doesn't fire whenever it likes.

**A slot of its own, the fourth.** Key `seoul.save.auto`, and nobody touches the three manual ones: an autosave that
overwrites what the player has put aside is an autosave that loses them the game instead of keeping it. In the list
there are four cards, and on the `AUTO` one the save button is greyed out — the game writes that one.

**Four moments**, three of which are events that already know they're good:

| When | Why there |
| --- | --- |
| after sleeping on the futon of a 주택 | it's the save point of any game that has one: you sleep there on purpose when you've put away something you don't want to lose |
| on leaving hospital | zero stars, full health, standing in front of a door |
| on leaving the cell | likewise, and it's the defeat that costs most (six hours) |
| every 4 minutes on the street | the only one that has to ask itself |

**There's only one condition, written three ways** (`save.canAutosave`): only a point you can restart from is saved.
Zero stars (or you'd reload inside the chase), not dying and above 25 HP (or you'd reload a step from death), no
handcuffs tightening (or you'd reload under arrest). When the answer is no, the timed autosave **tries again in
20 s** instead of skipping the round: asking `localStorage` sixty times a second for a whole chase would be the other
way to get it wrong.

**It can be switched off.** `F` on the saves panel (in both menus), state in `localStorage` under `seoul.autosave`,
and the `AUTO` card always says whether it's on or suspended. Whoever thinks like §5.15 switches it off and never
hears about it again.

A toast says so every time (`Autosave · after sleeping`) with an interface sound: a save that happens behind your back
is a save the player doesn't trust. The cost is that of §5.15 — **0.7 kB and one `JSON.stringify` every four
minutes**.

---
