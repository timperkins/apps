// The browser save: one monster (or an egg on its way), and coins.
import { ELEMENTS, type Element, type Look, type Monster } from './monster';

export interface Save {
  v: 1;
  monster: Monster | null;
  egg: { element: Element; look: Look; taps: number } | null;
  coins: number;
  hatched: number; // how many monsters this browser has hatched
}

const KEY = 'hatchlings-save-v1';

export function fresh(): Save {
  return { v: 1, monster: null, egg: null, coins: 20, hatched: 0 };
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
