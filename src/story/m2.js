// M2 · “What Stays Pawned” — 저당
//
// The script is in `docs/storia/03-atto-1.md`. The Hongdae 전당포, afternoon,
// clear skies: **the act's only mission in full daylight**, and that's deliberate — it's the
// mission in which you look.
//
// It does three jobs, and it's worth knowing which before touching it:
//
//   1. it says **once and plainly** what the neighbourhood register is — the thing
//      everyone is killing each other for, and which until now nobody had named;
//   2. it teaches the city **on foot**: three pawned items scattered about, one in an alley, one in
//      a gang's yard, one in an empty flat;
//   3. it plants revelation 2 with an engraved name — 구만기 — which the player has
//      no reason yet to link to himself. **It must not be explained here**, and the
//      closing panels are written precisely so as not to (rule 6).
//
// Jo Ok-bun is the game's first named character who **is inside a
// building**: `actors.define` with `indoor`, and it's the floor that stages her and
// not streaming (§5.29).
import { panelPhase } from '../core/missions.js';
import { findShop, findTurf, freeSpot } from './places.js';
import { won } from '../entities/shops.js';
import { createPed } from '../entities/pedestrians.js';
import {
  PAPER, AMBER,
  px, py, flat, wash, vignette, glow, hash,
  block, sign, narrator, speech,
} from '../render/panelkit.js';
import { figure, unitScale } from '../render/pixelkit.js';

/** How much the 철마파 yard boss wants for a cassette that isn't his. */
const PREZZO_CASSETTA = 120000;

export function sites(game) {
  if (M2._sites) return M2._sites;
  const from = game.city.spawn;
  const pawn = findShop(game, 'pawn', { district: 'hongdae', near: from });
  const nore = findShop(game, 'noraebang', { district: 'hongdae', near: from, avoid: [pawn?.id] });
  const flat_ = findShop(game, 'home', {
    district: 'hongdae', near: from, minDist: 420, avoid: [pawn?.id, nore?.id],
  });
  const yard = findTurf(game, 'cheolma', from);
  M2._sites = { pawn, nore, flat: flat_, yard };
  return M2._sites;
}

// --- the three pawned items ---------------------------------------------------------
//
// They are a table and not three phases: the decision taken with the user is **a single
// blip**, so the player chooses the order and there is a single phase with three
// boxes to tick. The blip moves to the nearest of the ones left.

const PEGNI = [
  { id: 'giradischi', label: 'a record player', hangul: '노래방' },
  { id: 'cassetta', label: 'a toolbox', hangul: '철마파' },
  { id: 'scatola', label: 'a tin box', hangul: '철거예정' },
];

function taken(ctx, id) {
  return (ctx.state.pegni || []).includes(id);
}

function collect(ctx, id, label) {
  // The point goes with the object: leaving it there would mean a prompt
  // offering a tin box that is already in your pocket.
  ctx.drop(id);
  ctx.state.pegni = [...(ctx.state.pegni || []), id];
  const n = ctx.state.pegni.length;
  ctx.toast(`Pledge recovered: ${label} · ${n}/3`, 3);
  ctx.game.audio?.ui('ok');
  if (n >= PEGNI.length) { ctx.next(); return; }
  aimAtNext(ctx);
}

/** The blip on the nearest remaining item. It isn't a convenience: it's decision §3. */
function aimAtNext(ctx) {
  const game = ctx.game;
  const s = sites(game);
  const where = { giradischi: s.nore, cassetta: s.yard, scatola: s.flat };
  const pl = game.player;
  let best = null;
  let bestD = Infinity;
  for (const p of PEGNI) {
    if (taken(ctx, p.id)) continue;
    const w = where[p.id];
    if (!w) continue;
    const d = Math.hypot(w.x - pl.x, w.y - pl.y);
    if (d >= bestD) continue;
    bestD = d;
    best = { p, w };
  }
  if (!best) return;
  ctx.mark(best.w.x, best.w.y, { label: best.p.hangul });
  const left = PEGNI.filter((p) => !taken(ctx, p.id)).map((p) => p.label).join(', ');
  ctx.say(`Three expired pledges — still missing: ${left}`);
}

// --- the panels --------------------------------------------------------------------

export const APERTURA = [
  {
    // The sign and the darkness behind the glass. The neon hums: here the hum is a
    // pulse of the glow, because panels have no sound.
    id: 'm2-1',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#7d8492', '#2c3038', 0.5);
      block(P, P.x, py(P, 0.0), P.w, P.h * 0.46, '#3d3a36');
      // The shop window: black, and inside, the columns of shelves up to the ceiling.
      ctx.fillStyle = '#0a0b0e';
      ctx.fillRect(px(P, 0.1), py(P, 0.34), P.w * 0.8, P.h * 0.5);
      for (let i = 0; i < 7; i++) {
        const u = 0.14 + i * 0.106;
        ctx.fillStyle = `rgba(80,72,58,${0.22 + hash(i * 7.3) * 0.3})`;
        ctx.fillRect(px(P, u), py(P, 0.38), P.w * 0.075, P.h * 0.42);
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = `rgba(150,132,96,${0.1 + hash(i * 3.1 + k) * 0.22})`;
          ctx.fillRect(px(P, u), py(P, 0.4 + k * 0.082), P.w * 0.075, P.h * 0.012);
        }
      }
      ctx.fillStyle = 'rgba(150,180,210,0.06)';
      ctx.fillRect(px(P, 0.1), py(P, 0.34), P.w * 0.8, P.h * 0.5);
      // The hum: the glow breathes, the lettering doesn't.
      const buzz = 0.72 + 0.28 * Math.abs(Math.sin(P.t * 9));
      sign(P, '전당포', px(P, 0.5), py(P, 0.26), {
        size: P.h * 0.13, color: '#c9a24a', glowR: P.h * 0.7 * buzz,
      });
      ctx.fillStyle = 'rgba(6,8,11,0.55)';
      ctx.fillRect(P.x, py(P, 0.84), P.w, P.h * 0.16);
      vignette(P, 0.5);
      narrator(P, '전당포, the pawnshop.');
    },
  },
  {
    // Jo Ok-bun. Her face is the whole scene: eyes closed, and the lighter in her hand
    // weighed as if it really weighed something.
    id: 'm2-2',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#312a24', '#14100d');
      // The counter, in the foreground, and the wall of shelves behind.
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = `rgba(96,84,62,${0.2 + hash(i * 4.7) * 0.2})`;
        ctx.fillRect(px(P, 0.04 + i * 0.16), py(P, 0.06), P.w * 0.12, P.h * 0.5);
      }
      glow(P, px(P, 0.42), py(P, 0.28), P.h * 0.5, '#c9a24a', 0.22);
      // Her **behind** the counter, and therefore drawn first: at the first test the
      // counter reached her forehead and all that was left of the character was a hat.
      figure(P, 'jo', px(P, 0.42), py(P, 0.6), unitScale(P, 0.62, 30), 'stand', {
        crop: 30, mood: 'parla',
      });
      ctx.fillStyle = '#4a3a26';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.4);
      ctx.fillStyle = '#6b5436';
      ctx.fillRect(P.x, py(P, 0.6), P.w, P.h * 0.018);
      // The lighter, on the counter, under her hand: small and with the brass lit,
      // because it's the only thing that moves in the whole panel.
      glow(P, px(P, 0.66), py(P, 0.625), P.h * 0.1, AMBER, 0.45);
      ctx.fillStyle = '#c9a24a';
      ctx.fillRect(px(P, 0.645), py(P, 0.605), P.w * 0.028, P.h * 0.045);
      ctx.fillStyle = '#8a6c2e';
      ctx.fillRect(px(P, 0.645), py(P, 0.605), P.w * 0.028, P.h * 0.012);
      vignette(P, 0.55);
      narrator(P, '조옥분 · Jo Ok-bun, 78. She has run this counter\nfor forty-one years. Blind for nine.');
      speech(P, [
        { who: 'Jo', text: '“Heavy on the right foot. New shoes. A ninety-kilo man who claims eighty.”' },
        { who: 'Jae-min', text: '“I\'m—”' },
        { who: 'Jo', text: '“I know who you are. You walk like your father and stop like someone else.”' },
        { note: true, text: 'She hasn\'t raised her head or opened her eyes.' },
      ]);
    },
  },
];

export const CHIUSURA = [
  {
    // The watch in the hand. A real close-up: no room, no background.
    id: 'm2-3',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#181410');
      glow(P, px(P, 0.5), py(P, 0.55), P.h * 0.65, AMBER, 0.2);
      // The open palm, seen from above, and the four fingers opening
      // upwards. The fingers **before** the palm: they come out from underneath, they don't sit on top.
      for (let i = 0; i < 4; i++) {
        const x = px(P, 0.31 + i * 0.11);
        const w = P.w * 0.085;
        ctx.fillStyle = i % 2 ? '#b98c60' : '#c9a074';
        ctx.fillRect(x, py(P, 0.3), w, P.h * 0.26);
        // The rounded fingertip: without it, four rectangles in a row are a
        // fence, which is what they were at the first test.
        ctx.beginPath();
        ctx.arc(x + w / 2, py(P, 0.3), w / 2, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = 'rgba(90,62,40,0.3)';
        ctx.fillRect(x, py(P, 0.36), w, P.h * 0.012);
      }
      // The thumb, from the side: it's the only thing that tells a hand from a row of fingers.
      ctx.fillStyle = '#b98c60';
      ctx.fillRect(px(P, 0.19), py(P, 0.54), P.w * 0.11, P.h * 0.1);
      ctx.beginPath();
      ctx.arc(px(P, 0.19), py(P, 0.59), P.h * 0.05, Math.PI / 2, -Math.PI / 2);
      ctx.fill();
      ctx.fillStyle = '#c19468';
      ctx.fillRect(px(P, 0.26), py(P, 0.5), P.w * 0.48, P.h * 0.26);
      ctx.fillStyle = '#a97c53';
      ctx.fillRect(px(P, 0.26), py(P, 0.72), P.w * 0.48, P.h * 0.04);
      // The worn strap, crossing the palm: two dark segments.
      ctx.fillStyle = '#3a2a1e';
      ctx.fillRect(px(P, 0.34), py(P, 0.5), P.w * 0.07, P.h * 0.24);
      ctx.fillRect(px(P, 0.59), py(P, 0.5), P.w * 0.07, P.h * 0.24);
      ctx.fillStyle = '#54402f';
      ctx.fillRect(px(P, 0.34), py(P, 0.5), P.w * 0.07, P.h * 0.02);
      // The case, resting on the palm.
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.arc(px(P, 0.5) + P.h * 0.012, py(P, 0.6) + P.h * 0.012, P.h * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b8a06a';
      ctx.beginPath();
      ctx.arc(px(P, 0.5), py(P, 0.6), P.h * 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e8e2d0';
      ctx.beginPath();
      ctx.arc(px(P, 0.5), py(P, 0.6), P.h * 0.145, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b2a26';
      ctx.lineWidth = Math.max(2, P.h * 0.011);
      ctx.beginPath();
      ctx.moveTo(px(P, 0.5), py(P, 0.6));
      ctx.lineTo(px(P, 0.5), py(P, 0.49));
      ctx.moveTo(px(P, 0.5), py(P, 0.6));
      ctx.lineTo(px(P, 0.562), py(P, 0.64));
      ctx.stroke();
      vignette(P, 0.6);
      narrator(P, 'The watch he pawned here at nineteen\nfor four hundred thousand won.');
    },
  },
  {
    // The back of the case, turned towards the screen. The engraved name is **big**:
    // the player must be able to read it again six hours of play later and recognise it.
    id: 'm2-4',
    draw(P) {
      const ctx = P.ctx;
      flat(P, '#121016');
      glow(P, px(P, 0.5), py(P, 0.46), P.h * 0.55, PAPER, 0.1);
      ctx.fillStyle = '#9a8f78';
      ctx.beginPath();
      ctx.arc(px(P, 0.5), py(P, 0.46), P.h * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b2a68c';
      ctx.beginPath();
      ctx.arc(px(P, 0.5), py(P, 0.46), P.h * 0.26, 0, Math.PI * 2);
      ctx.fill();
      // The scratches on the caseback: concentric lines **only around** the name. Under
      // the engraving they were noise, and on screen the name could no longer be read — which is
      // the only thing this panel has to do.
      ctx.strokeStyle = 'rgba(60,54,44,0.3)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(px(P, 0.5), py(P, 0.46), P.h * (0.17 + i * 0.02), 0, Math.PI * 2);
        ctx.stroke();
      }
      // The engraving, pointed: the dark groove and a one-pixel highlight **above** it.
      // The two passes overlapping made a blot.
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(P.h * 0.19)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillStyle = 'rgba(226,220,202,0.55)';
      ctx.fillText('구만기', px(P, 0.5), py(P, 0.53) - Math.max(1, P.h * 0.006));
      ctx.fillStyle = '#2b251c';
      ctx.fillText('구만기', px(P, 0.5), py(P, 0.53));
      ctx.textAlign = 'left';
      narrator(P, 'A name engraved on the back: 구만기 · Ku Man-gi.\nNot Seo.');
    },
  },
  {
    // The nine objects on the shelf. There are **nine** and they must be counted: they come back in
    // M10 and in M12, where they become eighteen (`10-continuita.md`).
    id: 'm2-5',
    draw(P) {
      const ctx = P.ctx;
      wash(P, '#2c2620', '#141110');
      // The shelf is high up and the things are **big**: there are nine and they must
      // be countable, because in M10 nine more arrive and in M12 they make
      // eighteen (`10-continuita.md`).
      const shelfY = py(P, 0.52);
      glow(P, px(P, 0.5), py(P, 0.34), P.h * 0.55, '#c9a24a', 0.14);
      const things = ['#8fa3b8', '#a8895c', '#c8b98d', '#7d8b6a', '#b06a5c',
        '#9a94a2', '#c9a24a', '#6f7d90', '#a39178'];
      things.forEach((c, i) => {
        const u = 0.07 + i * 0.098;
        const w = P.w * (0.045 + hash(i * 5.9) * 0.03);
        const h = P.h * (0.15 + hash(i * 3.3) * 0.18);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(px(P, u) + 3, shelfY - h + 4, w, h);
        ctx.fillStyle = c;
        ctx.fillRect(px(P, u), shelfY - h, w, h);
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        ctx.fillRect(px(P, u), shelfY - h, w * 0.3, h);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(px(P, u), shelfY - h * 0.34, w, P.h * 0.014);
      });
      ctx.fillStyle = '#4a3a26';
      ctx.fillRect(px(P, 0.02), shelfY, P.w * 0.96, P.h * 0.03);
      ctx.fillStyle = '#6b5436';
      ctx.fillRect(px(P, 0.02), shelfY, P.w * 0.96, P.h * 0.007);
      // Jo from behind in front of the shelf: the scene is the shelf, but without
      // her nobody knows **who** is putting things back.
      figure(P, 'jo', px(P, 0.84), py(P, 1.06), unitScale(P, 0.62, 40), 'back');
      vignette(P, 0.5);
      speech(P, [
        { who: 'Jae-min', text: '“Who is 구만기?”' },
        { who: 'Jo', text: '“Someone who could no longer pay.”' },
        { who: 'Jae-min', text: '“When?”' },
        { who: 'Jo', text: '“A long time ago. Come back when you know the right question.”' },
        { note: true, text: 'She didn\'t say she doesn\'t know. She said it\'s a different question.' },
      ]);
    },
  },
];

// --- the mission ----------------------------------------------------------------------

export const M2 = {
  id: 'm2',
  title: 'What Stays Pawned',
  hangul: '저당',
  act: 1,

  prepare(game) {
    const s = sites(game);
    // Three addresses held open: the counter closes at 21:00 and the 노래방 opens at
    // 16:00, and a mission that can be started at any hour can't depend
    // on anyone's shutter (see `shops.hold`).
    for (const a of [s.pawn, s.nore, s.flat]) if (a) game.shops.hold(a.id);
    defineJo(game);
  },

  phases: [
    {
      // Kkachi, in the car. A single line, and the mission starts from there.
      id: 'innesco',
      hint: 'Get back on the road',
      enter(ctx) {
        ctx.unmark();
        const go = () => {
          ctx.radio({ kkachi: true, text: '“Before you ask the living, ask a shelf.”' });
          ctx.next();
        };
        ctx.on('enterVehicle', go);
        ctx.on('radioOn', (inCar) => { if (inCar) go(); });
      },
    },

    {
      id: 'banco',
      hint: 'The Hongdae 전당포',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pawn.x, s.pawn.y, { label: '전당포' });
        ctx.on('shopEnter', (shop) => { if (shop.id === s.pawn.id) ctx.next(); });
      },
    },

    panelPhase('m2-apertura', APERTURA),

    {
      // The register scene. It's the only time in the whole game it is said
      // plainly what it is, and it's never repeated (rule 4).
      id: 'richiesta',
      hint: 'Talk to Jo Ok-bun',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pawn.x, s.pawn.y, { label: '전당포' });
        joPoint(ctx, 'ask about pier 7', () => {
          ctx.talk([
            { who: 'Jae-min', text: '“I want to know about pier 7.”' },
            { who: 'Jo', text: '“I don\'t know. I keep.” (pats the shelf) “Everything up here is someone who at some point couldn\'t pay any more. I remember who, how much, and to whom.”' },
            { who: 'Jae-min', text: '“And where is that written?”' },
            { who: 'Jo', text: '“Nowhere. There\'s no debt ledger in this neighbourhood: there are the shelves, and there\'s me. Whoever remembers is in charge, and that\'s why I\'m still open.”' },
            { who: 'Jae-min', text: '“And pier 7?”' },
            { who: 'Jo', text: '“Pier 7 isn\'t my business. Bring me back three things and we\'ll see whose it is.”' },
          ], () => ctx.next());
        });
      },
    },

    {
      // The three recoveries. A single phase with three boxes: the player
      // chooses the order, and the blip follows whichever is nearest.
      id: 'pegni',
      hint: 'Three expired pledges, scattered around Hongdae',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        ctx.state.pegni = ctx.state.pegni || [];
        aimAtNext(ctx);

        // 1 · the record player, at the 노래방. The owner has learned the song.
        floorPoint(ctx, 'giradischi', s.nore, 'take back the record player', () => {
          if (taken(ctx, 'giradischi')) return;
          ctx.talk([
            { who: 'Owner', text: '“You\'re taking it back now? Now that I\'ve learned the song?”' },
            { who: 'Jae-min', text: '“What song?”' },
            { who: 'Owner', text: '(crying) “Just one. Always the same one.”' },
          ], () => collect(ctx, 'giradischi', 'the record player'));
        });

        // 2 · the cassette, in the 철마파 yard. Three ways, same outcome: you
        // pay, you threaten, or you take it from someone in no condition to say no.
        if (s.yard) {
          ctx.point({
            id: 'cassetta',
            key: 'E',
            text: 'the toolbox in the yard',
            reach: 70,
            x: s.yard.x,
            y: s.yard.y,
            run: () => {
              if (taken(ctx, 'cassetta')) return;
              const pl = game.player;
              const ostile = game.wanted.level > 0
                || game.peds.some((p) => p.turf === s.yard.turf && (p.dead || p.state === 'hostile'));
              if (ostile) {
                ctx.talk([
                  { text: 'There\'s nobody left in the yard to deal with. The toolbox is where they left it.' },
                ], () => collect(ctx, 'cassetta', 'the toolbox'));
                return;
              }
              const paga = pl.money >= PREZZO_CASSETTA;
              ctx.talk([
                { who: 'Yard boss', hangul: '철마파', text: '“That toolbox belongs to someone who isn\'t coming for it any more.”' },
                { who: 'Jae-min', text: '“Right. So I\'m here instead.”' },
                paga
                  ? { who: 'Yard boss', text: `“Then it costs ${won(PREZZO_CASSETTA)}. Take it before I change my mind.”` }
                  : { who: 'Yard boss', text: '“…In that jacket, just take it and go. It isn\'t worth an evening.”' },
              ], () => {
                if (paga) {
                  pl.money -= PREZZO_CASSETTA;
                  ctx.toast(`Paid to the 철마파 · ${won(PREZZO_CASSETTA)}`, 2.8);
                }
                collect(ctx, 'cassetta', 'the toolbox');
              });
            },
          });
        }

        // 3 · the tin box, in the empty flat. Nobody to
        // talk to: that's the point of the scene, so the panel is a single line.
        floorPoint(ctx, 'scatola', s.flat, 'the tin box on the windowsill', () => {
          if (taken(ctx, 'scatola')) return;
          ctx.talk([
            { text: 'A 한성개발 sticker on the door: 철거예정 — scheduled for demolition. Nothing is left inside except a tin box on the windowsill.' },
          ], () => collect(ctx, 'scatola', 'the tin box'));
        });
      },
    },

    {
      id: 'consegna',
      hint: 'Bring the three pledges back to the 전당포',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pawn.x, s.pawn.y, { label: '전당포' });
        ctx.on('shopEnter', (shop) => { if (shop.id === s.pawn.id) ctx.next(); });
      },
    },

    {
      // The robbery. It isn't a new scene: it's what the game already does by itself
      // (§5.26), staged here. The player can shoot, fight or let it
      // happen — and the two leave anyway, because the scene isn't the robbery: it's
      // what Jo says afterwards.
      id: 'rapina',
      hint: 'Hand them over to Jo',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(ctx.game);
        ctx.mark(s.pawn.x, s.pawn.y, { label: '전당포' });
        ctx.state.rapina = 0;
        const stage = (shop, idx, f) => {
          if (shop.id !== s.pawn.id || idx !== s.pawn.level) return;
          ctx.state.rapina = 0;
          M2._robbers = spawnRobbers(game, f);
        };
        ctx.on('floorShown', stage);
        const it = game.shops.active;
        if (it && game.shops.floor) stage(it.shop, it.cur, game.shops.floor);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        const it = game.shops.active;
        if (!it || it.shop.id !== s.pawn.id) return;
        const two = M2._robbers || [];
        if (!two.length) return;
        const f = game.shops.floor;
        ctx.state.rapina += dt;
        // Three seconds at the counter, then away. Whoever stops them stops them in those three seconds.
        if (ctx.state.rapina > 3) {
          for (const p of two) {
            if (p.dead || p.state === 'flee' || !f.people.includes(p)) continue;
            p.state = 'flee';
            p.home = { x: f.entry.x, y: f.entry.y };
          }
        }
        // **Whoever goes out of the door really goes out**: `shops.spillOutside` hands them to the
        // city pedestrians and sets `gone` back to false (§5.21). So the scene doesn't
        // end when the two have “vanished” — it ends when they are no longer in the
        // hall, which is the only thing that means “they've left” in here.
        if (two.some((p) => !p.dead && f.people.includes(p))) return;
        M2._robbers = null;
        ctx.talk([
          { who: 'Jo', text: '“They took the money from the drawer and didn\'t look at the shelves. They know what\'s valuable. Nobody has ever come in here by chance.”' },
        ], () => ctx.next());
      },
      leave() { M2._robbers = null; },
    },

    {
      id: 'pagamento',
      hint: 'Jo pulls something out from the back',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.pawn.x, s.pawn.y, { label: '전당포' });
        joPoint(ctx, 'hand over the three pledges', () => {
          ctx.talk([
            { text: 'Jo weighs the three things one at a time, then turns to the back and pulls out a fourth that nobody asked her for.' },
            { who: 'Jo', text: '“Fifteen years on the shelf. Nobody asked for it and I didn\'t give it.”' },
            { who: 'Jae-min', text: '“Why?”' },
            { who: 'Jo', text: '“Because it already belonged to someone.”' },
          ], () => ctx.next());
        });
      },
    },

    panelPhase('m2-chiusura', CHIUSURA),
  ],

  finish(game) {
    // The engraved name is the only thing this mission leaves in your hands, and it's a
    // story fact: from here on other scenes can ask whether you know it.
    game.missions.setFlag('kumangi');
    game.hud.toast('저당 — complete', 3.2);
  },
};

/**
 * Jo Ok-bun behind her counter. It sits outside `prepare` because **anyone who looks for
 * her after M2 wants her back** (`story/visite.js`): `prepare` only runs for the mission in progress, and
 * after a load the definition of a character born in a finished mission
 * is gone — without this the counter went back to an ordinary clerk.
 */
export function defineJo(game) {
  const s = sites(game);
  if (!s.pawn) return;
  game.actors.define('jo', {
    indoor: true, shop: s.pawn.id, level: s.pawn.level,
    kind: 'civil', name: 'Jo Ok-bun', hangul: '조옥분',
    angle: Math.PI / 2,
    place: (f) => (f.till
      ? { x: f.till.x - 26, y: f.till.y - 20 }
      : freeSpot(f)),
  });
}

// --- mission tools ----------------------------------------------------------------------

/** The spot in front of Jo. She stands where `actors` put her, not where we please. */
function joPoint(ctx, text, run) {
  const game = ctx.game;
  const s = sites(game);
  const place = (shop, idx) => {
    if (shop.id !== s.pawn.id || idx !== s.pawn.level) return;
    const p = game.actors.get('jo');
    ctx.drop('jo');
    ctx.point({
      id: 'jo', shop: s.pawn.id, level: s.pawn.level, key: 'E', text, run, reach: 56,
      x: p ? p.x : game.shops.floor.entry.x,
      y: p ? p.y + 22 : game.shops.floor.entry.y,
    });
  };
  ctx.on('floorShown', place);
  const it = game.shops.active;
  if (it && game.shops.floor) place(it.shop, it.cur);
}

/** An object to pick up on a floor, placed where the floor has room. */
function floorPoint(ctx, id, addr, text, run) {
  if (!addr) return;
  const game = ctx.game;
  const place = (shop, idx, f) => {
    if (shop.id !== addr.id || idx !== addr.level) return;
    const at = freeSpot(f, { x: f.w * 0.3, y: f.h * 0.4 });
    ctx.drop(id);
    ctx.point({ id, shop: addr.id, level: addr.level, key: 'E', text, run, reach: 48, x: at.x, y: at.y });
  };
  ctx.on('floorShown', place);
  const it = game.shops.active;
  if (it && game.shops.floor) place(it.shop, it.cur, game.shops.floor);
}

/**
 * The two who come in to rob. They are normal pedestrians added to the floor's people —
 * `game.peds` **is** `floor.people` while you are inside (§3), so from here on
 * melee, rays, aim assist and shock wave find them without knowing anything
 * about this scene. The only thing written by hand is where they go.
 */
function spawnRobbers(game, f) {
  const out = [];
  for (let i = 0; i < 2; i++) {
    const p = createPed('gangster', f.entry.x + (i ? 26 : -26), f.entry.y - 30, game.actors.rng);
    p.indoor = true;
    p.armed = true;
    p.role = 'keeper';
    // The counter, not the player: they didn't come for him, and Jo doesn't shout.
    p.home = f.till ? { x: f.till.x, y: f.till.y + 24 } : { x: f.w / 2, y: f.h / 2 };
    p.state = 'post';
    f.people.push(p);
    out.push(p);
  }
  f.robbed = true;
  game.pedGrid.rebuild(game.peds);
  game.audio?.ui('deny');
  game.hud.toast('Two men come in behind you, and they don\'t look at the shelves', 3.4);
  return out;
}
