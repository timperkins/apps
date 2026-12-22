// The haunted house: a grid of tiles. Everyone plays the same house; the seed only moves the candy.

export const T = 40; // world units per tile

/**
 * # wall   . floor
 * Hiding spots (block walking; one hider each): W wardrobe, B bed, C chest, U curtain, R barrel
 * Furniture you can't hide in: S bookshelf, T table, O plant, P piano
 * k hider start, g ghost start (both floor)
 */
const PLAN = [
  '####################################',
  '#SSSSS....#..........#.W.......W...#',
  '#.........#.CTT....C.#.....BB......#',
  '#..T...U..#..TT......#.....BB....C.#',
  '#..T......#..........#.............#',
  '#.........#.O......O.#U.......U....#',
  '#C...SSS..#..........#.............#',
  '#.........#....C.....#..W....C.....#',
  '####..########..##########..########',
  '#....k.......k..........k....k.....#',
  '#..O..........TTTTTT.........O.....#',
  '#.............TTTTTT...............#',
  '#..k....C.....................C..k.#',
  '#.............g..g..g..............#',
  '#..U......k.............k...U......#',
  '#####..#######..#######..######..###',
  '#.........#.....#.......#..........#',
  '#..BB.....#.C...#..C....#.RR..R..R.#',
  '#..BB..W..#.....#.......#..........#',
  '#.........#..U..#...P...#.R..RR....#',
  '#W........#.....#.......#..........#',
  '#......C..#.R...#.W...U.#...R....W.#',
  '#U........#.....#.......#..........#',
  '####################################',
];

export const ROOMS: { name: string; x0: number; y0: number; x1: number; y1: number }[] = [
  { name: 'Library', x0: 1, y0: 1, x1: 9, y1: 7 },
  { name: 'Kitchen', x0: 11, y0: 1, x1: 20, y1: 7 },
  { name: 'Big Bedroom', x0: 22, y0: 1, x1: 34, y1: 7 },
  { name: 'Great Hall', x0: 1, y0: 9, x1: 34, y1: 14 },
  { name: 'Nursery', x0: 1, y0: 16, x1: 9, y1: 22 },
  { name: 'Bathroom', x0: 11, y0: 16, x1: 15, y1: 22 },
  { name: 'Music Room', x0: 17, y0: 16, x1: 23, y1: 22 },
  { name: 'Cellar', x0: 25, y0: 16, x1: 34, y1: 22 },
];

export const W = PLAN[0].length;
export const H = PLAN.length;
export const HIDE = 'WBCUR';
export const PX_W = W * T;
export const PX_H = H * T;

export interface Spot {
  i: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  kind: string;
}

export const tiles: string[] = [];
export const spots: Spot[] = [];
export const kidStarts: [number, number][] = [];
export const ghostStarts: [number, number][] = [];
const spotAt = new Map<number, number>();

for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    let c = PLAN[y][x];
    if (c === 'k' || c === 'g') {
      (c === 'k' ? kidStarts : ghostStarts).push([(x + 0.5) * T, (y + 0.5) * T]);
      c = '.';
    }
    tiles.push(c);
    if (HIDE.includes(c)) {
      spotAt.set(y * W + x, spots.length);
      spots.push({ i: spots.length, tx: x, ty: y, x: (x + 0.5) * T, y: (y + 0.5) * T, kind: c });
    }
  }

export const tile = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= W || ty >= H ? '#' : tiles[ty * W + tx]);
export const solid = (tx: number, ty: number) => tile(tx, ty) !== '.';
export const spotIndexAt = (tx: number, ty: number) => spotAt.get(ty * W + tx) ?? -1;

export function roomAt(x: number, y: number): string {
  const tx = Math.floor(x / T),
    ty = Math.floor(y / T);
  for (const r of ROOMS) if (tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1) return r.name;
  return 'Hallway';
}

/** Moves a circle of radius r from (x, y) by (dx, dy), sliding along walls and furniture. */
export function move(x: number, y: number, dx: number, dy: number, r: number): [number, number] {
  const nx = x + dx;
  if (!hits(nx, y, r)) x = nx;
  const ny = y + dy;
  if (!hits(x, ny, r)) y = ny;
  return [x, y];
}

function hits(x: number, y: number, r: number): boolean {
  const x0 = Math.floor((x - r) / T),
    x1 = Math.floor((x + r) / T),
    y0 = Math.floor((y - r) / T),
    y1 = Math.floor((y + r) / T);
  for (let ty = y0; ty <= y1; ty++)
    for (let tx = x0; tx <= x1; tx++) {
      if (!solid(tx, ty)) continue;
      // circle vs tile box
      const cx = Math.max(tx * T, Math.min(x, (tx + 1) * T)),
        cy = Math.max(ty * T, Math.min(y, (ty + 1) * T));
      if ((cx - x) ** 2 + (cy - y) ** 2 < r * r) return true;
    }
  return false;
}

/** The floor tile next to a hiding spot that's nearest to (x, y), as a point. */
export function besideSpot(s: Spot, x = s.x, y = s.y): [number, number] {
  let best: [number, number] = [s.x, s.y + T],
    bd = Infinity;
  for (const [dx, dy] of [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    if (solid(s.tx + dx, s.ty + dy)) continue;
    const px = (s.tx + dx + 0.5) * T,
      py = (s.ty + dy + 0.5) * T,
      d = (px - x) ** 2 + (py - y) ** 2;
    if (d < bd) {
      bd = d;
      best = [px, py];
    }
  }
  return best;
}

/** Floor tiles, for placing candy. */
export const floorTiles: [number, number][] = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (tiles[y * W + x] === '.') floorTiles.push([x, y]);

/**
 * Shortest walk on the grid from one point to a tile, as a list of tile centres (4-way moves).
 * The goal may be a hiding spot: the path then ends on the floor beside it.
 */
export function path(fx: number, fy: number, gx: number, gy: number): [number, number][] {
  const sx = Math.floor(fx / T),
    sy = Math.floor(fy / T);
  const goalIsSolid = solid(gx, gy);
  const prev = new Int32Array(W * H).fill(-1);
  const start = sy * W + sx;
  prev[start] = start;
  const q = [start];
  let end = -1;
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi],
      cx = c % W,
      cy = (c / W) | 0;
    if ((cx === gx && cy === gy) || (goalIsSolid && Math.abs(cx - gx) + Math.abs(cy - gy) === 1)) {
      end = c;
      break;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = cx + dx,
        ny = cy + dy;
      if (solid(nx, ny)) continue;
      const n = ny * W + nx;
      if (prev[n] >= 0) continue;
      prev[n] = c;
      q.push(n);
    }
  }
  if (end < 0) return [];
  const out: [number, number][] = [];
  for (let c = end; c !== start; c = prev[c]) out.push([((c % W) + 0.5) * T, (((c / W) | 0) + 0.5) * T]);
  return out.reverse();
}

/** True if nothing solid (walls; not low furniture) blocks the straight line between two points. */
export function canSee(x0: number, y0: number, x1: number, y1: number): boolean {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / (T / 4));
  for (let i = 1; i < steps; i++) {
    const x = x0 + ((x1 - x0) * i) / steps,
      y = y0 + ((y1 - y0) * i) / steps;
    if (tile(Math.floor(x / T), Math.floor(y / T)) === '#') return false;
  }
  return true;
}
