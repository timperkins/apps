// Each game's own mods and what its Advanced mode adds. A game reads them with modOn('id') and advanced() from
// ./state. A game with no entry here still gets every mod in list.ts and the Advanced mode in advanced.ts.
import type { Mod } from './list';

export interface GameExtras {
  mods?: Omit<Mod, 'group'>[];
  /** What Advanced mode adds in this game, one line each. */
  advanced?: string[];
}

export const EXTRAS: Record<string, GameExtras> = {};
