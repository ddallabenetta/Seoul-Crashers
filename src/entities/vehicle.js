// Arcade vehicle physics: longitudinal speed + lateral slip.
// Lateral grip governs drift; the handbrake almost zeroes it.
import { VEHICLE_TYPES } from '../render/sprites.js';
import { circleRectPush, clamp, sign, TAU } from '../core/math.js';
import { updateLevel, levelPush, sameLevel, deckRise } from '../world/overpass.js';

let nextId = 1;

// Gravity along the nose, in px/s² per unit of gradient. On a 10% climb
// it's ~78 px/s², a good third of a saloon's acceleration.
const SLOPE_G = 780;
const MAX_SLOPE = 0.14;

// Flight. Altitude is in pixels and lives in the same projection as the buildings: at `z` 210
// an aircraft passes over all of Seoul except the Gangnam towers and N Seoul Tower,
// which stay solid — and that's what makes flying a shortcut, not a cheat.
const GRAV_AIR = 210;   // fall when the wing no longer lifts
const HARD_LANDING = 150; // px/s of descent beyond which something breaks

export function createVehicle(kind, x, y, angle = 0, colorIndex = 0) {
  const spec = VEHICLE_TYPES[kind] || VEHICLE_TYPES.sedan;
  return {
    id: nextId++,
    kind,
    x, y, angle,
    z: 0,      // altitude: 0 = on the ground or in the water
    vz: 0,
    climb: 0,  // climb/descend command, -1..1
    vx: 0, vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    handbrake: false,
    braking: false,
    lightsOn: false,
    siren: false,
    hp: spec.hp,
    maxHp: spec.hp,
    dead: false,
    burning: 0,
    colorIndex,
    driver: null, // 'player' | 'ai' | null
    ai: null,
    honkT: 0,
    lastHitT: 0,
    slip: 0,
    flatTires: false, // tyres shredded by police stingers
    flatPull: 0,
  };
}

/** Collision circles along the longitudinal axis. */
export function collisionCircles(v, spec = VEHICLE_TYPES[v.kind]) {
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const r = spec.wid * 0.46;
  const half = spec.len * 0.5 - r * 0.75;
  return [
    { x: v.x + cos * half, y: v.y + sin * half, r, at: 1 },
    { x: v.x, y: v.y, r, at: 0 },
    { x: v.x - cos * half, y: v.y - sin * half, r, at: -1 },
  ];
}

export function vehicleTopSpeed(v) {
  const spec = VEHICLE_TYPES[v.kind];
  // `pace` is the elastic band of a patrol boat that has fallen behind (`police.driveBoat`, §5.43).
  return spec.topSpeed * (v.hp < spec.hp * 0.4 ? 0.75 : 1) * (v.flatTires ? 0.6 : 1) * (v.pace || 1);
}

/** An aircraft is “airborne” once it has lifted off: above this altitude nothing touches it. */
export function airborne(v) {
  return v.z > 6;
}

/**
 * Top height of a solid. Only used for flight: an aircraft passes through what
 * is below it and crashes into what is in front of it.
 */
function solidTop(s) {
  if (s.prop) return s.prop.z || 0;
  return (s.h3d || 0) + (s.elev || 0);
}

export function updateVehicle(v, dt, world) {
  const spec = VEHICLE_TYPES[v.kind];
  // Parked or moored and touched by nobody: it stays put.
  if ((v.spot || v.moored) && !v.awake && v.driver === null && !v.dead) {
    v.vx = 0; v.vy = 0; v.speed = 0; v.slip = 0;
    return;
  }
  if (v.dead) {
    v.vx *= 1 - 3 * dt;
    v.vy *= 1 - 3 * dt;
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    v.speed = 0;
    return;
  }

  if (spec.air) {
    updateAircraft(v, spec, dt, world);
    return;
  }

  const top = vehicleTopSpeed(v);
  const throttle = clamp(v.throttle, -1, 1);
  // Wet tarmac: it's the only weather effect you can feel with the wheel in
  // your hands, and it's the reason rain isn't just decoration. It stays
  // deliberately modest: civilian traffic brakes at distances tuned for dry roads
  // (§5.10 of the HANDOFF) and doesn't know it's raining — doubling the braking distance
  // would bring back the rear-end collisions that cost a whole session.
  const wet = !spec.marine && world && world.dayCycle ? world.dayCycle.wet : 0;

  // Acceleration / braking
  if (throttle > 0.01) {
    const boost = v.speed < 0 ? 2.2 : 1; // firmer braking when in reverse
    // `pace`: a patrol boat's elastic band (§5.43). Top speed is the point where
    // thrust equals drag (accel / 0.42): to go faster you have to push harder.
    v.speed += spec.accel * (v.pace || 1) * throttle * boost * dt;
  } else if (throttle < -0.01) {
    if (v.speed > 6) {
      v.speed += spec.accel * throttle * 2.1 * (1 - wet * 0.14) * dt; // brake
      v.braking = true;
    } else {
      v.speed += spec.accel * throttle * 0.75 * dt; // reverse
    }
  } else {
    v.braking = false;
    v.speed -= sign(v.speed) * Math.min(Math.abs(v.speed), 42 * dt);
  }
  if (throttle >= -0.01) v.braking = false;

  if (v.handbrake) {
    v.speed -= sign(v.speed) * Math.min(Math.abs(v.speed), 190 * dt);
    v.braking = true;
  }

  // Gradient: longitudinal component of gravity. Uphill you lose speed,
  // downhill you gain it. It isn't applied when stopped without throttle, otherwise cars
  // queuing at the lights would roll backwards.
  const elev = !spec.marine && world && world.city && world.city.elevationAt;
  if (elev && !v.handbrake && (Math.abs(v.speed) > 3 || Math.abs(throttle) > 0.01)) {
    const c0 = Math.cos(v.angle);
    const s0 = Math.sin(v.angle);
    const p = 46;
    let rise = elev(v.x + c0 * p, v.y + s0 * p) - elev(v.x - c0 * p, v.y - s0 * p);
    if (v.level === 1 && v.ov) rise += deckRise(v.ov, v.x - c0 * p, v.y - s0 * p, v.x + c0 * p, v.y + s0 * p);
    v.speed -= SLOPE_G * clamp(rise / (2 * p), -MAX_SLOPE, MAX_SLOPE) * dt;
  }

  // Aerodynamic drag
  v.speed *= 1 - 0.42 * dt;
  v.speed = clamp(v.speed, -top * 0.42, top);

  // Steering: loses effect with speed, vanishes when stopped
  const speedAbs = Math.abs(v.speed);
  const speedFrac = Math.min(1, speedAbs / top);
  const steerAuth = Math.min(1, speedAbs / 55);
  const rate = 3.0 * (1 - 0.52 * speedFrac) * (v.handbrake ? 1.35 : 1);
  v.angle += v.steer * rate * steerAuth * sign(v.speed || 1) * dt;
  // Flat tyres (stingers): pulls to one side and won't hold a line.
  if (v.flatTires) v.angle += v.flatPull * speedFrac * dt;
  if (v.angle > Math.PI) v.angle -= TAU;
  if (v.angle < -Math.PI) v.angle += TAU;

  // The velocity vector chases the nose direction: the difference is the drift
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const targetVx = cos * v.speed;
  const targetVy = sin * v.speed;
  const grip = (v.handbrake ? 1.5 : 8.5) * spec.grip * (v.flatTires ? 0.72 : 1) * (1 - wet * 0.17);
  const k = 1 - Math.exp(-grip * dt);
  v.vx += (targetVx - v.vx) * k;
  v.vy += (targetVy - v.vy) * k;

  // Lateral component: feeds tyre marks and screeching
  const lateral = -sin * v.vx + cos * v.vy;
  v.slip = Math.abs(lateral);

  v.x += v.vx * dt;
  v.y += v.vy * dt;

  resolveVehicleCollisions(v, spec, world, dt);

  // Only after a collision is the engine speed realigned with the real one:
  // doing it every frame would damp acceleration (the vector chases the nose
  // with a lag, and that lag would be subtracted at every step).
  if (v._hit) {
    v.speed = Math.cos(v.angle) * v.vx + Math.sin(v.angle) * v.vy;
    v._hit = false;
  }
}

/**
 * Aircraft. On the ground they taxi like a clumsy vehicle and collide with everything; in
 * flight only the buildings taller than their altitude remain. The two differences between rotor
 * and wing are all here: the rotor lifts off from standstill and **holds altitude by itself**
 * (in a top-down view a helicopter that sinks while you aim is unplayable),
 * the wing insists on having picked up speed and descends if it loses it.
 */
function updateAircraft(v, spec, dt, world) {
  const top = spec.topSpeed;
  const throttle = clamp(v.throttle, -1, 1);
  const flying = airborne(v);
  const rotor = spec.air === 'rotor';

  if (throttle > 0.01) v.speed += spec.accel * throttle * dt;
  else if (throttle < -0.01) v.speed += spec.accel * throttle * (v.speed > 20 ? 1.6 : 0.5) * dt;
  else v.speed -= sign(v.speed) * Math.min(Math.abs(v.speed), (flying ? 26 : 60) * dt);
  v.speed *= 1 - (flying ? 0.2 : 0.5) * dt;
  v.speed = clamp(v.speed, rotor ? -top * 0.3 : -top * 0.1, top);

  // Yaw. In flight the helicopter turns even when still (that's its job), the wing doesn't.
  const speedAbs = Math.abs(v.speed);
  const auth = flying && rotor ? 1 : Math.min(1, speedAbs / (flying ? 150 : 70));
  const rate = (rotor ? 1.5 : 0.85) * (1 - 0.45 * Math.min(1, speedAbs / top));
  v.angle += v.steer * rate * auth * sign(flying ? 1 : (v.speed || 1)) * dt;
  if (v.angle > Math.PI) v.angle -= TAU;
  if (v.angle < -Math.PI) v.angle += TAU;

  // Altitude. `climb` is the command; the rest is lift or lack of lift.
  const canLift = rotor || speedAbs > spec.rotate;
  if (v.climb > 0.01 && canLift && v.z < spec.ceiling) v.vz += spec.climb * 2.6 * dt;
  else if (v.climb < -0.01) v.vz -= spec.climb * 2.6 * dt;
  else if (flying) {
    // Without a command: the helicopter stays where it is, the wing glides and falls if it stalls.
    const hold = rotor || speedAbs > spec.rotate * 0.8;
    v.vz += (hold ? -v.vz * 3.4 : -GRAV_AIR) * dt;
  }
  v.vz = clamp(v.vz, -spec.climb * 2.2, spec.climb * 1.6);
  // Ground effect: whoever *chooses* to descend always lands. What breaks the undercarriage
  // must be the fall — engine dead or uncommanded descent — not a normal
  // landing, which would otherwise cost a third of the fuselage every time.
  if (v.climb < -0.01 && v.vz < 0 && v.z < 60) v.vz = Math.max(v.vz, -HARD_LANDING + 10);
  v.z += v.vz * dt;
  if (v.z > spec.ceiling) { v.z = spec.ceiling; v.vz = Math.min(0, v.vz); }

  // Trajectory: in flight the nose controls almost everything, but a touch of lateral
  // inertia is needed to make the turn *felt*.
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const grip = (flying ? 2.6 : 8.5) * spec.grip;
  const k = 1 - Math.exp(-grip * dt);
  v.vx += (cos * v.speed - v.vx) * k;
  v.vy += (sin * v.speed - v.vy) * k;
  v.slip = 0;
  v.x += v.vx * dt;
  v.y += v.vy * dt;

  if (v.z <= 0) {
    // Landing: below 150 px/s of descent nothing happens, above it you pay.
    if (v.vz < -HARD_LANDING) {
      const dmg = (-v.vz - HARD_LANDING) * 0.5;
      v.hp -= dmg;
      if (world && world.onVehicleImpact) world.onVehicleImpact(v, -v.vz);
    }
    v.z = 0;
    v.vz = 0;
    // An aircraft that touches the water is done for: it isn't a boat.
    if (world && world.city && world.city.isWater(v.x, v.y)) sink(v, dt, world);
    else resolveVehicleCollisions(v, spec, world, dt);
  } else {
    resolveAirCollisions(v, spec, world);
  }

  if (v.hp <= 0 && !v.dead) {
    v.dead = true;
    if (world.onVehicleDestroyed) world.onVehicleDestroyed(v);
  }
  if (v._hit) {
    v.speed = cos * v.vx + sin * v.vy;
    v._hit = false;
  }
}

/** In flight only the solids taller than the altitude count: the rest passes underneath. */
function resolveAirCollisions(v, spec, world) {
  if (!world || !world.city) return;
  const pad = spec.len;
  const solids = world.city.solidGrid.queryRect(v.x - pad, v.y - pad, pad * 2, pad * 2);
  const r = spec.wid * 0.4;
  for (const s of solids) {
    if (s.vehicleOnly || solidTop(s) < v.z + 8) continue;
    const push = circleRectPush(v.x, v.y, r, s);
    if (!push) continue;
    v.x += push.nx * push.depth;
    v.y += push.ny * push.depth;
    applyImpact(v, push.nx, push.ny, 0, world);
  }
}

/**
 * A land vehicle that has ended up in the water. It doesn't explode: it stalls, sinks and vanishes —
 * and whoever was at the wheel drowns. It makes water a real boundary now
 * that the sea and the river are as big as a quarter of the map.
 */
function sink(v, dt, world) {
  v.sinkT = (v.sinkT || 0) + dt;
  v.speed *= 1 - 2.6 * dt;
  v.vx *= 1 - 2.6 * dt;
  v.vy *= 1 - 2.6 * dt;
  if (v.sinkT > 0.75 && !v.sunk) {
    v.sunk = true;
    if (world.onVehicleSunk) world.onVehicleSunk(v);
  }
}

/**
 * Boats: dry land is the wall. The water around the dry point is sampled
 * and the boat is pushed that way — three points on the hull are enough, and the
 * `isWater` field already knows about bridges and piers.
 */
function resolveMarine(v, spec, world, dt) {
  const city = world.city;
  const wet = city.isNavigable ? (x, y) => city.isNavigable(x, y) : (x, y) => city.isWater(x, y);
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const half = spec.len * 0.44;
  const probes = [
    { x: v.x + cos * half, y: v.y + sin * half, at: 1 },
    { x: v.x, y: v.y, at: 0 },
    { x: v.x - cos * half, y: v.y - sin * half, at: -1 },
  ];
  for (const p of probes) {
    if (wet(p.x, p.y)) continue;
    let nx = 0;
    let ny = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a * Math.PI) / 4;
      if (wet(p.x + Math.cos(ang) * 46, p.y + Math.sin(ang) * 46)) {
        nx += Math.cos(ang);
        ny += Math.sin(ang);
      }
    }
    const l = Math.hypot(nx, ny);
    if (l < 0.001) {
      // Stuck on dry land: it just stops, without knowing which way to go back.
      v.vx *= 1 - 6 * dt;
      v.vy *= 1 - 6 * dt;
      v.speed *= 1 - 6 * dt;
      continue;
    }
    nx /= l;
    ny /= l;
    v.x += nx * 190 * dt;
    v.y += ny * 190 * dt;
    applyImpact(v, nx, ny, p.at, world);
  }
}

function applyImpact(v, nx, ny, at, world) {
  const vn = v.vx * nx + v.vy * ny;
  if (vn < 0) {
    v._hit = true;
    const impactAbs = Math.abs(vn);
    // Slow bump: almost no rebound. Crash: full rebound.
    const restitution = Math.min(0.45, 0.04 + impactAbs / 600);
    v.vx -= nx * vn * (1 + restitution);
    v.vy -= ny * vn * (1 + restitution);
    // The tail or the nose bounces: the vehicle rotates
    const cross = Math.cos(v.angle) * ny - Math.sin(v.angle) * nx;
    v.angle += cross * at * Math.min(0.11, impactAbs / 2400);
    const impact = Math.abs(vn);
    if (impact > 60) {
      const dmg = (impact - 60) * 0.09;
      v.hp -= dmg;
      if (world && world.onVehicleImpact) world.onVehicleImpact(v, impact);
    }
  }
}

function resolveVehicleCollisions(v, spec, world, dt) {
  if (!world || !world.city) return;
  const circles = collisionCircles(v, spec);

  if (spec.marine) {
    // For a boat there are no buildings: there is the shore.
    resolveMarine(v, spec, world, dt);
  } else {
    const pad = spec.len;
    const solids = world.city.solidGrid.queryRect(v.x - pad, v.y - pad, pad * 2, pad * 2);
    for (const c of circles) {
      for (const s of solids) {
        const push = circleRectPush(c.x, c.y, c.r, s);
        if (!push) continue;
        v.x += push.nx * push.depth;
        v.y += push.ny * push.depth;
        c.x += push.nx * push.depth;
        c.y += push.ny * push.depth;
        applyImpact(v, push.nx, push.ny, c.at, world);
      }
    }
    // Overpass (§5.53): parapets for whoever is on top, embankment and abutments for whoever is underneath.
    const ovs = world.city.overpasses;
    if (ovs && ovs.length) {
      const e = v.ai && v.ai.edge;
      const hint = !!(e && e.deck && Math.abs(Math.cos(v.angle) * e.dx + Math.sin(v.angle) * e.dy) > 0.8);
      const ov = v.ov = updateLevel(ovs, v, hint);
      if (ov) {
        for (const c of circles) {
          const push = levelPush(ov, v.level, c.x, c.y, c.r);
          if (!push) continue;
          v.x += push.nx * push.depth;
          v.y += push.ny * push.depth;
          c.x += push.nx * push.depth;
          c.y += push.ny * push.depth;
          applyImpact(v, push.nx, push.ny, c.at, world);
        }
      }
    }
    // Off-road in the worst sense: a land vehicle in the water sinks.
    if (!spec.air && world.city.isWater(v.x, v.y)) sink(v, dt, world);
    else if (v.sinkT) v.sinkT = 0;
  }

  // Vehicle against vehicle: three circles per hull, otherwise two cars in a line
  // interpenetrate by half a length.
  if (world.vehicleGrid) {
    const others = world.vehicleGrid.queryCircle(v.x, v.y, spec.len + 60);
    for (const o of others) {
      // `vehicleGrid` is flat: it knows nothing about altitude. Without this line the first
      // saloon passing under a helicopter in flight hits it head on.
      if (o === v || airborne(o) || !sameLevel(v, o)) continue;
      const ospec = VEHICLE_TYPES[o.kind];
      if ((o.x - v.x) ** 2 + (o.y - v.y) ** 2 > ((spec.len + ospec.len) * 0.62) ** 2) continue;
      const mine = collisionCircles(v, spec);
      const theirs = collisionCircles(o, ospec);
      const massRatio = ospec.mass / (spec.mass + ospec.mass);

      // Only the most interpenetrated pair of circles is resolved: adding up all
      // the pairs shot the vehicles away.
      let best = null;
      for (const a of mine) {
        for (const b of theirs) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minD = a.r + b.r;
          const d2 = dx * dx + dy * dy;
          if (d2 > minD * minD || d2 < 1e-4) continue;
          const d = Math.sqrt(d2);
          const overlap = minD - d;
          if (!best || overlap > best.overlap) {
            best = { overlap, nx: -dx / d, ny: -dy / d, at: a.at, bat: b.at };
          }
        }
      }
      if (best) {
        v.x += best.nx * best.overlap * massRatio;
        v.y += best.ny * best.overlap * massRatio;
        o.x -= best.nx * best.overlap * (1 - massRatio);
        o.y -= best.ny * best.overlap * (1 - massRatio);
        applyImpact(v, best.nx, best.ny, best.at, world);
        applyImpact(o, -best.nx, -best.ny, best.bat, world);
        v.awake = true;
        o.awake = true;
      }
    }
  }

  if (v.hp <= 0 && !v.dead) {
    v.dead = true;
    if (world.onVehicleDestroyed) world.onVehicleDestroyed(v);
  }
}

/** Entry point on the driver's side (for the getting-in animation). */
export function vehicleDoorPoint(v) {
  const spec = VEHICLE_TYPES[v.kind];
  const cos = Math.cos(v.angle);
  const sin = Math.sin(v.angle);
  const side = spec.wid * 0.62;
  return { x: v.x - sin * side, y: v.y + cos * side };
}
