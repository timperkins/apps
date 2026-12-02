// How far you have got in each campaign, kept in this browser (localStorage):
// the missions you have won, your best time and the bonus objectives done in
// each, and the difficulty you last picked.
import type { Difficulty } from './types';

export interface MissionRecord {
  won: boolean;
  best?: number; // fastest win, seconds
  bonus?: number; // most bonus objectives done in a win
  difficulty?: Difficulty; // hardest difficulty won on
}

export interface Progress {
  missions: Record<string, MissionRecord>;
  difficulty: Difficulty;
}

const KEY = 'ra-campaign';
const RANK: Record<Difficulty, number> = { easy: 0, normal: 1, hard: 2 };

export interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}
const store = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

export function loadProgress(s: Store | null = store()): Progress {
  const fresh: Progress = { missions: {}, difficulty: 'normal' };
  try {
    const raw = s?.getItem(KEY);
    if (!raw) return fresh;
    const p = JSON.parse(raw) as Partial<Progress>;
    return { missions: p.missions && typeof p.missions === 'object' ? p.missions : {}, difficulty: p.difficulty && p.difficulty in RANK ? p.difficulty : 'normal' };
  } catch {
    return fresh;
  }
}

export function saveProgress(p: Progress, s: Store | null = store()): void {
  try {
    s?.setItem(KEY, JSON.stringify(p));
  } catch {
    // (private browsing: progress just isn't kept)
  }
}

/** A win, kept: the best time and bonus count, and the hardest difficulty. */
export function recordWin(p: Progress, id: string, time: number, bonus: number, d: Difficulty): Progress {
  const was = p.missions[id];
  const rec: MissionRecord = {
    won: true,
    best: was?.best !== undefined ? Math.min(was.best, time) : time,
    bonus: Math.max(was?.bonus ?? 0, bonus),
    difficulty: was?.difficulty && RANK[was.difficulty] > RANK[d] ? was.difficulty : d,
  };
  return { ...p, missions: { ...p.missions, [id]: rec } };
}

/** A mission is open once one before it in its campaign is won (the first always is).
 * Two missions with the same number are a choice: winning either opens the next. */
export function unlocked(p: Progress, list: { id: string; n: number }[], id: string): boolean {
  const m = list.find((x) => x.id === id);
  if (!m) return false;
  return m.n === 1 || list.some((x) => x.n === m.n - 1 && p.missions[x.id]?.won);
}

// A won mission's medal: bronze, silver or gold for the hardest difficulty
// it was won on, with a star when every bonus objective was done too.
const METAL: Record<Difficulty, string> = { easy: 'Bronze', normal: 'Silver', hard: 'Gold' };
export function medalOf(rec: MissionRecord, bonusOf: number): { metal: string; star: boolean } {
  return { metal: METAL[rec.difficulty ?? 'normal'], star: bonusOf > 0 && (rec.bonus ?? 0) >= bonusOf };
}
