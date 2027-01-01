// The skate park: the same seed builds the same park on every device, so everyone skates the same run.
// World units: x to the right, y up, the flat ground at y = 0.

import type { Stage } from '../../../shared/levels';

export type PieceKind = 'kicker' | 'gap' | 'rail' | 'box' | 'ledge' | 'mega' | 'crates';

/** One session to skate. */
export interface Session extends Stage {
  secs: number;
  /** Points that open the next session. */
  goal: number;
  /** Which pieces the park is made of, picked at random. */
  mix: PieceKind[];
  /** Pull of the ground, width of the pits (1 is normal), and room between pieces. */
  gravity: number;
  pit: number;
  room: number;
}

const ALL: PieceKind[] = ['kicker', 'gap', 'rail', 'box', 'ledge', 'mega', 'kicker', 'rail', 'gap'];
export const SESSIONS: Session[] = [
  { name: 'Sunny park', note: 'Score 5,000 points in a minute.', secs: 60, goal: 5000, mix: ALL, gravity: 1, pit: 1, room: 1 },
  { name: 'Rail yard', note: 'Rails everywhere. Grind them all.', mood: 'dawn', secs: 60, goal: 9000, mix: ['rail', 'rail', 'ledge', 'rail', 'kicker', 'box'], gravity: 1, pit: 1, room: 0.85 },
  { name: 'Crate alley', note: 'Jump over the crates, or bail.', secs: 65, goal: 10000, mix: ['crates', 'kicker', 'crates', 'rail', 'box', 'gap'], gravity: 1, pit: 1, room: 1 },
  { name: 'Big air', note: 'Mega ramps. Fit in lots of tricks.', mood: 'dusk', secs: 70, goal: 14000, mix: ['mega', 'kicker', 'mega', 'box'], gravity: 0.9, pit: 1, room: 1 },
  { name: 'Rainy rooftops', note: 'Wide gaps. Do not fall in!', mood: 'rain', secs: 70, goal: 14000, mix: ['gap', 'gap', 'ledge', 'rail', 'gap', 'crates'], gravity: 1, pit: 1.2, room: 0.95 },
  { name: 'Night lights', note: 'Skate in the dark.', mood: 'night', secs: 75, goal: 18000, mix: [...ALL, 'crates'], gravity: 1, pit: 1.05, room: 0.9 },
  { name: 'Moon park', note: 'Hardly any weight. Huge jumps.', mood: 'night', secs: 80, goal: 35000, mix: ['mega', 'gap', 'kicker', 'box', 'rail'], gravity: 0.5, pit: 1.6, room: 1.35 },
  { name: 'Snow day', note: 'Everything comes at you faster.', mood: 'snow', secs: 80, goal: 22000, mix: [...ALL, 'crates', 'crates'], gravity: 1, pit: 1.1, room: 0.75 },
  { name: 'Lava park', note: 'Pits, crates and rails, all packed in.', mood: 'embers', secs: 90, goal: 26000, mix: ['gap', 'crates', 'rail', 'mega', 'gap', 'ledge'], gravity: 1, pit: 1.2, room: 0.75 },
  { name: 'World champs', note: 'Two minutes for the gold cup.', mood: 'storm', secs: 120, goal: 40000, mix: [...ALL, 'crates', 'mega'], gravity: 0.95, pit: 1.15, room: 0.75 },
];

/** The session being skated, and how long it lasts. */
export let SESSION = SESSIONS[0];
export let DURATION = SESSION.secs;
/** Switches to a session (a number from another device is made safe first) and says which one it is. */
export function setSession(i: number): number {
  const n = Math.max(0, Math.min(SESSIONS.length - 1, Math.floor(Number(i) || 0)));
  SESSION = SESSIONS[n];
  DURATION = SESSION.secs;
  return n;
}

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
  /** Stacks of crates on the ground: jump them. */
  crates: { x: number; w: number; h: number }[];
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
  const crates: Park['crates'] = [];
  let x = -600;
  const flat = (len: number, y = 0) => {
    len *= segs.length ? SESSION.room : 1;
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
    const kinds = SESSION.mix;
    let kind = kinds[Math.floor(pick * kinds.length)];
    if (kind === last) kind = kinds[(Math.floor(pick * kinds.length) + 3) % kinds.length];
    last = kind;
    pick = r();
    switch (kind) {
      case 'crates': {
        flat(240);
        const n = pick < 0.5 ? 1 : 2;
        const h = 34 + r() * 16;
        crates.push({ x, w: n * h, h });
        star(x + (n * h) / 2, h + 120);
        flat((n * h + 330 + r() * 160) / SESSION.room);
        break;
      }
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
        const w = (130 + pick * 90) * SESSION.pit;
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
        flat(len / SESSION.room + 340 + r() * 120);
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
  return { segs, rails, stars, pits, crates, end: x };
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
