# Sound direction for the panels

> §5.37 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.37 — Stage T6 of the rework: the panels have sound

Stage D's backlog left one item: “sound direction for the opening”. The script
([`02-cutscene-iniziale.md`](../storia/02-cutscene-iniziale.md)) had asked for it from the start — band
static, a dog, a siren — but the panel player (§5.28) didn't talk to the audio except for
`ui('move'/'close')`.

**The mechanism.** Two optional fields on the panel; without them, a panel behaves as before (it switches
off the scene beds and plays nothing).

| Field | What it does |
| --- | --- |
| `bed: { kkachi, sirenFar }` | gains of the beds, **held while the panel is on screen**; on a panel change they rise or fall with a 0.3 s ramp. `kkachi` is the scale of `beds.kkachi` on the street (0.02 under a line, 0.05 in the silences) |
| `sfx: [{ at, kind, vol }]` | hits at `at` seconds from the start of the panel. Today `kind` is only `'dog'` |

`Cutscene.enter` (new) reads them in `play` and halfway through a transition; `update` plays the hits that
are due. `audio.scene(levels)` sets `sceneLv`, which `updateBeds` reads **without going through the
mode's `duck`** (0.12: the world isn't there, but these *are* the scene): the static stays under
`mix.radio` as on the street, the siren doesn't. `sceneStop()`, called by `skip` and `finish`, zeroes the
beds with a 0.04 s time constant and closes `sceneBus` (which all the scene hits go through), so even a
bark already started dies with `ESC`.

**Three sounds.** The static is `beds.kkachi`, the usual one. The **dog** (`audio.dog`) is three sliding
sawtooth barks (520→300 Hz) plus a breath of noise, low-passed at 1.1 kHz, each with an alley echo at
0.21 s at 30%; it enters the space's convolver from `sfx`. The **distant siren** is a new bed
(`beds.sirenFar`): a triangle with a slow wail (0.32 Hz, ±170 Hz) and a low-pass at 900 Hz. It isn't a
turned-down `beds.siren`: that one is the chase, it carries the Doppler of the nearest car and is tied to
`updatePolice`.

**Where each sound goes, and why** (script line):

| Panel | Sound | From the script |
| --- | --- | --- |
| 1 | static 0.05 · dog at 8.6 s | “Band static” and “on the third [count]… a dog barking in the distance”; the count lasts 3.75 s, the third starts at 7.5 s. **Our choice:** the script doesn't give a second. If the player moves on earlier the dog doesn't bark (it returns in 27) |
| 8 | static 0.04 | “Static. A syllable, swallowed.” |
| 23 | distant siren 0.015 | “A squad car goes by, slows down, doesn't stop.” **Our choice:** how far away |
| 25 | static 0.035 | “the dashboard lights up, and the radio with it” |
| 26 | static 0.02 | not in the script: Kkachi's lines are read, and the static underneath is what remains on the street with a line on screen |
| 27 | dog at 1.6 s | “the same dog as in panel 1” crosses the alley |

M3 and M4 aren't hooked up: the act's script doesn't give an obvious moment, and restraint was asked for.
The mechanism is there, for whoever wants it.

**Numbers** (`cutscene-audio.scene`, master, theme music closed; floor of the silent panels rms 0.002):
panel 1 rms 0.011 peak 0.13 (the dog) · 8 rms 0.006 · 23 rms 0.012 (before tuning to 0.015 it was 0.025:
more than the urban floor of 0.015, for something distant) · 25 rms 0.005 · 26 rms 0.0035 · 27 peak 0.13.
The maximum is half a pistol (0.30). After `ESC`, 0.3 s later, the rms was back to 0.002–0.0027, i.e. the
floor.

**Known limit.** The scene beds are mono and at a fixed level: a squad car that *passes* has no envelope.
If needed, `sfx` can take a `'sirenFar'` kind with an envelope and panning.
