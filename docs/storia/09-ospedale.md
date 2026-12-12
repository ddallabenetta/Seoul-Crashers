# The “성심” 병원 — what happens every time you die

> Index: [`README.md`](README.md). Who Jeong Han-su is: [`01-personaggi.md`](01-personaggi.md).
> **Contains the M12 spoiler**, and it's the only document in the script that contains it in full:
> the M12 scene is where this thread comes undone.

The premise promises that **the hospital counts** ([`00-soggetto.md`](00-soggetto.md), §6) and
[`01-personaggi.md`](01-personaggi.md) promises a director with a different line at every
awakening. Neither says which. This document writes them.

It's the cheapest piece of script in the game: **it asks nothing of the engine**. Waking up at
the 병원 has existed since §5.16, it already costs a quarter of your cash and your arsenal, and
since §5.27 it already emits an event (`respawn`) that carries which hospital. The thread below is
all text hung on that event.

---

## The rule, before the lines

**It isn't a cutscene.** A panel at every death, in a game where you die, is a punishment — and
the game has already handed out the punishment (a quarter of your cash, the arsenal, and the road
to cover again). So:

- **Almost every awakening is a single line**, where the game already puts two: the hospital
  message has existed since §5.16, and here the director's line is added at the end. It costs the
  player zero seconds.
- **Four awakenings are a panel**, short and skippable with any key: the **first**, the **third**,
  the **tenth** and the **first after M12**. They're the four points where the character changes
  register, and they're rare enough not to weigh.
- **Lines never repeat**, and when they run out the game switches to the form with the number
  (below). Whoever dies thirty times mustn't hear the same thing twice: it's the only way a gag can
  survive thirty repetitions.
- **Jeong Han-su never comments on how you died.** He doesn't know, doesn't ask, and that's the
  character: for him it isn't a story, it's a shift.

---

## The lines, in order of awakening

The number on the left is the death count in the playthrough. Where there's no panel, the line
appears in the hospital message.

| # | | Line |
| --- | --- | --- |
| 1 | **panel** | “Mr Seo. Let me explain how it works here: you arrive, we put you back together, you pay, and then we both think it over.” |
| 2 | | “Welcome back. That's not just a figure of speech.” |
| 3 | **panel** | “Three. As a doctor I'll tell you one thing, and I won't repeat it: the body keeps count even when you forget.” |
| 4 | | “You have only one spleen. I'm telling you because you treat it as if you had two.” |
| 5 | | “The coffee from the machine on the second floor is terrible. I'm telling you because by now you know it.” |
| 6 | | “From the side is better than from the front. That's not consolation, it's a statistic.” |
| 7 | | “The lady in the next bed asked if you're a policeman. I said no and she said: shame.” |
| 8 | | “We throw your clothes out every time. Not the black one with the tiger: that one they make me get mended. I didn't ask who.” |
| 9 | | “I've stopped writing out the cause in full. Now I write *as above*.” |

**From the tenth onwards**, and for the rest of the playthrough, he says the number. It's the
moment he stops pretending, and it's **a panel**:

> Jeong: “Mr Seo. Ten.”
> Jae-min: “You're counting?”
> Jeong: “Somebody else is counting. I just read it.” *(looks at the chart, then at him)* “I'm not
> telling you to scold you. I'm telling you because I care about you, and someone cares about you
> less than I do and pays all the same.”

From then on the line always has the same form, with the real number:

> Jeong: “Mr Seo. **[N]**.”

*(The number is the one from the game in progress: it's the same one M12 prints on the invoices,
and the two must match or the twist doesn't land. It's the only line of dialogue in the whole
script with a variable in it.)*

**“Somebody else is counting. I just read it.”** is the sentence that holds the whole thread
together, and it's said at the tenth awakening and never again. Whoever dies ten times has already
heard it by the time they reach M12; whoever doesn't finds out the same thing from the invoices,
which are there on purpose.

---

## What changes after M12

On Ryu's desk there are twelve years of invoices from the “성심” 병원 made out to 한성개발
([`05-atto-3.md`](05-atto-3.md), M12 point 6). From that moment the player knows who pays, and
the **first awakening after M12 is a panel**:

**1 ·** The usual ward. Jeong Han-su standing with the chart, which this time he doesn't look at.

> Jeong: “You've found out.”
> Jae-min: “How long have you known?”
> Jeong: “Always. It's the invoices: you don't hide them, you send them.”
> Jae-min: “And you carried on.”
> Jeong: “I carried on putting you back on your feet, yes. They never asked me to do anything
> else, and if they had I would have said no.” *(pause)* “I think.”

**2 ·** The chart laid on the bed, turned towards the screen: at the top, the invoice header.

> Jae-min: “Can you stop sending them?”
> Jeong: “No.” *(picks it up again)* “I can get the address wrong.”

After this scene the lines of the following awakenings **don't go back to the earlier ones**: only
three lines remain, in rotation, and all three are the same thing said three ways.

> “**[N]**. I got the address wrong again.”
> “Someone phoned asking whether you'd been in. I said not as far as I know.”
> “Go. As far as this place is concerned you don't exist any more, and I assure you that's the
> most expensive thing I've given you.”

---

## The case of whoever never dies

It must be planned for, because it's possible and because it's the case in which the M12 scene
would collapse: if the counter is at zero, the folder of invoices is empty and the twist has
nothing to show. **It isn't patched with a fake invoice.** M12 changes its line, and gets nastier:

> Ryu: “You've never cost us anything, do you know that? Twelve years of cover and not a single
> invoice. I have six hundred employees and none of them has paid me back like that.” *(takes his
> glasses off)* “You're our best investment, Mr Seo, and you never even noticed.”

*(It's the only conditional branch in the screenplay, and it's worth the cost: the zero-deaths
version is the one the good player has earned, and it hurts more than the normal one.)*

---

## The two things this thread is not

- **It isn't a tally of guilt.** Jeong Han-su doesn't judge, doesn't insist, isn't moved. The day
  the game lets on that the hospital is on the player's side, the hospital stops working.
- **It isn't the place where M12 is explained.** The invoices are seen there, not here. Until M12
  no line in this document says **who** pays: the most exposed one gets as far as “somebody else”,
  and stops. Rule 6 ([`README.md`](README.md)).

---

## Relies on

Waking up at the 병원 after death, a quarter of your cash, arsenal confiscated, wanted level reset
(§5.16) · the `respawn` event and the `ospedale` autosave (§5.20, §5.27) · the HUD messages the
awakening already prints (§5.16) · panels and the player (§5.28) · one hospital per district,
generated (§5.9).

## Would need

- **A death count in the save.** Today the game dies and forgets: the number is needed here and in
  M12, and it's an integer.
- **A panel that closes on its own** after a few seconds, or at the first key press: these four
  must never become something you skip from memory.
- **A conditional branch in M12** on the counter at zero.
