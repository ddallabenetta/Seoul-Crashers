// Bridge R1 · “Cold Tea” — after M4
//
// The script is in `docs/storia/03-atto-1.md`, at the end. Three panels and no
// gameplay: you go round the back of the 당구장, and Act I ends there.
//
// **The bridge is a mission like the others**, not a special case in the
// engine: it has an id, a row of phases (just one, plus the panels) and ends
// by raising a flag. It is the shape R2, R3 and R4 will have too, and it's worth it being
// this one — a bridge with its own system would be a second engine
// to maintain for four scenes.
//
// What this scene really does lies in **one word**: Chun-sik says “says”
// instead of “used to say”, and nobody corrects him. Panel 3 doesn't explain what it
// means — it only says it is the third time in three days, which is enough
// to stop believing it is a typo. Whoever touches these lines should mind
// that verb: it is Act III's revelation, laid on the table here.
import { panelPhase } from '../core/missions.js';
import { findShop } from './places.js';
import {
  px, py, wash, vignette, glow, hash,
  block, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

function sites(game) {
  if (R1._sites) return R1._sites;
  // The same 당구장 as in M1, found again with the same deterministic search: the
  // story places nothing and remembers nothing, it searches (§5.29).
  R1._sites = { pool: findShop(game, 'billiards', { district: 'hongdae', near: game.city.spawn }) };
  return R1._sites;
}

// --- the panels -------------------------------------------------------------------

/** A ceramic cup seen in three-quarter view. Three alike, and one full. */
function tazza(P, u, v, s, piena) {
  const ctx = P.ctx;
  const x = px(P, u);
  const y = py(P, v);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + s * 0.1, y + s * 0.34, s * 0.6, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d7d2c6';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, y - s * 0.4);
  ctx.lineTo(x + s * 0.5, y - s * 0.4);
  ctx.lineTo(x + s * 0.38, y + s * 0.3);
  ctx.lineTo(x - s * 0.38, y + s * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f0ece2';
  ctx.fillRect(x - s * 0.5, y - s * 0.44, s, s * 0.06);
  // The tea, and **no steam**: it is cold, and that's all the panel has to
  // say. A wisp of smoke here would be a half-second lie.
  ctx.fillStyle = piena ? '#6b5a33' : 'rgba(120,112,96,0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.36, s * 0.46, s * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();
}

export const PANNELLI = [
  {
    // The back of the 당구장, in the morning. Three cups on a table: two empty and one
    // full. Whoever has counted them already knows someone is missing, and nobody says it.
    id: 'r1-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#ded6bf', '#8d8a7c', 0.5);
      // The light comes from an open door on the left: real morning, not neon.
      glow(P, px(P, 0.08), py(P, 0.3), P.h * 0.9, '#ffe6b8', 0.26);
      block(P, px(P, 0.66), py(P, -0.04), P.w * 0.36, P.h * 0.62, '#5c594e');
      // Him **before** the table: whoever puts a character behind a piece of furniture
      // always draws the furniture second — it's the lesson of Jo Ok-bun (§5.29),
      // who at her first audition found the counter across her forehead.
      figure(P, 'chunsik', px(P, 0.5), py(P, 0.78), unitScale(P, 0.52, 30), 'seat', {
        crop: 30, mood: 'giu',
      });
      // The table, in three-quarter view, taking up the bottom third of the panel.
      ctx.fillStyle = '#6b5136';
      ctx.fillRect(px(P, 0.04), py(P, 0.68), P.w * 0.92, P.h * 0.26);
      ctx.fillStyle = '#8a6c48';
      ctx.fillRect(px(P, 0.04), py(P, 0.68), P.w * 0.92, P.h * 0.035);
      // The three cups, on the table and **all three visible**: they are the panel's
      // punchline, and one hidden behind a shoulder is a cup that isn't there.
      tazza(P, 0.2, 0.73, P.h * 0.11, false);
      tazza(P, 0.4, 0.75, P.h * 0.11, false);
      tazza(P, 0.74, 0.73, P.h * 0.11, true);
      vignette(P, 0.3);
      narrator(P, 'Back room of the 당구장, 09:05. Three cups.\nTwo have been empty since last night. The third is full, and cold.');
    },
  },
  {
    // Standing, with the sheets in hand. **He doesn't put them down**, and the pose says so: arms
    // low, no table. It is the only panel in the act in which the two talk to each other
    // without either of them looking at the other.
    id: 'r1-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#c9c2ad', '#6e6b60', 0.5);
      glow(P, px(P, 0.1), py(P, 0.22), P.h * 0.8, '#ffe6b8', 0.2);
      block(P, px(P, 0.0), py(P, 0.02), P.w * 0.14, P.h * 0.56, '#5a574d');
      // **Both above the dialogue box.** Three voices take up
      // almost half the panel, and a full figure reaching the ground ends up
      // inside the text: the body is cut at mid-thigh and moved up.
      figure(P, 'chunsik', px(P, 0.76), py(P, 0.54), unitScale(P, 0.44, 30), 'seat', {
        crop: 30, mood: 'parla',
      });
      figure(P, 'jaemin', px(P, 0.3), py(P, 0.56), unitScale(P, 0.52, 40), 'stand', {
        crop: 40, mood: 'fermo',
      });
      // The sheets, in hand, at thigh height: folded in two and still damp.
      ctx.save();
      ctx.translate(px(P, 0.4), py(P, 0.36));
      ctx.rotate(0.22);
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(3, 4, P.w * 0.09, P.h * 0.17);
      ctx.fillStyle = '#d9d3c2';
      ctx.fillRect(0, 0, P.w * 0.09, P.h * 0.17);
      ctx.fillStyle = 'rgba(90,100,110,0.24)';
      ctx.fillRect(0, P.h * 0.11, P.w * 0.09, P.h * 0.06);
      ctx.fillStyle = 'rgba(40,38,34,0.4)';
      for (let i = 0; i < 4; i++) ctx.fillRect(P.w * 0.012, P.h * (0.025 + i * 0.022), P.w * (i % 2 ? 0.055 : 0.035), P.h * 0.007);
      ctx.restore();
      vignette(P, 0.4);
      speech(P, [
        { who: 'Jae-min', text: '“You knew it wasn\'t him.”' },
        { who: 'Chun-sik', text: '“I knew I had to bury someone. They didn\'t tell me who, and I didn\'t ask.”' },
        { who: 'Jae-min', text: '“Uncle.”' },
      ]);
    },
  },
  {
    // The verb. Chun-sik notices — his face says so, eyes lowered — and
    // **doesn't correct it**. The panel is empty on purpose: a cup, a hand, and
    // two lines. Whoever puts anything else in it covers the only thing there.
    id: 'r1-3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#a9a493', '#54524a', 0.45);
      glow(P, px(P, 0.12), py(P, 0.24), P.h * 0.7, '#ffe6b8', 0.14);
      ctx.fillStyle = '#6b5136';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.26);
      ctx.fillStyle = '#7d6142';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.035);
      // The wood grain: three dark lines and nothing more.
      ctx.fillStyle = 'rgba(60,44,28,0.35)';
      for (let i = 0; i < 3; i++) ctx.fillRect(P.x, py(P, 0.8 + i * 0.06), P.w, P.h * 0.01 * (1 + hash(i * 5.5)));
      figure(P, 'chunsik', px(P, 0.46), py(P, 0.98), unitScale(P, 0.82, 36), 'seat', {
        crop: 36, mood: 'giu',
      });
      tazza(P, 0.62, 0.7, P.h * 0.13, true);
      vignette(P, 0.5);
      speech(P, [
        { who: 'Chun-sik', text: '“Boy, your father always says one thing: in Seoul, people lie out of respect.”' },
        { who: 'Jae-min', text: '(very quietly) “Says.”' },
        { text: 'It\'s the third time in three days he has spoken of him in the present tense.', note: true },
      ]);
      narrator(P, 'End of Act One.');
    },
  },
];

// --- the bridge ---------------------------------------------------------------------

export const R1 = {
  id: 'r1',
  title: 'Cold Tea',
  hangul: '식은 차',
  act: 1,

  prepare(game) {
    const s = sites(game);
    // The hall opens at 15:00 and this scene is in the morning: the story holds the
    // door open, as in M1 (`shops.hold`).
    if (s.pool) game.shops.hold(s.pool.id);
  },

  phases: [
    {
      id: 'ritrovo',
      hint: 'Chun-sik is waiting behind the 당구장',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.pool) { ctx.next(); return; }
        ctx.mark(s.pool.x, s.pool.y, { label: '당구장' });
        ctx.on('shopEnter', (shop) => { if (shop.id === s.pool.id) ctx.next(); });
      },
    },

    panelPhase('r1', PANNELLI),
  ],

  /**
   * The act is closed. The two sheets leave your hands here and not before: from now on they are
   * a **story fact** (`atto1`) and not an object, because a badge fixed
   * in the HUD for eight missions would be noise, not memory.
   */
  finish(game) {
    game.carry.clear();
    game.missions.setFlag('atto1');
    game.hud.toast('상속 — Act I complete', 4);
  },
};
