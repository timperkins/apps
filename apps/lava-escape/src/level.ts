import type { Stage } from './levels';

// The tower: the same seed builds the same tower on every device, so everyone races the same climb.

/** Width of the tower in world units. Height goes up from the floor at 0. */
export const W = 400;

/** One tower of the climb: how high it is, how the lava behaves and what is in the way. */
export interface Tower extends Stage {
  /** Metres from the floor to the balloon. */
  metres: number;
  /** The lava's speed at the start, how fast that grows, and its top speed. */
  lava: [start: number, grow: number, top: number];
  /** How common cracked and sliding ledges and toadstools are (1 = like the first tower). */
  crumble?: number;
  move?: number;
  bounce?: number;
  /** Share of ledges covered in ice. */
  ice?: number;
  /** Seconds between falling rocks, and between lava bombs. */
  rocks?: number;
  bombs?: number;
  /** How hard the wind pushes you. */
  wind?: number;
  /** Only the light around you and the lava. */
  dark?: boolean;
  /** Ledge width compared to the first tower. */
  wide?: number;
  /** Color of the rock. */
  rock?: string;
}
export const TOWERS: Tower[] = [
  { name: 'The old volcano', note: 'Climb 420 m to the balloon.', metres: 420, lava: [30, 0.9, 88] },
  { name: 'Mushroom shaft', note: 'Toadstools everywhere. Bounce!', metres: 480, lava: [32, 0.9, 92], bounce: 3 },
  { name: 'Rockfall', note: 'Look up: rocks come down the shaft.', metres: 520, lava: [30, 0.8, 86], rocks: 2.6, rock: '#b09a80' },
  { name: 'Frozen crater', note: 'Icy ledges are slippery.', metres: 560, mood: 'snow', lava: [30, 0.8, 86], ice: 0.45, rock: '#9fb0bc' },
  { name: 'The mine', note: 'Steel lifts slide to and fro.', metres: 600, lava: [32, 0.75, 90], move: 3, crumble: 0.6, rock: '#a08a70' },
  { name: 'Lava bombs', note: 'Glowing bombs fly up from below.', metres: 640, mood: 'embers', lava: [30, 0.7, 86], bombs: 2.4, rock: '#94746a' },
  { name: 'Windy peak', note: 'The wind pushes you around in the air.', metres: 680, mood: 'blizzard', lava: [32, 0.7, 88], wind: 130, bounce: 1.6, rock: '#a4aab0' },
  { name: 'Dark tunnel', note: 'You only see what is close to you.', metres: 720, lava: [32, 0.65, 88], dark: true, crumble: 1.3, rock: '#8a8090' },
  { name: 'Crumbling tower', note: 'Hardly any ledge stays up. Keep moving!', metres: 780, mood: 'sand', lava: [34, 0.65, 90], crumble: 4, rocks: 4, rock: '#c0a070' },
  { name: 'Heart of the volcano', note: 'Everything at once, 900 m high.', metres: 900, mood: 'embers', lava: [36, 0.6, 94], rocks: 3.6, bombs: 3.4, ice: 0.12, move: 1.6, crumble: 1.4, bounce: 1.4, wide: 0.94, rock: '#a07060' },
];
/** The tower being climbed, and the height of its rescue balloon. 10 world units = 1 metre. */
export let TOWER = TOWERS[0];
export let SUMMIT = TOWER.metres * 10;
export function setTower(i: number): number {
  const n = Math.max(0, Math.min(TOWERS.length - 1, Math.floor(i) || 0));
  TOWER = TOWERS[n];
  SUMMIT = TOWER.metres * 10;
  return n;
}

export type PlatKind = 'floor' | 'stone' | 'crumble' | 'bounce' | 'move' | 'ice' | 'summit';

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
        const w = forceWide ? 160 : (112 - 46 * d + r() * 30) * (TOWER.wide ?? 1);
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
          const bounce = 0.07 * (TOWER.bounce ?? 1);
          const crumble = bounce + (0.04 + 0.28 * d) * (TOWER.crumble ?? 1);
          if (roll < bounce) kind = 'bounce';
          else if (roll < crumble) kind = 'crumble';
          else if (roll < crumble + (0.02 + 0.22 * d) * (TOWER.move ?? 1)) {
            kind = 'move';
            amp = Math.min(40 + r() * 50, cx - w / 2 - 4, W - cx - w / 2 - 4);
            if (amp < 18) kind = 'stone';
            spd = 1 + r() * 1.2;
            ph = r() * Math.PI * 2;
          } else if (TOWER.ice && r() < TOWER.ice) kind = 'ice';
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
    WAIT = 4;
  const [V0, ACC, VMAX] = TOWER.lava;
  const tt = Math.max(0, t - WAIT);
  const t1 = (VMAX - V0) / ACC;
  if (tt < t1) return START + V0 * tt + 0.5 * ACC * tt * tt;
  return START + V0 * t1 + 0.5 * ACC * t1 * t1 + VMAX * (tt - t1);
}
