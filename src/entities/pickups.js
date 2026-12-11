// Ground pickups: weapons, ammo and medkits in yards, alleys and the
// forecourts of the piers, plus — much more sparsely — the headlands of the fields and the ends
// of the port's piers (`placeRural`). They respawn after a while instead of vanishing
// for ever.
import { SpatialGrid } from '../core/spatial.js';
import { WEAPONS, WEAPON_ORDER } from './weapons.js';

const RESPAWN = 55;
const REACH = 26;

export const PICKUP_KINDS = {
  bat:     { kind: 'bat', weapon: 'bat', label: 'bat', color: '#c9a24a' },
  katana:  { kind: 'katana', weapon: 'katana', label: 'katana', color: '#dfe6ef' },
  pistol:  { kind: 'pistol', weapon: 'pistol', ammo: 34, label: 'pistol', color: '#8fb6e8' },
  shotgun: { kind: 'shotgun', weapon: 'shotgun', ammo: 14, label: 'shotgun', color: '#e8785a' },
  smg:     { kind: 'smg', weapon: 'smg', ammo: 90, label: 'SMG', color: '#e8a04a' },
  rifle:   { kind: 'rifle', weapon: 'rifle', ammo: 75, label: 'assault rifle', color: '#a0e85a' },
  sniper:  { kind: 'sniper', weapon: 'sniper', ammo: 8, label: 'sniper rifle', color: '#5ad2e8' },
  minigun: { kind: 'minigun', weapon: 'minigun', ammo: 180, label: 'minigun', color: '#ffd23f' },
  molotov: { kind: 'molotov', weapon: 'molotov', ammo: 5, label: 'molotov', color: '#ff7a2f' },
  grenade: { kind: 'grenade', weapon: 'grenade', ammo: 5, label: 'grenades', color: '#8fbf6a' },
  mine:    { kind: 'mine', weapon: 'mine', ammo: 3, label: 'mines', color: '#c33a33' },
  ammo:    { kind: 'ammo', label: 'ammo', color: '#c9a24a' },
  health:  { kind: 'health', heal: 45, label: 'medkit', color: '#e8595e' },
};

// Distribution: medkits are common, heavy weaponry is rare, and the sniper
// rifle and the minigun turn up once in a while — one yard in ~42.
// The draw is `rng.pick`, that is **a single** rng call: lengthening or
// reordering this table changes which weapons come out but moves nothing else
// in the world (see HANDOFF, determinism).
const TABLE = [
  'health', 'health', 'health', 'ammo', 'ammo', 'ammo', 'ammo',
  'pistol', 'pistol', 'bat', 'smg', 'smg', 'shotgun', 'shotgun',
  'molotov', 'molotov', 'grenade', 'katana', 'rifle', 'mine', 'sniper', 'minigun',
];

// Outside the city you find other stuff, and it isn't a detail of colour: a minigun in
// a farmyard makes no sense, a hunting pump-action in a barn does. The two country
// tables are also the shortest way of saying that rural Seoul isn't the
// empty version of the urban one, it's a different place.
// The assault rifle is the biggest prize found here, and that's fitting: from the
// countryside, the heavy piece is the one that crosses the border, not the one a
// sniper buys. The 저격총 and the minigun stay city and port goods — partly
// because the fence pays well for them, and pickups respawn.
const RURAL_TABLE = [
  'health', 'health', 'ammo', 'ammo', 'ammo',
  'shotgun', 'shotgun', 'shotgun', 'rifle', 'rifle', 'bat', 'molotov',
];

// The piers get whatever arrives in a container: explosives and handguns,
// and now and then something that isn't sold in any shop at all.
const PIER_TABLE = [
  'health', 'ammo', 'ammo', 'pistol', 'smg', 'smg', 'shotgun',
  'grenade', 'mine', 'molotov', 'minigun',
];

export class PickupSystem {
  constructor(city, rng) {
    this.city = city;
    this.items = [];
    this.grid = new SpatialGrid(city.w, city.h, 300);
    this._q = [];
    this.place(rng);
  }

  /**
   * Nobody picks up a holdall inside a wall: you see it poking out from under
   * a silo and there's no way to reach it. In the city it doesn't happen — yards are
   * empty by construction — but in the countryside the edge of a field runs under a
   * greenhouse and under a barn.
   */
  freeSpot(x, y) {
    for (const s of this.city.solidGrid.queryCircle(x, y, 14)) {
      if (x > s.x - 6 && x < s.x + s.w + 6 && y > s.y - 6 && y < s.y + s.h + 6) return false;
    }
    return true;
  }

  /**
   * Like `add`, but for pickups that **must** be there: if the chosen spot is
   * walled in, it searches around instead of giving up. It's for the three in front of the
   * safehouse — the molotov fell inside the corner of a building, and stayed
   * unreachable for three development phases without anyone noticing.
   */
  addNear(kind, x, y) {
    if (this.freeSpot(x, y)) return this.add(kind, x, y);
    for (let r = 24; r <= 96; r += 24) {
      for (let a = 0; a < 8; a++) {
        const px = x + Math.cos((a / 8) * 6.2832) * r;
        const py = y + Math.sin((a / 8) * 6.2832) * r;
        if (this.freeSpot(px, py)) return this.add(kind, px, py);
      }
    }
    return this.add(kind, x, y);
  }

  /**
   * Everything back on the ground. Pickups don't go into the save — that
   * they reappear by themselves is already their normal behaviour — but loading a
   * game must not leave empty the yards emptied in the previous one.
   */
  reset() {
    for (const it of this.items) {
      it.taken = false;
      it.t = 0;
    }
  }

  add(kind, x, y) {
    const item = { spec: PICKUP_KINDS[kind], x, y, taken: false, t: 0 };
    this.items.push(item);
    this.grid.insertRect({ x: x - 16, y: y - 16, w: 32, h: 32, item });
    return item;
  }

  /** A holdall now and then in enclosed yards: they are the places nobody passes through. */
  place(rng) {
    for (const b of this.city.blocks) {
      for (const y of b.yards) {
        if (y.stairs || y.w < 44 || y.h < 44) continue;
        if (!rng.chance(0.4)) continue;
        const kind = rng.pick(TABLE);
        const px = y.x + y.w * rng.range(0.25, 0.75);
        const py = y.y + y.h * rng.range(0.25, 0.75);
        // The rng is drawn anyway, even when the spot is discarded: the
        // draw of the yards must stay the tested one.
        if (this.freeSpot(px, py)) this.add(kind, px, py);
      }
    }
    // Three guaranteed ones in front of the safehouse: the first try must not depend on
    // luck, and the molotov is the quickest way to see what stage C does.
    const s = this.city.spawn;
    this.addNear('bat', s.x + 44, s.y + 26);
    this.addNear('ammo', s.x + 20, s.y + 58);
    this.addNear('molotov', s.x + 62, s.y + 58);
    // At the end, and not inside the loop above: that way the urban pickups stay
    // exactly as before even now that the rng is drawn more often.
    this.placeRural(rng);
  }

  /**
   * Countryside and piers. **The density is much lower than in the city**, and not out of
   * laziness: the countryside is empty by design, and a self-service among the paddies
   * would take away the only thing it has — that you go there on purpose. In the city we draw on
   * one yard in two and a yard is a hundred paces wide; here we draw on one field
   * in three and a field is two hundred and fifty wide, that is **an order of magnitude
   * less per square metre**.
   *
   * The spots aren't new: they are a field's headland (`block.fields`, the
   * edge where the tractor goes, not the middle of the paddy) and the end of a pier
   * (`city.piers`), which is also the only prize for whoever gets there by boat.
   */
  placeRural(rng) {
    for (const b of this.city.blocks) {
      if (b.type !== 'rural' || !b.fields) continue;
      for (const f of b.fields) {
        if (f.w < 70 || f.h < 70) continue;
        if (!rng.chance(0.32)) continue;
        // On the edge, not in the middle: inside a flooded paddy a holdall
        // would float, and the player reaches it by walking along the ditch.
        const edge = rng.chance(0.5);
        const x = f.x + (edge ? f.w * rng.range(0.1, 0.9) : rng.chance(0.5) ? 8 : f.w - 8);
        const y = f.y + (edge ? (rng.chance(0.5) ? 8 : f.h - 8) : f.h * rng.range(0.1, 0.9));
        if (this.freeSpot(x, y)) this.add(rng.pick(RURAL_TABLE), x, y);
      }
    }
    for (const p of this.city.piers || []) {
      // The port's piers are a destination — you get there on purpose, by boat or by driving
      // the whole seafront — and almost always pay out; the landings on the Han are on
      // everybody's way and rarely pay out, or they would become a row of vending machines.
      if (!rng.chance(p.river ? 0.3 : 0.85)) continue;
      // Out to sea: the end of the pier is the point furthest from the quay,
      // and that's where what doesn't go through customs is unloaded.
      const t = p.river ? 0.5 : rng.range(0.08, 0.28);
      const x = p.x + p.w * t;
      const y = p.y + p.h / 2;
      if (this.freeSpot(x, y)) this.add(rng.pick(PIER_TABLE), x, y);
    }
  }

  update(dt, game) {
    const pl = game.player;
    for (const hit of this.grid.queryCircle(pl.x, pl.y, 240, this._q)) {
      const it = hit.item;
      if (it.taken) continue;
      if (!pl.onFoot || pl.dying) continue;
      if ((pl.x - it.x) ** 2 + (pl.y - it.y) ** 2 > REACH * REACH) continue;
      if (this.collect(it, game)) {
        it.taken = true;
        it.t = RESPAWN;
      }
    }
    for (const it of this.items) {
      if (!it.taken) continue;
      it.t -= dt;
      if (it.t <= 0) it.taken = false;
    }
  }

  collect(it, game) {
    const pl = game.player;
    const s = it.spec;
    if (s.heal) {
      if (pl.hp >= pl.maxHp) return false;
      pl.heal(s.heal);
      game.hud.toast(`${s.label} +${s.heal}`, 1.4);
      game.audio?.pickup('heal');
      return true;
    }
    if (s.weapon) {
      pl.giveWeapon(s.weapon, s.ammo || 0);
      game.hud.toast(s.ammo ? `${s.label} · ${s.ammo} rounds` : s.label, 1.6);
      game.audio?.pickup('weapon');
      return true;
    }
    // Ammo box: refills the weapon in hand, or the first one that needs it.
    // Explosives are left out: a box that refills grenades would be a
    // grenade factory, and there are 42 yards.
    const order = [pl.weapon, ...WEAPON_ORDER];
    for (const id of order) {
      const spec = WEAPONS[id];
      if (!spec || spec.infinite || spec.thrown) continue;
      if (pl.giveAmmo(id, Math.round(spec.maxAmmo * 0.28))) {
        game.hud.toast(`${spec.label} ammo`, 1.4);
        game.audio?.pickup('ammo');
        return true;
      }
    }
    return false;
  }

  /** Pickups visible in the given rectangle, for the rendering pass. */
  visible(view, out = []) {
    out.length = 0;
    for (const hit of this.grid.queryRect(view.x, view.y, view.w, view.h, this._q)) {
      if (!hit.item.taken) out.push(hit.item);
    }
    return out;
  }
}
