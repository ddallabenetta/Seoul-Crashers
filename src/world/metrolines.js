// Colori e sigle delle linee, come sui cartelli veri: il pallino sul palo davanti
// all'accesso è l'unica cosa che si legge da lontano, e a Seoul il colore è la linea.
const SEOUL = {
  1: '#0052a4', 2: '#00a84d', 3: '#ef7c1c', 4: '#00a5de', 5: '#996cac', 6: '#cd7c2f',
  7: '#747f00', 8: '#e6186c', 9: '#bdb092', AREX: '#0090d2', 'Gyeongui-Jungang': '#77c4a3',
  'Ui-Sinseol': '#b0ce18', Shinbundang: '#d4003b', 'Suin-Bundang': '#f5a200', SRT: '#5f2c83',
};
const BUSAN = { 1: '#f06a00', 2: '#81bf48', 3: '#bb8c00', 4: '#217dcb', Donghae: '#0054a6', Gimhae: '#8652a1' };
const LABEL = {
  AREX: 'A', 'Gyeongui-Jungang': '경의', 'Ui-Sinseol': '우이', Shinbundang: '신분',
  'Suin-Bundang': '수인', SRT: 'SRT', Donghae: '동해', Gimhae: '김해',
};

/** Colore e sigla della prima linea di una fermata. Jeju non ha metro: le sue linee sono autobus. */
export function metroLine(region, line) {
  const id = String(line || '');
  if (region === 'jeju') return { color: '#3d9a4f', label: '버스' };
  const table = region === 'busan' ? BUSAN : SEOUL;
  return { color: table[id] || '#54d7ff', label: LABEL[id] || (id.length <= 2 ? id : id[0]) };
}
