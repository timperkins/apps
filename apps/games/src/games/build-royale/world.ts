// Build Royale's one big island: its hills, ten named places, houses, trees, chests and loot spots. No DOM here:
// the host's game and every screen build the same island from the same seed, so none of it goes over the network.
//
// The ground is a height map. Everything on it is a list of boxes you can't walk through but can stand on. Units are
// meters, y is up, and the sea is at y = 0.

import { Builds, bottomOf, topOf, type Piece } from './builds';

export type Shape = 'box' | 'crate' | 'rock' | 'trunk' | 'car' | 'barrel' | 'cap' | 'glow' | 'hay';
export type Tree = 'round' | 'pine' | 'palm' | 'cactus' | 'mush' | 'dead';
export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; k: Shape; c: string }
export interface TreeAt { x: number; y: number; z: number; h: number; k: Tree }
export type Biome = 'grass' | 'snow' | 'desert' | 'sand' | 'mush' | 'farm' | 'city' | 'junk' | 'rock';
export interface Place { name: string; icon: string; x: number; z: number; r: number; biome: Biome; y: number }

export const ISLAND_R = 185, EDGE = 214, SWIM_Y = -0.9;
/** Hunt's island is this much longer and wider, so 5 times bigger, and so is every place on it. Its houses are twice the size. */
export const HUNT_SCALE = Math.sqrt(5), HUNT_HOUSE = 2;
export const PLAYER_R = 0.35, PLAYER_H = 1.75, LOW_H = 1.15, STEP_UP = 0.7;
export const GRAV = 22, JUMP = 8;
/** How far above your feet a ledge can be for you to climb onto it. A jump plus this is just under one wall. */
export const MANTLE = 1.6, MANTLE_SECS = 0.32;

/** The named places. y is how high the flat ground of each one is. */
export const PLACES: Place[] = [
  { name: 'Mount Grumble', icon: '⛰️', x: 4, z: 2, r: 13, biome: 'rock', y: 27 },
  { name: 'Zigzag City', icon: '🏙️', x: -72, z: -50, r: 34, biome: 'city', y: 4 },
  { name: 'Fort Shiver', icon: '❄️', x: 0, z: -132, r: 27, biome: 'snow', y: 8 },
  { name: 'Castle Clunk', icon: '🏰', x: 84, z: -92, r: 27, biome: 'grass', y: 9 },
  { name: 'Junk Town', icon: '🔩', x: 134, z: -14, r: 24, biome: 'junk', y: 3.5 },
  { name: 'Cactus Corner', icon: '🌵', x: 100, z: 78, r: 27, biome: 'desert', y: 5 },
  { name: 'Turnip Farm', icon: '🚜', x: 18, z: 92, r: 27, biome: 'farm', y: 4 },
  { name: 'Tiki Point', icon: '🗿', x: -34, z: 146, r: 19, biome: 'sand', y: 2 },
  { name: 'Boing Hollow', icon: '🍄', x: -98, z: 88, r: 26, biome: 'mush', y: 5 },
  { name: 'Honk Harbor', icon: '⚓', x: -146, z: 14, r: 23, biome: 'sand', y: 2 },
];

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Smooth noise, 0 to 1. */
export function noise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = smooth(0, 1, x - xi), fz = smooth(0, 1, z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** How far the beach is from the middle, going round. */
const shore = (a: number) => ISLAND_R + Math.sin(a * 3 + 1) * 8 + Math.sin(a * 7) * 4;
const LAKE = { x: -44, z: 46, r: 17 };

/** The shape of the land before it's turned into a grid. */
function shape(x: number, z: number) {
  let h = 3.5 + noise(x / 46, z / 46) * 7 + noise(x / 17 + 40, z / 17) * 1.6;
  const m = Math.hypot(x - PLACES[0].x, z - PLACES[0].z);
  h += 24 * Math.exp(-((m / 36) ** 2));
  h += (-3 - h) * (1 - smooth(LAKE.r * 0.55, LAKE.r + 9, Math.hypot(x - LAKE.x, z - LAKE.z)));
  for (const p of PLACES) h += (p.y - h) * (1 - smooth(p.r, p.r + (p.biome === 'rock' ? 20 : 17), Math.hypot(x - p.x, z - p.z)));
  const r = Math.hypot(x, z), sh = shore(Math.atan2(z, x));
  const low = smooth(sh - 30, sh - 4, r);
  h += (Math.min(h, 1.2) - h) * low;
  h += (-4 - h) * smooth(sh - 6, sh + 14, r);
  return h;
}

/** Which kind of land this is, for its color and its trees. */
export function biomeAt(x: number, z: number): Biome {
  let best: Biome = 'grass', bd = 1;
  const wob = (noise(x / 9, z / 9) - 0.5) * 0.35;
  for (const p of PLACES) {
    const d = Math.hypot(x - p.x, z - p.z) / (p.r * (p.biome === 'city' || p.biome === 'farm' || p.biome === 'grass' ? 1.12 : 1.75)) + wob;
    if (d < bd) { bd = d; best = p.biome; }
  }
  // snow all round the north and desert in the south-east, with wavy edges
  const wave = (noise(x / 21 + 7, z / 21) - 0.5) * 34 + wob * 30;
  if (best === 'grass' && Math.hypot(x / 1.35, z + 165) < 72 + wave) return 'snow';
  if (best === 'grass' && Math.hypot(x - 120, z - 95) < 66 + wave) return 'desert';
  return best;
}

export const LAND: Record<Biome, string> = {
  grass: '#74b84e', snow: '#eef4fa', desert: '#e8c67c', sand: '#f2dea4', mush: '#8f7cc0', farm: '#9cbb52', city: '#8b919a', junk: '#a88a66', rock: '#8d8a86',
};

class Builder {
  boxes: Box[] = [];
  /** Only for looks: window frames and such. Nothing bumps into these. */
  deco: Box[] = [];
  trees: TreeAt[] = [];
  chests: [number, number, number][] = [];
  spots: [number, number, number][] = [];
  pads: [number, number, number][] = [];
  /** Every staircase, for the checks: where it starts, which way it goes, how many steps, how wide, and its ground. */
  flights: { x: number; z: number; dx: number; dz: number; n: number; w: number; y: number }[] = [];
  y = 0;
  /** How much structures (walls, piers, giant mushrooms) grow. 1 for loose things like crates, which stay their size. */
  private q: number;
  /** Bigger places get more things in them. */
  many = 1;
  /** Everything is placed in the normal island's meters. S spreads it out, H makes houses bigger. h: the ground there. */
  constructor(public h: (x: number, z: number) => number, public r: () => number, private S = 1, private H = 1) { this.q = S; }

  box(x: number, z: number, w: number, d: number, h: number, c: string, up = 0, k: Shape = 'box') { const q = this.q; this.put(x * this.S, z * this.S, w * q, d * q, h * q, c, up * q, k); }
  /** A box in real meters. */
  private put(x: number, z: number, w: number, d: number, h: number, c: string, up = 0, k: Shape = 'box') {
    const y0 = this.y + up;
    this.boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1: y0 + h, k, c });
  }
  crate(x: number, z: number, s = 1.3, stack = 1) { for (let i = 0; i < stack; i++) this.put(x * this.S, z * this.S, s, s, s, '#c08a4c', i * s, 'crate'); }
  chest(x: number, z: number, up = 0) { this.chests.push([x * this.S, this.y + up * this.q, z * this.S]); }
  spot(x: number, z: number, up = 0) { this.spots.push([x * this.S, this.y + up * this.q, z * this.S]); }
  pad(x: number, z: number) { this.pads.push([x * this.S, this.y, z * this.S]); }
  car(x: number, z: number, along: boolean, c: string) { this.put(x * this.S, z * this.S, along ? 4.2 : 1.9, along ? 1.9 : 4.2, 1.45, c, 0, 'car'); }
  tree(x: number, z: number, k: Tree, h: number) {
    const y = this.h(x, z) - 0.3, w = k === 'cactus' ? 0.75 : k === 'mush' ? 0.9 : 0.6;
    x *= this.S; z *= this.S;
    this.boxes.push({ x0: x - w / 2, x1: x + w / 2, z0: z - w / 2, z1: z + w / 2, y0: y, y1: y + h, k: 'trunk', c: '' });
    this.trees.push({ x, y, z, h, k });
  }
  rock(x: number, z: number, r: number, c = '#8f8c88') {
    const y = this.h(x, z) - 0.4;
    x *= this.S; z *= this.S;
    this.boxes.push({ x0: x - r, x1: x + r, z0: z - r * 0.85, z1: z + r * 0.85, y0: y, y1: y + r * 1.35 + 0.4, k: 'rock', c });
  }

  private stairs(x: number, z: number, dx: number, dz: number, n: number, w: number, c: string) {
    this.flights.push({ x, z, dx, dz, n, w, y: this.y });
    for (let i = 0; i < n; i++) this.put(x + dx * (i + 0.5) * 0.75, z + dz * (i + 0.5) * 0.75, dx ? 0.75 : w, dz ? 0.75 : w, (i + 1) * 0.5, c);
  }

  /** A house: doors on two sides, windows on the others, a flat roof with stairs up the outside, a chest inside. */
  house(x: number, z: number, w: number, d: number, h: number, doors: 'ns' | 'ew', c: string, roof: string, stairs = true) {
    const t = 0.35, H = this.H;
    x *= this.S; z *= this.S; w *= H; d *= H; h *= H;
    for (const s of ['n', 's', 'e', 'w']) {
      const alongX = s === 'n' || s === 's', len = (alongX ? w : d) + t;
      const cx = s === 'e' ? x + w / 2 : s === 'w' ? x - w / 2 : x, cz = s === 's' ? z + d / 2 : s === 'n' ? z - d / 2 : z;
      const door = doors.includes(s), gap = (door ? 1.9 : 1.7) * H, lo = door ? 0 : 1, hi = (door ? 2.4 : 2.2) * H;
      const part = (len - gap) / 2;
      for (const g of [-1, 1]) { const o = g * (gap / 2 + part / 2); this.put(alongX ? cx + o : cx, alongX ? cz : cz + o, alongX ? part : t, alongX ? t : part, h, c); }
      if (door && part > 2.2) for (const g of [-1, 1]) for (const [w2, h2, up, th, cc] of [[1.5, 1.3, 1.1, 0.14, '#fbf7ec'], [1.2, 1, 1.25, 0.2, '#8fd8f5'], [0.1, 1, 1.25, 0.26, '#fbf7ec']] as const) {
        const o = g * (gap / 2 + part / 2);
        const lw = cc === '#fbf7ec' && w2 < 1 ? w2 : w2 * H;
        this.put(alongX ? cx + o : cx, alongX ? cz : cz + o, alongX ? lw : t + th, alongX ? t + th : lw, h2 * H, cc, up * H);
        this.deco.push(this.boxes.pop()!);
      }
      if (lo) this.put(cx, cz, alongX ? gap : t, alongX ? t : gap, lo, c);
      this.put(cx, cz, alongX ? gap : t, alongX ? t : gap, h - hi, c, hi);
    }
    this.put(x, z, w + 0.9, d + 0.9, 0.3, roof, h);
    const chest = (u: number, v: number) => this.chests.push([x + w * u, this.y, z + d * v]), spot = (u: number, v: number, up = 0) => this.spots.push([x + w * u, this.y + up, z + d * v]);
    chest(0.27, -0.27); spot(-0.25, 0.2);
    // a bigger house has more in it, and something to hide behind
    if (H > 1) { chest(-0.3, 0.32); spot(0.3, 0.28); spot(-0.3, -0.3); this.put(x + w * 0.06, z + d * 0.1, 1.5, 1.5, 1.5, '#c08a4c', 0, 'crate'); this.put(x - w * 0.12, z - d * 0.12, 1.3, 1.3, 1.3, '#c08a4c', 0, 'crate'); }
    if (stairs) {
      const n = Math.round(h / 0.5), up = doors === 'ns' ? -1 : 1, sw = 1.3 * H, out = 0.45 + sw / 2;
      // beside a wall without a door, ending level with the roof
      if (up < 0) this.stairs(x + w / 2 + out, z - d / 2 + n * 0.75, 0, -1, n, sw, roof);
      else this.stairs(x - w / 2 + n * 0.75, z + d / 2 + out, -1, 0, n, sw, roof);
      spot(-0.25, -0.25, h + 0.3);
    }
  }

  /** A lookout on four posts with stairs and something good on top. */
  tower(x: number, z: number, h: number, c: string, top: string) {
    const H = this.H, w = 4.4 * H;
    x *= this.S; z *= this.S; h *= H;
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.put(x + px * 1.7 * H, z + pz * 1.7 * H, 0.5 * H, 0.5 * H, h, c);
    this.put(x, z, w, w, 0.3, top, h);
    for (const s of [-1, 1]) this.put(x, z + s * (w / 2 - 0.1), w, 0.2, 0.8, c, h + 0.3);
    this.put(x - (w / 2 - 0.1), z, 0.2, w, 0.8, c, h + 0.3);
    const n = Math.round(h / 0.5);
    this.stairs(x + 2.95 * H, z - H + n * 0.75, 0, -1, n, 1.4 * H, top);
    this.chests.push([x - 0.9 * H, this.y + h + 0.3, z]);
  }

  clear(x: number, z: number, m = 1.2) {
    x *= this.S; z *= this.S;
    for (const b of this.boxes) if (x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m) return false;
    return true;
  }
  /** n of something at clear places inside a circle. */
  scatter(n: number, cx: number, cz: number, r0: number, r1: number, f: (x: number, z: number) => void, m = 2) {
    this.q = 1;
    for (let i = 0; i < Math.round(n * this.many); i++) for (let k = 0; k < 30; k++) {
      const a = this.r() * Math.PI * 2, d = Math.sqrt(r0 * r0 + this.r() * (r1 * r1 - r0 * r0));
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      if (this.clear(x, z, m) && this.h(x, z) > 0.6) { f(x, z); break; }
    }
    this.q = this.S;
  }
}

function build(b: Builder, S: number) {
  b.many = S > 1 ? 3 : 1;
  const r = b.r, at = (i: number) => { const p = PLACES[i]; b.y = p.y; return p; };
  const pickOf = <T,>(l: T[]) => l[Math.floor(r() * l.length)];
  {
    const p = at(0); // Mount Grumble: a lookout station on the top
    b.house(p.x, p.z + 1, 8, 7, 3.5, 'ew', '#c4553c', '#5b4a42');
    b.tower(p.x - 8, p.z - 7, 5, '#6b5a50', '#c4553c');
    b.scatter(4, p.x, p.z, 5, 12, (x, z) => b.crate(x, z)); b.spot(p.x + 8, p.z - 6); b.spot(p.x - 6, p.z + 8);
  }
  {
    const p = at(1); // Zigzag City: blocks of buildings with streets between
    const cols = ['#d97b5b', '#6fa3c8', '#e6c878', '#83b08c', '#c78fb2', '#d8d2c4'];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue;
      b.house(p.x + i * 19 + (j ? 3 : 0) * i * 0.3, p.z + j * 18, 9.5, 8.5, 4 + Math.floor(r() * 4) * 0.5, (i + j) % 2 ? 'ns' : 'ew', cols[(i + 1) * 3 + j + 1 - (i > 0 || (i === 0 && j > 0) ? 3 : 0)] ?? cols[1], '#4c5560');
    }
    // the clock tower in the square
    b.box(p.x, p.z, 3.4, 3.4, 13, '#e9dfc9'); b.box(p.x, p.z, 4.4, 4.4, 0.6, '#b5442f', 13); b.box(p.x, p.z, 2.4, 2.4, 2, '#b5442f', 13.6);
    b.chest(p.x, p.z + 3); b.chest(p.x, p.z - 3);
    for (const [x, z, a, c] of [[-9, -5, 1, '#e0533a'], [10, 6, 0, '#3a78d8'], [-9, 12, 0, '#f0b429'], [9, -14, 1, '#41a85f'], [4, 27, 1, '#8a5ad0'], [-28, 9, 0, '#e8e8ec']] as const) b.car(p.x + x, p.z + z, !!a, c);
    b.scatter(8, p.x, p.z, 5, 30, (x, z) => b.crate(x, z, 1.2, r() < 0.3 ? 2 : 1)); b.scatter(9, p.x, p.z, 5, 30, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(2); // Fort Shiver: an ice wall round a few cabins
    for (let i = 0; i < 16; i++) { if (i % 4 === 0) continue; const a = (i / 16) * Math.PI * 2; b.box(p.x + Math.cos(a) * 22, p.z + Math.sin(a) * 22, 5.4, 5.4, 2.6 + (i % 3) * 0.7, '#bfe4f6'); }
    b.house(p.x - 9, p.z - 6, 7, 6, 3, 'ns', '#8a5f3e', '#f4f8fc'); b.house(p.x + 9, p.z + 7, 7, 6, 3, 'ew', '#8a5f3e', '#f4f8fc'); b.house(p.x + 8, p.z - 10, 6, 5, 3, 'ns', '#7a5238', '#f4f8fc', false);
    b.tower(p.x - 9, p.z + 9, 5, '#8a5f3e', '#cfeafa');
    b.scatter(8, p.x, p.z, 3, 18, (x, z) => b.box(x, z, 1.7, 1.7, 1.3, '#d9f1fd')); b.scatter(7, p.x, p.z, 3, 18, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(3); // Castle Clunk: walls, four towers and a keep
    const S = 20, c = '#a9a294', d = '#8e877a';
    for (const s of [-1, 1]) for (const e of [-1, 1]) { b.box(p.x + e * 10.5, p.z + s * S, 15, 1.2, 4.5, c); b.box(p.x + s * S, p.z + e * 10.5, 1.2, 15, 4.5, c); }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { b.box(p.x + s * S, p.z + e * S, 5, 5, 7, d); b.box(p.x + s * S, p.z + e * S, 5.8, 5.8, 0.7, '#7a3b52', 7); }
    b.house(p.x, p.z, 11, 10, 5, 'ns', c, d); b.chest(p.x - 3, p.z + 2);
    b.house(p.x - 12, p.z + 11, 5.5, 5, 3, 'ew', '#b98f62', '#7a3b52', false); b.house(p.x + 12, p.z - 11, 5.5, 5, 3, 'ew', '#b98f62', '#7a3b52', false);
    b.scatter(6, p.x, p.z, 8, 18, (x, z) => b.box(x, z, 1.6, 1.2, 1.1, '#e8c860', 0, 'hay')); b.scatter(5, p.x, p.z, 8, 18, (x, z) => b.crate(x, z)); b.scatter(8, p.x, p.z, 7, 18, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(4); // Junk Town: stacked cars and containers
    const cols = ['#d5503a', '#3f7fd0', '#e6a92e', '#4aa36a', '#8d8f96', '#c06ab0'];
    for (let i = 0; i < 13; i++) b.scatter(1, p.x, p.z, 4, 22, (x, z) => { const al = r() < 0.5, n = 1 + Math.floor(r() * 3); for (let k = 0; k < n; k++) b.box(x, z, al ? 4.2 : 1.9, al ? 1.9 : 4.2, 1.45, pickOf(cols), k * 1.45, 'car'); }, 3.2);
    for (const [x, z] of [[-11, -9], [10, 10], [12, -8]]) { const c = pickOf(cols); b.box(p.x + x, p.z + z - 1.4, 8, 0.2, 2.8, c); b.box(p.x + x, p.z + z + 1.4, 8, 0.2, 2.8, c); b.box(p.x + x, p.z + z, 8, 3, 0.2, c, 2.8); b.chest(p.x + x, p.z + z); }
    b.tower(p.x - 4, p.z + 12, 6, '#7b7f86', '#e6a92e');
    b.scatter(9, p.x, p.z, 3, 21, (x, z) => b.box(x, z, 0.9, 0.9, 1.15, pickOf(cols), 0, 'barrel'), 1.5); b.scatter(9, p.x, p.z, 3, 21, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(5); // Cactus Corner: an old desert town
    b.house(p.x - 11, p.z - 8, 8, 7, 3.5, 'ns', '#d79a62', '#b4693f'); b.house(p.x + 10, p.z - 9, 7, 7, 3.5, 'ew', '#e2b27a', '#b4693f'); b.house(p.x + 1, p.z + 12, 9, 6, 3.5, 'ns', '#cf8a5c', '#a4583a');
    b.tower(p.x + 13, p.z + 8, 5, '#9b6a42', '#e2b27a');
    for (let i = 0; i < 7; i++) b.scatter(1, p.x, p.z, 6, 25, (x, z) => { const al = r() < 0.5, l = 3 + r() * 4; b.box(x, z, al ? l : 0.6, al ? 0.6 : l, 1.2 + r() * 1.6, '#d7a872'); }, 2.8);
    b.scatter(7, p.x, p.z, 3, 24, (x, z) => b.box(x, z, 0.9, 0.9, 1.15, '#8a5a34', 0, 'barrel'), 1.6); b.scatter(9, p.x, p.z, 3, 24, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(6); // Turnip Farm: a big barn, a farmhouse, hay and fences
    b.house(p.x - 9, p.z - 8, 11, 9, 5, 'ns', '#c0392f', '#f2ece0'); b.house(p.x + 12, p.z + 8, 7, 6, 3, 'ew', '#f0e2c0', '#6a8f4a');
    b.tower(p.x + 11, p.z - 12, 6.5, '#b9bec6', '#c0392f');
    for (let i = -3; i <= 3; i++) { b.box(p.x + i * 3.6 - 6, p.z + 20, 3, 0.2, 1, '#f2ece0'); b.box(p.x - 22, p.z + i * 3.6 + 2, 0.2, 3, 1, '#f2ece0'); }
    b.car(p.x + 2, p.z + 2, true, '#3c9a4b');
    b.scatter(14, p.x, p.z, 4, 24, (x, z) => b.box(x, z, 1.7, 1.3, 1.15, '#e8c860', 0, 'hay')); b.scatter(9, p.x, p.z, 3, 24, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(7); // Tiki Point: huts on the beach and a giant stone face
    b.house(p.x - 8, p.z - 4, 6, 5, 3, 'ns', '#c79a5e', '#8fae4a', false); b.house(p.x + 9, p.z - 3, 6, 5, 3, 'ew', '#c79a5e', '#8fae4a', false);
    b.box(p.x, p.z + 5, 4, 3, 7, '#7d8a80'); b.box(p.x, p.z + 3.3, 1, 0.8, 2.4, '#6c7a70', 2.4); for (const s of [-1, 1]) b.box(p.x + s * 1, p.z + 3.4, 0.8, 0.3, 0.6, '#3df0c0', 4.7, 'glow');
    b.chest(p.x, p.z + 8); b.scatter(6, p.x, p.z, 3, 16, (x, z) => b.crate(x, z, 1.1)); b.scatter(7, p.x, p.z, 3, 16, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(8); // Boing Hollow: giant mushrooms; the red pads fling you into the air
    for (const [x, z, h] of [[-9, -7, 3], [8, -10, 4.5], [12, 8, 3.5], [-6, 11, 5], [-17, 4, 4]] as const) { b.box(p.x + x, p.z + z, 1.5, 1.5, h, '#f1e7d6', 0, 'barrel'); b.box(p.x + x, p.z + z, 6, 6, 1.1, h % 1 ? '#e2574c' : '#f0a63c', h, 'cap'); b.spot(p.x + x, p.z + z, h + 1.1); }
    for (const [x, z] of [[0, 0], [15, -2], [-13, -13], [2, 18], [-15, 13], [2, -17]]) b.pad(p.x + x, p.z + z);
    b.house(p.x + 1, p.z + 7, 6, 6, 3, 'ew', '#f1e7d6', '#e2574c', false);
    b.chest(p.x - 9, p.z - 3); b.chest(p.x + 8, p.z - 6); b.scatter(9, p.x, p.z, 3, 23, (x, z) => b.spot(x, z), 1);
  }
  {
    const p = at(9); // Honk Harbor: warehouses, containers and a long pier with a boat
    b.house(p.x + 8, p.z - 11, 9, 7, 4, 'ew', '#5f93b8', '#e8ecef'); b.house(p.x + 9, p.z + 11, 9, 7, 4, 'ns', '#d06a4e', '#e8ecef');
    const cols = ['#d5503a', '#3f7fd0', '#e6a92e', '#4aa36a'];
    for (const [x, z, n] of [[-5, -14, 2], [-6, -8, 1], [-5, 12, 2], [-7, 6, 1], [0, 0, 1]] as const) for (let k = 0; k < n; k++) b.box(p.x + x, p.z + z, 6, 2.4, 2.4, cols[(k + z + 20) % 4], k * 2.4);
    b.y = 1; b.box(p.x - 29, p.z, 36, 3.4, 0.4, '#a5754a', 0); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(p.x - 14 - i * 6, p.z + s * 1.7, 0.4, 0.4, 4.6, '#7a5334', -3.4);
    b.box(p.x - 42, p.z + 6, 12, 5, 2.4, '#e9ecef', -1.5); b.box(p.x - 44, p.z + 6, 4, 3.4, 2.4, '#d5503a', 0.9); b.chest(p.x - 39.5, p.z + 6, 0.9); b.spot(p.x - 30, p.z, 0.4); b.spot(p.x - 38, p.z, 0.4);
    b.y = p.y; b.scatter(6, p.x, p.z, 3, 20, (x, z) => b.crate(x, z, 1.2)); b.scatter(7, p.x, p.z, 3, 20, (x, z) => b.spot(x, z), 1);
  }
  // little stops between the places
  for (const [x, z, c, f] of [[-30, -92, '#8a5f3e', '#6a4630'], [46, -44, '#d8c8a0', '#a4583a'], [62, 34, '#b98f62', '#6a8f4a'], [-22, 34, '#6fa3c8', '#4c5560'], [-128, -46, '#c79a5e', '#a4583a'], [-52, 112, '#e6c878', '#c0392f'], [62, 132, '#e2b27a', '#8fae4a'], [142, 40, '#d79a62', '#b4693f']] as const) {
    b.y = b.h(x, z);
    let lo = b.y; for (const [u, v] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) lo = Math.min(lo, b.h(x + u, z + v));
    b.y = lo; b.house(x, z, 7, 6, 3.5, 'ns', c, f, false);
  }
  b.many = S * S;
  // the wilds: trees, rocks, chests and loot
  const inTown = (x: number, z: number) => PLACES.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 1);
  b.scatter(520, 0, 0, 10, 178, (x, z) => {
    const bio = biomeAt(x, z);
    if (inTown(x, z) && bio !== 'mush') return;
    if (r() < 0.14) { b.rock(x, z, 0.8 + r() * 1.7, bio === 'desert' ? '#c08a58' : bio === 'snow' ? '#a9b6c4' : '#8f8c88'); return; }
    const y = b.h(x, z);
    const k: Tree = bio === 'snow' ? 'pine' : bio === 'desert' ? 'cactus' : bio === 'mush' ? 'mush' : bio === 'sand' || y < 1.8 ? 'palm' : bio === 'junk' ? 'dead' : bio === 'rock' || y > 14 ? 'pine' : 'round';
    b.tree(x, z, k, k === 'cactus' ? 2.2 + r() : k === 'mush' ? 1.8 + r() * 1.6 : k === 'palm' ? 4 + r() * 1.5 : 3 + r() * 1.6);
  }, 2.6);
  b.scatter(16, 0, 0, 25, 165, (x, z) => { if (!inTown(x, z)) { b.y = b.h(x, z); b.chest(x, z); } }, 1.6);
  b.scatter(60, 0, 0, 20, 172, (x, z) => { if (!inTown(x, z)) { b.y = b.h(x, z); b.spot(x, z); } }, 1);
}

const CELL = 8;
const cellKey = (cx: number, cz: number) => (cx + 500) * 1000 + cz + 500;

export class World {
  boxes: Box[]; deco: Box[]; trees: TreeAt[]; chests: [number, number, number][]; spots: [number, number, number][]; pads: [number, number, number][];
  flights: Builder['flights'];
  /** The ground's grid: how big its squares are, how many there are along a side, and half of how wide it is. */
  gs: number; gn: number; gh: number;
  heights: Float32Array;
  /** How far from the middle anyone can go. */
  edge: number;
  places: Place[];
  /** How hard the red pads fling you. */
  padV: number;
  private grid = new Map<number, number[]>();
  /** What people have built this round. */
  builds = new Builds();
  /** The built piece the last ray() or solid() ended at, if it was one. */
  lastHit: Piece | null = null;

  /** S: how much longer and wider than the normal island it is. H: how much bigger its houses are. */
  constructor(public S = 1, H = 1) {
    this.edge = EDGE * S; this.padV = 19 * Math.sqrt(S);
    this.places = PLACES.map((p) => ({ ...p, x: p.x * S, z: p.z * S, r: p.r * S }));
    const gs = this.gs = S > 1 ? 4 : 2.5, gn = this.gn = Math.ceil((this.edge * 2 + 60) / gs), gh = this.gh = (gn * gs) / 2;
    this.heights = new Float32Array((gn + 1) * (gn + 1));
    for (let j = 0; j <= gn; j++) for (let i = 0; i <= gn; i++) this.heights[j * (gn + 1) + i] = shape((i * gs - gh) / S, (j * gs - gh) / S);
    const b = new Builder((x, z) => this.height(x * S, z * S), rng(4242), S, H);
    build(b, S);
    this.boxes = b.boxes; this.deco = b.deco; this.trees = b.trees; this.pads = b.pads; this.flights = b.flights;
    this.boxes.forEach((bx, i) => {
      for (let cx = Math.floor((bx.x0 - 1) / CELL); cx <= Math.floor((bx.x1 + 1) / CELL); cx++) for (let cz = Math.floor((bx.z0 - 1) / CELL); cz <= Math.floor((bx.z1 + 1) / CELL); cz++) {
        const k = cellKey(cx, cz), l = this.grid.get(k);
        if (l) l.push(i); else this.grid.set(k, [i]);
      }
    });
    // nothing may sit inside a wall: drop any chest or loot spot that ended up in one
    const free = ([x, y, z]: [number, number, number]) => !this.solid(x, y + 0.4, z) && !this.blocked(x, z, y, 0.2);
    this.chests = b.chests.filter(free); this.spots = b.spots.filter(free);
  }

  private near(x: number, z: number) { return this.grid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE; }

  biome(x: number, z: number) { return biomeAt(x / this.S, z / this.S); }

  boxesAt(x: number, z: number) { return this.near(x, z).map((i) => this.boxes[i]).filter((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1); }

  /** The height of the ground, not counting boxes (below 0 is under the sea). Matches the drawn triangles. */
  height(x: number, z: number) {
    const { gs: GRID, gn: GN, gh: GHALF } = this;
    const gx = Math.max(0, Math.min(GN - 0.001, (x + GHALF) / GRID)), gz = Math.max(0, Math.min(GN - 0.001, (z + GHALF) / GRID));
    const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, o = j * (GN + 1) + i, h = this.heights;
    const a = h[o], b = h[o + 1], c = h[o + GN + 1], d = h[o + GN + 2];
    return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
  }

  /** What feet at height y would stand on at (x, z): the ground, the sea (you swim) or the top of a box. */
  floorAt(x: number, z: number, y: number, r = 0.15) {
    let f = Math.max(SWIM_Y, this.height(x, z));
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 <= y + STEP_UP && b.y1 > f) f = b.y1;
    }
    for (const p of this.builds.near(x, z)) for (const q of p.parts) {
      if (x < q.x0 - r || x > q.x1 + r || z < q.z0 - r || z > q.z1 + r) continue;
      const t = topOf(q, x, z);
      if (t <= y + STEP_UP && t > f) f = t;
    }
    return f;
  }

  inWater(x: number, z: number, y: number) { return y < -0.35 && this.height(x, z) < -0.35; }

  /** Would a person with feet at y bump into something at (x, z)? */
  blocked(x: number, z: number, y: number, r = PLAYER_R, h = PLAYER_H) {
    if (x * x + z * z > this.edge * this.edge) return true;
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r && b.y1 > y + STEP_UP && b.y0 < y + h) return true;
    }
    return this.stuckIn(x, z, y, r, h) !== null;
  }

  /** The built piece someone with feet at y would bump into at (x, z). */
  stuckIn(x: number, z: number, y: number, r = PLAYER_R, h = PLAYER_H): Piece | null {
    for (const p of this.builds.near(x, z)) for (const q of p.parts) {
      if (x < q.x0 - r || x > q.x1 + r || z < q.z0 - r || z > q.z1 + r) continue;
      const t = topOf(q, x, z);
      if (t > y + STEP_UP && bottomOf(q, t) < y + h) return p;
    }
    return null;
  }

  /** The top of something you could climb onto at (x, z), or null. */
  ledge(x: number, z: number, y: number): number | null {
    const tops: number[] = [], add = (t: number) => { if (t > y + STEP_UP && t <= y + MANTLE) tops.push(t); };
    for (const i of this.near(x, z)) { const b = this.boxes[i]; if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) add(b.y1); }
    for (const p of this.builds.near(x, z)) for (const q of p.parts) if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) add(topOf(q, x, z));
    tops.sort((a, b) => b - a);
    return tops.find((t) => !this.blocked(x, z, t)) ?? null;
  }

  ceiling(x: number, z: number, y: number) {
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && b.y0 >= y + 0.5 && b.y0 < y + PLAYER_H + 0.1) return true;
    }
    for (const p of this.builds.near(x, z)) for (const q of p.parts) {
      if (x < q.x0 - 0.2 || x > q.x1 + 0.2 || z < q.z0 - 0.2 || z > q.z1 + 0.2) continue;
      const lo = bottomOf(q, topOf(q, x, z));
      if (lo >= y + 0.5 && lo < y + PLAYER_H + 0.1) return true;
    }
    return false;
  }

  solid(x: number, y: number, z: number) {
    this.lastHit = null;
    if (y < this.height(x, z)) return true;
    for (const i of this.near(x, z)) {
      const b = this.boxes[i];
      if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && y > b.y0 && y < b.y1) return true;
    }
    for (const p of this.builds.near(x, z)) for (const q of p.parts) {
      if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) continue;
      const t = topOf(q, x, z);
      if (y < t && y > bottomOf(q, t)) { this.lastHit = p; return true; }
    }
    return false;
  }

  /** How far along a ray (unit direction) until it hits the ground or a box, up to max. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best = max;
    // the ground: small steps, then halve the last one. Nothing on the island is higher than 32.
    if (oy < 34 || dy < 0) {
      let t = oy > 32 ? (oy - 32) / -dy : 0, prev = t;
      while (t < max) {
        const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
        const over = y - this.height(x, z);
        if (over < 0) {
          let a = prev, b = t;
          for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (oy + dy * m < this.height(ox + dx * m, oz + dz * m)) b = m; else a = m; }
          best = b; break;
        }
        if (y > 34 && dy >= 0) break;
        prev = t; t += Math.max(0.6, over * 0.5);
      }
    }
    // boxes: walk the grid cells the ray goes through
    const ix = Math.abs(dx) < 1e-9 ? 0 : 1 / dx, iy = Math.abs(dy) < 1e-9 ? 0 : 1 / dy, iz = Math.abs(dz) < 1e-9 ? 0 : 1 / dz;
    let cx = Math.floor(ox / CELL), cz = Math.floor(oz / CELL);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    let tx = ix ? ((cx + (dx > 0 ? 1 : 0)) * CELL - ox) * ix : Infinity, tz = iz ? ((cz + (dz > 0 ? 1 : 0)) * CELL - oz) * iz : Infinity;
    const ddx = ix ? CELL * Math.abs(ix) : Infinity, ddz = iz ? CELL * Math.abs(iz) : Infinity;
    for (let from = 0; from <= best;) {
      for (const i of this.grid.get(cellKey(cx, cz)) ?? NONE) {
        const b = this.boxes[i];
        let t0 = 0, t1 = best;
        if (!ix) { if (ox < b.x0 || ox > b.x1) continue; } else { const p = (b.x0 - ox) * ix, q = (b.x1 - ox) * ix; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) continue; }
        if (!iy) { if (oy < b.y0 || oy > b.y1) continue; } else { const p = (b.y0 - oy) * iy, q = (b.y1 - oy) * iy; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) continue; }
        if (!iz) { if (oz < b.z0 || oz > b.z1) continue; } else { const p = (b.z0 - oz) * iz, q = (b.z1 - oz) * iz; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) continue; }
        if (t0 < best) best = t0;
      }
      if (tx < tz) { from = tx; tx += ddx; cx += sx; } else { from = tz; tz += ddz; cz += sz; }
      if (from === Infinity) break;
    }
    const hit = this.builds.ray(ox, oy, oz, dx, dy, dz, best);
    this.lastHit = hit.p;
    return hit.t;
  }

  /** The name of the place at (x, z), or ''. */
  placeAt(x: number, z: number) { return this.places.find((p) => Math.hypot(x - p.x, z - p.z) < p.r + 6) ?? null; }
}
const NONE: number[] = [];

let shared: World | null = null, sharedBig: World | null = null;
/** The islands never change, so the host and the screen share them. big: the one for Hunt. */
export const island = (big = false) => (big ? (sharedBig ??= new World(HUNT_SCALE, HUNT_HOUSE)) : (shared ??= new World()));

export interface Body { x: number; y: number; z: number; vy: number; ground: boolean; climb?: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number } | null; /** Crouching or sliding. */ low?: boolean }
const tall = (b: Body) => (b.low ? LOW_H : PLAYER_H);

/** Something was built where you're standing: up onto it if it's close, else out to the side. */
function unstick(w: World, b: Body) {
  const p = w.stuckIn(b.x, b.z, b.y, PLAYER_R, tall(b));
  if (!p) return;
  const f = w.floorAt(b.x, b.z, b.y + 2.6, 0);
  if (p.k !== 0 && f > b.y && !w.blocked(b.x, b.z, f)) { b.y = f; b.vy = 0; b.ground = true; return; }
  for (let r = 0.1; r < 2.6; r += 0.15) for (let i = 0; i < 12; i++) {
    const x = b.x + Math.cos((i / 12) * Math.PI * 2) * r, z = b.z + Math.sin((i / 12) * Math.PI * 2) * r;
    if (!w.blocked(x, z, b.y, PLAYER_R, tall(b))) { b.x = x; b.z = z; return; }
  }
}

/** The ledge you could climb onto by going (mx, mz), if there's one in reach with room to get up there. */
export function ledgeAhead(w: World, b: Body, mx: number, mz: number): { x: number; y: number; z: number } | null {
  const l = Math.hypot(mx, mz);
  if (!l) return null;
  for (let d = 0.4; d < 1; d += 0.1) {
    const x = b.x + (mx / l) * d, z = b.z + (mz / l) * d, y = w.ledge(x, z, b.y);
    if (y !== null && !w.blocked(b.x, b.z, y) && !w.ceiling(b.x, b.z, b.y)) return { x, y, z };
  }
  return null;
}

/** Jumping at a ledge you can reach: start climbing onto it. */
function mantle(w: World, b: Body, mx: number, mz: number) {
  const to = ledgeAhead(w, b, mx, mz);
  if (!to) return false;
  b.climb = { x0: b.x, y0: b.y, z0: b.z, ...to, t: 0 };
  b.vy = 0; b.ground = false;
  return true;
}

/** Caught on a corner or the edge of a roof overhead: shuffle sideways round it, whichever way is shorter. */
function sidestep(w: World, b: Body, dx: number, dz: number) {
  const l = Math.hypot(dx, dz), px = -dz / l, pz = dx / l, h = tall(b), caught = w.blocked(b.x, b.z, b.y, PLAYER_R, h);
  for (let s = 0.08; s < 0.7; s += 0.08) for (const g of [1, -1]) {
    if (w.blocked(b.x + dx + px * s * g, b.z + dz + pz * s * g, b.y, PLAYER_R, h)) continue;
    const m = Math.min(s, l) * g, x = b.x + px * m, z = b.z + pz * m;
    if (!caught && w.blocked(x, z, b.y, PLAYER_R, h)) continue;
    b.x = x; b.z = z;
    return;
  }
}

/** Moves someone on foot: walk (mx, mz is a direction up to length 1), jump, swim, fall, and slide along walls. */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number) {
  if (b.climb) {
    // up first, then over
    const c = b.climb;
    c.t += dt / MANTLE_SECS;
    const up = Math.min(1, c.t / 0.65), over = Math.max(0, Math.min(1, (c.t - 0.5) / 0.5));
    b.y = c.y0 + (c.y - c.y0) * up * (2 - up); b.x = c.x0 + (c.x - c.x0) * over; b.z = c.z0 + (c.z - c.z0) * over;
    b.vy = 0;
    if (c.t < 1) return false;
    b.y = c.y; b.climb = null; b.ground = true;
  }
  if (w.builds.all.size) unstick(w, b);
  const wet = w.inWater(b.x, b.z, b.y);
  if (wet) speed *= 0.6;
  const dx = mx * speed * dt, dz = mz * speed * dt;
  if (dx || dz) {
    if (!w.blocked(b.x + dx, b.z + dz, b.y, PLAYER_R, tall(b))) { b.x += dx; b.z += dz; }
    else if ((jump || !b.ground) && mantle(w, b, mx, mz)) return false;
    else if (dx && !w.blocked(b.x + dx, b.z, b.y, PLAYER_R, tall(b)) && Math.abs(dx) > Math.abs(dz) * 0.3) b.x += dx;
    else if (dz && !w.blocked(b.x, b.z + dz, b.y, PLAYER_R, tall(b)) && Math.abs(dz) > Math.abs(dx) * 0.3) b.z += dz;
    else sidestep(w, b, dx, dz);
  }
  const f = w.floorAt(b.x, b.z, b.y);
  let pad = false;
  if (b.ground) for (const [px, py, pz] of w.pads) if (Math.abs(b.y - py) < 0.8 && Math.hypot(b.x - px, b.z - pz) < 1.3) { b.vy = w.padV; b.ground = false; pad = true; }
  if (!pad && jump && b.ground) { b.vy = JUMP; b.ground = false; }
  if (b.ground && b.vy <= 0 && b.y - f < STEP_UP) { b.y = f; b.vy = 0; return pad; }
  b.vy -= GRAV * dt;
  if (b.vy > 0 && w.ceiling(b.x, b.z, b.y)) b.vy = 0;
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; } else b.ground = false;
  return pad;
}

/** Once you're out you fly a cloud: this far above the ground at least, this high at most, this fast (and with Shift). */
export const SKY_LOW = 11, SKY_TOP = 85, SKY_SPEED = 30, SKY_FAST = 46;
/** One moment of flying: forward goes where you look, up and down are Space and Ctrl. */
export function fly(w: World, b: Body, yaw: number, pitch: number, fwd: number, side: number, up: number, speed: number, dt: number) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), c = Math.cos(pitch);
  let x = fx * c * fwd - fz * side, y = Math.sin(pitch) * fwd + up, z = fz * c * fwd + fx * side;
  const l = Math.hypot(x, y, z);
  if (l > 1) { x /= l; y /= l; z /= l; }
  b.x += x * speed * dt; b.z += z * speed * dt; b.y += y * speed * dt;
  const d = Math.hypot(b.x, b.z), low = Math.max(0, w.height(b.x, b.z)) + SKY_LOW;
  if (d > w.edge) { b.x *= w.edge / d; b.z *= w.edge / d; }
  // floats up into the sky first, and over hills
  if (b.y < low) b.y = Math.min(low, b.y + (24 + speed) * dt);
  b.y = Math.min(SKY_TOP, b.y); b.vy = 0; b.ground = false; b.climb = null; b.low = false;
  return b.y > low - 1;
}

/** How low you are (or climbing onto something, which is standing up). */
export const LOW = { stand: 0, crouch: 1, slide: 2, climb: 3 } as const;
export const isLow = (low: number) => low === LOW.crouch || low === LOW.slide;
export interface Slide { dx: number; dz: number; v: number }
export const SLIDE_V = 11.5;
/** One moment of a slide: it slows down, except downhill. Returns false when it's over. */
export function slide(w: World, b: Body, s: Slide, mx: number, mz: number, jump: boolean, dt: number) {
  // you can lean it a little to the side
  s.dx += mx * dt * 1.2; s.dz += mz * dt * 1.2;
  const l = Math.hypot(s.dx, s.dz) || 1, x = b.x, y = b.y, z = b.z;
  s.dx /= l; s.dz /= l;
  step(w, b, s.dx, s.dz, jump, s.v, dt);
  const went = Math.hypot(b.x - x, b.z - z);
  s.v = Math.min(15, s.v - 8.5 * dt + (b.ground ? (y - b.y) * 2.6 : 0));
  return !jump && s.v > 3.4 && went > s.v * dt * 0.25;
}

/** How you're getting about: on a surfboard, dropping, under a parachute, on foot, or thrown up by the big wave. */
export const MODE = { surf: 0, dive: 1, glide: 2, foot: 3, fling: 4 } as const;
/** Parachutes open by themselves this close to the ground. */
export const GLIDE_AT = 24;
/** How hard the big wave throws you: up, and forward. */
export const FLING_UP = 62, FLING_ON = 26;

/**
 * In the air: thrown up by the wave, then floating down slowly under a parachute, or dropping without it. Returns the
 * mode you're in afterwards. (mx, mz) is where you're steering, or for a fling the way you're flying.
 */
export function fall(w: World, b: Body, mode: number, mx: number, mz: number, fast: boolean, dt: number): number {
  const sp = mode === MODE.fling ? FLING_ON : 15;
  const nx = b.x + mx * sp * dt, nz = b.z + mz * sp * dt;
  // the wave starts out past the edge, where you can only fly closer
  const d = Math.hypot(nx, nz);
  if (d > w.edge ? d < Math.hypot(b.x, b.z) : !w.blocked(nx, nz, b.y)) { b.x = nx; b.z = nz; }
  const f = w.floorAt(b.x, b.z, b.y);
  if (mode === MODE.fling) b.vy -= GRAV * dt;
  else b.vy += ((mode === MODE.dive ? (fast ? -34 : -22) : -5.5) - b.vy) * Math.min(1, dt * 3.5);
  b.y += b.vy * dt;
  if (b.y <= f) { b.y = f; b.vy = 0; b.ground = true; return MODE.foot; }
  b.ground = false;
  if (mode === MODE.fling) return b.vy < 0 ? MODE.glide : mode;
  return mode === MODE.dive && b.y - f < GLIDE_AT ? MODE.glide : mode;
}

/** Space in the air: let go of the parachute, or open it again. Too low down it stays open. */
export function chute(w: World, b: Body, mode: number): number {
  if (mode === MODE.dive) return MODE.glide;
  return mode === MODE.glide && b.y - w.floorAt(b.x, b.z, b.y) > GLIDE_AT + 3 ? MODE.dive : mode;
}

// ---------- the big wave everyone starts on ----------
/** Where the wave throws you (x, z), which way it's going (a unit direction), and when. */
export type Surf = [x: number, z: number, dx: number, dz: number, at: number];
export const SURF_SPEED = 13, SURF_WIDE = 72, WAVE_HALF = 125;
/** Where the surfers' line is at time t, and how high the wave under them is. */
export function surfAt(s: Surf, t: number) {
  const left = s[4] - t, k = Math.min(0, -left) * SURF_SPEED;
  // it swells slowly, then jumps up in the last couple of seconds
  const h = left > 0 ? 6 + 3 * smooth(9, 3, left) + 23 * smooth(2.6, 0, left) : 32 * (1 - smooth(0, 5, -left));
  // the line slides up the wave's face to its flat top before it jumps up
  const ahead = 15 - 13 * smooth(5.5, 2, left);
  return { x: s[0] + s[2] * k, z: s[1] + s[3] * k, yaw: Math.atan2(s[2], s[3]), h, ahead, crest: left > 0 ? k - ahead : -left * SURF_SPEED - 2 };
}
/** How high the wave is `on` meters in front of its top (behind is minus) and `off` meters along it. */
export function waveY(h: number, on: number, off: number) {
  const front = on > 0 ? Math.max(0, 1 - Math.max(0, on - 3) / 24) ** 2 : 0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, -on / 60));
  return h * front * (1 - smooth(WAVE_HALF * 0.6, WAVE_HALF, Math.abs(off)));
}
/** Where someone surfing `off` meters along the line is, at time t. */
export function surfer(s: Surf, off: number, t: number) {
  const c = surfAt(s, t);
  return { x: c.x - s[3] * off, y: waveY(c.h, c.ahead, off) + 0.25, z: c.z + s[2] * off, yaw: c.yaw };
}
/** How far along the line (x, z) is. */
export const surfOff = (s: Surf, x: number, z: number) => Math.max(-SURF_WIDE, Math.min(SURF_WIDE, (z - s[1]) * s[2] - (x - s[0]) * s[3]));
