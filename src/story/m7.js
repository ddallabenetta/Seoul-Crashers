// M7 · “Six Hours” — 여섯 시간
//
// The script is in `docs/storia/04-atto-2.md`. Evening, and an objective the game
// has taught you to avoid for eight hours: **getting arrested**. It's the only mission in which the
// police are a means of transport, and for that reason **it writes nothing of what an
// arrest does**: the squad-car sequence (§5.35) is the usual one, and ends in
// `game.bustPlayer()` as always — bail, arsenal, six hours, `busted` event. The
// mission does a single thing the engine couldn't do: **take that event for
// itself** instead of putting the phase back (`phase.busted`, `core/missions.js`).
//
// What M7 adds is all *after* the `busted`:
//
//   · **a walkable cell** (`jail` in `world/interiors.js`): two cells side by side and a
//     corridor. It isn't one of the city's shopfronts — police stations are a point on the
//     pavement, not a building — but an **invented shopfront** (`id: 'm7-cella'`) that
//     the mission puts in front of the spot where the police station left you. The bars
//     are solid: you can't get out of the cell, and no lock is needed;
//   · **nothing at all.** No radio (there's no `radio: true` on the floor plan, and 까치 doesn't
//     speak inside a building), no music, no mission box (`quiet`
//     on the phase) and not even the door chime. The clock is stopped: the six hours have
//     already passed in `bustPlayer`, and at the end it's taken straight to 06:10;
//   · **Byeon**, in the next cell, is an interior actor: he isn't in the city and doesn't exist
//     after the phase.
//
// Five choices the script doesn't state, which must be declared:
//
//   · **the arrest happens in the evening.** `Evening` is in the script, and the figures afterwards want you to
//     get out at 06:10 (`10-continuita.md`): with `bustPlayer`'s six hours this holds if
//     you get caught between 20:00 and midnight. Before, the phase waits for evening as M6
//     waits for 14:00; after midnight, “no more arrests tonight” and you start again
//     tomorrow evening. There's no **failure**, as per the script: it's a phase that retries;
//   · **the police station is the one 112 takes you to.** The script says 종로, which isn't a
//     Seoul district: the blip goes to the Myeongdong police station, which is the centre, and
//     `bustPlayer` takes you to the one nearest where they catch you. The cell is the same;
//   · **“There's no car running in there”** is left to 까치 to say, and that's all: call 13
//     (the metro) is its copy, and **there are no more calls in the cell** because 까치 doesn't
//     speak where there's no radio — not a new rule, the sixth of their six;
//   · **“Here you demolish without a crane”** (call 9): its source is Byeon and not Ryu. The script
//     gave it to Ryu in M6, but Ryu doesn't say it in M6, and a site manager who refuses to
//     talk is the right place to say it. See `story/kkachi.js`;
//   · **dawn is crossed on foot as far as the gate, and that's all.** The car is where they
//     caught you, and knowing where it is isn't a mission's job: the ending starts as soon as you're
//     out of the police station's yard.
import { panelPhase } from '../core/missions.js';
import { dist } from '../core/math.js';
import { WALL } from '../world/interiors.js';
import {
  BLOOD,
  px, py, flat, wash, vignette, glow, hash,
  block, sign, wetFloor, car, dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/** From what time arrests are open: from here to midnight it's four hours. */
const SERA = 20;
/** The release time. `10-continuita.md`: Byeon dies at 06:40, half an hour later. */
const USCITA = 6 + 10 / 60;
/** At what distance from the police station the waiting phase begins. */
const ARRIVO = 170;
/** How far you walk away from the gate before the ending starts. */
const LONTANO = 130;
/** How long you've been free, in seconds, before Ha-eun sends the single line. */
const ATTESA_HAEUN = 45;
const CELLA = 'm7-cella';
const NUMERI = ['', 'one', 'two', 'three', 'four'];

function sites(game) {
  if (M7._sites) return M7._sites;
  const sts = (game.city.stations || []).filter((s) => game.city.areaAt?.(s.x, s.y)?.id === 'seoul');
  // The centre of Seoul: Myeongdong is the district nearest 종로 that has a police station.
  const st = sts.find((s) => s.district === 'myeongdong') || sts[0] || game.city.spawn;
  M7._sites = { st };
  return M7._sites;
}

/**
 * The shopfront that isn't there. It stands in front of the spot where the police station left you —
 * `shops.leave` brings us back to that spot, one step further on — and it has its own interior
 * (`jail`) like any other: no cell has been added to the city.
 */
function cella(game) {
  const { st } = sites(game);
  return {
    id: CELLA, x: st.x, y: st.y - 16, nx: 0, ny: 1, edge: 'bottom',
    w: 210, h: 150, building: null, district: st.district,
    biz: ['jail'], name: 'Holding cell', hangul: '유치장', blip: null, seed: 0x7e11a,
  };
}

/** Where Byeon stands, and where the cot is. Floor-plan coordinates. */
const BYEON = (f) => ({ x: Math.round(f.w / 2) + 52, y: WALL + 70 });

/** Hours from now until `hour` strikes, to know how far to run the clock. */
function finoAlle(dc, hour) {
  return (((hour - dc.hour) % 24) + 24) % 24;
}

// --- the panels --------------------------------------------------------------------------

/** The squad car in profile, with the light bar off: **four in a row, all stationary**. */
function volante(P, x, y, s, flip) {
  const ctx = P.ctx;
  car(P, x, y, s, '#dfe5ee', { flip, glass: '#1c2736' });
  ctx.fillStyle = '#1c3f9a';
  ctx.fillRect(x - s * 0.04 + (flip ? -s * 0.1 : 0), y - s * 0.36, s * 0.09, s * 0.035);
  ctx.fillStyle = '#7a2328';
  ctx.fillRect(x + s * 0.05 + (flip ? -s * 0.1 : 0), y - s * 0.36, s * 0.09, s * 0.035);
  ctx.fillStyle = '#143a8a';
  ctx.fillRect(x - s * 0.5, y - s * 0.1, s, s * 0.06);   // the blue stripe on the side
}

export const APERTURA = [
  {
    // The entrance at night. **Four squad cars, none with lights on**: it's the fact the
    // narrator can state (rule 5), and the board shows it before saying it.
    id: 'm7-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#090e18', '#131b29', 0.62);
      block(P, px(P, 0.04), py(P, 0.2), P.w * 0.92, P.h * 0.44, '#18202d', { lit: 0.2, seed: 5, window: '#dfe8f5' });
      ctx.fillStyle = '#0e131c';                                   // the central block
      ctx.fillRect(px(P, 0.34), py(P, 0.2), P.w * 0.32, P.h * 0.44);
      ctx.fillStyle = '#dfe9f6';                                   // the glazed entrance
      ctx.fillRect(px(P, 0.42), py(P, 0.46), P.w * 0.16, P.h * 0.18);
      ctx.fillStyle = 'rgba(20,30,46,0.55)';
      ctx.fillRect(px(P, 0.495), py(P, 0.46), P.w * 0.01, P.h * 0.18);
      glow(P, px(P, 0.5), py(P, 0.56), P.h * 0.5, '#cfe3ff', 0.3);
      for (const u of [0.385, 0.615]) {                            // the two blue lamps
        glow(P, px(P, u), py(P, 0.46), P.h * 0.13, '#4aa3ff', 0.8);
        ctx.fillStyle = '#7bbcff';
        ctx.beginPath();
        ctx.arc(px(P, u), py(P, 0.46), P.h * 0.022, 0, Math.PI * 2);
        ctx.fill();
      }
      sign(P, '종로경찰서', px(P, 0.5), py(P, 0.4), { size: P.h * 0.058, color: '#9ccbff', glowR: P.h * 0.32 });
      ctx.fillStyle = '#0d1118';
      ctx.fillRect(P.x, py(P, 0.64), P.w, P.h * 0.36);
      wetFloor(P, py(P, 0.64), ['#4aa3ff', '#dfe8f5'], { alpha: 0.2, seed: 4 });
      [0.15, 0.39, 0.63, 0.87].forEach((u, i) => volante(P, px(P, u), py(P, 0.9 - (i % 2) * 0.03), P.w * 0.23, i % 2 === 1));
      vignette(P, 0.5);
      narrator(P, 'Police station. Four squad cars in a row, all with their light bars off.');
    },
  },
  {
    // Kkachi, for the last time before vanishing from the panel. The three lines that say
    // **where they live**: the rule the player has learnt by habit, stated plainly.
    id: 'm7-2',
    bed: { kkachi: 0.03 },
    draw(P) {
      flat(P, '#080b10');
      glow(P, px(P, 0.5), py(P, 0.3), P.h * 0.5, '#ffb163', 0.14);
      dial(P, px(P, 0.16), py(P, 0.14), P.w * 0.68, P.h * 0.26, { from: 90, to: 93, mark: 91.45, label: '91.45' });
      vignette(P, 0.4);
      speech(P, [
        { who: '91.45', kkachi: true, text: '“I\'ll leave you here.”' },
        { who: 'Jae-min', text: '“You\'re not coming in?”' },
        { who: '91.45', kkachi: true, text: '“There\'s no car running in there. I stay where there\'s a radio on: it isn\'t my choice.”' },
      ]);
    },
  },
  {
    // **The second half is a board of its own**: the only question Kkachi doesn't have a
    // ready answer to is heard only if the first thing has been said, and deserves a screen that
    // isn't full of another line. The hiss is slightly louder: it's the swallowed syllable.
    id: 'm7-3',
    bed: { kkachi: 0.045 },
    draw(P) {
      flat(P, '#06080c');
      glow(P, px(P, 0.5), py(P, 0.3), P.h * 0.5, '#ffb163', 0.1);
      dial(P, px(P, 0.16), py(P, 0.14), P.w * 0.68, P.h * 0.26, { from: 90, to: 93, mark: 91.45, label: '91.45' });
      vignette(P, 0.45);
      speech(P, [
        { who: 'Jae-min', text: '“And if I asked you to wait for me?”' },
        { note: true, text: 'Two seconds of static.' },
        { who: '91.45', kkachi: true, text: '“Nobody has ever asked me that.”' },
      ]);
    },
  },
];

/** An iron gate, seen from inside the yard. */
function cancellata(P, x0, x1, top, bottom) {
  const ctx = P.ctx;
  ctx.fillStyle = '#1b1f27';
  ctx.fillRect(x0, top, x1 - x0, P.h * 0.018);
  ctx.fillRect(x0, bottom - P.h * 0.012, x1 - x0, P.h * 0.012);
  const n = Math.max(3, Math.floor((x1 - x0) / (P.w * 0.018)));
  for (let i = 0; i <= n; i++) ctx.fillRect(x0 + ((x1 - x0) * i) / n, top, P.w * 0.004, bottom - top);
}

export const CHIUSURA = [
  {
    // The yard at dawn, with the envelope of personal effects. **Inside there's only
    // the watch**: it's the only object he has left, and the narrator says so because at
    // this scale you can't see what it is.
    id: 'm7-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#6c7ea6', '#e6c7a3', 0.55);
      glow(P, px(P, 0.82), py(P, 0.42), P.h * 0.7, '#ffd9a3', 0.32);
      ctx.fillStyle = '#2b2f3a';                                   // the boundary wall
      ctx.fillRect(P.x, py(P, 0.34), P.w * 0.55, P.h * 0.3);
      ctx.fillStyle = '#1d212b';
      for (let i = 0; i < 9; i++) ctx.fillRect(px(P, i * 0.062), py(P, 0.34), P.w * 0.004, P.h * 0.3);
      cancellata(P, px(P, 0.58), px(P, 0.98), py(P, 0.22), py(P, 0.64));
      ctx.fillStyle = '#9d9788';                                   // the paving
      ctx.fillRect(P.x, py(P, 0.64), P.w, P.h * 0.36);
      ctx.fillStyle = 'rgba(40,36,30,0.18)';
      for (let i = 0; i < 40; i++) ctx.fillRect(px(P, hash(i * 2.1)), py(P, 0.66 + hash(i * 5.3) * 0.32), P.w * 0.01, 2);
      const k = unitScale(P, 0.62, 44);
      const f = figure(P, 'jaemin', px(P, 0.4), py(P, 0.97), k, 'stand', { crop: 44, mood: 'giu' });
      // The envelope: brown paper open at the top, held at chest height, with **the watch**
      // peeking out. A light circle with two hands is enough.
      const bx = f.x + 18 * k;
      const by = f.y + 31 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(bx + 3, by + 4, P.w * 0.075, P.h * 0.13);
      ctx.fillStyle = '#b79463';
      ctx.fillRect(bx, by, P.w * 0.075, P.h * 0.13);
      ctx.fillStyle = '#8f7048';
      ctx.fillRect(bx, by, P.w * 0.075, P.h * 0.02);
      ctx.fillStyle = '#e8e2cc';
      ctx.beginPath();
      ctx.arc(bx + P.w * 0.037, by + P.h * 0.012, P.h * 0.028, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2a2a30';
      ctx.lineWidth = Math.max(1.5, P.h * 0.004);
      ctx.beginPath();
      ctx.moveTo(bx + P.w * 0.037, by + P.h * 0.012);
      ctx.lineTo(bx + P.w * 0.037, by - P.h * 0.008);
      ctx.moveTo(bx + P.w * 0.037, by + P.h * 0.012);
      ctx.lineTo(bx + P.w * 0.047, by + P.h * 0.016);
      ctx.stroke();
      vignette(P, 0.35);
      narrator(P, 'Personal effects returned: one watch.\nEverything else has been confiscated.');
    },
  },
  {
    // **The right hand in a pocket**, for half a panel. The black saloon leaves through the gate
    // behind Jae-min, and what you see through the window is a sleeve and a pocket: it's
    // the same hand as in the funeral room (panel 19 of the cutscene), and a face is
    // never seen.
    id: 'm7-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#7d8cb0', '#c9b9a4', 0.5);
      cancellata(P, px(P, 0.02), px(P, 0.4), py(P, 0.2), py(P, 0.6));
      ctx.fillStyle = '#8f8a7c';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.4);
      // Him, from behind, in front of the gate: small, and **above** the text box.
      figure(P, 'jaemin', px(P, 0.2), py(P, 0.64), unitScale(P, 0.34, 44), 'back', { crop: 44 });
      // The black side panel, on the right, and the rear window in the foreground.
      ctx.fillStyle = '#0c0e13';
      ctx.fillRect(px(P, 0.42), py(P, 0.06), P.w * 0.58, P.h * 0.94);
      ctx.fillStyle = '#1b1f27';
      ctx.fillRect(px(P, 0.42), py(P, 0.06), P.w * 0.58, P.h * 0.02);
      const wx = px(P, 0.46);
      const wy = py(P, 0.12);
      const ww = P.w * 0.5;
      const wh = P.h * 0.46;
      ctx.fillStyle = '#2c3340';                                   // the pillar
      ctx.fillRect(wx - P.w * 0.012, wy - P.h * 0.016, ww + P.w * 0.024, wh + P.h * 0.032);
      ctx.fillStyle = '#56627a';                                   // the glass, with the dawn in it
      ctx.fillRect(wx, wy, ww, wh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh);
      ctx.clip();
      // The torso **without a head**: the pillar cuts above the collar. Shoulder, flank,
      // the forearm coming down, and the pocket with **the wrist going into it**.
      ctx.fillStyle = '#131820';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.08, wy + wh);
      ctx.lineTo(wx + ww * 0.08, wy + wh * 0.4);
      ctx.quadraticCurveTo(wx + ww * 0.1, wy + wh * 0.1, wx + ww * 0.3, wy + wh * 0.06);
      ctx.lineTo(wx + ww * 0.56, wy);
      ctx.lineTo(wx + ww * 0.74, wy + wh * 0.04);
      ctx.quadraticCurveTo(wx + ww * 0.88, wy + wh * 0.12, wx + ww * 0.9, wy + wh * 0.5);
      ctx.lineTo(wx + ww * 0.9, wy + wh);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c9ced8';                                   // the shirt collar
      ctx.fillRect(wx + ww * 0.4, wy, ww * 0.12, wh * 0.07);
      // The forearm: a lighter sleeve, from the elbow to the pocket.
      ctx.fillStyle = '#2a3342';
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.1, wy + wh * 0.2);
      ctx.lineTo(wx + ww * 0.26, wy + wh * 0.16);
      ctx.lineTo(wx + ww * 0.42, wy + wh * 0.66);
      ctx.lineTo(wx + ww * 0.3, wy + wh * 0.74);
      ctx.lineTo(wx + ww * 0.1, wy + wh * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#46556b';
      ctx.lineWidth = Math.max(2, P.h * 0.005);
      ctx.stroke();
      // The pocket: a dark slit on the flank, and the wrist vanishing into it.
      ctx.fillStyle = '#05070a';
      ctx.fillRect(wx + ww * 0.3, wy + wh * 0.72, ww * 0.2, wh * 0.06);
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(wx + ww * 0.35, wy + wh * 0.68, ww * 0.08, wh * 0.06);
      ctx.fillStyle = '#e4e8f0';
      ctx.fillRect(wx + ww * 0.34, wy + wh * 0.62, ww * 0.1, wh * 0.06);
      ctx.restore();
      ctx.fillStyle = 'rgba(210,220,236,0.1)';                     // the reflection on the glass
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.62, wy);
      ctx.lineTo(wx + ww * 0.94, wy);
      ctx.lineTo(wx + ww * 0.58, wy + wh);
      ctx.lineTo(wx + ww * 0.3, wy + wh);
      ctx.closePath();
      ctx.fill();
      vignette(P, 0.4);
      speech(P, [
        { note: true, text: 'A black car comes out of the gate behind him. At the rear window, a right hand in a pocket. The same hand as the sedan outside the funeral hall.' },
      ]);
    },
  },
  {
    // Nine o'clock. **The phone is the only thing in the panel**: a news item, a time, and a sum
    // the narrator does on nobody's behalf — 06:10 and 06:40 are both in the
    // calendar of `10-continuita.md`.
    id: 'm7-6',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1a1f2a', '#0b0e14', 0.6);
      glow(P, px(P, 0.78), py(P, 0.4), P.h * 0.62, '#7fb2d8', 0.22);
      const w = P.w * 0.24;
      const h = P.h * 0.62;
      const x = px(P, 0.78) - w / 2;
      const y = py(P, 0.14);
      ctx.fillStyle = '#05070a';
      ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
      // The hand holding it: the palm underneath, and the fingers curling round the left edge.
      ctx.fillStyle = '#d3a37c';
      ctx.fillRect(x + w * 0.18, y + h + 6, w * 0.64, P.h * 0.16);
      for (let i = 0; i < 3; i++) ctx.fillRect(x - 15, y + h * (0.56 + i * 0.1), 12, h * 0.07);
      ctx.fillStyle = '#e9edf3';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = BLOOD;
      ctx.fillRect(x, y, w, h * 0.09);
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.round(P.h * 0.032)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('속보', x + w * 0.06, y + h * 0.065);
      ctx.fillStyle = '#15181e';
      ctx.font = `800 ${Math.round(P.h * 0.04)}px system-ui, sans-serif`;
      const righe = ['Detainee', 'found dead', 'in his cell.', 'Natural causes.'];
      righe.forEach((t, i) => ctx.fillText(t, x + w * 0.07, y + h * (0.24 + i * 0.11)));
      ctx.fillStyle = 'rgba(21,24,30,0.4)';
      for (let i = 0; i < 4; i++) ctx.fillRect(x + w * 0.07, y + h * (0.74 + i * 0.05), w * (0.86 - i * 0.12), 3);
      ctx.fillStyle = 'rgba(238,242,248,0.55)';
      ctx.font = `600 ${Math.round(P.h * 0.03)}px ui-monospace, monospace`;
      ctx.fillText('09:00', x + w * 0.07, y + h * 0.955);
      vignette(P, 0.5);
      narrator(P, 'Time of death: 06:40.\nSeo Jae-min walked out of that gate at 06:10.');
    },
  },
];

// --- the mission ------------------------------------------------------------------------------

export const M7 = {
  id: 'm7',
  title: 'Six Hours',
  hangul: '여섯 시간',
  act: 2,

  phases: [
    {
      // **A message**, and not a place. Ha-eun can't question Byeon (they've taken
      // the file away from her) and says it with numbers, the way she talks: the name, the time, the why.
      id: 'messaggio',
      hint: 'A message from Ha-eun',
      enter(ctx) {
        ctx.unmark();
        ctx.talk([
          { who: 'Ha-eun', text: '“Byeon Gi-tae, 변기태. Site manager for 한성개발. He\'s in a holding cell in 종로 for the market collapse on the twenty-second of July: two workers dead.”' },
          { who: 'Ha-eun', text: '“Tomorrow at nine the lawyers get him out. They took the case away from me: I can\'t question him.”' },
          { who: 'Ha-eun', text: '“You can, if you end up in there. Tonight.”' },
        ], () => ctx.next());
      },
    },

    {
      id: 'commissariato',
      hint: 'The police station, in 종로 — tonight',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.st.x, s.st.y, { label: '경찰서' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors) return;
        if (dist(pl.x, pl.y, s.st.x, s.st.y) < ARRIVO) ctx.next();
      },
    },

    {
      // Evening. As M6 waits for 14:00, and for the same reason: the blip leads where you
      // wait, and whoever arrives at three in the afternoon doesn't watch the clock turn.
      id: 'sera',
      hint: 'Wait for the evening: arrests go in after 20:00',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.st.x, s.st.y, { label: '경찰서' });
        ctx.point({
          id: 'aspetta',
          key: 'F',
          onFoot: false,
          text: 'wait for the evening',
          reach: 230,
          x: s.st.x,
          y: s.st.y,
          run: (c) => {
            c.waitUntil(SERA);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const h = ctx.game.dayCycle.hour;
        if (h >= SERA) ctx.next();
      },
    },

    panelPhase('m7-apertura', APERTURA),

    {
      // **The objective is the opposite of what you've learnt.** The game asks for what
      // §5.16 already does — one or two stars and no gun in hand — and says only that: all
      // the rest is §5.35's sequence, which ends in `busted` and which this phase takes.
      id: 'arresto',
      hint: 'Get yourself arrested: one or two stars, bare-handed — let them cuff you',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.st.x, s.st.y, { label: '경찰서' });
        ctx.state.libero = 0;
        ctx.state.avvisata = false;
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const dc = game.dayCycle;
        // After midnight arrests are closed: six hours in the cell would end after 06:10, and
        // the time Jae-min gets out is a number in the story. You start again tomorrow evening.
        if (dc.hour < SERA) {
          ctx.toast('No more arrests tonight. Tomorrow evening.', 4.4);
          ctx.goto('sera');
          return;
        }
        st.libero += dt;
        if (!st.avvisata && st.libero > ATTESA_HAEUN) {
          st.avvisata = true;
          const left = Math.max(1, Math.min(4, Math.round(24 - dc.hour)));
          // **A single line**, as the script says.
          ctx.toast(`Ha-eun: “You have ${NUMERI[left]} ${left === 1 ? 'hour' : 'hours'} left.”`, 4.6);
        }
      },
      // The arrest has been **made**: `bustPlayer` has already taken the arsenal, paid the bail and
      // let the six hours pass. Here you go to the cell instead of re-entering the phase.
      busted(ctx) { ctx.next(); },
    },

    {
      // The cell. **No mission box**: `quiet` removes it from the HUD, and the phase doesn't
      // even have a hint. The clock is stopped the whole time.
      id: 'cella',
      quiet: true,
      enter(ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const shop = cella(game);
        ctx.unmark();
        game.dayCycle.paused = true;
        // Byeon: an interior actor, in the next cell. **Before** entering: it's
        // `showFloor` that puts the named characters in the room.
        game.actors.define('byeon', {
          indoor: true, shop: CELLA, level: 0, kind: 'worker', name: 'Byeon Gi-tae', hangul: '변기태',
          state: 'post', role: 'keeper', angle: Math.PI,
          place: (fl) => BYEON(fl),
        });
        if (!game.indoors) game.shops.enter(shop, game, { silent: true });
        const f = game.shops.floor;
        if (!f || f.biz.id !== 'jail') return;
        // **Your cell**, not the corridor: the floor plan's entrance door is on the other
        // side of the bars.
        game.shops.placeOnFloor(game, { x: Math.round(f.w / 2) - 56, y: WALL + 86, angle: 0 });
        const b = BYEON(f);
        ctx.point({
          id: 'byeon', shop: CELLA, level: 0, key: 'E', text: 'talk to the man in the next cell',
          reach: 52, x: Math.round(f.w / 2) - 30, y: b.y,
          run: (c) => {
            if (c.state.parlato) return;
            c.talk([
              { text: '변기태 · Byeon Gi-tae, site manager for 한성개발. He\'s inside for the market collapse: two workers dead. Tomorrow at nine the lawyers get him out.' },
              { who: 'Byeon', text: '“I don\'t talk without my lawyer. And I don\'t talk to whoever they put in the next cell.”' },
              // **Source of call 9** (`story/kkachi.js`): the script gives it to Ryu, who doesn't say it in
              // M6; a site manager who refuses to talk is the right place.
              { who: 'Byeon', text: '“The wall didn\'t collapse. Here you demolish without a crane: you just stop repairing the streets and wait six years. My wall was six years old.”' },
              { who: 'Byeon', text: '(takes a closer look, and stops talking about walls) “You were at the site. On the twenty-second of July. With the folder.”' },
              { who: 'Jae-min', text: '“That wasn\'t me.”' },
              { who: 'Byeon', text: '“It was you. You signed the report and told the lads to go down under the wall. Then the wall came down and you were already in the car.”' },
              { who: 'Jae-min', text: '“What car.”' },
              {
                who: 'Byeon',
                text: '“A black one, with a driver. And you kept your right hand in your pocket, like this, the whole time. Even while you were signing.”',
                note: 'On the twenty-second of July Jae-min was in Los Angeles. He landed on the tenth of August.',
              },
            ], () => {
              c.state.parlato = true;
              c.unmark();
              apparecchiaBranda(c);
            });
          },
        });
        if (st.parlato) apparecchiaBranda(ctx);
      },
      leave(ctx) {
        // If the phase ends another way (a resume), the clock starts again anyway.
        ctx.game.dayCycle.paused = false;
        ctx.game.actors.undefine('byeon');
      },
    },

    {
      // Outside, at dawn. There's no blip: the script says “the walk back to the car,
      // at dawn, is part of the scene”, and the car is where they caught you.
      id: 'alba',
      hint: 'It\'s dawn. Walk out of the gate and go back to the car',
      enter(ctx) { ctx.unmark(); },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors) return;
        if (dist(pl.x, pl.y, s.st.x, s.st.y) > LONTANO) ctx.next();
      },
    },

    panelPhase('m7-chiusura', CHIUSURA),
  ],

  finish(game) {
    // Nine o'clock: panel 6 says it's morning, and the clock mustn't say otherwise.
    const dc = game.dayCycle;
    const wait = finoAlle(dc, 9);
    if (wait > 0.02) {
      dc.advance(wait);
      game.shops.fade = 2.4;
    }
    game.missions.setFlag('cella');
    game.hud.toast('여섯 시간 — complete', 3.4);
  },
};

/**
 * The cot: it appears only after talking to Byeon, because **you don't sleep before
 * knowing what there is to know**. Getting up from the cot is dawn: the clock starts again, is taken
 * to 06:10, and whoever is on guard opens up.
 */
function apparecchiaBranda(ctx) {
  const game = ctx.game;
  ctx.say('Wait for dawn on the bunk');
  ctx.drop('branda');
  ctx.point({
    id: 'branda', shop: CELLA, level: 0, key: 'E', text: 'sit on the bunk and wait for dawn',
    reach: 44, x: WALL + 36, y: WALL + 34,
    run: (c) => {
      if (c.state.alba) return;
      c.state.alba = true;
      game.dayCycle.paused = false;
      c.waitUntil(USCITA);
      game.audio?.ui('move');
      c.talk([
        { who: 'Officer', text: '“Seo Jae-min. Bail has been paid. Here are your personal effects.”' },
        { text: 'A brown paper envelope. Inside there\'s a watch, and nothing else.', note: 'Your weapons stay confiscated, as per regulations.' },
      ], () => {
        game.shops.leave(game);
        c.next();
      });
    },
  });
}
