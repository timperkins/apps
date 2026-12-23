// The city: the same seed builds the same rooftops on every device, so everyone races the same course.
// x runs left to right along the course, y goes up from the street (10 world units = 1 metre).

import type { Stage } from '../../../shared/levels';

export interface RoofLevel extends Stage {
  /** Where the finish gong stands. */
  finish: number;
  /** Seconds a race can last. After that, everyone still running is ranked by how far they got. */
  time: number;
  /** How hard it is at the start, 0 to 1. */
  hard: number;
  /** Fire jets on the roofs, and drones patrolling the gaps (how often, 0 to 1). */
  flames?: number;
  drones?: number;
  /** The Shadow races you to the gong: how fast it runs, in world units a second. */
  shadow?: number;
}

export const LEVELS: RoofLevel[] = [
  { name: 'Rooftop run', note: 'Jump the gaps, dodge the traps, hit the gong.', finish: 7200, time: 150, hard: 0 },
  { name: 'Hot pipes', note: 'Jets of fire shoot up from the roofs. Wait, then go.', mood: 'dusk', finish: 7600, time: 150, hard: 0.1, flames: 0.4 },
  { name: 'Slippery rain', note: 'Wider gaps in the rain.', mood: 'rain', finish: 8200, time: 160, hard: 0.35 },
  { name: 'The Shadow', note: 'Another ninja is racing you. Get to the gong first!', mood: 'fog', finish: 8000, time: 150, hard: 0.2, shadow: 95 },
  { name: 'Drone patrol', note: 'Drones fly up and down between the roofs.', mood: 'dawn', finish: 8800, time: 170, hard: 0.35, drones: 0.35 },
  { name: 'Snowy night', note: 'Fire and saws in the snow.', mood: 'snow', finish: 9400, time: 180, hard: 0.5, flames: 0.35 },
  { name: 'Lightning city', note: 'Lasers, drones and a thunderstorm.', mood: 'storm', finish: 10000, time: 190, hard: 0.6, drones: 0.35, flames: 0.2 },
  { name: 'Shadow returns', note: 'It has been training. Have you?', mood: 'toxic', finish: 9600, time: 170, hard: 0.45, shadow: 115, flames: 0.2 },
  { name: 'City on fire', note: 'Flames on every roof.', mood: 'embers', finish: 11000, time: 210, hard: 0.7, flames: 0.55, drones: 0.2 },
  { name: 'Ninja master', note: 'Everything at once, and the Shadow at its fastest.', mood: 'blizzard', finish: 12000, time: 210, hard: 0.7, flames: 0.3, drones: 0.35, shadow: 125 },
];

/** The level being played. */
export let LEVEL = LEVELS[0];
export let FINISH = LEVEL.finish;
export let TIME_LIMIT = LEVEL.time;

/** Switches to a level (a number from another device is made safe first) and says which one it is. */
export function setLevel(i: number): number {
  const n = Math.max(0, Math.min(LEVELS.length - 1, Math.floor(Number(i) || 0)));
  LEVEL = LEVELS[n];
  FINISH = LEVEL.finish;
  TIME_LIMIT = LEVEL.time;
  return n;
}

/** Fall below this and you're back at your last checkpoint. */
export const FALL_Y = -60;

export interface Building {
  x: number;
  w: number;
  /** Roof height. */
  h: number;
  /** Look: brick colour index, window pattern, roof things. */
  look: number;
}

export type TrapKind = 'spikes' | 'saw' | 'laser' | 'flame' | 'drone';

export interface Trap {
  kind: TrapKind;
  /** Centre x (a saw swings around it). */
  x: number;
  /** Roof height under the trap. */
  y: number;
  /** Spikes: width. Saw: how far it swings. */
  w: number;
  /** Saw and drone: swings per second (radians). Laser and flame: seconds per on/off cycle. */
  spd: number;
  ph: number;
  /** Saw: 0 swings side to side, 1 goes up and down. */
  dir: number;
}

export interface Checkpoint {
  x: number;
  y: number;
}

export interface Level {
  buildings: Building[];
  traps: Trap[];
  checkpoints: Checkpoint[];
  /** Roof height at the finish. */
  finishY: number;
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

/** Biggest gap between roofs, and biggest step up, at difficulty d (0 to 1). Both fit in one jump. */
export const maxGap = (d: number) => 105 + 60 * d;
export const MAX_STEP_UP = 95;
export const SAW_R = 16;
export const LASER_H = 200;
/** A fire jet: how tall, and half its width. */
export const FLAME_H = 92;
export const FLAME_W = 13;

export function buildLevel(seed: number): Level {
  const r = rng(seed);
  const buildings: Building[] = [];
  const traps: Trap[] = [];
  const checkpoints: Checkpoint[] = [];
  // everyone starts on a wide roof
  buildings.push({ x: -200, w: 720, h: 160, look: 0 });
  checkpoints.push({ x: 60, y: 160 });
  let x = 520,
    h = 160,
    n = 0;
  while (x < FINISH - 300) {
    n++;
    const d = LEVEL.hard + clamp(x / FINISH, 0, 1) * (1 - LEVEL.hard);
    const gap = 50 + r() * (maxGap(d) - 50);
    // a long gap never also climbs much
    const up = gap > 130 ? 35 : MAX_STEP_UP;
    const nh = clamp(h + (r() * 2 - 1) * 120, Math.max(90, h - 170), Math.min(360, h + up));
    const w = 190 + r() * 260 - 50 * d;
    const bx = x + gap;
    buildings.push({ x: bx, w, h: Math.round(nh), look: Math.floor(r() * 1000) });
    // a drone going up and down in the middle of a wide gap
    if (gap > 95 && r() < (LEVEL.drones ?? 0)) traps.push({ kind: 'drone', x: x + gap / 2, y: Math.round(Math.min(h, nh)) - 30, w: 170, spd: 1.1 + r() * 0.5, ph: r() * 6, dir: 1 });
    const cp = n % 5 === 0;
    if (cp) checkpoints.push({ x: bx + 40, y: Math.round(nh) });
    // traps along the middle of the roof, leaving room to land and to take off
    const from = bx + (cp ? 110 : 70),
      to = bx + w - 70;
    let tx = from;
    const want = n < 3 ? 0 : clamp(Math.round(((to - from) / 120) * (0.6 + 0.6 * d) + r() * 0.6), 1, 3);
    for (let i = 0; i < want; i++) {
      tx += 30 + r() * 60;
      if (tx > to) break;
      const roll = r();
      const kind: TrapKind = LEVEL.flames && r() < LEVEL.flames ? 'flame' : roll < 0.42 ? 'spikes' : roll < 0.74 ? 'saw' : 'laser';
      if (kind === 'spikes') {
        const sw = 28 + r() * (18 + 16 * d);
        traps.push({ kind, x: tx + sw / 2, y: Math.round(nh), w: sw, spd: 0, ph: 0, dir: 0 });
        tx += sw + 90;
      } else if (kind === 'saw') {
        const updown = r() < 0.5 ? 1 : 0;
        const amp = updown ? 70 : Math.min(60 + r() * 30, (to - tx) / 2);
        if (!updown && amp < 30) break;
        const cx = updown ? tx : tx + amp;
        traps.push({ kind, x: cx, y: Math.round(nh), w: amp, spd: 1.6 + r() * 1.4 + d, ph: r() * Math.PI * 2, dir: updown });
        tx = cx + (updown ? 0 : amp) + 110;
      } else {
        traps.push({ kind, x: tx, y: Math.round(nh), w: 0, spd: (kind === 'flame' ? 0.4 : 0) + 2.2 + r() * 0.8 - 0.4 * d, ph: r() * 3, dir: 0 });
        tx += 110;
      }
    }
    x = bx + w;
    h = nh;
  }
  // the last gap is easy, then a big roof with the finish gong
  const fh = clamp(h, 120, 260);
  buildings.push({ x: x + 70, w: Math.max(FINISH - x + 380, 500), h: fh, look: 1 });
  return { buildings, traps, checkpoints, finishY: fh };
}

/** A saw's centre at race time t. */
export function sawAt(s: Trap, t: number): [number, number] {
  const k = Math.sin(Math.max(0, t) * s.spd + s.ph);
  return s.dir ? [s.x, s.y + SAW_R + 6 + (k + 1) * 0.5 * s.w] : [s.x + k * s.w, s.y + SAW_R + 2];
}

/** 0 off, 1 warming up (blinks, harmless), 2 on. */
export function laserAt(l: Trap, t: number): 0 | 1 | 2 {
  const c = (((Math.max(0, t) + l.ph) % l.spd) + l.spd) % l.spd;
  const on = l.spd * 0.42;
  if (c < on) return 2;
  if (c > l.spd - 0.45) return 1;
  return 0;
}

/** Where the Shadow is t seconds into the race: a steady run along the roofs, with a leap over every gap. */
export function shadowAt(level: Level, t: number): { x: number; y: number; air: boolean } {
  const x = Math.min(FINISH + 60, 100 + Math.max(0, t) * (LEVEL.shadow ?? 0));
  const on = roofAt(level, x);
  if (on) return { x, y: on.h, air: false };
  const i = level.buildings.findIndex(b => b.x > x);
  const a = level.buildings[i - 1],
    b = level.buildings[i];
  if (!a || !b) return { x, y: 160, air: false };
  const k = (x - a.x - a.w) / (b.x - a.x - a.w);
  return { x, y: a.h + (b.h - a.h) * k + Math.sin(k * Math.PI) * 70, air: true };
}

/** The building whose roof covers x (if any). */
export function roofAt(level: Level, x: number): Building | null {
  for (const b of level.buildings) if (x >= b.x && x <= b.x + b.w) return b;
  return null;
}
