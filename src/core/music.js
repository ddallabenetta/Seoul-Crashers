// Game music. The same constraint as everything else applies (§7): no files, no
// assets — the notes are born from the same oscillators the guns fire with in
// `audio.js`. But music isn't one more sound, it's **direction**: the real question
// isn't what timbre it has, it's *when it starts and when it stops*.
//
// This file's answer, in three lines:
//
//   1. **Nothing plays in the street.** Seoul already has its own background (traffic, rain,
//      signs, sirens) and in the car there's the radio (§5.14), which is music chosen by the
//      player. Covering them with a bed would take away, not add.
//   2. **It plays where the game talks about itself**: the start menu (the theme), the chase
//      (pursuit) and the panels (the opening). They are the moments when there is
//      nothing to listen to *in* the world and everything to feel *about* the world — and in the
//      cutscene the world isn't there at all, so without music there would be the
//      silence of a muted tab.
//   3. **The radio always wins.** If the player has switched on their station, the
//      game's music doesn't overlap even with five stars on them.
//
// Technically it's a **look-ahead scheduler**: every frame, the notes of the next
// 0.25 s are scheduled on the context's clock. You can't play on the game loop's
// `dt` — a long frame would become a late note, and sixteen late
// notes are a song that limps. The loop decides *what*, the audio
// clock decides *when*.
import { clamp, damp } from './math.js';

// One step is a quaver. Bar = 8 steps, cycle = 4 bars.
const STEPS_PER_BAR = 8;
const BARS = 4;
const LOOKAHEAD = 0.25;

const BPM = { menu: 84, chase: 148, intro: 60, song: 96 };
// The piece's gain within the music bus. The theme sits higher than the chase:
// in the menu there's nothing else, in the street there are sirens and lead. The opening sits
// in between: it has no competition, but there are lines to read on top.
const LEVEL = { menu: 0.85, chase: 0.5, intro: 0.62, song: 0.4 };

// Semitones relative to A1 (55 Hz): `r` is the bass, `t` the triad.
const CHORDS = {
  am: { r: 0, t: [0, 3, 7] },
  f:  { r: -4, t: [-4, 0, 3] },
  c:  { r: 3, t: [3, 7, 10] },
  g:  { r: -2, t: [-2, 2, 5] },
};
// A minor, a four-bar progression. The theme breathes (i-VI-III-VII), the chase
// hits the tonic twice before moving: it's the difference between looking at
// a city and crossing it with a squad car behind you.
const PROG = {
  menu: [CHORDS.am, CHORDS.f, CHORDS.c, CHORDS.g],
  chase: [CHORDS.am, CHORDS.am, CHORDS.f, CHORDS.g],
  // The opening **always returns to the tonic**: it's a progression that leads
  // nowhere, and that's the point — they are twenty-eight panels in which the protagonist
  // doesn't decide anything yet.
  intro: [CHORDS.am, CHORDS.f, CHORDS.am, CHORDS.g],
  // The song from 1994 (opening, panel 26) under the end credits: the only piece in **C major**, the
  // relative of the game's A minor. I-vi-IV-V, the progression of every light song of that decade.
  song: [CHORDS.c, CHORDS.am, CHORDS.f, CHORDS.g],
};
// Major pentatonic on C, in semitones from A1 like everything else: the song's line.
const MAJOR = [3, 5, 7, 10, 12, 15, 17, 19];
const SONG_LINE = [4, null, 3, 2, null, 1, 2, null];

// Minor pentatonic: five notes, and it's also the scale traditional Korean music
// is built on. Everything that sings draws from here.
const PENTA = [0, 3, 5, 7, 10, 12, 15, 17];
// The chase's hook motif, in pentatonic degrees.
const RIFF = [5, 4, 5, 7, 6, 4, 3, 4];
// The theme's arpeggio: indexes into the extended triad (the fourth voice is the octave).
const ARP = [0, 2, 1, 3, 2, 1, 3, 2];
// The opening's phrase, in pentatonic degrees: five notes and three rests.
// The `null`s are the half that counts — it's in the gaps that the lines are read.
const INTRO_LINE = [4, null, 3, null, 2, 1, null, 2];

const hz = (n) => 55 * Math.pow(2, n / 12);

// Level of the recorded stings (A5): the files peak at 0.9, the notes of
// `sting` reach ~0.16.
const STING_SMP = { go: 0.3, busted: 0.15 };

export class MusicSystem {
  /** @param audio the `AudioSystem`: context, noise and mixer bus come from there. */
  constructor(audio) {
    this.audio = audio;
    this.ctx = audio.ctx;
    this.cue = null;        // piece currently playing
    this.want = null;       // piece that should be playing
    this.intensity = 0;     // 0..1: how many layers the chase has
    this.g = 0;
    this.target = 0;
    this.stepI = 0;
    this.nextT = 0;
    this.voices = 0;

    const ctx = this.ctx;
    // Two routes to the mixer. `bus` carries the piece and its gain **is** the
    // fade; the stings (arrest, start) go on `stings`, which never
    // fades — or a twist would arrive at the volume of what was there
    // before instead of at its own.
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(audio.mus);
    this.stings = ctx.createGain();
    this.stings.gain.value = 1;
    this.stings.connect(audio.mus);
  }

  get stats() {
    return {
      pezzo: this.cue, verso: this.want, volume: +this.g.toFixed(3),
      intensita: +this.intensity.toFixed(2), voci: this.voices,
      bpm: this.cue ? BPM[this.cue] : 0, battuta: Math.floor(this.stepI / STEPS_PER_BAR) % BARS,
    };
  }

  // --- direction ----------------------------------------------------------

  /**
   * Who decides what plays. It's the only point in the file that knows anything about the game, and
   * it's here on purpose: if tomorrow music has to start for a mission, you touch
   * this function and nothing else.
   */
  direct(game) {
    let want = null;
    // The panels come before the title: the cutscene starts **from** “New
    // game”, so `game.started` is still false, and without this line the menu theme
    // would keep playing under the opening.
    if (game.cutscene?.active) want = 'intro';
    // The credits play the song, once and quietly (`ui/credits.js`).
    else if (game.credits?.active) want = 'song';
    else if (!game.started) want = 'menu';
    else if (game.wanted.level >= 2 && !game.indoors && !game.player.dying) want = 'chase';
    // The radio is the music the player chose: we don't cover it.
    if (want === 'chase' && game.radio?.on) want = null;
    // M9's confession is told without music (`core/passenger.js`, `hush`).
    if (game.passenger?.hush) want = null;
    // So is M12's tower: the music goes before the top floor (`story/m12.js`).
    if (game.missions?.hush) want = null;
    this.want = want;
    this.intensity = clamp((game.wanted.level - 1) / 4, 0, 1);

    if (this.want !== this.cue) {
      // The old piece is faded to silence and only then is it changed: cutting
      // mid-bar sounds like a fault, exactly as with the beds.
      this.target = 0;
      if (this.g < 0.01) {
        this.cue = this.want;
        this.stepI = 0;
        this.nextT = this.ctx.currentTime + 0.06;
      }
    }
    if (this.cue && this.cue === this.want) {
      let lvl = LEVEL[this.cue];
      if (this.cue === 'chase') lvl *= 0.72 + 0.28 * this.intensity;
      // The panel writes the opening's direction, not this file: it only needs to
      // declare a `music` and the theme rises (the last board is the title).
      else if (this.cue === 'intro') lvl *= game.cutscene?.musicWeight ?? 1;
      this.target = lvl;
    }
  }

  update(dt, game) {
    this.direct(game);
    this.g = damp(this.g, this.target, 0.3, dt);
    this.bus.gain.value = this.g;
    if (!this.cue || this.g < 0.005) return;

    const now = this.ctx.currentTime;
    // Tab in the background, unmuted, long load: the context's clock
    // has moved on without us. We restart from now instead of
    // firing all the overdue notes in one go.
    if (this.nextT < now - 0.4) this.nextT = now + 0.05;
    const spb = 30 / BPM[this.cue];   // length of a quaver
    while (this.nextT < now + LOOKAHEAD) {
      this.step(this.stepI, this.nextT);
      this.stepI = (this.stepI + 1) % (STEPS_PER_BAR * BARS);
      this.nextT += spb;
    }
  }

  step(i, t) {
    if (this.cue === 'menu') this.stepMenu(i, t);
    else if (this.cue === 'chase') this.stepChase(i, t);
    else if (this.cue === 'intro') this.stepIntro(i, t);
    else if (this.cue === 'song') this.stepSong(i, t);
  }

  /**
   * The light song from 1994, under the end credits. An electric piano made of a sine and a soft
   * triangle playing the chord on the push of the bar (1, the "and" of 2, 4), a round bass, a brushed beat and
   * a little pentatonic line in alternate bars. It's meant to sound like a car radio, not a score.
   */
  stepSong(i, t) {
    const bar = Math.floor(i / STEPS_PER_BAR) % BARS;
    const beat = i % STEPS_PER_BAR;
    const ch = PROG.song[bar];
    if (beat === 0 || beat === 3 || beat === 6) {
      for (const n of ch.t) {
        this.note({ type: 'sine', f: hz(n + 36), t, dur: 0.6, peak: 0.05, attack: 0.006 });
        this.note({ type: 'triangle', f: hz(n + 24), t, dur: 0.7, peak: 0.03, attack: 0.01, lp: 1800 });
      }
    }
    if (beat === 0 || beat === 4) this.note({ type: 'sine', f: hz(ch.r + 12), t, dur: 0.8, peak: 0.16, attack: 0.02 });
    if (beat === 0 || beat === 4) this.kick(t, 0.14);
    if (beat === 2 || beat === 6) this.snare(t, 0.08);
    if (beat % 2 === 1) this.hat(t, 0.025);
    const deg = bar % 2 === 1 ? SONG_LINE[beat] : null;
    if (deg != null) {
      this.note({ type: 'triangle', f: hz(MAJOR[deg] + 36), t, dur: 0.45, peak: 0.05, attack: 0.01, lp: 2600 });
    }
  }

  // --- the two pieces ------------------------------------------------------

  /**
   * The theme. Slow, broad, with no real drums: a pad holding the chord, a
   * bass underneath and a moving arpeggio. The real city is running underneath
   * (§5.18), and the music mustn't narrate the action — it must carry a title.
   */
  stepMenu(i, t) {
    const bar = Math.floor(i / STEPS_PER_BAR) % BARS;
    const beat = i % STEPS_PER_BAR;
    const ch = PROG.menu[bar];
    if (beat === 0) {
      for (const n of ch.t) {
        this.note({ type: 'triangle', f: hz(n + 24), t, dur: 3.4, peak: 0.075, attack: 0.7, lp: 1500 });
      }
      this.note({ type: 'sine', f: hz(ch.r), t, dur: 2.4, peak: 0.24, attack: 0.03 });
      this.kick(t, 0.22);
    }
    if (beat === 4) this.note({ type: 'sine', f: hz(ch.r + 12), t, dur: 1.2, peak: 0.11, attack: 0.03 });
    const voices = [ch.t[0], ch.t[1], ch.t[2], ch.t[0] + 12];
    this.note({
      type: 'triangle', f: hz(voices[ARP[beat]] + 36), t,
      dur: 0.5, peak: beat % 2 ? 0.05 : 0.075, attack: 0.004, lp: 2600,
    });
    if (beat % 2 === 1) this.hat(t, 0.03);
  }

  /**
   * The opening. The same mix as the theme — it's the same game, and the cutscene starts
   * from the title — but **at half the tempo and without drums**: there are lines
   * to read on top, and music that demands attention covers them. A pad fading in
   * very slowly, a bass note every four seconds, a dull beat halfway through the bar in
   * place of the kick, and a five-note phrase that appears in alternate bars.
   *
   * `direct` decides the level by reading `cutscene.musicWeight`: on the last
   * board — the title — the piece rises, and it's the scene's only directing gesture.
   */
  stepIntro(i, t) {
    const bar = Math.floor(i / STEPS_PER_BAR) % BARS;
    const beat = i % STEPS_PER_BAR;
    const ch = PROG.intro[bar];
    if (beat === 0) {
      for (const n of ch.t) {
        this.note({ type: 'triangle', f: hz(n + 24), t, dur: 4.4, peak: 0.07, attack: 1.2, lp: 1000 });
      }
      this.note({ type: 'sine', f: hz(ch.r), t, dur: 3.2, peak: 0.2, attack: 0.06 });
    }
    // It isn't a kick, it's a heartbeat: it keeps time for the reader without asking them
    // to follow it.
    if (beat === 4) this.kick(t, 0.12);
    const deg = bar % 2 === 1 ? INTRO_LINE[beat] : null;
    if (deg != null) {
      this.note({ type: 'triangle', f: hz(PENTA[deg] + 36), t, dur: 1.3, peak: 0.055, attack: 0.02, lp: 2000 });
    }
  }

  /**
   * The chase. Kick on the crotchets, bass on the quavers, and two layers that come in with the
   * stars: the chords at three stars, the hook at four. The music tells you
   * how much trouble you're in **before** you count the stars on the HUD.
   */
  stepChase(i, t) {
    const bar = Math.floor(i / STEPS_PER_BAR) % BARS;
    const beat = i % STEPS_PER_BAR;
    const ch = PROG.chase[bar];
    if (beat % 2 === 0) this.kick(t, 0.42);
    if (beat === 2 || beat === 6) this.snare(t, 0.28);
    this.hat(t, beat % 2 ? 0.075 : 0.045);
    // The bass jumps an octave on the last quaver: it's the push that relaunches the
    // next bar, and it costs one line.
    this.bass(hz(ch.r + (beat === 7 ? 12 : 0)), t, 0.19);
    if (this.intensity > 0.35 && (beat === 3 || beat === 6)) {
      for (const n of ch.t) {
        this.note({ type: 'sawtooth', f: hz(n + 24), t, dur: 0.24, peak: 0.045, attack: 0.006, lp: 2400 });
      }
    }
    if (this.intensity > 0.7 && bar % 2 === 1) {
      const n = PENTA[RIFF[beat] % PENTA.length];
      this.note({ type: 'square', f: hz(n + 36), t, dur: 0.22, peak: 0.05, attack: 0.005, lp: 3200 });
    }
  }

  /**
   * Stings. They aren't music, they're punctuation: they last a second and a half and
   * play even with the piece off, because they arrive exactly where the music is silent.
   */
  sting(kind) {
    if (!this.audio.on) return;
    const t = this.ctx.currentTime + 0.02;
    const d = this.stings;
    // Audio rework (A5): the recorded sting, if there is one, instead of the notes.
    const smp = this.audio.samples?.get(`sting_${kind}`);
    if (smp) {
      this.audio._play(d, smp, { gain: STING_SMP[kind] ?? 0.3 });
      return;
    }
    if (kind === 'go') {
      // Start: three notes rising on the tonic and a thud. It says
      // “you're in charge now”, which is the only thing the menu can't say.
      [0, 7, 12].forEach((n, k) => {
        this.note({ type: 'triangle', f: hz(n + 24), t: t + k * 0.08, dur: 0.5, peak: 0.16, attack: 0.005, lp: 3000, dest: d });
      });
      this.kick(t + 0.16, 0.6, d);
    } else if (kind === 'busted') {
      // Arrest: two descending chords, the second longer than the first.
      [[0, 3, 7], [-2, 1, 5]].forEach((ch, k) => {
        for (const n of ch) {
          this.note({ type: 'sawtooth', f: hz(n + 12), t: t + k * 0.42, dur: k ? 1.5 : 0.42, peak: 0.09, attack: 0.02, lp: 900, dest: d });
        }
      });
    }
  }

  // --- building notes -------------------------------------------------------

  /**
   * A note. The nodes disconnect themselves when they finish (`onended`): a piece that
   * leaves twenty gains a second behind it makes the graph grow for the whole
   * session, and it's the silent way of ruining the fps of someone who never switches off.
   */
  note({ type = 'triangle', f, t, dur, peak = 0.1, attack = 0.006, lp = 0, dest = null }) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let filt = null;
    if (lp) {
      filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = lp;
      g.connect(filt);
      filt.connect(dest || this.bus);
    } else {
      g.connect(dest || this.bus);
    }
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    osc.connect(g);
    osc.start(t);
    osc.stop(t + dur + 0.03);
    this.voices++;
    osc.onended = () => {
      this.voices--;
      g.disconnect();
      if (filt) filt.disconnect();
    };
    return osc;
  }

  /** Chase bass: a sawtooth with a closing filter. It's the engine. */
  bass(f, t, peak) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.16);
    lp.Q.value = 4;
    g.connect(lp);
    lp.connect(this.bus);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = f;
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.24);
    this.voices++;
    osc.onended = () => { this.voices--; g.disconnect(); lp.disconnect(); };
  }

  kick(t, peak, dest = null) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    g.connect(dest || this.bus);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, t);
    osc.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + 0.26);
    this.voices++;
    osc.onended = () => { this.voices--; g.disconnect(); };
  }

  snare(t, peak) {
    this._noise(t, peak, 0.17, 'bandpass', 1900, 0.8);
    this.note({ type: 'triangle', f: 195, t, dur: 0.12, peak: peak * 0.4, attack: 0.002 });
  }

  hat(t, peak) {
    this._noise(t, peak, 0.045, 'highpass', 7200, 0.7);
  }

  /** Enveloped noise: uses the same two buffers `audio.js` generates at boot. */
  _noise(t, peak, dur, type, f, q) {
    const ctx = this.ctx;
    const buf = this.audio.white;
    if (!buf) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.value = f;
    filt.Q.value = q;
    g.connect(filt);
    filt.connect(this.bus);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(g);
    this.voices++;
    s.onended = () => { this.voices--; g.disconnect(); filt.disconnect(); };
    s.start(t, Math.random() * (buf.duration - dur - 0.1), dur + 0.05);
  }
}
