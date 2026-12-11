# Opening cutscene — “12년” (Twelve years)

> Index: [`README.md`](README.md) · Characters: [`01-personaggi.md`](01-personaggi.md) ·
> First mission played: [`03-atto-1.md`](03-atto-1.md) ·
> How it's built inside: [`../storico/17-pannelli-e-cutscene.md`](../storico/17-pannelli-e-cutscene.md).

What the player sees after choosing **New game** from the menu (§5.18), before getting control.
Twenty-eight panels, three black cuts, a title. **It's implemented** (`src/story/intro.js`): this
document and the code are kept aligned, and when they diverge this one rules.

## Rules for this scene

- **Every panel is a still figure**, drawn with the primitives the game already has: flat colours,
  two or three colours of the district, signs in hangul, lines of rain.
- **The characters are pixel art and their faces can be seen.** *Decided with the user, and it
  replaces the previous rule (“faces have no features, they're read from the pose”), which on
  screen produced five identical silhouettes.* Every character has a hand-drawn head — eyes,
  eyebrows, mouth, hair — plus a detail that makes them recognisable at a glance: Chun-sik's grey
  receding hairline, the taxi driver's cap and glasses, the clerk's fringe, the portrait's scar.
  **Not the crowd**: it stays a silhouette, and that's what makes Jae-min read as the only one
  standing still.
- **Two exceptions to “the face can be seen”, and they're plot points:** the reflection in the
  window (panel 3) is half dark on purpose, and **Dulchae is never seen** (panel 19) — all there
  is of him is a hand.
- **The narrator only says true and verifiable things** — times, heights, number plates, dates,
  prices — and never gets inside Jae-min's head. **He translates the hangul that carries the
  plot** (the demolition poster, the convenience store, the name on the coffin); not the
  decorative kind.
- **The game explains once.** Who Jae-min is, who the dead man is, what 한성개발 is and what's
  written on the poster are said **plainly, only once**, in the panel where they appear. They
  aren't repeated in the dialogue.
- **Clues are made visible, never explained.** The mirrored scar, the hand in the pocket, the
  clerk's “again?” and Chun-sik's present tense must be *noticed* and must not be understood.
  Where it would take eyes that are too good — the needle sliding half a mark, the thickness of
  an envelope — it's the narrator who says where to look, without saying what it means.
- **It can be skipped**, always, from the first launch, with `ESC`
  ([`08-domande-aperte.md`](08-domande-aperte.md)). Panels 11, 19 and 26 are the three clues
  planted here, and **all three come back later** (11 in M4, 19 in M7 and M8, 26 in M4 and R4):
  whoever skips reaches the same reversals through another door.
- **Nobody speaks: you read.** If a line doesn't fit in a panel you cut the line, **you don't
  shrink the body text**.
- **Under the scene plays the opening theme** (§5.19). Low, slow, without drums: there's reading
  to do on top. It only swells on the last sheet, which is the title.
- Panel 1 and the last panel of the game are **the same image with one detail changed**. See
  [`06-finali-ed-epilogo.md`](06-finali-ed-epilogo.md).

---

## Part one — the frequency (panels 1-4)

**1 · Black.** No picture. Audio only: band static, and a woman's voice counting in Korean,
slowly, like a numbers station. `공. 하나. 하나. 넷. 아홉.` The count repeats three times. On the
third, under the voice, **a dog barking in the distance** can be heard for an instant — the same
dog will come back in panel 27.

> Narrator: `No picture. A radio is on, and a voice is counting in Korean:`
> `zero, one, one, four, nine.`
>
> Voice on the radio: “…four. Nine. Don't touch the dial.”

*(The voice doesn't have a name yet and mustn't have one: it will get one in panel 26.)*

**2 · Black, white text.** Three lines, left-aligned:

> Twelve years ago a man sold a neighbourhood that wasn't his.
> They gave him twelve years.
> On Tuesday his time ran out.

**3 · The window.** Inside a plane, at night, from the window seat. Outside: the **서해**, black,
and a single orange line on the horizon. On the glass, the reflection of Jae-min's face: half
dark, eyes lowered. It's the first time he's seen, and it's right that he should be seen like this.

> Narrator: `06:41 · 12,000 metres above the Yellow Sea.`
> `Flight from Los Angeles. Landing in an hour.`

**4 · The same shot, below.** The wing, and under the wing Seoul beginning: the grid of lights,
the black cut of the **한강** in the middle. On the river, three lit bridges.

> Narrator: `Seoul. Twenty-three million people, three bridges.`
> `Seo Jae-min was born here. He has been gone for twelve years.`

*(Here the game says for the first time **who we're looking at**. Panel 4 is also the game's map
seen from 12,000 metres: whoever comes back to it at the end will recognise the cut of the river.)*

---

## Part two — the arrival (panels 5-10)

**5 · 김포공항, arrivals.** Silhouettes queuing in front of a baggage carousel. Sign:
`김포국제공항`. Jae-min is in front, large, and **the only one standing still** while everyone
moves: from here to the end of the scene he's always the only one standing still, and that's how
you recognise him.

> Narrator: `Gimpo Airport, 08:10. Nobody has come to pick him up.`

**6 · The phone.** Close-up of a hand and a screen. A single message, in Korean, from three days
earlier: `삼촌 — 장례식장. 홍대. 오면 알아본다.`

> Uncle: “The wake is in Hongdae. If you come, they'll know who you are.”
> *(note)* Three days ago, and nothing else: nothing before it, nothing after. He has four names in his contacts.

**7 · Taxi, rain.** The window at the top, with the expressway outside, the warehouses of 김포 and
the rice paddies. Below, the two of them talking, shown from the chest up: the taxi driver on the
left, Jae-min on the right. On the dashboard, the radio dial.

> Taxi driver: “How long have you been away?”
> Jae-min: “Twelve years.”
> Taxi driver: “Then you won't recognise a thing.”
> Jae-min: “I recognise the smell.”

**8 · The dial.** Close-up of the taxi's radio. The needle slides and stops **between the two
marks**. Static. A syllable, swallowed.

> Narrator: `The needle slides and stops between 91.4 and 91.5. Between two marks.`
>
> Taxi driver: “It's been doing that for years. It's broken.”
> *(note)* He doesn't turn to look.

*(First appearance of the frequency. Nobody names it — but the narrator says where to look,
because nobody would see half a mark on a dial a third of a panel wide.)*

**9 · The entrance to Hongdae.** The taxi slipping between the signs. Pink neon, walls with
murals, cables in the sky. It's raining hard. On the wall to the right, a large poster, new,
badly stuck on.

> Narrator: `홍대, Hongdae. It has been raining for three days.`
> `A new poster on the wall: 철거예정 — scheduled for demolition.`

**10 · The poster, closer.** Under the two words, a date.

> Narrator: `한성개발 · Hanseong Development.`
> `Demolition scheduled: 21 September. Six weeks from now.`

*(It's the enemy's name, and it's the only time in the whole opening it's written in Latin script.)*

---

## Part three — the funeral (panels 11-19)

**11 · 장례식장.** The funeral hall. White chrysanthemums in two rows, the **large** portrait in
the middle with the black ribbon, white envelopes on the side table. A dozen silhouettes kneeling
in front, in shadow.

**The portrait:** a man in his fifties, dark jacket, and **a scar on the cheek that the viewer sees
on the right**.

> Narrator: `서동혁 · Seo Dong-hyeok. 1968-2026.`
> `His father. An accident at work, pier 7, Incheon port.`

*(It's the game's first clue, and the portrait is a quarter of a panel wide on purpose. In the
photo the scar is on the viewer's right: **the print is mirrored**. In all seven memory panels,
across all three acts, it's on the other side. No character notices before M4. That the dead man
is **his father** is said here, plainly: in the first draft the word didn't appear anywhere in the
scene.)*

**12 · The envelopes.** Close-up of the offerings table. Three envelopes. One has `한성개발`
written on it. It's **the thickest**, and you can tell from the thickness of its side.

> Narrator: `Condolence envelopes. Three of them.`
> `The thickest is from 한성개발.`

**13 · Chun-sik.** A big man in a black jacket getting up from the floor with effort and opening
his arms, **laughing**. It's the only smiling face in the whole scene. Behind him, six men of the
백호파 who don't get up.

> Chun-sik, the uncle: “Boy. Boy. Look at you. Are you eating?”
> Jae-min: “Uncle.”
> Chun-sik: “Your father always says the food in America is bad.”
> *(note)* Says. Present tense. Nobody corrects him.

*(The note doesn't explain the clue: it makes it **noticeable**. Without it, a present-tense verb
in the middle of a line reads like a typo, and that's exactly what was happening.)*

**14 · The back of the hall.** The two of them standing on either side of a tea trolley, facing
each other. The others' silhouettes stay on the other side. Here the scene has only two colours.

> Jae-min: “How did it happen?”
> Chun-sik: “A container, at pier 7. Nobody's there at night.”
> Jae-min: “Then what was he doing at pier 7, at night?”
> *(note)* Chun-sik doesn't answer. He pours the tea.

*(It's the only panel in which Chun-sik has his eyes lowered and his mouth closed. When he stops
talking it means something is about to happen — [`01-personaggi.md`](01-personaggi.md).)*

**15 · The tea.** Close-up: three cups, all full.

> Narrator: `Three cups. There are two of them at the table.`
> *(note)* Chun-sik notices halfway through. He doesn't take the third away.

**16 · The parcel.** Chun-sik holds out a 편의점 plastic bag with something dark inside.

> Chun-sik: “Take it. It was your father's. It hasn't fit me for twenty years.”

**17 · The bomber jacket.** On the table, opened out: black, the red stripe down the back, the
white tiger's claw marks. The collar is worn in one spot only, on the right.

> Narrator: `On the back, the white tiger's claw marks:`
> `the sign of the 백호파, his father's gang.`
>
> Chun-sik: “Don't wear it in Gangnam.”
> Jae-min: “Why?”
> Chun-sik: “Because in Gangnam they know what it is.”

*(Without the narrator's line the exchange makes no sense: it's an ordinary jacket, and you can't
see why they'd recognise it in Gangnam.)*

**18 · Outside, under the canopy.** Heavy rain. Three black sedans double-parked, engines running,
wipers going.

> Narrator: `Outside the funeral hall, double-parked.`
> `Three black sedans, engines running. Nobody gets out.`

**19 · The window.** One of the rear windows rolls down ten centimetres. Inside, darkness. No face
can be seen: what can be seen is **a right hand that stays in a pocket** and a left one holding a
folder with the `한성개발` letterhead.

> Narrator: `A window rolls down ten centimetres. No face can be seen inside.`
> *(note)* One hand holds a 한성개발 folder. The other stays in a pocket. The window goes back up, and the three cars pull away together.

*(Second clue. It's Dulchae, and he's the only character in the opening who **doesn't** have a
drawn face: the player will see him again, with the same hand in his pocket, in M8.)*

---

## Part four — the night (panels 20-26)

**20 · Black.** One full second. It advances by itself.

**21 · The alley.** Jae-min wearing the bomber jacket, **from behind**, in a Hongdae alley. The
signs are reflected in the water. At the end of the alley, the only lit sign.

> Narrator: `01:12. An alley in Hongdae, wearing the bomber jacket.`
> `The only lit sign belongs to the 편의점, the convenience store.`

*(From behind on purpose: what you look at is the jacket. 편의점 is translated here, only once,
and from here on it's a word the player knows.)*

**22 · The 편의점.** Inside, green light. The clerk, a student, looks up from his phone, looks at
the bomber jacket, and stiffens **a moment too long**. Jae-min from behind in the foreground: the
scene is the clerk's face.

> Clerk: “…again?”
> Jae-min: “Sorry, what?”
> Clerk: *(back to his phone)* “Nothing. Sorry. That's eighteen hundred.”
> *(note)* He said “again” to a man who got off a plane this morning.

*(Third clue, and the lightest: someone has already seen him. Yesterday.)*

**23 · Outside the 편의점.** Sitting on the kerb under the canopy, the bag beside him, he eats. On
the wall opposite, another `철거예정` poster.

> Narrator: `He eats sitting on the kerb. A squad car goes by, slows down, doesn't stop.`

**24 · The car.** An old saloon parked crooked, covered in dust. Number plate: `서울 12 나 3104`.

> Narrator: `His father's car, parked for months.`
> `The keys were in the bag. The road tax ran out eleven months ago.`

**25 · Inside the car.** Dashboard. Key turned. The instrument panel lights up, and the radio
with it.

> Narrator: `Key turned. The dashboard lights up, and the radio with it: 91.3.`
> `Then the needle moves half a mark. Nobody touches it.`

**26 · The dial, full screen.**

> `91.45`
>
> 91.45: “Seo Jae-min. You've been in Korea for eighteen hours and forty minutes.”
> Jae-min: “Who is this?”
> 91.45: “Did I say anything wrong? No. Then that's not the question.”
> Jae-min: “…Who is this.”
> 91.45: “Someone who read the autopsy report.
> The man in the coffin is one metre seventy-one. Your father was one metre eighty-three.”

*(The revelation must be understood **here**, not in M4: “the autopsy report” says where the
number comes from, and the two numbers side by side say the rest without explaining it. Kkachi's
lines don't carry a name in front but **the frequency**: it's the main clue to the seventh twist,
and without a voice it had to become a typographical fact.)*

---

## Part five — the title (panels 27-28)

**27 · Outside, the car standing in the alley, seen from a distance.** It's still raining. The
headlights are on. It doesn't move. At the end of the alley, a wet dog crosses and disappears —
**the same dog as in panel 1**.

> Narrator: `The frequency drops out. A song from 1994 comes back on 91.3.`
> `The headlights are on. The car doesn't move.`

**28 · The title.** Over the outline of Seoul at dawn, with Namsan on the left and Gangnam's
cranes on the right. It's the only panel in which the music swells.

> **SEOUL CRASHERS**
> *백호 없는 산 — the mountain without a tiger*

---

## The handover

Cut. It opens on the real game: **same car, same Hongdae alley, the next morning, `08:24`** — the
time the game already starts at today. Jae-min has slept in the car. The rain has stopped, the
tarmac is still wet, and his father's car is parked right there in front.

The first command the player can give is **turning on the radio**. If they do it within the first
minute, Kkachi says a single line:

> 91.45: “Good. Now let's put things in order. Drive.”

If they don't, the same line comes the first time they get into the car. If the player gets out,
walks and doesn't drive, **Kkachi doesn't speak** — and that's how the game teaches, without
writing it anywhere, that that voice lives in the engine.

From here **M1 · “Someone else's coat”** begins.

---

## Relies on

Start menu and “New game” (§5.18, §5.21) · game clock and start time `08:24` (§5.11) · rain and
wet tarmac (§5.11) · car radio with the `R` dial (§5.14) · music theme and stings (§5.19) · the
districts' signs and neon (§5.8) · squad cars and sirens (§5.5) · panels, pixel art and player
(§5.28).

## Still needs

- **A fake radio station at `91.45`** that isn't in the list of real stations and doesn't depend
  on the network. It's **stage D**: until it exists, Kkachi's handover line is an `hud.toast`, and
  it's the only point of the opening that stage will have to touch.
- **The scene's sound direction** — the band static, the counting voice, the dog, the distant
  siren. The music is there (§5.28); these are effects, and it's best to do them with stage D,
  where the timbre of Kkachi's static is born.
