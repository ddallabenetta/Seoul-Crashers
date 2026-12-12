# Act II — 이름 · The name (M5-M8)

> Index: [`README.md`](README.md). Before: [`03-atto-1.md`](03-atto-1.md).
> After: [`05-atto-3.md`](05-atto-3.md).
>
> **The whole act is implemented.** M5, M6 and R2 (T7, §5.40, [`../storico/29-atto-ii-m5-m6-r2.md`](../storico/29-atto-ii-m5-m6-r2.md))
> with three 까치 calls and Jo after M6; M7, M8 and R3 (T8, §5.42, [`../storico/31-atto-ii-m7-m8-r3.md`](../storico/31-atto-ii-m7-m8-r3.md))
> with the other five and the clerk. **Wherever the implementation departs from the script, it's all in those two
> documents**: for the first half, Pyo not paying in cash, two ways in instead of three, the eighth and
> twentieth floors being the same; for the second, custody that happens between 20:00 and midnight, a
> chase on foot only, a blind courtyard behind a real door, and the panels of M8 (fourteen) and R3
> (five) split because the lines don't fit under a face.

**What this act does.** Act I overturned the dead man; this one overturns the living one. It turns
out that Jae-min isn't of Seo blood, that the neighbourhood's ledger has been bought, and that
**there's another man who carries his name** — legally, and for twelve years.
**Tone:** broad daylight, offices, papers, witnesses. It's the act in which the game is most
frightening without firing a shot.
**Geography:** you cross the river. Gangnam, Gimpo, 경기도, and the gangs' four yards.

---

## M5 · “The Yellow Ox's yard” — 황소의 마당

**Where / when** — Gangnam, the 황소파's yard. Early afternoon, clear.

**Trigger** — After R1. Chun-sik: the 백호파 no longer has the money for Tuesday's envelope, and
Tuesday comes round again in six days. The only one who lends to people who can't pay back is Pyo
Man-deok.

### Opening (3 panels)

**1 ·** The yard: six men, a yellow awning, a small table, a fan.
**2 ·** Pyo Man-deok sitting with a hand fan, not getting up.

> Narrator: `표만덕 · Pyo Man-deok, 66. He has lent money in Gangnam for thirty-four years.`
> `황소파, the Yellow Ox: it's loan sharking.`
>
> Pyo: “The dog that comes back to the village barks with the wrong accent.”
> Jae-min: “That's not how the proverb goes.”
> Pyo: *(pleased)* “No. But you know that, and that's something already.”
> *(note)* He gets them wrong on purpose. It's how he counts who's really listening.

**3 ·** Close-up of the table: two glasses, and Pyo filling only one.

### Playthrough

1. **The price.** Pyo doesn't lend money — lending money to the 백호파 today means losing it. He
   lends **an extension**: he holds the neighbourhood's debts, which are his, still for a month.

   > Pyo: “I won't give you money, I'd never see it again. I'll give you a month in which nobody
   > comes knocking. A month, in here, is the most expensive thing there is.”
   > Jae-min: “And in exchange?”
   > Pyo: “Three yards. They were mine until last year. Now the 철마파 work there, the ones who
   > strip cars, and I let them take them while I was looking the other way.”

2. **Three yards, three ways.** Each can be taken in a different way and the game doesn't say
   which is right:
   - **go in shooting** (quick, raises the wanted level, the gang hates you afterwards);
   - **buy off** the yard boss: it costs half the cash Jae-min has on him, and nobody dies;
   - **take their work away**: steal the three cars they were stripping and resell them at the
     전당포 (slow, fun, and the 철마파 leave by themselves).

   It's the mission in which **the territory changes owner**, and from here on it stays with
   whoever took it: the engine has been able to do this since §5.31, save and effect on the
   stall included.
3. **Back to Pyo**, who pays. And while counting, he slips:

   > Pyo: “Here you are, son of Man-gi.” *(half a second)* “…of Dong-hyeok. Son of Dong-hyeok.”
   > Jae-min: “Who's Man-gi?”
   > Pyo: “Someone who ran things here before me. Died before you were born.” *(closes the fan)*
   > “Almost before.”
   > *(note)* He corrected himself on the name. Not on the date.

   *(The player has already seen that name: it's engraved on the back of his watch, in M2. The
   script doesn't remind him — it has Pyo say it twice, which is the same thing done on stage.)*

4. **On leaving the yard**, a 황소파 boy waves at him:

   > Boy: “See you Thursday as usual, hyung!”
   > Jae-min: “…Thursday.”
   > *(note)* *Hyung* is “older brother”, and you say it to someone you see often. Jae-min has
   > never seen this boy.

   *(The third and last “but I saw you yesterday”. From here on the player has three clues and no
   explanation, which is the act's peak of tension.)*

**Failure** — A lost yard can be retried. Losing all three in a row raises Pyo's price, it doesn't
end the mission.

### Close (2 panels)

**4 ·** The 황소파's yard in the evening, with the signs lit and people eating.
**5 ·** Pyo alone, looking at a small photo kept inside the fan. In the photo: a man of about
thirty holding a baby.

> Narrator: `The man in the photo has no scars. He isn't Seo Dong-hyeok.`

**Relies on** — yards and gangs (§5.12, §5.26) · **persistent ownership of a yard** (§5.31:
`turfs.claim` and the `turfClaimed` event, with the first two of the three ways already playable
in the city) · gang wars (§5.26) · stealing vehicles and reselling them at the 전당포 (§5.8) ·
wanted level (§5.5).
**Would need** — only the third way, which is a composition of things that exist: the three cars to
steal and resell until the 철마파 leave, and a `claim` at the end.

---

## M6 · “Who signed for you” — 누가 네 이름을 썼나

**Where / when** — Gangnam, the 한성개발 tower, eighth and twentieth floors. **Office hours,
`14:00`**: it's the only mission that can only be done by day, and for the right reason — at night
the building is empty and there's no point getting in.

**Trigger** — Ha-eun. The first time she looks for him: she leaves a note on the windscreen with
only a floor and a time written on it.

### Opening (3 panels)

**1 ·** The tower's lobby seen from the street: glass, marble, a real tree inside.
**2 ·** Ha-eun in plain clothes, sitting in the lobby café, photographing the ceiling.

> Ha-eun: “Seventeen years of investigations. Do you know where they end up?”
> Jae-min: “In the files.”
> Ha-eun: “In 한성개발's files. To question people I first need to know who lives where, who owns
> what, who owes whom. When I'm done, they buy the appraisal and take away my work already
> finished.” *(photographs the same ceiling again)* “I've surveyed half of Seoul for the people
> who are going to knock it down. I'm their surveyor.”

**3 ·** A site plan of Hongdae open on the table. Bottom right, the initial of whoever drew it up.

> Narrator: `At the bottom of the site plan, a single initial: 윤 · Yoon. Hers.`

### Playthrough

1. **Getting in.** Three ways, and the choice matters because **it changes who sees you**: through
   the main door wearing a suit bought at the 옷가게; through M3's underground car park; from the
   roof, coming over from the building next door.
2. **Eighth floor, contracts archive.** Consult the files. Here the game slows down and becomes
   reading: seven documents to open, three of them useless.
   - **The appraisal of Myeongdong market** — the one that closed the stall in M1 — signed by a
     manager and countersigned by a private individual: `서재민`.

     > Narrator: `The private individual's countersignature: 서재민 · Seo Jae-min. Date: eleven months ago.`
     > *(note)* Eleven months ago he was in Los Angeles.

   - **A deed of assignment of debts**: nine years ago 한성개발 bought, in one block, **all the
     debt ledgers of the 황소파** from 1988 to 2010.

     > Narrator: `Nine years ago 한성개발 bought the 황소파's debt ledgers.`
     > `Fourteen hundred accounts, from 1988 to 2010, paid in cash.`
     > *(note)* The neighbourhood's ledger wasn't stolen. It was bought, with an invoice.

   - **A photocopied page from the 황소파's old ledger**, attached as evidence. It's from 1992 and
     has three lines. The last says:

     > `구만기 · 미수금 정리 · 유아 1 · 백호 인수`
     >
     > Narrator: `Ku Man-gi · debt settled · one infant · taken over by the 백호파.`
     > `황소파 ledger, 1992. Seo Jae-min is thirty-four.`

3. **The reversal**, without a panel, in silence, while the player still has the file in hand. The
   three numbers are all on stage and nobody puts them in order for him: the name engraved on the
   watch (M2), the year of the ledger, Jae-min's age. Ku Man-gi's debt was settled with a baby a
   few months old, and that baby was “taken over” by the White Tiger. **Jae-min wasn't adopted: he
   was collected.**
4. **Twentieth floor.** The alarm goes off (not the player's fault: it's Ha-eun showing herself
   downstairs on purpose, to draw security away). The climb, the corridors, the escape through
   the glass.
5. **The wrong room.** On the twentieth, before the exit, an open door and inside a man alone, who
   takes off his glasses. **He doesn't call anyone.**

   > Narrator: `류광호 · Ryu Gwang-ho, chairman of 한성개발.`
   >
   > Ryu: “You're shorter than I imagined.”
   > Jae-min: “Have we met?”
   > Ryu: “You've been signing our papers for twelve years, Mr Seo. Always at the bottom right,
   > and without ever reading the second page.” *(puts his glasses back on)* “Take the service
   > lift. The big one has cameras, and I'd rather not have to have you looked for.”
   > *(note)* He took his glasses off for the first sentence and put them back on for the last.

   *(The *(note)* is the only place where Ryu's tic is flagged, and it isn't explained: it says what
   he did with his hands, not what it means. Whoever notices knows from M6 onwards when Ryu is lying
   without anyone ever telling them — and that's why the final scene of M12 can afford to be long.)*

**Failure** — Getting caught by security = being thrown out of the building, not death: you go back
in. Shooting inside the tower immediately raises three stars and closes the archive for the game
day (you have to come back the next day at 14:00).

### Close (3 panels)

**6 ·** Jae-min on the pavement in front of the tower, the photocopy in his hand, people walking
round him. He's the only one standing still.
**7 ·** The 1992 line, full screen, in hangul, without translation. Three seconds. *(The archive
panel has already translated it. Here it's an image, not a document.)*
**8 ·** The radio dial.

> Jae-min: “You knew.”
> 91.45: “I know what has been said out loud.”
> Jae-min: “And that I was bought — has that been said out loud?”
> 91.45: “Once. In the kitchen. The radio was on.”

**Relies on** — `사무실`-type interiors and upper floors (§5.8) · clothes at the 옷가게 (§5.8) ·
silent alarm (§5.12) · police waiting outside the door (§5.12) · opening hours (§5.11).
**Would need** — documents readable on screen; a tower you really go up; a scripted alarm distinct
from the shops' one.

---

## Link R2 · “The kitchen” — after M6

Two panels, no gameplay. **A memory, and the game doesn't say it's a memory.** M6's last line,
which has just ended, says it: the kitchen, the radio on.

**1 ·** A small kitchen, the nineties. A child sitting on the floor. A radio on the fridge,
switched on. A man with his back turned, talking on the phone.

> Narrator: `The man with his back turned has the scar on his right cheek.`
>
> The man's voice: “Man-gi's account is closed. I took the child.”
> “…No. Nobody touches him. He grows up here.”
> “…Because if he grows up here, one day he'll be worth something.”

**2 ·** The exact same panel, but without the child and without the man: just the empty kitchen,
today, with the `철거예정` seal stuck on the door.

---

## M7 · “Six hours” — 여섯 시간

**Where / when** — Seoul, a district of the player's choice. **Evening.** The objective is to get
arrested: it's the only mission in the game in which the police are a means of transport.

**Trigger** — Ha-eun: in the cells at 종로 there's **Byeon Gi-tae**, a Hanseong site foreman, held
for the collapse that killed two workers at the market. Tomorrow morning at nine the lawyers will
get him out. Ha-eun can't question him (they've taken the case away from her); Jae-min can, if he
ends up inside.

### Opening (2 panels)

**1 ·** The police station entrance at night, with its sign and the squad cars in a row.
**2 ·** Kkachi, the dial, for the last time before disappearing.

> 91.45: “I'll leave you here.”
> Jae-min: “You're not coming in?”
> 91.45: “There's no car running in there. I'm wherever a radio is on: it's not my choice.”
> Jae-min: “And if I asked you to wait for me?”
> 91.45: *(two seconds)* “Nobody has ever asked me that.”

*(Two things in five lines, and it's the only place they can be said: **where** Kkachi lives — the
rule the player has learnt by habit, now said plainly — and the first question it has no ready
answer to. The second is only felt if the first has been said.)*

### Playthrough

1. **Get taken alive.** The game asks for exactly what §5.16 already does: **one or two stars, and
   no gun in hand** — fists or a bat, but not while you're using it. It's a small, very nasty
   reversed tutorial: everything the player has learnt to avoid for eight hours, now he has to
   look for it.
2. **The cell.** Six game hours. **No radio, no music, no mission HUD.** It's the only completely
   silent part of the game, and it's long on purpose.
3. **Byeon Gi-tae** is in the next cell. He doesn't want to talk. He talks later, when he realises
   who he has in front of him — and the reason he talks is that **he thinks he's already seen him**:

   > Narrator: `변기태, 한성개발 site foreman. He's inside for the market collapse:`
   > `two workers dead. Tomorrow morning at nine the lawyers will get him out.`
   >
   > Byeon: “You were at the site. On the twenty-second of July. With the folder.”
   > Jae-min: “It wasn't me.”
   > Byeon: “It was you. You signed the report and told the lads to go down under the wall. Then
   > the wall came down and you were already in the car.”
   > Jae-min: “What car.”
   > Byeon: “A black one, with a driver. And you kept your right hand in your pocket, like this,
   > the whole time. Even while you were signing.”
   > *(note)* On the twenty-second of July Jae-min was in Los Angeles. He landed on the tenth of August.

4. **Release.** At six in the morning: bail, a fifth of his cash, arsenal confiscated (§5.16). The
   player comes out **poor and unarmed**, and it's the first time the game empties him out. The
   walk back to the car, at dawn, is part of the scene.

**Failure** — It doesn't exist: if the player dies instead of getting arrested, he wakes up at the
병원 and tries again. If he stays free too long, Ha-eun sends a message with a single line written
on it: `you've got four hours left.`

### Close (3 panels)

**3 ·** The police station courtyard at dawn, with the bag of personal effects in his hand and only
the watch inside.
**4 ·** A black car leaves through the gate, behind. In the rear window, for half a panel, **a right
hand in a pocket**.

> *(note)* The same hand as in the saloon in front of the funeral hall.

**5 ·** Nine in the morning: the news on his phone. `Detainee found dead in cell. Natural causes.`

> Narrator: `Time of death: 06:40. Seo Jae-min walked out of that gate at 06:10.`

**Relies on** — arrest, bail, confiscation of the arsenal, waking up in front of the police station
(§5.16, §5.21) · wanted level and handcuffing (§5.5, §5.16) · music that cuts out (§5.19).
**Would need** — the interior of a police station and a walkable cell (§6: “you can't enter police
stations”); a mission that asks you to **get yourself** arrested instead of avoiding it.

---

## M8 · “The face in the crowd” — 인파 속의 얼굴

**Where / when** — Myeongdong, **rush hour**, and then everywhere. Clear. It's the most crowded
mission in the game: it needs the real crowd on the pavements (§5.26).

**Trigger** — Mi-rae. Her first appearance: she texts Jae-min from a number he doesn't have in his
contacts, and she knows what he ate that day.

### Opening (4 panels)

**1 ·** The Hongdae 피시방, third floor, thirty screens on, no customers at eleven in the morning.
Mi-rae with headphones round her neck.

> Narrator: `서미래 · Seo Mi-rae, 19. She runs this 피시방 — the PC room — and does`
> `the night shift here.`
>
> Mi-rae: “You're older than the photo.”
> Jae-min: “What photo.”
> Mi-rae: “The one from the twenty-second of July. The one from last year. And the one from two
> years ago in Busan.”

**2 ·** Nine CCTV stills stuck to the wall with tape. Nine times the same bomber jacket, nine
different places, twelve years.

> Narrator: `Nine frames, nine dates.`

**3 ·** Jae-min's passport open next to three of those photos.

> Narrator: `On three of those dates he was in Los Angeles. The stamps are there.`

**4 ·** Mi-rae putting a phone in his hand.

> Mi-rae: “Today's the ninth. At two in the afternoon someone in your jacket collects an envelope
> in 명동. He does it on the ninth of every month, always has.”
> Jae-min: “Why are you helping me?”
> Mi-rae: “Because on the ninth of every month some money came to me too, always from the same
> account. Last month it didn't come. Either my father's dead, or he's stopped loving me, and I
> want to know which.”
> Jae-min: “Your father.”
> Mi-rae: “Seo Dong-hyeok. He never acknowledged me and I never asked him to.” *(puts her
> headphones back on)* “So yes: good morning, hi, I'm your sister. Go on, it's half past eleven.”

*(And that's how the player finds out he has a sister: from a practical line, in the middle of a
timetable, without music. In the first draft the word “sister” didn't appear and the discovery
stayed between the writer and himself.)*

### Playthrough

1. **Tailing in the crowd.** Myeongdong full, and in the middle a bomber jacket identical to your
   own. The game doesn't place a marker: **the player has to recognise the red stripe on the
   back**, and every so often loses it. (M3's mechanic, taken to the extreme.)
2. **The break.** The other one notices, and the chase begins: on foot through the alleys, then
   over the low roofs, then by car, then — if the player is slow — in the metro, through the
   concourse, the ticket gates and the platform you really walk through (§5.23).
3. **The police come for *him* and stay on *you*.** During the chase the player's wanted level
   rises by itself, and the police radios (which the player hears) give **his name**. It's the
   moment when the story and the wanted system become the same thing.
4. **The dead end.** It ends where these things end: a closed courtyard in Myeongdong, two men,
   nobody watching.

### Close — **the second reversal** (6 panels)

**5 ·** The two of them standing, facing each other. Same bomber jacket. Same height. One has his
right hand in his pocket.
**6 ·** The other takes it out. **There's no gun: there's a wallet.** He opens it and shows his ID
card. *(He doesn't have a name yet, here: the narrator gives him one in the next panel, and that's
where it must be said, only once.)*

> `서재민`
>
> Narrator: `Same name, same date of birth, same registration number.`

**7 ·** Close-up of the two documents, his and Jae-min's, side by side.

> Narrator: `Two ID cards. A single number, for two people.`
> `At 한성개발 they call him 둘째 · Dulchae, “the second one”. He has no name of his own.`
>
> Dulchae: “Hyung.”
> Jae-min: “Don't call me that.”
> Dulchae: “It's the only word I have of my own. The rest is yours, and I didn't ask for it.”
> *(note)* *Hyung* is “older brother”. Whoever says it is also saying which of the two is the older.

**8 ·**

> Dulchae: “They sent you to America so you wouldn't remember anything. They kept me because
> someone had to be there when a signature was needed. You're the clean name. I'm the used name.
> We're the same line on two sheets.”
> Jae-min: “Who kept you?”
> Dulchae: “The same people who send money to your sister every month. Ask her which account it
> comes from, then look at the account holder.”

**9 ·** Dulchae could shoot: they're alone, there's nobody. He doesn't. He walks away.

> Dulchae *(with his back turned, not looking round)*: “If you die, only one name is left on the
> register. And a name on its own is nobody.”

**10 ·** Jae-min alone in the courtyard. Above him, on the buildings around, four cameras. All four
pointing there.

> *(note)* Neither of them came to this courtyard by chance.

**Relies on** — the pavement crowd and gatherings (§5.26) · chases on foot and by car (§5.4, §5.5) ·
walkable metro (§5.23) · wanted level and police radio (§5.5) · 피시방 (§5.8).
**Would need** — a chase “by sight” with no marker; a second character with the player's sprite (a
colour variant is enough: sprites are generated, §5.4).

---

## Link R3 · “The nine disks” — end of Act II

Three panels. The 피시방, night, monitor light.

**1 ·** Mi-rae opens a cupboard. Inside, nine old hard disks, humming, badly connected, with a desk
fan on top keeping them cool.
**2 ·** A monitor with a waveform moving while Kkachi speaks.

> Jae-min: “Who is it?”
> Mi-rae: “It's not a who. It's thirty years of recorded stuff: intercoms, bugs, calls to the
> convenience store, family videotapes. Someone put it together and taught it to answer. I keep it
> on and every so often I explain new things to it.”
> Jae-min: “And whose voice is it?”
> Mi-rae: “The one who talked the most.”
> Jae-min: “Meaning?”
> Mi-rae: “Meaning your father. You knew that already, I reckon.”

**3 ·** The car radio's dial, `91.45`, still, with nobody saying anything for a good five seconds.

> Narrator: `End of the second act.`

*(The last two lines weren't there, and they're needed: without them, the game has just explained
**what** Kkachi is and left implicit the only thing that hurts, that is **whose voice** the player
has been listening to for eight hours. It's a fact, not a clue, and facts are said once.)*
