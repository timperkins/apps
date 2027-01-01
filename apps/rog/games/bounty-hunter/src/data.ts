// The numbers and names of the game: treasure, the shop, the planets and their bosses.
// No drawing in here, so the tests can use it.
import type { Theme } from './places';

export type LootId = 'eye' | 'pouch' | 'horn' | 'trophy' | 'gem';
export const LOOT: Record<LootId, { name: string; many: string; price: number }> = {
  eye: { name: 'Robot eye', many: 'Robot eyes', price: 12 },
  pouch: { name: 'Smuggler purse', many: 'Smuggler purses', price: 18 },
  horn: { name: 'Beast horn', many: 'Beast horns', price: 35 },
  trophy: { name: 'Boss medal', many: 'Boss medals', price: 150 },
  gem: { name: 'Special gem', many: 'Special gems', price: 250 },
};
export const LOOT_IDS = Object.keys(LOOT) as LootId[];
/** Every tenth bad guy drops a special gem. */
export const GEM_EVERY = 10;
export const CHEST = 40;

export type FoeKind = 'robot' | 'lizard' | 'beast';
export const DROPS: Record<FoeKind, LootId> = { robot: 'eye', lizard: 'pouch', beast: 'horn' };

export interface Armor { name: string; price: number; hearts: number; plate: string; dark: string; cloth: string; stripe: string; visor: string }
/** Each suit is shinier than the last, up to all four colors of the special gem. */
export const ARMOR: Armor[] = [
  { name: 'Silver armor', price: 0, hearts: 6, plate: '#c3cad4', dark: '#2b2a2e', cloth: '#4a4038', stripe: '#b5552c', visor: '#5ad1ff' },
  { name: 'Emerald armor', price: 500, hearts: 8, plate: '#12b866', dark: '#17261f', cloth: '#24382e', stripe: '#d9e2ea', visor: '#c8ffd8' },
  { name: 'Ruby armor', price: 1200, hearts: 10, plate: '#d8163c', dark: '#24121a', cloth: '#3b1c26', stripe: '#e8d9c0', visor: '#ffd0c0' },
  { name: 'Gold armor', price: 2200, hearts: 13, plate: '#f5b52a', dark: '#2a2114', cloth: '#4a3a1c', stripe: '#1c1a20', visor: '#fff0a8' },
  { name: 'Gem armor', price: 3600, hearts: 16, plate: '#dfe6f2', dark: '#1c1a26', cloth: '#0aa85a', stripe: '#e01a40', visor: '#ffd45a' },
];

export interface Gun { name: string; price: number; dmg: number; every: number; speed: number; color: string; splash?: number; hold: 'one' | 'two' | 'long'; text: string }
export const GUNS: Gun[] = [
  { name: 'Blaster', price: 0, dmg: 2, every: 0.27, speed: 30, color: '#ff8a3c', hold: 'one', text: 'Your first blaster.' },
  { name: 'Twin blasters', price: 450, dmg: 2.2, every: 0.17, speed: 32, color: '#5ad1ff', hold: 'two', text: 'One in each hand.' },
  { name: 'Storm rifle', price: 1300, dmg: 2, every: 0.1, speed: 38, color: '#7dff6a', hold: 'long', text: 'Shoots super fast.' },
  { name: 'Star cannon', price: 2600, dmg: 11, every: 0.38, speed: 26, color: '#ffd24a', splash: 2.6, hold: 'long', text: 'Every shot goes boom.' },
];

export interface Pack { name: string; price: number; fuel: number; text: string }
export const PACKS: Pack[] = [
  { name: 'Jetpack', price: 0, fuel: 1.5, text: 'Fly for a short time.' },
  { name: 'Turbo jetpack', price: 400, fuel: 2.6, text: 'Fly much longer.' },
  { name: 'Comet jetpack', price: 1100, fuel: 4.5, text: 'Fly longest of all.' },
];
export interface Rocket { name: string; price: number; dmg: number; count: number; text: string }
export const ROCKETS: Rocket[] = [
  { name: 'No rockets', price: 0, dmg: 0, count: 0, text: '' },
  { name: 'Wrist rockets', price: 600, dmg: 9, count: 3, text: 'Three rockets that chase bad guys.' },
  { name: 'Rocket swarm', price: 1500, dmg: 13, count: 6, text: 'Six rockets at once.' },
];

export const SHOP = { armor: ARMOR, gun: GUNS, pack: PACKS, rocket: ROCKETS };
export type Slot = keyof typeof SHOP;
export const SLOTS: Slot[] = ['gun', 'armor', 'pack', 'rocket'];

// ---------- planets ----------

export type Move = 'volley' | 'slam' | 'charge' | 'adds' | 'rockets' | 'vanish' | 'spin' | 'wave';
export interface Boss {
  name: string;
  /** Who does the drawing: see bossBody in hunt.ts. */
  body: 'rustjaw' | 'tusk' | 'viss' | 'cinder' | 'zik' | 'zak' | 'guard' | 'glub';
  hp: number;
  moves: Move[];
  /** Bolt color. */
  color: string;
  adds?: FoeKind;
  /** What a deep voice says when this one comes out of the dark. */
  taunt: string;
}
export interface Planet {
  name: string;
  /** Said out loud when you land. */
  hello: string;
  boss: Boss;
  /** Fights at the same time. */
  second?: Boss;
  reward: number;
  camps: FoeKind[][][];
  theme: Theme;
  /** Colors of the big planet in the sky. */
  moon: [string, string, string];
  moonRing?: string;
}

// every planet is at night: cold moonlight, and mist you can't see far through
const base = { fogNear: 12, fogFar: 78, sunPower: 1.25, ambientPower: 0.85 };
const R = 'robot' as const;
const L = 'lizard' as const;
const B = 'beast' as const;

export const PLANETS: Planet[] = [
  {
    name: 'Dusty Dunes', hello: 'Three camps are out there in the dark. Stay close to the light.', reward: 200,
    boss: { name: 'Rustjaw', taunt: 'I can hear your little heart.', body: 'rustjaw', hp: 170, moves: ['volley', 'slam', 'volley'], color: '#ff4a2a' },
    camps: [[[R, R, R], [R, R, L, L]], [[R, R, L], [R, R, R, L]], [[L, L, R], [B, R, R]]],
    theme: { ...base, floor: '#a88a6a', floor2: '#7a5f4a', wall: '#6f5444', accent: '#ff7a3c', skyTop: '#090a16', skyLow: '#6e2a1c', fog: '#2b1816', sun: '#b8c4ec', ambient: '#5c628e', ambientLow: '#4a2a22', props: ['spire', 'deadtree', 'bones', 'rock'], propColor: '#6e4c3c', specks: '#c89a78', speckRise: 0.1 },
    moon: ['#c98a5a', '#8a5a48', '#ffcf9a'], moonRing: '#e8c8a0',
  },
  {
    name: 'Frost Peak', hello: 'Nobody who came here ever went home. Find the three camps.', reward: 350,
    boss: { name: 'Tuskarr', taunt: 'You will freeze in the dark.', body: 'tusk', hp: 300, moves: ['charge', 'charge', 'slam', 'wave'], color: '#8adfff' },
    camps: [[[R, R, L], [R, R, B]], [[L, L, L], [R, R, L, L]], [[B, R, R], [B, B]]],
    theme: { ...base, floor: '#c4d2e2', floor2: '#8fa4ba', wall: '#5f7082', accent: '#8adfff', skyTop: '#040812', skyLow: '#2c5068', fog: '#1a2c3a', sun: '#b4d0ff', sunPower: 0.95, ambient: '#4c6a94', ambientLow: '#25364a', props: ['pine', 'deadtree', 'ice', 'bones'], propColor: '#33484e', specks: '#dbe8f4', speckRise: -1.1 },
    moon: ['#dfeaf4', '#8fb0d0', '#bfe4ff'],
  },
  {
    name: 'Jungle Moon', hello: 'Do you feel that? Something in the trees is breathing.', reward: 550,
    boss: { name: 'Viss the Sneaky', taunt: 'I am right behind you.', body: 'viss', hp: 480, moves: ['vanish', 'volley', 'vanish', 'adds'], color: '#b8ff4a', adds: 'lizard' },
    camps: [[[L, L, L], [L, L, L, R]], [[B, L, L], [L, L, R, R]], [[L, L, R, R], [B, L, L, L]]],
    theme: { ...base, floor: '#56683e', floor2: '#36442a', wall: '#4a4c40', accent: '#b8ff4a', skyTop: '#030c0a', skyLow: '#3e5c26', fog: '#15241a', fogFar: 62, sun: '#b4e0c0', ambient: '#4c7a62', ambientLow: '#26341c', props: ['deadtree', 'mushroom', 'palm', 'deadtree'], propColor: '#3a5c34', specks: '#c8ff8a', speckRise: 0.25 },
    moon: ['#4f7a4a', '#2f5a8a', '#8ac8ff'],
  },
  {
    name: 'Lava World', hello: 'Captain Cinder hunts the hunters. Now it is hunting you.', reward: 800,
    boss: { name: 'Captain Cinder', taunt: 'Run. I like it when you run.', body: 'cinder', hp: 680, moves: ['rockets', 'volley', 'slam', 'spin'], color: '#ff6a1e' },
    camps: [[[R, R, R, B], [R, R, L, L]], [[B, B], [R, R, R, R]], [[L, L, R, R], [B, B, R]]],
    theme: { ...base, floor: '#4a3a38', floor2: '#261e20', wall: '#3c2e2e', accent: '#ff5a1e', skyTop: '#090306', skyLow: '#9a2408', fog: '#320e0a', sun: '#ff9a78', ambient: '#8a4c48', ambientLow: '#6a1e0c', props: ['spire', 'deadtree', 'vent', 'bones'], propColor: '#2e2424', specks: '#ff7a2c', speckRise: 1.2 },
    moon: ['#c2401e', '#3a1a1c', '#ff8a4a'],
  },
  {
    name: 'Crystal Moon', hello: 'Listen. The twins are whispering your name.', reward: 1100,
    boss: { name: 'Zik', taunt: 'We see you. We both see you.', body: 'zik', hp: 520, moves: ['volley', 'spin', 'rockets'], color: '#4adfff' },
    second: { name: 'Zak', taunt: '', body: 'zak', hp: 520, moves: ['slam', 'charge', 'wave'], color: '#ff5ad0' },
    camps: [[[R, R, R, R], [B, L, L, L]], [[B, B, R], [R, R, L, L, L]], [[L, L, L, L], [B, B, R, R]]],
    theme: { ...base, floor: '#5c4c78', floor2: '#3a2e54', wall: '#43385c', accent: '#c88aff', skyTop: '#05030e', skyLow: '#4c1c6c', fog: '#1e1030', sun: '#c8b8ff', ambient: '#6a58a8', ambientLow: '#341c50', props: ['crystal', 'deadtree', 'rock', 'crystal'], propColor: '#8a3ce0', specks: '#d8a8ff', speckRise: 0.3 },
    moon: ['#5ac0c8', '#6a4ab0', '#a8f0ff'], moonRing: '#d0b0ff',
  },
  {
    name: "Glub's Palace", hello: 'This is it. Big Glub has Pip, down there in the dark. Be brave.', reward: 2000,
    boss: { name: 'Big Glub', taunt: 'Welcome to your bad dream, little hunter.', body: 'glub', hp: 1100, moves: ['volley', 'rockets', 'wave', 'spin', 'adds'], color: '#c04aff', adds: 'robot' },
    second: { name: 'Iron Bodyguard', taunt: '', body: 'guard', hp: 620, moves: ['charge', 'slam', 'volley'], color: '#ffb02e' },
    camps: [[[R, R, R, R], [B, B, R, R]], [[L, L, L, L], [B, L, L, R, R]], [[B, B, B], [R, R, R, L, L]]],
    theme: { ...base, floor: '#6c5650', floor2: '#463438', wall: '#4c3a3c', accent: '#ffb02e', skyTop: '#06040c', skyLow: '#6a0e2c', fog: '#280d1a', sun: '#d8b8d8', ambient: '#70588c', ambientLow: '#461c28', props: ['statue', 'deadtree', 'spire', 'bones'], propColor: '#5a403c', specks: '#e0889c', speckRise: 0.15 },
    moon: ['#b08a5a', '#5a3a6a', '#ffb0c0'], moonRing: '#ffd8a0',
  },
];

/** Later planets have tougher bad guys, and every extra star makes a planet harder again. */
export const toughness = (planet: number, star: number) => (1 + planet * 0.42) * (1 + star * 0.55);
/** How many pieces of treasure one bad guy drops. */
export const lootCount = (planet: number, star: number) => 1 + Math.floor((planet + 1) / 3) + star;
export const bossReward = (planet: number, star: number) => Math.round(PLANETS[planet].reward * (star ? 0.5 + star * 0.25 : 1));
