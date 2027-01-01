// Plain, flat cartoon drawing shared by the ROG games: one-color shapes with a dark outline, simple
// trees and rocks, glows and puffs, all for a 2D canvas.

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

const INK = '#1d2a1a';

/** What a thing is made of, which only decides its color when none is given. */
const COLORS = {
  grass: '#7cc95a', dirt: '#a8703f', mud: '#8a6238', sand: '#f0d494', rock: '#8d8a94', stone: '#a7a39a', concrete: '#c4c4c8',
  snow: '#f4f9ff', ice: '#bfe3f5', wood: '#a8703f', metal: '#a9b4c0', leather: '#9a6238', cloth: '#d8504a', lava: '#ff6a1a',
  moon: '#b9b9c4', leaves: '#4fa04a', gold: '#ffcf3a',
};
export type Material = keyof typeof COLORS;

let probe: Ctx | null = null;
/** Any CSS color as numbers. */
const rgb = (c: string): Rgb => {
  if (c.length !== 7 || c[0] !== '#') {
    probe ??= document.createElement('canvas').getContext('2d')!;
    probe.fillStyle = '#888888';
    probe.fillStyle = c;
    c = probe.fillStyle as string;
    if (c[0] !== '#') return (c.match(/[\d.]+/g) ?? ['136', '136', '136']).slice(0, 3).map(Number) as Rgb;
  }
  return [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) as Rgb;
};
/** Blends two #rrggbb colors; t = 0 is all `a`. */
export function blend(a: string, b: string, t: number): string {
  const p = rgb(a);
  const q = rgb(b);
  return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('');
}


/** A color with some see-through. */
export const rgba = (color: string, a: number): string => `rgba(${rgb(color).join(',')},${a})`;

/** The flat color of a material. */
export const fillOf = (kind: Material, color?: string): string => color ?? COLORS[kind];

// ---- light and shadow ----

/** The shadow something casts on the ground. */
export function shadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, dark = 0.5) {
  ctx.fillStyle = `rgba(0,0,0,${dark * 0.45})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

const blobs = new Map<string, HTMLCanvasElement>();
/** A soft round blob of one color, for shadows, glows, smoke and dust. */
function blob(color: string): HTMLCanvasElement {
  let c = blobs.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (let i = 0; i <= 8; i++) r.addColorStop(i / 8, `rgba(0,0,0,${(1 - i / 8) ** 1.7})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, 64, 64);
  if (blobs.size > 80) blobs.clear();
  blobs.set(color, c);
  return c;
}
/** Light that adds up: fire, lamps, lasers. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, power = 0.8) {
  const a = ctx.globalAlpha;
  const op = ctx.globalCompositeOperation;
  ctx.globalAlpha = a * power;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(blob(color), x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = op;
  ctx.globalAlpha = a;
}
/** Smoke, dust, mist: a soft puff. */
export function puff(ctx: Ctx, x: number, y: number, r: number, color: string, alpha: number) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.drawImage(blob(color), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = a;
}

// ---- shapes ----

/** Fills a shape with one color and draws a dark line around it. */
export function solid(ctx: Ctx, path: Path2D, fill: string | CanvasGradient, line = 2, ink = INK) {
  ctx.fillStyle = fill;
  ctx.fill(path);
  if (line <= 0) return;
  ctx.strokeStyle = ink;
  ctx.lineWidth = line;
  ctx.lineJoin = 'round';
  ctx.stroke(path);
}

type Pt = [x: number, y: number];
/** A tapering arm, leg, neck or tail through some points, `w` thick at each one. */
export function tube(pts: Pt[], w: number[]): Path2D {
  // smooth the bends first
  const P: Pt[] = [];
  const Wd: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      P.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
      Wd.push(w[i] + (w[i + 1] - w[i]) * t);
    }
  }
  P.push(pts[pts.length - 1]);
  Wd.push(w[w.length - 1]);
  const L: Pt[] = [];
  const R: Pt[] = [];
  const dir = (i: number) => {
    const a = P[Math.max(0, i - 1)];
    const b = P[Math.min(P.length - 1, i + 1)];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  };
  P.forEach((p, i) => {
    const a = dir(i);
    const h = Wd[i] / 2;
    L.push([p[0] + Math.sin(a) * h, p[1] - Math.cos(a) * h]);
    R.push([p[0] - Math.sin(a) * h, p[1] + Math.cos(a) * h]);
  });
  const path = new Path2D();
  L.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
  const e = P.length - 1;
  path.arc(P[e][0], P[e][1], Wd[e] / 2, dir(e) - Math.PI / 2, dir(e) + Math.PI / 2);
  R.reverse().forEach((q) => path.lineTo(q[0], q[1]));
  path.arc(P[0][0], P[0][1], Wd[0] / 2, dir(0) + Math.PI / 2, dir(0) + Math.PI * 1.5);
  path.closePath();
  return path;
}
/** A smooth closed outline through some points. */
export function outline(pts: Pt[]): Path2D {
  const p = new Path2D();
  const n = pts.length;
  const mid = (i: number): Pt => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  p.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) p.quadraticCurveTo(pts[i][0], pts[i][1], ...mid(i));
  p.closePath();
  return p;
}

/** A rock: a grey lump with a light top. */
export function boulder(ctx: Ctx, x: number, y: number, rx: number, ry: number, color = COLORS.stone) {
  ctx.fillStyle = color;
  ctx.strokeStyle = blend(color, '#000000', 0.45);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = blend(color, '#ffffff', 0.35);
  ctx.beginPath();
  ctx.ellipse(x - rx * 0.2, y - ry * 0.35, rx * 0.45, ry * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
}

export type TreeKind = 'broad' | 'pine' | 'snowpine' | 'palm';
/** A tree standing on (x, y), h tall. `haze` blends it into `hazeColor` when it is far away. */
export function tree(ctx: Ctx, x: number, y: number, h: number, kind: TreeKind = 'broad', haze = 0, hazeColor = '#b9c4b0') {
  const c = (color: string) => (haze ? blend(color, hazeColor, haze) : color);
  const disc = (dx: number, dy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + dx * h, y - dy * h, r * h, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = c('#7a4a22');
  if (kind === 'palm') {
    ctx.strokeStyle = c('#a1784f');
    ctx.lineWidth = h * 0.085;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 0.02 * h, y - 0.45 * h, x + 0.11 * h, y - 0.78 * h);
    ctx.stroke();
    ctx.strokeStyle = c('#7d5636');
    ctx.lineWidth = h * 0.014;
    ctx.beginPath();
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      const px = x + (0.04 * t * (1 - t) + 0.11 * t * t) * h;
      const py = y - (0.9 * t * (1 - t) + 0.78 * t * t) * h;
      ctx.moveTo(px - 0.04 * h, py);
      ctx.lineTo(px + 0.04 * h, py);
    }
    ctx.stroke();
    ctx.lineCap = 'round';
    ctx.lineWidth = h * 0.07;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (0.02 + i * 0.192);
      ctx.strokeStyle = c(i % 2 ? '#43a047' : '#66bb6a');
      ctx.beginPath();
      ctx.moveTo(x + 0.11 * h, y - 0.78 * h);
      ctx.quadraticCurveTo(x + (0.11 + Math.cos(a) * 0.22) * h, y - (0.86 + Math.sin(a) * 0.14) * h, x + (0.11 + Math.cos(a) * 0.4) * h, y - (0.66 + Math.sin(a) * 0.2) * h);
      ctx.stroke();
    }
    return;
  }
  ctx.fillRect(x - 0.04 * h, y - 0.34 * h, 0.08 * h, 0.34 * h);
  if (kind === 'broad') {
    disc(-0.17, 0.5, 0.17, c('#2a8a34'));
    disc(0.17, 0.5, 0.17, c('#2a8a34'));
    disc(0, 0.66, 0.24, c('#2a8a34'));
    disc(-0.06, 0.73, 0.13, c('#3aa344'));
    return;
  }
  for (const [w, lo, hi] of [[0.27, 0.2, 0.58], [0.21, 0.42, 0.78], [0.15, 0.64, 1]]) {
    ctx.fillStyle = c('#1f7a4c');
    ctx.beginPath();
    ctx.moveTo(x, y - hi * h);
    ctx.lineTo(x + w * h, y - lo * h);
    ctx.lineTo(x - w * h, y - lo * h);
    ctx.fill();
    if (kind !== 'snowpine') continue;
    ctx.fillStyle = c('#ffffff');
    ctx.beginPath();
    ctx.moveTo(x, y - hi * h);
    ctx.lineTo(x + w * 0.42 * h, y - (hi - (hi - lo) * 0.42) * h);
    ctx.lineTo(x - w * 0.42 * h, y - (hi - (hi - lo) * 0.42) * h);
    ctx.fill();
  }
}

/** A flame with its foot near (x, y). */
export function fire(ctx: Ctx, x: number, y: number, r: number, t: number) {
  const lick = Math.sin(t * 11) * 0.18;
  for (const [k, color] of [[1, '#ff5a1f'], [0.66, '#ffb02e'], [0.34, '#fff2a8']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6 * k, y + r * 0.4);
    ctx.quadraticCurveTo(x - r * 0.75 * k, y - r * 0.4 * k, x + r * lick * k, y + r * 0.4 - r * 1.9 * k);
    ctx.quadraticCurveTo(x + r * 0.75 * k, y - r * 0.4 * k, x + r * 0.6 * k, y + r * 0.4);
    ctx.quadraticCurveTo(x, y + r * 0.9 * k, x - r * 0.6 * k, y + r * 0.4);
    ctx.fill();
  }
}

/** A cartoon eye: white, a colored ring and a black middle. */
export function eyeball(ctx: Ctx, x: number, y: number, r: number, iris = '#6b4a1e', slit = false) {
  for (const [k, color] of [[1.25, INK], [1, '#ffffff'], [0.72, iris], [0.4, '#101010']] as const) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, slit && k === 0.4 ? r * 0.16 : r * k, slit && k === 0.4 ? r * 0.66 : r * k, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draws an emoji centred on (x, y). */
export function icon(ctx: Ctx, e: string, x: number, y: number, size: number) {
  ctx.save();
  ctx.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, x, y);
  ctx.restore();
}
