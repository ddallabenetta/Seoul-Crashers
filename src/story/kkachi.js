// 까치 — quello che dice, e quando.
//
// Il copione sta in `docs/storia/07-radio-kkachi.md` e comanda lui: le battute
// qui sotto sono le sue, parola per parola. Il motore che le fa uscire è
// `core/kkachi.js` e non conosce nessuna di queste righe, come
// `core/missions.js` non conosce nessuna missione (§3).
//
// **Ogni battuta delle ventiquattro è copiata da qualcosa che dice qualcun
// altro**, e la colonna «origine» del copione esiste per tenere l'onestà: se una
// riga non ha un'origine, va riscritta. È il meccanismo con cui il settimo colpo
// di scena si dimostra da solo, quindi i commenti `// origine:` qui sotto non
// sono decorazione — sono la prova, e vanno tenuti aggiornati.
//
// **Le righe di servizio non hanno un'origine, e va bene**: sono quelle in cui
// Kkachi fa *la radio* e non il personaggio. Il patto con il giocatore è un
// altro, ed è più severo: le sente cento volte, quindi ognuna dice **un fatto**
// e nessuna commenta lui. «Frena prima» è un fatto; «guidi male» no.
//
// Delle otto chiamate dell'Atto I, **la ottava aspetta M3** (tappa E): il suo
// predicato è già quello definitivo e resta falso finché quella missione non
// esiste. Non è un pezzo mancante, è una riga che non si è ancora avverata.
import { PLAYER_GANG } from '../entities/turfs.js';
import { HERO_OUTFITS } from '../render/sprites.js';
import { findTurf } from './places.js';
import { airborne } from '../entities/vehicle.js';
import { dist } from '../core/math.js';

/**
 * Quanto costa un pieno, in won. Non esiste un serbatoio in questo gioco: è il
 * metro di paragone di una riga sola (S11), e serve a dire «sei a corto» con un
 * numero che vuol dire qualcosa invece che con una soglia inventata.
 */
const PIENO = 60000;
// Quanto lontano deve essere successo perché valga la pena raccontarlo: un
// cortile perso sotto gli occhi l'ha già visto, e il cartello glielo dice.
const LONTANO = 1200;

const ORE = [null, 'one', 'two', 'three', 'four', 'five', 'six',
  'seven', 'eight', 'nine', 'ten', 'eleven'];

/**
 * The time as a radio would say it. The script writes "Ten past six", which is
 * right at 06:10 and wrong at 07:40: a service line has to state **a fact**, so
 * the time is the real one and the rest of the line is not.
 */
function oraDetta(dc) {
  const h = Math.floor(dc.hour);
  const m = dc.minutes;
  const nome = (hh) => (hh % 24 === 0 ? 'midnight' : hh % 24 === 12 ? 'noon' : ORE[hh % 12]);
  let s;
  if (m === 0) s = h % 12 === 0 ? nome(h) : `${nome(h)} o'clock`;
  else if (m === 15) s = `quarter past ${nome(h)}`;
  else if (m === 30) s = `half past ${nome(h)}`;
  else if (m === 45) s = `quarter to ${nome(h + 1)}`;
  else s = `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
  return s[0].toUpperCase() + s.slice(1);
}

/** In quale delle tre città. Gli id dei distretti si ripetono, le città no (§5.25). */
function distretto(game, id) {
  return game.player.district?.id === id && game.areaAt(game.player.x, game.player.y)?.id === 'seoul';
}

/**
 * Sul ponte del 한강. Il fiume disegnato è solo quello di Seoul (`korea.river`),
 * e le sue campate sono le uniche che valgono: il ponte di Gwangalli è a Busan e
 * questa chiamata è dell'Atto I.
 */
function sulPonte(game) {
  const r = game.city.river;
  if (!r || !r.bridges?.length) return false;
  const { x, y } = game.player;
  if (y < r.y0 - 10 || y > r.y1 + 10) return false;
  return r.bridges.some((b) => Math.abs(x - b.x) < b.w / 2 + 6);
}

/** Il cortile di una banda a portata di sguardo: un raggio, non un'inquadratura. */
function davantiAlCortile(game, gangId, raggio = 520) {
  const y = findTurf(game, gangId, game.player);
  return !!y && dist(game.player.x, game.player.y, y.x, y.y) < raggio;
}

/** Una volante ferma nei paraggi: quelle di quartiere e quelle della caccia. */
function volanteFerma(game) {
  const pl = game.player;
  for (const v of game.vehicles) {
    if (v.kind !== 'police' || v.dead || v.driver === 'player') continue;
    if (Math.abs(v.speed) > 14) continue;
    if (dist(v.x, v.y, pl.x, pl.y) < 900) return true;
  }
  return false;
}

/**
 * In campagna: l'area che non è né Seoul né Busan né Jeju (`areaAt` torna `null`), oppure il
 * distretto di 경기도 dentro Seoul. A bordo di un mezzo di terra — chi naviga o vola ha la sua
 * chiamata (la 10) — perché «prima volta in campagna» è una cosa che si fa guidando.
 */
function inCampagna(game) {
  const pl = game.player;
  const v = pl.vehicle;
  if (!v || pl.onFoot || airborne(v)) return false;
  const area = game.areaAt(pl.x, pl.y);
  return !area || (area.id === 'seoul' && pl.district?.id === 'gyeonggi');
}

/** Un ingresso della metro di Seoul a portata di sguardo, mentre si guida. */
function vicinoAllaMetro(game, raggio = 380) {
  const pl = game.player;
  if (!pl.vehicle || pl.onFoot) return false;
  for (const s of game.city.transitStations || []) {
    if (s.region && s.region !== 'seoul') continue;
    const e = game.metro.entranceOf(s);
    if (dist(pl.x, pl.y, e.x, e.y) < raggio) return true;
  }
  return false;
}

/**
 * Il 장례식장 di Hongdae. Il gioco non ha un edificio che si chiami così, e i funerali coreani si
 * tengono **nelle sale annesse agli ospedali**: è quello del distretto, e qui si cerca una volta
 * sola. Torna `null` se Seoul non ne ha uno.
 */
let _funerale;
function funerale(game) {
  if (_funerale === undefined || _funerale?.city !== game.city) {
    const h = (game.city.hospitals || []).find((q) => q.district === 'hongdae' && game.areaAt(q.x, q.y)?.id === 'seoul');
    _funerale = h ? { x: h.x, y: h.y, city: game.city } : { city: game.city, none: true };
  }
  return _funerale.none ? null : _funerale;
}

/**
 * Da quanto si guida dopo mezzanotte senza stelle. **Non è un timer a parte**: `Kkachi.pickCall`
 * guarda i predicati solo mentre si guida e senza stelle, quindi vale la regola «si valuta
 * ogni mezzo secondo quando può parlare». Un buco più lungo di `BUCO` secondi fra due
 * valutazioni (sceso dall'auto, un'inseguita, un menu lungo) azzera il conto.
 */
const BUCO = 20;
const DIECI_MINUTI = 600;
let calmo = { da: null, ultimo: 0 };

// --- le otto chiamate dell'Atto I -------------------------------------------------
//
// L'ordine di questa tabella *è* la priorità: se due predicati sono veri nello
// stesso istante parla il primo, e l'altro aspetta il prossimo giro. Sono messe
// in modo che la più rara stia sopra la più facile.

export const CHIAMATE = [
  {
    // origine: il narratore, pannello 4 della cutscene iniziale.
    id: 'a1-ponte',
    when: (game) => sulPonte(game),
    lines: [
      { kkachi: true, text: '“Three bridges for twenty-three million people. When they close one, for two days the city is a different city.”' },
      { who: 'Jae-min', text: '“And who closes them?”' },
      { kkachi: true, text: '“The people who need you to go the way they tell you.”' },
    ],
  },
  {
    // origine: nessuna — **è la prima invenzione**, e il giocatore può
    // verificarla: quella statistica non l'ha mai tenuta nessuno.
    id: 'a1-pioggia',
    when: (game) => game.dayCycle.rain > 0.2,
    lines: [
      { kkachi: true, text: '“When it rains people buy more and steal less. It\'s the only statistic in the neighbourhood that has never been wrong.”' },
      { who: 'Jae-min', text: '“Who kept it?”' },
      { kkachi: true, text: '“Someone who was always at the window.”' },
    ],
  },
  {
    // origine: Chun-sik, M1.
    id: 'a1-armeria',
    when: (game, k) => k.since('armeria', game) < 300,
    lines: [
      { kkachi: true, text: '“You don\'t need it. You need people to see you have it. Those are two different jobs and you pay the same price for both.”' },
    ],
  },
  {
    // origine: Ryu, M12 — **detta prima**. Il conto delle morti è `stats.deaths`,
    // lo stesso che leggerà M12: averne due sarebbe averne uno sbagliato.
    id: 'a1-ospedale',
    when: (game, k) => game.stats.deaths >= 3 && k.since('ospedale', game) < 600,
    lines: [
      { kkachi: true, text: '“They put you back together in a hurry. There are places that wouldn\'t put you back together at all.”' },
      { who: 'Jae-min', text: '“Who\'s paying?”' },
      { kkachi: true, text: '“Whoever needs you walking.”' },
    ],
  },
  {
    // origine: Chun-sik, pannello 17. **Il bomber conta**: `outfit` 0 è il nero
    // del 백호파 (`render/sprites.js`), quello che Jae-min si è trovato addosso
    // in M1, e chi si è cambiato al 옷가게 non si sente dire di non metterlo.
    id: 'a1-gangnam',
    when: (game) => game.player.outfit === 0 && distretto(game, 'gangnam'),
    lines: [
      { kkachi: true, text: '“Don\'t wear it here.”' },
      { who: 'Jae-min', text: '“I\'ve been told.”' },
      { kkachi: true, text: '“Then it was me.”' },
    ],
  },
  {
    // origine: nessuna. È la battuta che dice chi è Jae-min in quattro righe.
    id: 'a1-nottefonda',
    when: (game) => game.dayCycle.hour >= 3 && game.dayCycle.hour < 4.8,
    lines: [
      { kkachi: true, text: '“At this hour there are three kinds of people on the street: those heading home, those who never went home, and those working. Which are you?”' },
      { who: 'Jae-min', text: '“The fourth.”' },
      { kkachi: true, text: '“There is no fourth.”' },
      { who: 'Jae-min', text: '“Exactly.”' },
    ],
  },
  {
    // origine: il referto di M4, `171 cm` — **rovesciata**. È il secondo indizio
    // dei due Jae-min, e arriva molto prima che il referto si possa leggere.
    id: 'a1-furto',
    when: (game, k) => k.since('furtoVisto', game) < 45,
    lines: [
      { kkachi: true, text: '“Now that lady will tell everyone about a man one metre eighty-three tall.”' },
      { who: 'Jae-min', text: '“I\'m one metre seventy-eight.”' },
      { kkachi: true, text: '“Yes. But that\'s the height they always give.”' },
    ],
  },
  {
    // origine: nessuna. **Aspetta M3** (tappa E): fino ad allora il predicato è
    // falso, e questa riga non esiste per nessuno.
    id: 'a1-itaewon',
    when: (game) => game.missions.isDone('m3') && distretto(game, 'itaewon'),
    lines: [
      { kkachi: true, text: '“Tuesdays and Fridays. Twelve years. Multiply it out and you get a sum that won\'t fit in an envelope.”' },
      { who: 'Jae-min', text: '“And where does it end up?”' },
      { kkachi: true, text: '“In the appraisals. Somebody pays for them, and that somebody is you.”' },
    ],
  },

  // === Le chiamate dell'Atto II legate a M5 e M6 ===============================
  //
  // Delle otto dell'Atto II **tre** stanno qui perché il copione le lega a un momento
  // preciso di queste due missioni; le altre cinque (campagna, primo volo, metro, la
  // mezzanotte senza stelle, il 장례식장) sono della seconda metà della tappa F. Come le
  // altre, ognuna è copiata da qualcosa che qualcun altro dice. L'ordine è la
  // priorità: la riga del 1992, che vale un quarto d'ora, sopra la geografica, e questa
  // sopra quella che dipende da un abito.
  {
    // origine: nessuna. Il copione la dà come «—»: è la riga in cui Kkachi, domandato
    // su una parola che ha appena letto in un faldone, risponde con la stessa due volte.
    // Vale **dopo aver letto la pagina del 1992** (M6, `kkachi.mark('riga1992')`) e dura
    // un quarto d'ora di gioco: oltre, la domanda non ha più niente a cui appoggiarsi.
    id: 'a2-riga',
    when: (game, k) => k.since('riga1992', game) < 900,
    lines: [
      { who: 'Jae-min', text: '“What\'s an acquisition?”' },
      { kkachi: true, text: '“A line on a balance sheet.”' },
      { who: 'Jae-min', text: '“And a child?”' },
      { kkachi: true, text: '“A line on a balance sheet.”' },
    ],
  },
  {
    // origine: Kkachi, M6 (pannello 8: «So quello che è stato detto ad alta voce») —
    // **anticipata**: il giocatore la sente passando davanti a Pyo, e la riga di M6 che
    // la spiega arriva dopo. Aspetta M5, perché «un altro nome» è quello che Pyo ha
    // detto e ha corretto.
    id: 'a2-pyo',
    when: (game) => game.missions.isDone('m5') && davantiAlCortile(game, 'hwangso'),
    lines: [
      { kkachi: true, text: '“Old Pyo called you by another name.”' },
      { who: 'Jae-min', text: '“How do you know?”' },
      { kkachi: true, text: '“Because he said it out loud.”' },
    ],
  },
  {
    // origine: Ha-eun, M3 («Bel giubbotto. Le sta grande.»). Aspetta M3 per la stessa
    // ragione per cui `a1-itaewon` aspetta la sua: la copia non esiste prima dell'originale.
    // Il predicato è l'**abito addosso**, non l'acquisto: `HERO_OUTFITS` ha cinque giacche
    // e quella che conta è `suit`.
    id: 'a2-completo',
    when: (game) => game.missions.isDone('m3') && HERO_OUTFITS[game.player.outfit]?.id === 'suit',
    lines: [
      { kkachi: true, text: '“It doesn\'t suit you.”' },
      { who: 'Jae-min', text: '“It\'s my size.”' },
      { kkachi: true, text: '“I didn\'t say it\'s too small. I said it doesn\'t suit you.”' },
    ],
  },

  // === Le altre cinque dell'Atto II (T8, §5.42) ================================
  //
  // Con queste le otto sono tutte: la 9, la 10, la 13, la 15 e la 16. Tre aspettano
  // l'originale (M7 e il copione dell'apertura), due non l'hanno e parlano quando il mondo lo
  // dice. L'ordine è la priorità, e le più rare stanno sopra.
  {
    // origine: **Byeon, M7** (la cella, dalla parte della sua rabbia: «Qui si demolisce senza
    // gru…»). Il copione la dà a Ryu in M6, ma Ryu non la dice in nessuna delle sue righe: la
    // riga è stata messa dove un capocantiere si rifiuta di parlare, perché la regola 3 vuole
    // che l'originale **esista**, non che stia dove il copione l'aveva immaginato.
    id: 'a2-campagna',
    when: (game) => game.missions.isDone('m7') && inCampagna(game),
    lines: [
      { kkachi: true, text: '“Here you demolish without a crane. You just stop repairing the streets and wait six years.”' },
    ],
  },
  {
    // origine: nessuna. **La risposta è vuota**: è la prima volta che Kkachi non ne ha una, e si
    // sente perché la ripete con le stesse parole — «quelli che guardano da lassù» è la
    // domanda scritta al contrario. Nell'Atto II, e non prima: chi vola con la storia ancora
    // ferma al primo atto la sente comunque, perché volare si può dal primo minuto.
    id: 'a2-volo',
    when: (game) => game.missions.isDone('r1') && !!game.player.vehicle && airborne(game.player.vehicle),
    lines: [
      { kkachi: true, text: '“From up there you can\'t see who owes what to whom. That\'s why they like looking down from up there.”' },
      { who: 'Jae-min', text: '“Who\'s they?”' },
      { kkachi: true, text: '“…The ones looking down from up there.”' },
    ],
  },
  {
    // origine: Kkachi, M7 («Là dentro non c'è una macchina accesa. Io sto dove c'è una radio
    // accesa»). **Dice la stessa cosa dall'altra parte**: sotto non ci sarà nessuno a
    // sentirlo. Si sente avvicinandosi a una scala, **prima** di scendere (a piedi non parla),
    // e la seconda metà — sette secondi dopo, in banchina, **nessuna risposta** — non è una
    // riga di radio ma un toast di Jae-min (`attachKkachi`, `metroDwell`).
    id: 'a2-metro',
    when: (game) => game.missions.isDone('m7') && !(game.stats.metro > 0) && vicinoAllaMetro(game),
    lines: [
      { kkachi: true, text: '“I can\'t hear you down there. It\'s the only place in the city where you\'re alone.”' },
    ],
  },
  {
    // origine: Jo, M2 — **il silenzio come risposta**: in M2 Jo non risponde alla domanda e
    // basta, e qui Kkachi chiude con la stessa mancanza. Il predicato è l'unico stateful della
    // tabella: dieci minuti di gioco fra mezzanotte e le cinque, guidando e **senza stelle** —
    // quando ne ha una `Kkachi` tace (regola 4) e il conto si perde da solo.
    id: 'a2-mezzanotte',
    when: (game) => {
      const h = game.dayCycle.hour;
      const ora = game.time;
      if (calmo.da === null || ora - calmo.ultimo > BUCO || h >= 5) calmo.da = h < 5 ? ora : null;
      calmo.ultimo = ora;
      return game.missions.isDone('m2') && h < 5 && calmo.da !== null && ora - calmo.da >= DIECI_MINUTI;
    },
    lines: [
      { kkachi: true, text: '“Nobody is looking for you now. Enjoy it, it won\'t last and it won\'t come back.”' },
      { who: 'Jae-min', text: '…' },
      { kkachi: true, text: '“Well done.”' },
    ],
  },
  {
    // origine: il narratore, pannello 12 della cutscene («Buste di condoglianze. Sono tre. La più
    // spessa è di 한성개발»). Il copione la dà a Chun-sik in R1, che quelle buste non nomina mai:
    // l'originale vero è quel pannello, e dice la stessa cosa. Il 장례식장 di Hongdae è la sala
    // dell'ospedale del distretto — il gioco non ha un edificio con quel nome, e i funerali
    // coreani si fanno lì.
    id: 'a2-funerale',
    when: (game) => {
      if (!game.missions.isDone('r1')) return false;
      const f = funerale(game);
      const pl = game.player;
      return !!f && !!pl.vehicle && !pl.onFoot && dist(pl.x, pl.y, f.x, f.y) < 260;
    },
    lines: [
      { kkachi: true, text: '“White envelopes get counted the next day. Whoever put in the most usually has the most to be forgiven for.”' },
    ],
  },

  // --- l'Atto III -------------------------------------------------------------------
  {
    // origine: Ko Eun-bi, M10 («Quattrocento chilometri e non cambia niente…»). **Aspetta M10**, perché
    // la si copia dopo averla sentita: è quindi il ritorno verso Seoul, o un altro viaggio dopo. «Da
    // solo» non è un controllo in più — con un passeggero a bordo 까치 tace già.
    id: 'a3-gyeongbu',
    when: (game) => game.missions.isDone('m10') && sullaGyeongbu(game),
    lines: [
      { kkachi: true, text: '“Four hundred kilometres and nothing changes. It\'s all the same country, and that\'s the problem: there\'s nowhere they don\'t reach.”' },
    ],
  },
  {
    // origine: Chun-sik, tutto l'Atto I («tuo padre dice»). **Aspetta M9**: Jae-min dice «diceva»
    // perché la confessione glielo ha insegnato, e Kkachi si corregge al contrario. La prima volta a
    // Busan è dentro M9, con Chun-sik a bordo e la radio zitta: quindi vale la prima volta da soli.
    id: 'a3-busan',
    when: (game) => {
      const pl = game.player;
      return game.missions.isDone('m9') && !!pl.vehicle && !pl.onFoot
        && game.areaAt(pl.x, pl.y)?.id === 'busan';
    },
    lines: [
      { kkachi: true, text: '“They talk differently here. Your father used to say that in Busan people lie louder but less often.”' },
      { who: 'Jae-min', text: '“Used to say.”' },
      { kkachi: true, text: '“Says.”' },
    ],
  },
];

/** Sulla Gyeongbu, fuori dalle tre città: la stessa fascia in cui M9 mette la nebbia. */
function sullaGyeongbu(game) {
  const ex = game.city.expressway;
  const pl = game.player;
  const v = pl.vehicle;
  if (!ex || !v || pl.onFoot || airborne(v) || game.areaAt(pl.x, pl.y)) return false;
  return Math.abs(pl.y - (ex.yAt ? ex.yAt(pl.x) : ex.y)) < 400 && pl.x > ex.exit.x - 400;
}

// --- le righe di servizio ------------------------------------------------------------
//
// Prima le quattro che non dipendono da una salita in macchina (`boarding`
// assente): sono le più rare e le più informative, e messe in fondo non le
// sentirebbe mai nessuno — a qualunque ora del giorno una delle dodici di salita
// è vera, e vincerebbe sempre lei.
//
// Poi le dodici del copione, **e non nell'ordine in cui sono scritte lì**: quella
// tabella è un elenco, questa è una priorità. Le situazionali stanno sopra le
// meteorologiche e le meteorologiche sopra l'orologio, perché l'orologio è vero
// sempre e le altre quasi mai.

export const SERVIZIO = [
  {
    id: 'cella',
    when: (game, k) => k.since('cella', game) < 600,
    rest: 3600,
    line: 'Six hours. They took your weapons and a fifth of your cash. The neighbourhood knew before you did.',
  },
  {
    // Il debito che i cortili avevano lasciato aperto (§5.31): una guerra ti
    // porta via un territorio e lo scopri tornando. Adesso te lo dice lui, e solo
    // se non c'eri — quello che è successo sotto i tuoi occhi l'hai già visto.
    id: 'cortile',
    when: (game, k) => k.since('cortile', game) < 900,
    rest: 600,
    line: (game, k) => {
      const p = k.value('cortile');
      return p ? `${p.place}: they've repainted the wall. The tag belongs to the ${p.hangul} now.` : null;
    },
  },
  {
    // §5.14: la radio è l'unica cosa che parla con la rete. Le battute di Kkachi
    // no, ma il pretesto è comodo e il copione dice di usarlo.
    id: 'rete',
    when: (game) => game.radio.discovered && !game.radio.stations.some((s) => !s.kkachi),
    rest: 1800,
    line: 'The city is silent tonight. Come back tomorrow.',
  },
  {
    id: 'fermo',
    when: (game, k) => k.idleT > 120,
    rest: 240,
    line: 'If you\'ve fallen asleep, that\'s fine. If you\'re thinking, tell me and I\'ll keep quiet.',
  },

  {
    id: 's10-rubata',
    boarding: true,
    when: (game, k) => k.since('furto', game) < 30,
    line: 'The owner is already on the phone. He needs nine minutes to be believed.',
  },
  {
    id: 's9-malandata',
    boarding: true,
    when: (game) => {
      const v = game.player.vehicle;
      return !!v && (v.flatTires || v.hp < v.maxHp * 0.5);
    },
    line: 'This car is making a noise it wasn\'t making two days ago. It\'s not a problem until you stop.',
  },
  {
    id: 's8-volante',
    boarding: true,
    when: (game) => volanteFerma(game),
    line: 'There\'s a squad car parked two streets over. Has been for twenty minutes.',
  },
  {
    id: 's12-distretto',
    boarding: true,
    when: (game, k) => k.since('distrettoNuovo', game) < 90,
    line: 'You\'ve never been here. It shows in the way you look at the house numbers.',
  },
  {
    id: 's11-contanti',
    boarding: true,
    when: (game) => game.player.money < PIENO,
    line: 'You have less in your pocket than a full tank costs. That\'s not a judgement, it\'s information.',
  },
  {
    id: 's7-temporale',
    boarding: true,
    when: (game) => game.dayCycle.rain > 0.85,
    line: 'In this weather the squad cars wait under the overpasses. You know where they are, they know where you are.',
  },
  {
    id: 's6-pioggia',
    boarding: true,
    when: (game) => game.dayCycle.rain > 0.2,
    line: 'It\'s been raining for three hours. Brake earlier.',
  },
  {
    id: 's1-mattina',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 5 && game.dayCycle.hour < 8,
    line: (game) => `${oraDetta(game.dayCycle)}. Traffic is coming in from the south: at this hour, whoever drives into Seoul is coming to work.`,
  },
  {
    id: 's2-punta',
    boarding: true,
    when: (game) => {
      const h = game.dayCycle.hour;
      return (h >= 8 && h < 9.5) || (h >= 18 && h < 19.5);
    },
    line: 'Right now nobody drives, they queue. Take the alleys and you\'ll get there faster and still go wrong.',
  },
  {
    id: 's5-notte',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 2 && game.dayCycle.hour < 5,
    line: 'Three cars on the whole street, and two are parked.',
  },
  {
    id: 's4-insegne',
    boarding: true,
    when: (game) => game.dayCycle.hour >= 18.5 && game.dayCycle.hour < 24,
    line: 'The signs come on in waves: first the 편의점, then the 술집, and last whoever is behind on the electricity bill.',
  },
  {
    id: 's3-pomeriggio',
    boarding: true,
    when: (game) => {
      const h = game.dayCycle.hour;
      return h >= 12 && h < 18 && game.dayCycle.rain < 0.05 && game.dayCycle.weather.cloud < 0.3;
    },
    line: 'Nice day. You can see the whole neighbourhood, and the whole neighbourhood can see you.',
  },
];

/**
 * I fatti del mondo che i predicati leggono. Passano tutti dal bus (§5.27), e
 * questo è l'unico posto in cui la tabella di Kkachi tocca il resto del gioco:
 * nessun sistema sa che esiste una radio che lo guarda.
 */
export function attachKkachi(game) {
  const k = game.kkachi;
  k.register(CHIAMATE);
  k.registerService(SERVIZIO);

  game.on('respawn', () => k.mark('ospedale', game));
  game.on('busted', () => k.mark('cella', game));
  game.on('enterVehicle', (v, witness) => {
    if (!v.occupiedTheft) return;
    k.mark('furto', game);
    if (witness) k.mark('furtoVisto', game);
  });
  game.on('shopBuy', (item, floor) => {
    if (floor?.biz?.id === 'guns') k.mark('armeria', game);
  });
  game.on('districtChange', (d, isNew) => {
    if (isNew) k.mark('distrettoNuovo', game);
  });
  // **La seconda metà della chiamata 13**: sette secondi in banchina, e nessuna risposta. Non è una
  // riga di radio — sotto terra la radio non c'è, ed è tutto il punto — ma una domanda a vuoto. Si
  // dice una volta sola, e si segna fra le chiamate (non conta per il finale: `heard` non cambia).
  game.on('metroDwell', () => {
    if (!k.done.has('a2-metro') || k.done.has('a2-metro-vuoto')) return;
    k.done.add('a2-metro-vuoto');
    game.hud.toast('Jae-min: “…Kkachi?” — no answer', 4.6);
  });
  calmo = { da: null, ultimo: 0 };
  _funerale = undefined;
  game.on('turfClaimed', (t, gangId, how, wasMine) => {
    if (!wasMine || gangId === PLAYER_GANG) return;
    // Solo quello che non ha visto: il cartello a terra lo dice già a chi c'era.
    if (dist(t.cx, t.cy, game.player.x, game.player.y) < LONTANO) return;
    k.mark('cortile', game, { place: t.place, hangul: t.hangul });
  });
}
