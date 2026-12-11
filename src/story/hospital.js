// The 병원 “성심” — what happens every time you die.
//
// The script is in `docs/storia/09-ospedale.md`, and it is the cheapest piece of the campaign
// in the game: **it asks nothing of the engine.** Waking up in a ward
// has existed since §5.16 and since §5.27 it already emits `respawn`; on top of it hangs only
// some text.
//
// **Why it sits outside the row of stages.** It is the only campaign content
// that accumulates over the whole game: if it arrived at the end, all the deaths
// before it would have been silent for nothing — and the tally M12 prints on the
// invoices would have nothing to count.
//
// Three of the script's rules are wired in here and must be respected by whoever touches them:
//
//   · **almost every awakening is a single line**, at the end of the message the
//     hospital already prints. A panel at every death, in a game where you
//     die, is a punishment — and the game has already handed out the punishment;
//   · **four awakenings are a panel**: the first, the third, the tenth and the
//     first after M12. They are the four points where the character changes register,
//     and the panels **close on their own** (`hold`), or they become something to
//     skip from memory;
//   · **the lines never repeat.** When they run out you move to the form
//     with the number, which is the only way a gag survives thirty repetitions.
//
// Jeong Han-su never comments on how you died. He doesn't know, he doesn't ask, and
// that is the character: for him it isn't a story, it's a shift.
import {
  PAPER,
  px, py, flat, wash, vignette, glow, hash,
  narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/**
 * The death count **is not a new counter**: it is `stats.deaths`, which the
 * game has kept since §5.15 and which the save already carries. Having two would mean
 * having one wrong, and the M12 scene rests on this number.
 */
function count(game) {
  return game.stats.deaths || 0;
}

// The lines that appear in the hospital's message, in order of awakening. Numbers 1,
// 3 and 10 aren't here: they are panels.
const RIGHE = {
  2: '“Welcome back. That\'s not just a figure of speech.”',
  4: '“You have only one spleen. I\'m telling you because you treat it as if you had two.”',
  5: '“The coffee from the machine on the second floor is terrible. I\'m telling you because by now you know it.”',
  6: '“From the side is better than from the front. That\'s not consolation, it\'s a statistic.”',
  7: '“The lady in the next bed asked if you\'re a policeman. I said no and she said: shame.”',
  8: '“We throw your clothes out every time. Not the black one with the tiger: that one they make me get mended. I didn\'t ask who.”',
  9: '“I\'ve stopped writing out the cause in full. Now I write *as above*.”',
};

// After M12 the lines don't go back to the old ones: three remain, in rotation, and
// all three are the same thing said three ways.
const DOPO = [
  (n) => `“${n}. I got the address wrong again.”`,
  () => '“Someone phoned asking whether you\'d been in. I said not as far as I know.”',
  () => '“Go. As far as this place is concerned you don\'t exist any more, and I assure you that\'s the most expensive thing I\'ve given you.”',
];

// --- the ward ----------------------------------------------------------------------

/**
 * The background of every 병원 panel, and it is always the same on purpose: the ward
 * never changes, and that is half of what this thread says. All that changes is how many
 * beds can be seen, that is, how far away the camera is.
 */
function corsia(P, opts = {}) {
  const ctx = P.ctx;
  const { beds = 3, close = false } = opts;
  wash(P, '#8d949c', '#5b6169', 0.55);
  // The floor, pale and shiny: it is the only thing that says “hospital” before the beds.
  ctx.fillStyle = '#767d85';
  ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
  ctx.fillStyle = 'rgba(232,238,246,0.1)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(px(P, 0.04 + i * 0.21), py(P, 0.62), P.w * 0.03, P.h * 0.38);
  }
  // The ceiling strip lights, in a row towards the back.
  for (let i = 0; i < 3; i++) {
    const u = 0.2 + i * 0.3;
    glow(P, px(P, u), py(P, 0.08), P.h * 0.22, PAPER, 0.16);
    ctx.fillStyle = 'rgba(238,242,248,0.55)';
    ctx.fillRect(px(P, u - 0.06), py(P, 0.06), P.w * 0.12, P.h * 0.016);
  }
  // The beds, lined up on the left. A curtain, a mattress, a drip stand.
  for (let i = 0; i < beds; i++) {
    const u = close ? -0.1 + i * 0.34 : 0.02 + i * 0.24;
    ctx.fillStyle = '#aeb6c0';
    ctx.fillRect(px(P, u), py(P, 0.44), P.w * 0.17, P.h * 0.2);
    ctx.fillStyle = '#c8d0da';
    ctx.fillRect(px(P, u), py(P, 0.44), P.w * 0.17, P.h * 0.05);
    ctx.fillStyle = '#6c737c';
    ctx.fillRect(px(P, u), py(P, 0.64), P.w * 0.17, P.h * 0.03);
    ctx.fillStyle = 'rgba(180,200,220,0.28)';
    ctx.fillRect(px(P, u + 0.17), py(P, 0.16), P.w * 0.02, P.h * 0.48);
    // The drip: a pole and a bag. It costs two rectangles and fills the ward.
    ctx.fillStyle = '#8f979f';
    ctx.fillRect(px(P, u + 0.15), py(P, 0.3), P.w * 0.005, P.h * 0.16);
    ctx.fillStyle = `rgba(226,236,248,${0.5 + hash(i * 3.1) * 0.3})`;
    ctx.fillRect(px(P, u + 0.142), py(P, 0.3), P.w * 0.02, P.h * 0.05);
  }
  vignette(P, 0.42);
}

/** A ward panel: background, Jeong standing, and what he says. */
function ward(id, lines, opts = {}) {
  return {
    id,
    // It closes on its own. Seven seconds is a line read calmly, and the
    // first key closes it sooner: nobody should have to learn to skip it from memory.
    hold: opts.hold || 7,
    draw(P) {
      corsia(P, opts);
      figure(P, 'jeong', px(P, opts.at ?? 0.68), py(P, 0.78), unitScale(P, 0.56, 34), 'stand', {
        crop: 34, mood: opts.mood || 'parla',
      });
      // The clipboard: a pale rectangle at hand height. It is the character's
      // object, and in the last scene it is the only thing that changes.
      const ctx = P.ctx;
      ctx.fillStyle = opts.folder === false ? 'transparent' : '#e6e9ee';
      if (opts.folder !== false) {
        ctx.fillRect(px(P, (opts.at ?? 0.68) - 0.05), py(P, 0.56), P.w * 0.1, P.h * 0.09);
        ctx.fillStyle = 'rgba(80,90,104,0.6)';
        ctx.fillRect(px(P, (opts.at ?? 0.68) - 0.04), py(P, 0.585), P.w * 0.08, P.h * 0.008);
        ctx.fillRect(px(P, (opts.at ?? 0.68) - 0.04), py(P, 0.605), P.w * 0.06, P.h * 0.008);
      }
      if (opts.narrator) narrator(P, opts.narrator);
      speech(P, lines);
    },
  };
}

export const PRIMO = [ward('osp-1', [
  { who: 'Jeong', text: '“Mr Seo. Let me explain how it works here: you arrive, we put you back together, you pay, and then we both think it over.”' },
], {
  beds: 3,
  narrator: '병원 “성심” · Jeong Han-su, director.',
})];

export const TERZO = [ward('osp-3', [
  { who: 'Jeong', text: '“Three. As a doctor I\'ll tell you one thing, and I won\'t repeat it: the body keeps count even when you forget.”' },
], { beds: 2, close: true })];

export const DECIMO = [ward('osp-10', [
  { who: 'Jeong', text: '“Mr Seo. Ten.”' },
  { who: 'Jae-min', text: '“You\'re counting?”' },
  { who: 'Jeong', text: '“Somebody else is counting. I just read it.” (looks at the chart, then at him) “I\'m not telling you to scold you. I\'m telling you because I care about you, and someone cares about you less than I do and pays all the same.”' },
], { beds: 2, close: true, hold: 11 })];

// The scene after M12. Two panels, and the second is the clipboard alone: from then
// on the player knows who pays, and the awakening lines never go back.
export const DOPO_M12 = [
  ward('osp-m12-1', [
    { who: 'Jeong', text: '“You\'ve found out.”' },
    { who: 'Jae-min', text: '“How long have you known?”' },
    { who: 'Jeong', text: '“Always. It\'s the invoices: you don\'t hide them, you send them.”' },
    { who: 'Jae-min', text: '“And you carried on.”' },
    { who: 'Jeong', text: '“I carried on putting you back on your feet, yes. They never asked me to do anything else, and if they had I would have said no.” (pause) “I think.”' },
  ], { beds: 2, close: true, mood: 'fermo', hold: 13 }),
  {
    id: 'osp-m12-2',
    hold: 8,
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#5f666e');
      glow(P, px(P, 0.5), py(P, 0.4), P.h * 0.6, PAPER, 0.14);
      // The bed below, and the clipboard resting on top, turned towards the screen.
      ctx.fillStyle = '#aeb6c0';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.4);
      ctx.fillStyle = '#e8ebf0';
      ctx.fillRect(px(P, 0.18), py(P, 0.14), P.w * 0.64, P.h * 0.56);
      ctx.fillStyle = '#cfd4dc';
      ctx.fillRect(px(P, 0.18), py(P, 0.14), P.w * 0.64, P.h * 0.1);
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(P.h * 0.06)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillStyle = '#232830';
      ctx.fillText('한성개발', px(P, 0.5), py(P, 0.215));
      ctx.font = `600 ${Math.round(P.h * 0.038)}px ui-monospace, monospace`;
      ctx.fillStyle = 'rgba(35,40,48,0.7)';
      ctx.fillText('병원 “성심” · 청구서', px(P, 0.5), py(P, 0.29));
      ctx.textAlign = 'left';
      // The invoice lines: as many as needed, and they can't be read.
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = `rgba(60,68,80,${0.28 + hash(i * 4.3) * 0.16})`;
        ctx.fillRect(px(P, 0.23), py(P, 0.35 + i * 0.045), P.w * (0.3 + hash(i * 2.7) * 0.2), P.h * 0.012);
        ctx.fillRect(px(P, 0.68), py(P, 0.35 + i * 0.045), P.w * 0.09, P.h * 0.012);
      }
      vignette(P, 0.4);
      speech(P, [
        { who: 'Jae-min', text: '“Can you stop sending them?”' },
        { who: 'Jeong', text: '“No.” (picks it up again) “I can get the address wrong.”' },
      ]);
    },
  },
];

// --- the hook -------------------------------------------------------------------------

/**
 * A single subscriber to `respawn`, and the whole thread lives in it. Order matters for
 * one thing: `respawnPlayer` emits **after** moving the player and printing
 * its two messages, so the director's line arrives after them,
 * which is exactly how it is written in the script.
 */
export function attachHospital(game) {
  game.on('respawn', () => {
    const n = count(game);
    const m = game.missions;
    const dopoM12 = m.flag('m12');

    if (dopoM12 && m.playOnce(game, 'ospedale-m12', DOPO_M12)) return;
    if (dopoM12) {
      say(game, DOPO[(n - 1) % DOPO.length](n));
      return;
    }
    if (n === 1 && m.playOnce(game, 'ospedale-1', PRIMO)) return;
    if (n === 3 && m.playOnce(game, 'ospedale-3', TERZO)) return;
    if (n === 10 && m.playOnce(game, 'ospedale-10', DECIMO)) return;
    // From the tenth on he says the number, and that's all. It is the moment he stops
    // pretending, and from there the line is always the same form with the real number.
    say(game, n >= 10 ? `“Mr Seo. ${n}.”` : (RIGHE[n] || `“Mr Seo. ${n}.”`));
  });
}

function say(game, line) {
  game.hud.toast(`Jeong Han-su — ${line}`, 5);
}
