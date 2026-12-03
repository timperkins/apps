// Doomvault: all the numbers. Heroes, monsters, bosses, upgrades and the dungeon themes.

export type HeroId = 'knight' | 'ranger' | 'wizard';

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  blurb: string;
  hp: number;
  speed: number;
  damage: number;
  cooldown: number; // seconds between primary attacks
  attack: string;
  special: string;
  specialCd: number;
  colors: { body: string; trim: string; skin: string; accent: string };
}

export const HEROES: HeroDef[] = [
  {
    id: 'knight',
    name: 'Sir Brakka',
    title: 'The Iron Knight',
    blurb: 'Tough as a castle wall. Big sword swings hit everything in front of you.',
    hp: 130, speed: 150, damage: 16, cooldown: 0.36,
    attack: 'Sword Slash', special: 'Whirlwind', specialCd: 7,
    colors: { body: '#9aa7b8', trim: '#e9c54a', skin: '#f1c9a0', accent: '#d8433b' },
  },
  {
    id: 'ranger',
    name: 'Vex',
    title: 'The Shadow Ranger',
    blurb: 'Super fast. Arrows fly through monsters. Stay far away and shoot shoot shoot.',
    hp: 95, speed: 172, damage: 11, cooldown: 0.24,
    attack: 'Piercing Arrow', special: 'Arrow Storm', specialCd: 6,
    colors: { body: '#3f7a46', trim: '#b5884a', skin: '#e0b088', accent: '#9be36a' },
  },
  {
    id: 'wizard',
    name: 'Zorbo',
    title: 'The Storm Wizard',
    blurb: 'Magic bolts chase monsters. Call down a METEOR to blow up whole rooms.',
    hp: 85, speed: 156, damage: 14, cooldown: 0.4,
    attack: 'Seeker Bolt', special: 'Meteor', specialCd: 6,
    colors: { body: '#5a3fb0', trim: '#ffd84a', skin: '#f1c9a0', accent: '#7ae8ff' },
  },
];

export type AI = 'chase' | 'erratic' | 'ranged' | 'turret' | 'charger' | 'phaser' | 'tank' | 'mimic' | 'splitter';

export interface MonsterDef {
  id: string;
  name: string;
  hp: number;
  speed: number;
  damage: number; // contact / bullet damage
  radius: number;
  ai: AI;
  xp: number;
  color: string;
  color2: string;
  shootCd?: number;
  bulletSpeed?: number;
  bulletColor?: string;
  splitInto?: string;
}

export const MONSTERS: Record<string, MonsterDef> = {
  slime: { id: 'slime', name: 'Goo Blob', hp: 26, speed: 70, damage: 8, radius: 13, ai: 'splitter', xp: 3, color: '#6fd64f', color2: '#3d9a2b', splitInto: 'minislime' },
  minislime: { id: 'minislime', name: 'Mini Goo', hp: 9, speed: 105, damage: 5, radius: 8, ai: 'chase', xp: 1, color: '#8ce86b', color2: '#3d9a2b' },
  bat: { id: 'bat', name: 'Screech Bat', hp: 12, speed: 150, damage: 6, radius: 9, ai: 'erratic', xp: 2, color: '#7a4fb0', color2: '#3a2058' },
  goblin: { id: 'goblin', name: 'Stabby Goblin', hp: 30, speed: 105, damage: 10, radius: 12, ai: 'chase', xp: 4, color: '#8fb94a', color2: '#5a3a1a' },
  shroom: { id: 'shroom', name: 'Spore Shroom', hp: 34, speed: 0, damage: 8, radius: 14, ai: 'turret', xp: 4, color: '#e0483a', color2: '#f6e2c4', shootCd: 1.9, bulletSpeed: 170, bulletColor: '#c3ff5a' },
  archer: { id: 'archer', name: 'Bone Archer', hp: 32, speed: 85, damage: 10, radius: 12, ai: 'ranged', xp: 5, color: '#e8e2cf', color2: '#6b5a44', shootCd: 1.6, bulletSpeed: 260, bulletColor: '#f4f0e0' },
  ghost: { id: 'ghost', name: 'Wail Ghost', hp: 28, speed: 80, damage: 10, radius: 12, ai: 'phaser', xp: 5, color: '#cfe8ff', color2: '#6f8fc0' },
  boneknight: { id: 'boneknight', name: 'Bone Knight', hp: 70, speed: 70, damage: 16, radius: 15, ai: 'charger', xp: 8, color: '#d8d2bf', color2: '#5b6474' },
  imp: { id: 'imp', name: 'Fire Imp', hp: 36, speed: 110, damage: 12, radius: 11, ai: 'ranged', xp: 6, color: '#ff6a2a', color2: '#7a1a0a', shootCd: 1.3, bulletSpeed: 240, bulletColor: '#ffb43a' },
  golem: { id: 'golem', name: 'Lava Golem', hp: 150, speed: 55, damage: 22, radius: 21, ai: 'tank', xp: 14, color: '#4a3a38', color2: '#ff7a2a' },
  magma: { id: 'magma', name: 'Magma Blob', hp: 44, speed: 80, damage: 12, radius: 14, ai: 'splitter', xp: 5, color: '#ff8a2a', color2: '#9a2a0a', splitInto: 'minimagma' },
  minimagma: { id: 'minimagma', name: 'Mini Magma', hp: 14, speed: 115, damage: 7, radius: 8, ai: 'chase', xp: 1, color: '#ffb05a', color2: '#9a2a0a' },
  mimic: { id: 'mimic', name: 'Chomp Chest', hp: 90, speed: 125, damage: 16, radius: 15, ai: 'mimic', xp: 16, color: '#b57d42', color2: '#e9c54a' },
};

export interface BossDef {
  id: string;
  name: string;
  title: string;
  hp: number;
  radius: number;
  color: string;
  color2: string;
}

export const BOSSES: BossDef[] = [
  { id: 'gloop', name: 'KING GLOOP', title: 'Lord of the Slime Pits', hp: 1300, radius: 46, color: '#5fd14a', color2: '#2d7a20' },
  { id: 'rattle', name: 'RATTLEBONES', title: 'The Skeleton Colossus', hp: 2100, radius: 44, color: '#ece5cf', color2: '#3a3530' },
  { id: 'infernox', name: 'INFERNOX', title: 'The Ember Wyrm', hp: 3200, radius: 50, color: '#d8402a', color2: '#ffb43a' },
];

export interface Theme {
  name: string;
  floor: string;
  floor2: string;
  wallTop: string;
  wallFace: string;
  wallEdge: string;
  fog: string; // darkness color
  light: string; // torch glow
  monsters: string[];
  deco: string[];
}

export const THEMES: Theme[] = [
  {
    name: 'The Mossy Crypt', floor: '#33403a', floor2: '#2e3a34', wallTop: '#1c2219', wallFace: '#56684c', wallEdge: '#8faa78',
    fog: '8,14,10', light: '255,190,110', monsters: ['slime', 'bat', 'goblin', 'shroom'], deco: ['moss', 'bones', 'mushroom'],
  },
  {
    name: 'The Bone Catacombs', floor: '#36333d', floor2: '#302d37', wallTop: '#1c1a22', wallFace: '#5e586a', wallEdge: '#aaa2b8',
    fog: '10,8,16', light: '170,200,255', monsters: ['archer', 'ghost', 'boneknight', 'bat', 'goblin'], deco: ['bones', 'skull', 'candle'],
  },
  {
    name: 'The Molten Core', floor: '#3a2b28', floor2: '#342522', wallTop: '#22140f', wallFace: '#6a4436', wallEdge: '#ff8a4a',
    fog: '18,6,4', light: '255,140,60', monsters: ['imp', 'golem', 'magma', 'ghost', 'archer'], deco: ['crack', 'ember', 'skull'],
  },
];

export const FLOORS_PER_THEME = 4; // the 4th floor of each theme is a boss floor
export const LAST_FLOOR = 12;
export const SHOP_FLOORS = new Set([2, 6, 10]);

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export const RARITY_COLOR: Record<Rarity, string> = { common: '#c9d2dc', rare: '#5ab0ff', epic: '#c77dff', legendary: '#ffb43a' };
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 60, rare: 28, epic: 10, legendary: 3 };

export interface Stats {
  maxHp: number;
  speed: number;
  damage: number;
  cooldown: number; // multiplier, lower is faster
  crit: number; // chance 0..1
  critMult: number;
  multishot: number; // extra projectiles / sword waves
  pierce: number;
  size: number; // attack size multiplier
  lifesteal: number; // chance to heal 1 on hit
  armor: number; // flat damage reduction
  magnet: number; // pickup radius
  dashCd: number;
  specialCd: number; // multiplier
  regen: number; // hp per second
  luck: number;
  // special powers
  thorns: number;
  boomOnKill: number; // chance
  chain: number; // chance of chain lightning on hit
  frost: number; // slow chance
  burn: number; // burn chance
  orbit: number; // spinning blades
  pets: number; // little dragons
  dashHurt: boolean;
  revive: number;
  goldMult: number;
}

export function baseStats(h: HeroDef): Stats {
  return {
    maxHp: h.hp, speed: h.speed, damage: h.damage, cooldown: 1, crit: 0.05, critMult: 2, multishot: 0, pierce: h.id === 'ranger' ? 1 : 0,
    size: 1, lifesteal: 0, armor: 0, magnet: 70, dashCd: 1.1, specialCd: 1, regen: 0, luck: 0,
    thorns: 0, boomOnKill: 0, chain: 0, frost: 0, burn: 0, orbit: 0, pets: 0, dashHurt: false, revive: 0, goldMult: 1,
  };
}

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  icon: string;
  rarity: Rarity;
  max?: number; // how many times you can take it
  apply: (s: Stats) => void;
}

export const UPGRADES: Upgrade[] = [
  // commons
  { id: 'power', name: 'Power Up', desc: '+20% damage', icon: '⚔️', rarity: 'common', apply: (s) => { s.damage *= 1.2; } },
  { id: 'speedy', name: 'Quick Hands', desc: 'Attack 12% faster', icon: '✋', rarity: 'common', apply: (s) => { s.cooldown *= 0.88; } },
  { id: 'heart', name: 'Big Heart', desc: '+25 max HP and heal 25', icon: '❤️', rarity: 'common', apply: (s) => { s.maxHp += 25; } },
  { id: 'boots', name: 'Zoom Boots', desc: '+10% move speed', icon: '👟', rarity: 'common', max: 5, apply: (s) => { s.speed *= 1.1; } },
  { id: 'magnet', name: 'Loot Magnet', desc: 'Grab coins and XP from farther', icon: '🧲', rarity: 'common', max: 4, apply: (s) => { s.magnet += 45; } },
  { id: 'armor', name: 'Thick Armor', desc: 'Take 2 less damage from every hit', icon: '🛡️', rarity: 'common', max: 5, apply: (s) => { s.armor += 2; } },
  { id: 'crit', name: 'Lucky Strike', desc: '+8% chance of a CRITICAL hit', icon: '🎯', rarity: 'common', max: 6, apply: (s) => { s.crit += 0.08; } },
  { id: 'dash', name: 'Shadow Step', desc: 'Dash comes back 20% faster', icon: '💨', rarity: 'common', max: 3, apply: (s) => { s.dashCd *= 0.8; } },
  { id: 'regen', name: 'Troll Blood', desc: 'Heal 1 HP every second', icon: '🩸', rarity: 'common', max: 4, apply: (s) => { s.regen += 1; } },
  // rares
  { id: 'multi', name: 'Double Trouble', desc: '+1 extra projectile (Knight: sword waves)', icon: '✌️', rarity: 'rare', max: 4, apply: (s) => { s.multishot += 1; } },
  { id: 'big', name: 'Giant Swings', desc: 'Attacks are 25% bigger', icon: '🔍', rarity: 'rare', max: 3, apply: (s) => { s.size *= 1.25; } },
  { id: 'pierce', name: 'Spear Tips', desc: 'Shots go through +1 more monster', icon: '📌', rarity: 'rare', max: 3, apply: (s) => { s.pierce += 1; } },
  { id: 'vamp', name: 'Vampire Fang', desc: '10% chance to heal 2 HP on hit', icon: '🧛', rarity: 'rare', max: 3, apply: (s) => { s.lifesteal += 0.1; } },
  { id: 'thorns', name: 'Cactus Armor', desc: 'Monsters that touch you take 15 damage', icon: '🌵', rarity: 'rare', max: 3, apply: (s) => { s.thorns += 15; } },
  { id: 'frost', name: 'Frost Touch', desc: '20% chance to freeze monsters (slow)', icon: '❄️', rarity: 'rare', max: 3, apply: (s) => { s.frost += 0.2; } },
  { id: 'burn', name: 'Flame Touch', desc: '20% chance to set monsters on fire', icon: '🔥', rarity: 'rare', max: 3, apply: (s) => { s.burn += 0.2; } },
  { id: 'cooldown', name: 'Rune Stone', desc: 'Special power comes back 20% faster', icon: '🔷', rarity: 'rare', max: 3, apply: (s) => { s.specialCd *= 0.8; } },
  { id: 'greed', name: 'Dragon Greed', desc: '+50% gold', icon: '💰', rarity: 'rare', max: 2, apply: (s) => { s.goldMult += 0.5; s.luck += 1; } },
  // epics
  { id: 'orbit', name: 'Orbiting Blades', desc: 'A magic blade spins around you', icon: '🌀', rarity: 'epic', max: 4, apply: (s) => { s.orbit += 1; } },
  { id: 'chain', name: 'Thunder Ring', desc: '20% chance hits zap lightning to 3 more monsters', icon: '⚡', rarity: 'epic', max: 3, apply: (s) => { s.chain += 0.2; } },
  { id: 'boom', name: 'Boom Belt', desc: 'Monsters have a 30% chance to EXPLODE when they die', icon: '💣', rarity: 'epic', max: 3, apply: (s) => { s.boomOnKill += 0.3; } },
  { id: 'ghostdash', name: 'Ghost Dash', desc: 'Dashing through monsters hurts them a lot', icon: '👻', rarity: 'epic', max: 1, apply: (s) => { s.dashHurt = true; } },
  { id: 'pet', name: 'Pet Dragon', desc: 'A baby dragon follows you and spits fire', icon: '🐉', rarity: 'epic', max: 3, apply: (s) => { s.pets += 1; } },
  // legendaries
  { id: 'phoenix', name: 'Phoenix Feather', desc: 'Come back to life once with full HP', icon: '🪶', rarity: 'legendary', max: 2, apply: (s) => { s.revive += 1; } },
  { id: 'berserk', name: 'Berserker Crown', desc: '+50% damage, +10% attack speed, +15% crit', icon: '👑', rarity: 'legendary', max: 1, apply: (s) => { s.damage *= 1.5; s.cooldown *= 0.9; s.crit += 0.15; } },
  { id: 'storm', name: 'Godstorm', desc: '+2 projectiles and +1 pierce', icon: '🌩️', rarity: 'legendary', max: 1, apply: (s) => { s.multishot += 2; s.pierce += 1; } },
];

export const XP_FOR_LEVEL = (lvl: number) => Math.round(8 + lvl * 7 + lvl * lvl * 1.4);
