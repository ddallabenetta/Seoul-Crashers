// Incontri (§5.51): quello che si fa con la gente per strada, e due fatti piccoli
// che chiedono una mano invece di passarti accanto. Daniel: «mancano interazioni con
// gli NPC: eventi casuali, poterci interagire».
//
// Come `life.js`, **nessuna entità nuova**: il passante è un pedone di `game.peds`,
// la sua battuta è la nuvoletta che `scene.drawBubble` disegna già (`talkT`) più una
// riga nell'HUD, l'auto in panne è un'auto in sosta. Il tasto è `F` a piedi (lo
// stesso che i controlli touch mandano col bottone d'azione) e `G` per rapinare,
// solo con un'arma da fuoco in mano.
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
  reach: 46,            // px: da quanto vicino si parla con qualcuno
  every: [40, 80],      // s fra un fatto e il successivo
  snatchLife: 55,       // s prima che lo scippatore la faccia franca
  breakdownLife: 100,
  fixTime: 2.4,         // s di mani nel cofano
  robHeat: 12,          // calore del ricercato per una rapina a un passante: una stella
  reward: { snatch: 20000, breakdown: 12000, photo: 3000 },
};

// Le battute. Poche per tipo e dette una alla volta: chi parla con lo stesso
// passante tre volte sente tre righe diverse, poi lui ha da fare.
const LINES = {
  civil: [
    'Bella giornata, eh? Per Seoul, intendo.',
    'Il 7016 è passato pieno anche stamattina.',
    'Un 편의점 ogni cento metri e io sono sempre senza latte.',
    'Mia madre dice che una volta qui erano tutte risaie. Mia madre dice tante cose.',
  ],
  office: [
    'Scusa, ho una call fra due minuti.',
    'Il 회식 di stasera finisce alle tre, me lo sento.',
    'Il capo ha detto «facciamo veloce». Due ore fa.',
    'Se vedi un caffè aperto, non dirlo a nessuno: è mio.',
  ],
  student: [
    'Esami fra una settimana. Sto benissimo. Benissimo.',
    'Il 떡볶이 qui dietro è il migliore del quartiere, fidati.',
    'Hai visto il nuovo video di quel gruppo? No? Peccato.',
    'Mi presti mille won? Scherzo. Più o meno.',
  ],
  tourist: [
    'Scusi, è questa la strada per la metro? 지하철?',
    'Seoul è enorme! Mi sono perso tre volte, ed è solo mezzogiorno.',
  ],
  worker: [
    'Attento, qui sopra cade di tutto.',
    'Turno di notte. Il terzo di fila.',
    'Questo cantiere lo finiamo per Natale. Non chiedermi quale.',
  ],
  gangster: [
    'Gira al largo, questo isolato è nostro.',
    'Che guardi? 뭘 봐?',
  ],
};
const NIGHT = ['A quest\'ora in giro? Torna a casa, ragazzo.', 'Di notte questa strada non mi piace.'];
const RAIN = ['Senza ombrello? Coraggioso.', 'Piove da tre giorni. Il Han sarà contento.'];
const BUSY = 'Ho da fare, scusa.';
const SCARED = 'Lasciami stare! Chiamo la polizia!';

/** Chi si può fermare per strada: non chi ha un ruolo, un nome o un'arma puntata. */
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
    this.actions = [];          // a portata, ricostruiti ogni frame per l'HUD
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
    // Un punto della missione o un cortile vicino vincono: il tasto è lo stesso.
    if (game.missions?.actions.length || game.turfs?.actions.length) return;

    const ev = this.event;
    if (ev) {
      for (const a of this.eventActions(ev, game)) this.actions.push(a);
    }
    if (!this.actions.length) {
      const p = this.nearestPed(game);
      if (p) {
        this.actions.push({ key: 'F', text: p.kind === 'tourist' && !p.photo ? 'fai una foto al turista' : 'parla', run: () => this.talk(p, game) });
        const gun = WEAPONS[pl.weapon];
        if (gun && !gun.melee && !gun.thrown && !p.robbed) {
          this.actions.push({ key: 'G', text: 'rapina', run: () => this.rob(p, game) });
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

  /** Fermo, girato verso di te, con la nuvoletta: per strada è così che si vede una chiacchierata. */
  face(p, game, secs = 2.6) {
    const pl = game.player;
    p.state = 'idle';
    p.idleT = secs;
    p.vx = 0; p.vy = 0;
    p.angle = Math.atan2(pl.y - p.y, pl.x - p.x);
    p.talkT = Math.min(secs, 2.4);
  }

  say(game, who, text, secs = 3.2) {
    game.hud.toast(`${who}: «${text}»`, secs);
  }

  talk(p, game) {
    const rng = this.rng;
    if (game.wanted.level > 0) {
      // Chi ha la polizia alle calcagna non attacca bottone: la gente scappa.
      p.panic = 4;
      p.fleeFromX = game.player.x; p.fleeFromY = game.player.y;
      this.say(game, 'Passante', SCARED, 2.4);
      return;
    }
    p.chatN = (p.chatN || 0) + 1;
    if (p.kind === 'tourist' && !p.photo) {
      p.photo = true;
      this.face(p, game, 3);
      game.player.money += ENCOUNTER.reward.photo;
      this.say(game, 'Turista', `Una foto? Grazie! 감사합니다! Tieni, per il caffè. (+${won(ENCOUNTER.reward.photo)})`);
      return;
    }
    if (p.kind === 'gangster' && rng.chance(0.3)) {
      // Un teppista a cui si rivolge la parola a volte la prende male.
      p.hostile = true;
      p.state = 'hostile';
      this.say(game, 'Teppista', 'Che guardi? 뭘 봐? Adesso vedi.', 2.6);
      return;
    }
    this.face(p, game);
    if (p.chatN > 3) { this.say(game, 'Passante', BUSY, 2); p.idleT = 0.6; return; }
    const pool = (LINES[p.kind] || LINES.civil).slice();
    if (game.isNight) pool.push(...NIGHT);
    if (game.dayCycle.rain > 0.3) pool.push(...RAIN);
    // Un fatto di cronaca in corso qui vicino: la gente ne parla.
    const near = (game.life?.events || []).find((e) => dist(e.x, e.y, p.x, p.y) < 1400);
    if (near && rng.chance(0.6)) pool.length = 0, pool.push(near.kind === 'rob' ? `Hai sentito? Stanno rapinando un negozio, verso ${this.compass(p, near)}.` : `Spari, verso ${this.compass(p, near)}. Le bande, di nuovo.`);
    const who = { office: 'Impiegato', student: 'Studente', tourist: 'Turista', worker: 'Operaio', gangster: 'Teppista' }[p.kind] || 'Passante';
    this.say(game, who, rng.pick(pool));
  }

  compass(from, to) {
    const a = Math.atan2(to.y - from.y, to.x - from.x);
    const names = ['est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest', 'nord', 'nord-est'];
    return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  }

  rob(p, game) {
    const rng = this.rng;
    const pl = game.player;
    p.robbed = true;
    if (p.kind === 'gangster' || p.kind === 'worker' && rng.chance(0.3)) {
      p.hostile = true;
      p.state = 'hostile';
      this.say(game, p.kind === 'gangster' ? 'Teppista' : 'Operaio', 'A me? Hai sbagliato persona.', 2.4);
      return;
    }
    const range = { office: [20000, 60000], tourist: [15000, 45000], student: [2000, 8000] }[p.kind] || [5000, 20000];
    const amt = Math.round(rng.range(range[0], range[1]) / 1000) * 1000;
    pl.money += amt;
    p.panic = 6;
    p.fleeFromX = pl.x; p.fleeFromY = pl.y;
    game.audio?.pickup?.('ammo');
    game.hud.toast(`Rapina: +${won(amt)}`, 2);
    // La vittima chiama il 112 appena gira l'angolo.
    game.wanted.add(ENCOUNTER.robHeat, game);
  }

  // --- fatti ----------------------------------------------------------------

  maybeStart(dt, game) {
    this.eventT -= dt;
    if (this.eventT > 0) return;
    this.eventT = this.rng.range(ENCOUNTER.every[0], ENCOUNTER.every[1]);
    if (game.wanted.level > 0 || game.tail?.active || !game.player.onFoot && this.rng.chance(0.5)) return;
    if (this.rng.chance(0.55)) this.startSnatch(game);
    else this.startBreakdown(game);
  }

  /**
   * 소매치기. Uno scippatore strappa la borsa a un passante **in vista** (il fatto
   * deve succedere davanti al giocatore, o non esiste) e scappa. Colpirlo, o
   * fermarlo, gliela fa cadere: chi riporta la borsa alla vittima ha la ricompensa.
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
    thief.baseSpeed *= 0.82;   // abbastanza lento da essere raggiunto di corsa
    game.peds.push(thief);
    victim.encounter = 'victim';
    victim.state = 'idle';
    victim.idleT = ENCOUNTER.snatchLife + 30;
    victim.talkT = 3;
    victim.vx = 0; victim.vy = 0;
    this.event = { kind: 'snatch', x: victim.x, y: victim.y, victim, thief, t: 0, bag: false, life: ENCOUNTER.snatchLife };
    this.say(game, 'Passante', 'Al ladro! 도둑이야! Mi ha preso la borsa!', 3.4);
    return this.event;
  }

  /**
   * 고장. Un'auto ferma in uno stallo col cofano che fuma e il guidatore accanto.
   * Una mano e riparte, e il guidatore ringrazia col portafoglio.
   */
  startBreakdown(game) {
    const pl = game.player;
    const ok = (x, y) => { const d = dist(x, y, pl.x, pl.y); return d > 260 && d < 1100; };
    const spots = (game.traffic?.parkingSpots || []).filter((q) => !q.taken && ok(q.x, q.y));
    // Gli stalli lungo le vie sono pochi (un centinaio in tutta la Corea): valgono
    // anche i parcheggi degli isolati composti (§5.47), col cortile asfaltato.
    for (const b of this.city.blocks) {
      const c = b.use === 'parking' && b.courtyard;
      if (c && c.w > 120 && c.h > 80 && ok(c.x + c.w / 2, c.y + c.h / 2)) {
        spots.push({ x: c.x + c.w / 2, y: c.y + c.h / 2, angle: c.w > c.h ? 0 : Math.PI / 2, lot: true });
      }
    }
    // Altrimenti a lato di un'arteria, sulla corsia esterna e lontano dagli incroci,
    // con le quattro frecce: chi arriva dietro la scansa (`traffic.laneLogic`).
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
    // Il guidatore sta sul lato del marciapiede, dove c'è il cofano aperto e non il traffico.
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
        // Colpito o raggiunto: molla la borsa e scappa a mani vuote.
        ev.bag = true;
        if (!thief.dead) { thief.panic = 8; thief.fleeFromX = pl.x; thief.fleeFromY = pl.y; }
        thief.encounter = null;
        game.hud.toast('Hai recuperato la borsa: riportala a chi l\'ha persa', 3);
      }
      if (ev.bag) victim.talkT = Math.max(victim.talkT, 0.6);
      else if (dist(thief.x, thief.y, pl.x, pl.y) > 1500) {
        game.hud.toast('Lo scippatore è sparito fra la folla', 2.4);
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
      // La mano si dà restando lì: allontanarsi interrompe e il lavoro riparte da zero.
      if (ev.fix > 0) {
        if (!pl.onFoot || dist(pl.x, pl.y, car.x, car.y) > 90) { ev.fix = 0; return; }
        ev.fix += dt;
        if (ev.fix >= ENCOUNTER.fixTime) this.fixed(game);
      }
      if (!ev.told && dist(pl.x, pl.y, car.x, car.y) < 260) {
        ev.told = true;
        this.say(game, 'Automobilista', 'Mi ha lasciato a piedi in mezzo alla strada. Mi dai una mano?', 3.2);
      }
    }
  }

  eventActions(ev, game) {
    const pl = game.player;
    if (ev.kind === 'snatch' && ev.bag && dist(pl.x, pl.y, ev.victim.x, ev.victim.y) < ENCOUNTER.reach + 10) {
      return [{ key: 'F', text: 'restituisci la borsa', run: () => this.returnBag(game) }];
    }
    if (ev.kind === 'breakdown' && ev.fix === 0 && dist(pl.x, pl.y, ev.car.x, ev.car.y) < 80) {
      return [{ key: 'F', text: 'dai una mano col motore', run: () => { ev.fix = 0.01; this.face(ev.driver, game, 3); } }];
    }
    if (ev.kind === 'breakdown' && ev.fix > 0) {
      return [{ key: 'F', text: `al lavoro… ${Math.round((ev.fix / ENCOUNTER.fixTime) * 100)}%`, run: () => {} }];
    }
    return [];
  }

  returnBag(game) {
    const ev = this.event;
    this.face(ev.victim, game, 3);
    game.player.money += ENCOUNTER.reward.snatch;
    this.say(game, 'Passante', `La mia borsa! 고맙습니다, davvero. Tieni. (+${won(ENCOUNTER.reward.snatch)})`, 3.4);
    game.stats && (game.stats.goodDeeds = (game.stats.goodDeeds || 0) + 1);
    this.endEvent(game, false);
  }

  fixed(game) {
    const ev = this.event;
    const { car, driver } = ev;
    game.player.money += ENCOUNTER.reward.breakdown;
    this.say(game, 'Automobilista', `Riparte! Sei un mago. Prendi, almeno questo. (+${won(ENCOUNTER.reward.breakdown)})`, 3.2);
    game.stats && (game.stats.goodDeeds = (game.stats.goodDeeds || 0) + 1);
    // Il guidatore sale e se ne va: un'auto in sosta che torna traffico.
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
