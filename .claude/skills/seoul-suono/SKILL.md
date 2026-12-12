---
name: seoul-suono
description: Add, fix or balance a Seoul Crashers sound — gunshots, engines, sirens, rain, interface — knowing where the call site goes and how to measure the level without a speaker. Use it when the request is about audio, sounds, volume, sirens, engines, music, silence, or "you can't hear it / it's too loud".
---

# Touching the audio

All audio goes through `src/core/audio.js`: oscillators and noise generated at boot, and since the
**audio rework** ([`docs/rework-audio.md`](../../../docs/rework-audio.md)) ElevenLabs samples in
`assets/audio/` laid on top, with the synthesized sound as the fallback. A new recorded sound follows
that document's procedure (generate, `sfx-prep.py`, manifest, `smp` branch, census with and without
`--procedurale`); `veicoli-census.scene` measures the beds one by one, `persone-census.scene` the hits
of people, interface and panels. A sound with several takes (`step_grass_1`, `_2`…) is played with
`_any(base)`, one without a position with `_flat(name, vol, bus)`: they return `null`/`false` if the
file is missing, and the fallback stays underneath.

The rest of the game talks to it with a single line: `game.audio?.something(...)`.

## The two families, and how to choose

| | One-shot hit | Continuous bed |
| --- | --- | --- |
| What it is | born, plays, dies (`shot`, `explosion`, `ui`) | always on, its gain moves (`beds.*`) |
| What starts it | a **call site** in the game | `audio.updateBeds`, every frame |
| Cost | 2-4 nodes per hit, capped by `MAX_VOICES` (24) | fixed, ~30 nodes in all |
| When to pick it | an event (a shot, a door, a star) | a **state** (you're driving, it's raining, there's a siren) |

**A sound that lasts more than half a second and depends on a state is a bed**, not a sequence of
hits: starting an oscillator sixty times a second costs and clicks.

## Adding a new sound

1. **The method** in `AudioSystem`. It's built from three bricks, and nothing else is needed:
   - `_at(x, y, vol, duration, bus)` → the destination, already attenuated by distance and panned.
     **It returns `null`** if it's too far, too quiet or the voice cap is full: if it's `null`, build
     nothing. `x` set to `null` = a sound with no position (interface, thunder, your own death).
   - `_tone(dest, { type, f0, f1, dur, peak, attack, sweep, t })` → an oscillator with an envelope;
     `f1` slides the frequency, and it's half of a sound's character.
   - `_noise(dest, { dur, peak, attack, pink, rate, t })` → a burst of noise.
   - `_filter(dest, type, f0, q, { f1, sweep })` → goes **in front** of a source:
     `this._noise(this._filter(out, 'bandpass', 1800, 3), { dur: 0.06 })`.

   `t` is a delay in seconds: that's how thunder arrives after the lightning and how an explosion's
   tail doesn't smear into the bang.

2. **The call site**, with optional chaining: `game.audio?.newSound(x, y)`. Put it where the event
   **really happens**, not where it's decided — and look for the funnel: `weapons.shoot` covers every
   firearm in the game (player, police, thugs), `projectiles.explode` every blast wave,
   `main.onVehicleImpact` every impact.

3. **If it's a state**, add a bed in `buildBeds` instead and write its `target` in `updateBeds`. The
   gain is damped by itself (`damp`) and written to the parameter: don't schedule ramps every frame.

## Pitfalls of this file

- **A suspended context isn't harmless.** If `ready` is false (no user gesture, or the tab in the
  background) the clock is stopped and everything you schedule stays queued. That's why `ready`
  checks `ctx.state === 'running'` and not "I built it".
- **The listener is the camera, not the player.** With the rifle scope the camera slides away, and
  you must hear what you see. Corollary: a sound generated *before* a `snapTo` (a door, a teleport)
  comes out very far away and is discarded — call it afterwards, as `shops.stepOutside` does.
- **Inside a building everything works the same**: the floor plan's coordinates are the camera's.
  The only thing to do is muffle, not switch off (see `rain.hp.frequency`).
- **Pink noise is louder than white noise** at the same gain: the buffer is already compensated in
  `makeNoise`, don't redo it by hand in individual sounds.
- **A noise's peak doesn't tell you how loud it sounds.** Balance on the RMS value, see below.

## Measure instead of estimating

None of us has a speaker headless. The level is measured with an analyser attached to the master —
there's already a ready-made scene:

```bash
node .claude/tools/probe.mjs --seconds 2 --quiet \
  --script .claude/tools/scenes/audio-census.scene
```

It returns the **peak of each hit** and the **RMS + peak of each scenario** (ambience, storm,
engine, chase), the live voices and the cost in ms of the audio step.

Healthy values (headless Chromium in a container, factory mix):

| | rms | peak |
| --- | --- | --- |
| urban ambience | ~0.015 | ~0.06 |
| storm | ~0.045 | ~0.3 |
| at the wheel | ~0.045 | ~0.15 |
| chase at 5 stars | ~0.068 | ~0.5 |
| single shot | — | 0.30 (SMG) → 0.60 (sniper rifle) |
| explosion | — | 0.60-0.75 |

The chase includes the **music** (§5.19): without it, it was ~0.055. If you touch the chase track,
the census to look at is the other one (see below).

**The ratio that matters is ambience against a hit.** On the first pass the ambience had the same
RMS as a pistol shot: you couldn't see it in the source, you could in the census.

To listen by ear you need a real browser: `python3 -m http.server 8123` and a click on the page
(audio starts on the first gesture). `F4` mutes, the **Audio** panel of the pause menu has the four
volumes.

## Music is a third family

`src/core/music.js`. It's neither a one-shot hit nor a bed: it's a **look-ahead scheduler** that
every frame schedules the notes of the next 0.25 s on the context's clock. If the request is about
music, you almost always touch **a single function**:

| You want to… | You touch |
| --- | --- |
| start a track at a new moment (a mission, a venue) | `music.direct` — it's the only place that knows anything about the game |
| change how a track sounds | `stepMenu` / `stepChase`: `i` is the step (an eighth note), `t` is **when** it will play |
| add a track | an entry in `BPM`, one in `LEVEL`, a progression in `PROG`, a `stepX` and a line in `step()` |
| a sting (victory, defeat, scene cut) | `music.sting`, and send it to `this.stings` — the track's bus may be at zero |

Non-negotiable rules, because they're the reason the music isn't annoying:

- **Nothing plays on the street**, and **the radio always wins** (§5.19). Before adding a track
  that plays often, ask yourself what it covers: Seoul already has a background of its own.
- **Don't play on `dt`**: a long frame becomes a late note. Schedule on `ctx.currentTime + …`,
  always.
- **Changing tracks goes through silence** (a ~1.9 s fade): never cut mid-bar.
- **Every node disconnects itself** (`onended`): twenty gains a second left attached make the graph
  grow for the whole game.

```bash
node .claude/tools/probe.mjs --menu --seconds 1 --quiet \
  --script .claude/tools/scenes/music-census.scene
```

It gives the RMS and peak of the theme and of the chase at two star levels, **and checks the
direction**: that the track is silent on the street and with the radio on. References: theme
~0.045, chase at 3 stars ~0.034, on the street ~0.015 (which is the urban background, i.e. zero
music). It needs `--menu`, or the theme doesn't start.

## Space, and why it isn't a property of the sound

Since §5.21 the `sfx` bus has a **parallel send into a `ConvolverNode`**: the dry signal reaches the
compressor on its own, the convolver adds the wet. Four spaces in `SPACES` (`open`, `street`,
`alley`, `room`), chosen by `pickSpace` by looking at **how many sides the walls come from** around
the listener.

What you need to know before touching it:

- **A new sound on `sfx` is already in the space.** There's nothing to do, and there's no
  per-sound parameter: if you send it to `amb` (rain, city, wind, sea) it stays dry, and that's
  right — an ambient bed passed through a tail is mud. `uiBus` never goes through it.
- **The tail isn't swapped live.** `updateSpace` fades the return to zero and *only then* changes
  `rev.buffer`, the way `music.direct` changes track. If you add a space, don't bypass it.
- **Every impulse response is normalized to unit energy** (`makeImpulse`). It's the only reason the
  `wet` values in `SPACES` can be compared with each other: if you add one by hand without
  normalizing it, its length becomes a volume.
- **Distance is yet another thing.** The space says *where you are*, `shot` looks at *how far the
  source is* and removes its crack (`FAR_RANGE`, `FAR_TAIL`). They are two effects that add up and
  mustn't be confused.

```bash
node .claude/tools/probe.mjs --seconds 2 --quiet \
  --script .claude/tools/scenes/reverb-census.scene
```

The tail of the same shot in the four spaces. References: 192 · 248 · 457 · 632 ms
(`open` · `room` · `street` · `alley`). **Read them as a column**: the order is what matters, the
absolute values depend on the machine.

## Whoever screams has a voice

`VOICES` in `audio.js`: four timbres (`uomo` man, `donna` woman, `giovane` young, `anziano` old),
each with an `f0`, **two formants** and its own tremolo. The formant is what makes a voice *that*
voice: moving only `f0`, which is what was done before §5.21, gives the same timbre sung higher. Who
gets which voice is decided by `pedestrians.VOICE_MIX`, a weight per pedestrian type.

A new throat sound (a call, a moan, an order) goes through there: `scream(x, y, voice)` and
`hurt(x, y, isPlayer, voice)` are the two examples, and the caller always passes `p.voice`.

## The radio is something else

`src/core/radio.js` **doesn't go through `audio.js`'s graph** and is the only part of the game that
talks to the network. If the request is about stations, streaming or the radio volume, these are the
rules:

- **An `<audio>`, not a WebAudio node.** A `MediaElementAudioSourceNode` with a cross-origin source
  without CORS goes *silent*, and that's the norm for broadcasters' Icecast servers. The volume is
  done with `el.volume` = `mix.master × mix.radio × context`.
- **`<audio>` can't read HLS or playlists**: `.m3u8`, `.pls`, `.m3u` must be filtered out (`usable`),
  or they look like broken stations. That's why KBS/MBC/SBS aren't there.
- **Stations are discovered, not written**: radio-browser.info, no key, three mirrors. A hardcoded
  list rots. To pin one: `localStorage` → `seoul.radio.stations` = `[{name, url}]`.
- **Nothing may depend on the network.** No request before the player presses `R`, no stream open if
  nobody is listening, a silent station flagged and skipped after 11 s.
- **Test it without a network** by injecting a fake station instead of looking for a real one:

```js
// a WAV generated on the fly inside a blob: it sounds like a station, without leaving the browser
game.radio.stations = [{ name: 'Test FM', url: URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })) }];
game.radio.discovered = true;
```

⚠️ With the radio on and the network closed **`probe.mjs` exits with 1**: those are the
`net::ERR_...` the browser logs, not game errors (HANDOFF §5.14).

## A new weapon

`GUN_TONE` in `audio.js` is one row per weapon: `f` (centre of the crack), `dec` (how long it
lasts), `body` (the low thud underneath), `tail` (the tail between the buildings), `gain`. **It isn't
mandatory**: without a row, `gunTone(spec)` derives the five numbers from damage and rate of fire and
the weapon immediately sounds like something. Add it when you want that weapon to have a character of
its own — it's the eighth point on the `/seoul-arma` list.
