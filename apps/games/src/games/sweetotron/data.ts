// Sweetotron: every number in one place, plus the money maths (no DOM, so sim.mjs-style checks can run it headless).

export type LineId = 'gumdrop' | 'lolly' | 'cane' | 'choc' | 'swirl' | 'gob' | 'cotton' | 'jelly' | 'comet';

export interface Line {
  id: LineId;
  candy: string;
  machine: string;
  /** First machine's price; each one after costs GROWTH times more. */
  cost: number;
  /** $ per second one machine makes. */
  income: number;
  /** Wall colour of the lane. */
  wall: string;
}

export const GROWTH = 1.15;

export const LINES: Line[] = [
  { id: 'gumdrop', candy: 'Gumdrop', machine: 'Gumdrop Dropper', cost: 15, income: 1, wall: '#ffd6e6' },
  { id: 'lolly', candy: 'Lollipop', machine: 'Lolly Spinner', cost: 150, income: 7, wall: '#d6f0ff' },
  { id: 'cane', candy: 'Candy Cane', machine: 'Stripe Twister', cost: 1600, income: 40, wall: '#ffe2d0' },
  { id: 'choc', candy: 'Choco Bar', machine: 'Choco Waterfall', cost: 18000, income: 220, wall: '#f0dcc8' },
  { id: 'swirl', candy: 'Rainbow Swirl', machine: 'Rainbow Blaster', cost: 200000, income: 1300, wall: '#e6dcff' },
  { id: 'gob', candy: 'Galaxy Gobstopper', machine: 'Star Furnace', cost: 2500000, income: 8000, wall: '#d4d0f0' },
  { id: 'cotton', candy: 'Cotton Cloud', machine: 'Cloud Fluffer', cost: 3.2e7, income: 50000, wall: '#d8f4ff' },
  { id: 'jelly', candy: 'Jelly Dragon', machine: 'Dragon Wobbler', cost: 4.2e8, income: 320000, wall: '#d6f5d2' },
  { id: 'comet', candy: 'Sugar Comet', machine: 'Comet Catcher', cost: 5.5e9, income: 2e6, wall: '#cfd6ff' },
];

export type WorkerId = 'gnome' | 'tester' | 'bot';
export interface Worker {
  id: WorkerId;
  name: string;
  about: string;
  cost: number;
  growth: number;
}
export const WORKERS: Worker[] = [
  { id: 'gnome', name: 'Crank Gnome', about: 'Pulls the crank for you once a second.', cost: 60, growth: 1.2 },
  { id: 'tester', name: 'Taste Tester', about: 'Makes every candy sell for 5% more.', cost: 2500, growth: 1.5 },
  { id: 'bot', name: 'Candy Bot', about: 'Flies around oiling machines: +10% from every machine.', cost: 150000, growth: 1.7 },
];

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  cost: number;
  /** A line's machines make 2x, or the crank gets better. */
  kind: { t: 'line'; line: number } | { t: 'crank' };
  /** Shows up once you own this many of the line's machines (or have ever made this much $ for crank ones). */
  need: number;
}

const LINE_NEED = [10, 25, 50, 100, 150];
const LINE_COST_X = [12, 60, 500, 6000, 80000];
const PREFIX = ['Greased', 'Turbo', 'Sparkly', 'Mega', 'Cosmic'];

export const CRANK_LEVELS = [
  { name: 'Bigger Crank Handle', cost: 100, need: 50 },
  { name: 'Double Gear Crank', cost: 2000, need: 1000 },
  { name: 'Rocket Crank', cost: 40000, need: 20000 },
  { name: 'Lightning Crank', cost: 1000000, need: 500000 },
  { name: 'Crank of Legends', cost: 40000000, need: 20000000 },
];

function buildUpgrades(): Upgrade[] {
  const out: Upgrade[] = [];
  CRANK_LEVELS.forEach((c, i) =>
    out.push({ id: `crank-${i}`, name: c.name, desc: 'The crank gives 2x, plus 2% of your $ per second.', cost: c.cost, kind: { t: 'crank' }, need: c.need }),
  );
  LINES.forEach((l, li) =>
    LINE_NEED.forEach((n, i) =>
      out.push({
        id: `${l.id}-${i}`,
        name: `${PREFIX[i]} ${l.machine}s`,
        desc: `${l.machine}s make 2x.`,
        cost: l.cost * LINE_COST_X[i],
        kind: { t: 'line', line: li },
        need: n,
      }),
    ),
  );
  return out.sort((a, b) => a.cost - b.cost);
}
export const UPGRADES = buildUpgrades();

/** The goal: launch the Candy Moon. */
export const CANDY_MOON = 750_000_000;

/** A shift-click (or Max) buys at most this many in one go. */
export const MAX_BUY = 500;

export interface State {
  v: 1;
  money: number;
  made: number; // all-time $
  cranks: number;
  machines: number[];
  workers: Record<WorkerId, number>;
  ups: string[];
  won: boolean;
  time: number; // seconds played
  savedAt: number; // Date.now() at last save
}

export function fresh(): State {
  return {
    v: 1, money: 0, made: 0, cranks: 0, machines: LINES.map(() => 0), workers: { gnome: 0, tester: 0, bot: 0 }, ups: [], won: false, time: 0, savedAt: Date.now(),
  };
}

export const machinePrice = (li: number, owned: number) => Math.ceil(LINES[li].cost * Math.pow(GROWTH, owned));
export const workerPrice = (w: Worker, owned: number) => Math.ceil(w.cost * Math.pow(w.growth, owned));

/** Price of n more, and how many of them you can afford (up to `limit`). */
export function priceMany(price: (k: number) => number, owned: number, n: number) {
  let s = 0;
  for (let k = 0; k < n; k++) s += price(owned + k);
  return s;
}
export function affordable(price: (k: number) => number, owned: number, money: number, limit = MAX_BUY) {
  let n = 0, s = 0;
  while (n < limit) {
    const p = price(owned + n);
    if (s + p > money) break;
    s += p;
    n++;
  }
  return { n, cost: s };
}

/** Tim: every clicker game always gives you idle income, even before you buy anything. $ per second. */
export const BASE_IDLE = 0.5;
/** The multiplier testers and bots give everything. */
const staffMult = (s: State) => (1 + 0.05 * s.workers.tester) * (1 + 0.1 * s.workers.bot);

/** $ per second from each line, with every upgrade, tester and bot counted. */
export function lineIncome(s: State): number[] {
  const all = staffMult(s);
  return LINES.map((l, li) => {
    let m = 1;
    for (let i = 0; i < LINE_NEED.length; i++) if (s.ups.includes(`${l.id}-${i}`)) m *= 2;
    return l.income * s.machines[li] * m * all;
  });
}
export const machineIncome = (s: State) => lineIncome(s).reduce((a, b) => a + b, 0);
export const totalIncome = (s: State) => BASE_IDLE * staffMult(s) + machineIncome(s);

export function crankLevel(s: State) {
  let n = 0;
  for (let i = 0; i < CRANK_LEVELS.length; i++) if (s.ups.includes(`crank-${i}`)) n++;
  return n;
}
/** $ one pull of the crank gives. Gnomes pull without the % of $ per second (only your own pulls get that). */
export function crankValue(s: State, perSec = totalIncome(s), byHand = true) {
  const lv = crankLevel(s);
  const all = 1 + 0.05 * s.workers.tester;
  return (Math.pow(2, lv) + (byHand ? perSec * 0.02 * lv : 0)) * all;
}

export function upgradeVisible(s: State, u: Upgrade) {
  if (s.ups.includes(u.id)) return false;
  if (u.kind.t === 'crank') return s.made >= u.need;
  return s.machines[u.kind.line] >= u.need;
}

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
/** 1,234 · 12.3K · 4.56M … */
export function fmt(n: number, cents = false) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return cents && n < 10 && n % 1 ? n.toFixed(1) : Math.floor(n).toLocaleString('en-US');
  if (n < 100000) return Math.floor(n).toLocaleString('en-US');
  let i = 0;
  while (n >= 1000 && i < SUFFIX.length - 1) {
    n /= 1000;
    i++;
  }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + SUFFIX[i];
}
export const money = (n: number, cents = false) => '$' + fmt(n, cents);
