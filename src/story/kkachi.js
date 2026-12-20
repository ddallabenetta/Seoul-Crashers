// 까치 — what they say, and when.
//
// The script is in `docs/storia/07-radio-kkachi.md` and it's in charge: the lines
// below are its own, word for word. The engine that brings them out is
// `core/kkachi.js` and it knows none of these lines, just as
// `core/missions.js` knows no mission (§3).
//
// **Every one of the twenty-four lines is copied from something someone
// else says**, and the script's “source” column exists to keep things honest: if a
// line has no source, it must be rewritten. It's the mechanism by which the seventh twist
// proves itself, so the `// source:` comments below aren't
// decoration — they're the evidence, and must be kept up to date.
//
// **The service lines have no source, and that's fine**: they're the ones in which
// Kkachi does *the radio* and not the character. The pact with the player is a different
// one, and stricter: they hear them a hundred times, so each states **a fact**
// and none comments on the player. “Brake earlier” is a fact; “you drive badly” isn't.
//
// Of Act I's eight calls, **the eighth waits for M3** (stage E): its
// predicate is already the final one and stays false until that mission
// exists. It isn't a missing piece, it's a line that hasn't come true yet.
import { PLAYER_GANG } from '../entities/turfs.js';
import { HERO_OUTFITS, VEHICLE_TYPES } from '../render/sprites.js';
import { airborne } from '../entities/vehicle.js';
import { findShop, findTurf } from './places.js';
import { dist } from '../core/math.js';

/**
 * How much a full tank costs, in won. There's no fuel tank in this game: it's the
 * yardstick of a single line (S11), and it's for saying “you're short” with a
 * number that means something instead of with an invented threshold.
 */
const PIENO = 60000;
// How far away it must have happened to be worth telling: a
// yard lost before their eyes has already been seen, and the sign tells them.
const LONTANO = 1200;

const ORE = [null, 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven'];

/**
 * The time as a radio would say it. The script writes "Ten past six", which is
 * right at 06:10 and wrong at 07:40: a service line has to state **a fact**, so
 * the time is the real one and the rest of the line is not.
 */
function oraDetta(dc) {
  const h = Math.floor(dc.hour);
  const m = dc.minutes;
  const nome = (hh) => (hh % 24 === 0 ? 'midnight' : hh % 24 === 12 ? 'noon' : ORE[hh % 12]);
  let s;
  if (m === 0) s = h % 12 === 0 ? nome(h) : `${nome(h)} o'clock`;
  else if (m === 15) s = `quarter past ${nome(h)}`;
  else if (m === 30) s = `half past ${nome(h)}`;
  else if (m === 45) s = `quarter to ${nome(h + 1)}`;
  else s = `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
  return s[0].toUpperCase() + s.slice(1);
}

/** In which of the three cities. District ids repeat, cities don't (§5.25). */
function distretto(game, id) {
  return game.player.district?.id === id && game.areaAt(game.player.x, game.player.y)?.id === 'seoul';
}

/**
 * On the 한강 bridge. The drawn river is only Seoul's (`korea.river`),
 * and its spans are the only ones that count: the Gwangalli bridge is in Busan and
 * this call belongs to Act I.
 */
function sulPonte(game) {
  const r = game.city.river;
  if (!r || !r.bridges?.length) return false;
  const { x, y } = game.player;
  if (y < r.y0 - 10 || y > r.y1 + 10) return false;
  return r.bridges.some((b) => Math.abs(x - b.x) < b.w / 2 + 6);
}

/** A gang yard within sight: a radius, not a framing. */
function davantiAlCortile(game, gangId, raggio = 520) {
  const y = findTurf(game, gangId, game.player);
  return !!y && dist(game.player.x, game.player.y, y.x, y.y) < raggio;
}

/** A squad car stopped nearby: the neighbourhood ones and those of the chase. */
function volanteFerma(game) {
  const pl = game.player;
  for (const v of game.vehicles) {
    if (v.kind !== 'police' || v.dead || v.driver === 'player') continue;
    if (Math.abs(v.speed) > 14) continue;
    if (dist(v.x, v.y, pl.x, pl.y) < 900) return true;
  }
  return false;
}

/**
 * In the countryside: the area that's neither Seoul nor Busan nor Jeju (`areaAt` returns `null`), or the
 * 경기도 district inside Seoul. Aboard a land vehicle — whoever sails or flies has their own
 * call (number 10) — because “first time in the countryside” is something done driving.
 */
function inCampagna(game) {
  const pl = game.player;
  const v = pl.vehicle;
  if (!v || pl.onFoot || airborne(v)) return false;
  const area = game.areaAt(pl.x, pl.y);
  return !area || (area.id === 'seoul' && pl.district?.id === 'gyeonggi');
}

/** A Seoul metro entrance within sight, while driving. */
function vicinoAllaMetro(game, raggio = 380) {
  const pl = game.player;
  if (!pl.vehicle || pl.onFoot) return false;
  for (const s of game.city.transitStations || []) {
    if (s.region && s.region !== 'seoul') continue;
    const e = game.metro.entranceOf(s);
    if (dist(pl.x, pl.y, e.x, e.y) < raggio) return true;
  }
  return false;
}

/**
 * The Hongdae 장례식장. The game has no building with that name, and Korean funerals are
 * held **in the halls attached to hospitals**: it's the district's, and it's searched for only
 * once. Returns `null` if Seoul has none.
 */
let _funerale;
function funerale(game) {
  if (_funerale === undefined || _funerale?.city !== game.city) {
    const h = (game.city.hospitals || []).find((q) => q.district === 'hongdae' && game.areaAt(q.x, q.y)?.id === 'seoul');
    _funerale = h ? { x: h.x, y: h.y, city: game.city } : { city: game.city, none: true };
  }
  return _funerale.none ? null : _funerale;
}

/** Aboard a boat, engine running, with water all around: out at sea, not moored at a pier. */
function alLargo(game) {
  const pl = game.player;
  const v = pl.vehicle;
  if (!v || pl.onFoot || !VEHICLE_TYPES[v.kind]?.marine || Math.abs(v.speed) < 20) return false;
  const c = game.city;
  const R = 700;
  return [[R, 0], [-R, 0], [0, R], [0, -R]].every(([dx, dy]) => c.isWater(pl.x + dx, pl.y + dy));
}

function notte(game) {
  const h = game.dayCycle.hour;
  return h >= 21 || h < 5;
}

/** A Seoul 피시방 within sight of the road. */
function vicinoAlPcbang(game, raggio = 260) {
  const pl = game.player;
  if (game.areaAt(pl.x, pl.y)?.id !== 'seoul') return false;
  const s = findShop(game, 'pcbang', { near: pl });
  return !!s && dist(pl.x, pl.y, s.x, s.y) < raggio;
}

/**
 * How long you've been driving after midnight without stars. **It isn't a separate timer**: `Kkachi.pickCall`
 * checks the predicates only while driving and without stars, so the rule “it's evaluated
 * every half second when they can speak” applies. A gap longer than `BUCO` seconds between two
 * evaluations (got out of the car, a chase, a long menu) resets the count.
 */
const BUCO = 20;
const DIECI_MINUTI = 600;
let calmo = { da: null, ultimo: 0 };

// --- Act I's eight calls ------------------------------------------------------------
//
// The order of this table *is* the priority: if two predicates are true at the
// same instant the first speaks, and the other waits for the next round. They're arranged
// so that the rarest sits above the easiest.

export const CHIAMATE = [
  // === Act III (G2, §5.56) =========================================================
  //
  // The other six of the act (17 and 18 are further down, with Act III's header). They sit at the very top
  // because two of them live for a few minutes only (the tower, the fourth save) and must not wait behind an
  // older call; among themselves, in order of urgency.
  {
    // source: Dong-hyeok, M11 cassette (“It's what you say, before.”). The last drive: M12's
    // `torre-viaggio` phase, and nowhere else.
    id: 'a3-torre',
    when: (game) => game.missions.active === 'm12' && game.missions.phaseDef?.id === 'torre-viaggio',
    lines: [
      { kkachi: true, text: '“If you don\'t come back tonight, I\'ll keep talking anyway. I wanted you to hear it from me.”' },
      { who: 'Jae-min', text: '“Why are you telling me?”' },
      { kkachi: true, text: '“Because it\'s what you say, before.”' },
    ],
  },
  {
    // source: the opening cutscene, panel 26 (the fourth save). The mark is written by the save
    // menu when it shows that slot (`ui/saveslots.js`): a quarter of an hour of game time to get
    // back in a car.
    id: 'a3-quarto',
    when: (game, k) => k.since('quarto', game) < 900,
    lines: [
      { who: 'Jae-min', text: '“What game is still in progress?”' },
      { kkachi: true, text: '“I didn\'t say anything wrong, so that\'s not the question.”' },
      { who: 'Jae-min', text: '“That\'s the fourth time.”' },
      { kkachi: true, text: '“It\'s the first.”' },
    ],
  },
  {
    // source: Dong-hyeok, M11 (the static of the crossing). On a boat out at sea, after Jeju:
    // the only call where the station itself is the line.
    id: 'a3-mare',
    when: (game) => game.missions.isDone('m11') && alLargo(game),
    lines: [
      { kkachi: true, text: '“…losing… the band…”' },
      { kkachi: true, hold: 1.6 },
      { kkachi: true, text: '“…there\'s too much water between us.”' },
    ],
  },
  {
    // source: R2, **word for word** (the kitchen, the radio on the fridge). Back in Seoul after
    // Jeju, driving. The four seconds are a line with no text: hiss, and nobody speaks.
    id: 'a3-cucina',
    when: (game) => game.missions.isDone('r4') && game.areaAt(game.player.x, game.player.y)?.id === 'seoul',
    lines: [
      { who: 'Jae-min', text: '“Do you remember the kitchen?”' },
      { kkachi: true, text: '“What kitchen.”' },
      { who: 'Jae-min', text: '“The one with the radio on the fridge.”' },
      { kkachi: true, hold: 4 },
      { kkachi: true, text: '“The radio was on.”' },
    ],
  },
  {
    // source: Mi-rae, R3. A 피시방 in Seoul, at night, within sight from the road.
    id: 'a3-pcbang',
    when: (game) => game.missions.isDone('r3') && notte(game) && vicinoAlPcbang(game),
    lines: [
      { kkachi: true, text: '“There\'s a girl in there who never sleeps.”' },
      { who: 'Jae-min', text: '“Do you know her?”' },
      { kkachi: true, text: '“She knows me.”' },
    ],
  },
  {
    // source: none — **the only time Kkachi admits anything**. Driving through a district
    // Hanseong has already appraised (`story/perizia.js`, the grey hatching on the map).
    id: 'a3-perizia',
    when: (game) => !!game.appraised?.at(game.player.x, game.player.y),
    lines: [
      { kkachi: true, text: '“I remember this street with more signs.”' },
      { who: 'Jae-min', text: '“You\'re a radio. You don\'t remember anything.”' },
      { kkachi: true, text: '“No.”' },
      { kkachi: true, hold: 1.8 },
      { kkachi: true, text: '“No.”' },
    ],
  },

  {
    // source: the narrator, panel 4 of the opening cutscene.
    id: 'a1-ponte',
    when: (game) => sulPonte(game),
    lines: [
      { kkachi: true, text: '“Three bridges for twenty-three million people. When they close one, for two days the city is a different city.”' },
      { who: 'Jae-min', text: '“And who closes them?”' },
      { kkachi: true, text: '“The people who need you to go the way they tell you.”' },
    ],
  },
  {
    // source: none — **it's the first invention**, and the player can
    // check it: nobody has ever kept that statistic.
    id: 'a1-pioggia',
    when: (game) => game.dayCycle.rain > 0.2,
    lines: [
      { kkachi: true, text: '“When it rains people buy more and steal less. It\'s the only statistic in the neighbourhood that has never been wrong.”' },
      { who: 'Jae-min', text: '“Who kept it?”' },
      { kkachi: true, text: '“Someone who was always at the window.”' },
    ],
  },
  {
    // source: Chun-sik, M1.
    id: 'a1-armeria',
    when: (game, k) => k.since('armeria', game) < 300,
    lines: [
      { kkachi: true, text: '“You don\'t need it. You need people to see you have it. Those are two different jobs and you pay the same price for both.”' },
    ],
  },
  {
    // source: Ryu, M12 — **said earlier**. The death count is `stats.deaths`,
    // the same one M12 will read: having two would mean having one wrong.
    id: 'a1-ospedale',
    when: (game, k) => game.stats.deaths >= 3 && k.since('ospedale', game) < 600,
    lines: [
      { kkachi: true, text: '“They put you back together in a hurry. There are places that wouldn\'t put you back together at all.”' },
      { who: 'Jae-min', text: '“Who\'s paying?”' },
      { kkachi: true, text: '“Whoever needs you walking.”' },
    ],
  },
  {
    // source: Chun-sik, panel 17. **The bomber jacket counts**: `outfit` 0 is the
    // 백호파's black (`render/sprites.js`), the one Jae-min found himself wearing
    // in M1, and whoever has changed at the 옷가게 isn't told not to wear it.
    id: 'a1-gangnam',
    when: (game) => game.player.outfit === 0 && distretto(game, 'gangnam'),
    lines: [
      { kkachi: true, text: '“Don\'t wear it here.”' },
      { who: 'Jae-min', text: '“I\'ve been told.”' },
      { kkachi: true, text: '“Then it was me.”' },
    ],
  },
  {
    // source: none. It's the line that says who Jae-min is in four lines.
    id: 'a1-nottefonda',
    when: (game) => game.dayCycle.hour >= 3 && game.dayCycle.hour < 4.8,
    lines: [
      { kkachi: true, text: '“At this hour there are three kinds of people on the street: those heading home, those who never went home, and those working. Which are you?”' },
      { who: 'Jae-min', text: '“The fourth.”' },
      { kkachi: true, text: '“There is no fourth.”' },
      { who: 'Jae-min', text: '“Exactly.”' },
    ],
  },
  {
    // source: M4's medical report, `171 cm` — **reversed**. It's the second clue
    // to the two Jae-mins, and it arrives long before the report can be read.
    id: 'a1-furto',
    when: (game, k) => k.since('furtoVisto', game) < 45,
    lines: [
      { kkachi: true, text: '“Now that lady will tell everyone about a man one metre eighty-three tall.”' },
      { who: 'Jae-min', text: '“I\'m one metre seventy-eight.”' },
      { kkachi: true, text: '“Yes. But that\'s the height they always give.”' },
    ],
  },
  {
    // source: none. **It waits for M3** (stage E): until then the predicate is
    // false, and this line doesn't exist for anyone.
    id: 'a1-itaewon',
    when: (game) => game.missions.isDone('m3') && distretto(game, 'itaewon'),
    lines: [
      { kkachi: true, text: '“Tuesdays and Fridays. Twelve years. Multiply it out and you get a sum that won\'t fit in an envelope.”' },
      { who: 'Jae-min', text: '“And where does it end up?”' },
      { kkachi: true, text: '“In the appraisals. Somebody pays for them, and that somebody is you.”' },
    ],
  },

  // === Act II calls tied to M5 and M6 ==========================================
  //
  // Of Act II's eight, **three** are here because the script ties them to a specific
  // moment of these two missions; the other five (countryside, first flight, metro, the
  // midnight without stars, the 장례식장) belong to the second half of stage F. Like the
  // others, each is copied from something someone else says. The order is the
  // priority: the 1992 line, which lasts a quarter of an hour, above the geographic one, and this
  // above the one that depends on clothing.
  {
    // source: none. The script gives it as “—”: it's the line in which Kkachi, asked
    // about a word they've just read in a binder, answers with the same one twice.
    // It applies **after reading the 1992 page** (M6, `kkachi.mark('riga1992')`) and lasts
    // a quarter of an hour of game time: beyond that, the question has nothing left to lean on.
    id: 'a2-riga',
    when: (game, k) => k.since('riga1992', game) < 900,
    lines: [
      { who: 'Jae-min', text: '“What\'s an acquisition?”' },
      { kkachi: true, text: '“A line on a balance sheet.”' },
      { who: 'Jae-min', text: '“And a child?”' },
      { kkachi: true, text: '“A line on a balance sheet.”' },
    ],
  },
  {
    // source: Kkachi, M6 (panel 8: “I know what was said out loud”) —
    // **brought forward**: the player hears it passing in front of Pyo, and the M6 line that
    // explains it comes later. It waits for M5, because “another name” is what Pyo
    // said and corrected.
    id: 'a2-pyo',
    when: (game) => game.missions.isDone('m5') && davantiAlCortile(game, 'hwangso'),
    lines: [
      { kkachi: true, text: '“Old Pyo called you by another name.”' },
      { who: 'Jae-min', text: '“How do you know?”' },
      { kkachi: true, text: '“Because he said it out loud.”' },
    ],
  },
  {
    // source: Ha-eun, M3 (“Nice jacket. It's too big for you.”). It waits for M3 for the same
    // reason `a1-itaewon` waits for its own: the copy doesn't exist before the original.
    // The predicate is the **clothing being worn**, not the purchase: `HERO_OUTFITS` has five jackets
    // and the one that counts is `suit`.
    id: 'a2-completo',
    when: (game) => game.missions.isDone('m3') && HERO_OUTFITS[game.player.outfit]?.id === 'suit',
    lines: [
      { kkachi: true, text: '“It doesn\'t suit you.”' },
      { who: 'Jae-min', text: '“It\'s my size.”' },
      { kkachi: true, text: '“I didn\'t say it\'s too small. I said it doesn\'t suit you.”' },
    ],
  },

  // === Act II's other five (T8, §5.42) =========================================
  //
  // With these the eight are complete: 9, 10, 13, 15 and 16. Three wait for
  // the original (M7 and the opening script), two have none and speak when the world
  // says so. The order is the priority, and the rarest sit on top.
  {
    // source: **Byeon, M7** (the cell, from the side of his anger: “Here you demolish without a
    // crane…”). The script gives it to Ryu in M6, but Ryu doesn't say it in any of his lines: the
    // line was put where a site manager refuses to talk, because rule 3 wants
    // the original **to exist**, not to be where the script had imagined it.
    id: 'a2-campagna',
    when: (game) => game.missions.isDone('m7') && inCampagna(game),
    lines: [
      { kkachi: true, text: '“Here you demolish without a crane. You just stop repairing the streets and wait six years.”' },
    ],
  },
  {
    // source: none. **The answer is empty**: it's the first time Kkachi has none, and you
    // can hear it because they repeat it with the same words — “the ones looking down from up there” is the
    // question written backwards. In Act II, and not before: whoever flies with the story still
    // stuck in the first act hears it anyway, because you can fly from the first minute.
    id: 'a2-volo',
    when: (game) => game.missions.isDone('r1') && !!game.player.vehicle && airborne(game.player.vehicle),
    lines: [
      { kkachi: true, text: '“From up there you can\'t see who owes what to whom. That\'s why they like looking down from up there.”' },
      { who: 'Jae-min', text: '“Who\'s they?”' },
      { kkachi: true, text: '“…The ones looking down from up there.”' },
    ],
  },
  {
    // source: Kkachi, M7 (“There's no car running in there. I stay where there's a radio
    // on”). **It says the same thing from the other side**: down below there'll be nobody to
    // hear it. It's heard approaching a stairway, **before** going down (on foot they don't speak),
    // and the second half — seven seconds later, on the platform, **no answer** — isn't a
    // radio line but a toast from Jae-min (`attachKkachi`, `metroDwell`).
    id: 'a2-metro',
    when: (game) => game.missions.isDone('m7') && !(game.stats.metro > 0) && vicinoAllaMetro(game),
    lines: [
      { kkachi: true, text: '“I can\'t hear you down there. It\'s the only place in the city where you\'re alone.”' },
    ],
  },
  {
    // source: Jo, M2 — **silence as an answer**: in M2 Jo just doesn't answer the question,
    // and here Kkachi closes with the same absence. The predicate is the only stateful one in the
    // table: ten minutes of game time between midnight and five, driving and **without stars** —
    // when there's one `Kkachi` keeps quiet (rule 4) and the count is lost by itself.
    id: 'a2-mezzanotte',
    when: (game) => {
      const h = game.dayCycle.hour;
      const ora = game.time;
      if (calmo.da === null || ora - calmo.ultimo > BUCO || h >= 5) calmo.da = h < 5 ? ora : null;
      calmo.ultimo = ora;
      return game.missions.isDone('m2') && h < 5 && calmo.da !== null && ora - calmo.da >= DIECI_MINUTI;
    },
    lines: [
      { kkachi: true, text: '“Nobody is looking for you now. Enjoy it, it won\'t last and it won\'t come back.”' },
      { who: 'Jae-min', text: '…' },
      { kkachi: true, text: '“Well done.”' },
    ],
  },
  {
    // source: the narrator, panel 12 of the cutscene (“Condolence envelopes. Three of them. The
    // thickest is from 한성개발”). The script gives it to Chun-sik in R1, who never mentions those envelopes:
    // the real original is that panel, and it says the same thing. The Hongdae 장례식장 is the
    // district hospital's hall — the game has no building with that name, and Korean
    // funerals are held there.
    id: 'a2-funerale',
    when: (game) => {
      if (!game.missions.isDone('r1')) return false;
      const f = funerale(game);
      const pl = game.player;
      return !!f && !!pl.vehicle && !pl.onFoot && dist(pl.x, pl.y, f.x, f.y) < 260;
    },
    lines: [
      { kkachi: true, text: '“White envelopes get counted the next day. Whoever put in the most usually has the most to be forgiven for.”' },
    ],
  },

  // --- Act III ----------------------------------------------------------------------
  {
    // source: Ko Eun-bi, M10 (“Four hundred kilometres and nothing changes…”). **It waits for M10**, because
    // it's copied after hearing it: so it's the return to Seoul, or another trip later. “Alone”
    // isn't an extra check — with a passenger on board 까치 is already silent.
    id: 'a3-gyeongbu',
    when: (game) => game.missions.isDone('m10') && sullaGyeongbu(game),
    lines: [
      { kkachi: true, text: '“Four hundred kilometres and nothing changes. It\'s all the same country, and that\'s the problem: there\'s nowhere they don\'t reach.”' },
    ],
  },
  {
    // source: Chun-sik, all of Act I (“your father says”). **It waits for M9**: Jae-min says “used to say”
    // because the confession taught him to, and Kkachi corrects themself the other way round. The first time in
    // Busan is inside M9, with Chun-sik on board and the radio silent: so it applies the first time alone.
    id: 'a3-busan',
    when: (game) => {
      const pl = game.player;
      return game.missions.isDone('m9') && !!pl.vehicle && !pl.onFoot
        && game.areaAt(pl.x, pl.y)?.id === 'busan';
    },
    lines: [
      { kkachi: true, text: '“They talk differently here. Your father used to say that in Busan people lie louder but less often.”' },
      { who: 'Jae-min', text: '“Used to say.”' },
      { kkachi: true, text: '“Says.”' },
    ],
  },
];

/** On the Gyeongbu, outside the three cities: the same band in which M9 puts the fog. */
function sullaGyeongbu(game) {
  const ex = game.city.expressway;
  const pl = game.player;
  const v = pl.vehicle;
  if (!ex || !v || pl.onFoot || airborne(v) || game.areaAt(pl.x, pl.y)) return false;
  return Math.abs(pl.y - (ex.yAt ? ex.yAt(pl.x) : ex.y)) < 400 && pl.x > ex.exit.x - 400;
}

// --- the service lines -------------------------------------------------------------
//
// First the four that don't depend on getting into a car (`boarding`
// absent): they're the rarest and the most informative, and placed at the bottom nobody
// would ever hear them — at any time of day one of the twelve getting-in lines
// is true, and it would always win.
//
// Then the script's twelve, **and not in the order they're written there**: that
// table is a list, this one is a priority. The situational ones sit above the
// weather ones and the weather ones above the clock, because the clock is always
// true and the others almost never.

export const SERVIZIO = [
  {
    id: 'cella',
    when: (game, k) => k.since('cella', game) < 600,
    rest: 3600,
    line: 'Six hours. They took your weapons and a fifth of your cash. The neighbourhood knew before you did.',
  },
  {
    // The debt the yards had left open (§5.31): a war takes
    // a territory from you and you find out coming back. Now they tell you, and only
    // if you weren't there — what happened before your eyes you've already seen.
    id: 'cortile',
    when: (game, k) => k.since('cortile', game) < 900,
    rest: 600,
    line: (game, k) => {
      const p = k.value('cortile');
      return p ? `${p.place}: they've repainted the wall. The tag belongs to the ${p.hangul} now.` : null;
    },
  },
  {
    // §5.14: the radio is the only thing that talks to the network. Kkachi's lines
    // don't, but the pretext is handy and the script says to use it.
    id: 'rete',
    when: (game) => game.radio.discovered && !game.radio.stations.some((s) => !s.kkachi),
    rest: 1800,
    line: 'The city is silent tonight. Come back tomorrow.',
  },
  {
    id: 'fermo',
    when: (game, k) => k.idleT > 120,
    rest: 240,
    line: 'If you\'ve fallen asleep, that\'s fine. If you\'re thinking, tell me and I\'ll keep quiet.',
  },

  {
    id: 's10-rubata',
    boarding: true,
    when: (game, k) => k.since('furto', game) < 30,
    line: 'The owner is already on the phone. He needs nine minutes to be believed.',
  },
  {
    id: 's9-malandata',
    boarding: true,
    when: (game) => {
      const v = game.player.vehicle;
      return !!v && (v.flatTires || v.hp < v.maxHp * 0.5);
    },
    line: 'This car is making a noise it wasn\'t making two days ago. It\'s not a problem until you stop.',
  },
  {
    id: 's8-volante',
    boarding: true,
    when: (game) => volanteFerma(game),
    line: 'There\'s a squad car parked two streets over. Has been for twenty minutes.',
  },
  {
    id: 's12-distretto',
    boarding: true,
    when: (game, k) => k.since('distrettoNuovo', game) < 90,
    line: 'You\'ve never been here. It shows in the way you look at the house numbers.',
  },
  {
    id: 's11-contanti',
    boarding: true,
    when: (game) => game.player.money < PIENO,
    line: 'You have less in your pocket than a full tank costs. That\'s not a judgement, it\'s information.',
  },
  {
    id: 's7-temporale',
    boarding: true,
    when: (game) => game.dayCycle.rain > 0.85,
    line: 'In this weather the squad cars wait under the overpasses. You know where they are, they know where you are.',
  },
  {
    id: 's6-pioggia',
    boarding: true,
    when: (game) => game.dayCycle.rain > 0.2,
    line: 'It\'s been raining for three hours. Brake earlier.',
  },
  {
    id: 's1-mattina',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 5 && game.dayCycle.hour < 8,
    line: (game) => `${oraDetta(game.dayCycle)}. Traffic is coming in from the south: at this hour, whoever drives into Seoul is coming to work.`,
  },
  {
    id: 's2-punta',
    boarding: true,
    when: (game) => {
      const h = game.dayCycle.hour;
      return (h >= 8 && h < 9.5) || (h >= 18 && h < 19.5);
    },
    line: 'Right now nobody drives, they queue. Take the alleys and you\'ll get there faster and still go wrong.',
  },
  {
    id: 's5-notte',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 2 && game.dayCycle.hour < 5,
    line: 'Three cars on the whole street, and two are parked.',
  },
  {
    id: 's4-insegne',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 18.5 && game.dayCycle.hour < 24,
    line: 'The signs come on in waves: first the 편의점, then the 술집, and last whoever is behind on the electricity bill.',
  },
  {
    id: 's3-pomeriggio',
    boarding: true,
    when: (game) => {
      const h = game.dayCycle.hour;
      return h >= 12 && h < 18 && game.dayCycle.rain < 0.05 && game.dayCycle.weather.cloud < 0.3;
    },
    line: 'Nice day. You can see the whole neighbourhood, and the whole neighbourhood can see you.',
  },
];

/**
 * The world facts the predicates read. They all pass through the bus (§5.27), and
 * this is the only place where Kkachi's table touches the rest of the game:
 * no system knows there's a radio watching it.
 */
export function attachKkachi(game) {
  const k = game.kkachi;
  k.register(CHIAMATE);
  k.registerService(SERVIZIO);
  // From the ferry out until R4 brings it back, the 91.45 is static only (M11).
  k.quiet = (g) => g.missions.flag('imbarco') && !g.missions.isDone('r4');

  game.on('respawn', () => k.mark('ospedale', game));
  game.on('busted', () => k.mark('cella', game));
  game.on('enterVehicle', (v, witness) => {
    if (!v.occupiedTheft) return;
    k.mark('furto', game);
    if (witness) k.mark('furtoVisto', game);
  });
  game.on('shopBuy', (item, floor) => {
    if (floor?.biz?.id === 'guns') k.mark('armeria', game);
  });
  game.on('districtChange', (d, isNew) => {
    if (isNew) k.mark('distrettoNuovo', game);
  });
  // **The second half of call 13**: seven seconds on the platform, and no answer. It isn't a
  // radio line — underground there's no radio, and that's the whole point — but a question into the void. It's
  // said only once, and marked among the calls (it doesn't count towards the ending: `heard` doesn't change).
  game.on('metroDwell', () => {
    if (!k.done.has('a2-metro') || k.done.has('a2-metro-vuoto')) return;
    k.done.add('a2-metro-vuoto');
    game.hud.toast('Jae-min: “…Kkachi?” — no answer', 4.6);
  });
  calmo = { da: null, ultimo: 0 };
  _funerale = undefined;
  game.on('turfClaimed', (t, gangId, how, wasMine) => {
    if (!wasMine || gangId === PLAYER_GANG) return;
    // Only what they didn't see: the sign on the ground already tells whoever was there.
    if (dist(t.cx, t.cy, game.player.x, game.player.y) < LONTANO) return;
    k.mark('cortile', game, { place: t.place, hangul: t.hangul });
  });
}
