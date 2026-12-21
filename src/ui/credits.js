// The end credits (stage H, `docs/storia/06-finali-ed-epilogo.md`).
//
// They roll **over the living city**, the same one the title menu runs behind it (§5.18): traffic,
// pedestrians, lights. Not a video and not a backdrop — Seoul carrying on without the player. The camera
// wanders by itself through the districts, along the road graph, and the names scroll up in the middle.
//
// One thing works differently from the title: there the camera turns around the starting point because
// streaming brings traffic in around the **player** (§3). Here the player is moved along the route too,
// hidden (`render/scene.js` skips them while `active`), so the city fills in wherever the camera goes.
//
// Every so often, among the names, a line that depends on the playthrough. They're the only place the
// calls lost halfway (`kkachi.missed`) ever appear.
import { GANGS } from '../world/districts.js';

/** The districts the camera passes over, in the order Hanseong appraised them (`story/perizia.js`). */
const GIRO = ['hongdae', 'myeongdong', 'itaewon', 'gangnam'];
/** Seconds between one line and the next as they scroll: the reading pace of a credits roll. */
const PASSO = 1.55;
const LEAD = 2.5;          // black before the first name, and room after the last
const SPEED_MIN = 220;
const SPEED_MAX = 900;

const CAST = [
  ['Seo Jae-min', '서재민'], ['Dulchae', '둘째'], ['Kkachi', '까치 · 91.45'], ['Seo Dong-hyeok', '서동혁'],
  ['Ahn Chun-sik', '안춘식'], ['Jo Ok-bun', '조옥분'], ['Yoon Ha-eun', '윤하은'], ['Seo Mi-rae', '서미래'],
  ['Ryu Gwang-ho', '류광호'], ['Pyo Man-deok', '표만덕'], ['Nam Ji-uk', '남지욱'], ['Ko Eun-bi', '고은비'],
  ['Jeong Han-su', '정한수'],
];

function plural(n, one, many) {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

/** The roll: names, with the playthrough's lines in between. `kind` sets the type size. */
export function rullo(game, finale) {
  const s = game.stats || {};
  const k = game.kkachi || {};
  const owners = new Set((game.city.turfs || []).map((t) => t.gang).filter(Boolean));
  const gangs = GANGS.filter((g) => owners.has(g.id)).length;
  const righe = [
    { kind: 'title', text: 'SEOUL CRASHERS' },
    { kind: 'sub', text: '서울 크래셔즈' },
    { kind: 'gap' },
  ];
  CAST.forEach(([en, ko], i) => {
    righe.push({ kind: 'name', text: en, ko });
    if (i === 3) righe.push({ kind: 'gap' }, { kind: 'stat', text: `Gangs still standing: ${gangs} of ${GANGS.length}.` }, { kind: 'gap' });
    if (i === 7) righe.push({ kind: 'gap' }, { kind: 'stat', text: `People who died in this story: ${(s.kills || 0).toLocaleString('en-US')}.` }, { kind: 'gap' });
    if (i === 10) righe.push({ kind: 'gap' }, { kind: 'stat', text: `Times Seo Jae-min woke up in hospital: ${(s.deaths || 0).toLocaleString('en-US')}.` }, { kind: 'gap' });
  });
  righe.push(
    { kind: 'gap' },
    { kind: 'stat', text: `Calls he didn't answer: ${(k.missed || 0).toLocaleString('en-US')}.` },
    { kind: 'gap' },
    { kind: 'role', text: 'Every picture and every sound in this game is drawn and played by code, as it runs.' },
    { kind: 'role', text: `Seoul, Busan and Jeju: ${plural(game.city.blocks?.length || 0, 'block', 'blocks')}, born from one number.` },
    { kind: 'gap' },
    { kind: 'sub', text: ({ A: '태워', B: '틀어', C: '지워' })[finale] || '' },
  );
  return righe;
}

export class Credits {
  constructor() {
    this.active = false;
    this.t = 0;
    this.lines = [];
    this.path = [];
    this.seg = 0;
    this.segT = 0;
    this.speed = 0;
    this.onDone = null;
    this.dur = 0;
  }

  start(game, finale, onDone = null) {
    const pl = game.player;
    if (game.indoors) game.leaveInterior();
    if (pl.vehicle) pl.exitVehicle(game, true);
    game.wanted.reset();
    game.police.standDown(game, true);
    this.lines = rullo(game, finale);
    this.dur = LEAD * 2 + this.lines.length * PASSO;
    this.path = percorso(game, pl);
    let len = 0;
    for (let i = 1; i < this.path.length; i++) len += Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].y - this.path[i - 1].y);
    this.speed = Math.min(SPEED_MAX, Math.max(SPEED_MIN, len / this.dur));
    this.seg = 0;
    this.segT = 0;
    this.t = 0;
    this.onDone = onDone;
    this.active = true;
    game.camera.setZoomTarget(0.85);
    game.emit('creditsStart', finale);
  }

  /** The skip: like the panels', it never asks. */
  finish(game, skipped = false) {
    if (!this.active) return;
    this.active = false;
    game.emit('creditsEnd', skipped);
    const done = this.onDone;
    this.onDone = null;
    if (done) done(game, skipped);
  }

  /** Where the camera is going: a point ahead along the route, so it looks forward. */
  advance(dt, game) {
    const pl = game.player;
    let move = this.speed * dt;
    while (move > 0 && this.seg < this.path.length - 1) {
      const a = this.path[this.seg];
      const b = this.path[this.seg + 1];
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const left = L * (1 - this.segT);
      if (move < left) { this.segT += move / L; move = 0; } else { move -= left; this.seg++; this.segT = 0; }
    }
    const a = this.path[this.seg] || pl;
    const b = this.path[this.seg + 1] || a;
    pl.x = a.x + (b.x - a.x) * this.segT;
    pl.y = a.y + (b.y - a.y) * this.segT;
    pl.vx = 0;
    pl.vy = 0;
  }

  update(dt, game) {
    if (!this.active) return;
    this.t += dt;
    if (game.input.wasPressed('Escape') && this.t > 0.6) { this.finish(game, true); return; }
    this.advance(dt, game);
    if (this.t >= this.dur) this.finish(game, false);
  }

  draw(ctx, game) {
    if (!this.active) return;
    const w = game.camera.viewW;
    const h = game.camera.viewH;
    ctx.save();
    // A dark column in the middle, soft at the sides: the names must read over any street.
    const cw = Math.min(w * 0.6, 640);
    const g = ctx.createLinearGradient(w / 2 - cw / 2, 0, w / 2 + cw / 2, 0);
    g.addColorStop(0, 'rgba(4,5,8,0)');
    g.addColorStop(0.25, 'rgba(4,5,8,0.58)');
    g.addColorStop(0.75, 'rgba(4,5,8,0.58)');
    g.addColorStop(1, 'rgba(4,5,8,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const fade = Math.min(1, this.t / 1.2) * Math.min(1, (this.dur - this.t) / 1.2);
    ctx.globalAlpha = Math.max(0, fade);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = Math.max(34, h * 0.07);
    const y0 = h + step * 0.5 - ((this.t - LEAD) / PASSO) * step;
    this.lines.forEach((l, i) => {
      const y = y0 + i * step;
      if (y < -step || y > h + step || l.kind === 'gap') return;
      // Lines fade in at the bottom and out at the top: a hard edge would cut the words in half.
      const edge = Math.min(1, Math.min(y, h - y) / (h * 0.18));
      ctx.globalAlpha = Math.max(0, fade * edge);
      if (l.kind === 'title') {
        ctx.font = `900 ${Math.round(step * 0.8)}px system-ui, sans-serif`;
        ctx.fillStyle = '#ff5fa2';
        ctx.fillText(l.text, w / 2, y);
      } else if (l.kind === 'sub') {
        ctx.font = `700 ${Math.round(step * 0.5)}px system-ui, "Apple SD Gothic Neo", sans-serif`;
        ctx.fillStyle = 'rgba(238,242,248,0.8)';
        ctx.fillText(l.text, w / 2, y);
      } else if (l.kind === 'name') {
        ctx.font = `600 ${Math.round(step * 0.44)}px system-ui, sans-serif`;
        ctx.fillStyle = '#eef2f8';
        ctx.textAlign = 'right';
        ctx.fillText(l.text, w / 2 - step * 0.3, y);
        ctx.textAlign = 'left';
        ctx.font = `500 ${Math.round(step * 0.4)}px "Apple SD Gothic Neo", system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(238,242,248,0.55)';
        ctx.fillText(l.ko, w / 2 + step * 0.3, y);
        ctx.textAlign = 'center';
      } else if (l.kind === 'stat') {
        ctx.font = `600 ${Math.round(step * 0.38)}px ui-monospace, monospace`;
        ctx.fillStyle = '#ffb163';
        ctx.fillText(l.text, w / 2, y, cw * 0.96);
      } else {
        ctx.font = `500 ${Math.round(step * 0.34)}px system-ui, sans-serif`;
        ctx.fillStyle = 'rgba(238,242,248,0.7)';
        ctx.fillText(l.text, w / 2, y, cw * 0.96);
      }
    });
    ctx.globalAlpha = 0.4;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '500 12px system-ui, sans-serif';
    ctx.fillStyle = '#eef2f8';
    ctx.fillText('ESC to skip', w - 18, h - 16);
    ctx.restore();
  }
}

/**
 * The route: from where the player is, through the centre of each district in `GIRO`, on the road graph.
 * A district's centre is the mean of its Seoul blocks; a leg the graph can't join is drawn straight.
 */
function percorso(game, from) {
  const city = game.city;
  const graph = city.graph;
  const centri = [];
  for (const id of GIRO) {
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (const b of city.blocks || []) {
      if (b.district !== id || city.areaAt?.(b.x, b.y)?.id !== 'seoul') continue;
      sx += b.x + b.w / 2;
      sy += b.y + b.h / 2;
      n++;
    }
    if (n) centri.push({ x: sx / n, y: sy / n });
  }
  const pts = [{ x: from.x, y: from.y }];
  if (!graph) return pts.concat(centri);
  let cur = graph.nearestNode(from.x, from.y);
  for (const c of centri) {
    const goal = graph.nearestNode(c.x, c.y);
    const chain = game.route?.solve(graph, cur, goal);
    if (chain?.length) for (const n of chain) pts.push({ x: n.x, y: n.y });
    else pts.push({ x: goal.x, y: goal.y });
    cur = goal;
  }
  return pts;
}
