// M8 · “The Face in the Crowd” — 인파 속의 얼굴
//
// The script is in `docs/storia/04-atto-2.md`. Myeongdong, the afternoon of the ninth: **a
// bomber jacket identical to yours, in the crowd, and no marker** — whoever looks for it has to recognise
// the red band on the back. It's Act II's second reversal: there's another man who
// bears his name, and has his face.
//
// What the mission asks of the engine, and what the engine now knows:
//
//   · **a tail on foot** (`core/tail.js` no longer wants a vehicle: the target is
//     a pedestrian). The thresholds are different — here “too close” is a pavement, not a
//     four-lane road — and this file passes them; M3 and M6 haven't changed by a line;
//   · **a pedestrian who follows a row of points** (`state: 'goto'`, `entities/pedestrians.js`):
//     the other Jae-min walks round the block on the passers-by's band, then, when he notices,
//     runs the same band to a door. He isn't an actor (`entities/actors.js`): he lives
//     in the crowd, and **this file places the crowd** — sixteen passers-by and four thugs in black,
//     who have the jacket but not the band: that's what makes recognising him a choice;
//   · **a blind courtyard** behind a real door. The city has no alleys to get lost in in
//     Myeongdong (floor plans with a reachable courtyard number twelve in all of Seoul, and none
//     is there): the door of a 분식 in Myeongdong, **for this mission**, opens onto the courtyard
//     (`shops.stageShop`) — same sign, different room. Once the mission is over the door goes back
//     to what it was.
//
// Choices the script doesn't state, which must be declared:
//
//   · **on foot, and that's all.** The script sends the chase over the rooftops, then by car, then onto the
//     metro (“if the player is slow”). Here you run through the block's streets as far as the
//     main door: rooftops don't exist, the car is another mission (M6) and with stars on you the
//     turnstiles stay shut (`metro.enterStation`). You lose by falling behind (the same
//     failure as M3 and M6: the phase restarts), not by being slow to find a car;
//   · **the police are after you.** At the break the wanted level rises to two stars and the radio
//     toast gives the name — **yours**: it's the moment the story and the wanted system
//     become the same thing. In the courtyard the wanted level stays frozen (§5.8), and outside
//     the squad cars are waiting again;
//   · **there's no choice to shoot.** `10-continuita.md` counts the blind courtyard among the three
//     chances to kill Dulchae: here the scene is a matter of panels, and that decision
//     is left to the endings (stage H), where the count of “the Other” has its place;
//   · **the sister arrives via a message**, because it's a message the script mentions (a
//     number not in the contacts). The 피시방 stays open **for the mission** (`shops.hold`): at
//     eleven in the morning it never opens, and the opening time is waited for as in M6.
import { panelPhase } from '../core/missions.js';
import { findShop, findTurf, anelloMarciapiede, portaSulBordo } from './places.js';
import { createPed } from '../entities/pedestrians.js';
import { dist } from '../core/math.js';
import {
  CYAN, BLOOD, PAPER,
  px, py, wash, vignette, glow, hexA, hash,
  narrator, speech,
} from '../render/panelkit.js';
import { figure, head, unitScale } from '../render/pixelkit.js';

/** Eleven in the morning: Mi-rae, and an empty 피시방. */
const MATTINA = 11;
const MATTINA_DA = 10.5;
const MATTINA_A = 12;
/** Two in the afternoon: the envelope's hour. You set off a quarter of an hour earlier. */
const BUSTA = 13.75;
const BUSTA_A = 15.5;
const ARRIVO = 260;
/** From what distance Dulchae is “in sight”: the tail begins. */
const IN_VISTA = 320;
/** The two thresholds on foot: below SPOT he has seen you, above LOSE you've lost him. */
const SPOT = 62;
const LOSE = 360;
/** How long the successful tail lasts before the other notices anyway. */
const PEDINA_TEMPO = 36;
/** Speed: strolling like the crowd, and running a little slower than Jae-min's sprint (126). */
const CAMMINA = 50;
const CORRE = 86;
/** Whoever stays beyond this distance for this long loses him. */
const SFUGGITO = 470;
const SFUGGITO_TEMPO = 6.5;
const PASSANTI = 16;
const TEPPISTI = 4;

function sites(game) {
  if (M8._sites) return M8._sites;
  const from = game.city.spawn;
  // **Third floor**, if it exists: the script says so. In Hongdae it doesn't (third-floor 피시방 are in
  // Myeongdong and Gangnam), and the neighbourhood wins over the floor: here it's on the second, and the phase
  // hint gives the real floor.
  const pc = findShop(game, 'pcbang', { district: 'hongdae', near: from, level: 2, visible: true });
  // The courtyard door: a 분식 in Myeongdong, open at lunchtime and in the afternoon.
  // `visible`: what the HUD says. In Myeongdong the borders between districts don't match the
  // generation labels. We start from the 황소파 yard, which is there by construction.
  const centro = findTurf(game, 'hwangso') || game.city.spawn;
  const porta = findShop(game, 'bunsik', { district: 'myeongdong', near: centro, visible: true, accept: (q) => portaSulBordo(game, q) });
  const giro = porta ? anelloMarciapiede(game, porta.shop) : null;
  M8._sites = { pc, porta, giro };
  return M8._sites;
}

/** The shopfront behind the door for this mission: same `id`, another floor plan. */
function cortile(shop) {
  return {
    ...shop,
    // Without `building`: the floor plan has no back exit, and it's **blind** — that's its name.
    building: null,
    biz: ['yard'], w: 200, h: 170, name: 'Blind yard', hangul: '막다른 골목',
    seed: (shop.seed ^ 0xc07715) >>> 0,
  };
}

function apparecchia(game) {
  const s = sites(game);
  if (!s.porta) return;
  game.shops.hold(s.porta.id);
  game.shops.stageShop(s.porta.id, cortile(s.porta.shop));
}

function sgombera(game) {
  const s = sites(game);
  if (s.porta) {
    game.shops.release(s.porta.id);
    game.shops.unstage(s.porta.id);
  }
  game.actors.undefine('dulchae-cortile');
  tolgo(game);
}

// --- Dulchae, and the crowd -----------------------------------------------------------------------

/**
 * The other Jae-min, if he's still there **in this game**: after a load the reference is to a
 * pedestrian `clearWorld` removed from the street without telling him, and it mustn't look alive.
 */
const dulchae = (game) => {
  const d = M8._d;
  return d && !d.gone && !d.dead && game.pedSystem.peds.includes(d) ? d : null;
};

function tolgo(game) {
  const d = M8._d;
  if (d) {
    d.gone = true;
    const i = game.pedSystem.peds.indexOf(d);
    if (i >= 0) game.pedSystem.peds.splice(i, 1);
  }
  M8._d = null;
  for (const p of M8._folla || []) {
    p.gone = true;
    const i = game.pedSystem.peds.indexOf(p);
    if (i >= 0) game.pedSystem.peds.splice(i, 1);
  }
  M8._folla = [];
  game.pedGrid.rebuild(game.peds);
}

/**
 * Puts him in the street. He starts from a point on the ring **far from the viewer** (at least 300 px
 * from the player) and walks clockwise. High `hp`: he isn't the one who should be
 * killable in the street, and a punch makes no difference.
 */
function mettiDulchae(game) {
  const s = sites(game);
  const { ring, idx } = s.giro;
  const pl = game.player;
  let best = 0;
  let bd = -1;
  ring.forEach((p, i) => {
    const d = dist(p.x, p.y, pl.x, pl.y);
    if (d > bd && d < 700) { bd = d; best = i; }
  });
  // He's already a bit ahead of the point: that way the first target is the next corner.
  const p0 = ring[best];
  const next = (best + 1) % ring.length;
  const p = createPed('civil', p0.x, p0.y, game.actors.rng);
  p.look = 'hero';
  p.actor = 'dulchae';
  p.hp = 9999;
  p.maxHp = 9999;
  p.state = 'goto';
  p.goto = { path: ring, i: next, loop: true, speed: CAMMINA };
  p.baseSpeed = CAMMINA;
  game.pedSystem.peds.push(p);
  M8._d = p;
  return best;
}

/** The crowd around the block: ordinary passers-by, and four in black without the band. */
function mettiFolla(game) {
  const s = sites(game);
  const { block: b, corners } = s.giro;
  const rng = game.actors.rng;
  const out = [];
  const lati = [0, 1, 2, 3];
  for (let i = 0; i < PASSANTI + TEPPISTI; i++) {
    const side = lati[i % 4];
    const t = 0.08 + ((i * 0.37 + rng.next() * 0.3) % 0.84);
    const a = corners[side];
    const c = corners[(side + 1) % 4];
    const x = a.x + (c.x - a.x) * t;
    const y = a.y + (c.y - a.y) * t;
    const kind = i < TEPPISTI ? 'gangster' : ['civil', 'office', 'student', 'tourist'][i % 4];
    const ped = createPed(kind, x, y, rng);
    ped.armed = false;
    ped.block = b;
    ped.side = side;
    ped.t = Math.min(0.95, Math.max(0.05, t));
    ped.dirSign = i % 3 === 0 ? -1 : 1;
    game.pedSystem.peds.push(ped);
    out.push(ped);
  }
  M8._folla = out;
}

/** The running route: from where he is, forward along the ring, to the door. */
function percorsoFuga(game) {
  const s = sites(game);
  const d = dulchae(game);
  const { ring, idx, door } = s.giro;
  const g = d.goto;
  const path = [];
  let i = g.i;
  for (let n = 0; n < ring.length + 1; n++) {
    path.push(ring[i]);
    if (i === idx) break;
    i = (i + 1) % ring.length;
  }
  path.push({ x: door.x, y: door.y });
  return path;
}

/** How far to the door, in px, if he keeps walking clockwise. */
function manca(game) {
  const s = sites(game);
  const d = dulchae(game);
  if (!d || !d.goto) return Infinity;
  const { ring, idx } = s.giro;
  let tot = dist(d.x, d.y, ring[d.goto.i].x, ring[d.goto.i].y);
  let i = d.goto.i;
  for (let n = 0; n < ring.length && i !== idx; n++) {
    const j = (i + 1) % ring.length;
    tot += dist(ring[i].x, ring[i].y, ring[j].x, ring[j].y);
    i = j;
  }
  return tot;
}

// --- the panels -------------------------------------------------------------------------------------

/** Mi-rae's headphones round her neck: the band behind the neck and two cyan earcups. */
function cuffie(P, f) {
  const ctx = P.ctx;
  const k = f.k;
  ctx.fillStyle = '#10141c';
  ctx.fillRect(f.x + 6 * k, f.y + 23 * k, 12 * k, 2 * k);
  ctx.fillStyle = CYAN;
  ctx.fillRect(f.x + 4 * k, f.y + 24 * k, 4 * k, 6 * k);
  ctx.fillRect(f.x + 16 * k, f.y + 24 * k, 4 * k, 6 * k);
  ctx.fillStyle = '#0a2c38';
  ctx.fillRect(f.x + 5 * k, f.y + 25 * k, 2 * k, 4 * k);
  ctx.fillRect(f.x + 17 * k, f.y + 25 * k, 2 * k, 4 * k);
}

/** The headphones **on her head**: the two earcups over the ears and the headband over the hair. */
function cuffieInTesta(P, f) {
  const ctx = P.ctx;
  const k = f.k;
  ctx.fillStyle = '#10141c';
  ctx.fillRect(f.x + 3 * k, f.y + 1 * k, 18 * k, 2 * k);
  ctx.fillRect(f.x + 3 * k, f.y + 2 * k, 2 * k, 11 * k);
  ctx.fillRect(f.x + 19 * k, f.y + 2 * k, 2 * k, 11 * k);
  ctx.fillStyle = CYAN;
  ctx.fillRect(f.x + 1 * k, f.y + 10 * k, 4 * k, 7 * k);
  ctx.fillRect(f.x + 19 * k, f.y + 10 * k, 4 * k, 7 * k);
}

/** Thirty screens in three rows: the room of a 피시방 seen by whoever comes in. */
function sala(P, accesi = 30) {
  const ctx = P.ctx;
  wash(P, '#0a1019', '#05080d', 0.6);
  let n = 0;
  for (let r = 0; r < 3; r++) {
    ctx.fillStyle = '#10161f';
    ctx.fillRect(P.x, py(P, 0.2 + r * 0.17), P.w, P.h * 0.012);
    for (let c = 0; c < 10; c++) {
      const x = px(P, 0.03 + c * 0.097);
      const y = py(P, 0.1 + r * 0.17);
      const w = P.w * 0.07;
      const h = P.h * 0.085;
      const on = n++ < accesi;
      ctx.fillStyle = '#0c1118';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      ctx.fillStyle = on ? hexA(CYAN, 0.35 + hash(n * 3.3) * 0.4) : '#0e141b';
      ctx.fillRect(x, y, w, h);
      if (on) glow(P, x + w / 2, y + h / 2, P.h * 0.1, CYAN, 0.16);
      ctx.fillStyle = '#0c1118';
      ctx.fillRect(x + w * 0.4, y + h + 3, w * 0.2, P.h * 0.012);
    }
  }
}

/** An identity card: photo with the cast head, the name and the blurred number. */
function carta(P, x, y, w, h) {
  const ctx = P.ctx;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(x + 4, y + 5, w, h);
  ctx.fillStyle = '#e9ecef';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2f4f8c';
  ctx.fillRect(x, y, w, h * 0.13);
  ctx.fillStyle = '#fff';
  ctx.font = `700 ${Math.round(h * 0.085)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
  ctx.fillText('주민등록증', x + w * 0.05, y + h * 0.1);
  // The photo: **the same head**, on both cards. It's the point of the panel.
  ctx.fillStyle = '#cfd6df';
  ctx.fillRect(x + w * 0.05, y + h * 0.2, w * 0.3, h * 0.6);
  head(P, 'jaemin', x + w * 0.2, y + h * 0.28, Math.max(1, Math.floor((h * 0.4) / 24)), {});
  ctx.fillStyle = '#15181e';
  ctx.font = `800 ${Math.round(h * 0.2)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
  ctx.fillText('서재민', x + w * 0.4, y + h * 0.42);
  ctx.font = `600 ${Math.round(h * 0.085)}px ui-monospace, monospace`;
  ctx.fillStyle = 'rgba(21,24,30,0.78)';
  ctx.fillText('920***-1******', x + w * 0.4, y + h * 0.62);
  ctx.fillStyle = 'rgba(21,24,30,0.3)';
  ctx.fillRect(x + w * 0.4, y + h * 0.72, w * 0.5, h * 0.035);
  ctx.fillRect(x + w * 0.4, y + h * 0.8, w * 0.38, h * 0.035);
}

/** The blind courtyard seen from inside: four high walls and an afternoon sky. */
function muri(P) {
  const ctx = P.ctx;
  wash(P, '#5a5f6b', '#8c8576', 0.55);
  ctx.fillStyle = '#3a3733';                                    // the buildings all around
  ctx.fillRect(P.x, P.y, P.w * 0.2, P.h * 0.62);
  ctx.fillRect(px(P, 0.8), P.y, P.w * 0.2, P.h * 0.62);
  ctx.fillStyle = '#4a4640';
  ctx.fillRect(px(P, 0.2), py(P, 0.04), P.w * 0.6, P.h * 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let i = 0; i < 6; i++) ctx.fillRect(px(P, 0.22 + i * 0.095), py(P, 0.08), P.w * 0.05, P.h * 0.07);
  ctx.fillStyle = '#6e6a60';                                    // the paving
  ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
  ctx.fillStyle = 'rgba(30,28,24,0.2)';
  for (let i = 0; i < 50; i++) ctx.fillRect(px(P, hash(i * 2.7)), py(P, 0.64 + hash(i * 6.1) * 0.34), P.w * 0.012, 2);
  // Crates and a drum, off to the side.
  ctx.fillStyle = '#6b5436';
  ctx.fillRect(px(P, 0.06), py(P, 0.5), P.w * 0.08, P.h * 0.12);
  ctx.fillStyle = '#33424f';
  ctx.fillRect(px(P, 0.88), py(P, 0.5), P.w * 0.045, P.h * 0.12);
}

/** A camera on the wall, with its LED and the cone looking down. */
function telecamera(P, x, y, verso, color = '#ff4a3a') {
  const ctx = P.ctx;
  ctx.fillStyle = hexA(color, 0.12);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(verso.x - P.w * 0.05, verso.y);
  ctx.lineTo(verso.x + P.w * 0.05, verso.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1c2026';
  ctx.fillRect(x - P.w * 0.014, y - P.h * 0.014, P.w * 0.028, P.h * 0.028);
  ctx.fillStyle = color;
  ctx.fillRect(x + P.w * 0.004, y - P.h * 0.008, P.w * 0.006, P.w * 0.006);
}

/** Nine CCTV stills, taped up. */
const FOTOGRAMMI = [
  ['2014-10-09 14:02', '#4a5568'], ['2015-03-09 14:11', '#5d6270'], ['2016-12-09 13:58', '#3f4a5c'],
  ['2018-06-09 14:07', '#596071'], ['2019-11-09 14:00', '#464e60'], ['2021-04-09 14:05', '#5a5f6c'],
  ['2024-05-09 14:09', '#4d5566'], ['2025-09-14 14:03', '#3d4658'], ['2026-07-22 09:41', '#525a6c'],
];

export const APERTURA = [
  {
    // The 피시방 at eleven in the morning: **thirty screens on and no customers**. Mi-rae
    // is on the right, out of the narrator's band; the headphones are round her neck.
    id: 'm8-1',
    draw(P) {
      sala(P);
      vignette(P, 0.45);
      const f = figure(P, 'mirae', px(P, 0.8), py(P, 0.64), unitScale(P, 0.5, 32), 'stand', { crop: 32, mood: 'parla' });
      cuffie(P, f);
      figure(P, 'jaemin', px(P, 0.5), py(P, 0.62), unitScale(P, 0.42, 36), 'back', { crop: 36 });
      narrator(P, '서미래 · Seo Mi-rae, 19. She runs this 피시방 — the PC room — and works the night shift here.');
      speech(P, [
        { who: 'Mi-rae', text: '“You\'re older than the photo.”' },
        { who: 'Jae-min', text: '“What photo.”' },
        { who: 'Mi-rae', text: '“The one from the twenty-second of July. The one from last year. And the one from two years ago in Busan.”' },
      ]);
    },
  },
  {
    // Nine stills taped up. **Nine times the same bomber jacket**, nine places,
    // twelve years: the line at the bottom is a date per photo. Three of these are those of the
    // next panel (22 July 2026, 14 September 2025 and 9 May 2024).
    id: 'm8-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2c2a27', '#1d1b19', 0.6);
      ctx.fillStyle = '#3a3733';
      ctx.fillRect(px(P, 0.1), py(P, 0.2), P.w * 0.8, P.h * 0.78);
      const cw = P.w * 0.23;
      const ch = P.h * 0.23;
      FOTOGRAMMI.forEach(([data, tint], i) => {
        const c = i % 3;
        const r = Math.floor(i / 3);
        const x = px(P, 0.17 + c * 0.27) + (hash(i * 3.1) - 0.5) * P.w * 0.012;
        const y = py(P, 0.24 + r * 0.25);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(x + 3, y + 4, cw, ch);
        ctx.fillStyle = tint;
        ctx.fillRect(x, y, cw, ch);
        // An ordinary background: the line of a pavement and the edge of a building.
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(x, y + ch * 0.66, cw, ch * 0.34);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + cw * (0.1 + hash(i * 7.7) * 0.5), y, cw * 0.2, ch * 0.66);
        const k = Math.max(1, Math.round(P.h / 330));
        figure(P, 'dulchae', x + cw * (0.35 + hash(i * 5.1) * 0.3), y + ch * 0.97, k, 'back', { crop: 36, pocket: 1 });
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fillRect(x, y + ch - P.h * 0.036, cw, P.h * 0.036);
        ctx.fillStyle = '#e8ecd8';
        ctx.font = `600 ${Math.round(P.h * 0.026)}px ui-monospace, monospace`;
        ctx.fillText(data, x + cw * 0.04, y + ch - P.h * 0.01);
        ctx.fillStyle = 'rgba(232,228,206,0.7)';                // the tape
        ctx.fillRect(x + cw * 0.38, y - P.h * 0.012, cw * 0.24, P.h * 0.03);
      });
      vignette(P, 0.4);
      narrator(P, 'Nine frames, nine dates.');
    },
  },
  {
    // The open passport, and **three stamps that match three of those dates**. It isn't a
    // clue the script asks you to work out: it's a fact, and it's read.
    id: 'm8-3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1e2127', '#101216', 0.5);
      const w = P.w * 0.46;
      const h = P.h * 0.58;
      const x0 = px(P, 0.5) - w;
      const y0 = py(P, 0.26);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x0 + 6, y0 + 8, w * 2, h);
      ctx.fillStyle = '#e5dcc4';
      ctx.fillRect(x0, y0, w * 2, h);
      ctx.fillStyle = 'rgba(60,50,30,0.35)';
      ctx.fillRect(px(P, 0.5) - 1.5, y0, 3, h);
      ctx.fillStyle = '#2a3b57';
      ctx.fillRect(x0, y0, w * 0.04, h);
      // The stamps, on the right-hand page: three, crooked, in three inks.
      const timbri = [['LAX', '2026.07.22', '#2f4f9a', -0.08], ['LAX', '2025.09.14', '#9a2f3b', 0.05], ['LAX', '2024.05.09', '#2f7a4a', -0.03]];
      timbri.forEach(([luogo, data, col, tilt], i) => {
        ctx.save();
        ctx.translate(px(P, 0.5) + w * 0.5, y0 + h * (0.22 + i * 0.28));
        ctx.rotate(tilt);
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = Math.max(2, P.h * 0.006);
        ctx.strokeRect(-w * 0.3, -h * 0.09, w * 0.6, h * 0.18);
        ctx.textAlign = 'center';
        ctx.font = `800 ${Math.round(P.h * 0.04)}px ui-monospace, monospace`;
        ctx.fillText(luogo, 0, -h * 0.015);
        ctx.font = `700 ${Math.round(P.h * 0.03)}px ui-monospace, monospace`;
        ctx.fillText(data, 0, h * 0.06);
        ctx.restore();
      });
      // The left-hand page: the photo and the name, and **below, three frames** with the same dates.
      ctx.fillStyle = '#c9ced8';
      ctx.fillRect(x0 + w * 0.12, y0 + h * 0.1, w * 0.34, h * 0.4);
      head(P, 'jaemin', x0 + w * 0.29, y0 + h * 0.14, Math.max(1, Math.floor((h * 0.3) / 24)), {});
      ctx.fillStyle = '#15181e';
      ctx.font = `800 ${Math.round(P.h * 0.04)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('SEO JAE MIN', x0 + w * 0.12, y0 + h * 0.62);
      ctx.textAlign = 'left';
      for (let i = 0; i < 3; i++) {
        const fx = x0 + w * (0.08 + i * 0.3);
        ctx.fillStyle = FOTOGRAMMI[6 + i][1];
        ctx.fillRect(fx, y0 + h * 0.74, w * 0.26, h * 0.2);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(fx, y0 + h * 0.74 + h * 0.2 - P.h * 0.03, w * 0.26, P.h * 0.03);
        ctx.fillStyle = '#e8ecd8';
        ctx.font = `600 ${Math.round(P.h * 0.02)}px ui-monospace, monospace`;
        ctx.fillText(FOTOGRAMMI[6 + i][0].slice(0, 10), fx + w * 0.012, y0 + h * 0.74 + h * 0.2 - P.h * 0.008);
      }
      vignette(P, 0.4);
      narrator(P, 'On three of those dates he was in Los Angeles. The passport stamps prove it.');
    },
  },
  {
    // **The phone**, and the first half of the line. The script keeps it on a single board:
    // it's long for one box, and it's split into three (§5.33: cut it or split it).
    id: 'm8-4',
    draw(P) {
      const ctx = P.ctx;
      sala(P, 24);
      vignette(P, 0.5);
      const f = figure(P, 'mirae', px(P, 0.7), py(P, 0.64), unitScale(P, 0.5, 32), 'stand', { crop: 32, mood: 'parla' });
      cuffie(P, f);
      // The arm stretched out to the left, with the phone in hand: it's offered to the viewer.
      const k = f.k;
      ctx.fillStyle = '#4a6180';
      ctx.fillRect(f.x - 12 * k, f.y + 29 * k, 14 * k, 3 * k);
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(f.x - 15 * k, f.y + 28 * k, 4 * k, 4 * k);
      ctx.fillStyle = '#0b0e13';
      ctx.fillRect(f.x - 22 * k, f.y + 24 * k, 8 * k, 12 * k);
      ctx.fillStyle = '#7fb2d8';
      ctx.fillRect(f.x - 21 * k, f.y + 25 * k, 6 * k, 10 * k);
      speech(P, [
        { who: 'Mi-rae', text: '“Today is the ninth. At two in the afternoon someone in your jacket picks up an envelope in 명동. He does it on the ninth of every month, always has.”' },
        { who: 'Jae-min', text: '“Why are you helping me?”' },
      ]);
    },
  },
  {
    id: 'm8-5',
    draw(P) {
      sala(P, 24);
      vignette(P, 0.5);
      const f = figure(P, 'mirae', px(P, 0.74), py(P, 0.5), unitScale(P, 0.3, 32), 'stand', { crop: 32, mood: 'giu' });
      cuffie(P, f);
      figure(P, 'jaemin', px(P, 0.28), py(P, 0.5), unitScale(P, 0.3, 32), 'back', { crop: 32 });
      speech(P, [
        { who: 'Mi-rae', text: '“Because on the ninth of every month money came to me too, always from the same account. Last month it didn\'t come. Either my father is dead or he stopped loving me, and I want to know which.”' },
      ]);
    },
  },
  {
    // The third half. **This is how the player finds out they have a sister**: from a practical
    // line, in the middle of a timetable, with no music. The headphones go back on her head.
    id: 'm8-6',
    draw(P) {
      sala(P, 24);
      vignette(P, 0.5);
      const f = figure(P, 'mirae', px(P, 0.74), py(P, 0.5), unitScale(P, 0.3, 32), 'stand', { crop: 32, mood: 'parla' });
      cuffieInTesta(P, f);
      figure(P, 'jaemin', px(P, 0.28), py(P, 0.5), unitScale(P, 0.3, 32), 'back', { crop: 32 });
      speech(P, [
        { who: 'Jae-min', text: '“Your father.”' },
        { who: 'Mi-rae', text: '“Seo Dong-hyeok. He never acknowledged me and I never asked him to.” (puts her headphones back on) “So yes: good morning, hi, I\'m your sister. Go, it\'s half past eleven.”' },
      ]);
    },
  },
];

export const CHIUSURA = [
  {
    // The two, facing each other, in the courtyard. **Same bomber jacket, same height.** The one
    // on the viewer's side is seen from behind: his right hand is in his pocket, and nobody says so.
    id: 'm8-7',
    draw(P) {
      muri(P);
      vignette(P, 0.4);
      const k = unitScale(P, 0.6, 50);
      figure(P, 'dulchae', px(P, 0.34), py(P, 0.97), k, 'back', { crop: 50, pocket: 1 });
      figure(P, 'jaemin', px(P, 0.66), py(P, 0.97), k, 'stand', { crop: 50, mood: 'giu' });
      narrator(P, 'Same bomber jacket. Same height.');
    },
  },
  {
    // **There's no gun: there's a wallet.** A hand, and a card. The name is the first
    // thing you read, and the narrator says it in the next panel.
    id: 'm8-8',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2b2a28', '#14130f', 0.5);
      glow(P, px(P, 0.5), py(P, 0.4), P.h * 0.7, '#ffe6b8', 0.14);
      // The wallet, open, held by a hand coming from the bottom right.
      const x = px(P, 0.28);
      const y = py(P, 0.3);
      const w = P.w * 0.42;
      const h = P.h * 0.34;
      ctx.fillStyle = '#2a1d16';
      ctx.fillRect(x - w * 0.04, y - h * 0.08, w * 1.08, h * 1.2);
      ctx.fillStyle = '#3b2a1f';
      ctx.fillRect(x, y, w, h * 1.04);
      carta(P, x + w * 0.06, y + h * 0.08, w * 0.88, h * 0.84);
      // The hand: the palm from below, the thumb on the edge, and the fingers poking out from underneath.
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(px(P, 0.56), py(P, 0.6), P.w * 0.22, P.h * 0.4);
      ctx.fillRect(px(P, 0.5), py(P, 0.58), P.w * 0.08, P.h * 0.1);
      ctx.fillStyle = '#a4714b';
      for (let i = 0; i < 3; i++) ctx.fillRect(px(P, 0.575 + i * 0.065), py(P, 0.6), P.w * 0.004, P.h * 0.12);
      ctx.fillStyle = '#232a35';
      ctx.fillRect(px(P, 0.54), py(P, 0.86), P.w * 0.3, P.h * 0.14);
      vignette(P, 0.4);
      narrator(P, 'Same name, same date of birth, same registration number.');
    },
  },
  {
    // Two cards, **side by side**. Both with the same face: in the cast that
    // head is only one, and here it must be.
    id: 'm8-9',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1f1d1a', '#11100e', 0.5);
      ctx.fillStyle = '#6a5a42';
      ctx.fillRect(px(P, 0.08), py(P, 0.2), P.w * 0.84, P.h * 0.7);
      carta(P, px(P, 0.15), py(P, 0.34), P.w * 0.34, P.h * 0.4);
      carta(P, px(P, 0.52), py(P, 0.34), P.w * 0.34, P.h * 0.4);
      ctx.fillStyle = BLOOD;
      ctx.beginPath();
      ctx.arc(px(P, 0.505), py(P, 0.54), P.h * 0.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PAPER;
      ctx.font = `800 ${Math.round(P.h * 0.04)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('=', px(P, 0.505), py(P, 0.555));
      ctx.textAlign = 'left';
      vignette(P, 0.45);
      narrator(P, 'Two ID cards. A single number, for two people.');
    },
  },
  {
    id: 'm8-10',
    draw(P) {
      muri(P);
      vignette(P, 0.4);
      figure(P, 'dulchae', px(P, 0.3), py(P, 0.5), unitScale(P, 0.3, 38), 'back', { crop: 38, pocket: 1 });
      figure(P, 'jaemin', px(P, 0.74), py(P, 0.5), unitScale(P, 0.3, 38), 'stand', { crop: 38, mood: 'giu' });
      narrator(P, 'At 한성개발 they call him 둘째 · Dulchae, “the second one”. He has no name of his own.');
      speech(P, [
        { who: 'Dulchae', text: '“Hyung.”' },
        { who: 'Jae-min', text: '“Don\'t call me that.”' },
        { who: 'Dulchae', text: '“It\'s the only word I have that\'s mine. The rest is yours, and I didn\'t ask for it.”' },
        { note: true, text: 'Hyung means “big brother”. Whoever says it is also saying which of the two is older.' },
      ]);
    },
  },
  {
    id: 'm8-11',
    draw(P) {
      muri(P);
      vignette(P, 0.45);
      figure(P, 'dulchae', px(P, 0.3), py(P, 0.5), unitScale(P, 0.3, 38), 'back', { crop: 38, pocket: 1 });
      figure(P, 'jaemin', px(P, 0.74), py(P, 0.5), unitScale(P, 0.3, 38), 'stand', { crop: 38, mood: 'giu' });
      speech(P, [
        { who: 'Dulchae', text: '“They sent you to America so you wouldn\'t remember anything. They kept me because someone had to be there when a signature was needed. You\'re the clean name. I\'m the used one. We\'re the same line on two sheets of paper.”' },
      ]);
    },
  },
  {
    id: 'm8-12',
    draw(P) {
      muri(P);
      vignette(P, 0.45);
      figure(P, 'dulchae', px(P, 0.3), py(P, 0.54), unitScale(P, 0.34, 38), 'back', { crop: 38, pocket: 1 });
      figure(P, 'jaemin', px(P, 0.74), py(P, 0.54), unitScale(P, 0.34, 38), 'stand', { crop: 38, mood: 'parla' });
      speech(P, [
        { who: 'Jae-min', text: '“Who kept you?”' },
        { who: 'Dulchae', text: '“The same people who send your sister money every month. Ask her which account it comes from, then look at whose name is on it.”' },
      ]);
    },
  },
  {
    // **He could shoot**: they're alone, there's nobody. He doesn't. He walks away, and doesn't
    // turn round: Jae-min watches him go, and the hand stays in his pocket to the end.
    id: 'm8-13',
    draw(P) {
      muri(P);
      vignette(P, 0.5);
      figure(P, 'dulchae', px(P, 0.26), py(P, 0.46), unitScale(P, 0.24, 38), 'back', { crop: 38, pocket: 1 });
      figure(P, 'jaemin', px(P, 0.74), py(P, 0.5), unitScale(P, 0.3, 38), 'stand', { crop: 38, mood: 'giu' });
      speech(P, [
        { note: true, text: 'He could shoot: they\'re alone, and nobody is around. He doesn\'t. He walks away.' },
        { who: 'Dulchae', text: '(his back turned, without looking round) “If you die, only one name is left on the register. And a name on its own is nobody.”' },
      ]);
    },
  },
  {
    // Jae-min alone. **Four cameras, all four pointed there**: one per corner, and the
    // cone of each reaches him. Neither of them came to this courtyard by chance.
    id: 'm8-14',
    draw(P) {
      muri(P);
      const c = { x: px(P, 0.5), y: py(P, 0.7) };
      telecamera(P, px(P, 0.08), py(P, 0.14), c);
      telecamera(P, px(P, 0.92), py(P, 0.14), c);
      telecamera(P, px(P, 0.24), py(P, 0.38), c);
      telecamera(P, px(P, 0.76), py(P, 0.38), c);
      figure(P, 'jaemin', c.x, py(P, 0.84), unitScale(P, 0.36, 50), 'stand', { crop: 50, mood: 'giu' });
      vignette(P, 0.5);
      speech(P, [{ note: true, text: 'Neither of them came to this yard by chance.' }]);
    },
  },
];

// --- the mission ----------------------------------------------------------------------------------

export const M8 = {
  id: 'm8',
  title: 'The Face in the Crowd',
  hangul: '인파 속의 얼굴',
  act: 2,
  _d: null,
  _folla: [],

  prepare(game) {
    const s = sites(game);
    // At eleven in the morning the 피시방 isn't open: the story opens it, as M1 does with the 당구장.
    if (s.pc) game.shops.hold(s.pc.id);
  },

  phases: [
    {
      // **A number that isn't in the contacts**, and something it knows: what he has eaten. The script
      // says it like that, and the player has no way of understanding how.
      id: 'messaggio',
      hint: 'A message from an unknown number',
      enter(ctx) {
        ctx.unmark();
        ctx.talk([
          { who: 'Unknown number', text: '“You don\'t know me. This morning you ate a 삼각김밥 standing up outside a 편의점.”' },
          { who: 'Unknown number', text: '“I\'m not following you: I just have your face, nine times over. Come to the Hongdae 피시방.”' },
        ], () => ctx.next());
      },
    },

    {
      id: 'viaggio-pc',
      hint: 'The Hongdae 피시방',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.pc) { ctx.next(); return; }
        ctx.mark(s.pc.x, s.pc.y, { label: '피시방' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !s.pc) return;
        if (dist(pl.x, pl.y, s.pc.x, s.pc.y) < ARRIVO) ctx.next();
      },
    },

    {
      // Eleven o'clock. **It doesn't open earlier**: as in M6, whoever arrives at three in the afternoon waits for
      // opening time without watching the clock turn.
      id: 'mattina',
      hint: 'Wait for 11:00: Mi-rae doesn\'t open before then',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pc.x, s.pc.y, { label: '피시방' });
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait for the morning', reach: 220,
          x: s.pc.x, y: s.pc.y,
          run: (c) => {
            c.waitUntil(MATTINA);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const h = ctx.game.dayCycle.hour;
        if (h >= MATTINA_DA && h < MATTINA_A) ctx.next();
      },
    },

    {
      id: 'pcbang',
      hint: 'The Hongdae 피시방',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.mark(s.pc.x, s.pc.y, { label: '피시방' });
        ctx.say(`The Hongdae 피시방, ${['ground', '2nd', '3rd', '4th'][s.pc.level] || '3rd'} floor`);
        ctx.on('floorShown', (shop, idx) => {
          if (shop.id === s.pc.id && idx === s.pc.level) ctx.next();
        });
        const it = game.shops.active;
        if (it && it.shop.id === s.pc.id && it.cur === s.pc.level) ctx.next();
      },
    },

    panelPhase('m8-apertura', APERTURA),

    {
      id: 'viaggio',
      hint: 'Myeongdong, two in the afternoon',
      enter(ctx) {
        const s = sites(ctx.game);
        const g = s.giro;
        if (!g) { ctx.next(); return; }
        const b = g.block;
        ctx.mark(b.x + b.w / 2, b.y + b.h / 2, { label: '명동' });
        // The 피시방 goes back to its own hours: whoever is inside stays, but from tonight it's an ordinary venue.
        if (s.pc) ctx.game.shops.release(s.pc.id);
      },
      tick(dt, ctx) {
        const g = sites(ctx.game).giro;
        const pl = ctx.game.player;
        if (ctx.game.indoors || !g) return;
        const b = g.block;
        if (dist(pl.x, pl.y, b.x + b.w / 2, b.y + b.h / 2) < ARRIVO) ctx.next();
      },
    },

    {
      id: 'ora',
      hint: 'Wait for 14:00: the envelope is picked up at two',
      enter(ctx) {
        const g = sites(ctx.game).giro;
        const b = g.block;
        ctx.mark(b.x + b.w / 2, b.y + b.h / 2, { label: '명동' });
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait until it\'s time', reach: 280,
          x: b.x + b.w / 2, y: b.y + b.h / 2,
          run: (c) => {
            c.waitUntil(BUSTA);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const h = ctx.game.dayCycle.hour;
        if (h >= BUSTA - 0.2 && h < BUSTA_A) ctx.next();
      },
    },

    {
      // **No marker.** The blip goes off: the crowd is thick, and what you're looking for is a
      // red band on a black back. Dulchae walks round the block, and all around there
      // are four in black without the band.
      id: 'cerca',
      hint: 'Look for the bomber jacket with the red stripe on the back: he\'s walking round the block',
      enter(ctx) {
        const game = ctx.game;
        ctx.unmark();
        game.tail.stop();
        apparecchia(game);
        tolgo(game);
        ctx.state.t = 0;
        ctx.state.lag = 0;
        mettiFolla(game);
        mettiDulchae(game);
        game.pedGrid.rebuild(game.peds);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const d = dulchae(game);
        if (!d) { ctx.goto('cerca'); return; }
        if (game.indoors) return;
        const pl = game.player;
        if (dist(pl.x, pl.y, d.x, d.y) < IN_VISTA) {
          game.tail.begin(game, d, { label: 'the bomber jacket with the red stripe', lose: LOSE, spot: SPOT });
          ctx.next();
        }
      },
    },

    {
      // The tail. **On foot in the crowd**: the thresholds are those of a pavement. Losing him
      // is another scene (`cerca`, again); being seen, or keeping behind him to the end, is the
      // break.
      id: 'pedina',
      hint: 'Stay behind him: not too far, not too close',
      enter(ctx) {
        const game = ctx.game;
        ctx.state.t = 0;
        apparecchia(game);
        if (!game.tail.active && dulchae(game)) {
          game.tail.begin(game, dulchae(game), { label: 'the bomber jacket with the red stripe', lose: LOSE, spot: SPOT });
        }
        ctx.on('tailLost', () => {
          ctx.toast('You lost him in the crowd', 3.6);
          ctx.goto('cerca');
        });
        ctx.on('tailSpotted', () => rottura(ctx));
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const d = dulchae(game);
        if (!d) { ctx.goto('cerca'); return; }
        if (game.indoors) return;
        ctx.state.t += dt;
        // After the right amount of time, **when the door is close**, he notices anyway: a
        // perfect tail isn't a way out of the scene.
        if (ctx.state.t >= PEDINA_TEMPO && manca(game) < 520) rottura(ctx);
      },
      leave(ctx) { ctx.game.tail.stop(); },
    },

    {
      // The run. **The police arrive for him and stay on you**: two stars, and the radios
      // give the name.
      id: 'inseguimento',
      hint: 'Don\'t let him get away: follow the bomber jacket to the doorway',
      enter(ctx) {
        ctx.state.lag = 0;
        apparecchia(ctx.game);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const d = dulchae(game);
        if (!d) {
          // He has gone in (or is no longer there: a resume, another game). If he didn't go in **by himself**
          // the scene starts again from the beginning.
          if (st.dentro) { ctx.next(); return; }
          ctx.goto('cerca');
          return;
        }
        if (d.goto?.arrived) {
          // The main door closes behind him: the pedestrian leaves the scene, and the door is the blip.
          st.dentro = true;
          d.gone = true;
          const i = game.pedSystem.peds.indexOf(d);
          if (i >= 0) game.pedSystem.peds.splice(i, 1);
          M8._d = null;
          ctx.next();
          return;
        }
        if (game.indoors) return;
        const pl = game.player;
        if (dist(pl.x, pl.y, d.x, d.y) > SFUGGITO) st.lag += dt;
        else st.lag = Math.max(0, st.lag - dt * 2);
        if (st.lag > SFUGGITO_TEMPO) {
          ctx.toast('He got away from you', 3.6);
          ctx.goto('cerca');
        }
      },
    },

    {
      // The main door. **Inside is the blind courtyard** (`shops.stageShop`): when the player
      // sets foot in it, after a second to look around, the scene begins.
      id: 'portone',
      hint: 'He went through the doorway: follow him',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        apparecchia(game);
        ctx.state.dentro = true;
        ctx.state.t = 0;
        ctx.state.visto = false;
        ctx.mark(s.porta.x, s.porta.y, { label: '골목' });
        // Dulchae is already there: an interior actor, at the back of the courtyard and facing the door.
        game.actors.define('dulchae-cortile', {
          indoor: true, shop: s.porta.id, level: 0, kind: 'civil', look: 'hero', name: 'Dulchae', hangul: '둘째',
          state: 'post', role: 'keeper', angle: Math.PI / 2,
          place: (f) => ({ x: Math.round(f.w / 2), y: Math.round(f.h * 0.28) }),
        });
        ctx.on('floorShown', (shop, idx, f) => {
          if (shop.id !== s.porta.id || f.biz.id !== 'yard') return;
          // Before the panels he's untouchable, as in the street: the chance comes afterwards, when he leaves.
          for (const p of f.people) if (p.actor === 'dulchae-cortile') { p.hp = 9999; p.maxHp = 9999; }
          ctx.state.visto = true;
          ctx.state.t = 0;
          ctx.unmark();
        });
        ctx.on('shopLeave', () => { ctx.state.visto = false; ctx.state.t = 0; ctx.mark(s.porta.x, s.porta.y, { label: '골목' }); });
        const it = game.shops.active;
        if (it && it.shop.id === s.porta.id && game.shops.floor?.biz.id === 'yard') ctx.state.visto = true;
      },
      tick(dt, ctx) {
        const st = ctx.state;
        if (!st.visto || !ctx.game.indoors) return;
        st.t += dt;
        if (st.t > 1.3) ctx.next();
      },
    },

    panelPhase('m8-chiusura', CHIUSURA),

    {
      // **The first chance** (`story/dulchae.js`). Board 9: “Dulchae could shoot. He doesn't. He
      // walks away.” And he really does: he crosses the courtyard to the only door, passing next
      // to whoever came in. Now he's an ordinary man, with an ordinary man's wounds, and **the game says
      // nothing**. Reaching the door he vanishes — he doesn't go out into the street: the police are there, looking for you.
      id: 'fuori',
      hint: 'Get out of the yard: the police are outside',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.unmark();
        const f = game.shops.floor;
        const d = game.indoors && f?.biz.id === 'yard' ? f.people.find((p) => p.actor === 'dulchae-cortile' && !p.dead) : null;
        if (d) {
          d.hp = 30;
          d.maxHp = 30;
          // Two stops before the door: straight ahead of him is the medium's crate (`interiors.yard`).
          ctx.state.tappe = [
            { x: Math.round(f.w * 0.36), y: Math.round(f.h * 0.28) },
            { x: Math.round(f.w * 0.36), y: Math.round(f.h * 0.62) },
            { x: f.entry.x, y: f.entry.y - 12 },
          ];
          d.home = ctx.state.tappe.shift();
          d.baseSpeed = 58;
          ctx.state.via = true;
        } else {
          game.actors.undefine('dulchae-cortile');
        }
        ctx.on('shopLeave', (shop) => { if (shop.id === s.porta.id) ctx.next(); });
        if (!game.indoors) ctx.next();
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const f = game.shops.floor;
        if (!ctx.state.via || !game.indoors || !f) return;
        const d = f.people.find((p) => p.actor === 'dulchae-cortile');
        if (!d || d.dead) { ctx.state.via = false; return; }
        if (dist(d.x, d.y, d.home.x, d.home.y) > 16) return;
        if (ctx.state.tappe?.length) { d.home = ctx.state.tappe.shift(); return; }
        f.people.splice(f.people.indexOf(d), 1);
        game.pedGrid.rebuild(game.peds);
        game.actors.undefine('dulchae-cortile');
        ctx.state.via = false;
      },
      leave(ctx) {
        // Whoever leaves before him won't find him again: he left another way, and if dead he stays there.
        if (!ctx.game.actors.isDead('dulchae-cortile')) ctx.game.actors.undefine('dulchae-cortile');
      },
    },
  ],

  finish(game) {
    sgombera(game);
    const s = sites(game);
    if (s.pc) game.shops.release(s.pc.id);
    game.missions.setFlag('dulchae');
    game.missions.setFlag('sorella');
    game.hud.toast('인파 속의 얼굴 — complete', 3.4);
  },
};

/**
 * The break: **the other notices**. The tail switches off, he runs towards the main door
 * along the same band, and the wanted level rises — the name the radio gives is yours.
 */
function rottura(ctx) {
  const game = ctx.game;
  const d = dulchae(game);
  if (!d || !sites(game).giro) { ctx.goto('cerca'); return; }
  game.tail.stop();
  d.goto = { path: percorsoFuga(game), i: 0, loop: false, speed: CORRE };
  d.baseSpeed = CORRE;
  d.state = 'goto';
  game.wanted.add(26 - game.wanted.heat, game);
  game.audio?.ui('deny');
  ctx.toast('Police radio: “…wanted, Seo Jae-min, thirty-four, black bomber jacket with a red stripe. On foot, in 명동…”', 6);
  ctx.next();
}

