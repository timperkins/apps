// Tile maps for the city and the bank interior.
export const T = {
  Grass: 0,
  Road: 1,
  Sidewalk: 2,
  Water: 3,
  Sand: 4,
  Dock: 5,
  Building: 6,
  Tree: 7,
  Lot: 8,
  Plaza: 9,
  Door: 10,
  Floor: 11,
  Wall: 12,
  Vent: 13,
  Grate: 14,
  Locked: 15,
  Vault: 16,
  Counter: 17,
  Laser: 18,
  Crate: 19,
  Pit: 20, // the jail course: fall in and start over
  Block: 21, // a parkour platform
  Bounce: 22, // a springy pad that throws you up high
  Trophy: 23,
  Dirt: 24, // bare dirt: empty lots, stealer bases and what's left of a broken building
} as const;
export type Tile = (typeof T)[keyof typeof T];

export interface Label {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
}

/** A building you can break: houses, stealer huts and archer towers. */
export interface Structure {
  id: number;
  kind: 'house' | 'hut' | 'tower';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
  pal: number;
  hp: number;
  maxHp: number;
  broken: boolean;
  brokenT: number; // seconds since it broke (it gets rebuilt later)
  base: number; // index into GameMap.bases, or -1
  fireCd: number; // archer towers
  hit: number;
}

/** A stealer base: dirt, huts and archer towers. Stealers come out of it. */
export interface StealerBase {
  x: number;
  y: number;
  spawnT: number;
}

export interface GameMap {
  name: 'city' | 'bank' | 'jail';
  /** City: buildings you can break, and which one owns each tile (index + 1, 0 = none). */
  structures?: Structure[];
  owner?: Int16Array;
  bases?: StealerBase[];
  /** Jail course: the platforms of this jail (the big jail or the 2nd jail). */
  plats?: Plat[];
  w: number;
  h: number;
  tiles: Uint8Array;
  heights: Float32Array;
  pal: Uint8Array;
  restricted: Uint8Array;
  places: Map<number, string>;
  labels: Label[];
  spawns: Record<string, { x: number; y: number }[]>;
  /** Jail course: platform number (1..COURSE.length) for each tile, 0 elsewhere. */
  course?: Int16Array;
  /** Jail course: the tile that shows each platform's number. */
  courseLabels?: Map<number, number>;
  /** Jail course: platforms that blink on and off. */
  blinks?: { tiles: number[]; h: number; phase: number }[];
  /** Blinking platforms about to vanish. */
  warn?: Set<number>;
}

/** Building colours: top, left face, right face. */
export const PALETTE: [string, string, string][] = [
  ['#d9c9a8', '#b8a582', '#9c8a69'], // 0 sand stone
  ['#c9d4e0', '#9fb0c2', '#8396ab'], // 1 grey blue
  ['#e8b4a0', '#c98e78', '#ad7561'], // 2 brick light
  ['#b8d8b0', '#92b78a', '#7a9c72'], // 3 mint
  ['#f0dc96', '#d4bd70', '#b8a05a'], // 4 yellow
  ['#e2e2e8', '#c0c0cc', '#a4a4b2'], // 5 white (bank)
  ['#8fb3e8', '#6b8fcc', '#5577b0'], // 6 police blue
  ['#d68a8a', '#b86868', '#9c5252'], // 7 red roof
  ['#b5a0d8', '#937dbb', '#7a669e'], // 8 purple
  ['#7a7f8c', '#5f6370', '#4c505c'], // 9 bank wall dark
  ['#9aa3ad', '#7b848f', '#646c77'], // 10 vent metal
  ['#a07850', '#80603e', '#664c30'], // 11 wood counter
  ['#ef9a9a', '#d77b7b', '#bb6262'], // 12 jail course red
  ['#90caf9', '#6fa8dc', '#5a8fc2'], // 13 jail course blue
  ['#a5d6a7', '#82b885', '#6b9d6e'], // 14 jail course green
  ['#ffe082', '#e0bd5c', '#c4a144'], // 15 jail course yellow
  ['#ce93d8', '#ae73b8', '#935c9d'], // 16 jail course purple
  ['#ffab91', '#e08a70', '#c47358'], // 17 jail course orange
  ['#80deea', '#5fbcc8', '#4aa1ad'], // 18 jail course cyan (blinking)
  ['#6d7380', '#545a66', '#434852'], // 19 jail stone
  ['#a1764a', '#835c36', '#6a4a2b'], // 20 archer tower wood
  ['#5d4a3a', '#4a3a2c', '#3a2d22'], // 21 stealer hut
  ['#7d8a52', '#626e3e', '#4f5932'], // 22 army base olive
];

// 14 x 14 city blocks, 12 tiles apart (about 10 times the area of the first version).
export const BLOCKS = 14;
export const ROAD_BASES = Array.from({ length: BLOCKS + 1 }, (_, i) => 2 + i * 12);

export function idx(m: GameMap, x: number, y: number): number {
  return y * m.w + x;
}

export function tileAt(m: GameMap, x: number, y: number): number {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return m.name === 'city' ? T.Tree : T.Wall;
  return m.tiles[ty * m.w + tx];
}

export function isTall(t: number): boolean {
  return (
    t === T.Building ||
    t === T.Tree ||
    t === T.Wall ||
    t === T.Vent ||
    t === T.Locked ||
    t === T.Vault ||
    t === T.Counter ||
    t === T.Crate ||
    t === T.Block ||
    t === T.Bounce ||
    t === T.Trophy
  );
}

/** Low blocks you can jump up onto. */
export function isPlatform(t: number): boolean {
  return t === T.Crate || t === T.Counter || t === T.Block || t === T.Bounce;
}

export function walkable(t: number, inVent: boolean): boolean {
  if (inVent) return t === T.Vent || t === T.Grate;
  return !(isTall(t) || t === T.Water);
}

export function drivable(t: number): boolean {
  return !(isTall(t) || t === T.Water || t === T.Floor);
}

function blank(name: GameMap['name'], w: number, h: number, fill: number): GameMap {
  return {
    name,
    w,
    h,
    tiles: new Uint8Array(w * h).fill(fill),
    heights: new Float32Array(w * h),
    pal: new Uint8Array(w * h),
    restricted: new Uint8Array(w * h),
    places: new Map(),
    labels: [],
    spawns: {},
  };
}

// Small deterministic random so the city is the same every time.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function rect(m: GameMap, x0: number, y0: number, x1: number, y1: number, t: number, h = 0, pal = 0) {
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      const i = idx(m, x, y);
      m.tiles[i] = t;
      m.heights[i] = h;
      m.pal[i] = pal;
    }
}

const LAST_ROAD = 2 + BLOCKS * 12;
const BEACH = LAST_ROAD + 2; // first sand column
const SEA = BEACH + 3; // first water column
export const CITY_W = SEA + 30;
export const CITY_H = LAST_ROAD + 4;
const DOCK_Y = ROAD_BASES[Math.floor(BLOCKS / 2)];
export const SHIP_START = { x: SEA + 5, y: DOCK_Y + 1, angle: Math.PI / 2 };

// What goes in special blocks (block column, block row). Everything else is ordinary city or park.
const SPECIAL: Record<string, string> = {
  '0,0': 'home',
  '1,0': 'shop',
  '2,0': 'lot',
  '3,0': 'police',
  '1,1': 'bank',
  '7,5': 'bank',
  '11,10': 'bank',
  '3,11': 'bank',
  '6,3': 'shop',
  '10,7': 'shop',
  '4,9': 'shop',
  '12,2': 'shop',
  '8,9': 'lot',
  '12,12': 'lot',
  '5,6': 'police',
  '11,3': 'police',
  '2,7': 'police',
  '9,12': 'police',
  '2,2': 'jail2',
  '0,3': 'park',
  '6,0': 'park',
  '8,6': 'park',
  '4,4': 'park',
  '4,0': 'jail',
  '13,8': 'park',
  '1,12': 'park',
  '10,1': 'park',
  // Tim's page: stealer bases (dirt, huts and archer towers) and an army base
  '5,0': 'army',
  '9,8': 'army',
  '2,4': 'stealers',
  '6,8': 'stealers',
  '9,3': 'stealers',
  '12,6': 'stealers',
  '3,9': 'stealers',
  '11,12': 'stealers',
  '7,11': 'stealers',
  '13,1': 'stealers',
};

export function buildCity(): GameMap {
  const m = blank('city', CITY_W, CITY_H, T.Grass);
  const r = rng(7);
  const last = LAST_ROAD;
  for (const k of ['police', 'lotCars', 'lotDrop', 'lots', 'army']) m.spawns[k] = [];
  m.structures = [];
  m.owner = new Int16Array(m.w * m.h);
  m.bases = [];

  // Trees around the edge.
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < BEACH; x++) {
      const edge = x < 2 || y < 2 || y > last + 1 || x > last + 1;
      if (edge && r() < 0.55) rect(m, x, y, x, y, T.Tree, 1.4);
    }

  // Beach and sea, with a few little islands to sail around.
  rect(m, BEACH, 0, SEA - 1, m.h - 1, T.Sand);
  rect(m, SEA, 0, m.w - 1, m.h - 1, T.Water);
  for (const [ix, iy, rad] of [
    [SEA + 16, 25, 4],
    [SEA + 22, 120, 5],
    [SEA + 12, 150, 3],
    [SEA + 20, 60, 3],
  ]) {
    for (let y = iy - rad; y <= iy + rad; y++)
      for (let x = ix - rad; x <= ix + rad; x++) {
        const d = Math.hypot(x - ix, y - iy);
        if (d <= rad) rect(m, x, y, x, y, d < rad - 1.5 && r() < 0.5 ? T.Tree : T.Sand, 1.4);
      }
  }

  // Blocks: sidewalk ring, then contents.
  for (let i = 0; i < BLOCKS; i++)
    for (let j = 0; j < BLOCKS; j++) {
      const x0 = ROAD_BASES[i] + 2;
      const x1 = ROAD_BASES[i + 1] - 1;
      const y0 = ROAD_BASES[j] + 2;
      const y1 = ROAD_BASES[j + 1] - 1;
      rect(m, x0, y0, x1, y1, T.Sidewalk);
      rect(m, x0 + 1, y0 + 1, x1 - 1, y1 - 1, T.Grass);
      fillBlock(m, SPECIAL[`${i},${j}`] ?? (r() < 0.1 ? 'park' : ''), x0 + 1, y0 + 1, x1 - 1, y1 - 1, r);
    }

  // Roads on top.
  for (const b of ROAD_BASES) {
    rect(m, 2, b, last + 1, b + 1, T.Road);
    rect(m, b, 2, b + 1, last + 1, T.Road);
  }

  // The dock reaches out to the ship.
  rect(m, BEACH, DOCK_Y, SHIP_START.x - 2, DOCK_Y + 1, T.Dock);
  m.labels.push({ x: BEACH + 3, y: DOCK_Y - 0.5, z: 1.4, text: 'DOCK', color: '#7a4f2a' });
  m.spawns.player = [{ x: 8.5, y: 12.5 }];
  return m;
}

/** A building you can break. */
function structure(m: GameMap, x0: number, y0: number, x1: number, y1: number, kind: Structure['kind'], h: number, pal: number, base = -1) {
  rect(m, x0, y0, x1, y1, T.Building, h, pal);
  const tiles = (x1 - x0 + 1) * (y1 - y0 + 1);
  const hp = kind === 'tower' ? 160 : kind === 'hut' ? 120 : 80 + tiles * 15;
  const st: Structure = { id: m.structures!.length, kind, x0, y0, x1, y1, h, pal, hp, maxHp: hp, broken: false, brokenT: 0, base, fireCd: 2, hit: 0 };
  m.structures!.push(st);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.owner![idx(m, x, y)] = st.id + 1;
}

/** The building at a tile, if it's one you can break. */
export function structureAt(m: GameMap, x: number, y: number): Structure | null {
  if (!m.owner || !m.structures) return null;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return null;
  const o = m.owner[idx(m, tx, ty)];
  const st = o ? m.structures[o - 1] : null;
  return st && !st.broken ? st : null;
}

/** Knock a building down (it turns into dirt), or put it back up. */
export function setBroken(m: GameMap, st: Structure, broken: boolean) {
  st.broken = broken;
  st.brokenT = 0;
  if (!broken) st.hp = st.maxHp;
  for (let y = st.y0; y <= st.y1; y++)
    for (let x = st.x0; x <= st.x1; x++) {
      const i = idx(m, x, y);
      m.tiles[i] = broken ? T.Dirt : T.Building;
      m.heights[i] = broken ? 0 : st.h;
      m.pal[i] = st.pal;
    }
}

function addDoor(m: GameMap, x: number, y: number, place: string) {
  rect(m, x, y, x, y, T.Door);
  m.places.set(idx(m, x, y), place);
}

function fillBlock(m: GameMap, kind: string, x0: number, y0: number, x1: number, y1: number, r: () => number) {
  switch (kind) {
    case 'home':
      rect(m, x0 + 1, y0 + 1, x0 + 4, y0 + 3, T.Building, 1.3, 7);
      addDoor(m, x0 + 2, y0 + 4, 'home');
      m.labels.push({ x: x0 + 3, y: y0 + 2, z: 2.2, text: 'HOME', color: '#9c3d3d' });
      trees(m, x0 + 5, y0, x1, y1, r, 0.25);
      return;
    case 'shop':
      rect(m, x0, y0, x1, y1, T.Plaza);
      rect(m, x0 + 1, y0 + 1, x1 - 1, y0 + 4, T.Building, 1.6, 4);
      addDoor(m, x0 + 3, y0 + 5, 'shop');
      addDoor(m, x0 + 4, y0 + 5, 'shop');
      m.labels.push({ x: x0 + 4, y: y0 + 3, z: 2.6, text: 'SHOP', color: '#b06d00' });
      return;
    case 'lot':
      rect(m, x0, y0, x1, y1, T.Lot);
      rect(m, x1 - 1, y0, x1, y0 + 1, T.Building, 1.1, 3);
      addDoor(m, x1 - 1, y0 + 2, 'lot');
      m.labels.push({ x: x1 - 0.5, y: y0 + 1, z: 2, text: 'CARS', color: '#2e7d32' });
      m.spawns.lotCars.push(
        { x: x0 + 1.5, y: y0 + 1.5 },
        { x: x0 + 1.5, y: y0 + 4.5 },
        { x: x0 + 4.5, y: y0 + 1.5 },
        { x: x0 + 4.5, y: y0 + 4.5 },
      );
      m.spawns.lotDrop.push({ x: x0 + 3, y: y1 - 0.5 });
      return;
    case 'police':
      rect(m, x0, y0, x1, y1, T.Plaza);
      rect(m, x0 + 1, y0, x1 - 1, y0 + 4, T.Building, 2, 6);
      m.labels.push({ x: x0 + 4, y: y0 + 2, z: 3, text: 'POLICE', color: '#1f4fa0' });
      addDoor(m, x0 + 4, y0 + 5, 'police');
      m.spawns.police.push({ x: x0 + 4, y: y0 + 6 });
      return;
    case 'bank':
      rect(m, x0, y0, x1, y1, T.Plaza);
      rect(m, x0, y0, x1, y0 + 4, T.Building, 2.4, 5);
      addDoor(m, x0 + 3, y0 + 5, 'bank');
      addDoor(m, x0 + 4, y0 + 5, 'bank');
      m.labels.push({ x: x0 + 4, y: y0 + 2.5, z: 3.4, text: 'BANK', color: '#8a6d00' });
      return;
    case 'jail':
      rect(m, x0, y0, x1, y1, T.Plaza);
      rect(m, x0, y0, x1, y0 + 4, T.Building, 2.2, 19);
      addDoor(m, x0 + 4, y0 + 5, 'jail');
      m.labels.push({ x: x0 + 4, y: y0 + 2.5, z: 3.2, text: 'JAIL', color: '#37474f' });
      return;
    case 'jail2':
      rect(m, x0, y0, x1, y1, T.Plaza);
      rect(m, x0 + 1, y0, x1 - 1, y0 + 4, T.Building, 2, 19);
      addDoor(m, x0 + 4, y0 + 5, 'jail2');
      m.labels.push({ x: x0 + 4, y: y0 + 2.5, z: 3, text: 'JAIL 2', color: '#37474f' });
      return;
    case 'park':
      trees(m, x0, y0, x1, y1, r, 0.3);
      return;
    case 'army': {
      // the army base: an olive HQ, a parade ground and room to park the tanks
      rect(m, x0, y0, x1, y1, T.Dirt);
      rect(m, x0 + 1, y0, x1 - 1, y0 + 3, T.Building, 1.6, 22);
      addDoor(m, x0 + 4, y0 + 4, 'army');
      m.labels.push({ x: x0 + 4, y: y0 + 2, z: 2.6, text: 'ARMY BASE', color: '#33691e' });
      m.spawns.army.push({ x: x0 + 4.5, y: y0 + 6.5 });
      return;
    }
    case 'stealers': {
      // a stealer base: dirt, two huts and two archer towers you can break
      rect(m, x0, y0, x1, y1, T.Dirt);
      const b = m.bases!.length;
      m.bases!.push({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, spawnT: 4 + b });
      structure(m, x0 + 1, y0 + 1, x0 + 2, y0 + 2, 'hut', 1.1, 21, b);
      structure(m, x1 - 2, y1 - 2, x1 - 1, y1 - 1, 'hut', 1.1, 21, b);
      structure(m, x1 - 1, y0, x1 - 1, y0, 'tower', 2.8, 20, b);
      structure(m, x0, y1 - 1, x0, y1 - 1, 'tower', 2.8, 20, b);
      m.labels.push({ x: (x0 + x1 + 1) / 2, y: (y0 + y1 + 1) / 2, z: 1.6, text: 'STEALERS', color: '#6d4c41' });
      return;
    }
  }
  // Ordinary city block. Tim's page: 4x less house area than before; the rest is dirt and grass.
  const mid = x0 + 3 + Math.floor(r() * 2);
  const midY = y0 + 3 + Math.floor(r() * 2);
  const parts = [
    [x0, y0, mid - 1, midY - 1],
    [mid + 1, y0, x1, midY - 1],
    [x0, midY + 1, mid - 1, y1],
    [mid + 1, midY + 1, x1, y1],
  ];
  for (const [a, b, c, d] of parts) {
    const roll = r();
    const h = 1 + Math.floor(r() * 3) * 0.7;
    const pal = [0, 1, 2, 3, 4, 8][Math.floor(r() * 6)];
    if (roll < HOUSE_CHANCE) structure(m, a, b, c, d, 'house', h, pal);
    else if (roll < HOUSE_CHANCE + 0.4) rect(m, a, b, c, d, T.Dirt);
    else if (r() < 0.3) trees(m, a, b, c, d, r, 0.25);
  }
}

/** Each corner of an ordinary block gets a house this often (it was 0.85, so 4x less house area). */
export const HOUSE_CHANCE = 0.85 / 4;

function trees(m: GameMap, x0: number, y0: number, x1: number, y1: number, r: () => number, p: number) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (r() < p) rect(m, x, y, x, y, T.Tree, 1.4);
}

// Bank interior. W wall, . floor, r restricted floor, $ vault, V vent duct, G vent grate,
// L locked door, D exit door, c counter, g guard, s sleeping guard,
// ~ laser floor (sets off the alarm), # crate to jump on (parkour across the lasers).
const BANK = [
  'WWWWWWWWWWWWWWWWWW',
  'Wrr$$~~~~~rrrrrVVW',
  'Wrr$$~#~~~rrrrrGVW',
  'Wrrrr~~~#~rrrrrrVW',
  'Wrrrr~~~~~rsrrrrVW',
  'Wrrrr~~~~~rrrrrrVW',
  'WWWWWWWWWWWWLWWWVW',
  'W...............VW',
  'W..............GVW',
  'W.cccccc.........W',
  'W................W',
  'W....g......g....W',
  'W................W',
  'W................W',
  'WWWWWWWWDWWWWWWWWW',
];

/**
 * The spy bank: twice the parkour. The laser floor is twice as wide (5 more columns
 * put in after column 9) with 5 crates to jump across instead of 2.
 */
export const SPY_BANK = BANK.map((row, y) => {
  const fill = y >= 1 && y <= 5 ? '~~~~~' : row[10].repeat(5);
  return row.slice(0, 10) + fill + row.slice(10);
}).map((row, y) => {
  const crates: Record<number, number[]> = { 2: [14], 3: [12], 4: [10] };
  return [...row].map((c, x) => (crates[y]?.includes(x) ? '#' : c)).join('');
});

export function buildBank(spy = false): GameMap {
  const BANK_ROWS = spy ? SPY_BANK : BANK;
  const w = BANK_ROWS[0].length;
  const h = BANK_ROWS.length;
  const m = blank('bank', w, h, T.Floor);
  m.spawns.guards = [];
  m.spawns.sleepers = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = BANK_ROWS[y][x] ?? 'W';
      const i = idx(m, x, y);
      switch (c) {
        case 'W':
          rect(m, x, y, x, y, T.Wall, 1.3, 9);
          break;
        case 'r':
          m.restricted[i] = 1;
          break;
        case '$':
          rect(m, x, y, x, y, T.Vault, 1.2, 5);
          m.restricted[i] = 1;
          break;
        case 'V':
          rect(m, x, y, x, y, T.Vent, 1.3, 10);
          break;
        case 'G':
          rect(m, x, y, x, y, T.Grate);
          m.restricted[i] = BANK_ROWS[y][x - 1] === 'r' ? 1 : 0;
          break;
        case 'L':
          rect(m, x, y, x, y, T.Locked, 1.3, 11);
          break;
        case 'D':
          addDoor(m, x, y, 'exit');
          break;
        case 'c':
          rect(m, x, y, x, y, T.Counter, 0.6, 11);
          break;
        case '~':
          rect(m, x, y, x, y, T.Laser);
          m.restricted[i] = 1;
          break;
        case '#':
          rect(m, x, y, x, y, T.Crate, 0.55, 11);
          m.restricted[i] = 1;
          break;
        case 'g':
          m.spawns.guards.push({ x: x + 0.5, y: y + 0.5 });
          break;
        case 's':
          m.spawns.sleepers.push({ x: x + 0.5, y: y + 0.5 });
          m.restricted[i] = 1;
          break;
      }
    }
  // Cutaway: the front walls are drawn low so you can see inside.
  for (let x = 0; x < w; x++) m.heights[idx(m, x, h - 1)] = 0.35;
  for (let y = 0; y < h; y++) m.heights[idx(m, w - 1, y)] = 0.35;
  m.spawns.entry = [{ x: 8.5, y: 13.2 }];
  m.labels.push({ x: 3.5, y: 1.5, z: 2.2, text: 'VAULT', color: '#8a6d00' });
  return m;
}

// The jail: a parkour course. 10 platforms over a deep pit, from START to the golden trophy.
// [x, y, width, depth, height, kind]: b block, k blinks on and off, s springy pad.
export type Plat = [number, number, number, number, number, 'b' | 'k' | 's'];
export const COURSE: Plat[] = [
  [10, 25, 2, 2, 0.4, 'b'], // 1
  [13, 24, 1, 1, 0.7, 'b'],
  [14, 21, 1, 2, 0.9, 'b'],
  [15, 19, 2, 1, 1.2, 'b'],
  [17, 17, 1, 1, 0.6, 'k'], // 5
  [17, 15, 1, 1, 0.3, 's'],
  [17, 13, 2, 1, 2.2, 'b'],
  [20, 11, 1, 1, 1.8, 'b'],
  [21, 9, 1, 1, 1.4, 'k'],
  [19, 5, 4, 3, 1.0, 'b'], // 10: the finish
];

// The 2nd jail: where the cops put the one you broke out. Only 4 platforms.
export const COURSE2: Plat[] = [
  [10, 25, 2, 2, 0.4, 'b'], // 1
  [13, 24, 1, 1, 0.7, 'b'],
  [14, 21, 1, 2, 0.9, 'b'],
  [15, 17, 3, 3, 1.0, 'b'], // 4: the finish
];

export function buildJail(course: Plat[] = COURSE): GameMap {
  const w = 40;
  const h = 30;
  const m = blank('jail', w, h, T.Pit);
  m.plats = course;
  m.course = new Int16Array(w * h);
  m.courseLabels = new Map();
  m.blinks = [];
  m.warn = new Set();
  rect(m, 0, 0, w - 1, 0, T.Wall, 1.6, 19);
  rect(m, 0, 0, 0, h - 1, T.Wall, 1.6, 19);
  rect(m, w - 1, 0, w - 1, h - 1, T.Wall, 0.35, 19);
  rect(m, 0, h - 1, w - 1, h - 1, T.Wall, 0.35, 19);
  // the start: solid floor by the door
  rect(m, 1, 24, 8, 28, T.Floor);
  addDoor(m, 4, h - 1, 'exit');
  const colors = [12, 13, 14, 15, 16, 17];
  course.forEach(([x, y, cw, cd, ch, kind], k) => {
    const n = k + 1;
    const t = kind === 's' ? T.Bounce : T.Block;
    const pal = kind === 'k' ? 18 : kind === 's' ? 12 : colors[k % colors.length];
    rect(m, x, y, x + cw - 1, y + cd - 1, t, ch, pal);
    const tiles: number[] = [];
    for (let yy = y; yy < y + cd; yy++)
      for (let xx = x; xx < x + cw; xx++) {
        m.course![idx(m, xx, yy)] = n;
        tiles.push(idx(m, xx, yy));
      }
    m.courseLabels!.set(idx(m, x + cw - 1, y + cd - 1), n);
    if (kind === 'k') m.blinks!.push({ tiles, h: ch, phase: n * 0.7 });
  });
  // the golden trophy waits at the end of the last platform
  const [fx, fy, fw, fd] = course[course.length - 1];
  const ty = fy + Math.floor(fd / 2);
  rect(m, fx + fw, ty, fx + fw, ty, T.Trophy, 1.3, 15);
  m.spawns.entry = [{ x: 4.5, y: 27.5 }];
  m.spawns.start = [{ x: 5.5, y: 25.5 }];
  m.labels.push({ x: 5, y: 24.5, z: 1.2, text: 'START', color: '#2e7d32' });
  m.labels.push({ x: fx + fw / 2, y: fy + 0.5, z: 2.6, text: 'FINISH', color: '#b8860b' });
  return m;
}

export const BLINK_CYCLE = 3.4;
export const BLINK_ON = 2.4;

/** Turn the blinking platforms on and off for the time t. */
export function jailTick(m: GameMap, t: number) {
  if (!m.blinks || !m.warn) return;
  m.warn.clear();
  for (const b of m.blinks) {
    const local = (t + b.phase) % BLINK_CYCLE;
    const on = local < BLINK_ON;
    for (const i of b.tiles) {
      m.tiles[i] = on ? T.Block : T.Pit;
      m.heights[i] = on ? b.h : 0;
      if (on && local > BLINK_ON - 0.7) m.warn.add(i);
    }
  }
}
