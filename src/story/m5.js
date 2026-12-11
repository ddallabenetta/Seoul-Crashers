// M5 · “The Yellow Ox's Yard” — 황소의 마당
//
// The script is in `docs/storia/04-atto-2.md`. A yard in Gangnam, early
// afternoon, clear sky: Pyo Man-deok doesn't lend money — he lends **a month in which nobody
// comes knocking** — and in return he wants back three yards he let the 철마파 take
// from him.
//
// This mission **writes nothing of what a `claim` does** (§5.31): the tag on
// the ground, the stall that changes trade, the envelope set aside and the save
// belong to `turfs.claim`. What M5 does is **count to three** and choose how
// each one is reached. Of the script's three roads the first two are already city
// mechanics — clearing the yard and staying in it six seconds (`force`), buying out the
// yard boss (`deal`) — and the third, **taking their work away**, is a phase of this
// mission that ends with a `claim` (`work`):
//
//   · three cars appear in the yard, stationary, ones the 철마파 was stripping;
//   · whoever takes them away and **resells** them (at the 전당포, or at a 철마파 stall: it's the same
//     `sellVehicle`, which since §5.40 sends `vehicleSold` on the bus) removes them from the yard;
//   · at the third the yard is left without work and the owner leaves by himself.
//
// Three choices that aren't in the script, and must be declared:
//
//   · **the three yards don't exist as “the 철마파's”.** Seoul has only one belonging to that
//     gang (the seed is what it is, and the grid isn't touched): the other two the story
//     calls “the 철마파's” are the two 흑사파 ones, and the 철마파 takes them **at the start
//     of the mission**, with a `claim` of type `war` — the same a war
//     between gangs would make. It's the same thing Pyo says (“I let them take them”) and it doesn't
//     cost an `rng`;
//   · **Pyo doesn't pay in cash**, and the script says “I won't give you money”: what
//     he “pays” is the extension, a receipt (flag `proroga`). No mission reads it
//     yet: it's a story fact like `busta` and `bara`;
//   · **Pyo's yard is where the seed puts it**, which in Seoul is Myeongdong and not
//     Gangnam as the script says: the story searches, it doesn't place (§5.29).
import { panelPhase } from '../core/missions.js';
import { findShop, findTurf } from './places.js';
import { PLAYER_GANG } from '../entities/turfs.js';
import { createVehicle } from '../entities/vehicle.js';
import { dist } from '../core/math.js';
import {
  px, py, wash, vignette, glow, hexA, hash,
  block, sign, narrator, speech,
} from '../render/panelkit.js';
import { figure, head, crowd, unitScale } from '../render/pixelkit.js';

/** The yards to take back: the number the mission counts on. */
const CORTILI = 3;
/** How many cars “to strip” stand inside each 철마파 yard. */
const AUTO_PER_CORTILE = 3;
/** At what distance from the yard the cars spawn. Closer than this you can't see them spawn. */
const RAGGIO_AUTO = 900;
/** Where the scene with Pyo starts. */
const INGRESSO = 170;
/** How far you need to get from the yard for the boy to wave at you. */
const USCITA = 210;
/** How many times you can die in the yards phase before Pyo notices. */
const MORTI_PER_PYO = 3;
const KINDS = ['sedan', 'hatch', 'suv'];

function sites(game) {
  if (M5._sites) return M5._sites;
  const from = game.city.spawn;
  // The same 당구장 as in M1 and R1: Chun-sik is there, and that's where Act I ends.
  const pool = findShop(game, 'billiards', { district: 'hongdae', near: from });
  const pyo = findTurf(game, 'hwangso', from);
  M5._sites = { pool, pyo };
  return M5._sites;
}

// --- the three yards -------------------------------------------------------------------

/**
 * Those that **could** be the 철마파's: born to another gang that is neither the
 * White Tiger (those don't answer to Jae-min, §5.31) nor the Yellow Ox (that's
 * Pyo's yard). They're sorted by distance from Pyo: there are three, and the choice is remembered in the
 * mission's notebook, so a resume or a load doesn't change one of them.
 */
function candidati(game) {
  const s = sites(game);
  return (game.city.turfs || [])
    .filter((t) => game.city.areaAt?.(t.cx, t.cy)?.id === 'seoul'
      && t.gang0 !== 'baekho' && t.gang0 !== 'hwangso' && t !== s.pyo?.turf)
    .sort((a, b) => (s.pyo ? dist(a.cx, a.cy, s.pyo.x, s.pyo.y) - dist(b.cx, b.cy, s.pyo.x, s.pyo.y) : 0));
}

function scegli(game, st) {
  if (st.targets) return;
  st.targets = candidati(game).slice(0, CORTILI).map((t) => t.key);
}

function bersagli(game, st) {
  return (st.targets || []).map((k) => game.city.turfs.find((t) => t.key === k)).filter(Boolean);
}

const presa = (st, key) => (st.presi || []).includes(key);

/** The yard nearest `pl` among those that remain. */
function prossimo(game, st) {
  const pl = game.player;
  let best = null;
  let bestD = Infinity;
  for (const t of bersagli(game, st)) {
    if (presa(st, t.key)) continue;
    const d = dist(pl.x, pl.y, t.cx, t.cy);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

/** The blip on the nearest remaining yard: the §3 decision, with three targets. */
function mira(ctx) {
  const t = prossimo(ctx.game, ctx.state);
  if (!t) return;
  ctx.mark(t.cx, t.cy, { label: '철마파' });
  const n = (ctx.state.presi || []).length;
  ctx.say(`Three 철마파 yards: by force, by buying them or by taking their cars — ${n}/${CORTILI}`);
}

// --- the cars to strip (the third road) --------------------------------------------------

/** Removes the cars the player hasn't touched. A mission leaves no scrap metal behind. */
function sgombera(game, key = null) {
  for (const k of Object.keys(M5._auto)) {
    if (key && k !== key) continue;
    for (const v of M5._auto[k]) {
      if (v.driver === 'player') continue;
      const i = game.vehicles.indexOf(v);
      if (i >= 0) game.vehicles.splice(i, 1);
    }
    delete M5._auto[k];
  }
}

/**
 * The cars stationary in the yard, between the two sides and **never in the same place**: three
 * silhouettes in a row in the middle, the kind that keep a gang in work. They spawn
 * when the player approaches, and if one is wrecked or abandoned far away another
 * spawns until three have been **sold**: the count is of sales,
 * not of cars, or whoever destroys one would be left with no way to finish.
 */
function curaAuto(ctx) {
  const game = ctx.game;
  const st = ctx.state;
  const pl = game.player;
  if (game.indoors) return;
  st.pezzi = st.pezzi || {};
  for (const t of bersagli(game, st)) {
    if (presa(st, t.key) || dist(pl.x, pl.y, t.cx, t.cy) > RAGGIO_AUTO) continue;
    const vive = (M5._auto[t.key] || []).filter((v) => !v.dead && game.vehicles.includes(v));
    M5._auto[t.key] = vive;
    const manca = AUTO_PER_CORTILE - (st.pezzi[t.key] || 0) - vive.length;
    for (let i = 0; i < manca; i++) {
      // The first free spot: if the first was taken away, the new one doesn't spawn
      // inside the second.
      let slot = 0;
      while (slot < 3 && vive.some((v) => !v.driver && Math.abs(v.x - (t.cx + (slot - 1) * 40)) < 22)) slot++;
      const v = createVehicle(KINDS[slot % KINDS.length], t.cx + (slot - 1) * 40, t.cy + 4, Math.PI / 2, 2 + slot * 3);
      // Stationary and **protected from streaming**: the same pact as a story car
      // (`traffic.spawnScripted`). The handbrake keeps it there until someone gets in.
      v.driver = null;
      v.handbrake = true;
      v.protect = true;
      v._chop = t.key;
      game.vehicles.push(v);
      vive.push(v);
    }
  }
}

// --- the panels -------------------------------------------------------------------------

/** A striped awning, seen from the front: the panel's yellow patch. */
function tenda(P, u, v, w, h, lit = 1) {
  const ctx = P.ctx;
  const x = px(P, u);
  const y = py(P, v);
  const n = 10;
  const sw = (P.w * w) / n;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? '#d9a82c' : '#f3d45f';
    // The scalloped edge: a semicircle under each stripe.
    ctx.fillRect(x + i * sw, y, sw + 1, P.h * h);
    ctx.beginPath();
    ctx.arc(x + i * sw + sw / 2, y + P.h * h, sw / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = `rgba(30,16,0,${0.2 * lit})`;
  ctx.fillRect(x, y + P.h * h * 0.78, P.w * w, P.h * h * 0.22);
}

/** The pedestal fan: the blades turn with the panel's time. */
function ventilatore(P, u, v, s) {
  const ctx = P.ctx;
  const x = px(P, u);
  const y = py(P, v);
  ctx.fillStyle = '#4a4e57';
  ctx.fillRect(x - s * 0.04, y, s * 0.08, s * 1.25);
  ctx.fillRect(x - s * 0.28, y + s * 1.22, s * 0.56, s * 0.06);
  ctx.fillStyle = '#2b2e35';
  ctx.beginPath();
  ctx.arc(x, y, s * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b7380';
  const a0 = P.t * 9;
  for (let i = 0; i < 4; i++) {
    const a = a0 + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, s * 0.42, a, a + 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#99a2b0';
  ctx.beginPath();
  ctx.arc(x, y, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

/** The hand fan. `r` is the radius, `open` how open it is (1 = half disc). */
function ventaglio(P, x, y, r, open = 0.9, tilt = 0) {
  const ctx = P.ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const half = (Math.PI * open) / 2;
  const a0 = -Math.PI / 2 - half;
  const a1 = -Math.PI / 2 + half;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.moveTo(4, 5);
  ctx.arc(4, 5, r, a0, a1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ead9a2';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, a0, a1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,76,28,0.75)';
  ctx.lineWidth = Math.max(1.2, r * 0.018);
  for (let i = 0; i <= 9; i++) {
    const a = a0 + ((a1 - a0) * i) / 9;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.strokeStyle = '#7a4a1c';
  ctx.lineWidth = Math.max(2, r * 0.04);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.985, a0, a1);
  ctx.stroke();
  // The ox, in two strokes: a yellow-ochre mark on the fan, not a drawing.
  ctx.fillStyle = 'rgba(150,100,20,0.85)';
  ctx.font = `800 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('황소', 0, -r * 0.5);
  ctx.textAlign = 'left';
  ctx.restore();
}

/** A glass seen at three-quarters. `pieno` fills it with clear liquid. */
function bicchiere(P, u, v, s, pieno) {
  const ctx = P.ctx;
  const x = px(P, u);
  const y = py(P, v);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + s * 0.18, y + s * 0.52, s * 0.52, s * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(205,225,235,0.55)';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.42, y - s * 0.5);
  ctx.lineTo(x + s * 0.42, y - s * 0.5);
  ctx.lineTo(x + s * 0.32, y + s * 0.5);
  ctx.lineTo(x - s * 0.32, y + s * 0.5);
  ctx.closePath();
  ctx.fill();
  if (pieno) {
    ctx.fillStyle = 'rgba(220,240,235,0.85)';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.37, y - s * 0.12);
    ctx.lineTo(x + s * 0.37, y - s * 0.12);
    ctx.lineTo(x + s * 0.32, y + s * 0.5);
    ctx.lineTo(x - s * 0.32, y + s * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillRect(x - s * 0.3, y - s * 0.46, s * 0.06, s * 0.82);
  ctx.strokeStyle = 'rgba(235,245,250,0.8)';
  ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.5, s * 0.42, s * 0.1, 0, 0, Math.PI * 2);
  ctx.stroke();
}

/**
 * The photograph: a man in his thirties with a child in his arms. **He has no
 * scars**, and it's the only thing the narrator says about him — so the right
 * cheek is visible, and it's clean. Deliberately small: it's a photo inside a fan.
 */
function foto(P, x, y, w, h, tilt = 0) {
  const ctx = P.ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
  ctx.fillStyle = '#eee6d2';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const m = w * 0.07;
  const iw = w - m * 2;
  const ih = h - m * 2.8;
  const ix = -w / 2 + m;
  const iy = -h / 2 + m;
  // The backdrop of a 1992 photo studio: a faded light-blue cloth.
  const g = ctx.createLinearGradient(0, iy, 0, iy + ih);
  g.addColorStop(0, '#8fa6b8');
  g.addColorStop(1, '#6b8296');
  ctx.fillStyle = g;
  ctx.fillRect(ix, iy, iw, ih);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ix, iy, iw, ih);
  ctx.clip();
  const sub = { ctx, x: ix, y: iy, w: iw, h: ih, t: P.t };
  const k = Math.max(1, Math.floor((ih * 0.5) / 24));
  // The shoulders, then the head; the child is held in his arms, in front of his chest, smaller.
  ctx.fillStyle = '#6b5a3a';
  ctx.fillRect(ix + iw * 0.14, iy + ih * 0.66, iw * 0.72, ih * 0.4);
  head(sub, 'kumangi', ix + iw * 0.42, iy + ih * 0.1, k, { mood: 'ride' });
  ctx.fillStyle = '#e8d58a';
  ctx.fillRect(ix + iw * 0.6, iy + ih * 0.78, iw * 0.26, ih * 0.3);
  head(sub, 'bambino', ix + iw * 0.72, iy + ih * 0.44, Math.max(1, Math.floor(k * 0.8)), { mood: 'fermo' });
  ctx.restore();
  ctx.fillStyle = 'rgba(255,240,200,0.12)';
  ctx.fillRect(ix, iy, iw, ih);
  ctx.restore();
}

export const APERTURA = [
  {
    // The yard. The panel says a single thing: **there are six men and nobody
    // talks**. The table under the awning is laid and the chair is empty: Pyo hasn't
    // sat down yet, and when he does the next panel is all his.
    id: 'm5-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#a9c4d8', '#d7d2b6', 0.55);
      // The buildings around the yard: façades by day, windows dark.
      block(P, px(P, 0.0), py(P, 0.02), P.w * 0.26, P.h * 0.62, '#7a766c');
      block(P, px(P, 0.74), py(P, 0.0), P.w * 0.26, P.h * 0.66, '#6f6c62');
      block(P, px(P, 0.26), py(P, 0.14), P.w * 0.48, P.h * 0.5, '#8a8576');
      ctx.fillStyle = 'rgba(40,36,28,0.35)';
      for (let i = 0; i < 6; i++) ctx.fillRect(px(P, 0.3 + i * 0.07), py(P, 0.2), P.w * 0.04, P.h * 0.07);
      // The ground: packed concrete and the painted yellow tag, barely readable.
      ctx.fillStyle = '#a49d88';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      sign(P, '황소파', px(P, 0.5), py(P, 0.9), { size: P.h * 0.09, color: '#d9a82c', glowR: 1 });
      // The awning, and in its shade the little table.
      tenda(P, 0.3, 0.2, 0.4, 0.09);
      ctx.fillStyle = 'rgba(40,30,0,0.22)';
      ctx.fillRect(px(P, 0.3), py(P, 0.29), P.w * 0.4, P.h * 0.33);
      ctx.fillStyle = '#5a4630';
      ctx.fillRect(px(P, 0.42), py(P, 0.5), P.w * 0.16, P.h * 0.04);
      ctx.fillRect(px(P, 0.43), py(P, 0.54), P.w * 0.012, P.h * 0.1);
      ctx.fillRect(px(P, 0.565), py(P, 0.54), P.w * 0.012, P.h * 0.1);
      // The empty chair, from behind, with a yellow cushion.
      ctx.fillStyle = '#3d3a33';
      ctx.fillRect(px(P, 0.46), py(P, 0.52), P.w * 0.07, P.h * 0.025);
      ctx.fillRect(px(P, 0.465), py(P, 0.41), P.w * 0.012, P.h * 0.12);
      ctx.fillRect(px(P, 0.52), py(P, 0.41), P.w * 0.012, P.h * 0.12);
      ctx.fillStyle = '#e0b53a';
      ctx.fillRect(px(P, 0.463), py(P, 0.495), P.w * 0.07, P.h * 0.03);
      ventilatore(P, 0.82, 0.38, P.h * 0.12);
      // Six men, in two groups of three, at a distance: **none is turned towards the
      // table**, and that's where you read that they're waiting.
      const k = unitScale(P, 0.38, 50);
      crowd(P, px(P, 0.17), py(P, 0.88), k, 3, { tint: '#3c3020', spread: 15, seed: 5 });
      crowd(P, px(P, 0.8), py(P, 0.9), k, 3, { tint: '#3c3020', spread: 15, seed: 8 });
      vignette(P, 0.32);
    },
  },
  {
    // Pyo. The body is in the background and the fan in the foreground: what the
    // panel must make readable is **how he holds his hands**, not the face — the face
    // is half closed by the eyelids, and that's already the whole character.
    id: 'm5-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#e8cf7a', '#9a7b34', 0.7);
      tenda(P, 0.0, 0.0, 1.0, 0.1);
      glow(P, px(P, 0.74), py(P, 0.2), P.h * 0.6, '#fff3b8', 0.2);
      ctx.fillStyle = '#7b6a46';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      // Jae-min, **from behind in the foreground**, on the left: what Pyo sees.
      figure(P, 'jaemin', px(P, 0.13), py(P, 0.7), unitScale(P, 0.5, 38), 'back', { crop: 38 });
      // Him, seated. Above the lines box: it has three voices and a narrator.
      figure(P, 'pyo', px(P, 0.76), py(P, 0.58), unitScale(P, 0.42, 30), 'seat', { crop: 30, mood: 'parla' });
      ventaglio(P, px(P, 0.6), py(P, 0.52), P.h * 0.15, 0.9, 0.15);
      vignette(P, 0.38);
      narrator(P, '표만덕 · Pyo Man-deok, 66. He has been lending money in Gangnam for thirty-four years.\n황소파, the Yellow Ox: loan sharking.');
      speech(P, [
        { who: 'Pyo', text: '“The dog that comes back to the village barks with the wrong accent.”' },
        { who: 'Jae-min', text: '“That\'s not how the proverb goes.”' },
        { who: 'Pyo', text: '(pleased) “No. But you know that, and that\'s something.”' },
        { text: 'He gets them wrong on purpose. It\'s how he counts who is really listening.', note: true },
      ]);
    },
  },
  {
    // The little table, two hands' breadth from the eyes. **Two glasses and a bottle that
    // fills only one**: the whole scene is here, and carries no text — whoever has understood it has
    // already understood Pyo.
    id: 'm5-3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#6b5238', '#3d2e1d', 0.8);
      // The table boards, in flat perspective.
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,230,180,0.05)';
        ctx.fillRect(P.x, py(P, i * 0.17), P.w, P.h * 0.17);
        ctx.fillStyle = 'rgba(20,12,4,0.5)';
        ctx.fillRect(P.x, py(P, i * 0.17), P.w, Math.max(2, P.h * 0.008));
      }
      glow(P, px(P, 0.5), py(P, 0.4), P.h * 0.75, '#ffe9a8', 0.22);
      bicchiere(P, 0.36, 0.62, P.h * 0.2, false);
      bicchiere(P, 0.64, 0.62, P.h * 0.2, true);
      // The bottle, tilted over the right-hand glass, and the thread of liquid.
      ctx.save();
      ctx.translate(px(P, 0.7), py(P, 0.22));
      ctx.rotate(-0.62);
      ctx.fillStyle = '#2f6b4a';
      ctx.fillRect(-P.w * 0.03, -P.h * 0.08, P.w * 0.06, P.h * 0.34);
      ctx.fillRect(-P.w * 0.012, -P.h * 0.2, P.w * 0.024, P.h * 0.13);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(-P.w * 0.024, -P.h * 0.05, P.w * 0.008, P.h * 0.26);
      ctx.restore();
      ctx.strokeStyle = 'rgba(220,240,235,0.7)';
      ctx.lineWidth = Math.max(2, P.h * 0.007);
      ctx.beginPath();
      ctx.moveTo(px(P, 0.61), py(P, 0.38));
      ctx.lineTo(px(P, 0.635), py(P, 0.53));
      ctx.stroke();
      // The hand holding the bottle: a yellow sleeve, and the back of the hand.
      ctx.fillStyle = '#b8942f';
      ctx.fillRect(px(P, 0.76), py(P, 0.0), P.w * 0.12, P.h * 0.2);
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(px(P, 0.745), py(P, 0.17), P.w * 0.11, P.h * 0.07);
      ventaglio(P, px(P, 0.16), py(P, 0.82), P.h * 0.2, 0.9, -0.4);
      vignette(P, 0.5);
    },
  },
];

export const CHIUSURA = [
  {
    // The same yard, in the evening. The signs lit and people eating: the
    // neighbourhood Pyo holds still for a month. The yellow of the awning is the only
    // warm tint in the panel, like neon in an alley.
    id: 'm5-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1d1a30', '#0b0a12', 0.8);
      block(P, px(P, 0.0), py(P, 0.0), P.w * 0.28, P.h * 0.64, '#17151f', { lit: 0.5, seed: 4 });
      block(P, px(P, 0.72), py(P, 0.0), P.w * 0.28, P.h * 0.64, '#14121b', { lit: 0.55, seed: 9 });
      ctx.fillStyle = '#26232c';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      sign(P, '황소파', px(P, 0.5), py(P, 0.2), { size: P.h * 0.12, color: '#ffd23f', glowR: P.h * 0.6 });
      tenda(P, 0.26, 0.26, 0.48, 0.09, 0.4);
      // The lanterns: six warm circles under the awning, three red and three yellow.
      for (let i = 0; i < 6; i++) {
        const lx = px(P, 0.3 + i * 0.08);
        const c = i % 2 ? '#ffd23f' : '#ff7a4a';
        glow(P, lx, py(P, 0.42), P.h * 0.12, c, 0.55);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.ellipse(lx, py(P, 0.42), P.h * 0.016, P.h * 0.022, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // The tables and the people eating at them: silhouettes, seated behind the top.
      const k = unitScale(P, 0.34, 50);
      for (let t = 0; t < 3; t++) {
        const tx = 0.27 + t * 0.23;
        // Seated: head and torso are visible above the top, and the table cuts them.
        crowd(P, px(P, tx), py(P, 0.8), k, 2, { tint: '#5b4f66', spread: 11, seed: 3 + t * 7, crop: 34 });
        ctx.fillStyle = '#6a5233';
        ctx.fillRect(px(P, tx - 0.09), py(P, 0.7), P.w * 0.18, P.h * 0.045);
        ctx.fillStyle = hexA('#ffd23f', 0.55);
        ctx.fillRect(px(P, tx - 0.04), py(P, 0.7), P.w * 0.03, P.h * 0.012);
        // The steam from a pot: two light lines rising.
        for (let s = 0; s < 3; s++) {
          ctx.fillStyle = `rgba(235,235,230,${0.12 + hash(t * 5 + s) * 0.12})`;
          ctx.fillRect(px(P, tx + (s - 1) * 0.02), py(P, 0.62 - s * 0.03 - ((P.t * 0.05) % 0.04)), P.w * 0.006, P.h * 0.04);
        }
      }
      vignette(P, 0.5);
    },
  },
  {
    // Pyo alone. The fan half closed, and **between the ribs a photo**: it's the only
    // thing in the panel the narrator speaks of, and he says only what can be seen.
    id: 'm5-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2a2218', '#0d0a07', 0.9);
      glow(P, px(P, 0.62), py(P, 0.52), P.h * 0.7, '#ffd98a', 0.18);
      figure(P, 'pyo', px(P, 0.25), py(P, 0.94), unitScale(P, 0.7, 36), 'seat', { crop: 36, mood: 'giu', dim: 0.15 });
      ventaglio(P, px(P, 0.62), py(P, 0.78), P.h * 0.34, 0.62, 0.35);
      foto(P, px(P, 0.64), py(P, 0.5), P.w * 0.22, P.h * 0.4, 0.12);
      // Two ribs of the fan over the left edge of the photo: it's “inside”.
      ctx.strokeStyle = 'rgba(120,76,28,0.9)';
      ctx.lineWidth = Math.max(3, P.h * 0.012);
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.moveTo(px(P, 0.62), py(P, 0.78));
        ctx.lineTo(px(P, 0.535 + i * 0.012), py(P, 0.34 + i * 0.03));
        ctx.stroke();
      }
      vignette(P, 0.5);
      narrator(P, 'The man in the photo has no scars. He isn\'t Seo Dong-hyeok.');
    },
  },
];

// --- the mission -------------------------------------------------------------------------

export const M5 = {
  id: 'm5',
  title: 'The Yellow Ox\'s Yard',
  hangul: '황소의 마당',
  act: 2,
  /** The cars to strip, per yard. Scene state: it doesn't go into the save. */
  _auto: {},

  prepare(game) {
    const st = game.missions.state;
    const s = sites(game);
    scegli(game, st);
    // **The 철마파 takes the yards at the start.** Idempotent: restoring
    // re-enters here, and those already taken back are yours (`held`) and aren't touched.
    for (const t of bersagli(game, st)) {
      if (!t.held && t.gang !== 'cheolma') game.turfs.claim(t, 'cheolma', game, 'war');
    }
    if (s.pool) game.shops.hold(s.pool.id);
    if (s.pyo) {
      game.actors.define('pyo', {
        x: s.pyo.x, y: s.pyo.y, kind: 'civil', name: 'Pyo Man-deok', hangul: '표만덕',
        angle: Math.PI / 2,
      });
    }
  },

  phases: [
    {
      // Chun-sik, where Act I ended. If the player is already inside — and that's the case
      // when R1 closes — the scene starts at once, otherwise it starts on entering.
      id: 'chunsik',
      hint: 'Chun-sik is waiting for you at the 당구장',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (!s.pool) { ctx.next(); return; }
        ctx.mark(s.pool.x, s.pool.y, { label: '당구장' });
        const parla = () => {
          if (ctx.state.parlato) return;
          ctx.state.parlato = true;
          ctx.talk([
            { who: 'Chun-sik', text: '“Boy, Tuesday\'s envelope won\'t fill up. The 백호파 is out of money.”' },
            { who: 'Jae-min', text: '“The one that goes to 한성개발.”' },
            { who: 'Chun-sik', text: '“That one. If the van leaves empty on Tuesday, the tower will remember.”' },
            { who: 'Jae-min', text: '“And who lends to people who can\'t pay back?”' },
            { who: 'Chun-sik', text: '“Only one man, in Gangnam: Pyo Man-deok. Don\'t rush him.”' },
          ], () => ctx.next());
        };
        // The building is enough, not the floor: R1 closes as soon as you come in through the door, and
        // whoever is still on the ground floor shouldn't have to go upstairs to hear the first line.
        ctx.on('floorShown', (shop) => { if (shop.id === s.pool.id) parla(); });
        const it = game.shops.active;
        if (it && it.shop.id === s.pool.id) parla();
      },
    },

    {
      id: 'viaggio',
      hint: 'The 황소파 yard — empty-handed and with no stars',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.pyo) { ctx.next(); return; }
        ctx.mark(s.pyo.x, s.pyo.y, { label: '황소파' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !s.pyo) return;
        if (dist(pl.x, pl.y, s.pyo.x, s.pyo.y) < INGRESSO) ctx.next();
      },
    },

    panelPhase('m5-apertura', APERTURA),

    {
      // **The price.** Pyo doesn't lend money: he lends a month. The “what does he want in
      // return” is the sentence that sets the next phase in motion, and it does **not** say how: the three
      // ways are the player's.
      id: 'prezzo',
      hint: 'Talk to Pyo',
      enter(ctx) {
        const s = sites(ctx.game);
        if (s.pyo) ctx.mark(s.pyo.x, s.pyo.y, { label: '황소파' });
        ctx.talk([
          { who: 'Pyo', text: '“I won\'t give you money, I\'d never see it again. I\'ll give you a month in which nobody comes knocking. In here, a month is the most expensive thing there is.”' },
          { who: 'Jae-min', text: '“And in return?”' },
          { who: 'Pyo', text: '“Three yards. They were mine until 2025. Now the 철마파 works them, the ones who strip cars, and I let them take them while I was looking the other way.”' },
        ], () => ctx.next());
      },
    },

    {
      id: 'cortili',
      hint: 'Three 철마파 yards',
      enter(ctx) {
        const game = ctx.game;
        const st = ctx.state;
        scegli(game, st);
        st.presi = st.presi || [];
        st.pezzi = st.pezzi || {};
        st.persi = st.persi || 0;
        // A yard that was already yours before starting counts: the mission asks for three
        // yards in hand, not three days' work.
        for (const t of bersagli(game, st)) if (t.held && !presa(st, t.key)) st.presi.push(t.key);
        if (st.presi.length >= CORTILI) { ctx.next(); return; }
        mira(ctx);

        ctx.on('turfClaimed', (t, gang) => {
          if (!(st.targets || []).includes(t.key) || gang !== PLAYER_GANG || !t.held || presa(st, t.key)) return;
          st.presi.push(t.key);
          sgombera(game, t.key);
          const n = st.presi.length;
          ctx.toast(`Pyo — yards taken back: ${n}/${CORTILI}`, 3.2);
          if (n >= CORTILI) ctx.next();
          else mira(ctx);
        });

        // **The third road.** Cars taken away and sold are counted per yard, and
        // the third empties it: the yards system makes the `claim`, here we only
        // count. A car that belongs to no yard doesn't come into it.
        ctx.on('vehicleSold', (v) => {
          const key = v._chop;
          if (!key || !(st.targets || []).includes(key) || presa(st, key)) return;
          st.pezzi[key] = (st.pezzi[key] || 0) + 1;
          const t = bersagli(game, st).find((q) => q.key === key);
          if (!t) return;
          if (st.pezzi[key] >= AUTO_PER_CORTILE) {
            ctx.toast(`${t.place} — the 철마파 has nothing left to strip`, 3.4);
            game.turfs.claim(t, PLAYER_GANG, game, 'work');
          } else {
            ctx.toast(`${t.place} — cars taken: ${st.pezzi[key]}/${AUTO_PER_CORTILE}`, 3);
          }
        });

        // Dying in the phase doesn't redo it from scratch (§5.29): it's only counted, because Pyo
        // notices. The count is in the notebook and therefore in the save.
        ctx.on('respawn', () => { st.persi++; });
      },
      tick(dt, ctx) {
        curaAuto(ctx);
      },
      leave(ctx) { sgombera(ctx.game); },
    },

    {
      id: 'ritorno',
      hint: 'Go back to Pyo',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.pyo) { ctx.next(); return; }
        ctx.mark(s.pyo.x, s.pyo.y, { label: '황소파' });
        ctx.state.pagato = false;
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const game = ctx.game;
        const pl = game.player;
        if (ctx.state.pagato || game.indoors || !s.pyo) return;
        if (dist(pl.x, pl.y, s.pyo.x, s.pyo.y) > INGRESSO) return;
        ctx.state.pagato = true;
        const tardi = (ctx.state.persi || 0) >= MORTI_PER_PYO;
        ctx.talk([
          tardi && { who: 'Pyo', text: '“You took longer than expected. I had to count the days twice.”' },
          { text: 'Pyo signs a receipt and slides it across the table: one month, thirty days, nobody knocking.' },
          { who: 'Pyo', text: '“Here, son of Man-gi.” (half a second) “…of Dong-hyeok. Son of Dong-hyeok.”' },
          { who: 'Jae-min', text: '“Who is Man-gi?”' },
          { who: 'Pyo', text: '“Someone who ran things here before me. Died before you were born.” (closes his fan) “Almost before.”', note: 'He corrected himself on the name. Not on the date.' },
        ].filter(Boolean), () => ctx.next());
      },
    },

    {
      // The act's third and last “but I saw you yesterday”, and it's a small thing:
      // a boy waving. It starts when you leave the yard, not
      // before, because that's what the script says — “on the way out”.
      id: 'uscita',
      hint: 'Leave the yard',
      enter(ctx) {
        ctx.unmark();
        ctx.state.visto = false;
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const game = ctx.game;
        const pl = game.player;
        if (ctx.state.visto || game.indoors || !s.pyo) return;
        if (dist(pl.x, pl.y, s.pyo.x, s.pyo.y) < USCITA) return;
        ctx.state.visto = true;
        ctx.talk([
          { who: 'Boy', text: '“See you Thursday as usual, hyung!”' },
          { who: 'Jae-min', text: '“…Thursday.”', note: 'Hyung means “big brother”, and you say it to someone you see often. Jae-min has never seen this kid.' },
        ], () => ctx.next());
      },
    },

    panelPhase('m5-chiusura', CHIUSURA),
  ],

  finish(game) {
    sgombera(game);
    // Pyo didn't pay in cash: he put a month in writing. It's a story
    // fact, like `busta` and `bara`, and for now it's read only by whoever wants to know whether it has been
    // done.
    game.missions.setFlag('proroga');
    game.hud.toast('황소의 마당 — complete', 3.2);
  },
};
