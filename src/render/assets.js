// Asset disegnati fuori dal gioco (rework grafico, tappa R0). Sono un'aggiunta al
// procedurale, non un ricambio: una chiave senza PNG resta allo sprite generato, e
// un PNG che non arriva (rete, file mancante) fa lo stesso. Così il gioco non si
// rompe mai a metà rework, e `?procedurale` riporta tutto com'era per confrontare.
import { ASSETS } from '../../assets/manifest.js';

const images = new Map(); // prefisso → { img, entry }
let disabled = false;

/**
 * Carica tutto il manifesto prima di `preloadSprites`: la cache degli sprite si
 * riempie una volta sola, quindi un'immagine arrivata dopo non verrebbe mai usata.
 */
export async function loadAssets(timeoutMs = 8000) {
  disabled = new URLSearchParams(globalThis.location?.search || '').has('procedurale');
  if (disabled) return { loaded: 0, failed: 0 };
  let loaded = 0, failed = 0;
  const fetchImg = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { console.warn(`asset mancante: ${src}`); resolve(null); };
    img.src = new URL(`../../assets/${src}`, import.meta.url).href;
  });
  // `paint` è la vernice in scala di grigi che il gioco tinge (veicoli): senza,
  // l'asset esce nel colore in cui è stato generato.
  const one = async (entry) => {
    const [img, paint] = await Promise.all([fetchImg(entry.src), entry.paint ? fetchImg(entry.paint) : null]);
    if (!img) { failed++; return; }
    images.set(entry.key, { img, paint, entry });
    loaded++;
  };
  await Promise.race([
    Promise.all(ASSETS.map(one)),
    new Promise((r) => setTimeout(r, timeoutMs)),
  ]);
  return { loaded, failed };
}

/**
 * L'asset che sostituisce lo sprite `key`. Le voci del manifesto sono prefissi
 * (`veh:sedan:` copre tutti i colori della berlina): vince il più lungo.
 */
export function assetFor(key) {
  if (disabled || images.size === 0) return null;
  let best = null;
  for (const [prefix, a] of images) {
    if (key.startsWith(prefix) && (!best || prefix.length > best.entry.key.length)) best = a;
  }
  return best;
}

export function assetStats() {
  return { disabled, loaded: images.size, keys: [...images.keys()] };
}

/** Mappa di dettaglio del terreno (`tex:<nome>` nel manifesto), o null. */
export function textureFor(name) {
  if (disabled) return null;
  return images.get(`tex:${name}`)?.img || null;
}

/**
 * Rework grafico (R4): una texture grigia di assets/ fusa in overlay sopra il colore
 * già steso. Il grigio medio in overlay non cambia niente, quindi le palette dei
 * distretti, la notte e il bagnato restano quelle di prima; senza texture è un no-op.
 * Il pattern è ancorato all'origine del contesto: in coordinate di mondo due tile
 * o due tetti vicini proseguono la stessa trama senza cuciture.
 */
const PATTERNS = new WeakMap();
export function detail(g, name, x, y, w, h, alpha = 1) {
  const img = textureFor(name);
  if (!img) return false;
  let byName = PATTERNS.get(g);
  if (!byName) PATTERNS.set(g, (byName = new Map()));
  let pat = byName.get(name);
  if (!pat) byName.set(name, (pat = g.createPattern(img, 'repeat')));
  g.save();
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = alpha;
  g.fillStyle = pat;
  g.fillRect(x, y, w, h);
  g.restore();
  return true;
}

/**
 * La stessa mappa di dettaglio come strato nero/bianco con alfa, da stendere in
 * `source-over`. È un'approssimazione dell'overlay su un fondo di tono medio, e
 * serve dove si disegna a ogni frame (facciate, tetti): l'overlay a ogni muro
 * di ogni palazzo costava una decina di fps.
 */
const FLAT = new Map();
export function flatDetail(name, k = 0.5) {
  const key = `${name}:${k}`;
  if (FLAT.has(key)) return FLAT.get(key);
  const img = textureFor(name);
  let out = null;
  if (img) {
    out = document.createElement('canvas');
    out.width = img.width;
    out.height = img.height;
    const g = out.getContext('2d');
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, out.width, out.height);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const t = (px[i] - 128) / 128;
      // Lo schiarire pesa meno dello scurire: in overlay il bianco su un muro
      // di tono medio si nota il doppio del nero.
      const v = t < 0 ? 0 : 255;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = Math.min(255, Math.abs(t) * (t < 0 ? 1 : 0.6) * k * 255);
    }
    g.putImageData(d, 0, 0);
  }
  FLAT.set(key, out);
  return out;
}

/** Piano di un mobile visto dall'alto (`furni:<tipo>` nel manifesto), o null. */
export function topFor(type) {
  if (disabled) return null;
  return images.get(`furni:${type}`)?.img || null;
}

/**
 * Stende il mobile `img` sul rettangolo dato. L'immagine ha il lato lungo in
 * orizzontale (o in verticale, per tornelli e biglietterie): se il mobile è girato
 * dall'altra parte la si ruota di 90°. Con `tile` i mobili lunghi (scaffali,
 * banconi, cucine) ripetono il tratto lungo il lato lungo invece di stirarlo, e
 * se il mobile è più corto di un tratto se ne prende il centro: uno scaffale da
 * 200 px stirato da un disegno da 95 avrebbe le lattine larghe il doppio.
 * `flip` lo specchia; `shadow` disegna al suo posto la sagoma nera, per l'ombra.
 */
export function drawTop(g, img, x, y, w, h, tile = false, { flip = false, shadow = false } = {}) {
  const src = shadow ? silhouette(img) : img;
  g.save();
  g.translate(x, y);
  if (flip) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  if ((w >= h) !== (img.width >= img.height)) {
    g.translate(w, 0);
    g.rotate(Math.PI / 2);
    [w, h] = [h, w];
  }
  if (!tile) {
    g.drawImage(src, 0, 0, w, h);
  } else {
    const seg = img.width * (h / img.height);
    if (w < seg * 0.7) {
      const sw = img.width * (w / seg);
      g.drawImage(src, (img.width - sw) / 2, 0, sw, img.height, 0, 0, w, h);
    } else {
      const n = Math.max(1, Math.round(w / seg));
      for (let i = 0; i < n; i++) g.drawImage(src, (i * w) / n, 0, w / n, h);
    }
  }
  g.restore();
}

const SILHOUETTES = new WeakMap();
function silhouette(img) {
  let c = SILHOUETTES.get(img);
  if (!c) {
    c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    SILHOUETTES.set(img, c);
  }
  return c;
}
