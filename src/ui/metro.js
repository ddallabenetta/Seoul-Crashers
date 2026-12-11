// Physical metro: from the street you enter by a recognisable stairway, and inside you
// actually walk through concourse, ticket gates and platform. The destination panel
// only appears in front of the train doors, not at the platform edge.
import { dist, clamp, damp, approachAngle, circleRectPush } from '../core/math.js';
import { SpatialGrid } from '../core/spatial.js';
import { Rng } from '../core/rng.js';
import { createPed } from '../entities/pedestrians.js';
import { roundPath } from './hud.js';
import { uiLayout, insideRect, ellipsisText } from './layout.js';

const ENTRANCE_REACH = 72;
const ACTION_REACH = 48;
const WALL = 18;
const KIOSK_PRICE = 2500;

// The service linking two areas. Since the map became a single one the train is no
// longer the only way to get there — you can drive to Busan and fly or
// sail to Jeju — but it is still the fastest, and it must say which kind of transport it is.
const AREA_SERVICE = { seoul: 'KTX', busan: 'KTX', jeju: 'Flight · ferry' };

function solid(x, y, w, h, type, extra = {}) {
  return { x, y, w, h, type, solid: true, z: extra.z ?? 28, ...extra };
}

function stationSeed(station) {
  let h = 0x6d657472;
  for (const ch of station.id || station.name || 'metro') h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function buildPeople(station) {
  const rng = new Rng(stationSeed(station));
  const routes = [
    [[540, 164], [540, 350], [430, 470], [650, 470], [540, 350]],
    [[292, 190], [292, 380], [292, 474], [430, 474], [292, 380]],
    [[788, 190], [788, 380], [788, 474], [650, 474], [788, 380]],
    [[258, 202], [390, 190], [540, 190], [680, 190], [822, 202], [680, 190], [390, 190]],
  ];
  const kinds = ['civil', 'office', 'student', 'tourist', 'worker'];
  const people = [];
  for (let i = 0; i < 10; i++) {
    const route = routes[i % routes.length];
    const at = i % route.length;
    const p = createPed(kinds[i % kinds.length], route[at][0], route[at][1], rng);
    p.metroRoute = route;
    p.metroRouteIndex = (at + 1) % route.length;
    p.metroWalker = true;
    p.indoor = true;
    p.umbrella = -1;
    p.baseSpeed *= 0.58 + (i % 3) * 0.08;
    people.push(p);
  }
  const keeper = createPed('worker', 132, 132, rng);
  keeper.metroKeeper = true;
  keeper.indoor = true;
  keeper.umbrella = -1;
  keeper.state = 'post';
  keeper.home = { x: keeper.x, y: keeper.y };
  people.push(keeper);
  return people;
}

/** A complete, playable station, wide enough to have a concourse and a platform. */
function buildStationFloor(station) {
  const w = 1080;
  const h = 720;
  const walls = [
    solid(0, 0, w, WALL, 'wall', { z: 58 }),
    solid(0, h - WALL, w, WALL, 'wall', { z: 58 }),
    solid(0, 0, WALL, h, 'wall', { z: 58 }),
    solid(w - WALL, 0, WALL, h, 'wall', { z: 58 }),
    // Plant rooms: they break up the concourse and make the plan a station, not a hangar.
    solid(24, 244, 190, 122, 'service', { z: 42 }),
    solid(866, 244, 190, 122, 'service', { z: 42 }),
    // The railing separates the platform from the tracks. The train doors are used from the safe side.
    solid(18, 544, 1044, 14, 'platformEdge', { z: 16 }),
  ];
  const kioskFixture = solid(52, 76, 164, 106, 'shopKiosk', { z: 46 });
  const furni = [
    solid(342, 232, 38, 76, 'ticketGate', { z: 30 }),
    solid(442, 232, 38, 76, 'ticketGate', { z: 30 }),
    solid(600, 232, 38, 76, 'ticketGate', { z: 30 }),
    solid(700, 232, 38, 76, 'ticketGate', { z: 30 }),
    solid(250, 96, 48, 72, 'ticketMachine', { z: 48 }),
    solid(782, 96, 48, 72, 'ticketMachine', { z: 48 }),
    solid(250, 414, 126, 24, 'bench', { z: 20 }),
    solid(704, 414, 126, 24, 'bench', { z: 20 }),
    // The concourse pillar stays off the stairway-platform axis: the entry
    // point must be clear from the first frame, not pushed into place by the
    // collision solver.
    solid(400, 112, 34, 34, 'pillar', { z: 62 }),
    solid(523, 386, 34, 34, 'pillar', { z: 62 }),
    kioskFixture,
  ];
  const grid = new SpatialGrid(w, h, 120);
  for (const o of [...walls, ...furni]) grid.insertRect(o);
  const pal = {
    floor: '#38424c', wall: '#53606b', trim: '#7d8b96', accent: '#48c8ff',
  };
  return {
    w, h, grid, walls, furni, people: buildPeople(station), idx: 0,
    entry: { x: 540, y: 82, angle: Math.PI / 2 },
    exit: { x: 540, y: 82 },
    platform: { x: 540, y: 486 },
    trainDoor: { x: 540, y: 506 },
    kiosk: { x: 242, y: 132, price: KIOSK_PRICE, fixture: kioskFixture },
    biz: { id: 'metro', hangul: '지하철', label: 'subway', pal },
    label: `${station.hangul} ${station.name}`,
    station,
  };
}

export class MetroSystem {
  constructor() {
    this.open = false;
    this.inside = false;
    this.index = 0;
    this.station = null;
    this.floor = null;
    this.outside = null;
    this.options = [];
    this.optionRects = [];
    this.fade = 0;
  }

  roomZoom(cam) {
    const f = this.floor;
    if (!f) return 1.12;
    return clamp(Math.min(cam.viewW / (f.w + 100), cam.viewH / (f.h + 100)), 0.72, 1.45);
  }

  entranceOf(station) {
    return station.entrance || { x: station.x, y: station.y };
  }

  nearestEntrance(game) {
    if (!game.player.onFoot || game.indoors) return null;
    let best = null;
    let bestD = ENTRANCE_REACH;
    for (const station of game.city.transitStations || []) {
      const e = this.entranceOf(station);
      const d = dist(game.player.x, game.player.y, e.x, e.y);
      if (d < bestD) { best = station; bestD = d; }
    }
    return best;
  }

  hint(game) {
    if (this.open) return null;
    if (!this.inside) {
      const s = this.nearestEntrance(game);
      return s ? `E  —  take the subway · ${s.hangul} ${s.name}` : null;
    }
    if (dist(game.player.x, game.player.y, this.floor.exit.x, this.floor.exit.y) < ACTION_REACH) {
      return 'E  —  back up to the street';
    }
    if (dist(game.player.x, game.player.y, this.floor.trainDoor.x, this.floor.trainDoor.y) < ACTION_REACH + 14) {
      return 'E  —  check destinations and board the train';
    }
    if (dist(game.player.x, game.player.y, this.floor.kiosk.x, this.floor.kiosk.y) < ACTION_REACH + 10) {
      return 'E  —  buy 김밥 and coffee · ₩2,500';
    }
    return 'Go through the turnstiles to the platform';
  }

  buildOptions(game) {
    // A single network, sorted by area: first the stops of the city you are
    // in, then those of the other two. The intercity service doesn't change world —
    // it only changes terminus — but it remains the quick route between the three cities.
    const hereId = this.station?.region
      || game.areaAt?.(game.player.x, game.player.y)?.id
      || 'seoul';
    const rank = (s) => (s.region === hereId ? 0 : 1);
    this.options = (game.city.transitStations || [])
      .filter((s) => s.id !== this.station?.id)
      .sort((a, b) => rank(a) - rank(b))
      .map((s) => ({
        region: s.region,
        station: s.id,
        title: `${s.hangul}  ${s.name}`,
        detail: s.region === hereId
          ? `Subway ${(s.lines || []).join(' · ')}`
          : `${s.regionHangul || ''} ${s.regionName || ''} · ${AREA_SERVICE[s.region] || 'KTX'}`.trim(),
      }));
  }

  enterStation(game, station) {
    if (game.wanted?.level > 0) {
      game.hud.toast('With the police on you, the turnstiles stay shut', 2.2);
      game.audio?.ui('deny');
      return false;
    }
    const pl = game.player;
    const e = this.entranceOf(station);
    this.station = station;
    this.insideT = 0;
    this.dwelled = false;
    // With a solid entrance the centre of the stairway is no longer a valid point
    // to reappear at: we keep the actual point the player entered from.
    this.outside = { x: pl.x, y: pl.y, angle: pl.angle };
    this.floor = buildStationFloor(station);
    this.inside = true;
    this.open = false;
    this.fade = 1;
    pl.x = this.floor.entry.x;
    pl.y = this.floor.entry.y;
    pl.vx = 0;
    pl.vy = 0;
    pl.angle = this.floor.entry.angle;
    pl.aimAngle = pl.angle;
    pl.enterCooldown = 0.42;
    game.peds = this.floor.people;
    game.pedGrid.rebuild(game.peds);
    game.camera.snapTo(this.floor.w / 2, this.floor.h / 2);
    game.fx.clear();
    game.projectiles.clear();
    game.audio?.ui('open');
    game.hud.showVenue(this.floor);
    game.stats.visits = (game.stats.visits || 0) + 1;
    // For 까치: “first time taking the metro” (call 13).
    // How many times you have got off: “first time taking the metro” is something the save
    // knows (`stats` passes through it whole), and 까치 reads it before you get off (call 13).
    game.stats.metro = (game.stats.metro || 0) + 1;
    game.emit('metroEnter', station);
    return true;
  }

  openBoard(game) {
    this.index = 0;
    this.buildOptions(game);
    this.open = true;
    game.audio?.ui('open');
  }

  close(game) {
    this.open = false;
    this.options = [];
    game.audio?.ui('close');
  }

  buyAtKiosk(game) {
    const pl = game.player;
    if (pl.money < KIOSK_PRICE) {
      game.hud.toast('편의점 — not enough won for 김밥 and coffee', 2.2);
      game.audio?.ui('deny');
      return;
    }
    pl.money -= KIOSK_PRICE;
    pl.heal(22);
    pl.stamina = 1;
    game.hud.toast('편의점 — 김밥 and coffee · ₩2,500', 2.2);
    game.audio?.ui('ok');
  }

  /** Light indoor crowd: follows routes between concourse, ticket gates and platform. */
  updatePeople(dt, game) {
    const people = this.floor?.people || [];
    const grid = this.floor?.grid;
    if (!grid) return;
    for (const p of people) {
      if (p.dead) {
        p.deadT += dt;
        p.vx = damp(p.vx, 0, 0.1, dt);
        p.vy = damp(p.vy, 0, 0.1, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        continue;
      }
      if (p.metroKeeper) {
        p.vx = 0;
        p.vy = 0;
        p.angle = approachAngle(p.angle, Math.atan2(game.player.y - p.y, game.player.x - p.x), 2.8 * dt);
        continue;
      }
      const route = p.metroRoute;
      let target = route[p.metroRouteIndex];
      if (dist(p.x, p.y, target[0], target[1]) < 13) {
        p.metroRouteIndex = (p.metroRouteIndex + 1) % route.length;
        target = route[p.metroRouteIndex];
      }
      const dx = target[0] - p.x;
      const dy = target[1] - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      p.vx = damp(p.vx, dx / d * p.baseSpeed, 0.11, dt);
      p.vy = damp(p.vy, dy / d * p.baseSpeed, 0.11, dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 3) {
        p.angle = approachAngle(p.angle, Math.atan2(p.vy, p.vx), 9 * dt);
        p.animT += speed * dt * 0.2;
      }
      for (const s of grid.queryRect(p.x - 20, p.y - 20, 40, 40)) {
        const push = circleRectPush(p.x, p.y, 7, s);
        if (!push) continue;
        p.x += push.nx * push.depth;
        p.y += push.ny * push.depth;
      }
    }
  }

  forceExit(game) {
    if (!this.inside) return;
    this.inside = false;
    this.open = false;
    this.floor = null;
    this.station = null;
    this.options = [];
    game.peds = game.pedSystem.peds;
    game.pedGrid.rebuild(game.peds);
    game.fx.clear();
    game.projectiles.clear();
    game.player.enterCooldown = 0.42;
    this.fade = 1;
  }

  leaveStation(game) {
    if (!this.inside || !this.outside) return;
    const out = this.outside;
    this.forceExit(game);
    const pl = game.player;
    pl.x = out.x;
    pl.y = out.y;
    pl.vx = 0;
    pl.vy = 0;
    pl.angle = out.angle;
    pl.aimAngle = out.angle;
    pl.district = game.city.districtAt(pl.x, pl.y);
    game.camera.snapTo(pl.x, pl.y);
    game.audio?.doorClose(pl.x, pl.y);
  }

  update(dt, game) {
    this.fade = Math.max(0, this.fade - dt * 2.6);
    const input = game.input;
    if (!this.inside) {
      const station = this.nearestEntrance(game);
      if (station && input.wasPressed('KeyE') && game.player.enterCooldown <= 0) {
        return this.enterStation(game, station);
      }
      return false;
    }

    if (!this.open) {
      this.updatePeople(dt, game);
      // Seven seconds in the station: it tells listeners (`metroDwell`), once per alighting.
      this.insideT += dt;
      if (!this.dwelled && this.insideT >= 7) {
        this.dwelled = true;
        game.emit('metroDwell', this.station);
      }
      if (game.player.enterCooldown > 0) return false;
      if (dist(game.player.x, game.player.y, this.floor.exit.x, this.floor.exit.y) < ACTION_REACH
        && input.wasPressed('KeyE')) {
        this.leaveStation(game);
        return true;
      }
      if (dist(game.player.x, game.player.y, this.floor.trainDoor.x, this.floor.trainDoor.y) < ACTION_REACH + 14
        && input.wasPressed('KeyE')) {
        this.openBoard(game);
        return true;
      }
      if (dist(game.player.x, game.player.y, this.floor.kiosk.x, this.floor.kiosk.y) < ACTION_REACH + 10
        && input.wasPressed('KeyE')) {
        this.buyAtKiosk(game);
        return true;
      }
      return false;
    }

    if (!this.options.length) {
      this.close(game);
      return true;
    }
    if (input.wasPressed('ArrowUp') || input.wasPressed('KeyW')) {
      this.index = (this.index + this.options.length - 1) % this.options.length;
      game.audio?.ui('move');
    }
    if (input.wasPressed('ArrowDown') || input.wasPressed('KeyS')) {
      this.index = (this.index + 1) % this.options.length;
      game.audio?.ui('move');
    }
    const tapped = input.mouse.pressed
      ? this.optionRects.find((r) => insideRect(input.mouse.x, input.mouse.y, r))
      : null;
    if (tapped) this.index = tapped.index;
    if (input.wasPressed('Enter') || input.wasPressed('KeyE') || !!tapped) {
      const option = this.options[this.index];
      game.audio?.ui('ok');
      this.open = false;
      game.travelTo(option.region, option.station);
      return true;
    }
    return false;
  }

  draw(ctx, game) {
    if (!this.open) return;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    const L = uiLayout(w, h, game);
    const modalBottom = L.controls ? 70 : L.safeBottom;
    ctx.save();
    ctx.fillStyle = 'rgba(5,7,11,0.88)';
    ctx.fillRect(0, 0, w, h);
    const pw = Math.min(620, w - L.safeX * 2);
    const ph = Math.min(560, h - L.safeTop - modalBottom);
    const x = L.safeX + Math.max(0, (w - L.safeX * 2 - pw) / 2);
    const y = L.safeTop + Math.max(0, (h - L.safeTop - modalBottom - ph) / 2);
    ctx.fillStyle = 'rgba(16,20,28,0.98)';
    roundPath(ctx, x, y, pw, ph, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,190,255,0.42)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#eef5ff';
    ctx.font = `${L.compact ? '800 18px' : '800 27px'} system-ui, "Apple SD Gothic Neo", sans-serif`;
    ctx.fillText(ellipsisText(ctx, '승강장 · NEXT TRAIN', pw - 54), x + (L.compact ? 18 : 30), y + (L.compact ? 30 : 42), pw - 54);
    ctx.fillStyle = '#64c7ff';
    ctx.font = `${L.compact ? '600 10px' : '600 13px'} system-ui, sans-serif`;
    ctx.fillText(ellipsisText(ctx, `Platform: ${this.station?.hangul || ''} ${this.station?.name || ''}`, pw - 54), x + (L.compact ? 18 : 30), y + (L.compact ? 52 : 66), pw - 54);

    const columns = L.compact ? (this.options.length > 4 ? 2 : 1) : (this.options.length > 9 ? 2 : 1);
    const allRows = Math.ceil(this.options.length / columns);
    const gap = L.compact ? 7 : 10;
    const colW = (pw - 48 - gap * (columns - 1)) / columns;
    const rowH = L.compact
      ? Math.max(44, Math.min(48, (ph - (L.short ? 92 : 112)) / Math.max(1, Math.min(allRows, L.short ? 3 : allRows))))
      : Math.min(54, (ph - 138) / Math.max(1, allRows));
    const visibleRows = Math.max(1, Math.floor((ph - (L.compact ? (L.short ? 92 : 112) : 138)) / rowH));
    const visibleCount = Math.min(this.options.length, visibleRows * columns);
    let start = 0;
    if (visibleCount < this.options.length) {
      start = Math.max(0, Math.min(this.index - Math.floor(visibleCount / 2), this.options.length - visibleCount));
    }
    const shownOptions = [];
    for (let n = 0; n < visibleCount; n++) shownOptions.push({ option: this.options[(start + n) % this.options.length], index: start + n });
    const rows = Math.ceil(shownOptions.length / columns);
    this.optionRects.length = 0;
    for (let vi = 0; vi < shownOptions.length; vi++) {
      const { option: o, index: i } = shownOptions[vi];
      const active = i === this.index;
      const col = Math.floor(vi / rows);
      const row = vi % rows;
      const ox = x + 24 + col * (colW + gap);
      const oy = y + (L.compact ? 72 : 92) + row * rowH;
      this.optionRects.push({ x: ox, y: oy, w: colW, h: rowH, index: i });
      ctx.fillStyle = active ? 'rgba(61,169,232,0.24)' : 'rgba(255,255,255,0.045)';
      roundPath(ctx, ox, oy, colW, rowH - 7, 9);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = '#64c7ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = active ? '#ffffff' : 'rgba(235,241,250,0.78)';
      ctx.font = `700 ${L.compact ? (columns === 1 ? 13 : 11) : (columns === 1 ? 17 : 13)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
      ctx.fillText(ellipsisText(ctx, o.title, colW - 26), ox + 14, oy + (L.compact ? 15 : 18), colW - 26);
      ctx.fillStyle = active ? '#8ed9ff' : 'rgba(225,235,245,0.45)';
      ctx.font = `500 ${L.compact ? (columns === 1 ? 9 : 8) : (columns === 1 ? 11 : 9)}px system-ui, sans-serif`;
      ctx.fillText(ellipsisText(ctx, o.detail, colW - 26), ox + 14, oy + (L.compact ? 27 : 34), colW - 26);
    }
    ctx.fillStyle = 'rgba(235,241,250,0.48)';
    ctx.font = `${L.compact ? '500 10px' : '500 12px'} system-ui, sans-serif`;
    const footer = L.controls
      ? 'up/down · confirm to board · back to stay on the platform'
      : 'W/S or arrows: choose · E/Enter: board · ESC: stay on the platform';
    ctx.fillText(ellipsisText(ctx, footer, pw - 54), x + (L.compact ? 18 : 30), y + ph - (L.compact ? 12 : 24), pw - 54);
    ctx.restore();
  }
}
