// The adventure: eight lands with five battles each. The last battle in a land is against its boss,
// and beating the boss opens the way to the next land.
import type { Mood } from './levels';
import { MAX_LEVEL, mulberry, newMonster, randomLook, randomName, type Element, type Monster } from './monster';

export interface Land {
  name: string;
  emoji: string;
  element: Element;
  boss: string;
  mood: Mood;
  /** Tints the meadow, so every land looks different. */
  tint: string;
}

export const LANDS: Land[] = [
  { name: 'Mossy Meadow', emoji: '🌿', element: 'leaf', boss: 'Old Mossback', mood: 'day', tint: '#ffffff' },
  { name: 'Puddle Pond', emoji: '💧', element: 'splash', boss: 'Queen Blub', mood: 'rain', tint: '#c4dcf0' },
  { name: 'Sparky Hills', emoji: '⚡', element: 'zap', boss: 'Baron Buzz', mood: 'dawn', tint: '#ffeeb4' },
  { name: 'Smoky Mountain', emoji: '🌋', element: 'ember', boss: 'Grandpa Grill', mood: 'embers', tint: '#f0b090' },
  { name: 'Whispering Woods', emoji: '🌳', element: 'leaf', boss: 'The Tangle', mood: 'fog', tint: '#b8d4a8' },
  { name: 'Frosty Lake', emoji: '❄️', element: 'splash', boss: 'Lord Shiver', mood: 'snow', tint: '#dceaff' },
  { name: 'Thunder Peak', emoji: '🌩️', element: 'zap', boss: 'Stormwing', mood: 'storm', tint: '#a8aec8' },
  { name: 'Dragon Castle', emoji: '🏰', element: 'ember', boss: 'King Scorch', mood: 'night', tint: '#c8a8c4' },
];
export const FIGHTS = 5;
export const QUESTS = LANDS.length * FIGHTS;

export const landOf = (n: number): Land => LANDS[Math.floor(n / FIGHTS)];
export const isBoss = (n: number) => n % FIGHTS === FIGHTS - 1;
export const questLevel = (n: number) => Math.min(MAX_LEVEL, 3 + Math.round(n * 0.7));

/** The monster you meet in battle `n` (from 0). It's the same one every time, so you can plan for it. */
export function questMonster(n: number): Monster {
  const r = mulberry(9000 + n * 77);
  const land = landOf(n);
  const boss = isBoss(n);
  // Land's own kind most of the time, with a surprise in the middle.
  const element: Element = boss || n % FIGHTS !== 2 ? land.element : (['ember', 'leaf', 'zap', 'splash'] as const)[Math.floor(r() * 4)];
  const look = randomLook(element, r);
  if (boss) Object.assign(look, { top: 2, wings: n > 10, pattern: 2 });
  const m = newMonster(element, look, boss ? land.boss : randomName(r), r);
  m.level = questLevel(n);
  const extra = Math.floor(m.level * (boss ? 1.1 : 0.5));
  m.bonus = { hp: extra * (boss ? 5 : 2), atk: extra, def: extra, spd: Math.floor(extra * r()) };
  return m;
}

/** Coins for winning. The first win pays a lot more. */
export function questCoins(n: number, first: boolean): number {
  const coins = (isBoss(n) ? 60 : 15) + n * 3;
  return first ? coins : Math.round(coins / 4);
}
