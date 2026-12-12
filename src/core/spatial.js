// Fixed-cell spatial grid for proximity queries over a large world.
//
// Query counter, a single one for all grids: an object that sits in two grids
// (a building is both in `buildingGrid` and in `solidGrid`) carries a single `_gq`, and since
// every query has a never-seen-before number, the value left by another one never collides.
let queryStamp = 0;

export class SpatialGrid {
  constructor(width, height, cell = 256) {
    this.cell = cell;
    this.cols = Math.ceil(width / cell) + 1;
    this.rows = Math.ceil(height / cell) + 1;
    this.buckets = new Array(this.cols * this.rows);
    // Only things that inserted rectangles can appear in more than one cell, and only there is deduplication needed.
    this._multi = false;
  }

  _idx(cx, cy) {
    return cy * this.cols + cx;
  }

  _cellOf(v) {
    return Math.max(0, Math.floor(v / this.cell));
  }

  clear() {
    this.buckets.length = 0;
    this.buckets = new Array(this.cols * this.rows);
  }

  /** Inserts an object with x,y,w,h fields (world rectangle). */
  insertRect(obj) {
    // The field is born here, at generation, so all objects in a grid have the same
    // shape before the first query (adding it mid-game would change the hidden class).
    if (obj._gq === undefined) obj._gq = 0;
    this._multi = true;
    const x0 = Math.min(this.cols - 1, this._cellOf(obj.x));
    const y0 = Math.min(this.rows - 1, this._cellOf(obj.y));
    const x1 = Math.min(this.cols - 1, this._cellOf(obj.x + obj.w));
    const y1 = Math.min(this.rows - 1, this._cellOf(obj.y + obj.h));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const i = this._idx(cx, cy);
        (this.buckets[i] || (this.buckets[i] = [])).push(obj);
      }
    }
  }

  /**
   * Removes an object inserted with `insertRect`. The object must not have moved
   * in the meantime: the same cells as the insertion are recomputed. Needed by the
   * obstacles that are born and die at runtime (the roadblock barriers):
   * leaving them in the grid would mean invisible walls for the rest of the game.
   */
  removeRect(obj) {
    const x0 = Math.min(this.cols - 1, this._cellOf(obj.x));
    const y0 = Math.min(this.rows - 1, this._cellOf(obj.y));
    const x1 = Math.min(this.cols - 1, this._cellOf(obj.x + obj.w));
    const y1 = Math.min(this.rows - 1, this._cellOf(obj.y + obj.h));
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const b = this.buckets[this._idx(cx, cy)];
        if (!b) continue;
        const k = b.indexOf(obj);
        if (k >= 0) b.splice(k, 1);
      }
    }
  }

  /** Inserts a point object with x,y fields. */
  insertPoint(obj) {
    const cx = Math.min(this.cols - 1, this._cellOf(obj.x));
    const cy = Math.min(this.rows - 1, this._cellOf(obj.y));
    const i = this._idx(cx, cy);
    (this.buckets[i] || (this.buckets[i] = [])).push(obj);
  }

  /**
   * Unique objects touching the given rectangle.
   *
   * Deduplication used to be an object→query-number `Map`, written for every object of every
   * query (the biggest pure-JS item in a frame's profile, §5.45). Now it's an integer
   * on the object, and point-only grids (vehicles and pedestrians, rebuilt every frame) don't
   * deduplicate at all: an object sits in a single cell. The order of the results doesn't change.
   */
  queryRect(x, y, w, h, out = []) {
    out.length = 0;
    const x0 = Math.max(0, Math.min(this.cols - 1, this._cellOf(x)));
    const y0 = Math.max(0, Math.min(this.rows - 1, this._cellOf(y)));
    const x1 = Math.max(0, Math.min(this.cols - 1, this._cellOf(x + w)));
    const y1 = Math.max(0, Math.min(this.rows - 1, this._cellOf(y + h)));
    const buckets = this.buckets, cols = this.cols;
    if (this._multi) {
      const stamp = ++queryStamp;
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const b = buckets[cy * cols + cx];
          if (!b) continue;
          for (let k = 0; k < b.length; k++) {
            const o = b[k];
            if (o._gq === stamp) continue;
            o._gq = stamp;
            out.push(o);
          }
        }
      }
      return out;
    }
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const b = buckets[cy * cols + cx];
        if (!b) continue;
        for (let k = 0; k < b.length; k++) out.push(b[k]);
      }
    }
    return out;
  }

  queryCircle(cx, cy, r, out = []) {
    this.queryRect(cx - r, cy - r, r * 2, r * 2, out);
    return out;
  }
}

/** Dynamic grid, rebuilt every frame for moving entities. */
export class DynamicGrid extends SpatialGrid {
  constructor(width, height, cell) {
    super(width, height, cell);
    this._used = [];
  }

  /**
   * **Only the cells touched** last time are cleared, not the whole array.
   * While the world was a single city the cells were a couple of thousand and
   * reallocating them sixty times a second went unnoticed; on the unified map
   * there are tens of thousands per grid, and that reallocation alone was worth
   * more than half the frame rate.
   */
  rebuild(items) {
    for (let i = 0; i < this._used.length; i++) this.buckets[this._used[i]] = undefined;
    this._used.length = 0;
    for (const it of items) this.insertPoint(it);
  }

  insertPoint(obj) {
    const cx = Math.min(this.cols - 1, this._cellOf(obj.x));
    const cy = Math.min(this.rows - 1, this._cellOf(obj.y));
    const i = this._idx(cx, cy);
    let bucket = this.buckets[i];
    if (!bucket) {
      bucket = this.buckets[i] = [];
      this._used.push(i);
    }
    bucket.push(obj);
  }
}
