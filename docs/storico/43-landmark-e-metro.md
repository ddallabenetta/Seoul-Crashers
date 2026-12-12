# Layered landmarks and metro entrances

> §5.54 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.23](12-geografie-dedicate-e-metro-fisica.md) and [§5.24](13-strade-metro-confini.md) (the
> physical metro and solid entrances), [§5.25](14-mappa-unica-corea.md) (the stops in the single map).

### 5.54 — Recognisable monuments, metro entrances on the pavement

The user: “the landmarks are very rough” (N Seoul Tower was a grey box with a disc, 경복궁 a stone slab 26
high) and “some metro entrances are placed fairly randomly and the sprite looks strange”. First stage: Seoul's
six landmarks and the entrances in every city. Busan and Jeju later, with the same system.

**Landmarks** (`render/landmarks.js`)

- A building with a `model` (set in `seoul_expansion.js`, without consuming `rng`) doesn't go through
  `drawBuilding` but through `drawLandmark`: the model is a list of **volumes** — prisms, cylinders, tapered
  frustums with a plan at the bottom and at the top — each with its own heights `z0`/`z1`, projected with
  the same linear parallax as the buildings (`PROJ`). The collision stays the building's rectangle.
- An entry in the model is a volume or a **stack** (an array, from the bottom): entries are drawn from the
  farthest from the camera to the nearest, a stack in order. Faces are culled by the winding of the
  projected quadrilateral (plans clockwise on screen), and shaded with light from the north-west.
- **Ground elevation** is added to every height above zero, as for buildings (`projHeight`): the foot of a
  volume starting at 0 goes down to the ground. That's why the royal palace has a **plinth** (`base: true`,
  0→0.5) which on a slope becomes a retaining wall and on the flat disappears, and the tower stands on a
  green frustum that acts as the top of Namsan. The courtyard is the plinth's roof, not the ground:
  otherwise on the slope it was a pit.
- Face decorations (`glass`, `columns` with 단청, `arches`, `panels`, `lattice`, animated `screen`…) and
  roof decorations (`hanok` uses `drawHanokRoof`, moved here from `scene.js`; `gravel`, `water`, `vault`,
  `glassroof`, `ddp`, `plaza` with the padlocks, a flashing `beacon`). At night `lit` faces light up their
  bands in `lighter`; the tower has a coloured veil on its shaft that changes hue.
- **Shadow**: the union of the volumes' shadows, all in the same path (`landmarkShadow`), cached like the
  others.
- Inside a monument's footprint the park trees are removed (`expandSeoul`): drawn afterwards, they ended up
  on top of the pavilions.
- The six models: `nseoultower`, `lotteworldtower`, `gyeongbokgung` (walls, 광화문, 근정전 on two terraces,
  corridors, 경회루 on the pond), `ddp`, `coex` (the atrium vault, a corner LED screen), `cityhall` (the wave
  of glass behind the 1926 city hall).

**Metro entrances** (`world/regions.js`, `render/sprites.js`, `world/metrolines.js`)

- The radial fallback gave arbitrary angles: 5 entrances out of 30 were askew in the middle of a park,
  sometimes hundreds of metres away. Now `entranceSpot` only tries spots **on the pavement, with the long
  side parallel to the kerb**: the corners of the stop's junction, then in 40 px steps along the same two
  roads, nearest first; then the same list allowing at most two arbitrary volumes to be removed (within
  200 px); the last radial fallback stays axis-aligned.
- A narrower footprint, 74×36 (it was 86×58): it fits on more pavements. In the sprite's frame the road is
  at the bottom and the mouth of the stairs on the left; `rot` brings the road underneath, `flip` mirrors so
  the mouth faces the junction. Before, the two axes had opposite senses, and that's half of the “placed at
  random”.
- New sprite: a stairwell with steps that darken as they go down, a granite wall on the three closed sides,
  a glass canopy with ribs and a band in the line's colour. The **post** with the line's dot (`metro_sign`)
  is drawn separately, **always upright**, at the corner of the mouth facing the road.
- `metroLine(region, line)` gives the colour and code of the stop's first line: the real colours of Seoul
  and Busan; Jeju, which has no metro, has the green 버스 sign.
- Whoever leaves the metro appears **in front of the mouth of the stairs** if there's room (`mouth`),
  otherwise where `freeArrival` put them.

Check: day and night screenshots of the six landmarks and of eight entrances; the mission scenes and the
region and traffic censuses (see the PR).
