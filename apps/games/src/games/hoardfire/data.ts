// Hoardfire: the numbers. Dragons gather gold every second; each one you hatch makes the next of that kind
// cost 15% more. Upgrades multiply dragons, claws (clicks) or the whole hoard. Moving to a new mountain
// resets the run for Ancient Scales, which make everything give more forever.

export interface Dragon {
  id: string;
  name: string;
  gps: number; // gold per second, each
  cost: number; // the first one's price
  blurb: string;
  body: string;
  belly: string;
  wing: string;
  size: number; // how big it flies in the cave (1 = hatchling)
}

export const DRAGONS: Dragon[] = [
  { id: 'hatch', name: 'Hatchling', gps: 0.5, cost: 15, blurb: 'Tiny, clumsy, loves shiny pebbles.', body: '#7ed957', belly: '#e8ffb0', wing: '#4caf50', size: 0.55 },
  { id: 'drake', name: 'Cave Drake', gps: 4, cost: 120, blurb: 'Sniffs out gold in the dark.', body: '#a07a52', belly: '#f3d9a4', wing: '#6e4f33', size: 0.7 },
  { id: 'ember', name: 'Ember Wyvern', gps: 25, cost: 1100, blurb: 'Melts rocks to find the nuggets inside.', body: '#ff6a2b', belly: '#ffd27a', wing: '#c2341a', size: 0.8 },
  { id: 'frost', name: 'Frost Wyrm', gps: 140, cost: 12000, blurb: 'Freezes rivers and picks up the gold at the bottom.', body: '#7fd7ff', belly: '#eafaff', wing: '#3f8fd9', size: 0.9 },
  { id: 'storm', name: 'Storm Dragon', gps: 800, cost: 130000, blurb: 'Zaps clouds until coins rain down.', body: '#6c63ff', belly: '#d7d4ff', wing: '#3b33b8', size: 1 },
  { id: 'crystal', name: 'Crystal Dragon', gps: 4500, cost: 1.4e6, blurb: 'Its scales are made of gems. It sheds a lot.', body: '#ff7ad9', belly: '#ffe0f6', wing: '#b83ea0', size: 1.05 },
  { id: 'shadow', name: 'Shadow Dragon', gps: 26000, cost: 2e7, blurb: 'Sneaks into castles and takes the treasure.', body: '#3d3550', belly: '#8e7fb0', wing: '#1e1a2b', size: 1.15 },
  { id: 'sun', name: 'Sun Dragon', gps: 160000, cost: 3.3e8, blurb: 'Turns sunlight into solid gold.', body: '#ffd23a', belly: '#fff6c2', wing: '#f29a1a', size: 1.25 },
  { id: 'elder', name: 'Elder Dragon', gps: 1e6, cost: 5.1e9, blurb: 'Older than the mountains. Knows where ALL the gold is.', body: '#c23b4e', belly: '#ffcf9e', wing: '#7a1f2e', size: 1.4 },
  { id: 'ocean', name: 'Deep Sea Dragon', gps: 6.5e6, cost: 7.5e10, blurb: 'Brings up sunken pirate ships, one bite at a time.', body: '#12a59a', belly: '#c9fff0', wing: '#0b5f7d', size: 1.46 },
  { id: 'rainbow', name: 'Rainbow Dragon', gps: 4.3e7, cost: 1e12, blurb: 'There really is gold at the end of the rainbow. It ate it.', body: '#ff4fa0', belly: '#fff27a', wing: '#36c8ff', size: 1.52 },
  { id: 'galaxy', name: 'Galaxy Dragon', gps: 2.9e8, cost: 1.4e13, blurb: 'So big it wears a planet as a ring.', body: '#4a2fd0', belly: '#ff9df5', wing: '#140a4a', size: 1.6 },
];

export const GROWTH = 1.15;

/** Tim: every clicker game always gives you idle income, even before you buy anything. Gold per second. */
export const BASE_IDLE = 0.2;

export const priceOf = (d: Dragon, owned: number) => Math.ceil(d.cost * Math.pow(GROWTH, owned));

/** Price of `n` more, each 15% more than the last. */
export const priceOfMany = (d: Dragon, owned: number, n: number) =>
  n <= 0 ? 0 : Math.ceil((d.cost * Math.pow(GROWTH, owned) * (Math.pow(GROWTH, n) - 1)) / (GROWTH - 1));

/** How many more you can afford with `gold` (the shift-click buy). */
export function maxAffordable(d: Dragon, owned: number, gold: number) {
  const first = d.cost * Math.pow(GROWTH, owned);
  if (gold < first) return 0;
  let n = Math.floor(Math.log((gold * (GROWTH - 1)) / first + 1) / Math.log(GROWTH));
  while (n > 0 && priceOfMany(d, owned, n) > gold) n--;
  while (priceOfMany(d, owned, n + 1) <= gold) n++;
  return n;
}

export type Effect =
  | { t: 'dragon'; id: string; mult: number }
  | { t: 'click'; mult: number }
  | { t: 'clickPct'; pct: number } // clicks also give pct% of gold per second
  | { t: 'global'; pct: number }
  | { t: 'chest' }; // treasure chests come twice as often

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  cost: number;
  effect: Effect;
  need: { t: 'owned'; id: string; n: number } | { t: 'clicks'; n: number } | { t: 'earned'; n: number };
  icon: string;
}

const OWNED_NEED = [1, 10, 25, 50, 100];
const COST_X = [10, 60, 600, 8000, 120000];
const DRAGON_UP_NAMES: Record<string, string[]> = {
  hatch: ['Warm Nest', 'Shiny Pebbles', 'Baby Roar', 'Hatchling Gang', 'Pocket Dragons'],
  drake: ['Night Eyes', 'Stone Sniffer', 'Tunnel Claws', 'Drake Pack', 'Deep Diggers'],
  ember: ['Hot Breath', 'Lava Bath', 'Melt-o-Matic', 'Fire Tornado', 'Volcano Home'],
  frost: ['Icicle Fangs', 'Snow Goggles', 'Frozen River', 'Blizzard Wings', 'Glacier Hoard'],
  storm: ['Spark Horns', 'Thunder Clap', 'Lightning Net', 'Hurricane Loop', 'Storm Crown'],
  crystal: ['Polished Scales', 'Gem Sneeze', 'Rainbow Shine', 'Diamond Tail', 'Crystal Cave'],
  shadow: ['Quiet Wings', 'Sneaky Smile', 'Lock Picker', 'Castle Map', 'Midnight Raid'],
  sun: ['Golden Glow', 'Sunbeam Breath', 'Solar Wings', 'Dawn Flight', 'Second Sun'],
  elder: ['Ancient Wisdom', 'Old Map', 'Mountain Memory', 'Elder Council', 'Dragon Legend'],
  ocean: ['Bubble Breath', 'Pirate Map', 'Whale Friends', 'Tidal Wings', 'Sunken City'],
  rainbow: ['Pot of Gold', 'Color Roar', 'Double Rainbow', 'Prism Scales', 'Sky Bridge'],
  galaxy: ['Star Snacks', 'Comet Tail', 'Moon Nest', 'Black Hole Purse', 'Whole Universe'],
};

function build(): Upgrade[] {
  const out: Upgrade[] = [];
  for (const d of DRAGONS) {
    for (let i = 0; i < OWNED_NEED.length; i++) {
      out.push({
        id: `${d.id}-${i + 1}`,
        name: DRAGON_UP_NAMES[d.id][i],
        desc: `${d.name}s gather 2× gold.`,
        cost: d.cost * COST_X[i],
        effect: { t: 'dragon', id: d.id, mult: 2 },
        need: { t: 'owned', id: d.id, n: OWNED_NEED[i] },
        icon: d.id,
      });
    }
  }
  const claws: [string, number, number, Effect][] = [
    ['Sharp Claws', 10, 100, { t: 'click', mult: 2 }],
    ['Golden Talons', 100, 600, { t: 'click', mult: 2 }],
    ['Dragon Fist', 400, 12000, { t: 'clickPct', pct: 1 }],
    ['Mega Grab', 1000, 1.5e6, { t: 'clickPct', pct: 2 }],
    ['Hoard Slam', 2500, 2e8, { t: 'clickPct', pct: 3 }],
    ['Claw of Kings', 6000, 5e10, { t: 'clickPct', pct: 4 }],
  ];
  claws.forEach(([name, n, cost, effect], i) =>
    out.push({
      id: `claw-${i + 1}`,
      name,
      desc: effect.t === 'click' ? 'Your taps grab 2× gold.' : `Taps also grab ${(effect as { pct: number }).pct}% of your gold per second.`,
      cost,
      effect,
      need: { t: 'clicks', n },
      icon: 'claw',
    }),
  );
  const hoard: [string, number, number][] = [
    ['Torch Light', 5000, 10],
    ['Treasure Map Room', 5e5, 15],
    ['Royal Vault', 5e7, 20],
    ['Mountain of Gold', 5e9, 25],
    ['Hoard of Legends', 5e11, 30],
    ['Endless Hoard', 5e13, 40],
  ];
  hoard.forEach(([name, n, pct], i) =>
    out.push({ id: `hoard-${i + 1}`, name, desc: `All dragons gather ${pct}% more.`, cost: n * 2, effect: { t: 'global', pct }, need: { t: 'earned', n }, icon: 'hoard' }),
  );
  out.push({ id: 'map', name: 'Treasure Map', desc: 'Treasure chests fly by twice as often.', cost: 25000, effect: { t: 'chest' }, need: { t: 'earned', n: 10000 }, icon: 'chest' });
  return out;
}

export const UPGRADES = build();

/** Each Ancient Scale makes everything give this much more. */
export const SCALE_BONUS = 0.05;
/** Scales you'd have after earning `lifetime` gold in all runs (the new-mountain reward). */
export const scalesFor = (lifetime: number) => Math.floor(Math.sqrt(lifetime / 1e6));
/** Earning this much gold in total wins the game. */
export const WIN_GOLD = 1e12;

const SUFFIX = ['', '', ' million', ' billion', ' trillion', ' quadrillion', ' quintillion', ' sextillion', ' septillion', ' octillion', ' nonillion', ' decillion'];
const SHORT = ['', '', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** 1,234 · 12.3 million · or 12.3M with `short`. Small fractions show one decimal. */
export function fmt(n: number, short = false): string {
  if (!isFinite(n)) return '∞';
  if (n < 10 && n % 1 !== 0) return n.toFixed(1);
  if (n < 1e6) return Math.floor(n).toLocaleString('en-US');
  const k = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, k);
  return (v >= 100 ? v.toFixed(1) : v.toFixed(2)) + (short ? SHORT[k] : SUFFIX[k]);
}
