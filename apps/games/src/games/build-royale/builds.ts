// What people build in Build Royale: walls, floors, ramps, cones and healing bases on a 4 m grid, the holes edited into them, and
// what falls down when its support goes. No DOM here: the host owns the pieces and every screen keeps a copy.
//
// The grid is fixed sideways, but not up and down: the first piece of a build sits on the ground where you stand, and
// everything built next to it lines up with it. A piece is made of parts (boxes and sloped slabs), which is what you
// walk on, bump into and shoot.

export const TILE = 4, WALL_H = 3.2, CONE_H = 1.6, THICK = 0.2;
export const KIND = { wall: 0, floor: 1, ramp: 2, cone: 3, base: 4 } as const;
export const PIECES = [
  { name: 'Wall', icon: '🧱', key: 'Z' }, { name: 'Floor', icon: '⬜', key: 'X' }, { name: 'Ramp', icon: '📐', key: 'C' }, { name: 'Cone', icon: '🔺', key: 'V' },
  { name: 'Healing base', icon: '💚', key: 'B' },
];
export const COST = 10, MATS_START = 100, MATS_MAX = 500, PIECE_HP = 150, MAX_PIECES = 900;
/** A healing base (Tim's idea) costs more, and slowly heals whoever built it and their team: this far around it, this much health a second. */
export const BASE_COST = 50, BASE_RANGE = 8, BASE_HEAL = 2;
export const costOf = (k: number) => (k === KIND.base ? BASE_COST : COST);
/** The middle of a piece's tile, and whether someone at (x, y, z) is close enough to a healing base. */
export const baseAt = (s: Spec) => ({ x: (s.ix + 0.5) * TILE, y: s.y, z: (s.iz + 0.5) * TILE });
export const inBase = (s: Spec, x: number, y: number, z: number) => { const c = baseAt(s); return Math.hypot(c.x - x, c.z - z) < BASE_RANGE && Math.abs(c.y - y) < 5; };
/** How far away you can build and edit. */
export const REACH = 9;

/** k: which kind. d: for a wall 0 runs along x (on the tile's -z side), 1 runs along z (on its -x side); for a ramp the way up: 0 +z, 1 +x, 2 -z, 3 -x. m: the cut-out squares, one bit each. */
export interface Piece { id: number; k: number; ix: number; iz: number; d: number; y: number; m: number; hp: number; owner: number; rev: number; parts: Part[]; ground: boolean }
export interface Spec { k: number; ix: number; iz: number; d: number; y: number }
/** A box from y0 to y1. With `slope`, the top is the lowest of the planes a + bx·x + bz·z and it's `thick` deep (0: solid down to y0). */
export interface Part { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; slope?: [number, number, number][]; thick: number; cell: number }

/** How many squares a piece's edit grid has, across and up. */
export const cells = (k: number) => (k === KIND.wall ? 3 : 2);
export const FULL = (k: number) => (1 << (cells(k) * cells(k))) - 1;
export const DIRS = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** Which of the four ways a yaw faces. */
export const facing = (yaw: number) => ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;

export function partsOf(s: Spec, m = 0): Part[] {
  const x = s.ix * TILE, z = s.iz * TILE, y = s.y, h = THICK / 2, out: Part[] = [];
  if (s.k === KIND.wall) {
    const w = TILE / 3, t = WALL_H / 3;
    for (let c = 0; c < 9; c++) {
      if (m & (1 << c)) continue;
      const i = c % 3, j = Math.floor(c / 3), a0 = i * w - (i === 0 ? 0.001 : 0), a1 = (i + 1) * w;
      out.push(s.d === 0 ? { x0: x + a0, x1: x + a1, z0: z - h, z1: z + h, y0: y + j * t, y1: y + (j + 1) * t, thick: 0, cell: c } : { x0: x - h, x1: x + h, z0: z + a0, z1: z + a1, y0: y + j * t, y1: y + (j + 1) * t, thick: 0, cell: c });
    }
  } else if (s.k === KIND.base) {
    // a low step with a post on it, deep enough that there's no gap under it on a slope
    const c = TILE / 2;
    for (const [r, y0, y1, cell] of [[1.2, -0.8, 0.15, 0], [0.4, 0.15, 1.1, 1]]) out.push({ x0: x + c - r, x1: x + c + r, z0: z + c - r, z1: z + c + r, y0: y + y0, y1: y + y1, thick: 0, cell });
  } else if (s.k === KIND.ramp) {
    const g = WALL_H / TILE, [dx, dz] = DIRS[s.d];
    const a = dx + dz > 0 ? y - g * (dx ? x : z) : y + g * ((dx ? x : z) + TILE);
    out.push({ x0: x, x1: x + TILE, z0: z, z1: z + TILE, y0: y - THICK, y1: y + WALL_H, slope: [[a, dx * g, dz * g]], thick: 0.25, cell: 0 });
  } else {
    const H = TILE / 2, g = CONE_H / H;
    for (let c = 0; c < 4; c++) {
      if (m & (1 << c)) continue;
      const i = c % 2, j = Math.floor(c / 2), p: Part = { x0: x + i * H, x1: x + (i + 1) * H, z0: z + j * H, z1: z + (j + 1) * H, y0: y - THICK + 0.05, y1: y + 0.05, thick: 0, cell: c };
      if (s.k === KIND.cone) {
        p.y0 = y; p.y1 = y + CONE_H; p.thick = 0.25;
        p.slope = [i ? [y + g * (x + TILE), -g, 0] : [y - g * x, g, 0], j ? [y + g * (z + TILE), 0, -g] : [y - g * z, 0, g]];
      }
      out.push(p);
    }
  }
  return out;
}

/** The top and bottom of a part at (x, z). */
export function topOf(p: Part, x: number, z: number) {
  if (!p.slope) return p.y1;
  const cx = Math.max(p.x0, Math.min(p.x1, x)), cz = Math.max(p.z0, Math.min(p.z1, z));
  let t = Infinity;
  for (const [a, bx, bz] of p.slope) t = Math.min(t, a + bx * cx + bz * cz);
  return t;
}
export const bottomOf = (p: Part, top: number) => (p.thick ? Math.max(p.y0, top - p.thick) : p.y0);

/** How far along a ray a part is hit, or Infinity. A sloped part is a box cut by its planes, twice: above and below the slab. */
export function rayPart(p: Part, o: number[], d: number[], max: number) {
  let t0 = 0, t1 = max;
  const clip = (n: number, v: number) => { // keep where n + v·t >= 0
    if (Math.abs(v) < 1e-9) return n >= 0;
    const t = -n / v;
    if (v > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    return t0 <= t1;
  };
  if (!clip(o[0] - p.x0, d[0]) || !clip(p.x1 - o[0], -d[0]) || !clip(o[2] - p.z0, d[2]) || !clip(p.z1 - o[2], -d[2]) || !clip(o[1] - p.y0, d[1]) || !clip(p.y1 - o[1], -d[1])) return Infinity;
  if (!p.slope) return t0;
  for (const [a, bx, bz] of p.slope) if (!clip(a + bx * o[0] + bz * o[2] - o[1], bx * d[0] + bz * d[2] - d[1])) return Infinity;
  // inside the solid shape. It's hollow underneath, so skip ahead to where the ray reaches the slab.
  const under = (t: number) => { let top = Infinity; for (const [a, bx, bz] of p.slope!) top = Math.min(top, a + bx * (o[0] + d[0] * t) + bz * (o[2] + d[2] * t)); return top - (o[1] + d[1] * t); };
  if (under(t0) <= p.thick + 1e-6) return t0;
  if (under(t1) > p.thick) return Infinity;
  let a = t0, b = t1;
  for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (under(m) > p.thick) a = m; else b = m; }
  return b;
}

/** Where a ray crosses a piece's edit grid, in squares across and up (so 1.5, 0.5 is the middle of the second square along the bottom), or null if it's well off to the side. */
export function gridAt(s: Spec, o: number[], d: number[], max: number): [number, number] | null {
  const n = cells(s.k), w = TILE / n, x = s.ix * TILE, z = s.iz * TILE, wall = s.k === KIND.wall;
  let t = Infinity;
  if (s.k === KIND.cone) for (const p of partsOf(s)) t = Math.min(t, rayPart(p, o, d, max));
  if (t === Infinity) { const a = wall ? (s.d ? 0 : 2) : 1; t = ((wall ? (s.d ? x : z) : s.y) - o[a]) / (d[a] || 1e-9); }
  if (!(t >= 0 && t <= max)) return null;
  const px = o[0] + d[0] * t, py = o[1] + d[1] * t, pz = o[2] + d[2] * t;
  const u = wall && s.d ? (pz - z) / w : (px - x) / w, v = wall ? (py - s.y) / (WALL_H / n) : (pz - z) / w, off = 0.7;
  if (u < -off || v < -off || u > n + off || v > n + off) return null;
  const hold = (q: number) => Math.max(0, Math.min(n - 0.001, q)); // just past the edge still counts as the edge
  return [hold(u), hold(v)];
}
export const cellAt = (k: number, g: [number, number]) => Math.floor(g[1]) * cells(k) + Math.floor(g[0]);
/** Every square on the way from one spot on the grid to another, so a quick swipe misses none. */
export function swipe(k: number, a: [number, number], b: [number, number]): number[] {
  const out: number[] = [], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 12));
  for (let i = 0; i <= n; i++) { const c = cellAt(k, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); if (!out.includes(c)) out.push(c); }
  return out;
}

const NONE: Piece[] = [];
const tileKey = (cx: number, cz: number) => (cx + 1000) * 4000 + cz + 1000;

export class Builds {
  all = new Map<number, Piece>();
  /** Goes up with every change, so a screen knows when to look. */
  version = 0;
  private grid = new Map<number, Piece[]>();

  clear() { this.all.clear(); this.grid.clear(); this.version++; }

  near(x: number, z: number): Piece[] { return this.all.size ? this.grid.get(tileKey(Math.floor(x / TILE), Math.floor(z / TILE))) ?? NONE : NONE; }

  private span(p: Spec): [number, number, number, number] {
    const m = 0.5, x = p.ix * TILE, z = p.iz * TILE;
    const x1 = p.k === KIND.wall && p.d === 1 ? x : x + TILE, z1 = p.k === KIND.wall && p.d === 0 ? z : z + TILE;
    return [Math.floor((x - m) / TILE), Math.floor((x1 + m) / TILE), Math.floor((z - m) / TILE), Math.floor((z1 + m) / TILE)];
  }

  /** Adds a piece, or replaces the one with the same id. */
  put(id: number, s: Spec, m = 0, hp = PIECE_HP, owner = -1, ground = false): Piece {
    this.remove(id);
    const p: Piece = { id, k: s.k, ix: s.ix, iz: s.iz, d: s.d, y: s.y, m, hp, owner, rev: ++this.version, parts: partsOf(s, m), ground };
    this.all.set(id, p);
    const [a, b, c, d] = this.span(p);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = tileKey(i, j), l = this.grid.get(k); if (l) l.push(p); else this.grid.set(k, [p]); }
    return p;
  }

  remove(id: number) {
    const p = this.all.get(id);
    if (!p) return;
    this.all.delete(id);
    this.version++;
    const [a, b, c, d] = this.span(p);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const k = tileKey(i, j), l = this.grid.get(k); if (l) { const n = l.filter((q) => q !== p); if (n.length) this.grid.set(k, n); else this.grid.delete(k); } }
  }

  /** The first piece a ray (unit direction) hits. */
  ray(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, only?: (p: Piece) => boolean): { t: number; p: Piece | null } {
    let best = max, hit: Piece | null = null;
    if (!this.all.size) return { t: best, p: hit };
    const o = [ox, oy, oz], d = [dx, dy, dz];
    let cx = Math.floor(ox / TILE), cz = Math.floor(oz / TILE);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ix = Math.abs(dx) < 1e-9 ? 0 : 1 / dx, iz = Math.abs(dz) < 1e-9 ? 0 : 1 / dz;
    let tx = ix ? ((cx + (dx > 0 ? 1 : 0)) * TILE - ox) * ix : Infinity, tz = iz ? ((cz + (dz > 0 ? 1 : 0)) * TILE - oz) * iz : Infinity;
    for (let from = 0; from <= best;) {
      for (const p of this.grid.get(tileKey(cx, cz)) ?? NONE) {
        if (only && !only(p)) continue;
        for (const q of p.parts) { const t = rayPart(q, o, d, best); if (t < best) { best = t; hit = p; } }
      }
      if (tx < tz) { from = tx; tx += TILE * Math.abs(ix); cx += sx; } else { from = tz; tz += TILE * Math.abs(iz); cz += sz; }
      if (from === Infinity) break;
    }
    return { t: best, p: hit };
  }

  /** The piece you're looking at to edit. Holes count too, so you can aim through a door to change it. */
  look(o: number[], d: number[], max: number, only: (p: Piece) => boolean): Piece | null {
    let best = max, hit: Piece | null = null;
    for (const p of this.all.values()) {
      if (!only(p) || Math.hypot((p.ix + 0.5) * TILE - o[0], (p.iz + 0.5) * TILE - o[2]) > max + TILE) continue;
      for (const q of partsOf(p)) { const t = rayPart(q, o, d, best); if (t < best) { best = t; hit = p; } }
    }
    return hit;
  }

  // ---------- where a new piece goes ----------
  /** Is there already one of these there? */
  taken(s: Spec) {
    for (const p of this.near(s.ix * TILE + 0.1, s.iz * TILE + 0.1)) if (p.k === s.k && p.ix === s.ix && p.iz === s.iz && (s.k !== KIND.wall || p.d === s.d) && Math.abs(p.y - s.y) < WALL_H * 0.6) return true;
    return false;
  }

  /** Do two pieces touch? Their outlines, a little bigger than they are, have to overlap. */
  private touch(a: Spec, b: Spec) {
    const box = (s: Spec) => {
      const x = s.ix * TILE, z = s.iz * TILE, w = s.k === KIND.wall;
      return [x, w && s.d === 1 ? x : x + TILE, z, w && s.d === 0 ? z : z + TILE, s.y, s.y + (s.k === KIND.floor || s.k === KIND.cone || s.k === KIND.base ? 0 : WALL_H)];
    };
    const p = box(a), q = box(b), e = 0.12;
    // sharing just one corner post doesn't count
    const lx = Math.min(p[1], q[1]) - Math.max(p[0], q[0]), lz = Math.min(p[3], q[3]) - Math.max(p[2], q[2]), ly = Math.min(p[5], q[5]) - Math.max(p[4], q[4]);
    return lx > -e && lz > -e && ly > -e && Math.max(lx, lz) > 0.5 || (lx > -e && lz > -e && ly > 0.5);
  }

  neighbours(s: Spec): Piece[] {
    const seen = new Set<Piece>(), x = s.ix * TILE, z = s.iz * TILE;
    for (const [px, pz] of [[0.1, 0.1], [TILE - 0.1, TILE - 0.1], [0.1, TILE - 0.1], [TILE - 0.1, 0.1], [-0.1, -0.1]]) for (const p of this.near(x + px, z + pz)) seen.add(p);
    return [...seen].filter((p) => this.touch(p, s) && !(p.k === s.k && p.ix === s.ix && p.iz === s.iz && p.d === s.d && p.y === s.y));
  }

  /** The heights new pieces here line up with: a nearby build's, or null if there's none. */
  lineUp(ix: number, iz: number, y: number): number | null {
    let best: number | null = null, bd = Infinity;
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) for (const p of this.grid.get(tileKey(i, j)) ?? NONE) {
      if (p.k === KIND.base) continue; // it sits on the ground, not on the grid
      const d = Math.abs(p.ix - ix) + Math.abs(p.iz - iz) + Math.abs(p.y - y) / WALL_H;
      if (d < bd && Math.abs(p.y - y) < WALL_H * 2.5) { bd = d; best = p.y; }
    }
    return best;
  }

  /** Everything no longer connected to something standing on the ground. */
  loose(): Piece[] {
    const ok = new Set<number>(), todo: Piece[] = [];
    for (const p of this.all.values()) if (p.ground) { ok.add(p.id); todo.push(p); }
    while (todo.length) for (const q of this.neighbours(todo.pop()!)) if (!ok.has(q.id)) { ok.add(q.id); todo.push(q); }
    return [...this.all.values()].filter((p) => !ok.has(p.id));
  }
}

/** What a player at (x, y, z) looking (yaw, pitch) would build right now. */
export function aim(b: Builds, k: number, x: number, y: number, z: number, yaw: number, pitch: number, ground: (x: number, z: number) => number): Spec {
  const f = facing(yaw), [dx, dz] = DIRS[f], tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
  const ahead = (d: number) => [Math.floor((x + Math.sin(yaw) * d) / TILE), Math.floor((z + Math.cos(yaw) * d) / TILE)];
  const line = b.lineUp(tx, tz, y);
  // on a slope the first wall or ramp starts a bit lower, so there's no gap under it
  const g = ground(x, z), here = y - g < 1.6 ? g : y;
  const low = k === KIND.wall || k === KIND.ramp ? Math.max(here - 0.8, Math.min(here, ...[1, 3].flatMap((i) => [1, 3].map((j) => ground((tx + i / 4) * TILE, (tz + j / 4) * TILE))))) : here;
  const base = (up: number) => { const p = line ?? low; return Math.round((p + (Math.floor((y - p) / WALL_H + 0.5) + up) * WALL_H) * 100) / 100; };
  if (k === KIND.wall) {
    const s: Spec = { k, ix: tx, iz: tz, d: dx ? 1 : 0, y: base(pitch > 0.6 ? 1 : 0) };
    if (dx > 0) s.ix++;
    if (dz > 0) s.iz++;
    return s;
  }
  if (k === KIND.base) {
    // on the floor that's there, or on the ground
    const [ix, iz] = pitch < -0.75 ? [tx, tz] : ahead(3), c = (v: number) => (v + 0.5) * TILE;
    const floor = b.near(c(ix), c(iz)).find((p) => p.k === KIND.floor && p.ix === ix && p.iz === iz && Math.abs(p.y - y) < 1.6);
    return { k, ix, iz, d: 0, y: Math.round((floor?.y ?? (y - g < 1.6 ? ground(c(ix), c(iz)) : y)) * 100) / 100 };
  }
  // standing on a ramp: the next piece carries on from its top (or its bottom, going down)
  const on = b.near(x, z).find((p) => p.k === KIND.ramp && p.ix === tx && p.iz === tz && Math.abs(topOf(p.parts[0], x, z) - y) < 0.9);
  if (on && k !== KIND.cone && pitch > -0.9 && pitch < 0.9 && (on.d === f || on.d === (f + 2) % 4)) {
    const up = on.d === f;
    return { k, ix: tx + dx, iz: tz + dz, d: k === KIND.ramp ? (up ? f : on.d) : 0, y: Math.round((on.y + (up ? WALL_H : k === KIND.ramp ? -WALL_H : 0)) * 100) / 100 };
  }
  if (k === KIND.ramp) {
    // behind your own wall, not on the far side of it
    const walled = b.taken({ k: KIND.wall, ix: tx + (dx > 0 ? 1 : 0), iz: tz + (dz > 0 ? 1 : 0), d: dx ? 1 : 0, y: base(0) });
    const [ix, iz] = pitch < -0.75 || walled ? [tx, tz] : ahead(2); return { k, ix, iz, d: f, y: base(0) };
  }
  if (pitch > 0.45) return { k, ix: tx, iz: tz, d: 0, y: base(1) }; // a roof over your head
  const [ix, iz] = pitch < -0.75 ? [tx, tz] : ahead(2.2);
  return { k, ix, iz, d: 0, y: base(0) };
}
