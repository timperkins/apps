// What a campaign mission is made of. Each mission is data (missions.ts):
// the world it starts with (MissionSetup, read by IsoGame.generate), what
// you are told before it, what you must do to win, and the scripted moments
// along the way (triggers), which the Director (director.ts) runs.
import type { Side } from '../v2/sides';
import type { BotLevel, BotTune } from '../v2/bot';
import type { BuildingKind } from '../v2/sprites';
import type { UnitKind } from '../v2/combat';
import type { MissionSetup, Place, Troops } from '../v2/mission';

export type Difficulty = 'easy' | 'normal' | 'hard';
export const DIFFICULTIES: { id: Difficulty; name: string; blurb: string }[] = [
  { id: 'easy', name: 'Easy', blurb: 'Smaller enemy forces and more credits.' },
  { id: 'normal', name: 'Normal', blurb: 'The battle as planned.' },
  { id: 'hard', name: 'Hard', blurb: 'Bigger, quicker enemy forces.' },
];

/** Something that is true or not at a moment in the mission. */
export type Cond =
  | { k: 'time'; s: number } // this many seconds in
  | { k: 'destroyAll' } // the enemy has no buildings left (walls and derricks aside)
  | { k: 'destroy'; kinds: BuildingKind[]; near?: Place; r?: number } // none of these enemy buildings left (only those near a place, if given)
  | { k: 'reach'; at: Place; r?: number; n?: number; tag?: string } // n of your units (1 if left out; only those a trigger with this tag sent in, if given) are near a place
  | { k: 'killed'; n: number; kinds?: UnitKind[] } // you have destroyed this many enemy units (of these kinds, if given)
  | { k: 'have'; kinds: BuildingKind[] } // you have one of these standing
  | { k: 'lost'; kinds: BuildingKind[] } // you have none of these left (after having had one)
  | { k: 'wiped' } // you have nothing left at all
  | { k: 'done'; id: string } // an objective is done
  | { k: 'cleared'; tag: string }; // every unit sent in by a trigger with this tag is gone

export interface Objective {
  id: string;
  text: string;
  when: Cond; // done once this is true
  bonus?: boolean; // not needed to win
  hidden?: boolean; // only shown once a trigger reveals it
}

export type Action =
  | { a: 'say'; text: string; who?: string } // a message from your commander (or who)
  | { a: 'reinforce'; units: Troops; at: Place; text?: string; tag?: string } // your units arrive here
  | { a: 'wave'; units: Troops; at: Place; tag?: string } // enemy units arrive here and attack you
  | { a: 'reveal'; at: Place; r?: number } // lift the shroud here
  | { a: 'show'; id: string } // reveal a hidden objective
  | { a: 'credits'; n: number } // money for you
  | { a: 'win' }
  | { a: 'lose'; text?: string };

export interface Trigger {
  when: Cond;
  do: Action[];
  every?: number; // fire again this many seconds after each time (once otherwise)
  until?: Cond; // ...until this is true
}

export interface Mission {
  id: string;
  side: Side;
  n: number; // its place in its side's campaign, from 1 (two missions with the same n are a choice: win either to go on)
  title: string;
  place: string; // where on the planet, for the briefing
  briefing: string[]; // paragraphs, from your commander
  map: string; // a map id (maps.ts); every map is made from the same seed
  setup: MissionSetup;
  objectives: Objective[];
  triggers?: Trigger[];
  lose?: Cond[]; // you lose if any of these is true (as well as having nothing left)
  bot?: { level: BotLevel; tune?: BotTune }; // the enemy builds and attacks like a player
  hint?: string; // a tip shown under the briefing
}

/** A campaign: one side's missions, in order. */
export interface Campaign {
  side: Side;
  title: string;
  blurb: string;
  commander: string; // who briefs you
  missions: Mission[];
}
