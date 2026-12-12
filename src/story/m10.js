// M10 · “자갈치” — Jagalchi
//
// The script is in `docs/storia/05-atto-3.md`. Busan, by day: the fish market, a workshop
// in Sasang and **the race across the bay under the 광안대교 bridge**, with patrol boats behind and the helicopter
// above — “the best-looking moment in the game”, and it must be built as such: no dialogue, only
// engines. It closes with Nam's nine objects lined up on the concrete and the first time 까치 corrects themself.
//
// What the mission asks of the engine, and what the engine now knows (§5.43):
//
//   · **a cargo carried by boat.** `core/carry.js` was there (M4's papers are carried by hand and
//     lost on dying), but it dropped the object **where the player was**: in the middle of the bay, where
//     nobody picks it up any more. Now it falls on the nearest dry point (`carry.landNear`) — for
//     every mission, not just this one;
//   · **patrol boats that go round the coast.** `police.driveBoat` chased in a straight line, and
//     a test with the real police found what T9d couldn't have seen: facing
//     a peninsula the patrol boat gets stuck and the player shakes them off in three seconds. Now each
//     hull picks, out of three courses, the one with water ahead that brings it closest;
//   · **the phone call** (`passenger.say(..., { phone: true })`): it's Jae-min's laugh, which
//     comes from the phone in the boat and not from a seat.
//
// Choices the script doesn't state, which must be declared:
//
//   · **the order of the phases.** The script lists Nam's price, then Ko, then the race. The cargo
//     “from the pier to the bay” **is** the race, so the order played is: the market and the price, **Ko**
//     (who wants to be seen at four and not before), the cargo at the pier, the boat, the race;
//   · **the cargo is the crate of nine objects** and the rest of Nam's load: they travel together, and the crate
//     is collected by whoever delivers. It's the only way the nine objects reach a wet pier without
//     anyone carrying them by hand across a whole sea;
//   · **“it's four o'clock”**: Ko really says so. The workshop sees people between 15:30 and 17:00, and whoever arrives
//     earlier or later waits (`F`) as in M6 — after five, the next day. So the race always starts
//     in late light, and the bay by day is what the script asks for;
//   · **there are two patrol boats, and four stars** (`police`: one per star beyond the third). The helicopter
//     takes off by itself at three; the mission sets the wanted level as soon as you leave the pier with the crate;
//   · **the laugh is a phone call** and not a cutscene: it starts twelve hundred paces from the bridge,
//     lasts three seconds of text and three of waiting, and **a shot hits the engine** while you're on the deck. The disabled engine is `hp` at 25%: smoke and a quarter
//     less speed (`topSpeedOf`), which is as much as the engine already knows about being “hit”;
//   · **the dock is the far end of Suyeong bay**, eight hundred paces north of the bridge (the Gwangan
//     separates the ocean from the bay): to get there you pass *under* the deck, and it's the only way. The blip
//     shows it with a straight line (like M4's river mouth) because by sea there's no route;
//   · **dying in the water puts the phase back at the pier.** The crate falls ashore (`landNear`), the blip
//     points to it, and you start again from the loading: the race isn't resumed halfway across the sea.
import { panelPhase } from '../core/missions.js';
import { findBusan } from './places.js';
import { createVehicle } from '../entities/vehicle.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { dist } from '../core/math.js';
import { oraDetta } from './m9.js';
import {
  CYAN, AMBER,
  px, py, flat, wash, vignette, glow, hexA, hash,
  block, skyline, sign, dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, crowd, unitScale } from '../render/pixelkit.js';

/** The object carried in hand. */
export const CARICO = { id: 'cassa', label: 'Nam\'s crate' };

/** Ko sees people between 15:30 and 17:00: “it's four o'clock”. */
const KO_DA = 15.5;
const KO_A = 17;
const KO_ORA = 16;
const ARRIVO = 240;
/** How far from the pier the crate can be loaded. */
const MOLO = 78;
/** From the dock: arrived. */
const DARSENA = 230;
/** After the shot the hull doesn't drop below these points: it reaches the dock, smoking. */
const SOGLIA_SCAFO = 22;
/** The laugh starts at this distance from the bridge, **from the south**: the shot falls three seconds later, on the deck. */
const RISATA_A = 1250;
/** How far from the pier the patrol boats spot you. */
const PARTENZA = 380;
/** Three seconds after the laugh, a shot hits the engine. */
const COLPO_DOPO = 3.2;

let ORA = '17:10';

function sites(game) {
  if (M10._sites) return M10._sites;
  const c = game.city;
  const mercato = findBusan(game, 'mercato');
  const officina = findBusan(game, 'officina');
  const moli = findBusan(game, 'moli');
  const ponte = findBusan(game, 'ponte');
  const baia = findBusan(game, 'baia');
  // The dock: **the far end of Suyeong bay**, north of the bridge. You start from the deck and go up
  // as long as there's water; the last wet point, with a margin of a hundred and fifty paces from the shore, is where the
  // bay is wide enough to turn a boat. The story doesn't invent a pier the bay doesn't have.
  let darsena = null;
  if (ponte) {
    let y = ponte.y - 120;
    while (y > ponte.y - 1600 && c.isWater(ponte.x, y)) y -= 20;
    const fondo = y + 20 + 150;
    if (c.isWater(ponte.x, fondo)) darsena = { x: ponte.x, y: fondo };
  }
  M10._sites = { mercato, officina, moli, ponte, baia, darsena };
  return M10._sites;
}

const ok = (s) => s.mercato && s.officina && s.moli && s.ponte && s.darsena;

/**
 * The **moored** speedboat nearest the pier, not a ferry: the script asks for a boat that
 * races. Moored because it's the only one you can reach on foot — the one you failed with was left
 * adrift in the middle of the bay.
 */
function barcaVicina(game, near) {
  let best = null;
  let bestD = Infinity;
  for (const v of game.vehicles) {
    if (v.dead || v.kind !== 'boat' || !v.moored) continue;
    const d = (v.x - near.x) ** 2 + (v.y - near.y) ** 2;
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

function sulMare(game) {
  const pl = game.player;
  return !pl.onFoot && !!pl.vehicle && !!VEHICLE_TYPES[pl.vehicle.kind]?.marine;
}

// --- the panels ---------------------------------------------------------------------------------

/**
 * The nine objects. **Twins of Jo's** (`m2.js`, panel 5): same tints, same row, but not the
 * same shapes — they're another nine, and the player must be able to compare them. `lineup` lines them up on
 * a surface; without it, they're inside a crate.
 */
const OGGETTI = ['#8fa3b8', '#a8895c', '#c8b98d', '#7d8b6a', '#b06a5c', '#9a94a2', '#c9a24a', '#6f7d90', '#a39178'];

function oggetto(P, x, y, w, h, i) {
  const ctx = P.ctx;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x + 3, y + 4, w, h);
  ctx.fillStyle = OGGETTI[i];
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x, y, w * 0.3, h);
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  // Each has its own mark: they aren't nine boxes.
  if (i % 3 === 0) ctx.fillRect(x + w * 0.2, y + h * 0.2, w * 0.6, h * 0.12);
  else if (i % 3 === 1) ctx.fillRect(x + w * 0.4, y, w * 0.2, h);
  else { ctx.beginPath(); ctx.arc(x + w / 2, y + h * 0.45, Math.min(w, h) * 0.3, 0, Math.PI * 2); ctx.fill(); }
}

export const APERTURA = [
  {
    // The market. The tanks, the ice, the yellow lights and the women shouting prices: many
    // silhouettes, no faces, and above the tanks the signs.
    id: 'm10-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#3a3320', '#17130c', 1);
      glow(P, px(P, 0.5), py(P, 0.1), P.h * 0.8, '#ffd36a', 0.42);
      // The yellow lamps, in a row, and the tarpaulins over the stalls.
      for (let i = 0; i < 6; i++) {
        glow(P, px(P, 0.08 + i * 0.17), py(P, 0.13), P.h * 0.22, '#ffe08a', 0.55);
        ctx.fillStyle = '#ffe9a8';
        ctx.fillRect(px(P, 0.08 + i * 0.17) - 4, py(P, 0.12), 8, 5);
      }
      // The tanks: rectangles of green water with the silhouettes of the fish.
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < 4; i++) {
          const x = px(P, 0.04 + i * 0.24);
          const y = py(P, 0.3 + r * 0.22);
          const w = P.w * 0.2;
          const h = P.h * 0.15;
          ctx.fillStyle = '#d9d4c4';
          ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
          ctx.fillStyle = r ? '#2f7d86' : '#2a6f7a';
          ctx.fillRect(x, y, w, h);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(x, y, w, h * 0.2);
          for (let f = 0; f < 5; f++) {
            ctx.fillStyle = hexA(['#e9e4d2', '#d9a05a', '#8ab6b8', '#c4605a'][f % 4], 0.8);
            ctx.beginPath();
            ctx.ellipse(x + w * (0.12 + hash(i * 7 + r * 3 + f) * 0.76), y + h * (0.3 + hash(f * 5 + i) * 0.5), w * 0.05, h * 0.09, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // The ice, at the bottom: a white, flaky band.
      ctx.fillStyle = '#d8e4ea';
      ctx.fillRect(P.x, py(P, 0.78), P.w, P.h * 0.22);
      ctx.fillStyle = 'rgba(160,190,205,0.5)';
      for (let i = 0; i < 30; i++) ctx.fillRect(px(P, hash(i * 3.3)), py(P, 0.78 + hash(i * 7.1) * 0.2), P.w * 0.03, P.h * 0.012);
      // The signs.
      sign(P, '자갈치', px(P, 0.5), py(P, 0.2), { size: Math.round(P.h * 0.07), color: '#ffcf4a', glowR: 80 });
      sign(P, '횟집', px(P, 0.14), py(P, 0.2), { size: Math.round(P.h * 0.045), color: '#ff7a5a', glowR: 40 });
      // The people, at mid-height: faceless silhouettes shouting a price.
      crowd(P, px(P, 0.5), py(P, 1.04), unitScale(P, 0.3, 36), 9, { tint: '#3c3022', spread: 17, seed: 9, crop: 30 });
      vignette(P, 0.4);
      narrator(P, 'The 자갈치 fish market, in Busan.');
    },
  },
  {
    // Nam, **at the back, cleaning a knife and not looking up**. The narrator introduces him once
    // only and plainly; then the first two lines.
    id: 'm10-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2e291c', '#0f0d08', 1);
      glow(P, px(P, 0.7), py(P, 0.3), P.h * 0.6, '#ffd36a', 0.3);
      // The workbench, zinc, with the ice.
      ctx.fillStyle = '#7e8a90';
      ctx.fillRect(px(P, 0.4), py(P, 0.5), P.w * 0.58, P.h * 0.1);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(px(P, 0.4), py(P, 0.5), P.w * 0.58, P.h * 0.02);
      const k = unitScale(P, 0.5, 42);
      const f = figure(P, 'nam', px(P, 0.82), py(P, 0.58), k, 'stand', { crop: 42, mood: 'giu' });
      // The knife, in hand, blade down: a light stroke and the cloth.
      ctx.fillStyle = '#d7dde4';
      ctx.fillRect(f.x + k * 2, f.y + k * 36, k * 12, k * 1.2);
      ctx.fillStyle = '#9a7a4a';
      ctx.fillRect(f.x + k * 14, f.y + k * 35.4, k * 4, k * 2.4);
      vignette(P, 0.5);
      narrator(P, '남지욱 · Nam Ji-uk, 흑사파, the Black Snake.\nIn Busan, smuggling belongs to him.');
      speech(P, [
        { who: 'Nam', text: '“Your father sent me a crate nine years ago and told me not to open it.”' },
        { who: 'Jae-min', text: '“Did you open it?”' },
      ]);
    },
  },
  {
    // Nam's answer. A single long line, and his face: it's the sentence that says who he is.
    id: 'm10-3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2e291c', '#0f0d08', 1);
      glow(P, px(P, 0.5), py(P, 0.28), P.h * 0.6, '#ffd36a', 0.28);
      const k = unitScale(P, 0.52, 36);
      figure(P, 'nam', px(P, 0.5), py(P, 0.55), k, 'stand', { crop: 36, mood: 'parla' });
      vignette(P, 0.5);
      speech(P, [
        { who: 'Nam', text: '“Of course I opened it. I\'m a smuggler, not a saint. I opened it, I read it, I closed it again, and for nine years I\'ve slept worse.”' },
      ]);
    },
  },
  {
    // **The crate**, wooden, with the nine objects inside. The note says where to look.
    id: 'm10-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#241f17', '#0c0a07', 1);
      // The crate seen from above and at three-quarters: the rim of boards, and the straw inside.
      const x = px(P, 0.14);
      const y = py(P, 0.44);
      const w = P.w * 0.72;
      const h = P.h * 0.26;
      ctx.fillStyle = '#7a5a36';
      ctx.fillRect(x - 10, y - 10, w + 20, h + 20);
      ctx.fillStyle = '#a07a48';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 10, y - 10 + i * (h + 20) / 4, w + 20, 2);
      ctx.fillStyle = '#c9b68a';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 26; i++) ctx.fillRect(x + hash(i * 3.7) * w, y + hash(i * 9.1) * h, w * 0.04, 2);
      // The nine objects, **in three rows of three**: they must be countable.
      for (let i = 0; i < 9; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const ow = w * 0.2;
        const oh = h * 0.2 + hash(i * 5.3) * h * 0.08;
        oggetto(P, x + w * (0.08 + col * 0.31), y + h * (0.07 + row * 0.3), ow, oh, i);
      }
      vignette(P, 0.45);
      narrator(P, 'Nine objects. They\'re the twins of the nine Jo Ok-bun keeps at the back of her shelf in Hongdae.');
      speech(P, [{ text: 'One by one they\'re worthless. There are eighteen in all, and neither set can be read on its own.', note: true }]);
    },
  },
];

/** The dock, seen from the side: concrete, water black with oil, and the bridge in the distance. */
function darsenaFondo(P, ora) {
  const ctx = P.ctx;
  wash(P, '#8fb0c8', '#d8cdb4', 0.55);
  // The bridge in the distance: the deck and two pylons, blurred.
  ctx.fillStyle = hexA('#c9d3da', 0.7);
  ctx.fillRect(px(P, 0.0), py(P, 0.4), P.w, P.h * 0.016);
  for (const u of [0.22, 0.58]) ctx.fillRect(px(P, u), py(P, 0.2), P.w * 0.012, P.h * 0.2);
  skyline(P, py(P, 0.5), { color: '#667781', min: 0.05, max: 0.14, step: 0.045, seed: 17 });
  ctx.fillStyle = '#2f5668';
  ctx.fillRect(P.x, py(P, 0.5), P.w, P.h * 0.3);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = 0; i < 14; i++) ctx.fillRect(px(P, hash(i * 3.1)), py(P, 0.52 + hash(i * 5.3) * 0.26), P.w * 0.05, 2);
}

export const CHIUSURA = [
  {
    // **The boat entering a dock, crooked, with smoke.** The smoke is the engine: a black plume
    // rising from the stern, and a wake that isn't straight.
    id: 'm10-5',
    draw(P) {
      const ctx = P.ctx;
      darsenaFondo(P);
      // The concrete pier on the right, with a bollard.
      ctx.fillStyle = '#9b968a';
      ctx.fillRect(px(P, 0.62), py(P, 0.66), P.w * 0.38, P.h * 0.34);
      ctx.fillStyle = '#6e6a60';
      ctx.fillRect(px(P, 0.62), py(P, 0.66), P.w * 0.38, P.h * 0.03);
      // The hull, edge-on and **tilted**: it's taking on water on one side.
      ctx.save();
      ctx.translate(px(P, 0.4), py(P, 0.6));
      ctx.rotate(-0.2);
      ctx.fillStyle = '#e8e6df';
      ctx.beginPath();
      ctx.moveTo(-P.w * 0.2, -P.h * 0.02);
      ctx.lineTo(P.w * 0.22, -P.h * 0.05);
      ctx.lineTo(P.w * 0.17, P.h * 0.07);
      ctx.lineTo(-P.w * 0.16, P.h * 0.07);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c0463a';
      ctx.fillRect(-P.w * 0.16, P.h * 0.03, P.w * 0.33, P.h * 0.012);
      ctx.fillStyle = '#2c3c4a';
      ctx.fillRect(-P.w * 0.02, -P.h * 0.12, P.w * 0.12, P.h * 0.08);
      ctx.restore();
      // The engine smoke: grey circles that widen and lighten.
      for (let i = 0; i < 9; i++) {
        const t = i / 9;
        const wob = Math.sin(P.t * 1.4 + i) * P.w * 0.01;
        ctx.fillStyle = `rgba(${40 + t * 90},${40 + t * 90},${44 + t * 90},${(0.7 - t * 0.55).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px(P, 0.2) - t * P.w * 0.08 + wob, py(P, 0.5) - t * P.h * 0.34, P.h * (0.04 + t * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
      vignette(P, 0.4);
      narrator(P, `${ORA}. The marina under the 광안대교.`);
    },
  },
  {
    // The nine objects **lined up on the concrete, wet**. No people: only the row.
    id: 'm10-6',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#3b4047', '#1a1d22', 1);
      // The concrete, with puddles.
      ctx.fillStyle = '#4a4f57';
      ctx.fillRect(P.x, py(P, 0.42), P.w, P.h * 0.58);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = 'rgba(120,150,175,0.22)';
        ctx.beginPath();
        ctx.ellipse(px(P, 0.12 + i * 0.19), py(P, 0.8 + hash(i * 3) * 0.1), P.w * 0.08, P.h * 0.03, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 9; i++) {
        const w = P.w * 0.074;
        const h = P.h * (0.1 + hash(i * 5.3) * 0.09);
        const x = px(P, 0.07 + i * 0.1);
        const y = py(P, 0.62);
        oggetto(P, x, y - h, w, h, i);
        // The water on them: a glossy film and the reflection beneath.
        ctx.fillStyle = 'rgba(190,215,235,0.2)';
        ctx.fillRect(x, y - h, w, h * 0.4);
        ctx.fillStyle = 'rgba(190,215,235,0.1)';
        ctx.fillRect(x, y + 2, w, h * 0.5);
      }
      vignette(P, 0.5);
      narrator(P, 'Nine objects on the concrete. They\'re wet.');
    },
  },
  {
    // The dial, which **has bad reception**: the hiss is louder than usual (`bed`), and the signal doesn't
    // hold the notch. The lines are three across two boards, the same rule as the whole script.
    id: 'm10-7',
    bed: { kkachi: 0.055 },
    draw(P) {
      flat(P, '#06080c');
      glow(P, px(P, 0.5), py(P, 0.34), P.h * 0.55, AMBER, 0.12);
      // The wobbly signal: the needle slightly off, always.
      const mark = 91.45 + Math.sin(P.t * 3.1) * 0.05 + Math.sin(P.t * 11) * 0.02;
      dial(P, px(P, 0.16), py(P, 0.1), P.w * 0.68, P.h * 0.26, { from: 90, to: 93, mark, label: '91.45' });
      // The hiss, in jumping bars.
      const ctx = P.ctx;
      ctx.fillStyle = hexA(CYAN, 0.4);
      for (let i = 0; i < 24; i++) {
        const x = px(P, 0.16) + hash(i * 7.7 + Math.floor(P.t * 12)) * P.w * 0.68;
        ctx.fillRect(x, py(P, 0.4) + hash(i * 3.1) * P.h * 0.02, P.w * 0.02 * (1 + hash(i)), 2);
      }
      vignette(P, 0.4);
      speech(P, [
        // source: Jo, M2 — “I remember who, how much, and to whom.” The weight, and the order, are hers: Kkachi repeats them.
        { who: '91.45', kkachi: true, text: '“Line them up. The lightest one first.”' },
        { who: 'Jae-min', text: '“And what do they make in a line?”' },
        // source: Jo, M2 (“There's no debt ledger in this neighbourhood: there are the shelves, and there's me”).
        { who: '91.45', kkachi: true, text: '“An address. That\'s how you keep a ledger nobody can seize: the objects are in one place and the order is in someone\'s head.”' },
      ]);
    },
  },
  {
    // **The correction.** The voice realises it has said “I” instead of “he”: it's the first time, and
    // it happens four more times, more and more often. The silence after “I” is held (`hold`).
    id: 'm10-8',
    hold: 3.5,
    bed: { kkachi: 0.05 },
    draw(P) {
      flat(P, '#06080c');
      glow(P, px(P, 0.5), py(P, 0.34), P.h * 0.55, AMBER, 0.1);
      dial(P, px(P, 0.16), py(P, 0.1), P.w * 0.68, P.h * 0.26, { from: 90, to: 93, mark: 91.45, label: '91.45' });
      vignette(P, 0.45);
      speech(P, [
        { who: 'Jae-min', text: '“And how do you know the order?”' },
        // source: Dong-hyeok, 12 visits to Jo's counter — he brought the nine objects (`01-personaggi.md`).
        { who: '91.45', kkachi: true, text: '“Because I\'m the one who brought them.”' },
        { text: '(pause)', note: true },
        { who: '91.45', kkachi: true, text: '“Because he\'s the one who brought them.”' },
      ]);
    },
  },
];

// --- the race ---------------------------------------------------------------------------------------

/**
 * The race begins: four stars (two patrol boats and, by itself, the helicopter), the blip on the dock and
 * a straight line — by sea there's no route (§5.30). It happens only once per attempt.
 */
function partiti(ctx) {
  const game = ctx.game;
  const st = ctx.state;
  const s = sites(game);
  game.wanted.add(Math.max(0, 92 - game.wanted.heat), game);
  game.audio?.ui('deny');
  ctx.toast('경비정 — the patrol boats have spotted you', 3.4);
  ctx.mark(s.darsena.x, s.darsena.y, { label: '부두' });
}

// --- the mission ------------------------------------------------------------------------------------

export const M10 = {
  id: 'm10',
  title: 'Jagalchi',
  hangul: '자갈치',
  act: 3,
  _sites: null,

  prepare(game) {
    const s = sites(game);
    // Ko stands in front of her workshop, like Pyo in front of his yard: a street actor.
    if (s.officina) {
      game.actors.define('ko', {
        x: s.officina.x + 46, y: s.officina.y + 20, kind: 'civil', name: 'Ko Eun-bi', hangul: '고은비', angle: Math.PI,
      });
    }
  },

  phases: [
    {
      // The message. **A crate that isn't fish**: it's the script, word for word.
      id: 'messaggio',
      hint: 'A message from Nam Ji-uk',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!ok(s)) { ctx.next(); return; }
        ctx.unmark();
        ctx.talk([
          { text: 'A message, from a Busan number. No name.' },
          { who: 'Message', text: '“I have a crate that isn\'t fish. 자갈치, whenever you like. N.”' },
        ], () => ctx.next());
      },
    },

    {
      id: 'viaggio',
      hint: 'The 자갈치 market',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.mercato.approach.x, s.mercato.approach.y, { label: '자갈치' });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors) return;
        if (dist(pl.x, pl.y, s.mercato.approach.x, s.mercato.approach.y) < ARRIVO) ctx.next();
      },
    },

    panelPhase('m10-apertura', APERTURA),

    {
      // **Nam's price.** He doesn't want money: he wants tonight's cargo to arrive.
      id: 'prezzo',
      hint: 'Nam Ji-uk',
      enter(ctx) {
        ctx.unmark();
        ctx.talk([
          { who: 'Nam', text: '“I don\'t want money, Mr Seo. I want tonight\'s cargo to arrive.”' },
          { who: 'Jae-min', text: '“Where?”' },
          { who: 'Nam', text: '“From the 남포동 pier to the marina under the bridge. A few miles of water with a bridge in the middle: the coast guard knows that as well as I do.”' },
          { who: 'Nam', text: '“Your father\'s crate travels with the rest. You collect it there, and not before.”' },
          { who: 'Nam', text: '“First stop by Ko\'s, in 사상. She fits tyres the way she sells news: to anyone. Don\'t tell her anything you don\'t want known in Seoul.”' },
        ], () => ctx.next());
      },
    },

    {
      // **Ko Eun-bi.** The workshop that strips a car in eleven minutes and betrays nobody — which
      // makes her unusable: she sells to everyone, so by evening Hanseong too knows Jae-min is in Busan.
      id: 'officina',
      hint: 'Ko Eun-bi\'s workshop, in 사상 — at four',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.mark(s.officina.x, s.officina.y, { label: '사상' });
        const nellaFinestra = (g) => g.dayCycle.hour >= KO_DA && g.dayCycle.hour < KO_A;
        // You wait for the hour with a key, as for Mi-rae and for Ryu: the blip leads where you wait.
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait until it\'s time: Ko sees people at four', reach: 360,
          x: s.officina.x, y: s.officina.y,
          when: (g) => !nellaFinestra(g),
          // `waitUntil` always leads **to the next** given hour: after five it's tomorrow's.
          run: (c) => { c.waitUntil(KO_ORA); },
        });
        ctx.point({
          id: 'ko', key: 'E', text: 'talk to Ko', reach: 96,
          x: s.officina.x + 46, y: s.officina.y + 56,
          when: nellaFinestra,
          run: (c) => {
            c.talk([
              { text: '고은비 · Ko Eun-bi, 철마파. She buys and sells information like tyres: to anyone who pays.' },
              { text: 'She already has the sedan up on the lift and takes a wheel off before a word is said.' },
              // Source of call 17 (`story/kkachi.js`): the script gives it to Ko, and Ko didn't say it.
              { who: 'Ko', text: '“You\'ve come from Seoul. Four hundred kilometres and nothing changes: it\'s all the same country, and that\'s the problem. There\'s nowhere they don\'t reach.”' },
              { who: 'Ko', text: '“At six I have to tell 한성개발 you\'re in Busan. They pay the same as you do, and I don\'t pick sides.” (tightens a nut) “It\'s four o\'clock. Go slowly towards something fast.”' },
            ], () => {
              c.flag('hanseongSa');
              c.next();
            });
          },
        });
      },
    },

    {
      // **The cargo.** The Nampo pier, the crate: it's loaded on foot and carried in hand, like M4's papers.
      id: 'carico',
      hint: 'Tonight\'s cargo, at the 남포동 pier',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const dropped = game.carry.dropped;
        if (dropped && dropped.item.id === CARICO.id) {
          ctx.mark(dropped.x, dropped.y, { label: '상자' });
          ctx.say('The crate is still on the shore: go back for it');
          return;
        }
        ctx.mark(s.moli.x, s.moli.y, { label: '남포동' });
        ctx.point({
          id: 'carica', key: 'E', text: 'load the crate', reach: MOLO,
          x: s.moli.x, y: s.moli.y,
          run: (c) => {
            if (c.game.carry.has(CARICO.id)) return;
            c.game.carry.take(c.game, CARICO);
          },
        });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        if (game.carry.has(CARICO.id)) ctx.next();
      },
    },

    {
      // The boat. A speedboat moored nearby; if there isn't one, one appears at the head of the pier.
      id: 'barca',
      hint: 'Take a boat: you\'re carrying the crate',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        let b = barcaVicina(game, s.moli);
        if (!b || Math.hypot(b.x - s.moli.x, b.y - s.moli.y) > 900) {
          // No moored speedboat nearby (or wrecked): one is put at the head of the pier,
          // in the water, and you board it like the others.
          const spot = [[0, -120], [0, 120], [140, -110], [-140, 110]]
            .map(([dx, dy]) => ({ x: s.moli.x + dx, y: s.moli.y + dy }))
            .find((p) => game.city.isWater(p.x, p.y));
          if (spot) {
            b = createVehicle('boat', spot.x, spot.y, 0, 0);
            b.moored = true;
            game.vehicles.push(b);
          }
        }
        M10._barca = b;
        if (b) ctx.mark(b.x, b.y, { label: '배' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        if (!game.carry.has(CARICO.id)) { ctx.goto('carico'); return; }
        const b = M10._barca;
        if (!sulMare(game) && b && !b.dead) ctx.mark(b.x, b.y, { label: '배' });
        if (sulMare(game)) ctx.next();
      },
    },

    {
      // **The race across the bay.** No dialogue, only engines. Under the bridge, with the patrol boats behind and
      // the helicopter above. Whoever loses the crate (by dying) goes back to the pier.
      id: 'corsa',
      hint: 'To the marina under the bridge: pass under the 광안대교',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.risata = 0;
        ctx.state.colpo = 0;
        ctx.state.stelle = false;
        ctx.mark(s.darsena.x, s.darsena.y, { label: '부두' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        const s = sites(game);
        const pl = game.player;
        if (!game.carry.has(CARICO.id)) { ctx.goto('carico'); return; }
        if (game.indoors) return;
        // If you've got off the boat (ashore), the race isn't over: you get back on.
        if (!sulMare(game)) { ctx.goto('barca'); return; }
        // The patrol boats notice you **away from the pier**, not on the threshold: the boats spawn at the
        // nearest pier head (`police.spawnBoat`), and two blocks of water from the start they would be
        // ahead and not behind. Four hundred paces from the pier the race begins.
        if (!st.stelle && dist(pl.x, pl.y, s.moli.x, s.moli.y) > PARTENZA) { st.stelle = true; partiti(ctx); }
        // **The laugh**: as soon as you're under the deck Chun-sik calls and asks whether he's eaten. Jae-min
        // laughs — it's the second and last time in the game. Three seconds later, a shot hits the engine.
        if (!st.risata && pl.y > s.ponte.y - 120 && dist(pl.x, pl.y, s.ponte.x, s.ponte.y) < RISATA_A) {
          st.risata = 1;
          st.t = 0;
          game.passenger.say([
            { who: 'Chun-sik', text: '“Boy. Have you eaten?”' },
            { who: 'Jae-min', text: '(laughs)', hold: 3.2 },
          ], { phone: true, front: true });
        } else if (st.risata === 1) {
          st.t += dt;
          if (st.t > COLPO_DOPO) {
            st.risata = 2;
            const v = pl.vehicle;
            if (v) {
              const tetto = v.maxHp * 0.25;
              if (v.hp > tetto) game.damageVehicle(v, v.hp - tetto, v.x, v.y, null);
              game.camera.addShake(10);
            }
          }
        }
        // **The shot is the script's, and the boat arrives.** Afterwards, with two patrol boats and a helicopter on you,
        // an engine at 25% wouldn't last three seconds: the scene asks for a dock and a crooked boat with
        // smoke, not a second failure. The hull stays above the threshold until you arrive.
        if (st.risata === 2 && pl.vehicle && pl.vehicle.hp < SOGLIA_SCAFO) pl.vehicle.hp = SOGLIA_SCAFO;
        // Arrived: the engine falls silent, the stars drop, and the panels are those of the next board.
        if (dist(pl.x, pl.y, s.darsena.x, s.darsena.y) < DARSENA) {
          game.wanted.reset();
          game.police.standDown(game, true);
          ORA = oraDetta(game.dayCycle);
          ctx.next();
        }
      },
    },

    panelPhase('m10-chiusura', CHIUSURA),
  ],

  finish(game) {
    game.carry.clear();
    game.actors.undefine('ko');
    game.missions.setFlag('nove');
    game.hud.toast('자갈치 — complete', 3.4);
  },
};
