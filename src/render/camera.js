// 2.5D camera: follows the target, looks ahead based on speed, shakes.
// EYE is the observer's virtual height: it governs the strength of the parallax
// with which buildings “open up” towards the edge of the screen.
import { clamp, damp } from '../core/math.js';

// Projection divisor: the lower it is, the more volumes “open up” towards the edges.
// Linear in height (not perspective) so façades stay parallelograms
// and can be textured with an affine transform.
export const PROJ = 880;

// Light direction (shadows towards the south-east) and shadow length. It lives here, and
// not in scene.js, because the terrain hillshade in ground.js uses it too.
export const SUN = { x: 0.5, y: 0.66, scale: 0.42 };

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 1;
    this.targetZoom = 1;
    this.viewW = 1280;
    this.viewH = 720;
    this.dpr = 1;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    // Seconds of zoom **lock**: while it runs, nobody else can change
    // the framing (see `holdZoom`).
    this.zoomHold = 0;
    this._t = 0;
  }

  resize(w, h) {
    this.viewW = w;
    this.viewH = h;
  }

  snapTo(x, y) {
    this.x = x;
    this.y = y;
  }

  addShake(amount) {
    this.shake = Math.min(30, this.shake + amount);
  }

  /** target: {x, y, vx, vy}. lead scales the look-ahead with speed. */
  follow(target, dt, lead = 0.34) {
    this._t += dt;
    const tx = target.x + (target.vx || 0) * lead;
    const ty = target.y + (target.vy || 0) * lead;
    this.x = damp(this.x, tx, 0.11, dt);
    this.y = damp(this.y, ty, 0.11, dt);
    if (this.zoomHold > 0) this.zoomHold = Math.max(0, this.zoomHold - dt);
    this.zoom = damp(this.zoom, this.targetZoom, 0.22, dt);

    if (this.shake > 0.05) {
      this.shake = Math.max(0, this.shake - dt * 34);
      const a = this._t * 47;
      this.shakeX = Math.sin(a) * this.shake * 0.6 + Math.sin(a * 2.3) * this.shake * 0.4;
      this.shakeY = Math.cos(a * 1.7) * this.shake * 0.6 + Math.cos(a * 3.1) * this.shake * 0.4;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shake = 0;
    }
  }

  get cx() { return this.x + this.shakeX; }
  get cy() { return this.y + this.shakeY; }

  /** Applies the world->screen transform to the context (DPR included). */
  apply(ctx) {
    const z = this.zoom * this.dpr;
    ctx.setTransform(z, 0, 0, z, -this.cx * z + (this.viewW * this.dpr) / 2, -this.cy * z + (this.viewH * this.dpr) / 2);
  }

  /** Transform for the UI: coordinates in CSS pixels. */
  applyUI(ctx) {
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  worldToScreen(wx, wy) {
    const z = this.zoom;
    return {
      x: (wx - this.cx) * z + this.viewW / 2,
      y: (wy - this.cy) * z + this.viewH / 2,
    };
  }

  screenToWorld(sx, sy) {
    const z = this.zoom;
    return {
      x: (sx - this.viewW / 2) / z + this.cx,
      y: (sy - this.viewH / 2) / z + this.cy,
    };
  }

  /** Visible world rectangle, with a margin in world pixels. */
  bounds(pad = 0) {
    const hw = this.viewW / (2 * this.zoom) + pad;
    const hh = this.viewH / (2 * this.zoom) + pad;
    return { x: this.cx - hw, y: this.cy - hh, w: hw * 2, h: hh * 2 };
  }

  /** Projection factor for a height z: offset = (p - cam) * factor. */
  projFactor(z) {
    return z / PROJ;
  }

  setZoomTarget(z) {
    // Whoever drives or shoulders a rifle rewrites the target **every
    // frame** (`player.update`): without this line a scene cannot hold
    // a framing for even half a second.
    if (this.zoomHold > 0) return;
    this.targetZoom = clamp(z, 0.45, 2.2);
  }

  /**
   * Framing decided by a scene, for a while. It's the top of the crane in M4: from
   * up there you must see how big the port is, and the only way to show it
   * without a walkable height is to widen the camera and not let it close again.
   */
  holdZoom(z, seconds) {
    this.zoomHold = 0;
    this.setZoomTarget(z);
    this.zoomHold = Math.max(0, seconds);
  }

  releaseZoom() {
    this.zoomHold = 0;
  }
}
