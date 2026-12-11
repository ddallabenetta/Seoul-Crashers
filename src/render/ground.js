// Terreno (asfalto, marciapiedi, segnaletica, fiume) pre-renderizzato in tile da 512px
// e messo in cache LRU: la mappa è troppo grande per essere ridisegnata ogni frame.
import { noiseCanvas } from './sprites.js';
import { SUN } from './camera.js';
import { DISTRICT_BY_ID, districtAtNorm } from '../world/districts.js';
import { drawBlockDecor } from './blockdecor.js';
import { detail, textureFor } from './assets.js';
import { splitAround } from '../world/overpass.js';

export const TILE = 512;
const MAX_TILES = 96;
// Hillshade: griglia di campioni per tile (33 punti = un campione ogni 16 px) e
// pendenza che satura l'ombreggiatura.
const RELIEF_N = 33;
const RELIEF_SLOPE = 0.042;
// §5.48: quanto pesa la pendenza nell'ombreggiatura, e quanto la quota assoluta
// schiarisce le alture (e scurisce i fondovalle): è la «fascia di quota» che fa
// leggere una collina anche dove il versante è dolce.
const RELIEF_GAIN = 58;
const RELIEF_HEIGHT = 18;
// Dislivello fra il centro di un isolato e la strada oltre il quale compare un muro
// di contenimento (옹벽), e il suo spessore massimo.
const TERRACE_MIN = 9;
const TERRACE_MAX_W = 12;
const SIDEWALK_PX = 20; // come `citygen.SIDEWALK`
// Sfumatura del terreno dal bordo di una città alla campagna (px) e campioni per
// tile del campo che la disegna (17 = uno ogni 32 px).
const GROUND_BLEND = 80;
// Quanto lontano dal bordo di una città le macchie di campagna si diradano (px).
const COUNTRY_FADE = 360;
const RELIEF_EDGE = 800;
const RELIEF_EDGE_MIN = 0.1;
const GROUND_N = 17;
const GROUND_RIM = 260;
// Dove comincia il degradé del mare occidentale (px, fuori dal bordo ovest).
const SEA_X0 = -900;
// Raccordo del Han con il mare oltre il bordo est di Seoul (px).
const BLEND_FOCE = 260;

function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clampWorld(value, max) {
  return Math.max(8, Math.min(max - 8, value));
}

const ROAD_WORDS = ['버스', '천천히', '어린이보호'];

// Colore esadecimale -> terzina, con cache: la tinta di fondo di un tile ne
// chiede quattro, e i tile si rifanno a ogni invalidazione della cache.
const RGB_CACHE = new Map();
function rgbOf(hex) {
  let v = RGB_CACHE.get(hex);
  if (v) return v;
  const h = hex.replace('#', '');
  v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  RGB_CACHE.set(hex, v);
  return v;
}

// --- strade curve (§5.49) ---------------------------------------------------------
function curveBox(c) {
  if (c.box) return c.box;
  const pad = c.width / 2 + 4;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of c.pts) {
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
  }
  return (c.box = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad });
}

/** I pezzi dipinti a terra: senza il tratto dei cavalcavia, che è un volume della scena (§5.53). */
function curvePieces(c) {
  return c.pieces || (c.pieces = c.gaps ? splitAround(c.pts, c.gaps) : [c.pts]);
}

function tracePts(g, pts) {
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
}

/** La spezzata spostata di `off` px a destra del senso di percorrenza. */
function offsetPts(pts, off) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    out.push({ x: pts[i].x - dy / l * off, y: pts[i].y + dx / l * off });
  }
  return out;
}

/** La spezzata senza i primi `from` e gli ultimi `to` px. */
function trimPts(pts, from, to) {
  const cut = (p, d) => {
    const out = [];
    let left = d;
    for (let i = 0; i < p.length - 1; i++) {
      const l = Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y);
      if (out.length === 0 && left >= l) { left -= l; continue; }
      if (out.length === 0) {
        const t = left / l;
        out.push({ x: p[i].x + (p[i + 1].x - p[i].x) * t, y: p[i].y + (p[i + 1].y - p[i].y) * t });
      }
      out.push(p[i + 1]);
    }
    return out.length > 1 ? out : p.slice();
  };
  return cut(cut(pts, from).reverse(), to).reverse();
}

export class GroundRenderer {
  constructor(city) {
    this.city = city;
    this.tiles = new Map();
    this.order = [];
  }

  draw(ctx, cam) {
    const b = cam.bounds(160);
    const x0 = Math.floor(b.x / TILE);
    const y0 = Math.floor(b.y / TILE);
    const x1 = Math.floor((b.x + b.w) / TILE);
    const y1 = Math.floor((b.y + b.h) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = this.getTile(tx, ty);
        if (t) ctx.drawImage(t, tx * TILE, ty * TILE, TILE, TILE);
      }
    }
  }

  getTile(tx, ty) {
    const key = `${tx},${ty}`;
    let t = this.tiles.get(key);
    if (t) return t;
    // Oltre il limite del mondo si continua a disegnare (mare aperto o bosco scuro)
    // fin dove arriva la vista: prima la mappa smetteva un tile dopo il bordo e
    // la camera mostrava un rettangolo nero. Il tetto serve solo a non
    // riempire la cache se qualcuno sposta la camera in capo al mondo.
    const MARGINE = 8 * TILE;
    if (tx * TILE > this.city.w + MARGINE || ty * TILE > this.city.h + MARGINE) return null;
    if ((tx + 1) * TILE < -MARGINE || (ty + 1) * TILE < -MARGINE) return null;
    t = this.renderTile(tx, ty);
    this.tiles.set(key, t);
    this.order.push(key);
    if (this.order.length > MAX_TILES) {
      const old = this.order.shift();
      this.tiles.delete(old);
    }
    return t;
  }

  /**
   * Butta i tile che toccano un rettangolo. Serve a chi cambia qualcosa di
   * **dipinto per terra**: oggi il tag di un cortile che passa di mano (§5.31).
   * Senza, il colore di prima resta finché la cache non gira da sola — cioè
   * finché non si attraversa mezza città e i 96 tile non si esauriscono.
   */
  invalidateRect(r) {
    const x0 = Math.floor(r.x / TILE);
    const y0 = Math.floor(r.y / TILE);
    const x1 = Math.floor((r.x + r.w) / TILE);
    const y1 = Math.floor((r.y + r.h) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const key = `${tx},${ty}`;
        if (!this.tiles.delete(key)) continue;
        const i = this.order.indexOf(key);
        if (i >= 0) this.order.splice(i, 1);
      }
    }
  }

  districtAt(x, y) {
    const city = this.city;
    return city.districtAt ? city.districtAt(x, y) : districtAtNorm(x / city.w, y / city.h);
  }

  /**
   * La tinta di fondo di un tile. Finché il mondo era una città sola bastava un
   * riempimento piatto col colore del distretto centrale: due tile confinanti si
   * distinguevano appena. Con la campagna attaccata al bordo di Seoul quel salto
   * diventa una riga dritta lunga tutta la mappa, e si legge come un errore.
   * I quattro angoli si campionano e si interpolano con un'immagine 2×2 tirata
   * in scala: il filtro bilineare del canvas fa il degradé, e i tile vicini
   * combaciano perché condividono gli stessi punti di campionamento.
   */
  drawGroundBase(g, ox, oy, center) {
    const areas = this.city.areas || [];
    if (areas.length) {
      // Un tile che esce da una città (o ne sta vicino) non si interpola su quattro
      // angoli: il degradé dal fondo scuro di Gangnam o dei docks al verde della
      // campagna era largo quanto il tile e si fermava su una riga dritta.
      let dMin = Infinity;
      let dentro = false;
      for (const a of areas) {
        if (ox >= a.x0 + GROUND_RIM && ox + TILE <= a.x1 - GROUND_RIM
          && oy >= a.y0 + GROUND_RIM && oy + TILE <= a.y1 - GROUND_RIM) dentro = true;
        const dx = Math.max(a.x0 - (ox + TILE), 0, ox - a.x1);
        const dy = Math.max(a.y0 - (oy + TILE), 0, oy - a.y1);
        dMin = Math.min(dMin, Math.hypot(dx, dy));
      }
      if (!dentro && dMin < GROUND_BLEND) { this.drawGroundField(g, ox, oy); return; }
      // In aperta campagna la tinta è quella dei biomi (§5.52), campionata come
      // il campo qui sotto: risaie, pinete e piane di marea sfumano l'una nell'altra.
      if (!dentro && this.city.groundAt) { this.drawBiomeField(g, ox, oy); return; }
    }
    const corners = [
      this.districtAt(ox, oy), this.districtAt(ox + TILE, oy),
      this.districtAt(ox, oy + TILE), this.districtAt(ox + TILE, oy + TILE),
    ];
    if (corners.every((c) => c.ground === center.ground)) {
      g.fillStyle = center.ground;
      g.fillRect(ox, oy, TILE, TILE);
      return;
    }
    const img = new ImageData(2, 2);
    for (let i = 0; i < 4; i++) {
      const [r, gr, b] = rgbOf(corners[i].ground);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = gr;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    const src = document.createElement('canvas');
    src.width = 2;
    src.height = 2;
    src.getContext('2d').putImageData(img, 0, 0);
    g.save();
    g.beginPath();
    g.rect(ox, oy, TILE, TILE);
    g.clip();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, ox - TILE / 2, oy - TILE / 2, TILE * 2, TILE * 2);
    g.restore();
  }

  /**
   * Il terreno attorno a una città come **campo continuo** della distanza dal suo
   * bordo: il colore del distretto che confina sfuma nel verde della campagna su
   * `GROUND_BLEND` pixel. I campioni stanno sui bordi del tile (si offsetta
   * l'immagine di mezzo passo, come `drawRelief`), quindi due tile vicini
   * combaciano e non resta nessuna banda verticale fra l'uno e l'altro.
   */
  drawGroundField(g, ox, oy) {
    const city = this.city;
    const areas = city.areas;
    const n = GROUND_N;
    const step = TILE / (n - 1);
    const img = new ImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = ox + i * step;
        const y = oy + j * step;
        let best = null;
        let bd = Infinity;
        for (const a of areas) {
          const dx = Math.max(a.x0 - x, 0, x - a.x1);
          const dy = Math.max(a.y0 - y, 0, y - a.y1);
          const d = Math.hypot(dx, dy);
          // Dentro il rettangolo la distanza è negativa: quanto manca al bordo.
          const sd = d > 0 ? d : -Math.min(x - a.x0, a.x1 - x, y - a.y0, a.y1 - y);
          if (sd < bd) { bd = sd; best = a; }
        }
        // `areaAt` è aperto a destra: si legge il distretto sul punto *dentro* il
        // rettangolo più vicino, o un campione sul bordo (x1) sarebbe già campagna
        // e dipingerebbe una riga verde larga un passo.
        const cx = Math.min(Math.max(x, best.x0), best.x1 - 1);
        const cy = Math.min(Math.max(y, best.y0), best.y1 - 1);
        const edge = rgbOf(this.districtAt(cx, cy).ground);
        let fx = x;
        let fy = y;
        if (bd < 0) {
          // Dentro: la campagna "di riferimento" è quella appena oltre il lato più vicino.
          const m = Math.min(x - best.x0, best.x1 - x, y - best.y0, best.y1 - y);
          if (m === x - best.x0) fx = best.x0 - 30;
          else if (m === best.x1 - x) fx = best.x1 + 30;
          else if (m === y - best.y0) fy = best.y0 - 30;
          else fy = best.y1 + 30;
        }
        const far = city.groundAt && !city.areaAt(fx, fy) ? city.groundAt(fx, fy) : rgbOf(this.districtAt(fx, fy).ground);
        // La rampa comincia `GROUND_RIM` px *dentro* il bordo e arriva a prato pieno 70 px prima del confine, sotto la siepe, dove finiscono gli
        // isolati e resta terra nuda: il fondo scuro di Gangnam non deve arrivare
        // intatto fino al confine per poi sfumare in mezzo alla campagna.
        const u = Math.min(1, Math.max(0, (bd + GROUND_RIM) / (GROUND_RIM - 130)));
        const t = u * u * (3 - 2 * u);
        const rgb = [edge[0] + (far[0] - edge[0]) * t, edge[1] + (far[1] - edge[1]) * t, edge[2] + (far[2] - edge[2]) * t];
        const o = (j * n + i) * 4;
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
    }
    const src = document.createElement('canvas');
    src.width = n;
    src.height = n;
    src.getContext('2d').putImageData(img, 0, 0);
    g.save();
    g.beginPath();
    g.rect(ox, oy, TILE, TILE);
    g.clip();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, ox - step / 2, oy - step / 2, n * step, n * step);
    g.restore();
  }

  /** La tinta dei biomi su un tile di campagna, con lo stesso passo di `drawGroundField`. */
  drawBiomeField(g, ox, oy) {
    const n = GROUND_N;
    const step = TILE / (n - 1);
    const img = new ImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const rgb = this.city.groundAt(ox + i * step, oy + j * step);
        const o = (j * n + i) * 4;
        img.data[o] = rgb[0]; img.data[o + 1] = rgb[1]; img.data[o + 2] = rgb[2]; img.data[o + 3] = 255;
      }
    }
    const src = document.createElement('canvas');
    src.width = n;
    src.height = n;
    src.getContext('2d').putImageData(img, 0, 0);
    g.save();
    g.beginPath();
    g.rect(ox, oy, TILE, TILE);
    g.clip();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, ox - step / 2, oy - step / 2, n * step, n * step);
    g.restore();
  }

  /**
   * Boschi, macchie e appezzamenti fra una città e l'altra. La prova si fa
   * **cella per cella**, non una volta per tile: decidere sul centro del tile
   * faceva cominciare la campagna su una riga dritta lunga 512 px, e a quel
   * punto il confine fra Seoul e i campi si leggeva come un errore di disegno.
   * Vicino al bordo di una città la macchia si dirada invece di tagliarsi netta.
   */
  drawCountryside(g, ox, oy) {
    const city = this.city;
    const cell = 128;
    const FADE = COUNTRY_FADE;
    const edgeDistance = (x, y) => {
      let best = Infinity;
      for (const a of city.areas || []) {
        const dx = Math.max(a.x0 - x, 0, x - a.x1);
        const dy = Math.max(a.y0 - y, 0, y - a.y1);
        const d = Math.hypot(dx, dy);
        if (d < best) best = d;
      }
      return best;
    };
    for (let y = oy; y < oy + TILE; y += cell) {
      for (let x = ox; x < ox + TILE; x += cell) {
        const rv = hash2(x, y);
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        if (city.areaAt(cx, cy) || city.isWater(cx, cy)) continue;
        if (city.paesi && city.paesi.some((q) => cx > q.core.x0 && cx < q.core.x1 && cy > q.core.y0 && cy < q.core.y1)) continue;
        const near = edgeDistance(cx, cy);
        if (near < FADE && hash2(x + 7, y + 3) > near / FADE) continue;
        // Il bioma si legge in un punto spostato a caso dentro la cella: i confini fra
        // due biomi diventano frastagliati invece di seguire la griglia da 128.
        const biome = city.biomeAt ? city.biomeAt(cx + (hash2(x + 21, y) - 0.5) * 200, cy + (hash2(x, y + 21) - 0.5) * 200) : null;
        if (biome && biome !== 'campi') { paintBiome(g, biome, x, y, cell, rv); continue; }
        if (rv >= 0.34 && rv < 0.5 && biome) { paintGreenhouses(g, x, y, cell, rv); continue; }
        if (rv < 0.34) {
          // Appezzamento: il segno con cui la campagna coreana si riconosce
          // dall'alto, anche senza una strada che ci porti.
          const w = cell * (0.5 + hash2(x, y + 1) * 0.42);
          const h = cell * (0.42 + hash2(x + 1, y) * 0.46);
          // Posizione sfalsata dentro la cella: a passo fisso i campi disegnavano
          // una scacchiera, che sul bordo nord del mondo si leggeva come un pattern.
          const fx = x + 4 + hash2(x + 3, y + 11) * Math.max(0, cell - w - 8);
          const fy = y + 4 + hash2(x + 9, y + 5) * Math.max(0, cell - h - 8);
          g.fillStyle = rv < 0.16 ? 'rgba(58,79,44,0.55)' : 'rgba(74,78,40,0.45)';
          g.fillRect(fx, fy, w, h);
          g.strokeStyle = 'rgba(30,38,24,0.35)';
          g.lineWidth = 2;
          g.strokeRect(fx, fy, w, h);
        } else if (rv < 0.86) {
          const n = 2 + ((rv * 100) | 0) % 3;
          for (let i = 0; i < n; i++) {
            const px = x + hash2(x + i * 13, y) * cell;
            const py = y + hash2(x, y + i * 17) * cell;
            const rr = 18 + hash2(px, py) * 30;
            g.fillStyle = `rgba(40,${62 + (hash2(i, px) * 26) | 0},38,0.42)`;
            g.beginPath();
            g.ellipse(px, py, rr, rr * 0.72, hash2(py, px) * 6.28, 0, 6.2832);
            g.fill();
          }
        }
      }
    }
  }

  renderTile(tx, ty) {
    const city = this.city;
    const c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d');
    const ox = tx * TILE;
    const oy = ty * TILE;
    const view = { x: ox, y: oy, w: TILE, h: TILE };

    g.save();
    g.translate(-ox, -oy);

    // --- Base: terra del distretto -------------------------------------------
    const d = this.districtAt(ox + TILE / 2, oy + TILE / 2);
    this.drawGroundBase(g, ox, oy, d);

    // --- Campagna: quello che c'è fra una città e l'altra ---------------------
    // Fuori dai tre rettangoli non esistono isolati, quindi non c'è niente che
    // disegni il terreno: resterebbe una tinta piatta da orizzonte a orizzonte.
    // Boschi e appezzamenti sono dipinti qui, come le strisce pedonali — non
    // fermano niente e non entrano nell'ordinamento radiale.
    if (city.areaAt) this.drawCountryside(g, ox, oy);
    // Erba della campagna (rework R4): fuori dai rettangoli delle città, ritagliata
    // sul loro bordo e non sul tile, o al confine resterebbe una cucitura dritta.
    if (textureFor('erba')) {
      const fuori = new Path2D();
      fuori.rect(ox, oy, TILE, TILE);
      for (const a of city.areas || []) fuori.rect(a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0);
      g.save();
      g.clip(fuori, 'evenodd');
      detail(g, 'erba', ox, oy, TILE, TILE, 0.55);
      g.restore();
    }

    // --- Acqua ----------------------------------------------------------------
    // La maschera `isWater` è l'autorità su tutta l'acqua del mondo (Han, mare
    // occidentale, baia di Busan, canale di Jeju). Il disegno editoriale del Han
    // e della costa di Seoul resta, ma **sopra** e ritagliato sul suo rettangolo:
    // fuori da lì quelle coordinate non vogliono dire più niente.
    const seoulArea = city.seoulArea;
    const inSeoul = !!seoulArea && ox < seoulArea.x1 && ox + TILE > seoulArea.x0
      && oy < seoulArea.y1 && oy + TILE > seoulArea.y0;
    if (city.isWater) this.drawRegionalWater(g, ox, oy);
    if (inSeoul) {
      g.save();
      g.beginPath();
      g.rect(seoulArea.x0, seoulArea.y0, seoulArea.x1 - seoulArea.x0, seoulArea.y1 - seoulArea.y0);
      g.clip();
    }
    const r = city.river;
    if (inSeoul && oy < r.y1 && oy + TILE > r.y0) {
      const grad = g.createLinearGradient(0, r.y0, 0, r.y1);
      grad.addColorStop(0, '#1b3a4a');
      grad.addColorStop(0.35, '#16303f');
      grad.addColorStop(0.7, '#122b3a');
      grad.addColorStop(1, '#1b3a4a');
      g.fillStyle = grad;
      g.fillRect(ox, r.y0, TILE, r.y1 - r.y0);
      detail(g, 'acqua', ox, r.y0, TILE, r.y1 - r.y0, 0.7);
      // Riflessi statici
      for (let i = 0; i < 30; i++) {
        const yy = r.y0 + hash2(tx * 31 + i, ty * 17) * (r.y1 - r.y0);
        const xx = ox + hash2(i, tx * 7 + ty) * TILE;
        const w = 20 + hash2(i * 3, ty) * 90;
        g.fillStyle = `rgba(150,200,225,${0.03 + hash2(i, i) * 0.05})`;
        g.fillRect(xx, yy, w, 2);
      }
      // Lungofiume: prato, pista ciclabile e banchina in cemento su entrambe le rive.
      const bank = (yTop, flip) => {
        const dir = flip ? -1 : 1;
        // Prato
        const gg = g.createLinearGradient(0, yTop, 0, yTop + dir * 62);
        gg.addColorStop(0, '#46583a');
        gg.addColorStop(1, '#36462e');
        g.fillStyle = gg;
        g.fillRect(ox, flip ? yTop : yTop - 62, TILE, 62);
        detail(g, 'erba', ox, flip ? yTop : yTop - 62, TILE, 62);
        // Macchie d'erba
        for (let i = 0; i < 8; i++) {
          const rv = hash2(tx * 13 + i, (yTop | 0) + i * 7);
          g.fillStyle = `rgba(90,${120 + rv * 40 | 0},70,0.22)`;
          g.beginPath();
          g.ellipse(ox + rv * TILE, yTop - dir * (10 + rv * 44), 26 + rv * 40, 9 + rv * 12, 0, 0, 6.2832);
          g.fill();
        }
        // Pista ciclabile
        g.fillStyle = 'rgba(165,70,58,0.6)';
        g.fillRect(ox, yTop - dir * 40, TILE, 9);
        g.strokeStyle = 'rgba(240,240,235,0.25)';
        g.lineWidth = 1;
        g.setLineDash([10, 12]);
        g.beginPath();
        g.moveTo(ox, yTop - dir * 35.5);
        g.lineTo(ox + TILE, yTop - dir * 35.5);
        g.stroke();
        g.setLineDash([]);
        // Banchina
        g.fillStyle = '#4b5057';
        g.fillRect(ox, flip ? yTop : yTop - 18, TILE, 18);
        g.fillStyle = 'rgba(255,255,255,0.07)';
        g.fillRect(ox, flip ? yTop : yTop - 18, TILE, 2);
        // Gradini verso l'acqua
        g.fillStyle = 'rgba(0,0,0,0.18)';
        for (let x = ox; x < ox + TILE; x += 150) {
          g.fillRect(x + 20, flip ? yTop + 4 : yTop - 22, 60, 3);
        }
      };
      bank(r.y0, false);
      bank(r.y1, true);
      // §5.48: l'impalcato sta sopra l'acqua. Ombra a valle del sole e testate dei piloni
      // che sporgono dai lati: la carreggiata, dipinta dopo, copre il resto del pilone.
      for (const b of r.bridges) {
        const x0 = b.x - b.w / 2;
        if (x0 > ox + TILE + 60 || x0 + b.w < ox - 60) continue;
        const sx = x0 + b.w;
        const sg = g.createLinearGradient(sx, 0, sx + 46, 0);
        sg.addColorStop(0, 'rgba(0,4,8,0.75)');
        sg.addColorStop(1, 'rgba(0,4,8,0)');
        g.fillStyle = sg;
        g.fillRect(sx, r.y0, 46, r.y1 - r.y0);
        for (let y = r.y0 + 70; y < r.y1 - 50; y += 120) {
          // pilone: la testata in cemento sporge dai due lati, l'ombra lo stacca dall'acqua
          g.fillStyle = 'rgba(0,4,8,0.5)';
          g.fillRect(x0 - 20, y + 6, b.w + 46, 16);
          g.fillStyle = '#8a9199';
          g.fillRect(x0 - 22, y, b.w + 44, 16);
          g.fillStyle = 'rgba(230,235,240,0.45)';
          g.fillRect(x0 - 22, y, b.w + 44, 2);
        }
      }
    }

    // --- Mare (서해), piana di marea e banchina --------------------------------
    if (inSeoul && city.waterX > 0 && ox < city.quayX + TILE) this.drawSea(g, ox, oy);
    if (inSeoul) g.restore();

    // --- Asfalto --------------------------------------------------------------
    const noise = g.createPattern(noiseCanvas(), 'repeat');
    const drawRoadRect = (x, y, w, h) => {
      g.fillStyle = '#34373d';
      g.fillRect(x, y, w, h);
      if (detail(g, 'asfalto', x, y, w, h)) return;
      if (noise) {
        g.fillStyle = noise;
        g.fillRect(x, y, w, h);
      }
    };

    for (const l of city.vLines) {
      const x = l.c - l.width / 2;
      if (x > ox + TILE || x + l.width < ox) continue;
      for (const [a, b] of l.segments) {
        if (b < oy || a > oy + TILE) continue;
        drawRoadRect(x, a, l.width, b - a);
      }
    }
    for (const l of city.hLines) {
      const y = l.c - l.width / 2;
      if (y > oy + TILE || y + l.width < oy) continue;
      for (const [a, b] of l.segments) {
        if (b < ox || a > ox + TILE) continue;
        drawRoadRect(a, y, b - a, l.width);
      }
    }

    // Strade curve (§5.49): la stessa pittura, stesa lungo una spezzata.
    for (const c of city.curves || []) {
      const bb = curveBox(c);
      if (bb.x0 > ox + TILE || bb.x1 < ox || bb.y0 > oy + TILE || bb.y1 < oy) continue;
      g.save();
      g.lineJoin = 'round';
      g.lineWidth = c.width;
      const tex = textureFor('asfalto');
      for (const pc of curvePieces(c)) {
        tracePts(g, pc);
        g.strokeStyle = '#34373d';
        g.stroke();
        if (tex) {
          g.globalCompositeOperation = 'overlay';
          g.strokeStyle = g.createPattern(tex, 'repeat');
          g.stroke();
          g.globalCompositeOperation = 'source-over';
        } else if (noise) {
          g.strokeStyle = noise;
          g.stroke();
        }
      }
      g.restore();
    }

    // --- Accessi pedonali al lungofiume --------------------------------------
    // Le vie che finivano sull'argine senza ponte: non guidabili, quindi niente
    // asfalto e niente strisce, ma una piazzetta lastricata che porta all'acqua.
    for (const a of city.accessiFiume || []) this.drawAccessoFiume(g, view, a);

    // --- Segnaletica tra incroci ---------------------------------------------
    this.drawMarkings(g, view);

    // --- Isolati: marciapiedi, cortili, parchi -------------------------------
    const blocks = city.blockGrid.queryRect(ox - 40, oy - 40, TILE + 80, TILE + 80);
    for (const b of blocks) {
      this.drawBlock(g, b, tx, ty);
      if (b.decor) drawBlockDecor(g, b); // §5.39: pittura piatta di parchi, campi, moli
    }

    // --- Strisce pedonali ----------------------------------------------------
    for (const cw of city.crosswalks) {
      if (cw.x + cw.w / 2 < ox || cw.x - cw.w / 2 > ox + TILE) continue;
      if (cw.y + cw.h / 2 < oy || cw.y - cw.h / 2 > oy + TILE) continue;
      g.fillStyle = 'rgba(235,238,242,0.72)';
      if (cw.horiz) {
        const n = Math.max(2, Math.floor(cw.w / 13));
        for (let i = 0; i < n; i++) {
          g.fillRect(cw.x - cw.w / 2 + i * (cw.w / n) + 2, cw.y - cw.h / 2, cw.w / n - 4, cw.h);
        }
      } else {
        const n = Math.max(2, Math.floor(cw.h / 13));
        for (let i = 0; i < n; i++) {
          g.fillRect(cw.x - cw.w / 2, cw.y - cw.h / 2 + i * (cw.h / n) + 2, cw.w, cw.h / n - 4);
        }
      }
    }

    // --- Aeroporto e territori delle bande -----------------------------------
    // Piste e piazzali stanno *sopra* l'isolato (che qui è solo il prato) e sotto
    // tutto il resto: sono superfici dipinte, come le strisce pedonali.
    this.drawAirfield(g, view);
    for (const t of this.city.turfs || []) {
      if (t.x > ox + TILE || t.x + t.w < ox || t.y > oy + TILE || t.y + t.h < oy) continue;
      this.drawTurf(g, t);
    }

    // Le teste dei vicoli ciechi stanno sopra gli isolati: quando la via muore in
    // un parco o in un campo l'apron e la barriera devono vedersi lo stesso.
    for (const t of city.testate || []) this.drawTestata(g, view, t, drawRoadRect);
    this.drawSiepi(g, view);

    // Il limite giocabile è una fascia leggibile (scogliera, bosco o barriera),
    // non il punto in cui le tile semplicemente finiscono.
    this.drawWorldBoundary(g, view);

    // --- Rilievo: ombreggiatura in base alla pendenza ------------------------
    g.restore();
    this.drawRelief(g, ox, oy);
    return c;
  }

  /**
   * Siepe e filare d'alberi lungo il bordo di una città verso la campagna. Dove
   * finiscono gli isolati restava un piazzale di terra nuda grigio scuro che si
   * leggeva come asfalto: la siepe dice «qui finisce la città, di là c'è prato».
   * Dipinta al suolo (non sono prop), saltando strade, isolati e acqua. Il giro è
   * fisso sul bordo del rettangolo, quindi due tile vicini combaciano.
   */
  drawSiepi(g, view) {
    const city = this.city;
    const STEP = 34;
    const lati = [...(city.siepi || [])];
    for (const a of city.areas || []) {
      // Busan e Jeju non hanno la siepe sul rettangolo ma sul confine reale (`korea.siepi`).
      if (a.id !== 'seoul') continue;
      if (a.x1 < city.w - 200) lati.push({ a, v: true, c: a.x1 - 22, from: a.y0, to: a.y1 });
      if (a.y1 < city.h - 200) lati.push({ a, v: false, c: a.y1 - 22, from: a.x0, to: a.x1 });
      if (a.x0 > 200) lati.push({ a, v: true, c: a.x0 + 22, from: a.y0, to: a.y1 });
      if (a.y0 > 200) lati.push({ a, v: false, c: a.y0 + 22, from: a.x0, to: a.x1 });
    }
    for (const l of lati) {
      const lo = l.v ? view.y : view.x;
      const hi = l.v ? view.y + view.h : view.x + view.w;
      const across = l.v ? view.x : view.y;
      const acrossSize = l.v ? view.w : view.h;
      if (l.c < across - 40 || l.c > across + acrossSize + 40) continue;
      const start = Math.max(l.from + STEP, Math.floor((lo - 40) / STEP) * STEP);
      for (let p = start; p < Math.min(l.to - STEP, hi + 40); p += STEP) {
        const h1 = hash2(p | 0, l.c | 0);
        const h2 = hash2((p | 0) + 5, (l.c | 0) + 9);
        const q = p + (h1 - 0.5) * 12;
        const c = l.c + (h2 - 0.5) * 14;
        const x = l.v ? c : q;
        const y = l.v ? q : c;
        if (city.isWater(x, y) || city.isOnRoad(x, y)) continue;
        // Una chioma di 20 px accanto a una provinciale che esce dalla città ci sporge sopra.
        if (city.isOnRoad(x + 22, y) || city.isOnRoad(x - 22, y) || city.isOnRoad(x, y + 22) || city.isOnRoad(x, y - 22)) continue;
        // `queryRect` restituisce i candidati della cella, non solo chi si sovrappone.
        if (!l.borda && city.blockGrid.queryRect(x - 14, y - 14, 28, 28).some((b) =>
          x + 14 > b.x && x - 14 < b.x + b.w && y + 14 > b.y && y - 14 < b.y + b.h)) continue;
        if (h1 < 0.12) continue;
        const r = 14 + h2 * 9;
        g.fillStyle = 'rgba(0,0,0,0.22)';
        g.beginPath(); g.arc(x + 4, y + 5, r, 0, 6.2832); g.fill();
        g.fillStyle = h1 > 0.6 ? '#3a6a30' : '#2f5a2a';
        g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
        g.fillStyle = 'rgba(150,200,110,0.30)';
        g.beginPath(); g.arc(x - r * 0.3, y - r * 0.3, r * 0.5, 0, 6.2832); g.fill();
      }
    }
  }

  /**
   * Testa di un vicolo cieco: l'asfalto finisce contro una barriera new-jersey
   * preceduta da una fascia a chevron giallo-neri, come una strada chiusa vera.
   * `t.end` è dove l'asfalto smette; se il segmento non ci arriva (Busan e Jeju
   * si fermavano sul nodo) si dipinge anche un tratto d'apron fino a lì.
   * Per toglierla — una via prolungata in provinciale — basta toglierla da
   * `city.testate` (`rimuoviTestata`) e invalidare i tile.
   */
  drawTestata(g, view, t, paintRoad) {
    const vert = t.axis === 'v';
    const e = t.end;
    const sgn = t.sgn;
    const half = t.w / 2;
    // Rettangolo in coordinate (lungo, attraverso) -> mondo.
    const R = (u0, u1, c0, c1) => {
      const a = Math.min(u0, u1);
      const b = Math.max(u0, u1);
      return vert ? [t.x + c0, a, c1 - c0, b - a] : [a, t.y + c0, b - a, c1 - c0];
    };
    const p0 = vert ? t.y : t.x;
    const lo = Math.min(p0, e) - 4;
    const hi = Math.max(p0, e) + 4;
    const bb = R(lo, hi, -half, half);
    if (bb[0] > view.x + view.w || bb[0] + bb[2] < view.x || bb[1] > view.y + view.h || bb[1] + bb[3] < view.y) return;

    paintRoad(...R(p0, e, -half, half));
    g.save();
    // Fascia a chevron: giallo e nero inclinati, ritagliati sul rettangolo.
    const hz = R(e - sgn * 24, e - sgn * 13, -half + 3, half - 3);
    g.save();
    g.beginPath();
    g.rect(...hz);
    g.clip();
    g.fillStyle = '#17181a';
    g.fillRect(...hz);
    g.fillStyle = '#d9b22e';
    const span = vert ? hz[2] : hz[3];
    for (let k = -span; k < span * 2; k += 18) {
      g.beginPath();
      if (vert) {
        g.moveTo(hz[0] + k, hz[1] + hz[3]); g.lineTo(hz[0] + k + 9, hz[1] + hz[3]);
        g.lineTo(hz[0] + k + 9 + hz[3], hz[1]); g.lineTo(hz[0] + k + hz[3], hz[1]);
      } else {
        g.moveTo(hz[0] + hz[2], hz[1] + k); g.lineTo(hz[0] + hz[2], hz[1] + k + 9);
        g.lineTo(hz[0], hz[1] + k + 9 + hz[2]); g.lineTo(hz[0], hz[1] + k + hz[2]);
      }
      g.closePath();
      g.fill();
    }
    g.restore();
    // Barriera di cemento.
    const bar = R(e - sgn * 13, e, -half + 1, half - 1);
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(bar[0] + (vert ? 0 : sgn * 3), bar[1] + (vert ? sgn * 3 : 0), bar[2], bar[3]);
    g.fillStyle = '#8d9197';
    g.fillRect(...bar);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    const hl = R(e - sgn * 13, e - sgn * 10, -half + 1, half - 1);
    g.fillRect(...hl);
    g.strokeStyle = 'rgba(30,32,36,0.55)';
    g.lineWidth = 1.5;
    g.strokeRect(bar[0] + 0.5, bar[1] + 0.5, bar[2] - 1, bar[3] - 1);
    // Catarifrangenti rossi, uno ogni mezza barriera.
    g.fillStyle = '#d5473e';
    for (let c = -half + 14; c < half - 8; c += 36) {
      const r = R(e - sgn * 8, e - sgn * 5, c, c + 6);
      g.fillRect(...r);
    }
    g.restore();
  }

  /** Piazzetta pedonale al posto di una via che moriva sull'argine del Han. */
  drawAccessoFiume(g, view, a) {
    if (a.axis !== 'v') return;
    const y0 = Math.min(a.from, a.to);
    const y1 = Math.max(a.from, a.to);
    const x0 = a.c - a.w / 2;
    if (x0 > view.x + view.w || x0 + a.w < view.x || y0 > view.y + view.h || y1 < view.y) return;
    g.save();
    g.fillStyle = '#4a4f56';
    g.fillRect(x0, y0, a.w, y1 - y0);
    // Lastricato: giunti ogni 26 px, sfalsati a righe alterne.
    g.strokeStyle = 'rgba(0,0,0,0.13)';
    g.lineWidth = 1;
    let row = 0;
    for (let y = y0 + 26; y < y1; y += 26, row++) {
      g.beginPath();
      g.moveTo(x0, y); g.lineTo(x0 + a.w, y);
      for (let x = x0 + (row % 2 ? 13 : 0); x < x0 + a.w; x += 26) {
        g.moveTo(x, y - 26); g.lineTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.fillRect(x0, y0, 3, y1 - y0);
    g.fillRect(x0 + a.w - 3, y0, 3, y1 - y0);
    // Colonnine anti-auto dal lato della strada.
    const by = a.sgn > 0 ? y0 + 8 : y1 - 8;
    for (let i = 1; i <= 4; i++) {
      const bx = x0 + (a.w * i) / 5;
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.beginPath(); g.arc(bx + 2, by + 2, 5, 0, 6.2832); g.fill();
      g.fillStyle = '#2d3136';
      g.beginPath(); g.arc(bx, by, 5, 0, 6.2832); g.fill();
      g.fillStyle = '#c9ccd1';
      g.beginPath(); g.arc(bx, by, 2, 0, 6.2832); g.fill();
    }
    g.restore();
  }

  drawWorldBoundary(g, view) {
    const city = this.city;
    const depth = 64;
    const wetAt = (x, y) => typeof city.isWater === 'function' && city.isWater(x, y);
    // Fuori dal limite l'acqua è già quella vera (`drawRegionalWater` campiona
    // `isWater` anche lì): il mare continua fino al bordo dello schermo, senza il
    // gradino di tinta che c'era sulla linea del mondo. Si scurisce solo la terra,
    // a blocchi da 64 px decisi sul mare/terra di *quel* punto.
    const fillOutside = (x, y, w, h) => {
      if (w <= 0 || h <= 0) return;
      const C = 64;
      // Un solo path riempito una volta: con rettangoli sovrapposti di 0,6 px e
      // alpha dimezzata ogni giunto diventava una riga più scura (una griglia).
      const path = new Path2D();
      for (let cy = y; cy < y + h; cy += C) {
        for (let cx = x; cx < x + w; cx += C) {
          const cw = Math.min(C, x + w - cx);
          const ch = Math.min(C, y + h - cy);
          if (wetAt(cx + cw / 2, cy + ch / 2)) continue;
          path.rect(cx, cy, cw, ch);
        }
      }
      g.fillStyle = 'rgba(10,24,14,0.52)';
      g.fill(path);
    };

    const vx0 = view.x;
    const vy0 = view.y;
    const vx1 = view.x + view.w;
    const vy1 = view.y + view.h;
    if (vx0 < 0) fillOutside(vx0, vy0, Math.min(vx1, 0) - vx0, view.h);
    if (vx1 > city.w) fillOutside(Math.max(vx0, city.w), vy0, vx1 - Math.max(vx0, city.w), view.h);
    if (vy0 < 0) fillOutside(Math.max(0, vx0), vy0, Math.min(city.w, vx1) - Math.max(0, vx0), Math.min(vy1, 0) - vy0);
    if (vy1 > city.h) fillOutside(Math.max(0, vx0), Math.max(vy0, city.h), Math.min(city.w, vx1) - Math.max(0, vx0), vy1 - Math.max(vy0, city.h));

    const landStrip = (x, y, w, h, vertical, inner) => {
      const length = vertical ? h : w;
      const start = vertical ? y : x;
      const stop = start + length;
      for (let p = Math.floor(start / 56) * 56; p < stop; p += 56) {
        const mid = p + 28;
        const sx = vertical ? (inner < city.w / 2 ? depth / 2 : city.w - depth / 2) : mid;
        const sy = vertical ? mid : (inner < city.h / 2 ? depth / 2 : city.h - depth / 2);
        if (wetAt(sx, sy)) {
          // Mare: nessuna fascia di bosco, ma il limite navigabile si deve leggere.
          // Una boa ogni 56 px sulla linea dove c'è il muro fisico (`isBoundary`).
          const bx = vertical ? inner : mid;
          const by = vertical ? mid : inner;
          g.fillStyle = 'rgba(0,0,0,0.25)';
          g.beginPath(); g.arc(bx + 2, by + 2, 6, 0, 6.2832); g.fill();
          g.fillStyle = '#e4e6e8';
          g.beginPath(); g.arc(bx, by, 6, 0, 6.2832); g.fill();
          g.fillStyle = '#d5473e';
          g.beginPath(); g.arc(bx, by, 3.4, 0, 6.2832); g.fill();
          continue;
        }
        const rx = vertical ? x : p;
        const ry = vertical ? p : y;
        const rw = vertical ? w : 57;
        const rh = vertical ? 57 : h;
        g.fillStyle = '#263a29';
        g.fillRect(rx, ry, rw, rh);
        const rv = hash2(p | 0, vertical ? x : y);
        g.fillStyle = `rgba(49,83,48,${0.35 + rv * 0.24})`;
        g.beginPath();
        g.ellipse(rx + rw * (0.25 + rv * 0.5), ry + rh * (0.3 + hash2(p, 7) * 0.4), 16 + rv * 17, 12 + rv * 13, 0, 0, 6.2832);
        g.fill();
        g.strokeStyle = 'rgba(195,205,202,0.72)';
        g.lineWidth = 4;
        g.setLineDash([26, 10]);
        g.beginPath();
        if (vertical) { g.moveTo(inner, Math.max(y, p)); g.lineTo(inner, Math.min(y + h, p + 57)); }
        else { g.moveTo(Math.max(x, p), inner); g.lineTo(Math.min(x + w, p + 57), inner); }
        g.stroke();
        g.setLineDash([]);
      }
    };

    if (view.y < depth && view.y + view.h > 0) landStrip(Math.max(0, view.x), 0, Math.min(city.w, view.x + view.w) - Math.max(0, view.x), depth, false, depth);
    if (view.y < city.h && view.y + view.h > city.h - depth) landStrip(Math.max(0, view.x), city.h - depth, Math.min(city.w, view.x + view.w) - Math.max(0, view.x), depth, false, city.h - depth);
    if (view.x < depth && view.x + view.w > 0) landStrip(0, Math.max(0, view.y), depth, Math.min(city.h, view.y + view.h) - Math.max(0, view.y), true, depth);
    if (view.x < city.w && view.x + view.w > city.w - depth) landStrip(city.w - depth, Math.max(0, view.y), depth, Math.min(city.h, view.y + view.h) - Math.max(0, view.y), true, city.w - depth);
  }

  /**
   * Acqua per le geografie regionali. Campiona il campo autorevole `isWater`
   * invece di imporre la costa occidentale e il Han di Seoul: così Busan mostra
   * baia ed estuario e Jeju resta davvero un'isola anche nella scena giocata.
   */
  drawRegionalWater(g, ox, oy) {
    const city = this.city;
    const step = 12;
    const xEnd = ox + TILE;
    const yEnd = oy + TILE;
    // Dentro Seoul l'acqua ha un disegno suo (banchina, piana di marea,
    // lungofiume) che passa subito dopo: qui va lasciata stare, o la schiuma
    // generica correrebbe anche lungo gli argini del Han.
    const sa = city.seoulArea;
    const inSa = (x, y) => !!sa && x >= sa.x0 && x < sa.x1 && y >= sa.y0 && y < sa.y1;
    // Il riempimento esclude Seoul (che dipinge il suo fiume); la **battigia** invece
    // si decide sulla maschera intera e si salta solo *dentro* il rettangolo: se si
    // escludeva Seoul anche dal confronto terra/acqua, il bordo del rettangolo
    // diventava una riva finta, e alla foce del Han compariva una riga di schiuma
    // verticale in mezzo all'acqua.
    const fillWet = sa ? (x, y) => !inSa(x, y) && city.isWater(x, y) : (x, y) => city.isWater(x, y);
    g.fillStyle = '#123447';
    // A ovest della banchina di Seoul il mare ha il degradé del suo disegno
    // (`drawSea`): lo stesso colore va usato oltre il bordo del mondo e a sud della
    // città, o fra dentro e fuori resta un gradino di tinta (B01 dell'audit).
    const quayX = sa ? sa.quayX : -Infinity;
    const seaStops = [[0, 15, 42, 58], [0.7, 21, 54, 72], [1, 29, 74, 92]];
    const seaAt = (x) => {
      const t = Math.min(1, Math.max(0, (x - SEA_X0) / (quayX - SEA_X0)));
      for (let i = 1; i < seaStops.length; i++) {
        if (t <= seaStops[i][0]) {
          const u = (t - seaStops[i - 1][0]) / (seaStops[i][0] - seaStops[i - 1][0]);
          return `rgb(${[1, 2, 3].map((k) => (seaStops[i - 1][k] + (seaStops[i][k] - seaStops[i - 1][k]) * u) | 0).join(',')})`;
        }
      }
      return '#1d4a5c';
    };
    // Le stesse celle bagnate, raccolte in un tracciato: la texture dell'acqua
    // (rework R4) si stende solo lì sopra.
    const wetPath = textureFor('acqua') ? new Path2D() : null;
    for (let y = oy; y < yEnd; y += step) {
      let run = null;
      for (let x = ox; x <= xEnd + step; x += step) {
        if ((x + step / 2 < quayX || (sa && y < sa.y0 && x < sa.quayX + 400)) && x <= xEnd) {
          if (fillWet(x + step / 2, y + step / 2)) {
            g.fillStyle = seaAt(x + step / 2);
            g.fillRect(x, y, step + 0.8, step + 0.8);
            wetPath?.rect(x, y, step + 0.8, step + 0.8);
          }
          continue;
        }
        g.fillStyle = '#123447';
        const wet = x <= xEnd && fillWet(x + step / 2, y + step / 2);
        if (wet && run === null) run = x;
        if (!wet && run !== null) {
          g.fillRect(run, y, x - run + 0.8, step + 0.8);
          wetPath?.rect(run, y, x - run + 0.8, step + 0.8);
          run = null;
        }
      }
    }
    if (wetPath) {
      g.save();
      g.clip(wetPath);
      detail(g, 'acqua', ox, oy, TILE, TILE, 0.7);
      g.restore();
    }

    // Alla foce del Han l'acqua di Seoul (dipinta a gradiente verticale) e quella
    // regionale (piatta) hanno tinte diverse: sul bordo del rettangolo si vedeva
    // un taglio. Per `BLEND_FOCE` px il colore del fiume sfuma in quello del mare.
    if (sa && ox < sa.x1 + BLEND_FOCE && ox + TILE > sa.x1) {
      const r = sa.river;
      const stops = [[0, 27, 58, 74], [0.35, 22, 48, 63], [0.7, 18, 43, 58], [1, 27, 58, 74]];
      const at = (t) => {
        for (let i = 1; i < stops.length; i++) {
          if (t <= stops[i][0]) {
            const u = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
            return [1, 2, 3].map((k) => stops[i - 1][k] + (stops[i][k] - stops[i - 1][k]) * u);
          }
        }
        return stops[3].slice(1);
      };
      for (let y = oy; y < yEnd; y += step) {
        const t = (y + step / 2 - r.y0) / (r.y1 - r.y0);
        const c = at(t < 0 ? 0 : t > 1 ? 1 : t);
        for (let x = Math.max(ox, sa.x1); x < Math.min(xEnd, sa.x1 + BLEND_FOCE); x += step) {
          if (!fillWet(x + step / 2, y + step / 2)) continue;
          const a = 1 - (x + step / 2 - sa.x1) / BLEND_FOCE;
          g.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
          g.fillRect(x, y, step + 0.8, step + 0.8);
        }
      }
    }

    // Ponti (§5.41): l'impalcato è terra per chi guida, ma sotto c'è mare. Niente battigia
    // sui suoi bordi; il disegno (ombra sull'acqua, cordoli, piloni) sta in fondo.
    const ponti = (city.bridges || []).filter((b) => b.x < xEnd + 40 && b.x + b.w > ox - 40 && b.y < yEnd + 40 && b.y + b.h > oy - 40);
    const suPonte = (x, y) => ponti.some((b) => x > b.x - 14 && x < b.x + b.w + 14 && y > b.y - 14 && y < b.y + b.h + 14);

    // Spiaggia (§5.41): Busan e Jeju hanno una maschera con la distanza dalla riva
    // (`shoreDist`). La terra entro `SHORE_R` px dall'acqua diventa sabbia o basalto
    // (`shoreKind`, a macchie larghe): prima restava il fondo scuro del distretto,
    // e fra l'ultimo isolato e il mare si leggeva come un piazzale d'asfalto.
    if (city.shoreDist) {
      const SHORE_R = 120;
      for (let y = oy; y < yEnd; y += step) {
        for (let x = ox; x < xEnd; x += step) {
          const cx = x + step / 2;
          const cy = y + step / 2;
          if (inSa(cx, cy) || city.isWater(cx, cy)) continue;
          const d = city.shoreDist(cx, cy);
          if (d === undefined || d >= SHORE_R) continue;
          const a = Math.pow(1 - d / SHORE_R, 0.85);
          g.fillStyle = city.shoreKind(cx, cy) === 'sand' ? `rgba(214,198,148,${(0.92 * a).toFixed(3)})` : `rgba(56,56,54,${(0.86 * a).toFixed(3)})`;
          g.fillRect(x, y, step + 0.8, step + 0.8);
        }
      }
    }

    // Battigia locale: la maschera geografica decide terra/acqua, questa fascia
    // le dà spessore visivo con rocce, sabbia scura e schiuma. Senza, soprattutto
    // sul lato est di Jeju, la costa sembrava il taglio verticale di una tile.
    for (let y = oy; y < yEnd; y += step) {
      let prevWet = city.isWater(ox - step / 2, y + step / 2);
      for (let x = ox; x <= xEnd; x += step) {
        const wet = city.isWater(x + step / 2, y + step / 2);
        if (wet !== prevWet && !inSa(x, y + step / 2) && !inSa(x - 1, y + step / 2) && !suPonte(x, y + step / 2)) {
          const shoreX = x;
          const landSide = wet ? -1 : 1;
          g.fillStyle = 'rgba(102,91,67,0.72)';
          g.fillRect(shoreX + (landSide < 0 ? -10 : 0), y, 10, step + 1);
          g.fillStyle = 'rgba(204,225,229,0.55)';
          g.fillRect(shoreX - 2, y + 1 + hash2(shoreX, y) * 4, 3, step - 3);
          if (hash2(shoreX + y, y) > 0.46) {
            g.fillStyle = 'rgba(45,54,51,0.8)';
            g.beginPath();
            g.ellipse(shoreX + landSide * 7, y + step * 0.5, 4 + hash2(y, shoreX) * 5, 3 + hash2(shoreX, 9) * 3, 0, 0, 6.2832);
            g.fill();
          }
        }
        prevWet = wet;
      }
    }
    for (let x = ox; x < xEnd; x += step) {
      let prevWet = city.isWater(x + step / 2, oy - step / 2);
      for (let y = oy; y <= yEnd; y += step) {
        const wet = city.isWater(x + step / 2, y + step / 2);
        if (wet !== prevWet && !inSa(x + step / 2, y) && !suPonte(x + step / 2, y)) {
          const shoreY = y;
          const landSide = wet ? -1 : 1;
          // Entro `BLEND_FOCE` dal bordo di Seoul la riva ricalca la banchina grigia
          // del lungofiume e solo poi diventa sabbia: niente gradino sul rettangolo.
          const k = sa && x >= sa.x1 ? Math.min(1, (x - sa.x1) / BLEND_FOCE) : 1;
          g.fillStyle = k < 1
            ? `rgba(${(75 + (102 - 75) * k) | 0},${(80 + (91 - 80) * k) | 0},${(87 + (67 - 87) * k) | 0},${0.8 - 0.18 * k})`
            : 'rgba(102,91,67,0.62)';
          g.fillRect(x, shoreY + (landSide < 0 ? -10 : 0), step + 1, 10);
          g.fillStyle = 'rgba(204,225,229,0.5)';
          g.fillRect(x + 1 + hash2(x, shoreY) * 4, shoreY - 2, step - 3, 3);
        }
        prevWet = wet;
      }
    }

    // Riflessi deterministicamente sparsi, solo dove il centro resta acqua.
    for (let i = 0; i < 26; i++) {
      const x = ox + hash2(ox / TILE * 31 + i, oy / TILE * 17) * TILE;
      const y = oy + hash2(i * 13, ox + oy) * TILE;
      if (!city.isWater(x, y)) continue;
      g.fillStyle = `rgba(155,205,228,${0.035 + hash2(i, i * 3) * 0.05})`;
      g.fillRect(x, y, 22 + hash2(i * 5, oy) * 88, 2);
    }

    for (const b of ponti) {
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.fillRect(b.x + 14, b.y + 18, b.w, b.h);
      g.fillStyle = '#5d6064';
      g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      if (b.w > b.h) { g.fillRect(b.x, b.y, b.w, 3); g.fillRect(b.x, b.y + b.h - 3, b.w, 3); } else { g.fillRect(b.x, b.y, 3, b.h); g.fillRect(b.x + b.w - 3, b.y, 3, b.h); }
    }
    for (const q of city.pylons || []) {
      if (q.x > xEnd || q.x + q.w < ox || q.y > yEnd || q.y + q.h < oy) continue;
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(q.x + 5, q.y + 6, q.w, q.h);
      g.fillStyle = '#8d9094'; g.fillRect(q.x, q.y, q.w, q.h);
      g.fillStyle = '#b8bbbf'; g.fillRect(q.x + 4, q.y + 4, q.w - 8, q.h - 8);
    }

    // I moli sono superfici calpestabili e devono tornare sopra la maschera.
    for (const p of city.piers || []) {
      if (p.x > xEnd || p.x + p.w < ox || p.y > yEnd || p.y + p.h < oy) continue;
      g.fillStyle = '#4e535a';
      g.fillRect(p.x, p.y, p.w, p.h);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(p.x, p.y, p.w, 3);
      g.fillStyle = 'rgba(0,0,0,0.28)';
      g.fillRect(p.x, p.y + p.h - 4, p.w, 4);
    }
  }

  /**
   * Hillshade del tile. Il terreno resta in pianta: il dislivello si legge da
   * questa ombreggiatura (e da quanto si aprono i volumi). Il campionamento è a
   * bassa risoluzione e viene ingrandito con interpolazione; l'offset di mezzo
   * passo serve a far cadere i campioni esattamente sui bordi, così tile
   * adiacenti combaciano invece di mostrare uno scalino.
   */
  /**
   * Il rilievo si smorza sul bordo di una città. Lì il suolo è terra nuda scura
   * (nessun isolato lo copre) e la parete est di Seoul, che scende di cento
   * pixel in trecento, saturava l'ombreggiatura in una fascia quasi nera larga
   * mezza mappa. Intensità piena a `RELIEF_EDGE` px dal bordo, in qua si va
   * verso `RELIEF_EDGE_MIN` sia fuori sia dentro: il terreno resta in salita, ma
   * non si legge più come un buco.
   */
  reliefAttenuation(x, y) {
    const areas = this.city.areas;
    if (!areas) return 1;
    let best = RELIEF_EDGE;
    for (const a of areas) {
      const dx = Math.max(a.x0 - x, 0, x - a.x1);
      const dy = Math.max(a.y0 - y, 0, y - a.y1);
      let d = Math.hypot(dx, dy);
      if (d === 0) d = Math.min(x - a.x0, a.x1 - x, y - a.y0, a.y1 - y);
      if (d < best) best = d;
    }
    const u = best / RELIEF_EDGE;
    return RELIEF_EDGE_MIN + (1 - RELIEF_EDGE_MIN) * u * u * (3 - 2 * u);
  }

  /**
   * Muri di contenimento (옹벽, §5.48). L'isolato è un ripiano: sta alla quota del suo
   * centro, mentre la strada segue il terreno. Dove i due si staccano di più di
   * `TERRACE_MIN`, fra marciapiede e lotto corre un muro di pietra, con l'ombra che
   * cade dal lato basso. È solo pittura: chi cammina sul marciapiede non lo sente.
   */
  drawTerraces(g, b) {
    const el = this.city.elevationAt;
    if (!el || b.w < 60 || b.h < 60) return;
    const c = el(b.x + b.w / 2, b.y + b.h / 2);
    const m = Math.min(SIDEWALK_PX, Math.max(7, (Math.min(b.w, b.h) - 46) / 2));
    const sides = [
      { e: el(b.x + b.w / 2, b.y - 30), x: b.x + m, y: b.y + m, w: b.w - m * 2, h: 0, nx: 0, ny: -1 },
      { e: el(b.x + b.w / 2, b.y + b.h + 30), x: b.x + m, y: b.y + b.h - m, w: b.w - m * 2, h: 0, nx: 0, ny: 1 },
      { e: el(b.x - 30, b.y + b.h / 2), x: b.x + m, y: b.y + m, w: 0, h: b.h - m * 2, nx: -1, ny: 0 },
      { e: el(b.x + b.w + 30, b.y + b.h / 2), x: b.x + b.w - m, y: b.y + m, w: 0, h: b.h - m * 2, nx: 1, ny: 0 },
    ];
    for (const sd of sides) {
      const diff = c - sd.e;
      if (Math.abs(diff) < TERRACE_MIN) continue;
      const t = Math.min(1, (Math.abs(diff) - TERRACE_MIN) / 30);
      const wall = 6 + t * (TERRACE_MAX_W - 6);
      // L'ombra cade verso il basso: fuori se l'isolato sta sopra la strada, dentro se sotto.
      const out = diff > 0 ? 1 : -1;
      const sh = 6 + t * 12;
      const horiz = sd.h === 0;
      const len = horiz ? sd.w : sd.h;
      // Il muro sta sul marciapiede, a ridosso del lotto: dentro il lotto lo coprirebbero i palazzi.
      const wx = horiz ? sd.x : sd.x - (sd.nx > 0 ? 0 : wall);
      const wy = horiz ? sd.y - (sd.ny > 0 ? 0 : wall) : sd.y;
      // ombra
      const gx0 = horiz ? 0 : (sd.nx * out > 0 ? wx + wall : wx);
      const gy0 = horiz ? (sd.ny * out > 0 ? wy + wall : wy) : 0;
      const dir = sd.nx * out + sd.ny * out;
      const grd = horiz
        ? g.createLinearGradient(0, gy0, 0, gy0 + dir * sh)
        : g.createLinearGradient(gx0, 0, gx0 + dir * sh, 0);
      grd.addColorStop(0, `rgba(0,0,0,${(0.3 + t * 0.2).toFixed(3)})`);
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grd;
      if (horiz) g.fillRect(wx, dir > 0 ? gy0 : gy0 - sh, len, sh);
      else g.fillRect(dir > 0 ? gx0 : gx0 - sh, wy, sh, len);
      // muro: pietra con i corsi, e una lama di luce sulla testa
      g.fillStyle = '#9b968b';
      if (horiz) g.fillRect(wx, wy, len, wall); else g.fillRect(wx, wy, wall, len);
      g.fillStyle = 'rgba(40,36,30,0.45)';
      for (let k = 14; k < len; k += 14) {
        if (horiz) g.fillRect(wx + k, wy, 1.2, wall); else g.fillRect(wx, wy + k, wall, 1.2);
      }
      g.fillStyle = 'rgba(245,240,225,0.6)';
      if (horiz) g.fillRect(wx, sd.ny > 0 ? wy : wy + wall - 2, len, 2);
      else g.fillRect(sd.nx > 0 ? wx : wx + wall - 2, wy, 2, len);
    }
  }

  drawRelief(g, ox, oy) {
    const el = this.city.elevationAt;
    if (!el) return;
    const n = RELIEF_N;
    const step = TILE / (n - 1);
    // Un anello di campioni in più per calcolare le derivate ai bordi.
    const h = new Float32Array((n + 2) * (n + 2));
    for (let j = -1; j <= n; j++) {
      for (let i = -1; i <= n; i++) {
        h[(j + 1) * (n + 2) + (i + 1)] = el(ox + i * step, oy + j * step);
      }
    }

    const img = new ImageData(n, n);
    const px = img.data;
    let flat = true;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = (j + 1) * (n + 2) + (i + 1);
        const dzdx = (h[k + 1] - h[k - 1]) / (2 * step);
        const dzdy = (h[k + n + 2] - h[k - n - 2]) / (2 * step);
        // Un versante che sale verso il sole guarda la luce: si schiarisce.
        let lit = (dzdx * SUN.x + dzdy * SUN.y) / RELIEF_SLOPE;
        if (lit > 1) lit = 1; else if (lit < -1) lit = -1;
        const att = this.reliefAttenuation(ox + i * step, oy + j * step);
        lit *= att;
        let hi = (h[k] - 50) / 140;
        if (hi > 1) hi = 1; else if (hi < -1) hi = -1;
        if (h[k] <= 0) hi = 0; // l'acqua ha la sua tinta: niente fascia di quota
        if (lit > 0.02 || lit < -0.02 || hi * att > 0.08 || hi * att < -0.08) flat = false;
        const v = 128 + lit * RELIEF_GAIN + hi * att * RELIEF_HEIGHT;
        const o = (j * n + i) * 4;
        px[o] = px[o + 1] = px[o + 2] = v;
        px[o + 3] = 255;
      }
    }
    if (flat) return; // pianura o fiume: niente da ombreggiare

    const src = document.createElement('canvas');
    src.width = n;
    src.height = n;
    src.getContext('2d').putImageData(img, 0, 0);

    g.save();
    // `overlay` e non `soft-light`: su asfalto e terra, che sono molto scuri,
    // soft-light non si vedrebbe quasi.
    g.globalCompositeOperation = 'overlay';
    if (g.globalCompositeOperation !== 'overlay') {
      // Senza il blend giusto meglio non dipingere niente che spalmare un grigio.
      g.restore();
      return;
    }
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, -step / 2, -step / 2, n * step, n * step);
    g.restore();
  }

  /**
   * Il mare a ovest. Tre fasce: acqua aperta fino alla battigia (`coastAt`), la
   * piana di marea (갯벌) che resta scoperta, e la banchina di cemento davanti al
   * lungomare. I moli sono terra e vanno ridisegnati sopra l'acqua.
   */
  drawSea(g, ox, oy) {
    const city = this.city;
    const left = ox - 40;

    // Banchina: dal bordo strada verso l'acqua.
    g.fillStyle = '#4b5057';
    g.fillRect(city.quayX - 74, oy, 74, TILE);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.fillRect(city.quayX - 74, oy, 3, TILE);
    g.fillStyle = 'rgba(0,0,0,0.2)';
    for (let y = oy - (oy % 150); y < oy + TILE; y += 150) g.fillRect(city.quayX - 68, y, 46, 4);

    // Piana di marea: fango striato, il colore che dice "qui l'acqua se n'è andata".
    g.fillStyle = '#4a4636';
    g.fillRect(left, oy, city.quayX - 74 - left, TILE);
    for (let i = 0; i < 26; i++) {
      const yy = oy + hash2(i * 7, oy + i) * TILE;
      const xx = left + hash2(i, ox + i * 3) * Math.max(1, city.quayX - left);
      g.fillStyle = `rgba(90,96,86,${0.06 + hash2(i, i) * 0.1})`;
      g.beginPath();
      g.ellipse(xx, yy, 30 + hash2(i, 3) * 90, 6 + hash2(3, i) * 10, 0, 0, 6.2832);
      g.fill();
    }

    // Acqua aperta.
    const step = 12;
    g.beginPath();
    g.moveTo(left, oy - 2);
    for (let y = oy - 2; y <= oy + TILE + 2; y += step) g.lineTo(city.coastAt(y), y);
    g.lineTo(city.coastAt(oy + TILE + 2), oy + TILE + 2);
    g.lineTo(left, oy + TILE + 2);
    g.closePath();
    // Il degradé parte da un'ascissa fissa e non dal bordo del tile: con `left`
    // ogni tile ricominciava dal colore del largo, e il mare si leggeva a scacchi.
    const wg = g.createLinearGradient(SEA_X0, 0, city.quayX, 0);
    wg.addColorStop(0, '#0f2a3a');
    wg.addColorStop(0.7, '#153648');
    wg.addColorStop(1, '#1d4a5c');
    g.fillStyle = wg;
    g.fill();
    // Frangenti sulla battigia e riflessi al largo
    g.save();
    g.clip();
    g.strokeStyle = 'rgba(190,220,235,0.22)';
    g.lineWidth = 2;
    for (const off of [6, 22]) {
      g.beginPath();
      for (let y = oy - 2; y <= oy + TILE + 2; y += step) {
        const x = city.coastAt(y) - off - Math.sin(y * 0.06 + off) * 5;
        if (y === oy - 2) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 22; i++) {
      const yy = oy + hash2(i * 13, oy) * TILE;
      const xx = left + hash2(i, ox) * Math.max(1, city.waterX - left);
      g.fillStyle = `rgba(160,205,230,${0.03 + hash2(i, i * 2) * 0.05})`;
      g.fillRect(xx, yy, 24 + hash2(i * 5, oy) * 90, 2);
    }
    g.restore();

    // Moli: cemento sopra l'acqua, con la fascia di bordo che li stacca dal fondo.
    for (const p of city.piers) {
      if (p.x > ox + TILE || p.x + p.w < ox || p.y > oy + TILE || p.y + p.h < oy) continue;
      g.fillStyle = '#4e535a';
      g.fillRect(p.x, p.y, p.w, p.h);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(p.x, p.y, p.w, 3);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillRect(p.x, p.y + p.h - 4, p.w, 4);
      g.strokeStyle = 'rgba(230,230,235,0.14)';
      g.lineWidth = 1.4;
      for (let x = p.x + 40; x < p.x + p.w - 20; x += 40) {
        g.beginPath(); g.moveTo(x, p.y + 6); g.lineTo(x, p.y + p.h - 6); g.stroke();
      }
    }
  }

  /** Piste, raccordi, piazzali ed eliporti: superfici dipinte, non volumi. */
  drawAirfield(g, view) {
    const city = this.city;
    const hits = (r) => !(r.x > view.x + view.w || r.x + r.w < view.x || r.y > view.y + view.h || r.y + r.h < view.y);

    for (const a of city.aprons || []) {
      if (!hits(a)) continue;
      g.fillStyle = '#3b4046';
      g.fillRect(a.x, a.y, a.w, a.h);
      // Righe di sosta gialle: sono quelle che dicono dove va messo il velivolo.
      g.strokeStyle = 'rgba(226,186,60,0.6)';
      g.lineWidth = 2.5;
      const along = a.w >= a.h;
      const n = Math.floor((along ? a.w : a.h) / 190);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        g.beginPath();
        if (along) { g.moveTo(a.x + a.w * t, a.y + 12); g.lineTo(a.x + a.w * t, a.y + a.h - 12); }
        else { g.moveTo(a.x + 12, a.y + a.h * t); g.lineTo(a.x + a.w - 12, a.y + a.h * t); }
        g.stroke();
      }
    }
    for (const t of city.taxiways || []) {
      if (!hits(t)) continue;
      g.fillStyle = '#42474e';
      g.fillRect(t.x, t.y, t.w, t.h);
      g.strokeStyle = 'rgba(226,186,60,0.7)';
      g.lineWidth = 2;
      g.beginPath();
      if (t.w >= t.h) { g.moveTo(t.x, t.y + t.h / 2); g.lineTo(t.x + t.w, t.y + t.h / 2); }
      else { g.moveTo(t.x + t.w / 2, t.y); g.lineTo(t.x + t.w / 2, t.y + t.h); }
      g.stroke();
    }
    for (const rw of city.runways || []) {
      if (!hits(rw)) continue;
      g.fillStyle = '#31353b';
      g.fillRect(rw.x, rw.y, rw.w, rw.h);
      const long = rw.horiz ? rw.w : rw.h;
      const cross = rw.horiz ? rw.h : rw.w;
      const put = (u, v, uw, vh) => (rw.horiz
        ? g.fillRect(rw.x + u, rw.y + v, uw, vh)
        : g.fillRect(rw.x + v, rw.y + u, vh, uw));
      // Bordi, mezzeria tratteggiata e le due soglie a pettine.
      g.fillStyle = 'rgba(240,242,246,0.55)';
      put(0, 6, long, 3);
      put(0, cross - 9, long, 3);
      g.fillStyle = 'rgba(240,242,246,0.8)';
      for (let s = 60; s < long - 60; s += 90) put(s, cross / 2 - 2, 46, 4);
      for (const end of [0, 1]) {
        for (let k = 0; k < 6; k++) {
          const v = cross * (0.14 + k * 0.125);
          put(end ? long - 74 : 30, v, 44, 5);
        }
      }
    }
    for (const p of city.helipads || []) {
      if (!hits({ x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 })) continue;
      g.fillStyle = '#33383e';
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, 6.2832); g.fill();
      g.strokeStyle = 'rgba(240,244,250,0.75)';
      g.lineWidth = 4;
      g.beginPath(); g.arc(p.x, p.y, p.r - 8, 0, 6.2832); g.stroke();
      g.lineWidth = 6;
      const a = p.r * 0.42;
      g.beginPath();
      g.moveTo(p.x - a, p.y - a); g.lineTo(p.x - a, p.y + a);
      g.moveTo(p.x - a, p.y); g.lineTo(p.x + a, p.y);
      g.moveTo(p.x + a, p.y - a); g.lineTo(p.x + a, p.y + a);
      g.stroke();
    }
  }

  /**
   * Territorio di una banda: il tag dipinto sull'asfalto e le macchie di chi ci
   * lavora. È l'unico avviso che il giocatore riceve prima di entrarci.
   */
  drawTurf(g, t) {
    g.save();
    g.beginPath();
    g.rect(t.x, t.y, t.w, t.h);
    g.clip();
    g.fillStyle = 'rgba(12,12,14,0.22)';
    g.fillRect(t.x, t.y, t.w, t.h);
    // Tag: hangul grande, ruotato, sbiadito come una bomboletta sull'asfalto.
    g.save();
    g.translate(t.cx, t.cy);
    g.rotate(((t.tag % 4) - 1.5) * 0.16);
    g.globalAlpha = 0.4;
    g.fillStyle = t.color;
    g.font = `900 ${Math.round(Math.min(t.w, t.h) * 0.46)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t.hangul, 0, 0);
    g.restore();
    // Segno di confine sui quattro lati: una banda che non marca il territorio
    // non si distingue da un cortile qualunque.
    g.globalAlpha = 0.55;
    g.strokeStyle = t.color;
    g.lineWidth = 4;
    g.setLineDash([26, 20]);
    g.strokeRect(t.x + 6, t.y + 6, t.w - 12, t.h - 12);
    g.setLineDash([]);
    g.restore();
  }

  /**
   * Segnaletica fra un incrocio e il successivo. I tratti arrivano già pronti in
   * `l.marks` (vedi `korea.buildLaneMarks`): leggerli da `l.on[j]` significava
   * indicizzare la perpendicolare, e con tre maglie nello stesso array quell'indice
   * non individua più niente.
   */
  drawMarkings(g, view) {
    const city = this.city;

    for (const l of city.vLines) {
      const x = l.c;
      if (x + l.width < view.x || x - l.width > view.x + view.w) continue;
      for (const [a, b] of l.marks || []) {
        if (b < view.y - 20 || a > view.y + view.h + 20) continue;
        this.laneMarks(g, x, a, b, l, true);
      }
    }
    for (const l of city.hLines) {
      const y = l.c;
      if (y + l.width < view.y || y - l.width > view.y + view.h) continue;
      for (const [a, b] of l.marks || []) {
        if (b < view.x - 20 || a > view.x + view.w + 20) continue;
        this.laneMarks(g, y, a, b, l, false);
      }
    }
    for (const c of city.curves || []) this.curveMarks(g, view, c);
  }

  /** Segnaletica di una strada curva: le stesse righe di `laneMarks`, parallele alla spezzata. */
  curveMarks(g, view, c) {
    const bb = curveBox(c);
    if (bb.x0 > view.x + view.w || bb.x1 < view.x || bb.y0 > view.y + view.h || bb.y1 < view.y) return;
    if (!c.marked) {
      const pcs = curvePieces(c);
      c.marked = pcs.map((pc, i) => trimPts(pc, i === 0 ? c.markFrom || 0 : 0, i === pcs.length - 1 ? c.markTo || 0 : 0));
    }
    const hw = c.width / 2;
    const seg = (offset, style, width, dashed) => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.setLineDash(dashed ? [22, 18] : []);
      for (const m of c.marked) {
        tracePts(g, offsetPts(m, offset));
        g.stroke();
      }
    };
    g.save();
    g.lineJoin = 'round';
    if (!c.arterial) {
      // Provinciale (§5.52): una corsia per senso, mezzeria gialla e bordi.
      seg(0, 'rgba(226,186,60,0.8)', 2, true);
      seg(-hw + 4, 'rgba(240,242,246,0.38)', 1.4, false);
      seg(hw - 4, 'rgba(240,242,246,0.38)', 1.4, false);
      g.setLineDash([]);
      g.restore();
      return;
    }
    seg(-2.5, 'rgba(226,186,60,0.85)', 2, false);
    seg(2.5, 'rgba(226,186,60,0.85)', 2, false);
    seg(-36, 'rgba(240,242,246,0.6)', 1.8, true);
    seg(36, 'rgba(240,242,246,0.6)', 1.8, true);
    seg(-hw + 4, 'rgba(240,242,246,0.42)', 1.6, false);
    seg(hw - 4, 'rgba(240,242,246,0.42)', 1.6, false);
    g.setLineDash([]);
    g.restore();
  }

  /** Segnaletica di un tratto: linea centrale gialla, corsie tratteggiate, bordi. */
  laneMarks(g, c, from, to, line, vertical) {
    const hw = line.width / 2;
    const dash = 22;
    const gap = 18;

    const seg = (offset, style, width, dashed) => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.setLineDash(dashed ? [dash, gap] : []);
      g.beginPath();
      if (vertical) {
        g.moveTo(c + offset, from + 4);
        g.lineTo(c + offset, to - 4);
      } else {
        g.moveTo(from + 4, c + offset);
        g.lineTo(to - 4, c + offset);
      }
      g.stroke();
    };

    // Linea centrale
    if (line.arterial) {
      seg(-2.5, 'rgba(226,186,60,0.85)', 2, false);
      seg(2.5, 'rgba(226,186,60,0.85)', 2, false);
      seg(-36, 'rgba(240,242,246,0.6)', 1.8, true);
      seg(36, 'rgba(240,242,246,0.6)', 1.8, true);
    } else {
      seg(0, 'rgba(226,186,60,0.7)', 2, true);
    }
    // Bordi corsia
    seg(-hw + 4, 'rgba(240,242,246,0.42)', 1.6, false);
    seg(hw - 4, 'rgba(240,242,246,0.42)', 1.6, false);
    g.setLineDash([]);

    // Scritta sull'asfalto, di rado
    const len = to - from;
    if (line.arterial && len > 200) {
      const rv = hash2(c | 0, from | 0);
      if (rv < 0.28) {
        const word = ROAD_WORDS[(rv * 100 | 0) % ROAD_WORDS.length];
        g.save();
        g.fillStyle = 'rgba(240,242,246,0.3)';
        g.font = 'bold 26px system-ui, "Apple SD Gothic Neo", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (vertical) {
          g.translate(c - 18, from + len * 0.5);
          g.rotate(Math.PI / 2);
        } else {
          g.translate(from + len * 0.5, c - 18);
        }
        g.fillText(word, 0, 0);
        g.restore();
      }
    }

    // Tombini e macchie
    const marks = Math.floor(len / 90);
    for (let i = 0; i < marks; i++) {
      const t = (i + 0.5) / marks;
      const p = from + len * t;
      const rv = hash2((c + i * 13) | 0, p | 0);
      if (rv > 0.7) {
        const px = vertical ? c + (rv > 0.85 ? hw - 12 : -hw + 12) : p;
        const py = vertical ? p : c + (rv > 0.85 ? hw - 12 : -hw + 12);
        g.fillStyle = 'rgba(20,22,25,0.5)';
        g.beginPath();
        g.arc(px, py, 7, 0, 6.2832);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.06)';
        g.lineWidth = 1;
        g.stroke();
      } else if (rv < 0.12) {
        const px = vertical ? c + (rv - 0.06) * 220 : p;
        const py = vertical ? p : c + (rv - 0.06) * 220;
        g.fillStyle = 'rgba(12,12,14,0.22)';
        g.beginPath();
        g.ellipse(px, py, 16, 9, rv * 6, 0, 6.2832);
        g.fill();
      }
    }
  }

  drawBlock(g, b, tx, ty) {
    // Gli id dei distretti sono gli stessi in tutte e tre le città: cercarli per
    // chiave darebbe a un isolato di Haeundae i colori di Gangnam. Il riferimento
    // diretto lo assegna `korea.js`, che sa in quale città sta l'isolato.
    const d = b.districtRef || this.city.districtById?.[b.district] || DISTRICT_BY_ID[b.district];

    // Campagna: terra e campi. Niente marciapiedi, niente cordoli — è quello che
    // fa capire di essere usciti da Seoul molto prima del cartello del distretto.
    if (b.type === 'rural') {
      g.fillStyle = '#3a3b28';
      g.fillRect(b.x, b.y, b.w, b.h);
      for (let i = 0; i < 10; i++) {
        const rv = hash2(b.x + i * 11, b.y + i * 7);
        g.fillStyle = `rgba(${70 + rv * 30 | 0},${80 + rv * 34 | 0},${44 + rv * 20 | 0},0.3)`;
        g.beginPath();
        g.ellipse(b.x + rv * b.w, b.y + hash2(b.y, i) * b.h, 40 + rv * 90, 20 + rv * 40, rv * 6, 0, 6.2832);
        g.fill();
      }
      detail(g, 'terra', b.x, b.y, b.w, b.h);
      for (const f of b.fields || []) this.drawField(g, f);
      return;
    }

    // Aeroporto: prato rasato. Piste e piazzali arrivano dopo, in `drawAirfield`.
    if (b.type === 'airport') {
      const gr = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      gr.addColorStop(0, '#3b4a2e');
      gr.addColorStop(1, '#33422a');
      g.fillStyle = gr;
      g.fillRect(b.x, b.y, b.w, b.h);
      detail(g, 'erba', b.x, b.y, b.w, b.h, 0.8);
      return;
    }

    // Porto: piazzale di cemento con giunti e macchie di gasolio.
    if (b.type === 'port') {
      g.fillStyle = '#3a3e42';
      g.fillRect(b.x, b.y, b.w, b.h);
      detail(g, 'cemento', b.x, b.y, b.w, b.h);
      g.strokeStyle = 'rgba(0,0,0,0.2)';
      g.lineWidth = 1.5;
      for (let x = b.x + 120; x < b.x + b.w; x += 120) {
        g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke();
      }
      for (let y = b.y + 120; y < b.y + b.h; y += 120) {
        g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke();
      }
      for (let i = 0; i < 12; i++) {
        const rv = hash2(b.x + i * 5, b.y + i * 9);
        g.fillStyle = `rgba(10,10,12,${0.12 + rv * 0.18})`;
        g.beginPath();
        g.ellipse(b.x + rv * b.w, b.y + hash2(i, b.y) * b.h, 20 + rv * 30, 12 + rv * 18, rv * 5, 0, 6.2832);
        g.fill();
      }
      return;
    }

    if (b.type === 'park') {
      const grad = g.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
      grad.addColorStop(0, '#2f4a2c');
      grad.addColorStop(1, '#263d25');
      g.fillStyle = grad;
      g.fillRect(b.x, b.y, b.w, b.h);
      // Chiazze di erba e sentiero
      for (let i = 0; i < 14; i++) {
        const rv = hash2(b.x + i * 7, b.y + i * 13);
        const rv2 = hash2(b.y + i * 3, b.x + i * 11);
        g.fillStyle = `rgba(${60 + rv * 40 | 0},${90 + rv2 * 50 | 0},${50 + rv * 30 | 0},0.35)`;
        g.beginPath();
        g.ellipse(b.x + rv * b.w, b.y + rv2 * b.h, 20 + rv * 40, 14 + rv2 * 30, rv * 6, 0, 6.2832);
        g.fill();
      }
      detail(g, 'erba', b.x, b.y, b.w, b.h);
      if (b.decor) return; // il sentiero lo disegna la tipologia scelta (blocklife)
      g.strokeStyle = 'rgba(190,175,150,0.35)';
      g.lineWidth = 9;
      g.beginPath();
      g.moveTo(b.x, b.y + b.h * 0.35);
      g.quadraticCurveTo(b.x + b.w * 0.5, b.y + b.h * (0.2 + hash2(b.x, b.y) * 0.6), b.x + b.w, b.y + b.h * 0.62);
      g.stroke();
      return;
    }

    // Marciapiede perimetrale
    g.fillStyle = d ? d.sidewalk : '#4c4954';
    g.fillRect(b.x, b.y, b.w, b.h);
    // Bordo e fughe delle piastrelle (le fughe le porta la texture, se c'è)
    g.strokeStyle = 'rgba(255,255,255,0.075)';
    g.lineWidth = 2;
    g.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
    if (!detail(g, 'marciapiede', b.x, b.y, b.w, b.h)) {
      g.strokeStyle = 'rgba(0,0,0,0.14)';
      g.lineWidth = 1;
      for (let x = b.x + 14; x < b.x + b.w; x += 14) {
        g.beginPath(); g.moveTo(x, b.y); g.lineTo(x, b.y + b.h); g.stroke();
      }
      for (let y = b.y + 14; y < b.y + b.h; y += 14) {
        g.beginPath(); g.moveTo(b.x, y); g.lineTo(b.x + b.w, y); g.stroke();
      }
    }
    // Fascia tattile gialla lungo il bordo strada
    g.fillStyle = 'rgba(215,180,70,0.22)';
    g.fillRect(b.x + 4, b.y + 4, b.w - 8, 3);
    g.fillRect(b.x + 4, b.y + b.h - 7, b.w - 8, 3);
    g.fillRect(b.x + 4, b.y + 4, 3, b.h - 8);
    g.fillRect(b.x + b.w - 7, b.y + 4, 3, b.h - 8);

    this.drawTerraces(g, b);
    if (b.hospital) this.drawHospital(g, b);
    if (b.station) this.drawStation(g, b);

    // Cortili interni: asfalto con stalli di parcheggio
    for (const y of b.yards) {
      if (y.stairs) { this.drawStairs(g, y); continue; }
      if (y.garden) { drawGarden(g, y); continue; }
      g.fillStyle = '#2b2e33';
      g.fillRect(y.x, y.y, y.w, y.h);
      detail(g, 'asfalto', y.x, y.y, y.w, y.h, 0.8);
      if (noiseOk(y)) {
        g.strokeStyle = 'rgba(230,230,235,0.16)';
        g.lineWidth = 1.5;
        const stalls = Math.floor(y.w / 30);
        for (let i = 1; i < stalls; i++) {
          const x = y.x + i * 30;
          g.beginPath();
          g.moveTo(x, y.y + 4);
          g.lineTo(x, y.y + Math.min(58, y.h - 8));
          g.stroke();
        }
      }
      // Macchie d'olio
      const rv = hash2(y.x, y.y);
      if (rv > 0.55) {
        g.fillStyle = 'rgba(10,10,12,0.3)';
        g.beginPath();
        g.ellipse(y.x + y.w * rv, y.y + y.h * (1 - rv), 14, 9, rv * 5, 0, 6.2832);
        g.fill();
      }
    }
  }

  /**
   * Un appezzamento. Le risaie allagate riflettono il cielo e stanno più basse,
   * i campi asciutti sono solcati: sono due texture diverse perché a scacchiera
   * si legge la campagna, con una sola si legge un prato.
   */
  drawField(g, f) {
    const CROPS = ['#4f5c2c', '#5d6630', '#6b5f2c', '#42542e'];
    const base = f.wet ? '#33472f' : CROPS[f.crop % CROPS.length];
    g.fillStyle = base;
    g.fillRect(f.x, f.y, f.w, f.h);
    // Argine chiaro attorno all'appezzamento (논둑).
    g.strokeStyle = 'rgba(150,140,105,0.5)';
    g.lineWidth = 3;
    g.strokeRect(f.x + 1.5, f.y + 1.5, f.w - 3, f.h - 3);

    if (f.wet) {
      // Acqua ferma: bande di riflesso, non solchi.
      g.fillStyle = 'rgba(150,190,205,0.13)';
      for (let y = f.y + 8; y < f.y + f.h - 4; y += 16) {
        g.fillRect(f.x + 5, y, f.w - 10, 4);
      }
      g.fillStyle = 'rgba(90,120,80,0.35)';
      for (let i = 0; i < 16; i++) {
        const rv = hash2(f.x + i * 3, f.y + i * 5);
        g.fillRect(f.x + 6 + rv * (f.w - 12), f.y + 6 + hash2(i, f.y) * (f.h - 12), 3, 3);
      }
      return;
    }
    g.strokeStyle = 'rgba(0,0,0,0.16)';
    g.lineWidth = 2;
    if (f.rows) {
      for (let x = f.x + 9; x < f.x + f.w - 5; x += 11) {
        g.beginPath(); g.moveTo(x, f.y + 5); g.lineTo(x, f.y + f.h - 5); g.stroke();
      }
    } else {
      for (let y = f.y + 9; y < f.y + f.h - 5; y += 11) {
        g.beginPath(); g.moveTo(f.x + 5, y); g.lineTo(f.x + f.w - 5, y); g.stroke();
      }
    }
  }

  /**
   * Scalinata: cemento chiaro, un'alzata scura per gradino e i corrimano ai lati.
   * L'ombra sotto ogni alzata è quello che la fa leggere come una salita invece
   * che come una grata — il terreno qui resta in pianta come tutto il resto.
   */
  drawStairs(g, y) {
    g.fillStyle = '#6a6a70';
    g.fillRect(y.x, y.y, y.w, y.h);
    const n = y.steps || 10;
    g.lineWidth = 2;
    if (y.vertical) {
      const step = y.h / n;
      for (let i = 0; i < n; i++) {
        const yy = y.y + i * step;
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        g.fillRect(y.x, yy, y.w, step);
        g.fillStyle = 'rgba(0,0,0,0.34)';
        g.fillRect(y.x, yy + step - 2.5, y.w, 2.5);
      }
      g.strokeStyle = 'rgba(210,215,225,0.5)';
      g.beginPath(); g.moveTo(y.x + 4, y.y); g.lineTo(y.x + 4, y.y + y.h); g.stroke();
      g.beginPath(); g.moveTo(y.x + y.w - 4, y.y); g.lineTo(y.x + y.w - 4, y.y + y.h); g.stroke();
    } else {
      const step = y.w / n;
      for (let i = 0; i < n; i++) {
        const xx = y.x + i * step;
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
        g.fillRect(xx, y.y, step, y.h);
        g.fillStyle = 'rgba(0,0,0,0.34)';
        g.fillRect(xx + step - 2.5, y.y, 2.5, y.h);
      }
      g.strokeStyle = 'rgba(210,215,225,0.5)';
      g.beginPath(); g.moveTo(y.x, y.y + 4); g.lineTo(y.x + y.w, y.y + 4); g.stroke();
      g.beginPath(); g.moveTo(y.x, y.y + y.h - 4); g.lineTo(y.x + y.w, y.y + y.h - 4); g.stroke();
    }
  }

  /** Piazzola dell'ospedale: croce rossa dipinta sul marciapiede, si vede da lontano. */
  drawHospital(g, b) {
    const cx = b.x + b.w / 2;
    const cy = b.y + 16;
    g.fillStyle = 'rgba(238,242,248,0.9)';
    g.fillRect(cx - 26, cy - 13, 52, 26);
    g.fillStyle = '#c62f34';
    g.fillRect(cx - 4.5, cy - 10, 9, 20);
    g.fillRect(cx - 14, cy - 4.5, 28, 9);
  }

  // Il commissariato sta sul marciapiede a sud, l'ospedale su quello a nord: sullo
  // stesso isolato restano due posti diversi anche a colpo d'occhio da lontano.
  drawStation(g, b) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h - 16;
    g.fillStyle = 'rgba(238,242,248,0.9)';
    g.fillRect(cx - 26, cy - 13, 52, 26);
    g.fillStyle = '#2f5fbf';
    g.fillRect(cx - 22, cy - 9, 44, 18);
    // Un distintivo, non il taegeuk: dipinto largo quattordici pixel di mondo,
    // qualunque dettaglio interno diventa una macchia. Anello più punto si legge.
    g.strokeStyle = 'rgba(238,242,248,0.92)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, 6.5, 0, 6.2832);
    g.stroke();
    g.fillStyle = 'rgba(238,242,248,0.92)';
    g.beginPath();
    g.arc(cx, cy, 2.6, 0, 6.2832);
    g.fill();
  }
}

function noiseOk(y) {
  return y.w > 70 && y.h > 40;
}

// ---------------------------------------------------------------------------
// BIOMI (§5.52): come si dipinge una cella di campagna da 128 px
// ---------------------------------------------------------------------------

/** Serre (비닐하우스): file di teli bianchi su centine, la firma dei campi coreani. */
function paintGreenhouses(g, x, y, cell, rv) {
  const vert = hash2(x + 5, y + 9) < 0.5;
  const n = 3 + ((rv * 1000) | 0) % 3;
  const len = cell * (0.55 + hash2(x, y + 7) * 0.35);
  const wid = 13;
  const x0 = x + 8 + hash2(x + 1, y + 3) * (cell - (vert ? n * (wid + 5) : len) - 16);
  const y0 = y + 8 + hash2(x + 3, y + 1) * (cell - (vert ? len : n * (wid + 5)) - 16);
  for (let i = 0; i < n; i++) {
    const gx = vert ? x0 + i * (wid + 5) : x0;
    const gy = vert ? y0 : y0 + i * (wid + 5);
    const w = vert ? wid : len;
    const h = vert ? len : wid;
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(gx + 2, gy + 2, w, h);
    g.fillStyle = 'rgba(214,224,222,0.78)';
    g.beginPath();
    g.roundRect(gx, gy, w, h, 6);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    if (vert) g.fillRect(gx + 2, gy + 3, 3, h - 6); else g.fillRect(gx + 3, gy + 2, w - 6, 3);
    g.strokeStyle = 'rgba(120,130,128,0.35)';
    g.lineWidth = 1;
    for (let t = 8; t < (vert ? h : w) - 4; t += 9) {
      g.beginPath();
      if (vert) { g.moveTo(gx, gy + t); g.lineTo(gx + w, gy + t); } else { g.moveTo(gx + t, gy); g.lineTo(gx + t, gy + h); }
      g.stroke();
    }
  }
}

function paintBiome(g, biome, x, y, cell, rv) {
  if (biome === 'risaie') {
    // Risaie: vasche allagate di taglia diversa, divise da argini di terra sottili.
    // Il taglio cambia di cella in cella, o la piana diventa una scacchiera.
    const vert = hash2(x + 11, y + 2) < 0.5;
    const cut = 0.3 + hash2(x + 4, y + 8) * 0.4;
    const cuts = hash2(x + 9, y + 13) < 0.45 ? [0, cut, 1] : [0, cut * 0.6, cut * 0.6 + (1 - cut * 0.6) * 0.5, 1];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a = cell * cuts[i];
      const b = cell * cuts[i + 1];
      const px = vert ? x + a : x;
      const py = vert ? y : y + a;
      const w = vert ? b - a : cell;
      const h = vert ? cell : b - a;
      const k = hash2(x + i * 31, y + i * 17);
      g.fillStyle = k < 0.3 ? 'rgba(86,124,116,0.34)' : k < 0.8 ? 'rgba(96,132,90,0.3)' : 'rgba(124,138,80,0.3)';
      g.fillRect(px + 1, py + 1, w - 2, h - 2);
      if (k < 0.3) {
        g.fillStyle = 'rgba(200,225,230,0.1)';
        g.fillRect(px + 6, py + 5 + k * (h - 14), w * 0.45, 2);
      }
      g.strokeStyle = 'rgba(110,100,72,0.42)';
      g.lineWidth = 2;
      g.strokeRect(px + 1, py + 1, w - 2, h - 2);
    }
    return;
  }
  if (biome === 'frutteti') {
    // Frutteti: alberi in filari regolari, una macchia d'erba fra i filari.
    if (rv > 0.6) return;
    const sp = 17;
    const ph = hash2(x, y + 1) * sp;
    for (let yy = y + 8; yy < y + cell - 6; yy += sp) {
      for (let xx = x + 8 + ((((yy - y) / sp) | 0) % 2) * (sp / 2) + ph * 0.2; xx < x + cell - 6; xx += sp) {
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.beginPath();
        g.arc(xx + 2, yy + 2, 5.5, 0, 6.2832);
        g.fill();
        g.fillStyle = hash2(xx, yy) < 0.5 ? 'rgba(52,92,44,0.9)' : 'rgba(62,104,46,0.9)';
        g.beginPath();
        g.arc(xx, yy, 5.5, 0, 6.2832);
        g.fill();
        if (hash2(yy, xx) < 0.18) {
          g.fillStyle = 'rgba(214,72,60,0.85)';
          g.fillRect(xx - 1, yy - 1, 2.4, 2.4);
        }
      }
    }
    return;
  }
  if (biome === 'foresta' || biome === 'altura') {
    const rocky = biome === 'altura';
    if (rocky) {
      for (let i = 0; i < 3; i++) {
        const px = x + hash2(x + i * 19, y + 3) * cell;
        const py = y + hash2(x + 7, y + i * 23) * cell;
        const rr = 14 + hash2(px, py) * 26;
        g.fillStyle = `rgba(${150 + (hash2(i, px) * 30) | 0},${148 + (hash2(py, i) * 24) | 0},132,0.32)`;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * 6.2832;
          const r2 = rr * (0.6 + hash2(px + k, py) * 0.5);
          if (k) g.lineTo(px + Math.cos(a) * r2, py + Math.sin(a) * r2 * 0.75);
          else g.moveTo(px + Math.cos(a) * r2, py + Math.sin(a) * r2 * 0.75);
        }
        g.closePath();
        g.fill();
      }
    }
    // Chiome di pini: dense nel bosco, rade sulle creste.
    const n = rocky ? 5 : 15;
    for (let i = 0; i < n; i++) {
      const px = x + hash2(x + i * 13, y + i) * cell;
      const py = y + hash2(x + i, y + i * 17) * cell;
      const rr = (rocky ? 7 : 11) + hash2(px, py) * (rocky ? 6 : 13);
      g.fillStyle = 'rgba(10,22,12,0.3)';
      g.beginPath();
      g.arc(px + 3, py + 4, rr, 0, 6.2832);
      g.fill();
      g.fillStyle = `rgba(${26 + (hash2(i, px) * 18) | 0},${54 + (hash2(py, i) * 28) | 0},${32 + (hash2(px, i) * 12) | 0},0.82)`;
      g.beginPath();
      g.arc(px, py, rr, 0, 6.2832);
      g.fill();
      g.fillStyle = 'rgba(160,200,140,0.12)';
      g.beginPath();
      g.arc(px - rr * 0.3, py - rr * 0.3, rr * 0.45, 0, 6.2832);
      g.fill();
    }
    return;
  }
  if (biome === 'gaetbeol') {
    // Piana di marea (갯벌): fango lucido e canali che serpeggiano verso il mare.
    g.fillStyle = 'rgba(96,88,72,0.45)';
    g.fillRect(x, y, cell, cell);
    g.strokeStyle = 'rgba(46,70,82,0.55)';
    g.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const yy = y + (i + 0.5) * (cell / 2) + (hash2(x, y + i) - 0.5) * 30;
      g.lineWidth = 2 + hash2(x + i, y) * 4;
      g.beginPath();
      g.moveTo(x, yy + Math.sin(x / 70 + i) * 12);
      for (let t = 16; t <= cell; t += 16) g.lineTo(x + t, yy + Math.sin((x + t) / 70 + i) * 12);
      g.stroke();
    }
    g.lineCap = 'butt';
    g.fillStyle = 'rgba(210,220,225,0.1)';
    g.fillRect(x + hash2(x, y) * cell * 0.5, y + hash2(y, x) * cell, cell * 0.4, 3);
    return;
  }
  if (biome === 'te') {
    // Terrazze di tè: file verde brillante che seguono la curva di livello.
    g.lineCap = 'round';
    for (let yy = y - 8; yy < y + cell + 8; yy += 11) {
      g.strokeStyle = 'rgba(84,58,36,0.32)';
      g.lineWidth = 9;
      const wave = (xx) => yy + Math.sin(xx / 90 + yy / 260) * 7;
      g.beginPath();
      g.moveTo(x, wave(x));
      for (let t = 16; t <= cell; t += 16) g.lineTo(x + t, wave(x + t));
      g.stroke();
      g.strokeStyle = 'rgba(90,148,62,0.72)';
      g.lineWidth = 6;
      g.stroke();
    }
    g.lineCap = 'butt';
  }
}

/** Orto di un isolato di villaggio (§5.52): terra, filari e un po' d'erba. */
function drawGarden(g, y) {
  g.fillStyle = '#4a5233';
  g.fillRect(y.x, y.y, y.w, y.h);
  detail(g, 'erba', y.x, y.y, y.w, y.h, 0.6);
  const vert = hash2(y.x, y.y) < 0.5;
  g.strokeStyle = 'rgba(92,70,44,0.45)';
  g.lineWidth = 3;
  const len = vert ? y.w : y.h;
  for (let t = 6; t < len - 4; t += 9) {
    g.beginPath();
    if (vert) { g.moveTo(y.x + t, y.y + 4); g.lineTo(y.x + t, y.y + y.h - 4); }
    else { g.moveTo(y.x + 4, y.y + t); g.lineTo(y.x + y.w - 4, y.y + t); }
    g.stroke();
  }
}
