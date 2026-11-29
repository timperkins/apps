// Bed Wars world: a block grid with the islands, plus the walking and block-picking maths that the
// host, the friends and the bots all share. Every computer builds the same map from scratch, and the
// host sends only the blocks that changed.

export const W = 112, H = 56, D = 112; // x, y, z in blocks
export const CX = W / 2, CZ = D / 2;
export const GROUND = 20; // the top block of the islands; you stand at y = GROUND + 1
export const LOBBY_Y = 44; // the waiting platform's floor
export const VOID_Y = -6; // fall below this and you're out

export enum B {
  AIR = 0, GRASS, DIRT, STONE, PLANKS, OBSIDIAN, TNT,
  WOOL0, WOOL1, WOOL2, WOOL3, // team wool (red, blue, green, yellow)
  BED0, BED1, BED2, BED3,
  IRON, GOLD, DIAMOND, EMERALD, // spawner blocks
  LOG, HUT, // shelter blocks (can't be broken)
  GLASS, // the waiting platform
  PAD0, PAD1, PAD2, PAD3, // the waiting platform's team pads
  WOOD, // placed wood (bought), slower to break than wool
  COUNT,
}

export const TEAMS = [
  { name: 'Red', color: '#e0453a', dark: '#9a2620' },
  { name: 'Blue', color: '#3d74e0', dark: '#23479a' },
  { name: 'Green', color: '#3fb950', dark: '#237a30' },
  { name: 'Yellow', color: '#f2c335', dark: '#a8801a' },
];
/** Which way each team's base is from the middle. */
export const TEAM_DIR: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const BASE_DIST = 32;
const DIA_DIST = 28;

export const wool = (team: number) => (B.WOOL0 + team) as B;
export const isBed = (b: number) => b >= B.BED0 && b <= B.BED3;
export const bedTeam = (b: number) => b - B.BED0;
export const isWool = (b: number) => b >= B.WOOL0 && b <= B.WOOL3;

/** Seconds to break a block with bare hands; Infinity can't be broken. */
export function breakTime(b: number, axe: boolean): number {
  if (isWool(b)) return 0.35;
  if (b === B.WOOD) return axe ? 0.6 : 2.2;
  if (b === B.OBSIDIAN) return 7;
  if (b === B.TNT) return 0.1;
  if (isBed(b)) return 1.2;
  return Infinity;
}
/** Burns away in fire. */
export const burns = (b: number) => isWool(b) || b === B.WOOD || b === B.PLANKS;

export interface Base { team: number; x: number; z: number; fx: number; fz: number; rx: number; rz: number }
export function base(team: number): Base {
  const [fx0, fz0] = TEAM_DIR[team];
  // f points from the base toward the middle; r is to its right
  const fx = -fx0, fz = -fz0;
  return { team, x: CX + fx0 * BASE_DIST, z: CZ + fz0 * BASE_DIST, fx, fz, rx: -fz, rz: fx };
}
/** A spot on a base, in steps right (u) and toward the middle (v). */
export const local = (b: Base, u: number, v: number) => ({ x: b.x + b.rx * u + b.fx * v, z: b.z + b.rz * u + b.fz * v });

export interface Spawner { kind: 'iron' | 'diamond' | 'emerald'; team: number; x: number; y: number; z: number }

export class World {
  data = new Uint8Array(W * H * D);
  /** 1 where a player placed the block (only those, and beds, can be broken). */
  placed = new Uint8Array(W * H * D);
  spawners: Spawner[] = [];
  villagers: { x: number; z: number; y: number; yaw: number; shop: 'iron' | 'diamond'; team: number }[] = [];
  beds: { team: number; cells: [number, number, number][] }[] = [];
  /** Called with each changed block (for the renderer). */
  onChange: ((x: number, y: number, z: number) => void) | null = null;

  constructor(public seed: number) { this.generate(); }

  idx(x: number, y: number, z: number) { return (y * D + z) * W + x; }
  in(x: number, y: number, z: number) { return x >= 0 && y >= 0 && z >= 0 && x < W && y < H && z < D; }
  get(x: number, y: number, z: number): number {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    return this.in(x, y, z) ? this.data[this.idx(x, y, z)] : B.AIR;
  }
  set(x: number, y: number, z: number, b: number, placed = false) {
    if (!this.in(x, y, z)) return;
    const i = this.idx(x, y, z);
    this.data[i] = b;
    this.placed[i] = placed && b !== B.AIR ? 1 : 0;
    this.onChange?.(x, y, z);
  }
  isPlaced(x: number, y: number, z: number) { return this.in(x, y, z) && this.placed[this.idx(x, y, z)] === 1; }
  solid(x: number, y: number, z: number) { return this.get(x, y, z) !== B.AIR; }

  private rand() {
    // mulberry32
    let t = (this.seed = (this.seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A round-ish island centred on x, z. */
  private island(x0: number, z0: number, r: number, top: B = B.GRASS) {
    for (let dx = -r - 1; dx <= r + 1; dx++) for (let dz = -r - 1; dz <= r + 1; dz++) {
      const d = Math.hypot(dx, dz) + this.rand() * 0.6;
      if (d > r + 0.5) continue;
      const x = Math.round(x0 + dx), z = Math.round(z0 + dz);
      this.set(x, GROUND, z, top);
      this.set(x, GROUND - 1, z, B.DIRT);
      const deep = Math.max(1, Math.round((r - d) * 0.8 + this.rand() * 1.5));
      for (let y = GROUND - 2; y >= GROUND - 1 - deep; y--) this.set(x, y, z, B.STONE);
    }
  }

  private generate() {
    // the middle: emeralds
    this.island(CX, CZ, 7);
    this.set(CX, GROUND, CZ, B.EMERALD);
    this.spawners.push({ kind: 'emerald', team: -1, x: CX + 0.5, y: GROUND + 1, z: CZ + 0.5 });
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let y = GROUND + 1; y <= GROUND + 3; y++) this.set(CX + dx, y, CZ + dz, B.LOG);
    // the corners: diamonds
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = CX + sx * DIA_DIST, z = CZ + sz * DIA_DIST;
      this.island(x, z, 3.2);
      this.set(x, GROUND, z, B.DIAMOND);
      this.spawners.push({ kind: 'diamond', team: -1, x: x + 0.5, y: GROUND + 1, z: z + 0.5 });
    }
    // the four bases
    for (let t = 0; t < 4; t++) {
      const b = base(t);
      this.island(b.x, b.z, 7);
      const at = (u: number, v: number, y: number, blk: B) => { const p = local(b, u, v); this.set(p.x, y, p.z, blk); };
      // the shelter: walls on three sides and a roof, open toward the bed
      for (let u = -2; u <= 2; u++) for (let v = -6; v <= -2; v++) {
        const wall = v === -6 || Math.abs(u) === 2;
        for (let y = GROUND + 1; y <= GROUND + 3; y++) if (wall) at(u, v, y, (Math.abs(u) === 2 && (v === -6 || v === -2)) ? B.LOG : B.HUT);
        at(u, v, GROUND + 4, B.HUT);
      }
      // door frame: keep the front open
      // the iron & gold spawner inside it
      at(0, -4, GROUND, B.IRON);
      const sp = local(b, 0, -4);
      this.spawners.push({ kind: 'iron', team: t, x: sp.x + 0.5, y: GROUND + 1, z: sp.z + 0.5 });
      // the bed, in front of the shelter, pointing at the middle
      const c1 = local(b, 0, 1), c2 = local(b, 0, 2);
      this.set(c1.x, GROUND + 1, c1.z, B.BED0 + t);
      this.set(c2.x, GROUND + 1, c2.z, B.BED0 + t);
      this.beds.push({ team: t, cells: [[c1.x, GROUND + 1, c1.z], [c2.x, GROUND + 1, c2.z]] });
      // two shopkeepers, one each side
      const yawTo = (u: number, v: number) => { const p = local(b, u, v), q = local(b, u, v + 1); return Math.atan2(q.x - p.x, q.z - p.z); };
      const l = local(b, -5, -1), r = local(b, 5, -1);
      this.villagers.push({ x: l.x + 0.5, z: l.z + 0.5, y: GROUND + 1, yaw: yawTo(-5, -1), shop: 'iron', team: t });
      this.villagers.push({ x: r.x + 0.5, z: r.z + 0.5, y: GROUND + 1, yaw: yawTo(5, -1), shop: 'diamond', team: t });
    }
    this.buildLobby();
  }

  /** The waiting platform high above the middle, with an arm toward each base ending in its team's pad. */
  buildLobby() {
    const y = LOBBY_Y;
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) this.set(CX + dx, y, CZ + dz, B.GLASS);
    for (let t = 0; t < 4; t++) {
      const [fx, fz] = TEAM_DIR[t];
      for (let s = 5; s <= 10; s++) for (let w = -1; w <= 1; w++) {
        const x = CX + fx * s + (fz ? w : 0), z = CZ + fz * s + (fx ? w : 0);
        this.set(x, y, z, s >= 8 ? B.PAD0 + t : B.GLASS);
      }
      // a button post at the end
      this.set(CX + fx * 11, y + 1, CZ + fz * 11, B.PAD0 + t);
    }
  }
  clearLobby() {
    for (let x = CX - 12; x <= CX + 12; x++) for (let z = CZ - 12; z <= CZ + 12; z++) for (let y = LOBBY_Y; y <= LOBBY_Y + 1; y++) if (this.get(x, y, z) !== B.AIR && !this.isPlaced(x, y, z)) this.set(x, y, z, B.AIR);
  }
  /** Which team's pad (if any) a spot on the waiting platform is next to. */
  padAt(x: number, z: number): number {
    for (let t = 0; t < 4; t++) {
      const [fx, fz] = TEAM_DIR[t];
      const px = CX + fx * 9.5 + 0.5, pz = CZ + fz * 9.5 + 0.5;
      if (Math.abs(x - px) < 2.2 && Math.abs(z - pz) < 2.2) return t;
    }
    return -1;
  }

  /** Where a team's players appear. */
  spawnPoint(team: number) {
    const p = local(base(team), 0, -3);
    return { x: p.x + 0.5, y: GROUND + 1, z: p.z + 0.5 };
  }
  lobbySpawn(i: number) {
    const a = i * 2.4;
    return { x: CX + 0.5 + Math.cos(a) * 2, y: LOBBY_Y + 1, z: CZ + 0.5 + Math.sin(a) * 2 };
  }

  /** Steps along a ray, block by block. Returns the first solid block and the face it hit. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
    const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity, tdz = dz ? Math.abs(1 / dz) : Infinity;
    let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : Infinity;
    let ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : Infinity;
    let tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    while (t <= max) {
      const b = this.get(x, y, z);
      if (b !== B.AIR) return { x, y, z, nx, ny, nz, t, b };
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }
}

// ---------- walking ----------
export const PW = 0.3; // half width
export const PH = 1.8;
export const EYE = 1.6;
export const SPEED = 4.6;
const GRAV = 30, JUMP = 9.2;

export interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; ground: boolean; kx: number; kz: number }
export const body = (x: number, y: number, z: number): Body => ({ x, y, z, vx: 0, vy: 0, vz: 0, ground: false, kx: 0, kz: 0 });

function hits(w: World, x: number, y: number, z: number) {
  for (let bx = Math.floor(x - PW); bx <= Math.floor(x + PW - 1e-6); bx++)
    for (let by = Math.floor(y); by <= Math.floor(y + PH - 1e-6); by++)
      for (let bz = Math.floor(z - PW); bz <= Math.floor(z + PW - 1e-6); bz++)
        if (w.solid(bx, by, bz)) return true;
  return false;
}

/** Moves a body one step. `fwd`/`side` are -1…1, `yaw` is the way it faces. */
export function step(w: World, b: Body, dt: number, fwd: number, side: number, yaw: number, jump: boolean, edgeGuard = false) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  // forward is -z when yaw = 0
  let mx = -sin * fwd + cos * side, mz = -cos * fwd - sin * side;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const accel = b.ground ? 14 : 4;
  b.vx += (mx * SPEED - b.vx) * Math.min(1, accel * dt);
  b.vz += (mz * SPEED - b.vz) * Math.min(1, accel * dt);
  // knockback fades
  b.kx *= Math.pow(0.02, dt); b.kz *= Math.pow(0.02, dt);
  if (jump && b.ground) { b.vy = JUMP; b.ground = false; }
  b.vy = Math.max(-40, b.vy - GRAV * dt);
  const dx = (b.vx + b.kx) * dt, dy = b.vy * dt, dz = (b.vz + b.kz) * dt;
  // move one axis at a time
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.25) || 1;
  b.ground = false;
  for (let i = 0; i < n; i++) {
    const nx = b.x + dx / n;
    if (!hits(w, nx, b.y, b.z) && !(edgeGuard && wouldFall(w, b, nx, b.z))) b.x = nx; else { b.vx = 0; b.kx = 0; }
    const nz = b.z + dz / n;
    if (!hits(w, b.x, b.y, nz) && !(edgeGuard && wouldFall(w, b, b.x, nz))) b.z = nz; else { b.vz = 0; b.kz = 0; }
    const ny = b.y + dy / n;
    if (!hits(w, b.x, ny, b.z)) b.y = ny;
    else {
      if (dy < 0) { b.ground = true; b.y = Math.floor(ny) + 1; } // land on the block
      else b.y = Math.ceil(ny + PH) - PH - 0.001;
      b.vy = 0;
      break;
    }
  }
  if (!b.ground && b.vy <= 0 && hits(w, b.x, b.y - 0.05, b.z)) b.ground = true;
}

/** Sneak-style guard used by bots: stepping here would leave nothing under the feet. */
function wouldFall(w: World, b: Body, x: number, z: number) {
  // on the ground: something right under a corner; in the air: something not far below
  const depth = b.ground ? 1 : 5;
  for (const ox of [-PW, PW]) for (const oz of [-PW, PW]) for (let d = 1; d <= depth; d++) if (w.solid(Math.floor(x + ox), Math.floor(b.y - d + 0.5), Math.floor(z + oz))) return false;
  return true;
}

/** Does a block cell overlap a body standing at x, y, z? */
export function overlaps(cx: number, cy: number, cz: number, x: number, y: number, z: number) {
  return cx + 1 > x - PW && cx < x + PW && cy + 1 > y && cy < y + PH && cz + 1 > z - PW && cz < z + PW;
}

/** Where a ray first meets a standing body; -1 if it misses. */
export function rayBody(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number, pad = 0.1) {
  const min = [x - PW - pad, y - pad, z - PW - pad], max = [x + PW + pad, y + PH + pad, z + PW + pad];
  const o = [ox, oy, oz], d = [dx, dy, dz];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > max[i]) return -1; continue; }
    let a = (min[i] - o[i]) / d[i], b = (max[i] - o[i]) / d[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

export const dirOf = (yaw: number, pitch: number) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
