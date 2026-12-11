// Traffic: vehicle streaming around the player, AI driving on the road graph,
// obeying traffic lights, safe following distance, parked cars.
import { createVehicle, updateVehicle, airborne } from './vehicle.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { lanePoint, laneCount, laneOffset, canPass } from '../world/roadgraph.js';
import { DISTRICT_BY_ID } from '../world/districts.js';
import { angleDiff, clamp, circleRectPush, dist, pointSegment } from '../core/math.js';
import { createPed } from './pedestrians.js';
import { sameLevel } from '../world/overpass.js';

// How many cars are on the road around the player. Lowered from 54 to 44 with the
// driving revision (§5.10): with a real safe distance demand
// exceeded what signalled junctions can clear, and queues
// grew until they never cleared. Measured: at 48 median flow drops by
// 23%, at 44 by 6%. The capacity limit is somewhere in between.
const MAX_TRAFFIC = 44;
const MAX_PARKED = 24;

// Overtaking and lane choice according to the turn (§5.34). With `false` the
// driving is identical to before: the lane is chosen at random at spawn and
// never changes.
export const OVERTAKE = true;
const LANE = {
  slide: 1.1,       // lanes per second: 36 px in just over 0.9 s
  mandatory: 700,   // how far before the junction cars move into the turn lane (arterials have ~290 px edges: in practice at once)
  noOptional: 200,  // no overtaking in the last px: that's where you end up side by side
  minBetween: 3,    // seconds between two optional changes: without it, there's ping-pong
  minMandatory: 0.3,
  slower: 75,       // how much slower than one's own target the leader must be
  optional: true,   // optional overtaking (besides the turn lane)
  window: 26,       // width (px from the centre) within which a car occupies a lane
};

// Giving way to sirens (§5.36). An object and not loose constants: `on` switches
// everything off, including the squad cars' overtaking in `police.followRoads`.
export const YIELD = {
  on: true,
  range: 430,       // px: how far behind (or ahead, against the traffic) a squad car with its siren on makes itself heard
  band: 60,         // px of lateral offset within which the squad car is “on my road”
  hold: 1.4,        // s of courtesy after the last time it was in view: no flicker
  slow: 100,        // px/s: cap for whoever gives way, so the squad car has time to get past
  bias: 7,          // px towards the kerb on a single-lane road
  biasRate: 36,     // px/s
  nodeR: 330,       // a squad car with its siren on within this radius of the junction stops whoever is about to move off
  nodeHold: 4,      // s beyond which you move off anyway: courtesy mustn't jam a junction
};

const isTurn = (t) => t === 'destra' || t === 'sinistra';

// Driver temperaments (§5.50). Before, the difference between one car and another
// was ±20% speed, and on screen they all drove the same. `headway` scales the
// safe distance while moving, `slower` and `every` say how slow
// the car ahead must be for overtaking to be worth it and how often it's attempted, `honk` every
// how many seconds whoever is stuck in a queue honks (0: never).
export const TEMPER = {
  on: true,
  calmo:      { p: 0.22, aggr: [0.70, 0.84], headway: 1.3,  slower: 140, every: 6,   honk: 0 },
  normale:    { p: 0.63, aggr: [0.92, 1.08], headway: 1,    slower: 75,  every: 3,   honk: 0 },
  arrabbiato: { p: 0.15, aggr: [1.30, 1.48], headway: 0.62, slower: 22,  every: 1.1, honk: 2.4 },
};

/** A random temperament, with its aggressiveness. */
export function pickTemper(rng) {
  if (!TEMPER.on) return { temper: 'normale', aggression: rng.range(0.75, 1.2) };
  const r = rng.next();
  const temper = r < TEMPER.calmo.p ? 'calmo' : r < TEMPER.calmo.p + TEMPER.arrabbiato.p ? 'arrabbiato' : 'normale';
  const t = TEMPER[temper];
  return { temper, aggression: rng.range(t.aggr[0], t.aggr[1]) };
}

// Motorcycle gangs (§5.50): a leader and four to six scooters following him
// two by two, turning where he turns and speeding up if they fall behind.
export const GANG = {
  on: true,
  every: [40, 85],  // s between one gang and the next, around the player
  size: [4, 6],     // followers besides the leader
  spacing: 46,      // px between one pair and the next
  catchUp: 1.3,     // aggressiveness of whoever has fallen behind
  trail: 10,        // junctions the leader remembers for those following him
};

/** Half the width of the junction where `edge` ends; zero on a shape point. */
function nodeHalfOf(node, edge) {
  if (node.shape) return 0;
  return (edge.axis === 'v' ? node.hWidth : node.vWidth) / 2;
}

/** `choice`'s turn relative to the edge you arrive from: straight, right, left, U-turn. */
export function turnOf(edge, dir, choice) {
  if (!choice) return 'dritto';
  const c = choice.edge;
  const fx = dir > 0 ? edge.dx : -edge.dx, fy = dir > 0 ? edge.dy : -edge.dy;
  const gx = choice.dir > 0 ? c.dx : -c.dx, gy = choice.dir > 0 ? c.dy : -c.dy;
  // By angle and not by axis: on curved roads (§5.49) two consecutive chords have
  // different axes but are the same carriageway.
  const dot = fx * gx + fy * gy;
  if (dot > 0.7) return 'dritto';
  if (dot < -0.7) return 'inversione';
  // y pointing down: a positive cross product is a right turn.
  return fx * gy - fy * gx > 0 ? 'destra' : 'sinistra';
}

// Clear space between bumpers that a car wants ahead of it when stationary. All
// safe distances start from here and are measured **between the bodies**:
// comparing centres would make braking start when the two vehicles are
// already touching (a saloon is 78 px long).
const GAP_STOP = 13;

/** Streaming ring tied to the viewport: cars spawn just out of view. */
function ringFor(game) {
  const cam = game.camera;
  const viewR = Math.hypot(cam.viewW, cam.viewH) / (2 * cam.zoom);
  return { min: 0, max: Math.max(viewR + 620, viewR * 2.1), despawn: Math.max(viewR + 1100, viewR * 2.9) };
}

/** True if the point is outside the framed rectangle (with margin). */
function outsideView(game, x, y, margin = 60) {
  const b = game.camera.bounds(margin);
  return x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h;
}


export class TrafficSystem {
  constructor(city, rng, vehicles) {
    this.city = city;
    this.rng = rng;
    this.vehicles = vehicles;
    this.parkingSpots = this.collectParkingSpots();
    this.spawnTimer = 0;
    this.tmp = {};
    this.sirens = [];   // the squad cars with sirens on and moving, rebuilt every frame (§5.36)
  }

  /**
   * Bays only where a car can really get in and out: pier yards,
   * alleys and courtyards connected to the road by an alley.
   */
  collectParkingSpots() {
    const spots = [];
    const STEP = 46;
    for (const b of this.city.blocks) {
      const areas = [];
      if (b.type === 'dock') areas.push(...b.yards);
      else {
        if (b.courtyard && b.reachable) areas.push(b.courtyard);
        for (const a of b.alleys) areas.push(a);
      }
      for (const y of areas) {
        if (y.w < 62 || y.h < 52) continue;
        const alongX = y.w >= y.h;
        const count = Math.min(5, Math.floor((alongX ? y.w : y.h) / STEP));
        for (let i = 0; i < count; i++) {
          if (!this.rng.chance(0.6)) continue;
          spots.push({
            x: alongX ? y.x + STEP * 0.5 + i * STEP : y.x + Math.min(24, y.w * 0.35),
            y: alongX ? y.y + Math.min(24, y.h * 0.35) : y.y + STEP * 0.5 + i * STEP,
            angle: alongX ? Math.PI / 2 : 0,
            district: b.district,
            taken: false,
          });
        }
      }
    }
    return this.rng.shuffle(spots);
  }

  update(dt, game) {
    this.stream(dt, game);
    const sir = this.sirens;
    sir.length = 0;
    if (YIELD.on) {
      // A roadblock has a siren but isn't coming from anywhere; nor is a squad car
      // that has been abandoned.
      for (const v of this.vehicles) {
        if (v.siren && v.driver === 'cop' && !v.dead && !v.deployed && !v.blockCar && Math.abs(v.speed) > 30) sir.push(v);
      }
    }
    for (const v of this.vehicles) {
      if (v.driver === 'player') continue;
      if (v.driver === 'ai') this.driveAI(v, dt, game);
      updateVehicle(v, dt, game);
    }
  }

  /**
   * Aircraft on the apron and moored boats. They don't go through streaming:
   * they're born once at boot and stay there for ever (`protect`), because an
   * airport without planes or a port without boats are two empty yards — and
   * because they're the only way to reach them, so they can't vanish while
   * you're on your way. They sleep like parked cars: `moored` makes
   * `updateVehicle` exit at once, so twenty-four stationary vehicles cost nothing.
   */
  placeSpecialVehicles(game) {
    const rng = this.rng;
    const put = (kind, x, y, angle) => {
      const v = createVehicle(kind, x, y, angle, rng.int(0, 9));
      v.driver = null;
      v.handbrake = true;
      v.moored = true;
      v.protect = true;
      this.vehicles.push(v);
      return v;
    };
    for (const s of this.city.airSpots) put(s.kind, s.x, s.y, s.angle);
    for (const s of this.city.boatSpots) put(s.kind, s.x, s.y, s.angle);
  }

  /** Populates the city on first start, even in the player's view. */
  prewarm(game, cars = 70, parked = 30) {
    for (let i = 0; i < cars * 3 && this.countTraffic() < cars; i++) {
      this.spawnTrafficNear(game.player, game, { min: 130, max: 1500, allowVisible: true });
    }
    for (let i = 0; i < parked * 3 && this.countParked() < parked; i++) {
      this.spawnParkedNear(game.player, game, 90);
    }
  }

  /**
   * How many cars are on the road. A `life.js` pilot has `ai.mode` and isn't
   * traffic: counting it would mean every passing plane removes a saloon
   * from the road below.
   */
  countTraffic() {
    let n = 0;
    for (const v of this.vehicles) if (v.driver === 'ai' && !(v.ai && (v.ai.mode || v.ai.scripted))) n++;
    return n;
  }

  countParked() {
    let n = 0;
    for (const v of this.vehicles) if (v.spot) n++;
    return n;
  }

  /** A special vehicle (plane, helicopter, boat) that has been stolen doesn't return to its mooring. */
  releaseMoored(v) {
    if (!v.moored) return;
    v.moored = false;
    v.protect = false;
  }

  // --- streaming -------------------------------------------------------------
  stream(dt, game) {
    const p = game.player;
    const vehicles = this.vehicles;
    const ring = ringFor(game);

    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.dead) v.deadT = (v.deadT || 0) + dt;
      if (v.driver === 'player' || v.protect) continue;
      const d = dist(v.x, v.y, p.x, p.y);
      const hopeless = v.ai && v.ai.jamCount > 1 && outsideView(game, v.x, v.y, 90);
      if (d > ring.despawn || (v.dead && v.deadT > 22) || hopeless) {
        if (v.spot) v.spot.taken = false;
        vehicles.splice(i, 1);
      }
    }

    const traffic = this.countTraffic();
    const parked = this.countParked();

    this.spawnTimer -= dt;
    const district = game.city.districtAt(p.x, p.y);
    const wanted = Math.round(MAX_TRAFFIC * (district.trafficDensity || 1) * game.trafficScale);

    if (this.spawnTimer <= 0 && traffic < wanted) {
      this.spawnTimer = 0.1;
      // The further we are from the quota, the more cars we spawn per frame.
      const burst = traffic < wanted * 0.6 ? 3 : 1;
      for (let i = 0; i < burst; i++) this.spawnTrafficNear(p, game, ring);
    }
    if (parked < MAX_PARKED) this.spawnParkedNear(p, game);

    if (GANG.on && !game.indoors) {
      if (this.gangT === undefined) this.gangT = this.rng.range(8, 20);
      this.gangT -= dt;
      if (this.gangT <= 0) this.gangT = this.spawnGang(p, game, ring) ? this.rng.range(GANG.every[0], GANG.every[1]) : 4;
    }
  }

  /**
   * A motorcycle gang just out of view, on an arterial: the leader in front and
   * the followers behind in pairs, one per lane. Returns the leader, or `null` if there
   * wasn't a long and clear enough road.
   */
  spawnGang(p, game, ring = ringFor(game)) {
    const rng = this.rng;
    const near = this.city.graph.edgesNear(p.x, p.y, ring.max).filter((e) => e.arterial && e.len > 260);
    const n = rng.int(GANG.size[0], GANG.size[1]);
    const rows = Math.ceil(n / 2);
    for (let attempt = 0; attempt < 12 && near.length; attempt++) {
      const edge = rng.pick(near);
      const dir = rng.chance(0.5) ? 1 : -1;
      const s0 = Math.min(edge.len - 30, 40 + rows * GANG.spacing + rng.range(0, 60));
      if (s0 - rows * GANG.spacing < 10) continue;
      const head = lanePoint(edge, dir, 0, s0, {});
      const d = dist(head.x, head.y, p.x, p.y);
      if (d > ring.max || !outsideView(game, head.x, head.y, 70)) continue;
      const spots = [{ lane: rng.int(0, 1), s: s0 }];
      for (let i = 0; i < n; i++) spots.push({ lane: i % 2, s: s0 - GANG.spacing * (1 + (i >> 1)) });
      const pts = spots.map((q) => lanePoint(edge, dir, q.lane, q.s, {}));
      if (pts.some((pt) => this.vehicles.some((v) => dist(v.x, v.y, pt.x, pt.y) < 60))) continue;
      const color = rng.int(0, 9);
      const gang = { members: [], trail: [] };
      let leader = null;
      spots.forEach((q, i) => {
        const pt = pts[i];
        const v = createVehicle('scooter', pt.x, pt.y, pt.angle, color);
        v.driver = 'ai';
        v.lightsOn = true;
        v.ai = {
          edge, dir, lane: q.lane, s: q.s,
          target: this.cruiseSpeed(edge, 'scooter', rng) * 1.08,
          nextChoice: null, waitT: 0, jamT: 0, recoverT: 0, recoverSteer: 0,
          // The leader keeps a pace the followers can exceed: with the same
          // aggressiveness they all reach top speed and whoever is behind stays behind.
          temper: 'arrabbiato', aggression: i === 0 ? rng.range(1.0, 1.08) : rng.range(1.1, 1.2), honkT: 0,
          gang, gangI: i,
        };
        if (i === 0) leader = v;
        gang.members.push(v);
        this.vehicles.push(v);
      });
      gang.leader = leader;
      return leader;
    }
    return null;
  }

  spawnTrafficNear(p, game, ring = ringFor(game)) {
    const graph = this.city.graph;
    const rng = this.rng;
    const near = graph.edgesNear(p.x, p.y, ring.max);
    if (!near.length) return null;
    for (let attempt = 0; attempt < 22; attempt++) {
      const edge = rng.pick(near);
      const dir = rng.chance(0.5) ? 1 : -1;
      const lane = rng.int(0, laneCount(edge) - 1);
      const s = rng.range(18, Math.max(22, edge.len - 18));
      const pt = lanePoint(edge, dir, lane, s, this.tmp);
      const d = dist(pt.x, pt.y, p.x, p.y);
      if (d > ring.max || d < ring.min) continue;
      if (!ring.allowVisible && !outsideView(game, pt.x, pt.y, 70)) continue;
      // Don't make a car appear on top of another. The space required is what
      // the AI will keep anyway: a fixed 88 px is fine between two saloons and is
      // *inside* a 158-long bus. The clump that came out of it before untangled
      // by shoving; now that cars give way to each other, it doesn't untangle any more —
      // and `prewarm` can spawn even in the field of view.
      let clear = true;
      for (const v of this.vehicles) {
        const need = 54 + VEHICLE_TYPES[v.kind].len * 0.5 + GAP_STOP;
        if (dist(v.x, v.y, pt.x, pt.y) < need) { clear = false; break; }
      }
      if (!clear) continue;

      // Busan and Jeju have their own districts (§5.41): the vehicle mix is theirs, not that
      // of the Seoul district with the same id. For Seoul the result is identical.
      const here = this.city.districtAt(pt.x, pt.y);
      const district = here.region && here.region !== 'seoul' ? here : DISTRICT_BY_ID[here.id];
      let kind = rng.pick(district.vehicleMix);
      // Buses and lorries only on boulevards: in tight junctions they get stuck.
      if ((kind === 'bus' || kind === 'truck') && !edge.arterial) {
        kind = rng.pick(district.vehicleMix.filter((k) => k !== 'bus' && k !== 'truck'));
      }
      const v = createVehicle(kind, pt.x, pt.y, pt.angle, rng.int(0, 9));
      v.driver = 'ai';
      v.lightsOn = game.isNight;
      v.ai = {
        edge, dir, lane, s,
        target: this.cruiseSpeed(edge, kind, rng),
        nextChoice: null,
        waitT: 0,
        jamT: 0,
        recoverT: 0,
        recoverSteer: 0,
        ...pickTemper(rng),
        honkT: 0,
      };
      this.vehicles.push(v);
      return v;
    }
    return null;
  }

  cruiseSpeed(edge, kind, rng) {
    const spec = VEHICLE_TYPES[kind];
    const base = edge.arterial ? 205 : 148;
    return Math.min(spec.topSpeed * 0.82, base * rng.range(0.86, 1.14));
  }

  spawnParkedNear(p, game, minD = 200) {
    const rng = this.rng;
    for (let attempt = 0; attempt < 14; attempt++) {
      const spot = rng.pick(this.parkingSpots);
      if (!spot || spot.taken) continue;
      const d = dist(spot.x, spot.y, p.x, p.y);
      if (d < minD || d > 1100) continue;
      // The space must be clear of street furniture
      let blocked = false;
      const solids = this.city.solidGrid.queryRect(spot.x - 40, spot.y - 40, 80, 80);
      for (const s of solids) {
        if (circleRectPush(spot.x, spot.y, 22, s)) { blocked = true; break; }
      }
      if (blocked) continue;
      const there = this.city.districtAt(spot.x, spot.y);
      const district = there.region && there.region !== 'seoul' ? there : (DISTRICT_BY_ID[spot.district] || DISTRICT_BY_ID.hongdae);
      const kind = rng.pick(district.vehicleMix.filter((k) => k !== 'bus'));
      const v = createVehicle(kind, spot.x, spot.y, spot.angle + rng.range(-0.05, 0.05), rng.int(0, 9));
      v.driver = null;
      v.handbrake = true;
      v.spot = spot;
      spot.taken = true;
      this.vehicles.push(v);
      return v;
    }
    return null;
  }

  /**
   * A stationary car that becomes traffic again (the repaired broken-down car, §5.51): any
   * AI driver, hooked onto the nearest lane.
   */
  adopt(v, game) {
    const near = this.city.graph.edgesNear(v.x, v.y, 260);
    if (!near.length) return false;
    v.driver = 'ai';
    v.handbrake = false;
    v.lightsOn = game.isNight;
    v.ai = {
      edge: near[0], dir: 1, lane: 1, s: 0,
      target: this.cruiseSpeed(near[0], v.kind, this.rng),
      nextChoice: null, waitT: 0, jamT: 0, recoverT: 0, recoverSteer: 0,
      ...pickTemper(this.rng), honkT: 0,
    };
    if (!this.reacquireLane(v)) { v.ai = null; v.driver = null; v.handbrake = true; return false; }
    v.ai.target = this.cruiseSpeed(v.ai.edge, v.kind, this.rng);
    return true;
  }

  /** The AI driver is thrown out and runs away on foot. */
  ejectDriver(v, game) {
    const spec = VEHICLE_TYPES[v.kind];
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const ped = createPed(
      'civil',
      v.x - sin * spec.wid * 0.8,
      v.y + cos * spec.wid * 0.8,
      this.rng
    );
    ped.panic = 6;
    ped.angle = v.angle + Math.PI / 2;
    game.peds.push(ped);
    v.ai = null;
    v.driver = null;
  }

  /**
   * Hooks a vehicle back onto the most sensible lane: it's needed after a collision,
   * when the car ends up crooked or off the carriageway.
   */
  reacquireLane(v) {
    const graph = this.city.graph;
    const near = graph.edgesNear(v.x, v.y, 260);
    if (!near.length) return false;
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);
    let best = null;
    let bestScore = -Infinity;
    for (const e of near) {
      const p = pointSegment(v.x, v.y, e.ax, e.ay, e.bx, e.by);
      const dot = cos * e.dx + sin * e.dy;
      const dir = dot >= 0 ? 1 : -1;
      // It prefers the nearby road and the direction of travel compatible with the nose.
      // The continuity bonus is what avoids reversing direction after a
      // bump that has turned the car: changing lane means crossing the
      // opposite one, and for two seconds you drive against the traffic.
      let score = -p.dist * 0.6 + Math.abs(dot) * 90;
      if (e === v.ai.edge && dir === v.ai.dir) score += 120;
      if (score > bestScore) {
        bestScore = score;
        best = { edge: e, dir, s: dir > 0 ? p.t * e.len : (1 - p.t) * e.len };
      }
    }
    if (!best) return false;
    v.ai.edge = best.edge;
    v.ai.dir = best.dir;
    v.ai.lane = Math.min(v.ai.lane, laneCount(best.edge) - 1);
    if (v.ai.laneF !== undefined) v.ai.laneF = v.ai.lane;
    v.ai.s = best.s;
    v.ai.nextChoice = null;
    v.ai.jamT = 0;
    v.ai.recoverT = 0;
    return true;
  }

  // --- story cars ----------------------------------------------------------------
  //
  // Traffic chooses at random at every junction, and that's right: none of those
  // drivers is going anywhere. A mission, on the other hand, needs
  // a car that **arrives** — M3's courier leaves an Itaewon 편의점 and
  // goes down into a Gangnam car park, and the tail is the whole scene.
  //
  // The calculation is the same A* that draws the route on the map (§5.30): it's done
  // **once** at departure, and from then on the car looks for nothing — at every
  // junction it checks which node comes next in the queue and takes the edge that leads there.
  // The rest of traffic (lights, safe distance, queues, bumps)
  // applies to it as to all, and it's what makes it look like a car and not a
  // rail: if someone pulls in front of it, it brakes.

  /**
   * A car driven by the story, placed on the lane nearest a point.
   *
   * It's born `protect`: streaming clears away whoever is far (§5.10), and whoever
   * is tailing **must** be able to stay three hundred metres behind without the
   * car ahead vanishing. It's up to whoever created it to remove it.
   */
  spawnScripted(kind, x, y, game, opts = {}) {
    const graph = this.city.graph;
    const near = graph.edgesNear(x, y, opts.radius || 420);
    if (!near.length) return null;
    let best = null;
    let bestD = Infinity;
    for (const e of near) {
      const p = pointSegment(x, y, e.ax, e.ay, e.bx, e.by);
      if (p.dist >= bestD) continue;
      bestD = p.dist;
      best = { edge: e, t: p.t };
    }
    if (!best) return null;
    const dir = opts.dir || 1;
    const lane = Math.min(opts.lane || 0, laneCount(best.edge) - 1);
    const s = Math.max(20, Math.min(best.edge.len - 20, (dir > 0 ? best.t : 1 - best.t) * best.edge.len));
    const pt = lanePoint(best.edge, dir, lane, s, {});
    const v = createVehicle(kind, pt.x, pt.y, pt.angle, opts.colorIndex ?? this.rng.int(0, 9));
    v.driver = 'ai';
    v.protect = true;
    v.lightsOn = opts.lightsOn ?? game.isNight;
    v.ai = {
      edge: best.edge, dir, lane, s,
      target: opts.speed || this.cruiseSpeed(best.edge, kind, this.rng),
      nextChoice: null,
      waitT: 0,
      jamT: 0,
      recoverT: 0,
      recoverSteer: 0,
      aggression: opts.aggression || 1,
      honkT: 0,
      scripted: true,
    };
    this.vehicles.push(v);
    return v;
  }

  /**
   * “Go there.” Computes the queue of junctions once and leaves it written on the car.
   * Without a graph — or with a destination in another component, which happens in Jeju — we don't
   * lie: `false` is returned, and the caller knows they don't have a car
   * that arrives.
   */
  sendTo(v, x, y, game) {
    const graph = this.city.graph;
    if (!v.ai || !graph || !game.route) return false;
    const chain = game.route.solve(graph, graph.nearestNode(v.x, v.y), graph.nearestNode(x, y));
    if (!chain) return false;
    v.ai.plan = chain.map((n) => n.id);
    v.ai.planI = 0;
    v.ai.arrive = { x, y };
    v.ai.arrived = false;
    v.ai.nextChoice = null;
    v.ai.scripted = true;
    return true;
  }

  /**
   * The next edge at a junction. Without a route it's the usual (random,
   * preferring straight on); with a route it's the one that leads to the
   * next node.
   *
   * **A route can be lost, and it isn't a fault**: a collision that
   * turns the car is enough, and `reacquireLane` puts it back on a road that wasn't in the
   * queue. Then it's recomputed from where it ended up — once, and towards the same
   * destination. If even that fails, the car becomes traffic again: better a courier who
   * takes a wrong turn than a courier stuck in the middle of a junction.
   */
  chooseNext(v, node, fromEdge, game) {
    const ai = v.ai;
    const graph = this.city.graph;
    if (ai.plan) {
      const lane = this.planLane(ai, node);
      if (lane) return lane;
      if (ai.arrive && game && this.sendTo(v, ai.arrive.x, ai.arrive.y, game)) {
        const retry = this.planLane(ai, node);
        if (retry) return retry;
      }
      ai.plan = null;
    }
    const gang = ai.gang;
    if (gang && ai.gangI > 0 && gang.leader && gang.leader.ai && !gang.leader.dead) {
      // Where the leader has passed you go where he went; outside his wake (a
      // bump, a queue taken sideways) the shortest road towards him is sought.
      const step = gang.trail.find((t) => t.node === node.id && t.edge !== fromEdge);
      if (step) return { edge: step.edge, dir: step.dir };
      const L = gang.leader;
      const chain = game?.route?.solve(graph, node, graph.nearestNode(L.x, L.y));
      if (chain && chain.length > 1) {
        for (const o of node.out) {
          if ((o.dir > 0 ? o.edge.b : o.edge.a) === chain[1].id) return { edge: o.edge, dir: o.dir };
        }
      }
    }
    return graph.nextLane(node, fromEdge, this.rng);
  }

  /** The edge from `node` to the next node in the queue, or `null`. */
  planLane(ai, node) {
    const plan = ai.plan;
    if (!plan) return null;
    // Nodes already passed are consumed here: the queue is a path, not a queue of
    // orders, and the junction we're at may be the third as well as the first.
    while (ai.planI < plan.length && plan[ai.planI] === node.id) ai.planI++;
    const want = plan[ai.planI];
    if (want === undefined) return null;
    for (const o of node.out) {
      if ((o.dir > 0 ? o.edge.b : o.edge.a) === want) return { edge: o.edge, dir: o.dir };
    }
    return null;
  }

  // --- lane and overtaking (§5.34) ---------------------------------------------
  //
  // The piece missing in the first attempt (docs/storico/04-traffico.md) was choosing the
  // lane **according to the turn**: the right lane is for whoever turns
  // right, the left one for whoever turns left, and whoever goes straight on stays where there's
  // room. The turn is decided as soon as you enter the edge, not at the junction.

  /**
   * Is there room, at this instant, in lane `want`? Ahead and behind, with a
   * space that grows with relative speed: whoever comes from behind faster
   * than us needs more road than whoever is level with us.
   * Returns `null` if it's taken, otherwise the gap ahead and the speed of whoever closes it.
   */
  laneProbe(v, spec, ai, want, game, eager = false) {
    // Whoever must move over (the turn is close) settles for less space.
    const k = eager ? 0.6 : 1;
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const delta = laneOffset(ai.edge, want) - laneOffset(ai.edge, ai.laneF);
    const mySpeed = Math.max(0, v.speed);
    let gapAhead = Infinity, speedAhead = Infinity;
    for (const o of game.vehicleGrid.queryCircle(v.x, v.y, 300)) {
      if (o === v || airborne(o) || !sameLevel(v, o)) continue;
      const dx = o.x - v.x, dy = o.y - v.y;
      const lat = -dx * sin + dy * cos;
      if (Math.abs(lat - delta) > LANE.window) continue;
      const fwd = dx * cos + dy * sin;
      const ospec = VEHICLE_TYPES[o.kind];
      const half = (spec.len + ospec.len) * 0.5;
      const oSp = Math.max(0, o.vx * cos + o.vy * sin);
      if (fwd >= 0) {
        const gap = fwd - half;
        if (gap < GAP_STOP + (eager ? 2 : 12) + Math.max(0, mySpeed - oSp) * 0.9 * k) return null;
        if (gap < gapAhead) { gapAhead = gap; speedAhead = oSp; }
      } else {
        const gap = -fwd - half;
        if (gap < (eager ? 10 : 16) + Math.max(0, oSp - mySpeed) * 1.1 * k + oSp * 0.1 * k) return null;
      }
    }
    return { gap: gapAhead, speed: speedAhead };
  }

  /** Picks the desired lane and slides into it. Only for free traffic. */
  laneLogic(v, spec, dt, game, edge, endNode, nodeHalf) {
    const ai = v.ai;
    if (ai.laneF === undefined) { ai.laneF = ai.lane; ai.lcAge = 99; }
    ai.lcAge += dt;
    const maxLane = laneCount(edge) - 1;
    if (maxLane < 1) { ai.lane = 0; ai.laneF = 0; return; }
    // Sliding: the offset changes continuously, never in jumps.
    if (ai.laneF !== ai.lane) {
      const step = LANE.slide * dt;
      ai.laneF = Math.abs(ai.lane - ai.laneF) <= step ? ai.lane : ai.laneF + Math.sign(ai.lane - ai.laneF) * step;
      return;
    }
    // A squad car with its siren on behind: from the inner lane you move to the
    // outer one (if there's room) and that's it, no other decision while the courtesy lasts.
    if (ai.yieldT > 0) {
      if (ai.lane === 0 && this.laneProbe(v, spec, ai, 1, game, true)) { ai.lane = 1; ai.lcAge = 0; }
      return;
    }
    if (!ai.nextChoice) ai.nextChoice = this.chooseNext(v, endNode, edge, game);
    const turn = turnOf(edge, ai.dir, ai.nextChoice);
    const toEnd = edge.len - nodeHalf - ai.s;
    let want = ai.lane;
    let forced = false;
    if (turn === 'destra') want = 1;
    else if (turn === 'sinistra' || turn === 'inversione') want = 0;
    if (want !== ai.lane && toEnd < LANE.mandatory && ai.lcAge > LANE.minMandatory) forced = true;
    else want = ai.lane;
    // A broken-down car in the lane (§5.51): it's avoided anyway, even if you turn afterwards.
    if (ai.leadBroken && ai.leadGap < 160 && ai.lcAge > LANE.minMandatory) { want = 1 - ai.lane; forced = true; }
    // Optional overtaking: only if going straight on, the leader is noticeably
    // slower than we'd like to go and the other side is better.
    let probe = null;
    const T = TEMPER[ai.temper] || TEMPER.normale;
    const rash = ai.temper === 'arrabbiato';
    if (!forced && LANE.optional && turn === 'dritto' && toEnd > LANE.noOptional && ai.lcAge > (TEMPER.on ? T.every : LANE.minBetween)
        && ai.leadGap < (rash ? 160 : 120) && ai.leadSpeed < ai.target * ai.aggression - (TEMPER.on ? T.slower : LANE.slower)) {
      want = 1 - ai.lane;
      probe = this.laneProbe(v, spec, ai, want, game);
      // Whoever is in a hurry settles for a shorter gap.
      if (!probe || probe.gap < Math.max(rash ? 110 : 180, ai.leadGap + (rash ? 50 : 100)) || probe.speed < ai.leadSpeed + (rash ? 15 : 40)) return;
    } else if (!forced) return;
    else probe = this.laneProbe(v, spec, ai, want, game, true);
    if (!probe) return;
    ai.lane = want;
    ai.lcAge = 0;
  }

  // --- sirens (§5.36) ----------------------------------------------------------

  /**
   * Is there a squad car with its siren on on my road — behind in the same direction, or
   * oncoming ahead? It's counted in `ai.yieldT`, which lasts `YIELD.hold` after
   * the last time it was seen (otherwise you give way and resume on every frame
   * in which the squad car leaves the band). Returns the distance of the nearest.
   */
  sirenWatch(v, ai, dt) {
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    let near = Infinity;
    for (const c of this.sirens) {
      const dx = c.x - v.x, dy = c.y - v.y;
      const lat = -dx * sin + dy * cos;
      if (Math.abs(lat) > YIELD.band) continue;
      const fwd = dx * cos + dy * sin;
      const same = Math.cos(c.angle - v.angle);
      let d = Infinity;
      if (same > 0.7 && fwd < 40 && fwd > -YIELD.range) d = Math.max(0, -fwd);
      else if (same < -0.7 && fwd > 20 && fwd < YIELD.range * 0.7) d = fwd;
      if (d < near) near = d;
    }
    if (near < Infinity) ai.yieldT = YIELD.hold;
    else if (ai.yieldT > 0) ai.yieldT = Math.max(0, ai.yieldT - dt);
    return near;
  }

  /**
   * Is a squad car with its siren on about to cross the junction ahead of me, from another
   * road or oncoming? Then we don't move off (squad cars don't look at traffic lights).
   */
  sirenCrossing(v, node) {
    for (const c of this.sirens) {
      const dx = node.x - c.x, dy = node.y - c.y;
      if (dx * dx + dy * dy > YIELD.nodeR * YIELD.nodeR) continue;
      if (c.vx * dx + c.vy * dy <= 0) continue;   // it's moving away
      if (Math.cos(c.angle - v.angle) > 0.7) continue;   // same direction: it's a case for `sirenWatch`
      return true;
    }
    return false;
  }

  /** The waypoint ahead of the nose, moved towards the kerb if giving way. */
  wayPoint(ai, look) {
    const wp = lanePoint(ai.edge, ai.dir, ai.laneF ?? ai.lane, ai.s + look, this.tmp);
    if (ai.bias) {
      wp.x -= Math.sin(wp.angle) * ai.bias;
      wp.y += Math.cos(wp.angle) * ai.bias;
    }
    return wp;
  }

  // --- AI driving -------------------------------------------------------------
  driveAI(v, dt, game) {
    const ai = v.ai;
    if (!ai) return;
    // Whoever has a `mode` doesn't drive on this grid: they fly, sail, plough a field or
    // are fleeing. The physics stays this one, what changes is only who writes throttle and
    // steering (see `life.js`).
    if (ai.mode) {
      if (game.life) game.life.drive(v, dt, game);
      return;
    }
    const graph = this.city.graph;
    const spec = VEHICLE_TYPES[v.kind];

    // Clearing the junction just crossed. The reservation **can't** be
    // released on the edge change: there the nose is already on the new road but the tail is
    // still in the middle of the junction, and the perpendicular axis sets off into whoever
    // is still crossing. That's where the cross-shaped jams came from, with
    // two vehicles stopped inside the junction, each in front of the other.
    if (ai.clearing) {
      const c = ai.clearing;
      if ((v.x - c.node.x) ** 2 + (v.y - c.node.y) ** 2 > c.r * c.r) {
        if (c.node.claimAxis === c.axis) c.node.claimAxis = null;
        ai.clearing = null;
      } else if (c.node.claimAxis === c.axis) {
        c.node.claimT = game.time;
      }
    }

    // Recovery: reversing manoeuvre after getting stuck.
    if (ai.recoverT > 0) {
      ai.recoverT -= dt;
      v.throttle = -(ai.recoverPower || 0.42);
      v.steer = ai.recoverSteer;
      v.handbrake = false;
      if (ai.recoverT <= 0) this.reacquireLane(v);
      return;
    }

    // Progress along the current edge: projection of the position onto the axis.
    const projectS = () => {
      const e = ai.edge;
      ai.s = ai.dir > 0
        ? (v.x - e.ax) * e.dx + (v.y - e.ay) * e.dy
        : (e.bx - v.x) * e.dx + (e.by - v.y) * e.dy;
    };
    projectS();

    let edge = ai.edge;
    let endNode = graph.nodeById(ai.dir > 0 ? edge.b : edge.a);
    let nodeHalf = nodeHalfOf(endNode, edge);

    // Early choice of the next edge
    if (!ai.nextChoice && ai.s > edge.len - 150) {
      ai.nextChoice = this.chooseNext(v, endNode, edge, game);
    }

    // Transition to the next edge. Progress must be reprojected at once onto the
    // new edge, otherwise the waypoint ends up off the road and the car gets stuck.
    if (ai.s > edge.len - nodeHalf * 0.35) {
      const choice = ai.nextChoice || this.chooseNext(v, endNode, edge, game);
      if (choice) {
        const turn = OVERTAKE && !ai.scripted ? turnOf(edge, ai.dir, choice) : null;
        ai.edge = choice.edge;
        ai.dir = choice.dir;
        ai.lane = Math.min(ai.lane, laneCount(choice.edge) - 1);
        if (turn) {
          // You enter the lane the turn itself indicates: on the right the
          // outer one, on the left the inner one. Geometry decides it.
          if (laneCount(choice.edge) > 1 && (turn === 'destra' || turn === 'sinistra')) ai.lane = turn === 'destra' ? 1 : 0;
          ai.laneF = ai.laneF === undefined || ai.lane !== Math.round(ai.laneF) ? ai.lane : Math.min(ai.laneF, laneCount(choice.edge) - 1);
          ai.lcAge = 0;
        }
        if (ai.gang && ai.gangI === 0) {
          const tr = ai.gang.trail;
          tr.push({ node: endNode.id, from: edge, edge: choice.edge, dir: choice.dir, t: game.time });
          if (tr.length > GANG.trail) tr.shift();
        }
        ai.nextChoice = null;
        ai.target = this.cruiseSpeed(choice.edge, v.kind, this.rng) * (ai.gang ? 1.08 : 1);
        ai.clearing = endNode.claimAxis === edge.axis
          ? { node: endNode, axis: edge.axis, r: nodeHalf + spec.len * 0.15 }
          : null;
        projectS();
        edge = ai.edge;
        endNode = graph.nodeById(ai.dir > 0 ? edge.b : edge.a);
        nodeHalf = nodeHalfOf(endNode, edge);
      }
    }

    // Giving way to a squad car with its siren on (§5.36): state, and offset towards the
    // kerb where there's only one lane (on arterials you change lane, in
    // `laneLogic`).
    if (YIELD.on && !ai.scripted) {
      if (this.sirens.length) this.sirenWatch(v, ai, dt);
      else if (ai.yieldT > 0) ai.yieldT = Math.max(0, ai.yieldT - dt);
      const wantBias = ai.yieldT > 0 && laneCount(edge) === 1 ? YIELD.bias : 0;
      if (ai.bias || wantBias) {
        const step = YIELD.biasRate * dt;
        const cur = ai.bias || 0;
        ai.bias = Math.abs(wantBias - cur) <= step ? wantBias : cur + Math.sign(wantBias - cur) * step;
      }
    } else if (ai.bias || ai.yieldT) {
      ai.bias = 0;
      ai.yieldT = 0;
    }

    if (OVERTAKE && !ai.scripted) this.laneLogic(v, spec, dt, game, edge, endNode, nodeHalf);

    // Waypoint ahead of the nose, on the lane centre (fractional if
    // sliding from one to the other)
    const look = 34 + Math.abs(v.speed) * 0.34;
    let wp = this.wayPoint(ai, look);
    let heading = angleDiff(v.angle, Math.atan2(wp.y - v.y, wp.x - v.x));

    // Turned sideways or pushed off the road: hook the lane back on and recompute.
    // We don't exit the function: the throttle command must always be updated.
    if (Math.abs(heading) > 1.85 || Math.hypot(wp.x - v.x, wp.y - v.y) > 240) {
      if (this.reacquireLane(v)) {
        edge = ai.edge;
        endNode = graph.nodeById(ai.dir > 0 ? edge.b : edge.a);
        nodeHalf = nodeHalfOf(endNode, edge);
        wp = this.wayPoint(ai, look);
        heading = angleDiff(v.angle, Math.atan2(wp.y - v.y, wp.x - v.x));
      }
      if (Math.abs(heading) > 2.4) {
        ai.recoverT = 1.0;
        ai.recoverSteer = heading > 0 ? -1 : 1;
        v.throttle = -0.5;
        v.steer = ai.recoverSteer;
        return;
      }
    }
    v.steer = clamp(heading * 2.3, -1, 1);

    // --- perception -------------------------------------------------------------
    // First you look, then you decide. `cap` is the maximum speed compatible with
    // what's ahead; `queued` distinguishes “in a queue” from “stuck”, and it's
    // the difference that decides whether a manoeuvre is worth attempting.
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const cap = this.senseAhead(v, spec, cos, sin, dt, game);
    const queued = cap < 42;

    let aggr = ai.aggression;
    if (ai.gang) aggr = this.gangPace(v, ai);
    let target = Math.min(ai.target * aggr, spec.topSpeed * 0.9);
    // Whoever gives way slows down: the squad car must have time to slip through.
    if (ai.yieldT > 0) target = Math.min(target, YIELD.slow);

    // Imminent bend: really slow down. At 90 px/s a car cuts the corner
    // and ends up on the pavement, where it stays stuck.
    if (ai.nextChoice && ai.s > edge.len - 175 && isTurn(turnOf(edge, ai.dir, ai.nextChoice))) {
      target = Math.min(target, 64);
    }
    // Even right after the turn the speed must be kept low until you're
    // realigned with the new lane.
    if (Math.abs(heading) > 0.5) target = Math.min(target, 96);

    // Traffic light
    let waitingAtLight = false;
    const stopDist = edge.len - nodeHalf - 10 - ai.s;
    if (endNode.signal && stopDist < 130 && stopDist > -4) {
      if (!canPass(endNode, edge.axis, game.time) && !this.gangThrough(ai, endNode, game)) {
        target = stopDist < 22 ? 0 : Math.min(target, stopDist * 1.5);
        waitingAtLight = true;
      }
    }

    // A squad car with its siren on arriving at the junction (squad cars don't look at the
    // lights): you don't move off towards it. The courtesy has a cap, or two
    // squad cars in a row would hold a junction still for ever.
    if (this.sirens.length && !waitingAtLight && stopDist < 120 && stopDist > -4 && !ai.scripted) {
      if ((ai.sirenHold || 0) < YIELD.nodeHold && this.sirenCrossing(v, endNode)) {
        ai.sirenHold = (ai.sirenHold || 0) + dt;
        target = stopDist < 22 ? 0 : Math.min(target, stopDist * 1.5);
        waitingAtLight = true;
      }
    } else if (ai.sirenHold > 0 && (stopDist > 130 || stopDist < -4 || !this.sirens.length)) {
      ai.sirenHold = 0;   // the cap applies one junction at a time
    }

    // Junction. Two distinct rules, and both are needed:
    //   1. don't enter if you can't get out (`boxBlocked`): it decides *whether there's room*;
    //   2. the reservation per axis: it decides *whose turn it is*.
    // The first is what prevents gridlock: without it, the stationary queue on the green
    // axis stretches into the junction and blocks the red one, and from there there's no
    // way out. The second applies **only where there's no traffic light**: where there is one, the
    // turn is already assigned by the lantern, and adding a reservation on top means
    // refusing passage to whoever has the green because the other axis — which has the
    // red — hasn't yet released its reservation.
    ai.forceT = Math.max(0, (ai.forceT || 0) - dt);
    let forcing = false;
    if (!waitingAtLight && !endNode.shape && stopDist < 70 && stopDist >= 4) {
      const boxFull = ai.forceT <= 0 && this.boxBlocked(v, spec, endNode, game);
      ai.boxT = boxFull ? (ai.boxT || 0) + dt : 0;
      // Giving way to whoever is in turn giving way is a deadlock that doesn't
      // untangle by itself: on a dense grid a junction's exit is already the
      // queue of the next one, and courtesy propagates backwards across half the city.
      // After a few seconds someone goes in anyway.
      if (boxFull && ai.boxT < 3.5) {
        target = stopDist < 26 ? 0 : Math.min(target, (stopDist - 20) * 1.4);
        waitingAtLight = true;
      } else if (!endNode.signal && stopDist < 44) {
        const free = endNode.claimAxis === null
          || endNode.claimAxis === edge.axis
          || game.time - endNode.claimT > 0.6;
        if (free || ai.forceT > 0) {
          forcing = !free;
          endNode.claimAxis = edge.axis;
          endNode.claimT = game.time;
        } else {
          target = stopDist < 24 ? 0 : Math.min(target, stopDist * 1.4);
          waitingAtLight = true;
        }
      }
    }

    if (cap < target) target = Math.max(0, cap);

    // Whoever is in a hurry, queuing behind a slow one, honks. Not at a red: everyone waits there.
    const T = TEMPER.on && TEMPER[ai.temper];
    if (T && T.honk && queued && !waitingAtLight && ai.leadGap < 90) {
      ai.honkT -= dt;
      if (ai.honkT <= 0) {
        ai.honkT = T.honk * (0.8 + this.rng.next() * 0.6);
        game.audio?.honk(v);
        game.emit('honk', v);
      }
    }

    // Arrived. A story car doesn't vanish at its destination and doesn't drive
    // over it: it slows down in the last hundred metres and stops where it was headed, which is
    // the only way for the next scene (an envelope going down, a woman
    // collecting) to happen in a place and not in the middle of the road.
    if (ai.arrive) {
      const dArr = dist(v.x, v.y, ai.arrive.x, ai.arrive.y);
      if (dArr < 160) target = Math.min(target, Math.max(0, (dArr - 24) * 1.1));
      if (dArr < 34) ai.arrived = true;
    }

    // Diagnostic label (visible in debug): why this vehicle is slowing down.
    ai.why = forcing ? 'sblocco'
      : waitingAtLight ? 'incrocio'
      : queued ? 'coda'
      : target < 20 ? 'curva' : 'libero';

    // Final command
    const diff = target - v.speed;
    if (diff > 6) v.throttle = clamp(diff / 60, 0.15, 1);
    else if (diff < -6) v.throttle = clamp(diff / 90, -1, -0.1);
    else v.throttle = 0.05;
    v.handbrake = false;

    if (target <= 1) {
      ai.waitT += dt;
      // Stopped means stopped: negative `throttle` at zero speed is reverse,
      // and a queue backing up rear-ends itself.
      if (v.speed > 3) v.throttle = -1;
      else { v.throttle = 0; v.handbrake = true; }
    } else {
      ai.waitT = 0;
    }

    // Anti-gridlock: stopped for no reason (green clear, nobody ahead) -> manoeuvre.
    if (Math.abs(v.speed) < 12 && !waitingAtLight && !queued && !ai.arrived) {
      ai.jamT = (ai.jamT || 0) + dt;
      if (ai.jamT > 1.7) {
        ai.jamT = 0;
        ai.jamCount = (ai.jamCount || 0) + 1;
        this.startRecovery(v, heading, game);
      }
    } else {
      ai.jamT = 0;
    }

    // Backstop against stalling: whatever the declared reason, nine seconds
    // stationary is never a healthy situation — the longest red lasts 7.7 s. It's needed
    // because queues are real now, and the head of a stationary queue may very well
    // be a car stuck on a block's corner: whoever is behind it says
    // 'queue' in perfect good faith and the anti-gridlock doesn't even look at it.
    // `startRecovery` decides by itself which of the two situations it is.
    if (Math.abs(v.speed) < 6) {
      ai.stallT = (ai.stallT || 0) + dt;
      if (ai.stallT > 9) {
        ai.stallT = 0;
        ai.jamCount = (ai.jamCount || 0) + 1;
        this.startRecovery(v, heading, game);
      }
    } else {
      ai.stallT = 0;
    }
  }

  /** A gang runs a red if the leader passed recently: they stay together. */
  gangThrough(ai, node, game) {
    if (!ai.gang || ai.gangI === 0) return false;
    return ai.gang.trail.some((t) => t.node === node.id && game.time - t.t < 14);
  }

  /** A follower's pace: it speeds up if the leader moves away, brakes if it's on top of him. */
  gangPace(v, ai) {
    const L = ai.gang.leader;
    if (ai.gangI === 0) {
      // The leader slows down if the gang's tail has fallen behind.
      let far = 0;
      for (const m of ai.gang.members) if (m !== v && m.ai && m.ai.gang) far = Math.max(far, dist(v.x, v.y, m.x, m.y));
      return far > 220 ? ai.aggression * 0.55 : ai.aggression;
    }
    if (!L || L.dead || !L.ai) { ai.gang = null; return ai.aggression; }
    const want = GANG.spacing * (1 + ((ai.gangI - 1) >> 1));
    const d = dist(v.x, v.y, L.x, L.y);
    if (d > want + 1000) { ai.gang = null; return ai.aggression; }   // lost: from here it goes its own way
    if (d > want + 50) return Math.max(ai.aggression, GANG.catchUp + 0.15);
    if (d < want - 20) return L.ai.aggression * 0.9;
    return L.ai.aggression;
  }

  /**
   * The maximum speed compatible with what's ahead of the nose —
   * `Infinity` if the road is clear, 0 if there's a pedestrian. **All distances are
   * between the bodies**: comparing centres made braking start
   * when the two cars were already touching, and that's where half the accidents came from.
   */
  senseAhead(v, spec, cos, sin, dt, game) {
    const half = spec.len * 0.5;
    const speed = Math.abs(v.speed);
    const reach = half + GAP_STOP + speed * 0.85 + 40;
    const ahead = game.vehicleGrid.queryCircle(v.x + cos * reach * 0.5, v.y + sin * reach * 0.5, reach * 0.5 + 44);
    let cap = Infinity;
    // During a lane change the destination lane is checked too: the
    // body is halfway between the two, and whoever is ahead may be in
    // either. `leadGap`/`leadSpeed` are needed to decide whether an overtake is worth it.
    const ai = v.ai;
    const slideD = ai.laneF !== undefined && ai.laneF !== ai.lane
      ? laneOffset(ai.edge, ai.lane) - laneOffset(ai.edge, ai.laneF) : 0;
    ai.leadGap = Infinity;
    ai.leadSpeed = 0;
    ai.leadBroken = false;
    for (const o of ahead) {
      if (o === v || airborne(o) || !sameLevel(v, o)) continue;
      const ospec = VEHICLE_TYPES[o.kind];
      const dx = o.x - v.x;
      const dy = o.y - v.y;
      const forward = dx * cos + dy * sin;
      if (forward <= 0) continue;
      // The lateral window is the sum of the two bodies, not a fixed number:
      // a bus is twice as wide as a scooter. The cap keeps it below the
      // distance between the two lanes (38 px), or you'd brake for whoever comes the opposite
      // way in their own lane.
      const side = Math.min(31, (spec.wid + ospec.wid) * 0.5 + 5);
      const lat = -dx * sin + dy * cos;
      if (Math.abs(lat) > side && !(slideD && Math.abs(lat - slideD) <= side)) continue;
      const gap = forward - (spec.len + ospec.len) * 0.5;
      // You aim for the speed of whoever is ahead, corrected by the distance
      // error. Reducing the *desired* speed instead in proportion to the
      // missing space (what was done before) triggers stop-and-go
      // waves: whoever brakes too hard makes the one behind brake harder, and the queue
      // stops by itself with nothing ahead.
      const lead = Math.max(0, o.vx * cos + o.vy * sin);
      if (gap < ai.leadGap && Math.abs(lat) <= side) { ai.leadGap = gap; ai.leadSpeed = lead; ai.leadBroken = !!o.broken; }
      const want = GAP_STOP + speed * 0.16 * (TEMPER[ai.temper]?.headway ?? 1);
      cap = Math.min(cap, Math.max(0, lead + (gap - want) * 2.6));
    }
    // Pedestrians (and the player on foot) ahead of the nose: emergency braking
    const walkReach = half + 26 + speed * 0.6;
    const walkers = game.pedGrid
      ? game.pedGrid.queryCircle(v.x + cos * walkReach * 0.5, v.y + sin * walkReach * 0.5, walkReach * 0.5 + 30)
      : [];
    for (const w of walkers) {
      if (w.dead || !sameLevel(v, w)) continue;
      const dx = w.x - v.x;
      const dy = w.y - v.y;
      const forward = dx * cos + dy * sin - half;
      if (forward > -6 && forward < 20 + speed * 0.55 && Math.abs(-dx * sin + dy * cos) < 18) cap = 0;
    }
    const pl = game.player;
    if (pl.onFoot && sameLevel(v, pl)) {
      const dx = pl.x - v.x;
      const dy = pl.y - v.y;
      const forward = dx * cos + dy * sin - half;
      if (forward > -6 && forward < 24 + speed * 0.5 && Math.abs(-dx * sin + dy * cos) < 26) {
        cap = 0;
        v.ai.honkT -= dt;
        if (v.ai.honkT <= 0) {
          v.ai.honkT = 2.2;
          game.audio?.honk(v);
          game.emit('honk', v);
        }
      }
    }
    return cap;
  }

  /**
   * Is there room **beyond** the junction for our body? The point looked at is
   * on the exit lane, just outside the junction's quadrilateral: if there's
   * a stationary vehicle there, entering means staying in the middle of the junction with the nose
   * out and the tail in, and from that moment the perpendicular axis can't pass any more.
   */
  boxBlocked(v, spec, endNode, game) {
    const ai = v.ai;
    const choice = ai.nextChoice || (ai.nextChoice = this.chooseNext(v, endNode, ai.edge, game));
    if (!choice) return false;
    const e = choice.edge;
    const exitHalf = nodeHalfOf(endNode, e);
    const fx = choice.dir > 0 ? e.dx : -e.dx;
    const fy = choice.dir > 0 ? e.dy : -e.dy;
    // The space needed to be really *out* of the junction: half the junction
    // plus the whole body plus the breathing room of a stationary queue.
    const need = exitHalf + spec.len + GAP_STOP;
    const lane = Math.min(ai.lane, laneCount(e) - 1);
    const p = lanePoint(e, choice.dir, lane, need * 0.6, this.tmp);
    for (const o of game.vehicleGrid.queryCircle(p.x, p.y, need * 0.6 + 50)) {
      // Only whoever is *stationary* blocks the exit: a crawling queue clears by
      // itself before we get there. And only whoever is in the exit lane: without the
      // lateral filter stationary traffic in the opposite direction, at 38 px, counted too.
      if (o === v || airborne(o) || !sameLevel(v, o) || Math.abs(o.speed) > 14) continue;
      const dx = o.x - endNode.x;
      const dy = o.y - endNode.y;
      const along = dx * fx + dy * fy;
      if (along <= 0 || Math.abs(-dx * fy + dy * fx) > 34) continue;
      if (along - VEHICLE_TYPES[o.kind].len * 0.5 < need) return true;
    }
    return false;
  }

  /**
   * Unjamming manoeuvre. The steering is no longer random: you reverse towards the side
   * you need to set off from, and if someone is glued behind you don't reverse
   * at all — that's how a recovery manoeuvre triggered the next pile-up.
   */
  startRecovery(v, heading, game) {
    const ai = v.ai;
    const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
    const spec = VEHICLE_TYPES[v.kind];
    const half = spec.len * 0.5;
    // The third time you get stuck in the same place, caution has
    // already failed twice: you reverse anyway, but slowly. A gentle
    // push to whoever is behind costs a light bump; staying stuck costs
    // that road for the rest of the game.
    const stubborn = (ai.jamCount || 0) >= 3;
    let penned = false;
    for (const o of game.vehicleGrid.queryCircle(v.x - cos * half, v.y - sin * half, spec.len + 24)) {
      if (o === v || airborne(o) || !sameLevel(v, o)) continue;
      const back = -((o.x - v.x) * cos + (o.y - v.y) * sin);
      const side = Math.abs(-(o.x - v.x) * sin + (o.y - v.y) * cos);
      if (back > 0 && back - (spec.len + VEHICLE_TYPES[o.kind].len) * 0.5 < 22 && side < 30) {
        penned = true;
        break;
      }
    }
    // Behind there's not only traffic, there's also the wall. Reversing into a
    // building breaks the car and leaves it stuck anyway: `vehicleOnly`
    // solids (steps, barriers) on the other hand can be scraped.
    if (!penned) {
      const bx = v.x - cos * spec.len * 0.9;
      const by = v.y - sin * spec.len * 0.9;
      for (const s of game.city.solidGrid.queryRect(bx - 32, by - 32, 64, 64)) {
        if (s.vehicleOnly) continue;
        if (circleRectPush(bx, by, spec.wid * 0.5, s)) { penned = true; break; }
      }
    }
    if (penned && !stubborn) {
      // No room behind: passage is forced instead of reversing.
      ai.forceT = 2;
      return;
    }
    ai.recoverT = 0.8;
    ai.recoverPower = penned ? 0.22 : 0.42;
    ai.recoverSteer = heading > 0 ? -1 : 1;
  }
}
