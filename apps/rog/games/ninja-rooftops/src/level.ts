// The city: the same seed builds the same rooftops on every device, so everyone races the same course.
// x runs left to right along the course, y goes up from the street (10 world units = 1 metre).

/** Where the finish gong stands. */
export const FINISH = 7200;
/** Seconds a race can last. After that, everyone still running is ranked by how far they got. */
export const TIME_LIMIT = 150;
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

export type TrapKind = 'spikes' | 'saw' | 'laser';

export interface Trap {
  kind: TrapKind;
  /** Centre x (a saw swings around it). */
  x: number;
  /** Roof height under the trap. */
  y: number;
  /** Spikes: width. Saw: how far it swings. */
  w: number;
  /** Saw: swings per second (radians). Laser: seconds per on/off cycle. */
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
    const d = clamp(x / FINISH, 0, 1);
    const gap = 50 + r() * (maxGap(d) - 50);
    // a long gap never also climbs much
    const up = gap > 130 ? 35 : MAX_STEP_UP;
    const nh = clamp(h + (r() * 2 - 1) * 120, Math.max(90, h - 170), Math.min(360, h + up));
    const w = 190 + r() * 260 - 50 * d;
    const bx = x + gap;
    buildings.push({ x: bx, w, h: Math.round(nh), look: Math.floor(r() * 1000) });
    const cp = n % 5 === 0;
    if (cp) checkpoints.push({ x: bx + 40, y: Math.round(nh) });
    // traps along the middle of the roof, leaving room to land and to take off
    const from = bx + (cp ? 110 : 70),
      to = bx + w - 70;
    let tx = from;
    const want = d < 0.06 ? 0 : clamp(Math.round(((to - from) / 120) * (0.6 + 0.6 * d) + r() * 0.6), 1, 3);
    for (let i = 0; i < want; i++) {
      tx += 30 + r() * 60;
      if (tx > to) break;
      const roll = r();
      const kind: TrapKind = roll < 0.42 ? 'spikes' : roll < 0.74 ? 'saw' : 'laser';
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
        traps.push({ kind, x: tx, y: Math.round(nh), w: 0, spd: 2.2 + r() * 0.8 - 0.4 * d, ph: r() * 3, dir: 0 });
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

/** The building whose roof covers x (if any). */
export function roofAt(level: Level, x: number): Building | null {
  for (const b of level.buildings) if (x >= b.x && x <= b.x + b.w) return b;
  return null;
}
