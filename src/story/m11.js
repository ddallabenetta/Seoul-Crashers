// M11 · “The 04:10 ferry” — 04시 10분 배
//
// The script is in `docs/storia/05-atto-3.md`. From 부산 to **Jeju**, the slowest and shortest mission in the
// game: no enemies, no stars, no hurry. A ferry, a road along the coast, a care home in 서귀포, and in room 5
// a man who is neither dead nor alive.
//
// Choices the script doesn't state, made with the user (stage G2) and to be declared:
//
//   · **the ferry isn't sailed.** The crossing is the four opening panels; around them, the same jump as the
//     intercity train, with the car (`story/traghetto.js`). You board at the 부산항 terminal, at the wheel,
//     and whoever arrives before 04:10 waits for it (`F`), as for every appointment in the campaign;
//   · **the care home is the 병원 in 서귀포.** Jeju has one clinic on the southern seafront, and it's the
//     building the hotel is in: the narrator reads the sign (“요양 — care home”), the floor is a ward. Dong-hyeok
//     sits on the stool beside the first bed, the nurse at the counter;
//   · **Kkachi loses the signal on the deck** (panel 3) and doesn't come back until the ferry home (R4):
//     on Jeju the `91.45` is static only (`attachKkachi`, `quiet`). Whoever boarded no longer finds the
//     orange chairs either (`terminale.js`, `possibile`);
//   · **the silence after the clipboard is twenty seconds**, as the script asks, with nothing on screen:
//     the cassette in the bedside table can be found only afterwards;
//   · **the local station talking about fishing isn't there.** The radio plays real streams (§5.14), and
//     none of them is Jeju's: whoever switches it on hears what they hear in Seoul.
import { findBusan, findShop, freeSpot } from './places.js';
import { findJeju, attraversa, ORE_DI_MARE } from './traghetto.js';
import { dist } from '../core/math.js';
import {
  CYAN,
  px, py, flat, wash, vignette, glow, hexA, hash,
  dial, narrator, speech, car,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/** The only ferry of the night. */
export const IMBARCO = 4 + 10 / 60;
/** How close to the terminal you board. */
const BANCHINA = 300;
/** From the care home's door: arrived. */
const ARRIVO = 200;
/** The fifth reversal: the game lets it build for twenty seconds without saying anything. */
const SILENZIO = 20;

function sites(game) {
  if (M11._sites?.city === game.city) return M11._sites;
  const traghetti = findBusan(game, 'traghetti');
  const porto = findJeju(game, 'jeju-port');
  const seogwipo = findJeju(game, 'seogwipo');
  const casa = findShop(game, 'clinic', {
    area: 'jeju', district: 'gangnam', near: seogwipo || porto || game.city.spawn,
  });
  M11._sites = { city: game.city, traghetti, porto, casa };
  return M11._sites;
}

const ok = (s) => s.traghetti && s.porto && s.casa;

/** The first bed of the ward: Dong-hyeok sits beside it, and the clipboard hangs on it. */
function letto(f) {
  return f.furni.find((q) => q.type === 'bed') || null;
}

// --- the panels ---------------------------------------------------------------------------------

/** The sea at night or at dawn: a band of water with the light broken on top. */
function mare(P, top, colTop, colBottom, glint) {
  const ctx = P.ctx;
  const g = ctx.createLinearGradient(0, py(P, top), 0, P.y + P.h);
  g.addColorStop(0, colTop);
  g.addColorStop(1, colBottom);
  ctx.fillStyle = g;
  ctx.fillRect(P.x, py(P, top), P.w, P.h * (1 - top));
  ctx.fillStyle = glint;
  for (let i = 0; i < 26; i++) {
    const y = top + 0.02 + hash(i * 3.1) * (0.96 - top);
    ctx.fillRect(px(P, hash(i * 7.7)), py(P, y), P.w * (0.02 + hash(i) * 0.05), Math.max(1, P.h * 0.004));
  }
}

/**
 * An old hand and a young one. `open` is the palm upwards with the fingers apart, waiting; otherwise the
 * fingers close round whatever is under them. The fingers go **before** the palm and the thumb at the side:
 * without those two things it's a fence (`m2.js`, panel 3).
 */
function mano(P, x, y, s, skin, opts = {}) {
  const ctx = P.ctx;
  const { angle = 0, open = true, spots = false } = opts;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const shade = 'rgba(70,46,30,0.28)';
  for (let i = 0; i < 4; i++) {
    const fx = -s * 0.36 + i * s * 0.24;
    const fl = s * (open ? 0.62 : 0.3) * (i === 0 || i === 3 ? 0.86 : 1);
    const fw = s * 0.2;
    ctx.fillStyle = skin;
    ctx.fillRect(fx, -fl, fw, fl);
    ctx.beginPath();
    ctx.arc(fx + fw / 2, -fl, fw / 2, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = shade;
    ctx.fillRect(fx, -fl * 0.55, fw, Math.max(1, s * 0.025));
  }
  ctx.fillStyle = skin;
  ctx.fillRect(-s * 0.4, 0, s * 0.92, s * 0.62);
  ctx.fillStyle = shade;
  ctx.fillRect(-s * 0.4, s * 0.52, s * 0.92, s * 0.1);
  // The thumb.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(-s * 0.5, s * 0.26, s * 0.13, s * 0.27, open ? -0.6 : -0.2, 0, Math.PI * 2);
  ctx.fill();
  if (spots) {
    ctx.fillStyle = 'rgba(110,72,44,0.35)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(-s * 0.3 + hash(i * 5.1) * s * 0.7, s * 0.1 + hash(i * 2.3) * s * 0.42, s * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The ward room: the wall, the window on the sea, the bed edge. */
function stanza(P) {
  const ctx = P.ctx;
  wash(P, '#cdd3d4', '#a4abad', 1);
  // The window: a light rectangle with the sea and the line of the horizon.
  const wx = px(P, 0.52);
  const wy = py(P, 0.12);
  const ww = P.w * 0.38;
  const wh = P.h * 0.36;
  ctx.fillStyle = '#e9eef0';
  ctx.fillRect(wx - 6, wy - 6, ww + 12, wh + 12);
  ctx.fillStyle = '#a9c4d6';
  ctx.fillRect(wx, wy, ww, wh * 0.48);
  ctx.fillStyle = '#4f7f9c';
  ctx.fillRect(wx, wy + wh * 0.48, ww, wh * 0.52);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 9; i++) ctx.fillRect(wx + hash(i * 3.3) * ww * 0.9, wy + wh * (0.55 + hash(i * 1.7) * 0.4), ww * 0.07, 2);
  ctx.fillStyle = '#e9eef0';
  ctx.fillRect(wx + ww / 2 - 3, wy, 6, wh);
  // The floor.
  ctx.fillStyle = '#8b8f8c';
  ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.26);
  // The bed, on the left: white sheet and a steel rail.
  ctx.fillStyle = '#f3f5f6';
  ctx.fillRect(P.x, py(P, 0.56), P.w * 0.34, P.h * 0.2);
  ctx.fillStyle = '#9aa3a8';
  ctx.fillRect(P.x, py(P, 0.54), P.w * 0.34, P.h * 0.025);
}

export const APERTURA = [
  {
    // The Busan pier at four in the morning: a lit ferry and three cars queuing.
    id: 'm11-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0b1220', '#05070c', 1);
      mare(P, 0.58, '#0e1a2a', '#04070c', 'rgba(255,220,140,0.18)');
      // The ferry: a long white hull with rows of lit portholes and a funnel.
      const hx = px(P, 0.18);
      const hy = py(P, 0.3);
      const hw = P.w * 0.7;
      const hh = P.h * 0.27;
      glow(P, hx + hw * 0.5, hy + hh * 0.4, P.h * 0.5, '#ffd88a', 0.2);
      ctx.fillStyle = '#d8dde3';
      ctx.beginPath();
      ctx.moveTo(hx, hy + hh * 0.35);
      ctx.lineTo(hx + hw * 0.92, hy + hh * 0.35);
      ctx.lineTo(hx + hw, hy + hh * 0.6);
      ctx.lineTo(hx + hw * 0.95, hy + hh);
      ctx.lineTo(hx + hw * 0.04, hy + hh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#b9c0c9';
      ctx.fillRect(hx + hw * 0.18, hy, hw * 0.56, hh * 0.36);
      ctx.fillStyle = '#c0463a';
      ctx.fillRect(hx + hw * 0.6, hy - hh * 0.32, hw * 0.07, hh * 0.34);
      ctx.fillRect(hx + hw * 0.04, hy + hh * 0.78, hw * 0.91, hh * 0.05);
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = hash(i * 3 + r) > 0.25 ? '#ffe3a0' : '#3a4250';
          ctx.fillRect(hx + hw * (0.08 + i * 0.053), hy + hh * (0.46 + r * 0.16), hw * 0.025, hh * 0.07);
        }
      }
      // The quay, and three cars queuing in front of the open ramp.
      ctx.fillStyle = '#2a2f37';
      ctx.fillRect(P.x, py(P, 0.66), P.w, P.h * 0.34);
      ctx.fillStyle = 'rgba(255,214,120,0.12)';
      ctx.fillRect(P.x, py(P, 0.66), P.w, P.h * 0.02);
      const s = P.w * 0.15;
      car(P, px(P, 0.3), py(P, 0.86), s, '#232a35', { lights: true });
      car(P, px(P, 0.52), py(P, 0.86), s, '#3a3f46', { lights: true });
      car(P, px(P, 0.74), py(P, 0.86), s, '#5a2d33', { lights: true });
      vignette(P, 0.5);
      narrator(P, '부산항, 04:10. The night ferry to Jeju.');
    },
  },
  {
    // The hold. The car strapped down, and Jae-min staying seated inside: a head behind the glass.
    id: 'm11-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1f2328', '#0c0e11', 1);
      glow(P, px(P, 0.5), py(P, 0.08), P.h * 0.5, '#fff0c8', 0.22);
      // Ribs of the hull and the deck plating.
      ctx.fillStyle = '#2c3138';
      for (let i = 0; i < 7; i++) ctx.fillRect(px(P, 0.04 + i * 0.15), P.y, P.w * 0.02, P.h * 0.62);
      ctx.fillStyle = '#3b4048';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let i = 0; i < 10; i++) ctx.fillRect(px(P, i * 0.1), py(P, 0.62), 1.5, P.h * 0.38);
      // The car, big, side-on.
      const s = P.w * 0.62;
      const cx = px(P, 0.5);
      const cy = py(P, 0.8);
      car(P, cx, cy, s, '#232a35', { glass: '#1a2432' });
      // Jae-min's head behind the side window: a dark profile with the hair highlight.
      ctx.fillStyle = '#d4b08c';
      ctx.fillRect(cx + s * 0.02, cy - s * 0.29, s * 0.055, s * 0.07);
      ctx.fillStyle = '#241f2e';
      ctx.fillRect(cx + s * 0.015, cy - s * 0.305, s * 0.065, s * 0.03);
      // The yellow straps, from the wheels to the rings in the floor.
      ctx.strokeStyle = '#e6b52e';
      ctx.lineWidth = Math.max(2, P.h * 0.012);
      for (const dx of [-0.3, 0.3]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * s, cy - s * 0.05);
        ctx.lineTo(cx + dx * s + (dx < 0 ? -1 : 1) * s * 0.12, cy + P.h * 0.12);
        ctx.stroke();
      }
      vignette(P, 0.55);
      narrator(P, 'The hold. Jae-min stays in the car.');
    },
  },
  {
    // The deck at dawn, the open sea, no coast anywhere. The voice goes out for the first time in the game,
    // for a banal reason: in the middle of the sea there's no signal.
    id: 'm11-3',
    bed: { kkachi: 0.075 },
    hold: 2.5,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#7d8fa6', '#e2c9a3', 0.62);
      glow(P, px(P, 0.78), py(P, 0.6), P.h * 0.5, '#ffd9a0', 0.4);
      mare(P, 0.6, '#5f7f99', '#2d4a60', 'rgba(255,235,200,0.35)');
      // The rail of the deck, in the foreground.
      ctx.fillStyle = '#e8ecef';
      ctx.fillRect(P.x, py(P, 0.78), P.w, P.h * 0.02);
      ctx.fillRect(P.x, py(P, 0.9), P.w, P.h * 0.02);
      for (let i = 0; i < 9; i++) ctx.fillRect(px(P, 0.04 + i * 0.12), py(P, 0.78), P.w * 0.008, P.h * 0.14);
      // The dial, top left, with the needle that can no longer find the notch.
      const mark = 91.45 + Math.sin(P.t * 4.3) * 0.22 + Math.sin(P.t * 13) * 0.06;
      dial(P, px(P, 0.1), py(P, 0.08), P.w * 0.5, P.h * 0.2, { from: 90, to: 93, mark, label: '91.45' });
      ctx.fillStyle = hexA(CYAN, 0.45);
      for (let i = 0; i < 30; i++) {
        const x = px(P, 0.1) + hash(i * 7.7 + Math.floor(P.t * 14)) * P.w * 0.5;
        ctx.fillRect(x, py(P, 0.3) + hash(i * 3.1) * P.h * 0.03, P.w * 0.02 * (1 + hash(i)), 2);
      }
      vignette(P, 0.35);
      speech(P, [
        // source: none — it isn't a line, it's the signal going. M7 had already said it plainly:
        // without a radio there's no Kkachi (“I stay where there's a radio on”).
        { who: '91.45', kkachi: true, text: '(heavy static) “…I\'m losing… the signal won\'t reach…”' },
        { who: 'Jae-min', text: '“Wait—”' },
        { who: '91.45', kkachi: true, text: '(silence)' },
      ]);
    },
  },
  {
    // Jeju from the bow: 한라산 with its cloud on top, the black rocky coast.
    id: 'm11-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#a9c3d8', '#e6e0cf', 0.6);
      // 한라산: a wide, gentle cone, and its cap of cloud.
      ctx.fillStyle = '#4f6f5a';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.02), py(P, 0.6));
      ctx.quadraticCurveTo(px(P, 0.32), py(P, 0.34), px(P, 0.5), py(P, 0.26));
      ctx.quadraticCurveTo(px(P, 0.68), py(P, 0.34), px(P, 0.98), py(P, 0.6));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.5), py(P, 0.26));
      ctx.quadraticCurveTo(px(P, 0.4), py(P, 0.4), px(P, 0.3), py(P, 0.58));
      ctx.lineTo(px(P, 0.5), py(P, 0.58));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f4f6f8';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.ellipse(px(P, 0.4 + i * 0.04), py(P, 0.24 + (i % 2) * 0.02), P.w * 0.07, P.h * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // The black rocky coast, and the sea in front.
      ctx.fillStyle = '#23262b';
      for (let i = 0; i < 22; i++) {
        const x = px(P, i * 0.047);
        ctx.beginPath();
        ctx.moveTo(x, py(P, 0.64));
        ctx.lineTo(x + P.w * 0.024, py(P, 0.585 + hash(i * 3.7) * 0.03));
        ctx.lineTo(x + P.w * 0.05, py(P, 0.64));
        ctx.fill();
      }
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.05);
      mare(P, 0.64, '#3f6f8c', '#1f3e52', 'rgba(255,255,255,0.3)');
      // The bow, at the bottom: a white wedge cutting the water.
      ctx.fillStyle = '#e8ecef';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.5), py(P, 0.82));
      ctx.lineTo(px(P, 0.2), P.y + P.h);
      ctx.lineTo(px(P, 0.8), P.y + P.h);
      ctx.closePath();
      ctx.fill();
      vignette(P, 0.3);
      narrator(P, 'Jeju, from the bow.');
    },
  },
];

export const CHIUSURA = [
  {
    // Jae-min sitting beside the bed. Outside, the sea. Neither of them speaks.
    id: 'm11-5',
    hold: 2,
    draw(P) {
      stanza(P);
      const k = unitScale(P, 0.42, 50);
      figure(P, 'donghyeok', px(P, 0.42), py(P, 0.9), k, 'seat', { crop: 50 });
      figure(P, 'jaemin', px(P, 0.7), py(P, 0.9), k, 'seat', { crop: 50, flip: true, mood: 'giu' });
      vignette(P, 0.3);
    },
  },
  {
    // Dong-hyeok takes his hand: not to recognise him. Out of habit.
    id: 'm11-6',
    draw(P) {
      flat(P, '#e4e8e9');
      glow(P, px(P, 0.5), py(P, 0.5), P.h * 0.7, '#ffffff', 0.4);
      // The sheet underneath, white with a fold.
      const ctx = P.ctx;
      ctx.fillStyle = 'rgba(120,130,140,0.18)';
      ctx.fillRect(P.x, py(P, 0.7), P.w, P.h * 0.02);
      const s = P.h * 0.32;
      mano(P, px(P, 0.42), py(P, 0.56), s, '#c99c72', { angle: -0.15, open: true });
      mano(P, px(P, 0.52), py(P, 0.48), s * 0.95, '#d9c3ad', { angle: 2.9, open: false, spots: true });
      vignette(P, 0.2);
    },
  },
  {
    // The empty hand waiting for the pen.
    id: 'm11-7',
    hold: 2.5,
    draw(P) {
      flat(P, '#e4e8e9');
      const ctx = P.ctx;
      ctx.fillStyle = 'rgba(120,130,140,0.18)';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.02);
      mano(P, px(P, 0.5), py(P, 0.5), P.h * 0.38, '#d9c3ad', { angle: 0, open: true, spots: true });
      // The gap between thumb and finger, where the pen goes every month.
      ctx.strokeStyle = 'rgba(60,70,80,0.25)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(P, 0.3), py(P, 0.3));
      ctx.lineTo(px(P, 0.48), py(P, 0.58));
      ctx.stroke();
      ctx.setLineDash([]);
      vignette(P, 0.2);
    },
  },
  {
    // Jae-min squeezing it and not giving it to him.
    id: 'm11-8',
    hold: 4,
    draw(P) {
      flat(P, '#dfe3e5');
      const s = P.h * 0.32;
      mano(P, px(P, 0.48), py(P, 0.46), s, '#d9c3ad', { angle: 0.1, open: true, spots: true });
      mano(P, px(P, 0.52), py(P, 0.4), s * 1.02, '#c99c72', { angle: 3.0, open: false });
      vignette(P, 0.25);
      speech(P, [
        { who: 'Jae-min', text: '“I\'ve got nothing for you to sign.”' },
        { who: 'Dong-hyeok', text: '(after a long moment) “Has it rained?”' },
        { who: 'Jae-min', text: '“Yes. It\'s raining in Seoul.”' },
      ]);
    },
  },
];

// --- the mission ------------------------------------------------------------------------------------

/** Who is in the ward: Dong-hyeok on the stool of the first bed, the nurse at the counter. */
function definisci(game) {
  const s = sites(game);
  if (!s.casa) return;
  game.actors.define('donghyeok-jeju', {
    indoor: true, shop: s.casa.id, level: s.casa.level, kind: 'civil',
    name: 'Seo Dong-hyeok', hangul: '서동혁', angle: Math.PI / 2,
    place: (f) => {
      const b = letto(f);
      return b ? freeSpot(f, { x: b.x + b.w + 14, y: b.y + b.h * 0.5 }) : freeSpot(f);
    },
  });
  game.actors.define('infermiera', {
    indoor: true, shop: s.casa.id, level: s.casa.level, kind: 'civil',
    name: 'Nurse', hangul: '간호사', angle: -Math.PI / 2,
    place: (f) => (f.till ? freeSpot(f, { x: f.till.x - 30, y: f.till.y - 22 }) : freeSpot(f)),
  });
}

/** A point on the care home's floor, put back on every entry (`drop` first, as `tillPoint` does). */
function puntoInCasa(ctx, id, where, text, run) {
  const game = ctx.game;
  const s = sites(game);
  const place = (shop, idx) => {
    if (shop.id !== s.casa.id || idx !== s.casa.level || !game.shops.floor) return;
    const at = where(game.shops.floor);
    if (!at) return;
    ctx.drop(id);
    ctx.point({ id, shop: s.casa.id, level: s.casa.level, key: 'E', text, reach: 46, x: at.x, y: at.y, run });
  };
  ctx.on('floorShown', place);
  const it = game.shops.active;
  if (it) place(it.shop, it.cur);
}

const vicinoA = (game, id, dy = 24) => () => {
  const p = game.actors.get(id);
  return p ? { x: p.x, y: p.y + dy } : null;
};

/** Jeju during M11: no enemies, no stars. Whatever the player does, nobody calls 112. */
function nessunaStella(game) {
  if (game.wanted.level > 0 && game.areaAt(game.player.x, game.player.y)?.id === 'jeju') {
    game.wanted.heat = 0;
    game.wanted.level = 0;
  }
}

export const M11 = {
  id: 'm11',
  title: 'The 04:10 ferry',
  hangul: '04시 10분 배',
  act: 3,
  _sites: null,

  prepare(game) {
    definisci(game);
  },

  phases: [
    {
      // The nine objects lined up give an address. The address is a hotel in Jeju.
      id: 'indirizzo',
      hint: 'The nine objects, in a line',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!ok(s)) { ctx.next(); return; }
        ctx.unmark();
        ctx.talk([
          { text: 'Lined up from the lightest, the nine objects give an address: a hotel in 서귀포, on the island of Jeju.' },
          { text: 'No road goes to Jeju. The ferry leaves the 부산항 terminal once a night, at 04:10.' },
        ], () => ctx.next());
      },
    },

    {
      // The terminal. You board at the wheel; whoever arrives early waits for 04:10.
      id: 'terminale',
      hint: 'The 부산항 ferry terminal — the 04:10 ferry, by car',
      enter(ctx) {
        const s = sites(ctx.game);
        const a = s.traghetti.approach;
        ctx.mark(a.x, a.y, { label: '부산항' });
        ctx.point({
          id: 'imbarca', key: 'F', onFoot: false, text: 'drive onto the 04:10 ferry', reach: BANCHINA,
          x: a.x, y: a.y,
          run: (c) => {
            const h = c.game.dayCycle.hour;
            if (!(h >= IMBARCO - 0.05 && h < IMBARCO + 0.25)) c.waitUntil(IMBARCO);
            c.flag('imbarco');
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const a = sites(game).traghetti.approach;
        const pl = game.player;
        const aPiedi = pl.onFoot && !game.indoors && dist(pl.x, pl.y, a.x, a.y) < BANCHINA;
        ctx.say(aPiedi ? 'The ferry takes cars: come back at the wheel' : 'The 부산항 ferry terminal — the 04:10 ferry, by car');
      },
    },

    {
      // The crossing: four panels, and on the other side Jeju with the light. If the panels have already
      // been seen (a load in this phase) you're already on the island, and nothing moves.
      id: 'traversata',
      enter(ctx) {
        ctx.unmark();
        ctx.panels('m11-apertura', APERTURA, () => {
          const game = ctx.game;
          if (game.areaAt(game.player.x, game.player.y)?.id !== 'jeju') {
            attraversa(game, sites(game).porto.approach, ORE_DI_MARE, '제주항 · Jeju Port');
          }
          ctx.next();
        });
      },
    },

    {
      // Driving on the island. No enemies, no stars, no hurry, no music.
      id: 'isola',
      hint: '서귀포 — the hotel on the southern seafront',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.casa.x, s.casa.y, { label: '서귀포' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        nessunaStella(game);
        if (game.indoors) return;
        if (dist(game.player.x, game.player.y, s.casa.x, s.casa.y) < ARRIVO) ctx.next();
      },
    },

    {
      // The resort. The narrator reads the sign once, plainly.
      id: 'resort',
      enter(ctx) {
        ctx.talk([
          { text: 'Under the hotel\'s name, in small letters: 요양 — care home.' },
          { text: 'Lobby, garden, sea. Six nurses, and twenty-two guests who don\'t know where they are.' },
        ], () => ctx.next());
      },
    },

    {
      // Room 5. No gunfight, no guards: you just walk in.
      id: 'stanza',
      hint: 'Room 5',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.mark(s.casa.x, s.casa.y, { label: '요양원' });
        puntoInCasa(ctx, 'donghyeok', vicinoA(game, 'donghyeok-jeju'), 'room 5', (c) => {
          c.talk([
            { text: '서동혁 · Seo Dong-hyeok. There\'s another name on the room door.' },
            { text: 'Seventy, sitting near the window. Clean, cared for, well fed. A scar on his right cheek.' },
            { who: 'Dong-hyeok', text: '“Has it rained?”' },
            { who: 'Jae-min', text: '“…No.”' },
            { who: 'Dong-hyeok', text: '“Has it rained?”' },
          ], () => c.next());
        });
      },
      tick(dt, ctx) { nessunaStella(ctx.game); },
    },

    {
      // The clipboard hanging on the bed: a calendar of signatures, and the nurse who explains it.
      id: 'cartella',
      hint: 'The clipboard on the bed',
      enter(ctx) {
        const game = ctx.game;
        delete ctx.state.silenzio;
        puntoInCasa(ctx, 'cartella', (f) => {
          const b = letto(f);
          return b ? { x: b.x + b.w * 0.5, y: b.y + b.h + 14 } : null;
        }, 'read the clipboard hanging on the bed', (c) => {
          c.talk([
            { text: 'It isn\'t a medical chart: it\'s a calendar of signatures.' },
            { text: 'One hundred and forty-four lines, one a month, twelve years. Next to each: 서명 취득 — signature obtained.' },
            { text: 'The last one signed is from 8 August, two days before the funeral.', note: 'Underneath, in pencil, the date of the next one is already there.' },
            { who: 'Nurse', text: '“A gentleman comes from Seoul. He holds his hand and signs. Mr Seo is very calm when he\'s here.”' },
            { who: 'Jae-min', text: '“What gentleman.”' },
            { who: 'Nurse', text: '“His son.” (looks at Jae-min) “…Just a moment.”' },
          ], () => { c.state.silenzio = 0; c.drop('cartella'); });
        });
      },
      tick(dt, ctx) {
        const st = ctx.state;
        nessunaStella(ctx.game);
        if (st.silenzio === undefined) return;
        // The fifth reversal has no line: the row is already on screen a hundred and forty-four times.
        st.silenzio += dt;
        ctx.say('…');
        if (st.silenzio >= SILENZIO) ctx.next();
      },
    },

    {
      // The cassette in the bedside table, recorded fourteen years ago in his lucid voice.
      id: 'cassetta',
      hint: 'The bedside table',
      enter(ctx) {
        puntoInCasa(ctx, 'comodino', (f) => {
          const b = letto(f);
          return b ? { x: b.x - 4, y: b.y + 12 } : null;
        }, 'open the bedside table', (c) => {
          c.talk([
            { text: 'A recorder, and a cassette with 까치 written on it. Fourteen years old.' },
            { who: 'Dong-hyeok (on the tape)', text: '“If you can hear me, it means the archive works. I\'ve put into it everything the neighbourhood has said out loud in thirty years, and my voice on top, because people listen to a voice they know.”' },
            { who: 'Dong-hyeok (on the tape)', text: '“It isn\'t a man. Don\'t trust it the way you trust a man, and never ask it something that has never been said before: it makes things up. With the face of someone who knows.”' },
          ], () => c.next());
        });
      },
      tick(dt, ctx) { nessunaStella(ctx.game); },
    },

    {
      id: 'm11-chiusura',
      enter(ctx) {
        ctx.unmark();
        ctx.panels('m11-chiusura', CHIUSURA, () => ctx.next());
      },
    },
  ],

  finish(game) {
    game.missions.setFlag('cassetta');
    game.missions.setFlag('firme');
    game.hud.toast('04시 10분 배 — complete', 3.4);
  },
};
