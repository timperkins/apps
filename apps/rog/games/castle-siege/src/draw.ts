// Drawing on the canvas: the sky, castles, catapults, flying balls and explosions.

import { write } from '../../../shared/icons';
import {
  CROWN,
  EMPTY,
  IRON,
  LAUNCH_Y,
  PLOT_H,
  PLOT_W,
  STONE,
  WOOD,
  colHeight,
  idx,
  launchPoint,
  plotLeft,
  type Castle,
  type Cell,
  type Pt,
  type World,
} from './world';
import { blend, fillOf, finish, glow, outline, puff, shadow, solid, sphere, tube } from '../../../shared/real';

export interface Cam {
  /** World x at the left edge of the screen. */
  x: number;
  /** Pixels per cell. */
  s: number;
  /** Screen y of the ground. */
  ground: number;
}

export const toScreen = (c: Cam, x: number, y: number) => ({ x: (x - c.x) * c.s, y: c.ground - y * c.s });
export const toWorld = (c: Cam, sx: number, sy: number) => ({ x: sx / c.s + c.x, y: (c.ground - sy) / c.s });

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  /** Smoke rises and grows; bits fall. */
  smoke?: boolean;
}

// a few fixed clouds and hills, in world units
const CLOUDS = Array.from({ length: 14 }, (_, i) => ({ x: i * 23 + ((i * 37) % 11), y: 22 + ((i * 13) % 9), w: 5 + ((i * 7) % 5) }));

export function drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Cam | null, t: number) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#4a6f96');
  g.addColorStop(0.5, '#9fb4c0');
  g.addColorStop(1, '#e8d3a6');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  glow(ctx, w * 0.16, h * 0.2, Math.max(w, h) * 0.35, '#ffd79a', 0.6);
  glow(ctx, w * 0.16, h * 0.2, 60, '#fff4d8', 1);
  if (!cam) return;
  // clouds drift slowly
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of CLOUDS) {
    const px = (((c.x + t * 0.4 - cam.x * 0.5) % 320) + 320) % 320;
    const sx = (px - 20) * cam.s * 0.9;
    const sy = cam.ground - c.y * cam.s;
    if (sx < -200 || sx > w + 200) continue;
    const r = c.w * cam.s * 0.35;
    for (let k = 0; k < 9; k++) {
      const px = sx + (((k * 41) % 90) / 30) * r;
      puff(ctx, px, sy + r * 0.25 + ((k * 17) % 9) * 0.05 * r, r * 1.5, '#9aa3ac', 0.28);
      puff(ctx, px - r * 0.2, sy - ((k * 29) % 11) * 0.07 * r, r * 1.35, '#fff3df', 0.42);
    }
  }
  // far hills
  // four ranges, each nearer one darker, with haze between them
  const RANGES = [
    { p: 0.12, base: 13, amp: 6, col: '#a3b0b4', jag: 1 },
    { p: 0.25, base: 8, amp: 4.5, col: '#8a9a92', jag: 0.8 },
    { p: 0.4, base: 5, amp: 2.6, col: '#667a5c', jag: 0.35 },
    { p: 0.6, base: 2.6, amp: 1.6, col: '#48603a', jag: 0.25 },
  ];
  RANGES.forEach((R, k) => {
    ctx.fillStyle = R.col;
    ctx.beginPath();
    ctx.moveTo(0, cam.ground);
    for (let sx = 0; sx <= w + 6; sx += 6) {
      const wx = cam.x * R.p + sx / cam.s + k * 71;
      const n = Math.sin(wx * 0.09) + Math.sin(wx * 0.23 + 1) * 0.5 + (Math.abs(Math.sin(wx * 0.61)) + Math.sin(wx * 1.7) * 0.3 + Math.sin(wx * 4.3) * 0.12) * R.jag * 0.6;
      ctx.lineTo(sx, cam.ground - (R.base + n * R.amp * 0.6) * cam.s);
    }
    ctx.lineTo(w, cam.ground);
    ctx.fill();
    const haze = ctx.createLinearGradient(0, cam.ground - R.base * cam.s, 0, cam.ground);
    haze.addColorStop(0, 'rgba(232,214,176,0)');
    haze.addColorStop(1, `rgba(232,214,176,${0.5 - k * 0.11})`);
    ctx.fillStyle = haze;
    ctx.fillRect(0, cam.ground - R.base * cam.s, w, R.base * cam.s);
  });
}

export function drawGround(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Cam) {
  const ox = -cam.x * cam.s;
  const turf = Math.max(8, cam.s * 0.8);
  ctx.fillStyle = fillOf(ctx, 'dirt', ox, cam.ground, 180);
  ctx.fillRect(0, cam.ground, w, h - cam.ground);
  const deep = ctx.createLinearGradient(0, cam.ground, 0, h);
  deep.addColorStop(0, 'rgba(20,12,6,0.1)');
  deep.addColorStop(1, 'rgba(20,12,6,0.7)');
  ctx.fillStyle = deep;
  ctx.fillRect(0, cam.ground, w, h - cam.ground);
  ctx.fillStyle = fillOf(ctx, 'grass', ox, cam.ground, 110);
  ctx.beginPath();
  ctx.moveTo(0, cam.ground);
  const step = 5;
  const first = -(((cam.x * cam.s) % (step * 40)) + step * 40);
  for (let x = first, k = 0; x < w + step; x += step, k = (k + 1) % 40) {
    ctx.lineTo(x, cam.ground);
    ctx.lineTo(x + step * 0.5 + ((k * 7) % 5) - 2, cam.ground - 3 - ((k * 13) % 6));
  }
  ctx.lineTo(w + step, cam.ground);
  for (let x = w + step; x > -step; x -= step) ctx.lineTo(x, cam.ground + turf * (0.8 + Math.sin(x * 0.4 - ox * 0.4) * 0.12 + Math.sin(x * 0.11 - ox * 0.11) * 0.2));
  ctx.fill();
}

const WOOD_COL = ['#b9824a', '#a46f3b', '#8a5a2e'];
const STONE_COL = ['#a9afb8', '#8f96a0', '#6f7680'];

/** Sun on the top and left edges of a block, shade on the others. */
function lit(ctx: CanvasRenderingContext2D, sx: number, sy: number, s: number, seed: number) {
  const g = ctx.createLinearGradient(sx, sy, sx + s * 0.6, sy + s);
  g.addColorStop(0, `rgba(255,232,190,${0.3 - (seed % 3) * 0.06})`);
  g.addColorStop(0.4, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(10,6,2,${0.42 + (seed % 2) * 0.08})`);
  ctx.fillStyle = g;
  ctx.fillRect(sx, sy, s, s);
}

/** One block at screen (sx, sy) top-left, size s. */
export function drawBlock(ctx: CanvasRenderingContext2D, kind: Cell, sx: number, sy: number, s: number, dmg = 0, seed = 0) {
  if (kind === WOOD) {
    ctx.fillStyle = fillOf(ctx, 'wood', sx + seed * 37, sy, 90);
    ctx.fillRect(sx, sy, s, s);
    lit(ctx, sx, sy, s, seed);
    ctx.strokeStyle = 'rgba(38,22,10,0.8)';
    ctx.lineWidth = Math.max(1, s * 0.06);
    ctx.beginPath();
    ctx.moveTo(sx, sy + s * 0.5);
    ctx.lineTo(sx + s, sy + s * 0.5);
    ctx.stroke();
    ctx.strokeRect(sx + ctx.lineWidth / 2, sy + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth);
    // nail heads
    ctx.fillStyle = '#5a3a1c';
    const n = Math.max(1, s * 0.07);
    ctx.fillRect(sx + s * 0.15, sy + s * 0.2, n, n);
    ctx.fillRect(sx + s * 0.8, sy + s * 0.7, n, n);
  } else if (kind === STONE) {
    ctx.fillStyle = fillOf(ctx, 'rock', sx + seed * 53, sy + seed * 29, 100);
    ctx.fillRect(sx, sy, s, s);
    lit(ctx, sx, sy, s, seed);
    ctx.strokeStyle = 'rgba(34,32,30,0.75)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.strokeRect(sx + ctx.lineWidth / 2, sy + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth);
    ctx.beginPath();
    ctx.moveTo(sx, sy + s / 2);
    ctx.lineTo(sx + s, sy + s / 2);
    const off = seed % 2 ? 0.3 : 0.7;
    ctx.moveTo(sx + s * off, sy);
    ctx.lineTo(sx + s * off, sy + s / 2);
    ctx.moveTo(sx + s * (1 - off), sy + s / 2);
    ctx.lineTo(sx + s * (1 - off), sy + s);
    ctx.stroke();
    if (dmg > 0) {
      ctx.strokeStyle = '#2b2f35';
      ctx.lineWidth = Math.max(1, s * 0.08);
      ctx.beginPath();
      ctx.moveTo(sx + s * 0.2, sy + s * 0.1);
      ctx.lineTo(sx + s * 0.45, sy + s * 0.45);
      ctx.lineTo(sx + s * 0.35, sy + s * 0.7);
      ctx.lineTo(sx + s * 0.6, sy + s * 0.95);
      ctx.moveTo(sx + s * 0.45, sy + s * 0.45);
      ctx.lineTo(sx + s * 0.8, sy + s * 0.35);
      ctx.stroke();
    }
  } else if (kind === IRON) {
    // a riveted iron plate, more dented with every hit
    ctx.fillStyle = fillOf(ctx, 'metal', sx + seed * 41, sy, 80, '#59616c');
    ctx.fillRect(sx, sy, s, s);
    lit(ctx, sx, sy, s, seed);
    ctx.strokeStyle = 'rgba(16,18,22,0.85)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.strokeRect(sx + ctx.lineWidth / 2, sy + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth);
    ctx.fillStyle = '#aab2bd';
    for (const [rx, ry] of [[0.2, 0.2], [0.8, 0.2], [0.2, 0.8], [0.8, 0.8]]) {
      ctx.beginPath();
      ctx.arc(sx + s * rx, sy + s * ry, Math.max(1, s * 0.07), 0, 7);
      ctx.fill();
    }
    for (let k = 0; k < dmg; k++) puff(ctx, sx + s * (0.3 + ((k * 37 + seed * 13) % 50) / 100), sy + s * (0.3 + ((k * 53 + seed * 7) % 45) / 100), s * 0.3, '#0b0c10', 0.7);
  } else if (kind === CROWN) drawCrown(ctx, sx, sy, s);
}

export function drawCrown(ctx: CanvasRenderingContext2D, sx: number, sy: number, s: number) {
  // a velvet cushion with a jewelled gold crown on it, painted once for each size
  const px = Math.max(8, Math.ceil((s * (window.devicePixelRatio || 1)) / 8) * 8);
  let pic = crowns.get(px);
  if (!pic) {
    pic = document.createElement('canvas');
    pic.width = pic.height = px;
    const g = pic.getContext('2d')!;
    g.scale(px, px);
    solid(g, outline([[0.02, 0.84], [0.12, 0.7], [0.5, 0.74], [0.88, 0.7], [0.98, 0.84], [0.9, 1], [0.5, 0.97], [0.1, 1]]), fillOf(g, 'cloth', 0, 0, 0.5, '#6d2f86'), 0.12, 0.25);
    const gold = g.createLinearGradient(0.1, 0, 0.9, 0);
    ['#7a4d10', '#f7d98a', '#c98d28', '#fff0b8', '#a06a18', '#5c380a'].forEach((c, i) => gold.addColorStop(i / 5, c));
    const crown = new Path2D('M.14 .76L.08 .28L.3 .5L.5 .14L.7 .5L.92 .28L.86 .76Q.5 .84 .14 .76Z');
    solid(g, crown, gold, 0.07, 0.3);
    solid(g, new Path2D('M.13 .64Q.5 .72 .87 .64L.86 .77Q.5 .85 .14 .77Z'), gold, 0.03, 0.4);
    for (const [x, y, r, c] of [[0.5, 0.735, 0.06, '#b81f2e'], [0.28, 0.715, 0.042, '#2467b0'], [0.72, 0.715, 0.042, '#2467b0'], [0.08, 0.27, 0.05, '#e8c060'], [0.92, 0.27, 0.05, '#e8c060'], [0.5, 0.13, 0.055, '#e8c060']] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
      sphere(g, x, y, r, 0.9);
    }
    crowns.set(px, pic);
  }
  ctx.drawImage(pic, sx, sy, s, s);
}
const crowns = new Map<number, HTMLCanvasElement>();

export function drawCastle(ctx: CanvasRenderingContext2D, c: Castle, left: number, cam: Cam) {
  const s = cam.s;
  const mid = toScreen(cam, left + PLOT_W / 2, 0);
  shadow(ctx, mid.x + s, mid.y + s * 0.15, PLOT_W * s * 0.62, s * 0.7, 0.75);
  for (let x = 0; x < PLOT_W; x++)
    for (let y = 0; y < PLOT_H; y++) {
      const v = c.cells[idx(x, y)];
      if (v === EMPTY) continue;
      const p = toScreen(cam, left + x, y + 1);
      drawBlock(ctx, v, p.x, p.y, s + 0.5, c.dmg[idx(x, y)], x + y);
    }
}

/** The catapult on its stand behind castle i, its arm pointing at `angle`. */
export function drawCatapult(ctx: CanvasRenderingContext2D, i: number, cam: Cam, angle: number, color: string, out: boolean) {
  const lp = launchPoint(i);
  const s = cam.s;
  const top = toScreen(cam, lp.x, LAUNCH_Y - 1);
  const base = toScreen(cam, lp.x, 0);
  // the stand: a timber trestle, drawn faint so the castle reads in front of it
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number, color: string, depth = w * 0.4) =>
    solid(ctx, tube([[x0, y0], [x1, y1]], [w, w * 0.9]), fillOf(ctx, 'wood', x0, y0, 70, color), depth);
  ctx.save();
  ctx.globalAlpha = out ? 0.4 : 0.6;
  for (const d of [-1, 1]) beam(base.x + d * s * 2.2, base.y, top.x + d * s * 0.6, top.y, Math.max(2, s * 0.26), '#6e4a2a');
  for (const u of [0.35, 0.7]) {
    const y = base.y + (top.y - base.y) * u,
      half = s * (2.2 - 1.6 * u);
    beam(top.x - half, y, top.x + half, y, Math.max(1.5, s * 0.16), '#5c3d22');
  }
  ctx.restore();
  // platform and spoked wheels
  beam(top.x - s * 1.35, top.y - s * 0.12, top.x + s * 1.35, top.y - s * 0.12, s * 0.42, out ? '#4a4540' : '#7a5230');
  for (const dx of [-0.9, 0.9]) {
    const x = top.x + dx * s,
      y = top.y + s * 0.18,
      r = s * 0.4;
    ctx.strokeStyle = '#2c1c10';
    ctx.lineWidth = s * 0.07;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      ctx.moveTo(x - Math.cos(k * 1.047) * r, y - Math.sin(k * 1.047) * r);
      ctx.lineTo(x + Math.cos(k * 1.047) * r, y + Math.sin(k * 1.047) * r);
    }
    ctx.stroke();
    ctx.strokeStyle = '#4a3018';
    ctx.lineWidth = s * 0.13;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(200,205,210,0.6)';
    ctx.lineWidth = s * 0.04;
    ctx.beginPath();
    ctx.arc(x, y, r + s * 0.05, 0, 7);
    ctx.stroke();
  }
  if (out) return;
  // the arm, its rope winding and a counterweight
  const pivot = { x: top.x, y: top.y - s * 0.4 };
  const len = s * 1.8;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const tip = { x: pivot.x + cos * len, y: pivot.y - sin * len };
  for (const d of [-0.5, 0.5]) beam(pivot.x + d * s, top.y - s * 0.25, pivot.x, pivot.y, s * 0.17, '#5a3a1e');
  beam(pivot.x - cos * len * 0.38, pivot.y + sin * len * 0.38, tip.x, tip.y, Math.max(2, s * 0.26), '#8a6238');
  const weight = new Path2D();
  weight.arc(pivot.x - cos * len * 0.4, pivot.y + sin * len * 0.4, s * 0.32, 0, 7);
  solid(ctx, weight, fillOf(ctx, 'rock', 0, 0, 40, '#77736c'), s * 0.15);
  ctx.strokeStyle = '#c9ab74';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  for (let k = -2; k <= 2; k++) {
    const u = k * s * 0.07;
    ctx.moveTo(pivot.x + cos * u - sin * s * 0.17, pivot.y - sin * u - cos * s * 0.17);
    ctx.lineTo(pivot.x + cos * u + sin * s * 0.17, pivot.y - sin * u + cos * s * 0.17);
  }
  ctx.stroke();
  // the bucket, with a band in the player's color
  const cup = new Path2D();
  cup.arc(tip.x, tip.y, s * 0.4, 0, 7);
  solid(ctx, cup, fillOf(ctx, 'leather', 0, 0, 40, '#6a4426'), s * 0.18);
  ctx.strokeStyle = color;
  ctx.lineWidth = s * 0.12;
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, s * 0.36, 0, 7);
  ctx.stroke();
}

/** A flag in the player's color on the tallest column, and their name above the castle. */
export function drawBanner(
  ctx: CanvasRenderingContext2D,
  w: World,
  i: number,
  cam: Cam,
  name: string,
  color: string,
  highlight: boolean,
  t: number,
) {
  const c = w.castles[i];
  const left = plotLeft(i);
  let bx = 0,
    bh = 0;
  for (let x = 0; x < PLOT_W; x++) {
    const h = colHeight(c, x);
    if (h > bh) {
      bh = h;
      bx = x;
    }
  }
  const s = cam.s;
  const out = !w.alive[i];
  if (bh > 0 || out) {
    const foot = toScreen(cam, left + bx + 0.5, bh);
    const pole = s * 2.4;
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = Math.max(1.5, s * 0.12);
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(foot.x, foot.y - pole);
    ctx.stroke();
    // cloth rippling in the wind, lighter where it faces the sun
    const L = s * 1.7;
    const tone = blend(out ? '#8a8a8a' : color, '#3a3230', 0.18);
    const n = 9;
    for (let k = 0; k < n; k++) {
      const u0 = k / n,
        u1 = (k + 1) / n;
      const wv = (u: number) => Math.sin(u * 7 - t * 6 + i) * s * 0.13 * u;
      const half = (u: number) => s * 0.45 * (1 - u * 0.75);
      const y = foot.y - pole + s * 0.45;
      const tilt = Math.cos(u0 * 7 - t * 6 + i);
      ctx.fillStyle = tilt > 0 ? blend(tone, '#ffffff', tilt * 0.28) : blend(tone, '#000000', -tilt * 0.35);
      ctx.beginPath();
      ctx.moveTo(foot.x + u0 * L, y - half(u0) + wv(u0));
      ctx.lineTo(foot.x + u1 * L + 0.6, y - half(u1) + wv(u1));
      ctx.lineTo(foot.x + u1 * L + 0.6, y + half(u1) + wv(u1));
      ctx.lineTo(foot.x + u0 * L, y + half(u0) + wv(u0));
      ctx.fill();
    }
  }
  const lp = toScreen(cam, left + PLOT_W / 2, LAUNCH_Y + 1.6);
  const fs = Math.max(11, Math.min(18, s * 1.1));
  ctx.font = `800 ${fs}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const label = out ? `💥 ${name}` : name;
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = highlight ? color : 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(lp.x - tw / 2 - 8, lp.y - fs - 6, tw + 16, fs + 8, 8);
  ctx.fill();
  if (highlight) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  write(ctx, label, lp.x, lp.y - 2);
}

export function drawBall(ctx: CanvasRenderingContext2D, p: Pt, cam: Cam, kind: 'rock' | 'bomb' | 'triple', t: number) {
  const q = toScreen(cam, p.x, p.y);
  const r = Math.max(4, cam.s * (kind === 'bomb' ? 0.55 : kind === 'triple' ? 0.35 : 0.45));
  ctx.fillStyle = fillOf(ctx, kind === 'bomb' ? 'asphalt' : 'rock', q.x, q.y, 60);
  ctx.beginPath();
  ctx.arc(q.x, q.y, r, 0, 7);
  ctx.fill();
  const ball = ctx.createRadialGradient(q.x - r * 0.4, q.y - r * 0.5, r * 0.1, q.x, q.y, r * 1.05);
  ball.addColorStop(0, 'rgba(255,240,210,0.5)');
  ball.addColorStop(0.45, 'rgba(0,0,0,0)');
  ball.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = ball;
  ctx.fill();
  if (kind === 'bomb') glow(ctx, q.x + r * 0.7, q.y - r * 0.9, r * 2.2, '#ff8a2a', 0.8);
  if (kind === 'bomb') {
    ctx.fillStyle = Math.floor(t * 20) % 2 ? '#ffde3a' : '#ff7a1a';
    ctx.beginPath();
    ctx.arc(q.x + r * 0.7, q.y - r * 0.9, r * 0.3, 0, 7);
    ctx.fill();
  }
}

/** Dots along the start of the throw while you aim. */
export function drawAimDots(ctx: CanvasRenderingContext2D, pts: Pt[], cam: Cam) {
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  pts.forEach((p, k) => {
    const q = toScreen(cam, p.x, p.y);
    ctx.globalAlpha = 1 - k / pts.length;
    ctx.beginPath();
    ctx.arc(q.x, q.y, Math.max(2.5, cam.s * 0.22), 0, 7);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

export function stepParticles(list: Particle[], dt: number) {
  for (let k = list.length - 1; k >= 0; k--) {
    const p = list[k];
    p.life -= dt;
    if (p.life <= 0) {
      list.splice(k, 1);
      continue;
    }
    if (p.smoke) {
      p.vy += 2 * dt;
      p.size += dt * 1.5;
    } else p.vy -= 30 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (!p.smoke && p.y < 0.1) {
      p.y = 0.1;
      p.vy *= -0.3;
      p.vx *= 0.6;
    }
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[], cam: Cam) {
  for (const p of list) {
    const q = toScreen(cam, p.x, p.y);
    ctx.globalAlpha = Math.min(1, p.life / p.max) * (p.smoke ? 0.6 : 1);
    ctx.fillStyle = p.color;
    const r = p.size * cam.s;
    if (p.smoke) {
      puff(ctx, q.x, q.y, r * 1.8, p.color, 1);
    } else ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;
}

/** The camera's finish over the whole scene. */
export const drawFinish = finish;

export function blockColor(kind: Cell) {
  return kind === IRON ? '#59616c' : kind === STONE ? STONE_COL[1] : kind === CROWN ? '#ffcc1f' : WOOD_COL[0];
}
