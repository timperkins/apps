// Drawing the field and the players on a canvas, seen from above.
// Every screen is drawn so its own team attacks up the screen: the away
// side's screens are turned around (flip).

import { weather, type Mood } from './levels';
import { W, goalOf, type Match, type Player, type Vec } from './sim';
import type { Team } from './teams';
import { blend, fillOf, finish, outline, person, puff, shadow, skinOf, solid, tube } from './real';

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
  const [gx, gy] = S(0, 0);
  const turf = (color: string) => fillOf(ctx, 'grass', gx, gy, sc * 11, color);
  ctx.fillStyle = turf('#9cc068');
  ctx.fillRect(0, 0, w, h);
  drawStands(ctx, v, w, h);
  // Stripes every 5 yards.
  for (let y = -10; y < 110; y += 5) {
    const [x0, y0] = S(0, y);
    const [x1, y1] = S(W, y + 5);
    ctx.fillStyle = turf(Math.floor((y + 10) / 5) % 2 ? '#a4d46a' : '#d4ff9a');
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
    // Paint sprayed on the grass, so the blades still show through.
    ctx.fillStyle = turf(blend(team.main, '#ffffff', 0.3));
    ctx.fillRect(Math.min(ax, bx2), Math.min(ay, by2), Math.abs(bx2 - ax), Math.abs(by2 - ay));
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = team.main;
    ctx.fillRect(Math.min(ax, bx2), Math.min(ay, by2), Math.abs(bx2 - ax), Math.abs(by2 - ay));
    ctx.globalAlpha = 1;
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
  // Worn patches down the middle where the plays run, and divots all over.
  for (let y = 4; y < 100; y += 8) {
    const r = Math.abs(Math.sin(y * 12.9898) * 43758.5) % 1;
    const [px, py] = S(W / 2 + (r - 0.5) * 10, y + r * 3);
    puff(ctx, px, py, sc * (4 + r * 3), '#6b5a34', 0.24);
  }
  for (let i = 0; i < 130; i++) {
    const r = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1;
    const q = Math.abs(Math.sin(i * 78.233) * 43758.5) % 1;
    const [px, py] = S(r * W, q * 100);
    if (px < 0 || py < 0 || px > w || py > h) continue;
    puff(ctx, px, py, sc * (0.2 + (i % 4) * 0.09), '#4a3a1c', 0.6);
  }
  // Lines.
  ctx.strokeStyle = 'rgba(250,250,242,0.8)';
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
    shadow(ctx, px + sc * 0.5, py + sc * 0.2, sc * 3.4, sc * 0.5, 0.35);
    const bar = (pts: [number, number][], wide: number) => solid(ctx, tube(pts, pts.map(() => wide)), '#e8c020', wide * 0.4, 0.7);
    bar([[px, py], [px, py - sc * 1.6]], sc * 0.42);
    bar([[px - sc * 3, py - sc * 1.6], [px + sc * 3, py - sc * 1.6]], sc * 0.3);
    for (const d of [-3, 3]) bar([[px + sc * d, py - sc * 1.6], [px + sc * d, py - sc * 6]], sc * 0.26);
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
    shadow(ctx, sx, sy, sc * 0.6, sc * 0.3, 0.5);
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
  finish(ctx, w, h, 'rgba(255,236,190,0.14)', 0.4);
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
    ctx.strokeText(label, sx, sy - sc * 2.75);
    ctx.fillStyle = i === v.me ? '#ffe23a' : '#fff';
    ctx.fillText(label, sx, sy - sc * 2.75);
  }
}

/** Fans in the stands past each sideline (and behind the end zones). */
function drawStands(ctx: CanvasRenderingContext2D, v: View, w: number, h: number): void {
  const sc = cam.scale;
  const S = (x: number, y: number) => toScreen(v, w, h, x, y);
  const step = 1.3;
  const colors = [v.teams[0].main, v.teams[0].trim, v.teams[1].main, v.teams[1].trim, '#4a4e58', '#8a7a64', '#e8e4da'].map(c => blend(c, '#6a665e', 0.22));
  // The visible part of the field, in field yards.
  const a = toField(v, w, h, 0, 0);
  const b = toField(v, w, h, w, h);
  const x0 = Math.min(a.x, b.x) - 2;
  const x1 = Math.max(a.x, b.x) + 2;
  const y0 = Math.min(a.y, b.y) - 2;
  const y1 = Math.max(a.y, b.y) + 2;
  const inStands = (x: number, y: number) => x < -4 || x > W + 4 || y < -14 || y > 114;
  // Concrete.
  const [ox, oy] = S(0, 0);
  ctx.fillStyle = fillOf(ctx, 'concrete', ox, oy, sc * 9, '#8a8c90');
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
      drawFan(ctx, sx, sy - bounce, sc, colors[Math.floor(hsh * 997) % colors.length], Math.floor(hsh * 9973) % 5, bounce > 0);
    }
  }
}

const HAIR = ['#2a1c14', '#5a3a20', '#141012', '#a8824a', '#6a6660'];
const fans = new Map<string, HTMLCanvasElement>();
/** One person in the crowd, painted once per shirt colour and look and then stamped. */
function drawFan(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number, shirt: string, look: number, up: boolean): void {
  const key = `${shirt}${look}${up}`;
  let cv = fans.get(key);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = 48;
    cv.height = 60;
    const g = cv.getContext('2d')!;
    g.translate(24, 44);
    puff(g, 0, 6, 20, '#000000', 0.6);
    solid(g, outline([[-15, 12], [-14, -4], [-6, -10], [6, -10], [14, -4], [15, 12]]), fillOf(g, 'cloth', 0, 0, 20, shirt), 5);
    const skin = skinOf(look);
    if (up) for (const d of [-1, 1]) solid(g, tube([[d * 12, -3], [d * 17, -18], [d * 13, -32]], [7, 6, 5]), skin, 2);
    solid(g, outline([[-6.5, -16], [-4, -8], [4, -8], [6.5, -16], [4, -24], [-4, -24]]), skin, 3, 0.2);
    solid(g, outline([[-8, -15], [-7, -25], [0, -29], [7, -25], [8, -15], [5, -20], [-5, -20]]), look === 4 ? shirt : HAIR[look], 2.4, 0.2);
    g.fillStyle = '#1c1410';
    for (const d of [-2.6, 2.6]) g.fillRect(d - 0.8, -17, 1.6, 1.6);
    fans.set(key, cv);
  }
  ctx.drawImage(cv, x - sc * 0.72, y - sc * 1.3, sc * 1.44, sc * 1.8);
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
  const foot = sy + r * 0.9;
  // Ring under the player you control.
  if (i === v.me || v.names.has(i)) {
    ctx.strokeStyle = i === v.me ? '#ffe23a' : 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(2, sc * (i === v.me ? 0.2 : 0.12));
    ctx.beginPath();
    ctx.ellipse(sx, foot, r * 1.5, r * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const vx = v.flip ? -p.vx : p.vx;
  const vy = v.flip ? p.vy : -p.vy; // down the screen is positive
  const speed = Math.hypot(vx, vy);
  const moving = speed > 0.5 && p.down <= 0;
  const side = moving && Math.abs(vx) > Math.abs(vy) * 0.75;
  // Before the snap each team looks at the other: the one lower on the screen shows its back.
  const upfield = (p.side === 0) !== v.flip;
  const back = moving ? vy < 0 : upfield;
  const set = m.phase === 'pre' || m.phase === 'call';
  const tall = sc * 3;
  shadow(ctx, sx + r * 0.3, foot, r * 1.2, r * 0.42, 0.55);
  ctx.save();
  ctx.translate(sx, foot);
  if (p.down > 0) {
    // Flat out on the grass.
    ctx.translate(0, -r * 0.3);
    ctx.rotate((i % 2 ? 1 : -1) * 1.35);
  }
  const face = side || p.down > 0 ? (vx < 0 ? -1 : 1) : 0;
  const jersey = blend(team.main, '#5a5650', 0.12);
  const crouch = set && !side ? 0.35 : 0;
  person(
    ctx,
    0,
    0,
    tall,
    { shirt: jersey, pants: blend(team.trim, '#e8e4da', 0.55), shoes: '#1c1a1c', skin: skinOf(p.num), hat: 'helmet', hatColor: team.trim, head: 1.45 },
    { face, walk: p.step * 3.2, stride: moving ? Math.min(1, 0.45 + speed * 0.09) : 0, crouch, pose: 'walk' },
  );
  ctx.scale(tall / 100, tall / 100);
  const drop = crouch * 16 + (moving ? Math.abs(Math.cos(p.step * 3.2)) * 1.5 : 0);
  if (p.down <= 0) {
    // Shoulder pads, the number, and the helmet.
    const cloth = fillOf(ctx, 'cloth', 0, 0, 34, jersey);
    const d = drop;
    if (face === 0) {
      solid(ctx, outline([[-19, -66 + d], [-18, -77 + d], [-8, -82 + d], [8, -82 + d], [18, -77 + d], [19, -66 + d], [11, -70 + d], [-11, -70 + d]]), cloth, 5, 0.15);
      ctx.fillStyle = team.trim;
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), 0, -62 + d);
    } else solid(ctx, outline([[-11 + face * 6, -68 + d], [-10 + face * 6, -78 + d], [face * 7, -83 + d], [10 + face * 6, -77 + d], [11 + face * 6, -67 + d]]), cloth, 5, 0.15);
    const hx = face * 9;
    const hy = -94 + d;
    if (face === 0 && back) {
      solid(ctx, outline([[-12.6, hy + 2], [-11, hy - 11], [0, hy - 17], [11, hy - 11], [12.6, hy + 2], [8, hy + 11], [-8, hy + 11]]), team.trim, 7, 0.6);
    } else {
      // The face mask.
      ctx.strokeStyle = '#d8dadc';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      if (face === 0) {
        for (const q of [3, 8]) {
          ctx.moveTo(-9, hy + q - 2);
          ctx.quadraticCurveTo(0, hy + q + 2, 9, hy + q - 2);
        }
        ctx.moveTo(0, hy + 4);
        ctx.lineTo(0, hy + 11);
      } else {
        for (const q of [3, 8]) {
          ctx.moveTo(hx, hy + q - 2);
          ctx.lineTo(hx + face * 13, hy + q);
        }
        ctx.lineTo(hx + face * 13, hy + 2);
      }
      ctx.stroke();
    }
    ctx.fillStyle = team.main;
    if (face === 0) ctx.fillRect(-1.6, hy - 16.6, 3.2, back ? 24 : 12);
  }
  // Carrying the ball.
  if (m.ball.state === 'held' && m.ball.carrier === i && m.phase !== 'call' && m.phase !== 'pre') drawBall(ctx, (face || 1) * 13, -56 + drop, 34, 0.5);
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, sc: number, spin: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  const skin = new Path2D(`M${-sc * 0.6} 0 Q${-sc * 0.28} ${-sc * 0.38} 0 ${-sc * 0.36} Q${sc * 0.28} ${-sc * 0.38} ${sc * 0.6} 0 Q${sc * 0.28} ${sc * 0.38} 0 ${sc * 0.36} Q${-sc * 0.28} ${sc * 0.38} ${-sc * 0.6} 0Z`);
  solid(ctx, skin, fillOf(ctx, 'leather', 0, 0, sc * 0.6, '#9a5226'), sc * 0.18, 0.35);
  ctx.strokeStyle = '#f2ece0';
  ctx.lineWidth = sc * 0.06;
  ctx.beginPath();
  for (const d of [-1, 1]) {
    ctx.moveTo(d * sc * 0.36, -sc * 0.24);
    ctx.quadraticCurveTo(d * sc * 0.42, 0, d * sc * 0.36, sc * 0.24);
  }
  ctx.moveTo(-sc * 0.18, -sc * 0.1);
  ctx.lineTo(sc * 0.18, -sc * 0.1);
  for (let i = -1; i <= 1; i++) {
    ctx.moveTo(i * sc * 0.12, -sc * 0.17);
    ctx.lineTo(i * sc * 0.12, -sc * 0.03);
  }
  ctx.stroke();
  ctx.restore();
}
