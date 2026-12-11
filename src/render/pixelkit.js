// The panels' characters, in pixel art.
//
// Decision taken with the user: in the panels the subjects must **be visible and
// recognisable**, not interchangeable silhouettes. The style is the project's
// reference (*GTA: Chinatown Wars*): chunky pixels, few colours,
// no interpolation. The usual constraint applies — no assets, everything generated
// by code — with the same offscreen cache as `sprites.js`.
//
// **Where identity lies: in the head.** Each character is a hand-written 24×24 grid of
// characters, which reads in the source the way a sprite
// reads. It isn't typographic laziness: a face is recognised from three well-placed
// pixels — Chun-sik's receding hairline, the taxi driver's visor, the
// clerk's fringe — and those three pixels must be *seen* while writing them.
//
// **Where it doesn't: in the body.** Body, arms, legs and poses are parametric, one
// rectangle per piece, because an extra pose should cost four lines and not
// a new grid. The same head works standing, sitting and from behind.
//
// **Expressions are overlaid, not redrawn.** The grid carries the face at
// rest; eyes and mouth are rewritten on top, in the cells the model reserves
// for them (`EYE_L`, `EYE_R`, `MOUTH`). Four states are enough — still, talking, laughing,
// eyes down — and they cost a handful of rectangles instead of four grids
// per character.
//
// A pixel here is **always** a square of side `scale`, with `scale` an integer and the
// coordinates rounded: half a pixel of scale and the squares come out with different
// widths, which is the quickest way to make pixel art look broken.

// --- the head model -----------------------------------------------------------
//
// All grids are 24×24 and share the same layout, so the
// expressions know where to look without each character declaring its own
// coordinates:
//
//   columns 0-2 and 21-23  air and outline
//   columns 3-20           the face (18 cells)
//   rows    1-8            hair / headwear
//   row     11             eyebrows
//   row     12             eyes           → EYE_L = 5-8, EYE_R = 15-18
//   rows    14-15          nose
//   row     17             mouth          → MOUTH = 9-14
//   rows    19-22          jaw
//   row     23             neck
import { assetFor } from './assets.js';

const EYE_L = { x: 5, w: 4 };
const EYE_R = { x: 15, w: 4 };
const MOUTH = { x: 9, w: 6 };
const EYE_ROW = 12;
const MOUTH_ROW = 17;
export const HEAD_UNITS = 24;

// The characters, the same for everyone:
//   .  transparent      #  ink               h  hair         H  light hair
//   s  skin             S  skin in light     d  skin in shadow
//   w  white of the eye                      c  own colour (headwear)
//   C  colour in light  a  accent (frames, visor, scar)
const HEADS = {
  // Seo Jae-min. Short full hair, narrow eyes, square jaw, straight
  // mouth: in the panels he never smiles, and that's how he's recognised from
  // far away even before the face.
  jaemin: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhhhhhhhhhhhhhh#...',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#Hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssSS#..',
    '..#ss###ssssssss###ss#..',
    '..#ssw##wssssssw##wss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Ahn Chun-sik. Sixty-one and looks every year of it: broad face, grey hair
  // swept back with receding temples, thick high eyebrows, eyes reduced
  // to two cheerful slits, open mouth. He's the only one laughing, in the whole scene.
  chunsik: [
    '........................',
    '.......##########.......',
    '.....##hhhhhhhhhh##.....',
    '...##hhhhhhhhhhhhhh##...',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hHhhhhhhhhhhhhhhHh#..',
    '..#ssshhhhhhhhhhhhsss#..',
    '..#ssssHhhhhhhhhhssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#s####ssssssss####s#..',
    '..#ss#ww#ssssss#ww#ss#..',
    '..#s####ssssssss####s#..',
    '..#sssssss####sssssss#..',
    '..#ssssssdd##ddssssss#..',
    '..#ssss#ssssssss#ssss#..',
    '..#sssss########sssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '..#ssssssssssssssssss#..',
    '...#ssss########ssss#...',
    '.....##############.....',
    '........#ssssss#........',
  ],

  // The taxi driver. He has no name and doesn't need one: he has a peaked cap and
  // glasses, and they're the two things seen first in a panel.
  tassista: [
    '........................',
    '.....##cccccccccc##.....',
    '...##cccccccccccccc##...',
    '..#CCCCCCCCCCCCCCCCCC#..',
    '..#cccccccccccccccccc#..',
    '.#aaaaaaaaaaaaaaaaaaaa#.',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ss###ssssssss###ss#..',
    '..#saaaaaaaaaaaaaaaas#..',
    '..#sawwwwassssawwwwas#..',
    '..#saw##wassssaw##was#..',
    '..#saaaaaassssaaaaaas#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssshhhhssssssss..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '....#ssssssssssssss#....',
    '.....##ssssssssss##.....',
    '.......##########.......',
    '.........#ssss#.........',
  ],

  // The 편의점 clerk. Nineteen: long fringe over the eyes, narrow
  // face, large eyes and small mouth. He must read as “a boy” in the middle of a
  // scene full of sixty-year-old men.
  commesso: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhhhhhhhhhhhhhh#...',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhssssssssssshhhh#..',
    '..#ssssssssssssssssss#..',
    '..#sss##ssssssss##sss#..',
    '..#ssww#wwssssww#wwss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#ssssssssdssssssssS#..',
    '..#sssssss####sssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '....#ssssssssssssss#....',
    '......##ssssssss##......',
    '........########........',
    '.........#ssss#.........',
  ],

  // Seo Dong-hyeok, the father. He's seen only once, and dead: he's the portrait
  // on the funeral table, and must be remembered for three acts.
  //
  // THE SCAR IS ON THE VIEWER'S RIGHT (column 16, rows 13-16). In
  // reality he has it on his right cheek, so in a straight photo it would appear on the
  // left: **this photo is mirrored**, and it's the game's first clue
  // (it comes back in M4). It isn't a drawing error and must not be “corrected”.
  donghyeok: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhhhhhhhhhhhhhh#...',
    '..#HHhhhhhhhhhhhhhhHH#..',
    '..#HHhhhhhhhhhhhhhhHH#..',
    '..#HHhhhhhhhhhhhhhhHH#..',
    '..#sshhhhhhhhhhhhhhss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#s#####ssssss#####s#..',
    '..#ssw##wssssssw##wss#..',
    '..#sssssssssssssasssS#..',
    '..#ssssssss##sssasssS#..',
    '..#sssssssdd#sssasssS#..',
    '..#sssssssssssssasssS#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],
  // Jo Ok-bun. Seventy-eight, tight grey perm, small head. Her
  // **closed eyes are in the grid**, not in the expression: she has been blind for nine
  // years, and in every panel she appears in she doesn't open them. Whoever draws her in a
  // new panel should use `fermo` or `parla` — `giu` rewrites her eyes with
  // skin and opens her face again.
  jo: [
    '........................',
    '.....##############.....',
    '...##hhhhhhhhhhhhhh##...',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hHhhhhhhhhhhhhhhHh#..',
    '..#hhHhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#shhhhhhhhhhhhhhhhs#..',
    '..#sshhhhhhhhhhhhhhss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssSS#..',
    '..#ss###ssssssss###ss#..',
    '..#ss####ssssss####ss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#sssssss####sssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Yoon Ha-eun, homicide inspector from 종로. Forty-five, seventeen years
  // of service. **Her tied-up hair is her face**: the bun sticks out of the
  // profile on the right, and it's the only silhouette in the cast that juts out of the head — at
  // this scale it's recognised before the features, which is what a character
  // who appears for two panels and returns five missions later needs.
  // Straight eyebrows and straight mouth: she just looks, as in the scene.
  haeun: [
    '........................',
    '.......##########.......',
    '.....##hhhhhhhhhh##.....',
    '...##hhhhhhhhhhhhhh##...',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hHhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#hh',
    '..#sshhhhhhhhhhhhhhss#hh',
    '..#ssssssssssssssssss#hh',
    '..#ssssssssssssssssss#h.',
    '..#ssssssssssssssssSS#..',
    '..#s####ssssssss####s#..',
    '..#ssw##wssssssw##wss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Oh Se-jung, forensic pathologist. Sixty-two, and what you see of him is **the grey
  // moustache**: it's the only thing that separates him from Chun-sik in a night panel,
  // and it sits on a row the expressions don't rewrite (16, above the
  // mouth). High receding temples and a long face: someone who has been signing for thirty years.
  sejung: [
    '........................',
    '.......##########.......',
    '.....##hhhhhhhhhh##.....',
    '...##hhhhhhhhhhhhhh##...',
    '..#sshhhhhhhhhhhhhhss#..',
    '..#sssHhhhhhhhhhhHsss#..',
    '..#sssssshhhhhhssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssSS#..',
    '..#ss###ssssssss###ss#..',
    '..#ssw##wssssssw##wss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#sssssHHHHHHHHsssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Jeong Han-su, director of the 병원. **His glasses are his face**: a
  // three-row frame, which at this scale is the only thing that reads from
  // far away. Grey hair with high receding temples, straight mouth: he doesn't comment and
  // isn't moved, and that's what he must say before opening his mouth.
  jeong: [
    '........................',
    '.......##########.......',
    '.....##hhhhhhhhhh##.....',
    '...##hhhhhhhhhhhhhh##...',
    '..#shhhhhhhhhhhhhhhhs#..',
    '..#sshhhhhhhhhhhhhhss#..',
    '..#sssHhhhhhhhhhhHsss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssSS#..',
    '..#saaaaaassssaaaaaas#..',
    '..#saw##wasaasaw##was#..',
    '..#saaaaaassssaaaaaas#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Pyo Man-deok, sixty-six, Gangnam's loan shark. **His bald head is his
  // face**: a dome of skin with a white fringe at the sides and a white goatee
  // below — in the cast he's the only one with no hair on top, and at this scale he's
  // recognised before you see his eyes. The thick white eyebrows sit
  // on row 10 and the heavy eyelids on 11: he looks at half-mast, like someone who has
  // already counted what's in your pocket. The forehead wrinkles and the bags under the
  // eyes are his age; the rest is still, because he moves with his fan.
  pyo: [
    '........................',
    '.......##########.......',
    '.....##sssSSSSsss##.....',
    '...##sssssSSSSsssss##...',
    '..#hhsssssssssssssshh#..',
    '..#hHssssssSSssssssHh#..',
    '..#hhsssssssssssssshh#..',
    '..#shhsssssssssssshhs#..',
    '..#ssssssssssssssssss#..',
    '..#sssddddddddddddsss#..',
    '..#sHHHHssssssssHHHHs#..',
    '..#s####ssssssss####s#..',
    '..#ssw##wssssssw##wss#..',
    '..#sddddssssssssdddds#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssdssssssssssssdss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssHHHHHHHHssss#...',
    '...#sssssHHHHHHsssss#...',
    '....##ssssHHHHssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // The baby. It has no name in the script and is the same in R2's kitchen and in
  // Pyo's photo: three months old, maybe four. What makes it small isn't the body —
  // which is the same parametric one as everyone's — but the head: round, with a high forehead and
  // a tuft of black hair **only on top**, eyes low and wide, two
  // pink cheeks (`a`) and a four-cell mouth. It's on a page of panels
  // where everyone else is sixty, so it's enough for it to be round.
  bambino: [
    '........................',
    '........########........',
    '......##hhhhhhhh##......',
    '....##hhhhhhhhhhhh##....',
    '...#ssshhhhhhhhhhsss#...',
    '..#ssssssshhhhsssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssSS#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssw##wssssssw##wss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssdsssssss#..',
    '..#saassssssssssssaas#..',
    '..#saassssssssssssaas#..',
    '..#ssssssss####ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '....#ssssssssssssss#....',
    '.....##ssssssssss##.....',
    '.......##########.......',
    '.........#ssss#.........',
  ],

  // Ku Man-gi at thirty, in the photo Pyo keeps inside his fan. A close relative
  // of Jae-min, and he must read as such: same jaw, but **the sideburns and the moustache**
  // — which Jae-min doesn't have — and a side parting. He has no scars: it's the
  // only thing the narrator says about him, and the panel must let it be seen.
  kumangi: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhhhhhhhhhhhhhh#...',
    '..#hhhhhhhHhhhhhhhhhh#..',
    '..#hhhhhhHHhhhhhhhhhh#..',
    '..#hhhhhhHhhhhhhhhhhh#..',
    '..#hhhhHhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hssssssssssssssssh#..',
    '..#hsssssssssssssssSh#..',
    '..#hs###ssssssss###sh#..',
    '..#hsw##wssssssw##wsh#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#sssssshhhhhhssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],

  // Seo Mi-rae, nineteen, Hongdae's 피시방. **Her long hair is her
  // face**: the straight fringe across the whole forehead and two smooth locks falling at the sides
  // down to the chin, so the face is narrower than anyone else's in the cast — at this
  // scale it's the first thing that reads. The hair clip (`a`, the cyan of her headphones and her
  // monitors) is on the right lock. The headphones round her neck aren't in the grid:
  // the panel puts them on, because they sit on the body.
  mirae: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhhhhhhhhhhhhhh#...',
    '..#hhhhhhhHHhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhahh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhsssssssssssssshh#..',
    '..#hhsssssssssssssShh#..',
    '..#hh###ssssssss###hh#..',
    '..#hhw##wssssssw##whh#..',
    '..#hhsssssssssssssshh#..',
    '..#hhssssss##sssssshh#..',
    '..#hhsssssdd#sssssshh#..',
    '..#hhsssssssssssssshh#..',
    '..#hhssss######sssshh#..',
    '..#hhsssssssssssssshh#..',
    '...#hhsssssssssssshh#...',
    '...#hhsssssssssssshh#...',
    '....##hssssssssssh##....',
    '......############......',
    '.........#ssss#.........',
  ],
  // Nam Ji-uk, Busan's Black Snake. **Thin glasses and hair combed
  // back** are his face: he's the only one in the cast who looks like a professor, and that's
  // what the script wants (courteous, cultured, and he's had more people killed than anyone).
  // The face narrows towards the chin. The silver thread (`a`) is the frame.
  nam: [
    '........................',
    '......############......',
    '....##hhhhhhhhhhhh##....',
    '...#hhhHhhhhhhhhhhhh#...',
    '..#hhHhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#shhhhhhhhhhhhhhhhs#..',
    '..#sshhhhhhhhhhhhhhss#..',
    '..#ss###ssssssss###ss#..',
    '..#saaaaaaaaaaaaaaaas#..',
    '..#sawwwwassssawwwwas#..',
    '..#saw##wassssaw##was#..',
    '..#saaaaaassssaaaaaas#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##ssssssss#..',
    '..#sssssssdd#ssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '....#ssssssssssssss#....',
    '.....##ssssssssss##.....',
    '.......##########.......',
    '.........#ssss#.........',
  ],

  // Ko Eun-bi, 철마파, forty-two. **The bandana** (`c`, rust red) pulled over the forehead
  // and **the oil smudge** on the cheek (`d`): she's had her hands in engines all her life, and
  // it says so before she even speaks. Open face, straight eyebrows, no shadow of suspicion.
  ko: [
    '........................',
    '......############......',
    '....##cccccccccccc##....',
    '...#cCCCCCCCCCCCCCCc#...',
    '..#ccccccccccccccccccc#.',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhhhhhhhhhhhhhhhhh#..',
    '..#hhssssssssssssssshh#.',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssssssssssssss#..',
    '..#ss####ssssss####ss#..',
    '..#ssw##wssssssw##wss#..',
    '..#ssssssssssssssssss#..',
    '..#ssssssss##sssssdds#..',
    '..#sssssssdd#sssssdds#..',
    '..#ssssssssssssssssss#..',
    '..#ssssss######ssssss#..',
    '..#ssssssssssssssssss#..',
    '...#ssssssssssssssss#...',
    '...#ssssssssssssssss#...',
    '....##ssssssssssss##....',
    '......############......',
    '.........#ssss#.........',
  ],
};

// --- the tints -----------------------------------------------------------------
//
// `skin`/`hair` make the head, `coat`/`shirt`/`accent`/`pants` make the body.
// They're kept separate on purpose: Jae-min changes jacket twice in the scene and the
// face stays the same.
const INK = '#0d0f15';
const SKIN = { s: '#d3a37c', S: '#eec5a1', d: '#a4714b', w: '#eef2f8' };
// The light outline around the silhouette, and it **is always drawn**.
//
// At the first test half the cast was invisible: almost-black hair and an ink
// outline on a night background make a hole, not a figure — it's the same
// trap that cost half a board in the vector panels (§4). A cold rim
// works on both sides: it lifts off the black of an alley and still reads
// as an edge on the light grey of a room.
const RIM = '#4d5768';

// Hair is never black: black on night is a hole. It's blue, brown or dark
// grey, with a two-tone highlight on top — that's what gives the shape.
export const CAST = {
  jaemin: {
    head: 'jaemin',
    hair: '#241f2e', hairHi: '#453d55',
    coat: '#232a35', coatHi: '#333d4c', shirt: '#c9ced8', pants: '#1d212a',
    accent: '#c2384a', build: 10, name: 'Jae-min',
  },
  chunsik: {
    head: 'chunsik',
    hair: '#7b7883', hairHi: '#adaab5',
    coat: '#1b1c24', coatHi: '#2a2c37', shirt: '#e8ecf3', pants: '#1b1c24',
    accent: '#6d2c39', build: 14, name: 'Chun-sik',
  },
  tassista: {
    head: 'tassista',
    hair: '#2b2433', hairHi: '#443b4e',
    coat: '#2a3542', coatHi: '#3b4959', shirt: '#aeb8c6', pants: '#232b35',
    accent: '#161b23', cap: '#2b323e', capHi: '#3d4655', build: 9, name: 'Taxi driver',
  },
  commesso: {
    head: 'commesso',
    hair: '#272036', hairHi: '#463b5e',
    coat: '#1d5a44', coatHi: '#2a8062', shirt: '#dfe6ee', pants: '#252b34',
    accent: '#5fe0a8', build: 9, name: 'Clerk',
  },
  donghyeok: {
    head: 'donghyeok',
    hair: '#231e2b', hairHi: '#6f6b7a',
    coat: '#232833', coatHi: '#333a48', shirt: '#e4e9f1', pants: '#232833',
    // The scar. Light on the skin, or it isn't a clue: it's a mole.
    accent: '#f0d3bb', build: 11, name: 'Seo Dong-hyeok',
  },
  jo: {
    head: 'jo',
    hair: '#8e8b93', hairHi: '#c3c0c9',
    coat: '#3a3038', coatHi: '#4e4149', shirt: '#d6cfc0', pants: '#2b242b',
    // The pawnshop counter's brass: it's the colour of her sign and her trade.
    accent: '#c9a24a', build: 7, name: 'Jo Ok-bun',
  },
  haeun: {
    head: 'haeun',
    hair: '#2a2233', hairHi: '#4a3f57',
    // The suit. She's the only one in the cast dressed for the office, and in a panel of
    // night rain the light shirt is what lifts her off the seat.
    coat: '#26303f', coatHi: '#37455a', shirt: '#e2e8f1', pants: '#1f2734',
    accent: '#5a86c9', build: 8, name: 'Yoon Ha-eun',
  },
  sejung: {
    head: 'sejung',
    hair: '#8b8792', hairHi: '#c6c2cd',
    coat: '#3a3f46', coatHi: '#4c525b', shirt: '#cfd6de', pants: '#2c3037',
    accent: '#9fb4c9', build: 9, name: 'Oh Se-jung',
  },
  jeong: {
    head: 'jeong',
    hair: '#6a6270', hairHi: '#9c96a4',
    // The white coat. He's the only character in the cast dressed in light colours, and in a
    // ward panel it's what separates him from the bed.
    coat: '#dbe1ea', coatHi: '#f1f4f9', shirt: '#93a8bd', pants: '#39424f',
    accent: '#5fe0a8', build: 9, name: 'Jeong Han-su',
  },

  pyo: {
    head: 'pyo',
    hair: '#aeabb8', hairHi: '#e4e2ea',
    // The Yellow Ox's yellow waistcoat: on the dark background of an awning it's the only
    // warm patch in the panel, and that's its job.
    coat: '#b8942f', coatHi: '#d9b64a', shirt: '#efe9d8', pants: '#3a3a44',
    accent: '#7a5a14', build: 13, name: 'Pyo Man-deok',
  },
  bambino: {
    head: 'bambino',
    hair: '#1f1a24', hairHi: '#3b3346',
    coat: '#e8d58a', coatHi: '#f5e6a6', shirt: '#fff4d8', pants: '#b9c4d6',
    // The pink of the cheeks (`a` in the grid), and of the romper's belt.
    accent: '#e79a9a', build: 4, name: 'Child',
  },
  kumangi: {
    head: 'kumangi',
    hair: '#1c1824', hairHi: '#4a4458',
    coat: '#6b5a3a', coatHi: '#85734d', shirt: '#e9eaf0', pants: '#2b2b33',
    accent: '#c2384a', build: 11, name: 'Ku Man-gi',
  },
  mirae: {
    head: 'mirae',
    hair: '#1e1a2c', hairHi: '#4a4163',
    // The sweatshirt. Blue-grey like switched-off monitors: on the dark background of a 피시방 it sets her apart
    // from Jae-min's black bomber jacket, and the accent's cyan is the headphones'.
    coat: '#34465c', coatHi: '#4a6180', shirt: '#cfd8e4', pants: '#1f2430',
    accent: '#38d6ff', build: 7, name: 'Seo Mi-rae',
  },
  // The other Jae-min (M8). Same head, same hair, **same bomber jacket**: that's the point, and in
  // a panel he's told apart by one thing only — the right hand in the pocket (`figure`, `pocket`).
  // His face is never seen: the script keeps him from behind or half-length from the back of the head, and
  // his face is the player's.
  dulchae: {
    head: 'jaemin',
    hair: '#241f2e', hairHi: '#453d55',
    coat: '#232a35', coatHi: '#333d4c', shirt: '#c9ced8', pants: '#1d212a',
    accent: '#c2384a', build: 10, name: 'Dulchae',
  },
  // Nam Ji-uk (M10). The light linen suit: in Busan, in a fish market, it's the only
  // outfit that doesn't smell of fish, and it's how the script introduces him (“courteous, cultured”).
  nam: {
    head: 'nam',
    hair: '#2c2b33', hairHi: '#5a5864',
    coat: '#8d98a3', coatHi: '#aab5bf', shirt: '#eef1f5', pants: '#6f7b87',
    accent: '#2a323f', build: 8, name: 'Nam Ji-uk',
  },
  // Ko Eun-bi (M10). The workshop overalls, bottle green and greasy: **she takes no political side
  // and doesn't wear one**. The bandana's red is her colour.
  ko: {
    head: 'ko',
    hair: '#2a2430', hairHi: '#4b4256',
    cap: '#b8472a', capHi: '#dd6a44',
    coat: '#2f4c46', coatHi: '#436b62', shirt: '#cdd3d8', pants: '#27333a',
    accent: '#e0a23a', build: 8, name: 'Ko Eun-bi',
  },
};

const CACHE = new Map();

/**
 * Grid → canvas 1:1, only once. Then it's simply enlarged.
 *
 * `rim` is a second canvas with the silhouette **dilated by one cell**: it's drawn
 * under the head and gives it the light outline. It costs once per character and
 * solves the problem that made half the cast invisible at the first test.
 */
function bake(id) {
  let s = CACHE.get(id);
  if (s) return s;
  const spec = CAST[id];
  const grid = HEADS[spec.head];
  const pal = {
    '#': INK, h: spec.hair, H: spec.hairHi, ...SKIN,
    c: spec.cap || spec.coat, C: spec.capHi || spec.coatHi, a: spec.accent,
  };
  const h = grid.length;
  const w = grid[0].length;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const face = make();
  const fg = face.getContext('2d');
  const solid = (x, y) => y >= 0 && y < h && x >= 0 && x < w && grid[y][x] !== '.';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = pal[grid[y][x]];
      if (!col) continue;
      fg.fillStyle = col;
      fg.fillRect(x, y, 1, 1);
    }
  }
  const rim = make();
  const rg = rim.getContext('2d');
  rg.fillStyle = RIM;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (solid(x, y)) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) rg.fillRect(x, y, 1, 1);
    }
  }
  s = { face, rim, w, h };
  CACHE.set(id, s);
  return s;
}

/**
 * The screen-pixel scale of a pixel sprite, **an integer**: `units` cells must
 * take up `frac` of the panel's height. With a fractional scale some
 * squares come out n wide and others n+1, and the eye sees it at once.
 */
export function unitScale(P, frac, units) {
  return Math.max(1, Math.floor((P.h * frac) / units));
}

/** A rectangle in cells. Everything drawn here goes through here. */
function cell(P, ox, oy, k, x, y, w, h, color) {
  if (!color || w <= 0 || h <= 0) return;
  P.ctx.fillStyle = color;
  P.ctx.fillRect(ox + x * k, oy + y * k, w * k, h * k);
}

/**
 * A head. `cx` is the centre, `topY` the top edge: the model is
 * `HEAD_UNITS` cells tall, so whoever lays out the page already knows where it ends without measuring.
 *
 * `mood` is the expression, and there are four because four are enough for the whole
 * scene: `fermo` (as drawn), `parla` (talking), `ride` (laughing), `giu` (eyes down).
 * The cells the model reserves for eyes and mouth are overwritten — whoever
 * redraws a grid must keep them where they are, or this writes on the cheek.
 */
export function head(P, id, cx, topY, k, opts = {}) {
  const { mood = 'fermo', flip = false, dim = 0, rim = true } = opts;
  const art = castArt(id, `head-${mood}`) || castArt(id, 'head-fermo');
  if (art) {
    const side = HEAD_UNITS * k;
    const ox = Math.round(cx - side / 2);
    const oy = Math.round(topY);
    drawArt(P, art, ox, oy, side, side, { flip, dim, rim });
    return { x: ox, y: oy, w: side, h: side, k };
  }
  const s = bake(id);
  const ctx = P.ctx;
  const w = s.w * k;
  const ox = Math.round(cx - w / 2);
  // A nod of the head reads before the eyes, and costs one cell.
  const oy = Math.round(topY) + (mood === 'giu' ? k : 0);

  const prev = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (flip) {
    ctx.translate(ox * 2 + w, 0);
    ctx.scale(-1, 1);
  }
  if (rim) ctx.drawImage(s.rim, ox, oy, w, s.h * k);
  ctx.drawImage(s.face, ox, oy, w, s.h * k);
  ctx.restore();
  ctx.imageSmoothingEnabled = prev;

  const put = (x, y, cw, ch, color) => cell(P, ox, oy, k, x, y, cw, ch, color);
  const eyes = (kind) => {
    for (const e of [EYE_L, EYE_R]) {
      put(e.x, EYE_ROW, e.w, 1, SKIN.s);
      if (kind === 'chiusi') {
        // A whole row of ink under the eyebrows. It's little, and it's
        // exactly what reads as “eyes closed” at this scale.
        put(e.x, EYE_ROW, e.w, 1, INK);
      } else if (kind === 'stretti') {
        // Downcast gaze: two **short** slits, in the centre. With the whole row it got
        // confused with the closed eyes of someone laughing, which is the opposite.
        put(e.x + 1, EYE_ROW, e.w - 2, 1, INK);
      }
    }
  };
  if (mood === 'ride') {
    eyes('chiusi');
    // Wide mouth with the **corners up**. Without corners it's a grimace, and with
    // white teeth it's a snarl: at the first test it was both at once.
    put(MOUTH.x, MOUTH_ROW, MOUTH.w, 1, INK);
    put(MOUTH.x - 1, MOUTH_ROW - 1, 1, 1, INK);
    put(MOUTH.x + MOUTH.w, MOUTH_ROW - 1, 1, 1, INK);
    put(MOUTH.x + 1, MOUTH_ROW + 1, MOUTH.w - 2, 1, '#41202a');
  } else if (mood === 'giu') {
    eyes('stretti');
  } else if (mood === 'parla') {
    put(MOUTH.x + 1, MOUTH_ROW, MOUTH.w - 2, 1, INK);
    put(MOUTH.x + 1, MOUTH_ROW + 1, MOUTH.w - 2, 1, '#41202a');
  }
  if (dim > 0) {
    ctx.fillStyle = `rgba(4,6,10,${dim})`;
    ctx.fillRect(ox, oy, w, s.h * k);
  }
  return { x: ox, y: oy, w, h: s.h * k, k };
}

// --- the body ------------------------------------------------------------------
//
// Below row 23 of the head, in cells of the same grid. Poses change
// arms and legs and nothing else: the torso is always the same, and that's why
// adding one costs four lines.
//
// All rectangles are collected first and drawn afterwards, in two passes:
// **first all widened by one cell in the rim colour, then the solids**. An
// outline drawn piece by piece would also appear *inside* the figure, between
// an arm and the torso.
const NECK = HEAD_UNITS;         // where the body starts
export const FIGURE_UNITS = 50;  // head + standing body

/**
 * A whole character. `groundY` is where the feet rest; `k` the scale of a
 * cell (`unitScale`). `crop` cuts the body at a certain cell, and it's for half-
 * length shots: a close-up that ends in nothing is better than a close-up with two
 * squashed legs at the bottom. `pocket` (-1 screen left, +1 screen right) puts that
 * hand in a pocket: it's the only thing that tells Dulchae from Jae-min.
 */
export function figure(P, id, cx, groundY, k, pose = 'stand', opts = {}) {
  const { mood = 'fermo', flip = false, coat = null, crop = FIGURE_UNITS, dim = 0, rim = true, pocket = 0 } = opts;
  const art = figureArt(id, pose, mood);
  if (art) {
    // `crop` cuts the same *part of the body* as the pixels, not the same height: in pixels
    // the head is half the figure (24 cells out of 50), in the PNG a fifth. A half-length at
    // 32 cells is head and chest, and the PNG must be enlarged until it shows head and chest.
    const seen = crop <= NECK ? ART_HEAD * crop / NECK
      : ART_HEAD + (1 - ART_HEAD) * Math.min(1, (crop - NECK) / (FIGURE_UNITS - NECK));
    const scale = ART_SCALE[id] || 1;
    const fh = (crop * k * scale) / seen;
    const fw = fh * art.width / art.height;
    const top = Math.round(groundY - crop * k * scale);
    const ctx = P.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - fw, top - fh, fw * 2, crop * k + fh);
    ctx.clip();
    drawArt(P, art, Math.round(cx - fw / 2), top, fw, fh, { flip, dim, rim });
    ctx.restore();
    return { x: Math.round(cx - fw / 2), y: top, k };
  }
  // `accent` repaints the tie and the band on the back: for Dong-hyeok it's the colour
  // of the scar, and on a bomber jacket it becomes a light stripe half a panel long.
  const spec = opts.accent ? { ...CAST[id], accent: opts.accent } : CAST[id];
  const topY = groundY - crop * k;
  const ox = Math.round(cx - (HEAD_UNITS * k) / 2);
  const oy = Math.round(topY);
  const rects = [];
  const put = (x, y, w, h, color) => {
    if (!color || y >= crop) return;
    rects.push([x, y, w, Math.min(h, crop - y), color]);
  };

  const sw = Math.round(spec.build * 0.5) + 4;   // half a shoulder, in cells
  const c = 12;                                  // the model's central column
  const jacket = coat || spec.coat;
  // The highlight can't be inherited from the colour passed in: when a panel
  // dressed Jae-min in black, arms and torso became the same tint and the
  // figure went back to being a smudge.
  const jacketHi = coat ? shade(coat, 0.16) : spec.coatHi;
  const back = pose === 'back';
  const bend = pose === 'lean' ? 1 : 0;

  // Shoulders and torso. In `back` the jacket also covers the neck: it's the nape.
  put(c - sw, NECK, sw * 2, 3, jacket);
  put(c - sw + 1, NECK + 3, (sw - 1) * 2, 13, jacket);
  put(c - sw + 1, NECK + 3, 3, 13, jacketHi);        // the light comes from the left
  if (!back) {
    put(c - 3, NECK, 6, 2, spec.shirt);
    put(c - 1, NECK + 2, 2, 7, spec.accent);
  } else {
    // The band on the back of the bomber jacket: it's the game's theme object, and from behind
    // it's the only thing you see.
    put(c - sw + 1, NECK + 7, (sw - 1) * 2, 3, spec.accent);
  }

  const arm = (side) => {
    const x = side < 0 ? c - sw - 1 : c + sw - 1;
    if (pose === 'hug') {
      // Open arms: they go up instead of down. It's Chun-sik's pose, and you
      // recognise it from far away even when the face can't be seen.
      put(x, NECK + 2, 2, 4, jacketHi);
      put(x + side * 2, NECK - 1, 2, 5, jacketHi);
      put(x + side * 4, NECK - 4, 2, 5, jacketHi);
      put(x + side * 4, NECK - 6, 2, 2, SKIN.s);
      return;
    }
    if (pocket === side) {
      // The hand in the pocket (`dulchae`): the arm stops at the side and **the hand isn't there** —
      // in its place the dark mouth of the pocket. `pocket` is the screen side (+1 right).
      put(x, NECK + 2, 2, 9, jacketHi);
      put(x - side, NECK + 10, 4, 3, '#12151c');
      return;
    }
    const len = pose === 'lean' ? 10 : 12;
    put(x, NECK + 2, 2, len, jacketHi);
    put(x, NECK + 2 + len, 2, 2, SKIN.s);            // the hand
  };
  arm(-1);
  arm(1);

  if (pose === 'seat' || pose === 'curb') {
    // Seated: the thigh goes forward and the shin goes down. Two rectangles, and it reads.
    put(c - 3, NECK + 16, 10, 4, spec.pants);
    put(c + 4, NECK + 20, 4, 5, spec.pants);
    put(c + 3, NECK + 25, 6, 2, INK);
  } else {
    const spread = pose === 'walk' ? 2 : 0;
    put(c - 5 - spread, NECK + 16, 4, 9, spec.pants);
    put(c + 1 + spread, NECK + 16, 4, 9, spec.pants);
    put(c - 6 - spread, NECK + 25, 5, 2, INK);
    put(c + 1 + spread, NECK + 25, 5, 2, INK);
  }

  if (rim) for (const [x, y, w, h] of rects) cell(P, ox, oy, k, x - 1, y - 1, w + 2, h + 2, RIM);
  for (const [x, y, w, h, color] of rects) cell(P, ox, oy, k, x, y, w, h, color);

  // The head last: it sits over the collar, not under it.
  if (back) {
    // From behind there's no face: the nape is the hair's only silhouette. It's for
    // Jae-min in the alley, and it's the only panel in which it's right not to see him —
    // but it must be **shaped**, or it's a rectangle with a jacket underneath.
    const nape = [
      [c - 6, 1, 12, 2, spec.hair],
      [c - 8, 3, 16, 2, spec.hair],
      [c - 9, 5, 18, 14, spec.hair],
      [c - 8, 19, 16, 2, spec.hair],
      [c - 6, 21, 12, 2, spec.hair],
      [c - 7, 6, 5, 7, spec.hairHi],      // the light from the left, as on the torso
      [c - 3, 23, 6, 1, SKIN.d],          // the neck, below the hairline
    ];
    if (rim) for (const [x, y, w, h] of nape) cell(P, ox, oy, k, x - 1, y - 1, w + 2, h + 2, RIM);
    for (const [x, y, w, h, col] of nape) cell(P, ox, oy, k, x, y, w, h, col);
  } else {
    head(P, id, cx + bend * k, oy, k, { mood, flip, dim, rim });
  }
  if (dim > 0 && back) {
    P.ctx.fillStyle = `rgba(4,6,10,${dim})`;
    P.ctx.fillRect(ox, oy, HEAD_UNITS * k, crop * k);
  }
  return { x: ox, y: oy, k };
}

// --- the cast PNGs (graphics rework R2) ----------------------------------------
//
// A character with its PNG sheet (`cast:<id>:<pose>` in the manifest) is drawn
// entirely from there: no pixel head on an illustrated body. Without a sheet, or with
// `?procedurale`, the pixel art above remains.
const ART_HEAD = 0.2;   // where the chin ends in cast-cut.py's PNGs, as a fraction of the height
// The pixel baby has an adult's body and a round head; illustrated it's a real baby,
// and at a seated adult's scale it would become a giant next to the fridge.
const ART_SCALE = { bambino: 0.5 };

function castArt(id, name) {
  return assetFor(`cast:${id}:${name}`)?.img || null;
}

function figureArt(id, pose, mood) {
  if (!castArt(id, 'stand')) return null;
  const name = pose === 'curb' ? 'seat' : pose;
  if (name !== 'stand' && name !== 'walk') return castArt(id, name) || castArt(id, 'stand');
  // The standing faces are whole figures of their own: a head pasted onto a body
  // generated separately never comes back at the same scale.
  return (mood !== 'fermo' && castArt(id, `stand-${mood}`)) || castArt(id, 'stand');
}

/**
 * The thin light outline is the same `RIM` as the pixels, for the same reason: a
 * black bomber jacket in an alley at night disappears. `dim` darkens like the pixels' veil.
 */
function drawArt(P, img, x, y, w, h, { flip = false, dim = 0, rim = true } = {}) {
  const ctx = P.ctx;
  ctx.save();
  if (flip) {
    ctx.translate(x * 2 + w, 0);
    ctx.scale(-1, 1);
  }
  const f = [];
  if (rim) f.push(`drop-shadow(0 0 ${Math.max(1, w / 90).toFixed(1)}px ${RIM})`);
  if (dim > 0) f.push(`brightness(${(1 - dim).toFixed(2)})`);
  if (f.length) ctx.filter = f.join(' ');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

// The name the lines put in `who` → the cast character.
const WHO = {
  'Jae-min': 'jaemin', 'Chun-sik': 'chunsik', Uncle: 'chunsik', 'Uncle Chun-sik': 'chunsik',
  Jo: 'jo', Dulchae: 'dulchae', 'Mi-rae': 'mirae', Jeong: 'jeong', 'Ha-eun': 'haeun',
  Pyo: 'pyo', Nam: 'nam', Ko: 'ko', Oh: 'sejung', Clerk: 'commesso', 'Taxi driver': 'tassista',
};

/**
 * The round portrait of whoever is speaking, for the call boxes. False if `who` isn't
 * in the cast (Kkachi, an unknown number): there an invented face would say too much.
 */
export function portrait(ctx, who, cx, cy, r, mood = 'parla') {
  const id = WHO[who];
  if (!id) return false;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1a2130';
  ctx.fill();
  ctx.clip();
  const side = r * 2.3;
  const k = castArt(id, 'head-fermo') ? side / HEAD_UNITS : Math.max(1, Math.floor(side / HEAD_UNITS));
  head({ ctx, h: side }, id, cx, cy - r * 1.05, k, { mood, rim: false });
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(235,240,250,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
  return true;
}

/** `#rrggbb` lightened by `amt`. It's only for highlights passed by hand. */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v) => Math.round(v + (255 - v) * amt);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

/**
 * The crowd. They aren't characters and mustn't become them: same grid, same
 * square pixels, but no face — just silhouettes in two tints. They're for showing
 * that Jae-min is **the only one standing still**, which is how he's recognised in
 * a panel even before you look him in the face.
 */
export function crowd(P, cx, groundY, k, n, opts = {}) {
  const { pose = 'stand', tint = '#252b38', spread = 15, seed = 1, crop = FIGURE_UNITS, rim = true } = opts;
  for (let i = 0; i < n; i++) {
    const r = Math.abs(Math.sin(seed * 37.1 + i * 91.7) * 43758.5453) % 1;
    const kk = Math.max(1, Math.round(k * (0.88 + r * 0.24)));
    const x = cx + (i - (n - 1) / 2) * spread * k + (r - 0.5) * k * 5;
    const y = groundY + (r - 0.5) * k * 2;
    silhouette(P, x, y, kk, pose, tint, r, crop, rim);
  }
}

function silhouette(P, cx, groundY, k, pose, tint, r, crop, rim) {
  const ox = Math.round(cx - (HEAD_UNITS * k) / 2);
  const oy = Math.round(groundY - crop * k);
  const c = 12;
  const rects = [];
  const put = (x, y, w, h) => {
    if (y >= crop) return;
    rects.push([x, y, w, Math.min(h, crop - y)]);
  };
  if (pose === 'kneel') {
    // Kneeling you're **low**: the silhouette sits in the bottom third of the box,
    // or it stays suspended above the floor like a crate.
    put(c - 5, 28, 10, 9);          // bowed head
    put(c - 7, 37, 14, 8);          // back
    put(c - 9, 45, 18, 5);          // bent legs
  } else {
    put(c - 5, 0, 10, 10);          // head
    put(c - 2, 10, 4, 3);           // neck
    put(c - 8, 13, 16, 15);         // torso
    const spread = pose === 'walk' ? Math.round(1 + r * 2) : 0;
    put(c - 6 - spread, 28, 5, 22);
    put(c + 1 + spread, 28, 5, 22);
  }
  if (rim) for (const [x, y, w, h] of rects) cell(P, ox, oy, k, x - 1, y - 1, w + 2, h + 2, '#39415222');
  for (const [x, y, w, h] of rects) cell(P, ox, oy, k, x, y, w, h, tint);
}

/**
 * The dog. It doesn't exist in the game and never will: it's needed in two still panels
 * (1 only has it barking, 27 shows it) and nowhere else. It's
 * pixel art too, or in panel 27 it would be the only smooth thing on the board.
 */
export function dog(P, cx, groundY, k, color = '#1b1f2b') {
  const ox = Math.round(cx - 9 * k);
  const oy = Math.round(groundY - 12 * k);
  const rects = [
    [2, 4, 11, 4], [12, 1, 4, 4], [15, 3, 3, 2], [12, 0, 2, 1],
    [0, 3, 2, 3], [3, 8, 2, 4], [6, 8, 2, 4], [10, 8, 2, 4], [12, 8, 2, 4],
  ];
  for (const [x, y, w, h] of rects) cell(P, ox, oy, k, x - 1, y - 1, w + 2, h + 2, 'rgba(96,110,134,0.45)');
  for (const [x, y, w, h] of rects) cell(P, ox, oy, k, x, y, w, h, color);
}
