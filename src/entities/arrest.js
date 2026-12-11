// The arrest on stage (§5.35): they cuff you, take you to a squad car,
// load you in and the car drives off. Before, the arrest bar reached the end and the
// player found themselves in a cell; now that moment can be seen.
//
// Choices that explain the file:
//
// 1. **It's in-world.** The world and traffic keep running (`arrest`
//    mode in `core/modes.js`: `worldRuns` yes, `playerRuns` no). There is no
//    cut to black, there's a fade *at the end*.
// 2. **It isn't entering a vehicle.** `player.enterVehicle` counts as a theft
//    and emits `onEnterVehicle`; here the player stays `onFoot` with
//    `vehicle === null` (radio and speedometer don't come on) and simply
//    isn't drawn, like the officer getting in (`police.boardCop`). Inside the
//    squad car their coordinates follow the car's: that's how the camera
//    follows it without a branch in `cameraTarget`.
// 3. **It always closes in `game.bustPlayer()`**, which remains the single
//    closing point (bail, police station, `wanted.reset`, `busted` event,
//    autosave). Nothing of what it does is written in here.
// 4. **Every anomaly is a hasty arrest, not a hang.** Officer dead,
//    squad car destroyed or gone, a timeout, `ESC`: it closes with
//    `bustPlayer` and that's it. The only exception is the player dying while
//    cuffed: then the sequence is cancelled and death takes over.
import { VEHICLE_TYPES } from '../render/sprites.js';
import { hasLineOfSight } from './weapons.js';
import { approachAngle, clamp, damp, dist, pointSegment, smoothstep } from '../core/math.js';

const CUFF_T = 0.7;      // the cuffs: time to see them
const WAIT_CAR = 5;      // how long to wait for the squad car before giving up
const WALK_MAX = 5;      // how long the walk can take
const BOARD_T = 0.8;    // door, player inside, officer at the wheel
const DRIVE_T = 1.6;     // the squad car leaves and drives away
const FADE_T = 0.6;      // fade before the cell
const FADE_IN = 0.9;     // and from black to the police station
const SPAWN_GIVEUP = 1.8; // if it isn't spawned within this, no squad car
const TIMEOUT = 12;      // beyond this, something has gone wrong
const CAR_REACH = 380;   // a squad car already there: used within this distance
const NODE_CLEAR = 150;  // from the node: beyond the junction box and the zebra crossing
const KERB_REACH = 300;  // beyond this distance from a road nobody is called
const WALK = 92;         // escort pace: brisk, they're taking you away in a hurry
const ZOOM_SCENE = 1.8;   // two people and the cuffs must be readable
const ZOOM_DRIVE = 2.0;   // and then it tightens on the departing squad car

export class ArrestSequence {
  constructor() {
    this.fade = 0;
    this.reset();
  }

  /** Everything at rest. `clearWorld` calls it too: a load cancels the scene. */
  reset() {
    this.active = false;
    this.phase = '';
    this.t = 0;
    this.total = 0;
    this.cop = null;
    this.car = null;
    this.hidden = false;   // the player is already inside the squad car
    this.copA = 0;
    this.why = '';
    this.kerb = null;
    this.pre = null;
    this.forced = null;
    this.pending = false;   // the squad car will spawn shortly (with the zoom already tight)
    this.retries = 0;
    this._stuckT = 0;
    this.mode = 'short';   // 'car' if there's a squad car, 'short' if there's no way
    this.copIn = false;
    this.front = { x: 0, y: 0 };
    this.rear = { x: 0, y: 0 };
    this._walkT = 0;
  }

  // --- start ------------------------------------------------------------------
  /** Starts the sequence. Returns `false` if it can't, and the caller closes by itself. */
  start(game, cop) {
    if (this.active) return true;
    const pl = game.player;
    if (!cop) return false;
    this.reset();
    this.active = true;
    this.phase = 'cuff';
    this.cop = cop;
    // Which side the officer is on: at first they are right on top of you (they caught you), and two
    // overlapping silhouettes can't be read.
    this.copA = Math.hypot(cop.x - pl.x, cop.y - pl.y) > 3 ? Math.atan2(cop.y - pl.y, cop.x - pl.x) : pl.angle;
    pl.vx = 0;
    pl.vy = 0;
    pl.swingT = 0;
    pl.angle = Math.atan2(cop.y - pl.y, cop.x - pl.x) + Math.PI;
    this.pickCar(game);
    game.audio?.handcuffs();
    game.hud.toast('체포 · Cuffed', 2.4);
    return true;
  }

  /**
   * The squad car: the nearest one already there; otherwise one will spawn **just off
   * camera**, on the stretch of lane leading towards the player (`spawnCar`, with
   * the zoom already tight: not before 0.3 s). If there's no road close
   * enough, or no spot can be found to spawn it, **no squad car**: you
   * stay cuffed on the spot and go to the fade (`mode: 'short'`).
   */
  pickCar(game) {
    const P = game.police;
    const pl = game.player;
    this.mode = 'short';
    this.kerb = this.stopPoint(game);

    let best = null;
    let bd = CAR_REACH;
    for (const v of P.cars) {
      if (v.dead || v.driver !== 'cop' || VEHICLE_TYPES[v.kind].marine) continue;
      const d = dist(v.x, v.y, pl.x, pl.y);
      if (d < bd && hasLineOfSight(game, pl.x, pl.y, v.x, v.y)) { bd = d; best = v; }
    }
    if (best) this.adopt(game, best, false);
    else if (this.kerb) { this.mode = 'car'; this.pending = true; }
  }

  /** Puts a squad car at the scene's service. */
  adopt(game, v, fresh) {
    const pl = game.player;
    this.car = v;
    this.mode = 'car';
    this.pending = false;
    const t = this.kerb || { x: pl.x, y: pl.y };
    const copAi = v.copAi;
    // A squad car already there may be stopped at an angle: it gets hooked back onto the lane.
    // A freshly spawned one already has its own.
    if (!fresh) copAi.edge = null;
    copAi.jamT = 0;
    copAi.recoverT = 0;
    v.siren = true;
    v.lightsOn = true;
    v.handbrake = false;
    const still = Math.abs(v.speed) < 20 && dist(v.x, v.y, pl.x, pl.y) < 260;
    v.escort = {
      state: still ? 'hold' : 'approach', x: t.x, y: t.y, minD: Infinity,
      goal: game.police.city.graph.nearestNode(t.x, t.y), edge: null, dir: 0, next: null,
    };
    this._stuckT = 0;
  }

  /**
   * The spot where the squad car stops: the road point nearest the
   * player, **moved out of the junction** (never on the box or the zebra crossing:
   * at least `NODE_CLEAR` from the node, or halfway if the edge is short). `null` if there's no
   * reasonable road.
   */
  stopPoint(game) {
    const pl = game.player;
    let best = null;
    let bd = KERB_REACH;
    for (const e of game.police.city.graph.edgesNear(pl.x, pl.y, KERB_REACH)) {
      const q = pointSegment(pl.x, pl.y, e.ax, e.ay, e.bx, e.by);
      if (q.dist >= bd) continue;
      bd = q.dist;
      const m = e.len > NODE_CLEAR * 2 + 40 ? NODE_CLEAR : e.len / 2;
      const s = clamp(q.t * e.len, m, e.len - m);
      best = { x: e.ax + e.dx * s, y: e.ay + e.dy * s, edge: e };
    }
    return best;
  }

  /**
   * Spawns the squad car. First a tight pass (250-420 px from whoever is waiting, out of
   * sight, ~1.5-2 s of road), then a wide one. The filter wants a point **on the
   * lane, out of the junction**, nose towards the pick-up spot, with no stopped
   * cars ahead and with a path (A*) that doesn't go round the block.
   */
  spawnCar(game) {
    const P = game.police;
    const pl = game.player;
    const k = this.kerb;
    const graph = P.city.graph;
    const goal = graph.nearestNode(k.x, k.y);
    const near = graph.edgesNear(pl.x, pl.y, 800);
    const accept = (pt, edge, dir) => {
      if (dist(pt.x, pt.y, edge.ax, edge.ay) < NODE_CLEAR * 0.6 || dist(pt.x, pt.y, edge.bx, edge.by) < NODE_CLEAR * 0.6) return false;
      const dx = k.x - pt.x;
      const dy = k.y - pt.y;
      const d = Math.hypot(dx, dy);
      const c = Math.cos(pt.angle);
      const s = Math.sin(pt.angle);
      if (c * dx + s * dy < d * 0.3) return false;
      for (const o of game.vehicles) {
        const fx = (o.x - pt.x) * c + (o.y - pt.y) * s;
        if (fx > 0 && fx < 220 && Math.abs(-(o.x - pt.x) * s + (o.y - pt.y) * c) < 34) return false;
      }
      if (edge === k.edge) return true;
      const chain = game.route.solve(graph, graph.nodeById(dir > 0 ? edge.b : edge.a), goal);
      if (!chain) return false;
      let len = Math.hypot(chain[0].x - pt.x, chain[0].y - pt.y);
      for (let i = 1; i < chain.length; i++) len += Math.hypot(chain[i].x - chain[i - 1].x, chain[i].y - chain[i - 1].y);
      return len < d * 1.4 + 120;
    };
    let v = P.trySpawnCar(game, 'police', P.tier, near, accept, { minD: 250, maxD: 420, margin: 20, attempts: 150 });
    if (!v) v = P.trySpawnCar(game, 'police', P.tier, near, accept, { minD: 250, maxD: 900, margin: 20, attempts: 150 });
    if (v) this.adopt(game, v, true);
    return !!v;
  }

  /** The squad car has stalled (~0 for more than 1.2 s without having arrived): away with it, and another is spawned. */
  respawn(game) {
    const P = game.police;
    const v = this.car;
    this.car = null;
    this.pending = true;
    this.retries++;
    const i = P.cars.indexOf(v);
    if (i >= 0) P.cars.splice(i, 1);
    P.dropVehicle(v, game, false);
  }

  // --- exits ------------------------------------------------------------------
  /** `ESC`, or anything going wrong: it closes at once, in the usual way. */
  skip(game) {
    this.finish(game, 'esc');
  }

  /** Puts back what the sequence touched, without closing anything. */
  release(game) {
    if (this.car) {
      this.car.escort = null;
      // If anyone still wants it, the police drive it like any squad car.
      this.car.handbrake = false;
    }
    if (this.active) game.camera.releaseZoom();
    if (this.cop) this.cop.escort = false;
    this.active = false;
    this.hidden = false;
    this.car = null;
    this.cop = null;
  }

  /** The player died while cuffed: death takes over, not the arrest. */
  abort(game) {
    this.release(game);
  }

  /** **The only exit**: the fade is already at its maximum and we go to the cell. */
  finish(game, why = 'fine') {
    if (!this.active) return;
    this.why = why;   // how it ended: for tests, not for the game
    this.release(game);
    this.fade = 1;
    game.bustPlayer();
  }

  // --- loop -------------------------------------------------------------------
  /** At the end of the frame, after the physics has integrated the car. It always runs: the fade decays by itself. */
  update(dt, game) {
    if (!this.active) {
      this.fade = Math.max(0, this.fade - dt / FADE_IN);
      return;
    }
    const pl = game.player;
    if (pl.dying) return this.abort(game);
    if (game.indoors || !game.started) return this.abort(game);

    this.t += dt;
    this.total += dt;
    if (this.total > TIMEOUT) return this.finish(game, 'timeout');

    const cop = this.cop;
    const car = this.car;
    // Anomalies: the officer fell before getting in, or the squad car is gone.
    if (!this.copIn && (cop.dead || cop.gone)) return this.finish(game, cop.dead ? 'agenteMorto' : 'agenteSparito');
    if (car && (car.dead || !game.vehicles.includes(car))) return this.finish(game, car.dead ? 'volanteDistrutta' : 'volanteSparita');
    if (this.mode === 'car' && this.phase !== 'board' && this.phase !== 'drive' && this.phase !== 'fade') this.manageCar(game, dt);

    const cam = game.camera;
    switch (this.phase) {
      case 'cuff':
        cam.setZoomTarget(ZOOM_SCENE);
        this.freeze(pl);
        if (this.t >= CUFF_T) this.go(this.mode === 'car' ? 'wait' : 'short');
        break;

      case 'short':
        // No reachable squad car: just the cuffs, then the fade.
        this.freeze(pl);
        if (this.t >= 0.7) this.go('fade');
        break;

      case 'wait':
        if (this.mode === 'short') { this.freeze(pl); this.go('short'); break; }
        // We already head for the pick-up spot: the squad car gets there by itself and
        // when it stops the walk is almost done (it's half the duration).
        if (!this.pre) this.planPre(pl);
        this.walkPlayer(dt, game);
        if (car && car.escort.state === 'hold') {
          this.planDoors(car, pl);
          this.go('walk');
        } else if (this.total > WAIT_CAR) {
          // It hasn't arrived: if it's close it stops there, otherwise we don't wait any longer.
          if (car && dist(car.x, car.y, pl.x, pl.y) < 420) {
            // Triggered by timeout and not by arrival: for tests.
            this.forced = { d: Math.round(dist(car.x, car.y, car.escort.x, car.escort.y)), minD: Math.round(car.escort.minD), v: Math.round(car.speed), st: car.escort.state, jam: car.copAi.jamT };
            car.escort.state = 'hold';
          }
          else this.go('fade');
        }
        break;

      case 'walk': {
        this._walkT += dt;
        this.walkPlayer(dt, game);
        const atFront = dist(cop.x, cop.y, this.front.x, this.front.y) < 14 || dist(cop.x, cop.y, car.x, car.y) < 50;
        const atRear = dist(pl.x, pl.y, this.rear.x, this.rear.y) < 14 || dist(pl.x, pl.y, car.x, car.y) < 50;
        if (atFront && atRear) this.go('board');
        else if (this._walkT > WALK_MAX) this.go('fade');   // hitch: no teleports
        break;
      }

      case 'board':
        // The player slips through the door and disappears; then the officer gets in.
        this.freeze(pl);
        if (this.t >= 0.25 && !this.hidden) {
          this.hidden = true;
          game.audio?.carDoor(car.x, car.y);
        }
        if (this.t >= 0.6 && !this.copIn) {
          this.copIn = true;
          game.police.boardCop(cop, car, game);
          game.audio?.carDoor(car.x, car.y);
        }
        if (this.t >= BOARD_T) {
          car.copAi.edge = null;
          car.copAi.recoverT = 0;
          car.escort.state = 'leave';
          cam.holdZoom(ZOOM_DRIVE, DRIVE_T + 1.2);
          this.go('drive');
        }
        break;

      case 'drive':
        this.ride(car, pl);
        if (this.t >= DRIVE_T) this.go('fade');
        break;

      case 'fade':
        if (this.hidden) this.ride(car, pl);
        else this.freeze(pl);
        this.fade = clamp(this.fade + dt / FADE_T, 0, 1);
        if (this.fade >= 1) this.finish(game, 'dissolvenza');
        break;
      default:
        break;
    }
  }

  /**
   * The squad car before it leaves: deferred spawn (the zoom must already be tight, or
   * `trySpawnCar` would spawn it too far away to stay out of sight) and
   * recovery if it stalls.
   */
  manageCar(game, dt) {
    if (this.pending) {
      if (this.total < 0.3) return;
      if (this.spawnCar(game)) return;
      if (this.total > SPAWN_GIVEUP) { this.pending = false; this.mode = 'short'; }
      return;
    }
    const car = this.car;
    if (!car || !car.escort || car.escort.state !== 'approach') { this._stuckT = 0; return; }
    this._stuckT = Math.abs(car.speed) < 8 ? this._stuckT + dt : 0;
    if (this._stuckT > 1.2 && this.retries < 3 && this.total < WAIT_CAR - 0.8) this.respawn(game);
  }

  go(phase) {
    this.phase = phase;
    this.t = 0;
  }

  freeze(pl) {
    pl.vx = 0;
    pl.vy = 0;
  }

  /** Inside the squad car the player is where the car is: the camera follows it by itself. */
  ride(car, pl) {
    pl.x = car.x;
    pl.y = car.y;
    pl.vx = car.vx;
    pl.vy = car.vy;
  }

  /**
   * The doors, on the side the player is already on: crossing the road or
   * walking round the car is a scene nobody needs and a source of getting stuck.
   * The officer goes to the front one, the player to the rear one.
   */
  planPre(pl) {
    const k = this.kerb;
    const d = Math.hypot(pl.x - k.x, pl.y - k.y) || 1;
    // On the pavement, one step from the lane: not in the middle of the road.
    const m = Math.min(d, 46);
    this.pre = { x: k.x + ((pl.x - k.x) / d) * m, y: k.y + ((pl.y - k.y) / d) * m };
    this.front = this.pre;
    this.rear = this.pre;
  }

  planDoors(car, pl) {
    const spec = VEHICLE_TYPES[car.kind];
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const side = (pl.x - car.x) * -sin + (pl.y - car.y) * cos >= 0 ? 1 : -1;
    const off = spec.wid * 0.5 + 12;
    const at = (along) => ({
      x: car.x + cos * along - sin * off * side,
      y: car.y + sin * along + cos * off * side,
    });
    this.front = at(spec.len * 0.16);
    this.rear = at(-spec.len * 0.1);
  }

  /** The player follows the officer, who is in front; the last stretch is their door. */
  walkPlayer(dt, game) {
    const pl = game.player;
    const cop = this.cop;
    let tx;
    let ty;
    if (dist(cop.x, cop.y, this.front.x, this.front.y) < 42) {
      tx = this.rear.x;
      ty = this.rear.y;
    } else {
      tx = cop.x - Math.cos(cop.angle) * 17;
      ty = cop.y - Math.sin(cop.angle) * 17;
    }
    // Other bodywork is skirted as any passer-by does (`deflectAroundCars`);
    // the squad car's isn't, because that's where we're going.
    if (dist(pl.x, pl.y, this.rear.x, this.rear.y) > 60) {
      const cars = game.vehicleGrid.queryCircle(pl.x, pl.y, 90).filter((v) => v !== this.car);
      if (cars.length) {
        const g = game.pedSystem.deflectAroundCars(pl, tx, ty, cars);
        if (g) { tx = g.x; ty = g.y; }
      }
    }
    const dx = tx - pl.x;
    const dy = ty - pl.y;
    const d = Math.hypot(dx, dy);
    const sp = d > 3 ? Math.min(WALK * 1.1, d * 4) : 0;
    pl.vx = damp(pl.vx, d > 0.1 ? (dx / d) * sp : 0, 0.06, dt);
    pl.vy = damp(pl.vy, d > 0.1 ? (dy / d) * sp : 0, 0.06, dt);
    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;
    const v = Math.hypot(pl.vx, pl.vy);
    if (v > 6) {
      pl.angle = approachAngle(pl.angle, Math.atan2(pl.vy, pl.vx), 9 * dt);
      pl.animT += v * dt * 0.16;
    }
    // The same walls and bodywork as when walking alone.
    pl.resolveCollisions(game, dt);
  }

  /**
   * The order `police.copBehavior` gives an officer while the scene lasts.
   * The escorting one stands still beside the player until the squad car is
   * there, then goes to the front door and stops to wait for whoever follows; the
   * others just watch, without shooting.
   */
  copOrder(p, game) {
    const pl = game.player;
    if (p !== this.cop || this.copIn) {
      p.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
      return { x: p.x, y: p.y, speed: 0 };
    }
    if (this.phase === 'walk' || (this.phase === 'wait' && this.pre)) {
      // If the player has fallen behind (a corner, a lamp post) they wait for them.
      const lag = dist(p.x, p.y, pl.x, pl.y);
      const atDoor = dist(p.x, p.y, this.front.x, this.front.y) < 42;
      // Skirting bodywork is fine until you are close to the squad car: there you
      // walk *into* a piece of bodywork, which is the door (see `pedestrians.js`).
      p.escort = dist(p.x, p.y, this.front.x, this.front.y) < 70;
      return { x: this.front.x, y: this.front.y, speed: lag > 52 && !atDoor ? 0 : WALK };
    }
    if (this.phase === 'board') return { x: this.front.x, y: this.front.y, speed: 0 };
    if (this.phase === 'cuff' || this.phase === 'short') {
      // It stands beside the player and looks at them.
      const gx = pl.x + Math.cos(this.copA) * 26;
      const gy = pl.y + Math.sin(this.copA) * 26;
      if (dist(p.x, p.y, gx, gy) > 4) return { x: gx, y: gy, speed: 40 };
      p.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
    }
    return { x: p.x, y: p.y, speed: 0 };
  }

  // --- drawing ----------------------------------------------------------------
  /** The fade: above the HUD and below the menus. */
  draw(ctx, game) {
    if (this.fade <= 0.001) return;
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${smoothstep(this.fade).toFixed(3)})`;
    ctx.fillRect(0, 0, game.camera.viewW, game.camera.viewH);
    ctx.restore();
  }
}
