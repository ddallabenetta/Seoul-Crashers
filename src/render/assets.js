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
