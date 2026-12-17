// Mine's numbers, from Tim's handwritten page: blocks, ores and what they sell for, the shop (blocks, tools and
// weapons), and the round timing (the map shrinks 25 blocks every 5 minutes, or as soon as 2 people are left).

// ---------- blocks ----------
export const B = {
  air: 0, grass: 1, dirt: 2, stone: 3, bedrock: 4,
  coal: 5, copper: 6, iron: 7, gold: 8, ruby: 9, diamond: 10,
  log: 11, leaves: 12, planks: 13, glass: 14, obsidian: 15, tnt: 16, bricks: 17, sand: 18,
  carpet: 19, wallpaper: 20, frame: 21, quartz: 22, lamp: 23, cobble: 24, gravel: 25,
} as const;
export type BlockId = number;

export interface BlockDef {
  name: string;
  /** Seconds to break with bare hands (pickaxes divide it). 0: breaks at once. -1: can't be broken. */
  hard: number;
  /** Pickaxe tier needed to break it at all (0 = hands are fine). */
  tier: number;
  /** What you get: a block for your hotbar, or an ore for your bag. */
  drop?: string;
  /** See-through (glass, leaves): faces next to it are still drawn. */
  clear?: boolean;
  /** The colour bits fly off in when it breaks. */
  color: string;
}
export const BLOCKS: BlockDef[] = [];
const def = (id: number, d: BlockDef) => { BLOCKS[id] = d; };
def(B.air, { name: 'Air', hard: 0, tier: 0, color: '#000' });
def(B.grass, { name: 'Grass', hard: 0.6, tier: 0, drop: 'dirt', color: '#5fae3e' });
def(B.dirt, { name: 'Dirt', hard: 0.5, tier: 0, drop: 'dirt', color: '#8a5a36' });
def(B.stone, { name: 'Stone', hard: 3, tier: 1, drop: 'cobble', color: '#8b8f96' });
def(B.bedrock, { name: 'Bedrock', hard: -1, tier: 99, color: '#333' });
def(B.coal, { name: 'Coal Ore', hard: 3.6, tier: 1, drop: 'coal', color: '#2b2b2b' });
def(B.copper, { name: 'Copper Ore', hard: 4, tier: 1, drop: 'copper', color: '#d0773a' });
def(B.iron, { name: 'Iron Ore', hard: 4.5, tier: 2, drop: 'iron', color: '#d9b59a' });
def(B.gold, { name: 'Gold Ore', hard: 5, tier: 3, drop: 'gold', color: '#ffd23a' });
def(B.ruby, { name: 'Ruby Ore', hard: 6, tier: 3, drop: 'ruby', color: '#e0244a' });
def(B.diamond, { name: 'Diamond Ore', hard: 7, tier: 4, drop: 'diamond', color: '#5fe8e0' });
def(B.log, { name: 'Log', hard: 2.2, tier: 0, drop: 'planks', color: '#7a5532' });
def(B.leaves, { name: 'Leaves', hard: 0.25, tier: 0, clear: true, color: '#3f8f2c' });
def(B.planks, { name: 'Planks', hard: 2, tier: 0, drop: 'planks', color: '#c08f55' });
def(B.glass, { name: 'Glass', hard: 0.4, tier: 0, clear: true, color: '#cfefff' });
def(B.obsidian, { name: 'Obsidian', hard: 30, tier: 4, drop: 'obsidian', color: '#2a1a40' });
def(B.tnt, { name: 'TNT', hard: 0, tier: 0, drop: 'tnt', color: '#d0302a' });
def(B.bricks, { name: 'Bricks', hard: 4, tier: 1, drop: 'bricks', color: '#a8513c' });
def(B.sand, { name: 'Sand', hard: 0.5, tier: 0, drop: 'sand', color: '#e8d49a' });
def(B.carpet, { name: 'Carpet', hard: -1, tier: 99, color: '#b03040' });
def(B.wallpaper, { name: 'Wallpaper', hard: -1, tier: 99, color: '#e8d8b0' });
def(B.frame, { name: 'Portal Frame', hard: -1, tier: 99, color: '#2a1a40' });
def(B.quartz, { name: 'Quartz', hard: -1, tier: 99, color: '#f0ece4' });
def(B.lamp, { name: 'Lamp', hard: -1, tier: 99, color: '#ffe08a' });
def(B.cobble, { name: 'Cobblestone', hard: 3, tier: 1, drop: 'cobble', color: '#7c7f84' });
def(B.gravel, { name: 'Gravel', hard: 0.7, tier: 0, drop: 'cobble', color: '#8d8580' });

export const solid = (b: number) => b !== B.air;
export const clear = (b: number) => b === B.air || !!BLOCKS[b]?.clear;

// ---------- ores you sell ----------
export interface Ore { id: string; name: string; icon: string; price: number }
export const ORES: Ore[] = [
  { id: 'coal', name: 'Coal', icon: '⚫', price: 2 },
  { id: 'copper', name: 'Copper', icon: '🟠', price: 5 },
  { id: 'iron', name: 'Iron', icon: '⚪', price: 12 },
  { id: 'gold', name: 'Gold', icon: '🟡', price: 30 },
  { id: 'ruby', name: 'Ruby', icon: '🔴', price: 70 },
  { id: 'diamond', name: 'Diamond', icon: '💎', price: 160 },
];
export const ORE_BY_ID = Object.fromEntries(ORES.map((o) => [o.id, o]));

// ---------- things you hold ----------
export type Kind = 'pick' | 'sword' | 'bow' | 'block' | 'food' | 'tnt' | 'arrows' | 'armor';
export interface Item {
  id: string; name: string; icon: string; kind: Kind;
  /** Pickaxes: how much faster than hands, and the tier of block they can break. */
  speed?: number; tier?: number;
  /** Swords and fists: damage per hit. Bows: the most damage a full pull does. */
  dmg?: number;
  /** Armor: how much damage it takes off (0.4 = 40%). */
  guard?: number;
  /** Food: health back. */
  heal?: number;
  /** Blocks: the block it places. */
  block?: number;
  /** Shop: price in coins, and how many you get for it. */
  price?: number; count?: number;
  about?: string;
}
export const ITEMS: Item[] = [
  // pickaxes (you start with the wooden one)
  { id: 'pick0', name: 'Wooden Pickaxe', icon: '⛏️', kind: 'pick', speed: 2, tier: 1, about: 'Breaks stone, coal and copper.' },
  { id: 'pick1', name: 'Stone Pickaxe', icon: '⛏️', kind: 'pick', speed: 3, tier: 2, price: 15, about: 'Faster, and breaks iron.' },
  { id: 'pick2', name: 'Iron Pickaxe', icon: '⛏️', kind: 'pick', speed: 4.5, tier: 3, price: 60, about: 'Breaks gold and ruby.' },
  { id: 'pick3', name: 'Gold Pickaxe', icon: '⛏️', kind: 'pick', speed: 6.5, tier: 4, price: 160, about: 'Breaks diamond and obsidian.' },
  { id: 'pick4', name: 'Diamond Pickaxe', icon: '⛏️', kind: 'pick', speed: 9, tier: 4, price: 420, about: 'Very fast.' },
  { id: 'pick5', name: 'Ruby Drill', icon: '⛏️', kind: 'pick', speed: 14, tier: 4, price: 1100, about: 'The fastest there is.' },
  // weapons
  { id: 'sword1', name: 'Stone Sword', icon: '🗡️', kind: 'sword', dmg: 12, price: 20 },
  { id: 'sword2', name: 'Iron Sword', icon: '🗡️', kind: 'sword', dmg: 17, price: 80 },
  { id: 'sword3', name: 'Diamond Sword', icon: '🗡️', kind: 'sword', dmg: 24, price: 300 },
  { id: 'sword4', name: 'Ruby Blade', icon: '🗡️', kind: 'sword', dmg: 32, price: 800 },
  { id: 'bow', name: 'Bow', icon: '🏹', kind: 'bow', dmg: 26, price: 60, about: 'Hold to pull, let go to shoot.' },
  { id: 'arrows', name: 'Arrows', icon: '➶', kind: 'arrows', price: 10, count: 16 },
  { id: 'tnt', name: 'TNT', icon: '🧨', kind: 'tnt', block: B.tnt, price: 30, about: 'Place it: it blows up 3 seconds later.' },
  // armor
  { id: 'armor1', name: 'Leather Armor', icon: '🦺', kind: 'armor', guard: 0.2, price: 40 },
  { id: 'armor2', name: 'Iron Armor', icon: '🛡️', kind: 'armor', guard: 0.4, price: 150 },
  { id: 'armor3', name: 'Diamond Armor', icon: '💠', kind: 'armor', guard: 0.6, price: 500 },
  // blocks to build with
  { id: 'dirt', name: 'Dirt', icon: '🟫', kind: 'block', block: B.dirt },
  { id: 'cobble', name: 'Cobblestone', icon: '🪨', kind: 'block', block: B.cobble },
  { id: 'sand', name: 'Sand', icon: '🟨', kind: 'block', block: B.sand },
  { id: 'planks', name: 'Planks', icon: '🪵', kind: 'block', block: B.planks, price: 8, count: 32 },
  { id: 'bricks', name: 'Bricks', icon: '🧱', kind: 'block', block: B.bricks, price: 15, count: 32 },
  { id: 'glass', name: 'Glass', icon: '🪟', kind: 'block', block: B.glass, price: 10, count: 16 },
  { id: 'obsidian', name: 'Obsidian', icon: '⬛', kind: 'block', block: B.obsidian, price: 60, count: 8, about: 'Super hard to break.' },
  // food
  { id: 'apple', name: 'Apple', icon: '🍎', kind: 'food', heal: 25, price: 5 },
  { id: 'gapple', name: 'Golden Apple', icon: '🍏', kind: 'food', heal: 70, price: 40 },
];
export const ITEM: Record<string, Item> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
export const ITEM_INDEX: Record<string, number> = Object.fromEntries(ITEMS.map((i, n) => [i.id, n]));
export const FIST_DMG = 6;

/** Your best owned pickaxe / sword / armor. */
export function best(items: Record<string, number>, kind: Kind): Item | null {
  let out: Item | null = null;
  for (const it of ITEMS) if (it.kind === kind && (items[it.id] ?? 0) > 0) out = it;
  return out;
}

/** Seconds to break a block with this pickaxe (Infinity if it's too hard for it). */
export function breakTime(block: number, pick: Item | null): number {
  const d = BLOCKS[block];
  if (!d || d.hard < 0) return Infinity;
  if (d.tier > (pick?.tier ?? 0)) return d.tier <= 1 && !pick ? d.hard * 3 : Infinity;
  return d.hard / (pick?.speed ?? 1);
}

// ---------- the world ----------
export const ARENA = 300; // 300 × 300 blocks
export const HEIGHT = 100; // and 100 high
export const SURFACE = 64;
export const CHUNK = 16;

// ---------- rounds ----------
export const HP_MAX = 100;
export const REACH = 5.2;
export const HIT_REACH = 4.2;
export const SHRINK_EVERY = 300; // seconds (5 minutes)
export const SHRINK_BY = 25; // blocks off the width each time
export const MIN_SIZE = 20;
export const BORDER_DPS = 4;
export const COUNTDOWN = 10; // seconds in a portal before the round starts
export const OVER_SECS = 10;
export const MAX_PLAYERS = 12;
export const PORTALS = 3;
export const SIPS = 30;
export const CHIPS = 15;
