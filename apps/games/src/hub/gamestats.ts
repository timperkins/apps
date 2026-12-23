// Shared numbers for every game on the hub, seen by everyone on every device (Tim's handwritten page):
// how many times each game has been played (ever and today) and its 5-star rating.
//
// One Firestore document per game, gamestats/{gameId}: { total, day, today, ratingSum, ratingCount }.
// "Today" is the day in Pacific time. Guests count too, so the rules allow writes without signing in,
// but only as +1 play, one 1–5 star vote or one changed vote at a time (see firestore.rules).
//
// Rating is limited per device, whoever is logged in or playing as a guest: twice a day per game, kept in
// localStorage. The second rating replaces the first, so you can fix one somebody else gave on your device.
import { collection, doc, getDocs, runTransaction } from 'firebase/firestore';
import { db } from './firebase';

export interface GameNumbers {
  total: number;
  today: number;
  ratingSum: number;
  ratingCount: number;
}

interface Doc extends GameNumbers { day: string }

const RATED_KEY = 'hub.rated';

/** Today's date in Pacific time, like 2026-12-04. */
export function todayKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const statsRef = (id: string) => doc(db, 'gamestats', id);

function read(raw: Partial<Doc> | undefined): Doc {
  const n = (v: unknown) => (typeof v === 'number' && v >= 0 ? v : 0);
  return { total: n(raw?.total), day: typeof raw?.day === 'string' ? raw.day : '', today: n(raw?.today), ratingSum: n(raw?.ratingSum), ratingCount: n(raw?.ratingCount) };
}

const shown = (d: Doc): GameNumbers => ({ ...d, today: d.day === todayKey() ? d.today : 0 });

let cache: Map<string, GameNumbers> | null = null;

/** Every game's numbers, in one read of the gamestats collection. */
export async function loadAll(): Promise<Map<string, GameNumbers>> {
  const snap = await getDocs(collection(db, 'gamestats'));
  const out = new Map<string, GameNumbers>();
  snap.forEach((d) => out.set(d.id, shown(read(d.data() as Partial<Doc>))));
  cache = out;
  return out;
}

export const cached = (id: string) => cache?.get(id);

/** Counts one play of a game. Called when the game opens. */
export async function recordPlay(id: string) {
  const ref = statsRef(id);
  const day = todayKey();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const d = read(snap.data() as Partial<Doc> | undefined);
      const next: Doc = { ...d, total: d.total + 1, day, today: d.day === day ? d.today + 1 : 1 };
      tx.set(ref, next);
      cache?.set(id, shown(next));
    });
  } catch (err) {
    console.warn('[hub] counting the play failed', err);
  }
}

// ---------- ratings ----------

/** How many times a device can rate the same game in one day. The second rating replaces the first. */
export const RATINGS_A_DAY = 2;

/** `n` is how many times the game was rated that day (missing in entries saved when the limit was one). */
type Rated = Record<string, { day: string; stars: number; n?: number }>;

function localRated(): Rated {
  try { return JSON.parse(localStorage.getItem(RATED_KEY) || '{}') as Rated; } catch { return {}; }
}

/** The stars this device gave a game today (0 if none) and how many more times it can rate it today. */
export function ratedToday(id: string): { stars: number; left: number } {
  const l = localRated()[id];
  if (l?.day !== todayKey()) return { stars: 0, left: RATINGS_A_DAY };
  return { stars: l.stars, left: Math.max(0, RATINGS_A_DAY - (l.n ?? 1)) };
}

const saving = new Set<string>();

/** Gives a game 1–5 stars, or changes the stars this device gave it today. Returns an error to show, or null if it worked. */
export async function rate(id: string, stars: number): Promise<string | null> {
  const s = Math.round(stars);
  if (!(s >= 1 && s <= 5)) return 'Pick 1 to 5 stars.';
  const { stars: before, left } = ratedToday(id);
  if (!left) return `This device already rated this game ${RATINGS_A_DAY} times today. Come back tomorrow!`;
  if (s === before || saving.has(id)) return null; // same stars again, or a double tap: don't use up a rating
  saving.add(id);
  const day = todayKey();
  const ref = statsRef(id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const d = read(snap.data() as Partial<Doc> | undefined);
      const next: Doc = before && d.ratingCount
        ? { ...d, ratingSum: d.ratingSum - before + s }
        : { ...d, ratingSum: d.ratingSum + s, ratingCount: d.ratingCount + 1 };
      tx.set(ref, next);
      cache?.set(id, shown(next));
    });
  } catch (err) {
    console.warn('[hub] rating failed', err);
    return "Couldn't save your rating. Check the internet and try again.";
  } finally {
    saving.delete(id);
  }
  const local = localRated();
  local[id] = { day, stars: s, n: RATINGS_A_DAY - left + 1 };
  try { localStorage.setItem(RATED_KEY, JSON.stringify(local)); } catch { /* ignore */ }
  return null;
}
