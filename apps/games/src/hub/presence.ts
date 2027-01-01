// Tim's handwritten page: "when choosing a game enter the code 32123 in a place to see how many devices
// are playing/looking at games (guests and logged in people)".
// Every open games.trom.dev tab keeps presence/{deviceId} fresh (every 45 seconds while the tab is
// showing). A device counts as here if it checked in within the last 2 minutes. Typing 32123 in the
// game picker's search box shows the count. The documents only hold a random device id, whether a
// profile is logged in, and which game is open; Firestore's TTL removes them a day after the last check-in.
import { collection, doc, getDocs, query, serverTimestamp, setDoc, Timestamp, where } from 'firebase/firestore';
import { db } from './firebase';
import { playerName } from './account';

export const SECRET_CODE = '32123';
const BEAT_MS = 45_000;
const FRESH_MS = 120_000;
const DEVICE_KEY = 'hub.deviceId';

let deviceId = '';
export function myDevice(): string {
  if (deviceId) return deviceId;
  try { deviceId = localStorage.getItem(DEVICE_KEY) || ''; } catch { /* private mode */ }
  if (!/^[a-z0-9]{16,32}$/.test(deviceId)) {
    deviceId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
    try { localStorage.setItem(DEVICE_KEY, deviceId); } catch { /* private mode */ }
  }
  return deviceId;
}

let loggedIn = false;
let game = '';
/** The Party this device is in ('' when none), so Join on the 32123 list can go straight into it. */
let party = '';
let lastBeat = 0;

async function beat() {
  if (document.visibilityState === 'hidden') return;
  lastBeat = Date.now();
  try {
    await setDoc(doc(db, 'presence', myDevice()), {
      at: serverTimestamp(),
      loggedIn,
      game,
      // the 32123 list shows who's who, so a message can go to the right person
      name: (playerName() ?? '').slice(0, 16),
      party,
      expiresAt: Timestamp.fromMillis(Date.now() + 24 * 3600_000),
    });
  } catch (err) {
    console.warn('[hub] presence check-in failed', err);
  }
}

/** Starts the check-ins (main.ts calls this once). */
export function startPresence() {
  void beat();
  setInterval(() => void beat(), BEAT_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - lastBeat > BEAT_MS / 2) void beat();
  });
}

/** Keeps what the check-ins say up to date: whether a profile is logged in and which game is open. */
export function setPresence(next: { loggedIn?: boolean; game?: string; party?: string }) {
  const changed = (next.loggedIn !== undefined && next.loggedIn !== loggedIn) || (next.game !== undefined && next.game !== game)
    || (next.party !== undefined && next.party !== party);
  if (next.party !== undefined) party = next.party.slice(0, 40);
  if (next.loggedIn !== undefined) loggedIn = next.loggedIn;
  if (next.game !== undefined) game = next.game.slice(0, 40);
  if (changed && lastBeat) void beat();
}

export interface Online {
  total: number;
  loggedIn: number;
  guests: number;
  /** Devices in each game (game id -> count); devices on the game picker aren't in here. */
  games: Map<string, number>;
  picking: number;
  /** Every device that's on (newest check-in first), so the 32123 list can send one a message. */
  devices: Device[];
}

export interface Device {
  id: string;
  name: string;
  game: string;
  loggedIn: boolean;
  me: boolean;
  /** Their Party code, '' when they aren't in one. */
  party: string;
}

/** Counts the devices that checked in within the last 2 minutes. */
export async function countOnline(): Promise<Online> {
  const since = Timestamp.fromMillis(Date.now() - FRESH_MS);
  const snap = await getDocs(query(collection(db, 'presence'), where('at', '>=', since)));
  const out: Online = { total: 0, loggedIn: 0, guests: 0, games: new Map(), picking: 0, devices: [] };
  const at = new Map<string, number>();
  snap.forEach((d) => {
    const v = d.data();
    out.total++;
    if (v.loggedIn === true) out.loggedIn++;
    else out.guests++;
    const g = typeof v.game === 'string' ? v.game : '';
    if (g && g !== 'me') out.games.set(g, (out.games.get(g) ?? 0) + 1);
    else out.picking++;
    out.devices.push({ id: d.id, name: typeof v.name === 'string' ? v.name : '', game: g === 'me' ? '' : g, loggedIn: v.loggedIn === true, me: d.id === myDevice(), party: typeof v.party === 'string' ? v.party : '' });
    at.set(d.id, (v.at as Timestamp | null)?.toMillis?.() ?? 0);
  });
  out.devices.sort((a, b) => Number(b.me) - Number(a.me) || (at.get(b.id) ?? 0) - (at.get(a.id) ?? 0));
  // this device always counts, even if its first check-in hasn't landed yet
  if (out.total === 0) { out.total = 1; out[loggedIn ? 'loggedIn' : 'guests'] = 1; if (game) out.games.set(game, 1); else out.picking = 1; }
  return out;
}
