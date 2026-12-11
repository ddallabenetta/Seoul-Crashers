// The game's event bus.
//
// It wasn't needed until the campaign: facts about the world were reported through eight fixed
// callbacks on `Game` (`onPedKilled`, `onVehicleDestroyed`, …), called from thirteen
// places scattered across `vehicle.js`, `player.js`, `pedestrians.js` and `shops.js`. With
// twelve missions, five phases each and two conditions per phase you get about a
// hundred triggers: written that way they would become a hundred `if`s
// inside `main.js`, which today is the file that holds everything together and must know
// nothing about the story.
//
// The same events are needed **twice**: by the missions and by Kkachi's table,
// whose predicates include “the first time X happens”. One single place they
// pass through, and the two subscribe instead of rummaging through the game state
// every frame.
export class Events {
  constructor() {
    this.map = new Map();
  }

  /** Returns the unsubscribe function: handy for a phase that ends. */
  on(name, fn) {
    let list = this.map.get(name);
    if (!list) this.map.set(name, (list = []));
    list.push(fn);
    return () => this.off(name, fn);
  }

  once(name, fn) {
    const off = this.on(name, (...args) => { off(); fn(...args); });
    return off;
  }

  off(name, fn) {
    const list = this.map.get(name);
    if (!list) return;
    const i = list.indexOf(fn);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) this.map.delete(name);
  }

  /**
   * We iterate over a **copy**: a subscriber that unsubscribes while being called
   * is the normal case (a mission phase that closes on the very event it was
   * waiting for), and without the copy the subscriber behind it would be skipped.
   *
   * One subscriber's exception must not stop the frame. A badly written mission
   * trigger would shut the game down mid-chase, and the culprit would be
   * unreadable: here it shows in the console and the world keeps turning.
   */
  emit(name, ...args) {
    const list = this.map.get(name);
    if (!list || !list.length) return;
    for (const fn of list.slice()) {
      try {
        fn(...args);
      } catch (err) {
        console.error(`[events] "${name}" threw an exception:`, err);
      }
    }
  }

  /** How many subscribers an event has: only used by tests and the debug panel. */
  count(name) {
    return this.map.get(name)?.length || 0;
  }

  clear() {
    this.map.clear();
  }
}
