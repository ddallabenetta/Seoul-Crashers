// The characters who must **be there**.
//
// Everything that walks around Seoul is pure streaming: it appears off camera,
// vanishes beyond the ring, and if you go back it isn't the same person — it's another
// pedestrian generated the same way. That's perfectly fine for a crowd, and it doesn't work for anyone who
// has a name: a character waiting for you behind a counter can't vanish because
// you went to fetch the car, nor be recreated alive after you killed them.
//
// The only precedents were the `moored` vehicles (born at boot and never going through
// streaming) and a territory's guards, which are still streaming anyway.
//
// **An actor isn't a new entity**, for the same reason the police
// and NPC life aren't: it's a pedestrian from `game.peds` with `p.actor` written on it.
// What this file owns isn't the pedestrian — it's its **definition**, which
// survives everything: streaming, `clearWorld`, a load.
//
// Three consequences follow, worth knowing before touching it.
//
// **The pedestrian can be lost, the definition can't.** A distant actor is despawned
// like everyone else (with a wider ring, like those involved in a `life.js` event) and
// recreated when the player comes back. That's intended: its position lives in the
// definition, so it comes back **to its place** — which is exactly what someone
// waiting for you behind a counter should do.
//
// **What isn't recreated is death.** `dead` lives on the definition, not on the
// pedestrian, and gets there from the bus (`pedKilled`). A dead actor never reappears, and
// that fact goes into the save.
//
// **A street actor doesn't run inside a building.** There `game.peds` is swapped
// for the floor's people (§3): adding it there would make it appear inside a 노래방.
// Whoever instead *is* inside a building declares it (`indoor`), and then it isn't
// streaming that handles them but the floor: see `populate`.
import { createPed } from './pedestrians.js';

// Beyond this radius nothing is created; streaming's despawn ring is wider,
// and the difference between the two is what stops an actor flickering for someone
// walking around the edge.
const SPAWN_R = 1400;

export class ActorSystem {
  /** @param rng its own generator: an actor must not shift anyone's streaming. */
  constructor(rng) {
    this.rng = rng;
    this.defs = new Map();
  }

  /**
   * Registers a character. `def` is what the pedestrian can't rebuild by itself:
   * where it is, what it looks like, what it's called and what state it's found in.
   *
   *   game.actors.define('chunsik', {
   *     x, y, kind: 'gangster', name: 'Chun-sik', hangul: '춘식',
   *     state: 'idle', angle: Math.PI,
   *   });
   */
  define(id, def) {
    const prev = this.defs.get(id);
    this.defs.set(id, {
      id,
      kind: 'civil',
      // `post` and not `idle`: `idle` is a **pause** and expires on its own, so a
      // character born like that wandered off after a second (already paid for).
      state: 'post',
      angle: 0,
      name: null,
      hangul: null,
      ...def,
      dead: prev ? prev.dead : false,
      ped: null,
    });
    return this.defs.get(id);
  }

  /** An actor's living pedestrian, or `null` (dead, or not yet appeared). */
  get(id) {
    const d = this.defs.get(id);
    if (!d || d.dead) return null;
    const p = d.ped;
    return p && !p.gone && !p.dead ? p : null;
  }

  isDead(id) {
    return !!this.defs.get(id)?.dead;
  }

  /**
   * Killed by the script, not by a bullet. Oh Se-jung falls halfway through the
   * M4 shootout and **must fall even if he isn't on screen at that moment**:
   * his pedestrian may have been despawned while the player was on the other
   * side of the yard, and a death that depends on where you look isn't a death.
   *
   * If the pedestrian is there it really dies — blood, thud, `pedKilled` on the bus, so
   * the definition marks itself dead too; if it isn't, only the definition is marked,
   * which is the only thing that survives anyway (§5.27).
   */
  die(id, game, dx = 0, dy = 1) {
    const d = this.defs.get(id);
    if (!d || d.dead) return false;
    const p = this.get(id);
    if (p && game?.pedSystem) game.pedSystem.kill(p, dx, dy, game, null);
    else d.dead = true;
    return true;
  }

  /** Removes a character entirely: they have left the story, they aren't dead. */
  undefine(id) {
    this.defs.delete(id);
  }

  /**
   * Subscribes to the bus once only. An actor's death comes from there and not from
   * a per-frame check: it is the bus's first real client, and also the reason
   * the bus was written before this file.
   */
  attach(game) {
    game.on('pedKilled', (p) => {
      if (!p?.actor) return;
      const d = this.defs.get(p.actor);
      if (d) d.dead = true;
    });
  }

  /**
   * The characters who are **on this floor**, to add to its people.
   *
   * An interior actor doesn't go through `update`: streaming doesn't reach inside a
   * building, and the floor is rebuilt on every visit (`shops.refreshCrowd`).
   * What *isn't* rebuilt is an actor's pedestrian — it is kept, and
   * so you find the same wounds, the same position and the same body
   * on the floor as on the previous visit, which is the whole point of having a name.
   *
   * `x`/`y` are in **floor-plan** coordinates, not city ones (§3). Whoever doesn't
   * know them in advance — the normal case, since floor plans are generated — passes
   * `place(floor)` and receives them the first time that floor is opened: from then on
   * they stay written in the definition, or the character would move on every visit.
   */
  populate(shopId, level, floor, game) {
    const out = [];
    for (const d of this.defs.values()) {
      if (!d.indoor || d.shop !== shopId || (d.level || 0) !== level) continue;
      // A dead actor stays on the floor like the downed customers (`floor.kept`): it's
      // those who were never there who vanish, not those you left there.
      if (d.dead) { if (d.ped) out.push(d.ped); continue; }
      let p = d.ped;
      if (!p || p.gone) {
        if (d.place && d.x === undefined) Object.assign(d, d.place(floor));
        p = createPed(d.kind, d.x, d.y, this.rng);
        p.actor = d.id;
        p.angle = d.angle;
        p.faceA = d.angle;
        p.state = d.state;
        if (d.look) p.look = d.look;
        p.indoor = true;
        // `staff` keeps a character out of the passing crowd: they don't
        // leave at closing time and aren't found changed on the next visit.
        p.staff = true;
        p.role = d.role || 'keeper';
        p.home = { x: d.x, y: d.y };
        d.ped = p;
      }
      out.push(p);
    }
    return out;
  }

  update(dt, game) {
    // Inside a building `game.peds` is the floor's people: a street actor
    // added there would appear inside the shop.
    if (game.indoors || !this.defs.size) return;
    const pl = game.player;
    for (const d of this.defs.values()) {
      if (d.indoor) continue;
      if (d.dead) { d.ped = null; continue; }
      if (d.ped && !d.ped.gone) continue;
      d.ped = null;
      if (Math.hypot(d.x - pl.x, d.y - pl.y) > SPAWN_R) continue;
      const p = createPed(d.kind, d.x, d.y, this.rng);
      p.actor = d.id;
      p.angle = d.angle;
      p.faceA = d.angle;
      p.state = d.state;
      if (d.look) p.look = d.look;
      // An actor doesn't wander: it stays where the story put it. `home` is its place,
      // and it goes back there by itself if moved — that's what the `post` state reads.
      p.home = { x: d.x, y: d.y };
      d.ped = p;
      game.peds.push(p);
    }
  }

  /** Only what a game has changed: who is dead. The rest is rebuilt. */
  snapshot() {
    const out = {};
    for (const [id, d] of this.defs) if (d.dead) out[id] = 1;
    return out;
  }

  restore(data) {
    for (const d of this.defs.values()) { d.dead = false; d.ped = null; }
    for (const id of Object.keys(data || {})) {
      const d = this.defs.get(id);
      if (d) d.dead = true;
    }
  }

  /** New game: everyone alive, and nobody in the street until they are put back. */
  reset() {
    for (const d of this.defs.values()) { d.dead = false; d.ped = null; }
  }

  /** The world has been emptied: the pedestrians are gone, the definitions aren't. */
  clearPeds() {
    for (const d of this.defs.values()) d.ped = null;
  }
}
