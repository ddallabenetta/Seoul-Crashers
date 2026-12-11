// Landmark disegnati a strati. Un monumento non è un parallelepipedo: è una pila di
// volumi (prismi, cilindri, tronchi rastremati) a quote diverse, ognuno proiettato con
// la stessa parallasse lineare dei palazzi (`camera.js`). Così la N Seoul Tower ha il
// fusto sottile e l'osservatorio largo, e il palazzo reale ha mura, porta e tetti hanok.
// La collisione resta il rettangolo dell'edificio: qui si decide solo cosa si vede.
import { PROJ } from './camera.js';

const TAU = Math.PI * 2;
// Luce da nord-ovest, come le facciate (`facadeGradient`) e il hillshade.
const LX = -0.62, LY = -0.78;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, k) {
  const [r, g, b] = hexRgb(hex);
  const c = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${c(r)},${c(g)},${c(b)})`;
}

// ---------------------------------------------------------------------------
// Primitive. Coordinate locali all'edificio (0..w, 0..h), quote in px di mondo.
// ---------------------------------------------------------------------------

function ngon(cx, cy, rx, ry, n, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * TAU;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}
function rectPts(x, y, w, h) {
  return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
}
function scalePts(pts, cx, cy, k, dx = 0, dy = 0) {
  return pts.map(([x, y]) => [cx + (x - cx) * k + dx, cy + (y - cy) * k + dy]);
}
/** Rettangolo con gli spigoli smussati: la pianta della Lotte World Tower. */
function chamfer(cx, cy, half, cut) {
  const a = half, c = half - cut;
  return [[cx - c, cy - a], [cx + c, cy - a], [cx + a, cy - c], [cx + a, cy + c],
    [cx + c, cy + a], [cx - c, cy + a], [cx - a, cy + c], [cx - a, cy - c]];
}

/**
 * Un volume: pianta in basso `lo` e in alto `hi` (stesso numero di vertici, in senso
 * orario a schermo), quote `z0`/`z1`. Le opzioni decorano facciate e copertura.
 */
function solid(lo, hi, z0, z1, wall, roof, o = {}) {
  return { lo, hi: hi || lo, z0, z1, wall, roof, ...o };
}
const prism = (pts, z0, z1, wall, roof, o) => solid(pts, null, z0, z1, wall, roof, o);
const cyl = (cx, cy, r, z0, z1, wall, roof, o = {}) =>
  solid(ngon(cx, cy, r, r, o.n || 18), null, z0, z1, wall, roof, { round: true, ...o });
const cone = (cx, cy, r0, r1, z0, z1, wall, roof, o = {}) =>
  solid(ngon(cx, cy, r0, r0, o.n || 18), ngon(cx, cy, r1, r1, o.n || 18), z0, z1, wall, roof, { round: true, ...o });

// ---------------------------------------------------------------------------
// I modelli. Ognuno riceve w e h dell'edificio e restituisce i suoi volumi; si
// costruiscono una volta sola per edificio.
// ---------------------------------------------------------------------------

const MODELS = {
  // N서울타워: piedistallo ottagonale, fusto, osservatorio a tre piani, antenna.
  nseoultower(w, h) {
    const cx = w / 2, cy = h / 2;
    const concrete = '#d9dcdf', grey = '#9aa1a9';
    return [[
      // La cima del Namsan: sul pendio i fianchi verdi del colle, in piano solo il piazzale.
      solid(ngon(cx, cy, w * 0.5, h * 0.5, 12, 0.26), ngon(cx, cy, w * 0.44, h * 0.44, 12, 0.26), 0, 2, '#4f7a3e', '#b9b3a6', { round: true, plaza: true, hill: true }),
      prism(ngon(cx, cy, w * 0.3, h * 0.3, 8, Math.PI / 8), 2, 24, '#7e8894', '#8f8a80', { glass: true, bands: 2, lit: 0.8 }),
      prism(ngon(cx, cy, w * 0.22, h * 0.22, 8, Math.PI / 8), 24, 40, '#a59f92', '#8f8a80', { bands: 1 }),
      cone(cx, cy, 15, 10.5, 40, 120, concrete, concrete),
      cyl(cx, cy, 10.5, 120, 318, concrete, concrete, { seams: 6 }),
      cone(cx, cy, 10.5, 24, 318, 334, grey, grey),
      cyl(cx, cy, 25, 334, 352, '#5d6b78', '#4a5560', { glass: true, bands: 2, lit: 1, litColor: '#ffd98a' }),
      cyl(cx, cy, 28, 352, 368, '#3c5b74', '#304a5f', { glass: true, bands: 3, lit: 1.2, litColor: '#9ee6ff' }),
      cone(cx, cy, 24, 15, 368, 380, '#c4c8cc', '#e8eaec', { cap: 'ring' }),
      cyl(cx, cy, 6.5, 380, 400, '#e9ecef', '#f3f4f5'),
      cyl(cx, cy, 3.6, 400, 418, '#d8433a', '#d8433a', { n: 10 }),
      cyl(cx, cy, 3.2, 418, 436, '#f1f1f1', '#f1f1f1', { n: 10 }),
      cyl(cx, cy, 2.8, 436, 452, '#d8433a', '#d8433a', { n: 10 }),
      cone(cx, cy, 2.2, 0.8, 452, 470, '#f1f1f1', '#ff4b4b', { n: 8, beacon: true }),
    ]];
  },

  // 롯데월드타워: podio del mall, fusto rastremato a spigoli smussati, corona a traliccio.
  lotteworldtower(w, h) {
    const cx = w / 2, cy = h / 2;
    const body = (z0, z1, k0, k1) => solid(chamfer(cx, cy, w * 0.36 * k0, w * 0.1 * k0), chamfer(cx, cy, w * 0.36 * k1, w * 0.1 * k1), z0, z1,
      '#7f97aa', '#a8bccb', { glass: true, bands: 7, seam: true, lit: 0.9 });
    return [[
      prism(rectPts(2, 2, w - 4, h - 4), 0, 34, '#8c97a1', '#6c7680', { glass: true, bands: 2, lit: 0.7 }),
      body(34, 190, 1, 0.86),
      body(190, 340, 0.86, 0.68),
      body(340, 470, 0.68, 0.46),
      solid(chamfer(cx, cy, w * 0.36 * 0.46, w * 0.1 * 0.46), chamfer(cx, cy, w * 0.07, w * 0.02), 470, 555,
        '#dfe7ee', '#ffffff', { lattice: true }),
    ]];
  },

  // 경복궁: mura, 광화문 a sud, cortile, 근정전 su due terrazze, 경회루 sullo stagno.
  gyeongbokgung(w, h) {
    const stone = '#bfb398', tile = '#3f4a44', red = '#8e3a2c';
    const parts = [];
    const t = 7;
    // Il palazzo sta su un basamento: sul pendio il muro di sostegno, in piano niente.
    parts.push(prism(rectPts(0, 0, w, h), 0, 0.5, '#9d927a', '#cbbf9f', { base: true, cap: 'gravel' }));
    parts.push(prism(rectPts(w * 0.06, h * 0.12, w * 0.24, h * 0.42), 0.5, 1, '#9d927a', '#3f7a8c', { base: true, cap: 'water' }));
    // Mura: quattro tratti, più bassi del resto e col coppo scuro in cima.
    const walls = [rectPts(0, 0, w, t), rectPts(0, h - t, w * 0.42, t), rectPts(w * 0.58, h - t, w * 0.42, t), rectPts(0, t, t, h - 2 * t), rectPts(w - t, t, t, h - 2 * t)];
    for (const p of walls) parts.push(prism(p, 0, 13, stone, tile, { tiles: true }));
    // 광화문: base di pietra con tre archi, padiglione a doppio tetto.
    const gw = w * 0.2, gx = (w - gw) / 2;
    parts.push([
      prism(rectPts(gx, h - 18, gw, 18), 0, 16, '#b4a88c', '#a59a7f', { arches: 3 }),
      prism(rectPts(gx + 6, h - 15, gw - 12, 12), 16, 26, red, tile, { columns: 7, hanok: true }),
      prism(rectPts(gx + 11, h - 13, gw - 22, 8), 26, 33, red, tile, { columns: 5, hanok: true }),
    ]);
    // 근정전: due terrazze di granito, sala grande a doppio tetto.
    const hx = w * 0.4, hy = h * 0.2, hw = w * 0.4, hh = h * 0.42;
    parts.push([
      prism(rectPts(hx, hy, hw, hh), 0, 4, '#d9d2c0', '#e1dbcb'),
      prism(rectPts(hx + 7, hy + 6, hw - 14, hh - 12), 4, 8, '#d9d2c0', '#e6e1d3'),
      prism(rectPts(hx + 14, hy + 12, hw - 28, hh - 24), 8, 26, red, tile, { columns: 9, hanok: true }),
      prism(rectPts(hx + 20, hy + 17, hw - 40, hh - 34), 26, 36, red, tile, { columns: 7, hanok: true }),
    ]);
    // Porta interna (근정문) e due corridoi coperti ai lati del cortile.
    parts.push(prism(rectPts(hx + hw * 0.3, h * 0.72, hw * 0.4, 12), 0, 20, red, tile, { columns: 5, hanok: true }));
    parts.push(prism(rectPts(w * 0.34, h * 0.14, 9, h * 0.66), 0, 14, red, tile, { columns: 8, hanok: true }));
    parts.push(prism(rectPts(w * 0.86, h * 0.14, 9, h * 0.66), 0, 14, red, tile, { columns: 8, hanok: true }));
    // 경회루: padiglione su pilastri di pietra in mezzo allo stagno.
    parts.push([
      prism(rectPts(w * 0.1, h * 0.2, w * 0.16, h * 0.26), 0, 10, '#c9c0aa', '#a59c86', { columns: 6 }),
      prism(rectPts(w * 0.11, h * 0.215, w * 0.14, h * 0.23), 10, 22, red, tile, { columns: 6, hanok: true }),
    ]);
    // Padiglioni minori dietro, verso nord.
    parts.push(prism(rectPts(w * 0.45, h * 0.05, w * 0.3, 11), 0, 18, red, tile, { columns: 7, hanok: true }));
    return parts;
  },

  // 동대문디자인플라자: un sasso d'alluminio, i bordi arrotondati e il tetto verde a chiazze.
  ddp(w, h) {
    const cx = w / 2, cy = h / 2;
    const blob = (k) => {
      const pts = [];
      const n = 30;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const r = 1 + 0.07 * Math.sin(2 * a + 0.8) + 0.05 * Math.sin(3 * a + 2.1);
        pts.push([cx + Math.cos(a) * (w / 2 - 3) * r * k, cy + Math.sin(a) * (h / 2 - 3) * r * k]);
      }
      return pts;
    };
    const metal = '#b8c0c8';
    return [[
      solid(blob(0.9), blob(0.97), 0, 10, metal, metal, { round: true, panels: true }),
      solid(blob(0.97), blob(0.97), 10, 44, metal, metal, { round: true, panels: true, lit: 0.5, litColor: '#e8f4ff' }),
      solid(blob(0.97), blob(0.8), 44, 56, '#c8ced5', '#ccd3da', { round: true, panels: true, cap: 'ddp' }),
    ]];
  },

  // 코엑스몰: lungo corpo vetrato con la volta dell'atrio e lo schermo LED d'angolo.
  coex(w, h) {
    return [[
      prism(rectPts(0, 0, w, h), 0, 30, '#55788d', '#8b959d', { glass: true, bands: 3, lit: 0.9, cap: 'roof' }),
      prism(rectPts(w * 0.08, h * 0.28, w * 0.84, h * 0.44), 30, 38, '#9fc1d4', '#a9cde0', { glass: true, cap: 'vault' }),
      prism(rectPts(w * 0.74, h * 0.62, w * 0.24, h * 0.36), 30, 62, '#2f3c46', '#3a4752', { screen: true }),
      prism(rectPts(w * 0.02, h * 0.04, w * 0.2, h * 0.3), 30, 44, '#55788d', '#6f7c86', { glass: true, bands: 1, cap: 'roof' }),
    ]];
  },

  // 서울시청: l'onda di vetro del palazzo nuovo dietro il municipio di pietra del 1926.
  cityhall(w, h) {
    const parts = [];
    const lo = [], hi = [];
    const n = 12;
    // Pianta: retro dritto, fronte (sud) curvo. In alto il fronte sporge di più: l'onda.
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = w * 0.08 + t * w * 0.84;
      lo.push([x, h * 0.62 - Math.sin(t * Math.PI) * h * 0.06]);
      hi.push([x, h * 0.68 + Math.sin(t * Math.PI) * h * 0.04 - (1 - t) * h * 0.1]);
    }
    // Ordine orario a schermo: nord-ovest, nord-est, poi il fronte da est a ovest.
    const L = [[w * 0.08, h * 0.04], [w * 0.92, h * 0.04], ...lo.slice().reverse()];
    const H = [[w * 0.08, h * 0.1], [w * 0.92, h * 0.1], ...hi.slice().reverse()];
    parts.push(solid(L, H, 0, 96, '#5f8aa3', '#6f97ae', { glass: true, bands: 9, lit: 1, curtain: true, cap: 'glassroof' }));
    // Municipio vecchio davanti, con la torretta dell'orologio.
    parts.push([
      prism(rectPts(w * 0.2, h * 0.7, w * 0.6, h * 0.26), 0, 24, '#c9b48e', '#5f6b6a', { stoneWin: true }),
      prism(rectPts(w * 0.44, h * 0.76, w * 0.12, h * 0.14), 24, 36, '#c9b48e', '#4e5a58'),
      cone(w * 0.5, h * 0.83, 6, 1.5, 36, 44, '#4f6b62', '#4f6b62', { n: 10 }),
    ]);
    return parts;
  },
};

/** I volumi dell'edificio, costruiti la prima volta che servono. */
function partsOf(b) {
  if (b._lmParts) return b._lmParts;
  const make = MODELS[b.model];
  b._lmParts = make ? make(b.w, b.h) : null;
  return b._lmParts;
}

export function hasLandmarkModel(b) {
  return !!(b.model && MODELS[b.model]);
}

// ---------------------------------------------------------------------------
// Disegno
// ---------------------------------------------------------------------------

/** Proiezione di un punto locale a quota z: la stessa dei palazzi, quota del terreno compresa. */
function projector(b, cam) {
  const elev = b.elev || 0;
  return (lx, ly, z) => {
    const x = b.x + lx, y = b.y + ly;
    const f = (z > 0 ? z + elev : 0) / PROJ;
    return [x + (x - cam.cx) * f, y + (y - cam.cy) * f];
  };
}

function pathPts(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function drawSolid(ctx, s, P, lamps, time) {
  const n = s.lo.length;
  const L = s.lo.map(([x, y]) => P(x, y, s.z0));
  const H = s.hi.map(([x, y]) => P(x, y, s.z1));
  // Facce laterali: visibili se il quadrilatero proiettato gira come la pianta.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a0 = L[i], b0 = L[j], b1 = H[j], a1 = H[i];
    const area = (b0[0] - a0[0]) * (a1[1] - a0[1]) - (b0[1] - a0[1]) * (a1[0] - a0[0])
      + (b1[0] - b0[0]) * (a1[1] - b0[1]) - (b1[1] - b0[1]) * (a1[0] - b0[0]);
    if (area <= 0) continue;
    const ex = s.lo[j][0] - s.lo[i][0], ey = s.lo[j][1] - s.lo[i][1];
    const el = Math.hypot(ex, ey) || 1;
    // Normale esterna (pianta oraria a schermo): (ey, -ex).
    const nx = ey / el, ny = -ex / el;
    const lit = nx * LX + ny * LY;
    ctx.fillStyle = shade(s.wall, 0.8 + 0.22 * lit);
    ctx.beginPath();
    ctx.moveTo(a0[0], a0[1]); ctx.lineTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(a1[0], a1[1]);
    ctx.closePath();
    ctx.fill();
    if (!s.round || s.panels) {
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    decorateFace(ctx, s, a0, b0, b1, a1, el, lamps, time, i);
  }
  // Copertura
  pathPts(ctx, H);
  ctx.fillStyle = s.roof;
  ctx.fill();
  if (!s.hanok) {
    ctx.strokeStyle = s.round ? 'rgba(0,0,0,0.25)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  decorateCap(ctx, s, H, P, lamps, time);
}

function decorateFace(ctx, s, a0, b0, b1, a1, len, lamps, time, idx) {
  const line = (t, color, wdt) => {
    const p = lerp2(a0, a1, t), q = lerp2(b0, b1, t);
    ctx.strokeStyle = color; ctx.lineWidth = wdt;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  };
  const vline = (u, color, wdt, t0 = 0, t1 = 1) => {
    const p = lerp2(lerp2(a0, b0, u), lerp2(a1, b1, u), t0), q = lerp2(lerp2(a0, b0, u), lerp2(a1, b1, u), t1);
    ctx.strokeStyle = color; ctx.lineWidth = wdt;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  };
  const quad = (u0, u1, t0, t1) => {
    const A = lerp2(lerp2(a0, b0, u0), lerp2(a1, b1, u0), t0), B = lerp2(lerp2(a0, b0, u1), lerp2(a1, b1, u1), t0);
    const C = lerp2(lerp2(a0, b0, u1), lerp2(a1, b1, u1), t1), D = lerp2(lerp2(a0, b0, u0), lerp2(a1, b1, u0), t1);
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(D[0], D[1]); ctx.closePath();
  };
  if (s.glass) {
    // Riflesso del cielo a metà faccia, poi le fasce dei solai.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    quad(0.15, 0.45, 0, 1); ctx.fill();
    const nb = s.bands || 3;
    for (let k = 1; k <= nb; k++) line(k / (nb + 1), 'rgba(10,18,26,0.35)', 0.9);
    if (s.curtain) for (let u = 0.1; u < 1; u += 0.1) vline(u, 'rgba(255,255,255,0.12)', 0.6);
  }
  if (s.seam) vline(0.5, 'rgba(255,255,255,0.4)', 1.1);
  if (s.seams && idx % 3 === 0) vline(0.5, 'rgba(0,0,0,0.12)', 0.8);
  if (s.bands && !s.glass) for (let k = 1; k <= s.bands; k++) line(k / (s.bands + 1), 'rgba(0,0,0,0.18)', 0.8);
  if (s.panels) {
    for (let k = 1; k < 4; k++) line(k / 4, 'rgba(60,70,80,0.25)', 0.6);
    for (let u = 0.25; u < 1; u += 0.5) vline(u, 'rgba(60,70,80,0.2)', 0.6);
  }
  if (s.columns) {
    // Colonne rosse con il fregio dipinto (단청) verde-azzurro sotto la gronda.
    ctx.fillStyle = '#3c8a78';
    quad(0, 1, 0.74, 1); ctx.fill();
    ctx.fillStyle = 'rgba(30,24,20,0.5)';
    quad(0.04, 0.96, 0.08, 0.7); ctx.fill();
    for (let k = 0; k <= s.columns; k++) vline(0.04 + (k / s.columns) * 0.92, '#a8432f', Math.max(1, len / s.columns / 5), 0, 0.76);
  }
  if (s.arches) {
    ctx.fillStyle = 'rgba(25,22,18,0.85)';
    for (let k = 0; k < s.arches; k++) {
      const u = (k + 0.5) / s.arches, hw = 0.11;
      quad(u - hw, u + hw, 0, 0.62); ctx.fill();
    }
  }
  if (s.stoneWin) {
    ctx.fillStyle = 'rgba(40,45,50,0.55)';
    for (let r = 0; r < 2; r++) for (let u = 0.06; u < 0.95; u += 0.09) { quad(u, u + 0.04, 0.18 + r * 0.38, 0.42 + r * 0.38); ctx.fill(); }
  }
  if (s.hill) {
    ctx.fillStyle = 'rgba(30,60,28,0.55)';
    for (let k = 0; k < 5; k++) { quad(0.1 + k * 0.18, 0.18 + k * 0.18, 0.15, 0.75); ctx.fill(); }
  }
  if (s.tiles) line(0.85, 'rgba(0,0,0,0.25)', 0.8);
  if (s.lattice) {
    // Corona aperta: solo i montanti, il vuoto lascia vedere il cielo.
    for (let u = 0; u <= 1.001; u += 0.25) vline(u, '#f4f7fa', 1.2);
    line(0.33, '#f4f7fa', 0.9); line(0.66, '#f4f7fa', 0.9);
  }
  if (s.screen) {
    // Lo schermo d'angolo: un'onda che scorre, giorno e notte.
    const ph = time * 0.9;
    const g = ctx.createLinearGradient(a0[0], a0[1], b1[0], b1[1]);
    g.addColorStop(0, `hsl(${(200 + ph * 40) % 360},85%,${55 + lamps * 10}%)`);
    g.addColorStop(0.5, `hsl(${(240 + ph * 40) % 360},80%,${40 + lamps * 15}%)`);
    g.addColorStop(1, `hsl(${(180 + ph * 40) % 360},90%,${60 + lamps * 10}%)`);
    ctx.fillStyle = g;
    quad(0.03, 0.97, 0.08, 0.95); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let k = 0; k < 6; k++) {
      const u = (k / 6 + ph * 0.07) % 1;
      quad(u * 0.9 + 0.03, u * 0.9 + 0.07, 0.15 + 0.5 * (0.5 + 0.5 * Math.sin(ph + k)), 0.9); ctx.fill();
    }
  }
  if (s.lit && lamps > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, lamps * s.lit * 0.55);
    ctx.fillStyle = s.litColor || '#ffcf7a';
    const nb = s.bands || 3;
    for (let k = 0; k <= nb; k++) {
      const t = (k + 0.25) / (nb + 1);
      quad(0.05, 0.95, t, t + 0.5 / (nb + 1)); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

function decorateCap(ctx, s, H, P, lamps, time) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of H) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  if (s.hanok) drawHanokRoof(ctx, { w: x1 - x0, h: y1 - y0, roofColor: s.roof }, x0, y0);
  if (s.cap === 'ring') {
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy, (x1 - x0) * 0.32, (y1 - y0) * 0.32, 0, 0, TAU); ctx.stroke();
  }
  if (s.plaza) {
    // Piazzale con la ringhiera dei lucchetti dell'amore, a colori.
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.8;
    pathPts(ctx, scalePts(H, cx, cy, 0.86)); ctx.stroke();
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU;
      ctx.fillStyle = ['#ff6b8a', '#ffd23f', '#6fd3ff', '#ff9a3d', '#b48cff'][i % 5];
      ctx.fillRect(cx + Math.cos(a) * (x1 - x0) * 0.44 - 0.8, cy + Math.sin(a) * (y1 - y0) * 0.44 - 0.8, 1.6, 1.6);
    }
  }
  if (s.cap === 'ddp') {
    // Tetto verde a chiazze e le linee dei pannelli che seguono la curva.
    ctx.save();
    pathPts(ctx, H); ctx.clip();
    ctx.fillStyle = 'rgba(96,140,84,0.75)';
    ctx.beginPath(); ctx.ellipse(cx - (x1 - x0) * 0.16, cy + (y1 - y0) * 0.05, (x1 - x0) * 0.2, (y1 - y0) * 0.22, 0.4, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + (x1 - x0) * 0.22, cy - (y1 - y0) * 0.12, (x1 - x0) * 0.12, (y1 - y0) * 0.14, -0.3, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(70,80,92,0.22)';
    ctx.lineWidth = 0.7;
    for (let k = 0.2; k < 1; k += 0.2) { pathPts(ctx, scalePts(H, cx, cy, k)); ctx.stroke(); }
    ctx.restore();
  }
  if (s.cap === 'gravel') {
    ctx.strokeStyle = 'rgba(120,108,84,0.22)';
    ctx.lineWidth = 0.6;
    for (let x = x0 + 6; x < x1; x += 9) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
  }
  if (s.cap === 'water') {
    ctx.strokeStyle = '#d6cdb5';
    ctx.lineWidth = 2;
    pathPts(ctx, H); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x0 + 4, y0 + 5, (x1 - x0) * 0.5, 1.5);
    ctx.fillRect(x0 + 8, y1 - 9, (x1 - x0) * 0.35, 1.5);
  }
  if (s.cap === 'roof') {
    // Tetto piano di un grande edificio: lucernari in fila e qualche macchina.
    ctx.fillStyle = 'rgba(150,200,225,0.35)';
    for (let x = x0 + 10; x < x1 - 16; x += 22) ctx.fillRect(x, y0 + (y1 - y0) * 0.12, 10, (y1 - y0) * 0.14);
    ctx.fillStyle = '#7d838b';
    for (let k = 0; k < 4; k++) ctx.fillRect(x0 + (x1 - x0) * (0.12 + k * 0.08), y1 - (y1 - y0) * 0.2, 9, 7);
  }
  if (s.cap === 'glassroof') {
    ctx.save();
    pathPts(ctx, H); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.7;
    for (let x = x0 - (y1 - y0); x < x1; x += 8) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x + (y1 - y0), y1); ctx.stroke(); }
    for (let x = x0; x < x1 + (y1 - y0); x += 8) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x - (y1 - y0), y1); ctx.stroke(); }
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }
  if (s.cap === 'vault') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.8;
    for (let x = x0 + 6; x < x1; x += 7) { ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x0, y0, x1 - x0, (y1 - y0) * 0.4);
  }
  if (s.beacon) {
    // Luce d'ostacolo rossa: lampeggia, di notte si vede da lontano.
    const on = (time % 1.6) < 0.8;
    if (on) {
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, TAU); ctx.fill();
      if (lamps > 0.02) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = lamps * 0.6;
        ctx.beginPath(); ctx.arc(cx, cy, 9, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
    }
  }
}

/** Disegna il landmark. Restituisce false se l'edificio non ha un modello. */
export function drawLandmark(ctx, b, cam, game) {
  const parts = partsOf(b);
  if (!parts) return false;
  const P = projector(b, cam);
  const lamps = game.dayCycle.light.lamps;
  const time = game.time || 0;
  for (const p of parts) if (p.base) drawSolid(ctx, p, P, lamps, time);
  // Ogni voce è un volume o una pila di volumi (in ordine dal basso): le voci si
  // disegnano dalla più lontana alla più vicina alla camera, come i palazzi.
  const order = b._lmOrder || (b._lmOrder = parts.filter((p) => !p.base).map((e) => {
    const stack = Array.isArray(e) ? e : [e];
    let cx = 0, cy = 0;
    for (const [x, y] of stack[0].lo) { cx += x; cy += y; }
    return { stack, cx: cx / stack[0].lo.length, cy: cy / stack[0].lo.length, d: 0 };
  }));
  for (const o of order) o.d = (b.x + o.cx - cam.cx) ** 2 + (b.y + o.cy - cam.cy) ** 2;
  order.sort((a, c) => c.d - a.d);
  for (const o of order) for (const s of o.stack) drawSolid(ctx, s, P, lamps, time);
  if (b.model === 'nseoultower' && lamps > 0.02) towerGlow(ctx, b, P, lamps, time);
  return true;
}

// Di notte la torre è illuminata dal basso: un velo colorato sul fusto, che cambia tinta piano.
function towerGlow(ctx, b, P, lamps, time) {
  const cx = b.w / 2, cy = b.h / 2;
  const a = P(cx, cy, 40), c = P(cx, cy, 330);
  const hue = (time * 6) % 360;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = lamps * 0.35;
  ctx.strokeStyle = `hsl(${hue},80%,60%)`;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

/**
 * Ombra del landmark: l'unione delle ombre dei suoi volumi. Un poligono per volume, tutti
 * nello stesso path, così le sovrapposizioni non scuriscono due volte.
 */
export function landmarkShadow(b, sun, hull) {
  const parts = partsOf(b);
  if (!parts) return null;
  if (b._lmShadow && b._lmSunKey === sun.key) return b._lmShadow;
  const elev = b.elev || 0;
  const out = [];
  for (const s of parts.flat()) {
    if (s.base && !(b.elev > 1)) continue;
    const pts = [];
    const z0 = s.z0 > 0 ? s.z0 + elev : 0, z1 = s.z1 + elev;
    for (const [x, y] of s.lo) pts.push({ x: b.x + x + sun.x * z0, y: b.y + y + sun.y * z0 });
    for (const [x, y] of s.hi) pts.push({ x: b.x + x + sun.x * z1, y: b.y + y + sun.y * z1 });
    out.push(hull(pts));
  }
  b._lmShadow = out;
  b._lmSunKey = sun.key;
  return out;
}

/**
 * Tetto hanok: falde a coppi, colmo chiaro con le due teste. Sta qui perché lo usano
 * sia le case (`scene.js`) sia i padiglioni dei palazzi reali.
 */
export function drawHanokRoof(ctx, b, rx, ry) {
  const o = 5;
  const along = b.w >= b.h;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(rx - o + 2, ry - o + 3, b.w + o * 2, b.h + o * 2);
  ctx.fillStyle = b.roofColor;
  ctx.beginPath();
  ctx.roundRect(rx - o, ry - o, b.w + o * 2, b.h + o * 2, 6);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(rx - o, ry - o, b.w + o * 2, b.h + o * 2, 6);
  ctx.clip();
  ctx.lineWidth = 1.4;
  const len = along ? b.w + o * 2 : b.h + o * 2;
  for (let t = 3; t < len; t += 4.5) {
    ctx.strokeStyle = (t / 4.5) % 2 < 1 ? 'rgba(0,0,0,0.28)' : 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    if (along) { ctx.moveTo(rx - o + t, ry - o); ctx.lineTo(rx - o + t, ry + b.h + o); }
    else { ctx.moveTo(rx - o, ry - o + t); ctx.lineTo(rx + b.w + o, ry - o + t); }
    ctx.stroke();
  }
  // Falde: quella verso il sole più chiara.
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  if (along) ctx.fillRect(rx - o, ry - o, b.w + o * 2, b.h / 2 + o);
  else ctx.fillRect(rx - o, ry - o, b.w / 2 + o, b.h + o * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(rx - o, ry - o, b.w + o * 2, b.h + o * 2, 6);
  ctx.stroke();
  const cx = rx + b.w / 2;
  const cy = ry + b.h / 2;
  const half = (along ? b.w : b.h) / 2 - 2;
  ctx.fillStyle = '#d8d4c8';
  if (along) ctx.fillRect(cx - half, cy - 2.5, half * 2, 5);
  else ctx.fillRect(cx - 2.5, cy - half, 5, half * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  if (along) ctx.fillRect(cx - half, cy + 1.5, half * 2, 1);
  else ctx.fillRect(cx + 1.5, cy - half, 1, half * 2);
  ctx.fillStyle = '#e8e4d8';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    if (along) ctx.arc(cx + s * half, cy, 3.6, 0, 6.2832);
    else ctx.arc(cx, cy + s * half, 3.6, 0, 6.2832);
    ctx.fill();
  }
}
