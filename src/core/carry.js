// The object carried in your hand.
//
// The three tokens in M2 were three boxes in a notebook (§5.29): you couldn't see them
// on you and you couldn't lose them. Fine for a shopping list, not fine
// for **the two sheets from pier 7**, which are the evidence Act I turns on and
// which the player carries across half the port, under fire.
//
// There is only one difference between the two, and it is all in here: **a carried
// object can be lost**. Dying or getting arrested leaves it on the ground where you were,
// and whoever wants it back goes back for it. Nobody confiscates it — the uniform takes
// your arsenal (§5.16), not a cargo manifest — and it never vanishes: disappearing
// would be a failure with nowhere to go and put it right.
//
// **There is one at a time**, like the blip and like tailing. A mission that
// wanted two would need an inventory, and this game doesn't have one.
import { dist } from './math.js';

/** How far away it can be picked up from: like a ground pickup (`pickups.js`). */
const REACH = 30;

export class CarrySystem {
  constructor() {
    this.item = null;      // what you are holding, or `null`
    this.dropped = null;   // { item, x, y }: what was left on the ground
    this._x = 0;
    this._y = 0;
  }

  /**
   * Both defeats drop what you are holding. It subscribes to
   * `respawn` and `busted` — the same two used to resume a phase — but the
   * spot where it falls is **not** where the player is at that moment: by then they are
   * already in a ward or a cell. It is the last good spot they were seen at, which
   * this system keeps updated every frame for this one line.
   */
  attach(game) {
    const fall = () => this.fall(game);
    game.on('respawn', fall);
    game.on('busted', fall);
  }

  has(id) {
    return !!this.item && (!id || this.item.id === id);
  }

  /** Picked up. `item` is `{ id, label, hangul }` — what is needed to write it out. */
  take(game, item) {
    this.item = item;
    this.dropped = null;
    game.hud.toast(`Carrying: ${item.label}`, 2.8);
    game.audio?.pickup('weapon');
    return item;
  }

  /** Delivered, or no longer needed. It isn't a loss: it simply disappears. */
  clear() {
    this.item = null;
    this.dropped = null;
  }

  /**
   * The nearest dry, clear spot to (x, y). Whoever dies on a boat drops the crate
   * **on the shore**, not in the middle of the bay: an object nobody can pick up is not a loss, it is
   * a mission with no way out (M10, §5.43). On land it returns the spot itself.
   */
  landNear(game, x, y) {
    const city = game.city;
    const wet = (px, py) => (city.isNavigable ? city.isNavigable(px, py) : city.isWater?.(px, py));
    if (!wet(x, y)) return { x, y };
    const free = (px, py) => !wet(px, py)
      && !(city.solidGrid?.queryCircle(px, py, 18) || []).some((o) => px > o.x - 14 && px < o.x + o.w + 14 && py > o.y - 14 && py < o.y + o.h + 14);
    for (let r = 40; r <= 2400; r += 40) {
      const n = Math.max(12, Math.round(r / 18));
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (free(px, py)) return { x: px, y: py };
      }
    }
    return { x, y };
  }

  fall(game) {
    if (!this.item) return;
    const at = this.landNear(game, this._x, this._y);
    this.dropped = { item: this.item, x: at.x, y: at.y };
    this.item = null;
    game.hud.toast(`${this.dropped.item.label} — left behind where you were`, 4);
  }

  update(dt, game) {
    const pl = game.player;
    // The last good spot: outside a building (inside, the coordinates are
    // those of the floor plan — §3) and still standing.
    if (!game.indoors && !pl.dying) {
      this._x = pl.x;
      this._y = pl.y;
    }
    const d = this.dropped;
    if (!d || game.indoors || pl.dying || !pl.onFoot) return;
    if (dist(pl.x, pl.y, d.x, d.y) > REACH) return;
    this.take(game, d.item);
  }

  /** The save stores what you are holding and what you have lost. */
  snapshot() {
    return { item: this.item, dropped: this.dropped };
  }

  restore(data) {
    this.item = data?.item || null;
    this.dropped = data?.dropped || null;
  }

  reset() {
    this.item = null;
    this.dropped = null;
  }
}
