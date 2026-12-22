// The skate park: the same seed builds the same park on every device, so everyone skates the same run.
// World units: x to the right, y up, the flat ground at y = 0.

export type SegKind = 'flat' | 'kicker' | 'mega' | 'box' | 'bank' | 'ledge' | 'stairs';

/** A straight piece of ground from (x1, y1) to (x2, y2). Gaps between pieces are pits. */
export interface Seg {
  kind: SegKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A grind rail from (x1, y1) to (x2, y2). */
export interface Rail {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** A handrail down some stairs (a boardslide) or a flat rail (a 50-50). */
  hand: boolean;
}

export interface Star {
  x: number;
  y: number;
  taken: boolean;
}

export interface Park {
  segs: Seg[];
  rails: Rail[];
  stars: Star[];
  /** Pits: the ground is missing from a to b. */
  pits: { a: number; b: number }[];
  end: number;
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

/** A kicker's curve, as (dx, dy) points from its foot. Gets steeper toward the lip. */
const KICKER: [number, number][] = [
  [0, 0],
  [40, 6],
  [75, 22],
  [100, 42],
  [118, 64],
];
const MEGA: [number, number][] = [
  [0, 0],
  [50, 8],
  [95, 30],
  [130, 62],
  [152, 100],
  [164, 128],
];

export function buildPark(seed: number, length: number): Park {
  const r = rng(seed);
  const segs: Seg[] = [];
  const rails: Rail[] = [];
  const stars: Star[] = [];
  const pits: { a: number; b: number }[] = [];
  let x = -600;
  const flat = (len: number, y = 0) => {
    segs.push({ kind: 'flat', x1: x, y1: y, x2: x + len, y2: y });
    x += len;
  };
  const curve = (kind: SegKind, pts: [number, number][]) => {
    const x0 = x;
    for (let i = 1; i < pts.length; i++)
      segs.push({ kind, x1: x0 + pts[i - 1][0], y1: pts[i - 1][1], x2: x0 + pts[i][0], y2: pts[i][1] });
    x = x0 + pts[pts.length - 1][0];
  };
  const star = (sx: number, sy: number) => stars.push({ x: sx, y: sy, taken: false });

  flat(600 + 520);
  let last = '';
  while (x < length) {
    let pick = r();
    // no two of the same in a row, so the run keeps changing
    const kinds = ['kicker', 'gap', 'rail', 'box', 'ledge', 'mega', 'kicker', 'rail', 'gap'];
    let kind = kinds[Math.floor(pick * kinds.length)];
    if (kind === last) kind = kinds[(Math.floor(pick * kinds.length) + 3) % kinds.length];
    last = kind;
    pick = r();
    switch (kind) {
      case 'kicker': {
        curve('kicker', KICKER);
        star(x + 140, 64 + 150 + pick * 80);
        flat(380 + r() * 160);
        break;
      }
      case 'mega': {
        curve('mega', MEGA);
        star(x + 190, 128 + 260);
        star(x + 300, 128 + 160);
        flat(520 + r() * 120);
        break;
      }
      case 'gap': {
        curve('kicker', KICKER);
        const w = 130 + pick * 90;
        pits.push({ a: x, b: x + 16 + w });
        x += 16 + w;
        star(x - w / 2, 64 + 130);
        flat(400 + r() * 140);
        break;
      }
      case 'rail': {
        flat(60);
        const len = 260 + pick * 200;
        const h = 46 + r() * 14;
        rails.push({ x1: x, y1: h, x2: x + len, y2: h, hand: false });
        if (r() < 0.6) star(x + len * 0.6, h + 110);
        flat(len + 340 + r() * 120);
        break;
      }
      case 'box': {
        const h = 50 + pick * 20;
        segs.push({ kind: 'box', x1: x, y1: 0, x2: x + 110, y2: h });
        segs.push({ kind: 'box', x1: x + 110, y1: h, x2: x + 330, y2: h });
        segs.push({ kind: 'box', x1: x + 330, y1: h, x2: x + 450, y2: 0 });
        // a rail along the top of the box
        if (r() < 0.5) rails.push({ x1: x + 130, y1: h + 34, x2: x + 310, y2: h + 34, hand: false });
        star(x + 220, h + 170);
        x += 450;
        flat(320 + r() * 120);
        break;
      }
      case 'ledge': {
        // up a bank, along a ledge, then down the stairs with a handrail
        const h = 90 + pick * 30;
        segs.push({ kind: 'bank', x1: x, y1: 0, x2: x + 200, y2: h });
        segs.push({ kind: 'ledge', x1: x + 200, y1: h, x2: x + 400, y2: h });
        const sx = x + 400,
          sw = h * 1.7;
        segs.push({ kind: 'stairs', x1: sx, y1: h, x2: sx + sw, y2: 0 });
        rails.push({ x1: sx, y1: h + 42, x2: sx + sw, y2: 42, hand: true });
        star(sx + sw / 2, h + 150);
        x = sx + sw;
        flat(380 + r() * 140);
        break;
      }
    }
  }
  flat(4000);
  return { segs, rails, stars, pits, end: x };
}

/** The ground under x: its height and slope, or null over a pit. Searches from a hint to stay fast. */
export function groundAt(park: Park, x: number, hint = { i: 0 }): { y: number; slope: number; seg: Seg } | null {
  const s = park.segs;
  let i = Math.max(0, Math.min(s.length - 1, hint.i));
  while (i > 0 && s[i].x1 > x) i--;
  while (i < s.length - 1 && s[i].x2 <= x) i++;
  hint.i = i;
  const g = s[i];
  if (x < g.x1 || x > g.x2) return null;
  const slope = (g.y2 - g.y1) / (g.x2 - g.x1);
  return { y: g.y1 + slope * (x - g.x1), slope, seg: g };
}

export const railY = (r: Rail, x: number) => r.y1 + ((r.y2 - r.y1) * (x - r.x1)) / (r.x2 - r.x1);
