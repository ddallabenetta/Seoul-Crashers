// The passenger: someone in the car who talks while you drive.
//
// M9 is a mission made of a conversation (`docs/storia/05-atto-3.md`): Chun-sik gets in, and
// for four hundred kilometres he talks. It isn't `ui/dialogue.js` — that freezes the world and waits for
// a key, and a man telling a story from thirty years ago at two hundred an hour waits for nobody —
// and it isn't 까치: the radio has its dial, its frequency and its six rules. This is the
// third way the game makes someone talk, and the simplest: a queue of lines that
// scrolls on its own at reading speed, **only if the driver is really in the car**.
//
// This file knows little, and doesn't know who anybody is:
//
//   · **it only talks if the player is in a land vehicle.** Out of the car, the queue
//     stops where it is; back in, it resumes. A line spoken into the void has not been spoken;
//   · **a phone call** (`phone: true`) is the same queue without the car-door
//     constraint: the laugh in M10 arrives on a boat, and the phone can be heard anywhere;
//   · **`hush` silences everything else** — the chase music, the real radio — because
//     M9's confession must be told “without a panel, without music, with the car at two hundred”;
//   · **Kkachi goes quiet with someone on board** (`core/kkachi.js`, `canSpeak`): call 17
//     triggers “alone” for this reason. It is not a new rule for the character, it is the first one.
//
// The state doesn't go into the save: the phase that drives it lives in the mission's notebook, and
// resuming means starting again **from the stretch** (it is M9's only penalty, §5.43).
import { VEHICLE_TYPES } from '../render/sprites.js';

/** How long a line stays on screen: a base plus the time to read it. */
const BASE = 1.7;
const PER_CHAR = 0.04;
const MIN = 2.2;
const MAX = 8;
/** The pause between two lines. */
const GAP = 0.5;

function lineTime(line) {
  if (line.hold) return line.hold;
  const n = (line.text || '').length;
  return Math.min(MAX, Math.max(MIN, BASE + n * PER_CHAR));
}

export class PassengerSystem {
  constructor() {
    this.reset();
  }

  reset() {
    /** Who is on board, or `null`. There is one: like the blip and like tailing. */
    this.who = null;
    this.hangul = null;
    this.queue = [];
    this.line = null;
    this.last = null;
    this.t = 0;
    this.dur = 0;
    this.gap = 0;
    /** Silences music and radio: M9's confession. */
    this.hush = false;
    this.shown = 0;
    this.tail = 0;
  }

  get aboard() {
    return !!this.who;
  }

  get talking() {
    return !!this.line || this.queue.length > 0;
  }

  /** Got in. The lines they still had to say don't survive a change of passenger. */
  board(who, hangul = null) {
    this.reset();
    this.who = who;
    this.hangul = hangul;
  }

  /** Got out. */
  alight() {
    this.reset();
  }

  /**
   * Queues lines: `{ who?, text, hold? }`. The name is the passenger's if missing.
   * `phone` makes them audible outside a car too (Jae-min's phone), `front` puts them
   * before everything else — the stretch that starts again doesn't wait for the old one.
   */
  say(lines, opts = {}) {
    const rows = (Array.isArray(lines) ? lines : [lines]).map((l) => ({
      who: l.who || this.who, text: l.text, hold: l.hold || 0, phone: !!(opts.phone || l.phone),
    }));
    if (opts.front) { this.queue.length = 0; this.line = null; this.gap = 0; }
    this.queue.push(...rows);
  }

  /** What is left to say (the current line included), in the shape of `ui/dialogue.js`. */
  pending() {
    const out = this.line ? [this.line] : [];
    return out.concat(this.queue).map((l) => ({ who: l.who, text: l.text }));
  }

  clear() {
    this.queue.length = 0;
    this.line = null;
    this.gap = 0;
    this.tail = 0;
  }

  /**
   * Can it talk in this frame? The car door and the world running: an open menu, a dialogue or
   * a panel pause the line, they don't lose it.
   */
  canRun(game, line) {
    if (!game.started || game.indoors || !game.mode.worldRuns) return false;
    if (game.dialogue?.active || game.cutscene?.active) return false;
    const pl = game.player;
    if (pl.dying) return false;
    if (line?.phone) return true;
    const v = pl.vehicle;
    const spec = v && VEHICLE_TYPES[v.kind];
    return !!spec && !pl.onFoot && !v.dead && !spec.marine && !spec.air;
  }

  update(dt, game) {
    if (this.tail > 0) this.tail = Math.max(0, this.tail - dt);
    const next = this.line || this.queue[0];
    if (!next || !this.canRun(game, next)) return;
    this.shown += dt;
    if (this.gap > 0) { this.gap -= dt; return; }
    if (!this.line) {
      this.line = this.queue.shift();
      this.t = 0;
      this.dur = lineTime(this.line);
      this.shown = 0;
      return;
    }
    this.t += dt;
    if (this.t < this.dur) return;
    this.last = this.line;
    this.line = null;
    this.gap = GAP;
    // An emptied queue leaves the line on screen a moment longer: vanishing in the frame in which
    // the last word ends would mean not having read it.
    this.tail = this.queue.length ? 0 : 0.5;
    this.shown = 0;
  }

  get visible() {
    return !!this.line || this.tail > 0;
  }
}
