// Tanks: numbers and upgrade lists, from Tim's handwritten page. Shared by the host's sim and every player's screen.

/** World units per tile. The arena is 1000 × 1000 tiles (Tim's page). */
export const TS = 20;
export const ARENA_TILES = 1000;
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

/** Tim's page: "the min. people is 4 … same for team 3 people per team". Bots fill the gaps. */
export const MIN_FFA = 4;
export const MIN_PER_TEAM = 3;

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
export type SuperKey = 'multi' | 'fire' | 'ice' | 'seeker' | 'shower' | 'crusher';
export interface SuperDef { k: SuperKey; name: string; icon: string; color: string; text: string }
export const SUPERS: SuperDef[] = [
  { k: 'multi', name: 'Multi-shot', icon: '🔱', color: '#7c4dff', text: 'Shoot 2 bullets at once.' },
  { k: 'fire', name: 'Fire', icon: '🔥', color: '#ff7a1a', text: 'Shoots fire! Anything it hits keeps burning for 5 seconds.' },
  { k: 'ice', name: 'Ice', icon: '❄️', color: '#5ad1f5', text: 'Shoots ice. Enemies it hits are 20% slower for 5 seconds.' },
  { k: 'seeker', name: 'Seeker', icon: '🎯', color: '#2bbf6a', text: 'Bullets fly 3× as far, steer toward enemies, and do +5% damage for every tile they fly.' },
  { k: 'shower', name: 'Shower', icon: '🌧️', color: '#3fa9f5', text: 'Small bullets that do 40% less damage, but you shoot 4× faster.' },
  { k: 'crusher', name: 'Crusher', icon: '🪨', color: '#8d6e63', text: 'Big heavy bullets: 50% more damage, double damage to blocks, and they crush through 1 thing.' },
];
/** Tim's page: every 6 levels you pick a super upgrade. */
export const SUPER_EVERY = 6;
/** Tim's page: super upgrade again, +1 bullet every time, max 100 times. */
export const SUPER_MAX_AGAIN = 100;
/** More bullets than this at once would freeze phones, so extra ones past it add damage instead. */
export const MAX_BULLETS = 30;

// ---------- shop (diamonds) ----------
export type PerkKey = 'shield' | 'treads' | 'armor' | 'magnet' | 'start' | 'gold';
export interface PerkDef { k: PerkKey; name: string; icon: string; cost: number; text: string }
export const SHOP: PerkDef[] = [
  { k: 'shield', name: 'Shield', icon: '🛡️', cost: 300, text: 'Blocks 50% of the damage you take. You still shoot normally.' },
  { k: 'treads', name: 'Turbo Treads', icon: '⚙️', cost: 200, text: 'Your tank drives 20% faster.' },
  { k: 'armor', name: 'Heavy Armor', icon: '🧱', cost: 250, text: '+50% health.' },
  { k: 'magnet', name: 'XP Magnet', icon: '⭐', cost: 400, text: 'Earn 50% more XP.' },
  { k: 'start', name: 'Head Start', icon: '🚀', cost: 600, text: 'Start every battle at level 6, so you pick a super upgrade right away.' },
  { k: 'gold', name: 'Gold Paint', icon: '✨', cost: 150, text: 'Shiny gold trim on your tank. Everyone sees it.' },
];

// ---------- levels ----------
/** XP to get from this level to the next. */
export const needFor = (level: number) => Math.round(15 + 7 * level + 0.5 * level * level);
/** Total XP a tank at this level has earned (for the XP you get for destroying it). */
export function totalXp(level: number, xp: number) {
  let t = xp;
  for (let l = 1; l < level; l++) t += needFor(l);
  return t;
}

// ---------- break blocks ----------
export interface BlockKind { name: string; size: number; hp: number; xp: number }
export const BLOCKS: BlockKind[] = [
  { name: 'Crate', size: 26, hp: 25, xp: 6 },
  { name: 'Big crate', size: 38, hp: 70, xp: 20 },
  { name: 'Gold block', size: 30, hp: 160, xp: 70 },
];

// ---------- a tank's numbers ----------
export interface Build {
  ups: Partial<Record<StatKey, number>>;
  /** Super upgrade tiers: 1 when first picked, +1 each time it's picked again. */
  supers: Partial<Record<SuperKey, number>>;
  perks: PerkKey[];
}

export interface TankStats {
  maxHp: number; regen: number; speed: number; reload: number;
  bspeed: number; bsize: number; range: number; dmg: number;
  count: number; spreadStep: number;
  fire: boolean; burnDps: number; burnTime: number;
  ice: boolean; slow: number; slowTime: number;
  seeker: boolean; turn: number; perTile: number;
  crusher: boolean; pierce: number; blockMul: number; knock: number;
  shield: boolean;
}

export const BASE = { hp: 100, speed: 170, reload: 0.5, bspeed: 430, bsize: 6, range: 520, dmg: 10 };

export function statsOf(b: Build): TankStats {
  const u = (k: StatKey) => b.ups[k] ?? 0;
  const s = (k: SuperKey) => b.supers[k] ?? 0;
  const has = (k: PerkKey) => b.perks.includes(k);
  let dmg = BASE.dmg * (1 + 0.12 * u('dmg'));
  let reload = BASE.reload * Math.pow(0.92, u('rate'));
  let bsize = BASE.bsize * (1 + 0.12 * u('size'));
  let bspeed = BASE.bspeed * (1 + 0.08 * u('bspd'));
  let range = BASE.range * (1 + 0.12 * u('range'));
  // bullets: 1, Multi-shot makes it 2, and every super upgrade picked again adds 1
  let count = 1 + (s('multi') ? 1 : 0);
  for (const sd of SUPERS) count += Math.max(0, s(sd.k) - 1);
  if (count > MAX_BULLETS) { dmg *= count / MAX_BULLETS; count = MAX_BULLETS; }
  if (s('multi')) dmg *= 1 + 0.06 * u('twin') * (count - 1);
  if (s('shower')) { bsize *= 0.5 * (1 + 0.15 * u('drops')); dmg *= 0.6; reload /= 4 * (1 + 0.1 * u('pour')); }
  if (s('crusher')) { bsize *= 1.6; dmg *= 1.5; bspeed *= 0.85; }
  if (s('seeker')) range *= 3;
  const maxHp = BASE.hp * (1 + 0.15 * u('hp')) * (has('armor') ? 1.5 : 1);
  return {
    maxHp,
    regen: maxHp * 0.01 + 1.5 * u('regen'),
    speed: BASE.speed * (1 + 0.06 * u('spd')) * (has('treads') ? 1.2 : 1),
    reload, bspeed, bsize, range, dmg, count,
    spreadStep: 0.2 * (1 - 0.13 * u('spread')),
    fire: !!s('fire'), burnDps: dmg * 0.3 * (1 + 0.3 * u('dot')), burnTime: 5 * (1 + 0.35 * u('burn')),
    ice: !!s('ice'), slow: Math.min(0.6, 0.2 + 0.06 * u('cold')), slowTime: 5 * (1 + 0.35 * u('freeze')),
    seeker: !!s('seeker'), turn: 2 + 0.8 * u('seek'), perTile: 0.05 + 0.01 * u('bonus'),
    crusher: !!s('crusher'), pierce: s('crusher') ? 1 + u('pierce') : 0, blockMul: s('crusher') ? 2 * (1 + 0.3 * u('crush')) : 1, knock: s('crusher') ? 60 + 40 * u('knock') : 0,
    shield: has('shield'),
  };
}

/** Normal upgrades this build can see: the 8 basics plus the ones its super upgrades unlocked. */
export const statsFor = (b: Build) => STATS.filter((s) => !s.need || (b.supers[s.need] ?? 0) > 0);

export const BOT_NAMES = ['Rusty', 'Boomer', 'Clank', 'Tread', 'Sparky', 'Bolt', 'Dozer', 'Gizmo', 'Turbo', 'Chomp', 'Pickle', 'Biscuit', 'Nugget', 'Waffles', 'Blitz', 'Moose'];
