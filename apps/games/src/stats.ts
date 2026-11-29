// Shared game stats. Games call recordResult() when a game ends.
// Results are counted in localStorage for now, and every result is also sent as a
// `games:result` window event, so an accounts system can listen and save them to a profile.

export type Outcome = 'win' | 'loss' | 'draw';

export interface GameResult {
  game: string; // the game's registry id, e.g. 'tic-tac-toe'
  outcome: Outcome; // from the signed-in player's side
  mode?: string; // e.g. 'bot-hard'
}

export interface GameStats { wins: number; losses: number; draws: number }

const KEY = 'games-stats-v1';
type Store = Record<string, GameStats>;

function load(): Store {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') as Store; } catch { return {}; }
}

/** Stats for one game, or for one game + mode when `mode` is given. */
export function getStats(game: string, mode?: string): GameStats {
  const s = load()[mode ? `${game}:${mode}` : game];
  return { wins: s?.wins ?? 0, losses: s?.losses ?? 0, draws: s?.draws ?? 0 };
}

export function recordResult(r: GameResult) {
  const store = load();
  const field = r.outcome === 'win' ? 'wins' : r.outcome === 'loss' ? 'losses' : 'draws';
  for (const k of r.mode ? [r.game, `${r.game}:${r.mode}`] : [r.game]) {
    const s = (store[k] ??= { wins: 0, losses: 0, draws: 0 });
    s[field]++;
  }
  try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent<GameResult>('games:result', { detail: r }));
}
