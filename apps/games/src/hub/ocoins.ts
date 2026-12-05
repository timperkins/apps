// O-coins: a hub currency (Tim's page: "a visible thing for getting O-coins" on the hub).
// A later page says O-coins should not come from Booty Man, so it now uses its own Boot Sparkles instead.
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
