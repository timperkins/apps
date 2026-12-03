// Kage Rush numbers: zones, upgrades and outfits. Tweak balance here.

export interface Zone {
  name: string;
  sky: [string, string, string]; // top, middle, horizon
  far: string; // far silhouettes
  mid: string; // nearer silhouettes
  glow: string; // neon/accent color
  plat: string; // platform body
  platTop: string; // platform edge
  weather: 'rain' | 'leaves' | 'snow' | 'embers' | 'stars';
  music: number; // root note in Hz
}

/** The run goes through these in order, one every ZONE_LEN meters, then loops. */
export const ZONE_LEN = 600;
export const ZONES: Zone[] = [
  {
    name: 'Neon City',
    sky: ['#0b0620', '#2a0f4a', '#b0306a'],
    far: '#1c1036',
    mid: '#140a28',
    glow: '#ff3fa4',
    plat: '#0c0818',
    platTop: '#3cf2ff',
    weather: 'rain',
    music: 110,
  },
  {
    name: 'Bamboo Dusk',
    sky: ['#2a1640', '#c2456b', '#ffb36b'],
    far: '#6b2d4a',
    mid: '#28331c',
    glow: '#ffd36b',
    plat: '#3a2414',
    platTop: '#e0503a',
    weather: 'leaves',
    music: 98,
  },
  {
    name: 'Frost Temple',
    sky: ['#0d1a3a', '#3b6aa8', '#bfe6ff'],
    far: '#5f84b8',
    mid: '#22345a',
    glow: '#9ff4ff',
    plat: '#4a5a78',
    platTop: '#f4fbff',
    weather: 'snow',
    music: 123,
  },
  {
    name: 'Volcano Fortress',
    sky: ['#120404', '#4a0c0c', '#ff6a1a'],
    far: '#2c0a0a',
    mid: '#1a0606',
    glow: '#ffae2a',
    plat: '#140808',
    platTop: '#ff6a1a',
    weather: 'embers',
    music: 104,
  },
  {
    name: 'Starlight Peaks',
    sky: ['#000010', '#101a4a', '#3a2a7a'],
    far: '#1a2050',
    mid: '#0c1030',
    glow: '#b48cff',
    plat: '#0c0c22',
    platTop: '#b48cff',
    weather: 'stars',
    music: 92,
  },
];

export type UpgradeId = 'dash' | 'hearts' | 'magnet' | 'ki' | 'jump' | 'luck' | 'shield';
export interface Upgrade {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: (lvl: number) => string;
  costs: number[]; // one per level
}

export const UPGRADES: Upgrade[] = [
  {
    id: 'dash',
    name: 'Swift Dash',
    icon: '💨',
    desc: (l) => `Dash recharges in ${dashCooldown(l).toFixed(2)}s`,
    costs: [120, 300, 600, 1100, 2000],
  },
  {
    id: 'hearts',
    name: 'Iron Spirit',
    icon: '❤️',
    desc: (l) => `Start with ${3 + l} hearts`,
    costs: [400, 1500],
  },
  {
    id: 'magnet',
    name: 'Spirit Magnet',
    icon: '🧲',
    desc: (l) => `Magnet lasts ${magnetTime(l)}s`,
    costs: [150, 400, 900, 1600],
  },
  {
    id: 'ki',
    name: 'Inner Ki',
    icon: '🔥',
    desc: (l) => `Ki fills ${l ? `${Math.round((kiGain(l) - 1) * 100)}% faster` : 'at normal speed'}, Shadow Mode lasts ${feverTime(l)}s`,
    costs: [200, 500, 1000, 1800],
  },
  {
    id: 'luck',
    name: 'Golden Touch',
    icon: '🪙',
    desc: (l) => `${Math.round(goldChance(l) * 100)}% of coins are gold (worth 5)`,
    costs: [250, 700, 1500],
  },
  {
    id: 'jump',
    name: 'Cloud Step',
    icon: '☁️',
    desc: (l) => (l ? 'Triple jump unlocked!' : 'Unlock a third jump in the air'),
    costs: [900],
  },
  {
    id: 'shield',
    name: 'Smoke Charm',
    icon: '🛡️',
    desc: (l) => (l ? 'Every run starts with a shield' : 'Start every run with a shield bubble'),
    costs: [700],
  },
];

export const dashCooldown = (l: number) => 2.4 - l * 0.25;
export const magnetTime = (l: number) => 6 + l * 2;
export const kiGain = (l: number) => 1 + l * 0.25;
export const feverTime = (l: number) => 6 + l;
export const goldChance = (l: number) => 0.04 + l * 0.06;

export interface Skin {
  id: string;
  name: string;
  cost: number;
  body: string; // suit
  trim: string; // belt, wraps
  scarf: string | 'rainbow';
  eye: string; // eye glow
  skin: string; // face strip
}

export const SKINS: Skin[] = [
  { id: 'shadow', name: 'Shadow', cost: 0, body: '#1b1b28', trim: '#3a3a52', scarf: '#ff2a4a', eye: '#ffffff', skin: '#f1c9a0' },
  { id: 'crimson', name: 'Crimson Fang', cost: 300, body: '#9a1424', trim: '#2a0a10', scarf: '#f4f4f4', eye: '#ffe066', skin: '#e8b88f' },
  { id: 'frost', name: 'Frost Fox', cost: 600, body: '#e8f4ff', trim: '#5fa8d8', scarf: '#3cd6ff', eye: '#3cd6ff', skin: '#f6d6b8' },
  { id: 'jade', name: 'Jade Viper', cost: 900, body: '#145a3a', trim: '#e6c04a', scarf: '#e6c04a', eye: '#9dff6a', skin: '#c99a72' },
  { id: 'neon', name: 'Neon Phantom', cost: 1500, body: '#22103a', trim: '#ff3fa4', scarf: '#3cf2ff', eye: '#ff3fa4', skin: '#b98a66' },
  { id: 'gold', name: 'Golden Dragon', cost: 3000, body: '#d8a624', trim: '#7a4a08', scarf: '#ff5a1a', eye: '#fff4b0', skin: '#8a5a3a' },
  { id: 'rainbow', name: 'Prism Master', cost: 5000, body: '#f4f4ff', trim: '#8a6aff', scarf: 'rainbow', eye: '#ff6aff', skin: '#f1c9a0' },
];
