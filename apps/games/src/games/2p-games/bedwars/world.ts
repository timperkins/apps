// Bed Wars world: a block grid with the islands, plus the walking and block-picking maths that the
// host, the friends and the bots all share. Every computer builds the same map from scratch, and the
// host sends only the blocks that changed.

export const W = 112, H = 56, D = 112; // x, y, z in blocks
export const CX = W / 2, CZ = D / 2;
export const GROUND = 20; // the top block of the islands; you stand at y = GROUND + 1
export const LOBBY_Y = 44; // the waiting platform's floor
export const VOID_Y = -6; // fall below this and you're out
export const NT = 6; // teams
export const BUILD_TOP = GROUND + 22; // nobody builds above this
// the battle arena for players who are out, high up in a corner; the parkour course starts from it
export const ARENA = { x: 14, z: 14, y: 46, r: 7 };

export enum B {
  AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, PLANKS = 4, OBSIDIAN = 5, TNT = 6,
  WOOL0 = 7, // 7–12: team wool
  BED0 = 13, // 13–18: team beds
  IRON = 19, GOLD = 20, DIAMOND = 21, EMERALD = 22, // spawner blocks
  LOG = 23, HUT = 24, // shelter blocks (can't be broken)
  GLASS = 25, // the waiting platform
  PAD0 = 26, // 26–31: the waiting platform's team pads
  WOOD = 32, // placed wood (bought), slower to break than wool
  LADDER = 33, WEB = 34, PLATE = 35, PISTON = 36, // parkour
  CHEST = 37, // the golden apple chest
  ARENA = 38, // arena floor
}

export const TEAMS = [
  { name: 'Red', color: '#e0453a', dark: '#9a2620' },
  { name: 'Blue', color: '#3d74e0', dark: '#23479a' },
  { name: 'Green', color: '#3fb950', dark: '#237a30' },
  { name: 'Yellow', color: '#f2c335', dark: '#a8801a' },
  { name: 'Purple', color: '#9b59d0', dark: '#62308e' },
  { name: 'Orange', color: '#f08a24', dark: '#a8580f' },
];
export const TEAM_CAP = 2;
const BASE_DIST = 34;
const DIA_DIST = 24;
/** Which way each team's base is from the middle (round the clock, starting at the top). */
export const TEAM_ANGLE = (t: number) => -Math.PI / 2 + t * Math.PI / 3;

export const wool = (team: number) => B.WOOL0 + team;
export const isBed = (b: number) => b >= B.BED0 && b < B.BED0 + NT;
export const bedTeam = (b: number) => b - B.BED0;
export const isWool = (b: number) => b >= B.WOOL0 && b < B.WOOL0 + NT;
export const isPad = (b: number) => b >= B.PAD0 && b < B.PAD0 + NT;
/** Blocks you walk through. */
export const passable = (b: number) => b === B.AIR || b === B.LADDER || b === B.WEB || b === B.PLATE;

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
  const a = TEAM_ANGLE(team);
  const dx = Math.cos(a), dz = Math.sin(a);
  // f points from the base toward the middle (snapped to a straight line, so buildings stay neat); r is to its right
  const [fx, fz] = Math.abs(dx) > Math.abs(dz) + 0.01 ? [-Math.sign(dx), 0] : [0, -Math.sign(dz)];
  return { team, x: Math.round(CX + dx * BASE_DIST), z: Math.round(CZ + dz * BASE_DIST), fx, fz, rx: -fz, rz: fx };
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
  chests: { team: number; x: number; y: number; z: number }[] = [];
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
    if (this.data[i] === b && this.placed[i] === (placed && b !== B.AIR ? 1 : 0)) return;
    this.data[i] = b;
    this.placed[i] = placed && b !== B.AIR ? 1 : 0;
    this.onChange?.(x, y, z);
  }
  isPlaced(x: number, y: number, z: number) { return this.in(x, y, z) && this.placed[this.idx(x, y, z)] === 1; }
  /** Something you can't walk through. */
  solid(x: number, y: number, z: number) { return !passable(this.get(x, y, z)); }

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
      this.column(Math.round(x0 + dx), Math.round(z0 + dz), Math.max(1, Math.round((r - d) * 0.8 + this.rand() * 1.5)), top);
    }
  }
  private column(x: number, z: number, deep: number, top: B = B.GRASS) {
    this.set(x, GROUND, z, top);
    this.set(x, GROUND - 1, z, B.DIRT);
    for (let y = GROUND - 2; y >= GROUND - 1 - deep; y--) this.set(x, y, z, B.STONE);
  }

  private generate() {
    // the middle: emeralds
    this.island(CX, CZ, 7);
    this.set(CX, GROUND, CZ, B.EMERALD);
    this.spawners.push({ kind: 'emerald', team: -1, x: CX + 0.5, y: GROUND + 1, z: CZ + 0.5 });
    for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) for (let y = GROUND + 1; y <= GROUND + 3; y++) this.set(CX + dx, y, CZ + dz, B.LOG);
    // between the bases: diamonds
    for (let i = 0; i < NT; i++) {
      const a = TEAM_ANGLE(i) + Math.PI / 6;
      const x = Math.round(CX + Math.cos(a) * DIA_DIST), z = Math.round(CZ + Math.sin(a) * DIA_DIST);
      this.island(x, z, 3.2);
      this.set(x, GROUND, z, B.DIAMOND);
      this.spawners.push({ kind: 'diamond', team: -1, x: x + 0.5, y: GROUND + 1, z: z + 0.5 });
    }
    // the bases
    for (let t = 0; t < NT; t++) {
      const b = base(t);
      this.island(b.x, b.z, 7.5);
      const at = (u: number, v: number, y: number, blk: B) => { const p = local(b, u, v); this.set(p.x, y, p.z, blk); };
      // solid ground under the shelter and the chest behind it
      for (let u = -3; u <= 3; u++) for (let v = -9; v <= -1; v++) { const p = local(b, u, v); if (this.get(p.x, GROUND, p.z) === B.AIR) this.column(p.x, p.z, 2); }
      // the shelter: walls on three sides and a roof, open toward the bed
      for (let u = -3; u <= 3; u++) for (let v = -7; v <= -2; v++) {
        const wall = v === -7 || Math.abs(u) === 3;
        const corner = Math.abs(u) === 3 && (v === -7 || v === -2);
        for (let y = GROUND + 1; y <= GROUND + 3; y++) if (wall) at(u, v, y, corner ? B.LOG : B.HUT);
        at(u, v, GROUND + 4, B.HUT);
      }
      // the iron & gold spawner inside it
      at(0, -5, GROUND, B.IRON);
      const sp = local(b, 0, -5);
      this.spawners.push({ kind: 'iron', team: t, x: sp.x + 0.5, y: GROUND + 1, z: sp.z + 0.5 });
      // the bed, in front of the shelter, pointing at the middle
      const c1 = local(b, 0, 1), c2 = local(b, 0, 2);
      this.set(c1.x, GROUND + 1, c1.z, B.BED0 + t);
      this.set(c2.x, GROUND + 1, c2.z, B.BED0 + t);
      this.beds.push({ team: t, cells: [[c1.x, GROUND + 1, c1.z], [c2.x, GROUND + 1, c2.z]] });
      // two shopkeepers inside the shelter, at the back, facing the door
      const face = Math.atan2(-b.fx, -b.fz) + Math.PI;
      for (const [u, shop] of [[-2, 'iron'], [2, 'diamond']] as const) {
        const p = local(b, u, -6);
        this.villagers.push({ x: p.x + 0.5, z: p.z + 0.5, y: GROUND + 1, yaw: face, shop, team: t });
      }
      // the golden apple chest behind the shelter
      const ch = local(b, 0, -8);
      this.set(ch.x, GROUND + 1, ch.z, B.CHEST);
      this.chests.push({ team: t, x: ch.x, y: GROUND + 1, z: ch.z });
    }
    this.buildLobby();
    this.buildArena();
  }

  /** The round waiting platform high above the middle, with a coloured pad for each team. */
  buildLobby() {
    const y = LOBBY_Y;
    for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) if (Math.hypot(dx, dz) <= 9.6) this.set(CX + dx, y, CZ + dz, B.GLASS);
    for (let t = 0; t < NT; t++) {
      const p = this.padCenter(t);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) this.set(Math.floor(p.x) + dx, y, Math.floor(p.z) + dz, B.PAD0 + t);
      // a button post
      const a = TEAM_ANGLE(t);
      this.set(Math.floor(CX + 0.5 + Math.cos(a) * 9.4), y + 1, Math.floor(CZ + 0.5 + Math.sin(a) * 9.4), B.PAD0 + t);
    }
  }
  private padCenter(t: number) { const a = TEAM_ANGLE(t); return { x: CX + 0.5 + Math.cos(a) * 7, z: CZ + 0.5 + Math.sin(a) * 7 }; }
  clearLobby() {
    for (let x = CX - 11; x <= CX + 11; x++) for (let z = CZ - 11; z <= CZ + 11; z++) for (let y = LOBBY_Y; y <= LOBBY_Y + 1; y++) if (this.get(x, y, z) !== B.AIR && !this.isPlaced(x, y, z)) this.set(x, y, z, B.AIR);
  }
  /** Which team's pad (if any) a spot on the waiting platform is next to. */
  padAt(x: number, z: number): number {
    for (let t = 0; t < NT; t++) {
      const p = this.padCenter(t);
      if (Math.hypot(x - p.x, z - p.z) < 2.3) return t;
    }
    return -1;
  }

  /** A walled stone square for players who are out to fight in, with gaps where the parkour leaves and comes back. */
  private buildArena() {
    const { x: ax, z: az, y, r } = ARENA;
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      this.set(ax + dx, y, az + dz, (dx + dz) % 2 ? B.ARENA : B.STONE);
      const edge = Math.abs(dx) === r || Math.abs(dz) === r;
      if (edge && !(dx === r && Math.abs(dz) <= 1) && !(dz === r && Math.abs(dx) <= 1)) this.set(ax + dx, y + 1, az + dz, B.GLASS);
    }
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) for (let yy = y + 1; yy <= y + 3; yy++) this.set(ax + dx, yy, az + dz, B.LOG);
  }
  inArena(x: number, y: number, z: number) {
    return Math.abs(x - ARENA.x - 0.5) < ARENA.r + 0.5 && Math.abs(z - ARENA.z - 0.5) < ARENA.r + 0.5 && y > ARENA.y - 0.5 && y < ARENA.y + 6;
  }
  arenaSpawn(i: number) {
    const a = i * 2.1;
    return { x: ARENA.x + 0.5 + Math.cos(a) * 4, y: ARENA.y + 1, z: ARENA.z + 0.5 + Math.sin(a) * 4 };
  }

  /** Inside a team's shelter (under its roof, between its walls). */
  inShelter(team: number, x: number, y: number, z: number) {
    const b = base(team);
    const dx = x - 0.5 - b.x, dz = z - 0.5 - b.z;
    const u = dx * b.rx + dz * b.rz, v = dx * b.fx + dz * b.fz;
    return Math.abs(u) < 2.7 && v > -6.9 && v < -1.5 && y > GROUND + 0.5 && y < GROUND + 4;
  }

  /** Where a team's players appear. */
  spawnPoint(team: number) {
    const p = local(base(team), 0, -3);
    return { x: p.x + 0.5, y: GROUND + 1, z: p.z + 0.5 };
  }
  lobbySpawn(i: number) {
    const a = i * 1.15;
    return { x: CX + 0.5 + Math.cos(a) * 3.5, y: LOBBY_Y + 1, z: CZ + 0.5 + Math.sin(a) * 3.5 };
  }

  /** Steps along a ray, block by block. Returns the first non-air block and the face it hit. */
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
/** Is the body touching a block of this kind? */
export function touching(w: World, b: Body, kind: number) {
  for (let bx = Math.floor(b.x - PW - 0.05); bx <= Math.floor(b.x + PW + 0.05); bx++)
    for (let by = Math.floor(b.y); by <= Math.floor(b.y + PH - 1e-6); by++)
      for (let bz = Math.floor(b.z - PW - 0.05); bz <= Math.floor(b.z + PW + 0.05); bz++)
        if (w.get(bx, by, bz) === kind) return true;
  return false;
}

export interface StepOpts {
  /** 'bot': never walk or jump off an edge; 'crouch': don't walk off an edge (and go slower). */
  guard?: 'bot' | 'crouch';
  /** Speed multiplier (holding up a shield). */
  slow?: number;
}

/** Moves a body one step. `fwd`/`side` are -1…1, `yaw` is the way it faces. */
export function step(w: World, b: Body, dt: number, fwd: number, side: number, yaw: number, jump: boolean, o: StepOpts = {}) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  // forward is -z when yaw = 0
  let mx = -sin * fwd + cos * side, mz = -cos * fwd - sin * side;
  const m = Math.hypot(mx, mz);
  if (m > 1) { mx /= m; mz /= m; }
  const web = touching(w, b, B.WEB);
  const ladder = touching(w, b, B.LADDER);
  let speed = SPEED * (o.slow ?? 1) * (o.guard === 'crouch' ? 0.35 : 1);
  if (web) speed *= 0.25;
  const accel = b.ground || web ? 14 : 4;
  b.vx += (mx * speed - b.vx) * Math.min(1, accel * dt);
  b.vz += (mz * speed - b.vz) * Math.min(1, accel * dt);
  // knockback fades
  b.kx *= Math.pow(0.02, dt); b.kz *= Math.pow(0.02, dt);
  if (ladder) {
    // climb when pushing forward or jumping, slide down slowly otherwise
    b.vy = jump || fwd > 0 ? 3.6 : o.guard === 'crouch' ? 0 : Math.max(b.vy - GRAV * dt, -2.5);
  } else {
    if (jump && (b.ground || web)) { b.vy = web ? 2 : JUMP; b.ground = false; }
    b.vy = Math.max(-40, b.vy - GRAV * dt);
    if (web) b.vy = Math.max(-1.5, Math.min(1.5, b.vy));
  }
  const dx = (b.vx + b.kx) * dt, dy = b.vy * dt, dz = (b.vz + b.kz) * dt;
  const guard = o.guard;
  // move one axis at a time
  const n = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.25) || 1;
  const wasGround = b.ground;
  b.ground = false;
  for (let i = 0; i < n; i++) {
    const nx = b.x + dx / n;
    if (!hits(w, nx, b.y, b.z) && !(guard && wouldFall(w, b, nx, b.z, guard, wasGround))) b.x = nx; else { b.vx = 0; b.kx = 0; }
    const nz = b.z + dz / n;
    if (!hits(w, b.x, b.y, nz) && !(guard && wouldFall(w, b, b.x, nz, guard, wasGround))) b.z = nz; else { b.vz = 0; b.kz = 0; }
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

/** Would stepping here leave nothing under the feet? */
function wouldFall(w: World, b: Body, x: number, z: number, guard: 'bot' | 'crouch', ground: boolean) {
  if (guard === 'crouch' && !ground) return false;
  // on the ground: something right under a corner; a bot in the air: something not far below
  const depth = ground ? 1 : 5;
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
