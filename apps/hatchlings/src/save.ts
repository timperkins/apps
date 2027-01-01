// The browser save: the monster you're with (or an egg on its way), the others in the nest, and coins.
import { ELEMENTS, type Element, type Look, type Monster } from './monster';

export interface Save {
  v: 1;
  monster: Monster | null;
  egg: { element: Element; look: Look; taps: number } | null;
  coins: number;
  hatched: number; // how many monsters this browser has hatched
  nest: Monster[]; // monsters waiting at home while you're with another one
  quest: number; // adventure battles won, so also the next one to try
}

/** You can look after this many monsters, counting the one you're with. */
export const MAX_MONSTERS = 8;
/** What each egg after the first costs. */
export const eggPrice = (have: number) => 60 * have * have;

const KEY = 'hatchlings-save-v1';

export function fresh(): Save {
  return { v: 1, monster: null, egg: null, coins: 20, hatched: 0, nest: [], quest: 0 };
}

export function load(): Save {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw) as Save;
    if (s.v !== 1) return fresh();
    if (s.monster && !ELEMENTS.includes(s.monster.element)) s.monster = null;
    s.coins = Math.max(0, Math.floor(Number(s.coins) || 0));
    s.hatched ??= s.monster ? 1 : 0;
    s.nest = Array.isArray(s.nest) ? s.nest.filter((m) => m && ELEMENTS.includes(m.element)) : [];
    s.quest = Math.max(0, Math.floor(Number(s.quest) || 0));
    return s;
  } catch {
    return fresh();
  }
}

export function store(s: Save): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or full storage: the game still works, it just won't remember.
  }
}
