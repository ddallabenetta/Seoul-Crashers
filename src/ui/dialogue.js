// Two people talking, without leaving the game.
//
// Panels (`ui/cutscene.js`) cover the screen and cost a hand-drawn board:
// exactly right for an opening, wrong for the owner's three lines
// at the 술집. Half the mission script is two-line exchanges **in the place
// where they happen** — and that place must stay on screen, or you lose the one
// thing that makes them different from a cutscene.
//
// It is the mode `core/modes.js` had planned and nobody had written
// yet: the world frozen as in a menu, the player frozen as in a menu, and
// something that animates anyway. The city stays drawn underneath, the box sits
// on top.
//
// **One line at a time, advanced by hand.** Like the panels: text that scrolls
// on its own while you are still reading is the quickest way to make people press ESC.
// Here, though, there is no ESC — a two-line dialogue isn't skipped, it's read.
import { drawParagraph, measureParagraph } from './text.js';
import { uiLayout, ellipsisText } from './layout.js';

const BOX_W = 720;       // maximum width of the box
const PAD = 18;
const LINE = 22;

export class Dialogue {
  constructor() {
    this.active = false;
    this.lines = null;
    this.i = 0;
    this.t = 0;
    this.onDone = null;
  }

  /**
   * `lines` is an array of `{ who, hangul, text, note, kkachi }`.
   *
   *   · `who` the name before the line; absent for the narrator;
   *   · `kkachi` the radio line, which carries the frequency instead of a name
   *     (rule 5 of the script: `docs/storia/README.md`);
   *   · `note` the *(note)* that tells the player **where to look** without telling them
   *     what it means. It goes underneath, in italics, and belongs to nobody.
   */
  play(game, lines, onDone = null) {
    this.active = true;
    this.lines = lines.filter(Boolean);
    this.i = 0;
    this.t = 0;
    this.onDone = onDone;
    game.emit('dialogueStart');
  }

  get line() {
    return this.lines ? this.lines[this.i] : null;
  }

  update(dt, game) {
    if (!this.active) return;
    this.t += dt;
    // Half a second of guard: without it, the key that opened the dialogue
    // (the `E` at the mission point) skips its first line straight away.
    if (this.t < 0.25) return;
    const input = game.input;
    if (!(input.wasPressed('Space') || input.wasPressed('Enter') || input.mouse.pressed)) return;
    this.i++;
    this.t = 0;
    game.audio?.ui('move');
    if (this.i < this.lines.length) return;
    this.finish(game);
  }

  finish(game) {
    if (!this.active) return;
    this.active = false;
    const done = this.onDone;
    this.lines = null;
    this.onDone = null;
    game.emit('dialogueEnd');
    if (done) done(game);
  }

  draw(ctx, game) {
    if (!this.active) return;
    const line = this.line;
    if (!line) return;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    const L = uiLayout(w, h, game);
    const compact = L.compact;
    const pad = compact ? 14 : PAD;
    const lineH = compact ? 18 : LINE;
    const bw = Math.min(BOX_W, w - (compact ? L.safeX * 2 : 64));
    const x = (w - bw) / 2;
    const inner = bw - pad * 2;

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    // A light veil over everything: it says the world is frozen without hiding it.
    ctx.fillStyle = 'rgba(6,8,12,0.34)';
    ctx.fillRect(0, 0, w, h);

    ctx.font = `${compact ? '600 14px' : '600 16px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    const bodyH = measureParagraph(ctx, line.text, inner, lineH);
    ctx.font = `italic 500 ${compact ? 12 : 13}px system-ui, sans-serif`;
    const noteLineH = compact ? 16 : 18;
    const noteH = line.note ? measureParagraph(ctx, line.note, inner, noteLineH) + 8 : 0;
    const nameH = line.who || line.kkachi ? (compact ? 20 : 24) : 0;
    const bh = pad * 2 + nameH + bodyH + noteH + (compact ? 14 : 16);
    const y = compact
      ? Math.max(L.safeTop, h - bh - (L.controls ? 62 : 42))
      : h - bh - 96;

    ctx.fillStyle = 'rgba(10,12,17,0.92)';
    box(ctx, x, y, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226,236,248,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    let ty = y + pad + (compact ? 12 : 14);
    if (nameH) {
      ctx.font = `700 ${compact ? 11 : 13}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      // The radio has no name: it has a frequency, and it's a different colour because
      // it is the only voice in the game that isn't in the room.
      ctx.fillStyle = line.kkachi ? '#38d6ff' : '#ffb163';
      const speaker = line.kkachi ? '91.45' : `${line.who}${line.hangul ? ` · ${line.hangul}` : ''}`;
      ctx.fillText(ellipsisText(ctx, speaker, inner), x + pad, ty, inner);
      ty += compact ? 18 : 22;
    }
    ctx.font = `${compact ? '600 14px' : '600 16px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = line.who || line.kkachi ? '#eef2f8' : '#c3ccda';
    ty += drawParagraph(ctx, line.text, x + pad, ty, inner, { lineHeight: lineH });

    if (line.note) {
      ty += 8;
      ctx.font = `italic 500 ${compact ? 12 : 13}px system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(226,236,248,0.5)';
      drawParagraph(ctx, line.note, x + pad, ty, inner, { lineHeight: noteLineH });
    }

    ctx.font = `${compact ? '500 10px' : '500 12px'} system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(226,236,248,0.42)';
    ctx.textAlign = 'right';
    const footer = L.controls
      ? `${this.i + 1} / ${this.lines.length}`
      : `${this.i + 1} / ${this.lines.length}  ·  Space`;
    ctx.fillText(footer, x + bw - pad, y + bh - (compact ? 9 : 12));
    ctx.textAlign = 'left';
    ctx.restore();
  }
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
