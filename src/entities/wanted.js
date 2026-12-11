// Five-level wanted system (Phase 2, stage B).
//
// Two numbers, not one. `heat` is the accumulated crime in points, `level` is how the
// player reads it (the stars). The pair is needed because small crimes must
// add up — four shots fired in the street are worth one star, a corpse is worth
// two straight away — and because dropping a level must not reset everything: you lose
// one star at a time, and the accumulation remains underneath.
//
// How it rises: every crime adds heat and **resets the escape timer**.
// How it falls: you must stay out of sight. As long as a patrol has you in line of
// sight (or the helicopter's searchlight holds you), `unseenT` stays at zero; as soon as
// you shake them off it starts running, and after `COOL_TIME[level]` seconds a star drops.
// It is the compromise chosen with the user instead of the “radius in which nobody sees you”:
// it costs one raycast per patrol and not a loop over every pedestrian in the city.
import { dist } from '../core/math.js';

export const MAX_WANTED = 5;

// Heat threshold for each level. Tuned to the weights below: one death = 2 stars,
// one officer down = 3, two officers = 4.
const LEVEL_HEAT = [0, 10, 24, 52, 92, 145];

// Seconds unseen to lose a star. The higher you go, the longer it takes.
const COOL_TIME = [0, 7, 11, 15, 20, 26];

// Weight of crimes. `gunshot` is rate-limited (see `shotCd`), otherwise an
// SMG burst would be worth five stars in one second.
const CRIMES = {
  brawl: 1.5,    // punches and bat blows
  gunshot: 3,    // shooting in the street
  // A thrown explosive weighs twice as much as a shot: the whole block hears it,
  // and someone throwing grenades in the street isn't mistaken for a fight gone wrong. It stays
  // below car theft because the damage it does is already paid for separately (`wreck`, `kill`).
  blast: 6,
  theft: 6,      // car stolen in front of someone
  copTheft: 12,  // ... or in front of a patrol
  copHit: 12,    // officer wounded
  rob: 22,       // shop till emptied
  wreck: 18,     // vehicle blown up
  kill: 24,      // corpse
  copKill: 60,   // officer killed
};

const STARS = ['', '★', '★★', '★★★', '★★★★', '★★★★★'];

function levelFor(heat) {
  let lvl = 0;
  for (let i = 1; i <= MAX_WANTED; i++) if (heat >= LEVEL_HEAT[i]) lvl = i;
  return lvl;
}

export class WantedSystem {
  constructor() {
    this.level = 0;
    this.heat = 0;
    this.seen = false;
    this.unseenT = 0;
    this.shotCd = 0;
    this.t = 0;
    // Last known position: that's where the patrols go when they lose you.
    this.lastX = 0;
    this.lastY = 0;
  }

  get stars() {
    return STARS[this.level];
  }

  /** Fraction of cooldown in progress (0 = just seen, 1 = star lost). */
  get cooling() {
    if (this.level === 0) return 0;
    return Math.min(1, this.unseenT / COOL_TIME[this.level]);
  }

  /**
   * Reports a crime. `witness` only matters for silent crimes (car theft):
   * the whole block hears a gunshot and someone calls 112 anyway.
   */
  report(kind, game, opts = {}) {
    const weight = CRIMES[kind];
    if (!weight) return;
    if (kind === 'gunshot') {
      if (this.shotCd > 0) return;
      this.shotCd = 0.55;
    }
    this.add(weight * (opts.mul || 1), game);
  }

  add(amount, game) {
    const before = this.level;
    this.heat = Math.min(LEVEL_HEAT[MAX_WANTED] + 90, this.heat + amount);
    this.level = levelFor(this.heat);
    this.unseenT = 0;
    // Inside a shop the player's coordinates are those of the floor plan
    // (200-470 px), which in the city fall in the north-west corner of the map:
    // recording them as the “last known position” would send the whole police force
    // to Gimpo. A till emptied on the third floor gets reported anyway, and
    // the address they give is the shopfront's.
    const door = game.indoors && game.shops.active ? game.shops.active.shop : null;
    const metroExit = game.metro?.inside ? game.metro.outside : null;
    this.lastX = door ? door.x : metroExit ? metroExit.x : game.player.x;
    this.lastY = door ? door.y : metroExit ? metroExit.y : game.player.y;
    if (this.level > before) {
      game.hud.toast(`수배 ${this.stars}`, 2.2);
      game.audio?.star(true);
      game.stats.maxWanted = Math.max(game.stats.maxWanted || 0, this.level);
    }
  }

  update(dt, game) {
    this.t += dt;
    this.shotCd = Math.max(0, this.shotCd - dt);
    if (this.level === 0) {
      // Below the first star the accumulation drains slowly: it must last long enough
      // to add up four shots fired within a handful of seconds, but not so long
      // that a squad car turns up for a brawl from ten minutes ago.
      this.heat = Math.max(0, this.heat - dt * 0.6);
      this.seen = false;
      return;
    }
    if (game.player.dying) return;

    this.seen = game.police ? game.police.spotted : false;
    if (this.seen) {
      this.unseenT = 0;
      this.lastX = game.player.x;
      this.lastY = game.player.y;
      return;
    }
    this.unseenT += dt;
    if (this.unseenT >= COOL_TIME[this.level]) this.drop(game);
  }

  /** One star less. Heat drops to the minimum of the level reached. */
  drop(game) {
    this.level = Math.max(0, this.level - 1);
    this.heat = LEVEL_HEAT[this.level];
    this.unseenT = 0;
    game.audio?.star(false);
    if (this.level === 0) game.hud.toast('You lost them', 2.4);
  }

  reset() {
    this.level = 0;
    this.heat = 0;
    this.unseenT = 0;
    this.seen = false;
  }

  snapshot() {
    return { level: this.level, heat: this.heat, lastX: this.lastX, lastY: this.lastY };
  }

  /**
   * `reset` first of all: it also zeroes `unseenT` and `seen`, which aren't saved but
   * belong to the previous game — reloading with a sighting from twenty
   * minutes earlier made a star drop in the frame after loading.
   */
  restore(d) {
    this.reset();
    this.level = d.level;
    this.heat = d.heat;
    this.lastX = d.lastX;
    this.lastY = d.lastY;
  }

  /** Distance from the last known position: the police use it for the sweep. */
  distFromLastKnown(x, y) {
    return dist(x, y, this.lastX, this.lastY);
  }
}
