// M1 · “Another Man's Coat” — 남의 옷
//
// The script is in `docs/storia/03-atto-1.md` and it is in charge. Hongdae →
// Myeongdong, the morning of 11 August, `08:24`. It is the mission that teaches: no
// timer, no pressure, and **no failure** — dying or getting arrested
// puts the player back at the start of the phase they were in, which is what the
// system does for all of them (`core/missions.js`).
//
// Three things in this mission are not decoration:
//
//   · **the second stop** gives the line the whole mission is worth — someone in
//     that jacket collected in Myeongdong *last night*, while Jae-min was at the
//     funeral. It is the first clue to the two Jae-mins and it comes back in M3 and M8;
//   · **the third stop doesn't pay**, and it isn't a punishment: it is the story's
//     first wall. The shutter with the survey seal stays sealed for the rest
//     of the game (`shops.seal`, and it's in the save);
//   · **the 당구장 opens at 15:00** and here it is half past eight. It isn't an oversight in the
//     script: the hall is open because it's Tuesday and the takings are counted, and the game says so
//     with `shops.hold` — the address is open because the story says so.
import { panelPhase } from '../core/missions.js';
import { findShop, tillPoint } from './places.js';
import { won } from '../entities/shops.js';
import {
  CYAN, AMBER, BLOOD,
  px, py, flat, wash, vignette, glow, hash,
  block, sign, poster, wetFloor, car, dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

const PIZZO_BILIARDO = 210000;
const PIZZO_BAR = 260000;
const SIGILLO = '한성개발 · 감정 중 — appraisal in progress';

/**
 * The three addresses, searched for once per session.
 *
 * They aren't in the save: the city is born from a fixed seed and the search is
 * deterministic, so deriving them is safer than remembering them — a saved
 * address would survive a change to the generation and point to a
 * building that has meanwhile become another one (§4).
 */
function sites(game) {
  if (M1._sites) return M1._sites;
  const from = game.city.spawn;
  const pool = findShop(game, 'billiards', { district: 'hongdae', near: from });
  const bar = findShop(game, 'bar', { district: 'myeongdong', near: from, avoid: [pool?.id] });
  // The market stall: a neighbourhood diner, far enough from the
  // hall to be a third trip and not a second step.
  const stall = findShop(game, 'bunsik', {
    district: 'hongdae', near: from, minDist: 700, avoid: [pool?.id, bar?.id],
  });
  M1._sites = { pool, bar, stall };
  return M1._sites;
}

/** Chun-sik on his stool at the 당구장. `story/visite.js` also puts him back after loading. */
export function defineChunsik(game) {
  const s = sites(game);
  if (!s.pool) return null;
  game.actors.define('chunsik', {
    indoor: true, shop: s.pool.id, level: s.pool.level,
    kind: 'gangster', name: 'Chun-sik', hangul: '안춘식',
    angle: Math.PI / 2,
    place: (f) => ({ x: f.till.x - 62, y: f.till.y + 8 }),
  });
  return s.pool;
}

export const poolSite = (game) => sites(game).pool;

function pay(ctx, amount, reason) {
  ctx.game.player.money += amount;
  ctx.toast(`${reason} · ${won(amount)}`, 3);
  ctx.game.audio?.ui('ok');
}

// --- the panels -------------------------------------------------------------------

export const APERTURA = [
  {
    // The Hongdae alley by day, which is the same framing as the end
    // of the opening seen in daylight: the unlit signs are the difference.
    id: 'm1-1',
    draw(P) {
      const ctx = P.ctx;
      // Morning sky between two walls: it is **the same framing** as the opening's last
      // panel, and the only difference is that now you can see. The
      // sky must be left open in the middle, or the alley turns back into last night.
      wash(P, '#b9c4d2', '#7d8794', 0.5);
      block(P, P.x, py(P, -0.02), P.w * 0.27, P.h * 0.82, '#3c424e');
      block(P, px(P, 0.75), py(P, -0.06), P.w * 0.25, P.h * 0.86, '#454b58');
      block(P, px(P, 0.27), py(P, 0.1), P.w * 0.2, P.h * 0.58, '#4d5461');
      block(P, px(P, 0.55), py(P, 0.16), P.w * 0.2, P.h * 0.52, '#565d6b');
      // The signs are there and aren't lit: no glow, a dull tint. It's the
      // only way a neon says “day” without being switched off.
      sign(P, '노래방', px(P, 0.13), py(P, 0.26), { size: P.h * 0.075, color: '#b08aa8', glowR: 0 });
      sign(P, '분식', px(P, 0.87), py(P, 0.22), { size: P.h * 0.07, color: '#b3a68e', glowR: 0 });
      poster(P, px(P, 0.3), py(P, 0.3), P.w * 0.13, P.h * 0.26, [
        { text: '철거예정' }, { text: '9. 21.' },
      ], { tilt: 0.07 });
      poster(P, px(P, 0.58), py(P, 0.34), P.w * 0.12, P.h * 0.24, [
        { text: '철거예정' }, { text: '한성개발' },
      ], { tilt: -0.09, paper: '#cfc8b8' });
      // The tarmac, and on it the father's car: it rained all night and the
      // reflections of the unlit signs are the only thing left of that scene.
      ctx.fillStyle = '#3a4049';
      ctx.fillRect(P.x, py(P, 0.68), P.w, P.h * 0.32);
      wetFloor(P, py(P, 0.68), ['#b9c4d2', '#7b6478'], { alpha: 0.3 });
      car(P, px(P, 0.5), py(P, 0.92), P.w * 0.46, '#2f3742', { glass: '#5a6d80' });
      vignette(P, 0.4);
      narrator(P, '백호파, the White Tiger. His father\'s gang,\ncollecting in this neighbourhood for thirty years.');
    },
  },
  {
    // The dial. Kkachi has no voice (the panels are text only): they have a
    // frequency, which is why the panel is the radio and not a face.
    id: 'm1-2',
    draw(P) {
      flat(P, '#0b0e14');
      glow(P, px(P, 0.5), py(P, 0.3), P.h * 0.5, AMBER, 0.16);
      dial(P, px(P, 0.14), py(P, 0.16), P.w * 0.72, P.h * 0.26, {
        from: 90, to: 93, mark: 91.45, label: '91.45',
      });
      speech(P, [
        { who: '91.45', kkachi: true, text: '“The 백호파 collects protection money on Tuesdays, always at the same three places.\nToday is Tuesday and nobody has gone.”' },
        { who: 'Jae-min', text: '“That\'s none of my business.”' },
        { who: '91.45', kkachi: true, text: '“You\'re wearing the jacket of the man who collected it. That\'s enough for the neighbourhood.”' },
      ]);
    },
  },
  {
    // The hand-drawn map. It is the only panel in the game drawn by a character and
    // not by the camera: crooked lines, circles gone over twice, no scale.
    id: 'm1-3',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#d9d2c0');
      // The paper grain.
      for (let i = 0; i < 200; i++) {
        ctx.fillStyle = `rgba(90,78,60,${hash(i * 3.7) * 0.12})`;
        ctx.fillRect(px(P, hash(i * 1.9)), py(P, hash(i * 5.1)), 2, 2);
      }
      ctx.strokeStyle = '#2b2a26';
      ctx.lineWidth = Math.max(2, P.h * 0.006);
      const road = (x1, y1, x2, y2) => {
        ctx.beginPath();
        ctx.moveTo(px(P, x1), py(P, y1));
        ctx.lineTo(px(P, x2), py(P, y2));
        ctx.stroke();
      };
      road(0.06, 0.3, 0.94, 0.26);
      road(0.1, 0.62, 0.9, 0.66);
      road(0.24, 0.12, 0.3, 0.8);
      road(0.66, 0.1, 0.6, 0.82);
      // The river, dashed: whoever drew this sheet doesn't cross it.
      ctx.setLineDash([P.w * 0.02, P.w * 0.015]);
      ctx.strokeStyle = '#4a5f6b';
      road(0.04, 0.88, 0.96, 0.8);
      ctx.setLineDash([]);

      // The three stops, circled twice by hand. The label sits **under** the
      // circle and not inside it: inside, at the panel's scale, the place name
      // and the red mark become a single blot.
      const spot = (u, v, label) => {
        ctx.strokeStyle = BLOOD;
        ctx.lineWidth = Math.max(2, P.h * 0.009);
        for (const r of [0.075, 0.064]) {
          ctx.beginPath();
          ctx.ellipse(px(P, u), py(P, v), P.w * r * 0.6, P.h * r, 0.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.font = `700 ${Math.round(P.h * 0.062)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
        ctx.textAlign = 'center';
        // A paper veil under the writing: on top of a black road it can't be read.
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(217,210,192,0.85)';
        ctx.fillRect(px(P, u) - tw / 2 - 4, py(P, v + 0.1), tw + 8, P.h * 0.08);
        ctx.fillStyle = '#22211d';
        ctx.fillText(label, px(P, u), py(P, v + 0.16));
        ctx.textAlign = 'left';
      };
      spot(0.25, 0.32, '당구장');
      spot(0.7, 0.26, '술집');
      spot(0.55, 0.62, '시장');

      ctx.save();
      ctx.translate(px(P, 0.08), py(P, 0.94));
      ctx.rotate(-0.09);
      ctx.fillStyle = '#22211d';
      ctx.font = `800 ${Math.round(P.h * 0.11)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('화요일', 0, 0);
      ctx.restore();
      narrator(P, '당구장, pool hall. 술집, bar.\nAt the bottom of the sheet: 화요일, Tuesday.');
    },
  },
];

export const CHIUSURA = [
  {
    // The cloth, the money, and how little of it there is. Nobody in this panel: it's the
    // sum that speaks, and it must be seen on its own.
    id: 'm1-4',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#141a17');
      // The table, in three-quarter view: wooden cushion and cloth.
      ctx.fillStyle = '#4a3524';
      ctx.fillRect(px(P, 0.06), py(P, 0.2), P.w * 0.88, P.h * 0.66);
      ctx.fillStyle = '#2f6b4d';
      ctx.fillRect(px(P, 0.1), py(P, 0.26), P.w * 0.8, P.h * 0.54);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(px(P, 0.1), py(P, 0.26), P.w * 0.8, P.h * 0.08);
      // Three balls: two white and one red, which is the Korean game.
      const ball = (u, v, c) => {
        glow(P, px(P, u), py(P, v), P.h * 0.05, '#000000', 0.3);
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(px(P, u), py(P, v), P.h * 0.032, 0, Math.PI * 2);
        ctx.fill();
      };
      ball(0.22, 0.66, '#e9e3d4');
      ball(0.3, 0.72, '#d8d2c2');
      ball(0.78, 0.4, BLOOD);
      // The bundles of notes. Few and counted, but **big**: they are the panel's
      // subject, and on a green cloth three low piles disappear.
      for (let i = 0; i < 3; i++) {
        const u = 0.36 + i * 0.14;
        const alte = 3 + i;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(px(P, u) + P.w * 0.006, py(P, 0.56) + P.h * 0.012, P.w * 0.12, P.h * 0.05);
        for (let k = 0; k < alte; k++) {
          ctx.fillStyle = k % 2 ? '#c8b98d' : '#ded0a4';
          ctx.fillRect(px(P, u), py(P, 0.56) - k * P.h * 0.026, P.w * 0.12, P.h * 0.05);
          ctx.fillStyle = 'rgba(70,58,34,0.4)';
          ctx.fillRect(px(P, u), py(P, 0.56) - k * P.h * 0.026, P.w * 0.12, P.h * 0.008);
          ctx.fillStyle = 'rgba(70,58,34,0.25)';
          ctx.fillRect(px(P, u + 0.045), py(P, 0.565) - k * P.h * 0.026, P.w * 0.03, P.h * 0.036);
        }
      }
      vignette(P, 0.6);
      narrator(P, `Counted out on the felt: ${won(PIZZO_BILIARDO + PIZZO_BAR)}.\nOf the three places on the sheet, one didn't open.`);
    },
  },
  {
    // Chun-sik and the phone. The light comes from the screen, from below: it's the panel's only
    // source, and it is there to show that he is looking at a photograph.
    id: 'm1-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1d2420', '#0d110f');
      block(P, px(P, 0.02), py(P, 0.3), P.w * 0.24, P.h * 0.5, '#182220');
      block(P, px(P, 0.78), py(P, 0.24), P.w * 0.22, P.h * 0.56, '#16201e');
      // The light comes from the phone, from below and from the right: it's the panel's only
      // source, and it's what says he is looking at a photograph.
      glow(P, px(P, 0.66), py(P, 0.5), P.h * 0.38, CYAN, 0.34);
      figure(P, 'chunsik', px(P, 0.38), py(P, 0.66), unitScale(P, 0.56, 32), 'lean', {
        crop: 32, mood: 'parla',
      });
      // The phone, edge-on, outside the silhouette: inside it vanishes.
      ctx.fillStyle = '#1b2228';
      ctx.fillRect(px(P, 0.6), py(P, 0.32), P.w * 0.12, P.h * 0.3);
      ctx.fillStyle = '#9fd8ef';
      ctx.fillRect(px(P, 0.612), py(P, 0.335), P.w * 0.096, P.h * 0.27);
      // The photographed seal: the shutter and the white paper on it.
      ctx.fillStyle = 'rgba(20,26,30,0.55)';
      ctx.fillRect(px(P, 0.612), py(P, 0.42), P.w * 0.096, P.h * 0.185);
      ctx.fillStyle = '#e8e2d4';
      ctx.fillRect(px(P, 0.632), py(P, 0.45), P.w * 0.056, P.h * 0.09);
      ctx.fillStyle = BLOOD;
      ctx.fillRect(px(P, 0.632), py(P, 0.45), P.w * 0.056, P.h * 0.014);
      vignette(P, 0.55);
      speech(P, [
        { who: 'Chun-sik', text: '“It goes like this: first they put the seal on, then they clear people out, then the crane arrives.\nThree years ago it was two streets. Last year, six. Now it\'s the market.”' },
        { who: 'Jae-min', text: '“And what does the 백호파 do?”' },
        { who: 'Chun-sik', text: '“The 백호파 collects on Tuesdays, boy.”' },
      ]);
    },
  },
];

// --- the mission --------------------------------------------------------------------

export const M1 = {
  id: 'm1',
  title: 'Another Man\'s Coat',
  hangul: '남의 옷',
  act: 1,

  /**
   * What must be true **before** each phase, and must be redone also
   * when resuming from a save: the two addresses held open outside
   * their hours and the market's shutter, which from here on never reopens.
   */
  prepare(game) {
    const s = sites(game);
    if (s.pool) game.shops.hold(s.pool.id);
    if (s.bar) game.shops.hold(s.bar.id);
    if (s.stall) game.shops.seal(s.stall.id, `Shutter sealed · ${SIGILLO}`);
  },

  phases: [
    {
      // The trigger is the same as Kkachi's line at the end of the opening: the
      // engine running. Whoever gets out and walks starts nothing, and that's how
      // the game teaches that the voice lives in the dashboard.
      id: 'motore',
      hint: 'Your father\'s car is right out front',
      enter(ctx) {
        ctx.unmark();
        ctx.on('enterVehicle', () => ctx.next());
        ctx.on('radioOn', (inCar) => { if (inCar) ctx.next(); });
      },
    },

    panelPhase('m1-apertura', APERTURA),

    {
      id: 'biliardo',
      hint: 'The Hongdae 당구장 — today is Tuesday',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pool.x, s.pool.y, { label: '당구장' });
        ctx.state.t = ctx.state.t || 0;
        ctx.on('shopEnter', (shop) => { if (shop.id === s.pool.id) ctx.next(); });
      },
      tick(dt, ctx) {
        // The bridges line arrives after a stretch of road, not straight away: it is a
        // comment on what the player is looking at, and if it starts as soon as the engine
        // is on it comments on a motionless alley.
        ctx.state.t += dt;
        if (ctx.state.t < 14 || ctx.state.said) return;
        ctx.state.said = 1;
        ctx.radio({ kkachi: true, text: '“Three bridges from here to Myeongdong. They appraised Hongdae in March.”' });
      },
    },

    {
      id: 'pizzo1',
      hint: 'Go up to the hall and collect',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pool.x, s.pool.y, { label: '당구장' });
        tillPoint(ctx, 'pizzo1', s.pool, 'collect the Tuesday protection money', () => {
          ctx.talk([
            { text: 'Four of them play and don\'t look up from the table. The fifth puts down his cue, opens a drawer under the counter and counts.' },
            { who: 'The fifth man', text: '“Tuesday.”' },
            { who: 'Jae-min', text: '“Tuesday.”' },
          ], () => {
            pay(ctx, PIZZO_BILIARDO, '당구장 — collected');
            ctx.next();
          });
        });
      },
    },

    {
      id: 'bar',
      hint: 'The Myeongdong 술집',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.bar.x, s.bar.y, { label: '술집' });
        ctx.on('shopEnter', (shop) => { if (shop.id === s.bar.id) ctx.next(); });
      },
    },

    {
      id: 'pizzo2',
      hint: 'The owner is at the counter',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.bar.x, s.bar.y, { label: '술집' });
        tillPoint(ctx, 'pizzo2', s.bar, 'collect the Tuesday protection money', () => {
          ctx.talk([
            { who: 'Owner', text: '“But you already collected last night. You. Yesterday. Same jacket.”' },
            { who: 'Jae-min', text: '“Last night I was at my father\'s funeral.”' },
            {
              who: 'Owner',
              text: '“Sure, sure.” (laughs) “…Sure.”',
              note: 'Last night someone in that jacket collected in Myeongdong.',
            },
          ], () => {
            pay(ctx, PIZZO_BAR, '술집 — collected');
            ctx.next();
          });
        });
      },
    },

    {
      id: 'mercato',
      hint: 'The third place: the market stall',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.stall.x, s.stall.y, { label: '시장' });
        ctx.point({
          id: 'sigillo',
          key: 'E',
          text: 'read the seal on the shutter',
          reach: 46,
          x: s.stall.x,
          y: s.stall.y,
          run: () => {
            ctx.talk([
              { text: 'A 한성개발 seal on the shutter: 감정 중 — appraisal in progress.\nThe stall has been shut for nine days.' },
            ], () => ctx.next());
          },
        });
      },
    },

    {
      id: 'ritorno',
      hint: 'Go back to the 당구장: Chun-sik is waiting',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.mark(s.pool.x, s.pool.y, { label: '당구장' });
        // Now, and not at the start of the mission: the first time the hall belonged to whoever
        // was playing, and Chun-sik sitting in there would have been one of the four.
        defineChunsik(game);
        ctx.on('shopEnter', (shop) => { if (shop.id === s.pool.id) ctx.next(); });
      },
    },

    panelPhase('m1-chiusura', CHIUSURA),
  ],

  /** The end. The protection money is in your pocket, the market stays sealed, and M2 starts by itself. */
  finish(game) {
    game.hud.toast('남의 옷 — complete', 3.2);
  },
};
