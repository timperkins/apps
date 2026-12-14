// Tim's setting: before picking a game, choose how multiplayer games start.
// "auto" (the default) joins an online game with room, or hosts one (with bots where the game has them).
// "lobby" shows each game's own lobby (host, join by code, online list), like before.
// Kept per device in localStorage.

export type JoinMode = 'auto' | 'lobby';

const KEY = 'hub.joinMode';

export function getJoinMode(): JoinMode {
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
