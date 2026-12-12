// Jae-min Seo: on foot or at the wheel. A single state switches all the controls.
import { circleRectPush, clamp, approachAngle, damp, dist } from '../core/math.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { vehicleDoorPoint, updateVehicle, collisionCircles, airborne } from './vehicle.js';
import { updateLevel, levelPush, sameLevel, deckRise } from '../world/overpass.js';
import { WEAPONS, WEAPON_ORDER, WEAPON_SLOTS, shoot, meleeSwing, assistAim } from './weapons.js';

const WALK = 74;
const SPRINT = 126;
const RADIUS = 9;
const ENTER_RANGE = 78;
// Being run over: below this approach speed the bodywork just pushes
// (it's the bumper shoving you at the traffic light), above it, it hurts. 70 px/s is 21 km/h,
// and the damage grows until it knocks you down: at 120 km/h (400 px/s) it's 99 points.
const RUNOVER_SPEED = 70;
const RUNOVER_DMG = 0.3;
// One hit every half second: without it, a car dragging you against a wall
// would apply the damage sixty times a second.
const RUNOVER_GAP = 0.5;
// Time on the ground before waking up in hospital.
const DEATH_TIME = 2.8;
// One key per row of the weapon bar: pressing it again scrolls the row.
const WEAPON_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
// How far the camera moves towards the reticle with the sniper rifle, and the cap
// beyond which it doesn't go: without a cap the fixed point between camera and cursor runs away.
const SCOPE_LEAD = 0.5;
const SCOPE_MAX = 300;
// Barrel heat, and it applies only to weapons with `spinUp` (today only the minigun):
// nobody wants an SMG that jams. `HEAT_TIME` is the continuous burst
// you can hold before it jams — 4.5 s, that is about a hundred rounds
// out of the belt's 600: long bursts stay possible, emptying the whole belt
// in one go doesn't. `HEAT_OK` is the threshold below which it starts again, `HEAT_GRACE` the
// breather before it starts cooling (without it, it cools while firing).
const HEAT_TIME = 4.5;
const HEAT_COOL = 0.16;
const HEAT_OK = 0.35;
const HEAT_GRACE = 0.35;
// How much the step slides on wet asphalt: with `wet` at 1 the speed's
// half-life goes from 0.055 to 0.088 s, that is 2.4 px more stopping
// distance (3.8 → 6.2) and 0.11 s more to stop. Deliberately little:
// combat on foot is mouse aim plus side-stepping, and a protagonist
// who skates cancels it. At 0.8 the stopping distance doubled and you could feel it.
const WET_SLIDE = 0.6;
// How long, after a blow, you remain “someone who is beating people” instead of “someone
// who has a bat”. Just over one swing interval (0.52 s for the bat): whoever keeps
// hitting stays resisting, whoever stops becomes cuffable again within a second.
const SWING_RESIST = 1.4;

export class Player {
  constructor(x, y) {
    this.kind = 'player';
    this.maxHp = 100;
    this.colorIndex = 0;
    this.reset(x, y);
  }

  /**
   * The state a game starts with. It's in a method and not in the constructor
   * because “New game” and “Quit to title” (§5.21) must put Jae-min back
   * as he was at boot **without rebuilding him**: scene, HUD, police and saving
   * all hold a reference to *this* player, and replacing him would leave
   * a ghost protagonist around that nobody draws any more.
   */
  reset(x, y) {
    this.x = x;
    this.y = y;
    this.angle = 0;
    this.vx = 0;
    this.vy = 0;
    this.onFoot = true;
    this.vehicle = null;
    this.animT = 0;
    this.hp = this.maxHp;
    this.enterCooldown = 0;
    this.stamina = 1;
    this.district = null;
    // Cash and wardrobe (phase 3): spent in shops, replenished by emptying
    // tills. The outfit changes only the colour of the bomber jacket (see `HERO_OUTFITS`).
    this.money = 60000;
    this.outfit = 0;

    // Arsenal. You start with fists and a pistol: the rest is picked up around,
    // and on death only what can't be lost remains.
    this.owned = new Set(['fists', 'pistol']);
    this.ammo = { pistol: 60, smg: 0 };
    this.weapon = 'pistol';
    this.fireCd = 0;
    this.aimX = x + 40;
    this.aimY = y;
    this.aimAngle = 0;
    this.hurtT = 0;
    this.dying = false;
    this.deathT = 0;
    this.carHitT = 0;
    // How long you've been beating people with a weapon in hand: `police.updateArrest` reads it.
    this.swingT = 0;
    // Stage C: the minigun's barrel spin, the sniper rifle's scope,
    // and the weapon bar flash when you change weapon.
    this.spin = 0;
    this.scoping = false;
    this.weaponT = 0;
    // Barrel heat (0..1) and jamming: the HUD reads them, only
    // `attack` and the cooling below write them.
    this.heat = 0;
    this.overheated = false;
    this.heatCd = 0;
  }

  get spec() {
    return WEAPONS[this.weapon];
  }

  /** Rounds left for the current weapon; Infinity for fists and bat. */
  get shots() {
    const s = this.spec;
    return s.infinite ? Infinity : (this.ammo[s.id] || 0);
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  update(dt, game) {
    this.enterCooldown = Math.max(0, this.enterCooldown - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.weaponT = Math.max(0, this.weaponT - dt);
    this.swingT = Math.max(0, this.swingT - dt);
    this.updateHeat(dt, game);

    // The pointer always applies: standing, running and at the wheel.
    const m = game.camera.screenToWorld(game.input.mouse.x, game.input.mouse.y);
    this.aimX = m.x;
    this.aimY = m.y;
    if (dist(this.x, this.y, m.x, m.y) > 22) {
      this.aimAngle = Math.atan2(m.y - this.y, m.x - this.x);
    }

    if (this.dying) {
      this.updateDying(dt, game);
      return;
    }

    this.selectWeapon(game);
    if (this.onFoot) this.updateOnFoot(dt, game);
    else this.updateDriving(dt, game);

    // Inside a shop the coordinates are the floor plan's, not the city's:
    // asking for the district here would give a sign at every step.
    if (game.indoors) return;
    const d = game.city.districtAt(this.x, this.y);
    if (d !== this.district) {
      const prev = this.district;
      this.district = d;
      if (prev) game.onDistrictChange(d);
    }
  }

  /**
   * The barrels cool when idle, not while firing: without the breather of
   * `HEAT_GRACE` the heat rising and falling would cancel out and the
   * belt would run out before jamming. Above 1 the barrel seizes and doesn't
   * start again until it has dropped below `HEAT_OK` — and meanwhile the barrels
   * slow down, so the reticle says the weapon isn't ready instead of lying.
   */
  updateHeat(dt, game) {
    this.heatCd = Math.max(0, this.heatCd - dt);
    if (this.heat > 0 && this.heatCd <= 0) {
      this.heat = Math.max(0, this.heat - dt * HEAT_COOL);
    }
    if (!this.overheated && this.heat >= 1) {
      this.overheated = true;
      game.hud.toast('Barrels overheated — let them cool down', 1.8);
      game.fx.addSmoke(this.x, this.y, 7, 1.2);
      game.audio?.dryFire(this.x, this.y);
    } else if (this.overheated) {
      if (Math.random() < dt * 6) game.fx.addSmoke(this.x, this.y, 1, 0.9);
      if (this.heat <= HEAT_OK) this.overheated = false;
    }
  }

  /**
   * Weapon bar: keys 1-6 (one row per key, pressing again scrolls the row) and
   * wheel over the whole arsenal owned. With eleven weapons single keys are
   * no longer enough, and the wheel alone would take ten clicks to change your mind.
   */
  selectWeapon(game) {
    const input = game.input;
    for (let i = 0; i < WEAPON_KEYS.length; i++) {
      if (!input.wasPressed(WEAPON_KEYS[i])) continue;
      const row = WEAPON_SLOTS[i].filter((id) => this.owned.has(id));
      if (!row.length) {
        game.hud.toast(`${WEAPONS[WEAPON_SLOTS[i][0]].label}: you don't have it`, 1.3);
        game.audio?.ui('deny');
        continue;
      }
      // If the weapon in hand isn't from this row, indexOf gives -1 and we start from the first.
      this.setWeapon(row[(row.indexOf(this.weapon) + 1) % row.length]);
      // The bar's click is here and not in `setWeapon`: it's the sound of the *key*,
      // and a pick-up from the ground that changes the weapon in hand must not produce it.
      game.audio?.weaponSwitch();
    }
    if (input.mouse.wheel) {
      const list = WEAPON_ORDER.filter((id) => this.owned.has(id));
      const i = list.indexOf(this.weapon);
      this.setWeapon(list[(i + (input.mouse.wheel > 0 ? 1 : list.length - 1)) % list.length]);
      game.audio?.weaponSwitch();
    }
  }

  setWeapon(id) {
    if (!id || id === this.weapon) return;
    this.weapon = id;
    this.weaponT = 1.8; // the weapon bar lights up: with eleven weapons it's needed
    this.spin = 0;      // the minigun starts again from rest
    this.fireCd = Math.max(this.fireCd, 0.12);
  }

  updateDying(dt, game) {
    this.deathT += dt;
    this.vx = damp(this.vx, 0, 0.12, dt);
    this.vy = damp(this.vy, 0, 0.12, dt);
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.deathT >= DEATH_TIME) game.respawnPlayer();
  }

  updateOnFoot(dt, game) {
    const input = game.input;
    const spec0 = this.spec;
    const mv = input.moveVector();
    const sprinting = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    if (sprinting && mv.len > 0.1) this.stamina = Math.max(0, this.stamina - dt * 0.22);
    else this.stamina = Math.min(1, this.stamina + dt * 0.3);
    const canSprint = sprinting && this.stamina > 0.02 && !spec0.heavy;
    let target = canSprint ? SPRINT : WALK;
    // With the minigun in your arms you walk, full stop: it's the price of 600 rounds.
    if (spec0.heavy) target *= spec0.heavy;
    // Slope is felt on foot too: uphill you trudge, downhill you run.
    if (mv.len > 0.05 && game.city.elevationAt && !game.indoors) {
      const el = game.city.elevationAt;
      const p = 30;
      let rise = el(this.x + mv.x * p, this.y + mv.y * p) - el(this.x, this.y);
      if (this.level === 1 && this.ov) rise += deckRise(this.ov, this.x, this.y, this.x + mv.x * p, this.y + mv.y * p);
      const slope = rise / p;
      target *= clamp(1 - slope * 3.2, 0.62, 1.3);
    }

    const tvx = mv.x * target;
    const tvy = mv.y * target;
    // On the wet, soles grip less: you start and stop with a touch more
    // delay. Inside a shop the floor is dry, whatever the weather
    // outside.
    const wet = game.indoors ? 0 : game.dayCycle.wet;
    const grip = 0.055 * (1 + wet * WET_SLIDE);
    this.vx = damp(this.vx, tvx, grip, dt);
    this.vy = damp(this.vy, tvy, grip, dt);

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // On foot you always face the cursor: walking sideways keeping the reticle
    // on someone is half of combat in a top-down view.
    this.angle = approachAngle(this.angle, this.aimAngle, 18 * dt);
    this.animT += mv.len > 0.05 ? this.speed * dt * 0.16 : dt * 1.2;

    this.resolveCollisions(game, dt);

    // The sea and the Han are a real border, not a backdrop: on foot you drown.
    // The check must be skipped inside a building — a floor plan's coordinates
    // are small and would all fall in the sea, in the north-west corner.
    if (!game.indoors && game.city.isWater(this.x, this.y)) {
      game.fx.addSplash?.(this.x, this.y);
      game.hud.toast('You ended up in the water', 2.4);
      this.die(game);
      return;
    }

    // On a shop's threshold `E` enters, it doesn't steal the car parked behind:
    // the door has a much tighter radius, so it wins.
    if (input.wasPressed('KeyE') && this.enterCooldown <= 0 && !game.shops?.near) {
      const v = this.findNearbyVehicle(game);
      if (v) this.enterVehicle(v, game);
    }

    // For automatics too the click's edge counts: a sharp tap that starts
    // and ends within the same frame must fire all the same.
    const spec = this.spec;
    const held = input.mouse.pressed || ((spec.melee || spec.auto) && input.mouse.down);

    // Minigun: the barrels must spin up before the first round goes, and
    // slow down by themselves as soon as you release the trigger. It's the weapon's whole character.
    // When jammed they slow down anyway: spinning the barrels up again is the second
    // part of the penalty, after the wait.
    if (spec.spinUp) {
      const up = input.mouse.down && !this.overheated;
      this.spin = clamp(this.spin + (up ? dt / spec.spinUp : -dt / (spec.spinUp * 0.7)), 0, 1);
    } else if (this.spin > 0) {
      this.spin = Math.max(0, this.spin - dt * 2);
    }

    // Sniper rifle scope (right button): it widens the field instead of
    // narrowing it — at 1,900 px of range the target is off screen, not far away.
    this.scoping = !!spec.scope && input.mouse.right;

    if (held && this.fireCd <= 0 && !this.overheated && (!spec.spinUp || this.spin >= 1)) {
      this.attack(game, spec);
    }

    // In every interior the framing contains the whole floor plan: shops and stations
    // have different sizes, so each system computes its own zoom.
    const base = game.metro?.inside
      ? game.metro.roomZoom(game.camera)
      : game.indoors ? game.shops.roomZoom(game.camera) : 1.12;
    game.camera.setZoomTarget(this.scoping ? base / spec.scope : base);
  }

  /**
   * Where the camera looks. Normally the player; with the scope it moves towards the
   * cursor, but only a little and with a cap: the cursor's position in world coordinates
   * depends on the camera, so without a limit the two would chase each other.
   */
  cameraTarget(game) {
    // Interior: the camera frames the floor and stays still. It's the classic choice for
    // top-down interiors, and here it also serves to keep the walls from sliding under your
    // nose every time you take a step.
    if (game && game.indoors) {
      const f = game.interiorFloor;
      return { x: f.w / 2, y: f.h / 2, vx: 0, vy: 0 };
    }
    if (!this.onFoot) {
      const v = this.vehicle;
      return { x: v.x, y: v.y, vx: v.vx, vy: v.vy };
    }
    if (!this.scoping) return { x: this.x, y: this.y, vx: this.vx, vy: this.vy };
    let ox = (this.aimX - this.x) * SCOPE_LEAD;
    let oy = (this.aimY - this.y) * SCOPE_LEAD;
    const l = Math.hypot(ox, oy);
    if (l > SCOPE_MAX) { ox = (ox / l) * SCOPE_MAX; oy = (oy / l) * SCOPE_MAX; }
    return { x: this.x + ox, y: this.y + oy, vx: 0, vy: 0 };
  }

  /** One shot of the current weapon, from the current position towards the cursor. */
  attack(game, spec) {
    if (spec.melee) {
      this.fireCd = spec.rate;
      // With a weapon in hand *and moving* you can't be cuffed: the uniform
      // reads this stopwatch (§5.21). Not with fists — whoever throws punches stays
      // someone to take to the station, not someone to shoot.
      if (spec.id !== 'fists') this.swingT = SWING_RESIST;
      // A swing at thin air isn't a crime: dispatch only notices if
      // something (or someone) took it.
      if (meleeSwing(game, this, spec, this.x, this.y, this.angle)) {
        game.wanted?.report('brawl', game);
      }
      game.alarm(this.x, this.y, 170, this);
      return;
    }
    if (spec.thrown) {
      this.useThrown(game, spec);
      return;
    }
    if (this.shots <= 0) {
      this.fireCd = 0.3;
      game.hud.toast(`${spec.label}: magazine empty`, 1.2);
      game.audio?.dryFire(this.x, this.y);
      return;
    }
    this.fireCd = spec.rate;
    this.ammo[spec.id]--;
    // Heat is counted in rounds, not in seconds of trigger: that way `HEAT_TIME`
    // stays the useful burst whatever the weapon's rate of fire, and running out of ammo
    // also stops the overheating.
    if (spec.spinUp) {
      this.heat = Math.min(1.15, this.heat + spec.rate / HEAT_TIME);
      this.heatCd = HEAT_GRACE;
    }
    game.wanted?.report('gunshot', game);
    const ang = assistAim(game, this.x, this.y, this.angle, spec.range, this);
    // A sniper rifle fired from the hip is a sniper rifle wasted.
    const spreadMul = spec.scope && !this.scoping ? 9 : 1;
    shoot(game, this, spec, this.x + Math.cos(ang) * 15, this.y + Math.sin(ang) * 15, ang, { spreadMul });
    game.camera.addShake(spec.shake);
    // Recoil is visible: the character steps back slightly.
    this.vx -= Math.cos(ang) * spec.shake * 7;
    this.vy -= Math.sin(ang) * spec.shake * 7;
  }

  /**
   * Explosives. Mines are laid behind you (or dropped from the car's tail),
   * the rest flies towards the cursor: the throwing range is the reticle's distance,
   * so you aim where you want it to land.
   */
  useThrown(game, spec, vehicle = null) {
    if (this.shots <= 0) {
      this.fireCd = 0.35;
      game.hud.toast(`${spec.label}: none left`, 1.2);
      game.audio?.dryFire(this.x, this.y);
      return;
    }
    this.fireCd = spec.rate;
    this.ammo[spec.id]--;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);

    if (spec.placed) {
      // From a car the mine drops from the tail: sowing it behind you at speed is half
      // the reason for having it.
      const back = vehicle ? 46 : 16;
      const bx = (vehicle ? vehicle.x : this.x) - cos * back;
      const by = (vehicle ? vehicle.y : this.y) - sin * back;
      game.projectiles.place(game, this, spec, bx, by);
      game.hud.toast('mine placed — it arms once you move away', 1.8);
      game.audio?.beep(bx, by);
      return;
    }

    const ang = vehicle ? this.aimAngle : this.angle;
    const ox = (vehicle ? vehicle.x : this.x) + Math.cos(ang) * (vehicle ? 30 : 16);
    const oy = (vehicle ? vehicle.y : this.y) + Math.sin(ang) * (vehicle ? 30 : 16);
    const reach = dist(ox, oy, this.aimX, this.aimY);
    game.projectiles.throwItem(game, this, spec, ox, oy, ang, reach);
    game.audio?.throwItem(ox, oy);
    game.camera.addShake(spec.shake * 0.35);
    // A molotov flying through the middle of the street is seen by the whole block, and nobody
    // mistakes it for a quarrel gone wrong: it weighs twice a gunshot.
    game.wanted?.report('blast', game);
    game.alarm(ox, oy, 300, this);
  }

  updateDriving(dt, game) {
    const input = game.input;
    const v = this.vehicle;
    if (!v) {
      this.onFoot = true;
      return;
    }
    const vspec = VEHICLE_TYPES[v.kind];
    v.throttle = input.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']);
    v.steer = input.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']);
    if (vspec.air) {
      // In flight space isn't the handbrake: it's the joystick. Shift descends.
      v.climb = (input.isDown('Space') ? 1 : 0)
        - (input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? 1 : 0);
      v.handbrake = false;
    } else {
      v.handbrake = input.isDown('Space');
    }

    // The player's vehicle physics runs here: the traffic system skips it.
    updateVehicle(v, dt, game);

    this.x = v.x;
    this.y = v.y;
    this.level = v.level || 0;
    this.lz = v.lz || 0;
    this.angle = v.angle;
    this.vx = v.vx;
    this.vy = v.vy;

    if (input.wasPressed('KeyE') && this.enterCooldown <= 0) {
      if (v.z > 8) game.hud.toast('Land first (Shift to descend)', 1.6);
      else this.exitVehicle(game);
    }
    if (input.wasPressed('KeyH')) {
      game.audio?.honk(v);
      game.emit('honk', v);
    }

    // Drive-by: from the window only weapons held with one hand can be used
    // (`driveby: false` excludes shotgun, sniper and minigun), and aim gets worse the
    // faster you go. Molotovs and mines, on the other hand, work very well from a car.
    const gun = this.spec;
    if (!gun.melee && gun.driveby !== false) {
      const held = input.mouse.pressed || (gun.auto && input.mouse.down);
      if (held && this.fireCd <= 0) {
        if (gun.thrown) this.useThrown(game, gun, v);
        else this.driveBy(game, gun, v);
      }
    }
    this.scoping = false;
    this.spin = 0;

    const frac = Math.min(1, Math.abs(v.speed) / vspec.topSpeed);
    // At altitude the camera widens: without it, you fly blind over the rooftops.
    const alt = vspec.air ? Math.min(1, v.z / vspec.ceiling) * 0.34 : 0;
    game.camera.setZoomTarget(1.0 - frac * 0.16 - alt);

    if (v.dead) this.exitVehicle(game, true);
  }

  driveBy(game, spec, v) {
    if (this.shots <= 0) {
      this.fireCd = 0.4;
      game.hud.toast(`${spec.label}: magazine empty`, 1.2);
      game.audio?.dryFire(v.x, v.y);
      return;
    }
    this.fireCd = spec.rate * 1.5;
    this.ammo[spec.id]--;
    game.wanted?.report('gunshot', game);
    const ang = this.aimAngle;
    const sway = 1 + Math.abs(v.speed) / 240;
    shoot(game, this, spec, v.x + Math.cos(ang) * 26, v.y + Math.sin(ang) * 26, ang, {
      spreadMul: 2.4 * sway,
      ignoreVehicle: v,
    });
    game.camera.addShake(spec.shake * 0.6);
  }

  resolveCollisions(game, dt = 0) {
    // Bodywork first and walls after: if the order were reversed, a car
    // squeezing you against a shopfront would push you *into* the shopfront, which
    // is the only one of the two ways of getting stuck that shows on screen.
    this.resolveVehicleCollisions(game, dt);
    // `game.area()` is the city or the floor plan of the floor you've entered: walls and
    // limits have the same shape, so here we don't need to know where we are.
    const area = game.area();
    const solids = area.grid.queryRect(this.x - 30, this.y - 30, 60, 60);
    for (const s of solids) {
      if (s.vehicleOnly) continue; // stairways are climbed on foot
      const push = circleRectPush(this.x, this.y, RADIUS, s);
      if (!push) continue;
      this.x += push.nx * push.depth;
      this.y += push.ny * push.depth;
      const vn = this.vx * push.nx + this.vy * push.ny;
      if (vn < 0) {
        this.vx -= push.nx * vn;
        this.vy -= push.ny * vn;
      }
    }
    // Overpasses (§5.53): on foot you go up the ramp as by car.
    const ovs = !game.indoors && game.city.overpasses;
    if (ovs && ovs.length) {
      const ov = this.ov = updateLevel(ovs, this);
      const push = ov && levelPush(ov, this.level, this.x, this.y, RADIUS);
      if (push) {
        this.x += push.nx * push.depth;
        this.y += push.ny * push.depth;
        const vn = this.vx * push.nx + this.vy * push.ny;
        if (vn < 0) {
          this.vx -= push.nx * vn;
          this.vy -= push.ny * vn;
        }
      }
    } else {
      this.level = 0;
      this.lz = 0;
    }
    this.x = clamp(this.x, area.x0, area.x1);
    this.y = clamp(this.y, area.y0, area.y1);
  }

  /**
   * Bodywork is solid on foot too. Without it, the player went through
   * cars: in a top-down view, where the roof is drawn higher than the
   * pavement, they seemed to walk over them. The outline is the same trio of circles
   * vehicles use to hit each other (`collisionCircles`) and not the rectangular
   * footprint: with that, a saloon at a diagonal would stick out at the corners.
   *
   * Standing still it pushes, moving it runs you over: they're the same collision read twice,
   * because bodywork that just moves you at 100 km/h is worse than one that
   * goes through you — it says the impact doesn't count.
   */
  resolveVehicleCollisions(game, dt) {
    this.carHitT = Math.max(0, this.carHitT - dt);
    // Inside a shop `vehicleGrid` is empty by construction: the guard is needed
    // only on the first frame, before `main` has built it.
    if (game.indoors || !game.vehicleGrid) return;
    for (const v of game.vehicleGrid.queryCircle(this.x, this.y, 150)) {
      // An aircraft in flight passes overhead: the grid is flat and knows
      // nothing about altitude (§4).
      if (v === this.vehicle || airborne(v) || !sameLevel(this, v)) continue;
      const spec = VEHICLE_TYPES[v.kind];
      const reach = spec.len * 0.5 + spec.wid * 0.46 + RADIUS;
      if ((v.x - this.x) ** 2 + (v.y - this.y) ** 2 > reach * reach) continue;

      // Only the most interpenetrated circle is resolved: summing the three shoots
      // the player away, and it's the same reason the vehicle physics does it.
      let best = null;
      for (const c of collisionCircles(v, spec)) {
        const dx = this.x - c.x;
        const dy = this.y - c.y;
        const minD = c.r + RADIUS;
        const d2 = dx * dx + dy * dy;
        if (d2 > minD * minD) continue;
        const d = Math.sqrt(d2);
        // Feet exactly on the vehicle's axis (a vehicle appearing
        // on top of you): the normal would have zero length and the push wouldn't
        // exist. From under a car you exit sideways, it's the short side.
        const nx = d > 0.01 ? dx / d : -Math.sin(v.angle);
        const ny = d > 0.01 ? dy / d : Math.cos(v.angle);
        const overlap = minD - d;
        if (!best || overlap > best.overlap) best = { overlap, nx, ny };
      }
      if (!best) continue;

      this.x += best.nx * best.overlap;
      this.y += best.ny * best.overlap;
      // Only how much **the bodywork** advances towards you counts, not the relative
      // speed: otherwise sprinting into a parked car would hurt,
      // and in a city full of parked cars you bump into them all the time.
      const impact = v.vx * best.nx + v.vy * best.ny;
      if (impact <= 0) continue;
      // Knocked back anyway: it's the only thing that says “it got you” when the hit
      // is too slow to do damage.
      this.vx += best.nx * Math.min(impact, 240) * 0.5;
      this.vy += best.ny * Math.min(impact, 240) * 0.5;
      if (impact < RUNOVER_SPEED || this.carHitT > 0) continue;
      this.carHitT = RUNOVER_GAP;
      game.fx.addDust(this.x, this.y, v.vx, v.vy, 3);
      game.audio?.impact(this.x, this.y, impact);
      game.camera.addShake(Math.min(12, impact / 26));
      // Blood sprays in the direction the hit throws you, as for an explosion's
      // shockwave: `best.n` goes from the bodywork to you.
      this.damage((impact - RUNOVER_SPEED) * RUNOVER_DMG, best.nx, best.ny, game);
    }
  }

  findNearbyVehicle(game) {
    let best = null;
    let bestD = ENTER_RANGE;
    for (const v of game.vehicles) {
      if (v.dead || v.driver === 'player' || !sameLevel(this, v)) continue;
      // A ferry is 154 px long: from the pier its centre is further than the
      // radius that's fine for a saloon, and without this you'd never get on.
      const spec = VEHICLE_TYPES[v.kind];
      const d = dist(this.x, this.y, v.x, v.y) - spec.len * 0.3;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  enterVehicle(v, game) {
    const wasOccupied = v.driver === 'ai' || v.driver === 'cop';
    // Whoever was at the wheel is thrown out.
    if (v.driver === 'ai' && v.ai) {
      game.traffic.ejectDriver(v, game);
    }
    if (v.copUnit) game.police?.releaseVehicle(v, game);
    game.traffic?.releaseMoored(v);
    v.occupiedTheft = wasOccupied;
    v.driver = 'player';
    v.ai = null;
    v.awake = true;
    v.handbrake = false;
    v.lightsOn = game.isNight ? true : v.lightsOn;
    this.vehicle = v;
    this.onFoot = false;
    this.enterCooldown = 0.35;
    game.audio?.carDoor(v.x, v.y);
    game.onEnterVehicle?.(v);
  }

  exitVehicle(game, forced = false) {
    const v = this.vehicle;
    if (!v) return;
    const spec = VEHICLE_TYPES[v.kind];
    // You don't get out while moving, unless the vehicle is destroyed.
    if (!forced && Math.abs(v.speed) > 90) return;

    const candidates = [];
    const door = vehicleDoorPoint(v);
    candidates.push(door);
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const side = spec.wid * 0.62;
    candidates.push({ x: v.x + sin * side, y: v.y - cos * side });
    candidates.push({ x: v.x - cos * (spec.len * 0.6 + 14), y: v.y - sin * (spec.len * 0.6 + 14) });
    candidates.push({ x: v.x + cos * (spec.len * 0.6 + 14), y: v.y + sin * (spec.len * 0.6 + 14) });

    // From a boat you disembark on land, not into the sea: wet exit points don't
    // count, and if there's no dry one you don't get out at all.
    const wet = (c) => !game.indoors && game.city.isWater(c.x, c.y);
    let placed = false;
    for (const c of candidates) {
      if (!forced && wet(c)) continue;
      const solids = game.area().grid.queryRect(c.x - 24, c.y - 24, 48, 48);
      let blocked = false;
      for (const s of solids) {
        if (circleRectPush(c.x, c.y, RADIUS + 2, s)) { blocked = true; break; }
      }
      if (!blocked) {
        this.x = c.x;
        this.y = c.y;
        placed = true;
        break;
      }
    }
    if (!placed) {
      if (!forced && (spec.marine || wet(door))) {
        game.hud.toast('Pull up to a pier to get out', 1.8);
        return;
      }
      this.x = door.x;
      this.y = door.y;
    }

    // You get out at the vehicle's level: from a car on the deck you stay on the deck.
    this.level = v.level || 0;
    this.lz = v.lz || 0;
    this.vx = v.vx * 0.3;
    this.vy = v.vy * 0.3;
    v.driver = null;
    v.throttle = 0;
    v.steer = 0;
    v.handbrake = true;
    this.vehicle = null;
    this.onFoot = true;
    this.enterCooldown = 0.35;
    game.audio?.carDoor(this.x, this.y);
    game.onExitVehicle?.(v);
  }

  /** Damage taken: `dx,dy` is the direction the hit comes from. */
  damage(dmg, dx, dy, game) {
    if (this.dying) return;
    this.hp -= dmg;
    this.hurtT = 0.4;
    game.camera.addShake(Math.min(9, dmg * 0.35));
    game.audio?.hurt(this.x, this.y, true);
    if (this.onFoot) game.fx.addBloodSpray(this.x, this.y, dx, dy, clamp(dmg / 34, 0.4, 1.3));
    if (this.hp <= 0) this.die(game);
  }

  die(game) {
    this.hp = 0;
    this.dying = true;
    this.deathT = 0;
    if (!this.onFoot) this.exitVehicle(game, true);
    game.fx.addBlood(this.x, this.y, 1.8);
    game.onPlayerDeath?.();
  }

  /** Waking up in hospital: full HP, arsenal lost. */
  /**
   * What can't be rebuilt about Jae-min. Whoever saves decides the coordinates
   * (inside a shop the door is recorded, not the floor plan — see `save.js`),
   * here there's only the character's state.
   */
  snapshot() {
    return {
      x: this.x, y: this.y, angle: this.angle,
      // On the deck or below (§5.53): the coordinates alone don't say.
      level: this.level || 0,
      hp: this.hp, money: this.money, outfit: this.outfit,
      weapon: this.weapon, owned: [...this.owned], ammo: { ...this.ammo },
    };
  }

  /**
   * Puts Jae-min back as he was. It also resets everything *in progress* — dying
   * halfway, recoil, the scope, running — because you reload standing still:
   * without it, you'd restart with the weapon overheated from twenty minutes ago.
   */
  restore(d) {
    this.x = d.x;
    this.y = d.y;
    this.angle = d.angle;
    this.level = d.level || 0;
    this.lz = 0;
    this.hp = d.hp;
    this.money = d.money;
    this.outfit = d.outfit;
    this.owned = new Set(d.owned);
    this.ammo = { ...d.ammo };
    this.weapon = d.weapon;
    this.vehicle = null;
    this.onFoot = true;
    this.dying = false;
    this.deathT = 0;
    this.hurtT = 0;
    this.carHitT = 0;
    this.vx = 0;
    this.vy = 0;
    this.spin = 0;
    this.scoping = false;
    this.heat = 0;
    this.overheated = false;
    this.stamina = 1;
  }

  revive(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.hp = this.maxHp;
    this.dying = false;
    this.deathT = 0;
    this.hurtT = 0;
    this.stamina = 1;
    this.owned = new Set(['fists']);
    this.ammo = {};
    this.weapon = 'fists';
    this.spin = 0;
    this.scoping = false;
    this.heat = 0;
    this.overheated = false;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /**
   * Picking up a weapon. The switch in hand is automatic only if what you have
   * is worse: nobody wants to end up with the bat while carrying an SMG.
   */
  giveWeapon(id, ammo = 0) {
    const spec = WEAPONS[id];
    this.owned.add(id);
    if (!spec.infinite) this.ammo[id] = Math.min(spec.maxAmmo, (this.ammo[id] || 0) + ammo);
    const cur = WEAPONS[this.weapon];
    // The automatic switch only goes upward: nobody wants to end up with the bat
    // while carrying an SMG, nor with three grenades instead of the rifle.
    if (cur.melee && !spec.thrown && (!spec.melee || this.weapon === 'fists')) this.setWeapon(id);
    else this.weaponT = 1.8;
  }

  giveAmmo(id, n) {
    const spec = WEAPONS[id];
    if (!spec || spec.infinite) return false;
    if (!this.owned.has(id)) return false;
    const before = this.ammo[id] || 0;
    if (before >= spec.maxAmmo) return false;
    this.ammo[id] = Math.min(spec.maxAmmo, before + n);
    return true;
  }
}
