// Lavalanche numbers: what you can buy, what it makes, and what it costs.
// Costs go up by COST_GROWTH for every one you already own, so the next one is always a bit dearer.

export const COST_GROWTH = 1.15;

export type WorkerId =
  | 'salamander' | 'bucket' | 'pump' | 'pipe' | 'golem' | 'forge' | 'dragon' | 'engine' | 'drill' | 'sun';

export interface WorkerInfo {
  id: WorkerId;
  name: string;
  icon: string;
  /** Lava per second for one of them, before upgrades. */
  lps: number;
  /** Price of the first one. */
  cost: number;
  blurb: string;
}

export const WORKERS: WorkerInfo[] = [
  { id: 'salamander', name: 'Scoop Salamander', icon: '🦎', lps: 0.4, cost: 15, blurb: 'A little lizard with a tiny spoon.' },
  { id: 'bucket', name: 'Bucket Brigade', icon: '🪣', lps: 2, cost: 100, blurb: 'Fire-proof friends passing buckets.' },
  { id: 'pump', name: 'Magma Pump', icon: '⛽', lps: 16, cost: 1_100, blurb: 'Glug glug glug.' },
  { id: 'pipe', name: 'Lava Pipeline', icon: '🛢️', lps: 94, cost: 12_000, blurb: 'Pipes straight into the crater.' },
  { id: 'golem', name: 'Fire Golem', icon: '🗿', lps: 520, cost: 130_000, blurb: 'Rock giants that carry lava in their hands.' },
  { id: 'forge', name: 'Obsidian Forge', icon: '🔨', lps: 2_800, cost: 1_400_000, blurb: 'Bang! Bang! Melts rocks back into lava.' },
  { id: 'dragon', name: 'Lava Dragon', icon: '🐉', lps: 15_600, cost: 20_000_000, blurb: 'Breathes lava instead of fire.' },
  { id: 'engine', name: 'Eruption Engine', icon: '🚀', lps: 88_000, cost: 330_000_000, blurb: 'Makes the volcano erupt on a timer.' },
  { id: 'drill', name: 'Core Drill', icon: '⛏️', lps: 520_000, cost: 5_100_000_000, blurb: 'Drills all the way to the middle of the planet.' },
  { id: 'sun', name: 'Sun Furnace', icon: '☀️', lps: 3_200_000, cost: 75_000_000_000, blurb: 'Borrows a little bit of the sun.' },
];

export const WORKER_IDS = WORKERS.map((w) => w.id);
export const WORKER_INFO = Object.fromEntries(WORKERS.map((w) => [w.id, w])) as Record<WorkerId, WorkerInfo>;

export type UpgradeEffect =
  | { kind: 'worker'; worker: WorkerId; mult: number }
  | { kind: 'click'; mult: number }
  | { kind: 'clickPct'; pct: number }
  | { kind: 'all'; mult: number };

export interface UpgradeInfo {
  id: string;
  name: string;
  icon: string;
  cost: number;
  desc: string;
  effect: UpgradeEffect;
  /** Shows up in the shop once this is true. */
  unlock: { worker: WorkerId; owned: number } | { lifetime: number } | { clicks: number };
}

// Every worker gets ×2 upgrades when you own 1, 10, 25, 50 and 100 of them.
const TIERS: { owned: number; costMult: number; word: string }[] = [
  { owned: 1, costMult: 10, word: 'Hot' },
  { owned: 10, costMult: 50, word: 'Hotter' },
  { owned: 25, costMult: 500, word: 'Blazing' },
  { owned: 50, costMult: 50_000, word: 'Molten' },
  { owned: 100, costMult: 5_000_000, word: 'Super-Molten' },
];

const workerUpgrades: UpgradeInfo[] = WORKERS.flatMap((w) =>
  TIERS.map((t, i) => ({
    id: `${w.id}-${i}`,
    name: `${t.word} ${w.name}s`,
    icon: w.icon,
    cost: w.cost * t.costMult,
    desc: `${w.name}s make twice as much lava.`,
    effect: { kind: 'worker', worker: w.id, mult: 2 } as UpgradeEffect,
    unlock: { worker: w.id, owned: t.owned },
  })),
);

const clickUpgrades: UpgradeInfo[] = [
  { id: 'click-0', name: 'Oven Mitts', icon: '🧤', cost: 100, desc: 'Each scoop gets twice as much lava.', effect: { kind: 'click', mult: 2 }, unlock: { clicks: 10 } },
  { id: 'click-1', name: 'Steel Ladle', icon: '🥄', cost: 500, desc: 'Each scoop gets twice as much lava.', effect: { kind: 'click', mult: 2 }, unlock: { clicks: 100 } },
  { id: 'click-2', name: 'Lava Shovel', icon: '🪏', cost: 10_000, desc: 'Each scoop gets twice as much lava.', effect: { kind: 'click', mult: 2 }, unlock: { clicks: 400 } },
  { id: 'hot-0', name: 'Hot Hands', icon: '🔥', cost: 50_000, desc: 'Each scoop also gets 1% of your lava per second.', effect: { kind: 'clickPct', pct: 0.01 }, unlock: { lifetime: 20_000 } },
  { id: 'hot-1', name: 'Hotter Hands', icon: '🔥', cost: 5_000_000, desc: 'Each scoop gets another 2% of your lava per second.', effect: { kind: 'clickPct', pct: 0.02 }, unlock: { lifetime: 2_000_000 } },
  { id: 'hot-2', name: 'Volcano Hands', icon: '🌋', cost: 500_000_000, desc: 'Each scoop gets another 3% of your lava per second.', effect: { kind: 'clickPct', pct: 0.03 }, unlock: { lifetime: 200_000_000 } },
  { id: 'hot-3', name: 'Sun Hands', icon: '🌞', cost: 50_000_000_000, desc: 'Each scoop gets another 4% of your lava per second.', effect: { kind: 'clickPct', pct: 0.04 }, unlock: { lifetime: 20_000_000_000 } },
];

const allUpgrades: UpgradeInfo[] = [
  { id: 'all-0', name: 'Spicy Rocks', icon: '🌶️', cost: 1_000_000, desc: 'Everything makes 10% more lava.', effect: { kind: 'all', mult: 1.1 }, unlock: { lifetime: 300_000 } },
  { id: 'all-1', name: 'Thicker Crust', icon: '🥧', cost: 100_000_000, desc: 'Everything makes 20% more lava.', effect: { kind: 'all', mult: 1.2 }, unlock: { lifetime: 30_000_000 } },
  { id: 'all-2', name: 'Magma Ocean', icon: '🌊', cost: 10_000_000_000, desc: 'Everything makes 30% more lava.', effect: { kind: 'all', mult: 1.3 }, unlock: { lifetime: 3_000_000_000 } },
  { id: 'all-3', name: 'Planet Heart', icon: '❤️‍🔥', cost: 1_000_000_000_000, desc: 'Everything makes 50% more lava.', effect: { kind: 'all', mult: 1.5 }, unlock: { lifetime: 300_000_000_000 } },
];

export const UPGRADES: UpgradeInfo[] = [...clickUpgrades, ...allUpgrades, ...workerUpgrades].sort((a, b) => a.cost - b.cost);
export const UPGRADE_INFO = Object.fromEntries(UPGRADES.map((u) => [u.id, u])) as Record<string, UpgradeInfo>;

/** A Mega Eruption needs this much lava made in this run. */
export const ERUPT_MIN = 100_000_000;
/** Every obsidian makes everything 2% faster. */
export const OBSIDIAN_BONUS = 0.02;

/** Perks you keep forever once you have collected enough obsidian (they are never spent). */
export interface Perk { id: string; name: string; icon: string; need: number; desc: string }
export const PERKS: Perk[] = [
  { id: 'warm', name: 'Warm Start', icon: '🧯', need: 3, desc: 'Start every run with 10 Scoop Salamanders and 5 Bucket Brigades.' },
  { id: 'magnet', name: 'Bomb Magnet', icon: '🧲', need: 8, desc: 'Lava bombs fly by twice as often.' },
  { id: 'fingers', name: 'Lava Fingers', icon: '🖐️', need: 20, desc: 'The volcano gets scooped 5 times a second by itself.' },
  { id: 'nap', name: 'Never Cools', icon: '🛌', need: 50, desc: 'Get all your lava while the game is closed (up to 24 hours).' },
  { id: 'pump', name: 'Mega Pumps', icon: '⚡', need: 120, desc: 'Start every run with 10 Magma Pumps.' },
];

/** What the volcano is called as your lava-per-second grows. */
/** Tim: every clicker game always gives you idle income, even before you buy anything. Lava per second. */
export const BASE_IDLE = 0.2;

export const STAGES: { lps: number; name: string }[] = [
  { lps: 0, name: 'Warm Hill' },
  { lps: 10, name: 'Smoky Mountain' },
  { lps: 200, name: 'Bubbly Volcano' },
  { lps: 5_000, name: 'Big Volcano' },
  { lps: 100_000, name: 'Super Volcano' },
  { lps: 3_000_000, name: 'Mega Volcano' },
  { lps: 100_000_000, name: 'Planet Burner' },
  { lps: 5_000_000_000, name: 'Lavalanche!' },
];

/** Lava bombs: fly across now and then; catch one for a prize. */
export const BOMB_MIN_GAP = 50;
export const BOMB_MAX_GAP = 110;
export const FRENZY_SECONDS = 30;
export const FRENZY_MULT = 7;
