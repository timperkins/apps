// Game rules: plain data, no DOM. One bakery per device.

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export interface Helper {
  id: string;
  name: string;
  /** Emoji, or 'pin' for the drawn rolling pin. */
  icon: string;
  blurb: string;
  /** Cookies per second, each. */
  cps: number;
  /** Price of the first one; each one after costs 15% more. */
  cost: number;
}

export const HELPERS: Helper[] = [
  { id: 'grandma', name: 'Grandma', icon: '👵', blurb: 'Bakes a cookie every second.', cps: 1, cost: 15 },
  { id: 'pin', name: 'Rolling Pin', icon: 'pin', blurb: 'Rolls out dough all by itself.', cps: 4, cost: 100 },
  { id: 'pc', name: 'PC', icon: '💻', blurb: 'Orders cookies online, very fast.', cps: 15, cost: 600 },
  { id: 'robot', name: 'Robot Chef', icon: '🤖', blurb: 'Never gets tired. Never eats one.', cps: 60, cost: 4_000 },
  { id: 'truck', name: 'Cookie Truck', icon: '🚚', blurb: 'Brings fresh dough from far away.', cps: 250, cost: 25_000 },
  { id: 'factory', name: 'Cookie Factory', icon: '🏭', blurb: 'A whole building of ovens.', cps: 1_000, cost: 150_000 },
  { id: 'rocket', name: 'Cookie Rocket', icon: '🚀', blurb: 'Bakes in space, where it is extra hot.', cps: 4_500, cost: 1_000_000 },
  { id: 'planet', name: 'Cookie Planet', icon: '🪐', blurb: 'A planet made of dough.', cps: 20_000, cost: 7_000_000 },
  { id: 'time', name: 'Time Oven', icon: '⏳', blurb: 'Bakes cookies from tomorrow.', cps: 100_000, cost: 50_000_000 },
  { id: 'castle', name: 'Cookie Castle', icon: '🏰', blurb: 'The queen only eats cookies.', cps: 500_000, cost: 400_000_000 },
  { id: 'volcano', name: 'Volcano Oven', icon: '🌋', blurb: 'Lava bakes them in one second.', cps: 2_600_000, cost: 3_500_000_000 },
  { id: 'dragon', name: 'Baker Dragon', icon: '🐉', blurb: 'Breathes on the dough. Done!', cps: 14_000_000, cost: 30_000_000_000 },
  { id: 'unicorn', name: 'Unicorn', icon: '🦄', blurb: 'Every hoofprint is a cookie.', cps: 75_000_000, cost: 270_000_000_000 },
  { id: 'wizard', name: 'Cookie Wizard', icon: '🧙', blurb: 'Turns broccoli into cookies.', cps: 420_000_000, cost: 2_500_000_000_000 },
  { id: 'rainbow', name: 'Rainbow Bakery', icon: '🌈', blurb: 'Seven kinds of cookie at once.', cps: 2_400_000_000, cost: 24_000_000_000_000 },
];

/** Having this many of one helper doubles how much that kind bakes. */
export const MILESTONES = [10, 25, 50, 100, 150, 200, 300];

export interface Town {
  name: string;
  icon: string;
  /** Cookies to bake here before the next town wants you. */
  goal: number;
}
/** Moving to the next town starts a new shop there, and everything you bake from then on counts TOWN_BOOST times more. */
export const TOWN_BOOST = 3;
export const TOWNS: Town[] = [
  { name: 'Crumb Village', icon: '🏘️', goal: 2e8 },
  { name: 'Butter Farm', icon: '🐄', goal: 2e10 },
  { name: 'Cinnamon Desert', icon: '🌵', goal: 4e12 },
  { name: 'Frosting Mountain', icon: '⛄', goal: 1.5e15 },
  { name: 'Sugar City', icon: '🏙️', goal: 1e17 },
  { name: 'Honey Forest', icon: '🐝', goal: 1e18 },
  { name: 'Paris', icon: '🗼', goal: 5e18 },
  { name: 'Chocolate Volcano', icon: '🌋', goal: 2e19 },
  { name: 'Moon Bakery', icon: '🌙', goal: 1e20 },
  { name: 'Cookie Galaxy', icon: '🪐', goal: Infinity },
];

/** The secret boosts you can pick when your bakery is named Roger. */
export const BOOSTS = [1, 10, 100, 1000];
export const isSecretName = (name: string) => name.trim().toLowerCase() === 'roger';

export interface Bakery {
  v: 1;
  cookies: number;
  /** Every cookie ever made, used for the friends' scoreboard. */
  baked: number;
  /** Tap power is 2^tapLevel cookies. */
  tapLevel: number;
  owned: Record<string, number>;
  /** Which town the shop is in, and what it has baked there. */
  town: number;
  townBaked: number;
  /** Taps, golden cookies caught and goals reached, over all towns. */
  taps: number;
  golden: number;
  goals: string[];
  /** Secret multiplier on taps and helpers (1 = normal). */
  boost: number;
  savedAt: number;
}

export function newBakery(): Bakery {
  return { v: 1, cookies: 0, baked: 0, tapLevel: 0, owned: {}, town: 0, townBaked: 0, taps: 0, golden: 0, goals: [], boost: 1, savedAt: Date.now() };
}

export const boostOf = (b: Bakery) => (BOOSTS.includes(b.boost) ? b.boost : 1);

/** Goals reached make everything bake 5% faster each, and every town 3 times faster. */
export const goalBoost = (b: Bakery) => 1 + b.goals.length * 0.05;
const allBoosts = (b: Bakery) => boostOf(b) * goalBoost(b) * TOWN_BOOST ** b.town;

/** A golden cookie's frenzy: everything counts 7 times for a while. Not saved. */
export const frenzy = { until: 0, times: 7, seconds: 25 };
export const inFrenzy = () => Date.now() < frenzy.until;
const frenzyBoost = () => (inFrenzy() ? frenzy.times : 1);

export const perTap = (b: Bakery) => Math.round(2 ** b.tapLevel * allBoosts(b)) * frenzyBoost();
export const tapUpgradeCost = (b: Bakery) => 50 * 6 ** b.tapLevel;
export const owned = (b: Bakery, h: Helper) => b.owned[h.id] ?? 0;
export const helperCost = (b: Bakery, h: Helper) => Math.ceil(h.cost * 1.15 ** owned(b, h));

/** How many times this helper has doubled, and how many are needed for the next time. */
export const doubled = (b: Bakery, h: Helper) => MILESTONES.filter((m) => owned(b, h) >= m).length;
export const nextDouble = (b: Bakery, h: Helper) => MILESTONES.find((m) => owned(b, h) < m);
/** What one of these bakes in a second. */
export const helperRate = (b: Bakery, h: Helper) => h.cps * 2 ** doubled(b, h) * allBoosts(b);

function baseRate(b: Bakery): number {
  let cps = 0;
  for (const h of HELPERS) cps += owned(b, h) * helperRate(b, h);
  return cps;
}
export const perSecond = (b: Bakery) => baseRate(b) * frenzyBoost();

function earn(b: Bakery, n: number) {
  b.cookies += n;
  b.baked += n;
  b.townBaked += n;
}

export function tap(b: Bakery): number {
  const n = perTap(b);
  b.taps++;
  earn(b, n);
  return n;
}

export function bake(b: Bakery, seconds: number) {
  earn(b, perSecond(b) * seconds);
}

export function buyTapUpgrade(b: Bakery): boolean {
  const cost = tapUpgradeCost(b);
  if (b.cookies < cost) return false;
  b.cookies -= cost;
  b.tapLevel += 1;
  return true;
}

export function buyHelper(b: Bakery, h: Helper): boolean {
  const cost = helperCost(b, h);
  if (b.cookies < cost) return false;
  b.cookies -= cost;
  b.owned[h.id] = owned(b, h) + 1;
  return true;
}

/** Catching a golden cookie: a pile of cookies, or a frenzy. Returns the pile, or 0 for a frenzy. */
export function catchGolden(b: Bakery): number {
  b.golden++;
  if (Math.random() < 0.5) {
    frenzy.until = Date.now() + frenzy.seconds * 1000;
    return 0;
  }
  const pile = Math.ceil(Math.max(perTap(b) * 40, baseRate(b) * 120));
  earn(b, pile);
  return pile;
}

export const town = (b: Bakery) => TOWNS[Math.min(b.town, TOWNS.length - 1)];
export const canMove = (b: Bakery) => b.townBaked >= town(b).goal;
/** Opens a new shop in the next town: helpers and cookies start over, boosts and goals stay. */
export function moveTown(b: Bakery): boolean {
  if (!canMove(b)) return false;
  b.town++;
  b.townBaked = 0;
  b.cookies = 0;
  b.tapLevel = 0;
  b.owned = {};
  return true;
}

export interface Goal {
  id: string;
  name: string;
  need: number;
  got: (b: Bakery) => number;
}
const helpersOwned = (b: Bakery) => HELPERS.reduce((n, h) => n + owned(b, h), 0);
const kindsOwned = (b: Bakery) => HELPERS.filter((h) => owned(b, h) > 0).length;
const goalSet = (id: string, name: (n: string) => string, needs: number[], got: (b: Bakery) => number): Goal[] =>
  needs.map((need) => ({ id: `${id}${need}`, name: name(fmt(need)), need, got }));
export const GOALS: Goal[] = [
  ...goalSet('tap', (n) => `Tap ${n} times`, [50, 500, 2000, 5000, 10_000], (b) => b.taps),
  ...goalSet('bake', (n) => `Bake ${n} cookies`, [1000, 1e6, 1e9, 1e12, 1e15, 1e18, 1e21], (b) => b.baked),
  ...goalSet('own', (n) => `Have ${n} helpers in one shop`, [10, 50, 100, 200, 400, 700], helpersOwned),
  ...goalSet('kind', (n) => `Have ${n} kinds of helper`, [3, 6, 9, 12, 15], kindsOwned),
  ...goalSet('gran', (n) => `Have ${n} Grandmas`, [25, 100, 200], (b) => b.owned.grandma ?? 0),
  ...goalSet('gold', (n) => `Catch ${n} golden cookies`, [1, 10, 30, 75, 150], (b) => b.golden),
  ...goalSet('town', (n) => `Open ${n} shops`, [2, 4, 6, 8, 10], (b) => b.town + 1),
];
/** Marks the goals reached since the last look and returns them. */
export function newGoals(b: Bakery): Goal[] {
  const done = GOALS.filter((g) => !b.goals.includes(g.id) && g.got(b) >= g.need);
  for (const g of done) b.goals.push(g.id);
  return done;
}

/** Helpers you can see in the shop: all you own, plus the next two (the last as a mystery). */
export function visibleHelpers(b: Bakery): { helper: Helper; mystery: boolean }[] {
  let last = 0;
  HELPERS.forEach((h, i) => {
    if (owned(b, h) > 0 || b.townBaked >= h.cost / 2) last = i;
  });
  return HELPERS.slice(0, Math.min(HELPERS.length, last + 2)).map((helper, i) => ({ helper, mystery: i === last + 1 && i > 0 }));
}

/** 1,234 · 12.3K · 4.56M */
export function fmt(n: number): string {
  n = Math.floor(n);
  if (n < 10_000) return n.toLocaleString('en-US');
  let u = 0;
  let x = n;
  while (x >= 1000 && u < UNITS.length - 1) {
    x /= 1000;
    u++;
  }
  const digits = x >= 100 ? 0 : x >= 10 ? 1 : 2;
  return `${x.toFixed(digits)}${UNITS[u]}`;
}

/** Per-second rates can be fractional once shown, keep one decimal under 100. */
export function fmtRate(n: number): string {
  return n < 100 && n % 1 !== 0 ? n.toFixed(1) : fmt(n);
}

const SAVE_KEY = 'cookie-tapper:bakery';
/** Helpers keep baking while the game is closed, up to this long. */
const AWAY_CAP_S = 2 * 60 * 60;

export function load(): { bakery: Bakery; awayBaked: number } {
  let b = newBakery();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const old = JSON.parse(raw) as Partial<Bakery>;
      b = { ...b, ...old };
      // Bakeries from before there were towns: all of it was baked in the first one.
      if (old.townBaked === undefined) b.townBaked = b.baked;
    }
  } catch {
    // a broken save starts a new bakery
  }
  const away = Math.min(AWAY_CAP_S, Math.max(0, (Date.now() - b.savedAt) / 1000));
  const before = b.baked;
  bake(b, away);
  return { bakery: b, awayBaked: b.baked - before };
}

export function save(b: Bakery) {
  b.savedAt = Date.now();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(b));
  } catch {
    // storage full or blocked; keep playing
  }
}

export function reset(): Bakery {
  const b = newBakery();
  save(b);
  return b;
}
