// Doomvault: makes a brand new random dungeon floor every time.
// Rooms are dropped at random spots, joined into one tree by corridors, then
// a few extra corridors make loops so you can run circles around monsters.

export const TILE = 32;
export const WALL = 0;
export const FLOOR = 1;

export type RoomKind = 'start' | 'fight' | 'stairs' | 'treasure' | 'shop' | 'fountain' | 'boss';

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: RoomKind;
  cleared: boolean;
  entered: boolean;
}

export interface Dungeon {
  w: number;
  h: number;
  tiles: Uint8Array;
  seen: Uint8Array; // minimap memory
  rooms: Room[];
  start: { x: number; y: number };
  stairs: { x: number; y: number };
}

/** Friends who play together dig the same floor, so the rooms can come from a shared seed. */
let rand: () => number = Math.random;
const ri = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));

export const roomCenter = (r: Room) => ({ x: (r.x + r.w / 2) * TILE, y: (r.y + r.h / 2) * TILE });

export function isWall(d: Dungeon, tx: number, ty: number) {
  if (tx < 0 || ty < 0 || tx >= d.w || ty >= d.h) return true;
  return d.tiles[ty * d.w + tx] === WALL;
}

function carve(d: Dungeon, x: number, y: number, w: number, h: number) {
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) if (i > 0 && j > 0 && i < d.w - 1 && j < d.h - 1) d.tiles[j * d.w + i] = FLOOR;
}

function corridor(d: Dungeon, a: Room, b: Room) {
  const ax = Math.floor(a.x + a.w / 2), ay = Math.floor(a.y + a.h / 2);
  const bx = Math.floor(b.x + b.w / 2), by = Math.floor(b.y + b.h / 2);
  const wide = rand() < 0.5 ? 2 : 3;
  if (rand() < 0.5) {
    carve(d, Math.min(ax, bx), ay - 1, Math.abs(ax - bx) + wide, wide);
    carve(d, bx - 1, Math.min(ay, by) - 1, wide, Math.abs(ay - by) + wide);
  } else {
    carve(d, ax - 1, Math.min(ay, by) - 1, wide, Math.abs(ay - by) + wide);
    carve(d, Math.min(ax, bx), by - 1, Math.abs(ax - bx) + wide, wide);
  }
}

const overlaps = (a: Room, b: Room, pad: number) =>
  a.x - pad < b.x + b.w && a.x + a.w + pad > b.x && a.y - pad < b.y + b.h && a.y + a.h + pad > b.y;

export function makeDungeon(floor: number, boss: boolean, shop: boolean, from: () => number = Math.random): Dungeon {
  rand = from;
  if (boss) return makeBossFloor();
  const w = 64 + Math.min(floor, 8) * 3;
  const h = 48 + Math.min(floor, 8) * 2;
  const d: Dungeon = { w, h, tiles: new Uint8Array(w * h), seen: new Uint8Array(w * h), rooms: [], start: { x: 0, y: 0 }, stairs: { x: 0, y: 0 } };
  const want = 9 + Math.min(floor, 6);
  for (let tries = 0; tries < 400 && d.rooms.length < want; tries++) {
    const r: Room = { x: ri(2, w - 16), y: ri(2, h - 13), w: ri(7, 14), h: ri(6, 11), kind: 'fight', cleared: false, entered: false };
    if (r.x + r.w >= w - 1 || r.y + r.h >= h - 1) continue;
    if (d.rooms.some((o) => overlaps(r, o, 3))) continue;
    d.rooms.push(r);
  }
  for (const r of d.rooms) carve(d, r.x, r.y, r.w, r.h);
  // join each room to the closest room already joined (a tree), then add a couple of loops
  const joined = [d.rooms[0]];
  const rest = d.rooms.slice(1);
  while (rest.length) {
    let best = 0, bestJ = joined[0], bestD = Infinity;
    rest.forEach((r, i) => {
      for (const j of joined) {
        const dd = Math.hypot(r.x - j.x, r.y - j.y);
        if (dd < bestD) { bestD = dd; best = i; bestJ = j; }
      }
    });
    const r = rest.splice(best, 1)[0];
    corridor(d, bestJ, r);
    joined.push(r);
  }
  for (let i = 0; i < 2; i++) corridor(d, d.rooms[ri(0, d.rooms.length - 1)], d.rooms[ri(0, d.rooms.length - 1)]);

  // the start room is the first; the stairs go in the room farthest away (by walking)
  const start = d.rooms[0];
  start.kind = 'start';
  start.cleared = true;
  const sc = { x: Math.floor(start.x + start.w / 2), y: Math.floor(start.y + start.h / 2) };
  const dist = bfs(d, sc.x, sc.y);
  let far = d.rooms[1], farD = -1;
  for (const r of d.rooms.slice(1)) {
    const dd = dist[Math.floor(r.y + r.h / 2) * w + Math.floor(r.x + r.w / 2)];
    if (dd > farD) { farD = dd; far = r; }
  }
  far.kind = 'stairs';
  const others = d.rooms.filter((r) => r.kind === 'fight');
  shuffleInPlace(others);
  if (shop && others.length) { const r = others.pop()!; r.kind = 'shop'; r.cleared = true; }
  if (others.length > 3) others.pop()!.kind = 'treasure';
  if (rand() < 0.45 && others.length > 3) { const r = others.pop()!; r.kind = 'fountain'; r.cleared = true; }
  d.start = { x: (sc.x + 0.5) * TILE, y: (sc.y + 0.5) * TILE };
  d.stairs = { x: (Math.floor(far.x + far.w / 2) + 0.5) * TILE, y: (Math.floor(far.y + far.h / 2) + 0.5) * TILE };
  return d;
}

function makeBossFloor(): Dungeon {
  const w = 44, h = 50;
  const d: Dungeon = { w, h, tiles: new Uint8Array(w * h), seen: new Uint8Array(w * h), rooms: [], start: { x: 0, y: 0 }, stairs: { x: 0, y: 0 } };
  const start: Room = { x: 17, y: 39, w: 10, h: 8, kind: 'start', cleared: true, entered: true };
  const arena: Room = { x: 6, y: 5, w: 32, h: 26, kind: 'boss', cleared: false, entered: false };
  d.rooms.push(start, arena);
  carve(d, start.x, start.y, start.w, start.h);
  carve(d, arena.x, arena.y, arena.w, arena.h);
  carve(d, 20, 30, 4, 10);
  // pillars to hide behind
  for (const [px, py] of [[12, 11], [30, 11], [12, 23], [30, 23]]) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) d.tiles[(py + j) * w + px + i] = WALL;
  d.start = { x: 22 * TILE, y: 43 * TILE };
  d.stairs = { x: 22 * TILE, y: 12 * TILE };
  return d;
}

function shuffleInPlace<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}

/** Walking distance (in tiles) from one tile to every other tile. Unreached tiles stay at 65535. */
export function bfs(d: Dungeon, sx: number, sy: number, maxSteps = 1e9): Uint16Array {
  const out = new Uint16Array(d.w * d.h).fill(65535);
  if (isWall(d, sx, sy)) return out;
  const q = new Int32Array(d.w * d.h);
  let head = 0, tail = 0;
  q[tail++] = sy * d.w + sx;
  out[sy * d.w + sx] = 0;
  while (head < tail) {
    const c = q[head++];
    const cd = out[c];
    if (cd >= maxSteps) continue;
    const cx = c % d.w, cy = (c / d.w) | 0;
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (isWall(d, nx, ny)) continue;
      const n = ny * d.w + nx;
      if (out[n] !== 65535) continue;
      out[n] = cd + 1;
      q[tail++] = n;
    }
  }
  return out;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function roomAt(d: Dungeon, x: number, y: number): Room | undefined {
  const tx = x / TILE, ty = y / TILE;
  return d.rooms.find((r) => tx >= r.x && tx < r.x + r.w && ty >= r.y && ty < r.y + r.h);
}

/** True if a straight line between two points doesn't cross a wall. */
export function lineClear(d: Dungeon, x0: number, y0: number, x1: number, y1: number) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(dist / (TILE / 3));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isWall(d, Math.floor((x0 + (x1 - x0) * t) / TILE), Math.floor((y0 + (y1 - y0) * t) / TILE))) return false;
  }
  return true;
}
