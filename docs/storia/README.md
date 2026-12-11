# The story of Seoul Crashers — index

> This folder is **script only**. It doesn't describe code, it doesn't decide data structures and
> it doesn't anticipate the missions' framework: that must be agreed with the user before writing
> it (§6, §7). Here is what happens, to whom, where and in what order.

**Title of the campaign: 백호 없는 산 — “The mountain without a tiger”.**
From the proverb 호랑이 없는 산에 토끼가 왕 노릇 한다: *on the mountain without a tiger, the rabbit is king*.

| If you need… | Open |
| --- | --- |
| the premise, the themes, the architecture of the twists | [`00-soggetto.md`](00-soggetto.md) |
| who's who, how they speak, what they hide | [`01-personaggi.md`](01-personaggi.md) |
| **the opening cutscene**, panel by panel | [`02-cutscene-iniziale.md`](02-cutscene-iniziale.md) |
| Act I — missions 1-4 (the inheritance) | [`03-atto-1.md`](03-atto-1.md) |
| Act II — missions 5-8 (the name) | [`04-atto-2.md`](04-atto-2.md) |
| Act III — missions 9-12 (the redevelopment) | [`05-atto-3.md`](05-atto-3.md) |
| the endings, the end credits, the scene after | [`06-finali-ed-epilogo.md`](06-finali-ed-epilogo.md) |
| the optional radio calls (the game's “codec”) | [`07-radio-kkachi.md`](07-radio-kkachi.md) |
| **the framework decisions made with the user** and the work stages | [`08-domande-aperte.md`](08-domande-aperte.md) |
| what you hear **at every death**: the 병원 and its director | [`09-ospedale.md`](09-ospedale.md) |
| **the calendar and the numbers** — read before writing a date | [`10-continuita.md`](10-continuita.md) |

---

## How a chapter is built

Every mission, in the three act documents, always has the same headings — so whoever implements
it knows what to look for without rereading everything:

| Heading | What it contains |
| --- | --- |
| **Where / when** | region, district, time of day, required weather |
| **Trigger** | how the player finds it |
| **Opening** | the panels of the entry cutscene, with the lines |
| **Playthrough** | the phases played, in order, with their conditions |
| **Failure** | what interrupts it and where it restarts from |
| **Close** | the exit panels and the twist, if there is one |
| **Relies on** | the game systems the mission reuses **as they are** |
| **Would need** | what isn't there today (flagged, not designed) |

## Six writing rules, valid everywhere in here

The first three say **what can be drawn**, the other three **what gets understood**. The latter
came later, and at a high price: the first draft of the opening cutscene was written by someone
who already knew the story, and on screen it wasn't elliptical — it was unreadable (§5.28,
[`../storico/17-pannelli-e-cutscene.md`](../storico/17-pannelli-e-cutscene.md)). Rewritten there,
the same grid applies to the whole script, and you'll find it applied in every act.

1. **Every panel must be drawable by code.** Flat silhouettes, two or three colours of the
   district, signs in hangul, rain in lines. No framing that requires an illustrator: if a panel
   can't be described as “silhouette + flat colours + one piece of text”, it must be rewritten.
   It's the same constraint as the sprites (`CLAUDE.md`).
2. **English for the lines, hangul for signs, number plates and place names.** Korean names are
   written in Latin script with a hyphen (Jae-min, Ha-eun) and in hangul when they're a sign.
3. **The story doesn't invent a new Seoul.** It uses the seven districts, the four gangs, the
   shops, the metro, the port, the airport, the expressway, Busan and Jeju that are already
   there. Where a place that doesn't exist is needed, it's flagged under **Would need** and not
   taken for granted.
4. **Every fact needed to understand is said once, plainly.** Who a character is when they enter
   the scene, what a gang is when it appears, what a Korean word means inside a line, what the
   neighbourhood's ledger is. **Once**: the game never explains twice
   ([`00-soggetto.md`](00-soggetto.md), §7), and what has been said in a panel isn't repeated in
   dialogue.
5. **The narrator translates the hangul that carries the plot** — a poster, a document, a word
   inside a line — and not the decorative kind. He still only says **verifiable** things: times,
   heights, number plates, dates, prices, how many lines a ledger has. He never gets inside
   anyone's head. Kkachi's lines don't carry a name in front but the frequency: `91.45:`.
6. **Clues are made visible, never explained.** Where it would take eyes that are too good or a
   memory that is too long — Chun-sik's present tense, the hand in the pocket, an engraved name
   seen six hours earlier — a *(note)* line says **where to look**, without saying what it means.
   The *(note)* is the only tool for this and never resolves anything: if a note explains a clue,
   the clue is no longer there.

## The words the game translates, and where

Rules 4 and 5 put into practice: every Korean word needed to understand a line is explained
**only once**, at the point where it first appears. From there on the script simply uses it.
Whoever adds a scene checks here before glossing again.

| Word | What it means | Where it's said |
| --- | --- | --- |
| `한성개발` | Hanseong Development, the enemy | cutscene, panel 10 |
| `철거예정` | scheduled for demolition | cutscene, panel 9 |
| `감정 중` | appraisal in progress — and the appraisal is the first step of the demolition | M1, point 4 and close |
| `편의점` | the convenience store | cutscene, panel 21 |
| `백호파` | the White Tiger, the father's gang | cutscene 17, repeated in M1 for whoever skips |
| `전당포` | the pawnshop | M2, panel 1 |
| “the ledger” | who owes what to whom: not a book, some shelves and a memory | M2, playthrough 1 |
| `당구장` · `술집` · `노래방` | billiard hall · bar · singing room | M1 panel 3, M2 |
| `황소파` · `철마파` · `흑사파` | Yellow Ox (loan sharking) · Iron Horse (cars) · Black Snake (smuggling) | M5 · M2 and M5 · M10 |
| *hyung* | older brother | M5, leaving the yard |
| `피시방` | the PC room | M8, panel 1 |
| `둘째` | “the second one” — what Hanseong calls the other Jae-min | M8, panel 7 |
| `8층` | the eighth floor — it's the note Ha-eun leaves on the windscreen | M6, trigger (implemented: §5.40) |
| `윤` | Yoon, Ha-eun's initial at the bottom of the site plan | M6, panel 4 |
| `요양` | care home | M11, playthrough 2 |
| `서명 취득` | signature obtained | M11, playthrough 5 |

## The ladder of twists, one line each

For whoever needs the picture without reading everything. **Contains all the spoilers.**

| # | When it lands | What the player believed | What is true |
| --- | --- | --- | --- |
| 1 | end of Act I | the father was killed by the consortium | the father organised his own disappearance: someone else is in the coffin |
| 2 | middle of Act II | Jae-min is Seo Dong-hyeok's son | he's the son of the man Dong-hyeok killed in 2013 |
| 3 | end of Act II | the police are after him for what he did | they're after him for what **the other Jae-min** did |
| 4 | Act III, M9 | the uncle sold his father | he sold him **because his father asked him to** |
| 5 | Act III, M11 | the father died twelve years ago, or nine days ago | he's alive in Jeju, and only his signature is needed: the mind is gone |
| 6 | Act III, M12 | the twelve years in America were protection | they were the alibi: a clean name was needed, to be dirtied at the right moment |
| 7 | after the credits | the voice on the radio is an ally | the voice is an archive, and now someone else is talking inside it |

And one that isn't a twist but a **backwards rewrite**: in M12 it turns out that the player's
resuscitations have been billed to 한성개발 for twelve years, and every single death up to that
point changes sign. The thread begins at the first awakening and is in
[`09-ospedale.md`](09-ospedale.md).
