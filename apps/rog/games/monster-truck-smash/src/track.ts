// The arena track: dirt ground, ramps, hills, and rows of cars to crush.
// Built from a seed, chunk by chunk as trucks drive along, so every device in a round gets the same track.

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type CarKind = 'car' | 'bus' | 'van';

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
      const w = kind === 'bus' ? 170 : kind === 'van' ? 82 : 72 + Math.floor(r() * 10);
      const h = kind === 'bus' ? 34 : kind === 'van' ? 30 : 25;
      const color = kind === 'bus' ? '#f2b01e' : CAR_COLORS[Math.floor(r() * CAR_COLORS.length)];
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
    if (r < 0.12) this.carRow(1 + Math.floor(this.r() * 2), 'bus');
    else if (r < 0.3) this.carRow(2 + Math.floor(this.r() * 3), 'van');
    else this.carRow(2 + Math.floor(this.r() * 5), 'car');
  }

  private chunk() {
    const r = this.r;
    this.n++;
    // keep the ground from wandering too far up or down
    const pick = r();
    if (pick < 0.32) {
      this.randomRow();
      this.flat(60 + r() * 140);
    } else if (pick < 0.62) {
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
    } else if (pick < 0.76) {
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
    } else if (pick < 0.84) {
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
