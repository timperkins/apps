// The tower: the same seed builds the same tower on every device, so everyone races the same climb.

/** Width of the tower in world units. Height goes up from the floor at 0. */
export const W = 400;
/** Height of the rescue balloon's ledge. 10 world units = 1 metre. */
export const SUMMIT = 4200;

export type PlatKind = 'floor' | 'stone' | 'crumble' | 'bounce' | 'move' | 'summit';

export interface Plat {
  kind: PlatKind;
  /** Centre x when still (moving ledges swing around it). */
  bx: number;
  /** Current centre x. */
  x: number;
  /** How far x moved this frame (so a climber standing on it moves too). */
  dx: number;
  /** Top surface height. */
  y: number;
  w: number;
  amp: number;
  spd: number;
  ph: number;
  /** Race time when someone first stood on a crumbling ledge (-1: never). */
  touched: number;
  gone: boolean;
}

export interface Feather {
  x: number;
  y: number;
  taken: boolean;
}

export interface Level {
  plats: Plat[];
  feathers: Feather[];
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

function plat(kind: PlatKind, x: number, y: number, w: number, amp = 0, spd = 0, ph = 0): Plat {
  return { kind, bx: x, x, dx: 0, y, w, amp, spd, ph, touched: -1, gone: false };
}

export function buildLevel(seed: number): Level {
  const r = rng(seed);
  const plats: Plat[] = [plat('floor', W / 2, 0, W)];
  const feathers: Feather[] = [];
  /** Centre of the last row's first ledge: the first ledges make a path that always reaches the top. */
  let prev = W / 2;
  let y = 0;
  let row = 0;
  const addRow = (ny: number, forceWide = false) => {
    row++;
    const d = clamp(ny / SUMMIT, 0, 1);
    const centers: number[] = [];
    const count = forceWide ? 1 : 1 + (r() < 0.75 ? 1 : 0) + (r() < 0.3 * (1 - d) ? 1 : 0);
    const placed: { x: number; w: number }[] = [];
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 8; tries++) {
        const w = forceWide ? 160 : 112 - 46 * d + r() * 30;
        let cx: number;
        if (i === 0) {
          // the first ledge in a row is always within a jump of the first ledge in the row below
          const anchor = prev;
          cx = clamp(anchor + (r() * 2 - 1) * 150, w / 2 + 6, W - w / 2 - 6);
        } else cx = w / 2 + 6 + r() * (W - w - 12);
        if (placed.some(p => Math.abs(p.x - cx) < (p.w + w) / 2 + 26)) continue;
        placed.push({ x: cx, w });
        let kind: PlatKind = 'stone';
        let amp = 0,
          spd = 0,
          ph = 0;
        const roll = r();
        if (!forceWide && ny > 300) {
          if (roll < 0.07) kind = 'bounce';
          else if (roll < 0.07 + 0.28 * d + 0.04) kind = 'crumble';
          else if (roll < 0.11 + 0.28 * d + 0.06 + 0.22 * d) {
            kind = 'move';
            amp = Math.min(40 + r() * 50, cx - w / 2 - 4, W - cx - w / 2 - 4);
            if (amp < 18) kind = 'stone';
            spd = 1 + r() * 1.2;
            ph = r() * Math.PI * 2;
          }
        }
        plats.push(plat(kind, cx, ny, w, kind === 'move' ? amp : 0, spd, ph));
        centers.push(cx);
        if (i === 0 && row % 11 === 6) feathers.push({ x: cx, y: ny + 34, taken: false });
        break;
      }
    }
    if (centers.length) prev = centers[0];
    y = ny;
  };
  for (;;) {
    const ny = y + 80 + r() * 26;
    if (ny > SUMMIT - 100) break;
    addRow(ny);
  }
  // a last wide ledge so the balloon's ledge is always reachable
  if (SUMMIT - y > 120) addRow((y + SUMMIT) / 2, true);
  plats.push(plat('summit', W / 2, SUMMIT, W));
  plats.sort((a, b) => a.y - b.y);
  return { plats, feathers };
}

/** Where the lava's surface is, t seconds after GO. The same on every device. */
export function lavaAt(t: number): number {
  const START = -120,
    WAIT = 4,
    V0 = 30,
    ACC = 0.9,
    VMAX = 88;
  const tt = Math.max(0, t - WAIT);
  const t1 = (VMAX - V0) / ACC;
  if (tt < t1) return START + V0 * tt + 0.5 * ACC * tt * tt;
  return START + V0 * t1 + 0.5 * ACC * t1 * t1 + VMAX * (tt - t1);
}
