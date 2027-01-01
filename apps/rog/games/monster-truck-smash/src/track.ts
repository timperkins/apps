// The arena track: dirt ground, ramps, hills, and rows of cars to crush.
// Built from a seed, chunk by chunk as trucks drive along, so every device in a round gets the same track.

import type { Stage } from '../../../shared/levels';

/** One show to win. */
export interface Arena extends Stage {
  secs: number;
  /** Coins you need for the next show. */
  goal: number;
  /** How often each piece of track comes up: a plain row, a ramp, bumpy hills, a big hill, a mega ramp. */
  mix: [row: number, kicker: number, hills: number, big: number, mega: number];
  /** Share of rows that are buses, and that are fuel tankers. */
  buses: number;
  tankers: number;
  /** Pull of the ground (1 is normal). */
  gravity: number;
  /** Color of the ground. */
  dirt?: string;
}

export const ARENAS: Arena[] = [
  { name: 'County fair', note: 'Get 1,200 coins in 60 seconds.', secs: 60, goal: 1200, mix: [32, 30, 14, 8, 16], buses: 0.12, tankers: 0, gravity: 1 },
  { name: 'Bus depot', note: 'Buses are worth three cars.', mood: 'dawn', secs: 60, goal: 1800, mix: [50, 26, 8, 8, 8], buses: 0.5, tankers: 0, gravity: 1 },
  { name: 'Mud hills', note: 'Bumps everywhere. Do not tip over!', mood: 'rain', secs: 70, goal: 1200, mix: [18, 18, 42, 18, 4], buses: 0.12, tankers: 0, gravity: 1, dirt: '#5b4028' },
  { name: 'Fuel stop', note: 'Fuel tankers blow up and throw you sky high.', secs: 70, goal: 2400, mix: [40, 26, 12, 10, 12], buses: 0.1, tankers: 0.35, gravity: 1 },
  { name: 'Mega ramps', note: 'Huge jumps. Time for some flips.', mood: 'dusk', secs: 75, goal: 2000, mix: [12, 22, 6, 8, 52], buses: 0.15, tankers: 0.08, gravity: 1 },
  { name: 'Snow bowl', note: 'Smash your way through the snow.', mood: 'snow', secs: 75, goal: 2200, mix: [28, 28, 22, 12, 10], buses: 0.22, tankers: 0.12, gravity: 1, dirt: '#c3cdd8' },
  { name: 'Moon rally', note: 'You weigh almost nothing up here.', mood: 'night', secs: 80, goal: 2000, mix: [28, 34, 14, 8, 16], buses: 0.15, tankers: 0.1, gravity: 0.5, dirt: '#8e8e94' },
  { name: 'Desert storm', note: 'You can hardly see the ramps.', mood: 'sand', secs: 80, goal: 2800, mix: [30, 26, 20, 14, 10], buses: 0.25, tankers: 0.15, gravity: 1, dirt: '#c49a5e' },
  { name: 'Volcano show', note: 'Tankers, buses and burning ground.', mood: 'embers', secs: 90, goal: 4000, mix: [36, 24, 12, 8, 20], buses: 0.25, tankers: 0.3, gravity: 1, dirt: '#4c3028' },
  { name: 'World finals', note: 'Two minutes. Everything at once.', mood: 'storm', secs: 120, goal: 5500, mix: [30, 26, 14, 10, 20], buses: 0.25, tankers: 0.22, gravity: 1 },
];

/** The show being played, and how long it lasts. */
export let ARENA = ARENAS[0];
export let ROUND = ARENA.secs;
/** Switches to a show (a number from another device is made safe first) and says which one it is. */
export function setArena(i: number): number {
  const n = Math.max(0, Math.min(ARENAS.length - 1, Math.floor(Number(i) || 0)));
  ARENA = ARENAS[n];
  ROUND = ARENA.secs;
  return n;
}

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CarKind = 'car' | 'bus' | 'van' | 'tanker';

export interface Car {
  x: number;
  w: number;
  h: number;
  /** Ground height under the car. */
  y: number;
  kind: CarKind;
  color: string;
  crushed: boolean;
  /** Seconds since it was crushed (for the squash animation). */
  ct: number;
}

export interface Coin {
  x: number;
  y: number;
  taken: boolean;
}

export const CAR_COLORS = ['#e23b3b', '#3b7be2', '#e2c23b', '#3bbf6a', '#b8b8c8', '#8a4fd8', '#f07a2a', '#2ac8d8'];
export const CRUSHED = 0.32;

export class Track {
  /** Ground outline, x ascending. */
  readonly pts: { x: number; y: number }[] = [
    { x: -1000, y: 0 },
    { x: 0, y: 0 },
  ];
  readonly cars: Car[] = [];
  readonly coins: Coin[] = [];
  private r: () => number;
  private endX = 0;
  private curY = 0;
  private n = 0;

  constructor(seed: number) {
    this.r = rng(seed);
    this.flat(380);
    this.carRow(2, 'car');
    this.flat(150);
  }

  /** Builds the track out to at least x. */
  ensure(x: number) {
    while (this.endX < x) this.chunk();
  }

  /** Ground height (no cars) at x. */
  ground(x: number): number {
    const p = this.pts;
    let lo = 0,
      hi = p.length - 1;
    if (x <= p[0].x) return p[0].y;
    if (x >= p[hi].x) return p[hi].y;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (p[m].x <= x) lo = m;
      else hi = m;
    }
    const a = p[lo],
      b = p[hi];
    return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  }

  /** The car whose span covers x, if any. */
  carAt(x: number): Car | null {
    const c = this.cars;
    let lo = 0,
      hi = c.length - 1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (c[m].x + c[m].w < x) lo = m + 1;
      else if (c[m].x > x) hi = m - 1;
      else return c[m];
    }
    return null;
  }

  /** How tall a car is at a point along it: hood and trunk are lower than the roof. */
  static carTop(c: Car, x: number): number {
    const f = (x - c.x) / c.w;
    // a crushed car is a low hump with sloped ends, so wheels roll over it
    if (c.crushed) return c.h * CRUSHED * Math.min(1, f / 0.15, (1 - f) / 0.15);
    if (c.kind === 'tanker') return f > 0.8 ? c.h * 0.8 : f < 0.03 ? c.h * 0.6 : c.h;
    if (c.kind === 'bus') return f < 0.04 || f > 0.96 ? c.h * 0.8 : c.h;
    if (c.kind === 'van') return f > 0.78 ? c.h * 0.6 : c.h;
    return f < 0.24 || f > 0.8 ? c.h * 0.55 : c.h;
  }

  /** Ground plus any car standing on it. */
  surface(x: number): { y: number; car: Car | null } {
    const g = this.ground(x);
    const car = this.carAt(x);
    return car ? { y: Math.max(g, car.y + Track.carTop(car, x)), car } : { y: g, car: null };
  }

  // ---- building ----

  private add(dx: number, dy: number) {
    this.endX += dx;
    this.curY += dy;
    this.pts.push({ x: this.endX, y: this.curY });
  }

  private flat(len: number) {
    this.add(len, 0);
  }

  private carRow(n: number, kind: CarKind) {
    const r = this.r;
    let x = this.endX + 30;
    for (let i = 0; i < n; i++) {
      const w = kind === 'bus' ? 170 : kind === 'tanker' ? 150 : kind === 'van' ? 82 : 72 + Math.floor(r() * 10);
      const h = kind === 'bus' || kind === 'tanker' ? 34 : kind === 'van' ? 30 : 25;
      const color = kind === 'bus' ? '#f2b01e' : kind === 'tanker' ? '#c8362b' : CAR_COLORS[Math.floor(r() * CAR_COLORS.length)];
      this.cars.push({ x, w, h, y: this.curY, kind, color, crushed: false, ct: 0 });
      x += w + 4;
    }
    this.flat(x - this.endX + 30);
  }

  /** A ramp that curves up: it ends steeper than it starts, so it throws you up in the air. */
  private kicker(len: number, h: number) {
    const x0 = this.endX,
      y0 = this.curY;
    for (let i = 1; i <= 8; i++) {
      const f = i / 8;
      this.pts.push({ x: x0 + len * f, y: y0 + h * (0.6 * f * f + 0.4 * f) });
    }
    this.endX = x0 + len;
    this.curY = y0 + h;
  }

  private coinArc(x0: number, y0: number, n: number, dx: number, rise: number) {
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      this.coins.push({ x: x0 + i * dx, y: y0 + rise * 4 * f * (1 - f), taken: false });
    }
  }

  private randomRow() {
    const r = this.r();
    if (r < ARENA.buses) this.carRow(1 + Math.floor(this.r() * 2), 'bus');
    else if (r < ARENA.buses + ARENA.tankers) this.carRow(1, 'tanker');
    else if (r < ARENA.buses + ARENA.tankers + 0.18) this.carRow(2 + Math.floor(this.r() * 3), 'van');
    else this.carRow(2 + Math.floor(this.r() * 5), 'car');
  }

  private chunk() {
    const r = this.r;
    this.n++;
    // keep the ground from wandering too far up or down
    const at = r() * ARENA.mix.reduce((n, m) => n + m, 0);
    let piece = 0;
    for (let sum = ARENA.mix[0]; piece < 4 && at >= sum; sum += ARENA.mix[piece]) piece++;
    if (piece === 0) {
      this.randomRow();
      this.flat(60 + r() * 140);
    } else if (piece === 1) {
      // a kicker ramp, then cars to land on
      const h = 50 + r() * (this.n > 6 ? 90 : 50);
      const ang = (18 + r() * 10) * (Math.PI / 180);
      const len = h / Math.tan(ang);
      this.flat(40);
      // curved kicker: gentle at the bottom, steepest at the lip
      this.kicker(len, h);
      const top = this.endX;
      this.add(6, -h);
      this.coinArc(top + 60, this.curY + h + 70, 5, 55, 80 + h * 0.6);
      this.flat(60 + r() * 60);
      this.randomRow();
      this.flat(80 + r() * 100);
    } else if (piece === 2) {
      // bumpy hills that throw you in the air
      const bumps = 2 + Math.floor(r() * 3);
      for (let b = 0; b < bumps; b++) {
        const amp = 26 + r() * 46,
          wl = 260 + r() * 220;
        const base = this.curY,
          x0 = this.endX;
        for (let i = 1; i <= 12; i++) {
          const f = i / 12;
          this.pts.push({ x: x0 + wl * f, y: base + amp * (1 - Math.cos(f * Math.PI * 2)) * 0.5 });
        }
        this.endX = x0 + wl;
        this.curY = base;
        if (r() < 0.5) this.coins.push({ x: x0 + wl / 2, y: base + amp + 60, taken: false });
      }
      this.flat(80);
    } else if (piece === 3) {
      // a big hill: up, cars on top, then down
      const up = this.curY > 150 ? 40 : 80 + r() * 80;
      this.add(260 + r() * 120, up);
      this.flat(40);
      this.randomRow();
      this.add(220 + r() * 120, -up - (this.curY > 0 ? r() * 60 : 0));
      this.flat(60);
    } else {
      // a mega ramp with a long gap and a car pile-up
      const h = 150 + r() * 80;
      const len = h / Math.tan(26 * (Math.PI / 180));
      this.flat(80);
      this.kicker(len, h);
      const top = this.endX;
      this.add(6, -h);
      this.coinArc(top + 80, this.curY + h + 90, 7, 60, 160);
      this.flat(200);
      this.carRow(5 + Math.floor(r() * 3), 'car');
      this.flat(120);
    }
    if (this.curY < -250) {
      this.add(300, 120);
      this.flat(60);
    }
  }
}
