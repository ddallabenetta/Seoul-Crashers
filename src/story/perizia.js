// The districts appraised by Hanseong: grey on the map.
//
// The script (`docs/storia/05-atto-3.md`, the opening of Act III; `00-soggetto.md`, “the map goes dark”): from Act III
// on, the districts already appraised are covered by a grey screen. **At the start of the act there are two, by the end
// seven.** It's the villain's progress bar, and nobody names it — no toast, no line, only the map.
//
// It's derived from the story, not saved: how many is a function of the missions done, and **which** follows a fixed
// order — Hongdae first (the seal on the shutter in M1), Gangnam last (the tower). Both maps read `game.appraised`
// (`ui/mapview.js`, `ui/hud.js`) and so does call 23 (`story/kkachi.js`); none of them knows the story.

/** The order of the appraisals. */
const ORDINE = ['hongdae', 'docks', 'itaewon', 'myeongdong', 'gyeonggi', 'gimpo', 'gangnam'];

/** How many districts are grey at this point of the story. */
function quanti(m) {
  if (m.isDone('m12') || m.active === 'm12') return 7;
  if (m.isDone('r4')) return 6;
  if (m.isDone('m11')) return 5;
  if (m.isDone('m10')) return 4;
  if (m.isDone('m9')) return 3;
  if (m.isDone('r3')) return 2;
  return 0;
}

export function attachPerizia(game) {
  const cache = { n: -1, city: null, blocks: [], ids: new Set() };
  const aggiorna = () => {
    const n = quanti(game.missions);
    if (n === cache.n && cache.city === game.city) return cache;
    cache.n = n;
    cache.city = game.city;
    cache.ids = new Set(ORDINE.slice(0, n));
    // The Seoul blocks of those districts: they're what both maps hatch, and they follow the shape the city
    // really has instead of a district's bounding rectangle.
    cache.blocks = n ? game.city.blocks.filter((b) => cache.ids.has(b.district)
      && game.areaAt(b.x + b.w / 2, b.y + b.h / 2)?.id === 'seoul') : [];
    return cache;
  };
  game.appraised = {
    /** The hatched blocks, as rectangles. */
    get blocks() { return aggiorna().blocks; },
    get count() { return aggiorna().n; },
    /** True if (x, y) is in a Seoul district already appraised. */
    at(x, y) {
      const c = aggiorna();
      if (!c.n || game.areaAt(x, y)?.id !== 'seoul') return false;
      return c.ids.has(game.city.districtAt(x, y)?.id);
    },
  };
}
