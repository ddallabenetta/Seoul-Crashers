// Saving to localStorage: three slots, holding only what Seoul can't
// rebuild by itself.
//
// The city is born from a fixed seed (`new Rng(20260730)`): roads, buildings,
// shopfronts, garages and territories are identical on every start and don't need
// to be in a file. Nor do traffic and pedestrians, which are pure streaming
// around the player. What has to be written is **only what the player has
// changed**: themselves, the clock, the wanted level, the stats and the few
// things interiors remember (an emptied till stays emptied).
//
// The result is a save of a few kB instead of megabytes, and the size
// doesn't grow with the map. The price is that a change to generation
// **invalidates saves**: that's what `SEED` is for, and a slot with a different
// seed is rejected instead of making the player reappear inside a wall.
import { createVehicle } from '../entities/vehicle.js';
import { REGIONS } from '../world/regions.js';

const AREA_ORIGIN = Object.fromEntries(REGIONS.map((a) => [a.id, a]));

/**
 * Where the game restarts, in world coordinates. A slot written before
 * the single map (§5.25) holds coordinates **local to its region**: a
 * save in Busan said `3000/2000`, which in the new world is a yard in
 * Seoul. The `world` field tells the two formats apart, and the origins do the rest —
 * it's the only way not to throw old saves away.
 */
function worldPoint(data) {
  if (data.world) return { x: data.player.x, y: data.player.y };
  const area = AREA_ORIGIN[data.region];
  if (!area) return { x: data.player.x, y: data.player.y };
  return { x: data.player.x + area.x, y: data.player.y + area.y };
}

export const SLOTS = 3;
/**
 * The autosave slot. **It isn't one of the three manual ones**: an automatic save
 * that overwrites what the player has put aside is a save that
 * makes them lose the game instead of keeping it. Four cards in the list,
 * the last with its own key.
 */
export const AUTO_SLOT = 3;
export const ALL_SLOTS = 4;
/**
 * How many generations the autosave keeps. A single one was a trap the other way round:
 * whoever noticed late that they had taken a wrong turn found the mistake already saved
 * over the moment before they made it. Three cost 2 kB.
 */
export const AUTO_GENS = 3;
/**
 * Version of the **format**, not of the game. It goes up when the shape of the data changes,
 * and each step needs a row in `MIGRATIONS`.
 *
 * Before this revision a slot with a different `v` was **rejected**, which
 * meant one thing only: the first new field anyone added
 * would have wiped everyone's game. The seed, on the other hand, still rejects —
 * there's nothing to migrate there, because a different Seoul makes the saved
 * coordinates meaningless and the player would respawn inside a building.
 */
const VERSION = 6;
const SEED = 20260730;

/**
 * `MIGRATIONS[n]` takes a slot from version `n` to `n+1`. They're applied in
 * sequence, so to add a format you only write **the last step**: whoever
 * comes from three versions ago goes through it by themselves.
 *
 * Rule for whoever writes one: **game state isn't read in here.** A
 * migration works on the data and nothing else — it runs even just to show a
 * slot's row in the list, when that game isn't loaded and never will be.
 */
const MIGRATIONS = {
  // 1 -> 2: the shop counters and the visited floor plans lived in two different
  // places (`shops` and `interiors`); now `ShopSystem` owns them and they're
  // together. Shopfront seals and named characters are also born here, which
  // in an old game simply didn't exist.
  1: (d) => {
    d.shops = {
      robbed: d.shops?.robbed || 0,
      spent: d.shops?.spent || 0,
      sold: d.shops?.sold || 0,
      sealed: {},
      interiors: d.interiors || {},
    };
    delete d.interiors;
    d.actors = {};
    return d;
  },
  // 2 -> 3: the campaign. A slot from before is a game in which the story hadn't
  // started yet, and that's exactly what an empty `story` says —
  // no mission in progress, no panel seen, no fact acquired.
  2: (d) => {
    d.story = { active: null, phase: 0, state: {}, done: [], seen: [], flags: [] };
    return d;
  },
  // 3 -> 4: yards change hands (§5.31). In a game from before nobody
  // had ever changed one, which is exactly what an empty table
  // says: every territory still belongs to the gang it was born with from the seed.
  3: (d) => {
    d.turfs = { owners: {}, pots: {}, held: [], told: false };
    return d;
  },
  // 4 -> 5: `91.45` (§5.32). In a game from before that station didn't
  // exist, so no call has played and none has been lost — which is
  // exactly what three empty fields say. Whoever reloads an old slot
  // finds all twenty-four still ahead of them, and that's as it should be.
  4: (d) => {
    d.kkachi = { done: [], heard: 0, missed: 0 };
    return d;
  },
  // 5 -> 6: the carriable mission object (§5.33). In a game from before
  // there was none to hold in hand or to leave on the ground when dying, which is
  // exactly what two empty fields say. The tail, on the other hand, does **not**
  // go in here: it starts and ends inside a phase, and a phase is resumed from the start
  // (§5.29) — saving halfway through a chase and finding yourself halfway would be
  // the only way to resume a tail without the person being tailed in front of you.
  5: (d) => {
    d.carry = { item: null, dropped: null };
    return d;
  },
};

/**
 * Brings a slot to the current version, or returns `null` if it can't get there.
 * A slot **from the future** (written by a newer version of the game) isn't
 * touched: guessing what it contains is worse than saying “I can't read it”.
 */
function migrate(data) {
  let d = data;
  let guard = 0;
  while (d.v < VERSION) {
    const step = MIGRATIONS[d.v];
    if (!step || guard++ > 32) return null;
    d = step(d);
    d.v += 1;
  }
  return d.v === VERSION ? d : null;
}
// Generation 0 keeps the historical key: whoever updates the game finds their
// autosave where it was, not an empty slot.
const KEY = (i, gen = 0) =>
  (i === AUTO_SLOT ? (gen ? `seoul.save.auto.${gen}` : 'seoul.save.auto') : `seoul.save.${i}`);
const AUTO_KEY = 'seoul.autosave';
// How often the timed autosave fires, in game seconds.
const AUTO_EVERY = 240;
// How long to wait before retrying when the moment isn't right (stars
// on you, almost dead): retrying every frame would mean asking
// `localStorage` sixty times a second for the whole chase.
const AUTO_RETRY = 20;

/**
 * localStorage isn't always there: in private browsing on some browsers
 * access throws an exception instead of returning null. The game must run
 * anyway, without saves.
 */
function store() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

// --- reading the state --------------------------------------------------------

/**
 * A snapshot of the game. Inside a shop the **shopfront** is recorded, not the
 * floor-plan coordinates: those are numbers from 200-470 px which in the city all fall
 * in the north-west corner of the map (it's the same trap as
 * `wanted.add`). You reload in the street, in front of the door you came in by.
 */
export function snapshot(game) {
  const pl = game.player;
  const door = game.indoors && game.shops.active ? game.shops.active.shop : null;
  const metroExit = game.metro?.inside ? game.metro.outside : null;
  const v = pl.vehicle;
  // **Each system serialises itself.** This file no longer knows what's inside
  // a player, a clock or a shop: it knows where to put it. Whoever adds some state
  // adds it in their own `snapshot()` and touches nothing here — which is why
  // `ShopSystem` already did it by itself for the emptied tills.
  const player = pl.snapshot();
  // The only thing decided by *whoever saves* and not by the player: inside a shop the
  // **shopfront** is recorded, not the floor-plan coordinates. Those are numbers from
  // 200-470 px which in the city all fall in the north-west corner of the map.
  if (door) { player.x = door.x; player.y = door.y; }
  else if (metroExit) { player.x = metroExit.x; player.y = metroExit.y; }
  return {
    v: VERSION,
    seed: SEED,
    region: game.areaAt?.(pl.x, pl.y)?.id || 'korea',
    // Stamps the format: from here on the coordinates are already world ones.
    world: true,
    at: Date.now(),
    time: game.time,
    player,
    // The vehicle is saved as a description, not as an object: on reload a new
    // one is born under the player. Saving the vehicle list
    // would mean saving half the city to get back the car you were driving.
    vehicle: v ? { kind: v.kind, colorIndex: v.colorIndex, hp: v.hp, flatTires: !!v.flatTires } : null,
    clock: game.dayCycle.snapshot(),
    wanted: game.wanted.snapshot(),
    stats: { ...game.stats, districts: [...game.stats.districts] },
    shops: game.shops.snapshot(),
    // The yards that have changed hands, and the envelopes not yet collected. It's
    // the only place where the save holds a piece of **city** instead
    // of a piece of player, and it's here because the seed can't rebuild it (§5.31).
    turfs: game.turfs.snapshot(),
    actors: game.actors.snapshot(),
    // How far you've got in the story. The death count the 병원 and M12 read
    // **isn't here**: it's `stats.deaths`, which the save has always carried and which is
    // already the same number — having two would mean having one wrong.
    story: game.missions.snapshot(),
    // 까치's calls already played and the two counts. The second (`heard`) is one
    // of the three conditions for ending C, so it's game state in every
    // respect and not a convenience counter (§5.32).
    kkachi: game.kkachi.snapshot(),
    // What you hold in hand and what you left on the ground when dying
    // (§5.33). It sits next to the story because it belongs to the story: outside a
    // mission nobody carries anything.
    carry: game.carry.snapshot(),
    // The points placed on the map: a planned route isn't redone on every load.
    waypoints: game.waypoints?.snapshot(),
  };
}

/** The two lines the slot list shows without loading anything. */
export function describe(data, game) {
  // Since §5.25 there's a single map: the place is always read from the coordinates.
  const regionId = data.region || 'seoul';
  const p = worldPoint(data);
  const d = game.city.districtAt(p.x, p.y);
  const regionNames = { seoul: '서울 Seoul', busan: '부산 Busan', jeju: '제주 Jeju' };
  const h = data.clock.t / (24 * 60) * 24;
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return {
    place: d ? `${d.hangul} ${d.name}` : (regionNames[regionId] || '서울 Seoul'),
    clock: `Day ${data.clock.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    money: data.player.money,
    stars: data.wanted.level,
    at: new Date(data.at),
  };
}

// --- writing the state --------------------------------------------------------

/**
 * Puts the game back as it was. The order matters: first the surrounding world is emptied
 * (traffic, pedestrians, police, explosives), then the player is moved, and only
 * at the end is it repopulated — the other way round you'd find yourself with the traffic
 * of the place you were in before loading.
 */
export function apply(game, data) {
  const pl = game.player;
  if (game.indoors) game.leaveInterior();

  // The surrounding world: what isn't protected goes. It's the same emptying
  // a new game does, and it's in `Game` because the world is its own (§5.21).
  game.clearWorld();

  // Each system restores itself (see `snapshot`). The order matters for
  // one thing only: actors go **after** `clearWorld`, which has just removed their
  // pedestrians from the street, and before repopulating.
  pl.restore(data.player);
  const at = worldPoint(data);
  pl.x = at.x;
  pl.y = at.y;
  // Since §5.41 Busan and Jeju have another shape: an older save may have
  // left the player where there's now sea. On foot they're put back at the nearest
  // stop; aboard a boat (kind `boat`, `ferry`, `patrol`) the water is fine as it is.
  if (!data.vehicle || !['boat', 'ferry', 'patrol'].includes(data.vehicle.kind)) {
    if (game.city.isWater(pl.x, pl.y)) {
      let best = null;
      let bd = Infinity;
      for (const s of game.city.transitStations || []) {
        const d = (s.arrivalX - pl.x) ** 2 + (s.arrivalY - pl.y) ** 2;
        if (d < bd) { bd = d; best = s; }
      }
      if (best) { pl.x = best.arrivalX; pl.y = best.arrivalY; }
    }
  }
  game.dayCycle.restore(data.clock);
  game.wanted.restore(data.wanted);
  game.shops.restore(data.shops);
  game.turfs.restore(data.turfs, game);
  // **Before the actors.** Re-entering a phase means re-running its
  // `prepare`, which is where that mission's characters are
  // *defined*: the other way round, `actors.restore` would write the deaths onto definitions
  // that don't exist yet and whoever was dead would be back behind the counter.
  // **Before `missions.restore`**: re-entering a phase means setting it up again,
  // and a phase waiting for the sheets on the ground must find them already on the ground.
  game.carry.restore(data.carry);
  game.missions.restore(data.story, game);
  game.actors.restore(data.actors);
  game.kkachi.restore(data.kkachi);
  game.waypoints?.restore(data.waypoints);

  const districts = new Set(data.stats.districts);
  Object.assign(game.stats, data.stats, { districts });
  game.time = data.time;

  // The vehicle being driven is reborn under the player. `protect` is given to it
  // by `onEnterVehicle`, which doesn't run here: without it, streaming can take it
  // away while the player is inside.
  if (data.vehicle) {
    const v = createVehicle(data.vehicle.kind, pl.x, pl.y, pl.angle, data.vehicle.colorIndex);
    v.hp = data.vehicle.hp;
    v.flatTires = data.vehicle.flatTires;
    v.level = pl.level || 0;
    v.driver = 'player';
    v.awake = true;
    v.protect = true;
    v.lightsOn = game.isNight;
    game.vehicles.push(v);
    pl.vehicle = v;
    pl.onFoot = false;
  }

  pl.district = game.city.districtAt(pl.x, pl.y);
  game.camera.snapTo(pl.x, pl.y);
  game.hud.showDistrict(pl.district);
  game.traffic.prewarm(game, 40, 18);
  game.pedSystem.prewarm(game, 40);
  // The grids are rebuilt every frame but the first one after loading
  // comes *after* the player's collisions: without this you can be born
  // inside a car that has just been spawned (§4).
  game.vehicleGrid.rebuild(game.vehicles);
  game.pedGrid.rebuild(game.peds);
}

// --- slots --------------------------------------------------------------------

export function readSlot(i, gen = 0) {
  const ls = store();
  if (!ls) return null;
  try {
    const raw = ls.getItem(KEY(i, gen));
    if (!raw) return null;
    const data = JSON.parse(raw);
    // A different seed means another Seoul: the saved coordinates no longer
    // mean anything and the player would respawn inside a building. It's
    // the only reason left to **throw away** a slot: the format, on the other hand, is
    // updated, and whoever comes from an old version goes through `migrate`.
    if (data.seed !== SEED) return null;
    return migrate(data);
  } catch {
    return null;
  }
}

export function writeSlot(i, game) {
  const ls = store();
  if (!ls) return false;
  try {
    ls.setItem(KEY(i), JSON.stringify(snapshot(game)));
    return true;
  } catch {
    return false;
  }
}

export function clearSlot(i, gen = 0) {
  const ls = store();
  if (!ls) return false;
  try {
    ls.removeItem(KEY(i, gen));
    return true;
  } catch {
    return false;
  }
}

/** How many slots are taken, autosave included. */
export function usedSlots() {
  let n = 0;
  for (let i = 0; i < ALL_SLOTS; i++) if (readSlot(i)) n++;
  return n;
}

/** The most recently written slot: it's the one “Continue” reopens. −1 if there is none. */
export function latestSlot() {
  let best = -1;
  let at = -1;
  for (let i = 0; i < ALL_SLOTS; i++) {
    const d = readSlot(i);
    if (d && d.at > at) { at = d.at; best = i; }
  }
  return best;
}

/** A slot's label in the list. */
export function slotLabel(i) {
  return i === AUTO_SLOT ? 'AUTO' : `SLOT ${i + 1}`;
}

// --- autosave -----------------------------------------------------------------
//
// §5.15 had chosen not to have one, for a good reason: “an autosave that
// fires by itself while you have four stars on you is a trap”. That's still true,
// and it's why the autosave here doesn't fire *whenever it likes* but only where
// the game is at a point you can restart from — and it can be switched off.

export function autosaveOn() {
  try {
    return window.localStorage?.getItem(AUTO_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setAutosave(v) {
  try {
    window.localStorage?.setItem(AUTO_KEY, v ? '1' : '0');
  } catch { /* no localStorage: it stays on for this session and that's all */ }
  return !!v;
}

export function toggleAutosave() {
  return setAutosave(!autosaveOn());
}

/**
 * Is the moment right? The conditions are all the same one: **only a point
 * you can restart from is saved**. With stars on you you'd reload inside
 * the chase, dying you'd reload one step from death, and with the
 * cuffs tightening you'd reload under arrest.
 */
export function canAutosave(game) {
  if (!autosaveOn() || !game.started) return false;
  if (game.player.dying || game.player.hp <= 25 || game.arrest?.active) return false;
  if (game.wanted.level > 0) return false;
  return !(game.police && game.police.bustProgress > 0);
}

/**
 * Shifts the history: generation 0 becomes 1, 1 becomes 2, and the
 * oldest goes. The strings are moved instead of keeping a cursor
 * somewhere — two 0.7 kB copies every four minutes — and in return
 * generation 0 is **always** the most recent, with no index to save, to
 * re-read and to keep in line with what's actually in the browser.
 */
function rotateAuto() {
  const ls = store();
  if (!ls) return;
  try {
    for (let g = AUTO_GENS - 1; g > 0; g--) {
      const prev = ls.getItem(KEY(AUTO_SLOT, g - 1));
      if (prev === null) ls.removeItem(KEY(AUTO_SLOT, g));
      else ls.setItem(KEY(AUTO_SLOT, g), prev);
    }
  } catch { /* quota full: the history is lost, not the save that follows */ }
}

/** Writes the automatic slot, if the moment is right. `reason` ends up in the toast. */
export function autosave(game, reason) {
  if (!canAutosave(game)) return false;
  rotateAuto();
  const ok = writeSlot(AUTO_SLOT, game);
  game.autoT = AUTO_EVERY;
  if (ok) {
    game.hud.toast(`Autosave · ${reason}`, 2);
    game.audio?.ui('move');
  }
  return ok;
}

/**
 * The timed autosave. The other three call points are events (the bed,
 * the hospital, the cell) and already know they're a good moment; this is the only one
 * that has to ask itself, and when the answer is no it retries later instead of
 * skipping the round.
 */
export function tickAutosave(dt, game) {
  if (game.autoT === undefined) game.autoT = AUTO_EVERY;
  game.autoT -= dt;
  if (game.autoT > 0) return;
  game.autoT = AUTO_RETRY;
  autosave(game, 'on the street');
}
