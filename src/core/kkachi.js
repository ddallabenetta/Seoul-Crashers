// 까치 — station `91.45`.
//
// Seoul Crashers' “codec”, and the only voice in the game that isn't in the
// room. This file **knows nothing of what Kkachi says**: just as
// `core/missions.js` knows no mission, there isn't a single line here.
// The lines are in `story/kkachi.js`, which is the only place they belong.
//
// The six rules of the script (`docs/storia/07-radio-kkachi.md`) are wired in here,
// because they hold for all twenty-four calls and for all the service
// lines:
//
//   1. **they exist only in a car, on frequency `91.45`.** On foot, inside a
//      shop, on the metro or in a cell they don't speak, and it isn't a technical limit to
//      work around: it's the character (`canSpeak`);
//   2. **whoever doesn't switch on the radio never hears a word.** No warning,
//      no exclamation mark: if the station isn't tuned in, what
//      Kkachi would have said expires and nobody says it;
//   5. **interrupted call = lost call.** Getting out of the car or changing
//      station closes it and never queues it again — `done` is written
//      at the start, not at the end, and it's the only way to make that true even for
//      whoever reloads;
//   6. **the real radio always wins.** Kkachi doesn't talk over anyone and doesn't lower
//      anyone: they wait for the dial to come back to `91.45`.
//
// **A line is a function that says yes, not an `if` scattered through the engine.** The
// game already emits every fact needed (`core/events.js`); a call is
// a predicate that reads them, and the table is checked every half second while
// driving. Adding one is a line in `story/kkachi.js` and nothing else.
//
// **The world doesn't stop for a line.** Kkachi speaks while you drive: no
// mode in `core/modes.js`, no key to advance, the lines scroll by
// themselves at reading speed. It's the difference between a radio and a cutscene, and it's
// the reason this system looks nothing like `ui/dialogue.js`.

/** The frequency. It's also the name the station has on the dial. */
export const FREQ = '91.45';

// How often the table's predicates are checked. Half a second: a
// call that triggers “when you get onto the bridge” must not arrive when you're
// already on the other side, and a hundred predicates twice a second don't register.
const POLL = 0.5;
// How long a line stays on screen: a base plus the time to read it. These are
// `ui/text.js`'s numbers eyeballed on a long line — whoever retouches them should
// do it on the longest line in the script, not the shortest.
const READ_BASE = 1.9;
const READ_PER_CHAR = 0.042;
const READ_MIN = 2.4;
const READ_MAX = 9;
// The hiss between two lines. Without it, two lines in a row look like a panel.
const GAP = 0.45;
// The tail of hiss after the last line: it's what makes you feel the
// station stays on even when nobody is speaking.
const TAIL = 1.1;
// How long getting into a car counts for the service lines. Beyond these
// seconds it's no longer “just got in”, and silence is better.
const BOARD_WINDOW = 12;
// How long they stay quiet between any two service lines. A hundred repetitions
// forgive a flat line and don't forgive a radio that never stops.
const SERVICE_REST = 75;
// How long a direct story line lives if the radio is off. Once expired,
// nobody says it: it's rule 2, and it holds for the plot too.
const DIRECT_LIFE = 240;

/** How long a line lasts on screen. A silence declares its own duration. */
function lineTime(line) {
  if (!line) return 0;
  if (line.hold) return line.hold;
  const n = (line.text || '').length;
  return Math.min(READ_MAX, Math.max(READ_MIN, READ_BASE + n * READ_PER_CHAR));
}

/**
 * A predicate must not be able to switch the game off. A badly written line
 * silences itself and shows up in the console, as for the bus subscribers.
 */
function truthy(fn, game, k) {
  if (!fn) return true;
  try {
    return !!fn(game, k);
  } catch (err) {
    console.error('[kkachi] predicate failed:', err);
    return false;
  }
}

function resolve(v, game, k) {
  return typeof v === 'function' ? v(game, k) : v;
}

export class KkachiSystem {
  constructor() {
    /** The twenty-four conversations. Each one plays only once in the whole game. */
    this.calls = [];
    /** The service lines: a single line each, and they repeat. */
    this.service = [];
    /** Calls already played — **heard or lost**: rule 5 doesn't distinguish. */
    this.done = new Set();
    /** How many were heard in full. Twenty out of twenty-four is ending C. */
    this.heard = 0;
    /** How many were lost halfway. It appears in the end credits and nowhere else. */
    this.missed = 0;

    this.marks = new Map();   // recent facts about the world: tag -> { t, v }
    this.call = null;         // the conversation in progress
    this.line = null;         // the line on screen, or `null` (hiss)
    this.direct = [];         // story lines waiting for their moment
    this.shown = 0;           // how long the box has been on screen: needed for the fade
    this.tail = 0;            // tail of hiss after the last line
    this.idleT = 0;           // how long they've been stationary with the engine running
    this.boardT = 0;          // how long Kkachi has been able to speak: it's “how long since getting in”
    this.serviceT = SERVICE_REST;
    this._poll = 0;
    this._last = null;        // the last service line: not said twice in a row
    this._cool = new Map();   // service id -> when it was said
    this.quiet = null;        // (game) => true while the story wants only static on 91.45
  }

  // --- registration ------------------------------------------------------------

  register(rows) {
    for (const r of rows) this.calls.push(r);
  }

  registerService(rows) {
    for (const r of rows) this.service.push(r);
  }

  /**
   * What the world has just done. `story/kkachi.js` writes it from the bus, and the
   * predicates read it with `since`: it's how “first car theft with
   * witnesses” stays a predicate instead of becoming a separate trigger.
   */
  mark(tag, game, value = null) {
    this.marks.set(tag, { t: game.time, v: value });
  }

  /** How many seconds since that fact. `Infinity` if it never happened. */
  since(tag, game) {
    const m = this.marks.get(tag);
    return m ? game.time - m.t : Infinity;
  }

  value(tag) {
    return this.marks.get(tag)?.v ?? null;
  }

  // --- state --------------------------------------------------------------------

  get talking() {
    return !!this.call;
  }

  /** The box is on screen: there's a line, or the tail of hiss. */
  get visible() {
    return !!this.call || this.tail > 0;
  }

  get stats() {
    return {
      ascoltate: this.heard, perse: this.missed, andate: this.done.size,
      inCorso: this.call ? this.call.id || 'servizio' : null,
      riga: this.line ? this.line.text || '(silenzio)' : null,
      inCoda: this.direct.length,
    };
  }

  /**
   * Rule 1 and rule 6 in a single function. **If this turns false while
   * a call is in progress, the call is lost** (rule 5): that's why
   * there's nothing in here that depends on an open menu or the world being paused —
   * those things pause, they don't interrupt.
   */
  canSpeak(game) {
    if (!game.started || game.indoors) return false;
    const pl = game.player;
    if (pl.dying || pl.onFoot || !pl.vehicle || pl.vehicle.dead) return false;
    // With someone on board the radio doesn't talk (`core/passenger.js`): 까치 keeps company with whoever is alone.
    if (game.passenger?.aboard) return false;
    // A stretch of story where the station is static only (Jeju, Act III): the story says when.
    if (this.quiet?.(game)) return false;
    return !!game.radio?.isKkachi;
  }

  /** The box scrolls only if the world runs: an open menu pauses it. */
  canRun(game) {
    return game.mode.worldRuns && !game.dialogue?.active && !game.cutscene?.active;
  }

  // --- story lines -----------------------------------------------------------------

  /**
   * A line written by a mission. It doesn't count towards the hidden ending — the
   * twenty-four are others — and it expires if the radio stays off: whoever doesn't switch it on
   * hears nothing, not even the plot (rule 2).
   */
  say(game, lines, opts = {}) {
    this.direct.push({
      id: opts.id || null,
      lines: Array.isArray(lines) ? lines : [lines],
      counts: false,
      until: game.time + (opts.life ?? DIRECT_LIFE),
    });
  }

  // --- loop ------------------------------------------------------------------------

  update(dt, game) {
    const speak = this.canSpeak(game);
    // Got out of the car or changed station: the conversation doesn't resume.
    if (this.call && !speak) this.lose(game);
    if (!speak) {
      // “Just got in” is the moment Kkachi can speak again, and there are
      // two: the car door and the dial. Counting them separately would mean two
      // bus subscriptions to learn something this line already knows.
      this.boardT = 0;
      this.idleT = 0;
      this.tail = 0;
      this.shown = 0;
      return;
    }
    if (!this.canRun(game)) return;

    this.shown += dt;
    this.boardT += dt;
    this.serviceT += dt;
    if (this.tail > 0) this.tail = Math.max(0, this.tail - dt);
    const v = game.player.vehicle;
    // Stationary with the engine running: it's one of the service lines, and the only one that
    // needs a stopwatch instead of a fact.
    if (Math.abs(v.speed) < 8) this.idleT += dt;
    else this.idleT = 0;

    if (this.call) { this.step(dt, game); return; }

    this._poll -= dt;
    if (this._poll > 0) return;
    this._poll = POLL;
    if (this.pickDirect(game)) return;
    // With stars on you Kkachi keeps quiet: the chase already has its music (§5.19),
    // and commenting on it would be the one thing the character never does. A
    // conversation already started, however, carries on — it wasn't commenting on anything.
    if (game.wanted?.level > 0) return;
    if (this.pickCall(game)) return;
    this.pickService(game);
  }

  /** Story lines come before everything, and expire by themselves. */
  pickDirect(game) {
    while (this.direct.length) {
      const d = this.direct.shift();
      if (d.until < game.time) continue;
      this.begin(d, game);
      return true;
    }
    return false;
  }

  pickCall(game) {
    for (const r of this.calls) {
      if (this.done.has(r.id)) continue;
      if (!truthy(r.when, game, this)) continue;
      this.begin({ id: r.id, lines: resolve(r.lines, game, this), counts: true }, game);
      return true;
    }
    return false;
  }

  /**
   * One line out of twelve, **chosen by the first condition that is true**. The order
   * of the table *is* the priority, and the same one is never said twice in a row:
   * these are lines the player hears a hundred times, and the second identical to the
   * first is the one that makes them switch the radio off.
   */
  pickService(game) {
    if (this.serviceT < SERVICE_REST) return false;
    let fallback = null;
    for (const r of this.service) {
      // The twelve for getting in apply only right after getting in; the others (the cell, the
      // engine running for two minutes, the network not being there) have their own wait.
      if (r.boarding && this.boardT > BOARD_WINDOW) continue;
      const cool = this._cool.get(r.id);
      if (cool !== undefined && game.time - cool < (r.rest ?? SERVICE_REST)) continue;
      if (!truthy(r.when, game, this)) continue;
      if (r.id === this._last) { fallback = fallback || r; continue; }
      return this.speakService(r, game);
    }
    return fallback ? this.speakService(fallback, game) : false;
  }

  speakService(row, game) {
    const text = resolve(row.line, game, this);
    if (!text) return false;
    this._last = row.id;
    this._cool.set(row.id, game.time);
    this.serviceT = 0;
    // The getting-in has been spent: without this line, staying stationary twelve seconds
    // with the engine running would bring out a second getting-in line.
    this.boardT = BOARD_WINDOW + 1;
    this.begin({ id: null, lines: [{ kkachi: true, text }], counts: false }, game);
    return true;
  }

  begin(spec, game) {
    this.call = { id: spec.id, lines: spec.lines.filter(Boolean), i: 0, t: 0, gap: 0, counts: !!spec.counts };
    // **It's marked at once, not at the end.** An interrupted call is a lost
    // call (rule 5), and marking it afterwards would mean queuing it again at the first
    // traffic light — that is, the opposite of what the script asks.
    if (spec.id) this.done.add(spec.id);
    this.line = this.call.lines[0] || null;
    this.call.t = 0;
    this.call.dur = lineTime(this.line);
    this.shown = 0;
    this.tail = 0;
    game.audio?.squelch(true);
    game.emit('kkachiStart', spec.id);
  }

  step(dt, game) {
    const c = this.call;
    if (c.gap > 0) {
      c.gap -= dt;
      if (c.gap > 0) return;
      this.line = c.lines[c.i];
      c.dur = lineTime(this.line);
      c.t = 0;
      return;
    }
    c.t += dt;
    if (c.t < c.dur) return;
    c.i++;
    if (c.i >= c.lines.length) { this.end(game); return; }
    this.line = null;
    c.gap = GAP;
  }

  end(game) {
    const c = this.call;
    if (c.counts) this.heard++;
    this.call = null;
    this.line = null;
    this.tail = TAIL;
    game.audio?.squelch(false);
    game.emit('kkachiEnd', c.id, false);
  }

  lose(game) {
    const c = this.call;
    if (c.counts) this.missed++;
    this.call = null;
    this.line = null;
    this.tail = 0;
    this.shown = 0;
    game.emit('kkachiEnd', c.id, true);
  }

  // --- saving ------------------------------------------------------------------------

  /**
   * The save holds **the calls played and the two counts**, not the predicates:
   * which were true is a matter of an instant, and the recent facts (`marks`) deliberately
   * don't survive a load — resuming a game must not trigger
   * the car-theft line from three days ago.
   */
  snapshot() {
    return { done: [...this.done], heard: this.heard, missed: this.missed };
  }

  restore(data) {
    this.reset();
    const d = data || {};
    for (const id of d.done || []) this.done.add(id);
    this.heard = d.heard || 0;
    this.missed = d.missed || 0;
  }

  reset() {
    this.done.clear();
    this.marks.clear();
    this.direct.length = 0;
    this.heard = 0;
    this.missed = 0;
    this.call = null;
    this.line = null;
    this.shown = 0;
    this.tail = 0;
    this.idleT = 0;
    this.boardT = 0;
    this.serviceT = SERVICE_REST;
    this._poll = 0;
    this._last = null;
    this._cool.clear();
  }
}
