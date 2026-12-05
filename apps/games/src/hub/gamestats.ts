// Shared numbers for every game on the hub, seen by everyone on every device (Tim's handwritten page):
// how many times each game has been played (ever and today) and its 5-star rating.
//
// One Firestore document per game, gamestats/{gameId}: { total, day, today, ratingSum, ratingCount }.
// "Today" is the day in Pacific time. Guests count too, so the rules allow writes without signing in,
// but only as +1 play or one 1–5 star vote at a time (see firestore.rules).
//
// Rating once a day: kept per device in localStorage, and for profiles also in rated/{uid} so it holds
// on every device they log in on.
import { collection, doc, getDoc, getDocs, runTransaction, setDoc } from 'firebase/firestore';
import { auth, db } from './firebase';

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
const ratedRef = (uid: string) => doc(db, 'rated', uid);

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

type Rated = Record<string, { day: string; stars: number }>;

function localRated(): Rated {
  try { return JSON.parse(localStorage.getItem(RATED_KEY) || '{}') as Rated; } catch { return {}; }
}

let cloudRated: Rated = {};
let cloudUid = '';

/** Loads the signed-in profile's ratings, so "rated today" holds across devices. */
export async function loadMyRatings() {
  const uid = auth.currentUser && !auth.currentUser.isAnonymous ? auth.currentUser.uid : '';
  if (!uid) { cloudRated = {}; cloudUid = ''; return; }
  if (uid === cloudUid) return;
  try {
    const snap = await getDoc(ratedRef(uid));
    cloudRated = (snap.data() as Rated | undefined) ?? {};
    cloudUid = uid;
  } catch (err) {
    console.warn('[hub] loading ratings failed', err);
  }
}

/** The stars this device or profile gave a game today, or 0 if it can still be rated today. */
export function ratedToday(id: string): number {
  const day = todayKey();
  const l = localRated()[id];
  if (l?.day === day) return l.stars;
  const c = cloudUid && auth.currentUser?.uid === cloudUid ? cloudRated[id] : undefined;
  if (c?.day === day) return c.stars;
  return 0;
}

/** Gives a game 1–5 stars. Returns an error to show, or null if it worked. */
export async function rate(id: string, stars: number): Promise<string | null> {
  const s = Math.round(stars);
  if (!(s >= 1 && s <= 5)) return 'Pick 1 to 5 stars.';
  if (ratedToday(id)) return 'You already rated this game today. Come back tomorrow!';
  const day = todayKey();
  const ref = statsRef(id);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const d = read(snap.data() as Partial<Doc> | undefined);
      const next: Doc = { ...d, ratingSum: d.ratingSum + s, ratingCount: d.ratingCount + 1 };
      tx.set(ref, next);
      cache?.set(id, shown(next));
    });
  } catch (err) {
    console.warn('[hub] rating failed', err);
    return "Couldn't save your rating. Check the internet and try again.";
  }
  const local = localRated();
  local[id] = { day, stars: s };
  try { localStorage.setItem(RATED_KEY, JSON.stringify(local)); } catch { /* ignore */ }
  const u = auth.currentUser;
  if (u && !u.isAnonymous) {
    cloudRated[id] = { day, stars: s };
    cloudUid = u.uid;
    void setDoc(ratedRef(u.uid), { [id]: { day, stars: s } }, { merge: true }).catch((err) => console.warn('[hub] saving rating failed', err));
  }
  return null;
}
