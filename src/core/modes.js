// Which mode the game is running in, in one single place.
//
// Before this file, ten scattered booleans said it — `started`, `paused`,
// `indoors`, `menu.open`, `mapView.open`, `shopMenu.open`, `metro.open`,
// `startMenu.open`, `shops.active`, `metro.inside` — and `paused` was a line in
// `main.update` that `or`-ed four of them. It held while there were
// two and a half modes: you play, there's a panel in front, you look at the title.
//
// The modes that will be needed are none of the three. A mission dialogue
// wants the world frozen (like a menu), the player frozen (like a menu) and
// **something that animates anyway** (like the game); a panel cutscene the
// same, with its own ducking. Written as booleans they would have been the fifth and
// sixth conditions of a line that already had four, **plus a branch in every one
// of the places that read `game.paused`** — and those are not in this file.
//
// Here, instead, each mode **declares what it allows**, and whoever needs to know asks
// `game.mode` instead of reconstructing it. Adding one is a line in this
// table.
//
// It is not a stack: the order of this list *is* the priority, and for now
// modes don't overlap (you don't open the map inside a dialogue).
// It will become a stack the day two really overlap, and on that day
// this file changes and nothing else.

/**
 * - `worldRuns`  the world advances (traffic, pedestrians, police, clock)
 * - `playerRuns` the player responds to controls
 * - `duck`       multiplier for the world's audio beds
 * - `radioDuck`  multiplier for the radio — kept separate on purpose: the radio is the
 *                music the player chose and is lowered less than the world
 * - `cursor`     whether the mouse pointer is visible
 *
 * Three optional fields say **what the frame does** when the mode isn't normal play
 * (§5.45: they were three hand-written branches in `main.update` and two in `main.render`):
 *
 * - `step(game, dt)`    the mode takes over the **whole** update: `main.update` calls it and returns.
 *                       Whoever writes it closes the frame themselves (`input.endFrame()`).
 * - `frame(game, ctx)`  the mode takes over the **whole** drawing, without the city underneath.
 * - `overlay(game, ctx)` the city is drawn and then this is drawn **in place of** the HUD and panels.
 *
 * A mode without these fields runs like the game: that's the case for `menu`, `arrest` and `play`, which
 * go through `worldRuns`/`playerRuns` and the rest of `main.update`.
 */
export const MODES = [
  {
    // The panels: the world is frozen as in a menu, but something animates anyway.
    // The world drops almost to zero (there is nothing happening
    // out there) and the radio goes completely silent — the scene plays its theme underneath.
    id: 'cutscene',
    when: (game) => !!game.cutscene?.active,
    worldRuns: false, playerRuns: false, duck: 0.12, radioDuck: 0, cursor: 'default',
    // Only the cutscene and the audio run (the beds lower themselves by reading `duck`). Under the
    // panels there is the board's solid black: drawing the city too would be a wasted frame.
    step(game, dt) {
      game.cutscene.update(dt, game);
      game.audio.update(dt, game);
      game.input.endFrame();
    },
    frame(game, ctx) { game.cutscene.draw(ctx, game); },
  },
  {
    // The end credits (`ui/credits.js`): the world runs, the player is hidden and carried along by the
    // camera's route, and instead of the HUD there are the names.
    id: 'credits',
    when: (game) => !!game.credits?.active,
    worldRuns: true, playerRuns: false, duck: 0.5, radioDuck: 0, cursor: 'none',
    step(game, dt) { game.updateCredits(dt); },
    overlay(game, ctx) { game.credits.draw(ctx, game); },
  },
  {
    // The mission dialogue: it was **the example** this table was
    // written with, and now it exists (`ui/dialogue.js`). World frozen and player frozen
    // as in a menu, but the city stays on screen under the box — so it
    // is lowered less than in a cutscene, which covers the world entirely. The
    // radio drops to half, not to zero: two lines aren't worth a cut.
    id: 'dialogue',
    when: (game) => !!game.dialogue?.active,
    worldRuns: false, playerRuns: false, duck: 0.4, radioDuck: 0.5, cursor: 'default',
    // Only the box runs. The HUD keeps updating, or toasts written by the previous
    // line would stay hanging. Drawing has no field of its own: the city, the HUD and then the
    // box (which `main.render` draws last) are the normal frame.
    step(game, dt) {
      game.dialogue.update(dt, game);
      game.audio.update(dt, game);
      game.radio.update(dt, game);
      game.hud.update(dt);
      game.input.endFrame();
    },
  },
  {
    // The title: the world runs all right (it's the attract mode), the player doesn't.
    id: 'title',
    when: (game) => !game.started,
    worldRuns: true, playerRuns: false, duck: 1, radioDuck: 1, cursor: 'default',
    step(game, dt) { game.updateAttract(dt); },
    overlay(game, ctx) { game.startMenu.draw(ctx, game); },
  },
  {
    id: 'menu',
    when: (game) => !!(game.menu?.open || game.mapView?.open || game.shopMenu?.open || game.metro?.open),
    worldRuns: false, playerRuns: false, duck: 0.22, radioDuck: 0.4, cursor: 'default',
  },
  {
    // The handcuffs (`entities/arrest.js`): the world runs — traffic, pedestrians, the
    // squad car arriving — but the player doesn't respond to controls. It sits *below*
    // the menu, or opening pause during the scene wouldn't stop anything.
    id: 'arrest',
    when: (game) => !!game.arrest?.active,
    worldRuns: true, playerRuns: false, duck: 1, radioDuck: 1, cursor: 'none',
  },
  {
    id: 'play',
    when: () => true,
    worldRuns: true, playerRuns: true, duck: 1, radioDuck: 1, cursor: 'none',
  },
];

const PLAY = MODES[MODES.length - 1];

export function resolveMode(game) {
  for (const m of MODES) if (m.when(game)) return m;
  return PLAY;
}
