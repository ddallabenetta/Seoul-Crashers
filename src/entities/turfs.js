// Yards change hands, and the change sticks.
//
// Until now a territory was a generation datum: it was born from the seed with
// its gang, its tag on the ground and its stall, and stayed that gang's for
// ever — even after a war that had laid out six of them (§5.26). From here on the
// owner is **game state**: it's conquered, bought, lost, and it lives in the
// save.
//
// Two choices explain the whole file.
//
// **The owner is written on the yard, not in a separate table.** Whoever reads
// `t.gang`, `t.color`, `t.hangul` and `t.trade` is already half the codebase — the tag
// on the asphalt (`render/ground.js`), the two rectangles on the maps (`ui/hud.js`,
// `ui/mapview.js`), the ring under its men's feet (`render/scene.js`), the
// stall's price list (`entities/shops.js`), whoever decides whether to come after you
// (`entities/pedestrians.js`). Keeping the owner somewhere else would have meant
// teaching all those places that a second truth exists. Here instead the
// fields that were already there are rewritten, and the rest of the game notices
// nothing: **changing owner is changing those five fields**.
//
// **Only the difference goes into the save.** Every yard remembers its birth
// owner (`gang0`), so a slot holds the few rows in which the game
// has diverged from the seed — usually zero, six at most. It's the same rule
// as the rest of the save file (§5.15): what is written is what the player has
// changed, not what Seoul can rebuild by itself.
import { GANGS } from '../world/districts.js';
import { marketOf, won } from './shops.js';

/**
 * The father's gang (§5.28, `docs/storia/01-personaggi.md`). A yard taken by the
 * player passes to them, and their tag is painted on it.
 *
 * **But “백호파's” doesn't mean “yours”.** The two yards the White Tiger has
 * from the seed don't answer to Jae-min: that his father's gang doesn't obey him
 * yet is the story of Act I, not a detail to contradict with an income
 * handed out in the first minute of the game. Yours is what you've taken, and
 * `t.held` says so — the only field this file adds to a territory.
 */
export const PLAYER_GANG = 'baekho';

// How long you stay inside a cleared yard for it to become yours. Six seconds is
// enough not to take it by mistake passing through and short enough not to
// bore: the bar fills the time, not the waiting.
const TAKE_TIME = 6;
// How much a yard yields per game hour (a game hour is a real minute).
// The yardstick is a shop's till, ₩20,000-90,000: a yard gets
// there in a full day with no stars on you, which is exactly the
// difference between an income and a robbery.
const POT_PER_HOUR = 2000;
// Beyond this the envelope stops growing. Without a cap, coming back after a week
// of play would be worth more than coming back every day — the opposite of what
// a yard should ask of the player.
const POT_CAP_HOURS = 20;
// The minimum worth collecting: below it, the envelope is left there and
// the hint doesn't even appear.
const POT_MIN = 1500;
// How much a yard boss wants to step aside. It pays for itself in three or four
// full envelopes, and it's the price *without* deaths: the quick way costs lead and stars.
const YARD_PRICE = 320000;
// A clock jump longer than this isn't time passed: it's a load or
// a metro ride. The envelope doesn't count it.
const CLOCK_JUMP = 26 * 60;

/** Absolute game minutes: the time of day plus the days passed. */
function clockMinutes(game) {
  const c = game.dayCycle;
  return c ? c.day * 24 * 60 + c.hour * 60 : 0;
}

export class TurfSystem {
  constructor(city) {
    this.city = city;
    this.actions = [];     // hints for the HUD, like `shops.actions`
    this.taking = null;    // the yard being taken right now
    this.takeT = 0;
    this.clockAt = null;   // clock at the last envelope tick
    this.told = false;     // the envelope is explained only once, at the first take
    this.adopt();
  }

  /**
   * The birth owner and a stable key, only once per game. The
   * key is the centre's coordinates and not the index in `city.turfs`: that
   * list is the sum of three cities (`world/korea.js`) and one day it could be
   * built in another order, whereas a yard stays where it is.
   */
  adopt() {
    for (const t of this.city.turfs || []) {
      if (t.key) continue;
      t.key = `${Math.round(t.cx)},${Math.round(t.cy)}`;
      t.gang0 = t.gang;
      t.held = false;
      t.pot = 0;
    }
  }

  /** You took it. */
  mine(t) { return !!t && !!t.held; }

  /** The yard that contains a point, with the margin by which it is “entered”. */
  turfAt(x, y, pad = 0) {
    for (const t of this.city.turfs || []) {
      if (x > t.x - pad && x < t.x + t.w + pad && y > t.y - pad && y < t.y + t.h + pad) return t;
    }
    return null;
  }

  /** The gang's identity, written on the yard: it's all that “owner” means. */
  setGang(t, id) {
    const g = GANGS.find((q) => q.id === id);
    if (!g) return;
    t.gang = g.id;
    t.name = g.name;
    t.hangul = g.hangul;
    t.color = g.color;
    t.trade = g.trade;
  }

  /**
   * Changes hands. `how` says how (`force`, `deal`, `work`, `war`) and ends up on the bus:
   * a mission that wants to know *how* you took a yard — M5
   * counts three and doesn't care which — must not look inside this file.
   */
  claim(t, gangId, game, how = 'force') {
    if (!t) return false;
    // Yours if you took it yourself. A war between gangs can bring a yard to the
    // 백호파 without you being there (`entities/life.js`): that one is the gang's, and
    // the gang owes you nothing.
    // `work` is M5's third road: you steal the cars the yard was stripping and the
    // owner leaves by himself. Nobody shot and nobody paid, but the yard
    // belongs to whoever emptied it as much as in the other two ways.
    const held = gangId === PLAYER_GANG && (how === 'force' || how === 'deal' || how === 'work');
    if (t.gang === gangId && !!t.held === held) return false;
    const wasMine = this.mine(t);
    const before = t.hangul;
    const beforeTrade = t.trade;
    const place = t.place;
    this.setGang(t, gangId);
    t.held = held;
    t.pot = 0;
    // The sign read on entering now says something else: it has to be read again.
    t.warned = false;
    // The previous men don't pass to the new owner: whoever is still standing
    // leaves the yard and goes back to being a passer-by. Their successors arrive from
    // streaming (`pedestrians.spawnTurf`) as soon as the player moves away, which is
    // also why the yard stays empty as long as you're in it.
    for (const p of game.peds) {
      if (p.turf !== t) continue;
      p.turf = null;
      p.gang = null;
      p.dealer = false;
      if (p.state === 'guard') p.state = 'walk';
    }
    t.dealer = null;
    t.dealerT = 0;
    this.taking = null;
    this.takeT = 0;
    // The tag on the ground is painted inside a cached tile: without this the yard
    // stays its old colour until the cache turns over by itself, that is until
    // you cross half the city (§4).
    game.scene?.ground?.invalidateRect(t);
    // `wasMine` goes out with the event because after this line there's no longer a way to
    // know it: the yard already belongs to the new owner. It's for whoever has to tell of
    // a loss, not for whoever counts the takes (Kkachi, §5.32).
    game.emit('turfClaimed', t, gangId, how, wasMine);

    if (held) {
      // The old sign is shown only if it was another gang's: “백호파 → 백호파”
      // would be a change of hands nobody sees.
      game.hud.toast(before === t.hangul ? `${t.hangul} · ${place} is yours` : `${before} → ${t.hangul} · ${place} is yours`, 3.2);
      // What it means to own one is said **only once**, at the first take: from
      // then on the player knows, and the game doesn't explain twice (§7).
      if (!this.told) {
        this.told = true;
        game.hud.toast('A yard of yours puts cash aside in an envelope: come back to collect it', 5);
        if (before !== t.hangul) game.hud.toast(`And its counter now deals in ${t.trade}, no longer ${beforeTrade}`, 5.5);
      }
      game.audio?.ui('ok');
    } else if (wasMine) {
      game.hud.toast(`${place} — the ${t.hangul} took it from you`, 3.6);
      game.audio?.ui('deny');
    }
    return true;
  }

  /** How much the yard boss wants. The neighbourhood weighs in as on everything else (§5.8). */
  price(t) {
    const mul = marketOf(t.district).goods;
    return Math.max(5000, Math.round(YARD_PRICE * mul / 5000) * 5000);
  }

  /**
   * The row by which a yard is bought, to put at the top of its
   * stall's price list (`shops.gangStock`). It's here and not there because the price, the owner and the
   * change of hands belong to this file: `shops` just asks.
   *
   * The panel deducts the money (`ui/shopmenu.js`), as for every other
   * item, so `buy` doesn't touch the wallet.
   */
  stockItem(t, game) {
    if (!t || this.mine(t)) return null;
    const mul = marketOf(t.district).goods;
    const place = t.place;
    return {
      key: `yard:${t.key}`,
      // The row's sign is the place, and the detail says the trade: a
      // “the yard — The yard behind the club” has to be read twice to make sense of it.
      label: place,
      hangul: '마당',
      base: YARD_PRICE,
      mul,
      price: this.price(t),
      detail: () => 'the yard becomes yours and the crew moves out',
      buy: (g) => {
        if (!this.claim(t, PLAYER_GANG, g, 'deal')) return null;
        // The panel is headed by the sign of someone who no longer has the yard:
        // it closes instead of staying open on a stall that doesn't exist.
        g.shopMenu.close(g);
        return `${place} — it is yours`;
      },
    };
  }

  // --- the frame ----------------------------------------------------------------

  update(dt, game) {
    this.actions.length = 0;
    this.earn(game);
    if (game.indoors || game.metro?.inside || game.player.dying) {
      this.taking = null;
      this.takeT = 0;
      return;
    }
    const pl = game.player;
    const here = this.turfAt(pl.x, pl.y);
    if (!here || !pl.onFoot) {
      this.taking = null;
      this.takeT = 0;
      return;
    }
    if (this.mine(here)) {
      this.taking = null;
      this.takeT = 0;
      this.offerPot(here, game);
      return;
    }
    this.advance(here, dt, game);
  }

  /**
   * The envelope grows on the **clock**, not on real seconds: sleeping on a futon
   * until tomorrow should be worth a day of yard, and indeed the bed moves
   * the hands (§5.8). The jump of a load or a metro ride doesn't —
   * that's time the neighbourhood hasn't lived.
   */
  earn(game) {
    const now = clockMinutes(game);
    const was = this.clockAt;
    this.clockAt = now;
    if (was === null) return;
    const mins = now - was;
    if (mins <= 0 || mins > CLOCK_JUMP) return;
    const cap = POT_PER_HOUR * POT_CAP_HOURS;
    for (const t of this.city.turfs || []) {
      if (!this.mine(t)) continue;
      t.pot = Math.min(cap, (t.pot || 0) + POT_PER_HOUR * marketOf(t.district).goods * (mins / 60));
    }
  }

  /**
   * The envelope of a yard of yours. The key is **`F`**, not `E`: `F` is already the
   * money key (a shop's till, the medium at the 전당포), and above all `E`
   * inside your own compound is taken by the gang's stall — with the envelope
   * there too, taking a yard would have meant you could no longer buy
   * anything there.
   */
  offerPot(t, game) {
    const amount = Math.round(t.pot || 0);
    this.actions.push({
      key: 'F',
      // Yard names already read as places (“Debt Alley”, “The yard behind the club”),
      // so the place goes first: “Debt Alley — the envelope”, not “the envelope of Debt Alley”.
      text: amount >= POT_MIN
        ? `${t.hangul} · ${t.place} — the envelope: ${won(amount)}`
        : `${t.hangul} · ${t.place} — the envelope is still empty`,
      run: () => {
        if (amount < POT_MIN) {
          game.hud.toast('The envelope fills up on its own: come back later', 2.6);
          game.audio?.ui('deny');
          return;
        }
        t.pot = 0;
        game.player.money += amount;
        game.hud.toast(`${t.place} — the envelope: ${won(amount)}`, 2.8);
        game.audio?.cash(false);
      },
    });
    this.readActions(game);
  }

  /**
   * Taking a yard with your own hands. It's taken **by standing inside**: a yard
   * cleared with a sniper rifle from a rooftop would be a yard you never
   * entered, and the tag is painted up close. It's enough that one of theirs is still
   * standing *inside the compound* for the take not to start — whoever
   * ran out into the street has already given up the place.
   */
  advance(t, dt, game) {
    const guarded = game.peds.some((p) => p.turf === t && !p.dead && !p.gone
      && p.x > t.x - 60 && p.x < t.x + t.w + 60 && p.y > t.y - 60 && p.y < t.y + t.h + 60);
    this.taking = t;
    if (guarded) {
      this.takeT = Math.max(0, this.takeT - dt * 2);
      return;
    }
    this.takeT += dt;
    if (this.takeT < TAKE_TIME) return;
    this.claim(t, PLAYER_GANG, game, 'force');
  }

  /** Fraction of the take done, for the HUD bar. 0 if nothing is being taken. */
  get progress() {
    return this.taking ? Math.min(1, this.takeT / TAKE_TIME) : 0;
  }

  /**
   * The keys for its own actions are read by the system, as missions do
   * (`core/missions.js`): the HUD shows and doesn't decide, and `shops` mustn't know
   * that yards exist.
   */
  readActions(game) {
    const pl = game.player;
    for (const a of this.actions) {
      if (!game.input.wasPressed(`Key${a.key}`) || pl.enterCooldown > 0) continue;
      pl.enterCooldown = 0.35;
      a.run();
      return;
    }
  }

  // --- saving -------------------------------------------------------------------

  snapshot() {
    const owners = {};
    const pots = {};
    const held = [];
    for (const t of this.city.turfs || []) {
      if (t.gang !== t.gang0) owners[t.key] = t.gang;
      if (t.held) held.push(t.key);
      if (t.pot >= 1) pots[t.key] = Math.round(t.pot);
    }
    return { owners, pots, held, told: this.told };
  }

  restore(data, game) {
    this.reset(game);
    if (!data) return;
    const owners = data.owners || {};
    const pots = data.pots || {};
    const held = new Set(data.held || []);
    for (const t of this.city.turfs || []) {
      if (owners[t.key] && owners[t.key] !== t.gang) {
        this.setGang(t, owners[t.key]);
        game?.scene?.ground?.invalidateRect(t);
      }
      t.held = held.has(t.key);
      t.pot = pots[t.key] || 0;
    }
    this.told = !!data.told;
  }

  /** New game: Seoul goes back to the seed's. */
  reset(game) {
    for (const t of this.city.turfs || []) {
      if (t.gang !== t.gang0) {
        this.setGang(t, t.gang0);
        game?.scene?.ground?.invalidateRect(t);
      }
      t.held = false;
      t.pot = 0;
      t.dealer = null;
      t.dealerT = 0;
      t.warned = false;
    }
    this.actions.length = 0;
    this.taking = null;
    this.takeT = 0;
    this.clockAt = null;
    this.told = false;
  }
}
