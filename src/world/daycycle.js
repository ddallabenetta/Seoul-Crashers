// Game clock, light and weather. It is the single source of truth on “what time is it” and
// “what's the weather like”: everything else (scene, HUD, shops, traffic) reads from here and
// keeps no state of its own.
//
// The cycle lasts 24 real minutes, that is one clock minute every second. It's the
// same scale as GTA III, and it's the compromise that holds: any slower and in a
// session you never see night, any faster and the sky flickers.
import { clamp, lerp, smoothstep } from '../core/math.js';

export const DAY_SECONDS = 24 * 60;      // length of a full cycle, in real seconds
const HOUR = DAY_SECONDS / 24;

/**
 * Light keys across the day. `amb` is the tint the already drawn world is
 * multiplied by, `k` how much it bites (0 = broad daylight, no veil), `warm`
 * the additive warm veil of dawn and dusk, `sh` the shadow opacity.
 *
 * `sx`/`sy` are the **shadow direction multiplied by its length**,
 * not an angle: interpolating the angle, at sunset the shadow would rotate
 * backwards all the way to the dawn position. Interpolating the vector instead it
 * shortens until it vanishes and reappears on the other side, which is what the
 * sun does when it goes below the horizon. At noon the vector is (0.25,
 * 0.33), exactly the fixed `SUN` in `camera.js` from which the rest of the
 * lighting was born: noon is the reference frame.
 *
 * Why a table and not a formula: the colour of the sky isn't a sine wave.
 * The deep-night blue, the dawn violet and the sunset orange are
 * choices, and in a table they can be changed while watching the game instead of redoing the
 * maths.
 */
const KEYS = [
  //  h       amb (multiplicative tint)   k     warm (additive veil)      w      sx     sy    shadow
  { h: 0,   amb: [0x38, 0x48, 0x74], k: 0.80, warm: [0x24, 0x34, 0x66], w: 0.10, sx: 0.00, sy: 0.05, sh: 0.10 },
  { h: 4,   amb: [0x33, 0x42, 0x70], k: 0.82, warm: [0x24, 0x34, 0x66], w: 0.10, sx: 0.00, sy: 0.05, sh: 0.08 },
  { h: 5.5, amb: [0x6b, 0x5c, 0x8e], k: 0.52, warm: [0xa8, 0x62, 0x74], w: 0.16, sx: -1.42, sy: 0.46, sh: 0.20 },
  { h: 7,   amb: [0xc4, 0xa8, 0x9e], k: 0.24, warm: [0xd8, 0x92, 0x62], w: 0.14, sx: -1.09, sy: 0.36, sh: 0.32 },
  { h: 9,   amb: [0xf2, 0xec, 0xe2], k: 0.07, warm: [0xff, 0xd8, 0x9a], w: 0.05, sx: -0.40, sy: 0.60, sh: 0.36 },
  { h: 13,  amb: [0xff, 0xff, 0xff], k: 0.00, warm: [0xff, 0xff, 0xff], w: 0.00, sx: 0.25, sy: 0.33, sh: 0.34 },
  { h: 16,  amb: [0xf6, 0xe8, 0xd4], k: 0.09, warm: [0xff, 0xcf, 0x8a], w: 0.06, sx: 0.55, sy: 0.43, sh: 0.36 },
  { h: 18,  amb: [0xe0, 0xa8, 0x7e], k: 0.26, warm: [0xff, 0x9a, 0x4e], w: 0.18, sx: 0.98, sy: 0.78, sh: 0.30 },
  { h: 19.5,amb: [0x8e, 0x66, 0x86], k: 0.50, warm: [0xd8, 0x5e, 0x52], w: 0.20, sx: 1.65, sy: 0.41, sh: 0.18 },
  { h: 21,  amb: [0x3e, 0x4a, 0x78], k: 0.76, warm: [0x2c, 0x38, 0x6a], w: 0.12, sx: 0.30, sy: 0.08, sh: 0.10 },
  { h: 24,  amb: [0x38, 0x48, 0x74], k: 0.80, warm: [0x24, 0x34, 0x66], w: 0.10, sx: 0.00, sy: 0.05, sh: 0.10 },
];

// The tint an overcast sky pulls towards, whatever the hour.
const SLATE = [0x8e, 0x96, 0xa4];

/**
 * How brightly the artificial lights are on (0 = broad daylight, 1 = dead of night).
 * It doesn't coincide with `isNight`: signs light up before the sky turns
 * blue, as really happens, and windows go dark in the middle of the night.
 */
function lampsAt(h) {
  if (h < 5) return 1;
  if (h < 7) return 1 - smoothstep((h - 5) / 2);
  if (h < 17) return 0;
  if (h < 19.5) return smoothstep((h - 17) / 2.5);
  return 1;
}

/**
 * Weather: four conditions. `hours` is how long it lasts, in game hours, and it's
 * the only reason a thunderstorm doesn't become Seoul's normal weather.
 */
export const WEATHERS = {
  clear:  { id: 'clear',  label: 'Clear',    rain: 0,    cloud: 0,    wind: 0.1, hours: [7, 22] },
  cloudy: { id: 'cloudy', label: 'Cloudy',  rain: 0,    cloud: 0.42, wind: 0.4, hours: [5, 16] },
  rain:   { id: 'rain',   label: 'Rain',   rain: 0.55, cloud: 0.62, wind: 0.5, hours: [4, 12] },
  storm:  { id: 'storm',  label: 'Storm', rain: 1,    cloud: 0.8,  wind: 0.9, hours: [2, 6] },
};

// Weather Markov chain: from clear you never go straight to a
// thunderstorm — the sky clouds over first. It avoids a wall of water
// appearing within two seconds over a sunny city.
const NEXT = {
  clear:  [['cloudy', 0.78], ['clear', 1]],
  cloudy: [['clear', 0.5], ['rain', 0.92], ['cloudy', 1]],
  rain:   [['cloudy', 0.6], ['storm', 0.8], ['rain', 1]],
  storm:  [['rain', 1]],
};

function keyAt(h) {
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1].h <= h) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smoothstep(clamp((h - a.h) / (b.h - a.h), 0, 1));
  return { a, b, t };
}

export class DayCycle {
  /** @param rng deterministic generator: the session's weather is repeatable. */
  constructor(rng, startHour = 8.4) {
    this.rng = rng;
    this.startHour = startHour;
    this.paused = false;                        // stopping time is useful in a test
    // Derived values, rewritten every frame: no allocation in the loop.
    this.light = {
      amb: [255, 255, 255], k: 0, warm: [255, 255, 255], w: 0,
      sx: 0.25, sy: 0.33, shadow: 0.34, lamps: 0,
    };
    this.reset();
  }

  /**
   * The clock as at boot. Needed for a new game (§5.21): a player who
   * starts over must find the same morning again, not the hour and the thunderstorm of the
   * game they've just abandoned. `light` isn't rebuilt — the scene reads it
   * by reference — but `apply` rewrites all of it.
   */
  reset() {
    this.t = (this.startHour / 24) * DAY_SECONDS;   // seconds since the start of the day
    this.day = 1;
    this.weather = WEATHERS.clear;              // the condition we are coming from
    this.next = WEATHERS.cloudy;                // the one we are heading towards
    this.weatherT = 60;                         // seconds until the next change
    this.blend = 1;                             // 0 = all `weather`, 1 = all `next`
    this.rain = 0;
    this.wet = 0;      // the tarmac stays wet after it has stopped: it dries slowly
    this.wind = 0.1;
    this.flash = 0;    // thunderstorm lightning, in [0,1]
    this._flashT = 6;
    // Low fog (M9, §5.43). It isn't weather: it changes neither light, traffic nor rain, and **it isn't
    // in the save** — a mission writes it every frame (`fogTarget`) and it fades on its own
    // as soon as nobody asks for it, so a load midway through the journey doesn't stay in the fog.
    this.fog = 0;
    this.fogTarget = 0;
    this.apply();
  }

  snapshot() {
    return {
      t: this.t, day: this.day, weather: this.weather.id, next: this.next.id,
      weatherT: this.weatherT, blend: this.blend, wet: this.wet,
    };
  }

  /**
   * `apply` **before** `wet`: it rewrites all the derived `light`, and among the things
   * it rewrites is the wetness. Swapping the two lines makes a reload come back with
   * dry tarmac in the rain.
   */
  restore(d) {
    this.t = d.t;
    this.day = d.day;
    this.weather = WEATHERS[d.weather] || WEATHERS.clear;
    this.next = WEATHERS[d.next] || WEATHERS.clear;
    this.weatherT = d.weatherT;
    this.blend = d.blend;
    this.apply();
    this.wet = d.wet;
  }

  /** Time of day in [0,24). */
  get hour() { return (this.t / DAY_SECONDS) * 24; }

  set hour(h) {
    this.t = ((h % 24) + 24) % 24 * HOUR;
    this.apply();
  }

  get minutes() { return Math.floor((this.hour % 1) * 60); }

  /**
   * Game “night”: it's the threshold that switches on headlights and street lights, not astronomical
   * dawn. It sits on top of `lamps` so a single knob moves everything.
   */
  get isNight() { return this.light.lamps > 0.5; }

  get phase() {
    const h = this.hour;
    if (h < 5 || h >= 20.5) return 'notte';
    if (h < 7.5) return 'alba';
    if (h < 17) return 'giorno';
    return 'tramonto';
  }

  /** Korean clock label: 오전/오후 and 12-hour time. */
  get clock() {
    const h = Math.floor(this.hour);
    const m = this.minutes;
    const am = h < 12;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${am ? '오전' : '오후'} ${h12}:${String(m).padStart(2, '0')}`;
  }

  update(dt) {
    if (!this.paused) this.step(dt);
    this.updateFog(dt);
    this.apply();
  }

  /**
   * A clock step. It's kept separate because two callers do it: the game frame and
   * the jump in `advance`, which must move *the same* things, or sleeping eight hours
   * would just teleport the hour.
   */
  step(dt) {
    this.t += dt;
    if (this.t >= DAY_SECONDS) { this.t -= DAY_SECONDS; this.day++; }
    this.updateWeather(dt);
    // Tarmac gets wet quickly and dries slowly: that's what keeps the
    // reflections (and the poor grip) for a while after it has stopped. The limit
    // is for `advance`'s long step: with a five-second dt the correction
    // overshoots the target, and `wet` would end up outside [0,1].
    const target = this.rain > 0.05 ? 1 : 0;
    this.wet = clamp(this.wet + (target - this.wet) * (target > this.wet ? 0.7 : 0.1) * dt, 0, 1);
    this.updateFlash(dt);
  }

  /**
   * Moves the clock forward by `hours` game hours: it's the safehouse bed and
   * will be waiting for an appointment. **It isn't `hour = x`**: weather is a Markov
   * chain and must be *run*, not moved — waking up after eight hours to the
   * same thunderstorm that was there when you went to sleep would mean that while you slept
   * time didn't pass. The day moves on too, and the tarmac dries.
   *
   * The step is 5 real s (5 clock minutes): the chain changes state on
   * scales of hours, so eight hours cost 96 iterations and none of them shows.
   */
  advance(hours) {
    const STEP = 5;
    let left = Math.max(0, hours) * HOUR;
    while (left > 0.001) {
      this.step(Math.min(STEP, left));
      // `wet` reads `rain`, which is born in `apply`: without recalculating it at every step
      // the wetness would chase the rain of eight hours earlier.
      this.apply();
      left -= STEP;
    }
    this.flash = 0;
    this.apply();
  }

  /** The fog follows the request, and falls back to zero if nobody renews it. */
  updateFog(dt) {
    const want = this.fogTarget;
    this.fogTarget = 0;
    this.fog += Math.max(-dt * 0.35, Math.min(dt * 0.35, want - this.fog));
  }

  updateWeather(dt) {
    // The change from one condition to another lasts 25 s: long enough to
    // see the sky building up, short enough not to be a fade.
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 25);
      if (this.blend >= 1) this.weather = this.next;
    }
    this.weatherT -= dt;
    if (this.weatherT > 0 || this.blend < 1) return;
    const table = NEXT[this.weather.id];
    const r = this.rng.next();
    let pick = table[table.length - 1][0];
    for (const [id, p] of table) { if (r < p) { pick = id; break; } }
    this.next = WEATHERS[pick];
    this.blend = 0;
    const [lo, hi] = this.next.hours;
    this.weatherT = (lo + this.rng.next() * (hi - lo)) * 60;
  }

  /** Forces a condition, skipping the transition. For tests and debugging. */
  setWeather(id, seconds = 240) {
    const w = WEATHERS[id];
    if (!w) return;
    this.weather = w;
    this.next = w;
    this.blend = 1;
    this.weatherT = seconds;
    // The tarmac jumps to the new state too: forcing `clear` in a test and
    // finding the road wet for the next three minutes helps nobody.
    this.wet = w.rain > 0 ? 1 : 0;
    this.apply();
  }

  /** Recalculates the derived values. Called every frame, zero allocations. */
  apply() {
    const { a, b, t } = keyAt(this.hour);
    const L = this.light;
    const cloud = this.cloudiness;
    for (let i = 0; i < 3; i++) {
      // Under clouds the tint goes towards slate: a sunset in a thunderstorm
      // isn't orange or violet, it's lead. Without this step the overcast
      // sky merely darkened the colours of the hour, which is what makes
      // a thunderstorm look fake.
      L.amb[i] = lerp(lerp(a.amb[i], b.amb[i], t), SLATE[i], cloud * 0.62);
      L.warm[i] = lerp(a.warm[i], b.warm[i], t);
    }
    // Clouds switch off the warm veil and raise the grey one: under a
    // thunderstorm the sunset isn't orange, it's leaden.
    L.k = clamp(lerp(a.k, b.k, t) + cloud * 0.30, 0, 0.9);
    L.w = lerp(a.w, b.w, t) * (1 - cloud);
    L.sx = lerp(a.sx, b.sx, t);
    L.sy = lerp(a.sy, b.sy, t);
    // With an overcast sky the light is diffuse: shadows don't disappear, they fade.
    L.shadow = lerp(a.sh, b.sh, t) * (1 - cloud * 0.72);
    L.lamps = clamp(lampsAt(this.hour) + cloud * 0.35, 0, 1);

    this.rain = lerp(this.weather.rain, this.next.rain, this.blend);
    this.wind = lerp(this.weather.wind, this.next.wind, this.blend);
  }

  get cloudiness() {
    return lerp(this.weather.cloud, this.next.cloud, this.blend);
  }

  /** Lightning is a decaying pulse: a constant flash would be a strobe. */
  updateFlash(dt) {
    const stormy = Math.min(this.rain, this.cloudiness) > 0.7;
    this.flash *= Math.pow(0.0002, dt);
    if (this.flash < 0.01) this.flash = 0;
    if (!stormy) return;
    this._flashT -= dt;
    if (this._flashT > 0) return;
    this._flashT = 3 + this.rng.next() * 11;
    this.flash = 0.55 + this.rng.next() * 0.45;
  }

  /**
   * Population multipliers. It isn't realism: it's that a city deserted at
   * midnight and identical at noon gives away that time means nothing.
   */
  get trafficScale() {
    const h = this.hour;
    let s = 0.34;                                   // dead of night
    if (h >= 6 && h < 10) s = lerp(0.6, 1.15, (h - 6) / 4);
    else if (h >= 10 && h < 17) s = 0.92;
    else if (h >= 17 && h < 20) s = 1.15;           // evening rush hour
    else if (h >= 20 && h < 23) s = 0.72;
    else if (h >= 23 || h < 5) s = 0.34;
    else s = 0.5;
    return s * (1 - this.rain * 0.18);
  }

  get pedScale() {
    const h = this.hour;
    let s = 0.2;
    if (h >= 7 && h < 10) s = 1.1;
    else if (h >= 10 && h < 18) s = 1;
    else if (h >= 18 && h < 22) s = 1.15;           // in the evening people go out
    else if (h >= 22 && h < 24) s = 0.55;
    else if (h < 5) s = 0.2;
    else s = 0.45;
    // In the rain the pavements empty much more than the roads.
    return s * (1 - this.rain * 0.55);
  }
}
