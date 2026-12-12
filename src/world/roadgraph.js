// Road graph: nodes at junctions, edges along segments, lanes and traffic lights.
// Korea drives on the right: in a system with y pointing down, the “right” vector
// of a direction (dx,dy) is (-dy, dx).
import { SpatialGrid } from '../core/spatial.js';

// Amber is a safety interval, not a capacity lever: it stays fixed and
// green takes whatever is left, so the cycle length is a single knob.
export const SIGNAL_CYCLE = 15.5;
const YELLOW = 1;
const GREEN = (SIGNAL_CYCLE - YELLOW * 2) / 2;

export function laneCount(edge) {
  return edge.arterial ? 2 : 1;
}

// `lane` can be fractional: it is the slide of a lane change (§5.34).
export function laneOffset(edge, lane) {
  if (edge.arterial) return 18 + 36 * lane;
  return 19;
}

/** Point on a lane: s = distance travelled in the direction of travel. */
export function lanePoint(edge, dir, lane, s, out = {}) {
  const off = laneOffset(edge, lane);
  if (dir > 0) {
    out.x = edge.ax + edge.dx * s - edge.dy * off;
    out.y = edge.ay + edge.dy * s + edge.dx * off;
    out.angle = edge.angle;
  } else {
    out.x = edge.bx - edge.dx * s + edge.dy * off;
    out.y = edge.by - edge.dy * s - edge.dx * off;
    out.angle = edge.angle + Math.PI;
  }
  return out;
}

/** Light phase: 'v' if vertical traffic has green. */
export function signalAxis(node, time) {
  const p = (time + node.tOffset) % SIGNAL_CYCLE;
  if (p < GREEN) return 'v';
  if (p < GREEN + YELLOW) return 'v-yellow';
  if (p < GREEN * 2 + YELLOW) return 'h';
  return 'h-yellow';
}

export function canPass(node, axis, time) {
  if (!node.signal) return true;
  const ph = signalAxis(node, time);
  if (axis === 'v') return ph === 'v' || ph === 'v-yellow';
  return ph === 'h' || ph === 'h-yellow';
}

/**
 * An axis's red for cars, as seen by whoever crosses that axis on foot (§5.36).
 * `left` = seconds of red remaining (0 if cars are moving), `wait` = in how many
 * seconds red starts if they are moving now, `pass` = how long the window in which
 * they move lasts. It is the same phase as `canPass`: amber counts as a go for cars.
 */
export function trafficRed(node, axis, time) {
  const p = (time + node.tOffset) % SIGNAL_CYCLE;
  const from = axis === 'h' ? GREEN + YELLOW : 0;
  const to = axis === 'h' ? SIGNAL_CYCLE : GREEN + YELLOW;
  const pass = to - from;
  if (p >= from && p < to) return { left: 0, wait: to - p, pass };
  return { left: p < from ? from - p : SIGNAL_CYCLE - p + from, wait: 0, pass };
}

export function buildRoadGraph(city) {
  const { vLines, hLines } = city;
  const nodes = [];
  const edges = [];
  const idOf = new Map(); // "vi,hi" -> node

  for (let vi = 0; vi < vLines.length; vi++) {
    for (let hi = 0; hi < hLines.length; hi++) {
      const v = vLines[vi];
      const h = hLines[hi];
      const node = {
        id: nodes.length,
        x: v.c,
        y: h.c,
        vi, hi,
        vWidth: v.width,
        hWidth: h.width,
        arterial: v.arterial && h.arterial,
        signal: v.arterial || h.arterial,
        tOffset: ((vi * 7 + hi * 11) % 8) * (SIGNAL_CYCLE / 8),
        // Junction reservation: which axis is crossing it and since when.
        // Without this, at junctions without lights nobody gives way and traffic
        // gridlocks itself within a few seconds.
        claimAxis: null,
        claimT: -99,
        out: [],
      };
      nodes.push(node);
      idOf.set(`${vi},${hi}`, node);
    }
  }

  const addEdge = (na, nb, axis, arterial, width) => {
    const dxRaw = nb.x - na.x;
    const dyRaw = nb.y - na.y;
    const len = Math.hypot(dxRaw, dyRaw);
    if (len < 1) return;
    const edge = {
      id: edges.length,
      a: na.id, b: nb.id,
      ax: na.x, ay: na.y, bx: nb.x, by: nb.y,
      dx: dxRaw / len, dy: dyRaw / len,
      len,
      angle: Math.atan2(dyRaw, dxRaw),
      axis,
      arterial,
      width,
    };
    edges.push(edge);
    na.out.push({ edge, dir: 1, angle: edge.angle });
    nb.out.push({ edge, dir: -1, angle: edge.angle + Math.PI });
  };

  // Vertical edges. `l.on[j]` says whether the line really exists between cross street
  // j and j+1: after superblocks, offsets and the river many stretches are missing.
  for (let vi = 0; vi < vLines.length; vi++) {
    const v = vLines[vi];
    for (let hi = 0; hi < hLines.length - 1; hi++) {
      if (!v.on[hi]) continue;
      addEdge(idOf.get(`${vi},${hi}`), idOf.get(`${vi},${hi + 1}`), 'v', v.arterial, v.width);
    }
  }

  // Horizontal edges
  for (let hi = 0; hi < hLines.length; hi++) {
    const h = hLines[hi];
    for (let vi = 0; vi < vLines.length - 1; vi++) {
      if (!h.on[vi]) continue;
      addEdge(idOf.get(`${vi},${hi}`), idOf.get(`${vi + 1},${hi}`), 'h', h.arterial, h.width);
    }
  }

  // A node where only one axis passes is not a junction: it's a point in the middle of the
  // street. Leaving it a traffic light would make cars stop for no reason.
  for (const n of nodes) {
    if (!n.signal) continue;
    let hasV = false, hasH = false;
    for (const o of n.out) {
      if (o.edge.axis === 'v') hasV = true;
      else hasH = true;
    }
    n.signal = hasV && hasH;
  }

  return graphFromParts(nodes, edges, city.w, city.h);
}

/**
 * Finalises a graph: discards isolated nodes, indexes the edges and gives the graph its
 * methods. Kept separate from the grid construction because Busan and Jeju (`netgen.js`)
 * build nodes and edges from free-form layouts, not from a lattice of lines.
 */
export function graphFromParts(nodes, edges, w, h) {
  // Discard isolated nodes (they can appear at the river's edges).
  const usable = nodes.filter((n) => n.out.length > 0);

  // Spatial index of the edges: traffic streaming must quickly find
  // the streets near the player, not rummage through the whole city.
  const edgeGrid = new SpatialGrid(w, h, 320);
  for (const e of edges) {
    edgeGrid.insertRect({
      x: Math.min(e.ax, e.bx) - 20,
      y: Math.min(e.ay, e.by) - 20,
      w: Math.abs(e.bx - e.ax) + 40,
      h: Math.abs(e.by - e.ay) + 40,
      edge: e,
    });
  }

  const graph = {
    nodes,
    usableNodes: usable,
    edges,
    edgeGrid,
    nodeById: (id) => nodes[id],

    /** Edges intersecting a square neighbourhood of the given point. */
    edgesNear(x, y, r, out = []) {
      const hits = edgeGrid.queryRect(x - r, y - r, r * 2, r * 2);
      out.length = 0;
      for (const h of hits) out.push(h.edge);
      return out;
    },

    /** Random edge with direction and lane, for traffic spawning. */
    randomLane(rng) {
      const edge = rng.pick(edges);
      const dir = rng.chance(0.5) ? 1 : -1;
      const lane = rng.int(0, laneCount(edge) - 1);
      return { edge, dir, lane };
    },

    /** Next edge at a junction: avoids U-turns, prefers going straight. */
    nextLane(node, fromEdge, rng) {
      const opts = node.out.filter((o) => o.edge !== fromEdge);
      if (opts.length === 0) {
        const back = node.out.find((o) => o.edge === fromEdge);
        return back ? { edge: back.edge, dir: back.dir } : null;
      }
      const inAngle = fromEdge.axis;
      const straight = opts.filter((o) => o.edge.axis === inAngle);
      const pool = straight.length && rng.chance(0.62) ? straight : opts;
      const o = rng.pick(pool);
      return { edge: o.edge, dir: o.dir };
    },

    nearestNode(x, y) {
      let best = usable[0];
      let bd = Infinity;
      for (const n of usable) {
        const d = (n.x - x) ** 2 + (n.y - y) ** 2;
        if (d < bd) { bd = d; best = n; }
      }
      return best;
    },
  };

  return graph;
}
