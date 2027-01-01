// The sky course: the same seed builds the same sky on every device, so everyone flies the same race.

import type { Stage } from '../../../shared/levels';

/** Width of the sky lane in world units. Height goes up from the meadow at 0. */
export const W = 400;

export interface SkyLevel extends Stage {
  /** Height of the castle's gate. 10 world units = 1 metre. */
  finish: number;
  /** How hard it is at the start, 0 to 1. */
  hard: number;
  /** What the hills at the start are covered in. */
  ground: 'grass' | 'sand' | 'snow' | 'lava';
  /** How hard gusts of wind push you sideways. */
  wind?: number;
  /** How far, and how fast, drifting storms swing (1 is normal). */
  drift?: number;
  /** The Storm King guards the gate: how many fireballs it takes to beat him. */
  boss?: number;
}

export const LEVELS: SkyLevel[] = [
  { name: 'First flight', note: 'Grab gems, dodge storms, reach the castle.', finish: 7200, hard: 0, ground: 'grass' },
  { name: 'Windy hills', note: 'Gusts push you sideways. Steer against them.', mood: 'dawn', finish: 8200, hard: 0.1, ground: 'grass', wind: 150 },
  { name: 'Rain clouds', note: 'More storms, and they drift further.', mood: 'rain', finish: 9000, hard: 0.35, ground: 'grass', drift: 1.4 },
  { name: 'The Storm King', note: 'He guards the gate. Breathe fire at him 6 times!', mood: 'storm', finish: 8600, hard: 0.3, ground: 'grass', boss: 6 },
  { name: 'Desert sky', note: 'A sandstorm blows right across your path.', mood: 'sand', finish: 10000, hard: 0.35, ground: 'sand', wind: 210 },
  { name: 'Frozen peaks', note: 'Fly through a blizzard.', mood: 'blizzard', finish: 10800, hard: 0.5, ground: 'snow', wind: 130, drift: 1.3 },
  { name: 'Moonlight', note: 'In the dark, lightning shows you the way.', mood: 'night', finish: 11500, hard: 0.65, ground: 'grass', drift: 1.5 },
  { name: 'Dragon volcano', note: 'The Storm King is back and he is angrier.', mood: 'embers', finish: 11000, hard: 0.6, ground: 'lava', boss: 10, drift: 1.3 },
  { name: 'Hurricane', note: 'Wild wind and storms everywhere.', mood: 'storm', finish: 13000, hard: 0.75, ground: 'sand', wind: 230, drift: 1.6 },
  { name: 'Top of the world', note: 'The longest flight, and one last battle.', mood: 'night', finish: 14500, hard: 0.8, ground: 'snow', wind: 150, drift: 1.6, boss: 14 },
];

/** The level being played. */
export let LEVEL = LEVELS[0];
/** Height of the castle's gate on this level. */
export let FINISH = LEVEL.finish;

/** Switches to a level (a number from another device is made safe first) and says which one it is. */
export function setLevel(i: number): number {
  const n = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
  LEVEL = LEVELS[n];
  FINISH = LEVEL.finish;
  return n;
}

/** Sideways push from the wind at height y: gusts that swap sides on the way up, with calm air between them. */
export const windAt = (y: number) => (y > 700 && y < FINISH - 700 ? (LEVEL.wind ?? 0) * Math.sin(y / 420) : 0);

/** How far under the Storm King you hover while you fight. */
export const BOSS_GAP = 215;

export interface Gem {
  x: number;
  y: number;
  /** A big purple gem is worth 5. */
  big: boolean;
  taken: boolean;
}

export interface Storm {
  /** Centre x when still (drifting clouds swing around it). */
  bx: number;
  x: number;
  y: number;
  r: number;
  amp: number;
  spd: number;
  ph: number;
  /** Throws lightning straight down every few seconds. */
  zap: boolean;
  /** Where in the lightning cycle this cloud starts (seconds). */
  zph: number;
  /** Popped by your fire (only on your device). */
  popped: boolean;
  /** The Storm King: fireballs left before he's beaten. */
  hp?: number;
}

export interface Ring {
  x: number;
  y: number;
  taken: boolean;
}

export interface Level {
  gems: Gem[];
  storms: Storm[];
  rings: Ring[];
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

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Lightning: every ZAP_EVERY seconds a zap cloud glows for ZAP_WARN, then strikes for ZAP_HIT. */
export const ZAP_EVERY = 3.2;
export const ZAP_WARN = 1.0;
export const ZAP_HIT = 0.5;
/** How far down a bolt reaches below its cloud. */
export const BOLT_LEN = 240;

/** 0 quiet, 1 glowing (warning), 2 striking. A function of race time, so it's the same on every device. */
export function zapPhase(s: Storm, t: number): 0 | 1 | 2 {
  if (!s.zap || t < 0) return 0;
  const c = (((t + s.zph) % ZAP_EVERY) + ZAP_EVERY) % ZAP_EVERY;
  if (c < ZAP_EVERY - ZAP_WARN - ZAP_HIT) return 0;
  if (c < ZAP_EVERY - ZAP_HIT) return 1;
  return 2;
}

export function stormX(s: Storm, t: number) {
  return s.amp ? s.bx + s.amp * Math.sin(Math.max(0, t) * s.spd + s.ph) : s.bx;
}

export function buildLevel(seed: number): Level {
  const r = rng(seed);
  const gems: Gem[] = [];
  const storms: Storm[] = [];
  const rings: Ring[] = [];
  let y = 420;
  let lastStorm = 0;
  while (y < FINISH - 260) {
    const d = LEVEL.hard + clamp(y / FINISH, 0, 1) * (1 - LEVEL.hard);
    const swing = LEVEL.drift ?? 1;
    const roll = r();
    if (roll < 0.3) {
      // a straight line of gems going up
      const x = 50 + r() * (W - 100);
      for (let i = 0; i < 5; i++) gems.push({ x, y: y + i * 34, big: false, taken: false });
      y += 5 * 34;
    } else if (roll < 0.52) {
      // a wiggly trail of gems
      const x0 = 80 + r() * (W - 160),
        amp = 40 + r() * 50,
        ph = r() * 6;
      for (let i = 0; i < 7; i++) gems.push({ x: clamp(x0 + Math.sin(ph + i * 0.8) * amp, 24, W - 24), y: y + i * 32, big: false, taken: false });
      y += 7 * 32;
    } else if (roll < 0.66 + 0.12 * d) {
      // storm clouds, never more than the lane can fly around
      const count = r() < 0.35 + 0.4 * d ? 2 : 1;
      const placed: Storm[] = [];
      for (let i = 0; i < count; i++) {
        for (let tries = 0; tries < 8; tries++) {
          const rad = 30 + r() * 18 + 8 * d;
          const cx = rad + 10 + r() * (W - 2 * rad - 20);
          // keep a gap of at least 150 so a dragon always fits through
          if (placed.some(p => Math.abs(p.bx - cx) < p.r + rad + 150)) continue;
          const drift = r() < 0.25 + 0.4 * d;
          const amp = drift ? Math.min((30 + r() * 50) * swing, cx - rad - 4, W - cx - rad - 4) : 0;
          const s: Storm = {
            bx: cx,
            x: cx,
            y: y + 40 + r() * 30,
            r: rad,
            amp: amp > 12 ? amp : 0,
            spd: (0.8 + r() * 0.9) * (0.6 + swing * 0.4),
            ph: r() * Math.PI * 2,
            zap: y > 1200 && r() < 0.3 + 0.45 * d,
            zph: r() * ZAP_EVERY,
            popped: false,
          };
          placed.push(s);
          break;
        }
      }
      // a gem or two to tempt you close
      for (const s of placed) if (r() < 0.6) gems.push({ x: clamp(s.bx + (r() < 0.5 ? -1 : 1) * (s.r + 34), 20, W - 20), y: s.y, big: false, taken: false });
      storms.push(...placed);
      y += 150;
      lastStorm = y;
    } else if (roll < 0.77 + 0.12 * d) {
      // a golden ring: fly through for a speed boost
      rings.push({ x: 60 + r() * (W - 120), y: y + 40, taken: false });
      y += 120;
    } else {
      // a big gem, often guarded by a storm
      const x = 60 + r() * (W - 120);
      gems.push({ x, y: y + 60, big: true, taken: false });
      if (y - lastStorm > 200 && r() < 0.6) {
        const side = x < W / 2 ? 1 : -1;
        const sx = clamp(x + side * 95, 44, W - 44);
        storms.push({ bx: sx, x: sx, y: y + 70, r: 34, amp: 0, spd: 1, ph: 0, zap: y > 1200 && r() < 0.5, zph: r() * ZAP_EVERY, popped: false });
      }
      y += 140;
    }
    y += 50 + r() * 60;
  }
  if (LEVEL.boss) {
    // clear sky around the Storm King, so it's just you and him
    const by = FINISH - 330;
    const clear = storms.filter(s => s.y < by - 520);
    clear.push({ bx: W / 2, x: W / 2, y: by, r: 66, amp: W / 2 - 80, spd: 0.75 + LEVEL.hard * 0.5, ph: 0, zap: true, zph: 0, popped: false, hp: LEVEL.boss });
    return { gems, storms: clear, rings };
  }
  return { gems, storms, rings };
}
