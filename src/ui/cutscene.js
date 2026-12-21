// The panel player.
//
// It knows nothing about which story it is telling: it receives a sequence (an array of
// `{ id, draw(P), hold?, music?, sfx?, bed? }`) and shows it. The opening cutscene is the first
// to come through here, and the twelve missions will use the same object.
//
// **It can always be skipped**, from the very first launch: it is a decision taken with the user
// (`08-domande-aperte.md`, point 2), and it holds because the three clues planted
// in the opening all come back later. An opening that can't be skipped is
// an opening you hate by the second playthrough. The key is `ESC` and **the
// prompt doesn't fade**: a shortcut that can always be used but is shown
// for five seconds is a shortcut that, in practice, doesn't exist.
//
// Advancing is **always up to the player**, except where there is nothing to read
// (`hold`): a panel that moves on by itself while you are still reading the line
// is the quickest way to make someone who would have watched the scene skip all of it.
import { panelRect, clipPanel, unclip, hexA, PAPER } from '../render/panelkit.js';
import { uiLayout, ellipsisText } from './layout.js';

// Sound direction (§5.37). `bed: { kkachi, sirenFar }` are beds held while the panel
// is on screen; `sfx: [{ at, kind, vol }]` are hits at `at` seconds from the start of the
// panel. A panel without the two fields turns the beds off and plays nothing.
const TRANS = 0.26;        // the transition between two panels, in seconds
// The skip is longer than the normal transition, on purpose: you leave on solid black
// instead of a hard cut, which is the difference between “I skipped” and “it broke”.
const SKIP_FADE = 0.6;

export class Cutscene {
  constructor() {
    this.active = false;
    this.seq = null;
    this.id = null;
    this.i = 0;
    this.t = 0;            // seconds into the current panel
    this.trans = 0;        // >0 while moving on to the next one
    this.transDur = TRANS;
    this.pending = -1;
    this.skipped = false;
    this.onDone = null;
    this.sfxI = 0;         // the panel's next hit still to be played
    // A panel with `choice` (the end of M12, `story/finali.js`) waits for a key instead of Space:
    // `sel` is the option lit, `choice` what was picked, `lapsed` when the clock ran out.
    this.sel = 0;
    this.choice = null;
    this.lapsed = -1;
    this.targets = [];
  }

  /**
   * `onDone` is what happens afterwards. This file doesn't decide it: the opening
   * cutscene puts the handover there, a mission will put its next
   * phase there.
   */
  play(game, seq, id, onDone = null) {
    this.active = true;
    this.seq = seq;
    this.id = id;
    this.i = 0;
    this.t = 0;
    this.trans = 0;
    this.transDur = TRANS;
    this.pending = -1;
    this.skipped = false;
    this.onDone = onDone;
    this.choice = null;
    this.enter(game);
    game.emit('cutsceneStart', id);
  }

  /** The current panel takes the floor: new beds, hits to reschedule. */
  enter(game) {
    if (this.skipped) return;   // the skip has already silenced everything: don't restart the slow ramp
    this.sfxI = 0;
    this.sel = 0;
    this.lapsed = -1;
    this.targets = [];
    game.audio?.scene(this.panel?.bed || null);
  }

  /** The options the choice panel shows now: some appear only under conditions (`when`). */
  options(game) {
    const c = this.panel?.choice;
    return c ? c.options.filter((o) => !o.when || o.when(game)) : [];
  }

  get panel() {
    return this.seq ? this.seq[this.i] : null;
  }

  /**
   * How loud the music should be under this panel (`music.direct`). It lives
   * in the panel and not here because it is the scene's direction, not the player's: the last
   * board of the opening is the title, and a title wants the theme over it.
   */
  get musicWeight() {
    return this.panel?.music ?? 1;
  }

  update(dt, game) {
    if (!this.active) return;
    this.t += dt;
    const input = game.input;
    const shots = this.panel?.sfx;
    while (shots && !this.skipped && this.sfxI < shots.length && this.t >= shots[this.sfxI].at) {
      const s = shots[this.sfxI++];
      game.audio?.sceneSfx(s.kind, s.vol ?? 1);
    }

    if (this.trans > 0) {
      this.trans -= dt;
      if (this.trans <= this.transDur / 2 && this.pending >= 0) {
        this.i = this.pending;
        this.pending = -1;
        this.t = 0;
        this.enter(game);
      }
      if (this.trans <= 0 && this.i >= this.seq.length) this.finish(game, this.skipped);
      return;
    }

    const panel = this.panel;
    if (panel?.choice) { this.updateChoice(game, panel.choice); return; }

    if (input.wasPressed('Escape')) { this.skip(game); return; }

    const auto = panel?.hold && this.t >= panel.hold;
    const asked = input.wasPressed('Space') || input.wasPressed('Enter') || input.mouse.pressed;
    if (auto || asked) this.advance(game);
  }

  /**
   * **The only moment in the game you choose with a key instead of a gun.** No skip: ESC
   * does nothing here, because skipping would be choosing without saying so. The clock is
   * real seconds; when it runs out the fallback is taken, after `lapse` seconds of the panel
   * showing it (Ryu's line, drawn by the panel itself from `P.lapsed`).
   */
  updateChoice(game, c) {
    const input = game.input;
    const opts = this.options(game);
    if (this.lapsed >= 0) {
      if (this.t - this.lapsed >= (c.lapse ?? 2.4)) this.advance(game);
      return;
    }
    if (c.timeout && this.t >= c.timeout) {
      this.choice = c.fallback;
      this.lapsed = this.t;
      return;
    }
    const n = opts.length;
    const was = this.sel;
    if (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')) this.sel = (this.sel - 1 + n) % n;
    if (input.wasPressed('KeyS') || input.wasPressed('ArrowDown')) this.sel = (this.sel + 1) % n;
    let pick = -1;
    for (let i = 0; i < n; i++) if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) pick = i;
    if (input.mouse.pressed) {
      const hit = this.targets.findIndex((r) => input.mouse.x >= r.x && input.mouse.x <= r.x + r.w
        && input.mouse.y >= r.y && input.mouse.y <= r.y + r.h);
      if (hit >= 0) pick = hit;
    }
    if (pick < 0 && (input.wasPressed('Enter') || input.wasPressed('Space'))) pick = this.sel;
    if (this.sel !== was) game.audio?.ui('move');
    if (pick < 0) return;
    this.sel = pick;
    this.choose(game, opts[pick].id);
  }

  /** A choice made from outside (a test, a touch button): the same as pressing its key. */
  choose(game, id) {
    if (!this.panel?.choice || this.choice) return;
    this.choice = id;
    game.audio?.ui('ok');
    this.advance(game);
  }

  advance(game) {
    this.cut(this.i + 1, TRANS);
    // The page-turn sound is the menu sound, which is already the right one: a paper
    // noise here would sound like another game.
    if (this.pending < this.seq.length) game.audio?.ui('move');
  }

  /** The skip key. It doesn't ask for confirmation: asking is half the annoyance. */
  skip(game) {
    if (this.skipped) return;
    this.skipped = true;
    game.audio?.sceneStop();
    game.audio?.ui('close');
    this.cut(this.seq.length, SKIP_FADE);
  }

  /** The transition: solid black halfway through, and that is where the panel changes. */
  cut(to, dur) {
    this.trans = dur;
    this.transDur = dur;
    this.pending = to;
  }

  /** `skipped` only changes what is told afterwards, not what happens to the world. */
  finish(game, skipped) {
    if (!this.active) return;
    this.active = false;
    game.audio?.sceneStop();
    const id = this.id;
    const done = this.onDone;
    this.seq = null;
    this.onDone = null;
    game.emit('cutsceneEnd', id, skipped);
    if (done) done(game, skipped, this.choice);
  }

  draw(ctx, game) {
    if (!this.active) return;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    const L = uiLayout(w, h, game);
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const r = panelRect(w, h);
    const P = { ctx, x: r.x, y: r.y, w: r.w, h: r.h, t: this.t };
    if (this.panel?.choice) {
      P.options = this.options(game);
      P.sel = this.sel;
      P.lapsed = this.lapsed >= 0 ? this.t - this.lapsed : -1;
      P.remaining = this.panel.choice.timeout ? Math.max(0, this.panel.choice.timeout - this.t) : null;
      P.targets = this.targets;
      this.targets.length = 0;
    }
    const panel = this.panel;
    if (panel) {
      clipPanel(P);
      panel.draw(P);
      unclip(P);
      // The frame: a thin light line around the board, like a print.
      ctx.strokeStyle = 'rgba(226,236,248,0.14)';
      ctx.lineWidth = 1;
      ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);

      // How much is left. A thin line: saying “12 / 28” to someone reading a
      // scene makes them count the panels instead of looking at them.
      const prog = (this.i + 1) / this.seq.length;
      ctx.fillStyle = 'rgba(226,236,248,0.12)';
      const progressY = Math.min(h - (L.compact ? 30 : 24), r.y + r.h + 10);
      ctx.fillRect(r.x, progressY, r.w, 2);
      ctx.fillStyle = 'rgba(255,95,162,0.7)';
      ctx.fillRect(r.x, progressY, r.w * prog, 2);

      // On touch the prompt and the Skip button are large DOM elements:
      // repeating them small under the board just creates two overlapping instructions.
      if (!L.controls) {
        ctx.font = `${L.compact ? '500 10px' : '500 12px'} system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(226,236,248,0.4)';
        const promptY = Math.min(h - (L.compact ? 10 : 14), progressY + (L.compact ? 18 : 22));
        const promptW = Math.max(70, r.w * 0.58);
        const choosing = !!panel.choice;
        ctx.fillText(choosing ? `1–${P.options.length}, or W/S and Enter, to choose` : 'Space or click to continue', r.x, promptY, promptW);
        ctx.textAlign = 'right';
        ctx.fillStyle = hexA(PAPER, 0.42);
        if (!choosing) ctx.fillText(ellipsisText(ctx, this.id === 'intro' ? 'ESC to skip the intro' : 'ESC to skip', promptW), r.x + r.w, promptY, promptW);
        ctx.textAlign = 'left';
      }
    }

    if (this.trans > 0) {
      // Triangular: solid black halfway through the transition, which is where the panel changes.
      const k = 1 - Math.abs(this.trans - this.transDur / 2) / (this.transDur / 2);
      ctx.fillStyle = `rgba(0,0,0,${k})`;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
