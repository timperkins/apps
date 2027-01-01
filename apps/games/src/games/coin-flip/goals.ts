// Coin Flip's little goals: there's always one to go for, and each one pays more pennies than the last.
export interface Landed { side: 'H' | 'T'; right: boolean; guessed: boolean; streak: number }
interface Goal { text: (n: number) => string; need: number; /** Whether this flip counts, or 'reset' to start the goal over. */ counts: (f: Landed) => boolean | 'reset' }

const GOALS: Goal[] = [
  { text: (n) => `Flip the coin ${n} times`, need: 3, counts: () => true },
  { text: (n) => `Guess right ${n} times`, need: 2, counts: (f) => f.right },
  { text: (n) => `Get ${n} heads`, need: 4, counts: (f) => f.side === 'H' },
  { text: (n) => `Get the same side ${n} times in a row`, need: 1, counts: (f) => f.streak >= 3 },
  { text: (n) => `Guess right ${n} times in a row`, need: 2, counts: (f) => f.right || 'reset' },
  { text: (n) => `Get ${n} tails`, need: 5, counts: (f) => f.side === 'T' },
  { text: (n) => `Get the same side ${n} times in a row`, need: 1, counts: (f) => f.streak >= 4 },
  { text: (n) => `Guess right ${n} times`, need: 5, counts: (f) => f.right },
  { text: (n) => `Guess right ${n} times in a row`, need: 3, counts: (f) => f.right || 'reset' },
  { text: (n) => `Get the same side ${n} times in a row`, need: 1, counts: (f) => f.streak >= 5 },
];
/** The goals about a run show how long the run has to be, not how many flips. */
const RUN = [0, 0, 0, 3, 0, 0, 4, 0, 0, 5];

export interface GoalSave { goal: number; got: number }
export const goalText = (s: GoalSave) => { const i = s.goal % GOALS.length, g = GOALS[i]; return g.text(RUN[i] || g.need); };
export const goalNeed = (s: GoalSave) => GOALS[s.goal % GOALS.length].need;
/** Every goal pays 25 pennies more than the last one, and at least a minute of what you make. */
export const goalPrize = (s: GoalSave, perSecond: number) => Math.round(Math.max(25 * (s.goal + 1), perSecond * 60));

/** Counts a flip. Returns true if that finished the goal (the next one starts right away). */
export function countFlip(s: GoalSave, f: Landed) {
  const g = GOALS[s.goal % GOALS.length], r = g.counts(f);
  if (r === 'reset') s.got = 0; else if (r) s.got++;
  if (s.got < g.need) return false;
  s.goal++; s.got = 0;
  return true;
}
