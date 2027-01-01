import type { Stage } from '../../../shared/levels';
// What a cake is, how the judge scores it, and how to draw it.
// Everything the judge cares about comes from the bake-off's seed, so every device in a room
// gets the same judge, the same recipes and the same oven, and works out the same scores.

/** One contest to win. */
export interface Contest extends Stage {
  /** Seconds for the whole bake. */
  secs: number;
  /** Tallest cake allowed. */
  layers: number;
  /** Points that open the next contest. */
  goal: number;
  /** Ingredients in each layer. */
  steps: number;
  /** How long the oven takes to go from raw to black, in milliseconds, and how wide the golden zone is (1 is normal). */
  bake: number;
  zone: number;
  /** The judge says it once: you have to remember it. */
  secret?: boolean;
}

export const CONTESTS: Contest[] = [
  { name: 'School fair', note: 'Score 90 points with your first cake.', secs: 100, layers: 3, goal: 90, steps: 4, bake: 4200, zone: 1 },
  { name: 'Birthday party', note: 'They want a tall one. 120 points.', secs: 100, layers: 3, goal: 120, steps: 4, bake: 4200, zone: 1 },
  { name: 'Four floors', note: 'Now you can stack 4 layers.', secs: 125, layers: 4, goal: 155, steps: 4, bake: 4200, zone: 1 },
  { name: 'Hot oven', note: 'It bakes much faster. Watch the bar!', secs: 115, layers: 4, goal: 160, steps: 4, bake: 2800, zone: 1.15 },
  { name: 'Secret wish', note: 'The judge tells you only once. Remember it!', secs: 125, layers: 4, goal: 175, steps: 4, bake: 4000, zone: 1, secret: true },
  { name: 'Grandma’s recipe', note: '5 ingredients in every layer.', secs: 140, layers: 4, goal: 185, steps: 5, bake: 3800, zone: 0.95 },
  { name: 'Wedding cake', note: '5 layers tall. 220 points.', secs: 155, layers: 5, goal: 220, steps: 5, bake: 3800, zone: 0.95 },
  { name: 'Tiny golden zone', note: 'Only a perfect bake will do.', secs: 150, layers: 5, goal: 225, steps: 5, bake: 4400, zone: 0.65 },
  { name: 'Royal palace', note: 'A secret wish, 6 ingredients and a hot oven.', secs: 165, layers: 5, goal: 240, steps: 6, bake: 3000, zone: 1, secret: true },
  { name: 'World bake-off', note: '6 layers. Make it the best cake ever.', secs: 190, layers: 6, goal: 290, steps: 6, bake: 3300, zone: 0.9 },
];

/** The contest being baked for. */
export let CONTEST = CONTESTS[0];
export let TIME_LIMIT = CONTEST.secs;
export let MAX_LAYERS = CONTEST.layers;
/** Switches to a contest (a number from another device is made safe first) and says which one it is. */
export function setContest(i: number): number {
  const n = Math.max(0, Math.min(CONTESTS.length - 1, Math.floor(Number(i) || 0)));
  CONTEST = CONTESTS[n];
  TIME_LIMIT = CONTEST.secs;
  MAX_LAYERS = CONTEST.layers;
  return n;
}
export const MAX_TOPPINGS = 40;
export const STIRS = 10;

export const FLAVORS = [
  { name: 'Vanilla', emoji: '🍦', color: '#f3dca0' },
  { name: 'Chocolate', emoji: '🍫', color: '#7a4428' },
  { name: 'Strawberry', emoji: '🍓', color: '#f59ac0' },
  { name: 'Lemon', emoji: '🍋', color: '#f6e16a' },
] as const;

export const FROSTINGS = [
  { name: 'White', color: '#fffaf2' },
  { name: 'Pink', color: '#ff8fc4' },
  { name: 'Chocolate', color: '#5a2f1a' },
  { name: 'Blue', color: '#7ec8ff' },
  { name: 'Mint', color: '#8fe3b8' },
  { name: 'Purple', color: '#b98cff' },
] as const;

export const TOPPINGS = ['🍓', '🍒', '🫐', '🍫', '🍬', '🌸', '⭐', '🍪'] as const;
export const TOPPING_NAMES = ['strawberries', 'cherries', 'blueberries', 'chocolates', 'candies', 'flowers', 'stars', 'cookies'];

export const INGREDIENTS = [
  { emoji: '🥚', name: 'Eggs' },
  { emoji: '🌾', name: 'Flour' },
  { emoji: '🧈', name: 'Butter' },
  { emoji: '🍚', name: 'Sugar' },
  { emoji: '🥛', name: 'Milk' },
  { emoji: '🍯', name: 'Honey' },
] as const;

export interface Layer {
  /** index into FLAVORS */
  f: number;
  /** wrong ingredient taps while mixing */
  m: number;
  /** where the oven bar was when it came out, 0 (raw) to 1 (black) */
  b: number;
}

export interface Cake {
  layers: Layer[];
  /** index into FROSTINGS, or -1 for none */
  frost: number;
  /** [topping index, x, y]: x from the middle and y from the plate, in cake units (see layerBoxes) */
  tops: [number, number, number][];
  /** seconds left on the clock when served (0 if time ran out) */
  left: number;
}

export const emptyCake = (): Cake => ({ layers: [], frost: -1, tops: [], left: 0 });

export interface Wish {
  flavor: number;
  frost: number;
  top: number;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What the judge wants today. */
export function wishFor(seed: number): Wish {
  const r = rng(seed ^ 0x51ed);
  return {
    flavor: Math.floor(r() * FLAVORS.length),
    frost: Math.floor(r() * FROSTINGS.length),
    top: Math.floor(r() * TOPPINGS.length),
  };
}

/** The ingredients to add for a layer, in order, and how the 6 buttons are laid out. */
export function recipeFor(seed: number, layer: number) {
  const r = rng(seed * 31 + layer * 977 + 7);
  const shuffle = (a: number[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const all = INGREDIENTS.map((_, i) => i);
  return { order: shuffle(all.slice()).slice(0, CONTEST.steps), buttons: shuffle(all.slice()) };
}

/** The golden zone on the oven bar for a layer: centre and half-width. Higher layers are trickier. */
export function ovenFor(seed: number, layer: number) {
  const r = rng(seed * 17 + layer * 131 + 3);
  return { c: 0.45 + r() * 0.3, w: ([0.08, 0.065, 0.05][layer] ?? 0.05) * CONTEST.zone };
}

export type Doneness = 'raw' | 'light' | 'golden' | 'perfect' | 'dark' | 'burnt';

export function doneness(seed: number, i: number, b: number): Doneness {
  const { c, w } = ovenFor(seed, i);
  const d = b - c;
  if (Math.abs(d) <= w * 0.35) return 'perfect';
  if (Math.abs(d) <= w) return 'golden';
  if (d < 0) return d < -w - 0.15 ? 'raw' : 'light';
  return d > w + 0.15 ? 'burnt' : 'dark';
}

const BAKE_PTS: Record<Doneness, number> = { perfect: 20, golden: 15, light: 6, dark: 6, raw: 0, burnt: 0 };

export interface Score {
  total: number;
  parts: [string, number][];
}

export function scoreCake(cake: Cake, seed: number): Score {
  const wish = wishFor(seed);
  const parts: [string, number][] = [];
  if (!cake.layers.length) return { total: 0, parts: [['No cake!', 0]] };
  let layers = 0,
    mix = 0,
    bake = 0,
    flavor = 0;
  cake.layers.forEach((l, i) => {
    layers += 10;
    mix += Math.max(0, 10 - 3 * l.m);
    bake += BAKE_PTS[doneness(seed, i, l.b)];
    if (l.f === wish.flavor) flavor += 5;
  });
  parts.push([`${cake.layers.length} layer${cake.layers.length > 1 ? 's' : ''}`, layers]);
  parts.push(['Mixing', mix]);
  parts.push(['Baking', bake]);
  if (flavor) parts.push([`${FLAVORS[wish.flavor].name} flavor`, flavor]);
  if (cake.frost >= 0) parts.push([cake.frost === wish.frost ? `${FROSTINGS[cake.frost].name} frosting ❤️` : 'Frosting', cake.frost === wish.frost ? 15 : 5]);
  if (cake.tops.length) {
    const kinds = new Set(cake.tops.map(t => t[0])).size;
    const fav = cake.tops.filter(t => t[0] === wish.top).length;
    parts.push(['Toppings', Math.min(cake.tops.length, 25) + kinds * 3]);
    if (fav) parts.push([`Judge's ${TOPPINGS[wish.top]}`, Math.min(fav, 5) * 2]);
  }
  if (cake.left > 0) parts.push(['Speed', Math.round(cake.left / 3)]);
  return { total: parts.reduce((s, [, p]) => s + p, 0), parts };
}

// ---- drawing ----

function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

export function layerColor(seed: number, i: number, l: Layer) {
  const base = FLAVORS[l.f].color;
  switch (doneness(seed, i, l.b)) {
    case 'raw':
      return mix(base, '#ffffff', 0.55);
    case 'light':
      return mix(base, '#ffffff', 0.25);
    case 'dark':
      return mix(base, '#3a1a0a', 0.35);
    case 'burnt':
      return '#2b1a12';
    default:
      return base;
  }
}

/** Where each layer sits in a w x h drawing: bottom layer first. */
export function layerBoxes(w: number, h: number, n: number) {
  const unit = Math.min(w, h * 1.1);
  // up to three layers fill the stand; taller cakes get thinner, narrower steps
  const tall = Math.max(3, n);
  const lh = unit * (tall > 3 ? 0.62 / tall : 0.17);
  const plateY = h * 0.86;
  const boxes: { x: number; y: number; w: number; h: number; ry: number }[] = [];
  let bottom = plateY - unit * 0.02;
  for (let i = 0; i < n; i++) {
    const lw = unit * (tall > 3 ? 0.74 - (0.48 * i) / (tall - 1) : [0.72, 0.58, 0.44][i]);
    boxes.push({ x: w / 2 - lw / 2, y: bottom - lh, w: lw, h: lh, ry: lw * 0.12 });
    bottom -= lh;
  }
  return { boxes, plateY, unit };
}

/** The topping spot for a tap at (px, py) in a w x h drawing, or null if it misses the cake. */
export function toppingSpot(cake: Cake, px: number, py: number, w: number, h: number): [number, number] | null {
  const { boxes, plateY, unit } = layerBoxes(w, h, cake.layers.length);
  const pad = unit * 0.02;
  const hit = boxes.some(b => px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - b.ry - pad && py <= b.y + b.h + b.ry);
  return hit ? [(px - w / 2) / unit, (py - plateY) / unit] : null;
}

export function drawCake(ctx: CanvasRenderingContext2D, cake: Cake, seed: number, w: number, h: number, opts: { plate?: boolean; ghost?: number } = {}) {
  const n = cake.layers.length;
  const { boxes, plateY, unit } = layerBoxes(w, h, Math.max(n, opts.ghost ? n + 1 : 0));
  // plate
  if (opts.plate !== false) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.ellipse(w / 2, plateY + unit * 0.035, unit * 0.47, unit * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(w / 2, plateY, unit * 0.46, unit * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d9cfe8';
    ctx.lineWidth = Math.max(1, unit * 0.006);
    ctx.beginPath();
    ctx.ellipse(w / 2, plateY, unit * 0.36, unit * 0.045, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // the layer you're making now, as a dotted outline
  if (opts.ghost && boxes[n]) {
    const b = boxes[n];
    ctx.save();
    ctx.setLineDash([unit * 0.02, unit * 0.02]);
    ctx.strokeStyle = 'rgba(120,70,60,0.45)';
    ctx.lineWidth = Math.max(1.5, unit * 0.008);
    ctx.beginPath();
    ctx.ellipse(b.x + b.w / 2, b.y, b.w / 2, b.ry, 0, Math.PI, 0);
    ctx.lineTo(b.x + b.w, b.y + b.h);
    ctx.ellipse(b.x + b.w / 2, b.y + b.h, b.w / 2, b.ry, 0, 0, Math.PI);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  const frost = cake.frost >= 0 ? FROSTINGS[cake.frost].color : null;
  cake.layers.forEach((l, i) => {
    const b = boxes[i];
    const col = layerColor(seed, i, l);
    const cx = b.x + b.w / 2;
    // side
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, b.y + b.h, b.w / 2, b.ry, 0, 0, Math.PI);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(b.x + b.w, b.y);
    ctx.closePath();
    ctx.fill();
    // shading on the right
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.beginPath();
    ctx.ellipse(cx, b.y + b.h, b.w / 2, b.ry, 0, 0, Math.PI / 2);
    ctx.lineTo(cx + b.w * 0.3, b.y + b.h + b.ry);
    ctx.lineTo(cx + b.w * 0.3, b.y);
    ctx.lineTo(b.x + b.w, b.y);
    ctx.closePath();
    ctx.fill();
    // filling stripe
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(b.x, b.y + b.h * 0.48, b.w, b.h * 0.08);
    if (frost) {
      // drips down the side
      ctx.fillStyle = frost;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      const drips = 7;
      for (let k = 0; k <= drips; k++) {
        const x = b.x + (b.w * k) / drips;
        const len = b.h * (0.25 + 0.35 * Math.abs(Math.sin(k * 2.3 + i)));
        ctx.lineTo(x, b.y + len * 0.4);
        if (k < drips) {
          const xm = x + b.w / drips / 2;
          ctx.quadraticCurveTo(xm, b.y + len + b.ry * 0.6, x + b.w / drips, b.y + len * 0.4);
        }
      }
      ctx.lineTo(b.x + b.w, b.y);
      ctx.closePath();
      ctx.fill();
    }
    // top
    ctx.fillStyle = frost ?? mix(col, '#ffffff', 0.15);
    ctx.beginPath();
    ctx.ellipse(cx, b.y, b.w / 2, b.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (frost) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.ellipse(cx - b.w * 0.15, b.y - b.ry * 0.25, b.w * 0.18, b.ry * 0.3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // toppings
  const size = unit * 0.075;
  ctx.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [t, x, y] of cake.tops) ctx.fillText(TOPPINGS[t] ?? '⭐', w / 2 + x * unit, plateY + y * unit);
  if (!n && !opts.ghost) {
    ctx.fillStyle = 'rgba(80,40,40,0.5)';
    ctx.font = `600 ${unit * 0.07}px system-ui, sans-serif`;
    ctx.fillText('No cake 😢', w / 2, plateY - unit * 0.12);
  }
}
