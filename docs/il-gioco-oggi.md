# The game today, system by system

> General index and reference map: [HANDOFF.md](../HANDOFF.md). This used to be §1 of HANDOFF, which
> grew by a paragraph at every stage: it has lived here since the §5.45 reorganization. **You don't need
> to read it to work**; it's for whoever wants to know what the game looks like on screen before touching
> it, and for whoever closes a stage and adds their paragraph, in the order things are met while playing.

**Seoul has a time of day and weather.** The clock always runs (24 real minutes = 24 hours, even inside a
shop), the light changes with the hour, the sky goes from clear to storm and back, and venues have opening
hours. It isn't decoration: at night the police see less far, in the rain braking is worse, and at three in
the morning the only lit sign is the 편의점's.

**Seoul can be heard, and synthesis is still the base.** Gunshots, engines, sirens, rotors, rain, thunder,
screams, tills opening and menus scrolling are born from oscillators and two noise buffers generated at boot
(§5.13) — and since §5.21 so is **the reverb tail**, which is a file by definition. The same constraint as the
graphics applies, with the same advantage: a weapon's timbre is five numbers in a table, and the rain sounds
muffled inside a shop without a second rain sound existing. There are four spaces (open, street, alley,
room) and which one is decided by **how many sides the walls come from**, not how many there are; a distant
shot isn't a quiet shot but a shot *without the crack*; passers-by have four voice timbres. Audio starts **on
the first click or key press** — a browser rule, not a choice — and `F4` mutes.

**Vehicles sound from real recordings** (audio rework, stage A1). Each vehicle has its family's engine —
city car, V8 sports car, diesel, scooter, speedboat, plane — made of two recordings, at idle and at high
revs, that cross-fade and speed up with the rev counter; the throttle opens the sound, releasing it closes
it. The three nearest cars each have their own engine, which moves from one ear to the other and drops in
pitch as it passes you; the rest of the traffic is a hum. Sirens (a wail from afar, a yelp up close), rotor,
skids, bumper and bodywork impacts, glass, car horns and bus horns, doors: all recorded. The mp3s live in
`assets/audio/`, and if one is missing — or with `?procedurale` — the old synthesized sound comes back.

**The ambience is recorded too** (stage A2). The centre by day is a murmur of voices and footsteps, by night a
hum of neon and distant traffic; in the countryside birds by day and crickets and frogs by night, and the
switch follows the street lamps. Rain on the tarmac outside and on the glass inside, near, middle and far
thunder, wind, surf. Every venue has its own background: fridges in the 편의점, kitchen and chatter in
restaurants, the 노래방 through the wall, keyboards in the 피시방.

**And the weapons** (stage A3): every firearm has its own recorded shot, which from far away becomes a rumble
between the buildings; the minigun roars continuously once the barrels have spun up. Fists, bat and katana
each have their own impact, explosions are short (mine, grenade) or long with debris (car), the molotov
shatters and catches fire, and the fire crackles.

**And in the car there's the radio, with real Korean stations** (§5.14): `R` turns it on and changes station,
`Shift+R` turns it off, and in open 편의점 you hear it quietly in the background. It's **the only thing in the
game that talks to the network**, and it doesn't until you press `R` — and since §5.32 not even then, because
the first mark is 까치 and that isn't a stream. When there's no network the game behaves exactly as before,
and now the radio doesn't even switch off: one station remains.

**The game saves, and now the police take you alive.** Three slots in `localStorage` from the pause menu
(§5.15) plus **an automatic one with three generations** (§5.20, §5.21): inside is only what Seoul can't
rebuild by itself, i.e. 0.7 kB — the city is born from a fixed seed and the traffic is streamed. And if you
have your fists instead of a gun, or you're nearly down, the police cuff you instead of shooting you (§5.16):
six hours in a cell, bail, and they keep the arsenal. With a bat you can be cuffed, but **not while you're
using it** (§5.21).

**The game starts from a menu, and has music of its own.** The title sits over a Seoul that's really running
— traffic, pedestrians, lights — with "Continue" at the top if there's something to resume (§5.18), the
controls and the volumes. The music is synthesized like everything else and plays at **only two moments**:
the theme on the menu and the chase when they're on your tail (§5.19). On the street nothing plays, because
the street already has Seoul, and in the car there's the radio — which always wins. From the pause menu you
can go back to the title, and from there you really start over (§5.21).

**The world is a single map, as wide as Korea** (§5.25): 16,800×24,000 px containing the three cities
generated as before — Seoul at the top left, Busan on the south-east coast, Jeju offshore — plus the corridor's
countryside and the sea that separates them. **You can drive to Busan**, on the Gyeongbu expressway, which is
made of real graph edges: civilian traffic and squad cars use it. **Not to Jeju**: no road node reaches it,
you go by sea or by air. Every station has a solid stairway on the pavement, and you cross the concourse, the
turnstiles and the platform on foot; the intercity line is now a convenience, not the only way. Traffic and
pedestrians are still streamed.

**Between the cities there's a country** (§5.52): the countryside has its biomes — rice paddies and
greenhouses in Honam, orchards around Andong, pine forests and ridges on the Taebaek, the tidal flats along
the west coast, Boseong's tea terraces — and ten villages: Wonju, Gangneung, Daejeon and Jeonju are towns
with shops and junctions with traffic lights; Pyeongchang, Icheon, Cheonan, Andong, Buan and Boseong are
villages of low houses with vegetable gardens, some of them hanok. Seventeen winding provincial roads link
them, leaving from four of Seoul's dead ends and joining the Gyeongbu at four points (Cheonan, Icheon,
Daejeon, Andong): you leave Seoul through the fields and rejoin the expressway further on, or you climb to
the Daegwallyeong pass and come down to the East Sea at Gangneung.

**And one road passes over another** (§5.53). Route 1, from Cheonan to Jeonju, crosses over the Gyeongbu on
an overpass: you climb up the ramp, on top you drive between the parapets while lorries and coaches pass
underneath, and the cars on the two levels don't touch. At the sides the ramp is an embankment, under the
bridge there are the abutments; on foot you climb up just as you do by car. From above you can shoot whoever
passes below.

**And Korea has events, not just things** (§5.26). At the airport planes take off and land, someone sails the
river, in the fields people work until evening and then go home, on the pavements groups form where one
person talks at a time — and now and then someone robs a shopfront or takes their gang into another gang's
yard, with the squad car arriving to spoil everyone's party. A single module (`entities/life.js`) and **no
new entities**: a pilot is a vehicle with an `ai.mode`, a robber is a pedestrian with the `errand` state. The
hunt for *you* is still another file.

**And the engine is ready for the campaign** (§5.27), which is the only stage in this project where nothing
new can be seen. World events go through a **bus** (`game.on/emit`) instead of eight callbacks with a single
listener, so the hundred triggers of the twelve missions don't become a hundred `if`s in `main.js`; the
game's modes live in a **table** instead of ten booleans, and `game.paused` is derived; the **save is
migrated** instead of being rejected, which means adding a state no longer wipes anyone's game; and a
character can finally **stay in one place** (`entities/actors.js`) without streaming taking them away or
bringing them back to life.

**And the campaign has begun** (§5.28). "New game" leads into "12년": twenty-eight pixel-art panels, five
characters drawn cell by cell with four expressions each, a theme of its own, and `ESC` always skipping. The
three clues it plants all come back later, which is why skipping it costs nothing.

**And now you can play** (§5.29). As soon as the engine is on, **M1** starts: one blip at a time and the
Tuesday protection money to collect from three places, one of which has its shutter sealed by an appraisal.
Then **M2**, three expired pledges on foot and Jo Ok-bun, blind for nine years, who keeps the neighbourhood's
ledger in her head. A mission is a **row of phases**: dying doesn't take you back to the start but puts you
back where you were, panels are never shown again, and the save remembers where the story is in a hundred and
twenty-two bytes. Dialogue doesn't cover the screen: the city stays there underneath, frozen. And at the
**병원 "성심"** the director has a different line every time you wake up — four of them are a panel, from the
tenth onwards he says the number, and that number is the same one M12 will print on the invoices.

**And a yard can become yours** (§5.31). A territory is no longer generation data: you take it by clearing it
out and staying inside for six seconds, you buy it at its gang's stall, and you lose it in a war the same way
you took it. What changes isn't just the tag on the ground — **the stall changes trade along with the owner**
(taking the 황소파's fence means one more gun shop and one fence fewer) and the yard puts aside an envelope to
be collected in person. It's the first piece of **city** that goes into the save, and it goes in with 92
bytes.

**And someone talks to you, if you look for them** (§5.32). On the `91.45` there's 까치: the eight calls of
Act I, twelve lines for getting into the car, and the story beats that used to be messages in a corner. **If
you don't turn on the radio you never hear a word** — no warning, no exclamation mark, and that's the rule,
not an oversight. Kkachi only exists with the engine on, falls silent when they're on your tail, and an
interrupted call is a call lost forever: twenty out of twenty-four is one of the three conditions of the
hidden ending, so the count lives in the save. Her lines don't carry a name but the frequency dial, and
underneath there's the static — which is all she has instead of a voice.

**And the first act is over** (§5.33). At four in the morning, in front of an Itaewon 편의점 in the rain, an
envelope passes from a 백호파 van to a black sedan that drives down into a Gangnam car park: the 백호파 doesn't
collect from 한성개발, **it pays them**, and has for twelve years. At pier 7 a coroner hands over two sheets of
paper and dies badly in the middle of a gunfight, without the game giving him a panel; from the boat, at dawn,
you read `신장 171 cm`. Seo Dong-hyeok isn't in the coffin — and the next day Chun-sik talks about his father
**in the present tense**, and doesn't correct himself. The act brings in the two mechanics that return in M6
and M9: **tailing** (too far and you lose them, too close and they see you) and **the object carried by hand**,
which stays on the ground where you were when you die. And when Kkachi says "turn it down", the game turns
down **the real knob** and doesn't turn it back up.

**And the name has been said** (§5.40). An old loan shark lends *a month in which nobody knocks* in exchange
for three yards — taken by shooting, by buying, or by driving off the three cars the 철마파 was stripping and
selling them — and gets Jae-min's name wrong by half a second. Then the 한성개발 tower at 14:00, through the
door in a suit or behind a sedan you tail: seven files, and in one of them a line from 1992 that the game
**doesn't comment on**, just three seconds of silence. R2 is the same kitchen twice, once with the radio on.
Jo, afterwards, puts the engraved lighter on the counter.

**And Act II is closed** (§5.42). To get Byeon, the site foreman inside for the collapse, to tell you what he
knows, **you have to get arrested**: the game asks for what it has taught you to avoid, and the cell is a place
you can walk in — two cells, solid bars, no radio and no mission box, the clock stopped. Then there's a
sister writing from an unknown number, and a bomber jacket identical to yours in the Myeongdong crowd, tailed
**on foot**, recognizing the red stripe on the back among four in black who don't have it, which only stops in
a blind yard behind the door of a 분식: four cameras, and the same face. R3 is 까치's nine records and her
voice. All eight calls of the act are there, and the clerk says "Ah, you're the other one".

**And now you know where to go** (§5.30). The mission target is a diamond with a halo on both maps, with its
name on the full map and, when it leaves the minimap's crop, a pointer on the edge looking at it with the
distance left. Underneath runs **the road to take**: an A* on the road graph, a dashed line flowing towards
the target, recalculated twice a second while driving and never while standing still. Where the roads don't
reach — Jeju — a straight line remains, and the map says so.

**And Act III has begun** (§5.43). At dawn on the Gyeongbu Chun-sik gets into the car and talks for four
hundred kilometres, in low fog, with a 한성개발 convoy in the middle: at two hundred an hour, without a panel and
without music, he says it was he who handed Dong-hyeok over, because Dong-hyeok had asked him to. In Busan Nam
Ji-uk only wants tonight's cargo to arrive, Ko Eun-bi will say it in Seoul at six, and the boat race passes
under the 광안대교 with two patrol boats that now circle around the coast instead of ramming into a pier. On
the concrete of the dock there are nine objects, and 까치 corrects herself for the first time.

**And the police arrive, and your yard defends you** (§5.44). From far away a squad car follows an A* that
prefers wide streets, and up close it drives by sight as always: in front of the Han and Busan's bays it no
longer gets stuck staring at you. The guards of a yard you've taken follow you in a fan, return fire on
whoever shoots at you, and leave the police alone until they have you in their sights.

**And in Busan, at night, someone is waiting** (§5.46). The 부산항 ferry terminal has a waiting room with three
rows of orange chairs and a lit vending machine. Between half past two and ten past four, after the M10 pier,
a man wearing your same bomber jacket sits in the middle row: whoever sits down three seats away sees four
panels, and then sees him get up and walk out. Nobody flags him, and nothing stops you from shooting him. The
same goes for the blind yard of M8, where he now walks off in front of you, and the game silently remembers
whether you let him go. At the 당구장 Chun-sik orders two 짜장면 before the Gyeongbu and one after. On the
`91.45` there's the Gyeongbu driven alone and the first time in Busan, where 까치 corrects herself the other
way round: "Says".

**And the story ends** (§5.57). At Ryu's desk there are three things and a minute to choose: burn the
ledger, broadcast it, or (only if you listened to twenty of 까치's calls, kept the brass lighter and never
killed Dulchae) erase a single line. Wait too long and Ryu says “As I thought.” Each choice has its panels;
then the credits roll over the living city, the camera drifting from Hongdae to Gangnam to a synthesized
1994 song, with how many gangs are left, how many people died, how many times Jae-min woke up in hospital,
and the calls he didn't answer. After 2세대 and eleven seconds of black, it is half past seven in the morning
and you are on foot in front of the pawnshop, free to drive; the ending is in the save.

**And the act goes as far as the tower** (§5.56). At ten past four the ferry leaves Busan with your car in
the hold; on the dial there's only static, and three hours later Jeju is out of the bow. The island has no
enemies and no stars: a care home in 서귀포, room 5, an old man who asks whether it has rained, a clipboard of
signatures and a cassette. The ferry back brings the radio back, and from then on the pause menu has a fourth
autosave dated twelve years ago that won't load. In Seoul it's the night of the cranes: Hongdae is fenced
off, three gangs stand at the barricade with you, and three points of the street must hold under five stars
while 한성개발's men come from the east; every time you fall, two of them are gone. Then the tower in Gangnam,
Ryu on the top floor with two glasses poured, and the three things on his desk. On the map, the districts
Hanseong has already appraised turn grey, one more after each mission, and 까치 has six more calls.

**And Seoul's monuments can be recognised** (§5.54). N Seoul Tower, Lotte World Tower, 경복궁, the DDP,
COEX and City Hall are stacks of volumes with their own details: the palace with its walls, 광화문, the
throne hall on two terraces and 경회루 on the pond; the tower on the top of Namsan, with a shaft that changes
colour at night. Metro entrances sit on the pavement parallel to the kerb, near the stop's junction, with a
glass canopy, a band in the line's colour and an upright post with the line's dot; coming out of the metro
you appear in front of the stairs.

**And the map can be read** (§5.55). The minimap and the full map are drawn in tiles from the city itself: up
close you see the buildings one by one, the pavements, the trees and the centre lines of the avenues; with the
wheel you zoom out to all of Korea, with Seoul, Busan, Jeju and the countryside villages. The full map opens
on the neighbourhood you're in, with a legend and a scale bar. With the right button (or a long press) you
place up to five numbered waypoints: the active one takes the mission's place in the navigator, shows on the
minimap with the pointer on the edge, and disappears when you get there. In the car the minimap widens with
speed, and below it there's Jae-min's face from the cutscenes.
