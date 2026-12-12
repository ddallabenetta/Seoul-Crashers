// Procedural audio. No sound files: every sound is born from oscillators, noise
// generated once at boot and WebAudio filters, exactly as the graphics are born
// from paths on a canvas. It's the project's constraint (§7 of the HANDOFF), and for a game
// like this it's also the convenient choice: a shot that changes timbre with the weapon, a siren
// that slides in pitch as the squad car passes you and rain that sounds
// muffled inside a shop are three lines of parameters, not three files to record.
//
// Since the audio rework (`docs/rework-audio.md`) recorded sounds sit on top of the synthesised
// ones (`samples.js`): a bed that has its own file plays it instead of the
// oscillators, and goes back to the oscillators if the file is missing. The mix, distance,
// space and voice cap stay as they are: the sample changes the source, not
// the way the game stages it.
//
// Two families, and they're nothing alike:
//
//   **One-shots** (`shot`, `explosion`, `impact`, `ui`…) — they're born, play and
//   die. Each hit builds two or three nodes, schedules them on the context's
//   clock and ends up in `_live`, from which `update` disconnects them when they've finished.
//   They have a cap (`MAX_VOICES`): with a continuous minigun burst, with the fire
//   crackling and half the crowd screaming, without a cap you reach hundreds of
//   live nodes and the first thing to go is the frame rate, not the audio.
//
//   **Continuous beds** (`beds`) — engine, siren, rotor, rain, wind, city,
//   fire, tyres. They exist only once and stay on forever: every frame
//   gain and frequency are written. Restarting an oscillator sixty times a
//   second costs and can be heard (clicks); moving a gain doesn't.
//
// Position: there's a single listener, and it's **the camera centre**, not the
// player. With the sniper rifle scope the camera slides away, and in that
// case what you hear must be what you see. Distance → volume,
// horizontal offset → panning. Inside a building it works identically because the
// floor plan's coordinates and the camera's are the same (§3 of the HANDOFF).
import { clamp, damp } from './math.js';
import { MusicSystem } from './music.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { SampleBank } from './samples.js';

// Beyond this distance from the listener a sound isn't even created.
const HEAR = 1500;
// Half-width over which the stereo field opens: at 760 px of offset you're
// fully to the right. Deliberately narrow — the camera frames ~1150 px of world.
const PAN_W = 760;
// Cap on short sounds alive at the same time.
const MAX_VOICES = 24;
// Distance at which a shot is as “far” as it can be. Much shorter than
// `HEAR`: at seven hundred pixels a shot is already on the other side of the block, and
// calibrating the transformation on the limit of audibility would make it invisible
// precisely in the range where the game is played.
const FAR_RANGE = 900;
// How much the tail of a distant shot lengthens.
const FAR_TAIL = 0.6;

// Timbre of firearms. `f` is the centre of the crack's band, `dec`
// how long it takes to die away, `body` the low thump underneath (the "thud" in the chest),
// `tail` the tail bouncing between buildings. A weapon with no row here still sounds:
// `gunTone` derives the four numbers from rate of fire and damage (see at the bottom).
const GUN_TONE = {
  pistol:  { f: 1750, dec: 0.13, body: 150, tail: 0.16, gain: 0.55 },
  shotgun: { f: 900,  dec: 0.34, body: 96,  tail: 0.42, gain: 0.95 },
  smg:     { f: 2350, dec: 0.075, body: 165, tail: 0.08, gain: 0.4 },
  rifle:   { f: 2050, dec: 0.12, body: 132, tail: 0.2,  gain: 0.6 },
  sniper:  { f: 1150, dec: 0.42, body: 74,  tail: 0.75, gain: 1 },
  minigun: { f: 2450, dec: 0.055, body: 178, tail: 0.05, gain: 0.34 },
};

// The voices of Seoul. A scream is recognised by its **formants** — the two resonances
// of the vocal tract — not by its pitch: shifting only `f0`, which is what was
// done before, gives the same timbre sung higher, and in fact men, women and
// the elderly all screamed the same. `f1` and `f2` are the two formants, `rough` how much
// the voice rasps, `trem` the tremolo frequency (an old person has a lot of it).
const VOICES = {
  uomo:    { f0: [250, 350], f1: 620,  f2: 1150, rough: 1,    trem: [5, 7],   gain: 0.32 },
  donna:   { f0: [400, 560], f1: 830,  f2: 2150, rough: 0.7,  trem: [6, 9],   gain: 0.34 },
  giovane: { f0: [480, 680], f1: 920,  f2: 2600, rough: 0.55, trem: [7, 11],  gain: 0.3 },
  anziano: { f0: [215, 300], f1: 570,  f2: 990,  rough: 1.35, trem: [8, 13],  gain: 0.26 },
};

// Audio rework (A1): which engine samples each vehicle uses. `set` is the family in
// `assets/audio/manifest.js` (`car` → `car_low` + `car_high`; `boat` and `plane` have
// a single rev), `pitch` shifts the whole curve: van and bus use the same
// diesel, but the bus revs lower. A vehicle with no row, or a family whose
// files haven't arrived, goes back to the oscillator engine.
const ENGINE = {
  hatch:   { set: 'car', pitch: 1.08 },
  sedan:   { set: 'car', pitch: 1 },
  taxi:    { set: 'car', pitch: 0.97 },
  suv:     { set: 'car', pitch: 0.88 },
  police:  { set: 'car', pitch: 1.04 },
  sport:   { set: 'sport', pitch: 1 },
  van:     { set: 'diesel', pitch: 1.12 },
  swat:    { set: 'diesel', pitch: 1.02 },
  truck:   { set: 'diesel', pitch: 0.92 },
  bus:     { set: 'diesel', pitch: 0.85 },
  tractor: { set: 'diesel', pitch: 0.76 },
  scooter: { set: 'scooter', pitch: 1 },
  boat:    { set: 'boat', pitch: 1 },
  patrol:  { set: 'boat', pitch: 0.86 },
  ferry:   { set: 'boat', pitch: 0.66 },
  plane:   { set: 'plane', pitch: 1 },
};
// Sample levels. The files are all at rms 0.1, the oscillators aren't: these
// numbers bring each recorded branch to the volume of its procedural fallback
// (measured branch by branch, `veicoli-census.scene`), a little below where the
// recording fills more. Traffic is at half because the passing voices
// do the other half.
const SMP = { engine: 0.36, traffic: 1.6, pass: 0.5, siren: 2.5, rotor: 2, skid: 1,
  city: 2.8, rain: 7.5, wind: 1.2, sea: 3, fire: 5, spin: 2.6, mini: 1.5,
  static: 3.3, sirenFar: 9 };
// A3 — level of the recorded shot per weapon, on top of `GUN_TONE`'s `gain`: the files
// are all at a peak of 0.9, but a sniper rifle shot has much more mass
// below the peak than an SMG one.
const GUN_SMP = { pistol: 0.85, shotgun: 1, smg: 1, rifle: 0.9, sniper: 0.8 };
// A4 — the chatter is a single file; the speaker's timbre comes from the `rate`.
const CHAT_RATE = { uomo: 0.96, donna: 1.14, giovane: 1.1, anziano: 0.9 };
// A5 — which sample each pickup (`pickup`) plays and which menu clicks exist.
// The numbers are levels: calibrated on `persone-census.scene` against the fallback, like
// all those in this block (the files are at a peak of 0.9, not at equal volume).
const PICKUP_SMP = { ammo: 0.18, weapon: 0.18, heal: 0.1 };
const UI_SMP = new Set(['ok', 'deny', 'open', 'close']);
// Footsteps: recorded asphalt has more mass than grass, and a footstep must sit below the
// city's background, not above it.
const STEP_LV = { step_asphalt: 0.02, step_grass: 0.03, step_indoor: 0.04, step_wet: 0.04 };
// The hand that strikes: which sample plays the thud of each melee weapon.
const MELEE_HIT = { fists: 'hit_punch', bat: 'hit_bat', katana: 'hit_blade' };
// A2 — the background of each interior, by type of venue (`BUSINESSES` in interiors.js).
// Whatever isn't here (home, office, cell, waiting room…) has the empty room.
// The second number is the level: a 노래방 through the wall is heard more than a fridge.
const ROOM_TONE = {
  conv: ['room_shop', 0.03], pharma: ['room_shop', 0.03], clothes: ['room_shop', 0.025],
  pawn: ['room_shop', 0.025], guns: ['room_shop', 0.025],
  bunsik: ['room_food', 0.06], gukbap: ['room_food', 0.06], cafe: ['room_food', 0.045],
  bar: ['room_food', 0.07], hoe: ['room_food', 0.06], heuk: ['room_food', 0.06],
  noraebang: ['room_noraebang', 0.05], pcbang: ['room_pc', 0.06],
};
const ROOM_QUIET = ['room_quiet', 0.02];
// Nearby cars that have an engine of their own, and how far away they're heard. The rest of the
// traffic stays in the `traffic` bed: three voices are enough for the one passing
// beside you to be heard passing, and thirty would cost without adding anything.
const PASS_VOICES = 3;
const PASS_R = 560;

/** Starting volumes. They're changed from the menu and kept in localStorage. */
const DEFAULT_MIX = { master: 0.7, sfx: 1, ambient: 0.8, music: 0.7, ui: 0.75, radio: 0.8 };
const MIX_KEY = 'seoul.audio';

// The spaces in which Seoul can sound. Before, there was only one: an alley, a 노래방
// and the Gimpo apron all had the same acoustics, that is none.
//
// The two halves of an impulse response say different things and must be read
// separately: the **early reflections** (`early`, discrete echoes in ms) say
// *how big* the space is, the **tail** (`sec`, `decay`, `damp`) says how
// live it is. An alley has very dense, close reflections and a short tail; a hangar
// has few distant reflections and a long tail. Swapping them makes a 노래방
// booth sound like a cathedral, which is the classic mistake.
//
// `wet` is how much return is sent into the middle of the scene. The tails are normalised
// to unit energy (see `makeImpulse`), so these numbers can be compared with
// each other: without normalising, a 2.4 s tail would come out ten times louder than
// a 0.4 s one and the table wouldn't mean anything.
export const SPACES = {
  // Countryside, sea, runway: nothing to bounce off, just air.
  open:   { sec: 0.7, decay: 3.6, damp: 0.66, wet: 0.07, early: [] },
  // The ordinary street: two rows of buildings a carriageway apart.
  street: { sec: 1.2, decay: 2.6, damp: 0.52, wet: 0.17, early: [[0.018, 0.5], [0.033, 0.32]] },
  // Alley or courtyard: walls two metres away, dense reflections, no breathing room.
  alley:  { sec: 1.0, decay: 1.8, damp: 0.34, wet: 0.36, early: [[0.005, 0.9], [0.011, 0.66], [0.018, 0.48], [0.026, 0.3]] },
  // A room: 노래방, 편의점, the back of a garage. **It's the only interior space**,
  // and that isn't a simplification: the game's floor plans range from 78k to 117k px²
  // (measured on all 114 shopfronts), that is they're all rooms. A “hall” here
  // would have nothing to represent — the first large interior will want one, which
  // will be the airport terminal when it gets one (§6).
  room:   { sec: 0.4, decay: 2.2, damp: 0.56, wet: 0.28, early: [[0.004, 0.85], [0.009, 0.55], [0.014, 0.32]] },
};
// How often we check where we are. The space doesn't change in one frame, and the query
// on the buildings around the listener isn't worth it sixty times a second.
const SPACE_EVERY = 0.3;
// Within how many pixels a wall counts as a wall.
const SPACE_NEAR = 115;
// From how many **sides** the walls must come for a place to be an alley. Not
// how many walls: any pavement has three buildings at ninety pixels, but all
// on the same side, and with a simple count half of Myeongdong turned out to be an
// alley (measured: 45% of pavements). What makes an alley is being *in the
// middle*, and the difference can only be read by looking at where they come from.
const ALLEY_SIDES = 3;

export class AudioSystem {
  constructor() {
    this.ctx = null;
    this.built = false;
    this.muted = false;
    this.mix = { ...DEFAULT_MIX };
    this.load();
    this.lx = 0;
    this.ly = 0;
    this.sceneLv = { kkachi: 0, sirenFar: 0 };   // beds requested by the on-screen panel
    this._live = [];      // short sounds in progress: { g, t } with t = when to disconnect them
    this._stepD = 0;      // the player's footsteps, counted in pixels travelled
    this._flash = 0;      // lightning edge, to trigger the thunder
    this._crackle = 0;    // next crackle of the fire
    this._miniT = -1;     // last minigun shot (context time)
    this._miniG = 0;      // and how loud it arrived
    this._q = [];         // buffer reused by queries on the vehicle grid
    this._bq = [];        // likewise, for the buildings around the listener
    this.beds = null;
    this.samples = new SampleBank();
    this._takes = new Map();   // alternative takes of the same sound (`_any`)
    this._engSet = null;  // sample family the player's engine is playing
    this._pass = [];      // passing voices (see `updatePassby`)
    this._near = [];
    this._nearD = [];
    this.music = null;    // exists only with the context running, like the beds
    // Reverb: the space the convolver has now, the one it would like
    // to have, and the return gain.
    this.space = null;
    this.wantSpace = 'street';
    this._spaceT = 0;
    this._revG = 0;
  }

  /**
   * True only with a context that is **really** running. Having built it isn't
   * enough: a suspended context (user gesture never arrived, tab in the
   * background) has its clock stopped, and everything scheduled into it
   * stays queued, piling up until it restarts.
   */
  get ready() {
    return this.built && this.ctx.state === 'running';
  }

  get on() {
    return this.ready && !this.muted;
  }

  /** State readable from the console and from the test scenes. */
  get stats() {
    const b = this.beds;
    return {
      stato: this.ctx ? this.ctx.state : 'assente',
      muto: this.muted,
      voci: this._live.length,
      mix: this.mix,
      letti: b ? {
        citta: +b.city.g.toFixed(2), pioggia: +b.rain.g.toFixed(2), vento: +b.wind.g.toFixed(2),
        mare: +b.sea.g.toFixed(2), motore: +b.engine.g.toFixed(2), traffico: +b.traffic.g.toFixed(2),
        sirena: +b.siren.g.toFixed(2), rotore: +b.rotor.g.toFixed(2), fuoco: +b.fire.g.toFixed(2),
        gomme: +b.skid.g.toFixed(2), canne: +b.spin.g.toFixed(2),
        fruscio: +b.kkachi.g.toFixed(3), stanza: +b.room.g.toFixed(3), minigun: +b.mini.g.toFixed(3),
      } : null,
      spazio: this.space, verso: this.wantSpace, riverbero: +this._revG.toFixed(3),
      musica: this.music ? this.music.stats : null,
      campioni: this.samples.stats,
      motore: this._engSet,
      passaggi: this._pass.filter((p) => p.veh).map((p) => p.veh.kind),
    };
  }

  // --- start-up ----------------------------------------------------------------

  /**
   * The context is created at the user's first gesture: browsers don't let
   * audio start before then, and a context created and left suspended isn't harmless — everything
   * scheduled into it stays queued because its clock is stopped.
   * Until it gets through here, every call in this file does nothing.
   */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    this.buildGraph();
    this.ctx.resume().catch(() => {});
  }

  buildGraph() {
    const ctx = this.ctx;
    // The compressor is the only thing holding together a mix in which a grenade and
    // a footstep coexist: without it, the explosion saturates and the rest disappears.
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 14;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.28;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.mix.master;
    this.comp.connect(this.master);
    this.master.connect(ctx.destination);

    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.mix.sfx;
    this.sfx.connect(this.comp);

    this.amb = ctx.createGain();
    this.amb.gain.value = this.mix.ambient;
    this.amb.connect(this.comp);

    // Cutscene one-shots go through a bus of their own: `sceneStop` closes it in
    // an instant, and a bark that has already started mustn't survive the skip key.
    this.sceneBus = ctx.createGain();
    this.sceneBus.connect(this.sfx);

    // The music **goes through the compressor**, unlike the interface: when
    // a grenade goes off it must duck like everything else, or a piece that
    // carries on regardless over an explosion makes the explosion seem small.
    this.mus = ctx.createGain();
    this.mus.gain.value = this.mix.music;
    this.mus.connect(this.comp);

    // The interface doesn't go through the compressor: a menu click mustn't duck
    // the explosion underneath, and when paused it must be the only thing you hear.
    this.uiBus = ctx.createGain();
    this.uiBus.gain.value = this.mix.ui;
    this.uiBus.connect(this.master);

    // Reverb: a parallel send from the effects bus. Only from there — the
    // rain and the city's rumble passed through a tail turn to mud, and
    // the interface isn't in any space. The dry signal keeps reaching the
    // compressor on its own: here the wet is added, not substituted.
    this.rev = ctx.createConvolver();
    this.rev.normalize = false;   // the tails are already normalised to unit energy
    this.revOut = ctx.createGain();
    this.revOut.gain.value = 0;
    this.sfx.connect(this.rev);
    this.rev.connect(this.revOut);
    this.revOut.connect(this.comp);
    this.impulses = {};
    for (const [id, s] of Object.entries(SPACES)) this.impulses[id] = this.makeImpulse(s);
    this.space = this.wantSpace;
    this.rev.buffer = this.impulses[this.space];

    this.white = this.makeNoise(2.4, false);
    this.pink = this.makeNoise(2.4, true);
    this.buildBeds();
    this.buildPassby();
    this.samples.load(ctx);
    this.music = new MusicSystem(this);
    this.built = true;
  }

  /**
   * Precomputed noise: two and a half seconds, read at random points. Pink is
   * white passed through a one-pole filter — rain and wind with a flat
   * spectrum sound like a deep fryer.
   */
  makeNoise(seconds, pink) {
    const ctx = this.ctx;
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (pink) {
        // The factor brings pink back to the same RMS value as white: the
        // one-pole filter removes almost all the energy, and without compensation a
        // rain bed would sound three times as loud as a pistol shot (measured).
        last = last * 0.86 + w * 0.14;
        d[i] = last * 2.05;
      } else {
        d[i] = w;
      }
    }
    return buf;
  }

  /**
   * A generated impulse response: early reflections plus decaying noise.
   * It's the only way to have reverb without a file — a `ConvolverNode` wants
   * a recorded tail, and in this project files don't exist (§7).
   *
   * Three things that aren't obvious and that cost one attempt each:
   *
   * - **The two channels are different noise.** With the same noise on the right and
   *   left the tail collapses to the centre and the space disappears: it sounds
   *   louder, not wider.
   * - **The tail must be filtered as it decays**, not afterwards: a wall eats the highs
   *   before the lows, and white noise dying away without losing brightness
   *   sounds like a spring reverb, not like a room.
   * - **It must be normalised to unit energy.** A tail's energy grows with its
   *   length: without normalising, going from a room to a warehouse would raise
   *   the volume tenfold instead of widening the space.
   */
  makeImpulse(spec) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const n = Math.max(1, Math.floor(rate * spec.sec));
    const buf = ctx.createBuffer(2, n, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      let energy = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const env = Math.pow(1 - t, spec.decay);
        lp = lp * spec.damp + (Math.random() * 2 - 1) * (1 - spec.damp);
        d[i] = lp * env;
      }
      // The early reflections are added on top of the tail, offset between the two channels:
      // they're the only part the eardrum reads as “distance from a wall”.
      for (const [at, amp] of spec.early) {
        const i = Math.floor(at * rate);
        if (i >= n) continue;
        d[i] += (ch ? -amp : amp) * (0.75 + Math.random() * 0.5);
      }
      for (let i = 0; i < n; i++) energy += d[i] * d[i];
      const norm = energy > 0 ? 1 / Math.sqrt(energy) : 0;
      for (let i = 0; i < n; i++) d[i] *= norm;
    }
    return buf;
  }

  // --- settings ----------------------------------------------------------------

  load() {
    try {
      const raw = window.localStorage?.getItem(MIX_KEY);
      if (!raw) return;
      const v = JSON.parse(raw);
      if (v && typeof v === 'object') {
        for (const k of Object.keys(this.mix)) {
          if (typeof v[k] === 'number') this.mix[k] = clamp(v[k], 0, 1);
        }
        this.muted = !!v.muted;
      }
    } catch { /* no localStorage (file://, private mode): start from the defaults */ }
  }

  save() {
    try {
      window.localStorage?.setItem(MIX_KEY, JSON.stringify({ ...this.mix, muted: this.muted }));
    } catch { /* likewise */ }
  }

  setVolume(bus, value) {
    if (!(bus in this.mix)) return;
    this.mix[bus] = clamp(value, 0, 1);
    // `built`, not `ready`: the nodes exist even with a suspended context, and the volume
    // must already be right when it restarts.
    if (this.built) {
      if (bus === 'master') this.master.gain.value = this.muted ? 0 : this.mix.master;
      else if (bus === 'sfx') this.sfx.gain.value = this.mix.sfx;
      else if (bus === 'ambient') this.amb.gain.value = this.mix.ambient;
      else if (bus === 'music') this.mus.gain.value = this.mix.music;
      else if (bus === 'ui') this.uiBus.gain.value = this.mix.ui;
      // `radio` has no node: the stream lives in an `<audio>` outside the graph
      // (see `core/radio.js`), and reads this number by itself.
    }
    this.save();
  }

  setMuted(v) {
    this.muted = !!v;
    if (this.built) this.master.gain.value = this.muted ? 0 : this.mix.master;
    this.save();
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  /** Hidden tab: the loop stops and the beds would stay on by themselves. */
  setActive(v) {
    if (!this.ctx) return;
    if (v) this.ctx.resume().catch(() => {});
    else this.ctx.suspend().catch(() => {});
  }

  // --- short-sound infrastructure ----------------------------------------------

  /**
   * Prepares the destination of a short sound: gain by distance, panning by
   * horizontal offset. Returns `null` — and the caller builds nothing — if the
   * sound is too far, too quiet or if the voice cap is full.
   * `x` set to `null` means "has no position": interface, thunder, breathing.
   */
  _at(x, y, vol, life, bus) {
    if (!this.ready || this.muted || this.mix.master <= 0) return null;
    let g = vol;
    let pan = 0;
    if (x !== null && x !== undefined) {
      const dx = x - this.lx;
      const dy = y - this.ly;
      const d = Math.hypot(dx, dy);
      if (d > HEAR) return null;
      const f = 1 - d / HEAR;
      g *= f * f;
      pan = clamp(dx / PAN_W, -1, 1);
    }
    if (g < 0.005) return null;
    if (this._live.length >= MAX_VOICES) return null;
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = g;
    if (pan !== 0 && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out.connect(p);
      p.connect(bus || this.sfx);
      this._live.push({ g: out, p, t: ctx.currentTime + life + 0.1 });
    } else {
      out.connect(bus || this.sfx);
      this._live.push({ g: out, p: null, t: ctx.currentTime + life + 0.1 });
    }
    return out;
  }

  /** Oscillator with envelope. `f1` makes the frequency slide: it's half the character. */
  _tone(dest, o) {
    const ctx = this.ctx;
    const t = (o.t || 0) + ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(18, o.f1), t + (o.sweep || o.dur));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.peak ?? 0.5, t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
    return osc;
  }

  /** Burst of noise with envelope: cracks, thuds, water, footsteps. */
  _noise(dest, o) {
    const ctx = this.ctx;
    const t = (o.t || 0) + ctx.currentTime;
    const buf = o.pink ? this.pink : this.white;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = o.rate || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.peak ?? 0.5, t + (o.attack ?? 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    s.connect(g);
    g.connect(dest);
    const span = Math.max(0, buf.duration - o.dur - 0.08);
    s.start(t, Math.random() * span, o.dur + 0.08);
    return s;
  }

  /** Filter to put in front of a source. `f1` makes it slide over time. */
  _filter(dest, type, f0, q, o = {}) {
    const ctx = this.ctx;
    const t = (o.t || 0) + ctx.currentTime;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(24, o.f1), t + (o.sweep || 0.2));
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  // --- continuous beds ---------------------------------------------------------

  /**
   * A bed is a source that never switches off again: what changes is the
   * gain, damped in JS and written directly onto the parameter. Scheduling
   * ramps sixty times a second would fill the context's automation queue
   * without sounding any better.
   */
  bed(build, smooth = 0.12) {
    const node = this.ctx.createGain();
    node.gain.value = 0;
    const b = { g: 0, target: 0, node, smooth, ...build(node) };
    return b;
  }

  /**
   * Splits a bed's output into two branches: `syn` for the usual oscillators and
   * `smp` for the samples. One of the two is at zero; which one is decided by `updateX` depending on
   * whether the file has arrived. Samples are attached later, in `_loop`, because at the
   * time the beds are built they haven't been downloaded yet.
   */
  _split(node) {
    const syn = this.ctx.createGain();
    const smp = this.ctx.createGain();
    smp.gain.value = 0;
    syn.connect(node);
    smp.connect(node);
    return { syn, smp, loops: {} };
  }

  /**
   * The sample `name` looping inside `dest`, created the first time it's needed. Returns
   * the source (for `playbackRate`) or `null` if the file isn't there. It starts from a
   * random point: two beds on the same file mustn't play in sync.
   */
  _loop(b, name, dest, buf = this.samples.get(name)) {
    if (b.loops[name]) return b.loops[name];
    if (!buf) return null;   // not arrived yet: retry on the next frame
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(dest || b.smp);
    src.start(0, Math.random() * buf.duration);
    b.loops[name] = src;
    return src;
  }

  /** A sample played once, inside an `_at` destination. */
  _play(dest, buf, o = {}) {
    const ctx = this.ctx;
    const t = (o.t || 0) + ctx.currentTime;
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.playbackRate.value = o.rate || 1;
    let to = dest;
    if (o.gain !== undefined) {
      to = ctx.createGain();
      to.gain.value = o.gain;
      to.connect(dest);
    }
    if (o.len) {
      // Just one stretch of the file (the chatter): it fades out at the end, or the cut clicks.
      const f = ctx.createGain();
      f.gain.setValueAtTime(1, t + o.len - 0.06);
      f.gain.linearRampToValueAtTime(0, t + o.len);
      f.connect(to);
      to = f;
    }
    s.connect(to);
    s.start(t, o.offset || 0, o.len || undefined);
    return s;
  }

  /**
   * A recorded hit without a position (interface, cuts, panels). Returns
   * `false` if the file isn't there, and the caller plays the fallback.
   */
  _flat(name, vol, bus = this.uiBus, o) {
    const smp = this.samples.get(name);
    if (!smp) return false;
    const out = this._at(null, null, vol, smp.duration / (o?.rate || 1) + (o?.t || 0), bus);
    if (out) this._play(out, smp, o);
    return true;
  }

  /**
   * One of the takes of the same sound (`step_grass_1`, `_2`…), at random: the same
   * footstep repeated a hundred times is recognisable, three alternating takes aren't. Returns `null`
   * if there are none, that is if we stay procedural.
   */
  _any(base) {
    let list = this._takes.get(base);
    if (!list || !list.length) {
      list = [];
      for (let i = 1; i <= 4; i++) {
        const b = this.samples.get(`${base}_${i}`);
        if (b) list.push(b);
      }
      if (!list.length) { const b = this.samples.get(base); if (b) list.push(b); }
      // An empty list isn't remembered: the files arrive after the first footstep.
      if (list.length) this._takes.set(base, list);
    }
    return list.length ? list[(Math.random() * list.length) | 0] : null;
  }

  buildBeds() {
    const ctx = this.ctx;
    const loopNoise = (dest, rate = 1, pink = true) => {
      const s = ctx.createBufferSource();
      s.buffer = pink ? this.pink : this.white;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(dest);
      s.start();
      return s;
    };

    this.beds = {
      // City background: a wide rumble plus a hum of distant traffic.
      city: this.bed((node) => {
        node.connect(this.amb);
        const split = this._split(node);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 420;
        lp.connect(split.syn);
        loopNoise(lp, 0.6);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 620;
        bp.Q.value = 0.7;
        const bpg = ctx.createGain();
        bpg.gain.value = 0.5;
        bp.connect(bpg);
        bpg.connect(split.syn);
        loopNoise(bp, 0.9);
        // A2: four recordings — centre and countryside, day and night — on
        // four gains that `updateBeds` crossfades, then a low-pass that closes
        // inside a building: it's the wall, as for the rain.
        const slp = ctx.createBiquadFilter();
        slp.type = 'lowpass';
        slp.frequency.value = 18000;
        slp.connect(split.smp);
        const mix = {};
        for (const k of ['city_day', 'city_night', 'rural_day', 'rural_night']) {
          mix[k] = ctx.createGain();
          mix[k].connect(slp);
        }
        return { lp, ...split, slp, mix };
      }, 0.5),

      // Rain: the hiss is high, the rumble low. Inside a shop only the
      // filter's cutoff moves — it's the wall, not another sound.
      rain: this.bed((node) => {
        node.connect(this.amb);
        const split = this._split(node);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 900;
        hp.connect(split.syn);
        loopNoise(hp, 1.6, false);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 700;
        const lg = ctx.createGain();
        lg.gain.value = 0.7;
        lp.connect(lg);
        lg.connect(split.syn);
        loopNoise(lp, 0.8);
        // With samples the wall is no longer a filter: it's another recording,
        // rain on glass instead of on asphalt.
        const out = ctx.createGain();
        const inn = ctx.createGain();
        out.connect(split.smp);
        inn.connect(split.smp);
        return { hp, lp, ...split, out, inn };
      }, 0.35),

      wind: this.bed((node) => {
        node.connect(this.amb);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 380;
        bp.Q.value = 1.6;
        const split = this._split(node);
        bp.connect(split.syn);
        loopNoise(bp, 0.5);
        // The wind isn't flat: it breathes. A very slow LFO on the frequency is enough.
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.13;
        const lg = ctx.createGain();
        lg.gain.value = 190;
        lfo.connect(lg);
        lg.connect(bp.frequency);
        lfo.start();
        return { bp, ...split };
      }, 0.6),

      sea: this.bed((node) => {
        node.connect(this.amb);
        // The surf goes on an internal gain: modulating the bed's would mean
        // adding to the value `update` writes to it every frame.
        const split = this._split(node);
        const swell = ctx.createGain();
        swell.gain.value = 0.6;
        swell.connect(split.syn);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 800;
        lp.connect(swell);
        loopNoise(lp, 0.42);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.19;
        const lg = ctx.createGain();
        lg.gain.value = 0.4;
        lfo.connect(lg);
        lg.connect(swell.gain);
        lfo.start();
        return { lp, swell, ...split };
      }, 0.7),

      // A2 — a room's background: fridges, a kitchen, a 노래방 through
      // the wall. It exists only with samples: before, an interior just had the muffled city,
      // and it stays that way if the files are missing.
      room: this.bed((node) => {
        node.connect(this.amb);
        return { loops: {}, gains: {}, kind: null };
      }, 0.5),

      // The player's vehicle engine: two slightly detuned sawtooth
      // waves plus a breath of air. The gears are fake but they're what makes you
      // *feel* the speed: without them, the pitch rises flat to full scale.
      engine: this.bed((node) => {
        node.connect(this.sfx);
        const split = this._split(node);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 700;
        lp.connect(split.syn);
        const o1 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o1.frequency.value = 60;
        const o2 = ctx.createOscillator();
        o2.type = 'square';
        o2.frequency.value = 61;
        const g2 = ctx.createGain();
        g2.gain.value = 0.35;
        o1.connect(lp);
        o2.connect(g2);
        g2.connect(lp);
        o1.start();
        o2.start();
        const air = ctx.createBiquadFilter();
        air.type = 'bandpass';
        air.frequency.value = 1100;
        air.Q.value = 0.9;
        const ag = ctx.createGain();
        ag.gain.value = 0.25;
        air.connect(ag);
        ag.connect(split.syn);
        loopNoise(air, 1.1);
        // Sample branch: two revs (idle and high) on two crossfaded gains,
        // then a low-pass that opens with the throttle — it's the load you hear, not the revs.
        const slp = ctx.createBiquadFilter();
        slp.type = 'lowpass';
        slp.frequency.value = 6000;
        slp.Q.value = 0.5;
        slp.connect(split.smp);
        const sl = ctx.createGain();
        const sh = ctx.createGain();
        sl.connect(slp);
        sh.connect(slp);
        return { lp, o1, o2, air, ag, ...split, slp, sl, sh };
      }, 0.1),

      // The surrounding traffic: a single bed for all nearby cars. One engine per
      // vehicle would mean forty oscillators and nobody would notice.
      traffic: this.bed((node) => {
        node.connect(this.amb);
        const split = this._split(node);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 260;
        lp.connect(split.syn);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 68;
        const og = ctx.createGain();
        og.gain.value = 0.5;
        o.connect(og);
        og.connect(lp);
        o.start();
        loopNoise(lp, 0.7);
        return { lp, o, ...split };
      }, 0.4),

      // Two-tone siren. A single voice for all squad cars on the hunt: it latches onto
      // the nearest one and takes its panning and its pitch slide.
      siren: this.bed((node) => {
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) { node.connect(pan); pan.connect(this.sfx); } else node.connect(this.sfx);
        const split = this._split(node);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1200;
        bp.Q.value = 1.2;
        bp.connect(split.syn);
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = 720;
        osc.connect(bp);
        osc.start();
        // The jump between the two tones: a slow square wave on the frequency.
        const lfo = ctx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.value = 1.5;
        const lg = ctx.createGain();
        lg.gain.value = 180;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start();
        // Two recordings, wail and yelp, crossfaded with distance: up close
        // the squad car switches to yelp, as the accelerating LFO used to do.
        const wail = ctx.createGain();
        const yelp = ctx.createGain();
        wail.connect(split.smp);
        yelp.connect(split.smp);
        return { osc, lfo, pan, bp, ...split, wail, yelp };
      }, 0.25),

      // Distant siren, only for the panels (`scene`): it isn't the hunt siren
      // turned down, it's something else — a squad car passing two blocks away. A
      // triangle (few harmonics) with a slow wail and a narrow low-pass:
      // from afar the low tones and the rise-and-fall remain, not the high thread.
      // It goes through the effects bus to pick up the street's reverb.
      sirenFar: this.bed((node) => {
        node.connect(this.sfx);
        const split = this._split(node);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        lp.Q.value = 0.5;
        lp.connect(split.syn);
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = 640;
        osc.connect(lp);
        osc.start();
        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.32;
        const lg = ctx.createGain();
        lg.gain.value = 170;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start();
        return { osc, lfo, lp, ...split };
      }, 0.6),

      // Rotor: noise cut low and "blades" obtained by modulating the gain.
      rotor: this.bed((node) => {
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) { node.connect(pan); pan.connect(this.sfx); } else node.connect(this.sfx);
        const split = this._split(node);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 380;
        const chop = ctx.createGain();
        chop.gain.value = 0.45;
        lp.connect(chop);
        chop.connect(split.syn);
        loopNoise(lp, 0.75);
        const lfo = ctx.createOscillator();
        lfo.type = 'sawtooth';
        lfo.frequency.value = 11;
        const lg = ctx.createGain();
        lg.gain.value = 0.5;
        lfo.connect(lg);
        lg.connect(chop.gain);
        lfo.start();
        const thrum = ctx.createOscillator();
        thrum.type = 'triangle';
        thrum.frequency.value = 52;
        const tg = ctx.createGain();
        tg.gain.value = 0.3;
        thrum.connect(tg);
        tg.connect(split.syn);
        thrum.start();
        return { lp, lfo, thrum, pan, ...split };
      }, 0.3),

      fire: this.bed((node) => {
        node.connect(this.sfx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 850;
        bp.Q.value = 0.6;
        const split = this._split(node);
        bp.connect(split.syn);
        loopNoise(bp, 1.3, false);
        return { bp, ...split };
      }, 0.4),

      skid: this.bed((node) => {
        node.connect(this.sfx);
        const split = this._split(node);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1500;
        bp.Q.value = 2.4;
        bp.connect(split.syn);
        loopNoise(bp, 1.2, false);
        return { bp, ...split };
      }, 0.15),

      // Band hiss of `91.45`. **It's 까치's voice**: the panels are
      // silent by decision (`08-domande-aperte.md`, point 1), so what
      // makes that radio recognisable isn't a timbre but the background — and the
      // silences the script writes exist only if this is underneath.
      // It doesn't go through the reverb: a radio isn't in any room.
      kkachi: this.bed((node) => {
        node.connect(this.amb);
        const split = this._split(node);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 2100;
        bp.Q.value = 0.8;
        bp.connect(split.syn);
        loopNoise(bp, 1.5, false);
        return { bp, ...split };
      }, 0.25),

      // Minigun barrels spinning up: it rises before the first shot, and it's
      // half the weapon's character.
      spin: this.bed((node) => {
        node.connect(this.sfx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 900;
        bp.Q.value = 3;
        bp.connect(node);
        const split = this._split(node);
        bp.connect(split.syn);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 120;
        o.connect(bp);
        o.start();
        return { o, bp, ...split };
      }, 0.12),

      // A3 — the minigun firing. At 22 shots a second one sample per shot
      // muddles the tails and uses up the voices: with samples the fire is a loop that
      // stays on as long as shots keep coming (`shot` writes `_miniT`).
      mini: this.bed((node) => {
        node.connect(this.sfx);
        return { loops: {} };
      }, 0.05),
    };
    // The list is built once: `Object.values` in the middle of the loop would allocate
    // an array every frame.
    this._bedList = Object.values(this.beds);
  }

  /**
   * The passing voices: the *real* engine of the nearest cars, each with its own
   * panning, its own distance low-pass and its own Doppler. They exist only with
   * samples — with oscillators they'd be three identical buzzes — and they go through the
   * effects bus, so they pick up the reverb of the alley they speed past you in.
   */
  buildPassby() {
    const ctx = this.ctx;
    for (let i = 0; i < PASS_VOICES; i++) {
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { g.connect(pan); pan.connect(this.sfx); } else g.connect(this.sfx);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3000;
      lp.connect(g);
      this._pass.push({ g, pan, lp, src: null, veh: null, keep: false, lv: 0, rate: 1 });
    }
  }

  /** The pair of samples of an engine family, or `null` if a file is missing. */
  _engineBufs(set) {
    const one = this.samples.get(set);
    if (one) return { low: one, high: one };
    const low = this.samples.get(`${set}_low`);
    const high = this.samples.get(`${set}_high`);
    return low && high ? { low, high } : null;
  }

  // --- loop --------------------------------------------------------------------

  update(dt, game) {
    if (!this.ctx) return;
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    // Clearing finished sounds: the nodes stay attached to the bus until they're
    // disconnected, and a graph growing by twenty nodes a second gets noticed.
    for (let i = this._live.length - 1; i >= 0; i--) {
      if (this._live[i].t > now) continue;
      const v = this._live[i];
      v.g.disconnect();
      if (v.p) v.p.disconnect();
      this._live.splice(i, 1);
    }
    if (this.muted) return;

    const cam = game.camera;
    this.lx = cam.cx;
    this.ly = cam.cy;

    this.updateBeds(dt, game);
    this.updateSpace(dt, game);
    for (const b of this._bedList) {
      b.g = damp(b.g, b.target, b.smooth, dt);
      b.node.gain.value = b.g;
    }
    // The music runs even when paused and with a menu open: it's the only thing that doesn't
    // have a `duck`, because in those two moments it's the only thing you hear.
    this.music.update(dt, game);
  }

  /**
   * Which space we're playing in. The convolver's tail can't be changed
   * on the fly without it being heard, so the same trick as the music is used (§5.19):
   * the return is faded to zero and **only then** is the new response put in. The
   * dry signal is never interrupted, so the transition sounds like a room
   * opening up, not like a cut.
   */
  updateSpace(dt, game) {
    this._spaceT -= dt;
    if (this._spaceT <= 0) {
      this._spaceT = SPACE_EVERY;
      this.wantSpace = this.pickSpace(game);
    }
    // No `duck` when paused, unlike the beds: the send is a fraction
    // of the dry signal, and the dry signal isn't ducked (the `sfx` bus stays full). Lowering
    // only the wet would change the room with a menu open instead of lowering the
    // world, which is something else entirely.
    const want = this.space === this.wantSpace ? SPACES[this.space].wet : 0;
    this._revG = damp(this._revG, want, 0.22, dt);
    this.revOut.gain.value = this._revG;
    if (this.space !== this.wantSpace && this._revG < 0.004) {
      this.space = this.wantSpace;
      this.rev.buffer = this.impulses[this.space];
    }
  }

  /**
   * Where we are, in terms of walls. Inside, the floor plan decides; outside, the
   * buildings around the listener are counted, which is the cheapest way to tell an
   * alley from an avenue: in an alley the buildings are *all* less than a hundred pixels away,
   * on an avenue there are two on the other side of the carriageway, in the countryside
   * none. No new data in `citygen`: the building grid is already there.
   */
  pickSpace(game) {
    if (game.indoors) return 'room';
    // Above the rooftops nothing bounces: in the air you're in the most open place there is.
    const v = game.player.vehicle;
    if (v && !game.player.onFoot && v.z > 30) return 'open';
    // Which sides the walls are on: north, east, south, west as four bits.
    let sides = 0;
    const near2 = SPACE_NEAR * SPACE_NEAR;
    for (const b of game.city.buildingGrid.queryRect(
      this.lx - SPACE_NEAR, this.ly - SPACE_NEAR, SPACE_NEAR * 2, SPACE_NEAR * 2, this._bq)) {
      const dx = clamp(this.lx, b.x, b.x + b.w) - this.lx;
      const dy = clamp(this.ly, b.y, b.y + b.h) - this.ly;
      const d2 = dx * dx + dy * dy;
      if (d2 > near2) continue;
      // Inside a building's outline (it happens to the camera, not the player):
      // it's closed on all sides by definition.
      if (d2 < 1) return 'alley';
      sides |= Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 4 : 8);
    }
    let n = 0;
    for (let m = sides; m; m >>= 1) n += m & 1;
    if (n >= ALLEY_SIDES) return 'alley';
    return n > 0 ? 'street' : 'open';
  }

  updateBeds(dt, game) {
    const beds = this.beds;
    for (const b of this._bedList) b.target = 0;
    // When paused the world is lowered but not switched off: a hard cut on the beds
    // sounds like a fault. The interface stays full, it has a bus of its own. How much it's
    // lowered is said by the mode (`core/modes.js`): a menu 0.22, the panels
    // much more, because there the world isn't there at all.
    const duck = game.mode.duck;
    const pl = game.player;
    const dc = game.dayCycle;
    const indoors = game.indoors;

    // Urban background. In the countryside the wind remains, in the centre the rumble; at night
    // it drops but doesn't vanish (§5.11: the city doesn't switch off, it thins out).
    const urban = indoors ? 0.35 : clamp(game.city.urbanAt(pl.x, pl.y), 0, 1);
    const alive = 0.45 + 0.55 * clamp(game.trafficScale, 0, 1.4);
    beds.city.target = duck * (0.014 + urban * 0.042) * alive * (indoors ? 0.45 : 1);
    beds.city.lp.frequency.value = indoors ? 220 : 420;
    this.ambientSamples(game, urban, indoors);

    // Rain and wind. Under a roof the water sounds muffled: the filter's cutoff
    // changes, not the sound — it's the wall, and it reads as such.
    const rain = dc.rain;
    beds.rain.target = duck * rain * (indoors ? 0.028 : 0.085);
    beds.rain.hp.frequency.value = indoors ? 380 : 900;
    beds.wind.target = duck * (0.008 + dc.wind * (indoors ? 0.008 : 0.038));

    // Sea: the surf grows as you approach the shoreline.
    if (!indoors && game.city.coastAt) {
      const shore = game.city.coastAt(pl.y);
      beds.sea.target = duck * 0.05 * clamp(1 - (pl.x - shore) / 1500, 0, 1);
    }
    this.updateRoom(game, duck);

    this.updateVehicles(dt, game, duck);
    this.updatePolice(dt, game, duck);
    this.updateFires(dt, game, duck);

    // 까치's band. It rises **in the silences**: while there's a line on screen
    // it stays underneath, and between one line and the next it goes back to being the only thing you
    // hear. It follows the radio volume, not the ambience one: it's the same
    // dial that turns up the real stations (§5.14).
    const kk = game.kkachi;
    if (kk?.visible) {
      beds.kkachi.target = duck * this.mix.radio * (kk.line?.text ? 0.02 : 0.05);
    }

    // Beds requested by a panel (`scene`). They don't go through the mode's
    // `duck`: the cutscene lowers it to 0.12 because the world isn't there, but these
    // *are* the scene. The hiss follows the radio dial as in the street.
    const sc = this.sceneLv;
    beds.kkachi.target = Math.max(beds.kkachi.target, sc.kkachi * this.mix.radio);
    beds.sirenFar.target = sc.sirenFar;
    // A6 — the hiss of `91.45` and the squad car two blocks away, recorded.
    // They're attached only when needed: a loop running at zero still costs.
    for (const [b, name, key] of [[beds.kkachi, 'radio_static', 'static'], [beds.sirenFar, 'siren_far', 'sirenFar']]) {
      const on = b.target > 0 || b.g > 0.001 ? this._loop(b, name) : null;
      b.syn.gain.value = on ? 0 : 1;
      b.smp.gain.value = on ? SMP[key] : 0;
    }

    // Minigun barrels: `spin` is already the dial, here it becomes pitch and volume.
    if (pl.spin > 0.01 && pl.onFoot) {
      beds.spin.target = duck * 0.1 * pl.spin;
      beds.spin.o.frequency.value = 90 + pl.spin * 340;
    }
    const sp = this._loop(beds.spin, 'minigun_spin');
    if (sp) sp.playbackRate.value = 0.45 + 0.55 * pl.spin;
    beds.spin.syn.gain.value = sp ? 0 : 1;
    beds.spin.smp.gain.value = sp ? SMP.spin : 0;
    // The minigun's fire: on as long as shots keep coming, with a margin of two
    // shots so that a slow frame doesn't break it.
    const M = beds.mini;
    if (this._loop(M, 'gun_minigun', M.node) && this.ctx.currentTime - this._miniT < 0.1) {
      M.target = duck * this._miniG * SMP.mini;
    }

    this.updateWalk(dt, game);
    this.updateThunder(dt, game);
  }

  /**
   * A2: the ambience beds on samples. The volume stays what `updateBeds`
   * has already written (urbanity, weather, shoreline); here we choose *which* recording
   * plays. The urban background is a four-way crossfade: centre or countryside is said by
   * `urbanAt`, day or night by the street lamps (`light.lamps`), which are the same
   * dial that lights the signs — so the sound changes when the light changes.
   */
  ambientSamples(game, urban, indoors) {
    const B = this.beds;
    const C = B.city;
    let ok = true;
    for (const k in C.mix) ok = !!this._loop(C, k, C.mix[k]) && ok;
    if (ok) {
      const n = clamp(game.dayCycle.light.lamps, 0, 1);
      // The countryside has little to say: its birds mustn't end up below the
      // floor the volume formula (`0.014 + urban × …`) leaves it.
      // Inside you hear the street through the wall: crickets and birds passed through the
      // low-pass become a nameless hum, so only the two urban rings.
      const u = indoors ? 1 : clamp(urban * 1.4 - 0.2, 0, 1);
      C.mix.city_day.gain.value = Math.sqrt(u * (1 - n));
      C.mix.city_night.gain.value = Math.sqrt(u * n);
      C.mix.rural_day.gain.value = Math.sqrt((1 - u) * (1 - n)) * 1.6;
      C.mix.rural_night.gain.value = Math.sqrt((1 - u) * n) * 1.6;
      C.slp.frequency.value = indoors ? 500 : 18000;
    }
    C.syn.gain.value = ok ? 0 : 1;
    C.smp.gain.value = ok ? SMP.city : 0;

    const R = B.rain;
    const ro = this._loop(R, 'rain_out', R.out);
    const ri = this._loop(R, 'rain_in', R.inn);
    const rok = ro && ri;
    if (rok) {
      R.out.gain.value = indoors ? 0 : 1;
      R.inn.gain.value = indoors ? 0.8 : 0;
    }
    R.syn.gain.value = rok ? 0 : 1;
    R.smp.gain.value = rok ? SMP.rain : 0;

    for (const [bed, name] of [[B.wind, 'wind'], [B.sea, 'sea']]) {
      const src = this._loop(bed, name);
      bed.syn.gain.value = src ? 0 : 1;
      bed.smp.gain.value = src ? SMP[name] : 0;
    }
  }

  /** The background of the interior you're in: see `ROOM_TONE`. */
  updateRoom(game, duck) {
    const R = this.beds.room;
    if (!game.indoors) return;
    let tone = ROOM_QUIET;
    let radio = false;
    const f = game.metro?.inside ? null : game.shops?.floor;
    if (f?.openNow && ROOM_TONE[f.biz.id]) tone = ROOM_TONE[f.biz.id];
    if (f?.openNow && f.biz.radio) radio = true;
    const [name, lv] = tone;
    if (!R.gains[name]) {
      R.gains[name] = this.ctx.createGain();
      R.gains[name].connect(R.node);
    }
    if (!this._loop(R, name, R.gains[name])) return;
    // Entering a venue is already a cut (the floor plan changes abruptly): the
    // background can change abruptly too, without a fade.
    if (R.kind !== name) {
      for (const k in R.gains) R.gains[k].gain.value = k === name ? 1 : 0;
      R.kind = name;
    }
    // With the shop's radio on, the background acts as background, not as the star.
    R.target = duck * lv * (radio ? 0.55 : 1);
  }

  /** The player's engine, the hum of surrounding traffic, tyre squeal. */
  updateVehicles(dt, game, duck) {
    const beds = this.beds;
    const v = game.player.vehicle;
    const E = beds.engine;
    let sampled = false;
    if (v && !game.player.onFoot && !v.dead) {
      const spec = VEHICLE_TYPES[v.kind];
      const frac = clamp(Math.abs(v.speed) / spec.topSpeed, 0, 1);
      // Fake gears: the revs climb again at every shift instead of rising flat
      // to full scale. It's the classic trick of synthetic engines, and without it
      // an accelerating car sounds like a siren.
      const g = frac * 3.4;
      const rpm = 0.3 + (g - Math.floor(g)) * 0.7;
      const eng = ENGINE[v.kind];
      const bufs = eng && this._engineBufs(eng.set);
      if (bufs) {
        sampled = true;
        this.engineSamples(E, eng, bufs, rpm, frac, v.throttle > 0.1, spec);
        E.target = duck * SMP.engine * (0.55 + rpm * 0.55 + (v.throttle > 0.1 ? 0.15 : 0));
      } else if (spec.air === 'rotor' && this.samples.get('heli')) {
        // The helicopter is its rotor (`updatePolice`): an engine underneath muddies it.
        E.target = 0;
      } else {
        // A bus doesn't rev like a sports car: the displacement is in the mass.
        const base = spec.marine ? 30 : spec.air ? 74 : 64 / Math.sqrt(spec.mass);
        const f = base * (0.85 + rpm * 1.9);
        E.o1.frequency.value = f;
        E.o2.frequency.value = f * 1.012;
        E.lp.frequency.value = 320 + rpm * 2000 + frac * 900;
        // On water the breath is the hull slapping, and it counts more than the engine.
        E.air.frequency.value = spec.marine ? 480 : 900 + frac * 1400;
        E.ag.gain.value = spec.marine ? 0.45 + frac * 0.7 : 0.18 + frac * 0.35;
        E.target = duck * (0.028 + rpm * 0.036 + (v.throttle > 0.1 ? 0.012 : 0));
      }
    }
    E.syn.gain.value = sampled ? 0 : 1;
    E.smp.gain.value = sampled ? 1 : 0;

    // Surrounding traffic and tyres: a single pass over nearby vehicles. Inside a
    // building `vehicleGrid` is empty by construction, so no guard is needed.
    let hum = 0;
    let slip = 0;
    const near3 = this._near;
    const nd = this._nearD;
    near3.length = 0;
    nd.length = 0;
    // `_q` is reused: a query per frame that allocates an array is a query that
    // allocates 60 arrays a second.
    for (const o of game.vehicleGrid.queryCircle(this.lx, this.ly, 900, this._q)) {
      if (o.dead || o === v) continue;
      const d = Math.hypot(o.x - this.lx, o.y - this.ly);
      const near = 1 - d / 900;
      if (Math.abs(o.speed) > 20) hum += near * near * clamp(Math.abs(o.speed) / 300, 0, 1);
      if (o.slip > 60) slip = Math.max(slip, near * clamp((o.slip - 60) / 200, 0, 1));
      // The three nearest moving ones, kept sorted by hand: a `sort` every
      // frame on forty cars would cost more than all the rest of this function.
      if (d < PASS_R && Math.abs(o.speed) > 25 && ENGINE[o.kind]) {
        let i = near3.length;
        while (i > 0 && nd[i - 1] > d) i--;
        if (i < PASS_VOICES) {
          near3.splice(i, 0, o);
          nd.splice(i, 0, d);
          if (near3.length > PASS_VOICES) near3.length = nd.length = PASS_VOICES;
        }
      }
    }
    if (v && v.slip > 60) slip = Math.max(slip, clamp((v.slip - 60) / 200, 0, 1));
    const T = beds.traffic;
    T.target = duck * clamp(hum * 0.018, 0, 0.05);
    T.lp.frequency.value = 200 + clamp(hum, 0, 4) * 60;
    T.o.frequency.value = 60 + clamp(hum, 0, 4) * 8;
    const ts = this._loop(T, 'traffic');
    T.syn.gain.value = ts ? 0 : 1;
    T.smp.gain.value = ts ? SMP.traffic : 0;
    const K = beds.skid;
    K.target = duck * slip * 0.1;
    const ks = this._loop(K, 'skid');
    if (ks) ks.playbackRate.value = 0.9 + slip * 0.2;
    K.syn.gain.value = ks ? 0 : 1;
    K.smp.gain.value = ks ? SMP.skid : 0;
    this.updatePassby(dt, duck);
  }

  /**
   * The player's engine on samples. The low rev accelerates with the rev counter up to
   * where it would sound like cardboard, and by then the high rev has already replaced it: it's the way
   * driving games make engines with only two recordings.
   */
  engineSamples(E, eng, bufs, rpm, frac, onGas, spec) {
    if (this._engSet !== eng.set) {
      // Change of vehicle: out with the old sources, in with the new ones. It happens
      // on getting on board, that is with the bed at zero, so the cut isn't heard.
      for (const k in E.loops) { E.loops[k].stop(); E.loops[k].disconnect(); }
      E.loops = {};
      this._engSet = eng.set;
    }
    const lo = this._loop(E, 'lo', E.sl, bufs.low);
    const hi = bufs.high !== bufs.low ? this._loop(E, 'hi', E.sh, bufs.high) : null;
    const p = eng.pitch;
    if (hi) {
      lo.playbackRate.value = p * (0.92 + (rpm - 0.3) * 1.15);
      hi.playbackRate.value = p * (0.78 + (rpm - 0.3) * 0.5);
      const x = clamp((rpm - 0.42) / 0.36, 0, 1);
      const w = x * x * (3 - 2 * x);
      // Constant-power crossfade: with two linear gains, halfway the
      // engine would lose 3 dB precisely where the gear rises.
      E.sl.gain.value = Math.cos(w * Math.PI / 2);
      E.sh.gain.value = Math.sin(w * Math.PI / 2);
    } else {
      // Boat and plane have a single rev: no gears, just the speed.
      lo.playbackRate.value = p * (0.8 + frac * 0.55 + (rpm - 0.3) * (spec.marine ? 0 : 0.2));
      E.sl.gain.value = 1;
      E.sh.gain.value = 0;
    }
    E.slp.frequency.value = onGas ? 9000 : 2200 + rpm * 2500;
  }

  /** The engine of the three nearest cars: see `buildPassby`. */
  updatePassby(dt, duck) {
    const near = this._near;
    const slots = this._pass;
    for (const s of slots) {
      s.keep = false;
      for (let i = 0; i < near.length; i++) if (near[i] === s.veh) s.keep = true;
    }
    for (let i = 0; i < near.length; i++) {
      const o = near[i];
      let taken = false;
      for (const s of slots) if (s.veh === o) taken = true;
      if (taken) continue;
      // A voice is handed over only when it has already faded: changing file at full volume
      // would sound like an engine skipping.
      for (const s of slots) {
        if (s.keep || s.lv > 0.004) continue;
        this._assignPass(s, o);
        break;
      }
    }
    for (const s of slots) {
      let want = 0;
      const o = s.veh;
      if (s.keep && o && !o.dead) {
        const dx = o.x - this.lx;
        const dy = o.y - this.ly;
        const d = Math.hypot(dx, dy) || 1;
        const f = clamp(1 - d / PASS_R, 0, 1);
        const sp = clamp(Math.abs(o.speed) / VEHICLE_TYPES[o.kind].topSpeed, 0, 1);
        want = f * f * (0.35 + sp * 0.65) * SMP.pass;
        const closing = -(o.vx * dx + o.vy * dy) / d;
        const dop = 1 + clamp(closing / 3400, -0.08, 0.08);
        if (s.src) s.src.playbackRate.value = s.rate * (0.85 + sp * 0.7) * dop;
        s.lp.frequency.value = 700 + f * 6000;
        if (s.pan) s.pan.pan.value = clamp(dx / PAN_W, -1, 1);
      }
      s.lv = damp(s.lv, want, 0.08, dt);
      s.g.gain.value = s.lv * duck;
      if (!s.keep && s.lv < 0.004 && s.src) {
        s.src.stop();
        s.src.disconnect();
        s.src = null;
        s.veh = null;
      }
    }
  }

  _assignPass(s, o) {
    const eng = ENGINE[o.kind];
    const bufs = this._engineBufs(eng.set);
    if (s.src) { s.src.stop(); s.src.disconnect(); s.src = null; }
    s.veh = null;
    if (!bufs) return;
    const src = this.ctx.createBufferSource();
    src.buffer = bufs.low;
    src.loop = true;
    src.connect(s.lp);
    src.start(0, Math.random() * bufs.low.duration);
    s.src = src;
    s.veh = o;
    s.keep = true;
    // Each car slightly different from the others, always the same: two saloons
    // passing together mustn't sound like an echo.
    s.rate = eng.pitch * (0.94 + ((o.id * 37) % 13) / 100);
  }

  /** Siren of the nearest squad car and helicopter: one voice each. */
  updatePolice(dt, game, duck) {
    const beds = this.beds;
    const P = game.police;
    if (!P) return;
    let best = null;
    let bestD = 1400;
    let count = 0;
    const scan = (list) => {
      for (const c of list) {
        if (!c.siren || c.dead) continue;
        count++;
        const d = Math.hypot(c.x - this.lx, c.y - this.ly);
        if (d < bestD) { bestD = d; best = c; }
      }
    };
    scan(P.cars);
    scan(P.boats);
    // The neighbourhood squad cars (`life.js`) have their sirens on too: they're
    // vehicles like the others, and without this line a chase that doesn't
    // involve the player would be silent.
    if (game.life) scan(game.life.units);
    if (best) {
      const f = 1 - bestD / 1400;
      beds.siren.target = duck * (0.022 + 0.04 * f) * Math.min(1.6, 0.7 + count * 0.3);
      if (beds.siren.pan) beds.siren.pan.pan.value = clamp((best.x - this.lx) / PAN_W, -1, 1);
      // Doppler effect: the squad car overtaking you drops in pitch. It costs one line and
      // it's the only thing that makes you hear *where it's going* instead of where it is.
      const dx = (best.x - this.lx) / (bestD || 1);
      const dy = (best.y - this.ly) / (bestD || 1);
      const closing = -(best.vx * dx + best.vy * dy);
      beds.siren.osc.frequency.value = 700 * (1 + clamp(closing / 2400, -0.12, 0.12));
      beds.siren.lfo.frequency.value = bestD < 500 ? 2.4 : 1.4;   // up close it becomes a yelp
      const S = beds.siren;
      const w = this._loop(S, 'siren_wail', S.wail);
      const y = this._loop(S, 'siren_yelp', S.yelp);
      if (w && y) {
        const dop = 1 + clamp(closing / 3000, -0.08, 0.08);
        w.playbackRate.value = y.playbackRate.value = dop;
        const near = clamp((700 - bestD) / 400, 0, 1);
        S.wail.gain.value = Math.cos(near * Math.PI / 2);
        S.yelp.gain.value = Math.sin(near * Math.PI / 2);
        S.syn.gain.value = 0;
        S.smp.gain.value = SMP.siren;
      } else {
        S.syn.gain.value = 1;
        S.smp.gain.value = 0;
      }
    }

    const c = P.chopper;
    const air = game.player.vehicle;
    // Rotor: the police one or the one you're piloting, whichever is louder.
    let rx = 0;
    let rg = 0;
    let rate = 11;
    if (c) {
      const d = Math.hypot(c.x - this.lx, c.y - this.ly);
      if (d < 1800) { rg = 0.06 * (1 - d / 1800); rx = c.x; }
    }
    if (air && !game.player.onFoot && VEHICLE_TYPES[air.kind].air === 'rotor') {
      rg = Math.max(rg, 0.09);
      rx = air.x;
      rate = 12 + clamp(Math.abs(air.speed) / 200, 0, 1) * 4;
    }
    const R = beds.rotor;
    R.target = duck * rg;
    R.lfo.frequency.value = rate;
    const rs = this._loop(R, 'heli');
    if (rs) rs.playbackRate.value = 0.86 + (rate - 11) * 0.06;
    R.syn.gain.value = rs ? 0 : 1;
    R.smp.gain.value = rs ? SMP.rotor : 0;
    if (beds.rotor.pan) beds.rotor.pan.pan.value = clamp((rx - this.lx) / PAN_W, -1, 1);
  }

  /** Fires: a crackling bed plus a few sharp pops. */
  updateFires(dt, game, duck) {
    const fires = game.projectiles?.fires;
    if (!fires || !fires.length) return;
    let g = 0;
    let near = null;
    for (const f of fires) {
      const d = Math.hypot(f.x - this.lx, f.y - this.ly);
      if (d > 900) continue;
      const w = (1 - d / 900) * clamp(f.r / 78, 0.3, 1.2);
      if (w > g) { g = w; near = f; }
    }
    const F = this.beds.fire;
    F.target = duck * clamp(g * 0.06, 0, 0.08);
    const fs = this._loop(F, 'fire');
    F.syn.gain.value = fs ? 0 : 1;
    F.smp.gain.value = fs ? SMP.fire : 0;
    // The recording crackles by itself: the synthetic pops are only for the fallback.
    if (!near || fs) return;
    this._crackle -= dt;
    if (this._crackle > 0) return;
    this._crackle = 0.08 + Math.random() * 0.22;
    const out = this._at(near.x, near.y, 0.14 * g, 0.1);
    if (!out) return;
    this._noise(this._filter(out, 'bandpass', 900 + Math.random() * 1800, 3), { dur: 0.06, peak: 0.7 });
  }

  /** The player's footsteps: counted in pixels travelled, not by time. */
  updateWalk(dt, game) {
    const pl = game.player;
    if (!pl.onFoot || pl.dying || game.paused) { this._stepD = 0; return; }
    const sp = Math.hypot(pl.vx, pl.vy);
    if (sp < 18) { this._stepD = Math.max(0, this._stepD - dt * 30); return; }
    this._stepD += sp * dt;
    if (this._stepD < 34) return;
    this._stepD = 0;
    const wet = !game.indoors && game.dayCycle.wet > 0.4;
    this.step(pl.x, pl.y, this._surface(game, pl, wet));
  }

  /** A footstep on `surface` (`step_asphalt`, `step_grass`, `step_indoor`, `step_wet`). */
  step(x, y, surface) {
    const smp = this._any(surface);
    if (smp) {
      const o = this._at(x, y, STEP_LV[surface] || 0.03, smp.duration);
      if (o) this._play(o, smp, { rate: 0.92 + Math.random() * 0.16, gain: 0.8 + Math.random() * 0.2 });
      return;
    }
    const out = this._at(x, y, 0.09, 0.09);
    if (!out) return;
    // Inside you walk on tiles, outside on wet or dry asphalt.
    const wet = surface === 'step_wet';
    const f = surface === 'step_indoor' ? 1500 : (wet ? 1100 : 620);
    this._noise(this._filter(out, 'bandpass', f * (0.9 + Math.random() * 0.2), 1.4),
      { dur: wet ? 0.07 : 0.05, peak: 0.5 });
  }

  /**
   * What the foot rests on. Rain beats everything (a puddle is a puddle even
   * in a field); grass is the countryside off the roads, where `urbanAt` drops:
   * in the city the pavements are asphalt even next to a flowerbed.
   */
  _surface(game, pl, wet) {
    if (game.indoors) return 'step_indoor';
    if (wet) return 'step_wet';
    const c = game.city;
    if (c.urbanAt && c.urbanAt(pl.x, pl.y) < 0.3 && !(c.isOnRoad && c.isOnRoad(pl.x, pl.y))) return 'step_grass';
    return 'step_asphalt';
  }

  /** Thunder follows lightning with the delay of sound: that's what gives the distance. */
  updateThunder(dt, game) {
    const f = game.dayCycle.flash;
    if (f > 0.35 && this._flash <= 0.35) {
      const far = Math.random();
      this.thunder(far);
    }
    this._flash = f;
  }

  // --- sounds: weapons ---------------------------------------------------------

  /**
   * A shot. Three layers: the crack (narrow-band noise), the body (the
   * low thump underneath) and the tail bouncing between buildings. *Everything*
   * that shoots goes through here — player, police, thugs — because `weapons.shoot` is
   * the single funnel for fire.
   */
  /**
   * A firearm. The timbre doesn't depend only on the weapon but **on how
   * far away it is**: before, enemies' weapons were yours a little quieter, and by
   * ear there was no way to tell “they're shooting at you” from “there's
   * shooting somewhere” (§6). It isn't a question of volume — `_at` already
   * does that — it's that the air eats the crack and leaves the boom: at
   * two hundred metres from a shot the tail arrives, not the crack.
   */
  shot(spec, x, y, fromPlayer = false) {
    const tone = GUN_TONE[spec.id] || gunTone(spec);
    // Your weapon is always at your ear, even if the camera has slid away with the
    // scope: you're the one pulling the trigger.
    const far = fromPlayer ? 0
      : clamp(Math.hypot(x - this.lx, y - this.ly) / FAR_RANGE, 0, 1);
    const boom = far * far;   // the boom grows late: up close it stays a shot
    if (this.shotSample(spec, tone, x, y, fromPlayer, far, boom)) return;
    const tailDur = tone.tail + boom * FAR_TAIL;
    const out = this._at(x, y, tone.gain * (fromPlayer ? 1 : 0.85), tone.dec + tailDur + 0.2);
    if (!out) return;
    // The crack loses highs and bite with distance…
    const cf = tone.f * (1 - 0.5 * far);
    const crack = this._filter(out, 'bandpass', cf, 0.8, { f1: cf * 0.45, sweep: tone.dec });
    this._noise(crack, { dur: tone.dec, peak: 0.9 * (1 - 0.55 * far), attack: 0.001 });
    // …the low thump doesn't, the lows travel.
    this._tone(out, { type: 'triangle', f0: tone.body, f1: tone.body * 0.4, dur: tone.dec * 1.6, peak: 0.7, attack: 0.002 });
    // …and what remains is the tail: longer, darker and delayed.
    if (tailDur > 0.06) {
      const tail = this._filter(out, 'lowpass', 1400 - 950 * far, 0.7, { f1: 300, sweep: tailDur });
      this._noise(tail, {
        dur: tailDur, peak: 0.22 + boom * 0.5, attack: 0.02 + far * 0.05,
        t: 0.03 + far * 0.05, pink: true,
      });
    }
  }

  /**
   * A3: the recorded shot. Up close the hit, which loses highs with distance
   * (the same low-pass the synthesised one applies to the crack); from afar
   * `gun_far` comes in, a shot already heard between buildings, which is the tail that used to be
   * made with pink noise. Returns `false` if the file isn't there.
   */
  shotSample(spec, tone, x, y, fromPlayer, far, boom) {
    if (spec.id === 'minigun') {
      if (!this.samples.get('gun_minigun')) return false;
      // Volume with distance as in `_at`, without opening a voice per shot.
      const d = fromPlayer ? 0 : Math.hypot(x - this.lx, y - this.ly);
      const f = clamp(1 - d / HEAR, 0, 1);
      this._miniG = tone.gain * f * f;
      this._miniT = this.ctx.currentTime;
      return true;
    }
    const buf = this.samples.get(`gun_${spec.id}`);
    if (!buf) return false;
    const farBuf = this.samples.get('gun_far');
    const vol = tone.gain * (GUN_SMP[spec.id] ?? 1) * (fromPlayer ? 1 : 0.85);
    const out = this._at(x, y, vol, buf.duration + (farBuf ? farBuf.duration : 0) + 0.1);
    if (!out) return true;
    const rate = 0.95 + Math.random() * 0.1;
    if (far > 0) {
      const lp = this._filter(out, 'lowpass', 14000 - 12500 * Math.sqrt(far), 0.7);
      this._play(lp, buf, { rate, gain: 1 - 0.7 * boom });
    } else {
      this._play(out, buf, { rate });
    }
    if (farBuf && boom > 0.05) {
      this._play(out, farBuf, { rate: rate * (1.05 - 0.15 * far), gain: boom * 1.1, t: 0.02 + far * 0.06 });
    }
    return true;
  }

  /** Dry fire: the click is the only way to say "it's empty" without a toast. */
  dryFire(x, y) {
    const smp = this.samples.get('dry_fire');
    if (smp) {
      const o = this._at(x, y, 0.18, smp.duration);
      if (o) this._play(o, smp, { rate: 0.95 + Math.random() * 0.1 });
      return;
    }
    const out = this._at(x, y, 0.3, 0.08);
    if (!out) return;
    this._noise(this._filter(out, 'bandpass', 2600, 6), { dur: 0.035, peak: 0.6, attack: 0.001 });
    this._tone(out, { type: 'square', f0: 900, f1: 400, dur: 0.04, peak: 0.12 });
  }

  /** Melee: the swing is always heard, the thud only if it hit something. */
  melee(spec, x, y, hit) {
    const out = this._at(x, y, 0.45, 0.6);
    if (!out) return;
    const whoosh = this.samples.get('swing');
    const hb = this.samples.get(MELEE_HIT[spec.id] || 'hit_punch');
    if (whoosh && hb) {
      // The katana slices faster than a bat: same whoosh, higher.
      const r = (spec.id === 'katana' ? 1.15 : spec.id === 'fists' ? 1.3 : 1) * (0.94 + Math.random() * 0.12);
      this._play(out, whoosh, { rate: r, gain: spec.id === 'fists' ? 0.25 : 0.4 });
      if (hit) this._play(out, hb, { rate: 0.93 + Math.random() * 0.14, t: 0.05 });
      return;
    }
    const sw = this._filter(out, 'bandpass', 900, 1.6, { f1: 320, sweep: 0.18 });
    this._noise(sw, { dur: 0.18, peak: 0.5, attack: 0.03, pink: true });
    if (!hit) return;
    const sharp = spec.id === 'katana';
    this._tone(out, { type: sharp ? 'triangle' : 'sine', f0: sharp ? 260 : 130, f1: sharp ? 90 : 55, dur: 0.2, peak: 0.9, attack: 0.002 });
    this._noise(this._filter(out, 'bandpass', sharp ? 3200 : 700, sharp ? 4 : 1.2), { dur: 0.09, peak: 0.7, attack: 0.001 });
  }

  /** Throwing a grenade or a molotov: only the whoosh of the arm. */
  throwItem(x, y) {
    const smp = this.samples.get('throw');
    const out = this._at(x, y, smp ? 0.24 : 0.3, smp ? smp.duration : 0.25);
    if (!out) return;
    if (smp) {
      this._play(out, smp, { rate: 0.95 + Math.random() * 0.1 });
      return;
    }
    const bp = this._filter(out, 'bandpass', 620, 1.2, { f1: 1500, sweep: 0.2 });
    this._noise(bp, { dur: 0.2, peak: 0.5, attack: 0.04, pink: true });
  }

  /**
   * Shock wave. `size` 0..1 scales everything: a mine and a tank blowing up are
   * the same sound at two different sizes. The long boom is what makes it
   * seem big — without a tail, an explosion is just a thud.
   */
  explosion(x, y, size = 1) {
    const s = clamp(size, 0.35, 1.4);
    // A mine or a grenade is the short blast, a car or a tank the
    // long bang with debris; within each family the size comes from the `rate`.
    const smp = this.samples.get(s < 0.85 ? 'explosion_small' : 'explosion');
    if (smp) {
      const rate = (s < 0.85 ? 1.15 - s * 0.25 : 1.2 - s * 0.25) * (0.96 + Math.random() * 0.08);
      // The recording is dense all the way through: at equal peak it weighs twice the synthesised one.
      const o = this._at(x, y, (s < 0.85 ? 1.1 : 0.85) * s, smp.duration / rate);
      if (o) this._play(o, smp, { rate });
      return;
    }
    const out = this._at(x, y, 1.1 * s, 1.6 * s);
    if (!out) return;
    this._tone(out, { type: 'sine', f0: 120 * s, f1: 26, dur: 0.7 * s, sweep: 0.5 * s, peak: 1, attack: 0.005 });
    const blast = this._filter(out, 'lowpass', 3200, 0.8, { f1: 180, sweep: 0.9 * s });
    this._noise(blast, { dur: 1.1 * s, peak: 0.9, attack: 0.004 });
    // Tail: the boom between the facades. It starts a moment later, or it muddles with the bang.
    const tail = this._filter(out, 'lowpass', 700, 0.6);
    this._noise(tail, { dur: 1.4 * s, peak: 0.2, attack: 0.15, t: 0.08, pink: true });
  }

  /** Glass breaking and a flare-up: the molotov doesn't explode, it shatters. */
  firebomb(x, y) {
    const smp = this.samples.get('molotov');
    const out = this._at(x, y, 0.75, smp ? smp.duration : 1.1);
    if (!out) return;
    if (smp) {
      // The file is almost all flare-up: the shattering glass comes from the impact sound.
      const gl = this.samples.get('glass');
      if (gl) this._play(out, gl, { rate: 1.1 + Math.random() * 0.1, gain: 0.45 });
      this._play(out, smp, { rate: 0.95 + Math.random() * 0.1, t: 0.03, gain: 0.7 });
      return;
    }
    const glass = this._filter(out, 'highpass', 2200, 0.7);
    this._noise(glass, { dur: 0.25, peak: 0.6, attack: 0.001 });
    const woof = this._filter(out, 'lowpass', 1200, 0.7, { f1: 300, sweep: 0.6 });
    this._noise(woof, { dur: 0.8, peak: 0.7, attack: 0.05, pink: true });
    this._tone(out, { type: 'sine', f0: 90, f1: 40, dur: 0.4, peak: 0.5 });
  }

  // --- sounds: vehicles --------------------------------------------------------

  /** Impact. `force` is the impact in px/s: below 90 it's a touch, above it's sheet metal. */
  impact(x, y, force) {
    const f = clamp(force / 320, 0.12, 1.2);
    const light = this.samples.get('crash_light');
    const heavy = this.samples.get('crash_heavy');
    if (light && heavy) {
      // Below half a knock the bumper, above it the sheet metal; glass above both.
      // The random `rate` is the reason ten impacts in a row aren't the same impact.
      const big = f > 0.45;
      const buf = big ? heavy : light;
      // The recording lasts longer than the synthesised one (the metal settles): the taps between
      // cars in a queue, which are the majority, must be kept well below.
      const out = this._at(x, y, 0.55 * Math.pow(f, 0.9), buf.duration + 0.2);
      if (!out) return;
      this._play(out, buf, { rate: 0.9 + Math.random() * 0.2 });
      const glass = this.samples.get('glass');
      if (f > 0.7 && glass) this._play(out, glass, { rate: 0.95 + Math.random() * 0.1, gain: 0.5, t: 0.02 });
      return;
    }
    const out = this._at(x, y, 0.5 + f * 0.7, 0.5);
    if (!out) return;
    const crunch = this._filter(out, 'bandpass', 1200 + Math.random() * 600, 1.1, { f1: 400, sweep: 0.2 });
    this._noise(crunch, { dur: 0.16 + f * 0.2, peak: 0.9, attack: 0.001 });
    this._tone(out, { type: 'triangle', f0: 140, f1: 52, dur: 0.22, peak: 0.6 * f, attack: 0.002 });
    // Above a certain knock the glass is heard too.
    if (f > 0.55) {
      const gl = this._filter(out, 'highpass', 3000, 0.8);
      this._noise(gl, { dur: 0.3, peak: 0.35, attack: 0.005, t: 0.02 });
    }
  }

  /** Horn: two square waves a fifth apart, nasal as the street demands. */
  honk(v) {
    const x = v ? v.x : null;
    const y = v ? v.y : null;
    const heavy = v && (v.kind === 'bus' || v.kind === 'truck' || v.kind === 'swat' || v.kind === 'ferry');
    const smp = this.samples.get(heavy ? 'horn_heavy' : 'horn_car');
    if (smp) {
      const out = this._at(x, y, heavy ? 0.3 : 0.22, smp.duration + 0.1);
      if (!out) return;
      // Each vehicle its own horn, always the same: the pitch comes from the id.
      const rate = v ? 0.9 + ((v.id * 53) % 21) / 100 : 1;
      this._play(out, smp, { rate });
      return;
    }
    const out = this._at(x, y, 0.4, 0.6);
    if (!out) return;
    const bp = this._filter(out, 'bandpass', 1300, 0.9);
    const f = 380 * (v && v.kind === 'bus' ? 0.6 : 1);
    this._tone(bp, { type: 'square', f0: f, dur: 0.42, peak: 0.5, attack: 0.012 });
    this._tone(bp, { type: 'square', f0: f * 1.5, dur: 0.42, peak: 0.3, attack: 0.012 });
  }

  /** Car door: getting in, getting out, the squad car picking you up. */
  carDoor(x = null, y = null) {
    const smp = this.samples.get('car_door');
    if (!smp) return this.doorClose(x, y);
    const out = this._at(x, y, 0.34, smp.duration + 0.1);
    if (out) this._play(out, smp, { rate: 0.95 + Math.random() * 0.1 });
  }

  doorClose(x = null, y = null) {
    const out = this._at(x, y, 0.32, 0.3);
    if (!out) return;
    this._noise(this._filter(out, 'lowpass', 420, 0.8), { dur: 0.14, peak: 0.9, attack: 0.002 });
    this._tone(out, { type: 'sine', f0: 110, f1: 60, dur: 0.16, peak: 0.5 });
    this._noise(this._filter(out, 'bandpass', 2400, 5), { dur: 0.04, peak: 0.35, attack: 0.001, t: 0.03 });
  }

  /**
   * The handcuffs: three ratchet clicks, ever closer together, and the clack of the tooth
   * catching. They're all **short, high** sounds — that's what distinguishes them from a
   * door — and without a tail: the bus already adds the space.
   */
  handcuffs() {
    const smp = this.samples.get('handcuffs');
    if (smp) {
      const o = this._at(null, null, 0.3, smp.duration, this.uiBus);
      if (o) this._play(o, smp);
      return;
    }
    const out = this._at(null, null, 0.34, 0.5, this.uiBus);
    if (!out) return;
    const hi = this._filter(out, 'bandpass', 3400, 6);
    [0, 0.075, 0.13].forEach((t, i) => {
      this._noise(hi, { dur: 0.02, peak: 0.5, attack: 0.001, t });
      this._tone(out, { type: 'triangle', f0: 2300 + i * 350, f1: 1500, dur: 0.035, peak: 0.22, attack: 0.001, t });
    });
    this._noise(this._filter(out, 'bandpass', 1500, 3), { dur: 0.05, peak: 0.55, attack: 0.001, t: 0.21 });
    this._tone(out, { type: 'sine', f0: 330, f1: 180, dur: 0.1, peak: 0.4, attack: 0.001, t: 0.21 });
  }

  /** Plunge into water: the band rises and then falls back, like the splash. */
  splash(x, y, size = 1) {
    const smp = this.samples.get('splash');
    if (smp) {
      const o = this._at(x, y, 0.15 * size, smp.duration);
      if (o) this._play(o, smp, { rate: (1.15 - size * 0.15) * (0.95 + Math.random() * 0.1) });
      return;
    }
    const out = this._at(x, y, 0.5 * size, 0.9);
    if (!out) return;
    const bp = this._filter(out, 'bandpass', 300, 0.9, { f1: 1800, sweep: 0.18 });
    this._noise(bp, { dur: 0.5 * size, peak: 0.8, attack: 0.01 });
    const lp = this._filter(out, 'lowpass', 900, 0.7, { f1: 240, sweep: 0.5 });
    this._noise(lp, { dur: 0.7 * size, peak: 0.4, attack: 0.06, t: 0.06, pink: true });
  }

  // --- sounds: people ----------------------------------------------------------

  /**
   * A scream. It isn't a sampled voice and doesn't try to be: it's a sawtooth
   * inside a narrow formant, with vibrato and a pitch drop. Stylised,
   * short and quiet — any more would sound fake instead of stylised.
   */
  /**
   * A scream. `voice` is the timbre of whoever screams it (see `VOICES`), `hurt` raises the
   * pitch and shortens it — it's the cry of someone who saw the car coming, not of someone who
   * heard a distant shot.
   */
  scream(x, y, voice = 'uomo', hurt = false) {
    const v = VOICES[voice] || VOICES.uomo;
    const smp = this._any(`scream_${VOICES[voice] ? voice : 'uomo'}`);
    if (smp) {
      // Whoever saw the car coming screams higher and shorter: the `rate` does it.
      const rate = (hurt ? 1.14 : 1) * (0.94 + Math.random() * 0.12);
      const o = this._at(x, y, v.gain * 0.18, smp.duration / rate);
      if (o) this._play(o, smp, { rate });
      return;
    }
    const out = this._at(x, y, v.gain, 0.7);
    if (!out) return;
    const f0 = (v.f0[0] + Math.random() * (v.f0[1] - v.f0[0])) * (hurt ? 1.18 : 1);
    const dur = hurt ? 0.4 : 0.55;
    // Two formants in parallel: that's what makes a voice *that* voice. The
    // second is narrower and quieter, as in the real vocal tract.
    const osc = this._tone(this._filter(out, 'bandpass', v.f1, 3.2),
      { type: 'sawtooth', f0, f1: f0 * 0.6, dur, sweep: dur * 0.9, peak: 0.3 * v.rough, attack: 0.05 });
    this._tone(this._filter(out, 'bandpass', v.f2, 6),
      { type: 'sawtooth', f0, f1: f0 * 0.6, dur, sweep: dur * 0.9, peak: 0.13, attack: 0.05 });
    const vib = this.ctx.createOscillator();
    vib.frequency.value = v.trem[0] + Math.random() * (v.trem[1] - v.trem[0]);
    const vg = this.ctx.createGain();
    vg.gain.value = f0 * 0.05 * v.rough;
    vib.connect(vg);
    vg.connect(osc.frequency);
    vib.start();
    vib.stop(this.ctx.currentTime + dur + 0.05);
  }

  /** Hit taken: a short grunt, darker for the player. */
  /** The cry of whoever takes a hit. Same timbre as the scream: it's the same throat. */
  hurt(x, y, isPlayer = false, voice = 'uomo') {
    const smp = this._any(`hurt_${isPlayer || !VOICES[voice] ? 'uomo' : voice}`);
    if (smp) {
      // The protagonist has the man's throat, a little lower: he's recognisable from the others.
      const rate = (isPlayer ? 0.9 : 1) * (0.94 + Math.random() * 0.12);
      const o = this._at(x, y, isPlayer ? 0.07 : 0.045, smp.duration / rate);
      if (o) this._play(o, smp, { rate });
      return;
    }
    const out = this._at(x, y, isPlayer ? 0.36 : 0.24, 0.3);
    if (!out) return;
    const v = VOICES[voice] || VOICES.uomo;
    const f0 = isPlayer ? 150 : (v.f0[0] + Math.random() * (v.f0[1] - v.f0[0])) * 0.72;
    const form = this._filter(out, 'bandpass', isPlayer ? f0 * 3 : v.f1, 3);
    this._tone(form, { type: 'sawtooth', f0, f1: f0 * 0.7, dur: 0.2, peak: 0.4, attack: 0.01 });
    this._noise(this._filter(out, 'bandpass', 700, 1.5), { dur: 0.09, peak: 0.25, attack: 0.002 });
  }

  /**
   * A few words in a huddle. It isn't a scream at low volume: it's the same throat
   * at conversation volume — lower fundamental, a single formant, no
   * vibrato. Two syllables and not one, because a single syllable sounds like a
   * cry; and not three, because three syllables are a sentence, and a sentence would want
   * words.
   */
  chatter(x, y, voice = 'uomo') {
    const v = VOICES[voice] || VOICES.uomo;
    const smp = this.samples.get('chatter');
    if (smp) {
      // A single file for everyone: a random stretch, pitch-shifted towards the voice of
      // the speaker. Half a second, like the fallback's two syllables.
      const rate = CHAT_RATE[voice] || 1;
      const len = 0.55 + Math.random() * 0.25;
      const o = this._at(x, y, v.gain * 0.09, len / rate);
      if (o) this._play(o, smp, { rate, offset: Math.random() * Math.max(0, smp.duration - len * rate), len: len / rate });
      return;
    }
    const out = this._at(x, y, v.gain * 0.34, 0.5);
    if (!out) return;
    const f0 = (v.f0[0] + Math.random() * (v.f0[1] - v.f0[0])) * 0.6;
    const form = this._filter(out, 'bandpass', v.f1 * 0.9, 2.6);
    for (let i = 0; i < 2; i++) {
      const f = f0 * (i ? 0.86 : 1);
      this._tone(form, {
        type: 'sawtooth', f0: f, f1: f * 0.92, dur: 0.13,
        peak: i ? 0.24 : 0.32, attack: 0.025, t: i * (0.15 + Math.random() * 0.06),
      });
    }
  }

  /** A body falling. Flesh doesn't resonate: a low thud and no tail. */
  bodyFall(x, y) {
    const smp = this.samples.get('body_fall');
    if (smp) {
      const o = this._at(x, y, 0.28, smp.duration);
      if (o) this._play(o, smp, { rate: 0.92 + Math.random() * 0.16 });
      return;
    }
    const out = this._at(x, y, 0.3, 0.25);
    if (!out) return;
    this._tone(out, { type: 'sine', f0: 95, f1: 45, dur: 0.18, peak: 0.7, attack: 0.004 });
    this._noise(this._filter(out, 'lowpass', 500, 0.8), { dur: 0.12, peak: 0.4, attack: 0.004 });
  }

  /** Player death: the same descent as the wanted level, in reverse. */
  playerDown() {
    if (this._flat('player_down', 0.42, this.sfx)) return;
    const out = this._at(null, null, 0.5, 1.4);
    if (!out) return;
    this._tone(out, { type: 'triangle', f0: 220, f1: 55, dur: 1.2, sweep: 1, peak: 0.4, attack: 0.02 });
    this._tone(out, { type: 'sine', f0: 110, f1: 40, dur: 1.3, sweep: 1.1, peak: 0.35, attack: 0.05 });
  }

  // --- sounds: world and interface ---------------------------------------------

  // --- panel direction (`ui/cutscene.js`) --------------------------------------

  /**
   * Beds held while the panel is on screen: `{ kkachi, sirenFar }` are gains
   * (the scale of `beds.kkachi` in the street: 0.02 under a line, 0.05 in the silences).
   * `null` switches them off with the normal ramp; `sceneStop` cuts them.
   */
  scene(levels) {
    const lv = this.sceneLv;
    lv.kkachi = levels?.kkachi || 0;
    lv.sirenFar = levels?.sirenFar || 0;
    if (!this.beds) return;
    this.beds.kkachi.smooth = this.beds.sirenFar.smooth = 0.3;
    // A new panel reopens the bus closed by a previous skip.
    if (this.ctx && levels) {
      this.sceneBus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.sceneBus.gain.setValueAtTime(1, this.ctx.currentTime);
    }
  }

  /** Skip or end: immediately silences the scene's beds and hits (silence in ~0.25 s). */
  sceneStop() {
    const lv = this.sceneLv;
    lv.kkachi = 0;
    lv.sirenFar = 0;
    if (!this.beds) return;
    this.beds.kkachi.smooth = this.beds.sirenFar.smooth = 0.04;
    this.sceneBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
  }

  /** A panel's one-shot, timed by `ui/cutscene.js`. */
  sceneSfx(kind, vol = 1) {
    if (kind === 'dog') this.dog(vol);
  }

  /**
   * A dog barking in the distance: three barks, each with its alley echo. Distant
   * means little body (low-pass at 1.1 kHz, no attack), quiet, and an echo
   * at a fifth of a second that is the reverb of a real alley. From the scene bus
   * it also enters the space's convolver.
   */
  dog(vol = 1) {
    if (this._flat('dog_far', 0.07 * vol, this.sceneBus)) return;
    const out = this._at(null, null, 0.2 * vol, 2.2, this.sceneBus);
    if (!out) return;
    const far = this._filter(out, 'lowpass', 1100, 0.7);
    const bark = (t, f, g) => {
      const body = this._filter(far, 'bandpass', f * 1.5, 1.6);
      this._tone(body, { type: 'sawtooth', f0: f, f1: f * 0.58, dur: 0.17, peak: g, attack: 0.012, t });
      this._noise(this._filter(far, 'bandpass', 900, 1.2), { dur: 0.1, peak: g * 0.5, attack: 0.008, t });
    };
    for (const [t, f] of [[0, 520], [0.4, 480], [0.74, 440]]) {
      bark(t, f, 0.9);
      bark(t + 0.21, f * 0.97, 0.3);
    }
  }

  /** Thunder. `far` 0..1: up close it's a crash, far away it's only a rumble arriving later. */
  thunder(far = 0.5) {
    const delay = 0.15 + far * 2.2;
    // The three files are normalised to the same peak: the level redoes the distance.
    const [name, lv] = far < 0.3 ? ['thunder_near', 0.5] : far < 0.65 ? ['thunder_mid', 0.4] : ['thunder_far', 0.24];
    const smp = this.samples.get(name);
    if (smp) {
      const out = this._at(null, null, lv, delay + smp.duration);
      if (out) this._play(out, smp, { t: delay, rate: 0.92 + Math.random() * 0.12 });
      return;
    }
    const out = this._at(null, null, 0.55 * (1 - far * 0.45), delay + 3);
    if (!out) return;
    if (far < 0.35) {
      const crack = this._filter(out, 'highpass', 1200, 0.7);
      this._noise(crack, { dur: 0.3, peak: 0.5, attack: 0.002, t: delay });
    }
    const rum = this._filter(out, 'lowpass', 260 - far * 120, 0.6);
    this._noise(rum, { dur: 2.4, peak: 0.9, attack: 0.12 + far * 0.5, t: delay, pink: true });
    this._tone(out, { type: 'sine', f0: 48, f1: 26, dur: 1.8, peak: 0.35, attack: 0.2, t: delay });
  }

  /** A shop door chime: two tinkles, as in the 편의점. */
  bell() {
    if (this._flat('shop_bell', 0.1)) return;
    const out = this._at(null, null, 0.3, 0.9, this.uiBus);
    if (!out) return;
    this._tone(out, { type: 'sine', f0: 1560, dur: 0.5, peak: 0.4, attack: 0.002 });
    this._tone(out, { type: 'sine', f0: 2080, dur: 0.6, peak: 0.28, attack: 0.002, t: 0.1 });
  }

  /** Pickup on the ground: two rising notes, the only thing that says "got it". */
  pickup(kind = 'ammo') {
    if (this._flat(`pickup_${PICKUP_SMP[kind] ? kind : 'ammo'}`, PICKUP_SMP[kind] || 0.26, this.uiBus, { rate: 0.97 + Math.random() * 0.06 })) return;
    const out = this._at(null, null, 0.3, 0.4, this.uiBus);
    if (!out) return;
    const base = kind === 'heal' ? 520 : 660;
    this._tone(out, { type: 'triangle', f0: base, dur: 0.12, peak: 0.4 });
    this._tone(out, { type: 'triangle', f0: base * 1.5, dur: 0.22, peak: 0.34, t: 0.08 });
  }

  /** Cash: a cash register. Two metallic blips and a rustle of paper. */
  cash(gain = true) {
    if (this._flat(gain ? 'cash_in' : 'cash_out', gain ? 0.18 : 0.6)) return;
    const out = this._at(null, null, 0.34, 0.6, this.uiBus);
    if (!out) return;
    const f = gain ? 1 : 0.6;
    this._tone(out, { type: 'square', f0: 1180 * f, dur: 0.09, peak: 0.3 });
    this._tone(out, { type: 'square', f0: 1620 * f, dur: 0.3, peak: 0.26, t: 0.06 });
    this._noise(this._filter(out, 'bandpass', 3200, 3), { dur: 0.16, peak: 0.2, attack: 0.02, t: 0.05 });
  }

  /** One more star: three rising notes, dry. One fewer: two falling. */
  star(up = true) {
    if (this._flat(up ? 'star_up' : 'star_down', up ? 0.22 : 0.2)) return;
    const out = this._at(null, null, 0.42, 0.9, this.uiBus);
    if (!out) return;
    const notes = up ? [440, 587, 880] : [660, 440];
    notes.forEach((f, i) => {
      this._tone(out, { type: 'triangle', f0: f, dur: 0.3, peak: 0.34, t: i * 0.09 });
    });
    if (up) {
      const sw = this._filter(out, 'bandpass', 900, 1.2, { f1: 2600, sweep: 0.3 });
      this._noise(sw, { dur: 0.32, peak: 0.2, attack: 0.05 });
    }
  }

  /** Interface: 'move' scroll, 'ok' confirm, 'deny' refuse, 'open'/'close'. */
  /**
   * The click of the carrier that opens and closes a 까치 call. It goes through the
   * ambience bus and not the interface one: it isn't a menu click, it's
   * something happening inside the dashboard and it must duck with everything else
   * when the world is lowered.
   */
  squelch(open = true) {
    // The two files don't weigh the same: the opening is a click, the closing a full breath.
    if (this._flat(open ? 'squelch_open' : 'squelch_close', open ? 0.2 : 0.04, this.amb)) return;
    const out = this._at(null, null, 0.26, 0.22, this.amb);
    if (!out) return;
    const bp = this._filter(out, 'bandpass', open ? 1400 : 2600, 1.2, {
      f1: open ? 2600 : 1200, sweep: 0.09,
    });
    this._noise(bp, { dur: 0.1, peak: 0.55, rate: 1.4 });
    this._tone(out, { type: 'square', f0: open ? 1150 : 720, dur: 0.04, peak: 0.05 });
  }

  ui(kind = 'move') {
    if (UI_SMP.has(kind) && this._flat(`ui_${kind}`, 0.07)) return;
    const out = this._at(null, null, 0.3, 0.3, this.uiBus);
    if (!out) return;
    switch (kind) {
      case 'ok':
        this._tone(out, { type: 'square', f0: 880, dur: 0.07, peak: 0.24 });
        this._tone(out, { type: 'square', f0: 1320, dur: 0.13, peak: 0.2, t: 0.05 });
        break;
      case 'deny':
        this._tone(out, { type: 'square', f0: 220, f1: 150, dur: 0.18, peak: 0.26 });
        break;
      case 'open':
        this._tone(out, { type: 'triangle', f0: 420, f1: 840, dur: 0.16, peak: 0.24 });
        break;
      case 'close':
        this._tone(out, { type: 'triangle', f0: 840, f1: 380, dur: 0.16, peak: 0.22 });
        break;
      default:
        this._tone(out, { type: 'square', f0: 1200, dur: 0.045, peak: 0.16 });
    }
  }

  /**
   * Test sample for the mixer: it plays **on the bus being adjusted**, or you'd
   * end up calibrating “Ambience” while listening to a click going somewhere else.
   */
  preview(bus) {
    const dest = bus === 'ambient' ? this.amb : bus === 'ui' ? this.uiBus
      : bus === 'music' ? this.mus : this.sfx;
    const out = this._at(null, null, 0.32, 0.5, dest);
    if (!out) return;
    if (bus === 'ambient') {
      const lp = this._filter(out, 'lowpass', 900, 0.8, { f1: 300, sweep: 0.4 });
      this._noise(lp, { dur: 0.4, peak: 0.7, attack: 0.04, pink: true });
    } else if (bus === 'music') {
      // A chord, not a click: music is adjusted on what it will play, and
      // almost always at that moment nothing is playing.
      for (const n of [0, 3, 7]) {
        this._tone(out, { type: 'triangle', f0: 220 * Math.pow(2, n / 12), dur: 0.5, peak: 0.3, attack: 0.02 });
      }
    } else {
      this._tone(out, { type: 'triangle', f0: 660, dur: 0.12, peak: 0.4 });
      this._tone(out, { type: 'triangle', f0: 990, dur: 0.2, peak: 0.3, t: 0.07 });
    }
  }

  /** Weapon change: the metallic click of the bar. */
  weaponSwitch() {
    const smp = this.samples.get('weapon_switch');
    const out = this._at(null, null, 0.24, smp ? smp.duration : 0.15, this.uiBus);
    if (!out) return;
    if (smp) {
      this._play(out, smp, { rate: 0.97 + Math.random() * 0.06 });
      return;
    }
    this._noise(this._filter(out, 'bandpass', 2800, 6), { dur: 0.05, peak: 0.5, attack: 0.001 });
    this._noise(this._filter(out, 'bandpass', 1500, 5), { dur: 0.06, peak: 0.3, attack: 0.001, t: 0.04 });
  }

  /** Mine arming: a single beep, it can be heard in the middle of the street. */
  beep(x, y) {
    const out = this._at(x, y, 0.22, 0.2);
    if (!out) return;
    this._tone(out, { type: 'square', f0: 1800, dur: 0.08, peak: 0.3 });
  }
}

/**
 * Timbre of a weapon that has no row in `GUN_TONE`: it's derived from rate of fire and
 * damage. A new weapon immediately sounds like something — small and fast becomes
 * high and short, slow and heavy becomes dark and long — and the hand-written row remains
 * a refinement, not an obligation (see the `/seoul-suono` skill).
 */
function gunTone(spec) {
  const heft = clamp((spec.damage || 20) / 90, 0.12, 1);
  const slow = clamp((spec.rate || 0.3) / 1.2, 0.05, 1);
  return {
    f: 2600 - heft * 1500,
    dec: 0.05 + slow * 0.32,
    body: 190 - heft * 110,
    tail: slow * 0.6,
    gain: 0.35 + heft * 0.6,
  };
}
