// Everything you can carry in Steal!, what mining each block gives you, how long it takes, and the
// crafting and smelting recipes (Minecraft-style amounts).
import { B } from './world';

export type Tier = 0 | 1 | 2 | 3 | 4; // hand, wood, stone, iron, diamond
export type ToolKind = 'pick' | 'axe' | 'shovel' | 'sword';
export interface ItemDef {
  name: string;
  icon: string; // emoji (tools and blocks are drawn instead)
  stack: number;
  block?: B;
  tool?: ToolKind; tier?: Tier;
  dmg?: number;
  food?: number; // health it gives back
  fuel?: number; // things it can smelt
  armor?: number; // part of the damage it takes away
  color?: string; // in your hand
}

const T = (name: string, tool: ToolKind, tier: Tier, dmg: number, color: string): ItemDef => ({ name, icon: '', stack: 1, tool, tier, dmg, color });
const BL = (name: string, block: B, color: string, extra: Partial<ItemDef> = {}): ItemDef => ({ name, icon: '', stack: 64, block, color, ...extra });

export const ITEM = {
  dirt: BL('Dirt', B.DIRT, '#8a5a35'),
  stone: BL('Stone', B.STONE, '#8d8f94'),
  sand: BL('Sand', B.SAND, '#e3d79a'),
  gravel: BL('Gravel', B.GRAVEL, '#8b8580'),
  log: BL('Log', B.LOG, '#6b4a2a', { fuel: 2 }),
  planks: BL('Planks', B.PLANKS, '#b88a4f', { fuel: 1 }),
  leaves: BL('Leaves', B.LEAVES, '#3f8a2e'),
  glass: BL('Glass', B.GLASS, '#cfe8f5'),
  snow: BL('Snow', B.SNOW, '#f4f6fa'),
  brick: BL('Bricks', B.BRICK, '#a65a42'),
  obsidian: BL('Obsidian', B.OBSIDIAN, '#2a1d45'),
  cane: BL('Sugar cane', B.CANE, '#8fd16a'),
  table: BL('Crafting table', B.TABLE, '#9c6b35', { stack: 16, fuel: 1 }),
  furnace: BL('Furnace', B.FURNACE, '#6f7076', { stack: 16 }),
  chest: BL('Chest', B.CHEST, '#a8742f', { stack: 16 }),
  coal_ore: BL('Coal ore', B.COAL_ORE, '#555'),
  iron_ore: BL('Iron ore', B.IRON_ORE, '#c9a283'),
  gold_ore: BL('Gold ore', B.GOLD_ORE, '#e8c84a'),
  diamond_ore: BL('Diamond ore', B.DIAMOND_ORE, '#5fe0d8'),
  stick: { name: 'Stick', icon: '🥢', stack: 64, color: '#8a6535', fuel: 0.5 },
  coal: { name: 'Coal', icon: '⚫', stack: 64, color: '#222', fuel: 8 },
  raw_iron: { name: 'Raw iron', icon: '🟤', stack: 64, color: '#c9a283' },
  iron: { name: 'Iron ingot', icon: '⬜', stack: 64, color: '#e0e0e0' },
  raw_gold: { name: 'Raw gold', icon: '🟠', stack: 64, color: '#e8b84a' },
  gold: { name: 'Gold ingot', icon: '🟨', stack: 64, color: '#f4cf3a' },
  diamond: { name: 'Diamond', icon: '💎', stack: 64, color: '#5fe0d8' },
  feather: { name: 'Feather', icon: '🪶', stack: 64, color: '#fff' },
  flint: { name: 'Flint', icon: '🪨', stack: 64, color: '#444' },
  string: { name: 'String', icon: '🧵', stack: 64, color: '#eee' },
  bone: { name: 'Bone', icon: '🦴', stack: 64, color: '#eee' },
  leather: { name: 'Leather', icon: '🟫', stack: 64, color: '#8a4f2a' },
  flesh: { name: 'Rotten flesh', icon: '🥩', stack: 64, color: '#7a5a3a', food: 1 },
  apple: { name: 'Apple', icon: '🍎', stack: 64, color: '#e33', food: 4 },
  golden_apple: { name: 'Golden apple', icon: '🍏', stack: 64, color: '#f2d13a', food: 12 },
  raw_chicken: { name: 'Raw chicken', icon: '🍗', stack: 64, color: '#f2c6a0', food: 2 },
  cooked_chicken: { name: 'Cooked chicken', icon: '🍗', stack: 64, color: '#c8803a', food: 6 },
  raw_beef: { name: 'Raw beef', icon: '🥩', stack: 64, color: '#d9534f', food: 2 },
  steak: { name: 'Steak', icon: '🥩', stack: 64, color: '#8a4a2a', food: 8 },
  raw_pork: { name: 'Raw porkchop', icon: '🥓', stack: 64, color: '#f29a9a', food: 2 },
  cooked_pork: { name: 'Cooked porkchop', icon: '🥓', stack: 64, color: '#c8703a', food: 8 },
  bread: { name: 'Bread', icon: '🍞', stack: 64, color: '#d9a35a', food: 5 },
  map: { name: 'Map', icon: '🗺️', stack: 1, color: '#e8dcb0' },
  bow: { name: 'Bow', icon: '🏹', stack: 1, color: '#7a5530' },
  arrow: { name: 'Arrows', icon: '➶', stack: 64, color: '#ccc' },
  shield: { name: 'Shield', icon: '🛡️', stack: 1, color: '#8a6535' },
  iron_armor: { name: 'Iron chestplate', icon: '🦺', stack: 1, color: '#e0e0e0', armor: 0.3 },
  diamond_armor: { name: 'Diamond chestplate', icon: '🦺', stack: 1, color: '#5fe0d8', armor: 0.5 },
  pick1: T('Wooden pickaxe', 'pick', 1, 2, '#b88a4f'),
  pick2: T('Stone pickaxe', 'pick', 2, 3, '#8d8f94'),
  pick3: T('Iron pickaxe', 'pick', 3, 4, '#e0e0e0'),
  pick4: T('Diamond pickaxe', 'pick', 4, 5, '#5fe0d8'),
  axe1: T('Wooden axe', 'axe', 1, 3, '#b88a4f'),
  axe2: T('Stone axe', 'axe', 2, 4, '#8d8f94'),
  axe3: T('Iron axe', 'axe', 3, 5, '#e0e0e0'),
  axe4: T('Diamond axe', 'axe', 4, 6, '#5fe0d8'),
  shovel1: T('Wooden shovel', 'shovel', 1, 1.5, '#b88a4f'),
  shovel2: T('Stone shovel', 'shovel', 2, 2, '#8d8f94'),
  shovel3: T('Iron shovel', 'shovel', 3, 3, '#e0e0e0'),
  shovel4: T('Diamond shovel', 'shovel', 4, 4, '#5fe0d8'),
  sword1: T('Wooden sword', 'sword', 1, 4, '#b88a4f'),
  sword2: T('Stone sword', 'sword', 2, 5, '#8d8f94'),
  sword3: T('Iron sword', 'sword', 3, 6, '#e0e0e0'),
  sword4: T('Diamond sword', 'sword', 4, 7, '#5fe0d8'),
} satisfies Record<string, ItemDef>;

export type ItemId = keyof typeof ITEM;
export const ITEM_IDS = Object.keys(ITEM) as ItemId[];
export const itemDef = (id: ItemId): ItemDef => ITEM[id];
export const itemIndex = (id: ItemId) => ITEM_IDS.indexOf(id);

/** What you get for breaking a block (with the right tool). */
export const DROPS: Partial<Record<B, ItemId>> = {
  [B.GRASS]: 'dirt', [B.DIRT]: 'dirt', [B.STONE]: 'stone', [B.SAND]: 'sand', [B.LOG]: 'log', [B.PLANKS]: 'planks',
  [B.GLASS]: 'glass', [B.SNOW]: 'snow', [B.BRICK]: 'brick', [B.OBSIDIAN]: 'obsidian', [B.CANE]: 'cane', [B.TABLE]: 'table', [B.FURNACE]: 'furnace',
  [B.COAL_ORE]: 'coal', [B.IRON_ORE]: 'raw_iron', [B.GOLD_ORE]: 'raw_gold', [B.DIAMOND_ORE]: 'diamond', [B.CHEST]: 'chest', [B.LEAVES]: 'leaves',
};

interface BlockInfo { hard: number; tool?: ToolKind; need?: Tier }
const INFO: Partial<Record<B, BlockInfo>> = {
  [B.GRASS]: { hard: 0.6, tool: 'shovel' }, [B.DIRT]: { hard: 0.5, tool: 'shovel' }, [B.SAND]: { hard: 0.5, tool: 'shovel' },
  [B.GRAVEL]: { hard: 0.6, tool: 'shovel' }, [B.SNOW]: { hard: 0.3, tool: 'shovel' },
  [B.STONE]: { hard: 1.5, tool: 'pick', need: 1 }, [B.BRICK]: { hard: 2, tool: 'pick', need: 1 }, [B.FURNACE]: { hard: 3, tool: 'pick', need: 1 },
  [B.COAL_ORE]: { hard: 3, tool: 'pick', need: 1 }, [B.IRON_ORE]: { hard: 3, tool: 'pick', need: 2 },
  [B.GOLD_ORE]: { hard: 3, tool: 'pick', need: 3 }, [B.DIAMOND_ORE]: { hard: 3, tool: 'pick', need: 3 }, [B.OBSIDIAN]: { hard: 25, tool: 'pick', need: 4 },
  [B.LOG]: { hard: 2, tool: 'axe' }, [B.PLANKS]: { hard: 2, tool: 'axe' }, [B.TABLE]: { hard: 2.5, tool: 'axe' }, [B.CHEST]: { hard: 2.5, tool: 'axe' },
  [B.LEAVES]: { hard: 0.2 }, [B.GLASS]: { hard: 0.3 }, [B.CANE]: { hard: 0 },
};
const SPEED: Record<Tier, number> = { 0: 1, 1: 2, 2: 4, 3: 6, 4: 8 };

/** The best tool of a kind someone carries (0: none). */
export function bestTier(inv: Slot[], kind: ToolKind): Tier {
  let t: Tier = 0;
  for (const s of inv) if (s) { const d = itemDef(s.id); if (d.tool === kind && d.tier! > t) t = d.tier!; }
  return t;
}

/** Seconds to break a block; Infinity can't be broken. `held` is the thing in your hand. */
export function breakTime(b: number, held: ItemId | null): number {
  const info = INFO[b as B];
  if (!info) return Infinity;
  if (info.hard === 0) return 0.05;
  const d = held ? itemDef(held) : null;
  const right = !!info.tool && d?.tool === info.tool;
  const tier = right ? d!.tier! : 0;
  const ok = !info.need || tier >= info.need;
  const t = info.hard * (ok ? 1.5 : 5) / (right ? SPEED[tier as Tier] : 1);
  return Math.max(0.05, t);
}
/** What breaking a block with this in your hand gives you (null: nothing). */
export function dropFor(b: number, held: ItemId | null, r: number): ItemId | null {
  const info = INFO[b as B];
  if (!info) return null;
  const d = held ? itemDef(held) : null;
  if (info.need && !(d?.tool === info.tool && d!.tier! >= info.need)) return null;
  if (b === B.GRAVEL) return r < 0.25 ? 'flint' : 'gravel';
  if (b === B.LEAVES) return r < 0.05 ? 'apple' : r < 0.12 ? 'stick' : null;
  return DROPS[b as B] ?? null;
}

export type Slot = { id: ItemId; n: number } | null;

// ---------- crafting ----------
export type Station = 'hand' | 'table' | 'furnace';
export interface Recipe { id: string; out: ItemId; n: number; need: [ItemId, number][]; at: Station; group: string }
const R = (out: ItemId, n: number, need: [ItemId, number][], at: Station, group: string): Recipe => ({ id: `${out}`, out, n, need, at, group });
const tools = (mat: ItemId, tier: 1 | 2 | 3 | 4): Recipe[] => [
  R(`pick${tier}` as ItemId, 1, [[mat, 3], ['stick', 2]], 'table', 'Tools'),
  R(`axe${tier}` as ItemId, 1, [[mat, 3], ['stick', 2]], 'table', 'Tools'),
  R(`shovel${tier}` as ItemId, 1, [[mat, 1], ['stick', 2]], 'table', 'Tools'),
  R(`sword${tier}` as ItemId, 1, [[mat, 2], ['stick', 1]], 'table', 'Weapons'),
];
export const RECIPES: Recipe[] = [
  R('planks', 4, [['log', 1]], 'hand', 'Basics'),
  R('stick', 4, [['planks', 2]], 'hand', 'Basics'),
  R('table', 1, [['planks', 4]], 'hand', 'Basics'),
  R('furnace', 1, [['stone', 8]], 'table', 'Basics'),
  R('chest', 1, [['planks', 8]], 'table', 'Basics'),
  R('map', 1, [['cane', 5], ['feather', 1], ['stone', 2]], 'table', 'Basics'),
  ...tools('planks', 1), ...tools('stone', 2), ...tools('iron', 3), ...tools('diamond', 4),
  R('bow', 1, [['stick', 3], ['string', 3]], 'table', 'Weapons'),
  R('arrow', 4, [['flint', 1], ['stick', 1], ['feather', 1]], 'table', 'Weapons'),
  R('shield', 1, [['planks', 6], ['iron', 1]], 'table', 'Weapons'),
  R('iron_armor', 1, [['iron', 8]], 'table', 'Weapons'),
  R('diamond_armor', 1, [['diamond', 8]], 'table', 'Weapons'),
  R('golden_apple', 1, [['gold', 8], ['apple', 1]], 'table', 'Food'),
  R('bread', 1, [['cane', 3]], 'table', 'Food'),
  R('brick', 4, [['stone', 4]], 'table', 'Basics'),
  R('glass', 1, [['sand', 1]], 'furnace', 'Smelting'),
  R('iron', 1, [['raw_iron', 1]], 'furnace', 'Smelting'),
  R('gold', 1, [['raw_gold', 1]], 'furnace', 'Smelting'),
  R('coal', 1, [['log', 1]], 'furnace', 'Smelting'),
  R('cooked_chicken', 1, [['raw_chicken', 1]], 'furnace', 'Smelting'),
  R('steak', 1, [['raw_beef', 1]], 'furnace', 'Smelting'),
  R('cooked_pork', 1, [['raw_pork', 1]], 'furnace', 'Smelting'),
];
// give each recipe its own id (some make the same thing)
RECIPES.forEach((r, i) => { r.id = `${r.out}-${i}`; });
export const RECIPE_BY_ID = new Map(RECIPES.map((r) => [r.id, r]));

export const count = (inv: Slot[], id: ItemId) => inv.reduce((n, s) => n + (s?.id === id ? s.n : 0), 0);
export const fuelOf = (inv: Slot[]) => inv.reduce((n, s) => n + (s ? (itemDef(s.id).fuel ?? 0) * s.n : 0), 0);
