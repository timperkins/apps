// The two sides you can play, picked when you join a game (or in test
// mode): the Concord, with rifles, tanks, jets and warships and Lumen light
// weapons, and the Dominion, with flamethrowers, tesla arcs, heavy armor and
// floating Airships. A player's color (FACTIONS) is separate: any color can
// play either side. What each side can build is in TECH (src/v2/tech.ts):
// an entry with a `side` belongs to that side only.
import type { UnitKind } from './combat';
import type { BuildingKind } from './sprites';

export type Side = 0 | 1;
export const CONCORD: Side = 0;
export const DOMINION: Side = 1;

export const SIDES: { id: Side; name: string; blurb: string }[] = [
  { id: CONCORD, name: 'Concord', blurb: 'Rifles, tanks, jets, warships and Lumen light weapons.' },
  { id: DOMINION, name: 'Dominion', blurb: 'Flamethrowers, tesla arcs, heavy armor and floating Airships.' },
];

export const sideName = (s: Side): string => SIDES[s]?.name ?? SIDES[0].name;
/** A side from anything (an old save, a message from another screen): 0 unless it is 1. */
export const toSide = (s: unknown): Side => (s === 1 ? DOMINION : CONCORD);

/** How each side starts: its escort, the enemy base and army in single player,
 * and the full base and army of the Combat test stage. */
export interface Kit {
  start: [UnitKind, number][]; // with the Foundry vehicle
  base: BuildingKind[]; // the enemy's base in single player (as well as its yard)
  army: [UnitKind, number][]; // ...and its army
  combatBase: BuildingKind[]; // your base in the Combat stage
  garrison: [UnitKind, number][]; // the Combat stage's armies
  extra: [UnitKind, number][]; // ...and one of each of these for you
  ships: UnitKind[]; // ...and these by your Naval yard
}

export const KITS: Record<Side, Kit> = {
  [CONCORD]: {
    start: [['mcv', 1], ['light', 2], ['buggy', 1], ['inf', 3]],
    base: ['power', 'factory', 'barracks', 'refinery', 'silo', 'radar', 'tower', 'tower', 'pillbox', 'helipad', 'power'],
    army: [['light', 6], ['heavy', 3], ['buggy', 3], ['hauler', 1], ['arty', 2], ['heli', 1], ['inf', 8], ['rocket', 4], ['gren', 3]],
    combatBase: ['yard', 'radar', 'factory', 'refinery', 'barracks', 'lab', 'helipad', 'depot', 'silo', 'uplink', 'power', 'power', 'power', 'power', 'power', 'power', 'tower', 'pillbox', 'aa', 'prism', 'wall'],
    garrison: [['light', 6], ['heavy', 3], ['buggy', 3], ['arty', 2], ['heli', 1], ['inf', 8], ['rocket', 4], ['gren', 3], ['dog', 2], ['lumen', 2], ['comet', 1], ['skyguard', 2]],
    extra: [['eng', 1], ['cmdo', 1], ['apc', 1], ['heron', 1]],
    ships: ['carrier', 'otter', 'destroyer', 'cruiser'],
  },
  [DOMINION]: {
    start: [['mcv', 1], ['brute', 2], ['flak', 1], ['levy', 3]],
    base: ['power', 'factory', 'barracks', 'refinery', 'silo', 'radar', 'coil', 'fbunk', 'fbunk', 'power', 'power'],
    army: [['brute', 6], ['jugg', 2], ['flak', 2], ['hauler', 1], ['scorch', 2], ['levy', 8], ['shock', 3], ['flamer', 3]],
    combatBase: ['yard', 'radar', 'factory', 'refinery', 'barracks', 'lab', 'depot', 'silo', 'power', 'power', 'power', 'power', 'power', 'power', 'power', 'fbunk', 'aa', 'coil', 'wall'],
    garrison: [['brute', 6], ['jugg', 2], ['flak', 2], ['arctank', 2], ['scorch', 2], ['levy', 8], ['shock', 3], ['flamer', 3], ['flaker', 2], ['airship', 1]],
    extra: [['eng', 1]],
    ships: ['otter', 'sub'],
  },
};
