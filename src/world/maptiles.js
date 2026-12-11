// Carta a tasselli: la stessa città di `maptexture.js`, ma disegnata a pezzi da
// 256 px a quattro livelli di dettaglio, ciascuno solo quando lo si guarda. La texture
// unica copre sedicimila pixel di mondo con milleduecento di carta: bastava per la
// vista d'insieme, non per la minimappa né per una mappa che si apre sul quartiere.
// Resta sotto come ripiego finché un tassello non è pronto.
import { MAP_W, MAP_H } from './maptexture.js';
import { SUN } from '../render/camera.js';
import { BIOMI } from './campagna.js';

const TILE = 256;
// px di carta per px di mondo, dal più largo al più fitto.
export const LEVELS = [0.05, 0.16, 0.4, 1.0];
const CACHE_MAX = 180;
const FRAME_BUDGET_MS = 7;

export const MAP_STYLE = {
  land: '#1a1f26',
  block: '#232931',
  park: '#203a29',
  dock: '#22282d',
  port: '#20272c',
  rural: '#2a3622',
  airport: '#2c3138',
  water: '#163a50',
  shore: '#2b5f78',
  road: '#363d48',
  roadRural: '#3a3f42',
  arterial: '#4b5462',
  express: '#8a8270',
  casing: '#11151b',
  building: '#363d48',
};

export class MapTiles {
  constructor(city, baseTexture) {
    this.city = city;
    this.base = baseTexture;
    this.cache = new Map(); // "l:i:j" → { canvas, used }
    this.queue = [];
    this.queued = new Set();
    this.frame = 0;
    this.spent = 0;
    // Alberi a secchi: sono migliaia e un tassello ne vuole solo quelli suoi.
    this.treeCell = 800;
    this.trees = new Map();
    for (const p of city.props || []) {
      if (p.type !== 'tree' && p.type !== 'orchard' && p.type !== 'bush') continue;
      const k = `${Math.floor(p.x / this.treeCell)}:${Math.floor(p.y / this.treeCell)}`;
      let arr = this.trees.get(k);
      if (!arr) this.trees.set(k, (arr = []));
      arr.push(p);
    }
  }

  /** Livello giusto per una scala in px reali di schermo per px di mondo. */
  levelFor(scale) {
    for (let l = 0; l < LEVELS.length; l++) if (LEVELS[l] >= scale * 0.85) return l;
    return LEVELS.length - 1;
  }

  /**
   * Disegna la finestra di mondo che parte da (wx, wy) a `scale` px locali per px
   * di mondo, nel rettangolo (x, y, w, h) del contesto. La scala reale (dpr,
   * minimappa rimpicciolita) si legge dalla trasformazione corrente.
   */
  draw(ctx, wx, wy, scale, x, y, w, h) {
    const city = this.city;
    const m = ctx.getTransform();
    const real = scale * Math.hypot(m.a, m.b);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.fillStyle = MAP_STYLE.land;
    ctx.fillRect(x, y, w, h);
    ctx.imageSmoothingEnabled = true;
    // Ripiego: la texture intera, sempre sotto. Costa un drawImage.
    const kx = MAP_W / city.w;
    const ky = MAP_H / city.h;
    ctx.drawImage(this.base, wx * kx, wy * ky, (w / scale) * kx, (h / scale) * ky, x, y, w, h);
    if (real < LEVELS[0] * 0.5) {
      ctx.restore();
      return;
    }
    const l = this.levelFor(real);
    const span = TILE / LEVELS[l];
    const i0 = Math.max(0, Math.floor(wx / span));
    const j0 = Math.max(0, Math.floor(wy / span));
    const i1 = Math.min(Math.ceil(city.w / span) - 1, Math.floor((wx + w / scale) / span));
    const j1 = Math.min(Math.ceil(city.h / span) - 1, Math.floor((wy + h / scale) / span));
    const cxw = wx + w / scale / 2;
    const cyw = wy + h / scale / 2;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const sx = x + (i * span - wx) * scale;
        const sy = y + (j * span - wy) * scale;
        const sz = span * scale;
        const t = this.get(l, i, j, Math.hypot((i + 0.5) * span - cxw, (j + 0.5) * span - cyw));
        if (t) {
          ctx.drawImage(t, Math.floor(sx), Math.floor(sy), Math.ceil(sz + sx - Math.floor(sx)) + 1, Math.ceil(sz + sy - Math.floor(sy)) + 1);
          continue;
        }
        // Il padre già pronto copre il buco meglio della texture intera.
        for (let pl = l - 1; pl >= 0; pl--) {
          const ps = TILE / LEVELS[pl];
          const pi = Math.floor((i * span) / ps);
          const pj = Math.floor((j * span) / ps);
          const pt = this.cache.get(`${pl}:${pi}:${pj}`);
          if (!pt) continue;
          const k = LEVELS[pl];
          ctx.drawImage(pt.canvas, (i * span - pi * ps) * k, (j * span - pj * ps) * k, span * k, span * k, sx, sy, sz + 0.5, sz + 0.5);
          break;
        }
      }
    }
    ctx.restore();
  }

  /** Il tassello se è pronto; altrimenti lo mette in coda e prova a farlo subito. */
  get(l, i, j, priority = 0) {
    const key = `${l}:${i}:${j}`;
    const hit = this.cache.get(key);
    if (hit) {
      hit.used = this.frame;
      return hit.canvas;
    }
    if (!this.queued.has(key)) {
      this.queued.add(key);
      this.queue.push({ key, l, i, j, priority });
    }
    return null;
  }

  /** Una volta per frame: costruisce i tasselli in coda entro un tetto di tempo. */
  tick() {
    this.frame++;
    if (!this.queue.length) return;
    this.queue.sort((a, b) => a.priority - b.priority);
    const t0 = performance.now();
    let built = 0;
    while (this.queue.length && (built === 0 || performance.now() - t0 < FRAME_BUDGET_MS)) {
      const q = this.queue.shift();
      this.queued.delete(q.key);
      if (this.cache.has(q.key)) continue;
      this.cache.set(q.key, { canvas: this.build(q.l, q.i, q.j), used: this.frame });
      built++;
    }
    // Una coda vecchia è fatta di tasselli che nessuno guarda più.
    if (this.queue.length > 64) {
      for (const q of this.queue.splice(64)) this.queued.delete(q.key);
    }
    if (this.cache.size > CACHE_MAX) {
      const old = [...this.cache.entries()].sort((a, b) => a[1].used - b[1].used);
      for (let n = 0; n < this.cache.size - CACHE_MAX; n++) this.cache.delete(old[n][0]);
    }
  }

  build(l, i, j) {
    const city = this.city;
    const s = LEVELS[l];
    const span = TILE / s;
    const x0 = i * span;
    const y0 = j * span;
    const x1 = x0 + span;
    const y1 = y0 + span;
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d');
    const px = 1 / s; // un pixel di carta, in unità di mondo
    const inside = (bx, by, bw, bh, pad = 0) => bx + bw > x0 - pad && bx < x1 + pad && by + bh > y0 - pad && by < y1 + pad;

    // Terra e biomi: un campo morbido, campionato largo e ingrandito con lo smussamento.
    this.field(g, 20, x0, y0, span, (wx, wy) => {
      const u = city.urbanAt ? city.urbanAt(wx, wy) : 1;
      if (u >= 0.26) return MAP_STYLE.land;
      const b = city.biomeAt ? city.biomeAt(wx, wy) : null;
      return b && BIOMI[b] ? shadeHex(BIOMI[b].map, -0.18) : MAP_STYLE.rural;
    });

    g.setTransform(s, 0, 0, s, -x0 * s, -y0 * s);

    // Isolati e i loro spazi aperti.
    for (const b of city.blocks) {
      if (!inside(b.x, b.y, b.w, b.h)) continue;
      g.fillStyle = MAP_STYLE[b.type] || MAP_STYLE.block;
      rrect(g, b.x, b.y, b.w, b.h, Math.min(10, b.w / 6, b.h / 6));
      g.fill();
      // Il marciapiede: un filo più chiaro sul bordo, che stacca l'isolato dalla strada.
      if (s >= 0.4 && b.type === 'urban') {
        g.strokeStyle = 'rgba(160,170,185,0.13)';
        g.lineWidth = Math.max(4, 2 * px);
        g.stroke();
      }
      for (const f of b.fields || []) {
        g.fillStyle = f.wet ? '#2c4430' : '#363d24';
        g.fillRect(f.x + px, f.y + px, f.w - 2 * px, f.h - 2 * px);
      }
      for (const d of b.decor || []) {
        const col = DECOR[d.kind];
        if (!col || !inside(d.x, d.y, d.w, d.h)) continue;
        g.fillStyle = col === 'own' ? shadeHex(d.col || '#4a5a3a', -0.42) : col;
        rrect(g, d.x, d.y, d.w, d.h, Math.min(6, d.w / 4, d.h / 4));
        g.fill();
      }
    }

    // Acqua sopra gli isolati: le banchine finiscono dove comincia il fiume.
    this.water(g, x0, y0, span);

    for (const p of city.piers || []) {
      if (!inside(p.x, p.y, p.w, p.h)) continue;
      g.fillStyle = '#454b53';
      g.fillRect(p.x, p.y, p.w, p.h);
    }
    for (const a of city.aprons || []) {
      if (!inside(a.x, a.y, a.w, a.h)) continue;
      g.fillStyle = '#353a42';
      g.fillRect(a.x, a.y, a.w, a.h);
    }
    for (const t of city.taxiways || []) {
      if (!inside(t.x, t.y, t.w, t.h)) continue;
      g.fillStyle = '#434951';
      g.fillRect(t.x, t.y, t.w, t.h);
    }

    // Strade in due passate: prima tutti i bordi, poi tutti i pieni, così gli
    // incroci restano puliti invece di avere il bordo di una strada sopra l'altra.
    const urban = city.urbanAt || (() => 1);
    const segs = [];
    const pad = 160;
    for (const ln of city.hLines) {
      if (ln.c < y0 - pad || ln.c > y1 + pad) continue;
      for (const [a, b] of ln.segments) if (b > x0 - pad && a < x1 + pad) segs.push({ ln, a, b, v: false });
    }
    for (const ln of city.vLines) {
      if (ln.c < x0 - pad || ln.c > x1 + pad) continue;
      for (const [a, b] of ln.segments) if (b > y0 - pad && a < y1 + pad) segs.push({ ln, a, b, v: true });
    }
    const curves = (city.curves || []).filter((k) => !k.box || inside(k.box.x0 ?? k.box.x, k.box.y0 ?? k.box.y, (k.box.x1 ?? k.box.x + k.box.w) - (k.box.x0 ?? k.box.x), (k.box.y1 ?? k.box.y + k.box.h) - (k.box.y0 ?? k.box.y), pad));
    const edge = Math.max(1.2, 1.6 * px);
    const segRect = (sg, grow) => {
      const { ln, a, b, v } = sg;
      const hw = ln.width / 2 + grow;
      if (v) g.fillRect(ln.c - hw, a - grow, hw * 2, b - a + grow * 2);
      else g.fillRect(a - grow, ln.c - hw, b - a + grow * 2, hw * 2);
    };
    const roadColor = (ln, mx, my) => {
      if (ln.expressway) return MAP_STYLE.express;
      if (urban(mx, my) < 0.26) return ln.arterial ? MAP_STYLE.arterial : MAP_STYLE.roadRural;
      return ln.arterial ? MAP_STYLE.arterial : MAP_STYLE.road;
    };
    const curvePath = (k) => {
      g.beginPath();
      k.pts.forEach((p, n) => (n ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.fillStyle = MAP_STYLE.casing;
    for (const sg of segs) segRect(sg, edge);
    g.strokeStyle = MAP_STYLE.casing;
    for (const k of curves) {
      g.lineWidth = k.width + edge * 2;
      curvePath(k);
      g.stroke();
    }
    for (const sg of segs) {
      const mid = (sg.a + sg.b) / 2;
      g.fillStyle = roadColor(sg.ln, sg.v ? sg.ln.c : mid, sg.v ? mid : sg.ln.c);
      segRect(sg, 0);
    }
    for (const k of curves) {
      g.strokeStyle = roadColor(k, k.pts[0].x, k.pts[0].y);
      g.lineWidth = k.width;
      curvePath(k);
      g.stroke();
    }
    // Mezzeria tratteggiata dei viali al dettaglio fitto: dice da che parte scorre
    // la città senza competere col giallo dell'itinerario.
    if (s >= 1) {
      g.strokeStyle = 'rgba(205,212,224,0.16)';
      g.lineWidth = 2 * px;
      g.setLineDash([14 * px, 12 * px]);
      for (const sg of segs) {
        if (!sg.ln.arterial || sg.ln.expressway) continue;
        g.beginPath();
        if (sg.v) { g.moveTo(sg.ln.c, sg.a); g.lineTo(sg.ln.c, sg.b); }
        else { g.moveTo(sg.a, sg.ln.c); g.lineTo(sg.b, sg.ln.c); }
        g.stroke();
      }
      g.setLineDash([]);
    }
    // Mezzeria delle superstrade al dettaglio fitto: è quello che le fa leggere
    // come superstrade e non come viali larghi.
    if (s >= 1) {
      g.strokeStyle = 'rgba(20,24,30,0.55)';
      g.lineWidth = 2 * px;
      for (const sg of segs) {
        if (!sg.ln.expressway) continue;
        g.beginPath();
        if (sg.v) { g.moveTo(sg.ln.c, sg.a); g.lineTo(sg.ln.c, sg.b); }
        else { g.moveTo(sg.a, sg.ln.c); g.lineTo(sg.b, sg.ln.c); }
        g.stroke();
      }
      for (const k of curves) {
        if (!k.expressway) continue;
        curvePath(k);
        g.stroke();
      }
    }

    for (const rw of city.runways || []) {
      if (!inside(rw.x, rw.y, rw.w, rw.h)) continue;
      g.fillStyle = '#59606a';
      g.fillRect(rw.x, rw.y, rw.w, rw.h);
      g.strokeStyle = 'rgba(240,244,250,0.6)';
      g.lineWidth = 2 * px;
      g.setLineDash([12 * px, 12 * px]);
      g.beginPath();
      if (rw.horiz) { g.moveTo(rw.x, rw.y + rw.h / 2); g.lineTo(rw.x + rw.w, rw.y + rw.h / 2); }
      else { g.moveTo(rw.x + rw.w / 2, rw.y); g.lineTo(rw.x + rw.w / 2, rw.y + rw.h); }
      g.stroke();
      g.setLineDash([]);
    }

    // Rilievo, sopra terra e strade e sotto gli edifici.
    this.relief(g, x0, y0, span);

    // Alberi: puntini verdi al dettaglio medio e fitto.
    if (s >= 0.4) {
      const c0 = Math.floor((x0 - 40) / this.treeCell), c1 = Math.floor((x1 + 40) / this.treeCell);
      const r0 = Math.floor((y0 - 40) / this.treeCell), r1 = Math.floor((y1 + 40) / this.treeCell);
      const tr = Math.max(s >= 1 ? 9 : 14, 2.2 * px);
      g.fillStyle = 'rgba(60,104,62,0.85)';
      for (let cj = r0; cj <= r1; cj++) {
        for (let ci = c0; ci <= c1; ci++) {
          for (const t of this.trees.get(`${ci}:${cj}`) || []) {
            if (t.x < x0 - tr || t.x > x1 + tr || t.y < y0 - tr || t.y > y1 + tr) continue;
            g.beginPath();
            g.arc(t.x, t.y, (t.r || tr) * (t.type === 'bush' ? 0.6 : 1), 0, 6.2832);
            g.fill();
          }
        }
      }
    }

    // Edifici: un'ombra corta dalla parte opposta al sole e il tetto, tinto appena
    // col colore vero del palazzo. Più alto è, più chiaro: lo skyline si legge.
    const sh = Math.max(px * 1.4, 1);
    for (const b of city.buildings) {
      if (b.isBelt || !inside(b.x, b.y, b.w, b.h, 60)) continue;
      const tall = Math.min(1, (b.h3d || 30) / 220);
      if (s >= 0.4) {
        const off = sh + tall * (s >= 1 ? 14 : 8);
        g.fillStyle = 'rgba(6,8,12,0.45)';
        g.fillRect(b.x - SUN.x * off, b.y - SUN.y * off, b.w, b.h);
      }
      g.fillStyle = mixHex(MAP_STYLE.building, b.color || b.roofColor || MAP_STYLE.building, 0.22, tall * 0.16);
      g.fillRect(b.x, b.y, b.w, b.h);
      if (s >= 1 && b.w > 6 * px && b.h > 6 * px) {
        g.strokeStyle = 'rgba(255,255,255,0.07)';
        g.lineWidth = 1.2 * px;
        g.strokeRect(b.x + px, b.y + px, b.w - 2 * px, b.h - 2 * px);
      }
    }
    return c;
  }

  /** Un campo di colori campionato su una griglia n×n e steso liscio sul tassello. */
  field(g, n, x0, y0, span, colorAt) {
    const src = document.createElement('canvas');
    src.width = n;
    src.height = n;
    const sg = src.getContext('2d');
    const st = span / n;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        sg.fillStyle = colorAt(x0 + (i + 0.5) * st, y0 + (j + 0.5) * st);
        sg.fillRect(i, j, 1, 1);
      }
    }
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const k = TILE / n;
    g.drawImage(src, 0, 0, n, n, -k / 2, -k / 2, TILE + k, TILE + k);
  }

  water(g, x0, y0, span) {
    const city = this.city;
    if (!city.isWater) return;
    const n = 48;
    const st = span / n;
    const wet = new Uint8Array((n + 2) * (n + 2));
    let any = false;
    for (let j = -1; j <= n; j++) {
      for (let i = -1; i <= n; i++) {
        if (!city.isWater(x0 + (i + 0.5) * st, y0 + (j + 0.5) * st)) continue;
        wet[(j + 1) * (n + 2) + (i + 1)] = 1;
        any = true;
      }
    }
    if (!any) return;
    const mask = (rgb) => {
      const img = new ImageData(n + 2, n + 2);
      const d = img.data;
      for (let q = 0; q < wet.length; q++) {
        if (!wet[q]) continue;
        d[q * 4] = rgb[0]; d[q * 4 + 1] = rgb[1]; d[q * 4 + 2] = rgb[2]; d[q * 4 + 3] = 255;
      }
      const c = document.createElement('canvas');
      c.width = n + 2;
      c.height = n + 2;
      c.getContext('2d').putImageData(img, 0, 0);
      return c;
    };
    const k = TILE / n;
    const at = -k * 1.5;
    const sz = (n + 2) * k;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // La riva è la stessa maschera più chiara spostata di un soffio nei quattro
    // versi: sotto l'acqua resta un filo di bordo, come sulle carte.
    const shore = mask(parseHex(MAP_STYLE.shore));
    for (const [ox, oy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) g.drawImage(shore, at + ox, at + oy, sz, sz);
    g.drawImage(mask(parseHex(MAP_STYLE.water)), at, at, sz, sz);
    g.restore();
  }

  relief(g, x0, y0, span) {
    const el = this.city.elevationAt;
    if (!el) return;
    const n = 26;
    const st = span / (n - 1);
    const z = new Float32Array((n + 2) * (n + 2));
    for (let j = -1; j <= n; j++) {
      for (let i = -1; i <= n; i++) z[(j + 1) * (n + 2) + (i + 1)] = el(x0 + i * st, y0 + j * st);
    }
    const img = new ImageData(n, n);
    const d = img.data;
    let flat = true;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const at = (a, b) => z[(b + 1) * (n + 2) + (a + 1)];
        const dzdx = (at(i + 1, j) - at(i - 1, j)) / (2 * st);
        const dzdy = (at(i, j + 1) - at(i, j - 1)) / (2 * st);
        let lit = (dzdx * SUN.x + dzdy * SUN.y) / 0.07;
        if (lit > 1) lit = 1; else if (lit < -1) lit = -1;
        if (Math.abs(lit) > 0.02) flat = false;
        // Ombra e luce come veli separati: il soft-light su una carta scura
        // schiariva tutto, strade comprese, e la città sembrava nella nebbia.
        const o = (j * n + i) * 4;
        const v = lit > 0 ? 255 : 0;
        d[o] = d[o + 1] = d[o + 2] = v;
        d[o + 3] = lit > 0 ? lit * 9 : -lit * 60;
      }
    }
    if (flat) return;
    const src = document.createElement('canvas');
    src.width = n;
    src.height = n;
    src.getContext('2d').putImageData(img, 0, 0);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true;
    const k = TILE / (n - 1);
    g.drawImage(src, -k / 2, -k / 2, n * k, n * k);
    g.restore();
  }
}

// Colori degli spazi aperti dentro gli isolati; 'own' usa il colore dell'arredo, scurito.
const DECOR = {
  grass: '#253f2a', paddy: '#2c4430', pond: MAP_STYLE.water, plaza: '#2c3139',
  court: '#2b3a40', sandpit: '#3a3628', dirt: '#33302a', plots: '#2f3a24', path: '#2e333a',
};

function rrect(g, x, y, w, h, r) {
  if (g.roundRect && r > 0) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    return;
  }
  g.beginPath();
  g.rect(x, y, w, h);
}

function parseHex(hex) {
  const h = String(hex).replace('#', '');
  if (h.length !== 6) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function shadeHex(hex, k) {
  const c = parseHex(hex);
  if (!c) return hex;
  const f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(c[0])},${f(c[1])},${f(c[2])})`;
}

function mixHex(a, b, t, lift = 0) {
  const ca = parseHex(a);
  const cb = parseHex(b) || ca;
  const f = (n) => {
    const v = ca[n] + (cb[n] - ca[n]) * t;
    return Math.round(v + (255 - v) * lift);
  };
  return `rgb(${f(0)},${f(1)},${f(2)})`;
}
