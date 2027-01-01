// Drawing the field and the players on a canvas, seen from above.
// Every screen is drawn so its own team attacks up the screen: the away
// side's screens are turned around (flip).

import { weather, type Mood } from './levels';
import { W, goalOf, type Match, type Player, type Vec } from './sim';
import type { Team } from './teams';

export interface View {
  /** The weather. */
  mood?: Mood;
  /** Turn the field around (the away team's screens). */
  flip: boolean;
  /** The player this screen controls (-1 for none). */
  me: number;
  /** Names over the players people control. */
  names: Map<number, string>;
  /** Where the quarterback is aiming a throw (while dragging). */
  aim: Vec | null;
  teams: [Team, Team];
}

interface Cam {
  x: number;
  y: number;
  scale: number;
}

const cam: Cam = { x: W / 2, y: 30, scale: 10 };
let camReady = false;

export function resetCamera(): void {
  camReady = false;
}

/** Field point to screen point. */
function toScreen(v: View, w: number, h: number, x: number, y: number): [number, number] {
  const fx = v.flip ? W - x : x;
  const fy = v.flip ? 100 - y : y;
  return [(fx - cam.x) * cam.scale + w / 2, h / 2 - (fy - cam.y) * cam.scale];
}

/** Screen point (CSS pixels) to field point. */
export function toField(v: View, w: number, h: number, sx: number, sy: number): Vec {
  const fx = (sx - w / 2) / cam.scale + cam.x;
  const fy = (h / 2 - sy) / cam.scale + cam.y;
  return { x: v.flip ? W - fx : fx, y: v.flip ? 100 - fy : fy };
}

export function draw(ctx: CanvasRenderingContext2D, w: number, h: number, m: Match, v: View, dt: number): void {
  // Camera: follow the ball, a little behind it so you see the field ahead.
  cam.scale = Math.max(w / 58, Math.min(w, h) / 27);
  const b = m.ball;
  let bx = b.state === 'air' ? (b.x + b.toX) / 2 : b.x;
  let by = b.state === 'air' ? (b.y + b.toY) / 2 : b.y;
  if (m.phase === 'call' || m.phase === 'pre') {
    bx = W / 2;
    by = m.los;
  }
  const fx = v.flip ? W - bx : bx;
  const fy = v.flip ? 100 - by : by;
  const halfW = w / 2 / cam.scale;
  const tx = halfW * 2 >= W + 4 ? W / 2 : Math.max(halfW - 2, Math.min(W + 2 - halfW, fx));
  // Look ahead the way the ball is going (up when your team has it).
  const ahead = (m.poss === 0) !== v.flip ? 1 : -1;
  const ty = fy + (h / cam.scale) * 0.14 * ahead;
  if (!camReady) {
    cam.x = tx;
    cam.y = ty;
    camReady = true;
  } else {
    const k = Math.min(1, dt * 4);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  const S = (x: number, y: number) => toScreen(v, w, h, x, y);
  const sc = cam.scale;

  // Grass beyond the field, then the stands full of fans.
  ctx.fillStyle = '#2f7d32';
  ctx.fillRect(0, 0, w, h);
  drawStands(ctx, v, w, h);
  // Stripes every 5 yards.
  for (let y = -10; y < 110; y += 5) {
    const [x0, y0] = S(0, y);
    const [x1, y1] = S(W, y + 5);
    ctx.fillStyle = Math.floor((y + 10) / 5) % 2 ? '#3f9a3f' : '#46a646';
    ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
  }
  // End zones in team colors: side 0 defends y = 0 and scores at y = 100.
  for (const side of [0, 1] as const) {
    const team = v.teams[side];
    // A side's own end zone is behind the goal it defends.
    const g = goalOf(side === 0 ? 1 : 0);
    const y0 = g === 0 ? -10 : 100;
    const [ax, ay] = S(0, y0);
    const [bx2, by2] = S(W, y0 + 10);
    ctx.fillStyle = team.main;
    ctx.fillRect(Math.min(ax, bx2), Math.min(ay, by2), Math.abs(bx2 - ax), Math.abs(by2 - ay));
    const [cx, cy] = S(W / 2, y0 + 5);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = team.trim;
    ctx.globalAlpha = 0.85;
    ctx.font = `${Math.round(sc * 4.2)}px "Lilita One", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(team.name.toUpperCase(), 0, 0);
    ctx.restore();
  }
  // Lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  for (let y = 0; y <= 100; y += 5) {
    ctx.lineWidth = y % 50 === 0 ? 3 : y % 10 === 0 ? 2 : 1.2;
    const [x0, y0] = S(0, y);
    const [x1, y1] = S(W, y);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  // Hash marks every yard.
  ctx.lineWidth = 1;
  for (let y = 1; y < 100; y++) {
    if (y % 5 === 0) continue;
    for (const hx of [0.6, W / 2 - 3.1, W / 2 + 3.1, W - 0.6]) {
      const [a1, a2] = S(hx - 0.4, y);
      const [b1, b2] = S(hx + 0.4, y);
      ctx.beginPath();
      ctx.moveTo(a1, a2);
      ctx.lineTo(b1, b2);
      ctx.stroke();
    }
  }
  // Sidelines.
  ctx.lineWidth = 3;
  for (const x of [0, W]) {
    const [x0, y0] = S(x, -10);
    const [x1, y1] = S(x, 110);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  // Yard numbers.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `${Math.round(sc * 2)}px "Lilita One", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 10; y <= 90; y += 10) {
    const n = String(y <= 50 ? y : 100 - y);
    for (const x of [11, W - 11]) {
      const [sx, sy] = S(x, y);
      ctx.fillText(n, sx, sy);
    }
  }
  // Goal posts at the back of each end zone.
  for (const gy of [-10, 110]) {
    const [px, py] = S(W / 2, gy);
    ctx.strokeStyle = '#ffe23a';
    ctx.lineWidth = Math.max(2, sc * 0.35);
    ctx.beginPath();
    ctx.moveTo(px - sc * 3, py);
    ctx.lineTo(px + sc * 3, py);
    ctx.stroke();
  }

  // Line of scrimmage (blue) and line to gain (yellow).
  if (m.phase !== 'over') {
    const lines: [number, string][] = [[m.los, '#4aa3ff']];
    if (m.togo !== goalOf(m.poss)) lines.push([m.togo, '#ffe23a']);
    for (const [y, col] of lines) {
      const [x0, y0] = S(0, y);
      const [x1, y1] = S(W, y);
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2, sc * 0.28);
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // Throw aim: a dotted arc to a target ring.
  if (v.aim && b.state === 'held') {
    const qb = m.players[b.carrier];
    const [ax, ay] = S(qb.x, qb.y);
    const [tx2, ty2] = S(v.aim.x, v.aim.y);
    const mx = (ax + tx2) / 2;
    const my = (ay + ty2) / 2 - Math.hypot(tx2 - ax, ty2 - ay) * 0.25;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(mx, my, tx2, ty2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(tx2, ty2, sc * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Players, back to front.
  const order = m.players.map((_, i) => i);
  order.sort((a, c) => S(m.players[a].x, m.players[a].y)[1] - S(m.players[c].x, m.players[c].y)[1]);
  // Ball shadow first.
  if (b.state === 'air') {
    const [sx, sy] = S(b.x, b.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(sx, sy, sc * 0.45, sc * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const i of order) drawPlayer(ctx, m, v, i, S(m.players[i].x, m.players[i].y), sc);
  // Ball in the air above everyone.
  if (b.state === 'air') {
    const [sx, sy] = S(b.x, b.y);
    drawBall(ctx, sx, sy - b.z * sc * 0.6, sc, performance.now() / 60);
    // Landing ring.
    const [lx, ly] = S(b.toX, b.toY);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(lx, ly, sc * 1.1, 0, Math.PI * 2);
    ctx.stroke();
  }
  weather(ctx, w, h, performance.now() / 1000, v.mood, 0, 0.7);
  // The ball carrier's name, if they're a star player.
  if (b.state === 'held' && (m.phase === 'live' || m.phase === 'dead')) {
    const c = m.players[b.carrier];
    if (c?.name && !v.names.has(b.carrier)) {
      const [sx, sy] = S(c.x, c.y);
      ctx.font = `bold ${Math.max(10, Math.round(sc * 0.8))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.strokeText(c.name, sx, sy + sc * 1.1);
      ctx.fillStyle = '#fff';
      ctx.fillText(c.name, sx, sy + sc * 1.1);
    }
  }
  // Names over people's players.
  ctx.font = `bold ${Math.max(11, Math.round(sc * 0.95))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (const [i, name] of v.names) {
    const p = m.players[i];
    if (!p) continue;
    const [sx, sy] = S(p.x, p.y);
    const label = i === v.me ? `▼ ${name}` : name;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(label, sx, sy - sc * 1.9);
    ctx.fillStyle = i === v.me ? '#ffe23a' : '#fff';
    ctx.fillText(label, sx, sy - sc * 1.9);
  }
}

/** Fans in the stands past each sideline (and behind the end zones). */
function drawStands(ctx: CanvasRenderingContext2D, v: View, w: number, h: number): void {
  const sc = cam.scale;
  const S = (x: number, y: number) => toScreen(v, w, h, x, y);
  const step = 1.3;
  const colors = [v.teams[0].main, v.teams[0].trim, v.teams[1].main, v.teams[1].trim, '#f2d0a9', '#8d5a3b', '#fff'];
  // The visible part of the field, in field yards.
  const a = toField(v, w, h, 0, 0);
  const b = toField(v, w, h, w, h);
  const x0 = Math.min(a.x, b.x) - 2;
  const x1 = Math.max(a.x, b.x) + 2;
  const y0 = Math.min(a.y, b.y) - 2;
  const y1 = Math.max(a.y, b.y) + 2;
  const inStands = (x: number, y: number) => x < -4 || x > W + 4 || y < -14 || y > 114;
  // Concrete.
  ctx.fillStyle = '#6b6f78';
  for (const [rx0, rx1] of [
    [-60, -4],
    [W + 4, W + 60],
  ]) {
    const [p, q] = S(rx0, -60);
    const [r, t] = S(rx1, 160);
    ctx.fillRect(Math.min(p, r), Math.min(q, t), Math.abs(r - p), Math.abs(t - q));
  }
  for (const [ry0, ry1] of [
    [-60, -14],
    [114, 160],
  ]) {
    const [p, q] = S(-60, ry0);
    const [r, t] = S(W + 60, ry1);
    ctx.fillRect(Math.min(p, r), Math.min(q, t), Math.abs(r - p), Math.abs(t - q));
  }
  // Heads.
  const now = performance.now() / 1000;
  for (let gx = Math.floor(x0 / step); gx * step < x1; gx++) {
    for (let gy = Math.floor(y0 / step); gy * step < y1; gy++) {
      const x = gx * step;
      const y = gy * step;
      if (!inStands(x, y)) continue;
      const hsh = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
      if (hsh < 0.12) continue;
      const [sx, sy] = S(x, y);
      const bounce = hsh > 0.8 ? Math.abs(Math.sin(now * 6 + hsh * 20)) * sc * 0.25 : 0;
      ctx.fillStyle = colors[Math.floor(hsh * 997) % colors.length];
      ctx.beginPath();
      ctx.arc(sx, sy - bounce, sc * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  m: Match,
  v: View,
  i: number,
  [sx, sy]: [number, number],
  sc: number,
): void {
  const p: Player = m.players[i];
  const team = v.teams[p.side];
  const r = sc * 0.72;
  ctx.save();
  ctx.translate(sx, sy);
  // Ring under the player you control.
  if (i === v.me) {
    ctx.strokeStyle = '#ffe23a';
    ctx.lineWidth = Math.max(2, sc * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.6, r * 1.5, r * 0.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (v.names.has(i)) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = Math.max(1.5, sc * 0.12);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.6, r * 1.4, r * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.7, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.down > 0) {
    // Lying on the grass.
    ctx.rotate(Math.PI / 2);
    ctx.scale(0.8, 1);
  }
  // Little legs that bounce while running.
  const moving = Math.hypot(p.vx, p.vy) > 0.5 && p.down <= 0;
  const swing = moving ? Math.sin(p.step * 3.2) * r * 0.35 : 0;
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, r * 0.75 + swing, r * 0.25, r * 0.3, 0, 0, Math.PI * 2);
  ctx.ellipse(r * 0.4, r * 0.75 - swing, r * 0.25, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = moving ? Math.abs(Math.sin(p.step * 3.2)) * r * 0.12 : 0;
  // Round body in the jersey color.
  ctx.fillStyle = team.main;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, sc * 0.08);
  ctx.beginPath();
  ctx.arc(0, -bob, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Number.
  ctx.fillStyle = team.trim;
  ctx.font = `bold ${Math.round(r * 0.9)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, -bob + r * 0.15);
  // Helmet with a stripe and face mask.
  const hy = -bob - r * 0.95;
  const hr = r * 0.62;
  ctx.fillStyle = team.trim;
  ctx.beginPath();
  ctx.arc(0, hy, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = team.main;
  ctx.lineWidth = Math.max(1, hr * 0.28);
  ctx.beginPath();
  ctx.moveTo(0, hy - hr);
  ctx.lineTo(0, hy + hr * 0.2);
  ctx.stroke();
  ctx.strokeStyle = '#555';
  ctx.lineWidth = Math.max(1, hr * 0.16);
  ctx.beginPath();
  ctx.moveTo(-hr * 0.6, hy + hr * 0.55);
  ctx.lineTo(hr * 0.6, hy + hr * 0.55);
  ctx.stroke();
  // Carrying the ball.
  if (m.ball.state === 'held' && m.ball.carrier === i && m.phase !== 'call' && m.phase !== 'pre') {
    drawBall(ctx, r * 0.85, -bob + r * 0.1, sc, 0);
  }
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number, spin: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#8b4a1c';
  ctx.strokeStyle = '#3d1f08';
  ctx.lineWidth = Math.max(1, sc * 0.07);
  ctx.beginPath();
  ctx.ellipse(0, 0, sc * 0.55, sc * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(-sc * 0.2, 0);
  ctx.lineTo(sc * 0.2, 0);
  ctx.stroke();
  ctx.restore();
}
