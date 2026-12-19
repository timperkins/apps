// One save per map, kept in the browser. The version field lets later updates migrate old saves.
import { LOBBY_CLEANER_SPOTS, LOBBY_MACHINE, addMachine, createHotel, lotCleanerSpot, lotMachine, type Hotel, type MapId, type Staff } from '../sim/hotel';
import { RECEPTIONIST_SPOT, START_LOTS, lotKey, parseLot } from '../sim/layout';

export const saveKey = (map: MapId) => `my-hotel:save:${map}`;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function serialize(h: Hotel): string {
  return JSON.stringify(h);
}

export function deserialize(text: string | null, map: MapId): Hotel | null {
  if (!text) return null;
  try {
    const h = JSON.parse(text) as Hotel;
    if (!h || h.map !== map || !Array.isArray(h.lots) || !h.player) return null;
    if ((h.version as number) === 2) migrateFrom2(h);
    if ((h.version as number) === 3) migrateFrom3(h);
    if (h.version !== 4) return null;
    // Other players only last as long as the game they joined.
    delete (h as { player2?: unknown }).player2;
    h.others = [];
    return h;
  } catch {
    return null;
  }
}

export function hasSave(map: MapId, store: Store | null = storage()): boolean {
  try {
    return deserialize(store?.getItem(saveKey(map)) ?? null, map) !== null;
  } catch {
    return false;
  }
}

export function loadHotel(map: MapId, store: Store | null = storage()): Hotel {
  try {
    const h = deserialize(store?.getItem(saveKey(map)) ?? null, map);
    if (h) return h;
  } catch {
    // fall through to a new hotel
  }
  return createHotel(map);
}

export function saveHotel(h: Hotel, store: Store | null = storage()): void {
  try {
    store?.setItem(saveKey(h.map), serialize(h));
  } catch {
    // quota or privacy mode: keep playing without saving
  }
}

export function deleteSave(map: MapId, store: Store | null = storage()): void {
  try {
    store?.removeItem(saveKey(map));
  } catch {
    // ignore
  }
}

function storage(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Version 2 had one cleaner pad; version 3 has several, plus one per lot. */
function migrateFrom2(h: Hotel) {
  const spots = [...LOBBY_CLEANER_SPOTS];
  for (const k of h.lots) {
    const [i, j] = parseLot(k);
    if (i !== 0 || j !== 0) spots.push(lotCleanerSpot(i, j));
  }
  h.cleanerSpots = spots.map((p, n) => ({ id: n + 1, x: p.x, z: p.z, hired: false }));
  const old = h.staff as (Omit<Staff, 'id' | 'home'> & Partial<Staff>)[];
  h.staff = old.map((s) => {
    if (s.role === 'receptionist') return { ...s, id: 'clerk', home: { ...RECEPTIONIST_SPOT } } as Staff;
    h.cleanerSpots[0].hired = true;
    return { ...s, id: 'cleaner-1', home: { x: spots[0].x, z: spots[0].z - 1.5 } } as Staff;
  });
  (h as { version: number }).version = 3;
}

/** Version 4 added vending machines: one in the lobby and one on every lot bought since. */
function migrateFrom3(h: Hotel) {
  h.vending = [];
  addMachine(h, LOBBY_MACHINE);
  const start = new Set(START_LOTS.map(([i, j]) => lotKey(i, j)));
  for (const k of h.lots) {
    if (start.has(k)) continue;
    const [i, j] = parseLot(k);
    addMachine(h, lotMachine(i, j));
  }
  for (const g of h.guests) g.vendId ??= null;
  h.layoutVersion++;
  h.version = 4;
}
