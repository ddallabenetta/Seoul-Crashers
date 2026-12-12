// M4 · “Pier 7” — 7번 부두
//
// The script is in `docs/storia/03-atto-1.md`. 인천항, night, `22:40`: it's the act's
// big set piece — containers, cranes, a shoot-out, an escape by boat — and it closes with **the
// first reversal**, that is with the only thing the player takes away from the whole
// of Act I: Seo Dong-hyeok is not in the coffin.
//
// Four things to know before touching it:
//
//   · **the two sheets are a real object** (`core/carry.js`). They're carried in hand
//     across half the port under fire, and dying leaves them on the ground where you were —
//     it's the reason the carriable object exists, and every phase from here
//     on starts by checking whether you still have them;
//   · **Oh Se-jung dies badly, and without a panel.** He falls while you're reloading
//     and the game doesn't make a board of it: you just hear it. It's a rule of tone
//     (`storia/README.md`), not an oversight — don't add that panel;
//   · **the crane can't be climbed**, because a walkable height doesn't exist in this
//     engine. What the script wanted from up there — *seeing how big the map is* —
//     is achieved with the knob that already exists: the camera widens to the minimum
//     allowed and the whole port fits in the frame;
//   · **from three stars up they don't cuff you** (§5.16), and this scene passes three
//     stars almost at once. It's deliberate: at pier 7 you aren't taken alive.
import { panelPhase } from '../core/missions.js';
import {
  AMBER, PAPER, BLOOD,
  px, py, flat, wash, vignette, glow, hash,
  block, sign, poster, wetFloor, dial, narrator, speech,
} from '../render/panelkit.js';
import { figure, head, unitScale } from '../render/pixelkit.js';
import { createPed } from '../entities/pedestrians.js';
import { VEHICLE_TYPES } from '../render/sprites.js';

/** The script's time. Whoever arrives by day waits for dark, as in M3. */
const APPUNTAMENTO = 22 + 40 / 60;
/** How many come to take the sheets. Six vans, six men. */
const AGGUATO = 6;
/** After how many seconds of shooting Oh Se-jung falls. */
const CADE = 16;
/** How far the camera widens from the top of the crane, and for how long. */
const ZOOM_GRU = 0.5;
const ZOOM_T = 7;

/** The two sheets. A single object: they're stapled together from the moment you take them. */
export const FOGLI = { id: 'fogli', label: 'the autopsy report and the crane log' };

function sites(game) {
  if (M4._sites) return M4._sites;
  const city = game.city;
  // The port's piers, not the landings on the Han: those are ferry jetties.
  // The choice is deterministic like all the story's addresses (§5.29) —
  // it takes the second, which is the one in the middle of the container yard.
  const piers = (city.piers || []).filter((p) => !p.river && (p.region || 'seoul') === 'seoul');
  const pier = piers[1] || piers[0] || null;
  if (!pier) { M4._sites = {}; return M4._sites; }
  // The quay office stands at the root of the pier, on the land side: it's where
  // whoever comes by car arrives, and it's the only point on the pier that has a wall.
  const office = { x: pier.x + pier.w - 90, y: pier.y + pier.h / 2 };
  let crane = null;
  let bestD = Infinity;
  for (const p of city.props || []) {
    if (p.type !== 'crane') continue;
    const d = (p.x - office.x) ** 2 + (p.y - office.y) ** 2;
    if (d < bestD) { bestD = d; crane = p; }
  }
  // The river mouth: where the Han ends in the sea. You can only get there by water, and it's
  // the only destination in the whole campaign that has no road (the map says so by
  // itself with a straight line, §5.30).
  const midY = (city.river.y0 + city.river.y1) / 2;
  const shore = city.coastAt ? city.coastAt(midY) : city.waterX;
  const foce = { x: Math.max(140, shore - 260), y: midY };
  M4._sites = { pier, office, crane, foce };
  return M4._sites;
}

/** The moored boat nearest the pier. It's been there since boot and doesn't leave (§5.10). */
function barcaVicina(game, near) {
  let best = null;
  let bestD = Infinity;
  for (const v of game.vehicles) {
    if (v.dead || !VEHICLE_TYPES[v.kind]?.marine) continue;
    const d = (v.x - near.x) ** 2 + (v.y - near.y) ** 2;
    if (d < bestD) { bestD = d; best = v; }
  }
  return best;
}

/**
 * The sheets. If you have them in hand there's nothing to do; if you lost them by dying, the
 * blip goes **on them** and the phase says so. All the phases from here to the end
 * start with this line, and it's why the carriable object
 * changes something: without it, dying with the evidence on you would cost nothing.
 */
function foglioPerso(ctx) {
  const held = ctx.game.carry.dropped;
  if (!held) return false;
  ctx.mark(held.x, held.y, { label: 'the papers' });
  ctx.say('They\'re where you fell: go back for them');
  return true;
}

/** Removes what the mission put in the street. */
function sgombera(game) {
  for (const p of M4._agguato || []) p.gone = true;
  M4._agguato = null;
  game.camera.releaseZoom();
  game.camera.setZoomTarget(1);
}

// --- the panels -------------------------------------------------------------------

/** A row of containers, in fake perspective: two tints and the shadows on the right. */
function containers(P, y0, rows, opts = {}) {
  const ctx = P.ctx;
  const { from = 0.02, to = 0.98, h = 0.09, gap = 0.012, seed = 4 } = opts;
  for (let r = 0; r < rows; r++) {
    const yy = py(P, y0 + r * (h + gap));
    const hh = P.h * h;
    for (let u = from; u < to; u += 0.115) {
      const s = hash(seed * 13 + r * 31 + u * 211);
      const w = P.w * (0.09 + s * 0.02);
      const col = ['#3a4a52', '#5a4038', '#41503f', '#4a4756'][Math.floor(s * 4) % 4];
      ctx.fillStyle = col;
      ctx.fillRect(px(P, u), yy, w, hh);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(px(P, u) + w - P.w * 0.012, yy, P.w * 0.012, hh);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(px(P, u), yy, w, P.h * 0.008);
    }
  }
}

/** A quay crane, seen from the side: two legs, a boom, a tie rod. */
function crane(P, x, baseY, s, color = '#2a333c') {
  const ctx = P.ctx;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.035);
  const top = baseY - s;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.28, baseY); ctx.lineTo(x - s * 0.1, top);
  ctx.moveTo(x + s * 0.28, baseY); ctx.lineTo(x + s * 0.06, top);
  ctx.moveTo(x - s * 0.2, baseY - s * 0.35); ctx.lineTo(x + s * 0.22, baseY - s * 0.35);
  ctx.stroke();
  // The boom, jutting out over the water: it's what makes it read as a crane and
  // not as a pylon.
  ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(x + s * 0.1, top);
  ctx.lineTo(x - s * 0.75, top + s * 0.08);
  ctx.stroke();
  ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.5, top + s * 0.05);
  ctx.lineTo(x - s * 0.5, top + s * 0.42);
  ctx.stroke();
}

export const APERTURA = [
  {
    // The port from above. Nobody inside: they're rows of iron and black water, and
    // they're there to say how big the place you're about to enter is.
    id: 'm4-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0b1219', '#050709', 0.5);
      // The water, at the top: the port is seen from land towards the open sea.
      ctx.fillStyle = '#070c12';
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.3);
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(120,150,180,${0.04 + hash(i * 3.3) * 0.07})`;
        ctx.fillRect(px(P, hash(i * 1.7)), py(P, 0.06 + hash(i * 5.9) * 0.22), P.w * 0.06, 1.5);
      }
      ctx.fillStyle = '#131a20';
      ctx.fillRect(P.x, py(P, 0.3), P.w, P.h * 0.7);
      containers(P, 0.42, 5, { seed: 4 });
      // The cranes are **lighter** than the yard, not darker: at night a
      // dark pylon on a dark background isn't a silhouette, it's nothing.
      crane(P, px(P, 0.2), py(P, 0.42), P.h * 0.36, '#5a6975');
      crane(P, px(P, 0.55), py(P, 0.4), P.h * 0.32, '#4e5c68');
      crane(P, px(P, 0.86), py(P, 0.44), P.h * 0.3, '#596773');
      // Two yard floodlights: the only light, and cold.
      glow(P, px(P, 0.32), py(P, 0.5), P.h * 0.3, '#c8d8ea', 0.14);
      glow(P, px(P, 0.72), py(P, 0.62), P.h * 0.28, '#c8d8ea', 0.12);
      vignette(P, 0.6);
      narrator(P, '인천항, pier 7. 22:40.\nNobody works at the port at night, and the gates stay open.');
    },
  },
  {
    // The quay office. A lit window in the middle of the dark, and inside a
    // lone man: the panel is all in that rectangle of light.
    id: 'm4-2',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#070a0e');
      containers(P, 0.06, 2, { seed: 9, h: 0.11 });
      // The shed, and the window. At the first test the room was a postage stamp
      // and the man inside a pixel: if the subject is “a lit room with
      // someone inside”, the room must take half the panel.
      ctx.fillStyle = '#151b22';
      ctx.fillRect(px(P, 0.08), py(P, 0.26), P.w * 0.84, P.h * 0.62);
      glow(P, px(P, 0.5), py(P, 0.5), P.h * 0.7, '#cfe8dd', 0.26);
      ctx.fillStyle = '#2b3a36';
      ctx.fillRect(px(P, 0.2), py(P, 0.32), P.w * 0.6, P.h * 0.46);
      ctx.fillStyle = 'rgba(214,240,228,0.75)';
      ctx.fillRect(px(P, 0.215), py(P, 0.335), P.w * 0.57, P.h * 0.43);
      // The window mullion: without it, the glass is a light wall.
      ctx.fillStyle = 'rgba(30,44,40,0.8)';
      ctx.fillRect(px(P, 0.495), py(P, 0.335), P.w * 0.012, P.h * 0.43);
      // Him, from behind, inside the window, and the table in front.
      figure(P, 'sejung', px(P, 0.4), py(P, 0.72), unitScale(P, 0.42, 34), 'back', { crop: 34 });
      ctx.fillStyle = '#7a6a52';
      ctx.fillRect(px(P, 0.26), py(P, 0.7), P.w * 0.42, P.h * 0.045);
      ctx.fillStyle = PAPER;
      ctx.fillRect(px(P, 0.44), py(P, 0.682), P.w * 0.13, P.h * 0.032);
      // The hanging neon lamp: two light lines at the top of the room.
      ctx.fillStyle = 'rgba(240,255,246,0.85)';
      ctx.fillRect(px(P, 0.33), py(P, 0.36), P.w * 0.34, P.h * 0.014);
      ctx.fillStyle = '#0a0d11';
      ctx.fillRect(P.x, py(P, 0.86), P.w, P.h * 0.14);
      vignette(P, 0.62);
      narrator(P, '오세중 · Oh Se-jung, medical examiner.\nHe signed Tuesday\'s autopsy. The port is not where he works.');
    },
  },
  {
    // The two sheets on the table. It's the panel the player must remember ten
    // minutes later, when they have them in hand: so they're large, straight and different
    // from each other — one is a stamped form, the other a grid of times.
    id: 'm4-3',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#12161c');
      glow(P, px(P, 0.5), py(P, 0.4), P.h * 0.8, '#cfe8dd', 0.16);
      ctx.fillStyle = '#5c4c38';
      ctx.fillRect(P.x, py(P, 0.12), P.w, P.h * 0.88);
      // The medical report: a form with the red band and the stamp.
      ctx.save();
      ctx.translate(px(P, 0.29), py(P, 0.52));
      ctx.rotate(-0.06);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-P.w * 0.19 + 5, -P.h * 0.28 + 6, P.w * 0.38, P.h * 0.56);
      ctx.fillStyle = '#e9e3d4';
      ctx.fillRect(-P.w * 0.19, -P.h * 0.28, P.w * 0.38, P.h * 0.56);
      ctx.fillStyle = BLOOD;
      ctx.fillRect(-P.w * 0.19, -P.h * 0.28, P.w * 0.38, P.h * 0.03);
      ctx.fillStyle = 'rgba(40,38,34,0.55)';
      for (let i = 0; i < 9; i++) ctx.fillRect(-P.w * 0.16, -P.h * 0.19 + i * P.h * 0.055, P.w * (i % 3 ? 0.3 : 0.2), P.h * 0.014);
      ctx.strokeStyle = 'rgba(150,40,50,0.8)';
      ctx.lineWidth = Math.max(2, P.h * 0.007);
      ctx.beginPath();
      ctx.arc(P.w * 0.1, P.h * 0.19, P.h * 0.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `700 ${Math.round(P.h * 0.04)}px ui-monospace, monospace`;
      ctx.fillStyle = '#2a2723';
      ctx.textAlign = 'center';
      ctx.fillText('부검', P.w * 0.1, P.h * 0.2);
      ctx.textAlign = 'left';
      ctx.restore();
      // The crane log: lines and times, no stamps. Two sheets that
      // look alike are a single sheet, and this scene counts two.
      ctx.save();
      ctx.translate(px(P, 0.71), py(P, 0.5));
      ctx.rotate(0.05);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-P.w * 0.17 + 5, -P.h * 0.26 + 6, P.w * 0.34, P.h * 0.52);
      ctx.fillStyle = '#d8dcd6';
      ctx.fillRect(-P.w * 0.17, -P.h * 0.26, P.w * 0.34, P.h * 0.52);
      ctx.strokeStyle = 'rgba(60,70,80,0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        ctx.beginPath();
        ctx.moveTo(-P.w * 0.15, -P.h * 0.2 + i * P.h * 0.06);
        ctx.lineTo(P.w * 0.15, -P.h * 0.2 + i * P.h * 0.06);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-P.w * 0.02, -P.h * 0.24);
      ctx.lineTo(-P.w * 0.02, P.h * 0.24);
      ctx.stroke();
      ctx.font = `600 ${Math.round(P.h * 0.036)}px ui-monospace, monospace`;
      ctx.fillStyle = '#33383f';
      for (let i = 0; i < 7; i++) {
        ctx.fillText(`0${i + 1}:${i % 2 ? '40' : '10'}`, -P.w * 0.13, -P.h * 0.16 + i * P.h * 0.06);
        ctx.fillText(i === 3 ? '—' : `7-${12 + i * 4}`, P.w * 0.02, -P.h * 0.16 + i * P.h * 0.06);
      }
      ctx.restore();
      vignette(P, 0.55);
      narrator(P, 'Two sheets on the table. One is the autopsy report.\nThe other is the crane\'s movement log: what it moved, and when.');
    },
  },
  {
    // Oh speaks without turning round, and stays with his back to us for the whole panel: he doesn't
    // look in the face of the man he's handing the evidence that will kill him.
    id: 'm4-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#161d21', '#080b0e', 0.5);
      glow(P, px(P, 0.62), py(P, 0.24), P.h * 0.7, '#cfe8dd', 0.22);
      block(P, px(P, 0.0), py(P, 0.02), P.w * 0.18, P.h * 0.52, '#101519');
      // From behind and **high up**: the three lines take the bottom third of the
      // panel, and a full figure down there is a figure that isn't there.
      // With a short `crop` the nape stays a round shape and looks like a vase: the
      // shoulders are what make it read as a person seen from behind.
      figure(P, 'sejung', px(P, 0.72), py(P, 0.47), unitScale(P, 0.46, 34), 'back', { crop: 34 });
      // The sheet turning towards us: it's the scene's only gesture, so it's on
      // the other side of the panel and in full light.
      ctx.save();
      ctx.translate(px(P, 0.32), py(P, 0.28));
      ctx.rotate(0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-P.w * 0.1 + 4, -P.h * 0.14 + 5, P.w * 0.2, P.h * 0.28);
      ctx.fillStyle = '#e9e3d4';
      ctx.fillRect(-P.w * 0.1, -P.h * 0.14, P.w * 0.2, P.h * 0.28);
      ctx.fillStyle = 'rgba(40,38,34,0.5)';
      for (let i = 0; i < 5; i++) ctx.fillRect(-P.w * 0.08, -P.h * 0.1 + i * P.h * 0.05, P.w * (i === 2 ? 0.1 : 0.16), P.h * 0.012);
      ctx.restore();
      vignette(P, 0.5);
      speech(P, [
        { who: 'Oh', text: '“The container on pier 7 was never moved that night. The crane log says so. Not me.”' },
        { who: 'Jae-min', text: '“The report says a container crushed him.”' },
        { who: 'Oh', text: '“The report says what they made me write. That man drowned.” (turns the sheet towards him) “And he was one metre seventy-one.”' },
      ]);
    },
  },
];

export const CHIUSURA = [
  {
    // Dawn, and the silence afterwards. After twenty minutes of shooting and patrol boats
    // this panel **must have nothing in it**: that's half its job.
    id: 'm4-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#f0b07a', '#5d6d86', 0.42);
      // The low sun, behind the haze: a faint disc, not a ball.
      glow(P, px(P, 0.72), py(P, 0.34), P.h * 0.5, '#ffd7a0', 0.34);
      ctx.fillStyle = 'rgba(255,214,160,0.5)';
      ctx.beginPath();
      ctx.arc(px(P, 0.72), py(P, 0.34), P.h * 0.075, 0, Math.PI * 2);
      ctx.fill();
      // The distant shore: a single line, low.
      ctx.fillStyle = 'rgba(40,52,66,0.75)';
      ctx.fillRect(P.x, py(P, 0.46), P.w, P.h * 0.03);
      ctx.fillStyle = '#4c5f74';
      ctx.fillRect(P.x, py(P, 0.49), P.w, P.h * 0.51);
      // The water: horizontal lines widening towards the bottom.
      for (let i = 0; i < 30; i++) {
        const v = 0.5 + hash(i * 4.1) * 0.48;
        ctx.fillStyle = `rgba(255,205,160,${0.05 + hash(i * 2.7) * 0.16})`;
        ctx.fillRect(px(P, hash(i * 7.3) * 0.9), py(P, v), P.w * (0.04 + hash(i * 3.1) * 0.12), 2);
      }
      // The boat, still, small and edge-on: if it's large it becomes an escape, and the
      // escape is over.
      ctx.fillStyle = '#20262e';
      ctx.beginPath();
      ctx.moveTo(px(P, 0.28), py(P, 0.72));
      ctx.lineTo(px(P, 0.52), py(P, 0.7));
      ctx.lineTo(px(P, 0.5), py(P, 0.77));
      ctx.lineTo(px(P, 0.3), py(P, 0.78));
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#39434f';
      ctx.fillRect(px(P, 0.42), py(P, 0.665), P.w * 0.05, P.h * 0.04);
      vignette(P, 0.35);
      narrator(P, '05:12, the mouth of the Han. The engine has been off for an hour.\nThe water slaps under the bow every two seconds.');
    },
  },
  {
    // The circled line. The panel has **one** job: make `171` readable. So
    // the number is large, the circle doesn't go over it, and there's nothing else.
    id: 'm4-6',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#2a3138');
      // The bottom of the boat: wet planks.
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = i % 2 ? '#333c45' : '#2c343c';
        ctx.fillRect(P.x, py(P, i * 0.145), P.w, P.h * 0.145);
      }
      wetFloor(P, P.y, ['#8fb6e8'], { alpha: 0.16 });
      ctx.save();
      ctx.translate(px(P, 0.5), py(P, 0.5));
      ctx.rotate(-0.03);
      const w = P.w * 0.74;
      const h = P.h * 0.72;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 7, w, h);
      // Wet: the paper is darker at the edges and transparent at the corners.
      ctx.fillStyle = '#d9d3c2';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(90,100,110,0.22)';
      ctx.fillRect(-w / 2, -h / 2, w, h * 0.18);
      ctx.fillRect(-w / 2, h / 2 - h * 0.14, w, h * 0.14);
      ctx.fillStyle = BLOOD;
      ctx.fillRect(-w / 2, -h / 2, w, Math.max(2, h * 0.02));
      ctx.fillStyle = 'rgba(40,38,34,0.4)';
      for (let i = 0; i < 4; i++) ctx.fillRect(-w * 0.42, -h * 0.34 + i * h * 0.1, w * (i % 2 ? 0.62 : 0.44), h * 0.02);
      // The line that counts.
      ctx.font = `800 ${Math.round(P.h * 0.11)}px ui-monospace, monospace`;
      ctx.fillStyle = '#1d1c19';
      ctx.textAlign = 'center';
      ctx.fillText('신장  171 cm', 0, h * 0.08);
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(170,45,55,0.9)';
      ctx.lineWidth = Math.max(2, P.h * 0.008);
      for (const r of [1, 0.94]) {
        ctx.beginPath();
        ctx.ellipse(0, h * 0.04, w * 0.3 * r, h * 0.11 * r, 0.02, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(40,38,34,0.4)';
      for (let i = 0; i < 3; i++) ctx.fillRect(-w * 0.42, h * 0.24 + i * h * 0.1, w * (i ? 0.5 : 0.66), h * 0.02);
      ctx.restore();
      vignette(P, 0.45);
      narrator(P, '신장 171 cm — height, one metre seventy-one.\nOn Seo Dong-hyeok\'s driving licence: one metre eighty-three.');
    },
  },
  {
    // The two prints, side by side. **There's no arrow and no circle**: the
    // difference lies between the two faces and the player must find it.
    //
    // The funeral print is the cutscene's (§5.28), drawn the way
    // the grid is drawn; the old photograph is the same one **mirrored**. The
    // text says what is seen on screen, and not the other way round: whoever touches
    // this panel should check panel 11 of the opening before turning a
    // `flip`, or the clue contradicts itself.
    id: 'm4-7',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#1a2028', '#0c1014', 0.5);
      const foto = (u, flip, label) => {
        const w = P.w * 0.34;
        const h = P.h * 0.62;
        const x = px(P, u) - w / 2;
        const y = py(P, 0.2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(x + 5, y + 6, w, h);
        ctx.fillStyle = '#ded7c6';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#4a5462';
        ctx.fillRect(x + w * 0.06, y + h * 0.05, w * 0.88, h * 0.76);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x + w * 0.06, y + h * 0.05, w * 0.88, h * 0.76);
        ctx.clip();
        head(P, 'donghyeok', x + w * 0.5, y + h * 0.1, Math.max(1, Math.floor((h * 0.72) / 24)), { flip });
        ctx.restore();
        ctx.font = `600 ${Math.round(P.h * 0.036)}px ui-monospace, monospace`;
        ctx.fillStyle = '#2b2a26';
        ctx.textAlign = 'center';
        ctx.fillText(label, x + w / 2, y + h * 0.93);
        ctx.textAlign = 'left';
      };
      foto(0.28, false, '11. 8.');
      foto(0.72, true, '3. 12. — 12년 전');
      vignette(P, 0.5);
      narrator(P, 'In the funeral portrait the scar is on the right. In this photo it\'s on the left.\nThe funeral print is mirrored, and making one like that costs a thousand won.');
    },
  },
  {
    // Kkachi, on the dial of the boat's radio. The question and the answer:
    // two lines and no more, because the lines box grows with the text
    // and with five voices **it spills out of the panel** — it happened at the first test, and the
    // first line ended up over the top edge.
    id: 'm4-8',
    draw(P) {
      flat(P, '#080b10');
      glow(P, px(P, 0.5), py(P, 0.3), P.h * 0.5, AMBER, 0.14);
      dial(P, px(P, 0.16), py(P, 0.14), P.w * 0.68, P.h * 0.26, {
        from: 90, to: 93, mark: 91.45, label: '91.45',
      });
      speech(P, [
        { who: 'Jae-min', text: '“Who\'s in the coffin.”' },
        { who: '91.45', kkachi: true, text: '“Someone who went into the water on 12 March and came out on the 14th. Five months in a morgue drawer, and nobody looking for him.”' },
      ]);
    },
  },
  {
    // The hiss. **An almost empty panel, and it must be kept**: without a voice Kkachi's
    // silence must be drawn or it isn't heard (decision 1 of `08-domande-aperte.md`),
    // and these three seconds are half the character. The dial is lower
    // and dimmer than in the previous panel: it's the same radio, three seconds later.
    id: 'm4-8b',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#06080c');
      glow(P, px(P, 0.5), py(P, 0.34), P.h * 0.42, AMBER, 0.08);
      dial(P, px(P, 0.22), py(P, 0.2), P.w * 0.56, P.h * 0.22, {
        from: 90, to: 93, mark: 91.45, label: '91.45',
      });
      // The hiss, drawn: a band of dots that says nothing.
      for (let i = 0; i < 220; i++) {
        ctx.fillStyle = `rgba(226,236,248,${hash(i * 3.1) * 0.14})`;
        ctx.fillRect(px(P, 0.22 + hash(i * 1.7) * 0.56), py(P, 0.46 + hash(i * 5.3) * 0.06), 2, 2);
      }
      speech(P, [
        { who: 'Jae-min', text: '“And where is my father?”' },
        { who: '91.45', kkachi: true, text: '(static, three seconds) “I didn\'t say anything wrong, so that\'s not the question.”' },
        { text: 'Word for word, the same line as the first night in the car.', note: true },
      ]);
    },
  },
  {
    // The act's last panel: the pier by day, empty, with the seal
    // nailed onto the container. The date is the same as on the Hongdae manifest, and
    // nobody says so: it's written twice in two different places.
    id: 'm4-9',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#b9c4d2', '#8b95a2', 0.5);
      ctx.fillStyle = '#7d8794';
      ctx.fillRect(P.x, py(P, 0.36), P.w, P.h * 0.64);
      containers(P, 0.12, 2, { seed: 21, h: 0.12 });
      crane(P, px(P, 0.84), py(P, 0.4), P.h * 0.3, '#7a848f');
      // The container in the foreground: large, and with the white paper on it.
      ctx.fillStyle = '#4a5a52';
      ctx.fillRect(px(P, 0.1), py(P, 0.42), P.w * 0.62, P.h * 0.42);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let i = 0; i < 12; i++) ctx.fillRect(px(P, 0.12 + i * 0.05), py(P, 0.42), P.w * 0.012, P.h * 0.42);
      poster(P, px(P, 0.24), py(P, 0.5), P.w * 0.2, P.h * 0.26, [
        { text: '감정 중' }, { text: '한성개발' }, { text: '9. 21.' },
      ], { tilt: 0.02 });
      sign(P, '7번 부두', px(P, 0.8), py(P, 0.9), { size: P.h * 0.07, color: '#3a4148', glowR: 0 });
      vignette(P, 0.3);
      narrator(P, 'Appraisal in progress. Demolition scheduled: 21 September.\nThe same date as the poster in Hongdae.');
    },
  },
];

// --- the mission --------------------------------------------------------------------

export const M4 = {
  id: 'm4',
  title: 'Pier 7',
  hangul: '7번 부두',
  act: 1,

  prepare(game) {
    const s = sites(game);
    if (!s.office) return;
    // Oh Se-jung is at the quay office, in the street and not inside a building:
    // at the port there are no shopfronts, and his room is a panel. Like all
    // actors, if he dies he doesn't come back — and that's what happens halfway through the mission.
    game.actors.define('sejung', {
      x: s.office.x, y: s.office.y,
      kind: 'civil', name: 'Oh Se-jung', hangul: '오세중',
      angle: -Math.PI / 2,
    });
  },

  phases: [
    {
      // Chun-sik calls and asks him **not** to go. The player goes: it's the only
      // mission in the act that starts with someone trying to stop him.
      id: 'chiamata',
      hint: 'Chun-sik on the phone',
      enter(ctx) {
        ctx.unmark();
        ctx.talk([
          { who: 'Chun-sik', text: '“You\'re not going to the port.”' },
          { who: 'Jae-min', text: '“I didn\'t tell you about the port.”' },
          { who: 'Chun-sik', text: '(pause) “You\'re still not going to the port.”', note: 'He didn\'t ask which pier.' },
        ], () => ctx.next());
      },
    },

    {
      id: 'porto',
      hint: 'Pier 7, at the 인천 port — after half past ten',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.office) { ctx.next(); return; }
        ctx.mark(s.office.x, s.office.y, { label: '7번 부두' });
        // The time is the script's, and as in M3 it's an appointment: whoever arrives by
        // day waits there for dark instead of watching the clock turn.
        ctx.point({
          id: 'notte',
          key: 'F',
          onFoot: false,
          text: 'wait for nightfall',
          reach: 260,
          x: s.office.x, y: s.office.y,
          run: (c) => { c.waitUntil(APPUNTAMENTO); },
        });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !s.office) return;
        if (Math.hypot(pl.x - s.office.x, pl.y - s.office.y) < 130) ctx.next();
      },
    },

    panelPhase('m4-apertura', APERTURA),

    {
      // The two sheets. From here on the player has something in hand they can
      // lose, and it's the first time in the whole campaign.
      id: 'registro',
      hint: 'Take the report and the log',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (!s.office) { ctx.next(); return; }
        const p = game.actors.get('sejung');
        ctx.mark(s.office.x, s.office.y, { label: '7번 부두' });
        ctx.point({
          id: 'fogli',
          key: 'E',
          text: 'take the two sheets',
          reach: 70,
          x: p ? p.x : s.office.x,
          y: p ? p.y + 20 : s.office.y,
          run: (c) => {
            c.talk([
              { who: 'Oh', text: '“Take both of them. One alone is worthless: the crime is the difference between the two.”' },
              { who: 'Jae-min', text: '“And you?”' },
              { who: 'Oh', text: '“I signed. That isn\'t the same as knowing.”' },
            ], () => {
              c.game.carry.take(c.game, FOGLI);
              c.next();
            });
          },
        });
      },
    },

    {
      // The ambush. Six men among the containers, coming from both ends: it isn't
      // a hand-written scene, they're ordinary hostile pedestrians — so melee,
      // rays, cover and shockwave find them without knowing anything about M4.
      id: 'sparatoria',
      hint: 'Six headlights have come on outside',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.t = 0;
        ctx.state.caduto = ctx.state.caduto || 0;
        // **Before anything else**, and even when the phase re-enters only to
        // let you pick up the sheets again: whoever was left standing from the previous attempt
        // leaves. Six new and six old would be twelve — and above all, while
        // you were in the ward streaming took the old ones away (`gone`), so
        // keeping them meant a shoot-out that ends by itself in the frame in which
        // you pick up the sheets, without you firing a shot.
        sgombera(game);
        if (foglioPerso(ctx)) return;
        if (!s.office) { ctx.next(); return; }
        ctx.mark(s.office.x, s.office.y, { label: '7번 부두' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (game.carry.dropped || !s.office) return;
        const pl = game.player;
        const lontano = game.indoors || Math.hypot(pl.x - s.office.x, pl.y - s.office.y) > 900;
        // **The ambush spawns when you're there.** Spawning in `enter` meant that
        // dying sent six men to guard an empty yard: streaming
        // took them away while you were in the ward (`gone`), and on your return the phase
        // closed by itself because nobody was left to beat.
        if (!M4._agguato) {
          if (lontano) return;
          const out = [];
          for (let i = 0; i < AGGUATO; i++) {
            const a = (i / AGGUATO) * Math.PI * 2 + 0.4;
            const r = 240 + (i % 3) * 90;
            const p = createPed('gangster', s.office.x + Math.cos(a) * r, s.office.y + Math.sin(a) * r, game.actors.rng);
            p.armed = true;
            p.hostile = true;
            p.state = 'hostile';
            game.peds.push(p);
            out.push(p);
          }
          M4._agguato = out;
          game.pedGrid.rebuild(game.peds);
          game.audio?.ui('deny');
          ctx.toast('Six headlights come on at the far end of the yard', 3.6);
          return;
        }
        // Far from the pier the scene pauses instead of resolving itself.
        if (lontano) return;
        ctx.state.t += dt;
        const vivi = (M4._agguato || []).filter((p) => !p.dead && !p.gone);
        // Oh Se-jung falls halfway through the scene, and **the game doesn't make a panel**: a
        // toast and the thud. He doesn't die saying the last useful sentence — he's already
        // said it, and that's what makes his death what it is.
        if (!ctx.state.caduto && ctx.state.t > CADE) {
          ctx.state.caduto = 1;
          game.actors.die('sejung', game, 0.2, 0.6);
          ctx.toast('A thud between two containers, behind you. Then nothing.', 4);
        }
        if (vivi.length > 1 && ctx.state.t < 150) return;
        ctx.next();
      },
    },

    {
      // The crane. You don't climb it — there's no walkable height — but what
      // the script wanted from up there is *seeing how big the place is*, and that
      // the camera can do: it widens to the minimum allowed for seven seconds.
      id: 'gru',
      hint: 'The crane at the end of the pier: from up there you can see the way out',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.zoom = 0;
        if (foglioPerso(ctx)) return;
        const at = s.crane || s.office;
        if (!at) { ctx.next(); return; }
        ctx.mark(at.x, at.y, { label: '기중기' });
        ctx.point({
          id: 'gru',
          key: 'E',
          text: 'climb the crane',
          reach: 80,
          x: at.x, y: at.y,
          run: (c) => {
            c.talk([
              { text: 'The service ladder climbs fifteen metres and ends at a glass cab with a broken window.' },
              { text: 'From up here the port ends where the sea begins, and the sea doesn\'t end.', note: 'The way out is down there: the head of the pier, and a boat at its mooring.' },
            ], () => {
              c.game.camera.holdZoom(ZOOM_GRU, ZOOM_T + 1);
              c.state.zoom = ZOOM_T;
            });
          },
        });
      },
      tick(dt, ctx) {
        if (ctx.game.carry.dropped) return;
        if (!ctx.state.zoom) return;
        ctx.state.zoom -= dt;
        if (ctx.state.zoom > 0) return;
        ctx.game.camera.releaseZoom();
        ctx.game.camera.setZoomTarget(1);
        ctx.next();
      },
      leave(ctx) { ctx.game.camera.releaseZoom(); ctx.game.camera.setZoomTarget(1); },
    },

    {
      // The escape by boat. The three stars aren't a punishment: they're what
      // puts the patrol boats in the water and the helicopter in the air (§5.5), that is the
      // scene. From three stars up you don't get cuffed, and it's deliberate.
      id: 'barca',
      hint: 'Take the boat down to the mouth of the Han',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (foglioPerso(ctx)) return;
        if (!s.foce) { ctx.next(); return; }
        if (game.wanted.level < 3) game.wanted.add(Math.max(0, 56 - game.wanted.heat), game);
        const b = barcaVicina(game, s.pier ? { x: s.pier.x, y: s.pier.y + s.pier.h / 2 } : s.office);
        M4._barca = b;
        if (b && game.player.onFoot) ctx.mark(b.x, b.y, { label: '배' });
        else ctx.mark(s.foce.x, s.foce.y, { label: '한강 하구' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (game.carry.dropped || !s.foce) return;
        const pl = game.player;
        const marine = !pl.onFoot && VEHICLE_TYPES[pl.vehicle?.kind]?.marine;
        // The blip follows what's missing: first the boat, then the river mouth.
        if (marine) ctx.mark(s.foce.x, s.foce.y, { label: '한강 하구' });
        else if (M4._barca && !M4._barca.dead) ctx.mark(M4._barca.x, M4._barca.y, { label: '배' });
        if (!marine) return;
        if (Math.hypot(pl.x - s.foce.x, pl.y - s.foce.y) > 320) return;
        // Arrived: the engine switches off and the stars drop. It isn't an amnesty —
        // it's the dawn of the next panel, and with four patrol boats on you that
        // board can't be watched.
        game.wanted.reset();
        game.police.standDown(game, true);
        ctx.next();
      },
    },

    panelPhase('m4-chiusura', CHIUSURA),
  ],

  /**
   * End of the act, almost: **the sheets stay in hand**. R1 starts with Jae-min
   * standing in front of Chun-sik, who doesn't put them down, and it would be a line without an
   * object if they were thrown away here.
   */
  finish(game) {
    sgombera(game);
    game.missions.setFlag('bara');
    game.hud.toast('7번 부두 — complete', 3.2);
  },
};
