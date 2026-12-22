// The reef: built from a seed so every device in a game swims in the same one.

export const W = 1800;
export const H = 1300;
/** The boat: swim here to bank your bag. Sharks never come in. */
export const BOAT = { x: W / 2, y: 70, r: 95 };
export const ROUND = 120;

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
  return { rocks, kelp, deco };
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
