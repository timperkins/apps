// Starpoculeps: all the numbers and names in one place.

export interface Machine {
  id: string;
  name: string;
  about: string;
  /** Price of the first one. Every one you buy makes the next cost 15% more. */
  cost: number;
  /** $ per second that one makes. */
  rate: number;
}

export const GROWTH = 1.15;

export const MACHINES: Machine[] = [
  { id: 'drone', name: 'Pebble Drone', about: 'A little drone that nibbles rocks off the asteroid.', cost: 15, rate: 0.3 },
  { id: 'drill', name: 'Laser Drill', about: 'Zaps a red beam into the rock all day long.', cost: 120, rate: 2 },
  { id: 'tug', name: 'Tractor Ship', about: 'Pulls whole chunks loose with a blue beam.', cost: 1300, rate: 12 },
  { id: 'hauler', name: 'Cargo Hauler', about: 'A big truck of a ship that carries ore home.', cost: 14000, rate: 70 },
  { id: 'station', name: 'Mining Station', about: 'A spinning station full of busy miners.', cost: 160000, rate: 400 },
  { id: 'plasma', name: 'Plasma Cutter', about: 'Slices asteroids like butter with hot plasma.', cost: 1.8e6, rate: 2300 },
  { id: 'crusher', name: 'Moon Crusher', about: 'Squeezes whole moons into ore.', cost: 2.2e7, rate: 14000 },
  { id: 'comet', name: 'Comet Catcher', about: 'A giant net that scoops comets out of the sky.', cost: 3e8, rate: 90000 },
  { id: 'grinder', name: 'Planet Grinder', about: 'Grinds planets into shiny gravel.', cost: 4e9, rate: 600000 },
  { id: 'hole', name: 'Black Hole Vacuum', about: 'Sucks up everything nearby and spits out ore.', cost: 6e10, rate: 4.2e6 },
  { id: 'galaxy', name: 'Galaxy Harvester', about: 'The biggest machine ever built. It mines galaxies.', cost: 1e12, rate: 3e7 },
];

/** A machine's upgrades unlock when you own this many of it. Each doubles what that machine makes. */
export const UP_AT = [1, 10, 25, 50, 100, 150, 200, 250];
/** Upgrade price, times the machine's first price. */
export const UP_COST = [10, 50, 500, 5000, 5e4, 5e5, 5e6, 5e7];
export const UP_NAMES = ['Shiny Paint', 'Turbo Engines', 'Mega Battery', 'Super Lasers', 'Quantum Chips', 'Star Fuel', 'Hyper Drive', 'Cosmic Core'];

export interface ClickUp {
  id: string;
  name: string;
  about: string;
  cost: number;
  /** Unlocks after this many taps on the asteroid. */
  taps: number;
  /** Doubles tap power. */
  double?: boolean;
  /** Each tap also gives this share of your $ per second. */
  pct?: number;
}

export const CLICK_UPS: ClickUp[] = [
  { id: 'c1', name: 'Space Pickaxe', about: 'Taps are twice as strong.', cost: 100, taps: 10, double: true },
  { id: 'c2', name: 'Laser Glove', about: 'Taps are twice as strong.', cost: 600, taps: 60, double: true },
  { id: 'c3', name: 'Plasma Hammer', about: 'Taps are twice as strong.', cost: 8000, taps: 200, double: true },
  { id: 'c4', name: 'Auto-Aim Visor', about: 'Each tap also gives 1% of your $ per second.', cost: 60000, taps: 400, pct: 0.01 },
  { id: 'c5', name: 'Gravity Gauntlet', about: 'Each tap also gives 1% more of your $ per second.', cost: 2e6, taps: 800, pct: 0.01 },
  { id: 'c6', name: 'Meteor Fist', about: 'Each tap also gives 2% more of your $ per second.', cost: 2e8, taps: 1500, pct: 0.02 },
  { id: 'c7', name: 'Supernova Punch', about: 'Each tap also gives 3% more of your $ per second.', cost: 2e10, taps: 2500, pct: 0.03 },
  { id: 'c8', name: 'Big Bang Button', about: 'Each tap also gives 5% more of your $ per second.', cost: 2e12, taps: 4000, pct: 0.05 },
];

/** Owen's page: comet upgrades. They show once you've caught enough comets. */
export interface CometUp {
  id: string;
  name: string;
  about: string;
  icon: string;
  cost: number;
  /** Shows in the shop after this many comets caught. */
  comets: number;
}

export const COMET_UPS: CometUp[] = [
  { id: 'lucky', name: 'Lucky Star', about: 'Comets come 20% more often.', icon: '🌟', cost: 5000, comets: 1 },
  { id: 'autoclick', name: 'Auto Click', about: 'Comets get caught for you automatically.', icon: '🤖', cost: 75000, comets: 3 },
];
/** Lucky Star: comets come this many times as often. */
export const LUCKY_RATE = 1.2;

export interface Sector {
  name: string;
  /** Price to fly there. Each sector you reach doubles everything you make. */
  cost: number;
  /** Space colours and the asteroid's colours. */
  sky: [string, string];
  nebula: string;
  rock: [string, string, string];
  gem: string;
  rockName: string;
}

export const SECTORS: Sector[] = [
  { name: 'Home Belt', cost: 0, sky: ['#050816', '#101a3a'], nebula: '#3a5cff', rock: ['#8d857c', '#625b54', '#b4aca2'], gem: '#cfd6de', rockName: 'Rocky asteroid' },
  { name: 'Red Rubble', cost: 2e4, sky: ['#120509', '#3a1016'], nebula: '#ff4a3a', rock: ['#a5553a', '#6e3020', '#d07b5a'], gem: '#ffb070', rockName: 'Rusty asteroid' },
  { name: 'Ice Rings', cost: 1e6, sky: ['#03101a', '#0d3048'], nebula: '#3ad8ff', rock: ['#9fcbe0', '#5f8fac', '#dff4ff'], gem: '#ffffff', rockName: 'Ice asteroid' },
  { name: 'Gold Nebula', cost: 5e7, sky: ['#120d02', '#3a2a06'], nebula: '#ffc23a', rock: ['#8a7346', '#5a4826', '#c9a85e'], gem: '#ffd84a', rockName: 'Gold asteroid' },
  { name: 'Crystal Cloud', cost: 3e9, sky: ['#0c0418', '#2a0d4a'], nebula: '#c04aff', rock: ['#7d5aa8', '#4e3270', '#b08ae0'], gem: '#7ff3ff', rockName: 'Crystal asteroid' },
  { name: 'Plasma Storm', cost: 2e11, sky: ['#120310', '#40082e'], nebula: '#ff3ad0', rock: ['#5a3a52', '#33202f', '#8a5a80'], gem: '#ff7af0', rockName: 'Plasma asteroid' },
  { name: 'Void Edge', cost: 4e12, sky: ['#000000', '#0a0a14'], nebula: '#5affb0', rock: ['#3a3f4a', '#1e2128', '#5f6675'], gem: '#5affb0', rockName: 'Void asteroid' },
];

/** The big win: build the Golden Asteroid in the Void Edge. */
export const GOLDEN = 1e14;

/** Warp: start over for Stardust. Each Stardust adds 10% to everything you make, forever. */
export const WARP_MIN = 1e7;
export const STARDUST_BONUS = 0.1;
export function stardustFor(totalEver: number) {
  return Math.floor(Math.cbrt(totalEver / WARP_MIN));
}

/** Taps it takes to break one asteroid. */
export const ROCK_HP = 15;
/** Breaking one gives this many taps' worth as a bonus. */
export const BREAK_BONUS = 10;

/** Tim: every clicker game always gives you idle income, even before you buy anything. $ per second. */
export const BASE_IDLE = 0.2;

/** Money while you're away: this share of your rate, for up to this long. */
export const AWAY_SHARE = 2 / 3;
export const AWAY_MAX = 8 * 3600;

const BIG: [number, string][] = [
  [1e33, 'Decillion'], [1e30, 'Nonillion'], [1e27, 'Octillion'], [1e24, 'Septillion'], [1e21, 'Sextillion'],
  [1e18, 'Quintillion'], [1e15, 'Quadrillion'], [1e12, 'Trillion'], [1e9, 'Billion'], [1e6, 'Million'],
];

export function fmt(n: number, decimals = false): string {
  if (!isFinite(n)) return '∞';
  if (n < 1e6) {
    if (decimals && n < 100 && n % 1 !== 0) return n.toFixed(1);
    return Math.floor(n).toLocaleString('en-US');
  }
  for (const [v, w] of BIG) if (n >= v) return `${(n / v).toFixed(n / v < 100 ? 2 : 1).replace(/\.?0+$/, '')} ${w}`;
  return Math.floor(n).toLocaleString('en-US');
}
export const money = (n: number, decimals = false) => '$' + fmt(n, decimals);
