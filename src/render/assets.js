// Assets drawn outside the game (graphics rework, stage R0). They are an addition to the
// procedural graphics, not a replacement: a key without a PNG stays with the generated sprite, and
// a PNG that doesn't arrive (network, missing file) does the same. So the game never
// breaks halfway through the rework, and `?procedurale` puts everything back as it was for comparison.
import { ASSETS } from '../../assets/manifest.js';

const images = new Map(); // prefix → { img, entry }
let disabled = false;

/**
 * Loads the whole manifest before `preloadSprites`: the sprite cache is
 * filled only once, so an image that arrived later would never be used.
 */
export async function loadAssets(timeoutMs = 8000) {
  disabled = new URLSearchParams(globalThis.location?.search || '').has('procedurale');
  if (disabled) return { loaded: 0, failed: 0 };
  let loaded = 0, failed = 0;
  const fetchImg = (src) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => { console.warn(`missing asset: ${src}`); resolve(null); };
    img.src = new URL(`../../assets/${src}`, import.meta.url).href;
  });
  // `paint` is the greyscale paint the game tints (vehicles): without it,
  // the asset comes out in the colour it was generated in.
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
 * The asset that replaces sprite `key`. Manifest entries are prefixes
 * (`veh:sedan:` covers every colour of the saloon): the longest one wins.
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

/** Terrain detail map (`tex:<name>` in the manifest), or null. */
export function textureFor(name) {
  if (disabled) return null;
  return images.get(`tex:${name}`)?.img || null;
}

/**
 * Graphics rework (R4): a grey texture from assets/ blended in overlay on top of the colour
 * already laid down. Mid grey in overlay changes nothing, so the district
 * palettes, night and wet surfaces stay as before; without a texture it is a no-op.
 * The pattern is anchored to the context origin: in world coordinates two adjacent tiles
 * or two adjacent roofs continue the same grain without seams.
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
 * The same detail map as a black/white layer with alpha, to lay down in
 * `source-over`. It approximates overlay on a mid-tone base, and
 * is used where things are drawn every frame (façades, roofs): overlay on every wall
 * of every building cost about ten fps.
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
      // Lightening weighs less than darkening: in overlay, white on a
      // mid-tone wall shows twice as much as black.
      const v = t < 0 ? 0 : 255;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = Math.min(255, Math.abs(t) * (t < 0 ? 1 : 0.6) * k * 255);
    }
    g.putImageData(d, 0, 0);
  }
  FLAT.set(key, out);
  return out;
}

/** Top-down plan of a piece of furniture (`furni:<type>` in the manifest), or null. */
export function topFor(type) {
  if (disabled) return null;
  return images.get(`furni:${type}`)?.img || null;
}

/**
 * Lays furniture `img` over the given rectangle. The image has its long side
 * horizontal (or vertical, for ticket gates and ticket offices): if the piece is turned
 * the other way it is rotated by 90°. With `tile`, long pieces (shelves,
 * counters, kitchens) repeat the stretch along the long side instead of stretching it, and
 * if the piece is shorter than one stretch its centre is taken: a 200 px shelf
 * stretched from a 95 px drawing would have cans twice as wide.
 * `flip` mirrors it; `shadow` draws the black silhouette in its place, for the shadow.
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
