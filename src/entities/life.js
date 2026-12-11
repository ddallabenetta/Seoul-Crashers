// Korea's life: what the inhabitants do when it isn't the player who
// makes it happen. Five things, and they all live in here — air and sea
// traffic with someone at the controls, countryside that works and goes home, knots of
// people chatting, robberies and gang wars with the squad car arriving to
// spoil everyone's party.
//
// Three choices explain the file:
//
// 1. **No new entities.** A pilot is a vehicle in `game.vehicles` with an
//    `ai.mode`; a robber is a pedestrian in `game.peds` with the `errand` state.
//    A second type of inhabitant would have meant redoing rendering, collisions,
//    radial sorting, audio and streaming — and none of the five things above
//    needs anything a pedestrian or a vehicle can't already do.
// 2. **A single state for whoever has a task.** `errand` knows nothing about robberies:
//    it asks `LifeSystem.order` where to go and how fast, exactly as the
//    `duty` state asks `police.copBehavior`. This file's four figures
//    (robber, raider, defender, neighbourhood officer) all live in
//    there, and `pedestrians.js` doesn't know they exist.
// 3. **The events' police aren't the player's police.** `PoliceSystem`
//    works on a single target — you — and widening it to N targets would have brought
//    wanted level, siege, arrest, spikes and sirens back into play. Here only
//    what's already generic is reused (`followRoads`, `snapToRoad`) and a separate list
//    of units is kept: dispatch doesn't even know they exist.
import { Rng } from '../core/rng.js';
import { createVehicle } from './vehicle.js';
import { createPed } from './pedestrians.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { GANGS } from '../world/districts.js';
import { lanePoint, laneCount } from '../world/roadgraph.js';
import { WEAPONS, shoot, meleeSwing, hasLineOfSight } from './weapons.js';
import { circleRectPush, clamp, dist } from '../core/math.js';

// How many vehicles with a pilot on board. The caps are deliberately low: a plane
// passing is an event, three planes together are a military airfield.
const MAX_AIR = 2;
const MAX_BOATS = 3;
// Gatherings and news events standing at the same time. Two are already plenty: the
// player can watch only one at a time.
const MAX_CROWDS = 2;
const MAX_EVENTS = 2;
// Farmhands in the fields, in total. The countryside is empty by trade: filling it
// like a Myeongdong pavement would turn it into suburbs.
const MAX_FARMERS = 8;

// Cruising altitudes. The aircraft lives in the buildings' projection (§3), so
// the altitude is also how far it's seen detached from its own shadow: below 260 px
// an airliner looks like a model resting on the rooftops.
const PLANE_Z = [300, 400];
const HELI_Z = [165, 235];

// Staging distances. An event happening beyond 1,500 px is seen by nobody and
// costs the same; below 400 px it appears in your face.
const EVENT_MIN = 420;
const EVENT_MAX = 1200;

const TAU = Math.PI * 2;

/** True if the point is outside the framed rectangle (with margin). */
function outsideView(game, x, y, margin = 60) {
  const b = game.camera.bounds(margin);
  return x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h;
}

/** Alive, present and still in role: anyone who receives a target goes through here. */
function alive(p) {
  return !!p && !p.dead && !p.gone;
}

export class LifeSystem {
  constructor(city, rng) {
    this.city = city;
    // Its own rng: drawing from the game's would shift traffic and pedestrian
    // streaming every time a plane takes off.
    this.rng = rng || new Rng(20260808);
    this.air = [];
    this.boats = [];
    this.farmers = [];
    this.tractors = [];
    this.crowds = [];
    this.events = [];
    // The events' squad cars. It's a flat list of vehicles — not of units —
    // because `audio.updatePolice` goes over it to make us hear the siren.
    this.units = [];
    this.airT = 6;
    this.boatT = 3;
    this.crowdT = 5;
    this.eventT = 22;
    this.ruralT = 0;
    this.chatT = 0;
    this.tmp = {};
    this._foes = [];   // scratch: the list of enemies, asked for by each one every frame
    this._pt = { x: 0, y: 0, onFoot: true };
  }

  // --- loop ------------------------------------------------------------------
  update(dt, game) {
    this.updateAir(dt, game);
    this.updateMarine(dt, game);
    this.updateRural(dt, game);
    this.updateCrowds(dt, game);
    this.updateEvents(dt, game);
    this.updateUnits(dt, game);
  }

  /**
   * Driving command for one of this file's vehicles. `traffic.driveAI` calls it
   * when it finds an `ai.mode`: the physics stays everyone else's, only
   * who writes throttle and steering changes.
   */
  drive(v, dt, game) {
    switch (v.ai.mode) {
      case 'air': this.driveAir(v, dt, game); break;
      case 'marine': this.driveMarine(v, dt, game); break;
      case 'field': this.driveField(v, dt, game); break;
      case 'flee': this.driveFlee(v, dt, game); break;
      default: v.throttle = 0; v.steer = 0; break;
    }
  }

  /**
   * Once the world is emptied (new game, save loaded, train) nothing is left
   * standing: the lists hold references to vehicles and pedestrians that are about
   * to stop existing, and a surviving event would keep giving orders
   * to ghosts.
   */
  clear(game) {
    for (const v of [...this.air, ...this.boats, ...this.tractors, ...this.units]) {
      this.removeVehicle(v, game);
    }
    this.air.length = 0;
    this.boats.length = 0;
    this.tractors.length = 0;
    this.units.length = 0;
    for (const p of this.farmers) p.gone = true;
    this.farmers.length = 0;
    for (const c of this.crowds) this.dissolve(c);
    this.crowds.length = 0;
    for (const ev of this.events) this.endEvent(ev, game, true);
    this.events.length = 0;
    this.airT = 6;
    this.boatT = 3;
    this.crowdT = 5;
    this.eventT = 22;
  }

  removeVehicle(v, game) {
    if (!v) return;
    v.protect = false;
    v.siren = false;
    if (v.driver === 'player') return;
    this.freeSpot(v);
    const i = game.vehicles.indexOf(v);
    if (i >= 0) game.vehicles.splice(i, 1);
  }

  /** A parking bay left taken by a ghost is never freed again (§4). */
  freeSpot(v) {
    if (!v || !v.spot) return;
    v.spot.taken = false;
    v.spot = null;
  }

  /** Line for the debug panel (F3). */
  get info() {
    return `life ${this.air.length}a ${this.boats.length}b ${this.farmers.length}c`
      + ` · ${this.crowds.length}rad ${this.events.length}ev ${this.units.length}u`;
  }

  // --- flight ----------------------------------------------------------------
  /**
   * Air traffic. Two different things with the same physics: a **flyover**, which
   * crosses the field of view at cruising altitude and doesn't touch the ground, and
   * **airport movement**, which exists only if a runway is within reach. The first
   * gives the map a sky, the second shows that that strip
   * of asphalt in the middle of the paddy fields is a runway.
   */
  updateAir(dt, game) {
    const pl = game.player;
    for (let i = this.air.length - 1; i >= 0; i--) {
      const v = this.air[i];
      const lost = v.dead || v.driver !== 'ai' || dist(v.x, v.y, pl.x, pl.y) > 4200;
      if (lost) {
        this.air.splice(i, 1);
        // An aircraft stolen in mid-air isn't deleted from under the player's
        // feet: it's left as it is and only control over it is lost.
        if (v.driver !== 'player') this.removeVehicle(v, game);
      }
    }
    this.airT -= dt;
    if (this.airT > 0 || this.air.length >= MAX_AIR || game.indoors) return;
    this.airT = this.rng.range(14, 34);
    const rw = this.nearestRunway(pl.x, pl.y);
    if (rw && dist(rw.cx, rw.cy, pl.x, pl.y) < 3000 && this.rng.chance(0.65)) {
      this.spawnAirportMove(game, rw);
    } else {
      this.spawnOverflight(game);
    }
  }

  /** Nearest runway, with centre and axis already computed. */
  nearestRunway(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const r of this.city.runways || []) {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const d = (cx - x) ** 2 + (cy - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { r, cx, cy, horiz: r.horiz, len: r.horiz ? r.w : r.h };
      }
    }
    return best;
  }

  makeAircraft(game, kind, x, y, angle, z) {
    const v = createVehicle(kind, x, y, angle, this.rng.int(0, 9));
    v.driver = 'ai';
    v.z = z;
    v.protect = true;   // traffic streaming doesn't touch whoever is flying
    v.lightsOn = game.isNight;
    v.ai = { mode: 'air', phase: 'cruise', course: angle, t: 0, apron: null, cruiseZ: z };
    game.vehicles.push(v);
    this.air.push(v);
    return v;
  }

  /** A plane (or a helicopter) that just passes: it comes in from one side and goes out the other. */
  spawnOverflight(game) {
    const pl = game.player;
    const heli = this.rng.chance(0.4);
    const kind = heli ? 'heli' : 'plane';
    const a = this.rng.range(0, TAU);
    const R = 2600;
    const x = pl.x + Math.cos(a) * R;
    const y = pl.y + Math.sin(a) * R;
    if (x < 200 || y < 200 || x > this.city.w - 200 || y > this.city.h - 200) return null;
    // A route that passes *beside* the player instead of at them: a trajectory
    // aimed at the camera reads as an attack, not as traffic.
    const off = this.rng.range(-700, 700);
    const course = Math.atan2(pl.y - y + Math.cos(a) * off, pl.x - x - Math.sin(a) * off);
    const z = heli ? this.rng.range(HELI_Z[0], HELI_Z[1]) : this.rng.range(PLANE_Z[0], PLANE_Z[1]);
    const v = this.makeAircraft(game, kind, x, y, course, z);
    const spec = VEHICLE_TYPES[kind];
    v.speed = spec.topSpeed * (heli ? 0.55 : 0.72);
    v.vx = Math.cos(course) * v.speed;
    v.vy = Math.sin(course) * v.speed;
    return v;
  }

  /**
   * Take-off or landing. They're the same straight line — the runway's axis — travelled
   * in the two directions: what changes is who commands the altitude. On take-off the
   * nose is held straight until rotation speed is reached; on landing you
   * descend on the axis and brake, then taxi to the apron and park.
   */
  spawnAirportMove(game, rw) {
    const horiz = rw.horiz;
    const axis = horiz ? 0 : Math.PI / 2;
    const half = rw.len / 2;
    const dirSign = this.rng.chance(0.5) ? 1 : -1;
    const course = axis + (dirSign > 0 ? 0 : Math.PI);
    const ux = Math.cos(course);
    const uy = Math.sin(course);
    const departure = this.rng.chance(0.5);

    if (departure) {
      const v = this.makeAircraft(game, 'plane', rw.cx - ux * half * 0.92, rw.cy - uy * half * 0.92, course, 0);
      v.ai.phase = 'roll';
      v.ai.course = course;
      v.ai.rw = rw;
      // Whoever takes off doesn't stop at the altitude where they stopped climbing: they climb to
      // cruise like anyone else, and only there do they become a dot.
      v.ai.cruiseZ = this.rng.range(PLANE_Z[0], PLANE_Z[1]);
      return v;
    }
    // On final: off the runway, high and already aligned. `driveAir` does the descent.
    const v = this.makeAircraft(game, 'plane', rw.cx - ux * (half + 1900), rw.cy - uy * (half + 1900), course, 250);
    v.ai.phase = 'final';
    v.ai.course = course;
    v.ai.rw = rw;
    v.speed = VEHICLE_TYPES.plane.rotate * 1.25;
    v.vx = ux * v.speed;
    v.vy = uy * v.speed;
    return v;
  }

  driveAir(v, dt, game) {
    const ai = v.ai;
    const spec = VEHICLE_TYPES[v.kind];
    ai.t += dt;
    // The nose always follows the route: none of these phases turns.
    let diff = ai.course - v.angle;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    v.steer = clamp(diff * 2.2, -1, 1);
    v.handbrake = false;

    switch (ai.phase) {
      case 'roll': {
        // Take-off run: full throttle until it lifts, then climb.
        v.throttle = 1;
        v.climb = Math.abs(v.speed) > spec.rotate ? 1 : 0;
        if (v.z > 200) { ai.phase = 'cruise'; ai.rw = null; }
        break;
      }
      case 'final': {
        // Descent on the axis: aim at the threshold and hold approach
        // speed. Below 12 px of altitude you've landed.
        const target = spec.rotate * 1.15;
        v.throttle = v.speed < target ? 0.5 : -0.2;
        v.climb = v.z > 4 ? -1 : 0;
        if (v.z <= 4) {
          ai.phase = 'rollout';
          ai.apron = this.apronPoint(ai.rw);
        }
        break;
      }
      case 'rollout': {
        v.throttle = -1;
        v.climb = 0;
        if (Math.abs(v.speed) < 55) ai.phase = 'taxi';
        break;
      }
      case 'taxi': {
        // Taxiing to the apron: straight, slow and without ceremony. Once there, the
        // aircraft stops belonging to this file and becomes one of the stationary vehicles
        // anyone can steal — exactly like those placed at boot.
        const ap = ai.apron;
        if (!ap) { this.park(v, game); break; }
        const d = dist(v.x, v.y, ap.x, ap.y);
        let a = Math.atan2(ap.y - v.y, ap.x - v.x) - v.angle;
        while (a > Math.PI) a -= TAU;
        while (a < -Math.PI) a += TAU;
        v.steer = clamp(a * 2, -1, 1);
        v.throttle = Math.abs(v.speed) < 70 ? 0.35 : 0;
        v.climb = 0;
        if (d < 90 || ai.t > 150) this.park(v, game);
        break;
      }
      default: {
        // Cruise: climb until you reach altitude, then hold everything
        // and leave the scene by yourself.
        v.throttle = Math.abs(v.speed) < spec.topSpeed * 0.66 ? 0.6 : 0.1;
        v.climb = v.z < ai.cruiseZ - 20 ? 1 : 0;
        break;
      }
    }
  }

  /** Centre of the apron served by a runway, if there's one nearby. */
  apronPoint(rw) {
    if (!rw) return null;
    let best = null;
    let bestD = Infinity;
    for (const a of this.city.aprons || []) {
      const cx = a.x + a.w / 2;
      const cy = a.y + a.h / 2;
      const d = (cx - rw.cx) ** 2 + (cy - rw.cy) ** 2;
      if (d < bestD) { bestD = d; best = { x: cx, y: cy }; }
    }
    return bestD < 3000 * 3000 ? best : null;
  }

  /** End of the run: the aircraft stays there stationary, like those placed at boot. */
  park(v, game) {
    const i = this.air.indexOf(v);
    if (i >= 0) this.air.splice(i, 1);
    v.driver = null;
    v.ai = null;
    v.throttle = 0;
    v.steer = 0;
    v.climb = 0;
    v.handbrake = true;
    v.moored = true;
    v.protect = true;
  }

  // --- water -----------------------------------------------------------------
  /**
   * Boats with someone at the helm. There's no graph on water, so there's
   * nothing to follow: they navigate by sight, feeling the water ahead of the bow and
   * aiming at a waypoint chosen **because it can be reached** — the route is
   * checked by sampling `isWater` along the segment, which is the only nautical
   * chart this game has.
   */
  updateMarine(dt, game) {
    const pl = game.player;
    for (let i = this.boats.length - 1; i >= 0; i--) {
      const v = this.boats[i];
      const lost = v.dead || v.driver !== 'ai' || dist(v.x, v.y, pl.x, pl.y) > 3400;
      if (lost) {
        this.boats.splice(i, 1);
        if (v.driver !== 'player') this.removeVehicle(v, game);
      }
    }
    this.boatT -= dt;
    if (this.boatT > 0 || this.boats.length >= MAX_BOATS || game.indoors) return;
    this.boatT = this.rng.range(6, 16);
    this.spawnBoat(game);
  }

  spawnBoat(game) {
    const pl = game.player;
    const spot = this.waterNear(game, pl.x, pl.y, 900, 2000, 26);
    if (!spot) return null;
    if (!outsideView(game, spot.x, spot.y, 120)) return null;
    const kind = this.rng.chance(0.3) ? 'ferry' : 'boat';
    const v = createVehicle(kind, spot.x, spot.y, this.rng.range(0, TAU), this.rng.int(0, 9));
    v.driver = 'ai';
    v.protect = true;
    v.lightsOn = game.isNight;
    v.ai = { mode: 'marine', wpX: 0, wpY: 0, t: 0, jamT: 0, recoverT: 0, turn: this.rng.chance(0.5) ? 1 : -1 };
    game.vehicles.push(v);
    this.boats.push(v);
    this.marineWaypoint(v, game);
    return v;
  }

  /** A water point at a useful distance from (x,y), or null. */
  waterNear(game, x, y, minD, maxD, tries = 18) {
    const city = this.city;
    for (let i = 0; i < tries; i++) {
      const a = this.rng.range(0, TAU);
      const d = this.rng.range(minD, maxD);
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      if (px < 120 || py < 120 || px > city.w - 120 || py > city.h - 120) continue;
      if (!(city.isNavigable || city.isWater).call(city, px, py)) continue;
      return { x: px, y: py };
    }
    return null;
  }

  /** Is the route navigable? Eight samples: a shoal narrower than that doesn't exist. */
  waterPath(x0, y0, x1, y1) {
    const city = this.city;
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      if (!(city.isNavigable || city.isWater).call(city, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  marineWaypoint(v, game) {
    const ai = v.ai;
    ai.t = 0;
    // Going straight is preferred: fourteen candidates sorted by deviation from the
    // bow, and the first that leads somewhere is taken. Choosing the farthest
    // would give perfect routes and impossible turns.
    for (let i = 0; i < 14; i++) {
      const spread = i === 0 ? 0 : this.rng.range(-1.5, 1.5);
      const a = v.angle + spread;
      const d = this.rng.range(600, 1100);
      const px = v.x + Math.cos(a) * d;
      const py = v.y + Math.sin(a) * d;
      if (px < 120 || py < 120 || px > this.city.w - 120 || py > this.city.h - 120) continue;
      if (!this.waterPath(v.x, v.y, px, py)) continue;
      ai.wpX = px;
      ai.wpY = py;
      return;
    }
    // No way out ahead: tack and try again on the next round.
    ai.wpX = v.x - Math.cos(v.angle) * 200;
    ai.wpY = v.y - Math.sin(v.angle) * 200;
  }

  driveMarine(v, dt, game) {
    const ai = v.ai;
    const city = this.city;
    ai.t += dt;
    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -0.7;
      v.steer = ai.turn;
      if (ai.recoverT <= 0) this.marineWaypoint(v, game);
      return;
    }
    if (!ai.wpX || dist(v.x, v.y, ai.wpX, ai.wpY) < 140 || ai.t > 26) this.marineWaypoint(v, game);

    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    let aim = Math.atan2(ai.wpY - v.y, ai.wpX - v.x);
    // The shore isn't in the graph: it's felt for. Land ahead, turn towards the side that still
    // has water — and if neither does, always insist on the
    // same one, or you oscillate in the middle of an inlet without ever getting out.
    // How far ahead the shore is felt for. Deliberately short: the Han is 300 px wide, and a
    // sensor half a river long always finds the other bank — the boat spends its
    // life avoiding a shore it wasn't about to touch, and never gets up to
    // speed (measured: 112 px/s against 208 cruising).
    const nav = (x, y) => (city.isNavigable ? city.isNavigable(x, y) : city.isWater(x, y));
    const look = 130 + Math.abs(v.speed) * 0.35;
    if (!nav(v.x + cos * look, v.y + sin * look)) {
      const left = nav(v.x + Math.cos(v.angle - 1) * look, v.y + Math.sin(v.angle - 1) * look);
      const right = nav(v.x + Math.cos(v.angle + 1) * look, v.y + Math.sin(v.angle + 1) * look);
      if (left && !right) ai.turn = -1;
      else if (right && !left) ai.turn = 1;
      aim = v.angle + ai.turn * 1.3;
    }
    let diff = aim - v.angle;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    v.steer = clamp(diff * 2, -1, 1);
    const spec = VEHICLE_TYPES[v.kind];
    const target = spec.topSpeed * (Math.abs(diff) > 0.8 ? 0.3 : 0.62);
    v.throttle = v.speed < target ? 0.8 : 0;
    v.handbrake = false;

    // Stuck on the shore: on the water nobody passes by to move it.
    if (Math.abs(v.speed) < 16) {
      ai.jamT += dt;
      if (ai.jamT > 2.2) {
        ai.jamT = 0;
        ai.recoverT = 1.4;
        ai.turn = -ai.turn;
      }
    } else {
      ai.jamT = 0;
    }
  }

  // --- countryside -----------------------------------------------------------
  /**
   * Farmhands. A field is a painted rectangle (`block.fields`), not a solid:
   * you can stand inside it, and that's all that's needed to have someone work there.
   * The shift is set by the clock — by day you're in the field, in the evening you go home
   * and vanish behind the farmhouse door — and this is also the only way to
   * make the day-night cycle felt outside the city, where there are no signs
   * lighting up.
   */
  updateRural(dt, game) {
    const pl = game.player;
    for (let i = this.farmers.length - 1; i >= 0; i--) {
      const p = this.farmers[i];
      if (!alive(p) || (p.state !== 'work' && p.state !== 'commute')) {
        if (alive(p)) this.release(p);
        this.farmers.splice(i, 1);
      }
    }
    const working = this.workHours(game);
    // End of shift: going home. Whoever is already home is removed by `pedestrians.updatePed`.
    if (!working) {
      for (const p of this.farmers) if (p.state === 'work') p.state = 'commute';
    }
    this.updateTractors(dt, game, working);

    this.ruralT -= dt;
    if (this.ruralT > 0) return;
    this.ruralT = 1.1;
    if (!working || this.farmers.length >= MAX_FARMERS || game.indoors) return;

    const R = 1500;
    const blocks = this.city.blockGrid.queryRect(pl.x - R, pl.y - R, R * 2, R * 2);
    for (const b of blocks) {
      if (b.type !== 'rural' || !b.fields || !b.fields.length) continue;
      let here = 0;
      for (const p of this.farmers) if (p.job && p.job.block === b) here++;
      if (here >= 3) continue;
      const f = this.rng.pick(b.fields);
      const x = f.x + this.rng.range(10, Math.max(11, f.w - 10));
      const y = f.y + this.rng.range(10, Math.max(11, f.h - 10));
      const d = dist(x, y, pl.x, pl.y);
      // A field is large and clear: appearing inside it in view is noticed. It's accepted
      // only off-frame, or far enough away not to be a flash.
      if (d > R || (!outsideView(game, x, y, 60) && d < 800)) continue;
      const p = createPed(this.rng.chance(0.6) ? 'worker' : 'civil', x, y, this.rng);
      p.job = { block: b, field: f };
      p.home = this.homeOf(b);
      p.state = 'work';
      p.idleT = this.rng.range(0, 3);
      game.peds.push(p);
      this.farmers.push(p);
      return;
    }
  }

  /** Working hours: you start with the sun and knock off when it sets. */
  workHours(game) {
    const h = game.dayCycle ? game.dayCycle.hour : 12;
    return h >= 6 && h < 19;
  }

  /**
   * Where they go back to in the evening. A building on the block — the farmhouse or the barn — and
   * the point is **in front of** its outline, not inside: the pedestrian vanishes from there,
   * and it's the front door told without building one.
   */
  homeOf(block) {
    if (block._home) return block._home;
    const near = this.city.buildingGrid.queryRect(block.x, block.y, block.w, block.h);
    let best = null;
    let bestD = Infinity;
    const cx = block.x + block.w / 2;
    const cy = block.y + block.h / 2;
    for (const b of near) {
      if (b.w > 170 || b.h > 170) continue;
      const d = (b.x + b.w / 2 - cx) ** 2 + (b.y + b.h / 2 - cy) ** 2;
      if (d < bestD) { bestD = d; best = b; }
    }
    block._home = best
      ? { x: best.x + best.w / 2, y: best.y + best.h + 15 }
      : { x: cx, y: cy };
    return block._home;
  }

  /**
   * The tractor in the field. It doesn't wander: it ploughs furrows, back and forth along the long
   * side, moving one row at each headland. A tractor turning at random in
   * a field doesn't read as work, it reads as a breakdown.
   */
  updateTractors(dt, game, working) {
    const pl = game.player;
    for (let i = this.tractors.length - 1; i >= 0; i--) {
      const v = this.tractors[i];
      // At the end of the shift the tractor knocks off, but not in front of whoever is watching: a
      // vehicle that dematerialises in the middle of a field is worse than a vehicle that
      // works a quarter of an hour too long.
      const lost = v.dead || v.driver !== 'ai'
        || dist(v.x, v.y, pl.x, pl.y) > 2400
        || (!working && outsideView(game, v.x, v.y, 140));
      if (lost) {
        this.tractors.splice(i, 1);
        if (v.driver !== 'player') this.removeVehicle(v, game);
      }
    }
    if (!working || this.tractors.length >= 1 || game.indoors) return;
    const R = 1400;
    for (const b of this.city.blockGrid.queryRect(pl.x - R, pl.y - R, R * 2, R * 2)) {
      if (b.type !== 'rural' || !b.fields) continue;
      for (const f of b.fields) {
        if (f.w < 200 || f.h < 160) continue;
        const d = dist(f.x + f.w / 2, f.y + f.h / 2, pl.x, pl.y);
        if (d > R || d < 300) continue;
        const horiz = f.w >= f.h;
        const v = createVehicle('tractor', f.x + 30, f.y + 30, horiz ? 0 : Math.PI / 2, this.rng.int(0, 9));
        v.driver = 'ai';
        v.protect = true;
        v.lightsOn = game.isNight;
        v.ai = { mode: 'field', field: f, horiz, row: 0, end: 1, rows: Math.max(2, Math.floor((horiz ? f.h : f.w) / 46)) };
        game.vehicles.push(v);
        this.tractors.push(v);
        return;
      }
    }
  }

  driveField(v, dt, game) {
    const ai = v.ai;
    const f = ai.field;
    const span = ai.horiz ? f.h : f.w;
    const lane = f[ai.horiz ? 'y' : 'x'] + 24 + (ai.row % ai.rows) * ((span - 48) / ai.rows);
    const along = ai.end > 0
      ? (ai.horiz ? f.x + f.w - 26 : f.y + f.h - 26)
      : (ai.horiz ? f.x + 26 : f.y + 26);
    const tx = ai.horiz ? along : lane;
    const ty = ai.horiz ? lane : along;
    if (dist(v.x, v.y, tx, ty) < 44) {
      ai.end = -ai.end;
      ai.row++;
    }
    let diff = Math.atan2(ty - v.y, tx - v.x) - v.angle;
    while (diff > Math.PI) diff -= TAU;
    while (diff < -Math.PI) diff += TAU;
    v.steer = clamp(diff * 2.2, -1, 1);
    v.throttle = Math.abs(v.speed) < (Math.abs(diff) > 0.9 ? 42 : 78) ? 0.7 : 0;
    v.handbrake = false;
  }

  // --- gatherings ------------------------------------------------------------
  /**
   * Knots of people. None of these pedestrians is new: people already
   * passing by are taken and given a place in a circle (or in a queue in front of a door)
   * and something to say. That's why a gathering costs as much as three stationary
   * pedestrians and is never seen appearing out of nowhere.
   */
  updateCrowds(dt, game) {
    const pl = game.player;
    for (let i = this.crowds.length - 1; i >= 0; i--) {
      const c = this.crowds[i];
      c.t += dt;
      for (let k = c.members.length - 1; k >= 0; k--) {
        const p = c.members[k];
        if (alive(p) && p.state === 'gather') continue;
        // Whoever leaves also stops talking: only the `gather` state counts down
        // `talkT`, and a pedestrian torn away by a fright would be left with the
        // bubble above their head for the rest of the game.
        if (p) p.talkT = 0;
        c.members.splice(k, 1);
      }
      if (c.members.length < 2 || c.t > c.life || dist(c.x, c.y, pl.x, pl.y) > 2200) {
        this.dissolve(c);
        this.crowds.splice(i, 1);
        continue;
      }
      this.chatter(c, dt, game);
    }
    this.crowdT -= dt;
    if (this.crowdT > 0 || this.crowds.length >= MAX_CROWDS || game.indoors) return;
    this.crowdT = this.rng.range(9, 20);
    this.startCrowd(game);
  }

  dissolve(c) {
    for (const p of c.members) {
      if (!alive(p) || p.state !== 'gather') continue;
      p.state = 'walk';
      p.talkT = 0;
      p.idleT = 0;
    }
    c.members.length = 0;
  }

  /**
   * Who is talking. One at a time and never for long: two simultaneous bubbles from above
   * read as a drawing error, and a conversation in which everyone talks
   * at once isn't a conversation.
   */
  chatter(c, dt, game) {
    c.talkT -= dt;
    if (c.talkT > 0) return;
    c.talkT = this.rng.range(1.6, 3.4);
    const p = this.rng.pick(c.members);
    if (!alive(p)) return;
    for (const o of c.members) o.talkT = 0;
    p.talkT = this.rng.range(1.1, 2.2);
    // Some words are heard, not all: a crowd muttering at every line
    // becomes a continuous bed, and this is a sharp hit.
    this.chatT -= dt;
    if (this.chatT <= 0 && dist(p.x, p.y, game.player.x, game.player.y) < 620) {
      this.chatT = this.rng.range(1.5, 4);
      game.audio?.chatter(p.x, p.y, p.voice);
    }
    // Small adjustment: in a knot of people nobody stays planted on their pixel.
    for (const o of c.members) {
      if (o.slotA === undefined) continue;
      const r = c.r + this.rng.range(-4, 4);
      o.spotX = c.x + Math.cos(o.slotA) * r;
      o.spotY = c.y + Math.sin(o.slotA) * r;
    }
  }

  startCrowd(game) {
    let spot = null;
    if (this.rng.chance(0.4)) spot = this.queueSpot(game);
    if (!spot) spot = this.circleSpot(game);
    if (!spot) return null;

    // Whoever is already passing by with nothing better to do is recruited. The radius
    // is deliberately short: from three hundred pixels it takes six seconds to arrive, and
    // for six seconds the knot is three people walking towards a point.
    // Below 250, though, nobody can be recruited any more and the knots
    // don't form at all: 260 is the point where the two things fit together.
    const members = [];
    for (const p of game.pedGrid.queryCircle(spot.x, spot.y, 260)) {
      if (!alive(p) || p.cop || p.turf || p.hostile || p.panic > 0) continue;
      if (p.state !== 'walk' && p.state !== 'idle') continue;
      members.push(p);
      if (members.length >= 6) break;
    }
    if (members.length < 3) return null;

    const c = {
      x: spot.x, y: spot.y, r: spot.r, kind: spot.kind,
      members, t: 0, talkT: 1, life: this.rng.range(28, 70),
    };
    for (let i = 0; i < members.length; i++) {
      const p = members[i];
      p.state = 'gather';
      p.talkT = 0;
      if (spot.kind === 'queue') {
        // In a queue: one behind the other along the shopfront's normal, all
        // facing the door. The queue is the only gathering that has a front.
        p.slotA = undefined;
        p.spotX = spot.x + spot.nx * (i * 26) - spot.ny * this.rng.range(-5, 5);
        p.spotY = spot.y + spot.ny * (i * 26) + spot.nx * this.rng.range(-5, 5);
        p.faceA = Math.atan2(-spot.ny, -spot.nx);
      } else {
        p.slotA = (i / members.length) * TAU + this.rng.range(-0.2, 0.2);
        p.spotX = spot.x + Math.cos(p.slotA) * spot.r;
        p.spotY = spot.y + Math.sin(p.slotA) * spot.r;
        p.faceA = p.slotA + Math.PI;
      }
    }
    this.crowds.push(c);
    return c;
  }

  /** A queue in front of an open shopfront. */
  queueSpot(game) {
    const pl = game.player;
    let best = null;
    let bestD = Infinity;
    for (const s of this.city.shops || []) {
      const d = dist(s.x, s.y, pl.x, pl.y);
      if (d < 260 || d > 900 || d > bestD) continue;
      bestD = d;
      best = s;
    }
    if (!best) return null;
    return {
      kind: 'queue',
      x: best.x + best.nx * 26, y: best.y + best.ny * 26,
      nx: best.nx, ny: best.ny, r: 0,
    };
  }

  /** A huddle: a stretch of free pavement, or a courtyard's burning bin. */
  circleSpot(game) {
    const pl = game.player;
    const R = 900;
    const blocks = this.city.blockGrid.queryRect(pl.x - R, pl.y - R, R * 2, R * 2);
    for (let i = 0; i < 14; i++) {
      const b = this.rng.pick(blocks);
      if (!b || b.type === 'rural' || b.type === 'airport') continue;
      const side = this.rng.int(0, 3);
      const t = this.rng.range(0.2, 0.8);
      const m = 16;
      const x = side === 1 ? b.x + b.w - m : side === 3 ? b.x + m : b.x + t * b.w;
      const y = side === 0 ? b.y + m : side === 2 ? b.y + b.h - m : b.y + t * b.h;
      const d = dist(x, y, pl.x, pl.y);
      if (d < 220 || d > R) continue;
      return { kind: 'circle', x, y, r: this.rng.range(26, 34) };
    }
    return null;
  }

  // --- crime news ------------------------------------------------------------
  updateEvents(dt, game) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const ev = this.events[i];
      ev.t += dt;
      const far = dist(ev.x, ev.y, game.player.x, game.player.y) > 3000;
      if (ev.over || far || ev.t > ev.life) {
        this.endEvent(ev, game, far);
        this.events.splice(i, 1);
        continue;
      }
      if (ev.kind === 'rob') this.updateRobbery(ev, dt, game);
      else this.updateWar(ev, dt, game);
    }
    this.eventT -= dt;
    if (this.eventT > 0 || this.events.length >= MAX_EVENTS || game.indoors) return;
    this.eventT = this.rng.range(26, 55);
    if (this.rng.chance(0.45) && this.startWar(game)) return;
    this.startRobbery(game);
  }

  /**
   * A point on foot beside the getaway car, not on top of it. The robbers spawned at
   * ±26 px from the centre, that is inside the body (the solid circle reaches 22), and
   * when the shortest side to get out of it faced a wall they stayed stuck between
   * wall and bodywork for the whole robbery: it was the cause of `dentroLamiera` in
   * `walkers-census` (§5.36). The side is tried first, then nose and tail.
   */
  besideCar(car, i, game) {
    const spec = VEHICLE_TYPES[car.kind];
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    const side = i % 2 ? -1 : 1;
    const w = spec.wid * 0.5 + 18, l = spec.len * 0.5 + 18;
    const cands = [[0, side * w], [0, -side * w], [l, 0], [-l, 0]];
    for (const [f, s] of cands) {
      const x = car.x + cos * f - sin * s;
      const y = car.y + sin * f + cos * s;
      let free = true;
      for (const o of this.city.solidGrid.queryRect(x - 14, y - 14, 28, 28)) {
        if (!o.vehicleOnly && circleRectPush(x, y, 9, o)) { free = false; break; }
      }
      // Nor inside another body: two stationary cars touching can't be seen, and the
      // pedestrian born where they overlap doesn't get out.
      for (const o of free ? game.vehicleGrid.queryCircle(x, y, 90) : []) {
        if (o === car) continue;
        const os = VEHICLE_TYPES[o.kind];
        if (os && Math.hypot(o.x - x, o.y - y) < os.len * 0.5 + 12) { free = false; break; }
      }
      if (free) return { x, y };
    }
    return { x: car.x - sin * w * side, y: car.y + cos * w * side };
  }

  /** Whoever was inside an event and has left it goes back to being any passer-by. */
  release(p) {
    p.ev = null;
    p.role = null;
    p.aggro = null;
    p.job = null;
    p.home = null;
    p.talkT = 0;
    if (p.state === 'errand' || p.state === 'work' || p.state === 'commute' || p.state === 'gather') {
      p.state = p.turf ? 'guard' : 'walk';
    }
  }

  endEvent(ev, game, hard) {
    ev.over = true;
    for (const p of ev.crew || []) {
      if (!alive(p)) continue;
      this.release(p);
      if (hard) p.gone = true;
      else p.panic = 3;
    }
    for (const p of ev.guards || []) {
      if (alive(p)) this.release(p);
    }
    for (const u of ev.units || []) this.dropUnit(u, game, hard);
    if (ev.car && ev.car.driver !== 'player') {
      // The getaway car stays in the street like any other piece of bodywork: deleting it
      // before the eyes of whoever was chasing it would be worse than the opposite.
      ev.car.protect = false;
      if (ev.car.ai && ev.car.ai.mode === 'flee') {
        ev.car.ai = null;
        ev.car.driver = null;
        ev.car.handbrake = true;
      }
      if (hard) this.removeVehicle(ev.car, game);
    }
  }

  // --- robbery ----------------------------------------------------------------
  /**
   * 강도. Four beats: you reach the shopfront, fire a shot in the air (and it's
   * that shot that makes the street flee, without a line of code for it), go
   * back to the car and flee. The squad car arrives while you're still inside the
   * shop, which is the only way to show the player *the whole* scene
   * instead of just the ending.
   */
  startRobbery(game) {
    const pl = game.player;
    // The nearest shopfront isn't enough: if there's nowhere around it to leave
    // the getaway car nothing gets robbed, and the job falls through over a town-planning
    // detail. The first candidates are checked in order of distance.
    const shops = [];
    for (const s of this.city.shops || []) {
      const d = dist(s.x, s.y, pl.x, pl.y);
      if (d < EVENT_MIN || d > EVENT_MAX) continue;
      if (!outsideView(game, s.x, s.y, 40)) continue;
      shops.push({ s, d });
    }
    if (!shops.length) return null;
    shops.sort((a, b) => a.d - b.d);
    let shop = null;
    let road = null;
    for (let i = 0; i < Math.min(6, shops.length); i++) {
      road = this.getawaySpot(game, shops[i].s);
      if (road) { shop = shops[i].s; break; }
    }
    if (!shop) return null;
    const car = createVehicle(this.rng.chance(0.5) ? 'van' : 'sedan', road.x, road.y, road.angle, this.rng.int(0, 9));
    car.driver = null;
    car.handbrake = true;
    car.protect = true;
    car.lightsOn = game.isNight;
    if (road.spot) { car.spot = road.spot; road.spot.taken = true; }
    game.vehicles.push(car);

    const ev = {
      kind: 'rob', x: shop.x, y: shop.y, shop, car,
      crew: [], units: [], phase: 'arrive', t: 0, phaseT: 0, life: 150, over: false,
      dispatched: false, told: false,
    };
    const n = this.rng.int(1, 2);
    for (let i = 0; i < n; i++) {
      const at = this.besideCar(car, i, game);
      const p = createPed('gangster', at.x + this.rng.range(-4, 4), at.y + this.rng.range(-4, 4), this.rng);
      p.armed = true;
      p.role = 'robber';
      p.ev = ev;
      p.state = 'errand';
      p.fireT = this.rng.range(0.3, 1);
      game.peds.push(p);
      ev.crew.push(p);
    }
    this.events.push(ev);
    return ev;
  }

  updateRobbery(ev, dt, game) {
    ev.phaseT += dt;
    const live = ev.crew.filter((p) => alive(p) && p.state === 'errand');
    if (!live.length) { ev.over = true; return; }

    switch (ev.phase) {
      case 'arrive': {
        const door = ev.shop;
        const at = live.every((p) => dist(p.x, p.y, door.x + door.nx * 20, door.y + door.ny * 20) < 46);
        if (at || ev.phaseT > 25) {
          ev.phase = 'rob';
          ev.phaseT = 0;
          // The shot in the air: `shoot` already calls `game.alarm`, so the street
          // empties by itself. It's also the moment the player understands, from
          // two blocks away, that something is happening.
          const p = live[0];
          const a = Math.atan2(door.ny, door.nx);
          p.angle = a;
          shoot(game, p, WEAPONS.pistol, p.x + Math.cos(a) * 13, p.y + Math.sin(a) * 13, a, { spreadMul: 3 });
          // The business's name goes after the colon and not inside the sentence:
          // `BUSINESSES` has labels like “diner” or “arcade”, and any article
          // written here (“a”/“an”) would be wrong half the time.
          this.tell(game, ev, `강도 — robbery in progress: ${ev.shop.hangul} ${ev.shop.name}`);
        }
        break;
      }
      case 'rob': {
        if (ev.phaseT > 2 && !ev.dispatched) {
          ev.dispatched = true;
          this.spawnUnit(game, ev);
        }
        if (ev.phaseT > this.robTime(ev)) {
          ev.phase = 'escape';
          ev.phaseT = 0;
        }
        break;
      }
      case 'escape': {
        // If the getaway doesn't start within forty seconds it never will: whoever is
        // left drops the job and runs off on foot like anyone else.
        if (ev.phaseT > 40) { ev.over = true; break; }
        // Whoever reaches the car door gets in and vanishes: the scene is the car pulling away,
        // not two silhouettes slipping inside a body.
        for (const p of live) {
          if (!ev.car || ev.car.dead || dist(p.x, p.y, ev.car.x, ev.car.y) > 34) continue;
          p.gone = true;
          ev.boarded = (ev.boarded || 0) + 1;
        }
        const still = ev.crew.filter((p) => alive(p) && p.state === 'errand');
        if (!still.length) {
          if (ev.boarded && ev.car && !ev.car.dead && ev.car.driver === null) {
            ev.car.driver = 'ai';
            ev.car.handbrake = false;
            // The bay is freed now, not when the car disappears: as long as it stays
            // `taken` traffic doesn't park there any more, and `countParked`
            // counts a car that is fleeing as parked.
            this.freeSpot(ev.car);
            ev.car.ai = { mode: 'flee', t: 0 };
            ev.car.copAi = { edge: null, dir: 1, lane: 0, s: 0, jamT: 0, recoverT: 0, recoverSteer: 1, fireT: 0 };
            ev.phase = 'chase';
            ev.phaseT = 0;
            ev.life = Math.min(ev.life, ev.t + 60);
          } else {
            ev.over = true;
          }
        }
        break;
      }
      default: {
        // Fleeing with the squad car behind: the event lives as long as the car is alive and
        // within sight. Then the street takes it back.
        if (!ev.car || ev.car.dead || ev.car.driver === 'player') ev.over = true;
        break;
      }
    }
  }

  /**
   * Where the getaway car waits. **Not in the middle of the lane**: a stationary
   * body on a 76 px street closes the road, civilian traffic brakes
   * behind it (`senseAhead`) and in twenty seconds there's a queue across half the neighbourhood —
   * seen on screen, and it's the worst way a staged scene can
   * spoil the game around it.
   *
   * First the real bays traffic already uses (courtyards and alleys): they're off the
   * carriageway by construction, and a car waiting in the alley behind the
   * shop is also the right scene. Only if there's none does it fall back on a
   * **boulevard**, where three lanes stay free.
   */
  getawaySpot(game, shop) {
    const spots = game.traffic ? game.traffic.parkingSpots : null;
    if (spots) {
      let best = null;
      // Short: from half a kilometre the team crosses two carriageways to
      // go and as many to come back, and whoever has a task **doesn't avoid
      // cars** (`p.panic` reset) — that is, they get run over. The job must stay
      // within the shop's block.
      let bestD = 340 * 340;
      for (const s of spots) {
        if (s.taken) continue;
        const d = (s.x - shop.x) ** 2 + (s.y - shop.y) ** 2;
        if (d >= bestD) continue;
        // The bay must also be clear of furniture, as in `spawnParkedNear`:
        // the list says where a car *fits*, not that there's no drum there.
        let blocked = false;
        for (const o of this.city.solidGrid.queryRect(s.x - 40, s.y - 40, 80, 80)) {
          if (circleRectPush(s.x, s.y, 22, o)) { blocked = true; break; }
        }
        if (blocked) continue;
        bestD = d;
        best = s;
      }
      if (best) return { x: best.x, y: best.y, angle: best.angle, spot: best };
    }
    const near = this.city.graph.edgesNear(shop.x, shop.y, 340);
    for (let i = 0; i < 14; i++) {
      const edge = this.rng.pick(near);
      if (!edge || !edge.arterial) continue;
      const dir = this.rng.chance(0.5) ? 1 : -1;
      const s = this.rng.range(20, Math.max(24, edge.len - 20));
      const pt = lanePoint(edge, dir, laneCount(edge) - 1, s, this.tmp);
      if (dist(pt.x, pt.y, shop.x, shop.y) > 340) continue;
      // Not on top of another car: the getaway car stays stationary for the whole robbery, and whoever
      // is beside it would end up inside the one already there (§5.36).
      if (game.vehicles.some((o) => dist(o.x, o.y, pt.x, pt.y) < 90)) continue;
      return { x: pt.x, y: pt.y, angle: pt.angle, spot: null };
    }
    return null;
  }

  robTime(ev) {
    if (ev.robT === undefined) ev.robT = this.rng.range(5, 9);
    return ev.robT;
  }

  /** Orders for a robber. */
  orderRobber(p, dt, game, ev) {
    const running = ev.phase === 'escape' || ev.phase === 'chase';
    // Whoever is fleeing only shoots at whoever gets in the way. With the same
    // range as while waiting (380 px) the two stood duelling with the officer from
    // one end of the street to the other, and the getaway never started: measured, a
    // full minute of shots and nobody down.
    const foe = this.pickFoe(p, game, ev, running ? 190 : 380);
    if (foe) return this.engage(p, foe, game, 150, 340);
    if (running) {
      if (!ev.car || ev.car.dead) { this.release(p); p.panic = 4; return null; }
      return { x: ev.car.x, y: ev.car.y, speed: p.baseSpeed * 2 };
    }
    const door = ev.shop;
    const tx = door.x + door.nx * 20;
    const ty = door.y + door.ny * 20;
    const d = dist(p.x, p.y, tx, ty);
    if (ev.phase === 'rob' && d < 40) {
      p.angle = Math.atan2(door.ny, door.nx);
      return { x: p.x, y: p.y, speed: 0 };
    }
    return { x: tx, y: ty, speed: p.baseSpeed * (d > 90 ? 1.8 : 1) };
  }

  // --- gang war --------------------------------------------------------------
  /**
   * 전쟁. A territory already exists, with its men inside (`pedestrians.spawnTurf`):
   * war is what happens when a handful from another gang
   * arrives. The guards don't become the player's enemies — they stay what they
   * were — they only change target for the duration of the shoot-out, and when it's over
   * whoever is left standing goes back to their patrol.
   */
  startWar(game) {
    const pl = game.player;
    let turf = null;
    let bestD = Infinity;
    for (const t of this.city.turfs || []) {
      const d = dist(t.cx, t.cy, pl.x, pl.y);
      if (d < 400 || d > 1700 || d > bestD) continue;
      bestD = d;
      turf = t;
    }
    if (!turf) return null;
    // Anyone belonging to that territory and not already doing something else. Requiring
    // `state === 'guard'` seemed safer and made the war fail at random:
    // a car pulling over is enough to send half the courtyard into `flee`, and from there
    // the return to patrol takes a few seconds. Whoever's there, is there.
    const guards = game.peds.filter((p) => alive(p) && p.turf === turf
      && !p.hostile && p.state !== 'errand');
    if (guards.length < 2) return null;
    const rival = GANGS.filter((g) => g.id !== turf.gang);
    const gang = this.rng.pick(rival);

    const ev = {
      kind: 'war', x: turf.cx, y: turf.cy, turf, gang,
      crew: [], guards: [], units: [], t: 0, life: 110, over: false,
      dispatched: false, told: false,
    };
    // The raiders come from one side only: two small groups converging from
    // opposite points read as a spawn, not as a raid.
    const a = this.rng.range(0, TAU);
    const rad = Math.max(turf.w, turf.h) * 0.6 + 130;
    for (let i = 0; i < this.rng.int(2, 3); i++) {
      const x = turf.cx + Math.cos(a) * rad + this.rng.range(-34, 34);
      const y = turf.cy + Math.sin(a) * rad + this.rng.range(-34, 34);
      const p = createPed('gangster', x, y, this.rng);
      p.armed = true;
      p.gang = gang.id;
      p.role = 'raider';
      p.ev = ev;
      p.state = 'errand';
      p.fireT = this.rng.range(0.2, 1.2);
      game.peds.push(p);
      ev.crew.push(p);
    }
    for (const g of guards) {
      g.role = 'defender';
      g.ev = ev;
      g.state = 'errand';
      g.armed = true;
      g.fireT = this.rng.range(0.4, 1.4);
      ev.guards.push(g);
    }
    this.events.push(ev);
    this.tell(game, ev, `전쟁 — ${gang.hangul} against ${turf.hangul}`);
    return ev;
  }

  updateWar(ev, dt, game) {
    // The call goes out **before** looking at who is still standing: a war
    // between two gangs is decided in about ten seconds, and with the check placed
    // afterwards the squad car never set off — when there was someone to arrest it was
    // all already over (measured: zero squad cars in three tests).
    if (!ev.dispatched && ev.t > 4) {
      ev.dispatched = true;
      this.spawnUnit(game, ev);
    }
    const raiders = ev.crew.filter((p) => alive(p) && p.state === 'errand');
    const guards = ev.guards.filter((p) => alive(p) && p.state === 'errand');
    // **Whoever wins keeps the yard** (§5.31). Before this line a war
    // made six dead and changed nothing: the tag on the ground stayed whose it was.
    // It also works the other way round — if the yard is yours and you aren't there to defend it, by
    // evening you find it belongs to another gang.
    if (!ev.taken && !guards.length && raiders.length) {
      ev.taken = true;
      game.turfs?.claim(ev.turf, ev.gang.id, game, 'war');
    }
    if (!raiders.length || !guards.length) {
      // One side is down: whoever remains takes a few seconds and then disperses.
      // If, however, the squad car is already on its way it's given time to arrive: a
      // shoot-out that breaks up a moment before the police turn the corner is
      // a wasted scene.
      ev.calmT = (ev.calmT || 0) + dt;
      if (ev.calmT > (ev.units.length ? 16 : 5)) ev.over = true;
      return;
    }
  }

  /** Orders for whoever fights in a war: raider or defender, same trade. */
  orderFighter(p, dt, game, ev) {
    const foe = this.pickFoe(p, game, ev, 700);
    if (!foe) {
      if (p.role === 'defender' && p.turf) {
        return { x: p.turf.cx, y: p.turf.cy, speed: p.baseSpeed * 0.7 };
      }
      return { x: ev.x, y: ev.y, speed: p.baseSpeed * 1.2 };
    }
    return this.engage(p, foe, game, p.role === 'defender' ? 190 : 140, 330);
  }

  // --- the events' squad cars ------------------------------------------------
  /**
   * A neighbourhood unit: a squad car and its crew. It doesn't go into
   * `police.cars` — that list is the hunt for the player, and wanted level,
   * siege and arrest end up in it. Here only `followRoads` is reused, which knows nothing about
   * targets: it's given a point and drives.
   */
  spawnUnit(game, ev) {
    const spot = this.roadPointNear(ev.x, ev.y, 1100, 520);
    if (!spot) return null;
    const v = createVehicle('police', spot.x, spot.y, spot.angle, 0);
    v.driver = 'cop';
    v.copUnit = true;
    v.siren = true;
    v.protect = true;
    v.lightsOn = game.isNight;
    v.copWeapon = 'pistol';
    v.copAi = { edge: spot.edge, dir: spot.dir, lane: spot.lane, s: spot.s, jamT: 0, recoverT: 0, recoverSteer: 1, fireT: 1 };
    v.unit = { ev, cops: [], deployed: false, arrestT: 0 };
    game.vehicles.push(v);
    this.units.push(v);
    ev.units.push(v);
    return v;
  }

  updateUnits(dt, game) {
    for (let i = this.units.length - 1; i >= 0; i--) {
      const v = this.units[i];
      const u = v.unit;
      const ev = u ? u.ev : null;
      const dead = v.dead || v.driver !== 'cop' || !ev || ev.over;
      if (dead) {
        this.units.splice(i, 1);
        if (ev) {
          const k = ev.units.indexOf(v);
          if (k >= 0) ev.units.splice(k, 1);
        }
        this.dropUnit(v, game, false);
        continue;
      }
      this.driveUnit(v, u, ev, dt, game);
    }
  }

  driveUnit(v, u, ev, dt, game) {
    const target = this.suspectPoint(ev);
    if (!target) { v.throttle = 0; v.steer = 0; v.handbrake = true; return; }

    if (u.deployed) {
      // Once the crew is out the squad car stays stationary with its lights flashing: an
      // empty squad car that keeps chasing is the trap already paid for in §4.
      v.throttle = 0;
      v.steer = 0;
      v.handbrake = true;
      u.cops = u.cops.filter((p) => alive(p) && p.state === 'errand');
      if (!u.cops.length) u.deployed = false;
      return;
    }

    const ai = v.copAi;
    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -0.6;
      v.steer = ai.recoverSteer;
      v.handbrake = false;
      if (ai.recoverT <= 0) game.police.snapToRoad(v);
      return;
    }

    const d = dist(v.x, v.y, target.x, target.y);
    // Suspects on foot and we're on top of them: from here on it's the two officers' problem.
    if (target.onFoot && d < 240) {
      v.throttle = -1;
      v.steer = 0;
      if (Math.abs(v.speed) < 55) this.deployUnit(v, u, ev, game);
      return;
    }
    game.police.followRoads(v, dt, game, target.x, target.y);

    if (Math.abs(v.speed) < 12) {
      ai.jamT += dt;
      if (ai.jamT > 1.8) {
        ai.jamT = 0;
        ai.recoverT = 0.9;
        ai.recoverSteer = this.rng.chance(0.5) ? 1 : -1;
      }
    } else {
      ai.jamT = 0;
    }
  }

  deployUnit(v, u, ev, game) {
    const spec = VEHICLE_TYPES[v.kind];
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const p = createPed('cop', v.x - sin * spec.wid * 0.9 * side, v.y + cos * spec.wid * 0.9 * side, this.rng);
      // A real `cop`: it gets the blue ring, doesn't flee from cars and if you
      // shoot it you're the one who ends up on dispatch's log. What it does *not* do is
      // go through `copBehavior`, because its state is `errand` and not `duty`: the
      // hunt for the player is something else and has another file.
      p.cop = true;
      p.armed = true;
      p.copWeapon = 'pistol';
      p.role = 'lawman';
      p.ev = ev;
      p.state = 'errand';
      p.fireT = this.rng.range(0.3, 1);
      game.peds.push(p);
      u.cops.push(p);
    }
    v.handbrake = true;
    v.throttle = 0;
    u.deployed = true;
  }

  dropUnit(v, game, hard) {
    const u = v.unit;
    if (u) {
      for (const p of u.cops) {
        if (!alive(p)) continue;
        this.release(p);
        if (hard) p.gone = true;
        else { p.cop = false; p.armed = false; }
      }
      u.cops.length = 0;
    }
    v.unit = null;
    v.siren = false;
    v.copUnit = false;
    v.protect = false;
    // If the player has ended up at the wheel the squad car is no longer ours:
    // writing handbrake and throttle on it would plant it for a frame.
    if (v.driver === 'player') return;
    if (v.driver === 'cop') v.driver = null;
    v.handbrake = true;
    v.throttle = 0;
    if (hard) this.removeVehicle(v, game);
  }

  /** Orders for a neighbourhood officer: close the distance and, if needed, shoot. */
  orderLawman(p, dt, game, ev) {
    const foe = this.pickFoe(p, game, ev, 900);
    if (!foe) {
      const t = this.suspectPoint(ev);
      if (!t) return { x: p.x, y: p.y, speed: 0 };
      return { x: t.x, y: t.y, speed: p.baseSpeed * 1.8 };
    }
    // Arrest instead of fire: whoever is almost down gets taken away, not finished off.
    if (foe.hp < foe.maxHp * 0.45) {
      const d = dist(p.x, p.y, foe.x, foe.y);
      if (d < 30) {
        p.arrestT = (p.arrestT || 0) + dt;
        p.angle = Math.atan2(foe.y - p.y, foe.x - p.x);
        if (p.arrestT > 1.4) {
          p.arrestT = 0;
          foe.gone = true;
          this.tell(game, ev, '체포 — taken into custody', 2);
        }
        return { x: p.x, y: p.y, speed: 0 };
      }
      p.arrestT = 0;
      return { x: foe.x, y: foe.y, speed: p.baseSpeed * 1.9 };
    }
    return this.engage(p, foe, game, 160, 340);
  }

  // --- shared combat mechanics -----------------------------------------------
  /**
   * Called by `pedestrians.updatePed` for every pedestrian in the `errand` state:
   * it returns where to go and how hard, exactly like `police.copBehavior`
   * for the uniform on duty. Shooting is done directly here.
   */
  order(p, dt, game) {
    const ev = p.ev;
    if (!ev || ev.over) { this.release(p); return null; }
    p.fireT -= dt;
    switch (p.role) {
      case 'robber': return this.orderRobber(p, dt, game, ev);
      case 'raider':
      case 'defender': return this.orderFighter(p, dt, game, ev);
      case 'lawman': return this.orderLawman(p, dt, game, ev);
      default: this.release(p); return null;
    }
  }

  /**
   * Whoever is facing you. First whoever has just shot at us (`aggro`, written by
   * `pedestrians.hurt`): answering whoever hits you comes before any
   * plan, and it's also what stops two groups from ignoring each other while
   * they wipe each other out.
   */
  pickFoe(p, game, ev, reach) {
    if (alive(p.aggro) && p.aggro.state === 'errand' && dist(p.x, p.y, p.aggro.x, p.aggro.y) < reach) {
      return p.aggro;
    }
    p.aggro = null;
    let best = null;
    let bestD = reach;
    for (const o of this.foes(ev, p.role)) {
      // Never oneself: it costs a comparison and shuts the door on the most absurd bug
      // this part could produce — someone shooting themselves while standing still.
      if (o === p || !alive(o) || o.state !== 'errand') continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d < bestD) { bestD = d; best = o; }
    }
    return best;
  }

  /**
   * Who is on the other side. The law is against everyone, the other two only against
   * each other (plus the law). The list is filled in a reused array: it's a list
   * asked for by every fighter every frame, and returning a new one each time
   * would mean allocating for the sheer pleasure of writing `concat`.
   */
  foes(ev, role) {
    const out = this._foes;
    out.length = 0;
    if (role === 'lawman') {
      for (const p of ev.crew || []) out.push(p);
      for (const p of ev.guards || []) out.push(p);
      return out;
    }
    // Everyone else has the law against them, and in addition: the raider the guards, the
    // guard the raiders, **the robber nobody else**. The missing line is
    // the one that counts: written as “everyone except mine” a robber
    // found his own accomplice among his enemies — and with a single shot in the team,
    // himself.
    for (const u of ev.units || []) if (u.unit) for (const c of u.unit.cops) out.push(c);
    if (role === 'raider') for (const p of ev.guards || []) out.push(p);
    else if (role === 'defender') for (const p of ev.crew || []) out.push(p);
    return out;
  }

  /**
   * Engagement: the same manoeuvre for all three trades. Firing distance is kept
   * if there's a shot, you hurry round the corner if there's a wall
   * in between. It's the same reasoning as the pedestrians' `hostile` state, with a
   * target that isn't necessarily the player.
   */
  engage(p, foe, game, hold, range) {
    const d = dist(p.x, p.y, foe.x, foe.y);
    const aim = Math.atan2(foe.y - p.y, foe.x - p.x);
    const los = hasLineOfSight(game, p.x, p.y, foe.x, foe.y);
    if (!p.armed) {
      if (d < 40 && p.fireT <= 0) {
        p.fireT = WEAPONS.fists.rate * 2.6;
        p.angle = aim;
        meleeSwing(game, p, WEAPONS.fists, p.x, p.y, aim);
      }
      return { x: foe.x, y: foe.y, speed: p.baseSpeed * 1.9 };
    }
    const spec = WEAPONS[p.copWeapon] || WEAPONS.pistol;
    if (los && d < range && p.fireT <= 0) {
      p.fireT = spec.rate * 2.8 + Math.random() * 0.7;
      p.angle = aim;
      shoot(game, p, spec, p.x + Math.cos(aim) * 13, p.y + Math.sin(aim) * 13, aim, { spreadMul: 3 });
    }
    const stay = los && d < hold;
    const speed = p.baseSpeed * (!los || d > range ? 1.7 : stay ? 0.9 : 0.35);
    const reach = stay ? -100 : 110;
    return { x: p.x + Math.cos(aim) * reach, y: p.y + Math.sin(aim) * reach, speed };
  }

  /**
   * Where the event is now: the fleeing car, or the first suspect still
   * standing. It writes into a reused object — squad cars and officers ask for it
   * every frame, and a point is three numbers, not an allocation.
   */
  suspectPoint(ev) {
    const out = this._pt;
    if (ev.car && !ev.car.dead && ev.car.driver === 'ai') {
      out.x = ev.car.x;
      out.y = ev.car.y;
      out.onFoot = false;
      return out;
    }
    out.onFoot = true;
    const suspects = this.foes(ev, 'lawman');
    for (const p of suspects) {
      if (!alive(p) || p.state !== 'errand') continue;
      out.x = p.x;
      out.y = p.y;
      return out;
    }
    if (ev.over) return null;
    out.x = ev.x;
    out.y = ev.y;
    return out;
  }

  /** A lane point around (x,y): it's for getaway cars and squad cars. */
  roadPointNear(x, y, reach, minD = 0) {
    const near = this.city.graph.edgesNear(x, y, reach);
    if (!near.length) return null;
    for (let i = 0; i < 16; i++) {
      const edge = this.rng.pick(near);
      const dir = this.rng.chance(0.5) ? 1 : -1;
      const lane = this.rng.int(0, laneCount(edge) - 1);
      const s = this.rng.range(20, Math.max(24, edge.len - 20));
      const pt = lanePoint(edge, dir, lane, s, this.tmp);
      const d = dist(pt.x, pt.y, x, y);
      if (d < minD || d > reach) continue;
      return { x: pt.x, y: pt.y, angle: pt.angle, edge, dir, lane, s };
    }
    return null;
  }

  /** The sign that says what's happening. Once per event, and only if you're there. */
  tell(game, ev, text, secs = 3) {
    if (ev.told && ev.told === text) return;
    ev.told = text;
    if (dist(ev.x, ev.y, game.player.x, game.player.y) > 1400) return;
    game.hud.toast(text, secs);
  }

  /**
   * Driving of the fleeing car. No dedicated graph: the police's greedy road-follower
   * is reused, aiming at a point far *ahead* of the nose. On an
   * orthogonal grid that's what produces a real getaway — straight as long as possible,
   * turning where it happens — without a pathfinding that doesn't exist in this game.
   */
  driveFlee(v, dt, game) {
    const ai = v.ai;
    ai.t += dt;
    if (!v.copAi) {
      v.copAi = { edge: null, dir: 1, lane: 0, s: 0, jamT: 0, recoverT: 0, recoverSteer: 1, fireT: 0 };
    }
    const cAi = v.copAi;
    if (cAi.recoverT > 0) {
      cAi.recoverT -= dt;
      v.throttle = -0.6;
      v.steer = cAi.recoverSteer;
      v.handbrake = false;
      if (cAi.recoverT <= 0) game.police.snapToRoad(v);
      return;
    }
    // You flee from whoever is behind you: if there's nobody, straight along your own road.
    let ax = v.x + Math.cos(v.angle) * 1400;
    let ay = v.y + Math.sin(v.angle) * 1400;
    let chaser = null;
    let bestD = Infinity;
    for (const u of this.units) {
      const d = dist(u.x, u.y, v.x, v.y);
      if (d < bestD) { bestD = d; chaser = u; }
    }
    if (chaser && bestD < 1200) {
      const dx = v.x - chaser.x;
      const dy = v.y - chaser.y;
      const l = Math.hypot(dx, dy) || 1;
      ax = v.x + (dx / l) * 1400;
      ay = v.y + (dy / l) * 1400;
    }
    game.police.followRoads(v, dt, game, ax, ay);

    if (Math.abs(v.speed) < 12) {
      cAi.jamT += dt;
      if (cAi.jamT > 1.8) {
        cAi.jamT = 0;
        cAi.recoverT = 0.9;
        cAi.recoverSteer = this.rng.chance(0.5) ? 1 : -1;
      }
    } else {
      cAi.jamT = 0;
    }
  }
}
