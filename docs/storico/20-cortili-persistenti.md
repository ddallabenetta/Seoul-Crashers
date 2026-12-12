# Persistent yards: a territory that changes hands, and remembers it

> §5.31 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.31 — Stage C: owning a yard, in the save and in trade

Since §5.12 Seoul has had sixteen gang territories: a yard, a forecourt or a shed that already existed, with an
owner, a tag painted on the ground and a counter where deals are done. Since §5.26 a war is even fought there now
and then. But **that was it**: six dead on the tarmac and the tag stayed the same colour. §6 listed it as a debt in
a single sentence — “a territory never changes hands” — and the campaign had already taken it for granted, because
M5 ([`storia/04-atto-2.md`](../storia/04-atto-2.md)) asks the player to take three yards from the 철마파 and give
them back to whoever had them before.

It's stage C ([`storia/08-domande-aperte.md`](../storia/08-domande-aperte.md), point 7), and it goes **before** the
missions that use it: it's the only thing in the campaign that changes the world permanently, so it touches the save
(§5.15) and prices (§5.8), and M5 has to find it done.

It's tested as §6.0 says: **take a yard, quit, reload, it's still yours.**

---

## 1. The owner is written on the yard (`entities/turfs.js`)

The choice that explains the whole module. Whoever reads `t.gang`, `t.color`, `t.hangul` and `t.trade` is already
half the codebase: the tag on the tarmac (`render/ground.js`), the two rectangles on the maps (`ui/hud.js`,
`ui/mapview.js`), the ring under its members' feet (`render/scene.js`), the counter's price list
(`entities/shops.js`), whoever decides whether to have a go at you (`entities/pedestrians.js`), the war
(`entities/life.js`). Keeping ownership in a separate table would have meant teaching all those places that there's
**a second truth** about who owns a yard.

So `claim()` rewrites the five fields that were already there, and the rest of the game notices nothing: the tag
changes colour, the counter changes trade, the maps change tint, new men spawn from the new gang
(`pedestrians.spawnTurf` reads `t.gang`). **Changing hands is changing those five fields**, and the new module is
300 lines all told.

It does add one field, though, and it's the one that matters: **`t.held`**. Because “belonging to the 백호파” doesn't
mean “yours” — the two yards the White Tiger has from the seed don't answer to Jae-min, and the fact that his
father's gang doesn't obey him yet *is* the story of Act I. Handing him an income in the first minute of the game
would have contradicted it before it started. Yours is **what you've taken**: `held` says so, and it says so even
when a war between NPCs hands a yard to the 백호파 without you being there (that belongs to the gang, and the gang
owes you nothing).

## 2. Three ways to take it, and one to lose it

M5's script lists three and doesn't say which is right. Two are city mechanics and live here; the third (taking
their work away by stealing the cars they were stripping) is a combination of things that already exist and stays
in M5.

- **By your own hand.** You clear the yard and **stay inside** for six seconds, with a bar like the arrest one
  (§5.16). You take it by staying inside on purpose: a yard cleaned out with a sniper rifle from a rooftop would be
  a yard you never entered, and the tag is painted up close. A single one of theirs still standing **inside the
  enclosure** is enough to make the bar go back; whoever ran off into the street has already given up the spot. It
  costs lead, health and stars, which is the price of the fast way.
- **Buying it.** A row at the top of their counter's price list: `the yard · 마당`, ₩320,000 bent by the
  neighbourhood like every other price (§5.8). Nobody dies, and you only get there the way you get to a counter —
  **empty-handed and without stars**, which since §5.12 has been the rule for entering a territory. It's also why
  the 철마파's counter now opens: their price list is empty (they buy vehicles with the `F` key and that's it) and
  without this row they would have been the only ones who couldn't be bought out.
- **Losing it.** `life.updateWar` ends the war by assigning the yard to whoever is left standing. It works in both
  directions: a war won by the raiders moves the tag even when the player has nothing to do with it, and if the yard
  was yours and you weren't there to defend it, in the evening you find it belongs to another gang. They're five
  lines in `updateWar` and they're the reason the §5.26 gang war now **means something**.

## 3. The effect on trade

It was the explicit request of decision 7, and it's two things.

**The counter follows the owner.** `gangMarket` bends the neighbourhood's price list towards the gang's trade
(§5.8), and the trade is now that of whoever is in charge: taking the 황소파's yard means turning a fence into a gun
shop at home prices — and **losing the fence**. It's a swap, not a reward: whoever takes the 철마파's no longer has
anywhere to resell cars at 1.42, whoever takes the 흑사파's no longer has anywhere to buy explosives and healing.

**And the yard puts an envelope aside.** ₩2,000 per game hour (a game hour is a real minute), bent by the
neighbourhood, with a cap of ₩40,000 — the same size as a shop's till, but without stars on you. You collect it with
**`F`** while inside — `F` is already the money key, and `E` in your own enclosure is taken by the gang's counter:
with the envelope on it, taking a yard would have meant no longer being able to buy anything there. Two details are
choices, not details: it grows **on the clock** and not on real seconds, so sleeping on a futon until tomorrow is
worth a day of yard (the bed moves the hands, §5.8); and it has a cap, or disappearing for a week would pay more than
coming by every day.

## 4. What goes into the save is the difference

Each yard remembers its owner at birth (`gang0`) and has a stable key — the coordinates of its centre, not the index
in `city.turfs`, which is the sum of three cities (`world/korea.js`). Only the rows where the game has departed from
the seed end up in the slot: **92 bytes** in a game with one yard taken and an envelope to collect, zero in a game
that has never touched one. It's the same rule as §5.15 — you write what the player has changed, not what Seoul can
rebuild by itself — and it's the first piece of **city** to enter a save: until now there was only the player's
stuff.

Format **v4**, with the `3 → 4` step adding an empty table. A slot from before is a game in which nobody had ever
changed a yard, which is exactly what an empty table says: nobody loses anything (§5.27).

## 5. What you see

- The **tag on the ground** changes colour as soon as the yard changes hands. The ground is drawn in cached tiles, so
  `claim` throws away the tiles the yard touches — not the whole cache: `ground.invalidateRect` exists for this.
- On the **minimap and the map** a yard of yours is solid instead of hatched, and on the full map it reads
  `백호파 · yours`. From then on the two maps are no longer for avoiding yards but for stopping by to collect.
- Entering your own yard, the sign says `is yours` instead of the trade, and **the guard doesn't point anything at
  you**: you enter your own yard however you like, with a bat in hand or with stars on you. A gang pointing a pistol
  at its own boss is the first way a conquest would turn into a punishment.
- What it means to own one is said **only once**, at the first capture (§7: the game doesn't explain twice).

## 6. What it leaves in the hands of whoever writes M5

`game.turfs.claim(turf, gang, game, how)` and the `turfClaimed` event on the bus (§5.27). `how` says which way
(`force`, `deal`, `war`), and M5 — which counts three yards and doesn't care which road you took — subscribes to the
event and counts. The script's third road, stealing the three cars and reselling them until the 철마파 leaves of its
own accord, is a mission phase ending with a `claim`: the engine doesn't need to know about it.

`story/places.findTurf` has a new fallback: if no yard belongs to that gang any more because the player took them,
it falls back on the **owner at birth**. A mission looking for “the 철마파's yard” mustn't be left without a target
because of a conquest made the day before.

## 7. The test

`.claude/tools/scenes/cortili.scene` doesn't measure, it **asserts** — twenty entries, and `[]` means all is well: the
bar rising, the tag changing colour, the counter changing its price list, the envelope growing on the clock and
stopping at the cap, the save round trip, a v3 slot being migrated instead of thrown away, the purchase that really
pays and the lost war that takes the yard back. Three aren't open to interpretation: `restaTuoDopoRicarica` (it's the
stage's test as written in §6.0), `nuovaPartitaRimetteLaSeed` and `bustaHaUnTetto`.
