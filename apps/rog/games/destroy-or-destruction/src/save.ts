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
  /** Colors of the lightsaber crystals found. */
  crystals: string[];
  /** Speeder bike chases finished. */
  chases: number;
  /** Has used the Force, so it needs no explaining. */
  forced: boolean;
  /** Most arena waves beaten. */
  arena: number;
  /** The room reached in the level being played, so leaving doesn't mean starting over. */
  at?: { level: string; room: number };
}

const KEY = 'destroy-or-destruction-save';

export const fresh = (): Save => ({ chapter: 'train', raids: 0, planets: 0, upgrades: [], color: '#46e0ff', finale: false, crystals: [], chases: 0, forced: false, arena: 0 });

export function load(): Save {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    if (s && ['train', 'valley', 'space', 'giant', 'planets'].includes(s.chapter ?? '')) {
      // the Star Blade used to be the only rainbow one
      if (!s.crystals && (s.planets ?? 0) > 9) s.color = 'rainbow';
      return { ...fresh(), ...s };
    }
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
