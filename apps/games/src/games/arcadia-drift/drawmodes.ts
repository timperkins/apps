// Draws the three arcade-game cabinets: the Glitch Tower (side-on), Pixel Serpents (a neon grid seen from
// above) and Heart Breaker (Milo's own game, drawn like it's still in his notebook). Also blends two
// snapshots of a cabinet so friends see smooth movement.
import { HEROES, TILE } from './data';
import { INK, drawEnemy, drawHero, drawPickup, drawShot, rr, star } from './art';
import { hash2 } from './maps';
import type { View, VP } from './sim';
import { TT, type TowerMap, type TowerView } from './tower';
import { AW, AH, type SnakeView } from './snake';
import { BRH, BRW, BX0, BY0, COLS, FH, FW, HEART_Y, HR, PH, PY, ROWS, padWidth, type BreakerView } from './breaker';

type C = CanvasRenderingContext2D;

export interface ModeHost {
  cam: { x: number; y: number; z: number; shake: number };
  fxDraw(ctx: C, dt: number): void;
}

const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const num = (v: unknown) => Number(v) || 0;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

function nameTag(ctx: C, x: number, y: number, text: string, me: boolean) {
  ctx.font = '800 12px Nunito, "Trebuchet MS", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(10,6,24,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = me ? '#ffe26a' : '#fff';
  ctx.fillText(text, x, y);
}

// ---------- blending two snapshots ----------

const mixRows = (a: unknown, b: unknown, f: number, xi: number[]) => {
  const old = new Map(arr(a).map((r) => [num(arr(r)[0]), arr(r)]));
  return arr(b).map((r0) => {
    const r = arr(r0), o = old.get(num(r[0]));
    if (!o) return r;
    const out = [...r];
    for (const i of xi) out[i] = lerp(num(o[i]), num(r[i]), f);
    return out;
  });
};
const mixSegs = (a: unknown, b: unknown, f: number) => {
  const old = new Map(arr(a).map((r) => [num(arr(r)[0]), arr(r)]));
  return arr(b).map((r0) => {
    const r = arr(r0), o = old.get(num(r[0]));
    if (!o) return r;
    const sa = arr(o[4]), sb = arr(r[4]);
    return [...r.slice(0, 4), sb.map((v, i) => (i < sa.length ? lerp(num(sa[i]), num(v), f) : num(v)))];
  });
};

/** The cabinet parts of a friend's view, between snapshots `a` and `b`. */
export function mixModes(a: View, b: View, f: number): Pick<View, 'tower' | 'snake' | 'brk'> {
  return {
    tower: b.tower && a.tower ? { ...b.tower, foes: mixRows(a.tower.foes, b.tower.foes, f, [2, 3]) as TowerView['foes'], sh: mixRows(a.tower.sh, b.tower.sh, f, [1, 2]) as TowerView['sh'] } : b.tower,
    snake: b.snake && a.snake ? { ...b.snake, sn: mixSegs(a.snake.sn, b.snake.sn, f) as SnakeView['sn'], wm: mixSegs(a.snake.wm, b.snake.wm, f) as SnakeView['wm'] } : b.snake,
    brk: b.brk && a.brk ? { ...b.brk, bl: mixRows(a.brk.bl, b.brk.bl, f, [1, 2]) as BreakerView['bl'], spk: mixRows(a.brk.spk, b.brk.spk, f, [1, 2]) as BreakerView['spk'], dr: mixRows(a.brk.dr, b.brk.dr, f, [1, 2]) as BreakerView['dr'] } : b.brk,
  };
}

// ---------- the Glitch Tower ----------

const walkers = new Map<number, { x: number; w: number }>();
function walkOf(p: VP, dt: number) {
  let w = walkers.get(p.id);
  if (!w) { w = { x: p.x, w: 0 }; walkers.set(p.id, w); }
  const moved = Math.abs(p.x - w.x);
  if (moved > 0.3 && moved < 60) w.w += Math.min(dt, moved / 220);
  w.x = p.x;
  return w.w;
}

export function drawTower(R: ModeHost, ctx: C, view: View, m: TowerMap, me: number, t: number, dt: number) {
  const tv = view.tower!;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const mine = view.players.find((p) => p.id === me);
  const z = H > W ? W / (17 * TILE) : Math.min(W / (m.w * TILE), H / (11 * TILE));
  const vw = W / z, vh = H / z;
  let tx = mine?.x ?? R.cam.x, ty = (mine?.y ?? R.cam.y) - 60;
  const mw = m.w * TILE, mh = m.h * TILE;
  tx = mw < vw ? mw / 2 : Math.max(vw / 2, Math.min(mw - vw / 2, tx));
  ty = Math.max(vh / 2, Math.min(mh - vh / 2, ty));
  const k = 1 - Math.exp(-dt * 9);
  if (Math.abs(ty - R.cam.y) > 700) { R.cam.x = tx; R.cam.y = ty; }
  R.cam.x += (tx - R.cam.x) * k; R.cam.y += (ty - R.cam.y) * k; R.cam.z = z;
  R.cam.shake = Math.max(0, R.cam.shake - dt * 1.8);
  // the sky: dusk at the bottom, stars and a glitchy aurora near the top
  const climb = 1 - R.cam.y / mh;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, climb > 0.6 ? '#0a0624' : '#2a1450');
  sky.addColorStop(1, climb > 0.6 ? '#2a1458' : '#a04a7a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const sx = hash2(i, 1) * W, sy = ((hash2(i, 2) * H * 3 + R.cam.y * 0.05 * z) % (H * 1.2)) - H * 0.1;
    ctx.globalAlpha = Math.min(1, climb * 1.6) * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i)));
    ctx.fillStyle = '#fff4c0';
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  // far-off arcade towers sliding by slowly
  for (let i = 0; i < 14; i++) {
    const bw = 60 + hash2(i, 5) * 90, bh = 200 + hash2(i, 6) * 500;
    const bx = ((hash2(i, 7) * W * 1.4 - R.cam.x * 0.15 * z) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2;
    const by = H - bh * 0.8 + (R.cam.y - mh) * 0.08 * z;
    ctx.fillStyle = 'rgba(20,10,50,.65)';
    ctx.fillRect(bx, by, bw, bh + 600);
    ctx.fillStyle = ['#ff3fb4', '#5ae8ff', '#ffd23f'][i % 3];
    ctx.globalAlpha = 0.35;
    for (let wy = by + 14; wy < H; wy += 26) for (let wx = bx + 8; wx < bx + bw - 10; wx += 18) if (hash2(Math.floor(wx), Math.floor(wy)) > 0.55) ctx.fillRect(wx, wy, 8, 10);
    ctx.globalAlpha = 1;
  }
  const sh = R.cam.shake * 10;
  ctx.save();
  ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh);
  ctx.scale(z, z);
  ctx.translate(-R.cam.x, -R.cam.y);
  const y0 = Math.max(0, Math.floor((R.cam.y - vh / 2) / TILE) - 1), y1 = Math.min(m.h - 1, Math.ceil((R.cam.y + vh / 2) / TILE) + 1);
  // the tower's back wall
  ctx.fillStyle = '#1c1440';
  ctx.fillRect(TILE, y0 * TILE, (m.w - 2) * TILE, (y1 - y0 + 1) * TILE);
  ctx.strokeStyle = 'rgba(120,90,200,.18)';
  ctx.lineWidth = 2;
  for (let y = y0; y <= y1; y++) {
    ctx.beginPath(); ctx.moveTo(TILE, y * TILE); ctx.lineTo((m.w - 1) * TILE, y * TILE); ctx.stroke();
    for (let x = 1 + (y % 2); x < m.w - 1; x += 2) { ctx.beginPath(); ctx.moveTo(x * TILE, y * TILE); ctx.lineTo(x * TILE, (y + 1) * TILE); ctx.stroke(); }
    // windows glowing here and there
    if (y % 6 === 0) for (let x = 3; x < m.w - 3; x += 7) if (hash2(x, y) > 0.5) {
      ctx.fillStyle = 'rgba(255,210,120,.18)';
      rr(ctx, (x + 0.2) * TILE, (y + 0.5) * TILE, TILE * 1.6, TILE * 2.2, 14); ctx.fill();
    }
  }
  // tiles
  const flags = m.flags;
  const raised = flags[Math.min(flags.length - 1, num(tv.flag))]?.y ?? Infinity;
  for (let y = y0; y <= y1; y++) for (let x = 0; x < m.w; x++) {
    const v = m.t[y * m.w + x];
    const px = x * TILE, py = y * TILE;
    if (v === TT.solid) {
      ctx.fillStyle = '#3a2e66'; ctx.fillRect(px, py, TILE, TILE);
      ctx.fillStyle = '#4e4088'; ctx.fillRect(px + 2, py + 2, TILE - 4, 6);
      ctx.fillStyle = '#251c48'; ctx.fillRect(px, py + TILE - 4, TILE, 4);
    } else if (v === TT.plat) {
      ctx.fillStyle = '#2a2058'; ctx.fillRect(px, py, TILE, 12);
      ctx.fillStyle = '#5ae8ff'; ctx.fillRect(px, py, TILE, 3);
      ctx.fillStyle = 'rgba(255,63,180,.7)'; ctx.fillRect(px + 4, py + 6, TILE - 8, 2);
    } else if (v === TT.spike) {
      ctx.fillStyle = '#ff3fb4';
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(px + i * 11, py + TILE); ctx.lineTo(px + i * 11 + 5.5, py + TILE - 18 - Math.sin(t * 6 + i + x) * 2); ctx.lineTo(px + i * 11 + 11, py + TILE); ctx.fill(); }
      ctx.fillStyle = '#1a0a24'; ctx.fillRect(px, py + TILE - 3, TILE, 3);
    } else if (v === TT.spring) {
      ctx.strokeStyle = '#c8d0e0'; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) ctx.lineTo(px + 8 + (i % 2) * 16, py + TILE - i * 3);
      ctx.stroke();
      rr(ctx, px + 2, py + TILE - 24, TILE - 4, 7, 3); ctx.fillStyle = '#ffd23f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke();
    } else if (v === TT.flag) {
      const up = py + TILE <= raised + 1;
      ctx.fillStyle = '#c8c0d8'; ctx.fillRect(px + 14, py - 34, 4, 66);
      ctx.fillStyle = up ? '#7affb0' : '#6a5a7a';
      const wv = up ? Math.sin(t * 6 + x) * 4 : 0;
      ctx.beginPath(); ctx.moveTo(px + 18, py - 34); ctx.lineTo(px + 44, py - 26 + wv); ctx.lineTo(px + 18, py - 16); ctx.fill();
      if (up) star(ctx, px + 16, py - 40, 5, '#ffe26a');
    }
  }
  // Milo's golden cabinet at the top
  const g = m.goal;
  if (g.y > y0 * TILE - 200 && g.y < (y1 + 2) * TILE) {
    ctx.save();
    ctx.translate(g.x, g.y);
    const glow = ctx.createRadialGradient(0, -60, 0, 0, -60, 140);
    glow.addColorStop(0, `rgba(255,226,106,${0.45 + Math.sin(t * 3) * 0.15})`); glow.addColorStop(1, 'rgba(255,226,106,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -60, 140, 0, Math.PI * 2); ctx.fill();
    rr(ctx, -34, -116, 68, 116, 8);
    const cg = ctx.createLinearGradient(-34, 0, 34, 0); cg.addColorStop(0, '#b8861a'); cg.addColorStop(0.5, '#ffe28a'); cg.addColorStop(1, '#b8861a');
    ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
    rr(ctx, -26, -96, 52, 40, 4); ctx.fillStyle = '#2a1608'; ctx.fill();
    star(ctx, 0, -76, 12 + Math.sin(t * 4) * 2, '#fff4c0');
    ctx.restore();
    nameTag(ctx, g.x, g.y - 136, tv.top ? '⭐ Milo\'s cabinet ⭐' : 'Milo\'s cabinet: reach it!', false);
  }
  // tickets, glitches, shots
  for (const r of arr(tv.tk)) { const q = arr(r); drawPickup(ctx, 'ticket', num(q[1]), num(q[2]) + 10, t); }
  for (const r of arr(tv.foes)) {
    const q = arr(r);
    if (num(q[1]) === 2) drawEnemy(ctx, 'crawler', num(q[2]), num(q[3]), t + num(q[0]), num(q[4]) > 0 ? 0 : Math.PI, false);
    else if (num(q[1])) drawEnemy(ctx, 'bat', num(q[2]), num(q[3]) + 14, t + num(q[0]), num(q[4]) > 0 ? 0 : Math.PI, false);
    else drawEnemy(ctx, 'glitchling', num(q[2]), num(q[3]), t + num(q[0]), num(q[4]) > 0 ? 0 : Math.PI, false);
  }
  for (const r of arr(tv.sh)) { const q = arr(r); drawShot(ctx, 'arrow', num(q[1]), num(q[2]) + 14, num(q[3]) > 0 ? 0 : Math.PI, t); }
  for (const r of arr(tv.sp)) { const q = arr(r), x = num(q[1]), y = num(q[2]); ctx.fillStyle = 'rgba(255,63,180,.35)'; ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff7ac8'; ctx.beginPath(); ctx.arc(x, y, 7 + Math.sin(t * 12) * 1.5, 0, Math.PI * 2); ctx.fill(); }
  // the twist: frosty ledges, or streaks of wind
  if (m.twist === 1) {
    ctx.fillStyle = 'rgba(190,240,255,.75)';
    const y0 = Math.max(0, Math.floor((R.cam.y - vh / 2) / TILE)), y1 = Math.min(m.h - 1, Math.ceil((R.cam.y + vh / 2) / TILE));
    for (let y = y0; y <= y1; y++) for (let x = 0; x < m.w; x++) if (m.t[y * m.w + x] === TT.plat) { ctx.fillRect(x * TILE, y * TILE, TILE, 5); if (hash2(x, y) < 0.4) ctx.fillRect(x * TILE + 8, y * TILE + 5, 4, 6 + hash2(y, x) * 8); }
  } else if (m.twist === 3) {
    ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const y = R.cam.y - vh / 2 + hash2(i, 3) * vh, w = Math.sin(y / 420);
      const x = (((hash2(i, 9) * mw + t * 420 * w) % mw) + mw) % mw;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - w * 60, y); ctx.stroke();
    }
  }
  // climbers
  const air = new Map(arr(tv.pl).map((r) => [num(arr(r)[0]), arr(r)]));
  for (const p of view.players) {
    const a = air.get(p.id);
    const inAir = a ? num(a[1]) : 0, dash = a ? num(a[2]) : 0;
    const w = walkOf(p, dt);
    const blink = p.inv && Math.floor(t * 14) % 2 === 0;
    if (dash) { ctx.fillStyle = `${HEROES[p.hero].c2}55`; for (let i = 1; i <= 3; i++) ctx.fillRect(p.x - Math.cos(p.face) * i * 14 - 8, p.y - 34, 16, 30); }
    if (!blink) drawHero(ctx, p.hero, p.x, p.y, p.face, t, { walk: inAir ? 0.12 : w, atk: p.atk, ghost: !!dash });
    nameTag(ctx, p.x, p.y - 58, p.name, p.id === me);
  }
  R.fxDraw(ctx, dt);
  ctx.restore();
  // how high everyone is
  const bx = W - 26, top = 80, bot = H - 60;
  ctx.fillStyle = 'rgba(10,6,24,.6)'; rr(ctx, bx - 8, top - 10, 16, bot - top + 20, 8); ctx.fill();
  const toBar = (y: number) => top + (y / mh) * (bot - top);
  for (let i = 0; i < flags.length; i++) { ctx.fillStyle = flags[i].y >= raised ? '#7affb0' : '#6a5a7a'; ctx.fillRect(bx - 6, toBar(flags[i].y) - 1, 12, 3); }
  star(ctx, bx, toBar(m.goal.y), 7, '#ffe26a');
  for (const p of view.players) { ctx.fillStyle = p.id === me ? '#ffe26a' : HEROES[p.hero].c2; ctx.beginPath(); ctx.arc(bx, toBar(p.y), p.id === me ? 6 : 4, 0, Math.PI * 2); ctx.fill(); }
}

// ---------- Pixel Serpents ----------

const FOOD = ['#ff3fb4', '#5ae8ff', '#ffd23f', '#7affb0', '#b48aff', '#ff8a4a'];

export function drawSnake(R: ModeHost, ctx: C, view: View, me: number, t: number, dt: number) {
  const sv = view.snake!;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const mine = view.players.find((p) => p.id === me);
  const z = H > W ? W / 620 : Math.min(W / 1150, H / 680);
  const k = 1 - Math.exp(-dt * 7);
  const tx = mine?.x ?? AW / 2, ty = mine?.y ?? AH / 2;
  if (Math.hypot(tx - R.cam.x, ty - R.cam.y) > 900) { R.cam.x = tx; R.cam.y = ty; }
  R.cam.x += (tx - R.cam.x) * k; R.cam.y += (ty - R.cam.y) * k; R.cam.z = z;
  R.cam.shake = Math.max(0, R.cam.shake - dt * 1.8);
  ctx.fillStyle = '#070418';
  ctx.fillRect(0, 0, W, H);
  const sh = R.cam.shake * 10;
  ctx.save();
  ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh);
  ctx.scale(z, z);
  ctx.translate(-R.cam.x, -R.cam.y);
  // the neon floor
  ctx.fillStyle = '#100a2e';
  ctx.fillRect(0, 0, AW, AH);
  const gx0 = Math.max(0, Math.floor((R.cam.x - W / 2 / z) / 50) * 50), gx1 = Math.min(AW, R.cam.x + W / 2 / z);
  const gy0 = Math.max(0, Math.floor((R.cam.y - H / 2 / z) / 50) * 50), gy1 = Math.min(AH, R.cam.y + H / 2 / z);
  ctx.strokeStyle = 'rgba(154,106,255,.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = gx0; x <= gx1; x += 50) { ctx.moveTo(x, gy0); ctx.lineTo(x, gy1); }
  for (let y = gy0; y <= gy1; y += 50) { ctx.moveTo(gx0, y); ctx.lineTo(gx1, y); }
  ctx.stroke();
  ctx.strokeStyle = '#ff3fb4'; ctx.lineWidth = 10; ctx.strokeRect(-5, -5, AW + 10, AH + 10);
  ctx.strokeStyle = '#5ae8ff'; ctx.lineWidth = 3; ctx.strokeRect(-12, -12, AW + 24, AH + 24);
  // pixels to eat
  for (const r of arr(sv.fd)) {
    const q = arr(r), c = num(q[3]), x = num(q[1]), y = num(q[2]);
    if (c > 9) {
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.arc(x, y, 20 + Math.sin(t * 5) * 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(['⭐', '❄️', '🎀'][c - 10] ?? '⭐', x, y + 1);
      continue;
    }
    if (c === 9) { star(ctx, x, y, 9 + Math.sin(t * 5 + x) * 1.5, '#ffe26a'); continue; }
    ctx.fillStyle = FOOD[c % 6];
    ctx.globalAlpha = 0.35; ctx.fillRect(x - 7, y - 7, 14, 14); ctx.globalAlpha = 1;
    ctx.fillRect(x - 4, y - 4, 8, 8);
  }
  // glitch worms
  for (const r of arr(sv.wm)) {
    const q = arr(r), boss = num(q[1]) === 1, hunter = num(q[1]) === 2, hit = num(q[2]), g = arr(q[4]).map(num);
    const rad = boss ? 17 : 10;
    for (let i = g.length - 2; i >= 0; i -= 2) {
      const f = i / 2;
      ctx.fillStyle = hit && Math.floor(t * 16) % 2 ? '#fff' : f % 2 ? '#1a0a24' : num(sv.fz) ? '#9ae4ff' : hunter ? '#ff8a2a' : '#ff3fb4';
      const jit = hash2(f, Math.floor(t * 10)) * 3;
      ctx.fillRect(g[i] - rad + jit, g[i + 1] - rad, rad * 2, rad * 2);
    }
    if (g.length >= 4) {
      const a = Math.atan2(g[1] - g[3], g[0] - g[2]);
      ctx.save(); ctx.translate(g[0], g[1]); ctx.rotate(a);
      ctx.fillStyle = num(sv.fz) ? '#9ae4ff' : hunter ? '#ff8a2a' : '#ff3fb4'; ctx.fillRect(-rad - 2, -rad - 2, rad * 2 + 4, rad * 2 + 4);
      ctx.fillStyle = '#fff'; ctx.fillRect(rad * 0.1, -rad * 0.7, rad * 0.6, rad * 0.5); ctx.fillRect(rad * 0.1, rad * 0.2, rad * 0.6, rad * 0.5);
      ctx.fillStyle = '#1a0a24'; ctx.fillRect(rad * 0.4, -rad * 0.6, rad * 0.3, rad * 0.3); ctx.fillRect(rad * 0.4, rad * 0.3, rad * 0.3, rad * 0.3);
      ctx.restore();
      if (boss) nameTag(ctx, g[0], g[1] - 34, `MEGA WORM ${'♥'.repeat(Math.max(0, num(q[3])))}`, false);
    }
  }
  // the players' serpents
  const byId = new Map(view.players.map((p) => [p.id, p]));
  for (const r of arr(sv.sn)) {
    const q = arr(r), id = num(q[0]), ghost = num(q[1]), boost = num(q[2]), g = arr(q[4]).map(num);
    const p = byId.get(id);
    if (!p || g.length < 4) continue;
    const h = HEROES[p.hero];
    ctx.globalAlpha = ghost ? 0.45 + Math.sin(t * 20) * 0.15 : 1;
    if (boost) { ctx.strokeStyle = h.c2; ctx.lineWidth = 30; ctx.globalAlpha *= 0.3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); for (let i = 0; i < g.length; i += 2) ctx.lineTo(g[i], g[i + 1]); ctx.stroke(); ctx.globalAlpha = ghost ? 0.45 : 1; }
    for (let i = g.length - 2; i >= 2; i -= 2) {
      const f = i / 2;
      const rad = 11 - Math.max(0, f - g.length / 2 + 6) * 0.6;
      ctx.fillStyle = boost === 2 ? `hsl(${(f * 30 + t * 400) % 360} 95% 65%)` : f % 2 ? h.c1 : h.c2;
      ctx.beginPath(); ctx.arc(g[i], g[i + 1], Math.max(5, rad), 0, Math.PI * 2); ctx.fill();
    }
    // the head: a little round hero face
    const a = Math.atan2(g[1] - g[3], g[0] - g[2]);
    ctx.save(); ctx.translate(g[0], g[1]);
    ctx.fillStyle = h.skin; ctx.strokeStyle = INK; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = h.hair; ctx.beginPath(); ctx.arc(-Math.cos(a) * 5, -Math.sin(a) * 5, 12, a + Math.PI * 0.55, a + Math.PI * 1.45); ctx.fill();
    for (const s of [-1, 1]) {
      const ex = Math.cos(a) * 6 + Math.cos(a + Math.PI / 2) * 5 * s, ey = Math.sin(a) * 6 + Math.sin(a + Math.PI / 2) * 5 * s;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * 1.3, ey + Math.sin(a) * 1.3, 1.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    nameTag(ctx, g[0], g[1] - 28, p.name, id === me);
  }
  R.fxDraw(ctx, dt);
  ctx.restore();
  // the minimap
  const s = Math.min(170 / AW, (H * 0.22) / AH), mw = AW * s, mh = AH * s;
  const ox = W - mw - 16, oy = H - mh - 16;
  ctx.fillStyle = 'rgba(6,4,20,.7)'; rr(ctx, ox - 6, oy - 6, mw + 12, mh + 12, 8); ctx.fill();
  ctx.strokeStyle = '#ff3fb4'; ctx.lineWidth = 1.5; ctx.strokeRect(ox, oy, mw, mh);
  for (const r of arr(sv.wm)) { const g = arr(arr(r)[4]); ctx.fillStyle = '#ff3fb4'; ctx.fillRect(ox + num(g[0]) * s - 2.5, oy + num(g[1]) * s - 2.5, num(arr(r)[1]) === 1 ? 8 : 5, num(arr(r)[1]) === 1 ? 8 : 5); }
  for (const p of view.players) { ctx.fillStyle = p.id === me ? '#ffe26a' : HEROES[p.hero].c2; ctx.beginPath(); ctx.arc(ox + p.x * s, oy + p.y * s, p.id === me ? 4 : 3, 0, Math.PI * 2); ctx.fill(); }
}

// ---------- Heart Breaker (Milo's notebook game) ----------

const CRAYON = ['#e84a5a', '#f0943a', '#f2c94c', '#5ac46a', '#4aa0e8', '#8a6ae8', '#e86ab8'];

export function drawBreaker(R: ModeHost, ctx: C, view: View, me: number, t: number, dt: number) {
  const bv = view.brk!;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const z = Math.min(W / FW, H / FH);
  R.cam.x = FW / 2; R.cam.y = FH / 2; R.cam.z = z;
  R.cam.shake = Math.max(0, R.cam.shake - dt * 1.8);
  ctx.fillStyle = '#2a1e3a';
  ctx.fillRect(0, 0, W, H);
  const sh = R.cam.shake * 8;
  ctx.save();
  ctx.translate(W / 2 + (Math.random() - 0.5) * sh, H / 2 + (Math.random() - 0.5) * sh);
  ctx.scale(z, z);
  ctx.translate(-FW / 2, -FH / 2);
  // notebook paper
  ctx.fillStyle = '#fbf6e6';
  ctx.fillRect(0, 0, FW, FH);
  ctx.strokeStyle = 'rgba(90,140,220,.28)'; ctx.lineWidth = 2;
  for (let y = 40; y < FH; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FW, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(230,80,90,.4)'; ctx.beginPath(); ctx.moveTo(70, 0); ctx.lineTo(70, FH); ctx.stroke();
  ctx.fillStyle = 'rgba(60,40,30,.35)';
  ctx.font = '700 22px "Comic Sans MS", "Chalkboard SE", cursive';
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('MY OWN GAME. DON\'T TOUCH! - Milo', FW - 30, FH - 22);
  ctx.textAlign = 'left';
  ctx.fillText(`level ${num(bv.lv) || 1} ${num(bv.lv) > 1 ? '' : '(not done)'}`, 90, 34);
  if (num(bv.net)) { ctx.strokeStyle = '#3ac46a'; ctx.lineWidth = 5; ctx.setLineDash([16, 8]); ctx.beginPath(); ctx.moveTo(0, FH - 6); ctx.lineTo(FW, FH - 6); ctx.stroke(); ctx.setLineDash([]); }
  // bricks, scribbled in crayon
  const bk = String(bv.bk ?? '');
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = Number(bk[r * COLS + c]) || 0;
    if (!v) continue;
    const x = BX0 + c * BRW, y = BY0 + r * BRH;
    ctx.fillStyle = v === 3 ? '#2a1a2e' : v === 4 ? '#ffe08a' : v === 2 ? '#5a4a6a' : CRAYON[(r + c) % CRAYON.length];
    ctx.fillRect(x + 3, y + 3, BRW - 6, BRH - 6);
    ctx.strokeStyle = 'rgba(40,30,40,.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 2, y + 3 + hash2(c, r) * 2); ctx.lineTo(x + BRW - 3, y + 2); ctx.lineTo(x + BRW - 2, y + BRH - 3); ctx.lineTo(x + 3, y + BRH - 2); ctx.closePath(); ctx.stroke();
    if (v > 2) { ctx.font = '18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(v === 3 ? '💣' : '🎁', x + BRW / 2, y + BRH / 2 + 1); }
    if (v === 2) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 8; i < BRW - 6; i += 10) { ctx.beginPath(); ctx.moveTo(x + i, y + 5); ctx.lineTo(x + i - 6, y + BRH - 5); ctx.stroke(); } }
  }
  // the Glitch Heart
  const hz = arr(bv.hz), hx = num(hz[0]), hp = num(hz[1]), hmax = num(hz[2]) || 1, hit = num(hz[3]);
  if (!bv.done) {
    ctx.save();
    ctx.translate(hx, HEART_Y);
    const beat = 1 + Math.sin(t * 5) * 0.05;
    ctx.scale(beat, beat);
    const px = 9;
    const shape = ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'];
    for (let j = 0; j < shape.length; j++) for (let i = 0; i < 9; i++) {
      if (shape[j][i] !== 'X') continue;
      const n = hash2(i + j * 9, Math.floor(t * 8));
      const cracked = n > 0.25 + 0.75 * (hp / hmax);
      ctx.fillStyle = hit ? '#fff' : cracked ? '#1a0a24' : n < 0.12 ? '#5ae8ff' : j < 2 ? '#ff7ac8' : '#ff3fb4';
      ctx.fillRect((i - 4.5) * px * 1.25, (j - 4) * px * 1.25, px * 1.25 + 0.5, px * 1.25 + 0.5);
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,.2)'; rr(ctx, hx - 60, HEART_Y + HR + 6, 120, 10, 5); ctx.fill();
    ctx.fillStyle = '#ff3fb4'; rr(ctx, hx - 60, HEART_Y + HR + 6, 120 * Math.max(0, hp / hmax), 10, 5); ctx.fill();
  } else {
    // a tiny unfinished level where the Heart was
    ctx.save(); ctx.translate(FW / 2, 140);
    ctx.fillStyle = '#ff7ac8'; ctx.globalAlpha = 0.5 + Math.sin(t * 2) * 0.2;
    ctx.beginPath(); ctx.arc(0, 0, 70, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4a3a2a'; ctx.font = '800 26px "Comic Sans MS", "Chalkboard SE", cursive'; ctx.textAlign = 'center';
    ctx.fillText('MILO\'S GAME v0.1', 0, 10);
    ctx.restore();
  }
  for (const r of arr(bv.gd)) {
    const q = arr(r), hp = num(q[2]);
    ctx.save(); ctx.translate(num(q[0]), num(q[1])); ctx.rotate(t * 2);
    ctx.fillStyle = ['#ffb0e0', '#ff7ac8', '#c8207e'][Math.max(0, Math.min(2, hp - 1))]; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(16, 0); ctx.lineTo(0, 20); ctx.lineTo(-16, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  ctx.fillStyle = '#ff4a4a';
  for (const r of arr(bv.ls)) ctx.fillRect(num(arr(r)[1]) - 2, num(arr(r)[2]) - 12, 4, 24);
  // sparks
  for (const r of arr(bv.spk)) {
    const q = arr(r), x = num(q[1]), y = num(q[2]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 8);
    ctx.fillStyle = '#ff3fb4'; ctx.fillRect(-8, -8, 16, 16); ctx.fillStyle = '#1a0a24'; ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }
  // falling prizes
  for (const r of arr(bv.dr)) {
    const q = arr(r), x = num(q[1]), y = num(q[2]), kind = num(q[3]);
    rr(ctx, x - 22, y - 11, 44, 22, 11);
    ctx.fillStyle = ['#ffd23f', '#7affb0', '#5ae8ff', '#ff8a8a', '#b8f0a0'][kind] ?? '#fff'; ctx.fill();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '900 14px Nunito, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(['🎟', 'WIDE', '×3', 'ZAP', 'NET'][kind] ?? '?', x, y + 1);
  }
  // paddles, with each hero standing behind theirs
  const pads = new Map(arr(bv.pd).map((r) => [num(arr(r)[0]), arr(r)]));
  for (const p of view.players) {
    const pd = pads.get(p.id);
    const wide = pd ? num(pd[1]) : 0, stun = pd ? num(pd[2]) : 0;
    const w = padWidth(view, !!wide);
    drawHero(ctx, p.hero, p.x, PY - 2, -Math.PI / 2, t, { walk: 0, atk: 0 }, 1.1);
    ctx.globalAlpha = p.id === me ? 1 : 0.8;
    rr(ctx, p.x - w / 2, PY, w, PH, 8);
    ctx.fillStyle = stun ? '#6a6a7a' : HEROES[p.hero].c1; ctx.fill();
    ctx.strokeStyle = p.id === me ? '#ffe26a' : INK; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = HEROES[p.hero].c2; ctx.fillRect(p.x - w / 2 + 10, PY + 6, w - 20, 4);
    ctx.globalAlpha = 1;
    if (stun) for (let i = 0; i < 3; i++) star(ctx, p.x + Math.cos(t * 8 + i * 2) * 26, PY - 50, 5, '#ffd23f');
    nameTag(ctx, p.x, PY + PH + 16, p.name, p.id === me);
  }
  // balls
  const color = new Map(view.players.map((p) => [p.id, HEROES[p.hero].c2]));
  for (const r of arr(bv.bl)) {
    const q = arr(r), x = num(q[1]), y = num(q[2]), owner = num(q[3]), fire = num(q[4]);
    if (fire) { for (let i = 1; i < 5; i++) { ctx.fillStyle = `rgba(255,${140 - i * 20},40,${0.5 - i * 0.1})`; ctx.beginPath(); ctx.arc(x + (Math.random() - 0.5) * 6, y + i * 6, 11 - i, 0, Math.PI * 2); ctx.fill(); } }
    ctx.fillStyle = fire ? '#ffb84a' : '#fff';
    ctx.strokeStyle = color.get(owner) ?? INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  R.fxDraw(ctx, dt);
  ctx.restore();
}
