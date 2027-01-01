// The reef: built from a seed so every device in a game swims in the same one.

import type { Stage } from '../../../shared/levels';

export const W = 1800;
export const H = 1300;
/** The boat: swim here to bank your bag. Sharks never come in. */
export const BOAT = { x: W / 2, y: 70, r: 95 };

/** One reef to clean out. */
export interface Dive extends Stage {
  secs: number;
  /** Gold the whole team must bank to open the next reef. */
  goal: number;
  /** Sharks at the start, and one more every so many seconds. */
  sharks: number;
  every: number;
  /** How fast they swim (1 is normal). */
  pace: number;
  /** Stinging jellyfish drifting around. */
  jellies: number;
  /** The first shark is Old Bruce, twice the size. */
  bruce?: boolean;
  /** How far you can see in the dark, or 0 for clear water. */
  light?: number;
}

export const DIVES: Dive[] = [
  { name: 'Sunny reef', note: 'Bank 30 gold before time is up.', secs: 120, goal: 30, sharks: 1, every: 40, pace: 1, jellies: 0 },
  { name: 'Jelly garden', note: 'Do not touch the jellyfish! Bank 40.', mood: 'dawn', secs: 120, goal: 40, sharks: 1, every: 45, pace: 1, jellies: 7 },
  { name: 'Shark alley', note: 'Three sharks from the start. Bank 45.', secs: 130, goal: 45, sharks: 3, every: 60, pace: 0.95, jellies: 0 },
  { name: 'Night dive', note: 'It is dark down here. Bank 45.', mood: 'night', secs: 130, goal: 45, sharks: 2, every: 45, pace: 0.95, jellies: 4, light: 300 },
  { name: 'Old Bruce', note: 'The biggest shark in the sea. Bank 55.', secs: 140, goal: 55, sharks: 1, every: 60, pace: 1, jellies: 4, bruce: true },
  { name: 'Stormy sea', note: 'Fast sharks and lots of jellyfish. Bank 60.', mood: 'storm', secs: 150, goal: 60, sharks: 2, every: 45, pace: 1.12, jellies: 9 },
  { name: 'The black trench', note: 'Old Bruce in the dark. Bank 60.', mood: 'toxic', secs: 160, goal: 60, sharks: 2, every: 50, pace: 1, jellies: 6, bruce: true, light: 270 },
  { name: 'Shark party', note: 'Five sharks, and Bruce came too. Bank 75!', mood: 'dusk', secs: 180, goal: 75, sharks: 5, every: 60, pace: 1.05, jellies: 6, bruce: true },
];

/** The dive being played, and how long it lasts. */
export let DIVE = DIVES[0];
export let ROUND = DIVE.secs;
/** Switches to a dive (a number from another device is made safe first) and says which one it is. */
export function setDive(i: number): number {
  const n = Math.max(0, Math.min(DIVES.length - 1, Math.floor(Number(i) || 0)));
  DIVE = DIVES[n];
  ROUND = DIVE.secs;
  return n;
}

export const JELLY_R = 24;
/** Where the jellyfish have drifted to. The same on every device. */
export function jelliesAt(reef: Reef, t: number): [x: number, y: number][] {
  return reef.jellies.map((j, i) => [j.x + Math.sin(t * 0.35 + i * 2.1) * j.r, j.y + Math.cos(t * 0.27 + i * 1.3) * j.r * 0.7]);
}


export interface Circle {
  x: number;
  y: number;
  r: number;
}
export interface Deco {
  x: number;
  y: number;
  kind: number;
  size: number;
  hue: number;
}

export interface Reef {
  rocks: Circle[];
  kelp: Circle[];
  deco: Deco[];
  /** Where each jellyfish drifts around, and how far. */
  jellies: Circle[];
}

export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const far = (a: Circle, list: Circle[], gap: number) =>
  list.every(b => Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + gap);

export function makeReef(seed: number): Reef {
  const r = rng(seed);
  const rocks: Circle[] = [];
  const kelp: Circle[] = [];
  const keepOut: Circle[] = [{ x: BOAT.x, y: BOAT.y + 40, r: BOAT.r + 90 }];
  for (let tries = 0; rocks.length < 15 && tries < 500; tries++) {
    const c = { x: 80 + r() * (W - 160), y: 220 + r() * (H - 300), r: 38 + r() * 55 };
    // wide gaps so nobody gets boxed in
    if (far(c, rocks, 110) && far(c, keepOut, 0)) rocks.push(c);
  }
  for (let tries = 0; kelp.length < 7 && tries < 500; tries++) {
    const c = { x: 120 + r() * (W - 240), y: 260 + r() * (H - 360), r: 62 + r() * 28 };
    if (far(c, rocks, 30) && far(c, kelp, 120) && far(c, keepOut, 20)) kelp.push(c);
  }
  const deco: Deco[] = [];
  for (let i = 0; i < 90; i++)
    deco.push({ x: r() * W, y: 160 + r() * (H - 160), kind: Math.floor(r() * 4), size: 10 + r() * 18, hue: r() });
  const jellies: Circle[] = [];
  for (let i = 0; i < DIVE.jellies; i++) jellies.push({ x: 200 + r() * (W - 400), y: 380 + r() * (H - 520), r: 60 + r() * 90 });
  return { rocks, kelp, deco, jellies };
}

/** Pushes a swimmer of radius `rad` out of rocks and back inside the reef. */
export function collide(reef: Reef, p: { x: number; y: number }, rad: number) {
  for (const c of reef.rocks) {
    const dx = p.x - c.x,
      dy = p.y - c.y,
      d = Math.hypot(dx, dy),
      min = c.r + rad;
    if (d < min && d > 0.001) {
      p.x = c.x + (dx / d) * min;
      p.y = c.y + (dy / d) * min;
    }
  }
  p.x = Math.max(rad, Math.min(W - rad, p.x));
  p.y = Math.max(rad + 10, Math.min(H - rad, p.y));
}

export const inKelp = (reef: Reef, x: number, y: number) => reef.kelp.some(k => Math.hypot(x - k.x, y - k.y) < k.r - 8);
export const inBoat = (x: number, y: number) => Math.hypot(x - BOAT.x, y - BOAT.y) < BOAT.r;
export const inRock = (reef: Reef, x: number, y: number, pad = 0) =>
  reef.rocks.some(c => Math.hypot(x - c.x, y - c.y) < c.r + pad);

export const TREASURE = [
  { value: 1, r: 11 }, // coin
  { value: 3, r: 12 }, // pearl
  { value: 10, r: 17 }, // chest
] as const;
