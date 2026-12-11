# Procedural audio and radio

> §5.13–5.14 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.13 Seoul makes noise — procedural audio

It had been the first item in §6 for four phases: *“`game.audio` is still `null` and the four existing call points do
nothing”*. Now there's `src/core/audio.js` (~1,100 lines) and there are sixty-one call points, spread across twelve
files. **No assets**: just as the graphics are born from paths on a canvas, the sound is born from oscillators,
filters and two noise buffers generated at boot.

**Why synthesise instead of record** isn't just the §7 constraint. A synthesised sound is *parametric*, and in a game
where everything else already is, it pays for itself: a weapon's timbre is five numbers in the same table as its
damage; the engine changes revs with the gear and displacement with the vehicle's mass (a bus doesn't rev like a
sports car, and it isn't a second file); the siren slides in pitch when the squad car passes you, because Doppler is a
multiplication; the rain inside a shop is **the same** rain with the filter moved, i.e. it's the wall you hear, not a
“muffled rain” sample.

**Two families.** It's the distinction that holds the whole file together, and it's also in §3:

- **dry hits** — `shot`, `explosion`, `impact`, `melee`, `scream`, `ui`… They build two or three nodes, schedule them
  on the context's clock, end up in `_live` and `update` detaches them when they've finished. A ceiling of **24
  voices** at once: a minigun burst inside a fire with the crowd screaming would ask for hundreds.
- **continuous beds** — `city rain wind sea engine traffic siren rotor fire skid spin`. Switched on once and never
  off: every frame the gain is written (smoothed in JS, not with scheduled ramps, which would fill the automation
  queue without sounding better).

**A single listener, and it's the camera.** Distance → volume, horizontal offset → panning, beyond 1,500 px the sound
isn't even built. It works identically inside a building: the floor plan's coordinates are the camera's, and there
isn't a single special case for interiors in the whole file (§3).

**One bed per family, not per entity.** The surrounding traffic is **one** bed summing the speed of nearby vehicles,
not forty engines; sirens are **one** voice hooked to the nearest squad car, with the gain growing with the number of
others. Forty oscillators for forty cars would have cost the whole budget for a difference nobody hears.

**The call points are in the funnels**, not in the callers: `weapons.shoot` covers every firearm in the game (player,
police, thugs, drive-bys) with a single line; `projectiles.explode` every shock wave; `main.onVehicleImpact` every
bodywork impact, from a traffic shunt to the player's crash. Footsteps don't even have a call point:
`audio.updateWalk` counts them in **pixels travelled** by the player, which is the only way to keep them from drifting
out of step with running.

**What makes a sound, in order of how much you hear it:** the eleven weapons (a timbre per weapon, with crack, body
and a tail that bounces between buildings), explosions and the molotov (which *shatters*: glass before the flare-up),
the engine of the vehicle you're driving, sirens, impacts, the helicopter's rotor, the rain and the thunder arriving
**after** the lightning with the delay of sound, the urban background dropping with `urbanAt` and rising with the
hour's traffic, the surf near the coast, crackling fires, tyres, the minigun's barrels spinning up, footsteps
(different on wet tarmac and on a shop's tiles), screams, the door chime, the cash register, the star going up.

**The mixer** is in the pause menu (the **Audio** entry): four volumes — master, effects, ambience, interface — kept
in `localStorage` under `seoul.audio`. `F4` mutes. The interface has its own bus that **doesn't go through the
compressor** and isn't turned down in the pause menu: a menu click mustn't squash the explosion underneath, and in the
pause menu it must be the only thing you hear. The rest of the beds drop to 22% in the pause menu instead of switching
off: a sharp cut sounds like a fault.

**Measuring instead of listening.** Nobody has a speaker in headless mode, and the first mix “by ear” was wrong by a
factor of three: `.claude/tools/scenes/audio-census.scene` attaches an analyser to the master and reports rms and
peak. The measurement that found the defect:

| | before (by ear) | now |
| --- | --- | --- |
| urban ambience, rms | 0.083 | **0.015** |
| thunderstorm, rms | 0.168 | 0.045 |
| at the wheel, rms | 0.108 | 0.046 |
| pistol shot, peak | 0.44 | 0.44 |

The ambience had **the same effective value as a pistol shot** and the thunderstorm covered the explosions. Two
causes: gains tuned without hearing them, and pink noise, which at the same gain is ~3× louder than white (the
one-pole filter removes energy, and the compensation was exaggerated). Nothing could be seen in the source. **The ratio
to keep an eye on is ambience against hit**: below a quarter of a pistol's peak.

**Cost.** The audio step in JS is **0.04 ms per frame** — three hundredths of the budget, and that's not where it's
spent: the graph runs on its own thread. Side by side with `main` in the worst scenario (five stars, minigun, 20–24
live voices) the median fps goes from 33–35 to 31–32, i.e. within the container's noise; in the normal case (driving
in the city) the two measurements swapped places between two runs, which is how noise says “there's nothing to read
here”. The voice ceiling holds: 20 out of 24 in a minute of continuous explosions and fires, and only the five-star
chase with the automatic in hand touches it — which is exactly the moment it exists for.

**Left out, and why.** No music (that's something else: it needs directing choices, not a synthesiser); no reverb for
indoors/outdoors (a `ConvolverNode` needs an impulse response, i.e. an asset, or one to be generated — it's the
biggest thing missing and it would be heard); no real voices for pedestrians (the screams are stylised on purpose: a
formant with vibrato, kept quiet because any louder would sound fake rather than stylised); no car radio, which is
the first thing the player will look for and it needs music.

### 5.14 The radio: the only thing that talks to the network

The user's request right after §5.13: **real Korean stations**, without API keys, with keys in the car to change or
switch off, and the radio on in shops too at low volume. It's in `src/core/radio.js`, and a single rule governs the
whole file:

> **The game behaves identically when there's no network.** Nothing here can block boot, cost a frame or break
> anything: at most a station doesn't respond and the next one is tried. And until the player presses `R`, **the game
> doesn't send a packet to anyone** — station discovery starts when it's switched on, not at boot.

**Three technical choices, and each rules out an alternative that seemed more obvious.**

1. **It doesn't go through WebAudio.** It would have been convenient to send the radio into the §5.13 mixer and get
   ducking and the compressor for free. But a `MediaElementAudioSourceNode` with a source from another origin
   **without CORS headers goes silent** — and that's the norm for broadcasters' Icecast servers. A plain `<audio>`
   always plays; the volume is done with `el.volume`, which for background music is all that's needed.
2. **No hand-written station list.** Broadcasters' URLs change, and a hard-coded list is a list that rots. Stations are
   requested from **radio-browser.info** (open, free, **no key**, three mirrors tried in turn with a 6 s timeout),
   filtered on `countrycode=KR` and sorted by votes. Whoever wants to pin their own puts it in `localStorage` under
   `seoul.radio.stations` (`[{name, url}]`): those win and don't disappear if the directory changes its mind.
3. **Direct MP3/AAC only.** `<audio>` can't read a playlist (`.pls`, `.m3u`) or HLS (`.m3u8`), and there are no
   libraries. **This rules out KBS, MBC and SBS**, which broadcast in HLS with an app token: the independent stations
   on the list remain. It's a real limit, and it's better to know it here than to discover it believing it's a bug.

**Controls.** `R` switches on and moves to the next station, `Shift+R` switches off. Pressed where the radio wouldn't
be heard (on foot in the middle of the street) they say so with a toast instead of opening a silent stream. In the
car the HUD shows a plate above the speedometer — station name and three signal bars that flash until it locks on —
and **it shows even when off**, because nobody switches on a radio they don't know they have.

**Inside shops** it plays at `0.26` of the volume, and only in premises that really have one (`radio: true` in
`interiors.BUSINESSES`: 편의점, 약국, 옷가게, 분식, 술집, 당구장 — not the office, not the hospital, and not the
노래방, which already has music). **It's the same station as the car radio**: a second connection for a barely audible
background isn't worth the data traffic.

**Details that look small and aren't:**

- **`TUNE_SETTLE` (0.45 s).** Turning the dial you pass five stations in two seconds: without the pause five
  connections would be opened to listen to one.
- **`STALL_LIMIT` (11 s).** A station that doesn't send a playable byte is marked `broken` and skipped. Marked, not
  removed: next time round it may be back, but scrolling no longer trips over it.
- **The radio only loads when someone can hear it.** Outside the car and outside a venue with a radio, the element is
  paused: no stream flowing for nobody.
- **`fail()` exits immediately if the radio is off.** Detaching the source from an `<audio>` fires an `error` by
  itself — without that line, switching the radio off **switched it back on** at the next station.

**What was verified, and what wasn't.** That session's egress only allowed GitHub (`example.com` → 403 from the
proxy), so **the real streams were never listened to from here**. Everything else was, and with a fake station — a
WAV generated on the fly and served from a `blob:` — the whole path was tested: switching on only where it can be
heard, changing station, volume 0.56 in the car against 0.15 inside an open 편의점, pausing when getting out of the
car, pausing with the master mute (`F4`), switching off with `Shift+R` and staying off. The “no network” branch is
the one that really happens in this container: three failed mirrors, a toast, and the radio staying off without
breaking anything.

⚠️ **In headless mode, with the radio on, `probe.mjs` exits with 1** even when the game is fine: the browser logs
`net::ERR_...` by itself for every blocked request, and the probe counts `console.error`s. It isn't a JS error. Scenes
that aren't about the radio don't switch it on, so the problem never comes up by accident.
