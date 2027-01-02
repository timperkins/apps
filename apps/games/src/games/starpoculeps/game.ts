// Starpoculeps rules: no DOM here, so the numbers can be checked headless.
import {
  AWAY_MAX, AWAY_SHARE, BASE_IDLE, BREAK_BONUS, CLICK_UPS, COMET_UPS, GOLDEN, GROWTH, MACHINES, ROCK_HP, SECTORS, STARDUST_BONUS,
  UP_AT, UP_COST, UP_NAMES, WARP_MIN, stardustFor,
} from './data';

export interface Save {
  v: 1;
  money: number;
  /** Earned since the last warp. */
  run: number;
  /** Earned ever (warps count it up for Stardust). */
  ever: number;
  taps: number;
  rocks: number;
  /** Comets caught (unlocks the comet upgrades). */
  comets: number;
  owned: number[];
  ups: string[];
  sector: number;
  stardust: number;
  warps: number;
  time: number;
  won: boolean;
  golden: boolean;
  hp: number;
  /** Your Blast Run ship: the level of each part (see PARTS in run.ts), and dragons beaten. Warping keeps them. */
  parts: number[];
  dragons: number;
  bestRun: number;
  /** Date.now() when saved, for money while you were away. */
  at: number;
}

export interface Upgrade {
  id: string;
  name: string;
  about: string;
  cost: number;
  /** Machine index, -1 for tap upgrades, -2 for comet upgrades. */
  m: number;
  /** Emoji shown instead of a machine drawing. */
  icon?: string;
  /** Can it show in the shop yet? */
  open: (s: Save) => boolean;
}

export const UPGRADES: Upgrade[] = [
  ...MACHINES.flatMap((mc, m) =>
    UP_AT.map((at, k) => ({
      id: `${mc.id}-${k}`,
      name: `${UP_NAMES[k]} ${mc.name}s`,
      about: `${mc.name}s make twice as much.`,
      cost: mc.cost * UP_COST[k],
      m,
      open: (s: Save) => s.owned[m] >= at,
    })),
  ),
  ...CLICK_UPS.map((c) => ({ id: c.id, name: c.name, about: c.about, cost: c.cost, m: -1, icon: '👊', open: (s: Save) => s.taps >= c.taps })),
  ...COMET_UPS.map((c) => ({ id: c.id, name: c.name, about: c.about, cost: c.cost, m: -2, icon: c.icon, open: (s: Save) => s.comets >= c.comets })),
].sort((a, b) => a.cost - b.cost);

export function fresh(): Save {
  return {
    v: 1, money: 0, run: 0, ever: 0, taps: 0, rocks: 0, comets: 0, owned: MACHINES.map(() => 0), ups: [], sector: 0,
    stardust: 0, warps: 0, time: 0, won: false, golden: false, hp: ROCK_HP, parts: [0, 0, 0, 0, 0], dragons: 0, bestRun: 0, at: Date.now(),
  };
}

/** Reads a save, fixing anything odd so a broken save can't break the game. */
export function clean(d: Partial<Save> | null | undefined): Save {
  const s = fresh();
  if (!d || d.v !== 1) return s;
  const num = (v: unknown, def = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : def);
  s.money = num(d.money);
  s.run = num(d.run); // less than you have is fine: presents from friends don't count as earned (or they'd earn Stardust)
  s.ever = Math.max(num(d.ever), s.run);
  s.taps = Math.floor(num(d.taps));
  s.rocks = Math.floor(num(d.rocks));
  s.comets = Math.floor(num(d.comets));
  if (Array.isArray(d.owned)) s.owned = MACHINES.map((_, i) => Math.floor(num(d.owned![i])));
  if (Array.isArray(d.ups)) s.ups = d.ups.filter((id) => UPGRADES.some((u) => u.id === id));
  s.sector = Math.min(SECTORS.length - 1, Math.floor(num(d.sector)));
  s.stardust = Math.floor(num(d.stardust));
  s.warps = Math.floor(num(d.warps));
  s.time = num(d.time);
  s.won = !!d.won;
  s.golden = !!d.golden;
  s.hp = Math.min(ROCK_HP, Math.max(1, Math.floor(num(d.hp, ROCK_HP))));
  if (Array.isArray(d.parts)) s.parts = s.parts.map((_, i) => Math.min(5, Math.floor(num(d.parts![i]))));
  s.dragons = Math.floor(num(d.dragons));
  s.bestRun = Math.floor(num(d.bestRun));
  s.at = num(d.at, Date.now());
  return s;
}

export const has = (s: Save, id: string) => s.ups.includes(id);

/** Each ship part level adds this much to everything you make. */
export const PART_BONUS = 0.1;
export const partLevels = (s: Save) => s.parts.reduce((a, b) => a + b, 0);
/** What one gem from a Blast Run is worth. */
export const gemValue = (s: Save) => Math.max(rate(s) * 1.2, tapValue(s) * 2);
/** The bonus for beating the dragon. */
export const dragonValue = (s: Save) => Math.max(rate(s) * 300, tapValue(s) * 150);

/** Everything-multiplier: ship parts, sectors, Stardust, the Golden Asteroid, and a comet frenzy. */
export function globalMult(s: Save, frenzy = 1) {
  return 2 ** s.sector * (1 + STARDUST_BONUS * s.stardust) * (s.golden ? 3 : 1) * (1 + PART_BONUS * partLevels(s)) * frenzy;
}

/** $ per second one of machine m makes right now. */
export function machineRate(s: Save, m: number, frenzy = 1) {
  const doubles = UP_AT.reduce((n, _, k) => n + (has(s, `${MACHINES[m].id}-${k}`) ? 1 : 0), 0);
  return MACHINES[m].rate * 2 ** doubles * globalMult(s, frenzy);
}

/** $ per second from your machines. */
export function fleetRate(s: Save, frenzy = 1) {
  let r = 0;
  for (let m = 0; m < MACHINES.length; m++) if (s.owned[m]) r += s.owned[m] * machineRate(s, m, frenzy);
  return r;
}

/** All $ per second: the asteroid always sheds a little by itself. */
export const rate = (s: Save, frenzy = 1) => BASE_IDLE * globalMult(s, frenzy) + fleetRate(s, frenzy);

export function tapValue(s: Save, frenzy = 1, tapBoost = 1) {
  let base = 1, pct = 0;
  for (const c of CLICK_UPS) {
    if (!has(s, c.id)) continue;
    if (c.double) base *= 2;
    if (c.pct) pct += c.pct;
  }
  return (base * globalMult(s, frenzy) + pct * rate(s, frenzy)) * tapBoost;
}

/** Price of the next n of machine m. */
export function priceOf(m: number, owned: number, n = 1) {
  const c = MACHINES[m].cost * GROWTH ** owned;
  return n === 1 ? c : (c * (GROWTH ** n - 1)) / (GROWTH - 1);
}

/** How many of machine m you can afford (at most `cap`). */
export function maxAfford(s: Save, m: number, cap = 1e4) {
  const c = MACHINES[m].cost * GROWTH ** s.owned[m];
  if (s.money < c) return 0;
  return Math.min(cap, Math.floor(Math.log((s.money * (GROWTH - 1)) / c + 1) / Math.log(GROWTH)));
}

export function earn(s: Save, amt: number) {
  s.money += amt;
  s.run += amt;
  s.ever += amt;
}

/** Buys n of machine m (or as many as you can, if n is 'max'). Returns how many it bought. */
export function buyMachine(s: Save, m: number, n: number | 'max') {
  const want = n === 'max' ? maxAfford(s, m) : n;
  if (want <= 0) return 0;
  const p = priceOf(m, s.owned[m], want);
  if (p > s.money + 1e-9) return 0;
  s.money = Math.max(0, s.money - p);
  s.owned[m] += want;
  return want;
}

export function buyUpgrade(s: Save, id: string) {
  const u = UPGRADES.find((x) => x.id === id);
  if (!u || has(s, id) || !u.open(s) || s.money < u.cost) return false;
  s.money -= u.cost;
  s.ups.push(id);
  return true;
}

/** Upgrades you can see in the shop now (open and not bought), cheapest first. */
export function shopUpgrades(s: Save) {
  return UPGRADES.filter((u) => !has(s, u.id) && u.open(s));
}

/** Buys every upgrade you can afford, cheapest first. */
export function buyAllUpgrades(s: Save) {
  let n = 0;
  for (const u of shopUpgrades(s)) if (buyUpgrade(s, u.id)) n++;
  return n;
}

export function nextSector(s: Save) {
  return SECTORS[s.sector + 1] ?? null;
}

export function flyOn(s: Save) {
  const nx = nextSector(s);
  if (!nx || s.money < nx.cost) return false;
  s.money -= nx.cost;
  s.sector++;
  s.hp = ROCK_HP;
  return true;
}

export function canBuildGolden(s: Save) {
  return !s.golden && s.sector === SECTORS.length - 1;
}
export function buildGolden(s: Save) {
  if (!canBuildGolden(s) || s.money < GOLDEN) return false;
  s.money -= GOLDEN;
  s.golden = true;
  s.won = true;
  return true;
}

/** One tap on the asteroid. Returns what it gave and whether the asteroid broke. */
export function tap(s: Save, frenzy = 1, tapBoost = 1) {
  const v = tapValue(s, frenzy, tapBoost);
  s.taps++;
  s.hp--;
  let gained = v, broke = false;
  if (s.hp <= 0) {
    broke = true;
    s.rocks++;
    s.hp = ROCK_HP;
    gained += v * BREAK_BONUS;
  }
  earn(s, gained);
  return { gained, broke };
}

export function tick(s: Save, dt: number, frenzy = 1) {
  s.time += dt;
  earn(s, rate(s, frenzy) * dt);
}

/** Stardust you'd get by warping now. */
export function warpGain(s: Save) {
  if (s.run < WARP_MIN) return 0;
  return Math.max(0, stardustFor(s.ever) - s.stardust);
}

/** Start over with more Stardust. Keeps: Stardust, warps, taps, rocks, comets, time, the win. */
export function warp(s: Save) {
  const gain = warpGain(s);
  if (gain <= 0) return 0;
  const f = fresh();
  s.stardust += gain;
  s.warps++;
  s.money = 0;
  s.run = 0;
  s.owned = f.owned;
  s.ups = [];
  s.sector = 0;
  s.golden = false;
  s.hp = ROCK_HP;
  return gain;
}

/** Money made while the game was closed (2/3 speed, up to 8 hours). */
export function awayEarnings(s: Save, now = Date.now()) {
  const secs = Math.min(AWAY_MAX, Math.max(0, (now - s.at) / 1000));
  if (secs < 30) return { secs: 0, amt: 0 };
  return { secs, amt: fleetRate(s) * secs * AWAY_SHARE };
}
