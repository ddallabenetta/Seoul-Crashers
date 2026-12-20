// Link R4 · “The fourth save” — before M12
//
// The script is in `docs/storia/05-atto-3.md`. Two panels and one thing that happens in the menu: on the
// ferry back the `91.45` comes back, suddenly and loud, and from this moment to the end of the game the pause
// menu has a fourth autosave (`ui/saveslots.js`) that can't be loaded.
//
// Choices the script doesn't state, to be declared:
//
//   · **the ferry back leaves 제주항 at 15:10**, eleven hours after the 04:10: it's the number 까치 says,
//     and the clock makes it true. Whoever arrives earlier waits (`F`);
//   · **it lands in Busan**, at the 부산항 terminal, with the car: from there Seoul is the Gyeongbu, or the
//     train. M12 begins with the drive back (`story/m12.js`).
import { findBusan } from './places.js';
import { findJeju, attraversa, ORE_DI_MARE } from './traghetto.js';
import { dist } from '../core/math.js';
import {
  CYAN, AMBER,
  px, py, flat, wash, vignette, glow, hexA, hash,
  dial, speech, car,
} from '../render/panelkit.js';

/** The ferry back: eleven hours after the 04:10. */
const RITORNO = 15 + 10 / 60;
const BANCHINA = 300;

function sites(game) {
  if (R4._sites?.city === game.city) return R4._sites;
  R4._sites = { city: game.city, porto: findJeju(game, 'jeju-port'), traghetti: findBusan(game, 'traghetti') };
  return R4._sites;
}

export const PANNELLI = [
  {
    // Jae-min in the dark in the car, stopped, engine running, on the ferry back. The voice comes back loud.
    id: 'r4-1',
    bed: { kkachi: 0.06 },
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#07090c');
      glow(P, px(P, 0.5), py(P, 0.45), P.h * 0.5, AMBER, 0.12);
      // The dashboard from inside: the wheel's rim and the radio's amber glow.
      ctx.fillStyle = '#12151a';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.4);
      ctx.strokeStyle = '#1e232b';
      ctx.lineWidth = P.h * 0.04;
      ctx.beginPath();
      ctx.arc(px(P, 0.3), py(P, 0.9), P.h * 0.3, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = AMBER;
      ctx.fillRect(px(P, 0.58), py(P, 0.66), P.w * 0.16, P.h * 0.05);
      glow(P, px(P, 0.66), py(P, 0.68), P.h * 0.22, AMBER, 0.4);
      ctx.fillStyle = '#07090c';
      ctx.font = `700 ${Math.round(P.h * 0.035)}px monospace`;
      ctx.fillText('91.45', px(P, 0.6), py(P, 0.7));
      // Through the windscreen, the hold's ribs and a strap.
      ctx.fillStyle = '#161a20';
      for (let i = 0; i < 5; i++) ctx.fillRect(px(P, 0.1 + i * 0.2), py(P, 0.05), P.w * 0.015, P.h * 0.5);
      vignette(P, 0.55);
      speech(P, [
        // source: none — it's a fact the radio states, like the service lines: the hours are the clock's.
        { who: '91.45', kkachi: true, text: '(comes back, suddenly, loud) “You\'ve been gone eleven hours.”' },
        { who: 'Jae-min', text: '“I found the cassette.”' },
        { who: '91.45', kkachi: true, text: '“What cassette.”' },
        { who: 'Jae-min', text: '“The one where he explains how they made you.”' },
        // source: the opening, panel 26, and M4 — the same answer, word for word.
        { who: '91.45', kkachi: true, text: '(seven seconds of static) “I didn\'t say anything wrong, so that\'s not the question.”' },
        { who: 'Jae-min', text: '“That\'s the third time you\'ve told me that. Always the same.”' },
        { who: '91.45', kkachi: true, text: '“It\'s the first.”' },
      ]);
    },
  },
  {
    // The dial. The needle trembles between 91.4 and 91.5, and stops.
    id: 'r4-2',
    hold: 3,
    bed: { kkachi: 0.04 },
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0b0e13', '#050608', 1);
      glow(P, px(P, 0.5), py(P, 0.45), P.h * 0.6, AMBER, 0.14);
      const k = Math.max(0, 1 - P.t / 2.4);
      const mark = 91.45 + Math.sin(P.t * 9) * 0.05 * k;
      dial(P, px(P, 0.12), py(P, 0.3), P.w * 0.76, P.h * 0.3, { from: 91, to: 92, mark, label: '91.45' });
      ctx.fillStyle = hexA(CYAN, 0.25 * k);
      for (let i = 0; i < 18; i++) {
        const x = px(P, 0.12) + hash(i * 7.7 + Math.floor(P.t * 12)) * P.w * 0.76;
        ctx.fillRect(x, py(P, 0.66) + hash(i * 3.1) * P.h * 0.02, P.w * 0.02, 2);
      }
      vignette(P, 0.45);
    },
  },
];

export const R4 = {
  id: 'r4',
  title: 'The fourth save',
  hangul: '네 번째 저장',
  act: 3,
  _sites: null,

  phases: [
    {
      id: 'porto',
      hint: 'The ferry back leaves 제주항 at 15:10 — by car',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.porto || !s.traghetti) { ctx.next(); return; }
        const a = s.porto.approach;
        ctx.mark(a.x, a.y, { label: '제주항' });
        ctx.point({
          id: 'imbarca-ritorno', key: 'F', onFoot: false, text: 'drive onto the ferry back', reach: BANCHINA,
          x: a.x, y: a.y,
          run: (c) => {
            const h = c.game.dayCycle.hour;
            if (!(h >= RITORNO - 0.05 && h < RITORNO + 0.25)) c.waitUntil(RITORNO);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const a = sites(game).porto?.approach;
        const pl = game.player;
        const aPiedi = a && pl.onFoot && !game.indoors && dist(pl.x, pl.y, a.x, a.y) < BANCHINA;
        ctx.say(aPiedi ? 'The ferry takes cars: come back at the wheel' : 'The ferry back leaves 제주항 at 15:10 — by car');
      },
    },

    {
      id: 'ritorno',
      enter(ctx) {
        ctx.unmark();
        ctx.panels('r4', PANNELLI, () => {
          const game = ctx.game;
          if (game.areaAt(game.player.x, game.player.y)?.id === 'jeju') {
            attraversa(game, sites(game).traghetti.approach, ORE_DI_MARE, '부산항 · Busan Port');
          }
          ctx.next();
        });
      },
    },
  ],

  finish(game) {
    game.missions.setFlag('quarto');
    game.hud.toast('네 번째 저장 — complete', 3.4);
  },
};
