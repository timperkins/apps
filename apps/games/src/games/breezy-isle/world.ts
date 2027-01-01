// Breezy Isle: the island data and its rules. No DOM here.

export const N = 14; // the island grid is N x N tiles, with sea all around

export type Ground = 'water' | 'sand' | 'grass' | 'path';
export type ObjKind =
  | 'tree' | 'pine' | 'palm' | 'flowers' | 'bush' | 'rock'
  | 'house' | 'windmill' | 'lighthouse' | 'campfire' | 'boat';

export interface Obj { k: ObjKind; v: number } // v: a variant (house colors, flower colors…)
export interface Tile { g: Ground; o: Obj | null }
export type Island = Tile[]; // N*N, row by row

export type ToolId = Ground | ObjKind | 'erase';

export interface ToolDef { id: ToolId; name: string; group: 'ground' | 'nature' | 'build' | 'erase' }

export const TOOLS: ToolDef[] = [
  { id: 'grass', name: 'Grass', group: 'ground' },
  { id: 'sand', name: 'Sand', group: 'ground' },
  { id: 'path', name: 'Path', group: 'ground' },
  { id: 'water', name: 'Water', group: 'ground' },
  { id: 'tree', name: 'Tree', group: 'nature' },
  { id: 'pine', name: 'Pine', group: 'nature' },
  { id: 'palm', name: 'Palm', group: 'nature' },
  { id: 'flowers', name: 'Flowers', group: 'nature' },
  { id: 'bush', name: 'Bush', group: 'nature' },
  { id: 'rock', name: 'Rock', group: 'nature' },
  { id: 'house', name: 'House', group: 'build' },
  { id: 'windmill', name: 'Windmill', group: 'build' },
  { id: 'lighthouse', name: 'Lighthouse', group: 'build' },
  { id: 'campfire', name: 'Campfire', group: 'build' },
  { id: 'boat', name: 'Boat', group: 'build' },
  { id: 'erase', name: 'Clear', group: 'erase' },
];

const GROUNDS: Ground[] = ['water', 'sand', 'grass', 'path'];
export const isGround = (t: ToolId): t is Ground => (GROUNDS as string[]).includes(t);

/** Things islanders can walk over. */
export const walkable = (t: Tile) => t.g !== 'water' && (!t.o || t.o.k === 'flowers');

export const idx = (x: number, y: number) => y * N + x;
export const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < N && y < N;

/** Puts a tool on a tile. Returns true if anything changed. */
export function apply(isle: Island, x: number, y: number, tool: ToolId, rnd: () => number = Math.random): boolean {
  const t = isle[idx(x, y)];
  if (tool === 'erase') {
    if (t.o) { t.o = null; return true; }
    if (t.g === 'path') { t.g = 'grass'; return true; }
    return false;
  }
  if (isGround(tool)) {
    if (t.g === tool) return false;
    t.g = tool;
    // Boats only float; everything else needs land.
    if (t.o && (tool === 'water') !== (t.o.k === 'boat')) t.o = null;
    if (t.o && tool === 'path' && t.o.k !== 'flowers') t.o = null;
    return true;
  }
  if (tool === 'boat') {
    if (t.g !== 'water' || t.o?.k === 'boat') return false;
    t.o = { k: 'boat', v: Math.floor(rnd() * 4) };
    return true;
  }
  if (t.o?.k === tool) return false;
  if (t.g === 'water') t.g = tool === 'palm' ? 'sand' : 'grass'; // building in the sea makes a bit of land first
  if (t.g === 'path') t.g = 'grass';
  t.o = { k: tool, v: Math.floor(rnd() * 4) };
  return true;
}

export function emptyIsland(): Island {
  return Array.from({ length: N * N }, () => ({ g: 'water' as Ground, o: null }));
}

/** The little island you start with. */
export function startIsland(): Island {
  const isle = emptyIsland();
  const c = (N - 1) / 2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - c, (y - c) * 1.1);
    if (d < 2.4) isle[idx(x, y)].g = 'grass';
    else if (d < 3.5) isle[idx(x, y)].g = 'sand';
  }
  isle[idx(6, 6)].o = { k: 'house', v: 0 };
  isle[idx(5, 7)].o = { k: 'tree', v: 0 };
  isle[idx(7, 5)].o = { k: 'tree', v: 1 };
  isle[idx(7, 7)].o = { k: 'flowers', v: 0 };
  isle[idx(9, 8)].o = { k: 'palm', v: 0 };
  return isle;
}

/** A random, already-decorated island for the Surprise button. */
export function surpriseIsland(rnd: () => number = Math.random): Island {
  const isle = emptyIsland();
  const c = (N - 1) / 2;
  const bumps = Array.from({ length: 5 }, () => ({ x: 2 + rnd() * (N - 4), y: 2 + rnd() * (N - 4), r: 1.5 + rnd() * 2.5 }));
  const base = 3.6 + rnd() * 1.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = base - Math.hypot(x - c, y - c);
    for (const b of bumps) v = Math.max(v, b.r - Math.hypot(x - b.x, y - b.y));
    v += (rnd() - 0.5) * 0.5;
    if (x === 0 || y === 0 || x === N - 1 || y === N - 1) v = Math.min(v, -0.1);
    if (v > 1) isle[idx(x, y)].g = 'grass';
    else if (v > 0) isle[idx(x, y)].g = 'sand';
  }
  const cells = (g: Ground) => isle.map((t, i) => (t.g === g && !t.o ? i : -1)).filter((i) => i >= 0);
  const pick = (list: number[]) => list.splice(Math.floor(rnd() * list.length), 1)[0];

  // A path snaking through the middle.
  let px = Math.round(c), py = Math.round(c);
  for (let i = 0; i < 9; i++) {
    if (inside(px, py) && isle[idx(px, py)].g === 'grass') isle[idx(px, py)].g = 'path';
    if (rnd() < 0.5) px += rnd() < 0.5 ? 1 : -1; else py += rnd() < 0.5 ? 1 : -1;
  }
  const grass = cells('grass');
  const put = (k: ObjKind, n: number, list: number[]) => {
    for (let i = 0; i < n && list.length; i++) isle[pick(list)].o = { k, v: Math.floor(rnd() * 4) };
  };
  put('house', 3 + Math.floor(rnd() * 3), grass);
  put('tree', 4 + Math.floor(rnd() * 4), grass);
  put('pine', 2 + Math.floor(rnd() * 3), grass);
  put('flowers', 5 + Math.floor(rnd() * 4), grass);
  put('bush', 2, grass);
  put(rnd() < 0.5 ? 'windmill' : 'campfire', 1, grass);
  const sand = cells('sand');
  put('lighthouse', 1, sand);
  put('palm', 3 + Math.floor(rnd() * 3), sand);
  put('rock', 2, sand);
  // A boat next to the shore.
  const shore = isle.map((t, i) => i).filter((i) => {
    const x = i % N, y = Math.floor(i / N);
    return isle[i].g === 'water' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inside(x + dx, y + dy) && isle[idx(x + dx, y + dy)].g !== 'water');
  });
  put('boat', 1 + Math.floor(rnd() * 2), shore);
  return isle;
}

export function count(isle: Island) {
  const c: Record<string, number> = {};
  for (const t of isle) {
    c[t.g] = (c[t.g] ?? 0) + 1;
    if (t.o) c[t.o.k] = (c[t.o.k] ?? 0) + 1;
  }
  return (k: string) => c[k] ?? 0;
}

export interface Wish { id: string; text: string; done: (n: (k: string) => number, night: boolean) => boolean }

/** Gentle goals. Nothing bad happens if you skip them. */
export const WISHES: Wish[] = [
  { id: 'trees', text: 'Plant 5 trees', done: (n) => n('tree') + n('pine') + n('palm') >= 5 },
  { id: 'houses', text: 'Build 3 houses', done: (n) => n('house') >= 3 },
  { id: 'path', text: 'Lay 6 path tiles', done: (n) => n('path') >= 6 },
  { id: 'flowers', text: 'Plant 8 flower patches', done: (n) => n('flowers') >= 8 },
  { id: 'boat', text: 'Put a boat on the sea', done: (n) => n('boat') >= 1 },
  { id: 'windmill', text: 'Build a windmill', done: (n) => n('windmill') >= 1 },
  { id: 'lighthouse', text: 'Build a lighthouse', done: (n) => n('lighthouse') >= 1 },
  { id: 'campfire', text: 'Light a campfire at night', done: (n, night) => night && n('campfire') >= 1 },
  { id: 'town', text: 'Have 6 islanders (6 houses)', done: (n) => n('house') >= 6 },
  { id: 'big', text: 'Grow the island to 100 land tiles', done: (n) => n('grass') + n('sand') + n('path') >= 100 },
];

/** After the first wishes, islanders keep coming up with new ones: a few more of something than you have now. */
export interface MoreWish { k: string; need: number; text: string }
const MORE: [k: string, add: number, text: (n: number) => string][] = [
  ['tree', 3, (n) => `Have ${n} round trees`],
  ['pine', 3, (n) => `Have ${n} pine trees`],
  ['palm', 2, (n) => `Have ${n} palm trees`],
  ['flowers', 4, (n) => `Have ${n} flower patches`],
  ['bush', 3, (n) => `Have ${n} bushes`],
  ['rock', 3, (n) => `Have ${n} rocks`],
  ['house', 2, (n) => `Have ${n} houses`],
  ['windmill', 1, (n) => `Have ${n} windmill${n === 1 ? '' : 's'}`],
  ['campfire', 1, (n) => `Have ${n} campfire${n === 1 ? '' : 's'}`],
  ['boat', 1, (n) => `Have ${n} boat${n === 1 ? '' : 's'} on the sea`],
  ['path', 5, (n) => `Have ${n} path tiles`],
  ['sand', 6, (n) => `Have ${n} beach tiles`],
];
export function moreWish(n: (k: string) => number, last = ''): MoreWish {
  // nothing you already have a lot of, so the island never has to be full of one thing
  const ok = MORE.filter(([k]) => k !== last && n(k) < 20);
  const from = ok.length ? ok : MORE;
  const [k, add, text] = from[Math.floor(Math.random() * from.length)];
  const need = n(k) + add;
  return { k, need, text: text(need) };
}
