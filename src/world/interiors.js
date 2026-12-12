// Building interiors: the business catalogue and floor-plan generation.
//
// Three choices support everything else.
//
// **Interiors aren't to scale.** A Hongdae shop is 70 px wide in plan:
// you couldn't turn round inside, the player is 18 wide. The floor plan is born from the footprint
// multiplied by 1.7 and then capped at a playable size. It's the same lie
// every game with interiors tells, and you only notice it if you go looking for it.
//
// **Local coordinates.** Each floor lives in a space of its own, from (0,0) to (w,h). Outside
// the door there's nothing: when the player is inside, the city doesn't run. So
// the floor's solids sit in a `SpatialGrid` identical to the city's, and
// collisions, rays and lines of fire work without knowing where they are.
//
// **A tall building is a stack of businesses.** In Seoul the sign isn't one: it's a
// column, one per floor — 편의점 on the ground floor, 피시방 on the second, 노래방 on the third.
// The number of floors comes from the volume's height, and the column of signs read
// from the street really says what's inside (see `placeShops` in citygen).
import { Rng } from '../core/rng.js';
import { SpatialGrid } from '../core/spatial.js';
import { clamp, rectsOverlap } from '../core/math.js';

export const WALL = 12;      // thickness of the perimeter walls
const DOOR_W = 54;           // entrance gap on the ground floor
export const BACK_W = 44;    // service gap at the back, always on the ground floor
const STAIR_W = 58;
const STAIR_H = 78;

/**
 * Business catalogue. `where` says which floor it can be on: 'ground' wants the
 * street (nobody finds a gun shop on the fourth floor), 'upper' is what in
 * Seoul is upstairs precisely because the rent is lower.
 * `shop` is the price-list entry in `entities/shops.js`; without it, it's just a place to
 * explore — but almost all of them have a till to empty.
 *
 * `open: [opens, closes]` is the opening time in game hours. If closing is **lower**
 * than opening the band crosses midnight: `[17, 4]` opens at five in the
 * afternoon and runs until four. `[0, 24]` never closes — and those are three cases
 * chosen, not a shortcut: the 편의점 in Seoul really is open twenty-four hours,
 * the 병원 is also the respawn point after death (closing it closes the
 * game) and the 주택 is someone's home, not a business with a shutter.
 *
 * `radio: true` = there's a radio on in here (§5.14): the 편의점, the
 * diner, the bar, the billiard hall. Not the office and not the 노래방, which already has its
 * own music, and not the 병원.
 */
export const BUSINESSES = {
  guns: {
    id: 'guns', hangul: '총포상', label: 'gun shop', where: 'ground', layout: 'counter',
    shop: 'guns', keeper: 'gangster', crowd: 0, blip: '#ff6b5a', open: [10, 20],
    pal: { floor: '#39332b', wall: '#4b4238', trim: '#6d5a42', accent: '#ffd23f' },
  },
  pawn: {
    id: 'pawn', hangul: '전당포', label: 'pawnshop', where: 'ground', layout: 'counter',
    shop: 'pawn', keeper: 'civil', crowd: 1, blip: '#c9a24a', open: [10, 21],
    pal: { floor: '#3b352f', wall: '#4e453a', trim: '#7a6440', accent: '#c9a24a' },
  },
  clothes: {
    id: 'clothes', hangul: '옷가게', label: 'clothes shop', where: 'ground', layout: 'counter',
    shop: 'clothes', keeper: 'student', crowd: 2, blip: '#b48cff', open: [11, 22], radio: true,
    pal: { floor: '#46414a', wall: '#5a5360', trim: '#8f7fa0', accent: '#b48cff' },
  },
  conv: {
    id: 'conv', hangul: '편의점', label: 'convenience store', where: 'ground', layout: 'market',
    shop: 'conv', keeper: 'student', crowd: 2, blip: '#4ad98a', open: [0, 24], radio: true,
    pal: { floor: '#4a4a4e', wall: '#5c5c62', trim: '#7f8189', accent: '#4ad98a' },
  },
  pharma: {
    id: 'pharma', hangul: '약국', label: 'pharmacy', where: 'ground', layout: 'market',
    shop: 'pharma', keeper: 'office', crowd: 1, blip: '#e8595e', open: [9, 20], radio: true,
    pal: { floor: '#4e5054', wall: '#62656b', trim: '#8b9099', accent: '#e8595e' },
  },
  bunsik: {
    id: 'bunsik', hangul: '분식', label: 'snack bar', where: 'any', layout: 'eatery',
    // It opens early, and it isn't pedantry: the game starts at 8:24 and the 분식 is
    // the only place to eat, that is the only affordable way to heal.
    shop: 'food', keeper: 'civil', crowd: 3, open: [8, 22], radio: true,
    pal: { floor: '#4b3f36', wall: '#5d4c3e', trim: '#8a6a4a', accent: '#ffa229' },
  },
  bar: {
    id: 'bar', hangul: '술집', label: 'bar', where: 'any', layout: 'eatery',
    shop: 'food', keeper: 'gangster', crowd: 4, open: [17, 4], radio: true,
    pal: { floor: '#33292c', wall: '#43353a', trim: '#6b4a52', accent: '#ff5fa2' },
  },
  // Three seaside venues (§5.41): they don't exist in Seoul's mixes, so the capital
  // doesn't change by a byte. Same layout as the diner, another sign.
  hoe: {
    id: 'hoe', hangul: '횟집', label: 'raw fish restaurant', where: 'any', layout: 'eatery',
    shop: 'food', keeper: 'civil', crowd: 3, open: [11, 23], radio: true,
    pal: { floor: '#34464a', wall: '#46606a', trim: '#6f9aa4', accent: '#49d7e0' },
  },
  heuk: {
    id: 'heuk', hangul: '흑돼지', label: 'black pork grill', where: 'any', layout: 'eatery',
    shop: 'food', keeper: 'civil', crowd: 4, open: [12, 2], radio: true,
    pal: { floor: '#3a2f2a', wall: '#4d3c33', trim: '#7a5a42', accent: '#ff8a3d' },
  },
  gukbap: {
    id: 'gukbap', hangul: '돼지국밥', label: 'pork soup', where: 'any', layout: 'eatery',
    shop: 'food', keeper: 'civil', crowd: 4, open: [6, 23], radio: true,
    pal: { floor: '#4a3c34', wall: '#6a5042', trim: '#a07858', accent: '#ffb347' },
  },
  cafe: {
    id: 'cafe', hangul: '카페', label: 'café', where: 'any', layout: 'eatery',
    shop: 'food', keeper: 'student', crowd: 3, open: [8, 22], radio: true,
    pal: { floor: '#4a4238', wall: '#6a5e4e', trim: '#a08a68', accent: '#f3c98b' },
  },
  pcbang: {
    id: 'pcbang', hangul: '피시방', label: 'internet café', where: 'upper', layout: 'desks',
    keeper: 'student', crowd: 5, open: [14, 4],
    pal: { floor: '#2b2f38', wall: '#373d48', trim: '#4c5566', accent: '#38d6ff' },
  },
  office: {
    id: 'office', hangul: '사무실', label: 'office', where: 'upper', layout: 'desks',
    keeper: 'office', crowd: 3, open: [9, 19],
    pal: { floor: '#4c4e52', wall: '#5e6167', trim: '#7c818a', accent: '#8fb6e8' },
  },
  noraebang: {
    id: 'noraebang', hangul: '노래방', label: 'karaoke', where: 'upper', layout: 'rooms',
    keeper: 'civil', crowd: 3, open: [16, 5],
    pal: { floor: '#2e2733', wall: '#3d3244', trim: '#5d4a6b', accent: '#ff5fa2' },
  },
  home: {
    id: 'home', hangul: '주택', label: 'apartments', where: 'upper', layout: 'rooms',
    crowd: 2, open: [0, 24],
    pal: { floor: '#4a4238', wall: '#5a5044', trim: '#7d6d55', accent: '#ffcf4a' },
  },
  billiards: {
    id: 'billiards', hangul: '당구장', label: 'pool hall', where: 'upper', layout: 'hall',
    keeper: 'gangster', crowd: 4, open: [15, 3], radio: true,
    pal: { floor: '#39413c', wall: '#47514a', trim: '#5e6b62', accent: '#41e0a3' },
  },
  clinic: {
    id: 'clinic', hangul: '병원', label: 'hospital', where: 'ground', layout: 'hall',
    shop: 'clinic', keeper: 'office', crowd: 2, blip: '#eef2f8', open: [0, 24],
    pal: { floor: '#5a5f66', wall: '#6c727a', trim: '#8f959e', accent: '#e8595e' },
  },

  // **The story's two rooms** (§5.42). `where: 'story'` is in no row of
  // `DISTRICT_MIX`, so generation never picks them and the rng doesn't shift: they exist
  // only because a mission asks for them (`story/m7.js`, `story/m8.js`) and puts them behind a
  // door with `shops.stage` or with an invented shopfront.
  jail: {
    id: 'jail', hangul: '유치장', label: 'holding cell', where: 'story', layout: 'cells',
    keeper: 'cop', crowd: 0, open: [0, 24],
    pal: { floor: '#3a3d42', wall: '#4b4f56', trim: '#6c727c', accent: '#8fa6c2' },
  },
  yard: {
    id: 'yard', hangul: '막다른 골목', label: 'blind yard', where: 'story', layout: 'yard',
    crowd: 0, open: [0, 24],
    pal: { floor: '#3b3a37', wall: '#55514b', trim: '#77716a', accent: '#e8595e' },
  },
  // **The terminal waiting room** (§5.43, “The orange chairs”). No staff and no
  // customers: whoever is there is put there by the story, and at night there's nobody. Always open, like the pier.
  waiting: {
    id: 'waiting', hangul: '대합실', label: 'waiting room', where: 'story', layout: 'waiting',
    crowd: 0, open: [0, 24],
    pal: { floor: '#5d646e', wall: '#464d58', trim: '#808a99', accent: '#f08a2a' },
  },
};

/** Is a type of business open at that hour? Band closed on the left, open on the right. */
export function bizOpenAt(bizId, hour) {
  const b = BUSINESSES[bizId];
  if (!b || !b.open) return true;
  const [a, z] = b.open;
  const h = ((hour % 24) + 24) % 24;
  return z > a ? h >= a && h < z : h >= a || h < z;
}

/**
 * How many passers-by are inside, hour by hour, as a fraction of `biz.crowd`.
 * It's a table like the light keys (`daycycle.KEYS`) and for the same
 * reason: a 술집 doesn't fill up following a sine wave, it fills up at eleven.
 * Bands that cross midnight are written like opening times (`[23, 2]`).
 *
 * Outside opening hours it isn't needed: a closed venue is empty anyway.
 */
const RUSH = {
  bar:       [[17, 20, 0.4], [20, 23, 1], [23, 2, 1.2], [2, 4, 0.35]],
  bunsik:    [[8, 11, 0.4], [11, 14, 1.2], [14, 17, 0.5], [17, 21, 1], [21, 22, 0.5]],
  gukbap:    [[6, 9, 0.8], [9, 11, 0.4], [11, 14, 1.2], [14, 17, 0.4], [17, 23, 1]],
  hoe:       [[11, 14, 1], [14, 17, 0.5], [17, 22, 1.2], [22, 23, 0.6]],
  heuk:      [[12, 14, 0.8], [14, 17, 0.4], [17, 23, 1.2], [23, 2, 0.8]],
  cafe:      [[8, 11, 0.8], [11, 17, 1.2], [17, 20, 0.8], [20, 22, 0.4]],
  conv:      [[0, 5, 0.25], [5, 8, 0.5], [8, 12, 0.8], [12, 14, 1.1], [14, 18, 0.8], [18, 23, 1.1], [23, 24, 0.5]],
  pharma:    [[9, 12, 0.9], [12, 14, 0.6], [14, 20, 1]],
  guns:      [[10, 14, 0.7], [14, 20, 0.9]],
  pawn:      [[10, 14, 0.9], [14, 21, 0.7]],
  clothes:   [[11, 15, 0.8], [15, 20, 1.1], [20, 22, 0.6]],
  office:    [[9, 12, 1.1], [12, 14, 0.5], [14, 18, 1], [18, 19, 0.15]],
  pcbang:    [[14, 18, 0.6], [18, 23, 1.1], [23, 3, 1.2], [3, 4, 0.4]],
  noraebang: [[16, 20, 0.4], [20, 24, 1.1], [0, 3, 1.2], [3, 5, 0.4]],
  billiards: [[15, 19, 0.6], [19, 24, 1.1], [0, 3, 0.7]],
  // A 주택 is full when people are at home, that is when everything else is closed.
  home:      [[0, 7, 1.2], [7, 9, 0.8], [9, 18, 0.2], [18, 22, 1], [22, 24, 1.2]],
  clinic:    [[0, 8, 0.4], [8, 12, 1.2], [12, 18, 1], [18, 24, 0.6]],
};

export function rushAt(bizId, hour) {
  const table = RUSH[bizId];
  if (!table) return 0.8;
  const h = ((hour % 24) + 24) % 24;
  for (const [a, z, f] of table) {
    if (z > a ? h >= a && h < z : h >= a || h < z) return f;
  }
  return 0.4;
}

/** How many customers are on this floor at this hour. */
export function crowdAt(biz, hour) {
  return Math.round((biz.crowd || 0) * rushAt(biz.id, hour));
}

/** Always open: `[0, 24]`, the only band that makes no sense to write on a sign. */
export function bizAlwaysOpen(bizId) {
  const b = BUSINESSES[bizId];
  return !b || !b.open || (b.open[0] === 0 && b.open[1] === 24);
}

/** Time as on a sign: `9.5` → `09:30`. */
export function clockLabel(h) {
  const t = ((h % 24) + 24) % 24;
  const hh = Math.floor(t);
  return `${String(hh).padStart(2, '0')}:${String(Math.round((t - hh) * 60)).padStart(2, '0')}`;
}

/**
 * What opens, and where. Repetitions are the weights: in Itaewon people drink, in Gangnam
 * they work, at the docks there's nothing that isn't useful to someone who asks no questions.
 * The ground floor wants the street; the upper floors are the ones that cost less in Seoul.
 */
export const DISTRICT_MIX = {
  hongdae: {
    ground: ['conv', 'conv', 'bunsik', 'bunsik', 'bar', 'clothes', 'pawn', 'pharma', 'guns'],
    upper: ['pcbang', 'pcbang', 'noraebang', 'noraebang', 'billiards', 'home', 'bar', 'bunsik'],
  },
  myeongdong: {
    ground: ['conv', 'conv', 'clothes', 'clothes', 'pharma', 'bunsik', 'bar', 'pawn'],
    upper: ['pcbang', 'noraebang', 'office', 'home', 'billiards', 'bunsik'],
  },
  itaewon: {
    ground: ['bar', 'bar', 'bunsik', 'pawn', 'pawn', 'guns', 'conv', 'clothes'],
    upper: ['bar', 'noraebang', 'noraebang', 'home', 'billiards', 'office'],
  },
  gangnam: {
    ground: ['conv', 'pharma', 'clothes', 'bunsik', 'bar', 'pawn'],
    upper: ['office', 'office', 'office', 'pcbang', 'noraebang', 'home'],
  },
  docks: {
    ground: ['pawn', 'guns', 'bar', 'conv', 'bunsik'],
    upper: ['home', 'office', 'billiards'],
  },
  gimpo: {
    ground: ['conv', 'bunsik', 'bar', 'pharma', 'pawn'],
    upper: ['office', 'home', 'pcbang'],
  },
  gyeonggi: {
    ground: ['conv', 'bunsik', 'pawn', 'guns', 'bar'],
    upper: ['home', 'home', 'billiards'],
  },
};

// ---------------------------------------------------------------------------
// GENERATION
// ---------------------------------------------------------------------------

/**
 * A building's complete interior: one floor plan per floor, from the ground up.
 * `back` says whether the ground floor has the service exit: it's decided by whoever knows the
 * world outside (`shops.backDoorSpot`), because behind a building attached to the
 * next one there's nowhere to come out.
 */
export function buildInterior(shop, back = false) {
  const rng = new Rng(shop.seed);
  const w = clamp(Math.round(shop.w * 1.8), 300, 470);
  const h = clamp(Math.round(shop.h * 1.8), 260, 390);
  const floors = shop.biz.map((id, i) => buildFloor(rng, BUSINESSES[id], i, shop.biz.length, w, h, back));
  return { shop, floors, cur: 0, name: shop.name };
}

function buildFloor(rng, biz, idx, total, w, h, back) {
  const f = {
    idx, biz, w, h,
    // `npcs` is the roster (who works here, always the same people), `guests` are the
    // spots where a customer *can* be: how many are actually taken is
    // decided by the hour, on every visit (see `crowdAt` and `shops.refreshCrowd`).
    walls: [], furni: [], npcs: [], guests: [],
    stairUp: null, stairDown: null,
    entry: null, till: null, robbed: false,
    grid: null,
  };

  // Walls: closed perimeter, with the door gap only on the ground floor.
  const gap = idx === 0 ? { a: w / 2 - DOOR_W / 2, b: w / 2 + DOOR_W / 2 } : null;
  // Service door at the back, it too only on the ground floor: it's the counterweight
  // to the siege of the main door — without a second exit a shop is a
  // trap, with the back door it's a choice. It sits at the **end** of the back
  // wall and not in the middle: that's the furniture wall (fridges, racks,
  // kitchen), and a gap in the centre would break it into two stretches too short for
  // anything to fit. `band` is shortened accordingly, and the floor plans respect it
  // by themselves because they use only that.
  f.back = back && idx === 0 ? { x: WALL + 14, w: BACK_W } : null;
  if (f.back) {
    f.walls.push({ x: 0, y: 0, w: f.back.x, h: WALL });
    f.walls.push({ x: f.back.x + f.back.w, y: 0, w: w - f.back.x - f.back.w, h: WALL });
  } else {
    f.walls.push({ x: 0, y: 0, w, h: WALL });               // back (rear)
  }
  f.walls.push({ x: 0, y: 0, w: WALL, h });                 // left
  f.walls.push({ x: w - WALL, y: 0, w: WALL, h });           // right
  if (gap) {
    f.walls.push({ x: 0, y: h - WALL, w: gap.a, h: WALL });
    f.walls.push({ x: gap.b, y: h - WALL, w: w - gap.b, h: WALL });
  } else {
    f.walls.push({ x: 0, y: h - WALL, w, h: WALL });
  }

  // The two stairwells are always in the same corners: they're learnt in two visits,
  // and it's the only thing that must stay the same across very different businesses.
  if (idx < total - 1) f.stairUp = { x: w - WALL - STAIR_W, y: WALL, w: STAIR_W, h: STAIR_H, dir: 1 };
  if (idx > 0) f.stairDown = { x: WALL, y: WALL, w: STAIR_W, h: STAIR_H, dir: -1 };

  // Where you find yourself on entering: at the door on the ground floor, on the landing above.
  f.entry = idx === 0
    ? { x: w / 2, y: h - WALL - 28, angle: -Math.PI / 2 }
    : { x: WALL + STAIR_W / 2, y: WALL + STAIR_H + 22, angle: Math.PI / 2 };

  // Where you exit at the back, seen from inside.
  f.backExit = f.back ? { x: f.back.x + f.back.w / 2, y: WALL + 26, angle: -Math.PI / 2 } : null;

  // Areas to keep clear: stairs, landings and the corridors of the two doors.
  const keep = [];
  if (f.stairUp) keep.push(pad(f.stairUp, 16));
  if (f.stairDown) keep.push(pad(f.stairDown, 16));
  if (idx === 0) keep.push({ x: w / 2 - 36, y: h - WALL - 76, w: 72, h: 76 });
  else keep.push({ x: WALL, y: WALL, w: STAIR_W + 26, h: STAIR_H + 46 });
  if (f.back) keep.push({ x: f.back.x - 10, y: WALL, w: f.back.w + 20, h: 62 });
  f.keep = keep;

  const area = { x: WALL + 6, y: WALL + 6, w: w - WALL * 2 - 12, h: h - WALL * 2 - 12 };
  // Two regions, and the floor plans use only these. `band` is the free strip along
  // the back wall (fridges, racks, kitchen), `body` is the rest of the
  // room. Without them, on the upper floors the two stairwells eat the whole back wall and
  // the businesses upstairs remain empty rooms: it happened, and it showed.
  f.band = backBand(f, area);
  f.body = f.stairDown
    ? { x: area.x, y: WALL + STAIR_H + 12, w: area.w, h: area.y + area.h - WALL - STAIR_H - 12 }
    : area;
  LAYOUTS[biz.layout](rng, f, area, biz);

  // Solids index: same structure as the city, so `player.resolveCollisions`
  // and `weapons.rayCast` don't even know they're inside a building.
  f.grid = new SpatialGrid(w, h, 56);
  for (const s of f.walls) f.grid.insertRect(s);
  for (const o of f.furni) if (o.solid) f.grid.insertRect(o);
  return f;
}

function pad(r, m) {
  return { x: r.x - m, y: r.y - m, w: r.w + m * 2, h: r.h + m * 2 };
}

/** Stretch of back wall not taken by the stairwells or the back door. */
function backBand(f, a) {
  let x0 = a.x;
  let x1 = a.x + a.w;
  if (f.stairDown) x0 = Math.max(x0, f.stairDown.x + f.stairDown.w + 16);
  if (f.back) x0 = Math.max(x0, f.back.x + f.back.w + 14);
  if (f.stairUp) x1 = Math.min(x1, f.stairUp.x - 16);
  return { x: x0, w: Math.max(0, x1 - x0) };
}

/** Adds a piece of furniture if it treads on nothing already placed nor on the reserved areas. */
function put(f, o) {
  if (o.w < 5 || o.h < 5) return null;
  if (o.x < WALL || o.y < WALL || o.x + o.w > f.w - WALL || o.y + o.h > f.h - WALL) return null;
  for (const k of f.keep) if (rectsOverlap(o, k)) return null;
  for (const q of f.furni) if (rectsOverlap(pad(o, 2), q)) return null;
  o.z = o.z ?? 22;
  o.solid = o.solid !== false;
  f.furni.push(o);
  return o;
}

function npc(f, kind, x, y, role = 'idle') {
  f.npcs.push({ kind, x, y, role });
}

/** A customer spot: it always exists, but is taken only at certain hours. */
function guest(f, kind, x, y, role = 'wander') {
  f.guests.push({ kind, x, y, role });
}

/**
 * Till: it sits *on top of* the counter, so it enters the list without going through the
 * overlap check — it's the only piece of furniture that has to tread on another.
 */
function till(f, x, y, cash) {
  f.till = { x, y, cash };
  f.furni.push({ x: x - 9, y: y - 7, w: 18, h: 14, type: 'till', z: 30, solid: false });
}

/**
 * Scatters the customers' **spots** in the space still free. A few more are prepared
 * than are needed at normal times: at rush hour a venue is fuller
 * than its `crowd`, and looking for a free spot at runtime would mean redoing
 * the sampling on every visit — these instead are always the same, and the room
 * isn't refurnished every time the door opens.
 */
function crowd(rng, f, area, biz, role = 'wander') {
  const kinds = ['civil', 'student', 'office', 'tourist'];
  const n = biz.crowd || 0;
  if (!n) return;
  for (let i = 0; i < n + 2; i++) {
    for (let a = 0; a < 12; a++) {
      const x = area.x + rng.range(20, area.w - 20);
      const y = area.y + rng.range(20, area.h - 20);
      const box = { x: x - 11, y: y - 11, w: 22, h: 22 };
      if (f.keep.some((k) => rectsOverlap(box, k))) continue;
      if (f.furni.some((q) => q.solid && rectsOverlap(box, q))) continue;
      if (f.guests.some((g) => (g.x - x) ** 2 + (g.y - y) ** 2 < 40 * 40)) continue;
      guest(f, rng.pick(kinds), x, y, role);
      break;
    }
  }
}

// --- floor plans ------------------------------------------------------------

const LAYOUTS = {
  /** Counter across, goods on the walls: gun shop, pawnshop, clothes. */
  counter(rng, f, a, biz) {
    const b = f.body;
    const cy = b.y + b.h * 0.36;
    const cw = b.w * rng.range(0.5, 0.66);
    const cx = b.x + (biz.id === 'clothes' ? b.w - cw : 0);
    put(f, { x: cx, y: cy, w: cw, h: 17, type: 'counter', z: 26 });
    till(f, cx + cw - 22, cy + 8, rng.int(3, 9) * 10000);
    npc(f, biz.keeper, cx + cw - 46, cy - 20, 'keeper');

    // Behind the counter: wall racks. On the sides: goods along the walls, which
    // is how narrow shops really are — the centre stays clear for walking.
    const rackType = biz.id === 'guns' ? 'rack' : biz.id === 'clothes' ? 'rail' : 'shelf';
    for (let x = f.band.x; x < f.band.x + f.band.w - 40; x += 62) {
      put(f, { x, y: WALL, w: Math.min(54, f.band.x + f.band.w - x), h: 15, type: rackType, z: 34 });
    }
    const lowY = cy + 40;
    const lowH = a.y + a.h - lowY - 8;
    if (lowH > 40) {
      for (const side of [0, 1]) {
        const x = side ? a.x + a.w - 17 : a.x;
        put(f, { x, y: lowY + rng.range(0, 14), w: 17, h: lowH * rng.range(0.55, 0.9), type: rackType, z: 30 });
      }
      // An island on each side of the entrance corridor, never in front of the door.
      for (const side of [-1, 1]) {
        const w = rng.range(40, 62);
        const x = side < 0 ? a.x + 26 : a.x + a.w - 26 - w;
        put(f, { x, y: lowY + lowH * 0.42, w, h: 17, type: rackType, z: 28 });
      }
    }
    put(f, { x: a.x + 2, y: cy - 30, w: 18, h: 18, type: 'plant', z: 30, solid: false });
    crowd(rng, f, a, biz);
  },

  /** Aisles and wall fridges: minimarket and pharmacy. */
  market(rng, f, a, biz) {
    const b = f.body;
    const rows = clamp(Math.floor(b.h / 48) - 1, 2, 4);
    for (let r = 0; r < rows; r++) {
      const y = b.y + 26 + r * 48;
      const w = b.w * rng.range(0.55, 0.82);
      put(f, { x: b.x + (r % 2 ? b.w - w : 0), y, w, h: 19, type: 'shelf', z: 30 });
    }
    // The wall of fridges at the back is a 편의점's signature seen from above.
    for (let x = f.band.x; x < f.band.x + f.band.w - 40; x += 50) {
      put(f, { x, y: WALL, w: Math.min(44, f.band.x + f.band.w - x), h: 18, type: 'fridge', z: 40 });
    }
    const cw = 74;
    const cx = a.x + a.w - cw;
    const cy = a.y + a.h - 46;
    put(f, { x: cx, y: cy, w: cw, h: 16, type: 'counter', z: 26 });
    till(f, cx + cw - 18, cy + 8, rng.int(2, 6) * 10000);
    npc(f, biz.keeper, cx + cw - 30, cy - 20, 'keeper');
    crowd(rng, f, a, biz);
  },

  /** Kitchen along a wall, small tables and stools: 분식 and 술집. */
  eatery(rng, f, a, biz) {
    const band = f.band;
    const kw = band.w * 0.6;
    put(f, { x: band.x, y: WALL, w: kw, h: 20, type: 'kitchen', z: 32 });
    const bx = band.x + kw + 6;
    put(f, { x: bx, y: WALL, w: band.x + band.w - bx, h: 16, type: 'counter', z: 26 });
    till(f, band.x + band.w - 14, WALL + 8, rng.int(2, 7) * 10000);
    npc(f, biz.keeper, band.x + band.w * 0.5, WALL + 32, 'keeper');

    const b = f.body;
    const cols = clamp(Math.floor(b.w / 74), 1, 4);
    const rowsN = clamp(Math.floor((b.h - 30) / 66), 1, 3);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rowsN; j++) {
        const x = b.x + 12 + i * 74;
        const y = b.y + 26 + j * 66;
        if (!put(f, { x, y, w: 44, h: 34, type: 'table', z: 22 })) continue;
        put(f, { x: x - 14, y: y + 8, w: 13, h: 13, type: 'stool', z: 16 });
        put(f, { x: x + 45, y: y + 8, w: 13, h: 13, type: 'stool', z: 16 });
      }
    }
    crowd(rng, f, a, biz);
  },

  /** Rows of workstations: 피시방 and offices. */
  desks(rng, f, a, biz) {
    const pc = biz.id === 'pcbang';
    const b = f.body;
    const rowsN = clamp(Math.floor(b.h / 62), 2, 4);
    for (let r = 0; r < rowsN; r++) {
      const y = b.y + 14 + r * 58;
      for (let x = b.x + 6; x < b.x + b.w - 46; x += 52) {
        if (!put(f, { x, y, w: 46, h: 24, type: pc ? 'pc' : 'desk', z: 24 })) continue;
        put(f, { x: x + 15, y: y + 28, w: 14, h: 14, type: 'chair', z: 16 });
      }
    }
    const cw = 66;
    put(f, { x: a.x + a.w - cw, y: a.y + a.h - 40, w: cw, h: 16, type: 'counter', z: 26 });
    till(f, a.x + a.w - 16, a.y + a.h - 32, rng.int(2, 5) * 10000);
    if (biz.keeper) npc(f, biz.keeper, a.x + a.w - 30, a.y + a.h - 62, 'keeper');
    crowd(rng, f, a, biz);
  },

  /** Corridor and small rooms: karaoke and apartments. */
  rooms(rng, f, a, biz) {
    const home = biz.id === 'home';
    // The corridor runs horizontally at mid-height: the rooms open above
    // and below, with a door each. That's how they really are.
    const b = f.body;
    const hallY = b.y + b.h * 0.5;
    const n = clamp(Math.floor(b.w / 86), 2, 4);
    const rw = (b.w - 8) / n;
    for (let i = 0; i < n; i++) {
      const rx = b.x + i * rw;
      for (const side of [-1, 1]) {
        const ry = side < 0 ? b.y : hallY + 26;
        const rh = side < 0 ? hallY - 26 - b.y : b.y + b.h - hallY - 26;
        if (rh < 44) continue;
        // Partitions: two sides and the wall towards the corridor pierced by a door.
        if (i > 0) f.walls.push({ x: rx - 3, y: ry, w: 6, h: rh });
        const dw = 26;
        const dx = rx + rw * 0.5 - dw / 2;
        const wy = side < 0 ? ry + rh - 6 : ry;
        f.walls.push({ x: rx, y: wy, w: dx - rx, h: 6 });
        f.walls.push({ x: dx + dw, y: wy, w: rx + rw - dx - dw, h: 6 });

        const inner = { x: rx + 8, y: ry + 8, w: rw - 16, h: rh - 16 };
        if (home) {
          put(f, { x: inner.x, y: inner.y, w: Math.min(46, inner.w), h: 30, type: 'bed', z: 18 });
          put(f, { x: inner.x + inner.w - 26, y: inner.y + inner.h - 18, w: 24, h: 14, type: 'tv', z: 22, solid: false });
        } else {
          put(f, { x: inner.x, y: inner.y + inner.h - 20, w: Math.min(52, inner.w), h: 18, type: 'sofa', z: 20 });
          put(f, { x: inner.x + inner.w * 0.5 - 12, y: inner.y + 4, w: 24, h: 16, type: 'tv', z: 26, solid: false });
        }
        // An occupied small room is a customer spot like the others: at three in the
        // morning a 노래방 has only one lit, at eleven all of them.
        if (rng.chance(0.8)) guest(f, rng.pick(['student', 'civil', 'office']), inner.x + inner.w * 0.5, inner.y + inner.h * 0.5, 'sit');
      }
    }
    if (!home) {
      put(f, { x: b.x + b.w - 70, y: hallY - 8, w: 62, h: 16, type: 'counter', z: 26 });
      till(f, b.x + b.w - 18, hallY, rng.int(3, 8) * 10000);
      npc(f, biz.keeper || 'civil', b.x + b.w - 34, hallY + 26, 'keeper');
    }
  },

  /** Open room with large objects: billiards and hospital ward. */
  hall(rng, f, a, biz) {
    const med = biz.id === 'clinic';
    const ow = med ? 34 : 62;
    const oh = med ? 52 : 36;
    // Tight step: on the upper floors the room body is ~140 px tall, and with a
    // wide step only one row fits — a billiard hall with two tables.
    const gapX = med ? 24 : 20;
    const gapY = med ? 30 : 22;
    const b = f.body;
    const cols = clamp(Math.floor(b.w / (ow + gapX)), 1, 4);
    const rowsN = clamp(Math.floor(b.h / (oh + gapY)), 1, 3);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rowsN; j++) {
        const x = b.x + 12 + i * (ow + gapX);
        const y = b.y + 8 + j * (oh + gapY);
        put(f, { x, y, w: ow, h: oh, type: med ? 'bed' : 'pool', z: med ? 18 : 24 });
        if (med) put(f, { x: x + ow + 4, y: y + 6, w: 14, h: 14, type: 'stool', z: 16 });
      }
    }
    // Cues and chairs on the wall: they fill the back strip, which would otherwise stay empty here.
    for (let x = f.band.x; x < f.band.x + f.band.w - 30; x += 44) {
      put(f, { x, y: WALL, w: 36, h: 14, type: med ? 'shelf' : 'rack', z: 30 });
    }
    const cw = 78;
    put(f, { x: a.x + a.w - cw - 4, y: a.y + a.h - 36, w: cw, h: 16, type: 'counter', z: 26 });
    till(f, a.x + a.w - 22, a.y + a.h - 28, rng.int(3, 9) * 10000);
    npc(f, biz.keeper || 'civil', a.x + a.w - 40, a.y + a.h - 58, 'keeper');
    crowd(rng, f, a, biz);
  },

  /**
   * M7's holding cell: two cells side by side above, a corridor below with the
   * guard's desk. The bars are solid — **you can't get out of the cell**, and
   * no lock is needed in the engine: whoever opens is the mission, at the right time. The one
   * on the left is yours; Byeon is in the one on the right, on the other side of the bars.
   */
  cells(rng, f, a, biz) {
    const midX = Math.round(f.w / 2);
    const front = WALL + 138;
    // The divider **before** the front, and stopped two pixels above: `put` discards whatever touches a
    // piece of furniture already placed, and with the two bars attached the second vanished without an error.
    put(f, { x: midX - 4, y: WALL, w: 8, h: front - WALL - 4, type: 'grate', z: 40 });
    put(f, { x: WALL, y: front, w: f.w - WALL * 2, h: 8, type: 'grate', z: 40 });
    put(f, { x: WALL + 6, y: WALL + 8, w: 58, h: 26, type: 'cot', z: 16 });
    put(f, { x: midX + 8, y: WALL + 8, w: 58, h: 26, type: 'cot', z: 16 });
    put(f, { x: WALL + 6, y: front - 26, w: 20, h: 18, type: 'stool', z: 18 });
    put(f, { x: f.w - WALL - 26, y: front - 26, w: 20, h: 18, type: 'stool', z: 18 });
    put(f, { x: WALL + 22, y: front + 28, w: 74, h: 18, type: 'desk', z: 26 });
    put(f, { x: WALL + 46, y: front + 50, w: 14, h: 14, type: 'chair', z: 16 });
    npc(f, biz.keeper, WALL + 70, front + 62, 'keeper');
  },

  /**
   * The ferry terminal waiting room: **three rows of six orange plastic chairs**, a
   * lit vending machine at the back and a dark counter. The chairs aren't solid — you stand on them, and that's
   * how a character seen from above sits — and they're always in the same places: the story
   * picks two per row (`story/terminale.js`).
   */
  waiting(rng, f, a, biz) {
    const rows = 3;
    const seats = 6;
    const sw = 22;
    const gap = 9;
    const total = seats * sw + (seats - 1) * gap;
    const x0 = Math.round((f.w - total) / 2);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < seats; k++) {
        put(f, { x: x0 + k * (sw + gap), y: WALL + 62 + r * 50, w: sw, h: 20, type: 'seat', z: 12, solid: false });
      }
    }
    put(f, { x: f.w - WALL - 50, y: WALL + 2, w: 36, h: 20, type: 'vend', z: 46 });
    put(f, { x: WALL + 14, y: WALL + 2, w: 78, h: 16, type: 'counter', z: 26 });
  },

  /**
   * M8's blind courtyard: four walls, a single door, crates and drums, and **a
   * camera per corner** (the script's 10th board: “four cameras, all four
   * pointed there”). No staff and no customers: whoever is there is put there by the mission.
   */
  yard(rng, f, a, biz) {
    const slots = [[0.14, 0.16], [0.74, 0.14], [0.12, 0.52], [0.78, 0.5], [0.46, 0.3]];
    for (const [u, v] of slots) {
      const x = f.w * u;
      const y = f.h * v;
      if (rng.chance(0.5)) put(f, { x, y, w: 34, h: 28, type: 'crate', z: 26 });
      else put(f, { x, y, w: 22, h: 22, type: 'drum', z: 28 });
    }
    for (const [x, y] of [[WALL + 2, WALL + 2], [f.w - WALL - 16, WALL + 2], [WALL + 2, f.h - WALL - 40], [f.w - WALL - 16, f.h - WALL - 40]]) {
      put(f, { x, y, w: 14, h: 14, type: 'cam', z: 64, solid: false });
    }
  },
};
