# Act III to the tower: M11, R4, M12 and calls 19-24

> §5.56 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.46](35-sedie-arancioni.md) (G1b: Chun-sik, the orange chairs, the Dulchae count) and
> [§5.43](32-atto-iii-m9-m10.md) (G1: M9, M10, the passenger, the fog). The script is
> [`docs/storia/05-atto-3.md`](../storia/05-atto-3.md); the calls are in
> [`docs/storia/07-radio-kkachi.md`](../storia/07-radio-kkachi.md).

### 5.56 — Stage G2

Four design choices were agreed with the user before writing: **the crossing is panels plus a time jump**
(no sailing), **appraised districts are grey hatching on the map**, **the tower's upper floors work like
M6's**, **the final choice waits for stage H**. One PR for the whole stage.

- **The ferry** (`story/traghetto.js`). `attraversa(game, to, hours, toast)` is `travelTo` with the car: it
  leaves any interior, keeps the player's vehicle, `clearWorld`s, puts the car back at the landing
  (`sbarco`: the end of the approach node's first edge, one lane to the side), moves camera and grids,
  prewarms traffic and pedestrians, clears stars, advances the clock by `ORE_DI_MARE` (3 h 10) and fades
  from black. Both directions use it.
- **M11 “The 04:10 ferry”** (`story/m11.js`). The address, the 부산항 terminal at the wheel (`F`, reach 300;
  early arrivals wait until 04:10 with `waitUntil`), four opening panels, then Jeju. On the island:
  `nessunaStella` keeps stars at zero, no enemies. The care home is the `clinic` shop nearest 서귀포
  (`findShop` with `area: 'jeju'`); Dong-hyeok and the nurse are actors on the ward. Points inside the
  building are re-placed on every `floorShown` (`puntoInCasa`, the same pattern as `tillPoint`). The
  clipboard ends in twenty seconds of silence (`SILENZIO`), the bedside table plays the tape, four closing
  panels. `finish` sets `cassetta` and `firme`. Boarding sets `imbarco`, which `story/terminale.js` reads:
  **whoever has boarded no longer finds the orange chairs**.
- **R4 “The fourth save”** (`story/r4.js`). The ferry back at 15:10, two panels (the 91.45 coming back, the
  dial), then `attraversa` to Busan. `finish` sets `quarto`.
- **The 91.45 is static only on Jeju**: `KkachiSystem.quiet` is a predicate the story sets
  (`attachKkachi`: `imbarco` and not R4), and `canSpeak` returns false while it holds. It's a stretch of
  story, not a place: Jeju before M11 and after R4 has its radio back.
- **The fourth save** (`ui/saveslots.js`). From `quarto` on, in the **pause menu only**, the autosave history
  has one more step after the real generations (`GHOST`). Its card says `서재민` and a date twelve years ago
  (the only card that prints the year); `Load` answers “This game is still in progress.” and loads nothing;
  `Delete` is greyed out. It isn't in the browser's storage: `sync(game)` reads the flag every frame the
  panel lives. Drawing the card marks `quarto` for Kkachi.
- **M12 “Hanseong”** (`story/m12.js`). Back to Hongdae; if it's day, wait for the night (`F`). Four opening
  panels, a storm for half an hour, the flag `diciotto`. **The siege** is three points along the pawnshop's
  pavement (`PASSO` 260), each held for `TENUTA` 45 s on foot within `RAGGIO` 240, at five stars
  (`cinqueStelle`). Up to ten allies stand at the barricade: `gangster` peds with `p.ally` set, which
  `entities/pedestrians.js` now excludes from `alarm` and from the hostility branch of `hurt` — friendly
  fire doesn't turn them. `combatti` makes them `life.engage` the nearest 한성개발 man (armed `worker`s
  sent from 520 px east every 6 s, four at a time) or, with stars, the nearest cop. **Each death or arrest
  costs two allies** (`ripresa`, from `stats.deaths + stats.busted`, kept in the notebook) and puts you back
  at the point; an ally killed costs one. Between the points: **Ha-eun** hands over the file (`fascicolo`),
  and **the second jacket** if Dulchae is alive — his actor is `dulchae-assedio`, so the §5.46 count sees a
  kill here; a minute near the second point, two panels, `giaccaPiegata`. **The truce** clears the street,
  resets wanted and writes `vivi-N`. Then the tower (the same `findTower` as M6): `shops.hold`, the music
  silenced through `missions.hush` (`core/music.js` reads it), Ryu at the top floor with 9999 hp, the
  invoices (`stats.deaths` in words; the zero-deaths variant from `09-ospedale.md`), and the desk with
  the three things. `finish` sets `m12`, which already starts the 병원 scene after it.
- **Appraised districts** (`story/perizia.js`). `game.appraised` = `{count, blocks, at(x, y)}`, rebuilt only
  when the count changes. The count follows the script, not a timer: two at the start of the act (R3 done),
  then one more for each of M9, M10, M11, R4, and all seven once M12 begins. Order: Hongdae, docks,
  Itaewon, Myeongdong, Gyeonggi, Gimpo, Gangnam. Drawn by `drawAppraised` in `ui/mapview.js` (a grey veil
  plus diagonal hatching at a fixed screen step) on the full map and on the minimap, under the gang
  turfs. Nobody names it.
- **Calls 19-24** (`story/kkachi.js`), at the very top of the table, because 24 lives only during M12's
  `torre-viaggio` and 22 only for a quarter of an hour after seeing the fourth save: 24 `a3-torre`, 22
  `a3-quarto`, 19 `a3-mare` (on a boat at speed with water 700 px in every direction), 20 `a3-cucina` (after
  R4 in Seoul; the four seconds are a line with `hold` and no text), 21 `a3-pcbang` (after R3, at night, a
  Seoul 피시방 within 260 px), 23 `a3-perizia` (`game.appraised.at`). Each with its `// source:`.

**Simplifications, on purpose**: no Jeju fishing station on the dial; cranes and bulldozers only in the
panels; the jacket isn't left as a prop in the street; allies hold their position instead of moving; the
police don't single out the allies.

**Verified** with `atto-3.scene` (46 new entries, all `true`: M11 to the bedside table, R4 with the fourth save
reachable, not deletable, not loadable and absent from the start menu, M12 through the three points, the
death that costs two, the truce, call 24 on the way to the tower and the end at the desk; the appraised
count going from four to seven), plus `kkachi`, `missioni-run`, `atto-1`, `atto-2`, `cutscene-run --menu`.
The scene keeps the player's health topped up during the siege: standing still at five stars a statue
dies, and the checks are about the mission, not about how long it lasts. **The siege's difficulty hasn't
been tuned by hand yet**, and the trip to Jeju still wants one drive with real hands.
