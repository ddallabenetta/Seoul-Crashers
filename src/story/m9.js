// M9 · “Gyeongbu” — 경부
//
// The script is in `docs/storia/05-atto-3.md`. The motorway from Seoul to the entrance of Busan, **at dawn,
// `05:10`**, with Chun-sik in the passenger seat. It's the mission made of a conversation: the
// phases are three stretches, and in each **what matters is what he says** — the fourth reversal
// (he handed Dong-hyeok over, because Dong-hyeok asked him to) arrives “with no panel, no music,
// with the car doing two hundred”.
//
// What the mission asks of the engine, and what the engine now knows (§5.43):
//
//   · **a passenger who talks while you drive** (`core/passenger.js`). Chun-sik doesn't stop the world:
//     his queue of lines scrolls by itself, stops if you get out of the car and resumes if you get back in. With
//     him on board 까치's radio is silent — that's why call 17 triggers “alone”;
//   · **low fog** (`dayCycle.fogTarget`): a veil that thickens towards the edges, dense at the first
//     service area and gradually thinner until it vanishes halfway (“full sun in the second
//     half”). It isn't weather: it doesn't touch light, traffic or asphalt;
//   · **silence** (`passenger.hush`): for the confession the chase music and the real radio
//     stop. It's what the script asks for, and the only place in the game where it asks for it.
//
// Choices the script doesn't state, which must be declared:
//
//   · **you set off from the first Gyeongbu service area** (`휴게소`, a third of the way along the corridor): the
//     script says “at the Seoul exit”, and the Gyeongbu has no service areas other than the two it has.
//     The blip leads there and you wait for dawn as in M6 and R3;
//   · **“dying takes you back to the last service area”** holds literally: whoever dies (or gets arrested)
//     restarts from the area they passed last, **with a new car and Chun-sik already on board** — the
//     artificial concession the script declares. The same if the car blows up with him still
//     alive: after two seconds the stretch starts again, **and the conversation from the start of the stretch**;
//   · **the convoy is made of four vehicles** (three vans and an escort SUV) that set off ahead of
//     whoever is driving at ~150 px/s. They shoot when you're in range and the SUV tries to ram: nobody calls
//     112 about a private convoy, so **there are no stars on the Gyeongbu** until you reach
//     the roadblock (the phase clears them);
//   · **the roadblock is four stars**, and at the roadblock there are real police (`police.makeRoadblock`): you
//     get through, go round or leave the car. Once at the 서면 square the stars drop — as in M4,
//     it's the next board, and with squad cars on you that scene can't be watched;
//   · **the radio doesn't change station with the kilometres**: the stations are real streams (§5.14) and the game
//     doesn't know which they are. Chun-sik comments on whichever he finds on, once;
//   · **on foot he doesn't talk**: if you leave the car the queue stops, and at the square what's left
//     he says in a dialogue.
import { panelPhase } from '../core/missions.js';
import { createVehicle } from '../entities/vehicle.js';
import { WEAPONS, shoot } from '../entities/weapons.js';
import { findBusan } from './places.js';
import { dist, clamp } from '../core/math.js';
import {
  px, py, wash, vignette, glow, hash,
  block, skyline, sign, car, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/** 05:10. */
const ALBA = 5 + 10 / 60;
const ALBA_DA = ALBA - 0.15;
const ALBA_A = 9;
/** At what distance from the service area the wait for dawn begins. */
const ARRIVO = 420;
/** Where the fog ends: halfway between the two service areas. */
const NEBBIA_FINE = 0.5;
/** From where (x) the convoy begins: it's the second half of the first stretch. */
const CONVOGLIO_X = 9300;
/** How far ahead of the player the convoy spawns, and at what speed it goes. */
const CONVOGLIO_DAVANTI = 950;
const CONVOGLIO_VEL = 150;
/** The convoy has “passed” when the last vehicle is this far behind. */
const SUPERATO = 620;
/** At what distance from the roadblock the wanted level rises to four stars. */
const BLOCCO_RAGGIO = 1500;
/** Arrival at the square. */
const PIAZZALE = 230;
/** How long after the car blows up the stretch starts again. */
const RIPARTE_DOPO = 2.2;

const BOSS = { who: 'Chun-sik' };

function sites(game) {
  if (M9._sites) return M9._sites;
  const c = game.city;
  const ex = c.expressway || null;
  const rest = (c.landmarks || []).filter((l) => l.kind === 'service').sort((a, b) => a.x - b.x);
  M9._sites = {
    ex, A: rest[0] || null, B: rest[1] || rest[0] || null,
    ing: findBusan(game, 'ingresso'), piaz: findBusan(game, 'piazzale'),
  };
  return M9._sites;
}

/** The Gyeongbu's y at abscissa `x`: since §5.49 the road has bends. */
const gy = (s, x) => (s.ex.yAt ? s.ex.yAt(x) : s.ex.y);

const ok = (s) => s.ex && s.A && s.B && s.ing && s.piaz;

/** The time as a clock writes it: panel 4's narrator needs it. */
export function oraDetta(dc) {
  return `${String(Math.floor(dc.hour)).padStart(2, '0')}:${String(dc.minutes).padStart(2, '0')}`;
}
let ORA = '09:40';

// --- the conversation ---------------------------------------------------------------------------

/**
 * The three stretches. **Chun-sik speaks of the absent in the present tense** (`01-personaggi.md`, his tic):
 * “your father says”, never “used to say”. He says it every time, and it's the only clue the player has had
 * up to here, which this stretch turns — with the confession — into something that makes sense.
 */
const NEBBIA = [
  { text: '“Thirty years ago the neighbourhood was two streets and a dog. The dog was in charge, boy.”' },
  { text: '“Your father says the dog had more authority than the mayor, and the mayor knew it.”' },
  { text: '“Once he called it sir. The dog. Out of respect. The dog ate one of his shoes.”' },
  { text: '“The next day the dog brought the shoe back. Just the one. Your father says that\'s how you negotiate: they give you back half and you\'re grateful.”' },
  { text: '“The dog died old, in winter. Three hundred people came to the funeral and half of them didn\'t know whose it was.”' },
];

const CONVOGLIO = [
  { text: '“Here they are. Three vans and one tagging along to feel useful.”' },
  { text: '“As I was saying. The baker in 마포 had a son who knew every price by heart, and nobody ever asked him to do division.”' },
  { text: '“Keep your head down a bit, boy. The windscreen costs less than you do.”' },
  { text: '“Your father says you don\'t shoot a van in the engine. You shoot the driver, and you say sorry.”' },
];

/**
 * **The confession.** The script writes it in six lines to be read only once at two hundred
 * an hour, so **each says one thing and one only**: who handed him over, how much he got, who
 * asked him to, what he bought, why he never defended himself, why he's talking about it now. There's no
 * panel, there's no music: there's the passenger's queue and the silence `hush` imposes on the rest.
 */
const CONFESSIONE = [
  { text: '“I was the one who handed your father over. To them. Twelve years ago.”' },
  { who: 'Jae-min', text: '(no answer)', hold: 2.6 },
  { text: '“Want to know how much they gave me? Nothing. I took nothing, boy, and that\'s the part nobody has believed for twelve years.”' },
  { text: '“He asked me to. In a car park in 김포, at night, with the engine running. He said: hand me over to Hanseong, and they\'ll leave the neighbourhood alone as long as I stay gone. I said no for two hours. Then I said yes.”' },
  { who: 'Jae-min', text: '“And what did people think?”' },
  { text: '“That I sold out my boss. That\'s fine: to defend myself I\'d have had to explain, and explaining it would have broken the deal. That deal kept three thousand people on their feet for twelve years.”' },
  { who: 'Jae-min', text: '“Why are you telling me now?”' },
  { text: '“Because the twelve years ran out on Tuesday. And because you think I\'m a rat, and I held you in my arms.”' },
];

/** What Chun-sik says about a station he finds on. Only once, and on a clean stretch. */
const RADIO = { text: '“I know this one. They played it at the 당구장 when the owner wanted people to go home.”' };

/** The passenger says a queue of lines, from the start: it's the stretch's punishment. */
function parla(ctx, righe) {
  ctx.game.passenger.say(righe.map((r) => ({ who: BOSS.who, ...r })), { front: true });
}

// --- where the player is on the road ------------------------------------------------------------

/** The fog: 0.8 at the first service area, zero halfway along the two flat stretches. */
function nebbia(game) {
  const s = sites(game);
  if (!s.ex) return;
  const pl = game.player;
  // Only on the motorway: whoever is still in Seoul, or in another city, isn't in the paddy-field fog.
  const ey = gy(s, pl.x);
  const sulla = pl.y > ey - 900 && pl.y < ey + 700 && pl.x > s.ex.exit.x - 400;
  if (!sulla || game.indoors) return;
  const a = s.A.x;
  const b = s.A.x + (s.B.x - s.A.x) * NEBBIA_FINE + (s.B.x - s.A.x) * 0.3;
  const k = clamp(1 - (pl.x - a) / Math.max(1, b - a), 0, 1);
  game.dayCycle.fogTarget = 0.82 * k;
}

// --- new car, and the service area you restart from ---------------------------------------------

function rimuovi(game, v) {
  const i = game.vehicles.indexOf(v);
  if (i >= 0) game.vehicles.splice(i, 1);
}

/**
 * “Dying takes you back to the last service area.” **A new car, and he's already on board**: the script's only
 * artificial concession. The area is the last one passed (`state.check`: 0 the first,
 * 1 the second), and the car spawns in the eastbound lane — in Korea you drive on the right, so the south one — a
 * couple of blocks before the car park, with the road clear ahead and behind.
 */
function riparti(ctx, motivo) {
  const game = ctx.game;
  const st = ctx.state;
  const s = sites(game);
  const pl = game.player;
  const stop = st.check ? s.B : s.A;
  const x = stop.x - 330;
  const y = gy(s, x) + 38;
  if (game.indoors && game.shops.active) game.shops.leave(game);
  for (const v of game.vehicles.slice()) {
    if (v.driver === 'player') continue;
    if (dist(v.x, v.y, x, y) < 260) rimuovi(game, v);
  }
  M9._auto = null;
  game.tail.stop();
  game.wanted.reset();
  game.police.standDown(game, true);
  const v = createVehicle('sedan', x, y, 0, 1);
  v.protect = true;
  game.vehicles.push(v);
  if (pl.vehicle && pl.vehicle !== v) pl.exitVehicle(game, true);
  pl.x = x; pl.y = y; pl.vx = 0; pl.vy = 0;
  pl.enterVehicle(v, game);
  game.camera.snapTo(x, y);
  M9._auto = v;
  st.crollo = 0;
  if (motivo) ctx.toast(motivo, 4);
}

/** Which area you restart from, according to how far you've got. */
function aggiornaArea(ctx) {
  const s = sites(ctx.game);
  if (!ctx.state.check && ctx.game.player.x > s.B.x && ctx.game.player.y < gy(s, ctx.game.player.x) + 900) ctx.state.check = 1;
}

/**
 * What each stretch does every frame: the fog, the area passed, and the car. **If the car blows up with
 * the player still alive** the stretch starts again after two seconds, with a new one. If instead
 * the player dies, the phase resume takes care of it (`enter` → `ripresa`).
 */
function comune(dt, ctx) {
  const game = ctx.game;
  const st = ctx.state;
  const pl = game.player;
  nebbia(game);
  if (game.indoors) return;
  aggiornaArea(ctx);
  const v = pl.vehicle;
  if (v && !v.dead) M9._auto = v;
  if (M9._auto && M9._auto.dead && !pl.dying) {
    st.crollo = (st.crollo || 0) + dt;
    if (st.crollo > RIPARTE_DOPO) {
      riparti(ctx, 'The car is wrecked: you find another one, and Chun-sik picks up from that stretch');
      game.missions.replay(game);
    }
  }
}

/**
 * Entering a stretch: if in the meantime you've died (or been arrested), you restart from the service area.
 * The counter is in the notebook, so it survives the save without new state.
 */
function ripresa(ctx) {
  const game = ctx.game;
  const st = ctx.state;
  const n = (game.stats.deaths || 0) + (game.stats.busted || 0);
  if (st.morti !== undefined && st.morti !== n) riparti(ctx, 'Starting again from the last rest area');
  st.morti = n;
  st.crollo = 0;
  const pl = game.player;
  if (pl.vehicle && !pl.vehicle.dead) M9._auto = pl.vehicle;
}

function bordo(ctx) {
  const game = ctx.game;
  game.passenger.board('Chun-sik', '안춘식');
  game.passenger.hush = false;
}

// --- the convoy -----------------------------------------------------------------------------

function sgomberaConvoglio(game, tutti = false) {
  for (const v of M9._convoglio || []) {
    v.protect = false;
    v.hostile = false;
    if (tutti) rimuovi(game, v);
  }
  M9._convoglio = [];
}

/**
 * Three vans and an escort, in a row ahead of whoever is driving and **in their direction of travel**. They spawn
 * on the lane (`traffic.spawnScripted`) and go to Busan like every story car (`sendTo`): the
 * rest of the traffic applies to them as to everyone, and if someone pulls in front they brake.
 */
function spawnConvoglio(game) {
  const s = sites(game);
  const pl = game.player;
  const out = [];
  const tipi = ['van', 'van', 'van', 'suv'];
  tipi.forEach((kind, i) => {
    const x = pl.x + CONVOGLIO_DAVANTI + i * 150;
    const v = game.traffic.spawnScripted(kind, x, gy(s, x) + 38, game, {
      lightsOn: true, speed: CONVOGLIO_VEL, radius: 500, colorIndex: kind === 'suv' ? 1 : 9, dir: 1, lane: 0,
    });
    if (!v) return;
    v.hostile = true;
    v.fireT = 0.5 + i * 0.35;
    v.scorta = kind === 'suv';
    if (!game.traffic.sendTo(v, s.ing.approach.x, s.ing.approach.y - 300, game)) { rimuovi(game, v); return; }
    out.push(v);
  });
  M9._convoglio = out;
  return out;
}

/**
 * The convoy **shoots and rams**. Whoever has an open window fires at the player when in range (pistol,
 * with a lot of spread: they're drivers); the escort, when alongside, throws its side into them.
 */
function convoglioAgisce(dt, game) {
  const pl = game.player;
  for (const v of M9._convoglio || []) {
    if (v.dead || !v.hostile) continue;
    const d = dist(v.x, v.y, pl.x, pl.y);
    if (d < 340 && !pl.dying) {
      v.fireT -= dt;
      if (v.fireT <= 0) {
        v.fireT = 0.8 + Math.random() * 0.7;
        const a = Math.atan2(pl.y - v.y, pl.x - v.x);
        shoot(game, v, WEAPONS.pistol, v.x + Math.cos(a) * 30, v.y + Math.sin(a) * 30, a, { spreadMul: 3.4, ignoreVehicle: v });
      }
    }
    if (v.scorta && d < 130 && d > 40) {
      v.ramT = (v.ramT || 0) - dt;
      if (v.ramT <= 0) {
        v.ramT = 1.6;
        const nx = (pl.x - v.x) / d;
        const ny = (pl.y - v.y) / d;
        v.vx = (v.vx || 0) + nx * 150;
        v.vy = (v.vy || 0) + ny * 150;
      }
    }
  }
}

function convoglioRisolto(game) {
  const l = M9._convoglio || [];
  if (!l.length) return true;
  const pl = game.player;
  return l.every((v) => v.dead || v.gone || pl.x - v.x > SUPERATO);
}

// --- the panels --------------------------------------------------------------------------

/** The dawn sky above the fog: from night blue to a dirty pink, with the paddy fields below. */
function albaCielo(P, opts = {}) {
  const { fog = 0.5, horizon = 0.56 } = opts;
  const ctx = P.ctx;
  wash(P, '#1d2736', '#d29a78', horizon);
  glow(P, px(P, 0.72), py(P, horizon), P.h * 0.5, '#ffd9a0', 0.38);
  ctx.fillStyle = '#34433b';
  ctx.fillRect(P.x, py(P, horizon), P.w, P.h * (1 - horizon));
  // The paddy fields: darker and lighter strips that widen towards the viewer.
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    ctx.fillStyle = i % 2 ? 'rgba(88,118,74,0.55)' : 'rgba(40,62,50,0.55)';
    ctx.fillRect(P.x, py(P, horizon + (1 - horizon) * t * t), P.w, P.h * (1 - horizon) * ((i + 1) / 9) ** 2 * 0.12 + 2);
  }
  // The fog: three horizontal veils, fading towards the top.
  for (let i = 0; i < 3; i++) {
    const y = py(P, horizon - 0.04 + i * 0.07);
    const g = ctx.createLinearGradient(0, y - P.h * 0.12, 0, y + P.h * 0.08);
    g.addColorStop(0, 'rgba(214,220,226,0)');
    g.addColorStop(0.55, `rgba(214,220,226,${(fog * (0.42 - i * 0.08)).toFixed(3)})`);
    g.addColorStop(1, 'rgba(214,220,226,0)');
    ctx.fillStyle = g;
    ctx.fillRect(P.x, y - P.h * 0.12, P.w, P.h * 0.2);
  }
}

/** A paper cup with a lid, and the thread of steam. */
function bicchiere(P, x, y, s) {
  const ctx = P.ctx;
  ctx.fillStyle = '#e8e2d6';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y - s);
  ctx.lineTo(x + s * 0.5, y - s);
  ctx.lineTo(x + s * 0.38, y);
  ctx.lineTo(x - s * 0.38, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a4a2c';
  ctx.fillRect(x - s * 0.46, y - s * 0.62, s * 0.92, s * 0.22);
  ctx.fillStyle = '#f4efe4';
  ctx.fillRect(x - s * 0.56, y - s * 1.12, s * 1.12, s * 0.16);
  ctx.strokeStyle = 'rgba(240,236,226,0.4)';
  ctx.lineWidth = Math.max(1, s * 0.07);
  ctx.beginPath();
  ctx.moveTo(x, y - s * 1.2);
  ctx.bezierCurveTo(x - s * 0.3, y - s * 1.6, x + s * 0.3, y - s * 1.9, x, y - s * 2.3);
  ctx.stroke();
}

export const APERTURA = [
  {
    // The forecourt of a service area, at dawn. **Two coffees on the car roof**: the roof is
    // the big thing, in the foreground, and the cups sit on it.
    id: 'm9-1',
    draw(P) {
      const ctx = P.ctx;
      albaCielo(P, { fog: 0.6, horizon: 0.5 });
      // The service-area building, low and glazed, with the sign lit.
      block(P, px(P, 0.5), py(P, 0.34), P.w * 0.44, P.h * 0.2, '#6d7a82', { lit: 0.7, window: '#ffe7b0', seed: 4, cols: 8, rows: 2 });
      ctx.fillStyle = '#39454c';
      ctx.fillRect(px(P, 0.5), py(P, 0.32), P.w * 0.44, P.h * 0.03);
      sign(P, '휴게소', px(P, 0.72), py(P, 0.31), { size: Math.round(P.h * 0.055), color: '#ffd05a', glowR: 70 });
      // The forecourt, wet with dew.
      ctx.fillStyle = '#3a3f46';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 6; i++) ctx.fillRect(px(P, 0.04 + i * 0.17), py(P, 0.66), P.w * 0.1, 3);
      // The car, in profile, large; on the roof the two cups.
      const s = P.h * 0.86;
      car(P, px(P, 0.3), py(P, 0.97), s, '#2e3540', { glass: '#1c2736' });
      bicchiere(P, px(P, 0.282), py(P, 0.97) - s * 0.335, P.h * 0.045);
      bicchiere(P, px(P, 0.336), py(P, 0.97) - s * 0.335, P.h * 0.045);
      vignette(P, 0.45);
      narrator(P, '05:10. 휴게소, a rest area on the Seoul-Busan expressway.');
    },
  },
  {
    // Inside the car. **The seatbelt**: Chun-sik pulls it and buckles it, and the script says to notice it — he
    // never wears it. Why he does is not explained; the note says where to look.
    id: 'm9-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#27324a', '#10151d', 1);
      // The windscreen, with the road growing lighter.
      ctx.fillStyle = '#44556a';
      ctx.fillRect(px(P, 0.05), py(P, 0.08), P.w * 0.9, P.h * 0.3);
      const g = ctx.createLinearGradient(0, py(P, 0.08), 0, py(P, 0.38));
      g.addColorStop(0, '#3b4a5f');
      g.addColorStop(1, '#c9b08f');
      ctx.fillStyle = g;
      ctx.fillRect(px(P, 0.05), py(P, 0.08), P.w * 0.9, P.h * 0.3);
      // The passenger seat, and him.
      ctx.fillStyle = '#4a5160';
      ctx.fillRect(px(P, 0.5), py(P, 0.26), P.w * 0.38, P.h * 0.74);
      ctx.fillStyle = '#394050';
      ctx.fillRect(px(P, 0.5), py(P, 0.26), P.w * 0.04, P.h * 0.74);
      const k = unitScale(P, 0.66, 40);
      const f = figure(P, 'chunsik', px(P, 0.69), py(P, 0.98), k, 'seat', { crop: 40, mood: 'fermo' });
      // The seatbelt: a diagonal strap from shoulder to hip, with the buckle.
      ctx.strokeStyle = '#9aa3b4';
      ctx.lineWidth = Math.max(4, k * 1.5);
      ctx.beginPath();
      ctx.moveTo(f.x + k * 6, f.y + k * 24);
      ctx.lineTo(f.x + k * 17, f.y + k * 38);
      ctx.stroke();
      ctx.fillStyle = '#ffd05a';
      ctx.fillRect(f.x + k * 16, f.y + k * 36.5, k * 3, k * 2);
      // The steering wheel, at the bottom left, and the driver's hand.
      ctx.strokeStyle = '#0a0c10';
      ctx.lineWidth = Math.max(5, P.h * 0.02);
      ctx.beginPath();
      ctx.ellipse(px(P, 0.22), py(P, 0.9), P.w * 0.15, P.h * 0.07, 0, 0, Math.PI * 2);
      ctx.stroke();
      vignette(P, 0.55);
      speech(P, [{ text: 'He never wears it.', note: true }]);
    },
  },
  {
    // The road ahead: **empty, straight, with fog over the paddy fields**. The three lines are
    // the script's, and the last is the command that opens the mission.
    id: 'm9-3',
    draw(P) {
      const ctx = P.ctx;
      albaCielo(P, { fog: 0.85, horizon: 0.3 });
      // The asphalt in perspective, with the centre line vanishing into the fog.
      const vx = px(P, 0.5);
      const vy = py(P, 0.3);
      ctx.fillStyle = '#2b3037';
      ctx.beginPath();
      ctx.moveTo(vx - P.w * 0.02, vy);
      ctx.lineTo(vx + P.w * 0.02, vy);
      ctx.lineTo(px(P, 0.92), py(P, 1));
      ctx.lineTo(px(P, 0.08), py(P, 1));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(232,226,200,0.7)';
      for (let i = 0; i < 7; i++) {
        const t0 = (i / 7) ** 1.8;
        const t1 = ((i + 0.55) / 7) ** 1.8;
        const w0 = P.w * 0.004 + P.w * 0.012 * t0;
        const w1 = P.w * 0.004 + P.w * 0.012 * t1;
        const y0 = vy + (py(P, 1) - vy) * t0;
        const y1 = vy + (py(P, 1) - vy) * t1;
        ctx.beginPath();
        ctx.moveTo(vx - w0, y0); ctx.lineTo(vx + w0, y0); ctx.lineTo(vx + w1, y1); ctx.lineTo(vx - w1, y1);
        ctx.closePath();
        ctx.fill();
      }
      // The fog over the road, again, thicker.
      const g = ctx.createLinearGradient(0, py(P, 0.2), 0, py(P, 0.42));
      g.addColorStop(0, 'rgba(214,220,226,0)');
      g.addColorStop(0.5, 'rgba(214,220,226,0.5)');
      g.addColorStop(1, 'rgba(214,220,226,0)');
      ctx.fillStyle = g;
      ctx.fillRect(P.x, py(P, 0.2), P.w, P.h * 0.22);
      vignette(P, 0.45);
      speech(P, [
        { who: 'Chun-sik', text: '“Four hundred kilometres. Six hours. At the end I\'ll tell you something and you\'ll drop me in Busan.”' },
        { who: 'Jae-min', text: '“Tell me now.”' },
        { who: 'Chun-sik', text: '“No. Now you drive.”' },
      ]);
    },
  },
];

export const CHIUSURA = [
  {
    // Busan from above, in the morning: **the bay, the bridge, the port cranes**.
    id: 'm9-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#9fc3dd', '#e9dcc4', 0.55);
      // The hills of Busan, houses packed together.
      skyline(P, py(P, 0.62), { color: '#5d6b74', min: 0.06, max: 0.2, step: 0.04, seed: 9, lit: 0.12 });
      skyline(P, py(P, 0.66), { color: '#46535c', min: 0.04, max: 0.13, step: 0.05, seed: 4 });
      // The sea, and the port cranes on the left.
      ctx.fillStyle = '#3d7f9c';
      ctx.fillRect(P.x, py(P, 0.64), P.w, P.h * 0.36);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      for (let i = 0; i < 12; i++) ctx.fillRect(px(P, hash(i * 7.3)), py(P, 0.7 + hash(i * 3.1) * 0.26), P.w * 0.06, 2);
      ctx.strokeStyle = '#c0463a';
      ctx.lineWidth = Math.max(3, P.h * 0.012);
      for (let i = 0; i < 4; i++) {
        const x = px(P, 0.06 + i * 0.07);
        ctx.beginPath();
        ctx.moveTo(x, py(P, 0.66)); ctx.lineTo(x, py(P, 0.34));
        ctx.moveTo(x - P.w * 0.03, py(P, 0.34)); ctx.lineTo(x + P.w * 0.05, py(P, 0.34));
        ctx.stroke();
      }
      // The bridge: a low deck and two pylons, the cables fanned out.
      ctx.fillStyle = '#d8dde3';
      ctx.fillRect(px(P, 0.34), py(P, 0.585), P.w * 0.62, P.h * 0.016);
      for (const u of [0.52, 0.76]) {
        ctx.fillRect(px(P, u) - 3, py(P, 0.34), 6, P.h * 0.26);
        ctx.strokeStyle = 'rgba(216,221,227,0.6)';
        ctx.lineWidth = 1;
        for (let i = -4; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(px(P, u), py(P, 0.36 + Math.abs(i) * 0.002));
          ctx.lineTo(px(P, u) + i * P.w * 0.03, py(P, 0.585));
          ctx.stroke();
        }
      }
      vignette(P, 0.3);
      narrator(P, `Busan. ${ORA}.`);
    },
  },
  {
    // The 서면 square. Chun-sik **gets out with his bag and doesn't go in anywhere**: he stays
    // there, standing. The panel makes him small in the middle of an empty square.
    id: 'm9-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#8fb4cf', '#d9d4c6', 0.5);
      skyline(P, py(P, 0.52), { color: '#59666f', min: 0.12, max: 0.34, step: 0.07, seed: 11, lit: 0.18 });
      sign(P, '서면', px(P, 0.18), py(P, 0.3), { size: Math.round(P.h * 0.07), color: '#ff5fa2', glowR: 60 });
      ctx.fillStyle = '#b9b3a4';
      ctx.fillRect(P.x, py(P, 0.52), P.w, P.h * 0.48);
      ctx.fillStyle = 'rgba(0,0,0,0.07)';
      for (let i = 0; i < 9; i++) ctx.fillRect(px(P, i * 0.125), py(P, 0.52), 2, P.h * 0.48);
      // Him, standing, with the bag; and the long morning shadow.
      const k = unitScale(P, 0.5, 44);
      const f = figure(P, 'chunsik', px(P, 0.62), py(P, 0.66), k, 'stand', { crop: 44, mood: 'fermo' });
      // The bag: over the shoulder, on the viewer's left side.
      ctx.fillStyle = '#5a4630';
      ctx.fillRect(f.x - k * 2, f.y + k * 30, k * 8, k * 7);
      ctx.fillStyle = '#3a2d1e';
      ctx.fillRect(f.x - k * 2, f.y + k * 30, k * 8, k * 1.4);
      vignette(P, 0.3);
      speech(P, [
        { who: 'Jae-min', text: '“Who are you meeting?”' },
        { who: 'Chun-sik', text: '“Nobody. I\'m the one who asked you to get me out of Seoul.”' },
      ]);
    },
  },
  {
    // The mirror: the car drives off, and **he grows small and doesn't move**.
    id: 'm9-6',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1a1f28', '#0b0e13', 1);
      const cx = px(P, 0.5);
      const cy = py(P, 0.46);
      const rx = P.w * 0.34;
      const ry = P.h * 0.26;
      ctx.fillStyle = '#10141a';
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx + P.h * 0.02, ry + P.h * 0.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      wash({ ...P, x: cx - rx, y: cy - ry, w: rx * 2, h: ry * 2 }, '#9fc3dd', '#cfc9bb', 0.5);
      ctx.fillStyle = '#b9b3a4';
      ctx.fillRect(cx - rx, cy + ry * 0.1, rx * 2, ry);
      // Him, in the distance, small: the bag on the ground beside him.
      const k = Math.max(2, Math.floor((ry * 1.0) / 50));
      figure(P, 'chunsik', cx + rx * 0.05, cy + ry * 0.7, k, 'stand', { crop: 50 });
      ctx.restore();
      vignette(P, 0.5);
      narrator(P, 'In the mirror, the forecourt. He hasn\'t moved.');
    },
  },
];

// --- the mission ------------------------------------------------------------------------------

export const M9 = {
  id: 'm9',
  title: 'Gyeongbu',
  hangul: '경부',
  act: 3,
  _sites: null,
  _convoglio: [],
  _auto: null,

  phases: [
    {
      // The first service area on the Gyeongbu. The blip leads there, and there you wait for dawn.
      id: 'viaggio',
      hint: 'The rest area on the Gyeongbu — at dawn',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!ok(s)) { ctx.next(); return; }
        ctx.mark(s.A.x, s.A.y, { label: '휴게소' });
      },
      tick(dt, ctx) {
        nebbia(ctx.game);
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !ok(s)) return;
        if (dist(pl.x, pl.y, s.A.x, s.A.y) < ARRIVO) ctx.next();
      },
    },

    {
      // Dawn. As in M6 and R3 the blip leads where you wait, and you don't watch the clock turn. **A car
      // is needed**: Chun-sik sits next to whoever is driving.
      id: 'alba',
      hint: 'Wait for dawn: Chun-sik arrives at 05:10',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.A.x, s.A.y, { label: '휴게소' });
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait for dawn', reach: 440,
          x: s.A.x, y: s.A.y,
          run: (c) => { c.waitUntil(ALBA); c.next(); },
        });
      },
      tick(dt, ctx) {
        nebbia(ctx.game);
        const h = ctx.game.dayCycle.hour;
        // Whoever arrives already at ten past five, or shortly after, waits for nothing. Before dawn and after
        // nine you wait (nine in the morning is already “after”: the next day).
        const pl = ctx.game.player;
        if (!pl.onFoot && h >= ALBA_DA && h < ALBA_A) ctx.next();
      },
    },

    panelPhase('m9-apertura', APERTURA),

    {
      // **Stretch 1 — the fog.** Clean driving, no enemies. Chun-sik tells of the neighbourhood
      // thirty years ago, comic and long.
      id: 'nebbia',
      hint: 'Gyeongbu, first stretch: drive, and listen',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const st = ctx.state;
        st.radio = false;
        bordo(ctx);
        ripresa(ctx);
        ctx.mark(s.B.x, s.B.y, { label: '휴게소' });
        parla(ctx, NEBBIA);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        comune(dt, ctx);
        const st = ctx.state;
        const s = sites(game);
        // The radio: a single line, and only if the stretch is clean.
        if (!st.radio && game.radio?.on && !game.radio.isKkachi && game.radio.state === 'acceso' && !game.indoors) {
          st.radio = true;
          game.passenger.say([{ who: BOSS.who, ...RADIO }]);
        }
        if (!game.indoors && game.player.x > CONVOGLIO_X && game.player.y < gy(s, game.player.x) + 700) ctx.next();
      },
    },

    {
      // **Stretch 2 — the convoy.** Three vans and an escort: overtake them, draw alongside, get rammed.
      // The conversation carries on as if nothing were happening, and it's the act's tonal set piece.
      id: 'convoglio',
      hint: 'The 한성개발 convoy: get past it',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const st = ctx.state;
        bordo(ctx);
        sgomberaConvoglio(game, true);
        ripresa(ctx);
        st.convoglio = false;
        ctx.mark(s.ing.approach.x, s.ing.approach.y, { label: '부산' });
        // After a resume from an area further back, the convoy spawns when you return to CONVOGLIO_X.
        parla(ctx, CONVOGLIO);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const s = sites(game);
        comune(dt, ctx);
        if (game.indoors) return;
        const pl = game.player;
        // Nobody calls 112 about a private convoy.
        if (game.wanted.level > 0 && pl.y < gy(s, pl.x) + 700) { game.wanted.heat = 0; game.wanted.level = 0; }
        if (!st.convoglio) {
          if (pl.x < CONVOGLIO_X || pl.y > gy(s, pl.x) + 300) return;
          st.convoglio = true;
          spawnConvoglio(game);
          return;
        }
        convoglioAgisce(dt, game);
        // Overtaken (or destroyed) and the queue of talk paused: on to the confession.
        if (convoglioRisolto(game)) {
          st.libero = (st.libero || 0) + dt;
          if (st.libero > 1.5 && !game.passenger.talking) ctx.next();
        } else st.libero = 0;
      },
      leave(ctx) { sgomberaConvoglio(ctx.game, false); },
    },

    {
      // **The confession** — the fourth reversal, told with no panel and no music, with the car
      // speeding. Six lines, each with a single thing.
      id: 'confessione',
      hint: 'Listen',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        bordo(ctx);
        ripresa(ctx);
        ctx.mark(s.ing.approach.x, s.ing.approach.y, { label: '부산' });
        game.passenger.hush = true;
        parla(ctx, CONFESSIONE);
        ctx.state.parlato = true;
      },
      tick(dt, ctx) {
        const game = ctx.game;
        comune(dt, ctx);
        game.passenger.hush = true;
        // From the first lines until he has said everything: on foot the queue stops, and you don't move on.
        if (ctx.state.parlato && !game.passenger.talking) ctx.next();
      },
      leave(ctx) { ctx.game.passenger.hush = false; },
    },

    {
      // **Stretch 3 — the roadblock.** The checkpoint at the entrance of Busan, at four stars: get through,
      // go round, or leave the car and carry on across country. It ends at the 서면 square.
      id: 'blocco',
      hint: 'Roadblock at the entrance to Busan: get through, go around, or ditch the car',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        bordo(ctx);
        ripresa(ctx);
        ctx.state.blocco = false;
        ctx.mark(s.piaz.x, s.piaz.y, { label: '서면' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const s = sites(game);
        comune(dt, ctx);
        if (game.indoors) return;
        const pl = game.player;
        if (!st.blocco && dist(pl.x, pl.y, s.ing.x, s.ing.y) < BLOCCO_RAGGIO) {
          st.blocco = 1;
          game.wanted.add(Math.max(0, 92 - game.wanted.heat), game);
          game.audio?.ui('deny');
          ctx.toast('Roadblock — 부산 입구', 3.2);
        } else if (st.blocco === 1) {
          // The time it takes the police to notice you, and the road ahead already has its roadblock.
          st.bloccoT = (st.bloccoT || 0) + dt;
          if (st.bloccoT > 0.8) { st.blocco = 2; game.police.makeRoadblock(game); }
        }
        if (!st.fine && dist(pl.x, pl.y, s.piaz.x, s.piaz.y) < PIAZZALE) {
          st.fine = true;
          game.wanted.reset();
          game.police.standDown(game, true);
          // What Chun-sik didn't have time to say, he says here: the next board doesn't wait.
          if (game.passenger.talking) {
            const resto = game.passenger.pending();
            game.passenger.clear();
            ctx.talk(resto, () => ctx.next());
          } else ctx.next();
          ORA = oraDetta(game.dayCycle);
        }
      },
    },

    panelPhase('m9-chiusura', CHIUSURA),
  ],

  finish(game) {
    sgomberaConvoglio(game, false);
    game.passenger.alight();
    game.dayCycle.fogTarget = 0;
    game.missions.setFlag('confessione');
    game.missions.setFlag('gyeongbu');
    game.hud.toast('경부 — complete', 3.4);
  },
};
