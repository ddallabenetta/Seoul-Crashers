// Overpass: a road that crosses over another without touching it (§5.53).
//
// The graph stays flat: the two roads cross without a shared node, and
// that's enough for traffic and A* not to connect them. What the graph doesn't know,
// each entity carries with it: `level` (0 on the ground, 1 on the upper road) and
// `lz`, the height it is at right now. Two things touch only if their `lz` values are
// close (`sameLevel`): that's how a car on the deck passes over the one
// running underneath. You can only climb from the foot of the ramp, along the road; from the side the
// ramp is an embankment that pushes back, and up there the parapets keep you in.

export const DECK_Z = 40;        // deck height above the road below
// Length of each ramp. The maximum gradient (~9.6%) is what a tractor
// (accel 105) can still climb: at 14% it got stuck halfway.
const RAMP = 520;
const STEP = 10;                 // below this height the ramp can also be climbed from the side
const PAD = 26;                  // clearance on either side of the lower carriageway
const FLAT = 30;                 // level deck beyond the clearance
const SAMPLE = 16;               // step of the overpass polyline
const LEVEL_GAP = 16;            // height difference beyond which two things don't touch

// A straight ramp with two parabolic transitions: the maximum gradient is 1/(1-EASE)
// times the average, against 1.5 for a smoothstep.
const EASE = 0.2;
const smooth = (t) => {
  if (t < EASE) return t * t / (2 * EASE * (1 - EASE));
  if (t > 1 - EASE) return 1 - (1 - t) * (1 - t) / (2 * EASE * (1 - EASE));
  return (t - EASE / 2) / (1 - EASE);
};

function cumLen(pts) {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return s;
}

function pointAt(pts, cum, s) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i];
  const t = Math.max(0, Math.min(1, (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function segX(p, q, r, s) {
  const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
  const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/**
 * Every point where the `upper` polyline crosses over `lower`, as ready-made overpasses.
 * A crossing too close to one end of the upper road is skipped: the
 * ramp wouldn't fit.
 */
export function findOverpasses(upper, lower, opts = {}) {
  const out = [];
  const cu = cumLen(upper.pts);
  for (let i = 0; i < upper.pts.length - 1; i++) {
    for (let j = 0; j < lower.pts.length - 1; j++) {
      const a = upper.pts[i], b = upper.pts[i + 1], c = lower.pts[j], d = lower.pts[j + 1];
      const hit = segX(a, b, c, d);
      if (!hit) continue;
      const ux = (b.x - a.x), uy = (b.y - a.y), ul = Math.hypot(ux, uy) || 1;
      const lx = (d.x - c.x), ly = (d.y - c.y), ll = Math.hypot(lx, ly) || 1;
      const sin = Math.abs(ux * ly - uy * lx) / (ul * ll);
      const cos = Math.abs(ux * lx + uy * ly) / (ul * ll);
      if (sin < 0.35) continue; // almost parallel: not a crossing to bridge
      const sc = cu[i] + hit.t * ul;
      const half = (lower.width / 2 + PAD) / sin + (upper.width / 2) * cos / sin + FLAT;
      const s0 = sc - half - RAMP;
      const s1 = sc + half + RAMP;
      if (s0 < 0 || s1 > cu[cu.length - 1]) continue;
      out.push(makeOverpass(upper, lower, cu, sc, half, s0, s1, sin, opts));
    }
  }
  return out;
}

function makeOverpass(upper, lower, cu, sc, half, s0, s1, sin, opts) {
  const pts = [];
  for (let s = s0; s < s1 + SAMPLE * 0.5; s += SAMPLE) {
    const ss = Math.min(s, s1);
    const p = pointAt(upper.pts, cu, ss);
    pts.push({ x: p.x, y: p.y, s: ss, h: 0, nx: 0, ny: 0 });
  }
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // “Right” normal of the upper road (y pointing down), as in roadgraph.
    pts[k].nx = -(b.y - a.y) / l;
    pts[k].ny = (b.x - a.x) / l;
  }
  const ov = {
    id: opts.id || 'cavalcavia',
    name: opts.name || 'Cavalcavia',
    pts, s0, s1, sc, half,
    deckZ: DECK_Z,
    hw: upper.width / 2,
    width: upper.width,
    arterial: !!upper.arterial,
    lowerHalf: lower.width / 2 + PAD,
    lower: [],
    x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity,
  };
  for (const p of pts) p.h = profile(ov, p.s);
  const pad = ov.hw + 40;
  for (const p of pts) {
    ov.x0 = Math.min(ov.x0, p.x - pad); ov.y0 = Math.min(ov.y0, p.y - pad);
    ov.x1 = Math.max(ov.x1, p.x + pad); ov.y1 = Math.max(ov.y1, p.y + pad);
  }
  // Of the lower road, only the stretch passing through the box is needed.
  for (let j = 0; j < lower.pts.length; j++) {
    const p = lower.pts[j];
    if (p.x > ov.x0 - 300 && p.x < ov.x1 + 300 && p.y > ov.y0 - 300 && p.y < ov.y1 + 300) ov.lower.push({ x: p.x, y: p.y });
  }
  // Piers: one on each side of the lower carriageway, plus one in the median if it's wide.
  ov.piers = [];
  const off = [-(ov.lowerHalf - 6), ov.lowerHalf - 6];
  if (lower.width >= 120) off.push(0);
  for (const o of off) {
    const sp = sc + o / sin;
    const p = pointAt(upper.pts, cu, sp);
    ov.piers.push({ x: p.x, y: p.y, h: profile(ov, sp), s: sp });
  }
  return ov;
}

/** Deck height at a distance `s` along the upper road. */
export function profile(ov, s) {
  if (s <= ov.s0 || s >= ov.s1) return 0;
  const t = s < ov.sc ? (s - ov.s0) / RAMP : (ov.s1 - s) / RAMP;
  return DECK_Z * smooth(Math.min(1, t));
}

export function overpassAt(list, x, y) {
  if (!list) return null;
  for (const ov of list) {
    if (x >= ov.x0 && x <= ov.x1 && y >= ov.y0 && y <= ov.y1) return ov;
  }
  return null;
}

const _L = { s: 0, d: 0, h: 0, nx: 0, ny: 0 };

/** Where a point is relative to the upper road: `s` along it, `d` to the side, `h` height there. */
export function locate(ov, x, y, out = _L) {
  const pts = ov.pts;
  let bd = Infinity;
  let bk = 0, bt = 0;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    const ex = b.x - a.x, ey = b.y - a.y;
    const l2 = ex * ex + ey * ey || 1;
    let t = ((x - a.x) * ex + (y - a.y) * ey) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dd = (a.x + ex * t - x) ** 2 + (a.y + ey * t - y) ** 2;
    if (dd < bd) { bd = dd; bk = k; bt = t; }
  }
  const a = pts[bk], b = pts[bk + 1];
  const nx = a.nx + (b.nx - a.nx) * bt, ny = a.ny + (b.ny - a.ny) * bt;
  const px = a.x + (b.x - a.x) * bt, py = a.y + (b.y - a.y) * bt;
  out.s = a.s + (b.s - a.s) * bt;
  out.d = (x - px) * nx + (y - py) * ny;
  out.nx = nx;
  out.ny = ny;
  // Beyond the ends of the polyline the ramp is over.
  const beyond = (bk === 0 && bt === 0) || (bk === pts.length - 2 && bt === 1);
  out.h = beyond ? 0 : profile(ov, out.s);
  return out;
}

const _D = { d: 0, ux: 0, uy: 0 };
function lowerDist(ov, x, y) {
  const pts = ov.lower;
  let bd = Infinity, bx = x, by = y;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1];
    const ex = b.x - a.x, ey = b.y - a.y;
    const l2 = ex * ex + ey * ey || 1;
    let t = ((x - a.x) * ex + (y - a.y) * ey) / l2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = a.x + ex * t, qy = a.y + ey * t;
    const dd = (qx - x) ** 2 + (qy - y) ** 2;
    if (dd < bd) { bd = dd; bx = qx; by = qy; }
  }
  const d = Math.sqrt(bd);
  _D.d = d;
  _D.ux = d > 0.01 ? (x - bx) / d : 0;
  _D.uy = d > 0.01 ? (y - by) / d : 0;
  return _D;
}

/**
 * Updates an entity's `level` and `lz`. `deckHint` is true for something following an edge of the
 * upper road and aligned with it (a traffic car spawned halfway along the deck):
 * without it, it would appear on the ground inside the embankment and be spat out sideways.
 * Returns the overpass it is on, or `null`.
 */
export function updateLevel(list, e, deckHint = false) {
  const ov = overpassAt(list, e.x, e.y);
  if (!ov) {
    e.level = 0;
    e.lz = 0;
    return null;
  }
  const L = locate(ov, e.x, e.y);
  const ad = Math.abs(L.d);
  if (L.h <= 0) e.level = 0;
  else if (e.level === 1) {
    // Off the road surface: either you came down from the foot of the ramp, or you flew off.
    if ((ad > ov.hw && L.h < STEP) || ad > ov.hw + 8) e.level = 0;
  } else if (ad <= ov.hw && (L.h < STEP || deckHint)) {
    e.level = 1;
  }
  e.lz = e.level === 1 ? L.h : 0;
  return ov;
}

const _P = { nx: 0, ny: 0, depth: 0 };

/**
 * Push for a circle of radius `r` at the given level: the parapets for whoever is on top,
 * the embankment and the bridge abutments for whoever is underneath. `null` if it touches nothing.
 */
export function levelPush(ov, level, x, y, r) {
  const L = locate(ov, x, y);
  if (L.h < STEP) return null;
  const ad = Math.abs(L.d);
  const sg = L.d < 0 ? -1 : 1;
  if (level === 1) {
    const over = ad - (ov.hw - r);
    if (over <= 0) return null;
    _P.nx = -sg * L.nx; _P.ny = -sg * L.ny; _P.depth = over;
    return _P;
  }
  if (ad >= ov.hw + r) return null;
  const D = lowerDist(ov, x, y);
  if (D.d < ov.lowerHalf) {
    // Under the deck: you can pass, but the bridge abutments are a wall.
    const over = D.d - (ov.lowerHalf - r);
    if (over <= 0) return null;
    _P.nx = -D.ux; _P.ny = -D.uy; _P.depth = over;
    return _P;
  }
  _P.nx = sg * L.nx; _P.ny = sg * L.ny; _P.depth = ov.hw + r - ad;
  return _P;
}

/** Two things touch only at the same height (on the ground, or both on the deck). */
export function sameLevel(a, b) {
  return Math.abs((a.lz || 0) - (b.lz || 0)) < LEVEL_GAP;
}

/** Deck height difference between two points, for the gradient physics of whoever is on top. */
export function deckRise(ov, x0, y0, x1, y1) {
  const h0 = locate(ov, x0, y0).h;
  return locate(ov, x1, y1).h - h0;
}

/**
 * The upper road without the overpass stretch, in two pieces: it is what the
 * terrain paints. The scene draws the raised stretch as a volume.
 */
export function splitAround(pts, gaps) {
  const cu = cumLen(pts);
  const total = cu[cu.length - 1];
  const keep = [];
  let from = 0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    keep.push([from, a]);
    from = b;
  }
  keep.push([from, total]);
  return keep.filter(([a, b]) => b - a > 1).map(([a, b]) => {
    const out = [pointAt(pts, cu, a)];
    for (let i = 0; i < pts.length; i++) if (cu[i] > a && cu[i] < b) out.push({ x: pts[i].x, y: pts[i].y });
    out.push(pointAt(pts, cu, b));
    return out;
  });
}
