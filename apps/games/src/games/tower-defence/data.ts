// Tower Defence: the numbers. Towers, enemies, maps and waves all live here so the
// balance can be tuned in one place.

export const TILE = 48;
export const COLS = 22;
export const ROWS = 13;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;

/** You start with this many orbs. Each thief grabs 1/20 of them. */
export const ORBS = 100;
export const THEFT = ORBS / 20;
export const START_COINS = 220;
export const LAST_WAVE = 30;

export type TowerId =
  | 'turret'
  | 'inferno'
  | 'laser'
  | 'comet'
  | 'meteor'
  | 'tesla'
  | 'frost'
  | 'sniper'
  | 'magnet';

export interface TowerLevel {
  dmg: number; // per hit (inferno: starting damage per second)
  rate: number; // seconds between shots (inferno/laser beam ticks ignore this)
  range: number; // pixels
  extra: number; // tower-specific: splash radius, chain count, slow amount, max inferno dps...
}

export interface TowerDef {
  id: TowerId;
  name: string;
  blurb: string;
  cost: number;
  /** Cost to reach level 2 and level 3. */
  up: [number, number];
  levels: [TowerLevel, TowerLevel, TowerLevel];
  /** Can aim at a faded ghost. */
  seesGhosts?: boolean;
  /** Armor does nothing against it. */
  pierce?: boolean;
  color: string;
  key: string;
}

export const TOWERS: TowerDef[] = [
  {
    id: 'turret',
    name: 'Turret',
    blurb: 'Cheap and quick. Pew pew pew.',
    cost: 45,
    up: [45, 90],
    levels: [
      { dmg: 11, rate: 0.42, range: 120, extra: 0 },
      { dmg: 18, rate: 0.36, range: 130, extra: 0 },
      { dmg: 28, rate: 0.3, range: 140, extra: 0 },
    ],
    color: '#5aa9ff',
    key: '1',
  },
  {
    id: 'inferno',
    name: 'Inferno',
    blurb: 'A flame beam that gets hotter the longer it stays on one enemy. Melts armor.',
    cost: 112,
    up: [110, 200],
    levels: [
      { dmg: 14, rate: 0, range: 95, extra: 110 },
      { dmg: 22, rate: 0, range: 105, extra: 190 },
      { dmg: 34, rate: 0, range: 115, extra: 320 },
    ],
    pierce: true,
    color: '#ff6a2a',
    key: '2',
  },
  {
    id: 'laser',
    name: 'Laser',
    blurb: 'Zaps a long beam that goes through every enemy in a line.',
    cost: 135,
    up: [130, 230],
    levels: [
      { dmg: 42, rate: 1.4, range: 175, extra: 0 },
      { dmg: 70, rate: 1.25, range: 190, extra: 0 },
      { dmg: 115, rate: 1.1, range: 205, extra: 0 },
    ],
    color: '#ff3a7a',
    key: '3',
  },
  {
    id: 'comet',
    name: 'Comet Launcher',
    blurb: 'Lobs fiery comets that splash and set enemies on fire.',
    cost: 126,
    up: [120, 210],
    levels: [
      { dmg: 30, rate: 1.6, range: 150, extra: 52 },
      { dmg: 50, rate: 1.45, range: 160, extra: 58 },
      { dmg: 80, rate: 1.3, range: 170, extra: 66 },
    ],
    color: '#ffb02e',
    key: '4',
  },
  {
    id: 'meteor',
    name: 'Meteorite',
    blurb: 'Calls a huge meteorite down on the biggest crowd. Slow, but BOOM.',
    cost: 234,
    up: [210, 360],
    levels: [
      { dmg: 120, rate: 4.6, range: 270, extra: 72 },
      { dmg: 200, rate: 4.2, range: 290, extra: 80 },
      { dmg: 330, rate: 3.8, range: 310, extra: 90 },
    ],
    color: '#a0603a',
    key: '5',
  },
  {
    id: 'tesla',
    name: 'Tesla',
    blurb: 'Lightning jumps from enemy to enemy. Zaps ghosts too.',
    cost: 157,
    up: [150, 260],
    levels: [
      { dmg: 26, rate: 1.05, range: 115, extra: 4 },
      { dmg: 40, rate: 0.95, range: 125, extra: 5 },
      { dmg: 60, rate: 0.85, range: 135, extra: 7 },
    ],
    seesGhosts: true,
    color: '#7ae8ff',
    key: '6',
  },
  {
    id: 'frost',
    name: 'Frost',
    blurb: 'Icy puffs slow down everything nearby.',
    cost: 81,
    up: [80, 140],
    levels: [
      { dmg: 3, rate: 1, range: 100, extra: 0.4 },
      { dmg: 5, rate: 0.9, range: 110, extra: 0.5 },
      { dmg: 8, rate: 0.8, range: 120, extra: 0.6 },
    ],
    color: '#bfefff',
    key: '7',
  },
  {
    id: 'sniper',
    name: 'Sniper',
    blurb: 'Super long range, huge hits, goes through armor and spots ghosts.',
    cost: 121,
    up: [120, 220],
    levels: [
      { dmg: 85, rate: 2.2, range: 300, extra: 0 },
      { dmg: 145, rate: 2.0, range: 330, extra: 0 },
      { dmg: 240, rate: 1.8, range: 360, extra: 0 },
    ],
    seesGhosts: true,
    pierce: true,
    color: '#6b8f4a',
    key: '8',
  },
  {
    id: 'magnet',
    name: 'Orb Magnet',
    blurb: 'Yanks stolen orbs out of thieves’ hands and sends them home.',
    cost: 180,
    up: [160, 260],
    levels: [
      { dmg: 0, rate: 3, range: 110, extra: 1 },
      { dmg: 0, rate: 2, range: 125, extra: 1 },
      { dmg: 0, rate: 1.2, range: 140, extra: 2 },
    ],
    color: '#c77dff',
    key: '9',
  },
];

export const TOWER = Object.fromEntries(TOWERS.map((t) => [t.id, t])) as Record<TowerId, TowerDef>;

export type EnemyId = 'goblin' | 'imp' | 'troll' | 'ghost' | 'slime' | 'shaman';

export interface EnemyDef {
  id: EnemyId;
  name: string;
  blurb: string;
  hp: number;
  speed: number; // pixels per second
  armor: number; // taken off every hit
  reward: number;
  size: number; // body radius
  color: string;
}

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  goblin: { id: 'goblin', name: 'Sneaky Goblin', blurb: 'The basic orb thief.', hp: 55, speed: 52, armor: 0, reward: 4, size: 12, color: '#6fcf4f' },
  imp: { id: 'imp', name: 'Zippy Imp', blurb: 'Really fast, not very tough.', hp: 32, speed: 100, armor: 0, reward: 3, size: 10, color: '#ff5d5d' },
  troll: { id: 'troll', name: 'Boulder Troll', blurb: 'Slow and huge, with rock armor.', hp: 260, speed: 30, armor: 5, reward: 10, size: 18, color: '#8a9bb0' },
  ghost: { id: 'ghost', name: 'Giggle Ghost', blurb: 'Fades away so most towers can’t aim at it. Tesla and Sniper still can.', hp: 75, speed: 58, armor: 0, reward: 6, size: 12, color: '#e9ecff' },
  slime: { id: 'slime', name: 'Splat Slime', blurb: 'Splits into two little slimes when popped.', hp: 110, speed: 42, armor: 0, reward: 5, size: 15, color: '#c35bff' },
  shaman: { id: 'shaman', name: 'Mushroom Shaman', blurb: 'Heals the thieves around it.', hp: 85, speed: 46, armor: 1, reward: 8, size: 12, color: '#ffb347' },
};
export const ENEMY_ORDER: EnemyId[] = ['goblin', 'imp', 'troll', 'ghost', 'slime', 'shaman'];

export type Theme = 'meadow' | 'desert' | 'snow' | 'lava';
export interface MapDef {
  id: string;
  name: string;
  level: 'Easy' | 'Medium' | 'Hard';
  theme: Theme;
  /** Path corners in tile coordinates. The first one is off the map (the thieves' cave); the last is the orb vault. */
  path: [number, number][];
}

export const MAPS: MapDef[] = [
  {
    id: 'glacier',
    name: 'Snaky Glacier',
    level: 'Easy',
    theme: 'snow',
    path: [[-1, 6], [2, 6], [2, 1], [19, 1], [19, 4], [5, 4], [5, 8], [19, 8], [19, 11], [4, 11]],
  },
  {
    id: 'canyon',
    name: 'Zigzag Canyon',
    level: 'Medium',
    theme: 'desert',
    path: [[-1, 10], [3, 10], [3, 2], [7, 2], [7, 10], [11, 10], [11, 2], [15, 2], [15, 10], [19, 10], [19, 6], [20, 6]],
  },
  {
    id: 'meadow',
    name: 'Meadow Loop',
    level: 'Hard',
    theme: 'meadow',
    path: [[-1, 2], [4, 2], [4, 9], [9, 9], [9, 3], [14, 3], [14, 10], [18, 10], [18, 6], [20, 6]],
  },
  {
    id: 'spiral',
    name: 'Seashell Spiral',
    level: 'Easy',
    theme: 'desert',
    path: [[-1, 1], [19, 1], [19, 11], [2, 11], [2, 4], [16, 4], [16, 8], [6, 8]],
  },
  {
    id: 'stairs',
    name: 'Snowy Stairs',
    level: 'Medium',
    theme: 'snow',
    path: [[-1, 11], [5, 11], [5, 7], [2, 7], [2, 2], [9, 2], [9, 8], [13, 8], [13, 3], [18, 3], [18, 10], [20, 10]],
  },
  {
    id: 'volcano',
    name: 'Volcano Shortcut',
    level: 'Hard',
    theme: 'lava',
    path: [[-1, 3], [6, 3], [6, 10], [11, 10], [11, 3], [16, 3], [16, 8], [20, 8]],
  },
];

/** Health goes up every wave. */
export function hpScale(wave: number) {
  const w = wave - 1;
  return 1 + 0.35 * w + 0.06 * w * w;
}

export interface SpawnGroup {
  type: EnemyId;
  count: number;
  gap: number; // seconds between each
  delay: number; // seconds after the wave starts
}

/** Which enemies come in each wave. New ones are introduced one at a time, then mixed. */
export function waveGroups(wave: number): SpawnGroup[] {
  const n = wave;
  const g = (type: EnemyId, count: number, gap: number, delay = 0): SpawnGroup => ({ type, count: Math.max(1, Math.round(count)), gap, delay });
  switch (n) {
    case 1:
      return [g('goblin', 8, 1.2)];
    case 2:
      return [g('goblin', 8, 1.1), g('imp', 4, 0.9, 6)];
    case 3:
      return [g('imp', 10, 0.7), g('goblin', 6, 1, 4)];
    case 4:
      return [g('slime', 6, 1.6), g('goblin', 8, 0.9, 3)];
    case 5:
      return [g('troll', 3, 3), g('goblin', 10, 0.8, 2)];
    case 6:
      return [g('ghost', 8, 1.1), g('imp', 8, 0.6, 5)];
    case 7:
      return [g('shaman', 3, 3), g('goblin', 14, 0.7, 1), g('slime', 4, 1.5, 6)];
    case 10:
      return [g('troll', 8, 1.6), g('shaman', 4, 3, 2), g('imp', 14, 0.45, 8)];
    case 20:
      return [g('troll', 14, 1.1), g('shaman', 6, 2, 3), g('ghost', 14, 0.6, 6), g('slime', 10, 1, 10)];
    case 30:
      return [g('troll', 22, 0.9), g('shaman', 10, 1.4, 2), g('ghost', 22, 0.45, 5), g('slime', 16, 0.8, 8), g('imp', 30, 0.25, 12)];
  }
  // Mixed waves: two or three kinds, more of them as the waves go on.
  const groups: SpawnGroup[] = [];
  const base = 6 + n * 0.9;
  const kinds = ENEMY_ORDER.slice();
  // A fixed shuffle per wave so the same wave is always the same.
  let seed = n * 9301 + 49297;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const howMany = n < 12 ? 2 : 3;
  for (let i = 0; i < howMany; i++) {
    const type = kinds[i];
    const mult = type === 'troll' ? 0.35 : type === 'shaman' ? 0.3 : type === 'imp' ? 1.3 : type === 'slime' ? 0.55 : 0.9;
    const gap = Math.max(0.3, (type === 'troll' ? 2.2 : type === 'imp' ? 0.6 : 1.0) - n * 0.02);
    groups.push(g(type, base * mult, gap, i * 4));
  }
  return groups;
}

export function waveBonus(wave: number) {
  return 20 + wave * 3;
}

/** Waves past 30 (endless mode) keep getting tougher. */
export function endlessExtra(wave: number) {
  return wave > LAST_WAVE ? 1 + (wave - LAST_WAVE) * 0.12 : 1;
}
