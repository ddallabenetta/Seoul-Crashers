// “The orange chairs” — the optional encounter in Busan, between M10 and M11.
//
// The script is in `docs/storia/05-atto-3.md`. **It isn't a mission, it has no blip, and nobody
// signposts it**: whoever goes to the 부산항 ferry terminal before 04:10 and sits down to wait finds
// someone already waiting. It is the second of the three chances at Dulchae (`story/dulchae.js`), and the only
// one where nobody is watching: the game does nothing to prevent it and nothing to suggest it.
//
// Choices the script doesn't state, made with the user and to be declared:
//
//   · **the door.** The terminal is a building from `world/busan.js`, and landmarks have no shopfronts. Like
//     the M7 cell, the hall is an **invented shopfront** (`id: 'busan-attesa'`) on the side of the building
//     that faces the street, always open like the pier. You can go in before M10 too: it's empty;
//   · **who is already waiting.** Between 02:30 and 04:10, once M10 is over, Dulchae sits in the middle row
//     (an interior actor). Whoever goes in before 02:30 finds the hall empty, and **the chair** three seats
//     from his: sitting makes the clock run to 03:31, the time the narrator gives, and when the
//     curtain rises he is there. Whoever comes in after 03:31 just sits down;
//   · **after the panels he walks away** to the door, and disappears there. It is the moment you can
//     shoot him, but you can also do it before sitting down: then the scene doesn't happen, and that's the price;
//   · **“between M10 and M11”**: the chair is there from the end of M10 onwards, and until the 04:10 ferry: whoever
//     has boarded (M11, the `imbarco` flag) no longer finds him.
import { WALL } from '../world/interiors.js';
import { findBusan } from './places.js';
import { dist } from '../core/math.js';
import { dulchaeVivo } from './dulchae.js';
import {
  CYAN,
  px, py, wash, vignette, glow,
  narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

const SALA = 'busan-attesa';
const ATTORE = 'dulchae-terminale';
/** Since when Dulchae is already sitting, the narrator's time and the day's only ferry. */
const DA = 2.5;
const ORA = 3 + 31 / 60;
const IMBARCO = 4 + 10 / 60;
/** The middle row, and the two seats: three chairs apart. They are the ones in `layouts.waiting`. */
const FILA = 1;
const SUO = 1;
const MIO = 4;
const ORANGE = '#f08a2a';

/** The centre of one of the hall's chairs, in floor-plan coordinates (`interiors.js`, `waiting`). */
function sedia(f, fila, posto) {
  const sw = 22;
  const gap = 9;
  const x0 = Math.round((f.w - (6 * sw + 5 * gap)) / 2);
  return { x: x0 + posto * (sw + gap) + sw / 2, y: WALL + 62 + fila * 50 + 10 };
}

let _sala;
/**
 * The shopfront that doesn't exist, on the side of the terminal nearest the street. Returns `null` if Busan isn't there.
 * It is derived, not saved, like every address in the story (§4).
 */
function sala(game) {
  if (_sala?.city === game.city) return _sala.shop;
  const t = findBusan(game, 'traghetti');
  const b = t?.landmark?.building;
  let shop = null;
  if (b) {
    const a = t.approach;
    const lati = [
      { x: b.x + b.w / 2, y: b.y + b.h + 16, nx: 0, ny: 1, edge: 'bottom' },
      { x: b.x + b.w / 2, y: b.y - 16, nx: 0, ny: -1, edge: 'top' },
      { x: b.x - 16, y: b.y + b.h / 2, nx: -1, ny: 0, edge: 'left' },
      { x: b.x + b.w + 16, y: b.y + b.h / 2, nx: 1, ny: 0, edge: 'right' },
    ].filter((l) => !game.city.isWater(l.x, l.y));
    lati.sort((p, q) => dist(p.x, p.y, a.x, a.y) - dist(q.x, q.y, a.x, a.y));
    const l = lati[0];
    if (l) {
      shop = {
        id: SALA, x: l.x, y: l.y, nx: l.nx, ny: l.ny, edge: l.edge,
        w: 280, h: 230, building: null, district: 'docks',
        biz: ['waiting'], name: 'Waiting room', hangul: '대합실', blip: null, seed: 0x5ed1e,
      };
    }
  }
  _sala = { city: game.city, shop };
  return shop;
}

const nellOra = (h) => h >= DA && h < IMBARCO;
/** The encounter is still to happen: M10 over, the scene never seen, him alive. */
// Whoever has boarded the 04:10 (M11, `imbarco`) no longer finds him: the chair stays empty.
const possibile = (game) => game.missions.isDone('m10') && !game.missions.flag('sedie')
  && !game.missions.flag('imbarco') && dulchaeVivo(game);

function definisci(game) {
  game.actors.define(ATTORE, {
    indoor: true, shop: SALA, level: 0, kind: 'civil', look: 'hero', name: 'Dulchae', hangul: '둘째',
    state: 'post', role: 'keeper', angle: Math.PI / 2,
    place: (f) => sedia(f, FILA, SUO),
  });
}

/** His pedestrian on the floor, if there is one; otherwise it places him (he is “already there” when the curtain rises). */
function inSala(game, f) {
  let d = f.people.find((p) => p.actor === ATTORE);
  if (d) return d;
  definisci(game);
  for (const p of game.actors.populate(SALA, 0, f, game)) if (!f.people.includes(p)) f.people.push(p);
  game.pedGrid.rebuild(game.peds);
  return f.people.find((p) => p.actor === ATTORE) || null;
}

export function attachTerminale(game) {
  const M = game.missions;

  // The door. Always open: it's a terminal, and at night the lights are on.
  const porta = {
    id: 'sala-porta', key: 'E', text: 'go into the 대합실 · waiting room', reach: 44, x: 0, y: 0,
    when: (g) => {
      const s = sala(g);
      if (!s) return false;
      porta.x = s.x;
      porta.y = s.y;
      return true;
    },
    run: () => {
      const s = sala(game);
      // **Before** going in: it's `showFloor` that places the named characters in the hall.
      if (possibile(game) && nellOra(game.dayCycle.hour)) definisci(game);
      else if (!game.actors.isDead(ATTORE)) game.actors.undefine(ATTORE);
      game.shops.enter(s, game);
    },
  };
  M.standing(porta);

  const posto = {
    id: 'sala-sedia', shop: SALA, level: 0, key: 'E', text: 'sit down and wait', reach: 26, x: 0, y: 0,
    when: (g) => possibile(g) && !via.d,
    run: () => {
      const f = game.shops.floor;
      if (!f) return;
      const h = game.dayCycle.hour;
      // Between 03:31 and boarding you just sit; before that, the clock runs to 03:31.
      if (!(h >= ORA && h < IMBARCO)) {
        const wait = (((ORA - h) % 24) + 24) % 24;
        game.dayCycle.advance(wait);
        game.shops.fade = 2.4;
      }
      const me = sedia(f, FILA, MIO);
      game.shops.placeOnFloor(game, { x: me.x, y: me.y, angle: Math.PI / 2 });
      const d = inSala(game, f);
      if (!d || d.dead) return;
      M.playOnce(game, 'sedie', PANNELLI, () => {
        M.setFlag('sedie');
        // He walks away before boarding opens: now he's just any man.
        d.home = { x: f.entry.x, y: f.entry.y - 12 };
        d.baseSpeed = 52;
        via.d = d;
      });
    },
  };
  M.standing(posto);
  game.on('floorShown', (shop, idx, f) => {
    if (shop.id !== SALA) return;
    const p = sedia(f, FILA, MIO);
    posto.x = p.x;
    posto.y = p.y;
  });

  // The one leaving. Once at the door he disappears: he doesn't go out into the street, because he isn't seen again until M12.
  const via = {
    id: 'sala-uscita', d: null, when: () => false,
    tick: () => {
      const d = via.d;
      if (!d) return;
      const f = game.shops.floor;
      const qui = game.indoors && game.shops.active?.shop.id === SALA && f?.people.includes(d);
      if (d.dead || !qui) { via.d = null; if (!d.dead) game.actors.undefine(ATTORE); return; }
      if (dist(d.x, d.y, d.home.x, d.home.y) > 16) return;
      f.people.splice(f.people.indexOf(d), 1);
      game.pedGrid.rebuild(game.peds);
      game.actors.undefine(ATTORE);
      via.d = null;
    },
  };
  M.standing(via);
}

// --- the panels --------------------------------------------------------------------------------

/** The hall's shiny floor: blue-grey, with the reflection of the ceiling lights. */
function sala3(P, horizon) {
  const ctx = P.ctx;
  wash(P, '#2d343e', '#1a1f27', horizon);
  const g = ctx.createLinearGradient(0, py(P, horizon), 0, P.y + P.h);
  g.addColorStop(0, '#4c5560');
  g.addColorStop(1, '#2a3038');
  ctx.fillStyle = g;
  ctx.fillRect(P.x, py(P, horizon), P.w, P.h * (1 - horizon));
  // The tiles: lines widening towards the viewer.
  ctx.strokeStyle = 'rgba(200,215,230,0.07)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 7; i++) {
    const y = py(P, horizon + (1 - horizon) * (i / 7) ** 1.6);
    ctx.beginPath();
    ctx.moveTo(P.x, y);
    ctx.lineTo(P.x + P.w, y);
    ctx.stroke();
  }
  // The ceiling lamps, reflected on the floor.
  for (const u of [0.22, 0.5, 0.78]) {
    ctx.fillStyle = 'rgba(232,240,248,0.75)';
    ctx.fillRect(px(P, u - 0.06), py(P, 0.04), P.w * 0.12, P.h * 0.012);
    ctx.fillStyle = 'rgba(232,240,248,0.06)';
    ctx.fillRect(px(P, u - 0.05), py(P, horizon + 0.08), P.w * 0.1, P.h * 0.3);
  }
}

/** A row of plastic chairs, seen from the front: back and seat in a single piece. */
function filaSedie(P, x0, y, n, w, gap) {
  const ctx = P.ctx;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * (w + gap);
    ctx.fillStyle = '#b85f17';
    ctx.fillRect(x, y - w * 0.95, w, w * 0.95);            // the back
    ctx.fillStyle = ORANGE;
    ctx.fillRect(x + w * 0.06, y - w * 0.9, w * 0.88, w * 0.8);
    ctx.fillStyle = '#d0741f';
    ctx.fillRect(x - w * 0.04, y - w * 0.12, w * 1.08, w * 0.22); // the seat
  }
  // The steel beam underneath that holds them in a row.
  ctx.fillStyle = '#6d7682';
  ctx.fillRect(x0 - w * 0.1, y + w * 0.1, n * (w + gap) - gap + w * 0.2, w * 0.08);
  for (const u of [0.1, 0.9]) ctx.fillRect(x0 + (n * (w + gap)) * u, y + w * 0.18, w * 0.1, w * 0.45);
}

/** The lit vending machine: the only warm light in the hall. */
function distributore(P, x, y, w, h) {
  const ctx = P.ctx;
  glow(P, x + w / 2, y + h * 0.4, w * 1.6, '#d8f0ff', 0.18);
  ctx.fillStyle = '#c23a3a';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#e8f4ff';
  ctx.fillRect(x + w * 0.1, y + h * 0.08, w * 0.62, h * 0.55);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      ctx.fillStyle = ['#3a7bd5', '#f0c33c', '#4fb06a', '#e2584a'][(r + c) % 4];
      ctx.fillRect(x + w * (0.15 + c * 0.19), y + h * (0.12 + r * 0.13), w * 0.12, h * 0.08);
    }
  }
  ctx.fillStyle = '#1a1d22';
  ctx.fillRect(x + w * 0.78, y + h * 0.2, w * 0.12, h * 0.2);
  ctx.fillRect(x + w * 0.15, y + h * 0.75, w * 0.5, h * 0.1);
}

/** A forearm on the armrest, with the hand: the bomber jacket's black sleeve and the skin. */
function braccio(P, x, y, w, flip) {
  const ctx = P.ctx;
  const s = flip ? -1 : 1;
  ctx.fillStyle = '#15171d';
  ctx.fillRect(flip ? x - w : x, y - w * 0.14, w, w * 0.28);
  ctx.fillStyle = '#2a2d36';
  ctx.fillRect(flip ? x - w : x, y - w * 0.14, w, w * 0.06);
  // The ribbed cuff.
  ctx.fillStyle = '#23262e';
  ctx.fillRect(x + s * w * 0.02 - (flip ? w * 0.08 : 0), y - w * 0.15, w * 0.08, w * 0.3);
  // The hand, open and still on the armrest.
  ctx.fillStyle = '#d9a982';
  const hx = flip ? x - w - w * 0.34 : x + w;
  ctx.fillRect(hx, y - w * 0.12, w * 0.34, w * 0.24);
  ctx.fillStyle = '#b9876a';
  ctx.fillRect(hx, y + w * 0.06, w * 0.34, w * 0.06);
}

export const PANNELLI = [
  {
    // The hall, from the front. The three rows of chairs, the lit vending machine at the back, and two men in the
    // same row **three chairs apart**, in the same bomber jacket. They are small on purpose: you count
    // the chairs before looking them in the face.
    id: 'sedie-1',
    draw(P) {
      sala3(P, 0.42);
      const ctx = P.ctx;
      // The glass wall onto the pier, dark: beyond it there is only the ferry with its navigation lights.
      ctx.fillStyle = '#0b1220';
      ctx.fillRect(px(P, 0.04), py(P, 0.1), P.w * 0.62, P.h * 0.28);
      ctx.fillStyle = '#3c4654';
      for (let i = 0; i <= 6; i++) ctx.fillRect(px(P, 0.04 + i * 0.1033), py(P, 0.1), 2, P.h * 0.28);
      glow(P, px(P, 0.3), py(P, 0.33), P.h * 0.05, '#ffcf6b', 0.4);
      ctx.fillStyle = '#ffcf6b';
      ctx.fillRect(px(P, 0.3), py(P, 0.33), 3, 3);
      ctx.fillStyle = '#e8595e';
      ctx.fillRect(px(P, 0.48), py(P, 0.34), 3, 3);
      distributore(P, px(P, 0.8), py(P, 0.14), P.w * 0.09, P.h * 0.3);
      const w = P.w * 0.055;
      const gap = P.w * 0.012;
      const x0 = px(P, 0.5) - (6 * w + 5 * gap) / 2;
      filaSedie(P, x0 + w * 0.3, py(P, 0.52), 6, w * 0.8, gap * 0.8);
      // The middle row, and the two of them: in the second seat and the fifth.
      const k = unitScale(P, 0.24, 40);
      const yy = py(P, 0.7);
      filaSedie(P, x0, yy, 6, w, gap);
      const posto = (i) => x0 + i * (w + gap) + w / 2;
      figure(P, 'dulchae', posto(1), yy + w * 0.1, k, 'seat', { crop: 40, mood: 'fermo' });
      figure(P, 'jaemin', posto(4), yy + w * 0.1, k, 'seat', { crop: 40, mood: 'fermo' });
      filaSedie(P, x0 - w * 0.4, py(P, 0.95), 6, w * 1.2, gap * 1.2);
      vignette(P, 0.45);
      narrator(P, '03:31. The 04:10 ferry is the only one of the day.');
    },
  },
  {
    // Half-length, both facing forward, **neither turned towards the other**: they look at the glass wall.
    // It is the same panel twice, and the only difference is who is speaking.
    id: 'sedie-2',
    draw(P) {
      sala3(P, 0.5);
      const ctx = P.ctx;
      const k = unitScale(P, 0.42, 34);
      // The chair backs behind them: three empty chairs in between.
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 4 === 0 ? '#b85f17' : ORANGE;
        ctx.fillRect(px(P, 0.06 + i * 0.18), py(P, 0.2), P.w * 0.15, P.h * 0.32);
      }
      figure(P, 'dulchae', px(P, 0.15), py(P, 0.52), k, 'stand', { crop: 34, mood: 'parla' });
      figure(P, 'jaemin', px(P, 0.87), py(P, 0.52), k, 'stand', { crop: 34, mood: 'fermo' });
      vignette(P, 0.5);
      speech(P, [
        { who: 'Jae-min', text: '“You followed me.”' },
        { who: 'Dulchae', text: '“I knew the timetable. That\'s not the same thing.”' },
        { who: 'Jae-min', text: '“And how did you know.”' },
        { who: 'Dulchae', text: '“Because it\'s the only ferry, hyung. Anyone going there takes this one.”' },
      ]);
    },
  },
  {
    // The armrests. Four hands resting, two per man, and **no right hand is in a pocket**: it is the only
    // board in the game in which Dulchae's hand can be seen.
    id: 'sedie-3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#3a414b', '#22272f', 1);
      const y1 = py(P, 0.14);
      const y2 = py(P, 0.3);
      // Two steel armrests on orange plastic, left and right.
      for (const [x, w] of [[px(P, 0.04), P.w * 0.4], [px(P, 0.56), P.w * 0.4]]) {
        ctx.fillStyle = ORANGE;
        ctx.fillRect(x, py(P, 0.05), w, P.h * 0.36);
        ctx.fillStyle = '#c96a1c';
        ctx.fillRect(x, py(P, 0.38), w, P.h * 0.04);
        ctx.fillStyle = '#7b8592';
        ctx.fillRect(x, y1 + P.h * 0.03, w, P.h * 0.03);
        ctx.fillRect(x, y2 + P.h * 0.03, w, P.h * 0.03);
      }
      const a = P.w * 0.2;
      braccio(P, px(P, 0.06), y1, a, false);
      braccio(P, px(P, 0.06), y2, a, false);
      braccio(P, px(P, 0.94), y1, a, true);
      braccio(P, px(P, 0.94), y2, a, true);
      vignette(P, 0.4);
      speech(P, [
        { note: true, text: 'Neither right hand is in a pocket.' },
        { who: 'Jae-min', text: '“Why don\'t you stop me?”' },
        { who: 'Dulchae', text: '“Because when you come back you\'ll have seen something I\'ve been seeing for twelve years.” (pause) “And for the first time, two of us will know it.”' },
        { who: 'Jae-min', text: '“And what if I tell people?”' },
        { who: 'Dulchae', text: '“Tell who? I\'m the one with the name you\'d need to tell it.”' },
      ]);
    },
  },
  {
    // Him leaving before boarding opens, his back to us, towards the door: the red band is the last
    // thing. Jae-min stays seated, small, in the middle of the orange row.
    id: 'sedie-4',
    draw(P) {
      sala3(P, 0.46);
      const ctx = P.ctx;
      // The door at the back, open onto the night of the pier.
      ctx.fillStyle = '#0a0f18';
      ctx.fillRect(px(P, 0.62), py(P, 0.12), P.w * 0.14, P.h * 0.34);
      ctx.strokeStyle = '#8b96a5';
      ctx.lineWidth = 2;
      ctx.strokeRect(px(P, 0.62), py(P, 0.12), P.w * 0.14, P.h * 0.34);
      ctx.fillStyle = CYAN;
      ctx.font = `700 ${Math.round(P.h * 0.03)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('출구', px(P, 0.69), py(P, 0.1));
      ctx.textAlign = 'left';
      figure(P, 'dulchae', px(P, 0.69), py(P, 0.45), unitScale(P, 0.24, 50), 'back', { crop: 50 });
      const w = P.w * 0.07;
      const gap = P.w * 0.012;
      const x0 = px(P, 0.04);
      const yy = py(P, 0.66);
      filaSedie(P, x0, yy, 6, w, gap);
      figure(P, 'jaemin', x0 + 4 * (w + gap) + w / 2, yy + w * 0.1, unitScale(P, 0.3, 40), 'seat', { crop: 40, mood: 'giu' });
      vignette(P, 0.5);
      speech(P, [
        { who: 'Dulchae', text: '(without turning round) “Take a jacket. It doesn\'t rain much in Jeju, but it gets windy at night.”' },
        { note: true, text: 'Jae-min hasn\'t said where he\'s going.' },
      ]);
    },
  },
];

