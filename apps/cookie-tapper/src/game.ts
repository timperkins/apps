// Game rules: plain data, no DOM. One bakery per device.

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
  /** Secret multiplier on taps and helpers (1 = normal). */
  boost: number;
  savedAt: number;
}

export function newBakery(): Bakery {
  return { v: 1, cookies: 0, baked: 0, tapLevel: 0, owned: {}, boost: 1, savedAt: Date.now() };
}

export const boostOf = (b: Bakery) => (BOOSTS.includes(b.boost) ? b.boost : 1);

export const perTap = (b: Bakery) => 2 ** b.tapLevel * boostOf(b);
export const tapUpgradeCost = (b: Bakery) => 50 * 6 ** b.tapLevel;
export const owned = (b: Bakery, h: Helper) => b.owned[h.id] ?? 0;
export const helperCost = (b: Bakery, h: Helper) => Math.ceil(h.cost * 1.15 ** owned(b, h));

export function perSecond(b: Bakery): number {
  let cps = 0;
  for (const h of HELPERS) cps += owned(b, h) * h.cps;
  return cps * boostOf(b);
}

function earn(b: Bakery, n: number) {
  b.cookies += n;
  b.baked += n;
}

export function tap(b: Bakery): number {
  const n = perTap(b);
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

/** Helpers you can see in the shop: all you own, plus the next two (the last as a mystery). */
export function visibleHelpers(b: Bakery): { helper: Helper; mystery: boolean }[] {
  let last = 0;
  HELPERS.forEach((h, i) => {
    if (owned(b, h) > 0 || b.baked >= h.cost / 2) last = i;
  });
  return HELPERS.slice(0, Math.min(HELPERS.length, last + 2)).map((helper, i) => ({ helper, mystery: i === last + 1 && i > 0 }));
}

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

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
    if (raw) b = { ...b, ...(JSON.parse(raw) as Partial<Bakery>) };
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
