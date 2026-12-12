# Relief you can feel

> §5.48 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.2](01-urbanistica-e-rilievo.md) (the elevation field) and [§5.47](36-isolati-vari.md).

### 5.48 — Stage 2 of the more varied map

The elevation field already existed (§5.2), but it couldn't be read on screen. Four changes:

- **Bridges over the Han with a real deck** (`citygen.raiseBridges`, `BRIDGE_DECK` 30, `BRIDGE_RAMP` 300,
  `BRIDGE_SIDE` 60). At the end of `generateCity`, `city.elevationAt` is wrapped: along the bridges'
  verticals the elevation rises from the bank to the deck on a ramp, and drops at the sides like the slope
  of an embankment. The slope physics feels it on its own (you slow down climbing and pick up speed going
  down), and the shading draws it. Over the water `ground.js` adds the deck's shadow and the concrete pier
  heads every 120 px. `korea.elevationAt` calls the region's function for every sample, so the wrapping
  also holds in the single world.
- **Stronger shading** (`RELIEF_SLOPE` 0.062 → 0.042, `RELIEF_GAIN` 58) and an **elevation band**
  (`RELIEF_HEIGHT` 18): high ground gets lighter and valley floors darker even where the slope is gentle.
- **Retaining walls** (`ground.drawTerraces`, `TERRACE_MIN` 9): a block is a terrace at the elevation of
  its centre; where the road beyond one side drops away from it by more than 9, a stone wall runs along the
  pavement with its shadow on the low side. Paint only: it stops nobody.
- **Two new hills** in `districts.HILLS`: 인왕산 north-west of the centre and 대모산 south of Gangnam.
  They become parks like the others (`onHill`) and the roads that cross them really climb.

Left out: **jumping over bumps**. The elevation field is soft (median slope 4%, p99 22%) and has no crests
sharp enough to lift a car off the ground; it would need purpose-built ramps, and that's a gameplay choice
to make with the user.
