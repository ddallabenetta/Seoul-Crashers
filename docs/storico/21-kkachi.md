# §5.32 — 까치 on `91.45`

> History. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> The script: [`docs/storia/07-radio-kkachi.md`](../storia/07-radio-kkachi.md).

### 5.32 Stage D of the campaign: the station, the table with predicates, Act I

The fourth stage of §6.0, and the first that adds a **voice** rather than a system. The game already had a radio with
real Korean stations in it (§5.14); now at the top of the dial there's a station that broadcasts nothing and talks only
to you.

**What's inside.** The `91.45` station, the engine that chooses what to say, the **eight Act I calls**, the **twelve
getting-into-the-car lines** plus the four service lines (the cell, the engine running for two minutes, the missing
network, the yard taken from you), and the three plot lines that since §5.29 had been hanging on a `hud.toast` waiting
for this file.

---

#### The station isn't a stream, and that's the point

`91.45` is a row of `radio.stations` with `url: null`. It opens no connection, can't be slow, can't be silent and
**can't break** — the three things that can happen to all the others. Three consequences follow that are worth more
than the row:

- **the radio always switches on to 까치**, so the game now sends no packet to anyone until `R` is pressed the *second*
  time. §5.14 had written “it doesn't talk to the network until you switch it on”; now it's “until you switch it on and
  move away from there”;
- **when there's no network, the radio no longer switches off.** Before, the empty list sent it to `off`; now it stays
  on 까치 and he's the one who says so (“The city is silent tonight”);
- **`fail()` doesn't touch it.** Detaching the source from an `<audio>` fires an `error` by itself, so switching from a
  real station to 까치 generated one: without the guard, the frequency would have marked itself broken and disappeared
  from the dial for the rest of the game.

What you hear on that frequency is a **bed of static** (`audio.beds.kkachi`, narrow-band white noise) plus a carrier
click at the start and the end (`audio.squelch`). It rises in the silences and drops under the lines: it's why the
silences written in the script — “seven seconds of static”, “four seconds” — now exist. The panels are silent by
decision (`08-domande-aperte.md`, point 1) and this is all Kkachi has in place of a voice.

#### A table with predicates, not a trigger

The decision had already been made (point 9): “like `WEAPONS` or `BUSINESSES`, each row is a call with its condition”.
`core/kkachi.js` runs the table and **knows no lines**; `story/kkachi.js` contains the rows and **doesn't know how
they're chosen**. It's the same split as `core/missions.js` / `story/m1.js`, and for the same reason: stages E, F and G
add sixteen calls and mustn't touch the engine.

A row is `{ id, when(game, k), lines }`. The predicates are checked **twice a second, and only while Kkachi can
speak**: outside the car nothing is evaluated. What a predicate can't read from the game state — “first car theft
**with witnesses**”, “third death, *leaving* the 병원” — it reads from **recent facts**: `story/kkachi.js` subscribes
to the bus and writes `k.mark('furtoVisto')`, the predicate asks `k.since('furtoVisto') < 45`. No game system knows a
radio is watching it, and it's §5.27's bus finally serving the two things it was written for.

Three events gained an argument, because **the fact is only known there**:

| Event | New argument | Why it can't be derived afterwards |
| --- | --- | --- |
| `enterVehicle` | `witness` | a moment later the pedestrian grid is already different |
| `districtChange` | `first` | when the event fires, the district is **already** in `stats.districts` |
| `turfClaimed` | `wasMine` | after that line the yard already belongs to the new owner |

And one was born: `shopBuy(item, floor)`, which was missing and was needed even without Kkachi.

#### The script's six rules, and where they're written

They're wired into the engine, not into the rows, because they hold for all twenty-four:

1. **only in a car, on `91.45`** → `canSpeak`. On foot, in a shop, in the metro or in a cell the table isn't even
   looked at;
2. **whoever doesn't switch the radio on never hears a word** → there's no warning anywhere, and **it holds for the
   plot too**: the three lines from M1, M2 and the opening go through here and expire after four minutes if the radio
   stays off. The price of not seeking out that voice had to be real or the rule was an ornament;
5. **interrupted call = lost call** → `done` is written **at the start**, not at the end. Written at the end, getting
   out of the car would have put the call back in the queue at the next traffic light;
6. **the real radio always wins** → Kkachi doesn't turn anything down or talk over it: if the dial is on another
   station, `canSpeak` is false and that's that.

Rules 3 (every line is copied from someone else) and 4 (it never says “I don't know”) stay outside the engine, since
they're **writing** rules: the first is kept honest by the `// origine:` comments at the top of every call in
`story/kkachi.js`, and they must be maintained — they're the proof of the seventh twist, not a note.

**And one more rule, which the script takes for granted:** with stars on you Kkachi is silent. It starts nothing while
the wanted level is above zero; a conversation already under way carries on, though, because it wasn't commenting on
any chase.

#### The box isn't a dialogue

`ui/dialogue.js` stops the world and waits for Space. Here the player **is driving**: no mode in `core/modes.js`, no
key, the lines scroll by themselves at reading speed (1.9 s plus 42 ms per character). An open menu pauses it; getting
out of the car loses it. The box sits at the top centre, where the strip between the vitals and the clock is free — on
a narrow screen it drops below the two columns, which touch there.

Inside it is the **dial**, with the needle fixed on `91.45`, and it's the same object as panel 26 of the opening and
M1's second panel: whoever sees it on the street recognises it. The frequency sits where the others have a name — it's
rule 5, and it's the main clue to the seventh twist made into a typographical fact. When Jae-min answers his name
appears on the right, in amber, and Kkachi's line stays without one.

#### The twelve getting-in lines, and why not in the script's order

They're the ones the player hears a hundred times, so each states **a fact** and none comments on him. The script's
table lists them `S1…S12`; here the order is different, and the reason is arithmetic: the choice is “the first true
condition”, and clock conditions are true almost always. Put at the top, the five situational ones (the car just
stolen, the battered bodywork, the parked squad car, the district never seen, the empty pockets) would never have come
out. The order is **situation → weather → clock**, and the same line is never said twice in a row.

Only one line was changed from the script: `S1` says “Ten past six”, which at 07:40 is false. It says the real time.

#### The count ending C needs

Twenty calls out of twenty-four is one of the three conditions of the hidden ending (`06-finali-ed-epilogo.md`), so the
count is **game state**: the save holds the calls already played, how many were heard in full and how many were lost
halfway — this last number will only appear in the end credits. Format `v5`, and the `4 → 5` step adds three empty
fields: a slot from stage C is a game in which that station didn't exist, so whoever reloads it still has all
twenty-four ahead.

The **recent facts** (`marks`), on the other hand, are deliberately not saved: resuming a game mustn't trigger the line
about a car theft from three days ago.

#### What was paid off from the list

- the **three Kkachi lines hanging on a `hud.toast`** (§5.29) now go through the station. They're three and not four as
  §6.0 said: the fourth was the dial panel at the opening of M1, which was already a real panel;
- **“nobody warns you if a yard is taken from you”** (§5.31): now he tells you, and **only if you weren't there** —
  under 1,200 px you've already seen it happen, and the sign on the ground says so.

#### What wasn't done, and is known

- **the opening's sound direction** (band static under the counting voice, the dog, the distant siren) is still to do.
  The timbre of the static now exists and is the right one, so the work is shorter than before; what's missing is a
  **hook from sounds to panels** (`ui/cutscene.js` doesn't have one) and three new sounds;
- **the eighth Act I call waits for M3**: the predicate is already the final one (`missions.isDone('m3')`) and stays
  false until stage E exists. It isn't a missing piece, it's a line that hasn't come true yet;
- **the sixteen calls of Acts II and III aren't there**, as per §6.0: they go with stages F and G, and they're rows in
  `story/kkachi.js` and nothing else;
- **the “visits that change”** (Jo after M6, Chun-sik after M9, the clerk after M8) are in the same chapter of the
  script but aren't radio calls: they stay with their missions' stages.

#### How to test it

```bash
node .claude/tools/probe.mjs --seconds 1 --quiet \
  --script .claude/tools/scenes/kkachi.scene \
  --eval "Object.entries(window.__OUT).filter(([k,v]) => v===false).map(([k])=>k)"
```

`[]` means all is well. Twenty-nine assertions, and four are invariants: `nienteReteSuNoveUnoQuattroCinque`,
`zittoAPiedi`, `persaNonTornaMai`, `zittoSottoLeStelle`. By hand: get into a car, `R`, and drive around Seoul.
