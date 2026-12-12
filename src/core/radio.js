// Car radio (and the corner shop's radio): **real Korean stations**,
// streamed. It's the only thing in all of Seoul Crashers that talks to the network, and the
// rule that follows from it is a single one: **the game must behave identically when
// there is no network**. Nothing here may block boot, slow down a frame or make
// an error appear in the console — at most a station doesn't answer and we
// move on to the next.
//
// Three choices that explain the rest of the file:
//
// **It doesn't go through WebAudio.** An `<audio>` with a `MediaElementAudioSourceNode`
// goes silent if the source is from another origin without CORS headers, which
// is the norm for broadcasters' Icecast servers. A bare element instead always plays:
// the price is that volume is set with `el.volume` and doesn't go through the
// mixer's compressor. For background music that's perfectly fine.
//
// **No hand-written list of stations.** Broadcasters' URLs change,
// and a hardcoded list is a list that rots. Stations are requested from
// **radio-browser.info**, which is open, free and **needs no key**;
// whoever wants to pin their own puts it in `localStorage` (see `CUSTOM_KEY`),
// and those win over the downloaded list.
//
// **Only direct MP3/AAC.** `<audio>` can read neither a playlist (`.pls`,
// `.m3u`) nor HLS (`.m3u8`) without a library, and here libraries don't exist.
// That cuts out the three big Korean ones (KBS, MBC, SBS), which broadcast in
// HLS with a token: what remains are the dozens of independent stations on the list, which
// for a game's background are more interesting anyway.
//
// **And then there's `91.45`**, which is none of these things: it has no URL, doesn't
// open a connection and can't break. It's 까치 (`core/kkachi.js`), it sits at
// the top of the dial and the radio switches on there — which means the
// game now doesn't talk to the network until `R` is pressed **twice**.
import { clamp } from './math.js';
import { FREQ } from './kkachi.js';

// Public mirrors of the directory. They are tried in order: if the first doesn't
// answer within the timeout we move on to the next.
const DIRECTORY = [
  'https://de1.api.radio-browser.info',
  'https://nl1.api.radio-browser.info',
  'https://at1.api.radio-browser.info',
];
const QUERY = '/json/stations/bycountrycodeexact/KR?limit=80&order=votes&reverse=true&hidebroken=true';
const FETCH_TIMEOUT = 6000;
const MAX_STATIONS = 14;

// Stations added by hand, in localStorage: `[{ "name": "...", "url": "..." }]`.
// They come before the downloaded ones and don't vanish if the directory changes its mind.
const CUSTOM_KEY = 'seoul.radio.stations';
const STATE_KEY = 'seoul.radio';

// How long to wait before really latching onto a station: turning the
// dial goes through five stations in two seconds, and without this pause it
// would open five connections to listen to one.
const TUNE_SETTLE = 0.45;
// Beyond this time without a useful byte the station is considered silent and
// skipped. Without it, a dead station blocks the radio forever.
const STALL_LIMIT = 11;

/**
 * 까치's station. It isn't a stream: `url` set to `null` means the
 * `<audio>` element never touches it, so it can't be slow, silent or broken. What
 * is heard over its carrier is put there by `core/kkachi.js`, and it's a hiss.
 */
const KKACHI = { name: `${FREQ} · 까치`, url: null, tag: 'FM', kkachi: true };

export class Radio {
  /** @param audio the `AudioSystem`: master volume and mute come from there. */
  constructor(audio) {
    this.audio = audio;
    // First of all, including the hand-written ones: the dial starts from here and
    // switching on the radio must not depend on a list that has to be downloaded.
    this.stations = [{ ...KKACHI }];
    this.tuned = -1;      // station loaded into the element
    this.pending = -1;    // station chosen by the player (−1 = off)
    this.el = null;
    this.state = 'off';   // off | searching | tuning | on | silent
    this.note = '';       // reason for the last failure, for the HUD
    this.discovered = false;
    this._settle = 0;
    this._stall = 0;
    this._game = null;
    this.loadCustom();
  }

  get station() {
    return this.stations[this.tuned] || null;
  }

  get on() {
    return this.pending >= 0;
  }

  /** On **and** on 까치's frequency: it's rule 6 in a single line. */
  get isKkachi() {
    return this.on && !!this.stations[this.pending]?.kkachi;
  }

  /** Label for the HUD: it always says where things stand, even when nothing is playing. */
  get label() {
    if (!this.on) return 'off';
    if (this.state === 'cerco') return 'searching for stations…';
    const s = this.stations[this.pending];
    if (!s) return this.note || 'no station';
    if (this.state === 'sintonizzo') return `${s.name} · tuning…`;
    return s.name;
  }

  get stats() {
    return {
      stato: this.state, stazione: this.station ? this.station.name : null,
      elenco: this.stations.length, rotte: this.stations.filter((s) => s.broken).length,
      volume: this.el ? +this.el.volume.toFixed(2) : 0,
    };
  }

  // --- station list -----------------------------------------------------------

  loadCustom() {
    try {
      const raw = window.localStorage?.getItem(CUSTOM_KEY);
      const list = raw ? JSON.parse(raw) : null;
      if (Array.isArray(list)) {
        for (const s of list) {
          if (s && typeof s.url === 'string') {
            this.stations.push({ name: String(s.name || s.url), url: s.url, tag: 'tua', mine: true });
          }
        }
      }
      const st = JSON.parse(window.localStorage?.getItem(STATE_KEY) || 'null');
      if (st && typeof st.name === 'string') this._wanted = st.name;
    } catch { /* no localStorage: we start with no stations of our own */ }
  }

  save() {
    try {
      const s = this.stations[this.pending];
      window.localStorage?.setItem(STATE_KEY, JSON.stringify(s ? { name: s.name } : null));
    } catch { /* likewise */ }
  }

  /**
   * Asks the directory for the list. **It starts only when the player wants to
   * leave `91.45`**: as long as they stay on 까치 — that is, until they press `R` the
   * second time — the game sends no packet to anyone.
   *
   * `then` is what was meant to be done with the list in hand, usually “go
   * forward one station”. It's here because the search is asynchronous and whoever
   * asked for it has long since moved on.
   */
  async discover(then = null) {
    if (this.discovered) { if (then) then(); return; }
    this.discovered = true;
    this.state = 'cerco';
    for (const host of DIRECTORY) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
        const res = await fetch(host + QUERY, {
          signal: ctrl.signal,
          // The directory asks to be identified; it's also the polite way
          // to be recognised in their logs.
          headers: { Accept: 'application/json' },
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const list = await res.json();
        const found = [];
        for (const s of list) {
          const url = s.url_resolved || s.url || '';
          if (!usable(url, s.codec)) continue;
          if (found.some((o) => o.url === url) || this.stations.some((o) => o.url === url)) continue;
          found.push({
            name: (s.name || 'unnamed').trim().slice(0, 34),
            url,
            tag: [s.codec, s.bitrate ? `${s.bitrate}k` : ''].filter(Boolean).join(' '),
          });
          if (found.length >= MAX_STATIONS) break;
        }
        this.stations.push(...found);
        break;
      } catch { /* mirror down or no network: try the next one */ }
    }
    if (!this.stations.some((s) => !s.kkachi)) {
      this.note = 'no station reachable';
      // **The radio no longer switches off**: `91.45` is there anyway, and switching it off because
      // the network doesn't answer would remove the only station that has never
      // needed it. It stays where it is, and Kkachi takes care of saying so.
      this.state = 'acceso';
      this.toast('Radio: cannot reach the station list');
      return;
    }
    // If last game was on a station that still exists, we resume from there.
    // `> 0` and not `>= 0`: position zero is 까치, and that's where we are
    // trying to leave from — going back there would be pressing `R` to stay put.
    const back = this._wanted ? this.stations.findIndex((s) => s.name === this._wanted) : -1;
    if (back > 0) { this.pending = back; this.state = 'sintonizzo'; this._settle = 0; return; }
    if (then) then();
  }

  // --- controls ---------------------------------------------------------------

  /** `R`: switches on at `91.45`, or moves to the next station. */
  next(game, dir = 1) {
    this._game = game;
    // It **always** switches on at 까치, and without touching the network: it's the first line
    // of the dial, and the only one that is certainly there.
    if (!this.on) { this.tuneTo(0); return; }
    if (this.state === 'cerco') return;
    if (!this.discovered) {
      this.toast('Radio: searching for stations…');
      this.discover(() => this.step(dir));
      return;
    }
    this.step(dir);
  }

  /** One notch of the dial, skipping those that didn't answer. */
  step(dir) {
    const n = this.stations.length;
    if (n <= 1) {
      this.toast('Radio: no other station');
      return;
    }
    let i = (this.pending + dir + n) % n;
    // Stations that didn't answer are skipped instead of disappearing: next time round
    // they may have come back, but you don't trip over them while scrolling.
    for (let k = 0; k < n && this.stations[i].broken; k++) i = (i + dir + n) % n;
    this.tuneTo(i);
  }

  tuneTo(i) {
    const s = this.stations[i];
    if (!s) return;
    this.pending = i;
    // `91.45` doesn't get tuned: there's nothing to latch onto, so it's already on.
    this.state = s.kkachi ? 'acceso' : 'sintonizzo';
    this._settle = s.kkachi ? 0 : TUNE_SETTLE;
    this.toast(`Radio: ${s.name}`);
    this.save();
  }

  /** `Shift+R`: switches off. */
  off(game) {
    this._game = game;
    if (!this.on) return;
    this.pending = -1;
    this.tuned = -1;
    this.state = 'off';
    if (this.el) { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); }
    this.toast('Radio off');
    this.save();
  }

  toggle(game) {
    if (this.on) this.off(game);
    else this.next(game);
  }

  // --- loop -------------------------------------------------------------------

  update(dt, game) {
    this._game = game;
    // While the list is being fetched there's nothing to tune to yet.
    if (this.state === 'cerco') return;
    const gain = this.contextGain(game);

    if (this.pending < 0) {
      if (this.el && !this.el.paused) this.el.pause();
      return;
    }
    // `91.45` isn't a stream: nothing to load, nothing to play, nothing
    // that can fail to answer. What is heard is put there by `core/kkachi.js`.
    if (this.stations[this.pending].kkachi) {
      if (this.el && !this.el.paused) this.el.pause();
      this.tuned = this.pending;
      this.state = 'acceso';
      this.note = '';
      return;
    }
    // It loads only when someone can hear it: switching on the radio on foot in
    // the middle of the street must not open a stream that comes out of no speaker.
    if (gain <= 0) {
      if (this.el && !this.el.paused) this.el.pause();
      return;
    }
    if (this.pending !== this.tuned) {
      this._settle -= dt;
      if (this._settle <= 0) this.tune(this.pending);
      return;
    }
    const el = this.el;
    if (!el) return;
    el.volume = clamp(gain, 0, 1);
    if (el.paused) el.play().catch(() => { /* the gesture will come with the next key */ });

    // Tuning that doesn't latch: `readyState` below HAVE_FUTURE_DATA means
    // that nothing playable is arriving.
    if (el.readyState >= 3) {
      this._stall = 0;
      if (this.state !== 'acceso') { this.state = 'acceso'; this.note = ''; }
      return;
    }
    this._stall += dt;
    if (this._stall > STALL_LIMIT) this.fail('is not responding');
  }

  /**
   * How loud, and whether it makes sense to play. In the car it's the car radio; inside an
   * open venue that has one it's the shop radio, low — in Seoul a
   * 편의점 always has it on. **It's the same station**: a second connection
   * for a barely perceptible background wouldn't be worth the traffic.
   */
  contextGain(game) {
    const a = this.audio;
    if (a.muted || a.mix.master <= 0) return 0;
    // The confessing passenger wants silence (`core/passenger.js`): the radio pauses.
    if (game.passenger?.hush) return 0;
    const base = a.mix.master * a.mix.radio;
    // The radio is lowered less than the world: it's the music the player chose.
    // It has its own value in the modes table, for this reason.
    const duck = game.mode.radioDuck;
    const pl = game.player;
    if (!pl.onFoot && pl.vehicle && !pl.vehicle.dead) return base * duck;
    if (game.indoors) {
      const f = game.shops.floor;
      if (f && f.openNow && f.biz.radio) return base * 0.26 * duck;
    }
    return 0;
  }

  /** Attaches the element to a station. */
  tune(i) {
    const s = this.stations[i];
    if (!s) return;
    if (!this.el) this.makeElement();
    this.tuned = i;
    this._stall = 0;
    this.state = 'sintonizzo';
    this.el.src = s.url;
    this.el.load();
    this.el.play().catch(() => { /* a gesture is needed: the next key takes care of it */ });
  }

  makeElement() {
    const el = new window.Audio();
    el.preload = 'none';
    // **No `crossOrigin`**: asking for it would turn every Icecast without CORS
    // into an error instead of music (and it isn't needed, because we don't go through
    // WebAudio).
    el.addEventListener('error', () => this.fail('is not responding'));
    el.addEventListener('ended', () => this.fail('was cut off'));
    this.el = el;
  }

  /**
   * Station that doesn't answer: it gets marked and we move on to the next. **The
   * guard on the radio being off isn't pedantry**: detaching the source from an
   * `<audio>` fires an `error` by itself, and without the guard switching off the radio
   * would switch it back on at the next station.
   */
  fail(why) {
    if (!this.on) return;
    const s = this.stations[this.tuned] || this.stations[this.pending];
    // `91.45` can't fail: it has no source. The `error` that arrives here
    // while moving from another station to 까치 is that of the element being
    // detached, and marking it broken would remove it from the dial for ever.
    if (!s || s.kkachi) return;
    s.broken = true;
    this.note = why;
    this._stall = 0;
    const left = this.stations.filter((o) => !o.broken && !o.kkachi).length;
    if (!left) {
      // We go back to 까치 instead of switching off: the radio stays on because a
      // station is always there, and it's she who says the others don't answer.
      this.toast('Radio: no station is responding');
      this.tuneTo(0);
      return;
    }
    this.toast(`Radio: ${s.name} ${why}, skipping to the next one`);
    this.step(1);
  }

  toast(text) {
    this._game?.hud?.toast(text, 2.2);
  }
}

/**
 * A stream that `<audio>` can really play. The exclusions aren't caution:
 * a playlist or an HLS just won't start here, and would end up looking like
 * broken stations.
 */
function usable(url, codec) {
  if (!/^https?:\/\//i.test(url)) return false;
  if (/\.(m3u8|pls|m3u|asx|xspf|ram)(\?|$)/i.test(url)) return false;
  // Page served over https: a plain-text stream would be blocked as mixed
  // content, and the symptom would be a silent station with no errors.
  if (window.location.protocol === 'https:' && /^http:/i.test(url)) return false;
  const c = (codec || '').toUpperCase();
  return !c || c.includes('MP3') || c.includes('AAC') || c.includes('MPEG');
}
