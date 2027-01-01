// Eight Crowns' deeper kingdom: building levels and their crests, the orders you can buy before a wave, the omens of
// the endless wars, and each heir's Crown Power. No DOM: the host's rules and the screens both read it.
import { BUILDINGS, type Res } from './world';

// ---------- building levels ----------
/** What a plot's level number means: 0 just built, 1 improved, 2 first crest, 3 second crest. */
export const MAX_TIER = 2;
export const tier = (lv: number) => Math.min(MAX_TIER, lv);
export interface Crest { icon: string; name: string; about: string }
/** For each building (in BUILDINGS order): what level 2 does, and the two crests to pick from for level 3. */
export const GROW: { up: string; crests: [Crest, Crest] }[] = [
  { up: 'More villagers, more gold.', crests: [{ icon: '🏡', name: 'Manor', about: 'Lots more gold from this home.' }, { icon: '🔱', name: 'Militia', about: 'A brave villager joins every war.' }] },
  { up: 'Even faster healing in town.', crests: [{ icon: '🍖', name: 'Feast hall', about: 'Every hero has 10% more health.' }, { icon: '🧪', name: 'Apothecary', about: 'Knocked out heroes are back twice as fast.' }] },
  { up: 'More gold from every sack of flour.', crests: [{ icon: '🌟', name: 'Golden sails', about: 'A lot more gold.' }, { icon: '🌪️', name: 'Storm mill', about: 'In wars, gusts of wind push back enemies near the altar.' }] },
  { up: 'More traders, more gold.', crests: [{ icon: '🎪', name: 'Grand bazaar', about: 'Enemies drop loot more often.' }, { icon: '🤝', name: 'Trade guild', about: 'Buildings and orders cost 15% less.' }] },
  { up: 'A fourth soldier, and better armor.', crests: [{ icon: '🛡️', name: 'Shieldguard', about: 'Soldiers have three times the health.' }, { icon: '🐎', name: 'Lancers', about: 'Soldiers run faster and hit twice as hard.' }] },
  { up: 'Shoots harder and farther.', crests: [{ icon: '❄️', name: 'Frost tower', about: 'Arrows freeze what they hit for a moment.' }, { icon: '💣', name: 'Cannon tower', about: 'Shoots cannonballs that blow up.' }] },
  { up: 'Heroes hit a little harder still.', crests: [{ icon: '🔥', name: 'Rune forge', about: 'Heroes hit 10% harder on top.' }, { icon: '🏹', name: 'Royal armory', about: 'Towers and soldiers hit 40% harder.' }] },
  { up: 'Griffins join the war and dive at enemies.', crests: [{ icon: '⚡', name: 'Storm griffins', about: 'Their dives call down lightning.' }, { icon: '🪽', name: 'Swift wings', about: 'Every hero\'s special is ready 15% sooner.' }] },
];
const GROW_MUL = [1.6, 2.6], GROW_GOLD = [25, 70];
/** What it costs to raise a building from level `lv`. */
export function upCost(kind: number, lv: number, off = 1): Res {
  const c = BUILDINGS[kind].cost, i = Math.min(1, lv);
  const n = (v: number) => Math.ceil(v * GROW_MUL[i] * off);
  return { wood: n(c.wood), stone: n(c.stone), gold: Math.ceil((c.gold * GROW_MUL[i] + GROW_GOLD[i]) * off) };
}
/** How strong a building is at a level (income, healing, damage). */
export const power = (lv: number) => [1, 1.7, 2.5][tier(lv)];

// ---------- orders: spend gold before a wave ----------
export interface Order { icon: string; name: string; about: string; cost: number }
export const ORDERS: Order[] = [
  { icon: '🛢️', name: 'Boiling cauldrons', about: 'Enemies burn at every gate, this whole war.', cost: 45 },
  { icon: '🗡️', name: 'Hire mercenaries', about: '4 extra soldiers fight until they fall.', cost: 40 },
  { icon: '💛', name: 'Altar blessing', about: 'The Crown Altar gets a third of its health back.', cost: 35 },
  { icon: '🏹', name: 'Fire at will', about: 'Towers shoot twice as fast, this whole war.', cost: 50 },
  { icon: '📌', name: 'Caltrops', about: 'Enemies walk 30% slower inside the walls, this whole war.', cost: 40 },
  { icon: '💰', name: 'Bounty', about: 'Every enemy drops three times the gold, this whole war.', cost: 25 },
  { icon: '🚩', name: 'War banners', about: 'Every hero hits 25% harder, this whole war.', cost: 45 },
  { icon: '🔨', name: 'Repair crew', about: 'Fixes everything that is broken. Buildings are twice as tough, this whole war.', cost: 30 },
];
export const ORD = { cauldron: 0, mercs: 1, bless: 2, fire: 3, caltrops: 4, bounty: 5, banners: 6, repair: 7 } as const;
export const orderCost = (i: number, war: number, off = 1) => Math.ceil(ORDERS[i].cost * (0.7 + 0.3 * war) * off);

// ---------- omens: every endless war is different ----------
export interface Omen { icon: string; name: string; about: string }
export const OMENS: Omen[] = [
  { icon: '🩸', name: 'Blood Moon', about: 'Enemies are fast, but drop twice the loot.' },
  { icon: '🌫️', name: 'Thorn Fog', about: 'Wraiths slip through the fog. Watch your back.' },
  { icon: '⚙️', name: 'Iron March', about: 'Golems and battering rams. Guard your buildings!' },
  { icon: '🥁', name: 'War Drums', about: 'Drummers in every wave. Stop the drums first.' },
  { icon: '👑', name: 'Two Warlords', about: 'Two warlords ride out together, and both carry treasure.' },
];
export const omenAt = (loop: number) => (loop > 0 ? (loop - 1) % OMENS.length : -1);

// ---------- where armies come from ----------
export const LANES = [
  { name: 'north', icon: '⬆️', x: 0, z: -100, dx: 1, dz: 0 },
  { name: 'east', icon: '➡️', x: 98, z: 0, dx: 0, dz: 1 },
  { name: 'west', icon: '⬅️', x: -98, z: 0, dx: 0, dz: 1 },
] as const;

// ---------- Crown Powers (needs your own house's shard) ----------
export interface Power { icon: string; name: string; about: string }
export const POWERS: Record<string, Power> = {
  knight: { icon: '👑', name: 'King\'s Roar', about: 'Stun and hurt every enemy around you, and nothing can hurt you for 4 seconds.' },
  mage: { icon: '🌨️', name: 'Blizzard', about: 'A snowstorm follows you for 7 seconds, freezing everything in it.' },
  ranger: { icon: '🎯', name: 'Great Hunt', about: 'Golden arrows strike the 12 closest enemies.' },
  healer: { icon: '🕊️', name: 'Miracle', about: 'Everyone gets back up with full health, and the Crown Altar heals.' },
  rogue: { icon: '🐦‍⬛', name: 'Thousand Ravens', about: 'Ravens tear into up to 10 enemies, and you strike the strongest one.' },
  bard: { icon: '🎺', name: 'Sun Anthem', about: 'Every hero anywhere hits twice as hard for 14 seconds.' },
  builder: { icon: '🏗️', name: 'War Machine', about: 'Three ballistas at once, and every broken building is fixed.' },
  tamer: { icon: '🌕', name: 'Moon Pack', about: 'Six wolves fight with you for 22 seconds.' },
};
