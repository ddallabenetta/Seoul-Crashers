# Street encounters

> §5.51 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.50](39-temperamenti-e-bande.md). The `life.js` events (robberies, gang wars, small crowds)
> belong to §5.29–§5.36.

### 5.51 — Being able to do something with people

Daniel: “there are no interactions with NPCs: random events, being able to interact with them”. The
`life.js` events already existed, but the player could only watch them or shoot into them.
`entities/encounters.js` (`EncounterSystem`, `game.encounters`) adds what you do **in person**, with no
new entities: the passer-by is a pedestrian from `game.peds`, the line is the speech bubble that
`scene.drawBubble` already drew (`talkT`) plus a line in the HUD, and the broken-down car is a parked car.

**On foot, next to a passer-by** (46 px):
- **F — talk.** They stop, turn round, speech bubble, a line for their type (office worker, student,
  labourer, tourist, thug), plus the night and rain ones. If there's a `life` event within 1,400 px they
  talk about it and say which way it is (`compass`). The fourth time, they're busy. One thug in three takes
  it badly and turns hostile. The tourist asks for a photo and leaves ₩3,000. With stars on you, people
  run away.
- **G — mug**, only with a firearm in hand (`KeyG` added to `GAME_KEYS`; it doesn't exist on touch).
  ₩2,000–60,000 depending on the type, the victim runs off, **one star** (`robHeat` 12). A thug, and one
  labourer in three, fight back instead of paying. The same passer-by can only be mugged once.

**Two events** (one at a time, every 40–80 s, never with stars or during a tail):
- **Bag snatching** (소매치기): next to a passer-by **in view** a snatcher spawns and runs off; a red
  triangle over his head (`p.encounter === 'thief'`). Caught or hit, he drops the bag; **F** next to the
  victim gives it back: ₩20,000. If he gets more than 1,500 px away he gets away with it.
- **Broken-down car** (고장): a smoking bonnet and the driver beside it, in a free bay, in the yard of a
  car-park block (§5.47) or, if there are none, in the outer lane of an arterial road with its **hazard
  lights** on (`v.hazard`, drawn in `scene.drawVehicle`). Whoever comes up behind swerves round it even if
  they need to turn (`ai.leadBroken` in `laneLogic`). **F** and 2.4 s staying close: ₩12,000, the driver
  gets in and the car rejoins the traffic (`traffic.adopt`).

Key priority: mission points and yards win (`game.encounters.update` runs after `turfs` and offers nothing
if they have an action), and `enterCooldown` prevents double use.

Check: `.claude/tools/scenes/incontri.scene` (20 entries, all true).

**Touch-ups found in the final round of scenes** (after the map redesigns):
- M8: since §5.47 a large block can have the 분식's door on an inner yard, or a metro exit planted in front
  of it; Dulchae ran into it and got stuck. `findShop` accepts an `accept` requirement, and M8 asks for
  `places.portaSulBordo` (door on the edge of the block, clear pavement in front).
- Pedestrians following a row of points (`goto`, M8) step aside when stuck, like `errand`, and pick the
  free side: a wall is worse than the carriageway, the carriageway worse than the pavement.
- `atto-2.scene` climbs up to the tower floor (`torre.level`), which after the redesign is the second.
