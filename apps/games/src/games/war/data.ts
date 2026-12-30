// War: every number in the game (no DOM). From Tim's message: buy extractors for money, buy lines of soldiers
// that each spawn a soldier every few seconds, grow your castle, put up crossbow towers that turn into cannons and
// rail guns, and make your own hero stronger (a horse, armor, more damage, faster).

export interface UnitDef {
  key: string; name: string; icon: string; blurb: string;
  /** Price of a new line of this soldier. */
  cost: number;
  /** Seconds between soldiers at line level 1. */
  every: number;
  hp: number; dmg: number; range: number; speed: number; cd: number;
  splash?: number;
  /** Castle level needed. */
  castle: number;
  r: number;
  fly?: boolean;
  /** Giants only hit buildings; assassins go for heroes and ranged soldiers first. */
  likes?: 'buildings' | 'soft';
  /** How much army space one soldier takes (1 if not given). */
  space?: number;
  /** Walk in packs of this many from the start, instead of one by one. */
  pack?: number;
  /** For minis: the key of the soldier this is a small version of. */
  mini?: string;
  /** Deals double damage to these soldiers. */
  strong?: string[];
  /** How much of a mage's blast gets through (1 if not given). */
  magic?: number;
  /** Gold for beating one (otherwise it comes from the price). */
  bounty?: number;
  /** Ranged shot look. */
  shot?: 'arrow' | 'orb' | 'fire' | 'rock';
}

const TROOPS: UnitDef[] = [
  { key: 'dwarf', name: 'Dwarf', icon: '🧔', blurb: 'Small and quick to make. Comes every 2.5 seconds.', cost: 60, every: 2.5, hp: 42, dmg: 5, range: 6, speed: 58, cd: 0.7, castle: 1, r: 7 },
  { key: 'tiny', name: 'Tiny Dwarf', icon: '👷', blurb: '10 fit in one army space. Weak, but hits giants and mages twice as hard and shrugs off mage blasts.', cost: 200, every: 0.1, hp: 3, dmg: 0.2, range: 6, speed: 60, cd: 0.6, castle: 1, r: 5, space: 0.1, pack: 10, strong: ['giant', 'mage'], magic: 0.025, bounty: 0.2 },
  { key: 'warrior', name: 'Warrior', icon: '⚔️', blurb: 'The default soldier: sword and shield.', cost: 100, every: 5, hp: 115, dmg: 12, range: 6, speed: 50, cd: 0.95, castle: 1, r: 9 },
  { key: 'archer', name: 'Archer', icon: '🏹', blurb: 'Shoots from far away. Can hit dragons.', cost: 150, every: 6, hp: 55, dmg: 10, range: 165, speed: 48, cd: 1.1, castle: 1, r: 8, shot: 'arrow' },
  { key: 'mage', name: 'Mage', icon: '🧙', blurb: 'Magic blasts that hit a whole group.', cost: 260, every: 8, hp: 70, dmg: 18, range: 145, speed: 44, cd: 1.6, splash: 45, castle: 2, r: 8, shot: 'orb' },
  { key: 'knight', name: 'Knight', icon: '🏇', blurb: 'Tough and fast on horseback.', cost: 380, every: 9, hp: 260, dmg: 19, range: 8, speed: 88, cd: 1.0, castle: 2, r: 12 },
  { key: 'assassin', name: 'Assassin', icon: '🥷', blurb: 'Sneaks past soldiers to hunt heroes and archers.', cost: 450, every: 7, hp: 85, dmg: 42, range: 6, speed: 98, cd: 0.85, castle: 3, r: 8, likes: 'soft' },
  { key: 'giant', name: 'Giant', icon: '🗿', blurb: 'Huge and slow. Only smashes towers and castles.', cost: 750, every: 16, hp: 1050, dmg: 60, range: 12, speed: 30, cd: 2.0, splash: 35, castle: 3, r: 20, likes: 'buildings' },
  { key: 'dragon', name: 'Dragon', icon: '🐉', blurb: 'Flies over everything and breathes fire. Soldiers’ swords can’t reach it.', cost: 1600, every: 26, hp: 1350, dmg: 34, range: 115, speed: 62, cd: 1.3, splash: 55, castle: 4, r: 22, fly: true, shot: 'fire' },
];

/** Tim: "make a mini version of every troop in war (spawns 25* faster)". */
export const MINI_FAST = 25;
/**
 * A soldier's mini: 25 times faster, and ten of them walk as a pack in one space. A mini hits for 1/25, so a line of
 * them hits as hard as the normal line, but each one falls easily and explosions beat whole packs. The tiny dwarf is
 * the dwarf's mini: it already comes 25 times faster.
 */
const miniOf = (d: UnitDef): UnitDef => ({
  ...d, key: `mini-${d.key}`, mini: d.key, name: `Mini ${d.name}`,
  blurb: `${MINI_FAST} times faster than a ${d.name.toLowerCase()}, but small and weak. 10 fit in one army space.`,
  cost: d.cost * 3, every: d.every / MINI_FAST, hp: d.hp / 14, dmg: d.dmg / MINI_FAST, speed: Math.round(d.speed * 1.1),
  splash: d.splash && Math.round(d.splash * 0.7), r: d.r * 0.45, space: 0.1, pack: 10, bounty: (Math.round(d.cost * 0.06) + 1) / MINI_FAST,
});
/** Every soldier, each with its mini right after it. */
export const UNITS: UnitDef[] = TROOPS.flatMap((d) => (d.key === 'dwarf' || d.key === 'tiny' ? [d] : [d, miniOf(d)]));
/** What a soldier is, big or mini: a mini mage is a mage. */
export const kindOf = (d: UnitDef) => d.mini ?? d.key;

/** Army space taken by `n` soldiers of a kind: ten tiny dwarfs fill one space. */
export const spaceOf = (k: number, n: number) => n * (UNITS[k].space ?? 1);

export const LINE_MAX = 5;
/** How much faster a line makes soldiers at each level. */
export const LINE_SPEED = [1, 0.8, 0.65, 0.52, 0.42];
export const lineStat = (lvl: number) => 1 + 0.2 * (lvl - 1);
export const lineUpCost = (k: number, lvl: number) => Math.round(UNITS[k].cost * 0.9 * lvl);
/** Tim: "you can have 1000000000000009000000000000 room for troops". Army space for one player. */
export const ARMY_MAX = 1_000_000_000_000_009_000_000_000_000;
/** The same, to show: a number this long isn't exact, so it's written out. */
export const ARMY_MAX_TEXT = '1,000,000,000,000,009,000,000,000,000';
/** Big numbers, short: 12k, 3.4M, 5.6B, 7.8T. */
export function short(n: number) {
  for (const [v, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']] as const) if (n >= v) return `${(n / v).toFixed(1)}${s}`;
  return n >= 10000 ? `${Math.round(n / 1000)}k` : String(Math.floor(n));
}
/**
 * So a giant army still runs smoothly (and fits down the wire to friends), each player only has this many soldiers
 * walking around on their own. Past it, new soldiers join a squad of the same kind waiting at the flag: a squad of 12
 * warriors counts as 12, hits 12 times as hard and has 12 warriors' health.
 */
export const squadLimit = (players: number) => Math.max(60, Math.min(150, Math.floor(450 / Math.max(1, players))));
/** How close soldiers stand: 1 is side by side, smaller is more crammed. */
export const CRAM = 0.65;
/** An explosion (or a rail gun beam) hits everyone it lands on: up to this many soldiers of each squad it touches. */
export const BLAST_HITS = 10;
export const BARRACKS_MAX = 5;
export const BARRACKS_COST = [700, 1500, 2800, 4500, 7000];
/** Barracks train soldiers faster: every line sends them out 12% quicker per level. */
export const barracksSpeed = (lvl: number) => 1 / (1 + 0.12 * lvl);
/** The blacksmith: better weapons and armor for every soldier, as many levels as you can pay for. */
export const smithCost = (lvl: number) => Math.round(350 * 1.32 ** lvl);
export const SMITH_STEP = 0.12;
/** Reinforcements: 6 of your best soldiers right away. */
export const REINFORCE_N = 6, REINFORCE_CD = 30;
export const reinforceCost = (times: number) => 500 + 300 * times;

// ---------- money ----------
export const START_GOLD = 250;
export const BASE_INCOME = 4;
export const EXT_INCOME = 1.5;
export const extCost = (n: number) => Math.round(50 * 1.12 ** n);
export const DRILL_MAX = 5;
export const DRILL_COST = [300, 700, 1500, 3000, 6000];
export const drillMult = (lvl: number) => 1 + 0.35 * lvl;

// ---------- castle ----------
export const CASTLE_MAX = 5;
export const CASTLE_HP = [3000, 4200, 5800, 8000, 11000];
/** Price to reach the next level (from level 1). */
export const CASTLE_COST = [450, 1300, 3200, 7000];
export const CASTLE_NAMES = ['Keep', 'Stone Castle', 'Great Castle', 'Fortress', 'Citadel'];
export const towerSlots = (lvl: number) => lvl + 1;
export const REPAIR_CD = 25;
export const repairCost = (lvl: number) => 120 + 80 * lvl;

// ---------- towers ----------
export interface TowerDef { name: string; icon: string; blurb: string; cost: number; dmg: number; range: number; cd: number; splash?: number; chain?: number; pierce?: boolean; hp: number; castle: number }
export const TOWERS: TowerDef[] = [
  { name: 'Crossbow Tower', icon: '🏹', blurb: 'Quick bolts at anything close.', cost: 180, dmg: 12, range: 230, cd: 0.8, hp: 700, castle: 1 },
  { name: 'Ballista', icon: '🎯', blurb: 'Giant bolts that hit hard.', cost: 350, dmg: 28, range: 265, cd: 1.0, hp: 950, castle: 2 },
  { name: 'Cannon', icon: '💣', blurb: 'Cannonballs blow up whole groups.', cost: 800, dmg: 60, range: 255, cd: 1.8, splash: 55, hp: 1250, castle: 3 },
  { name: 'Tesla Coil', icon: '⚡', blurb: 'Lightning jumps between 4 enemies.', cost: 1700, dmg: 42, range: 245, cd: 1.0, chain: 4, hp: 1600, castle: 4 },
  { name: 'Rail Gun', icon: '🔫', blurb: 'A beam that goes through everything in a line.', cost: 3500, dmg: 320, range: 430, cd: 2.8, pierce: true, hp: 2100, castle: 5 },
];

// ---------- hero ----------
export const HERO_HP = 320, HERO_DMG = 22, HERO_CD = 0.7, HERO_RANGE = 10;
export const HERO_STATS = [
  { key: 'sword', name: 'Sword', icon: '🗡️', blurb: 'More damage' },
  { key: 'armor', name: 'Armor', icon: '🛡️', blurb: 'More health, less damage taken' },
  { key: 'mount', name: 'Mount', icon: '🐎', blurb: 'Ride faster' },
  { key: 'train', name: 'Training', icon: '💪', blurb: 'Attack faster' },
] as const;
export const HERO_MAX = 5;
export const heroCost = (stat: number, lvl: number) => Math.round([140, 140, 160, 150][stat] * (lvl + 1) ** 1.65);
export const MOUNTS = [
  { name: 'On foot', icon: '', speed: 115 },
  { name: 'Pony', icon: '🐴', speed: 160 },
  { name: 'Horse', icon: '🐎', speed: 195 },
  { name: 'Warhorse', icon: '🐎', speed: 225 },
  { name: 'Armored Warhorse', icon: '🐎', speed: 250 },
  { name: 'Griffin', icon: '🦅', speed: 290 },
];
export const SWORDS = ['Sword', 'Steel Sword', 'Broadsword', 'Flame Sword', 'Thunder Blade', 'Legend Blade'];
export const ARMORS = ['Cloth', 'Leather', 'Chainmail', 'Plate', 'Gold Plate', 'Dragon Armor'];
/** Your army gathers in front of the castle and charges together every WAVE seconds (or when you say). */
export const WAVE = 22;
export const CRY_CD = 28, CRY_TIME = 6, CRY_R = 280;

// ---------- the match ----------
export const MAX_PLAYERS = 5;
/** Tim: "cracks take 12 hours". Castles start to crack and crumble this many seconds in. */
export const OVERTIME = 12 * 60 * 60;
/** Comeback gold: from this many seconds in, digging under `start` of the leader's gold pays `pay` times, until you reach `stop`. */
export const COMEBACK = { from: 60, start: 0.6, stop: 0.75, pay: 1.4 };
export const THEMES = [
  { name: 'Meadow', ground: '#6fae4f', dark: '#5c9842', road: '#c8a86b', deco: ['🌳', '🌲', '🌼', '🪨'] },
  { name: 'Desert', ground: '#e3c27a', dark: '#d3ae62', road: '#b88d4a', deco: ['🌵', '🪨', '🌴', '🦴'] },
  { name: 'Snow', ground: '#e8f0f6', dark: '#d2e0ea', road: '#a9b4bf', deco: ['🌲', '⛄', '🪨', '❄️'] },
  { name: 'Volcano', ground: '#5a4a46', dark: '#4a3b38', road: '#8a4a32', deco: ['🌋', '🪨', '🔥', '🦴'] },
  { name: 'Swamp', ground: '#5b7a4a', dark: '#4b6a3c', road: '#7a6a44', deco: ['🍄', '🌿', '🪵', '🐸'] },
];
export const BOT_NAMES = ['Sir Grumble', 'Lady Ironfist', 'Baron Bork', 'Queen Pebble', 'Duke Wobble', 'Count Clank', 'Lord Muffin', 'Dame Thunder', 'King Pickle', 'Earl Snort'];
export const EMBLEMS = ['🦁', '🐺', '🦅', '🐻', '🐍', '🦂', '🐗', '🦈'];
export const DIFFS = [
  { name: 'Easy', income: 0.75, think: 2.4 },
  { name: 'Normal', income: 1, think: 1.4 },
  { name: 'Hard', income: 1.3, think: 0.8 },
];

/** Banners: a small boost you pick before a match, unlocked by War Rank. */
export const BANNERS = [
  { name: 'Plain', icon: '🏳️', blurb: 'No boost.', rank: 0 },
  { name: 'Merchant', icon: '💰', blurb: 'Start with 250 more gold.', rank: 1 },
  { name: 'Miner', icon: '⛏️', blurb: 'Extractors cost 10% less.', rank: 2 },
  { name: 'Stone', icon: '🧱', blurb: 'Castle has 15% more health.', rank: 3 },
  { name: 'Warlord', icon: '⚔️', blurb: 'Soldiers do 10% more damage.', rank: 4 },
  { name: 'Rider', icon: '🐴', blurb: 'Your hero starts on a pony.', rank: 5 },
  { name: 'Sharpshooter', icon: '🎯', blurb: 'Towers reach 20% further.', rank: 6 },
  { name: 'Arcane', icon: '🔮', blurb: 'Mages and dragons come 20% faster.', rank: 7 },
];

export const RANKS = ['Recruit', 'Soldier', 'Sergeant', 'Captain', 'Knight', 'Baron', 'Lord', 'Duke', 'King', 'Emperor', 'Legend'];
export const rankXp = (r: number) => Math.round(400 * r ** 1.6);
export function rankOf(xp: number) { let r = 0; while (r < RANKS.length - 1 && xp >= rankXp(r + 1)) r++; return r; }

export const ACHIEVEMENTS = [
  { key: 'first-win', icon: '🏆', name: 'First Victory', blurb: 'Win a war.' },
  { key: 'win-4', icon: '👑', name: 'King of the Hill', blurb: 'Win a war against 4 opponents.' },
  { key: 'win-hard', icon: '🔥', name: 'Tough Crowd', blurb: 'Win against Hard bots.' },
  { key: 'castle', icon: '💥', name: 'Castle Crusher', blurb: 'Destroy a castle.' },
  { key: 'ext-20', icon: '⛏️', name: 'Gold Mine', blurb: 'Own 20 extractors.' },
  { key: 'ext-50', icon: '🏭', name: 'Industrial', blurb: 'Own 50 extractors.' },
  { key: 'rail', icon: '🔫', name: 'Rail Gunner', blurb: 'Build a Rail Gun.' },
  { key: 'dragon', icon: '🐉', name: 'Dragon Rider', blurb: 'Buy a line of dragons.' },
  { key: 'griffin', icon: '🦅', name: 'Sky Knight', blurb: 'Ride a griffin.' },
  { key: 'citadel', icon: '🏰', name: 'Citadel', blurb: 'Grow your castle to a Citadel.' },
  { key: 'ogre', icon: '👹', name: 'Ogre Slayer', blurb: 'Defeat the Ogre King.' },
  { key: 'chest', icon: '🎁', name: 'Treasure Hunter', blurb: 'Grab a treasure chest.' },
  { key: 'kills-500', icon: '💀', name: 'Army Breaker', blurb: 'Defeat 500 soldiers in one war.' },
  { key: 'lines-10', icon: '🎖️', name: 'Big Army', blurb: 'Have 10 soldier lines.' },
  { key: 'max-line', icon: '⭐', name: 'Elite', blurb: 'Get a soldier line to level 5.' },
  { key: 'quick', icon: '⏱️', name: 'Blitz', blurb: 'Win a war in under 8 minutes.' },
];
