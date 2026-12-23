import type { Mood } from '../../../shared/levels';

// Game rules: plain data, no DOM. One factory per device.

export interface Machine {
  id: string;
  name: string;
  /** The candy it makes. */
  candy: string;
  blurb: string;
  /** Body colour of the machine. */
  color: string;
  /** Coins one candy sells for, at level 1. */
  value: number;
  /** Seconds to make one candy, at level 1. */
  cycle: number;
  /** Price to build it. */
  build: number;
  /** Price of the first upgrade; each one after costs 17% more. */
  upgrade: number;
}

// Eight spots on the factory floor, built in order. Each machine makes about four times
// as many coins a second as the one before, for about ten times the price.
export const MACHINES: Machine[] = [
  { id: 'gumdrop', name: 'Gumdrop Popper', candy: '🍬', blurb: 'Pops out a gumdrop.', color: '#ff6fa8', value: 1, cycle: 1, build: 0, upgrade: 10 },
  { id: 'lolly', name: 'Lollipop Spinner', candy: '🍭', blurb: 'Spins sugar into swirls.', color: '#9b6bff', value: 8, cycle: 2, build: 100, upgrade: 60 },
  { id: 'choc', name: 'Chocolate Press', candy: '🍫', blurb: 'Squishes chocolate into bars.', color: '#8a5a3c', value: 40, cycle: 2.5, build: 1_200, upgrade: 700 },
  { id: 'donut', name: 'Donut Fryer', candy: '🍩', blurb: 'Fries donuts, adds sprinkles.', color: '#ff9f43', value: 200, cycle: 3, build: 13_000, upgrade: 8_000 },
  { id: 'cupcake', name: 'Cupcake Oven', candy: '🧁', blurb: 'Bakes and frosts cupcakes.', color: '#36b6c9', value: 1_000, cycle: 3.5, build: 140_000, upgrade: 85_000 },
  { id: 'icecream', name: 'Ice Cream Swirler', candy: '🍦', blurb: 'Swirls soft-serve cones.', color: '#5cc96b', value: 5_000, cycle: 4, build: 1_500_000, upgrade: 900_000 },
  { id: 'cake', name: 'Cake Tower', candy: '🎂', blurb: 'Stacks whole birthday cakes.', color: '#e9505f', value: 30_000, cycle: 5, build: 17_000_000, upgrade: 10_000_000 },
  { id: 'rainbow', name: 'Rainbow Maker', candy: '🌈', blurb: 'Makes pure rainbow candy.', color: '#3d7cf2', value: 200_000, cycle: 6, build: 200_000_000, upgrade: 120_000_000 },
];

/** Towns to take the factory to. Each one pays more for candy, and everything costs more too. */
export interface Town {
  name: string;
  note: string;
  mood?: Mood;
  /** Color of the factory floor. */
  floor: string;
  /** Coins to move on from here (every machine has to be built too). */
  move: number;
}
export const TOWNS: Town[] = [
  { name: 'Sugar Street', note: 'Where it all begins.', floor: '#b9aeb0', move: 4e8 },
  { name: 'Cocoa Harbor', note: 'Ships full of chocolate.', mood: 'dawn', floor: '#a89a88', move: 1.5e9 },
  { name: 'Mint Mountain', note: 'Cool air and cooler candy.', mood: 'snow', floor: '#a9bdb6', move: 6e9 },
  { name: 'Caramel Canyon', note: 'Hot, sticky and golden.', mood: 'sand', floor: '#c4a077', move: 2.2e10 },
  { name: 'Neon City', note: 'The city that never stops snacking.', mood: 'night', floor: '#8d87a8', move: 8e10 },
  { name: 'Rainy Lollipop Bay', note: 'Nothing beats candy on a rainy day.', mood: 'rain', floor: '#8fa3ad', move: 3e11 },
  { name: 'Volcano Fudge', note: 'Fudge, melted by lava.', mood: 'embers', floor: '#9a7468', move: 1.2e12 },
  { name: 'Candy Moon', note: 'The last stop: a factory in space!', mood: 'night', floor: '#a4a4b2', move: Infinity },
];
/** The town the factory is in. */
let town = 0;
export const setTown = (n: number) => (town = Math.max(0, Math.min(TOWNS.length - 1, Math.floor(n) || 0)));
const townValue = () => 4 ** town;
const townCost = () => 3 ** town;
export const buildCost = (i: number) => MACHINES[i].build * townCost();

export interface Factory {
  v: 1;
  coins: number;
  /** Every coin ever earned, used for the friends' scoreboard. */
  earned: number;
  /** Which town the factory is in. */
  town: number;
  /** Orders filled, ever. */
  orders: number;
  /** Level of each machine; 0 = not built yet. */
  levels: number[];
  savedAt: number;
}

export function newFactory(): Factory {
  return { v: 1, coins: 0, earned: 0, town: 0, orders: 0, levels: MACHINES.map((_, i) => (i === 0 ? 1 : 0)), savedAt: Date.now() };
}

/** Each level makes a machine 30% faster than level 1. */
export const speedOf = (level: number) => 1 + 0.3 * (level - 1);
/** Every 10th level doubles what each candy sells for. */
export const valueMult = (level: number) => 2 ** Math.floor(level / 10);
export const candyValue = (i: number, level: number) => MACHINES[i].value * valueMult(level) * townValue();
/** Candies a second from machine i (before any Sugar Rush). */
export const candiesPerSecond = (i: number, level: number) => (level > 0 ? speedOf(level) / MACHINES[i].cycle : 0);
export const coinsPerSecondOf = (i: number, level: number) => candiesPerSecond(i, level) * candyValue(i, level);

export function perSecond(f: Factory): number {
  let s = 0;
  f.levels.forEach((l, i) => (s += coinsPerSecondOf(i, l)));
  return s;
}

export const builtCount = (f: Factory) => f.levels.filter((l) => l > 0).length;
export const upgradeCost = (i: number, level: number) => Math.ceil(MACHINES[i].upgrade * townCost() * 1.17 ** (level - 1));
/** What one tap on machine i is worth: at least one candy, or half a second of it. */
export const tapValue = (i: number, level: number) => Math.max(candyValue(i, level), Math.round(coinsPerSecondOf(i, level) * 0.5));

export function earn(f: Factory, n: number) {
  f.coins += n;
  f.earned += n;
}

/** Builds the next machine (they go in order). */
export function build(f: Factory, i: number): boolean {
  if (i !== builtCount(f) || i >= MACHINES.length) return false;
  const cost = buildCost(i);
  if (f.coins < cost) return false;
  f.coins -= cost;
  f.levels[i] = 1;
  return true;
}

export function upgrade(f: Factory, i: number): boolean {
  const l = f.levels[i];
  if (!l) return false;
  const cost = upgradeCost(i, l);
  if (f.coins < cost) return false;
  f.coins -= cost;
  f.levels[i] = l + 1;
  return true;
}

/** Every machine is built and there are enough coins to move. */
export const canMove = (f: Factory) => f.town < TOWNS.length - 1 && builtCount(f) === MACHINES.length && f.coins >= TOWNS[f.town].move;

/** Packs up and starts a new factory in the next town. */
export function moveOn(f: Factory): boolean {
  if (!canMove(f)) return false;
  f.town++;
  setTown(f.town);
  f.coins = 0;
  f.levels = newFactory().levels;
  return true;
}

/** Someone wants a lot of one candy, soon. */
export interface Order {
  machine: number;
  need: number;
  got: number;
  secs: number;
  reward: number;
}
/** A new order for a machine you have: a bit more than it makes by itself, so tapping helps. */
export function newOrder(f: Factory, rand = Math.random): Order {
  const machine = Math.floor(rand() * builtCount(f));
  const secs = 40;
  const own = candiesPerSecond(machine, f.levels[machine]) * secs;
  return { machine, need: Math.ceil(own * 1.1 + 20), got: 0, secs, reward: Math.ceil(Math.max(perSecond(f) * 60, 25 * candyValue(machine, f.levels[machine]))) };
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

export function fmtRate(n: number): string {
  return n < 100 && n % 1 !== 0 ? n.toFixed(1) : fmt(n);
}

const SAVE_KEY = 'candy-factory:factory';
/** Machines keep running while the game is closed, up to this long. */
const AWAY_CAP_S = 2 * 60 * 60;

export function load(): { factory: Factory; awayEarned: number } {
  let f = newFactory();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<Factory>;
      f = { ...f, ...s };
      f.levels = MACHINES.map((_, i) => Math.max(i === 0 ? 1 : 0, Math.floor(Number(s.levels?.[i]) || 0)));
    }
  } catch {
    // a broken save starts a new factory
  }
  f.town = setTown(Number(f.town) || 0);
  f.orders = Math.max(0, Math.floor(Number(f.orders) || 0));
  const away = Math.min(AWAY_CAP_S, Math.max(0, (Date.now() - f.savedAt) / 1000));
  const n = perSecond(f) * away;
  earn(f, n);
  return { factory: f, awayEarned: n };
}

export function save(f: Factory) {
  f.savedAt = Date.now();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(f));
  } catch {
    // storage full or blocked; keep playing
  }
}

export function reset(): Factory {
  setTown(0);
  const f = newFactory();
  save(f);
  return f;
}
