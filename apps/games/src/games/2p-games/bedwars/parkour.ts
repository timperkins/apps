// The never-ending parkour course for players who are out. It runs round the edge of the map, high up,
// from the arena and back into it, and keeps building new jumps in front of you (and taking away the ones
// far behind). Only you see your course: it lives on your own computer.
import { ARENA, B, World, type Body } from './world';

const PATH: [number, number][] = [
  [ARENA.x + ARENA.r + 1, ARENA.z], [100, ARENA.z], [100, 100], [ARENA.x, 100], [ARENA.x, ARENA.z + ARENA.r + 1],
];
const LEGS = PATH.slice(1).map((p, i) => ({ a: PATH[i], b: p, len: Math.abs(p[0] - PATH[i][0]) + Math.abs(p[1] - PATH[i][1]) }));
const LEN = LEGS.reduce((n, l) => n + l.len, 0);
const LOW = ARENA.y, HIGH = ARENA.y + 6;

function at(s: number): [number, number] {
  s = Math.max(0, Math.min(LEN, s));
  for (const l of LEGS) {
    if (s <= l.len) return [l.a[0] + Math.sign(l.b[0] - l.a[0]) * s, l.a[1] + Math.sign(l.b[1] - l.a[1]) * s];
    s -= l.len;
  }
  return PATH[PATH.length - 1];
}

type Kind = 'jump' | 'ladder' | 'web' | 'plate' | 'piston';
interface Piece {
  n: number; kind: Kind;
  cells: [number, number, number][];
  /** where you stand once you've made it */
  land: { x: number; y: number; z: number };
  landCells: string[];
  plate?: [number, number, number]; bridge?: [number, number, number][]; open?: number;
  piston?: [number, number, number]; pt?: number;
}

export class Parkour {
  private pieces: Piece[] = [];
  private s = 0; private y = LOW; private n = 0; private lap = 0;
  private seed: number;
  best = 0;
  /** jumps made this time round (resets when you fall off) */
  score = 0;
  check: { x: number; y: number; z: number };
  private at = 0; // index of the piece you're on

  constructor(private w: World, seed: number) {
    this.seed = seed | 0 || 1;
    // you start at the arena's door
    this.check = { x: ARENA.x + ARENA.r + 0.5, y: LOW + 1, z: ARENA.z + 0.5 };
    this.add({ kind: 'jump', cells: [], land: this.check, landCells: [] });
    this.fill();
  }

  private r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }

  private put(p: Partial<Piece>, x: number, y: number, z: number, b: number) {
    this.w.set(x, y, z, b);
    p.cells!.push([x, y, z]);
  }

  private add(p: Omit<Piece, 'n'>) { this.pieces.push({ ...p, n: this.n++ }); }

  /** Builds the next piece of the course. */
  private next() {
    const left = LEN - this.s;
    const p: Partial<Piece> = { cells: [], landCells: [] };
    // nearly back at the arena: come down to its floor and walk in
    if (left < 9) {
      for (let i = 1; i <= Math.ceil(left) + 1; i++) {
        const [x, z] = at(this.s + i);
        this.put(p, x, LOW, z, B.HUT);
      }
      const [x, z] = at(LEN);
      this.add({ kind: 'jump', cells: p.cells!, land: { x: x + 0.5, y: LOW + 1, z: z + 0.5 }, landCells: [] });
      this.s = 0; this.y = LOW; this.lap++;
      return;
    }
    const mustDrop = left < 30 && this.y > LOW;
    let kind: Kind = 'jump';
    const roll = this.r();
    if (!mustDrop) kind = roll < 0.42 ? 'jump' : roll < 0.58 ? 'ladder' : roll < 0.72 ? 'web' : roll < 0.86 ? 'plate' : 'piston';
    if (kind === 'ladder' && this.y + 3 > HIGH) kind = 'jump';
    let s = this.s, y = this.y;
    const cell = (k: number) => at(s + k);
    if (kind === 'jump') {
      const dy = mustDrop ? -1 : Math.floor(this.r() * 3) - 1;
      // long jumps only when going down; jumps up are short
      const gap = dy > 0 ? 1 : dy < 0 && this.r() < 0.4 ? 3 : this.r() < 0.55 ? 2 : 1;
      y = Math.max(LOW, Math.min(HIGH, y + dy));
      const len = 1 + Math.floor(this.r() * 2);
      for (let i = 1; i <= len; i++) { const [x, z] = cell(gap + i); this.put(p, x, y, z, B.HUT); }
      s += gap + len;
    } else if (kind === 'ladder') {
      const h = 3;
      const [lx, lz] = cell(1), [wx, wz] = cell(2);
      this.put(p, lx, y, lz, B.HUT);
      for (let k = 1; k <= h; k++) { this.put(p, lx, y + k, lz, B.LADDER); this.put(p, wx, y + k - 1, wz, B.LOG); }
      this.put(p, wx, y + h, wz, B.HUT);
      const [tx, tz] = cell(3);
      this.put(p, tx, y + h, tz, B.HUT);
      y += h; s += 3;
    } else if (kind === 'web') {
      for (let i = 1; i <= 4; i++) { const [x, z] = cell(1 + i); this.put(p, x, y, z, B.HUT); if (i === 2 || i === 3) { this.put(p, x, y + 1, z, B.WEB); if (i === 2) this.put(p, x, y + 2, z, B.WEB); } }
      s += 5;
    } else if (kind === 'plate') {
      // step on the plate and a glass bridge appears for a few seconds
      const [px, pz] = cell(2);
      const [ax, az] = cell(1);
      this.put(p, ax, y, az, B.HUT);
      this.put(p, px, y, pz, B.HUT);
      this.put(p, px, y + 1, pz, B.PLATE);
      p.plate = [px, y + 1, pz];
      p.bridge = [];
      for (let i = 3; i <= 6; i++) { const [x, z] = cell(i); p.bridge.push([x, y, z]); p.cells!.push([x, y, z]); }
      const [ex, ez] = cell(7);
      this.put(p, ex, y, ez, B.HUT);
      s += 7;
    } else {
      // a piston block in the middle of a gap pops up and down: time your jump
      const [ax, az] = cell(1);
      this.put(p, ax, y, az, B.HUT);
      const [mx, mz] = cell(3);
      p.piston = [mx, y, mz]; p.pt = 0;
      p.cells!.push([mx, y, mz]);
      this.w.set(mx, y, mz, B.PISTON);
      const [ex, ez] = cell(5);
      this.put(p, ex, y, ez, B.HUT);
      s += 5;
    }
    const [lx, lz] = at(s);
    this.s = s; this.y = y;
    this.add({ ...(p as Piece), kind, land: { x: lx + 0.5, y: y + 1, z: lz + 0.5 }, landCells: [`${lx},${y},${lz}`] });
  }

  private fill() {
    while (this.pieces.length - this.at < 9) this.next();
  }

  /** Runs every frame while you're in the parkour. Returns where to put you if you fell off. */
  update(b: Body, dt: number): { x: number; y: number; z: number } | null {
    const fx = Math.floor(b.x), fy = Math.floor(b.y - 0.5), fz = Math.floor(b.z);
    const under = `${fx},${fy},${fz}`;
    for (let i = this.at; i < this.pieces.length; i++) {
      const p = this.pieces[i];
      if (b.ground && p.landCells.includes(under)) {
        if (i > this.at) { this.score += i - this.at; this.best = Math.max(this.best, this.score); this.check = p.land; this.at = i; }
        break;
      }
    }
    for (const p of this.pieces) {
      if (p.plate && p.bridge) {
        const [px, py, pz] = p.plate;
        if (Math.floor(b.x) === px && Math.floor(b.y) === py && Math.floor(b.z) === pz && b.ground) {
          if (!p.open) for (const [x, y, z] of p.bridge) this.w.set(x, y, z, B.GLASS);
          p.open = 4.5;
        }
        if (p.open) { p.open -= dt; if (p.open <= 0) { p.open = 0; for (const [x, y, z] of p.bridge) this.w.set(x, y, z, B.AIR); } }
      }
      if (p.piston) {
        p.pt = (p.pt ?? 0) + dt;
        const up = (p.pt % 3) < 1.6;
        const [x, y, z] = p.piston;
        this.w.set(x, y, z, up ? B.PISTON : B.AIR);
      }
    }
    // tidy up far behind
    while (this.at > 4) {
      const old = this.pieces.shift()!;
      for (const [x, y, z] of old.cells) this.w.set(x, y, z, B.AIR);
      this.at--;
    }
    this.fill();
    if (b.y < LOW - 6) {
      this.score = 0;
      return this.check;
    }
    return null;
  }

  /** Takes the whole course away. */
  clear() { for (const p of this.pieces) for (const [x, y, z] of p.cells) this.w.set(x, y, z, B.AIR); this.pieces = []; }
}
