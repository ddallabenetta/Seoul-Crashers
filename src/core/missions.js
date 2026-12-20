// The mission framework: phases, blips, resuming.
//
// This file **knows nothing about the campaign**, just as `ui/cutscene.js` knows nothing
// about “12년”: it receives definitions and runs them. What the plot knows lives
// entirely under `src/story/`, and that's the only place it belongs (§3).
//
// Three decisions taken with the user (`docs/storia/08-domande-aperte.md`) are
// wired in here and not in the missions, because they hold for all twelve:
//
//   · **a single blip**, on the mission in progress — not a list of errands
//     on the map. The marker always has the same id, so `setMarker`
//     *moves* it instead of piling them up (§5.27);
//   · **failure restarts from the last phase**, not from the mission. Dying or
//     getting arrested re-enters the current phase, with its blips and its points
//     put back as it had found them;
//   · **cutscenes are never seen twice.** Whoever resumes a phase doesn't
//     get the panels again, and neither does whoever reloads: `seen` is in the save.
//
// **A phase is a function that sets the table, not a loop that checks.** `enter`
// puts down blips, points and bus subscriptions; from then on the phase sleeps until
// the fact it was waiting for happens. `tick` exists for the few conditions an
// event can't express (having arrived somewhere), and for those alone.
//
// **Everything a phase sets up is taken down by itself.** `ctx.on` and
// `ctx.point` are undone on the phase change: without that, a mission resumed three times
// would leave three subscribers on the same event and the third pledge would collect
// itself.
import { dist } from './math.js';

/** The blip's id. Only one, and that's the point: the decision is “one mission at a time”. */
export const MARKER = 'mission';

// How close you need to be to a point for the hint to appear. It's as wide
// as a shop door (`DOOR_REACH` in `shops.js`) for the same reason:
// any narrower and you circle the target without finding it.
const POINT_REACH = 58;

export class MissionSystem {
  constructor() {
    this.defs = new Map();
    /** The mission in progress, or `null`. There's **one**: the blip is one. */
    this.active = null;
    this.phase = 0;
    /** The notebook of the mission in progress: what the phases tell each other. */
    this.state = {};
    this.done = new Set();       // finished missions
    this.seen = new Set();       // panel sequences already seen
    this.flags = new Set();      // story facts that outlive the mission
    this.subs = [];              // unsubscribers of the current phase
    this.points = [];            // interactive points of the current phase
    this.actions = [];           // those within reach, rebuilt every frame for the HUD
    this.hint = null;            // the line the HUD shows below the title
    // Points that belong to no phase: the “visits that change” (Jo after M6) are
    // there at any moment, with or without a mission in progress. They aren't taken down on a phase
    // change, and `when` says when they apply.
    this.fixed = [];
    // Whoever has to redo something after a load (defining a character that a
    // finished mission had set up): `prepare` runs only for the mission in progress.
    this.restoreHooks = [];
    // A mission that wants silence (M12's tower): `music.direct` reads it, and nothing else does.
    this.hush = false;
  }

  register(def) {
    this.defs.set(def.id, def);
    return def;
  }

  /** An interactive point outside the phases. Returns the function that removes it. */
  standing(p) {
    this.fixed.push(p);
    return () => {
      const i = this.fixed.indexOf(p);
      if (i >= 0) this.fixed.splice(i, 1);
    };
  }

  /** `fn(game)` runs after every `restore`, with `done` already filled. */
  afterRestore(fn) {
    this.restoreHooks.push(fn);
  }

  /**
   * The game's two defeats re-enter the current phase. It subscribes to
   * `respawn` and `busted` instead of `playerDeath` because when they arrive the
   * player **has already been moved**: re-entering earlier would mean setting up
   * the phase around a corpse.
   */
  attach(game) {
    game.on('respawn', () => this.replay(game));
    // As a rule an arrest puts you back into the phase. **A phase that asks for it** (M7: getting
    // arrested *is* the objective) takes it itself: `busted(ctx)` decides whether to move on.
    game.on('busted', () => {
      const ph = this.phaseDef;
      if (this.active && ph?.busted) ph.busted(this.context(game));
      else this.replay(game);
    });
  }

  get def() {
    return this.active ? this.defs.get(this.active) : null;
  }

  get phaseDef() {
    return this.def?.phases[this.phase] || null;
  }

  isDone(id) { return this.done.has(id); }
  flag(name) { return this.flags.has(name); }
  setFlag(name, on = true) { if (on) this.flags.add(name); else this.flags.delete(name); }

  // --- life cycle ---------------------------------------------------------------

  start(id, game, phase = 0) {
    const def = this.defs.get(id);
    if (!def || this.active) return false;
    this.active = id;
    this.phase = phase;
    this.state = {};
    if (def.prepare) def.prepare(game);
    game.emit('missionStart', id);
    this.enterPhase(game);
    return true;
  }

  /**
   * Next phase. It isn't called from `enter` (a phase would be set up only to be
   * taken down in the same frame): a phase ends from an event or from `tick`.
   */
  advance(game) {
    if (!this.active) return;
    this.leavePhase(game);
    this.phase++;
    if (this.phase >= this.def.phases.length) this.complete(game);
    else this.enterPhase(game);
  }

  /**
   * Jumps to a phase **by id**, going back or forward. It's for whoever has a
   * failure that isn't “try again from here” (M6: the archive closed until tomorrow, M7: the pound
   * is closed for tonight). Like `advance`, it isn't called from `enter`.
   */
  goto(game, id) {
    if (!this.active) return false;
    const i = this.def.phases.findIndex((p) => p.id === id);
    if (i < 0) return false;
    this.leavePhase(game);
    this.phase = i;
    this.enterPhase(game);
    return true;
  }

  /** Resuming from the last phase: you re-enter where you were, not from scratch. */
  replay(game) {
    if (!this.active) return;
    this.leavePhase(game);
    this.enterPhase(game);
  }

  complete(game) {
    const id = this.active;
    const def = this.def;
    this.leavePhase(game);
    this.active = null;
    this.phase = 0;
    this.state = {};
    this.done.add(id);
    game.clearMarker(MARKER);
    if (def?.finish) def.finish(game);
    game.emit('missionDone', id);
  }

  /** The mission is interrupted and not finished: only `newGame` and the tests need it. */
  abandon(game) {
    if (!this.active) return;
    this.leavePhase(game);
    this.active = null;
    this.phase = 0;
    this.state = {};
    game.clearMarker(MARKER);
  }

  /**
   * The event is sent **before** setting up, and it isn't a detail: a phase
   * made only of already-seen panels closes inside its own `enter` (panels aren't
   * seen again, so `onDone` is immediate), and the next phase enters nested inside
   * this one. Sending the event afterwards, the old phase's would arrive **after**
   * the new one's — that is, in the wrong order. It happens on every
   * load that resumes on an already-seen ending.
   */
  enterPhase(game) {
    const ph = this.phaseDef;
    if (!ph) return;
    this.hint = ph.hint || null;
    game.emit('missionPhase', this.active, ph.id);
    if (ph.enter) ph.enter(this.context(game));
  }

  leavePhase(game) {
    const ph = this.phaseDef;
    if (ph?.leave) ph.leave(this.context(game));
    for (const off of this.subs) off();
    this.subs.length = 0;
    this.points.length = 0;
    this.actions.length = 0;
    this.hint = null;
  }

  // --- the context passed to phases ---------------------------------------------

  /**
   * What a phase can do. It's rebuilt on every call and is a handful
   * of closures: it costs nothing, and in return a phase never holds a reference to
   * this object longer than the call in which it received it — which is what
   * stops a dead phase from moving the next one's blip.
   */
  context(game) {
    return {
      game,
      state: this.state,
      /** Bus subscription that is undone on the phase change. */
      on: (name, fn) => { this.subs.push(game.on(name, fn)); },
      /** The blip. One, and it moves. */
      mark: (x, y, opts = {}) => game.setMarker(MARKER, x, y, { color: '#ffd23f', ...opts }),
      unmark: () => game.clearMarker(MARKER),
      point: (p) => { this.points.push(p); return p; },
      drop: (id) => {
        const i = this.points.findIndex((p) => p.id === id);
        if (i >= 0) this.points.splice(i, 1);
      },
      toast: (text, seconds = 3.4) => game.hud.toast(text, seconds),
      /**
       * A line on `91.45` (§5.32). **It isn't a toast with another face**:
       * only whoever has the radio on at 까치's frequency hears it, and if they haven't
       * switched it on nobody hears it. A phase that depends on one must be written
       * so that it closes anyway — Kkachi comments, they don't command.
       */
      radio: (lines, opts) => game.kkachi.say(game, lines, opts),
      /** The HUD line below the mission title. */
      say: (text) => { this.hint = text; },
      /** A street dialogue: world paused, advanced by hand. */
      talk: (lines, onDone = null) => game.dialogue.play(game, lines, onDone),
      /** Panels. If they've already been seen they aren't seen again, and we carry straight on. */
      panels: (id, seq, onDone = null) => {
        if (this.seen.has(id)) { if (onDone) onDone(game, true); return; }
        this.seen.add(id);
        game.cutscene.play(game, seq, id, onDone);
      },
      /**
       * The appointment. The script starts M3 at `03:20` and M6 at
       * `14:00`, and the decision taken with the user is that **the blip leads where you
       * wait, not where you start** (`08-domande-aperte.md`, 3): the panel
       * gives the time, and whoever arrives twelve hours early must be able to let them
       * pass without watching the clock turn for twelve real minutes.
       *
       * The clock is **run forward**, not moved (`dayCycle.advance`): the weather
       * is a Markov chain, and waiting for dawn under the same storm as at
       * midnight would mean that no time had passed. The black curtain is
       * the futon's, and it's deliberately the same — it's already the way this
       * game says “some hours have passed”.
       */
      waitUntil: (hour) => {
        const dc = game.dayCycle;
        const wait = (((hour - dc.hour) % 24) + 24) % 24;
        if (wait < 0.02) return 0;
        dc.advance(wait);
        game.shops.fade = 2.4;
        game.player.enterCooldown = 0.5;
        return wait;
      },
      next: () => this.advance(game),
      goto: (id) => this.goto(game, id),
      flag: (name, on) => this.setFlag(name, on),
      has: (name) => this.flags.has(name),
    };
  }

  /**
   * Panels outside a mission, played **only once in the whole game**.
   * It's for the 병원 thread, which isn't a mission and has no phases: it builds up on
   * its own and now and then has a board to show. `seen` is the same list as
   * the missions', and it's in the save for the same reason.
   */
  playOnce(game, id, seq, onDone = null) {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    game.cutscene.play(game, seq, id, onDone);
    return true;
  }

  // --- frame ---------------------------------------------------------------------

  update(dt, game) {
    this.actions.length = 0;
    // A fixed point may have something to do even when nobody presses it (whoever leaves the Busan
    // waiting room, `story/terminale.js`): it has no phases, and no other place to do it.
    for (const p of this.fixed) if (p.tick) p.tick(dt, game);
    if (!this.active) { this.collectActions(game); return; }
    const ph = this.phaseDef;
    const ctx = this.context(game);
    if (ph?.tick) ph.tick(dt, ctx);
    // `tick` may have closed the phase: the old one's points are no longer its own.
    if (this.phaseDef !== ph) return;
    this.collectActions(game);
  }

  /**
   * The points within reach. The list ends up in the HUD together with the
   * shops' one (`hud.drawHints`), and the keys are read here: `shops` mustn't know
   * that a campaign exists.
   */
  collectActions(game) {
    const pl = game.player;
    if (pl.dying || (!this.points.length && !this.fixed.length)) return;
    for (const p of this.points.concat(this.fixed)) {
      if (p.when && !p.when(game)) continue;
      if (!this.pointHere(p, game)) continue;
      if (p.onFoot !== false && !pl.onFoot) continue;
      if (dist(pl.x, pl.y, p.x, p.y) > (p.reach || POINT_REACH)) continue;
      this.actions.push(p);
    }
    if (!this.actions.length) return;
    for (const a of this.actions) {
      if (!game.input.wasPressed(`Key${a.key || 'E'}`) || pl.enterCooldown > 0) continue;
      pl.enterCooldown = 0.35;
      a.run(this.context(game));
      break;
    }
  }

  /**
   * A point counts only where it was placed. A floor plan's coordinates are small
   * (200-470) and in the city they all fall in the north-west corner of the map: without
   * this check an interior point would be collected from a yard in Hongdae
   * (it's the trap of §3, paid for by `wanted.add` and by `police.focus`).
   */
  pointHere(p, game) {
    if (p.shop === undefined) return !game.indoors;
    const it = game.shops.active;
    return !!it && it.shop.id === p.shop && it.cur === (p.level || 0);
  }

  // --- saving ----------------------------------------------------------------------

  /**
   * The save holds **the position in the story**, not the story: the mission in
   * progress, which phase it's at, its notebook, and the three lists that mustn't repeat.
   * It's a few hundred bytes, and it's the only thing a game has really
   * changed in the whole campaign.
   */
  snapshot() {
    return {
      active: this.active,
      phase: this.phase,
      state: this.state,
      done: [...this.done],
      seen: [...this.seen],
      flags: [...this.flags],
    };
  }

  /**
   * Restoring **re-enters the phase**, it doesn't skip it: `enterPhase` puts back blips and
   * points, and the panels that phase would have played are already in `seen`. It's the
   * same path as resuming after a death, and it's meant to be the same.
   */
  restore(data, game) {
    this.hardReset(game);
    const d = data || {};
    for (const id of d.done || []) this.done.add(id);
    for (const id of d.seen || []) this.seen.add(id);
    for (const f of d.flags || []) this.flags.add(f);
    for (const fn of this.restoreHooks) fn(game);
    if (!d.active || !this.defs.has(d.active)) return;
    this.active = d.active;
    this.phase = Math.min(d.phase || 0, this.defs.get(d.active).phases.length - 1);
    this.state = d.state || {};
    const def = this.def;
    if (def.prepare) def.prepare(game);
    this.enterPhase(game);
  }

  /** New game: no mission, no panel seen, no blip. */
  reset(game) {
    this.hardReset(game);
  }

  hardReset(game) {
    if (this.active) this.leavePhase(game);
    this.active = null;
    this.phase = 0;
    this.state = {};
    this.done.clear();
    this.seen.clear();
    this.flags.clear();
    this.subs.length = 0;
    this.points.length = 0;
    this.actions.length = 0;
    this.hint = null;
    this.hush = false;
    game.clearMarker(MARKER);
  }
}

/**
 * A phase that is only panels. Many are needed — an opening and a closing
 * per mission — and written by hand they would be six identical lines every time.
 *
 * The `next()` sits in the cutscene's `onDone` and not right after: whoever advanced
 * here would take the phase down while the panels are still on screen, and with it the
 * subscriptions of the next phase, which would be set up twice.
 */
export function panelPhase(id, seq, opts = {}) {
  return {
    id,
    hint: opts.hint || null,
    enter(ctx) {
      ctx.unmark();
      ctx.panels(id, typeof seq === 'function' ? seq(ctx) : seq, () => ctx.next());
    },
  };
}
