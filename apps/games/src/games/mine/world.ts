// Mine's block worlds: the 300 × 300 × 100 arena (made from a seed one 16 × 16 column at a time, so only the
// parts someone is near are ever made), the lobby with its 3 portals, and the room you go to when you're out.
// Also walking into blocks (bumping, falling, jumping) and finding the block you're pointing at.
import { ARENA, B, CHUNK, HEIGHT, SURFACE, solid } from './data';

export type WorldKind = 'arena' | 'lobby' | 'room';

export function hash3(x: number, y: number, z: number, s: number): number {
  let h = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 1274126177 + (s | 0) * 2246822519;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const sm = (t: number) => t * t * (3 - 2 * t);
function noise2(x: number, z: number, s: number) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = sm(x - x0), fz = sm(z - z0);
  const a = hash3(x0, 0, z0, s), b = hash3(x0 + 1, 0, z0, s), c = hash3(x0, 0, z0 + 1, s), d = hash3(x0 + 1, 0, z0 + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function noise3(x: number, y: number, z: number, s: number) {
  const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z);
  const fx = sm(x - x0), fy = sm(y - y0), fz = sm(z - z0);
  const l = (dy: number) => {
    const a = hash3(x0, y0 + dy, z0, s), b = hash3(x0 + 1, y0 + dy, z0, s), c = hash3(x0, y0 + dy, z0 + 1, s), d = hash3(x0 + 1, y0 + dy, z0 + 1, s);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
  const lo = l(0), hi = l(1);
  return lo + (hi - lo) * fy;
}

/** Where the 3 portal pads are in the lobby (x, z of the pad's corner; pads are 5 × 5). */
export const LOBBY = { sx: 58, sy: 14, sz: 46, floor: 1, spawn: [29, 2, 38] as [number, number, number] };
export const PADS: [number, number][] = [[9, 7], [26, 7], [43, 7]];
/** Things to do while you wait: an ore stand to look at, and a ring to practice fighting in (x, z of the middle). */
export const ORE_STAND = { x: 10, z: 30 };
export const RING = { x: 46.5, z: 29.5, r: 5 };
export const PAD = 5;
export const padOf = (x: number, z: number) => PADS.findIndex(([px, pz]) => x >= px && x < px + PAD && z >= pz && z < pz + PAD);

/** The room you go to when you're knocked out: TV on the north wall, couch, vending machine, computer. */
export const ROOM = { sx: 18, sy: 8, sz: 14, spawn: [9, 1, 9.5] as [number, number, number] };
export const ROOM_PROPS = {
  tv: [9, 3.2, 1.05] as [number, number, number],
  couch: [9, 1, 8.2] as [number, number, number],
  table: [9, 1, 5.4] as [number, number, number],
  vend: [16.35, 1, 6] as [number, number, number],
  computer: [1.6, 1, 6] as [number, number, number],
};

export class World {
  readonly sx: number; readonly sy: number; readonly sz: number;
  readonly data: Uint8Array;
  /** Highest block each column started with (dark underground below it). */
  readonly top: Uint8Array;
  private made: Uint8Array;
  private ccx: number;
  /** Lobby and room blocks can't be broken or built on. */
  readonly locked: boolean;
  /** Called after a column is made (renderers use it to redraw the edges next to it). */
  onMade: ((cx: number, cz: number) => void) | null = null;

  constructor(readonly kind: WorldKind, readonly seed = 1) {
    const [sx, sy, sz] = kind === 'arena' ? [ARENA, HEIGHT, ARENA] : kind === 'lobby' ? [LOBBY.sx, LOBBY.sy, LOBBY.sz] : [ROOM.sx, ROOM.sy, ROOM.sz];
    this.sx = sx; this.sy = sy; this.sz = sz;
    this.data = new Uint8Array(sx * sy * sz);
    this.top = new Uint8Array(sx * sz);
    this.ccx = Math.ceil(sx / CHUNK);
    this.made = new Uint8Array(this.ccx * Math.ceil(sz / CHUNK));
    this.locked = kind !== 'arena';
    if (kind === 'lobby') this.buildLobby();
    if (kind === 'room') this.buildRoom();
    if (kind !== 'arena') this.made.fill(1);
  }

  private idx(x: number, y: number, z: number) { return (y * this.sz + z) * this.sx + x; }

  isMade(cx: number, cz: number) { return !!this.made[cz * this.ccx + cx]; }

  /** Makes the column of blocks this spot is in, if it isn't made yet. */
  ensure(x: number, z: number) {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK);
    if (cx < 0 || cz < 0 || cx >= this.ccx || cz * CHUNK >= this.sz) return;
    const i = cz * this.ccx + cx;
    if (this.made[i]) return;
    this.made[i] = 1;
    this.genColumn(cx, cz);
    this.onMade?.(cx, cz);
  }

  inside(x: number, y: number, z: number) { return x >= 0 && z >= 0 && y >= 0 && x < this.sx && z < this.sz && y < this.sy; }

  get(x: number, y: number, z: number): number {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y >= this.sy) return B.air;
    if (y < 0 || x < 0 || z < 0 || x >= this.sx || z >= this.sz) return B.bedrock;
    if (this.kind === 'arena') this.ensure(x, z);
    return this.data[this.idx(x, y, z)];
  }

  /** Reads a block without making its column (drawing uses this; unmade columns count as solid). */
  peek(x: number, y: number, z: number): number {
    if (y >= this.sy) return B.air;
    if (y < 0 || x < 0 || z < 0 || x >= this.sx || z >= this.sz) return B.bedrock;
    if (this.kind === 'arena' && !this.made[Math.floor(z / CHUNK) * this.ccx + Math.floor(x / CHUNK)]) return B.stone;
    return this.data[this.idx(x, y, z)];
  }

  set(x: number, y: number, z: number, b: number) {
    if (!this.inside(x, y, z)) return;
    if (this.kind === 'arena') this.ensure(x, z);
    this.data[this.idx(x, y, z)] = b;
  }

  topAt(x: number, z: number) { return x >= 0 && z >= 0 && x < this.sx && z < this.sz ? this.top[z * this.sx + x] : 0; }

  /** Feet height to stand on at this spot (top of the highest block + 1). */
  standY(x: number, z: number): number {
    for (let y = this.sy - 1; y > 0; y--) if (solid(this.get(x, y, z))) return y + 1;
    return 1;
  }

  // ---------- the arena ----------
  height(x: number, z: number) {
    const s = this.seed;
    const n = noise2(x / 48, z / 48, s) * 0.6 + noise2(x / 20, z / 20, s + 1) * 0.3 + noise2(x / 8, z / 8, s + 2) * 0.1;
    const hills = Math.max(0, noise2(x / 70, z / 70, s + 3) - 0.55) * 30;
    return Math.round(SURFACE - 6 + n * 14 + hills);
  }

  private genColumn(cx: number, cz: number) {
    const s = this.seed;
    const x0 = cx * CHUNK, z0 = cz * CHUNK;
    const x1 = Math.min(this.sx, x0 + CHUNK), z1 = Math.min(this.sz, z0 + CHUNK);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const h = Math.min(this.sy - 12, this.height(x, z));
      this.top[z * this.sx + x] = h;
      const beach = h <= SURFACE - 5;
      for (let y = 0; y <= h; y++) {
        let b: number;
        if (y === 0 || (y <= 2 && hash3(x, y, z, s + 9) < 0.5 - y * 0.2)) b = B.bedrock;
        else if (y === h) b = beach ? B.sand : B.grass;
        else if (y > h - 4) b = beach ? B.sand : B.dirt;
        else {
          b = B.stone;
          // caves: winding tunnels, more of them deep down
          if (y > 3 && y < h - 5) {
            const c = noise3(x / 14, y / 9, z / 14, s + 20);
            const c2 = noise3(x / 9, y / 7, z / 9, s + 21);
            if (c > 0.74 || (c2 > 0.8 && y < 40)) { b = B.air; this.data[this.idx(x, y, z)] = b; continue; }
          }
          if (hash3(x >> 2, y >> 2, z >> 2, s + 30) < 0.05 && hash3(x, y, z, s + 31) < 0.5) b = B.gravel;
          b = this.ore(x, y, z, b);
        }
        this.data[this.idx(x, y, z)] = b;
      }
    }
    // trees (kept inside the column so every column can be made on its own)
    for (let z = z0 + 2; z < z1 - 2; z++) for (let x = x0 + 2; x < x1 - 2; x++) {
      if (hash3(x, 7, z, s + 40) > 0.012) continue;
      const h = this.top[z * this.sx + x];
      if (this.data[this.idx(x, h, z)] !== B.grass) continue;
      const tall = 4 + Math.floor(hash3(x, 8, z, s + 41) * 3);
      for (let y = h + 1; y <= h + tall; y++) this.data[this.idx(x, y, z)] = B.log;
      for (let dy = -2; dy <= 1; dy++) {
        const r = dy >= 0 ? 1 : 2;
        for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dz) === r && hash3(x + dx, dy, z + dz, s + 42) < 0.6) continue;
          const y = h + tall + dy;
          if (y >= this.sy) continue;
          const i = this.idx(x + dx, y, z + dz);
          if (this.data[i] === B.air) this.data[i] = B.leaves;
        }
      }
      if (h + tall + 2 < this.sy) this.data[this.idx(x, h + tall + 2, z)] = B.leaves;
    }
  }

  /** Ores come in little veins, the good ones only deep down. */
  private ore(x: number, y: number, z: number, b: number) {
    const s = this.seed;
    const veins: [number, number, number][] = [
      // block, deepest y it starts showing up above, chance per 2×2×2 cell
      [B.diamond, 16, 0.010],
      [B.ruby, 26, 0.014],
      [B.gold, 34, 0.018],
      [B.iron, 56, 0.035],
      [B.copper, 62, 0.04],
      [B.coal, 70, 0.06],
    ];
    for (let i = 0; i < veins.length; i++) {
      const [ore, maxY, p] = veins[i];
      if (y > maxY) continue;
      if (hash3(x >> 1, y >> 1, z >> 1, s + 50 + i) < p && hash3(x, y, z, s + 60 + i) < 0.62) return ore;
    }
    return b;
  }

  // ---------- the lobby ----------
  private fillBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, b: number) {
    for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (this.inside(x, y, z)) this.data[this.idx(x, y, z)] = b;
  }

  private buildLobby() {
    const { sx, sy, sz } = this;
    this.fillBox(0, 0, 0, sx - 1, 0, sz - 1, B.quartz);
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) if ((x + z) % 2 === 0) this.data[this.idx(x, 0, z)] = B.bricks;
    this.fillBox(0, 1, 0, sx - 1, sy - 2, 0, B.bricks);
    this.fillBox(0, 1, sz - 1, sx - 1, sy - 2, sz - 1, B.bricks);
    this.fillBox(0, 1, 0, 0, sy - 2, sz - 1, B.bricks);
    this.fillBox(sx - 1, 1, 0, sx - 1, sy - 2, sz - 1, B.bricks);
    this.fillBox(0, sy - 1, 0, sx - 1, sy - 1, sz - 1, B.planks);
    for (let z = 4; z < sz; z += 7) for (let x = 4; x < sx; x += 8) this.data[this.idx(x, sy - 1, z)] = B.lamp;
    // carpet path to the pads
    this.fillBox(27, 0, 14, 30, 0, sz - 2, B.carpet);
    this.fillBox(8, 0, 14, 48, 0, 16, B.carpet);
    // the ore stand: a counter with one of each ore on it, under a roof
    const { x: ox, z: oz } = ORE_STAND;
    this.fillBox(ox - 4, 1, oz - 1, ox + 4, 1, oz - 1, B.planks);
    [B.coal, B.coal + 1, B.coal + 2, B.diamond].forEach((b, i) => this.fillBox(ox - 3 + i * 2, 2, oz - 1, ox - 3 + i * 2, 2, oz - 1, b));
    for (const x of [ox - 5, ox + 5]) this.fillBox(x, 1, oz - 1, x, 4, oz - 1, B.planks);
    this.fillBox(ox - 5, 5, oz - 2, ox + 5, 5, oz, B.carpet);
    // the practice ring
    for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
      const d = Math.hypot(x + 0.5 - RING.x, z + 0.5 - RING.z);
      if (d < RING.r) this.data[this.idx(x, 0, z)] = d > RING.r - 1 ? B.obsidian : B.quartz;
    }
    // the 3 portal pads: obsidian frame with a pillar at each corner and an arch on top
    for (const [px, pz] of PADS) {
      this.fillBox(px - 1, 0, pz - 1, px + PAD, 0, pz + PAD, B.frame);
      for (const [cx, cz] of [[px - 1, pz - 1], [px + PAD, pz - 1], [px - 1, pz + PAD], [px + PAD, pz + PAD]]) this.fillBox(cx, 1, cz, cx, 5, cz, B.frame);
      this.fillBox(px - 1, 6, pz - 1, px + PAD, 6, pz - 1, B.frame);
      this.fillBox(px - 1, 6, pz + PAD, px + PAD, 6, pz + PAD, B.frame);
      this.fillBox(px - 1, 6, pz - 1, px - 1, 6, pz + PAD, B.frame);
      this.fillBox(px + PAD, 6, pz - 1, px + PAD, 6, pz + PAD, B.frame);
      this.fillBox(px, 0, pz, px + PAD - 1, 0, pz + PAD - 1, B.obsidian);
    }
    for (let x = 0; x < sx; x++) for (let z = 0; z < sz; z++) this.top[z * sx + x] = sy;
  }

  // ---------- the room you go to when you're out ----------
  private buildRoom() {
    const { sx, sy, sz } = this;
    this.fillBox(0, 0, 0, sx - 1, 0, sz - 1, B.carpet);
    this.fillBox(0, 1, 0, sx - 1, sy - 2, 0, B.wallpaper);
    this.fillBox(0, 1, sz - 1, sx - 1, sy - 2, sz - 1, B.wallpaper);
    this.fillBox(0, 1, 0, 0, sy - 2, sz - 1, B.wallpaper);
    this.fillBox(sx - 1, 1, 0, sx - 1, sy - 2, sz - 1, B.wallpaper);
    this.fillBox(0, 1, 0, sx - 1, 1, 0, B.planks);
    this.fillBox(0, 1, sz - 1, sx - 1, 1, sz - 1, B.planks);
    this.fillBox(0, 1, 0, 0, 1, sz - 1, B.planks);
    this.fillBox(sx - 1, 1, 0, sx - 1, 1, sz - 1, B.planks);
    this.fillBox(0, sy - 1, 0, sx - 1, sy - 1, sz - 1, B.quartz);
    for (const [x, z] of [[5, 4], [12, 4], [5, 10], [12, 10]]) this.data[this.idx(x, sy - 1, z)] = B.lamp;
    // windows that look out at nothing but sky
    this.fillBox(4, 3, sz - 1, 6, 4, sz - 1, B.glass);
    this.fillBox(11, 3, sz - 1, 13, 4, sz - 1, B.glass);
    for (let x = 0; x < sx; x++) for (let z = 0; z < sz; z++) this.top[z * sx + x] = sy;
  }
}

// ---------- moving around ----------
export interface Body { x: number; y: number; z: number; vy: number; ground: boolean; fallFrom: number }
export const BODY_R = 0.3, BODY_H = 1.8, EYE = 1.62, GRAVITY = 28, JUMP_V = 8.6;

export function collides(w: World, x: number, y: number, z: number, h = BODY_H): boolean {
  const x0 = Math.floor(x - BODY_R), x1 = Math.floor(x + BODY_R - 1e-4);
  const y0 = Math.floor(y), y1 = Math.floor(y + h - 1e-4);
  const z0 = Math.floor(z - BODY_R), z1 = Math.floor(z + BODY_R - 1e-4);
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) if (solid(w.get(xx, yy, zz))) return true;
  return false;
}

/** Moves a body one frame. Returns how far it fell if it just landed (0 otherwise). */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, speed: number, dt: number, autoStep = false): number {
  let fell = 0;
  if (jump && b.ground) { b.vy = JUMP_V; b.ground = false; }
  b.vy = Math.max(-40, b.vy - GRAVITY * dt);
  const dx = mx * speed * dt, dz = mz * speed * dt, dy = b.vy * dt;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.3));
  const wasGround = b.ground;
  let bumped = false;
  for (let i = 0; i < n; i++) {
    const nx = b.x + dx / n;
    if (!collides(w, nx, b.y, b.z)) b.x = nx; else bumped = true;
    const nz = b.z + dz / n;
    if (!collides(w, b.x, b.y, nz)) b.z = nz; else bumped = true;
    const ny = b.y + dy / n;
    if (!collides(w, b.x, ny, b.z)) { b.y = ny; b.ground = false; }
    else {
      if (dy < 0) {
        b.y = Math.floor(ny) + 1;
        if (collides(w, b.x, b.y, b.z)) b.y = Math.max(b.y, ny); // squeezed: don't snap through
        if (!b.ground) { fell = Math.max(0, b.fallFrom - b.y); }
        b.ground = true;
      } else b.y = Math.min(b.y, Math.floor(ny + BODY_H) - BODY_H - 1e-3);
      b.vy = 0;
      break;
    }
  }
  if (b.ground && b.vy === 0 && !collides(w, b.x, b.y - 0.05, b.z)) b.ground = false;
  if (b.ground || (wasGround && !b.ground)) b.fallFrom = b.y;
  else b.fallFrom = Math.max(b.fallFrom, b.y);
  // phones: walk up single steps by themselves
  if (autoStep && bumped && b.ground && (mx || mz)) {
    const ax = b.x + Math.sign(mx) * 0.4, az = b.z + Math.sign(mz) * 0.4;
    if ((collides(w, ax, b.y, b.z) || collides(w, b.x, b.y, az)) && !collides(w, b.x, b.y + 1.05, b.z)) { b.vy = JUMP_V; b.ground = false; }
  }
  return fell;
}

export interface RayHit { x: number; y: number; z: number; nx: number; ny: number; nz: number; dist: number; block: number }

/** The first block along a ray (voxel walk). */
export function raycast(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): RayHit | null {
  const l = Math.hypot(dx, dy, dz) || 1;
  dx /= l; dy /= l; dz /= l;
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
  let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
  let ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
  let tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  for (let i = 0; i < 400 && t <= max; i++) {
    const b = w.get(x, y, z);
    if (b !== B.air && w.inside(x, y, z)) return { x, y, z, nx, ny, nz, dist: t, block: b };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
