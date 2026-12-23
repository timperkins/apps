// Tanks: numbers and upgrade lists, from Tim's handwritten page. Shared by the host's sim and every player's screen.

/** World units per tile. The arena was 1000 × 1000 tiles; Tim's next page: "the map should be 4x smaller". */
export const TS = 20;
export const ARENA_TILES = 250;
export const TANK_R = 20;
export const MAX_PLAYERS = 10;

/** Zones: the space lobby and the two kinds of battle. */
export const LOBBY = 0, FFA = 1, TEAMS = 2;
export type Zone = typeof LOBBY | typeof FFA | typeof TEAMS;
export const ZONE_NAMES = ['Space', '1 Player', 'Team'];

/** Teams. -1 means everyone for themselves (1 Player). */
export const BLUE = 0, RED = 1;
export const TEAM_NAMES = ['Blue', 'Red'];
export const TEAM_COLORS = ['#2f7df6', '#e8413c'];
export const TEAM_DARK = ['#1a4fa8', '#9c2522'];

/** Tim's next page: "you choose how many bots (0-100)". The host picks before starting. */
export const MAX_BOTS = 100;
export const DEFAULT_BOTS = 8;

/** Tim's next page: modes before you start. "Messed up" is the first version (pick super upgrades again and again);
 *  "Good" lets you choose only 1 super upgrade, and it changes how your tank's gun looks. */
export type Mode = 'messed' | 'good';
export const MODES: { k: Mode; name: string; text: string }[] = [
  { k: 'good', name: 'Good', text: 'Pick only 1 super upgrade. It changes how your gun looks.' },
  { k: 'messed', name: 'Messed up', text: 'Pick super upgrades again and again: +1 bullet every time, up to 100.' },
];

// ---------- normal upgrades ----------
export type StatKey =
  | 'dmg' | 'spd' | 'rate' | 'bspd' | 'hp' | 'regen' | 'size' | 'range'
  | 'spread' | 'twin' | 'burn' | 'dot' | 'cold' | 'freeze' | 'seek' | 'bonus' | 'drops' | 'pour' | 'pierce' | 'crush' | 'knock';

export interface StatDef { k: StatKey; name: string; icon: string; max: number; text: string; need?: SuperKey }

export const STATS: StatDef[] = [
  { k: 'dmg', name: 'Damage', icon: '💥', max: 10, text: '+12% bullet damage' },
  { k: 'spd', name: 'Speed', icon: '💨', max: 10, text: '+6% tank speed' },
  { k: 'rate', name: 'Shooting speed', icon: '🔫', max: 10, text: 'Shoot 8% faster' },
  { k: 'bspd', name: 'Bullet speed', icon: '➡️', max: 10, text: '+8% bullet speed' },
  { k: 'hp', name: 'Health', icon: '❤️', max: 10, text: '+15% health' },
  { k: 'regen', name: 'Regeneration', icon: '💚', max: 10, text: 'Heal faster' },
  { k: 'size', name: 'Bullet size', icon: '⚪', max: 10, text: '+12% bullet size' },
  { k: 'range', name: 'Bullet range', icon: '📏', max: 10, text: '+12% bullet range' },
  // Tim's page: "all super upgrades bring 1-4 new normal upgrades"
  { k: 'spread', name: 'Tighter spread', icon: '🎯', max: 5, text: 'Multi-shot bullets fly closer together', need: 'multi' },
  { k: 'twin', name: 'Twin power', icon: '👯', max: 5, text: '+6% damage for every extra bullet', need: 'multi' },
  { k: 'burn', name: 'Burning time lasts 35% longer', icon: '⏳', max: 5, text: 'Fire burns 35% longer', need: 'fire' },
  { k: 'dot', name: 'More damage over time', icon: '🔥', max: 5, text: '+30% burn damage', need: 'fire' },
  { k: 'cold', name: 'Colder ice', icon: '🥶', max: 5, text: 'Ice slows 6% more', need: 'ice' },
  { k: 'freeze', name: 'Freeze lasts 35% longer', icon: '🧊', max: 5, text: 'The slow lasts 35% longer', need: 'ice' },
  { k: 'seek', name: 'Sharper seeking', icon: '🧲', max: 5, text: 'Seekers turn harder toward enemies', need: 'seeker' },
  { k: 'bonus', name: 'Bigger tile bonus', icon: '📐', max: 5, text: '+1% more damage per tile flown', need: 'seeker' },
  { k: 'drops', name: 'Bigger drops', icon: '💧', max: 5, text: 'Shower bullets 15% bigger', need: 'shower' },
  { k: 'pour', name: 'Downpour', icon: '🌧️', max: 5, text: 'Shower shoots 10% faster', need: 'shower' },
  { k: 'pierce', name: 'Crush through', icon: '🔨', max: 5, text: 'Crusher bullets go through 1 more thing', need: 'crusher' },
  { k: 'crush', name: 'Block smasher', icon: '🧱', max: 5, text: '+30% damage to blocks', need: 'crusher' },
  { k: 'knock', name: 'Knockback', icon: '🥊', max: 5, text: 'Crusher bullets push tanks back', need: 'crusher' },
];
export const BASE_STATS = STATS.filter((s) => !s.need);

// ---------- super upgrades ----------
/** How a super upgrade's gun looks (Tim's page: "what it is changes your tank's gun look"). */
export type GunStyle = 'basic' | 'flame' | 'ice' | 'radar' | 'sprinkler' | 'stubby' | 'rail' | 'long' | 'launcher' | 'tube' | 'saw' | 'fork' | 'orb' | 'spike' | 'needle' | 'drum' | 'leaf' | 'vent';
/** How its bullets look. Tim's page: fire and ice "should not be ●". */
export type ShotStyle = 'ball' | 'fire' | 'ice' | 'seek' | 'crush' | 'poison' | 'acid' | 'spark' | 'rocket' | 'bomb' | 'bubble' | 'star' | 'saw' | 'needle' | 'plasma' | 'ghost' | 'mine' | 'leaf' | 'meteor' | 'boomerang' | 'heart';
export const SHOTS: ShotStyle[] = ['ball', 'fire', 'ice', 'seek', 'crush', 'poison', 'acid', 'spark', 'rocket', 'bomb', 'bubble', 'star', 'saw', 'needle', 'plasma', 'ghost', 'mine', 'leaf', 'meteor', 'boomerang', 'heart'];

/** What a super upgrade changes. Numbers without a note multiply (1 = no change). */
export interface Mod {
  dmg?: number; reload?: number; bspeed?: number; size?: number; range?: number; hp?: number; speed?: number;
  /** extra healing per second, as a share of max health */
  regen?: number;
  count?: number; wide?: number; back?: number; side?: boolean; ring?: number;
  burn?: { dps: number; time: number; kind: 0 | 1 | 2 };
  slow?: { amt: number; time: number };
  stun?: number; seek?: boolean; pierce?: number; knock?: number; blockMul?: number;
  splash?: number; bounce?: number; split?: number; lifesteal?: number; chain?: number; ghost?: boolean;
  grow?: number; crit?: number; accel?: number; mine?: number; wave?: boolean; xp?: number; shield?: number;
  boomerang?: boolean; rail?: boolean; thorns?: number;
}

export type SuperKey = string;
export interface SuperDef { k: SuperKey; name: string; icon: string; color: string; text: string; gun: GunStyle; shot: ShotStyle; mod: Mod; cost?: number }
export const SUPERS: SuperDef[] = [
  // the first six (free)
  { k: 'multi', name: 'Multi-shot', icon: '🔱', color: '#7c4dff', text: 'Shoot 2 bullets at once.', gun: 'fork', shot: 'ball', mod: { count: 1 } },
  { k: 'fire', name: 'Fire', icon: '🔥', color: '#ff7a1a', text: 'Shoots fire! Anything it hits keeps burning for 5 seconds.', gun: 'flame', shot: 'fire', mod: {} },
  { k: 'ice', name: 'Ice', icon: '❄️', color: '#5ad1f5', text: 'Shoots ice. Enemies it hits are 20% slower for 5 seconds.', gun: 'ice', shot: 'ice', mod: {} },
  { k: 'seeker', name: 'Seeker', icon: '🎯', color: '#2bbf6a', text: 'Bullets fly 3× as far, steer toward enemies, and do +5% damage for every tile they fly.', gun: 'radar', shot: 'seek', mod: {} },
  { k: 'shower', name: 'Shower', icon: '🌧️', color: '#3fa9f5', text: 'Small bullets that do 40% less damage, but you shoot 4× faster.', gun: 'sprinkler', shot: 'ball', mod: {} },
  { k: 'crusher', name: 'Crusher', icon: '🪨', color: '#8d6e63', text: 'Big heavy bullets: 50% more damage, double damage to shapes, and they crush through 1 thing.', gun: 'stubby', shot: 'crush', mod: {} },
  // Tim's page: "a new super upgrade is railgun where you shoot a laser" right when you click
  { k: 'rail', name: 'Railgun', icon: '⚡', color: '#00e5ff', text: 'Shoots a laser the instant you click. It hits everything in a line, but takes longer to charge.', gun: 'rail', shot: 'ball', mod: { rail: true, dmg: 2.6, reload: 2.4, range: 1.3 } },
  // Tim's page: "you can buy 40 new super upgrades" (in the shop, with diamonds)
  { k: 'poison', name: 'Poison', icon: '🧪', color: '#7ed321', text: 'Poison darts: anything hit keeps losing health for 8 seconds.', gun: 'needle', shot: 'poison', mod: { burn: { dps: 0.22, time: 8, kind: 1 } }, cost: 150 },
  { k: 'acid', name: 'Acid', icon: '🟢', color: '#b6e600', text: 'Acid melts shapes: 3× damage to shapes, and it keeps eating them.', gun: 'tube', shot: 'acid', mod: { blockMul: 3, burn: { dps: 0.15, time: 4, kind: 2 } }, cost: 150 },
  { k: 'lightning', name: 'Lightning', icon: '⚡', color: '#ffe14d', text: 'Every hit zaps 2 more enemies nearby.', gun: 'spike', shot: 'spark', mod: { chain: 2 }, cost: 300 },
  { k: 'storm', name: 'Storm', icon: '🌩️', color: '#9b8cff', text: 'Every hit zaps 4 more enemies, but each zap is weaker.', gun: 'spike', shot: 'spark', mod: { chain: 4, dmg: 0.75 }, cost: 500 },
  { k: 'rocket', name: 'Rockets', icon: '🚀', color: '#ff5252', text: 'Rockets start slow, speed up, and explode.', gun: 'launcher', shot: 'rocket', mod: { accel: 2.5, splash: 70, bspeed: 0.55, reload: 1.6, dmg: 1.3 }, cost: 350 },
  { k: 'grenade', name: 'Grenades', icon: '💣', color: '#5d6b2f', text: 'Lob grenades that blow up everything close by.', gun: 'launcher', shot: 'bomb', mod: { splash: 95, range: 0.6, bspeed: 0.7, reload: 1.8, dmg: 1.4 }, cost: 300 },
  { k: 'cluster', name: 'Cluster', icon: '🎆', color: '#ff4fa3', text: 'Bullets burst into 6 little bullets when they hit or stop.', gun: 'drum', shot: 'star', mod: { split: 6 }, cost: 400 },
  { k: 'sniper', name: 'Sniper', icon: '🔭', color: '#455a64', text: 'Long, fast, hard-hitting shots, but slow to reload.', gun: 'long', shot: 'needle', mod: { dmg: 2.3, bspeed: 1.9, range: 1.9, reload: 2.2, size: 0.7 }, cost: 250 },
  { k: 'shotgun', name: 'Shotgun', icon: '💥', color: '#c0392b', text: '5 more bullets in a wide spray, but they don\'t fly far.', gun: 'drum', shot: 'ball', mod: { count: 4, wide: 0.22, range: 0.5, dmg: 0.75 }, cost: 250 },
  { k: 'minigun', name: 'Minigun', icon: '🔫', color: '#7f8c8d', text: 'Shoot almost 3× as fast, a little less damage per bullet.', gun: 'drum', shot: 'ball', mod: { reload: 0.36, dmg: 0.55 }, cost: 300 },
  { k: 'bouncer', name: 'Bouncer', icon: '🏓', color: '#ff9f1c', text: 'Bullets bounce off walls 3 times.', gun: 'orb', shot: 'ball', mod: { bounce: 3 }, cost: 150 },
  { k: 'ghost', name: 'Ghost Shots', icon: '👻', color: '#dfe6e9', text: 'Bullets fly straight through walls.', gun: 'vent', shot: 'ghost', mod: { ghost: true, dmg: 0.9 }, cost: 450 },
  { k: 'boomerang', name: 'Boomerang', icon: '🪃', color: '#e67e22', text: 'Bullets fly out and come back, hitting things both ways.', gun: 'fork', shot: 'boomerang', mod: { boomerang: true, pierce: 2 }, cost: 250 },
  { k: 'mines', name: 'Mines', icon: '🧨', color: '#d63031', text: 'Bullets stop and wait as mines for 8 seconds. Big damage.', gun: 'tube', shot: 'mine', mod: { mine: 8, bspeed: 0.5, range: 0.4, reload: 1.5, dmg: 2.2 }, cost: 300 },
  { k: 'vampire', name: 'Vampire', icon: '🧛', color: '#8e44ad', text: 'Heal 25% of the damage you do.', gun: 'spike', shot: 'heart', mod: { lifesteal: 0.25 }, cost: 400 },
  { k: 'medic', name: 'Medic', icon: '💚', color: '#00b894', text: 'Heal a lot faster all the time.', gun: 'basic', shot: 'heart', mod: { regen: 0.04 }, cost: 200 },
  { k: 'ironwall', name: 'Iron Wall', icon: '🧱', color: '#636e72', text: '+80% health, but a little slower.', gun: 'stubby', shot: 'crush', mod: { hp: 1.8, speed: 0.88 }, cost: 250 },
  { k: 'speedster', name: 'Speedster', icon: '🏎️', color: '#fdcb6e', text: 'Drive 45% faster.', gun: 'long', shot: 'ball', mod: { speed: 1.45 }, cost: 200 },
  { k: 'stun', name: 'Stun Gun', icon: '💫', color: '#fff200', text: 'Enemies hit can\'t move for a moment.', gun: 'spike', shot: 'spark', mod: { stun: 0.6, dmg: 0.8 }, cost: 400 },
  { k: 'frost', name: 'Frost Ray', icon: '🥶', color: '#74b9ff', text: 'Super cold: enemies hit are 60% slower for 2 seconds.', gun: 'ice', shot: 'ice', mod: { slow: { amt: 0.6, time: 2 } }, cost: 300 },
  { k: 'backfire', name: 'Backfire', icon: '🔙', color: '#a29bfe', text: 'Also shoots behind you.', gun: 'basic', shot: 'ball', mod: { back: 1 }, cost: 150 },
  { k: 'broadside', name: 'Broadside', icon: '↔️', color: '#0984e3', text: 'Also shoots out both sides.', gun: 'basic', shot: 'ball', mod: { side: true }, cost: 250 },
  { k: 'star', name: 'Star Burst', icon: '🌟', color: '#ffeaa7', text: 'Shoot in 8 directions at once, each a bit weaker.', gun: 'orb', shot: 'star', mod: { ring: 8, dmg: 0.5 }, cost: 450 },
  { k: 'twister', name: 'Twister', icon: '🌀', color: '#00cec9', text: 'Bullets wiggle as they fly: hard to dodge.', gun: 'vent', shot: 'ball', mod: { wave: true, dmg: 1.1 }, cost: 150 },
  { k: 'snowball', name: 'Snowball', icon: '☃️', color: '#ecf0f1', text: 'Bullets grow bigger (and hit harder) the farther they roll.', gun: 'ice', shot: 'ice', mod: { grow: 14 }, cost: 300 },
  { k: 'lucky', name: 'Lucky Shot', icon: '🍀', color: '#27ae60', text: '1 in 4 bullets does 2.5× damage.', gun: 'leaf', shot: 'leaf', mod: { crit: 0.25 }, cost: 350 },
  { k: 'boulder', name: 'Boulder', icon: '🗿', color: '#7f6a55', text: 'Giant slow bullets that roll through 2 things.', gun: 'stubby', shot: 'crush', mod: { size: 2.4, dmg: 2, bspeed: 0.6, reload: 1.6, pierce: 2 }, cost: 400 },
  { k: 'needle', name: 'Needles', icon: '📌', color: '#e84393', text: 'Tiny super fast needles that go through 3 things.', gun: 'needle', shot: 'needle', mod: { size: 0.4, bspeed: 2, pierce: 3, dmg: 0.8 }, cost: 300 },
  { k: 'shockwave', name: 'Shockwave', icon: '🔊', color: '#6c5ce7', text: 'A short ring of 12 bullets that shoves tanks away.', gun: 'orb', shot: 'spark', mod: { ring: 12, range: 0.35, dmg: 0.45, knock: 140 }, cost: 450 },
  { k: 'harvester', name: 'Harvester', icon: '🌾', color: '#e1b12c', text: '+60% XP and +50% damage to shapes.', gun: 'saw', shot: 'leaf', mod: { xp: 1.6, blockMul: 1.5 }, cost: 500 },
  { k: 'heatseeker', name: 'Heat Seeker', icon: '☄️', color: '#ff6b35', text: 'Fire bullets that steer toward enemies.', gun: 'radar', shot: 'fire', mod: { seek: true, burn: { dps: 0.2, time: 3, kind: 0 } }, cost: 500 },
  { k: 'plasma', name: 'Plasma', icon: '🟣', color: '#be2edd', text: 'Big glowing bullets: more damage and faster.', gun: 'rail', shot: 'plasma', mod: { dmg: 1.4, size: 1.3, bspeed: 1.2, reload: 1.15 }, cost: 350 },
  { k: 'thorns', name: 'Thorns', icon: '🌵', color: '#2ecc71', text: 'Anyone who hits you gets 35% of it back.', gun: 'spike', shot: 'ball', mod: { thorns: 0.35 }, cost: 300 },
  { k: 'forcefield', name: 'Force Field', icon: '🔰', color: '#48dbfb', text: 'Blocks 35% of the damage you take.', gun: 'orb', shot: 'bubble', mod: { shield: 0.35 }, cost: 400 },
  { k: 'bubble', name: 'Bubbles', icon: '🫧', color: '#81ecec', text: 'Floaty big bubbles that slow what they pop on.', gun: 'tube', shot: 'bubble', mod: { slow: { amt: 0.3, time: 2 }, bspeed: 0.55, size: 1.7, dmg: 0.9 }, cost: 200 },
  { k: 'scatter', name: 'Scatter', icon: '🌈', color: '#fd79a8', text: '2 more bullets in a wide spread.', gun: 'fork', shot: 'star', mod: { count: 2, wide: 0.35 }, cost: 300 },
  { k: 'meteor', name: 'Meteor', icon: '🌠', color: '#e17055', text: 'Flaming rocks that explode and set things on fire.', gun: 'launcher', shot: 'meteor', mod: { splash: 60, burn: { dps: 0.2, time: 3, kind: 0 }, bspeed: 0.8, reload: 1.3 }, cost: 450 },
  { k: 'sawblade', name: 'Saw Blades', icon: '🪚', color: '#b2bec3', text: 'Spinning saws that cut through 5 things.', gun: 'saw', shot: 'saw', mod: { pierce: 5, size: 1.3, dmg: 0.9, bspeed: 0.8 }, cost: 400 },
  { k: 'shuriken', name: 'Shuriken', icon: '✴️', color: '#2f3640', text: '2 more ninja stars that bounce off a wall once.', gun: 'fork', shot: 'star', mod: { count: 2, bounce: 1, size: 0.75 }, cost: 350 },
  { k: 'blackhole', name: 'Black Hole', icon: '🕳️', color: '#30336b', text: 'Slow dark orbs that stop, slow everything inside, and go through anything.', gun: 'orb', shot: 'mine', mod: { mine: 4, slow: { amt: 0.5, time: 1 }, size: 1.8, dmg: 0.6, pierce: 99, bspeed: 0.5, range: 0.5, reload: 1.4 }, cost: 600 },
];
export const superIndex = (k: SuperKey) => SUPERS.findIndex((s) => s.k === k);
export const superOf = (k: SuperKey) => SUPERS.find((s) => s.k === k);
/** The free ones; the rest are bought in the shop. */
export const FREE_SUPERS = SUPERS.filter((s) => !s.cost).map((s) => s.k);
/** Tim's page: every 6 levels you pick a super upgrade. */
export const SUPER_EVERY = 6;
/** Tim's page: super upgrade again, +1 bullet every time, max 100 times (Messed up mode). */
export const SUPER_MAX_AGAIN = 100;
/** More bullets than this at once would freeze phones, so extra ones past it add damage instead. */
export const MAX_BULLETS = 30;

// ---------- shop (diamonds) ----------
export type PerkKey = 'shield' | 'treads' | 'armor' | 'magnet' | 'start' | 'gold' | 'tracker'
  | 'nitro' | 'titan' | 'rapid' | 'mega' | 'xp2' | 'drill' | 'superstart' | 'legend';
export interface PerkDef { k: PerkKey; name: string; icon: string; cost: number; text: string }
export const SHOP: PerkDef[] = [
  { k: 'tracker', name: 'Shape Tracker', icon: '📡', cost: 250, text: 'Arrows point to the best shapes near you, and shapes show on your map.' },
  { k: 'shield', name: 'Shield', icon: '🛡️', cost: 300, text: 'Blocks 50% of the damage you take. You still shoot normally.' },
  { k: 'treads', name: 'Turbo Treads', icon: '⚙️', cost: 200, text: 'Your tank drives 20% faster.' },
  { k: 'armor', name: 'Heavy Armor', icon: '🧱', cost: 250, text: '+50% health.' },
  { k: 'magnet', name: 'XP Magnet', icon: '⭐', cost: 400, text: 'Earn 50% more XP.' },
  { k: 'start', name: 'Head Start', icon: '🚀', cost: 600, text: 'Start every battle at level 6, so you pick a super upgrade right away.' },
  { k: 'gold', name: 'Gold Paint', icon: '✨', cost: 150, text: 'Shiny gold trim on your tank. Everyone sees it.' },
  // Owen's page: "add expensive things to store"
  { k: 'nitro', name: 'Nitro Engine', icon: '🔥', cost: 2000, text: 'Your tank drives 40% faster.' },
  { k: 'titan', name: 'Titan Armor', icon: '🦾', cost: 2500, text: '2.5× health.' },
  { k: 'rapid', name: 'Rapid Loader', icon: '⚡', cost: 3000, text: 'Shoot 30% faster.' },
  { k: 'mega', name: 'Mega Cannon', icon: '💣', cost: 4000, text: '+60% bullet damage.' },
  { k: 'xp2', name: 'XP Galaxy', icon: '🌌', cost: 5000, text: 'Earn double XP.' },
  { k: 'drill', name: 'Diamond Drill', icon: '💎', cost: 6000, text: 'Get double diamonds for everything.' },
  { k: 'superstart', name: 'Super Head Start', icon: '🛸', cost: 8000, text: 'Start every battle at level 12.' },
  { k: 'legend', name: 'Legend Core', icon: '👑', cost: 20000, text: '+25% health, damage, speed and shooting speed.' },
];

/** Tim's page: in the shop the normal upgrades become permanent upgrades, except the last one (Bullet range). */
export const PERM_MAX = 5;
export const permCost = (level: number) => 80 * 2 ** level;

// ---------- levels ----------
/** XP to get from this level to the next. */
export const needFor = (level: number) => Math.round(15 + 7 * level + 0.5 * level * level);
/** Total XP a tank at this level has earned (for the XP you get for destroying it). */
export function totalXp(level: number, xp: number) {
  let t = xp;
  for (let l = 1; l < level; l++) t += needFor(l);
  return t;
}
/** Tim's page: "you get 8-20% of its XP when you destroy a tank". */
export const KILL_XP_MIN = 0.08, KILL_XP_MAX = 0.2;

// ---------- shapes (Tim's page: XP comes from triangles, squares, pentagons… up to 20 sides) ----------
export interface ShapeKind { sides: number; name: string; color: string; dark: string; size: number; hp: number; xp: number; dia: number }
const SHAPE_NAMES = ['Triangle', 'Square', 'Pentagon', 'Hexagon', 'Heptagon', 'Octagon', 'Nonagon', 'Decagon', 'Hendecagon', 'Dodecagon'];
const SHAPE_COLORS = [
  ['#fdfdfd', '#7a7f87'], ['#ff6b6b', '#a33232'], ['#4dabf7', '#1c5d99'], ['#69db7c', '#2b8a3e'], ['#b197fc', '#5f3dc4'],
  ['#ffa94d', '#c05f00'], ['#f783ac', '#a61e4d'], ['#3bc9db', '#0b7285'], ['#a9e34b', '#5c940d'], ['#e599f7', '#862e9c'],
  ['#ff8787', '#c92a2a'], ['#74c0fc', '#1864ab'], ['#ffe066', '#e67700'], ['#8ce99a', '#2f9e44'], ['#d0bfff', '#6741d9'],
  ['#fab005', '#7a5600'], ['#ff922b', '#a34700'], ['#212529', '#ffd43b'],
];
/** More sides = more health and more XP (and from 8 sides up, a few diamonds). */
export const SHAPES: ShapeKind[] = Array.from({ length: 18 }, (_, i) => {
  const n = i + 3;
  return {
    sides: n, name: SHAPE_NAMES[i] ?? `${n}-sided shape`, color: SHAPE_COLORS[i][0], dark: SHAPE_COLORS[i][1],
    size: Math.round(24 + i * 2.4), hp: Math.round(14 + 9 * Math.pow(i + 1, 1.65)), xp: Math.round(5 + 3 * Math.pow(i + 1, 1.75)),
    dia: n >= 8 ? n - 6 : 0,
  };
});
/** How likely each shape is: lots of triangles, very few 20-sided ones. */
export const SHAPE_WEIGHTS = SHAPES.map((_, i) => 1 / Math.pow(i + 1, 1.6));

// ---------- a tank's numbers ----------
export interface Build {
  ups: Partial<Record<StatKey, number>>;
  /** Super upgrade tiers: 1 when first picked, +1 each time it's picked again. */
  supers: Partial<Record<SuperKey, number>>;
  perks: PerkKey[];
  /** Permanent upgrades bought in the shop. */
  perm?: Partial<Record<StatKey, number>>;
  /** Owen's secret name (COOPER or OWEN): 4× health, 3× XP, and bullets bounce off walls 3 times, going through tanks and shapes. */
  boss?: boolean;
}

export interface TankStats {
  maxHp: number; regen: number; speed: number; reload: number;
  bspeed: number; bsize: number; range: number; dmg: number;
  count: number; spreadStep: number;
  fire: boolean; burnDps: number; burnTime: number; burnKind: number;
  ice: boolean; slow: number; slowTime: number;
  seeker: boolean; turn: number; perTile: number;
  crusher: boolean; pierce: number; blockMul: number; knock: number;
  shield: boolean; guard: number;
  wide: number; back: number; side: boolean; ring: number; stun: number;
  splash: number; bounce: number; split: number; lifesteal: number; chain: number; ghost: boolean;
  grow: number; crit: number; accel: number; mine: number; wave: boolean; xpMul: number;
  boomerang: boolean; rail: boolean; thorns: number;
  /** Bounces off walls (Owen's secret name); the next wall hit stops the bullet. Until then it goes through tanks and shapes. */
  edge: number;
  /** SHOTS index for how bullets look. */
  look: number;
  /** Shot by a tower or a mini turret, so Thorns doesn't hurt the tank that owns it. */
  auto?: boolean;
}

export const BASE = { hp: 100, speed: 170, reload: 0.5, bspeed: 430, bsize: 6, range: 520, dmg: 10 };

/** The order supers were picked in: the first one decides the gun and bullet look. */
export function statsOf(b: Build, first?: SuperKey): TankStats {
  const u = (k: StatKey) => (b.ups[k] ?? 0) + (b.perm?.[k] ?? 0);
  const s = (k: SuperKey) => b.supers[k] ?? 0;
  const has = (k: PerkKey) => b.perks.includes(k);
  let dmg = BASE.dmg * (1 + 0.12 * u('dmg'));
  let reload = BASE.reload * Math.pow(0.92, u('rate'));
  let bsize = BASE.bsize * (1 + 0.12 * u('size'));
  let bspeed = BASE.bspeed * (1 + 0.08 * u('bspd'));
  let range = BASE.range * (1 + 0.12 * u('range'));
  let hpMul = 1, speedMul = 1, regenAdd = 0;
  // the expensive shop items
  if (has('nitro')) speedMul *= 1.4;
  if (has('titan')) hpMul *= 2.5;
  if (has('rapid')) reload *= 0.7;
  if (has('mega')) dmg *= 1.6;
  if (has('legend')) { hpMul *= 1.25; speedMul *= 1.25; dmg *= 1.25; reload /= 1.25; }
  // bullets: 1, Multi-shot makes it 2, and every super upgrade picked again adds 1
  let count = 1;
  for (const sd of SUPERS) count += Math.max(0, s(sd.k) - 1);
  const owned = SUPERS.filter((sd) => s(sd.k) > 0);
  const st = {
    burnDps: 0, burnTime: 0, burnKind: 0, fire: false, slow: 0, slowTime: 0, ice: false, seeker: false, pierce: 0, blockMul: 1, knock: 0,
    wide: 0, back: 0, side: false, ring: 0, stun: 0, splash: 0, bounce: 0, split: 0, lifesteal: 0, chain: 0, ghost: false,
    grow: 0, crit: 0, accel: 0, mine: 0, wave: false, xpMul: 1, guard: 0, boomerang: false, rail: false, thorns: 0,
  };
  for (const sd of owned) {
    const m = sd.mod;
    if (m.dmg) dmg *= m.dmg;
    if (m.reload) reload *= m.reload;
    if (m.bspeed) bspeed *= m.bspeed;
    if (m.size) bsize *= m.size;
    if (m.range) range *= m.range;
    if (m.hp) hpMul *= m.hp;
    if (m.speed) speedMul *= m.speed;
    if (m.regen) regenAdd += m.regen;
    if (m.count) count += m.count;
    if (m.wide) st.wide += m.wide;
    if (m.back) st.back += m.back;
    if (m.side) st.side = true;
    if (m.ring) st.ring = Math.max(st.ring, m.ring);
    if (m.burn) { st.burnDps = Math.max(st.burnDps, m.burn.dps); st.burnTime = Math.max(st.burnTime, m.burn.time); st.burnKind = m.burn.kind; }
    if (m.slow) { st.slow = Math.max(st.slow, m.slow.amt); st.slowTime = Math.max(st.slowTime, m.slow.time); }
    if (m.stun) st.stun = Math.max(st.stun, m.stun);
    if (m.seek) st.seeker = true;
    if (m.pierce) st.pierce += m.pierce;
    if (m.knock) st.knock += m.knock;
    if (m.blockMul) st.blockMul *= m.blockMul;
    if (m.splash) st.splash = Math.max(st.splash, m.splash);
    if (m.bounce) st.bounce += m.bounce;
    if (m.split) st.split = Math.max(st.split, m.split);
    if (m.lifesteal) st.lifesteal += m.lifesteal;
    if (m.chain) st.chain = Math.max(st.chain, m.chain);
    if (m.ghost) st.ghost = true;
    if (m.grow) st.grow += m.grow;
    if (m.crit) st.crit = Math.min(0.8, st.crit + m.crit);
    if (m.accel) st.accel = Math.max(st.accel, m.accel);
    if (m.mine) st.mine = Math.max(st.mine, m.mine);
    if (m.wave) st.wave = true;
    if (m.xp) st.xpMul *= m.xp;
    if (m.shield) st.guard = Math.min(0.7, st.guard + m.shield);
    if (m.boomerang) st.boomerang = true;
    if (m.rail) st.rail = true;
    if (m.thorns) st.thorns += m.thorns;
  }
  // the first six keep their own extra normal upgrades
  if (s('fire')) { st.fire = true; st.burnKind = 0; st.burnDps = Math.max(st.burnDps, 0.3 * (1 + 0.3 * u('dot'))); st.burnTime = Math.max(st.burnTime, 5 * (1 + 0.35 * u('burn'))); }
  if (s('ice')) { st.ice = true; st.slow = Math.max(st.slow, Math.min(0.6, 0.2 + 0.06 * u('cold'))); st.slowTime = Math.max(st.slowTime, 5 * (1 + 0.35 * u('freeze'))); }
  if (st.slow) st.ice = true;
  if (st.burnDps) st.fire = true;
  if (count > MAX_BULLETS) { dmg *= count / MAX_BULLETS; count = MAX_BULLETS; }
  if (s('multi')) dmg *= 1 + 0.06 * u('twin') * (count - 1);
  if (s('shower')) { bsize *= 0.5 * (1 + 0.15 * u('drops')); dmg *= 0.6; reload /= 4 * (1 + 0.1 * u('pour')); }
  if (s('crusher')) { bsize *= 1.6; dmg *= 1.5; bspeed *= 0.85; st.pierce += 1 + u('pierce'); st.blockMul *= 2 * (1 + 0.3 * u('crush')); st.knock += 60 + 40 * u('knock'); }
  if (s('seeker')) { range *= 3; st.seeker = true; }
  if (b.boss) st.xpMul *= BOSS_XP;
  if (has('xp2')) st.xpMul *= 2;
  const maxHp = BASE.hp * (1 + 0.15 * u('hp')) * (has('armor') ? 1.5 : 1) * hpMul * (b.boss ? BOSS_HP : 1);
  const firstDef = first ? superOf(first) : owned[0];
  return {
    ...st,
    maxHp,
    regen: maxHp * (0.01 + regenAdd) + 1.5 * u('regen'),
    speed: BASE.speed * (1 + 0.06 * u('spd')) * (has('treads') ? 1.2 : 1) * speedMul,
    reload, bspeed, bsize, range, dmg, count,
    spreadStep: Math.max(0.04, 0.2 * (1 - 0.13 * u('spread')) + st.wide),
    burnDps: st.burnDps * dmg, turn: 2 + 0.8 * u('seek'), perTile: s('seeker') ? 0.05 + 0.01 * u('bonus') : 0,
    crusher: !!s('crusher'),
    shield: has('shield'),
    edge: b.boss ? BOSS_EDGE : 0,
    look: Math.max(0, SHOTS.indexOf(firstDef?.shot ?? 'ball')),
  };
}

/** Normal upgrades this build can see: the 8 basics plus the ones its super upgrades unlocked. */
export const statsFor = (b: Build) => STATS.filter((s) => !s.need || (b.supers[s.need] ?? 0) > 0);

// ---------- Owen's secret names (his handwritten page) ----------
/** 'boss': COOPER or OWEN in all capitals. 'wrong': cooper or Cooper (gets told off for 30 seconds). 'remy': loses 1 health a second. */
export type NameCode = 'boss' | 'wrong' | 'remy' | '';
export function nameCode(name: string): NameCode {
  const n = name.trim();
  if (n === 'COOPER' || n === 'OWEN') return 'boss';
  if (n.toLowerCase() === 'cooper') return 'wrong';
  if (n.toLowerCase() === 'remy') return 'remy';
  return '';
}
/** What 'boss' starts every life with, on top of the normal super upgrade picks. */
export const BOSS_SUPERS: SuperKey[] = ['ghost', 'minigun'];
export const BOSS_HP = 4, BOSS_XP = 3;
/** Bullets bounce off walls 3 times and stop on the 4th, going through tanks and shapes until then. */
export const BOSS_EDGE = 3;
export const WRONG_NAME_TEXT = 'Wrong name, it\'s "COOPER" in all caps. Also this is Owen (I did it). Train, get good.';
export const WRONG_NAME_SECS = 30;
/** 'remy' takes this much damage every second. */
export const REMY_DPS = 1;

export const BOT_NAMES = ['Rusty', 'Boomer', 'Clank', 'Tread', 'Sparky', 'Bolt', 'Dozer', 'Gizmo', 'Turbo', 'Chomp', 'Pickle', 'Biscuit', 'Nugget', 'Waffles', 'Blitz', 'Moose'];

// ---------- power towers ----------
/** Drive into a tower's circle and stay there to take it. It then shoots your enemies and gives you XP. */
export const TOWER_CAP = 150, TOWER_R = 26, TOWER_RANGE = 400, TOWER_SECS = 5;
/** Every few seconds a tower pays its owner some XP. Taking one gives a person this many diamonds. */
export const TOWER_PAY = 5, TOWER_DIA = 25;
/** Whose a tower is: 0 nobody, -1 Blue, -2 Red, or a tank's id in 1 Player. */
export const sideKey = (team: number, id: number) => (team >= 0 ? -1 - team : id);

// ---------- gadgets ----------
export type GadgetKey = 'repair' | 'bubble' | 'wave' | 'turret';
export interface GadgetDef { k: GadgetKey; name: string; icon: string; secs: number; text: string }
export const GADGETS: GadgetDef[] = [
  { k: 'repair', name: 'Repair Kit', icon: '🔧', secs: 25, text: 'Fix half your health and put out fires.' },
  { k: 'bubble', name: 'Bubble', icon: '🫧', secs: 25, text: 'Nothing can hurt you for 3 seconds.' },
  { k: 'wave', name: 'Blast Wave', icon: '💥', secs: 18, text: 'Shove enemies back and wipe out their bullets.' },
  { k: 'turret', name: 'Mini Turret', icon: '🗼', secs: 30, text: 'Drop a little gun that fights for 15 seconds.' },
];
export const gadgetOf = (k: unknown) => GADGETS.find((g) => g.k === k) ?? GADGETS[0];
export const BUBBLE_SECS = 3, WAVE_R = 260, TURRET_SECS = 15, TURRET_RANGE = 360;
