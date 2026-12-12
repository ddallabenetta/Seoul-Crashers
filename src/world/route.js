// The route to the blip: A* on the road graph, and the rule for when to redo it.
//
// The graph was already there (`world/roadgraph.js`) but **nobody had ever searched it for a
// path**: traffic chooses at every junction and the police go greedily towards the
// target (§3), which is all a pursuer needs. A route to
// *show*, on the other hand, must really get there, and on a grid with a river and
// two coasts inside it the greedy approach slips into dead ends and stays there.
//
// The cost is small by construction: the graph of the whole of Korea is under
// a thousand nodes, and with the closed set each one is expanded at most once. The real
// cost isn't the A*, it's **how often it is redone**: the three thresholds below
// are what keep recalculation to two or three times a second while
// driving, and to zero while standing still talking.
import { dist } from '../core/math.js';

/** Minimum seconds between two calculations. Below that, keep what there is. */
const RECALC = 0.4;
/** Px travelled by the player that make the route stale. */
const MOVED = 45;
/** Px of blip movement: below this, it is the same place. */
const TARGET_MOVED = 12;

/** Min priority queue: two parallel arrays, no allocation per node. */
class Heap {
  constructor() { this.id = []; this.f = []; }
  get size() { return this.id.length; }
  clear() { this.id.length = 0; this.f.length = 0; }

  push(id, f) {
    const ids = this.id, fs = this.f;
    let i = ids.length;
    ids.push(id); fs.push(f);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (fs[p] <= fs[i]) break;
      const ti = ids[p]; ids[p] = ids[i]; ids[i] = ti;
      const tf = fs[p]; fs[p] = fs[i]; fs[i] = tf;
      i = p;
    }
  }

  pop() {
    const ids = this.id, fs = this.f;
    const top = ids[0];
    const lastId = ids.pop();
    const lastF = fs.pop();
    const n = ids.length;
    if (n > 0) {
      ids[0] = lastId; fs[0] = lastF;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= n) break;
        const r = l + 1;
        const c = r < n && fs[r] < fs[l] ? r : l;
        if (fs[c] >= fs[i]) break;
        const ti = ids[c]; ids[c] = ids[i]; ids[i] = ti;
        const tf = fs[c]; fs[c] = fs[i]; fs[i] = tf;
        i = c;
      }
    }
    return top;
  }
}

export class RouteGuide {
  constructor(city) {
    this.city = city;
    /** The path in world coordinates: player, the junctions, the blip. */
    this.points = [];
    /** A copy of the marker it points to, or `null`. */
    this.target = null;
    /** Path length in world px: the map writes it in metres. */
    this.length = 0;
    /** True when the roads don't get there: Jeju, or a blip in the middle of the sea. */
    this.direct = false;
    this.t = RECALC;
    this._fromX = 0;
    this._fromY = 0;
    this._heap = new Heap();
    this._gen = 0;
  }

  clear() {
    this.points.length = 0;
    this.target = null;
    this.length = 0;
    this.direct = false;
  }

  /**
   * The blip to reach: the player's active point if there is one, otherwise the
   * nearest mission marker.
   */
  pick(game) {
    const wp = game.waypoints?.active();
    if (wp) return { id: `wp:${wp.n}`, x: wp.x, y: wp.y, color: wp.color, label: `Waypoint ${wp.n}` };
    let best = null;
    let bd = Infinity;
    for (const mk of game.markers || []) {
      if (mk.route === false) continue;
      const d = dist(game.player.x, game.player.y, mk.x, mk.y);
      if (d < bd) { bd = d; best = mk; }
    }
    return best;
  }

  update(dt, game) {
    this.t += dt;
    // Inside a building the player's coordinates are those of the floor plan, and in the
    // city they fall in the north-west corner (§3): a route calculated from there
    // would start from Gimpo. The one from when you went in stays, which is also the one
    // you need as soon as you come out.
    if (game.indoors) return;
    const mk = this.pick(game);
    if (!mk) {
      if (this.target) this.clear();
      return;
    }
    const p = game.player;
    const moved = dist(p.x, p.y, this._fromX, this._fromY);
    const changed = !this.target
      || this.target.id !== mk.id
      || dist(this.target.x, this.target.y, mk.x, mk.y) > TARGET_MOVED;
    const stale = changed || this.points.length < 2 || moved > MOVED;
    if (!stale) return;
    // A new blip is traced at once: half a second of delay on a phase change
    // is noticeable. The rest goes through the threshold.
    if (!changed && this.t < RECALC) return;
    this.build(game, mk);
  }

  build(game, mk) {
    const p = game.player;
    this.t = 0;
    this._fromX = p.x;
    this._fromY = p.y;
    this.target = { id: mk.id, x: mk.x, y: mk.y, color: mk.color, label: mk.label };

    const pts = this.points;
    pts.length = 0;
    pts.push({ x: p.x, y: p.y });

    const graph = this.city.graph;
    const chain = graph
      ? this.solve(graph, graph.nearestNode(p.x, p.y), graph.nearestNode(mk.x, mk.y))
      : null;
    this.direct = !chain;
    if (chain) {
      // The first node may be the junction just passed and the last the one
      // beyond the door: two backward segments that show up very clearly on a map
      // and look like a routing error.
      if (chain.length > 1 && dist(p.x, p.y, chain[1].x, chain[1].y) < dist(chain[0].x, chain[0].y, chain[1].x, chain[1].y)) {
        chain.shift();
      }
      const n = chain.length;
      if (n > 1 && dist(mk.x, mk.y, chain[n - 2].x, chain[n - 2].y) < dist(chain[n - 1].x, chain[n - 1].y, chain[n - 2].x, chain[n - 2].y)) {
        chain.pop();
      }
      for (const nd of chain) pts.push({ x: nd.x, y: nd.y });
    }
    pts.push({ x: mk.x, y: mk.y });

    let px = 0;
    for (let i = 1; i < pts.length; i++) px += dist(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
    this.length = px;
  }

  /**
   * A* between two nodes. The four buffers are indexed by `node.id` and live
   * as long as the object: the generation (`gen`) marks them valid instead of zeroing them,
   * so a calculation never touches a thousand cells to rewrite ten.
   *
   * Returns `null` when the destination is in another component of the graph — Jeju
   * has no edge reaching it (§3), and it is right for the map to say so
   * with a straight line instead of inventing a road.
   *
   * `avoid` (optional) is an edge that cannot be taken again from the start node:
   * the police use it, as they start from the node *ahead of* the squad car and can't go back
   * along the road they are coming from. `into` (optional) is an array in which to write the
   * *ids* of the path's nodes instead of returning the nodes. `side` (≥ 1) multiplies the
   * length of non-arterial edges: pursuers prefer wide streets (§5.44).
   */
  solve(graph, start, goal, avoid = null, into = null, side = 1) {
    if (!start || !goal) return null;
    const nodes = graph.nodes;
    const n = nodes.length;
    if (!this._g || this._g.length !== n) {
      this._g = new Float64Array(n);
      this._from = new Int32Array(n);
      this._seen = new Int32Array(n);
      this._closed = new Int32Array(n);
      this._gen = 0;
    }
    const g = this._g, from = this._from, seen = this._seen, closed = this._closed;
    const gen = ++this._gen;
    const open = this._heap;
    open.clear();

    g[start.id] = 0;
    from[start.id] = -1;
    seen[start.id] = gen;
    open.push(start.id, dist(start.x, start.y, goal.x, goal.y));

    while (open.size) {
      const cur = open.pop();
      if (closed[cur] === gen) continue;
      closed[cur] = gen;
      if (cur === goal.id) {
        // `into`: an array of **ids** supplied by the caller is filled, without allocating the
        // chain of nodes (the police ask for a path per squad car every second).
        if (into) {
          into.length = 0;
          for (let id = cur; id >= 0; id = from[id]) into.push(id);
          into.reverse();
          return into;
        }
        const chain = [];
        for (let id = cur; id >= 0; id = from[id]) chain.push(nodes[id]);
        chain.reverse();
        return chain;
      }
      const node = nodes[cur];
      const base = g[cur];
      for (const o of node.out) {
        // `avoid`: don't leave the start node along that edge (no U-turn).
        if (o.edge === avoid && cur === start.id && node.out.length > 1) continue;
        // `out` looks at the edge from its own end: with `dir` 1 the other end is `b`.
        const nb = o.dir > 0 ? o.edge.b : o.edge.a;
        if (closed[nb] === gen) continue;
        const ng = base + (o.edge.arterial ? o.edge.len : o.edge.len * side);
        if (seen[nb] === gen && g[nb] <= ng) continue;
        seen[nb] = gen;
        g[nb] = ng;
        from[nb] = cur;
        open.push(nb, ng + dist(nodes[nb].x, nodes[nb].y, goal.x, goal.y));
      }
    }
    return null;
  }
}
