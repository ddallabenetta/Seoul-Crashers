// “12년” — the opening cutscene. Twenty-eight panels, three black cuts, a title.
//
// The script is in `docs/storia/02-cutscene-iniziale.md` and **it's in charge**: here
// nothing is invented, it's drawn. One panel = one function, like a sprite;
// the shared primitives are in `render/panelkit.js`.
//
// **On the text.** The first draft was written for someone who already knew the story: a
// voice counting numbers without saying it's a radio, a poster in hangul that is the
// threat of the whole game and nobody translates, a dead man never said to
// be the father. On screen it wasn't elliptical, it was unreadable. Now three
// rules apply, and whoever adds a panel follows them:
//
//   1. **Every fact needed to understand is said once, plainly.** Who
//      Jae-min is, who the dead man is, what 한성개발 is, what the poster says.
//   2. **The narrator translates the hangul that carries plot** (decorative signs don't)
//      and keeps saying only verifiable things: times, heights, plates, dates.
//   3. **Clues stay clues**: they're made *visible*, never explained. The
//      mirrored scar, the hand in the pocket and the clerk's “again?” are
//      noticed and not understood — which is exactly their job.
//
// Three panels aren't decoration and must not be “simplified” by anyone:
//   · 11 — the portrait's scar is on the **left**. In every memory panel
//     of the three acts it's on the right. It's the game's first clue (it comes back in M4).
//   · 19 — the **right hand stays in the pocket**. It's Dulchae, and he returns in M7 and M8.
//   · 26 — Kkachi's first sentence. It returns in M4 and R4.
// Whoever skips the cutscene reaches the same reversals by another door: that's
// why it can always be skipped, and why the three clues are repeated elsewhere.
import {
  PAPER, PINK, CYAN, AMBER, GREEN, BLOOD,
  px, py, flat, wash, vignette, glow, hexA, hash,
  block, skyline, sign, poster, rain, wetFloor,
  car, dial, narrator, speech, slate,
} from '../render/panelkit.js';
import {
  head, figure, crowd, dog, unitScale, HEAD_UNITS, FIGURE_UNITS,
} from '../render/pixelkit.js';
import { createVehicle } from '../entities/vehicle.js';
import { circleRectPush } from '../core/math.js';
import { nearestActiveLine } from '../world/roadclearance.js';

// The black of Hongdae's wet night, which returns in half the scene.
const DEEP = '#05070b';

/**
 * A half-length figure for a panel that talks.
 *
 * `base` is where the figure **ends**, and it's above the lines box: at the
 * first test the characters were centred on the board and their faces ended up
 * behind the text. In a silent panel you can go lower; in one with three lines
 * you can't, and this function is the place where that number is written once only.
 */
function bust(P, id, u, opts = {}) {
  const { pose = 'stand', crop = 32, frac = 0.46, base = 0.62, ...rest } = opts;
  figure(P, id, px(P, u), py(P, base), unitScale(P, frac, crop), pose, { crop, ...rest });
}

/** Film grain. It holds the black together, which would otherwise be a switched-off screen. */
function grain(P, amount = 0.05) {
  const ctx = P.ctx;
  for (let i = 0; i < 120; i++) {
    const k = hash(i * 5.7 + Math.floor(P.t * 12) * 0.37);
    ctx.fillStyle = `rgba(180,196,220,${k * amount})`;
    ctx.fillRect(px(P, hash(i * 3.1 + Math.floor(P.t * 12))), py(P, k), 2, 2);
  }
}

export const INTRO = [
  // --- Part one — the frequency ---------------------------------------------
  {
    id: 1,
    // Sound direction (`02-cutscene-iniziale.md`, panel 1): the band hiss under the
    // voice, and “at the third count” the distant dog. The count lasts ~3.75 s (see `beat`
    // below), so the third starts at 7.5 s: the bark falls halfway through.
    bed: { kkachi: 0.05 },
    sfx: [{ at: 8.6, kind: 'dog', vol: 1 }],
    // No image: only the hiss and a woman counting in Korean. The dog
    // barking under the third count returns in 27.
    draw(P) {
      flat(P, '#000000');
      grain(P, 0.09);
      const ctx = P.ctx;
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.round(P.h * 0.05)}px ui-monospace, monospace`;
      const beat = Math.floor(P.t * 1.6) % 6;
      ctx.fillStyle = hexA(AMBER, 0.42 + 0.14 * Math.sin(P.t * 3));
      ctx.fillText('공.  하나.  하나.  넷.  아홉.'.slice(0, 6 + beat * 4), px(P, 0.5), py(P, 0.42));
      ctx.textAlign = 'left';
      // Without this line the game opens on a voice counting in the dark and nobody
      // knows they're looking at a radio.
      narrator(P, 'No picture. A radio is on, and a voice is counting in Korean:\nzero, one, one, four, nine.');
      speech(P, [{ who: '', kkachi: true, text: '“…four. Nine. Don\'t touch the dial.”' }]);
    },
  },
  {
    id: 2,
    draw(P) {
      flat(P, '#000000');
      grain(P, 0.03);
      slate(P, 'Twelve years ago a man sold a neighbourhood that wasn\'t his.\nThey gave him twelve years.\nOn Tuesday his time ran out.');
    },
  },
  {
    id: 3,
    // The porthole: outside, the black 서해 and an orange line. Of the reflection only
    // the outline of a head is seen — the face isn't there, and won't be for the whole scene.
    draw(P) {
      const ctx = P.ctx;
      // The cabin: medium grey, or the porthole stands out from nothing.
      wash(P, '#232830', '#12151b');
      ctx.fillStyle = '#1a1e26';
      ctx.fillRect(P.x, py(P, 0.72), P.w, P.h * 0.28);          // the seat back in front
      const cx = px(P, 0.52), cy = py(P, 0.46);
      const rx = P.w * 0.17, ry = P.h * 0.36;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      // Outside: night sky above, black sea below, and the line in between.
      const g = ctx.createLinearGradient(0, cy - ry, 0, cy + ry * 0.3);
      g.addColorStop(0, '#0c1424');
      g.addColorStop(1, '#241a1a');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 1.3);
      glow(P, cx, cy + ry * 0.28, ry * 0.7, AMBER, 0.45);
      ctx.fillStyle = hexA(AMBER, 0.95);
      ctx.fillRect(cx - rx, cy + ry * 0.26, rx * 2, ry * 0.045);
      ctx.fillStyle = '#010204';                                 // the 서해
      ctx.fillRect(cx - rx, cy + ry * 0.305, rx * 2, ry);
      // The reflection on the glass. It's the first time Jae-min's face is seen,
      // and it's right that it's like this: half dim, in a window, at night. Whoever
      // recognises it in panel 5 will already have understood whom they're watching.
      const kr = unitScale(P, 0.42, HEAD_UNITS);
      head(P, 'jaemin', cx - rx * 0.34, cy - ry * 0.62, kr, { mood: 'giu', dim: 0.62, rim: false });
      ctx.restore();
      // The porthole frame, light: it's what says “aeroplane”.
      ctx.strokeStyle = '#39404c';
      ctx.lineWidth = P.h * 0.045;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#4b5260';
      ctx.lineWidth = P.h * 0.012;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx + P.h * 0.03, ry + P.h * 0.03, 0, 0, Math.PI * 2);
      ctx.stroke();
      vignette(P, 0.55);
      // “In an hour”, not two: in panel 5 it's 08:10 in the arrivals hall, and with
      // two hours he'd be there before landing.
      narrator(P, '06:41 · 12,000 metres above the Yellow Sea.\nFlight from Los Angeles. Landing in an hour.');
    },
  },
  {
    id: 4,
    // The same framing, below: it's the game's map seen from twelve thousand
    // metres. Whoever comes back to it at the end will recognise the river's cut.
    draw(P) {
      const ctx = P.ctx;
      flat(P, DEEP);
      // The wing, at the top left.
      ctx.fillStyle = '#171b23';
      ctx.beginPath();
      ctx.moveTo(P.x, py(P, -0.05));
      ctx.lineTo(px(P, 0.46), py(P, 0.1));
      ctx.lineTo(px(P, 0.4), py(P, 0.26));
      ctx.lineTo(P.x, py(P, 0.2));
      ctx.closePath();
      ctx.fill();
      // The grid of lights. Dense: from twelve thousand metres Seoul is a carpet, not
      // a starry sky — and panel 4 must resemble the game's map.
      for (let i = 0; i < 700; i++) {
        const u = hash(i * 2.3);
        const v = 0.3 + hash(i * 7.1) * 0.68;
        const onRiver = Math.abs(v - (0.56 + Math.sin(u * 3.4) * 0.05)) < 0.05;
        if (onRiver) continue;
        ctx.fillStyle = hexA(hash(i) > 0.82 ? CYAN : AMBER, 0.25 + hash(i * 3.7) * 0.65);
        ctx.fillRect(px(P, u), py(P, v), 2.2, 2.2);
      }
      // The black cut of the 한강, and three lit bridges above it.
      ctx.strokeStyle = '#02030a';
      ctx.lineWidth = P.h * 0.055;
      ctx.beginPath();
      for (let u = 0; u <= 1.001; u += 0.02) {
        const v = 0.56 + Math.sin(u * 3.4) * 0.05;
        if (u === 0) ctx.moveTo(px(P, u), py(P, v)); else ctx.lineTo(px(P, u), py(P, v));
      }
      ctx.stroke();
      for (const u of [0.24, 0.52, 0.78]) {
        const v = 0.56 + Math.sin(u * 3.4) * 0.05;
        glow(P, px(P, u), py(P, v), P.h * 0.06, AMBER, 0.55);
        ctx.fillStyle = hexA(AMBER, 0.9);
        ctx.fillRect(px(P, u) - 1, py(P, v) - P.h * 0.032, 2.4, P.h * 0.064);
      }
      vignette(P, 0.5);
      // Here the game says for the first time who we're looking at. Before, it was
      // implied for twenty-eight panels, and it stayed implied.
      narrator(P, 'Seoul. Twenty-three million people, three bridges.\nSeo Jae-min was born here. He has been gone for twelve years.');
    },
  },

  // --- Part two — the arrival -----------------------------------------------
  {
    id: 5,
    // Jae-min is the only one standing still while everyone moves. From here to the end of the
    // scene he's **always** the only one standing still: it's how he's recognised without a face.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1a1e26', '#0d1016');
      ctx.fillStyle = '#0f131a';
      ctx.fillRect(P.x, py(P, 0.72), P.w, P.h * 0.28);
      // Baggage belt.
      ctx.fillStyle = '#22272f';
      ctx.fillRect(P.x, py(P, 0.66), P.w, P.h * 0.08);
      ctx.fillStyle = '#171b22';
      for (let i = 0; i < 7; i++) {
        const u = ((i * 0.16) + P.t * 0.03) % 1.1 - 0.05;
        ctx.fillRect(px(P, u), py(P, 0.6), P.w * 0.05, P.h * 0.06);
      }
      sign(P, '김포국제공항', px(P, 0.5), py(P, 0.15), { size: P.h * 0.055, color: CYAN, glowR: P.h * 0.26 });
      // The crowd stays silhouettes and stays **behind**: it's there to show that he's
      // the only one standing still, not to be looked at.
      const kc = unitScale(P, 0.44, FIGURE_UNITS);
      crowd(P, px(P, 0.24), py(P, 0.8), kc, 4, { pose: 'walk', seed: 4 });
      crowd(P, px(P, 0.82), py(P, 0.82), kc, 3, { pose: 'walk', seed: 11 });
      // Him, in front and large: it's the panel in which the player sees their own
      // character's face for the first time, and must be able to look at it.
      figure(P, 'jaemin', px(P, 0.52), py(P, 1.04), unitScale(P, 0.86, FIGURE_UNITS), 'stand');
      vignette(P, 0.45);
      narrator(P, 'Gimpo Airport, 08:10. Nobody has come to pick him up.');
    },
  },
  {
    id: 6,
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#0a0c11');
      // The hand holding the phone.
      ctx.fillStyle = '#171b23';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.18), py(P, 1.05));
      ctx.lineTo(px(P, 0.3), py(P, 0.5));
      ctx.lineTo(px(P, 0.72), py(P, 0.52));
      ctx.lineTo(px(P, 0.8), py(P, 1.05));
      ctx.closePath();
      ctx.fill();
      const sx = px(P, 0.31), sy = py(P, 0.16), sw = P.w * 0.38, sh = P.h * 0.72;
      ctx.fillStyle = '#e9eef5';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.fillStyle = 'rgba(20,24,32,0.5)';
      ctx.font = `600 ${Math.round(P.h * 0.032)}px system-ui, sans-serif`;
      ctx.fillText('삼촌', sx + sw * 0.06, sy + sh * 0.11);
      ctx.fillText('3일 전', sx + sw * 0.72, sy + sh * 0.11);
      // A single message. Nothing above, nothing below.
      ctx.fillStyle = '#dbe4ef';
      ctx.beginPath();
      ctx.roundRect(sx + sw * 0.06, sy + sh * 0.18, sw * 0.8, sh * 0.16, 8);
      ctx.fill();
      ctx.fillStyle = '#161a22';
      ctx.font = `500 ${Math.round(P.h * 0.03)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('장례식장. 홍대.', sx + sw * 0.11, sy + sh * 0.25);
      ctx.fillText('오면 알아본다.', sx + sw * 0.11, sy + sh * 0.31);
      vignette(P, 0.5);
      speech(P, [
        { who: 'Uncle', text: '“The wake is in Hongdae. If you come, they\'ll know who you are.”' },
        { note: true, text: 'Three days ago, and nothing else: nothing before it, nothing after. He has four names in his contacts.' },
      ]);
    },
  },
  {
    id: 7,
    // Taxi, rain. Outside: the motorway, the warehouses of 김포, the paddy fields.
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#0a0d13');
      // The window, at the top: it acts as a backdrop to the two talking instead of
      // taking half the panel. Before, the framing was from outside and the two
      // were two sticks in a corner.
      const wx = px(P, 0.08), wy = py(P, 0.05), ww = P.w * 0.84, wh = P.h * 0.44;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 10);
      ctx.clip();
      wash(P, '#1b2532', '#0e141c');
      ctx.fillStyle = '#0b1119';
      ctx.fillRect(wx, wy + wh * 0.52, ww, wh * 0.5);
      for (let i = 0; i < 8; i++) {                       // warehouses
        const u = hash(i * 4.4);
        ctx.fillStyle = '#141a24';
        ctx.fillRect(wx + u * ww, wy + wh * (0.34 + hash(i * 9) * 0.1), ww * 0.13, wh * 0.2);
      }
      ctx.strokeStyle = 'rgba(226,236,248,0.16)';         // paddy fields
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(wx, wy + wh * (0.6 + i * 0.09));
        ctx.lineTo(wx + ww, wy + wh * (0.56 + i * 0.1));
        ctx.stroke();
      }
      const inner = { ...P, x: wx, y: wy, w: ww, h: wh };
      rain(inner, 0.75, { angle: 0.42, speed: 2.6 });
      ctx.restore();
      ctx.strokeStyle = '#191d26';
      ctx.lineWidth = P.h * 0.03;
      ctx.beginPath();
      ctx.roundRect(wx, wy, ww, wh, 10);
      ctx.stroke();
      // The cabin below the window, and the two seats.
      ctx.fillStyle = '#161b23';
      ctx.fillRect(P.x, py(P, 0.49), P.w, P.h * 0.51);
      ctx.fillStyle = '#1e242e';
      ctx.fillRect(P.x, py(P, 0.49), P.w, P.h * 0.03);
      // The radio dial on the dashboard: small, but it's the thread of the scene
      // and in panel 8 it becomes the whole screen.
      dial(P, px(P, 0.4), py(P, 0.53), P.w * 0.2, P.h * 0.09,
        { mark: 91.3, from: 90.5, to: 92.5, ticks: false });
      // The two talking, half-length: the taxi driver on the left, Jae-min on the right.
      // It's a comic-book licence — in a taxi you wouldn't see them like this — and it's worth
      // it, because it's the game's first exchange.
      bust(P, 'tassista', 0.24, { frac: 0.42, base: 0.6, mood: 'parla' });
      bust(P, 'jaemin', 0.75, { frac: 0.42, base: 0.6, mood: 'giu', flip: true });
      speech(P, [
        { who: 'Taxi driver', text: '“How long have you been away?”' },
        { who: 'Jae-min', text: '“Twelve years.”' },
        { who: 'Taxi driver', text: '“Then you won\'t recognise a thing.”' },
        { who: 'Jae-min', text: '“I recognise the smell.”' },
      ]);
    },
  },
  {
    id: 8,
    // “Hiss. A syllable, swallowed.”: the dial is the first moment the
    // frequency is heard after panel 1, and the script says where.
    bed: { kkachi: 0.04 },
    // The frequency's first appearance, and nobody names it. The needle stops
    // **between the two notches**: it's all there is to see, and on screen, small
    // as it is, it can't be seen — that's why the narrator says it.
    draw(P) {
      flat(P, '#080a0f');
      const ctx = P.ctx;
      ctx.fillStyle = '#12161d';
      ctx.fillRect(px(P, 0.08), py(P, 0.22), P.w * 0.84, P.h * 0.5);
      dial(P, px(P, 0.14), py(P, 0.3), P.w * 0.72, P.h * 0.34,
        { from: 90.5, to: 92.5, mark: 91.37, color: AMBER });
      // Hiss on the dial.
      for (let i = 0; i < 40; i++) {
        const k = hash(i * 3.3 + Math.floor(P.t * 20));
        ctx.fillStyle = hexA(AMBER, k * 0.18);
        ctx.fillRect(px(P, 0.14 + hash(i * 7.7) * 0.72), py(P, 0.3 + k * 0.34), 2, 1.5);
      }
      vignette(P, 0.55);
      narrator(P, 'The needle slides and stops between 91.4 and 91.5. Between two marks.');
      speech(P, [
        { who: 'Taxi driver', text: '“It\'s been doing that for years. It\'s broken.”' },
        { note: true, text: 'He doesn\'t turn to look.' },
      ]);
    },
  },
  {
    id: 9,
    // The entrance to Hongdae. Pink neon, cables in the sky, and on the wall the poster,
    // large, new, badly pasted.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#160d18', '#08060c');
      block(P, px(P, -0.02), py(P, 0.05), P.w * 0.3, P.h * 0.95, '#11101a', { lit: 0.3, seed: 2, window: PINK });
      block(P, px(P, 0.72), py(P, -0.02), P.w * 0.32, P.h, '#0f0e17', { lit: 0.26, seed: 8, window: CYAN });
      sign(P, '홍대', px(P, 0.14), py(P, 0.3), { size: P.h * 0.09, color: PINK, glowR: P.h * 0.45 });
      sign(P, '노래방', px(P, 0.84), py(P, 0.22), { size: P.h * 0.055, color: CYAN, glowR: P.h * 0.3 });
      sign(P, '치킨', px(P, 0.83), py(P, 0.46), { size: P.h * 0.05, color: AMBER, glowR: P.h * 0.26 });
      // Cables in the sky.
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(px(P, 0.24), py(P, 0.06 + i * 0.035));
        ctx.quadraticCurveTo(px(P, 0.5), py(P, 0.14 + i * 0.05), px(P, 0.76), py(P, 0.05 + i * 0.04));
        ctx.stroke();
      }
      ctx.fillStyle = '#06070c';
      ctx.fillRect(P.x, py(P, 0.76), P.w, P.h * 0.24);
      wetFloor(P, py(P, 0.76), [PINK, CYAN, AMBER], { alpha: 0.34 });
      car(P, px(P, 0.5), py(P, 0.9), P.w * 0.3, '#c9a227', { lights: true, wipers: true });
      poster(P, px(P, 0.62), py(P, 0.36), P.w * 0.15, P.h * 0.26,
        [{ text: '철거예정' }, { text: '한성개발' }], { tilt: 0.06 });
      rain(P, 1, { angle: 0.3, speed: 2.4 });
      vignette(P, 0.5);
      // The poster's translation is the plot of the whole game: without it, it stays a
      // white rectangle with some marks on it.
      narrator(P, '홍대, Hongdae. It has been raining for three days.\nA new poster on the wall: 철거예정 — scheduled for demolition.');
    },
  },
  {
    id: 10,
    draw(P) {
      flat(P, '#0b0910');
      const ctx = P.ctx;
      ctx.fillStyle = '#181521';
      ctx.fillRect(P.x, P.y, P.w, P.h);
      poster(P, px(P, 0.16), py(P, 0.1), P.w * 0.68, P.h * 0.78,
        [
          { text: '철거예정', at: 0.28, size: P.h * 0.17 },
          { text: '한성개발', at: 0.5, size: P.h * 0.09 },
          { text: '2026. 09. 21.', at: 0.78, size: P.h * 0.11, color: BLOOD },
        ], { tilt: 0.03 });
      rain(P, 0.5, { angle: 0.24 });
      vignette(P, 0.45);
      narrator(P, '한성개발 · Hanseong Development.\nDemolition scheduled: 21 September. Six weeks from now.');
    },
  },

  // --- Part three — the funeral ---------------------------------------------
  {
    id: 11,
    // FIRST CLUE. In the photo the scar is on the **left**; in all seven
    // memory panels of the three acts it's on the right. Nobody notices before M4.
    draw(P) {
      const ctx = P.ctx;
      // The room is **light**: the kneeling silhouettes in front are black, and without
      // a background to lift them the panel stays a smudge (already paid for).
      wash(P, '#2a2731', '#1a1820');
      ctx.fillStyle = '#141219';
      ctx.fillRect(P.x, py(P, 0.7), P.w, P.h * 0.3);
      // The portrait. **Large**: the mirrored scar is the game's first
      // clue, and in a photograph a sixth of a panel wide nobody would
      // see it. Under the narrator, not behind.
      const rw = P.w * 0.26, rh = rw * 1.14;
      const rx = px(P, 0.5) - rw / 2, ry = py(P, 0.13);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(rx + 6, ry + 7, rw, rh);
      ctx.fillStyle = '#0e0c12';                              // frame
      ctx.fillRect(rx - rw * 0.045, ry - rh * 0.04, rw * 1.09, rh * 1.08);
      ctx.fillStyle = '#7c8698';                              // the print
      ctx.fillRect(rx, ry, rw, rh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx, ry, rw, rh);
      ctx.clip();
      // The father's face. It's seen only once, in the whole game, and
      // dead: it must be looked at carefully. The scar is on the viewer's right because
      // **the print is mirrored** — it's in the grid's drawing, not here.
      figure(P, 'donghyeok', rx + rw * 0.5, ry + rh * 1.02,
        Math.max(1, Math.floor(rh / 34)), 'stand', { crop: 32 });
      ctx.restore();
      // The black ribbon, across the corner. Clipped to the frame: without that,
      // it comes out of the photo and becomes a pole leaning against the wall.
      ctx.save();
      ctx.beginPath();
      ctx.rect(rx - rw * 0.05, ry - rh * 0.04, rw * 1.1, rh * 1.08);
      ctx.clip();
      ctx.fillStyle = '#05060a';
      ctx.translate(rx + rw * 1.05, ry - rh * 0.04);
      ctx.rotate(Math.PI * 0.75);
      ctx.fillRect(-rw * 0.1, 0, rw * 0.9, rh * 0.11);
      ctx.restore();
      // Chrysanthemums: two rows, with stems, at the sides of the portrait.
      for (const [row, a] of [[0.6, 0.95], [0.66, 0.75]]) {
        for (let i = 0; i < 16; i++) {
          const u = 0.04 + i * 0.06;
          if (u > 0.4 && u < 0.6) continue;                    // the portrait is in the middle
          const x = px(P, u + (row > 0.62 ? 0.03 : 0));
          ctx.strokeStyle = `rgba(96,120,96,${a * 0.6})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x, py(P, row));
          ctx.lineTo(x, py(P, row + 0.06));
          ctx.stroke();
          ctx.fillStyle = `rgba(240,244,250,${a})`;
          ctx.beginPath();
          ctx.arc(x, py(P, row), P.h * 0.019, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // The offerings table, on the right, with the envelopes standing up.
      ctx.fillStyle = '#1e1b24';
      ctx.fillRect(px(P, 0.72), py(P, 0.62), P.w * 0.24, P.h * 0.03);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = '#eef1f6';
        ctx.fillRect(px(P, 0.75 + i * 0.06), py(P, 0.56), P.w * 0.045, P.h * 0.06);
      }
      // Those kneeling: in front, in shadow, and faceless — they're the room,
      // not people.
      crowd(P, px(P, 0.44), py(P, 1.06), unitScale(P, 0.5, FIGURE_UNITS), 7,
        { pose: 'kneel', seed: 21, tint: '#15171f', spread: 17 });
      vignette(P, 0.5);
      // “His father” must be said here. In the first draft the word didn't appear in
      // the whole scene, and the funeral could have been anyone's.
      narrator(P, '서동혁 · Seo Dong-hyeok. 1968-2026.\nHis father. An accident at work, pier 7, Incheon port.');
    },
  },
  {
    id: 12,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2b2530', '#171319');
      ctx.fillStyle = '#3a3038';                        // the top of the little table
      ctx.fillRect(P.x, py(P, 0.48), P.w, P.h * 0.52);
      ctx.fillStyle = '#241d24';
      ctx.fillRect(P.x, py(P, 0.48), P.w, P.h * 0.02);
      // Three envelopes, seen at three-quarters: their **thickness** is the whole panel, and it
      // reads only if each one has a side face.
      const specs = [
        { u: 0.1, w: 0.22, th: 0.045, label: null },
        { u: 0.38, w: 0.22, th: 0.04, label: null },
        { u: 0.66, w: 0.24, th: 0.115, label: '한성개발' },
      ];
      for (const s of specs) {
        const x = px(P, s.u), w = P.w * s.w, top = py(P, 0.62) - P.h * s.th;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(x + 6, py(P, 0.62), w, P.h * 0.02);
        ctx.fillStyle = '#b9c0cc';                      // the side: it's the thickness
        ctx.fillRect(x, top, w, P.h * s.th);
        ctx.fillStyle = '#f2f5f9';                      // the top
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + w * 0.12, top - P.h * 0.07);
        ctx.lineTo(x + w * 1.12, top - P.h * 0.07);
        ctx.lineTo(x + w, top);
        ctx.closePath();
        ctx.fill();
        if (!s.label) continue;
        ctx.fillStyle = '#1b1b22';
        ctx.font = `700 ${Math.round(P.h * 0.05)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(s.label, x + w / 2, top + P.h * s.th * 0.7);
        ctx.textAlign = 'left';
      }
      vignette(P, 0.5);
      // Three white envelopes on a little table say nothing to someone who has never been to
      // a Korean funeral. That the thickest is from whoever is demolishing the neighbourhood,
      // on the other hand, is understood anywhere.
      narrator(P, 'Condolence envelopes. Three of them.\nThe thickest is from 한성개발.');
    },
  },
  {
    id: 13,
    // “Says”. In the present tense. He'll do it throughout Act I, and it's the seed of the fourth
    // reversal: the note makes it **noticeable**, it doesn't explain it.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2a2731', '#191720');
      ctx.fillStyle = '#141219';
      ctx.fillRect(P.x, py(P, 0.72), P.w, P.h * 0.28);
      // The six from the 백호파 who don't get up: silhouettes, in the background, small.
      crowd(P, px(P, 0.78), py(P, 0.72), unitScale(P, 0.4, FIGURE_UNITS), 5,
        { pose: 'kneel', seed: 33, tint: '#262b38', spread: 15 });
      // Chun-sik opening his arms, **laughing**: it's the only warm moment in
      // the whole scene, and the only face the player sees smile.
      bust(P, 'chunsik', 0.33, { pose: 'hug', frac: 0.54, base: 0.63, mood: 'ride' });
      vignette(P, 0.5);
      speech(P, [
        { who: 'Uncle Chun-sik', text: '“Boy. Boy. Look at you. Are you eating?”' },
        { who: 'Jae-min', text: '“Uncle.”' },
        { who: 'Chun-sik', text: '“Your father always says the food in America is bad.”' },
        { note: true, text: 'Says. Present tense. Nobody corrects him.' },
      ]);
    },
  },
  {
    id: 14,
    // Here the scene is in two colours only: the back of the room is another room.
    draw(P) {
      const ctx = P.ctx;
      // Two colours only, as the script says: the back of the room is another
      // room. But the two colours must be **far apart**, or it isn't a panel.
      flat(P, '#39414d');
      ctx.fillStyle = '#2a313b';
      ctx.fillRect(P.x, py(P, 0.68), P.w, P.h * 0.32);
      ctx.fillStyle = '#20262e';                       // the door towards the room
      ctx.fillRect(P.x, P.y, P.w * 0.22, P.h);
      crowd(P, px(P, 0.08), py(P, 0.66), unitScale(P, 0.26, FIGURE_UNITS), 3,
        { pose: 'kneel', seed: 44, tint: '#2a313c', spread: 14 });
      // The tea trolley, between the two: it's drawn **first**, so the two
      // cover it at the sides and the scene has depth instead of three rows.
      ctx.fillStyle = '#0d1015';
      ctx.fillRect(px(P, 0.44), py(P, 0.56), P.w * 0.14, P.h * 0.03);
      ctx.fillRect(px(P, 0.455), py(P, 0.59), P.w * 0.009, P.h * 0.2);
      ctx.fillRect(px(P, 0.555), py(P, 0.59), P.w * 0.009, P.h * 0.2);
      ctx.fillStyle = '#e6ebf2';                       // the teapot
      ctx.fillRect(px(P, 0.475), py(P, 0.5), P.w * 0.045, P.h * 0.06);
      // The two, facing each other: Jae-min asks, Chun-sik doesn't answer.
      // `giu` on Chun-sik is the whole panel — it's the only place in the scene in
      // which he stops talking, and in the script that's what means something.
      bust(P, 'jaemin', 0.25, { frac: 0.44, base: 0.6, mood: 'parla' });
      bust(P, 'chunsik', 0.74, { frac: 0.46, base: 0.6, mood: 'giu', flip: true });
      vignette(P, 0.45);
      speech(P, [
        { who: 'Jae-min', text: '“How did it happen?”' },
        { who: 'Chun-sik', text: '“A container, at pier 7. Nobody\'s there at night.”' },
        { who: 'Jae-min', text: '“Then what was he doing at pier 7, at night?”' },
        { note: true, text: 'Chun-sik doesn\'t answer. He pours the tea.' },
      ]);
    },
  },
  {
    id: 15,
    // He fills **three**. He notices, and doesn't take the third away.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1c1f26', '#0e1015');
      ctx.fillStyle = '#0a0c10';
      ctx.fillRect(P.x, py(P, 0.66), P.w, P.h * 0.34);
      const cup = (u, full) => {
        const x = px(P, u), y = py(P, 0.62), r = P.w * 0.055;
        ctx.fillStyle = '#e6ebf2';
        ctx.beginPath();
        ctx.moveTo(x - r, y - P.h * 0.14);
        ctx.lineTo(x + r, y - P.h * 0.14);
        ctx.lineTo(x + r * 0.72, y);
        ctx.lineTo(x - r * 0.72, y);
        ctx.closePath();
        ctx.fill();
        if (!full) return;
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(x - r * 0.86, y - P.h * 0.115, r * 1.72, P.h * 0.022);
      };
      cup(0.28, true);
      cup(0.5, true);
      cup(0.72, true);
      vignette(P, 0.5);
      narrator(P, 'Three cups. There are two of them at the table.');
      speech(P, [{ note: true, text: 'Chun-sik notices halfway through. He doesn\'t take the third away.' }]);
    },
  },
  {
    id: 16,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2c3039', '#161a20');
      ctx.fillStyle = '#1b1f26';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.26);
      bust(P, 'chunsik', 0.28, { pose: 'lean', frac: 0.5, base: 0.68, mood: 'parla' });
      // The 편의점 bag he hands him: what's inside is the bomber jacket,
      // and it's the theme object of the whole game.
      ctx.fillStyle = 'rgba(232,238,246,0.92)';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.6), py(P, 0.3));
      ctx.lineTo(px(P, 0.79), py(P, 0.3));
      ctx.lineTo(px(P, 0.82), py(P, 0.72));
      ctx.lineTo(px(P, 0.57), py(P, 0.72));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(20,24,32,0.28)';
      ctx.fillRect(px(P, 0.6), py(P, 0.44), P.w * 0.19, P.h * 0.24);
      ctx.fillStyle = GREEN;
      ctx.font = `700 ${Math.round(P.h * 0.04)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('편의점', px(P, 0.62), py(P, 0.4));
      vignette(P, 0.5);
      speech(P, [
        { who: 'Chun-sik', text: '“Take it. It was your father\'s. It hasn\'t fit me for twenty years.”' },
      ]);
    },
  },
  {
    id: 17,
    // The bomber jacket. The collar is worn in one spot only, **on the right**.
    draw(P) {
      const ctx = P.ctx;
      // The table is light: a black bomber jacket on a black table is a rectangle.
      wash(P, '#4a4038', '#2c2620');
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(px(P, 0.16), py(P, 0.28), P.w * 0.72, P.h * 0.6);
      const jx = px(P, 0.26), jy = py(P, 0.16), jw = P.w * 0.48, jh = P.h * 0.62;
      // The sleeves, spread at the sides: without them, the jacket is a cushion.
      ctx.fillStyle = '#0a0b0f';
      ctx.beginPath();
      ctx.roundRect(jx - jw * 0.26, jy + jh * 0.06, jw * 0.3, jh * 0.42, 8);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(jx + jw * 0.96, jy + jh * 0.06, jw * 0.3, jh * 0.42, 8);
      ctx.fill();
      ctx.beginPath();                                  // the body
      ctx.roundRect(jx, jy, jw, jh, 12);
      ctx.fill();
      ctx.fillStyle = '#c2384a';                        // the red band, along the back
      ctx.fillRect(jx, jy + jh * 0.44, jw, jh * 0.13);
      // The tiger's white claw marks, above the band.
      ctx.strokeStyle = '#eef2f8';
      ctx.lineWidth = Math.max(2.5, jh * 0.032);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(jx + jw * (0.26 + i * 0.16), jy + jh * 0.1);
        ctx.quadraticCurveTo(
          jx + jw * (0.38 + i * 0.16), jy + jh * 0.24,
          jx + jw * (0.3 + i * 0.16), jy + jh * 0.4
        );
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      // The cuff and the elastic waistband, which is what makes it read as a “bomber jacket”.
      ctx.fillStyle = '#191b21';
      ctx.fillRect(jx, jy + jh * 0.9, jw, jh * 0.1);
      // The collar: worn in one spot only, **on the right**.
      ctx.fillStyle = '#191b21';
      ctx.fillRect(jx + jw * 0.24, jy - jh * 0.06, jw * 0.52, jh * 0.09);
      ctx.fillStyle = '#6d747f';
      ctx.fillRect(jx + jw * 0.62, jy - jh * 0.052, jw * 0.11, jh * 0.074);
      vignette(P, 0.45);
      // Without this line the next exchange makes no sense: it's just any jacket, and
      // you can't see why they'd recognise it in Gangnam.
      narrator(P, 'On the back, the white tiger\'s claw marks:\nthe sign of the 백호파, his father\'s gang.');
      speech(P, [
        { who: 'Chun-sik', text: '“Don\'t wear it in Gangnam.”' },
        { who: 'Jae-min', text: '“Why?”' },
        { who: 'Chun-sik', text: '“Because in Gangnam they know what it is.”' },
      ]);
    },
  },
  {
    id: 18,
    // Three black saloons double-parked, engines running. Nobody gets out.
    draw(P) {
      const ctx = P.ctx;
      // The saloons are black: what makes them visible is the wall behind and the wet
      // asphalt below, not the cars. If the background is black, the panel is empty.
      wash(P, '#323844', '#1c212a');
      ctx.fillStyle = '#0e1116';                        // the canopy
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.16);
      ctx.fillStyle = '#171c25';                        // the asphalt
      ctx.fillRect(P.x, py(P, 0.66), P.w, P.h * 0.34);
      wetFloor(P, py(P, 0.66), ['#a8bcd4', AMBER], { alpha: 0.3, seed: 12 });
      car(P, px(P, 0.22), py(P, 0.78), P.w * 0.3, '#07080c', { lights: true, wipers: true, glass: '#1b2531' });
      car(P, px(P, 0.54), py(P, 0.84), P.w * 0.32, '#07080c', { lights: true, wipers: true, glass: '#1b2531' });
      car(P, px(P, 0.87), py(P, 0.91), P.w * 0.34, '#07080c', { lights: true, wipers: true, glass: '#1b2531' });
      rain(P, 0.9, { angle: 0.26, speed: 2.2 });
      vignette(P, 0.5);
      narrator(P, 'Outside the funeral hall, double-parked.\nThree black sedans, engines running. Nobody gets out.');
    },
  },
  {
    id: 19,
    // SECOND CLUE. It's Dulchae. The **right hand stays in the pocket** — the player
    // will see him again with the same hand in his pocket in M8. His face is never seen.
    draw(P) {
      const ctx = P.ctx;
      // The glossy side of a car in the rain: medium grey, not black. The
      // slit of the window is the only black thing in the panel, and that's the point.
      wash(P, '#39414d', '#1e2229');
      const wx = px(P, 0.12), wy = py(P, 0.22), ww = P.w * 0.76, wh = P.h * 0.5;
      ctx.fillStyle = '#252b34';                        // the pillar around the glass
      ctx.fillRect(wx - ww * 0.03, wy - wh * 0.06, ww * 1.06, wh * 1.12);
      ctx.fillStyle = '#2f3742';                        // the glass, wound up 9/10
      ctx.fillRect(wx, wy + wh * 0.3, ww, wh * 0.7);
      ctx.fillStyle = '#020305';                        // the ten centimetres of dark
      ctx.fillRect(wx, wy, ww, wh * 0.3);
      ctx.save();
      ctx.beginPath();
      ctx.rect(wx, wy, ww, wh * 0.3);
      ctx.clip();
      // THE RIGHT HAND STAYS IN THE POCKET. It's Dulchae, and he comes back like this in M7 and M8.
      ctx.fillStyle = '#151a21';                        // the shoulder, just out of the black
      ctx.fillRect(wx + ww * 0.06, wy + wh * 0.12, ww * 0.26, wh * 0.22);
      ctx.fillStyle = '#eef1f7';                        // the folder, in full light
      ctx.fillRect(wx + ww * 0.5, wy + wh * 0.05, ww * 0.32, wh * 0.24);
      ctx.fillStyle = '#1b1b22';
      ctx.font = `700 ${Math.round(P.h * 0.034)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('한성개발', wx + ww * 0.545, wy + wh * 0.21);
      ctx.fillStyle = '#454d59';                        // the left hand holding it
      ctx.fillRect(wx + ww * 0.43, wy + wh * 0.12, ww * 0.09, wh * 0.15);
      ctx.restore();
      // The signs' reflection on the wet bodywork.
      wetFloor(P, py(P, 0.74), ['#9fb4cc', AMBER], { alpha: 0.16, seed: 31 });
      rain(P, 0.6, { angle: 0.3 });
      vignette(P, 0.55);
      narrator(P, 'A window rolls down ten centimetres. No face can be seen inside.');
      speech(P, [
        { note: true, text: 'One hand holds a 한성개발 folder. The other stays in a pocket. The window goes back up, and the three cars pull away together.' },
      ]);
    },
  },

  // --- Part four — the night ------------------------------------------------
  {
    id: 20,
    hold: 1.1,                                          // a full second, and that's all
    draw(P) { flat(P, '#000000'); },
  },
  {
    id: 21,
    // The bomber jacket on, from behind. At the end of the alley the only lit sign.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0e0b14', '#06050a');
      block(P, P.x, P.y, P.w * 0.3, P.h * 0.86, '#0c0a12', { lit: 0.14, seed: 6, window: AMBER });
      block(P, px(P, 0.72), P.y, P.w * 0.3, P.h * 0.86, '#0b0910', { lit: 0.1, seed: 14, window: AMBER });
      sign(P, '편의점', px(P, 0.5), py(P, 0.42), { size: P.h * 0.048, color: GREEN, glowR: P.h * 0.34 });
      ctx.fillStyle = '#05060a';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      wetFloor(P, py(P, 0.62), [GREEN, PINK, AMBER], { alpha: 0.28, seed: 7 });
      // From behind, wearing the bomber jacket: it's the only panel in which it's right not to
      // see his face, because what's being looked at is the jacket.
      figure(P, 'jaemin', px(P, 0.46), py(P, 1.04), unitScale(P, 0.62, FIGURE_UNITS), 'back',
        { coat: '#141118' });
      rain(P, 0.55, { angle: 0.22 });
      vignette(P, 0.55);
      // 편의점 comes back in four panels and in the whole game: it's translated here, only
      // once, and from here on it's a word the player knows.
      narrator(P, '01:12. An alley in Hongdae, wearing the bomber jacket.\nThe only lit sign belongs to the 편의점, the convenience store.');
    },
  },
  {
    id: 22,
    // THIRD CLUE, and the lightest: someone has already seen him. Yesterday.
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#0d1a16');
      ctx.fillStyle = '#12261f';                         // the 편의점's green light
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.86);
      glow(P, px(P, 0.5), py(P, 0.08), P.h * 0.7, GREEN, 0.16);
      for (let i = 0; i < 4; i++) {                      // shelves
        ctx.fillStyle = 'rgba(9,20,16,0.75)';
        ctx.fillRect(px(P, 0.06 + i * 0.13), py(P, 0.2), P.w * 0.1, P.h * 0.44);
      }
      // The clerk behind the counter, who looks up from his phone and
      // stiffens a moment too long. The whole face is needed: the panel is the
      // game's third clue and lies in an expression.
      bust(P, 'commesso', 0.66, { frac: 0.44, base: 0.62, mood: 'parla' });
      ctx.fillStyle = '#0a1512';                         // the counter, in front of him
      ctx.fillRect(px(P, 0.46), py(P, 0.62), P.w * 0.54, P.h * 0.38);
      ctx.fillStyle = '#12261f';
      ctx.fillRect(px(P, 0.46), py(P, 0.62), P.w * 0.54, P.h * 0.018);
      // The phone he has just looked up from.
      ctx.fillStyle = hexA(CYAN, 0.55);
      ctx.fillRect(px(P, 0.57), py(P, 0.55), P.w * 0.022, P.h * 0.045);
      // Jae-min from behind, in the foreground on the left: he's the one asking, but
      // the scene is the clerk's face.
      figure(P, 'jaemin', px(P, 0.17), py(P, 1.12), unitScale(P, 0.62, FIGURE_UNITS), 'back',
        { coat: '#141118' });
      vignette(P, 0.5);
      speech(P, [
        { who: 'Clerk', text: '“…again?”' },
        { who: 'Jae-min', text: '“Sorry, what?”' },
        { who: 'Clerk', text: '(back to his phone) “Nothing. Sorry. That\'s eighteen hundred.”' },
        { note: true, text: 'He said “again” to a man who got off a plane this morning.' },
      ]);
    },
  },
  {
    id: 23,
    // “A squad car passes, slows down, doesn't stop.” The script doesn't say how far away:
    // very far and low, it's another street, not a danger.
    bed: { sirenFar: 0.015 },
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0c0a11', '#060509');
      ctx.fillStyle = '#101019';                        // the canopy
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.16);
      sign(P, '편의점', px(P, 0.24), py(P, 0.12), { size: P.h * 0.04, color: GREEN, glowR: P.h * 0.22 });
      ctx.fillStyle = '#08070c';
      ctx.fillRect(P.x, py(P, 0.7), P.w, P.h * 0.3);
      ctx.fillStyle = '#0e0d15';                        // the kerb
      ctx.fillRect(P.x, py(P, 0.72), P.w * 0.56, P.h * 0.05);
      figure(P, 'jaemin', px(P, 0.24), py(P, 0.98), unitScale(P, 0.62, FIGURE_UNITS), 'curb',
        { coat: '#141118', mood: 'giu' });
      ctx.fillStyle = 'rgba(232,238,246,0.8)';          // the bag beside him
      ctx.fillRect(px(P, 0.38), py(P, 0.6), P.w * 0.055, P.h * 0.12);
      // The squad car slowing down and not stopping.
      car(P, px(P, 0.74), py(P, 0.88), P.w * 0.3, '#e8edf4', { lights: true });
      ctx.fillStyle = hexA(CYAN, 0.75);
      ctx.fillRect(px(P, 0.71), py(P, 0.79), P.w * 0.025, P.h * 0.018);
      glow(P, px(P, 0.722), py(P, 0.795), P.h * 0.1, CYAN, 0.5);
      poster(P, px(P, 0.56), py(P, 0.24), P.w * 0.13, P.h * 0.22,
        [{ text: '철거예정' }, { text: '한성개발' }], { tilt: -0.05 });
      wetFloor(P, py(P, 0.7), [GREEN, CYAN], { alpha: 0.22, seed: 19 });
      vignette(P, 0.5);
      narrator(P, 'He eats sitting on the kerb. A squad car goes by, slows down, doesn\'t stop.');
    },
  },
  {
    id: 24,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0d0b12', '#07060a');
      ctx.fillStyle = '#0a0910';
      ctx.fillRect(P.x, py(P, 0.72), P.w, P.h * 0.28);
      // Parked crooked, and dusty. The coordinates passed to `car` are
      // already rotated by the context, so they start from zero: `glow` works in the
      // current space and would come out misplaced with the absolute ones.
      ctx.save();
      ctx.translate(px(P, 0.5), py(P, 0.78));
      ctx.rotate(0.07);
      car(P, 0, 0, P.w * 0.56, '#1d2733', { dusty: true });
      ctx.restore();
      // The number plate.
      const tx = px(P, 0.38), ty = py(P, 0.84);
      ctx.fillStyle = '#e9edf3';
      ctx.fillRect(tx, ty, P.w * 0.16, P.h * 0.058);
      ctx.fillStyle = '#14181f';
      ctx.font = `700 ${Math.round(P.h * 0.036)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('서울 12 나 3104', tx + P.w * 0.08, ty + P.h * 0.042);
      ctx.textAlign = 'left';
      vignette(P, 0.5);
      narrator(P, 'His father\'s car, parked for months.\nThe keys were in the bag. The road tax ran out eleven months ago.');
    },
  },
  {
    id: 25,
    // “The dashboard lights up, and with it the radio”: the hiss comes back into the car's
    // silence and the needle moves without anyone touching it.
    bed: { kkachi: 0.035 },
    // The needle moves **by itself** half a notch. Nobody touches it.
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#07090d');
      // The windscreen at the top: without it, the dashboard floats in the void.
      wash(P, '#181f2b', '#0c1119', 0.3);
      ctx.fillStyle = '#0a0d12';
      ctx.fillRect(P.x, py(P, 0.06), P.w, P.h * 0.06);   // the pillar
      sign(P, '편의점', px(P, 0.72), py(P, 0.06), { size: P.h * 0.026, color: GREEN, glowR: P.h * 0.14 });
      ctx.fillStyle = '#2a3038';                         // the dashboard, medium grey
      ctx.beginPath();
      ctx.moveTo(P.x, py(P, 0.36));
      ctx.lineTo(px(P, 1), py(P, 0.3));
      ctx.lineTo(px(P, 1), py(P, 1));
      ctx.lineTo(P.x, py(P, 1));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#161b22';                         // the instrument binnacle
      ctx.fillRect(px(P, 0.08), py(P, 0.38), P.w * 0.36, P.h * 0.28);
      // The dashboard lighting up.
      for (const u of [0.17, 0.33]) {
        ctx.strokeStyle = hexA(AMBER, 0.7);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px(P, u), py(P, 0.52), P.h * 0.09, 0, Math.PI * 2);
        ctx.stroke();
        glow(P, px(P, u), py(P, 0.52), P.h * 0.15, AMBER, 0.3);
        ctx.strokeStyle = hexA(AMBER, 0.9);              // the needle at full scale
        ctx.beginPath();
        ctx.moveTo(px(P, u), py(P, 0.52));
        ctx.lineTo(px(P, u) - P.h * 0.05, py(P, 0.48));
        ctx.stroke();
      }
      // The radio, and the needle sliding from 91.3 to half a notch further on.
      const slide = Math.min(1, Math.max(0, (P.t - 1.1) / 1.6));
      dial(P, px(P, 0.54), py(P, 0.42), P.w * 0.38, P.h * 0.2,
        { from: 90.5, to: 92.5, mark: 91.3 + slide * 0.05, color: AMBER });
      for (let i = 0; i < 30; i++) {                    // hiss
        const k = hash(i * 4.1 + Math.floor(P.t * 24));
        ctx.fillStyle = hexA(AMBER, k * 0.14);
        ctx.fillRect(px(P, 0.54 + hash(i * 8.3) * 0.38), py(P, 0.42 + k * 0.2), 2, 1.4);
      }
      vignette(P, 0.55);
      // The needle moves half a notch on a dial a third of a
      // panel wide: it's true that it can be seen, but only if someone has said to look.
      narrator(P, 'Key turned. The dashboard lights up, and the radio with it: 91.3.\nThen the needle moves half a mark. Nobody touches it.');
    },
  },
  {
    id: 26,
    // Kkachi's lines are read, not heard: underneath the band stays, as low as
    // in the street when there's a line on screen (`updateBeds`, 0.02).
    bed: { kkachi: 0.02 },
    // THIRD CLUE SOWN HERE, and it's the heaviest: Kkachi's first sentence.
    // It returns in M4 and R4. Their lines have no name in front — they have the
    // dial — and they stand alone in the panel.
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#05070a');
      glow(P, px(P, 0.5), py(P, 0.34), P.h * 0.6, AMBER, 0.14);
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(P.h * 0.2)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.fillStyle = hexA(AMBER, 0.16);
      ctx.fillText('91.45', px(P, 0.5), py(P, 0.36) + 4);
      ctx.fillStyle = AMBER;
      ctx.fillText('91.45', px(P, 0.5), py(P, 0.36));
      ctx.textAlign = 'left';
      for (let i = 0; i < 60; i++) {                    // full-screen hiss
        const k = hash(i * 2.7 + Math.floor(P.t * 18));
        ctx.fillStyle = hexA(AMBER, k * 0.1);
        ctx.fillRect(px(P, hash(i * 6.1 + Math.floor(P.t * 18))), py(P, 0.08 + k * 0.34), 3, 1.5);
      }
      vignette(P, 0.5);
      // The revelation must be understood **here**, not in M4: the report says where
      // the number comes from, and the two numbers side by side say the rest without explaining it.
      speech(P, [
        { who: '91.45', kkachi: true, text: '“Seo Jae-min. You\'ve been in Korea for eighteen hours and forty minutes.”' },
        { who: 'Jae-min', text: '“Who is this?”' },
        { who: '91.45', kkachi: true, text: '“Did I say anything wrong? No. Then that\'s not the question.”' },
        { who: 'Jae-min', text: '“…Who is this.”' },
        { who: '91.45', kkachi: true, text: '“Someone who read the autopsy report.\nThe man in the coffin is one metre seventy-one. Your father was one metre eighty-three.”' },
      ]);
    },
  },

  // --- Part five — the title -------------------------------------------------
  {
    id: 27,
    // “the same dog as in panel 1”: it crosses the alley at the far end, after a second.
    sfx: [{ at: 1.6, kind: 'dog', vol: 1 }],
    // Headlights on, and it doesn't drive off. At the end of the alley the dog from panel 1.
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#191424', '#0a0812');
      block(P, P.x, P.y, P.w * 0.28, P.h * 0.88, '#0f0b16', { lit: 0.18, seed: 51, window: AMBER });
      block(P, px(P, 0.74), P.y, P.w * 0.28, P.h * 0.88, '#0d0a14', { lit: 0.14, seed: 57, window: AMBER });
      sign(P, '편의점', px(P, 0.5), py(P, 0.34), { size: P.h * 0.038, color: GREEN, glowR: P.h * 0.3 });
      ctx.fillStyle = '#0b0912';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      // The headlights on the asphalt: they're what lights the end of the alley, and
      // that's why the dog can be seen passing.
      glow(P, px(P, 0.5), py(P, 0.76), P.h * 0.55, AMBER, 0.22);
      wetFloor(P, py(P, 0.62), [GREEN, AMBER, '#8f9fc4'], { alpha: 0.34, seed: 23 });
      car(P, px(P, 0.4), py(P, 0.94), P.w * 0.28, '#0b0e14', { lights: true, glass: '#1c2530' });
      // The dog, crossing at the far end and vanishing. It's the same as in panel 1.
      const u = 0.34 + ((P.t * 0.09) % 0.36);
      dog(P, px(P, u), py(P, 0.66), Math.max(1, Math.round(P.h * 0.011)));
      rain(P, 0.6, { angle: 0.24 });
      vignette(P, 0.55);
      narrator(P, 'The frequency drops out. A song from 1994 comes back on 91.3.\nThe headlights are on. The car doesn\'t move.');
    },
  },
  {
    id: 28,
    // Above Seoul's skyline at dawn: Namsan on the left, Gangnam's cranes
    // on the right. It's the same profile the player will see from the bridge.
    music: 1.35,                                        // the theme rises: it's the title
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#20161f', '#3a2430', 0.7);
      ctx.fillStyle = '#4a2b33';
      ctx.fillRect(P.x, py(P, 0.5), P.w, P.h * 0.5);
      glow(P, px(P, 0.68), py(P, 0.56), P.h * 0.6, AMBER, 0.3);
      // Namsan, on the left.
      ctx.fillStyle = '#150f18';
      ctx.beginPath();
      ctx.moveTo(P.x, py(P, 0.72));
      ctx.quadraticCurveTo(px(P, 0.16), py(P, 0.3), px(P, 0.33), py(P, 0.72));
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(px(P, 0.155), py(P, 0.24), P.w * 0.008, P.h * 0.12);   // the tower
      skyline(P, py(P, 0.74), { color: '#130e16', min: 0.08, max: 0.3, step: 0.05, from: 0.3, to: 1, seed: 61 });
      // Gangnam's cranes, on the right.
      ctx.strokeStyle = '#130e16';
      ctx.lineWidth = Math.max(2, P.h * 0.008);
      for (const u of [0.78, 0.88]) {
        ctx.beginPath();
        ctx.moveTo(px(P, u), py(P, 0.74));
        ctx.lineTo(px(P, u), py(P, 0.36));
        ctx.lineTo(px(P, u + 0.07), py(P, 0.4));
        ctx.stroke();
      }
      ctx.fillStyle = '#0b070d';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.26);
      ctx.textAlign = 'center';
      ctx.fillStyle = PAPER;
      ctx.font = `900 ${Math.round(P.h * 0.15)}px system-ui, sans-serif`;
      ctx.fillText('SEOUL', px(P, 0.5), py(P, 0.52));
      ctx.fillStyle = PINK;
      ctx.fillText('CRASHERS', px(P, 0.5), py(P, 0.68));
      ctx.fillStyle = hexA(CYAN, 0.85);
      ctx.font = `600 ${Math.round(P.h * 0.042)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('백호 없는 산 — the mountain without a tiger', px(P, 0.5), py(P, 0.85));
      ctx.textAlign = 'left';
    },
  },
];

// --- the handover -------------------------------------------------------------

/**
 * What happens as soon as the panels end, whether skipped or watched.
 * The script writes it at the end of `02-cutscene-iniziale.md`: **same car, same
 * alley, next morning, `08:24`**. The time is already the one the game starts with
 * (`DayCycle.startHour`), so what's left here is the still-wet asphalt, the father's
 * car and Kkachi's first line.
 *
 * The line arrives **only if the player switches on the radio or gets into the car**: whoever
 * gets out and walks doesn't hear it, and it's how the scene teaches, without
 * writing it anywhere, that that voice lives in the engine.
 */
export function handoff(game) {
  // It has just stopped raining: the asphalt dries slowly, and that's what keeps
  // the reflections there for the first minutes of play.
  game.dayCycle.wet = 0.6;
  parkFathersCar(game);

  let said = false;
  const say = () => {
    if (said) return;
    said = true;
    offRadio();
    offCar();
    // Now Kkachi has a place of their own to speak (§5.32): the line goes on
    // `91.45` like all the others, and **whoever hasn't switched the radio on doesn't hear it**.
    // It's the script's rule 2, and it holds for the plot too: the scene teaches that
    // that voice lives in the dashboard only if the price of not looking for it is real.
    game.kkachi.say(game, { kkachi: true, text: '“Good. Now let\'s put things in order. Drive.”' });
  };
  const offRadio = game.on('radioOn', (inCar) => { if (inCar) say(); });
  const offCar = game.on('enterVehicle', say);
}

/**
 * The old saloon from panel 24. It must be **where he wakes up**, not in an
 * alley on the other side of the neighbourhood: he slept in it.
 *
 * First a real, nearby parking bay is tried, which is the nicest spot;
 * almost always, though, the two bays within reach have already been taken by the traffic's
 * `prewarm`, and the third is a kilometre and a half away. So it pulls over at the edge
 * of the carriageway next to the player, which is what a car
 * left there the night before does.
 */
function parkFathersCar(game) {
  const pl = game.player;
  const free = (x, y) => {
    const solids = game.city.solidGrid.queryRect(x - 40, y - 40, 80, 80);
    if (solids.some((o) => circleRectPush(x, y, 22, o))) return false;
    return !game.vehicles.some((v) => Math.hypot(v.x - x, v.y - y) < 74);
  };

  for (const s of game.traffic?.parkingSpots || []) {
    if (s.taken || Math.hypot(s.x - pl.x, s.y - pl.y) > 420 || !free(s.x, s.y)) continue;
    const v = createVehicle('sedan', s.x, s.y, s.angle, 3);
    v.spot = s;
    s.taken = true;
    game.vehicles.push(v);
    return;
  }

  // Pulled over at the edge: the nearest lane is found and it goes alongside.
  const vLine = nearestActiveLine(game.city, 'v', pl.x, pl.y, 260);
  const hLine = nearestActiveLine(game.city, 'h', pl.x, pl.y, 260);
  const tries = [];
  if (vLine) {
    for (const s of [-1, 1]) for (const d of [0, 90, -90]) {
      tries.push({ x: vLine.c + s * (vLine.width * 0.5 - 17), y: pl.y + d, angle: Math.PI / 2 });
    }
  }
  if (hLine) {
    for (const s of [-1, 1]) for (const d of [0, 90, -90]) {
      tries.push({ x: pl.x + d, y: hLine.c + s * (hLine.width * 0.5 - 17), angle: 0 });
    }
  }
  for (const t of tries) {
    if (!free(t.x, t.y)) continue;
    const v = createVehicle('sedan', t.x, t.y, t.angle, 3);
    // Without `awake` it stays asleep like a parked car, which is fine:
    // it's been stationary for a night. But without a `spot` nobody considers it occupied,
    // so it's left awake and in the hands of streaming like the others.
    v.awake = true;
    game.vehicles.push(v);
    return;
  }
}
