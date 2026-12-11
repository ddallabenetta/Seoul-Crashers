// Registry of the playable world. Since §5.25 a region is no longer a world that
// excludes the others: Seoul, Busan and Jeju share the same map (see
// `korea.js`) and what is left here is the common closing step — carriageway validation,
// solid metro entrances, spatial indexes, world limits.
import { SpatialGrid } from '../core/spatial.js';
import { createKorea, AREAS } from './korea.js';
import { vitaNegliIsolati } from './blocklife.js';
import { nearestActiveLine, rectIntersectsRoad, rectsOverlap } from './roadclearance.js';
import { metroLine } from './metrolines.js';

const ENTRANCE_W = 74;
const ENTRANCE_H = 36;
const BOUNDARY_DEPTH = 64;

function reindex(city) {
  // The stops' editorial coordinates point to the neighbourhood; the actual
  // entrance is snapped to the nearest road node, so arriving never
  // ends up inside the volume of the landmark that gives the station its name.
  const nodes = city.graph?.usableNodes || [];
  for (const station of city.transitStations || []) {
    let best = null;
    let bestD = Infinity;
    for (const n of nodes) {
      const d = (n.x - station.x) ** 2 + (n.y - station.y) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    if (best) { station.x = best.x; station.y = best.y; }
  }

  // Last editorial safety net: the generators may merge cells or
  // add street furniture after building the grid. If an ordinary volume
  // intrudes on the real carriageway it is discarded before indexing; landmarks and
  // infrastructure, on the other hand, must be fixed at the source and make the
  // bootstrap fail, so we never silently lose an important place.
  const removedBuildings = new Set();
  for (const building of city.buildings || []) {
    if (building.solid === false || building.isBelt || building.isBank
      || (building.style === 'wall' && building.flat)) continue;
    if (!rectIntersectsRoad(city, building, 0)) continue;
    if (building.landmark) throw new Error(`Landmark on the roadway: ${building.name || building.style}`);
    removedBuildings.add(building);
  }
  if (removedBuildings.size) {
    city.buildings = city.buildings.filter((b) => !removedBuildings.has(b));
    city.garages = (city.garages || []).filter((g) => !removedBuildings.has(g.building));
    city.shops = (city.shops || []).filter((s) => !removedBuildings.has(s.building));
  }
  city.props = (city.props || []).filter((p) => p.stationId || !p.solid
    || !rectIntersectsRoad(city, { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 }, 0));

  // The icon on the map isn't enough: every stop gets a physical entrance on the
  // pavement, moved away from the centre of the junction and from solid volumes.
  // Regional adapters can propose a position; here it is validated
  // with the same criterion for every city and turned into the common format.
  if (!Array.isArray(city.metroEntrances)) city.metroEntrances = [];
  if (!Array.isArray(city.props)) city.props = [];
  const entranceProps = new Set((city.props || []).filter((p) => p.stationId));
  const usedEntranceRects = [];
  const structurallyClear = (x, y, w, h) => {
    const rect = { x, y, w, h };
    if (x < BOUNDARY_DEPTH + 8 || y < BOUNDARY_DEPTH + 8
      || x + w > city.w - BOUNDARY_DEPTH - 8 || y + h > city.h - BOUNDARY_DEPTH - 8) return false;
    for (const [px, py] of [
      [x, y], [x + w, y], [x, y + h], [x + w, y + h], [x + w / 2, y + h / 2],
      [x + w / 2, y], [x + w / 2, y + h], [x, y + h / 2], [x + w, y + h / 2],
    ]) {
      if (city.isWater(px, py)) return false;
    }
    if (rectIntersectsRoad(city, rect, 4)) return false;
    if ((city.stairs || []).some((s) => rectsOverlap(rect, s, 6))) return false;
    // Two nearby stations don't become an indistinguishable double stairway: between the
    // entrances there is a small pedestrian square, not just a pixel of air.
    return !usedEntranceRects.some((other) => rectsOverlap(rect, other, 48));
  };
  const dryRect = (x, y, w, h) => {
    const rect = { x, y, w, h };
    if (!structurallyClear(x, y, w, h)) return false;
    if (city.buildings.some((b) => b.solid !== false && rectsOverlap(rect, b, 8))) return false;
    if ((city.props || []).some((p) => {
      if (!p || entranceProps.has(p) || !p.solid) return false;
      const r = Math.max(4, p.r || 0);
      return rectsOverlap(rect, { x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 }, 3);
    })) return false;
    return true;
  };
  const reserveRect = (x, y, w, h) => {
    const rect = { x, y, w, h };
    if (!structurallyClear(x, y, w, h)) return false;
    const blockers = city.buildings.filter((b) => b.solid !== false && rectsOverlap(rect, b, 10));
    if (blockers.length > 2 || blockers.some((b) => b.landmark || b.isBank || b.isBelt || b.flat
      || b.shop || b.garage || b.hospital || b.station)) return false;
    const removed = new Set(blockers);
    city.buildings = city.buildings.filter((b) => !removed.has(b));
    city.shops = (city.shops || []).filter((s) => !removed.has(s.building));
    city.garages = (city.garages || []).filter((g) => !removed.has(g.building));
    city.props = city.props.filter((p) => {
      if (entranceProps.has(p)) return true;
      const r = Math.max(4, p.r || 0);
      return !rectsOverlap(rect, { x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 }, 5);
    });
    return true;
  };
  const entranceSpot = (station) => {
    // A real entrance stands on the pavement, along the street, with its long side parallel to the
    // kerb: first at the corners of the stop's junction, then further along the
    // same two streets. Never at an angle. In the sprite's reference frame the street is at the
    // bottom (+y) and the mouth of the stairs on the left (-x).
    const W = ENTRANCE_W, H = ENTRANCE_H;
    const v = nearestActiveLine(city, 'v', station.x, station.y);
    const h = nearestActiveLine(city, 'h', station.x, station.y);
    const gap = 6;
    const tries = [];
    const along = (cross) => {
      const corner = cross ? cross.width / 2 + W / 2 + gap : 0;
      const ts = [];
      if (cross) ts.push(-corner, corner);
      for (let k = cross ? 1 : 0; k <= 9; k++) {
        const t = corner + k * 40;
        if (t === 0) ts.push(0); else ts.push(-t, t);
      }
      return ts;
    };
    if (h) for (const t of along(v)) for (const side of [-1, 1]) {
      tries.push({ x: station.x + t, y: h.c + side * (h.width / 2 + H / 2 + gap), w: W, h: H, t, ax: 1, ay: 0, rot: side > 0 ? Math.PI : 0 });
    }
    if (v) for (const t of along(h)) for (const side of [-1, 1]) {
      tries.push({ x: v.c + side * (v.width / 2 + H / 2 + gap), y: station.y + t, w: H, h: W, t, ax: 0, ay: 1, rot: side > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
    // The spots nearest the stop first; at a tie, the corners of the junction.
    tries.sort((a, b) => Math.abs(a.t) - Math.abs(b.t));
    const done = (p) => {
      // The mouth of the stairs faces the junction: whoever comes from the zebra crossing walks straight in.
      const ox = Math.cos(p.rot), oy = Math.sin(p.rot);
      const flip = p.t !== 0 && Math.sign(p.t) * (p.ax * ox + p.ay * oy) < 0;
      return { x: p.x, y: p.y, w: p.w, h: p.h, rot: p.rot, flip };
    };
    for (const p of tries) if (dryRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h)) return done(p);
    // In the densest areas a real metro exit occupies the ground floor of a
    // corner plot: at most a couple of ordinary volumes are removed, never
    // landmarks or infrastructure.
    for (const p of tries) if (Math.abs(p.t) <= 200 && reserveRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h)) return done(p);
    // A stop in a custom geography may lack a complete junction:
    // the search is widened, always aligned and away from the carriageway.
    for (let r = 96; r <= 1200; r += 24) {
      for (let i = 0; i < 24; i++) {
        const a = Math.PI * 2 * i / 24;
        const x = station.x + Math.cos(a) * r - W / 2;
        const y = station.y + Math.sin(a) * r - H / 2;
        if (dryRect(x, y, W, H)) return { x: x + W / 2, y: y + H / 2, w: W, h: H, rot: Math.sin(a) > 0 ? Math.PI : 0, flip: false };
      }
    }
    throw new Error(`No free pavement for entrance ${station.id}`);
  };
  for (const station of city.transitStations || []) {
    const spot = entranceSpot(station);
    usedEntranceRects.push({ x: spot.x - spot.w / 2, y: spot.y - spot.h / 2, w: spot.w, h: spot.h });
    let entrance = city.metroEntrances.find((e) => e.stationId === station.id);
    if (!entrance) {
      entrance = { id: `${station.id}-entrance`, stationId: station.id };
      city.metroEntrances.push(entrance);
    }
    Object.assign(entrance, spot, {
      kind: 'metro-entrance', hangul: '지하철', visible: true,
      angle: spot.rot,
    });
    const line = metroLine(station.region, (station.lines || [])[0]);
    station.entrance = entrance;
    let prop = city.props.find((p) => p.stationId === station.id);
    if (!prop) {
      prop = { stationId: station.id, metroEntrance: true };
      city.props.push(prop);
    }
    Object.assign(prop, {
      type: 'metro_entrance', x: spot.x, y: spot.y, rot: entrance.angle,
      z: 18, solid: true, r: ENTRANCE_W / 2, collisionW: spot.w, collisionH: spot.h,
      flip: spot.flip, word: line.label, accent: line.color,
      tint: station.region === 'busan' ? 1 : station.region === 'jeju' ? 2 : 0,
      metroEntrance: true,
    });
  }
  // Historical regional alias: from here on both names point to the same
  // objects, so the map and interaction cannot diverge.
  city.transitEntrances = city.metroEntrances;

  // Regional adapters add volumes after `generateCity`. A single
  // rebuild here avoids partial indexes and makes every landmark solid at once.
  city.buildingGrid = new SpatialGrid(city.w, city.h, 300);
  city.solidGrid = new SpatialGrid(city.w, city.h, 260);
  for (const b of city.buildings) {
    if (!b.flat && city.elevationAt) {
      b.elev = city.elevationAt(b.x + b.w / 2, b.y + b.h / 2);
    }
    city.buildingGrid.insertRect(b);
    if (b.solid !== false) city.solidGrid.insertRect(b);
  }

  city.propGrid = new SpatialGrid(city.w, city.h, 220);
  for (const p of city.props || []) {
    const box = { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2, prop: p };
    city.propGrid.insertRect(box);
    if (p.solid) {
      const cw = p.collisionW || p.r * 2;
      const ch = p.collisionH || p.r * 2;
      city.solidGrid.insertRect({ x: p.x - cw / 2, y: p.y - ch / 2, w: cw, h: ch, prop: p, solid: true });
    }
  }
  for (const s of city.stairs || []) city.solidGrid.insertRect(s);
  city.boundaryColliders = [
    { x: 0, y: 0, w: city.w, h: BOUNDARY_DEPTH, solid: true, isBoundary: true },
    { x: 0, y: city.h - BOUNDARY_DEPTH, w: city.w, h: BOUNDARY_DEPTH, solid: true, isBoundary: true },
    { x: 0, y: BOUNDARY_DEPTH, w: BOUNDARY_DEPTH, h: city.h - BOUNDARY_DEPTH * 2, solid: true, isBoundary: true },
    { x: city.w - BOUNDARY_DEPTH, y: BOUNDARY_DEPTH, w: BOUNDARY_DEPTH, h: city.h - BOUNDARY_DEPTH * 2, solid: true, isBoundary: true },
  ];
  for (const boundary of city.boundaryColliders) city.solidGrid.insertRect(boundary);

  const freeArrival = (station) => {
    const clear = (x, y) => {
      if (x < 24 || y < 24 || x > city.w - 24 || y > city.h - 24 || city.isWater(x, y)) return false;
      return !city.solidGrid.queryCircle(x, y, 12).some((o) =>
        x > o.x - 12 && x < o.x + o.w + 12 && y > o.y - 12 && y < o.y + o.h + 12);
    };
    const besideRoad = (x, y) => typeof city.isOnRoad !== 'function' || !city.isOnRoad(x, y);
    for (let r = 56; r <= 144; r += 16) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = station.x + Math.cos(a) * r;
        const y = station.y + Math.sin(a) * r;
        if (clear(x, y) && besideRoad(x, y)) return { x, y };
      }
    }
    for (let r = 56; r <= 168; r += 16) {
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const x = station.x + Math.cos(a) * r;
        const y = station.y + Math.sin(a) * r;
        if (clear(x, y)) return { x, y };
      }
    }
    return { x: station.x, y: station.y };
  };
  // You come out of the mouth of the stairs, onto the pavement in front: if there is room there.
  const mouth = (e) => {
    if (!e || typeof e.angle !== 'number') return null;
    const c = Math.cos(e.angle), sn = Math.sin(e.angle), k = e.flip ? 1 : -1;
    // In front of the mouth; if the street begins there, beside the mouth towards the buildings.
    for (const [lx, ly] of [[ENTRANCE_W / 2 + 14, 0], [ENTRANCE_W / 2 + 14, -10], [ENTRANCE_W / 2 - 12, -(ENTRANCE_H / 2 + 14)]]) {
      const x = e.x + (lx * k) * c - ly * sn, y = e.y + (lx * k) * sn + ly * c;
      if (city.isWater(x, y) || (typeof city.isOnRoad === 'function' && city.isOnRoad(x, y))) continue;
      const hit = city.solidGrid.queryCircle(x, y, 12).some((o) =>
        x > o.x - 12 && x < o.x + o.w + 12 && y > o.y - 12 && y < o.y + o.h + 12);
      if (!hit) return { x, y };
    }
    return null;
  };
  for (const station of city.transitStations || []) {
    const p = mouth(station.entrance) || freeArrival(station.entrance || station);
    station.arrivalX = p.x;
    station.arrivalY = p.y;
    station.entrance.approachX = p.x;
    station.entrance.approachY = p.y;
  }

  city.blockGrid = new SpatialGrid(city.w, city.h, 400);
  for (const b of city.blocks) city.blockGrid.insertRect(b);
  if (city.stats) {
    city.stats.buildings = city.buildings.length;
    city.stats.props = city.props.length;
    city.stats.landmarks = city.landmarks.length;
    city.stats.transitStations = city.transitStations?.length || 0;
    city.stats.shops = city.shops?.length || 0;
    city.stats.venues = (city.shops || []).reduce((n, s) => n + (s.biz?.length || 0), 0);
    city.stats.garages = city.garages?.length || 0;
  }
  return city;
}

/**
 * The world, once only. The argument stays for compatibility with the older
 * calls: there is no longer a region to choose, there is where you land.
 */
export function createRegion() {
  // §5.39: life in the blocks runs last, with its own rng, on data that is already
  // in place (metro entrances and parking bays included): it moves nothing that was there.
  return vitaNegliIsolati(reindex(createKorea()));
}

export const REGION_IDS = AREAS.map((a) => a.id);
export const REGIONS = AREAS;
