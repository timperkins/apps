// Cookies! Cookies!: the numbers from Tim's page. Each producer makes cookies per second; every one you buy
// makes the next one cost 5% more (compounding). Upgrades come in lines of at least 3 levels, 100 or fewer in all.

export type Kind = 'finger' | 'grandma' | 'cow' | 'mine' | 'farm' | 'planet' | 'rocket' | 'time' | 'ai';

export interface Producer {
  kind: Kind;
  name: string;
  cps: number; // cookies per second, each
  cost: number; // the first one's price
  blurb: string;
  box: { inside: string; wall: string; rim: string }; // the box's colors
}

// Costs from the page: 5, 25, 100, 705, 1095, 3560, 9900, 11400, 15665.
/** Tim: every clicker game always gives you idle income, even before you buy anything. Cookies per second. */
export const BASE_IDLE = 0.5;

export const PRODUCERS: Producer[] = [
  { kind: 'finger', name: 'C. Finger', cps: 1, cost: 5, blurb: 'Pokes cookies out of thin air.', box: { inside: '#ffe3c2', wall: '#ff9f7a', rim: '#ffd1bd' } },
  { kind: 'grandma', name: 'C. Grandma', cps: 5, cost: 25, blurb: 'Bakes with love and extra chips.', box: { inside: '#ffe0ef', wall: '#e97fb4', rim: '#ffc7e2' } },
  { kind: 'cow', name: 'C. Cow', cps: 20, cost: 100, blurb: 'Gives chocolate milk. And cookies.', box: { inside: '#dff6c9', wall: '#7cc35b', rim: '#c4ecab' } },
  { kind: 'mine', name: 'C. Mine', cps: 105, cost: 705, blurb: 'Digs up raw cookie dough.', box: { inside: '#e9ddd0', wall: '#a37b5a', rim: '#d8c3ae' } },
  { kind: 'farm', name: 'C. Farm', cps: 300, cost: 1095, blurb: 'Grows cookies on little plants.', box: { inside: '#f8efc0', wall: '#e0b33a', rim: '#f6dc8c' } },
  { kind: 'planet', name: 'C. Planet', cps: 700, cost: 3560, blurb: 'A whole world made of cookie.', box: { inside: '#d9dcff', wall: '#6f78e0', rim: '#bcc2ff' } },
  { kind: 'rocket', name: 'C. Rocket', cps: 1400, cost: 9900, blurb: 'Brings cookies back from space.', box: { inside: '#d4eeff', wall: '#4aa3e0', rim: '#addcff' } },
  { kind: 'time', name: 'C. Time Machine', cps: 7600, cost: 11400, blurb: 'Grabs cookies from tomorrow.', box: { inside: '#eadcff', wall: '#9d6ae0', rim: '#d6c0ff' } },
  { kind: 'ai', name: 'C. A.I.', cps: 9810, cost: 15665, blurb: 'Thinks very hard about cookies.', box: { inside: '#d3f7ef', wall: '#2fb9a0', rim: '#a8eedf' } },
];

export const GROWTH = 1.05;

/** Price of the next one when you already own `owned`. */
export const priceOf = (p: Producer, owned: number) => Math.ceil(p.cost * Math.pow(GROWTH, owned));

/** Price of `n` more, each 5% more than the last. */
export function priceOfMany(p: Producer, owned: number, n: number) {
  let s = 0;
  for (let k = 0; k < n; k++) s += priceOf(p, owned + k);
  return s;
}

export type UpgradeEffect =
  | { type: 'producer'; kind: Kind; mult: number; clicks?: boolean } // that producer makes `mult` times more (and clicks too)
  | { type: 'cursor'; pct: number } // clicks also give pct% of your cookies per second
  | { type: 'global'; pct: number }; // everything makes pct% more

export interface Upgrade {
  id: string;
  line: string; // which line it belongs to (a producer kind, 'cursor' or 'recipe')
  level: number; // 1-based
  name: string;
  desc: string;
  cost: number;
  effect: UpgradeEffect;
  /** What you need before it shows up in the upgrade shop. */
  need: { type: 'owned'; kind: Kind; n: number } | { type: 'clicks'; n: number } | { type: 'baked'; n: number };
}

const OWNED_NEED = [1, 5, 15, 30, 50, 80];
const COST_X = [10, 50, 500, 5000, 50000, 500000];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const NAMES: Record<Kind, string[]> = {
  finger: ['Tough Tapper', 'Triple Poke', 'Jabbing Jamboree', 'Thunder Thumb', 'Mega Pointer', 'Infinity Index'],
  grandma: ['Warm Oven Mitts', 'Secret Recipe Card', 'Rolling Pin Pro', 'Grandma Goggles', 'Bingo Night Bonus', 'Great-Great-Grandma'],
  cow: ['Chocolate Milk', 'Comfy Hay', 'Cookie Cowbell', 'Moo-sic Lessons', 'Moon Pasture', 'Super Cow Cape'],
  mine: ['Sharper Pickaxes', 'Dough Drills', 'Turbo Mine Carts', 'Chip Dynamite', 'Deep Crumb Shafts', 'Core of Cocoa'],
  farm: ['Sugar Sprinklers', 'Chip Fertilizer', 'Cookie Scarecrow', 'Bigger Tractor', 'Greenhouse Domes', 'Crop Circles'],
  planet: ['Cookie Air', 'Crumb Rings', 'Choc Moons', 'Gravity Ovens', 'Planet Bake-Off', 'Galaxy Sprinkles'],
  rocket: ['Booster Fins', 'Frosting Fuel', 'Hyper Thrusters', 'Space Delivery', 'Warp Nozzle', 'Rocket Fleet'],
  time: ["Yesterday's Cookies", "Tomorrow's Cookies", 'Dino Bakers', 'Paradox Pastry', 'Clock Crumbs', 'End-of-Time Oven'],
  ai: ['Smarter Chips', 'Neural Dough', 'Bake-o-Bots', 'Cookie Cloud', 'Quantum Crunch', 'The Big Brain'],
};

function buildUpgrades(): Upgrade[] {
  const out: Upgrade[] = [];
  for (const p of PRODUCERS) {
    const isFinger = p.kind === 'finger';
    for (let i = 0; i < 6; i++) {
      out.push({
        id: `${p.kind}-${i + 1}`,
        line: p.kind,
        level: i + 1,
        name: NAMES[p.kind][i],
        desc: isFinger ? 'All clicks and fingers give 3x cookies.' : `${p.name}s make 2x cookies.`,
        cost: p.cost * COST_X[i] * (isFinger ? 2 : 1),
        effect: { type: 'producer', kind: p.kind, mult: isFinger ? 3 : 2, clicks: isFinger },
        need: { type: 'owned', kind: p.kind, n: OWNED_NEED[i] },
      });
    }
  }
  const cursor = [
    { name: 'Lucky Click', pct: 1, n: 50, cost: 500 },
    { name: 'Crunchy Click', pct: 1, n: 250, cost: 5000 },
    { name: 'Double Crunch', pct: 2, n: 1000, cost: 60000 },
    { name: 'Cookie Comet Click', pct: 2, n: 3000, cost: 800000 },
    { name: 'Big Bang Click', pct: 4, n: 8000, cost: 12000000 },
  ];
  cursor.forEach((c, i) =>
    out.push({
      id: `cursor-${i + 1}`,
      line: 'cursor',
      level: i + 1,
      name: c.name,
      desc: `Clicking the big cookie also gives ${c.pct}% of your cookies per second.`,
      cost: c.cost,
      effect: { type: 'cursor', pct: c.pct },
      need: { type: 'clicks', n: c.n },
    }),
  );
  const recipe = [
    { name: 'Vanilla Recipe', pct: 10, n: 1000, cost: 2500 },
    { name: 'Butter Recipe', pct: 15, n: 100000, cost: 250000 },
    { name: 'Caramel Recipe', pct: 20, n: 10000000, cost: 25000000 },
    { name: 'Rainbow Recipe', pct: 25, n: 1e9, cost: 2.5e9 },
    { name: 'Cosmic Recipe', pct: 30, n: 1e11, cost: 2.5e11 },
  ];
  recipe.forEach((c, i) =>
    out.push({
      id: `recipe-${i + 1}`,
      line: 'recipe',
      level: i + 1,
      name: c.name,
      desc: `Everything makes ${c.pct}% more cookies.`,
      cost: c.cost,
      effect: { type: 'global', pct: c.pct },
      need: { type: 'baked', n: c.n },
    }),
  );
  return out;
}

export const UPGRADES = buildUpgrades(); // 9 × 6 + 5 + 5 = 64
export const roman = (n: number) => ROMAN[n - 1] ?? String(n);

const BIG = [
  [1e33, 'decillion'],
  [1e30, 'nonillion'],
  [1e27, 'octillion'],
  [1e24, 'septillion'],
  [1e21, 'sextillion'],
  [1e18, 'quintillion'],
  [1e15, 'quadrillion'],
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
] as const;

/** 12,345 · 1.23 million · 4.5 billion */
export function fmt(n: number, decimals = false): string {
  if (!isFinite(n)) return '∞';
  if (n < 1e6) {
    if (decimals && n < 100 && n % 1 !== 0) return n.toFixed(1);
    return Math.floor(n).toLocaleString('en-US');
  }
  for (const [v, w] of BIG) if (n >= v) return `${(n / v).toFixed(n / v < 100 ? 2 : 1).replace(/\.?0+$/, '')} ${w}`;
  return Math.floor(n).toLocaleString('en-US');
}
