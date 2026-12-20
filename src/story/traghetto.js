// The ferry between Busan and Jeju, for M11 and R4.
//
// **It isn't sailed.** The decision taken with the user (stage G2): the crossing is the panels, and
// what's around them is the same jump as the intercity train (`Game.travelTo`), with one difference —
// the car comes too. The script wants it strapped down in the hold, and on Jeju the player drives it
// from the port to 서귀포. Jeju stays reachable by sea at the wheel of a boat, as it always was.

/** Hours at sea: the script only says the ferry leaves at 04:10 and arrives with the light. */
export const ORE_DI_MARE = 3 + 10 / 60;

/**
 * A Jeju place, like `findBusan` for Busan: the landmark and the road node in front of it.
 * Returns `null` without the single map.
 */
export function findJeju(game, id) {
  const city = game.city;
  const lm = city.landmarks.find((l) => l.id === id && l.region === 'jeju');
  if (!lm) return null;
  const n = city.graph?.nearestNode?.(lm.x, lm.y);
  return { id, x: lm.x, y: lm.y, landmark: lm, approach: n ? { x: n.x, y: n.y } : { x: lm.x, y: lm.y } };
}

/**
 * Where the car rolls off: the end of a road edge leaving the node `to`, so that it stands on tarmac and
 * pointing somewhere. Without an edge, the node itself.
 */
function sbarco(game, to) {
  const g = game.city.graph;
  const n = g?.nearestNode?.(to.x, to.y);
  if (!n) return { x: to.x, y: to.y, angle: 0 };
  const o = n.out?.[0];
  if (!o) return { x: n.x, y: n.y, angle: 0 };
  const a = o.angle;
  const l = Math.min(70, o.edge.len * 0.4);
  // Driving is on the right: the car stands in the lane of its own direction, not on the centre line.
  const off = 14;
  return {
    x: n.x + Math.cos(a) * l - Math.sin(a) * off,
    y: n.y + Math.sin(a) * l + Math.cos(a) * off,
    angle: a,
  };
}

/**
 * The crossing. The world is emptied and repopulated where you land, like the train; **the car is
 * kept**: it's taken out of the list before `clearWorld` and put back on the quay with the player at the wheel.
 * The clock runs on by `hours` (`dayCycle.advance`, as when waiting), and the HUD says where you are.
 */
export function attraversa(game, to, hours, toast) {
  const pl = game.player;
  if (game.indoors) game.leaveInterior();
  const v = pl.vehicle && !pl.vehicle.dead ? pl.vehicle : null;
  if (v) {
    const i = game.vehicles.indexOf(v);
    if (i >= 0) game.vehicles.splice(i, 1);
  }
  game.clearWorld();
  const at = sbarco(game, to);
  if (v) {
    v.x = at.x;
    v.y = at.y;
    v.angle = at.angle;
    v.speed = 0;
    v.vx = 0;
    v.vy = 0;
    game.vehicles.push(v);
  }
  pl.x = at.x;
  pl.y = at.y;
  pl.vx = 0;
  pl.vy = 0;
  pl.enterCooldown = 0.5;
  pl.district = game.city.districtAt(pl.x, pl.y);
  game.camera.snapTo(pl.x, pl.y);
  game.vehicleGrid.rebuild(game.vehicles);
  game.pedGrid.rebuild(game.peds);
  game.traffic.prewarm(game, 44, 20);
  game.pedSystem.prewarm(game, 48);
  game.wanted.reset();
  game.dayCycle.advance(hours);
  game.shops.fade = 2.4;
  game.hud.showDistrict(pl.district);
  if (toast) game.hud.toast(toast, 3.6);
}
