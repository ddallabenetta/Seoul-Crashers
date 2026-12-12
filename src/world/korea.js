// Seoul Crashers' Korea is **a single map**. Seoul, Busan and Jeju are no
// longer three mutually exclusive worlds: they're three portions of the same
// coordinate space, laid out as they really are (Seoul to the north-west, Busan to the
// south-east, Jeju offshore, to the south), connected by the Gyeongbu motorway and separated
// by the sea where the sea really is.
//
// The three generators stay intact and keep working in local coordinates:
// here the **data** (buildings, blocks, grid, graph) are translated into world
// space, while the few fields their geographic functions read by reference are
// left **local** (`piers`, `river`, `coastAt`, `w`, `h`).
// It's the only way to reuse each region's `isWater` and `elevationAt` without
// rewriting them: the composite functions below convert world → local and
// delegate. Translating those fields too would silently break them.
import { Rng } from '../core/rng.js';
import { SpatialGrid } from '../core/spatial.js';
import { generateCity } from './citygen.js';
import { DISTRICTS as SEOUL_DISTRICTS } from './districts.js';
import { expandSeoul } from './seoul_expansion.js';
import { createBusanCity, BUSAN_WORLD, SEAM } from './busan.js';
import { createJejuCity } from './jeju.js';
import { chaikin, resample } from './netgen.js';
import { addCampagna, makeBiomes, paeseAt, PAESI } from './campagna.js';

// Size of the unified world. The three cities keep the size they had;
// what's added is the corridor's countryside and the southern sea.
export const KOREA = { w: 16800, h: 24000 };

// The origins respect the real orientations: Busan is south-east of Seoul, Jeju
// is south-west of Busan and detached from the mainland. The distances are
// compressed — like everything else in the game, where 12 px are a metre — but the
// relationships stay readable on a map.
export const AREAS = [
  { id: 'seoul', name: 'Seoul', hangul: '서울', x: 0, y: 0 },
  { id: 'busan', name: 'Busan', hangul: '부산', x: 9600, y: 10400 },
  { id: 'jeju', name: 'Jeju', hangul: '제주', x: 3200, y: 17800 },
];

// The Gyeongbu motorway's y in the corridor: it lies between Seoul's south edge
// (7200) and Busan's north edge (10400), that is in open countryside.
const EXPRESSWAY_Y = 9200;
const EXPRESSWAY_W = 144;
// Width (px) of the altitude blend between a city's edge and the countryside
// relief. 560 was enough for a plain; on Seoul's east side, which drops
// 100 px in 300, it made a wall.
const EDGE_BLEND = 1300;
// Blend (px) between a village's level ground and the relief around it (§5.52).
const PIANO_PAESE = 800;

const sm = (t) => { const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function hashNoise(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = sm(x - xi);
  const v = sm(y - yi);
  const a = hashNoise(xi, yi, s);
  const b = hashNoise(xi + 1, yi, s);
  const c = hashNoise(xi, yi + 1, s);
  const d = hashNoise(xi + 1, yi + 1, s);
  const top = a + (b - a) * u;
  const bot = c + (d - c) * u;
  return top + (bot - top) * v;
}

// ---------------------------------------------------------------------------
// TRANSLATION
// ---------------------------------------------------------------------------

/**
 * Moves everything the game *draws and queries* about a region into world
 * space. It doesn't touch `piers`, `river`, `coastAt`, `waterX/quayX`, `w/h`:
 * they're the references the region's geographic closures read on every
 * call, and they stay in local coordinates by construction (see the header).
 * The `WeakSet` is needed because the object graph is full of aliases — a block's
 * courtyard is also one of its `yards`, a gang's territory is the
 * courtyard it's painted on — and moving one twice would send it elsewhere.
 */
function shiftCity(city, dx, dy) {
  const seen = new WeakSet();
  const mv = (o) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (typeof o.x === 'number') o.x += dx;
    if (typeof o.y === 'number') o.y += dy;
  };
  const mvAll = (arr) => { for (const o of arr || []) mv(o); };

  mvAll(city.buildings);
  mvAll(city.props);
  mvAll(city.landmarks);
  mvAll(city.hospitals);
  mvAll(city.stations);
  mvAll(city.shops);
  mvAll(city.runways);
  mvAll(city.taxiways);
  mvAll(city.aprons);
  mvAll(city.helipads);
  mvAll(city.airSpots);
  mvAll(city.boatSpots);
  mvAll(city.stairs);
  mvAll(city.crosswalks);
  mvAll(city.intersections);
  mv(city.spawn);

  for (const b of city.blocks || []) {
    mv(b);
    mvAll(b.yards);
    mvAll(b.alleys);
    mvAll(b.fields);
    mv(b.courtyard);
  }
  for (const t of city.turfs || []) { mv(t); t.cx += dx; t.cy += dy; }
  for (const g of city.garages || []) { mv(g); g.cx += dx; g.cy += dy; mv(g.door); }
  for (const s of city.transitStations || []) {
    mv(s);
    if (typeof s.arrivalX === 'number') { s.arrivalX += dx; s.arrivalY += dy; }
  }
  for (const e of city.metroEntrances || []) {
    mv(e);
    if (typeof e.approachX === 'number') { e.approachX += dx; e.approachY += dy; }
  }

  // `marks` travels with `segments`: they're the same coordinates along the line.
  // Forgetting one of the two leaves the markings where the city *was*, that is
  // scattered in the middle of the countryside and over the sea, without a pixel of asphalt underneath.
  for (const l of city.vLines || []) {
    l.c += dx;
    for (const s of l.segments) { s[0] += dy; s[1] += dy; }
    for (const m of l.marks || []) { m[0] += dy; m[1] += dy; }
  }
  for (const l of city.hLines || []) {
    l.c += dy;
    for (const s of l.segments) { s[0] += dx; s[1] += dx; }
    for (const m of l.marks || []) { m[0] += dx; m[1] += dx; }
  }

  for (const n of city.graph.nodes) { n.x += dx; n.y += dy; }
  for (const e of city.graph.edges) { e.ax += dx; e.ay += dy; e.bx += dx; e.by += dy; }
}

/**
 * The stretches on which the markings must be drawn: between one junction and the next,
 * not from one end of the line to the other. Before, the renderer derived them by reading `on[]` with
 * the index of the perpendicular — information that stops making sense
 * as soon as three cities' grids end up in the same array. They're computed here,
 * while the indices are still the region's, and then travel with the
 * line like its `segments`.
 */
function buildLaneMarks(city) {
  const axis = (lines, perp) => {
    for (const l of lines) {
      // `netgen`'s lines (Busan, Jeju) already carry their `marks`.
      if (!l.on && l.marks) continue;
      l.marks = [];
      if (!l.on) { for (const [a, b] of l.segments) l.marks.push([a, b]); continue; }
      for (let j = 0; j < l.on.length && j < perp.length - 1; j++) {
        if (!l.on[j]) continue;
        const a = perp[j].c + perp[j].width / 2;
        const b = perp[j + 1].c - perp[j + 1].width / 2;
        if (b > a) l.marks.push([a, b]);
      }
    }
  };
  axis(city.vLines, city.hLines);
  axis(city.hLines, city.vLines);
}

// ---------------------------------------------------------------------------
// GEOGRAPHY OUTSIDE THE CITIES
// ---------------------------------------------------------------------------
// Outside the three rectangles there's no generator: there's a hand-written
// coastline profile. The same rule as Seoul's outline applies (§3, “the shape
// of the city is a field”): downstream nobody knows anything about shapes, only
// this mask is read. The curves are chosen so that they match the cities'
// edges — a coast that strays by a thousand pixels shows up at once as a cut.

function makeGeography(seoul) {
  const seoulCoastEnd = seoul.coastAt(seoul.h - 1);
  const busan = AREAS[1];
  const hanMid = (seoul.river.y0 + seoul.river.y1) / 2;
  const hanHalf = (seoul.river.y1 - seoul.river.y0) / 2;

  // West coast: it picks up exactly Seoul's shoreline where the capital's map
  // ends, then goes south, widening.
  const westCoast = (y) => seoulCoastEnd + 1000 * sm((y - seoul.h) / 6500)
    + 280 * Math.sin((y - seoul.h) / 950);
  // South coast: the peninsula ends here, and below there's only the sea that
  // separates the mainland from Jeju.
  const southCoastBase = (x) => 14200 + 1900 * sm((x - 1500) / 11000) + 400 * Math.sin(x / 1600 + 0.7);
  // South of Busan it's all sea: the city's mask has water on its bottom edge, and
  // outside the rectangle land mustn't start again (§5.41). The blend starts
  // in the west, where the peninsula's coast goes down by itself.
  const busanSouth = busan.y + BUSAN_WORLD.h - 12;
  const southCoast = (x) => {
    const k = sm((x - 8300) / 1300);
    return southCoastBase(x) * (1 - k) + busanSouth * k;
  };
  // East coast (East Sea): narrow in the north, wide at Busan's latitude.
  const eastCoastBase = (y) => Math.min(KOREA.w - 120, 13000 + 3400 * sm((y - 1000) / 9000)
    + 320 * Math.sin(y / 1300));
  // The Haeundae shoreline: from Busan's east border down, the sea begins on the
  // rectangle's edge, and the East Sea coast joins it from above.
  const busanEast = busan.x + BUSAN_WORLD.w;
  const eastBlendY = busan.y + SEAM.eastY - 940;
  const eastCoast = (y) => {
    const t = sm((y - eastBlendY) / 940);
    return eastCoastBase(y) * (1 - t) + busanEast * t;
  };
  // Jinhae bay, west of Busan: without it, the water Busan has on its own
  // west edge would end against a straight wall of land.
  // The band starts where Busan's sea starts on its west edge (`SEAM`) and
  // widens slowly: starting from the north edge made a straight notch in the rectangle.
  const bayY0 = busan.y + SEAM.westY;
  const bayWest = (y) => busan.x - (300 + 1500 * sm((y - bayY0) / 2400)) * sm((y - bayY0) / 450);

  const seaAt = (x, y) => {
    if (x < westCoast(y)) return true;
    if (y > southCoast(x)) return true;
    if (x > eastCoast(y)) return true;
    if (y > bayY0 && x < busan.x && x > bayWest(y)) return true;
    // The Han's tail east of Seoul: the river can't break off on the edge
    // of a rectangle, so it thins until it vanishes among the hills.
    if (x >= seoul.w && x < seoul.w + 1300) {
      const half = hanHalf * (1 - (x - seoul.w) / 1300);
      if (Math.abs(y - hanMid) < half) return true;
    }
    return false;
  };

  // Countryside relief: the Taebaek ridge follows the east coast, and it's
  // what makes the Seoul-Busan corridor a journey instead of a plain.
  const ruralElevation = (x, y) => {
    const ridge = eastCoast(y) - 1900;
    const dn = Math.abs(x - ridge) / 1500;
    let e = 34 + (valueNoise(x / 900, y / 900, 0x51a3) - 0.5) * 44;
    if (dn < 1) e += 210 * sm(1 - dn);
    e += (valueNoise(x / 380, y / 380, 0x7c1f) - 0.5) * 18;
    return e < 0 ? 0 : e;
  };

  const ruralUrbanity = (x, y) => clamp(0.05 + (valueNoise(x / 1100, y / 1100, 0x2b71) - 0.5) * 0.08, 0, 1);

  const biomes = makeBiomes({ ruralElevation, westCoast }, valueNoise, PAESI);
  return { seaAt, ruralElevation, ruralUrbanity, westCoast, southCoast, eastCoast, biomes };
}

// Three identities for the countryside. The `id` stays one of the seven canonical ones because it's the
// key by which markets and stats index the world: what
// changes is the name the player reads on the sign.
function countryDistricts() {
  const base = {
    id: 'gyeonggi',
    block: { minLot: 150, maxLot: 320, gapChance: 0.4 },
    grid: { step: [340, 620], superblock: 0.6, jog: 0.05 },
    heights: [20, 56], styles: ['brick', 'warehouse', 'greenhouse'],
    facade: ['#7c7358', '#6a6f54', '#847a61', '#5d6d54'], roof: '#454b38',
    signDensity: 0.08, treeDensity: 0.5,
    trafficDensity: 0.34, pedDensity: 0.12,
    pedMix: ['worker', 'civil', 'civil', 'tourist'],
    vehicleMix: ['truck', 'truck', 'van', 'sedan', 'bus', 'tractor'],
  };
  return [
    {
      ...base, name: 'Chungcheong', hangul: '충청', subtitle: 'The Gyeongbu corridor, between paddies and toll gates',
      accent: '#a7e45a', accent2: '#ffd05a', ground: '#4d5d33', sidewalk: '#4f5542',
      seed: { x: 7600 / KOREA.w, y: 9200 / KOREA.h },
    },
    {
      ...base, name: 'Honam', hangul: '호남', subtitle: 'Plains, greenhouses and dirt roads to the sea',
      accent: '#8fd07a', accent2: '#ffc04c', ground: '#4a5b30', sidewalk: '#4c5240',
      seed: { x: 3200 / KOREA.w, y: 12200 / KOREA.h },
    },
    {
      ...base, name: 'Gangwon', hangul: '강원', subtitle: 'The Taebaek ridge and the passes to the east',
      accent: '#7fd3c0', accent2: '#e0e6a0', ground: '#44593a', sidewalk: '#4a5347',
      seed: { x: 12600 / KOREA.w, y: 4200 / KOREA.h },
    },
  ];
}

// ---------------------------------------------------------------------------
// UNIFIED GRAPH
// ---------------------------------------------------------------------------

function mergeGraphs(parts, w, h) {
  const nodes = [];
  const edges = [];
  for (const part of parts) {
    for (const n of part.city.graph.nodes) { n.id = nodes.length; nodes.push(n); }
  }
  for (const part of parts) {
    for (const e of part.city.graph.edges) {
      // `a`/`b` were indices in the region's numbering: they're re-read from the
      // nodes, which have just received the world's.
      e.a = part.city.graph.nodes[e.a].id;
      e.b = part.city.graph.nodes[e.b].id;
      e.id = edges.length;
      edges.push(e);
    }
  }
  return finishGraph(nodes, edges, w, h);
}

function finishGraph(nodes, edges, w, h) {
  const usable = nodes.filter((n) => n.out.length > 0);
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
  // The nearest node is needed for unjamming traffic and for chases:
  // on a world 24,000 px long a linear scan of all the nodes starts to
  // weigh, so it goes through the same spatial index as the edges.
  const nodeGrid = new SpatialGrid(w, h, 320);
  for (const n of usable) nodeGrid.insertRect({ x: n.x - 2, y: n.y - 2, w: 4, h: 4, node: n });

  return {
    nodes,
    usableNodes: usable,
    edges,
    edgeGrid,
    nodeById: (id) => nodes[id],

    edgesNear(x, y, r, out = []) {
      const hits = edgeGrid.queryRect(x - r, y - r, r * 2, r * 2);
      out.length = 0;
      for (const hit of hits) out.push(hit.edge);
      return out;
    },

    randomLane(rng) {
      const edge = rng.pick(edges);
      const dir = rng.chance(0.5) ? 1 : -1;
      const lane = rng.int(0, (edge.arterial ? 2 : 1) - 1);
      return { edge, dir, lane };
    },

    nextLane(node, fromEdge, rng) {
      const opts = node.out.filter((o) => o.edge !== fromEdge);
      if (opts.length === 0) {
        const back = node.out.find((o) => o.edge === fromEdge);
        return back ? { edge: back.edge, dir: back.dir } : null;
      }
      const straight = opts.filter((o) => o.edge.axis === fromEdge.axis);
      const pool = straight.length && rng.chance(0.62) ? straight : opts;
      const o = rng.pick(pool);
      return { edge: o.edge, dir: o.dir };
    },

    nearestNode(x, y) {
      for (let r = 400; r <= 4800; r *= 2) {
        const hits = nodeGrid.queryRect(x - r, y - r, r * 2, r * 2);
        let best = null;
        let bd = Infinity;
        for (const hit of hits) {
          const d = (hit.node.x - x) ** 2 + (hit.node.y - y) ** 2;
          if (d < bd) { bd = d; best = hit.node; }
        }
        if (best) return best;
      }
      return usable[0];
    },
  };
}

function makeNode(id, x, y) {
  return {
    id, x, y, vi: -1, hi: -1,
    vWidth: EXPRESSWAY_W, hWidth: EXPRESSWAY_W,
    arterial: true,
    // No lanterns on the motorway: a traffic light on a fast
    // carriageway would stop the traffic in the middle of the countryside, with nobody
    // needing to cross.
    signal: false,
    tOffset: 0,
    claimAxis: null,
    claimT: -99,
    out: [],
  };
}

function connect(edges, na, nb, axis) {
  const dxRaw = nb.x - na.x;
  const dyRaw = nb.y - na.y;
  const len = Math.hypot(dxRaw, dyRaw);
  if (len < 1) return null;
  const edge = {
    id: edges.length,
    a: na.id, b: nb.id,
    ax: na.x, ay: na.y, bx: nb.x, by: nb.y,
    dx: dxRaw / len, dy: dyRaw / len,
    len,
    angle: Math.atan2(dyRaw, dxRaw),
    axis,
    arterial: true,
    width: EXPRESSWAY_W,
  };
  edges.push(edge);
  na.out.push({ edge, dir: 1, angle: edge.angle });
  nb.out.push({ edge, dir: -1, angle: edge.angle + Math.PI });
  return edge;
}

/**
 * The motorway's junction node on a region: the one nearest the edge within
 * a window of abscissae, **and** with the stub towards the countryside clear of
 * landmarks. Over ordinary volumes the toll plaza passes on top and `regions.reindex`
 * removes them — it's what happens when you bore a motorway through a city — but
 * a landmark isn't demolished: there the junction moves by one line.
 */
function borderNode(city, { minX, maxX, south, edgeY, water }) {
  const inWindow = city.graph.usableNodes.filter((n) => n.x >= minX && n.x <= maxX);
  // The junction goes onto an **arterial**. Attaching a 144 px carriageway to a 76 px
  // side street produces exactly the step you see on screen, and the
  // outer lane's lanes (offset 54) would end up off the asphalt.
  const arterials = inWindow.filter((n) => n.vWidth >= 120);
  const ranked = (arterials.length ? arterials : inWindow)
    .sort((a, b) => (south ? b.y - a.y : a.y - b.y));
  for (const n of ranked) {
    const y0 = Math.min(n.y, edgeY);
    const stub = { x: n.x - EXPRESSWAY_W / 2, y: y0, w: EXPRESSWAY_W, h: Math.abs(edgeY - n.y) + 2 };
    const hitsLandmark = city.buildings.some((b) => b.landmark && b.solid !== false
      && stub.x < b.x + b.w && stub.x + stub.w > b.x && stub.y < b.y + b.h && stub.y + stub.h > b.y);
    if (hitsLandmark) continue;
    if (water && water(n.x, (n.y + edgeY) / 2)) continue;
    return n;
  }
  return ranked[0] || null;
}

// The Gyeongbu's curvature (§5.49). The route is born from a control polygon
// smoothed (Chaikin) and resampled into chords of CURVE_STEP px: each chord is a graph
// edge, short enough to look like a curve and long enough not to
// multiply the nodes. CURVE_WAVE is the amplitude of the bends on the long straight:
// under 400 px because M9 and Kkachi recognise the Gyeongbu by a band of y.
const CURVE_STEP = 120;
const CURVE_WAVE = 240;
const CURVE_TURN = 1100;   // rough radius of the two big exit and entry curves

/**
 * The Gyeongbu motorway (경부고속도로). Until §5.49 it was made of three orthogonal
 * straights, because all the game's geometry was; now it's the first curved
 * road: a chain of oblique edges, drawn separately (`korea.curves`) and
 * driven like any other graph edge, so civilian traffic,
 * squad cars and anyone chasing someone use it. The intermediate nodes are `shape`: shape
 * points, not junctions.
 */
function addExpressway(korea, parts) {
  const seoul = parts[0];
  const busan = parts[1];
  const wet = (x, y) => korea.isWater(x, y);
  const exit = borderNode(seoul.city, {
    minX: seoul.x + 3400, maxX: seoul.x + 6200, south: true, edgeY: seoul.y + seoul.city.h, water: wet,
  });
  const entry = borderNode(busan.city, {
    minX: busan.x + 1500, maxX: busan.x + 4600, south: false, edgeY: busan.y, water: wet,
  });
  if (!exit || !entry) return null;

  const Y = EXPRESSWAY_Y;
  const x0 = exit.x, x1 = entry.x;
  const sgn = x1 > x0 ? 1 : -1;
  // An elbowed polygon: the two corners become the big curves, the vertices in between the
  // bends. Chaikin cuts a quarter of each side, so the big curves' radius is
  // decided by the length of the sides reaching them, and the first and last stretches
  // stay straight and vertical: the join with the city street.
  const ctrl = [[x0, exit.y], [x0, Y]];
  const xa = x0 + sgn * CURVE_TURN, xb = x1 - sgn * CURVE_TURN;
  const bends = Math.max(1, Math.round(Math.abs(xb - xa) / 1900));
  for (let i = 0; i <= bends; i++) {
    ctrl.push([xa + (xb - xa) * i / bends, Y + (i % 2 ? -1 : 1) * CURVE_WAVE * (i === 0 || i === bends ? 0 : 1.6)]);
  }
  ctrl.push([x1, Y], [x1, entry.y]);
  const pts = resample(chaikin(ctrl, 5), CURVE_STEP);

  const nodes = korea.graph.nodes;
  const edges = korea.graph.edges;
  let prev = exit;
  for (let i = 1; i < pts.length; i++) {
    let n;
    if (i === pts.length - 1) n = entry;
    else {
      n = makeNode(nodes.length, pts[i][0], pts[i][1]);
      n.shape = true;
      n.hWidth = 0;
      n.vWidth = 0;
      nodes.push(n);
    }
    const e = connect(edges, prev, n, Math.abs(n.x - prev.x) > Math.abs(n.y - prev.y) ? 'h' : 'v');
    if (e) e.curve = true;
    prev = n;
  }

  // Markings: from the Seoul exit they start at once (there's no junction there, the street
  // becomes motorway), at the Busan entrance they stop before the junction.
  const curve = {
    pts: pts.map(([x, y]) => ({ x, y })),
    width: EXPRESSWAY_W, arterial: true, expressway: true,
    markFrom: 0, markTo: EXPRESSWAY_W / 2 + 8,
  };
  korea.curves.push(curve);

  // The Gyeongbu's y where x meets it: the route is monotonic in x
  // on the long straight, and that's where M9, Kkachi and the service areas look for it.
  const yAt = (x) => {
    let best = Y, bd = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      if ((x - ax) * (x - bx) > 0) continue;
      if (Math.abs(by - Y) > CURVE_WAVE * 1.5 && Math.abs(ay - Y) > CURVE_WAVE * 1.5) continue;
      const t = bx === ax ? 0 : (x - ax) / (bx - ax);
      const y = ay + (by - ay) * t;
      if (Math.abs(y - Y) < bd) { bd = Math.abs(y - Y); best = y; }
    }
    return best;
  };

  return { exit, entry, bendA: { x: xa }, bendB: { x: xb }, yAt, curve };
}

/**
 * Two service areas (휴게소) along the Gyeongbu. A seven-thousand-pixel
 * motorway with nothing to look at is a corridor, not a journey: a forecourt,
 * a building and a few trees are enough to give the corridor two places
 * where you can pull over.
 */
function addRestStops(korea, route, district) {
  if (!route) return;
  const rng = new Rng(0x9e5701);
  const x0 = Math.min(route.bendA.x, route.bendB.x);
  const x1 = Math.max(route.bendA.x, route.bendB.x);
  for (const t of [0.3, 0.68]) {
    const side = t < 0.5 ? -1 : 1;
    // On the flattest stretch near `t`: a straight forecourt next to a curve
    // would leave a wedge of earth or end up on the asphalt.
    let cx = x0 + (x1 - x0) * t, flat = Infinity;
    for (let k = -8; k <= 8; k++) {
      const x = x0 + (x1 - x0) * (t + k * 0.01);
      const ys = [-300, -150, 0, 150, 300].map((d) => route.yAt(x + d));
      const spread = Math.max(...ys) - Math.min(...ys);
      if (spread < flat) { flat = spread; cx = x; }
    }
    const ys = [-300, -150, 0, 150, 300].map((d) => route.yAt(cx + d));
    const edgeY = side < 0 ? Math.min(...ys) : Math.max(...ys);
    const y = edgeY + side * (EXPRESSWAY_W / 2 + 150);
    const block = {
      x: cx - 300, y: y - 110, w: 600, h: 220,
      type: 'urban', district: district.id, districtRef: district,
      onArterial: true, yards: [], alleys: [], restStop: true,
    };
    block.yards.push({ x: block.x + 16, y: block.y + 16, w: block.w - 32, h: block.h - 32 });
    korea.blocks.push(block);
    korea.buildings.push({
      x: cx - 110, y: y - 52, w: 220, h: 104,
      h3d: 46, elev: 0, style: 'glass', color: '#6f7d85', roofColor: '#3c464d',
      variant: 1, litSeed: rng.int(0, 9999), district: district.id, districtRef: district,
      solid: true, edges: [side < 0 ? 'bottom' : 'top'], landmark: false, ac: 1, water: false,
      signs: [{ edge: side < 0 ? 'bottom' : 'top', t: 0.5, word: '휴게소', color: '#ffd05a', vertical: false, h: 0.6 }],
      region: 'korea',
    });
    for (let i = 0; i < 6; i++) {
      korea.props.push({
        type: 'lamp', x: block.x + 60 + i * 96, y: y + side * 88, rot: 0, z: 96, solid: false, r: 6,
      });
      korea.props.push({
        type: 'tree', x: block.x + 40 + i * 104, y: y - side * 92, rot: rng.range(0, 6.28),
        z: rng.range(52, 78), solid: false, r: 12, tint: rng.int(0, 2),
      });
    }
    korea.props.push({ type: 'vending', x: cx + 140, y, rot: 0, z: 34, solid: true, r: 12 });
    korea.props.push({ type: 'bin', x: cx + 168, y, rot: 0, z: 22, solid: false, r: 9 });
    korea.landmarks.push({
      id: `gyeongbu-rest-${t}`, name: 'Gyeongbu Rest Area', hangul: '경부고속도로 휴게소',
      label: 'Rest area', kind: 'service', district: district.id, region: 'korea', x: cx, y,
    });
  }
}

// ---------------------------------------------------------------------------
// COUNTRYSIDE ROAD GRADIENTS (§5.52)
// ---------------------------------------------------------------------------

// A provincial road doesn't rise and fall with every bump of the relief: it has a grade line.
// The altitude profile along the polyline is averaged over ±LIVELLETTA_K chords, and
// around the carriageway the ground blends into that profile over
// LIVELLETTA_FASCIA px. At the ends the profile goes back to the real one, or the road
// would reach the village with a step.
const LIVELLETTA_K = 7;
const LIVELLETTA_FASCIA = 200;

function livellette(korea) {
  const grid = new SpatialGrid(KOREA.w, KOREA.h, 420);
  for (const cv of korea.curves) {
    if (cv.expressway) continue;
    const n = cv.pts.length;
    const raw = cv.pts.map((p) => korea.elevationAt(p.x, p.y));
    const prof = raw.map((r, i) => {
      let sum = 0;
      let cnt = 0;
      for (let k = -LIVELLETTA_K; k <= LIVELLETTA_K; k++) {
        const j = i + k;
        if (j < 0 || j >= n) continue;
        sum += raw[j];
        cnt++;
      }
      const a = Math.min(1, i / LIVELLETTA_K, (n - 1 - i) / LIVELLETTA_K);
      return r * (1 - a) + (sum / cnt) * a;
    });
    const hw = cv.width / 2;
    const pad = hw + LIVELLETTA_FASCIA;
    for (let i = 0; i < n - 1; i++) {
      const p = cv.pts[i];
      const q = cv.pts[i + 1];
      grid.insertRect({
        x: Math.min(p.x, q.x) - pad, y: Math.min(p.y, q.y) - pad,
        w: Math.abs(q.x - p.x) + pad * 2, h: Math.abs(q.y - p.y) + pad * 2,
        ax: p.x, ay: p.y, bx: q.x, by: q.y, e0: prof[i], e1: prof[i + 1], hw,
      });
    }
  }
  return grid;
}

function livelletta(grid, x, y, e) {
  let best = null;
  let bd = Infinity;
  let bt = 0;
  for (const s of grid.queryRect(x - 1, y - 1, 2, 2)) {
    const vx = s.bx - s.ax;
    const vy = s.by - s.ay;
    const t = clamp(((x - s.ax) * vx + (y - s.ay) * vy) / (vx * vx + vy * vy), 0, 1);
    const d = Math.hypot(x - s.ax - vx * t, y - s.ay - vy * t) - s.hw;
    if (d < bd) { bd = d; best = s; bt = t; }
  }
  if (!best || bd >= LIVELLETTA_FASCIA) return e;
  const w = bd <= 0 ? 1 : 1 - sm(bd / LIVELLETTA_FASCIA);
  const er = best.e0 + (best.e1 - best.e0) * bt;
  return e * (1 - w) + er * w;
}

// ---------------------------------------------------------------------------
// SEAMS: THE ROADS THAT END
// ---------------------------------------------------------------------------

// How much asphalt remains beyond a dead end's node: enough for
// the car turning round not to stick out over the head, little enough not to look like
// a road that carries on.
export const TESTATA_LUNGHEZZA = 44;  // apron painted on the streets that ended at the node
// A stretch that goes past the last node by less than this is still “a junction”,
// not a stub: it's the few pixels of rounding between `segments` and the graph.
const SPUNTONE_MIN = 40;

/**
 * Seoul's and Busan's lines reach the edge of their own map
 * (100..7100), but the graph stops at the last junction: beyond there were 70
 * asphalt stubs without markings, undrivable, ending in bare earth.
 * Here they're shortened **without consuming rng** (it's a pass over already generated data,
 * after generation: Seoul's grid and the mission locations don't
 * move). Three cases for each segment end:
 *  - the node has an edge going outwards: the road continues, it isn't touched (that's the
 *    case of the motorway junction);
 *  - the node is a dead end: the asphalt stops `TESTATA_LUNGHEZZA` beyond the
 *    node and a **head** is recorded (`korea.testate`), which the renderer draws;
 *  - the node is a junction and beyond it there's only a stub: it's cut at the edge
 *    of the junction. If the stub reached the Han embankment it becomes a
 *    **pedestrian access** to the riverside (`korea.accessiFiume`), because there the street
 *    ended on the water on purpose (citygen: “the verticals reach the embankment”).
 * Whoever extends a street in future (T9c) removes its head with
 * `rimuoviTestata(city, nodo)` and lengthens the segment: the renderer reads the list.
 */
function accorciaStrade(korea) {
  const nodes = korea.graph.usableNodes;
  const testate = [];
  const accessi = [];
  const rive = [korea.river.y0, korea.river.y1];

  const passo = (lines, axis) => {
    const vert = axis === 'v';
    for (const l of lines) {
      if (l.expressway) continue;
      const own = nodes.filter((n) => Math.abs((vert ? n.x : n.y) - l.c) < 2);
      if (!own.length) continue;
      for (const s of l.segments) {
        const inside = own.filter((n) => {
          const p = vert ? n.y : n.x;
          return p >= s[0] - 2 && p <= s[1] + 2;
        });
        if (!inside.length) continue;
        let lo = inside[0];
        let hi = inside[0];
        for (const n of inside) {
          if ((vert ? n.y : n.x) < (vert ? lo.y : lo.x)) lo = n;
          if ((vert ? n.y : n.x) > (vert ? hi.y : hi.x)) hi = n;
        }
        for (const sgn of [-1, 1]) {
          const n = sgn < 0 ? lo : hi;
          const p = vert ? n.y : n.x;
          const idx = sgn < 0 ? 0 : 1;
          const fine = s[idx];
          const spuntone = (fine - p) * sgn;
          // Edge leaving the node towards this end along the line's axis.
          const prosegue = n.out.some((o) => {
            const d = o.dir === 1 ? 1 : -1;
            const comp = vert ? o.edge.dy : o.edge.dx;
            return o.edge.axis === axis && Math.sign(comp * d) === sgn;
          });
          if (prosegue) continue;
          if (n.out.length === 1) {
            const w = vert ? n.vWidth : n.hWidth;
            // Whoever turns round at the end of the dead end **overhangs** the node (measured:
            // ~100 px on a 76 street, ~160 on a 144 arterial (plus the barrier)). The asphalt must
            // cover that turn, or cars end up on the grass: the head comes after.
            const giro = w + TESTATA_LUNGHEZZA;
            const target = p + sgn * (spuntone > 0 ? giro : TESTATA_LUNGHEZZA);
            if (spuntone > giro) s[idx] = target;
            testate.push({
              nodeId: n.id, x: n.x, y: n.y, axis, sgn, w,
              // Where the asphalt ends: the segment (shortened or already short) or,
              // when the street stopped at the node (Busan, Jeju), the edge
              // of the painted apron.
              end: spuntone > 0 ? Math.min(Math.abs(fine - p), giro) * sgn + p : target,
            });
          } else if (spuntone > SPUNTONE_MIN) {
            const crossW = (vert ? n.hWidth : n.vWidth) / 2;
            const target = p + sgn * crossW;
            const sulFiume = vert && rive.some((r) => Math.abs(fine - r) < 4);
            if (sulFiume) {
              accessi.push({ axis, c: l.c, w: l.width, from: target, to: fine, sgn });
            }
            s[idx] = target;
          }
        }
      }
    }
  };
  passo(korea.vLines, 'v');
  passo(korea.hLines, 'h');
  korea.testate = testate;
  korea.accessiFiume = accessi;
}

/** Removes a node's head: it's for whoever extends the street beyond the dead end. */
export function rimuoviTestata(city, node) {
  const i = (city.testate || []).findIndex((t) => t.nodeId === node.id);
  if (i < 0) return false;
  city.testate.splice(i, 1);
  return true;
}


// ---------------------------------------------------------------------------
// HEDGES ON THE REAL BORDER
// ---------------------------------------------------------------------------

/**
 * Busan's and Jeju's hedges (§5.41). Seoul's are on the rectangle's edge
 * (`ground.drawSiepi`), because there the city really ends against the countryside. Busan
 * and Jeju have an island, a wedge and a coast that don't coincide with their
 * rectangle: the border must be looked for where the urban block **faces a field** (or
 * open ground) and not a road, the sea, a park or another urban block.
 * Returns the stretches in `drawSiepi`'s format: `{ v, c, from, to }`.
 */
function calcolaSiepi(korea) {
  const grid = new SpatialGrid(KOREA.w, KOREA.h, 420);
  for (const b of korea.blocks) grid.insertRect({ x: b.x, y: b.y, w: b.w, h: b.h, block: b });
  const blockAt = (x, y, self) => {
    for (const o of grid.queryRect(x - 1, y - 1, 2, 2)) {
      if (o.block !== self && x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h) return o.block;
    }
    return null;
  };
  const out = [];
  const STEP = 34;
  const OFF = 26;
  for (const b of korea.blocks) {
    if (b.type !== 'urban') continue;
    const area = korea.areaAt(b.x + b.w / 2, b.y + b.h / 2);
    if (!area || area.id === 'seoul') continue;
    for (const side of ['top', 'bottom', 'left', 'right']) {
      const vert = side === 'left' || side === 'right';
      const len = vert ? b.h : b.w;
      const c = side === 'left' ? b.x - OFF : side === 'right' ? b.x + b.w + OFF : side === 'top' ? b.y - OFF : b.y + b.h + OFF;
      let run = null;
      const close = (t) => {
        if (run !== null && t - run >= STEP * 2) {
          const from = (vert ? b.y : b.x) + run;
          out.push({ v: vert, c, from, to: (vert ? b.y : b.x) + t, borda: true });
        }
        run = null;
      };
      for (let t = 0; t <= len; t += STEP) {
        const x = vert ? c : b.x + t;
        const y = vert ? b.y + t : c;
        const nb = blockAt(x, y, b);
        const open = !korea.isWater(x, y) && !korea.isOnRoad(x, y) && (nb === null || nb.type === 'rural');
        if (open && run === null) run = t;
        if (!open) close(t);
      }
      close(len);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// CONSTRUCTION
// ---------------------------------------------------------------------------

function buildSeoul() {
  const city = generateCity(20260730);
  city.region = { id: 'seoul', name: 'Seoul', hangul: '서울' };
  city.name = 'Seoul';
  city.hangul = '서울';
  city.districts = SEOUL_DISTRICTS;
  city.districtById = Object.fromEntries(SEOUL_DISTRICTS.map((d) => [d.id, d]));
  expandSeoul(city);
  return city;
}

function cloneDistrict(d, area, subW, subH) {
  return {
    ...d,
    // A district's seed is now normalised **on the world**: it's the
    // coordinate at which the map writes its label.
    seed: { x: (area.x + d.seed.x * subW) / KOREA.w, y: (area.y + d.seed.y * subH) / KOREA.h },
    region: area.id,
    regionName: area.name,
    regionHangul: area.hangul,
  };
}

const CONCAT = [
  'buildings', 'props', 'blocks', 'landmarks', 'hospitals', 'stations', 'shops',
  'garages', 'turfs', 'crosswalks', 'intersections', 'runways', 'taxiways',
  'aprons', 'helipads', 'airSpots', 'boatSpots', 'stairs', 'transitStations',
  'metroEntrances',
];

/** Builds the single map: three cities, a corridor, one sea. */
export function createKorea() {
  const parts = [
    { ...AREAS[0], city: buildSeoul() },
    { ...AREAS[1], city: createBusanCity() },
    { ...AREAS[2], city: createJejuCity() },
  ];

  const geo = makeGeography(parts[0].city);

  // Districts are cloned before translating: Seoul's are the global objects
  // of `districts.js`, and rewriting their seed would corrupt the module.
  const districtOf = new Map();
  const districts = [];
  for (const part of parts) {
    for (const d of part.city.districts) {
      const clone = cloneDistrict(d, part, part.city.w, part.city.h);
      districtOf.set(d, clone);
      districts.push(clone);
    }
  }
  const country = countryDistricts();
  districts.push(...country);

  // `citygen` closes Seoul with a belt of solid volumes on its four margins:
  // it was the world's limit when Seoul *was* the world. Here south and east of
  // that edge there's countryside, and the belt becomes an invisible wall that
  // prevents driving out of the capital — which is exactly what
  // this stage exists to allow. The world's limit is now a single one, and
  // `regions.reindex` puts it at Korea's edges.
  const seoulCity = parts[0].city;
  seoulCity.buildings = seoulCity.buildings.filter((b) => !b.isBelt);

  for (const part of parts) {
    buildLaneMarks(part.city);
    shiftCity(part.city, part.x, part.y);
  }

  const areas = parts.map((p) => ({
    id: p.id, name: p.name, hangul: p.hangul, city: p.city,
    x0: p.x, y0: p.y, x1: p.x + p.city.w, y1: p.y + p.city.h,
  }));
  const areaAt = (x, y) => {
    for (let i = 0; i < areas.length; i++) {
      const a = areas[i];
      if (x >= a.x0 && x < a.x1 && y >= a.y0 && y < a.y1) return a;
    }
    return null;
  };

  const korea = {
    w: KOREA.w, h: KOREA.h, seed: 20260730,
    region: { id: 'korea', name: 'Corea', hangul: '대한민국' },
    name: 'Corea', hangul: '대한민국',
    areas, areaAt,
    districts,
    districtById: {},
    vLines: [], hLines: [], curves: [],
    riverCell: -1, coastIdx: 0, doglegs: 0,
  };
  for (const d of districts) if (!korea.districtById[d.id]) korea.districtById[d.id] = d;
  korea.getDistrict = (id) => korea.districtById[id] || null;

  for (const key of CONCAT) korea[key] = [];
  for (const part of parts) {
    for (const key of CONCAT) {
      for (const item of part.city[key] || []) korea[key].push(item);
    }
    for (const l of part.city.vLines) korea.vLines.push(l);
    for (const l of part.city.hLines) korea.hLines.push(l);
  }

  // Each region's `piers`, `river` and water limits stay local because
  // their `isWater` reads them: the world needs copies already translated.
  korea.piers = [];
  for (const part of parts) {
    for (const p of part.city.piers || []) {
      korea.piers.push({ ...p, x: p.x + part.x, y: p.y + part.y, region: part.id });
    }
  }
  const seoulPart = parts[0];
  const seoulRiver = seoulPart.city.river;
  korea.river = {
    ...seoulRiver,
    y0: seoulRiver.y0 + seoulPart.y,
    y1: seoulRiver.y1 + seoulPart.y,
    bridges: (seoulRiver.bridges || []).map((b) => ({ ...b, x: b.x + seoulPart.x })),
  };
  // Seoul keeps the editorial drawing of the Han and of the western sea: the
  // renderer uses it only inside this rectangle, and elsewhere samples `isWater`.
  korea.seoulArea = {
    x0: seoulPart.x, y0: seoulPart.y,
    x1: seoulPart.x + seoulPart.city.w, y1: seoulPart.y + seoulPart.city.h,
    river: korea.river,
    coastAt: (y) => seoulPart.city.coastAt(y - seoulPart.y) + seoulPart.x,
    quayX: seoulPart.city.quayX + seoulPart.x,
    waterX: seoulPart.city.waterX + seoulPart.x,
  };
  korea.coastAt = korea.seoulArea.coastAt;
  korea.quayX = korea.seoulArea.quayX;
  korea.waterX = korea.seoulArea.waterX;
  korea.airport = null;
  korea.port = null;

  // --- composite geographic fields ------------------------------------------
  korea.isWater = (x, y) => {
    // Beyond the world's limit the ground is the extended edge's: the sea
    // stays sea and the shore stays shore, instead of changing formula (and coast) on the
    // 16800×24000 line, where the renderer now keeps drawing.
    if (x < 0 || y < 0 || x >= KOREA.w || y >= KOREA.h) {
      x = clamp(x, 0, KOREA.w - 1);
      y = clamp(y, 0, KOREA.h - 1);
    }
    const a = areaAt(x, y);
    return a ? a.city.isWater(x - a.x0, y - a.y0) : geo.seaAt(x, y);
  };
  // Water for whoever **sails**: under a bridge the deck is land for cars (`isWater`
  // false) but there's sea between the pylons (§5.41).
  korea.isNavigable = (x, y) => {
    if (korea.isWater(x, y)) return true;
    return korea.underDeck(x, y);
  };
  korea.underDeck = (x, y) => {
    const a = areaAt(clamp(x, 0, KOREA.w - 1), clamp(y, 0, KOREA.h - 1));
    return !!(a && a.city.underDeck && a.city.underDeck(x - a.x0, y - a.y0));
  };
  korea.bridges = [];
  korea.pylons = [];
  for (const part of parts) {
    for (const b of part.city.bridges || []) korea.bridges.push({ ...b, x: b.x + part.x, y: b.y + part.y });
    for (const q of part.city.pylons || []) korea.pylons.push({ ...q, x: q.x + part.x, y: q.y + part.y });
  }
  korea.elevationAt = (x, y) => {
    const a = areaAt(x, y);
    if (a) return a.city.elevationAt(x - a.x0, y - a.y0);
    if (geo.seaAt(x, y)) return 0;
    let e = geo.ruralElevation(x, y);
    // Villages sit on level ground: the altitude is brought to that of their centre, with a
    // blend of `PIANO_PAESE` px all around.
    for (const p of korea.paesi || []) {
      const dx = Math.max(p.x0 - x, 0, x - p.x1);
      const dy = Math.max(p.y0 - y, 0, y - p.y1);
      const d = Math.hypot(dx, dy);
      if (d >= PIANO_PAESE) continue;
      const t = sm(d / PIANO_PAESE);
      e = p.elev * (1 - t) + e * t;
    }
    if (korea.livellette) e = livelletta(korea.livellette, x, y, e);
    // Blend with the cities' edge: without it, the hillshade would draw a
    // sharp line all around each rectangle. The altitude **continues** with the
    // slope the city has on its edge (a linear term that fades out) instead of
    // flattening abruptly: smoothstep on its own starts with zero derivative, and where
    // Seoul drops by 0.09 px/px that elbow is a light stripe on the ground.
    for (const b of areas) {
      const dx = Math.max(b.x0 - x, 0, x - b.x1);
      const dy = Math.max(b.y0 - y, 0, y - b.y1);
      const d = Math.hypot(dx, dy);
      if (d >= EDGE_BLEND) continue;
      const u = d / EDGE_BLEND;
      const w = sm(u);
      const cx = clamp(x, b.x0 + 6, b.x1 - 6);
      const cy = clamp(y, b.y0 + 6, b.y1 - 6);
      const edgeH = b.city.elevationAt(cx - b.x0, cy - b.y0);
      // Outgoing slope: difference between the point on the edge and one 24 px inside.
      const ix = clamp(x, b.x0 + 30, b.x1 - 30);
      const iy = clamp(y, b.y0 + 30, b.y1 - 30);
      const inner = b.city.elevationAt(ix - b.x0, iy - b.y0);
      const slope = d > 0 ? (edgeH - inner) / Math.max(1, Math.hypot(cx - ix, cy - iy)) : 0;
      e = e * w + edgeH * (1 - w) + slope * d * (1 - u) * (1 - u);
    }
    return e < 0 ? 0 : e;
  };
  korea.urbanAt = (x, y) => {
    const a = areaAt(x, y);
    return a ? a.city.urbanAt(x - a.x0, y - a.y0) : geo.ruralUrbanity(x, y);
  };
  korea.districtAt = (x, y) => {
    const a = areaAt(x, y);
    if (a) return districtOf.get(a.city.districtAt(x - a.x0, y - a.y0)) || districts[0];
    if (x > geo.eastCoast(y) - 2600) return country[2];
    if (y > 11200 || x < 3200) return country[1];
    return country[0];
  };
  korea.districtAtNorm = (nx, ny) => korea.districtAt(nx * KOREA.w, ny * KOREA.h);
  // Biome and ground tint outside the cities (§5.52): `null` inside a rectangle.
  korea.biomeAt = (x, y) => (areaAt(x, y) ? null : geo.biomes.biomeAt(x, y));
  korea.groundAt = (x, y) => geo.biomes.groundAt(x, y);
  // Distance from the shore and nature of the shore (sand or basalt): regions with a
  // coast mask (Busan, Jeju) expose them, the rest of the world doesn't.
  korea.shoreDist = (x, y) => {
    const a = areaAt(x, y);
    return a && a.city.shoreDist ? a.city.shoreDist(x - a.x0, y - a.y0) : undefined;
  };
  korea.shoreKind = (x, y) => {
    const a = areaAt(x, y);
    return a && a.city.shoreKind ? a.city.shoreKind(x - a.x0, y - a.y0) : 'sand';
  };
  // With three grids put together the linear scan of the lines stops
  // being free: the same question (“does this rectangle encroach on a road?”)
  // comes once per building and once per prop. The carriageways therefore
  // go into a spatial index, and `roadclearance` uses it if it's there.
  korea.isOnRoad = (x, y) => {
    const hits = korea.roadIndex.queryRect(x - 1, y - 1, 2, 2);
    for (const r of hits) {
      if (!(x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h)) continue;
      if (!r.seg) return true;
      const s = r.seg, vx = s.bx - s.ax, vy = s.by - s.ay;
      const t = clamp(((x - s.ax) * vx + (y - s.ay) * vy) / (vx * vx + vy * vy), 0, 1);
      if ((x - s.ax - vx * t) ** 2 + (y - s.ay - vy * t) ** 2 < s.hw * s.hw) return true;
    }
    return false;
  };

  // --- graph, motorway, service areas ---------------------------------------
  korea.graph = mergeGraphs(parts, KOREA.w, KOREA.h);
  const route = addExpressway(korea, parts);
  addRestStops(korea, route, country[0]);
  korea.expressway = route ? { y: EXPRESSWAY_Y, yAt: route.yAt, exit: route.exit, entry: route.entry } : null;
  // The countryside (§5.52): villages and side roads after the Gyeongbu, because the
  // junctions are born on its shape nodes, and after everything else, so the
  // indices of the three cities' buildings and nodes stay as they were.
  addCampagna(korea, { geo, base: country[0], h: { makeNode, connect, shiftCity, EXPRESSWAY_W } });
  const urbanoDi = korea.urbanAt;
  korea.urbanAt = (x, y) => (paeseAt(korea.paesi, x, y) ? 0.5 : urbanoDi(x, y));
  korea.livellette = livellette(korea);
  const distrettoDi = korea.districtAt;
  korea.districtAt = (x, y) => paeseAt(korea.paesi, x, y)?.district || distrettoDi(x, y);
  // The new edges must be indexed together with the others.
  korea.graph = finishGraph(korea.graph.nodes, korea.graph.edges, KOREA.w, KOREA.h);
  // After the motorway (the exit node must already have its edge going south) and
  // before the carriageway index, which reads the already shortened segments.
  accorciaStrade(korea);

  korea.roadIndex = new SpatialGrid(KOREA.w, KOREA.h, 420);
  for (const l of korea.vLines) {
    for (const [a, b] of l.segments) {
      korea.roadIndex.insertRect({ x: l.c - l.width / 2, y: a, w: l.width, h: b - a });
    }
  }
  for (const l of korea.hLines) {
    for (const [a, b] of l.segments) {
      korea.roadIndex.insertRect({ x: a, y: l.c - l.width / 2, w: b - a, h: l.width });
    }
  }
  // The chords of a curved road go in with their box (enough for `roadclearance`,
  // it's conservative) and with the segment, which `isOnRoad` uses for the exact answer.
  for (const c of korea.curves) {
    const hw = c.width / 2;
    for (let i = 0; i < c.pts.length - 1; i++) {
      const p = c.pts[i], q = c.pts[i + 1];
      korea.roadIndex.insertRect({
        x: Math.min(p.x, q.x) - hw, y: Math.min(p.y, q.y) - hw,
        w: Math.abs(q.x - p.x) + hw * 2, h: Math.abs(q.y - p.y) + hw * 2,
        seg: { ax: p.x, ay: p.y, bx: q.x, by: q.y, hw },
      });
    }
  }

  // --- direct references that save searches every frame ---------------------
  for (const part of parts) {
    const byCell = new Map();
    for (const n of part.city.graph.nodes) byCell.set(`${n.vi},${n.hi}`, n);
    for (const i of part.city.intersections || []) i.node = byCell.get(`${i.vi},${i.hi}`) || null;
  }
  for (const b of korea.blocks) {
    if (!b.districtRef) b.districtRef = korea.districtAt(b.x + b.w / 2, b.y + b.h / 2);
  }
  korea.siepi = calcolaSiepi(korea);
  for (const part of parts) {
    for (const s of part.city.transitStations || []) {
      s.region = part.id;
      s.regionName = part.name;
      s.regionHangul = part.hangul;
    }
  }

  korea.spawn = { ...parts[0].city.spawn };
  korea.stats = {
    buildings: korea.buildings.length,
    props: korea.props.length,
    blocks: korea.blocks.length,
    nodes: korea.graph.usableNodes.length,
    edges: korea.graph.edges.length,
    doglegs: parts.reduce((n, p) => n + (p.city.doglegs || 0), 0),
    stairs: korea.stairs.length,
    shops: korea.shops.length,
    venues: korea.shops.reduce((n, s) => n + (s.biz?.length || 0), 0),
    garages: korea.garages.length,
    rural: korea.blocks.filter((b) => b.type === 'rural').length,
    piers: korea.piers.length,
    turfs: korea.turfs.length,
    landmarks: korea.landmarks.length,
    transitStations: korea.transitStations.length,
    areas: areas.length,
    paesi: korea.paesi.length,
    strade: korea.strade.filter((r) => r.ok).length,
  };
  return korea;
}
