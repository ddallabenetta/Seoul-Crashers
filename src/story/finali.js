// The choice, the three endings, the scene after the credits — stage H.
//
// The script is `docs/storia/06-finali-ed-epilogo.md`, and it's in charge. This file holds the panels and the
// order things happen in; the credits are `ui/credits.js`, the choice's keys are `ui/cutscene.js`.
//
// The order, once the three things are on Ryu's desk (M12's `scelta` phase):
//
//   choice → the ending's panels → the credits over the living city → “2세대” → the black panel → the street.
//
// Choices the script doesn't state, to be declared:
//
//   · **the ending is a story flag**, `finale-A` / `finale-B` / `finale-C`, in the save like every other;
//   · **afterwards you're back in the street** (decided with the user): Hongdae, the morning after, on foot,
//     stars at zero. The city is the same city — the endings are told, not built into the map;
//   · **ending C's three conditions are the ones the game already counts**: Kkachi's calls heard in full
//     (`kkachi.heard`, §5.32), the right question to Jo after M6 (`accendino`, `story/visite.js`) and
//     Dulchae never killed (`dulchaeUcciso`, §5.46). None of them is ever shown;
//   · **the voices stay written**, as everywhere else in the game: the count in the last panel is text on black.
import { sites as sitiM2 } from './m2.js';
import { autosave } from '../core/save.js';
import {
  CYAN, AMBER, PINK, BLOOD, PAPER,
  px, py, flat, wash, vignette, glow, hexA, hash,
  block, sign, rain, dial, narrator, speech, slate,
} from '../render/panelkit.js';
import { figure, crowd, unitScale } from '../render/pixelkit.js';

/** Twenty of the twenty-four. The script's number, and the only threshold in the hidden ending. */
export const CHIAMATE_C = 20;
/** One real minute: who doesn't choose, forgets — and forgetting is 태워. */
export const ATTESA = 60;

/** Ending C's three conditions, all together. Nothing in the game ever says what they are. */
export function condizioniC(game) {
  const M = game.missions;
  return (game.kkachi?.heard || 0) >= CHIAMATE_C && M.flag('accendino') && !M.flag('dulchaeUcciso');
}

/** The ending already reached, or `null`. */
export function finaleDi(game) {
  const M = game.missions;
  return ['A', 'B', 'C'].find((k) => M.flag(`finale-${k}`)) || null;
}

// --- drawing helpers ---------------------------------------------------------------------------------

function grain(P, amount = 0.05) {
  const ctx = P.ctx;
  for (let i = 0; i < 120; i++) {
    const k = hash(i * 5.7 + Math.floor(P.t * 12) * 0.37);
    ctx.fillStyle = `rgba(180,196,220,${k * amount})`;
    ctx.fillRect(px(P, hash(i * 3.1 + Math.floor(P.t * 12))), py(P, k), 2, 2);
  }
}

/**
 * A half-length figure for a panel that talks: it ends above the lines box (`base`), as `bust` in the
 * opening does — centred on the board, faces end up behind the text.
 */
function bust(P, id, u, opts = {}) {
  const { pose = 'stand', crop = 32, frac = 0.44, base = 0.56, ...rest } = opts;
  figure(P, id, px(P, u), py(P, base), unitScale(P, frac, crop), pose, { crop, ...rest });
}

/**
 * Dulchae from behind **without the bomber jacket**: he left it folded on a barrier in M12, and ending C
 * needs him alive, so he is always the man who did. The cast has one back view and it wears the jacket,
 * so the figure is drawn on its own layer and everything below the collar is painted over with the white
 * office shirt that was underneath, keeping the outline and a little of the shading.
 */
let camicia = null;
function inCamicia(P, cx, groundY, k, crop = 50) {
  const W = Math.ceil(P.ctx.canvas.width);
  const H = Math.ceil(P.ctx.canvas.height);
  if (!camicia || camicia.width !== W || camicia.height !== H) {
    camicia = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  }
  const c = camicia.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, W, H);
  c.setTransform(P.ctx.getTransform());
  const r = figure({ ...P, ctx: c }, 'dulchae', cx, groundY, k, 'back', { crop });
  const top = r ? r.y : groundY - crop * k;
  const collar = top + (groundY - top) * (crop === 50 ? 0.145 : 0.23);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = 'rgba(228,231,236,0.97)';
  c.fillRect(P.x, collar, P.w, groundY - collar + P.h);
  c.globalCompositeOperation = 'source-over';
  P.ctx.save();
  P.ctx.setTransform(1, 0, 0, 1, 0, 0);
  P.ctx.drawImage(camicia, 0, 0);
  P.ctx.restore();
}

/** The twentieth floor at night: the window wall with the storm, the city far below. */
function ufficio(P, lampo = true) {
  const ctx = P.ctx;
  wash(P, '#0c0f16', '#05060a', 1);
  // The glass wall, three panes, with the lit city at the bottom.
  for (let i = 0; i < 3; i++) {
    const x = px(P, 0.08 + i * 0.29);
    ctx.fillStyle = '#0a1220';
    ctx.fillRect(x, py(P, 0.06), P.w * 0.27, P.h * 0.5);
    for (let j = 0; j < 18; j++) {
      ctx.fillStyle = hexA(AMBER, 0.2 + hash(i * 31 + j) * 0.4);
      ctx.fillRect(x + hash(i * 7 + j * 3.3) * P.w * 0.26, py(P, 0.44 + hash(j * 1.9 + i) * 0.1), 2, 2);
    }
  }
  if (lampo && Math.sin(P.t * 1.7) > 0.985) {
    ctx.fillStyle = 'rgba(200,215,255,0.18)';
    ctx.fillRect(P.x, P.y, P.w, P.h * 0.56);
  }
  rain(P, 0.5, { angle: 0.2 });
  ctx.fillStyle = '#0d1016';
  ctx.fillRect(P.x, py(P, 0.56), P.w, P.h * 0.44);
}

/** The desk, from the front: dark wood and its edge. */
function scrivania(P, top = 0.66) {
  const ctx = P.ctx;
  ctx.fillStyle = '#2a1d16';
  ctx.fillRect(px(P, 0.08), py(P, top), P.w * 0.84, P.h * (1 - top));
  ctx.fillStyle = '#3c2a1f';
  ctx.fillRect(px(P, 0.08), py(P, top), P.w * 0.84, P.h * 0.02);
}

/** The ledger: two stacks of nine objects' worth of paper, tied with string. */
function registro(P, x, y, s) {
  const ctx = P.ctx;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#d9d0bd' : '#c9bfa8';
    ctx.fillRect(x - s * 0.5 + hash(i) * s * 0.04, y - i * s * 0.06, s, s * 0.055);
  }
  ctx.fillStyle = '#8a3a2a';
  ctx.fillRect(x - s * 0.03, y - s * 0.36, s * 0.06, s * 0.4);
}

/** Ha-eun's file: binders on their spines. */
function fascicolo(P, x, y, s, n = 5) {
  const ctx = P.ctx;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = ['#36506e', '#2e4560', '#3d5a7a'][i % 3];
    ctx.fillRect(x + i * s * 0.2, y - s * 0.7, s * 0.18, s * 0.7);
    ctx.fillStyle = PAPER;
    ctx.fillRect(x + i * s * 0.2 + s * 0.04, y - s * 0.55, s * 0.1, s * 0.12);
  }
}

/** The Jeju calendar: a clipboard with its hundred and forty-four lines. */
function calendario(P, x, y, s) {
  const ctx = P.ctx;
  ctx.fillStyle = '#6b5236';
  ctx.fillRect(x, y - s, s * 0.75, s);
  ctx.fillStyle = '#eef0f2';
  ctx.fillRect(x + s * 0.05, y - s * 0.92, s * 0.65, s * 0.86);
  ctx.fillStyle = 'rgba(40,50,70,0.5)';
  for (let i = 0; i < 12; i++) ctx.fillRect(x + s * 0.1, y - s * 0.84 + i * s * 0.065, s * 0.5, 1);
  ctx.fillStyle = '#9aa1aa';
  ctx.fillRect(x + s * 0.28, y - s * 1.04, s * 0.2, s * 0.1);
}

/** Ryu, seated behind his desk: no portrait exists, so a dark shape with the glasses catching the light. */
function ryu(P, x, y, s, occhiali = true) {
  const ctx = P.ctx;
  ctx.fillStyle = '#111419';
  ctx.beginPath();
  ctx.ellipse(x, y - s * 0.62, s * 0.16, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - s * 0.34, y - s * 0.44, s * 0.68, s * 0.5);
  if (occhiali) {
    ctx.fillStyle = hexA(PAPER, 0.55);
    ctx.fillRect(x - s * 0.1, y - s * 0.66, s * 0.08, s * 0.025);
    ctx.fillRect(x + s * 0.02, y - s * 0.66, s * 0.08, s * 0.025);
  }
}

/** A Hongdae street by day: façades, the signs, the tarmac. `segni` 0..1 is how many signs are left. */
function hongdae(P, opts = {}) {
  const { alba = false, segni = 1, gru = false } = opts;
  const ctx = P.ctx;
  wash(P, alba ? '#4a3348' : '#8fa3b8', alba ? '#e0a27a' : '#d4dce3', 0.6);
  const facciate = [[0, 0.3, 0.2, '#5a5260'], [0.2, 0.36, 0.17, '#655b66'], [0.37, 0.26, 0.24, '#5d5664'],
    [0.61, 0.34, 0.18, '#6a6070'], [0.79, 0.28, 0.21, '#5f5867']];
  facciate.forEach(([x, top, w, c], i) => {
    block(P, px(P, x), py(P, top), P.w * w, P.h * (0.64 - top), c, { lit: alba ? 0.35 : 0.12, window: '#f5dca6', seed: 3 + i * 4 });
  });
  const nomi = ['노래방', '치킨', '카페', '전당포', 'PC방', '당구장'];
  nomi.forEach((n, i) => {
    if (hash(i * 4.1) > segni) return;
    sign(P, n, px(P, 0.09 + i * 0.165), py(P, 0.5 + (i % 2) * 0.05), { size: Math.round(P.h * 0.035), color: [PINK, AMBER, CYAN][i % 3], glowR: 0, box: true });
  });
  if (gru) {
    ctx.strokeStyle = '#d8a43a';
    ctx.lineWidth = Math.max(2, P.h * 0.008);
    for (const [x, h] of [[0.2, 0.62], [0.78, 0.7]]) {
      ctx.beginPath();
      ctx.moveTo(px(P, x), py(P, 0.64));
      ctx.lineTo(px(P, x), py(P, 0.64 - h * 0.85));
      ctx.lineTo(px(P, x + 0.18), py(P, 0.64 - h * 0.85));
      ctx.moveTo(px(P, x), py(P, 0.64 - h * 0.85));
      ctx.lineTo(px(P, x - 0.05), py(P, 0.64 - h * 0.85));
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#3a3d44';
  ctx.fillRect(P.x, py(P, 0.64), P.w, P.h * 0.36);
}

/** The 피시방 at night: the cabinet with the nine disks, a monitor, the desk fan. */
function pcbang(P, opts = {}) {
  const { vuoto = false } = opts;
  const ctx = P.ctx;
  wash(P, '#0d1220', '#05070c', 1);
  // The cabinet with nine disks.
  ctx.fillStyle = '#1a2030';
  ctx.fillRect(px(P, 0.06), py(P, 0.14), P.w * 0.22, P.h * 0.6);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#2e3a55' : '#34405c';
    ctx.fillRect(px(P, 0.08), py(P, 0.17 + i * 0.062), P.w * 0.18, P.h * 0.05);
    ctx.fillStyle = hexA(GREENISH, 0.6 + 0.4 * Math.sin(P.t * 4 + i));
    ctx.fillRect(px(P, 0.23), py(P, 0.19 + i * 0.062), P.w * 0.008, P.h * 0.012);
  }
  // A monitor on the desk.
  ctx.fillStyle = '#121725';
  ctx.fillRect(px(P, 0.44), py(P, 0.3), P.w * 0.24, P.h * 0.2);
  ctx.fillStyle = '#0a2030';
  ctx.fillRect(px(P, 0.45), py(P, 0.315), P.w * 0.22, P.h * 0.17);
  onda(P, px(P, 0.46), py(P, 0.4), P.w * 0.2, P.h * 0.05, vuoto ? 0.6 : 1);
  glow(P, px(P, 0.56), py(P, 0.4), P.h * 0.3, CYAN, 0.18);
  ctx.fillStyle = '#1a1f2a';
  ctx.fillRect(P.x, py(P, 0.58), P.w, P.h * 0.42);
  // The fan, turning.
  const fx = px(P, 0.82);
  const fy = py(P, 0.5);
  ctx.strokeStyle = '#59606e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(fx, fy, P.h * 0.07, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = P.t * 7 + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + Math.cos(a) * P.h * 0.06, fy + Math.sin(a) * P.h * 0.06);
    ctx.stroke();
  }
  ctx.fillRect(fx - 2, fy, 4, P.h * 0.1);
}
const GREENISH = '#5fe0a8';

/** A waveform moving: the archive talking, with or without anyone in the room. */
function onda(P, x, y, w, h, k = 1) {
  const ctx = P.ctx;
  ctx.strokeStyle = hexA(CYAN, 0.85);
  ctx.lineWidth = Math.max(1, P.h * 0.004);
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const u = i / 60;
    const a = Math.sin(u * 24 + P.t * 6) * Math.sin(u * 5 + P.t * 1.3) * k;
    if (i === 0) ctx.moveTo(x, y + a * h);
    else ctx.lineTo(x + u * w, y + a * h);
  }
  ctx.stroke();
}

/** The three options, on the right of the choice panel. Rectangles go to `P.targets` for clicks. */
function opzioni(P) {
  const ctx = P.ctx;
  const opts = P.options || [];
  const x = px(P, 0.6);
  const w = P.w * 0.34;
  const h = P.h * 0.12;
  const gap = P.h * 0.035;
  const top = py(P, 0.5) - (opts.length * (h + gap) - gap) / 2;
  opts.forEach((o, i) => {
    const y = top + i * (h + gap);
    const on = i === P.sel && P.lapsed < 0;
    ctx.fillStyle = on ? 'rgba(255,95,162,0.16)' : 'rgba(5,6,9,0.72)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = on ? hexA(PINK, 0.9) : 'rgba(226,236,248,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.fillStyle = hexA(PAPER, 0.4);
    ctx.font = `600 ${Math.round(h * 0.24)}px ui-monospace, monospace`;
    ctx.fillText(String(i + 1), x + w * 0.05, y + h * 0.62);
    ctx.fillStyle = on ? '#ffffff' : hexA(PAPER, 0.85);
    ctx.font = `800 ${Math.round(h * 0.46)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText(o.hangul, x + w * 0.16, y + h * 0.66);
    ctx.font = `500 ${Math.round(h * 0.24)}px system-ui, sans-serif`;
    ctx.fillStyle = hexA(PAPER, on ? 0.9 : 0.55);
    ctx.fillText(o.label, x + w * 0.5, y + h * 0.62, w * 0.46);
    if (P.targets) P.targets.push({ x, y, w, h });
  });
}

// --- the choice ----------------------------------------------------------------------------------------

/**
 * The choice panel. A function of the game because of one detail only: whoever went back to Jo after M6
 * has the engraved lighter on the desk instead of the plain one. Mechanically nothing changes.
 */
export function sceltaSeq(game) {
  const inciso = game.missions.flag('accendino');
  return [{
    id: 'h-scelta',
    bed: { sirenFar: 0.004 },
    choice: {
      timeout: ATTESA,
      fallback: 'A',
      lapse: 2.6,
      options: [
        { id: 'A', hangul: '태워', label: 'Burn' },
        { id: 'B', hangul: '틀어', label: 'Broadcast' },
        { id: 'C', hangul: '지워', label: 'Erase a single line', when: condizioniC },
      ],
    },
    draw(P) {
      const ctx = P.ctx;
      ufficio(P);
      scrivania(P, 0.62);
      registro(P, px(P, 0.18), py(P, 0.7), P.w * 0.12);
      fascicolo(P, px(P, 0.3), py(P, 0.7), P.w * 0.08, 4);
      calendario(P, px(P, 0.42), py(P, 0.72), P.w * 0.08);
      // The lighter, next to the ledger. Brass if it's the engraved one, plastic if not.
      ctx.fillStyle = inciso ? '#c9a24a' : '#b8382f';
      ctx.fillRect(px(P, 0.12), py(P, 0.75), P.w * 0.02, P.h * 0.05);
      if (inciso) {
        ctx.fillStyle = '#7a5f24';
        ctx.fillRect(px(P, 0.123), py(P, 0.77), P.w * 0.014, 1);
      }
      ryu(P, px(P, 0.3), py(P, 0.6), P.h * 0.4, P.lapsed >= 0);
      vignette(P, 0.4);
      opzioni(P);
      if (P.lapsed >= 0) {
        speech(P, [{ who: 'Ryu', text: '(puts his glasses back on) “As I thought.”' }]);
      }
    },
  }];
}

// --- ending A · 태워 --------------------------------------------------------------------------------

export const FINALE_A = [
  {
    // The papers catching fire in the bin. The orange light on the glass, and the storm outside.
    id: 'h-a1',
    hold: 3,
    draw(P) {
      const ctx = P.ctx;
      ufficio(P);
      const bx = px(P, 0.5);
      const by = py(P, 0.9);
      glow(P, bx, by - P.h * 0.2, P.h * 0.6, AMBER, 0.45 + 0.08 * Math.sin(P.t * 11));
      for (let i = 0; i < 14; i++) {
        const u = hash(i * 3.3);
        const hh = P.h * (0.12 + 0.14 * Math.abs(Math.sin(P.t * 5 + i)));
        ctx.fillStyle = hexA(i % 3 ? AMBER : '#ff6a2a', 0.7);
        ctx.beginPath();
        ctx.moveTo(bx - P.w * 0.07 + u * P.w * 0.14, by - P.h * 0.2);
        ctx.lineTo(bx - P.w * 0.07 + u * P.w * 0.14 + P.w * 0.01, by - P.h * 0.2 - hh);
        ctx.lineTo(bx - P.w * 0.07 + u * P.w * 0.14 + P.w * 0.02, by - P.h * 0.2);
        ctx.fill();
      }
      ctx.fillStyle = '#4a4f58';
      ctx.fillRect(bx - P.w * 0.08, by - P.h * 0.2, P.w * 0.16, P.h * 0.2);
      ctx.fillStyle = '#5c626c';
      ctx.fillRect(bx - P.w * 0.085, by - P.h * 0.21, P.w * 0.17, P.h * 0.02);
      vignette(P, 0.45);
    },
  },
  {
    // Ryu watching the fire and not putting it out. It's his thesis, carried out by someone else.
    id: 'h-a2',
    draw(P) {
      ufficio(P);
      scrivania(P, 0.62);
      glow(P, px(P, 0.78), py(P, 0.8), P.h * 0.5, AMBER, 0.4 + 0.08 * Math.sin(P.t * 11));
      ryu(P, px(P, 0.4), py(P, 0.62), P.h * 0.5);
      vignette(P, 0.4);
      speech(P, [{ who: 'Ryu', text: '“There. You\'ve only done my job, with more style.”' }]);
    },
  },
  {
    // Hongdae at dawn: the cranes are standing still.
    id: 'h-a3',
    draw(P) {
      hongdae(P, { alba: true, gru: true });
      vignette(P, 0.35);
      narrator(P, 'To demolish you have to know who owns it. Nobody knows any more: it will take years of lawsuits. The neighbourhood has bought more time. Again.');
    },
  },
  {
    // Jo on her chair in the middle of the street, asking what the new sign says.
    id: 'h-a4',
    draw(P) {
      const ctx = P.ctx;
      hongdae(P, { alba: true });
      ctx.fillStyle = '#e8e2d0';
      ctx.fillRect(px(P, 0.39), py(P, 0.1), P.w * 0.22, P.h * 0.09);
      ctx.fillStyle = BLOOD;
      ctx.font = `800 ${Math.round(P.h * 0.05)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('공사 중지', px(P, 0.5), py(P, 0.165));
      ctx.textAlign = 'left';
      bust(P, 'jo', 0.26, { base: 0.5, frac: 0.36 });
      bust(P, 'jaemin', 0.78, { base: 0.5, frac: 0.36, flip: true });
      vignette(P, 0.35);
      speech(P, [
        { who: 'Jae-min', text: '“Works suspended.”' },
        { who: 'Jo', text: '“And my shelves?”' },
        { who: 'Jae-min', text: '“They\'re gone.”' },
        { who: 'Jo', text: '“Then there\'s nothing left to remember.” (pause) “All right. Now nobody has to pay any more.”' },
      ]);
    },
  },
  {
    // Chun-sik opening the 당구장 like every Tuesday. The table with three cups. He fills two.
    id: 'h-a5',
    hold: 3.5,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2a2620', '#14120f', 1);
      ctx.fillStyle = '#1f5a3a';
      ctx.fillRect(px(P, 0.1), py(P, 0.62), P.w * 0.8, P.h * 0.3);
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(px(P, 0.08), py(P, 0.6), P.w * 0.84, P.h * 0.03);
      glow(P, px(P, 0.5), py(P, 0.2), P.h * 0.5, AMBER, 0.2);
      bust(P, 'chunsik', 0.26, { base: 1.02, frac: 0.7 });
      // Three cups: two with tea, one empty.
      for (let i = 0; i < 3; i++) {
        const x = px(P, 0.52 + i * 0.1);
        const y = py(P, 0.6);
        ctx.fillStyle = '#e8e4da';
        ctx.fillRect(x, y - P.h * 0.07, P.w * 0.045, P.h * 0.07);
        if (i < 2) {
          ctx.fillStyle = '#8a5a2a';
          ctx.fillRect(x + 2, y - P.h * 0.06, P.w * 0.045 - 4, P.h * 0.012);
        }
      }
      vignette(P, 0.45);
    },
  },
  {
    // Jae-min standing in the middle of Hongdae with people walking past. The red stripe on the back.
    id: 'h-a6',
    draw(P) {
      hongdae(P, { segni: 0.7 });
      const k = unitScale(P, 0.34, 50);
      crowd(P, px(P, 0.22), py(P, 0.8), Math.max(1, k - 1), 4, { pose: 'walk', tint: '#3a3f4c', spread: 9, seed: 4 });
      crowd(P, px(P, 0.8), py(P, 0.82), Math.max(1, k - 1), 3, { pose: 'walk', tint: '#3d3a46', spread: 9, seed: 8 });
      figure(P, 'jaemin', px(P, 0.5), py(P, 1.04), unitScale(P, 0.62, 50), 'back', { crop: 50 });
      vignette(P, 0.35);
      narrator(P, 'In the neighbourhood nobody owes anything any more. And nobody remembers why.');
    },
  },
];

// --- ending B · 틀어 --------------------------------------------------------------------------------

/** The names read on the air: who owes, how much, and to whom. His own is among them. */
const NOMI = [
  '조옥분 · ₩3,200,000 · 백호파', '남지욱 · ₩41,000,000 · 한성개발', '표만덕 · ₩8,500,000 · 황소파',
  '서동혁 · ₩120,000,000 · 한성개발', '구만기 · 유아 1 · 백호 인수', '안춘식 · ₩2,000,000 · 조옥분',
  '윤하은 · — · 서울경찰청', '한성개발 · ₩0 · —',
];

export const FINALE_B = [
  {
    id: 'h-b1',
    draw(P) {
      pcbang(P);
      bust(P, 'mirae', 0.38, { base: 0.5, frac: 0.36 });
      bust(P, 'jaemin', 0.7, { base: 0.5, frac: 0.36, flip: true });
      vignette(P, 0.4);
      speech(P, [
        { who: 'Mi-rae', text: '“Eleven hours to read all of it. Then it starts again from the top.”' },
        { who: 'Jae-min', text: '“And when do we switch it off?”' },
        { who: 'Mi-rae', text: '“When someone who matters has heard it. So never. So we leave it on.”' },
      ]);
    },
  },
  {
    // A taxi, a 편의점, a garage, then a hundred places at once: the whole city on the same frequency.
    id: 'h-b2',
    hold: 3.5,
    bed: { kkachi: 0.03 },
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#06080c');
      const luoghi = ['택시', '편의점', '정비소', '시장', '경비실', '버스'];
      const n = Math.min(luoghi.length, 1 + Math.floor(P.t * 2));
      for (let i = 0; i < n; i++) {
        const c = i % 3;
        const r = Math.floor(i / 3);
        const x = px(P, 0.05 + c * 0.31);
        const y = py(P, 0.1 + r * 0.42);
        dial(P, x, y, P.w * 0.28, P.h * 0.22, { from: 91, to: 92, mark: 91.45, label: '91.45' });
        ctx.fillStyle = hexA(PAPER, 0.6);
        ctx.font = `600 ${Math.round(P.h * 0.035)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
        ctx.fillText(luoghi[i], x, y + P.h * 0.29);
      }
      vignette(P, 0.4);
    },
  },
  {
    // Dong-hyeok's voice reading the names, one by one, for eleven hours. His own name is among them.
    id: 'h-b3',
    bed: { kkachi: 0.04 },
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#05070b');
      onda(P, px(P, 0.08), py(P, 0.16), P.w * 0.84, P.h * 0.06);
      ctx.font = `600 ${Math.round(P.h * 0.038)}px ui-monospace, "Apple SD Gothic Neo", monospace`;
      const shown = Math.min(NOMI.length, 2 + Math.floor(P.t * 1.4));
      for (let i = 0; i < shown; i++) {
        ctx.fillStyle = NOMI[i].startsWith('서동혁') ? AMBER : hexA(PAPER, 0.75);
        ctx.fillText(NOMI[i], px(P, 0.1), py(P, 0.3 + i * 0.07));
      }
      vignette(P, 0.4);
    },
  },
  {
    // The consequences, in a single panel split into six frames.
    id: 'h-b4',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#07090d');
      const cose = [
        'Ryu, into a prosecutor\'s car — glasses off',
        'Pyo Man-deok, arrested',
        'Nam Ji-uk, leaving for Japan',
        'Chun-sik, arrested',
        'The 백호파, disbanded',
        'The Hongdae appraisal, annulled',
      ];
      cose.forEach((t, i) => {
        const c = i % 3;
        const r = Math.floor(i / 3);
        const x = px(P, 0.03 + c * 0.325);
        const y = py(P, 0.05 + r * 0.46);
        ctx.fillStyle = ['#151b26', '#1a1820', '#141a1c'][(i + r) % 3];
        ctx.fillRect(x, y, P.w * 0.3, P.h * 0.42);
        ctx.strokeStyle = 'rgba(226,236,248,0.14)';
        ctx.strokeRect(x + 0.5, y + 0.5, P.w * 0.3 - 1, P.h * 0.42 - 1);
        glow(P, x + P.w * 0.15, y + P.h * 0.16, P.h * 0.12, i === 0 ? '#3d6bff' : AMBER, 0.2);
        ctx.fillStyle = hexA(PAPER, 0.85);
        ctx.font = `500 ${Math.round(P.h * 0.03)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
        const words = t.split(' ');
        let line = '';
        let ly = y + P.h * 0.32;
        for (const w of words) {
          if (ctx.measureText(`${line} ${w}`).width > P.w * 0.27) {
            ctx.fillText(line.trim(), x + P.w * 0.015, ly);
            line = '';
            ly += P.h * 0.04;
          }
          line += ` ${w}`;
        }
        ctx.fillText(line.trim(), x + P.w * 0.015, ly);
      });
    },
  },
  {
    // Ha-eun in court, testifying against her own command, with the seventeen binders in front of her.
    id: 'h-b5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#3a3026', '#1a150f', 1);
      ctx.fillStyle = '#5a4430';
      ctx.fillRect(px(P, 0.1), py(P, 0.62), P.w * 0.8, P.h * 0.06);
      fascicolo(P, px(P, 0.5), py(P, 0.62), P.w * 0.11, 7);
      const k = unitScale(P, 0.4, 50);
      figure(P, 'haeun', px(P, 0.3), py(P, 0.66), k, 'stand', { crop: 34 });
      vignette(P, 0.4);
      speech(P, [{ text: 'She gains nothing. She\'s the only person in this story who ends up where she wanted.', note: true }]);
    },
  },
  {
    // A police station room: the statement and the signature. You can't tell which of the two wrote it.
    id: 'h-b6',
    hold: 3,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2a2e34', '#16181c', 1);
      ctx.fillStyle = '#eceae4';
      ctx.fillRect(px(P, 0.28), py(P, 0.12), P.w * 0.44, P.h * 0.78);
      ctx.fillStyle = 'rgba(40,46,60,0.4)';
      for (let i = 0; i < 14; i++) ctx.fillRect(px(P, 0.32), py(P, 0.2 + i * 0.035), P.w * (0.3 + hash(i) * 0.06), 1);
      const k = Math.min(1, P.t / 1.6);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px(P, 0.4), py(P, 0.7), P.w * 0.22 * k, P.h * 0.12);
      ctx.clip();
      ctx.fillStyle = '#1c2a52';
      ctx.font = `italic 700 ${Math.round(P.h * 0.08)}px "Apple SD Gothic Neo", system-ui, sans-serif`;
      ctx.fillText('서재민', px(P, 0.41), py(P, 0.8));
      ctx.restore();
      vignette(P, 0.4);
    },
  },
  {
    // Hongdae a year later: the signs are still there, half the streets closed, the market reopened, the 전당포 not.
    id: 'h-b7',
    draw(P) {
      const ctx = P.ctx;
      hongdae(P, { segni: 0.85 });
      ctx.fillStyle = '#2a2a2e';
      ctx.fillRect(px(P, 0.53), py(P, 0.44), P.w * 0.12, P.h * 0.2);
      ctx.fillStyle = '#6a6458';
      for (let i = 0; i < 6; i++) ctx.fillRect(px(P, 0.53), py(P, 0.45 + i * 0.03), P.w * 0.12, 2);
      const k = unitScale(P, 0.24, 50);
      crowd(P, px(P, 0.3), py(P, 0.86), k, 5, { pose: 'walk', tint: '#3a3f4c', spread: 10, seed: 12 });
      vignette(P, 0.35);
      narrator(P, 'Now everything is known. It cost thirty-one arrests and couldn\'t be paid for any other way.');
    },
  },
];

// --- ending C · 지워 --------------------------------------------------------------------------------

export const FINALE_C = [
  {
    // A council counter. A paper ticket: A-112. Thirty-five minutes in a still panel.
    id: 'h-c1',
    hold: 3.5,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#cfd4d8', '#a9b0b6', 1);
      ctx.fillStyle = '#7c868f';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      ctx.fillStyle = '#1c2026';
      ctx.fillRect(px(P, 0.6), py(P, 0.12), P.w * 0.26, P.h * 0.14);
      ctx.fillStyle = '#ff4d4d';
      ctx.font = `700 ${Math.round(P.h * 0.08)}px ui-monospace, monospace`;
      ctx.fillText('A-097', px(P, 0.63), py(P, 0.23));
      // The ticket, in the foreground.
      ctx.fillStyle = '#f4f1e8';
      ctx.fillRect(px(P, 0.18), py(P, 0.46), P.w * 0.18, P.h * 0.3);
      ctx.fillStyle = '#1a1d22';
      ctx.font = `800 ${Math.round(P.h * 0.07)}px ui-monospace, monospace`;
      ctx.fillText('A-112', px(P, 0.2), py(P, 0.62));
      ctx.font = `500 ${Math.round(P.h * 0.026)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('마포구청 · 민원실', px(P, 0.2), py(P, 0.69));
      vignette(P, 0.25);
    },
  },
  {
    // The receipt.
    id: 'h-c2',
    hold: 3,
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#1a1d22');
      ctx.fillStyle = '#f2efe6';
      ctx.fillRect(px(P, 0.36), py(P, 0.08), P.w * 0.28, P.h * 0.84);
      ctx.fillStyle = '#22262c';
      ctx.font = `700 ${Math.round(P.h * 0.035)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText('가족관계등록부 정정', px(P, 0.39), py(P, 0.17));
      ctx.font = `500 ${Math.round(P.h * 0.028)}px ui-monospace, "Apple SD Gothic Neo", monospace`;
      ['접수번호 A-112', '신청인: —', '말소: 서재민 (1)', '유지: 서재민 (1)', '처리: 완료'].forEach((t, i) => {
        ctx.fillText(t, px(P, 0.39), py(P, 0.28 + i * 0.08));
      });
      ctx.strokeStyle = BLOOD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(P, 0.56), py(P, 0.78), P.h * 0.06, 0, Math.PI * 2);
      ctx.stroke();
      vignette(P, 0.4);
    },
  },
  {
    // Dulchae on a low wall in front of the 피시방, with a document in which there is now only one man.
    id: 'h-c3',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2c3650', '#141a26', 1);
      sign(P, 'PC방', px(P, 0.5), py(P, 0.08), { size: Math.round(P.h * 0.045), color: CYAN, glowR: P.h * 0.1 });
      inCamicia(P, px(P, 0.32), py(P, 0.36), unitScale(P, 0.28, 32), 32);
      bust(P, 'jaemin', 0.68, { base: 0.36, frac: 0.28, flip: true });
      vignette(P, 0.4);
      speech(P, [
        { who: 'Dulchae', text: '“Why?”' },
        { who: 'Jae-min', text: '“Because you\'ve carried that name for twelve years and I\'ve carried it for none. It\'s yours. I\'ve got the other thing.”' },
        { who: 'Dulchae', text: '“What?”' },
        { who: 'Jae-min', text: '“I remember the kitchen.”' },
        { text: 'Dulchae wasn\'t in that kitchen.', note: true },
      ]);
    },
  },
  {
    // The two of them on the same wall, not talking. Neither has his hands in his pockets.
    id: 'h-c4',
    hold: 4,
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#5a6a86', '#c99a82', 1);
      sign(P, 'PC방', px(P, 0.5), py(P, 0.18), { size: Math.round(P.h * 0.06), color: CYAN, glowR: P.h * 0.12 });
      const k = unitScale(P, 0.9, 50);
      inCamicia(P, px(P, 0.38), py(P, 1.16), k);
      figure(P, 'jaemin', px(P, 0.62), py(P, 1.16), k, 'back', { crop: 50 });
      // The wall, in front: it's what makes them seated.
      ctx.fillStyle = '#4c4f57';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.26);
      ctx.fillStyle = '#5a5e67';
      ctx.fillRect(P.x, py(P, 0.74), P.w, P.h * 0.02);
      vignette(P, 0.45);
    },
  },
  {
    // The ledger, whole, brought back to Jo in a fruit crate. She starts putting it back in order by weight.
    id: 'h-c5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#3a3128', '#1d1813', 1);
      figure(P, 'jo', px(P, 0.34), py(P, 0.86), unitScale(P, 0.56, 50), 'seat', { crop: 50 });
      ctx.fillStyle = '#9a7446';
      ctx.fillRect(px(P, 0.5), py(P, 0.56), P.w * 0.2, P.h * 0.14);
      ctx.fillStyle = '#7a5a36';
      ctx.fillRect(px(P, 0.5), py(P, 0.6), P.w * 0.2, P.h * 0.012);
      registro(P, px(P, 0.6), py(P, 0.56), P.w * 0.14);
      vignette(P, 0.4);
      narrator(P, 'A man with no name, in a neighbourhood that still has all its accounts open.');
    },
  },
];

export const FINALI = { A: FINALE_A, B: FINALE_B, C: FINALE_C };

// --- after the credits: “2세대” ---------------------------------------------------------------------

/** The voice that answers: it's the only panel that changes with the ending. */
const RISPOSTA = {
  A: [{ who: 'Jo', text: '“Heavy step on the right. New shoe. I know who you are.”' }],
  B: [{ who: 'Mi-rae', text: '“You\'re older than in the photo.”' }],
  C: [
    // source: the opening, panel 26, and R4 — the same line, re-edited, answering a question it has never heard.
    { who: 'Jae-min', text: '“I didn\'t say anything wrong, so that\'s not the question.”' },
  ],
};

export function dopoSeq(finale) {
  return [
    {
      // The 피시방 at night, empty. The cabinet with the nine disks. The fan turning.
      id: 'h-d1',
      hold: 3,
      draw(P) {
        pcbang(P, { vuoto: true });
        vignette(P, 0.45);
        slate(P, '2세대', { size: P.h * 0.07, at: 0.86, color: hexA(PAPER, 0.7) });
      },
    },
    {
      // A monitor with the waveform moving. Nobody in the room.
      id: 'h-d2',
      hold: 3,
      draw(P) {
        const ctx = P.ctx;
        flat(P, '#04060a');
        ctx.fillStyle = '#0a1a26';
        ctx.fillRect(px(P, 0.16), py(P, 0.14), P.w * 0.68, P.h * 0.62);
        onda(P, px(P, 0.2), py(P, 0.45), P.w * 0.6, P.h * 0.12);
        glow(P, px(P, 0.5), py(P, 0.45), P.h * 0.6, CYAN, 0.14);
        vignette(P, 0.5);
      },
    },
    {
      // A radio in some car, scrolling through the stations and stopping by itself between 91.4 and 91.5.
      // In the mirror, one shoulder, and on it the red stripe. Nobody comments on it.
      id: 'h-d3',
      hold: 4,
      bed: { kkachi: 0.03 },
      draw(P) {
        const ctx = P.ctx;
        flat(P, '#07090c');
        const k = Math.min(1, P.t / 2.6);
        const mark = 88 + (91.45 - 88) * (1 - (1 - k) ** 3);
        dial(P, px(P, 0.1), py(P, 0.56), P.w * 0.8, P.h * 0.22, { from: 88, to: 108 - 12, mark, label: mark.toFixed(2) });
        // The rear-view mirror, and in it a dark shoulder with the stripe — for about a second.
        ctx.fillStyle = '#12151b';
        ctx.fillRect(px(P, 0.58), py(P, 0.08), P.w * 0.3, P.h * 0.16);
        ctx.fillStyle = '#1d2430';
        ctx.fillRect(px(P, 0.59), py(P, 0.09), P.w * 0.28, P.h * 0.14);
        if (P.t > 2.2 && P.t < 3.4) {
          ctx.fillStyle = '#232a35';
          ctx.fillRect(px(P, 0.7), py(P, 0.14), P.w * 0.17, P.h * 0.09);
          ctx.fillStyle = BLOOD;
          ctx.fillRect(px(P, 0.7), py(P, 0.17), P.w * 0.17, P.h * 0.015);
        }
        vignette(P, 0.45);
      },
    },
    {
      // The voice that answers.
      id: 'h-d4',
      bed: { kkachi: 0.035 },
      draw(P) {
        flat(P, '#05070b');
        onda(P, px(P, 0.1), py(P, 0.36), P.w * 0.8, P.h * 0.1);
        vignette(P, 0.45);
        speech(P, RISPOSTA[finale] || RISPOSTA.A);
      },
    },
    {
      // Black. Panel 1 of the opening, identical, with two things changed: it isn't the same voice, and on
      // the third count the dog doesn't bark (no `sfx` here: the absence is the line).
      id: 'h-nero',
      hold: 11,
      bed: { kkachi: 0.05 },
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
        narrator(P, 'No picture. The same radio, the same count.\nIt isn\'t the same voice.');
      },
    },
  ];
}

// --- the order of things -----------------------------------------------------------------------------

/**
 * After the choice: the ending, the credits, the scene after, and the street. Each step hands over to the
 * next from its own `onDone`, so skipping (ESC) one never skips the others — except the credits, which
 * are skippable by themselves.
 */
export function epilogo(game, finale) {
  game.cutscene.play(game, FINALI[finale] || FINALE_A, `finale-${finale}`, () => {
    game.credits.start(game, finale, () => {
      game.cutscene.play(game, dopoSeq(finale), '2세대', () => inStrada(game));
    });
  });
}

/**
 * The street, the morning after (decided with the user): Hongdae, on foot, in front of the 전당포. Stars at
 * zero, clear sky; the city carries on, and the save remembers which ending it was.
 */
export function inStrada(game) {
  const pl = game.player;
  if (game.indoors) game.leaveInterior();
  if (pl.vehicle) pl.exitVehicle(game, true);
  const pawn = sitiM2(game).pawn;
  const at = pawn
    ? { x: pawn.shop.x + pawn.shop.nx * 60, y: pawn.shop.y + pawn.shop.ny * 60 }
    : { x: game.city.spawn.x, y: game.city.spawn.y };
  game.clearWorld();
  pl.x = at.x;
  pl.y = at.y;
  pl.vx = 0;
  pl.vy = 0;
  pl.onFoot = true;
  pl.hp = pl.maxHp;
  pl.enterCooldown = 0.5;
  pl.district = game.city.districtAt(pl.x, pl.y);
  game.wanted.reset();
  game.police.standDown(game, true);
  game.dayCycle.advance(((24 + 7.5 - game.dayCycle.hour) % 24) || 24);
  game.dayCycle.setWeather('clear', 60);
  game.camera.snapTo(pl.x, pl.y);
  game.vehicleGrid.rebuild(game.vehicles);
  game.pedGrid.rebuild(game.peds);
  game.traffic.prewarm(game, 40, 18);
  game.pedSystem.prewarm(game, 40);
  game.shops.fade = 2.4;
  game.hud.showDistrict(pl.district);
  game.emit('epilogueEnd', finaleDi(game));
  autosave(game, 'the morning after');
}

/** Every ending panel in a row, for `cutscene-sheet` and `cutscene-panel` (the choice needs a game: see `finali.scene`). */
export const PANNELLI = [...FINALE_A, ...FINALE_B, ...FINALE_C, ...dopoSeq('A')];
