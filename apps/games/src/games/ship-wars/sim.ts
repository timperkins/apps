// Ship Wars rules, world, physics and bots, from Tim's handwritten page. No DOM: the host runs the real game here,
// and every player's own screen uses the World and step() parts to move their own sailor right away.
//
// The world is a grid of 1 x 1 x 1 blocks (y is up, the sea is at y = 0). In the middle floats the lobby platform
// with three pads (2, 4 or 6 ships). Ships are built from blocks around it: hull, deck, railings (drawn like a
// little fence), a cabin, masts, sails and a flag. Break 60% of a ship's blocks and it sinks.

import { DEFAULT_CHARACTER, cleanCharacter, randomCharacter, type Character } from '../../hub/character';

export const MAX_PLAYERS = 12;
export type Mode = 2 | 4 | 6;
export const MODES: Mode[] = [2, 4, 6];
export const COUNTDOWN = 30;
export const ROUND_MAX = 10 * 60;
export const SINK_AT = 0.6;
export const OVER_TIME = 9;
export const RESPAWN = 5;
/** Sailors on each ship (bots fill the empty spots). Fewer ships means bigger ships and bigger crews. */
export const CREW: Record<Mode, number> = { 2: 4, 4: 3, 6: 2 };
export const SHIP_COLORS = [
  { name: 'Red', hex: 0xe0443c, css: '#e0443c' },
  { name: 'Blue', hex: 0x3c7be0, css: '#3c7be0' },
  { name: 'Green', hex: 0x3cb85a, css: '#3cb85a' },
  { name: 'Yellow', hex: 0xf0c43a, css: '#f0c43a' },
  { name: 'Purple', hex: 0x9a5ae0, css: '#9a5ae0' },
  { name: 'Orange', hex: 0xf08a3a, css: '#f08a3a' },
];

// ---------- blocks ----------
export const B = { hull: 1, deck: 2, rail: 3, cabin: 4, roof: 5, mast: 6, sail: 7, flag: 8, stone: 9, trim: 10, spawn: 11 } as const;
export const BLOCK_TYPES = 12;
export const BLOCK_HP = [0, 5, 3, 2, 3, 3, 6, 1, 1, 0, 5, 4];
export const SOLID = [false, true, true, true, true, true, true, false, false, true, true, false];
/** Tim's second page: 12 spawn points on each ship, in 4 rows of 3, and you can break them. */
export const SPAWNS = 12;
/** Tim's second page: 3.5 seconds in the water (without your boat) and you drown. */
export const DROWN_TIME = 3.5;

export const key = (x: number, y: number, z: number) => (y + 16) * 1048576 + (z + 512) * 1024 + (x + 512);
export const unkey = (k: number): [number, number, number] => [(k % 1024) - 512, Math.floor(k / 1048576) - 16, (Math.floor(k / 1024) % 1024) - 512];

export interface Blk { t: number; hp: number; s: number }
export interface Ship { c: number; alongX: boolean; total: number; broken: number; sunk: boolean; cx: number; cz: number; spawn: [number, number, number]; keys: number[] }

/** Platform size and the three pads on it (Tim's page: one for 2 ships, one for 6 ships, one for 4 ships). */
export const PLAT = 7;
export const PLAT_Y = 3;
export const PADS: { mode: Mode; x: number; z: number }[] = [
  { mode: 2, x: -4, z: -3 },
  { mode: 4, x: 0, z: -3 },
  { mode: 6, x: 4, z: -3 },
];
export const PAD_R = 1.3;

const DIMS: Record<Mode, { L: number; W: number; R: number }> = {
  2: { L: 40, W: 13, R: 34 },
  4: { L: 32, W: 11, R: 40 },
  6: { L: 26, W: 9, R: 46 },
};

/** One ship's blocks in its own coordinates: lx from stern (0) to bow, lz across. */
function shipShape(mode: Mode): [number, number, number, number][] {
  const { L, W } = DIMS[mode];
  const base = Math.floor(W / 2);
  const hw = (lx: number) => {
    if (lx < 0 || lx >= L) return -1;
    if (lx < 2) return base - 1;
    const b0 = L * 0.62;
    if (lx <= b0) return base;
    return Math.max(0, Math.round(base * (1 - ((lx - b0) / (L - 1 - b0)) * 0.9)));
  };
  const inside = (lx: number, lz: number) => hw(lx) >= 0 && Math.abs(lz) <= hw(lx);
  const edge = (lx: number, lz: number) => inside(lx, lz) && (!inside(lx + 1, lz) || !inside(lx - 1, lz) || !inside(lx, lz + 1) || !inside(lx, lz - 1));
  const out: [number, number, number, number][] = [];
  for (let lx = 0; lx < L; lx++) {
    for (let lz = -base; lz <= base; lz++) {
      if (!inside(lx, lz)) continue;
      if (edge(lx, lz)) out.push([lx, -1, lz, B.hull], [lx, 0, lz, B.hull], [lx, 1, lz, B.trim], [lx, 2, lz, B.rail]);
      else out.push([lx, 1, lz, B.deck]);
    }
  }
  // the cabin at the back, with a door toward the bow and little windows
  const c0 = 2, c1 = Math.round(L * 0.2), cz = base - 2;
  for (let lx = c0; lx <= c1; lx++) {
    for (let lz = -cz; lz <= cz; lz++) {
      const wall = lx === c0 || lx === c1 || Math.abs(lz) === cz;
      for (let y = 2; y <= 4; y++) {
        if (!wall) continue;
        if (lx === c1 && Math.abs(lz) <= 0 && y < 4) continue; // door
        if (y === 3 && Math.abs(lz) === cz && lx % 3 === 1) continue; // windows
        out.push([lx, y, lz, B.cabin]);
      }
      out.push([lx, 5, lz, B.roof]);
    }
  }
  // 12 spawn points, 4 rows of 3, on the deck between the cabin and the bow
  const masts = [Math.round(L * 0.45), Math.round(L * 0.72)];
  let rows = 0;
  for (let lx = c1 + 2; rows < 4 && lx < L - 3; lx += 2) {
    if (masts.includes(lx)) lx++;
    for (const lz of [-2, 0, 2]) out.push([lx, 2, lz, B.spawn]);
    rows++;
  }
  // two masts with sails and a flag on top
  for (const m of masts) {
    for (let y = 2; y <= 11; y++) out.push([m, y, 0, B.mast]);
    const s = Math.max(1, hw(m) - 1);
    for (let y = 5; y <= 10; y++) for (let lz = -s; lz <= s; lz++) out.push([m + 1, y, lz, B.sail]);
    out.push([m, 12, 0, B.flag], [m, 12, 1, B.flag], [m, 11, 1, B.flag]);
  }
  return out;
}

export class World {
  blocks = new Map<number, Blk>();
  ships: Ship[] = [];
  mode: Mode | 0 = 0;
  /** Bumped on every change, so the drawing knows to rebuild. */
  version = 0;
  shipVersion: number[] = [];

  constructor() {
    for (let x = -PLAT; x <= PLAT; x++) for (let z = -PLAT; z <= PLAT; z++) this.blocks.set(key(x, PLAT_Y - 1, z), { t: B.stone, hp: 0, s: -1 });
  }
  get(x: number, y: number, z: number) { return this.blocks.get(key(x, y, z)); }
  solidAt(x: number, y: number, z: number) {
    const b = this.blocks.get(key(x, y, z));
    return !!b && SOLID[b.t];
  }

  clearShips() {
    for (const s of this.ships) for (const k of s.keys) this.blocks.delete(k);
    this.ships = [];
    this.mode = 0;
    this.shipVersion = [];
    this.version++;
  }

  build(mode: Mode) {
    this.clearShips();
    this.mode = mode;
    const { L, R } = DIMS[mode];
    const shape = shipShape(mode);
    for (let i = 0; i < mode; i++) {
      const th = (2 * Math.PI * i) / mode;
      const cx = Math.round(Math.cos(th) * R), cz = Math.round(Math.sin(th) * R);
      const tx = -Math.sin(th), tz = Math.cos(th);
      const alongX = Math.abs(tx) > Math.abs(tz) + 0.01;
      const dir = (alongX ? tx : tz) >= 0 ? 1 : -1;
      const half = Math.floor(L / 2);
      const place = (lx: number, lz: number): [number, number] => {
        const off = (lx - half) * dir;
        return alongX ? [cx + off, cz + lz] : [cx + lz, cz + off];
      };
      const keys: number[] = [];
      for (const [lx, y, lz, t] of shape) {
        const [x, z] = place(lx, lz);
        const k = key(x, y, z);
        this.blocks.set(k, { t, hp: BLOCK_HP[t], s: i });
        keys.push(k);
      }
      const [sx, sz] = place(Math.round(L * 0.58), 2);
      this.ships.push({ c: i, alongX, total: keys.length, broken: 0, sunk: false, cx, cz, spawn: [sx + 0.5, 2.01, sz + 0.5], keys });
      this.shipVersion.push(0);
    }
    this.version++;
  }

  /** Sets a block's health (0 removes it). Returns the block as it was. */
  setHp(k: number, hp: number) {
    const b = this.blocks.get(k);
    if (!b || b.s < 0) return undefined;
    const was = { ...b };
    if (hp <= 0) {
      this.blocks.delete(k);
      if (this.ships[b.s]) this.ships[b.s].broken++;
    } else b.hp = hp;
    this.version++;
    if (this.shipVersion[b.s] !== undefined) this.shipVersion[b.s]++;
    return was;
  }
}

// ---------- moving ----------
export const RAD = 0.3, HEIGHT = 1.6, GRAV = 24, JUMP = 8.4;
export const WALK = 0, BOAT = 1, PLANE = 2;
export const SPEED = { walk: 5.5, swim: 2.6, boat: 11, plane: 22 };

export interface Body { x: number; y: number; z: number; vy: number; kx: number; kz: number; ground: boolean; water: boolean; stuck: number }
export const newBody = (x: number, y: number, z: number): Body => ({ x, y, z, vy: 0, kx: 0, kz: 0, ground: false, water: false, stuck: 0 });

function overlaps(w: World, x: number, y: number, z: number) {
  for (let bx = Math.floor(x - RAD); bx <= Math.floor(x + RAD - 1e-6); bx++)
    for (let bz = Math.floor(z - RAD); bz <= Math.floor(z + RAD - 1e-6); bz++)
      for (let by = Math.floor(y); by <= Math.floor(y + HEIGHT - 1e-6); by++)
        if (w.solidAt(bx, by, bz)) return true;
  return false;
}

/**
 * Moves a body one step. (mx, mz) is the wanted direction (length up to 1). In water you swim, or race along in
 * your boat; walk into a wall while holding jump (or from the water) and you climb it. A plane flies along
 * (fx, fy, fz) and ignores gravity.
 */
export function step(w: World, b: Body, mx: number, mz: number, jump: boolean, mode: number, dt: number, fly?: [number, number, number]) {
  b.kx *= Math.exp(-3 * dt);
  b.kz *= Math.exp(-3 * dt);
  if (mode === PLANE && fly) {
    const sp = SPEED.plane * Math.max(0.3, Math.min(1, Math.hypot(mx, mz) || 0.3));
    const moves: [number, number, number][] = [[fly[0] * sp * dt, 0, 0], [0, fly[1] * sp * dt, 0], [0, 0, fly[2] * sp * dt]];
    for (const [dx, dy, dz] of moves) {
      const ny = Math.max(0.4, Math.min(30, b.y + dy));
      if (!overlaps(w, b.x + dx, ny, b.z + dz)) { b.x += dx; b.y = ny; b.z += dz; }
    }
    b.vy = 0;
    b.ground = false;
    b.water = false;
    clampWorld(b);
    return;
  }
  b.water = b.y < -0.3;
  const speed = b.water ? (mode === BOAT ? SPEED.boat : SPEED.swim) : SPEED.walk;
  const vx = mx * speed + b.kx, vz = mz * speed + b.kz;
  let blocked = false;
  const tryMove = (dx: number, dz: number) => {
    if (!dx && !dz) return;
    const nx = b.x + dx, nz = b.z + dz;
    if (!overlaps(w, nx, b.y, nz)) { b.x = nx; b.z = nz; return; }
    if (b.ground) {
      const lift = Math.floor(b.y + 1e-3) + 1 - b.y + 0.001;
      if (lift <= 1.05 && !overlaps(w, nx, b.y + lift, nz) && !overlaps(w, b.x, b.y + lift, b.z)) {
        b.y += lift; b.x = nx; b.z = nz;
        return;
      }
    }
    blocked = true;
  };
  tryMove(vx * dt, 0);
  tryMove(0, vz * dt);
  if (blocked && (jump || b.water)) {
    b.vy = 5;
  } else if (b.water) {
    if (jump && mode !== BOAT && b.y < -0.6) b.vy = 9.5;
    else if (b.vy <= 0 || b.y < -0.2) b.vy += ((-0.9 - b.y) * 10 - b.vy * 3) * dt;
    else b.vy -= GRAV * dt;
  } else {
    b.vy -= GRAV * dt;
    if (jump && b.ground) b.vy = JUMP;
  }
  const ny = b.y + b.vy * dt;
  if (!overlaps(w, b.x, ny, b.z)) {
    b.y = ny;
    b.ground = false;
  } else {
    if (b.vy < 0) {
      const top = Math.floor(ny) + 1;
      if (!overlaps(w, b.x, top, b.z)) b.y = top;
      b.ground = true;
    }
    b.vy = 0;
  }
  if (b.y < -1.6) { b.y = -1.6; b.vy = Math.max(b.vy, 0); }
  clampWorld(b);
}

function clampWorld(b: Body) {
  const L = 110;
  b.x = Math.max(-L, Math.min(L, b.x));
  b.z = Math.max(-L, Math.min(L, b.z));
}

/** Where a ray first hits a solid block (or a sail), up to max far. */
export function rayBlock(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
  for (let d = 0.2; d < max; d += 0.12) {
    const x = ox + dx * d, y = oy + dy * d, z = oz + dz * d;
    const k = key(Math.floor(x), Math.floor(y), Math.floor(z));
    if (w.blocks.has(k)) return { k, d, x, y, z };
    if (y < 0) return { k: -1, d, x, y, z };
  }
  return null;
}

// ---------- items ----------
export interface Item { id: string; name: string; icon: string; price: number; kind: 'melee' | 'boat' | 'plane' | 'shoot' | 'bomb' | 'rocket'; cd: number; reach?: number; bd?: number; pd?: number; n?: number; kb?: number; range?: number; about: string }
/** Slots 1-9 and 0. Slot 1 (bat) and 2 (boat) everyone has; the rest are in the shop, in the order on Tim's page. */
export const ITEMS: Item[] = [
  { id: 'bat', name: 'Bat', icon: '🏏', price: 0, kind: 'melee', cd: 0.45, reach: 2.0, bd: 1, pd: 12, n: 1, kb: 7, about: 'Breaks blocks and bonks sailors.' },
  { id: 'boat', name: 'Boat', icon: '🛶', price: 0, kind: 'boat', cd: 0, about: 'Your tiny boat: hold it in the water to zoom to other ships.' },
  { id: 'plane', name: 'Plane', icon: '✈️', price: 500, kind: 'plane', cd: 0, pd: 95, about: 'Fly fast anywhere. Crash into a sailor for 95 damage. You trade one of your other items for it.' },
  { id: 'gun', name: 'Gun', icon: '🔫', price: 150, kind: 'shoot', cd: 0.22, pd: 14, bd: 1, range: 45, about: 'Fast shots: 14 damage, chips blocks.' },
  { id: 'sniper', name: 'Sniper', icon: '🎯', price: 300, kind: 'shoot', cd: 1.4, pd: 65, bd: 2, range: 140, about: 'Slow but far: 65 damage.' },
  { id: 'hammer', name: 'Hammer', icon: '🔨', price: 120, kind: 'melee', cd: 0.55, reach: 2.2, bd: 2, pd: 18, n: 2, kb: 8, about: 'Breaks blocks twice as fast, two at a time.' },
  { id: 'golden', name: 'Golden Hammer', icon: '🌟', price: 450, kind: 'melee', cd: 0.6, reach: 2.6, bd: 3, pd: 28, n: 6, kb: 10, about: 'Smashes a big chunk of ship at once.' },
  { id: 'sword', name: 'Sword', icon: '🗡️', price: 200, kind: 'melee', cd: 0.35, reach: 2.4, bd: 0, pd: 40, n: 0, kb: 6, about: 'Doesn\'t break ships, but 40 damage to sailors and bots.' },
  { id: 'bomb', name: 'Bomb', icon: '💣', price: 150, kind: 'bomb', cd: 0.8, bd: 4, pd: 60, about: '3 bombs. Throw one, it blows up in 2 seconds.' },
  { id: 'bazooka', name: 'Bazooka', icon: '🚀', price: 500, kind: 'rocket', cd: 1.8, bd: 3, pd: 50, about: 'Rockets that blow up ships from far away.' },
];
/** The shop items someone has (slots 3 to 0). */
export const ownedShopItems = (owned: number) => ITEMS.map((_, j) => j).filter((j) => j >= 2 && owned & (1 << j));
export const SLOT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
export const PLANE_SLOT = 2, BOMB_SLOT = 8;
/** Ship Bucks. Tim's second page: 5 for every 1% of a ship you destroy. */
export const MONEY = { percent: 5, ko: 30, win: 250, sink: 60 };

// ---------- messages ----------
export type Phase = 'lobby' | 'count' | 'round' | 'over';
export type ToHost =
  | { t: 'hi'; name: string; look?: Character }
  | { t: 'drown' }
  | { t: 'p'; x: number; y: number; z: number; yaw: number; pitch: number; m: number; s: number }
  | { t: 'use'; s: number; x: number; y: number; z: number; dx: number; dy: number; dz: number }
  | { t: 'buy'; i: number; drop?: number }
  | { t: 'pick'; ship: number }
  | { t: 'start' };
export type ToFriend =
  | { t: 'welcome'; id: number }
  | { t: 'full' }
  | { t: 'world'; mode: number; mods: number[] }
  /** Block changes, four numbers each: key, health (0 = broken), type (-1 when the ship sank) and ship. */
  | { t: 'b'; m: number[] }
  /** ships: [broken, total, sunk, spawn points left] each. */
  | { t: 'state'; phase: Phase; mode: number; endAt: number; ships: number[][]; winner: number; picks: number[] }
  | { t: 'roster'; ps: [number, string, number, number, Character][] }
  | { t: 's'; time: number; ps: number[]; pr: number[] }
  | { t: 'me'; money: number; owned: number; bombs: number; slot: number }
  | { t: 'tp'; x: number; y: number; z: number }
  | { t: 'kb'; x: number; y: number; z: number }
  | { t: 'fx'; k: 'boom' | 'ko' | 'hit' | 'shot'; x: number; y: number; z: number; r?: number; a?: number[] }
  | { t: 'msg'; text: string }
  | { t: 'over'; win: boolean; broke: number; kos: number; earned: number };
export const SNAP_FIELDS = 11;

// ---------- the host ----------
export interface P {
  id: number; name: string; bot: boolean; team: number; want: number;
  x: number; y: number; z: number; yaw: number; pitch: number; mode: number; slot: number;
  hp: number; dead: number; out: boolean; swing: number; cd: number; planeCd: number; look: Character; shipBroke: number[];
  money: number; owned: number; bombs: number; broke: number; kos: number; earnedAt: number;
  body: Body; ai: Ai | null;
}
interface Ai { role: 'raid' | 'guard'; tgt: number; blk: number; blkAt: number; goal: [number, number, number] | null; goalAt: number; lastX: number; lastZ: number; stuckFor: number; jumpUntil: number; wet: number }
interface Proj { kind: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; owner: number; team: number }

/** Bots swing slower than people, so rounds last 5 to 10 minutes and people make the difference. */
const BOT_SLOW = 2;
const BOT_NAMES = ['Barnacle', 'Splinter', 'Cap\'n Bob', 'Sandy', 'Anchor', 'Gull', 'Plank', 'Rusty', 'Kelp', 'Squid', 'Pickles', 'Bilge', 'Scurvy', 'Mopsy', 'Dinghy', 'Coral', 'Skipper', 'Salty'];

export class Host {
  world = new World();
  players = new Map<number, P>();
  phase: Phase = 'lobby';
  mode: Mode = 2;
  endAt = 0;
  winner = -1;
  out: { to: number; m: ToFriend }[] = [];
  private projs: Proj[] = [];
  private changes: number[] = [];
  private nextId = 0;
  private start = performance.now();
  private dirtyMe = new Set<number>();
  private stateDirty = true;
  private lastState = 0;
  private roundStart = 0;
  private startMoney = new Map<number, number>();

  now() { return (performance.now() - this.start) / 1000; }

  private send(to: number, m: ToFriend) { this.out.push({ to, m }); }
  private toast(text: string) { this.send(-1, { t: 'msg', text }); }

  /** Spawn points still standing on a ship. */
  spawnsLeft(i: number) {
    const s = this.world.ships[i];
    if (!s || s.sunk) return [];
    return s.keys.filter((k) => this.world.blocks.get(k)?.t === B.spawn);
  }

  /** Where a sailor appears: a random spawn point on their ship, or the platform. Null when their ship has none left. */
  private spawnPoint(p: P): [number, number, number] | null {
    if (this.phase === 'round' && p.team >= 0) {
      const left = this.spawnsLeft(p.team);
      if (!left.length) return null;
      const [x, y, z] = unkey(left[Math.floor(Math.random() * left.length)]);
      return [x + 0.5, y + 0.01, z + 0.5];
    }
    return [(Math.random() - 0.5) * 6, PLAT_Y + 0.01, 2 + Math.random() * 3];
  }

  /** Puts a sailor at a spawn point, or marks them out of the round when there is none. */
  private respawn(p: P) {
    const at = this.spawnPoint(p);
    if (at) { p.out = false; this.place(p, at); return true; }
    p.hp = 0;
    p.dead = this.now() + 1;
    if (!p.out) {
      p.out = true;
      if (!p.bot) this.send(p.id, { t: 'msg', text: 'Your ship has no spawn points left. You\'re out until the round ends!' });
    }
    return false;
  }

  private place(p: P, at: [number, number, number]) {
    p.x = at[0]; p.y = at[1]; p.z = at[2];
    p.body = newBody(at[0], at[1], at[2]);
    if (!p.bot) this.send(p.id, { t: 'tp', x: at[0], y: at[1], z: at[2] });
  }

  private add(name: string, bot: boolean, team = -1) {
    const id = this.nextId++;
    const p: P = {
      id, name, bot, team, want: -1, x: 0, y: PLAT_Y, z: 0, yaw: Math.PI, pitch: 0, mode: WALK, slot: 0,
      hp: 100, dead: 0, swing: 0, cd: 0, planeCd: 0, money: 0, owned: 0, bombs: 0, broke: 0, kos: 0, earnedAt: 0,
      out: false, look: bot ? randomCharacter() : DEFAULT_CHARACTER, shipBroke: [],
      body: newBody(0, PLAT_Y, 0), ai: bot ? { role: 'raid', tgt: -1, blk: -1, blkAt: 0, goal: null, goalAt: 0, lastX: 0, lastZ: 0, stuckFor: 0, jumpUntil: 0, wet: 0 } : null,
    };
    this.players.set(id, p);
    this.respawn(p);
    return p;
  }

  /** A person joins (the host itself too). Returns their id. */
  join(name: string, look?: unknown) {
    const p = this.add(name.slice(0, 14) || 'Sailor', false);
    p.look = cleanCharacter(look);
    if (this.phase === 'round') {
      const t = this.fewestHumans();
      p.team = t;
      const bot = [...this.players.values()].find((q) => q.bot && q.team === t);
      if (bot) this.players.delete(bot.id);
      this.respawn(p);
    }
    this.send(p.id, { t: 'welcome', id: p.id });
    this.send(p.id, { t: 'world', mode: this.world.mode, mods: this.mods() });
    this.sendRoster();
    this.stateDirty = true;
    this.dirtyMe.add(p.id);
    this.toast(`${p.name} came aboard`);
    return p.id;
  }

  leave(id: number) {
    const p = this.players.get(id);
    if (!p) return;
    this.players.delete(id);
    if (this.phase === 'round' && p.team >= 0) {
      this.add(this.botName(), true, p.team);
    }
    this.toast(`${p.name} left`);
    this.sendRoster();
  }

  humans() { return [...this.players.values()].filter((p) => !p.bot).length; }

  private botName() {
    const used = new Set([...this.players.values()].map((p) => p.name));
    const free = BOT_NAMES.filter((n) => !used.has(n));
    return (free[Math.floor(Math.random() * free.length)] ?? 'Bot') + ' 🤖';
  }

  private fewestHumans() {
    const n = this.world.ships.length;
    let best = 0, bestN = 1e9;
    for (let i = 0; i < n; i++) {
      if (this.world.ships[i].sunk) continue;
      const c = (this.spawnsLeft(i).length ? 0 : 100) + [...this.players.values()].filter((p) => !p.bot && p.team === i).length + Math.random() * 0.1;
      if (c < bestN) { bestN = c; best = i; }
    }
    return best;
  }

  /** Every block that's not as built: [key, hp, ...]. */
  private mods() {
    const out: number[] = [];
    for (const s of this.world.ships) {
      for (const k of s.keys) {
        const b = this.world.blocks.get(k);
        if (!b) out.push(k, 0);
        else if (b.hp !== BLOCK_HP[b.t]) out.push(k, b.hp);
      }
    }
    return out;
  }

  private sendRoster() {
    this.send(-1, { t: 'roster', ps: [...this.players.values()].map((p) => [p.id, p.name, p.bot ? 1 : 0, p.team, p.look] as [number, string, number, number, Character]) });
  }

  private sendState() {
    this.send(-1, {
      t: 'state', phase: this.phase, mode: this.mode, endAt: this.endAt, winner: this.winner,
      ships: this.world.ships.map((s, i) => [s.broken, s.total, s.sunk ? 1 : 0, this.spawnsLeft(i).length]),
      picks: [...this.players.values()].filter((p) => !p.bot).flatMap((p) => [p.id, p.want]),
    });
  }

  handle(id: number, m: ToHost) {
    const p = this.players.get(id);
    if (!p) return;
    if (m.t === 'p') {
      if (p.dead) return;
      p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw; p.pitch = m.pitch;
      p.mode = m.m === PLANE && !(p.owned & (1 << PLANE_SLOT)) ? WALK : m.m;
      if (m.s >= 0 && m.s < ITEMS.length) p.slot = m.s;
    } else if (m.t === 'use') {
      if (m.s >= 0 && m.s < ITEMS.length) p.slot = m.s;
      p.x = m.x; p.y = m.y; p.z = m.z;
      const len = Math.hypot(m.dx, m.dy, m.dz) || 1;
      this.use(p, m.dx / len, m.dy / len, m.dz / len);
    } else if (m.t === 'buy') {
      this.buy(p, m.i, m.drop);
    } else if (m.t === 'drown') {
      if (!p.dead && this.phase === 'round') { this.hurt(p, 1000, null, 0, 0, 0, true); }
    } else if (m.t === 'pick') {
      if (this.phase === 'count' || this.phase === 'lobby') {
        p.want = m.ship >= 0 && m.ship < this.mode ? m.ship : -1;
        this.stateDirty = true;
      } else if (this.phase === 'round' && !p.dead && m.ship >= 0 && m.ship < this.world.ships.length && !this.world.ships[m.ship].sunk && m.ship !== p.team) {
        // switching ships mid-round takes a bot's place
        if (!this.spawnsLeft(m.ship).length) return;
        const bot = [...this.players.values()].find((q) => q.bot && q.team === m.ship);
        if (bot) { bot.team = p.team; this.respawn(bot); }
        p.team = m.ship;
        this.respawn(p);
        this.sendRoster();
      }
    } else if (m.t === 'start') {
      if (id === 0 && this.phase === 'count') this.endAt = this.now();
    }
  }

  private buy(p: P, i: number, drop?: number) {
    const it = ITEMS[i];
    if (!it || !it.price) return;
    if (it.kind !== 'bomb' && p.owned & (1 << i)) { p.slot = i; this.dirtyMe.add(p.id); return; }
    if (p.money < it.price) return;
    if (i === PLANE_SLOT) {
      // Tim's second page: the plane takes the place of one other item you choose
      const others = ownedShopItems(p.owned).filter((j) => j !== PLANE_SLOT);
      if (others.length) {
        if (drop === undefined || !others.includes(drop)) return;
        p.owned &= ~(1 << drop);
        if (drop === BOMB_SLOT) p.bombs = 0;
      }
    }
    p.money -= it.price;
    p.owned |= 1 << i;
    if (it.kind === 'bomb') p.bombs += 3;
    p.slot = i; // Tim's page: each item auto-equips
    this.dirtyMe.add(p.id);
  }

  private has(p: P, i: number) { return i < 2 || !!(p.owned & (1 << i)); }

  private use(p: P, dx: number, dy: number, dz: number) {
    const t = this.now();
    if (p.dead || t < p.cd || this.phase === 'over') return;
    const it = ITEMS[p.slot];
    if (!it || !this.has(p, p.slot)) return;
    if (it.kind === 'boat' || it.kind === 'plane') return;
    p.cd = t + it.cd * (p.bot ? BOT_SLOW : 1);
    p.swing++;
    const ex = p.x, ey = p.y + 1.35, ez = p.z;
    if (it.kind === 'melee') this.melee(p, it, dx, dy, dz);
    else if (it.kind === 'shoot') this.shoot(p, it, ex, ey, ez, dx, dy, dz);
    else if (it.kind === 'bomb') {
      if (p.bombs <= 0) return;
      p.bombs--;
      if (!p.bombs) { p.owned &= ~(1 << BOMB_SLOT); p.slot = 0; }
      this.dirtyMe.add(p.id);
      this.projs.push({ kind: 0, x: ex + dx * 0.6, y: ey, z: ez + dz * 0.6, vx: dx * 13, vy: dy * 13 + 5, vz: dz * 13, life: 2, owner: p.id, team: p.team });
    } else if (it.kind === 'rocket') {
      this.projs.push({ kind: 1, x: ex + dx * 0.8, y: ey, z: ez + dz * 0.8, vx: dx * 34, vy: dy * 34, vz: dz * 34, life: 3, owner: p.id, team: p.team });
    }
  }

  private foe(p: P, q: P) {
    return q !== p && !q.dead && (p.team < 0 || q.team !== p.team);
  }

  private melee(p: P, it: Item, dx: number, dy: number, dz: number) {
    const ox = p.x, oy = p.y + 1.0, oz = p.z;
    const reach = it.reach ?? 2;
    const hl = Math.hypot(dx, dz) || 1;
    if (it.pd) {
      let best: P | null = null, bd = 1e9;
      for (const q of this.players.values()) {
        if (!this.foe(p, q)) continue;
        const vx = q.x - ox, vy = q.y + 0.9 - oy, vz = q.z - oz;
        const d = Math.hypot(vx, vy, vz);
        if (d > reach + 0.6) continue;
        if (d > 0.5 && (vx * dx + vz * dz) / hl / Math.max(0.01, Math.hypot(vx, vz)) < 0.2) continue;
        if (d < bd) { bd = d; best = q; }
      }
      if (best) {
        this.hurt(best, it.pd, p, (dx / hl) * (it.kb ?? 6), (dz / hl) * (it.kb ?? 6), 3.5);
        if (!it.bd) return;
      }
    }
    if (!it.bd) return;
    const cand: { k: number; s: number }[] = [];
    const R = Math.ceil(reach + 1);
    for (let x = Math.floor(ox) - R; x <= Math.floor(ox) + R; x++)
      for (let y = Math.floor(oy) - R; y <= Math.floor(oy) + R; y++)
        for (let z = Math.floor(oz) - R; z <= Math.floor(oz) + R; z++) {
          const k = key(x, y, z);
          const b = this.world.blocks.get(k);
          if (!b || b.s < 0 || b.s === p.team) continue;
          const vx = x + 0.5 - ox, vy = y + 0.5 - oy, vz = z + 0.5 - oz;
          const d = Math.hypot(vx, vy, vz);
          if (d > reach + 0.6) continue;
          const cos = (vx * dx + vy * dy + vz * dz) / d;
          if (cos < 0.2) continue;
          cand.push({ k, s: d - cos * 1.5 });
        }
    cand.sort((a, b) => a.s - b.s);
    for (const c of cand.slice(0, it.n ?? 1)) this.hitBlock(c.k, it.bd, p);
  }

  private shoot(p: P, it: Item, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) {
    const range = it.range ?? 40;
    const hit = rayBlock(this.world, ox, oy, oz, dx, dy, dz, range);
    const maxD = hit ? hit.d : range;
    let best: P | null = null, bd = maxD;
    for (const q of this.players.values()) {
      if (!this.foe(p, q)) continue;
      const vx = q.x - ox, vy = q.y + 0.9 - oy, vz = q.z - oz;
      const along = vx * dx + vy * dy + vz * dz;
      if (along < 0 || along > bd) continue;
      const off = Math.hypot(vx - dx * along, vy - dy * along, vz - dz * along);
      if (off < 0.7) { bd = along; best = q; }
    }
    const end = best ? bd : maxD;
    this.send(-1, { t: 'fx', k: 'shot', x: ox, y: oy, z: oz, a: [ox + dx * end, oy + dy * end, oz + dz * end] });
    if (best) this.hurt(best, it.pd ?? 10, p, dx * 3, dz * 3, 1);
    else if (hit && hit.k >= 0) this.hitBlock(hit.k, it.bd ?? 1, p);
  }

  private hitBlock(k: number, dmg: number, by: P | null) {
    const b = this.world.blocks.get(k);
    if (!b || b.s < 0 || (by && b.s === by.team)) return;
    const ship = this.world.ships[b.s];
    if (!ship || ship.sunk || this.phase !== 'round') return;
    const hp = Math.max(0, b.hp - dmg);
    this.world.setHp(k, hp);
    this.changes.push(k, hp, b.t, b.s);
    if (hp === 0 && by) {
      by.broke++;
      const n = (by.shipBroke[b.s] ?? 0) + 1;
      by.shipBroke[b.s] = n;
      const pct = Math.floor((n * 100) / ship.total) - Math.floor(((n - 1) * 100) / ship.total);
      if (pct > 0) { by.money += MONEY.percent * pct; this.dirtyMe.add(by.id); }
      if (b.t === B.spawn) this.toast(`${by.name} broke a ${SHIP_COLORS[b.s].name} spawn point (${this.spawnsLeft(b.s).length} left)`);
    }
    this.stateDirty = true;
  }

  private hurt(q: P, dmg: number, by: P | null, kx: number, kz: number, up: number, drowned = false) {
    if (q.dead) return;
    if (this.phase === 'lobby' || this.phase === 'count' || this.phase === 'over') dmg = 0;
    q.hp -= dmg;
    if (q.bot) { q.body.kx += kx; q.body.kz += kz; q.body.vy = Math.max(q.body.vy, up); }
    else this.send(q.id, { t: 'kb', x: kx, y: up, z: kz });
    this.send(-1, { t: 'fx', k: 'hit', x: q.x, y: q.y + 1, z: q.z, r: dmg });
    if (q.hp <= 0) {
      q.hp = 0;
      q.dead = this.now() + RESPAWN;
      q.mode = WALK;
      if (by && by !== q) {
        by.kos++;
        by.money += MONEY.ko;
        this.dirtyMe.add(by.id);
      }
      this.send(-1, { t: 'fx', k: 'ko', x: q.x, y: q.y + 1, z: q.z });
      this.toast(drowned ? `🫧 ${q.name} drowned` : by && by !== q ? `${by.name} knocked out ${q.name}` : `${q.name} got knocked out`);
    }
  }

  private explode(pr: Proj, r: number, bd: number, pd: number) {
    const by = this.players.get(pr.owner) ?? null;
    this.send(-1, { t: 'fx', k: 'boom', x: pr.x, y: pr.y, z: pr.z, r });
    const R = Math.ceil(r);
    for (let x = Math.floor(pr.x) - R; x <= Math.floor(pr.x) + R; x++)
      for (let y = Math.floor(pr.y) - R; y <= Math.floor(pr.y) + R; y++)
        for (let z = Math.floor(pr.z) - R; z <= Math.floor(pr.z) + R; z++) {
          const d = Math.hypot(x + 0.5 - pr.x, y + 0.5 - pr.y, z + 0.5 - pr.z);
          if (d > r) continue;
          const b = this.world.blocks.get(key(x, y, z));
          if (!b || b.s < 0 || b.s === pr.team) continue;
          this.hitBlock(key(x, y, z), d < r * 0.6 ? bd : Math.ceil(bd / 2), by);
        }
    for (const q of this.players.values()) {
      if (q.dead || (by && !this.foe(by, q) && q !== by)) continue;
      if (q === by) continue;
      const vx = q.x - pr.x, vy = q.y + 0.9 - pr.y, vz = q.z - pr.z;
      const d = Math.hypot(vx, vy, vz);
      if (d > r + 0.6) continue;
      const f = 1 - (d / (r + 0.6)) * 0.5;
      const hl = Math.hypot(vx, vz) || 1;
      this.hurt(q, Math.round(pd * f), by, (vx / hl) * 9, (vz / hl) * 9, 6);
    }
  }

  // ---------- rounds ----------
  private startCount(mode: Mode) {
    this.phase = 'count';
    this.mode = mode;
    this.endAt = this.now() + COUNTDOWN;
    for (const p of this.players.values()) if (p.want >= mode) p.want = -1;
    this.stateDirty = true;
    this.toast(`${mode} ship match in ${COUNTDOWN} seconds! Pick your ship.`);
  }

  private startRound() {
    const mode = this.mode;
    this.world.build(mode);
    this.phase = 'round';
    this.winner = -1;
    this.roundStart = this.now();
    this.endAt = this.now() + ROUND_MAX;
    this.projs = [];
    this.changes = [];
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    const humans = [...this.players.values()];
    const count = new Array(mode).fill(0);
    for (const p of humans) if (p.want >= 0 && p.want < mode) { p.team = p.want; count[p.team]++; }
    for (const p of humans) {
      if (p.want >= 0 && p.want < mode) continue;
      let t = 0;
      for (let i = 1; i < mode; i++) if (count[i] < count[t]) t = i;
      p.team = t;
      count[t]++;
    }
    for (let i = 0; i < mode; i++) for (let n = count[i]; n < CREW[mode]; n++) this.add(this.botName(), true, i);
    let gi = 0;
    for (const p of this.players.values()) {
      p.hp = 100; p.dead = 0; p.broke = 0; p.kos = 0; p.mode = WALK; p.out = false; p.shipBroke = [];
      this.startMoney.set(p.id, p.money);
      if (p.ai) p.ai.role = gi++ % 3 === 0 && CREW[mode] >= 3 ? 'guard' : 'raid';
      this.respawn(p);
      this.dirtyMe.add(p.id);
    }
    this.send(-1, { t: 'world', mode, mods: [] });
    this.sendRoster();
    this.stateDirty = true;
    this.toast('Go! Break 60% of the other ships to sink them!');
  }

  private sink(i: number) {
    const s = this.world.ships[i];
    s.sunk = true;
    for (const k of s.keys) if (this.world.blocks.has(k)) { this.world.blocks.delete(k); this.changes.push(k, 0, -1, i); }
    this.world.version++;
    this.world.shipVersion[i]++;
    this.toast(`💥 The ${SHIP_COLORS[i].name} ship sank!`);
    for (const p of this.players.values()) if (p.team !== i && p.team >= 0 && !this.world.ships[p.team].sunk) { p.money += MONEY.sink; this.dirtyMe.add(p.id); }
    this.stateDirty = true;
  }

  private endRound(winner: number) {
    this.phase = 'over';
    this.winner = winner;
    this.endAt = this.now() + OVER_TIME;
    this.projs = [];
    for (const p of this.players.values()) {
      const win = p.team === winner;
      if (win) p.money += MONEY.win;
      this.dirtyMe.add(p.id);
      if (!p.bot) this.send(p.id, { t: 'over', win, broke: p.broke, kos: p.kos, earned: p.money - (this.startMoney.get(p.id) ?? p.money) });
    }
    this.toast(winner >= 0 ? `🏆 The ${SHIP_COLORS[winner].name} ship wins!` : 'Nobody wins this time!');
    this.stateDirty = true;
  }

  private backToLobby() {
    this.phase = 'lobby';
    this.world.clearShips();
    this.send(-1, { t: 'world', mode: 0, mods: [] });
    for (const p of [...this.players.values()]) if (p.bot) this.players.delete(p.id);
    for (const p of this.players.values()) {
      p.team = -1; p.want = -1; p.hp = 100; p.dead = 0; p.owned = 0; p.bombs = 0; p.slot = 0; p.mode = WALK; p.out = false;
      this.respawn(p);
      this.dirtyMe.add(p.id);
    }
    this.sendRoster();
    this.stateDirty = true;
  }

  /** The host runs this about 20 times a second. */
  tick(dt: number) {
    const t = this.now();
    if (this.phase === 'lobby') {
      for (const p of this.players.values()) {
        if (p.bot || p.dead || p.mode === PLANE) continue;
        for (const pad of PADS) {
          if (Math.hypot(p.x - pad.x, p.z - pad.z) < PAD_R && Math.abs(p.y - PLAT_Y) < 0.6) { this.startCount(pad.mode); break; }
        }
        if (this.phase !== 'lobby') break;
      }
    } else if (this.phase === 'count') {
      if (t >= this.endAt) this.startRound();
    } else if (this.phase === 'round') {
      this.roundTick(t, dt);
    } else if (this.phase === 'over') {
      if (t >= this.endAt) this.backToLobby();
    }
    // respawns
    for (const p of this.players.values()) {
      if (p.dead && t >= p.dead) {
        p.dead = 0;
        if (this.respawn(p)) p.hp = 100;
      }
    }
    if (this.changes.length) { this.send(-1, { t: 'b', m: this.changes }); this.changes = []; }
    for (const id of this.dirtyMe) {
      const p = this.players.get(id);
      if (p && !p.bot) this.send(id, { t: 'me', money: p.money, owned: p.owned, bombs: p.bombs, slot: p.slot });
    }
    this.dirtyMe.clear();
    if (this.stateDirty && t - this.lastState > 0.3) { this.stateDirty = false; this.lastState = t; this.sendState(); }
  }

  private roundTick(t: number, dt: number) {
    for (const p of this.players.values()) if (p.bot && !p.dead) this.botTick(p, t, dt);
    // planes crash into sailors
    for (const p of this.players.values()) {
      if (p.dead || p.mode !== PLANE || t < p.planeCd) continue;
      for (const q of this.players.values()) {
        if (!this.foe(p, q) || q.mode === PLANE) continue;
        if (Math.hypot(q.x - p.x, q.y + 0.9 - p.y - 0.5, q.z - p.z) < 1.9) {
          p.planeCd = t + 1.5;
          this.hurt(q, ITEMS[PLANE_SLOT].pd ?? 95, p, Math.sin(p.yaw) * 12, Math.cos(p.yaw) * 12, 6);
          break;
        }
      }
    }
    // bombs and rockets
    for (const pr of this.projs) {
      pr.life -= dt;
      if (pr.kind === 0) {
        pr.vy -= 20 * dt;
        const nx = pr.x + pr.vx * dt, ny = pr.y + pr.vy * dt, nz = pr.z + pr.vz * dt;
        if (this.world.solidAt(Math.floor(nx), Math.floor(ny), Math.floor(nz))) { pr.vx *= -0.3; pr.vz *= -0.3; pr.vy = Math.abs(pr.vy) * 0.3; }
        else { pr.x = nx; pr.y = ny; pr.z = nz; }
        if (pr.y < 0.1) { pr.y = 0.1; pr.vy = 0; pr.vx *= 0.9; pr.vz *= 0.9; }
        if (pr.life <= 0) this.explode(pr, 3.2, ITEMS[BOMB_SLOT].bd ?? 4, ITEMS[BOMB_SLOT].pd ?? 60);
      } else {
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.z += pr.vz * dt;
        let boom = pr.life <= 0 || pr.y < 0 || this.world.blocks.has(key(Math.floor(pr.x), Math.floor(pr.y), Math.floor(pr.z)));
        if (!boom) for (const q of this.players.values()) {
          if (q.id === pr.owner || q.dead || (pr.team >= 0 && q.team === pr.team)) continue;
          if (Math.hypot(q.x - pr.x, q.y + 0.9 - pr.y, q.z - pr.z) < 0.9) { boom = true; break; }
        }
        if (boom) { pr.life = 0; this.explode(pr, 2.6, ITEMS[9].bd ?? 3, ITEMS[9].pd ?? 50); }
      }
    }
    this.projs = this.projs.filter((p) => p.life > 0);
    // sinking and winning
    const ships = this.world.ships;
    ships.forEach((s, i) => { if (!s.sunk && s.broken / s.total >= SINK_AT) this.sink(i); });
    // a ship with no spawn points and its whole crew knocked out is out too
    ships.forEach((s, i) => {
      if (s.sunk || this.spawnsLeft(i).length) return;
      const crew = [...this.players.values()].filter((p) => p.team === i);
      if (crew.length && crew.every((p) => p.dead)) { this.toast(`The ${SHIP_COLORS[i].name} crew is all out!`); this.sink(i); }
    });
    const afloat = ships.map((s, i) => (s.sunk ? -1 : i)).filter((i) => i >= 0);
    if (afloat.length <= 1) this.endRound(afloat[0] ?? -1);
    else if (t >= this.endAt) {
      let best = afloat[0];
      for (const i of afloat) if (ships[i].broken / ships[i].total < ships[best].broken / ships[best].total) best = i;
      this.endRound(best);
    }
  }

  // ---------- bots ----------
  private botTick(p: P, t: number, dt: number) {
    const ai = p.ai!;
    const w = this.world;
    const b = p.body;
    // shopping: hammer, then bombs, sword, golden hammer
    for (const i of [5, 8, 7, 6]) {
      const it = ITEMS[i];
      if ((p.owned & (1 << i)) && i !== 8) continue;
      if (i === 8 && p.bombs > 0) continue;
      if (p.money >= it.price + 40) { p.money -= it.price; p.owned |= 1 << i; if (i === 8) p.bombs += 3; }
      break;
    }
    const melee = p.owned & (1 << 6) ? 6 : p.owned & (1 << 5) ? 5 : 0;
    const fighter = p.owned & (1 << 7) ? 7 : melee;
    let goal: [number, number, number] | null = null;
    let attack: { x: number; y: number; z: number; slot: number } | null = null;
    // sailors close by come first
    let foe: P | null = null, fd = ai.role === 'guard' ? 14 : 5;
    for (const q of this.players.values()) {
      if (!this.foe(p, q) || q.mode === PLANE) continue;
      if (ai.role === 'guard' && q.team >= 0 && this.shipUnder(q) !== p.team && Math.hypot(q.x - p.x, q.z - p.z) > 4) continue;
      if (Math.abs(q.y - p.y) > 1.5) continue; // on another level (under the deck, up a mast)
      const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
      if (d < fd) { fd = d; foe = q; }
    }
    if (foe) {
      goal = [foe.x, foe.y, foe.z];
      if (fd < 2.1) attack = { x: foe.x, y: foe.y + 0.9, z: foe.z, slot: fighter };
    } else if (ai.role === 'guard') {
      const s = w.ships[p.team];
      if (!ai.goal || t > ai.goalAt) { ai.goal = [s.spawn[0] + (Math.random() - 0.5) * 8, s.spawn[1], s.spawn[2] + (Math.random() - 0.5) * 8]; ai.goalAt = t + 4; }
      goal = ai.goal;
      if (t - this.roundStart > 60 && Math.random() < dt / 40) ai.role = 'raid';
    } else {
      if (ai.tgt < 0 || !w.ships[ai.tgt] || w.ships[ai.tgt].sunk || ai.tgt === p.team) {
        const opts = w.ships.map((s, i) => i).filter((i) => i !== p.team && !w.ships[i].sunk);
        if (!opts.length) return;
        opts.sort((a, c) => Math.hypot(w.ships[a].cx - p.x, w.ships[a].cz - p.z) - Math.hypot(w.ships[c].cx - p.x, w.ships[c].cz - p.z));
        ai.tgt = opts[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * opts.length)];
        ai.blk = -1;
      }
      const s = w.ships[ai.tgt];
      const dShip = Math.hypot(s.cx - p.x, s.cz - p.z);
      if (p.bombs > 0 && dShip < 16 && dShip > 6 && t > p.cd && Math.random() < dt * 0.5) {
        const dx = s.cx - p.x, dz = s.cz - p.z, l = Math.hypot(dx, dz);
        p.slot = 8;
        p.yaw = Math.atan2(dx, dz);
        this.use(p, dx / l * 0.8, 0.45, dz / l * 0.8);
      }
      if (ai.blk >= 0 && t - ai.blkAt > 6) ai.blk = -1; // can't get to it: pick another
      if (ai.blk < 0 || !w.blocks.has(ai.blk)) {
        ai.blkAt = t;
        let best = -1, bd = 1e9;
        const spawns = Math.random() < 0.35 ? this.spawnsLeft(ai.tgt) : [];
        for (const k of spawns) {
          const [x, , z] = unkey(k);
          const d = Math.hypot(x - p.x, z - p.z) - 6;
          if (d < bd) { bd = d; best = k; }
        }
        for (let n = 0; n < 40; n++) {
          const k = s.keys[Math.floor(Math.random() * s.keys.length)];
          const blk = w.blocks.get(k);
          if (!blk || !SOLID[blk.t]) continue;
          const [x, y, z] = unkey(k);
          const d = Math.hypot(x - p.x, z - p.z) + Math.abs(y - Math.max(1.5, p.y)) * 2;
          if (d < bd) { bd = d; best = k; }
        }
        ai.blk = best;
      }
      if (ai.blk >= 0) {
        const [x, y, z] = unkey(ai.blk);
        goal = [x + 0.5, y, z + 0.5];
        if (Math.hypot(x + 0.5 - p.x, y + 0.5 - (p.y + 1), z + 0.5 - p.z) < (ITEMS[melee].reach ?? 2) + 0.4) { attack = { x: x + 0.5, y: y + 0.5, z: z + 0.5, slot: melee }; ai.blkAt = t; }
        else {
          // anything of an enemy ship in reach gets smashed on the way
          const near = this.reachableBlock(p, (ITEMS[melee].reach ?? 2) + 0.3);
          if (near >= 0) { const [nx, ny, nz] = unkey(near); attack = { x: nx + 0.5, y: ny + 0.5, z: nz + 0.5, slot: melee }; }
        }
      } else {
        goal = [s.cx, 2, s.cz];
      }
    }
    // in the water by a ship: climbing out of a hold can be tricky, so a bot that's been splashing about
    // for a while hops onto the nearest deck
    let mx = 0, mz = 0, jump = false;
    if (goal) {
      const dx = goal[0] - p.x, dz = goal[2] - p.z, d = Math.hypot(dx, dz);
      if (d > (attack ? 1.1 : 0.3)) { mx = dx / d; mz = dz / d; }
      if (d > 0.3) p.yaw = Math.atan2(dx, dz);
    }
    const byShip = b.water && (w.solidAt(Math.floor(b.x), 1, Math.floor(b.z)) || this.nearDeck(b.x, b.z));
    ai.wet = byShip ? ai.wet + dt : 0;
    if (ai.wet > 3) {
      const spot = this.standSpot(b.x, b.z);
      if (spot) { b.x = spot[0]; b.y = 2.01; b.z = spot[1]; b.vy = 0; }
      ai.wet = 0;
    }
    if (attack) {
      const dx = attack.x - p.x, dy = attack.y - (p.y + 1), dz = attack.z - p.z, l = Math.hypot(dx, dy, dz) || 1;
      p.yaw = Math.atan2(dx, dz);
      p.pitch = Math.asin(Math.max(-1, Math.min(1, dy / l)));
      p.slot = attack.slot;
      if (t > p.cd) this.use(p, dx / l, dy / l, dz / l);
    } else if (p.slot !== 1 && b.water) p.slot = 1;
    else if (!b.water && p.slot === 1) p.slot = melee;
    // stuck? jump and climb
    const moved = Math.hypot(b.x - ai.lastX, b.z - ai.lastZ);
    ai.lastX = b.x; ai.lastZ = b.z;
    if ((mx || mz) && moved < 0.02) ai.stuckFor += dt; else ai.stuckFor = 0;
    if (ai.stuckFor > 0.4) ai.jumpUntil = t + 0.8;
    if (ai.stuckFor > 3) { ai.blk = -1; ai.goal = null; ai.stuckFor = 0; mx = Math.random() - 0.5; mz = Math.random() - 0.5; }
    jump = t < ai.jumpUntil;
    const mode = b.water ? BOAT : WALK;
    p.mode = mode;
    step(w, b, mx, mz, jump, mode, dt);
    p.x = b.x; p.y = b.y; p.z = b.z;
  }

  /** The nearest deck spot to stand on (deck below, room for a sailor above), as [x, z]. */
  private standSpot(x: number, z: number): [number, number] | null {
    const X = Math.floor(x), Z = Math.floor(z);
    const w = this.world;
    for (let r = 0; r <= 6; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const cx = X + dx, cz = Z + dz;
        const floor = w.get(cx, 1, cz);
        if (floor && floor.t === B.deck && !w.solidAt(cx, 2, cz) && !w.solidAt(cx, 3, cz)) return [cx + 0.5, cz + 0.5];
      }
    }
    return null;
  }

  /** The closest block of an enemy ship within reach of a sailor's chest, or -1. */
  private reachableBlock(p: P, reach: number) {
    const ox = p.x, oy = p.y + 1, oz = p.z, R = Math.ceil(reach);
    let best = -1, bd = 1e9;
    for (let x = Math.floor(ox) - R; x <= Math.floor(ox) + R; x++)
      for (let y = Math.floor(oy) - R; y <= Math.floor(oy) + R; y++)
        for (let z = Math.floor(oz) - R; z <= Math.floor(oz) + R; z++) {
          const b = this.world.get(x, y, z);
          if (!b || b.s < 0 || b.s === p.team || this.world.ships[b.s]?.sunk) continue;
          const d = Math.hypot(x + 0.5 - ox, y + 0.5 - oy, z + 0.5 - oz);
          if (d < reach && d < bd) { bd = d; best = key(x, y, z); }
        }
    return best;
  }

  /** A deck block right next to this spot (so a jump from the water can climb onto it). */
  private nearDeck(x: number, z: number) {
    const X = Math.floor(x), Z = Math.floor(z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const b = this.world.get(X + dx, 1, Z + dz);
      if (b && b.t !== B.trim) return true;
    }
    return false;
  }

  /** Which ship a sailor is standing on (-1 for none). */
  private shipUnder(q: P) {
    for (let y = Math.floor(q.y) - 1; y >= Math.floor(q.y) - 3; y--) {
      const b = this.world.get(Math.floor(q.x), y, Math.floor(q.z));
      if (b) return b.s;
    }
    return -1;
  }

  // ---------- snapshots ----------
  snapshot(): ToFriend {
    const ps: number[] = [];
    for (const p of this.players.values()) {
      ps.push(p.id, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.z * 100), Math.round(p.yaw * 100), Math.round(p.pitch * 100), Math.max(0, Math.round(p.hp)), p.slot, p.mode, p.swing % 1000, p.out ? 2 : p.dead ? 1 : 0);
    }
    const pr: number[] = [];
    for (const q of this.projs) pr.push(q.kind, Math.round(q.x * 10), Math.round(q.y * 10), Math.round(q.z * 10));
    return { t: 's', time: this.now(), ps, pr };
  }
}
