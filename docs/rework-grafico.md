# Graphics rework with Picsart

> General index and reference map: [HANDOFF.md](../HANDOFF.md).

Goal: bring the graphics towards the look of *GTA: Chinatown Wars* (cel-shaded comic, ink outlines,
flat colours) with images generated on Picsart, **without losing the procedural version**: every
sprite is still drawn by code too, and a missing PNG brings it back.

Decisions made with the user (December 2026): PNGs versioned in the repo, yes; Chinatown Wars style;
the procedural version stays as a permanent fallback; an initial budget of ~450 credits.

## The stages

One stage, one branch, one PR; the user tries it before moving on to the next.

| Stage | Content | Status |
| --- | --- | --- |
| **R0** | the `assets.js` loader, `asset-cut.py`, `--procedurale` in the tools, style tests, 4 test vehicles | done |
| **R1** | the 17 vehicles and the wrecks, with **body tinting** (the colours of `VEHICLE_COLORS`) | done |
| **R2** | panel characters and call portraits from PNGs (the backgrounds stay procedural) | done: all 16 characters (PR #34) |
| **R3** | street furniture: 38 types, variants of trees, bushes, orchards and bales; tinted stalls and umbrellas | done |
| **R3b** | pickups, weapon icons, HUD, menus and title | done (PR #34) |
| **R4** | terrain: tarmac, pavements, grass, countryside, port concrete, water | done |
| **R4b** | roofs and streaks on the façades, interior floors, metro concourse and ballast | done |
| **R4c** | tops of interior and metro furniture (shelves, counters, kitchens, tables, pool tables, beds, desks, columns, turnstiles, ticket machines, benches, service rooms) | done |
| **R5** | protagonist and pedestrians entirely from PNGs: two stride poses per sheet, the rest mirrored | done: all eight types and the protagonist (see at the end) |

## How it works

- **`assets/manifest.js`** lists the `{ key, src }` entries. `key` is the *prefix* of the sprite's
  cache key in `sprites.js` (`veh:sedan:` covers every `veh:sedan:<colour>`); the longest prefix wins,
  so a single variant can be overridden on its own.
- **`src/render/assets.js`** loads the manifest during boot, *before* `preloadSprites`: the sprite
  cache fills only once, and an image arriving later wouldn't be used. A file that doesn't arrive logs
  a `console.warn` (not an error: the probe doesn't fail) and leaves the procedural version. 8 s
  timeout on the total.
- **`sprite(key, w, h, draw, box)`** in `sprites.js`: if there's an asset it draws it in the `box`
  rectangle (logical coordinates) instead of calling `draw`. Vehicles pass the body
  `[pad/2, pad*0.8, len, wid]`, so the margin around it stays empty as before.
- **`?procedurale`** in the URL switches off all assets. The tools have the same switch:

```bash
node .claude/tools/sprite.mjs --expr "['sedan','taxi'].map(k=>getVehicleSprite(k,0))" --scale 4 --out /tmp/new.png
node .claude/tools/sprite.mjs --procedurale --expr "['sedan','taxi'].map(k=>getVehicleSprite(k,0))" --scale 4 --out /tmp/old.png
node .claude/tools/probe.mjs --procedurale --seconds 4 --shot /tmp/before.png
```

## From prompt to PNG

1. **Generate a sheet, not one image per subject**: 4-6 subjects in a row on solid white cost the
   same as one and come out in the same style and at the same scale.
2. **Cut it out** with `.claude/tools/asset-cut.py` (Pillow; it's a tool, the page doesn't load it):
   it removes the background by flood-filling from the edge, separates the subjects on the empty
   columns, rotates the nose towards +x, and brings it to the logical size × `--scale` (4 by default).

```bash
python3 .claude/tools/asset-cut.py sheet.jpg --names sedan,taxi,police,scooter \
    --rotate 270 --size 78x32,78x32,82x34,44x17 --fit contain --out assets/veicoli
```

3. **Look at it magnified and on the street**, with and without `--procedurale`, before saying it
   works.

## Style guide

Outcome of the R0 tests (the same prompt on three models, ~16 credits):

| Use | Model | Why | Cost |
| --- | --- | --- | --- |
| top-down sprites (vehicles, street furniture, pickups) | **`flux-3.1-image`** | the only one with a real overhead view and the requested cel shading; Nano Banana 2 drew the cars in profile, Nano Banana Pro went into pixel art | 1 cr |
| panels and portraits | **`gemini-3.1-flash-image`** (Nano Banana 2), chosen by the user: comic with a vignette, light screentone | | 2 cr |

Style tail to keep identical in every sprite prompt:

> Strictly top-down orthographic view, camera directly overhead at 90 degrees, no perspective.
> […subjects…] in a single row, evenly spaced, same scale, on a flat pure white background.
> Comic-book cel-shaded style of a Nintendo DS era crime action game: bold black ink outlines,
> flat saturated colors with two-tone cel shading, crisp white highlights. No ground shadow,
> no text, no background elements.

Lessons learned:

- Flux draws vehicles **with the nose pointing up**: `--rotate 270`.
- Proportions come out stubbier than in the game (sedan ~1.75:1 against 2.44:1): with `--fit
  contain` the car is shorter than its collision box. In R1 it has to be asked for explicitly ("long
  narrow sedan, about 2.4 times longer than wide") or a partial stretch accepted.
- **Generated text is fake**: signs in unreadable pseudo-hangul. In panels you ask for "signs without
  letters" and the code writes the real hangul on top, as it does today.
- `count: 2` on Flux doesn't give two images per item in the call summary, but the job does
  (`results` has two): read them from `picsart_job_status`.

## R1 — vehicles

Six Flux sheets (12 credits with the variants): cars, taxi/van/scooter/tractor, lorry/bus,
squad car/SWAT, helicopter/plane, boats. Prompts in the style tail plus:

- **lime green body** ("all bodies painted in the same solid bright lime green paint") on everything
  with variable colours; squad car, SWAT and patrol boat in their real colours;
- **helicopter without blades and plane without propellers**: `scene.js` draws the rotor and
  propeller on top of the sprite, and they spin;
- proportions asked for in the prompt ("about 2.4 times longer than wide"): Flux takes little notice,
  cars come out ~1.8-2:1.

Cutting out, with the sheets in `--rotate 270 --fit contain --stretch-max 1.2 --paint`: up to 20%
stretching; beyond that, a margin remains in the collision box.

**The tint.** `asset-cut.py --paint` separates the paint (dominant, saturated green) into
`name.paint.png`, a normalized grey with the full tone almost white; in the base the green becomes grey
even where the mask is partial (a green halo on a red car shows more than a grey edge). At runtime
`drawAsset` multiplies the paint by the colour `getVehicleSprite` would have used, and clips it to the
mask: white highlights stay white on every colour. A vehicle without green has empty paint and the
tint does nothing.

**Wrecks.** There's no PNG: `getWreckSprite` reuses the vehicle's, tinted dark grey, veiled in black
and with fixed-size burn marks (in proportion, on the bus they looked like camouflage).

Weight: 2.2 MB for 34 PNGs at scale 4. Frame rate unchanged (52 fps headless with 100 vehicles, the
same with `--procedurale`).

⚠️ `sprite.mjs` on the squad car wreck showed a light grey that isn't there in the game (sampled in a
game: dark). Wrecks are judged in the game, with `probe.mjs`.

## R3 — street furniture

Ten Flux sheets plus two redone (12 credits). These stay procedural: `lamp` and `crane` (`scene.js`
stretches them along the projection, `POLE_PROPS`), `kiosk` and `metro_entrance` (they have
lettering, the code writes the hangul), `goal`, `traffic_light`, and the interior objects.

- **Variants that change shape** (three trees, three bushes, three orchards, two bales): one PNG per
  tint, key `prop:tree:1:`. **Colour-only variants** (stall, umbrella): lime green + `--paint`, and
  `getPropSprite` passes the tint to `sprite()`.
- ⚠️ `--paint` applies to the whole sheet: the planter, on the same sheet as the stall, had its plant
  turned grey. Objects without paint are cut out separately.
- **Shadow**: `shadow: true` in the manifest makes `drawAsset` draw the black silhouette at 30%
  shifted by 2 px, like the one the procedural version drew for itself.
- **"From above" for playground equipment** doesn't come with the standard prompt: swing, slide and
  seesaw come out in profile. What works better is "drone photo angle: camera pointing straight
  down… we only see the tops of objects, like a map" and describing the shape seen from above ("a long
  horizontal bar with two small rectangles"). The 정자 pavilion only came out right that way ("no
  walls, no columns, no front facade visible").

Headless frame rate in Jeju port: 44-52 with the assets, 50-54 with `--procedurale`, very noisy from
one run to the next; the sprites are the same size as before. To be remeasured in a real browser.

## R4 — terrain

Six 1:1 Flux textures (6 credits): tarmac, pavement, grass, earth, concrete, water. **They don't
replace the colours**: `asset-tile.py` turns them into greyscale with a mean of 128, and `ground.js`
blends them in `overlay` (the `detail` function) on top of what was there. Mid grey in overlay changes
nothing, so district palettes, night, rain and road markings stay as before; the texture only adds
material (cracks, joints, tufts, waves). Without a PNG `detail` returns `false` and the procedural
version does it by itself.

- Where: streets and yards (tarmac), block pavements (the code used to draw the joints every 14 px:
  with the texture they're skipped), parks, the airport lawn and the riverside (grass), countryside
  outside the cities (grass at 55%, clipped with `evenodd` outside the city rectangles so no seam is
  left on the tile edge), rural blocks (earth), port (concrete), the Han and the regional sea (water at
  70%, clipped to the wet cells collected in a `Path2D`).
- **Never truly "seamless"**: `asset-tile.py` stitches the edges by overlaying the texture on itself
  shifted by half a side. It works for materials without order (tarmac, grass, earth, water, small
  tiles); **on wide grids it doubles the joints** — the slab concrete was taken from inside a slab
  (`--box`) and the joints stay with the code.
- Tile size: the texture repeats every 256-384 world px; the tarmac cracks at 384 px can be spotted if
  you look for the repetition, not while playing.
- **Calmer tarmac** (the user's request after the first test: too much contrast, the cracks stole the
  scene from the cars): redone with `--contrast 12 --soft 1.5` instead of `--contrast 24`. `--soft`
  squashes the peaks with a `tanh`, so the cracks stay readable but not black. The Flux source is the
  same, no need to regenerate.
- Cost: `renderTile` 2.2 ms per tile with the textures against 3.1 ms without (the striped pavement
  joints cost more than a pattern fill).

## R4b — buildings, interiors, metro

Seven Flux textures (7 credits, the roof redone once), all grey maps as in R4:

| Texture | Where | Notes |
| --- | --- | --- |
| `edifici/tetto` | roofs of all styles except tower, hills, greenhouses and belts | the first test was in perspective; the second overhead but with chalk marks and joints: the inside of a slab was taken (`--box`) |
| `edifici/sporco` | rain streaks on concrete, panels, brick, stone, sheds | glass, greenhouses and containers stay clean |
| `interni/parquet` | wooden venues (gun shop, pawnshop, clothes, restaurants, bars, cafés, flats) | no tile grid on top |
| `interni/moquette` | arcades, offices, karaoke, pool hall | same |
| `interni/terrazzo` | everything else (convenience store, pharmacy, hospital, prison…) and the metro concourse (at 50%) | the 32 px grid stays: they're tiles |
| `interni/ghiaia` | metro track ballast | the background is lightened first: on near-black the overlay has nothing to modulate |

Air conditioners and tanks on the roofs use R3's `prop:ac_unit` and `prop:tank` sprites if the PNGs
are there; otherwise the old rectangles remain.

- **Overlay every frame costs.** Façades and roofs are redrawn every frame (the projection changes
  with the camera), and an `overlay` on every wall of every building took off 5-15 fps in the probe.
  `flatDetail()` in `assets.js` converts the grey map once into a black/white layer with alpha, which
  is laid in `source-over`: the streaks end up in `facadeTexture`'s cache (one per
  style/columns/floors/variant), the roof texture in a pattern. After the conversion the probe
  measures the same fps as the procedural version. The terrain and the interior floors stay in
  `overlay`: the terrain is cached per tile, the floor is a single rectangle per frame.
- **…and not even that.** The user saw the frame rate drop in the metro: the terrazzo and ballast
  `overlay` over the whole station, every frame, cost ~4 ms. Floor, bands and tracks of metro and
  interiors are now drawn **once** into a canvas at double resolution (`baseLayer` / `floorLayer`) and
  copied every frame; only the pulsing arrows and the track light stay dynamic. Measured: 4.0 ms per
  frame in the metro with the assets, the same as the procedural version.
- **The roof texture is anchored to the roof**, not to the world (`translate(ox, oy)`): the roof
  slides with the parallax, and a fixed texture would slip underneath it.
- `detail()` moved from `ground.js` to `assets.js`, because interiors and the metro use it too.

## R4c — furniture

Sixteen Flux images (16 credits), one per piece of furniture plus a sheet of five small objects (till,
plant, chair, stool, TV), all successful on the first try with the usual style tail; the metro pieces
needed R3's "drone photo angle".

- **No box under the PNG.** The first version kept the sides extruded by `drawBox` in the venue's
  colours and laid the PNG on the top shifted by the whole projection. The user rejected it: an image
  that already has its own volume (the back of the sofa, the raised edge of the service room) on top of
  flat-tinted sides looks like a sticker on a parcel, and parallax on the top alone throws off the
  perspective. Now, with the PNG, a piece of furniture is treated like street furniture: no sides,
  `drawTop` (in `assets.js`) lays it at **half** the projection, and the shadow on the ground is its
  silhouette (`shadow: true`) shifted by the sun, drawn in the shadow pass before the volumes. Without
  a PNG the extruded box remains. Key `furni:<type>`.
- **Orientation**: the images have the long side horizontal (turnstiles and ticket machines
  vertical); a piece turned the other way rotates the image by 90°.
- **Long pieces repeated, not stretched** (`shelf`, `rail`, `kitchen`, `counter`, metro benches):
  shelves go from 147 to 203 px, counters from 45 to 173. A stretch is repeated at its own proportion;
  if the piece is shorter than a stretch, its centre is taken. Cut out with `--fit stretch` at the
  source's proportion.
- **Fixed pieces** in `--fit contain --stretch-max 1.25`: where the image doesn't reach, the old top
  colour shows.
- 피시방 screens and TVs keep their pulsing light (`glow` in the `FURNITURE` table), on top of the image
  in `lighter`.
- Still drawn: the rack (`rack`, which is both the gun shop's and the pool hall's cue rack), vending
  machines, kiosk and ticket machine with their lettering (the ticket machine has the PNG but the code
  puts the T-MONEY lettering back), the story rooms (prison, yard, waiting room).
- The metro service rooms (190×122) came later, on request: a technical roof with fans, cable tray and
  hatch (2 credits, two variants). At scale 2, not 4: at scale 4 the PNG weighed 384 KB for a block
  that gains nothing on screen. The two rooms are the same drawing: the one on the right of the
  concourse is mirrored (`flip`).
- ⚠️ First test wrong: the clothes rail had ended up on `rack`, and the pool hall had clothes hanging
  on the wall. `rack` is the weapon rack, the clothes rail is `rail`.

## R4b and R4c prompts

The source images aren't in the repo (they're in the session scratchpad, which disappears, and the
Picsart links are temporary): to redo one, run the prompt again. All on `flux-3.1-image`, 1 credit.

- **Textures** (1:1), then `asset-tile.py`. Pattern: *"Seamless texture, straight top-down view of
  <material>… Uniform even lighting, no shadows, no objects, fills the whole frame, flat material
  texture for a video game."* Materials: *wooden plank floor, long narrow horizontal oak planks with
  staggered joints* (parquet, `--contrast 18`); *polished terrazzo, grey cement base with small
  speckles and chips, no grout lines* (`--box 0.2,0.2,0.55,0.55 --contrast 16 --soft 1.8`); *low-pile
  commercial office carpet* (`--box 0.2,0.2,0.5,0.5 --contrast 16`); *railway track ballast, angular
  crushed grey stones* (`--contrast 30`); *weathered grey concrete wall… long vertical dark rain
  streaks* (sporco, "seen straight on", `--contrast 20 --soft 1.5`).
- **Roof**: "top-down view" gave a tilted perspective. What worked: *"Flat lay texture photo, camera
  pointing exactly straight down with no perspective: a continuous grey rolled bitumen roofing
  membrane…"*, then `--box 0.02,0.25,0.42,0.65` (inside a slab, chalk marks outside) `--size 320
  --contrast 16 --soft 1.5`.
- **Furniture** (16:9): the normal style tail and *"A single <piece> lying horizontally, about N times
  longer than wide, seen only from above: <what's on top>. Centered on a flat pure white background."*
  For the metro pieces (column, turnstile, ticket machine, service room) the opening *"Drone photo
  angle: camera pointing straight down, we only see the top of the object, like a map"*. Small objects
  on a single sheet, "in a single row".

## Status at the end of the session (December 2026)

R0, R1, R3, R4, R4b, R4c done, all in PR #32 (branch `claude/tender-curie-ds0oq8`). Picsart credits
left: **374** (plan top-up on 14/12). Assets: 5.5 MB.

User feedback already incorporated: less contrasty tarmac (`--soft`); metro frame rate (cached
floors); furniture without an extruded box under the PNG.

The graphics rework is complete: R0-R5.

## R5 — pedestrians and protagonist

The user's choice: **no hybrid**. A character is all PNG or all procedural, never a generated torso on
legs drawn by code.

**The cycle.** Eight frames generated one by one don't stay consistent; three generated together do.
Each sheet has the same character in a row: standing, half stride, full stride. `WALK_CYCLE` in
`sprites.js` makes `PED_FRAMES`'s 8 frames out of the first two poses (standing, stride, stride,
stride, and then the same ones mirrored on the walking axis, which swaps the leading foot). The full
stride stays in the prompt because it helps Flux make a clean half stride, but it isn't used: on
screen it was twice the procedural step (the user's feedback). `walkSprite()` draws the frame from the
PNG with the jacket tinted by the paint, like car bodies: one sheet covers all the colours of `coats`
and all the jackets of `HERO_OUTFITS`. PNG missing → `getPedSprite`/`getHeroSprite` go back to the code
drawing, entirely.

**Keys.** `pedframe:<type>:<0|1|2>` for pedestrians (`assets/pedoni/<type><n>.png`),
`pedframe:hero-<pose>:<n>` for the protagonist. The protagonist has one sheet per pose (`walk`, `aim`,
`cuffed`, `pocket`); `pocket` **isn't mirrored**, because the hand in the pocket would switch sides at
every half stride, so the same foot always leads.

**Sizes.** Pedestrian 40×30 logical (it was 34×30: the stride needs room), protagonist 44×34 (it was
40×34). The shoulders stay those of the procedural version, ~20 px for a pedestrian, ~21 for the
protagonist: `asset-cut.py --walk` centres the shoulders in the box with a single scale for the whole
sheet, and `--shoulders N` fixes that scale on the shoulder width, so different sheets of the same
character match.

**A prompt that works** (Flux 3.1, overhead framing):
`Bird's eye view from directly above the head, like a security camera on the ceiling pointing
straight down, 90 degrees, no perspective, nothing seen from the side or from behind. Video
game sprite sheet: the same walking man drawn three times in a single row, evenly spaced,
same scale, all three walking straight toward the top edge of the image, nose pointing up,
perfectly vertical, not rotated.` + the person described as geometry seen from above (a round head in
the middle, shoulders making a wide oval with a *solid bright lime green* jacket, only the shoes
showing above and below) + the three poses + the usual style. Then `asset-cut.py --rotate 270 --walk
--paint`. Without "security camera" and "toward the top edge" Flux draws people seen from behind or
three-quarters, each turned their own way.

**Legs at hip width.** In Flux's sheets the front foot and the back one were on the same line, in the
middle of the body (measured: within 1 px): from above it reads as a single leg passing under the
torso, and mirroring changes nothing. The user's feedback. Each sheet was redrawn by **Nano Banana 3**
(`gemini-nano-banana-3`, `thinkingLevel: high`, 2 credits) with the original as `imageUrls` and the
prompt "Redraw this sprite sheet keeping everything identical… Fix only the legs and shoes so the walk
reads from above: the two legs are side by side at hip width, one under the left half of the body and
one under the right half, never both on the centre line. Pose 2: the left shoe a short step ahead on
the left side, the right shoe a short step behind on the right side…". Afterwards the back foot sits
2-3 px to the side, and mirroring moves it to the other side at every half stride.

**Protagonist.** The first version (Flux + Nano Banana 2) had to be redone: three-quarter framing, a
limping stride, and a thread of light around the silhouette that acted as a halo at night (removed).
Flux refused four sheets out of six (`content_policy_violation`, for no reason). Redone with Nano
Banana 3 giving it a pedestrian sheet (`office`) as a reference "only for the camera, the layout and
the drawing style": it comes out with the same framing and the same scale as the pedestrians, in all
four poses, then went through the same leg fix. From above, the red headband reads as the two tails
knotted at the nape.

**Done:** all eight types of `PED_KINDS` and the protagonist (`walk`, `aim`, `cuffed`, `pocket`). Each
type's marks are in the sheet: briefcase (`office`), backpack (`student`), red cap and shoulder bag
(`tourist`), yellow helmet (`worker`), long coat (`gangster`), blue cap and light braces (`cop`), black
helmet and grey body armour (`swat`). All cut out with `--size 40x30 --shoulders 20`, the protagonist
with `--size 44x34 --shoulders 21` (aim 19.2: there the tallest column takes the outstretched arms).

## R3b — weapons and pickups

One PNG per object (`item:<id>` in the manifest, `assets/oggetti/`), and the same drawing is used
wherever the object appears: pickup on the ground (`getPickupSprite`, with the shadow), weapon bar icon
(`getWeaponIcon`, with a light edge, because weapons are almost black and would disappear on the dark
panel), weapon in flight (`getThrownSprite`) and weapon in hand (`drawHeldWeapon` in `scene.js` via
`getItemSprite`). No more weapon drawn by code on top of a sprite.

**In profile, not from above.** Flux draws weapons from the side even with the overhead prompt, and
that's right: a weapon lying on the ground shows its side, and an icon reads in profile. In hand the
PNG is squashed sideways (`squash` 0.55): from above a rifle is a strip.

**Sizes.** On the ground the proportions are real but the scale isn't (`ITEM_GROUND`: pistol 15 px,
sniper rifle 34): at 9 px a pistol on the tarmac wouldn't be visible. In hand, `HELD_LEN`. When aiming
the weapon starts from the protagonist's fists, in front of the chest (x 10, centred); otherwise it
hangs at the side from the right hand (armed officers, bat, katana).

**Cutting out.** Two sheets, objects in a column: weapons of different lengths overlap both in a row
and in a column, hence `asset-cut.py --blobs` (separate blobs, from top to bottom; `--gap` sets how
close they have to be to merge: 4 for the weapons, 12 for the sheet with the molotov's flame).

**Still procedural**: only the spinning of the minigun barrels in hand (the PNG is still). The fists
icon is `oggetti/fists.png` (Nano Banana 3, a wrapped fist in profile).

## R3b — HUD, menus and title

The user's choices: a HUD inspired by GTA VI's but in the current palette, a drawn logo, the living city
behind the menu.

**A HUD without panels.** Text with a shadow straight on the scene, as in GTA VI: at the top right the
weapon (enlarged icon, big ammo count, name underneath), money in yellow and stars; at the top left time
and weather, below that the mission on a fading background with the yellow stripe; at the bottom left
the minimap with a round portrait and a thin health bar underneath (it pulses red when you're hurt). The
weapon bar only appears for 1.8 s after a switch (`weaponT`): the weapon in use is already at the top
right. On touch the bar stays with the mobile controls.

**Logo.** `ui/logo.png` (key `ui:logo`), Nano Banana 3, cut out by flood-filling the white from the edge
(the black outline closes SEOUL's white letters). The menu draws it instead of the lettering, which
stays as a fallback with `?procedurale`; behind it there's always the city running.

## R2 — panel characters

The user's choices: only the characters (backgrounds, rain, signs and text stay in code and animated),
portraits in the calls too, and the **style of their reference illustration**: Korean noir comic, heavy
ink, hatching in the shadows, light screentone, muted colours. A first clean-comic pilot (outlines and
flat tints, like the pedestrians) was rejected: for the panels they wanted something more adult.

**Prompt.** Two references: their illustration "only for the style", and Jae-min's sheet "for layout,
scale, framing and finish". Without the second, each sheet comes out at a different scale. Dulchae has
Jae-min's sheet as the subject ("the same man, the same clothes") and his right hand in his pocket in
all three poses. Dong-hyeok has the scar on his left cheek, i.e. on the viewer's right: it's the
mirrored photo from the funeral, as in the pixel art (M4's clue is the `flip`). The model put it on the
other side anyway, so the `donghyeok` PNGs are mirrored after cutting out: it must be rechecked on
`m4-7` at every regeneration, the caption says which side it must be on. Jo Ok-bun has her eyes closed
in every figure.

**One sheet per character**, Nano Banana 3 at 2K in 21:9: a row of full figures from the front, the same
scale, feet on the same line — standing with four faces (still, talking, laughing, eyes down), seated,
from behind, plus their own poses (Chun-sik: `lean`, `hug`). The faces are separate full figures, not
pasted heads: a head generated separately never comes back at the same scale.

**Cutting out**: `.claude/tools/cast-cut.py` (background removed from the edge, the large enclosed white
in the lower half of the sheet removed on its own — it's the background between the legs of a stool —,
`--holes` for the cases that slip through, `--head` for the newborn's head, figures split on the empty
columns or on the emptiest column if they touch). Each figure comes out as tall as the standing
character with the feet on the bottom; the heads are squares cut from the four standing figures. A
256-colour palette: a sixth of the weight.

**In game** (`pixelkit.js`): `figure()` and `head()` use `cast:<id>:<pose>` if it exists, all or
nothing per character. A half bust cuts the same *body part* as the pixels (head and chest), not the
same height: in pixels the head is half the figure, in the PNG a fifth (`ART_HEAD`). `portrait()` draws
the round face next to the call boxes (`passengercall.js`, `radiocall.js`) for the cast's names; Kkachi
and the unnamed voices stay faceless.
