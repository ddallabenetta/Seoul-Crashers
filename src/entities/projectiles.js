// Explosives (Phase 2, stage C): grenades, molotovs and mines.
//
// They are the only objects in the game that are *not* raycast. Not for precision — at
// these distances a ray would arrive in the same frame anyway — but because for
// an explosive the flight time **is** the weapon: the grenade bouncing round the corner
// and the molotov falling short are the reason they exist. So they have position,
// velocity and an altitude `z` that serves two things: letting them pass over barriers and
// giving them a shadow that tells the player where they will land.
//
// Three behaviours, a single integrator:
//   grenade — timed fuse, bounces off walls and tarmac, explodes where it is;
//   molotov — zero fuse: breaks on first contact and leaves a burning pool;
//   mine    — doesn't fly: it is laid on the ground, arms itself and waits.
//
// The shock wave is the same for all (`explode`) and is the same thing that blows up
// a car in `main.onVehicleDestroyed`: radius, linear falloff with radius, and the vehicles
// caught inside can blow up in turn — chains of explosions come for free.
import { circleRectPush, clamp, dist } from '../core/math.js';
import { VEHICLE_TYPES } from '../render/sprites.js';

const GRAV = 620;        // px/s² on the altitude
const THROW_Z = 150;     // vertical thrust of the throw
const START_Z = 18;      // starts from the hand, not the ground
const AIR = 0.16;        // air friction on the plane
const ROLL = 2.6;        // rolling friction on the ground
const PR = 5;            // footprint radius of the projectile
const MAX_SPEED = 980;

// How often a fire pool does damage. At every tick it burns `dps * FIRE_TICK`:
// checking every frame who is inside would cost a query per pool per frame,
// and the difference can't be seen.
const FIRE_TICK = 0.34;

// --- spreading ---------------------------------------------------------------
// Hard cap on the pools burning at once. It isn't an optimisation: without it, a
// molotov in an alley of parked cars sets half of Seoul alight in twenty seconds.
const MAX_FIRES = 22;
// How often a pool tries to spawn one next to it.
const SPREAD_EVERY = 0.9;
// The child is born **weaker and shorter-lived** than its mother: it's this, not the cap,
// that makes a fire burn itself out. With the cap alone the fire would stay
// alight at the maximum allowed for as long as there is tarmac.
const SPREAD_LIFE = 0.62;
const SPREAD_R = 0.86;
// Above this much rain the fire no longer spreads: it just holds on.
const RAIN_STOP = 0.35;
// How much rain shortens a pool, squared: a drizzle shortens it,
// a thunderstorm puts it out. `1 + rain² × 3.6` takes the molotov's 9.5 s to ~2 s
// in a thunderstorm and to ~4.5 s in rain — no hard cut.
const RAIN_DOUSE = 3.6;

export class ProjectileSystem {
  constructor() {
    this.items = [];   // grenades and molotovs in flight or rolling
    this.mines = [];
    this.fires = [];   // fire pools
    this._q = [];
    this._q2 = [];     // spreading queries while `_q` is still held by the loop
  }

  clear() {
    this.items.length = 0;
    this.mines.length = 0;
    this.fires.length = 0;
  }

  get count() {
    return this.items.length + this.mines.length + this.fires.length;
  }

  /**
   * Throw towards a point. The horizontal speed is computed from the flight time,
   * so the object lands *where you aim* rather than at a fixed distance: it's the only way
   * to make a flying weapon aimable in a top-down view.
   */
  throwItem(game, owner, spec, x, y, ang, reach) {
    const want = clamp(reach, 60, spec.range);
    const flight = (THROW_Z + Math.sqrt(THROW_Z * THROW_Z + 2 * GRAV * START_Z)) / GRAV;
    const speed = Math.min(MAX_SPEED, want / flight);
    const it = {
      spec, owner,
      x, y, z: START_Z,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      vz: THROW_Z,
      spin: (Math.random() - 0.5) * 14,
      angle: ang,
      fuse: spec.fuse || 0,
      rest: false,
      t: 0,
    };
    this.items.push(it);
    return it;
  }

  /** Mine laid on the ground. It arms when whoever placed it moves away. */
  place(game, owner, spec, x, y) {
    const m = { spec, owner, x, y, t: 0, armed: false };
    this.mines.push(m);
    return m;
  }

  addFire(game, x, y, spec, owner) {
    const f = spec.fire;
    this.ignite(x, y, f.r, f.life, f.dps, owner, 0);
    // The scorch mark stays on the tarmac even after the fire is out: it's the
    // sign that says “a molotov went off here” half an hour later. It applies even when
    // the cap refused the pool: the glass broke there anyway.
    game.fx.addScorch(x, y, f.r * 0.78);
    // A burning pool clears the pavement: it's half the molotov's effect.
    game.alarm(x, y, 320, owner);
  }

  /** A new pool, if the cap allows it. `gen` is the generation (0 = molotov). */
  ignite(x, y, r, life, dps, owner, gen) {
    if (this.fires.length >= MAX_FIRES) return null;
    const f = {
      x, y, r, dps, owner, gen,
      life, maxLife: life, tick: 0,
      // Staggered from each other, otherwise all the pools of a fire try to
      // spread in the same frame and the fire advances in jerks.
      spread: SPREAD_EVERY * (0.4 + Math.random()),
      seed: Math.random() * 100,
    };
    this.fires.push(f);
    return f;
  }

  update(dt, game) {
    this.updateFlying(dt, game);
    this.updateMines(dt, game);
    this.updateFires(dt, game);
  }

  updateFlying(dt, game) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;

      if (!it.rest) {
        it.vz -= GRAV * dt;
        it.z += it.vz * dt;
        const drag = 1 - (it.z > 1 ? AIR : ROLL) * dt;
        it.vx *= drag;
        it.vy *= drag;
        it.angle += it.spin * dt;

        const nx = it.x + it.vx * dt;
        const ny = it.y + it.vy * dt;
        this.bounceOnSolids(it, nx, ny, game);

        if (it.z <= 0) {
          it.z = 0;
          if (!it.spec.fuse) { // molotov: it just breaks
            this.breakItem(it, game);
            this.items.splice(i, 1);
            continue;
          }
          it.vz = -it.vz * 0.3;
          it.vx *= 0.62;
          it.vy *= 0.62;
          it.spin *= 0.5;
          if (it.vz < 34) { it.vz = 0; it.rest = true; }
        }
      } else {
        // On the ground it keeps rolling until it stops: a grenade that stops dead
        // where you threw it doesn't read as a grenade.
        const k = 1 - ROLL * dt;
        it.vx *= k;
        it.vy *= k;
        this.bounceOnSolids(it, it.x + it.vx * dt, it.y + it.vy * dt, game);
        it.angle += it.spin * dt;
        it.spin *= k;
      }

      if (it.spec.fuse) {
        it.fuse -= dt;
        if (it.fuse <= 0) {
          explode(game, it.x, it.y, it.spec, it.owner);
          this.items.splice(i, 1);
        }
      }
    }
  }

  /**
   * Movement with bouncing off solids. Below 14 px of altitude `vehicleOnly` solids
   * (barriers, steps) count too; above that it passes over them — throwing
   * the molotov over the roadblock must work.
   */
  bounceOnSolids(it, nx, ny, game) {
    it.x = nx;
    it.y = ny;
    // `game.area()` is the city or the floor plan: a grenade bounces off the walls
    // of a shop exactly as off those of a building.
    const area = game.area();
    const solids = area.grid.queryRect(it.x - 20, it.y - 20, 40, 40, this._q);
    for (const s of solids) {
      if (s.vehicleOnly && it.z > 14) continue;
      const push = circleRectPush(it.x, it.y, PR, s);
      if (!push) continue;
      it.x += push.nx * push.depth;
      it.y += push.ny * push.depth;
      const vn = it.vx * push.nx + it.vy * push.ny;
      if (vn < 0) {
        it.vx -= push.nx * vn * 1.42;
        it.vy -= push.ny * vn * 1.42;
        it.spin = (Math.random() - 0.5) * 12;
        // A molotov against a wall breaks there, it doesn't bounce.
        if (!it.spec.fuse) { it.z = 0; }
      }
    }
    it.x = clamp(it.x, area.x0, area.x1);
    it.y = clamp(it.y, area.y0, area.y1);
  }

  breakItem(it, game) {
    if (it.spec.fire) {
      this.addFire(game, it.x, it.y, it.spec, it.owner);
      game.fx.addExplosion(it.x, it.y);
      game.camera.addShake(4);
      // The molotov doesn't explode: it shatters. The glass before the flash is all
      // the difference between the two, and on screen it can't be seen.
      game.audio?.firebomb(it.x, it.y);
    } else {
      explode(game, it.x, it.y, it.spec, it.owner);
    }
  }

  updateMines(dt, game) {
    const pl = game.player;
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i];
      m.t += dt;
      // Armed once whoever laid it has got out of the way: placing one at your own
      // feet and blowing yourself up isn't a mechanic, it's an accident.
      if (!m.armed && (m.t > 1.2 && dist(m.x, m.y, pl.x, pl.y) > 62)) m.armed = true;
      if (m.t > 150) { this.mines.splice(i, 1); continue; }
      if (!m.armed) continue;

      let trigger = null;
      for (const v of game.vehicleGrid.queryCircle(m.x, m.y, 34, this._q)) {
        if (v.dead) continue;
        if (dist(v.x, v.y, m.x, m.y) < 32) { trigger = v; break; }
      }
      if (!trigger) {
        for (const p of game.pedGrid.queryCircle(m.x, m.y, 20, this._q)) {
          if (!p.dead && dist(p.x, p.y, m.x, m.y) < 18) { trigger = p; break; }
        }
      }
      if (!trigger && pl.onFoot && !pl.dying && dist(pl.x, pl.y, m.x, m.y) < 18) trigger = pl;
      if (trigger) {
        explode(game, m.x, m.y, m.spec, m.owner);
        this.mines.splice(i, 1);
      }
    }
  }

  updateFires(dt, game) {
    const pl = game.player;
    // It doesn't rain inside a building: a pool in a 노래방 isn't put out by the
    // storm outside.
    const rain = game.indoors ? 0 : game.dayCycle.rain;
    // With the fire spread there are twenty pools, not one: at 26 particles a
    // second each they alone take 346 of `fx`'s 420 slots, and the first
    // explosion pushes out tracers and blood. It isn't the frame rate (measured:
    // the same), it's the shared cap. Below ten pools nothing changes.
    const flame = 26 * Math.min(1, 10 / Math.max(1, this.fires.length));
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i];
      f.life -= dt * (1 + rain * rain * RAIN_DOUSE);
      if (f.life <= 0) { this.fires.splice(i, 1); continue; }

      f.spread -= dt;
      if (f.spread <= 0) {
        f.spread = SPREAD_EVERY;
        this.trySpread(f, game, rain);
      }

      // Under the water the pool smokes: it's the sign that it's going out, and without it
      // it would just look as if the fire lasted less by magic.
      if (rain > RAIN_STOP && Math.random() < dt * 7) game.fx.addSmoke(f.x, f.y, 1, 1.1);

      // Flames: few particles per pool, but continuous.
      if (Math.random() < dt * flame) {
        const a = Math.random() * 6.283;
        const rr = Math.sqrt(Math.random()) * f.r * 0.85;
        game.fx.addParticle({
          type: 'fire',
          x: f.x + Math.cos(a) * rr, y: f.y + Math.sin(a) * rr,
          vx: (Math.random() - 0.5) * 24, vy: (Math.random() - 0.5) * 24,
          r: 4 + Math.random() * 9,
          life: 0.3 + Math.random() * 0.45, maxLife: 0.75,
          color: Math.random() < 0.3 ? '255,220,120' : '255,140,44',
        });
      }

      f.tick -= dt;
      if (f.tick > 0) continue;
      f.tick = FIRE_TICK;
      const bite = f.dps * FIRE_TICK * clamp(f.life / 2, 0.35, 1);
      for (const p of game.pedGrid.queryCircle(f.x, f.y, f.r, this._q)) {
        if (p.dead) continue;
        const d = dist(p.x, p.y, f.x, f.y);
        if (d > f.r) continue;
        const dx = (p.x - f.x) / (d || 1);
        const dy = (p.y - f.y) / (d || 1);
        game.damagePed(p, bite, dx, dy, f.owner, 0);
      }
      for (const v of game.vehicleGrid.queryCircle(f.x, f.y, f.r + 30, this._q)) {
        if (v.dead || dist(v.x, v.y, f.x, f.y) > f.r + 24) continue;
        game.damageVehicle(v, bite * 0.85, v.x, v.y, f.owner);
        // A burning car sets the tarmac under it alight: that's how
        // fire crosses a row of parked cars instead of stopping at the
        // first bumper. Only when the bodywork is half gone, or merely brushing
        // a van would double the fire.
        if (!v.dead && rain <= RAIN_STOP && v.hp < (VEHICLE_TYPES[v.kind].hp || 120) * 0.45
          && Math.random() < 0.5 && this.canBurn(game, v.x, v.y, f.r * SPREAD_R)) {
          this.ignite(v.x, v.y, f.r * SPREAD_R, f.maxLife * SPREAD_LIFE, f.dps * 0.85, f.owner, f.gen + 1);
          game.fx.addScorch(v.x, v.y, f.r * 0.5);
        }
      }
      const d = dist(pl.x, pl.y, f.x, f.y);
      if (pl.onFoot && !pl.dying && d < f.r) {
        game.damagePlayer(bite, (pl.x - f.x) / (d || 1), (pl.y - f.y) / (d || 1), f.owner);
      }
    }
  }

  /**
   * One pool lights another next to it. There are three brakes and all three
   * are needed: the cap on the total, the child weaker than its mother (the fire
   * burns itself out, not only when it hits the cap) and the minimum distance
   * between two pools — without the last one the fire piles up where it is instead
   * of walking, and twenty overlapping pools are a single pool doing 20× damage.
   */
  trySpread(f, game, rain) {
    if (rain > RAIN_STOP || this.fires.length >= MAX_FIRES) return;
    // A pool on its last flicker doesn't catch anything any more.
    if (f.life < f.maxLife * 0.4 || f.r < 24) return;
    const life = f.maxLife * SPREAD_LIFE;
    if (life < 1.8) return;
    const r = f.r * SPREAD_R;
    const a = Math.random() * 6.2832;
    const x = f.x + Math.cos(a) * f.r * 0.95;
    const y = f.y + Math.sin(a) * f.r * 0.95;
    if (!this.canBurn(game, x, y, r)) return;
    this.ignite(x, y, r, life, f.dps * 0.85, f.owner, f.gen + 1);
    game.fx.addScorch(x, y, r * 0.7);
    game.alarm(x, y, 240, f.owner);
  }

  /**
   * Where fire can catch: not on water, not inside a wall, not on top of
   * a pool already there. It works identically inside a building — `game.area()` is
   * the floor plan, and a partition stops the flames like a façade.
   */
  canBurn(game, x, y, r) {
    const area = game.area();
    if (x < area.x0 || x > area.x1 || y < area.y0 || y > area.y1) return false;
    if (!game.indoors && game.city.isWater(x, y)) return false;
    for (const s of area.grid.queryRect(x - 10, y - 10, 20, 20, this._q2)) {
      if (s.vehicleOnly) continue;
      if (circleRectPush(x, y, 6, s)) return false;
    }
    const min = (r * 0.72) ** 2;
    for (const o of this.fires) {
      if ((o.x - x) ** 2 + (o.y - y) ** 2 < min) return false;
    }
    return true;
  }
}

/**
 * Shock wave. Damage drops linearly with radius and applies to pedestrians, player and
 * vehicles: a car caught full on blows up in turn, and the chains arise by themselves.
 */
export function explode(game, x, y, spec, source = null) {
  const r = spec.blast ? spec.blast.r : 120;
  const dmg = spec.blast ? spec.blast.dmg : 120;
  const pl = game.player;

  game.fx.addExplosion(x, y);
  game.fx.addScorch(x, y, r * 0.6);
  game.fx.addSmoke(x, y, 10, 2.6);
  game.audio?.explosion(x, y, clamp(r / 155, 0.5, 1.3));
  const pd = dist(x, y, pl.x, pl.y);
  if (pd < 1100) game.camera.addShake(clamp(24 * (1 - pd / 1100), 3, 24));

  for (const p of game.pedGrid.queryCircle(x, y, r)) {
    if (p.dead) continue;
    const d = dist(p.x, p.y, x, y);
    if (d > r) continue;
    const f = 1 - d / r;
    const l = d || 1;
    game.damagePed(p, dmg * f, (p.x - x) / l, (p.y - y) / l, source, 240 * f + 60);
  }

  for (const v of game.vehicleGrid.queryCircle(x, y, r + 40)) {
    if (v.dead) continue;
    const d = dist(v.x, v.y, x, y);
    if (d > r + 30) continue;
    const f = 1 - d / (r + 30);
    v.awake = true;
    // Push on the car: a saloon hit by the wave really moves.
    const l = d || 1;
    v.vx += ((v.x - x) / l) * 210 * f;
    v.vy += ((v.y - y) / l) * 210 * f;
    v._hit = true;
    game.damageVehicle(v, dmg * f * 0.95, v.x, v.y, source);
  }

  if (!pl.dying && pd < r) {
    const f = 1 - pd / r;
    const l = pd || 1;
    // Shut in a car you take less: the bodywork stops something.
    game.damagePlayer(dmg * f * (pl.onFoot ? 1 : 0.45), (pl.x - x) / l, (pl.y - y) / l, source);
  }

  game.alarm(x, y, 900, source);
  game.stats.blasts = (game.stats.blasts || 0) + 1;
}
