// CTF field: Red's side on the left, Blue's on the right, mirrored so it's fair. Made from a seed, so every
// player builds the same field. Positions are in tiles; a tile's centre is (x + 0.5, y + 0.5).

export const GRASS = 0, WALL = 1, TREE = 2, BUSH = 3, ROCK = 4;
export const RED = 0, BLUE = 1;
export type Team = typeof RED | typeof BLUE;

export const W = 56, H = 32;
export const MID = W / 2;

export const isSolid = (t: number) => t === WALL || t === TREE || t === ROCK;

export interface Rect { x: number; y: number; w: number; h: number; }

export interface Field {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** Where each team's flag stands (and where you bring the enemy flag to score). */
  base: { x: number; y: number }[];
  /** Each team's jail, on its own side: enemies caught there go in it. */
  jail: Rect[];
  /** Where each team starts. */
  spawn: { x: number; y: number }[];
  /** Open tiles (for items and bots). */
  open: number[];
}

/** Which side of the field a spot is on. */
export const sideOf = (x: number): Team => (x < MID ? RED : BLUE);

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const tileAt = (m: Field, x: number, y: number) => {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return WALL;
  return m.tiles[ty * m.w + tx];
};

export const inRect = (r: Rect, x: number, y: number, pad = 0) => x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad;

export function makeField(seed: number): Field {
  for (let k = 0; k < 40; k++) {
    const f = tryField(seed + k * 7919);
    if (f) return f;
  }
  return tryField(0, true)!;
}

function tryField(seed: number, plain = false): Field | null {
  const R = rng(seed);
  const tiles = new Uint8Array(W * H);
  const base = [{ x: 5.5, y: H / 2 }, { x: W - 5.5, y: H / 2 }];
  const jail: Rect[] = [{ x: 2, y: H - 7, w: 5, h: 4 }, { x: W - 7, y: H - 7, w: 5, h: 4 }];
  const spawn = [{ x: 3.5, y: 7.5 }, { x: W - 3.5, y: 7.5 }];
  // keep these spots clear on the red half (mirrored to blue)
  const clear = (x: number, y: number) =>
    Math.hypot(x + 0.5 - base[0].x, y + 0.5 - base[0].y) < 3.2
    || inRect({ x: jail[0].x - 2, y: jail[0].y - 2, w: jail[0].w + 4, h: jail[0].h + 4 }, x + 0.5, y + 0.5)
    || Math.hypot(x + 0.5 - spawn[0].x, y + 0.5 - spawn[0].y) < 2.5
    || x >= MID - 2;
  const set = (x: number, y: number, t: number) => {
    if (x < 1 || y < 1 || x >= MID || y >= H - 1 || clear(x, y)) return;
    tiles[y * W + x] = t;
  };
  if (!plain) {
    // walls: short straight pieces
    for (let i = 0; i < 9; i++) {
      const x = 4 + Math.floor(R() * (MID - 7)), y = 2 + Math.floor(R() * (H - 4)), len = 2 + Math.floor(R() * 4);
      const across = R() < 0.5;
      for (let j = 0; j < len; j++) set(across ? x + j : x, across ? y : y + j, WALL);
    }
    // trees and rocks dotted around
    for (let i = 0; i < 18; i++) set(2 + Math.floor(R() * (MID - 4)), 1 + Math.floor(R() * (H - 2)), R() < 0.6 ? TREE : ROCK);
    // Tim's page: "on each side should be bushes to hide in"
    for (let i = 0; i < 7; i++) {
      const x = 3 + Math.floor(R() * (MID - 6)), y = 2 + Math.floor(R() * (H - 5));
      const bw = 2 + Math.floor(R() * 2), bh = 2 + Math.floor(R() * 2);
      for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) if (tiles[(y + yy) * W + x + xx] === GRASS) set(x + xx, y + yy, BUSH);
    }
  } else {
    for (const [x, y] of [[12, 6], [13, 6], [12, 7], [13, 7], [18, 22], [19, 22], [18, 23], [19, 23], [10, 14], [10, 15], [10, 16], [10, 17]]) set(x, y, BUSH);
  }
  // border
  for (let x = 0; x < W; x++) { tiles[x] = WALL; tiles[(H - 1) * W + x] = WALL; }
  for (let y = 0; y < H; y++) { tiles[y * W] = WALL; tiles[y * W + W - 1] = WALL; }
  // mirror red half onto blue
  for (let y = 0; y < H; y++) for (let x = 0; x < MID; x++) tiles[y * W + (W - 1 - x)] = tiles[y * W + x];

  const m: Field = { w: W, h: H, tiles, base, jail, spawn, open: [] };
  // everything important must be reachable from both spawns
  const reach = flood(m, spawn[0].x, spawn[0].y);
  const need = [base[0], base[1], spawn[1], { x: jail[0].x + 2.5, y: jail[0].y + 2 }, { x: jail[1].x + 2.5, y: jail[1].y + 2 }];
  if (need.some((p) => !reach[Math.floor(p.y) * W + Math.floor(p.x)])) return null;
  // pockets you can't walk into become rocks, so items and bots never end up stuck
  for (let i = 0; i < W * H; i++) {
    if (isSolid(tiles[i])) continue;
    if (!reach[i]) tiles[i] = ROCK;
    else if (tiles[i] === GRASS) m.open.push(i);
  }
  return m;
}

function flood(m: Field, sx: number, sy: number) {
  const seen = new Uint8Array(m.w * m.h);
  const start = Math.floor(sy) * m.w + Math.floor(sx);
  const q = [start];
  seen[start] = 1;
  while (q.length) {
    const i = q.pop()!;
    const x = i % m.w, y = (i / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const j = ny * m.w + nx;
      if (seen[j] || isSolid(m.tiles[j])) continue;
      seen[j] = 1;
      q.push(j);
    }
  }
  return seen;
}

/** Moves a circle of radius r, sliding along walls. */
export function move(m: Field, x: number, y: number, dx: number, dy: number, r: number) {
  const hits = (px: number, py: number) => {
    for (let ty = Math.floor(py - r); ty <= Math.floor(py + r); ty++) for (let tx = Math.floor(px - r); tx <= Math.floor(px + r); tx++) {
      if (!isSolid(tileAt(m, tx, ty))) continue;
      const nx = Math.max(tx, Math.min(px, tx + 1)), ny = Math.max(ty, Math.min(py, ty + 1));
      if ((px - nx) ** 2 + (py - ny) ** 2 < r * r) return true;
    }
    return false;
  };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps, sy = dy / steps;
    if (!hits(x + sx, y)) x += sx;
    if (!hits(x, y + sy)) y += sy;
  }
  return { x, y };
}

/** Keeps someone inside a jail. */
export function clampTo(r: Rect, x: number, y: number, pad: number) {
  return { x: Math.max(r.x + pad, Math.min(r.x + r.w - pad, x)), y: Math.max(r.y + pad, Math.min(r.y + r.h - pad, y)) };
}

/** Shortest walk between two tiles (for the bots). Returns tile centres, or null. */
export function path(m: Field, fx: number, fy: number, tx: number, ty: number): { x: number; y: number }[] | null {
  const Wd = m.w, start = Math.floor(fy) * Wd + Math.floor(fx), goal = Math.floor(ty) * Wd + Math.floor(tx);
  if (start === goal) return [];
  if (isSolid(m.tiles[goal])) return null;
  const prev = new Int32Array(Wd * m.h).fill(-1);
  prev[start] = start;
  const q = new Int32Array(Wd * m.h);
  let qh = 0, qt = 0;
  q[qt++] = start;
  while (qh < qt) {
    const i = q[qh++];
    if (i === goal) break;
    const x = i % Wd, y = (i / Wd) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= Wd || ny >= m.h) continue;
      const j = ny * Wd + nx;
      if (prev[j] !== -1 || isSolid(m.tiles[j])) continue;
      prev[j] = i;
      q[qt++] = j;
    }
  }
  if (prev[goal] === -1) return null;
  const out: { x: number; y: number }[] = [];
  for (let i = goal; i !== start; i = prev[i]) out.push({ x: (i % Wd) + 0.5, y: ((i / Wd) | 0) + 0.5 });
  return out.reverse();
}
