// HUD: minimap, speedometer, health and weapon, district sign, hints.
import { KMH, PX_PER_M, clamp, dist } from '../core/math.js';
import { drawWaypointPin, drawAppraised } from './mapview.js';
import { VEHICLE_TYPES, getHeroPortrait, getWeaponIcon } from '../render/sprites.js';
import { WEAPONS, WEAPON_SLOTS } from '../entities/weapons.js';
import { won } from '../entities/shops.js';
import { uiLayout, ellipsisText } from './layout.js';
import { assetFor } from '../render/assets.js';
import { wrapLines } from './text.js';

const MINIMAP = 196;
const MINIMAP_WORLD = 1000; // portion of the world framed when standing still
const MINIMAP_WORLD_FAST = 1700; // at full speed: you see the junction to turn at sooner
const CLOCK_W = 224;
// Day phases keep their Italian ids in `daycycle.js`: this only maps how they read.
const PHASE_LABEL = { notte: 'Night', alba: 'Dawn', giorno: 'Broad daylight', tramonto: 'Sunset' };
const CLOCK_H = 48;

export class Hud {
  constructor(city, mapTiles) {
    this.city = city;
    this.mapTiles = mapTiles;
    this.miniSpan = MINIMAP_WORLD;
    this.districtToast = 0;
    this.districtInfo = null;
    this.hint = null;
    this.hintT = 0;
    this.messages = [];
    this.venue = null;
    this.venueT = 0;
  }

  showDistrict(d) {
    this.districtInfo = d;
    this.districtToast = 4.2;
  }

  /** A venue's sign: the same role as the district's, one floor at a time. */
  showVenue(floor) {
    this.venue = floor;
    this.venueT = 2.8;
  }

  toast(text, seconds = 3) {
    this.messages.push({ text, t: seconds, max: seconds });
  }

  update(dt) {
    if (this.districtToast > 0) this.districtToast -= dt;
    if (this.venueT > 0) this.venueT -= dt;
    for (let i = this.messages.length - 1; i >= 0; i--) {
      this.messages[i].t -= dt;
      if (this.messages[i].t <= 0) this.messages.splice(i, 1);
    }
  }

  draw(ctx, game) {
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    const L = uiLayout(w, h, game);
    const mini = L.compact
      ? Math.round(Math.max(96, Math.min(156, Math.min(w * (L.controls && L.portrait ? 0.30 : L.portrait ? 0.34 : 0.27), h * 0.28))))
      : MINIMAP;
    // The map stays on the left: in landscape the action grid lives on the right,
    // while in portrait the narrowest measurement keeps it clear of both sticks.
    // R3b style: no solid panels, text with a shadow directly over the city.
    // Health is a thin line under the minimap, weapon, money and stars at the top
    // right, time and mission at the top left.
    const vitH = L.compact ? 24 : 30;
    const mapX = L.safeX;
    const mapY = h - L.safeBottom - mini - vitH;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    if (game.indoors) this.drawFloorPlan(ctx, game, mapX, mapY, mini, L);
    else this.drawMinimap(ctx, game, mapX, mapY, mini, L);
    this.drawVitals(ctx, game, mapX, mapY + mini + 6, { w: mini, h: vitH - 6 });
    if (!game.player.onFoot) {
      const speedScale = L.compact ? 0.72 : 1;
      this.drawSpeedo(ctx, game, w - (L.compact ? 104 : 132), L.compact ? h - L.safeBottom - 86 : h - 112, speedScale);
      this.drawRadio(ctx, game, w - L.safeX, L.compact ? h - L.safeBottom - 132 : h - 154, L);
    }
    // The weapon row appears when you change weapon and then goes off: the one in hand
    // is always at the top right. On touch controls the dedicated icon changes it.
    if (!L.controls) this.drawWeaponBar(ctx, game, w, h, L, mapY);
    let ry = this.drawLoadout(ctx, game, w - L.safeX, L.safeTop, L);
    ry = this.drawMoney(ctx, game, w - L.safeX, ry, L);
    if (game.wanted) this.drawWanted(ctx, game, w - L.safeX, ry, L);
    const clockW = L.compact ? Math.min(190, Math.max(150, w * 0.43)) : CLOCK_W;
    const clockH = L.compact ? 38 : 44;
    this.drawClock(ctx, game, L.safeX, L.safeTop, { w: clockW, h: clockH });
    this.drawMission(ctx, game, L.safeX, L.safeTop + clockH + 6, { w: clockW + 20, L });
    if (!game.indoors) this.drawDistrictToast(ctx, game, w, h, L);
    this.drawVenueToast(ctx, game, w, h, L);
    this.drawHints(ctx, game, w, h, L);
    this.drawMessages(ctx, w, h, L);
    if (game.debug) this.drawDebug(ctx, game, w, h);
    this.drawDamage(ctx, game, w, h, L);
    this.drawArrest(ctx, game, w, h, L);
    this.drawTurfTake(ctx, game, w, h, L);
    this.drawTail(ctx, game, w, h, L);
    this.drawCrosshair(ctx, game);
    this.drawFade(ctx, game, w, h);

    ctx.restore();
  }

  /** The only notices, above the full-screen map (which covers the rest of the HUD). */
  drawToasts(ctx, game) {
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    ctx.save();
    this.drawMessages(ctx, w, h, uiLayout(w, h, game));
    ctx.restore();
  }

  /** Portrait and health: a thin line under the minimap, as wide as it. */
  drawVitals(ctx, game, x, y, opts = {}) {
    const p = game.player;
    const w = opts.w || MINIMAP;
    const d = opts.h || 24;
    ctx.save();
    // Jae-min's round portrait: under fire it pulses red.
    // The head is the panels' one (R2), the same face as the cutscenes; the
    // code-drawn portrait remains the fallback without the PNG.
    const head = assetFor('cast:jaemin:head-fermo');
    ctx.save();
    ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, 6.2832);
    const bg = ctx.createLinearGradient(x, y, x + d, y + d);
    bg.addColorStop(0, '#4a2630');
    bg.addColorStop(1, '#141820');
    ctx.fillStyle = bg; ctx.fill();
    ctx.clip();
    if (head) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(head.img, 40, 34, 176, 176, x, y, d, d);
    } else {
      ctx.drawImage(getHeroPortrait().canvas, x, y, d, d);
    }
    if (p.hurtT > 0 || p.hp < p.maxHp * 0.3) {
      ctx.globalAlpha = Math.max(clamp(p.hurtT / 0.4, 0, 1) * 0.5,
        p.hp < p.maxHp * 0.3 ? 0.18 + 0.14 * Math.sin(game.time * 5) : 0);
      ctx.fillStyle = '#c62f2a';
      ctx.fillRect(x, y, d, d);
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(x + d / 2, y + d / 2, d / 2, 0, 6.2832);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();

    const t = clamp(p.hp / p.maxHp, 0, 1);
    const bx = x + d + 8, bw = w - d - 8, bh = 6, by = y + d / 2 - bh / 2;
    ctx.fillStyle = 'rgba(10,12,15,0.55)';
    roundPath(ctx, bx - 1, by - 1, bw + 2, bh + 2, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    roundPath(ctx, bx, by, bw, bh, 3); ctx.fill();
    if (t > 0.01) {
      ctx.fillStyle = t > 0.5 ? '#4ad98a' : t > 0.22 ? '#e8c33a' : '#e04a3a';
      roundPath(ctx, bx, by, Math.max(bh, bw * t), bh, 3); ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Weapon in hand, at the top right: the colour icon and the rounds, the name below.
   * Returns the y where the column continues.
   */
  drawLoadout(ctx, game, right, top, L) {
    const p = game.player;
    const spec = WEAPONS[p.weapon];
    const k = L.compact ? 1.4 : 2;
    const icon = getWeaponIcon(p.weapon);
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = `700 ${L.compact ? 18 : 24}px ui-monospace, monospace`;
    const ammo = spec.infinite ? '' : String(p.shots);
    const aw = ammo ? ctx.measureText(ammo).width + 10 : 0;
    const iw = icon.w * k, ih = icon.h * k;
    ctx.drawImage(icon.canvas, right - aw - iw, top, iw, ih);
    if (ammo) {
      ctx.fillStyle = p.shots > 0 ? '#f4f6fa' : '#e04a3a';
      shadowText(ctx, ammo, right, top + ih * 0.5 + (L.compact ? 6 : 8));
    }
    ctx.font = `700 ${L.compact ? 10 : 11}px system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = 'rgba(238,242,248,0.85)';
    shadowText(ctx, `${spec.hangul}  ${spec.label}`, right, top + ih + (L.compact ? 9 : 11));
    ctx.restore();
    return top + ih + (L.compact ? 14 : 18);
  }

  /** Cash, under the weapon. Returns the y where the column continues. */
  drawMoney(ctx, game, right, y, L) {
    const p = game.player;
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = `800 ${L.compact ? 16 : 21}px ui-monospace, monospace`;
    ctx.fillStyle = '#ffd23f';
    shadowText(ctx, won(p.money), right, y + (L.compact ? 16 : 20));
    ctx.restore();
    return y + (L.compact ? 22 : 28);
  }

  /**
   * Clock, phase and weather, at the top left: no panel, like the rest.
   */
  drawClock(ctx, game, x, y, opts = {}) {
    const dc = game.dayCycle;
    if (!dc) return;
    const cw = opts.w || CLOCK_W;
    const ch = opts.h || 44;
    const small = ch < 44;
    ctx.save();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    drawWeatherIcon(ctx, dc, x + (small ? 9 : 11), y + ch / 2 - 1, small ? 7 : 8, game.time);
    ctx.restore();
    const tx = x + (small ? 24 : 28);
    ctx.textAlign = 'left';
    ctx.font = `${small ? '800 16px' : '800 20px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillStyle = '#f4f6fa';
    shadowText(ctx, dc.clock, tx, y + (small ? 18 : 21));
    ctx.font = `${small ? '600 9px' : '600 11px'} system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(235,240,250,0.8)';
    // 'day' on its own gets confused with the day counter, two centimetres away.
    const ph = dc.phase;
    const phase = PHASE_LABEL[ph] || ph;
    const day = dc.day > 1 ? `  ·  DAY ${dc.day}` : '';
    const phaseText = ellipsisText(ctx, `${phase} · ${dc.weather.label}${day}`, Math.max(60, cw - 30));
    shadowText(ctx, phaseText, tx, y + (small ? 32 : 37));
    ctx.restore();
  }

  /**
   * The floor plan in place of the minimap. Inside a building the city map
   * says nothing, and without a reference you can't find the door any more.
   */
  drawFloorPlan(ctx, game, x, y, size = MINIMAP) {
    const s = size / MINIMAP;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    this._drawFloorPlan(ctx, game, 0, 0);
    ctx.restore();
  }

  _drawFloorPlan(ctx, game, x, y) {
    const f = game.interiorFloor;
    const pl = game.player;
    const pal = f.biz.pal;
    const k = Math.min(MINIMAP / f.w, MINIMAP / f.h) * 0.86;
    const ox = x + (MINIMAP - f.w * k) / 2;
    const oy = y + (MINIMAP - f.h * k) / 2;
    const to = (wx, wy) => ({ x: ox + wx * k, y: oy + wy * k });

    ctx.save();
    ctx.fillStyle = 'rgba(10,12,15,0.82)';
    roundPath(ctx, x - 4, y - 4, MINIMAP + 8, MINIMAP + 8, 12);
    ctx.fill();
    roundPath(ctx, x, y, MINIMAP, MINIMAP, 9);
    ctx.clip();
    ctx.fillStyle = '#12151a';
    ctx.fillRect(x, y, MINIMAP, MINIMAP);
    ctx.fillStyle = pal.floor;
    ctx.fillRect(ox, oy, f.w * k, f.h * k);
    ctx.fillStyle = pal.wall;
    for (const w of f.walls) ctx.fillRect(ox + w.x * k, oy + w.y * k, w.w * k, w.h * k);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (const o of f.furni) if (o.solid) ctx.fillRect(ox + o.x * k, oy + o.y * k, o.w * k, o.h * k);
    // Stairs, door and till: they're the three things you look for on a floor plan.
    for (const [s, col] of [[f.stairUp, '#4ad98a'], [f.stairDown, '#e8c33a']]) {
      if (!s) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + s.x * k, oy + s.y * k, s.w * k, s.h * k);
    }
    if (f.idx === 0) {
      const e = to(f.entry.x, f.entry.y);
      ctx.fillStyle = '#38d6ff';
      ctx.fillRect(e.x - 4, e.y - 2, 8, 4);
    }
    if (f.till && !f.robbed) {
      const t = to(f.till.x, f.till.y);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3, 0, 6.2832);
      ctx.fill();
    }
    if (f.trainDoor) {
      const t = to(f.trainDoor.x, f.trainDoor.y);
      ctx.fillStyle = '#48c8ff';
      ctx.fillRect(t.x - 7, t.y - 2, 14, 4);
    }
    for (const p of f.people) {
      if (p.dead) continue;
      const m = to(p.x, p.y);
      ctx.fillStyle = p.hostile ? '#ff4a4a' : 'rgba(210,216,226,0.8)';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 2.4, 0, 6.2832);
      ctx.fill();
    }
    // The mission points on this floor. Inside a building the floor plan is
    // the only map there is: the street blip stays outside the door, and without
    // this the third pledge in a six-metre room is searched for blindly.
    for (const pt of game.missions?.points || []) {
      if (!game.missions.pointHere(pt, game)) continue;
      const s = to(pt.x, pt.y);
      drawMissionPin(ctx, s.x, s.y, { r: 5, time: game.time });
    }

    const m = to(pl.x, pl.y);
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(pl.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-4.5, 4.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-4.5, -4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = 'rgba(230,235,245,0.28)';
    ctx.lineWidth = 1.6;
    roundPath(ctx, x, y, MINIMAP, MINIMAP, 9);
    ctx.stroke();

    ctx.font = '600 12px system-ui, "Apple SD Gothic Neo", sans-serif';
    ctx.fillStyle = pal.accent;
    ctx.textAlign = 'left';
    const suffix = game.metro?.inside
      ? `${f.label} · PLATFORM`
      : `${f.idx === 0 ? 'GROUND FLOOR' : `FLOOR ${f.idx + 1}`} / ${game.shops.active.floors.length}`;
    ctx.fillText(`${f.biz.hangul}  ${suffix}`, x + 2, y - 12);
  }

  /** The black between one door and the next: a stairway without a cut is a teleport. */
  drawFade(ctx, game, w, h) {
    const a = Math.max(game.shops?.fade || 0, game.metro?.fade || 0);
    if (a <= 0.01) return;
    ctx.save();
    ctx.fillStyle = `rgba(4,5,7,${Math.min(1, a)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  drawVenueToast(ctx, game, w, h, L = uiLayout(w, h, game)) {
    if (this.venueT <= 0 || !this.venue) return;
    const f = this.venue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.venueT / 0.6);
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = f.biz.pal.accent;
    const titleSize = L.compact ? Math.max(24, Math.min(36, w * 0.09)) : 42;
    ctx.font = `800 ${titleSize}px system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText(f.biz.hangul, w / 2, h * (L.compact ? 0.18 : 0.17));
    ctx.fillStyle = '#f0f2f6';
    ctx.font = `${L.compact ? '700 13px' : '700 17px'} system-ui, sans-serif`;
    ctx.fillText(f.biz.label.toUpperCase(), w / 2, h * (L.compact ? 0.18 : 0.17) + (L.compact ? 20 : 24));
    ctx.restore();
  }

  /**
   * The mission in progress. It's under the clock and not in the middle of the screen because
   * it's a reminder, not a sign: the decision taken with the user is **a single
   * blip** and no list of errands, so here there's a title line and one
   * for what's being done — and it disappears completely when nothing is in progress.
   */
  drawMission(ctx, game, x, y, opts = {}) {
    const m = game.missions;
    const def = m?.def;
    if (!def) return;
    // M7's cell has no box: no radio, no music, no mission
    // HUD (`quiet` on the phase). It's the only part of the game in which there's nothing to do.
    if (m.phaseDef?.quiet) return;
    const w = opts.w || CLOCK_W;
    const L = opts.L || uiLayout(game.camera.viewW, game.camera.viewH, game);
    const hint = m.hint || '';
    ctx.save();
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    const hintLines = hint ? wrapLines(ctx, hint, w - 22).slice(0, L.short ? 1 : 3) : [];
    const lineH = L.compact ? 13 : 15;
    // What you hold in hand (`core/carry.js`). It's here and not in a box
    // of its own because it **belongs to the mission**: outside one nobody carries anything, and
    // two boxes for two lines are a HUD that grows at every stage.
    const held = game.carry?.item ? `◆ carrying: ${game.carry.item.label}` : null;
    const h = (L.short ? 22 : 26) + hintLines.length * lineH + (hintLines.length ? 6 : 0)
      + (held ? lineH + 4 : 0);
    const fade = ctx.createLinearGradient(x, 0, x + w, 0);
    fade.addColorStop(0, 'rgba(12,14,18,0.62)');
    fade.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(x, y, 3, h);
    // How far to the destination, at the top of the box: it's the same figure carried by the
    // arrow on the minimap's edge, and by itself it says whether it's worth finding a car.
    // Inside a building it isn't written: those coordinates don't belong to this map.
    const tgt = game.route?.target;
    const away = tgt && !game.indoors
      ? fmtDistance(dist(game.player.x, game.player.y, tgt.x, tgt.y))
      : null;
    let awayW = 0;
    ctx.textAlign = 'left';
    if (away) {
      ctx.font = `${L.compact ? '700 10px' : '700 11px'} system-ui, sans-serif`;
      awayW = ctx.measureText(away).width + 12;
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,210,63,0.8)';
      ctx.fillText(away, x + w - 11, y + (L.short ? 15 : 18));
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = '#ffd23f';
    ctx.font = `${L.compact ? '700 10px' : '700 12px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    const title = `${def.hangul ? `${def.hangul} · ` : ''}${def.title}`;
    const titleW = w - 22 - awayW;
    ctx.fillText(ellipsisText(ctx, title, titleW), x + 11, y + (L.short ? 15 : 18), titleW);
    ctx.fillStyle = 'rgba(238,242,248,0.82)';
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    hintLines.forEach((l, i) => ctx.fillText(ellipsisText(ctx, l, w - 22), x + 11, y + (L.short ? 29 : 33) + i * lineH, w - 22));
    if (held) {
      ctx.fillStyle = '#ffd23f';
      ctx.fillText(ellipsisText(ctx, held, w - 22), x + 11, y + (L.short ? 29 : 33) + hintLines.length * lineH + 4, w - 22);
    }
    ctx.restore();
  }

  /**
   * Wanted level. The full stars are the active ones; the last one flashes
   * while you're managing to shake them off, and it's the only way the player has
   * of knowing that hiding is working.
   */
  drawWanted(ctx, game, right, y) {
    const wanted = game.wanted;
    if (wanted.level === 0) return;
    const cooling = wanted.cooling;
    ctx.save();
    for (let i = 0; i < 5; i++) {
      // The stars are read from the right: the fifth is the rightmost.
      const active = i < wanted.level;
      // The highest star flickers while the escape stopwatch is running.
      const fading = active && i === wanted.level - 1 && cooling > 0.05;
      const alpha = fading ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(game.time * 9)) * (1 - cooling) : 1;
      ctx.globalAlpha = active ? alpha : 0.3;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
      star(ctx, right - 10 - (4 - i) * 24, y + 11, 10);
      ctx.fillStyle = active ? '#ffd23f' : 'rgba(230,235,245,0.4)';
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(10,12,16,0.85)';
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Weapon bar: one box per row (keys 1-6) with the weapon chosen in that row.
   * It's always on screen but muted, and lights up for a couple of seconds when
   * you change weapon — with eleven weapons the player must be able to know what they hold
   * and what they're missing without opening a menu.
   */
  drawWeaponBar(ctx, game, w, h, L = uiLayout(w, h, game), mapY = h - 196 - 22) {
    const p = game.player;
    const CW = L.compact ? 44 : 58;
    const CH = L.compact ? 34 : 42;
    const GAP = L.compact ? 4 : 6;
    const total = WEAPON_SLOTS.length * (CW + GAP) - GAP;
    const x0 = (w - total) / 2;
    // Above the hints line (`E — get in…`), which is at h-62: below, it would
    // end up exactly on top of it.
    const y0 = L.compact
      ? Math.max(L.safeTop + 64, mapY - CH - 8)
      : h - CH - 76;
    const wake = clamp(p.weaponT / 1.8, 0, 1);
    if (wake <= 0) return;

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    for (let i = 0; i < WEAPON_SLOTS.length; i++) {
      const row = WEAPON_SLOTS[i];
      const owned = row.filter((id) => p.owned.has(id));
      const id = owned.includes(p.weapon) ? p.weapon : (owned[0] || row[0]);
      const spec = WEAPONS[id];
      const has = owned.length > 0;
      const active = id === p.weapon;
      const x = x0 + i * (CW + GAP);

      ctx.globalAlpha = wake * (active ? 1 : 0.8);
      ctx.fillStyle = active ? 'rgba(24,18,20,0.9)' : 'rgba(10,12,15,0.78)';
      roundPath(ctx, x, y0, CW, CH, 8);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = '#ff5fa2';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      // Row number and how many weapons are in it (the dot says “press again”).
      ctx.fillStyle = active ? 'rgba(255,214,80,0.95)' : 'rgba(230,235,245,0.4)';
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x + 5, y0 + (L.compact ? 10 : 11));
      if (owned.length > 1) {
        for (let k = 0; k < owned.length; k++) {
          ctx.fillStyle = owned[k] === p.weapon ? '#ffd23f' : 'rgba(230,235,245,0.35)';
          ctx.beginPath();
          ctx.arc(x + CW - 7 - k * 5, y0 + (L.compact ? 7 : 8), 1.6, 0, 6.2832);
          ctx.fill();
        }
      }

      const icon = getWeaponIcon(id);
      ctx.globalAlpha *= has ? 1 : 0.35;
      const iw = Math.min(icon.w, CW - 12);
      const ih = icon.h * (iw / icon.w);
      ctx.drawImage(icon.canvas, x + (CW - iw) / 2, y0 + (L.compact ? 8 : 10), iw, ih);
      ctx.globalAlpha = wake * (active ? 1 : 0.8);

      ctx.textAlign = 'center';
      ctx.font = '700 10px ui-monospace, monospace';
      if (!has) {
        ctx.fillStyle = 'rgba(230,235,245,0.25)';
        ctx.fillText('—', x + CW / 2, y0 + CH - 5);
      } else if (spec.infinite) {
        ctx.fillStyle = 'rgba(230,235,245,0.5)';
        ctx.fillText('∞', x + CW / 2, y0 + CH - 5);
      } else {
        const n = p.ammo[id] || 0;
        ctx.fillStyle = n > 0 ? '#ffd23f' : '#e04a3a';
        ctx.fillText(String(n), x + CW / 2, y0 + CH - 5);
      }
    }
    ctx.restore();
  }

  /** Hits taken: red vignette. It becomes fixed when health is almost gone. */
  /**
   * The cuffs closing. A second and a half with nothing on screen
   * would be an arrest coming out of nowhere: here you see how long is left, and so
   * you understand that running away (or reaching for the gun again) does something.
   */
  drawArrest(ctx, game, w, h, L = uiLayout(w, h, game)) {
    const t = game.police ? game.police.bustProgress : 0;
    if (t <= 0) return;
    const bw = L.compact ? Math.min(250, w - L.safeX * 2) : 232;
    const x = (w - bw) / 2;
    // Below the centre and above the weapon bar: the top third of the screen is already
    // taken by the district sign and the messages, and the arrest ended up
    // underneath right when there's the most stuff on screen.
    const y = Math.min(h * 0.6, h - L.safeBottom - (L.compact ? 90 : 60));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `${L.compact ? '900 15px' : '900 19px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText('체포 · FREEZE!', w / 2, y - 12);
    ctx.fillStyle = 'rgba(10,12,15,0.72)';
    roundPath(ctx, x, y, bw, 9, 4);
    ctx.fill();
    ctx.fillStyle = '#56b8ff';
    roundPath(ctx, x, y, Math.max(5, bw * t), 9, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,240,250,0.7)';
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, sans-serif`;
    ctx.fillText(ellipsisText(ctx, 'run, get in a car or pull out a gun', bw), w / 2, y + 24, bw);
    ctx.restore();
  }

  /**
   * The yard you're taking (§5.31). Same bar as the arrest, and for the same
   * reason: six seconds in which nothing happens on screen would be six seconds
   * in which the player leaves convinced there's nothing to do. The two
   * never overlap — with cuffs on you conquer nothing.
   */
  drawTurfTake(ctx, game, w, h, L = uiLayout(w, h, game)) {
    const t = game.turfs ? game.turfs.progress : 0;
    if (t <= 0 || (game.police && game.police.bustProgress > 0)) return;
    const turf = game.turfs.taking;
    const bw = L.compact ? Math.min(250, w - L.safeX * 2) : 232;
    const x = (w - bw) / 2;
    const y = Math.min(h * 0.6, h - L.safeBottom - (L.compact ? 90 : 60));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `${L.compact ? '900 15px' : '900 19px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText('점령 · THE YARD', w / 2, y - 12);
    ctx.fillStyle = 'rgba(10,12,15,0.72)';
    roundPath(ctx, x, y, bw, 9, 4);
    ctx.fill();
    ctx.fillStyle = turf ? turf.color : '#e8e2d0';
    roundPath(ctx, x, y, Math.max(5, bw * t), 9, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,240,250,0.7)';
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, sans-serif`;
    ctx.fillText(ellipsisText(ctx, 'stay inside the fence until the tag changes', bw), w / 2, y + 24, bw);
    ctx.restore();
  }

  /**
   * The tail (`core/tail.js`). **It isn't a bar that fills up**: it's a
   * cursor between two red edges, because the two things the player needs to know
   * are which way they're going wrong and how far they have to go — and a single bar says
   * only the second.
   *
   * The line below names the real reason when it isn't the distance: headlights on
   * and touched bodywork make the scene fail without anything changing on screen,
   * and it's the kind of failure that looks like a bug.
   */
  drawTail(ctx, game, w, h, L = uiLayout(w, h, game)) {
    const tail = game.tail;
    if (!tail || !tail.active || game.indoors) return;
    if (game.police && game.police.bustProgress > 0) return;
    const bw = L.compact ? Math.min(250, w - L.safeX * 2) : 232;
    const x = (w - bw) / 2;
    const y = Math.min(h * 0.6, h - L.safeBottom - (L.compact ? 90 : 60));
    const risk = Math.max(tail.heat, tail.slip);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = risk > 0.05 ? '#ff8a5c' : '#ffffff';
    ctx.font = `${L.compact ? '900 15px' : '900 19px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText('미행 · TAILING', w / 2, y - 12);
    // The track, with the two red zones at the ends. As wide as the tank
    // they're filling: the one that's getting you grows while it gets you.
    ctx.fillStyle = 'rgba(10,12,15,0.72)';
    roundPath(ctx, x, y, bw, 9, 4);
    ctx.fill();
    const edge = 0.14;
    ctx.fillStyle = `rgba(224,74,58,${0.35 + tail.heat * 0.6})`;
    roundPath(ctx, x, y, bw * (edge + tail.heat * 0.1), 9, 4);
    ctx.fill();
    ctx.fillStyle = `rgba(224,74,58,${0.35 + tail.slip * 0.6})`;
    const rw = bw * (edge + tail.slip * 0.1);
    roundPath(ctx, x + bw - rw, y, rw, 9, 4);
    ctx.fill();
    // The cursor.
    const cx = x + bw * Math.max(0.02, Math.min(0.98, tail.gauge));
    ctx.fillStyle = '#ffd23f';
    roundPath(ctx, cx - 3, y - 4, 6, 17, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,240,250,0.75)';
    ctx.font = `${L.compact ? '600 10px' : '600 12px'} system-ui, sans-serif`;
    const why = tail.heat > tail.slip && tail.heat > 0.05
      ? (game.isNight && !game.player.onFoot && game.player.vehicle?.lightsOn
        ? 'turn off your headlights'
        : 'you are too close')
      : tail.slip > 0.05 ? 'you are losing them'
      : `${tail.label ? `${tail.label} · ` : ''}${fmtDistance(tail.d)}`;
    ctx.fillText(ellipsisText(ctx, why, bw), w / 2, y + 24, bw);
    ctx.restore();
  }

  drawDamage(ctx, game, w, h, L = uiLayout(w, h, game)) {
    const p = game.player;
    const low = clamp(1 - p.hp / (p.maxHp * 0.3), 0, 1);
    const hit = clamp(p.hurtT / 0.4, 0, 1);
    const a = Math.max(hit * 0.5, low * 0.3 * (0.6 + 0.4 * Math.sin(game.time * 4)));
    if (a > 0.01 && !p.dying) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.62);
      g.addColorStop(0, 'rgba(150,10,12,0)');
      g.addColorStop(1, `rgba(150,10,12,${a})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    if (!p.dying) return;

    const t = clamp(p.deathT / 1.1, 0, 1);
    ctx.fillStyle = `rgba(40,4,6,${t * 0.82})`;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = clamp((p.deathT - 0.4) / 0.6, 0, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e04a3a';
    ctx.font = `${L.compact ? '800 42px' : '800 62px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText('사망', w / 2, h / 2 - 6);
    ctx.fillStyle = '#f0f2f6';
    ctx.font = `${L.compact ? '700 14px' : '700 22px'} system-ui, sans-serif`;
    ctx.fillText(ellipsisText(ctx, 'WASTED', w - L.safeX * 2), w / 2, h / 2 + (L.compact ? 20 : 26), w - L.safeX * 2);
    ctx.restore();
  }

  /**
   * Reticle. The radius follows the weapon's real spread — the shotgun “opens”, the
   * sniper rifle tightens only with the scope — and for explosives it shows the
   * blast radius where they'll land: without it, throwing a grenade is throwing at random.
   */
  drawCrosshair(ctx, game) {
    const p = game.player;
    if (game.paused || p.dying) return;
    const m = game.input.mouse;
    const spec = WEAPONS[p.weapon];

    if (spec.thrown && !spec.placed) {
      const s = game.camera.worldToScreen(p.aimX, p.aimY);
      const r = ((spec.blast ? spec.blast.r : spec.fire.r) * game.camera.zoom);
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = spec.fire ? 'rgba(255,140,60,0.55)' : 'rgba(255,90,70,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    const spreadMul = spec.scope && !p.scoping ? 9 : 1;
    const r = spec.melee ? 5 : clamp(6 + (spec.spread || 0) * spreadMul * 92, 6, 34);

    // Sniper rifle with scope: long cross and thin circle, it reads as
    // optics even though the camera has only widened.
    if (p.scoping) {
      const w = game.camera.viewW;
      const h = game.camera.viewH;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,80,0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, m.y); ctx.lineTo(w, m.y);
      ctx.moveTo(m.x, 0); ctx.lineTo(m.x, h);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,80,0.5)';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 34, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = spec.melee ? 'rgba(235,240,250,0.55)' : 'rgba(255,214,80,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 6.2832);
    ctx.stroke();
    if (!spec.melee) {
      ctx.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.moveTo(dx * (r + 3), dy * (r + 3));
        ctx.lineTo(dx * (r + 8), dy * (r + 8));
      }
      ctx.stroke();
    }
    // Minigun: the ring closes while the barrels spin up. Until it's full
    // no round goes, and the player must be able to see that.
    if (spec.spinUp && p.spin > 0.01) {
      ctx.strokeStyle = p.spin >= 1 ? 'rgba(255,90,60,0.95)' : 'rgba(255,214,80,0.7)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r + 12, -Math.PI / 2, -Math.PI / 2 + p.spin * 6.2832);
      ctx.stroke();
    }
    // Barrel heat, the outermost ring. It flashes when jammed because a
    // steady red here gets confused with the already full spin-up ring, which is
    // twelve pixels away and means exactly the opposite (“you can fire”).
    if (spec.spinUp && p.heat > 0.02) {
      const blink = p.overheated ? 0.55 + 0.45 * Math.sin(game.time * 14) : 0.8;
      ctx.strokeStyle = p.overheated
        ? `rgba(255,70,50,${blink})`
        : `rgba(255,${Math.round(206 - p.heat * 140)},60,${blink})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 17, -Math.PI / 2, -Math.PI / 2 + Math.min(1, p.heat) * 6.2832);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMinimap(ctx, game, x, y, size = MINIMAP) {
    const s = size / MINIMAP;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    this._drawMinimap(ctx, game, 0, 0);
    ctx.restore();
  }

  _drawMinimap(ctx, game, x, y) {
    const p = game.player;
    // In a car the minimap widens with speed, slowly, so as not to make the map jitter.
    const v = p.vehicle;
    const spec = v && !p.onFoot ? VEHICLE_TYPES[v.kind] : null;
    const fast = spec ? clamp(Math.abs(v.speed) / (spec.topSpeed * 0.8), 0, 1) : 0;
    const want = MINIMAP_WORLD + (MINIMAP_WORLD_FAST - MINIMAP_WORLD) * fast;
    const now = performance.now();
    const dt = this._miniT ? Math.min(0.1, (now - this._miniT) / 1000) : 0;
    this._miniT = now;
    this.miniSpan += (want - this.miniSpan) * Math.min(1, dt * 1.6);
    const span = this.miniSpan;
    const k = MINIMAP / span;

    ctx.save();
    // Frame
    ctx.fillStyle = 'rgba(10,12,15,0.82)';
    roundPath(ctx, x - 4, y - 4, MINIMAP + 8, MINIMAP + 8, 12);
    ctx.fill();
    roundPath(ctx, x, y, MINIMAP, MINIMAP, 9);
    ctx.clip();
    this.mapTiles.draw(ctx, p.x - span / 2, p.y - span / 2, k, x, y, MINIMAP, MINIMAP);
    // Light tint over the map cut-out only: at night the minimap
    // must read as night, but blips and frame stay out of the tint or they
    // would vanish exactly when they're needed.
    const L = game.dayCycle && game.dayCycle.light;
    if (L && L.k > 0.02) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = L.k;
      ctx.fillStyle = `rgb(${L.amb[0] | 0},${L.amb[1] | 0},${L.amb[2] | 0})`;
      ctx.fillRect(x, y, MINIMAP, MINIMAP);
      ctx.restore();
    }

    const toMap = (wx, wy) => ({
      x: x + MINIMAP / 2 + (wx - p.x) * k,
      y: y + MINIMAP / 2 + (wy - p.y) * k,
    });

    // Traffic
    ctx.fillStyle = 'rgba(200,205,215,0.55)';
    for (const v of game.vehicles) {
      if (v.driver === 'player') continue;
      const m = toMap(v.x, v.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillRect(m.x - 1.2, m.y - 1.2, 2.4, 2.4);
    }
    // Police
    for (const v of game.vehicles) {
      if (!v.siren) continue;
      const m = toMap(v.x, v.y);
      const blink = Math.sin(game.time * 9) > 0;
      ctx.fillStyle = blink ? '#5a8cff' : '#ff4a4a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3.2, 0, 6.2832);
      ctx.fill();
    }
    // Districts appraised by Hanseong (Act III), under the territories.
    const appraised = game.appraised?.blocks;
    if (appraised?.length) drawAppraised(ctx, appraised, toMap, { x, y, w: MINIMAP, h: MINIMAP }, 5);
    // Gang territories: a rectangle in their colour. Whoever passes through
    // armed notices quickly; the minimap is for passing through on purpose.
    // Your own are **solid** instead of dashed: at a glance the
    // map says where you can walk in as if at home (§5.31).
    for (const t of this.city.turfs || []) {
      const a = toMap(t.x, t.y);
      const b = toMap(t.x + t.w, t.y + t.h);
      if (b.x < x || a.x > x + MINIMAP || b.y < y || a.y > y + MINIMAP) continue;
      const rw = Math.max(4, b.x - a.x);
      const rh = Math.max(4, b.y - a.y);
      ctx.save();
      if (game.turfs?.mine(t)) {
        ctx.globalAlpha = 0.3;
        ctx.fillStyle = t.color;
        ctx.fillRect(a.x, a.y, rw, rh);
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(a.x, a.y, rw, rh);
      } else {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(a.x, a.y, rw, rh);
      }
      ctx.restore();
    }
    // Metro stops and intercity nodes: they stay visible even without opening the
    // full map, because that's where the player changes neighbourhood or city.
    for (const st of this.city.transitStations || []) {
      const at = st.entrance || st;
      const m = toMap(at.x, at.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = '#62c9ff';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4.2, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#10202a';
      ctx.font = '900 6px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('M', m.x, m.y + 2.1);
    }
    // Heliports: an aircraft lands only where the H is painted.
    for (const pad of this.city.helipads || []) {
      const m = toMap(pad.x, pad.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.strokeStyle = 'rgba(230,240,250,0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 4, 0, 6.2832);
      ctx.stroke();
      ctx.fillStyle = 'rgba(230,240,250,0.9)';
      ctx.font = '700 6px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('H', m.x, m.y + 2.2);
    }
    // Hospitals: they're the respawn points, they must always be findable.
    for (const hsp of this.city.hospitals || []) {
      const m = toMap(hsp.x, hsp.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = 'rgba(238,242,248,0.92)';
      ctx.fillRect(m.x - 4.5, m.y - 4.5, 9, 9);
      ctx.fillStyle = '#c62f34';
      ctx.fillRect(m.x - 1, m.y - 3.2, 2, 6.4);
      ctx.fillRect(m.x - 3.2, m.y - 1, 6.4, 2);
    }
    // Police stations: squad cars set off from there when you're nearby. You need to know it
    // for the same reason you need to know where the garage is — to stay away.
    for (const st of this.city.stations || []) {
      const m = toMap(st.x, st.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = '#2f5fbf';
      ctx.fillRect(m.x - 4.5, m.y - 4.5, 9, 9);
      ctx.strokeStyle = 'rgba(226,234,248,0.9)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(m.x - 4.5, m.y - 4.5, 9, 9);
      ctx.fillStyle = 'rgba(226,234,248,0.95)';
      ctx.fillRect(m.x - 3, m.y - 1, 6, 2);
    }
    // Shops with a service inside (gun shop, pawnshop, minimarket, pharmacy, clothes):
    // the other venues number dozens per block and would fill the minimap with dots.
    for (const sh of this.city.shops || []) {
      if (!sh.blip) continue;
      const m = toMap(sh.x, sh.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = sh.blip;
      ctx.fillRect(m.x - 2.6, m.y - 2.6, 5.2, 5.2);
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(m.x - 2.6, m.y - 2.6, 5.2, 5.2);
    }
    // Garages: they're the only quick way out of being wanted, they're always shown.
    for (const g of this.city.garages || []) {
      const m = toMap(g.cx, g.cy);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = '#b48cff';
      ctx.beginPath();
      ctx.moveTo(m.x, m.y - 5);
      ctx.lineTo(m.x + 5, m.y);
      ctx.lineTo(m.x, m.y + 5);
      ctx.lineTo(m.x - 5, m.y);
      ctx.closePath();
      ctx.fill();
    }
    // Whoever is hunting you: thugs in red, uniforms in blue.
    for (const p of game.peds) {
      if ((!p.hostile && !p.cop) || p.dead) continue;
      const m = toMap(p.x, p.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      ctx.fillStyle = p.cop ? '#5a8cff' : '#ff4a4a';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 2.8, 0, 6.2832);
      ctx.fill();
    }
    // Roadblocks and spikes: they must be seen before you hit them head-on.
    if (game.police) {
      for (const b of game.police.blocks) {
        const m = toMap(b.x, b.y);
        if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
        ctx.fillStyle = '#5a8cff';
        ctx.fillRect(m.x - (b.vertical ? 7 : 2), m.y - (b.vertical ? 2 : 7), b.vertical ? 14 : 4, b.vertical ? 4 : 14);
      }
      for (const s of game.police.spikes) {
        const m = toMap(s.cx, s.cy);
        if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(m.x - (s.horiz ? 6 : 1.5), m.y - (s.horiz ? 1.5 : 6), s.horiz ? 12 : 3, s.horiz ? 3 : 12);
      }
      const c = game.police.chopper;
      if (c) {
        const m = toMap(c.x, c.y);
        ctx.strokeStyle = '#5a8cff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(clamp(m.x, x + 5, x + MINIMAP - 5), clamp(m.y, y + 5, y + MINIMAP - 5), 5, 0, 6.2832);
        ctx.stroke();
      }
    }

    // Mines and fires: they're yours, but they're things that explode. They must be seen.
    if (game.projectiles) {
      for (const mine of game.projectiles.mines) {
        const mm = toMap(mine.x, mine.y);
        if (mm.x < x || mm.x > x + MINIMAP || mm.y < y || mm.y > y + MINIMAP) continue;
        ctx.fillStyle = mine.armed ? '#e03a3a' : 'rgba(230,200,80,0.8)';
        ctx.fillRect(mm.x - 2, mm.y - 2, 4, 4);
      }
      for (const f of game.projectiles.fires) {
        const mm = toMap(f.x, f.y);
        if (mm.x < x || mm.x > x + MINIMAP || mm.y < y || mm.y > y + MINIMAP) continue;
        ctx.fillStyle = 'rgba(255,140,50,0.75)';
        ctx.beginPath();
        ctx.arc(mm.x, mm.y, 3.4, 0, 6.2832);
        ctx.fill();
      }
    }

    // The route to take, **under** the blips: the line leads the eye, the diamond says
    // where it stops. Above, the dashes would cover it.
    drawRoutePath(ctx, game.route, toMap, { width: 3, time: game.time, color: game.route?.target?.color });

    // The other points of the current phase, those in the street. The normal
    // case is that they coincide with the blip (you collect where you enter): they're drawn
    // only when they really are a second place.
    for (const pt of game.missions?.points || []) {
      if (pt.shop !== undefined) continue;
      if ((game.markers || []).some((mk) => dist(mk.x, mk.y, pt.x, pt.y) < 60)) continue;
      const m = toMap(pt.x, pt.y);
      if (m.x < x || m.x > x + MINIMAP || m.y < y || m.y > y + MINIMAP) continue;
      drawMissionPin(ctx, m.x, m.y, { r: 4.4, time: game.time, color: 'rgba(255,210,63,0.8)' });
    }

    // The mission blip: inside the cut-out it's a diamond, outside an arrow on the
    // edge pointing at the destination with the distance below.
    for (const mk of game.markers || []) {
      const m = toMap(mk.x, mk.y);
      // The arrow sits 16 px inside the edge: in the corner the cut-out is rounded
      // (radius 9) and an arrow resting on the vertex gets cut in half.
      const pad = 16;
      const color = mk.color || '#ffd23f';
      if (m.x >= x + pad && m.x <= x + MINIMAP - pad && m.y >= y + pad && m.y <= y + MINIMAP - pad) {
        drawMissionPin(ctx, m.x, m.y, { r: 6, time: game.time, color });
        continue;
      }
      drawEdgeArrow(
        ctx,
        clamp(m.x, x + pad, x + MINIMAP - pad),
        clamp(m.y, y + pad, y + MINIMAP - pad),
        Math.atan2(mk.y - p.y, mk.x - p.x),
        {
          color,
          text: fmtDistance(dist(p.x, p.y, mk.x, mk.y)),
          left: x + 6, right: x + MINIMAP - 6, top: y + 14, bottom: y + MINIMAP - 6,
        },
      );
    }

    // The player's points: all inside the cut-out, the active one outside too,
    // with the arrow on the edge like the mission blip.
    const wps = game.waypoints;
    for (const wp of wps?.list || []) {
      const m = toMap(wp.x, wp.y);
      const pad = 16;
      const on = wps.activeN === wp.n;
      if (m.x >= x + pad && m.x <= x + MINIMAP - pad && m.y >= y + pad && m.y <= y + MINIMAP - pad) {
        drawWaypointPin(ctx, m.x, m.y, wp, { active: on, time: game.time, size: 0.72 });
        continue;
      }
      if (!on) continue;
      drawEdgeArrow(
        ctx,
        clamp(m.x, x + pad, x + MINIMAP - pad),
        clamp(m.y, y + pad, y + MINIMAP - pad),
        Math.atan2(wp.y - p.y, wp.x - p.x),
        {
          color: wp.color,
          text: fmtDistance(dist(p.x, p.y, wp.x, wp.y)),
          left: x + 6, right: x + MINIMAP - 6, top: y + 14, bottom: y + MINIMAP - 6,
        },
      );
    }

    // Player
    const cx = x + MINIMAP / 2;
    const cy = y + MINIMAP / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, 5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Edge
    ctx.strokeStyle = 'rgba(230,235,245,0.28)';
    ctx.lineWidth = 1.6;
    roundPath(ctx, x, y, MINIMAP, MINIMAP, 9);
    ctx.stroke();

    // District label under the minimap
    const d = game.player.district;
    if (d) {
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(225,230,240,0.75)';
      ctx.textAlign = 'left';
      ctx.fillText(`${d.hangul}  ${d.name.toUpperCase()}`, x + 2, y - 12);
    }
  }

  drawSpeedo(ctx, game, x, y, scale = 1) {
    if (scale !== 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      this._drawSpeedo(ctx, game, 0, 0);
      ctx.restore();
      return;
    }
    this._drawSpeedo(ctx, game, x, y);
  }

  _drawSpeedo(ctx, game, x, y) {
    const v = game.player.vehicle;
    if (!v) return;
    const spec = VEHICLE_TYPES[v.kind];
    const kmh = Math.abs(KMH(v.speed));
    const maxKmh = KMH(spec.topSpeed);
    const t = clamp(kmh / maxKmh, 0, 1);
    const r = 52;
    const cx = x + 54;
    const cy = y + 54;

    ctx.save();
    ctx.fillStyle = 'rgba(10,12,15,0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, r + 8, 0, 6.2832);
    ctx.fill();

    // Background arc
    const a0 = Math.PI * 0.78;
    const a1 = Math.PI * 2.22;
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a1);
    ctx.stroke();

    // Active arc
    const grad = ctx.createLinearGradient(cx - r, cy, cx + r, cy);
    grad.addColorStop(0, '#38d6ff');
    grad.addColorStop(0.6, '#ffd23f');
    grad.addColorStop(1, '#ff4a4a');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * t);
    ctx.stroke();

    // Vehicle damage
    const hpT = clamp(v.hp / v.maxHp, 0, 1);
    ctx.strokeStyle = hpT > 0.5 ? 'rgba(90,220,140,0.8)' : hpT > 0.25 ? 'rgba(240,200,70,0.85)' : 'rgba(240,80,60,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 10, a0, a0 + (a1 - a0) * hpT);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f2f4f8';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(Math.round(kmh), cx, cy + 6);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(230,235,245,0.6)';
    ctx.fillText('KM/H', cx, cy + 21);
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(230,235,245,0.45)';
    ctx.fillText(spec.label.toUpperCase(), cx, cy + 40);
    // In flight speed isn't enough: without the altitude you don't know whether you're climbing
    // or about to end up inside a Gangnam tower.
    if (spec.air) {
      const alt = Math.round(v.z);
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = v.z > 6 ? '#7cf3ff' : 'rgba(230,235,245,0.55)';
      ctx.fillText(`${alt} m`, cx, cy - 20);
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(230,235,245,0.45)';
      ctx.fillText('ALT', cx, cy - 32);
    }
    ctx.restore();
  }

  /** Car radio: it sits above the speedometer, aligned with its right edge. */
  drawRadio(ctx, game, right, y, L = null) {
    const r = game.radio;
    if (!r) return;
    const on = r.on;
    const maxW = L?.compact ? Math.max(116, Math.min(190, L.w * 0.42)) : 230;
    const text = on ? ellipsisText(ctx, r.label, maxW) : (L?.controls ? 'radio' : 'R  —  radio');
    ctx.save();
    ctx.font = '600 12px system-ui, "Apple SD Gothic Neo", sans-serif';
    const tw = Math.min(maxW, ctx.measureText(text).width);
    const pad = on ? 34 : 14;
    const bw = tw + pad + 14;
    const x = right - bw;
    ctx.fillStyle = on ? 'rgba(12,14,18,0.74)' : 'rgba(12,14,18,0.44)';
    roundPath(ctx, x, y, bw, 26, 8);
    ctx.fill();
    ctx.strokeStyle = on ? 'rgba(56,214,255,0.34)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (on) {
      // Three signal bars instead of a label: they say “tuning in”
      // without stealing space from the station name.
      const lit = r.state === 'acceso' ? 3 : (Math.floor(game.time * 4) % 3) + 1;
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i < lit ? '#38d6ff' : 'rgba(120,140,160,0.35)';
        ctx.fillRect(x + 12 + i * 5, y + 17 - i * 4, 3, 4 + i * 4);
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = on ? '#eef1f6' : 'rgba(235,240,250,0.6)';
    // `maxWidth` instead of truncating by hand: Korean names are short in glyphs and
    // wide in pixels, and truncating by characters is always wrong.
    ctx.fillText(text, x + pad, y + 17, tw);
    ctx.restore();
  }

  drawDistrictToast(ctx, game, w, h, L = uiLayout(w, h, game)) {
    if (this.districtToast <= 0 || !this.districtInfo) return;
    const d = this.districtInfo;
    const t = this.districtToast;
    const alpha = Math.min(1, t > 3.6 ? (4.2 - t) / 0.6 : Math.min(1, t / 0.8));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 14;
    ctx.fillStyle = d.accent;
    const titleSize = L.compact ? Math.max(26, Math.min(42, w * 0.11)) : 54;
    ctx.font = `800 ${titleSize}px system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText(d.hangul, w / 2, h * (L.compact ? 0.23 : 0.2));
    ctx.fillStyle = '#f0f2f6';
    ctx.font = `${L.compact ? '700 15px' : '700 22px'} system-ui, sans-serif`;
    ctx.fillText(d.name.toUpperCase(), w / 2, h * (L.compact ? 0.23 : 0.2) + (L.compact ? 22 : 30));
    ctx.fillStyle = 'rgba(235,240,250,0.66)';
    ctx.font = `${L.compact ? '500 11px' : '500 14px'} system-ui, sans-serif`;
    ctx.fillText(ellipsisText(ctx, d.subtitle, w - L.safeX * 2), w / 2, h * (L.compact ? 0.23 : 0.2) + (L.compact ? 41 : 52));
    ctx.restore();
  }

  /**
   * Contextual hints, stacked upwards. The shops' actions arrive
   * ready-made from `shops.actions`: the HUD doesn't decide what can be done, it shows it.
   */
  drawHints(ctx, game, w, h, L = uiLayout(w, h, game)) {
    const p = game.player;
    const lines = [];
    const actionText = (a, fallback = 'E') => L.controls
      ? a.text
      : `${a.key || fallback}  —  ${a.text}`;
    // Mission ones first: when a mission point and a door are
    // in the same square metre, what the player came to do goes on top.
    for (const a of game.missions ? game.missions.actions : []) lines.push(actionText(a));
    for (const a of game.turfs ? game.turfs.actions : []) lines.push(actionText(a));
    for (const a of game.encounters ? game.encounters.actions : []) lines.push(actionText(a));
    for (const a of game.shops ? game.shops.actions : []) lines.push(actionText(a));
    const metroHint = game.metro?.hint(game);
    if (metroHint) lines.push(L.controls
      ? metroHint.replace(/^\s*E\s*[—-]\s*/i, '')
      : metroHint);
    // When cuffed you don't get into a car by yourself: the invitation would be a mockery.
    if (!game.indoors && !game.arrest.active) {
      if (p.onFoot) {
        const v = p.findNearbyVehicle(game);
        if (v) lines.push(L.controls
          ? `get in the ${VEHICLE_TYPES[v.kind].label}`
          : `E  —  get in the ${VEHICLE_TYPES[v.kind].label}`);
      } else if (VEHICLE_TYPES[p.vehicle.kind].air) {
        // Flight controls: they're the only thing in the whole game that can't be guessed
        // from the driving keys, so they stay written as long as you're on board.
        lines.push(L.controls ? 'altitude controls: climb · descend' : 'SPACE  —  climb   ·   SHIFT  —  descend');
        if (p.vehicle.z <= 6) lines.push(L.controls ? 'get out' : 'E  —  get out');
      } else if (Math.abs(p.vehicle.speed) < 40) {
        lines.push(L.controls ? 'get out' : 'E  —  get out');
      }
    }
    if (!lines.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `${L.compact ? '600 11px' : '600 14px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    const maxW = Math.max(120, w - L.safeX * 2);
    let y = h - L.safeBottom - (L.compact ? 4 : 40);
    for (const text of lines) {
      const shown = ellipsisText(ctx, text, maxW - 24);
      const tw = Math.min(maxW, ctx.measureText(shown).width + 26);
      ctx.fillStyle = 'rgba(12,14,18,0.78)';
      roundPath(ctx, w / 2 - tw / 2, y, tw, 30, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#eef1f6';
      ctx.fillText(shown, w / 2, y + (L.compact ? 18 : 20), tw - 18);
      y -= (L.compact ? 30 : 34);
    }
    ctx.restore();
  }

  drawMessages(ctx, w, h, L = uiLayout(w, h)) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `${L.compact ? '600 12px' : '600 15px'} system-ui, sans-serif`;
    let y = L.compact ? h * 0.42 : h * 0.32;
    for (const m of this.messages) {
      const a = Math.min(1, m.t / 0.6);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(10,12,16,0.7)';
      const tw = Math.min(w - L.safeX * 2, ctx.measureText(m.text).width + 24);
      roundPath(ctx, w / 2 - tw / 2, y - 19, tw, 27, 7);
      ctx.fill();
      ctx.fillStyle = '#f2f5fa';
      ctx.fillText(ellipsisText(ctx, m.text, tw - 18), w / 2, y, tw - 18);
      y += 34;
    }
    ctx.restore();
  }

  drawDebug(ctx, game, w, h) {
    const lines = [
      `fps ${game.loop.fps}`,
      `vehicles ${game.vehicles.length}  peds ${game.peds.length}`,
      `buildings ${this.city.stats.buildings}  props ${this.city.stats.props}`,
      `nodes ${this.city.stats.nodes}  edges ${this.city.stats.edges}`,
      `stairs ${this.city.stats.stairs}  hostile ${game.peds.filter((p) => p.hostile).length}`,
      `wanted ${game.wanted.level}  heat ${game.wanted.heat.toFixed(0)}  ${game.wanted.seen ? 'seen' : `escape ${game.wanted.unseenT.toFixed(1)}s`}`,
      `police ${game.police.cops.length}p ${game.police.cars.length}v  blocks ${game.police.blocks.length}`,
      game.life.info,
      `explosives ${game.projectiles.items.length}v ${game.projectiles.mines.length}m ${game.projectiles.fires.length}f  blasts ${game.stats.blasts || 0}`,
      game.indoors
        ? game.metro?.inside
          ? `metro ${game.metro.station?.id}  platform  people ${game.metro.floor.people.length}`
          : `inside ${game.shops.floor.biz.id} floor ${game.shops.active.cur + 1}/${game.shops.active.floors.length}  people ${game.shops.floor.people.length}`
        : `shops ${this.city.stats.shops} venues ${this.city.stats.venues}  ₩${game.player.money}`,
      `pos ${Math.round(game.player.x)}, ${Math.round(game.player.y)}`,
      `zoom ${game.camera.zoom.toFixed(2)}`,
    ];
    ctx.save();
    ctx.font = '500 12px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    const top = 22 + CLOCK_H + 10; // below the clock, which is in the same corner
    ctx.fillRect(w - 296, top, 282, lines.length * 16 + 12);
    ctx.fillStyle = '#8ff0c0';
    lines.forEach((l, i) => ctx.fillText(l, w - 286, top + 18 + i * 16));
    ctx.restore();
  }
}

/**
 * Weather icon drawn by hand in a 2r square: `weather.icon` is an
 * emoji, and emoji rendering changes from machine to machine. The shape
 * comes from the continuous values (`rain`, `cloudiness`) and not from the id, so the icon
 * says what's really coming down even halfway through a transition.
 */
function drawWeatherIcon(ctx, dc, cx, cy, r, time) {
  const rain = dc.rain;
  const cloud = dc.cloudiness;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';

  if (cloud < 0.25 && rain < 0.05) {
    if (dc.isNight) moonGlyph(ctx, r);
    else sunGlyph(ctx, r, time);
    ctx.restore();
    return;
  }

  const storm = rain > 0.7 && cloud > 0.7;
  ctx.translate(0, rain > 0.05 ? -r * 0.22 : 0); // space below for the drops
  cloudGlyph(ctx, r, cloud > 0.55);

  if (rain > 0.05) {
    const n = storm ? 2 : rain > 0.55 ? 4 : 3;
    ctx.strokeStyle = `rgba(120,190,255,${0.5 + 0.45 * clamp(rain, 0, 1)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      // Phase per drop, modulo 1: they really fall without keeping state.
      const t = (time * (1.3 + rain) + i * 0.41) % 1;
      // In a thunderstorm the drops are spread out, the centre is for the lightning.
      const gx = storm ? (i === 0 ? -0.6 : 0.6) * r : -r * 0.5 + (i * r) / (n - 1);
      const gy = r * 0.5 + t * r * 0.55;
      ctx.moveTo(gx + r * 0.09, gy);
      ctx.lineTo(gx - r * 0.09, gy + r * 0.3);
    }
    ctx.stroke();
  }

  if (storm) {
    ctx.fillStyle = dc.flash > 0.05 ? '#fff6c8' : '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(r * 0.2, r * 0.42);
    ctx.lineTo(-r * 0.24, r * 0.92);
    ctx.lineTo(r * 0.01, r * 0.92);
    ctx.lineTo(-r * 0.14, r * 1.3);
    ctx.lineTo(r * 0.3, r * 0.76);
    ctx.lineTo(r * 0.05, r * 0.76);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function sunGlyph(ctx, r, time) {
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.44, 0, 6.2832);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,63,0.9)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = time * 0.2 + (i * Math.PI) / 4;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(c * r * 0.66, s * r * 0.66);
    ctx.lineTo(c * r, s * r);
  }
  ctx.stroke();
}

function moonGlyph(ctx, r) {
  // Crescent as the difference of two discs traced in a single path: with
  // 'destination-out' it would also punch through the panel beneath.
  ctx.fillStyle = '#e6ecfa';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 1.2, -1.2);
  ctx.arc(r * 0.43, 0, r * 0.74, -1.77, 1.77, true);
  ctx.closePath();
  ctx.fill();
}

function cloudGlyph(ctx, r, dark) {
  const puff = (px, py, pr) => { ctx.moveTo(px + pr, py); ctx.arc(px, py, pr, 0, 6.2832); };
  ctx.fillStyle = dark ? '#98a2b4' : '#d8dee9';
  ctx.beginPath();
  puff(-r * 0.44, -r * 0.02, r * 0.4);
  puff(r * 0.02, -r * 0.34, r * 0.5);
  puff(r * 0.52, r * 0.02, r * 0.36);
  ctx.rect(-r * 0.44, -r * 0.02, r * 0.96, r * 0.4);
  ctx.fill();
}

/** Five-pointed star centred on (cx,cy). */
/** Text with a soft shadow: with no panel underneath it must read over asphalt and neon. */
function shadowText(ctx, text, x, y) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function star(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.44;
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** A distance in world pixels, as someone walking it would read it. */
export function fmtDistance(px) {
  const m = px / PX_PER_M;
  return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
}

/**
 * The route to the blip, the same on the minimap and the full map — it's the
 * same polyline, only the transform and the thickness change.
 *
 * Three passes over the same track: the dark edge because a yellow line on
 * a yellow road vanishes, the muted fill that says *where* you pass, and
 * on top the dashes that **flow towards the destination**. On a still map that
 * movement is the only thing that says which way to go, and it costs one number.
 */
export function drawRoutePath(ctx, route, toScreen, opts = {}) {
  const pts = route?.points;
  if (!pts || pts.length < 2) return;
  const w = opts.width || 3;
  const color = opts.color || '#ffd23f';
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const a = toScreen(pts[0].x, pts[0].y);
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < pts.length; i++) {
    const s = toScreen(pts[i].x, pts[i].y);
    ctx.lineTo(s.x, s.y);
  }
  ctx.strokeStyle = 'rgba(6,8,12,0.6)';
  ctx.lineWidth = w + 2.6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = w;
  ctx.stroke();
  // When the roads don't reach it (Jeju, or a blip in the middle of the sea) the straight
  // line remains: it's dashed shorter, so it doesn't read as a road.
  ctx.globalAlpha = 0.95;
  ctx.setLineDash(route.direct ? [w * 1.6, w * 2.2] : [w * 3, w * 2.6]);
  ctx.lineDashOffset = -(opts.time || 0) * w * 9;
  ctx.stroke();
  ctx.restore();
}

/**
 * The destination: a solid diamond with a pulsing halo. The diamond distinguishes a
 * mission point from everything else on the map — squares are shops and police stations,
 * circles metro and squad cars — and the halo is what makes it findable among the
 * signs without having to zoom in.
 */
export function drawMissionPin(ctx, x, y, opts = {}) {
  const r = opts.r || 6;
  const color = opts.color || '#ffd23f';
  const t = opts.time || 0;
  ctx.save();
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
  ctx.globalAlpha = 0.16 + 0.2 * (1 - pulse);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r * (1.7 + pulse * 0.9), 0, 6.2832);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.78, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.78, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = 'rgba(10,12,16,0.9)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.24, 0, 6.2832);
  ctx.fill();
  ctx.restore();
}

/**
 * The blip outside the cut-out. A circle squashed onto the edge says there's
 * something but not which way: here the arrow faces the destination and below is how far
 * it is, which is the information you look at the minimap for while driving.
 */
export function drawEdgeArrow(ctx, x, y, angle, opts = {}) {
  const color = opts.color || '#ffd23f';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(8,10,14,0.85)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-4.5, 5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4.5, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  if (!opts.text) return;
  // The distance goes **towards the centre** of the map, not under the arrow: on the bottom
  // edge “below” is outside the cut-out, and in a corner it covers the arrow itself.
  ctx.save();
  ctx.font = '700 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(opts.text).width;
  const tx = clamp(x - Math.cos(angle) * 17, (opts.left ?? -Infinity) + tw / 2, (opts.right ?? Infinity) - tw / 2);
  const ty = clamp(y - Math.sin(angle) * 17, opts.top ?? -Infinity, opts.bottom ?? Infinity);
  ctx.fillStyle = 'rgba(8,10,14,0.72)';
  roundPath(ctx, tx - tw / 2 - 3, ty - 8, tw + 6, 11, 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(opts.text, tx, ty);
  ctx.restore();
}

export function roundPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}
