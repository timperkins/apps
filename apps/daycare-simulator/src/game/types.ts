import type { ItemId } from './items';

export type Phase = 'lobby' | 'intro' | 'day' | 'review' | 'heist' | 'won' | 'closed';

export type Holding = { kind: 'baby'; id: number } | { kind: 'bottle' } | { kind: 'toy'; emoji: string };

export interface ReplyOption {
  text: string;
  // 2 = smooth, 1 = meh, 0 = makes it worse.
  q: number;
}

export type Mini =
  | { id: number; kind: 'bottle'; difficulty: number; started: number }
  | { id: number; kind: 'crib'; difficulty: number; babyId: number; crib: number; started: number }
  | {
      id: number;
      kind: 'talk';
      parentId: number;
      who: string;
      emoji: string;
      says: string;
      options: ReplyOption[];
      started: number;
    };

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
  act: { label: string; p: number; x: number; y: number; waiting?: string } | null;
  ready: boolean;
  interview: string;
  stealOptions: ItemId[];
  stole: ItemId | null;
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
  talksLeft: number;
  talking: string | null;
  quality: number[];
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
  roomba: { x: number; y: number } | null;
  tables: (number | null)[];
  cribs: (number | null)[];
}
