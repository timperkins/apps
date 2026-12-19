// Greatest Hits: the best bits of the hub's most-played games in one game.
//  - Tanks / Tanks 2: drive a tank, break blocks for XP, level up and pick super upgrades (and the Grinder).
//  - Zombie Invasion: hold your base against waves of zombies, buy turrets, bombs and barricades.
//  - Battle: chests and weapons on the ground (shotgun, flamethrower, bazooka, laser), one kind of ammo.
//  - Smashtropolis: giant monster bosses stomp the city, and you can turn into one yourself (Mega Mode).
//  - War: buy soldiers that march out for you, turn crossbow towers into cannons and rail guns.
//  - Cookies! Cookies! / Hoardfire / Starpoculeps: shoot or tap the Gold Mine, hire diggers and dragons that mine for you.
// Everything here is plain data, so the sim can run headless (npm run hits-check).

export const GAME_ID = 'greatest-hits';
export const SAVE_KEY = 'greatest-hits-v1';

export const WORLD = 3200;
export const CELL = 40;
export const GRID = WORLD / CELL;
export const CORE = { x: WORLD / 2, y: WORLD / 2, r: 62 };
export const MINE_POS = { x: WORLD / 2 + 150, y: WORLD / 2 - 120, r: 52 };
export const BASE_R = 560; // turrets, barricades and bombs go inside this ring
export const LAST_WAVE = 20;

export type UpgradeId =
  | 'multi' | 'rapid' | 'big' | 'fire' | 'ice' | 'ricochet' | 'pierce'
  | 'grinder' | 'armor' | 'treads' | 'magnet' | 'rail' | 'treasure';

export interface UpgradeDef { id: UpgradeId; name: string; icon: string; max: number; desc: (lvl: number) => string; color: string }

export const UPGRADES: UpgradeDef[] = [
  { id: 'multi', name: 'Multi-shot', icon: '🔱', max: 4, color: '#ffb347', desc: (l) => `Fire ${l + 2} shells at once.` },
  { id: 'rapid', name: 'Rapid Fire', icon: '⚡', max: 5, color: '#ffe066', desc: () => 'Shoot 22% faster.' },
  { id: 'big', name: 'Big Shells', icon: '💥', max: 5, color: '#ff7b6b', desc: () => '+30% damage and bigger shells.' },
  { id: 'fire', name: 'Fire Rounds', icon: '🔥', max: 5, color: '#ff6a2a', desc: (l) => `Hits set enemies on fire (${8 + l * 6} damage a second).` },
  { id: 'ice', name: 'Ice Rounds', icon: '❄️', max: 4, color: '#8fe3ff', desc: (l) => `Hits slow enemies by ${Math.min(70, (l + 1) * 18)}%.` },
  { id: 'ricochet', name: 'Ricochet', icon: '🎱', max: 3, color: '#c79bff', desc: (l) => `Shells bounce to ${l + 1} more enem${l ? 'ies' : 'y'}.` },
  { id: 'pierce', name: 'Piercing', icon: '🗡️', max: 3, color: '#d0d6e0', desc: (l) => `Shells go through ${l + 1} more enem${l ? 'ies' : 'y'}.` },
  { id: 'grinder', name: 'Grinder', icon: '⚙️', max: 5, color: '#b0bec5', desc: (l) => `${l + 1} spinning saw${l ? 's' : ''} circle your tank.` },
  { id: 'armor', name: 'Armor Plates', icon: '🛡️', max: 5, color: '#7fd18b', desc: () => '+35 max health and faster healing.' },
  { id: 'treads', name: 'Turbo Treads', icon: '🏎️', max: 4, color: '#5ad1c8', desc: () => 'Drive 14% faster.' },
  { id: 'magnet', name: 'Magnet', icon: '🧲', max: 4, color: '#ff6ab0', desc: () => 'Grab gems and gold from further away, +15% XP.' },
  { id: 'rail', name: 'Rail Shot', icon: '☄️', max: 4, color: '#7ab8ff', desc: (l) => `Every ${7 - l} shots, fire a rail beam through everything.` },
  { id: 'treasure', name: 'Treasure Sense', icon: '💰', max: 4, color: '#ffd23f', desc: () => '+25% gold from everything.' },
];

export type WeaponId = 'cannon' | 'shotgun' | 'flamer' | 'bazooka' | 'laser' | 'minigun';

export interface WeaponDef { id: WeaponId; name: string; icon: string; ammo: number; rate: number; color: string }

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  cannon: { id: 'cannon', name: 'Cannon', icon: '🔘', ammo: Infinity, rate: 3, color: '#ffe9a8' },
  shotgun: { id: 'shotgun', name: 'Shotgun', icon: '💢', ammo: 40, rate: 1.6, color: '#ffcf6b' },
  flamer: { id: 'flamer', name: 'Flamethrower', icon: '🔥', ammo: 220, rate: 16, color: '#ff8a2a' },
  bazooka: { id: 'bazooka', name: 'Bazooka', icon: '🚀', ammo: 18, rate: 1.1, color: '#ff5a5a' },
  laser: { id: 'laser', name: 'Laser', icon: '🔆', ammo: 60, rate: 4, color: '#6bf0ff' },
  minigun: { id: 'minigun', name: 'Minigun', icon: '🌀', ammo: 260, rate: 13, color: '#fff1a0' },
};
export const PICKUP_WEAPONS: WeaponId[] = ['shotgun', 'flamer', 'bazooka', 'laser', 'minigun'];

export type EnemyKind = 'walker' | 'runner' | 'spitter' | 'brute' | 'boomer' | 'boss';

export interface EnemyDef { hp: number; speed: number; r: number; dmg: number; gold: number; xp: number; from: number }

export const ENEMIES: Record<Exclude<EnemyKind, 'boss'>, EnemyDef> = {
  walker: { hp: 34, speed: 58, r: 16, dmg: 14, gold: 2, xp: 4, from: 1 },
  runner: { hp: 20, speed: 120, r: 13, dmg: 10, gold: 2, xp: 4, from: 2 },
  spitter: { hp: 30, speed: 50, r: 15, dmg: 10, gold: 4, xp: 6, from: 3 },
  brute: { hp: 190, speed: 40, r: 26, dmg: 30, gold: 9, xp: 16, from: 4 },
  boomer: { hp: 40, speed: 92, r: 17, dmg: 0, gold: 4, xp: 6, from: 6 },
};

export type BossKind = 'rex' | 'ape' | 'squid' | 'king';
export interface BossDef { name: string; hp: number; color: string; belly: string; special: string }
export const BOSSES: Record<BossKind, BossDef> = {
  rex: { name: 'Rexzilla', hp: 3400, color: '#4caf50', belly: '#c5e1a5', special: 'Breathes fire' },
  ape: { name: 'Kong Krusher', hp: 5800, color: '#795548', belly: '#d7b899', special: 'Jumps and slams' },
  squid: { name: 'Inkopus', hp: 8500, color: '#8e5ad8', belly: '#e1bee7', special: 'Spits ink balls' },
  king: { name: 'The Monster King', hp: 15000, color: '#e53935', belly: '#ffcc80', special: 'Does it all' },
};
export const BOSS_FOR_WAVE = (wave: number): BossKind | null =>
  wave % 5 !== 0 ? null : (['rex', 'ape', 'squid', 'king'] as BossKind[])[Math.min(3, wave / 5 - 1)];

export type ShopId = 'turret' | 'towers' | 'barricade' | 'bomb' | 'knights' | 'archers' | 'repair' | 'digger' | 'pickaxe' | 'dragon';

export interface ShopDef { id: ShopId; name: string; icon: string; from: string; desc: string; base: number; grow: number; max?: number }

export const SHOP: ShopDef[] = [
  { id: 'digger', name: 'Hire a Digger', icon: '⛏️', from: 'Cookies! Cookies!', desc: 'Mines 1 gold a second for you, forever.', base: 30, grow: 1.17 },
  { id: 'pickaxe', name: 'Golden Pickaxe', icon: '🪙', from: 'Starpoculeps', desc: '+2 gold every time you hit the Gold Mine.', base: 40, grow: 1.6, max: 10 },
  { id: 'dragon', name: 'Hoard Dragon', icon: '🐉', from: 'Hoardfire', desc: 'Hoards 5 gold a second and breathes fire on zombies near the base.', base: 300, grow: 1.6, max: 4 },
  { id: 'turret', name: 'Auto Turret', icon: '🗼', from: 'Zombie Invasion', desc: 'Placed where your tank is. Shoots zombies by itself.', base: 90, grow: 1.12, max: 12 },
  { id: 'towers', name: 'Upgrade Towers', icon: '🏰', from: 'War', desc: 'Crossbow → Cannon → Rail Gun. Every turret gets stronger.', base: 260, grow: 2.2, max: 2 },
  { id: 'barricade', name: 'Barricade', icon: '🧱', from: 'Zombie Invasion', desc: 'A wall where your tank is. Zombies have to chew through it.', base: 35, grow: 1.05, max: 24 },
  { id: 'bomb', name: 'Bomb', icon: '💣', from: 'Zombie Invasion', desc: 'A hidden bomb where your tank is. Big boom when zombies step on it.', base: 30, grow: 1.03, max: 20 },
  { id: 'knights', name: '3 Knights', icon: '🛡️', from: 'War', desc: 'Tough soldiers that march out and fight.', base: 70, grow: 1.08, max: 8 },
  { id: 'archers', name: '3 Archers', icon: '🏹', from: 'War', desc: 'Shoot arrows from behind the knights.', base: 85, grow: 1.08, max: 8 },
  { id: 'repair', name: 'Repair the Core', icon: '🔧', from: 'Zombie Invasion', desc: 'Fixes 300 of the Power Core\'s health.', base: 50, grow: 1 },
];

export const TOWER_NAMES = ['Crossbow Tower', 'Cannon Tower', 'Rail Gun Tower'];

export const DAY_LEN = (wave: number) => (wave === 1 ? 75 : 50);
export const CORE_HP = 1500;
export const XP_NEED = (level: number) => Math.round(12 + level * 9 + level * level * 1.4);
export const MEGA_LEN = 12;

export const WAVE_NAMES: Record<number, string> = {
  1: 'The first night', 5: 'A giant is coming', 10: 'Something big again', 15: 'Ink in the water', 20: 'The Monster King',
};
