// Smashtropolis links: up to 6 players. Codes go through PeerJS (the shared ../coop/net.ts); the game runs
// on the host's device and friends get snapshots. "Online" games are listed in Firestore's hosts collection
// (game: 'smashtropolis', world: the join code), the same way H&S lists its games.
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import {
  collection, deleteDoc, doc, getDocs, getFirestore, limit, orderBy, query, setDoc, Timestamp, where,
} from 'firebase/firestore';
import { cleanCode, joinRoom, openRoom, type Link } from '../coop/net';
import { MAX_PLAYERS, type Input, type Slot, type Snap } from './game';

export { cleanCode };
const PREFIX = 'trom-smashtro-';
const GAME = 'smashtropolis';

/** Host to friend. */
export type ToFriend =
  | { t: 'you'; id: number }
  | { t: 'lobby'; slots: Slot[]; city: string; open: boolean }
  | { t: 'start'; slots: Slot[]; city: string; seed: number; titans?: boolean }
  /** On the fast lane, without fx. */
  | { t: 's'; s: Snap }
  /** One-time effects (hits, collapses, sounds), on the reliable channel so none go missing. */
  | { t: 'fx'; fx: unknown[][] }
  | { t: 'full' };
/** Friend to host. */
export type ToHost =
  | { t: 'hello'; name: string; role: string }
  | { t: 'pick'; role: string }
  /** On the fast lane. n counts up so a late one is ignored. */
  | { t: 'i'; i: Input; n?: number };

export interface HostLink {
  code: string;
  /** send(m, true) uses the fast lane (snapshots). */
  onJoin(cb: (key: number, send: (m: ToFriend, fast?: boolean) => void) => void): void;
  onLeave(cb: (key: number) => void): void;
  onMessage(cb: (key: number, m: ToHost) => void): void;
  count(): number;
  close(): void;
}

export async function hostRoom(): Promise<HostLink> {
  const room = await openRoom(PREFIX);
  const links = new Map<number, Link>();
  const joinCbs: ((k: number, s: (m: ToFriend, fast?: boolean) => void) => void)[] = [], leaveCbs: ((k: number) => void)[] = [], msgCbs: ((k: number, m: ToHost) => void)[] = [];
  let next = 1, closed = false;
  room.onLink((link) => {
    if (closed) return link.close();
    if (links.size >= MAX_PLAYERS - 1) {
      link.send({ t: 'full' });
      setTimeout(() => link.close(), 500);
      return;
    }
    const key = next++;
    links.set(key, link);
    link.onMessage((m) => { for (const cb of msgCbs) cb(key, m as ToHost); });
    link.onClose(() => { if (links.delete(key)) for (const cb of leaveCbs) cb(key); });
    for (const cb of joinCbs) cb(key, (m, fast) => (fast ? link.sendFast(m) : link.send(m)));
  });
  return {
    code: room.code,
    onJoin: (cb) => joinCbs.push(cb),
    onLeave: (cb) => leaveCbs.push(cb),
    onMessage: (cb) => msgCbs.push(cb),
    count: () => links.size,
    close: () => { closed = true; for (const l of links.values()) l.close(); links.clear(); room.close(); },
  };
}

export interface FriendLink {
  code: string;
  full: boolean;
  send(m: ToHost): void;
  /** For inputs and positions: the fast lane. */
  sendFast(m: ToHost): void;
  onMessage(cb: (m: ToFriend) => void): void;
  onClose(cb: () => void): void;
  close(): void;
}

export async function joinGame(raw: string): Promise<FriendLink> {
  const code = cleanCode(raw);
  if (!code) throw new Error('Type the code from the host’s screen.');
  const link = await joinRoom(PREFIX, code);
  const cbs: ((m: ToFriend) => void)[] = [], early: ToFriend[] = [];
  const out: FriendLink = {
    code,
    full: false,
    send: (m) => link.send(m),
    sendFast: (m) => link.sendFast(m),
    // messages that come before anyone listens wait for the first listener
    onMessage: (cb) => { cbs.push(cb); for (const m of early.splice(0)) cb(m); },
    onClose: (cb) => link.onClose(() => cb()),
    close: () => link.close(),
  };
  link.onMessage((m) => {
    if ((m as { t?: string })?.t === 'full') { out.full = true; return; }
    if (!cbs.length) early.push(m as ToFriend);
    for (const cb of cbs) cb(m as ToFriend);
  });
  return out;
}

// ---------- online list ----------
const fb = initializeApp({
  apiKey: 'AIzaSyDqgldIcbiEGPtlDoVVohbwuyKBiWZq3Qc',
  authDomain: 'apps-97595.firebaseapp.com',
  projectId: 'apps-97595',
  appId: '1:769532990756:web:db61ccd442333d635c8fb1',
}, GAME);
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

export interface OnlineGame { code: string; name: string; players: number }

export async function listOnline(): Promise<OnlineGame[]> {
  await user();
  const since = Timestamp.fromMillis(Date.now() - STALE_MS);
  const snap = await getDocs(query(collection(db, 'hosts'), where('updatedAt', '>', since), orderBy('updatedAt', 'desc'), limit(50)));
  return snap.docs.filter((d) => d.data().game === GAME).map((d) => {
    const x = d.data();
    return { code: String(x.world ?? ''), name: String(x.name ?? 'A game'), players: Number(x.players ?? 1) };
  }).filter((g) => g.code);
}

/** Lists this game online while it's open. Returns stop(). Problems here never stop the game itself. */
export function listMe(code: string, name: string, players: () => number) {
  let uid = '', stopped = false, last = '';
  const write = async (force = false) => {
    try {
      const u = await user();
      if (stopped) return;
      uid = u.uid;
      const n = players();
      if (!force && last === String(n)) return;
      last = String(n);
      await setDoc(doc(db, 'hosts', uid), {
        game: GAME, name: name.slice(0, 24), world: code, players: n,
        updatedAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + LIFETIME_MS),
      });
    } catch (err) { console.warn('Smashtropolis: could not list the game online', err); }
  };
  void write(true);
  const beat = window.setInterval(() => void write(true), 60_000);
  const quick = window.setInterval(() => void write(false), 4_000);
  return () => {
    stopped = true;
    clearInterval(beat); clearInterval(quick);
    if (uid) void deleteDoc(doc(db, 'hosts', uid)).catch(() => {});
  };
}
