import { blend, fillOf, outline, puff, shadow, solid } from '../../../shared/real';
import { icon, write } from '../../../shared/icons';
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
    // a glazed cake stand
    const plate = new Path2D();
    plate.ellipse(w / 2, plateY, unit * 0.46, unit * 0.07, 0, 0, Math.PI * 2);
    shadow(ctx, w / 2, plateY + unit * 0.075, unit * 0.46, unit * 0.07, 0.6);
    const foot = outline([[w / 2 - unit * 0.05, plateY + unit * 0.02], [w / 2 + unit * 0.05, plateY + unit * 0.02], [w / 2 + unit * 0.06, plateY + unit * 0.08], [w / 2 + unit * 0.16, plateY + unit * 0.125], [w / 2 - unit * 0.16, plateY + unit * 0.125], [w / 2 - unit * 0.06, plateY + unit * 0.08]]);
    solid(ctx, foot, '#dfe3e4', unit * 0.03, 0.35);
    ctx.save();
    ctx.translate(0, unit * 0.014);
    solid(ctx, plate, '#b9c0c4', unit * 0.02, 0.2);
    ctx.restore();
    solid(ctx, plate, '#f4f3ef', unit * 0.022, 0.35);
    ctx.strokeStyle = 'rgba(176,140,60,0.8)';
    ctx.lineWidth = Math.max(1, unit * 0.005);
    ctx.beginPath();
    ctx.ellipse(w / 2, plateY, unit * 0.43, unit * 0.06, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (n) shadow(ctx, w / 2, plateY, unit * 0.4, unit * 0.055, 0.55);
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
    const side = new Path2D();
    side.ellipse(cx, b.y + b.h, b.w / 2, b.ry, 0, 0, Math.PI);
    side.lineTo(b.x, b.y);
    side.lineTo(b.x + b.w, b.y);
    side.closePath();
    const top = new Path2D();
    top.ellipse(cx, b.y, b.w / 2, b.ry, 0, 0, Math.PI * 2);
    // sponge, with its crumb and tiny holes
    solid(ctx, side, fillOf(ctx, 'sand', 0, 0, unit * 0.16, col), b.h * 0.2, 0.12);
    ctx.save();
    ctx.clip(side);
    for (let k = 0; k < 70; k++) {
      const x = b.x + ((k * 61.8) % 100) * 0.01 * b.w;
      const y = b.y + ((k * 38.2 + i * 17) % 100) * 0.0125 * b.h;
      ctx.fillStyle = k % 3 ? 'rgba(60,26,8,0.28)' : 'rgba(255,244,214,0.4)';
      ctx.beginPath();
      ctx.ellipse(x, y, unit * (0.002 + (k % 4) * 0.0012), unit * 0.0022, 0, 0, 7);
      ctx.fill();
    }
    // browned edges where it touched the tin
    const crust = ctx.createLinearGradient(0, b.y, 0, b.y + b.h + b.ry);
    crust.addColorStop(0, 'rgba(110,52,14,0.4)');
    crust.addColorStop(0.16, 'rgba(110,52,14,0)');
    crust.addColorStop(0.84, 'rgba(110,52,14,0)');
    crust.addColorStop(1, 'rgba(110,52,14,0.5)');
    ctx.fillStyle = crust;
    ctx.fillRect(b.x, b.y, b.w, b.h + b.ry);
    // cream filling, following the curve
    for (const [dy, fat, c2] of [[0.03, 0.12, 'rgba(60,26,8,0.35)'], [0, 0.11, blend(FLAVORS[l.f].color, '#fffaf0', 0.82)]] as const) {
      ctx.strokeStyle = c2;
      ctx.lineWidth = b.h * fat;
      ctx.beginPath();
      ctx.ellipse(cx, b.y + b.h * (0.5 + dy), b.w / 2, b.ry, 0, 0, Math.PI);
      ctx.stroke();
    }
    // the round side turns away from the light
    const round = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
    round.addColorStop(0, 'rgba(40,14,6,0.32)');
    round.addColorStop(0.28, 'rgba(255,244,220,0.16)');
    round.addColorStop(0.6, 'rgba(40,14,6,0.05)');
    round.addColorStop(1, 'rgba(40,14,6,0.6)');
    ctx.fillStyle = round;
    ctx.fillRect(b.x, b.y, b.w, b.h + b.ry);
    ctx.restore();
    if (frost) {
      // thick icing running down the side
      const drip = new Path2D();
      drip.moveTo(b.x - unit * 0.004, b.y);
      const drips = 9;
      const edge = (x: number) => Math.sqrt(Math.max(0, 1 - ((x - cx) / (b.w / 2)) ** 2)) * b.ry;
      for (let k = 0; k < drips; k++) {
        const x0 = b.x + (b.w * k) / drips;
        const x1 = b.x + (b.w * (k + 1)) / drips;
        const xm = (x0 + x1) / 2;
        const len = b.h * (0.16 + 0.42 * Math.abs(Math.sin(k * 2.3 + i)));
        const y1 = b.y + edge(x1) + b.h * 0.08;
        drip.bezierCurveTo(x0 + (x1 - x0) * 0.12, b.y + edge(xm) + len * 1.25, x1 - (x1 - x0) * 0.12, b.y + edge(xm) + len * 1.25, x1, y1);
      }
      drip.lineTo(b.x + b.w + unit * 0.004, b.y);
      drip.closePath();
      ctx.save();
      ctx.translate(unit * 0.004, unit * 0.01);
      ctx.fillStyle = 'rgba(50,20,10,0.35)';
      ctx.fill(drip);
      ctx.restore();
      solid(ctx, drip, frost, unit * 0.018, 0.35);
      ctx.save();
      ctx.clip(drip);
      ctx.fillStyle = round;
      ctx.globalAlpha = 0.7;
      ctx.fillRect(b.x, b.y, b.w, b.h * 1.4);
      ctx.restore();
    }
    solid(ctx, top, frost ? fillOf(ctx, 'snow', 0, 0, unit * 0.4, frost) : fillOf(ctx, 'sand', 0, 0, unit * 0.2, blend(col, '#7a3a10', 0.18)), unit * 0.012, 0.3);
    if (frost) {
      ctx.save();
      ctx.clip(top);
      // swirls left by the knife
      ctx.lineWidth = unit * 0.006;
      for (let k = 1; k < 6; k++)
        for (const [o, c2] of [[0, 'rgba(40,14,20,0.16)'], [unit * 0.004, 'rgba(255,255,255,0.42)']] as const) {
          ctx.strokeStyle = c2;
          ctx.beginPath();
          ctx.ellipse(cx, b.y + o, (b.w / 2) * k * 0.18, b.ry * k * 0.18, 0, k, k + 4.4);
          ctx.stroke();
        }
      puff(ctx, cx - b.w * 0.2, b.y - b.ry * 0.3, b.w * 0.22, '#ffffff', 0.45);
      ctx.restore();
      // piped rosettes round the rim, back ones first
      const many = Math.round(b.w / (unit * 0.055));
      const pip = [...Array(many)].map((_, k) => ((k + 0.5) / many) * Math.PI * 2).sort((p, q) => Math.sin(p) - Math.sin(q));
      for (const a of pip) {
        const x = cx + Math.cos(a) * b.w * 0.465;
        const y = b.y + Math.sin(a) * b.ry * 0.86;
        const r = unit * 0.021;
        shadow(ctx, x + r * 0.2, y + r * 0.4, r * 1.2, r * 0.7, 0.4);
        solid(ctx, outline([[x - r, y + r * 0.3], [x - r * 0.75, y - r * 0.5], [x, y - r * 1.5], [x + r * 0.75, y - r * 0.5], [x + r, y + r * 0.3], [x, y + r * 0.8]]), blend(frost, '#ffffff', 0.18), r * 0.45, 0.35);
      }
    }
  });
  // toppings
  const size = unit * 0.075;
  for (const [t, x, y] of cake.tops) {
    const px = w / 2 + x * unit;
    const py = plateY + y * unit;
    shadow(ctx, px + size * 0.08, py + size * 0.34, size * 0.5, size * 0.22, 0.6);
    icon(ctx, TOPPINGS[t] ?? '⭐', px, py, size);
  }
  if (!n && !opts.ghost) {
    ctx.fillStyle = 'rgba(80,40,40,0.5)';
    ctx.font = `600 ${unit * 0.07}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    write(ctx, 'No cake 😢', w / 2, plateY - unit * 0.12);
  }
}
