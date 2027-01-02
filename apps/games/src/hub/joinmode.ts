// Tim's setting: before picking a game, choose how multiplayer games start.
// "auto" (the default) joins an online game with room, or hosts one (with bots where the game has them).
// "lobby" shows each game's own lobby (host, join by code, online list), like before.
// Kept per device in localStorage.

export type JoinMode = 'auto' | 'lobby';

const KEY = 'hub.joinMode';

/** What was picked in the lobby (hub/halls) for the game that's open now. It goes before the setting. */
let once: JoinMode | null = null;
export function joinThisTime(m: JoinMode | null) { once = m; }

export function getJoinMode(): JoinMode {
  if (once) return once;
  try { return localStorage.getItem(KEY) === 'lobby' ? 'lobby' : 'auto'; } catch { return 'auto'; }
}

export function setJoinMode(m: JoinMode) {
  try { localStorage.setItem(KEY, m); } catch { /* private mode: stays auto */ }
}

export const autoJoinOn = () => getJoinMode() === 'auto';

export interface AutoGame { code: string; name?: string; players?: number }

export interface AutoJoinOpts {
  /** The game's online list. */
  list: () => Promise<AutoGame[]>;
  /** Joins by code; throws if it can't. */
  join: (code: string) => Promise<unknown>;
  /** Hosts a game. Throws if it can't. */
  host: () => Promise<unknown>;
  /** Games with this many players (or more) are skipped. */
  max?: number;
  /** Shows progress ("Looking for a game…"). */
  say?: (text: string) => void;
  /** True once the player did something else (picked a button, left the game). */
  cancelled?: () => boolean;
}

const timeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, r) => setTimeout(() => r(new Error('slow')), ms))]);

/**
 * Joins the first online game with room (trying up to two), otherwise hosts.
 * Returns 'joined', 'hosted', 'cancelled', or 'failed' (couldn't host either: the lobby stays up).
 */
export async function autoJoinOrHost(o: AutoJoinOpts): Promise<'joined' | 'hosted' | 'cancelled' | 'failed'> {
  const stop = () => !!o.cancelled?.();
  if (openGame && takeForceHost(openGame)) {
    o.say?.('Hosting a game…');
    try { await o.host(); return 'hosted'; } catch (err) { console.warn('[auto-join] could not host', err); return 'failed'; }
  }
  // no internet: say so right away instead of trying for half a minute (each lobby has a way to play alone)
  if (navigator.onLine === false) return 'failed';
  o.say?.('Looking for a game to join…');
  try {
    const games = (await timeout(o.list(), 6000)).filter((g) => g.code && (o.max == null || (g.players ?? 1) < o.max));
    for (const g of games.slice(0, 2)) {
      if (stop()) return 'cancelled';
      o.say?.(`Joining ${g.name ?? 'a game'}…`);
      try { await o.join(g.code); return 'joined'; } catch { /* try the next one, then host */ }
    }
  } catch (err) { console.warn('[auto-join] could not look for games', err); }
  if (stop()) return 'cancelled';
  o.say?.('No games to join. Hosting one…');
  try { await o.host(); return 'hosted'; } catch (err) { console.warn('[auto-join] could not host', err); return 'failed'; }
}

// Tim's Zombie Invasion message: "if you hold Shift and then click on the game, you will automatically be one of
// the servers". Shift+click on a game's card marks it here (for this tab only), and the game hosts right away
// instead of joining someone. autoJoinOrHost() honors it too, so every game using it gets Shift+click hosting.
const HOST_KEY = 'hub.forceHost';

/** The game that's open right now (set by the hub), so autoJoinOrHost() knows which Shift+click to look for. */
let openGame = '';
export function setOpenGame(gameId: string) {
  openGame = gameId;
  try { if (sessionStorage.getItem(HOST_KEY) !== gameId) sessionStorage.removeItem(HOST_KEY); } catch { /* ignore */ }
}

export function markForceHost(gameId: string) {
  try { sessionStorage.setItem(HOST_KEY, gameId); } catch { /* private mode: just opens normally */ }
}

/** Did the player Shift+click this game to host it? Only looks; takeForceHost() uses it up. */
export function hostAsked(gameId: string) {
  try { return sessionStorage.getItem(HOST_KEY) === gameId; } catch { return false; }
}

/** True (once) if the player Shift+clicked this game to host it. */
export function takeForceHost(gameId: string) {
  try {
    if (sessionStorage.getItem(HOST_KEY) !== gameId) return false;
    sessionStorage.removeItem(HOST_KEY);
    return true;
  } catch { return false; }
}
