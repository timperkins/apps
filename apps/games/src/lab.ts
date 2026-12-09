// Tells the game lab (trom.dev, which plays these games in its own frame) when
// a game starts and finishes: every start counts as a play there, and a finish
// can earn coins. Outside the lab nothing listens, so these do nothing.

export type LabOutcome = 'win' | 'loss' | 'draw';

/** A game (or a new round of one) has started. */
export function gameStarted() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('lab:play'));
}

/** A game has finished, from this player's side when it has a winner. */
export function gameFinished(outcome?: LabOutcome, score?: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('lab:finish', { detail: { outcome, score } }));
}
