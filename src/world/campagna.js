// La campagna fra le città (§5.52): biomi, paesi e strade secondarie.
//
// Fino al §5.51 fra Seoul e Busan c'erano solo il rilievo e la Gyeongbu: settemila
// pixel di verde uniforme con due aree di servizio. Qui la campagna prende tre cose:
//  - **biomi**: un campo continuo (nessun `rng`) che dice se un punto è risaia,
//    campo con le serre, frutteto, bosco, altura, piana di marea o piantagione di
//    tè. Il terreno lo dipinge (`ground.js`), la carta lo colora;
//  - **paesi**: quattro cittadine e quattro villaggi, ognuno una piccola rete da
//    `netgen` riempita con gli attrezzi di `regionkit`, come Busan e Jeju ma in un
//    rettangolo di un chilometro. Hanno un `rng` loro: Seoul non si muove;
//  - **strade secondarie**: spezzate morbide come la Gyeongbu (§5.49), che legano i
//    paesi fra loro, alla Gyeongbu (con un innesto a T su un nodo di forma) e ai
//    vicoli ciechi sul bordo di Seoul, che smettono di esserlo.
import { Rng } from '../core/rng.js';
import { buildNetwork, makeRoadHit, carveBlocks, sideProfile, roadRects, chaikin, resample, W_STREET, W_BLVD } from './netgen.js';
import * as kit from './regionkit.js';
import { findOverpasses } from './overpass.js';

const sm = (t) => { const u = t < 0 ? 0 : t > 1 ? 1 : t; return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------------------
// BIOMI
// ---------------------------------------------------------------------------

export const BIOMI = {
  campi: { name: 'Campi e serre', ground: '#57613a', map: '#3c4527' },
  risaie: { name: 'Risaie', ground: '#4a6648', map: '#30503c' },
  frutteti: { name: 'Frutteti', ground: '#4d5c33', map: '#3a482a' },
  foresta: { name: 'Pinete', ground: '#304a2e', map: '#1f3822' },
  altura: { name: 'Creste', ground: '#5b6152', map: '#4b5148' },
  gaetbeol: { name: 'Piane di marea', ground: '#5f5949', map: '#4e4a3e' },
  te: { name: 'Piantagioni di tè', ground: '#4f7239', map: '#3f602c' },
};
const BIOME_KEYS = Object.keys(BIOMI);

const rgbOf = (hex) => {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

/**
 * Il campo dei biomi. Ogni bioma ha un punteggio continuo (quota, distanza dalla
 * costa occidentale, due rumori a scale diverse); `biomeAt` prende il massimo,
 * `groundAt` mescola le tinte con pesi alla sesta, così il passaggio da un bioma
 * all'altro è una sfumatura di un paio di centinaia di pixel e non un gradino.
 */
export function makeBiomes(geo, noise, towns = []) {
  const { ruralElevation, westCoast } = geo;
  const tea = towns.find((t) => t.biome === 'te');
  const s = {};
  const scores = (x, y) => {
    const e = ruralElevation(x, y);
    const n1 = noise(x / 2600, y / 2600, 0x6b1e);
    const n2 = noise(x / 1300, y / 1300, 0x3d57);
    const coast = x - westCoast(y);
    s.gaetbeol = y > 7300 ? sm((650 - coast) / 380) * 1.4 : 0;
    s.altura = sm((e - 178) / 26) * 1.3;
    s.foresta = sm((e - 92) / 36) * 1.15 + sm((n2 - 0.7) / 0.12) * 0.62;
    s.risaie = sm((62 - e) / 22) * sm((9400 - x) / 2600) * (0.55 + n1 * 0.95);
    s.frutteti = sm((x - 8600) / 1400) * sm((140 - e) / 30) * (0.3 + n2 * 0.95);
    s.campi = 0.42 + (1 - n1) * 0.3;
    s.te = tea ? sm((1150 - Math.hypot(x - tea.x, (y - tea.y) * 1.2)) / 600) * 1.6 : 0;
    return s;
  };
  const rgb = Object.fromEntries(BIOME_KEYS.map((k) => [k, rgbOf(BIOMI[k].ground)]));
  const biomeAt = (x, y) => {
    scores(x, y);
    let best = 'campi';
    let bv = -1;
    for (const k of BIOME_KEYS) if (s[k] > bv) { bv = s[k]; best = k; }
    return best;
  };
  const groundAt = (x, y) => {
    scores(x, y);
    let r = 0, g = 0, b = 0, tot = 0;
    for (const k of BIOME_KEYS) {
      const w = s[k] ** 6;
      if (w < 1e-6) continue;
      r += rgb[k][0] * w; g += rgb[k][1] * w; b += rgb[k][2] * w; tot += w;
    }
    return tot > 0 ? [r / tot, g / tot, b / tot] : rgb.campi;
  };
  return { biomeAt, groundAt };
}

// ---------------------------------------------------------------------------
// PAESI
// ---------------------------------------------------------------------------

// Centro, taglia e porte (lato → larghezza della strada che entra). Le posizioni
// sono scritte a mano come le coste: il rilievo dei Taebaek (`ruralElevation`)
// decide dove un paese sta in piano e dove no.
export const PAESI = [
  {
    id: 'wonju', name: 'Wonju', hangul: '원주', kind: 'cittadina', x: 9000, y: 3900, w: 1300, h: 1000,
    subtitle: 'La cittadina all’imbocco della valle verso est', porte: { w: W_BLVD, e: W_STREET, s: W_STREET },
  },
  {
    id: 'pyeongchang', name: 'Pyeongchang', hangul: '평창', kind: 'villaggio', x: 11300, y: 2600, w: 820, h: 660,
    subtitle: 'Un villaggio d’altura fra le pinete', porte: { w: W_STREET, e: W_STREET, s: W_STREET }, hanok: 0.3,
  },
  {
    id: 'gangneung', name: 'Gangneung', hangul: '강릉', kind: 'cittadina', x: 13230, y: 4400, w: 900, h: 800,
    subtitle: 'La costa est, oltre il passo', porte: { w: W_STREET },
  },
  {
    id: 'andong', name: 'Andong', hangul: '안동', kind: 'villaggio', x: 10800, y: 7300, w: 880, h: 700,
    subtitle: 'Case col tetto di tegole e frutteti di mele', porte: { n: W_STREET, s: W_STREET, e: W_STREET }, hanok: 0.85,
  },
  {
    id: 'icheon', name: 'Icheon', hangul: '이천', kind: 'villaggio', x: 8300, y: 6300, w: 820, h: 640,
    subtitle: 'Fornaci di ceramica e campi di riso', porte: { w: W_BLVD, s: W_STREET }, hanok: 0.25,
  },
  {
    id: 'cheonan', name: 'Cheonan', hangul: '천안', kind: 'villaggio', x: 5950, y: 8150, w: 780, h: 600,
    subtitle: 'L’ultimo paese prima del casello', porte: { n: W_STREET, s: W_STREET, w: W_STREET },
  },
  {
    id: 'daejeon', name: 'Daejeon', hangul: '대전', kind: 'cittadina', x: 7400, y: 10300, w: 1300, h: 1000,
    subtitle: 'Lo snodo a metà della Gyeongbu', porte: { n: W_STREET, w: W_STREET, s: W_STREET },
  },
  {
    id: 'jeonju', name: 'Jeonju', hangul: '전주', kind: 'cittadina', x: 4300, y: 11600, w: 1200, h: 1000,
    subtitle: 'Il borgo dei hanok in mezzo alle risaie', porte: { e: W_STREET, w: W_STREET, s: W_STREET, n: W_STREET }, hanok: 0.4,
  },
  {
    id: 'buan', name: 'Buan', hangul: '부안', kind: 'villaggio', x: 2550, y: 10500, w: 780, h: 640,
    subtitle: 'Pescatori di vongole sulle piane di marea', porte: { n: W_STREET, e: W_STREET },
  },
  {
    id: 'boseong', name: 'Boseong', hangul: '보성', kind: 'villaggio', x: 6000, y: 13200, w: 780, h: 620,
    subtitle: 'Terrazze di tè verso il mare del sud', porte: { w: W_STREET, e: W_STREET }, biome: 'te',
  },
];

function townDistrict(spec, base, world) {
  const city = spec.kind === 'cittadina';
  return {
    ...base,
    name: spec.name, hangul: spec.hangul, subtitle: spec.subtitle,
    block: city ? { minLot: 52, maxLot: 104, gapChance: 0.1 } : { minLot: 56, maxLot: 100, gapChance: 0.16 },
    heights: city ? [26, 92] : [16, 34],
    styles: city ? ['concrete', 'panel', 'brick', 'glass', 'concrete'] : ['brick', 'stone', 'brick', 'warehouse'],
    facade: city ? ['#8a8578', '#7d8288', '#9a8e7a', '#6f7a7e'] : ['#8c7d66', '#7f7660', '#9a8a70', '#6d6a5a'],
    roof: city ? '#3d4246' : '#4a4a42',
    signDensity: city ? 0.42 : 0.14, treeDensity: city ? 0.22 : 0.42,
    trafficDensity: city ? 0.62 : 0.32, pedDensity: city ? 0.55 : 0.28,
    pedMix: city ? ['civil', 'civil', 'worker', 'student', 'tourist'] : ['worker', 'civil', 'civil', 'worker'],
    vehicleMix: city ? ['sedan', 'sedan', 'van', 'taxi', 'bus', 'truck'] : ['truck', 'van', 'sedan', 'tractor'],
    accent: city ? '#f2d38a' : '#c9e39a', accent2: '#ffb85a',
    seed: { x: spec.x / world.w, y: spec.y / world.h },
    paese: spec.id,
  };
}

/** Linee di una griglia da `m` a `len - m`, a passo variabile. */
function gridLines(rng, len, m, lo, hi) {
  const out = [m];
  let p = m;
  for (;;) {
    const step = rng.range(lo, hi);
    if (p + step > len - m - lo * 0.7) break;
    p += step;
    out.push(Math.round(p));
  }
  out.push(len - m);
  return out;
}

/**
 * La rete di un paese in coordinate locali: una griglia irregolare con qualche
 * tratto tolto (di più nei villaggi), i vicoli ciechi potati, e un moncone per
 * porta che arriva fino al bordo del rettangolo, dove la strada di campagna si
 * attacca. Una porta larga 144 trasforma tutta la sua linea in un viale.
 */
function townLegs(spec, rng) {
  const villaggio = spec.kind === 'villaggio';
  const M = villaggio ? 150 : 120;
  const [lo, hi] = villaggio ? [190, 260] : [230, 330];
  const xs = gridLines(rng, spec.w, M, lo, hi);
  const ys = gridLines(rng, spec.h, M, lo, hi);
  const nearest = (arr, v) => arr.reduce((bi, c, i) => (Math.abs(c - v) < Math.abs(arr[bi] - v) ? i : bi), 0);
  const doors = [];
  for (const [side, width] of Object.entries(spec.porte)) {
    const horiz = side === 'w' || side === 'e';
    const k = horiz ? nearest(ys, spec.h / 2) : nearest(xs, spec.w / 2);
    doors.push({ side, width, horiz, k });
  }
  const mainH = new Map();
  const mainV = new Map();
  for (const d of doors) {
    const m = d.horiz ? mainH : mainV;
    m.set(d.k, Math.max(m.get(d.k) || 0, d.width));
  }
  // Tratti fra due punti consecutivi della griglia, con una chiave per nodo.
  const key = (i, j) => `${i},${j}`;
  const segs = [];
  for (let j = 0; j < ys.length; j++) for (let i = 0; i + 1 < xs.length; i++) segs.push({ axis: 'h', i, j, a: key(i, j), b: key(i + 1, j), main: mainH.has(j) });
  for (let i = 0; i < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) segs.push({ axis: 'v', i, j, a: key(i, j), b: key(i, j + 1), main: mainV.has(i) });
  const drop = villaggio ? 0.3 : 0.12;
  let kept = segs.filter((s) => s.main || !rng.chance(drop));
  // Nodi dove arriva una porta: contano come un ramo in più, non si potano.
  const anchor = new Set(doors.map((d) => {
    if (d.horiz) return key(d.side === 'w' ? 0 : xs.length - 1, d.k);
    return key(d.k, d.side === 'n' ? 0 : ys.length - 1);
  }));
  for (let changed = true; changed;) {
    changed = false;
    const deg = new Map();
    for (const s of kept) { deg.set(s.a, (deg.get(s.a) || 0) + 1); deg.set(s.b, (deg.get(s.b) || 0) + 1); }
    const next = kept.filter((s) => !((deg.get(s.a) === 1 && !anchor.has(s.a)) || (deg.get(s.b) === 1 && !anchor.has(s.b))));
    if (next.length !== kept.length) { kept = next; changed = true; }
  }
  // Solo la parte raggiungibile dalla prima porta.
  const adj = new Map();
  for (const s of kept) {
    if (!adj.has(s.a)) adj.set(s.a, []);
    if (!adj.has(s.b)) adj.set(s.b, []);
    adj.get(s.a).push(s.b);
    adj.get(s.b).push(s.a);
  }
  const start = [...anchor][0];
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) for (const n of adj.get(queue.shift()) || []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  kept = kept.filter((s) => seen.has(s.a));

  const legs = kept.map((s) => {
    const width = s.axis === 'h' ? (mainH.get(s.j) || W_STREET) : (mainV.get(s.i) || W_STREET);
    return s.axis === 'h'
      ? { axis: 'h', c: ys[s.j], a: xs[s.i], b: xs[s.i + 1], width, arterial: width >= W_BLVD }
      : { axis: 'v', c: xs[s.i], a: ys[s.j], b: ys[s.j + 1], width, arterial: width >= W_BLVD };
  });
  const ends = {};
  for (const d of doors) {
    const lineW = d.horiz ? mainH.get(d.k) : mainV.get(d.k);
    const width = lineW >= W_BLVD ? lineW : d.width;
    const c = d.horiz ? ys[d.k] : xs[d.k];
    let leg;
    if (d.side === 'w') { leg = { axis: 'h', c, a: 0, b: xs[0] }; ends.w = [0, c]; }
    if (d.side === 'e') { leg = { axis: 'h', c, a: xs[xs.length - 1], b: spec.w }; ends.e = [spec.w, c]; }
    if (d.side === 'n') { leg = { axis: 'v', c, a: 0, b: ys[0] }; ends.n = [c, 0]; }
    if (d.side === 's') { leg = { axis: 'v', c, a: ys[ys.length - 1], b: spec.h }; ends.s = [c, spec.h]; }
    legs.push({ ...leg, width, arterial: width >= W_BLVD });
  }
  return { legs, ends, core: { x0: xs[0], y0: ys[0], x1: xs[xs.length - 1], y1: ys[ys.length - 1] } };
}

/** Un paese intero in coordinate locali: rete, isolati, edifici, vetrine. */
function buildTown(spec, d, isWaterWorld, ox, oy, seed) {
  const rng = new Rng(seed);
  const villaggio = spec.kind === 'villaggio';
  const city = {
    w: spec.w, h: spec.h, seed,
    buildings: [], props: [], blocks: [], stairs: [], shops: [], hospitals: [], landmarks: [],
  };
  const { legs, ends, core } = townLegs(spec, rng);
  buildNetwork(city, legs);
  const land = (x, y) => x >= 0 && y >= 0 && x <= spec.w && y <= spec.h && !isWaterWorld(x + ox, y + oy);
  const hit = makeRoadHit(city);
  // Isolati solo dentro la griglia: attorno resta la campagna, che il terreno
  // dipinge col suo bioma (un isolato «rurale» qui sarebbe un riquadro incollato).
  const pad = villaggio ? 120 : 96;
  const c0 = { x0: core.x0 - pad, y0: core.y0 - pad, x1: core.x1 + pad, y1: core.y1 + pad };
  const reserved = [
    { x: 0, y: 0, w: spec.w, h: c0.y0 },
    { x: 0, y: c0.y1, w: spec.w, h: spec.h - c0.y1 },
    { x: 0, y: c0.y0, w: c0.x0, h: c0.y1 - c0.y0 },
    { x: c0.x1, y: c0.y0, w: spec.w - c0.x1, h: c0.y1 - c0.y0 },
  ];
  const inCore = (x, y) => x > c0.x0 && x < c0.x1 && y > c0.y0 && y < c0.y1;
  if (villaggio) {
    const rects = carveBlocks(city, { roads: roadRects(city), reserved, land, steps: [200, 100], maxW: 300, maxH: 300, minSize: 60 });
    rects.sort((p, q) => p.y - q.y || p.x - q.x);
    for (const r of rects) {
      const sides = sideProfile(r, hit, land);
      const b = { x: r.x, y: r.y, w: r.w, h: r.h, type: 'urban', village: true, district: d.id, onArterial: false, yards: [], alleys: [], sides };
      city.blocks.push(b);
      if (!inCore(r.x + r.w / 2, r.y + r.h / 2) || !fillVillage(city, rng, b, d, spec.hanok || 0)) { b.type = 'park'; kit.fillPark(city, rng, b); continue; }
      kit.decorateEdges(city, rng, b, d, sides);
    }
  } else {
    kit.makeBlocks(city, rng, {
      land, hit, region: 'korea', reserved,
      districtAt: () => d,
      byId: { [d.id]: d },
      classify: (info) => (info.roadSides >= 1 && inCore(info.cx, info.cy) ? 'urban' : 'park'),
      carve: { steps: [200, 100], maxW: 340, maxH: 340, minSize: 60 },
      fillOpts: { inner: true },
    });
  }
  // Le case coi tetti di tegole: una quota dei volumi bassi diventa hanok.
  if (spec.hanok && !villaggio) {
    for (const b of city.buildings) {
      if (b.style === 'greenhouse' || b.style === 'warehouse' || b.h3d > 44) continue;
      if (!rng.chance(spec.hanok)) continue;
      b.style = 'hanok';
      b.h3d = Math.min(b.h3d, rng.int(18, 26));
      b.roofColor = rng.pick(['#3b3f44', '#43474b', '#363a3e']);
      b.color = rng.pick(['#d9cfb8', '#cfc4a8', '#e0d7c2']);
      b.signs = [];
      b.water = false;
      b.ac = 0;
    }
  }
  kit.placeShops(city, [d]);
  return { city, ends, core: c0 };
}

/**
 * Isolato di villaggio: case basse sparse in un orto, non la corona di negozi
 * attorno a un cortile asfaltato delle città. Le case sul bordo guardano la
 * strada; quello che resta è `garden`, che il terreno dipinge a filari.
 */
function fillVillage(city, rng, block, d, hanok) {
  const roadSide = (s) => block.sides[s].road >= 0.3;
  if (!['top', 'bottom', 'left', 'right'].some(roadSide)) return false;
  const pad = 14;
  const inner = { x: block.x + pad, y: block.y + pad, w: block.w - pad * 2, h: block.h - pad * 2, garden: true };
  if (inner.w < 50 || inner.h < 50) return false;
  block.yards.push(inner);
  const cols = Math.max(1, Math.round(inner.w / rng.range(58, 74)));
  const rows = Math.max(1, Math.round(inner.h / rng.range(54, 68)));
  const cw = inner.w / cols;
  const ch = inner.h / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const edges = [];
    if (j === 0 && roadSide('top')) edges.push('top');
    if (j === rows - 1 && roadSide('bottom')) edges.push('bottom');
    if (i === 0 && roadSide('left')) edges.push('left');
    if (i === cols - 1 && roadSide('right')) edges.push('right');
    const cx = inner.x + i * cw;
    const cy = inner.y + j * ch;
    // Le case stanno sul fronte strada; dentro l'isolato ce n'è qualcuna, il resto è orto.
    if (!rng.chance(edges.length ? 0.86 : 0.3)) {
      if (rng.chance(0.4)) city.props.push({ type: 'tree', x: cx + cw * rng.range(0.3, 0.7), y: cy + ch * rng.range(0.3, 0.7), rot: rng.range(0, 6.28), z: rng.range(46, 70), solid: false, r: 12, tint: rng.int(0, 2) });
      continue;
    }
    const w = cw * rng.range(0.62, 0.8);
    const h = ch * rng.range(0.6, 0.78);
    // Il volume si appoggia al lato che guarda la strada, con un cortiletto dietro.
    const bx = edges.includes('left') ? cx + 3 : edges.includes('right') ? cx + cw - w - 3 : cx + (cw - w) * rng.range(0.2, 0.8);
    const by = edges.includes('top') ? cy + 3 : edges.includes('bottom') ? cy + ch - h - 3 : cy + (ch - h) * rng.range(0.2, 0.8);
    const isHanok = rng.chance(hanok);
    const b = kit.makeBuilding(rng, d, 'korea', bx, by, w, h, {
      streetEdges: edges, signChance: 0.05,
      style: isHanok ? 'hanok' : undefined,
      h3d: isHanok ? rng.int(18, 24) : rng.int(d.heights[0], d.heights[1]),
    });
    if (isHanok) {
      b.roofColor = rng.pick(['#3b3f44', '#43474b', '#363a3e']);
      b.color = rng.pick(['#d9cfb8', '#cfc4a8', '#e0d7c2']);
      b.signs = [];
      b.water = false;
      b.ac = 0;
    } else {
      // Tetti di lamiera colorata: blu, verde, rosso mattone, come nelle campagne vere.
      b.roofColor = rng.pick(['#3f6d8c', '#4d7a4f', '#8a4a3a', '#5a6670', '#3f6d8c']);
      b.ac = rng.int(0, 1);
    }
    city.buildings.push(b);
  }
  return true;
}

// ---------------------------------------------------------------------------
// STRADE SECONDARIE
// ---------------------------------------------------------------------------

// Da dove a dove, e da dove passano. Gli estremi sono: la porta di un paese
// (`{ paese, lato }`), un vicolo cieco sul bordo di Seoul (`{ seoul: [x, y] }`)
// o un innesto sulla Gyeongbu (`{ gyeongbu: [x, y], verso: [dx, dy] }`, il nodo di
// forma più vicino e il lato da cui la strada parte). `via` sono i punti di
// controllo, smussati come quelli della Gyeongbu.
export const STRADE = [
  { id: 'r6', name: 'Statale 6', hangul: '국도 6호선', width: W_BLVD, from: { seoul: [6928, 3930] }, to: { paese: 'wonju', lato: 'w' }, via: [[7700, 3760], [8050, 3900]] },
  { id: 'yeongdong', name: 'Vecchia strada di Yeongdong', hangul: '영동 옛길', from: { paese: 'wonju', lato: 'e' }, to: { paese: 'pyeongchang', lato: 'w' }, via: [[10050, 3780], [10350, 3250], [10750, 2950]] },
  { id: 'daegwallyeong', name: 'Passo di Daegwallyeong', hangul: '대관령', from: { paese: 'pyeongchang', lato: 'e' }, to: { paese: 'gangneung', lato: 'w' }, via: [[11900, 2700], [12050, 3150], [11900, 3500], [12200, 3800], [12100, 4150], [12450, 4400]] },
  { id: 'wonju-andong', name: 'Statale 5', hangul: '국도 5호선', from: { paese: 'wonju', lato: 's' }, to: { paese: 'andong', lato: 'n' }, via: [[9100, 5000], [9600, 5700], [10300, 6300], [10750, 6750]] },
  { id: 'pyeongchang-andong', name: 'Strada dei crinali', hangul: '능선길', from: { paese: 'pyeongchang', lato: 's' }, to: { paese: 'andong', lato: 'e' }, via: [[11350, 3500], [11050, 4400], [11300, 5300], [11500, 6200], [11450, 7000]] },
  { id: 'andong-gyeongbu', name: 'Raccordo di Andong', hangul: '안동 나들목', from: { paese: 'andong', lato: 's' }, to: { gyeongbu: [11300, 9200], verso: [0, -1] }, via: [[10850, 8200], [11200, 8600]] },
  { id: 'daejeon-gyeongbu', name: 'Raccordo di Daejeon', hangul: '대전 나들목', from: { gyeongbu: [7300, 9200], verso: [0, 1] }, to: { paese: 'daejeon', lato: 'n' }, via: [] },
  { id: 'honam', name: 'Strada del Honam', hangul: '호남로', from: { paese: 'daejeon', lato: 'w' }, to: { paese: 'jeonju', lato: 'e' }, via: [[6250, 10600], [5650, 11100], [5250, 11500]] },
  { id: 'jeonju-buan', name: 'Strada delle risaie', hangul: '들녘길', from: { paese: 'jeonju', lato: 'w' }, to: { paese: 'buan', lato: 'e' }, via: [[3300, 11500], [3200, 10950]] },
  { id: 'costa-ovest', name: 'Litoranea occidentale', hangul: '서해안로', from: { seoul: [2104, 6928] }, to: { paese: 'buan', lato: 'n' }, via: [[2200, 7800], [2500, 8700], [2350, 9500], [2650, 9900]] },
  { id: 'jeonju-boseong', name: 'Strada del tè', hangul: '차밭길', from: { paese: 'jeonju', lato: 's' }, to: { paese: 'boseong', lato: 'w' }, via: [[4350, 12600], [4900, 13050], [5400, 13200]] },
  { id: 'boseong-daejeon', name: 'Strada delle colline', hangul: '고갯길', from: { paese: 'boseong', lato: 'e' }, to: { paese: 'daejeon', lato: 's' }, via: [[6800, 13100], [7350, 12400], [7150, 11700], [7400, 11200]] },
  { id: 'seoul-cheonan', name: 'Vecchia statale 1', hangul: '옛 국도 1호선', from: { seoul: [5520, 6928] }, to: { paese: 'cheonan', lato: 'n' }, via: [[5650, 7500]] },
  { id: 'cheonan-gyeongbu', name: 'Raccordo di Cheonan', hangul: '천안 나들목', from: { paese: 'cheonan', lato: 's' }, to: { gyeongbu: [6000, 9200], verso: [0, -1] }, via: [] },
  { id: 'seoul-icheon', name: 'Statale 3', hangul: '국도 3호선', width: W_BLVD, from: { seoul: [6928, 4844] }, to: { paese: 'icheon', lato: 'w' }, via: [[7500, 5300], [7650, 6100]] },
  // La Statale 1 vera, da Cheonan verso Jeonju: scavalca la Gyeongbu (§5.53).
  { id: 'cheonan-jeonju', name: 'Statale 1', hangul: '국도 1호선', from: { paese: 'cheonan', lato: 'w' }, to: { paese: 'jeonju', lato: 'n' }, via: [[5050, 8550], [4990, 9150], [4850, 9800], [4500, 10400]] },
  { id: 'icheon-gyeongbu', name: 'Raccordo di Icheon', hangul: '이천 나들목', from: { paese: 'icheon', lato: 's' }, to: { gyeongbu: [8700, 9200], verso: [0, -1] }, via: [[8400, 7600], [8750, 8300]] },
];

const LEAD = 240;

/**
 * Tutto quello che la campagna aggiunge alla Corea. `h` porta gli attrezzi di
 * `korea.js` che servono qui (nodi, archi, traslazione) senza importarli: korea
 * importa questo modulo, e il giro inverso sarebbe un ciclo.
 */
export function addCampagna(korea, { geo, base, h }) {
  const world = { w: korea.w, h: korea.h };
  const paesi = [];
  const addNode = (x, y) => { const n = h.makeNode(korea.graph.nodes.length, x, y); korea.graph.nodes.push(n); return n; };

  PAESI.forEach((spec, idx) => {
    const ox = Math.round(spec.x - spec.w / 2);
    const oy = Math.round(spec.y - spec.h / 2);
    const d = townDistrict(spec, base, world);
    const { city, ends, core } = buildTown(spec, d, korea.isWater, ox, oy, (0x7a6e5 + idx * 7919) >>> 0);
    h.shiftCity(city, ox, oy);
    for (const key of ['buildings', 'props', 'blocks', 'shops', 'crosswalks', 'intersections', 'stairs']) {
      for (const it of city[key] || []) korea[key].push(it);
    }
    for (const l of city.vLines) korea.vLines.push(l);
    for (const l of city.hLines) korea.hLines.push(l);
    for (const n of city.graph.nodes) { n.id = korea.graph.nodes.length; korea.graph.nodes.push(n); }
    for (const e of city.graph.edges) {
      e.a = city.graph.nodes[e.a].id;
      e.b = city.graph.nodes[e.b].id;
      e.id = korea.graph.edges.length;
      korea.graph.edges.push(e);
    }
    for (const b of city.blocks) b.districtRef = d;
    korea.districts.push(d);
    const doorNode = {};
    for (const [side, [lx, ly]] of Object.entries(ends)) {
      doorNode[side] = city.graph.nodes.find((n) => Math.abs(n.x - (lx + ox)) < 2 && Math.abs(n.y - (ly + oy)) < 2) || null;
    }
    paesi.push({
      ...spec, x0: ox, y0: oy, x1: ox + spec.w, y1: oy + spec.h,
      core: { x0: core.x0 + ox, y0: core.y0 + oy, x1: core.x1 + ox, y1: core.y1 + oy },
      district: d, doorNode,
      // Il piano del paese sta alla quota media fra il centro e i quattro angoli:
      // sul fianco di un monte, prendere solo il centro lasciava un lato in trincea.
      elev: [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]].reduce((sum, [u, v]) => sum + geo.ruralElevation(ox + spec.w * u, oy + spec.h * v), 0) / 5,
    });
    korea.landmarks.push({
      id: `paese-${spec.id}`, name: spec.name, hangul: spec.hangul, label: spec.name,
      kind: 'town', district: d.id, region: 'korea', x: spec.x, y: spec.y,
    });
  });

  // --- strade -----------------------------------------------------------------
  const expressShape = korea.graph.nodes.filter((n) => n.shape);
  const outward = {
    w: [-1, 0], e: [1, 0], n: [0, -1], s: [0, 1],
  };
  const endpoint = (spec) => {
    if (spec.paese) {
      const p = paesi.find((q) => q.id === spec.paese);
      const node = p?.doorNode[spec.lato];
      return node ? { node, dir: outward[spec.lato], mark: 0 } : null;
    }
    if (spec.seoul) {
      const [sx, sy] = spec.seoul;
      let node = null;
      let bd = 60 * 60;
      for (const n of korea.graph.nodes) {
        if (n.out.length !== 1) continue;
        const dd = (n.x - sx) ** 2 + (n.y - sy) ** 2;
        if (dd < bd) { bd = dd; node = n; }
      }
      if (!node) return null;
      const o = node.out[0];
      const ex = o.edge.dx * -o.dir;
      const ey = o.edge.dy * -o.dir;
      return { node, dir: [Math.round(ex), Math.round(ey)], mark: 0 };
    }
    if (spec.gyeongbu) {
      const [gx, gy] = spec.gyeongbu;
      let node = null;
      let bd = Infinity;
      for (const n of expressShape) {
        if (!n.shape) continue;
        const dd = (n.x - gx) ** 2 + (n.y - gy) ** 2;
        if (dd < bd) { bd = dd; node = n; }
      }
      if (!node || node.out.length !== 2) return null;
      // Il nodo di forma diventa un incrocio a T: niente semaforo (è una corsia
      // di scorrimento), ma una larghezza d'incrocio, così chi esce dalla
      // provinciale si ferma sul bordo della carreggiata e non in mezzo.
      const [p, q] = node.out.map((o) => korea.graph.nodes[o.dir > 0 ? o.edge.b : o.edge.a]);
      const tx = q.x - p.x;
      const ty = q.y - p.y;
      const tl = Math.hypot(tx, ty) || 1;
      let nx = -ty / tl;
      let ny = tx / tl;
      if (nx * spec.verso[0] + ny * spec.verso[1] < 0) { nx = -nx; ny = -ny; }
      node.shape = false;
      node.junction = true;
      node.hWidth = h.EXPRESSWAY_W;
      node.vWidth = h.EXPRESSWAY_W;
      return { node, dir: [nx, ny], mark: h.EXPRESSWAY_W / 2 + 8 };
    }
    return null;
  };

  const strade = [];
  korea.overpasses ||= [];
  for (const r of STRADE) {
    const a = endpoint(r.from);
    const b = endpoint(r.to);
    if (!a || !b) { strade.push({ id: r.id, ok: false }); continue; }
    const width = r.width || W_STREET;
    const arterial = width >= W_BLVD;
    const ctrl = [
      [a.node.x, a.node.y],
      [a.node.x + a.dir[0] * LEAD, a.node.y + a.dir[1] * LEAD],
      ...r.via,
      [b.node.x + b.dir[0] * LEAD, b.node.y + b.dir[1] * LEAD],
      [b.node.x, b.node.y],
    ];
    const pts = resample(chaikin(ctrl, 5), 120);
    let prev = a.node;
    const own = [];
    for (let i = 1; i < pts.length; i++) {
      let n;
      if (i === pts.length - 1) n = b.node;
      else {
        n = addNode(pts[i][0], pts[i][1]);
        n.shape = true;
        n.campagna = true;
        n.hWidth = 0;
        n.vWidth = 0;
        n.arterial = arterial;
      }
      const e = h.connect(korea.graph.edges, prev, n, Math.abs(n.x - prev.x) > Math.abs(n.y - prev.y) ? 'h' : 'v');
      if (e) { e.curve = true; e.arterial = arterial; e.width = width; e.campagna = r.id; }
      own.push(e);
      prev = n;
    }
    const curve = {
      pts: pts.map(([x, y]) => ({ x, y })), width, arterial, secondary: !arterial,
      markFrom: a.mark, markTo: b.mark, name: r.name, hangul: r.hangul,
    };
    korea.curves.push(curve);
    strade.push({ id: r.id, ok: true, len: Math.round(pts.length * 120), curve });
    cavalcavia(korea, r, curve, own);
  }

  korea.paesi = paesi;
  korea.strade = strade;
  return { paesi, strade };
}

/**
 * Dove una provinciale taglia la Gyeongbu non c'è un incrocio: c'è un cavalcavia
 * (§5.53). Gli archi sotto la rampa sanno di essere "in quota" (`deck`), così il
 * traffico che ci nasce sopra parte già sull'impalcato; la strada dipinta a terra
 * salta il tratto, che disegna la scena.
 */
function cavalcavia(korea, r, curve, own) {
  const ex = korea.curves.find((c) => c.expressway);
  if (!ex) return;
  for (const ov of findOverpasses(curve, ex, { id: `cavalcavia-${r.id}`, name: `Cavalcavia della ${r.name}` })) {
    let s = 0;
    for (let i = 0; i < curve.pts.length - 1; i++) {
      const p = curve.pts[i], q = curve.pts[i + 1];
      const l = Math.hypot(q.x - p.x, q.y - p.y);
      if (own[i] && s + l > ov.s0 && s < ov.s1) own[i].deck = ov.id;
      s += l;
    }
    (curve.gaps ||= []).push([ov.s0, ov.s1]);
    korea.overpasses.push(ov);
  }
}

/** Il paese che contiene un punto (o `null`), con un margine opzionale. */
export function paeseAt(paesi, x, y, pad = 0) {
  for (const p of paesi) {
    if (x >= p.x0 - pad && x < p.x1 + pad && y >= p.y0 - pad && y < p.y1 + pad) return p;
  }
  return null;
}
