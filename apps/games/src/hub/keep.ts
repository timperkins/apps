// Keeps a game you're in the middle of, so closing the page doesn't lose it. One per game, on this device only
// (`hub.` keys don't go to the cloud: a whole game in progress is big and changes all the time).
//
// It remembers plain data: numbers, words, lists, objects, Maps, Sets and typed arrays, also when two things point at
// the same object or at each other. Functions are left out.

import { perksTaken, setPerks } from './mods/state';

const key = (id: string) => `hub.run.${id}`;
/** Raise this when a change to this file makes old saves unreadable. */
const V = 1;

type Row = ['o', Record<string, unknown>] | ['a', unknown[]] | ['m', unknown[]] | ['s', unknown[]] | ['t', string, number[]];
const TYPED = { Uint8Array, Uint16Array, Int16Array, Int32Array, Float32Array } as const;

/** Every object becomes a row; inside a row, {"$": 3} means "row 3". */
function pack(root: unknown): Row[] {
  const rows: Row[] = [], seen = new Map<object, number>(), todo: [object, number][] = [];
  const ref = (v: unknown): unknown => {
    if (typeof v === 'number' && !Number.isFinite(v)) return { $n: String(v) };
    if (typeof v !== 'object' || v === null) return v;
    let i = seen.get(v);
    if (i === undefined) {
      i = rows.length;
      seen.set(v, i);
      rows.push(['a', []]);
      todo.push([v, i]);
    }
    return { $: i };
  };
  ref(root);
  for (let next = todo.pop(); next; next = todo.pop()) {
    const [v, i] = next;
    if (Array.isArray(v)) rows[i] = ['a', v.map(ref)];
    else if (v instanceof Map) rows[i] = ['m', [...v].flatMap(([k, x]) => [ref(k), ref(x)])];
    else if (v instanceof Set) rows[i] = ['s', [...v].map(ref)];
    else if (ArrayBuffer.isView(v)) rows[i] = ['t', v.constructor.name, Array.from(v as Uint8Array)];
    else {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) if (typeof x !== 'function' && x !== undefined) o[k] = ref(x);
      rows[i] = ['o', o];
    }
  }
  return rows;
}

function unpack(rows: Row[]): unknown {
  const made = rows.map((r) => (r[0] === 'o' ? {} : r[0] === 'a' ? [] : r[0] === 'm' ? new Map() : r[0] === 's' ? new Set() : TYPED[r[1] as keyof typeof TYPED].from(r[2])));
  const get = (v: unknown) => {
    if (typeof v !== 'object' || v === null) return v;
    const r = v as { $?: number; $n?: string };
    return r.$n !== undefined ? Number(r.$n) : made[r.$!];
  };
  rows.forEach((r, i) => {
    const m = made[i];
    if (r[0] === 'o') for (const [k, x] of Object.entries(r[1])) (m as Record<string, unknown>)[k] = get(x);
    else if (r[0] === 'a') for (const x of r[1]) (m as unknown[]).push(get(x));
    else if (r[0] === 's') for (const x of r[1]) (m as Set<unknown>).add(get(x));
    else if (r[0] === 'm') for (let k = 0; k < r[1].length; k += 2) (m as Map<unknown, unknown>).set(get(r[1][k]), get(r[1][k + 1]));
  });
  return made[0];
}

/** Remembers a game in progress (and the Advanced mode cards you took). `note` is a few words for the Continue button. */
export function keepRun(id: string, note: string, data: unknown) {
  try { localStorage.setItem(key(id), JSON.stringify({ v: V, note, perks: perksTaken(), rows: pack(data) })); } catch { /* storage is full or off */ }
}

function read(id: string) {
  try {
    const s = JSON.parse(localStorage.getItem(key(id)) || 'null') as { v: number; note: string; perks: Record<string, number>; rows: Row[] } | null;
    return s && s.v === V && Array.isArray(s.rows) ? s : null;
  } catch { return null; }
}

/** The few words about the kept game, or '' when there is none. */
export const keptNote = (id: string) => read(id)?.note ?? '';

/** The kept game, with its Advanced mode cards put back, or null. */
export function keptRun<T>(id: string): T | null {
  const s = read(id);
  if (!s) return null;
  try {
    const data = unpack(s.rows) as T;
    setPerks(s.perks);
    return data;
  } catch { dropRun(id); return null; }
}

export function dropRun(id: string) {
  try { localStorage.removeItem(key(id)); } catch { /* ignore */ }
}

/** Calls `save` every few seconds, when you leave the page and when it's told to stop. Give it back on the way out. */
export function autoKeep(save: () => void, seconds = 5): () => void {
  const timer = window.setInterval(save, seconds * 1000);
  const hidden = () => { if (document.hidden) save(); };
  window.addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', hidden);
  return () => {
    clearInterval(timer);
    window.removeEventListener('pagehide', save);
    document.removeEventListener('visibilitychange', hidden);
    save();
  };
}
