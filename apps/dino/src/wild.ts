import { blend, fillOf, glow, outline, puff, shadow, solid, tube, type Material } from './real';
import { sfx } from './audio';

// Each of four lands has a mountain with a surprise in it. Lava Lounge: a volcano that throws lava.
// Cold Ice: avalanches. Dusty Desert: dirt slides. Neon Night: a rainbow crystal that does something
// random. The device running the world calls `updateWild`; friends get `packWild` and call `ageWild`.

interface Vec {
  x: number;
  y: number;
}
export type WildKind = 'volcano' | 'avalanche' | 'dirt' | 'rainbow';
const KIND_OF: Record<string, WildKind | undefined> = { lava: 'volcano', ice: 'avalanche', desert: 'dirt', neon: 'rainbow' };
export const wildKind = (map: string): WildKind | undefined => KIND_OF[map];

/** Seconds between surprises, how long the warning lasts, and how long the volcano or crystal keeps going. */
const CALM = 24;
const WARN = 3;
const GO = 9;
const FALL = 1.5; // a lava blob or star is in the air this long
const PUDDLE = 4;
export const BLAST = 62;
const FOOT = { rx: 175, ry: 66 };

export const mountainAt = (kind: WildKind): Vec => (kind === 'avalanche' || kind === 'dirt' ? { x: 390, y: -430 } : { x: -390, y: -430 });

interface Bomb extends Vec {
  t: number;
  star: boolean;
  hue: number;
}
interface Slide {
  a: number; // which way it runs over the ground
  t: number; // starts below 0: seconds until it lets go
  len: number;
  w: number;
  v: number;
}
export const SHOWS = ['Disco time! Humans have to dance!', 'It is raining meat!', 'Rainbow star shower!', 'Surprise eggs!', 'ROAR power for everyone!', 'Rainbow slide!'];
const DISCO = 0;
const MEAT = 1;
const STARS = 2;
const EGGS = 3;
const POWER = 4;
const RIDE = 5;

/** 0 quiet, 1 warning, 2 happening. */
export const wild = { phase: 0 as 0 | 1 | 2, t: 0, show: -1, bombs: [] as Bomb[], slides: [] as Slide[] };
let bombT = 0;
const struck = new WeakMap<Slide, Set<object>>();

export function resetWild(): void {
  wild.phase = 0;
  wild.t = 0;
  wild.show = -1;
  wild.bombs = [];
  wild.slides = [];
}
/** Seconds into the quiet to begin at, so the first surprise of a hunt comes a bit sooner. */
export const hurryWild = (t = CALM) => {
  wild.phase = 0;
  wild.t = t;
};
export const dancing = (kind?: WildKind) => kind === 'rainbow' && wild.phase === 2 && wild.show === DISCO;

/** What the surprises can do to the world. */
export interface WildWorld<P extends Vec, H extends Vec> {
  half: number;
  baseR: number;
  players: P[];
  humans: H[];
  safe(p: Vec): boolean;
  hurt(p: P, dmg: number): void;
  /** Knocks a human over and throws it. `power` 1 is enough to beat a normal one. */
  strike(h: H, power: number, dx: number, dy: number): void;
  banner(big: string, small: string): void;
  sound(name: keyof typeof sfx): void;
  meat(at: Vec): void;
  egg(at: Vec): void;
  power(): void;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(l: T[]): T => l[Math.floor(Math.random() * l.length)];

/** Somewhere for things to land: often close to a dino, otherwise anywhere. */
function landing(world: WildWorld<Vec, Vec>, near: number): Vec {
  for (let i = 0; i < 20; i++) {
    const p = pick(world.players);
    const spot = Math.random() < near && p ? { x: p.x + rnd(-230, 230), y: p.y + rnd(-190, 190) } : { x: rnd(-1, 1) * (world.half - 60), y: rnd(-1, 1) * (world.half - 60) };
    if (Math.max(Math.abs(spot.x), Math.abs(spot.y)) < world.half - 40 && Math.hypot(spot.x, spot.y) > world.baseR + BLAST) return spot;
  }
  return { x: world.half - 80, y: world.half - 80 };
}

function newSlide(world: WildWorld<Vec, Vec>, from: Vec, kind: WildKind, wait: number, at?: Vec): Slide {
  // It only runs down the side you can see, and it stops where it meets the base wall.
  let a = at ? Math.atan2(at.y - from.y, at.x - from.x) : rnd(0.3, Math.PI - 0.3);
  if (a < 0.2 || a > Math.PI - 0.2) a = a > Math.PI / 2 || a < -Math.PI / 2 ? Math.PI - 0.2 : 0.2;
  const w = kind === 'dirt' ? 260 : kind === 'rainbow' ? 210 : 220;
  let len = kind === 'dirt' ? 900 : 1150;
  const along = -from.x * Math.cos(a) - from.y * Math.sin(a);
  const off = Math.abs(from.x * Math.sin(a) - from.y * Math.cos(a));
  const clear = world.baseR + w / 2 + 10;
  if (world.baseR > 0 && off < clear && along > 0) len = Math.min(len, Math.max(120, along - Math.sqrt(Math.max(0, (world.baseR + 40) ** 2 - Math.max(0, off - w / 2) ** 2))));
  return { a, t: -wait, len, w, v: kind === 'dirt' ? 270 : 350 };
}

/** The mass tumbles down the mountain first (0.7 seconds), then its front runs over the ground. */
const TUMBLE = 0.7;
const front = (s: Slide) => (s.t - TUMBLE) * s.v;
const SETTLE = 5;
const slideOver = (s: Slide) => front(s) > s.len + SETTLE * s.v;

/** True while a spot is under the moving front of a slide. */
function caught(s: Slide, from: Vec, p: Vec): boolean {
  const f = front(s);
  if (f < 0 || f > s.len + 30) return false;
  const dx = p.x - from.x;
  const dy = p.y - from.y;
  const along = dx * Math.cos(s.a) + dy * Math.sin(s.a);
  return along > Math.max(0, f - 170) && along < Math.min(f + 15, s.len + 15) && Math.abs(dy * Math.cos(s.a) - dx * Math.sin(s.a)) < s.w / 2;
}
/** How a slide carries someone standing at `p` along with it, per second. */
export function carried(kind: WildKind | undefined, p: Vec): Vec {
  if (!kind) return { x: 0, y: 0 };
  const from = mountainAt(kind);
  for (const s of wild.slides) if (caught(s, from, p)) return { x: Math.cos(s.a) * s.v * 0.75, y: Math.sin(s.a) * s.v * 0.75 };
  return { x: 0, y: 0 };
}

/** Pushes things out of the mountain's foot. */
export function keepOff(kind: WildKind | undefined, e: Vec): void {
  if (!kind) return;
  const m = mountainAt(kind);
  const dx = (e.x - m.x) / FOOT.rx;
  const dy = (e.y - m.y) / FOOT.ry;
  const d = Math.hypot(dx, dy);
  if (d >= 1) return;
  const a = d > 0.01 ? Math.atan2(dy, dx) : 1;
  e.x = m.x + Math.cos(a) * FOOT.rx;
  e.y = m.y + Math.sin(a) * FOOT.ry;
}
export function onMountain(kind: WildKind | undefined, x: number, y: number): boolean {
  if (!kind) return false;
  const m = mountainAt(kind);
  return Math.hypot((x - m.x) / (FOOT.rx + 50), (y - m.y) / (FOOT.ry + 45)) < 1;
}

const WARNING: Record<WildKind, [string, string]> = {
  volcano: ['The volcano is waking up!', 'Dodge the glowing circles, or hide in your base!'],
  avalanche: ['Avalanche!', 'Get out of the way of the snow!'],
  dirt: ['Dirt slide!', 'Get out of the way of the dirt!'],
  rainbow: ['The rainbow crystal is spinning!', 'What will it be this time?'],
};

export function updateWild<P extends Vec, H extends Vec>(dt: number, kind: WildKind | undefined, world: WildWorld<P, H>): void {
  if (!kind) return;
  const plain = world as unknown as WildWorld<Vec, Vec>;
  const from = mountainAt(kind);
  wild.t += dt;
  if (wild.phase === 0 && wild.t >= CALM) {
    wild.phase = 1;
    wild.t = 0;
    wild.show = kind === 'rainbow' ? (wild.show + 1 + Math.floor(Math.random() * (SHOWS.length - 1))) % SHOWS.length : -1;
    if (kind === 'avalanche' || kind === 'dirt') {
      // One comes at a dino, the others go wherever they like.
      const out = world.players.filter((p) => !world.safe(p));
      for (let i = 0; i < 3; i++) wild.slides.push(newSlide(plain, from, kind, WARN + i * 1.1, i === 0 && out.length ? pick(out) : undefined));
    }
    world.banner(...WARNING[kind]);
    world.sound(kind === 'rainbow' ? 'magic' : 'rumble');
  } else if (wild.phase === 1 && wild.t >= WARN) {
    wild.phase = 2;
    wild.t = 0;
    bombT = 0;
    if (kind === 'volcano') world.sound('boom');
    else if (kind === 'rainbow') {
      world.banner(SHOWS[wild.show].split('!')[0] + '!', SHOWS[wild.show].split('!').slice(1).join('!').trim() || 'Thank you, crystal!');
      world.sound('magic');
      if (wild.show === POWER) world.power();
      if (wild.show === EGGS) for (let i = 0; i < 4; i++) world.egg(landing(plain, 0.8));
      if (wild.show === RIDE) for (let i = 0; i < 4; i++) wild.slides.push(newSlide(plain, from, kind, i * 0.8, i % 2 ? undefined : pick(world.players)));
    } else world.sound('rumble');
  } else if (wild.phase === 2 && wild.t >= GO) {
    wild.phase = 0;
    wild.t = 0;
  }

  if (wild.phase === 2 && wild.t < GO - 1) {
    bombT -= dt;
    if (bombT <= 0) {
      const stars = kind === 'rainbow' && wild.show === STARS;
      if (kind === 'volcano' || stars) {
        bombT = stars ? 0.14 : 0.32;
        wild.bombs.push({ ...landing(plain, 0.6), t: 0, star: stars, hue: Math.floor(Math.random() * 360) });
        if (kind === 'volcano' && Math.random() < 0.3) world.sound('boom');
      } else if (kind === 'rainbow' && wild.show === MEAT) {
        bombT = 0.09;
        world.meat(landing(plain, 0.8));
      } else bombT = 1;
    }
  }

  for (const b of wild.bombs) {
    const before = b.t;
    b.t += dt;
    if (before < FALL && b.t >= FALL) {
      world.sound('splat');
      for (const h of world.humans) {
        const d = Math.hypot(h.x - b.x, h.y - b.y);
        if (d < BLAST + 25) world.strike(h, b.star ? 1 : 0.7, ((h.x - b.x) / (d || 1)) * 200, ((h.y - b.y) / (d || 1)) * 200);
      }
      if (!b.star) for (const p of world.players) if (Math.hypot(p.x - b.x, p.y - b.y) < BLAST) world.hurt(p, 10);
    } else if (!b.star && b.t > FALL) {
      // The puddle it leaves is still hot: it stings twice a second.
      if (Math.floor(before * 2) !== Math.floor(b.t * 2)) for (const p of world.players) if (Math.hypot(p.x - b.x, (p.y - b.y) * 1.6) < BLAST * 0.8) world.hurt(p, 3);
    }
  }
  wild.bombs = wild.bombs.filter((b) => b.t < FALL + (b.star ? 0.8 : PUDDLE));

  for (const s of wild.slides) {
    s.t += dt;
    let hit = struck.get(s);
    if (!hit) struck.set(s, (hit = new Set()));
    for (const h of world.humans) {
      if (hit.has(h) || !caught(s, from, h)) continue;
      hit.add(h);
      world.strike(h, 0.8, Math.cos(s.a) * s.v, Math.sin(s.a) * s.v);
    }
    if (kind === 'rainbow') continue; // a rainbow only gives dinos a ride
    for (const p of world.players) {
      if (hit.has(p) || !caught(s, from, p)) continue;
      hit.add(p);
      world.hurt(p, 10);
    }
  }
  wild.slides = wild.slides.filter((s) => !slideOver(s));
}

/** A giant roar blows lava out of the sky. */
export function blowAway(x: number, y: number, r: number): void {
  wild.bombs = wild.bombs.filter((b) => b.t >= FALL || Math.hypot(b.x - x, b.y - y) > r);
}

// --- For friends' screens ---
const r2 = (n: number) => Math.round(n * 100) / 100;
export type WildSnap = [number[], number[], number[]];
export const packWild = (): WildSnap => [
  [wild.phase, r2(wild.t), wild.show],
  wild.bombs.flatMap((b) => [Math.round(b.x), Math.round(b.y), r2(b.t), b.star ? 1 : 0, b.hue]),
  wild.slides.flatMap((s) => [r2(s.a), r2(s.t), Math.round(s.len), s.w, s.v]),
];
export function readWild([g, B, S]: WildSnap): void {
  wild.phase = g[0] as 0 | 1 | 2;
  wild.t = g[1];
  wild.show = g[2];
  wild.bombs = [];
  for (let i = 0; i + 4 < B.length; i += 5) wild.bombs.push({ x: B[i], y: B[i + 1], t: B[i + 2], star: !!B[i + 3], hue: B[i + 4] });
  wild.slides = [];
  for (let i = 0; i + 4 < S.length; i += 5) wild.slides.push({ a: S[i], t: S[i + 1], len: S[i + 2], w: S[i + 3], v: S[i + 4] });
}
export function ageWild(dt: number): void {
  wild.t += dt;
  for (const b of wild.bombs) b.t += dt;
  for (const s of wild.slides) s.t += dt;
}

/** How hard the ground is shaking, 0 to 1. */
export function rumbling(kind: WildKind | undefined): number {
  if (!kind || kind === 'rainbow') return 0;
  if (wild.phase === 1) return 0.25 + (wild.t / WARN) * 0.35;
  if (kind === 'volcano') return wild.phase === 2 && wild.t < GO - 1 ? 0.35 : 0;
  return wild.slides.some((s) => s.t > 0 && front(s) < s.len) ? 0.6 : 0;
}

// ---------------------------------------------------------------------------
// Drawing.
// ---------------------------------------------------------------------------
type G = CanvasRenderingContext2D;
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
const rainbow = (i: number) => `hsl(${(((Math.round(i / 12) * 12) % 360) + 360) % 360},95%,62%)`;

const MW = 460;
const MH = 400;
const pics = new Map<WildKind, HTMLCanvasElement>();
/** Paints a mountain once; its foot is at (0, 0). */
function mountainPic(kind: WildKind): HTMLCanvasElement {
  let cv = pics.get(kind);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = MW * 2;
  cv.height = MH * 2;
  const g = cv.getContext('2d')!;
  g.setTransform(2, 0, 0, 2, MW, (MH - 60) * 2);
  shadow(g, 14, 12, 200, 44, 0.6);
  if (kind === 'rainbow') paintCrystal(g);
  else paintMountain(g, kind);
  pics.set(kind, cv);
  return cv;
}

/** A ragged side view: points along the skyline, then a rounded foot. */
function skyline(top: [number, number][], rough: number, seed: number): Path2D {
  const p = new Path2D();
  p.moveTo(-190, 18);
  for (let i = 0; i < top.length - 1; i++) {
    const [ax, ay] = top[i];
    const [bx, by] = top[i + 1];
    for (let k = 0; k < 8; k++) {
      const u = k / 8;
      p.lineTo(ax + (bx - ax) * u + (hash(i * 8 + k, seed) - 0.5) * rough, ay + (by - ay) * u + (hash(seed, i * 8 + k) - 0.5) * rough);
    }
  }
  p.lineTo(...top[top.length - 1]);
  p.lineTo(190, 18);
  p.quadraticCurveTo(110, 58, 0, 60);
  p.quadraticCurveTo(-110, 58, -190, 18);
  p.closePath();
  return p;
}

function paintMountain(g: G, kind: WildKind): void {
  const spec: Record<string, { top: [number, number][]; mat: Material; tint: string; rough: number; peak: number }> = {
    volcano: { top: [[-190, 14], [-130, -50], [-82, -140], [-48, -236], [-34, -262], [34, -262], [50, -232], [86, -134], [134, -46], [190, 14]], mat: 'rock', tint: '#6b5049', rough: 7, peak: -262 },
    avalanche: { top: [[-190, 14], [-150, -60], [-112, -104], [-84, -178], [-60, -160], [-6, -306], [28, -238], [54, -214], [84, -146], [118, -120], [156, -44], [190, 14]], mat: 'rock', tint: '#8f9aa6', rough: 9, peak: -306 },
    dirt: { top: [[-190, 14], [-160, -40], [-118, -104], [-62, -160], [-10, -182], [44, -170], [98, -122], [150, -56], [190, 14]], mat: 'dirt', tint: '#b98552', rough: 6, peak: -182 },
  };
  const { top, mat, tint, rough, peak } = spec[kind];
  const body = skyline(top, rough, kind.length);
  solid(g, body, fillOf(g, mat, 0, 0, 170, tint), 26, 0.12);
  g.save();
  g.clip(body);
  // Ridges fan out from the top, one side in the sun and the other in shade.
  const n = 15;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const foot = -200 + u * 400;
    const tx = (u - 0.5) * 60;
    const midX = tx + (foot - tx) * 0.45 + (hash(i, 3) - 0.5) * 40;
    const midY = peak * 0.42 + (hash(i, 4) - 0.5) * 50;
    const wide = 12 + hash(i, 6) * 14;
    for (const [side, col] of [[-1, 'rgba(255,232,200,0.13)'], [1, 'rgba(8,5,12,0.3)']] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(tx, peak);
      g.lineTo(midX, midY);
      g.lineTo(foot, 60);
      g.lineTo(foot + side * wide * 1.4, 60);
      g.lineTo(midX + side * wide, midY + 16);
      g.fill();
    }
  }
  if (kind === 'dirt') {
    // Layers of old earth, and loose stones ready to roll.
    for (let k = 0; k < 9; k++) {
      g.strokeStyle = k % 2 ? 'rgba(60,30,12,0.3)' : 'rgba(255,220,160,0.16)';
      g.lineWidth = 3 + hash(k, 1) * 4;
      g.beginPath();
      for (let x = -200; x <= 200; x += 16) g.lineTo(x, -150 + k * 22 + (x * x) / 700 + Math.sin(x * 0.05 + k) * 5);
      g.stroke();
    }
    for (let i = 0; i < 90; i++) {
      const x = (hash(i, 11) - 0.5) * 350;
      const y = 48 - hash(i, 12) * (200 - Math.abs(x));
      const r = 2 + hash(i, 13) * 6;
      solid(g, outline([[x - r, y], [x - r * 0.5, y - r], [x + r * 0.7, y - r * 0.8], [x + r, y + r * 0.2], [x, y + r * 0.6]]), blend('#7a5230', '#d0a270', hash(i, 14)), r * 0.7);
    }
  }
  if (kind === 'volcano') {
    puff(g, 0, peak, 120, '#1a0f12', 0.55);
    for (const pts of [[[-10, peak + 4], [-26, -190], [-14, -120], [-52, -50], [-70, 40]], [[16, peak + 4], [30, -200], [58, -130], [66, -60]], [[2, peak + 6], [8, -170], [22, -80], [10, 44]]] as [number, number][][]) {
      const w = pts.map((_, i) => 9 + i * 2.4);
      g.fillStyle = 'rgba(20,8,8,0.8)';
      g.fill(tube(pts, w.map((v) => v + 7)));
      g.fillStyle = fillOf(g, 'lava', 0, 0, 60);
      g.fill(tube(pts, w));
      for (const [x, y] of pts) glow(g, x, y, 42, '#ff6a18', 0.35);
    }
  }
  if (kind === 'avalanche') {
    // Snow lies thick on top and runs down the gullies.
    const snow = new Path2D();
    snow.moveTo(-130, -78);
    for (const [x, y] of top.slice(2, 9)) snow.lineTo(x, y - 12);
    for (let i = 0; i <= 22; i++) snow.lineTo(140 - i * 13, (i % 2 ? -52 : -112) - hash(i, 5) * 52 - (1 - Math.abs(i - 11) / 11) * 34);
    snow.closePath();
    solid(g, snow, fillOf(g, 'snow', 0, 0, 120, '#ffffff'), 9, 0.1);
    for (let i = 0; i < 40; i++) puff(g, (hash(i, 31) - 0.5) * 380, 46 - hash(i, 32) * 34, 16 + hash(i, 33) * 22, '#f4faff', 0.6);
  }
  g.restore();
  if (kind === 'volcano') {
    solid(g, outline([[-42, peak + 2], [-26, peak - 9], [0, peak - 13], [27, peak - 9], [42, peak + 2], [24, peak + 13], [-24, peak + 13]]), '#3b2a2a', 5);
    g.fillStyle = fillOf(g, 'lava', 0, 0, 40);
    g.fill(outline([[-28, peak], [0, peak - 8], [28, peak], [0, peak + 9]]));
  }
}

function paintCrystal(g: G): void {
  const shards: [number, number, number, number][] = [[-110, 120, 17, -0.42], [112, 128, 18, 0.4], [-70, 190, 24, -0.24], [76, 200, 24, 0.22], [-30, 250, 28, -0.09], [38, 262, 28, 0.1], [2, 312, 34, 0], [-46, 96, 17, -0.3], [56, 104, 18, 0.3], [6, 128, 22, 0.03]];
  shards.forEach(([x, h, w, a], i) => {
    g.save();
    g.translate(x, 34 + (i > 6 ? 16 : 0));
    g.rotate(a);
    const lg = g.createLinearGradient(0, 0, 0, -h);
    for (let k = 0; k <= 6; k++) lg.addColorStop(k / 6, `hsl(${(i * 47 + k * 45) % 360},85%,${48 + k * 4}%)`);
    const p = new Path2D();
    p.moveTo(-w, 0);
    p.lineTo(-w, -h + w * 1.7);
    p.lineTo(0, -h);
    p.lineTo(w, -h + w * 1.7);
    p.lineTo(w, 0);
    p.lineTo(0, 10);
    p.closePath();
    solid(g, p, lg, 9, 0.7);
    for (const [x0, x1, col] of [[-w, -w * 0.25, 'rgba(255,255,255,0.32)'], [w * 0.4, w, 'rgba(8,4,40,0.36)']] as const) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(x0, 0);
      g.lineTo(x0, -h + Math.abs(x0) * 1.7);
      g.lineTo(0, -h);
      g.lineTo(x1, -h + w * 1.9);
      g.lineTo(x1, 4);
      g.fill();
    }
    g.restore();
  });
  // Broken rock around the foot, back to front.
  const rubble = Array.from({ length: 46 }, (_, i) => ({ x: (hash(i, 8) - 0.5) * 350, k: hash(i, 9), r: 7 + hash(i, 2) ** 2 * 22 })).map((o) => ({ ...o, y: 24 + Math.sqrt(1 - (o.x / 190) ** 2) * (8 + o.k * 28) }));
  for (const o of rubble.sort((a, b) => a.y - b.y)) lump(g, o.x, o.y, o.r, Math.round(o.x), blend('#5a5288', '#8a7fc8', o.k), '#2a2550');
}

/** The mountain itself, sorted in with everything that stands on the ground. */
export function drawMountain(g: G, kind: WildKind, t: number, faded: boolean): void {
  const m = mountainAt(kind);
  const live = wild.phase === 2 ? 1 : wild.phase === 1 ? wild.t / WARN : 0;
  g.save();
  if (faded) g.globalAlpha = 0.45;
  if (kind === 'rainbow') {
    const spin = t * (30 + live * 320);
    for (let i = 0; i < 5; i++) glow(g, m.x + Math.sin(t + i * 1.3) * 60, m.y - 60 - i * 50, 150, rainbow(spin + i * 72), 0.3 + live * 0.3);
  }
  g.drawImage(mountainPic(kind), m.x - MW / 2, m.y - MH + 60, MW, MH);
  if (kind === 'volcano') {
    const top = m.y - 262;
    glow(g, m.x, top, 70 + live * 60, '#ff7a20', 0.5 + Math.sin(t * 3) * 0.12 + live * 0.35);
    for (let i = 0; i < 14; i++) {
      const u = (t * (0.1 + live * 0.12) + i / 14) % 1;
      puff(g, m.x + Math.sin(i * 2.4 + t * 0.4) * 14 + u * u * 90, top - 8 - u * 190, 22 + u * 62, i % 3 ? '#4c4543' : '#2a2422', (1 - u) * (0.4 + live * 0.35));
    }
    if (live > 0.3)
      for (let i = 0; i < 26; i++) {
        // A fountain of sparks.
        const u = (t * 0.9 + hash(i, 1)) % 1;
        const vx = (hash(i, 2) - 0.5) * 170;
        const y = top - u * 210 * (0.6 + hash(i, 3)) * live + u * u * 240;
        glow(g, m.x + vx * u, y, 9 * (1 - u) + 4, i % 2 ? '#ffb040' : '#ff5a18', 1 - u * 0.6);
      }
  }
  g.restore();
}

const LOOKS: Record<string, { mat: Material; tint?: string; mist: string; dark: string; rock: string }> = {
  avalanche: { mat: 'snow', mist: '#ffffff', dark: '#b9cddc', rock: '#eef6fb' },
  dirt: { mat: 'dirt', tint: '#a87245', mist: '#c79a68', dark: '#6d4526', rock: '#8a5c36' },
  rainbow: { mat: 'snow', mist: '#ffffff', dark: '#ffffff', rock: '#ffffff' },
};

/** A broken lump with flat faces. */
function lump(g: G, x: number, y: number, r: number, seed: number, light: string, dark: string): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + hash(seed, i) * 0.6;
    const k = r * (0.72 + hash(i, seed) * 0.4);
    pts.push([x + Math.cos(a) * k, y + Math.sin(a) * k * 0.82]);
  }
  g.fillStyle = dark;
  g.beginPath();
  pts.forEach((p) => g.lineTo(...p));
  g.fill();
  // The faces turned to the sun.
  g.fillStyle = light;
  g.beginPath();
  for (const i of [3, 4, 5, 6]) g.lineTo(...pts[i]);
  g.lineTo(x + r * 0.15, y + r * 0.1);
  g.fill();
}

/** What lies flat on the ground: warnings, puddles and what a slide leaves behind. */
export function drawWildGround(g: G, kind: WildKind | undefined, t: number): void {
  if (!kind) return;
  const from = mountainAt(kind);
  for (const s of wild.slides) {
    const f = Math.min(s.len, front(s));
    g.save();
    g.translate(from.x, from.y);
    g.rotate(s.a);
    if (f <= 0) {
      // Arrows running down the lane show where it will go.
      const k = 0.5 + Math.sin(t * 9) * 0.2;
      g.fillStyle = kind === 'rainbow' ? 'rgba(255,255,255,0.12)' : `rgba(255,60,30,${0.2 * k + 0.06})`;
      g.fillRect(60, -s.w / 2, s.len - 60, s.w);
      g.strokeStyle = kind === 'rainbow' ? rainbow(t * 200) : `rgba(255,220,90,${k})`;
      g.lineWidth = 9;
      g.lineJoin = 'round';
      for (let x = 90 + ((t * 160) % 90); x < s.len - 20; x += 90) {
        g.beginPath();
        g.moveTo(x - 20, -34);
        g.lineTo(x + 8, 0);
        g.lineTo(x - 20, 34);
        g.stroke();
      }
    } else {
      const rest = Math.max(0, front(s) - s.len) / s.v;
      g.globalAlpha = Math.max(0, Math.min(1, (SETTLE - rest) / 1.6));
      if (kind === 'rainbow') {
        for (let i = 0; i < 7; i++) {
          g.fillStyle = `hsla(${i * 50},95%,60%,0.75)`;
          g.fillRect(30, -s.w / 2 + (i * s.w) / 7, f - 30, s.w / 7 + 0.5);
        }
      } else {
        const L = LOOKS[kind];
        const bed = new Path2D();
        const edge = (x: number, side: number) => side * (s.w / 2 - 14 + Math.sin(x * 0.05 + side) * 9 + hash(Math.round(x), side) * 10);
        bed.moveTo(30, -s.w * 0.28);
        for (let x = 60; x < f; x += 20) bed.lineTo(x, edge(x, -1));
        bed.quadraticCurveTo(f + 34, 0, Math.max(60, f - 10), edge(f, 1));
        for (let x = f - 20; x > 50; x -= 20) bed.lineTo(x, edge(Math.round(x / 20) * 20, 1));
        bed.lineTo(30, s.w * 0.28);
        bed.closePath();
        g.lineJoin = 'round';
        g.lineWidth = 12;
        g.strokeStyle = kind === 'dirt' ? 'rgba(60,34,14,0.35)' : 'rgba(120,150,175,0.28)';
        g.stroke(bed);
        g.fillStyle = fillOf(g, L.mat, 0, 0, 150, L.tint);
        g.fill(bed);
        for (let x = 60; x < f; x += 34) for (const side of [-1, 1]) puff(g, x, edge(x, side) * 0.96, 26 + hash(x, side) * 14, L.mist, 0.55);
        g.rotate(-s.a);
        for (let i = 0; i < s.len / 11; i++) {
          const x = 50 + hash(i, 1) * (s.len - 60);
          if (x > f - 20) continue;
          const p = (hash(i, 2) - 0.5) * (s.w - 40);
          const r = 5 + hash(i, 3) * 12;
          const cx = Math.cos(s.a) * x - Math.sin(s.a) * p;
          const cy = Math.sin(s.a) * x + Math.cos(s.a) * p;
          puff(g, cx + 3, cy + r * 0.4, r * 1.5, '#0a0806', 0.35);
          lump(g, cx, cy, r, i, L.rock, L.dark);
        }
      }
    }
    g.restore();
  }

  for (const b of wild.bombs) {
    if (b.t < FALL) {
      const k = b.t / FALL;
      const col = b.star ? rainbow(b.hue) : '#ff4a18';
      glow(g, b.x, b.y, BLAST * (0.7 + k * 0.9), col, 0.3 + k * 0.4);
      g.strokeStyle = b.star ? col : `rgba(255,225,120,${0.5 + k * 0.5})`;
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(b.x, b.y, BLAST, BLAST * 0.62, 0, 0, Math.PI * 2);
      g.moveTo(b.x + BLAST * (1 - k), b.y);
      g.ellipse(b.x, b.y, BLAST * (1 - k), BLAST * 0.62 * (1 - k), 0, 0, Math.PI * 2);
      g.stroke();
    } else if (!b.star) {
      const u = (b.t - FALL) / PUDDLE;
      const s = 0.85 * Math.min(1, (b.t - FALL) * 6);
      g.save();
      g.globalAlpha = Math.min(1, (1 - u) * 2.5);
      glow(g, b.x, b.y, 80, '#ff6a18', 0.6 * (1 - u));
      g.translate(b.x, b.y);
      g.scale(s, s * 0.62);
      g.rotate(b.hue);
      const pool = outline([[-50, 0], [-34, -30], [2, -40], [36, -26], [54, 4], [28, 32], [-8, 38], [-40, 26]]);
      solid(g, pool, fillOf(g, 'rock', 0, 0, 60, '#2c2020'), 5);
      g.scale(0.8, 0.8);
      g.fillStyle = fillOf(g, 'lava', 0, 0, 60);
      g.fill(pool);
      puff(g, 0, 0, 58, '#ff7a1c', 0.75);
      puff(g, -6, -4, 30, '#ffd860', 0.7);
      g.fillStyle = `rgba(30,14,12,${u * 0.8})`;
      g.fill(pool);
      g.restore();
    }
  }
}

/** What is in the air: lava blobs, falling stars, splashes and the tumbling front of a slide. */
export function drawWildAir(g: G, kind: WildKind | undefined, t: number): void {
  if (!kind) return;
  const from = mountainAt(kind);
  for (const s of wild.slides) {
    if (s.t < 0) continue;
    const f = front(s);
    if (f > s.len + 260) continue;
    const L = LOOKS[kind];
    const fade = f > s.len ? 1 - (f - s.len) / 260 : 1;
    const peak = kind === 'dirt' ? 170 : 280;
    for (let i = 0; i < 64; i++) {
      const back = hash(i, 4) ** 1.6 * 190;
      const x = Math.min(s.len, f) - back;
      const p = (hash(i, 5) - 0.5) * s.w * 0.95;
      const hop = Math.abs(Math.sin(t * (5 + hash(i, 6) * 5) + i)) * 26 * fade;
      let cx: number;
      let cy: number;
      if (x < 40) {
        // Still coming down the mountainside.
        const u = Math.max(0, Math.min(1, 1 + (x - 40) / (TUMBLE * s.v + 40)));
        cx = from.x + (Math.cos(s.a) * 40 - Math.sin(s.a) * p) * u;
        cy = from.y - peak * (1 - u) + (Math.sin(s.a) * 40 + Math.cos(s.a) * p * 0.6) * u;
      } else {
        cx = from.x + Math.cos(s.a) * x - Math.sin(s.a) * p;
        cy = from.y + Math.sin(s.a) * x + Math.cos(s.a) * p;
      }
      const r = 9 + hash(i, 7) * 16;
      if (kind === 'rainbow') {
        glow(g, cx, cy - hop, r * 1.7, rainbow(i * 24 + t * 200), 0.7 * fade);
        continue;
      }
      if (i % 3) puff(g, cx, cy - hop - 8, r * 2.7, i % 2 ? L.mist : L.dark, 0.55 * fade);
      else lump(g, cx, cy - hop, r, i + Math.floor(t * 9), L.rock, L.dark);
    }
  }
  const mouth = { x: from.x, y: from.y - 262 };
  for (const b of wild.bombs) {
    if (b.t < FALL) {
      const u = b.t / FALL;
      const pos = (k: number) =>
        b.star ? { x: b.x + (1 - k) * 260, y: b.y - (1 - k) * 620 } : { x: mouth.x + (b.x - mouth.x) * k, y: mouth.y + (b.y - mouth.y) * k - Math.sin(k * Math.PI) * 330 };
      for (let i = 9; i >= 0; i--) {
        const q = pos(Math.max(0, u - i * 0.018));
        glow(g, q.x, q.y, 27 - i * 2, b.star ? rainbow(b.hue + i * 30) : i > 5 ? '#c8330c' : '#ff7a20', 0.75 - i * 0.06);
      }
      const q = pos(u);
      if (b.star) glow(g, q.x, q.y, 13, '#ffffff', 1);
      else {
        g.save();
        g.translate(q.x, q.y);
        g.rotate(t * 5 + b.hue);
        const rock = outline([[-15, 0], [-9, -12], [5, -14], [15, -3], [10, 11], [-6, 13]]);
        solid(g, rock, fillOf(g, 'lava', 0, 0, 34), 5, 0.3);
        g.restore();
      }
    } else {
      const k = (b.t - FALL) / 0.7;
      if (k > 1) continue;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + b.hue;
        const r = k * (50 + hash(i, b.hue) * 60);
        glow(g, b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.6 - Math.sin(k * Math.PI) * 55, 15 * (1 - k) + 4, b.star ? rainbow(b.hue + i * 26) : i % 2 ? '#ff8a28' : '#ffd060', 1 - k);
      }
    }
  }
}

/** Screen light: rainbow bands while the crystal is at work. */
export function drawWildLight(g: G, kind: WildKind | undefined, w: number, h: number, t: number): void {
  if (kind !== 'rainbow' || wild.phase !== 2) return;
  const power = Math.min(1, wild.t * 2, (GO - wild.t) * 1.5);
  for (let i = 0; i < 9; i++) glow(g, (((i * 0.137 + t * 0.12) % 1.2) - 0.1) * w, h * (0.5 + Math.sin(t * 0.9 + i * 2) * 0.45), Math.max(w, h) * 0.32, rainbow(i * 40 + t * 60), 0.2 * power);
}
