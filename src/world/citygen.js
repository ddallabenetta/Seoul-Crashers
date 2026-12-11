// Procedural (deterministic) generation of Seoul: roads, the Han river, blocks,
// extruded buildings, containers, street furniture, terrain relief.
import { Rng } from '../core/rng.js';
import { SpatialGrid } from '../core/spatial.js';
import { clamp, smoothstep } from '../core/math.js';
import {
  DISTRICTS, DISTRICT_BY_ID, districtAtNorm, RIVER, SEA, NAMSAN, HILLS,
  SIGN_WORDS, GANGS, URBAN_BLOBS,
} from './districts.js';
import { buildRoadGraph } from './roadgraph.js';
import { BUSINESSES, DISTRICT_MIX } from './interiors.js';

// The enlarged Seoul keeps the same road distances in pixels, but grows in
// both directions: 7200² is 1.78 times the area of the original map
// (5400²). The normalised coordinates of districts, the Han and the relief therefore stay
// compatible, while the grid, blocks and procedural content really fill
// the new territory instead of leaving an empty frame.
export const WORLD = { w: 7200, h: 7200, margin: 200 };
export const SIDEWALK = 20; // pavement depth around each block
// Below this “urbanity” (see `makeUrbanity`) there's no more city: what remains are
// provincial roads and fields. It's the threshold that gives Seoul its outline.
const RURAL_U = 0.26;
// Width of the embankment between the last road and the water, on the west coast.
const QUAY_W = 128;
// Probability of a wide span between two side streets (`genLines`).
const WIDE_SPAN = 0.24;
// How much the neighbourhood's orientation biases superblocks towards one axis
// (`carveMesh`): 0 makes them indifferent to the axis, 1 removes them from one only.
const GRAIN = 0.85;
// Multiplies the districts' probability of offset: with `jog` alone across
// the whole of Seoul one to three were born, and the chequerboard stayed intact.
const JOG_BOOST = 1.9;
// Probability that a large urban block becomes composite (`splitComposite`).
const COMPOSITE = 0.36;
// Maximum side of the open part: on a huge block a 700 px car park is a desert.
const OPEN_MAX = 340;
// Height of the Han bridges' deck and length of the ramp on the banks (§5.48).
const BRIDGE_DECK = 30;
const BRIDGE_RAMP = 300;
const BRIDGE_SIDE = 60;

// ---------------------------------------------------------------------------
// RELIEF
// ---------------------------------------------------------------------------
// Deterministic altitude field, sampleable anywhere and with no allocations: it's
// used by the terrain hillshade, the volumes' projection height and the physics
// of slopes. The *drawn* ground stays in plan (deforming it would mean
// giving up the tile cache): relief reads from the shading and from
// how much the buildings “open up”.

function hashNoise(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, s) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smoothstep(x - xi);
  const v = smoothstep(y - yi);
  const a = hashNoise(xi, yi, s);
  const b = hashNoise(xi + 1, yi, s);
  const c = hashNoise(xi, yi + 1, s);
  const d = hashNoise(xi + 1, yi + 1, s);
  const top = a + (b - a) * u;
  const bot = c + (d - c) * u;
  return top + (bot - top) * v;
}

/** Ground altitude: 0 on the water, ~34 on the plain, up to ~150 on the heights. */
export function makeElevation(w, h, seed, seaX = SEA.x1 * w) {
  const ry0 = RIVER.y0 * h;
  const ry1 = RIVER.y1 * h;
  const s1 = seed & 0xffff;
  const s2 = (seed >> 5) & 0xffff;
  const hills = HILLS.map((k) => ({
    x: k.x * w, y: k.y * h, r: k.r * w * 2.8, h: k.h ?? 110,
  }));
  return function elevationAt(x, y) {
    // **All** water is at altitude zero — the Han and the sea to the west — and the ground rises
    // moving away from the nearest shore. That, plus the domes of the relief, is what
    // gives the map a geographic profile instead of a square edge.
    const dr = y < ry0 ? ry0 - y : y > ry1 ? y - ry1 : 0;
    const d = Math.min(dr, x - seaX);
    if (d <= 0) return 0;
    const t = smoothstep(clamp(d / 1250, 0, 1));
    let e = 34 * t;
    e += (valueNoise(x / 940, y / 940, s1) - 0.5) * 46 * t;
    e += (valueNoise(x / 380, y / 380, s2) - 0.5) * 16 * t;
    for (const k of hills) {
      const dn = Math.hypot(x - k.x, y - k.y) / k.r;
      if (dn < 1) e += k.h * smoothstep(1 - dn);
    }
    return e < 0 ? 0 : e;
  };
}

/**
 * How much a point is “city”, from 0 to 1. The four urban centres are domes that
 * add up, and noise frays their edge: whatever stays below `RURAL_U` doesn't
 * get the dense grid and becomes countryside. It's the only place where it's decided *where*
 * Seoul ends — downstream nobody knows anything about shapes, only this field is read.
 */
export function makeUrbanity(w, h, seed) {
  const cores = URBAN_BLOBS.map((b) => ({ x: b.x * w, y: b.y * h, r: b.r * w }));
  const s = (seed >> 9) & 0xffff;
  return function urbanAt(x, y) {
    let u = 0;
    for (const c of cores) {
      const dn = Math.hypot(x - c.x, y - c.y) / c.r;
      // Deliberately flat profile: `smoothstep(1 - dn)` on its own fades almost
      // at once and would leave city only around the exact centre of each patch.
      if (dn < 1) u += smoothstep(clamp((1 - dn) * 1.9, 0, 1));
    }
    // Low-frequency, low-amplitude noise: it's for fraying the edge,
    // not for punching holes in the city. With more amplitude paddy fields appear in the middle of Gangnam.
    u += (valueNoise(x / 950, y / 950, s) - 0.5) * 0.34;
    return u < 0 ? 0 : u > 1 ? 1 : u;
  };
}

// ---------------------------------------------------------------------------
// ROAD GRID
// ---------------------------------------------------------------------------

/**
 * Grid parameters along an axis. The global step follows the **densest**
 * district the line crosses: a dense grid can be thinned by removing
 * stretches (superblocks), a wide one can't be made denser afterwards.
 */
function meshAt(n, axis) {
  const probes = [0.12, 0.28, 0.44, 0.74, 0.9];
  let lo = Infinity;
  let hi = Infinity;
  let jog = 0;
  for (const t of probes) {
    const d = axis === 'v' ? districtAtNorm(n, t) : districtAtNorm(t, n);
    if (d.grid.step[0] < lo) lo = d.grid.step[0];
    if (d.grid.step[1] < hi) hi = d.grid.step[1];
    jog += d.grid.jog;
  }
  return { lo, hi, jog: jog / probes.length };
}

/** Generates the road axis: lines with centre, width and arterial flag. */
function genLines(rng, extent, margin, axis) {
  const lines = [];
  let pos = margin;
  let i = 0;
  while (pos < extent - margin - 260) {
    const arterial = i % 3 === 2;
    const width = arterial ? 144 : 76;
    lines.push({ c: pos + width / 2, width, arterial, segments: [], on: null });
    const m = meshAt(pos / extent, axis);
    let step = rng.range(m.lo, m.hi);
    // Irregular rhythm: every so often a wide span. With all steps alike in the
    // two directions blocks came out square; the wide span gives long
    // blocks and leaves the gap an offset needs.
    if (!arterial && rng.chance(WIDE_SPAN)) step *= rng.range(1.55, 1.9);
    pos += width + (arterial ? step * 1.24 : step);
    i++;
  }
  // Closes the grid with a last perimeter arterial. The lines that would end up
  // on top of it are removed: a zero-width cell produces degenerate blocks.
  const pc = extent - margin - 72;
  while (lines.length && lines[lines.length - 1].c + lines[lines.length - 1].width / 2 > pc - 162) lines.pop();
  lines.push({ c: pc, width: 144, arterial: true, segments: [], on: null });
  return lines;
}

/**
 * Offsets: a side street breaks off at a certain point and resumes
 * shifted sideways. No special case is needed in the geometry: it's enough to place a
 * twin beside it and switch one off where the other is on (see `carveMesh`). It needs
 * room for two decent blocks, so it only happens where the grid is wide.
 */
function planDoglegs(rng, lines, extent, axis, forbid) {
  const plans = [];
  const takenGaps = new Set(); // a gap hosts a single twin
  const MIN_BLOCK = 62; // the two blocks left on either side of the twin
  for (let i = 1; i < lines.length - 1; i++) {
    const l = lines[i];
    if (l.arterial) continue;
    if (!rng.chance(Math.min(0.85, meshAt(l.c / extent, axis).jog * JOG_BOOST))) continue;
    const gapNext = lines[i + 1].c - lines[i + 1].width / 2 - (l.c + l.width / 2);
    const gapPrev = l.c - l.width / 2 - (lines[i - 1].c + lines[i - 1].width / 2);
    // The wider side is tried first, then the other.
    for (const dir of gapNext >= gapPrev ? [1, -1] : [-1, 1]) {
      const gi = dir > 0 ? i : i - 1;
      const gap = dir > 0 ? gapNext : gapPrev;
      // The twin leaves two blocks: `off - width` wide on one side and `gap - off`
      // on the other. Below this threshold slits would remain, not blocks.
      if (gap < l.width + MIN_BLOCK * 2 || takenGaps.has(gi)) continue;
      const off = dir * rng.range(l.width + MIN_BLOCK, gap - MIN_BLOCK);
      if (forbid && forbid(l.c + off)) continue;
      takenGaps.add(gi);
      plans.push({ line: l, off, at: rng.range(0.28, 0.72) * extent });
      break;
    }
  }
  return plans;
}

/**
 * Decides, cell by cell, where each line *really exists*: superblocks,
 * offsets and the break at the river. `l.on[j]` applies to the stretch between
 * perpendicular j and j+1; segments, blocks and the graph derive from here.
 */
function carveMesh(rng, city, W, H) {
  const grainSeed = (city.seed >> 7) & 0xffff;
  const ry0 = city.river.y0;
  const ry1 = city.river.y1;

  // 1) Offset twins: they enter the array before the cells are allocated,
  //    the jump's position is in world coordinates because the indices shift.
  const splits = [];
  // A cross street can't end inside the Han: the gap between the two banks is
  // wide enough to tempt the generator.
  const inRiver = (c) => c > ry0 - 60 && c < ry1 + 60;
  for (const axis of ['v', 'h']) {
    const lines = axis === 'v' ? city.vLines : city.hLines;
    const perp = axis === 'v' ? city.hLines : city.vLines;
    const extent = axis === 'v' ? W : H;
    // The jump happens on an arterial: that's where it happens in a real city, and the
    // arterials are the only continuous lines, so the twin isn't born blind.
    const hinges = perp.filter((p) => p.arterial && p.c > extent * 0.25 && p.c < extent * 0.75);
    if (!hinges.length) continue;
    for (const p of planDoglegs(rng, lines, extent, axis, axis === 'h' ? inRiver : null)) {
      let at = hinges[0].c;
      for (const x of hinges) if (Math.abs(x.c - p.at) < Math.abs(at - p.at)) at = x.c;
      const twin = { c: p.line.c + p.off, width: p.line.width, arterial: false, segments: [], on: null };
      lines.push(twin);
      splits.push({ head: p.line, tail: twin, at, axis });
    }
    lines.sort((a, b) => a.c - b.c);
  }

  const cellCenter = (perp, j) => (perp[j].c + perp[j + 1].c) / 2;

  // The offset twins have just shifted all the indices: from here
  // on the order of the lines is final, and it's the only moment when it makes sense
  // to choose the airport and port spans.
  let riverCell = -1;
  for (let j = 0; j < city.hLines.length - 1; j++) {
    if (city.hLines[j].c < ry0 && city.hLines[j + 1].c > ry1) riverCell = j;
  }
  const coast = city.vLines.indexOf(city.coastLine);
  if (coast >= 0) {
    const gimpo = DISTRICT_BY_ID.gimpo;
    const docks = DISTRICT_BY_ID.docks;
    city.airport = planPlatform(city, coast, gimpo.seed.y * H, 2, riverCell);
    city.port = planPlatform(city, coast, docks.seed.y * H, 1, riverCell);
    // If the two spans overlap the airport wins: the port moves down one.
    if (city.airport && city.port && city.port.j0 < city.airport.j1 && city.port.j1 > city.airport.j0) {
      city.port = null;
    }
  }

  for (const axis of ['v', 'h']) {
    const lines = axis === 'v' ? city.vLines : city.hLines;
    const perp = axis === 'v' ? city.hLines : city.vLines;
    const cells = perp.length - 1;
    let art = 0;
    for (const l of lines) {
      l.on = new Array(cells).fill(true);
      // `keep` lines are continuous by definition: seafront, embankments and bridges.
      // They're the same ones that hold the graph together when everything else thins out.
      const artIdx = l.arterial ? art++ : -1;
      if (l.keep) continue;
      let j = 0;
      while (j < cells) {
        const mid = cellCenter(perp, j);
        const cx = axis === 'v' ? l.c : mid;
        const cy = axis === 'v' ? mid : l.c;
        const u = city.urbanAt(cx, cy);
        if (u < RURAL_U) {
          // Outside the city **one provincial road every two arterials** survives, plus a few
          // dirt roads. That's what removes the grid from the countryside: without it,
          // the grid reaches the map's edge unchanged and Seoul has no shape.
          l.on[j] = l.arterial ? artIdx % 2 === 0 : rng.chance(0.06);
          j++;
          continue;
        }
        if (l.arterial) { j++; continue; }
        // Superblocks: the probability is sampled on the cell's district, so
        // Gangnam and the docks really thin out and Hongdae stays dense.
        const d = districtAtNorm(cx / W, cy / H);
        // The outskirts thin out by degrees: without this the border between city and
        // countryside would be a sharp line, which from above reads as a mistake.
        // Each neighbourhood has a “grain”: where streets switch off preferably on
        // a single axis, blocks merge in a row and become long strips
        // instead of larger squares. The grain is a noise field, not rng:
        // it doesn't move anything downstream.
        const grain = clamp((valueNoise(cx / 1700, cy / 1700, grainSeed) - 0.5) * 3.2, -1, 1) * GRAIN;
        const along = axis === 'v' ? grain : -grain; // > 0: this axis is the one that switches off
        const base = d.grid.superblock + (RURAL_U + 0.34 - u) * 0.9;
        const p = clamp(along > 0 ? base + 0.42 * along : base * (1 + along), 0, 0.9);
        if (rng.chance(p)) {
          const run = rng.chance(0.3) ? 2 : 1;
          for (let k = 0; k < run && j + k < cells; k++) l.on[j + k] = false;
          j += run + 1; // at least one cell of road before the next hole
        } else {
          j++;
        }
      }
    }
  }

  // 2) Half a line for each offset twin.
  for (const s of splits) {
    const perp = s.axis === 'v' ? city.hLines : city.vLines;
    for (let j = 0; j < s.head.on.length; j++) {
      const after = cellCenter(perp, j) > s.at;
      if (after) s.head.on[j] = false;
      else s.tail.on[j] = false;
    }
  }
  city.doglegs = splits.length;

  // 3) The river: only bridges cross the cell that contains it.
  if (riverCell >= 0) {
    for (const l of city.vLines) l.on[riverCell] = !!l.isBridge;
  }
  city.riverCell = riverCell;

  // 4) The sea: west of the seafront nothing passes any more. The seafront has already
  //    been promoted to arterial (like the Han's embankments) precisely so that no
  //    cross street ends blind on the shoreline.
  city.coastIdx = coast;
  if (coast > 0) {
    for (let i = 0; i < coast; i++) city.vLines[i].on.fill(false);
    for (const l of city.hLines) l.on.fill(false, 0, coast);
  }

  // 5) Airport and port: two platforms as large as a span between arterials.
  //    They aren't a special case of the geometry — what's inside is switched off
  //    and the block merge by itself returns a single rectangle, closed
  //    by the four arterials that border it.
  for (const r of [city.airport, city.port]) {
    if (!r) continue;
    // The four border arterials must be switched back on: if the countryside thinning
    // switched one off, the block merge no longer stops there and the
    // platform swallows half a province.
    city.vLines[r.i0].on.fill(true, r.j0, r.j1);
    city.vLines[r.i1].on.fill(true, r.j0, r.j1);
    city.hLines[r.j0].on.fill(true, r.i0, r.i1);
    city.hLines[r.j1].on.fill(true, r.i0, r.i1);
    for (let i = r.i0 + 1; i < r.i1; i++) city.vLines[i].on.fill(false, r.j0, r.j1);
    for (let j = r.j0 + 1; j < r.j1; j++) city.hLines[j].on.fill(false, r.i0, r.i1);
  }
}

/**
 * Picks the span between arterials that will host a platform (airport, port).
 * `bands` says how many spans to take vertically: a runway wants length,
 * a terminal wants depth too. It returns line indices, not coordinates:
 * the coordinates are derived later, when the widths are final.
 */
function planPlatform(city, i0, nearY, bands, avoidCell) {
  const vArt = [];
  for (let i = 0; i < city.vLines.length; i++) if (city.vLines[i].arterial) vArt.push(i);
  const hArt = [];
  for (let j = 0; j < city.hLines.length; j++) if (city.hLines[j].arterial) hArt.push(j);
  const i1 = vArt.find((i) => i > i0);
  if (i1 === undefined) return null;

  let k = -1;
  let bestD = Infinity;
  for (let n = 1; n < hArt.length - bands; n++) {
    const j0 = hArt[n - 1];
    const j1 = hArt[n - 1 + bands];
    // A platform can't swallow the river's cell: there are no
    // blocks to merge there and the rectangle would break in two.
    if (avoidCell >= 0 && avoidCell >= j0 && avoidCell < j1) continue;
    const mid = (city.hLines[j0].c + city.hLines[j1].c) / 2;
    const d = Math.abs(mid - nearY);
    if (d < bestD) { bestD = d; k = n; }
  }
  if (k < 0) return null;
  return { i0, i1, j0: hArt[k - 1], j1: hArt[k - 1 + bands] };
}

/**
 * No dead ends: a stretch that ends where no cross street passes
 * would force the AI into U-turns. It's shortened up to the first real junction,
 * iterating because shortening one line can leave another blind. The stubs
 * towards the map's edge stay: there's the impassable belt there.
 */
function trimDeadEnds(city) {
  const axes = [
    { lines: city.vLines, perp: city.hLines },
    { lines: city.hLines, perp: city.vLines },
  ];
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const { lines, perp } of axes) {
      const nl = lines.length;
      for (let li = 0; li < nl; li++) {
        const l = lines[li];
        if (l.keep) continue;
        const cells = l.on.length;
        const served = (pj) => {
          const p = perp[pj];
          return (li > 0 && p.on[li - 1]) || (li < nl - 1 && p.on[li]);
        };
        for (let j = 0; j < cells; j++) {
          if (!l.on[j]) continue;
          if ((j === 0 || !l.on[j - 1]) && j > 0 && !served(j)) {
            l.on[j] = false;
            changed = true;
            continue;
          }
          if ((j === cells - 1 || !l.on[j + 1]) && j < cells - 1 && !served(j + 1)) {
            l.on[j] = false;
            changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }
}

/** Rebuilds each line's drivable stretches from `on`. */
function buildSegments(lines, perp, lo, hi) {
  for (const l of lines) {
    l.segments.length = 0;
    let start = null;
    for (let j = 0; j < l.on.length; j++) {
      if (l.on[j]) {
        if (start === null) start = j === 0 ? lo : perp[j].c;
      } else if (start !== null) {
        l.segments.push([start, perp[j].c]);
        start = null;
      }
    }
    if (start !== null) l.segments.push([start, hi]);
  }
}

function lineSpan(l) {
  return { a: l.c - l.width / 2, b: l.c + l.width / 2 };
}

/** Splits a length into plots of variable size. */
function splitStrip(rng, start, length, minLot, maxLot) {
  const out = [];
  let p = 0;
  while (length - p > minLot * 0.7) {
    let lot = rng.range(minLot, maxLot);
    if (length - p - lot < minLot * 0.7) lot = length - p;
    out.push({ a: start + p, len: lot });
    p += lot + rng.range(0, 3);
  }
  return out;
}

function pickHeight(rng, district, onArterial, corner) {
  const [lo, hi] = district.heights;
  let t = Math.abs(rng.bell());
  if (onArterial) t = Math.min(1, t + 0.32);
  if (corner) t = Math.min(1, t + 0.18);
  return Math.round(lo + (hi - lo) * t);
}

function makeBuilding(rng, district, x, y, w, h, opts = {}) {
  const style = opts.style || rng.pick(district.styles);
  const b = {
    x, y, w, h,
    h3d: opts.h3d ?? pickHeight(rng, district, opts.arterial, opts.corner),
    elev: 0,
    style,
    color: opts.color || rng.pick(district.facade),
    roofColor: district.roof,
    variant: rng.int(0, 3),
    litSeed: rng.int(0, 9999),
    district: district.id,
    solid: true,
    signs: [],
    // Sides facing the road: they're needed for signs and, since phase 3, to know
    // where a shop's door can be.
    edges: opts.streetEdges || [],
    landmark: !!opts.landmark,
    ac: rng.int(0, 3), // air-conditioning unit on the roof
    water: rng.chance(0.2), // water tank
  };
  // Vertical signs on the façades facing the road.
  const sd = opts.signChance ?? district.signDensity;
  if (b.h3d > 30) {
    for (const edge of opts.streetEdges || []) {
      if (!rng.chance(sd)) continue;
      const word = rng.pick(SIGN_WORDS);
      b.signs.push({
        edge,
        t: rng.range(0.18, 0.82),
        word: word.ko,
        color: rng.chance(0.55) ? district.accent : district.accent2,
        vertical: rng.chance(0.6),
        h: rng.range(0.35, 0.8),
      });
    }
  }
  return b;
}

/**
 * Fills an urban block. Wide blocks are crossed by an alley
 * (골목): it isn't a graph road, it's a slit of asphalt that breaks up the
 * single block and shows very clearly from above.
 */
function fillUrbanBlock(rng, city, block, district) {
  // On narrow blocks — the row of shops left by an offset — the
  // pavement gets thinner instead of eating up all the buildable space.
  const pad = Math.min(SIDEWALK, Math.max(7, (Math.min(block.w, block.h) - 46) / 2));
  const area = {
    x: block.x + pad,
    y: block.y + pad,
    w: block.w - pad * 2,
    h: block.h - pad * 2,
  };
  if (area.w < 40 || area.h < 40) return;

  if (Math.max(area.w, area.h) > 320 && rng.chance(0.68)) {
    const aw = rng.range(38, 54);
    if (area.w >= area.h) {
      const cut = area.x + area.w * rng.range(0.34, 0.66) - aw / 2;
      // `through`: it goes from road to road. It's the only gap that can become a
      // stairway without cutting off the courtyard's parking.
      const alley = { x: cut, y: block.y, w: aw, h: block.h, through: true };
      block.yards.push(alley);
      fillUrbanArea(rng, city, block, district, { x: area.x, y: area.y, w: cut - area.x - 4, h: area.h });
      fillUrbanArea(rng, city, block, district, { x: cut + aw + 4, y: area.y, w: area.x + area.w - cut - aw - 4, h: area.h });
    } else {
      const cut = area.y + area.h * rng.range(0.34, 0.66) - aw / 2;
      const alley = { x: block.x, y: cut, w: block.w, h: aw, through: true };
      block.yards.push(alley);
      fillUrbanArea(rng, city, block, district, { x: area.x, y: area.y, w: area.w, h: cut - area.y - 4 });
      fillUrbanArea(rng, city, block, district, { x: area.x, y: cut + aw + 4, w: area.w, h: area.y + area.h - cut - aw - 4 });
    }
    return;
  }
  fillUrbanArea(rng, city, block, district, area);
}

function fillUrbanArea(rng, city, block, district, area) {
  const bx = area.x;
  const by = area.y;
  const bw = area.w;
  const bh = area.h;
  if (bw < 40 || bh < 40) return;

  const { minLot, maxLot, gapChance } = district.block;
  const perimeterMode = bw > 150 && bh > 150 && rng.chance(0.88);
  // Plots shrink with the block: on a dense block the “textbook” plots
  // would fit only once and the result would be a big box instead of
  // a row of shops. On wide blocks the constraint doesn't bite.
  // The floor at 34/46 prevents a narrow strip from being sliced into thin
  // slabs: there a single row of buildings is needed, as deep as the block.
  const lot = (span) => [
    Math.min(minLot, Math.max(span * 0.32, 34)),
    Math.min(maxLot, Math.max(span * 0.55, 46)),
  ];

  const push = (x, y, w, h, edges, corner) => {
    if (w < 26 || h < 26) return;
    if (rng.chance(gapChance)) {
      block.yards.push({ x, y, w, h });
      return;
    }
    const bld = makeBuilding(rng, district, x, y, w, h, {
      streetEdges: edges,
      arterial: block.onArterial,
      corner,
    });
    city.buildings.push(bld);
  };

  if (perimeterMode) {
    let depthT = rng.range(56, Math.max(62, Math.min(118, bh * 0.4)));
    let depthB = rng.range(56, Math.max(62, Math.min(118, bh * 0.4)));
    const depthL = rng.range(56, Math.max(62, Math.min(118, bw * 0.4)));
    const depthR = rng.range(56, Math.max(62, Math.min(118, bw * 0.4)));
    const hasCourtyard = bh - depthT - depthB - 4 > minLot * 0.7;
    // With no room for a courtyard the two bands share the whole block: the
    // strip left in the middle would be just empty pavement.
    if (!hasCourtyard) {
      depthT = bh * 0.5 - 2;
      depthB = bh - depthT - 4;
    }
    const innerY = by + depthT + 2;
    const innerH = bh - depthT - depthB - 4;

    // The four perimeter strips, each split into plots.
    const [wLo, wHi] = lot(bw);
    const [iLo, iHi] = lot(innerH);
    const strips = [
      { side: 'top', lots: splitStrip(rng, bx, bw, wLo, wHi), rect: (l) => [l.a, by, l.len, depthT] },
      { side: 'bottom', lots: splitStrip(rng, bx, bw, wLo, wHi), rect: (l) => [l.a, by + bh - depthB, l.len, depthB] },
    ];
    if (hasCourtyard) {
      strips.push(
        { side: 'left', lots: splitStrip(rng, innerY, innerH, iLo, iHi), rect: (l) => [bx, l.a, depthL, l.len] },
        { side: 'right', lots: splitStrip(rng, innerY, innerH, iLo, iHi), rect: (l) => [bx + bw - depthR, l.a, depthR, l.len] }
      );
    }

    // One or two plots stay empty: they're the alleys (골목) leading to the courtyard.
    // Without them the cars parked inside would be inaccessible.
    const alleyMap = new Map();
    if (hasCourtyard) {
      const count = rng.chance(0.35) ? 2 : 1;
      const used = new Set();
      for (let k = 0; k < count; k++) {
        const si = rng.int(0, strips.length - 1);
        if (used.has(si)) continue;
        used.add(si);
        const lots = strips[si].lots;
        if (lots.length < 2) continue;
        alleyMap.set(si, rng.int(0, lots.length - 1));
      }
    }

    strips.forEach((strip, si) => {
      const alleyIdx = alleyMap.get(si);
      strip.lots.forEach((lot, li) => {
        const [x, y, w, h] = strip.rect(lot);
        if (li === alleyIdx) {
          // Alley: through asphalt, no building.
          const narrow = Math.min(w, h) === w ? { x, y, w: Math.min(w, 58), h } : { x, y, w, h: Math.min(h, 58) };
          block.yards.push(narrow);
          block.alleys.push(narrow);
          return;
        }
        push(x, y, w, h, [strip.side], li === 0);
      });
    });

    if (hasCourtyard) {
      // Inner courtyard: parking, generators, bins.
      const cy = { x: bx + depthL + 2, y: innerY, w: bw - depthL - depthR - 4, h: innerH };
      if (cy.w > 30) {
        block.yards.push(cy);
        block.courtyard = cy;
        if (alleyMap.size > 0) block.reachable = true;
      }
    }
  } else {
    // Small block: full grid.
    const [cLo, cHi] = lot(bw);
    const [rLo, rHi] = lot(bh);
    const cols = splitStrip(rng, bx, bw, cLo, cHi);
    for (const col of cols) {
      const rows = splitStrip(rng, by, bh, rLo, rHi);
      for (const row of rows) {
        const edges = [];
        if (row.a <= by + 4) edges.push('top');
        if (row.a + row.len >= by + bh - 6) edges.push('bottom');
        if (col.a <= bx + 4) edges.push('left');
        if (col.a + col.len >= bx + bw - 6) edges.push('right');
        push(col.a, row.a, col.len - 3, row.len - 3, edges, edges.length >= 2);
      }
    }
  }
}

/**
 * Composite block: the grid's rectangle is split into two or three rectangles
 * with no road in between, and one of them isn't built on — a garden, a
 * car park, a square. From above the buildings draw an L or a band, and
 * the block stops being a full square. They all stay rectangles: between two
 * pieces there's both their pavements, that is a pedestrian passage.
 */
function splitComposite(rng, x, y, w, h) {
  const use = rng.pick(['park', 'park', 'parking', 'plaza']);
  const open = (r) => ({ ...r, type: use === 'park' ? 'park' : 'urban', use: use === 'park' ? null : use });
  const built = (r) => ({ ...r, type: 'urban', use: null });
  if (rng.chance(0.6)) {
    // Corner: the open part takes a corner, the built part wraps round it in an L.
    const ow = Math.min(OPEN_MAX, Math.max(130, w * rng.range(0.36, 0.5)));
    const oh = Math.min(OPEN_MAX, Math.max(130, h * rng.range(0.36, 0.55)));
    const left = rng.chance(0.5);
    const top = rng.chance(0.5);
    const ox = left ? x : x + w - ow;
    const oy = top ? y : y + h - oh;
    // The L's long arm is on the block's long side.
    if (w >= h) {
      return [
        open({ x: ox, y: oy, w: ow, h: oh }),
        built({ x: left ? x + ow : x, y: oy, w: w - ow, h: oh }),
        built({ x, y: top ? y + oh : y, w, h: h - oh }),
      ];
    }
    return [
      open({ x: ox, y: oy, w: ow, h: oh }),
      built({ x: ox, y: top ? y + oh : y, w: ow, h: h - oh }),
      built({ x: left ? x + ow : x, y, w: w - ow, h }),
    ];
  }
  // Band: the open part takes a whole side, on the block's long side.
  if (w >= h) {
    const oh = Math.min(OPEN_MAX, Math.max(120, h * rng.range(0.32, 0.45)));
    const top = rng.chance(0.5);
    return [
      open({ x, y: top ? y : y + h - oh, w, h: oh }),
      built({ x, y: top ? y + oh : y, w, h: h - oh }),
    ];
  }
  const ow = Math.min(OPEN_MAX, Math.max(120, w * rng.range(0.32, 0.45)));
  const left = rng.chance(0.5);
  return [
    open({ x: left ? x : x + w - ow, y, w: ow, h }),
    built({ x: left ? x + ow : x, y, w: w - ow, h }),
  ];
}

/** Surface car park (주차장): a lot with bays, open onto the road. */
function fillParkingBlock(rng, city, block) {
  const lot = { x: block.x + SIDEWALK, y: block.y + SIDEWALK, w: block.w - SIDEWALK * 2, h: block.h - SIDEWALK * 2 };
  if (lot.w < 40 || lot.h < 40) return;
  block.yards.push(lot);
  block.courtyard = lot;
  block.reachable = true;
  // The attendant's booth, in a corner.
  city.props.push({ type: 'kiosk', x: lot.x + 20, y: lot.y + 20, rot: 0, z: 40, solid: true, r: 18, word: '주차', accent: '#ffd24a' });
}

/** Paved square: trees in a row along the edge and benches beneath. */
function fillPlazaBlock(rng, city, block, district) {
  const m = SIDEWALK + 16;
  const x0 = block.x + m, y0 = block.y + m;
  const x1 = block.x + block.w - m, y1 = block.y + block.h - m;
  if (x1 - x0 < 40 || y1 - y0 < 40) return;
  const step = 64;
  for (let x = x0; x <= x1; x += step) {
    for (const y of [y0, y1]) city.props.push({ type: 'tree', x, y, rot: rng.range(0, 6.28), z: rng.range(52, 74), solid: false, r: 12, tint: rng.int(0, 2) });
  }
  for (let y = y0 + step; y < y1 - step * 0.5; y += step) {
    for (const x of [x0, x1]) city.props.push({ type: 'tree', x, y, rot: rng.range(0, 6.28), z: rng.range(52, 74), solid: false, r: 12, tint: rng.int(0, 2) });
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const n = rng.int(2, 4);
  for (let i = 0; i < n; i++) {
    const horiz = x1 - x0 >= y1 - y0;
    const t = (i + 0.5) / n;
    city.props.push({
      type: 'bench',
      x: horiz ? x0 + (x1 - x0) * t : cx + 24,
      y: horiz ? cy + 24 : y0 + (y1 - y0) * t,
      rot: horiz ? 0 : Math.PI / 2, z: 14, solid: false, r: 14,
    });
  }
  if (district.signDensity > 0.6 && rng.chance(0.5)) {
    city.props.push({ type: 'kiosk', x: cx, y: cy - 20, rot: 0, z: 40, solid: true, r: 18, word: rng.pick(SIGN_WORDS).ko, accent: district.accent });
  }
}

/** Piers and warehouses: a few huge volumes, rows of containers, cranes. */
function fillDockBlock(rng, city, block, district) {
  const bx = block.x + SIDEWALK;
  const by = block.y + SIDEWALK;
  const bw = block.w - SIDEWALK * 2;
  const bh = block.h - SIDEWALK * 2;
  if (bw < 60 || bh < 60) return;

  const mode = rng.next();
  if (mode < 0.3) {
    // Single warehouse with a sawtooth roof.
    const w = bw * rng.range(0.62, 0.95);
    const h = bh * rng.range(0.6, 0.92);
    const x = bx + (bw - w) / 2;
    const y = by + (bh - h) / 2;
    city.buildings.push(
      makeBuilding(rng, district, x, y, w, h, {
        style: 'warehouse',
        h3d: rng.int(38, 70),
        streetEdges: ['top', 'bottom'],
        signChance: 0.3,
      })
    );
    block.yards.push({ x: bx, y: by, w: bw, h: bh });
  } else if (mode < 0.82) {
    // Container yard.
    block.yards.push({ x: bx, y: by, w: bw, h: bh });
    const cw = 40, cl = 92;
    const cols = Math.floor(bw / (cw + 12));
    const rows = Math.floor(bh / (cl + 16));
    const palette = ['#c8493a', '#3f7ea8', '#cf9a2f', '#4a8f5e', '#8f5aa8', '#b7532f', '#4f6f8f'];
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (rng.chance(0.22)) continue;
        const x = bx + 8 + i * (cw + 12);
        const y = by + 10 + j * (cl + 16);
        const stack = rng.int(1, 3);
        city.buildings.push({
          x, y, w: cw, h: cl,
          h3d: 26 * stack,
          elev: 0,
          style: 'container',
          color: rng.pick(palette),
          roofColor: '#2c3336',
          variant: stack,
          litSeed: rng.int(0, 9999),
          district: district.id,
          solid: true,
          signs: [],
          landmark: false,
          ac: 0,
          water: false,
        });
      }
    }
    if (rng.chance(0.75)) {
      city.props.push({ type: 'crane', x: bx + bw * rng.range(0.2, 0.8), y: by + bh * rng.range(0.2, 0.8), rot: rng.chance(0.5) ? 0 : Math.PI / 2, z: 150, solid: true, r: 26 });
    }
  } else {
    block.yards.push({ x: bx, y: by, w: bw, h: bh });
    // Empty yard with tanks.
    const n = rng.int(2, 5);
    for (let i = 0; i < n; i++) {
      const r = rng.range(26, 46);
      city.props.push({
        type: 'tank',
        x: bx + rng.range(r, bw - r),
        y: by + rng.range(r, bh - r),
        rot: 0, z: r * 1.5, solid: true, r,
      });
    }
  }
}

/** Namsan: wooded hill, paths and N Seoul Tower. */
function fillParkBlock(rng, city, block, district, isTowerBlock) {
  block.yards.push({ x: block.x, y: block.y, w: block.w, h: block.h });
  const n = Math.floor((block.w * block.h) / 5200);
  const mx = Math.min(14, block.w * 0.3);
  const my = Math.min(14, block.h * 0.3);
  for (let i = 0; i < n; i++) {
    const x = block.x + rng.range(mx, block.w - mx);
    const y = block.y + rng.range(my, block.h - my);
    city.props.push({ type: 'tree', x, y, rot: rng.range(0, 6.28), z: rng.range(46, 82), solid: false, r: 13, tint: rng.int(0, 2) });
  }
  if (isTowerBlock) {
    const w = 74, h = 74;
    const x = block.x + block.w / 2 - w / 2;
    const y = block.y + block.h / 2 - h / 2;
    city.buildings.push({
      x, y, w, h,
      h3d: 470,
      elev: 0,
      style: 'tower',
      color: '#8d9099',
      roofColor: '#c9ccd4',
      variant: 0,
      litSeed: 1,
      district: district.id,
      solid: true,
      signs: [],
      landmark: true,
      ac: 0,
      water: false,
      name: 'N Seoul Tower',
    });
    city.landmarks.push({ name: 'N Seoul Tower', hangul: 'N서울타워', x: x + w / 2, y: y + h / 2 });
  }
}

/**
 * Countryside (경기도): fields, greenhouses and farmhouses. A rural block is huge — it's born
 * from merging many cells without roads — so it isn't filled with plots:
 * it's divided into fields, and only some of these are built on. Fields aren't
 * buildings or courtyards: they're a separate list (`block.fields`) the ground
 * draws, because they must neither stop anyone nor enter the solids' indices.
 */
function fillRuralBlock(rng, city, block, district) {
  const pad = 14;
  const area = { x: block.x + pad, y: block.y + pad, w: block.w - pad * 2, h: block.h - pad * 2 };
  if (area.w < 70 || area.h < 70) {
    block.yards.push(area);
    return;
  }
  block.fields = [];
  const cols = Math.max(1, Math.round(area.w / rng.range(210, 340)));
  const rows = Math.max(1, Math.round(area.h / rng.range(190, 310)));
  const cw = area.w / cols;
  const ch = area.h / rows;

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const fx = area.x + i * cw + 6;
      const fy = area.y + j * ch + 6;
      const fw = cw - 12;
      const fh = ch - 12;
      if (fw < 40 || fh < 40) continue;
      const roll = rng.next();

      if (roll < 0.13 && fw > 110 && fh > 90) {
        // Farmhouse: low house plus a barn, separate and not aligned.
        const hw = rng.range(52, Math.min(96, fw * 0.5));
        const hh = rng.range(44, Math.min(80, fh * 0.5));
        city.buildings.push(makeBuilding(rng, district, fx + rng.range(4, fw - hw - 4), fy + rng.range(4, fh - hh - 4), hw, hh, {
          style: 'brick', h3d: rng.int(24, 38), signChance: 0,
        }));
        const bw = rng.range(60, Math.min(120, fw * 0.6));
        const bh = rng.range(38, Math.min(64, fh * 0.4));
        city.buildings.push(makeBuilding(rng, district, fx + rng.range(4, Math.max(5, fw - bw - 4)), fy + fh - bh - rng.range(4, 20), bw, bh, {
          style: 'warehouse', h3d: rng.int(28, 46), signChance: 0,
        }));
        city.props.push({ type: 'silo', x: fx + fw - 22, y: fy + 24, rot: 0, z: 74, solid: true, r: 16 });
        block.yards.push({ x: fx, y: fy + fh * 0.5, w: fw, h: fh * 0.5 });
      } else if (roll < 0.30 && fw > 130 && fh > 70) {
        // Greenhouses (비닐하우스): rows of plastic tunnels, the most recognisable sign
        // of the Korean countryside seen from above.
        const n = Math.min(5, Math.max(2, Math.floor(fh / 38)));
        const gh = Math.min(26, fh / n - 8);
        for (let k = 0; k < n; k++) {
          city.buildings.push(makeBuilding(rng, district, fx + 6, fy + k * (gh + 10), fw - 12, gh, {
            style: 'greenhouse', h3d: rng.int(16, 24), color: '#c6d3c8', signChance: 0,
          }));
        }
      } else {
        block.fields.push({
          x: fx, y: fy, w: fw, h: fh,
          crop: rng.int(0, 3),
          rows: rng.chance(0.5),
          wet: rng.chance(0.45), // flooded paddy field
        });
        if (rng.chance(0.4)) {
          city.props.push({
            type: 'tree', x: fx + rng.range(6, fw - 6), y: fy + (rng.chance(0.5) ? 4 : fh - 4),
            rot: rng.range(0, 6.28), z: rng.range(48, 76), solid: false, r: 12, tint: rng.int(0, 2),
          });
        }
      }
    }
  }
}

/**
 * Gimpo airport. Runway, taxiway and apron aren't buildings: they're painted
 * surfaces (`city.runways` / `city.aprons`), like zebra crossings — so they don't
 * stop anything and don't enter the radial sort. What's seen as a
 * volume is the terminal, the tower and the hangars.
 */
function fillAirportBlock(rng, city, block, district) {
  const horiz = block.w >= block.h;
  const L = horiz ? block.w : block.h; // length, along the runway
  const D = horiz ? block.h : block.w; // depth, from the runway side to the terminal
  const at = (u, v, uw, vh) => (horiz
    ? { x: block.x + u, y: block.y + v, w: uw, h: vh }
    : { x: block.x + v, y: block.y + u, w: vh, h: uw });

  const rwLen = L * 0.9;
  const rwOff = (L - rwLen) / 2;
  const rw = at(rwOff, D * 0.06, rwLen, Math.min(104, D * 0.2));
  city.runways.push({ ...rw, horiz, name: horiz ? '14R/32L' : '18/36' });
  const tw = at(rwOff + 30, D * 0.32, rwLen - 60, Math.min(46, D * 0.09));
  city.taxiways.push({ ...tw, horiz });
  // Two taxiways connecting runway and apron: without them, the parked plane
  // looks as if it landed in the middle of the lawn.
  for (const t of [0.16, 0.74]) {
    city.taxiways.push({ ...at(rwOff + rwLen * t, D * 0.16, 44, D * 0.2), horiz: !horiz });
  }
  const apron = at(rwOff + 40, D * 0.44, rwLen * 0.72, D * 0.26);
  city.aprons.push(apron);

  // Stands: a row along the apron. Planes are put there at boot
  // (`traffic.placeSpecialVehicles`), not here: generation doesn't know about vehicles.
  const slots = Math.max(3, Math.floor((horiz ? apron.w : apron.h) / 190));
  for (let i = 0; i < slots; i++) {
    const t = (i + 0.5) / slots;
    const sx = horiz ? apron.x + apron.w * t : apron.x + apron.w * 0.5;
    const sy = horiz ? apron.y + apron.h * 0.5 : apron.y + apron.h * t;
    city.airSpots.push({
      x: sx, y: sy,
      angle: horiz ? -Math.PI / 2 : Math.PI, // nose towards the taxiway
      kind: i % 3 === 1 ? 'heli' : 'plane',
    });
  }

  // Terminal, control tower, hangars: all on the side away from the runway.
  const term = at(rwOff + rwLen * 0.24, D * 0.76, rwLen * 0.44, Math.max(60, D * 0.17));
  city.buildings.push(makeBuilding(rng, district, term.x, term.y, term.w, term.h, {
    style: 'glass', h3d: 62, color: '#7f8b96', signChance: 0,
  }));
  city.landmarks.push({ name: 'Gimpo Airport', hangul: '김포공항', x: term.x + term.w / 2, y: term.y + term.h / 2 });
  const tower = at(rwOff + rwLen * 0.2, D * 0.78, 46, 46);
  city.buildings.push(makeBuilding(rng, district, tower.x, tower.y, tower.w, tower.h, {
    style: 'tower', h3d: 172, color: '#9aa3ad', signChance: 0,
  }));
  for (let i = 0; i < 3; i++) {
    const hg = at(rwOff + rwLen * (0.72 + i * 0.1), D * 0.66, rwLen * 0.085, Math.max(56, D * 0.15));
    city.buildings.push(makeBuilding(rng, district, hg.x, hg.y, hg.w, hg.h, {
      style: 'warehouse', h3d: rng.int(52, 68), signChance: 0,
    }));
  }
  // Windsock and beacons: two signs that say “flying happens here” even from far away.
  for (const t of [0.08, 0.92]) {
    const p = at(rwOff + rwLen * t, D * 0.26, 0, 0);
    city.props.push({ type: 'windsock', x: p.x, y: p.y, rot: 0, z: 62, solid: false, r: 9 });
  }
  const fuel = at(rwOff + rwLen * 0.8, D * 0.5, 0, 0);
  for (let i = 0; i < 3; i++) {
    city.props.push({ type: 'tank', x: fuel.x + (horiz ? i * 74 : 0), y: fuel.y + (horiz ? 0 : i * 74), rot: 0, z: 54, solid: true, r: 30 });
  }
  block.yards.push({ x: apron.x, y: apron.y, w: apron.w, h: apron.h });
}

/**
 * Incheon port: container yard, sheds, cranes. The real piers (`city.piers`)
 * go out from the embankment towards the sea and are born in `generateCity`, because they live
 * *outside* the block — west of the seafront there are no more cells.
 */
function fillPortBlock(rng, city, block, district) {
  const bx = block.x + SIDEWALK;
  const by = block.y + SIDEWALK;
  const bw = block.w - SIDEWALK * 2;
  const bh = block.h - SIDEWALK * 2;
  block.yards.push({ x: bx, y: by, w: bw, h: bh });

  // Customs sheds on the land side, containers and cranes towards the water.
  const shedW = Math.min(230, bw * 0.22);
  for (let i = 0; i < 3; i++) {
    const y = by + bh * (0.12 + i * 0.3);
    const h = Math.min(150, bh * 0.22);
    city.buildings.push(makeBuilding(rng, district, bx + bw - shedW - 20, y, shedW, h, {
      style: 'warehouse', h3d: rng.int(44, 68), streetEdges: ['right'], signChance: 0.4,
    }));
  }

  const palette = ['#c8493a', '#3f7ea8', '#cf9a2f', '#4a8f5e', '#8f5aa8', '#b7532f', '#4f6f8f'];
  const cw = 40, cl = 92;
  const yardW = bw - shedW - 70;
  const cols = Math.floor(yardW / (cw + 14));
  const rows = Math.floor(bh / (cl + 18));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      if (rng.chance(0.3)) continue;
      city.buildings.push({
        x: bx + 14 + i * (cw + 14), y: by + 12 + j * (cl + 18), w: cw, h: cl,
        h3d: 26 * rng.int(1, 3), elev: 0, style: 'container', color: rng.pick(palette),
        roofColor: '#2c3336', variant: rng.int(1, 3), litSeed: rng.int(0, 9999),
        district: district.id, solid: true, signs: [], landmark: false, ac: 0, water: false,
      });
    }
  }
  for (let i = 0; i < 3; i++) {
    city.props.push({
      type: 'crane', x: bx + 30, y: by + bh * (0.2 + i * 0.3),
      rot: Math.PI / 2, z: 168, solid: true, r: 28,
    });
  }
  city.landmarks.push({ name: 'Container terminal', hangul: '컨테이너 터미널', x: bx + bw * 0.4, y: by + bh / 2 });
}

/** Street furniture along a block's edges. */
function decorateBlockEdges(rng, city, block, district) {
  const step = 132;
  // The pavement is the block's inner band: furniture goes there, not on the asphalt.
  // Kiosks and vending machines reach an 18 px radius: at the centre of the
  // 20 px band they physically stayed on the asphalt. The centre goes on the
  // pavement's inner margin, with the whole footprint off the carriageway.
  const m = SIDEWALK;
  const edges = [
    { x0: block.x, y0: block.y + m, dx: 1, dy: 0, len: block.w },
    { x0: block.x, y0: block.y + block.h - m, dx: 1, dy: 0, len: block.w },
    { x0: block.x + m, y0: block.y, dx: 0, dy: 1, len: block.h },
    { x0: block.x + block.w - m, y0: block.y, dx: 0, dy: 1, len: block.h },
  ];
  for (const e of edges) {
    const count = Math.floor(e.len / step);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = e.x0 + e.dx * e.len * t;
      const y = e.y0 + e.dy * e.len * t;
      const roll = rng.next();
      if (roll < 0.46) {
        city.props.push({ type: 'lamp', x, y, rot: e.dx ? 0 : Math.PI / 2, z: 96, solid: false, r: 6 });
      } else if (roll < 0.46 + district.treeDensity) {
        city.props.push({ type: 'tree', x, y, rot: rng.range(0, 6.28), z: rng.range(52, 78), solid: false, r: 12, tint: rng.int(0, 2) });
      } else if (roll < 0.62) {
        city.props.push({ type: 'vending', x, y, rot: e.dx ? 0 : Math.PI / 2, z: 34, solid: true, r: 12 });
      } else if (roll < 0.7) {
        city.props.push({ type: 'bin', x, y, rot: 0, z: 22, solid: false, r: 9 });
      } else if (roll < 0.76) {
        city.props.push({ type: 'hydrant', x, y, rot: 0, z: 16, solid: false, r: 6 });
      } else if (roll < 0.82) {
        city.props.push({ type: 'bench', x, y, rot: e.dx ? 0 : Math.PI / 2, z: 14, solid: false, r: 14 });
      } else if (roll < 0.87 && district.signDensity > 0.6) {
        city.props.push({ type: 'kiosk', x, y, rot: e.dx ? 0 : Math.PI / 2, z: 40, solid: true, r: 18, word: rng.pick(SIGN_WORDS).ko, accent: district.accent });
      } else if (roll < 0.9) {
        city.props.push({ type: 'busstop', x, y, rot: e.dx ? 0 : Math.PI / 2, z: 44, solid: false, r: 20 });
      }
    }
  }
}

/** Courtyard props: bins, generators, pallets, abandoned cars. */
function decorateYards(rng, city, block) {
  for (const y of block.yards) {
    const n = Math.floor((y.w * y.h) / 9000);
    for (let i = 0; i < n; i++) {
      const px = y.x + rng.range(12, Math.max(13, y.w - 12));
      const py = y.y + rng.range(12, Math.max(13, y.h - 12));
      const roll = rng.next();
      if (roll < 0.3) city.props.push({ type: 'bin', x: px, y: py, rot: rng.range(0, 6.28), z: 24, solid: false, r: 10 });
      else if (roll < 0.5) city.props.push({ type: 'pallet', x: px, y: py, rot: rng.range(0, 6.28), z: 10, solid: false, r: 12 });
      else if (roll < 0.66) city.props.push({ type: 'ac_unit', x: px, y: py, rot: rng.range(0, 6.28), z: 26, solid: true, r: 11 });
      else if (roll < 0.76) city.props.push({ type: 'barrier', x: px, y: py, rot: rng.range(0, 6.28), z: 20, solid: false, r: 13 });
    }
  }
}

// ---------------------------------------------------------------------------
// SHOPS AND BUSINESSES
// ---------------------------------------------------------------------------
// Everything that follows runs **after** generation and with its own rng: a single
// extra `rng.*` on the main sequence would redraw the entire city (see
// HANDOFF, determinism). Here only *who* is behind an already drawn façade
// is decided — the interior floor plan is born at runtime, on the first visit.

const OUTWARD = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
const DOOR_OUT = 11; // how far the door juts out from the façade, onto the pavement

/** Entry point on a building's `edge` side, already on the pavement. */
function doorPoint(b, edge) {
  const [nx, ny] = OUTWARD[edge];
  const cx = edge === 'left' ? b.x : edge === 'right' ? b.x + b.w : b.x + b.w / 2;
  const cy = edge === 'top' ? b.y : edge === 'bottom' ? b.y + b.h : b.y + b.h / 2;
  return { x: cx + nx * DOOR_OUT, y: cy + ny * DOOR_OUT, nx, ny, edge };
}

/** A building can host a business only if it has a façade on the street. */
function shopCandidate(b) {
  return b.edges && b.edges.length > 0 && !b.landmark && !b.flat
    && b.w >= 40 && b.h >= 40 && b.style !== 'container';
}

function makeShop(city, rng, b, edge, groundId, mix) {
  const door = doorPoint(b, edge);
  // How many floors: the volume's height, not a dice roll. A Gangnam building
  // really has four signs in a column, a little Hongdae house has one.
  const levels = clamp(1 + Math.floor((b.h3d - 30) / 46), 1, 4);
  const biz = [groundId];
  for (let i = 1; i < levels; i++) biz.push(rng.pick(mix.upper));
  const first = BUSINESSES[groundId];
  const shop = {
    id: city.shops.length,
    x: door.x, y: door.y, nx: door.nx, ny: door.ny, edge,
    w: b.w, h: b.h,
    building: b,
    district: b.district,
    biz,
    name: first.label,
    hangul: first.hangul,
    blip: first.blip || null,
    seed: (city.seed + b.x * 7919 + b.y * 104729 + city.shops.length * 31) >>> 0,
  };
  b.shop = shop;
  city.shops.push(shop);
  return shop;
}

function placeShops(city) {
  const rng = new Rng((city.seed ^ 0x5e0c1) >>> 0);
  city.shops = [];
  // One door every 80 px: two shopfronts side by side would become an unreadable
  // hint and a row of overlapping signs.
  const doors = new SpatialGrid(city.w, city.h, 160);
  const near = [];

  for (const b of city.buildings) {
    if (!shopCandidate(b)) continue;
    const district = DISTRICT_BY_ID[b.district] || DISTRICTS[0];
    const mix = DISTRICT_MIX[b.district] || DISTRICT_MIX.hongdae;
    if (!rng.chance(district.signDensity * 0.55)) continue;
    const edge = rng.pick(b.edges);
    const door = doorPoint(b, edge);
    doors.queryCircle(door.x, door.y, 80, near);
    if (near.some((d) => (d.px - door.x) ** 2 + (d.py - door.y) ** 2 < 80 * 80)) continue;
    const shop = makeShop(city, rng, b, edge, rng.pick(mix.ground), mix);
    doors.insertRect({ x: door.x - 1, y: door.y - 1, w: 2, h: 2, px: shop.x, py: shop.y });
  }

  // The district hospital becomes a place you really enter: the ward
  // was already there as a respawn point, the door was missing.
  for (const hsp of city.hospitals) {
    let best = null;
    let bestD = Infinity;
    for (const b of city.buildings) {
      if (b.district !== hsp.district || !shopCandidate(b)) continue;
      const d = (b.x + b.w / 2 - hsp.x) ** 2 + (b.y + b.h / 2 - hsp.y) ** 2;
      if (d < bestD) { bestD = d; best = b; }
    }
    if (!best) continue;
    const mix = DISTRICT_MIX[best.district] || DISTRICT_MIX.hongdae;
    if (best.shop) retitle(best.shop, 'clinic');
    else makeShop(city, rng, best, rng.pick(best.edges), 'clinic', mix);
    // The blip (and the respawn after death) move to the door.
    hsp.x = best.shop.x;
    hsp.y = best.shop.y;
    hsp.shop = best.shop;
  }

  ensurePawnShops(city, rng);
}

/** Changes the trade of the ground floor of an already placed shopfront. */
function retitle(shop, id) {
  const biz = BUSINESSES[id];
  shop.biz[0] = id;
  shop.name = biz.label;
  shop.hangul = biz.hangul;
  shop.blip = biz.blip || null;
}

/**
 * One pawnshop per district. `shops.MARKETS` gives each of the seven
 * neighbourhoods its own buy-back percentage — 0.34 at the port, 0.50 in Gangnam — but
 * `pawn` was a mix entry like the others and chance left three districts
 * without one. The three most distinctive rows of the table (weapons at 0.68 and cars at 1.35
 * at the port, ammo at 1.40 in the countryside) could only be reached through the
 * garage's price, and the market couldn't all be seen (§6).
 *
 * Same shape as the garages and the clinic: we look at what has already come out of
 * chance and **only fill the gap**, so a district that already has three stays
 * as it is. First we try to change the trade of an existing shopfront: an extra door
 * means an extra sign on a façade that already had its own.
 * Clinics and 총포상 are untouchable — they're the two businesses a district
 * can't be left without.
 */
function ensurePawnShops(city, rng) {
  const have = new Set();
  for (const s of city.shops) if (s.biz[0] === 'pawn') have.add(s.district);
  for (const d of DISTRICTS) {
    if (have.has(d.id)) continue;
    const dx = d.seed.x * city.w;
    const dy = d.seed.y * city.h;
    let shop = null;
    let bestD = Infinity;
    for (const s of city.shops) {
      if (s.district !== d.id || s.biz[0] === 'clinic' || s.biz[0] === 'guns') continue;
      const dd = (s.x - dx) ** 2 + (s.y - dy) ** 2;
      if (dd < bestD) { bestD = dd; shop = s; }
    }
    if (shop) { retitle(shop, 'pawn'); continue; }
    // No convertible shopfront in the whole district (it happens in the countryside and
    // at the airport, where houses are few): one is opened.
    let b = null;
    bestD = Infinity;
    for (const q of city.buildings) {
      if (q.district !== d.id || !shopCandidate(q) || q.shop || q.garage) continue;
      const dd = (q.x + q.w / 2 - dx) ** 2 + (q.y + q.h / 2 - dy) ** 2;
      if (dd < bestD) { bestD = dd; b = q; }
    }
    if (b) makeShop(city, rng, b, rng.pick(b.edges), 'pawn', DISTRICT_MIX[d.id] || DISTRICT_MIX.hongdae);
  }
}

/**
 * Paint shops (도색), one per district. The bay is **on the street**,
 * in front of a shutter: inner courtyards would be the right place but in the whole of
 * Seoul there are eleven, and only four wide enough for a car.
 * One per district is the compromise: more and the wanted level becomes a formality,
 * fewer and you get there with four stars attached to your bumper.
 */
const BAY = { len: 56, wid: 78 };

function placeGarages(city) {
  city.garages = [];
  for (const d of DISTRICTS) {
    const dx = d.seed.x * city.w;
    const dy = d.seed.y * city.h;
    let best = null;
    let bestEdge = null;
    let bestD = Infinity;
    for (const b of city.buildings) {
      if (!shopCandidate(b) || b.shop || b.garage) continue;
      for (const edge of b.edges) {
        // The shutter has to fit: on a small shop's short side it doesn't.
        const span = edge === 'top' || edge === 'bottom' ? b.w : b.h;
        if (span < BAY.wid + 8) continue;
        const dd = (b.x + b.w / 2 - dx) ** 2 + (b.y + b.h / 2 - dy) ** 2;
        if (dd < bestD) { bestD = dd; best = b; bestEdge = edge; }
      }
    }
    if (!best) continue;
    best.garage = true;
    const door = doorPoint(best, bestEdge);
    const horiz = bestEdge === 'top' || bestEdge === 'bottom';
    const w = horiz ? BAY.wid : BAY.len;
    const h = horiz ? BAY.len : BAY.wid;
    const cx = door.x + door.nx * (BAY.len / 2 - DOOR_OUT);
    const cy = door.y + door.ny * (BAY.len / 2 - DOOR_OUT);
    city.garages.push({
      x: cx - w / 2, y: cy - h / 2, w, h,
      cx, cy, edge: bestEdge, horiz,
      door: { x: door.x, y: door.y },
      building: best,
      district: d.id,
      name: d.name,
    });
  }
}

// ---------------------------------------------------------------------------
// GANG TERRITORIES
// ---------------------------------------------------------------------------
// Like the shopfronts: they run after generation, with their own rng, and read only
// data already produced. A territory isn't new geometry — it's a courtyard, a
// yard or a shed that already existed, with an owner and a tag on the ground.

const TURF_ANCHORS = [
  { gang: 'baekho', district: 'hongdae' },
  { gang: 'hwangso', district: 'myeongdong' },
  { gang: 'heuksa', district: 'docks' },
  { gang: 'cheolma', district: 'gyeonggi' },
  { gang: 'heuksa', district: 'gimpo' },
  { gang: 'baekho', district: 'itaewon' },
];

// What the place is called. It depends on *what* it is, not on where the plan wanted
// to put it: the preferred district often has no good courtyards and the search
// ends up elsewhere, and a “yard behind the club” in the middle of containers jars.
const TURF_PLACES = {
  urban: ['The yard behind the club', 'Debt Alley', 'Behind the market'],
  dock: ['Warehouse 7', 'The container yard'],
  port: ['Warehouse 7', 'The north quay'],
  rural: ['The shed on the county road', 'The depot among the fields'],
};

function placeTurfs(city) {
  const rng = new Rng((city.seed ^ 0x9a11d) >>> 0);
  city.turfs = [];

  // Candidates: spaces already enclosed and already awkward to cross. Shady business
  // wants a place nobody passes through, not a square.
  const spots = [];
  for (const b of city.blocks) {
    // The car parks and squares of composite blocks are open onto the road: the big
    // yard would win the area contest, and a gang would take a public place.
    if (b.turf || b.type === 'airport' || b.use) continue;
    if (b.type === 'urban') {
      if (b.courtyard && b.courtyard.w > 110 && b.courtyard.h > 80) spots.push({ block: b, area: b.courtyard });
      else {
        for (const y of b.yards) {
          if (y.w > 100 && y.h > 74) { spots.push({ block: b, area: y }); break; }
        }
      }
    } else if (b.type === 'dock' || b.type === 'port' || b.type === 'rural') {
      // In the countryside a farmhouse's yard is enough: with the neighbourhoods' grain (§5.47)
      // Gyeonggi can be left without a single dock-type yard, and the gang would end up in town.
      const [mw, mh] = b.type === 'rural' ? [100, 74] : [200, 150];
      for (const y of b.yards) {
        // A rural block spans several districts: all its farmyards are candidates.
        if (y.w > mw && y.h > mh) { spots.push({ block: b, area: y }); if (b.type !== 'rural') break; }
      }
    }
  }

  for (const a of TURF_ANCHORS) {
    const g = GANGS.find((q) => q.id === a.gang);
    const d = DISTRICT_BY_ID[a.district];
    if (!g || !d) continue;
    const ax = d.seed.x * city.w;
    const ay = d.seed.y * city.h;
    // The right district comes before distance: a gang that holds the docks
    // can't end up with a Gangnam courtyard because it was two metres closer.
    // Only if there's really nothing in that district is the search widened.
    let best = null;
    // 2: block and courtyard in the district; 1: at least the courtyard; 0: the nearest.
    for (const strict of [2, 1, 0]) {
      let bestD = Infinity;
      for (const s of spots) {
        if (s.taken) continue;
        const cx = s.area.x + s.area.w / 2;
        const cy = s.area.y + s.area.h / 2;
        // What counts is where the courtyard is, not the block's centre: a huge rural
        // block is “Gyeonggi's” even when its yard already falls in the docks.
        const here = districtAtNorm(cx / city.w, cy / city.h).id === a.district;
        if (strict === 2 && (s.block.district !== a.district || !here)) continue;
        if (strict === 1 && !here) continue;
        // At equal distance the largest space wins: in a patch of a
        // hundred pixels neither the tag on the ground nor whoever should defend it fits.
        const dd = ((cx - ax) ** 2 + (cy - ay) ** 2) / (1 + (s.area.w * s.area.h) / 26000);
        if (dd < bestD) { bestD = dd; best = s; }
      }
      if (best) break;
    }
    if (!best) continue;
    best.taken = true;
    const area = best.area;
    const turf = {
      x: area.x, y: area.y, w: area.w, h: area.h,
      cx: area.x + area.w / 2, cy: area.y + area.h / 2,
      gang: g.id, name: g.name, hangul: g.hangul, color: g.color, trade: g.trade,
      place: (TURF_PLACES[best.block.type] || TURF_PLACES.urban)[city.turfs.length % 2],
      district: best.block.district,
      tag: rng.int(0, 3),
    };
    best.block.turf = turf;
    city.turfs.push(turf);

    // The furniture is what makes the shady trade readable: drums, stacked
    // crates, a floodlight pointed at the entrance and a burning bin.
    const n = 3 + rng.int(0, 3);
    for (let i = 0; i < n; i++) {
      const px = area.x + rng.range(18, Math.max(19, area.w - 18));
      const py = area.y + rng.range(18, Math.max(19, area.h - 18));
      const roll = rng.next();
      if (roll < 0.4) city.props.push({ type: 'drum', x: px, y: py, rot: rng.range(0, 6.28), z: 26, solid: true, r: 11 });
      else if (roll < 0.75) city.props.push({ type: 'crate', x: px, y: py, rot: rng.range(0, 6.28), z: 24, solid: true, r: 13 });
      else city.props.push({ type: 'floodlight', x: px, y: py, rot: rng.range(0, 6.28), z: 58, solid: true, r: 9 });
    }
    city.props.push({ type: 'brazier', x: turf.cx + rng.range(-30, 30), y: turf.cy + rng.range(-30, 30), rot: 0, z: 26, solid: false, r: 10 });
  }
}

/**
 * The Han bridges have a real deck (§5.48): on the water the altitude is zero, and a
 * bridge at altitude zero reads as a road painted on the river. Here the bridges'
 * altitude rises with a ramp from the bank up to `BRIDGE_DECK` above the water: the
 * slope physics feels it (you slow down going up, pick up speed
 * going down), the shading draws it, and the scene lays the shadow on the water.
 * It must be done at the end: before the grid it isn't known where the bridges are.
 */
function raiseBridges(city) {
  const base = city.elevationAt;
  const r = city.river;
  if (!r || !r.bridges.length) return;
  const spans = r.bridges.map((b) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2 }));
  const y0 = r.y0 - BRIDGE_RAMP;
  const y1 = r.y1 + BRIDGE_RAMP;
  city.elevationAt = (x, y) => {
    const e = base(x, y);
    if (y <= y0 || y >= y1) return e;
    for (const s of spans) {
      const out = x < s.x0 ? s.x0 - x : x > s.x1 ? x - s.x1 : 0;
      if (out > BRIDGE_SIDE) continue;
      // Soft ramp from the bank's altitude to the deck's; at the sides of the
      // ramp the altitude drops within `BRIDGE_SIDE` px, like an embankment's slope.
      const d = Math.min(y - y0, y1 - y);
      const t = smoothstep(clamp(d / BRIDGE_RAMP, 0, 1)) * (y > r.y0 && y < r.y1 ? (out ? 0 : 1) : smoothstep(1 - out / BRIDGE_SIDE));
      return Math.max(e, e + (BRIDGE_DECK - e) * t);
    }
    return e;
  };
  city.bridgeDeck = BRIDGE_DECK;
}

export function generateCity(seed = 20260730) {
  const rng = new Rng(seed);
  const W = WORLD.w, H = WORLD.h, M = WORLD.margin;

  const city = {
    w: W, h: H, seed,
    vLines: [], hLines: [],
    river: null,
    blocks: [],
    buildings: [],
    props: [],
    landmarks: [],
    crosswalks: [],
    intersections: [],
    // The airport's and port's painted surfaces: they're neither volumes nor solids.
    runways: [],
    taxiways: [],
    aprons: [],
    helipads: [],
    piers: [],
    // Where aircraft and boats spawn (traffic places them at boot).
    airSpots: [],
    boatSpots: [],
  };

  city.elevationAt = makeElevation(W, H, seed, SEA.x1 * W);
  city.urbanAt = makeUrbanity(W, H, seed);

  city.vLines = genLines(rng, W, M, 'v');
  city.hLines = genLines(rng, H, M, 'h');

  // --- Han river + bridges ---------------------------------------------------
  const ry0 = RIVER.y0 * H;
  const ry1 = RIVER.y1 * H;
  city.hLines = city.hLines.filter((l) => l.c + l.width / 2 < ry0 - 30 || l.c - l.width / 2 > ry1 + 30);
  city.river = { y0: ry0, y1: ry1, bridges: [] };

  // The two roads running along the Han are riverside roads, hence arterials: continuous
  // by definition. Without this the vertical arterials would end against the embankment
  // at a point where a superblock removed the cross street — a dead end.
  {
    const above = city.hLines.filter((l) => l.c < ry0);
    const below = city.hLines.filter((l) => l.c > ry1);
    for (const l of [above[above.length - 1], below[0]]) {
      if (!l) continue;
      if (!l.arterial) { l.arterial = true; l.width = 144; }
      l.keep = true;
    }
  }

  // --- Sea (서해) and seafront ------------------------------------------------
  // Same mechanism as the Han's embankments: the first road on this side of the water
  // becomes an arterial, so it's continuous and no cross street ends blind on the
  // shoreline. West of it, in `carveMesh`, nothing is left.
  {
    const seaX = SEA.x1 * W;
    let coast = null;
    for (const l of city.vLines) {
      // 72 = half an arterial: the line is about to be widened, and the sum must be done
      // on the width it will have, not on the one it has.
      if (l.c - 72 > seaX) { coast = l; break; }
    }
    if (coast) {
      coast.arterial = true;
      coast.width = 144;
      coast.keep = true;
      city.coastLine = coast;
      city.quayX = coast.c - coast.width / 2;     // road edge on the water side
      city.waterX = city.quayX - QUAY_W;          // where the “full” sea begins
    } else {
      city.quayX = 0;
      city.waterX = -1;
    }
  }

  // Three bridges: west, centre, east, chosen among the vertical arterials.
  const arterials = city.vLines.filter((l) => l.arterial && l.c > city.quayX);
  for (const frac of [0.32, 0.58, 0.86]) {
    let best = null;
    let bestD = Infinity;
    for (const a of arterials) {
      if (a.isBridge) continue;
      const d = Math.abs(a.c - frac * W);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (best) best.isBridge = true;
  }

  // --- Grid: superblocks, offsets, break at the river ------------------------
  carveMesh(rng, city, W, H);
  trimDeadEnds(city);
  for (const l of city.vLines) {
    if (l.isBridge) city.river.bridges.push({ x: l.c, w: l.width });
  }

  // The airport and port spans in world coordinates. They must be read now:
  // before, the widths weren't final; afterwards, they're needed to decide the type of
  // block the greedy merge is about to produce.
  for (const r of [city.airport, city.port]) {
    if (!r) continue;
    r.x = city.vLines[r.i0].c + city.vLines[r.i0].width / 2;
    r.y = city.hLines[r.j0].c + city.hLines[r.j0].width / 2;
    r.w = city.vLines[r.i1].c - city.vLines[r.i1].width / 2 - r.x;
    r.h = city.hLines[r.j1].c - city.hLines[r.j1].width / 2 - r.y;
  }
  const inside = (r, x, y) => r && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

  buildSegments(city.vLines, city.hLines, M * 0.5, H - M * 0.5);
  buildSegments(city.hLines, city.vLines, M * 0.5, W - M * 0.5);
  // The non-bridge verticals reach the embankment, not the last cross street:
  // otherwise the riverside would be left without roads.
  for (const l of city.vLines) {
    if (l.isBridge) continue;
    for (const s of l.segments) {
      if (s[1] < ry0 && s[1] > ry0 - 700) s[1] = ry0;
      if (s[0] > ry1 && s[0] < ry1 + 700) s[0] = ry1;
    }
  }

  // --- Blocks ----------------------------------------------------------------
  const vSpans = city.vLines.map(lineSpan);
  const hSpans = city.hLines.map(lineSpan);
  const NV = city.vLines.length;
  const NH = city.hLines.length;
  const cellsX = NV - 1;
  const cellsY = NH - 1;
  const used = new Uint8Array(cellsX * cellsY);
  const at = (i, j) => j * cellsX + i;

  // The cell containing the river generates no blocks and doesn't merge with the others.
  for (let j = 0; j < cellsY; j++) {
    if (city.hLines[j].c < ry1 && city.hLines[j + 1].c > ry0) {
      for (let i = 0; i < cellsX; i++) used[at(i, j)] = 1;
    }
  }

  const namsanCx = NAMSAN.x * W;
  const namsanCy = NAMSAN.y * H;
  const namsanR = NAMSAN.r * W;
  const peaks = HILLS.map((k) => ({ x: k.x * W, y: k.y * H, r: k.r * W }));
  let towerAssigned = false;

  // The cell west of the seafront is sea: no blocks, as for the river.
  if (city.coastIdx > 0) {
    for (let j = 0; j < cellsY; j++) {
      for (let i = 0; i < city.coastIdx; i++) used[at(i, j)] = 1;
    }
  }

  // Greedy merge of cells without roads into **rectangular** blocks: staying
  // rectangles, there's no need to touch collisions, tiles or pedestrians. The growth order
  // starts from the short side: always growing horizontally first turned the
  // slit left by an offset into a strip half the city long.
  for (let j = 0; j < cellsY; j++) {
    for (let i = 0; i < cellsX; i++) {
      if (used[at(i, j)]) continue;
      let i1 = i;
      let j1 = j;

      // Annexing column `c` requires it to be free on all the rows already taken.
      const canRight = (c) => {
        for (let r = j; r <= j1; r++) {
          if (used[at(c, r)] || city.vLines[c].on[r]) return false;
          if (r < j1 && city.hLines[r + 1].on[c]) return false;
        }
        return true;
      };
      const canDown = (r) => {
        for (let c = i; c <= i1; c++) {
          if (used[at(c, r)] || city.hLines[r].on[c]) return false;
          if (c < i1 && city.vLines[c + 1].on[r]) return false;
        }
        return true;
      };
      const right = () => { while (i1 + 1 < cellsX && canRight(i1 + 1)) i1++; };
      const down = () => { while (j1 + 1 < cellsY && canDown(j1 + 1)) j1++; };

      if (hSpans[j + 1].a - hSpans[j].b < vSpans[i + 1].a - vSpans[i].b) {
        down(); right();
      } else {
        right(); down();
      }

      for (let jj = j; jj <= j1; jj++) {
        for (let ii = i; ii <= i1; ii++) used[at(ii, jj)] = 1;
      }

      const x = vSpans[i].b;
      const y = hSpans[j].b;
      const w = vSpans[i1 + 1].a - x;
      const h = hSpans[j1 + 1].a - y;
      if (w < 30 || h < 30) continue;

      const cx = x + w / 2;
      const cy = y + h / 2;
      const district = districtAtNorm(cx / W, cy / H);
      const onArterial =
        city.vLines[i].arterial || city.vLines[i1 + 1].arterial ||
        city.hLines[j].arterial || city.hLines[j1 + 1].arterial;

      const inNamsan = Math.hypot(cx - namsanCx, cy - namsanCy) < namsanR;
      const onHill = peaks.some((k) => Math.hypot(cx - k.x, cy - k.y) < k.r);
      const nearRiver = Math.abs(cy - ry0) < 260 || Math.abs(cy - ry1) < 260;
      const u = city.urbanAt(cx, cy);

      let type = 'urban';
      if (inside(city.airport, cx, cy)) type = 'airport';
      else if (inside(city.port, cx, cy)) type = 'port';
      else if (onHill) type = 'park';
      // Cut too narrow even for a row of shops: a pocket park
      // (쌈지공원), which is what would really fit there.
      else if (w < 64 || h < 64) type = 'park';
      // Outside the city the block isn't a block: it's countryside, and now and then a wood.
      else if (u < RURAL_U) type = rng.chance(0.16) ? 'park' : 'rural';
      else if (district.id === 'docks' && (nearRiver || rng.chance(0.55))) type = 'dock';
      else if (rng.chance(0.045)) type = 'park';

      const emit = (x, y, w, h, type, use, composite = false) => {
        const block = { x, y, w, h, type, district: district.id, onArterial, yards: [], alleys: [] };
        if (use) block.use = use;
        if (composite) block.composite = true;
        city.blocks.push(block);

        if (use === 'parking') fillParkingBlock(rng, city, block);
        else if (use === 'plaza') fillPlazaBlock(rng, city, block, district);
        else if (type === 'urban') fillUrbanBlock(rng, city, block, district);
        else if (type === 'dock') fillDockBlock(rng, city, block, district);
        else if (type === 'rural') fillRuralBlock(rng, city, block, district);
        else if (type === 'airport') fillAirportBlock(rng, city, block, district);
        else if (type === 'port') fillPortBlock(rng, city, block, district);
        else {
          const isTower = inNamsan && !towerAssigned && Math.hypot(cx - namsanCx, cy - namsanCy) < namsanR * 0.45;
          if (isTower) towerAssigned = true;
          fillParkBlock(rng, city, block, district, isTower);
        }

        // Streetlights, benches and kiosks want a pavement: on the runway, in
        // the middle of the paddy fields and on the container yard there are no pavements.
        if (type !== 'airport' && type !== 'rural') decorateBlockEdges(rng, city, block, district);
        if (type !== 'airport' && use !== 'plaza') decorateYards(rng, city, block);
      };

      if (type === 'urban' && w >= 230 && h >= 230 && rng.chance(COMPOSITE)) {
        for (const part of splitComposite(rng, x, y, w, h)) emit(part.x, part.y, part.w, part.h, part.type, part.use, true);
      } else {
        emit(x, y, w, h, type);
      }
    }
  }

  // --- Han River Park: the band between the last road and the embankment ----
  {
    const above = city.hLines.filter((l) => l.c < ry0);
    const below = city.hLines.filter((l) => l.c > ry1);
    const lastAbove = above[above.length - 1];
    const firstBelow = below[0];
    const strips = [];
    if (lastAbove) {
      const y = lastAbove.c + lastAbove.width / 2;
      strips.push({ y, h: ry0 - 24 - y });
    }
    if (firstBelow) {
      const y = ry1 + 24;
      strips.push({ y, h: firstBelow.c - firstBelow.width / 2 - y });
    }
    for (const strip of strips) {
      if (strip.h < 26) continue;
      for (let i = 0; i < vSpans.length - 1; i++) {
        const x = vSpans[i].b;
        const w = vSpans[i + 1].a - x;
        if (w < 45) continue;
        // The riverside ends where the sea begins: without this line the Han
        // Park continues onto the water and you find a row of trees offshore.
        if (x < city.quayX) continue;
        const district = districtAtNorm((x + w / 2) / W, (strip.y + strip.h / 2) / H);
        const block = {
          x, y: strip.y, w, h: strip.h,
          type: 'park', district: district.id, onArterial: false,
          yards: [], alleys: [], riverside: true,
        };
        city.blocks.push(block);
        fillParkBlock(rng, city, block, district, false);
      }
    }
  }

  // --- Coast, piers and moorings ---------------------------------------------
  // The shoreline is wavy (`coastAt`) but **always west of `waterX`**: the road
  // grid has already been cut on that value, and a coast straying east
  // would drown the seafront. Piers are land inside the water, so `isWater`
  // must know about them: it's the only exception besides bridges.
  if (city.waterX > 0) {
    const cs = (seed >> 3) & 0xffff;
    // The shoreline swings a lot — up to half a kilometre of tidal flat
    // (갯벌) between the water and the embankment. It's the only truly irregular edge of the
    // map, and it must be kept **always west of `waterX`**: the road grid has already
    // been cut on that value, and a coast that strayed would drown the
    // seafront.
    city.coastAt = (y) => city.waterX - 40 - 520 * valueNoise(y / 620, 11.5, cs);

    const band = city.port
      ? { y0: city.port.y, y1: city.port.y + city.port.h }
      : { y0: H * 0.58, y1: H * 0.88 };
    const nPiers = 4;
    for (let i = 0; i < nPiers; i++) {
      const t = (i + 0.5) / nPiers;
      const len = rng.range(260, 420);
      const wid = rng.range(76, 108);
      const py = band.y0 + (band.y1 - band.y0) * t - wid / 2;
      // The pier starts from the embankment and reaches `len` px into the water: the shoreline
      // here can be half a kilometre away, so the length is measured from it.
      const shore = city.coastAt(py + wid / 2);
      const pier = { x: shore - len, y: py, w: len + (city.quayX - shore), h: wid, index: i };
      city.piers.push(pier);
      // Bollards along the pier and a crane now and then: without them, it's a tongue of concrete.
      const bolls = Math.floor(pier.w / 90);
      for (let k = 1; k < bolls; k++) {
        city.props.push({ type: 'bollard', x: pier.x + k * 90, y: pier.y + 8, rot: 0, z: 16, solid: false, r: 7 });
        city.props.push({ type: 'bollard', x: pier.x + k * 90, y: pier.y + pier.h - 8, rot: 0, z: 16, solid: false, r: 7 });
      }
      if (rng.chance(0.6)) {
        city.props.push({ type: 'crane', x: pier.x + pier.w * 0.4, y: pier.y + pier.h / 2, rot: 0, z: 150, solid: true, r: 26 });
      }
      // Moorings: two boats per pier, one each side, in real water.
      for (const side of [-1, 1]) {
        city.boatSpots.push({
          x: pier.x + len * 0.45,
          y: pier.y + (side < 0 ? -36 : pier.h + 36),
          angle: Math.PI, // nose out to sea: moored facing land it won't set off
          kind: i % 2 ? 'ferry' : 'boat',
        });
      }
    }

    // Embankment: bollards and crates along the whole seafront, not only at the port.
    for (let y = M + 200; y < H - M - 200; y += 260) {
      city.props.push({ type: 'bollard', x: city.quayX - 26, y, rot: 0, z: 16, solid: false, r: 7 });
      if (rng.chance(0.35)) {
        city.props.push({ type: 'crate', x: city.quayX - 64, y: y + 30, rot: rng.range(0, 6.28), z: 22, solid: true, r: 13 });
      }
    }
  }

  // River landings on the Han: short jetties from which you take a boat without having to
  // go all the way to the port. The river crosses the whole map, and it's the quickest
  // shortcut there is between the two banks.
  for (const frac of [0.34, 0.62, 0.86]) {
    const px = frac * W;
    if (px < city.quayX + 200) continue;
    for (const bankY of [ry0, ry1]) {
      const up = bankY === ry0;
      const pier = { x: px - 46, y: up ? ry0 : ry1 - 78, w: 92, h: 78, river: true };
      city.piers.push(pier);
      city.boatSpots.push({
        x: px + 78, y: up ? ry0 + 52 : ry1 - 52,
        angle: 0, kind: 'boat',
      });
    }
  }

  // Heliports: one on the airport apron, one at the port, one on the riverside.
  if (city.airport) {
    city.helipads.push({ x: city.airport.x + city.airport.w * 0.86, y: city.airport.y + city.airport.h * 0.55, r: 46 });
  }
  if (city.port) {
    const pad = { x: city.port.x + city.port.w * 0.5, y: city.port.y + city.port.h * 0.9, r: 44 };
    city.helipads.push(pad);
    city.airSpots.push({ x: pad.x, y: pad.y, angle: -Math.PI / 2, kind: 'heli' });
  }

  // --- Pedestrian crossings and junctions -----------------------------------
  // Only on the branches that really exist: after the superblocks many nodes of the
  // grid have become T-junctions or no longer exist.
  for (let i = 0; i < NV; i++) {
    for (let j = 0; j < NH; j++) {
      const v = city.vLines[i], hl = city.hLines[j];
      const up = v.on[j > 0 ? j - 1 : 0];
      const down = v.on[j < NH - 1 ? j : NH - 2];
      const left = hl.on[i > 0 ? i - 1 : 0];
      const right = hl.on[i < NV - 1 ? i : NV - 2];
      if (!(up || down) || !(left || right)) continue;
      city.intersections.push({
        x: v.c, y: hl.c,
        vw: v.width, hw: hl.width,
        arterial: v.arterial && hl.arterial,
        vi: i, hi: j,
      });
      // Stripes on the junction's four branches.
      const off = 8;
      if (up) city.crosswalks.push({ x: v.c, y: hl.c - hl.width / 2 - off, w: v.width, h: 16, horiz: true });
      if (down) city.crosswalks.push({ x: v.c, y: hl.c + hl.width / 2 + off, w: v.width, h: 16, horiz: true });
      if (left) city.crosswalks.push({ x: v.c - v.width / 2 - off, y: hl.c, w: 16, h: hl.width, horiz: false });
      if (right) city.crosswalks.push({ x: v.c + v.width / 2 + off, y: hl.c, w: 16, h: hl.width, horiz: false });
    }
  }

  // --- Stairways (계단) -------------------------------------------------------
  // A stairway isn't new geometry: it's a through alley too steep for
  // cars. Same slit as before plus a `vehicleOnly` solid, which stops
  // wheels and lets feet through — the shortcut for shaking off whoever is
  // chasing you. Only `through` alleys are candidates: courtyard ones lead to the
  // parking, walling them would leave the parked cars with no way out.
  // Deliberately low threshold: there are 14 through alleys in the whole city, and
  // above 3% only 6 remain. The bottleneck is the number of gaps, not the
  // slope — to have more, `fillUrbanBlock` must be touched, which however consumes
  // different rng and redraws the whole city.
  const STAIR_GRADE = 0.018;
  city.stairs = [];
  for (const b of city.blocks) {
    for (const y of b.yards) {
      if (!y.through) continue;
      const vertical = y.h > y.w;
      const len = vertical ? y.h : y.w;
      if (len < 130) continue;
      const ax = vertical ? y.x + y.w / 2 : y.x;
      const ay = vertical ? y.y : y.y + y.h / 2;
      const bx = vertical ? ax : y.x + y.w;
      const by = vertical ? y.y + y.h : ay;
      const dz = city.elevationAt(bx, by) - city.elevationAt(ax, ay);
      if (Math.abs(dz) / len < STAIR_GRADE) continue;
      y.stairs = true;
      y.vertical = vertical;
      y.steps = Math.max(6, Math.round(len / 26));
      city.stairs.push({ x: y.x, y: y.y, w: y.w, h: y.h, vehicleOnly: true });
    }
  }

  // --- Hospitals -------------------------------------------------------------
  // One per district, on the pavement of the large block nearest the centre:
  // it's the point where you wake up after a beating gone wrong.
  city.hospitals = [];
  for (const d of DISTRICTS) {
    const cx = d.seed.x * W;
    const cy = d.seed.y * H;
    let best = null;
    let bestD = Infinity;
    for (const b of city.blocks) {
      // A ward needs a building with a door on the street: in the middle of the fields
      // and on the runway there's none, and whoever dies there wakes up in the neighbouring district.
      if (b.district !== d.id || b.type !== 'urban') continue;
      if (b.w < 150 || b.h < 150) continue;
      const dd = (b.x + b.w / 2 - cx) ** 2 + (b.y + b.h / 2 - cy) ** 2;
      if (dd < bestD) { bestD = dd; best = b; }
    }
    if (!best) continue;
    best.hospital = true;
    city.hospitals.push({
      x: best.x + best.w / 2,
      y: best.y + SIDEWALK * 0.78,
      district: d.id,
      name: d.name,
    });
  }

  // --- Police stations -------------------------------------------------------
  // Same method as the hospitals, and for the same reason: they're chosen among blocks
  // that already exist, so **not a single number is drawn from the rng** and the city
  // stays identical to the tested one. One per urban district — where there are no
  // city blocks (countryside, airport) there are none, and the police
  // come from outside as they did before.
  city.stations = [];
  for (const d of DISTRICTS) {
    const hsp = city.hospitals.find((h) => h.district === d.id);
    const cx = d.seed.x * W;
    const cy = d.seed.y * H;
    let best = null;
    let bestD = Infinity;
    for (const b of city.blocks) {
      if (b.district !== d.id || b.type !== 'urban' || b.hospital) continue;
      if (b.w < 150 || b.h < 150) continue;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      // Far from the hospital: two blips two steps apart on the minimap are a single blip.
      if (hsp && (bx - hsp.x) ** 2 + (by - hsp.y) ** 2 < 420 * 420) continue;
      const dd = (bx - cx) ** 2 + (by - cy) ** 2;
      if (dd < bestD) { bestD = dd; best = b; }
    }
    if (!best) continue;
    best.station = true;
    // On the south pavement, while the hospital is on the north one: when the two
    // end up on the same block they still stay two different places.
    city.stations.push({
      x: best.x + best.w / 2,
      y: best.y + best.h - SIDEWALK * 0.78,
      district: d.id,
      name: d.name,
    });
  }

  // --- Shops, businesses on the floors and garages ---------------------------
  placeShops(city);
  placeGarages(city);
  // It must run before the spatial indices: it adds props.
  placeTurfs(city);

  // --- Bridge parapets (low volumes, extruded like walls) --------------------
  for (const b of city.river.bridges) {
    const rw = 10;
    for (const side of [-1, 1]) {
      city.buildings.push({
        x: b.x + side * (b.w / 2) - rw / 2, y: ry0 - 6,
        w: rw, h: ry1 - ry0 + 12,
        h3d: 18, elev: 0, style: 'wall', color: '#6e7480', roofColor: '#8d94a0',
        variant: 0, litSeed: 0, district: 'gangnam', solid: true, signs: [],
        landmark: false, ac: 0, water: false, flat: true,
      });
    }
  }

  // --- River embankments: continuous low walls, broken only by bridges -------
  {
    const gates = city.river.bridges
      .map((b) => ({ a: b.x - b.w / 2 - 2, b: b.x + b.w / 2 + 2 }))
      .sort((p, q) => p.a - q.a);
    const wallH = 16;
    for (const bank of [ry0 - 14, ry1 - 2]) {
      let cursor = 0;
      const pieces = [];
      for (const gate of gates) {
        if (gate.a > cursor) pieces.push([cursor, gate.a]);
        cursor = Math.max(cursor, gate.b);
      }
      if (cursor < W) pieces.push([cursor, W]);
      for (let [a, b] of pieces) {
        // At the mouth there's no embankment: the Han opens into the sea. Without this cut
        // the low wall continues onto the water and a boat going up the coast hits it.
        a = Math.max(a, city.quayX);
        if (b - a < 8) continue;
        city.buildings.push({
          x: a, y: bank, w: b - a, h: wallH,
          h3d: 20, elev: 0, style: 'wall', color: '#5f656e', roofColor: '#7d848e',
          variant: 0, litSeed: 0, district: 'itaewon', solid: true, signs: [],
          landmark: false, ac: 0, water: false, isBank: true, flat: true,
        });
      }
    }
  }

  // --- Impassable belt at the map's margins ---------------------------------
  const belt = 90;
  const edges = [
    { x: -belt, y: -belt, w: W + belt * 2, h: belt + M * 0.4 },
    { x: -belt, y: H - M * 0.4, w: W + belt * 2, h: belt + M * 0.4 },
    { x: -belt, y: -belt, w: belt + M * 0.4, h: H + belt * 2 },
    { x: W - M * 0.4, y: -belt, w: belt + M * 0.4, h: H + belt * 2 },
  ];
  for (const e of edges) {
    city.buildings.push({
      ...e, h3d: 120, elev: 0, style: 'hill', color: '#2d3a2f', roofColor: '#38492f',
      variant: 0, litSeed: 0, district: 'hongdae', solid: true, signs: [],
      landmark: false, ac: 0, water: false, isBelt: true, flat: true,
    });
  }

  // --- Volume elevation ------------------------------------------------------
  // Computed only once: `buildingShadow` caches it together with h3d,
  // if we recomputed it at runtime shadow and volume would diverge. Long walls
  // (embankments, belt, parapets) stay at zero: their centre means nothing.
  for (const b of city.buildings) {
    if (b.flat) continue;
    b.elev = city.elevationAt(b.x + b.w / 2, b.y + b.h / 2);
  }

  // --- Spatial indices -------------------------------------------------------
  city.buildingGrid = new SpatialGrid(W, H, 300);
  for (const b of city.buildings) city.buildingGrid.insertRect(b);

  city.propGrid = new SpatialGrid(W, H, 220);
  for (const p of city.props) city.propGrid.insertRect({ x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2, prop: p });

  city.solidGrid = new SpatialGrid(W, H, 260);
  for (const b of city.buildings) city.solidGrid.insertRect(b);
  for (const p of city.props) {
    if (!p.solid) continue;
    city.solidGrid.insertRect({ x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2, prop: p, solid: true });
  }
  // `vehicleOnly` solids: they stop vehicles, not pedestrians or bullets. Whoever
  // queries the grid on foot must skip them (player.js, pedestrians.js).
  for (const s of city.stairs) city.solidGrid.insertRect(s);

  city.blockGrid = new SpatialGrid(W, H, 400);
  for (const b of city.blocks) city.blockGrid.insertRect(b);

  // --- Road graph ------------------------------------------------------------
  city.graph = buildRoadGraph(city);

  // --- Query API --------------------------------------------------------------
  city.districtAt = (x, y) => districtAtNorm(x / W, y / H);

  const onSegment = (l, p) => {
    for (const s of l.segments) if (p >= s[0] && p <= s[1]) return true;
    return false;
  };

  city.isOnRoad = (x, y) => {
    for (const l of city.vLines) {
      if (Math.abs(x - l.c) < l.width / 2 && onSegment(l, y)) return true;
    }
    for (const l of city.hLines) {
      if (Math.abs(y - l.c) < l.width / 2 && onSegment(l, x)) return true;
    }
    return false;
  };

  if (!city.coastAt) city.coastAt = () => -1e9;

  /**
   * Navigable water: the Han and the sea to the west. Bridges and piers are the only two
   * exceptions — you walk and drive on them. Drowning detection,
   * boat physics and terrain drawing go through it, so it
   * must stay allocation-free.
   */
  city.isWater = (x, y) => {
    const inRiver = y > ry0 && y < ry1;
    const inSea = x < city.coastAt(y);
    if (!inRiver && !inSea) return false;
    if (inRiver) {
      for (const b of city.river.bridges) if (Math.abs(x - b.x) < b.w / 2) return false;
    }
    for (const p of city.piers) {
      if (x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h) return false;
    }
    return true;
  };

  // Starting point: in front of the safehouse in Hongdae, on a junction.
  const hong = DISTRICTS.find((d) => d.id === 'hongdae');
  let spawnNode = city.graph.usableNodes[0];
  let bestD = Infinity;
  for (const n of city.graph.usableNodes) {
    const d = Math.hypot(n.x - hong.seed.x * W, n.y - hong.seed.y * H);
    if (d < bestD) { bestD = d; spawnNode = n; }
  }
  city.spawn = { x: spawnNode.x + 30, y: spawnNode.y + 30, angle: 0 };

  raiseBridges(city);

  city.stats = {
    buildings: city.buildings.length,
    props: city.props.length,
    blocks: city.blocks.length,
    nodes: city.graph.usableNodes.length,
    edges: city.graph.edges.length,
    doglegs: city.doglegs,
    stairs: city.stairs.length,
    shops: city.shops.length,
    venues: city.shops.reduce((n, s) => n + s.biz.length, 0),
    garages: city.garages.length,
    rural: city.blocks.filter((b) => b.type === 'rural').length,
    piers: city.piers.length,
    turfs: city.turfs.length,
  };

  return city;
}
