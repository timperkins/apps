// The lands you travel through. Each has its own woods, weather, goals and a guardian that comes
// to the camp once the goals are done. Beat it and you can move the camp to the next land.
import type { Mood } from './levels';
import type { BeastKind, Material } from './real';

export interface Land {
  name: string;
  emoji: string;
  /** Said when you arrive. */
  hello: string;
  ground: Material;
  color: string;
  /** Hollows and crests in the ground. */
  dark: string;
  light: string;
  tree: 'broad' | 'pine' | 'snowpine' | 'palm';
  /** Tints the trees: how much, and which color. */
  tint: [number, string];
  mood: Mood;
  guardian: { name: string; kind: BeastKind; color: string };
}

export const LANDS: Land[] = [
  { name: 'Snowy Woods', emoji: '🌲', hello: 'Back in the snow!', ground: 'snow', color: '#f4f8fd', dark: '#8fa9c8', light: '#ffffff', tree: 'snowpine', tint: [0, '#ffffff'], mood: 'snow', guardian: { name: 'BOSS WOLF', kind: 'dog', color: '#5d6575' } },
  { name: 'Green Forest', emoji: '🌳', hello: 'Big leafy trees! They need more chops.', ground: 'grass', color: '#a6c46c', dark: '#4c6a2c', light: '#cfe08e', tree: 'broad', tint: [0, '#ffffff'], mood: 'day', guardian: { name: 'MAD BULL', kind: 'cow', color: '#6a4028' } },
  { name: 'Cherry Valley', emoji: '🌸', hello: 'Pink trees everywhere!', ground: 'grass', color: '#c2cf8a', dark: '#d88aa8', light: '#ffd9e8', tree: 'broad', tint: [0.5, '#ff9ac4'], mood: 'dawn', guardian: { name: 'GIANT CAT', kind: 'cat', color: '#e08a3a' } },
  { name: 'Palm Beach', emoji: '🌴', hello: 'Sun, sand and palm wood!', ground: 'sand', color: '#f2d9a0', dark: '#c09a5c', light: '#fff2cc', tree: 'palm', tint: [0, '#ffffff'], mood: 'day', guardian: { name: 'MONSTER RABBIT', kind: 'rabbit', color: '#9a8f86' } },
  { name: 'Misty Swamp', emoji: '🍄', hello: 'Careful, it is foggy here.', ground: 'mud', color: '#8f9468', dark: '#3a4428', light: '#a9b07c', tree: 'broad', tint: [0.4, '#5f7a62'], mood: 'fog', guardian: { name: 'GHOST HORSE', kind: 'horse', color: '#dfe6ea' } },
  { name: 'Volcano Woods', emoji: '🌋', hello: 'The trees here are burnt black. Hot, hot, hot!', ground: 'rock', color: '#b0928a', dark: '#4a302a', light: '#c8785a', tree: 'pine', tint: [0.45, '#7a5548'], mood: 'embers', guardian: { name: 'FIRE WOLF', kind: 'dog', color: '#b83a1c' } },
  { name: 'Thunder Hills', emoji: '⚡', hello: 'Hold on to your hat, a storm is coming!', ground: 'grass', color: '#9cb88e', dark: '#33482f', light: '#a6bd94', tree: 'pine', tint: [0.2, '#5a7a8a'], mood: 'storm', guardian: { name: 'THUNDER BULL', kind: 'cow', color: '#3c4670' } },
  { name: 'Moon Forest', emoji: '🌙', hello: 'Trees on the Moon! Who planted those?', ground: 'moon', color: '#b4b4c4', dark: '#4a4a5e', light: '#dcdcea', tree: 'broad', tint: [0.5, '#a07ae0'], mood: 'night', guardian: { name: 'KING OF THE WOLVES', kind: 'dog', color: '#d8a42a' } },
];
export const landAt = (n: number): Land => LANDS[n % LANDS.length];

/** Wood sells for this much more in each land. */
export const landPay = (n: number) => 1 + n * 0.6;
/** Chops a tree needs. */
export const landHits = (n: number) => 3 + Math.min(4, n);
export const guardianHp = (n: number) => 40 + n * 45;

export type Stat = 'trees' | 'sold' | 'upgrades' | 'golden' | 'hired' | 'earned' | 'belt' | 'escapes' | 'guardian';
export interface Goal {
  text: string;
  stat: Stat;
  target: number;
  reward: number;
}

const FIRST: Goal[] = [
  { text: 'Chop 3 trees', stat: 'trees', target: 3, reward: 20 },
  { text: 'Sell 10 logs', stat: 'sold', target: 10, reward: 30 },
  { text: 'Buy an upgrade', stat: 'upgrades', target: 1, reward: 30 },
  { text: 'Chop a golden tree', stat: 'golden', target: 1, reward: 50 },
  { text: 'Hire a woodcutter', stat: 'hired', target: 1, reward: 60 },
  { text: 'Sell 50 logs', stat: 'sold', target: 50, reward: 100 },
  { text: 'Get away from the wolf', stat: 'escapes', target: 1, reward: 80 },
  { text: 'Build the wood belt', stat: 'belt', target: 1, reward: 100 },
  { text: 'Earn 1,000 eeeddd', stat: 'earned', target: 1000, reward: 200 },
  { text: 'Chop 3 golden trees', stat: 'golden', target: 3, reward: 200 },
  { text: 'Sell 200 logs', stat: 'sold', target: 200, reward: 400 },
  { text: `Beat the ${LANDS[0].guardian.name}`, stat: 'guardian', target: 1, reward: 300 },
];

/** The goals of a land. In the later lands they count from when you got there. */
export function goalsOf(land: number): Goal[] {
  if (land === 0) return FIRST;
  const n = land;
  const pay = (v: number) => Math.round((v * landPay(n)) / 10) * 10;
  return [
    { text: `Chop ${10 + n * 5} trees`, stat: 'trees', target: 10 + n * 5, reward: pay(150) },
    { text: `Sell ${50 + n * 25} logs`, stat: 'sold', target: 50 + n * 25, reward: pay(200) },
    { text: 'Buy 2 upgrades', stat: 'upgrades', target: 2, reward: pay(250) },
    { text: 'Chop 2 golden trees', stat: 'golden', target: 2, reward: pay(250) },
    { text: `Sell ${120 + n * 50} logs`, stat: 'sold', target: 120 + n * 50, reward: pay(400) },
    { text: 'Get away from the wolf', stat: 'escapes', target: 1, reward: pay(200) },
    { text: `Earn ${pay(4000).toLocaleString('en-US')} eeeddd`, stat: 'earned', target: pay(4000), reward: pay(600) },
    { text: `Beat the ${landAt(n).guardian.name}`, stat: 'guardian', target: 1, reward: pay(800) },
  ];
}

/** Every goal done: time to go. */
export const goalAt = (land: number, i: number): Goal | null => goalsOf(land)[i] ?? null;
