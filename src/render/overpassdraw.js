// The volume of an overpass (§5.53): embankment ramps, a deck above the
// road below, piers and parapets. The terrain doesn't paint it (the upper
// road has a hole there, `splitAround`): it is an object as tall as a building, and it is
// projected with the same linear rule in z.
import { PROJ } from './camera.js';

const FASCIA = 9;      // deck thickness seen from the side
const PARAPET = 5;     // parapet height above the road surface

export function overpassesIn(list, view, out) {
  out.length = 0;
  if (!list) return out;
  for (const ov of list) {
    if (ov.x1 < view.x || ov.x0 > view.x + view.w || ov.y1 < view.y || ov.y0 > view.y + view.h) continue;
    out.push(ov);
  }
  return out;
}

// Left and right edges of each sample, with the height of the wall's base.
function edges(ov) {
  if (ov.edgeCache) return ov.edgeCache;
  const L = [], R = [];
  const lowerD = (x, y) => {
    let bd = Infinity;
    const pts = ov.lower;
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const ex = b.x - a.x, ey = b.y - a.y;
      const l2 = ex * ex + ey * ey || 1;
      let t = ((x - a.x) * ex + (y - a.y) * ey) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      bd = Math.min(bd, (a.x + ex * t - x) ** 2 + (a.y + ey * t - y) ** 2);
    }
    return Math.sqrt(bd);
  };
  for (const p of ov.pts) {
    for (const [arr, sg] of [[L, -1], [R, 1]]) {
      const x = p.x + p.nx * ov.hw * sg, y = p.y + p.ny * ov.hw * sg;
      // Above the road below, the wall is only the deck band: you pass underneath.
      const open = lowerD(x, y) < ov.lowerHalf;
      arr.push({ x, y, h: p.h, base: open ? Math.max(0, p.h - FASCIA) : 0 });
    }
  }
  return (ov.edgeCache = { L, R });
}

export function drawOverpassShadow(ctx, ov, sun, shade) {
  const { L, R } = edges(ov);
  ctx.save();
  // It is dark under a bridge at any hour: without this band, with the camera
  // above the junction, the overpass read as an at-grade junction.
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.beginPath();
  let on = false;
  // Only where the road passes underneath: beside the ramp it is embankment, and there it would be a stain.
  const open = (i) => L[i].base > 0 || R[i].base > 0;
  for (let i = 0; i < ov.pts.length; i++) {
    const p = ov.pts[i];
    if (!open(i)) continue;
    const x = p.x - p.nx * (ov.hw + 20), y = p.y - p.ny * (ov.hw + 20);
    if (on) ctx.lineTo(x, y); else { ctx.moveTo(x, y); on = true; }
  }
  for (let i = ov.pts.length - 1; i >= 0; i--) {
    const p = ov.pts[i];
    if (!open(i)) continue;
    ctx.lineTo(p.x + p.nx * (ov.hw + 20), p.y + p.ny * (ov.hw + 20));
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(0,0,0,${(shade * 0.9).toFixed(3)})`;
  ctx.beginPath();
  L.forEach((p, i) => (i ? ctx.lineTo(p.x + sun.x * p.h, p.y + sun.y * p.h) : ctx.moveTo(p.x + sun.x * p.h, p.y + sun.y * p.h)));
  for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i].x + sun.x * R[i].h, R[i].y + sun.y * R[i].h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawOverpass(ctx, ov, cam) {
  const cx = cam.cx, cy = cam.cy;
  const PX = (x, z) => x + (x - cx) * z / PROJ;
  const PY = (y, z) => y + (y - cy) * z / PROJ;
  const { L, R } = edges(ov);
  ctx.save();
  ctx.lineJoin = 'round';

  // Piers: two columns per station, before everything else (they sit underneath).
  for (const pr of ov.piers) {
    const k = Math.max(0, Math.min(ov.pts.length - 1, Math.round((pr.s - ov.s0) / (ov.pts[1].s - ov.pts[0].s))));
    const p = ov.pts[k];
    for (const sg of [-0.55, 0.55]) {
      const x = p.x + p.nx * ov.hw * sg, y = p.y + p.ny * ov.hw * sg;
      const top = pr.h - FASCIA;
      ctx.strokeStyle = '#6d6a64';
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(PX(x, top), PY(y, top));
      ctx.stroke();
      ctx.strokeStyle = '#8f8b83';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(x - 2, y - 2);
      ctx.lineTo(PX(x, top) - 2, PY(y, top) - 2);
      ctx.stroke();
    }
  }

  // Walls: one quad per stretch, from the base up to the height. Only the ones
  // facing the centre of the screen are visible; the others end up under the surface.
  const wall = (arr, light) => {
    for (let i = 0; i < arr.length - 1; i++) {
      const a = arr[i], b = arr[i + 1];
      if (a.h < 0.5 && b.h < 0.5) continue;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(PX(a.x, a.base), PY(a.y, a.base));
      ctx.lineTo(PX(b.x, b.base), PY(b.y, b.base));
      ctx.lineTo(PX(b.x, b.h), PY(b.y, b.h));
      ctx.lineTo(PX(a.x, a.h), PY(a.y, a.h));
      ctx.closePath();
      ctx.fill();
    }
  };
  wall(L, '#7d7a73');
  wall(R, '#8a867e');

  // Road surface, with a dark halo around it that sets it apart from what lies underneath.
  ctx.fillStyle = '#383b41';
  ctx.beginPath();
  L.forEach((p, i) => (i ? ctx.lineTo(PX(p.x, p.h), PY(p.y, p.h)) : ctx.moveTo(PX(p.x, p.h), PY(p.y, p.h))));
  for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(PX(R[i].x, R[i].h), PY(R[i].y, R[i].h));
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fill();

  // Expansion joints where the deck rests on the abutments.
  ctx.strokeStyle = 'rgba(20,20,22,0.7)';
  ctx.lineWidth = 3;
  for (const sj of [ov.sc - ov.half, ov.sc + ov.half]) {
    const k = Math.max(0, Math.min(ov.pts.length - 1, Math.round((sj - ov.s0) / (ov.pts[1].s - ov.pts[0].s))));
    const a = L[k], b = R[k];
    ctx.beginPath();
    ctx.moveTo(PX(a.x, a.h), PY(a.y, a.h));
    ctx.lineTo(PX(b.x, b.h), PY(b.y, b.h));
    ctx.stroke();
  }

  // Markings as on the provincial road: a dashed yellow centre line and edges.
  const line = (off, style, width, dash) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash ? [22, 18] : []);
    ctx.beginPath();
    ov.pts.forEach((p, i) => {
      const x = PX(p.x + p.nx * off, p.h), y = PY(p.y + p.ny * off, p.h);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    });
    ctx.stroke();
  };
  if (ov.arterial) {
    line(-2.5, 'rgba(226,186,60,0.85)', 2, false);
    line(2.5, 'rgba(226,186,60,0.85)', 2, false);
  } else {
    line(0, 'rgba(226,186,60,0.8)', 2, true);
  }
  line(-ov.hw + 7, 'rgba(240,242,246,0.4)', 1.4, false);
  line(ov.hw - 7, 'rgba(240,242,246,0.4)', 1.4, false);
  ctx.setLineDash([]);

  // Parapets: a pale kerb just above the surface, where the ramp leaves the ground.
  const parapet = (arr) => {
    ctx.beginPath();
    let on = false;
    for (const p of arr) {
      if (p.h < 6) { on = false; continue; }
      const z = p.h + PARAPET;
      if (on) ctx.lineTo(PX(p.x, z), PY(p.y, z));
      else { ctx.moveTo(PX(p.x, z), PY(p.y, z)); on = true; }
    }
    ctx.stroke();
  };
  ctx.strokeStyle = '#4f4c47';
  ctx.lineWidth = 8;
  parapet(L);
  parapet(R);
  ctx.strokeStyle = '#cfcabe';
  ctx.lineWidth = 4.5;
  parapet(L);
  parapet(R);
  ctx.restore();
}
