// City map: full screen from the M key or the pause menu, and in a
// box as a preview in the menu. It opens on the neighbourhood you are in, with the
// tiled map (`world/maptiles.js`) handling zoom; zooming out takes you to
// the whole of Korea. Navigation waypoints are placed on it (`world/waypoints.js`).
import { DISTRICTS } from '../world/districts.js';
import { clamp, PX_PER_M } from '../core/math.js';
import { VEHICLE_TYPES } from '../render/sprites.js';
import { roundPath, drawRoutePath, drawMissionPin, fmtDistance } from './hud.js';
import { uiLayout, ellipsisText } from './layout.js';
import { MAX_WAYPOINTS } from '../world/waypoints.js';

// How much city is visible on opening: world px over the geometric mean of the two sides,
// so a phone in portrait opens neither too close nor too far.
const OPEN_SPAN = 2600;
const MAX_SCALE = 1.7;
const HOLD_S = 0.55;
const FONT = 'system-ui, "Apple SD Gothic Neo", sans-serif';

export class MapView {
  constructor(city, tiles) {
    this.city = city;
    this.tiles = tiles;
    this.open = false;
    this.cx = 0;
    this.cy = 0;
    this.scale = 0.4;
    this.legend = true;
    this.drag = null;
    this.hoverWp = null;
    this.pressT = 0;
  }

  set open(v) {
    if (v && !this._open) this._reset = true;
    this._open = v;
  }
  get open() { return this._open; }

  toggle() {
    this.open = !this.open;
  }

  minScale(w, h) {
    return Math.min(w / this.city.w, h / this.city.h) * 0.92;
  }

  /** Reopens centred on the player, at neighbourhood scale. */
  recenter(game, w, h) {
    this.cx = game.player.x;
    this.cy = game.player.y;
    this.scale = clamp(Math.sqrt(w * h) / OPEN_SPAN, this.minScale(w, h), MAX_SCALE);
  }

  toWorld(sx, sy, w, h) {
    return { x: this.cx + (sx - w / 2) / this.scale, y: this.cy + (sy - h / 2) / this.scale };
  }

  zoomAt(k, sx, sy, w, h) {
    const before = this.toWorld(sx, sy, w, h);
    this.scale = clamp(this.scale * k, this.minScale(w, h), MAX_SCALE);
    const after = this.toWorld(sx, sy, w, h);
    this.cx += before.x - after.x;
    this.cy += before.y - after.y;
  }

  /** The centre stays inside the map; when the whole map fits on screen, it is centred. */
  clampCenter(w, h) {
    const hw = w / 2 / this.scale;
    const hh = h / 2 / this.scale;
    const W = this.city.w;
    const H = this.city.h;
    this.cx = clamp(this.cx, Math.min(hw * 0.4, W / 2), Math.max(W - hw * 0.4, W / 2));
    this.cy = clamp(this.cy, Math.min(hh * 0.4, H / 2), Math.max(H - hh * 0.4, H / 2));
    if (hw * 2 >= W) this.cx = W / 2;
    if (hh * 2 >= H) this.cy = H / 2;
  }

  /** The point under the cursor, searched in screen px rather than world px. */
  pinAt(game, sx, sy, w, h) {
    const wps = game.waypoints;
    if (!wps) return null;
    const at = this.toWorld(sx, sy, w, h);
    return wps.near(at.x, at.y, 16 / this.scale);
  }

  toggleWaypoint(game, sx, sy, w, h) {
    const wps = game.waypoints;
    if (!wps) return;
    const hit = this.pinAt(game, sx, sy, w, h);
    if (hit) {
      wps.remove(hit.n);
      game.audio?.ui('close');
      return;
    }
    const at = this.toWorld(sx, sy, w, h);
    if (wps.full) {
      game.hud?.toast(`${MAX_WAYPOINTS} waypoints at most: remove one with the right button`, 2.6);
      game.audio?.ui('deny');
      return;
    }
    wps.add(clamp(at.x, 0, this.city.w), clamp(at.y, 0, this.city.h));
    game.audio?.ui('ok');
  }

  update(dt, game) {
    if (!this.open) return;
    const input = game.input;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    if (this._reset) {
      this._reset = false;
      this.recenter(game, w, h);
      this.drag = null;
    }
    const mx = input.mouse.x;
    const my = input.mouse.y;
    if (input.mouse.wheel) this.zoomAt(input.mouse.wheel > 0 ? 0.84 : 1.19, mx, my, w, h);

    // Keyboard: WASD and arrows pan, + and − zoom around the centre.
    const pan = 620 * dt / this.scale;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) this.cx -= pan;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) this.cx += pan;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) this.cy -= pan;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) this.cy += pan;
    if (input.isDown('Equal') || input.isDown('NumpadAdd') || input.isDown('KeyE')) this.zoomAt(1 + 1.6 * dt, w / 2, h / 2, w, h);
    if (input.isDown('Minus') || input.isDown('NumpadSubtract') || input.isDown('KeyQ')) this.zoomAt(1 / (1 + 1.6 * dt), w / 2, h / 2, w, h);
    if (input.wasPressed('KeyC')) this.recenter(game, w, h);
    if (input.wasPressed('KeyL')) this.legend = !this.legend;
    if (input.wasPressed('Backspace') || input.wasPressed('Delete')) {
      const wp = this.hoverWp || game.waypoints?.active();
      if (wp) { game.waypoints.remove(wp.n); game.audio?.ui('close'); }
    }

    // Dragging pans; a still click on a point activates it; holding down
    // (the right button for those without a mouse) places or removes a point.
    if (input.mouse.pressed) {
      this.drag = { x: mx, y: my, lx: mx, ly: my, moved: 0, t: 0, held: false };
    }
    if (this.drag && input.mouse.down) {
      const d = this.drag;
      d.moved += Math.abs(mx - d.lx) + Math.abs(my - d.ly);
      this.cx -= (mx - d.lx) / this.scale;
      this.cy -= (my - d.ly) / this.scale;
      d.lx = mx;
      d.ly = my;
      d.t += dt;
      if (!d.held && d.moved < 10 && d.t > HOLD_S) {
        d.held = true;
        this.toggleWaypoint(game, d.x, d.y, w, h);
      }
    }
    if (this.drag && !input.mouse.down) {
      const d = this.drag;
      this.drag = null;
      if (!d.held && d.moved < 6) {
        const hit = this.pinAt(game, d.x, d.y, w, h);
        if (hit) {
          game.waypoints.select(hit.n);
          game.audio?.ui('ok');
        } else if (this.missionAt(game, d.x, d.y, w, h) && game.waypoints?.activeN) {
          // The mission diamond takes the navigator back.
          game.waypoints.activeN = 0;
          game.audio?.ui('ok');
        }
      }
    }
    if (input.mouse.rightPressed) this.toggleWaypoint(game, mx, my, w, h);
    this.hoverWp = this.pinAt(game, mx, my, w, h);
    this.clampCenter(w, h);
    // The world is frozen, but a point placed now must get its route at once.
    game.route?.update(0, game);
  }

  missionAt(game, sx, sy, w, h) {
    const at = this.toWorld(sx, sy, w, h);
    return (game.markers || []).some((mk) => Math.hypot(mk.x - at.x, mk.y - at.y) < 16 / this.scale);
  }

  /** Pause menu preview: a box on the neighbourhood, with no controls. */
  drawPanel(ctx, game, x, y, size, opts = {}) {
    const scale = opts.scale ?? Math.max(size / 2600, this.minScale(size, size));
    ctx.save();
    roundPath(ctx, x, y, size, size, 10);
    ctx.clip();
    this.drawMap(ctx, game, x, y, size, size, game.player.x, game.player.y, scale, { compact: true });
    ctx.restore();
    ctx.strokeStyle = 'rgba(235,240,250,0.22)';
    ctx.lineWidth = 1.5;
    roundPath(ctx, x, y, size, size, 10);
    ctx.stroke();
  }

  /** The map with all its marks inside a rectangle, centred on (cx, cy). */
  drawMap(ctx, game, x, y, w, h, cx, cy, scale, opts = {}) {
    const city = this.city;
    const p = game.player;
    const wx = cx - w / 2 / scale;
    const wy = cy - h / 2 / scale;
    this.tiles.draw(ctx, wx, wy, scale, x, y, w, h);

    // Night veil, lighter than on the minimap: an open map has to be read.
    const L = game.dayCycle && game.dayCycle.light;
    if (L && L.k > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = L.k * 0.45;
      ctx.fillStyle = `rgb(${L.amb[0] | 0},${L.amb[1] | 0},${L.amb[2] | 0})`;
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    }

    const S = (px, py) => ({ x: x + (px - wx) * scale, y: y + (py - wy) * scale });
    const onScreen = (s, m = 20) => s.x > x - m && s.x < x + w + m && s.y > y - m && s.y < y + h + m;
    const placed = [];
    const free = (s, r) => {
      if (placed.some((q) => Math.abs(q.x - s.x) < r + q.r && Math.abs(q.y - s.y) < (r + q.r) * 0.45)) return false;
      placed.push({ x: s.x, y: s.y, r });
      return true;
    };
    const label = (text, s, { size = 11, color = 'rgba(240,244,250,0.85)', weight = 600, dy = 0, sub = null, subColor } = {}) => {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.font = `${weight} ${size}px ${FONT}`;
      ctx.strokeStyle = 'rgba(8,10,14,0.85)';
      ctx.lineWidth = Math.max(2.5, size * 0.28);
      ctx.strokeText(text, s.x, s.y + dy);
      ctx.fillStyle = color;
      ctx.fillText(text, s.x, s.y + dy);
      if (sub) {
        ctx.font = `600 ${Math.round(size * 0.62)}px ${FONT}`;
        ctx.lineWidth = 2.6;
        ctx.strokeText(sub, s.x, s.y + dy + size * 0.85);
        ctx.fillStyle = subColor || 'rgba(235,240,250,0.7)';
        ctx.fillText(sub, s.x, s.y + dy + size * 0.85);
      }
      ctx.restore();
    };

    // Gang territories: used to decide where not to go, or where to collect.
    if (scale > 0.07) {
      for (const t of city.turfs || []) {
        const a = S(t.x, t.y);
        const b = S(t.x + t.w, t.y + t.h);
        if (b.x < x || a.x > x + w || b.y < y || a.y > y + h) continue;
        const mine = !!game.turfs?.mine(t);
        ctx.save();
        if (mine) {
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = t.color;
          ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        }
        ctx.globalAlpha = mine ? 0.85 : 0.6;
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        if (!mine) ctx.setLineDash([7, 5]);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.restore();
        if (scale > 0.16 && !opts.compact) {
          label(mine ? `${t.hangul} · yours` : t.hangul, { x: (a.x + b.x) / 2, y: a.y - 5 }, { size: 11, color: t.color, weight: 700 });
        }
      }
    }

    // Districts appraised by Hanseong (Act III): a grey screen, under the route. Nobody names it.
    const blocks = game.appraised?.blocks;
    if (blocks?.length) drawAppraised(ctx, blocks, S, { x, y, w, h }, clamp(scale * 40, 4, 9));

    // Route: above the map, below the destinations.
    const route = game.route;
    drawRoutePath(ctx, route, S, { width: clamp(3 + scale * 3, 3, 6), time: game.time, color: route?.target?.color });

    // Service icons, at a fixed size: zooming enlarges the streets, not the symbols.
    const iconR = opts.compact ? 5 : 6.5;
    // From the whole country the icons become a carpet: the city names remain.
    const none = [];
    const svc = scale >= 0.05;
    for (const st of (svc ? city.stations || [] : none)) {
      const s = S(st.x, st.y);
      if (!onScreen(s)) continue;
      iconSquare(ctx, s.x, s.y, iconR, '#2f5fbf', (g, r) => { g.fillRect(-r * 0.6, -r * 0.2, r * 1.2, r * 0.4); });
      if (scale > 0.5 && free(s, 20)) label('경찰서', s, { size: 10, dy: iconR + 12 });
    }
    for (const hsp of (svc ? city.hospitals || [] : none)) {
      const s = S(hsp.x, hsp.y);
      if (!onScreen(s)) continue;
      iconSquare(ctx, s.x, s.y, iconR, '#eef2f8', (g, r) => {
        g.fillStyle = '#c62f34';
        g.fillRect(-r * 0.18, -r * 0.6, r * 0.36, r * 1.2);
        g.fillRect(-r * 0.6, -r * 0.18, r * 1.2, r * 0.36);
      });
      if (scale > 0.5 && free(s, 20)) label('병원', s, { size: 10, dy: iconR + 12 });
    }
    if (scale > 0.09) {
      for (const sh of city.shops || []) {
        if (!sh.blip) continue;
        const s = S(sh.x, sh.y);
        if (!onScreen(s)) continue;
        const r = scale > 0.3 ? 4 : 3;
        ctx.fillStyle = sh.blip;
        ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.7)';
        ctx.lineWidth = 1;
        ctx.strokeRect(s.x - r, s.y - r, r * 2, r * 2);
        if (scale > 0.85 && sh.name && free(s, 26)) label(sh.hangul || sh.name, s, { size: 9, dy: 13, color: 'rgba(235,240,250,0.7)' });
      }
    }
    for (const gar of (svc ? city.garages || [] : none)) {
      const s = S(gar.cx, gar.cy);
      if (!onScreen(s)) continue;
      ctx.fillStyle = '#b48cff';
      ctx.strokeStyle = 'rgba(8,10,14,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - iconR);
      ctx.lineTo(s.x + iconR, s.y);
      ctx.lineTo(s.x, s.y + iconR);
      ctx.lineTo(s.x - iconR, s.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (scale > 0.5 && free(s, 18)) label('도색', s, { size: 10, dy: iconR + 12 });
    }
    for (const st of (svc ? city.transitStations || [] : none)) {
      const at = st.entrance || st;
      const s = S(at.x, at.y);
      if (!onScreen(s)) continue;
      ctx.fillStyle = '#62c9ff';
      ctx.strokeStyle = 'rgba(8,10,14,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, iconR, 0, 6.2832);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#10202a';
      ctx.font = `900 ${Math.round(iconR * 1.3)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('M', s.x, s.y + iconR * 0.45);
      if (scale > 0.3 && free(s, 30)) label(st.hangul, s, { size: 10, dy: iconR + 12, color: '#bfe9ff' });
    }
    for (const lm of svc ? city.landmarks : none) {
      const s = S(lm.x, lm.y);
      if (!onScreen(s)) continue;
      ctx.fillStyle = '#ff6b6b';
      ctx.strokeStyle = 'rgba(8,10,14,0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - 7);
      ctx.lineTo(s.x + 5.5, s.y + 4);
      ctx.lineTo(s.x - 5.5, s.y + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (scale > 0.2 && free(s, 34)) label(lm.hangul, s, { size: 10, dy: 16, sub: scale > 0.45 ? lm.name : null });
    }

    // Place names: neighbourhoods at city scale, towns in the countryside, the three
    // cities when looking at the whole country. They come after the icons, but the collision
    // filter only makes them give way to each other.
    if (scale < 0.06) {
      for (const a of city.areas || []) {
        const s = S((a.x0 + a.x1) / 2, (a.y0 + a.y1) / 2);
        if (!onScreen(s, 60)) continue;
        label(a.hangul, s, { size: 20, weight: 800, color: '#ff5fa2', sub: a.name.toUpperCase(), subColor: 'rgba(240,244,250,0.85)' });
      }
    } else {
      const big = clamp(11 + scale * 14, 12, 22);
      for (const d of city.districts || DISTRICTS) {
        const s = S(d.seed.x * city.w, d.seed.y * city.h);
        if (!onScreen(s, 40) || !free(s, big * 2.6)) continue;
        label(d.hangul, s, { size: big, weight: 800, color: d.accent, sub: scale > 0.1 ? d.name.toUpperCase() : null });
      }
    }
    if (scale > 0.025) {
      for (const pz of city.paesi || []) {
        const s = S(pz.x, pz.y);
        if (!onScreen(s, 40) || !free(s, 34)) continue;
        label(pz.hangul, s, { size: pz.kind === 'cittadina' ? 14 : 12, weight: 800, color: '#e8d7a8', sub: scale > 0.07 ? pz.name.toUpperCase() : null });
      }
    }

    // Police, roadblocks, stingers.
    for (const v of game.vehicles) {
      if (!v.siren) continue;
      const s = S(v.x, v.y);
      if (!onScreen(s)) continue;
      ctx.fillStyle = Math.sin(game.time * 9) > 0 ? '#5a8cff' : '#ff4a4a';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4, 0, 6.2832);
      ctx.fill();
    }
    if (game.police) {
      ctx.strokeStyle = '#5a8cff';
      ctx.lineWidth = 3;
      for (const b of game.police.blocks) {
        const s = S(b.x, b.y);
        ctx.beginPath();
        if (b.vertical) { ctx.moveTo(s.x - 7, s.y); ctx.lineTo(s.x + 7, s.y); }
        else { ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x, s.y + 7); }
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      for (const sp of game.police.spikes) {
        const s = S(sp.cx, sp.cy);
        ctx.beginPath();
        if (sp.horiz) { ctx.moveTo(s.x - 5, s.y); ctx.lineTo(s.x + 5, s.y); }
        else { ctx.moveTo(s.x, s.y - 5); ctx.lineTo(s.x, s.y + 5); }
        ctx.stroke();
      }
    }

    // Mission destinations and the player's points.
    for (const pt of game.missions?.points || []) {
      if (pt.shop !== undefined) continue;
      if ((game.markers || []).some((mk) => Math.hypot(mk.x - pt.x, mk.y - pt.y) < 60)) continue;
      const s = S(pt.x, pt.y);
      drawMissionPin(ctx, s.x, s.y, { r: 5, time: game.time, color: 'rgba(255,210,63,0.8)' });
    }
    for (const mk of game.markers || []) {
      const s = S(mk.x, mk.y);
      drawMissionPin(ctx, s.x, s.y, { r: 7.5, time: game.time, color: mk.color || '#ffd23f' });
      if (mk.label && !opts.compact) label(mk.label, s, { size: 12, weight: 700, dy: -14, color: mk.color || '#ffd23f' });
    }
    const wps = game.waypoints;
    for (const wp of wps?.list || []) {
      const s = S(wp.x, wp.y);
      const on = wps.activeN === wp.n;
      drawWaypointPin(ctx, s.x, s.y, wp, { active: on, hover: this.hoverWp === wp, time: game.time, size: opts.compact ? 0.8 : 1 });
    }

    // The player: a white arrow with a halo, on top of everything.
    const ps = S(p.x, p.y);
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(ps.x, ps.y, 10 + Math.sin(game.time * 3.4) * 3, 0, 6.2832);
    ctx.fill();
    ctx.translate(ps.x, ps.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  draw(ctx, game) {
    if (!this.open) return;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    if (this._reset) { this._reset = false; this.recenter(game, w, h); }
    const L = uiLayout(w, h, game);
    ctx.save();
    this.drawMap(ctx, game, 0, 0, w, h, this.cx, this.cy, this.scale);

    // Gradients at the top and bottom instead of panels: the text sits on the map.
    const top = ctx.createLinearGradient(0, 0, 0, 150);
    top.addColorStop(0, 'rgba(6,8,11,0.82)');
    top.addColorStop(1, 'rgba(6,8,11,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, w, 150);
    const bot = ctx.createLinearGradient(0, h - 120, 0, h);
    bot.addColorStop(0, 'rgba(6,8,11,0)');
    bot.addColorStop(1, 'rgba(6,8,11,0.85)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, h - 120, w, 120);

    this.drawInfo(ctx, game, L);
    this.drawScale(ctx, w, h, L);
    if (this.legend && !L.portrait) this.drawLegend(ctx, game, L);
    this.drawHints(ctx, game, L);
    if (this.hoverWp && !L.controls) this.drawTooltip(ctx, game, this.hoverWp);
    ctx.restore();
  }

  drawInfo(ctx, game, L) {
    const x = L.safeX + 4;
    let y = L.safeTop + (L.compact ? 22 : 30);
    const infoW = Math.min(360, L.w - L.safeX * 2);
    const here = game.areaAt?.(game.player.x, game.player.y) || { name: 'Corea', hangul: '대한민국' };
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#ff5fa2';
    ctx.fillRect(x - 4, y - (L.compact ? 20 : 26), 3, L.compact ? 44 : 56);
    ctx.fillStyle = '#f2f5fa';
    ctx.font = `800 ${L.compact ? 20 : 28}px ${FONT}`;
    ctx.fillText(ellipsisText(ctx, here.name.toUpperCase(), infoW), x + 8, y);
    ctx.fillStyle = '#ff5fa2';
    ctx.font = `700 ${L.compact ? 13 : 16}px ${FONT}`;
    const d = game.player.district;
    ctx.fillText(ellipsisText(ctx, `${here.hangul} 지도${d ? ` · ${d.name} ${d.hangul}` : ''}`, infoW), x + 8, y + (L.compact ? 18 : 24));
    y += L.compact ? 44 : 58;

    const line = (text, color) => {
      ctx.fillStyle = color;
      ctx.font = `600 ${L.compact ? 12 : 14}px ${FONT}`;
      ctx.fillText(ellipsisText(ctx, text, infoW), x + 8, y);
      y += L.compact ? 17 : 21;
    };
    const veh = game.player.vehicle;
    line(`${game.player.onFoot || !veh ? 'On foot' : VEHICLE_TYPES[veh.kind].label} · ₩${game.player.money.toLocaleString('en-US')}`, 'rgba(235,240,250,0.75)');
    const tgt = game.route?.target;
    if (tgt) {
      line(`${game.route.direct ? 'As the crow flies' : 'Navigator'}: ${tgt.label ? `${tgt.label} · ` : ''}${fmtDistance(game.route.length)}`, tgt.color || '#ffd23f');
    }
    const wps = game.waypoints?.list || [];
    if (wps.length && !L.short) {
      y += 4;
      for (const wp of wps) {
        const dd = Math.hypot(wp.x - game.player.x, wp.y - game.player.y);
        const on = game.waypoints.activeN === wp.n;
        ctx.save();
        ctx.shadowBlur = 0;
        drawWaypointPin(ctx, x + 14, y - 5, wp, { active: on, time: game.time, size: 0.62, still: true });
        ctx.restore();
        ctx.fillStyle = on ? wp.color : 'rgba(235,240,250,0.6)';
        ctx.font = `${on ? 700 : 600} ${L.compact ? 12 : 13}px ${FONT}`;
        ctx.fillText(`Waypoint ${wp.n} · ${fmtDistance(dd)}${on ? ' · active' : ''}`, x + 30, y);
        y += L.compact ? 17 : 20;
      }
    }
    ctx.shadowBlur = 0;
  }

  /** Scale bar at the bottom right: with free zoom it is the only way to read distances. */
  drawScale(ctx, w, h, L) {
    const steps = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];
    let m = steps[0];
    // The longest stretch that fits in 120 px.
    for (const s of steps) if (s * PX_PER_M * this.scale <= 120) m = s;
    const len = m * PX_PER_M * this.scale;
    const x1 = w - L.safeX - 6;
    const y = h - L.safeBottom - (L.controls ? 70 : 34);
    ctx.save();
    ctx.strokeStyle = 'rgba(240,244,250,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 - len, y - 5); ctx.lineTo(x1 - len, y); ctx.lineTo(x1, y); ctx.lineTo(x1, y - 5);
    ctx.stroke();
    ctx.fillStyle = 'rgba(240,244,250,0.85)';
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(m >= 1000 ? `${m / 1000} km` : `${m} m`, x1, y - 9);
    ctx.restore();
  }

  drawLegend(ctx, game, L) {
    const items = [
      ['pin', '#ffd23f', 'Objective'],
      ['wp', '#ff5fa2', 'Your waypoint'],
      ['metro', '#62c9ff', 'Metro'],
      ['hosp', '#eef2f8', 'Hospital'],
      ['police', '#2f5fbf', 'Police'],
      ['shop', '#7cd992', 'Shop'],
      ['garage', '#b48cff', 'Body shop'],
      ['lm', '#ff6b6b', 'Landmark'],
    ];
    let x = L.safeX + 10;
    const y = L.h - L.safeBottom - (L.compact ? 16 : 22);
    ctx.save();
    ctx.font = `600 12px ${FONT}`;
    ctx.textAlign = 'left';
    for (const [kind, color, text] of items) {
      const tw = ctx.measureText(text).width;
      if (x + tw + 30 > L.w * 0.62) break;
      legendIcon(ctx, kind, color, x + 6, y - 4, game.time);
      ctx.fillStyle = 'rgba(235,240,250,0.78)';
      ctx.fillText(text, x + 16, y);
      x += tw + 32;
    }
    ctx.restore();
  }

  drawHints(ctx, game, L) {
    const lines = L.controls
      ? ['Pinch: zoom · drag: pan', 'Press and hold: add or remove a waypoint · tap a waypoint: activate it']
      : ['Wheel or Q/E: zoom · drag or WASD: pan · C: centre · L: legend', 'Right click: add or remove a waypoint · click a waypoint: activate it · M or ESC: close'];
    ctx.save();
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = 'rgba(235,240,250,0.55)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    // In portrait only the title has room at the top: the controls move to the bottom.
    const bottom = L.portrait;
    ctx.textAlign = bottom ? 'left' : 'right';
    const x = bottom ? L.safeX + 4 : L.w - L.safeX - 6;
    const maxW = bottom ? L.w - L.safeX * 2 - 90 : L.w * 0.55;
    const rows = bottom ? lines.flatMap((t) => t.split(' · ')) : lines;
    let y = bottom ? L.h - L.safeBottom - (L.controls ? 70 : 20) - 16 * (rows.length - 1) : L.safeTop + 18;
    for (const t of rows) {
      ctx.fillText(ellipsisText(ctx, t, maxW), x, y);
      y += bottom ? 16 : 17;
    }
    ctx.restore();
  }

  drawTooltip(ctx, game, wp) {
    const mx = game.input.mouse.x;
    const my = game.input.mouse.y;
    const on = game.waypoints.activeN === wp.n;
    const dd = Math.hypot(wp.x - game.player.x, wp.y - game.player.y);
    const t1 = `Waypoint ${wp.n} · ${fmtDistance(dd)}`;
    const t2 = on ? 'click: turn off · right: remove' : 'click: follow · right: remove';
    ctx.save();
    ctx.font = `700 12px ${FONT}`;
    const tw = Math.max(ctx.measureText(t1).width, ctx.measureText(t2).width + 4) + 18;
    const x = mx + 16;
    const y = my + 10;
    ctx.fillStyle = 'rgba(8,10,14,0.88)';
    roundPath(ctx, x, y, tw, 40, 6);
    ctx.fill();
    ctx.fillStyle = wp.color;
    ctx.fillRect(x, y, 3, 40);
    ctx.textAlign = 'left';
    ctx.fillText(t1, x + 10, y + 16);
    ctx.fillStyle = 'rgba(235,240,250,0.65)';
    ctx.font = `500 11px ${FONT}`;
    ctx.fillText(t2, x + 10, y + 32);
    ctx.restore();
  }
}

function iconSquare(ctx, x, y, r, fill, inner) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1.2;
  roundPath(ctx, -r, -r, r * 2, r * 2, r * 0.35);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(226,234,248,0.95)';
  inner(ctx, r);
  ctx.restore();
}

/**
 * The player's point: an upside-down drop with its number, distinct from the mission
 * diamond. The active one has a halo that pulses like the blip.
 */
export function drawWaypointPin(ctx, x, y, wp, opts = {}) {
  const k = opts.size || 1;
  const r = 8 * k * (opts.hover ? 1.15 : 1);
  ctx.save();
  if (opts.active && !opts.still) {
    const pulse = 0.5 + 0.5 * Math.sin((opts.time || 0) * 3.2);
    ctx.globalAlpha = 0.14 + 0.18 * (1 - pulse);
    ctx.fillStyle = wp.color;
    ctx.beginPath();
    ctx.arc(x, y, r * (1.6 + pulse * 0.8), 0, 6.2832);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // The tip touches the exact spot: the head sits above it.
  const hy = y - r * 1.35;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - r * 0.95, hy + r * 0.55, x - r, hy);
  ctx.arc(x, hy, r, Math.PI, 0);
  ctx.quadraticCurveTo(x + r * 0.95, hy + r * 0.55, x, y);
  ctx.closePath();
  ctx.fillStyle = opts.active ? wp.color : 'rgba(20,24,30,0.92)';
  ctx.fill();
  ctx.strokeStyle = opts.active ? 'rgba(8,10,14,0.9)' : wp.color;
  ctx.lineWidth = 1.6 * Math.max(0.8, k);
  ctx.stroke();
  ctx.fillStyle = opts.active ? '#0b0e13' : wp.color;
  ctx.font = `900 ${Math.round(r * 1.25)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(wp.n), x, hy + r * 0.45);
  ctx.restore();
}

function legendIcon(ctx, kind, color, x, y, time) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1;
  switch (kind) {
    case 'pin': drawMissionPin(ctx, x, y, { r: 5.5, time: 0, color }); break;
    case 'wp': drawWaypointPin(ctx, x, y + 6, { n: 1, color }, { active: true, size: 0.62, still: true, time }); break;
    case 'metro':
      ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.2832); ctx.fill(); break;
    case 'hosp':
      ctx.fillRect(x - 5, y - 5, 10, 10);
      ctx.fillStyle = '#c62f34'; ctx.fillRect(x - 1, y - 3.5, 2, 7); ctx.fillRect(x - 3.5, y - 1, 7, 2); break;
    case 'police':
      ctx.fillRect(x - 5, y - 5, 10, 10); ctx.fillStyle = '#e2eaf8'; ctx.fillRect(x - 3, y - 1, 6, 2); break;
    case 'shop': ctx.fillRect(x - 3.5, y - 3.5, 7, 7); break;
    case 'garage':
      ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); break;
    case 'lm':
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5, y + 4); ctx.lineTo(x - 5, y + 4); ctx.closePath(); ctx.fill(); break;
  }
  ctx.restore();
}

/**
 * The grey screen over the appraised blocks (`story/perizia.js`): a light veil and thin diagonal hatching, at
 * a step that doesn't depend on zoom. `S` turns world coordinates into screen ones; `view` is the visible box.
 */
export function drawAppraised(ctx, blocks, S, view, step = 6) {
  ctx.save();
  ctx.beginPath();
  let any = false;
  for (const b of blocks) {
    const a = S(b.x, b.y);
    const c = S(b.x + b.w, b.y + b.h);
    if (c.x < view.x || a.x > view.x + view.w || c.y < view.y || a.y > view.y + view.h) continue;
    ctx.rect(a.x, a.y, c.x - a.x, c.y - a.y);
    any = true;
  }
  if (!any) { ctx.restore(); return; }
  ctx.fillStyle = 'rgba(120,124,132,0.26)';
  ctx.fill();
  ctx.clip();
  ctx.beginPath();
  for (let d = -view.h; d < view.w; d += step) {
    ctx.moveTo(view.x + d, view.y + view.h);
    ctx.lineTo(view.x + d + view.h, view.y);
  }
  ctx.strokeStyle = 'rgba(200,204,210,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
