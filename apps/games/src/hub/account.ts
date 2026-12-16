// Profiles for the games hub: a username and password (no email), O-Bucks, profile items, stats and
// cloud saves. Games use the small API at the bottom (recordStat, recordBest, getCoins, spendCoins).
//
// Behind the scenes a profile is a Firebase Auth email/password account with a made-up address
// (<username>@players.games.trom.dev), so Firebase stores the password hashed and rate-limits guessing.
// The password is prefixed before it goes to Firebase so kid-sized passwords like "67" still work.
//
// Tim's page: a new profile's password is a number from 1 to 100,000,000, and no two profiles can have
// the same one ("already taken"). Taken passwords are marked in passwords/{sha256}, which holds nothing
// else and can't be listed, so "taken" never says whose it is: you'd still need their username.
import {
  createUserWithEmailAndPassword, deleteUser, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User,
} from 'firebase/auth';
import {
  doc, FieldPath, getDoc, increment, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc, type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { DEFAULT_EQUIP, FREE_ITEMS, itemById, type Item } from './items';
import * as sync from './sync';
import { hubName } from './name';
import type { GameResult } from '../stats';

export interface Profile {
  username: string;
  coins: number;
  items: string[];
  avatar: string;
  color: string;
  badge: string;
  /** stats[gameId][label] = number, e.g. stats['tic-tac-toe']['Wins'] = 12 */
  stats: Record<string, Record<string, number>>;
}

export type Mode = 'loading' | 'out' | 'guest' | 'in';

const GUEST_KEY = 'hub.guest';
const EMAIL_DOMAIN = 'players.games.trom.dev';
const OWEN_CODE = '1423513';
const MAX_GIFT = 1000;

let mode: Mode = 'loading';
let user: User | null = null;
let profile: Profile | null = null;
let stopProfile: Unsubscribe | null = null;
/** True while createProfile or logIn is signing in, so the auth listener leaves it to them. */
let manual = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((f) => f());

export function onChange(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}
export const getMode = () => mode;
export const getProfile = () => profile;

export function cleanUsername(raw: string) {
  return raw.trim();
}
export function usernameProblem(name: string): string | null {
  if (name.length < 3) return 'Usernames need at least 3 letters.';
  if (name.length > 16) return 'Usernames can be up to 16 letters.';
  if (!/^[A-Za-z0-9_]+$/.test(name)) return 'Use only letters, numbers and _ in a username.';
  return null;
}
export const MAX_PASSWORD = 100_000_000;

/** New passwords are a whole number from 1 to 100,000,000 (Tim's page). */
export function passwordProblem(password: string): string | null {
  const p = password.trim();
  if (!/^[0-9]+$/.test(p)) return 'Your password has to be a number (only 0-9), from 1 to 100,000,000.';
  if (p.startsWith('0')) return "Your password can't start with 0.";
  const n = Number(p);
  if (n < 1 || n > MAX_PASSWORD) return 'Pick a number from 1 to 100,000,000.';
  return null;
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const takenRef = async (password: string) => doc(db, 'passwords', await sha256(`owen-games-password|${password}`));

/** True if another profile already has this password. */
export async function passwordTaken(password: string) {
  return (await getDoc(await takenRef(password))).exists();
}

/** Marks a password as taken by the signed-in profile. Fails if someone already has it. */
async function claimPassword(password: string) {
  await setDoc(await takenRef(password), { at: serverTimestamp() });
}
const TAKEN = 'That password is already taken. Pick a different number.';
const emailFor = (name: string) => `${name.toLowerCase()}@${EMAIL_DOMAIN}`;
const secretFor = (password: string) => `owen-games|${password}`;

function friendlyError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/email-already-in-use') return 'Someone already has that username. Try another one.';
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found' || code === 'auth/invalid-email')
    return "That username and password don't match.";
  if (code === 'auth/too-many-requests') return 'Too many tries. Wait a minute and try again.';
  if (code === 'auth/network-request-failed') return "Can't reach the internet right now.";
  if (code === 'auth/operation-not-allowed') return "Profiles aren't switched on yet. Ask a grown-up, or play as guest for now.";
  return 'Something went wrong. Try again.';
}

function normalize(raw: Partial<Profile> | undefined, fallbackName: string): Profile {
  return {
    username: raw?.username ?? fallbackName,
    coins: typeof raw?.coins === 'number' ? raw.coins : 0,
    items: Array.isArray(raw?.items) ? raw.items : [...FREE_ITEMS],
    avatar: raw?.avatar ?? DEFAULT_EQUIP.avatar,
    color: raw?.color ?? DEFAULT_EQUIP.color,
    badge: raw?.badge ?? DEFAULT_EQUIP.badge,
    stats: raw?.stats ?? {},
  };
}

const profileRef = (uid: string) => doc(db, 'profiles', uid);

async function becomeSignedIn(u: User, fresh: boolean) {
  user = u;
  const ref = profileRef(u.uid);
  const snap = await getDoc(ref);
  const fallback = (u.email ?? '').split('@')[0];
  if (!snap.exists()) {
    await setDoc(ref, { ...normalize(undefined, fallback), createdAt: serverTimestamp() });
  }
  profile = normalize(snap.data() as Partial<Profile> | undefined, fallback);
  stopProfile?.();
  stopProfile = onSnapshot(ref, (s) => {
    if (!s.exists()) return;
    profile = normalize(s.data() as Partial<Profile>, fallback);
    emit();
  });
  try {
    await sync.attach(u.uid, fresh);
  } catch (err) {
    console.warn('[hub] loading cloud saves failed', err);
  }
  sessionStorage.removeItem(GUEST_KEY);
  mode = 'in';
  emit();
}

let readyResolve: () => void;
/** Resolves once we know who's playing (and their cloud saves are on this device). */
export const ready = new Promise<void>((r) => (readyResolve = r));

export function start() {
  let first = true;
  onAuthStateChanged(auth, async (u) => {
    if (manual) return; // createProfile / logIn finish the job themselves
    if (u && u.uid !== user?.uid) {
      try {
        await becomeSignedIn(u, false);
      } catch (err) {
        console.warn('[hub] loading profile failed', err);
        mode = 'out';
        emit();
      }
    } else if (!u) {
      user = null;
      profile = null;
      stopProfile?.();
      stopProfile = null;
      mode = sessionStorage.getItem(GUEST_KEY) ? 'guest' : 'out';
      emit();
    }
    if (first) {
      first = false;
      readyResolve();
    }
  });

  // Wins, losses and draws from games that use src/stats.ts go on the profile too.
  window.addEventListener('games:result', (e) => {
    const r = (e as CustomEvent<GameResult>).detail;
    if (!r?.game) return;
    const label = r.outcome === 'win' ? 'Wins' : r.outcome === 'loss' ? 'Losses' : 'Draws';
    recordStat(r.game, label);
    if (r.mode) recordStat(r.game, `${label} (${r.mode.replace(/-/g, ' ')})`);
  });

  // Keep cloud saves up to date while playing.
  const pushNow = () => {
    if (user && mode === 'in') void sync.push(user.uid);
  };
  setInterval(pushNow, 30_000);
  window.addEventListener('hashchange', pushNow);
  window.addEventListener('pagehide', pushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pushNow();
  });
}

export async function createProfile(rawName: string, password: string): Promise<string | null> {
  const name = cleanUsername(rawName);
  const bad = usernameProblem(name);
  if (bad) return bad;
  password = password.trim();
  const badPw = passwordProblem(password);
  if (badPw) return badPw;
  manual = true;
  try {
    if (await passwordTaken(password)) return TAKEN;
    const cred = await createUserWithEmailAndPassword(auth, emailFor(name), secretFor(password));
    try {
      await claimPassword(password);
    } catch (err) {
      // Someone took the same number a moment ago: undo the new profile.
      await deleteUser(cred.user).catch(() => signOut(auth));
      return (err as { code?: string })?.code === 'permission-denied' ? TAKEN : friendlyError(err);
    }
    await setDoc(profileRef(cred.user.uid), { ...normalize(undefined, name), username: name, createdAt: serverTimestamp() });
    await becomeSignedIn(cred.user, true);
    return null;
  } catch (err) {
    return friendlyError(err);
  } finally {
    manual = false;
  }
}

export async function logIn(rawName: string, password: string): Promise<string | null> {
  const name = cleanUsername(rawName);
  if (!name || !password) return 'Type your username and password.';
  manual = true;
  try {
    const cred = await signInWithEmailAndPassword(auth, emailFor(name), secretFor(password));
    // Profiles made before passwords had to be different: mark a number password as taken if nobody has it yet.
    if (!passwordProblem(password)) void passwordTaken(password).then((t) => (t ? undefined : claimPassword(password))).catch(() => {});
    await becomeSignedIn(cred.user, false);
    return null;
  } catch (err) {
    return friendlyError(err);
  } finally {
    manual = false;
  }
}

export function playAsGuest() {
  sync.startGuest();
  sessionStorage.setItem(GUEST_KEY, '1');
  mode = 'guest';
  emit();
}

export async function logOut() {
  if (user) await sync.detach(user.uid);
  sessionStorage.removeItem(GUEST_KEY);
  await signOut(auth);
  user = null;
  profile = null;
  mode = 'out';
  emit();
}

/** Back to the first page (create profile / log in / guest) from guest play. */
export function leaveGuest() {
  sessionStorage.removeItem(GUEST_KEY);
  mode = 'out';
  emit();
}

// ---------- O-Bucks and profile items ----------

/** Owen's gift: with the right code, adds O-Bucks to the signed-in profile. */
export async function redeemCode(code: string, amount: number): Promise<string | null> {
  if (!user) return 'Make a profile or log in first, so your O-Bucks are kept.';
  if (code.trim() !== OWEN_CODE) return "That's not the right code.";
  const n = Math.floor(amount);
  if (!(n >= 1)) return 'Pick how many O-Bucks to give.';
  if (n > MAX_GIFT) return `You can give up to ${MAX_GIFT} at a time.`;
  await updateDoc(profileRef(user.uid), { coins: increment(n) });
  return null;
}

/** Buys a profile item if the profile has enough O-Bucks. */
export async function buyItem(item: Item): Promise<string | null> {
  if (!user) return 'Make a profile or log in first.';
  const ref = profileRef(user.uid);
  try {
    await runTransaction(db, async (tx) => {
      const p = normalize((await tx.get(ref)).data() as Partial<Profile>, '');
      if (p.items.includes(item.id)) return;
      if (p.coins < item.price) throw new Error('poor');
      tx.update(ref, { coins: p.coins - item.price, items: [...p.items, item.id] });
    });
    return null;
  } catch (err) {
    return (err as Error).message === 'poor' ? 'Not enough O-Bucks yet.' : 'Something went wrong. Try again.';
  }
}

export async function equip(item: Item) {
  if (!user) return;
  await updateDoc(profileRef(user.uid), { [item.kind]: item.id });
}

export function look(p: Profile) {
  return {
    avatar: itemById(p.avatar)?.look ?? '🙂',
    color: itemById(p.color)?.look ?? '#fbeedd',
    badge: itemById(p.badge)?.look ?? '',
  };
}

// ---------- API for games ----------

/**
 * Adds to a number on the player's profile, shown on their profile page under the game's name.
 * Use a short, friendly label: recordStat('tic-tac-toe', 'Wins'). Does nothing for guests.
 */
export function recordStat(gameId: string, label: string, by = 1) {
  // Party Race scores (src/party/core.ts) listen for this, guests included
  window.dispatchEvent(new CustomEvent('games:stat', { detail: { gameId, label, by } }));
  if (!user || !by) return;
  void updateDoc(profileRef(user.uid), new FieldPath('stats', gameId, label), increment(by)).catch((err) =>
    console.warn('[hub] recordStat failed', err),
  );
}

/** Keeps the highest value seen, e.g. recordBest('archenimys', 'Highest stage', 23). Does nothing for guests. */
export function recordBest(gameId: string, label: string, value: number) {
  window.dispatchEvent(new CustomEvent('games:stat', { detail: { gameId, label, value } }));
  if (!user) return;
  if ((profile?.stats[gameId]?.[label] ?? -Infinity) >= value) return;
  const ref = profileRef(user.uid);
  void runTransaction(db, async (tx) => {
    const p = normalize((await tx.get(ref)).data() as Partial<Profile>, '');
    if ((p.stats[gameId]?.[label] ?? -Infinity) < value) tx.update(ref, new FieldPath('stats', gameId, label), value);
  }).catch((err) => console.warn('[hub] recordBest failed', err));
}

/** The player's stats for one game ({} for guests). */
export function getStats(gameId: string): Record<string, number> {
  return { ...(profile?.stats[gameId] ?? {}) };
}

/** O-Bucks the player has (0 for guests). */
export function getCoins() {
  return profile?.coins ?? 0;
}

/** Takes O-Bucks from the player for something in a game. Resolves true if it worked. */
export async function spendCoins(n: number): Promise<boolean> {
  if (!user || !(n > 0)) return false;
  const ref = profileRef(user.uid);
  try {
    return await runTransaction(db, async (tx) => {
      const p = normalize((await tx.get(ref)).data() as Partial<Profile>, '');
      if (p.coins < n) return false;
      tx.update(ref, { coins: p.coins - n });
      return true;
    });
  } catch {
    return false;
  }
}

/** Who's playing, for a game that wants to show it: the name box on the game picker, else the profile's
 * username, else null (a guest who hasn't typed a name). */
export function playerName() {
  return hubName() || profile?.username || null;
}

/** The Esc menu's Save button: games write their own saves to this device; a profile also uploads them now. */
export async function saveNow(): Promise<'cloud' | 'device' | 'guest'> {
  if (user && mode === 'in') {
    await sync.push(user.uid);
    return 'cloud';
  }
  return mode === 'guest' ? 'guest' : 'device';
}
