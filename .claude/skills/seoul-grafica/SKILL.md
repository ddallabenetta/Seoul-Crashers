---
name: seoul-grafica
description: Seoul Crashers' graphic guidelines for any new work that touches how the game looks — sprites or assets generated with Picsart (vehicles, pedestrians, street furniture, objects, terrain), cutscene characters and illustrations, HUD, menus, logos, icons. Use it before generating an image, writing a prompt, cutting out a sheet or drawing a piece of interface, even when the request doesn't mention style.
---

# The graphic guidelines

These are the ones agreed with the user during the graphics rework (R0-R5, R3b, R2; details and
history in `docs/rework-grafico.md`, to be opened only for the stage you need). They apply to all
new work: **a new asset must look as if it was made together with the others**, not better and
not different.

## Two styles, and they don't mix

| Where | Style | Reference |
| --- | --- | --- |
| **The game world** (top-down view: vehicles, pedestrians, protagonist, street furniture, objects, terrain, roofs, interiors) | *GTA: Chinatown Wars*: clean cel-shaded comic, ink outlines, flat colours with a single shadow, light from the left | the assets already in `assets/` |
| **The illustrations** (cutscene characters, portraits, any full panels) | Korean noir comic: heavy ink, hatching in the shadows, light screentone, muted colours, realistic adult proportions | `docs/images/riferimento-stile-pannelli.jpg` (the user's illustration) and `docs/images/riferimento-foglio-cast.jpg` (cast scale and layout) |

A clean-comic pilot for the panels was **rejected** by the user: for illustrations they want the
noir of the reference. In the top-down world, on the other hand, noir can't be read at 20 px.

**Interface** (HUD, menus): inspired by GTA VI but in the game's palette. No solid panels: text
with a shadow straight on the scene, backgrounds that fade out, a stripe of colour on the left for
blocks. Colours: yellow `#ffd23f` (money, mission), pink `#ff5fa2` (titles, selection), cyan
`#38d6ff` (Kkachi, radio), amber `#ffb163` (voices on the phone), paper `#eef2f8`, ink `#07080b`.
English for text, hangul for signs and place names.

## The constraints that don't change

- **PNGs versioned in `assets/` and listed in `assets/manifest.js`, with the procedural version
  underneath.** The sprite drawn by code always stays: it's the fallback if the PNG is missing and
  the comparison under `?procedurale`. No remote URLs at runtime.
- **All or nothing per subject**: a character is never half PNG and half code (a pixel head on an
  illustrated body, a weapon drawn over a sprite). If a piece is missing, generate it or put the
  whole thing back to procedural.
- **No light halo around figures in the world**: the user saw it at night and rejected it. The
  thin `RIM` outline only exists in the panels.
- **Consult the user on style choices and make a pilot** (one or two subjects, a few credits)
  before generating a whole series; show the pilot in the game, not the sheet.

## Generating (Picsart)

- **Model**: `gemini-nano-banana-3`, `thinkingLevel: "high"`, `background: "opaque"`, 2 credits
  per image. 2K and 21:9 for character sheets. Flux (pick the id with `picsart_model_catalog`)
  works for objects and street furniture seen from above, but has repeatedly refused the
  protagonist and armed poses.
- **References with `imageUrls`**, and the prompt says what each one is for: "Use the FIRST
  reference image only for the drawing style… Use the SECOND for the sheet layout, figure scale,
  camera and finish: match it exactly. Do NOT copy their characters or backgrounds." Without the
  scale reference every sheet comes out at a different size. Files in `docs/images/` are uploaded
  with `picsart_upload_local_files`.
- **Sheets, not single images**: a subject's poses are generated together, or they don't stay the
  same subject. **Pure white** background, figures in a row with wide gaps, "nothing overlapping,
  no text, no labels, no ground, no floor shadows".
- **Top-down view**: "security camera on the ceiling, looking straight down", nose or head towards
  the top edge. Legs **hip-width apart, one on each side**, or in the walk cycle the front foot and
  the back foot overlap and look like a single leg.
- **Colour tinted in game**: car bodies and jackets are generated **lime green** and cut out with
  `--paint`; the game multiplies the mask by the colour. That way one PNG covers every tint.
- **Batches**: `items` up to 10 per call; never relaunch a call that seems stuck (it has already
  spent): query the job. Before a series, `picsart_balance`.

## Cutting out

- `.claude/tools/asset-cut.py` for the world (vehicles, street furniture, objects, pedestrians):
  `--size` in logical px, `--fit`, `--rotate`, `--paint`, `--walk`/`--shoulders` for cycles,
  `--blobs` for overlapping subjects.
- `.claude/tools/cast-cut.py` for the illustration characters: figures at the same scale with their
  feet on the bottom, square heads for the portraits, a 256-colour palette, `--head`, `--holes`.
- The background is removed **by flood-filling from the edge**: the white inside the silhouettes
  (shirts, lettering) stays, and the edge fades into the black of the ink, never into the white or
  the magenta of the key.
- Manifest entries are **prefixes**: the longest one wins. To rewrite the manifest, filter the
  lines; don't use regexes that run across the final `];` (it has happened).

## Verifying (always on screen)

```bash
node .claude/tools/sprite.mjs --expr "getPedSprite('swat',0,2)" --scale 8 --out /tmp/s.png
node .claude/tools/probe.mjs --seconds 5 --shot /tmp/scene.png            # by day
node .claude/tools/probe.mjs --seconds 5 --eval "game.dayCycle.hour=22.5" --shot /tmp/night.png
node .claude/tools/probe.mjs --menu --procedurale --seconds 3 --shot /tmp/fallback.png
```

For panels: `cutscene-sheet.scene` (a whole scene) and `cutscene-panel.scene` (one panel at full
size, `window.__SCENA` and `window.__PANEL`), described in `docs/strumenti.md`. Check by day
**and by night**, desktop, portrait (`--size 720x1280`) and compact (`--size 640x360`), and that
`?procedurale` brings back the code drawing without errors.

**Pitfalls already paid for:** panel busts cut at the same *body part* as the pixel art
(`ART_HEAD` in `pixelkit.js`), not at the same height; the newborn has a scale of its own
(`ART_SCALE`); the model puts Dong-hyeok's scar on the wrong side, and his PNGs are mirrored
(recheck on `m4-7`); Jo Ok-bun always has her eyes closed; Dulchae can only be told apart from
Jae-min by his right hand in his pocket.

At the end: the stage's section in `docs/rework-grafico.md`, the line in `HANDOFF.md`, and any new
tools in `docs/strumenti.md`.
