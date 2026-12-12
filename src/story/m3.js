// M3 · “The Night Shift” — 야간 근무
//
// The script is in `docs/storia/03-atto-1.md`. Itaewon, a 편의점 at the crossroads:
// **it starts at `03:20`, the courier arrives at `04:00`**, and it's raining. It's the
// mission that teaches the clock and the weather, and the first in which the game
// asks you **not** to do anything — to watch, and to keep behind.
//
// Three things aren't decoration:
//
//   · **the tail** (`core/tail.js`) is the act's new mechanic and comes back
//     in M6 and M9. Here it's with headlights off and under the rain, which are the two ways
//     the game says “slowly” without putting up a timer;
//   · **the volume really goes down.** When Kkachi says “turn it down”, the game turns down
//     the real knob — the mixer's — and **doesn't turn it back up**. It's the piece from
//     `00-soggetto.md` §6, and it's the only scene in which keeping quiet *is* the mechanic;
//   · **the time is an appointment, not a constraint.** Whoever reaches the crossroads at
//     three in the afternoon doesn't wait twelve real minutes: they settle there and let the
//     night pass (`ctx.waitUntil`, decision 3 of `08-domande-aperte.md`).
//
// The envelope that leaves Itaewon and goes down into a Gangnam car park is **the fact
// of Act I**: from here on the player knows that the 백호파 doesn't collect from
// 한성개발, it pays it. Kkachi's line that says so (`a1-itaewon`) was already written
// in stage D and was only waiting for this mission to come true.
import { panelPhase } from '../core/missions.js';
import { findShop, findTower, tillPoint, mandaA, arrivata } from './places.js';
import {
  AMBER, PAPER, BLOOD,
  px, py, flat, wash, vignette, glow, hash,
  block, sign, rain, wetFloor, car, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/** The appointment time and the delivery time: the script's two. */
const APPUNTAMENTO = 3 + 20 / 60;
const CONSEGNA = 4;
const RITIRO = 4 + 6 / 60;
/** How much leeway the appointment allows before making you wait. */
const FINESTRA = 0.6;
/** The 편의점's coffee, at the same price as the neighbourhood price list. */
const CAFFE = 1200;
/** Where the volume goes down to when Kkachi asks to turn it down. */
const ABBASSATO = 0.12;

function sites(game) {
  if (M3._sites) return M3._sites;
  const from = game.city.spawn;
  // The minimarket at the Itaewon crossroads: open twenty-four hours, so it's
  // the only place in the campaign that doesn't need `shops.hold`.
  const conv = findShop(game, 'conv', { district: 'itaewon', near: from });
  // The Gangnam glass tower. The script says “an underground car park beneath
  // a tower with the 한성개발 sign”: the car park doesn't exist as a walkable
  // place, the tower does, and the ramp is its door — it's where the saloon
  // stops and where the tail ends.
  const torre = findTower(game, conv || from);
  M3._sites = { conv, torre };
  return M3._sites;
}

/**
 * “Turn it down.” And the volume really goes down, on both knobs that may
 * be playing: the Korean station (`mix.radio`) and the game music
 * (`mix.music`). **It doesn't come back up by itself** — whoever wants it back turns it up from the mixer,
 * and that's the whole point of the scene.
 */
function abbassa(game) {
  const a = game.audio;
  if (!a) return;
  a.setVolume('radio', Math.min(a.mix.radio, ABBASSATO));
  a.setVolume('music', Math.min(a.mix.music, ABBASSATO));
}

/** Removes the scene's two cars. A mission leaves no scrap metal behind. */
function sgombera(game) {
  for (const key of ['_furgone', '_berlina']) {
    const v = M3[key];
    if (!v) continue;
    const i = game.vehicles.indexOf(v);
    if (i >= 0) game.vehicles.splice(i, 1);
    M3[key] = null;
  }
}

// --- the panels --------------------------------------------------------------------

export const APERTURA = [
  {
    // The crossroads, and a single lit sign. The panel has one job only: to say
    // that at this hour, in this place, **there's nobody** — so the windows
    // are dark and the 편의점's green is the only thing lighting the asphalt.
    id: 'm3-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0a0f16', '#05070b', 0.55);
      // The buildings around, dark. Only two lit windows in the whole panel:
      // a city awake at three in the morning is a city that isn't frightening.
      block(P, P.x, py(P, 0.04), P.w * 0.3, P.h * 0.66, '#141a24');
      block(P, px(P, 0.72), py(P, -0.02), P.w * 0.28, P.h * 0.7, '#121822');
      block(P, px(P, 0.31), py(P, 0.16), P.w * 0.18, P.h * 0.5, '#161d28');
      ctx.fillStyle = 'rgba(255,209,120,0.5)';
      ctx.fillRect(px(P, 0.05), py(P, 0.22), P.w * 0.024, P.h * 0.035);
      ctx.fillRect(px(P, 0.84), py(P, 0.3), P.w * 0.02, P.h * 0.03);
      // The minimarket. At the first test it was a light rectangle hanging on a
      // wall: it looked like a poster, not a shop. What makes it readable
      // is three things in a row — the sign band above the glass, the
      // mullions dividing the shopfront, and **two shelves backlit**
      // inside: without something dark behind the glass, the light has no
      // room to be in.
      glow(P, px(P, 0.6), py(P, 0.5), P.h * 0.62, '#4ad98a', 0.28);
      ctx.fillStyle = '#1b232a';
      ctx.fillRect(px(P, 0.44), py(P, 0.24), P.w * 0.36, P.h * 0.44);
      // The sign band, and the glass below.
      ctx.fillStyle = '#20342c';
      ctx.fillRect(px(P, 0.44), py(P, 0.24), P.w * 0.36, P.h * 0.09);
      ctx.fillStyle = 'rgba(190,245,215,0.72)';
      ctx.fillRect(px(P, 0.46), py(P, 0.35), P.w * 0.32, P.h * 0.3);
      // Inside: two shelving units and the counter, backlit. The shelves
      // want **shelves on them**: a tall dark rectangle inside a shopfront is
      // a door, three horizontal lines inside are a row of tins.
      for (const u of [0.485, 0.585]) {
        ctx.fillStyle = 'rgba(18,32,26,0.62)';
        ctx.fillRect(px(P, u), py(P, 0.39), P.w * 0.035, P.h * 0.2);
        ctx.fillStyle = 'rgba(140,215,175,0.5)';
        for (let i = 0; i < 3; i++) ctx.fillRect(px(P, u), py(P, 0.42 + i * 0.06), P.w * 0.035, P.h * 0.008);
      }
      ctx.fillStyle = 'rgba(18,32,26,0.8)';
      ctx.fillRect(px(P, 0.46), py(P, 0.605), P.w * 0.32, P.h * 0.045);
      // The glass mullions and the door on the right.
      ctx.fillStyle = '#16211d';
      for (const u of [0.545, 0.63]) ctx.fillRect(px(P, u), py(P, 0.35), P.w * 0.008, P.h * 0.3);
      ctx.fillRect(px(P, 0.7), py(P, 0.35), P.w * 0.008, P.h * 0.3);
      ctx.fillStyle = 'rgba(150,225,190,0.5)';
      ctx.fillRect(px(P, 0.708), py(P, 0.36), P.w * 0.06, P.h * 0.29);
      sign(P, '편의점', px(P, 0.62), py(P, 0.32), { size: P.h * 0.075, color: '#4ad98a', glowR: P.h * 0.44 });
      // The crossroads. The pavement is a band with a light kerb, and the
      // stripes are **thick and horizontal**: thin ones become dashes that
      // float, and at that point there's no road underneath.
      ctx.fillStyle = '#1b2129';
      ctx.fillRect(P.x, py(P, 0.68), P.w, P.h * 0.07);
      ctx.fillStyle = 'rgba(190,205,220,0.22)';
      ctx.fillRect(P.x, py(P, 0.745), P.w, P.h * 0.008);
      ctx.fillStyle = '#12171d';
      ctx.fillRect(P.x, py(P, 0.753), P.w, P.h * 0.247);
      for (let i = 0; i < 5; i++) {
        const v = 0.79 + i * 0.05;
        ctx.fillStyle = `rgba(205,218,232,${0.1 + i * 0.03})`;
        ctx.fillRect(P.x, py(P, v), P.w, P.h * (0.012 + i * 0.004));
      }
      wetFloor(P, py(P, 0.753), ['#4ad98a'], { alpha: 0.16 });
      rain(P, 0.7);
      vignette(P, 0.62);
      narrator(P, '03:20. Itaewon, the crossroads with the convenience store.\nIt\'s the only lit sign on the whole street.');
    },
  },
  {
    // The other car. The panel's subject is **the fogged-up glass**: it says
    // by itself that it's been stationary for a while, and that someone inside is breathing. Whoever is
    // in it can't be seen, and mustn't be until panel 4.
    id: 'm3-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#0b1017', '#06080c', 0.5);
      glow(P, px(P, 0.14), py(P, 0.3), P.h * 0.6, '#4ad98a', 0.16);
      block(P, px(P, 0.66), py(P, 0.02), P.w * 0.34, P.h * 0.52, '#131923');
      ctx.fillStyle = '#141920';
      ctx.fillRect(P.x, py(P, 0.52), P.w, P.h * 0.48);
      wetFloor(P, py(P, 0.52), ['#4ad98a'], { alpha: 0.22 });
      // The car, large and in profile: it's the subject, so it takes half the panel.
      // The colour can't be near-black: on a night without streetlights a
      // dark body is a hole, and the panel is left without a subject.
      const s = P.w * 0.72;
      const cx = px(P, 0.5);
      const cy = py(P, 0.82);
      car(P, cx, cy, s, '#232a35', { glass: '#9fb3c4' });
      // The sign's green reflection on the side: it's the only thing that says
      // this car is on the other side of the street and not here.
      ctx.fillStyle = 'rgba(74,217,138,0.13)';
      ctx.fillRect(cx - s * 0.3, cy - s * 0.14, s * 0.58, s * 0.035);
      // The condensation: **the same window `car()` draws**, and not a
      // rectangle put nearby by eye. At the first test it sat underneath, and
      // looked like a broken pane with a piece of plywood in its place.
      const gx = cx - s * 0.045;
      const gy = cy - s * 0.31;
      const gw = s * 0.19;
      const gh = s * 0.12;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#dfe9f3';
      ctx.fillRect(gx, gy, gw, gh);
      ctx.restore();
      // The trickles, inside the glass: vertical, short, hanging from the bottom edge.
      ctx.fillStyle = 'rgba(70,84,100,0.75)';
      for (let i = 0; i < 6; i++) {
        const u = gx + gw * (0.08 + hash(i * 6.1) * 0.84);
        const l = gh * (0.25 + hash(i * 2.3) * 0.5);
        ctx.fillRect(u, gy + gh - l, 1.5, l);
      }
      rain(P, 0.75);
      vignette(P, 0.6);
      narrator(P, 'Across the street, a parked car.\nEngine off. The windows are fogged up from inside.');
      speech(P, [
        { text: 'It has been there a while, watching the same spot you\'re watching.', note: true },
      ]);
    },
  },
];

export const CHIUSURA = [
  {
    // The ramp. Two cars nose to nose with headlights on: the panel is all
    // backlight, and the two black silhouettes are the scene.
    id: 'm3-3',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#070a0f');
      // The mouth of the car park: concrete above, darkness in front, and water
      // coming in from the corner. The low ceiling is what says “underground”.
      ctx.fillStyle = '#1a1f27';
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.22);
      ctx.fillStyle = '#0d1117';
      ctx.fillRect(P.x, py(P, 0.22), P.w, P.h * 0.04);
      ctx.fillStyle = '#12161d';
      ctx.fillRect(P.x, py(P, 0.7), P.w, P.h * 0.3);
      // The two beams, crossed. They must be drawn before the cars: they're the light
      // the cars sit in, not a coat of paint on top.
      glow(P, px(P, 0.34), py(P, 0.62), P.h * 0.6, AMBER, 0.34);
      glow(P, px(P, 0.68), py(P, 0.6), P.h * 0.55, '#dfe8f5', 0.26);
      car(P, px(P, 0.3), py(P, 0.78), P.w * 0.44, '#0e1116', { lights: true, glass: '#1c242e', wipers: true });
      car(P, px(P, 0.74), py(P, 0.74), P.w * 0.42, '#0b0e13', { flip: true, lights: true, glass: '#1c242e' });
      wetFloor(P, py(P, 0.7), ['#ffb163', '#dfe8f5'], { alpha: 0.3 });
      rain(P, 0.5, { angle: 0.5 });
      vignette(P, 0.66);
      narrator(P, 'Car park ramp, 04:41. The exit is one car wide.');
    },
  },
  {
    // Ha-eun. The panel has **one** job: make her recognisable five months later, in
    // M8. So she's close, the window is down ten centimetres and the
    // badge on the dashboard is turned towards him — not towards us.
    id: 'm3-4',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#10151d', '#070a0e', 0.55);
      glow(P, px(P, 0.3), py(P, 0.5), P.h * 0.7, '#8fb6e8', 0.18);
      // The cabin around: pillar on the left, roof above.
      ctx.fillStyle = '#0c1015';
      ctx.fillRect(P.x, P.y, P.w * 0.12, P.h);
      ctx.fillRect(P.x, P.y, P.w, P.h * 0.08);
      // Her, **at the top right**: the lines box eats the bottom third
      // of the panel and the narrator the top-left two-fifths, so
      // the only place a face can be seen is here. At the first test she was
      // in the middle, full figure, and not a pixel of her could be seen.
      figure(P, 'haeun', px(P, 0.79), py(P, 0.62), unitScale(P, 0.46, 27), 'seat', {
        crop: 27, mood: 'parla',
      });
      // The window down ten centimetres: the reflection veil sits **above**
      // her but stops at the window line, or it covers her face.
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#9fb8d4';
      ctx.fillRect(px(P, 0.6), py(P, 0.08), P.w * 0.4, P.h * 0.14);
      ctx.restore();
      ctx.fillStyle = '#05070a';
      ctx.fillRect(px(P, 0.6), py(P, 0.22), P.w * 0.4, P.h * 0.022);
      // The phone taking photos: small, at her height, towards us.
      ctx.fillStyle = '#0f141b';
      ctx.fillRect(px(P, 0.6), py(P, 0.28), P.w * 0.07, P.h * 0.13);
      ctx.fillStyle = 'rgba(190,225,255,0.9)';
      ctx.fillRect(px(P, 0.607), py(P, 0.29), P.w * 0.056, P.h * 0.11);
      // The badge on the dashboard, turned towards him: it's on the left, above the
      // lines box, which is the last free strip of panel.
      ctx.fillStyle = PAPER;
      ctx.fillRect(px(P, 0.17), py(P, 0.25), P.w * 0.2, P.h * 0.13);
      ctx.fillStyle = '#2b3a52';
      ctx.fillRect(px(P, 0.17), py(P, 0.25), P.w * 0.2, P.h * 0.035);
      ctx.fillStyle = 'rgba(40,48,60,0.7)';
      ctx.fillRect(px(P, 0.185), py(P, 0.305), P.w * 0.08, P.h * 0.014);
      ctx.fillRect(px(P, 0.185), py(P, 0.33), P.w * 0.12, P.h * 0.014);
      ctx.fillStyle = '#8fb6e8';
      ctx.fillRect(px(P, 0.325), py(P, 0.29), P.w * 0.03, P.h * 0.06);
      rain(P, 0.35);
      vignette(P, 0.55);
      narrator(P, '윤하은 · Yoon Ha-eun, 종로 homicide.\nSeventeen years on the force.');
      speech(P, [
        { who: 'Ha-eun', text: '“Nice jacket. It\'s too big for you.”' },
        { who: 'Jae-min', text: '“It was my father\'s.”' },
        { who: 'Ha-eun', text: '“I know whose it was. And I know that on the day of the funeral it was in Myeongdong, on someone who was walking around.” (the window goes back up) “Go away.”' },
        { text: 'On the day of the funeral that jacket was in a bag at the Hongdae funeral hall, and his uncle put it in his hands.', note: true },
      ]);
    },
  },
  {
    // The folder. The panel must make **one thing only** readable — that this
    // isn't a map of crimes, it's a map of homes — so the site plan is
    // large, straight, and the house numbers can be counted.
    id: 'm3-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#141a22', '#0a0d12', 0.6);
      // The passenger seat, seen from outside through the window: a dark band
      // at the bottom and the open folder above, tilted.
      ctx.fillStyle = '#191f28';
      ctx.fillRect(P.x, py(P, 0.62), P.w, P.h * 0.38);
      glow(P, px(P, 0.5), py(P, 0.52), P.h * 0.6, '#dfe8f5', 0.12);
      ctx.save();
      ctx.translate(px(P, 0.5), py(P, 0.52));
      ctx.rotate(-0.05);
      const w = P.w * 0.66;
      const h = P.h * 0.52;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
      ctx.fillStyle = '#cfc8b8';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#e6e0d2';
      ctx.fillRect(-w / 2 + w * 0.03, -h / 2 + h * 0.05, w * 0.94, h * 0.9);
      // The street grid: straight, square, with nothing circled. The
      // difference from M1's hand-drawn map is all here, and it's the point.
      ctx.strokeStyle = 'rgba(60,64,74,0.55)';
      ctx.lineWidth = Math.max(1, P.h * 0.004);
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + w * 0.05, -h / 2 + h * (0.12 + i * 0.14));
        ctx.lineTo(w / 2 - w * 0.05, -h / 2 + h * (0.12 + i * 0.14));
        ctx.stroke();
      }
      for (let i = 1; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + w * (0.06 + i * 0.13), -h / 2 + h * 0.08);
        ctx.lineTo(-w / 2 + w * (0.06 + i * 0.13), h / 2 - h * 0.08);
        ctx.stroke();
      }
      // The plots, and a number above each. They're the thing to read: few and large.
      ctx.font = `600 ${Math.round(P.h * 0.038)}px ui-monospace, monospace`;
      ctx.textAlign = 'center';
      for (let i = 0; i < 12; i++) {
        const u = -w / 2 + w * (0.12 + (i % 6) * 0.13);
        const v = -h / 2 + h * (0.2 + Math.floor(i / 6) * 0.28);
        ctx.fillStyle = 'rgba(120,112,98,0.35)';
        ctx.fillRect(u - w * 0.045, v - h * 0.05, w * 0.09, h * 0.1);
        ctx.fillStyle = '#2b2a26';
        ctx.fillText(`${44 + i * 3}`, u, v + h * 0.02);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = BLOOD;
      ctx.fillRect(-w / 2 + w * 0.03, -h / 2 + h * 0.05, w * 0.94, Math.max(2, h * 0.014));
      ctx.restore();
      vignette(P, 0.5);
      narrator(P, 'Inside the folder, a site plan of Hongdae.\nStreet by street, with house numbers and the names of the people who live there.');
      speech(P, [
        { text: 'It isn\'t a map of crimes. It\'s a map of homes.', note: true },
      ]);
    },
  },
];

// --- the mission ---------------------------------------------------------------------

export const M3 = {
  id: 'm3',
  title: 'The Night Shift',
  hangul: '야간 근무',
  act: 1,

  prepare(game) {
    const s = sites(game);
    // The 편의점 is open twenty-four hours and needs nothing; the Gangnam
    // tower does: at this hour an office is closed, and the ramp is its door.
    if (s.torre) game.shops.hold(s.torre.id);
  },

  phases: [
    {
      // Kkachi gives a place and a time, and nothing else. Whoever doesn't have the radio on
      // still reads where to go in the mission box: the voice comments,
      // it doesn't command (§5.32).
      id: 'innesco',
      hint: 'Itaewon, the convenience store crossroads — by four',
      enter(ctx) {
        ctx.unmark();
        const go = () => {
          ctx.radio([
            { kkachi: true, text: '“At four, at the Itaewon crossroads, the one with the convenience store. Just watch: don\'t go in.”' },
          ]);
          ctx.next();
        };
        ctx.on('enterVehicle', go);
        ctx.on('radioOn', (inCar) => { if (inCar) go(); });
      },
    },

    {
      id: 'incrocio',
      hint: 'The Itaewon crossroads',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.conv) { ctx.next(); return; }
        ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        ctx.on('shopEnter', (shop) => { if (shop.id === s.conv.id) ctx.next(); });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        const pl = ctx.game.player;
        if (ctx.game.indoors || !s.conv) return;
        if (Math.hypot(pl.x - s.conv.x, pl.y - s.conv.y) < 150) ctx.next();
      },
    },

    {
      // The appointment. Whoever gets there at night waits for nothing; whoever gets there
      // by day sits down and spends the night there — it's a point, so they decide.
      id: 'ora',
      hint: 'Wait for the time: four o\'clock',
      enter(ctx) {
        const s = sites(ctx.game);
        if (s.conv) ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        ctx.point({
          id: 'aspetta',
          key: 'F',
          // You can also wait sitting in the car: the script says explicitly
          // that those forty minutes can be spent however you like.
          onFoot: false,
          text: 'wait here until it\'s time',
          reach: 170,
          x: s.conv ? s.conv.x : ctx.game.player.x,
          y: s.conv ? s.conv.y : ctx.game.player.y,
          run: (c) => {
            c.waitUntil(APPUNTAMENTO);
            // It's raining, and the script says so. The weather is **set**, not hoped for:
            // it's the only mission in the act in which water is a mechanic (on the
            // wet you brake worse, §5.11) and not a backdrop.
            c.game.dayCycle.setWeather('rain', 900);
            c.next();
          },
        });
      },
      tick(dt, ctx) {
        const h = ctx.game.dayCycle.hour;
        if (h >= APPUNTAMENTO - FINESTRA && h < CONSEGNA) {
          ctx.game.dayCycle.setWeather('rain', 900);
          ctx.next();
        }
      },
    },

    panelPhase('m3-apertura', APERTURA),

    {
      // “Just watch.” Forty minutes of game time, just over a real minute: they
      // can be spent however you like, and whoever goes in to buy a coffee hears
      // the clerk say the story's second “but I saw you yesterday”.
      id: 'attesa',
      hint: 'Just watch — don\'t go in',
      enter(ctx) {
        const s = sites(ctx.game);
        if (s.conv) ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        tillPoint(ctx, 'caffe', s.conv, 'a hot coffee', (c) => {
          if (c.state.caffe) return;
          c.state.caffe = 1;
          c.game.player.money = Math.max(0, c.game.player.money - CAFFE);
          c.talk([
            { who: 'Clerk', text: '“You already had your hot coffee tonight, didn\'t you? At two.”' },
            { who: 'Jae-min', text: '“At two I was asleep.”' },
            {
              who: 'Clerk',
              text: '“Sure, sure.” (pause) “Same as before anyway, that\'s twelve hundred.”',
              note: 'Tonight at two, someone in that jacket bought a coffee here.',
            },
          ]);
        });
      },
      tick(dt, ctx) {
        if (ctx.game.dayCycle.hour >= CONSEGNA) ctx.next();
      },
    },

    {
      // Four o'clock: the 백호파 van arrives and leaves the envelope on the counter.
      // Nobody says anything, and that's the point — it's a delivery, not a meeting.
      id: 'consegna',
      hint: 'It\'s four o\'clock',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (s.conv) ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        ctx.state.t = 0;
        sgombera(game);
        if (!s.conv) return;
        M3._furgone = mandaA(game, 'van', { x: s.conv.x + 620, y: s.conv.y - 180 }, s.conv, { colorIndex: 3 });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        ctx.state.t += dt;
        if (!s.conv) { ctx.next(); return; }
        if (!arrivata(M3._furgone, s.conv) && ctx.state.t < 70) return;
        ctx.state.t = -999;
        ctx.talk([
          { text: 'The van pulls up with the engine running. A man in a jacket just like yours gets out, walks into the 편의점, leaves an envelope on the counter and comes back out.' },
          { text: 'He didn\'t say a word to the clerk, and the clerk didn\'t look up.', note: 'Neither looked at the other. They\'ve been doing this a long time.' },
        ], () => ctx.next());
      },
      leave() { M3._furgone = null; },
    },

    {
      // 04:06. The black saloon, the woman in a suit, the coffee paid by card.
      id: 'ritiro',
      hint: 'Someone comes to pick it up',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (s.conv) ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        ctx.state.t = 0;
        if (!s.conv) return;
        // The saloon spawns **on the other side** from the van: two cars that
        // arrive from the same end of the street look like the same car.
        M3._berlina = mandaA(game, 'sedan', { x: s.conv.x - 700, y: s.conv.y + 240 }, s.conv, { colorIndex: 0, speed: 110 });
      },
      tick(dt, ctx) {
        const s = sites(ctx.game);
        ctx.state.t += dt;
        if (!s.conv) { ctx.next(); return; }
        // Before 04:06 nothing happens even if the saloon is already there: six
        // minutes of clock are six real seconds, and they're the ones in which the
        // player understands that the two cars never meet.
        if (ctx.game.dayCycle.hour < RITIRO && ctx.state.t < 60) return;
        if (!arrivata(M3._berlina, s.conv) && ctx.state.t < 90) return;
        ctx.state.t = -999;
        ctx.talk([
          { text: 'A black sedan, clean, new plates. A woman in a suit gets out, walks in, takes the envelope from the counter and pays for a coffee by card.' },
          { who: 'Jae-min', text: '“By card.”', note: 'Someone who collects an envelope in the dark doesn\'t leave their name on the receipt. She does.' },
        ], () => ctx.next());
      },
    },

    {
      // The tail. The saloon goes to Gangnam by its own route; the player
      // must keep behind it without getting on top of it (`core/tail.js`).
      //
      // **Losing it isn't game over**: the run repeats on Tuesday and
      // Friday, so the phase restarts and the saloon shows up again at the crossroads. It's
      // the framework's own rule (you resume from the last phase), told with
      // a line instead of a screen.
      id: 'pedinamento',
      hint: 'Stay behind her — with your lights off',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (s.conv) ctx.mark(s.conv.x, s.conv.y, { label: '편의점' });
        // **The saloon is stopped in front of the minimarket, and stays there.** The pick-up
        // one arrived *there*, so it has `ai.arrived` raised: without resetting it
        // this phase would think it was already in Gangnam and would end in the frame in which
        // it starts (it happened, and the tail scene couldn't be seen).
        ctx.state.via = 0;
        game.tail.stop();
        const v = M3._berlina;
        if (v && v.ai) { v.ai.arrived = false; v.ai.arrive = null; v.ai.plan = null; }
        const fallito = (perche) => {
          game.tail.stop();
          sgombera(game);
          ctx.toast(perche, 4);
          ctx.radio([{ kkachi: true, text: '“Tuesdays and Fridays. Another one will come by: get back to the crossroads.”' }]);
          game.missions.replay(game);
        };
        ctx.on('tailLost', () => fallito('You lost sight of her'));
        ctx.on('tailSpotted', () => fallito('She saw you: she changed route'));
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (!s.conv || !s.torre) { ctx.next(); return; }
        if (!ctx.state.via) {
          // The saloon sets off when the player is there: starting it while they
          // are on the other side of Seoul would mean losing it in the frame in which
          // it starts. It also holds for the resume after a failed tail, which
          // stages the following Tuesday's run again.
          const pl = game.player;
          if (game.indoors) return;
          let v = M3._berlina;
          const dove = v || s.conv;
          if (Math.hypot(pl.x - dove.x, pl.y - dove.y) > 420) return;
          if (!v || v.dead || !game.vehicles.includes(v)) {
            v = mandaA(game, 'sedan', { x: s.conv.x - 300, y: s.conv.y + 120 }, s.torre, { colorIndex: 0, speed: 118 });
            if (!v) { ctx.next(); return; }
            M3._berlina = v;
          } else if (!game.traffic.sendTo(v, s.torre.x, s.torre.y, game)) {
            ctx.next();
            return;
          }
          ctx.state.via = 1;
          game.tail.begin(game, v, { label: 'the black sedan' });
          // “Turn it down.” The knob goes down now, whether the radio is on or not:
          // Kkachi asks, but the volume is a fact of the world and not a line.
          abbassa(game);
          ctx.radio([
            { kkachi: true, text: '“Turn it down.”' },
            { who: 'Jae-min', text: '“You\'re a radio. Nobody can hear you.”' },
            { kkachi: true, text: '“Turn it down anyway.”' },
          ]);
          return;
        }
        if (!arrivata(M3._berlina, s.torre)) return;
        game.tail.stop();
        ctx.next();
      },
      leave(ctx) { ctx.game.tail.stop(); },
    },

    {
      // The tower. Here the mission says its only important thing, and says it
      // plainly: the envelope leaves from us and arrives at them.
      id: 'torre',
      hint: 'The glass tower: see where the envelope goes',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!s.torre) { ctx.next(); return; }
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
        ctx.point({
          id: 'rampa',
          key: 'E',
          onFoot: false,
          text: 'see where the sedan goes down',
          reach: 90,
          x: s.torre.x,
          y: s.torre.y,
          run: (c) => {
            c.talk([
              { text: 'The sedan drives down the ramp into the underground car park. Above the entrance, the tower\'s sign: 한성개발.' },
              { who: 'Jae-min', text: '“The 백호파 isn\'t squeezing them for protection money.”' },
              { who: '91.45', text: '“No.”' },
              { who: 'Jae-min', text: '“It\'s paying them. The envelope starts with us and ends up with them.”' },
              { who: '91.45', text: '“Every Tuesday and every Friday. For twelve years.”' },
              { who: 'Jae-min', text: '“Why?”' },
              { who: '91.45', text: '“Because whoever pays doesn\'t get demolished.”' },
            ], () => c.next());
          },
        });
      },
    },

    panelPhase('m3-chiusura', CHIUSURA),
  ],

  /**
   * End. The fact acquired is what holds up the rest of the act — and Kkachi's
   * `a1-itaewon` line, written in stage D with its predicate already final,
   * is true from now on.
   */
  finish(game) {
    sgombera(game);
    game.missions.setFlag('busta');
    game.hud.toast('야간 근무 — complete', 3.2);
  },
};
