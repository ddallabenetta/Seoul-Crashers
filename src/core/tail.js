// Tailing: staying behind them without being on top of them.
//
// It is the lightest new mechanic in Act I and it comes back in M6 and M9, so it doesn't live
// inside a mission: it lives here, and a mission turns it on with `begin` and listens for
// two facts on the bus (§5.27). Just as `core/missions.js` knows no mission,
// this file doesn't know **who** is following whom.
//
// There is a single rule with two ends. Too far and you lose them; too close and
// they see you. In between there is a wide band where nothing happens, and that's where the
// player must learn to stay — which is why the indicator isn't a bar
// that fills up but **a cursor between two red edges**: it says which way you are
// going wrong before it says by how much.
//
// Two decisions that look like details and aren't:
//
//   · **nothing resets all at once.** Leaving the band fills a tank, and
//     coming back drains it — at twice the speed it filled. A
//     missed light doesn't fail a four-minute scene, and neither does an unlucky
//     overtake;
//   · **what gets you seen isn't only distance.** Headlights on at night,
//     touching bodywork and sirens on your tail count as much as sitting on their
//     bumper — and they are the three things a player does without noticing.
import { dist } from './math.js';

/** Beyond this, you've lost them: it's the distance at which two tail lights look like one. */
const LOSE = 620;
/** Below this, they've seen you: it's the length of three cars in a row. */
const SPOT = 132;
/** Seconds in a row outside the band that end the scene. */
const LOSE_TIME = 6;
const SPOT_TIME = 4.5;
/** How much faster you recover than you go wrong. */
const RECOVER = 2;

export class TailSystem {
  constructor() {
    this.reset();
  }

  reset() {
    /** The vehicle being tailed, or `null`. There is **one**: like the blip. */
    this.target = null;
    /** How much attention you've drawn, 0..1. */
    this.heat = 0;
    /** How much you are losing them, 0..1. */
    this.slip = 0;
    this.d = 0;
    this.label = null;
    /** **You** bumped it: bodywork touched by traffic doesn't count. */
    this.touched = false;
    this._hp = 0;
    this.lose = LOSE;
    this.spot = SPOT;
    this.ended = null;
    /** The target is on foot (M8): it isn't in `game.vehicles` and is lost if it dies or streaming takes it away. */
    this.foot = false;
  }

  get active() {
    return !!this.target;
  }

  /**
   * Starts. `target` is a vehicle **or a pedestrian** (M8, §5.42): someone on foot in the
   * crowd has neither bodywork nor headlights, but has the same two thresholds with other numbers —
   * the caller passes them (`lose`, `spot`), because what “too close” means on the
   * pavements of Myeongdong isn't the same as on a four-lane road. The
   * criterion is where the target is and not what it's called: if it isn't in
   * `game.vehicles` it is on foot. M3 and M6 don't change by a single line.
   */
  begin(game, target, opts = {}) {
    this.reset();
    if (!target) return false;
    this.target = target;
    this.foot = !game.vehicles.includes(target);
    this.label = opts.label || null;
    this.lose = opts.lose || LOSE;
    this.spot = opts.spot || SPOT;
    this.d = dist(game.player.x, game.player.y, target.x, target.y);
    this._hp = target.hp;
    return true;
  }

  stop() {
    this.reset();
  }

  /**
   * The frame. It moves nothing and stops nothing: it raises the two tanks and, when
   * one reaches the end, tells the bus and switches off. **The mission decides
   * what it means** — in M3 “you lost them” resets the phase, in M9 it might not
   * even be a failure.
   */
  update(dt, game) {
    const v = this.target;
    if (!v) return;
    // Inside a building the player's coordinates are those of the floor plan
    // (§3): a tail measured from there would always say “you lost them” to someone who
    // just stopped to buy a coffee. Time freezes like everything else.
    if (game.indoors || game.player.dying) return;
    // On foot, “vanished” is `gone` (streaming) or `dead`; in a car it's off the list.
    if (v.dead || v.gone || (!this.foot && !game.vehicles.includes(v))) {
      this.finish(game, 'lost');
      return;
    }
    const pl = game.player;
    this.d = dist(pl.x, pl.y, v.x, v.y);

    // Getting noticed. Distance is the easy part: the other three are the ones that
    // in an on-screen test made the scene fail without explaining why,
    // so the indicator shows them the way it shows distance.
    const glare = game.isNight && !pl.onFoot && pl.vehicle?.lightsOn;
    // Touched bodywork counts **only if you're the one touching it**. Civilian traffic
    // rear-ends anyone (§5.10), and with `hp < maxHp` the scene could blow up over a
    // bump between two strangers on the other side of the junction: a headless test
    // ended with “they saw you” while the player was standing still two hundred metres away.
    if (v.hp < this._hp && this.d < 120) this.touched = true;
    this._hp = v.hp;
    const sirens = game.wanted.level >= 2;
    const close = this.d < this.spot;
    const seen = close || glare || this.touched || sirens;
    const push = (close ? 1 : 0) + (glare ? 0.7 : 0) + (this.touched ? 1.4 : 0) + (sirens ? 1 : 0);
    if (seen) this.heat = Math.min(1, this.heat + (dt / SPOT_TIME) * Math.max(1, push));
    else this.heat = Math.max(0, this.heat - (dt / SPOT_TIME) * RECOVER);

    if (this.d > this.lose) this.slip = Math.min(1, this.slip + dt / LOSE_TIME);
    else this.slip = Math.max(0, this.slip - (dt / LOSE_TIME) * RECOVER);

    if (this.heat >= 1) this.finish(game, 'spotted');
    else if (this.slip >= 1) this.finish(game, 'lost');
  }

  finish(game, why) {
    this.ended = why;
    this.stop();
    game.emit(why === 'spotted' ? 'tailSpotted' : 'tailLost');
  }

  /**
   * Where the cursor sits between the two edges: 0 you're right on their bumper, 1 you've
   * lost sight of them. Only the HUD reads it.
   */
  get gauge() {
    const span = Math.max(1, this.lose - this.spot);
    return Math.max(0, Math.min(1, (this.d - this.spot) / span));
  }
}
