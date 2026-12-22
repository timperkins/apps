// Progress, kept in this browser.

export type Chapter = 'train' | 'valley' | 'space' | 'giant' | 'planets';
export type UpgradeId = 'heart' | 'saber' | 'guard' | 'ship';

export interface Save {
  chapter: Chapter;
  /** Raider ships beaten so far (0 to 3). */
  raids: number;
  /** Planet bosses beaten so far (0 to 10). Each one's prize improves the lightsaber. */
  planets: number;
  upgrades: UpgradeId[];
  color: string;
  /** Chambu's second ship is beaten too. */
  finale: boolean;
  /** Most arena waves beaten. */
  arena: number;
  /** The room reached in the level being played, so leaving doesn't mean starting over. */
  at?: { level: string; room: number };
}

const KEY = 'destroy-or-destruction-save';

export const fresh = (): Save => ({ chapter: 'train', raids: 0, planets: 0, upgrades: [], color: '#46e0ff', finale: false, arena: 0 });

export function load(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    if (s && ['train', 'valley', 'space', 'giant', 'planets'].includes(s.chapter ?? '')) return { ...fresh(), ...s };
  } catch {
    // a broken save just means a new game
  }
  return fresh();
}

export function store(s: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // private mode: play on without saving
  }
}

export const count = (s: Save, u: UpgradeId) => s.upgrades.filter((x) => x === u).length;
