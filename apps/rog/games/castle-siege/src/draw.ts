// Drawing on the canvas: the sky, castles, catapults, flying balls and explosions.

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
import { puff } from '../../../shared/flat';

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
  g.addColorStop(0, '#5fb4f5');
  g.addColorStop(0.7, '#bfe6ff');
  g.addColorStop(1, '#e8f6ff');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (!cam) return;
  // clouds drift slowly
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const c of CLOUDS) {
    const px = (((c.x + t * 0.4 - cam.x * 0.5) % 320) + 320) % 320;
    const sx = (px - 20) * cam.s * 0.9;
    const sy = cam.ground - c.y * cam.s;
    if (sx < -200 || sx > w + 200) continue;
    const r = c.w * cam.s * 0.35;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, 7);
    ctx.arc(sx + r, sy - r * 0.4, r * 1.1, 0, 7);
    ctx.arc(sx + r * 2, sy, r * 0.9, 0, 7);
    ctx.fill();
  }
  // far hills
  ctx.fillStyle = '#9fd18b';
  ctx.beginPath();
  ctx.moveTo(0, cam.ground);
  for (let sx = 0; sx <= w + 20; sx += 20) {
    const wx = cam.x * 0.6 + sx / cam.s;
    ctx.lineTo(sx, cam.ground - (3 + Math.sin(wx * 0.15) * 2 + Math.sin(wx * 0.05) * 3) * cam.s);
  }
  ctx.lineTo(w, cam.ground);
  ctx.fill();
}

export function drawGround(ctx: CanvasRenderingContext2D, w: number, h: number, cam: Cam) {
  ctx.fillStyle = '#5aa845';
  ctx.fillRect(0, cam.ground, w, h - cam.ground);
  ctx.fillStyle = '#7a5434';
  ctx.fillRect(0, cam.ground + Math.max(5, cam.s * 0.6), w, h);
  ctx.fillStyle = '#6dbf55';
  ctx.fillRect(0, cam.ground, w, Math.max(3, cam.s * 0.25));
}

const WOOD_COL = ['#b9824a', '#a46f3b', '#8a5a2e'];
const STONE_COL = ['#a9afb8', '#8f96a0', '#6f7680'];

/** One block at screen (sx, sy) top-left, size s. */
export function drawBlock(ctx: CanvasRenderingContext2D, kind: Cell, sx: number, sy: number, s: number, dmg = 0, seed = 0) {
  if (kind === WOOD) {
    ctx.fillStyle = WOOD_COL[seed % 2];
    ctx.fillRect(sx, sy, s, s);
    ctx.strokeStyle = WOOD_COL[2];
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
    ctx.fillStyle = STONE_COL[seed % 2];
    ctx.fillRect(sx, sy, s, s);
    ctx.strokeStyle = STONE_COL[2];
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
    ctx.fillStyle = '#59616c';
    ctx.fillRect(sx, sy, s, s);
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
  // a purple cushion with a gold crown on it
  ctx.fillStyle = '#7b3fb8';
  ctx.beginPath();
  ctx.roundRect(sx + s * 0.05, sy + s * 0.7, s * 0.9, s * 0.3, s * 0.12);
  ctx.fill();
  ctx.fillStyle = '#ffcc1f';
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath();
  ctx.moveTo(sx + s * 0.12, sy + s * 0.72);
  ctx.lineTo(sx + s * 0.1, sy + s * 0.22);
  ctx.lineTo(sx + s * 0.32, sy + s * 0.45);
  ctx.lineTo(sx + s * 0.5, sy + s * 0.12);
  ctx.lineTo(sx + s * 0.68, sy + s * 0.45);
  ctx.lineTo(sx + s * 0.9, sy + s * 0.22);
  ctx.lineTo(sx + s * 0.88, sy + s * 0.72);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8304a';
  ctx.beginPath();
  ctx.arc(sx + s * 0.5, sy + s * 0.55, s * 0.08, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#3ec1ff';
  ctx.beginPath();
  ctx.arc(sx + s * 0.27, sy + s * 0.6, s * 0.055, 0, 7);
  ctx.arc(sx + s * 0.73, sy + s * 0.6, s * 0.055, 0, 7);
  ctx.fill();
}

export function drawCastle(ctx: CanvasRenderingContext2D, c: Castle, left: number, cam: Cam) {
  const s = cam.s;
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
  // the stand: two thin legs, drawn faint so the castle reads in front of it
  ctx.strokeStyle = out ? 'rgba(90,70,50,0.35)' : 'rgba(110,75,40,0.55)';
  ctx.lineWidth = Math.max(2, s * 0.25);
  ctx.beginPath();
  ctx.moveTo(base.x - s * 2.2, base.y);
  ctx.lineTo(top.x - s * 0.6, top.y);
  ctx.moveTo(base.x + s * 2.2, base.y);
  ctx.lineTo(top.x + s * 0.6, top.y);
  ctx.stroke();
  // platform
  ctx.fillStyle = out ? '#6b6b6b' : '#7a4e26';
  ctx.fillRect(top.x - s * 1.4, top.y - s * 0.35, s * 2.8, s * 0.45);
  // wheels
  ctx.fillStyle = '#3b2a1a';
  for (const dx of [-0.9, 0.9]) {
    ctx.beginPath();
    ctx.arc(top.x + dx * s, top.y + s * 0.15, s * 0.35, 0, 7);
    ctx.fill();
  }
  if (out) return;
  // the arm
  const pivot = { x: top.x, y: top.y - s * 0.4 };
  const len = s * 1.8;
  ctx.strokeStyle = '#5a3a1c';
  ctx.lineWidth = Math.max(2, s * 0.3);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pivot.x - Math.cos(angle) * len * 0.3, pivot.y + Math.sin(angle) * len * 0.3);
  ctx.lineTo(pivot.x + Math.cos(angle) * len, pivot.y - Math.sin(angle) * len);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // the bucket, in the player's color
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(pivot.x + Math.cos(angle) * len, pivot.y - Math.sin(angle) * len, s * 0.38, 0, 7);
  ctx.fill();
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
    const wave = Math.sin(t * 5 + i) * s * 0.15;
    ctx.fillStyle = out ? '#bbb' : color;
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y - pole);
    ctx.quadraticCurveTo(foot.x + s * 0.8, foot.y - pole + wave, foot.x + s * 1.5, foot.y - pole + s * 0.45);
    ctx.lineTo(foot.x, foot.y - pole + s * 0.9);
    ctx.fill();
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
  ctx.fillText(label, lp.x, lp.y - 2);
}

export function drawBall(ctx: CanvasRenderingContext2D, p: Pt, cam: Cam, kind: 'rock' | 'bomb' | 'triple', t: number) {
  const q = toScreen(cam, p.x, p.y);
  const r = Math.max(4, cam.s * (kind === 'bomb' ? 0.55 : kind === 'triple' ? 0.35 : 0.45));
  ctx.fillStyle = kind === 'bomb' ? '#222' : '#6d6a66';
  ctx.beginPath();
  ctx.arc(q.x, q.y, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(q.x - r * 0.3, q.y - r * 0.3, r * 0.35, 0, 7);
  ctx.fill();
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
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, 7);
      ctx.fill();
    } else ctx.fillRect(q.x - r / 2, q.y - r / 2, r, r);
  }
  ctx.globalAlpha = 1;
}

export function blockColor(kind: Cell) {
  return kind === IRON ? '#59616c' : kind === STONE ? STONE_COL[1] : kind === CROWN ? '#ffcc1f' : WOOD_COL[0];
}
