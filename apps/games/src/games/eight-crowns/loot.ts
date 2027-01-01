// Loot: weapons, armor and charms that enemies drop. Each heir keeps the best piece for each slot (saved on this device).
import { HEIRS } from './world';

export type Slot = 0 | 1 | 2; // weapon, armor, charm
export type Rarity = 0 | 1 | 2 | 3; // common, rare, unique, legendary
export interface Gear { slot: Slot; rarity: Rarity; power: number; name: string; /** Legendary pieces do something special (a number in LEGENDS). */ fx?: number }

export const SLOT_NAMES = ['Weapon', 'Armor', 'Charm'];
export const SLOT_ICONS = ['⚔️', '🛡️', '💍'];
export const RARITY_NAMES = ['Common', 'Rare', 'Unique', 'Legendary'];
export const RARITY_COLORS = ['#d8d2c4', '#4ac8ff', '#ffb030', '#ff5ad0'];
const RARITY_MUL = [1, 1.35, 1.8, 2.1];

const WEAPON: Record<string, string> = { knight: 'Sword', mage: 'Frost Staff', ranger: 'Longbow', healer: 'Sun Wand', rogue: 'Daggers', bard: 'Lute', builder: 'Hammer', tamer: 'Beast Whip' };
const ARMOR = ['Tabard', 'Chainmail', 'Cloak', 'Plate', 'Leathers', 'Robes'];
const CHARM = ['Amulet', 'Ring', 'Totem', 'Locket', 'Brooch'];
const COMMON = ['Sturdy', 'Old', 'Village', 'Plain', 'Trusty', 'Patched'];
const RARE = ['Frostbitten', 'Gilded', 'Thornbane', 'Moonlit', 'Griffin', 'Ember', 'Royal'];
const UNIQUE = ['Cael\'s Lost', 'Starforged', 'Heart of Aldermere', 'Kingslayer', 'Wooden-Sword', 'Eighth Crown'];

/** What legendary gear does. Index 0 is "nothing"; add new ones at the end only (saves keep the number). */
export const LEGENDS: { slot: Slot; icon: string; name: string; thing: string; about: string }[] = [
  { slot: 0, icon: '', name: '', thing: '', about: '' },
  { slot: 0, icon: '🔥', name: 'Everburn', thing: '', about: 'Your hits set enemies on fire.' },
  { slot: 0, icon: '🩸', name: 'Heartseeker', thing: '', about: 'Your hits heal you a little.' },
  { slot: 0, icon: '⚡', name: 'Stormcaller', thing: '', about: 'Every 6th hit jumps to 3 more enemies.' },
  { slot: 1, icon: '🌵', name: 'Thornmail of Cael', thing: '', about: 'Enemies that hit you up close get hurt too.' },
  { slot: 1, icon: '🐦‍🔥', name: 'Phoenix Mantle', thing: '', about: 'Once a minute, get back up instead of being knocked out.' },
  { slot: 2, icon: '🪙', name: 'Midas Ring', thing: '', about: 'Enemies you beat give double gold.' },
  { slot: 2, icon: '👑', name: 'Heart of the Crown', thing: '', about: 'Your Crown Power fills 60% faster.' },
];
export const LEG = { burn: 1, heal: 2, storm: 3, thorns: 4, phoenix: 5, gold: 6, crown: 7 } as const;

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/** How strong a new drop is: grows with the finder's level and the crown shards found. */
export function rollGear(rarity: Rarity, heir: number, lvl: number, shards: number): Gear {
  const slot = Math.floor(Math.random() * 3) as Slot;
  const base = 8 + lvl * 3.5 + shards * 4;
  const power = Math.round(base * RARITY_MUL[rarity] * (0.85 + Math.random() * 0.3));
  if (rarity === 3) {
    const all = LEGENDS.map((l, i) => ({ l, i })).filter(({ l, i }) => i && l.slot === slot);
    const { l, i } = pick(all);
    return { slot, rarity, power, name: slot === 0 ? `${l.name} ${WEAPON[HEIRS[heir]?.role ?? 'knight']}` : l.name, fx: i };
  }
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

export function describe(g: Gear): string {
  if (g.fx && LEGENDS[g.fx]) return `${describe({ ...g, fx: 0 })}. ${LEGENDS[g.fx].icon} ${LEGENDS[g.fx].about}`;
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
    const r = Math.max(0, Math.min(3, Math.floor(Number(g.rarity) || 0))) as Rarity;
    const f = Math.floor(Number(g.fx) || 0), fx = r === 3 && LEGENDS[f]?.slot === i ? f : 0;
    out[i] = { slot: i as Slot, rarity: r, power: Math.max(1, Math.min(MAX_POWER, Math.floor(Number(g.power) || 1))), name: String(g.name ?? 'Gear').slice(0, 40), ...(fx ? { fx } : {}) };
  }
  return out;
}
