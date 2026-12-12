// M6 · “Who Signed for You” — 누가 네 이름을 썼나
//
// The script is in `docs/storia/04-atto-2.md`. The 한성개발 tower in Gangnam, **office
// hours, `14:00`**: it's the only mission that can be done only by day, and for the
// right reason — at night the building is empty and there's no point going in. It's the
// **reading** mission: seven binders, and in one a line from 1992 that overturns who
// Jae-min is without anyone lining it up on the player's behalf.
//
// It has **a time and a tail**, and writes neither:
//
//   · the time is an appointment (`ctx.waitUntil`, §5.33) as for M3: the blip leads where
//     you wait, and whoever arrives at nine in the evening spends the night and goes back in at 14:00 the
//     next day without watching the clock turn;
//   · the tail is `core/tail.js`, switched on with `game.tail.begin` and listened to with
//     `tailLost` / `tailSpotted`. It's one of the **two roads** in — the other is the
//     main door in a suit — and what failing means (the saloon comes round again, you
//     start over) is decided by this file.
//
// Two roads, because the script gives three (“the choice matters because it changes who
// sees you”) and Seoul has no rooftop to get in from:
//
//   · **the door**, with the suit bought at the 옷가게 (`HERO_OUTFITS`, `suit`): whoever
//     arrives in the bomber jacket gets the doorman's answer and ends up in the street;
//   · **the ramp**, behind one of the tower's saloons: it spawns from the car park, goes to the 편의점 in
//     Itaewon — the same Tuesday and Friday run as in M3 — and **comes back**, and when
//     it comes back the barrier lifts for it and for whoever is behind it.
//
// A tower you really go up doesn't exist (the script flags it: “It would ask for one”): Seoul's
// floor plans have at most four floors. So **the eighth and the twentieth are the
// same floor** — the office one, where the binders are — and Ryu's room is
// at the end of the corridor. The box text says “8층” because that's what's
// on the note.
import { panelPhase } from '../core/missions.js';
import { findShop, findTower, freeSpot, mandaA, arrivata } from './places.js';
import { createPed } from '../entities/pedestrians.js';
import { HERO_OUTFITS } from '../render/sprites.js';
import { dist } from '../core/math.js';
import {
  AMBER, BLOOD,
  px, py, flat, wash, vignette, glow, hash,
  sign, dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, crowd, unitScale } from '../render/pixelkit.js';

/** The appointment time: two in the afternoon. */
const APPUNTAMENTO = 14;
/** How much leeway the appointment allows before making you wait. */
const FINESTRA = 0.6;
/** At five the office has stopped seeing people: beyond that, it moves to the next morning. */
const CHIUSURA_ORE = 17;
/** How long the silence lasts after the 1992 line: the reversal has no panel. */
const SILENZIO = 3;
/** At what distance from the tower the door phase begins. */
const ARRIVO = 170;
/** How long the saloon stops at the 편의점 before going back. */
const SOSTA = 3;

function sites(game) {
  if (M6._sites) return M6._sites;
  const from = game.city.spawn;
  const conv = findShop(game, 'conv', { district: 'itaewon', near: from });
  // **The same tower as M3**, found with the same search (`places.findTower`): if
  // there were two, the envelope would go down in one building and the binders would be in another.
  const torre = findTower(game, conv || from);
  M6._sites = { conv, torre };
  return M6._sites;
}

// --- the tail, and the car being followed -----------------------------------------------

function sgomberaBerlina(game) {
  const v = M6._berlina;
  if (!v) return;
  const i = game.vehicles.indexOf(v);
  if (i >= 0) game.vehicles.splice(i, 1);
  M6._berlina = null;
}

/** Going back to an earlier phase: needed for the archive failure (§5.29 doesn't provide it). */
function torna(game, id) {
  const M = game.missions;
  const i = M.def.phases.findIndex((p) => p.id === id);
  if (i < 0) return;
  M.leavePhase(game);
  M.phase = i;
  M.enterPhase(game);
}

/** The run: from the ramp to the 편의점 and back. It starts when the player asks for it. */
function avviaGiro(ctx) {
  const game = ctx.game;
  const st = ctx.state;
  const s = sites(game);
  const meta = s.conv || game.city.spawn;
  // It comes out of the ramp, not from where you are: two blocks further on, on the nearest
  // lane, and **not** under your bumper — the tail sees you from 132 px.
  const v = mandaA(game, 'sedan', { x: s.torre.x - 260, y: s.torre.y + 140 }, meta, {
    colorIndex: 0, speed: 112, radius: 600,
  });
  if (!v) {
    // The roads don't reach it: we don't lie to the player and we don't block them. The
    // barrier just lifts.
    st.passa = true;
    ctx.toast('The ramp barrier is up', 3.2);
    return;
  }
  M6._berlina = v;
  st.via = 1;
  st.t = 0;
  game.tail.begin(game, v, { label: 'the tower\'s sedan' });
  ctx.toast('A black sedan is coming out of the ramp: follow it', 4);
}

function fallitoGiro(ctx, perche) {
  const game = ctx.game;
  game.tail.stop();
  sgomberaBerlina(game);
  ctx.toast(perche, 4);
  // **It isn't game over.** The run repeats every hour: the phase restarts and another
  // saloon comes out of the ramp when the player asks again.
  game.missions.replay(game);
}

function ammesso(ctx) {
  const game = ctx.game;
  return ctx.state.passa || HERO_OUTFITS[game.player.outfit]?.id === 'suit';
}

// --- the binders ------------------------------------------------------------------------------

/**
 * Seven documents, **three of them useless**. Four count: the first three in the script (the
 * survey, the deed of transfer, the 1992 page) and a fourth that the script in
 * `00-soggetto.md` asks for in M11 — the Act II contracts are signed by hand. To
 * move on two are enough: the survey and the page; the page **comes out only after
 * the deed of transfer**, because it's “attached as evidence” to it.
 *
 * The narrator says only verifiable things (README, rule 5): dates, numbers, names.
 */
const DOCS = [
  {
    id: 'perizia', chiave: true,
    text: 'the Myeongdong market appraisal',
    lines: () => [
      { text: 'The Myeongdong market appraisal, the one with the seals. An executive\'s signature, and a countersignature below it.' },
      { text: 'Countersigned by the private party: 서재민 · Seo Jae-min. Date: 14 September 2025.', note: 'On 14 September 2025 Jae-min was in Los Angeles.' },
    ],
  },
  {
    id: 'cessione', chiave: true,
    text: 'a deed of assignment of debts',
    lines: () => [
      { text: 'A deed of assignment of debts. Nine years ago 한성개발 bought the 황소파\'s debt ledgers.' },
      { text: 'Fourteen hundred accounts, from 1988 to 2010, paid for in cash.', note: 'The neighbourhood\'s ledger wasn\'t stolen. It was bought, with an invoice.' },
    ],
  },
  {
    id: 'pagina', chiave: true, dopo: 'cessione',
    text: 'the photocopied page attached to the deed',
    lines: () => [
      { text: 'Attached as evidence, a photocopied page from the old 황소파 ledger. Three lines. The last one:' },
      { text: '구만기 · 미수금 정리 · 유아 1 · 백호 인수' },
      { text: 'Ku Man-gi · debt settled · one child · taken over by the 백호파.' },
      { text: '황소파 ledger, 1992. Seo Jae-min is thirty-four.' },
    ],
  },
  {
    id: 'firma',
    text: 'a building contract',
    lines: () => [
      { text: 'Building contract, Hongdae. Signed in pen, not stamped. Date: 8 August.', note: 'The other five contracts in the binder are signed in pen too.' },
    ],
  },
  {
    id: 'ascensori',
    text: 'the lift maintenance records',
    lines: () => [{ text: 'Lift maintenance, second quarter. All in order.' }],
  },
  {
    id: 'mensa',
    text: 'the canteen menu',
    lines: () => [{ text: 'Staff canteen menu: rice, seaweed soup, kimchi. Fish on Thursdays.' }],
  },
  {
    id: 'condominio',
    text: 'a building meeting report',
    lines: () => [{ text: 'Building meeting report: the underground car park closes at 22:00.' }],
  },
];

const letto = (st, id) => (st.letti || []).includes(id);

/**
 * The free spot nearest an anchor that is **not** on the stairs and doesn't tread on a spot already
 * taken. `E` on the stairs is already taken (“go down to the ground floor”): a binder right in front
 * would be read at random or never read.
 */
function liberoFuoriScale(f, ancora, presi = []) {
  const scale = [f.stairUp, f.stairDown].filter(Boolean);
  const male = (p) => scale.some((q) => p.x > q.x - 60 && p.x < q.x + q.w + 60 && p.y > q.y - 60 && p.y < q.y + q.h + 60)
    || presi.some((q) => dist(q.x, q.y, p.x, p.y) < 44);
  let best = freeSpot(f, ancora);
  for (let g = 0; g < 14 && male(best); g++) {
    best = freeSpot(f, { x: ancora.x + (g % 2 ? 1 : -1) * (g + 1) * 22, y: ancora.y + 24 * ((g % 3) + 1) });
  }
  return best;
}

/**
 * Spots for the seven binders: the floor plan is generated and nobody knows where anything is, so we
 * sample around seven scattered points. **Always the same**, for the same floor plan:
 * coming back to the floor doesn't reshuffle them.
 */
function posti(f, n) {
  const ancore = [
    [0.22, 0.4], [0.5, 0.3], [0.78, 0.4], [0.2, 0.72], [0.5, 0.74], [0.8, 0.7], [0.5, 0.52],
  ];
  const out = [];
  for (let i = 0; i < n; i++) {
    const [u, v] = ancore[i % ancore.length];
    out.push(liberoFuoriScale(f, { x: f.w * u, y: f.h * v }, out));
  }
  return out;
}

function apparecchia(ctx, f) {
  const game = ctx.game;
  const st = ctx.state;
  const s = sites(game);
  const spots = posti(f, DOCS.length);
  DOCS.forEach((d, i) => {
    ctx.drop(`doc-${d.id}`);
    if (letto(st, d.id)) return;
    if (d.dopo && !letto(st, d.dopo)) return;
    ctx.point({
      id: `doc-${d.id}`,
      shop: s.torre.id,
      level: s.torre.level,
      key: 'E',
      text: `read ${d.text}`,
      reach: 48,
      x: spots[i].x,
      y: spots[i].y,
      run: (c) => {
        if (letto(c.state, d.id)) return;
        c.talk(d.lines(), () => registraLetto(c, d));
      },
    });
  });
}

/** A binder read. The one with the 1992 line closes the reading, but **in silence**. */
function registraLetto(ctx, d) {
  const game = ctx.game;
  const st = ctx.state;
  st.letti = [...(st.letti || []), d.id];
  ctx.drop(`doc-${d.id}`);
  game.audio?.ui('ok');
  if (d.id === 'cessione' && game.shops.floor) apparecchia(ctx, game.shops.floor);
  if (d.id === 'pagina') {
    // Kkachi will talk about it when the player gets into the car (call 14).
    game.kkachi.mark('riga1992', game);
  }
  const chiave = DOCS.filter((q) => q.chiave && q.id !== 'cessione');
  if (chiave.every((q) => letto(st, q.id))) {
    // The reversal. **No panel and no line**: the three numbers — the engraved
    // name, the year of the book, the age — are all on stage, and lining them up
    // would be doing it on the player's behalf. A long silence, and then the alarm.
    st.fine = 0;
    ctx.say('…');
  } else {
    const mancano = chiave.filter((q) => !letto(st, q.id)).map((q) => q.text).join(', ');
    ctx.say(`Archive binders, 8층 — still missing: ${mancano}`);
  }
}

// --- Ryu --------------------------------------------------------------------------------------

/**
 * A lone man, at the end of the corridor. Like M2's two robbers he's an ordinary pedestrian
 * placed among the floor's people: the story has no room of its own, it has a free spot
 * far from the stairs. **He isn't armed and calls nobody**: that's the whole scene.
 */
function mettiRyu(game, f) {
  const at = liberoFuoriScale(f, { x: f.w * 0.5, y: f.h * 0.2 });
  const p = createPed('office', at.x, at.y, game.actors.rng);
  p.indoor = true;
  p.armed = false;
  p.role = 'keeper';
  p.state = 'post';
  p.home = { x: at.x, y: at.y };
  p.angle = Math.PI / 2;
  p.faceA = p.angle;
  f.people.push(p);
  game.pedGrid.rebuild(game.peds);
  return p;
}

// --- the panels -----------------------------------------------------------------------------------

/** The café ceiling: a grid of panels with ceiling lights. */
function soffitto(P, x, y, w, h) {
  const ctx = P.ctx;
  ctx.fillStyle = '#d9d6cc';
  ctx.fillRect(x, y, w, h);
  const cols = 6;
  const rows = 3;
  ctx.strokeStyle = 'rgba(90,86,76,0.5)';
  ctx.lineWidth = Math.max(1, P.h * 0.003);
  for (let i = 0; i <= cols; i++) { ctx.beginPath(); ctx.moveTo(x + (w * i) / cols, y); ctx.lineTo(x + (w * i) / cols, y + h); ctx.stroke(); }
  for (let j = 0; j <= rows; j++) { ctx.beginPath(); ctx.moveTo(x, y + (h * j) / rows); ctx.lineTo(x + w, y + (h * j) / rows); ctx.stroke(); }
  for (let i = 0; i < 3; i++) {
    const lx = x + w * (0.17 + i * 0.33);
    glow(P, lx, y + h * 0.5, h * 0.7, '#fff7d8', 0.5);
    ctx.fillStyle = '#fffbe9';
    ctx.fillRect(lx - w * 0.07, y + h * 0.4, w * 0.14, h * 0.2);
  }
}

export const APERTURA = [
  {
    // The lobby from the street: glass, marble, a real tree inside. The panel says a
    // single thing, **how much this place costs** — and it says it with the tree, not with the
    // lettering. The people passing don't look at it.
    id: 'm6-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#a8c2d6', '#d4dde4', 0.5);
      // The tower: a slab of glass leaving the panel, with its mullions.
      const g = ctx.createLinearGradient(0, P.y, 0, P.y + P.h * 0.62);
      g.addColorStop(0, '#506a80');
      g.addColorStop(1, '#8fa8bc');
      ctx.fillStyle = g;
      ctx.fillRect(px(P, 0.08), py(P, -0.02), P.w * 0.84, P.h * 0.64);
      ctx.strokeStyle = 'rgba(15,25,35,0.35)';
      ctx.lineWidth = Math.max(1, P.h * 0.003);
      for (let i = 1; i < 14; i++) {
        ctx.beginPath(); ctx.moveTo(px(P, 0.08 + i * 0.06), py(P, -0.02)); ctx.lineTo(px(P, 0.08 + i * 0.06), py(P, 0.62)); ctx.stroke();
      }
      for (let j = 1; j < 7; j++) {
        ctx.beginPath(); ctx.moveTo(px(P, 0.08), py(P, j * 0.09)); ctx.lineTo(px(P, 0.92), py(P, j * 0.09)); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(px(P, 0.08), py(P, -0.02), P.w * 0.2, P.h * 0.64);
      // The sign, white, on the dark band above the lobby.
      ctx.fillStyle = '#20262e';
      ctx.fillRect(px(P, 0.08), py(P, 0.5), P.w * 0.84, P.h * 0.07);
      sign(P, '한성개발', px(P, 0.28), py(P, 0.555), { size: P.h * 0.05, color: '#eef2f8', glowR: P.h * 0.25 });
      // The lobby: marble floor and **a real tree**, with trunk and crown.
      ctx.fillStyle = '#e6e2d6';
      ctx.fillRect(px(P, 0.08), py(P, 0.57), P.w * 0.84, P.h * 0.2);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 9; i++) ctx.fillRect(px(P, 0.08 + i * 0.1), py(P, 0.57), P.w * 0.004, P.h * 0.2);
      ctx.fillStyle = '#5a4630';
      ctx.fillRect(px(P, 0.605), py(P, 0.65), P.w * 0.03, P.h * 0.12);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 2 ? '#3f7a45' : '#56934f';
        ctx.beginPath();
        ctx.arc(px(P, 0.56 + hash(i * 3.3) * 0.12), py(P, 0.61 + hash(i * 7.1) * 0.05), P.h * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
      // The revolving door on the right, and the desk on the left: dark, edge-on.
      ctx.fillStyle = '#2d3138';
      ctx.fillRect(px(P, 0.14), py(P, 0.7), P.w * 0.2, P.h * 0.06);
      ctx.strokeStyle = 'rgba(20,30,40,0.7)';
      ctx.lineWidth = Math.max(2, P.h * 0.006);
      ctx.beginPath(); ctx.arc(px(P, 0.8), py(P, 0.69), P.h * 0.06, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px(P, 0.8) - P.h * 0.06, py(P, 0.69)); ctx.lineTo(px(P, 0.8) + P.h * 0.06, py(P, 0.69)); ctx.stroke();
      // The pavement and the people passing: moving silhouettes, **nobody looks**.
      ctx.fillStyle = '#b8b4a8';
      ctx.fillRect(P.x, py(P, 0.77), P.w, P.h * 0.23);
      // The people passing: few, small, **on the two sides**, or they cover the tree, which is the subject.
      crowd(P, px(P, 0.16), py(P, 0.95), unitScale(P, 0.3, 50), 3, { pose: 'walk', tint: '#3a4150', spread: 22, seed: 11 });
      crowd(P, px(P, 0.85), py(P, 0.96), unitScale(P, 0.3, 50), 3, { pose: 'walk', tint: '#454c5b', spread: 22, seed: 4 });
      vignette(P, 0.3);
    },
  },
  {
    // Ha-eun, in plain clothes, photographing the ceiling. The panel is **her way of
    // working**: she looks up because she doesn't want to be seen looking down.
    id: 'm6-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#d8cdb4', '#8b8068', 0.7);
      soffitto(P, px(P, 0.0), py(P, 0.0), P.w, P.h * 0.15);
      // The café's glass front on the right, with the afternoon light.
      ctx.fillStyle = '#cfe0ea';
      ctx.fillRect(px(P, 0.78), py(P, 0.17), P.w * 0.22, P.h * 0.45);
      ctx.fillStyle = 'rgba(30,40,50,0.35)';
      ctx.fillRect(px(P, 0.887), py(P, 0.17), P.w * 0.008, P.h * 0.45);
      glow(P, px(P, 0.88), py(P, 0.38), P.h * 0.6, '#fff2c8', 0.22);
      ctx.fillStyle = '#7a6d55';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      // Jae-min from behind, in the foreground on the left.
      figure(P, 'jaemin', px(P, 0.14), py(P, 0.7), unitScale(P, 0.5, 38), 'back', { crop: 38 });
      // Her. The figure stands above the lines box; the raised arm holds the phone.
      const k = unitScale(P, 0.4, 30);
      const fig = figure(P, 'haeun', px(P, 0.56), py(P, 0.6), k, 'seat', { crop: 30, mood: 'parla' });
      // The arm goes up **beside the head** (the bun sticks out on the right: it passes outside)
      // and the phone is above, tilted towards the ceiling.
      ctx.fillStyle = '#4d5768';
      ctx.fillRect(fig.x + 22 * k, fig.y + 1 * k, 4 * k, 24 * k);
      ctx.fillStyle = '#26303f';
      ctx.fillRect(fig.x + 22.5 * k, fig.y + 2 * k, 3 * k, 22 * k);
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(fig.x + 22.5 * k, fig.y - 0.5 * k, 3 * k, 2.5 * k);
      ctx.save();
      ctx.translate(fig.x + 24 * k, fig.y - 4 * k);
      ctx.rotate(-0.25);
      ctx.fillStyle = '#1b1d24';
      ctx.fillRect(-3 * k, -5 * k, 6 * k, 9 * k);
      ctx.fillStyle = '#7fb2d8';
      ctx.fillRect(-2.4 * k, -4.4 * k, 4.8 * k, 7.8 * k);
      ctx.restore();
      vignette(P, 0.4);
      speech(P, [
        { who: 'Ha-eun', text: '“Seventeen years of investigations. Do you know where they end up?”' },
        { who: 'Jae-min', text: '“In the case files.”' },
        { who: 'Ha-eun', text: '“In 한성개발\'s files. To question people I first have to know who lives where, who owns what, who owes whom.”' },
      ]);
    },
  },
  {
    // **The second half of the line, on a board of its own.** A single voice and two sentences
    // were too much to fit under Ha-eun's face (§5.33: “if a panel ends up
    // full of text the line is cut, or split across two boards”). Here the screen
    // is the phone: the same ceiling, seen from inside.
    id: 'm6-3',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#1a1c22');
      const w = P.w * 0.36;
      const h = P.h * 0.56;
      const x = px(P, 0.5) - w / 2;
      const y = py(P, 0.06);
      ctx.fillStyle = '#0c0d11';
      ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
      soffitto(P, x, y, w, h);
      // The viewfinder: four corners, and the shutter button.
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = Math.max(2, P.h * 0.005);
      const c = w * 0.1;
      for (const [cx, cy, dx, dy] of [[x + 14, y + 14, 1, 1], [x + w - 14, y + 14, -1, 1], [x + 14, y + h - 14, 1, -1], [x + w - 14, y + h - 14, -1, -1]]) {
        ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
      }
      ctx.fillStyle = '#eef2f8';
      ctx.beginPath(); ctx.arc(px(P, 0.5), y + h + P.h * 0.07, P.h * 0.028, 0, Math.PI * 2); ctx.fill();
      vignette(P, 0.5);
      speech(P, [
        { who: 'Ha-eun', text: '“When I\'m done, they buy the appraisal and walk off with my finished work.” (photographs the same ceiling again) “I\'ve surveyed half of Seoul for the people who want to knock it down. I\'m their surveyor.”' },
      ]);
    },
  },
  {
    // The Hongdae site plan on the little table. **At the bottom right a single acronym**,
    // large and inside a box: it's the thing to read, and the narrator translates it
    // because it's a name (rule 5).
    id: 'm6-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#6a5a42', '#3b3023', 0.8);
      ctx.save();
      ctx.translate(px(P, 0.5), py(P, 0.5));
      ctx.rotate(-0.04);
      const w = P.w * 0.7;
      const h = P.h * 0.62;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
      ctx.fillStyle = '#e6e0d0';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeStyle = 'rgba(60,64,74,0.55)';
      ctx.lineWidth = Math.max(1, P.h * 0.004);
      for (let i = 1; i < 6; i++) {
        ctx.beginPath(); ctx.moveTo(-w / 2 + w * 0.04, -h / 2 + h * (0.1 + i * 0.14)); ctx.lineTo(w / 2 - w * 0.04, -h / 2 + h * (0.1 + i * 0.14)); ctx.stroke();
      }
      for (let i = 1; i < 9; i++) {
        ctx.beginPath(); ctx.moveTo(-w / 2 + w * (0.04 + i * 0.1), -h / 2 + h * 0.06); ctx.lineTo(-w / 2 + w * (0.04 + i * 0.1), h / 2 - h * 0.06); ctx.stroke();
      }
      ctx.font = `600 ${Math.round(P.h * 0.032)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      for (let i = 0; i < 16; i++) {
        const u = -w / 2 + w * (0.13 + (i % 8) * 0.1);
        const v = -h / 2 + h * (0.2 + Math.floor(i / 8) * 0.28);
        ctx.fillStyle = 'rgba(120,112,98,0.32)';
        ctx.fillRect(u - w * 0.035, v - h * 0.06, w * 0.07, h * 0.12);
        ctx.fillStyle = '#2b2a26';
        ctx.fillText(`${12 + i * 5}`, u, v + h * 0.03);
      }
      // The title block at the bottom right, with the acronym.
      ctx.fillStyle = '#f2eddf';
      ctx.fillRect(w / 2 - w * 0.2, h / 2 - h * 0.2, w * 0.18, h * 0.17);
      ctx.strokeStyle = BLOOD;
      ctx.lineWidth = Math.max(2, P.h * 0.006);
      ctx.strokeRect(w / 2 - w * 0.2, h / 2 - h * 0.2, w * 0.18, h * 0.17);
      ctx.font = `800 ${Math.round(P.h * 0.07)}px system-ui, sans-serif`;
      ctx.fillStyle = BLOOD;
      ctx.fillText('윤', w / 2 - w * 0.11, h / 2 - h * 0.07);
      ctx.textAlign = 'left';
      ctx.restore();
      vignette(P, 0.5);
      narrator(P, 'At the bottom of the site plan, a single set of initials: 윤 · Yoon. Hers.');
    },
  },
];

export const CHIUSURA = [
  {
    // The pavement in front of the tower. **He's the only one standing still**: people walk
    // round him and don't look at him, and it's the same way the opening cutscene said
    // “Jae-min isn't anywhere” (panel 3).
    id: 'm6-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#a9c0d2', '#cdd3d6', 0.55);
      const g = ctx.createLinearGradient(0, P.y, 0, P.y + P.h * 0.6);
      g.addColorStop(0, '#4d6679');
      g.addColorStop(1, '#8ea5b8');
      ctx.fillStyle = g;
      ctx.fillRect(px(P, 0.0), py(P, -0.02), P.w, P.h * 0.62);
      ctx.strokeStyle = 'rgba(15,25,35,0.3)';
      ctx.lineWidth = Math.max(1, P.h * 0.003);
      for (let i = 1; i < 18; i++) { ctx.beginPath(); ctx.moveTo(px(P, i * 0.058), py(P, 0)); ctx.lineTo(px(P, i * 0.058), py(P, 0.6)); ctx.stroke(); }
      ctx.fillStyle = '#b6b2a6';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.4);
      // The crowd, two rows, **crossing**; him in the middle, still, with a sheet of paper.
      crowd(P, px(P, 0.2), py(P, 0.82), unitScale(P, 0.42, 50), 4, { pose: 'walk', tint: '#454c5b', spread: 18, seed: 2 });
      crowd(P, px(P, 0.8), py(P, 0.84), unitScale(P, 0.44, 50), 4, { pose: 'walk', tint: '#3b4250', spread: 18, seed: 6 });
      const k = unitScale(P, 0.62, 44);
      figure(P, 'jaemin', px(P, 0.5), py(P, 0.97), k, 'stand', { crop: 44, mood: 'giu' });
      // The photocopy, in hand, at chest height.
      ctx.save();
      ctx.translate(px(P, 0.54), py(P, 0.62));
      ctx.rotate(0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(3, 4, P.w * 0.07, P.h * 0.12);
      ctx.fillStyle = '#d8d6cf';
      ctx.fillRect(0, 0, P.w * 0.07, P.h * 0.12);
      ctx.fillStyle = 'rgba(40,40,40,0.4)';
      for (let i = 0; i < 3; i++) ctx.fillRect(P.w * 0.008, P.h * (0.02 + i * 0.03), P.w * 0.05, P.h * 0.006);
      ctx.restore();
      vignette(P, 0.35);
    },
  },
  {
    // The 1992 line, the whole screen, **in hangul and untranslated**: the
    // narrator has already translated it in the binder, and here it's an image, not a document.
    // Three seconds, then it moves on by itself (`hold`): it's the script's “silence”.
    id: 'm6-6',
    hold: 3.2,
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#b9b6ad');
      // The grey of the photocopy: grain, and a darker band where the glass didn't touch.
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = `rgba(30,30,30,${hash(i * 1.9) * 0.1})`;
        ctx.fillRect(px(P, hash(i * 3.1)), py(P, hash(i * 7.7)), P.w * 0.012, 2);
      }
      ctx.fillStyle = 'rgba(40,40,40,0.18)';
      ctx.fillRect(P.x, P.y, P.w * 0.05, P.h);
      // The first two lines: bars of ink, **unreadable** (they aren't the plot).
      ctx.fillStyle = 'rgba(35,35,35,0.4)';
      ctx.fillRect(px(P, 0.12), py(P, 0.2), P.w * 0.62, P.h * 0.035);
      ctx.fillRect(px(P, 0.12), py(P, 0.3), P.w * 0.5, P.h * 0.035);
      // The last one, large.
      ctx.fillStyle = '#17171a';
      ctx.font = `800 ${Math.round(P.h * 0.1)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('구만기 · 미수금 정리', px(P, 0.5), py(P, 0.58));
      ctx.fillText('유아 1 · 백호 인수', px(P, 0.5), py(P, 0.76));
      ctx.textAlign = 'left';
      vignette(P, 0.4);
    },
  },
  {
    // The dial. Jae-min's two lines and 까치's two fit in **a single
    // board** because they're four short lines: the last is the line R2 stages.
    id: 'm6-7',
    bed: { kkachi: 0.03 },
    draw(P) {
      flat(P, '#080b10');
      glow(P, px(P, 0.5), py(P, 0.3), P.h * 0.5, AMBER, 0.14);
      dial(P, px(P, 0.16), py(P, 0.14), P.w * 0.68, P.h * 0.26, {
        from: 90, to: 93, mark: 91.45, label: '91.45',
      });
      speech(P, [
        { who: 'Jae-min', text: '“You knew.”' },
        { who: '91.45', kkachi: true, text: '“I know what was said out loud.”' },
        { who: 'Jae-min', text: '“And was it said out loud that I was bought?”' },
        { who: '91.45', kkachi: true, text: '“Once. In the kitchen. The radio was on.”' },
      ]);
    },
  },
];

// --- the mission ------------------------------------------------------------------------------------

export const M6 = {
  id: 'm6',
  title: 'Who Signed for You',
  hangul: '누가 네 이름을 썼나',
  act: 2,
  _berlina: null,

  phases: [
    {
      // Ha-eun leaves a note on the windscreen: a floor and a time, no signature. You
      // find it by getting into the car, and there's no other way to find it.
      id: 'biglietto',
      hint: 'A note on the windscreen — get in the car',
      enter(ctx) {
        ctx.unmark();
        const go = () => {
          ctx.talk([
            { text: 'There\'s a note folded in four on the windscreen. One line in pen, unsigned: 8층 · 14:00. Eighth floor, two in the afternoon.' },
            { text: 'On the back, the address of the 한성개발 tower.' },
          ], () => ctx.next());
        };
        if (ctx.game.player.vehicle) { go(); return; }
        ctx.on('enterVehicle', go);
      },
    },

    {
      id: 'torre',
      hint: 'The 한성개발 tower, in Gangnam — at 14:00',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.torre) { ctx.next(); return; }
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !s.torre) return;
        if (dist(pl.x, pl.y, s.torre.x, s.torre.y) < ARRIVO) ctx.next();
      },
    },

    {
      // The appointment. **Office hours**: whoever arrives after five or before lunch
      // stands there and lets the remaining time pass (`ctx.waitUntil`). Whoever failed the archive
      // by shooting has to wait **for the next day**, not the next time it's 14:00.
      id: 'ora',
      hint: 'Wait for 14:00 — office hours',
      enter(ctx) {
        const s = sites(ctx.game);
        if (s.torre) ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
        ctx.point({
          id: 'aspetta',
          key: 'F',
          onFoot: false,
          text: 'wait until it\'s time',
          reach: 210,
          x: s.torre ? s.torre.x : ctx.game.player.x,
          y: s.torre ? s.torre.y : ctx.game.player.y,
          run: (c) => {
            c.waitUntil(APPUNTAMENTO);
            const dc = c.game.dayCycle;
            if (c.state.chiuso !== undefined && dc.day <= c.state.chiuso) dc.advance(24);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const dc = ctx.game.dayCycle;
        const st = ctx.state;
        const aperto = st.chiuso === undefined || dc.day > st.chiuso;
        if (aperto && dc.hour >= APPUNTAMENTO - FINESTRA && dc.hour < CHIUSURA_ORE) ctx.next();
      },
    },

    panelPhase('m6-apertura', APERTURA),

    {
      id: 'ingresso',
      hint: 'The tower: through the front door in a suit, or through the car park behind a sedan',
      enter(ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const s = sites(game);
        if (!s.torre) { ctx.next(); return; }
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
        st.passa = false;
        st.via = 0;
        st.cacciato = false;
        game.tail.stop();
        sgomberaBerlina(game);

        // **The ramp.** One of the tower's saloons goes out, makes a pick-up and comes back; whoever is
        // behind it goes in with it. It's the second time the player does that run.
        ctx.point({
          id: 'rampa',
          key: 'E',
          onFoot: false,
          text: 'wait for one of the tower\'s sedans and follow it',
          reach: 190,
          x: s.torre.x,
          y: s.torre.y,
          run: (c) => { if (!c.state.via) avviaGiro(c); },
        });

        ctx.on('floorShown', (shop, idx) => {
          if (shop.id !== s.torre.id) return;
          // **The door**: without a suit and without a saloon in front, the doorman doesn't let you
          // go up. You're back in the street on the next frame: taking the player out from
          // inside the event that put them in would leave `shops.enter` half done.
          if (!ammesso(ctx)) { st.cacciato = true; return; }
          if (idx === s.torre.level) ctx.next();
        });
        ctx.on('tailLost', () => fallitoGiro(ctx, 'You lost sight of it'));
        ctx.on('tailSpotted', () => fallitoGiro(ctx, 'It saw you: nobody is waiting for you'));
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const s = sites(game);
        if (st.cacciato && game.shops.active) {
          st.cacciato = false;
          game.shops.leave(game);
          ctx.talk([
            { who: 'Doorman', text: '“Are you expected?”' },
            { who: 'Jae-min', text: '“On the eighth.”' },
            { who: 'Doorman', text: '“Not in that jacket. You go up to the eighth in a suit, or through the car park.”' },
          ]);
          return;
        }
        const v = M6._berlina;
        if (!v || !s.torre) return;
        if (st.via === 1) {
          // Outbound: until it has reached the 편의점 nothing happens.
          const meta = s.conv || game.city.spawn;
          if (!arrivata(v, meta)) return;
          st.via = 2;
          st.t = 0;
          if (v.ai) { v.ai.arrived = false; v.ai.arrive = null; v.ai.plan = null; }
        } else if (st.via === 2) {
          // Stop: three seconds stationary, and then it sets off towards the tower.
          st.t += dt;
          if (st.t < SOSTA) return;
          st.via = 3;
          if (!game.traffic.sendTo(v, s.torre.x, s.torre.y, game)) {
            game.tail.stop();
            sgomberaBerlina(game);
            st.passa = true;
            ctx.toast('The ramp barrier is up', 3.2);
          }
        } else if (st.via === 3) {
          if (!arrivata(v, s.torre)) return;
          // **It goes down the ramp and disappears.** Behind it the barrier stays up.
          game.tail.stop();
          sgomberaBerlina(game);
          st.via = 4;
          st.passa = true;
          ctx.toast('The barrier rises for the sedan, and for whoever follows it', 3.6);
        }
      },
      leave(ctx) {
        ctx.game.tail.stop();
        sgomberaBerlina(ctx.game);
      },
    },

    {
      // The reading. Here the game **slows down**: seven binders on the floor, three useless.
      id: 'archivio',
      hint: 'Contracts archive, 8층 — seven binders',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.letti = ctx.state.letti || [];
        delete ctx.state.fine;
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
        const place = (shop, idx, f) => {
          if (shop.id === s.torre.id && idx === s.torre.level) apparecchia(ctx, f);
        };
        ctx.on('floorShown', place);
        const it = game.shops.active;
        if (it && game.shops.floor) place(it.shop, it.cur, game.shops.floor);
      },
      tick(dt, ctx) {
        if (controllaTorre(ctx)) return;
        if (ctx.state.fine === undefined) return;
        // **The silence after the 1992 line.** No panel, no line, no
        // music: the player still has the binder in hand.
        ctx.state.fine += dt;
        if (ctx.state.fine >= SILENZIO) ctx.next();
      },
    },

    {
      // The alarm goes off, and not through the player's fault. The narrator says only what
      // can be seen from the floor: where it's ringing, and what the lifts do.
      id: 'allarme',
      hint: 'The alarm has gone off',
      enter(ctx) {
        const game = ctx.game;
        game.audio?.ui('deny');
        ctx.talk([
          { text: 'An alarm, from the ground floor. All the lifts go down, and only one comes up.' },
        ], () => ctx.next());
      },
    },

    {
      id: 'stanza',
      hint: 'At the end of the corridor a door has been left open',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.ryu = null;
        const stage = (shop, idx, f) => {
          if (shop.id !== s.torre.id || idx !== s.torre.level) return;
          const p = mettiRyu(game, f);
          ctx.drop('ryu');
          ctx.point({
            id: 'ryu', shop: s.torre.id, level: s.torre.level, key: 'E', text: 'go into the room with the open door',
            reach: 64, x: p.x, y: p.y + 24,
            run: (c) => {
              c.talk([
                { text: '류광호 · Ryu Gwang-ho, chairman of 한성개발.' },
                { who: 'Ryu', text: '“You\'re shorter than I imagined.”' },
                { who: 'Jae-min', text: '“Have we met?”' },
                {
                  who: 'Ryu',
                  text: '“You\'ve been signing our papers for twelve years, Mr Seo. Always bottom right, and never reading the second page.” (puts his glasses back on) “Take the service lift. The big one has cameras, and I\'d rather not have to send people looking for you.”',
                  note: 'He took his glasses off for the first sentence and put them back on for the last.',
                },
              ], () => c.next());
            },
          });
        };
        ctx.on('floorShown', stage);
        const it = game.shops.active;
        if (it && game.shops.floor) stage(it.shop, it.cur, game.shops.floor);
      },
      tick(dt, ctx) { controllaTorre(ctx); },
    },

    {
      id: 'uscita',
      hint: 'The service lift: get out of the tower',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const game = ctx.game;
        if (controllaTorre(ctx)) return;
        if (game.indoors) return;
        if (dist(game.player.x, game.player.y, s.torre.x, s.torre.y) > 120) ctx.next();
      },
    },

    panelPhase('m6-chiusura', CHIUSURA),
  ],

  finish(game) {
    sgomberaBerlina(game);
    game.tail.stop();
    game.hud.toast('누가 네 이름을 썼나 — complete', 3.4);
  },
};

/**
 * **Shooting inside the tower** closes the archive for the game day: three stars
 * while you're inside, and you go back to the appointment phase, with the day marked in the
 * notebook. It isn't a death and doesn't replay the panels (`seen`): you just go back in.
 */
function controllaTorre(ctx) {
  const game = ctx.game;
  const s = sites(game);
  const it = game.shops.active;
  if (!game.indoors || !it || it.shop.id !== s.torre.id || game.wanted.level < 3) return false;
  ctx.state.chiuso = game.dayCycle.day;
  delete ctx.state.fine;
  ctx.toast('The archive is closed for today: come back tomorrow at 14:00', 4.4);
  torna(game, 'ora');
  return true;
}
