# Act II, first half: M5, M6, R2 and the visits that change

> §5.40 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The script: [`docs/storia/04-atto-2.md`](../storia/04-atto-2.md).

### 5.40 — Stage T7 of the rework (first half of F): the name, the files and the kitchen

Stage F is Act II, and it's the act that asks the engine for the most new things. This is the **first half**:
**M5** ('The Yellow Ox's Yard': three yards to take back for Pyo Man-deok), **M6** ('Who Signed for You': the
한성개발 tower at 14:00, seven files and a line from 1992), the link **R2** ('The Kitchen'), three of the act's eight
까치 calls and the first of the “visits that change” (Jo after M6). M7, M8, R3 and the other five calls remain: they're
the second half (T8), at the bottom.

The criterion is the usual one: whatever applies to more than one mission lives in the engine (and here that's little:
two lines of `missions.js`, one event, one argument to `claim`), whatever knows the plot lives under `src/story/`.
**No new state in the save**: the format stays `v6` and no migration step is needed. Everything M5 and M6 remember is in
the **mission notebook** (`missions.state`) and in the story facts (`flags`), which the save has carried since §5.29.

---

## 1. M5: counting to three without writing a `claim`

M5 **writes nothing of what a `claim` does** (§5.31): the tag on the ground, the stall that changes trade, the envelope
and the save belong to `turfs.claim`. What it does is **listen for `turfClaimed`** and count: the yards that are yours
(`t.held`) and that were in its choice of three. Of the script's three routes, two were already city mechanics —
clearing the yard and holding it for six seconds (`force`), buying off the yard boss (`deal`) — and the third is a
phase that **ends with a `claim`**:

- **three stationary cars** appear in the yard, the kind the 철마파 was stripping (`createVehicle`, handbrake,
  `protect`, marked `_chop` with the yard's key);
- whoever takes them away and **sells** them gets them counted: `sellVehicle` now sends `vehicleSold(v, place, price)`
  on the bus (one line in `shops.js`) and the mission reads `v._chop`. Whether you sell to a 전당포 or to a 철마파
  stall, it's the same `sellVehicle`;
- the count is **of sales, not of cars**: a wrecked or abandoned one is replaced (`curaAuto`) until three have been
  sold. At the third, the mission calls `game.turfs.claim(t, PLAYER_GANG, game, 'work')`.

`claim` has gained **a single token**: `how === 'work'` counts as `held` just like `force` and `deal` (a line in
`turfs.js`). Nobody shot and nobody paid, but the yard belongs to whoever emptied it. The three routes end in the same
event — that's what `treStradeStessaClaim` checks.

The yards phase is a single one with three boxes (§5.29): the blip follows the nearest remaining yard, and the HUD line
gives the count (`n/3`). **A yard that was already yours before you started counts.**

### Things the script doesn't say and M5 had to decide

- **Seoul has only one 철마파 yard.** The seed is what it is, the street grid isn't to be touched and the main rng
  doesn't consume one extra number. Pyo's three are therefore that yard and **the two 흑사파 ones**, which at the start
  of the mission pass to the 철마파 with a `claim` of type `war` (the same as a gang war): it's exactly what Pyo says,
  “I let them take them while I was looking the other way”. The choice is remembered in the notebook (`state.targets`,
  the yards' keys) and `prepare` is **idempotent**: restoring runs it again and nothing changes. **Cost:** whoever
  finishes M5 has three yards of their own and no 흑사파 stall left in Seoul (§5.31: the trade is lost along with the
  owner).
- **Pyo's yard is where the seed puts it**: Myeongdong, not Gangnam as the script says. The story searches, it doesn't
  place (§5.29).
- **Pyo doesn't pay in cash.** The script says “I won't give you money” and then “the return to Pyo, who pays”: what he
  pays is **the extension**, a receipt (`flag proroga`). No mission reads it yet. If you died three times in the
  phase, Pyo has one more line (“I had to count the days twice”): it's the script's “losing all three in a row raises
  the price”, reduced to text because there's no price to raise.
- **Absolute dates and numbers**, from `10-continuita.md`: Chun-sik doesn't say “in six days” (the calendar can't
  carry it) but “Tuesday”, and Pyo says “until 2025” and not “until last year”.
- **The trigger** is Chun-sik inside the 당구장, which is where R1 ends: the scene starts **immediately** if the player
  is already inside (that's how it is when R1 closes), otherwise on entering. R1 → M5 lives in `campaign.js`.

Five panels (`m5-1…m5-5`): the yard with six men and the empty chair, Pyo and the fan, the little table with the
bottle that fills only one glass, the yard in the evening, the photo inside the fan. Three new pixel characters in
`pixelkit.CAST`: **Pyo** (bald head and white goatee), **Ku Man-gi at thirty** (the photo: the same jaw as Jae-min but
with sideburns and a moustache, and no scars) and **the child** (round head, a tuft only on top, pink cheeks).

## 2. M6: an hour, a tail, a line

M6 **has an hour and a tail and writes neither**: the hour is `ctx.waitUntil(14)` like M3 (whoever arrives at nine in
the evening spends the night and comes back the next day), the tail is `game.tail.begin` with `tailLost` /
`tailSpotted` listened to by the phase.

**The three ways in are two.** The script gives three (“the choice matters because it changes who sees you”: the door
in a suit, M3's underground car park, the roof) and Seoul has no roof to get in from. What's left:

- **the door, with the suit** bought at the 옷가게 (`HERO_OUTFITS.suit`): whoever arrives in the bomber jacket goes up,
  sees the floor and **finds themselves on the street the next frame** with the doorman's three lines. The bounce isn't
  inside `floorShown`: taking the player out from inside the event that put them in would leave `shops.enter` half
  done;
- **the ramp, behind a saloon**: that's the tail. The black saloon comes out of the ramp, drives to the Itaewon
  편의점, **stops for three seconds** and goes back — the same Tuesday and Friday round as M3, done from the side of
  whoever is behind. When it goes back in, the barrier rises for it and for whoever is following. Losing it or being
  seen **isn't a game over**: the phase starts again (the same rule as M3).

**There's only one tower, and it doesn't go up.** Seoul's floor plans have at most four floors; the script flags this
under “Would need”. So **the eighth and the twentieth are the same floor** — the office one — and Ryu's room is at the
end of the corridor. The note, the box and the lines say “8층” as the script does; there's no floor 20. The tower is
the same as M3's (`places.findTower`, made for exactly this: with two searches it would be two buildings).

**Seven files, three of them useless.** The first three are the script's (the survey with 서재민's countersignature,
the deed of transfer from nine years ago, the page from 1992); the fourth is **a contract signed in pen** that the
script asks for in `00-soggetto.md` for M11 (“every Hanseong contract in Act II is signed by hand and recently
dated”): it's optional, like the three useless ones. **The survey and the page are enough** to move on, and **the page
only comes out after the deed of transfer**, because it's “attached as evidence” to it. Each file is an interactive
point (`E`) on the floor, placed in a free spot that **isn't** on the stairs (`E` there already means “go down”). The
date of the countersignature is **14 September 2025** and not “eleven months ago”: a relative date that would be false
seven missions later.

**The twist is silent.** Once the 1992 line is read there's no panel and no line: three seconds of nothing
(`SILENZIO`) and then the alarm. The three numbers are all on stage — the engraved name (M2), the year of the book,
Jae-min's thirty-four years — and lining them up would be doing it in the player's place. 까치 remembers it
(`kkachi.mark('riga1992')`) and call 14 waits for the player to get into a car.

**Failure.** **Shooting inside the tower** (three stars while inside) closes the archive until **14:00 the next day**:
you go back to the appointment phase with the day marked in the notebook, and waiting for the afternoon of the same day
isn't enough. A death or an arrest resume the **same** phase with the files already read. Being thrown out by
security, i.e. “getting caught”, **doesn't exist**: there's no security to catch you.

**The alarm isn't a police alarm.** The script asks for it as a scripted alarm distinct from the shops' one: here it's
a narrator line with an interface sound, and **no squad car waits outside**. Ryu calls nobody — that's the whole scene,
and his line stays as it is, with the *(note)* about the glasses. It's a choice that can be changed with an hour's
work, and it should be decided once we know what M7 does with the police.

**Seven panels, and four to open.** The script gives three; **the second half of Ha-eun's line has a panel of its
own** (the phone with the ceiling in it) because in a single one the text was bigger than the face (the same rule as
§5.33: either cut the line or split the panel). The 1992 line is a full-screen panel that closes by itself after 3.2 s
(`hold`): it's the only one where the translation is missing on purpose, because the narrator has already given it in
the file.

## 3. R2, the kitchen

One phase and two panels, like R1. **The same drawing twice** — a single function (`cucina`) from which the child, the
man and the radio's light are removed — because it isn't another room: it's the same one, today. The **scar** is on his
right cheek, and he has his back to us: on the panel it appears as a strip of cheek on the **viewer's right**, showing
past the back of the head, and it's the only thing in the drawing that says who he is. The radio is in the second panel
too, switched off: it's the line 까치 will repeat word for word in Act III (call 20).

**Sound direction** (§5.37): the first panel has the hiss under the voice (`bed.kkachi` 0.03: the radio on the fridge
is on), the second **nothing** — it's the silence that changes. M6's dial also has its hiss (0.03). Measured with
`cutscene-audio.scene` on the master: R2-1 rms 0.0048 against 0.0030 for R2-2, M6-7 0.0049; peaks well below a
pistol.

## 4. 까치: three calls, all with their origin

Of Act II's eight, **three** are here because the script ties them to M5 and M6 (the other five go with the second
half). Each one has its `// origine:` in `story/kkachi.js`, and that's the proof:

| Call | Triggers | Origin |
| --- | --- | --- |
| `a2-pyo` (11) | M5 finished, less than 520 px from the 황소파 yard | Kkachi in M6 (panel 8) — **said earlier** |
| `a2-completo` (12) | wearing the suit, **M3 finished** | Ha-eun in M3 (“It's too big for you”) |
| `a2-riga` (14) | a quarter of an hour of play after reading the 1992 line | none, as per the script |

`a2-completo` waits for M3 for the same reason as `a1-itaewon`: the copy doesn't exist before the original. Like all of
them, they come out **only with the radio on**, and an interrupted call is lost for good: the scene checks this with
the same call both ways.

## 5. Jo answers differently

This had been left behind since stage B. **It isn't a mission**: it's an interactive point that's always there
(`MissionSystem.standing`), with `when` saying when it applies. Before M6 Jo repeats “Come back when you know the right
question”; afterwards, he puts the engraved lighter on the counter (`flag accendino`, one of the three conditions for
ending C and the object that burns the ledger in ending A) and hands it over **only once**. **The player doesn't
compose the right question**: `ui/dialogue.js` has no choices, and that was a deliberate decision; whoever talks to Jo
after M6 asks the question Jae-min has in his head (“구만기. It's engraved on the back of my watch.”). The hint stays
“talk to Jo” before and after. **Our choice.**

To be there after a load too, Jo **redefines himself** (`missions.afterRestore`): `prepare` only runs for the mission
in progress, and a definition born in M2 didn't survive a save — the counter went back to being an ordinary clerk.
`defineJo` has moved out of `M2.prepare`.

## 6. The engine: four lines and an event

- `MissionSystem.standing(p)` — **fixed points**, not phase points: they aren't torn down on a phase change and they
  apply even with no mission in progress. `update` no longer returns early when no mission is active;
- `MissionSystem.afterRestore(fn)` — for whatever has to be redone after every load;
- `vehicleSold(v, place, price)` on the bus, from `sellVehicle`;
- `turfs.claim(..., 'work')` counts as yours;
- `places.findTower` · `places.mandaA` · `places.arrivata`: the tower and “a car that arrives”, used by M3 **and** by
  M6 (they were private in `m3.js`);
- `pixelkit.figure(..., { accent })`: repaints the tie and the band on the back. For Dong-hyeok the accent is the scar's
  colour, and on a bomber jacket it became a light stripe across half the panel.

## 7. What this stage found on screen, and not in the source

- **The child was a floating head.** `figure(..., 'seat', { crop: 26 })` is the head and two rows of body: a seated
  child needs `crop: 46`, or neither the torso nor the legs show. And it sat behind the dialogue box, like everything
  below 60% (§5.33).
- **Pyo ended up under the narrator.** The narrator box takes the top-left band up to 62% of the width: a head at 0.64
  goes behind it. Right of 70% it's in the clear.
- **The diners in the yard in the evening were dark smudges on a dark background.** A figure that has to *eat* needs a
  tint lighter than the background and its head above the table top.
- **A tree in the lobby under the lettering is a tree that erases the lettering.** The subject of M6's panel 1 is the
  tree: the lettering goes to the side, and the crowd to the two edges.
- **A phone next to the face is a phone call.** For “photograph the ceiling” the arm goes up **beside the head** and
  the phone sits above it, tilted (Ha-eun's bun sticks out on the right: the arm passes outside it).
- **The file on the stairs can't be read.** The point fell where `E` already means “go down to the ground floor”. Ryu
  stood on the landing, and on screen he looked like another figure on the stairs.

## How to test it

```bash
node .claude/tools/probe.mjs --seconds 1 --quiet \
  --script .claude/tools/scenes/atto-2.scene \
  --eval "Object.entries(window.__OUT).filter(([k,v]) => v===false).map(([k])=>k)"
```

`[]` means everything is fine. **137 entries**: R1 moving on to M5, the three yards taken in the three ways (with a
save and a death in between), the three cars sold and the wrecked one replaced, M6 from the car to 14:00 the next day,
the door bouncing you without a suit, the tail lost, spotted and successful, the files not coming back after the save,
the archive closed by the shot and reopened the next day, resuming after a death **and after an arrest** (`busted`),
Ryu, R2, Jo and the three calls with the radio on and off. Six entries are invariants (at the top of the scene).
`window.__LOG` is the sequence of phases; with `--shot-dir` it photographs seven played moments (`m5-1-pyo-prezzo`,
`m5-2-cortile-auto`, `m6-1-pedinamento`, `m6-2-archivio-faldone`, `m6-3-pagina-1992`, `m6-4-ryu`, `jo-1-accendino`).
The panels are viewed with `cutscene-sheet.scene` and `cutscene-panel.scene` (`window.__SCENA = 'm5' | 'm6' | 'r2'`)
and the three new characters with `cast-sheet.scene` (`window.__CAST = ['pyo', 'bambino', 'kumangi']`).

`atto-1.scene` has one more line: R1 no longer closes the campaign — M5 starts right after — so the “no mission left
hanging” check stops M5 before looking. `kkachi.scene` counts eleven calls, not eight.

## What this stage leaves behind (T8)

- **M7, M8, R3**, and the **five remaining Act II calls** (9 countryside, 10 first flight, 13 metro, 15 midnight with
  no stars, 16 the 장례식장). Call 13 has M7 as its origin.
- **The “visits that change” of Chun-sik (after M9) and of the clerk (after M8)**: the mechanism (`standing` +
  `afterRestore`) is there, they're two lines of dialogue each.
- **A tower you really go up** and **a scripted alarm with squad cars outside**: the eighth and the twentieth floor are
  the same floor, and Ryu calls nobody. If M7 wants the police already on Jae-min's back, the place to put them is the
  `allarme` phase of `m6.js`.
- **The roof**, the third way in.
- **Nobody reads `proroga`**: Pyo gives it and that's all. If another mission needs to know that the neighbourhood is
  quiet for a month, the flag is there.

## Relies on

Missions and phases framework (§5.29) · yards and `claim` (§5.31) · 까치 and his lines (§5.32) · tailing, `waitUntil`
and `mandaA` (§5.33) · arrest emitting `busted` (§5.35) · panel sound direction (§5.37) · shops, floors, stairs and
clothes (§5.8) · clock (§5.11).
