// Progress, kept in this browser: treasure, money, what you bought and who you caught.
import { GEM_EVERY, LOOT, LOOT_IDS, PLANETS, SHOP, type LootId, type Slot } from './data';

export interface Save {
  coins: number;
  bag: Record<LootId, number>;
  /** Which item of each kind is worn: 0 is what you start with. */
  gear: Record<Slot, number>;
  /** Bad guys beaten, ever. */
  kills: number;
  /** Times each planet's boss was beaten. */
  wins: number[];
  /** Has seen Pip get taken. */
  story: boolean;
}

const KEY = 'bounty-hunter-save';

export const fresh = (): Save => ({
  coins: 0,
  bag: { eye: 0, pouch: 0, horn: 0, trophy: 0, gem: 0 },
  gear: { armor: 0, gun: 0, pack: 0, rocket: 0 },
  kills: 0,
  wins: PLANETS.map(() => 0),
  story: false,
});

const whole = (v: unknown, max = 1e9) => (typeof v === 'number' && v > 0 ? Math.min(max, Math.floor(v)) : 0);

/** Reads a save from any version, and repairs anything broken in it. */
export function parse(text: string | null): Save {
  const s = fresh();
  try {
    const o = JSON.parse(text ?? 'null') as Partial<Save> | null;
    if (!o || typeof o !== 'object') return s;
    s.coins = whole(o.coins);
    s.kills = whole(o.kills);
    s.story = !!o.story;
    for (const id of LOOT_IDS) s.bag[id] = whole(o.bag?.[id]);
    for (const k of Object.keys(s.gear) as Slot[]) s.gear[k] = whole(o.gear?.[k], SHOP[k].length - 1);
    s.wins = s.wins.map((_, i) => whole(o.wins?.[i]));
  } catch {
    // a broken save just means a new game
  }
  return s;
}
export function load(): Save {
  try {
    return parse(localStorage.getItem(KEY));
  } catch {
    return fresh();
  }
}
export function store(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode: play on without saving
  }
}

/** Counts one beaten bad guy. True when this one drops a special gem. */
export function countKill(s: Save): boolean {
  s.kills++;
  return s.kills % GEM_EVERY === 0;
}
/** Sells all of one kind of treasure and returns the money made. */
export function sell(s: Save, id: LootId): number {
  const got = s.bag[id] * LOOT[id].price;
  s.bag[id] = 0;
  s.coins += got;
  return got;
}
export const bagValue = (s: Save) => LOOT_IDS.reduce((a, id) => a + s.bag[id] * LOOT[id].price, 0);

/** The next thing to buy of this kind, or undefined when you have the best. */
export const nextItem = (s: Save, slot: Slot) => SHOP[slot][s.gear[slot] + 1];
export function buy(s: Save, slot: Slot): boolean {
  const it = nextItem(s, slot);
  if (!it || s.coins < it.price) return false;
  s.coins -= it.price;
  s.gear[slot]++;
  return true;
}
/** Planets open one after another. */
export const unlocked = (s: Save, planet: number) => planet === 0 || s.wins[planet - 1] > 0;
export const pipIsFree = (s: Save) => s.wins[PLANETS.length - 1] > 0;
