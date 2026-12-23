// Tim: "you can have a liking list, making it go to the top row, and it will go in the second to top row
// if you've at least played it before, but you can take it out of the first and second row if you don't want it."
// The picker's two top rows: games you like, then games you've played (newest first in both).
// The key doesn't start with `hub.`, so it's saved with a profile and follows it to other devices (see hub/sync.ts).
import { getStats } from '../hub/account';

const KEY = 'games-picker-v1';

interface Lists {
  liked: string[];
  played: string[];
  /** Taken out of the top rows with ✕. Playing it again doesn't bring it back; liking it does. */
  out: string[];
}

function load(): Lists {
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Lists> | null;
    return { liked: ids(raw?.liked), played: ids(raw?.played), out: ids(raw?.out) };
  } catch {
    return { liked: [], played: [], out: [] };
  }
}

function save(l: Lists) {
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private mode or full */ }
}

const without = (list: string[], id: string) => list.filter((x) => x !== id);

export const isLiked = (id: string) => load().liked.includes(id);

/** Likes a game, or takes the like back. Returns whether it's liked now. */
export function toggleLike(id: string): boolean {
  const l = load();
  const on = !l.liked.includes(id);
  l.liked = on ? [id, ...l.liked] : without(l.liked, id);
  if (on) l.out = without(l.out, id);
  save(l);
  return on;
}

/** ✕: out of both top rows. */
export function takeOut(id: string) {
  const l = load();
  l.liked = without(l.liked, id);
  l.out = [id, ...without(l.out, id)];
  save(l);
}

/** Called when a game opens. */
export function markPlayed(id: string) {
  const l = load();
  l.played = [id, ...without(l.played, id)];
  save(l);
}

/** Games played before these rows existed: the profile has stats for them, or this device has their save. */
function playedEarlier(id: string) {
  if (Object.keys(getStats(id)).length) return true;
  try {
    return [`${id}-v1`, `${id}-save-v1`].some((k) => localStorage.getItem(k) !== null);
  } catch {
    return false;
  }
}

/** The two top rows, as game ids out of `all`. A liked game is only in the liked row. */
export function topRows(all: string[]): { liked: string[]; played: string[] } {
  const l = load();
  const real = new Set(all);
  const liked = l.liked.filter((id) => real.has(id));
  const skip = new Set([...liked, ...l.out]);
  const played = [...l.played, ...all.filter((id) => !l.played.includes(id) && playedEarlier(id))];
  return { liked, played: played.filter((id) => real.has(id) && !skip.has(id)) };
}
