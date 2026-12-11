---
name: seoul-arma
description: Add or balance a Seoul Crashers weapon (melee, firearm, explosive) touching every place it needs — the WEAPONS table, the weapon bar, ground pickups, sprites, the weapon in hand, the HUD, the police. Use it when the request is about weapons, ammo, damage, rate of fire, range, explosives, mines, molotovs or combat balance.
---

# Adding a weapon

A weapon isn't a row in a table: it's **seven places** that have to match (plus an eighth, the
sound, which is optional). Skipping one gives the classic symptoms — the weapon never shows up on
the ground, the character holds it invisibly, the key doesn't select it, the bar shows an empty
box.

## The list

1. **`src/entities/weapons.js` → `WEAPONS`.** One row. The fields that matter:
   - common: `id label hangul slot` (`slot` = the row of the bar, keys 1-6);
   - melee: `melee: true damage rate range arc knock infinite`;
   - firearms: `damage rate range spread pellets shake maxAmmo pickup` plus the optional
     `auto` (fires while held down), `pierce` (goes through N targets), `scope` (scope on the right
     button, widens the view by N), `spinUp` (seconds of spinning before the first shot), `heavy`
     (walking speed multiplier), `driveby: false` (not allowed from the car window);
   - explosives: `thrown: true`, `fuse` (0 = explodes on first contact), `placed: true` (is laid
     down instead of flying), and `blast: {r, dmg}` **or** `fire: {r, life, dps}`.
2. **`WEAPON_SLOTS`** in the same file: put the id in the right row. `WEAPON_ORDER` is derived from
   it (the wheel order) and mustn't be touched.
3. **`src/entities/pickups.js`**: an entry in `PICKUP_KINDS` (with `ammo:` for the stock the pickup
   gives) and one or more occurrences in `TABLE`. `TABLE` is drawn with **a single** `rng.pick`, so
   making it longer changes *which* weapons come out but doesn't shift anything else in the
   generated world.
4. **`src/render/sprites.js` → `drawGun`**: the silhouette. Three things use it — the crate on the
   ground, the weapon bar icon (`getWeaponIcon`, which lightens it by itself) and, for explosives,
   `getThrownSprite` (the object in flight, which is a different drawing).
5. **`src/render/scene.js` → `drawHeldWeapon`**: the weapon in hand, in the character's local space,
   +x in front. From above only the **length** reads: a short pistol, a long rifle, a wide minigun.
6. **HUD** (`src/ui/hud.js`): the weapon bar fills itself, but check the reticle — `drawCrosshair`
   scales the radius with the spread and draws the blast circle for explosives.
7. **Police** (`src/entities/police.js`), only if they get the weapon too: `TIERS[].weapon`,
   `spawnCar` and `spawnFootCop`. Remember that officers fire at
   `spec.rate * (auto ? 6 : 2.6)`: an automatic weapon in a police officer's hands doesn't fire the
   way it does in the player's.

8. **Sound** (`src/core/audio.js` → `GUN_TONE`), **optional**: without a row the weapon still makes
   a sound (the timbre is derived from damage and rate of fire), with a row it has a character of
   its own. See `/seoul-suono`.

Thrown weapons go through `src/entities/projectiles.js` without changes: `throwItem` for those that
fly, `place` for those that are laid down, `explode` for the blast wave (which is already shared with
vehicle explosions, so chain reactions come free).

## Balance

Think in **damage per second** and in how many hits it takes, not in absolute numbers: a pedestrian
has 28-38 hp, a thug 62, a police officer 75, SWAT 135, the player 100, a sedan 115, a SWAT van 260,
the helicopter 260. Bodywork absorbs: on vehicles a hit is worth `damage * 0.55`.

Measure instead of estimating — the scene is set up with `--script` (see `/seoul-verifica`):

```js
// how many seconds to take down a SWAT officer with weapon X
const p = game.peds.find(q => q.kind === 'swat');
```

And for a change to the police, the good measure is **how long a stationary player survives at five
stars**: 10.3 s with the SMG, 8.2 s since SWAT got the assault rifle.

## Before saying it's done

```bash
node .claude/tools/sprite.mjs --expr "WEAPON_IDS.map(getWeaponIcon)" --scale 6 --out /tmp/icons.png
node .claude/tools/probe.mjs --seconds 3 --script /tmp/weapon-test.js --shot /tmp/weapon.png
```

Look at both images. An icon that can't be told apart from the others at 30 px is a weapon the
player will never find in the bar.
