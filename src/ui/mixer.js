// The volume panel. It has a file of its own for the same reason as the save
// slots (`saveslots.js`): audio can be adjusted from two places — the
// pause menu and the start menu — and they are the same panel with the same
// keys. It used to exist only in pause, so anyone who opened the game and found it too
// loud had to start playing to turn it down.
import { roundPath } from './hud.js';
import { uiLayout, ellipsisText } from './layout.js';

// Panel rows: the key is the bus in `AudioSystem.mix`.
const MIXER = [
  ['master', 'Master'],
  ['sfx', 'Effects'],
  ['ambient', 'Ambience'],
  ['music', 'Music'],
  ['ui', 'Interface'],
  ['radio', 'Radio'],
];

export class Mixer {
  constructor() {
    this.index = 0;
    // On-screen rectangles of the bars, rewritten by the drawing code: mouse
    // dragging needs to know where they ended up.
    this.bars = [];
  }

  /** W/S pick the row, A/D move the volume, Enter turns everything on and off. */
  update(game) {
    const input = game.input;
    const audio = game.audio;
    const was = this.index;
    if (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')) {
      this.index = (this.index - 1 + MIXER.length) % MIXER.length;
    }
    if (input.wasPressed('KeyS') || input.wasPressed('ArrowDown')) {
      this.index = (this.index + 1) % MIXER.length;
    }
    if (this.index !== was) audio?.ui('move');
    const step = (input.wasPressed('KeyD') || input.wasPressed('ArrowRight') ? 1 : 0)
      - (input.wasPressed('KeyA') || input.wasPressed('ArrowLeft') ? 1 : 0);
    const bus = MIXER[this.index][0];
    if (step && audio) {
      audio.setVolume(bus, audio.mix[bus] + step * 0.1);
      // The radio needs no sample: either it is already playing, or there is
      // nothing to try.
      if (bus !== 'radio') audio.preview(bus);
    }
    if (input.wasPressed('Space') || input.wasPressed('Enter')) {
      audio?.toggleMute();
      audio?.ui('ok');
    }
    // Mouse dragging: the bar is grabbed wherever it is clicked.
    if (input.mouse.down && audio) {
      const mx = input.mouse.x;
      const my = input.mouse.y;
      for (let i = 0; i < this.bars.length; i++) {
        const b = this.bars[i];
        if (mx < b.x - 6 || mx > b.x + b.w + 6 || my < b.y - 10 || my > b.y + b.h + 10) continue;
        this.index = i;
        audio.setVolume(MIXER[i][0], (mx - b.x) / b.w);
        if (input.mouse.pressed && MIXER[i][0] !== 'radio') audio.preview(MIXER[i][0]);
      }
    }
  }

  /** The bars inside a panel that is already drawn: the host supplies the frame. */
  draw(ctx, game, x, y, w, focused, L = null) {
    L = L || uiLayout(game.camera.viewW, game.camera.viewH, game);
    const audio = game.audio;
    const muted = audio ? audio.muted : true;
    ctx.textAlign = 'left';
    const columns = L.compact && L.short ? 2 : 1;
    const rows = Math.ceil(MIXER.length / columns);
    const gap = columns > 1 ? 12 : 0;
    const colW = (w - gap * (columns - 1)) / columns;
    const rowH = L.compact ? (L.short ? 26 : 42) : 58;
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, sans-serif`;
    ctx.fillStyle = muted ? '#ff5fa2' : 'rgba(90,220,150,0.9)';
    ctx.fillText(muted ? 'MUTED' : 'ON', x + w - 68, y - 48);

    this.bars.length = 0;
    MIXER.forEach(([bus, label], i) => {
      const col = Math.floor(i / rows);
      const row = i % rows;
      const lx = x + col * (colW + gap);
      const ly = y + row * rowH;
      const sel = i === this.index && focused;
      const v = audio ? audio.mix[bus] : 0;
      ctx.fillStyle = sel ? '#ffffff' : 'rgba(235,240,250,0.55)';
      ctx.font = `${sel ? '700' : '600'} ${L.compact ? 10 : 12}px system-ui, sans-serif`;
      ctx.fillText(label.toUpperCase(), lx, ly, Math.max(36, colW * 0.64));
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(235,240,250,0.45)';
      ctx.fillText(`${Math.round(v * 100)}%`, lx + colW, ly);
      ctx.textAlign = 'left';
      const by = ly + (L.compact ? 7 : 10);
      this.bars.push({ x: lx, y: by, w: colW, h: L.compact ? 7 : 8 });
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundPath(ctx, lx, by, colW, L.compact ? 7 : 8, 4);
      ctx.fill();
      ctx.fillStyle = muted ? 'rgba(235,240,250,0.28)' : (sel ? '#ff5fa2' : 'rgba(56,214,255,0.8)');
      roundPath(ctx, lx, by, Math.max(4, colW * v), L.compact ? 7 : 8, 4);
      ctx.fill();
    });

    // The browser won't let audio start until something is touched: without
    // saying so, whoever opens the menu first thinks it is broken.
    if (!L.short) {
      ctx.fillStyle = 'rgba(235,240,250,0.4)';
      ctx.font = `${L.compact ? '500 9px' : '500 12px'} system-ui, sans-serif`;
      ctx.fillText(ellipsisText(ctx, !audio || !audio.ready
        ? 'The browser turns audio on at the first click or key press.'
        : 'All sound ships with the game. Only the radio streams (R in a vehicle).', Math.max(60, w)),
      x, y + rows * rowH + (L.compact ? 10 : 12), Math.max(60, w));
    }
  }

  static get LEGEND() {
    return 'W/S pick a row · A/D volume · Enter mutes · ESC goes back';
  }
}
