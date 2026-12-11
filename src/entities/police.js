// Police (Phase 2, stage B): patrols, squad cars, ramming, roadblocks,
// spike strips, SWAT and a helicopter with a searchlight.
//
// Three choices explain the whole file:
//
// 1. **The units are the entities that already exist.** An officer is a pedestrian of type
//    `cop` in `game.peds` with the `duty` state: they inherit steering, slope,
//    collisions, blood and ragdoll for free. A squad car is a vehicle in `game.vehicles` with
//    `driver === 'cop'`: `traffic.update` runs its physics like everyone
//    else's, and here only throttle and steering are written.
// 2. **Greedy up close, A* from afar** (§5.44). At every junction the edge that
//    gets closest to the target is chosen. On an orthogonal grid it reaches the destination almost
//    always, costs a dozen comparisons, and when it gets it wrong the anti-stuck
//    logic reverses out. But in front of a river, a bay or a dead end the
//    greedy gets stuck in the local minimum: there (`CHASE`) the squad car follows an A* route
//    on the graph, recomputed at thresholds and in staggered turns, and goes back to greedy as soon as it's close.
// 3. **The roadblock is geometry that already exists.** Stationary squad cars across the road
//    plus two `vehicleOnly` barriers: they stop wheels and let feet and
//    bullets through. Identical to stairways, and the bridges over the Han are the right place
//    to put them because they're the only bottlenecks on the map.
// 4. **Inside a shop the hunt doesn't stop, it moves to the door.** The
//    wanted level stays frozen (the door isn't a hiding place, §5.8), but units
//    keep arriving and gather around the exit: `siege` is the only
//    part of this file that runs while the city is stopped, and to do so it moves the
//    units itself (see there for why).
import { createVehicle } from './vehicle.js';
import { createPed } from './pedestrians.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { PROJ } from '../render/camera.js';
import { lanePoint, laneCount, laneOffset } from '../world/roadgraph.js';
import { YIELD } from './traffic.js';
import { WEAPONS, shoot, hasLineOfSight } from './weapons.js';
import { angleDiff, clamp, damp, dist, pointSegment } from '../core/math.js';
import { BoatNav } from './boatnav.js';

// What takes to the streets at each wanted level.
const TIERS = [
  { cars: 0, cops: 0 },
  { cars: 0, cops: 3, weapon: 'pistol' },
  { cars: 2, cops: 2, weapon: 'pistol' },
  { cars: 3, cops: 2, weapon: 'pistol', ram: true, driveby: true },
  { cars: 3, cops: 2, weapon: 'pistol', ram: true, driveby: true, blocks: 2, spikes: 2 },
  { cars: 3, cops: 2, swat: 2, weapon: 'smg', ram: true, driveby: true, blocks: 3, spikes: 2, chopper: true },
];

// How far away a patrol recognises you. Line of sight is needed: behind a
// building nobody sees you, and that's how you shake off the police.
const SEE_FOOT = 470;
const SEE_CAR = 640;
const COP_FIRE_RANGE = 340;

// The helicopter's searchlight.
const BEAM_R = 118;
const CHOPPER_Z = 210;
const CHOPPER_HP = 260;

const MAX_COPS = 10;

// Police stations: within this radius new units set off from there instead of from a
// random point on the ring. Wider than this and the squad car takes half a minute to
// arrive; narrower and in the average chase the station is never used.
const STATION_REACH = 1600;

// Disembarked crew getting back in the car. `RECALL_FAR` is the distance beyond
// which a player in a car can no longer be caught on foot; `RECALL_LOST` the seconds
// without contact after which they give up anyway.
const RECALL_FAR = 750;
const RECALL_LOST = 5;
const RECALL_R = 260;    // whoever is farther away has already gone another way
const BOARD_R = 30;
const RECALL_GIVEUP = 12;

// Patrol boats (경비정): how many at most, and from which star upwards.
const MAX_BOATS = 2;
const MARINE_LEVEL = 3;

// SWAT grenades. Under 200 px the thrower would be caught in the blast too,
// over 430 it doesn't reach; one every 9 s per officer, and never two in the air at once.
// `NADE_GAP` is the pause the squad takes after a blast, and it isn't a
// duplicate of the per-officer cap: at five stars there are up to six
// SWAT men in the street, and with only the "one in the air" rule one arrived every 2.5 s
// (measured) — which is exactly the inescapable death sentence we wanted to avoid.
const NADE_MIN = 200;
const NADE_MAX = 430;

// Arrest. The uniform handcuffs instead of shooting in only two situations: the
// player is **empty-handed or holding a bat** — shooting someone without a
// firearm isn't what a patrol does — or is almost down, and then
// the arrest is the short way. In every other case they shoot as before.
//
// Above three stars nobody arrests any more: by then the street has
// ramming, spike strips and SWAT, and stopping to handcuff would be a step
// back in the escalation. It's also the only way to make arrest a choice
// for the player: putting the gun away at one star is surrendering, at five it isn't.
const BUST_R = 46;
const BUST_TIME = 1.4;
const BUST_HP = 25;
const ARREST_LEVEL = 3;
const NADE_CD = 9;
const NADE_GAP = 5;

// Spike strips: how many AI vehicles are checked per frame, and how far out. One at a time
// would be too sparse (at 250 px/s a 22 px strip is crossed in 0.09 s);
// all of them would be a test per vehicle per frame for something that happens twice
// a game. A rotating slice is checked, and only where the player can see.
const SPIKE_WATCH = 700;
const SPIKE_SLICE = 6;

// Route-following chase (§5.44). Turning `on` off restores the old pure greedy.
export const CHASE = {
  on: true,
  near: 520,      // below this distance (and without a stall) drive by sight, as always
  moved: 160,     // the target has moved this far since the last computation: redo it
  every: 1.0,     // maximum seconds between two computations for the same squad car
  perFrame: 1,    // A* computations allowed for the whole police force in one frame: never in bursts
  stall: 3.5,     // seconds without getting 30 px closer: the greedy is in a local minimum
  // Weight of non-arterial streets in the A*: the shortest way in Busan goes through winding lanes where
  // one stationary car blocks everything, and there the greedy (which stays on the wide streets) arrived first.
  side: 1.6,
};

/** True if the point is outside the framed rectangle (with margin). */
function outsideView(game, x, y, margin = 60) {
  const b = game.camera.bounds(margin);
  return x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h;
}

export class PoliceSystem {
  constructor(city, rng) {
    this.city = city;
    this.rng = rng;
    this.cops = [];
    this.cars = [];
    this.boats = [];
    // The patrol boats' water route (§5.43): without it, they get stuck in front of a peninsula.
    this.nav = new BoatNav(city);
    this.blocks = [];
    this.spikes = [];
    this.chopper = null;
    this.chopperCd = 0;
    this.spotted = false;
    this.spawnT = 0;
    this.blockT = 0;
    this.boatT = 0;
    this.offT = 0;      // how long the player has been out of the road's reach
    this.nade = null;   // the SWAT grenade in the air: one for the whole squad
    this.nadeCd = 0;
    this.siegeDoor = null;
    this.siegeEdge = null;
    // Arrest in progress: `arresting` is the frame's condition (`copBehavior`
    // reads it too), `bustT` the timer with which the officer holds you down.
    this.arresting = false;
    this.bustT = 0;
    this._bustCd = 0;
    this._spikeI = 0;
    this._boarded = [];
    this.tmp = {};
    this._solves = 0;
    // A* cost measurements (read by the scenes): counters only, no allocations.
    this.chaseStats = { n: 0, ms: 0, peak: 0, frameMs: 0, framePeak: 0 };
  }

  get tier() {
    return TIERS[this._level] || TIERS[0];
  }

  /**
   * The point the police work towards. It's the player, except while they're inside
   * a building: there their coordinates are those of the floor plan (200-470 px), and in
   * the city they fall into the map's north-west corner. Anyone who reads `player.x/y`
   * to decide *where to go* must go through here.
   */
  focus(game) {
    return this.siegeDoor || game.player;
  }

  // --- loop ------------------------------------------------------------------
  update(dt, game) {
    // We've just come out of a besieged door: the squad cars must be put back
    // on the carriageway before `traffic.update` resumes integrating their physics.
    if (this.siegeDoor) this.endSiege(game);
    this._level = game.wanted.level;
    const tier = this.tier;
    this.nadeCd = Math.max(0, this.nadeCd - dt);
    this._solves = 0;
    const cs = this.chaseStats;
    if (cs.frameMs > cs.framePeak) cs.framePeak = cs.frameMs;
    cs.frameMs = 0;
    this.prune(game);

    if (this._level > 0) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 0.9;
        this.reinforce(game, tier);
      }
      this.manageObstacles(dt, game, tier);
    } else if (this.cars.length || this.cops.length || this.blocks.length || this.boats.length) {
      this.standDown(game);
    }

    for (const v of this.cars) this.driveCar(v, dt, game);
    this.updateMarine(dt, game, tier);
    this.updateChopper(dt, game, tier);
    this.updateSpikes(dt, game);
    this.updateArrest(dt, game);
    this.spotted = this.computeSpotted(game);
  }

  /**
   * Arrest. It's neither a new unit nor a new state: it's the same uniform that, in
   * only two situations, stops shooting and closes the distance. The timer
   * lives here and not on the officer because the condition belongs to the player — whether they
   * surrender or not doesn't depend on *which* patrol is on them.
   *
   * It breaks in five ways, and they're all actions: walking away, getting into
   * a car, drawing a firearm, knocking the officer down, **or hitting out**.
   * That's what makes the arrest a choice and not an accident.
   *
   * The last one came later (§5.21): `WEAPONS[].melee` doesn't distinguish between *having*
   * a bat and *using* it, and the uniform tried to handcuff even someone who was
   * swinging it at their head. The difference lies in `player.swingT` — a timer
   * that lasts a little longer than a swing: whoever keeps hitting stays someone to
   * shoot at, whoever stops goes back to being someone to take to the station in a second. Fists
   * don't count, because whoever throws punches is unarmed anyway.
   */
  updateArrest(dt, game) {
    const pl = game.player;
    const w = game.wanted;
    this._bustCd = Math.max(0, this._bustCd - dt);
    // The handcuffs are already closed: the bar is gone and the officer has nothing
    // left to tighten. `entities/arrest.js` does the rest.
    if (game.arrest.active) {
      this.arresting = false;
      this.bustT = 0;
      return;
    }
    this.arresting = w.level > 0 && w.level <= ARREST_LEVEL && pl.onFoot && !pl.dying
      && !game.indoors && pl.swingT <= 0 && (WEAPONS[pl.weapon].melee || pl.hp <= BUST_HP);
    if (!this.arresting) {
      this.bustT = 0;
      return;
    }
    let near = null;
    let nearD = BUST_R;
    for (const p of this.cops) {
      if (p.dead || p.kind !== 'cop') continue;
      const d = dist(p.x, p.y, pl.x, pl.y);
      if (d < nearD) { nearD = d; near = p; }
    }
    if (!near) {
      // Contact is lost faster than it's gained: two steps
      // back must be enough to get out of an officer's hands.
      this.bustT = Math.max(0, this.bustT - dt * 2);
      return;
    }
    if (this.bustT === 0 && this._bustCd === 0) {
      this._bustCd = 6;
      game.hud.toast('“Freeze! Hands up!”', 2);
      game.audio?.ui('deny');
    }
    this.bustT += dt;
    if (this.bustT >= BUST_TIME) {
      this.bustT = 0;
      // The nearest officer is the one who escorts you. If the sequence can't
      // start (it doesn't happen, but `bustPlayer` remains the single closing point)
      // it closes immediately as before.
      if (!game.arrest.start(game, near)) game.bustPlayer();
    }
  }

  /** How close the handcuffs are, in [0,1]. The HUD draws it. */
  get bustProgress() {
    return this.arresting ? Math.min(1, this.bustT / BUST_TIME) : 0;
  }

  /** Units lost along the way: dead, despawned by streaming, or too far away. */
  prune(game) {
    const f = this.focus(game);
    // Whoever got back in the car last frame (see `boardCop`).
    if (this._boarded.length) {
      const list = game.pedSystem.peds;
      for (const p of this._boarded) {
        const i = list.indexOf(p);
        if (i >= 0) list.splice(i, 1);
      }
      this._boarded.length = 0;
    }
    for (let i = this.cops.length - 1; i >= 0; i--) {
      const p = this.cops[i];
      if (p.dead || p.gone || dist(p.x, p.y, f.x, f.y) > 2200) {
        p.board = null;
        this.cops.splice(i, 1);
      }
    }
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const v = this.cars[i];
      const far = dist(v.x, v.y, f.x, f.y) > 2600;
      if (v.driver !== 'cop' || (v.dead && v.deadT > 18) || far) {
        this.dropVehicle(v, game, !v.dead && far);
        this.cars.splice(i, 1);
      }
    }
    for (let i = this.boats.length - 1; i >= 0; i--) {
      const v = this.boats[i];
      const far = dist(v.x, v.y, f.x, f.y) > 3000;
      if (v.driver !== 'cop' || (v.dead && v.deadT > 18) || far) {
        this.dropVehicle(v, game, false);
        this.boats.splice(i, 1);
      }
    }
    // There's only one grenade in the air for the whole squad: until it has exploded
    // (or vanished behind a door) nobody else throws one, and after the
    // blast the squad takes `NADE_GAP` seconds of lead only.
    if (this.nade && !game.projectiles.items.includes(this.nade)) {
      this.nade = null;
      this.nadeCd = NADE_GAP;
    }
  }

  // --- door siege ------------------------------------------------------------
  /**
   * Runs **instead of** `update` while the player is inside a shop, and it's
   * the only piece of city that keeps moving. Three things make it different
   * from the normal loop, and they're all forced:
   *
   * - **The reference is the door**, not the player (see `focus`).
   * - **This method moves the units.** Inside a building `traffic.update` doesn't
   *   run (nobody integrates the squad cars' physics) and `game.peds` has been
   *   swapped with the people on the floor (nobody calls `updatePed` on the officers):
   *   without this, reinforcements would arrive and stay motionless where they spawned.
   *   The steering is elementary — point and speed, no collisions, no
   *   graph — because the player isn't watching and the city *must not* start
   *   running again for the minute spent buying ammo.
   * - **`outsideView` means nothing**: the camera frames the room, so
   *   any point in the city is "out of view". The criterion becomes distance
   *   from the door, and it lives in `spawnCar`/`spawnFootCop`.
   *
   * The wanted level, instead, stays frozen: `wanted.update` doesn't run here either,
   * or the door would become the hiding place §5.8 doesn't want.
   */
  siege(dt, game) {
    const shop = game.shops.active && game.shops.active.shop;
    if (!shop) return;
    // Inside a shop `update` doesn't run, and neither does `updateArrest`: without this
    // line the arrest bar stayed frozen halfway (and the autosave with it).
    // Entering a shop is an escape in every respect.
    this.arresting = false;
    this.bustT = 0;
    if (this.siegeDoor !== shop) {
      this.siegeDoor = shop;
      this.planSiege(shop);
    }
    this._level = game.wanted.level;
    const tier = this.tier;
    if (this._level <= 0) {
      if (this.cars.length || this.cops.length || this.blocks.length || this.boats.length) {
        this.standDown(game);
      }
      return;
    }

    this.prune(game);
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      // Slower than the normal loop: nothing can be seen from inside, and filling the
      // street with uniforms while you shop would be a punishment for opening a menu.
      this.spawnT = 1.4;
      this.reinforce(game, tier);
    }
    for (const p of this.cops) this.siegeCop(p, dt, shop);
    for (let i = 0; i < this.cars.length; i++) this.siegeCar(this.cars[i], i, dt, shop);
    this.updateChopper(dt, game, tier);
  }

  /** The street in front of the door: that's where the squad cars go. */
  planSiege(shop) {
    const near = this.city.graph.edgesNear(shop.x, shop.y, 620);
    let best = null;
    let bestD = Infinity;
    for (const e of near) {
      const p = pointSegment(shop.x, shop.y, e.ax, e.ay, e.bx, e.by);
      if (p.dist < bestD) { bestD = p.dist; best = { edge: e, t: p.t }; }
    }
    this.siegeEdge = best;
  }

  siegeCop(p, dt, shop) {
    if (p.siegeA === undefined) {
      // Around the door but on the street side: `shop.nx/ny` is the shopfront's
      // outward normal, and an officer placed inside the building would be seen
      // by nobody. Between 60 and 220 px: closer and you walk out into one, farther
      // and it doesn't read as waiting.
      p.siegeA = Math.atan2(shop.ny, shop.nx) + (Math.random() - 0.5) * 2.6;
      p.siegeR = 60 + Math.random() * 160;
    }
    const tx = shop.x + Math.cos(p.siegeA) * p.siegeR;
    const ty = shop.y + Math.sin(p.siegeA) * p.siegeR;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const sp = Math.min(p.baseSpeed * 1.7, d * 3);
      p.x += (dx / d) * sp * dt;
      p.y += (dy / d) * sp * dt;
      p.animT += sp * dt * 0.2;
    }
    p.vx = 0;
    p.vy = 0;
    p.angle = Math.atan2(shop.y - p.y, shop.x - p.x);
  }

  siegeCar(v, i, dt, shop) {
    const se = this.siegeEdge;
    let tx;
    let ty;
    let ta;
    if (se) {
      // In a line on the carriageway, straddling the door and in both directions: walking out and
      // finding one across the pavement would be the same scene, but wrong.
      const e = se.edge;
      const dir = i % 2 ? -1 : 1;
      const s0 = dir > 0 ? se.t * e.len : (1 - se.t) * e.len;
      const pt = lanePoint(e, dir, 0, clamp(s0 + 52 + (i >> 1) * 78, 14, e.len - 14), this.tmp);
      tx = pt.x; ty = pt.y; ta = pt.angle;
    } else {
      tx = shop.x + shop.nx * 150;
      ty = shop.y + shop.ny * 150;
      ta = Math.atan2(-shop.ny, -shop.nx);
    }
    const dx = tx - v.x;
    const dy = ty - v.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const sp = Math.min(210, d * 2.2);
      v.x += (dx / d) * sp * dt;
      v.y += (dy / d) * sp * dt;
    }
    v.angle = d > 44 ? Math.atan2(dy, dx) : ta;
    // The physics isn't running: zeroing speed and controls is what stops the
    // squad car from setting off with the siege's momentum when the city restarts.
    v.vx = 0; v.vy = 0; v.speed = 0; v.slip = 0;
    v.throttle = 0; v.steer = 0; v.handbrake = true;
  }

  /** Back to the street: the squad cars latch back onto the lane they're stopped on. */
  endSiege(game) {
    this.siegeDoor = null;
    this.siegeEdge = null;
    for (const v of this.cars) {
      v.vx = 0; v.vy = 0; v.speed = 0;
      v.copAi.edge = null;
      this.snapToRoad(v);
      v.copAi.jamT = 0;
      v.copAi.recoverT = 0;
    }
    for (const p of this.cops) p.siegeA = undefined;
  }

  /** Brings the number of units back up to what the level calls for. */
  reinforce(game, tier) {
    // Squad cars that have already disembarked their crew no longer count as units
    // on the hunt: otherwise two disembarkations would be enough and nobody else would arrive.
    const alive = this.cars.filter((v) => !v.dead && !v.deployed);
    // The cap on the total also counts empty squad cars: standing still in the middle
    // of the street they'd pile up endlessly, one for every disembarkation.
    if (alive.length < tier.cars && this.cars.length < tier.cars + 3) {
      const swatQuota = tier.swat || 0;
      const swatOut = alive.filter((v) => v.kind === 'swat').length;
      this.spawnCar(game, swatOut < swatQuota ? 'swat' : 'police', tier);
      return;
    }
    // Officers on foot only make sense if the player is on foot: behind
    // a speeding car they'd never arrive, and would stand around getting in the way.
    const onFootHunt = game.player.onFoot || this.cops.length < 2;
    if (onFootHunt && this.cops.length < Math.min(MAX_COPS, tier.cops + tier.cars)) {
      this.spawnFootCop(game, tier);
    }
  }

  /** All clear: units in view leave on their own, the others vanish. */
  standDown(game, hard = false) {
    this.arresting = false;
    this.bustT = 0;
    for (const b of this.blocks) this.removeBlock(b, game);
    this.blocks.length = 0;
    this.spikes.length = 0;
    for (const v of this.cars) this.dropVehicle(v, game, !hard);
    this.cars.length = 0;
    // Patrol boats always vanish: one left adrift in the middle of the Han
    // is never picked up by anyone and stays there for the whole game.
    for (const v of this.boats) this.dropVehicle(v, game, false);
    this.boats.length = 0;
    // The wait between two patrol boats belongs to a single hunt: a second boat chase doesn't start
    // four seconds after it begins because of the previous one (§5.43).
    this.boatT = 0;
    for (const p of this.cops) {
      p.state = 'walk';
      p.cop = false;
      p.armed = false;
      p.board = null;
      p.siegeA = undefined;
      if (hard) p.gone = true;
    }
    this.cops.length = 0;
    if (this.chopper) this.chopper = null;
    this.chopperCd = hard ? 0 : 25;
    this.offT = 0;
    this.nade = null;
    this.nadeCd = 0;
  }

  /**
   * Takes a squad car out of police control. If `leave` is true it stays in
   * the street as a wreck/abandoned car, otherwise it's removed entirely.
   */
  dropVehicle(v, game, leave = true) {
    v.siren = false;
    v.copUnit = false;
    // `deployed` must be switched off with the unit: anyone recalled on board
    // would keep walking towards a car that no longer belongs to anyone.
    v.recall = false;
    v.deployed = false;
    for (const p of this.cops) if (p.board === v) p.board = null;
    if (v.driver === 'cop') v.driver = null;
    v.protect = false;
    if (!leave) {
      const i = game.vehicles.indexOf(v);
      if (i >= 0) game.vehicles.splice(i, 1);
    } else {
      v.handbrake = true;
      v.throttle = 0;
    }
  }

  /** The player has stolen a squad car: the unit is lost, the officer gets out. */
  releaseVehicle(v, game) {
    const i = this.cars.indexOf(v);
    if (i >= 0) this.cars.splice(i, 1);
    const j = this.boats.indexOf(v);
    if (j >= 0) this.boats.splice(j, 1);
    v.siren = false;
    v.copUnit = false;
    v.recall = false;
    v.deployed = false;
    for (const p of this.cops) if (p.board === v) p.board = null;
    // From a patrol boat the crew doesn't "disembark": they end up in the water, and two officers
    // walking on water would be worse than two officers vanishing.
    if (v.crew > 0 && !VEHICLE_TYPES[v.kind].marine) this.deployCrew(v, game, true);
    else v.crew = 0;
  }

  // --- spawn -----------------------------------------------------------------
  /** Nearest police station to a point, if the city has one. */
  nearestStation(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const s of this.city.stations || []) {
      const d = dist(s.x, s.y, x, y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best && bestD < STATION_REACH ? best : null;
  }

  /**
   * One more squad car. If there's a station within `STATION_REACH` it sets off from there:
   * that's what makes *where* the police come from believable, instead of having them
   * appear on a random arc of the ring around the player. If there's no good point around the
   * station (too close, or in the field of view) it falls back
   * on the old ring — which remains the behaviour in the countryside, where there are
   * no stations.
   */
  spawnCar(game, kind, tier) {
    const f = this.focus(game);
    const st = this.nearestStation(f.x, f.y);
    if (st) {
      const v = this.trySpawnCar(game, kind, tier, this.city.graph.edgesNear(st.x, st.y, 460));
      if (v) return v;
    }
    return this.trySpawnCar(game, kind, tier, this.city.graph.edgesNear(f.x, f.y, 1500));
  }

  /** `accept(pt, edge, dir)`, if present, discards the points the caller doesn't like. */
  trySpawnCar(game, kind, tier, near, accept = null, opts = null) {
    const attempts = (opts && opts.attempts) || 24;
    const minD = (opts && opts.minD) || 520;
    const maxD = (opts && opts.maxD) || 1500;
    const margin = opts && opts.margin !== undefined ? opts.margin : 80;
    const rng = this.rng;
    const f = this.focus(game);
    if (!near.length) return null;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const edge = rng.pick(near);
      const dir = rng.chance(0.5) ? 1 : -1;
      const lane = rng.int(0, laneCount(edge) - 1);
      const s = rng.range(20, Math.max(24, edge.len - 20));
      const pt = lanePoint(edge, dir, lane, s, this.tmp);
      const d = dist(pt.x, pt.y, f.x, f.y);
      // Not too close (it would appear in view) nor too far (it never arrives).
      if (d < minD || d > maxD) continue;
      // Under siege the camera frames a room: `outsideView` would say yes
      // everywhere, and distance from the door is the only criterion left.
      if (!this.siegeDoor && !outsideView(game, pt.x, pt.y, margin)) continue;
      let clear = true;
      for (const o of game.vehicles) {
        if (dist(o.x, o.y, pt.x, pt.y) < 90) { clear = false; break; }
      }
      if (!clear) continue;
      if (accept && !accept(pt, edge, dir)) continue;

      const v = createVehicle(kind, pt.x, pt.y, pt.angle, 0);
      v.driver = 'cop';
      v.copUnit = true;
      v.siren = true;
      v.protect = true;
      v.lightsOn = game.isNight;
      v.crew = kind === 'swat' ? 3 : 2;
      // SWAT switched to the assault rifle with stage C: if the player
      // reaches five stars with the minigun, the other side can't still have
      // the same SMG as two stars ago.
      v.copWeapon = kind === 'swat' ? 'rifle' : (tier.weapon || 'pistol');
      v.copAi = { edge, dir, lane, s, jamT: 0, recoverT: 0, recoverSteer: 1, fireT: 0.6 };
      game.vehicles.push(v);
      this.cars.push(v);
      return v;
    }
    return null;
  }

  spawnFootCop(game, tier) {
    const graph = this.city.graph;
    const w = game.wanted;
    const rng = this.rng;
    // They come from where they last saw you, not from where you are now —
    // and under siege "last time" is the door you vanished through.
    const f = this.focus(game);
    const from = this.siegeDoor || { x: w.lastX, y: w.lastY };
    const near = graph.edgesNear(from.x, from.y, 900);
    if (!near.length) return null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const edge = rng.pick(near);
      const s = rng.range(20, Math.max(24, edge.len - 20));
      const side = rng.chance(0.5) ? 1 : -1;
      const off = edge.width / 2 + 16;
      const x = edge.ax + edge.dx * s - edge.dy * off * side;
      const y = edge.ay + edge.dy * s + edge.dx * off * side;
      const d = dist(x, y, f.x, f.y);
      if (d < 380 || d > 1100) continue;
      if (!this.siegeDoor && !outsideView(game, x, y, 50)) continue;
      const swat = (tier.swat || 0) > 0 && rng.chance(0.4);
      return this.addCop(game, x, y, swat ? 'swat' : 'cop', swat ? 'rifle' : (tier.weapon || 'pistol'));
    }
    return null;
  }

  addCop(game, x, y, kind = 'cop', weapon = 'pistol') {
    // Hard cap: roadblocks bring their own officers, and without an overall
    // limit a long chase would fill the street with uniforms.
    if (this.cops.length >= MAX_COPS + 6) return null;
    const p = createPed(kind, x, y, this.rng);
    p.cop = true;
    p.armed = true;
    p.copWeapon = weapon;
    p.state = 'duty';
    p.hostile = false;
    p.fireT = this.rng.range(0.2, 1);
    p.nadeT = this.rng.range(3, NADE_CD);
    p.board = null;
    // While the player is inside a shop `game.peds` is the people on the floor
    // (§5.8): an officer pushed there would appear among the shelves of the 편의점.
    (game.indoors ? game.pedSystem.peds : game.peds).push(p);
    this.cops.push(p);
    return p;
  }

  /** The crew gets out of the squad car and continues on foot. */
  deployCrew(v, game, panic = false) {
    const spec = VEHICLE_TYPES[v.kind];
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const n = v.crew;
    v.crew = 0;
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const back = (i >> 1) * 18;
      const p = this.addCop(
        game,
        v.x - sin * spec.wid * 0.9 * side - cos * back,
        v.y + cos * spec.wid * 0.9 * side - sin * back,
        v.kind === 'swat' ? 'swat' : 'cop',
        v.copWeapon || 'pistol'
      );
      if (p && panic) p.fireT = 1.6;
    }
    v.handbrake = true;
    v.throttle = 0;
    v.deployed = true;
  }

  // --- officers on foot ------------------------------------------------------
  /**
   * Called by `pedestrians.updatePed` for every officer on duty: it returns
   * where to go and how hard. Shooting is done directly here, as for the thugs.
   */
  copBehavior(p, dt, game) {
    const pl = game.player;
    const w = game.wanted;
    p.fireT -= dt;
    p.nadeT -= dt;

    // Handcuffs on: nobody shoots any more, and the escorting officer has an order
    // of their own (`entities/arrest.js`).
    if (game.arrest.active) return game.arrest.copOrder(p, game);

    // Recalled on board: goes back to their squad car and gets in. It takes priority over
    // everything else, otherwise a single shot fired was enough to make them turn back.
    if (p.board) {
      const v = p.board;
      if (v.dead || !v.deployed || w.level === 0) p.board = null;
      else if (dist(p.x, p.y, v.x, v.y) < BOARD_R) {
        this.boardCop(p, v, game);
        return { x: p.x, y: p.y, speed: 0 };
      } else {
        return { x: v.x, y: v.y, speed: p.baseSpeed * 1.9 };
      }
    }

    if (w.level === 0 || pl.dying) {
      // All clear: goes back to walking about their own business.
      return { x: p.x + Math.cos(p.angle) * 70, y: p.y + Math.sin(p.angle) * 70, speed: p.baseSpeed * 0.7 };
    }

    const spec = WEAPONS[p.copWeapon] || WEAPONS.pistol;
    const d = dist(p.x, p.y, pl.x, pl.y);
    const los = d < SEE_FOOT * this.visionScale(game) && hasLineOfSight(game, p.x, p.y, pl.x, pl.y);

    if (los) {
      // Arrest instead of fire: they just close the distance. It only applies to the
      // uniform — SWAT doesn't handcuff anyone (see `updateArrest`).
      if (this.arresting && p.kind === 'cop') {
        p.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
        return { x: pl.x, y: pl.y, speed: p.baseSpeed * (d > 90 ? 1.9 : 1.15) };
      }
      const aim = Math.atan2(pl.y - p.y, pl.x - p.x);
      // SWAT grenade: it's the level-5 answer to a player who has
      // holed up behind cover and won't move any more. It needs distance (under
      // 200 px the thrower would be blown up too) and **only one in the air for
      // the whole squad**: two together are an inescapable death sentence.
      if (p.kind === 'swat' && this._level >= 5 && !this.nade && this.nadeCd <= 0 &&
          p.nadeT <= 0 && d > NADE_MIN && d < NADE_MAX && !pl.dying) {
        p.nadeT = NADE_CD + Math.random() * 2;
        p.angle = aim;
        this.nade = game.projectiles.throwItem(
          game, p, WEAPONS.grenade,
          p.x + Math.cos(aim) * 14, p.y + Math.sin(aim) * 14, aim, d
        );
        game.hud.toast('Grenade incoming', 1.6);
        game.audio?.throwItem(p.x, p.y);
        return { x: p.x, y: p.y, speed: 0 };
      }
      if (d < COP_FIRE_RANGE && p.fireT <= 0) {
        p.fireT = spec.rate * (spec.auto ? 6 : 2.6) + Math.random() * 0.5;
        p.angle = aim;
        shoot(game, p, spec, p.x + Math.cos(aim) * 13, p.y + Math.sin(aim) * 13, aim, { spreadMul: 2.6 });
      }
      // Engagement distance: if you're too close they back off, if you're far they advance.
      // SWAT keeps it wider than a uniformed officer: with the assault rifle they
      // reach you anyway, and without that gap the grenade window wouldn't
      // exist (measured: parked between 120 and 240 px they threw one every
      // 40 s, because whoever was ready was always too close).
      const swat = p.kind === 'swat';
      const push = d < (swat ? 190 : 120) ? -1 : d > (swat ? 320 : 240) ? 1 : 0;
      if (push === 0) return { x: p.x, y: p.y, speed: 0 };
      return {
        x: p.x + Math.cos(aim) * 130 * push,
        y: p.y + Math.sin(aim) * 130 * push,
        speed: p.baseSpeed * 1.35,
      };
    }
    // They can't see you: they comb the last known position.
    return { x: w.lastX, y: w.lastY, speed: p.baseSpeed * 1.9 };
  }

  // --- squad cars ------------------------------------------------------------
  driveCar(v, dt, game) {
    if (v.dead || v.driver !== 'cop') return;
    const ai = v.copAi;
    const pl = game.player;
    const w = game.wanted;
    ai.fireT -= dt;

    if (game.arrest.active) {
      if (v.escort) this.driveEscort(v, dt, game);
      else { v.throttle = 0; v.steer = 0; v.handbrake = true; }
      return;
    }

    // Once the crew has disembarked the squad car stays stationary with its lights flashing: an
    // *empty* squad car that keeps ramming can't be explained (§4). It's no longer
    // forever, though — see `manageDeployed`.
    if (v.deployed) {
      v.throttle = 0;
      v.steer = 0;
      v.handbrake = true;
      this.manageDeployed(v, dt, game);
      return;
    }

    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -0.6;
      v.steer = ai.recoverSteer;
      v.handbrake = false;
      if (ai.recoverT <= 0) this.snapToRoad(v);
      return;
    }

    const tx = w.seen ? pl.x : w.lastX;
    const ty = w.seen ? pl.y : w.lastY;
    const d = dist(v.x, v.y, pl.x, pl.y);
    const los = d < SEE_CAR * this.visionScale(game) && hasLineOfSight(game, v.x, v.y, pl.x, pl.y);
    const tier = this.tier;

    // Disembarking: the player is on foot and we're on top of them. From here on it's the two
    // officers' problem; the squad car stays stationary with its lights flashing.
    if (v.crew > 0 && pl.onFoot && !pl.dying && los && d < 230) {
      v.throttle = -1;
      v.steer = 0;
      if (Math.abs(v.speed) < 50) this.deployCrew(v, game);
      return;
    }

    const stalled = this.chaseProgress(ai, dt, d);
    // Ramming in a straight line across a bay isn't a chase: if it hasn't
    // got closer for seconds, the route wins over the aim.
    if (tier.ram && !pl.onFoot && los && d < 460 && !(CHASE.on && stalled)) {
      // Ramming: aim where they'll be, not where they are.
      const aim = Math.atan2(pl.y + pl.vy * 0.3 - v.y, pl.x + pl.vx * 0.3 - v.x);
      v.steer = clamp(angleDiff(v.angle, aim) * 2.6, -1, 1);
      v.throttle = 1;
      v.handbrake = false;
      ai.edge = null; // at the end of the ramming it latches on again from scratch
    } else {
      this.chasePath(v, dt, game, tx, ty, d, stalled);
      this.followRoads(v, dt, game, tx, ty);
    }

    if (tier.driveby && v.crew > 0 && los && d < COP_FIRE_RANGE && ai.fireT <= 0) {
      ai.fireT = 0.8 + Math.random() * 0.8;
      const a = Math.atan2(pl.y - v.y, pl.x - v.x);
      const spec = WEAPONS[v.copWeapon] || WEAPONS.pistol;
      shoot(game, v, spec, v.x + Math.cos(a) * 26, v.y + Math.sin(a) * 26, a, {
        spreadMul: 3.4,
        ignoreVehicle: v,
      });
    }

    // Anti-stuck, as for civilian traffic: stationary for no reason -> reverse.
    if (Math.abs(v.speed) < 12) {
      ai.jamT += dt;
      if (ai.jamT > 1.6) {
        ai.jamT = 0;
        ai.recoverT = 0.9;
        ai.recoverSteer = this.rng.chance(0.5) ? 1 : -1;
      }
    } else {
      ai.jamT = 0;
    }
  }

  /**
   * The squad car that takes the player away (`entities/arrest.js`). Three states and
   * no hunt: `approach` goes to the kerb and brakes before
   * getting there (a squad car braking on top of the person it has to pick up isn't a
   * scene), `hold` stays still with the siren on, `leave` merges into traffic
   * along the road it's on. The driving is `followRoads` as it is — brakes behind
   * stationary vehicles, anti-stuck — only the target changes.
   */
  driveEscort(v, dt, game) {
    const e = v.escort;
    const ai = v.copAi;
    ai.path = null;   // the escort has its own A* (`escortWaypoint`)
    if (e.state === 'hold') {
      v.throttle = 0;
      v.steer = 0;
      v.handbrake = true;
      return;
    }
    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -0.6;
      v.steer = ai.recoverSteer;
      v.handbrake = false;
      if (ai.recoverT <= 0) this.snapToRoad(v);
      return;
    }
    if (e.state === 'leave') {
      this.followRoads(v, dt, game, v.x + Math.cos(v.angle) * 1600, v.y + Math.sin(v.angle) * 1600);
    } else {
      const to = this.escortWaypoint(v, game);
      this.followRoads(v, dt, game, to.x, to.y);
      const d = dist(v.x, v.y, e.x, e.y);
      e.minD = Math.min(e.minD, d);
      // It stops at the pick-up point (already outside the junction, `arrest.stopPoint`).
      const want = clamp((d - 60) * 2, 0, 300);
      if (want < 240) {
        const diff = want - v.speed;
        v.throttle = diff > 6 ? clamp(diff / 60, 0.2, 1) : clamp(diff / 50, -1, -0.1);
      }
      // Arrived, or gone past the nearest point without stopping.
      if ((Math.abs(v.speed) < 14 && d < 190) || (e.minD < 160 && d > e.minD + 30)) {
        e.state = 'hold';
        return;
      }
    }
    if (Math.abs(v.speed) < 12) {
      ai.jamT += dt;
      if (ai.jamT > 1.6) {
        ai.jamT = 0;
        ai.recoverT = 0.9;
        ai.recoverSteer = this.rng.chance(0.5) ? 1 : -1;
      }
    } else {
      ai.jamT = 0;
    }
  }

  /**
   * Where the squad car coming to pick up the player aims. `followRoads` chooses at
   * every junction the edge that *gets closest* to the target, and it's a greedy that
   * holds up in a chase (the target is there and getting closer) but not for a stationary
   * destination: measured, one squad car in two circled the block. Here the
   * target is **the next node** on an A* (the same as the route planner's, §5.30), which
   * is only recomputed when the squad car changes edge — a handful of times for
   * the whole scene.
   */
  escortWaypoint(v, game) {
    const e = v.escort;
    const ai = v.copAi;
    if (!ai.edge || !e.goal) return e;
    if (e.edge !== ai.edge || e.dir !== ai.dir) {
      e.edge = ai.edge;
      e.dir = ai.dir;
      const graph = this.city.graph;
      const here = graph.nodeById(ai.dir > 0 ? ai.edge.b : ai.edge.a);
      const chain = game.route.solve(graph, here, e.goal);
      e.next = chain && chain.length > 1 ? chain[1] : null;
    }
    return e.next || e;
  }

  /**
   * Crew getting back in the car. Only two reasons to recall them: the
   * player got back in a car and left (on foot you'll never catch them), or
   * they've lost sight of them for a few seconds. The recall isn't instant — the
   * officers walk back to their squad car, and whoever is too far away doesn't come back.
   *
   * **If nobody gets back in, the squad car doesn't set off.** An empty squad car
   * ramming you is the trap already paid for in §4, and reopening it to restart
   * the chase sooner would be a terrible deal.
   */
  manageDeployed(v, dt, game) {
    const ai = v.copAi;
    const pl = game.player;
    if (game.wanted.level === 0) return;

    if (!v.recall) {
      ai.lostT = this.spotted ? 0 : (ai.lostT || 0) + dt;
      const away = !pl.onFoot && dist(v.x, v.y, pl.x, pl.y) > RECALL_FAR;
      if (!away && ai.lostT < RECALL_LOST) return;
      const crew = [];
      for (const p of this.cops) {
        if (p.dead || p.board || dist(p.x, p.y, v.x, v.y) > RECALL_R) continue;
        crew.push(p);
        if (crew.length >= (v.kind === 'swat' ? 3 : 2)) break;
      }
      // Nobody close enough: the squad car stays where it is and we try again later.
      if (!crew.length) { ai.lostT = 0; return; }
      for (const p of crew) p.board = v;
      v.recall = true;
      ai.recallT = 0;
      return;
    }

    ai.recallT += dt;
    let waiting = false;
    for (const p of this.cops) if (p.board === v && !p.dead) { waiting = true; break; }
    if (waiting && ai.recallT < RECALL_GIVEUP) return;
    for (const p of this.cops) if (p.board === v) p.board = null;
    v.recall = false;
    ai.lostT = 0;
    if (v.crew > 0) {
      v.deployed = false;
      v.handbrake = false;
      ai.jamT = 0;
      ai.edge = null;
      this.snapToRoad(v);
    }
  }

  /** An officer gets on board: they vanish from the street and become crew again. */
  boardCop(p, v, game) {
    v.crew++;
    p.board = null;
    p.gone = true;   // whoever holds a reference (roadblocks, beams) discards it
    const i = this.cops.indexOf(p);
    if (i >= 0) this.cops.splice(i, 1);
    // Removing them from `peds` now would mean cutting the array
    // `pedSystem.update` is iterating over at this very moment: it's put off to the
    // next frame's `prune`, and for one frame they're seen standing at the car door.
    this._boarded.push(p);
  }

  followRoads(v, dt, game, tx, ty) {
    const ai = v.copAi;
    const graph = this.city.graph;
    if (!ai.edge && !this.snapToRoad(v)) {
      // No road nearby: aim straight at the target.
      const aim = Math.atan2(ty - v.y, tx - v.x);
      v.steer = clamp(angleDiff(v.angle, aim) * 2.4, -1, 1);
      v.throttle = 0.8;
      return;
    }

    const project = () => {
      const e = ai.edge;
      ai.s = ai.dir > 0
        ? (v.x - e.ax) * e.dx + (v.y - e.ay) * e.dy
        : (e.bx - v.x) * e.dx + (e.by - v.y) * e.dy;
    };
    project();

    // At the node the edge that gets closest to the target is taken. Reprojecting
    // `s` onto the new edge is mandatory: without it, the waypoint ends up off the road
    // and the squad car gets stuck (it's the trap civilian traffic already paid for).
    if (ai.s > ai.edge.len - 40) {
      const node = graph.nodeById(ai.dir > 0 ? ai.edge.b : ai.edge.a);
      const next = this.chooseEdge(node, ai.edge, tx, ty, ai.path);
      if (next) {
        ai.edge = next.edge;
        ai.dir = next.dir;
        ai.lane = Math.min(ai.lane, laneCount(next.edge) - 1);
        project();
      }
    }

    const look = 44 + Math.abs(v.speed) * 0.36;
    let wp = this.wayPoint(ai, look);
    let heading = angleDiff(v.angle, Math.atan2(wp.y - v.y, wp.x - v.x));

    if (Math.abs(heading) > 1.9 || Math.hypot(wp.x - v.x, wp.y - v.y) > 280) {
      if (this.snapToRoad(v)) {
        project();
        wp = this.wayPoint(ai, look);
        heading = angleDiff(v.angle, Math.atan2(wp.y - v.y, wp.x - v.x));
      }
      if (Math.abs(heading) > 2.4) {
        ai.recoverT = 0.9;
        ai.recoverSteer = heading > 0 ? -1 : 1;
        v.throttle = -0.5;
        v.steer = ai.recoverSteer;
        return;
      }
    }

    v.steer = clamp(heading * 2.4, -1, 1);
    // They don't look at traffic lights: it's half the character of a chase.
    let target = ai.edge.arterial ? 330 : 260;
    if (Math.abs(heading) > 0.5) target = Math.min(target, 110);

    // Whoever is stopped ahead is avoided, but without civilian traffic's caution: the
    // distance is measured **between bumpers** as in traffic (§4 of the HANDOFF),
    // otherwise for an 82 px squad car the brake arrives after contact.
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const spec = VEHICLE_TYPES[v.kind];
    const probe = 34 + Math.abs(v.speed) * 0.4;
    const reach = spec.len * 0.5 + probe;
    let blocked = false;
    // On the other side of the obstacle: where we're passing (negative bias = to the left),
    // the obstacle is on the right, at `-bias` px from the squad car's axis.
    let beside = false;
    for (const o of game.vehicleGrid.queryCircle(v.x + cos * reach * 0.5, v.y + sin * reach * 0.5, reach * 0.5 + 40)) {
      if (o === v || o.driver === 'player') continue;
      const forward = (o.x - v.x) * cos + (o.y - v.y) * sin;
      const side = -(o.x - v.x) * sin + (o.y - v.y) * cos;
      const gap = forward - (spec.len + VEHICLE_TYPES[o.kind].len) * 0.5;
      if (forward > 0 && gap < probe && Math.abs(side) < 26) blocked = true;
      if (ai.bias < -8 && Math.abs(side + ai.bias) < 24 && gap < probe && forward > -(spec.len + VEHICLE_TYPES[o.kind].len) * 0.5 - 12) beside = true;
    }
    // Overtaking (§5.36): whoever is ahead in the lane isn't waited for, they're overtaken from the
    // opposite lane — but only if nobody's there for the whole stretch needed. The others
    // (civilians) meanwhile pull over and slow down (`traffic.sirenWatch`); if the opposite
    // lane is taken, the old brake at 60 remains.
    let wantBias = 0;
    if (YIELD.on && (blocked || beside)) {
      const lane = laneOffset(ai.edge, ai.lane);
      if (this.oppositeClear(v, spec, cos, sin, game, -2 * lane) || (beside && !blocked)) wantBias = -2 * lane;
    }
    if (blocked && !wantBias) target = Math.min(target, 60);
    else if (wantBias) target = Math.min(target, 280);
    const bstep = 120 * dt;
    const cur = ai.bias || 0;
    ai.bias = Math.abs(wantBias - cur) <= bstep ? wantBias : cur + Math.sign(wantBias - cur) * bstep;

    const diff = target - v.speed;
    if (diff > 6) v.throttle = clamp(diff / 60, 0.2, 1);
    else if (diff < -6) v.throttle = clamp(diff / 90, -1, -0.15);
    else v.throttle = 0.1;
    v.handbrake = false;
  }

  /** The waypoint ahead of the nose, shifted sideways while overtaking (`ai.bias`, px to the right). */
  wayPoint(ai, look) {
    const wp = lanePoint(ai.edge, ai.dir, ai.lane, ai.s + look, this.tmp);
    if (ai.bias) {
      wp.x -= Math.sin(wp.angle) * ai.bias;
      wp.y += Math.cos(wp.angle) * ai.bias;
    }
    return wp;
  }

  /**
   * Is the opposite lane (at `bias` px from the axis, negative = left) clear for the whole
   * overtaking stretch? It looks a bit further ahead than needed and narrows each
   * vehicle's band by 4 px: the obstacle being overtaken, in the lane, is
   * a width away and doesn't count.
   */
  oppositeClear(v, spec, cos, sin, game, bias) {
    const reach = spec.len * 0.5 + 170 + Math.abs(v.speed) * 0.75;
    for (const o of game.vehicleGrid.queryCircle(v.x + cos * reach * 0.5, v.y + sin * reach * 0.5, reach * 0.5 + 50)) {
      if (o === v) continue;
      const dx = o.x - v.x, dy = o.y - v.y;
      const forward = dx * cos + dy * sin;
      if (forward < -spec.len * 0.6 || forward > reach) continue;
      const side = -dx * sin + dy * cos;
      if (Math.abs(side - bias) < spec.wid * 0.5 + VEHICLE_TYPES[o.kind].wid * 0.5 - 4) return false;
    }
    return true;
  }

  /**
   * How much closer the squad car has got. Returns true when for `CHASE.stall` seconds
   * it hasn't gained 30 px: the sign of a local minimum (river, bay, dead end), which
   * to the naked eye is “I see you, you're there, and I can't get there”.
   */
  chaseProgress(ai, dt, d) {
    if (ai.bestD === undefined || d < ai.bestD - 30) { ai.bestD = d; ai.stallT = 0; }
    else ai.stallT = (ai.stallT || 0) + dt;
    // A fleeing target makes `d` grow without the squad car being stuck.
    if (d > ai.bestD + 260) { ai.bestD = d; ai.stallT = 0; }
    return ai.stallT > CHASE.stall;
  }

  /**
   * Keeps `ai.path`, the row of A* nodes towards the target, up to date, or removes it.
   * It switches on from afar or in a stall and switches off (with hysteresis) up close: up close the
   * usual direct driving is more responsive, and a route redone every second towards
   * a moving target adds nothing. The computation is **staggered**: each
   * squad car has an offset clock, and `perFrame` computations for the whole police force.
   */
  chasePath(v, dt, game, tx, ty, d, stalled) {
    const ai = v.copAi;
    if (!CHASE.on || !ai.edge || !game.route) { ai.path = null; return; }
    if (ai.pathOn) {
      if (d < CHASE.near * 0.7 && !stalled) ai.pathOn = false;
    } else if (d > CHASE.near || stalled) ai.pathOn = true;
    if (!ai.pathOn) { ai.path = null; return; }

    if (ai.pathT === undefined) ai.pathT = this.rng.range(0, CHASE.every);
    ai.pathT -= dt;
    const path = ai.path;
    const stale = !path || path.stale || Math.hypot(path.gx - tx, path.gy - ty) > CHASE.moved;
    if (!stale && ai.pathT > 0) return;
    if (this._solves >= CHASE.perFrame) return;
    this._solves++;
    ai.pathT = CHASE.every * (0.8 + this.rng.next() * 0.4);

    const t0 = performance.now();
    const graph = this.city.graph;
    const start = graph.nodeById(ai.dir > 0 ? ai.edge.b : ai.edge.a);
    const goal = graph.nearestNode(tx, ty);
    // `avoid`: from the node ahead you don't come back along the edge you arrived on (no U-turn).
    const buf = ai.pathBuf || (ai.pathBuf = []);
    const ids = game.route.solve(graph, start, goal, ai.edge, buf, CHASE.side);
    const cs = this.chaseStats;
    const ms = performance.now() - t0;
    cs.n++; cs.ms += ms; cs.frameMs += ms;
    if (ms > cs.peak) cs.peak = ms;
    // Destination in another component (Jeju, an island): `ids` is null, greedy stays and we retry.
    ai.path = { ids, gx: tx, gy: ty, stale: false };
  }

  /** Most sensible edge towards the target, avoiding a U-turn. */
  chooseEdge(node, fromEdge, tx, ty, path = null) {
    if (path && path.ids) {
      const ids = path.ids;
      let i = -1;
      for (let k = 0; k < ids.length; k++) if (ids[k] === node.id) { i = k; break; }
      if (i >= 0 && i + 1 < ids.length) {
        const nid = ids[i + 1];
        for (const o of node.out) {
          if ((o.dir > 0 ? o.edge.b : o.edge.a) === nid && (o.edge !== fromEdge || node.out.length < 2)) {
            return { edge: o.edge, dir: o.dir };
          }
        }
      }
      // Off the route (a crash, a swerve): redo it next round.
      if (i < 0) path.stale = true;
    }
    let best = null;
    let bestD = Infinity;
    for (const o of node.out) {
      if (o.edge === fromEdge && node.out.length > 1) continue;
      const ex = o.dir > 0 ? o.edge.bx : o.edge.ax;
      const ey = o.dir > 0 ? o.edge.by : o.edge.ay;
      const d = (ex - tx) ** 2 + (ey - ty) ** 2;
      if (d < bestD) { bestD = d; best = o; }
    }
    return best ? { edge: best.edge, dir: best.dir } : null;
  }

  /** Latches the vehicle back onto the lane most compatible with its nose. */
  snapToRoad(v) {
    const near = this.city.graph.edgesNear(v.x, v.y, 280);
    if (!near.length) return false;
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    let best = null;
    let bestScore = -Infinity;
    for (const e of near) {
      const p = pointSegment(v.x, v.y, e.ax, e.ay, e.bx, e.by);
      const dot = cos * e.dx + sin * e.dy;
      const score = -p.dist * 0.6 + Math.abs(dot) * 90;
      if (score > bestScore) {
        bestScore = score;
        best = { edge: e, dir: dot >= 0 ? 1 : -1, s: dot >= 0 ? p.t * e.len : (1 - p.t) * e.len };
      }
    }
    if (!best) return false;
    const ai = v.copAi;
    ai.edge = best.edge;
    ai.dir = best.dir;
    ai.lane = Math.min(ai.lane, laneCount(best.edge) - 1);
    ai.s = best.s;
    return true;
  }

  // --- roadblocks and spike strips -------------------------------------------
  manageObstacles(dt, game, tier) {
    this.blockT -= dt;
    // Clears away what the player has left behind.
    const pl = game.player;
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i];
      b.t += dt;
      if (dist(b.x, b.y, pl.x, pl.y) > 2600 || b.t > 120) {
        this.removeBlock(b, game);
        this.blocks.splice(i, 1);
      }
    }
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.t += dt;
      if (dist(s.cx, s.cy, pl.x, pl.y) > 2600 || s.t > 120) this.spikes.splice(i, 1);
    }
    if (this.blockT > 0) return;
    this.blockT = 7;
    // They alternate: placing all the roadblocks first, the spike strips would never
    // get to appear in a chase of normal length.
    this._altBlock = !this._altBlock;
    const wantBlock = (tier.blocks || 0) > this.blocks.length;
    const wantSpike = (tier.spikes || 0) > this.spikes.length;
    if (wantBlock && (this._altBlock || !wantSpike)) this.makeRoadblock(game);
    else if (wantSpike) this.makeSpikes(game);
  }

  /**
   * Placement point ahead of the player: look at where they're going, not where they are.
   * The bridges over the Han take priority — they're the only bottlenecks.
   */
  findAheadEdge(game, reach, minGap) {
    const pl = game.player;
    const sp = Math.hypot(pl.vx, pl.vy);
    const dx = sp > 40 ? pl.vx / sp : Math.cos(pl.angle);
    const dy = sp > 40 ? pl.vy / sp : Math.sin(pl.angle);
    const ax = pl.x + dx * reach;
    const ay = pl.y + dy * reach;
    const near = this.city.graph.edgesNear(ax, ay, reach * 0.45);
    let best = null;
    let bestScore = -Infinity;
    for (const e of near) {
      const mx = (e.ax + e.bx) / 2;
      const my = (e.ay + e.by) / 2;
      if (dist(mx, my, pl.x, pl.y) < minGap) continue;
      if (e.len < 180 || e.curve) continue;
      const bridge = e.axis === 'v' && this.isBridge(e);
      const score = (bridge ? 1200 : 0) - dist(mx, my, ax, ay);
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  isBridge(edge) {
    for (const b of this.city.river.bridges) {
      if (Math.abs(edge.ax - b.x) < 4) return true;
    }
    return false;
  }

  makeRoadblock(game) {
    const edge = this.findAheadEdge(game, 1150, 620);
    if (!edge) return null;
    const vertical = edge.axis === 'v';
    // Placed halfway along the stretch, where the carriageway is sure to be straight.
    const px = (edge.ax + edge.bx) / 2;
    const py = (edge.ay + edge.by) / 2;
    const half = edge.width / 2;
    const block = { x: px, y: py, vertical, cars: [], barriers: [], t: 0 };

    // Squad cars across the road: one is enough on a normal street, two on a boulevard.
    const slots = edge.arterial ? [-0.26, 0.26] : [0];
    for (const s of slots) {
      const cx = vertical ? px + half * 2 * s : px;
      const cy = vertical ? py : py + half * 2 * s;
      const v = createVehicle('police', cx, cy, vertical ? 0 : Math.PI / 2, 0);
      v.driver = null;
      v.handbrake = true;
      v.siren = true;
      v.lightsOn = game.isNight;
      v.protect = true;
      v.blockCar = true;
      game.vehicles.push(v);
      block.cars.push(v);
    }

    // Barriers at the ends of the carriageway: `vehicleOnly`, like stairways.
    for (const s of [-1, 1]) {
      const bx = vertical ? px + s * (half - 12) - 12 : px - 12;
      const by = vertical ? py - 12 : py + s * (half - 12) - 12;
      const barrier = { x: bx, y: by, w: 24, h: 24, vehicleOnly: true, roadblock: true };
      this.city.solidGrid.insertRect(barrier);
      block.barriers.push(barrier);
    }

    // Two officers in cover behind the roadblock, on the side opposite the player.
    const away = Math.sign((vertical ? py - game.player.y : px - game.player.x)) || 1;
    for (const s of [-1, 1]) {
      const cx = vertical ? px + s * 34 : px + away * 40;
      const cy = vertical ? py + away * 40 : py + s * 34;
      this.addCop(game, cx, cy, 'cop', this.tier.weapon || 'pistol');
    }

    this.blocks.push(block);
    game.hud.toast('Roadblock ahead', 2.4);
    return block;
  }

  removeBlock(b, game) {
    for (const barrier of b.barriers) this.city.solidGrid.removeRect(barrier);
    for (const v of b.cars) {
      v.blockCar = false;
      v.siren = false;
      v.protect = false;
      const i = game.vehicles.indexOf(v);
      if (i >= 0 && v.driver !== 'player') game.vehicles.splice(i, 1);
    }
    b.barriers.length = 0;
    b.cars.length = 0;
  }

  makeSpikes(game) {
    const edge = this.findAheadEdge(game, 760, 420);
    if (!edge) return null;
    const vertical = edge.axis === 'v';
    const px = (edge.ax + edge.bx) / 2;
    const py = (edge.ay + edge.by) / 2;
    const half = edge.width / 2;
    const strip = vertical
      ? { x: px - half, y: py - 11, w: half * 2, h: 22, horiz: true }
      : { x: px - 11, y: py - half, w: 22, h: half * 2, horiz: false };
    strip.cx = px;
    strip.cy = py;
    strip.t = 0;
    this.spikes.push(strip);
    game.hud.toast('Spikes on the road', 2.2);
    return strip;
  }

  /**
   * Whoever drives over the spikes gets a puncture. The player's vehicle is checked every frame;
   * civilian traffic **in rotation**, one slice per frame and only nearby (a
   * test per vehicle per frame would cost more than it's worth, and a flat tyre
   * off-screen is seen by nobody). With such sparse sampling the vehicle's centre
   * would skip the strip one time in two: the two axles are checked
   * as well as the centre, which is where the tyres actually are.
   */
  updateSpikes(dt, game) {
    if (!this.spikes.length) return;
    const pl = game.player;
    if (pl.vehicle) this.spikeTest(pl.vehicle, game, true);

    const list = game.vehicles;
    if (!list.length) return;
    for (let k = 0; k < SPIKE_SLICE; k++) {
      this._spikeI = (this._spikeI + 1) % list.length;
      const o = list[this._spikeI];
      if (!o || o.driver !== 'ai' || o.dead || o.flatTires) continue;
      if (dist(o.x, o.y, pl.x, pl.y) > SPIKE_WATCH) continue;
      this.spikeTest(o, game, false);
    }
  }

  spikeTest(v, game, isPlayer) {
    if (v.flatTires || Math.abs(v.speed) < 20) return;
    const spec = VEHICLE_TYPES[v.kind];
    if (spec.marine || spec.air) return;
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const half = spec.len * 0.4;
    for (const s of this.spikes) {
      let on = false;
      for (const at of [half, 0, -half]) {
        const x = v.x + cos * at;
        const y = v.y + sin * at;
        if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) { on = true; break; }
      }
      if (!on) continue;
      v.flatTires = true;
      v.flatPull = (Math.random() - 0.5) * 0.5;
      game.fx.addSparks(v.x, v.y, -v.vx, -v.vy, isPlayer ? 12 : 6);
      if (isPlayer) {
        game.camera.addShake(7);
        game.hud.toast('Tyres blown', 2.6);
      }
      break;
    }
  }

  // --- water and sky ---------------------------------------------------------
  /**
   * Is the player on something the road can't reach? In the air or on a boat
   * squad cars, roadblocks and spike strips count for nothing: it's the only reason
   * the helicopter goes up as early as three stars and why patrol boats exist.
   */
  offRoad(game) {
    const pl = game.player;
    const v = pl.vehicle;
    if (v) {
      const spec = VEHICLE_TYPES[v.kind];
      return !!(spec.air || spec.marine);
    }
    return this.city.isWater(pl.x, pl.y);
  }

  /**
   * Patrol boats (경비정). From three stars up and only if the player is in the water
   * or on a boat: at sea there's no graph to follow, so the chase is
   * direct and the physics is already the boats' (`vehicle.resolveMarine`).
   * Hard cap of two — a pack of hulls in a 300 px wide river leaves no
   * escape, and it's the same reason there are three squad cars.
   */
  updateMarine(dt, game, tier) {
    const want = this._level >= MARINE_LEVEL && this.offRoad(game)
      ? Math.min(MAX_BOATS, this._level - MARINE_LEVEL + 1)
      : 0;
    if (!want) {
      if (this.boats.length) {
        for (const v of this.boats) this.dropVehicle(v, game, false);
        this.boats.length = 0;
      }
      return;
    }
    this.boatT -= dt;
    if (this.boats.length < want && this.boatT <= 0) {
      this.boatT = 4;
      this.spawnBoat(game, tier);
    }
    for (const v of this.boats) this.driveBoat(v, dt, game);
  }

  spawnBoat(game, tier) {
    const pl = game.player;
    let pier = null;
    let bestD = Infinity;
    for (const p of this.city.piers) {
      const d = dist(p.x + p.w / 2, p.y + p.h / 2, pl.x, pl.y);
      if (d < bestD) { bestD = d; pier = p; }
    }
    if (!pier || bestD > 3200) return null;
    // Next to the head of the pier, but **in the water**: a marine vehicle born on
    // concrete stays there being pushed back until it turns its nose (§4).
    const cx = pier.x + pier.w / 2;
    const cy = pier.y + pier.h / 2;
    const reach = Math.max(pier.w, pier.h) * 0.6 + 70;
    let spot = null;
    let spotD = Infinity;
    // Ever wider rings around the pier: on a coast with land on one side (Busan, §5.43) the
    // first ring falls entirely on land or within three hundred paces of the player, and the attempt cost
    // four seconds — the ones in which a patrol boat should already be behind you.
    for (const extra of [0, 150, 320, 560]) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const x = cx + Math.cos(a) * (reach + extra);
        const y = cy + Math.sin(a) * (reach + extra);
        if (!this.city.isWater(x, y)) continue;
        const d = dist(x, y, pl.x, pl.y);
        if (d < 300 || d > spotD) continue;
        spotD = d;
        spot = { x, y };
      }
      if (spot) break;
    }
    if (!spot) return null;

    const v = createVehicle('patrol', spot.x, spot.y, Math.atan2(pl.y - spot.y, pl.x - spot.x), 0);
    v.driver = 'cop';
    v.copUnit = true;
    v.siren = true;
    v.protect = true;
    v.lightsOn = game.isNight;
    v.crew = 2;
    v.copWeapon = tier.weapon || 'pistol';
    v.copAi = { edge: null, dir: 1, lane: 0, s: 0, jamT: 0, recoverT: 0, recoverSteer: 1, fireT: 1.2 };
    game.vehicles.push(v);
    this.boats.push(v);
    game.hud.toast('경비정 — patrol boat incoming', 2.6);
    return v;
  }

  /**
   * Patrol boat driving: direct chase, no graph. It doesn't ram —
   * a hull sinking you in the middle of the Han is a death with no appeal, and the
   * patrol boat's job is to keep you in its sights until you touch land.
   */
  driveBoat(v, dt, game) {
    if (v.dead || v.driver !== 'cop') return;
    const ai = v.copAi;
    const pl = game.player;
    ai.fireT -= dt;

    // Anti-stuck, as for squad cars: a patrol boat that gets stuck against a
    // pier stays there forever — on the water nobody passes by to move it.
    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -0.8;
      v.steer = ai.recoverSteer;
      v.handbrake = false;
      return;
    }

    const d = dist(v.x, v.y, pl.x, pl.y);
    // **Which way to turn** (§5.43): in a straight line if the water is clear, otherwise towards the
    // point on the sea route. It's rechecked every 0.6 s per hull, not every frame.
    ai.navT = (ai.navT || 0) - dt;
    if (ai.navT <= 0) {
      ai.navT = 0.45 + Math.random() * 0.3;
      ai.way = this.nav.clear(v.x, v.y, pl.x, pl.y) ? null : this.nav.way(this.city.areaAt ? this.city.areaAt(pl.x, pl.y) : null, v.x, v.y, pl.x, pl.y);
    }
    // **Rubber band**: a patrol boat (355) is slower than a speedboat (400), and a player who
    // cuts corners well pulls a thousand paces ahead in ten seconds — a race nobody sees.
    // Beyond five hundred paces the hull gains up to 30%; within firing range it goes back to normal.
    v.pace = 1 + clamp((d - 520) / 1600, 0, 0.3);
    const way = ai.way && dist(v.x, v.y, ai.way.x, ai.way.y) > 40 ? ai.way : null;
    const aim = way ? Math.atan2(way.y - v.y, way.x - v.x) : Math.atan2(pl.y - v.y, pl.x - v.x);
    v.steer = clamp(angleDiff(v.angle, aim) * 2.2, -1, 1);
    // With a route to follow it races: “keeping its distance” only applies when it can see you.
    v.throttle = way ? (Math.abs(angleDiff(v.angle, aim)) > 1.3 ? 0.4 : 1) : d > 300 ? 1 : d > 170 ? 0.3 : -0.35;
    v.handbrake = false;

    if (Math.abs(v.speed) < 14 && d > 190) {
      ai.jamT += dt;
      if (ai.jamT > 1.8) {
        ai.jamT = 0;
        ai.recoverT = 1.1;
        ai.recoverSteer = this.rng.chance(0.5) ? 1 : -1;
      }
    } else {
      ai.jamT = 0;
    }

    if (v.crew > 0 && d < COP_FIRE_RANGE && ai.fireT <= 0 && !pl.dying) {
      ai.fireT = 0.9 + Math.random() * 0.8;
      const spec = WEAPONS[v.copWeapon] || WEAPONS.pistol;
      shoot(game, v, spec, v.x + Math.cos(aim) * 28, v.y + Math.sin(aim) * 28, aim, {
        spreadMul: 3.4,
        ignoreVehicle: v,
      });
    }
  }

  // --- helicopter ------------------------------------------------------------
  updateChopper(dt, game, tier) {
    const c = this.chopper;
    // In the air or on a boat the helicopter is the only unit that really follows you: from
    // five-star stuff it becomes three-star stuff. A memory of a few seconds
    // (`offT`) keeps it from vanishing every time a boat touches the shore.
    this.offT = this.offRoad(game) ? 6 : Math.max(0, this.offT - dt);
    const wanted = tier.chopper || (this._level >= MARINE_LEVEL && this.offT > 0);
    if (!wanted) {
      if (c) this.chopper = null;
      return;
    }
    // Under siege the door is the only valid reference: `player.x/y` is the floor plan.
    const f = this.focus(game);
    if (!c) {
      this.chopperCd -= dt;
      if (this.chopperCd > 0) return;
      this.chopper = {
        x: f.x - 900, y: f.y - 700, z: CHOPPER_Z, angle: 0,
        beamX: f.x, beamY: f.y, lit: false,
        hp: CHOPPER_HP, fireT: 3, t: 0,
      };
      game.hud.toast('Helicopter incoming', 2.6);
      return;
    }

    const pl = game.player;
    c.t += dt;
    // Wide orbit above the player, with a lag: a perfect chase
    // would be a box glued to the camera.
    const orbit = 120;
    const tx = f.x + Math.cos(c.t * 0.42) * orbit;
    const ty = f.y + Math.sin(c.t * 0.42) * orbit;
    c.x = damp(c.x, tx, 0.85, dt);
    c.y = damp(c.y, ty, 0.85, dt);
    const heading = Math.atan2(ty - c.y, tx - c.x);
    if (Math.hypot(tx - c.x, ty - c.y) > 24) c.angle = heading;

    // The searchlight follows more slowly than the aircraft: you can get out of the cone. Under
    // siege there's nothing to light up: the player is under a roof.
    c.beamX = damp(c.beamX, f.x, 0.62, dt);
    c.beamY = damp(c.beamY, f.y, 0.62, dt);
    c.lit = !this.siegeDoor && !pl.dying && dist(pl.x, pl.y, c.beamX, c.beamY) < BEAM_R;

    if (c.lit) {
      c.fireT -= dt;
      if (c.fireT <= 0) {
        c.fireT = 2.4;
        this.chopperBurst(game, c);
      }
    }
  }

  /**
   * A burst from above. It doesn't go through the raycast: the shooter is at an altitude of 210 px, and
   * a grazing ray cast on the plane would hit the first building in the way.
   * It fires by estimate around the target, and whoever is too close to the centre takes it.
   */
  chopperBurst(game, c) {
    const pl = game.player;
    const cam = game.camera;
    const ox = c.x + (c.x - cam.cx) * (c.z / PROJ);
    const oy = c.y + (c.y - cam.cy) * (c.z / PROJ);
    for (let i = 0; i < 3; i++) {
      const dx = (Math.random() - 0.5) * 54;
      const dy = (Math.random() - 0.5) * 54;
      game.fx.addTracer(ox, oy, pl.x + dx, pl.y + dy, false);
      const off = Math.hypot(dx, dy);
      if (off < 13) {
        const l = off || 1;
        game.damagePlayer(11, -dx / l, -dy / l);
      } else {
        game.fx.addSparks(pl.x + dx, pl.y + dy, -dx, -dy, 2);
      }
    }
    game.alarm(pl.x, pl.y, 320, null);
  }

  /** Damage to the helicopter (from the weapons' raycast). */
  damageChopper(dmg, game) {
    const c = this.chopper;
    if (!c) return;
    c.hp -= dmg;
    if (c.hp > 0) return;
    const cam = game.camera;
    game.fx.addExplosion(c.x + (c.x - cam.cx) * (c.z / PROJ), c.y + (c.y - cam.cy) * (c.z / PROJ));
    game.fx.addExplosion(c.x, c.y);
    game.camera.addShake(22);
    game.audio?.explosion(c.x, c.y, 1.3);
    game.hud.toast('Helicopter down', 3);
    game.stats.choppers = (game.stats.choppers || 0) + 1;
    this.chopper = null;
    this.chopperCd = 40;
    game.wanted.report('copKill', game);
  }

  // --- spotting --------------------------------------------------------------
  /**
   * How far a patrol can see now. In the dark and in the rain you see
   * less, and that's what gives the day-night cycle a gameplay meaning: shaking off
   * a hunt at night in the rain really is easier, not just prettier.
   * The helicopter's searchlight, however, stays absolute — it's made precisely to
   * see at night, and taking that privilege away would make it an ornament.
   */
  visionScale(game) {
    const dc = game.dayCycle;
    if (!dc) return 1;
    return (1 - dc.light.lamps * 0.26) * (1 - dc.rain * 0.2);
  }

  computeSpotted(game) {
    const pl = game.player;
    if (pl.dying) return false;
    if (this.chopper && this.chopper.lit) return true;
    const k = this.visionScale(game);
    const foot = SEE_FOOT * k;
    const car = SEE_CAR * k;
    for (const p of this.cops) {
      if (p.dead) continue;
      if (dist(p.x, p.y, pl.x, pl.y) > foot) continue;
      if (hasLineOfSight(game, p.x, p.y, pl.x, pl.y)) return true;
    }
    for (const v of this.cars) {
      if (v.dead) continue;
      if (dist(v.x, v.y, pl.x, pl.y) > car) continue;
      if (hasLineOfSight(game, v.x, v.y, pl.x, pl.y)) return true;
    }
    // The patrol boat has two eyes too: without this line the wanted level
    // cools down while you find it fifty metres off your stern.
    for (const v of this.boats) {
      if (v.dead) continue;
      if (dist(v.x, v.y, pl.x, pl.y) > car) continue;
      if (hasLineOfSight(game, v.x, v.y, pl.x, pl.y)) return true;
    }
    return false;
  }

  /** Number of units in the field, for the debug panel. */
  get unitCount() {
    return this.cops.length + this.cars.length + this.boats.length + (this.chopper ? 1 : 0);
  }
}
