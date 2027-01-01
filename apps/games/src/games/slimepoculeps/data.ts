// Slimepoculeps: all the numbers in one place.

export type SlimeId =
  | 'green' | 'blue' | 'pink' | 'lava' | 'crystal' | 'gold' | 'frost' | 'rainbow' | 'galaxy' | 'king';

export interface SlimeInfo {
  id: SlimeId;
  name: string;
  /** Price of the first one; each one after costs GROWTH times more. */
  cost: number;
  /** Goo per second from one slime. */
  gps: number;
  body: string;
  dark: string;
  about: string;
}

export const GROWTH = 1.15;

/** Tim: every clicker game always gives you idle income, even before you buy anything. Goo per second. */
export const BASE_IDLE = 0.2;

export const SLIMES: SlimeInfo[] = [
  { id: 'green', name: 'Green Blob', cost: 15, gps: 0.2, body: '#6fdc5a', dark: '#2f8f2a', about: 'A happy little blob. Drips a bit of goo.' },
  { id: 'blue', name: 'Blue Drip', cost: 110, gps: 1, body: '#5ab4ff', dark: '#215f9e', about: 'Always wet. Leaves puddles of goo.' },
  { id: 'pink', name: 'Bubblegum Slime', cost: 1200, gps: 8, body: '#ff8fd0', dark: '#b2407e', about: 'Blows goo bubbles. Pop!' },
  { id: 'lava', name: 'Lava Slime', cost: 13000, gps: 47, body: '#ff7a2e', dark: '#a52f0c', about: 'Hot goo. Do not lick.' },
  { id: 'crystal', name: 'Crystal Slime', cost: 140000, gps: 260, body: '#b27cff', dark: '#5a2fa3', about: 'Grows shiny crystals made of goo.' },
  { id: 'gold', name: 'Gold Slime', cost: 1.6e6, gps: 1400, body: '#ffd23a', dark: '#a8780a', about: 'Sparkles. Its goo is worth a lot.' },
  { id: 'frost', name: 'Frost Slime', cost: 2e7, gps: 7800, body: '#c8f4ff', dark: '#4a9ab8', about: 'Cold and wobbly, like goo ice cream.' },
  { id: 'rainbow', name: 'Rainbow Slime', cost: 3.3e8, gps: 44000, body: '#ff5d8f', dark: '#7a2a8a', about: 'Every color at once!' },
  { id: 'galaxy', name: 'Galaxy Slime', cost: 5.1e9, gps: 260000, body: '#2a1f5c', dark: '#0e0a24', about: 'Has stars inside. Came from space.' },
  { id: 'king', name: 'King Slime', cost: 7.5e10, gps: 1.6e6, body: '#4fe0b0', dark: '#1d7d5c', about: 'The biggest, bounciest slime of all. Wears a crown.' },
];

export const SLIME_BY_ID = Object.fromEntries(SLIMES.map((s) => [s.id, s])) as Record<SlimeId, SlimeInfo>;

/** Pens: each holds PEN_ROOM slimes (more with Bigger Pens). You start with one. */
export const PEN_ROOM = 10;
export const PEN_COST = 40;
export const PEN_GROWTH = 1.45;

export type MachineId = 'vacuum' | 'feeder' | 'hut' | 'press';
export interface MachineInfo { id: MachineId; name: string; icon: string; cost: number; growth: number; about: string }
export const MACHINES: MachineInfo[] = [
  { id: 'vacuum', name: 'Goo Vacuum', icon: '🌀', cost: 250, growth: 1.3, about: 'Squishes a slime for you every second.' },
  { id: 'hut', name: 'Breeding Hut', icon: '🛖', cost: 3000, growth: 1.5, about: 'Two slimes in love make a free baby slime. More huts, more babies.' },
  { id: 'press', name: 'Jelly Press', icon: '🗜️', cost: 6000, growth: 1.45, about: 'Each squish also gives 2% of your goo per second.' },
  { id: 'feeder', name: 'Snack Feeder', icon: '🍩', cost: 20000, growth: 1.4, about: 'Fed slimes make 5% more goo (it stacks).' },
];

export interface Upgrade {
  id: string;
  name: string;
  cost: number;
  about: string;
  /** Shown once this is true. */
  shows: (s: { owned: Record<SlimeId, number>; total: number }) => boolean;
}

/** Each slime gets ×2 goo at 10, 25, 50 and 100 owned. */
export const BOOST_AT = [10, 25, 50, 100];
const BOOST_MULT = [8, 40, 200, 2000];
const BOOST_WORDS = ['Shiny', 'Extra Bouncy', 'Mega', 'Ultra'];

export const UPGRADES: Upgrade[] = [
  ...SLIMES.flatMap((sl) =>
    BOOST_AT.map((n, i) => ({
      id: `${sl.id}-${i}`,
      name: `${BOOST_WORDS[i]} ${sl.name}s`,
      cost: sl.cost * BOOST_MULT[i],
      about: `${sl.name}s make 2× goo.`,
      shows: (s: { owned: Record<SlimeId, number> }) => s.owned[sl.id] >= n,
    })),
  ),
  ...[200, 8000, 400000, 3e7, 3e9].map((c, i) => ({
    id: `glove-${i}`,
    name: ['Squishy Gloves', 'Sticky Gloves', 'Power Gloves', 'Goo Gauntlets', 'Cosmic Mitts'][i],
    cost: c,
    about: 'Your squishes give 2× goo.',
    shows: (s: { total: number }) => s.total >= c / 4,
  })),
  ...[800, 60000, 5e6, 6e8].map((c, i) => ({
    id: `pen-${i}`,
    name: ['Bigger Pens', 'Huge Pens', 'Giant Pens', 'Mega Pens'][i],
    cost: c,
    about: 'Every pen holds 5 more slimes.',
    shows: (s: { total: number }) => s.total >= c / 4,
  })),
];

/** The Slime Rocket: launch your slimes to the Slime Moon for Star Jelly. */
export const ROCKET_MIN = 1e6;
export const JELLY_BONUS = 0.1;
export const jellyFor = (runTotal: number) => Math.floor(Math.sqrt(runTotal / ROCKET_MIN));

const BIG: [number, string][] = [
  [1e33, 'Dc'], [1e30, 'No'], [1e27, 'Oc'], [1e24, 'Sp'], [1e21, 'Sx'], [1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'],
];
/** 12,345 · 1.23M · 4.5B */
export function fmt(n: number, decimals = false): string {
  if (!isFinite(n)) return '∞';
  if (n < 1e6) {
    if (decimals && n < 100 && n % 1 !== 0) return n.toFixed(1);
    return Math.floor(n).toLocaleString('en-US');
  }
  for (const [v, w] of BIG) if (n >= v) return `${(n / v).toFixed(n / v < 100 ? 2 : 1).replace(/\.?0+$/, '')}${w}`;
  return Math.floor(n).toLocaleString('en-US');
}
