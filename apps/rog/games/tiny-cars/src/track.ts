import type { Stage } from '../../../shared/levels';

// The toy car tracks, all round the house. Each one is a closed loop through waypoints, smoothed into evenly spaced
// points, plus the puddles, zoom pads and kitchen things on it. Everything comes from fixed seeds,
// so every device in a race builds the same track.

export const ROAD = 180; // road width, in world units
const SPACING = 8;

export type Theme = 'floor' | 'table' | 'counter' | 'bath' | 'rug' | 'grass' | 'ice';
export type HazardKind = 'slip' | 'slow' | 'boost';
export type PropKind =
  | 'block'
  | 'ball'
  | 'bowl'
  | 'apple'
  | 'orange'
  | 'mug'
  | 'plate'
  | 'donut'
  | 'cookie'
  | 'salt'
  | 'egg'
  | 'lemon'
  | 'tomato'
  | 'can';

export interface Hazard {
  x: number;
  y: number;
  r: number;
  kind: HazardKind;
  /** Direction of the road here (zoom pads point this way). */
  a: number;
}

export interface Prop {
  x: number;
  y: number;
  r: number;
  kind: PropKind;
  color: string;
  spin: number;
}

export interface TrackInfo extends Stage {
  id: number;
  emoji: string;
  theme: Theme;
  laps: number;
  /** How fast the slowest and the fastest computer car can be (1 is as fast as you). */
  bots: [number, number];
  /** What lies on the road, picked at random from this list. */
  road: (HazardKind | 'prop')[];
  /** Big things that roll back and forth across the road. */
  rollers: number;
  /** How well tires hold (1 is normal). */
  grip: number;
}

const PLAIN: TrackInfo['road'] = ['slip', 'slow', 'boost', 'boost', 'prop'];
export const TRACKS: TrackInfo[] = [
  { id: 0, name: 'Kitchen Floor', note: 'Come 1st or 2nd to open the next race.', emoji: '🏠', theme: 'floor', laps: 3, bots: [0.8, 0.9], road: PLAIN, rollers: 0, grip: 1 },
  { id: 1, name: 'Breakfast Table', note: 'Tight bends between the plates.', emoji: '🥞', theme: 'table', laps: 3, bots: [0.82, 0.92], road: PLAIN, rollers: 0, grip: 1 },
  { id: 2, name: 'Countertop Dash', note: 'Long straights. Full speed!', emoji: '🧂', theme: 'counter', laps: 3, bots: [0.82, 0.94], road: PLAIN, rollers: 0, grip: 1 },
  { id: 3, name: 'Bathroom Splash', note: 'Soapy water everywhere.', emoji: '🛁', theme: 'bath', laps: 3, bots: [0.82, 0.93], road: ['slip', 'slip', 'slip', 'boost', 'prop'], rollers: 0, grip: 0.8 },
  { id: 4, name: 'Bedroom Rug', note: 'Balls roll across the road!', emoji: '🧸', theme: 'rug', laps: 3, bots: [0.83, 0.94], road: ['boost', 'boost', 'prop', 'slow'], rollers: 4, grip: 1 },
  { id: 5, name: 'Midnight Snack', note: 'Lights off. Follow your headlights.', mood: 'night', emoji: '🌙', theme: 'floor', laps: 4, bots: [0.82, 0.93], road: PLAIN, rollers: 0, grip: 1 },
  { id: 6, name: 'Rainy Picnic', note: 'Out in the wet grass.', mood: 'rain', emoji: '🧺', theme: 'grass', laps: 4, bots: [0.84, 0.95], road: ['slip', 'slow', 'boost', 'prop'], rollers: 3, grip: 0.75 },
  { id: 7, name: 'Syrup Swamp', note: 'Sticky puddles. Take the long way round them.', emoji: '🍯', theme: 'table', laps: 4, bots: [0.84, 0.95], road: ['slow', 'slow', 'slow', 'boost', 'boost'], rollers: 2, grip: 1 },
  { id: 8, name: 'Freezer Run', note: 'Ice. Turn early and slide.', mood: 'snow', emoji: '🧊', theme: 'ice', laps: 4, bots: [0.84, 0.95], road: ['slip', 'boost', 'prop'], rollers: 2, grip: 0.42 },
  { id: 9, name: 'Grand House Prix', note: 'Five laps against the fastest cars.', mood: 'dusk', emoji: '🏆', theme: 'counter', laps: 5, bots: [0.85, 0.96], road: ['slip', 'slow', 'boost', 'boost', 'prop'], rollers: 5, grip: 0.95 },
];

/** Laps in the race being driven. */
export let LAPS = TRACKS[0].laps;

const POINTS: [number, number][][] = [
  [
    [400, 400],
    [1300, 300],
    [2100, 420],
    [2300, 900],
    [2000, 1250],
    [1500, 1100],
    [1150, 1350],
    [1300, 1700],
    [800, 1850],
    [350, 1600],
    [250, 1000],
  ],
  [
    [300, 320],
    [900, 260],
    [1250, 620],
    [1650, 320],
    [2250, 360],
    [2350, 920],
    [1850, 1020],
    [1950, 1520],
    [1350, 1680],
    [1050, 1220],
    [620, 1520],
    [250, 1220],
    [380, 760],
  ],
  [
    [400, 300],
    [2500, 300],
    [2800, 550],
    [2500, 800],
    [1000, 800],
    [750, 1050],
    [1000, 1300],
    [2500, 1300],
    [2800, 1550],
    [2500, 1800],
    [400, 1800],
    [150, 1050],
  ],
  // bathroom: round the tub and back past the sink
  [[400, 500], [1000, 300], [1700, 450], [2100, 300], [2600, 600], [2450, 1100], [1900, 1000], [1500, 1350], [2000, 1750], [1400, 2050], [800, 1800], [900, 1250], [350, 1050]],
  // bedroom: a big figure without a crossing
  [[350, 350], [1100, 450], [1800, 280], [2600, 400], [2750, 1000], [2300, 1350], [2650, 1800], [2100, 2100], [1500, 1750], [1650, 1150], [1050, 1000], [900, 1650], [400, 1850], [200, 1100]],
  // midnight: quick zigzags
  [[300, 350], [900, 500], [1400, 250], [1900, 520], [2450, 300], [2700, 900], [2250, 1200], [2650, 1650], [2000, 1850], [1550, 1450], [1050, 1800], [450, 1650], [650, 1100], [230, 850]],
  // picnic: wide sweeping bends
  [[500, 300], [1500, 250], [2300, 550], [2900, 350], [3200, 1000], [2700, 1500], [2000, 1250], [1500, 1700], [2100, 2150], [1300, 2400], [500, 2100], [750, 1450], [250, 900]],
  // syrup: long lanes side by side
  [[350, 300], [1500, 330], [2600, 300], [2850, 700], [2500, 1000], [1500, 900], [1150, 1250], [1500, 1550], [2500, 1500], [2850, 1850], [2500, 2150], [900, 2100], [400, 1700], [700, 1150], [250, 750]],
  // freezer: gentle, so you can hold the slide
  [[500, 400], [1500, 250], [2500, 450], [2900, 1100], [2400, 1750], [1700, 1500], [1100, 1900], [400, 1650], [200, 1000]],
  // the grand prix: everything
  [[400, 350], [1300, 250], [1700, 650], [2300, 300], [3200, 350], [3450, 950], [2900, 1200], [3300, 1700], [2800, 2250], [2200, 1900], [2350, 1350], [1700, 1200], [1450, 1750], [1700, 2300], [900, 2400], [300, 2050], [700, 1500], [250, 1000]],
];

const PROPS: Record<Theme, PropKind[]> = {
  floor: ['block', 'block', 'ball', 'bowl', 'apple', 'orange'],
  table: ['plate', 'mug', 'apple', 'donut', 'cookie', 'salt', 'orange'],
  counter: ['egg', 'lemon', 'tomato', 'can', 'mug', 'salt'],
  bath: ['ball', 'mug', 'can', 'ball', 'bowl'],
  rug: ['block', 'block', 'ball', 'block', 'cookie'],
  grass: ['apple', 'orange', 'plate', 'lemon', 'tomato', 'cookie'],
  ice: ['can', 'egg', 'lemon', 'orange', 'bowl'],
};
const PROP_R: Record<PropKind, [number, number]> = {
  block: [28, 36],
  ball: [30, 38],
  bowl: [55, 65],
  apple: [26, 32],
  orange: [28, 34],
  mug: [34, 40],
  plate: [75, 90],
  donut: [32, 38],
  cookie: [26, 32],
  salt: [18, 22],
  egg: [22, 26],
  lemon: [24, 28],
  tomato: [26, 32],
  can: [28, 32],
};
const TOY_COLORS = ['#e94b3c', '#2f80ed', '#f2c94c', '#27ae60', '#9b51e0', '#f2994a'];

/** A small seeded random number generator (mulberry32). */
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

export class Track {
  readonly info: TrackInfo;
  readonly xs: number[] = [];
  readonly ys: number[] = [];
  /** Road direction at each point. */
  readonly as: number[] = [];
  readonly n: number;
  readonly length: number;
  readonly hazards: Hazard[] = [];
  readonly props: Prop[] = [];
  /** Things rolling across the road: the prop that moves, where it crosses, and its beat. */
  readonly rollers: { p: Prop; i: number; beat: number }[] = [];
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;

  constructor(id: number) {
    id = Math.floor(Number(id) || 0);
    this.info = TRACKS[((id % TRACKS.length) + TRACKS.length) % TRACKS.length];
    LAPS = this.info.laps;
    const pts = POINTS[this.info.id];
    // a fine Catmull-Rom curve through the waypoints...
    const fine: [number, number][] = [];
    const m = pts.length;
    for (let i = 0; i < m; i++) {
      const p0 = pts[(i - 1 + m) % m],
        p1 = pts[i],
        p2 = pts[(i + 1) % m],
        p3 = pts[(i + 2) % m];
      for (let k = 0; k < 60; k++) {
        const t = k / 60,
          t2 = t * t,
          t3 = t2 * t;
        const f = (a: number, b: number, c: number, d: number) =>
          0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        fine.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      }
    }
    // ...then evenly spaced points along it
    let total = 0;
    const seg: number[] = [];
    for (let i = 0; i < fine.length; i++) {
      const [ax, ay] = fine[i],
        [bx, by] = fine[(i + 1) % fine.length];
      seg.push(Math.hypot(bx - ax, by - ay));
      total += seg[i];
    }
    this.n = Math.round(total / SPACING);
    this.length = total;
    const step = total / this.n;
    let j = 0,
      into = 0;
    for (let i = 0; i < this.n; i++) {
      const want = i * step;
      while (into + seg[j] < want && j < fine.length - 1) {
        into += seg[j];
        j++;
      }
      const t = seg[j] ? (want - into) / seg[j] : 0;
      const [ax, ay] = fine[j],
        [bx, by] = fine[(j + 1) % fine.length];
      this.xs.push(ax + (bx - ax) * t);
      this.ys.push(ay + (by - ay) * t);
    }
    // start the lap halfway along the first straight, not on a bend
    const [mx, my] = fine[30];
    let shift = 0,
      sd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const d = (this.xs[i] - mx) ** 2 + (this.ys[i] - my) ** 2;
      if (d < sd) {
        sd = d;
        shift = i;
      }
    }
    this.xs.push(...this.xs.splice(0, shift));
    this.ys.push(...this.ys.splice(0, shift));
    for (let i = 0; i < this.n; i++) {
      const a = (i + 1) % this.n,
        b = (i - 1 + this.n) % this.n;
      this.as.push(Math.atan2(this.ys[a] - this.ys[b], this.xs[a] - this.xs[b]));
    }
    this.minX = Math.min(...this.xs) - 420;
    this.minY = Math.min(...this.ys) - 420;
    this.maxX = Math.max(...this.xs) + 420;
    this.maxY = Math.max(...this.ys) + 420;

    const r = rng(1000 + this.info.id * 7919);
    // puddles, zoom pads and a few things on the road, never right after the start line
    const kinds = this.info.road;
    let s = 520;
    while (s < total - 360) {
      const i = Math.floor(s / step);
      const kind = kinds[Math.floor(r() * kinds.length)];
      const off = (r() * 0.56 - 0.28) * ROAD;
      const [x, y] = this.at(i, off);
      if (kind === 'prop') {
        const pk = PROPS[this.info.theme].filter(p => PROP_R[p][1] <= 40);
        const k = pk[Math.floor(r() * pk.length)];
        this.props.push({ x, y, r: 26 + r() * 6, kind: k, color: TOY_COLORS[Math.floor(r() * TOY_COLORS.length)], spin: r() * 6.28 });
      } else {
        this.hazards.push({ x, y, r: kind === 'boost' ? 40 : 46 + r() * 16, kind, a: this.as[i] });
      }
      s += 420 + r() * 260;
    }
    // kitchen things beside the road
    s = 100;
    while (s < total) {
      const i = Math.floor(s / step) % this.n;
      const list = PROPS[this.info.theme];
      const kind = list[Math.floor(r() * list.length)];
      const [lo, hi] = PROP_R[kind];
      const pr = lo + r() * (hi - lo);
      const side = r() < 0.5 ? -1 : 1;
      const off = side * (ROAD / 2 + pr + 30 + r() * 140);
      const [x, y] = this.at(i, off);
      if (this.distToRoad(x, y) > ROAD / 2 + pr + 20)
        this.props.push({ x, y, r: pr, kind, color: TOY_COLORS[Math.floor(r() * TOY_COLORS.length)], spin: r() * 6.28 });
      s += 160 + r() * 200;
    }
    // big things that roll across, spread round the lap
    for (let k = 0; k < this.info.rollers; k++) {
      const list = PROPS[this.info.theme].filter(p => ['ball', 'orange', 'lemon', 'tomato', 'apple', 'can'].includes(p));
      const p: Prop = { x: 0, y: 0, r: 36, kind: list[k % list.length], color: TOY_COLORS[k % TOY_COLORS.length], spin: 0 };
      this.props.push(p);
      this.rollers.push({ p, i: Math.floor((this.n * (k + 0.7)) / (this.info.rollers + 0.4)), beat: r() * 6.28 });
    }
    this.roll(0);
  }

  /** Moves the rolling things to where they are at race time t. The same on every device. */
  roll(t: number) {
    for (const o of this.rollers) {
      const off = Math.sin(t * 0.8 + o.beat) * ROAD * 0.85;
      [o.p.x, o.p.y] = this.at(o.i, off);
      o.p.spin = off / o.p.r;
    }
  }

  /** The point `off` units to the right of road point i. */
  at(i: number, off = 0): [number, number] {
    const k = ((i % this.n) + this.n) % this.n;
    const a = this.as[k];
    return [this.xs[k] - Math.sin(a) * off, this.ys[k] + Math.cos(a) * off];
  }

  /** Nearest road point to (x, y), looking only near `hint` so you can't skip across the infield. */
  nearest(x: number, y: number, hint: number, win = 32): { i: number; d: number } {
    let best = hint,
      bd = Infinity;
    for (let k = -win; k <= win; k++) {
      const i = (((hint + k) % this.n) + this.n) % this.n;
      const d = (this.xs[i] - x) ** 2 + (this.ys[i] - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return { i: best, d: Math.sqrt(bd) };
  }

  /** Distance from (x, y) to the closest part of the road's middle line, anywhere. */
  distToRoad(x: number, y: number) {
    let bd = Infinity;
    for (let i = 0; i < this.n; i += 2) bd = Math.min(bd, (this.xs[i] - x) ** 2 + (this.ys[i] - y) ** 2);
    return Math.sqrt(bd);
  }
}
