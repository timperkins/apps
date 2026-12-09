// Tanks drawing: yellow-floor arenas with walls and break blocks, the space lobby with its portals, and cartoon
// tanks with googly eyes. All of it is drawn in code on a 2D canvas.
import { BLOCKS, LOBBY, TANK_R, TEAM_COLORS, TEAM_DARK, TS } from './data';
import { blocksNear, type GameMap } from './map';
import { B_CRUSH, B_FIRE, B_ICE, B_SEEK, F_BURN, F_CRUSH, F_DEAD, F_FIRE, F_GOLD, F_ICE, F_ICEGUN, F_SEEK, F_SHIELD, F_SHOWER } from './sim';

export interface RTank { id: number; x: number; y: number; a: number; ta: number; hp: number; maxHp: number; lv: number; team: number; bits: number; count: number; name: string }
export interface RBullet { x: number; y: number; vx: number; vy: number; r: number; team: number; owner: number; flags: number }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string }

export interface View {
  map: GameMap; cam: { x: number; y: number }; tanks: RTank[]; bullets: RBullet[]; myId: number; time: number;
  particles: Particle[];
  /** Names over the portals: [lobby, ffa, ffaHumans, blue, red, teamHumans]. */
  counts: number[];
}

/** World units across the shorter side of the screen. */
export const VIEW_SIZE = 680;
export const scaleFor = (W: number, H: number) => Math.min(W, H) / VIEW_SIZE;

/** Tim's page: in Team your bullets are your team's color; in 1 Player yours are blue to you and red to everyone else. */
export function colorOf(team: number, owner: number, myId: number) {
  const i = team >= 0 ? team : owner === myId ? 0 : 1;
  return [TEAM_COLORS[i], TEAM_DARK[i]];
}

// ---------- background ----------
const stars = Array.from({ length: 220 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return { x: r(1), y: r(2), s: 0.5 + r(3) * 1.8, tw: r(4) * 6 };
});

function space(ctx: CanvasRenderingContext2D, W: number, H: number, cam: { x: number; y: number }, time: number) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a0f2c'); g.addColorStop(1, '#1b1046');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const s of stars) {
    const x = ((s.x * 2000 - cam.x * 0.15) % W + W) % W, y = ((s.y * 1400 - cam.y * 0.15) % H + H) % H;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + s.tw);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x, y, s.s, s.s);
  }
  ctx.globalAlpha = 1;
  // a ringed planet far away
  const px = W * 0.82 - cam.x * 0.05, py = H * 0.22 - cam.y * 0.05;
  ctx.fillStyle = '#ff9f43';
  ctx.beginPath(); ctx.arc(px, py, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,150,.7)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(px, py, 66, 16, -0.3, 0, Math.PI * 2); ctx.stroke();
}

// ---------- the main draw ----------
export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const m = v.map, S = scaleFor(W, H), lobby = m.zone === LOBBY;
  if (lobby) space(ctx, W, H, v.cam, v.time);
  else { ctx.fillStyle = '#7a6a3a'; ctx.fillRect(0, 0, W, H); }
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(S, S);
  ctx.translate(-v.cam.x, -v.cam.y);
  const hw = W / 2 / S, hh = H / 2 / S;
  const x0 = Math.max(0, Math.floor((v.cam.x - hw) / TS)), x1 = Math.min(m.w - 1, Math.ceil((v.cam.x + hw) / TS));
  const y0 = Math.max(0, Math.floor((v.cam.y - hh) / TS)), y1 = Math.min(m.h - 1, Math.ceil((v.cam.y + hh) / TS));

  // floor
  if (lobby) {
    ctx.fillStyle = 'rgba(60, 50, 120, .55)';
    ctx.fillRect(0, 0, m.w * TS, m.h * TS);
    ctx.strokeStyle = 'rgba(160, 140, 255, .12)';
  } else {
    ctx.fillStyle = '#f6d65a';
    ctx.fillRect(0, 0, m.w * TS, m.h * TS);
    ctx.strokeStyle = 'rgba(150, 110, 0, .13)';
  }
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = x0; x <= x1 + 1; x++) { ctx.moveTo(x * TS, y0 * TS); ctx.lineTo(x * TS, (y1 + 1) * TS); }
  for (let y = y0; y <= y1 + 1; y++) { ctx.moveTo(x0 * TS, y * TS); ctx.lineTo((x1 + 1) * TS, y * TS); }
  ctx.stroke();
  if (!lobby) {
    ctx.strokeStyle = 'rgba(150, 110, 0, .22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) { ctx.moveTo(x * TS, y0 * TS); ctx.lineTo(x * TS, (y1 + 1) * TS); }
    for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) { ctx.moveTo(x0 * TS, y * TS); ctx.lineTo((x1 + 1) * TS, y * TS); }
    ctx.stroke();
  }

  // walls: a dark outline pass, then the tops
  const wallAt = (x: number, y: number) => m.walls[y * m.w + x] === 1;
  ctx.fillStyle = lobby ? '#1d1640' : '#4a3a2a';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y)) ctx.fillRect(x * TS - 2, y * TS - 2, TS + 4, TS + 4);
  ctx.fillStyle = lobby ? '#6c5ce7' : '#8d7b68';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y)) ctx.fillRect(x * TS, y * TS, TS, TS);
  ctx.fillStyle = lobby ? '#a29bfe' : '#b09d88';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wallAt(x, y) && !(y > 0 && wallAt(x, y - 1))) ctx.fillRect(x * TS, y * TS, TS, 5);

  // break blocks
  blocksNear(m, v.cam.x, v.cam.y, Math.max(hw, hh) + 60, (i) => {
    const x = m.bx[i], y = m.by[i];
    if (Math.abs(x - v.cam.x) > hw + 30 || Math.abs(y - v.cam.y) > hh + 30) return;
    block(ctx, x, y, m.bk[i], m.bhp[i]);
  });

  if (lobby) for (const p of m.portals) portal(ctx, p.x, p.y, p.r, p.color, p.label, v.time, portalNote(p.k, v.counts));

  // bullets
  for (const b of v.bullets) bullet(ctx, b, v.myId, v.time);

  // tanks (the dead ones show as a scorch mark)
  for (const t of v.tanks) if (t.bits & F_DEAD) scorch(ctx, t.x, t.y);
  for (const t of v.tanks) if (!(t.bits & F_DEAD)) {
    const [c, d] = lobby ? (t.id === v.myId ? [TEAM_COLORS[0], TEAM_DARK[0]] : ['#9b59b6', '#5e2d73']) : colorOf(t.team, t.id, v.myId);
    tank(ctx, t, c, d, v.time);
    label(ctx, t, t.id === v.myId, lobby);
  }

  // particles
  for (const p of v.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.text) {
      ctx.font = `900 ${p.size}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function portalNote(k: string, c: number[]) {
  if (!c.length) return '';
  if (k === 'ffa') return `${c[1]} tanks · ${c[2]} people`;
  if (k === 'team') return `${c[3] + c[4]} tanks · ${c[5]} people`;
  if (k === 'blue') return `${c[3]} tanks`;
  if (k === 'red') return `${c[4]} tanks`;
  if (k === 'shop') return 'Spend diamonds';
  return '';
}

function portal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, text: string, time: number, note: string) {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, r * 1.3);
  g.addColorStop(0, '#fff'); g.addColorStop(0.35, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.globalAlpha = 0.8 + Math.sin(time * 3) * 0.1;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 4;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = i % 2 ? '#fff' : color;
    ctx.beginPath();
    const s = time * (1.5 + i * 0.7) * (i % 2 ? -1 : 1);
    ctx.arc(0, 0, r * (0.55 + i * 0.2), s, s + Math.PI * 1.2);
    ctx.stroke();
  }
  ctx.font = '900 20px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,10,40,.85)';
  ctx.strokeText(text, 0, -r - 14);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 0, -r - 14);
  if (note) {
    ctx.font = '700 12px ui-rounded, system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeText(note, 0, r + 22);
    ctx.fillStyle = '#d6d0ff';
    ctx.fillText(note, 0, r + 22);
  }
  ctx.restore();
}

function block(ctx: CanvasRenderingContext2D, x: number, y: number, kind: number, hp: number) {
  const k = BLOCKS[kind], s = k.size, h = s / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.fillRect(-h + 3, -h + 4, s, s);
  if (kind === 2) {
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#a77a00'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-h, -h, s, s, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff6c2';
    ctx.beginPath(); ctx.moveTo(-h + 4, -h + 12); ctx.lineTo(-h + 12, -h + 4); ctx.lineTo(-h + 17, -h + 4); ctx.lineTo(-h + 4, -h + 17); ctx.fill();
    star(ctx, 0, 1, h * 0.55, '#ffef8a', '#a77a00');
  } else {
    ctx.fillStyle = kind === 1 ? '#b8743a' : '#d6914a'; ctx.strokeStyle = '#5e3510'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(-h, -h, s, s, 3); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(94,53,16,.75)'; ctx.lineWidth = 2;
    ctx.strokeRect(-h + 4, -h + 4, s - 8, s - 8);
    ctx.beginPath(); ctx.moveTo(-h + 4, -h + 4); ctx.lineTo(h - 4, h - 4); ctx.moveTo(h - 4, -h + 4); ctx.lineTo(-h + 4, h - 4); ctx.stroke();
    if (kind === 1) {
      ctx.fillStyle = '#9aa3ad';
      for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(cx * h - (cx > 0 ? 7 : 0), cy * h - (cy > 0 ? 7 : 0), 7, 7);
    }
  }
  if (hp < k.hp) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-h, h + 4, s, 4);
    ctx.fillStyle = '#7ddc6a'; ctx.fillRect(-h, h + 4, s * Math.max(0, hp / k.hp), 4);
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke();
}

function bullet(ctx: CanvasRenderingContext2D, b: RBullet, myId: number, time: number) {
  const [c, d] = colorOf(b.team, b.owner, myId), r = b.r;
  if (b.flags & B_SEEK) {
    const sp = Math.hypot(b.vx, b.vy) || 1;
    ctx.strokeStyle = c; ctx.globalAlpha = 0.35; ctx.lineWidth = r * 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - (b.vx / sp) * r * 5, b.y - (b.vy / sp) * r * 5); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (b.flags & B_FIRE) {
    // Tim's page: "fire just shoots out fire"
    const fl = 1.3 + Math.sin(time * 30 + b.x) * 0.2;
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * fl * 1.5);
    g.addColorStop(0, '#fff7b0'); g.addColorStop(0.4, '#ffb21a'); g.addColorStop(0.75, '#ff4b1a'); g.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, r * fl * 1.5, 0, Math.PI * 2); ctx.fill();
    if (b.flags & B_ICE) { ctx.fillStyle = 'rgba(190,240,255,.8)'; ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = c; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.stroke();
    return;
  }
  if (b.flags & B_ICE) {
    // ice crystals
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(time * 4);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; ctx.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); }
    ctx.closePath();
    ctx.fillStyle = '#c9f4ff'; ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-r * 0.7, 0); ctx.lineTo(r * 0.7, 0); ctx.moveTo(0, -r * 0.7); ctx.lineTo(0, r * 0.7); ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = b.flags & B_CRUSH ? 3 : 2;
  ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (b.flags & B_CRUSH) {
    ctx.fillStyle = d;
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r * 0.45, b.y + Math.sin(a) * r * 0.45, r * 0.16, 0, Math.PI * 2); ctx.fill(); }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath(); ctx.arc(b.x - r * 0.3, b.y - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
  }
}

function scorch(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(40,30,20,.35)';
  ctx.beginPath(); ctx.arc(x, y, TANK_R * 1.1, 0, Math.PI * 2); ctx.fill();
}

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
};

/** A cartoon tank: treads, a rounded body, a turret with googly eyes and one barrel per bullet (up to 5 shown). */
export function tank(ctx: CanvasRenderingContext2D, t: RTank, color: string, dark: string, time: number) {
  const R = TANK_R;
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(3, 5, R * 1.15, R * 0.95, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.rotate(t.a);
  // treads
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#3a3a44'; ctx.strokeStyle = '#17171d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-R * 1.05, side * R * 0.78 - R * 0.28, R * 2.1, R * 0.56, R * 0.25); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#5c5c68'; ctx.lineWidth = 2;
    const off = ((t.x + t.y) * 0.4) % 7;
    ctx.beginPath();
    for (let x = -R * 0.95 + off; x < R * 0.95; x += 7) { ctx.moveTo(x, side * R * 0.78 - R * 0.2); ctx.lineTo(x, side * R * 0.78 + R * 0.2); }
    ctx.stroke();
  }
  // body
  ctx.fillStyle = color; ctx.strokeStyle = dark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-R * 0.85, -R * 0.62, R * 1.7, R * 1.24, R * 0.35); ctx.fill(); ctx.stroke();
  ctx.fillStyle = shade(color, 0.25);
  ctx.beginPath(); ctx.roundRect(-R * 0.65, -R * 0.5, R * 1.1, R * 0.3, R * 0.15); ctx.fill();
  if (t.bits & F_GOLD) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(-R * 0.7, -R * 0.47, R * 1.4, R * 0.94, R * 0.25); ctx.stroke(); }
  ctx.restore();

  // turret and barrels
  ctx.save();
  ctx.rotate(t.ta);
  const n = Math.min(5, Math.max(1, t.count));
  const shower = t.bits & F_SHOWER, crush = t.bits & F_CRUSH;
  const bw = crush ? R * 0.7 : shower ? R * 0.3 : R * 0.46, bl = crush ? R * 1.3 : shower ? R * 1.6 : R * 1.5;
  const tip = t.bits & F_FIRE ? '#ff7a1a' : t.bits & F_ICEGUN ? '#7fe3ff' : t.bits & F_SEEK ? '#2bbf6a' : '#6d727c';
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.rotate((i - (n - 1) / 2) * 0.32);
    ctx.fillStyle = '#9aa0aa'; ctx.strokeStyle = '#3d4048'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.roundRect(0, -bw / 2, bl, bw, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tip;
    ctx.beginPath(); ctx.roundRect(bl - 6, -bw / 2 - 1.5, 7, bw + 3, 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = shade(color, -0.08); ctx.strokeStyle = dark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // googly eyes
  const blink = Math.sin(time * 1.3 + t.id * 7) > 0.985;
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (blink) ctx.ellipse(R * 0.12, s * R * 0.22, R * 0.18, R * 0.04, 0, 0, Math.PI * 2);
    else ctx.arc(R * 0.12, s * R * 0.22, R * 0.18, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    if (!blink) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(R * 0.2, s * R * 0.2, R * 0.08, 0, Math.PI * 2); ctx.fill(); }
  }
  ctx.restore();

  if (t.bits & F_ICE) {
    ctx.fillStyle = 'rgba(150, 225, 255, .35)'; ctx.strokeStyle = 'rgba(220, 250, 255, .9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (t.bits & F_BURN) {
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + i * 1.7, fx = Math.cos(a) * R * 0.6, fy = Math.sin(a * 1.3) * R * 0.5 - ((time * 40 + i * 9) % 16);
      ctx.fillStyle = i % 2 ? 'rgba(255,170,30,.85)' : 'rgba(255,80,20,.8)';
      ctx.beginPath(); ctx.arc(fx, fy, 5 - ((time * 40 + i * 9) % 16) / 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.bits & F_SHIELD) {
    ctx.strokeStyle = 'rgba(120, 220, 255, .55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.35, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, t: RTank, mine: boolean, lobby: boolean) {
  const R = TANK_R;
  ctx.textAlign = 'center';
  ctx.font = `800 ${mine ? 13 : 12}px ui-rounded, system-ui, sans-serif`;
  const text = lobby ? t.name : `${t.name} · Lv ${t.lv}`;
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.strokeText(text, t.x, t.y - R * 1.45);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, t.x, t.y - R * 1.45);
  if (lobby || t.hp >= t.maxHp) return;
  const w = R * 2.2;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.roundRect(t.x - w / 2, t.y + R * 1.35, w, 6, 3); ctx.fill();
  const f = Math.max(0, t.hp / t.maxHp);
  ctx.fillStyle = f > 0.5 ? '#5ee05a' : f > 0.25 ? '#ffc93c' : '#ff5a4a';
  ctx.beginPath(); ctx.roundRect(t.x - w / 2, t.y + R * 1.35, w * f, 6, 3); ctx.fill();
}

// ---------- minimap ----------
const wallImages = new WeakMap<GameMap, HTMLCanvasElement>();
function wallImage(m: GameMap) {
  let c = wallImages.get(m);
  if (c) return c;
  const N = 250, step = m.w / N;
  c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const img = x.createImageData(N, N);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let solid = 0;
    for (let k = 0; k < 4; k++) if (m.walls[Math.floor(py * step + (k >> 1) * 2) * m.w + Math.floor(px * step + (k & 1) * 2)]) solid++;
    const o = (py * N + px) * 4;
    if (solid) { img.data[o] = 120; img.data[o + 1] = 100; img.data[o + 2] = 70; img.data[o + 3] = 120 + solid * 30; }
    else { img.data[o] = 246; img.data[o + 1] = 214; img.data[o + 2] = 90; img.data[o + 3] = 150; }
  }
  x.putImageData(img, 0, 0);
  wallImages.set(m, c);
  return c;
}

export function minimap(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, v: View, me: { x: number; y: number }, myTeam: number) {
  const m = v.map;
  if (m.zone === LOBBY) return;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 16, 8, .55)';
  ctx.beginPath(); ctx.roundRect(x - 4, y - 4, size + 8, size + 8, 8); ctx.fill();
  ctx.drawImage(wallImage(m), x, y, size, size);
  const k = size / (m.w * TS);
  for (const t of v.tanks) {
    if (t.bits & F_DEAD || t.id === v.myId) continue;
    const friend = myTeam >= 0 && t.team === myTeam;
    ctx.fillStyle = friend ? TEAM_COLORS[myTeam] : myTeam >= 0 ? TEAM_COLORS[1 - myTeam] : TEAM_COLORS[1];
    ctx.beginPath(); ctx.arc(x + t.x * k, y + t.y * k, 2.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x + me.x * k, y + me.y * k, 3.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}
