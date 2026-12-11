// Encounters (§5.51): what you do with people in the street, and two small events
// that ask for a hand instead of walking past you. Daniel: “there's no interaction with
// the NPCs: random events, being able to interact with them”.
//
// Like `life.js`, **no new entity**: the passer-by is a pedestrian from `game.peds`,
// their line is the speech bubble `scene.drawBubble` already draws (`talkT`) plus a
// line in the HUD, the broken-down car is a parked car. The key is `F` on foot (the
// same one the touch controls send with the action button) and `G` to rob,
// only with a firearm in hand.
import { Rng } from '../core/rng.js';
import { createVehicle } from './vehicle.js';
import { createPed } from './pedestrians.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { WEAPONS } from './weapons.js';
import { lanePoint } from '../world/roadgraph.js';
import { won } from './shops.js';
import { dist } from '../core/math.js';

export const ENCOUNTER = {
  on: true,
  reach: 46,            // px: how close you have to be to talk to someone
  every: [40, 80],      // s between one event and the next
  snatchLife: 55,       // s before the snatcher gets away with it
  breakdownLife: 100,
  fixTime: 2.4,         // s of hands under the bonnet
  robHeat: 12,          // wanted heat for robbing a passer-by: one star
  reward: { snatch: 20000, breakdown: 12000, photo: 3000 },
};

// The lines. A few per type, said one at a time: whoever talks to the same
// passer-by three times hears three different lines, then they have things to do.
const LINES = {
  civil: [
    'Nice day, huh? For Seoul, I mean.',
    'The 7016 bus came by packed again this morning.',
    'A 편의점 every hundred metres and I\'m still always out of milk.',
    'My mother says this was all rice paddies once. My mother says a lot of things.',
  ],
  office: [
    'Sorry, I have a call in two minutes.',
    'Tonight\'s 회식 will run till three, I can feel it.',
    'The boss said “let\'s keep it quick”. Two hours ago.',
    'If you see a café that\'s open, don\'t tell anyone: it\'s mine.',
  ],
  student: [
    'Exams in a week. I\'m totally fine. Totally.',
    'The 떡볶이 round the back is the best in the neighbourhood, trust me.',
    'Have you seen that group\'s new video? No? Shame.',
    'Can you lend me a thousand won? Kidding. Sort of.',
  ],
  tourist: [
    'Excuse me, is this the way to the subway? 지하철?',
    'Seoul is huge! I\'ve got lost three times and it\'s only noon.',
  ],
  worker: [
    'Careful, all sorts of things fall from up there.',
    'Night shift. Third in a row.',
    'We\'ll finish this site by Christmas. Don\'t ask me which one.',
  ],
  gangster: [
    'Keep moving, this block is ours.',
    'What are you looking at? 뭘 봐?',
  ],
};
const NIGHT = ['Out at this hour? Go home, kid.', 'I don\'t like this street at night.'];
const RAIN = ['No umbrella? Brave.', 'Three days of rain. The Han must be happy.'];
const BUSY = 'I\'m busy, sorry.';
const SCARED = 'Leave me alone! I\'m calling the police!';

/** Who can be stopped in the street: not someone with a role, a name or a gun pointed at them. */
function free(p) {
  return p && !p.dead && !p.gone && !p.cop && !p.hostile && !p.actor && !p.role && !p.turf
    && !p.dealer && !p.escort && p.state !== 'errand' && p.state !== 'post' && !(p.panic > 0) && !p.encounter;
}

function outsideView(game, x, y, margin = 60) {
  const b = game.camera.bounds(margin);
  return x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h;
}

export class EncounterSystem {
  constructor(city, rng = new Rng(20261211)) {
    this.city = city;
    this.rng = rng;
    this.actions = [];          // within reach, rebuilt every frame for the HUD
    this.event = null;
    this.eventT = rng.range(20, 35);
  }

  clear(game) {
    if (this.event) this.endEvent(game, true);
    this.event = null;
    this.actions.length = 0;
  }

  update(dt, game) {
    this.actions.length = 0;
    if (!ENCOUNTER.on || game.indoors) return;
    const pl = game.player;
    if (this.event) this.updateEvent(dt, game);
    else this.maybeStart(dt, game);
    if (!pl.onFoot || pl.dying) return;
    // A nearby mission point or yard wins: the key is the same.
    if (game.missions?.actions.length || game.turfs?.actions.length) return;

    const ev = this.event;
    if (ev) {
      for (const a of this.eventActions(ev, game)) this.actions.push(a);
    }
    if (!this.actions.length) {
      const p = this.nearestPed(game);
      if (p) {
        this.actions.push({ key: 'F', text: p.kind === 'tourist' && !p.photo ? 'take a photo for the tourist' : 'talk', run: () => this.talk(p, game) });
        const gun = WEAPONS[pl.weapon];
        if (gun && !gun.melee && !gun.thrown && !p.robbed) {
          this.actions.push({ key: 'G', text: 'rob', run: () => this.rob(p, game) });
        }
      }
    }
    for (const a of this.actions) {
      if (!game.input.wasPressed(`Key${a.key}`) || pl.enterCooldown > 0) continue;
      pl.enterCooldown = 0.35;
      a.run();
      break;
    }
  }

  nearestPed(game) {
    const pl = game.player;
    let best = null, bd = ENCOUNTER.reach;
    for (const p of game.pedGrid.queryCircle(pl.x, pl.y, ENCOUNTER.reach + 10)) {
      if (!free(p)) continue;
      const d = dist(p.x, p.y, pl.x, pl.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** Standing still, turned towards you, with the bubble: in the street, that's what a chat looks like. */
  face(p, game, secs = 2.6) {
    const pl = game.player;
    p.state = 'idle';
    p.idleT = secs;
    p.vx = 0; p.vy = 0;
    p.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
    p.talkT = Math.min(secs, 2.4);
  }

  say(game, who, text, secs = 3.2) {
    game.hud.toast(`${who}: “${text}”`, secs);
  }

  talk(p, game) {
    const rng = this.rng;
    if (game.wanted.level > 0) {
      // Someone with the police on their heels doesn't strike up conversation: people run away.
      p.panic = 4;
      p.fleeFromX = game.player.x; p.fleeFromY = game.player.y;
      this.say(game, 'Passer-by', SCARED, 2.4);
      return;
    }
    p.chatN = (p.chatN || 0) + 1;
    if (p.kind === 'tourist' && !p.photo) {
      p.photo = true;
      this.face(p, game, 3);
      game.player.money += ENCOUNTER.reward.photo;
      this.say(game, 'Tourist', `A photo? Thanks! 감사합니다! Here, have a coffee on me. (+${won(ENCOUNTER.reward.photo)})`);
      return;
    }
    if (p.kind === 'gangster' && rng.chance(0.3)) {
      // A thug you speak to sometimes takes it badly.
      p.hostile = true;
      p.state = 'hostile';
      this.say(game, 'Thug', 'What are you looking at? 뭘 봐? I\'ll show you.', 2.6);
      return;
    }
    this.face(p, game);
    if (p.chatN > 3) { this.say(game, 'Passer-by', BUSY, 2); p.idleT = 0.6; return; }
    const pool = (LINES[p.kind] || LINES.civil).slice();
    if (game.isNight) pool.push(...NIGHT);
    if (game.dayCycle.rain > 0.3) pool.push(...RAIN);
    // A news event under way nearby: people talk about it.
    const near = (game.life?.events || []).find((e) => dist(e.x, e.y, p.x, p.y) < 1400);
    if (near && rng.chance(0.6)) pool.length = 0, pool.push(near.kind === 'rob' ? `Did you hear? Someone's robbing a shop, off to the ${this.compass(p, near)}.` : `Gunshots, off to the ${this.compass(p, near)}. The gangs again.`);
    const who = { office: 'Office worker', student: 'Student', tourist: 'Tourist', worker: 'Worker', gangster: 'Thug' }[p.kind] || 'Passer-by';
    this.say(game, who, rng.pick(pool));
  }

  compass(from, to) {
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const names = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }

  rob(p, game) {
    const rng = this.rng;
    const pl = game.player;
    p.robbed = true;
    if (p.kind === 'gangster' || p.kind === 'worker' && rng.chance(0.3)) {
      p.hostile = true;
      p.state = 'hostile';
      this.say(game, p.kind === 'gangster' ? 'Thug' : 'Worker', 'Me? You picked the wrong guy.', 2.4);
      return;
    }
    const range = { office: [20000, 60000], tourist: [15000, 45000], student: [2000, 8000] }[p.kind] || [5000, 20000];
    const amt = Math.round(rng.range(range[0], range[1]) / 1000) * 1000;
    pl.money += amt;
    p.panic = 6;
    p.fleeFromX = pl.x; p.fleeFromY = pl.y;
    game.audio?.pickup?.('ammo');
    game.hud.toast(`Robbery: +${won(amt)}`, 2);
    // The victim calls 112 as soon as they turn the corner.
    game.wanted.add(ENCOUNTER.robHeat, game);
  }

  // --- events --------------------------------------------------------------

  maybeStart(dt, game) {
    this.eventT -= dt;
    if (this.eventT > 0) return;
    this.eventT = this.rng.range(ENCOUNTER.every[0], ENCOUNTER.every[1]);
    if (game.wanted.level > 0 || game.tail?.active || !game.player.onFoot && this.rng.chance(0.5)) return;
    if (this.rng.chance(0.55)) this.startSnatch(game);
    else this.startBreakdown(game);
  }

  /**
   * 소매치기. A snatcher grabs a passer-by's bag **in view** (the event
   * must happen in front of the player, or it doesn't exist) and runs. Hitting him, or
   * stopping him, makes him drop it: whoever brings the bag back to the victim gets the reward.
   */
  startSnatch(game) {
    const pl = game.player;
    let victim = null;
    for (const p of game.peds) {
      if (!free(p) || p.kind === 'gangster') continue;
      const d = dist(p.x, p.y, pl.x, pl.y);
      if (d < 220 || d > 560 || outsideView(game, p.x, p.y, -40)) continue;
      victim = p;
      break;
    }
    if (!victim) return null;
    const a = this.rng.range(0, Math.PI * 2);
    const thief = createPed(this.rng.chance(0.5) ? 'student' : 'civil', victim.x + Math.cos(a) * 16, victim.y + Math.sin(a) * 16, this.rng);
    thief.armed = false;
    thief.encounter = 'thief';
    thief.panic = ENCOUNTER.snatchLife;
    thief.fleeFromX = victim.x; thief.fleeFromY = victim.y;
    thief.baseSpeed *= 0.82;   // slow enough to be caught on foot
    game.peds.push(thief);
    victim.encounter = 'victim';
    victim.state = 'idle';
    victim.idleT = ENCOUNTER.snatchLife + 30;
    victim.talkT = 3;
    victim.vx = 0; victim.vy = 0;
    this.event = { kind: 'snatch', x: victim.x, y: victim.y, victim, thief, t: 0, bag: false, life: ENCOUNTER.snatchLife };
    this.say(game, 'Passer-by', 'Stop, thief! 도둑이야! Someone took my bag!', 3.4);
    return this.event;
  }

  /**
   * 고장. A car stopped in a bay with a smoking bonnet and the driver beside it.
   * Lend a hand and it starts again, and the driver says thanks with their wallet.
   */
  startBreakdown(game) {
    const pl = game.player;
    const ok = (x, y) => { const d = dist(x, y, pl.x, pl.y); return d > 260 && d < 1100; };
    const spots = (game.traffic?.parkingSpots || []).filter((q) => !q.taken && ok(q.x, q.y));
    // The bays along the streets are few (about a hundred in the whole of Korea): the
    // car parks of composite blocks (§5.47), with their tarmac yard, count too.
    for (const b of this.city.blocks) {
      const c = b.use === 'parking' && b.courtyard;
      if (c && c.w > 120 && c.h > 80 && ok(c.x + c.w / 2, c.y + c.h / 2)) {
        spots.push({ x: c.x + c.w / 2, y: c.y + c.h / 2, angle: c.w > c.h ? 0 : Math.PI / 2, lot: true });
      }
    }
    // Otherwise beside an arterial road, in the outer lane and away from junctions,
    // with the hazard lights on: whoever comes up behind swerves round it (`traffic.laneLogic`).
    if (!spots.length) {
      const edges = this.city.graph.edgesNear(pl.x, pl.y, 900).filter((e) => e.arterial && !e.curve && e.len > 420);
      const e = edges.length ? this.rng.pick(edges) : null;
      if (e) {
        const dir = this.rng.chance(0.5) ? 1 : -1;
        const q = lanePoint(e, dir, 1, e.len * this.rng.range(0.35, 0.6), {});
        if (ok(q.x, q.y) && !game.vehicles.some((v) => dist(v.x, v.y, q.x, q.y) < 120)) spots.push({ x: q.x, y: q.y, angle: q.angle, lot: true, lane: true });
      }
    }
    if (!spots.length) return null;
    const spot = this.rng.pick(spots);
    const car = createVehicle(this.rng.pick(['hatch', 'sedan', 'van']), spot.x, spot.y, spot.angle, this.rng.int(0, 9));
    car.driver = null;
    car.handbrake = true;
    car.protect = true;
    car.broken = true;
    car.hazard = !!spot.lane;
    if (!spot.lot) { car.spot = spot; spot.taken = true; }
    game.vehicles.push(car);
    const spec = VEHICLE_TYPES[car.kind];
    const cos = Math.cos(car.angle), sin = Math.sin(car.angle);
    // The driver stands on the pavement side, where the open bonnet is and not the traffic.
    const sx = -sin * (spec.wid * 0.5 + 16), sy = cos * (spec.wid * 0.5 + 16);
    const side = game.city.isOnRoad?.(car.x + sx, car.y + sy) ? -1 : 1;
    const driver = createPed('civil', car.x + sx * side + cos * spec.len * 0.3, car.y + sy * side + sin * spec.len * 0.3, this.rng);
    driver.encounter = 'driver';
    driver.state = 'idle';
    driver.idleT = ENCOUNTER.breakdownLife + 30;
    driver.armed = false;
    game.peds.push(driver);
    this.event = { kind: 'breakdown', x: car.x, y: car.y, car, driver, t: 0, fix: 0, smokeT: 0, life: ENCOUNTER.breakdownLife };
    return this.event;
  }

  updateEvent(dt, game) {
    const ev = this.event;
    ev.t += dt;
    const pl = game.player;
    if (ev.t > ev.life || dist(ev.x, ev.y, pl.x, pl.y) > 2200) { this.endEvent(game, false); return; }
    if (ev.kind === 'snatch') {
      const { victim, thief } = ev;
      if (!victim || victim.dead || victim.gone) { this.endEvent(game, false); return; }
      victim.idleT = Math.max(victim.idleT, 1);
      if (!ev.bag && (thief.dead || thief.gone || thief.hp < thief.maxHp || dist(thief.x, thief.y, pl.x, pl.y) < 22)) {
        // Hit or caught: he lets go of the bag and runs off empty-handed.
        ev.bag = true;
        if (!thief.dead) { thief.panic = 8; thief.fleeFromX = pl.x; thief.fleeFromY = pl.y; }
        thief.encounter = null;
        game.hud.toast('You got the bag back: return it to its owner', 3);
      }
      if (ev.bag) victim.talkT = Math.max(victim.talkT, 0.6);
      else if (dist(thief.x, thief.y, pl.x, pl.y) > 1500) {
        game.hud.toast('The bag snatcher vanished into the crowd', 2.4);
        this.endEvent(game, false);
      }
    } else if (ev.kind === 'breakdown') {
      const { car, driver } = ev;
      if (car.dead || !game.vehicles.includes(car) || driver.dead || driver.gone || car.driver === 'player') {
        this.endEvent(game, false);
        return;
      }
      driver.idleT = Math.max(driver.idleT, 1);
      ev.smokeT -= dt;
      if (ev.smokeT <= 0) {
        ev.smokeT = 0.35;
        const spec = VEHICLE_TYPES[car.kind];
        game.fx?.addSmoke(car.x + Math.cos(car.angle) * spec.len * 0.38, car.y + Math.sin(car.angle) * spec.len * 0.38, 1, 0.6);
      }
      if (ev.t < 1.5 || ev.fix > 0) driver.talkT = Math.max(driver.talkT, 0.5);
      // You lend a hand by staying there: walking away interrupts it and the work starts again from scratch.
      if (ev.fix > 0) {
        if (!pl.onFoot || dist(pl.x, pl.y, car.x, car.y) > 90) { ev.fix = 0; return; }
        ev.fix += dt;
        if (ev.fix >= ENCOUNTER.fixTime) this.fixed(game);
      }
      if (!ev.told && dist(pl.x, pl.y, car.x, car.y) < 260) {
        ev.told = true;
        this.say(game, 'Driver', 'It died on me in the middle of the road. Can you give me a hand?', 3.2);
      }
    }
  }

  eventActions(ev, game) {
    const pl = game.player;
    if (ev.kind === 'snatch' && ev.bag && dist(pl.x, pl.y, ev.victim.x, ev.victim.y) < ENCOUNTER.reach + 10) {
      return [{ key: 'F', text: 'return the bag', run: () => this.returnBag(game) }];
    }
    if (ev.kind === 'breakdown' && ev.fix === 0 && dist(pl.x, pl.y, ev.car.x, ev.car.y) < 80) {
      return [{ key: 'F', text: 'help with the engine', run: () => { ev.fix = 0.01; this.face(ev.driver, game, 3); } }];
    }
    if (ev.kind === 'breakdown' && ev.fix > 0) {
      return [{ key: 'F', text: `working… ${Math.round((ev.fix / ENCOUNTER.fixTime) * 100)}%`, run: () => {} }];
    }
    return [];
  }

  returnBag(game) {
    const ev = this.event;
    this.face(ev.victim, game, 3);
    game.player.money += ENCOUNTER.reward.snatch;
    this.say(game, 'Passer-by', `My bag! 고맙습니다, really. Take this. (+${won(ENCOUNTER.reward.snatch)})`, 3.4);
    game.stats && (game.stats.goodDeeds = (game.stats.goodDeeds || 0) + 1);
    this.endEvent(game, false);
  }

  fixed(game) {
    const ev = this.event;
    const { car, driver } = ev;
    game.player.money += ENCOUNTER.reward.breakdown;
    this.say(game, 'Driver', `It starts! You're a wizard. Here, take this at least. (+${won(ENCOUNTER.reward.breakdown)})`, 3.2);
    game.stats && (game.stats.goodDeeds = (game.stats.goodDeeds || 0) + 1);
    // The driver gets in and leaves: a parked car that becomes traffic again.
    driver.gone = true;
    car.broken = false;
    car.hazard = false;
    car.protect = false;
    if (car.spot) { car.spot.taken = false; car.spot = null; }
    if (game.traffic?.adopt) game.traffic.adopt(car, game);
    this.event = null;
  }

  endEvent(game, hard) {
    const ev = this.event;
    if (!ev) return;
    this.event = null;
    if (ev.kind === 'snatch') {
      if (ev.victim && !ev.victim.dead) { ev.victim.encounter = null; ev.victim.idleT = 0.5; }
      if (ev.thief) { ev.thief.encounter = null; if (hard) ev.thief.gone = true; }
    } else if (ev.kind === 'breakdown') {
      if (ev.driver) { ev.driver.encounter = null; ev.driver.idleT = 0.5; if (hard) ev.driver.gone = true; }
      if (ev.car) {
        ev.car.protect = false;
        ev.car.broken = false;
        ev.car.hazard = false;
      }
    }
  }
}
