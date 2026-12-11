// Shared canvas layout metrics. The UI is drawn in logical CSS pixels
// (the camera's view): every panel derives its safe rectangle from here,
// instead of guessing it from a desktop width. MobileControls stays
// optional because on devices without touch nothing must change.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function uiLayout(w, h, game = null) {
  const controls = !!game?.mobileControls?.active;
  const narrow = w < 700;
  const short = h < 500;
  const compact = controls || narrow || short;
  const portrait = h >= w;
  // Above the wide breakpoint the 22/64 px desktop rhythm stays exactly as it is.
  const safeX = compact ? clamp(Math.round(w * 0.045), 10, 28) : 22;
  const safeTop = compact ? clamp(Math.round(h * 0.035), 10, 24) : 22;
  // Touch controls take up the bottom corners: this free band keeps
  // hints, the weapon bar and panel footers from ending up under the fingers.
  const controlBottom = controls ? clamp(Math.round(h * (portrait ? 0.26 : 0.34)), 68, 142) : 0;
  const safeBottom = compact
    ? Math.max(12, controlBottom + (short ? 8 : 16))
    : 22;
  const scale = compact ? clamp(Math.min(w / 700, h / 500), 0.66, 1) : 1;
  return {
    w, h, narrow, short, compact, portrait, controls,
    safeX, safeTop, safeBottom, controlBottom,
    scale,
    usableW: Math.max(1, w - safeX * 2),
    usableH: Math.max(1, h - safeTop - safeBottom),
    // A panel can use almost the whole screen, keeping a
    // touchable margin. The same values also feed the pointer hit-tests.
    modalX: safeX,
    modalY: safeTop,
    modalW: Math.max(1, w - safeX * 2),
    modalH: Math.max(1, h - safeTop - safeBottom),
  };
}

export function insideRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function fitRect(w, h, maxW, maxH, aspect = 1) {
  let rw = Math.min(maxW, maxH * aspect);
  let rh = rw / aspect;
  if (rh > maxH) { rh = maxH; rw = rh * aspect; }
  return { x: (w - rw) / 2, y: (h - rh) / 2, w: rw, h: rh };
}

export function ellipsisText(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = String(text);
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}
