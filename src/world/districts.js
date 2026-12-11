// The districts of Seoul Crashers. Positions are normalised (0..1) on the map.
// The Han river cuts the city horizontally; the sea (서해) closes the map to the
// west. Between the two lies the strip that makes the map non-square: airport,
// countryside and port fill the western third, the real city lies to the east.

export const RIVER = { y0: 0.565, y1: 0.655 }; // fraction of the map height
// Sea to the west. `x1` is where the water ends *as far as the street grid is concerned*: the
// drawn shoreline is a little further west (see `coastAt` in citygen), so between
// the last street and the water there is room for the quay.
export const SEA = { x1: 0.185 };

// Relief: domes of height. Namsan sits in the middle of the city; the massif to the
// north-east is the green belt that encloses Seoul and gives it a skyline instead of an edge.
export const NAMSAN = { x: 0.585, y: 0.335, r: 0.058 };
export const HILLS = [
  NAMSAN,
  { x: 0.90, y: 0.09, r: 0.13, h: 150, name: 'Bukhansan' },
  { x: 0.47, y: 0.045, r: 0.09, h: 96 },
  // §5.48: two hills inside the city, so that climbs and descents are met while driving and
  // not only at the edges. 인왕산 north-west of the centre, 대모산 south of Gangnam.
  { x: 0.40, y: 0.17, r: 0.045, h: 84, name: 'Inwangsan' },
  { x: 0.80, y: 0.88, r: 0.05, h: 78, name: 'Daemosan' },
];

/**
 * Seoul's outline, written by hand. These are the patches inside which the urban
 * fabric exists: a wide band north of the Han (the old city) and a lobe to the south
 * (Gangnam), with a wedge of countryside coming in from the west between the two. It doesn't match
 * the district centres — a district is an identity, this is a surface —
 * and it is these twelve patches, not a rectangle, that decide where the city ends.
 */
export const URBAN_BLOBS = [
  { x: 0.47, y: 0.20, r: 0.185 },
  { x: 0.655, y: 0.15, r: 0.19 },
  { x: 0.825, y: 0.225, r: 0.15 },
  { x: 0.59, y: 0.42, r: 0.175 },
  { x: 0.755, y: 0.455, r: 0.145 },
  { x: 0.76, y: 0.80, r: 0.195 },
  { x: 0.59, y: 0.775, r: 0.14 },
  { x: 0.895, y: 0.635, r: 0.13 },
  // New lobes of the metropolitan belt: they stay readable as outlying
  // districts, but get the same grid/buildings as the central patches.
  { x: 0.28, y: 0.36, r: 0.12 },
  { x: 0.935, y: 0.35, r: 0.13 },
  { x: 0.90, y: 0.90, r: 0.12 },
  { x: 0.35, y: 0.86, r: 0.11 },
];

export const DISTRICTS = [
  {
    id: 'hongdae',
    name: 'Hongdae',
    hangul: '홍대',
    subtitle: 'Alleys, murals, indie clubs',
    seed: { x: 0.45, y: 0.22 },
    // Urban fabric: small plots, low and very colourful buildings.
    block: { minLot: 62, maxLot: 130, gapChance: 0.16, alleyChance: 0.45 },
    // Street grid. `step` is the spacing between two lines, `superblock` the probability
    // that a side street skips a stretch (merged blocks), `jog` that of an
    // offset. See `meshAt` in citygen: the global spacing follows the densest district
    // crossed, wide districts are obtained by removing lines.
    grid: { step: [126, 196], superblock: 0.20, jog: 0.60 },
    heights: [34, 104],
    styles: ['brick', 'panel', 'concrete'],
    facade: ['#8d6b7a', '#a8737a', '#7c6d92', '#9a8360', '#6f8390'],
    roof: '#4a4048',
    accent: '#ff5fa2', // dominant neon
    accent2: '#7cf3ff',
    ground: '#2c2a31',
    sidewalk: '#4c4954',
    signDensity: 0.85,
    treeDensity: 0.12,
    trafficDensity: 0.9,
    pedDensity: 1.5,
    pedMix: ['student', 'student', 'tourist', 'civil', 'gangster'],
    vehicleMix: ['hatch', 'hatch', 'sedan', 'taxi', 'scooter', 'scooter', 'van'],
  },
  {
    id: 'myeongdong',
    name: 'Myeongdong',
    hangul: '명동',
    subtitle: 'Signs, crowds, hard cash',
    seed: { x: 0.70, y: 0.185 },
    block: { minLot: 80, maxLot: 170, gapChance: 0.1, alleyChance: 0.3 },
    grid: { step: [148, 236], superblock: 0.27, jog: 0.55 },
    heights: [52, 178],
    styles: ['concrete', 'panel', 'glass'],
    facade: ['#8a7264', '#96796a', '#7d7472', '#a08a6f', '#6e6b74'],
    roof: '#463f3c',
    accent: '#ff3b3b',
    accent2: '#ffcf4a',
    ground: '#2f2c2c',
    sidewalk: '#565059',
    signDensity: 1.0,
    treeDensity: 0.08,
    trafficDensity: 1.15,
    pedDensity: 1.8,
    pedMix: ['office', 'tourist', 'civil', 'civil', 'student'],
    vehicleMix: ['sedan', 'taxi', 'taxi', 'suv', 'bus', 'van', 'hatch'],
  },
  {
    id: 'itaewon',
    name: 'Itaewon',
    hangul: '이태원',
    subtitle: 'International bars, favours and debts',
    seed: { x: 0.555, y: 0.465 },
    block: { minLot: 70, maxLot: 145, gapChance: 0.18, alleyChance: 0.4 },
    grid: { step: [140, 252], superblock: 0.31, jog: 0.62 },
    heights: [38, 126],
    styles: ['brick', 'concrete', 'panel'],
    facade: ['#8e6a4e', '#7a5f4c', '#96775a', '#6d6154', '#8a6e66'],
    roof: '#463a30',
    accent: '#ffa229',
    accent2: '#41e0a3',
    ground: '#2e2a26',
    sidewalk: '#514a44',
    signDensity: 0.8,
    treeDensity: 0.2,
    trafficDensity: 0.8,
    pedDensity: 1.3,
    pedMix: ['tourist', 'civil', 'gangster', 'student', 'office'],
    vehicleMix: ['sedan', 'suv', 'hatch', 'taxi', 'van', 'sport', 'scooter'],
  },
  {
    id: 'gangnam',
    name: 'Gangnam',
    hangul: '강남',
    subtitle: 'Glass, chaebol, clean money',
    seed: { x: 0.765, y: 0.815 },
    block: { minLot: 130, maxLot: 260, gapChance: 0.08, alleyChance: 0.12 },
    // A wide and strictly orthogonal grid: few offsets, many superblocks.
    grid: { step: [300, 470], superblock: 0.55, jog: 0.08 },
    heights: [90, 330],
    styles: ['glass', 'glass', 'panel'],
    facade: ['#4d6b86', '#3f5f7d', '#5a7590', '#46617a', '#6a8296'],
    roof: '#2f3d4a',
    accent: '#38d6ff',
    accent2: '#b48cff',
    ground: '#26292f',
    sidewalk: '#4a5260',
    signDensity: 0.5,
    treeDensity: 0.22,
    trafficDensity: 1.25,
    pedDensity: 1.1,
    pedMix: ['office', 'office', 'civil', 'tourist'],
    vehicleMix: ['sedan', 'sedan', 'suv', 'sport', 'sport', 'taxi', 'bus'],
  },
  {
    id: 'docks',
    name: 'Incheon Port',
    hangul: '인천항',
    subtitle: 'Containers, cranes, no witnesses',
    seed: { x: 0.145, y: 0.795 },
    block: { minLot: 190, maxLot: 340, gapChance: 0.34, alleyChance: 0.06 },
    grid: { step: [330, 480], superblock: 0.60, jog: 0.12 },
    heights: [22, 62],
    styles: ['warehouse', 'warehouse', 'panel'],
    facade: ['#5c6660', '#4f5a5e', '#6a6f63', '#565d5a', '#484f4c'],
    roof: '#39403d',
    accent: '#ffd23f',
    accent2: '#4ad9a0',
    ground: '#24272a',
    sidewalk: '#454b4a',
    signDensity: 0.25,
    treeDensity: 0.03,
    trafficDensity: 0.5,
    pedDensity: 0.45,
    pedMix: ['worker', 'worker', 'gangster', 'civil'],
    vehicleMix: ['truck', 'truck', 'van', 'van', 'suv', 'sedan'],
  },
  {
    id: 'gimpo',
    name: 'Gimpo',
    hangul: '김포',
    subtitle: 'Runways, hangars and rice paddies',
    // Airport and fields: at Gimpo the two really do touch.
    seed: { x: 0.175, y: 0.255 },
    block: { minLot: 150, maxLot: 300, gapChance: 0.4, alleyChance: 0.05 },
    grid: { step: [360, 560], superblock: 0.62, jog: 0.06 },
    heights: [20, 54],
    styles: ['warehouse', 'panel', 'warehouse'],
    facade: ['#6b7079', '#5d6670', '#767b81', '#616a6e', '#7c8189'],
    roof: '#454b53',
    accent: '#5ec8ff',
    accent2: '#ffe66d',
    ground: '#2b3029',
    sidewalk: '#4d5250',
    signDensity: 0.2,
    treeDensity: 0.16,
    trafficDensity: 0.55,
    pedDensity: 0.5,
    pedMix: ['worker', 'tourist', 'civil', 'office'],
    vehicleMix: ['van', 'truck', 'sedan', 'bus', 'suv', 'tractor'],
  },
  {
    id: 'gyeonggi',
    name: 'Gyeonggi',
    hangul: '경기도',
    subtitle: 'Paddies, greenhouses, nameless sheds',
    seed: { x: 0.325, y: 0.545 },
    block: { minLot: 170, maxLot: 340, gapChance: 0.5, alleyChance: 0.04 },
    // A very wide grid: in the countryside only provincial roads exist.
    grid: { step: [420, 640], superblock: 0.7, jog: 0.05 },
    heights: [18, 44],
    styles: ['warehouse', 'brick', 'panel'],
    facade: ['#7a7059', '#6d6a54', '#87795f', '#5f6b52', '#7f7563'],
    roof: '#4a4536',
    accent: '#9ad84a',
    accent2: '#ffbf4a',
    ground: '#33361f',
    sidewalk: '#4a4a3f',
    signDensity: 0.12,
    treeDensity: 0.5,
    trafficDensity: 0.4,
    pedDensity: 0.3,
    pedMix: ['worker', 'civil', 'civil', 'gangster'],
    vehicleMix: ['tractor', 'truck', 'van', 'hatch', 'sedan', 'scooter'],
  },
];

export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

/** Nearest district (Voronoi) at normalised coordinates. */
export function districtAtNorm(nx, ny) {
  let best = DISTRICTS[0];
  let bestD = Infinity;
  for (const d of DISTRICTS) {
    // The river is a perceptual barrier: it penalises whoever is on the other bank.
    const crossRiver = (ny > RIVER.y1) !== (d.seed.y > RIVER.y1);
    const dx = nx - d.seed.x;
    const dy = ny - d.seed.y;
    let dd = dx * dx + dy * dy;
    if (crossRiver) dd += 0.35;
    if (dd < bestD) {
      bestD = dd;
      best = d;
    }
  }
  return best;
}

// Place names for signs: used both on walls and on the map.
export const SIGN_WORDS = [
  { ko: '노래방', en: 'karaoke' },
  { ko: '치킨', en: 'fried chicken' },
  { ko: '편의점', en: 'convenience store' },
  { ko: '피시방', en: 'internet café' },
  { ko: '삼겹살', en: 'grill' },
  { ko: '포장마차', en: 'street stall' },
  { ko: '전당포', en: 'pawnshop' },
  { ko: '세탁소', en: 'laundry' },
  { ko: '약국', en: 'pharmacy' },
  { ko: '당구장', en: 'pool hall' },
  { ko: '목욕탕', en: 'public baths' },
  { ko: '분식', en: 'street food' },
  { ko: '술집', en: 'bar' },
  { ko: '호텔', en: 'hotel' },
  { ko: '은행', en: 'bank' },
  { ko: '중고차', en: 'used cars' },
  { ko: '철물점', en: 'hardware store' },
  { ko: '냉동창고', en: 'cold store' },
];

// The gangs. Each holds one or two zones (§ turf in citygen): the colour is used by the
// tag painted on the ground, the blip on the map and the ring under its members' feet.
export const GANGS = [
  { id: 'baekho', name: 'White Tiger', hangul: '백호파', color: '#e8e2d0', trade: 'weapons' },
  { id: 'heuksa', name: 'Black Snake', hangul: '흑사파', color: '#7d5ce0', trade: 'smuggling' },
  { id: 'cheolma', name: 'Iron Horse', hangul: '철마파', color: '#ff7a29', trade: 'stolen cars' },
  { id: 'hwangso', name: 'Yellow Ox', hangul: '황소파', color: '#ffd23f', trade: 'loan sharking' },
];
