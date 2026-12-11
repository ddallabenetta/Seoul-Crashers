// Bridge R3 · “The Nine Drives” — end of Act II
//
// The script is in `docs/storia/04-atto-2.md`. Night, the light of the monitors, the 피시방: the
// bridge that closes the act and says **what** 까치 is — and, with its last line, **whose
// voice** the player has been listening to for eight hours. Like R1 and R2 it is a mission like the others:
// a few phases to get there, and the panels.
//
// Three things that are not in the script, and must be stated:
//
//   · **you go there at night.** “Night, light of the monitors” is in the board, and the blip leads to where you
//     wait (decision 3 of `08-domande-aperte.md`): whoever arrives by day waits until 23:00
//     without watching the clock turn, as in M6 and M8;
//   · **the scene is five panels, not three.** Mi-rae's line about the nature of
//     까치 is longer than one box with two more sentences under it: it is split into two boards, just as
//     every overfull board is split (§5.33), and the last three lines — the ones that “matter”
//     according to the script — get their own board;
//   · **the last panel is the dial** — the frequency `91.45` still, five seconds, with
//     nobody speaking (`hold`). The static underneath is the usual one (`bed`, §5.37): it is all
//     that 까치 has in place of a voice, and here it is the only thing there is.
import { panelPhase } from '../core/missions.js';
import { findShop } from './places.js';
import { dist } from '../core/math.js';
import {
  AMBER, CYAN,
  px, py, flat, wash, vignette, glow, hexA, hash,
  dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

const ARRIVO = 260;
/** 23:00: after the shifts, when the hall is half empty and she has time. */
const NOTTE = 23;
const NOTTE_DA = 22.5;
const NOTTE_A = 27;   // until 03:00: the 피시방 closes at 04:00

function sites(game) {
  if (R3._sites) return R3._sites;
  // **The same 피시방 as in M8**, found with the same search: they are two scenes in the same hall.
  R3._sites = { pc: findShop(game, 'pcbang', { district: 'hongdae', near: game.city.spawn, level: 2, visible: true }) };
  return R3._sites;
}

const ora = (h) => (h < NOTTE_A - 24 ? h + 24 : h);

// --- the panels ------------------------------------------------------------------------------

/** Headphones round the neck, as in M8: same drawing, another file because they are two missions. */
function cuffie(P, f) {
  const ctx = P.ctx;
  const k = f.k;
  ctx.fillStyle = '#10141c';
  ctx.fillRect(f.x + 6 * k, f.y + 23 * k, 12 * k, 2 * k);
  ctx.fillStyle = CYAN;
  ctx.fillRect(f.x + 4 * k, f.y + 24 * k, 4 * k, 6 * k);
  ctx.fillRect(f.x + 16 * k, f.y + 24 * k, 4 * k, 6 * k);
}

/** The room behind the hall: a dark wall and the light coming from the monitors beyond. */
function retro(P) {
  wash(P, '#0b0f16', '#05070b', 0.6);
  glow(P, px(P, 0.04), py(P, 0.4), P.h * 0.9, CYAN, 0.1);
}

/** One of the old hard drives: a steel case, a label, a green LED that breathes. */
function disco(P, x, y, w, h, i) {
  const ctx = P.ctx;
  ctx.fillStyle = '#2a2f38';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#9aa3b0';
  ctx.fillRect(x + w * 0.04, y + h * 0.1, w * 0.92, h * 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(x + w * 0.04, y + h * 0.4, w * 0.92, h * 0.04);
  ctx.fillStyle = '#e8e2cc';
  ctx.fillRect(x + w * 0.1, y + h * 0.16, w * 0.4, h * 0.22);
  const on = 0.55 + 0.45 * Math.abs(Math.sin(P.t * (1.4 + hash(i * 3.3)) + i));
  ctx.fillStyle = hexA('#5fe0a8', on);
  ctx.fillRect(x + w * 0.78, y + h * 0.7, w * 0.1, h * 0.12);
}

/** The waveform of a voice: a breathing envelope, and a dense carrier. */
function onda(P, x, y, w, h, ampiezza) {
  const ctx = P.ctx;
  ctx.strokeStyle = hexA(CYAN, 0.9);
  ctx.lineWidth = Math.max(1.5, P.h * 0.004);
  ctx.beginPath();
  const n = 140;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const env = (Math.sin(u * 7 + P.t * 2.1) * 0.5 + 0.5) * (0.4 + 0.6 * Math.sin(u * 3 - P.t * 1.2) ** 2);
    const v = Math.sin(u * 160 + P.t * 14) * env * ampiezza;
    const X = x + u * w;
    const Y = y + h / 2 + v * (h / 2);
    if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
  }
  ctx.stroke();
}

/** The waveform monitor at the top left, and Mi-rae on the right: the same framing for two boards. */
function monitor(P) {
  const ctx = P.ctx;
  retro(P);
  const x = px(P, 0.08);
  const y = py(P, 0.1);
  const w = P.w * 0.6;
  const h = P.h * 0.38;
  ctx.fillStyle = '#12161d';
  ctx.fillRect(x - 8, y - 8, w + 16, h + 16);
  ctx.fillStyle = '#05080c';
  ctx.fillRect(x, y, w, h);
  glow(P, x + w / 2, y + h / 2, P.h * 0.5, CYAN, 0.12);
  ctx.strokeStyle = 'rgba(56,214,255,0.14)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(x, y + (h * i) / 5); ctx.lineTo(x + w, y + (h * i) / 5); ctx.stroke();
  }
  onda(P, x + w * 0.04, y + h * 0.12, w * 0.92, h * 0.7, 0.9);
  ctx.fillStyle = 'rgba(56,214,255,0.7)';
  ctx.font = `600 ${Math.round(P.h * 0.03)}px ui-monospace, monospace`;
  ctx.fillText('91.45 · 까치', x + w * 0.04, y + h * 0.09);
  ctx.fillStyle = '#1b2029';                                   // the monitor's foot
  ctx.fillRect(x + w * 0.44, y + h + 8, w * 0.12, P.h * 0.04);
  const f = figure(P, 'mirae', px(P, 0.84), py(P, 0.5), unitScale(P, 0.34, 32), 'stand', { crop: 32, mood: 'parla' });
  cuffie(P, f);
}

export const PANNELLI = [
  {
    // **Nine hard drives** — nine, like Jo's nine objects — badly wired, and a desk
    // fan keeping them cool. Mi-rae has just opened the cabinet: she stands on the left, with her hand
    // on the door. The static is just above silence: the drives hum.
    id: 'r3-1',
    bed: { kkachi: 0.02 },
    draw(P) {
      const ctx = P.ctx;
      retro(P);
      const x0 = px(P, 0.42);
      const y0 = py(P, 0.26);
      const w = P.w * 0.48;
      const h = P.h * 0.62;
      ctx.fillStyle = '#4a5260';                                   // the cabinet, metal
      ctx.fillRect(x0 - 8, y0 - 8, w + 16, h + 16);
      ctx.fillStyle = '#090c11';
      ctx.fillRect(x0, y0, w, h);
      ctx.fillStyle = '#3a4150';
      for (let r = 1; r < 3; r++) ctx.fillRect(x0, y0 + (h * r) / 3 - 2, w, 4);
      // Three shelves of three drives: nine. Crooked, because badly wired.
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const i = r * 3 + c;
          const dw = w * 0.26;
          const dh = h * 0.2;
          const dx = x0 + w * (0.06 + c * 0.31) + (hash(i * 5.1) - 0.5) * w * 0.02;
          const dy = y0 + (h * r) / 3 + h * 0.1;
          disco(P, dx, dy, dw, dh, i);
        }
      }
      // The cables: tangles running down from the drives to the power strip at the bottom.
      ctx.strokeStyle = 'rgba(20,24,30,0.9)';
      ctx.lineWidth = Math.max(2, P.h * 0.006);
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(x0 + w * (0.12 + i * 0.15), y0 + h * 0.3);
        ctx.quadraticCurveTo(x0 + w * (0.1 + i * 0.16), y0 + h * 0.98, x0 + w * (0.2 + i * 0.12), y0 + h + 12);
        ctx.stroke();
      }
      // The desk fan, **on the top shelf**, facing the drives.
      const fx = x0 + w * 0.92;
      const fy = y0 - P.h * 0.04;
      ctx.fillStyle = '#d6d2c4';
      ctx.fillRect(fx - P.w * 0.012, fy + P.h * 0.04, P.w * 0.024, P.h * 0.05);
      ctx.strokeStyle = '#b9b5a8';
      ctx.lineWidth = Math.max(2, P.h * 0.005);
      ctx.beginPath();
      ctx.arc(fx, fy, P.h * 0.07, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(210,206,190,0.35)';
      for (let b = 0; b < 3; b++) {
        const a = P.t * 18 + (b * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.arc(fx, fy, P.h * 0.064, a, a + 0.9);
        ctx.closePath();
        ctx.fill();
      }
      // Her, on the left, with her hand on the door.
      const f = figure(P, 'mirae', px(P, 0.16), py(P, 0.7), unitScale(P, 0.5, 36), 'stand', { crop: 36, mood: 'fermo' });
      cuffie(P, f);
      vignette(P, 0.45);
      narrator(P, 'Nine hard drives, badly wired. On top, a desk fan.');
    },
  },
  {
    // The monitor with the waveform **moving while 까치 speaks**. Mi-rae on the right. The
    // longest line of the bridge is split into two boards: in a single one, the text would eat
    // the monitor, which is the subject.
    id: 'r3-2',
    bed: { kkachi: 0.035 },
    draw(P) {
      monitor(P);
      vignette(P, 0.4);
      speech(P, [
        { who: 'Jae-min', text: '“Who is it?”' },
        { who: 'Mi-rae', text: '“It isn\'t a who. It\'s thirty years of recordings: intercoms, bugs, calls to the convenience store, family videotapes.”' },
      ]);
    },
  },
  {
    id: 'r3-3',
    bed: { kkachi: 0.035 },
    draw(P) {
      monitor(P);
      vignette(P, 0.4);
      speech(P, [
        { who: 'Mi-rae', text: '“Someone put it all together and taught it to answer. I keep it running and now and then I explain new things to it.”' },
        { who: 'Jae-min', text: '“And whose voice is it?”' },
      ]);
    },
  },
  {
    // **The only thing that hurts**, and the script says to say it: whose voice the
    // player has been listening to for eight hours. A fact, not a clue, and facts are told once.
    id: 'r3-4',
    bed: { kkachi: 0.03 },
    draw(P) {
      retro(P);
      figure(P, 'jaemin', px(P, 0.28), py(P, 0.68), unitScale(P, 0.46, 34), 'back', { crop: 34 });
      const f = figure(P, 'mirae', px(P, 0.74), py(P, 0.62), unitScale(P, 0.5, 32), 'stand', { crop: 32, mood: 'giu' });
      cuffie(P, f);
      vignette(P, 0.5);
      speech(P, [
        { who: 'Mi-rae', text: '“The one who talked the most.”' },
        { who: 'Jae-min', text: '“Meaning?”' },
        { who: 'Mi-rae', text: '“Meaning your father. I think you already knew.”' },
      ]);
    },
  },
  {
    // The dial, **still, and nobody saying anything for a good five seconds**. The static is
    // the station switched on: it is what there is in place of a voice.
    id: 'r3-5',
    hold: 5,
    bed: { kkachi: 0.04 },
    draw(P) {
      flat(P, '#06080c');
      glow(P, px(P, 0.5), py(P, 0.4), P.h * 0.55, AMBER, 0.12);
      dial(P, px(P, 0.16), py(P, 0.28), P.w * 0.68, P.h * 0.3, { from: 90, to: 93, mark: 91.45, label: '91.45' });
      vignette(P, 0.45);
      narrator(P, 'End of Act Two.');
    },
  },
];

// --- the mission -------------------------------------------------------------------------------

export const R3 = {
  id: 'r3',
  title: 'The Nine Drives',
  hangul: '아홉 개의 디스크',
  act: 2,

  phases: [
    {
      id: 'viaggio',
      hint: 'The Hongdae 피시방 — tonight',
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
      // The night. As in M6: the blip leads to where you wait, and you don't watch the hour turn.
      id: 'notte',
      hint: 'Wait for nightfall: Mi-rae answers after 23:00',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pc.x, s.pc.y, { label: '피시방' });
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait for nightfall', reach: 230,
          x: s.pc.x, y: s.pc.y,
          run: (c) => {
            c.waitUntil(NOTTE);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const h = ora(ctx.game.dayCycle.hour);
        if (h >= NOTTE_DA && h < NOTTE_A) ctx.next();
      },
    },

    {
      id: 'pcbang',
      hint: 'The 피시방: go in',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.mark(s.pc.x, s.pc.y, { label: '피시방' });
        // The place is open until four, but whoever comes in at 03:30 finds it closed: it
        // is held open for the scene, and `finish` releases it.
        game.shops.hold(s.pc.id);
        ctx.on('floorShown', (shop, idx) => {
          if (shop.id === s.pc.id && idx === s.pc.level) ctx.next();
        });
        const it = game.shops.active;
        if (it && it.shop.id === s.pc.id && it.cur === s.pc.level) ctx.next();
      },
    },

    panelPhase('r3', PANNELLI),
  ],

  finish(game) {
    const s = sites(game);
    if (s.pc) game.shops.release(s.pc.id);
    // **Act II is over.** No mission is left in progress: the next one belongs to Act III.
    game.missions.setFlag('dischi');
    game.missions.setFlag('atto2');
    game.hud.toast('이름 — Act II complete', 4);
  },
};
