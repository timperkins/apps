// A map is drawn like turtle graphics: go straight, curve up, curve down, all the way round for a loop.
// Pieces of road ("strips") are separated by gaps with water below.

export const STEP = 0.25;
export const ROAD = 4.4;
export const TUBE_R = 2.6;
/** How far a loop moves sideways, so the way in and the way out sit next to each other. */
const LOOP_SHIFT = 6.4;

export type Style = 'ground' | 'deck' | 'ramp' | 'loop' | 'tube' | 'crumble';

export interface Pt {
  x: number; y: number; z: number;
  /** direction of the road, in radians */
  a: number;
  /** curve: above 0 bends up, below 0 bends down */
  k: number;
  style: Style;
  /** 0, or which loop this is part of */
  loop: number;
}
export interface Strip { pts: Pt[]; len: number }
export type HazardKind = 'saw' | 'pop' | 'slide' | 'swing' | 'high' | 'fire' | 'shark' | 'biter';
export interface Hazard { kind: HazardKind; x: number; y: number; z: number; r: number; period: number; phase: number }
export interface Spot { strip: number; s: number; x: number; y: number; z: number }
export interface Coin { x: number; y: number; z: number }
/** A stretch where a boulder rolls after you, from x0 until a gate at x1. It takes `hits` sticks of TNT. */
export interface Chase { x0: number; x1: number; hits: number; check: number }
/** Fly through it. */
export interface Ring { x: number; y: number; z: number; a: number }
export interface Mouth { strip: number; s: number; x: number; y: number }

export interface Track {
  strips: Strip[];
  hazards: Hazard[];
  coins: Coin[];
  boosts: Spot[];
  springs: Spot[];
  checks: Spot[];
  hints: (Spot & { text: string })[];
  mouths: Mouth[];
  chases: Chase[];
  tnt: Spot[];
  /** barrels that blow you into the sky, cannons, and piles of crates to ride through */
  blasts: Spot[];
  cannons: Spot[];
  crates: Spot[];
  rings: Ring[];
  finish: Spot;
  length: number;
  gravity: number;
}

export class Builder {
  private strips: Strip[] = [];
  private cur: Strip = { pts: [], len: 0 };
  private x = 0;
  private y: number;
  private z = 0;
  private a = 0;
  private style: Style = 'ground';
  private loops = 0;
  private zFrom = 0;
  private zLeft = 0;
  private hazards: Hazard[] = [];
  private coinList: Coin[] = [];
  private boosts: Spot[] = [];
  private springs: Spot[] = [];
  private checks: Spot[] = [];
  private hints: (Spot & { text: string })[] = [];
  private mouths: Mouth[] = [];
  private inTube = false;
  private chases: Chase[] = [];
  private tnts: Spot[] = [];
  private blasts: Spot[] = [];
  private cannons: Spot[] = [];
  private crateList: Spot[] = [];
  private rings: Ring[] = [];

  constructor(y = 6, private gravity = 22) {
    this.y = y;
    this.strips.push(this.cur);
    this.push(0, 0);
    this.flat(14);
    this.checks.push(this.spot());
  }

  private push(k: number, loop: number) {
    this.cur.pts.push({ x: this.x, y: this.y, z: this.z, a: this.a, k, style: this.style, loop });
    this.cur.len = (this.cur.pts.length - 1) * STEP;
  }
  private walk(len: number, turn: number, loop = 0) {
    const n = Math.max(1, Math.round(len / STEP));
    const da = turn / n;
    const k = da / STEP;
    // so the road doesn't jump sideways, a loop's shift is eased in and out
    const z0 = this.z;
    for (let i = 1; i <= n; i++) {
      this.a += da / 2;
      this.x += Math.cos(this.a) * STEP;
      this.y += Math.sin(this.a) * STEP;
      this.a += da / 2;
      if (loop) this.z = z0 - LOOP_SHIFT * ease(i / n);
      else if (this.zLeft > 0) {
        this.zLeft = Math.max(0, this.zLeft - STEP);
        this.z = this.zFrom * ease(this.zLeft / 40);
      }
      this.push(k, loop);
    }
    if (loop) {
      this.a -= turn;
      this.cur.pts[this.cur.pts.length - 1].a = this.a;
      this.zFrom = this.z;
      this.zLeft = 40;
    }
  }
  private spot(back = 0): Spot {
    const i = Math.max(0, this.cur.pts.length - 1 - Math.round(back / STEP));
    const p = this.cur.pts[i];
    return { strip: this.strips.length - 1, s: i * STEP, x: p.x, y: p.y, z: p.z };
  }

  flat(len: number) { this.walk(len, 0); return this; }
  /** Curve by `deg` degrees; up is positive. */
  bend(deg: number, r = 14) { const t = (deg * Math.PI) / 180; this.walk(Math.abs(t) * r, t); return this; }
  /** A smooth climb (or drop) of about `dy` meters. */
  climb(dy: number, deg = 22, r = 16) {
    const t = (deg * Math.PI) / 180;
    const bends = 2 * r * (1 - Math.cos(t));
    const line = Math.max(0, (Math.abs(dy) - bends) / Math.sin(t));
    const s = Math.sign(dy);
    this.bend(s * deg, r);
    if (line > 0) this.flat(line);
    return this.bend(-s * deg, r);
  }
  /** A bump you can fly off. */
  hill(h: number, deg = 24, r = 13) { return this.climb(h, deg, r).climb(-h, deg, r); }
  whoops(n: number) { for (let i = 0; i < n; i++) this.bend(16, 9).bend(-32, 9).bend(16, 9); return this; }
  as(style: Style) { this.style = style; return this; }

  /** Water. The road ends, and starts again `dx` further and `dy` higher. */
  gap(dx: number, dy = 0, o: { coins?: number; high?: number; land?: number; into?: Style } = {}) {
    const from = { x: this.x, y: this.y, z: this.z };
    this.a = 0;
    this.x += dx;
    this.y += dy;
    this.zLeft = this.zFrom = 0;
    const n = o.coins ?? 0;
    const high = o.high ?? 2.5;
    for (let i = 1; i <= n; i++) {
      const u = i / (n + 1);
      this.coinList.push({ x: from.x + dx * u, y: from.y + dy * u + 4 * high * u * (1 - u) + 1.1, z: from.z });
    }
    this.cur = { pts: [], len: 0 };
    this.strips.push(this.cur);
    this.style = o.into ?? 'ground';
    // a landing that slopes down feels much better than a flat one
    const land = o.land ?? 0;
    this.a = (-land * Math.PI) / 180;
    this.push(0, 0);
    if (land) this.flat(5).bend(land, 14);
    return this;
  }
  /** A wooden ramp that throws you up. Ends in a gap. */
  kick(deg = 24, r = 14) { this.style = 'ramp'; return this.bend(deg, r).flat(1); }

  loop(r = 6.5) {
    const old = this.style;
    if (!this.inTube) this.style = 'loop';
    const start = this.cur.pts.length;
    this.loops++;
    this.walk(Math.PI * 2 * r, Math.PI * 2, this.loops);
    for (let i = 1; i <= 7; i++) this.coinAt(start + Math.round(((this.cur.pts.length - start) * i) / 8), 1.2);
    this.style = old;
    return this;
  }
  tube(inside: (b: this) => void) {
    const old = this.style;
    this.style = 'tube';
    this.inTube = true;
    this.mouths.push(this.spot());
    if (this.cur.pts.length === 1) this.cur.pts[0].style = 'tube';
    const start = this.cur.pts.length;
    inside(this);
    for (let i = start + 16; i < this.cur.pts.length - 8; i += 20) if (!this.cur.pts[i].loop) this.coinAt(i, 1.2);
    this.inTube = false;
    this.style = old;
    return this;
  }

  private coinAt(i: number, h: number) {
    const p = this.cur.pts[Math.min(i, this.cur.pts.length - 1)];
    this.coinList.push({ x: p.x - Math.sin(p.a) * h, y: p.y + Math.cos(p.a) * h, z: p.z });
  }
  /** Coins over the last bit of road. */
  coins(n: number, h = 1.2, apart = 2.4) {
    for (let i = 0; i < n; i++) this.coinAt(this.cur.pts.length - 1 - Math.round((i * apart) / STEP), h);
    return this;
  }
  /** Coins in a jump-shaped arc centered here. */
  arc(n = 5) {
    const p = this.spot();
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) / ((n - 1) / 2);
      this.coinList.push({ x: p.x + u * 6, y: p.y + 1.4 + 2.1 * (1 - u * u), z: p.z });
    }
    return this;
  }
  private hazard(kind: HazardKind, r: number, period = 0, phase = 0) {
    const p = this.spot();
    this.hazards.push({ kind, x: p.x, y: p.y, z: p.z, r, period, phase });
    return this;
  }
  /** A saw sticking out of the road: jump it. */
  saw(r = 1.05) { return this.hazard('saw', r); }
  /** A saw that comes up and goes down. */
  pop(period = 2.6, phase = 0, r = 1.4) { return this.hazard('pop', r, period, phase); }
  /** A saw that rolls back and forth along the road. */
  slide(period = 3, phase = 0, r = 1) { return this.hazard('slide', r, period, phase); }
  /** A big blade that swings across the road. */
  swing(period = 2.8, phase = 0) { return this.hazard('swing', 1.15, period, phase); }
  /** A saw overhead: don't jump. */
  high(r = 1) { return this.hazard('high', r); }
  fire(period = 2.8, phase = 0) { return this.hazard('fire', 0.8, period, phase); }

  /** Something hungry under the water: put it right after a gap, it jumps in the middle of it. */
  shark(period = 3, phase = 0) {
    const a = this.strips[this.strips.length - 2].pts;
    const from = a[a.length - 1];
    const to = this.cur.pts[0];
    this.hazards.push({ kind: 'shark', x: (from.x + to.x) / 2, y: Math.min(from.y, to.y), z: from.z, r: 1.3, period, phase });
    return this;
  }
  /** Something hungry that pops out of the road. */
  biter(period = 3, phase = 0) { return this.hazard('biter', 1.25, period, phase); }
  /** The boulder: everything built inside is the chase. */
  chase(hits: number, inside: (b: this) => void) {
    this.check();
    this.flat(16);
    const x0 = this.x;
    const c: Chase = { x0, x1: 0, hits, check: this.checks.length - 1 };
    this.chases.push(c);
    inside(this);
    this.flat(30);
    c.x1 = this.x;
    return this.flat(10);
  }
  tnt() { this.tnts.push(this.spot()); return this; }
  get height() { return this.y; }

  /** Barrels that blow you over the next gap, which should be about 44 wide. */
  blast() { this.blasts.push(this.spot()); this.hoops(BLAST, 0.4); return this; }
  /** A cannon that shoots you over the next gap, which should be about 56 wide. */
  cannon() { this.cannons.push(this.spot()); this.hoops(CANNON, CANNON.up); this.flat(1); return this; }
  /** Rings along the way you fly. */
  private hoops(l: { vx: number; vy: number }, up: number) {
    const vy = launchUp(l, this.gravity);
    for (const u of [0.28, 0.5, 0.72]) {
      const t = (u * 2 * vy) / this.gravity;
      this.rings.push({ x: this.x + l.vx * t, y: this.y + up + vy * t - (this.gravity * t * t) / 2 + 0.9, z: this.z, a: Math.atan2(vy - this.gravity * t, l.vx) });
    }
  }
  crates() { this.crateList.push(this.spot()); return this; }

  boost() { this.boosts.push(this.spot()); return this; }
  spring() { this.springs.push(this.spot()); return this; }
  check() { this.checks.push(this.spot()); return this; }
  hint(text: string) { this.hints.push({ ...this.spot(), text }); return this; }

  end(): Track {
    this.flat(24);
    const finish = this.spot();
    this.flat(46);
    return {
      strips: this.strips, hazards: this.hazards, coins: this.coinList, boosts: this.boosts, springs: this.springs,
      checks: this.checks, hints: this.hints, mouths: this.mouths, chases: this.chases, tnt: this.tnts,
      blasts: this.blasts, cannons: this.cannons, crates: this.crateList, rings: this.rings, finish, length: finish.x, gravity: this.gravity,
    };
  }
}

export const BLAST = { vx: 26, vy: 22 };
export const CANNON = { vx: 32, vy: 22, up: 1.2 };
/** You fly equally far on the moon, just lower and slower. */
export function launchUp(l: { vy: number }, gravity: number) { return (l.vy * gravity) / 22; }

export function ease(t: number) { return t * t * (3 - 2 * t); }

/** Where a hazard is at time t, and whether touching it hurts. */
export function hazardAt(h: Hazard, t: number): { x: number; y: number; z: number; on: boolean } {
  const w = h.period ? (t / h.period + h.phase) * Math.PI * 2 : 0;
  switch (h.kind) {
    case 'saw': return { x: h.x, y: h.y, z: h.z, on: true };
    case 'high': return { x: h.x, y: h.y + 4.6, z: h.z, on: true };
    case 'pop': {
      // rests for a moment at the top and the bottom
      const u = Math.max(-1, Math.min(1, Math.sin(w) * 1.8));
      return { x: h.x, y: h.y - h.r * 0.65 + u * h.r * 0.75, z: h.z, on: u > -0.6 };
    }
    case 'slide': return { x: h.x + Math.sin(w) * 4.5, y: h.y, z: h.z, on: true };
    case 'swing': {
      const a = Math.sin(w) * 1.15;
      const z = Math.sin(a) * SWING;
      return { x: h.x, y: h.y + 1.1 + SWING * (1 - Math.cos(a)), z: h.z + z, on: Math.abs(z) < 1.7 };
    }
    case 'biter': {
      const u = Math.max(-1, Math.min(1, Math.sin(w) * 2.2));
      return { x: h.x, y: h.y - 1.5 + u * 1.6, z: h.z, on: u > -0.5 };
    }
    case 'shark': {
      const u = sharkUp(h, t);
      return { x: h.x, y: u < 0 ? -4 : -3 + (h.y + 5) * Math.sin(u * Math.PI), z: h.z, on: u >= 0 };
    }
    case 'fire': return { x: h.x, y: h.y, z: h.z, on: Math.sin(w) > 0 };
  }
}
/** How far through its jump a shark is, 0 to 1, or -1 while it swims. */
export function sharkUp(h: Hazard, t: number) {
  const c = (((t / h.period + h.phase) % 1) + 1) % 1;
  const up = 1.5 / h.period;
  return c < up ? c / up : -1;
}
export const SWING = 5.5;
