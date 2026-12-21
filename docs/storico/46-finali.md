# The endings: the choice, A/B/C, the credits, 2세대

> §5.57 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).
> Before: [§5.56](45-atto-iii-m11-r4-m12.md) (G2: M11, R4, M12). The script is
> [`docs/storia/05-atto-3.md`](../storia/05-atto-3.md) and [`docs/storia/06-finali-ed-epilogo.md`](../storia/06-finali-ed-epilogo.md); the calls are in [`docs/storia/07-radio-kkachi.md`](../storia/07-radio-kkachi.md).

### 5.57 — Stage H

Agreed with the user before writing: one PR; the choice is a panel with a one-minute timer that falls back to
태워; ending C only appears when its three conditions hold, without saying so; the ending goes in the save;
**after the last black panel the player is back on the street in Seoul** (free roam), not at the menu.

- **The choice panel** (`ui/cutscene.js`). A panel may carry `choice: {options, timeout, fallback, lapse}`.
  Options with a `when(game)` that fails are left out. Keys: `1`–`N`, `W`/`S` or the arrows plus `Enter`/`Space`,
  or a click on an option (`targets`, filled by the panel's `draw`). **ESC does nothing** on a choice panel.
  When `timeout` runs out the panel records `fallback` and shows its lapse for `lapse` seconds before going on.
  `done(game, skipped, choice)` receives the pick. The skip hint now reads “ESC to skip” outside the intro.
- **`story/finali.js`**. `sceltaSeq` is `h-scelta`: Ryu's office, the desk with the ledger, the file and the
  calendar (and the engraved lighter if `accendino`), three options 태워 Burn / 틀어 Broadcast / 지워 Erase a
  single line. C's `when` is `condizioniC`: `kkachi.heard >= CHIAMATE_C` (20), the `accendino` flag, and not
  `dulchaeUcciso`. Without a choice in `ATTESA` (60 s) Ryu says “As I thought.” and it is A. M12's last phase
  `scelta` plays it, writes `finale-A|B|C` (clearing the others), completes M12 and calls `epilogo`.
- **The three endings** are panels: `FINALE_A` (6), `FINALE_B` (7), `FINALE_C` (5). `bust()` keeps faces above
  the speech box. In C Dulchae is in shirtsleeves (`inCamicia`, a source-atop overlay on his PNG), because he
  folded his jacket in M12.
- **The credits** (`ui/credits.js`, mode `credits` in `core/modes.js`: the world runs, the player doesn't, and
  `render/scene.js` hides him). The camera rides a route through Hongdae, Myeongdong, Itaewon and Gangnam
  (`route.solve` between block centres) while the roll scrolls: the title, the cast with hangul, and four
  status lines among the names — gangs still standing (distinct `city.turfs` owners out of four),
  `stats.kills`, `stats.deaths`, and **`kkachi.missed`, the only place the missed calls appear**. ESC skips
  after 0.6 s. The music is `song` in `core/music.js`: 96 BPM, C–Am–F–G, e-piano, a pentatonic line.
- **2세대** (`dopoSeq(finale)`): a slate, a monitor, the dial scrolling with a red stripe in a mirror, a line
  whose speaker depends on the ending (`RISPOSTA`: Jo, Mi-rae, or Jae-min's own), and `h-nero`, 11 s of black
  with the count and no sound.
- **Back on the street** (`inStrada`): out of interior and vehicle, `clearWorld`, on foot at the M2 pawnshop
  with full health, no stars, 07:30, clear weather, district toast, `epilogueEnd`, then an autosave “the
  morning after”. M12 stays done; the 병원 line after M12 still waits for the next respawn.

**Simplifications, on purpose**: the credits route covers four Seoul districts and skips the Gyeongbu; voices
stay written; the 1994 song is synthesized, since none existed; the mirror after the credits is a shoulder,
not a face; no author name in the credits.

**Verified** with `finali.scene` (A by timeout, ESC not skipping, the ending surviving a save round trip, B with
C hidden because Dulchae was killed, C hidden at 19 calls, C picked with `3`; each one through the credits,
2세대 and back to Seoul at 07:30), `atto-3.scene` (now crossing the choice and the epilogue), plus `kkachi`,
`missioni-run`, `atto-1`, `atto-2`, `cutscene-run --menu`. Panels checked with `cutscene-sheet` and
`cutscene-panel` (`__SCENA='finali'`, through `PANNELLI`).
