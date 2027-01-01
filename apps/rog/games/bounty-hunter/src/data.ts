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

const base = { fogFar: 150, sunPower: 2.7 };
const R = 'robot' as const;
const L = 'lizard' as const;
const B = 'beast' as const;

export const PLANETS: Planet[] = [
  {
    name: 'Dusty Dunes', hello: 'Find the three camps. Then Rustjaw will come out.', reward: 200,
    boss: { name: 'Rustjaw', body: 'rustjaw', hp: 170, moves: ['volley', 'slam', 'volley'], color: '#ff4a2a' },
    camps: [[[R, R, R], [R, R, L, L]], [[R, R, L], [R, R, R, L]], [[L, L, R], [B, R, R]]],
    theme: { ...base, floor: '#c79a62', floor2: '#a87a48', wall: '#9a6a48', accent: '#ffb45c', skyTop: '#4a78b4', skyLow: '#f4c78e', fog: '#dcae80', sun: '#ffe2b0', ambient: '#a9b8d8', ambientLow: '#8a6040', props: ['rock', 'spire', 'cactus'], propColor: '#a5734c', specks: '#ffe0b0', speckRise: 0.1 },
    moon: ['#c98a5a', '#8a5a48', '#ffcf9a'], moonRing: '#e8c8a0',
  },
  {
    name: 'Frost Peak', hello: 'Brr! Three camps are hiding in the snow.', reward: 350,
    boss: { name: 'Tuskarr', body: 'tusk', hp: 300, moves: ['charge', 'charge', 'slam', 'wave'], color: '#8adfff' },
    camps: [[[R, R, L], [R, R, B]], [[L, L, L], [R, R, L, L]], [[B, R, R], [B, B]]],
    theme: { ...base, floor: '#e6eef6', floor2: '#b9cde0', wall: '#8496a8', accent: '#8adfff', skyTop: '#2f5590', skyLow: '#b4cde6', fog: '#9db8d4', fogFar: 135, sunPower: 2, sun: '#ffeed8', ambient: '#7f9cc8', ambientLow: '#4f6484', props: ['pine', 'ice', 'rock'], propColor: '#5b7f86', specks: '#ffffff', speckRise: -1.1 },
    moon: ['#dfeaf4', '#8fb0d0', '#bfe4ff'],
  },
  {
    name: 'Jungle Moon', hello: 'Sneaky lizards live here. Watch for sparkles in the air.', reward: 550,
    boss: { name: 'Viss the Sneaky', body: 'viss', hp: 480, moves: ['vanish', 'volley', 'vanish', 'adds'], color: '#b8ff4a', adds: 'lizard' },
    camps: [[[L, L, L], [L, L, L, R]], [[B, L, L], [L, L, R, R]], [[L, L, R, R], [B, L, L, L]]],
    theme: { ...base, floor: '#5f7a3c', floor2: '#465c2c', wall: '#6a6a58', accent: '#b8ff4a', skyTop: '#2f6a7a', skyLow: '#d6e6a0', fog: '#9fb884', fogFar: 115, sun: '#fff0b8', ambient: '#9fc4a8', ambientLow: '#3f4a28', props: ['palm', 'mushroom', 'rock'], propColor: '#4f9a3c', specks: '#e8ffb0', speckRise: 0.25 },
    moon: ['#4f7a4a', '#2f5a8a', '#8ac8ff'],
  },
  {
    name: 'Lava World', hello: 'Captain Cinder is a bounty hunter too. A bad one!', reward: 800,
    boss: { name: 'Captain Cinder', body: 'cinder', hp: 680, moves: ['rockets', 'volley', 'slam', 'spin'], color: '#ff6a1e' },
    camps: [[[R, R, R, B], [R, R, L, L]], [[B, B], [R, R, R, R]], [[L, L, R, R], [B, B, R]]],
    theme: { ...base, floor: '#4a3834', floor2: '#2c2222', wall: '#4b3a38', accent: '#ff5a1e', skyTop: '#2a1420', skyLow: '#e8602a', fog: '#7a3424', fogFar: 110, sun: '#ffb070', ambient: '#b08078', ambientLow: '#7a2c14', props: ['spire', 'rock', 'vent'], propColor: '#3c2e2e', specks: '#ff8a3c', speckRise: 1.2 },
    moon: ['#c2401e', '#3a1a1c', '#ff8a4a'],
  },
  {
    name: 'Crystal Moon', hello: 'Two robot twins are waiting. Zik and Zak!', reward: 1100,
    boss: { name: 'Zik', body: 'zik', hp: 520, moves: ['volley', 'spin', 'rockets'], color: '#4adfff' },
    second: { name: 'Zak', body: 'zak', hp: 520, moves: ['slam', 'charge', 'wave'], color: '#ff5ad0' },
    camps: [[[R, R, R, R], [B, L, L, L]], [[B, B, R], [R, R, L, L, L]], [[L, L, L, L], [B, B, R, R]]],
    theme: { ...base, floor: '#6b5a86', floor2: '#4c3f68', wall: '#5c5078', accent: '#c88aff', skyTop: '#140e30', skyLow: '#8a5ab4', fog: '#5e4486', fogFar: 125, sun: '#f0dcff', ambient: '#a494e0', ambientLow: '#4a3070', props: ['crystal', 'rock', 'crystal'], propColor: '#b060ff', specks: '#e8c8ff', speckRise: 0.3 },
    moon: ['#5ac0c8', '#6a4ab0', '#a8f0ff'], moonRing: '#d0b0ff',
  },
  {
    name: "Glub's Palace", hello: 'This is it. Big Glub has Pip. Go get your friend back!', reward: 2000,
    boss: { name: 'Big Glub', body: 'glub', hp: 1100, moves: ['volley', 'rockets', 'wave', 'spin', 'adds'], color: '#c04aff', adds: 'robot' },
    second: { name: 'Iron Bodyguard', body: 'guard', hp: 620, moves: ['charge', 'slam', 'volley'], color: '#ffb02e' },
    camps: [[[R, R, R, R], [B, B, R, R]], [[L, L, L, L], [B, L, L, R, R]], [[B, B, B], [R, R, R, L, L]]],
    theme: { ...base, floor: '#7d6a58', floor2: '#5a4a42', wall: '#6a5648', accent: '#ffb02e', skyTop: '#141230', skyLow: '#c86a5a', fog: '#6e4a56', fogFar: 130, sun: '#ffc48a', ambient: '#9890c8', ambientLow: '#5a3a30', props: ['statue', 'spire', 'rock'], propColor: '#8a6a4c', specks: '#ffd0a0', speckRise: 0.15 },
    moon: ['#b08a5a', '#5a3a6a', '#ffb0c0'], moonRing: '#ffd8a0',
  },
];

/** Later planets have tougher bad guys, and every extra star makes a planet harder again. */
export const toughness = (planet: number, star: number) => (1 + planet * 0.42) * (1 + star * 0.55);
/** How many pieces of treasure one bad guy drops. */
export const lootCount = (planet: number, star: number) => 1 + Math.floor((planet + 1) / 3) + star;
export const bossReward = (planet: number, star: number) => Math.round(PLANETS[planet].reward * (star ? 0.5 + star * 0.25 : 1));
