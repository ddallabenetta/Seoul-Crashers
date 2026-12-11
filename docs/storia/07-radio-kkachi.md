# 까치 — the radio calls

> Index: [`README.md`](README.md). Who (or what) Kkachi is: [`01-personaggi.md`](01-personaggi.md).
>
> **Implemented in stage D** (§5.32, [`../storico/21-kkachi.md`](../storico/21-kkachi.md)):
> the station, the six rules, the **eight Act I calls** and all the service lines.
> **Since T7 (§5.40)** three of the eight Act II calls are in (11, 12 and 14), plus the first of
> the “visits that change” (Jo after M6); **since T8 (§5.42) all eight Act II calls are in** (the
> other five: 9, 10, 13, 15, 16), along with the clerk after M8. **Since G1b (§5.46)** calls 17
> and 18 are in, plus Chun-sik's visit; the other six of Act III remain, and they go in with the
> missions they belong to. **Two origins are not the ones in the script**: 9 is Byeon's (M7) and
> not Ryu's, 16 belongs to the narrator of the funeral hall and not to Chun-sik — the lines the
> script pointed to don't exist in the scenes as written, and rule 3 requires the original to
> exist. Whoever adds one: a line in `src/story/kkachi.js`, with its `// origine:` comment — the
> column below **is** that comment.

Seoul Crashers' “codec”. Twenty-four optional conversations, plus a handful of service lines.
They aren't missions: they're the place where the game breathes, makes you laugh and plants
seeds. **Twenty out of twenty-four is one of the three conditions of the hidden ending**
([`06-finali-ed-epilogo.md`](06-finali-ed-epilogo.md)).

## The six rules

1. **Kkachi exists only in a car, with the engine running, on the `91.45` frequency.** On foot, on
   a boat with the engine off, in the metro, inside a shop or in a cell: nothing. It isn't a
   technical limit to work around, it's the character.
2. **Whoever doesn't switch the radio on never hears a word.** It's legitimate to finish the game
   without knowing Kkachi exists, and whoever does plays a lonelier game — which is exactly the
   theme. No warning, no exclamation mark.
3. **Every Kkachi line must be copied from something someone else says in the game.** The
   “origin” column below exists to keep it honest: if a line has no origin, it gets rewritten.
   It's the mechanism by which the final twist proves itself.
4. **Kkachi never says “I don't know”.** If it doesn't know, it repeats the question with one word
   changed, or makes something up with confidence. The inventions are **always plausible and
   always wrong**, and at least three times in the game the player can check them and find out
   they were false.
5. **Interrupted call = lost call.** If the player gets out of the car or switches the radio off,
   the conversation doesn't resume. There's no record of missed calls until the end credits,
   where their count appears (`Calls he didn't answer: 4`).
6. **The real radio always wins** (§5.14). If the player is listening to a Korean station, Kkachi
   waits. It doesn't talk over it and doesn't turn anyone down.

**In the tables below `K:` and `J:` are abbreviations, and only here.** In the panel Kkachi's
lines don't carry a name in front but **the frequency** — `91.45:` — as in the opening cutscene
and throughout the script: it's the main clue to the seventh twist, and without a voice it had to
become a typographical fact ([`08-domande-aperte.md`](08-domande-aperte.md), point 1).

---

## Act I — eight calls

| # | Triggered when… | Exchange | Origin of the copy |
| --- | --- | --- | --- |
| 1 | first time on a 한강 bridge | K: “Three bridges for twenty-three million people. When they close one, for two days the city is a different city.” / J: “And who closes them?” / K: “The people who need you to go the way they tell you.” | narrator, panel 4 of the cutscene |
| 2 | first time it rains while driving | K: “When it rains people buy more and steal less. It's the only statistic in the neighbourhood that has never been wrong.” / J: “Who kept it?” / K: “Someone who was always at the window.” | — *(first invention: nobody kept that statistic)* |
| 3 | first purchase at the gun shop | K: “You don't need it. You need people to see you have it. Those are two different jobs and you pay the same price for both.” | Chun-sik, M1 |
| 4 | third death, leaving the 병원 | K: “They put you back together in a hurry. There are places that wouldn't put you back together at all.” / J: “Who's paying?” / K: “Whoever needs you walking.” | Ryu, M12 — **said before** |
| 5 | first time in Gangnam wearing the bomber jacket | K: “Don't wear it here.” / J: “I've been told.” / K: “Then it was me.” | Chun-sik, panel 17 |
| 6 | first time out in the dead of night (after 03:00) | K: “At this hour there are three kinds of people on the street: those heading home, those who never went home, and those working. Which are you?” / J: “The fourth.” / K: “There is no fourth.” / J: “Exactly.” | — |
| 7 | first car theft with witnesses | K: “Now that lady will tell everyone about a man one metre eighty-three tall.” / J: “I'm one metre seventy-eight.” / K: “Yes. But that's the height they always give.” | M4 report, `171 cm` — **reversed** |
| 8 | after M3, driving in Itaewon | K: “Tuesdays and Fridays. Twelve years. Multiply it out and you get a sum that won't fit in an envelope.” / J: “And where does it end up?” / K: “In the appraisals. Somebody pays for them, and that somebody is you.” | — |

---

## Act II — eight calls

| # | Triggered when… | Exchange | Origin |
| --- | --- | --- | --- |
| 9 | first time in the countryside (경기도) | K: “Here you demolish without a crane. You just stop repairing the streets and wait six years.” | Ryu, M6 |
| 10 | first flight (plane or helicopter) | K: “From up there you can't see who owes what to whom. That's why they like looking down from up there.” / J: “Who's they?” / K: “…The ones looking down from up there.” *(the answer is empty: the first time it shows)* | — |
| 11 | after M5, driving past the 황소파 | K: “Old Pyo called you by another name.” / J: “How do you know?” / K: “Because he said it out loud.” | Kkachi, M6 — **brought forward** |
| 12 | wearing the suit bought at the 옷가게 | K: “It doesn't suit you.” / J: “It's my size.” / K: “I didn't say it's too small. I said it doesn't suit you.” | Ha-eun, M3 (“It's too big for you”) |
| 13 | first time taking the metro | K: “I can't hear you down there. It's the only place in the city where you're alone.” / *(seven seconds later, on the platform, no answer)* | Kkachi, M7 |
| 14 | after reading the 1992 line (M6) | J: “What's an acquisition?” / K: “A line on a balance sheet.” / J: “And a child?” / K: “A line on a balance sheet.” | — |
| 15 | driving after midnight with zero stars for ten minutes | K: “Nobody is looking for you now. Enjoy it, it won't last and it won't come back.” / J: *(nothing)* / K: “Well done.” | Jo, M2 (silence as an answer) |
| 16 | driving past the Hongdae 장례식장 | K: “White envelopes get counted the next day. Whoever put in the most usually has the most to be forgiven for.” | Chun-sik, R1 |

---

## Act III — eight calls

| # | Triggered when… | Exchange | Origin |
| --- | --- | --- | --- |
| 17 | first stretch of the Gyeongbu alone | K: “Four hundred kilometres and nothing changes. It's all the same country, and that's the problem: there's nowhere they don't reach.” | Ko Eun-bi, M10 — the line **was added to M10** in G1b, because Ko didn't say it; so the call waits for M10 |
| 18 | first time in Busan | K: “They talk differently here. Your father used to say that in Busan people lie louder but less often.” / J: “Used to say.” / K: “Says.” | Chun-sik, all of Act I — **and Kkachi corrects itself the wrong way round** |
| 19 | on a boat, engine running, out at sea | K: “…losing… the band…” *(static)* “…there's too much water between us.” | M11 |
| 20 | back in Seoul after Jeju | J: “Do you remember the kitchen?” / K: “What kitchen.” / J: “The one with the radio on the fridge.” / K: *(four seconds)* “The radio was on.” | R2 — **word for word** |
| 21 | driving past the 피시방 at night | K: “There's a girl in there who never sleeps.” / J: “Do you know her?” / K: “She knows me.” | Mi-rae, R3 |
| 22 | after seeing the fourth save in the menu | J: “What game is still in progress?” / K: “I didn't say anything wrong, so that's not the question.” / J: “That's the fourth time.” / K: “It's the first.” | cutscene, panel 26 |
| 23 | driving in an already appraised district (grey hatching) | K: “I remember this street with more signs.” / J: “You're a radio. You don't remember anything.” / K: “No.” *(pause)* “No.” | — *(the only time it admits anything)* |
| 24 | last drive to the tower, M12 | K: “If you don't come back tonight, I'll keep talking anyway. I wanted you to hear it from me.” / J: “Why are you telling me?” / K: “Because it's what you say, before.” | Dong-hyeok, M11 cassette |

---

## The service lines

They don't count towards the hidden ending, but they must be written because they're the ones
the player hears **a hundred times**, and they set the tone of the game.

**When getting into a car**, one line out of twelve, chosen by the first condition that's true. A
hundred repetitions forgive a flat line but not a line that comments on the player: so each one
states **a fact**, and the conditions are all things the engine already knows.

| # | When | Line |
| --- | --- | --- |
| S1 | between 05:00 and 08:00 | “Ten past six. Traffic is coming in from the south: at this hour, whoever drives into Seoul is coming to work.” |
| S2 | rush hour | “Right now nobody drives, they queue. Take the alleys and you'll get there faster and still go wrong.” |
| S3 | clear afternoon | “Nice day. You can see the whole neighbourhood, and the whole neighbourhood can see you.” |
| S4 | evening, signs lit | “The signs come on in waves: first the 편의점, then the 술집, and last whoever is behind on the electricity bill.” |
| S5 | after 02:00 | “Three cars on the whole street, and two are parked.” |
| S6 | rain | “It's been raining for three hours. Brake earlier.” |
| S7 | thunderstorm | “In this weather the squad cars wait under the overpasses. You know where they are, they know where you are.” |
| S8 | squad car parked within range | “There's a squad car parked two streets over. Has been for twenty minutes.” |
| S9 | battered vehicle | “This car is making a noise it wasn't making two days ago. It's not a problem until you stop.” |
| S10 | freshly stolen vehicle | “The owner is already on the phone. He needs nine minutes to be believed.” |
| S11 | cash below the threshold | “You have less in your pocket than a full tank costs. That's not a judgement, it's information.” |
| S12 | district never visited | “You've never been here. It shows in the way you look at the house numbers.” |

*(None of the twelve has an “origin” like the twenty-four calls, and that's fine: they're the
lines in which Kkachi is being **the radio**, not the character. Rule 3 applies to the
conversations, where the twist has to be provable, not to the time and the weather.)*

The other service lines:

- **When at five stars:** Kkachi **stays quiet**. It never comments on chases — it only talks
  before and after. It's a directing choice: the hunt already has its own music (§5.19).
- **When getting out of prison:** “Six hours. They took your weapons and a fifth of your cash.
  The neighbourhood knew before you did.”
- **When the player stays still with the engine running for more than two minutes:** “If you've
  fallen asleep, that's fine. If you're thinking, tell me and I'll keep quiet.”
- **No network** (§5.14: the radio is the only thing that talks to the network; Kkachi's lines
  don't, but the excuse is handy and should be used): “The city is silent tonight. Come back
  tomorrow.”

---

## The visits that change

They aren't radio calls, but they belong here because they follow the same rule: **they're
optional and nobody points them out.** Three characters answer differently depending on how far
the story has gone; whoever goes back finds something.

| Who | Before… | After… |
| --- | --- | --- |
| **Jo Ok-bun** (Hongdae 전당포) | M6: “Come back when you know the right question.” | M6: the right question is telling her that 구만기 is engraved on his own watch. Then she puts the engraved lighter in his hand: “Your father pawned it the day he took you in. He never came back for it.” **It's one of the three conditions of ending C**, and it's the lighter used to burn the ledger in ending A. |
| **Chun-sik** (당구장) | M9: orders food for two and talks about Dong-hyeok in the present tense | M9: orders for one and talks in the past tense. A single line: “I can say that now.” *(After M9 he stays in Busan: he returns to his stool once M10 is done, §5.46.)* |
| **The Itaewon 편의점 clerk** | M8: “…again?” | M8: “Oh, you're the other one.” *(and adds nothing, ever, for the rest of the game)* |

---

## Relies on / Would need

**Relies on** — car radio and the `R` dial (§5.14) · fully synthesized audio (§5.13) · engine and
car state (§5.4) · clock and weather (§5.11) · wanted level (§5.5) · metro and interiors as
“no-signal zones” (§5.23, §5.8).

**Would need** — a fictional station at `91.45` outside the list of real stations · **a table of
lines with predicates** (place, time, weather, first occurrence of an event, progress), in the
style of `WEAPONS` and `BUSINESSES`: it's the chosen form, and it also holds the service lines
and, one day, the side activities · a count of calls listened to in the save, because twenty out
of twenty-four is one of the conditions of ending C.

**It doesn't need a voice.** The panels are silent (§ [`08-domande-aperte.md`](08-domande-aperte.md)):
Kkachi is text, and what makes it recognisable is that its lines don't carry a name in front but
the frequency dial, they always stand alone in the panel, and underneath there's static — which
the game's audio can already do (§5.13). **These calls are no longer optional for whoever
develops the game**: without them, ending C doesn't exist.
