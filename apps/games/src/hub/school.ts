// Is there no school today? Tim: "on days with no school for at least 1 school in their area (or the host's) there will be
// 33-28 bots". Goes by the date and the time zone this device is set to, so nobody is asked where they live. Every school
// picks its own days, so a break here runs from the first schools that start it to the last ones that end it. No DOM.

/** Month and day as one number: July 4 is 704. */
const md = (d: Date) => (d.getMonth() + 1) * 100 + d.getDate();
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const same = (a: Date, b: Date) => a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** The nth of a weekday in a month (0 is Sunday, n = -1 is the last one). */
function nth(y: number, m: number, wd: number, n: number) {
  if (n < 0) { const last = day(y, m + 1, 0); return day(y, m, last.getDate() - ((last.getDay() - wd + 7) % 7)); }
  const first = day(y, m, 1).getDay();
  return day(y, m, 1 + ((wd - first + 7) % 7) + (n - 1) * 7);
}
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * b + a - (b >> 2) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * (c >> 2) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return day(y, Math.floor(n / 31), (n % 31) + 1);
}
/** Days after Easter (before it: less than 0). */
const fromEaster = (d: Date) => Math.round((day(d.getFullYear(), d.getMonth() + 1, d.getDate()).getTime() - easter(d.getFullYear()).getTime()) / 864e5);

type Region = 'us' | 'ca' | 'uk' | 'eu' | 'au' | 'nz' | 'south' | 'other';
const CANADA = /Toronto|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Montreal|Calgary|Moncton|Whitehorse|Yellowknife|Iqaluit/;
const SOUTH = /Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|Johannesburg|Bahia|Fortaleza|Recife|Lima/;
const LATIN = /Mexico|Bogota|Caracas|Havana|Guatemala|Panama|Costa_Rica|El_Salvador|Managua|Tegucigalpa|Santo_Domingo|Guayaquil|La_Paz|Tijuana|Monterrey|Cancun/;
export function regionOf(zone: string): Region {
  if (/^Australia\//.test(zone)) return 'au';
  if (/Auckland/.test(zone)) return 'nz';
  if (SOUTH.test(zone)) return 'south';
  if (CANADA.test(zone)) return 'ca';
  if (/^Europe\/(London|Belfast|Dublin|Jersey|Guernsey|Isle_of_Man)/.test(zone)) return 'uk';
  if (/^Europe\//.test(zone)) return 'eu';
  if (LATIN.test(zone)) return 'other';
  if (/^(America|US)\/|Honolulu/.test(zone)) return 'us';
  return 'other';
}
/** Friday and Saturday are the weekend here. */
const FRIDAY = /Riyadh|Qatar|Kuwait|Bahrain|Cairo|Baghdad|Amman|Muscat|Algiers|Tripoli|Jerusalem|Tel_Aviv|Dhaka/;

/** [first day, last day] as month and day. One that goes past New Year has its end before its start. */
const BREAKS: Record<Region, [number, number][]> = {
  us: [[524, 908], [1219, 105], [308, 419]],
  ca: [[625, 905], [1219, 106], [305, 325]],
  uk: [[701, 905], [1218, 105], [210, 221], [1018, 1103], [525, 604]],
  eu: [[615, 912], [1220, 107], [205, 308], [1005, 1108]],
  au: [[1215, 205], [326, 420], [620, 720], [915, 1012]],
  nz: [[1213, 207], [401, 420], [626, 720], [918, 1012]],
  south: [[1210, 210], [626, 731]],
  other: [[620, 831], [1223, 103]],
};

export function noSchool(d = new Date(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? ''): boolean {
  const wd = d.getDay(), n = md(d), y = d.getFullYear(), r = regionOf(zone);
  if (wd === 6 || (FRIDAY.test(zone) ? wd === 5 : wd === 0)) return true;
  if (BREAKS[r].some(([a, b]) => (a <= b ? n >= a && n <= b : n >= a || n <= b))) return true;
  const e = fromEaster(d);
  if (r !== 'other' && (e === -2 || (e === 1 && r !== 'us'))) return true;
  if ((r === 'uk' || r === 'eu') && e >= -14 && e <= 14) return true;
  const is = (m: number, w: number, k: number) => same(d, nth(y, m, w, k));
  if (r === 'us') {
    const thanks = nth(y, 11, 4, 4).getDate();
    return is(1, 1, 3) || is(2, 1, 3) || is(5, 1, -1) || is(9, 1, 1) || is(10, 1, 2) || n === 1111 || (d.getMonth() === 10 && d.getDate() >= thanks - 1 && d.getDate() <= thanks + 1);
  }
  if (r === 'ca') return is(2, 1, 3) || is(10, 1, 2) || n === 930 || n === 1111 || (d.getMonth() === 4 && wd === 1 && d.getDate() >= 18 && d.getDate() <= 24);
  if (r === 'uk') return is(5, 1, 1);
  return n === 501 && r === 'eu';
}

/** How many people stroll around a lobby today: 17 to 20, or 28 to 33 when there's no school. */
export const crowdToday = (off = noSchool()) => (off ? 28 + Math.floor(Math.random() * 6) : 17 + Math.floor(Math.random() * 4));
