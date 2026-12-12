# Panels, pixel art and the opening cutscene

> §5.28 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The scene's script is in [`../storia/02-cutscene-iniziale.md`](../storia/02-cutscene-iniziale.md).

### 5.28 — Stage A of the campaign

Stage A ([`storia/08-domande-aperte.md`](../storia/08-domande-aperte.md)) asked for the panel primitives and the
opening cutscene. The foundations they rest on had already been built in §5.27 — event bus, modes table,
`ui/text.js` — so what remained here was the content. Along the way the user changed **two** things compared
with the script, and they're the two that determined everything else: **the dialogue**, rewritten because it was
unreadable, and **the rendering of the characters**, which went from silhouettes to pixel art.

---

## The dialogue: the scene wasn't elliptical, it was incomprehensible

The first draft was written by someone who already knew the story. On screen, for someone who didn't, it went
like this: it opens on a voice counting numbers without saying it's a radio; the poster announcing the demolition
of half the city is in hangul and nobody translates it; the funeral never says whose it is; the taxi driver asks
“da quanto manca?” (“how long has it been missing?”), which in the Italian of the time meant nothing; the final
revelation is a riddle in two sentences.

Now **three rules** apply, written at the top of `story/intro.js` and in the script:

1. **Every fact needed to understand is said once, plainly.** Who Jae-min is (panel 4), who the dead man is
   (11), what 한성개발 is (10), what the poster says (9).
2. **The narrator translates the hangul that carries plot** — `철거예정`, `편의점`, the name on the headstone —
   and not the decorative kind. It still only says verifiable things: times, heights, number plates, dates.
3. **Clues are made visible, never explained.** It's the distinction that held up everything else. The watch
   hand stopping between two marks and the thickness of 한성개발's envelope are *facts that couldn't be seen*,
   and the narrator now says where to look; Chun-sik's present tense and the clerk's “again?” are clues that
   looked like typos, and a line of note makes them noticeable without resolving them. The mirrored scar has no
   line: it has a portrait four times bigger.

The revelation in panel 26 gained a few words — “someone who has read the report” — and with them it's
understood on the first pass instead of at M4.

## The characters: from silhouettes to pixel art

> **Note (T6):** the real cast is **9 characters with 8 poses**, more than the figures below say (“seven poses”,
> “six poses” in `cast-sheet`): the cast source and `cast-sheet.scene` are authoritative. The panels' sound
> direction (`bed`/`sfx` fields) is in §5.37, `docs/storico/26-regia-sonora.md`.

The script said “faces have no features: they're read from the pose”. Implemented, it gave five identical black
silhouettes, and the user asked for the opposite: **visible subjects, recognisable and charismatic characters,
as 2D sprites**. Between ink comic and pixel art they chose pixel art, which is also the project's reference
(*GTA: Chinatown Wars*).

`render/pixelkit.js` was born from that, and the division is clear-cut:

- **Identity lives in the head**, and it's a 24×24 character grid written by hand, which reads in the source
  like a real sprite. It isn't an affectation: a face is recognised from three well-placed pixels — Chun-sik's
  receding hairline, the taxi driver's visor, the clerk's fringe — and those three pixels have to be *seen*
  while writing them.
- **The body isn't.** Torso, arms, legs and seven poses are parametric, one rectangle per piece: an extra pose
  costs four lines instead of a new grid, and the same head works standing, sitting and from behind.
- **Expressions are overlaid, not redrawn.** The grid carries the face at rest; eyes and mouth are rewritten on
  top, in the cells the template reserves for them. Four states — still, talking, laughing, eyes down — are
  enough for the whole scene and cost a handful of rectangles instead of four grids per character.
- **The crowd stays a silhouette**, and that's the point: it's what makes Jae-min read as the only one standing
  still.

Five heads drawn: Jae-min, Chun-sik, the taxi driver, the clerk and Seo Dong-hyeok — who is seen only once, dead,
in the funeral portrait. **Dulchae doesn't have one**, and that's plot: all we see of him is a hand.

With the faces the **framing** changed: where a panel has a line, the camera has moved in to a medium shot. Long
shots remain only where the subject is the city — the porthole, Seoul from above, the alley, the title.

## Music and the skip key

In the first draft nothing played under the panels, “because silence is a directing choice”. With the world
stopped and no effects, in practice it was a silent slideshow. Now there's **`intro`**, the third piece in
`core/music.js`: the same blend as the title theme — it's the same game, and the cutscene starts right from
there — but at half the tempo and without drums, because there's reading to do on top. A pad that comes in very
slowly, a bass note every four seconds, a muffled beat instead of the kick and a five-note phrase on alternate
bars. The progression always returns to the tonic: these are twenty-eight panels in which the protagonist
doesn't yet decide anything.

The level is raised by **the panel**, not by the music file: declaring `music: 1.35` is enough and the theme
rises. Only the last plate uses it, which is the title.

**Skipping** was already planned (decision 2) but it was `ESC` with a hint that faded after five seconds: a
shortcut you can always use but only see for five seconds is a shortcut that in practice doesn't exist. Now the
label **stays**, and the skip fades to black over six tenths of a second instead of cutting — the difference
between “I skipped” and “it broke”.

## The proof sheets, and what they found

Three new scenes in `.claude/tools/scenes/`, and each found something that couldn't be seen in the source:

- **`cast-sheet.scene`** — the whole cast enlarged, four expressions and six poses each. On the first pass half
  the characters were **invisible**: nearly black hair and an ink outline on a night background make a hole,
  not a figure. Hence the light rim always on and hair never black. It also found that Chun-sik, the game's only
  warm character, was snarling: open mouth with white teeth and no upturned corners.
- **`cutscene-sheet.scene`** — the twenty-eight panels in a single grid. It showed that the characters, centred
  in the plate, ended up **behind the dialogue box**. Hence `bust()` in `story/intro.js`, which keeps in one
  place the only measurement that matters: where a medium shot ends in a panel that talks.
- **`cutscene-run.scene`** — the scene actually run, from the menu to the game, and it **asserts**: nineteen
  entries covering modes, music, advancing, skipping and the handover. It's the one that says whether it works,
  not whether it shows.

## What's left for stage D

Kkachi's line at the handover is still a `hud.toast`: the `91.45` station and the table with predicates are
stage D, and it's the only point of the opening that stage will have to come back to. The same goes for the
scene's **sound direction** — the band static, the counting voice, the dog, the distant siren: the music is
there, the effects aren't, and it makes sense to do them where the timbre of Kkachi's static is born.
