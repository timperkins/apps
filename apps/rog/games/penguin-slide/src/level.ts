// The hill: the same seed builds the same hill on every device, so everyone races the same slide.
// x goes right (down the course), y goes up. 10 world units = 1 metre.

import type { Stage } from '../../../shared/levels';

export interface HillLevel extends Stage {
  /** Where the igloo is: the finish line. */
  finish: number;
  /** How hard it is at the start, 0 to 1: wider water and more things to bump into. */
  hard: number;
  /** An avalanche rolls down behind you: its speed, in world units a second. */
  avalanche?: number;
  /** How often a sleeping seal or a rolling snowball is in the way (0 to 1). */
  seals?: number;
  balls?: number;
}

export const LEVELS: HillLevel[] = [
  { name: 'Snowy hill', note: 'Slide to the igloo and grab fish.', finish: 20000, hard: 0 },
  { name: 'Seal beach', note: 'Seals nap on the slope. Hop over them.', mood: 'dawn', finish: 22000, hard: 0.15, seals: 0.5 },
  { name: 'Snowball alley', note: 'Giant snowballs roll at you. Jump!', mood: 'snow', finish: 24000, hard: 0.2, balls: 0.5 },
  { name: 'Avalanche!', note: 'The mountain is falling. Stay ahead of the snow!', mood: 'snow', finish: 24000, hard: 0.2, avalanche: 330 },
  { name: 'Cracked ice', note: 'Wider holes full of freezing water.', mood: 'dusk', finish: 26000, hard: 0.6, seals: 0.2 },
  { name: 'Under the stars', note: 'A long slide in the moonlight.', mood: 'night', finish: 28000, hard: 0.45, seals: 0.3, balls: 0.25 },
  { name: 'Blizzard', note: 'You can hardly see. Watch out for everything.', mood: 'blizzard', finish: 29000, hard: 0.6, balls: 0.4, seals: 0.25 },
  { name: 'Night avalanche', note: 'It is faster this time.', mood: 'night', finish: 30000, hard: 0.5, avalanche: 360, seals: 0.15 },
  { name: 'Foggy glacier', note: 'Holes, seals and snowballs in thick fog.', mood: 'fog', finish: 32000, hard: 0.8, seals: 0.35, balls: 0.35 },
  { name: 'The big one', note: 'The longest hill and the biggest avalanche.', mood: 'storm', finish: 36000, hard: 0.7, avalanche: 385, seals: 0.2, balls: 0.2 },
];

/** The level being played. */
export let LEVEL = LEVELS[0];
export let FINISH = LEVEL.finish;

/** Switches to a level (a number from another device is made safe first) and says which one it is. */
export function setLevel(i: number): number {
  const n = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
  LEVEL = LEVELS[n];
  FINISH = LEVEL.finish;
  return n;
}

/** Spacing of the hill's height samples. */
export const SEG = 16;

export interface Hole {
  /** Icy water from a to b. Slide into it and you splash. */
  a: number;
  b: number;
}

export interface Rock {
  x: number;
  /** 0 rock, 1 snowman, 2 sleeping seal, 3 snowball rolling up the hill at you. */
  kind: number;
}

export interface Fish {
  x: number;
  y: number;
  gold: boolean;
  taken: boolean;
}

export interface Level {
  /** Height of the snow at x = i * SEG. */
  h: Float32Array;
  holes: Hole[];
  rocks: Rock[];
  fish: Fish[];
  trees: { x: number; s: number }[];
}

/** How tall each kind of rock is (jump at least this high). */
export const TALL = [22, 34, 20, 40];
/** How fast a snowball rolls, and how close you are when it starts. */
const ROLL = 0.35;
const ROLL_FROM = 700;
/** Where a rock is when your penguin is at px. Snowballs roll to meet you. */
export const rockX = (o: Rock, px: number) => (o.kind === 3 ? o.x + Math.max(0, Math.min(ROLL_FROM, o.x - px)) * ROLL : o.x);

export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Snow height at x (straight lines between samples). */
export function heightAt(lv: Level, x: number): number {
  const f = Math.max(0, x / SEG);
  const i = Math.min(lv.h.length - 2, Math.floor(f));
  const k = Math.min(1, f - i);
  return lv.h[i] * (1 - k) + lv.h[i + 1] * k;
}

/** Slope (rise over run) at x. */
export function slopeAt(lv: Level, x: number): number {
  const i = Math.max(0, Math.min(lv.h.length - 2, Math.floor(x / SEG)));
  return (lv.h[i + 1] - lv.h[i]) / SEG;
}

export const inHole = (lv: Level, x: number) => lv.holes.find(o => x > o.a && x < o.b) ?? null;

/**
 * Builds the hill from a seed. It's made of stretches: steep runs, rolling bumps, ramps that throw
 * you into the air, and flat bits with an icy hole to jump. Every hole comes after a downhill run
 * and is narrow enough to clear with a jump at walking speed, so every hill can be finished.
 */
export function buildLevel(seed: number): Level {
  const r = rng(seed);
  const n = Math.ceil((FINISH + 2000) / SEG) + 2;
  const slope = new Float32Array(n);
  const holes: Hole[] = [];
  const rocks: Rock[] = [];
  const fish: Fish[] = [];
  /** Sample index -> a ramp lip (the hill drops away here instead of being smoothed). */
  const lips = new Set<number>();

  const fill = (i0: number, i1: number, f: (k: number, i: number) => number) => {
    for (let i = i0; i < Math.min(n, i1); i++) slope[i] = f((i - i0) / Math.max(1, i1 - i0), i);
  };

  // the start: a flat ledge, then a steep drop to get going
  let i = 0;
  fill(0, 20, () => 0);
  i = 20;
  fill(i, i + 40, k => -0.15 - 0.5 * Math.sin(k * Math.PI));
  i += 40;

  const finishI = Math.floor(FINISH / SEG);
  let last = '';
  while (i < finishI - 40) {
    const d = LEVEL.hard + (i / finishI) * (1 - LEVEL.hard);
    const kinds = ['steep', 'bumps', 'ramp', 'hole', 'rocks', LEVEL.seals || LEVEL.balls ? 'rocks' : 'bumps'].filter(k => k !== last);
    const kind = kinds[Math.floor(r() * kinds.length)];
    last = kind;
    if (kind === 'steep') {
      const len = 30 + Math.floor(r() * 30),
        d = 0.4 + r() * 0.3;
      fill(i, i + len, k => -d * Math.sin(k * Math.PI) - 0.08);
      i += len;
    } else if (kind === 'bumps') {
      const len = 50 + Math.floor(r() * 40),
        waves = 2 + Math.floor(r() * 3),
        amp = 0.25 + r() * 0.25;
      fill(i, i + len, k => -0.14 + amp * Math.sin(k * Math.PI * 2 * waves));
      i += len;
    } else if (kind === 'ramp') {
      // downhill run-in, a short kicker up, then the snow drops away
      fill(i, i + 24, k => -0.45 * Math.sin(k * Math.PI) - 0.1);
      i += 24;
      fill(i, i + 7, k => 0.1 + k * 0.45);
      i += 7;
      for (let d = 0; d < 3; d++) lips.add(i + d);
      fill(i, i + 3, () => -1.6);
      i += 3;
      fill(i, i + 30, k => -0.35 - 0.2 * (1 - k));
      i += 30;
    } else if (kind === 'hole') {
      fill(i, i + 26, k => -0.5 * Math.sin(k * Math.PI) - 0.12);
      i += 26;
      fill(i, i + 22, () => -0.03);
      const a = (i + 6) * SEG,
        w = 70 + r() * 50 + d * 16;
      holes.push({ a, b: a + w });
      // a fish over the hole for a brave jump
      fish.push({ x: a + w / 2, y: 0, gold: r() < 0.25, taken: false });
      i += 22;
    } else {
      const len = 40 + Math.floor(r() * 20);
      fill(i, i + len, k => -0.2 - 0.12 * Math.sin(k * Math.PI));
      const count = 1 + Math.floor(r() * (1.6 + d));
      for (let c = 0; c < count; c++) rocks.push({ x: (i + 10 + ((len - 20) * (c + 0.5)) / count) * SEG, kind: r() < (LEVEL.seals ?? 0) ? 2 : r() < (LEVEL.balls ?? 0) ? 3 : r() < 0.4 ? 1 : 0 });
      i += len;
    }
  }
  // the run-out to the igloo, then flat snow past it
  fill(i, finishI, k => -0.3 * (1 - k));
  fill(finishI, n, () => 0);

  // smooth the corners (but keep ramp lips sharp so they throw you)
  const sm = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    if (lips.has(j)) {
      sm[j] = slope[j];
      continue;
    }
    let s = 0,
      c = 0;
    for (let d = -3; d <= 3; d++) {
      const q = j + d;
      if (q < 0 || q >= n || lips.has(q)) continue;
      s += slope[q];
      c++;
    }
    sm[j] = s / c;
  }
  const h = new Float32Array(n);
  for (let j = 1; j < n; j++) h[j] = h[j - 1] + sm[j - 1] * SEG;

  const lv: Level = { h, holes, rocks, fish, trees: [] };

  // fish: little trails along the snow, some up high (jump for them)
  for (let x = 600; x < FINISH - 300; x += 260 + r() * 340) {
    if (inHole(lv, x) || inHole(lv, x + 120)) continue;
    const high = r() < 0.35;
    const count = 3 + Math.floor(r() * 3);
    for (let c = 0; c < count; c++) {
      const fx = x + c * 34;
      if (rocks.some(o => Math.abs(o.x - fx) < 50)) continue;
      fish.push({ x: fx, y: heightAt(lv, fx) + (high ? 95 + Math.sin((c / (count - 1)) * Math.PI) * 30 : 26), gold: false, taken: false });
    }
    if (r() < 0.12) {
      const gx = x + count * 34 + 60;
      if (!inHole(lv, gx)) fish.push({ x: gx, y: heightAt(lv, gx) + 70, gold: true, taken: false });
    }
  }
  for (const f of fish) if (f.y === 0) f.y = heightAt(lv, f.x) + 70;

  for (let x = -300; x < FINISH + 1200; x += 60 + r() * 220) if (!inHole(lv, x)) lv.trees.push({ x, s: 0.7 + r() * 0.7 });
  return lv;
}
