# Act III, part one: M9 and M10

> §5.43 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The script: [`docs/storia/05-atto-3.md`](../storia/05-atto-3.md). The previous act: [§5.42](31-atto-ii-m7-m8-r3.md).

### 5.43 — Stage G1 of the rework: the Gyeongbu at dawn, and Suyeong Bay

Act III begins. This stage brings **M9 “Gyeongbu”** (Chun-sik in the passenger seat for four hundred
kilometres, and the confession) and **M10 “자갈치”** (Nam Ji-uk, Ko Eun-bi at four, the crate of nine
objects and the boat chase under 광안대교). R3 leads to M9 by itself, and M9 to M10. As for Act II, **no new
state in the save**: what the two missions remember is in the notebook (`missions.state`) and in the facts
(`flags`: `confessione`, `gyeongbu`, `hanseongSa`, `nove`).

Left out, by a choice made with the user at the start of the session: the **optional Busan encounter**
(“The orange chairs”: the waiting room and its furniture already exist, `story/terminale.js` is missing),
**Chun-sik's visit after M9**, the **count of the chances at Dulchae** and **까치's calls 17 and 18**.
They're the first block of the next stage (G1b, §6.0).

---

## 1. Three new things in the engine

- **The passenger who talks while you drive** (`core/passenger.js`). It's the third way the game makes
  someone talk, after dialogue (which stops the world) and 까치 (which has its own dial). It's a queue of
  lines that scrolls by itself at reading speed, **only while the driver is in a land vehicle**: once out of
  the car the queue stops, and back in it resumes. `phone: true` removes the door constraint (M10's laugh
  arrives on a boat). `hush` silences the chase music and the real radio, and it's the silence the script
  asks for during the confession. **Kkachi stays quiet with someone on board**: it isn't a new rule for the
  character, it's the first one. The state doesn't go into the save, because resuming means starting the
  stretch again.
- **Low fog** (`dayCycle.fog`, `fogTarget`). It isn't weather: it doesn't touch light, traffic or tarmac,
  and isn't in the save. A mission writes it every frame and it falls back to zero by itself when nobody
  asks for it, so loading halfway through the journey doesn't leave you in the fog.
- **Patrol boats that steer round the coast** (`entities/boatnav.js`). They chased in a straight line, and
  on the Busan coast the straight line crosses peninsulas and piers: a test with the real police measured
  them at 1,300 px away after ten seconds. Now a 96 px water grid and a breadth-first search say **which way
  to turn** when the straight line is wet halfway; the bridge piers close it off. Added: a **rubber band**
  (`v.pace`, up to +30% beyond 520 px) and wider spawn rings around the pier.

And a touch-up that holds for every mission: **cargo lost in the water falls on the shore**
(`carry.landNear`). Before, it stayed where the player was, i.e. in the middle of the bay.

## 2. M9 “Gyeongbu”

Phases: `viaggio` (the blip at the first service area), `alba` (wait for 05:10 with `F`), the three opening
panels, then three stretches — **fog** (Chun-sik talks about the neighbourhood of thirty years ago),
**convoy** (three vans and an escort SUV that shoot and ram), **confession** (six lines, `hush`, no panel) —
and the four-star **roadblock** at the entrance to Busan, up to the 서면 forecourt. Chun-sik talks about
Dong-hyeok **in the present tense** (“your father says”) until the confession.

Choices the script doesn't state, declared at the top of `story/m9.js`:
- you start at the first service area on the Gyeongbu, the only “place at the exit from Seoul” the road
  has;
- **dying takes you back to the last service area passed**, with a new car and Chun-sik already on board,
  and the conversation starts again from the stretch. The same if the car blows up;
- on the Gyeongbu **there are no stars** until you reach the roadblock: nobody calls 112 about a private
  convoy;
- the radio doesn't change station with the kilometres, because the stations are real streams (§5.14).
  Chun-sik comments on whichever one he finds on, once.

## 3. M10 “자갈치”

Phases: a message from Nam, the market, three panels, **the price** (tonight's cargo, not money), **Ko's
workshop** (she sees people between 15:30 and 17:00, you wait with `F`; at six she'll tell 한성개발 that
you're in Busan: flag `hanseongSa`), **the cargo** at the 남포동 pier, **the boat** and **the chase**: two
patrol boats, the helicopter at three stars, the laugh on the phone under the deck, then **a shot hits the
engine** (hull at 25%, which doesn't drop below the threshold until you arrive). It closes in the boat basin,
with the nine objects lined up on the concrete and the first time 까치 corrects itself.

Choices declared at the top of `story/m10.js`: the order of the phases (Ko before the cargo, because the
cargo *is* the chase); the crate of nine objects travels with the rest of the cargo; the basin is the far end
of Suyeong Bay, north of the bridge, so you can only get there by passing under it; **dying in the water
resets the phase to the cargo**, with the crate on the shore.

## 4. How to check it

- `atto-3.scene` **asserts** (45 entries): R3 starting M9, dawn with the key, thick fog with Chun-sik
  talking, silence on foot, death taking you back to the service area, the convoy's four vehicles without
  stars, the confession in silence, the four-star roadblock, M10 starting by itself after M9, Ko not seeing
  anyone at noon, the crate falling on the shore at sea, the shot to the engine, the empty-handed close. `[]`
  means all is well; with `--shot-dir` it takes five screenshots.
- `cutscene-sheet.scene` and `cutscene-panel.scene` accept `m9` and `m10`. Looking at them turned up a single
  defect, the circles of the nine objects bigger than the objects themselves (panels m10-4 and m10-6), fixed.

## 5. Things to know

- **The scene doesn't test the real journey** from Seoul to Busan: it teleports along the Gyeongbu. A whole
  drive is worth doing by hand once, before closing the act.
- **The patrol boats are only tested in M10's chase.** Outside Busan the same rules hold, but no scene chases
  them on the Han.
