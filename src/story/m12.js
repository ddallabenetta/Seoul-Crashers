// M12 · “한성” — Hanseong
//
// The script is in `docs/storia/05-atto-3.md`. Seoul, the night between 20 and 21 September, a thunderstorm:
// Hongdae fenced off, the three gangs on the same pavement without having agreed to it, the siege, Ha-eun's file,
// the second bomber jacket, and at the end the Gangnam tower with Ryu, who doesn't run and has already poured two
// whiskies. **It stops at the desk**: the three things on it and the choice are stage H
// (`06-finali-ed-epilogo.md`), which starts from the `m12` flag this mission sets.
//
// Choices the script doesn't state, made with the user (stage G2) and to be declared:
//
//   · **the defence is three points along Jo's street**, the pawnshop door and two more along the pavement, two
//     hundred and sixty paces apart: the “three points along the street” the script restarts you from. Each holds
//     for forty-five seconds **on foot**, with five stars and the 한성개발 men (demolition crew, armed) coming from the
//     east end. Ha-eun arrives after the first, Dulchae after the second;
//   · **the gangs fight beside you and really die.** Eighteen men (eight 백호파, six 황소파, four 철마파), ten
//     at a time at the barricade; they shoot at the crew and at whoever comes for you, and **every time you die or get
//     arrested two of them are no longer there** — the script's “fewer people alive beside you”. The game never
//     says so; the count goes into the flags (`vivi-N`) for the ending, which counts the living;
//   · **the second jacket lasts a minute.** Dulchae gets out of a black car on Hanseong's side, five stars stay on, the
//     radios give a single name. Whoever shoots ends it (`story/dulchae.js` counts it); whoever doesn't sees the
//     two panels. Whoever already killed him in M8 or in Busan finds nothing there, and nobody mentions it;
//   · **the tower is M6's**, the same floor (the eighth and the twentieth are one, `m6.js`): Ryu waits at the end
//     of the corridor. The door is held open at night (`shops.hold`). **No music in the tower** (`missions.hush`);
//   · **the cranes and the bulldozers are in the panels**, not in the street: the game has no crane to drive.
import { findShop, findTower, freeSpot } from './places.js';
import { sites as sitiM2 } from './m2.js';
import { dulchaeVivo } from './dulchae.js';
import { createPed } from '../entities/pedestrians.js';
import { createVehicle } from '../entities/vehicle.js';
import { dist } from '../core/math.js';
import { sceltaSeq, epilogo } from './finali.js';
import {
  BLOOD,
  px, py, flat, wash, vignette, glow, hexA, hash,
  block, sign, rain, narrator, speech,
} from '../render/panelkit.js';
import { figure, crowd, unitScale } from '../render/pixelkit.js';

/** Eight 백호파, six 황소파, four 철마파: the men lined up in panel 3. */
const ALLEATI = 18;
/** How many stand at the barricade at once. */
const IN_PIEDI = 10;
/** Each death or arrest during the siege costs two of them. */
const PERDITA = 2;
/** The three points, along the pavement. */
const PASSO = 260;
/** How long each point must hold, on foot. */
const TENUTA = 45;
const RAGGIO = 240;
/** The 한성개발 men: how many at a time, how often, from how far. */
const SQUADRA = 4;
const OGNI = 6;
const DA_LONTANO = 520;
/** The second jacket: a minute in which nobody can tell the two apart. */
const MINUTO = 60;
const ARRIVO = 300;
const ARRIVO_TORRE = 170;
const BANDE = [['baekho', 8], ['hwangso', 6], ['cheolma', 4]];

function sites(game) {
  if (M12._sites?.city === game.city) return M12._sites;
  const pawn = sitiM2(game).pawn;
  const conv = findShop(game, 'conv', { district: 'itaewon', near: game.city.spawn });
  const torre = findTower(game, conv || game.city.spawn);
  let punti = null;
  let lungo = null;
  if (pawn) {
    const sh = pawn.shop;
    // Along the pavement: the tangent to the shopfront, and the first point a step out from the door.
    lungo = { x: -sh.ny, y: sh.nx };
    const base = { x: sh.x + sh.nx * 34, y: sh.y + sh.ny * 34 };
    punti = [0, 1, 2].map((i) => libero(game, base.x + lungo.x * PASSO * i, base.y + lungo.y * PASSO * i));
  }
  M12._sites = { city: game.city, pawn, torre, punti, lungo };
  return M12._sites;
}

const ok = (s) => s.pawn && s.torre && s.punti;

/** The free point, out of the solids, nearest (x, y). */
function libero(game, x, y) {
  const city = game.city;
  const free = (px_, py_) => !city.isWater(px_, py_)
    && !city.solidGrid.queryCircle(px_, py_, 16).some((o) => px_ > o.x - 14 && px_ < o.x + o.w + 14 && py_ > o.y - 14 && py_ < o.y + o.h + 14);
  if (free(x, y)) return { x, y };
  for (let r = 20; r <= 200; r += 20) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      if (free(x + Math.cos(a) * r, y + Math.sin(a) * r)) return { x: x + Math.cos(a) * r, y: y + Math.sin(a) * r };
    }
  }
  return { x, y };
}

// --- the siege ----------------------------------------------------------------------------------

/** Who is in the street for the siege, not in the save: it's rebuilt at every entry into a point. */
const scena = { alleati: [], squadra: [], t: 0 };

function sgombera(game) {
  for (const p of [...scena.alleati, ...scena.squadra]) {
    if (!p.dead) p.gone = true;
  }
  scena.alleati = [];
  scena.squadra = [];
}

/** Ten of the survivors at the barricade, in a fan behind the point, facing east. */
function schiera(ctx, punto) {
  const game = ctx.game;
  const s = sites(game);
  const st = ctx.state;
  sgombera(game);
  const n = Math.min(IN_PIEDI, st.vivi);
  const est = Math.atan2(s.lungo.y, s.lungo.x);
  let k = 0;
  for (const [gang, quanti] of BANDE) {
    for (let i = 0; i < quanti && k < n; i++, k++) {
      const a = est + Math.PI + (k % 2 ? 1 : -1) * (0.5 + 0.25 * (k >> 1));
      const r = 70 + (k % 3) * 26;
      const at = libero(game, punto.x + Math.cos(a) * r, punto.y + Math.sin(a) * r);
      const p = createPed('gangster', at.x, at.y, game.actors.rng);
      p.armed = true;
      p.ally = gang;
      p.state = 'post';
      p.home = { x: at.x, y: at.y };
      p.angle = est;
      p.faceA = est;
      p.hp = p.maxHp = 90;
      game.peds.push(p);
      scena.alleati.push(p);
    }
  }
  game.pedGrid.rebuild(game.peds);
}

/** A 한성개발 man, from the east end of the street. */
function rinforzo(game, punto) {
  const s = sites(game);
  const side = (Math.random() - 0.5) * 160;
  const at = libero(game,
    punto.x + s.lungo.x * DA_LONTANO - s.lungo.y * side,
    punto.y + s.lungo.y * DA_LONTANO + s.lungo.x * side);
  const p = createPed('worker', at.x, at.y, game.actors.rng);
  p.armed = true;
  p.hostile = true;
  p.state = 'hostile';
  p.m12 = true;
  game.peds.push(p);
  scena.squadra.push(p);
  game.pedGrid.rebuild(game.peds);
}

/** The allies shoot at the nearest of the crew, or at whoever in uniform has come for you. They don't leave the barricade. */
function combatti(dt, game) {
  for (const p of scena.alleati) {
    if (p.dead || p.gone) continue;
    p.fireT = (p.fireT || 0) - dt;
    let foe = null;
    let bd = 360;
    for (const f of scena.squadra) {
      if (f.dead || f.gone) continue;
      const d = dist(p.x, p.y, f.x, f.y);
      if (d < bd) { bd = d; foe = f; }
    }
    if (!foe && game.wanted.level > 0 && !game.arrest?.active) {
      bd = 300;
      for (const f of game.peds) {
        if (!f.cop || f.dead || f.gone) continue;
        const d = dist(p.x, p.y, f.x, f.y);
        if (d < bd) { bd = d; foe = f; }
      }
    }
    if (foe) game.life.engage(p, foe, game, 150, 340);
  }
}

/** Five stars and no fewer, for as long as the siege lasts: the police are in the middle and don't know whose side to take. */
function cinqueStelle(game) {
  const need = 150;
  if (game.wanted.heat < need) game.wanted.add(need - game.wanted.heat, game);
}

/**
 * Entering a point: if since the last time you've died or been arrested, you're put back at the point, on foot,
 * and **two of them are no longer there**. The counter is in the notebook, as in M9: it survives the save.
 */
function ripresa(ctx, punto) {
  const game = ctx.game;
  const st = ctx.state;
  const n = (game.stats.deaths || 0) + (game.stats.busted || 0);
  if (st.morti !== undefined && st.morti !== n) {
    st.vivi = Math.max(0, st.vivi - PERDITA);
    const pl = game.player;
    if (game.indoors && game.shops.active) game.shops.leave(game);
    if (pl.vehicle) pl.exitVehicle(game, true);
    pl.x = punto.x;
    pl.y = punto.y;
    pl.vx = 0;
    pl.vy = 0;
    game.camera.snapTo(pl.x, pl.y);
  }
  st.morti = n;
}

/** A point of the defence: hold it for forty-five seconds on foot. */
function difesa(i) {
  return {
    id: `difesa${i + 1}`,
    hint: `Hold the barricade (${i + 1} of 3) — on foot`,
    enter(ctx) {
      const game = ctx.game;
      const s = sites(game);
      const punto = s.punti[i];
      ripresa(ctx, punto);
      ctx.state.tenuta = 0;
      scena.t = 0;
      ctx.mark(punto.x, punto.y, { label: '홍대' });
      schiera(ctx, punto);
      cinqueStelle(game);
      ctx.on('pedKilled', (p) => { if (p?.ally) ctx.state.vivi = Math.max(0, ctx.state.vivi - 1); });
    },
    tick(dt, ctx) {
      const game = ctx.game;
      const s = sites(game);
      const punto = s.punti[i];
      const st = ctx.state;
      const pl = game.player;
      if (game.indoors) return;
      cinqueStelle(game);
      combatti(dt, game);
      scena.squadra = scena.squadra.filter((p) => !p.dead && !p.gone);
      scena.t -= dt;
      if (scena.t <= 0 && scena.squadra.length < SQUADRA) {
        scena.t = OGNI;
        rinforzo(game, punto);
      }
      const qui = pl.onFoot && dist(pl.x, pl.y, punto.x, punto.y) < RAGGIO;
      if (qui) st.tenuta += dt;
      const resta = Math.max(0, Math.ceil(TENUTA - st.tenuta));
      ctx.say(qui ? `Hold the barricade (${i + 1} of 3) — ${resta} s` : `Back to the barricade (${i + 1} of 3) — on foot`);
      if (st.tenuta >= TENUTA) ctx.next();
    },
  };
}

// --- the panels ---------------------------------------------------------------------------------

/** Hongdae at night in the rain: the façades with the signs off, the wet tarmac. */
function strada(P) {
  const ctx = P.ctx;
  wash(P, '#141824', '#07080c', 1);
  block(P, px(P, 0), py(P, 0.08), P.w * 0.3, P.h * 0.5, '#1c2130', { lit: 0.12, seed: 3 });
  block(P, px(P, 0.32), py(P, 0.14), P.w * 0.34, P.h * 0.44, '#191d2a', { lit: 0.08, seed: 7 });
  block(P, px(P, 0.68), py(P, 0.04), P.w * 0.32, P.h * 0.54, '#1d2232', { lit: 0.1, seed: 11 });
  ctx.fillStyle = '#10131a';
  ctx.fillRect(P.x, py(P, 0.58), P.w, P.h * 0.42);
  ctx.fillStyle = 'rgba(120,150,190,0.12)';
  for (let i = 0; i < 14; i++) ctx.fillRect(px(P, hash(i * 2.7)), py(P, 0.6 + hash(i * 5.3) * 0.38), P.w * 0.004, P.h * 0.08);
}

/** A barrier: white and red, with a tarpaulin. */
function transenna(P, x, y, w) {
  const ctx = P.ctx;
  ctx.fillStyle = '#d8d6cf';
  ctx.fillRect(x, y, w, P.h * 0.05);
  ctx.fillStyle = BLOOD;
  for (let i = 0; i < 5; i++) ctx.fillRect(x + (w / 5) * i, y, w / 10, P.h * 0.05);
  ctx.fillStyle = '#8f8c84';
  ctx.fillRect(x + w * 0.08, y + P.h * 0.05, P.w * 0.008, P.h * 0.08);
  ctx.fillRect(x + w * 0.88, y + P.h * 0.05, P.w * 0.008, P.h * 0.08);
}

export const APERTURA = [
  {
    // Hongdae at night in the rain, barriers and tarpaulins, the signs taken down and leaning on the ground:
    // 홍대 written horizontally on a pavement.
    id: 'm12-1',
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      transenna(P, px(P, 0.06), py(P, 0.6), P.w * 0.38);
      transenna(P, px(P, 0.56), py(P, 0.62), P.w * 0.4);
      // The tarpaulin over the first barrier, blue.
      ctx.fillStyle = '#2f5b8a';
      ctx.fillRect(px(P, 0.1), py(P, 0.5), P.w * 0.26, P.h * 0.1);
      // The sign lying on the pavement: the board flat, the letters horizontal, lit by nothing.
      ctx.save();
      ctx.translate(px(P, 0.5), py(P, 0.84));
      ctx.transform(1, 0, -0.5, 0.42, 0, 0);
      ctx.fillStyle = '#2a2f3a';
      ctx.fillRect(-P.w * 0.2, -P.h * 0.12, P.w * 0.4, P.h * 0.24);
      ctx.fillStyle = '#ff5fa2';
      ctx.font = `900 ${Math.round(P.h * 0.2)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('홍대', 0, P.h * 0.07);
      ctx.textAlign = 'left';
      ctx.restore();
      rain(P, 1);
      vignette(P, 0.5);
      narrator(P, 'Hongdae. The night between 20 and 21 September.');
    },
  },
  {
    // The empty 전당포, the shelves taken away, and Jo Ok-bun on a chair in the middle of the street.
    id: 'm12-2',
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      // The pawnshop's window, empty: the shelves are bare lines.
      ctx.fillStyle = '#20242c';
      ctx.fillRect(px(P, 0.06), py(P, 0.22), P.w * 0.34, P.h * 0.32);
      ctx.fillStyle = '#3a3f48';
      for (let i = 0; i < 3; i++) ctx.fillRect(px(P, 0.08), py(P, 0.3 + i * 0.08), P.w * 0.3, P.h * 0.01);
      sign(P, '전당포', px(P, 0.23), py(P, 0.18), { size: Math.round(P.h * 0.05), color: '#5a5446', glowR: 0 });
      const k = unitScale(P, 0.42, 50);
      figure(P, 'jo', px(P, 0.42), py(P, 0.94), k, 'seat', { crop: 50 });
      figure(P, 'jaemin', px(P, 0.76), py(P, 0.98), k, 'stand', { crop: 50, flip: true });
      // The fruit crate at Jae-min's feet.
      ctx.fillStyle = '#9a7446';
      ctx.fillRect(px(P, 0.55), py(P, 0.84), P.w * 0.12, P.h * 0.08);
      ctx.fillStyle = '#7a5a36';
      ctx.fillRect(px(P, 0.55), py(P, 0.87), P.w * 0.12, P.h * 0.01);
      rain(P, 0.8);
      vignette(P, 0.45);
      speech(P, [
        { who: 'Jo', text: '“I\'ve got forty-one years of stuff in my head. If they take it away, where will they put it?”' },
        { who: 'Jae-min', text: '“Nowhere. They don\'t want it.”' },
        { who: 'Jo', text: '“Exactly.” (pushes a fruit crate towards his feet) “Here. These are my nine. Now I\'ve no shelf left to leave them on, and you\'ve seen the others.”' },
      ]);
    },
  },
  {
    // Chun-sik and eight 백호파 men in front of the barriers. Six of the 황소파 with Pyo. Four of the 철마파.
    // Nobody speaks to anyone. They just stand there.
    id: 'm12-3',
    hold: 2,
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      transenna(P, P.x, py(P, 0.6), P.w);
      const k = unitScale(P, 0.3, 50);
      crowd(P, px(P, 0.2), py(P, 0.96), k, 8, { tint: '#d8d2c0', spread: 7, seed: 3 });
      figure(P, 'chunsik', px(P, 0.2), py(P, 0.98), Math.round(k * 1.15), 'stand', { crop: 50 });
      crowd(P, px(P, 0.56), py(P, 0.96), k, 6, { tint: '#b8942f', spread: 7, seed: 5 });
      figure(P, 'pyo', px(P, 0.56), py(P, 0.98), Math.round(k * 1.15), 'stand', { crop: 50 });
      crowd(P, px(P, 0.86), py(P, 0.96), k, 4, { tint: '#d96a28', spread: 7, seed: 9 });
      rain(P, 0.8);
      vignette(P, 0.45);
      speech(P, [{ text: 'Three gangs who owe each other deaths, on the same pavement, without having agreed to it.', note: true }]);
    },
  },
  {
    // The blue lights of squad cars arriving from both ends of the street.
    id: 'm12-4',
    bed: { sirenFar: 0.02 },
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      const on = Math.sin(P.t * 9) > 0;
      glow(P, px(P, 0.06), py(P, 0.62), P.h * 0.5, on ? '#3d6bff' : '#ff3b3b', 0.5);
      glow(P, px(P, 0.94), py(P, 0.62), P.h * 0.5, on ? '#ff3b3b' : '#3d6bff', 0.5);
      ctx.fillStyle = hexA('#3d6bff', 0.12);
      ctx.fillRect(P.x, py(P, 0.58), P.w, P.h * 0.42);
      rain(P, 1);
      vignette(P, 0.5);
    },
  },
];

/** The second jacket, whoever doesn't shoot: two panels. */
export const GIACCA = [
  {
    // Dulchae dropping the folder in a puddle and not picking it up. From behind: his face is the player's.
    id: 'm12-giacca-a',
    hold: 2,
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      const k = unitScale(P, 0.5, 50);
      figure(P, 'dulchae', px(P, 0.5), py(P, 0.96), k, 'back', { crop: 50 });
      // The puddle and the folder in it, brown, already darkening.
      ctx.fillStyle = 'rgba(90,120,160,0.35)';
      ctx.beginPath();
      ctx.ellipse(px(P, 0.32), py(P, 0.9), P.w * 0.12, P.h * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a6a3c';
      ctx.save();
      ctx.translate(px(P, 0.32), py(P, 0.9));
      ctx.rotate(-0.2);
      ctx.fillRect(-P.w * 0.05, -P.h * 0.02, P.w * 0.1, P.h * 0.04);
      ctx.restore();
      rain(P, 1);
      vignette(P, 0.45);
    },
  },
  {
    // The bomber jacket folded on the barrier, red stripe facing up. Underneath he wore a white office shirt.
    id: 'm12-giacca-b',
    hold: 3,
    draw(P) {
      const ctx = P.ctx;
      strada(P);
      transenna(P, px(P, 0.1), py(P, 0.62), P.w * 0.8);
      // The folded jacket on the barrier: a dark block with the stripe.
      ctx.fillStyle = '#232a35';
      ctx.fillRect(px(P, 0.38), py(P, 0.55), P.w * 0.24, P.h * 0.08);
      ctx.fillStyle = '#333d4c';
      ctx.fillRect(px(P, 0.38), py(P, 0.55), P.w * 0.24, P.h * 0.015);
      ctx.fillStyle = BLOOD;
      ctx.fillRect(px(P, 0.38), py(P, 0.585), P.w * 0.24, P.h * 0.018);
      glow(P, px(P, 0.5), py(P, 0.58), P.h * 0.2, '#ffffff', 0.12);
      rain(P, 1);
      vignette(P, 0.45);
      speech(P, [
        { who: 'Jae-min', text: '“Where are you going?”' },
        { who: 'Dulchae', text: '“Nowhere. I just wanted there to be only one of us, from a distance.”' },
      ]);
    },
  },
];

// --- the tower --------------------------------------------------------------------------------------

/** Ryu at the end of the corridor, far from the stairs, unarmed. He doesn't run. */
function mettiRyu(game, f) {
  const at = freeSpot(f, { x: f.w * 0.5, y: f.h * 0.2 });
  const p = createPed('office', at.x, at.y, game.actors.rng);
  p.indoor = true;
  p.armed = false;
  p.role = 'keeper';
  p.state = 'post';
  p.home = { x: at.x, y: at.y };
  p.angle = Math.PI / 2;
  p.faceA = p.angle;
  // He must be there to talk: the scene is long, and the script wants it left long.
  p.hp = p.maxHp = 9999;
  p.ryu = true;
  f.people.push(p);
  game.pedGrid.rebuild(game.peds);
  return p;
}

/** A point on the tower's floor, placed on every entry. */
function puntoInTorre(ctx, id, text, where, run) {
  const game = ctx.game;
  const s = sites(game);
  const place = (shop, idx, f) => {
    if (shop.id !== s.torre.id || idx !== s.torre.level) return;
    let ryu = f.people.find((p) => p.ryu && !p.gone);
    if (!ryu) ryu = mettiRyu(game, f);
    const at = where(ryu);
    ctx.drop(id);
    ctx.point({ id, shop: s.torre.id, level: s.torre.level, key: 'E', text, reach: 60, x: at.x, y: at.y, run });
  };
  ctx.on('floorShown', place);
  const it = game.shops.active;
  if (it && game.shops.floor) place(it.shop, it.cur, game.shops.floor);
}

const NUMERI = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const inLettere = (n) => (n < NUMERI.length ? NUMERI[n] : n.toLocaleString('en-US'));

// --- the mission ------------------------------------------------------------------------------------

export const M12 = {
  id: 'm12',
  title: 'Hanseong',
  hangul: '한성',
  act: 3,
  _sites: null,
  _auto: null,

  prepare(game) {
    if (game.missions.state.vivi === undefined) game.missions.state.vivi = ALLEATI;
  },

  phases: [
    {
      // Back to Seoul: Hongdae is fenced off.
      id: 'ritorno',
      hint: 'Back to Seoul — Hongdae',
      enter(ctx) {
        const s = sites(ctx.game);
        if (!ok(s)) { ctx.next(); return; }
        ctx.mark(s.punti[0].x, s.punti[0].y, { label: '홍대' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        const pl = game.player;
        if (game.indoors || !ok(s)) return;
        if (dist(pl.x, pl.y, s.punti[0].x, s.punti[0].y) < ARRIVO) ctx.next();
      },
    },

    {
      // It's **night**: the cranes arrive at dawn. Whoever arrives by day waits.
      id: 'notte',
      hint: 'Hongdae — at night',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const h = game.dayCycle.hour;
        if (h >= 21 || h < 4) { ctx.state.subito = true; return; }
        ctx.mark(s.punti[0].x, s.punti[0].y, { label: '홍대' });
        ctx.point({
          id: 'aspetta', key: 'F', onFoot: false, text: 'wait for the night', reach: 360,
          x: s.punti[0].x, y: s.punti[0].y,
          run: (c) => { c.waitUntil(22); c.next(); },
        });
      },
      tick(dt, ctx) {
        if (ctx.state.subito) { delete ctx.state.subito; ctx.next(); return; }
        const h = ctx.game.dayCycle.hour;
        if (h >= 21 || h < 4) ctx.next();
      },
    },

    {
      id: 'm12-apertura',
      enter(ctx) {
        ctx.unmark();
        ctx.panels('m12-apertura', APERTURA, () => {
          ctx.game.dayCycle.setWeather('storm', 1800);
          ctx.flag('diciotto');
          ctx.next();
        });
      },
    },

    difesa(0),

    {
      // Ha-eun's choice. She hands the file of her seventeen years to Jae-min instead of to her commander.
      id: 'haeun',
      hint: 'Yoon Ha-eun, at the barricade',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const p0 = s.punti[0];
        ripresa(ctx, p0);
        const at = libero(game, p0.x - s.lungo.x * 90, p0.y - s.lungo.y * 90);
        game.actors.define('haeun', {
          x: at.x, y: at.y, kind: 'office', name: 'Yoon Ha-eun', hangul: '윤하은', angle: Math.atan2(s.lungo.y, s.lungo.x),
        });
        ctx.mark(at.x, at.y, { label: '윤하은' });
        ctx.point({
          id: 'haeun', key: 'E', text: 'Yoon Ha-eun', reach: 70, x: at.x, y: at.y + 20,
          run: (c) => {
            c.talk([
              { text: 'Inspector Yoon arrives with a folder under her raincoat, and gives it to Jae-min instead of to her commander.' },
              { who: 'Ha-eun', text: '“Seventeen years. They\'re all in there, and they\'re the map they used to survey you.”' },
              { who: 'Ha-eun', text: '(puts it in his hand) “Now it\'s evidence. It depends who has it.”' },
              { text: 'Then she stays to do her job on the wrong side of the barricade, and gets herself arrested.' },
            ], () => {
              c.game.actors.undefine('haeun');
              c.flag('fascicolo');
              c.next();
            });
          },
        });
      },
      tick(dt, ctx) {
        cinqueStelle(ctx.game);
        combatti(dt, ctx.game);
      },
    },

    difesa(1),

    {
      // The second jacket: the second of the three chances in which Dulchae can be killed, and the easiest. The game
      // doesn't say it — it arranges it, and keeps quiet.
      id: 'giacca',
      hint: 'Hold the street — every radio says 서재민',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        const st = ctx.state;
        if (!dulchaeVivo(game) || ctx.has('giaccaPiegata')) { st.salta = true; return; }
        const p1 = s.punti[1];
        ripresa(ctx, p1);
        st.minuto = 0;
        const at = libero(game, p1.x + s.lungo.x * 190, p1.y + s.lungo.y * 190);
        const verso = Math.atan2(-s.lungo.y, -s.lungo.x);
        game.actors.define('dulchae-assedio', {
          x: at.x, y: at.y, kind: 'civil', look: 'hero', name: 'Dulchae', hangul: '둘째', angle: verso,
        });
        // The black car he got out of, on Hanseong's side.
        if (!M12._auto || M12._auto.dead || game.vehicles.indexOf(M12._auto) < 0) {
          const c = libero(game, at.x + s.lungo.x * 70, at.y + s.lungo.y * 70);
          const v = createVehicle('sedan', c.x, c.y, verso, 0);
          v.protect = true;
          game.vehicles.push(v);
          M12._auto = v;
        }
        ctx.toast('무전 — every radio gives the same name: 서재민', 4.2);
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const st = ctx.state;
        if (st.salta) { delete st.salta; ctx.next(); return; }
        cinqueStelle(game);
        combatti(dt, game);
        if (game.actors.isDead('dulchae-assedio')) { ctx.next(); return; }
        if (game.indoors || st.minuto === undefined) return;
        // The minute is the street's: it doesn't run while you're at the other end of the city.
        const p1 = sites(game).punti[1];
        if (dist(game.player.x, game.player.y, p1.x, p1.y) > 700) return;
        st.minuto += dt;
        if (st.minuto < MINUTO) return;
        delete st.minuto;
        ctx.panels('m12-giacca', GIACCA, () => {
          ctx.flag('giaccaPiegata');
          game.actors.undefine('dulchae-assedio');
          ctx.next();
        });
      },
    },

    difesa(2),

    {
      // The neighbourhood holds the night. Whoever is still standing is counted, and the game doesn't say how many.
      id: 'tregua',
      enter(ctx) {
        const game = ctx.game;
        sgombera(game);
        game.wanted.reset();
        game.police.standDown(game, true);
        for (const f of [...game.missions.flags]) if (f.startsWith('vivi-')) game.missions.setFlag(f, false);
        ctx.flag(`vivi-${ctx.state.vivi}`);
        ctx.toast('The barricade holds. The police pull back to the ends of the street.', 4);
        ctx.state.pausa = 0;
      },
      tick(dt, ctx) {
        ctx.state.pausa += dt;
        if (ctx.state.pausa > 1.5) ctx.next();
      },
    },

    {
      id: 'torre-viaggio',
      hint: 'The 한성개발 tower, in Gangnam',
      enter(ctx) {
        const s = sites(ctx.game);
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
      },
      tick(dt, ctx) {
        const game = ctx.game;
        const s = sites(game);
        if (game.indoors) return;
        if (dist(game.player.x, game.player.y, s.torre.x, s.torre.y) < ARRIVO_TORRE) ctx.next();
      },
    },

    {
      // Ryu Gwang-ho, twentieth floor, who doesn't run and has already poured two whiskies. The confrontation is
      // long, and must be left long.
      id: 'ryu',
      hint: 'The twentieth floor — at the end of the corridor',
      enter(ctx) {
        const game = ctx.game;
        const s = sites(game);
        game.shops.hold(s.torre.id);
        game.missions.hush = true;
        ctx.mark(s.torre.x, s.torre.y, { label: '한성개발' });
        puntoInTorre(ctx, 'ryu', 'Ryu Gwang-ho', (r) => ({ x: r.x, y: r.y + 26 }), (c) => {
          c.talk([
            { text: 'Two glasses of whisky on the desk, already poured. Ryu doesn\'t get up.' },
            { who: 'Ryu', text: '“Do you know the part they didn\'t tell you? Your father didn\'t sell me the neighbourhood. He rented it to me. Twelve years, and he knew perfectly well they would end.”' },
            { who: 'Ryu', text: '“You two are a masterpiece of accounting, do you know that? One name, two bodies. You dirty one for twelve years and keep the other clean on the other side of the world. When they come asking who signed, you produce the dirty one. If you need an innocent, you produce the clean one. You\'re the second copy of a document, Mr Seo.”' },
            { who: 'Ryu', text: '(takes his glasses off) “And now I\'ll tell you the true thing, because I\'ve earned it. I didn\'t buy anything. I fill in forms. Above me there\'s a consortium, above the consortium a bank, above the bank there\'s nobody to meet.”' },
            {
              who: 'Ryu',
              text: '“If you throw me out of this window tonight, tomorrow morning at nine the cranes start all the same and my seat already has a name on it. I\'m not the owner of your neighbourhood: it\'s that your neighbourhood is written down, and I hold the pen.”',
              note: 'The glasses have been on the desk since he started talking about the consortium.',
            },
          ], () => c.next());
        });
      },
    },

    {
      // The bill: the invoices of the 성심 병원, as many as the times the player has died. With none, Ryu's line
      // changes and gets nastier (`09-ospedale.md`, “the case of whoever never dies”).
      id: 'fatture',
      hint: 'The papers on the desk',
      enter(ctx) {
        puntoInTorre(ctx, 'fatture', 'look at the papers on the desk', (r) => ({ x: r.x + 36, y: r.y + 8 }), (c) => {
          const n = c.game.stats.deaths || 0;
          const righe = n > 0
            ? [
              { text: `Invoices from the 성심 병원, made out to 한성개발. There ${n === 1 ? 'is one entry' : `are ${inLettere(n)} entries`}.` },
              { who: 'Jae-min', text: '“These are mine.”' },
              { who: 'Ryu', text: '“They\'re ours. We paid for your life, literally, in instalments. Not out of kindness: you maintain an asset.”' },
            ]
            : [
              { text: 'A folder from the 성심 병원, made out to 한성개발. It\'s empty.' },
              { who: 'Ryu', text: '“You\'ve never cost us anything, do you know that? Twelve years of cover and not a single invoice. I have six hundred employees and none of them has paid me back like that.”' },
              { who: 'Ryu', text: '(takes his glasses off) “You\'re our best investment, Mr Seo, and you never even noticed.”' },
            ];
          c.talk(righe, () => c.next());
        });
      },
    },

    {
      // The file and the pen. Three things remain on the desk, named one by one before anything is asked.
      id: 'scrivania',
      hint: 'The desk',
      enter(ctx) {
        puntoInTorre(ctx, 'scrivania', 'the three things on the desk', (r) => ({ x: r.x - 36, y: r.y + 8 }), (c) => {
          c.talk([
            { text: 'The neighbourhood ledger, put back together: Jo\'s nine objects and Nam\'s nine, in a row. Thirty years of who owes what to whom.' },
            { text: 'Yoon Ha-eun\'s file: seventeen years of investigations.' },
            { text: 'The Jeju calendar of signatures: twelve years of a hand kept warm.' },
          ], () => c.next());
        });
      },
    },

    {
      // The choice (`story/finali.js`): three lines, none marked as the right one, one real minute. The
      // ending is a story flag; the panels, the credits and the scene after follow the mission's end.
      id: 'scelta',
      enter(ctx) {
        const game = ctx.game;
        game.cutscene.play(game, sceltaSeq(game), 'h-scelta', (g, skipped, choice) => {
          const f = choice || 'A';
          for (const k of ['A', 'B', 'C']) g.missions.setFlag(`finale-${k}`, false);
          ctx.flag(`finale-${f}`);
          ctx.next();
          epilogo(g, f);
        });
      },
    },
  ],

  finish(game) {
    const s = sites(game);
    sgombera(game);
    if (s.torre) game.shops.release(s.torre.id);
    game.missions.hush = false;
    game.actors.undefine('haeun');
    game.actors.undefine('dulchae-assedio');
    const i = M12._auto ? game.vehicles.indexOf(M12._auto) : -1;
    if (i >= 0 && M12._auto.driver !== 'player') game.vehicles.splice(i, 1);
    M12._auto = null;
    game.missions.setFlag('m12');
    game.hud.toast('한성 — complete', 3.4);
  },
};
