// Tanks maps. The battle arenas are 250 × 250 tiles of yellow floor (Tim's next page: "4x smaller") with a few big
// thick walls to hide behind ("less but bigger walls") and shapes to shoot for XP: triangles up to 20 sides. Everyone makes the same map from the same seed, so only the blocks that change go over the network.
// The space lobby is a small room with the Shop, Team and 1 Player portals, and a team room behind the Team portal.
import { ARENA_TILES, FFA, SHAPES, SHAPE_WEIGHTS, LOBBY, TEAMS, TOWER_CAP, TOWER_R, TS, type Zone } from './data';

export interface Portal { k: 'shop' | 'team' | 'ffa' | 'blue' | 'red' | 'back'; x: number; y: number; r: number; label: string; color: string }

export interface GameMap {
  zone: Zone; seed: number;
  /** Size in tiles. */
  w: number; h: number;
  walls: Uint8Array;
  /** Break blocks. hp <= 0 means broken (it comes back later). */
  bn: number; bx: Float32Array; by: Float32Array; bk: Uint8Array; bhp: Float32Array;
  grid: number[][]; gw: number; gh: number;
  portals: Portal[];
  /** Power towers (who owns them is in the host's sim). */
  towers: { x: number; y: number }[];
}

export const CELL = 400;

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blank(zone: Zone, seed: number, w: number, h: number): GameMap {
  const gw = Math.ceil((w * TS) / CELL), gh = Math.ceil((h * TS) / CELL);
  return {
    zone, seed, w, h, walls: new Uint8Array(w * h),
    bn: 0, bx: new Float32Array(0), by: new Float32Array(0), bk: new Uint8Array(0), bhp: new Float32Array(0),
    grid: Array.from({ length: gw * gh }, () => []), gw, gh, portals: [], towers: [],
  };
}

function border(m: GameMap) {
  for (let x = 0; x < m.w; x++) { m.walls[x] = 1; m.walls[(m.h - 1) * m.w + x] = 1; }
  for (let y = 0; y < m.h; y++) { m.walls[y * m.w] = 1; m.walls[y * m.w + m.w - 1] = 1; }
}

// ---------- the space lobby ----------
/** Tim: "all lobbies should be 2x bigger (to give more space)". It was 64 by 36. */
export const LOBBY_W = 92, LOBBY_H = 51;
/** The team room is behind this wall. */
export const LOBBY_WALL = 60;
export const LOBBY_SPAWN = { x: 28 * TS, y: 25 * TS };
export const TEAMROOM_SPAWN = { x: 76 * TS, y: 27 * TS };
/** The practice ring in the middle of space. You can shoot anywhere in space, but this is where people meet for it. */
export const LOBBY_RING = { x: 44 * TS, y: 25.5 * TS, r: 7 * TS };
const t = (n: number) => n * TS + TS / 2;

export function makeLobby(): GameMap {
  const m = blank(LOBBY, 1, LOBBY_W, LOBBY_H);
  border(m);
  for (let y = 0; y < LOBBY_H; y++) m.walls[y * LOBBY_W + LOBBY_WALL] = 1;
  m.portals = [
    { k: 'shop', x: t(8), y: t(25), r: 46, label: 'Shop', color: '#ffc107' },
    { k: 'ffa', x: t(50), y: t(9), r: 46, label: '1 Player', color: '#43d17a' },
    { k: 'team', x: t(50), y: t(41), r: 46, label: 'Team', color: '#b36bff' },
    { k: 'blue', x: t(67), y: t(13), r: 46, label: 'Blue', color: '#2f7df6' },
    { k: 'red', x: t(85), y: t(13), r: 46, label: 'Red', color: '#e8413c' },
    { k: 'back', x: t(76), y: t(42), r: 40, label: 'Back', color: '#9aa7c7' },
  ];
  return m;
}

// ---------- the arenas ----------
export function makeArena(zone: Zone, seed: number): GameMap {
  const N = ARENA_TILES;
  const m = blank(zone, seed, N, N);
  const r = rng(seed);
  border(m);
  const set = (x: number, y: number) => { if (x > 0 && y > 0 && x < N - 1 && y < N - 1) m.walls[y * N + x] = 1; };
  // Tim's sketch: lots of little walls become a few big thick ones (bars, L shapes, 7 shapes, plus signs and big blocks)
  const rect = (x: number, y: number, w: number, h: number) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy); };
  const mid = N / 2;
  const pieces = Math.round((N * N) / 520);
  for (let i = 0; i < pieces; i++) {
    const x = 4 + Math.floor(r() * (N - 36)), y = 4 + Math.floor(r() * (N - 36));
    // keep the middle (where 1 Player starts) a little open
    if (Math.abs(x + 8 - mid) < 14 && Math.abs(y + 8 - mid) < 14) continue;
    const th = 3 + Math.floor(r() * 3), len = 12 + Math.floor(r() * 18), kind = r();
    if (kind < 0.25) rect(x, y, len, th);
    else if (kind < 0.5) rect(x, y, th, len);
    else if (kind < 0.7) { rect(x, y, len, th); rect(x, y, th, Math.round(len * 0.7)); } // L
    else if (kind < 0.85) { rect(x, y, len, th); rect(x + len - th, y, th, len); } // 7
    else if (kind < 0.93) { const c = Math.floor(len / 2); rect(x, y + c - 1, len, th); rect(x + c - 1, y, th, len); } // plus
    else rect(x, y, 6 + Math.floor(r() * 5), 6 + Math.floor(r() * 5)); // a big block
  }
  // power towers, each in a clearing: 1 Player has one in the middle and four around it, Team has three down the middle
  const spots = zone === TEAMS ? [[0.5, 0.2], [0.5, 0.5], [0.5, 0.8]] : [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  const open = Math.ceil(TOWER_CAP / TS) + 2;
  for (const [fx, fy] of spots) {
    const tx = Math.round(fx * N), ty = Math.round(fy * N);
    m.towers.push({ x: tx * TS, y: ty * TS });
    for (let y = ty - open; y < ty + open; y++) for (let x = tx - open; x < tx + open; x++) if (Math.hypot(x + 0.5 - tx, y + 0.5 - ty) < open) m.walls[y * N + x] = 0;
  }
  // shapes: lots of triangles, fewer squares, … very few 20-sided ones
  const n = Math.round((N * N) * 0.03);
  const total = SHAPE_WEIGHTS.reduce((t, w) => t + w, 0);
  const pick = () => { let q = r() * total; for (let k = 0; k < SHAPE_WEIGHTS.length; k++) { q -= SHAPE_WEIGHTS[k]; if (q <= 0) return k; } return 0; };
  const bx = new Float32Array(n), by = new Float32Array(n), bk = new Uint8Array(n);
  let c = 0;
  for (let i = 0; i < n * 3 && c < n; i++) {
    const tx = 3 + Math.floor(r() * (N - 6)), ty = 3 + Math.floor(r() * (N - 6));
    const kind = pick();
    const rad = Math.ceil(SHAPES[kind].size / 2 / TS) + 1;
    let clear = true;
    for (let dy = -rad; dy <= rad && clear; dy++) for (let dx = -rad; dx <= rad; dx++) if (m.walls[(ty + dy) * N + tx + dx]) { clear = false; break; }
    if (!clear || m.towers.some((q) => Math.hypot(q.x - tx * TS, q.y - ty * TS) < TOWER_CAP)) continue;
    bx[c] = tx * TS + TS / 2; by[c] = ty * TS + TS / 2; bk[c] = kind;
    c++;
  }
  m.bn = c; m.bx = bx.slice(0, c); m.by = by.slice(0, c); m.bk = bk.slice(0, c);
  m.bhp = new Float32Array(c);
  for (let i = 0; i < c; i++) {
    m.bhp[i] = SHAPES[m.bk[i]].hp;
    m.grid[cellOf(m, m.bx[i], m.by[i])].push(i);
  }
  return m;
}

export const makeMap = (zone: Zone, seed: number) => (zone === LOBBY ? makeLobby() : makeArena(zone, seed));
export const isArena = (z: Zone) => z === FFA || z === TEAMS;

function cellOf(m: GameMap, x: number, y: number) {
  const cx = Math.max(0, Math.min(m.gw - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(m.gh - 1, Math.floor(y / CELL)));
  return cy * m.gw + cx;
}

/** Calls fn for every unbroken block whose cell is within `rad` of (x, y). */
export function blocksNear(m: GameMap, x: number, y: number, rad: number, fn: (i: number) => void) {
  if (!m.bn) return;
  const x0 = Math.max(0, Math.floor((x - rad) / CELL)), x1 = Math.min(m.gw - 1, Math.floor((x + rad) / CELL));
  const y0 = Math.max(0, Math.floor((y - rad) / CELL)), y1 = Math.min(m.gh - 1, Math.floor((y + rad) / CELL));
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) for (const i of m.grid[cy * m.gw + cx]) if (m.bhp[i] > 0) fn(i);
}

export const solidAt = (m: GameMap, tx: number, ty: number) => tx < 0 || ty < 0 || tx >= m.w || ty >= m.h || m.walls[ty * m.w + tx] === 1;

export function hitsWall(m: GameMap, x: number, y: number, r: number) {
  const x0 = Math.floor((x - r) / TS), x1 = Math.floor((x + r) / TS), y0 = Math.floor((y - r) / TS), y1 = Math.floor((y + r) / TS);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solidAt(m, tx, ty)) continue;
    const nx = Math.max(tx * TS, Math.min(x, tx * TS + TS)), ny = Math.max(ty * TS, Math.min(y, ty * TS + TS));
    if ((nx - x) ** 2 + (ny - y) ** 2 < r * r) return true;
  }
  return false;
}

/** Moves a tank, sliding along walls and pushed out of blocks. */
export function move(m: GameMap, x: number, y: number, dx: number, dy: number, r: number) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 8));
  for (let s = 0; s < steps; s++) {
    const nx = x + dx / steps;
    if (!hitsWall(m, nx, y, r)) x = nx;
    const ny = y + dy / steps;
    if (!hitsWall(m, x, ny, r)) y = ny;
  }
  blocksNear(m, x, y, r + 40, (i) => {
    const half = SHAPES[m.bk[i]].size / 2;
    const ddx = x - m.bx[i], ddy = y - m.by[i], d = Math.hypot(ddx, ddy), min = r + half * 0.9;
    if (d < min && d > 0.001) {
      const px = x + (ddx / d) * (min - d), py = y + (ddy / d) * (min - d);
      if (!hitsWall(m, px, py, r)) { x = px; y = py; }
    }
  });
  for (const q of m.towers) {
    const ddx = x - q.x, ddy = y - q.y, d = Math.hypot(ddx, ddy), min = r + TOWER_R;
    if (d < min && d > 0.001) { x = q.x + (ddx / d) * min; y = q.y + (ddy / d) * min; }
  }
  return { x, y };
}

/** A straight line with no wall in the way. */
export function clearLine(m: GameMap, x: number, y: number, x2: number, y2: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(x2 - x, y2 - y) / 10));
  for (let i = 1; i < n; i++) if (solidAt(m, Math.floor((x + ((x2 - x) * i) / n) / TS), Math.floor((y + ((y2 - y) * i) / n) / TS))) return false;
  return true;
}

/** A clear spot near (cx, cy), up to `spread` away. */
export function findSpawn(m: GameMap, cx: number, cy: number, spread: number, rand = Math.random) {
  for (let i = 0; i < 200; i++) {
    const x = cx + (rand() * 2 - 1) * spread, y = cy + (rand() * 2 - 1) * spread;
    if (x < 40 || y < 40 || x > m.w * TS - 40 || y > m.h * TS - 40 || hitsWall(m, x, y, 34)) continue;
    let free = !m.towers.some((q) => Math.hypot(q.x - x, q.y - y) < TOWER_CAP);
    blocksNear(m, x, y, 80, (b) => { if (Math.hypot(m.bx[b] - x, m.by[b] - y) < 50) free = false; });
    if (free) return { x, y };
  }
  return { x: cx, y: cy };
}

/** Where each side starts (world units). 1 Player starts anywhere near the middle. */
export function spawnArea(zone: Zone, team: number) {
  const mid = (ARENA_TILES * TS) / 2;
  if (zone === TEAMS) return { x: mid + (team === 0 ? -1 : 1) * mid * 0.6, y: mid, spread: mid * 0.3 };
  return { x: mid, y: mid, spread: mid * 0.85 };
}
