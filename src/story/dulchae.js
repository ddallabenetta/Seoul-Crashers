// The tally of chances at Dulchae: the third condition of ending C.
//
// The script (`docs/storia/10-continuita.md`, `06-finali-ed-epilogo.md`) gives three chances to
// kill him — the blind yard in M8, the waiting room in Busan, the siege in M12 — and **none is
// signposted**. Only one thing matters for the ending: whether he is dead. So a single flag,
// `dulchaeUcciso`, plus `dulchae@<where>` for whoever one day wants to know which of the three (a choice made with
// the user: being present at the chances is not counted).
//
// **It does not live in the actors** (`actors.snapshot`): each chance has its own actor (`dulchae-cortile`,
// `dulchae-terminale`), and once the scene is over it is removed with `undefine` — his death would leave with
// him. The story flags are already in the save, so no step in `MIGRATIONS`.

/** Where each actor that is Dulchae can be found. The M8 street pedestrian has `hp` 9999 on purpose. */
const DOVE = { dulchae: 'm8', 'dulchae-cortile': 'm8', 'dulchae-terminale': 'busan', 'dulchae-assedio': 'm12' };

export const dulchaeVivo = (game) => !game.missions.flag('dulchaeUcciso');

export function attachDulchae(game) {
  game.on('pedKilled', (p) => {
    const dove = DOVE[p?.actor];
    if (!dove || game.missions.flag('dulchaeUcciso')) return;
    game.missions.setFlag('dulchaeUcciso');
    game.missions.setFlag(`dulchae@${dove}`);
  });
}
