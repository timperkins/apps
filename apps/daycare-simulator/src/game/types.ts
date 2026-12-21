import type { DecorId } from './decor';
import type { ItemId } from './items';

export type Phase = 'lobby' | 'intro' | 'day' | 'review' | 'heist' | 'won' | 'closed';

export type ActKind = 'window' | 'phone' | 'feed' | 'rock' | 'pat' | 'mop' | 'change' | 'crate';

// How the team gets into the rival daycare tonight.
export type Entry = 'side' | 'lock' | 'guard' | 'front';

export interface Pedestal {
  item: ItemId;
  x: number;
  y: number;
  takenBy: string | null;
}

export type Holding = { kind: 'baby'; id: number } | { kind: 'bottle' } | { kind: 'toy'; emoji: string; second?: string };

export type Mini =
  | { id: number; kind: 'bottle'; difficulty: number; started: number }
  | { id: number; kind: 'crib'; difficulty: number; babyId: number; crib: number; started: number }
  | { id: number; kind: 'lock'; difficulty: number; started: number };

export interface Player {
  id: string;
  name: string;
  color: number;
  x: number;
  y: number;
  // Input from the player's device.
  mx: number;
  my: number;
  use: boolean;
  holding: Holding | null;
  mini: Mini | null;
  // What the held Use button is doing this tick, for progress rings.
  // What the player is doing right now; kind drives their animation.
  act: { kind?: ActKind; label: string; p: number; x: number; y: number; waiting?: string } | null;
  ready: boolean;
  vote: DecorId | null; // tonight's décor pick
  interview: string;
  stole: ItemId | null;
  look: number;
  connected: boolean;
}

export type BabyAt = 'outside' | 'floor' | 'held' | 'crib' | 'table' | 'home' | 'gone';

export interface Baby {
  id: number;
  name: string;
  look: number;
  x: number;
  y: number;
  at: BabyAt;
  heldBy: string | null;
  crib: number;
  table: number;
  // Each need grows to 1; at 1 it is active and its "since" time is set.
  hunger: number;
  dirty: number;
  tired: number;
  hungrySince: number;
  dirtySince: number;
  tiredSince: number;
  blowout: boolean;
  asleep: boolean;
  sleepP: number;
  napLeft: number;
  wakeIn: number;
  cry: number;
  feedP: number;
  changeP: number;
  leakIn: number;
  // Crawling target on the floor.
  tx: number;
  ty: number;
  toyIn: number;
  parent: string;
  parentEmoji: string;
  // Seconds for each need to fill up, picked per baby.
  hr: number;
  dr: number;
  tr: number;
}

export interface Mess {
  id: number;
  x: number;
  y: number;
  kind: number;
  p: number;
}

export interface FloorThing {
  id: number;
  x: number;
  y: number;
  kind: 'toy' | 'bottle';
  emoji: string;
}

export type ParentState = 'waiting' | 'queue' | 'waitBaby' | 'leaving' | 'done';

export interface Parent {
  id: number;
  babyId: number;
  kind: 'drop' | 'pick';
  who: string;
  emoji: string;
  arrive: number;
  state: ParentState;
  patience: number;
  look: number;
  x: number;
  y: number;
  bubble: string;
  bubbleUntil: number;
  honkIn: number;
}

export interface Phone {
  ringing: boolean;
  age: number;
  nextRing: number;
  p: number;
  caller: string;
}

export interface Crate {
  present: boolean;
  age: number;
  p: number;
  next: number;
}

export interface DayStats {
  babies: number;
  babySec: number;
  neglect: number;
  crySec: number;
  messSec: number;
  calls: number;
  answered: number;
  missed: number;
  parentScores: number[];
  stormed: number;
  burnt: number;
  woken: number;
  changes: number;
  feeds: number;
  naps: number;
  cleaned: number;
  toysBinned: number;
  toysEnd: number;
  messesEnd: number;
  badPickups: string[];
  overtime: number;
}

export interface Review {
  who: string;
  stars: number;
  text: string;
}

export interface DayResult {
  day: number;
  stars: number;
  reviews: Review[];
  breakdown: { label: string; score: number }[];
  stats: DayStats;
}

export interface GameEvent {
  seq: number;
  kind: string;
  text?: string;
  pid?: string;
  x?: number;
  y?: number;
  baby?: number; // a baby whose need was just met: they show hearts
}

export interface GameState {
  phase: Phase;
  day: number;
  t: number;
  dayLength: number;
  timer: number;
  players: Record<string, Player>;
  hostId: string;
  babies: Baby[];
  messes: Mess[];
  things: FloorThing[];
  parents: Parent[];
  phone: Phone;
  crate: Crate;
  napTime: boolean;
  decor: DecorId[]; // cosmetic upgrades picked so far
  decorOptions: DecorId[]; // tonight's choices, shown on the review screen // announced today that most babies are asleep
  diapers: number;
  formula: number;
  items: Partial<Record<ItemId, number>>;
  stats: DayStats;
  results: DayResult[];
  events: GameEvent[];
  seq: number;
  nextId: number;
  taunt: { text: string; until: number } | null;
  nextTaunt: number;
  heistText: string;
  // The heist: break the rival's window, then each player grabs one item off a pedestal.
  windowHP: number;
  windowBroken: boolean; // the way in is open (window smashed, lock picked or guard bribed)
  entry: Entry;
  pedestals: Pedestal[];
  roomba: { x: number; y: number } | null;
  tables: (number | null)[];
  cribs: (number | null)[];
}
