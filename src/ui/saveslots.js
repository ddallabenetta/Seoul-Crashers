// The save slots. They have a file of their own because there are now two places to
// load from — the pause menu and the start menu (§5.18) — and they are the
// same list with the same keys: duplicating it would mean two lists that
// drift apart at the first change.
//
// The only difference between the two uses is whether you can *write*: not from the start menu,
// there is no game to save yet.
import { roundPath } from './hud.js';
import { won } from '../entities/shops.js';
import {
  ALL_SLOTS, AUTO_SLOT, AUTO_GENS, readSlot, writeSlot, clearSlot, describe, apply,
  slotLabel, autosaveOn, toggleAutosave,
} from '../core/save.js';
import { uiLayout, insideRect, ellipsisText } from './layout.js';

// Actions for a slot. `Save` always applies, the other two only on an occupied
// slot: A/D pick the column, W/S the row, Enter confirms.
const ACTIONS = [
  { id: 'save', label: 'Save' },
  { id: 'load', label: 'Load' },
  { id: 'wipe', label: 'Delete' },
];

// On the autosave card `Save` was a button greyed out by definition — the
// game writes it — and now that the autosave keeps three generations (§5.21) that
// place is used to scroll through them. Same length as the other row: moving from a
// manual slot to this one, the chosen column stays valid.
const AUTO_ACTIONS = [
  { id: 'older', label: 'Older' },
  { id: 'load', label: 'Load' },
  { id: 'wipe', label: 'Delete' },
];

// The fourth save (R4, `docs/storia/05-atto-3.md`): one more step of the autosave history, from the
// ferry back to the end of the game, in the pause menu only. It isn't in the browser's storage and
// it can't be loaded or deleted: it's the history's last generation, and it belongs to someone else.
const GHOST = AUTO_GENS;
const GHOST_YEARS = 12;

export class SaveSlots {
  constructor({ canSave = true } = {}) {
    this.canSave = canSave;
    this.slot = 0;
    this.action = canSave ? 0 : 1;
    // Overwriting or deleting takes two Enters: a slot holding an hour of
    // play is not lost to a key pressed by mistake.
    this.confirm = -1;
    this.hover = null;
    this.hitTargets = [];
    // Slots are read when the panel opens and after every action, not
    // every frame: `readSlot` does a `JSON.parse` of a few kB, and doing it four
    // times at sixty frames a second to draw four static cards is
    // wasteful.
    this.slots = [];
    this.autos = [];   // the autosave generations, 0 is the most recent
    this.gen = 0;      // the one the `AUTO` card is showing
    this.ghost = false; // whether the fourth save is in the history (`GHOST`)
  }

  /** Read from the game on every frame the panel lives: the flag is the story's, not the browser's. */
  sync(game) {
    this.ghost = this.canSave && !!game.missions?.flag('quarto');
    if (!this.ghost && this.gen === GHOST) this.gen = 0;
  }

  refresh() {
    this.slots = [];
    for (let i = 0; i < ALL_SLOTS; i++) this.slots.push(readSlot(i));
    this.autos = [];
    for (let g = 0; g < AUTO_GENS; g++) this.autos.push(readSlot(AUTO_SLOT, g));
    if (this.gen !== GHOST && !this.autos[this.gen]) this.gen = 0;
  }

  /** How many autosave generations really exist. */
  get autoCount() {
    return this.autos.filter(Boolean).length + (this.ghost ? 1 : 0);
  }

  /** Where the generation shown sits in the history, counting only the ones that exist. */
  get genIndex() {
    if (this.gen === GHOST) return this.autoCount - 1;
    return this.autos.slice(0, this.gen).filter(Boolean).length;
  }

  /** A card's save: for the autosave it is the generation shown. */
  data(i) {
    if (i === AUTO_SLOT && this.gen === GHOST) return this.ghost ? { ghost: true } : null;
    return i === AUTO_SLOT ? this.autos[this.gen] : this.slots[i];
  }

  actions(i) {
    return i === AUTO_SLOT ? AUTO_ACTIONS : ACTIONS;
  }

  /** True if there is at least one save to reopen. */
  get any() {
    return this.slots.some(Boolean) || this.autos.some(Boolean);
  }

  /**
   * W/S pick the slot, A/D the action, Enter confirms, F turns the
   * autosave on and off. Returns `'loaded'` in the frame in which a game was loaded:
   * whoever hosts the panel always has something to do afterwards (close itself).
   */
  update(game) {
    this.sync(game);
    const input = game.input;
    const audio = game.audio;
    const was = `${this.slot}/${this.action}`;
    const tapped = input.mouse.pressed
      ? this.hitTargets.find((r) => insideRect(input.mouse.x, input.mouse.y, r))
      : null;
    if (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')) {
      this.slot = (this.slot - 1 + ALL_SLOTS) % ALL_SLOTS;
    }
    if (input.wasPressed('KeyS') || input.wasPressed('ArrowDown')) {
      this.slot = (this.slot + 1) % ALL_SLOTS;
    }
    const cols = this.actions(this.slot).length;
    if (input.wasPressed('KeyD') || input.wasPressed('ArrowRight')) {
      this.action = (this.action + 1) % cols;
    }
    if (input.wasPressed('KeyA') || input.wasPressed('ArrowLeft')) {
      this.action = (this.action - 1 + cols) % cols;
    }
    if (tapped || (this.hover && input.mouse.pressed)) {
      const target = tapped || this.hover;
      this.slot = target.slot;
      this.action = target.action;
    }
    if (`${this.slot}/${this.action}` !== was) {
      this.confirm = -1;
      audio?.ui('move');
    }
    if (input.wasPressed('KeyF')) {
      const on = toggleAutosave();
      game.hud.toast(on ? 'Autosave on' : 'Autosave paused', 2);
      audio?.ui('ok');
    }
    const go = input.wasPressed('Space') || input.wasPressed('Enter')
      || !!tapped || (this.hover && input.mouse.pressed);
    if (!go) return null;
    return this.run(game);
  }

  /** Whether an action is possible on a slot. The game writes the `AUTO` card. */
  enabled(i, action) {
    if (action === 'save') return this.canSave && i !== AUTO_SLOT;
    if (action === 'older') return this.autoCount > 1;
    if (action === 'wipe' && this.data(i)?.ghost) return false;
    return !!this.data(i);
  }

  /** A card's name in messages: the autosave also says which generation. */
  label(i) {
    if (i !== AUTO_SLOT || this.autoCount < 2) return slotLabel(i);
    return `${slotLabel(i)} ${this.genIndex + 1}/${this.autoCount}`;
  }

  run(game) {
    const i = this.slot;
    const action = this.actions(i)[this.action].id;
    const audio = game.audio;
    if (!this.enabled(i, action)) {
      const why = action === 'save' ? 'nothing to save yet'
        : action === 'older' ? 'only one so far'
          : 'empty';
      game.hud.toast(`${this.label(i)}: ${why}`, 1.8);
      audio?.ui('deny');
      return null;
    }
    // Scrolling the history loses nothing and asks for no confirmation: it jumps to the
    // next occupied generation, which is always older than the one shown.
    if (action === 'older') {
      const steps = AUTO_GENS + (this.ghost ? 1 : 0);
      for (let n = 1; n <= steps; n++) {
        const g = (this.gen + n) % steps;
        if (g !== GHOST && !this.autos[g]) continue;
        this.gen = g;
        break;
      }
      this.confirm = -1;
      audio?.ui('move');
      return null;
    }
    // Confirmation only where something is lost: saving to an empty slot doesn't need it.
    if ((action === 'wipe' || (action === 'save' && this.slots[i])) && this.confirm !== this.action) {
      this.confirm = this.action;
      audio?.ui('move');
      return null;
    }
    this.confirm = -1;
    if (action === 'save') {
      const ok = writeSlot(i, game);
      this.refresh();
      game.hud.toast(ok ? `Game saved to ${slotLabel(i).toLowerCase()}` : 'The browser won\'t allow saving', 2.4);
      audio?.ui(ok ? 'ok' : 'deny');
      return null;
    }
    if (action === 'wipe') {
      const what = this.label(i);
      clearSlot(i, i === AUTO_SLOT ? this.gen : 0);
      this.refresh();
      game.hud.toast(`${what} deleted`, 2);
      audio?.ui('ok');
      return null;
    }
    if (this.data(i).ghost) {
      game.hud.toast('This game is still in progress.', 3.2);
      audio?.ui('deny');
      return null;
    }
    apply(game, this.data(i));
    audio?.ui('ok');
    game.hud.toast(`${this.label(i)} loaded`, 2.6);
    return 'loaded';
  }

  /**
   * The fourth save's card: a name and a date, nothing else that a save says. Showing it is the
   * fact Kkachi's call 22 waits for.
   */
  ghostCard(game) {
    game.kkachi?.mark('quarto', game);
    const at = new Date();
    at.setFullYear(at.getFullYear() - GHOST_YEARS);
    return { place: '서재민', clock: '', money: null, stars: 0, at };
  }

  /**
   * One card per slot. Each says where you were, what time it was and how much you had on you:
   * without those three lines a slot is a date, and between two games you can't
   * tell which is which.
   */
  draw(ctx, game, x, y, w, h, active = true, L = null) {
    this.sync(game);
    L = L || uiLayout(game.camera.viewW, game.camera.viewH, game);
    const mx = game.input.mouse.x;
    const my = game.input.mouse.y;
    this.hover = null;
    this.hitTargets.length = 0;
    const gap = 10;
    const visibleCount = L.compact && h < 170 ? 1 : L.compact && h < 270 ? 2 : ALL_SLOTS;
    const visibleSlots = [];
    const start = visibleCount === ALL_SLOTS
      ? 0
      : Math.max(0, Math.min(this.slot - Math.floor(visibleCount / 2), ALL_SLOTS - visibleCount));
    for (let n = 0; n < visibleCount; n++) visibleSlots.push(start + n);
    const cardH = L.compact
      ? Math.max(64, Math.min(100, (h - gap * (visibleCount - 1)) / visibleCount))
      : Math.min(112, (h - 30 - gap * (ALL_SLOTS - 1)) / ALL_SLOTS);
    ctx.textAlign = 'left';
    for (let vi = 0; vi < visibleSlots.length; vi++) {
      const i = visibleSlots[vi];
      const cy = y + vi * (cardH + gap);
      const sel = active && i === this.slot;
      ctx.fillStyle = sel ? 'rgba(255,95,162,0.10)' : 'rgba(255,255,255,0.04)';
      roundPath(ctx, x, cy, w, cardH, 8);
      ctx.fill();
      if (sel) {
        ctx.fillStyle = '#ff5fa2';
        ctx.fillRect(x, cy, 3, cardH);
      }

      const data = this.data(i);
      ctx.fillStyle = sel ? '#ffffff' : 'rgba(235,240,250,0.6)';
      ctx.font = `${L.compact ? '700 11px' : '700 13px'} system-ui, sans-serif`;
      const name = this.label(i);
      ctx.fillText(ellipsisText(ctx, name, w * 0.48), x + (L.compact ? 12 : 18), cy + (L.compact ? 18 : 24), w * 0.48);
      if (i === AUTO_SLOT) {
        // The label changes width with the generation shown: it is measured
        // with the font it was written in, not the one that comes after.
        const after = x + 30 + ctx.measureText(name).width;
        const on = autosaveOn();
        ctx.fillStyle = on ? 'rgba(90,220,150,0.9)' : 'rgba(235,240,250,0.3)';
        ctx.font = `${L.compact ? '600 9px' : '600 11px'} system-ui, sans-serif`;
        ctx.fillText(on ? '· ON  (F)' : '· PAUSED  (F)', after, cy + (L.compact ? 18 : 24), w - (after - x) - 12);
      }

      if (!data) {
        ctx.fillStyle = 'rgba(235,240,250,0.32)';
        ctx.font = `${L.compact ? '500 10px' : '500 13px'} system-ui, sans-serif`;
        ctx.fillText('empty', x + (L.compact ? 12 : 18), cy + (L.compact ? 38 : 48));
      } else {
        const d = data.ghost ? this.ghostCard(game) : describe(data, game);
        ctx.textAlign = 'right';
        ctx.fillStyle = 'rgba(235,240,250,0.35)';
        ctx.font = `${L.compact ? '500 9px' : '500 11px'} system-ui, sans-serif`;
        ctx.fillText(d.at.toLocaleString('en-US', {
          day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
          // The only card that needs the year: twelve years is what it says.
          ...(data.ghost ? { year: 'numeric' } : {}),
        }), x + w - (L.compact ? 12 : 18), cy + (L.compact ? 18 : 24));
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(235,240,250,0.72)';
        ctx.font = `${L.compact ? '600 11px' : '600 14px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
        ctx.fillText(ellipsisText(ctx, d.place, w * 0.62), x + (L.compact ? 12 : 18), cy + (L.compact ? 36 : 46), w * 0.62);
        ctx.fillStyle = 'rgba(235,240,250,0.42)';
        ctx.font = `${L.compact ? '500 9px' : '500 12px'} system-ui, sans-serif`;
        ctx.fillText(d.clock, x + (L.compact ? 12 : 18), cy + (L.compact ? 50 : 64));
        ctx.fillStyle = '#ffd23f';
        ctx.font = `${L.compact ? '700 10px' : '700 13px'} system-ui, sans-serif`;
        if (d.money !== null) ctx.fillText(won(d.money), x + (L.compact ? 12 : 18), cy + (L.compact ? 62 : 84));
        if (d.stars) {
          ctx.fillStyle = '#ff5fa2';
          ctx.fillText('★'.repeat(d.stars), x + (L.compact ? 76 : 122), cy + (L.compact ? 62 : 84));
        }
      }

      // Buttons: always all three, but greyed out where they make no sense. Hiding them
      // would make the row jump between a full slot and an empty one.
      const acts = this.actions(i);
      let bx = x + w - 16;
      for (let a = acts.length - 1; a >= 0; a--) {
        const act = acts[a];
        const on = this.enabled(i, act.id);
        ctx.font = `${L.compact ? '700 9px' : '700 12px'} system-ui, sans-serif`;
        const bw = ctx.measureText(act.label.toUpperCase()).width + 22;
        const bh = L.compact ? 21 : 25;
        const bxx = bx - bw;
        const byy = cy + cardH - bh - 11;
        const hot = mx >= bxx && mx <= bxx + bw && my >= byy && my <= byy + bh;
        if (on && active) {
          const hitPad = Math.max(0, (44 - bh) / 2);
          this.hitTargets.push({ x: bxx, y: byy - hitPad, w: bw, h: Math.max(44, bh), slot: i, action: a });
        }
        if (hot && on && active) this.hover = { slot: i, action: a };
        const cur = sel && a === this.action;
        const asking = cur && this.confirm === a;
        ctx.fillStyle = asking ? 'rgba(255,95,162,0.85)'
          : cur ? 'rgba(56,214,255,0.22)' : 'rgba(255,255,255,0.06)';
        roundPath(ctx, bxx, byy, bw, bh, 6);
        ctx.fill();
        if (cur) {
          ctx.strokeStyle = asking ? '#ffffff' : 'rgba(56,214,255,0.8)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.fillStyle = !on ? 'rgba(235,240,250,0.22)' : asking ? '#0b0d11' : cur ? '#ffffff' : 'rgba(235,240,250,0.6)';
        ctx.textAlign = 'center';
        ctx.fillText(ellipsisText(ctx, act.label.toUpperCase(), bw - 8), bxx + bw / 2, byy + (L.compact ? 14 : 16), bw - 8);
        ctx.textAlign = 'left';
        bx = bxx - 8;
      }
    }

    // The confirmation prompt goes here and not inside the button: changing its
    // label would change its width, and the rows would jump.
    if (this.confirm >= 0 && active) {
      ctx.fillStyle = '#ff5fa2';
      ctx.font = `${L.compact ? '700 10px' : '700 12px'} system-ui, sans-serif`;
      const what = this.actions(this.slot)[this.confirm].id === 'save' ? 'overwrite' : 'delete';
      ctx.fillText(
        ellipsisText(ctx, `Press Enter again to ${what} ${this.label(this.slot).toLowerCase()}`, w),
        x, Math.min(y + h - 4, y + visibleCount * (cardH + gap) + 8), w
      );
    }
  }
}
