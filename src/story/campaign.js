// The campaign: who is in it, in what order, and where it starts.
//
// It is the only file that knows **all** the missions. The engine
// (`core/missions.js`) knows none of them and a mission doesn't know the one
// after it: the chain lives here, the place where you can read in three lines the order
// of the twelve chapters — and the only one to change when a new one arrives.
import { M1 } from './m1.js';
import { M2 } from './m2.js';
import { M3 } from './m3.js';
import { M4 } from './m4.js';
import { R1 } from './r1.js';
import { M5 } from './m5.js';
import { M6 } from './m6.js';
import { R2 } from './r2.js';
import { M7 } from './m7.js';
import { M8 } from './m8.js';
import { R3 } from './r3.js';
import { M9 } from './m9.js';
import { M10 } from './m10.js';
import { M11 } from './m11.js';
import { R4 } from './r4.js';
import { M12 } from './m12.js';
import { attachHospital } from './hospital.js';
import { attachKkachi } from './kkachi.js';
import { attachVisite } from './visite.js';
import { attachDulchae } from './dulchae.js';
import { attachTerminale } from './terminale.js';
import { attachPerizia } from './perizia.js';

const CAMPAGNA = [M1, M2, M3, M4, R1, M5, M6, R2, M7, M8, R3, M9, M10, M11, R4, M12];

/**
 * What starts when what ends. **Act I runs all five back to back**, and
 * the appointment time is no exception to this queue: M3 starts when
 * M2 ends and then *waits for four o'clock* internally (`ctx.waitUntil`), which is
 * decision 3 in `storia/08-domande-aperte.md` — the blip leads to where you wait,
 * the panel gives the time.
 *
 * **Act II starts where Act I ends** (`r1` → `m5`) and ends with R3, after M7 and
 * M8 (stage T8, §5.42). Act III starts from M9 and ends with M12 (stage G2): the ferry to Jeju, the
 * fourth save on the way back, and the siege. After M12 comes the choice, which is stage H.
 *
 * The R1 bridge sits in this table like the missions: it is a mission with a
 * single phase and three panels, and doing otherwise would mean a second system
 * for four scenes.
 */
const DOPO = { m1: 'm2', m2: 'm3', m3: 'm4', m4: 'r1', r1: 'm5', m5: 'm6', m6: 'r2', r2: 'm7', m7: 'm8', m8: 'r3', r3: 'm9', m9: 'm10', m10: 'm11', m11: 'r4', r4: 'm12' };

export function registerCampaign(game) {
  for (const m of CAMPAGNA) game.missions.register(m);
  // The 병원 thread is not a mission and is not in the chain: it accumulates on
  // its own with every death, from the first to the last (`09-ospedale.md`).
  attachHospital(game);
  // Nor is 까치: the twenty-four radio calls are not missions and have no
  // order: they are a table of predicates watching the world (`07-radio-kkachi.md`).
  attachKkachi(game);
  // The “visits that change” are not missions and have no order: a character
  // who is always there and answers differently (`07-radio-kkachi.md`).
  attachVisite(game);
  // The tally of chances at Dulchae (ending C), and the Busan waiting room, which is the second one.
  attachDulchae(game);
  attachTerminale(game);
  // The districts appraised by Hanseong, grey on the map: Act III's progress bar, which nobody names.
  attachPerizia(game);
  game.on('missionDone', (id) => {
    const next = DOPO[id];
    if (next) game.missions.start(next, game);
  });
}

/**
 * Here we go. `Game.playIntro` calls it when the twenty-eight panels of the opening
 * end — skipped or watched — because M1 **is** what comes
 * after the opening (`02-cutscene-iniziale.md`, “the handover”).
 *
 * Neither “Continue” nor “Load game” calls it: there the story is already at some point, and
 * `missions.restore` (`core/save.js`) puts it back where it was.
 */
export function beginCampaign(game) {
  game.missions.start('m1', game);
}
