// Cook: everything the game knows by name. Items, crafting, the shop, oven recipes, jobs, rival bakeries
// and the villagers' names and old jobs. No DOM here, so the host's rules (sim.ts) can use it too.
import { B } from './world';

export type ItemId =
  // blocks
  | 'planks' | 'log' | 'cobble' | 'stoneBrick' | 'brick' | 'glass' | 'dirt'
  | 'woolWhite' | 'woolRed' | 'woolYellow' | 'woolBlue' | 'woolGreen' | 'woolPink' | 'woolGray'
  | 'oven' | 'chest' | 'door' | 'ladder' | 'menu' | 'register' | 'openSign' | 'flowers' | 'lamp'
  // furniture (Town Shop)
  | 'desk' | 'table' | 'displayCase' | 'plant' | 'painting'
  // tools and weapons
  | 'hoe' | 'baguette' | 'rollingPin' | 'pieLauncher'
  // crops
  | 'wheat' | 'carrot' | 'melon' | 'pumpkin'
  // food
  | 'bread' | 'carrotCake' | 'pumpkinPie' | 'melonTart' | 'veggiePie' | 'cookies';

export interface ItemDef { name: string; icon: string; block?: B; color: string; kind: 'block' | 'tool' | 'weapon' | 'crop' | 'food' }
const bl = (name: string, icon: string, block: B, color: string): ItemDef => ({ name, icon, block, color, kind: 'block' });

export const ITEM: Record<ItemId, ItemDef> = {
  planks: bl('Planks', '🟫', B.PLANKS, '#b88a4f'),
  log: bl('Log', '🪵', B.LOG, '#6b4a2a'),
  cobble: bl('Cobblestone', '🪨', B.COBBLE, '#8d8f94'),
  stoneBrick: bl('Stone Bricks', '🧱', B.STONE_BRICK, '#9a9ca2'),
  brick: bl('Bricks', '🧱', B.BRICK, '#a65a42'),
  glass: bl('Glass', '🔲', B.GLASS, '#cfe8ff'),
  dirt: bl('Dirt', '🟫', B.DIRT, '#8a5a35'),
  woolWhite: bl('White Wool', '⬜', B.WOOL_WHITE, '#eeeeee'),
  woolRed: bl('Red Wool', '🟥', B.WOOL_RED, '#d0453a'),
  woolYellow: bl('Yellow Wool', '🟨', B.WOOL_YELLOW, '#f2c63a'),
  woolBlue: bl('Blue Wool', '🟦', B.WOOL_BLUE, '#3d74e0'),
  woolGreen: bl('Green Wool', '🟩', B.WOOL_GREEN, '#5aae3e'),
  woolPink: bl('Pink Wool', '🩷', B.WOOL_PINK, '#f08ab8'),
  woolGray: bl('Gray Wool', '⬛', B.WOOL_GRAY, '#7d7f86'),
  oven: bl('Oven', '🔥', B.OVEN, '#6f7076'),
  chest: bl('Storage Chest', '📦', B.CHEST, '#a8742f'),
  door: bl('Door', '🚪', B.DOOR, '#9c6b35'),
  ladder: bl('Ladder', '🪜', B.LADDER, '#a07a40'),
  menu: bl('Menu Board', '📋', B.MENU, '#3b3f46'),
  register: bl('Cash Register', '💰', B.REGISTER, '#c9a35a'),
  openSign: bl('Open Sign', '🪧', B.OPEN_SIGN, '#e04848'),
  flowers: bl('Flowers', '🌷', B.FLOWERS, '#f06aa0'),
  lamp: bl('Lamp', '💡', B.LAMP, '#ffe08a'),
  desk: bl('Desk', '🗄️', B.DESK, '#9c6b35'),
  table: bl('Table', '🪑', B.TABLE, '#b88a4f'),
  displayCase: bl('Cake Display Case', '🎂', B.DISPLAY, '#cfe8ff'),
  plant: bl('Potted Plant', '🪴', B.PLANT, '#4fa53a'),
  painting: bl('Painting', '🖼️', B.PAINTING, '#d9a35a'),
  hoe: { name: 'Hoe', icon: '⛏️', color: '#8a8a8a', kind: 'tool' },
  baguette: { name: 'Baguette Bat', icon: '🥖', color: '#d9a35a', kind: 'weapon' },
  rollingPin: { name: 'Rolling Pin', icon: '🪵', color: '#c8a070', kind: 'weapon' },
  pieLauncher: { name: 'Pie Launcher', icon: '🥧', color: '#e08a3a', kind: 'weapon' },
  wheat: { name: 'Wheat', icon: '🌾', color: '#e3c25a', kind: 'crop' },
  carrot: { name: 'Carrot', icon: '🥕', color: '#f08a24', kind: 'crop' },
  melon: { name: 'Melon', icon: '🍉', color: '#4fa53a', kind: 'crop' },
  pumpkin: { name: 'Pumpkin', icon: '🎃', color: '#e8862a', kind: 'crop' },
  bread: { name: 'Bread', icon: '🍞', color: '#d9a35a', kind: 'food' },
  carrotCake: { name: 'Carrot Cake', icon: '🍰', color: '#f5b26b', kind: 'food' },
  pumpkinPie: { name: 'Pumpkin Pie', icon: '🥧', color: '#e08a3a', kind: 'food' },
  melonTart: { name: 'Melon Tart', icon: '🍧', color: '#ef6f7f', kind: 'food' },
  veggiePie: { name: 'Garden Pie', icon: '🫓', color: '#b9a050', kind: 'food' },
  cookies: { name: 'Cookies', icon: '🍪', color: '#c48a4a', kind: 'food' },
};
export const ITEM_IDS = Object.keys(ITEM) as ItemId[];
export const isItem = (s: unknown): s is ItemId => typeof s === 'string' && s in ITEM;
export const CROPS: ItemId[] = ['wheat', 'carrot', 'melon', 'pumpkin'];
export const FOODS: ItemId[] = ['bread', 'cookies', 'carrotCake', 'pumpkinPie', 'melonTart', 'veggiePie'];
/** Which item a block gives back when you break it (null: nothing). */
export function itemForBlock(b: number): ItemId | null {
  if (b === B.STONE) return 'cobble';
  if (b === B.GRASS || b === B.FARMLAND) return 'dirt';
  if (b === B.DOOR_TOP) return null;
  for (const id of ITEM_IDS) if (ITEM[id].block === b) return id;
  return null;
}

export type Inv = Partial<Record<ItemId, number>>;
export const has = (inv: Inv, id: ItemId, n = 1) => (inv[id] ?? 0) >= n;
export function add(inv: Inv, id: ItemId, n: number) { inv[id] = (inv[id] ?? 0) + n; if (inv[id]! <= 0) delete inv[id]; }

// ---------- crafting (anywhere, C) ----------
export interface Craft { id: string; out: ItemId; n: number; need: [ItemId, number][] }
export const CRAFTS: Craft[] = [
  { id: 'planks', out: 'planks', n: 4, need: [['log', 1]] },
  { id: 'oven', out: 'oven', n: 1, need: [['cobble', 8]] },
  { id: 'menu', out: 'menu', n: 1, need: [['planks', 4], ['log', 1]] },
  { id: 'register', out: 'register', n: 1, need: [['planks', 4], ['cobble', 2]] },
  { id: 'chest', out: 'chest', n: 1, need: [['planks', 8]] },
  { id: 'door', out: 'door', n: 1, need: [['planks', 6]] },
  { id: 'ladder', out: 'ladder', n: 3, need: [['planks', 3]] },
  { id: 'hoe', out: 'hoe', n: 1, need: [['planks', 3]] },
  { id: 'stoneBrick', out: 'stoneBrick', n: 4, need: [['cobble', 4]] },
  { id: 'lamp', out: 'lamp', n: 2, need: [['glass', 1], ['planks', 1]] },
];

// ---------- the shop (B), paid with emeralds ----------
/** supplies: delivered anywhere. The rest are sold only at the Town Shop in the middle of town. */
export type ShopTab = 'supplies' | 'furniture' | 'upgrades' | 'weapons';
export interface ShopItem { id: string; out: ItemId; n: number; cost: number; note: string; max?: number; tab?: ShopTab }
export const SHOP: ShopItem[] = [
  { id: 'desk', out: 'desk', n: 1, cost: 6, tab: 'furniture', note: 'A wooden desk with drawers. Furniture in your bakery brings 5% more customers each (up to 10).' },
  { id: 'table', out: 'table', n: 1, cost: 5, tab: 'furniture', note: 'A table for your customers. Counts as furniture.' },
  { id: 'displayCase', out: 'displayCase', n: 1, cost: 10, tab: 'furniture', note: 'A glass case full of cakes. Counts as furniture.' },
  { id: 'plant', out: 'plant', n: 1, cost: 4, tab: 'furniture', note: 'A plant in a pot. Counts as furniture.' },
  { id: 'painting', out: 'painting', n: 1, cost: 8, tab: 'furniture', note: 'A painting of a cake for your wall. Counts as furniture.' },
  { id: 'baguette', out: 'baguette', n: 1, cost: 20, max: 1, tab: 'weapons', note: 'Bonk! Hit a protector up close and they see stars for 3 seconds. Hit a baker carrying stolen emeralds and half of them are yours.' },
  { id: 'rollingPin', out: 'rollingPin', n: 1, cost: 45, max: 1, tab: 'weapons', note: 'A harder bonk with a longer reach: protectors are knocked out for 5 seconds.' },
  { id: 'pieLauncher', out: 'pieLauncher', n: 1, cost: 80, max: 1, tab: 'weapons', note: 'Throws a pie up to 12 blocks away: whoever it hits is stuck for 4 seconds.' },
  { id: 'openSign', out: 'openSign', n: 1, cost: 15, note: 'Put it on your bakery: twice as many customers come. Tap it to open or close.', max: 1 },
  { id: 'flowers', out: 'flowers', n: 1, cost: 5, note: 'Each one near your bakery brings 8% more customers (up to 12).' },
  { id: 'wheat', out: 'wheat', n: 4, cost: 3, note: 'For bread and cookies. Or let a farmer grow it for free.' },
  { id: 'carrot', out: 'carrot', n: 4, cost: 3, note: 'For carrot cake.' },
  { id: 'melon', out: 'melon', n: 2, cost: 3, note: 'For melon tarts.' },
  { id: 'pumpkin', out: 'pumpkin', n: 2, cost: 3, note: 'For pumpkin pie.' },
  { id: 'brick', out: 'brick', n: 16, cost: 5, note: 'Building blocks.' },
  { id: 'glass', out: 'glass', n: 16, cost: 5, note: 'Windows!' },
  { id: 'planks', out: 'planks', n: 16, cost: 4, note: 'Building blocks.' },
  { id: 'woolWhite', out: 'woolWhite', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'woolRed', out: 'woolRed', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'woolYellow', out: 'woolYellow', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'woolBlue', out: 'woolBlue', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'woolGreen', out: 'woolGreen', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'woolPink', out: 'woolPink', n: 16, cost: 4, note: 'Soft blocks.' },
  { id: 'lamp', out: 'lamp', n: 4, cost: 4, note: 'Glowing lamps.' },
  { id: 'chest', out: 'chest', n: 1, cost: 4, note: 'More storage for food and crops.' },
  { id: 'oven', out: 'oven', n: 1, cost: 8, note: 'Another oven: chefs can cook at the same time.' },
];

/** Weapons: how far they reach, how long a protector is stunned, and the wait between hits. */
export const WEAPONS: Partial<Record<ItemId, { reach: number; stun: number; cool: number; thrown?: boolean }>> = {
  baguette: { reach: 3.2, stun: 3, cool: 0.7 },
  rollingPin: { reach: 3.8, stun: 5, cool: 0.9 },
  pieLauncher: { reach: 12, stun: 4, cool: 1.5, thrown: true },
};

// ---------- upgrades (Town Shop), 3 levels each ----------
export type UpId = 'shoes' | 'oven' | 'register' | 'soil' | 'sign' | 'socks';
export const UPGRADES: { id: UpId; name: string; icon: string; what: string; cost: [number, number, number] }[] = [
  { id: 'shoes', name: 'Speedy Shoes', icon: '👟', what: 'You walk 15% faster per level.', cost: [20, 45, 90] },
  { id: 'oven', name: 'Hot Ovens', icon: '🔥', what: 'Your ovens bake 30% faster per level (your chefs’ too).', cost: [25, 60, 120] },
  { id: 'register', name: 'Quick Register', icon: '💰', what: 'Customers check out 30% faster per level.', cost: [25, 60, 120] },
  { id: 'soil', name: 'Super Soil', icon: '🌱', what: 'Crops sprout 50% faster on your farmland and farmers work 20% faster per level.', cost: [20, 50, 100] },
  { id: 'sign', name: 'Big Billboard', icon: '📣', what: '15% more customers per level.', cost: [30, 70, 140] },
  { id: 'socks', name: 'Quiet Socks', icon: '🧦', what: 'Protectors spot you 3 blocks later and chase you 8% slower per level.', cost: [30, 70, 140] },
];
export const UP_IDS = UPGRADES.map((u) => u.id);
export type Ups = Record<UpId, number>;
export const noUps = (): Ups => ({ shoes: 0, oven: 0, register: 0, soil: 0, sign: 0, socks: 0 });

// ---------- the oven ----------
export interface Recipe { id: ItemId; need: [ItemId, number][]; secs: number; price: number }
export const RECIPES: Recipe[] = [
  { id: 'bread', need: [['wheat', 2]], secs: 1, price: 3 },
  { id: 'cookies', need: [['wheat', 1], ['carrot', 1]], secs: 1.5, price: 4 },
  { id: 'carrotCake', need: [['carrot', 2], ['wheat', 1]], secs: 2, price: 6 },
  { id: 'pumpkinPie', need: [['pumpkin', 1], ['wheat', 1]], secs: 2, price: 6 },
  { id: 'melonTart', need: [['melon', 1], ['wheat', 1]], secs: 2, price: 6 },
  { id: 'veggiePie', need: [['carrot', 1], ['pumpkin', 1], ['melon', 1]], secs: 3, price: 12 },
];
export const RECIPE = new Map(RECIPES.map((r) => [r.id, r]));
export const priceOf = (id: ItemId) => RECIPE.get(id)?.price ?? 0;

// ---------- jobs ----------
export type Job = 'farmer' | 'chef' | 'cashier' | 'boss';
export const JOBS: Record<Job, { name: string; icon: string; max: number; what: string }> = {
  farmer: { name: 'Farmer', icon: '👩‍🌾', max: 5, what: 'Tends your farmland and puts a crop (carrot, wheat, melon or pumpkin) straight into your storage chest every 30 seconds at 3 stars. Better farmers are quicker. Needs farmland: make it with a hoe.' },
  chef: { name: 'Chef', icon: '🧑‍🍳', max: 5, what: 'Takes the ingredients for their recipe out of your storage chests, cooks it in an oven, and the food goes straight into a chest.' },
  cashier: { name: 'Cashier', icon: '🧑‍💼', max: 5, what: 'Stands at your cash register and checks customers out, so you don’t have to.' },
  boss: { name: 'Boss', icon: '🎩', max: 1, what: 'Walks around keeping everyone busy: all your workers go 25% faster.' },
};
export const JOB_IDS = Object.keys(JOBS) as Job[];
/** Seconds between a farmer's crops: 30 at 3 stars, quicker for better farmers. */
export const farmEvery = (stars: number) => 90 / stars;
export const WAGE_EVERY = 300; // wages are paid every 5 minutes

export const FIRST = ['Rosie', 'Pip', 'Barley', 'Maple', 'Otis', 'Juniper', 'Clover', 'Basil', 'Hazel', 'Toby', 'Wren', 'Fig', 'Mabel', 'Rufus', 'Poppy', 'Ziggy', 'Olive', 'Bram', 'Nell', 'Quill', 'Saffron', 'Tilly', 'Mungo', 'Ivy', 'Dot', 'Percy', 'Lark', 'Gus', 'Bea', 'Milo'];
export const LAST = ['Crumb', 'Buttons', 'Puddle', 'Thistle', 'Kettle', 'Sprocket', 'Muddle', 'Bramble', 'Pebble', 'Nutmeg', 'Wobble', 'Fiddle', 'Gumdrop', 'Tumble', 'Parsnip', 'Hopscotch'];
export const USED_TO_BE = [
  'a lighthouse keeper', 'a sheep counter', 'a castle guard', 'a mail carrier', 'a pirate (a nice one)', 'a juggler',
  'a miner', 'a fisher', 'a librarian', 'a clown', 'a sailor', 'a beekeeper', 'a knight', 'a tailor', 'a blacksmith',
  'a dog walker', 'a weather watcher', 'a treasure hunter', 'a bus driver', 'a painter', 'a gardener', 'a chimney sweep',
  'a teacher', 'a magician', 'a balloon pilot', 'a cheese taster', 'a goat herder', 'a dragon tamer (they say)',
];

// ---------- rival bakeries ----------
export type RivalKind = 'stone' | 'iron' | 'gold' | 'diamond' | 'dragon';
export interface RivalDef { kind: RivalKind; name: string; wall: B; trim: B; guards: number; speed: number; per: [number, number]; cap: number; refill: number; chests: number }
export const RIVALS: RivalDef[] = [
  { kind: 'stone', name: 'Stone Bakery', wall: B.STONE_BRICK, trim: B.COBBLE, guards: 1, speed: 2.6, per: [3, 6], cap: 12, refill: 10, chests: 2 },
  { kind: 'iron', name: 'Iron Bakery', wall: B.IRON_BLOCK, trim: B.STONE_BRICK, guards: 1, speed: 3.2, per: [5, 9], cap: 20, refill: 8, chests: 2 },
  { kind: 'gold', name: 'Gold Bakery', wall: B.GOLD_BLOCK, trim: B.IRON_BLOCK, guards: 2, speed: 3.6, per: [8, 14], cap: 32, refill: 7, chests: 3 },
  { kind: 'diamond', name: 'Diamond Bakery', wall: B.DIAMOND_BLOCK, trim: B.GOLD_BLOCK, guards: 2, speed: 4.0, per: [12, 20], cap: 48, refill: 6, chests: 3 },
  { kind: 'dragon', name: 'Dragon Bakery', wall: B.DRAGON_SCALE, trim: B.OBSIDIAN, guards: 2, speed: 4.2, per: [20, 35], cap: 80, refill: 5, chests: 4 },
];

export const COLORS = [
  { name: 'Red', color: '#e0453a', dark: '#9a2620' },
  { name: 'Blue', color: '#3d74e0', dark: '#23479a' },
  { name: 'Yellow', color: '#f2c63a', dark: '#a8861a' },
  { name: 'Green', color: '#4cb863', dark: '#2a7a3c' },
  { name: 'Purple', color: '#a45be0', dark: '#6a2fa0' },
  { name: 'Orange', color: '#f08a24', dark: '#a8580e' },
];
export const BOT_NAMES = ['Chef Waffles', 'Baker Bun', 'Muffin Mo', 'Pretzel Pat', 'Crumble Cass'];
export const GOALS = [200, 500, 1000, 0]; // 0: no goal, play forever
