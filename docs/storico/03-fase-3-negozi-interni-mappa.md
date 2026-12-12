# Phase 3 — shops, interiors and the map

> §5.8–5.9 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.8 Phase 3, first stage — shops and interiors

Twelve types of business, 139 shop fronts and 369 premises over several floors across Seoul, a cash economy and
four ways to spend it. The design choices made here — changing them is cheap, and every place is pointed out:

- **Inside, the city stops.** Traffic, pedestrians, police, wanted level and pickups don't run while you're in a
  shop (`main.update`, branch `if (!this.indoors)`). It costs zero CPU and answers once and for all “what happens
  outside while I'm shopping”: nothing. The wanted level stays **frozen**, so the door isn't a hiding place —
  that's what the garage is for, and it costs money. The alternative (a world that carries on) would mean
  officers really waiting for you outside: it's the first candidate if you want to expand.
- **The police don't come in.** A chase inside a 편의점 would mean bringing pathfinding, streaming and squad cars
  into a 300 px space. You leave exactly as you came in, stars included.
- **The interior remembers** (`shops.cache`, key = the shop's id). An emptied till stays empty, a clerk knocked
  down stays on the floor. It's created on the first visit, not during generation: 139 shops × up to 4 floors
  would be 369 floor plans built at boot for nothing.
- **Interiors aren't to scale** (footprint × 1.8, limited to 300–470 × 260–390 px). A Hongdae shop is 70 px wide
  on the plan and the player is 18 px wide: inside you couldn't turn round. It's the same lie every game with
  interiors tells.
- **Buying is `E`, robbing is `F`.** They're the same distance from the same counter: with a single key you'd end
  up robbing a shop when you wanted to buy bullets.
- **Robbing needs a weapon in hand** — or a clerk already on the floor. The clerk at the 총포상, 술집 and 당구장
  is armed and returns fire: a robbery is a choice, not a button. It's worth `rob: 22` of heat (one star; a body
  is worth two).
- **Weapon prices live in `WEAPONS`** (`price`, `ammoPrice`): the weapons table is the single source of truth,
  and the pawnshop buys back at 45% of the same number.
- **Money runs out.** You start with ₩60,000 — enough to eat and for a box of ammunition, **not** for a shotgun.
  Tills yield ₩20,000–90,000, the clinic takes a quarter of your cash at every death, the garage costs 30,000
  and a change of clothes 40,000.
- **The garage (도색) clears the wanted level**, repairs and repaints: one per district, with the bay **on the
  street** in front of a roller shutter. Inner yards would be the right place but in the whole of Seoul there are
  eleven and only four wide enough for a car.
- **A change of clothes removes one star** and changes the colour of the bomber jacket (`HERO_OUTFITS`, five
  garments; the red stripe and the tiger stay, or the player would stop recognising himself).
- **The hospital has become a place you can enter**: `placeShops` promotes to `clinic` the building nearest the
  point `city.hospitals` already had, and moves the blip (and the wake-up after death) to the door.
- **Shop fronts don't consume the city's rng.** `placeShops`/`placeGarages` run after generation with their own
  `new Rng`: `buildings 424` and friends stay identical.
- **Explosives work inside too** (they bounce off partitions, the shock wave catches the people on the floor) but
  **don't go through the door**: `projectiles.clear()` at every crossing. A grenade in a 300 px room also hits
  whoever threw it full on, and rightly so.

What's in a shop, by type: 총포상 gun shop · 전당포 pawnshop (buys and sells) · 편의점 convenience store · 약국
pharmacy · 분식 and 술집 for food · 옷가게 clothes · 병원 hospital · 피시방, 노래방, 당구장, 사무실, 주택 only to
explore (but with a till). Six shared floor plans — `counter`, `market`, `eatery`, `desks`, `rooms`, `hall` — are
enough to make them all look different because they change palette, furniture and people.

### 5.9 Phase 3, second stage — the map takes shape

The world goes from 4200×4200 to **5400×5400**, but the city stays as big as before: what's added around it is the
sea, the airport, the port and the countryside. Measured by sampling the map: road drops from 43% to 30% of the
surface, water rises from 8% to 18%, and urban blocks stay at 3.9 M px² against 4.3 M before. **Seoul hasn't
shrunk: it has stopped filling the rectangle.**

The design choices made here — changing them is cheap, and every place is pointed out:

- **The map stays square, the city doesn't.** Discarded alternative: a rectangular world. It would have been more
  faithful to the real Seoul, but the minimap, the full map and the texture all assume a square world
  (`MAP_SIZE / city.w` used for both axes), and rewriting them cost more than it gave back. The shape comes from
  the content: `URBAN_BLOBS`, the sea to the west, the high ground to the north-east. If one day a rectangular
  world is really needed, there are three places to touch — `buildMapTexture`, `MapView.drawPanel`,
  `Hud.drawMinimap`.
- **Two new districts**, Gimpo 김포 (airport and rice paddies: in Gimpo the two really do meet) and Gyeonggi
  경기도 (countryside), plus the docks promoted to **Port of Incheon** 인천항 and moved to the coast. Seven
  districts in all.
- **One airport only, but a real one.** 1,039 × 1,530 px: a 1,377 runway, a taxiway, two link taxiways, an apron
  with five stands, a terminal, a control tower, three hangars, tanks and windsocks. There are **three turboprops
  and three helicopters** parked, plus a heliport at the port.
- **You fly with two keys.** `Space` climbs, `Shift` descends; throttle and steering stay those of the car. The
  alternative (two-axis attitude, pitch) needs a flight model and a new camera to solve a problem that doesn't
  exist in a top-down view. The helicopter takes off from standstill, the turboprop needs 250 px/s of take-off
  run before it lifts.
- **Flying isn't a cheat**: above 400–460 px of altitude you can't climb, the Gangnam towers and N Seoul Tower
  stay solid, and the police can still see the player. What flying buys is geography — crossing the Han without
  a bridge, reaching the port without going round.
- **Four boats**: a speedboat and a ferry, moored at the port's piers and at the landing stages on the Han. The
  river crosses the whole map: by boat it's the fastest way from east to west.
- **Water kills.** On foot you drown, a car in the Han sinks (no explosion: a splash and the wreck going down),
  and you can't get off a boat in the open sea. Without this the sea would be a backdrop, and with a quarter of
  the map covered in water it couldn't stay one.
- **The countryside is made of fields, not empty blocks.** `block.fields` is a separate list that draws the
  ground: flooded rice paddies and furrowed fields in a chequerboard, with greenhouses (비닐하우스), farmhouses,
  barns, silos and tree rows. They're neither buildings nor yards — they mustn't stop anyone.
- **Six gang territories** (백호파 · 흑사파 · 철마파 · 황소파), placed with their own rng on yards and
  forecourts that already existed. They react to whoever comes in armed or already wanted; with your hands in
  your pockets you can pass. It's the hook for missions: a place to go and negotiate, and a place you leave
  shooting.
- **The police weren't touched.** They have no helicopters of their own to send after a player in flight (they
  already have one, but only at five stars) and they don't give chase by boat. It's the first thing that will be
  missed.
