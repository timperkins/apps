// The island: made from a seed, so every device in a game builds the same one.

export const CX = 1000,
  CY = 1000;
/** Your ship's dock: gold you bring here is safe from pirates. */
export const SAFE_R = 85;
export const PLAYER_R = 14;
export const PIRATE_R = 15;

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Thing {
  x: number;
  y: number;
  r: number;
  kind: 'palm' | 'rock' | 'bush';
}

export class Island {
  private ph: number[];
  things: Thing[] = [];
  dock: { x: number; y: number };
  ship: { x: number; y: number };

  constructor(public seed: number) {
    const r = rng(seed);
    this.ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
    const dockA = Math.PI / 2;
    const e = this.edge(dockA);
    this.dock = { x: CX + Math.cos(dockA) * (e - 45), y: CY + Math.sin(dockA) * (e - 45) };
    this.ship = { x: CX + Math.cos(dockA) * (e + 75), y: CY + Math.sin(dockA) * (e + 75) };
    const place = (n: number, kind: Thing['kind'], rmin: number, rmax: number) => {
      for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
        const x = CX + (r() * 2 - 1) * 900,
          y = CY + (r() * 2 - 1) * 900;
        const rad = rmin + r() * (rmax - rmin);
        if (!this.isLand(x, y, 70)) continue;
        if (Math.hypot(x - this.dock.x, y - this.dock.y) < SAFE_R + 70) continue;
        if (Math.hypot(x - CX, y - CY) < 120) continue;
        if (this.things.some(t => Math.hypot(t.x - x, t.y - y) < t.r + rad + 40)) continue;
        this.things.push({ x, y, r: rad, kind });
        i++;
      }
    };
    place(70, 'palm', 13, 16);
    place(22, 'rock', 18, 30);
    place(18, 'bush', 14, 18);
  }

  /** How far the shore is from the middle, in this direction. */
  edge(a: number) {
    const [p, q, s, t] = this.ph;
    return 760 + 70 * Math.sin(3 * a + p) + 45 * Math.sin(5 * a + q) + 25 * Math.sin(9 * a + s) + 12 * Math.sin(13 * a + t);
  }

  /** On land, at least `margin` in from the water. */
  isLand(x: number, y: number, margin = 0) {
    const dx = x - CX,
      dy = y - CY;
    return Math.hypot(dx, dy) < this.edge(Math.atan2(dy, dx)) - margin;
  }

  /** Can something this big stand here? */
  free(x: number, y: number, rad: number) {
    if (!this.isLand(x, y, rad * 0.5)) return false;
    for (const t of this.things) {
      // bushes are soft: you walk through them
      if (t.kind === 'bush') continue;
      const block = t.kind === 'palm' ? 8 : t.r;
      if (Math.hypot(t.x - x, t.y - y) < block + rad) return false;
    }
    return true;
  }

  inSafe(x: number, y: number, extra = 0) {
    return Math.hypot(x - this.dock.x, y - this.dock.y) < SAFE_R + extra;
  }

  /** A random open spot on land, away from the shore and the dock. */
  spot(r: () => number, margin = 70): { x: number; y: number } {
    for (let i = 0; i < 400; i++) {
      const x = CX + (r() * 2 - 1) * 860,
        y = CY + (r() * 2 - 1) * 860;
      if (!this.isLand(x, y, margin) || !this.free(x, y, 26) || this.inSafe(x, y, 120)) continue;
      return { x, y };
    }
    return { x: CX + 150, y: CY };
  }

  /** Moves something toward (x+dx, y+dy), sliding along trees and the shore. */
  move(x: number, y: number, dx: number, dy: number, rad: number, avoidSafe = false) {
    const ok = (nx: number, ny: number) => this.free(nx, ny, rad) && !(avoidSafe && this.inSafe(nx, ny, rad + 6));
    if (ok(x + dx, y + dy)) return { x: x + dx, y: y + dy, hit: false };
    if (ok(x + dx, y)) return { x: x + dx, y, hit: true };
    if (ok(x, y + dy)) return { x, y: y + dy, hit: true };
    return { x, y, hit: true };
  }

  outline(n: number, inset = 0): [number, number][] {
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        e = this.edge(a) - inset;
      pts.push([CX + Math.cos(a) * e, CY + Math.sin(a) * e]);
    }
    return pts;
  }
}
