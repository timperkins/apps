// O-coins: a hub currency (Tim's page: "a visible thing for getting O-coins" on the hub).
// A later page says O-coins should not come from Booty Man, so it now uses its own Boot Sparkles instead.
// Then: "In all games once you play and finish you get O-coins". ocoinpay.ts pays them, boosts.ts and packs.ts are what
// you can buy, and shop.ts is the shop.
// They live in localStorage under a game key, so they work for guests and, like every game save, ride along
// with a signed-in profile's cloud saves. O-Bucks (the profile currency) stay separate.

const KEY = 'booty-man-ocoins';
const listeners = new Set<(n: number) => void>();

export const OCOIN_NAME = 'O-coins';
/** A little orange coin with an O on it. */
export const OCOIN_SVG = `<svg class="ocoin" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#ff9a1f" stroke="#a24d00" stroke-width="1.6"/><circle cx="10" cy="10" r="6.2" fill="none" stroke="#ffe08a" stroke-width="1.2" opacity=".7"/><circle cx="10" cy="10" r="3.6" fill="none" stroke="#fff6d8" stroke-width="2.2"/></svg>`;

export function getOcoins(): number {
  const n = Number(localStorage.getItem(KEY));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function set(n: number) {
  const v = Math.max(0, Math.floor(n));
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* private mode */
  }
  listeners.forEach((f) => f(v));
}

export function addOcoins(n: number) {
  if (n > 0) set(getOcoins() + n);
}

/** Takes O-coins if there are enough. Returns true if it worked. */
export function spendOcoins(n: number): boolean {
  const have = getOcoins();
  if (n <= 0 || have < n) return false;
  set(have - n);
  return true;
}

export function onOcoins(f: (n: number) => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

// ---------- what a round pays ----------

/** How a round ended. `won` is left out in games you can't win or lose. `level` is how good the bots were: 0 easy (or no bots), 1 medium, 2 hard, 3 super hard. */
export interface Over { won?: boolean; level?: number }

/** For games: a round just ended. Call it once, from the player's own screen. */
export function roundOver(won?: boolean, level?: number) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<Over>('games:over', { detail: { won, level } }));
}

const PER_MINUTE = 3, MAX_MINUTES = 40;
const BOTS = [1, 1.25, 1.6, 2];

/** O-coins for `secs` of play. `over` is null when you left before the end: then there's no prize, just the time. */
export function payFor({ secs, wins = 0, over }: { secs: number; wins?: number; over: Over | null }): number {
  const mins = Math.min(MAX_MINUTES, secs / 60);
  if (!over) {
    // small wins on the way (a boss, a level) in games that never end; at most one a minute counts
    return Math.floor(secs < 30 ? 0 : mins * PER_MINUTE + Math.min(wins, Math.ceil(mins)) * 3);
  }
  if (secs < 3) return 0;
  const prize = Math.min(1, secs / 20) * (over.won ? 12 : 5); // a round of a few seconds pays less
  return Math.max(1, Math.round((prize + mins * PER_MINUTE) * (over.won ? 1.5 : 1) * BOTS[Math.max(0, Math.min(3, over.level ?? 0))]));
}
