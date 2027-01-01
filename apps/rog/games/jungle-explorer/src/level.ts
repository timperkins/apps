// The jungle: the same seed builds the same jungle on every device, so everyone races the same course.
// World units: x goes right from the start, y goes up from the ground at 0. 10 units = 1 metre.

import type { Stage } from '../../../shared/levels';

export interface JungleLevel extends Stage {
  /** Where the temple's door is. Reach it to finish. */
  end: number;
  /** Seconds you get. */
  time: number;
  /** How hard it is at the start, 0 to 1. */
  hard: number;
  /** How often a stretch of ground has a snake, or a stone head that spits darts (0 to 1). */
  snakes?: number;
  darts?: number;
}

export const LEVELS: JungleLevel[] = [
  { name: 'Into the jungle', note: 'Swing on vines to the lost temple.', end: 11000, time: 300, hard: 0 },
  { name: 'Snake path', note: 'Snakes guard the ground. Jump over them.', mood: 'dawn', end: 12000, time: 300, hard: 0.1, snakes: 0.6 },
  { name: 'Monsoon', note: 'Longer rivers in the pouring rain.', mood: 'rain', end: 13000, time: 300, hard: 0.45 },
  { name: 'Stone heads', note: 'Old stone heads spit darts. Time your jump.', mood: 'dusk', end: 13500, time: 290, hard: 0.25, darts: 0.55 },
  { name: 'Misty swamp', note: 'Snakes in the fog.', mood: 'toxic', end: 14500, time: 290, hard: 0.5, snakes: 0.6 },
  { name: 'Night jungle', note: 'Find the temple by moonlight.', mood: 'night', end: 15000, time: 280, hard: 0.5, snakes: 0.3, darts: 0.3 },
  { name: 'Thunder valley', note: 'Hurry! The storm is getting closer.', mood: 'storm', end: 16000, time: 240, hard: 0.6, darts: 0.4, snakes: 0.2 },
  { name: 'Burning jungle', note: 'Outrun the fire to the last temple.', mood: 'embers', end: 18000, time: 240, hard: 0.75, snakes: 0.35, darts: 0.4 },
];

/** The level being played. */
export let LEVEL = LEVELS[0];
export let END = LEVEL.end;

/** Switches to a level (a number from another device is made safe first) and says which one it is. */
export function setLevel(i: number): number {
  const n = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
  LEVEL = LEVELS[n];
  END = LEVEL.end;
  return n;
}

/** Where vines hang from. */
export const CANOPY = 520;
/** Below this you're in the river. */
export const WATER = -26;

export type PlatKind = 'ground' | 'branch' | 'rock';

export interface Plat {
  kind: PlatKind;
  x0: number;
  x1: number;
  /** Top surface. */
  y: number;
}

export interface Vine {
  /** Where it hangs from (on the canopy). */
  ax: number;
  ay: number;
  len: number;
  /** For its idle sway. */
  ph: number;
}

export interface Treasure {
  kind: 'gem' | 'idol';
  x: number;
  y: number;
  taken: boolean;
}

export interface Croc {
  x: number;
  ph: number;
}

/** A snake slithering back and forth on the ground between x0 and x1. */
export interface Snake {
  x0: number;
  x1: number;
  ph: number;
}

/** A stone head at x that spits a dart to the left every DART_EVERY seconds. */
export interface Head {
  x: number;
  ph: number;
}

export const DART_EVERY = 2.6;
export const DART_SPEED = 300;
export const DART_Y = 24;
export const snakeX = (s: Snake, t: number) => s.x0 + ((Math.sin(Math.max(0, t) * 0.9 + s.ph) + 1) / 2) * (s.x1 - s.x0);
/** How far a head's dart has flown at race time t. */
export const dartGone = (h: Head, t: number) => ((Math.max(0, t) + h.ph) % DART_EVERY) * DART_SPEED;

export interface Level {
  snakes: Snake[];
  heads: Head[];
  plats: Plat[];
  vines: Vine[];
  treasures: Treasure[];
  crocs: Croc[];
  /** Left edges of ground you can respawn on, in order. */
  checkpoints: number[];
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

/** Idle sway of a free vine at race time t, in radians. The same on every device. */
export function sway(v: Vine, t: number) {
  return Math.sin(t * 1.3 + v.ph) * 0.07;
}

/** Points worth: gems 1, golden idols 5. */
export const worth = (k: Treasure['kind']) => (k === 'idol' ? 5 : 1);

export function buildLevel(seed: number): Level {
  const r = rng(seed);
  const plats: Plat[] = [];
  const vines: Vine[] = [];
  const treasures: Treasure[] = [];
  const crocs: Croc[] = [];
  const snakes: Snake[] = [];
  const heads: Head[] = [];
  const checkpoints: number[] = [];
  const gem = (x: number, y: number) => treasures.push({ kind: 'gem', x, y, taken: false });
  const ground = (x0: number, x1: number) => {
    plats.push({ kind: 'ground', x0, x1, y: 0 });
    checkpoints.push(Math.max(x0, 0));
  };
  const vine = (ax: number, bottom: number) => {
    const ay = CANOPY - r() * 20;
    vines.push({ ax, ay, len: ay - bottom, ph: r() * Math.PI * 2 });
    // a little arc of gems on the forward swing
    if (r() < 0.6) for (const a of [0.35, 0.55, 0.75]) gem(ax + Math.sin(a) * (ay - bottom - 6), ay - Math.cos(a) * (ay - bottom - 6) + 12);
  };
  const water = (x0: number, x1: number) => {
    if (x1 - x0 > 200 && r() < 0.7) crocs.push({ x: x0 + 60 + r() * (x1 - x0 - 120), ph: r() * 6 });
  };

  let x = 560;
  ground(-600, x);
  for (let i = 0; i < 4; i++) gem(240 + i * 50, 30);
  let idols = 0;
  let sinceIdol = 0;

  while (x < END - 700) {
    const d = LEVEL.hard + Math.min(1, x / END) * (1 - LEVEL.hard);
    const roll = r();
    sinceIdol++;
    let gap: number;
    if (roll < 0.14) {
      // a hop over the river, sometimes with a rock in the middle
      gap = 100 + r() * 30;
      if (r() < 0.5 && d > 0.3) {
        gap = 250 + r() * 30;
        plats.push({ kind: 'rock', x0: x + gap / 2 - 38, x1: x + gap / 2 + 38, y: 10 });
        gem(x + gap / 2, 50);
      }
      water(x, x + gap);
    } else if (roll < 0.52) {
      // one vine
      gap = 260 + r() * 120 + d * 60;
      vine(x + 80 + r() * 25, 40 + r() * 30);
      water(x, x + gap);
    } else if (roll < 0.82) {
      // two vines
      gap = 540 + r() * 100 + d * 60;
      const v1 = x + 85 + r() * 20;
      vine(v1, 45 + r() * 25);
      vine(v1 + 225 + r() * 30 + d * 20, 50 + r() * 50);
      water(x, x + gap);
    } else {
      // three vines in a row, over a long river
      gap = 800 + r() * 80;
      let vx = x + 85;
      for (let k = 0; k < 3; k++) {
        vine(vx, 45 + r() * 40);
        vx += 230 + r() * 25;
      }
      water(x, x + gap);
    }
    x += gap;

    // the next bit of ground
    const danger = r();
    const { snakes: hiss = 0, darts = 0 } = LEVEL;
    // room to land before a snake or a stone head
    const w = 240 + r() * 220 - d * 60 + (danger < hiss + darts ? 190 : 0);
    ground(x, x + w);
    if (danger < hiss) snakes.push({ x0: x + 190, x1: x + w - 70, ph: r() * 6 });
    else if (danger < hiss + darts) heads.push({ x: x + w - 50, ph: r() * DART_EVERY });
    const g = r();
    if (g < 0.35) for (let k = 0; k < 3; k++) gem(x + 60 + k * 45, 30);
    else if (g < 0.6 || (sinceIdol > 3 && idols < 3)) {
      // branches up to a treetop treasure
      const b1 = x + 40 + r() * 40;
      plats.push({ kind: 'branch', x0: b1, x1: b1 + 90, y: 110 });
      plats.push({ kind: 'branch', x0: b1 + 80, x1: b1 + 170, y: 220 });
      if (sinceIdol > 3 && idols < 3) {
        plats.push({ kind: 'branch', x0: b1 + 10, x1: b1 + 100, y: 330 });
        treasures.push({ kind: 'idol', x: b1 + 55, y: 360, taken: false });
        idols++;
        sinceIdol = 0;
      } else gem(b1 + 125, 250);
    }
    x += w;
  }
  // last river, then the temple
  const gap = 320;
  vine(x + 90, 50);
  water(x, x + gap);
  x += gap;
  ground(x, END + 900);
  return { snakes, heads, plats, vines, treasures, crocs, checkpoints };
}
