// Loot: weapons, armor and charms that enemies drop. Each heir keeps the best piece for each slot (saved on this device).
import { HEIRS } from './world';

export type Slot = 0 | 1 | 2; // weapon, armor, charm
export type Rarity = 0 | 1 | 2; // common, rare, unique
export interface Gear { slot: Slot; rarity: Rarity; power: number; name: string }

export const SLOT_NAMES = ['Weapon', 'Armor', 'Charm'];
export const SLOT_ICONS = ['⚔️', '🛡️', '💍'];
export const RARITY_NAMES = ['Common', 'Rare', 'Unique'];
export const RARITY_COLORS = ['#d8d2c4', '#4ac8ff', '#ffb030'];
const RARITY_MUL = [1, 1.35, 1.8];

const WEAPON: Record<string, string> = { knight: 'Sword', mage: 'Frost Staff', ranger: 'Longbow', healer: 'Sun Wand', rogue: 'Daggers', bard: 'Lute', builder: 'Hammer', tamer: 'Beast Whip' };
const ARMOR = ['Tabard', 'Chainmail', 'Cloak', 'Plate', 'Leathers', 'Robes'];
const CHARM = ['Amulet', 'Ring', 'Totem', 'Locket', 'Brooch'];
const COMMON = ['Sturdy', 'Old', 'Village', 'Plain', 'Trusty', 'Patched'];
const RARE = ['Frostbitten', 'Gilded', 'Thornbane', 'Moonlit', 'Griffin', 'Ember', 'Royal'];
const UNIQUE = ['Cael\'s Lost', 'Starforged', 'Heart of Aldermere', 'Kingslayer', 'Wooden-Sword', 'Eighth Crown'];

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** How strong a new drop is: grows with the finder's level and the crown shards found. */
export function rollGear(rarity: Rarity, heir: number, lvl: number, shards: number): Gear {
  const slot = Math.floor(Math.random() * 3) as Slot;
  const base = 8 + lvl * 3.5 + shards * 4;
  const power = Math.round(base * RARITY_MUL[rarity] * (0.85 + Math.random() * 0.3));
  const thing = slot === 0 ? WEAPON[HEIRS[heir]?.role ?? 'knight'] : slot === 1 ? pick(ARMOR) : pick(CHARM);
  const adj = pick(rarity === 2 ? UNIQUE : rarity === 1 ? RARE : COMMON);
  const name = rarity === 2 && adj.startsWith('Heart') ? `${thing}, ${adj}` : `${adj} ${thing}`;
  return { slot, rarity, power, name };
}

/** What each slot does at a power. */
export const weaponMul = (p: number) => 1 + p / 100; // damage
export const armorMul = (p: number) => 1 + p / 120; // health
export const armorBlock = (p: number) => Math.min(0.35, p / 400); // damage taken goes down
export const charmMul = (p: number) => 1 - Math.min(0.45, p / 220); // special cooldown

export function describe(g: Gear) {
  if (g.slot === 0) return `+${Math.round((weaponMul(g.power) - 1) * 100)}% damage`;
  if (g.slot === 1) return `+${Math.round((armorMul(g.power) - 1) * 100)}% health, ${Math.round(armorBlock(g.power) * 100)}% less damage`;
  return `Special ${Math.round((1 - charmMul(g.power)) * 100)}% faster`;
}

export const MAX_POWER = 400;
export function cleanGear(x: unknown): (Gear | null)[] {
  const out: (Gear | null)[] = [null, null, null];
  if (!Array.isArray(x)) return out;
  for (let i = 0; i < 3; i++) {
    const g = x[i] as Partial<Gear> | null;
    if (!g || typeof g !== 'object') continue;
    const r = Math.max(0, Math.min(2, Math.floor(Number(g.rarity) || 0))) as Rarity;
    out[i] = { slot: i as Slot, rarity: r, power: Math.max(1, Math.min(MAX_POWER, Math.floor(Number(g.power) || 1))), name: String(g.name ?? 'Gear').slice(0, 40) };
  }
  return out;
}
