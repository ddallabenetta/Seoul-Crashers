// Shops, interiors and garages (phase 3).
//
// The system holds three things that look different and are the same: a place you
// **enter** (the floor plan is built by `world/interiors.js`), a place where you
// **buy** (the price list is below) and a place where you **pay** (the garage, which
// you don't walk into: you drive in).
//
// Choices made in this stage, all debatable in three lines of code:
//
// - **Inside, the city stops.** Traffic, pedestrians, police and wanted level don't run
//   while you're in a shop. It costs zero CPU and removes the question "what happens
//   outside while I shop": nothing. The wanted level stays frozen, so going in isn't
//   a free escape — that's what the garage is for, and you pay for it.
// - **The police don't come in.** A chase inside a 편의점 would mean bringing
//   pathfinding, streaming and squad cars into a 300 px space. Whoever is waiting
//   for you waits outside: you come out exactly as you went in.
// - **The interior remembers.** The floor plan is born on the first visit and stays cached:
//   the till you emptied stays empty and the shop assistant you knocked down stays on the floor.
//   The opening hours **don't**: they're reread on every arrival on a floor (`showFloor`), or they'd stay
//   frozen at those of the first visit.
// - **Buying is `E`, robbing is `F`.** They're the same distance from the same counter:
//   with a single key you'd end up robbing a shop when you wanted to buy bullets.
// - **Shopfronts have opening hours** (`BUSINESSES[].open`). The building's door follows
//   the building, not the ground-floor shop: you can go in if at least one floor is open,
//   because the stairs are shared. Inside, the place stays as it was when you
//   went in — see `showFloor`.
// - **Prices are the neighbourhood's** (`MARKETS`). It's the only reason it's
//   worth crossing Seoul with cash in your pocket, and the price list
//   panel has to say so: a price that changes without explanation is a bug.
// - **The passing crowd depends on the time, the staff and the dead don't**
//   (`refreshCrowd`). The interior remembers what happened *and* changes with
//   the clock: they're two different things and live in two different lists.
// - **Whoever saw calls the police** (`raiseAlarm`), with a few seconds'
//   delay and with no way for you to stop it once they're out. A shop assistant
//   already knocked down doesn't call: it's the difference between a robbery and a shoot-out.
// - **On the ground floor there's a second exit**, where there's room behind the building
//   to set foot (`backDoorSpot`). Without it, with the police at the door, going
//   into a shop would just be a slower way of getting caught.
// - **Gangs have a stall too** (`gangMarket`, `gangStock`, `updateTurf`).
//   It isn't one more shop: it's the same price list with a market bent by the
//   gang's trade, in a place you only enter empty-handed.
import { Rng } from '../core/rng.js';
import { autosave } from '../core/save.js';
import { clamp, damp, dist, approachAngle, circleRectPush, pointInRect } from '../core/math.js';
import { createPed, canDeal } from './pedestrians.js';
import { WEAPONS, shoot, hasLineOfSight } from './weapons.js';
import { buildInterior, BUSINESSES, bizOpenAt, clockLabel, crowdAt, rushAt } from '../world/interiors.js';
import { HERO_OUTFITS, VEHICLE_COLORS, VEHICLE_TYPES } from '../render/sprites.js';

const DOOR_REACH = 34;   // how close you must get to the door from the street
const DESK_REACH = 54;   // counter radius: buying and robbing
const STAIR_PAD = 10;
const GARAGE_PRICE = 30000;
const OUTFIT_PRICE = 40000;
// How far from the 전당포's door the vehicle for sale can be: 108 px is
// nine metres, that is the carriageway in front of the shopfront. Any less and pulling
// over isn't enough — a car stopped at the kerb has its centre half a lane from the door.
const SELL_REACH = 108;
const ALARM_DELAY = 17;  // seconds between the witness seeing and dispatch knowing
const DEAL_REACH = 54;   // how close you get to a territory's 거래책
// How far resting goes. The futon was free and healed completely, and that
// took the 병원's and the pharmacy's trade away: nobody buys a ₩14,000
// dressing when they can sleep. Above this fraction of health the bed is no use any more.
const REST_CAP = 0.7;
// How much health an hour of sleep is worth. A full night (8 h) fills from zero up
// to the cap, a two-hour nap doesn't: it's the difference between sleeping and resting.
const REST_PER_HOUR = 9;

/** ₩ with thousands separators: a six-digit price without them just gets misread. */
// `toLocaleString` costs more than all the rest of the line and the HUD calls it every frame with the
// same number (§5.45): a small cache, emptied when it grows, is enough and doesn't change the text.
const wonCache = new Map();
export function won(n) {
  const r = Math.round(n);
  let s = wonCache.get(r);
  if (s === undefined) {
    if (wonCache.size > 512) wonCache.clear();
    s = `₩${r.toLocaleString('en-US')}`;
    wonCache.set(r, s);
  }
  return s;
}

// --- black market ------------------------------------------------------------

/**
 * Each district has its own prices, and they're **written by hand**, not noise on the
 * seed: a random multiplier is indistinguishable from a wrong price, whereas
 * these can be explained by looking at the neighbourhood. Weapons come from the port (0.68) and in
 * Gangnam you pay for the address (1.30); ammo in the countryside is expensive because there's
 * no competition (1.40); a stolen car is worth something where the containers leave (인천항
 * 1.35) and nothing where number plates are checked (강남 0.85).
 *
 * `pawn` is the fraction of the price list the pawnshop gives you back. It follows weapons —
 * where they're worth more you resell better — but the highest value (0.50) stays below
 * the lowest purchase price on the map (second-hand at the port: 0.68 × 0.72 = 0.49):
 * buying in one place and reselling in another **breaks even**, it doesn't profit, or
 * the loop would become a mint printing money. What the market really
 * pays for is the stuff you didn't buy.
 */
export const MARKETS = {
  hongdae:    { hangul: '홍대',   guns: 1.00, ammo: 0.95, goods: 0.92, cars: 1.00, pawn: 0.42 },
  myeongdong: { hangul: '명동',   guns: 1.10, ammo: 1.05, goods: 1.15, cars: 0.95, pawn: 0.44 },
  itaewon:    { hangul: '이태원', guns: 0.92, ammo: 1.00, goods: 1.05, cars: 1.10, pawn: 0.48 },
  gangnam:    { hangul: '강남',   guns: 1.30, ammo: 1.22, goods: 1.35, cars: 0.85, pawn: 0.50 },
  docks:      { hangul: '인천항', guns: 0.68, ammo: 0.78, goods: 1.00, cars: 1.35, pawn: 0.34 },
  gimpo:      { hangul: '김포',   guns: 0.86, ammo: 0.95, goods: 1.10, cars: 1.15, pawn: 0.38 },
  gyeonggi:   { hangul: '경기도', guns: 1.05, ammo: 1.40, goods: 1.12, cars: 0.90, pawn: 0.40 },
};

// The "Seoul" price list: it's the reference against which the panel shows the
// deviations, and it's what things cost before districts had a price.
const MARKET_BASE = { hangul: '서울', guns: 1, ammo: 1, goods: 1, cars: 1, pawn: 0.45 };

export function marketOf(districtId) {
  return MARKETS[districtId] || MARKET_BASE;
}

/** The market being traded in: the shop's, or the one under your feet. */
export function marketFor(game) {
  const shop = game.shops && game.shops.active ? game.shops.active.shop : null;
  return marketOf(shop ? shop.district : game.player.district && game.player.district.id);
}

// --- the gangs' market -------------------------------------------------------
//
// A gang doesn't have a price list of its own: it has **its neighbourhood's market bent by
// its trade**, and only for that. It's the reason territories exist
// as places to trade — the 전당포 are in four districts out of seven, the
// territories aren't — and the reason it pays to cross Seoul with goods.
//
// The numbers aren't free: put together with the shops' price list they must remain
// **a losing chain**, or buying in one place and reselling in another
// becomes a mint. The sums, in fractions of the `WEAPONS` price list:
//
//   cheapest possible new weapon    = 백호파 0.88 × 인천항 0.68 = 0.598
//   cheapest possible second-hand   = 전당포 0.72 × 이태원 0.92 = 0.662
//   the most the fence buys back                                 = 0.56 ← `FENCE_CAP`
//
// `FENCE_CAP` sits below both, so any loop closes at a loss of
// at least 6%. What the fence really pays for is the stuff **you didn't
// buy**: a sniper rifle picked up in a yard is worth ₩347,000 to him
// and ₩297,500 at the 이태원 pawnshop.
const GANG_GUNS = 0.88;    // 백호파: below the 총포상 of the same neighbourhood
const GANG_AMMO = 0.88;
const SMUGGLE = 1.18;      // 흑사파: what the shops don't have, you pay for
const CHOP = 1.42;         // 철마파: how much more than the 전당포 a stolen vehicle is worth
const FENCE_BONUS = 0.14;  // 황소파: how many points above the neighbourhood's buy-back
const FENCE_CAP = 0.56;

/**
 * The market a gang trades with. It's the district's market with a single
 * entry shifted — the one for its trade — so the price list panel keeps
 * drawing the deviation from the Seoul price list without knowing anything about gangs.
 */
export function gangMarket(gangId, m) {
  switch (gangId) {
    case 'baekho': return { ...m, guns: m.guns * GANG_GUNS, ammo: m.ammo * GANG_AMMO };
    // The smuggler sells healing and explosives: for him `goods` is the price of
    // everything, weapons included, because what he deals in has no official price list.
    case 'heuksa': return { ...m, guns: m.goods * SMUGGLE, goods: m.goods * SMUGGLE };
    case 'cheolma': return { ...m, cars: m.cars * CHOP };
    case 'hwangso': return { ...m, pawn: Math.min(m.pawn + FENCE_BONUS, FENCE_CAP) };
    default: return m;
  }
}

/** A market price is still a price on a sign: no ₩2,763. */
function roundPrice(n) {
  const step = n < 20000 ? 100 : 500;
  return Math.max(step, Math.round(n / step) * step);
}

/**
 * What a vehicle is worth at the pawnshop, with clean plates. It isn't a dealer's
 * list price: it's what you get from whoever strips it or ships it, and
 * that's why a sports car brings in as much as six saloons and a scooter next to nothing.
 * Vehicles that aren't there (aircraft, boats) have a price anyway: a speedboat
 * really can get to a seafront 전당포.
 */
// Sliding along the back wall in the search for the service exit, in px
// from the centre: the building attached behind may leave a gap further along.
const SIDE_SCAN = [0, -30, 30, -60, 60, -92, 92, -124, 124];

const CAR_VALUE = {
  scooter: 18000, hatch: 42000, taxi: 48000, sedan: 55000, tractor: 60000,
  van: 70000, suv: 90000, bus: 95000, truck: 120000, sport: 210000,
  boat: 260000, ferry: 320000, heli: 850000, plane: 900000,
};

// --- price lists -------------------------------------------------------------
// An item is an object with `buy(game)`: the `ui/shopmenu.js` panel knows
// nothing about weapons, healing or clothes, it draws a row and calls this function.

function weaponItem(id, m, used = 1) {
  const s = WEAPONS[id];
  // `base` is the price list (second-hand included), `mul` how much the neighbourhood bends it: the
  // panel draws the deviation, and can't derive it from a single price.
  const base = Math.round(s.price * used);
  return {
    key: `w:${id}`,
    label: s.label,
    hangul: s.hangul,
    base,
    mul: m.guns,
    price: roundPrice(base * m.guns),
    detail: (game) => {
      if (s.infinite) return 'never runs out';
      // Explosives are counted by the piece: nobody says “10 rounds of molotov”.
      const unit = s.thrown ? 'pieces' : 'rounds';
      if (game.player.owned.has(id)) return `you already have it: ${s.pickup * 2} more ${unit}`;
      return `${s.pickup * 2} ${unit} included`;
    },
    buy(game) {
      game.player.giveWeapon(id, s.pickup ? s.pickup * 2 : 0);
      return s.infinite ? s.label : `${s.label} — loaded`;
    },
  };
}

function ammoItem(id, m) {
  const s = WEAPONS[id];
  const n = s.pickup * 3;
  return {
    key: `a:${id}`,
    label: `${s.label} ammo`,
    hangul: '탄약',
    base: s.ammoPrice,
    mul: m.ammo,
    price: roundPrice(s.ammoPrice * m.ammo),
    detail: (game) => `${n} rounds · you have ${game.player.ammo[id] || 0}/${s.maxAmmo}`,
    need: (game) => game.player.owned.has(id),
    buy(game) {
      if (!game.player.giveAmmo(id, n)) return null;
      return `+${n} ${s.label} rounds`;
    },
  };
}

function healItem(key, label, hangul, price, heal, m) {
  return {
    key,
    label,
    hangul,
    base: price,
    mul: m.goods,
    price: roundPrice(price * m.goods),
    detail: () => (heal >= 100 ? 'fully back on your feet' : `+${heal} health`),
    buy(game) {
      const p = game.player;
      if (p.hp >= p.maxHp) return null;
      p.heal(heal);
      return `${label} — ${Math.round(p.hp)} HP`;
    },
  };
}

function outfitItem(m) {
  return {
    key: 'outfit',
    label: 'change of clothes',
    hangul: '옷 갈아입기',
    base: OUTFIT_PRICE,
    mul: m.goods,
    price: roundPrice(OUTFIT_PRICE * m.goods),
    // Coming out dressed differently is the only way to make the stars drop without hiding,
    // and it costs: without a price it would be a "cancel wanted level" button.
    detail: (game) => (game.wanted.level > 0 ? 'and one star less' : 'new bomber jacket colour'),
    buy(game) {
      const p = game.player;
      p.outfit = (p.outfit + 1) % HERO_OUTFITS.length;
      if (game.wanted.level > 0) {
        game.wanted.drop(game);
        return `${HERO_OUTFITS[p.outfit].label} — nobody recognises you now`;
      }
      return HERO_OUTFITS[p.outfit].label;
    },
  };
}

/**
 * A business's price list, assembled on the spot: the pawnshop buys from you, and
 * **the prices are those of the neighbourhood you're in** (see `MARKETS`).
 */
export function stockFor(bizId, game) {
  const m = marketFor(game);
  switch (bizId) {
    case 'guns':
      return [
        weaponItem('pistol', m), ammoItem('pistol', m),
        weaponItem('shotgun', m), ammoItem('shotgun', m),
        weaponItem('smg', m), ammoItem('smg', m),
        weaponItem('rifle', m), ammoItem('rifle', m),
        weaponItem('bat', m),
      ];
    case 'pawn': {
      // Second-hand: it costs less and asks no questions. In exchange it buys back your arsenal for
      // less than half, which is the only way to turn a rifle into cash.
      const list = [weaponItem('bat', m, 0.7), weaponItem('katana', m, 0.75), weaponItem('pistol', m, 0.72)];
      const pct = Math.round(m.pawn * 100);
      for (const id of game.player.owned) {
        const s = WEAPONS[id];
        if (!s || s.infinite || !s.price) continue;
        list.push({
          key: `s:${id}`,
          label: `sell ${s.label}`,
          hangul: '팝니다',
          base: -Math.round(s.price * MARKET_BASE.pawn),
          mul: m.pawn / MARKET_BASE.pawn,
          price: -roundPrice(s.price * m.pawn),
          detail: () => `bought back at ${pct}%, ammo included`,
          buy(game) {
            game.player.owned.delete(id);
            game.player.ammo[id] = 0;
            if (game.player.weapon === id) game.player.setWeapon('fists');
            return `${s.label} sold`;
          },
        });
      }
      return list;
    }
    case 'conv':
      return [
        healItem('kimbap', 'rice triangle', '삼각김밥', 3000, 20, m),
        healItem('dosirak', 'hot lunch box', '도시락', 9000, 55, m),
        {
          key: 'molotov', label: 'soju and petrol', hangul: '화염병 재료',
          base: 24000, mul: m.goods, price: roundPrice(24000 * m.goods),
          detail: () => 'two molotovs, no questions asked',
          buy(game) { game.player.giveWeapon('molotov', 2); return 'two molotovs in the bag'; },
        },
      ];
    case 'pharma':
      return [
        healItem('pain', 'painkillers', '진통제', 12000, 45, m),
        healItem('kit', 'first aid kit', '구급상자', 26000, 100, m),
      ];
    case 'food':
      return [
        healItem('soju', 'soju', '소주', 3000, 15, m),
        healItem('tteok', 'tteokbokki', '떡볶이', 6000, 35, m),
        healItem('samgyup', 'samgyeopsal', '삼겹살', 16000, 70, m),
      ];
    case 'clothes':
      return [outfitItem(m)];
    case 'clinic':
      return [
        healItem('visit', 'dressing', '치료', 14000, 50, m),
        healItem('surgery', 'quick admission', '입원', 32000, 100, m),
      ];
    default:
      return [];
  }
}

/**
 * A gang's stall. Three trades out of four have a price list to read; the
 * fourth (철마파) only buys vehicles, dealt with the vehicle in front and the
 * `F` key as at the 전당포 — but its stall opens anyway, because **the yard is
 * for sale there too** (§5.31).
 *
 * Weapons bought from a gang **end up in your bag, not in your hand**: whoever enters
 * a territory with a weapon in their fist becomes a target (`pedestrians.watchTurfs`),
 * and without this line buying a pistol from the 백호파 would mean getting shot
 * by the 백호파 half a second after paying them.
 */
export function gangStock(turf, game) {
  const m = gangMarket(turf.gang, marketOf(turf.district));
  // The yard itself, and it's the only row of this stall that changes the owner of the
  // place where you're reading it. It sits **at the bottom** and not at the top: it's the most
  // expensive entry on the list, and whoever opens a stall to buy ammo mustn't find
  // ₩320,000 under the row already selected. The price and the change of hands are known to
  // `entities/turfs.js`, which isn't imported here — it's the one that depends on us.
  const yard = game.turfs?.stockItem(turf, game);
  const coda = yard ? [yard] : [];
  switch (turf.gang) {
    case 'baekho': {
      // They're the source, so they also have what a 총포상 doesn't keep in the
      // window: the sniper rifle, the minigun and their ammo, which
      // otherwise can't be bought anywhere in Seoul.
      const list = [
        weaponItem('pistol', m), weaponItem('shotgun', m), weaponItem('smg', m),
        weaponItem('rifle', m), weaponItem('sniper', m), weaponItem('minigun', m),
        ammoItem('sniper', m), ammoItem('minigun', m),
      ];
      for (const it of list) bagged(it);
      return [...list, ...coda];
    }
    case 'heuksa': {
      const list = [
        weaponItem('molotov', m), weaponItem('grenade', m), weaponItem('mine', m),
        healItem('pain', 'painkillers', '진통제', 12000, 45, m),
        healItem('kit', 'first aid kit', '구급상자', 26000, 100, m),
      ];
      for (const it of list) bagged(it);
      return [...list, ...coda];
    }
    case 'hwangso': {
      const pct = Math.round(m.pawn * 100);
      const list = [];
      for (const id of game.player.owned) {
        const s = WEAPONS[id];
        if (!s || s.infinite || !s.price) continue;
        list.push({
          key: `s:${id}`,
          label: `sell ${s.label}`,
          hangul: '팝니다',
          base: -Math.round(s.price * MARKET_BASE.pawn),
          mul: m.pawn / MARKET_BASE.pawn,
          price: -roundPrice(s.price * m.pawn),
          detail: () => `${pct}%, no questions asked`,
          buy(game) {
            game.player.owned.delete(id);
            game.player.ammo[id] = 0;
            if (game.player.weapon === id) game.player.setWeapon('fists');
            return `${s.label} sold`;
          },
        });
      }
      return [...list, ...coda];
    }
    default:
      return coda;
  }
}

/** Bought from a gang: they put it in your bag, not in your hand. See `gangStock`. */
function bagged(item) {
  const buy = item.buy;
  item.buy = (game) => {
    const held = game.player.weapon;
    const msg = buy(game);
    if (msg !== null && game.player.weapon !== held) game.player.setWeapon(held);
    return msg;
  };
  return item;
}

// --- system ------------------------------------------------------------------

export class ShopSystem {
  constructor(city) {
    this.city = city;
    this.cache = new Map();   // interiors already visited, with their emptied tills
    this.pending = null;      // what a save remembers and the cache doesn't have yet
    // Shopfronts closed **not by opening hours**: a shutter with the forensics seal
    // doesn't reopen tomorrow morning. Shopfront id -> reason to show (or `true`).
    this.sealed = new Map();
    // And the opposite: addresses that are open today **because the story says so**.
    // The 당구장 opens at 15:00 and M1 happens at 8:24 — not because the script was
    // careless, but because in that hall the protection money is counted on Tuesday morning with the
    // shutter down. Without this, half the missions would have to be moved
    // to a shop's opening time.
    this.held = new Set();
    // What the story places over an interior **without changing the city** (M8): `stage`
    // says that behind *that* door, for now, there's another room (the blind courtyard behind a
    // 분식). It isn't in the save: the mission phase puts it back on every return.
    this.stage = new Map();
    this.active = null;
    this.outside = null;      // where you go back to when leaving
    this.backSpot = null;     // where you come out from the back, if there's room back there
    this.actions = [];        // contextual hints for the HUD
    this.fade = 0;            // black between one door and the next
    this.garageT = 0;
    this.robbed = 0;
    this.spent = 0;
    this.sold = 0;
    // Silent alarm: who saw the robbery, and how long until the phone call.
    this.alarmT = 0;
    this.alarmCaller = null;
    // Door within reach: computed by `updateOutside` and also read by the
    // player, because `E` on a shop's threshold mustn't steal the car
    // parked behind them.
    this.near = null;
  }

  /**
   * All shopfronts as on day one: tills full, staff on their feet,
   * no floor plan cached. It's for the new game (§5.21) — `restore` does the
   * same thing for a save, but starting from a list of things to remember
   * instead of from nothing.
   */
  reset() {
    this.cache.clear();
    this.pending = null;
    this.sealed.clear();
    this.held.clear();
    this.stage.clear();
    this.active = null;
    this.outside = null;
    this.backSpot = null;
    this.actions.length = 0;
    this.fade = 0;
    this.garageT = 0;
    this.robbed = 0;
    this.spent = 0;
    this.sold = 0;
    this.alarmT = 0;
    this.alarmCaller = null;
    this.near = null;
  }

  get floor() {
    return this.active ? this.active.floors[this.active.cur] : null;
  }

  get indoors() {
    return this.active !== null;
  }

  /**
   * Zoom that fits the whole floor on screen. Inside a room the camera
   * follows nobody: it frames the room and stays still (see `player.cameraTarget`).
   * A camera sliding behind the player in a 300 px space would only give
   * you seasickness.
   */
  roomZoom(cam) {
    const f = this.floor;
    if (!f) return 1.12;
    return clamp(Math.min(cam.viewW / (f.w + 130), cam.viewH / (f.h + 130)), 1.15, 2.6);
  }

  // --- entry and exit ----------------------------------------------------------

  /** The building's interior, built on the first visit and then remembered. */
  interiorOf(shop, game) {
    // A staged room: same door (same `id`, same street), different floor plan. It's
    // cached under its own key, so the real one isn't lost and will come back as it was.
    const alt = this.stage.get(shop.id);
    const key = alt ? `stage:${shop.id}` : shop.id;
    let it = this.cache.get(key);
    if (it) return it;
    if (alt) shop = alt;
    // The back is decided here, just once: if behind the building there's no good
    // point to come out at, the gap isn't opened at all. A hole in the wall that
    // leads nowhere is worse than a wall — you squeeze in and stay there.
    const spot = this.backDoorSpot(shop, game);
    it = buildInterior(shop, !!spot);
    it.backSpot = spot;
    // The rng stays attached to the interior: it's reused by the passing crowd, which is born
    // on every visit and not at generation.
    it.rng = new Rng((shop.seed ^ 0xbeef) >>> 0);
    for (const f of it.floors) {
      // `staff` is the floor's roster and is never touched again: whoever works here is always
      // this person, even while the place is closed and there's nobody in the room. What
      // changes with the time is `crowd`, that is whoever is passing through now.
      f.staff = f.npcs.map((d) => this.hirePed(d, it.rng, f, true));
      f.npcs = f.staff;
      f.crowd = [];
      // What happened here and must not be undone: the customers knocked
      // down. Dead staff stay in `staff`, living passers-by don't.
      f.kept = [];
      f.people = f.staff;
    }
    // What a save remembered about this address is applied now,
    // on the first visit after loading: interiors are born lazily (139
    // shopfronts × up to 4 floors would be 369 floor plans built for nothing) and
    // rebuilding them all by hand on loading would throw that advantage away.
    const rec = !alt && this.pending && this.pending.get(shop.id);
    if (rec) {
      this.pending.delete(shop.id);
      for (const i of rec.robbed || []) if (it.floors[i]) it.floors[i].robbed = true;
      for (const [fi, si] of rec.dead || []) {
        const p = it.floors[fi] && it.floors[fi].staff[si];
        if (p) { p.dead = true; p.deadT = 40; }
      }
    }
    this.cache.set(key, it);
    return it;
  }

  /**
   * What about an interior must not be undone between one game and the next: the
   * emptied till and the staff knocked down. **Not the floor plan** — that is
   * rebuilt by `buildInterior` from the shop's seed, identical to before, and
   * writing it into a save would mean writing half the city.
   *
   * Murdered customers (`f.kept`) stay out: the passing crowd is born on
   * every visit from the current time, so an index into that list wouldn't
   * mean anything on loading.
   */
  /**
   * What a game has changed in the shops. Since the save revision
   * it holds **everything** that belongs to this system — counters, seals and tills —
   * instead of letting `save.js` pick the fields one by one: whoever adds a
   * state here no longer has to go and find the other two places that write it.
   */
  snapshot() {
    const interiors = {};
    const record = (it) => {
      const robbed = [];
      const dead = [];
      it.floors.forEach((f, i) => {
        if (f.robbed) robbed.push(i);
        f.staff.forEach((p, k) => { if (p.dead) dead.push([i, k]); });
      });
      return robbed.length || dead.length ? { robbed, dead } : null;
    };
    for (const [id, it] of this.cache) {
      // The story's rooms (`stage:…`, the cell) rebuild themselves: only the
      // real shopfronts go in the save.
      if (typeof id !== 'number') continue;
      const rec = record(it);
      if (rec) interiors[id] = rec;
    }
    // A shop loaded from a save and not yet revisited is still in
    // `pending`, not in `cache`: without this line saving again right after
    // loading would forget everything that wasn't revisited.
    if (this.pending) for (const [id, rec] of this.pending) if (!(id in interiors)) interiors[id] = rec;
    return {
      robbed: this.robbed,
      spent: this.spent,
      sold: this.sold,
      sealed: Object.fromEntries(this.sealed),
      held: [...this.held],
      interiors,
    };
  }

  restore(data) {
    const d = data || {};
    this.robbed = d.robbed || 0;
    this.spent = d.spent || 0;
    this.sold = d.sold || 0;
    // **Keys become numbers again.** A shopfront's id is the index in `city.shops`,
    // and going through a JSON object it becomes the string `"42"`: put back into a Map
    // as it is, `isSealed(42)` would answer no and the sealed shutter would
    // reopen on the first load.
    this.sealed = new Map(Object.entries(d.sealed || {}).map(([k, v]) => [Number(k), v]));
    this.held = new Set((d.held || []).map(Number));
    // The floor plans already cached belong to the game being abandoned:
    // they must be thrown away, or the till emptied *before* would overlap the one
    // from the save.
    this.cache.clear();
    this.stage.clear();
    this.pending = new Map(Object.entries(d.interiors || {}));
  }


  /** An interior pedestrian: at their post, with no pavements to navigate. */
  hirePed(d, rng, f, staff) {
    const p = createPed(d.kind, d.x, d.y, rng);
    p.home = { x: d.x, y: d.y };
    p.role = d.role;
    p.state = 'post';
    p.indoor = true;
    p.staff = staff;
    // Whoever minds a till in a place where people drink or weapons are sold is armed:
    // that's what makes a robbery a choice and not a button.
    if (staff && d.role === 'keeper' && (f.biz.id === 'guns' || f.biz.id === 'bar' || f.biz.id === 'billiards')) {
      p.armed = true;
    }
    return p;
  }

  /**
   * The room at the time you went in. **The passing crowd is redone on every
   * visit, the staff and the dead aren't**: it's the line that holds together the two things
   * the interior must do — change with the time and remember what happened. If
   * everything were recomputed from scratch, the emptied till would fill up with people again and
   * the knocked-down shop assistant would get back up; if nothing were recomputed, a 술집 at
   * three in the morning would have the same crowd as at nine in the evening.
   *
   * A murdered customer moves from `crowd` to `kept` and never moves from there again: the
   * difference between someone who left and someone who stayed on the floor.
   */
  refreshCrowd(f, game) {
    for (const p of f.crowd) if (p.dead && !f.kept.includes(p)) f.kept.push(p);
    f.crowd = [];
    if (f.openNow) {
      const hour = game.dayCycle.hour;
      const n = crowdAt(f.biz, hour);
      // Outside rush hour people don't wander round the room: they stay at their table. It's
      // the other half of "what do they do at this hour", and it costs one line.
      const still = rushAt(f.biz.id, hour) < 0.5;
      for (let i = 0; i < n && i < f.guests.length; i++) {
        const p = this.hirePed(f.guests[i], this.active.rng, f, false);
        if (still) p.role = 'sit';
        f.crowd.push(p);
      }
    }
    // Closed means empty: only the dead remain, and they don't go home at the
    // end of the shift.
    const dead = f.staff.filter((p) => p.dead);
    const live = f.openNow ? f.staff.filter((p) => !p.dead) : [];
    // Named characters are neither staff nor crowd: **they stay even when the
    // place is closed**, because someone waiting for you behind a counter simply waits for you.
    const named = game.actors ? game.actors.populate(this.active.shop.id, f.idx, f, game) : [];
    f.people = [...dead, ...f.kept, ...live, ...f.crowd, ...named];
  }

  // --- opening hours -----------------------------------------------------------

  /**
   * Is a type of business open **now**? It's the one answer for everyone: it's
   * used by the door, the stairs, the counter and the lit threshold in `render/scene.js`.
   */
  isOpen(bizId, game) {
    return bizOpenAt(bizId, game.dayCycle.hour);
  }

  /** Shopfront open = **at least one floor** open: the stairs belong to the building, not the shop. */
  shopOpen(shop, game) {
    if (this.sealed.has(shop.id)) return false;
    if (this.held.has(shop.id)) return true;
    return shop.biz.some((id) => this.isOpen(id, game));
  }

  /**
   * Is this floor **of this address** open now? It's `isOpen` plus the story's
   * facts: an address kept open is open for the whole column, because
   * what's open is the main door, and the stairs belong to the building.
   */
  floorOpen(shop, bizId, game) {
    if (this.sealed.has(shop.id)) return false;
    return this.held.has(shop.id) || this.isOpen(bizId, game);
  }

  /**
   * Behind **this** door, for now, there's another room (`alt` has the shape of a shopfront,
   * with the same `id`). The city doesn't change: the sign is still the same, but inside there's
   * M8's blind courtyard. `unstage` restores the real floor plan and throws away the staged one.
   */
  stageShop(shopId, alt) {
    this.stage.set(shopId, alt);
    this.cache.delete(`stage:${shopId}`);
  }

  unstage(shopId) {
    this.stage.delete(shopId);
    this.cache.delete(`stage:${shopId}`);
  }

  /** “Today you can go in here”. The opposite of `seal`, and it's in the save like it. */
  hold(shopId) {
    this.held.add(shopId);
  }

  release(shopId) {
    this.held.delete(shopId);
  }

  /**
   * Closing a door **forever**, or until it's reopened. It isn't opening hours:
   * opening hours say “opens at seven” and tomorrow it reopens by itself, this says “nobody
   * goes in here any more”, and it's the shutter with the forensics seal.
   *
   * It lives here and not in `interiors.js` because it isn't a property of the business (a
   * 술집 stays a 술집): it's something that happened to **that** shopfront, and that's why it
   * goes into the save.
   */
  seal(shopId, reason = null) {
    this.sealed.set(shopId, reason || true);
  }

  unseal(shopId) {
    this.sealed.delete(shopId);
  }

  isSealed(shopId) {
    return this.sealed.has(shopId);
  }

  /** The floor that reopens first: it's the only useful thing to read on a closed door. */
  nextOpening(shop, game) {
    const h = game.dayCycle.hour;
    let best = null;
    for (const id of shop.biz) {
      const biz = BUSINESSES[id];
      const wait = (((biz.open[0] - h) % 24) + 24) % 24;
      if (!best || wait < best.wait) best = { biz, at: biz.open[0], wait };
    }
    return best;
  }

  /** Knocking on a closed door: you get the sign with the opening hours, and that's it. */
  knock(shop, game) {
    const seal = this.sealed.get(shop.id);
    if (seal) {
      // A sealed door has no opening time to give: giving one would be
      // a lie, and the player would come back tomorrow for nothing.
      game.hud.toast(typeof seal === 'string' ? seal : 'Shutter down and sealed', 2.8);
    } else {
      const n = this.nextOpening(shop, game);
      game.hud.toast(`${n.biz.hangul} — opens at ${clockLabel(n.at)}`, 2.4);
    }
    game.audio?.doorClose(game.player.x, game.player.y);
  }

  /** Shop whose door is within reach, if the player is on foot. */
  nearestDoor(game) {
    const pl = game.player;
    if (!pl.onFoot || pl.dying) return null;
    let best = null;
    let bestD = DOOR_REACH;
    for (const s of this.city.shops) {
      const d = dist(pl.x, pl.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  /** Entry. Returns `false` if the door doesn't open, and that's the only way to fail. */
  enter(shop, game, opts = {}) {
    if (!this.shopOpen(shop, game)) {
      this.knock(shop, game);
      return false;
    }
    const pl = game.player;
    this.outside = { x: pl.x, y: pl.y, angle: pl.angle };
    this.active = this.interiorOf(shop, game);
    this.active.cur = 0;
    this.backSpot = this.active.backSpot;
    this.placeOnFloor(game, this.floor.entry);
    this.showFloor(game, this.floor);
    // The door chime: in Seoul walking into a 편의점 rings, and it's also the
    // signal that the cut is over and now you're inside.
    // M7's cell doesn't ring the chime: it's the only piece of the game without a sound.
    if (!opts.silent) game.audio?.bell();
    game.fx.clear();
    game.projectiles.clear();
    game.player.enterCooldown = 0.4;
    game.stats.visits = (game.stats.visits || 0) + 1;
    this.near = null;
    this.fade = 1;
    game.emit('shopEnter', shop);
    return true;
  }

  /**
   * Arriving on a floor, from the street or the stairs. **Opening hours are reread here**:
   * the floor plan has been cached all along, and if opening ended up inside it it would stay
   * that of the first visit.
   *
   * The place then stays as it is while you're there: the city is already stopped while you're
   * inside (see the top of the file), and people dematerialising around the
   * player on the stroke of the hour would be worse than a shop that lets you
   * finish buying. It closes when you leave.
   */
  showFloor(game, f) {
    f.openNow = this.floorOpen(this.active.shop, f.biz.id, game);
    this.refreshCrowd(f, game);
    // The city's pedestrians stay where they are: `game.peds` gets the people of
    // this floor, so rays, melee and shock waves find them without knowing they're
    // in an interior (see `rayCast`, which queries `game.pedGrid`).
    game.peds = f.people;
    game.pedGrid.rebuild(game.peds);
    game.hud.showVenue(f);
    if (!f.openNow) game.hud.toast(`${f.biz.hangul} — closed · opens at ${clockLabel(f.biz.open[0])}`, 2.6);
    // The single gateway for arriving on a floor — door, stairs, waking from the futon —
    // so it's the only place from which a mission phase can know where you are.
    game.emit('floorShown', this.active.shop, f.idx, f);
  }

  leave(game) {
    if (!this.active) return;
    const shop = this.active.shop;
    this.stepOutside(game, shop.x + shop.nx * 16, shop.y + shop.ny * 16, Math.atan2(shop.ny, shop.nx));
  }

  /**
   * Service exit. It comes out **behind** the building, on the side opposite the
   * facade: if the police are in front of the door, the block's courtyard is
   * the only thing that makes having gone in a choice.
   */
  leaveBack(game) {
    const spot = this.backSpot;
    if (!this.active || !spot) return;
    this.stepOutside(game, spot.x, spot.y, spot.angle);
    game.hud.toast('Out the back door', 1.8);
  }

  stepOutside(game, x, y, angle) {
    const pl = game.player;
    this.forceExit(game);
    pl.x = x;
    pl.y = y;
    pl.vx = 0;
    pl.vy = 0;
    pl.angle = angle;
    game.camera.snapTo(pl.x, pl.y);
    pl.district = game.city.districtAt(pl.x, pl.y);
    // After `snapTo`: the listener is the camera, and an instant before it was still
    // inside the room — the closing door would seem half of Seoul
    // away and would be discarded.
    game.audio?.doorClose(pl.x, pl.y);
  }

  /**
   * Where you come out when leaving by the back, in **world** coordinates: on the side opposite
   * the facade, just outside the building's footprint. It's computed once
   * on entry and not every frame.
   *
   * Returns `null` if there's no room back there — the building next door attached, the
   * sea, the edge of the map — and in that case **the exit isn't offered**: a
   * door that dumps the player inside a wall is worse than a door that isn't
   * there, because the wall spits them out at a random point.
   */
  backDoorSpot(shop, game) {
    const b = shop.building;
    if (!b) return null;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const horiz = Math.abs(shop.nx) > 0.5;
    const half = horiz ? b.w / 2 : b.h / 2;
    // The back wall is long: if the building next door is attached in the middle, the
    // gap may still be there twenty paces further on. The back is scanned
    // from the inside towards the edges before giving up — without this scan the
    // service door would exist in one shop in four.
    const span = (horiz ? b.h : b.w) / 2 - 12;
    const angle = Math.atan2(-shop.ny, -shop.nx);
    for (const out of [18, 30, 44, 60]) {
      for (const side of SIDE_SCAN) {
        const off = clamp(side, -span, span);
        const x = horiz ? cx - shop.nx * (half + out) : cx + off;
        const y = horiz ? cy + off : cy - shop.ny * (half + out);
        if (freeSpot(x, y, game)) return { x, y, angle };
      }
    }
    return null;
  }

  /** Closes the interior without moving anyone: death in a shop uses it too. */
  forceExit(game) {
    if (!this.active) return;
    const shop = this.active.shop;
    this.active = null;
    this.backSpot = null;
    game.peds = game.pedSystem.peds;
    game.pedGrid.rebuild(game.peds);
    game.fx.clear();
    // A mine left in a shop would stay armed at coordinates that mean nothing
    // outside: explosives don't go through the door, in either direction.
    game.projectiles.clear();
    game.player.enterCooldown = 0.4;
    this.fade = 1;
    game.emit('shopLeave', shop);
  }

  /**
   * Stairs. **You can climb to a closed floor anyway**: the stairwell belongs to the
   * building, and a door that won't open without even a lock to look at
   * is an invisible wall. Upstairs you find an empty room and a till that won't
   * open — which is already the whole answer to "what would I go up there for".
   */
  useStairs(dir, game) {
    const it = this.active;
    it.cur = clamp(it.cur + dir, 0, it.floors.length - 1);
    const f = this.floor;
    // Going up you arrive on the landing, going down you come out from the opposite flight.
    const land = dir > 0
      ? f.entry
      : (f.stairUp ? { x: f.stairUp.x + f.stairUp.w / 2, y: f.stairUp.y + f.stairUp.h + 20, angle: Math.PI / 2 } : f.entry);
    this.placeOnFloor(game, land);
    this.showFloor(game, f);
    game.audio?.ui(dir > 0 ? 'open' : 'close');
    game.fx.clear();
    game.projectiles.clear();
    game.player.enterCooldown = 0.4;
    this.fade = 1;
  }

  placeOnFloor(game, at) {
    const pl = game.player;
    pl.x = at.x;
    pl.y = at.y;
    pl.vx = 0;
    pl.vy = 0;
    pl.angle = at.angle ?? -Math.PI / 2;
    pl.aimAngle = pl.angle;
    game.camera.snapTo(pl.x, pl.y);
  }

  // --- loop --------------------------------------------------------------------

  update(dt, game) {
    this.fade = Math.max(0, this.fade - dt * 2.6);
    this.actions.length = 0;
    this.updateAlarm(dt, game);
    if (this.active) { this.near = null; this.updateInside(dt, game); }
    else this.updateOutside(dt, game);
  }

  updateOutside(dt, game) {
    this.updateGarage(dt, game);
    // The pawnshop only buys what you drove yourself: the mark is set
    // here, which is the only place where it's known the player was at the wheel.
    if (!game.player.onFoot && game.player.vehicle) game.player.vehicle.hotwired = true;
    const shop = this.nearestDoor(game);
    this.near = shop;
    if (shop) {
      const biz = BUSINESSES[shop.biz[0]];
      // The first open floor of the column. If it isn't the ground floor, the shopfront's
      // shop has its shutter down but the main door stays open for the one upstairs:
      // that's how a Seoul building works, and the hint has to say so.
      const openIdx = shop.biz.findIndex((id) => this.floorOpen(shop, id, game));
      let act;
      if (openIdx < 0) {
        const n = this.nextOpening(shop, game);
        act = { key: 'E', text: `${biz.hangul} — closed · opens at ${clockLabel(n.at)}`, run: () => this.knock(shop, game) };
      } else if (openIdx === 0) {
        act = {
          key: 'E',
          text: `enter ${biz.hangul} · ${biz.label}${shop.biz.length > 1 ? ` (+${shop.biz.length - 1} ${shop.biz.length > 2 ? 'floors' : 'floor'})` : ''}`,
          run: () => this.enter(shop, game),
        };
      } else {
        const up = BUSINESSES[shop.biz[openIdx]];
        act = {
          key: 'E',
          text: `enter — ${biz.hangul} is closed, ${up.hangul} is open on the ${ordinal(openIdx + 1)} floor`,
          run: () => this.enter(shop, game),
        };
      }
      this.actions.push(act);
    }

    // Steal-and-resell. `F` is already the till key: here and at the counter it does the same
    // thing — turns something that isn't yours into cash. With `E` you'd end up
    // selling the vehicle when you wanted to go in and buy, or getting out of the car.
    const desk = this.sellDeskNear(game, shop);
    if (desk) {
      const { v, cop } = this.vehicleAtDoor(desk, game);
      if (cop && !v) {
        this.actions.push({ key: 'F', text: '전당포 — nobody buys a squad car', run: () => {
          game.hud.toast('전당포 — “take that back where you found it”', 2.4);
        } });
      } else if (v) {
        const price = this.vehiclePrice(v, marketOf(desk.district));
        this.actions.push({
          key: 'F',
          text: `sell the ${VEHICLE_TYPES[v.kind].label} — ${won(price)}`,
          run: () => this.sellVehicle(v, desk, game),
        });
      }
    }

    this.updateTurf(game);

    for (const a of this.actions) {
      if (game.input.wasPressed(`Key${a.key}`) && game.player.enterCooldown <= 0) {
        game.player.enterCooldown = 0.35;
        a.run();
        break;
      }
    }
  }

  updateInside(dt, game) {
    const f = this.floor;
    const pl = game.player;
    for (const p of f.people) this.updateNpc(p, dt, game);
    for (let i = f.people.length - 1; i >= 0; i--) {
      const p = f.people[i];
      if (!p.gone) continue;
      // Whoever went out the door really went out: they must be removed from the roster too,
      // otherwise on the next visit the shop assistant who ran off is back behind the counter.
      f.people.splice(i, 1);
      drop(f.staff, p);
      drop(f.crowd, p);
      // …and now they're in the street. It's done **here** and not where `gone` is raised: the
      // removal from the room must come first, or they'd end up in two lists, and in the
      // room they'd stay with the city's coordinates on them.
      this.spillOutside(p, game);
    }

    // Contextual actions: stairs, door, counter, till.
    if (f.stairUp && pointInRect(pl.x, pl.y, padRect(f.stairUp, STAIR_PAD))) {
      const up = this.active.floors[this.active.cur + 1].biz;
      const shut = this.floorOpen(this.active.shop, up.id, game) ? '' : ` — ${up.hangul} is closed`;
      this.actions.push({ key: 'E', text: `go upstairs to the ${ordinal(this.active.cur + 2)} floor${shut}`, run: () => this.useStairs(1, game) });
    } else if (f.stairDown && pointInRect(pl.x, pl.y, padRect(f.stairDown, STAIR_PAD))) {
      this.actions.push({ key: 'E', text: this.active.cur === 1 ? 'go downstairs to the ground floor' : `go downstairs to the ${ordinal(this.active.cur)} floor`, run: () => this.useStairs(-1, game) });
    } else if (f.idx === 0 && dist(pl.x, pl.y, f.entry.x, f.entry.y) < 34) {
      this.actions.push({ key: 'E', text: 'go out to the street', run: () => this.leave(game) });
    } else if (f.idx === 0 && f.backExit && this.backSpot
      && dist(pl.x, pl.y, f.backExit.x, f.backExit.y) < 32) {
      this.actions.push({ key: 'E', text: 'leave by the back door', run: () => this.leaveBack(game) });
    }

    // A 주택's futon: the only way to make time pass without really
    // waiting. It's only in homes — a hospital ward has the same piece of furniture,
    // but there time is bought at the counter.
    if (f.biz.id === 'home') {
      const bed = f.furni.find((o) => o.type === 'bed'
        && dist(pl.x, pl.y, o.x + o.w / 2, o.y + o.h / 2) < 46);
      if (bed) {
        const to = sleepTarget(game.dayCycle.hour);
        this.actions.push({
          key: 'E',
          text: `sleep until ${clockLabel(to.at)} · ${to.wait.toFixed(0)}h`,
          run: () => this.sleep(game),
        });
      }
    }

    // When the place is closed the counter is dead: no price list and no till. Without this,
    // a 총포상 at three in the morning would be free cash with nobody to defend it.
    if (f.till && f.openNow && dist(pl.x, pl.y, f.till.x, f.till.y) < DESK_REACH) {
      if (f.biz.shop) {
        this.actions.push({ key: 'E', text: `${f.biz.hangul} — see the price list`, run: () => game.shopMenu.show(f, game) });
      }
      if (!f.robbed) {
        this.actions.push({ key: 'F', text: 'rob the till', run: () => this.rob(game) });
      }
    }

    for (const a of this.actions) {
      if (game.input.wasPressed(`Key${a.key}`) && pl.enterCooldown <= 0) {
        pl.enterCooldown = 0.35;
        a.run();
        break;
      }
    }
  }

  /**
   * Sleeping. Moves the clock forward (`dayCycle.advance`, which also turns the
   * weather) and puts the player back on their feet.
   *
   * **It doesn't clear the wanted level, and with three stars you can't sleep at all.** The bed
   * can't be the way out of a siege: if it were, every hunt would
   * end with “I go home and go to bed”. Below three stars a nap
   * is allowed — you find the stars exactly as they were when you come out, because the wanted level
   * inside a building is frozen, not switched off.
   *
   * **And it doesn't heal completely.** The futon was free and restored you as new, which
   * left the 병원 and the pharmacy without a trade: who would buy a
   * ₩14,000 dressing when they can sleep (§6). Now rest goes up to
   * `REST_CAP` and no further — the last third of health is paid for, and it's the only thing
   * that gives the clinic a purpose.
   */
  sleep(game) {
    const dc = game.dayCycle;
    const pl = game.player;
    if (game.wanted.level >= 3) {
      game.hud.toast('With sirens out there you can\'t sleep a wink', 2.6);
      game.audio?.ui('deny');
      return;
    }
    const to = sleepTarget(dc.hour);
    dc.advance(to.wait);
    const cap = pl.maxHp * REST_CAP;
    if (pl.hp < cap) pl.hp = Math.min(cap, pl.hp + to.wait * REST_PER_HOUR);
    game.audio?.ui('open');
    // Solid black for half a second: a door cut (fade 1) isn't enough to say
    // that eight hours have passed.
    this.fade = 2.4;
    pl.enterCooldown = 0.5;
    game.hud.toast(`You slept ${to.wait.toFixed(0)} hours · ${clockLabel(dc.hour)}`, 3);
    // Waking up still in bad shape must be said, or it looks as if the bed is broken.
    if (pl.hp < pl.maxHp - 1) {
      game.hud.toast('Rest only gets you this far: a 병원 has to fix the rest', 3.4);
    }
    // The time is different: the floor must be reread as if we'd just arrived —
    // opening hours, lights and passing crowd.
    this.showFloor(game, this.floor);
    // The bed is the save point of any game that has one: you
    // sleep there on purpose when you've put away something you don't want to lose.
    autosave(game, 'after sleeping');
  }

  /**
   * Robbery. You need a firearm in your fist *or* nobody behind the counter: with
   * bare hands the shop assistant just looks at you, and it's the shortest way to say that the
   * till isn't a pickup on the floor.
   */
  rob(game) {
    const f = this.floor;
    const pl = game.player;
    const keeper = f.people.find((p) => p.role === 'keeper' && !p.dead);
    const armed = !WEAPONS[pl.weapon].melee;
    if (keeper && !armed) {
      game.hud.toast('The clerk won\'t budge: you need something more persuasive', 2.4);
      game.audio?.ui('deny');
      return;
    }
    f.robbed = true;
    pl.money += f.till.cash;
    game.audio?.cash(true);
    this.robbed++;
    game.stats.robberies = (game.stats.robberies || 0) + 1;
    game.hud.toast(`Till emptied: ${won(f.till.cash)}`, 2.6);
    game.wanted.report('rob', game);
    this.alarm(f.till.x, f.till.y, 900, game, pl);
  }

  // --- steal-and-resell --------------------------------------------------------

  /**
   * A vehicle the pawnshop would buy. Two conditions, and both are
   * direction choices: **you drove it yourself** (`hotwired`, written in `updateOutside`),
   * because reselling a stranger's parked car without touching it is a
   * shortcut that empties the game; and **it isn't police property**, which is the first
   * thing anyone tries. The squad car has a plate everybody knows.
   */
  sellable(v) {
    if (!v || v.dead || !v.hotwired) return null;
    if (v.kind === 'police' || v.kind === 'swat' || v.driver === 'cop' || v.crew) return 'cop';
    if (!CAR_VALUE[v.kind]) return null;
    return 'ok';
  }

  /** Price: vehicle type × how battered it is × the neighbourhood's market. */
  vehiclePrice(v, market) {
    const base = CAR_VALUE[v.kind] || 0;
    // A wreck is still worth something (the parts), an intact vehicle isn't worth
    // double a dented one: the range is 0.35-1, not 0-1.
    const cond = 0.35 + 0.65 * clamp(v.hp / (v.maxHp || 1), 0, 1);
    return roundPrice(base * cond * (v.flatTires ? 0.88 : 1) * market.cars);
  }

  /**
   * The 전당포 you're delivering to: the one whose threshold you're on, or the one
   * you've pulled over in front of. Both ways are needed — you arrive with the
   * vehicle and sell through the window, or you get out, hand it over and go in to
   * get paid. It must be open: at night the shutter is down for everyone.
   */
  sellDeskNear(game, atDoor) {
    if (!this.isOpen('pawn', game)) return null;
    if (atDoor && atDoor.biz[0] === 'pawn') return atDoor;
    const v = game.player.vehicle;
    if (game.player.onFoot || !v || Math.abs(v.speed) > 24) return null;
    let best = null;
    let bestD = SELL_REACH;
    for (const s of this.city.shops) {
      if (s.biz[0] !== 'pawn') continue;
      const d = dist(v.x, v.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    }
    return best;
  }

  /** The stationary vehicle nearest the door, among those that can be sold. */
  vehicleAtDoor(shop, game) {
    let best = null;
    let bestD = SELL_REACH;
    let cop = false;
    for (const v of game.vehicles) {
      const d = dist(v.x, v.y, shop.x, shop.y);
      if (d > SELL_REACH || Math.abs(v.speed) > 24) continue;
      const kind = this.sellable(v);
      if (kind === 'cop') { cop = true; continue; }
      if (kind && d < bestD) { bestD = d; best = v; }
    }
    return { v: best, cop };
  }

  /**
   * Sold. The vehicle must vanish **cleanly**, as `main.onVehicleSunk` does with a
   * wreck: if it stayed in `game.vehicles` it would keep running its AI in
   * the middle of the street after being paid for. And the bay must be freed, or that
   * parking space stays taken by a ghost for the rest of the game.
   *
   * `place` is the 전당포's shopfront **or** a territory: both have a
   * `district` and a sign, which is all that's needed here. With `gang` the price
   * goes through the gang's market (the chop shop pays more, see `gangMarket`).
   */
  sellVehicle(v, place, game, gang = null) {
    const m = marketOf(place.district);
    const price = this.vehiclePrice(v, gang ? gangMarket(gang, m) : m);
    game.player.money += price;
    this.sold++;
    game.stats.soldCars = (game.stats.soldCars || 0) + 1;
    if (v.driver === 'player') game.player.exitVehicle(game, true);
    v.dead = true;
    v.deadT = 24;
    v.protect = false;
    if (v.spot) v.spot.taken = false;
    const i = game.vehicles.indexOf(v);
    if (i >= 0) game.vehicles.splice(i, 1);
    game.fx.addSmoke(v.x, v.y, 4, 1.3);
    const sign = gang ? place.hangul : '전당포';
    game.hud.toast(`${sign} — ${won(price)} for the ${VEHICLE_TYPES[v.kind].label}, and you never saw it`, 3.2);
    // The vehicle is already off the list, but the object is still the same: whoever is listening
    // can read the marks placed on it (M5 counts a yard's cars).
    game.emit('vehicleSold', v, place, price);
  }

  // --- the gangs' stall --------------------------------------------------------

  /**
   * A territory's 거래책, if there is one. One of the men on guard is
   * (`pedestrians.spawnTurf`), and is recognisable at a glance by the mark they wear
   * (`render/scene.js`). They aren't invulnerable: with them down the territory stops
   * trading until another one appears.
   *
   * The check on `state` isn't redundant: a man who was provoked and
   * then calmed down goes back to being a passer-by (`updatePed`, case `hostile`), and
   * without this line you'd end up dealing with a guy walking down the
   * middle of the street three blocks away.
   */
  dealerOf(turf) {
    return canDeal(turf, turf.dealer) ? turf.dealer : null;
  }


  /**
   * Dealing with a gang. **Only empty-handed and with no stars**: it's the same
   * threshold `pedestrians.watchTurfs` uses to decide whether to go for you, and from
   * here on that rule is no longer just a way of getting shot — it's the only
   * way into a market the shops don't have.
   *
   * The 철마파 are the exception and buy vehicles: you get there **by driving**, and the
   * key is `F` as at the pawnshop. Their `E`, though, hasn't been mute since
   * §5.31: the price list may be empty, but the **yard** is for sale as
   * everywhere else, and without this line they'd be the only ones who couldn't be bought.
   */
  updateTurf(game) {
    const pl = game.player;
    if (pl.dying) return;
    const reach = pl.onFoot ? DEAL_REACH : SELL_REACH;
    let turf = null;
    let dealer = null;
    let best = reach;
    for (const t of this.city.turfs || []) {
      const d = this.dealerOf(t);
      if (!d) continue;
      const dd = dist(pl.x, pl.y, d.x, d.y);
      if (dd < best) { best = dd; turf = t; dealer = d; }
    }
    if (!turf) return;

    if (turf.gang === 'cheolma') {
      const { v, cop } = this.vehicleAtDoor(dealer, game);
      if (v) {
        const price = this.vehiclePrice(v, gangMarket('cheolma', marketOf(turf.district)));
        this.actions.push({
          key: 'F',
          text: `${turf.hangul} — sell the ${VEHICLE_TYPES[v.kind].label} · ${won(price)}`,
          run: () => this.sellVehicle(v, turf, game, 'cheolma'),
        });
      } else {
        this.actions.push({
          key: 'F',
          text: `${turf.hangul} — they buy wheels, not small talk`,
          run: () => game.hud.toast(`${turf.hangul} — “bring it round the front and stop”${cop ? ', but not a squad car' : ''}`, 2.6),
        });
      }
    }

    if (!pl.onFoot || pl.weapon !== 'fists' || game.wanted.level > 0) return;
    // A stall with nothing on it doesn't open (`ui/shopmenu.js`): at the 철마파 the
    // row is there only until the yard is yours, and at that point the hint
    // disappears by itself instead of opening an empty panel.
    const stock = gangStock(turf, game);
    if (!stock.length) return;
    // As for a shop's door: the player must know *before*
    // pressing `E`, or they find themselves in the car instead of in front of the price list. And they must
    // know *what* they'll find there: at the 철마파 the stall sells nothing, so
    // announcing “stolen cars” would promise a price list that isn't there.
    this.near = turf;
    this.actions.push({
      key: 'E',
      text: turf.gang === 'cheolma' ? `${turf.hangul} — the yard is for sale` : `${turf.hangul} — ${turf.trade}`,
      run: () => game.shopMenu.showStock(gangCounter(turf), () => gangStock(turf, game), game),
    });
  }

  /** Garage: you drive in, pay, and come out clean. */
  updateGarage(dt, game) {
    this.garageT = Math.max(0, this.garageT - dt);
    const pl = game.player;
    if (pl.onFoot || !pl.vehicle || this.garageT > 0) return;
    const v = pl.vehicle;
    for (const g of this.city.garages) {
      if (!pointInRect(v.x, v.y, g)) continue;
      // The respray also has the neighbourhood's price: it's the only piece of
      // market that exists in all seven districts, because there's one garage
      // per district and not one shop (at the port and in the countryside there are none).
      const price = roundPrice(GARAGE_PRICE * marketOf(g.district).goods);
      if (Math.abs(v.speed) > 60) {
        game.hud.toast('도색 — stop in the bay', 1.2);
        return;
      }
      if (pl.money < price) {
        game.hud.toast(`도색 — ${won(price)}, and you don't have it`, 2);
        this.garageT = 3;
        return;
      }
      pl.money -= price;
      this.spent += price;
      this.garageT = 6;
      v.hp = v.maxHp;
      v.dead = false;
      v.flatTires = false;
      v.colorIndex = (v.colorIndex + 1 + Math.floor(Math.random() * (VEHICLE_COLORS.length - 1))) % VEHICLE_COLORS.length;
      game.fx.addSmoke(v.x, v.y, 3, 1.2);
      // Respray and new plates: it's the only way to get the stars off you
      // without waiting, and in fact you pay for it.
      const had = game.wanted.level;
      game.wanted.reset();
      game.police.standDown(game, true);
      game.hud.toast(had > 0 ? `도색 — ${won(price)}: repainted, and nobody is looking for you` : `도색 — ${won(price)}: good as new`, 3);
      return;
    }
  }

  // --- people inside -----------------------------------------------------------

  /**
   * An interior's NPC. It doesn't reuse `pedestrians.updatePed` because that one knows how to navigate
   * a block's pavements: here the room is thirty paces wide and "fleeing"
   * means only one thing, reaching the door and vanishing.
   */
  updateNpc(p, dt, game) {
    const f = this.floor;
    const pl = game.player;
    if (p.dead) {
      p.deadT += dt;
      p.vx = damp(p.vx, 0, 0.12, dt);
      p.vy = damp(p.vy, 0, 0.12, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.spin = damp(p.spin, 0, 0.1, dt);
      return;
    }

    let tx = p.home.x;
    let ty = p.home.y;
    let speed = 0;
    const exit = f.idx === 0
      ? f.entry
      : (f.stairDown ? { x: f.stairDown.x + f.stairDown.w / 2, y: f.stairDown.y + f.stairDown.h + 16 } : f.entry);

    if (p.state === 'hostile' && p.armed) {
      const d = dist(p.x, p.y, pl.x, pl.y);
      const aim = Math.atan2(pl.y - p.y, pl.x - p.x);
      p.fireT -= dt;
      const los = hasLineOfSight(game, p.x, p.y, pl.x, pl.y);
      speed = los && d < 120 ? 0 : p.baseSpeed * 1.3;
      tx = p.x + Math.cos(aim) * (los && d < 90 ? -80 : 80);
      ty = p.y + Math.sin(aim) * (los && d < 90 ? -80 : 80);
      if (los && d < 340 && p.fireT <= 0 && !pl.dying) {
        p.fireT = 0.55 + Math.random() * 0.7;
        p.angle = aim;
        shoot(game, p, WEAPONS.pistol, p.x + Math.cos(aim) * 13, p.y + Math.sin(aim) * 13, aim, { spreadMul: 2.4 });
      }
    } else if (p.state === 'flee' || p.state === 'hostile') {
      speed = p.baseSpeed * 2.2;
      tx = exit.x;
      ty = exit.y;
      if (dist(p.x, p.y, exit.x, exit.y) < 26) {
        p.gone = true;
        return;
      }
    } else if (p.role === 'wander') {
      p.idleT -= dt;
      if (p.idleT <= 0) {
        p.idleT = 2 + Math.random() * 4;
        p.wanderX = p.home.x + (Math.random() - 0.5) * 90;
        p.wanderY = p.home.y + (Math.random() - 0.5) * 70;
      }
      tx = p.wanderX ?? p.home.x;
      ty = p.wanderY ?? p.home.y;
      speed = p.baseSpeed * 0.55;
    } else {
      // At their post: the shop assistant follows you with their eyes, and that's what
      // makes it readable that there's someone behind the counter.
      const d = dist(p.x, p.y, pl.x, pl.y);
      if (d < 200) {
        p.angle = approachAngle(p.angle, Math.atan2(pl.y - p.y, pl.x - p.x), 3 * dt);
      }
      speed = dist(p.x, p.y, p.home.x, p.home.y) > 6 ? p.baseSpeed * 0.6 : 0;
    }

    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 3 && speed > 1) {
      p.vx = damp(p.vx, (dx / d) * speed, 0.07, dt);
      p.vy = damp(p.vy, (dy / d) * speed, 0.07, dt);
    } else {
      p.vx = damp(p.vx, 0, 0.08, dt);
      p.vy = damp(p.vy, 0, 0.08, dt);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const sp = Math.hypot(p.vx, p.vy);
    if (sp > 4) {
      p.angle = approachAngle(p.angle, Math.atan2(p.vy, p.vx), 10 * dt);
      p.animT += sp * dt * 0.2;
    }

    for (const s of f.grid.queryRect(p.x - 22, p.y - 22, 44, 44)) {
      const push = circleRectPush(p.x, p.y, 7, s);
      if (!push) continue;
      p.x += push.nx * push.depth;
      p.y += push.ny * push.depth;
    }
  }

  /**
   * Whoever flees through the door ends up **in the street**, not in the void. Before, they vanished
   * on the threshold and nobody outside noticed: a robbery stayed a
   * private matter between you and a room, and the fleeing shop assistant took nothing with them
   * (§6). Now they really go out, in the middle of the pavement, and whoever is out there
   * notices — the uniform included, which is a pedestrian like the others (§3).
   *
   * It's **the same individual**, moved to another list: creating a new one would break
   * `alarmCaller`'s reference, and chasing the person on the phone outside is
   * precisely what this exit makes possible.
   */
  spillOutside(p, game) {
    const shop = this.active && this.active.shop;
    if (!shop || p.dead) return;
    const list = game.pedSystem?.peds;
    if (!list || list.includes(p)) return;
    // One step beyond the threshold, not on the doormat: you can't stand inside the wall.
    // Staggered sideways, or two fleeing together come out on the same pixel.
    const off = ((p.id % 5) - 2) * 12;
    p.x = shop.x + shop.nx * 30 - shop.ny * off;
    p.y = shop.y + shop.ny * 30 + shop.nx * off;
    p.gone = false;
    p.indoor = false;
    p.home = null;
    p.role = null;
    p.staff = false;
    p.block = null;      // they find it by themselves on the first step (see `updatePed`)
    p.state = 'flee';
    p.panic = 6;
    p.fleeFromX = shop.x;
    p.fleeFromY = shop.y;
    p.vx = shop.nx * 40;
    p.vy = shop.ny * 40;
    list.push(p);
    // The scream goes **after** the move: a sound generated before a snap
    // ends up half of Seoul away and is discarded (§3).
    game.audio?.scream(p.x, p.y, p.voice);
    // Whoever is in the street sees them and gets frightened. `source` null on purpose: someone
    // fleeing isn't an attacker, and passing the player would make every
    // thug on the block hostile over a till emptied two doors away.
    game.pedSystem.alarm(p.x, p.y, 300, game, null);
  }

  /** A shot (or a robbery) inside: whoever can flees, whoever is armed reacts. */
  alarm(x, y, r, game, source) {
    const f = this.floor;
    if (!f) return;
    for (const p of f.people) {
      if (p.dead || p.hostile) continue;
      if (dist(p.x, p.y, x, y) > r) continue;
      if (p.armed && p.role === 'keeper' && source === game.player) {
        p.hostile = true;
        p.state = 'hostile';
        continue;
      }
      p.state = 'flee';
      p.panic = 4;
    }
    if (source === game.player) this.raiseAlarm(f, game);
  }

  // --- silent alarm ------------------------------------------------------------

  /** How long until the phone call, in [0,1]: drawn by `interiorscene`. */
  get alarmFrac() {
    return clamp(this.alarmT / ALARM_DELAY, 0, 1);
  }

  /**
   * Whoever saw doesn't stop you: they go out and phone, and dispatch knows a few
   * seconds later. It's the difference between a robbery and a shoot-out — **a shop assistant
   * already knocked down calls nobody**, so emptying a till without witnesses remains
   * possible, and it's the only way to get away with it.
   *
   * Whoever is armed and shooting at you doesn't phone, they have other things to do: robbing a
   * 총포상 costs a firefight and not a report, robbing a 편의점 the
   * opposite. The preferred witness is the shop assistant — they're the one who knows the number.
   */
  raiseAlarm(f, game) {
    if (this.alarmT > 0) return;
    const witness = f.people.find((p) => !p.dead && !p.hostile && p.role === 'keeper')
      || f.people.find((p) => !p.dead && !p.hostile);
    if (!witness) return;
    this.alarmT = ALARM_DELAY;
    this.alarmCaller = witness;
    witness.calling = true;
    game.hud.toast('A witness has a phone out', 2.8);
  }

  /**
   * The countdown runs **outside too**: walking out of the door doesn't stop a
   * call already under way, and the shop behind you isn't a refuge. It stops in
   * only one way, by knocking down whoever is calling — and if there's anyone else in the room
   * standing, it's their turn. Since whoever flees really goes out into the street
   * (`spillOutside`), that “knocking down” applies on the pavement too: you can
   * chase the witness out of the door, and it's the scene that was missing.
   */
  updateAlarm(dt, game) {
    if (this.alarmT <= 0) return;
    // If you've been knocked down you don't get the report: death clears the wanted level,
    // and a queued call would bring it back to life on the hospital bed.
    if (game.player.dying) {
      this.alarmT = 0;
      this.alarmCaller = null;
      return;
    }
    const caller = this.alarmCaller;
    if (caller && caller.dead) {
      caller.calling = false;
      // Only a room can provide a replacement: if the witness was caught
      // in the street, or the shop is behind you, there's nobody else at the counter.
      const other = this.active
        ? this.floor.people.find((p) => !p.dead && !p.hostile && p !== caller)
        : null;
      if (!other) {
        this.alarmT = 0;
        this.alarmCaller = null;
        game.hud.toast('Nobody had time to call', 2.6);
        return;
      }
      this.alarmCaller = other;
      other.calling = true;
    }
    this.alarmT -= dt;
    if (this.alarmT > 0) return;
    this.alarmT = 0;
    if (this.alarmCaller) this.alarmCaller.calling = false;
    this.alarmCaller = null;
    // Half a robbery: the report alone isn't worth as much as the job, but added
    // to the till's 22 it brings the second star. Getting away with it means leaving
    // nobody standing, or not being found there.
    game.wanted.report('rob', game, { mul: 0.55 });
    game.hud.toast('112 — “robbery in progress”, and they have your address', 3.2);
  }
}

/**
 * The panel's header when the stall is a territory. The panel knows
 * nothing about gangs: it knows how to draw a sign, a trade, a colour and opening hours.
 * Here the sign is the gang's name, the colour is its own (the same as the tag on the
 * ground and the blip on the map) and the opening hours are that there are none.
 */
function gangCounter(turf) {
  return {
    hangul: turf.hangul,
    label: turf.trade,
    accent: turf.color,
    // Where the stall is, instead of opening hours: a gang doesn't close, and the 백호파
    // have more than one yard. Which of the two you managed to reach matters
    // more than a sign with opening hours that don't exist.
    hours: `· ${turf.place.toUpperCase()}`,
    market: marketOf(turf.district),
  };
}

/** A point where a pedestrian fits: no solids, no water, no map edge. */
function freeSpot(x, y, game) {
  const city = game.city;
  if (x < 60 || y < 60 || x > city.w - 60 || y > city.h - 60) return false;
  if (city.isWater(x, y)) return false;
  // 11 px is the player's radius (9) plus two of margin: coming out just barely
  // stuck between two walls is like not coming out.
  for (const s of city.solidGrid.queryRect(x - 26, y - 26, 52, 52)) {
    if (s.vehicleOnly) continue;   // barriers can be crossed on foot
    if (circleRectPush(x, y, 11, s)) return false;
  }
  return true;
}

/**
 * Until what time you sleep: until dawn if you go to bed in the evening or at night, until evening
 * if it's daytime. Two destinations and not a menu of times — the real question someone
 * going to bed in a game asks is just one, “get me to the other half of the day”.
 */
function sleepTarget(hour) {
  const at = hour >= 17.5 || hour < 6 ? 6.5 : 20;
  return { at, wait: (((at - hour) % 24) + 24) % 24 };
}

function drop(list, item) {
  const i = list.indexOf(item);
  if (i >= 0) list.splice(i, 1);
}

function padRect(r, m) {
  return { x: r.x - m, y: r.y - m, w: r.w + m * 2, h: r.h + m * 2 };
}

function ordinal(n) {
  return ['', '1st', '2nd', '3rd'][n] || `${n}th`;
}
