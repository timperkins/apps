import { JOBS, MYSTERY, MYSTERY_JOBS, PEOPLE } from './jobs';

/** Everything the wheel remembers between family nights. */
export interface WheelState {
  /** How many times the wheel has been turned. */
  turns: number;
  /** Index into MYSTERY_JOBS for this week, or -1 before the first turn. */
  mystery: number;
  /** Mystery jobs already handed out in this round of all fifty. */
  used: number[];
  /** When the wheel was last turned (ms), or 0. */
  turnedAt: number;
  /** Whether this week's one respin of the mystery job has been used. Missing in older saves. */
  respun?: boolean;
  /** The state before the last turn, so one accidental push can be undone. */
  prev: { mystery: number; used: number[]; turnedAt: number } | null;
}

export const START: WheelState = { turns: 0, mystery: -1, used: [], turnedAt: 0, prev: null };

const mod = (a: number, n: number) => ((a % n) + n) % n;

export const jobOf = (person: number, turns: number) => mod(person + turns, JOBS.length);
export const personWith = (job: number, turns: number) => mod(job - turns, PEOPLE.length);
export const mysteryPerson = (turns: number) => personWith(MYSTERY, turns);

/** Next week's state. No mystery job repeats until all of them have been used. */
export function turn(s: WheelState, now: number, random = Math.random): WheelState {
  const all = MYSTERY_JOBS.map((_, i) => i);
  let used = s.used;
  let left = all.filter((i) => !used.includes(i));
  if (!left.length) {
    used = [];
    left = all.filter((i) => i !== s.mystery);
  }
  const mystery = left[Math.floor(random() * left.length)];
  return {
    turns: s.turns + 1,
    mystery,
    used: [...used, mystery],
    turnedAt: now,
    respun: false,
    prev: { mystery: s.mystery, used: s.used, turnedAt: s.turnedAt },
  };
}

export const canRespin = (s: WheelState) => s.mystery >= 0 && !s.respun;

/** Swaps this week's mystery job for another, once. The one turned down goes back in the pile. */
export function respin(s: WheelState, random = Math.random): WheelState {
  if (!canRespin(s)) return s;
  const others = MYSTERY_JOBS.map((_, i) => i).filter((i) => i !== s.mystery);
  const fresh = others.filter((i) => !s.used.includes(i));
  const from = fresh.length ? fresh : others;
  const mystery = from[Math.floor(random() * from.length)];
  return { ...s, mystery, used: fresh.length ? [...s.used.filter((i) => i !== s.mystery), mystery] : [mystery], respun: true };
}

export function undo(s: WheelState): WheelState {
  return s.prev ? { ...s.prev, turns: s.turns - 1, respun: true, prev: null } : s;
}

/** A second turn this soon is probably an accident, so the app asks first. */
export const turnedRecently = (s: WheelState, now: number) => s.turnedAt > 0 && now - s.turnedAt < 3 * 24 * 3600_000;
