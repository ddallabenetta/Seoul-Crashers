// A patrol boat's route: a coarse water grid and a breadth-first search.
//
// Patrol boats (§5.5) used to chase **in a straight line**, and that was fine on the Han: a river three hundred
// pixels wide has nothing in the middle. On the Busan coast (§5.41) the straight line crosses peninsulas, piers and
// Yeongdo island, and the hull gets stuck against the shore while the player gets away: an M10 test
// with the real police (§5.43) measured patrol boats 1300 px away after ten seconds. T9d had tested
// boats under the bridge, not **chasing** boats.
//
// What is here is not strategy-game pathfinding: it is the smallest thing that tells a
// boat **which way to turn** when the straight line is half over land. The grid is 96 px (a
// boat is 34 wide), a cell is water only if its centre and four sides are — no routes that
// brush the shore — and bridge piers (`city.pylons`) close it off with a margin. It is recomputed
// every half second per hull, and costs one search over ~5000 cells.
//
// **It does not replace steering**: `police.driveBoat` keeps aiming at the player when the line is
// clear, and follows the point it gets from here when it isn't. Anti-stuck, shooting and distances are
// the same as ever.

const CELL = 96;
/** A cell is free only if the water reaches this distance from its centre, in all four directions. */
const SIDE = 34;
/** Around a pier the grid is closed by this margin. */
const PYLON_MARGIN = 60;

export class BoatNav {
  constructor(city) {
    this.city = city;
    this.grids = new Map();
    this.prev = null;
    this.queue = null;
  }

  wet(x, y) {
    const c = this.city;
    return c.isNavigable ? c.isNavigable(x, y) : c.isWater(x, y);
  }

  /** An area's grid, built **the first time it is needed** and then kept. */
  grid(area) {
    const key = area ? area.id : '*';
    let g = this.grids.get(key);
    if (g) return g;
    const x0 = area ? area.x0 : 0;
    const y0 = area ? area.y0 : 0;
    const x1 = area ? area.x1 : this.city.w;
    const y1 = area ? area.y1 : this.city.h;
    const W = Math.max(1, Math.ceil((x1 - x0) / CELL));
    const H = Math.max(1, Math.ceil((y1 - y0) / CELL));
    const ok = new Uint8Array(W * H);
    const pylons = this.city.pylons || [];
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const cx = x0 + i * CELL + CELL / 2;
        const cy = y0 + j * CELL + CELL / 2;
        if (!this.wet(cx, cy)) continue;
        if (!this.wet(cx - SIDE, cy) || !this.wet(cx + SIDE, cy) || !this.wet(cx, cy - SIDE) || !this.wet(cx, cy + SIDE)) continue;
        let blocked = false;
        for (const p of pylons) {
          if (cx > p.x - PYLON_MARGIN && cx < p.x + p.w + PYLON_MARGIN && cy > p.y - PYLON_MARGIN && cy < p.y + p.h + PYLON_MARGIN) { blocked = true; break; }
        }
        if (!blocked) ok[j * W + i] = 1;
      }
    }
    g = { x0, y0, W, H, ok };
    this.grids.set(key, g);
    return g;
  }

  /** Clear water along the segment, with some room on the sides: the boat is not a point. */
  clear(x0, y0, x1, y1, side = 26) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1) return true;
    const nx = -dy / len;
    const ny = dx / len;
    const n = Math.ceil(len / 32);
    const pylons = this.city.pylons || [];
    for (let i = 1; i <= n; i++) {
      const x = x0 + (dx * i) / n;
      const y = y0 + (dy * i) / n;
      if (!this.wet(x, y) || !this.wet(x + nx * side, y + ny * side) || !this.wet(x - nx * side, y - ny * side)) return false;
      for (const p of pylons) {
        if (x > p.x - 30 && x < p.x + p.w + 30 && y > p.y - 30 && y < p.y + p.h + 30) return false;
      }
    }
    return true;
  }

  /** The free cell nearest to (x, y): the one it is in, or the first in a ring around it. */
  cellNear(g, x, y) {
    const ci = Math.min(g.W - 1, Math.max(0, Math.floor((x - g.x0) / CELL)));
    const cj = Math.min(g.H - 1, Math.max(0, Math.floor((y - g.y0) / CELL)));
    if (g.ok[cj * g.W + ci]) return cj * g.W + ci;
    for (let r = 1; r <= 8; r++) {
      let best = -1;
      let bd = Infinity;
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const i = ci + di;
          const j = cj + dj;
          if (i < 0 || j < 0 || i >= g.W || j >= g.H || !g.ok[j * g.W + i]) continue;
          const d = di * di + dj * dj;
          if (d < bd) { bd = d; best = j * g.W + i; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  /**
   * The point to turn towards to get from (fx, fy) to (tx, ty) **by water**: the furthest of the
   * next route points visible in a straight line. `null` if there is no route (a closed lake, a
   * player on the shore): then the boat does what it used to, and gets stuck as before.
   */
  way(area, fx, fy, tx, ty) {
    const g = this.grid(area);
    const a = this.cellNear(g, fx, fy);
    const b = this.cellNear(g, tx, ty);
    if (a < 0 || b < 0) return null;
    const n = g.W * g.H;
    if (!this.prev || this.prev.length < n) { this.prev = new Int32Array(n); this.queue = new Int32Array(n); }
    const prev = this.prev;
    const q = this.queue;
    prev.fill(-2, 0, n);
    prev[a] = -1;
    let head = 0;
    let tail = 0;
    q[tail++] = a;
    let found = a === b;
    while (head < tail && !found) {
      const cur = q[head++];
      const ci = cur % g.W;
      const cj = (cur - ci) / g.W;
      for (let dj = -1; dj <= 1 && !found; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const i = ci + di;
          const j = cj + dj;
          if (i < 0 || j < 0 || i >= g.W || j >= g.H) continue;
          const nx = j * g.W + i;
          if (!g.ok[nx] || prev[nx] !== -2) continue;
          // No diagonals cutting a corner of land: the boat would get stuck there.
          if (di && dj && (!g.ok[cj * g.W + i] || !g.ok[j * g.W + ci])) continue;
          prev[nx] = cur;
          if (nx === b) { found = true; break; }
          q[tail++] = nx;
        }
      }
    }
    if (!found) return null;
    const path = [];
    for (let c = b; c >= 0; c = prev[c]) path.push(c);
    path.reverse();
    const pt = (c) => ({ x: g.x0 + (c % g.W) * CELL + CELL / 2, y: g.y0 + Math.floor(c / g.W) * CELL + CELL / 2 });
    let pick = path.length > 1 ? 1 : 0;
    for (let k = Math.min(path.length - 1, 10); k > 0; k--) {
      const p = pt(path[k]);
      if (this.clear(fx, fy, p.x, p.y)) { pick = k; break; }
    }
    return pt(path[pick]);
  }
}
