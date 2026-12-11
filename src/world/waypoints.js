// Punti del navigatore messi dal giocatore sulla carta: fino a cinque, uno attivo.
// Quello attivo prende il posto del blip di missione nell'itinerario (`route.js`);
// gli altri restano segnati sulla carta e sulla minimappa per pianificare un giro.

export const MAX_WAYPOINTS = 5;
// Il colore va col numero e non con l'ordine di creazione: il «3» resta ciano
// anche dopo aver tolto l'«1».
export const WAYPOINT_COLORS = ['#ff5fa2', '#38d6ff', '#9be15d', '#ffb163', '#eef2f8'];
const REACHED = 90;

export class Waypoints {
  constructor() {
    this.list = [];
    this.activeN = 0;
  }

  get full() { return this.list.length >= MAX_WAYPOINTS; }

  active() {
    return this.activeN ? this.list.find((w) => w.n === this.activeN) || null : null;
  }

  /** Aggiunge un punto e lo rende attivo; null quando sono già cinque. */
  add(x, y) {
    if (this.full) return null;
    let n = 1;
    while (this.list.some((w) => w.n === n)) n++;
    const wp = { n, x, y, color: WAYPOINT_COLORS[n - 1] };
    this.list.push(wp);
    this.list.sort((a, b) => a.n - b.n);
    this.activeN = n;
    return wp;
  }

  remove(n) {
    this.list = this.list.filter((w) => w.n !== n);
    if (this.activeN === n) this.activeN = 0;
  }

  /** Il punto più vicino entro `r` px di mondo, o null. */
  near(x, y, r) {
    let best = null;
    let bd = r;
    for (const w of this.list) {
      const d = Math.hypot(w.x - x, w.y - y);
      if (d <= bd) { bd = d; best = w; }
    }
    return best;
  }

  /** Attiva un punto; ripremere quello attivo lo spegne e il navigatore torna alla missione. */
  select(n) {
    this.activeN = this.activeN === n ? 0 : n;
  }

  clear() {
    this.list.length = 0;
    this.activeN = 0;
  }

  /** Arrivati al punto attivo, si toglie da solo: è quello che fa ogni navigatore. */
  update(game) {
    const wp = this.active();
    if (!wp || game.indoors) return;
    const p = game.player;
    if (Math.hypot(p.x - wp.x, p.y - wp.y) > REACHED) return;
    this.remove(wp.n);
    game.hud?.toast(`Waypoint ${wp.n} reached`, 2.2);
    game.audio?.ui?.('ok');
  }

  snapshot() {
    return { list: this.list.map((w) => ({ n: w.n, x: Math.round(w.x), y: Math.round(w.y) })), activeN: this.activeN };
  }

  restore(data) {
    this.clear();
    if (!data || !Array.isArray(data.list)) return;
    for (const w of data.list.slice(0, MAX_WAYPOINTS)) {
      if (!Number.isFinite(w.x) || !Number.isFinite(w.y) || this.list.some((o) => o.n === w.n)) continue;
      const n = w.n >= 1 && w.n <= MAX_WAYPOINTS ? w.n : this.list.length + 1;
      this.list.push({ n, x: w.x, y: w.y, color: WAYPOINT_COLORS[n - 1] });
    }
    this.list.sort((a, b) => a.n - b.n);
    this.activeN = this.list.some((w) => w.n === data.activeN) ? data.activeN : 0;
  }
}
