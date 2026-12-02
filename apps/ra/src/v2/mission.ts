// How a campaign mission sets up the world (src/campaign/ runs the rest):
// where you and the enemy start, what each side has, and what you may
// build. IsoGame.generate() reads this in place of the usual single-player
// start when IsoGame.mission is set. Places are fractions of the map, like
// the starts in maps.ts.
import type { UnitKind } from './combat';
import type { BuildingKind } from './sprites';

export type Place = [number, number];
export type Troops = [UnitKind, number][];

/** A group of enemy buildings and units somewhere on the map. */
export interface Outpost {
  at: Place;
  base: BuildingKind[];
  army: Troops;
}

export interface MissionSetup {
  home?: Place; // your start (the map's usual one if left out)
  enemy?: Place; // the enemy's main base
  start: Troops; // your units at the start
  base?: BuildingKind[]; // ...and a base already built round your start
  credits: number;
  enemyCredits?: number;
  // the build menu items you may use (ids in TECH); everything if left out
  tech?: string[];
  foe: { base: BuildingKind[]; army: Troops; boats?: boolean };
  outposts?: Outpost[];
  derricks?: boolean; // the tech oil derricks out on the map (on unless false)
}
