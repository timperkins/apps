// The online list for games that use together.ts: open rooms, kept in Firestore's hosts collection (the same one
// the other multiplayer games use) with game: 't-<game id>' and the join code in world.
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { collection, deleteDoc, doc, getDocs, getFirestore, limit, orderBy, query, setDoc, Timestamp, where } from 'firebase/firestore';

const fb = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
}, 'together');
const auth = getAuth(fb);
// CI sets the database id (games for prod, games-preview for previews); local runs use the preview one.
const db = getFirestore(fb, import.meta.env.VITE_FIRESTORE_DATABASE_ID || 'games-preview');
const LIFETIME_MS = 3 * 60 * 60 * 1000;
const STALE_MS = 3 * 60 * 1000;

let userP: Promise<User> | null = null;
function user(): Promise<User> {
  userP ??= new Promise<User>((resolve, reject) => {
    const stop = onAuthStateChanged(auth, (u) => { if (u) { stop(); resolve(u); } });
    signInAnonymously(auth).catch((e) => { stop(); userP = null; reject(e); });
  });
  return userP;
}

export interface OnlineRoom { code: string; name: string; players: number }

export async function listRooms(game: string): Promise<OnlineRoom[]> {
  await user();
  const since = Timestamp.fromMillis(Date.now() - STALE_MS);
  const snap = await getDocs(query(collection(db, 'hosts'), where('updatedAt', '>', since), orderBy('updatedAt', 'desc'), limit(50)));
  return snap.docs.map((d) => d.data()).filter((x) => x.game === `t-${game}` && x.world)
    .map((x) => ({ code: String(x.world), name: String(x.name ?? 'A game'), players: Number(x.players ?? 1) }));
}

/** Keeps this room on the list while it's open. Returns stop(). Problems here never stop the game itself. */
export function listRoom(game: string, code: string, name: string, players: () => number) {
  let uid = '', stopped = false, last = -1;
  const write = async (force = false) => {
    try {
      const u = await user();
      if (stopped) return;
      uid = u.uid;
      const n = players();
      if (!force && last === n) return;
      last = n;
      await setDoc(doc(db, 'hosts', uid), {
        game: `t-${game}`, name: name.slice(0, 24), world: code, players: n,
        updatedAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + LIFETIME_MS),
      });
    } catch (err) { console.warn('[together] could not list the room online', err); }
  };
  void write(true);
  const beat = window.setInterval(() => void write(true), 60_000);
  const quick = window.setInterval(() => void write(), 4_000);
  return () => {
    stopped = true;
    clearInterval(beat); clearInterval(quick);
    if (uid) void deleteDoc(doc(db, 'hosts', uid)).catch(() => {});
  };
}
