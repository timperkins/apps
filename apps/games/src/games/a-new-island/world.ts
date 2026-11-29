// The island: a tile map with villages, friendly camps, Dragon Knight camps, forests and the
// colosseum (the fight zone) at the center. Everything is generated from a fixed seed, so the
// island is the same every time and saves only need to store progress, not the map.

export const T = 32; // tile size in pixels
export const W = 200;
export const H = 200;
export const CX = 100; // island center, in tiles
export const CY = 100;

export const DEEP = 0, SHALLOW = 1, SAND = 2, GRASS = 3, FOREST = 4, PATH = 5, STONE = 6, WALL = 7, DIRT = 8, PLAZA = 9, ROCK = 10;

// colosseum radii in tiles
export const ARENA_IN = 16;
export const ARENA_OUT = 19;

export type PlaceKind = 'village' | 'camp' | 'dk' | 'beacon' | 'spot' | 'crash';
export interface Place {
  id: string;
  name: string;
  kind: PlaceKind;
  tx: number;
  ty: number;
  r: number; // clearing radius in tiles
}

export interface Tree {
  tx: number;
  ty: number;
  kind: number; // 0 round, 1 pine
  alive: boolean;
}

export interface Box {
  x: number; // pixels
  y: number;
  w: number;
  h: number;
  kind: 'hut' | 'tent' | 'dktent' | 'fire' | 'cage' | 'beacon' | 'banner' | 'lighthouse' | 'stone' | 'wreck' | 'chest';
  color: string;
  place: string;
}

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number, cell: number) {
  const r = rng(seed);
  const n = Math.ceil(W / cell) + 2;
  const g = new Float32Array(n * n);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x: number, y: number) => {
    const fx = x / cell, fy = y / cell;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const ax = fx - ix, ay = fy - iy;
    const sx = ax * ax * (3 - 2 * ax), sy = ay * ay * (3 - 2 * ay);
    const v = (i: number, j: number) => g[(Math.max(0, Math.min(n - 1, j))) * n + Math.max(0, Math.min(n - 1, i))];
    const a = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * sx;
    const b = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * sx;
    return a + (b - a) * sy;
  };
}

// The maze that rises south of the colosseum after all 10 quests (from Tim's sketch).
// '#' wall, '.' floor, 'S' start, 'C' chest, 'K' Dragon Knight, 'E' the end.
// Odd columns/rows are 2-tile corridors, even ones are 1-tile walls, so it is 28 x 19 tiles.
export const MAZE = [
  '###################',
  '#.K.....#.....K...#',
  '#.#####.#.#######.#',
  '#.#...#...#.....#.#',
  '#.#.#.#####.###.#.#',
  '#.#.#...K...#K#.#.#',
  '#K#.#####.#.#.#.#.#',
  '#.#...#.#E#.#.#.#.#',
  '#.###.#.###.#.#.#K#',
  '#...#.#K....#...#.#',
  '###.#.#######.###.#',
  '#...#.K..SC.#..K..#',
  '#########.#########',
];
export const MAZE_W = 28;
export const MAZE_H = 19;
export const MAZE_X0 = CX - 13; // left tile
export const MAZE_Y0 = CY + ARENA_OUT + 5; // top tile
const mz = (i: number) => Math.floor(i / 2) * 3 + (i % 2 ? 1 : 0);
const mzs = (i: number) => (i % 2 ? 2 : 1);
/** Pixel rectangle of one cell of the maze sketch. */
export function mazeCell(cx: number, cy: number) {
  return { x: (MAZE_X0 + mz(cx)) * T, y: (MAZE_Y0 + mz(cy)) * T, w: mzs(cx) * T, h: mzs(cy) * T };
}
export function mazeSpots(ch: string) {
  const out: { x: number; y: number }[] = [];
  MAZE.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== ch) return;
    const r = mazeCell(x, y);
    out.push({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
  }));
  return out;
}
export function inMazeRect(px: number, py: number, margin = 0) {
  return px >= (MAZE_X0 - margin) * T && px < (MAZE_X0 + MAZE_W + margin) * T && py >= (MAZE_Y0 - margin) * T && py < (MAZE_Y0 + MAZE_H + margin) * T;
}
/** Wall tiles of the maze, in tile coordinates. */
export function mazeWalls() {
  const out: { tx: number; ty: number }[] = [];
  MAZE.forEach((row, y) => [...row].forEach((c, x) => {
    if (c !== '#') return;
    for (let oy = 0; oy < mzs(y); oy++) for (let ox = 0; ox < mzs(x); ox++) out.push({ tx: MAZE_X0 + mz(x) + ox, ty: MAZE_Y0 + mz(y) + oy });
  }));
  return out;
}

export const PLACES: Place[] = [
  { id: 'fernhollow', name: 'Fernhollow', kind: 'village', tx: 60, ty: 62, r: 9 },
  { id: 'saltmeadow', name: 'Saltmeadow', kind: 'village', tx: 145, ty: 66, r: 9 },
  { id: 'brookend', name: 'Brookend', kind: 'village', tx: 56, ty: 140, r: 9 },
  { id: 'highcairn', name: 'Highcairn', kind: 'village', tx: 147, ty: 138, r: 9 },
  { id: 'tinker', name: "Tinker's Camp", kind: 'camp', tx: 100, ty: 148, r: 5 },
  { id: 'hunter', name: "Hunter's Camp", kind: 'camp', tx: 100, ty: 62, r: 5 },
  { id: 'redhelm', name: 'Redhelm Fort', kind: 'dk', tx: 100, ty: 30, r: 7 },
  { id: 'ashen', name: 'Ashen Camp', kind: 'dk', tx: 167, ty: 100, r: 6 },
  { id: 'cinder', name: 'Cinder Camp', kind: 'dk', tx: 128, ty: 168, r: 6 },
  { id: 'blackthorn', name: 'Blackthorn Camp', kind: 'dk', tx: 30, ty: 108, r: 6 },
  { id: 'gloomwood', name: 'Gloomwood Camp', kind: 'dk', tx: 128, ty: 38, r: 6 },
  { id: 'mirefen', name: 'Mirefen Camp', kind: 'dk', tx: 66, ty: 100, r: 6 },
  { id: 'beacon1', name: 'West Watchfire', kind: 'beacon', tx: 38, ty: 80, r: 3 },
  { id: 'beacon2', name: 'East Watchfire', kind: 'beacon', tx: 164, ty: 124, r: 3 },
  { id: 'beacon3', name: 'South Watchfire', kind: 'beacon', tx: 84, ty: 172, r: 3 },
  { id: 'glimmer', name: 'Glimmer Woods', kind: 'spot', tx: 130, ty: 116, r: 0 },
];

export class World {
  tiles = new Uint8Array(W * H);
  solid = new Uint8Array(W * H);
  trees: Tree[] = [];
  treeAt = new Int32Array(W * H).fill(-1);
  boxes: Box[] = [];
  places = PLACES.map((p) => ({ ...p }));
  coast: (a: number) => number;
  crash = { px: 0, py: 0, shipX: 0, shipY: 0 };
  lighthouse = { px: 0, py: 0 };

  constructor() {
    const r = rng(20261128);
    const n1 = makeNoise(11, 9);
    const n2 = makeNoise(12, 4);
    const nf = makeNoise(13, 7);
    const coast = (a: number) => 84 + 5 * Math.sin(3 * a + 1) + 3 * Math.sin(5 * a + 2) + 2 * Math.sin(9 * a);
    this.coast = coast;

    // ground
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x - CX, dy = y - CY;
        const d = Math.hypot(dx, dy);
        const R = coast(Math.atan2(dy, dx)) + (n1(x, y) - 0.5) * 6;
        let t = DEEP;
        if (d < R - 4) t = GRASS;
        else if (d < R) t = SAND;
        else if (d < R + 4) t = SHALLOW;
        if (t === GRASS && nf(x, y) > 0.56) t = FOREST;
        this.tiles[y * W + x] = t;
      }

    // crash site on the south beach
    {
      const a = Math.PI / 2;
      let rr = 60;
      while (rr < 99 && this.tile(CX + Math.round(Math.cos(a) * rr), CY + Math.round(Math.sin(a) * rr)) !== SHALLOW) rr++;
      const sy = CY + rr + 1;
      this.crash = { px: CX * T + 16, py: (sy - 6) * T, shipX: CX * T + 16, shipY: sy * T + 8 };
      this.places.push({ id: 'crash', name: 'Shipwreck Beach', kind: 'crash', tx: CX, ty: sy - 6, r: 5 });
    }
    // lighthouse on the north-west coast
    {
      const a = -2.25;
      const rr = coast(a) - 6;
      const tx = Math.round(CX + Math.cos(a) * rr), ty = Math.round(CY + Math.sin(a) * rr);
      this.lighthouse = { px: tx * T + 16, py: ty * T + 16 };
      this.places.push({ id: 'lighthouse', name: 'Old Lighthouse', kind: 'spot', tx, ty, r: 4 });
    }

    // paths: from the crash to the colosseum, and from the colosseum to every village and camp
    const pathTo = (ax: number, ay: number, bx: number, by: number) => {
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 2);
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const wob = Math.sin(f * Math.PI) * (n2(ax + f * 40, ay + f * 40) - 0.5) * 10;
        const nx = -(by - ay), ny = bx - ax;
        const nl = Math.hypot(nx, ny) || 1;
        const x = ax + (bx - ax) * f + (nx / nl) * wob, y = ay + (by - ay) * f + (ny / nl) * wob;
        for (let oy = -1; oy <= 0; oy++)
          for (let ox = -1; ox <= 0; ox++) {
            const tx = Math.round(x + ox), ty = Math.round(y + oy);
            const t = this.tile(tx, ty);
            if (t === GRASS || t === FOREST || t === SAND) this.tiles[ty * W + tx] = PATH;
          }
      }
    };
    const cr = this.places.find((p) => p.id === 'crash')!;
    pathTo(cr.tx, cr.ty, CX, CY + ARENA_OUT + 3);
    for (const p of this.places) if (p.kind === 'village' || p.kind === 'camp' || p.id === 'lighthouse') pathTo(CX, CY, p.tx, p.ty);
    pathTo(56, 140, 100, 148);
    pathTo(147, 138, 100, 148);
    pathTo(60, 62, 100, 62);
    pathTo(145, 66, 100, 62);

    // clearings
    for (const p of this.places) {
      if (!p.r) continue;
      const fill = p.kind === 'village' ? PLAZA : p.kind === 'dk' || p.kind === 'camp' ? DIRT : p.kind === 'beacon' ? PLAZA : -1;
      for (let y = -p.r - 2; y <= p.r + 2; y++)
        for (let x = -p.r - 2; x <= p.r + 2; x++) {
          const d = Math.hypot(x, y);
          const tx = p.tx + x, ty = p.ty + y;
          const t = this.tile(tx, ty);
          if (t === DEEP || t === SHALLOW) continue;
          if (d <= p.r && fill >= 0) this.tiles[ty * W + tx] = fill;
          else if (d <= p.r + 2 && t === FOREST) this.tiles[ty * W + tx] = GRASS;
        }
    }

    // the colosseum
    for (let y = -ARENA_OUT - 5; y <= ARENA_OUT + 5; y++)
      for (let x = -ARENA_OUT - 5; x <= ARENA_OUT + 5; x++) {
        const d = Math.hypot(x, y);
        const i = (CY + y) * W + CX + x;
        if (d < ARENA_IN) this.tiles[i] = STONE;
        else if (d < ARENA_OUT) this.tiles[i] = Math.abs(x) <= 1 && y > 0 ? STONE : WALL;
        else if (d < ARENA_OUT + 4) this.tiles[i] = PLAZA;
      }

    // solids from tiles
    for (let i = 0; i < W * H; i++) {
      const t = this.tiles[i];
      if (t === DEEP || t === SHALLOW || t === WALL) this.solid[i] = 1;
    }

    // buildings
    const add = (b: Box, solid = true) => {
      this.boxes.push(b);
      if (solid) this.markSolid(b.x, b.y, b.w, b.h, 1);
    };
    const hutColors = ['#b5483a', '#3f6aa1', '#4f8a3a', '#a8743f', '#7a4f9a'];
    for (const p of this.places) {
      const px = p.tx * T + 16, py = p.ty * T + 16;
      if (p.kind === 'village') {
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 + 0.4;
          const hx = px + Math.cos(a) * 6 * T, hy = py + Math.sin(a) * 6 * T;
          add({ x: hx - 48, y: hy - 32, w: 96, h: 64, kind: 'hut', color: hutColors[(k + p.tx) % hutColors.length], place: p.id });
        }
        add({ x: px - 16, y: py - 16, w: 32, h: 32, kind: 'fire', color: '#ffa530', place: p.id });
      } else if (p.kind === 'camp') {
        add({ x: px + 40, y: py - 70, w: 80, h: 56, kind: 'tent', color: p.id === 'tinker' ? '#d9a632' : '#5c8a4a', place: p.id });
        add({ x: px - 16, y: py - 16, w: 32, h: 32, kind: 'fire', color: '#ffa530', place: p.id });
      } else if (p.kind === 'dk') {
        add({ x: px - 140, y: py - 110, w: 80, h: 60, kind: 'dktent', color: '#5a1620', place: p.id });
        add({ x: px + 60, y: py - 100, w: 80, h: 60, kind: 'dktent', color: '#2a1420', place: p.id });
        add({ x: px - 16, y: py - 16, w: 32, h: 32, kind: 'fire', color: '#b84aff', place: p.id });
        add({ x: px + 90, y: py + 60, w: 12, h: 12, kind: 'banner', color: '#b8202a', place: p.id });
        add({ x: px - 120, y: py + 50, w: 64, h: 56, kind: 'cage', color: '#6a6460', place: p.id }, false);
      } else if (p.kind === 'beacon') {
        add({ x: px - 20, y: py - 20, w: 40, h: 40, kind: 'beacon', color: '#ffb030', place: p.id });
      }
    }
    add({ x: this.lighthouse.px - 32, y: this.lighthouse.py - 32, w: 64, h: 64, kind: 'lighthouse', color: '#e8e0d0', place: 'lighthouse' });
    add({ x: CX * T + 16 - 20, y: CY * T + 16 - 16, w: 40, h: 32, kind: 'stone', color: '#7f7a74', place: 'arena' });
    add({ x: this.crash.shipX - 110, y: this.crash.shipY - 40, w: 220, h: 80, kind: 'wreck', color: '#7a4f2a', place: 'crash' }, false);

    // trees and rocks
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        const i = y * W + x;
        const t = this.tiles[i];
        if (this.solid[i]) continue;
        if (t !== GRASS && t !== FOREST) continue;
        if (Math.hypot(x - CX, y - CY) < ARENA_OUT + 6) continue;
        let near = false;
        for (const p of this.places) if (Math.hypot(x - p.tx, y - p.ty) < p.r + 2) near = true;
        if (near) continue;
        const chance = t === FOREST ? 0.42 : 0.045;
        if (r() < chance) {
          const idx = this.trees.length;
          this.trees.push({ tx: x, ty: y, kind: t === FOREST ? (r() < 0.6 ? 1 : 0) : r() < 0.25 ? 1 : 0, alive: true });
          this.treeAt[i] = idx;
          this.solid[i] = 1;
        } else if (r() < 0.006) {
          this.tiles[i] = ROCK;
          this.solid[i] = 1;
        }
      }
  }

  mazeUp = false;
  /** The maze comes up out of the ground. */
  raiseMaze() {
    if (this.mazeUp) return;
    this.mazeUp = true;
    for (let ty = MAZE_Y0 - 1; ty < MAZE_Y0 + MAZE_H + 1; ty++)
      for (let tx = MAZE_X0 - 1; tx < MAZE_X0 + MAZE_W + 1; tx++) {
        const i = ty * W + tx;
        if (this.treeAt[i] >= 0) this.removeTree(this.treeAt[i]);
        if (this.tiles[i] === DEEP || this.tiles[i] === SHALLOW) continue;
        this.tiles[i] = PLAZA;
        this.solid[i] = 0;
      }
    for (const w of mazeWalls()) {
      this.tiles[w.ty * W + w.tx] = WALL;
      this.solid[w.ty * W + w.tx] = 1;
    }
    const c = mazeSpots('C')[0];
    this.boxes.push({ x: c.x - 20, y: c.y - 14, w: 40, h: 28, kind: 'chest', color: '#a8743f', place: 'maze' });
  }

  tile(tx: number, ty: number) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return DEEP;
    return this.tiles[ty * W + tx];
  }

  markSolid(x: number, y: number, w: number, h: number, v: number) {
    for (let ty = Math.floor(y / T); ty <= Math.floor((y + h - 1) / T); ty++)
      for (let tx = Math.floor(x / T); tx <= Math.floor((x + w - 1) / T); tx++)
        if (tx >= 0 && ty >= 0 && tx < W && ty < H) this.solid[ty * W + tx] = v;
  }

  removeTree(i: number) {
    const tr = this.trees[i];
    if (!tr || !tr.alive) return;
    tr.alive = false;
    const k = tr.ty * W + tr.tx;
    this.solid[k] = 0;
    this.treeAt[k] = -1;
  }

  solidAt(px: number, py: number) {
    const tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return this.solid[ty * W + tx] === 1;
  }

  /** Can a circle of radius r stand at (x, y)? */
  free(x: number, y: number, r: number) {
    return !this.solidAt(x - r, y - r) && !this.solidAt(x + r, y - r) && !this.solidAt(x - r, y + r) && !this.solidAt(x + r, y + r);
  }

  /** True when nothing solid sits between the two points. */
  sight(ax: number, ay: number, bx: number, by: number) {
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(d / 14);
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      const x = ax + (bx - ax) * f, y = ay + (by - ay) * f;
      const tx = Math.floor(x / T), ty = Math.floor(y / T);
      const t = this.tiles[ty * W + tx];
      if (this.solid[ty * W + tx] && t !== DEEP && t !== SHALLOW) return false;
    }
    return true;
  }

  place(id: string) {
    return this.places.find((p) => p.id === id)!;
  }

  /** Trees closest to the colosseum: the ones the gloom pulls in when the dragon forms. */
  treesNearCenter(n: number) {
    return this.trees
      .map((t, i) => ({ i, d: Math.hypot(t.tx - CX, t.ty - CY) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((o) => o.i);
  }
}
