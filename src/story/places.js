// Where things happen.
//
// The script says “a 당구장 in Hongdae, a 술집 in Myeongdong, a stall at the market”
// and can't say more: the city is born from a seed and nobody chose by hand
// which building. The project's rule is that **the story doesn't invent a new
// Seoul** (`docs/storia/README.md`, rule 3), so a mission doesn't place
// anything — it searches.
//
// **The search is deterministic, and no dice are rolled.** The same seed
// gives the same addresses in every game, which is the only thing that makes
// a report about a mission reproducible. The real risk isn't finding
// the wrong address: it's **finding none** and leaving a phase without a
// target, so every search has a fallback that widens the criterion instead of
// returning `null`.
import { dist } from '../core/math.js';
import { SIDEWALK } from '../world/citygen.js';

/**
 * A mission address: the shopfront and **which floor** the business sought is on.
 * They are two different things and must be kept together — the 당구장 is on the first floor of a
 * building whose ground-floor sign is a different one.
 */
function addr(shop, level) {
  return { shop, id: shop.id, level, x: shop.x, y: shop.y };
}

function seoul(game, s, area = 'seoul') {
  return game.city.areaAt?.(s.x, s.y)?.id === area;
}

/**
 * The shopfront nearest `near` that has `biz` on any floor.
 *
 * `district` narrows it to the neighbourhood and **isn't a hard constraint**: if there isn't one in that
 * neighbourhood (it happens, the grid changes with the seed), it tries again across the whole of
 * Seoul. Better a 당구장 two streets further on than a phase without a blip.
 */
export function findShop(game, biz, opts = {}) {
  // `area` changes the city searched in (Act III: 'busan'); Seoul by default.
  const { district = null, near = game.city.spawn, avoid = [], minDist = 0, level: wantLevel = null, visible = false, area = 'seoul', accept = null } = opts;
  const skip = new Set(avoid);
  // `district` is the label generation stamped on the shopfront; `visible` asks for the
  // neighbourhood **the player reads on screen** (`districtAt`), which on the borders between two
  // districts isn't the same. Whoever sends you somewhere and writes it in the HUD wants the second.
  const where = (s) => (visible ? game.city.districtAt(s.x, s.y)?.id : s.district);
  const pick = (wantDistrict, wantMin, lv) => {
    let best = null;
    let bestD = Infinity;
    for (const s of game.city.shops) {
      if (skip.has(s.id) || !seoul(game, s, area)) continue;
      if (wantDistrict && where(s) !== wantDistrict) continue;
      if (accept && !accept(s)) continue;
      const level = s.biz.indexOf(biz);
      if (level < 0) continue;
      if (lv !== null && level !== lv) continue;
      const d = dist(s.x, s.y, near.x, near.y);
      if (d < wantMin || d >= bestD) continue;
      bestD = d;
      best = addr(s, level);
    }
    return best;
  };
  // The floor (`level`) is a **preference**: the script says “third floor”, and if there isn't one in that
  // neighbourhood, another floor **in the right neighbourhood** is better than the right floor in another neighbourhood.
  const nel = (lv) => pick(district, minDist, lv) || pick(district, 0, lv);
  const found = nel(wantLevel) || nel(null)
    || pick(null, minDist, wantLevel) || pick(null, 0, wantLevel)
    || pick(null, minDist, null) || pick(null, 0, null);
  // `accept` is an extra requirement (M8: a door on the edge of the block); if none
  // satisfies it the search without it applies, as for the floor.
  return found || (accept ? findShop(game, biz, { ...opts, accept: null }) : null);
}

/**
 * True if the door is on the **edge** of its block, on the side it faces. Since §5.47
 * large blocks have buildings inside as well, with the door on an inner courtyard: whoever got there
 * walking along the pavement would have to go through walls.
 */
export function portaSulBordo(game, s, tol = 44) {
  const b = game.city.blockGrid.queryRect(s.x - 2, s.y - 2, 4, 4)
    .find((q) => s.x >= q.x && s.x <= q.x + q.w && s.y >= q.y && s.y <= q.y + q.h);
  if (!b) return false;
  const d = { top: s.y - b.y, bottom: b.y + b.h - s.y, left: s.x - b.x, right: b.x + b.w - s.x }[s.edge];
  if (d === undefined || d >= tol) return false;
  // And in front of the door the pavement is clear: a metro exit or a kiosk
  // planted there blocks the way of whoever arrives running. A band of
  // 60 px along the façade is checked, outside the door's building.
  const nx = s.nx || 0, ny = s.ny || 0;
  const cx = s.x + nx * 18, cy = s.y + ny * 18;
  const hx = nx ? 10 : 30, hy = nx ? 30 : 10;
  const bx = s.x - nx * 8, by = s.y - ny * 8;
  return !game.city.solidGrid.queryRect(cx - hx, cy - hy, hx * 2, hy * 2)
    .some((o) => !o.vehicleOnly && !(bx >= o.x && bx <= o.x + o.w && by >= o.y && by <= o.y + o.h)
      && o.x < cx + hx && o.x + o.w > cx - hx && o.y < cy + hy && o.y + o.h > cy - hy);
}

/**
 * The gang yard nearest `near`, within Seoul.
 *
 * Since §5.31 a yard may have changed hands, and a mission looking for “the
 * 철마파 yard” must not be left without a target because the player
 * took it the day before: if none belongs to that gang any more it falls back on the
 * **birth owner**, which is where the story places it anyway.
 */
export function findTurf(game, gangId, near = game.city.spawn, area = 'seoul') {
  const pick = (of) => {
    let best = null;
    let bestD = Infinity;
    for (const t of game.city.turfs || []) {
      if (of(t) !== gangId) continue;
      const cx = t.cx;
      const cy = t.cy;
      if (game.city.areaAt?.(cx, cy)?.id !== area) continue;
      const d = dist(cx, cy, near.x, near.y);
      if (d >= bestD) continue;
      bestD = d;
      best = { turf: t, x: cx, y: cy };
    }
    return best;
  };
  return pick((t) => t.gang) || pick((t) => t.gang0);
}

/**
 * The Busan places Act III asks for (`docs/storia/05-atto-3.md`), by name.
 *
 * In Seoul the story **searches** for an address among the generated shopfronts; in Busan the
 * geography is drawn (§5.41), so places aren't searched for: **they exist**, with a
 * fixed id in `city.landmarks` (created by `world/busan.js`, always in the same spots
 * because the city has its own seed). This function is the only place where the story
 * names them. Every key has a fallback that widens the criterion — a station, a road
 * node, the centre of the region — so a phase is never left without a target.
 *
 *  - `ingresso`  M9: the checkpoint where the Gyeongbu enters the city
 *  - `piazzale`  M9: the 서면 square where Chun-sik gets out
 *  - `mercato`   M10: the 자갈치 fish market
 *  - `moli`      M10: the 남포동 piers (the smuggled cargo)
 *  - `officina`  M10: the 철마파 workshop in 사상 (Ko Eun-bi)
 *  - `baia`      M10: the water under the bridge, for the race with the patrol boats
 *  - `ponte`     M10: the 광안대교 bridge (drivable deck; boats pass underneath)
 *  - `traghetti` M11 and the optional encounter: the 부산항 terminal
 *  - `container` M10: the container port
 *  - `spiaggia`  the 해운대 beach
 * Returns `{ id, x, y, landmark }` or `null` if Busan isn't there (a tree without the single map).
 */
export const BUSAN_PLACES = {
  ingresso: 'busan-checkpoint',
  piazzale: 'seomyeon-square',
  mercato: 'jagalchi-market',
  moli: 'nampo-piers',
  officina: 'sasang-workshop',
  baia: 'busan-bay',
  ponte: 'gwangan-bridge',
  traghetti: 'busan-ferry-terminal',
  container: 'busan-container-port',
  spiaggia: 'haeundae-beach',
};
const BUSAN_FALLBACK = {
  ingresso: (c) => ({ x: c.expressway?.entry?.x ?? 0, y: (c.expressway?.entry?.y ?? 0) + 200 }),
  piazzale: (c) => c.transitStations.find((t) => t.id === 'busan-seomyeon'),
  officina: (c) => c.garages.find((g) => c.areaAt?.(g.cx, g.cy)?.id === 'busan' && g.district === 'gimpo'),
  traghetti: (c) => c.transitStations.find((t) => t.id === 'busan-nampo'),
  mercato: (c) => c.transitStations.find((t) => t.id === 'busan-jagalchi'),
};

/** The dry point, free of solids, nearest (x, y), in a spiral. */
function freeNear(city, x, y) {
  const ok = (px, py) => !city.isWater(px, py)
    && !city.solidGrid.queryCircle(px, py, 18).some((o) => px > o.x - 16 && px < o.x + o.w + 16 && py > o.y - 16 && py < o.y + o.h + 16);
  if (ok(x, y)) return { x, y };
  for (let r = 24; r <= 240; r += 24) {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (ok(px, py)) return { x: px, y: py };
    }
  }
  return { x, y };
}

export function findBusan(game, key) {
  const city = game.city;
  const id = BUSAN_PLACES[key] || key;
  const lm = city.landmarks.find((l) => l.id === id && l.region === 'busan');
  const out = (x, y, landmark) => {
    // `approach` is the nearest road node: landmarks with a building (the market, the
    // terminal) have their centre inside a solid, and the blip must go on the road in front.
    const n = city.graph?.nearestNode?.(x, y);
    return { id, x, y, landmark, approach: n ? { x: n.x, y: n.y } : { x, y } };
  };
  if (lm) {
    // A solid that arrived later may be on the spot (the metro entrance on the square,
    // a hotel on the beach): for open-air places the nearest free point is sought.
    const open = ['square', 'beach', 'checkpoint', 'workshop'].includes(lm.kind);
    const f = open ? freeNear(city, lm.x, lm.y) : { x: lm.x, y: lm.y };
    return out(f.x, f.y, lm);
  }
  const fb = BUSAN_FALLBACK[key]?.(city);
  if (fb) return out(fb.cx ?? fb.x, fb.cy ?? fb.y, null);
  const a = city.areas?.find((q) => q.id === 'busan');
  return a ? out((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2, null) : null;
}

/**
 * The spot in front of a floor's counter, set up as soon as that floor is
 * opened. Half the campaign needs it — collecting, buying, asking — and it lives here
 * and not in a mission because two have already asked for it: `floorShown` is the
 * single gateway for knowing where you are (§5.29), and nobody should rewrite it.
 *
 * The spot is removed and put back on every entry (`drop` before `point`): a
 * mission resumed three times would otherwise leave three spots on the same counter.
 */
export function tillPoint(ctx, id, addr, text, run) {
  if (!addr) return;
  const game = ctx.game;
  const place = (shop, idx, f) => {
    if (shop.id !== addr.id || idx !== addr.level || !f.till) return;
    ctx.drop(id);
    ctx.point({ id, shop: addr.id, level: addr.level, key: 'E', text, run, reach: 52,
      x: f.till.x, y: f.till.y + 26 });
  };
  ctx.on('floorShown', place);
  const it = game.shops.active;
  if (it && game.shops.floor) place(it.shop, it.cur, game.shops.floor);
}

/**
 * A free point of a floor plan, as close as possible to where it is wanted.
 *
 * It's for standing up a named character without knowing how the room is
 * furnished: floor plans are generated, and a 당구장 with three tables and one with one have the
 * counter in different places. It samples on a chequerboard and discards whatever treads on
 * a wall or a piece of furniture — it's the same thing `crowd` does in `interiors.js`, with the
 * difference that here the spot **must** come out, so at the end there's the entrance.
 */
export function freeSpot(f, prefer) {
  const anchor = prefer || (f.till ? { x: f.till.x, y: f.till.y + 26 } : f.entry);
  let best = null;
  let bestD = Infinity;
  for (let y = 26; y < f.h - 26; y += 12) {
    for (let x = 26; x < f.w - 26; x += 12) {
      const d = dist(x, y, anchor.x, anchor.y);
      if (d >= bestD) continue;
      const box = { x: x - 11, y: y - 11, w: 22, h: 22 };
      if (f.grid.queryRect(box.x, box.y, box.w, box.h).some((o) => overlap(box, o))) continue;
      bestD = d;
      best = { x, y };
    }
  }
  return best || { x: f.entry.x, y: f.entry.y };
}

/** Behind the counter, facing the room: the spot of whoever runs a stall. */
export function behindTill(f) {
  if (!f.till) return { ...freeSpot(f), angle: Math.PI / 2 };
  const p = freeSpot(f, { x: f.till.x, y: f.till.y - 24 });
  return { ...p, angle: Math.PI / 2 };
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * The 한성개발 tower in Gangnam. There is **only one for the whole campaign** — M3 goes down there
 * with the envelope, M6 goes up to read the files — and the search wants the same
 * arguments in both places, or there would be two towers. That's why it's here and not in
 * a mission. `near` is the Itaewon 편의점 from which M3 looks for it.
 */
export function findTower(game, near = null) {
  const from = near || findShop(game, 'conv', { district: 'itaewon', near: game.city.spawn }) || game.city.spawn;
  return findShop(game, 'office', { district: 'gangnam', near: from });
}

/**
 * A car that arrives somewhere. It spawns out of sight, on the lane nearest a
 * point a couple of blocks away, and really drives there (`traffic.sendTo`).
 * When the roads don't reach it — it doesn't happen in Seoul, but a mission can't
 * depend on that — `null` is returned and the phase closes anyway.
 *
 * It's here and not in M3 because M6 uses it too: a story car arriving is
 * a traffic matter, not a mission's.
 */
export function mandaA(game, kind, from, to, opts = {}) {
  const v = game.traffic.spawnScripted(kind, from.x, from.y, game, {
    lightsOn: true, speed: opts.speed || 120, radius: opts.radius || 900, colorIndex: opts.colorIndex ?? 0,
  });
  if (!v) return null;
  if (!game.traffic.sendTo(v, to.x, to.y, game)) {
    const i = game.vehicles.indexOf(v);
    if (i >= 0) game.vehicles.splice(i, 1);
    return null;
  }
  return v;
}

/** True when the car sent has arrived, or when there was no car. */
export function arrivata(v, to) {
  if (!v) return true;
  if (v.dead) return true;
  return !!v.ai?.arrived || Math.hypot(v.x - to.x, v.y - to.y) < 70;
}

/**
 * The block around a door, and **the lap a pedestrian walks round it**: the four corners
 * of the pavement band (`SIDEWALK * 0.78` from the edge, the same as `pedestrians.js`) in
 * clockwise order, with the door projected onto its side at its proper place. It's for whoever
 * has to make someone walk **around a building** without knowing what the grid looks like
 * (M8): the points are on the passers-by's path, so nobody finds them inside a wall.
 *
 * `corners` are the four corners without the door (to scatter the crowd); `door` is the real door,
 * two steps from the ring; `idx` says where in the lap its projection falls. Returns `null` if the door falls in no block — it doesn't happen in Seoul, but
 * a mission must not depend on that.
 */
const LATO = { top: 0, right: 1, bottom: 2, left: 3 };

export function anelloMarciapiede(game, shop) {
  if (!shop) return null;
  const blocks = game.city.blockGrid.queryRect(shop.x - 2, shop.y - 2, 4, 4);
  const block = blocks.find((b) => shop.x >= b.x && shop.x <= b.x + b.w && shop.y >= b.y && shop.y <= b.y + b.h);
  if (!block) return null;
  // On narrow blocks the pavement gets thinner (`citygen.fillUrbanBlock`): with the
  // full band the ring would pass inside the façades and whoever walks it would get stuck.
  const m = Math.min(SIDEWALK, Math.max(7, (Math.min(block.w, block.h) - 46) / 2)) * 0.78;
  const x0 = block.x + m;
  const y0 = block.y + m;
  const x1 = block.x + block.w - m;
  const y1 = block.y + block.h - m;
  const corners = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const side = LATO[shop.edge] ?? 0;
  // The door's projection onto its side, kept away from the corners.
  const proj = { x: clampTo(shop.x, x0 + 24, x1 - 24), y: clampTo(shop.y, y0 + 24, y1 - 24) };
  const door = side === 0 ? { x: proj.x, y: y0 } : side === 2 ? { x: proj.x, y: y1 }
    : side === 1 ? { x: x1, y: proj.y } : { x: x0, y: proj.y };
  const ring = [];
  let idx = 0;
  corners.forEach((c, i) => {
    ring.push(c);
    if (i === side) { idx = ring.length; ring.push(door); }
  });
  return { block, ring, corners, idx, door: { x: shop.x, y: shop.y }, side };
}

function clampTo(v, lo, hi) {
  return Math.min(Math.max(v, lo), Math.max(lo, hi));
}
