// Pedestrians: they walk around the blocks' pavement ring, cross at the
// zebra crossings, panic if a car brushes past them and get run over if they don't make it in time.
import { PED_KINDS, VEHICLE_TYPES } from '../render/sprites.js';
import { SIDEWALK } from '../world/citygen.js';
import { DISTRICT_BY_ID } from '../world/districts.js';
import { angleDiff, approachAngle, clamp, dist, damp, circleRectPush } from '../core/math.js';
import { airborne } from './vehicle.js';
import { updateLevel, levelPush, sameLevel } from '../world/overpass.js';
import { trafficRed } from '../world/roadgraph.js';
import { WEAPONS, shoot, meleeSwing, hasLineOfSight } from './weapons.js';

const BASE_MAX = 62;
// A pedestrian's radius when bumping into bodywork. A touch narrower than the
// player's (7): a passer-by who brushes a wing mirror mustn't bounce.
const PED_R = 6;
// How far ahead to look to sidestep a stationary car. Any further and you
// start dodging bodywork that isn't on the street, and the pavement
// becomes a slalom.
const CAR_LOOK = 66;
// How wide a berth to give the bodywork.
const CAR_CLEAR = 6;
// Whoever wants to walk and doesn't really move for this long changes their mind. It's the
// valve that stops a jam from lasting forever — and since
// traffic brakes for pedestrians (`senseAhead`), a pedestrian stuck in the carriageway
// isn't just ugly: it's a closed lane.
const STUCK_TIME = 2.2;
// Distance at which an armed thug opens fire, and the one at which an unarmed one
// stops running and starts hitting.
const GUN_RANGE = 330;
const FIST_RANGE = 34;

// In rain this heavy whoever has no umbrella stops wandering and ducks under
// an awning. Whoever has one keeps going: that's why they carry it.
const RAIN_SHELTER = 0.35;
// How far to go looking for a doorway. Any further and you arrive soaked anyway,
// having crossed half the neighbourhood through traffic.
const SHELTER_REACH = 340;
// A doorway is a stop, not a parking space: when the time is up you take to the
// street again. Without this cap the pavements empty just once and stay
// empty for the whole storm — and the people standing still take up the streaming cap
// instead of those walking.
const SHELTER_MAX = 40;
// How much the pace quickens in the rain. A little: a pavement at a light
// trot reads as panic, not as rain.
const RAIN_HURRY = 0.12;

// The street reacts (§5.36). An object and not loose constants: each behaviour
// switches off on its own (a scene changes it at runtime to compare with and without).
export const PED_TUNE = {
  react: true,        // horns and sirens
  crossSmart: true,   // crossing: destination from the real width, traffic light, side window
  anchor: true,       // the pavement ring waits for whoever has fallen behind (and re-anchors if far away)
  hornR: 240,         // how far a horn is a call
  hornNear: 120,      // within this distance whoever is on the pavement turns round and takes a step back
  sirenR: 320,        // a squad car with its siren within this radius: whoever is crossing clears the way
  greenMargin: 1.0,   // seconds of red that must remain beyond the crossing
  maxWait: 10,        // beyond this wait for the green, turn the corner instead of waiting
};

// The guards of your own yard (§5.44). Switching `escort` off restores the old guards: they stay in the
// compound, don't follow you and defend nothing.
export const GUARD_TUNE = {
  escort: true,   // in your own yard they follow you at a distance and watch your back
  max: 4,         // how many follow you (a yard has 4 at most anyway)
  ringMin: 90,    // minimum distance from the player: the formation is wide and doesn't block them
  ringStep: 14,   // how much the ring widens with each extra guard
  leave: 70,      // px beyond the compound before they stop escorting (hysteresis on the edge)
  foeMargin: 70,  // px beyond the compound in which a hostile still counts as “in the yard”
  copRange: 340,  // an officer is hostile only if they have you in range (COP_FIRE_RANGE): never first
  hold: 150,      // firing distance kept against a hostile (like `life.engage`)
  range: 330,
};

/** Umbrella colours. The clear one is the Korean one par excellence. */
export const UMBRELLAS = ['#1c2029', '#2f4f7a', '#8c2f3c', '#3f6b4a', '#d9dde4', '#b8b0d8'];

// Who has which voice (the timbres live in `audio.VOICES`). It isn't part of the
// character and isn't seen anywhere: the only thing the player
// hears of it is a scream now and then, and one probability per type is enough. The repetitions
// are the weight — in an office there are more men than women, on a building site almost
// only men, and the elderly are wherever ordinary people are.
const VOICE_MIX = {
  civil:    ['uomo', 'donna', 'anziano', 'giovane', 'donna'],
  office:   ['uomo', 'uomo', 'donna'],
  student:  ['giovane', 'giovane', 'donna'],
  tourist:  ['donna', 'uomo', 'anziano'],
  worker:   ['uomo', 'uomo', 'anziano'],
  gangster: ['uomo'],
  cop:      ['uomo', 'uomo', 'donna'],
  swat:     ['uomo'],
};

/** Streaming ring: pedestrians spawn just beyond the edge of the screen. */
function ringFor(game) {
  const cam = game.camera;
  const viewR = Math.hypot(cam.viewW, cam.viewH) / (2 * cam.zoom);
  return { min: 0, max: Math.max(viewR + 380, viewR * 1.7), despawn: Math.max(viewR + 760, viewR * 2.4) };
}

/** True if the point is outside the framed rectangle (with margin). */
function outsideView(game, x, y, margin = 60) {
  const b = game.camera.bounds(margin);
  return x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h;
}


let nextId = 1;

export function createPed(kind, x, y, rng) {
  const k = PED_KINDS[kind] || PED_KINDS.civil;
  // Only those who react can be armed: an office worker drawing a pistol in
  // the middle of the crowd isn't the tone we want, a Baekho thug is.
  const armed = !!k.fights && rng.chance(0.45);
  return {
    id: nextId++,
    kind,
    x, y,
    angle: rng.range(-3.14, 3.14),
    vx: 0, vy: 0,
    animT: rng.range(0, 8),
    colorIndex: rng.int(0, k.coats.length - 1),
    voice: rng.pick(VOICE_MIX[kind] || VOICE_MIX.civil),
    baseSpeed: k.speed * rng.range(0.85, 1.15),
    state: 'walk',
    block: null,
    side: 0,
    t: 0,
    dirSign: rng.chance(0.5) ? 1 : -1,
    panic: 0,
    idleT: 0,
    hp: k.hp || 30,
    maxHp: k.hp || 30,
    dead: false,
    deadT: 0,
    spin: 0,
    hostile: false,
    armed,
    actor: null,      // named character: owned by `entities/actors.js`
    turf: null,       // guarded territory: driven by the `guard` state
    escortSlot: -1,   // place in the player's escort in your own yard (`watchYard`); -1 = patrol
    dealer: false,    // 거래책: the man you deal with (see `spawnTurf`)
    cop: false,       // on duty: the state is driven by `police.copBehavior`
    escort: false,    // is taking the player away (`entities/arrest.js`)
    copWeapon: null,
    // Whoever has a task from `life.js`. `role` says which trade they're doing (and
    // so which orders they receive), `ev` the event they belong to, `aggro` who
    // has just shot at them. They live here and not in a separate object because a pedestrian
    // with a single shape is a pedestrian the JS engine doesn't recompile at every event.
    role: null,
    ev: null,
    aggro: null,
    job: null,        // field assigned to the farmhand (`work` state)
    home: null,       // where they go home at the end of the shift (`commute` state)
    talkT: 0,         // is talking: drawn by `scene.drawPed`
    spotX: 0, spotY: 0, faceA: 0,   // their place in a gathering (`gather` state)
    gone: false,      // despawned by streaming (see `stream`)
    fireT: 0,
    bleedT: 0,
    stuckT: 0,        // how long they've wanted to move without managing to (see `unstick`)
    crossX: 0,
    crossY: 0,
    crossSX: 0,       // where they stepped down from: they go back there if the horn catches them in the first half
    crossSY: 0,
    detourT: 0,       // sideways deviation for whoever has a task and has got stuck
    detX: 0, detY: 0,
    crossPend: false, // waits for the green and then crosses without rolling the dice again
    crossWaits: 0,
    hurryT: 0,        // seconds of brisk pace (horn, siren)
    faceT: 0,         // seconds in which the gaze doesn't follow the velocity (turned towards a horn)
    reactT: -99,      // last moment they reacted to a horn
    cleared: false,   // has already cleared the way for a siren on this crossing
    // Who carries an umbrella. It's decided at birth and not when
    // it starts raining: in a top-down view a passer-by in the rain
    // *is* an umbrella, and seeing them all appear at once above people's heads
    // would betray that they're an effect and not something people carry with them.
    umbrella: rng.chance(0.62) ? rng.int(0, UMBRELLAS.length - 1) : -1,
    // Who, staying empty-handed in the rain, ducks under an awning instead
    // of resigning themselves. As with the umbrella it's decided at birth, and for the same
    // reason: seeing everyone move at the same instant would betray the effect.
    shy: rng.chance(0.75),
    shelterCd: rng.range(0, 7),   // also staggers the first dash for shelter
    shelterT: 0,
    shelterX: 0, shelterY: 0, shelterA: 0,
    // The rain threshold below which *this* pedestrian decides it has passed: some
    // come out early and some wait for the last drop.
    rainOut: rng.range(0.08, 0.3),
  };
}

/**
 * Who can act as a territory's 거래책. The criterion is **where they are**, not how they
 * feel: requiring `state === 'guard'` seemed safer and closed the stall at the
 * first fright — a car pulling over, a shunt two blocks away, an alarm
 * — that is, almost always. Outside the compound, on the other hand, no real dealing happens: someone
 * fleeing down the street is nobody's contact.
 */
export function canDeal(t, d) {
  return !!d && !d.dead && !d.gone && !d.hostile && d.turf === t
    && d.x > t.x - 80 && d.x < t.x + t.w + 80
    && d.y > t.y - 80 && d.y < t.y + t.h + 80;
}

function dealerLost(t) {
  return !canDeal(t, t.dealer);
}

/**
 * The contact must be replaced, but not right away if you're the one who knocked them down. Without a replacement a
 * territory stays without a stall for the rest of the game as soon as streaming
 * takes the 거래책 away — and that happens by itself, just by staying away for a minute. With an
 * instant replacement, on the other hand, shooting them would cost nothing.
 */
const DEALER_WAIT = 18;

function refreshDealer(t, peds, dt) {
  if (!dealerLost(t)) { t.dealerT = 0; return; }
  // Knocked down: wait. Gone through streaming: the first one there takes over.
  const killed = t.dealer && t.dealer.dead;
  t.dealerT = (t.dealerT || 0) + dt;
  if (killed && t.dealerT < DEALER_WAIT) return;
  for (const p of peds) {
    if (!canDeal(t, p)) continue;
    if (t.dealer) t.dealer.dealer = false;
    t.dealer = p;
    p.dealer = true;
    t.dealerT = 0;
    return;
  }
}

/** Centre point of the pavement for a block's side/t. */
function sidewalkPoint(block, side, t, out = {}) {
  const m = SIDEWALK * 0.78;
  switch (side) {
    case 0: out.x = block.x + t * block.w; out.y = block.y + m; break;
    case 1: out.x = block.x + block.w - m; out.y = block.y + t * block.h; break;
    case 2: out.x = block.x + t * block.w; out.y = block.y + block.h - m; break;
    default: out.x = block.x + m; out.y = block.y + t * block.h; break;
  }
  return out;
}

function sideLength(block, side) {
  return side === 0 || side === 2 ? block.w : block.h;
}

export class PedestrianSystem {
  constructor(city, rng, peds) {
    this.city = city;
    this.rng = rng;
    this.peds = peds;
    this.tmp = {};
    this.spawnTimer = 0;
    this._sq = [];     // scratch for the doorway search
    this._cars = [];   // scratch: the stationary bodywork around the pedestrian being examined
    this._goal = { x: 0, y: 0 };
    this._sirens = []; // squad cars moving with their sirens on, redone every frame
    this._eq = [];     // scratch: edges around a crossing
    this._rp = {};     // scratch: the point on the ring under the pedestrian
    // The yard of yours the player is in, the escort and the hostiles (`watchYard`, §5.44).
    this._yard = { turf: null, dx: 1, dy: 0, escort: [], foes: [] };
  }

  /**
   * A horn is heard (§5.36). It comes from the bus (`game.emit('honk', vehicle)`) and is
   * resolved on the pedestrians' grid: no loop over everyone, no O(n²). Whoever is
   * crossing either turns back (if in the first half) or quickens their pace; whoever is
   * on the pavement with the horn nearby turns round and takes half a step back.
   */
  hearHonk(src, game) {
    if (!PED_TUNE.react || !src) return;
    const now = game.time;
    for (const p of game.pedGrid.queryCircle(src.x, src.y, PED_TUNE.hornR)) {
      if (p.dead || p.cop || p.hostile || p.panic > 0 || now - p.reactT < 2) continue;
      const d = dist(p.x, p.y, src.x, src.y);
      if (d > PED_TUNE.hornR) continue;
      if (p.state === 'crossing') {
        p.reactT = now;
        const toGoal = dist(p.x, p.y, p.crossX, p.crossY);
        const toStart = dist(p.x, p.y, p.crossSX, p.crossSY);
        if (toStart < toGoal && d < PED_TUNE.hornNear * 1.6) {
          p.crossX = p.crossSX;
          p.crossY = p.crossSY;
        }
        p.hurryT = 1.8;
      } else if ((p.state === 'walk' || p.state === 'idle') && d < PED_TUNE.hornNear) {
        p.reactT = now;
        const ux = (src.x - p.x) / (d || 1), uy = (src.y - p.y) / (d || 1);
        p.angle = Math.atan2(uy, ux);
        p.state = 'idle';
        p.idleT = 0.45 + (p.id % 5) * 0.12;   // staggered without consuming the rng
        // The step back turns the body towards where it's sliding (`updatePed` aligns
        // the angle with the velocity): for the whole pause the gaze stays on the noise.
        p.faceT = p.idleT;
        p.vx -= ux * 55;
        p.vy -= uy * 55;
      }
    }
  }

  /** A squad car moving with its siren on close enough to make the carriageway clear. */
  sirenNear(x, y, r) {
    const r2 = r * r;
    for (const s of this._sirens) {
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < r2) return s;
    }
    return null;
  }

  /**
   * Whoever enters a territory with a weapon in hand gets noticed. The threshold is
   * deliberately low — any weapon other than fists, or already wanted — because a
   * gang that lets you stroll through the middle of its business isn't a gang.
   * Passing through unarmed and quickly is possible: it's the only way to go and deal.
   *
   * **You enter your own yard however you like** (§5.31): with a bat in hand, with
   * stars on you, running. A gang pointing a pistol at its own boss would be
   * the first way a conquest turned into a punishment.
   */
  watchTurfs(game, dt = 0) {
    const pl = game.player;
    for (const t of this.city.turfs || []) refreshDealer(t, this.peds, dt);
    if (pl.dying) return;
    const armed = pl.weapon !== 'fists' || (game.wanted && game.wanted.level > 0);
    for (const t of this.city.turfs || []) {
      const mine = !!game.turfs?.mine(t);
      const provoking = armed && !mine;
      const inside = pl.x > t.x - 40 && pl.x < t.x + t.w + 40 && pl.y > t.y - 40 && pl.y < t.y + t.h + 40;
      if (inside && !t.warned) {
        t.warned = true;
        // The gang's trade is read on entering: it's the only place where the
        // player can find out that there's trading here, and why they can't right now.
        if (mine) game.hud.toast(`${t.hangul} · ${t.place} — it is yours`, 3);
        else game.hud.toast(`${t.hangul} · ${t.trade} — ${t.place}`, 3);
        if (provoking) game.hud.toast('They won\'t deal while you carry that', 2.8);
      } else if (!inside && t.warned && dist(pl.x, pl.y, t.cx, t.cy) > 700) {
        t.warned = false;
      }
      if (!inside || !provoking) continue;
      for (const p of this.peds) {
        if (p.turf !== t || p.dead || p.hostile) continue;
        p.hostile = true;
        p.state = 'hostile';
      }
    }
  }

  /**
   * The yard of yours you're in now, and who threatens it (§5.44). It runs once per frame
   * and prepares everything the guards need: **who escorts you** (up to `max`, in order
   * of id, excluding the 거래책 at their stall) and **who is hostile** in there. The list is by
   * role — whoever shoots at you, the officer who has you in range — and not “everyone except mine”
   * (docs/trappole.md): a guard never mistakes themself or a comrade for an enemy.
   * An officer only counts if they have you in range: guards don't attack the police first,
   * and their blood doesn't raise the wanted level (it isn't your crime).
   */
  watchYard(game) {
    const y = this._yard;
    const was = y.turf;
    y.turf = null;
    y.foes.length = 0;
    y.escort.length = 0;
    if (!GUARD_TUNE.escort || !game.turfs || game.indoors) return;
    const pl = game.player;
    if (pl.dying) return;
    // Hysteresis: you enter at the compound, and leave at `leave` px from the compound.
    const t = game.turfs.turfAt(pl.x, pl.y, was ? GUARD_TUNE.leave : 0);
    if (!t || !game.turfs.mine(t)) return;
    y.turf = t;

    // The behind-your-back direction: walking direction, damped; when standing still the last one stays.
    const sp = Math.hypot(pl.vx, pl.vy);
    if (was !== t) {
      y.dx = Math.cos(pl.angle);
      y.dy = Math.sin(pl.angle);
    } else if (sp > 25) {
      y.dx += (pl.vx / sp - y.dx) * 0.08;
      y.dy += (pl.vy / sp - y.dy) * 0.08;
      const l = Math.hypot(y.dx, y.dy) || 1;
      y.dx /= l;
      y.dy /= l;
    }

    const m = GUARD_TUNE.foeMargin;
    const escort = y.escort;
    const w = game.wanted ? game.wanted.level : 0;
    const arrest = game.arrest?.active || game.police?.arresting;
    for (const p of this.peds) {
      if (p.dead || p.gone) continue;
      if (p.turf === t) {
        if (!p.dealer && !p.hostile && p.state === 'guard') escort.push(p);
        continue;
      }
      if (p.x < t.x - m || p.x > t.x + t.w + m || p.y < t.y - m || p.y > t.y + t.h + m) continue;
      if (p.hostile) y.foes.push(p);
      else if (p.cop && w > 0 && !arrest && dist(p.x, p.y, pl.x, pl.y) < GUARD_TUNE.copRange) y.foes.push(p);
    }
    escort.sort((a, b) => a.id - b.id);
    for (let i = 0; i < escort.length; i++) escort[i].escortSlot = i < GUARD_TUNE.max ? i : -1;
  }

  /**
   * What a guard of your own yard does while you're in it, or `null` if they stay on patrol.
   * Hostiles first — the nearest is engaged with the same manoeuvre as the events of
   * `life.js`, which keeps firing distance and goes round the corner if there's a wall in between — then the
   * escort: a fixed place behind and to the side, far enough away not to get in your way. The place
   * stays inside the compound, which is also what brings them back to patrol when you leave.
   */
  guardOrder(p, dt, game, y) {
    const pl = game.player;
    p.fireT -= dt;
    let foe = null;
    let bd = Infinity;
    for (const f of y.foes) {
      const d = dist(p.x, p.y, f.x, f.y);
      if (d < bd) { bd = d; foe = f; }
    }
    if (foe && game.life) {
      p.idleT = 0;
      return game.life.engage(p, foe, game, GUARD_TUNE.hold, GUARD_TUNE.range);
    }
    if (p.escortSlot < 0 || !pl.onFoot) return null;

    const t = y.turf;
    const back = Math.atan2(-y.dy, -y.dx);
    // A fan-shaped ring behind you: ±0.8 and ±1.6 rad from the rear.
    const k = p.escortSlot;
    const a = back + (k % 2 ? 1 : -1) * (0.8 + 0.8 * (k >> 1));
    const r = GUARD_TUNE.ringMin + k * GUARD_TUNE.ringStep;
    const gx = clamp(pl.x + Math.cos(a) * r, t.x + 16, t.x + t.w - 16);
    const gy = clamp(pl.y + Math.sin(a) * r, t.y + 16, t.y + t.h - 16);
    p.idleT = 0;
    const dp = dist(p.x, p.y, pl.x, pl.y);
    if (dp < GUARD_TUNE.ringMin * 0.75) {
      // Too close: a step back instead of staying underfoot.
      const l = dp || 1;
      return { x: p.x + ((p.x - pl.x) / l) * 40, y: p.y + ((p.y - pl.y) / l) * 40, speed: p.baseSpeed * 0.7 };
    }
    const dg = dist(p.x, p.y, gx, gy);
    if (dg < 22) {
      // In their place: looking outwards, on the side opposite you.
      p.angle = approachAngle(p.angle, Math.atan2(p.y - pl.y, p.x - pl.x), dt * 3);
      return { x: p.x, y: p.y, speed: 0 };
    }
    return { x: gx, y: gy, speed: p.baseSpeed * (dg > 170 ? 1.45 : 0.95) };
  }

  update(dt, game) {
    this.stream(dt, game);
    this.watchTurfs(game, dt);
    this.watchYard(game);
    const sir = this._sirens;
    sir.length = 0;
    if (PED_TUNE.react) {
      // A roadblock (`blockCar`) and a squad car that has disembarked have a siren but aren't
      // coming from anywhere: they're not the ones to clear the way for.
      for (const v of game.vehicles) {
        if (v.siren && v.driver === 'cop' && !v.dead && !v.deployed && !v.blockCar && Math.abs(v.speed) > 40) sir.push(v);
      }
    }
    for (const p of this.peds) this.updatePed(p, dt, game);
  }

  /** Fills the pavements at first start, even in the field of view. */
  prewarm(game, count = 60) {
    for (let i = 0; i < count * 4 && this.peds.length < count; i++) {
      this.spawnNear(game.player, game, { min: 60, max: 1200, allowVisible: true });
    }
  }

  stream(dt, game) {
    const pl = game.player;
    const ring = ringFor(game);
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      // Whoever has already been dismissed by someone else (the officer getting back in the
      // squad car, the farmhand who has shut their front door, the robber who
      // got into the car): `gone` is the only thing those systems can
      // write, the list is cut only by whoever owns it.
      if (p.gone) { this.peds.splice(i, 1); continue; }
      if (p.dead) {
        p.deadT += dt;
        if (p.deadT > 30) { p.gone = true; this.peds.splice(i, 1); continue; }
      }
      // `gone` is for whoever holds references to pedestrians (the police): an officer
      // despawned by streaming mustn't stay on the hunt as a ghost.
      // Whoever is inside a `life.js` event (`p.ev`) holds out much longer: a
      // robbery starting at the edge of the ring lost the robber halfway through the
      // scene, and the event closed by itself without anything having happened.
      // The margin stays below the 3000 px beyond which `life` closes the event.
      // An actor (`entities/actors.js`) holds out as long as whoever is inside an event, and for
      // the same reason: whoever is waiting for you behind a counter mustn't vanish because you
      // went to get the car. When they drop, `ActorSystem` puts them back in their place.
      if (dist(p.x, p.y, pl.x, pl.y) > (p.ev || p.actor ? ring.despawn * 1.8 : ring.despawn)) {
        p.gone = true;
        this.peds.splice(i, 1);
      }
    }

    const district = this.city.districtAt(pl.x, pl.y);
    const max = Math.round(BASE_MAX * (district.pedDensity || 1) * game.pedScale);
    this.spawnTimer -= dt;
    if (this.peds.length < max && this.spawnTimer <= 0) {
      this.spawnTimer = 0.06;
      const burst = this.peds.length < max * 0.6 ? 3 : 1;
      for (let i = 0; i < burst; i++) this.spawnNear(pl, game, ring);
    }
  }

  /**
   * Men on guard inside a nearby territory. They don't use the pavements (in a
   * yard there are none) and don't go through the blocks: they stay in the gang's
   * rectangle and that's it.
   */
  spawnTurf(pl, game, ring) {
    const rng = this.rng;
    for (const t of this.city.turfs || []) {
      const d = dist(t.cx, t.cy, pl.x, pl.y);
      if (d > ring.max || d < ring.min) continue;
      let here = 0;
      for (const p of this.peds) if (p.turf === t) here++;
      if (here >= 4) continue;
      const x = t.x + 14 + rng.range(0, Math.max(1, t.w - 28));
      const y = t.y + 14 + rng.range(0, Math.max(1, t.h - 28));
      // A territory is small and is seen from outside: insisting that it spawns *off
      // frame* like passers-by means never seeing anyone there. It's enough that it doesn't
      // appear on top of the player, and its men are already there when you arrive.
      if (dist(x, y, pl.x, pl.y) < 300) continue;
      const ped = createPed('gangster', x, y, rng);
      ped.turf = t;
      ped.gang = t.gang;
      ped.armed = rng.chance(0.7); // on their own turf almost all of them are armed
      ped.state = 'guard';
      // Who acts as 거래책 is decided by `refreshDealer` on the next frame, and it decides
      // alone: two places writing the same flag left a
      // second man marked as the contact lying around, and the player went to talk to
      // the wrong one.
      this.peds.push(ped);
      return ped;
    }
    return null;
  }

  spawnNear(pl, game, ring = ringFor(game)) {
    const rng = this.rng;
    // Territories first: there are few of them and they must be filled, otherwise you arrive in a
    // yard with the tag painted on the ground and nobody defending it.
    if (rng.chance(0.35)) {
      const g = this.spawnTurf(pl, game, ring);
      if (g) return g;
    }
    const r = ring.max;
    const blocks = this.city.blockGrid.queryRect(pl.x - r, pl.y - r, r * 2, r * 2);
    if (!blocks.length) return null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const block = rng.pick(blocks);
      if (!block || (block.type === 'dock' && rng.chance(0.6))) continue;
      const side = rng.int(0, 3);
      const t = rng.next();
      const pt = sidewalkPoint(block, side, t, {});
      const d = dist(pt.x, pt.y, pl.x, pl.y);
      if (d > ring.max || d < ring.min) continue;
      if (!ring.allowVisible && !outsideView(game, pt.x, pt.y, 40)) continue;
      // Never make a pedestrian appear under someone's wheels.
      if (game.vehicleGrid) {
        const cars = game.vehicleGrid.queryCircle(pt.x, pt.y, 46);
        if (cars.some((v) => !v.spot)) continue;
      }
      const dr = block.districtRef;
      const district = dr && dr.region && dr.region !== 'seoul' ? dr : (DISTRICT_BY_ID[block.district] || DISTRICT_BY_ID.hongdae);
      const ped = createPed(rng.pick(district.pedMix), pt.x, pt.y, rng);
      ped.block = block;
      ped.side = side;
      ped.t = t;
      if (rng.chance(0.12)) {
        ped.state = 'idle';
        ped.idleT = rng.range(2, 9);
      }
      this.peds.push(ped);
      return ped;
    }
    return null;
  }

  updatePed(p, dt, game) {
    if (p.dead) {
      // Cheap but effective ragdoll: it slides, spins round and leaves a trail.
      p.vx = damp(p.vx, 0, 0.12, dt);
      p.vy = damp(p.vy, 0, 0.12, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.spin = damp(p.spin, 0, 0.1, dt);
      if (p.deadT < 0.8 && Math.random() < 0.3) game.fx.addBlood(p.x, p.y, 0.5);
      return;
    }
    if (p.bleedT > 0) {
      p.bleedT -= dt;
      if (Math.random() < 0.25) game.fx.addBlood(p.x, p.y, 0.25);
    }
    const x0 = p.x, y0 = p.y;

    // Danger: fast vehicles nearby. The same query also serves the
    // stationary bodywork, which is the opposite — a wall instead of a threat — and
    // redoing it for them would be the second query per pedestrian per frame.
    const cars = this._cars;
    cars.length = 0;
    const threats = game.vehicleGrid.queryCircle(p.x, p.y, 130);
    for (const v of threats) {
      if (!sameLevel(p, v)) continue;
      const sp = Math.hypot(v.vx, v.vy);
      // Only bodywork with nobody at the wheel is solid: the parked kind, the
      // abandoned kind and the kind the player has just left there. Making driven
      // cars solid too would close a lane — traffic brakes for
      // pedestrians, and a pedestrian stuck in front of a nose never gets out.
      if (!v.driver && !airborne(v) && sp < 12) cars.push(v);
      if (sp < 70) continue;
      const dx = p.x - v.x;
      const dy = p.y - v.y;
      const d = Math.hypot(dx, dy);
      // Only if the vehicle is heading towards the pedestrian
      const towards = (v.vx * dx + v.vy * dy) / (sp * (d || 1));
      if (d < 120 && towards > 0.55) {
        p.panic = Math.max(p.panic, 2.4);
        p.fleeFromX = v.x;
        p.fleeFromY = v.y;
      }
      // Run over
      if (d < 22 && sp > 85) this.knockDown(p, v, game);
    }
    // Whoever is on duty doesn't flee from cars: if they did, the first chase
    // through traffic would break up the patrol. It's exactly the same for whoever has a
    // task from `life.js`: a robbery beside a boulevard would end before
    // it began, broken up by traffic instead of by the police.
    if (p.cop || p.state === 'errand' || p.state === 'goto') p.panic = 0;

    if (p.hurryT > 0) p.hurryT -= dt;
    // A siren approaching: whoever is in the carriageway gets out on the nearest side, running.
    if (p.state === 'crossing' && !p.cleared && this._sirens.length
      && this.sirenNear(p.x, p.y, PED_TUNE.sirenR)) {
      p.cleared = true;
      p.hurryT = 3;
      if (dist(p.x, p.y, p.crossSX, p.crossSY) < dist(p.x, p.y, p.crossX, p.crossY)) {
        p.crossX = p.crossSX;
        p.crossY = p.crossSY;
      }
    }

    if (p.panic > 0 && !p.hostile) {
      p.panic -= dt;
      p.state = p.panic > 0 ? 'flee' : 'walk';
    }

    // A guard who has finished running or shooting goes back to the compound. Without this,
    // any fright promotes them to passer-by forever: and since you reach the 철마파
    // **by driving**, and a car pulling over makes those around it flee,
    // the 거래책 vanished exactly when you needed them.
    // Checking whether they're still inside the compound isn't enough: fleeing at 2.1× for two
    // seconds takes them three hundred pixels out, and from `walk` they'd never get back.
    // It's the `guard` state that brings them back, walking.
    if (p.turf && !p.hostile && p.panic <= 0 && (p.state === 'walk' || p.state === 'idle')) {
      p.state = 'guard';
    }

    // Shelter is a resting state, not a cage: panic, hostility and
    // duty rewrite `state` by themselves and lead out of the doorway without
    // needing a dedicated case here.
    const rain = game.dayCycle.rain;
    if (p.shelterCd > 0) p.shelterCd -= dt;
    if (rain > RAIN_SHELTER && p.shy && p.umbrella < 0 && p.shelterCd <= 0
      && (p.state === 'walk' || p.state === 'idle')) {
      this.seekShelter(p, game);
    }

    let targetSpeed = p.baseSpeed;
    let tx = p.x, ty = p.y;

    switch (p.state) {
      case 'idle': {
        p.idleT -= dt;
        targetSpeed = 0;
        if (p.idleT <= 0) p.state = 'walk';
        break;
      }
      case 'post': {
        // Stays at their post. `idle` wasn't enough: it's a **pause**, it expires by itself and
        // sets them walking again — whoever stood behind a counter wandered off after
        // a second. Here instead they go back to `home` if they drift away (a bump, the
        // crowd) and look where they're supposed to look. It's the state an
        // actor is born in (`entities/actors.js`); it's left only through panic, hostility or an
        // order, which rewrite `state` by themselves without a dedicated case.
        const home = p.home || p;
        const away = Math.hypot(home.x - p.x, home.y - p.y);
        if (away > 8) {
          tx = home.x;
          ty = home.y;
          targetSpeed = p.baseSpeed * 0.55;
        } else {
          targetSpeed = 0;
          // `approachAngle` and not `damp`: an angle interpolated by difference
          // turns the long way round when the two straddle ±π.
          p.angle = approachAngle(p.angle, p.faceA, dt * 3);
        }
        break;
      }
      case 'flee': {
        targetSpeed = p.baseSpeed * 2.1;
        const dx = p.x - (p.fleeFromX ?? p.x);
        const dy = p.y - (p.fleeFromY ?? p.y);
        const l = Math.hypot(dx, dy) || 1;
        tx = p.x + (dx / l) * 90;
        ty = p.y + (dy / l) * 90;
        break;
      }
      case 'hostile': {
        const pl = game.player;
        const d = dist(p.x, p.y, pl.x, pl.y);
        const aim = Math.atan2(pl.y - p.y, pl.x - p.x);
        p.fireT -= dt;
        // Whoever has taken cover inside a car, or is already far away, isn't worth it.
        if (!pl.onFoot || pl.dying || d > 900) {
          p.hostile = false;
          p.state = 'walk';
          p.panic = 2;
          break;
        }
        if (p.armed) {
          // Keeps firing distance, but only if they have a shot: with a wall
          // in between they hurry round it instead of staying there aiming at nothing.
          const los = hasLineOfSight(game, p.x, p.y, pl.x, pl.y);
          const hold = los && d < 130;
          targetSpeed = p.baseSpeed * (!los || d > GUN_RANGE ? 1.7 : hold ? 1.1 : 0.3);
          const reach = hold ? -110 : 110;
          tx = p.x + Math.cos(aim) * reach;
          ty = p.y + Math.sin(aim) * reach;
          if (los && d < GUN_RANGE && p.fireT <= 0) {
            p.fireT = 0.5 + Math.random() * 0.8;
            p.angle = aim;
            shoot(game, p, WEAPONS.pistol, p.x + Math.cos(aim) * 13, p.y + Math.sin(aim) * 13, aim, { spreadMul: 2.8 });
          }
        } else {
          targetSpeed = p.baseSpeed * 1.9;
          tx = pl.x;
          ty = pl.y;
          if (d < FIST_RANGE + 12 && p.fireT <= 0) {
            p.fireT = WEAPONS.fists.rate * 2.4;
            p.angle = aim;
            meleeSwing(game, p, WEAPONS.fists, p.x, p.y, aim);
          }
        }
        break;
      }
      case 'shelter': {
        p.shelterT -= dt;
        // When the rain stops nobody sets off all together: the end of the rain
        // becomes a different countdown for each person, and under the awning
        // stays whoever is still happy there.
        if (rain < p.rainOut && p.shelterT > 6) p.shelterT = 1 + this.rng.range(0, 5);
        if (p.shelterT <= 0) {
          p.state = 'walk';
          p.shelterCd = 4 + this.rng.range(0, 8);
          break;
        }
        tx = p.shelterX;
        ty = p.shelterY;
        if (dist(p.x, p.y, tx, ty) < 9) {
          targetSpeed = 0;
          // Standing still you look at the street, not at the wall: it's what makes
          // a row of people under an awning readable from above.
          p.angle = approachAngle(p.angle, p.shelterA, 3 * dt);
        } else {
          targetSpeed = p.baseSpeed * 1.35;   // the last few metres are done at a run
        }
        break;
      }
      case 'guard': {
        // Guard duty: they walk around inside their own compound and don't leave it. Leaving
        // would mean pathfinding and pavements, and a guy loitering
        // in front of a warehouse needs neither.
        const t = p.turf;
        if (!t) { p.state = 'walk'; break; }
        // Your own yard and you're in it: they escort and defend you (§5.44); the stall stays at the stall.
        if (this._yard.turf === t && !p.dealer) {
          const o = this.guardOrder(p, dt, game, this._yard);
          if (o) { tx = o.x; ty = o.y; targetSpeed = o.speed; break; }
        }
        if (p.idleT > 0) {
          p.idleT -= dt;
          targetSpeed = 0;
          break;
        }
        // The 거래책 doesn't walk round the compound: they stay where they deal. A contact who
        // loiters turns the stall's 54 px into a chase with `E` in hand,
        // and it's also how you can tell who's in charge in a yard.
        if (p.dealer) {
          if (!p.postX) { p.postX = p.x; p.postY = p.y; }
          tx = p.postX;
          ty = p.postY;
          targetSpeed = dist(p.x, p.y, tx, ty) > 8 ? p.baseSpeed * 0.5 : 0;
          break;
        }
        targetSpeed = p.baseSpeed * 0.55;
        if (!p.postX || dist(p.x, p.y, p.postX, p.postY) < 22) {
          p.postX = t.x + 18 + this.rng.range(0, Math.max(1, t.w - 36));
          p.postY = t.y + 18 + this.rng.range(0, Math.max(1, t.h - 36));
          if (this.rng.chance(0.45)) p.idleT = this.rng.range(1.5, 5.5);
        }
        tx = p.postX;
        ty = p.postY;
        break;
      }
      case 'goto': {
        // A story character following a row of points (M8: whoever is tailed and then
        // runs off). It isn't `errand` because it doesn't belong to a `life.js` event, and it isn't
        // `commute` because the destination isn't theirs: the mission writes it in `p.goto`. They don't
        // get frightened — they decide when to run — and once at the end they stop there.
        const g = p.goto;
        if (!g || !g.path.length) { p.state = 'walk'; break; }
        const wp = g.path[g.i];
        tx = wp.x;
        ty = wp.y;
        targetSpeed = g.speed;
        // Like `errand`: a kiosk or a car on the row of points is walked round sideways.
        if (p.detourT > 0) {
          p.detourT -= dt;
          tx = p.x + p.detX * 60;
          ty = p.y + p.detY * 60;
        }
        if (Math.hypot(wp.x - p.x, wp.y - p.y) < 14) {
          g.i++;
          if (g.i >= g.path.length) {
            if (g.loop) g.i = 0;
            else {
              // `p.goto` stays: whoever wrote it reads `arrived` to know they've got there.
              g.arrived = true;
              p.state = 'post';
              p.home = { x: wp.x, y: wp.y };
            }
          }
        }
        break;
      }
      case 'errand': {
        // Has a task: where to go is decided by `life.order`, in the same way
        // the `duty` state asks `police.copBehavior`. Here it isn't known (and
        // mustn't be known) whether they're robbing a shop or defending a yard.
        const order = game.life ? game.life.order(p, dt, game) : null;
        if (order) {
          tx = order.x;
          ty = order.y;
          targetSpeed = order.speed;
        }
        // Stuck (`unstick`): for a moment they go sideways instead of towards the order, and
        // then try again — it's the only way someone with a task gets out of a corner
        // between a wall and a car, because the order always points at the same spot.
        if (p.detourT > 0) {
          p.detourT -= dt;
          tx = p.x + p.detX * 60;
          ty = p.y + p.detY * 60;
        }
        break;
      }
      case 'work': {
        // In the field. They move slowly between one point of the plot and another
        // with long pauses: from afar it's the still, bent figure that says work is
        // going on there, not the trajectory.
        const f = p.job && p.job.field;
        if (!f) { p.state = 'walk'; break; }
        if (p.talkT > 0) p.talkT -= dt;
        if (p.idleT > 0) {
          p.idleT -= dt;
          targetSpeed = 0;
          break;
        }
        targetSpeed = p.baseSpeed * 0.42;
        if (!p.postX || dist(p.x, p.y, p.postX, p.postY) < 16) {
          p.postX = f.x + 8 + Math.random() * Math.max(1, f.w - 16);
          p.postY = f.y + 8 + Math.random() * Math.max(1, f.h - 16);
          p.idleT = 2 + Math.random() * 7;
          // Two who stop close to each other exchange a word: it's the only way
          // a paddy field tells you that a team works there and not three
          // figures ignoring each other.
          if (Math.random() < 0.4) {
            for (const o of game.pedGrid.queryCircle(p.x, p.y, 78)) {
              if (o === p || o.state !== 'work' || o.dead) continue;
              p.talkT = 1.2 + Math.random() * 1.4;
              o.idleT = Math.max(o.idleT, p.talkT);
              break;
            }
          }
        }
        tx = p.postX;
        ty = p.postY;
        break;
      }
      case 'commute': {
        // Going home. Once at the door they vanish: what's behind it is
        // a facade, and letting them in would mean a floor plan per farmhouse.
        const h = p.home;
        if (!h) { p.state = 'walk'; break; }
        targetSpeed = p.baseSpeed * 1.15;
        tx = h.x;
        ty = h.y;
        if (dist(p.x, p.y, tx, ty) < 18) p.gone = true;
        break;
      }
      case 'gather': {
        // In the huddle: they reach their place and from there watch whoever is
        // talking. The place and the direction are written by `life.js`, which is the only one
        // that knows whether this is a circle or a queue in front of a shopfront.
        if (p.talkT > 0) p.talkT -= dt;
        tx = p.spotX;
        ty = p.spotY;
        const gd = dist(p.x, p.y, tx, ty);
        if (gd < 7) {
          targetSpeed = 0;
          p.angle = approachAngle(p.angle, p.faceA, 3 * dt);
        } else {
          targetSpeed = p.baseSpeed * (gd > 90 ? 1.1 : 0.55);
        }
        break;
      }
      case 'duty': {
        // Officer on duty: where to go is decided by `police.copBehavior`, and
        // how to move remains the shared steering code below.
        const order = game.police ? game.police.copBehavior(p, dt, game) : null;
        if (order) {
          tx = order.x;
          ty = order.y;
          targetSpeed = order.speed;
        }
        if (!p.cop) p.state = 'walk';
        break;
      }
      case 'crossing': {
        targetSpeed = p.baseSpeed * (p.hurryT > 0 ? 2.0 : 1.45);
        tx = p.crossX;
        ty = p.crossY;
        if (dist(p.x, p.y, tx, ty) < 12) {
          // Latches onto the pavement of the block reached
          const near = this.city.blockGrid.queryRect(p.x - 40, p.y - 40, 80, 80);
          let best = null, bd = Infinity;
          for (const b of near) {
            const cx = clamp(p.x, b.x, b.x + b.w);
            const cy = clamp(p.y, b.y, b.y + b.h);
            const d = dist(p.x, p.y, cx, cy);
            if (d < bd) { bd = d; best = b; }
          }
          if (best) {
            p.block = best;
            const side = this.nearestSide(best, p.x, p.y);
            p.side = side;
            p.t = this.tOnSide(best, side, p.x, p.y);
            p.state = 'walk';
          } else {
            p.state = 'walk';
          }
        }
        break;
      }
      default: {
        if (!p.block) {
          const near = this.city.blockGrid.queryRect(p.x - 200, p.y - 200, 400, 400);
          if (near.length) {
            p.block = near[0];
            p.side = this.nearestSide(p.block, p.x, p.y);
            p.t = this.tOnSide(p.block, p.side, p.x, p.y);
          }
          break;
        }
        // The point on the ring waits for the pedestrian (§5.36). Before, `p.t` ran at the
        // desired speed even with the pedestrian left behind — after sheltering, fleeing, a bump —
        // and two things chasing each other at the same speed never meet: half the
        // passers-by walked forever 150-400 px from their own pavement, and the
        // “corner” (and the crossing) triggered far from where they were. If they're very far it
        // re-anchors to the nearest block.
        let lag = 0;
        if (PED_TUNE.anchor) {
          const rp = sidewalkPoint(p.block, p.side, clamp(p.t, 0, 1), this._rp);
          lag = Math.hypot(p.x - rp.x, p.y - rp.y);
          if (lag > 220 && this.reanchor(p)) lag = 0;
        }
        const len = sideLength(p.block, p.side);
        if (lag < 45) p.t += (p.dirSign * targetSpeed * dt) / Math.max(1, len);
        if (p.t > 1 || p.t < 0) {
          // Corner of the block: turn, or cross the street
          const wantCross = p.crossPend || this.rng.chance(0.16);
          if (wantCross && this.tryCross(p, game)) {
            // set off, or waiting for the green: in both cases the corner isn't turned
          } else {
            p.crossPend = false;
            const turn = p.t > 1 ? 1 : -1;
            p.side = (p.side + (p.dirSign > 0 ? turn : turn) + 4) % 4;
            p.t = p.t > 1 ? 0.02 : 0.98;
            if (this.rng.chance(0.18)) p.dirSign *= -1;
          }
        }
        p.t = clamp(p.t, 0, 1);
        const pt = sidewalkPoint(p.block, p.side, p.t, this.tmp);
        tx = pt.x;
        ty = pt.y;
        if (this.rng.chance(0.0016)) {
          p.state = 'idle';
          p.idleT = this.rng.range(1.5, 6);
        }
        break;
      }
    }

    // In the rain the pace quickens, umbrella or not: it's the cheapest way
    // to show it's raining on those who don't take shelter. Whoever is fleeing or on duty already
    // has their own pace and it has nothing to do with the weather.
    if (rain > 0.05 && (p.state === 'walk' || p.state === 'crossing' || p.state === 'shelter')) {
      targetSpeed *= 1 + rain * RAIN_HURRY;
    }

    // Parked cars are walked round, not hit head-on: the destination is
    // shifted sideways just enough to pass and the steering does the rest. Whoever
    // is under an awning or in front of their stall has arrived and doesn't need to
    // dodge anything.
    // `escort`: the officer taking the player away goes to a car door, that is *against*
    // bodywork — dodging it is exactly what they mustn't do (§5.35).
    if (cars.length && targetSpeed > 1 && !p.escort) {
      const goal = this.deflectAroundCars(p, tx, ty, cars);
      if (goal) { tx = goal.x; ty = goal.y; }
    }

    // Steering towards the target point
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 1.5 && targetSpeed > 1) {
      // Same slope as vehicles, much lighter: uphill you trudge.
      const el = this.city.elevationAt;
      if (el) {
        const slope = (el(tx, ty) - el(p.x, p.y)) / d;
        targetSpeed *= clamp(1 - slope * 3.2, 0.62, 1.3);
      }
      const nvx = (dx / d) * targetSpeed;
      const nvy = (dy / d) * targetSpeed;
      p.vx = damp(p.vx, nvx, 0.07, dt);
      p.vy = damp(p.vy, nvy, 0.07, dt);
    } else {
      p.vx = damp(p.vx, 0, 0.08, dt);
      p.vy = damp(p.vy, 0, 0.08, dt);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const sp = Math.hypot(p.vx, p.vy);
    if (p.faceT > 0) p.faceT -= dt;
    if (sp > 4) {
      if (!(p.faceT > 0)) p.angle = approachAngle(p.angle, Math.atan2(p.vy, p.vx), 10 * dt);
      p.animT += sp * dt * 0.2;
    }

    // They don't go through walls. `vehicleOnly` solids (the stairways) they do: they're
    // made precisely to let people on foot through.
    // Whoever has already arrived under the awning is standing against a wall they've already
    // got past: redoing the solids query for them every frame, for twenty people,
    // is the bulk of what the rain costs.
    if (p.state === 'flee' || p.state === 'crossing' || p.state === 'hostile'
      || p.state === 'duty' || p.state === 'errand' || p.state === 'commute' || p.state === 'goto'
      || ((p.state === 'shelter' || p.state === 'gather' || p.state === 'work') && targetSpeed > 0)) {
      const solids = this.city.solidGrid.queryRect(p.x - 24, p.y - 24, 48, 48);
      for (const s of solids) {
        if (s.vehicleOnly) continue;
        const push = circleRectPush(p.x, p.y, 7, s);
        if (!push) continue;
        p.x += push.nx * push.depth;
        p.y += push.ny * push.depth;
      }
    }
    // Bodywork last, the opposite of the player (§5.17): there a car that
    // squeezes you against a shopfront must be able to push you *out* of the shopfront,
    // here the car is stationary by definition and the only way to end up inside a wall
    // is to be pushed by the bodywork.
    if (cars.length) this.pushOutOfCars(p, cars);
    // Overpasses (§5.53): only near one, the rest of the city pays nothing.
    const ovs = this.city.overpasses;
    if (ovs && ovs.length) {
      const ov = updateLevel(ovs, p);
      const push = ov && levelPush(ov, p.level, p.x, p.y, 7);
      if (push) {
        p.x += push.nx * push.depth;
        p.y += push.ny * push.depth;
      }
    }

    // Anti-stuck valve: whoever wants to move and can't changes their mind. It was born
    // for parked cars — walking round doesn't always work, for example between
    // two parked ones — but it applies to any stall.
    // It's the **displacement** that's measured, not the velocity: against a wall or bodywork the
    // velocity stays high and the pedestrian runs on the spot (§5.36).
    if (targetSpeed > 10 && Math.hypot(p.x - x0, p.y - y0) < targetSpeed * dt * 0.28) {
      p.stuckT += dt;
      if (p.stuckT > STUCK_TIME) this.unstick(p, game);
    } else if (p.stuckT > 0) {
      p.stuckT = 0;
    }
  }

  /**
   * Shifts the destination sideways to pass beside stationary bodywork. Only
   * the first one met along the walking direction is looked at: dodging them all at once
   * gives a resultant that points into the pile, and it's the classic steering that
   * looks reasoned and crashes.
   */
  deflectAroundCars(p, tx, ty, cars) {
    const gx = tx - p.x;
    const gy = ty - p.y;
    const gd = Math.hypot(gx, gy);
    if (gd < 1) return null;
    const ux = gx / gd, uy = gy / gd;
    const look = Math.min(gd, CAR_LOOK);
    let bestF = Infinity, bestLat = 0, bestNeed = 0;
    for (const v of cars) {
      const spec = VEHICLE_TYPES[v.kind];
      if (!spec) continue;
      const r = spec.wid * 0.46;
      const half = spec.len * 0.5 - r * 0.75;
      const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
      // The same three circles as the physics: the rectangular footprint would make them
      // swerve for the corners of a saloon parked diagonally.
      for (let k = -1; k <= 1; k++) {
        const rx = v.x + cos * half * k - p.x;
        const ry = v.y + sin * half * k - p.y;
        const f = rx * ux + ry * uy;
        if (f < -r || f > look) continue;
        const lat = -rx * uy + ry * ux;
        const need = r + PED_R + CAR_CLEAR;
        if (Math.abs(lat) > need) continue;
        if (f < bestF) { bestF = f; bestLat = lat; bestNeed = need; }
      }
    }
    if (bestF === Infinity) return null;
    // Pass on the side from which you're already closer to being out.
    const lat = bestLat + (bestLat > 0 ? -bestNeed : bestNeed);
    const fwd = Math.max(bestF, 14);
    const goal = this._goal;
    goal.x = p.x + ux * fwd - uy * lat;
    goal.y = p.y + uy * fwd + ux * lat;
    return goal;
  }

  /**
   * Stationary bodywork is solid: same resolution as the player (§5.17).
   *
   * Two defects here were the cause of `dentroLamiera > 0` (§5.36). First: you got out
   * only from the most interpenetrated circle, but a van's three circles overlap
   * and getting out of the central one leaves a couple of pixels inside the neighbouring one, enough to
   * stay “inside” while pushing against the side. Second: the velocity against
   * the bodywork stayed intact, so whoever was stuck between a wall and a parked
   * car ran on the spot at full speed, and the anti-stuck valve (`stuckT`, which measures
   * velocity and not displacement) never triggered.
   */
  pushOutOfCars(p, cars) {
    let nx = 0, ny = 0, hit = false;
    for (let pass = 0; pass < 2; pass++) {
      let any = false;
      for (const v of cars) {
        const spec = VEHICLE_TYPES[v.kind];
        if (!spec) continue;
        const r = spec.wid * 0.46;
        const half = spec.len * 0.5 - r * 0.75;
        const cos = Math.cos(v.angle), sin = Math.sin(v.angle);
        const minD = r + PED_R;
        // One circle at a time and not the sum: summing the three shoots the pedestrian away.
        for (let k = -1; k <= 1; k++) {
          const dx = p.x - (v.x + cos * half * k);
          const dy = p.y - (v.y + sin * half * k);
          const d2 = dx * dx + dy * dy;
          if (d2 >= minD * minD) continue;
          const d = Math.sqrt(d2);
          // Feet on the vehicle's exact axis: the normal would have zero length. From
          // under a car you get out sideways, which is the short side.
          const ux = d > 0.01 ? dx / d : -sin;
          const uy = d > 0.01 ? dy / d : cos;
          p.x += ux * (minD - d);
          p.y += uy * (minD - d);
          nx = ux; ny = uy;
          any = hit = true;
        }
      }
      if (!any) break;
    }
    if (hit) {
      const vn = p.vx * nx + p.vy * ny;
      if (vn < 0) { p.vx -= vn * nx; p.vy -= vn * ny; }
    }
  }

  /**
   * Stuck. Nobody gets teleported: the target changes, which is what
   * someone who finds the way blocked would do.
   */
  unstick(p, game) {
    p.stuckT = 0;
    switch (p.state) {
      case 'crossing': {
        // Goes back to the pavement they stepped down from instead of insisting: the carriageway
        // is the worst place to wait.
        p.state = 'walk';
        p.dirSign *= -1;
        break;
      }
      case 'shelter':
        p.state = 'walk';
        p.shelterCd = 6 + this.rng.range(0, 6);
        break;
      case 'gather':
      case 'commute':
        // They can't reach their own place: they give up instead of pushing
        // against a wall. The huddle notices by itself — `life` discards whoever
        // is no longer in `gather` — and the farmhand goes back to being any passer-by.
        p.state = 'walk';
        p.talkT = 0;
        break;
      case 'guard':
      case 'work':
        p.postX = 0;    // another place to loiter (or to hoe) is chosen
        p.idleT = 0;
        break;
      case 'goto':
      case 'errand': {
        // Sideways for 1.2 s, a different side each time. Where to go is chosen by `life`'s
        // order, which knows nothing about walls: here you can only change route.
        const a = Math.hypot(p.vx, p.vy) > 2 ? Math.atan2(p.vy, p.vx) : p.angle;
        p.dirSign *= -1;
        p.detX = -Math.sin(a) * p.dirSign;
        p.detY = Math.cos(a) * p.dirSign;
        // Sideways, on the free side: a wall is worse than the carriageway, and the carriageway
        // is worse than the pavement (there the detour ends up under a car).
        const cost = (sx, sy) => {
          const x = p.x + sx * 30, y = p.y + sy * 30;
          if (game.city.solidGrid.queryRect(x - 8, y - 8, 16, 16).some((o) => !o.vehicleOnly
            && x > o.x - 6 && x < o.x + o.w + 6 && y > o.y - 6 && y < o.y + o.h + 6)) return 2;
          return game.city.isOnRoad?.(x, y) ? 1 : 0;
        };
        if (cost(-p.detX, -p.detY) < cost(p.detX, p.detY)) { p.detX *= -1; p.detY *= -1; }
        p.detourT = 1.2;
        break;
      }
      case 'flee':
        // With your back to the wall there's no escape: stop and start again.
        p.panic = 0;
        p.state = 'walk';
        break;
      default:
        p.dirSign *= -1;
        p.t = clamp(p.t + p.dirSign * 0.05, 0, 1);
        break;
    }
  }

  /**
   * Looks for the nearest doorway and gets under it. Doorways are points that
   * already exist (`b.shop`), so no new index is needed: the buildings
   * around are enough. The search is behind `shelterCd` because a
   * 680×680 px query per pedestrian per frame, in the rain, costs something.
   */
  seekShelter(p, game) {
    p.shelterCd = 2 + this.rng.range(0, 3);
    const R = SHELTER_REACH;
    let best = null;
    let bd = R * R;
    for (const b of this.city.buildingGrid.queryRect(p.x - R, p.y - R, R * 2, R * 2, this._sq)) {
      if (!b.shop) continue;
      const d2 = (b.shop.x - p.x) ** 2 + (b.shop.y - p.y) ** 2;
      if (d2 < bd) { bd = d2; best = b.shop; }
    }
    if (!best) return;
    // Under the awning, not on the doormat: a touch further out than the threshold (or
    // you end up inside the wall) and shifted sideways, or five people at the same
    // doorway all stand on the same pixel.
    const off = ((p.id % 5) - 2) * 11;
    p.shelterX = best.x + best.nx * 6 - best.ny * off;
    p.shelterY = best.y + best.ny * 6 + best.nx * off;
    p.shelterA = Math.atan2(best.ny, best.nx);
    p.shelterT = SHELTER_MAX;
    p.state = 'shelter';
  }

  /**
   * Damage to a pedestrian. `dx,dy` is the direction of the hit: it decides the splatter and the
   * push. Whoever can react (thugs, officers) turns against the player,
   * everyone else flees.
   */
  hurt(p, dmg, dx, dy, game, source, knock = 0) {
    if (p.dead) return;
    p.hp -= dmg;
    game.fx.addBloodSpray(p.x, p.y, dx, dy, clamp(dmg / 30, 0.4, 1.5));
    p.vx += dx * (knock || 45);
    p.vy += dy * (knock || 45);
    if (p.hp <= 0) {
      this.kill(p, dx, dy, game, source);
      return;
    }
    p.bleedT = 0.4;
    game.audio?.hurt(p.x, p.y, false, p.voice);
    if (p.cop) {
      // A wounded officer doesn't flee and doesn't change state: they stay on duty, and
      // dispatch makes a note of it.
      if (source === game.player) game.wanted?.report('copHit', game);
      return;
    }
    if (p.ally) {
      // Fighting on your side (M12's siege): a stray bullet of yours is the siege's, not a betrayal,
      // and whoever is at the barricade doesn't leave it because they're bleeding.
    } else if (source === game.player && PED_KINDS[p.kind]?.fights) {
      p.hostile = true;
      p.state = 'hostile';
      p.panic = 0;
    } else if (p.state === 'goto') {
      // Whoever is following a story route doesn't flee and doesn't respond: they carry on.
    } else if (p.state === 'errand') {
      // Whoever is already in the middle of a shoot-out doesn't flee because they were shot at:
      // they turn their weapon on whoever hit them. Without this line the first
      // bullet broke up the event and left a gang of people running.
      if (source && source !== game.player) p.aggro = source;
    } else if (GUARD_TUNE.escort && p.state === 'guard' && p.turf && game.turfs?.mine(p.turf)) {
      // A guard of your own yard hit by an enemy stays and responds: the hostile is already in
      // `watchYard`'s count. With the old flight the escort emptied at the first shot (§5.44).
    } else {
      p.panic = Math.max(p.panic, 5);
      p.fleeFromX = p.x - dx * 90;
      p.fleeFromY = p.y - dy * 90;
      p.state = 'flee';
    }
  }

  kill(p, dx, dy, game, source) {
    p.dead = true;
    p.deadT = 0;
    p.hostile = false;
    p.vx += dx * 95;
    p.vy += dy * 95;
    p.spin = (Math.random() - 0.5) * 9;
    game.fx.addBlood(p.x, p.y, 1.3);
    game.onPedKilled?.(p, null, Math.hypot(p.vx, p.vy), source);
  }

  /**
   * A shot (or a brawl) is heard: whoever is within range flees. The thugs
   * near the player, on the other hand, take it personally.
   */
  alarm(x, y, r, game, source) {
    const r2 = r * r;
    const near2 = (r * 0.55) ** 2;
    // Only one scream per alarm: a crowd all screaming together becomes white
    // noise, and the voice cap would cut it at random anyway.
    let voiced = Math.random() > 0.55;
    for (const p of this.peds) {
      // Whoever has a task doesn't get frightened by a shot: either it's theirs, or it belongs to the one
      // they're shooting at. The same goes for the uniform, for the same reason.
      if (p.dead || p.hostile || p.cop || p.state === 'errand' || p.state === 'goto') continue;
      // The guards of your own yard: the shot comes from one of their own. Before, they became hostile to you
      // (`fights` + nearby) or fled, and under a burst the yard emptied.
      if (GUARD_TUNE.escort && p.turf && game.turfs?.mine(p.turf)) continue;
      if (p.ally) continue;
      const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d2 > r2) continue;
      if (source === game.player && PED_KINDS[p.kind]?.fights && d2 < near2) {
        p.hostile = true;
        p.state = 'hostile';
        continue;
      }
      p.panic = Math.max(p.panic, 3.5);
      p.fleeFromX = x;
      p.fleeFromY = y;
      p.state = 'flee';
      if (!voiced) {
        voiced = true;
        game.audio?.scream(p.x, p.y, p.voice);
      }
    }
  }

  /** Puts the ring back underfoot: the nearest block, the nearest side, the position along the side. */
  reanchor(p) {
    let best = null, bd = Infinity;
    for (const b of this.city.blockGrid.queryRect(p.x - 140, p.y - 140, 280, 280)) {
      const d = dist(p.x, p.y, clamp(p.x, b.x, b.x + b.w), clamp(p.y, b.y, b.y + b.h));
      if (d < bd) { bd = d; best = b; }
    }
    if (!best) return false;
    p.block = best;
    p.side = this.nearestSide(best, p.x, p.y);
    p.t = this.tOnSide(best, p.side, p.x, p.y);
    return true;
  }

  nearestSide(b, x, y) {
    const dTop = Math.abs(y - b.y);
    const dBottom = Math.abs(b.y + b.h - y);
    const dLeft = Math.abs(x - b.x);
    const dRight = Math.abs(b.x + b.w - x);
    const min = Math.min(dTop, dBottom, dLeft, dRight);
    if (min === dTop) return 0;
    if (min === dRight) return 1;
    if (min === dBottom) return 2;
    return 3;
  }

  tOnSide(b, side, x, y) {
    if (side === 0 || side === 2) return clamp((x - b.x) / b.w, 0, 1);
    return clamp((y - b.y) / b.h, 0, 1);
  }

  /** Looks to see whether anyone is coming before stepping off the pavement. */
  crossingIsSafe(p, game) {
    if (!game.vehicleGrid) return true;
    const near = game.vehicleGrid.queryCircle(p.x, p.y, 190);
    for (const v of near) {
      if (!sameLevel(p, v)) continue;
      const sp = Math.hypot(v.vx, v.vy);
      if (sp < 45) continue;
      const dx = p.x - v.x;
      const dy = p.y - v.y;
      const d = Math.hypot(dx, dy) || 1;
      // Is the vehicle approaching the pedestrian head-on?
      if ((v.vx * dx + v.vy * dy) / (sp * d) > 0.6 && d < 60 + sp * 0.9) return false;
    }
    return true;
  }

  /** Crossing: aim at the pavement beyond the carriageway. */
  startCrossing(p) {
    const b = p.block;
    const pt = sidewalkPoint(b, p.side, clamp(p.t, 0, 1), {});
    let nx = 0, ny = 0;
    if (p.side === 0) ny = -1;
    else if (p.side === 1) nx = 1;
    else if (p.side === 2) ny = 1;
    else nx = -1;
    const reach = 110;
    p.crossX = pt.x + nx * reach;
    p.crossY = pt.y + ny * reach;
    this.beginCrossing(p, pt.x, pt.y);
  }

  beginCrossing(p, sx, sy) {
    p.crossSX = sx;
    p.crossSY = sy;
    p.cleared = false;
    p.crossPend = false;
    p.crossWaits = 0;
    p.state = 'crossing';
    p.t = clamp(p.t, 0.02, 0.98);
  }

  /**
   * The pedestrian is at a corner and wants to cross. Returns `true` if they've decided
   * (they've set off, or are waiting for the green) and `false` if they must turn the corner. With
   * `crossSmart` off it's the old rule: fixed destination at 110 px and only fast cars
   * head-on.
   */
  tryCross(p, game) {
    if (!PED_TUNE.crossSmart) {
      if (!this.crossingIsSafe(p, game)) return false;
      this.startCrossing(p);
      return true;
    }
    const plan = this.planCrossing(p);
    if (!plan) return false;
    // `p.t` runs along the ring at the desired speed even if the pedestrian has fallen behind
    // (bumped, back from fleeing, stuck between two cars): the “corner” triggers when the
    // point on the ring reaches the end of the side, and the pedestrian may be 200-1000 px from there.
    // Crossing from a point far from the pedestrian means teleporting them — and looking at the
    // traffic light and cars of a junction that isn't theirs. You only cross from close by.
    if (dist(p.x, p.y, plan.sx, plan.sy) > 60) return false;
    const wait = this.crossingVerdict(p, game, plan);
    if (wait < 0) return false;
    if (wait > 0) {
      // Two waits and that's it: a junction with a skewed cycle doesn't hold anyone forever.
      if (++p.crossWaits > 2) return false;
      p.crossPend = true;
      p.state = 'idle';
      p.idleT = wait;
      p.t = clamp(p.t, 0.02, 0.98);
      return true;
    }
    p.crossX = plan.gx;
    p.crossY = plan.gy;
    this.beginCrossing(p, plan.sx, plan.sy);
    return true;
  }

  /**
   * Where the crossing really leads. You walk along the side's normal to the
   * first block beyond the carriageway and step onto its pavement: the fixed destination
   * at 110 px left anyone crossing an arterial road halfway (175 px from
   * pavement to pavement), and where there's no block on the other side (the river,
   * the edge of the map) there's no crossing at all.
   */
  planCrossing(p) {
    const b = p.block;
    const t = clamp(p.t, 0.02, 0.98);
    const pt = sidewalkPoint(b, p.side, t, {});
    let nx = 0, ny = 0;
    if (p.side === 0) ny = -1;
    else if (p.side === 1) nx = 1;
    else if (p.side === 2) ny = 1;
    else nx = -1;
    const grid = this.city.blockGrid;
    for (let d = 24; d <= 236; d += 8) {
      const x = pt.x + nx * d;
      const y = pt.y + ny * d;
      for (const o of grid.queryRect(x - 0.5, y - 0.5, 1, 1)) {
        if (o === b || x < o.x || x > o.x + o.w || y < o.y || y > o.y + o.h) continue;
        const len = d + SIDEWALK * 0.78;
        return { sx: pt.x, sy: pt.y, nx, ny, len, gx: pt.x + nx * len, gy: pt.y + ny * len };
      }
    }
    return null;
  }

  /**
   * 0 = set off; > 0 = wait this many seconds for the pedestrian green; < 0 = not today.
   * Three things, in order: a nearby siren, the traffic light of the adjacent junction (you
   * only set off on red for cars, with enough red left to reach the other
   * side) and moving cars, followed along their path for the duration of the
   * crossing — head-on but also from the side, which is what the old check
   * didn't see.
   */
  crossingVerdict(p, game, plan) {
    if (this._sirens.length && this.sirenNear(plan.sx, plan.sy, PED_TUNE.sirenR * 1.25)) return -1;
    const dur = plan.len / (p.baseSpeed * 1.45);
    const node = this.signalNear(plan.sx, plan.sy);
    if (node) {
      const axis = plan.ny !== 0 ? 'h' : 'v';   // the axis of the street being crossed
      const red = trafficRed(node, axis, game.time);
      if (red.left < dur + PED_TUNE.greenMargin) {
        const wait = (red.left > 0 ? red.left + red.pass : red.wait) + 0.3;
        return wait > PED_TUNE.maxWait ? -1 : wait;
      }
    }
    return this.pathClear(game, plan, p.baseSpeed * 1.45, dur) ? 0 : -1;
  }

  /** The junction nearest to the point, if it has a traffic light. */
  signalNear(x, y) {
    const graph = this.city.graph;
    let best = null;
    let bd = 170 * 170;
    for (const e of graph.edgesNear(x, y, 170, this._eq)) {
      for (const id of [e.a, e.b]) {
        const n = graph.nodeById(id);
        const d2 = (n.x - x) ** 2 + (n.y - y) ** 2;
        if (d2 < bd) { bd = d2; best = n; }
      }
    }
    return best && best.signal ? best : null;
  }

  /** No moving vehicle passes within a body's width of the pedestrian along the crossing. */
  pathClear(game, plan, speed, dur) {
    if (!game.vehicleGrid) return true;
    const mx = (plan.sx + plan.gx) / 2, my = (plan.sy + plan.gy) / 2;
    for (const v of game.vehicleGrid.queryCircle(mx, my, plan.len * 0.5 + 260)) {
      if (airborne(v)) continue;
      const sp = Math.hypot(v.vx, v.vy);
      if (sp < 40) continue;
      const spec = VEHICLE_TYPES[v.kind];
      // The body, not a circle: a car passing **beside** the pedestrian's
      // trajectory doesn't hit them, and a wide radius closed almost every crossing.
      const hl = (spec ? spec.len : 70) * 0.5 + 10, hw = (spec ? spec.wid : 32) * 0.5 + 12;
      const cos = v.vx / sp, sin = v.vy / sp;
      for (let t = 0; t <= dur + 0.4; t += 0.2) {
        const f = Math.min(t * speed, plan.len);
        const dx = plan.sx + plan.nx * f - (v.x + v.vx * t);
        const dy = plan.sy + plan.ny * f - (v.y + v.vy * t);
        if (Math.abs(dx * cos + dy * sin) < hl && Math.abs(-dx * sin + dy * cos) < hw) return false;
      }
    }
    return true;
  }

  knockDown(p, v, game) {
    if (p.dead) return;
    p.dead = true;
    p.deadT = 0;
    const sp = Math.hypot(v.vx, v.vy);
    p.vx = v.vx * 0.85 + (Math.random() - 0.5) * 40;
    p.vy = v.vy * 0.85 + (Math.random() - 0.5) * 40;
    p.spin = (Math.random() - 0.5) * 11;
    game.onPedKilled?.(p, v, sp, v.driver === 'player' ? game.player : null);
  }
}
