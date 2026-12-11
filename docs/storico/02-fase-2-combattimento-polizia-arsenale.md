# Phase 2 — combat, police, heavy arsenal

> §5.4–5.7 of the project. General index and cross-reference map: [HANDOFF.md](../../HANDOFF.md).

### 5.4 Phase 2, stage A — basic combat

The four design choices were decided with the user before writing code: combat before the wanted level, **free mouse
aim plus aim assist**, death with **waking up in hospital and losing the arsenal**, **drive-bys only with light
weapons**.

- **Stairways (계단)** (`citygen`, “Stairways” section). A stairway isn't new geometry: it's a **through alley**
  (`yard.through`) whose gradient exceeds `STAIR_GRADE`, plus a `vehicleOnly` solid on top. Only `through` alleys are
  candidates — courtyard alleys (`block.alleys`) lead to car parks, and walling them up would leave parked cars with
  no way out. **8 come out, and the ceiling is 14**: that's how many through alleys there are in the whole city. The
  bottleneck isn't the gradient, it's the number of gaps: to get more you have to touch `fillUrbanBlock`, which
  consumes rng differently and **redraws the whole city**. It's only worth it if you accept redoing the traffic
  tuning.
- **Weapons** (`weapons.js`). Fists and bat (cone melee), pistol and SMG (raycast). The `WEAPONS` table holds damage,
  fire rate, spread, range and maximum ammo. Melee hits the first pedestrian in the cone, and if there's nobody it
  takes the bat to the bodywork.
- **Mouse aim.** On foot the character **always faces the cursor** and strafes: it's half of combat in a top-down
  view. The crosshair is drawn by the HUD (`cursor: none` on the canvas, the system cursor only comes back in menus).
- **Drive-bys.** Only pistol and SMG, fire rate × 1.5 and spread × 2.4, worsening with speed. Your own vehicle is
  excluded from the raycast (`ignoreVehicle`), otherwise you shoot your own bonnet.
- **Health and death.** 100 HP, a red vignette on hits that pulses below 30%, a `사망` screen and after 2.8 s you wake
  up at the nearest district's hospital: full HP, **arsenal lost** (fists remain). One hospital per district, on the
  pavement of the large block nearest the centre, with a cross painted on the ground and a blip on the minimap and
  map.
- **Pedestrians who react.** Every shot calls `game.alarm`: whoever is within range runs, and thugs near the player
  turn `hostile`. An armed hostile keeps firing distance if the line is clear, otherwise runs to close it; an unarmed
  one charges and lays into you. Hostiles have a red ring under their feet and a dot on the minimap — in the crowd a
  thug in black is identical to a passer-by until he shoots.
- **Raw tone.** A spatter of blood in the direction of the hit, a persistent pool, a trail while the wounded person
  runs, a ragdoll that slides and spins. A vehicle explosion does damage within 100 px to pedestrians and the player.
- **Pickups on the ground** (`pickups.js`). 42 across the city in yards and alleys, plus two guaranteed in front of
  the safehouse; they reappear after 55 s. Without shops (phase 3) they're the only supply, so they can't disappear
  for good.

### 5.5 Phase 2, stage B — police and wanted level

The design choices that were “to be agreed” in the previous plan were made here, and they're these (if the user wants
others, they're all at the top of `wanted.js`):

- **What raises the level.** Each crime weighs in points: brawl 1.5 · shot 3 (at most one every 0.55 s, otherwise an
  SMG burst would be worth five stars in a second) · car stolen from a witness 6, from a patrol 12 · officer wounded
  12 · vehicle blown up 18 · dead body 24 · officer killed 60. Thresholds at 10/24/52/92/145. In plain terms: four
  shots in the street = one star, a body = two, an officer down = three (four if you'd already warmed things up).
  Car theft is the only crime that **needs a witness**: nobody reports stealing an empty car in an alley.
- **How it goes down.** Only by not being seen: `COOL_TIME` ranges from 7 s (one star) to 26 s (five). A fast car
  isn't enough, you need to break line of sight — alleys, stairways, buildings. Death clears everything (waking up in
  hospital with four stars on you would be a sentence with no way out); the pay-and-spray arrives in phase 3.
- **No arrests.** Being “busted” would double the end-of-game flows (cells, bail, confiscated arsenal) to add little
  to a stage that's already long: the police just shoot, and there's still only one way to lose, the hospital. It's
  the first candidate if you want to expand.
- **Unit ladder** (`police.TIERS`): 1 → three officers on foot · 2 → two squad cars, and the crew gets out when you're
  on foot · 3 → ramming and shots from the window · 4 → roadblocks and spike strips · 5 → SWAT with SMGs and a
  helicopter with a searchlight.
- **Spikes.** `flatTires` takes off 40% of top speed and 28% of grip and makes the car pull to one side (`flatPull`);
  the rims throw sparks (`main.emitSkids`). They can't be repaired: you change car.
- **Helicopter.** It orbits wide above the player, the searchlight follows them **more slowly than the aircraft** —
  you can get out of the cone, and that's what makes escaping make sense. It can be shot down (260 HP): it explodes,
  and another arrives after 40 s.
- **Blips and stars.** 수배 stars under the vitals panel (the last one flashes while you're shaking them off: it's the
  player's only way of knowing that hiding is working), officers in blue on the minimap and a blue ring on the
  ground, roadblocks and spikes on the minimap and full map.

### 5.6 The protagonist

The player's old sprite was a generic pedestrian with the `hero` flag: from above it was a dark skullcap,
indistinguishable from a thug. Now there's `getHeroSprite(frame, pose)`, drawn specially and bigger than all the
others (40×34 against 34×30):

- **trapezoidal torso** — broad shoulders at the front, narrow waist at the back: it's the shape that says “a person,
  facing that way” better than any detail;
- **a red stripe along the spine**, which at a glance is also an arrow, with the tiger's white claw marks (백호, the
  father's gang) on top;
- **a small head pushed forward**, with a red headband, a bleached quiff, shaved sides and a sliver of light on the
  skull (without it, the black head disappeared into the black bomber jacket);
- **two poses**: with a firearm the arms stretch towards the crosshair (`pose: 'aim'`), otherwise they swing. The
  weapon is now drawn **on top of** the silhouette, not underneath.
- **a portrait in the HUD** (`getHeroPortrait`), which pulses red when you take a hit: it's what gives the character a
  face, since on screen he's twenty pixels tall.

The uniforms got the same minimal but essential treatment: a blue cap and reflective braces (`PED_KINDS.cop`), matt
black and a bulletproof plate for SWAT.

### 5.7 Phase 2, stage C — heavy arsenal and explosives

Seven new weapons plus three explosives, and the three system pieces that support them (weapon bar, real projectiles,
shared shock wave). The design choices made here — if the user wants others, changing them is cheap and every place
is pointed out:

- **A six-row weapon bar** instead of one key per weapon (§3). The discarded alternative was a GTA V-style wheel: it
  costs a modal panel and a new input to solve a problem six rows solve with the keys that already existed. It's in
  `WEAPON_SLOTS`, and can be reordered in thirty seconds.
- **The sniper rifle goes through two targets** and with the right button it **widens** the field (`scope: 2.3`)
  instead of narrowing it. Fired from the hip the spread is ×9: without that penalty it would be a pistol that kills
  in one shot at 1,900 px.
- **The minigun costs mobility and time**: `heavy: 0.56` (you walk, you don't run) and `spinUp: 0.8` s before the
  first shot, with the crosshair ring closing to show it. It's the only way to have 600 rounds without wiping out the
  game.
- **The shotgun** fires eight pellets with `knock: 210`: at two paces it floors you, at half a block it tickles.
  `pellets` had existed since stage A and wasn't touched.
- **Mines aren't a `vehicleOnly` solid** — stage B's plan suggested it, but a mine that *stops* a car instead of
  going off isn't a mine. They're a proximity trigger (32 px for vehicles, 18 for those on foot) that **only arms once
  whoever laid it has moved 62 px away**: placing one at your feet and dying isn't a mechanic, it's an accident. From a
  car they're dropped from the back, which is half the reason to have them.
- **The molotov does no impact damage**: it leaves a pool that burns for 9.5 s at 26 dps, makes nearby pedestrians
  run, also damages vehicles stopped inside it and leaves a permanent scorch mark on the tarmac. The grenade instead
  has a 2.2 s fuse, bounces and rolls.
- **Explosives allowed in drive-bys** (molotov, grenade, mine), assault rifle, sniper and minigun not (`driveby:
  false`): from the window you hold what you can hold with one hand.
- **SWAT moved to the assault rifle.** Measured: a player standing still at five stars died in 10.3 s with the SMG, now
  in 8.2 s. It's the escalation that keeps pace with the new arsenal; if it seems too much, it's one word in
  `police.spawnCar`/`spawnFootCop`.
- **The crosshair shows the blast radius** where the throw will land, and the weapon bar says what you have and what
  you're missing. Without those two, eleven weapons become a menu to learn by heart.
- Pickups on the ground now cover the whole arsenal (`pickups.TABLE`, sniper and minigun rare), plus a molotov
  guaranteed in front of the safehouse so the stage can be tried straight away.
- **Death and mines**: `respawnPlayer` calls `projectiles.clear()`. Without it, you wake up in hospital with the
  neighbourhood mined and no way of knowing.
