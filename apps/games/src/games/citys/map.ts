// Citys: the town of Mirage Springs and the insides of its buildings.
import { HOUSE_LEVELS } from './data';

export const W = 56;
export const H = 40;

export const G = { Sand: 0, Grass: 1, Road: 2, Water: 3, Dune: 4 } as const;
export type G = (typeof G)[keyof typeof G];

export interface Building {
  id: string; // 'home', 'seeds', 'carpenter' or a person's id
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  door: { x: number; y: number };
  wall: string;
  roof: string;
}

const B = (id: string, name: string, x: number, y: number, w: number, wall: string, roof: string): Building => ({
  id, name, x, y, w, h: 4, door: { x: x + Math.floor(w / 2), y: y + 3 }, wall, roof,
});

export const BUILDINGS: Building[] = [
  B('zuri', "Zuri's Studio", 5, 13, 5, '#f3c9a0', '#e07b39'),
  B('carpenter', 'Plank & Nail Carpentry', 13, 13, 6, '#d9b48a', '#8a5a32'),
  B('seeds', 'Sprout & Sell Seeds', 31, 13, 6, '#f6e3b0', '#5ea04a'),
  B('milo', 'Library', 38, 13, 6, '#e8d7c0', '#4a6fb5'),
  B('juniper', "Juniper's Greenhouse", 46, 13, 5, '#e6f0d0', '#4f9a52'),
  B('home', 'Your House', 8, 24, 5, '#f0d9b5', '#b5653a'),
  B('theo', "Theo's Workshop", 16, 24, 5, '#d8d0c8', '#8a5ac2'),
  B('rosa', 'Rosa Bakery', 32, 24, 6, '#fbe0d0', '#e86a8a'),
  B('barnaby', "Barnaby's Bottle House", 40, 24, 5, '#d6e4ef', '#2f4a6b'),
];

export const FOUNTAIN = { x: 27, y: 21 };
export const ENTRANCE = { x: 27.5, y: 38.3 };

export interface TownMap {
  ground: Uint8Array;
  solid: Uint8Array;
  palms: { x: number; y: number }[];
  bushes: { x: number; y: number }[];
  noTill: Uint8Array; // paths and plaza that can't be hoed
}

export function buildTown(): TownMap {
  const ground = new Uint8Array(W * H);
  const solid = new Uint8Array(W * H);
  const noTill = new Uint8Array(W * H);
  const set = (x: number, y: number, g: G) => { if (x >= 0 && y >= 0 && x < W && y < H) ground[y * W + x] = g; };
  const rect = (x0: number, y0: number, x1: number, y1: number, g: G) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, g); };

  // grass patches: oasis meadow, your field, and some lawns
  rect(28, 2, 47, 10, G.Grass);
  rect(3, 32, 22, 38, G.Grass);
  rect(2, 3, 12, 9, G.Grass);
  rect(44, 32, 53, 38, G.Grass);
  // oasis pond
  for (let y = 3; y <= 9; y++) for (let x = 31; x <= 44; x++) {
    const dx = (x - 37.5) / 6.5;
    const dy = (y - 6) / 3.2;
    if (dx * dx + dy * dy < 1) set(x, y, G.Water);
  }
  // roads
  rect(2, 19, 53, 20, G.Road);
  rect(5, 30, 50, 30, G.Road);
  rect(27, 10, 28, H - 1, G.Road);
  rect(24, 16, 31, 23, G.Road); // plaza
  for (const b of BUILDINGS) {
    for (let y = b.door.y + 1; y < (b.y < 20 ? 19 : 30); y++) set(b.door.x, y, G.Road);
  }
  // edges are dunes, with a gap at the south entrance
  for (let x = 0; x < W; x++) { set(x, 0, G.Dune); set(x, 1, G.Dune); if (x < 26 || x > 29) set(x, H - 1, G.Dune); }
  for (let y = 0; y < H; y++) { set(0, y, G.Dune); set(1, y, G.Dune); set(W - 1, y, G.Dune); set(W - 2, y, G.Dune); }

  for (let i = 0; i < W * H; i++) {
    if (ground[i] === G.Water || ground[i] === G.Dune) solid[i] = 1;
    if (ground[i] === G.Road) noTill[i] = 1;
  }
  for (const b of BUILDINGS) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
    solid[y * W + x] = 1;
    noTill[y * W + x] = 1;
  }
  for (const b of BUILDINGS) solid[b.door.y * W + b.door.x] = 0;
  // fountain
  for (const [x, y] of [[27, 21], [28, 21], [27, 22], [28, 22]]) solid[y * W + x] = 1;

  const palms = [
    [29, 3], [45, 4], [30, 9], [46, 8], [3, 4], [11, 8], [23, 17], [32, 17], [23, 23], [32, 23], [52, 10], [3, 15], [52, 27], [24, 36], [33, 36], [50, 36],
  ].map(([x, y]) => ({ x, y }));
  const bushes = [
    [5, 5], [8, 4], [9, 7], [4, 8], [36, 2], [40, 10], [43, 2], [47, 6], [21, 10], [17, 4], [24, 6], [51, 17], [3, 22], [14, 21], [44, 22], [50, 22],
    [24, 27], [30, 33], [36, 35], [46, 33], [48, 37], [52, 34], [3, 28], [14, 29], [22, 33], [38, 28],
  ].map(([x, y]) => ({ x, y }));
  for (const p of palms) { solid[p.y * W + p.x] = 1; noTill[p.y * W + p.x] = 1; }
  for (const p of bushes) { solid[p.y * W + p.x] = 1; noTill[p.y * W + p.x] = 1; }
  return { ground, solid, palms, bushes, noTill };
}

// ---------- insides ----------

export type FurnKind = 'bed' | 'table' | 'rug' | 'crib' | 'counter' | 'shelf' | 'plant' | 'stove' | 'easel' | 'barrel' | 'chest' | 'bench' | 'books' | 'ship' | 'gears' | 'oven' | 'lamp';
export interface Furn { kind: FurnKind; x: number; y: number; w: number; h: number; solid: boolean }
export interface Room {
  id: string;
  title: string;
  w: number;
  h: number;
  floor: string;
  wall: string;
  furn: Furn[];
  /** Where the keeper of a shop stands (shops only). */
  keeper?: { x: number; y: number; name: string; colors: [string, string, string]; hair: 'short' | 'long' | 'bun' | 'bald' | 'curly' | 'cap' };
}

const F = (kind: FurnKind, x: number, y: number, w = 1, h = 1, solid = true): Furn => ({ kind, x, y, w, h, solid });

export function roomFor(id: string, houseLevel: number, kids: number): Room {
  if (id === 'home') {
    const L = HOUSE_LEVELS[houseLevel];
    const w = L.w;
    const h = L.h;
    const furn: Furn[] = [F('rug', Math.floor(w / 2) - 1, Math.floor(h / 2), 3, 2, false), F('bed', w - 3, 1, 2, 2), F('table', 1, h - 3, 2, 1), F('lamp', w - 1, 1)];
    if (houseLevel >= 1) furn.push(F('shelf', 1, 1, 2, 1), F('plant', 0, h - 1));
    if (houseLevel >= 2) furn.push(F('stove', 3, 1, 1, 1), F('bench', w - 4, h - 2, 2, 1));
    if (houseLevel >= 3) furn.push(F('books', 5, 1, 2, 1), F('plant', w - 1, h - 1));
    const cribs = [[w - 2, 3], [w - 4, 3], [w - 2, h - 2]];
    for (let k = 0; k < Math.min(kids, cribs.length); k++) furn.push(F('crib', cribs[k][0], cribs[k][1], 1, 1));
    return { id, title: L.name, w, h, floor: '#c99a66', wall: '#f2e2c4', furn };
  }
  if (id === 'seeds') {
    return {
      id, title: 'Sprout & Sell Seeds', w: 10, h: 7, floor: '#d8c39a', wall: '#dcefd0',
      furn: [F('counter', 2, 2, 6, 1), F('shelf', 0, 0, 3, 1), F('shelf', 7, 0, 3, 1), F('barrel', 0, 4), F('barrel', 9, 4), F('plant', 0, 6), F('plant', 9, 6)],
      keeper: { x: 5, y: 1.4, name: 'Pip Marigold', colors: ['#5ea04a', '#f0c8a0', '#d07a2a'], hair: 'short' },
    };
  }
  if (id === 'carpenter') {
    return {
      id, title: 'Plank & Nail Carpentry', w: 10, h: 7, floor: '#b88a5c', wall: '#e8d5b8',
      furn: [F('counter', 2, 2, 6, 1), F('barrel', 0, 0), F('chest', 9, 0), F('table', 0, 4, 2, 1), F('gears', 8, 4, 2, 1)],
      keeper: { x: 5, y: 1.4, name: 'Bruno Plank', colors: ['#8a5a32', '#c98d62', '#3a2414'], hair: 'bald' },
    };
  }
  const deco: Record<string, Furn[]> = {
    rosa: [F('oven', 0, 0, 2, 1), F('counter', 3, 1, 3, 1), F('table', 1, 3, 2, 1), F('bed', 6, 3, 2, 2)],
    milo: [F('books', 0, 0, 3, 1), F('books', 5, 0, 3, 1), F('table', 3, 3, 2, 1), F('bed', 6, 3, 2, 2), F('lamp', 0, 3)],
    juniper: [F('plant', 0, 0), F('plant', 1, 0), F('plant', 2, 0), F('plant', 7, 0), F('plant', 0, 4), F('table', 3, 2, 2, 1), F('bed', 6, 3, 2, 2)],
    barnaby: [F('ship', 0, 0, 2, 1), F('ship', 3, 0, 2, 1), F('barrel', 7, 0), F('chest', 0, 3), F('bed', 6, 3, 2, 2)],
    zuri: [F('easel', 0, 0), F('easel', 2, 0), F('easel', 4, 0), F('rug', 2, 3, 3, 2, false), F('bed', 6, 3, 2, 2)],
    theo: [F('gears', 0, 0, 2, 1), F('gears', 4, 0, 2, 1), F('table', 0, 3, 2, 1), F('barrel', 7, 0), F('bed', 6, 3, 2, 2)],
  };
  const walls: Record<string, string> = { rosa: '#fde7ef', milo: '#dfe7f5', juniper: '#e3f3d6', barnaby: '#d6e4ef', zuri: '#fff0d8', theo: '#e9e0f2' };
  const b = BUILDINGS.find((x) => x.id === id);
  return { id, title: b?.name ?? id, w: 8, h: 6, floor: '#c4a07a', wall: walls[id] ?? '#eee', furn: deco[id] ?? [] };
}

/** Where people hang out during the day (in town). */
export const HANGOUTS: Record<string, { x: number; y: number }> = {
  rosa: { x: 35, y: 29 },
  milo: { x: 41, y: 18 },
  juniper: { x: 38, y: 11 },
  barnaby: { x: 30, y: 22 },
  zuri: { x: 26, y: 17 },
  theo: { x: 18, y: 29 },
};
