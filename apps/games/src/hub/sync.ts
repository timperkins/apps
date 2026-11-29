// Cloud saves: every game already saves to localStorage, so a signed-in profile simply mirrors this
// device's localStorage (minus the hub's own keys) into Firestore under profiles/{uid}/saves, and copies
// it back on another device. Big saves are split into chunks so no document gets near the 1 MiB limit.
//
// Who the game saves on this device belong to is kept in `hub.owner`:
//   missing  → saves from before accounts existed (kept, and adopted by the first profile)
//   'guest'  → guest play (wiped when someone logs in, or when a new guest session starts)
//   ''       → empty (after a log out)
//   <uid>    → that profile's saves
import { collection, doc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

const OWNER_KEY = 'hub.owner';
const SYNC_KEY = 'hub.sync';
const CHUNK = 200_000;

type SyncRecord = Record<string, { at: number; h: string; n: number }>;

export function isGameKey(k: string) {
  return !k.startsWith('hub.') && !k.startsWith('firebase') && !k.startsWith('__');
}

function gameKeys(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && isGameKey(k)) out.push(k);
  }
  return out;
}

function clearGameKeys() {
  for (const k of gameKeys()) localStorage.removeItem(k);
}

/** A quick fingerprint of a save, to spot which ones changed since the last upload. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36) + ':' + s.length;
}

const docId = (key: string, i: number) => `${encodeURIComponent(key).replace(/\./g, '%2E')}~${i}`;

function readRecord(): SyncRecord {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') as SyncRecord;
  } catch {
    return {};
  }
}
function writeRecord(r: SyncRecord) {
  localStorage.setItem(SYNC_KEY, JSON.stringify(r));
}

export const localOwner = () => localStorage.getItem(OWNER_KEY);

interface CloudSave { value: string; at: number; n: number }

async function pull(uid: string): Promise<Map<string, CloudSave>> {
  const snap = await getDocs(collection(db, 'profiles', uid, 'saves'));
  const parts = new Map<string, { at: number; n: number; v: string[] }>();
  snap.forEach((d) => {
    const x = d.data() as { k: string; i: number; n: number; v: string; at: number };
    let p = parts.get(x.k);
    if (!p || x.at > p.at) parts.set(x.k, (p = { at: x.at, n: x.n, v: [] }));
    if (x.at === p.at) p.v[x.i] = x.v;
  });
  const out = new Map<string, CloudSave>();
  for (const [k, p] of parts) {
    let whole = true;
    for (let i = 0; i < p.n; i++) if (typeof p.v[i] !== 'string') whole = false;
    if (whole) out.set(k, { value: p.v.join(''), at: p.at, n: p.n });
  }
  return out;
}

/**
 * Called once a profile is signed in on this device. Brings the device's saves in line with the cloud.
 * `fresh` is true right after creating a profile: whatever is on the device becomes the new profile's.
 */
export async function attach(uid: string, fresh: boolean) {
  const owner = localOwner();
  const cloud = await pull(uid);
  let rec: SyncRecord = owner === uid ? readRecord() : {};

  if (owner === uid) {
    // Ours already: take anything another device saved since we last synced.
    for (const [k, c] of cloud) {
      if (!rec[k] || c.at > rec[k].at) {
        localStorage.setItem(k, c.value);
        rec[k] = { at: c.at, h: hash(c.value), n: c.n };
      }
    }
  } else if (fresh || owner === null) {
    // A brand new profile adopts the device's saves; old pre-account saves are kept where the cloud has none.
    for (const [k, c] of cloud) {
      localStorage.setItem(k, c.value);
      rec[k] = { at: c.at, h: hash(c.value), n: c.n };
    }
  } else {
    // Someone else's (or guest) saves are on this device: swap them for this profile's.
    clearGameKeys();
    rec = {};
    for (const [k, c] of cloud) {
      localStorage.setItem(k, c.value);
      rec[k] = { at: c.at, h: hash(c.value), n: c.n };
    }
  }
  localStorage.setItem(OWNER_KEY, uid);
  writeRecord(rec);
  await push(uid);
}

let pushing: Promise<void> | null = null;

/** Uploads every save that changed (or was deleted) since the last upload. Safe to call often. */
export function push(uid: string): Promise<void> {
  if (localOwner() !== uid) return Promise.resolve();
  if (pushing) return pushing;
  pushing = (async () => {
    const rec = readRecord();
    const keys = new Set(gameKeys());
    const now = Date.now();
    try {
      for (const k of keys) {
        const v = localStorage.getItem(k) ?? '';
        const h = hash(v);
        if (rec[k]?.h === h) continue;
        const n = Math.max(1, Math.ceil(v.length / CHUNK));
        const batch = writeBatch(db);
        for (let i = 0; i < n; i++) {
          batch.set(doc(db, 'profiles', uid, 'saves', docId(k, i)), { k, i, n, at: now, v: v.slice(i * CHUNK, (i + 1) * CHUNK) });
        }
        for (let i = n; i < (rec[k]?.n ?? 0); i++) batch.delete(doc(db, 'profiles', uid, 'saves', docId(k, i)));
        await batch.commit();
        rec[k] = { at: now, h, n };
        writeRecord(rec);
      }
      for (const k of Object.keys(rec)) {
        if (keys.has(k)) continue;
        const batch = writeBatch(db);
        for (let i = 0; i < rec[k].n; i++) batch.delete(doc(db, 'profiles', uid, 'saves', docId(k, i)));
        await batch.commit();
        delete rec[k];
        writeRecord(rec);
      }
    } catch (err) {
      console.warn('[hub] cloud save failed, will retry', err);
    }
  })().finally(() => {
    pushing = null;
  });
  return pushing;
}

/** Log out: upload the last changes, then leave the device empty for the next player. */
export async function detach(uid: string) {
  await push(uid);
  clearGameKeys();
  localStorage.removeItem(SYNC_KEY);
  localStorage.setItem(OWNER_KEY, '');
}

/** Guest play starts fresh, except for saves from before accounts existed, which are left alone. */
export function startGuest() {
  const owner = localOwner();
  if (owner === null) return;
  clearGameKeys();
  localStorage.removeItem(SYNC_KEY);
  localStorage.setItem(OWNER_KEY, 'guest');
}
