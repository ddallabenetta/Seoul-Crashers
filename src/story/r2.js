// Bridge R2 · “The Kitchen” — after M6
//
// The script is in `docs/storia/04-atto-2.md`. Two panels and no gameplay, and it is
// **a mission like the others** (like R1): a panels-only phase that raises a
// flag. A bridge with its own system would be a second engine to maintain for
// four scenes.
//
// **A memory, and the game doesn't say it is a memory.** M6's last line says so,
// and it has only just ended (“The radio was on”): here there is no caption
// such as “the nineties”, only the panel. The second panel is **the very same
// drawing** from a single function (`cucina`), with the child,
// the man and the radio's light taken away: it isn't another room, it is the same view today, and
// that is what the line says.
//
// Two things not to “fix”:
//   · **the scar is on his right cheek**, and he has his back turned: on the
//     panel it appears on the viewer's right, as a strip of cheek that
//     pokes out from behind the nape. It is the only thing in the drawing that says who he is, and the narrator
//     names it because at this scale it can't be guessed;
//   · **the radio is in the second panel too**, switched off. It is the line Kkachi
//     will repeat word for word in M10 (call 20): the player must have seen it
//     without knowing they will need it.
import { panelPhase } from '../core/missions.js';
import {
  AMBER,
  px, py, wash, vignette, glow, hexA,
  poster, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale, CAST } from '../render/pixelkit.js';

/**
 * The kitchen. `ricordo` adds the child, the man and the radio switched on; without it, it's the
 * room as it is now: dull colours, the radio silent on the fridge and the seal on the
 * door. **Everything else is identical**, down to the pixels: that's the point.
 */
function cucina(P, ricordo) {
  const ctx = P.ctx;
  const pal = ricordo
    ? { wall: '#b9a56d', wall2: '#8f7c4b', floor: '#6d5a38', floor2: '#5a4a2e', fridge: '#e6e0c8', door: '#6a4a2a' }
    : { wall: '#8d8a7d', wall2: '#6f6d64', floor: '#5e5d56', floor2: '#4f4e48', fridge: '#b6b3a6', door: '#4e4a42' };
  const horizon = 0.5;

  wash(P, pal.wall, pal.wall2, horizon);
  // The floor: chequered lino, found in every kitchen in 1992.
  ctx.fillStyle = pal.floor;
  ctx.fillRect(P.x, py(P, horizon), P.w, P.h * (1 - horizon));
  const cw = P.w / 14;
  ctx.fillStyle = pal.floor2;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 15; c++) {
      if ((r + c) % 2) continue;
      ctx.fillRect(P.x + c * cw - (r % 2 ? cw / 2 : 0), py(P, horizon) + r * P.h * 0.082, cw, P.h * 0.082);
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(P.x, py(P, horizon) - 2, P.w, 4);                  // the skirting board

  // The window to the right of the table: daylight, cold if the room is empty.
  ctx.fillStyle = ricordo ? '#d9e4ea' : '#a9b2b8';
  ctx.fillRect(px(P, 0.5), py(P, 0.14), P.w * 0.12, P.h * 0.24);
  ctx.fillStyle = hexA('#05070b', 0.35);
  ctx.fillRect(px(P, 0.555), py(P, 0.14), P.w * 0.008, P.h * 0.24);
  ctx.fillRect(px(P, 0.5), py(P, 0.255), P.w * 0.12, P.h * 0.008);
  glow(P, px(P, 0.56), py(P, 0.26), P.h * 0.5, '#fff6d8', ricordo ? 0.16 : 0.07);

  // The door, on the left. In today's panel it carries 한성개발's seal.
  ctx.fillStyle = pal.door;
  ctx.fillRect(px(P, 0.04), py(P, 0.1), P.w * 0.15, P.h * 0.5);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(px(P, 0.04), py(P, 0.1), P.w * 0.15, P.h * 0.012);
  ctx.fillStyle = '#a58a4a';
  ctx.fillRect(px(P, 0.17), py(P, 0.36), P.w * 0.008, P.h * 0.04);     // the handle
  if (!ricordo) {
    poster(P, px(P, 0.065), py(P, 0.2), P.w * 0.1, P.h * 0.17, [
      { text: '철거예정' }, { text: '한성개발' },
    ], { tilt: -0.03 });
  }

  // The wall phone, with its coiled cord hanging down. It has the cord even when empty.
  const phx = px(P, 0.3);
  const phy = py(P, 0.3);
  ctx.fillStyle = ricordo ? '#d8cfae' : '#aaa797';
  ctx.fillRect(phx - P.w * 0.014, phy - P.h * 0.04, P.w * 0.028, P.h * 0.09);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.arc(phx, phy + P.h * 0.012, P.h * 0.018, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,26,20,0.7)';
  ctx.lineWidth = Math.max(1.5, P.h * 0.004);
  ctx.beginPath();
  ctx.moveTo(phx, phy + P.h * 0.05);
  for (let i = 0; i < 9; i++) ctx.lineTo(phx + (i % 2 ? -1 : 1) * P.w * 0.006, phy + P.h * (0.06 + i * 0.012));
  ctx.stroke();

  // The fridge, with the radio on top. It is the panel's object: on in the memory (the
  // dial has a light and its glow breathes, as the neon does in M2), silent now.
  const fx = px(P, 0.72);
  const fy = py(P, 0.17);
  const fw = P.w * 0.16;
  const fh = P.h * 0.42;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(fx + 5, fy + 6, fw, fh);
  ctx.fillStyle = pal.fridge;
  ctx.fillRect(fx, fy, fw, fh);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(fx, fy + fh * 0.32, fw, P.h * 0.006);
  ctx.fillStyle = '#7d7a6d';
  ctx.fillRect(fx + fw * 0.82, fy + fh * 0.08, P.w * 0.005, fh * 0.16);
  ctx.fillRect(fx + fw * 0.82, fy + fh * 0.4, P.w * 0.005, fh * 0.3);

  const rx = fx + fw * 0.08;
  const ry = fy - P.h * 0.085;
  const rw = fw * 0.84;
  const rh = P.h * 0.085;
  ctx.fillStyle = '#2b2a28';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.fillStyle = '#4a4742';
  ctx.fillRect(rx + rw * 0.06, ry + rh * 0.18, rw * 0.5, rh * 0.5);          // the speaker grille
  ctx.fillStyle = ricordo ? '#e9a44a' : '#3a3834';
  ctx.fillRect(rx + rw * 0.62, ry + rh * 0.22, rw * 0.32, rh * 0.26);        // the dial
  ctx.fillStyle = ricordo ? '#fff1c8' : '#4d4a44';
  ctx.fillRect(rx + rw * 0.8, ry + rh * 0.22, Math.max(1.5, rw * 0.02), rh * 0.26);
  ctx.strokeStyle = '#2b2a28';
  ctx.lineWidth = Math.max(1.5, P.h * 0.004);
  ctx.beginPath();
  ctx.moveTo(rx + rw * 0.9, ry);
  ctx.lineTo(rx + rw * 1.0, ry - rh * 0.9);
  ctx.stroke();
  if (ricordo) {
    const breath = 0.8 + 0.2 * Math.abs(Math.sin(P.t * 2.2));
    glow(P, rx + rw * 0.78, ry + rh * 0.35, P.h * 0.14 * breath, AMBER, 0.42);
  }

  if (!ricordo) return;

  // **The child**, sitting on the floor in front of the fridge, legs stretched out.
  figure(P, 'bambino', px(P, 0.62), py(P, 0.69), unitScale(P, 0.27, 46), 'seat', {
    crop: 46, mood: 'fermo',
  });

  // **The man**, from behind, with the receiver to his ear. The body is Dong-hyeok's.
  const km = unitScale(P, 0.5, 44);
  const fig = figure(P, 'donghyeok', px(P, 0.42), py(P, 0.6), km, 'back', { crop: 44, accent: '#3a2e33' });
  // The strip of cheek poking out from behind the nape, **on the viewer's right**: it is his
  // right cheek, seen from the side towards which he has turned his head slightly to the phone.
  // The scar is a one-cell pale line on the skin (`accent`, the same
  // colour as in the funeral portrait).
  const cheekX = fig.x + 21 * km;
  const cheekY = fig.y + 10 * km;
  ctx.fillStyle = '#4d5768';
  ctx.fillRect(cheekX - km, cheekY - km, 3 * km, 9 * km);
  ctx.fillStyle = '#d3a37c';
  ctx.fillRect(cheekX, cheekY, 2 * km, 7 * km);
  ctx.fillStyle = CAST.donghyeok.accent;
  ctx.fillRect(cheekX + km * 0.5, cheekY + km, km, 5 * km);
  // The receiver: a dark rectangle at the height of the left ear, and the cord
  // running back to the wall phone.
  ctx.fillStyle = '#2a2724';
  ctx.fillRect(fig.x + 1 * km, fig.y + 9 * km, 3 * km, 9 * km);
  ctx.strokeStyle = 'rgba(30,26,20,0.75)';
  ctx.lineWidth = Math.max(1.5, P.h * 0.004);
  ctx.beginPath();
  ctx.moveTo(fig.x + 2 * km, fig.y + 18 * km);
  ctx.quadraticCurveTo(px(P, 0.33), py(P, 0.52), phx, phy + P.h * 0.1);
  ctx.stroke();
}

export const PANNELLI = [
  {
    // The memory. The radio on the fridge is on, and under the man's voice there is static
    // (§5.37): it is the same bed the player hears in the car, and **they must
    // recognise it without anyone telling them**.
    id: 'r2-1',
    bed: { kkachi: 0.03 },
    draw(P) {
      cucina(P, true);
      vignette(P, 0.4);
      narrator(P, 'The man with his back turned has a scar on his right cheek.');
      speech(P, [
        { who: 'Voice', text: '“Man-gi\'s account is closed. I took the child.”' },
        { text: '“…No. Nobody touches him. He grows up here.”' },
        { text: '“…Because if he grows up here, one day he\'ll be worth something.”' },
      ]);
    },
  },
  {
    // **The same panel**, with nobody in it. No bed: silence is the only thing
    // that changes from the first, besides the colours, and it must be kept — it is the script's rule
    // (`08-domande-aperte.md`, point 1) applied to an empty room.
    id: 'r2-2',
    hold: 5,
    draw(P) {
      cucina(P, false);
      vignette(P, 0.45);
    },
  },
];

export const R2 = {
  id: 'r2',
  title: 'The Kitchen',
  hangul: '부엌',
  act: 2,

  phases: [
    panelPhase('r2', PANNELLI),
  ],

  finish(game) {
    game.missions.setFlag('cucina');
  },
};
