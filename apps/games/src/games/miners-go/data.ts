// Miners Go: every number in one place (from Tim's handwritten page).

export const ORES = [
  { id: 'stone', name: 'Stone', color: '#a3a3a8', dark: '#6c6c72', raw: 1, unlock: 0 },
  { id: 'iron', name: 'Iron', color: '#c8826a', dark: '#7a4434', raw: 4, unlock: 150 },
  { id: 'copper', name: 'Copper', color: '#ef8a3c', dark: '#9a4a14', raw: 10, unlock: 900 },
  { id: 'gold', name: 'Gold', color: '#ffd23f', dark: '#a8800a', raw: 30, unlock: 5_000 },
  { id: 'diamond', name: 'Diamond', color: '#c8f6ff', dark: '#5ab8d8', raw: 100, unlock: 25_000 },
  { id: 'ruby', name: 'Ruby', color: '#ff3a5c', dark: '#9a1030', raw: 300, unlock: 120_000 },
  { id: 'topaz', name: 'Topaz', color: '#4aa8ff', dark: '#1a5aa8', raw: 900, unlock: 600_000 },
  { id: 'uranium', name: 'Uranium', color: '#8aff4a', dark: '#3a9a14', raw: 3_000, unlock: 3_000_000 },
] as const;
export const N_ORES = ORES.length;
/** How often each ore shows up in a blast (before deeper mines make rare ores more common). */
export const ORE_WEIGHT = [40, 26, 18, 11, 7, 5, 3.5, 2.5];
export const GEMS = new Set([4, 5, 6]);

/** Processing stations along each line. A line starts with the first one; the last upgrade is polishing. */
export const STATIONS = ['Crusher', 'Washer', 'Smelter', 'Refiner', 'Polisher'];
export const STATION_EMOJI = ['🔨', '💧', '🔥', '⚗️', '✨'];
export const stationName = (ore: number, lvl: number) => (lvl === 2 && GEMS.has(ore) ? 'Gem Cutter' : STATIONS[lvl]);
/** What an ore is worth after each station (raw ore is ×1). */
export const STAGE_MULT = [2, 3.5, 6, 10, 16];
export const STAGE_NAME = ['Crushed', 'Washed', 'Smelted', 'Refined', 'Polished'];
export const POLISHED = 4;
/** Cost of the next station on a line (level 1 to 4). */
export const stationCost = (ore: number, lvl: number) => Math.max(60, ORES[ore].unlock / 2) * [0, 1, 4, 15, 50][lvl];

export const TNT_TYPES = [
  { name: 'TNT', rocks: 4, cost: 0 },
  { name: 'Big TNT', rocks: 6, cost: 300 },
  { name: 'Mega TNT', rocks: 9, cost: 3_000 },
  { name: 'Super TNT', rocks: 13, cost: 30_000 },
  { name: 'Nitro TNT', rocks: 18, cost: 400_000 },
  { name: 'Mountain Buster', rocks: 25, cost: 6_000_000 },
  { name: 'Planet Cracker', rocks: 34, cost: 100_000_000 },
];
/** The TNT maker makes 1 TNT every 4 seconds (Tim's page); faster makers cost money. */
export const MAKER_SPEED = [
  { s: 4, cost: 0 }, { s: 3, cost: 400 }, { s: 2.2, cost: 4_000 }, { s: 1.5, cost: 40_000 }, { s: 1, cost: 400_000 }, { s: 0.6, cost: 4_000_000 },
];
export const MAKER_STORE = [
  { n: 5, cost: 0 }, { n: 8, cost: 200 }, { n: 12, cost: 1_500 }, { n: 18, cost: 12_000 }, { n: 25, cost: 100_000 }, { n: 40, cost: 1_000_000 },
];
export const BACKPACK = [
  { n: 3, cost: 0 }, { n: 5, cost: 100 }, { n: 8, cost: 800 }, { n: 12, cost: 6_000 }, { n: 16, cost: 50_000 }, { n: 22, cost: 500_000 }, { n: 30, cost: 5_000_000 },
];
export const BOOTS = [
  { v: 230, cost: 0 }, { v: 265, cost: 500 }, { v: 300, cost: 5_000 }, { v: 340, cost: 50_000 }, { v: 390, cost: 500_000 },
];
export const HELPER_COST = [2_500, 25_000, 250_000, 2_500_000, 25_000_000];
/** Tim's page: when you get a helper you get a tiny TNT maker. It makes 15 mini TNT a minute, and every other helper adds 5 more. */
export const MINI_PER_MIN = 15;
export const MINI_PER_HELPER = 5;
export const miniPerMin = (helpers: number) => (helpers > 0 ? MINI_PER_MIN + (helpers - 1) * MINI_PER_HELPER : 0);
export const MINI_STORE = 10;
/** Helpers place and blow up mini TNT. Their TNT is one kind below yours ("what you hold -1"), and each upgrade makes it one kind better ("-1+1+1").
 *  A mini blast gives 2 rocks fewer than that TNT ("what you get -2"). Upgrades are for the helpers only, not you. */
export const HELPER_TNT_COST = [5_000, 60_000, 800_000, 10_000_000, 150_000_000, 2_000_000_000];
export const helperTntKind = (yourTnt: number, ups: number) => Math.max(0, Math.min(TNT_TYPES.length - 1, yourTnt - 1 + ups));
export const miniRocks = (yourTnt: number, ups: number) => Math.max(1, TNT_TYPES[helperTntKind(yourTnt, ups)].rocks - 2);

/** Mines: each one makes every ore worth a lot more, and rare ores show up more often. */
export const MINE_NAMES = [
  'Pebble Pit', 'Rusty Ridge', 'Copper Canyon', 'Golden Gulch', 'Crystal Cave', 'Ruby Rift', 'Topaz Tunnels', 'Glowing Gorge',
  'Thunder Hollow', 'Magma Mine', 'Frozen Shaft', 'Echo Depths', 'Shadow Quarry', 'Dragon Den', 'Star Crater', 'Moon Mine',
  'Comet Core', 'Galaxy Gap', 'Black Hole Bore', 'The Center of Everything',
];
export const N_MINES = MINE_NAMES.length;
export const MINE_COLORS = [
  ['#8a6a4a', '#6a4e34'], ['#9a5a3a', '#6e3a22'], ['#a8683a', '#744420'], ['#a88a3a', '#7a6020'], ['#4a6a8a', '#2e4a66'],
  ['#8a3a4a', '#5e2232'], ['#3a5a9a', '#22386a'], ['#3a7a3a', '#22522a'], ['#5a5a7a', '#3a3a56'], ['#9a3a1a', '#661e0a'],
  ['#8ab0c8', '#5a7a94'], ['#5a4a6a', '#3a2e4a'], ['#3a3a44', '#22222a'], ['#7a2a2a', '#4e1414'], ['#4a3a7a', '#2a1e52'],
  ['#9a9aa8', '#6a6a78'], ['#3a6a7a', '#1e4452'], ['#2a1e4a', '#160e2e'], ['#16161e', '#08080c'], ['#c8a83a', '#8a6a14'],
];
export const mineMult = (k: number) => Math.pow(10, 5 * k);
export const mineCost = (k: number) => 2e6 * Math.pow(10, 4.8 * (k - 1));

/** Museum: 10 polished ores of one kind, or 1 polished of each kind, make a statue. */
export const STATUE_SAME = 10;
/** A visitor comes every 2 seconds and pays $10 for every statue (statues from deeper mines are worth more). */
export const VISITOR_EVERY = 2;
export const VISITOR_PAY = 10;
/** Tim: every clicker game always gives you idle income, even before you buy anything. Each visitor's ticket, on top of the statues (times the mine's multiplier). */
export const TICKET = 1;
/** Tim's page: better ores make better museum statues. A statue pays $10 times its ore's raw price (stone ×1 ... uranium ×3,000),
 *  and a rainbow statue pays for all 8 ores at once. */
export const statuePay = (ore: number) => VISITOR_PAY * (ore < 0 ? ORES.reduce((a, o) => a + o.raw, 0) : ORES[ore].raw);

/** Tim's goal: a 1 with a LOT of zeros. A googol is a 1 with 100 zeros. */
export const GOAL = 1e100;
/** Small goals on the way there: a prize every 3 zeros, worth this share of the money you just reached. */
export const STEP_ZEROS = 3;
export const STEP_PRIZE = 0.5;
/** Small goal number n (from 1): 1,000, then a million, a billion… */
export const stepAt = (n: number) => Math.pow(10, STEP_ZEROS * n);

const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc',
  'Vg', 'UVg', 'DVg', 'TVg', 'QaVg', 'QiVg', 'SxVg', 'SpVg', 'OcVg', 'NoVg', 'Tg', 'UTg', 'DTg'];
export function fmt(n: number): string {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return String(Math.floor(n));
  if (n >= 1e100 && n < 1e103) return `${Math.floor(n / 1e100)} googol`;
  const e = Math.floor(Math.log10(n) / 3);
  if (e >= SUFFIX.length) return `${(n / Math.pow(10, Math.floor(Math.log10(n)))).toFixed(2)}e${Math.floor(Math.log10(n))}`;
  const v = n / Math.pow(10, e * 3);
  return `${v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.floor(v)}${SUFFIX[e]}`;
}
export const money = (n: number) => `$${fmt(n)}`;
