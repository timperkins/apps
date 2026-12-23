import type { Stage } from '../../../shared/levels';

// The holes, nine to a course, and the ball physics. Pure code (no DOM), so tests and the hole checker can run it.

export const W = 400;
export const H = 700;
export const BALL_R = 7;
export const CUP_R = 11;
export const MAX_SHOT = 760;
export const MAX_STROKES = 8;

export type Pt = [number, number];
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Circle {
  x: number;
  y: number;
  r: number;
}

export interface Mover extends Rect {
  /** It slides to (x + dx, y + dy) and back. */
  dx: number;
  dy: number;
  period: number;
  phase?: number;
}
export interface Windmill {
  x: number;
  y: number;
  arm: number;
  blades: number;
  /** Radians per second; negative turns the other way. */
  spin: number;
}
export interface Boost extends Rect {
  /** Direction the arrows point, in radians (0 = right, -PI/2 = up). */
  dir: number;
}
export interface Portal {
  a: Circle;
  b: Pt;
}
export interface Loop {
  /** Centre and radius of the loop ring. */
  x: number;
  y: number;
  r: number;
  /** Enter here moving up, fast enough, and you come out at the top. */
  entry: Rect;
  exitY: number;
  minSpeed: number;
}

export interface Hole {
  name: string;
  par: number;
  tee: Pt;
  cup: Pt;
  /** The fairway's edge: a closed polygon, and a wall. */
  outline: Pt[];
  blocks?: Rect[];
  bumpers?: Circle[];
  lava?: (Rect | Circle)[];
  water?: (Rect | Circle)[];
  sand?: (Rect | Circle)[];
  ice?: (Rect | Circle)[];
  boosts?: Boost[];
  movers?: Mover[];
  windmills?: Windmill[];
  portals?: Portal[];
  loops?: Loop[];
}

const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];
const UP = -Math.PI / 2;

const LAVA_LAND: Hole[] = [
  {
    name: 'Warm Up',
    par: 2,
    tee: [200, 580],
    cup: [200, 130],
    outline: box(100, 60, 300, 640),
    bumpers: [{ x: 200, y: 350, r: 22 }],
  },
  {
    name: 'Lava Bridge',
    par: 3,
    tee: [200, 590],
    cup: [200, 120],
    outline: box(60, 60, 340, 640),
    lava: [
      { x: 60, y: 230, w: 112, h: 240 },
      { x: 228, y: 230, w: 112, h: 240 },
    ],
    bumpers: [
      { x: 110, y: 150, r: 16 },
      { x: 290, y: 150, r: 16 },
    ],
  },
  {
    name: 'Windmill',
    par: 3,
    tee: [200, 590],
    cup: [200, 120],
    outline: box(90, 60, 310, 640),
    blocks: [
      { x: 90, y: 330, w: 70, h: 50 },
      { x: 240, y: 330, w: 70, h: 50 },
    ],
    windmills: [{ x: 200, y: 355, arm: 58, blades: 4, spin: 1.5 }],
  },
  {
    name: 'Loop-de-Loop',
    par: 2,
    tee: [200, 600],
    cup: [160, 115],
    outline: box(120, 60, 280, 640),
    blocks: [{ x: 120, y: 280, w: 160, h: 150 }],
    loops: [{ x: 200, y: 355, r: 62, entry: { x: 150, y: 426, w: 100, h: 20 }, exitY: 272, minSpeed: 380 }],
  },
  {
    name: 'Moving Walls',
    par: 3,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(70, 60, 330, 640),
    movers: [
      { x: 70, y: 480, w: 120, h: 16, dx: 140, dy: 0, period: 3 },
      { x: 210, y: 360, w: 120, h: 16, dx: -140, dy: 0, period: 2.4 },
      { x: 70, y: 240, w: 120, h: 16, dx: 140, dy: 0, period: 2, phase: 0.5 },
    ],
  },
  {
    name: 'Ice Corner',
    par: 3,
    tee: [120, 610],
    cup: [290, 115],
    outline: [
      [60, 660],
      [180, 660],
      [180, 170],
      [340, 170],
      [340, 60],
      [60, 60],
    ],
    ice: [{ x: 60, y: 250, w: 120, h: 280 }],
    sand: [{ x: 95, y: 95, r: 32 }],
    bumpers: [{ x: 230, y: 115, r: 12 }],
  },
  {
    name: 'Boost Alley',
    par: 3,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(60, 60, 340, 640),
    lava: [
      { x: 60, y: 290, w: 120, h: 130 },
      { x: 220, y: 290, w: 120, h: 130 },
      { x: 60, y: 60, w: 50, h: 80 },
      { x: 290, y: 60, w: 50, h: 80 },
    ],
    boosts: [{ x: 172, y: 450, w: 56, h: 44, dir: UP }],
    bumpers: [
      { x: 200, y: 200, r: 13 },
      { x: 150, y: 175, r: 15 },
      { x: 250, y: 175, r: 15 },
    ],
  },
  {
    name: 'Portal Pit',
    par: 2,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(60, 60, 340, 640),
    blocks: [
      { x: 130, y: 60, w: 12, h: 170 },
      { x: 258, y: 60, w: 12, h: 170 },
      { x: 130, y: 218, w: 140, h: 12 },
    ],
    water: [{ x: 200, y: 400, r: 46 }],
    portals: [{ a: { x: 290, y: 330, r: 18 }, b: [200, 195] }],
    bumpers: [{ x: 110, y: 330, r: 18 }],
  },
  {
    name: 'Volcano',
    par: 4,
    tee: [200, 610],
    cup: [200, 100],
    outline: box(50, 50, 350, 650),
    lava: [{ x: 200, y: 340, r: 68 }],
    bumpers: [
      { x: 95, y: 340, r: 16 },
      { x: 305, y: 340, r: 16 },
    ],
    movers: [{ x: 50, y: 520, w: 110, h: 16, dx: 190, dy: 0, period: 2.6 }],
    windmills: [{ x: 200, y: 195, arm: 64, blades: 3, spin: -2 }],
    sand: [{ x: 270, y: 70, w: 70, h: 50 }],
    boosts: [{ x: 60, y: 230, w: 40, h: 40, dir: UP }],
  },
];

const FROZEN_FALLS: Hole[] = [
  {
    name: 'Snowman',
    par: 3,
    tee: [200, 590],
    cup: [200, 120],
    outline: box(80, 60, 320, 640),
    ice: [{ x: 80, y: 420, w: 240, h: 90 }],
    bumpers: [
      { x: 200, y: 350, r: 34 },
      { x: 200, y: 284, r: 24 },
      { x: 200, y: 236, r: 16 },
    ],
  },
  {
    name: 'Frozen Pond',
    par: 3,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(50, 60, 350, 640),
    ice: [{ x: 200, y: 350, r: 105 }],
    water: [
      { x: 105, y: 350, r: 26 },
      { x: 295, y: 350, r: 26 },
      { x: 200, y: 265, r: 20 },
    ],
  },
  {
    name: 'Ice Bridge',
    par: 3,
    tee: [110, 600],
    cup: [290, 110],
    outline: box(60, 60, 340, 640),
    water: [
      { x: 60, y: 290, w: 104, h: 130 },
      { x: 236, y: 290, w: 104, h: 130 },
    ],
    ice: [{ x: 164, y: 290, w: 72, h: 130 }],
    bumpers: [{ x: 200, y: 180, r: 16 }],
  },
  {
    name: 'Snow Fences',
    par: 4,
    tee: [290, 600],
    cup: [110, 110],
    outline: box(60, 60, 340, 640),
    blocks: [
      { x: 150, y: 470, w: 190, h: 18 },
      { x: 60, y: 330, w: 190, h: 18 },
      { x: 150, y: 190, w: 190, h: 18 },
    ],
    ice: [{ x: 60, y: 350, w: 280, h: 118 }],
  },
  {
    name: 'Igloo',
    par: 3,
    tee: [200, 600],
    cup: [200, 150],
    outline: box(60, 60, 340, 640),
    blocks: [
      { x: 125, y: 90, w: 150, h: 14 },
      { x: 125, y: 90, w: 14, h: 130 },
      { x: 261, y: 90, w: 14, h: 130 },
      { x: 125, y: 206, w: 48, h: 14 },
      { x: 227, y: 206, w: 48, h: 14 },
    ],
    ice: [{ x: 60, y: 260, w: 280, h: 170 }],
    bumpers: [
      { x: 110, y: 470, r: 15 },
      { x: 290, y: 470, r: 15 },
    ],
  },
  {
    name: 'Ski Slope',
    par: 3,
    tee: [280, 610],
    cup: [110, 115],
    outline: [
      [220, 660],
      [340, 660],
      [340, 60],
      [60, 60],
      [60, 170],
      [220, 170],
    ],
    ice: [{ x: 220, y: 250, w: 120, h: 280 }],
    windmills: [{ x: 205, y: 115, arm: 44, blades: 3, spin: 1.6 }],
  },
  {
    name: 'Snow Plows',
    par: 3,
    tee: [200, 610],
    cup: [200, 100],
    outline: box(60, 50, 340, 650),
    movers: [
      { x: 60, y: 500, w: 90, h: 20, dx: 190, dy: 0, period: 3 },
      { x: 250, y: 370, w: 90, h: 20, dx: -190, dy: 0, period: 2.6 },
      { x: 60, y: 240, w: 90, h: 20, dx: 190, dy: 0, period: 2.2 },
    ],
    ice: [{ x: 60, y: 270, w: 280, h: 90 }],
  },
  {
    name: 'Ice Cave',
    par: 3,
    tee: [200, 600],
    cup: [200, 120],
    outline: box(60, 60, 340, 640),
    blocks: [{ x: 60, y: 310, w: 280, h: 18 }],
    portals: [
      { a: { x: 105, y: 380, r: 18 }, b: [290, 250] },
      { a: { x: 295, y: 380, r: 18 }, b: [110, 560] },
    ],
    ice: [{ x: 60, y: 410, w: 280, h: 90 }],
    water: [{ x: 200, y: 215, r: 28 }],
  },
  {
    name: 'Avalanche',
    par: 4,
    tee: [200, 615],
    cup: [200, 95],
    outline: box(50, 45, 350, 655),
    windmills: [
      { x: 125, y: 430, arm: 56, blades: 4, spin: 1.4 },
      { x: 275, y: 430, arm: 56, blades: 4, spin: -1.4 },
    ],
    ice: [{ x: 50, y: 230, w: 300, h: 120 }],
    water: [
      { x: 50, y: 160, w: 100, h: 60 },
      { x: 250, y: 160, w: 100, h: 60 },
    ],
    boosts: [{ x: 178, y: 510, w: 44, h: 44, dir: UP }],
  },
];

const DESERT_DUNES: Hole[] = [
  {
    name: 'The Dune',
    par: 3,
    tee: [200, 590],
    cup: [200, 120],
    outline: box(80, 60, 320, 640),
    sand: [
      { x: 80, y: 300, w: 150, h: 100 },
      { x: 270, y: 220, r: 38 },
    ],
  },
  {
    name: 'Cactus Patch',
    par: 3,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(60, 60, 340, 640),
    bumpers: [
      { x: 130, y: 460, r: 17 },
      { x: 270, y: 430, r: 17 },
      { x: 200, y: 340, r: 20 },
      { x: 115, y: 260, r: 17 },
      { x: 285, y: 230, r: 17 },
    ],
  },
  {
    name: 'Oasis',
    par: 3,
    tee: [200, 600],
    cup: [200, 110],
    outline: box(50, 60, 350, 640),
    sand: [{ x: 200, y: 340, r: 110 }],
    water: [{ x: 200, y: 340, r: 62 }],
  },
  {
    name: 'Pyramid',
    par: 3,
    tee: [200, 610],
    cup: [200, 95],
    outline: [
      [50, 650],
      [350, 650],
      [240, 55],
      [160, 55],
    ],
    blocks: [
      { x: 140, y: 440, w: 120, h: 26 },
      { x: 165, y: 414, w: 70, h: 26 },
      { x: 186, y: 388, w: 28, h: 26 },
    ],
    sand: [{ x: 170, y: 230, w: 60, h: 40 }],
  },
  {
    name: 'Desert Loop',
    par: 3,
    tee: [200, 600],
    cup: [240, 110],
    outline: box(120, 60, 280, 640),
    blocks: [{ x: 120, y: 280, w: 160, h: 150 }],
    loops: [{ x: 200, y: 355, r: 62, entry: { x: 150, y: 426, w: 100, h: 20 }, exitY: 272, minSpeed: 400 }],
    sand: [
      { x: 120, y: 60, w: 70, h: 70 },
      { x: 120, y: 490, w: 40, h: 60 },
    ],
  },
  {
    name: 'Mirage',
    par: 3,
    tee: [100, 600],
    cup: [300, 110],
    outline: box(50, 60, 350, 640),
    blocks: [{ x: 50, y: 330, w: 300, h: 16 }],
    portals: [
      { a: { x: 290, y: 400, r: 18 }, b: [100, 260] },
      { a: { x: 110, y: 400, r: 18 }, b: [300, 590] },
    ],
    lava: [{ x: 200, y: 200, r: 30 }],
    sand: [{ x: 160, y: 440, w: 80, h: 60 }],
  },
  {
    name: 'Camel Train',
    par: 3,
    tee: [200, 610],
    cup: [200, 100],
    outline: box(60, 50, 340, 650),
    movers: [
      { x: 70, y: 420, w: 44, h: 26, dx: 226, dy: 0, period: 4 },
      { x: 70, y: 350, w: 44, h: 26, dx: 226, dy: 0, period: 4, phase: 0.12 },
      { x: 70, y: 280, w: 44, h: 26, dx: 226, dy: 0, period: 4, phase: 0.24 },
    ],
    sand: [
      { x: 60, y: 180, w: 80, h: 50 },
      { x: 260, y: 180, w: 80, h: 50 },
    ],
  },
  {
    name: 'Quicksand',
    par: 4,
    tee: [110, 600],
    cup: [290, 110],
    outline: box(60, 60, 340, 640),
    sand: [
      { x: 60, y: 400, w: 190, h: 120 },
      { x: 150, y: 200, w: 190, h: 120 },
    ],
    bumpers: [{ x: 200, y: 360, r: 18 }],
  },
  {
    name: 'Sphinx',
    par: 4,
    tee: [200, 615],
    cup: [200, 95],
    outline: box(50, 45, 350, 655),
    lava: [
      { x: 50, y: 400, w: 95, h: 60 },
      { x: 255, y: 400, w: 95, h: 60 },
    ],
    windmills: [{ x: 200, y: 290, arm: 66, blades: 4, spin: 1.5 }],
    blocks: [
      { x: 50, y: 270, w: 66, h: 40 },
      { x: 284, y: 270, w: 66, h: 40 },
    ],
    movers: [{ x: 130, y: 170, w: 60, h: 16, dx: 80, dy: 0, period: 2.4 }],
    boosts: [{ x: 178, y: 520, w: 44, h: 40, dir: UP }],
  },
];

/** The same hole the other way round, with everything that moves a little quicker. */
function mirrored(h: Hole): Hole {
  const pt = ([x, y]: Pt): Pt => [W - x, y];
  const shape = <T extends Rect | Circle>(s: T): T => ('r' in s ? { ...s, x: W - s.x } : { ...s, x: W - s.x - s.w });
  return {
    ...h,
    tee: pt(h.tee),
    cup: pt(h.cup),
    outline: h.outline.map(pt),
    blocks: h.blocks?.map(shape),
    bumpers: h.bumpers?.map(shape),
    lava: h.lava?.map(shape),
    water: h.water?.map(shape),
    sand: h.sand?.map(shape),
    ice: h.ice?.map(shape),
    boosts: h.boosts?.map(b => ({ ...shape(b), dir: Math.PI - b.dir })),
    movers: h.movers?.map(m => ({ ...shape(m), dx: -m.dx, period: m.period * 0.85 })),
    windmills: h.windmills?.map(m => ({ ...m, x: W - m.x, spin: -m.spin * 1.15 })),
    portals: h.portals?.map(p => ({ a: shape(p.a), b: pt(p.b) })),
    loops: h.loops?.map(l => ({ ...l, x: W - l.x, entry: shape(l.entry) })),
  };
}
const remix = (name: string, h: Hole): Hole => ({ ...mirrored(h), name });

export interface Course extends Stage {
  holes: Hole[];
  /** What the fairway and the ground around it are made of. */
  turf: 'grass' | 'snow' | 'sand';
}

export const COURSES: Course[] = [
  { name: 'Lava Land', note: 'Nine holes. Finish in par + 8 or better.', holes: LAVA_LAND, turf: 'grass' },
  { name: 'Frozen Falls', note: 'Slippery ice and cold ponds.', mood: 'snow', holes: FROZEN_FALLS, turf: 'snow' },
  { name: 'Desert Dunes', note: 'Deep sand, a loop and a camel train.', mood: 'sand', holes: DESERT_DUNES, turf: 'sand' },
  {
    name: 'Midnight Masters',
    note: 'The hardest holes, turned around, at night.',
    mood: 'night',
    turf: 'grass',
    holes: [
      remix('Moonlit Bridge', LAVA_LAND[1]),
      remix('Night Mill', LAVA_LAND[2]),
      remix('Dark Corner', LAVA_LAND[5]),
      remix('Star Loop', DESERT_DUNES[4]),
      remix('Sleepy Snow Plows', FROZEN_FALLS[6]),
      remix('Rocket Alley', LAVA_LAND[6]),
      remix('Ghost Cave', FROZEN_FALLS[7]),
      remix('Midnight Sphinx', DESERT_DUNES[8]),
      remix('Last Volcano', LAVA_LAND[8]),
    ],
  },
];
/** This many strokes over par still opens the next course. */
export const OVER_PAR_OK = 8;

/** The course being played. */
export let COURSE = COURSES[0];
export let HOLES = COURSE.holes;
export let TOTAL_PAR = parOf(COURSE);
function parOf(c: Course) {
  return c.holes.reduce((s, h) => s + h.par, 0);
}
/** Switches to a course (a number from another device is made safe first) and says which one it is. */
export function setCourse(i: number): number {
  const n = Math.max(0, Math.min(COURSES.length - 1, Math.floor(Number(i) || 0)));
  COURSE = COURSES[n];
  HOLES = COURSE.holes;
  TOTAL_PAR = parOf(COURSE);
  return n;
}

// ---- geometry ----

const isCircle = (s: Rect | Circle): s is Circle => 'r' in s;
export function inShape(s: Rect | Circle, x: number, y: number) {
  if (isCircle(s)) return (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r * s.r;
  return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h;
}
const inAny = (list: (Rect | Circle)[] | undefined, x: number, y: number) => !!list?.some(s => inShape(s, x, y));

export function moverAt(m: Mover, t: number): Rect {
  const k = (1 - Math.cos(((t / m.period + (m.phase ?? 0)) * Math.PI * 2))) / 2;
  return { x: m.x + m.dx * k, y: m.y + m.dy * k, w: m.w, h: m.h };
}
/** Speed of a mover at time t. */
function moverVel(m: Mover, t: number): Pt {
  const w = (Math.PI * 2) / m.period;
  const dk = (Math.sin((t / m.period + (m.phase ?? 0)) * Math.PI * 2) * w) / 2;
  return [m.dx * dk, m.dy * dk];
}
export function bladeAngle(w: Windmill, i: number, t: number) {
  return w.spin * t + (i * Math.PI * 2) / w.blades;
}
export const BLADE_W = 7;

/** Wall segments of a hole that never move. */
export function staticSegs(h: Hole): [number, number, number, number][] {
  const segs: [number, number, number, number][] = [];
  const poly = (p: Pt[]) => p.forEach((a, i) => segs.push([a[0], a[1], p[(i + 1) % p.length][0], p[(i + 1) % p.length][1]]));
  poly(h.outline);
  for (const b of h.blocks ?? []) poly(box(b.x, b.y, b.x + b.w, b.y + b.h));
  return segs;
}

// ---- the ball ----

export type BallEvent = 'wall' | 'bumper' | 'cup' | 'lava' | 'water' | 'boost' | 'loop' | 'loopFail' | 'warp';

export class Ball {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  /** Where the last shot was from; hazards put you back here. */
  lastX: number;
  lastY: number;
  sunk = false;
  /** In a loop: 0..1 how far round, else -1. */
  loopT = -1;
  loopOf: Loop | null = null;
  loopSpeed = 0;
  private warpLock = false;
  private boosting = false;
  private segs: [number, number, number, number][];

  constructor(
    readonly hole: Hole,
    private emit: (e: BallEvent, power: number) => void = () => {},
  ) {
    [this.x, this.y] = hole.tee;
    this.lastX = this.x;
    this.lastY = this.y;
    this.segs = staticSegs(hole);
  }

  get moving() {
    return this.loopT >= 0 || this.vx !== 0 || this.vy !== 0;
  }

  shoot(angle: number, power: number) {
    const p = Math.max(0, Math.min(1, power));
    this.lastX = this.x;
    this.lastY = this.y;
    this.vx = Math.cos(angle) * p * MAX_SHOT;
    this.vy = Math.sin(angle) * p * MAX_SHOT;
  }

  /** Advances by dt seconds; t is the hole's clock (for moving walls and windmills). */
  update(dt: number, t: number) {
    if (this.sunk) return;
    if (this.loopT >= 0) {
      this.loopT += dt / 0.9;
      const lp = this.loopOf!;
      if (this.loopT >= 1) {
        this.loopT = -1;
        this.x = lp.x;
        this.y = lp.exitY;
        this.vx = 0;
        this.vy = -this.loopSpeed * 0.92;
      } else {
        const [lx, ly] = loopPos(lp, this.loopT);
        this.x = lx;
        this.y = ly;
      }
      return;
    }
    const speed = Math.hypot(this.vx, this.vy);
    const n = Math.max(1, Math.ceil((speed * dt) / 2.5));
    const h = dt / n;
    for (let i = 0; i < n && !this.sunk && this.loopT < 0; i++) this.step(h, t + h * i);
  }

  private step(dt: number, t: number) {
    const hole = this.hole;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // ground
    let base = 70,
      drag = 0.5;
    if (inAny(hole.sand, this.x, this.y)) {
      base = 520;
      drag = 2.4;
    } else if (inAny(hole.ice, this.x, this.y)) {
      base = 8;
      drag = 0.08;
    }
    // boost pads push you their way, up to a good speed
    const pad = hole.boosts?.find(b => inShape(b, this.x, this.y));
    if (pad) {
      const along = this.vx * Math.cos(pad.dir) + this.vy * Math.sin(pad.dir);
      if (along < 760) {
        this.vx += Math.cos(pad.dir) * 2600 * dt;
        this.vy += Math.sin(pad.dir) * 2600 * dt;
      }
      base = 0;
      drag = 0;
      if (!this.boosting) this.emit('boost', 1);
    }
    this.boosting = !!pad;

    // loops
    for (const lp of hole.loops ?? []) {
      if (this.vy < 0 && inShape(lp.entry, this.x, this.y)) {
        const sp = Math.hypot(this.vx, this.vy);
        if (-this.vy >= lp.minSpeed) {
          this.loopOf = lp;
          this.loopT = 0;
          this.loopSpeed = sp;
          this.x = lp.x;
          this.emit('loop', 1);
          return;
        }
        // not fast enough: up the ramp and back down
        this.vy = Math.abs(this.vy) * 0.6;
        this.vx *= 0.6;
        this.emit('loopFail', 0.5);
      }
    }

    // portals
    let onPortal = false;
    for (const p of hole.portals ?? []) {
      if (inShape(p.a, this.x, this.y)) {
        onPortal = true;
        if (!this.warpLock && (this.vx || this.vy)) {
          this.x = p.b[0];
          this.y = p.b[1];
          this.warpLock = true;
          this.emit('warp', 1);
        }
      }
      if (Math.hypot(this.x - p.b[0], this.y - p.b[1]) < p.a.r) onPortal = true;
    }
    if (!onPortal) this.warpLock = false;

    // walls
    for (const s of this.segs) this.hitSeg(s[0], s[1], s[2], s[3], 0, 0, 0.75);
    for (const m of hole.movers ?? []) {
      const r = moverAt(m, t),
        [mvx, mvy] = moverVel(m, t);
      this.hitRect(r, mvx, mvy);
    }
    for (const w of hole.windmills ?? []) {
      for (let i = 0; i < w.blades; i++) {
        const a = bladeAngle(w, i, t);
        const ex = w.x + Math.cos(a) * w.arm,
          ey = w.y + Math.sin(a) * w.arm;
        this.hitSeg(w.x, w.y, ex, ey, w.spin, 0, 0.7, w, BLADE_W / 2);
      }
      this.hitCircle(w.x, w.y, 9, 0.7, false);
    }
    for (const b of hole.bumpers ?? []) this.hitCircle(b.x, b.y, b.r, 1, true);

    // friction
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 0) {
      const ns = Math.max(0, sp - (base + drag * sp) * dt);
      if (ns < 4 && !pad) {
        this.vx = this.vy = 0;
      } else {
        this.vx *= ns / sp;
        this.vy *= ns / sp;
      }
    }

    // the cup
    const [cx, cy] = hole.cup;
    const d = Math.hypot(this.x - cx, this.y - cy);
    const sp2 = Math.hypot(this.vx, this.vy);
    if (d < CUP_R) {
      if (sp2 < 400) {
        this.sunk = true;
        this.x = cx;
        this.y = cy;
        this.vx = this.vy = 0;
        this.emit('cup', 1);
        return;
      }
      // too fast: it hops over and slows down
      this.vx *= 0.97;
      this.vy *= 0.97;
    } else if (d < CUP_R + 10 && sp2 < 140 && sp2 > 0) {
      // slow rolls near the lip get pulled in
      this.vx += ((cx - this.x) / d) * 500 * dt;
      this.vy += ((cy - this.y) / d) * 500 * dt;
    }

    // hazards: back to where you hit from
    for (const kind of ['lava', 'water'] as const) {
      if (inAny(hole[kind], this.x, this.y)) {
        this.x = this.lastX;
        this.y = this.lastY;
        this.vx = this.vy = 0;
        this.emit(kind, 1);
        return;
      }
    }
  }

  private bounce(nx: number, ny: number, pen: number, svx: number, svy: number, rest: number) {
    this.x += nx * pen;
    this.y += ny * pen;
    const rvx = this.vx - svx,
      rvy = this.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      this.vx -= (1 + rest) * vn * nx;
      this.vy -= (1 + rest) * vn * ny;
      if (-vn > 40) this.emit('wall', Math.min(1, -vn / 800));
    }
  }

  private hitSeg(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    spin: number,
    _u: number,
    rest: number,
    pivot?: Windmill,
    thick = 2,
  ) {
    const dx = x2 - x1,
      dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let k = ((this.x - x1) * dx + (this.y - y1) * dy) / len2;
    k = Math.max(0, Math.min(1, k));
    const px = x1 + dx * k,
      py = y1 + dy * k;
    let nx = this.x - px,
      ny = this.y - py;
    const d = Math.hypot(nx, ny);
    const min = BALL_R + thick;
    if (d >= min) return;
    if (d < 1e-6) {
      nx = -dy;
      ny = dx;
    }
    const nl = Math.hypot(nx, ny);
    nx /= nl;
    ny /= nl;
    // a spinning blade moves at spin x radius, sideways
    let svx = 0,
      svy = 0;
    if (pivot) {
      svx = -spin * (py - pivot.y);
      svy = spin * (px - pivot.x);
    }
    this.bounce(nx, ny, min - d, svx, svy, rest);
  }

  private hitRect(r: Rect, svx: number, svy: number) {
    const px = Math.max(r.x, Math.min(r.x + r.w, this.x));
    const py = Math.max(r.y, Math.min(r.y + r.h, this.y));
    let nx = this.x - px,
      ny = this.y - py;
    const d = Math.hypot(nx, ny);
    if (d >= BALL_R) return;
    if (d < 1e-6) {
      // centre inside: push out the shortest way
      const opts: [number, number, number][] = [
        [this.x - r.x, -1, 0],
        [r.x + r.w - this.x, 1, 0],
        [this.y - r.y, 0, -1],
        [r.y + r.h - this.y, 0, 1],
      ];
      opts.sort((a, b) => a[0] - b[0]);
      const [dist, ox, oy] = opts[0];
      this.bounce(ox, oy, dist + BALL_R, svx, svy, 0.75);
      return;
    }
    nx /= d;
    ny /= d;
    this.bounce(nx, ny, BALL_R - d, svx, svy, 0.75);
  }

  private hitCircle(cx: number, cy: number, r: number, rest: number, kick: boolean) {
    let nx = this.x - cx,
      ny = this.y - cy;
    const d = Math.hypot(nx, ny);
    const min = r + BALL_R;
    if (d >= min || d < 1e-6) return;
    nx /= d;
    ny /= d;
    this.x = cx + nx * min;
    this.y = cy + ny * min;
    const vn = this.vx * nx + this.vy * ny;
    if (vn < 0) {
      this.vx -= (1 + rest) * vn * nx;
      this.vy -= (1 + rest) * vn * ny;
      if (kick) {
        // bumpers kick you away
        this.vx += nx * 220;
        this.vy += ny * 220;
        this.emit('bumper', 1);
      } else if (-vn > 40) this.emit('wall', Math.min(1, -vn / 800));
    }
  }
}

/** Where a ball is, k of the way through a loop: 1.5 turns, in at the bottom, out at the top. */
export function loopPos(lp: Loop, k: number): Pt {
  const a = Math.PI / 2 - k * Math.PI * 3; // starts at the bottom, goes round anticlockwise on screen
  return [lp.x + Math.cos(a) * lp.r, lp.y + Math.sin(a) * lp.r];
}

/** Runs one shot to rest (or the cup) and returns the ball. For tests and the hole checker. */
export function simulateShot(hole: Hole, from: Pt, angle: number, power: number, t0 = 0, maxT = 20) {
  const events: BallEvent[] = [];
  const b = new Ball(hole, e => events.push(e));
  b.x = from[0];
  b.y = from[1];
  b.shoot(angle, power);
  let t = t0;
  const dt = 1 / 60;
  while (b.moving && !b.sunk && t - t0 < maxT) {
    b.update(dt, t);
    t += dt;
    if (events.includes('lava') || events.includes('water')) break;
  }
  return { ball: b, events, t };
}
