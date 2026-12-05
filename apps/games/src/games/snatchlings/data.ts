// Snatchlings: creatures, rarities and the map. Original names and art (drawn in code in render.ts).

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'mythic' | 'cosmic';
export type Shape = 'round' | 'tall' | 'wide' | 'bean';

export const RARITIES: Record<Rarity, { label: string; color: string; weight: number }> = {
  common: { label: 'Common', color: '#9aa5b1', weight: 60 },
  rare: { label: 'Rare', color: '#3d8bff', weight: 25 },
  epic: { label: 'Epic', color: '#b05cff', weight: 10 },
  legendary: { label: 'Legendary', color: '#ffb020', weight: 4 },
  mythic: { label: 'Mythic', color: '#ff3d6e', weight: 0.9 },
  cosmic: { label: 'Cosmic', color: '#5ff2ff', weight: 0.15 },
};

export interface Creature {
  name: string;
  rarity: Rarity;
  price: number;
  /** Cash per second while it sits on one of your pedestals. */
  income: number;
  body: string;
  belly: string;
  shape: Shape;
  /** Emoji worn on top or held. */
  prop: string;
  /** Extra look: antennae, horns, ears or a crown. */
  extra?: 'antennae' | 'horns' | 'ears' | 'crown' | 'halo';
}

export const CREATURES: Creature[] = [
  { name: 'Blobbo Jellini', rarity: 'common', price: 25, income: 1, body: '#7fd36b', belly: '#c8f2b8', shape: 'round', prop: '🫧' },
  { name: 'Sockrates', rarity: 'common', price: 40, income: 2, body: '#e0e0e8', belly: '#ff7a7a', shape: 'tall', prop: '📜' },
  { name: 'Pebblino', rarity: 'common', price: 60, income: 3, body: '#9b9488', belly: '#c9c2b6', shape: 'wide', prop: '🌱' },
  { name: 'Noodle Nugget', rarity: 'common', price: 80, income: 4, body: '#f2c45a', belly: '#fde7a8', shape: 'bean', prop: '🍜' },
  { name: 'Toastoni', rarity: 'common', price: 110, income: 5, body: '#d99a52', belly: '#f6d7a6', shape: 'wide', prop: '🧈', extra: 'ears' },
  { name: 'Bananito Bandito', rarity: 'rare', price: 280, income: 11, body: '#ffe14d', belly: '#fff3a6', shape: 'tall', prop: '🍌', extra: 'antennae' },
  { name: 'Waffle Walrusso', rarity: 'rare', price: 400, income: 16, body: '#c98a4b', belly: '#eac08f', shape: 'wide', prop: '🧇' },
  { name: 'Cactus Cuddlino', rarity: 'rare', price: 550, income: 22, body: '#4caf6a', belly: '#9fe0a9', shape: 'tall', prop: '🌵' },
  { name: 'Bubblegum Bonkers', rarity: 'rare', price: 700, income: 27, body: '#ff8ad8', belly: '#ffd0f0', shape: 'round', prop: '🍬', extra: 'ears' },
  { name: 'Pizzasaurus Rex', rarity: 'epic', price: 2200, income: 70, body: '#ff7f3f', belly: '#ffd27a', shape: 'tall', prop: '🍕', extra: 'horns' },
  { name: 'Burrito Bandoleero', rarity: 'epic', price: 3000, income: 95, body: '#e8c27a', belly: '#9ad35a', shape: 'bean', prop: '🌯' },
  { name: 'Teapot Tornado', rarity: 'epic', price: 4000, income: 125, body: '#6fc7d9', belly: '#d3f4fa', shape: 'round', prop: '🫖' },
  { name: 'Sushi Samurollo', rarity: 'epic', price: 5200, income: 160, body: '#f5f5f5', belly: '#ff8a6a', shape: 'wide', prop: '🍣', extra: 'horns' },
  { name: 'Disco Llamarama', rarity: 'legendary', price: 16000, income: 420, body: '#f6e7ff', belly: '#ffffff', shape: 'tall', prop: '🪩', extra: 'ears' },
  { name: 'Sir Pickle von Crunch', rarity: 'legendary', price: 24000, income: 620, body: '#5c9e3a', belly: '#a8d97e', shape: 'bean', prop: '🎩' },
  { name: 'Moonmelon Mage', rarity: 'legendary', price: 36000, income: 900, body: '#77d36f', belly: '#ff6b7a', shape: 'round', prop: '🔮', extra: 'antennae' },
  { name: 'Toaster Dragonini', rarity: 'mythic', price: 160000, income: 3400, body: '#c0c6cf', belly: '#ff9a3c', shape: 'wide', prop: '🔥', extra: 'horns' },
  { name: 'Galaxy Goose Gigante', rarity: 'mythic', price: 260000, income: 5200, body: '#3b2a7a', belly: '#9c7bff', shape: 'tall', prop: '🌌', extra: 'halo' },
  { name: 'The Big Cheese Emperor', rarity: 'cosmic', price: 1500000, income: 28000, body: '#ffd23f', belly: '#fff0a0', shape: 'round', prop: '🧀', extra: 'crown' },
];

/** Picks a creature for the parade, rarer ones less often. */
export function rollCreature(rand: () => number): number {
  const total = CREATURES.reduce((s, c) => s + RARITIES[c.rarity].weight / countOf(c.rarity), 0);
  let r = rand() * total;
  for (let i = 0; i < CREATURES.length; i++) {
    r -= RARITIES[CREATURES[i].rarity].weight / countOf(CREATURES[i].rarity);
    if (r <= 0) return i;
  }
  return 0;
}
const counts = new Map<Rarity, number>();
function countOf(r: Rarity) {
  if (!counts.has(r)) counts.set(r, CREATURES.filter((c) => c.rarity === r).length);
  return counts.get(r)!;
}

// ---------- the map ----------

export const W = 1800;
export const H = 1200;
export const LANE_Y = 600;
export const LANE_H = 130;
export const WALL = 16;
export const BASE_W = 520;
export const BASE_H = 400;
export const DOOR_W = 150;
export const PEDS = 8;
export const MAX_BASES = 6;

export interface Rect { x: number; y: number; w: number; h: number }
export interface BaseShape {
  rect: Rect;
  top: boolean; // true: above the parade, door in the bottom wall
  door: Rect; // the gap in the wall (blocked for others while locked)
  doorIn: { x: number; y: number }; // just inside the door
  doorOut: { x: number; y: number }; // just outside the door
  peds: { x: number; y: number }[];
  button: { x: number; y: number };
  spawn: { x: number; y: number };
  walls: Rect[];
}

export const BASES: BaseShape[] = Array.from({ length: MAX_BASES }, (_, i) => {
  const top = i < 3;
  const x = 60 + (i % 3) * 580;
  const y = top ? 60 : H - 60 - BASE_H;
  const rect = { x, y, w: BASE_W, h: BASE_H };
  const cx = x + BASE_W / 2;
  const doorY = top ? y + BASE_H - WALL : y;
  const door = { x: cx - DOOR_W / 2, y: doorY, w: DOOR_W, h: WALL };
  const inward = top ? -1 : 1;
  const walls: Rect[] = [
    top ? { x, y, w: BASE_W, h: WALL } : { x, y: y + BASE_H - WALL, w: BASE_W, h: WALL }, // back wall
    { x, y, w: WALL, h: BASE_H },
    { x: x + BASE_W - WALL, y, w: WALL, h: BASE_H },
    { x, y: doorY, w: door.x - x, h: WALL },
    { x: door.x + DOOR_W, y: doorY, w: x + BASE_W - door.x - DOOR_W, h: WALL },
  ];
  // two rows of four: the back row against the back wall, the second row 110 closer to the door
  const backY = top ? y + 85 : y + BASE_H - 85;
  const peds = Array.from({ length: PEDS }, (_, k) => ({ x: x + 80 + (k % 4) * 120, y: backY - inward * Math.floor(k / 4) * 110 }));
  return {
    rect, top, door, walls, peds,
    doorIn: { x: cx, y: doorY + (top ? -40 : WALL + 40) },
    doorOut: { x: cx, y: doorY + (top ? WALL + 40 : -40) },
    button: { x: cx + 170, y: doorY + (top ? -50 : WALL + 50) },
    spawn: { x: cx - 150, y: doorY + (top ? -60 : WALL + 60) },
  };
});

export const COLORS = ['#ff5a5a', '#3d8bff', '#3ccf6e', '#ffb020', '#b05cff', '#ff7ac6', '#22d3d3', '#ff8a3d'];

export const fmt = (n: number) => {
  n = Math.floor(n);
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
  if (n >= 1e4) return `$${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`;
  return `$${n.toLocaleString('en-US')}`;
};
