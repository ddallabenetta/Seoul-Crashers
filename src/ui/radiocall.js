// 까치's box: the dial, a line, and the static underneath.
//
// It isn't `ui/dialogue.js`, and deliberately doesn't look like it. A mission dialogue freezes
// the world and waits for the player to press Space; here the player **is
// driving**, so there is nothing to press, the world doesn't stop and the
// box doesn't cover the road: it sits at the top, narrow, above the free band between
// health (on the left) and the clock (on the right).
//
// **Kkachi's lines carry the frequency instead of a name** (rule 5 of the
// script, and point 1 of `08-domande-aperte.md`): the panels are silent, so
// what was a stamp in the cutscene must become a typographic
// fact here. It is the same dial as panel 26 of the opening and the second
// panel of M1, reduced to a band — whoever sees it in the street must recognise it.
import { FREQ } from '../core/kkachi.js';
import { drawParagraph, measureParagraph } from './text.js';
import { uiLayout } from './layout.js';
import { portrait } from '../render/pixelkit.js';

const MAX_W = 560;
const CYAN = '#38d6ff';
const AMBER = '#ffb163';

/** Repeatable noise: the same `i` always gives the same value in [0,1). */
function hash(i) {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

export function drawRadioCall(ctx, game) {
  const k = game.kkachi;
  if (!k || !k.visible) return;
  const w = game.camera.viewW;
  const h = game.camera.viewH;
  const L = uiLayout(w, h, game);
  const compact = L.compact;
  const pad = compact ? 11 : 14;
  // In portrait the left column (vitals, money, stars) and the clock already
  // share the top band: the box drops below instead of overlapping.
  const bw = Math.min(MAX_W, w - L.safeX * 2);
  const x = (w - bw) / 2;
  const inner = bw - pad * 2;
  const lineH = compact ? 18 : 21;
  // The dial plus the frequency line. It is the fixed height of the header:
  // the line goes below it, and below that the crackling band.
  const headH = compact ? 30 : 34;

  const line = k.line;
  const body = line?.text || '';
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.font = `${compact ? '600 13px' : '600 15px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
  // `drawParagraph` takes the **baseline of the first line**, not the top edge:
  // the box's height is built from there, or the text spills out of the bottom.
  const rows = body ? measureParagraph(ctx, body, inner, lineH) / lineH : 1;
  const bh = pad * 2 + headH + rows * lineH + 7;
  // On a wide screen the top band in the centre is free: vitals on the left,
  // clock on the right, and nothing in between. On a narrow one the two
  // columns touch, so the box drops **below** them — in
  // portrait below the clock and the mission title, in landscape below
  // the stars. Overlapping them would mean losing both.
  const y = L.safeTop + (compact ? (L.portrait ? 196 : 100) : 0);

  // The box appears and disappears in a quarter of a second: without that, a line
  // lasting two seconds looks like a drawing glitch.
  const alpha = Math.min(1, k.shown / 0.25) * (k.call ? 1 : Math.min(1, k.tail / 0.5));
  ctx.globalAlpha = alpha;
  // The speaker's face, outside the box on the left: only where there is room, because
  // narrowing the line to make space for it would cost an extra row on every sentence.
  const pr = compact ? 0 : 26;
  if (pr && line?.who && x - pr * 2 - 10 >= L.safeX) portrait(ctx, line.who, x - pr - 10, y + pr + 4, pr);


  ctx.fillStyle = 'rgba(8,11,16,0.86)';
  box(ctx, x, y, bw, bh, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,214,255,0.26)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // --- the dial ---------------------------------------------------------------
  // A band of ticks with the pointer fixed on 91.45. It doesn't move: the knob
  // is already there, and a swinging needle would say it is searching for something.
  const dx = x + pad;
  const dy = Math.round(y + pad + 8) + 0.5;
  const dw = inner;
  ctx.strokeStyle = 'rgba(140,166,188,0.45)';
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.lineTo(dx + dw, dy);
  for (let i = 0; i <= 24; i++) {
    const tx = Math.round(dx + (dw * i) / 24) + 0.5;
    ctx.moveTo(tx, dy - (i % 4 === 0 ? 6 : 3));
    ctx.lineTo(tx, dy);
  }
  ctx.stroke();
  // The pointer, still. A swinging needle would say the station is being searched for,
  // and this is the only one in the game that is never searched for.
  const nx = Math.round(dx + dw * 0.485) + 0.5;
  ctx.strokeStyle = CYAN;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nx, dy - 9);
  ctx.lineTo(nx, dy + 4);
  ctx.stroke();
  ctx.lineWidth = 1;

  // The frequency in place of the name: it is the voice's name (rule 5 of the script).
  const headBase = y + pad + headH - (compact ? 8 : 9);
  ctx.font = `700 ${compact ? 11 : 12}px system-ui, sans-serif`;
  ctx.fillStyle = CYAN;
  ctx.fillText(FREQ, dx, headBase);
  // Who is talking, when it isn't Kkachi. Kkachi has no name and doesn't take one.
  if (line?.who) {
    ctx.textAlign = 'right';
    ctx.fillStyle = AMBER;
    ctx.fillText(line.who, dx + dw, headBase);
    ctx.textAlign = 'left';
  }

  // --- the line ---------------------------------------------------------------
  const ty = y + pad + headH + lineH - (compact ? 5 : 6);
  if (body) {
    ctx.font = `${compact ? '600 13px' : '600 15px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = line.who ? '#eef2f8' : '#d6f2fb';
    drawParagraph(ctx, body, dx, ty, inner, { lineHeight: lineH });
  }

  // --- the static -------------------------------------------------------------
  // The script's silence must be **seen**, because it can't be heard: between two lines and
  // at the end of the call the empty band keeps scrolling. Twelve frames a
  // second: any faster and it becomes a texture, any slower and it becomes a flicker.
  const step = Math.floor(game.time * 12);
  const sy = y + bh - pad - 5;
  ctx.globalAlpha = alpha * (body ? 0.2 : 0.55);
  ctx.fillStyle = CYAN;
  for (let i = 0; i < 26; i++) {
    const r = hash(step * 31 + i * 7);
    if (r > 0.62) continue;
    ctx.fillRect(dx + Math.round(hash(step * 17 + i) * (inner - 22)), Math.round(sy + hash(i * 3.3) * 5), 4 + Math.round(r * 14), 1);
  }
  ctx.restore();
}

function box(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
