// The “visits that change”: people who answer differently once the story has moved on.
//
// The script is in `docs/storia/07-radio-kkachi.md`, at the end: they are **optional and
// nobody signposts them**, like 까치's calls. They are not missions — they have no
// phases, no blip, and aren't in the `campaign.js` chain — and they are not radio:
// they are a character who is always there, in the same place, and says something different.
//
// Jo Ok-bun's is the first, because M6 is the first mission that makes it possible. The
// second is **the clerk at the Itaewon 편의점 after M8** (§5.42). The third is **Chun-sik after M9**
// (stage G1b, §5.46).
//
// **The point is fixed, not tied to a phase** (`MissionSystem.standing`): a phase stands as long as
// the mission is under way, and Jo stands behind her counter for the whole game. And as with
// every interactive point in the game **it carries no label saying what you can
// ask**: the prompt is “talk to Jo”, before and after, because the right question is
// the one the player must put together alone — it is one of the three conditions of ending C
// (`06-finali-ed-epilogo.md`).
import { defineJo, sites as sitiM2 } from './m2.js';
import { defineChunsik, poolSite } from './m1.js';
import { findShop } from './places.js';

/**
 * What happens **after M6**. “The right question is to tell her that 구만기 is engraved on your own
 * watch”: the player has had both ingredients — the name and the watch — since the end of
 * M2, and **puts them together themselves**. There is no dialogue choice here (`ui/dialogue.js` has no
 * options, and that was a deliberate decision): whoever reaches the counter after M6 and talks to her asks that
 * question, because it is the one Jae-min has in mind. **Our choice**, and it must be stated.
 */
export function attachVisite(game) {
  const M = game.missions;

  // Jo exists from M2 onwards, even after loading (M2's `prepare` no longer runs).
  M.afterRestore((g) => { if (M.isDone('m2')) defineJo(g); });

  const punto = {
    id: 'jo-visita',
    key: 'E',
    text: 'talk to Jo',
    reach: 56,
    x: 0,
    y: 0,
    // Before M2 the counter isn't hers: it's a shop. And dead, she doesn't answer.
    when: (g) => {
      const s = sitiM2(g).pawn;
      if (s) { punto.shop = s.id; punto.level = s.level; }
      return !!s && M.isDone('m2') && !g.actors.isDead('jo');
    },
    run: (ctx) => {
      if (!M.isDone('m6')) {
        // The same line you take your leave with in M2, and **not an explanation**: Jo doesn't
        // say she doesn't know. She says the question is a different one.
        ctx.talk([{ who: 'Jo', text: '“Come back when you know the right question.”' }]);
        return;
      }
      if (M.flag('accendino')) {
        ctx.talk([{ who: 'Jo', text: '“I gave you what I had to give you. The rest is on the shelves, and you know where.”' }]);
        return;
      }
      ctx.talk([
        { who: 'Jae-min', text: '“구만기. It\'s engraved on the back of my watch.”' },
        { who: 'Jo', text: '“Now you do.” (turns and goes to the right shelf without feeling her way)' },
        { text: 'Jo puts a lighter on the counter. On the bottom, scratched in with a point: 구만기.' },
        { who: 'Jo', text: '“Your father pawned it the day he took you in. He never came back for it.”' },
      ], () => {
        M.setFlag('accendino');
        game.hud.toast('An engraved lighter: 구만기', 4);
        game.audio?.ui('ok');
      });
    },
  };
  M.standing(punto);

  // **The clerk after M8.** “Ah, you're the other one” — and that's it: he adds nothing, ever, for the
  // rest of the game. Unlike Jo **he is not a point to press**: the 편의점 already has its `E`
  // (the price list), and a permanent visit on the same counter would have taken it away from the hungry. He speaks
  // on his own the first time you walk in after M8, **once only** (`flag commesso`, which the
  // save already carries). Our choice. The line from before M8 — “…again?” — is already in the
  // cutscene and in M3, and isn't repeated.
  let conv;
  game.on('floorShown', (shop, idx) => {
    if (!M.isDone('m8') || M.flag('commesso')) return;
    // The same search as M3: two 편의점 would mean two clerks.
    conv = conv || findShop(game, 'conv', { district: 'itaewon', near: game.city.spawn });
    if (!conv || shop.id !== conv.id || idx !== conv.level) return;
    M.setFlag('commesso');
    game.dialogue.play(game, [
      { who: 'Clerk', text: '“Oh, you\'re the other one.”' },
      { text: 'He looks up from his phone, looks at him for a second, and looks back down.' },
    ]);
  });

  // **Chun-sik at the 당구장.** Before M9 he orders for two and talks about Dong-hyeok in the present tense; after, for one
  // and in the past tense, with the script's only line. Our choices, made with the user: after M9 he stays in
  // Busan (he gets off at 서면), so **he isn't on his stool** until M10 is over — the time of a
  // train ride —; and like Jo he is a point to press, not a line that starts on its own.
  const lontano = () => M.active === 'm9' || M.active === 'm10' || (M.isDone('m9') && !M.isDone('m10'));
  const chunsik = () => {
    if (!M.isDone('m1') || game.actors.isDead('chunsik')) return;
    if (lontano()) { game.actors.undefine('chunsik'); return; }
    if (!game.actors.defs.has('chunsik')) defineChunsik(game);
  };
  M.afterRestore(chunsik);
  game.on('missionStart', chunsik);
  game.on('missionDone', chunsik);
  const ordine = {
    id: 'chunsik-visita', key: 'E', text: 'talk to Chun-sik', reach: 50, x: 0, y: 0,
    when: () => {
      const s = poolSite(game);
      if (s) { ordine.shop = s.id; ordine.level = s.level; }
      return !!s && M.isDone('m1') && !lontano() && !!game.actors.get('chunsik');
    },
    run: (ctx) => {
      if (!M.isDone('m9')) {
        ctx.talk([
          { text: 'Chun-sik orders on the phone: two 짜장면, one without onion.' },
          { who: 'Chun-sik', text: '“The one without onion is your father\'s. He always has it like that.”' },
        ]);
        return;
      }
      ctx.talk([
        { text: 'Chun-sik orders a 짜장면 on the phone. Just one, and hangs up.' },
        { who: 'Chun-sik', text: '“Your father used to have it without onion.” (pause) “I can say that now.”' },
      ]);
    },
  };
  M.standing(ordine);
  game.on('floorShown', (shop, idx, f) => {
    const s = poolSite(game);
    if (!s || shop.id !== s.id || idx !== s.level) return;
    const p = game.actors.get('chunsik');
    ordine.x = p ? p.x : f.entry.x;
    ordine.y = p ? p.y + 22 : f.entry.y;
  });

  // Jo stands where `actors` put her, not where we please: the position is read again every
  // time the floor plan opens (the same trick as `joPoint` in M2).
  game.on('floorShown', (shop, idx, f) => {
    const s = sitiM2(game).pawn;
    if (!s || shop.id !== s.id || idx !== s.level) return;
    const p = game.actors.get('jo');
    punto.shop = s.id;
    punto.level = s.level;
    punto.x = p ? p.x : f.entry.x;
    punto.y = p ? p.y + 22 : f.entry.y;
  });
}
