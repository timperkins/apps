// Boot Sparkles: Booty Man's own buff-shop money, dropped by monsters (magic dust from the Booty Man's boot).
// Tim's page: O-coins should not come from Booty Man, so this game no longer gives O-coins.
// Kept in localStorage, so they ride along with a profile's cloud saves like every other game save.
const KEY = 'booty-man-sparkles';

export const SPARKLE_NAME = 'Boot Sparkles';

export const SPARKLE_SVG = `<svg class="ocoin" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z" fill="#ffe46a" stroke="#b07a00" stroke-width="1.2" stroke-linejoin="round"/><circle cx="10" cy="10" r="2" fill="#fffbe6"/></svg>`;

export function getSparkles(): number {
  const n = Number(localStorage.getItem(KEY));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function set(n: number) {
  try {
    localStorage.setItem(KEY, String(Math.max(0, Math.floor(n))));
  } catch {
    /* private mode */
  }
}

export function addSparkles(n: number) {
  if (n > 0) set(getSparkles() + n);
}

/** Takes Boot Sparkles if there are enough. Returns true if it worked. */
export function spendSparkles(n: number): boolean {
  const have = getSparkles();
  if (n <= 0 || have < n) return false;
  set(have - n);
  return true;
}
