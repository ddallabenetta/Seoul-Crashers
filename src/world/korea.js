// La Corea di Seoul Crashers è **una mappa sola**. Seoul, Busan e Jeju non sono
// più tre mondi che si escludono: sono tre porzioni dello stesso spazio di
// coordinate, disposte come stanno davvero (Seoul a nord-ovest, Busan a
// sud-est, Jeju al largo, a sud), collegate dall'autostrada Gyeongbu e separate
// dal mare dove il mare c'è per davvero.
//
// I tre generatori restano intatti e continuano a lavorare in coordinate locali:
// qui si traslano i **dati** (edifici, isolati, maglia, grafo) nello spazio di
// mondo e si lasciano invece **locali** i pochi campi che le loro funzioni
// geografiche leggono per riferimento (`piers`, `river`, `coastAt`, `w`, `h`).
// È l'unico modo di riusare `isWater` e `elevationAt` di ciascuna regione senza
// riscriverli: le funzioni composte qui sotto convertono mondo → locale e
// delegano. Tradurre anche quei campi le romperebbe in silenzio.
import { Rng } from '../core/rng.js';
import { SpatialGrid } from '../core/spatial.js';
import { generateCity } from './citygen.js';
import { DISTRICTS as SEOUL_DISTRICTS } from './districts.js';
import { expandSeoul } from './seoul_expansion.js';
import { createBusanCity, BUSAN_WORLD, SEAM } from './busan.js';
import { createJejuCity } from './jeju.js';
import { chaikin, resample } from './netgen.js';
import { addCampagna, makeBiomes, paeseAt, PAESI } from './campagna.js';

// Dimensione del mondo unificato. Le tre città conservano la taglia che avevano;
// quello che si aggiunge è la campagna del corridoio e il mare del sud.
export const KOREA = { w: 16800, h: 24000 };

// Le origini rispettano gli orientamenti reali: Busan è a sud-est di Seoul, Jeju
// è a sud-ovest di Busan e staccata dalla terraferma. Le distanze sono
// compresse — come tutto il resto del gioco, dove 12 px valgono un metro — ma i
// rapporti restano leggibili su una carta.
export const AREAS = [
  { id: 'seoul', name: 'Seoul', hangul: '서울', x: 0, y: 0 },
  { id: 'busan', name: 'Busan', hangul: '부산', x: 9600, y: 10400 },
  { id: 'jeju', name: 'Jeju', hangul: '제주', x: 3200, y: 17800 },
];

// Quota dell'autostrada Gyeongbu nel corridoio: sta fra il bordo sud di Seoul
// (7200) e il bordo nord di Busan (10400), cioè in aperta campagna.
const EXPRESSWAY_Y = 9200;
const EXPRESSWAY_W = 144;
// Larghezza (px) del raccordo di quota fra il bordo di una città e il rilievo di
// campagna. 560 bastava per una pianura; sul lato est di Seoul, che scende di
// 100 px in 300, faceva una parete.
const EDGE_BLEND = 1300;
// Raccordo (px) fra il piano di un paese e il rilievo attorno (§5.52).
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
// TRASLAZIONE
// ---------------------------------------------------------------------------

/**
 * Sposta nello spazio di mondo tutto quello che il gioco *disegna e interroga*
 * di una regione. Non tocca `piers`, `river`, `coastAt`, `waterX/quayX`, `w/h`:
 * sono i riferimenti che le closure geografiche della regione leggono a ogni
 * chiamata, e restano in coordinate locali per costruzione (vedi l'intestazione).
 * Il `WeakSet` serve perché il grafo di oggetti è pieno di alias — il cortile di
 * un isolato è anche uno dei suoi `yards`, il territorio di una banda è il
 * cortile su cui è dipinto — e spostarne uno due volte lo manderebbe altrove.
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

  // `marks` viaggia con `segments`: sono le stesse coordinate lungo la linea.
  // Dimenticarne uno dei due lascia la segnaletica dove la città *era*, cioè
  // sparsa in mezzo alla campagna e sul mare, senza un pixel di asfalto sotto.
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
 * I tratti su cui va disegnata la segnaletica: fra un incrocio e il successivo,
 * non da capo a fondo linea. Prima li ricavava il renderer leggendo `on[]` con
 * l'indice della perpendicolare — un'informazione che smette di avere senso
 * appena le maglie di tre città finiscono nello stesso array. Si calcolano qui,
 * finché gli indici sono ancora quelli della regione, e poi viaggiano con la
 * linea come i suoi `segments`.
 */
function buildLaneMarks(city) {
  const axis = (lines, perp) => {
    for (const l of lines) {
      // Le linee di `netgen` (Busan, Jeju) portano già i loro `marks`.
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
// GEOGRAFIA FUORI DALLE CITTÀ
// ---------------------------------------------------------------------------
// Fuori dai tre rettangoli non c'è un generatore: c'è un profilo di coste
// scritto a mano. Vale la stessa regola della sagoma di Seoul (§3, «la forma
// della città è un campo»): a valle nessuno sa niente di forme, si legge solo
// questa maschera. Le curve sono scelte perché combacino con il bordo delle
// città — una costa che sconfina di mille pixel si vede subito come un taglio.

function makeGeography(seoul) {
  const seoulCoastEnd = seoul.coastAt(seoul.h - 1);
  const busan = AREAS[1];
  const hanMid = (seoul.river.y0 + seoul.river.y1) / 2;
  const hanHalf = (seoul.river.y1 - seoul.river.y0) / 2;

  // Costa occidentale: riprende esattamente la battigia di Seoul dove la mappa
  // della capitale finisce, poi scende verso sud allargandosi.
  const westCoast = (y) => seoulCoastEnd + 1000 * sm((y - seoul.h) / 6500)
    + 280 * Math.sin((y - seoul.h) / 950);
  // Costa meridionale: la penisola finisce qui, e sotto c'è solo il mare che
  // separa la terraferma da Jeju.
  const southCoastBase = (x) => 14200 + 1900 * sm((x - 1500) / 11000) + 400 * Math.sin(x / 1600 + 0.7);
  // A sud di Busan è tutto mare: la maschera della città ha l'acqua sul bordo basso, e
  // fuori dal rettangolo la terra non deve ricominciare (§5.41). Il raccordo parte
  // a ovest, dove la costa della penisola scende da sola.
  const busanSouth = busan.y + BUSAN_WORLD.h - 12;
  const southCoast = (x) => {
    const k = sm((x - 8300) / 1300);
    return southCoastBase(x) * (1 - k) + busanSouth * k;
  };
  // Costa orientale (Mar dell'Est): stretta a nord, larga all'altezza di Busan.
  const eastCoastBase = (y) => Math.min(KOREA.w - 120, 13000 + 3400 * sm((y - 1000) / 9000)
    + 320 * Math.sin(y / 1300));
  // Il litorale di Haeundae: dal confine est di Busan in giù il mare comincia sul
  // bordo del rettangolo, e la costa del Mar dell'Est vi si raccorda dall'alto.
  const busanEast = busan.x + BUSAN_WORLD.w;
  const eastBlendY = busan.y + SEAM.eastY - 940;
  const eastCoast = (y) => {
    const t = sm((y - eastBlendY) / 940);
    return eastCoastBase(y) * (1 - t) + busanEast * t;
  };
  // La baia di Jinhae, a ovest di Busan: senza, l'acqua che Busan ha sul proprio
  // bordo occidentale finirebbe contro una parete di terra dritta.
  // La fascia comincia dove comincia il mare di Busan sul suo bordo ovest (`SEAM`) e
  // si allarga piano: partire dal bordo nord faceva una tacca dritta sul rettangolo.
  const bayY0 = busan.y + SEAM.westY;
  const bayWest = (y) => busan.x - (300 + 1500 * sm((y - bayY0) / 2400)) * sm((y - bayY0) / 450);

  const seaAt = (x, y) => {
    if (x < westCoast(y)) return true;
    if (y > southCoast(x)) return true;
    if (x > eastCoast(y)) return true;
    if (y > bayY0 && x < busan.x && x > bayWest(y)) return true;
    // La coda del Han a est di Seoul: il fiume non può interrompersi sul bordo
    // di un rettangolo, quindi si assottiglia fino a sparire fra le colline.
    if (x >= seoul.w && x < seoul.w + 1300) {
      const half = hanHalf * (1 - (x - seoul.w) / 1300);
      if (Math.abs(y - hanMid) < half) return true;
    }
    return false;
  };

  // Rilievo di campagna: la dorsale dei Taebaek segue la costa orientale, ed è
  // quello che rende il corridoio Seoul-Busan un viaggio invece di una pianura.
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

// Tre identità per la campagna. L'`id` resta uno dei sette canonici perché è la
// chiave con cui i mercati e le statistiche indicizzano il mondo: quello che
// cambia è il nome che il giocatore legge sul cartello.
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
      ...base, name: 'Chungcheong', hangul: '충청', subtitle: 'Il corridoio della Gyeongbu, fra risaie e caselli',
      accent: '#a7e45a', accent2: '#ffd05a', ground: '#4d5d33', sidewalk: '#4f5542',
      seed: { x: 7600 / KOREA.w, y: 9200 / KOREA.h },
    },
    {
      ...base, name: 'Honam', hangul: '호남', subtitle: 'Pianure, serre e strade bianche verso il mare',
      accent: '#8fd07a', accent2: '#ffc04c', ground: '#4a5b30', sidewalk: '#4c5240',
      seed: { x: 3200 / KOREA.w, y: 12200 / KOREA.h },
    },
    {
      ...base, name: 'Gangwon', hangul: '강원', subtitle: 'La dorsale dei Taebaek e i passi verso l’est',
      accent: '#7fd3c0', accent2: '#e0e6a0', ground: '#44593a', sidewalk: '#4a5347',
      seed: { x: 12600 / KOREA.w, y: 4200 / KOREA.h },
    },
  ];
}

// ---------------------------------------------------------------------------
// GRAFO UNIFICATO
// ---------------------------------------------------------------------------

function mergeGraphs(parts, w, h) {
  const nodes = [];
  const edges = [];
  for (const part of parts) {
    for (const n of part.city.graph.nodes) { n.id = nodes.length; nodes.push(n); }
  }
  for (const part of parts) {
    for (const e of part.city.graph.edges) {
      // `a`/`b` erano indici nella numerazione della regione: si rileggono dai
      // nodi, che hanno appena ricevuto quella del mondo.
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
  // Il nodo più vicino serve allo sbloccaggio del traffico e agli inseguimenti:
  // su un mondo lungo 24.000 px una scansione lineare di tutti i nodi comincia a
  // pesare, quindi si passa dallo stesso indice spaziale degli archi.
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
    // Niente lanterne in autostrada: un semaforo su una carreggiata a scorrimento
    // veloce fermerebbe il traffico in mezzo alla campagna, senza nessuno che
    // debba attraversare.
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
 * Nodo d'innesto dell'autostrada su una regione: il più vicino al bordo dentro
 * una finestra di ascisse, **e** con lo stub verso la campagna libero da
 * landmark. Sui volumi ordinari il casello passa sopra e `regions.reindex` li
 * toglie — è quello che succede quando si buca una città con un'autostrada — ma
 * un landmark non si demolisce: lì l'innesto si sposta di una linea.
 */
function borderNode(city, { minX, maxX, south, edgeY, water }) {
  const inWindow = city.graph.usableNodes.filter((n) => n.x >= minX && n.x <= maxX);
  // L'innesto va su un'**arteria**. Attaccare una carreggiata da 144 px a una via
  // secondaria da 76 produce esattamente lo scalino che si vede a schermo, e le
  // corsie della corsia esterna (offset 54) finirebbero fuori dall'asfalto.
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

// Curvatura della Gyeongbu (§5.49). Il tracciato nasce da un poligono di controllo
// smussato (Chaikin) e ricampionato in corde di CURVE_STEP px: ogni corda è un arco
// del grafo, abbastanza corta da sembrare una curva e abbastanza lunga da non
// moltiplicare i nodi. CURVE_WAVE è l'ampiezza delle anse sul rettilineo lungo:
// sotto i 400 px perché M9 e Kkachi riconoscono la Gyeongbu da una fascia di quota.
const CURVE_STEP = 120;
const CURVE_WAVE = 240;
const CURVE_TURN = 1100;   // raggio a spanne dei due curvoni d'uscita e d'entrata

/**
 * L'autostrada Gyeongbu (경부고속도로). Fino al §5.49 era fatta di tre rettilinei
 * ortogonali, perché tutta la geometria del gioco lo era; ora è la prima strada
 * curva: una catena di archi obliqui, disegnata a parte (`korea.curves`) e
 * guidata come ogni altro arco del grafo, quindi ci passano il traffico civile,
 * le volanti e chiunque insegua qualcuno. I nodi intermedi sono `shape`: punti
 * di forma, non incroci.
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
  // Un poligono a gomiti: i due angoli diventano i curvoni, i vertici in mezzo le
  // anse. Chaikin taglia un quarto di ogni lato, quindi il raggio dei curvoni lo
  // decide la lunghezza dei lati che vi arrivano, e il primo e l'ultimo tratto
  // restano dritti e verticali: il raccordo con la via della città.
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

  // Segnaletica: dall'uscita di Seoul parte subito (lì non c'è un incrocio, la via
  // diventa autostrada), all'entrata di Busan si ferma prima dell'incrocio.
  const curve = {
    pts: pts.map(([x, y]) => ({ x, y })),
    width: EXPRESSWAY_W, arterial: true, expressway: true,
    markFrom: 0, markTo: EXPRESSWAY_W / 2 + 8,
  };
  korea.curves.push(curve);

  // La quota della Gyeongbu dove la x la incontra: il tracciato è monotono in x
  // sul rettilineo lungo, ed è lì che la cercano M9, Kkachi e le aree di servizio.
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
 * Due aree di servizio (휴게소) lungo la Gyeongbu. Un'autostrada di settemila
 * pixel senza niente da guardare è un corridoio, non un viaggio: bastano un
 * piazzale, un edificio e qualche albero perché il corridoio abbia due punti in
 * cui si può accostare.
 */
function addRestStops(korea, route, district) {
  if (!route) return;
  const rng = new Rng(0x9e5701);
  const x0 = Math.min(route.bendA.x, route.bendB.x);
  const x1 = Math.max(route.bendA.x, route.bendB.x);
  for (const t of [0.3, 0.68]) {
    const side = t < 0.5 ? -1 : 1;
    // Sul tratto più piatto vicino a `t`: un piazzale dritto accanto a una curva
    // lascerebbe un cuneo di terra o finirebbe sull'asfalto.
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
      id: `gyeongbu-rest-${t}`, name: 'Area di servizio Gyeongbu', hangul: '경부고속도로 휴게소',
      label: 'Area di servizio', kind: 'service', district: district.id, region: 'korea', x: cx, y,
    });
  }
}

// ---------------------------------------------------------------------------
// LIVELLETTE DELLE STRADE DI CAMPAGNA (§5.52)
// ---------------------------------------------------------------------------

// Una provinciale non sale e scende con ogni gobba del rilievo: ha una livelletta.
// Il profilo della quota lungo la spezzata si media su ±LIVELLETTA_K corde, e
// attorno alla carreggiata il terreno si raccorda a quel profilo su
// LIVELLETTA_FASCIA px. Agli estremi il profilo torna quello vero, o la strada
// arriverebbe al paese con un gradino.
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
// CUCITURE: LE STRADE CHE FINISCONO
// ---------------------------------------------------------------------------

// Quanto asfalto resta oltre il nodo di un vicolo cieco: abbastanza perché
// l'auto che inverte la marcia non sporga sulla testata, poca da non sembrare
// una strada che continua.
export const TESTATA_LUNGHEZZA = 44;  // apron dipinto sulle vie che finivano sul nodo
// Un tratto che oltrepassa l'ultimo nodo di meno di così è ancora "un incrocio",
// non uno spuntone: sono i pochi pixel d'arrotondamento fra `segments` e grafo.
const SPUNTONE_MIN = 40;

/**
 * Le linee di Seoul e di Busan arrivano fino al bordo della propria mappa
 * (100..7100), ma il grafo si ferma all'ultimo incrocio: oltre c'erano 70
 * spuntoni di asfalto senza strisce, non guidabili, che finivano in terra nuda.
 * Qui si accorciano **senza consumare rng** (è un passo sui dati già generati,
 * dopo la generazione: la maglia di Seoul e i luoghi delle missioni non si
 * muovono). Tre casi per ogni estremo di segmento:
 *  - il nodo ha un arco verso l'esterno: la strada continua, non si tocca (è il
 *    caso dell'innesto dell'autostrada);
 *  - il nodo è un vicolo cieco: l'asfalto si ferma `TESTATA_LUNGHEZZA` oltre il
 *    nodo e si registra una **testata** (`korea.testate`), che il renderer disegna;
 *  - il nodo è un incrocio e oltre c'è solo uno spuntone: si taglia al bordo
 *    dell'incrocio. Se lo spuntone arrivava all'argine del Han diventa un
 *    **accesso pedonale** al lungofiume (`korea.accessiFiume`), perché lì la via
 *    finiva sull'acqua apposta (citygen: «le verticali arrivano fino all'argine»).
 * Chi in futuro prolunga una via (T9c) toglie la sua testata con
 * `rimuoviTestata(city, nodo)` e allunga il segmento: il renderer legge la lista.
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
          // Arco che esce dal nodo verso questo estremo lungo l'asse della linea.
          const prosegue = n.out.some((o) => {
            const d = o.dir === 1 ? 1 : -1;
            const comp = vert ? o.edge.dy : o.edge.dx;
            return o.edge.axis === axis && Math.sign(comp * d) === sgn;
          });
          if (prosegue) continue;
          if (n.out.length === 1) {
            const w = vert ? n.vWidth : n.hWidth;
            // Chi inverte la marcia in fondo al vicolo **sborda** dal nodo (misurato:
            // ~100 px su una via da 76, ~160 su un arteria da 144 (più la barriera)). L'asfalto deve
            // coprire quel giro, o le auto finiscono sull'erba: la testata sta dopo.
            const giro = w + TESTATA_LUNGHEZZA;
            const target = p + sgn * (spuntone > 0 ? giro : TESTATA_LUNGHEZZA);
            if (spuntone > giro) s[idx] = target;
            testate.push({
              nodeId: n.id, x: n.x, y: n.y, axis, sgn, w,
              // Dove finisce l'asfalto: il segmento (accorciato o già corto) o,
              // quando la via si fermava sul nodo (Busan, Jeju), il bordo
              // dell'apron dipinto.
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

/** Toglie la testata di un nodo: serve a chi prolunga la via oltre il vicolo cieco. */
export function rimuoviTestata(city, node) {
  const i = (city.testate || []).findIndex((t) => t.nodeId === node.id);
  if (i < 0) return false;
  city.testate.splice(i, 1);
  return true;
}


// ---------------------------------------------------------------------------
// SIEPI SUL CONFINE REALE
// ---------------------------------------------------------------------------

/**
 * Le siepi di Busan e Jeju (§5.41). Quelle di Seoul stanno sul bordo del rettangolo
 * (`ground.drawSiepi`), perché lì la città finisce davvero contro la campagna. Busan
 * e Jeju hanno un'isola, un cuneo e una costa che non coincidono con il loro
 * rettangolo: il confine va cercato dove l'isolato urbano **guarda un campo** (o
 * terra aperta) e non una strada, il mare, un parco o un altro isolato urbano.
 * Restituisce i tratti nel formato di `drawSiepi`: `{ v, c, from, to }`.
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
// COSTRUZIONE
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
    // Il seme di un distretto adesso è normalizzato **sul mondo**: è la
    // coordinata con cui la carta ci scrive sopra l'etichetta.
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

/** Costruisce la mappa unica: tre città, un corridoio, un mare solo. */
export function createKorea() {
  const parts = [
    { ...AREAS[0], city: buildSeoul() },
    { ...AREAS[1], city: createBusanCity() },
    { ...AREAS[2], city: createJejuCity() },
  ];

  const geo = makeGeography(parts[0].city);

  // I distretti si clonano prima di traslare: quelli di Seoul sono gli oggetti
  // globali di `districts.js`, e riscriverne il seme corromperebbe il modulo.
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

  // `citygen` chiude Seoul con una cintura di volumi solidi sui quattro margini:
  // era il limite del mondo quando Seoul *era* il mondo. Qui a sud e a est di
  // quel bordo c'è la campagna, e la cintura diventa un muro invisibile che
  // impedisce di uscire dalla capitale in auto — che è esattamente quello che
  // questa tappa esiste per permettere. Il limite del mondo adesso è uno solo, e
  // lo mette `regions.reindex` ai bordi della Corea.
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

  // `piers`, `river` e i limiti dell'acqua di ogni regione restano locali perché
  // le loro `isWater` li leggono: al mondo servono delle copie già traslate.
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
  // Seoul conserva il disegno editoriale del Han e del mare occidentale: il
  // renderer lo usa solo dentro questo rettangolo, e altrove campiona `isWater`.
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

  // --- campi geografici composti ---------------------------------------------
  korea.isWater = (x, y) => {
    // Oltre il limite del mondo il terreno è quello del bordo prolungato: il mare
    // resta mare e la riva resta riva, invece di cambiare formula (e costa) sulla
    // linea dei 16800×24000, dove il renderer ora continua a disegnare.
    if (x < 0 || y < 0 || x >= KOREA.w || y >= KOREA.h) {
      x = clamp(x, 0, KOREA.w - 1);
      y = clamp(y, 0, KOREA.h - 1);
    }
    const a = areaAt(x, y);
    return a ? a.city.isWater(x - a.x0, y - a.y0) : geo.seaAt(x, y);
  };
  // Acqua per chi **naviga**: sotto un ponte l'impalcato è terra per le auto (`isWater`
  // falso) ma c'è mare fra i piloni (§5.41).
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
    // I paesi stanno in piano: la quota si porta a quella del loro centro, con un
    // raccordo di `PIANO_PAESE` px tutt'attorno.
    for (const p of korea.paesi || []) {
      const dx = Math.max(p.x0 - x, 0, x - p.x1);
      const dy = Math.max(p.y0 - y, 0, y - p.y1);
      const d = Math.hypot(dx, dy);
      if (d >= PIANO_PAESE) continue;
      const t = sm(d / PIANO_PAESE);
      e = p.elev * (1 - t) + e * t;
    }
    if (korea.livellette) e = livelletta(korea.livellette, x, y, e);
    // Raccordo con il bordo delle città: senza, l'hillshade disegnerebbe una
    // riga netta tutt'attorno a ogni rettangolo. La quota si **continua** con la
    // pendenza che la città ha sul bordo (termine lineare che si spegne) invece di
    // appiattirsi di colpo: lo smoothstep da solo parte con derivata zero, e dove
    // Seoul scende di 0,09 px/px quel gomito è una striscia chiara sul terreno.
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
      // Pendenza uscente: differenza fra il punto sul bordo e uno 24 px dentro.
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
  // Bioma e tinta del terreno fuori dalle città (§5.52): `null` dentro un rettangolo.
  korea.biomeAt = (x, y) => (areaAt(x, y) ? null : geo.biomes.biomeAt(x, y));
  korea.groundAt = (x, y) => geo.biomes.groundAt(x, y);
  // Distanza dalla riva e natura della riva (sabbia o basalto): le regioni con una
  // maschera di costa (Busan, Jeju) le espongono, il resto del mondo no.
  korea.shoreDist = (x, y) => {
    const a = areaAt(x, y);
    return a && a.city.shoreDist ? a.city.shoreDist(x - a.x0, y - a.y0) : undefined;
  };
  korea.shoreKind = (x, y) => {
    const a = areaAt(x, y);
    return a && a.city.shoreKind ? a.city.shoreKind(x - a.x0, y - a.y0) : 'sand';
  };
  // Su tre maglie messe insieme la scansione lineare delle linee smette di
  // essere gratis: la stessa domanda («questo rettangolo invade una strada?»)
  // arriva una volta per edificio e una per prop. Le carreggiate finiscono
  // quindi in un indice spaziale, e `roadclearance` lo usa se c'è.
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

  // --- grafo, autostrada, aree di servizio -----------------------------------
  korea.graph = mergeGraphs(parts, KOREA.w, KOREA.h);
  const route = addExpressway(korea, parts);
  addRestStops(korea, route, country[0]);
  korea.expressway = route ? { y: EXPRESSWAY_Y, yAt: route.yAt, exit: route.exit, entry: route.entry } : null;
  // La campagna (§5.52): paesi e strade secondarie dopo la Gyeongbu, perché gli
  // innesti nascono sui suoi nodi di forma, e dopo tutto il resto, così gli
  // indici di edifici e nodi delle tre città restano quelli di prima.
  addCampagna(korea, { geo, base: country[0], h: { makeNode, connect, shiftCity, EXPRESSWAY_W } });
  const urbanoDi = korea.urbanAt;
  korea.urbanAt = (x, y) => (paeseAt(korea.paesi, x, y) ? 0.5 : urbanoDi(x, y));
  korea.livellette = livellette(korea);
  const distrettoDi = korea.districtAt;
  korea.districtAt = (x, y) => paeseAt(korea.paesi, x, y)?.district || distrettoDi(x, y);
  // Gli archi nuovi vanno indicizzati insieme agli altri.
  korea.graph = finishGraph(korea.graph.nodes, korea.graph.edges, KOREA.w, KOREA.h);
  // Dopo l'autostrada (il nodo d'uscita deve già avere il suo arco verso sud) e
  // prima dell'indice delle carreggiate, che legge i segmenti già accorciati.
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
  // Le corde di una strada curva entrano col loro riquadro (per `roadclearance`
  // basta, è prudente) e con il segmento, che `isOnRoad` usa per la risposta esatta.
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

  // --- riferimenti diretti che tolgono ricerche a ogni frame -----------------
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
