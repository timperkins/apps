// Tanks drawing: yellow-floor arenas with walls and break blocks, the space lobby with its portals, and cartoon
// tanks with googly eyes. All of it is drawn in code on a 2D canvas.
import { LOBBY, SHAPES, SHOTS, SUPERS, TANK_R, TEAM_COLORS, TEAM_DARK, TOWER_CAP, TOWER_R, TS, sideKey, type GunStyle } from './data';
import { PAINTS, drawHat, drawPattern, treadColors, unpackLook } from './look';
import { LOBBY_RING, blocksNear, type GameMap } from './map';
import { F_BUBBLE, F_BURN, F_CRUSH, F_DEAD, F_GOLD, F_GUARD, F_ICE, F_POISON, F_SHIELD, F_SHOWER, F_STUN } from './sim';

export interface RTank { id: number; x: number; y: number; a: number; ta: number; hp: number; maxHp: number; lv: number; team: number; bits: number; count: number; name: string; gun: number; look: number }
export interface RBullet { x: number; y: number; vx: number; vy: number; r: number; team: number; owner: number; look: number }
/** Railgun lasers and lightning zaps, fading out. */
export interface Beam { x: number; y: number; x2: number; y2: number; team: number; owner: number; life: number; max: number; zap: boolean }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string;
  /** A Blast Wave's ring: it grows to this wide. */
  ring?: number }

export interface View {
  map: GameMap; cam: { x: number; y: number }; tanks: RTank[]; bullets: RBullet[]; myId: number; time: number;
  particles: Particle[];
  beams?: Beam[];
  /** Power towers and mini turrets, as the snapshot sends them (see sim.ts). */
  towers?: number[][]; turrets?: number[][];
  /** Shape Tracker (shop): arrows to the best shapes close by. */
  tracker?: boolean;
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
    shape(ctx, x, y, m.bk[i], m.bhp[i], v.time + i);
  });

  m.towers.forEach((p, i) => { if (Math.abs(p.x - v.cam.x) < hw + TOWER_CAP + 20 && Math.abs(p.y - v.cam.y) < hh + TOWER_CAP + 20) tower(ctx, p.x, p.y, v.towers?.[i], v); });
  for (const u of v.turrets ?? []) turret(ctx, u, v.myId);

  if (lobby) ring(ctx);
  if (lobby) for (const p of m.portals) portal(ctx, p.x, p.y, p.r, p.color, p.label, v.time, portalNote(p.k, v.counts));

  // bullets
  for (const b of v.bullets) bullet(ctx, b, v.myId, v.time);
  for (const b of v.beams ?? []) beam(ctx, b, v.myId, v.time);

  // tanks (the dead ones show as a scorch mark)
  for (const t of v.tanks) if (t.bits & F_DEAD) scorch(ctx, t.x, t.y);
  for (const t of v.tanks) if (!(t.bits & F_DEAD)) {
    // in space everyone shows their own paint (Customize); in battles the body keeps the team color
    const lk = unpackLook(t.look), paint = PAINTS[lk.paint];
    const [c, d] = lobby ? [paint.c, paint.d] : colorOf(t.team, t.id, v.myId);
    tank(ctx, t, c, d, v.time);
    label(ctx, t, t.id === v.myId, lobby);
  }

  // particles
  for (const p of v.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    if (p.ring) {
      ctx.strokeStyle = p.color; ctx.lineWidth = 3 + 14 * a;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.ring * (1 - a * a), 0, Math.PI * 2); ctx.stroke();
    } else if (p.text) {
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
  if (v.tracker && !lobby) trackerArrows(ctx, v, hw, hh);
  ctx.restore();
}

/** A side's colors: gray for nobody, team colors in Team, blue for you and red for everyone else in 1 Player. */
function sideColor(side: number, myId: number) {
  if (!side) return ['#aab0ba', '#5c626d'];
  return side < 0 ? colorOf(-1 - side, -1, myId) : colorOf(-1, side, myId);
}

/** A power tower: its circle (with a ring that fills while someone takes it), a stone base and a big gun. */
function tower(ctx: CanvasRenderingContext2D, x: number, y: number, s: number[] | undefined, v: View) {
  const [own = 0, by = 0, prog = 0, ta = 0] = s ?? [];
  const [c, d] = sideColor(own, v.myId), R = TOWER_R;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.16; ctx.fillStyle = c;
  ctx.beginPath(); ctx.arc(0, 0, TOWER_CAP, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.8; ctx.strokeStyle = d; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -v.time * 12;
  ctx.beginPath(); ctx.arc(0, 0, TOWER_CAP, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]); ctx.globalAlpha = 1;
  if (prog > 0) {
    ctx.strokeStyle = sideColor(by, v.myId)[0]; ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, TOWER_CAP, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(4, 6, R * 1.25, 0, Math.PI * 2); ctx.fill();
  polygon(ctx, 8, R * 1.25, Math.PI / 8);
  ctx.fillStyle = '#8d93a0'; ctx.fill(); ctx.strokeStyle = '#3d4048'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.save();
  ctx.rotate(ta);
  ctx.fillStyle = '#6d727c';
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.roundRect(0, k * R * 0.34 - 5, R * 1.7, 10, 3); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = c; ctx.strokeStyle = d;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
  star(ctx, 0, 0, R * 0.45, own ? '#ffe14d' : '#e6e8ec', d);
  const mine = own && own === sideKey(v.tanks.find((t) => t.id === v.myId)?.team ?? -1, v.myId);
  const text = prog > 0 && by !== own ? `${Math.round(prog * 100)}%` : mine ? 'Yours!' : own ? '' : 'Drive in to take it';
  if (text) {
    ctx.font = '900 15px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(text, 0, -R * 2);
    ctx.fillStyle = '#fff'; ctx.fillText(text, 0, -R * 2);
  }
  ctx.restore();
}

/** The Mini Turret gadget. */
function turret(ctx: CanvasRenderingContext2D, u: number[], myId: number) {
  const [x, y, ta, team, owner] = u, [c, d] = colorOf(team, owner, myId);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#3d4048'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = Math.PI / 2 + (i * Math.PI * 2) / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); ctx.stroke(); }
  ctx.rotate(ta);
  ctx.lineWidth = 2; ctx.fillStyle = '#9aa0aa';
  ctx.beginPath(); ctx.roundRect(0, -4, 21, 8, 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** Shape Tracker: arrows at the edge of the screen pointing to the best shapes near you (more sides first). */
function trackerArrows(ctx: CanvasRenderingContext2D, v: View, hw: number, hh: number) {
  const m = v.map, me = v.tanks.find((t) => t.id === v.myId);
  if (!me) return;
  const found: { i: number; score: number; d: number }[] = [];
  blocksNear(m, me.x, me.y, 1600, (i) => {
    const d = Math.hypot(m.bx[i] - me.x, m.by[i] - me.y);
    if (d > 1600 || (Math.abs(m.bx[i] - v.cam.x) < hw - 20 && Math.abs(m.by[i] - v.cam.y) < hh - 20)) return;
    found.push({ i, d, score: SHAPES[m.bk[i]].xp / (1 + d / 400) });
  });
  found.sort((a, b) => b.score - a.score);
  for (const f of found.slice(0, 3)) {
    const k = SHAPES[m.bk[f.i]], ang = Math.atan2(m.by[f.i] - v.cam.y, m.bx[f.i] - v.cam.x);
    const c = Math.cos(ang), s = Math.sin(ang);
    const t = Math.min((hw - 34) / Math.abs(c || 1e-6), (hh - 34) / Math.abs(s || 1e-6));
    const x = v.cam.x + c * t, y = v.cam.y + s * t;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = k.color; ctx.strokeStyle = k.dark; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.font = '900 12px ui-rounded, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    const label = `${k.sides} · ${Math.round(f.d / TS)}m`;
    ctx.strokeText(label, x - c * 26, y - s * 26 + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x - c * 26, y - s * 26 + 4);
  }
}

function beam(ctx: CanvasRenderingContext2D, b: Beam, myId: number, time: number) {
  const [c] = colorOf(b.team, b.owner, myId), a = Math.max(0, b.life / b.max);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.lineCap = 'round';
  if (b.zap) {
    // a jagged lightning bolt
    const n = 7, dx = b.x2 - b.x, dy = b.y2 - b.y, len = Math.hypot(dx, dy) || 1, px = -dy / len, py = dx / len;
    const pts: [number, number][] = [[b.x, b.y]];
    for (let i = 1; i < n; i++) { const j = Math.sin(i * 12.9 + time * 40) * 12; pts.push([b.x + (dx * i) / n + px * j, b.y + (dy * i) / n + py * j]); }
    pts.push([b.x2, b.y2]);
    for (const [w, col] of [[7, 'rgba(255,240,120,.5)'], [2.5, '#fffbe0']] as const) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
  } else {
    // Tim's sketch: the railgun's laser, a straight beam from the gun
    for (const [w, col] of [[18 * a + 4, c], [8, '#7ff6ff'], [3, '#ffffff']] as const) {
      ctx.globalAlpha = a * (w > 10 ? 0.35 : 1);
      ctx.strokeStyle = col; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x2, b.y2); ctx.stroke();
    }
    ctx.globalAlpha = a;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(b.x2, b.y2, 6 + 6 * a, 0, Math.PI * 2); ctx.fill();
  }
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

/** Tim's page: XP comes from triangles, squares, pentagons… up to 20 sides, each its own color. */
export function polygon(ctx: CanvasRenderingContext2D, n: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) { const a = rot + (i * Math.PI * 2) / n - Math.PI / 2; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath();
}

function shape(ctx: CanvasRenderingContext2D, x: number, y: number, kind: number, hp: number, time: number) {
  const k = SHAPES[kind], r = k.size / 2;
  ctx.save();
  ctx.translate(x, y);
  const rot = time * (0.25 + (kind % 3) * 0.08) * (kind % 2 ? -1 : 1);
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.save(); ctx.translate(3, 4); polygon(ctx, k.sides, r, rot); ctx.fill(); ctx.restore();
  polygon(ctx, k.sides, r, rot);
  ctx.fillStyle = k.color; ctx.fill();
  ctx.strokeStyle = k.dark; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  // a shine, and the number of sides on the big ones
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  polygon(ctx, k.sides, r * 0.45, rot); ctx.fill();
  if (k.sides >= 7) {
    ctx.font = `900 ${Math.round(r * 0.7)}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = k.dark;
    ctx.fillText(String(k.sides), 0, 1);
    ctx.textBaseline = 'alphabetic';
  }
  if (hp < k.hp) {
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-r, r + 5, r * 2, 4);
    ctx.fillStyle = '#7ddc6a'; ctx.fillRect(-r, r + 5, r * 2 * Math.max(0, hp / k.hp), 4);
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
  const look = SHOTS[b.look] ?? 'ball';
  const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
  const ang = Math.atan2(b.vy, b.vx);
  const flick = (k: number) => Math.sin(time * 37 + b.x * 0.13 + k * 2.1);
  ctx.save();
  switch (look) {
    case 'fire': case 'meteor': {
      // Tim's sketch: fire is a flame with streaks trailing behind it, not a ball
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      ctx.scale(1.3, 1.3);
      ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const off = (i - 1.5) * r * 0.55, len = r * (3.2 + flick(i) * 0.8);
        ctx.strokeStyle = i % 2 ? 'rgba(255,90,20,.75)' : 'rgba(255,190,40,.8)';
        ctx.lineWidth = r * 0.5;
        ctx.beginPath(); ctx.moveTo(-r * 0.4, off * 0.6); ctx.quadraticCurveTo(-len * 0.5, off + flick(i + 3) * r * 0.4, -len, off * 1.2); ctx.stroke();
      }
      ctx.fillStyle = '#ff4b1a';
      ctx.beginPath(); ctx.moveTo(r * 1.5, 0); ctx.quadraticCurveTo(r * 0.2, -r * 1.3, -r * 1.2, -r * 0.2 * flick(1)); ctx.quadraticCurveTo(r * 0.2, r * 1.3, r * 1.5, 0); ctx.fill();
      ctx.fillStyle = '#ffb21a';
      ctx.beginPath(); ctx.moveTo(r * 1.2, 0); ctx.quadraticCurveTo(r * 0.2, -r * 0.8, -r * 0.6, 0); ctx.quadraticCurveTo(r * 0.2, r * 0.8, r * 1.2, 0); ctx.fill();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.ellipse(r * 0.5, 0, r * 0.45, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      if (look === 'meteor') { ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.arc(r * 0.4, 0, r * 0.7, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'ice': {
      // Tim's sketch: an ice shard with a snowflake, and frost trailing behind
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = 'rgba(110,205,255,.65)'; ctx.lineWidth = r * 0.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-ux * r * 4, -uy * r * 4); ctx.stroke();
      for (let i = 1; i <= 3; i++) { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(-ux * r * i * 1.4 + flick(i) * r * 0.6 - 1, -uy * r * i * 1.4 + flick(i + 2) * r * 0.6 - 1, 2.5, 2.5); }
      ctx.rotate(ang);
      ctx.fillStyle = '#d4f7ff'; ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.8, 0); ctx.lineTo(0, -r * 0.8); ctx.lineTo(-r * 1.1, 0); ctx.lineTo(0, r * 0.8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.rotate(time * 3);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.lineTo(-Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9); }
      ctx.stroke();
      break;
    }
    case 'poison': case 'acid': {
      const g = look === 'poison' ? ['#9cff57', '#3d8c00'] : ['#e6ff3d', '#7a8f00'];
      ctx.translate(b.x, b.y);
      for (let i = 1; i <= 3; i++) { ctx.fillStyle = `rgba(120,220,60,${0.5 - i * 0.12})`; ctx.beginPath(); ctx.arc(-ux * r * i * 1.3, -uy * r * i * 1.3, r * (0.7 - i * 0.12), 0, Math.PI * 2); ctx.fill(); }
      ctx.rotate(ang);
      ctx.fillStyle = g[0]; ctx.strokeStyle = g[1]; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.quadraticCurveTo(0, -r * 1.2, -r, 0); ctx.quadraticCurveTo(0, r * 1.2, r * 1.4, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'spark': {
      ctx.translate(b.x, b.y);
      ctx.strokeStyle = '#fff36b'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) { const a = time * 20 + i * 1.3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 1.8, Math.sin(a) * r * 1.8); }
      ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, r * 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rocket': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.fillStyle = `rgba(255,${150 + flick(1) * 60},40,.85)`;
      ctx.beginPath(); ctx.moveTo(-r * 1.2, -r * 0.4); ctx.lineTo(-r * (2.6 + flick(2)), 0); ctx.lineTo(-r * 1.2, r * 0.4); ctx.fill();
      ctx.fillStyle = '#eceff1'; ctx.strokeStyle = d; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-r * 1.2, -r * 0.5, r * 2, r, r * 0.3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.5); ctx.lineTo(r * 1.6, 0); ctx.lineTo(r * 0.8, r * 0.5); ctx.fill();
      break;
    }
    case 'bomb': case 'mine': {
      ctx.translate(b.x, b.y);
      ctx.fillStyle = look === 'mine' ? '#30336b' : '#37474f'; ctx.strokeStyle = c; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const blink = Math.sin(time * 10) > 0;
      ctx.fillStyle = blink ? '#ff5252' : '#ffeb3b';
      ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'bubble': {
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(160,240,255,.25)'; ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.arc(-r * 0.35, -r * 0.35, r * 0.22, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'star': case 'saw': {
      ctx.translate(b.x, b.y); ctx.rotate(time * 14);
      const n = look === 'saw' ? 10 : 5;
      ctx.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = (i * Math.PI) / n, rr = i % 2 ? r * 0.55 : r * 1.25; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath();
      ctx.fillStyle = look === 'saw' ? '#cfd8dc' : c; ctx.strokeStyle = d; ctx.lineWidth = 2; ctx.fill(); ctx.stroke();
      break;
    }
    case 'needle': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(2, r); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 4, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-r * 2, 0); ctx.lineTo(r * 2, 0); ctx.stroke();
      break;
    }
    case 'plasma': case 'ghost': {
      ctx.translate(b.x, b.y);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.8);
      g.addColorStop(0, '#fff'); g.addColorStop(0.4, look === 'ghost' ? 'rgba(220,230,255,.8)' : '#e056fd'); g.addColorStop(1, 'rgba(190,46,221,0)');
      ctx.globalAlpha = look === 'ghost' ? 0.6 : 1;
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case 'leaf': case 'heart': {
      ctx.translate(b.x, b.y); ctx.rotate(ang);
      ctx.fillStyle = look === 'leaf' ? '#4caf50' : '#ff4d6d'; ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(r * 1.4, 0); ctx.quadraticCurveTo(0, -r * 1.3, -r * 1.2, 0); ctx.quadraticCurveTo(0, r * 1.3, r * 1.4, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'boomerang': {
      ctx.translate(b.x, b.y); ctx.rotate(time * 16);
      ctx.strokeStyle = '#e67e22'; ctx.lineWidth = r * 0.8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 1.4, -r); ctx.lineTo(0, 0); ctx.lineTo(-r * 1.4, r); ctx.stroke();
      break;
    }
    case 'seek': {
      ctx.strokeStyle = c; ctx.globalAlpha = 0.35; ctx.lineWidth = r * 1.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * r * 5, b.y - uy * r * 5); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = c; ctx.strokeStyle = d; ctx.lineWidth = look === 'crush' ? 3 : 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (look === 'crush') {
        ctx.fillStyle = d;
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.5; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * r * 0.45, b.y + Math.sin(a) * r * 0.45, r * 0.16, 0, Math.PI * 2); ctx.fill(); }
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.65)';
        ctx.beginPath(); ctx.arc(b.x - r * 0.3, b.y - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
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
  const lk = unpackLook(t.look), paint = PAINTS[lk.paint];
  const tr = treadColors(lk.tread, time);
  // treads
  for (const side of [-1, 1]) {
    ctx.fillStyle = tr.c; ctx.strokeStyle = tr.d; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(-R * 1.05, side * R * 0.78 - R * 0.28, R * 2.1, R * 0.56, R * 0.25); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = tr.l; ctx.lineWidth = 2;
    const off = ((t.x + t.y) * 0.4) % 7;
    ctx.beginPath();
    for (let x = -R * 0.95 + off; x < R * 0.95; x += 7) { ctx.moveTo(x, side * R * 0.78 - R * 0.2); ctx.lineTo(x, side * R * 0.78 + R * 0.2); }
    ctx.stroke();
  }
  // body
  ctx.fillStyle = color; ctx.strokeStyle = dark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-R * 0.85, -R * 0.62, R * 1.7, R * 1.24, R * 0.35); ctx.fill();
  if (lk.pattern) {
    // the pattern in your paint color; if that's the body color too, use a lighter shade so it still shows
    const same = paint.c.toLowerCase() === color.toLowerCase();
    ctx.save(); ctx.clip();
    drawPattern(ctx, lk.pattern, R, same ? shade(color, 0.45) : paint.c, same ? shade(color, -0.3) : paint.d, t.id);
    ctx.restore();
    ctx.strokeStyle = dark; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-R * 0.85, -R * 0.62, R * 1.7, R * 1.24, R * 0.35);
  }
  ctx.stroke();
  ctx.fillStyle = shade(color, 0.25);
  ctx.beginPath(); ctx.roundRect(-R * 0.65, -R * 0.5, R * 1.1, R * 0.3, R * 0.15); ctx.fill();
  if (t.bits & F_GOLD) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.roundRect(-R * 0.7, -R * 0.47, R * 1.4, R * 0.94, R * 0.25); ctx.stroke(); }
  ctx.restore();

  // turret and barrels. Tim's page: the super upgrade you pick changes how the gun looks.
  ctx.save();
  ctx.rotate(t.ta);
  const n = Math.min(5, Math.max(1, t.count));
  const sup = t.gun ? SUPERS[t.gun - 1] : undefined;
  const style: GunStyle = sup?.gun ?? (t.bits & F_SHOWER ? 'sprinkler' : t.bits & F_CRUSH ? 'stubby' : 'basic');
  for (let i = 0; i < n; i++) {
    ctx.save();
    ctx.rotate((i - (n - 1) / 2) * 0.32);
    gun(ctx, style, sup?.color ?? '#6d727c', time, t.id);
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
  drawHat(ctx, lk.hat, R, paint.c, time + t.id);

  if (t.bits & F_ICE) {
    ctx.fillStyle = 'rgba(150, 225, 255, .35)'; ctx.strokeStyle = 'rgba(220, 250, 255, .9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (t.bits & F_POISON) {
    for (let i = 0; i < 4; i++) {
      const a = time * 2 + i * 1.7, k = (time * 30 + i * 9) % 16;
      ctx.fillStyle = 'rgba(130,230,60,.75)';
      ctx.beginPath(); ctx.arc(Math.cos(a) * R * 0.6, Math.sin(a * 1.3) * R * 0.5 - k, 5 - k / 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.bits & F_STUN) {
    ctx.fillStyle = '#fff200'; ctx.font = '900 14px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) { const a = time * 5 + (i * Math.PI * 2) / 3; ctx.fillText('★', Math.cos(a) * R * 0.9, -R * 0.9 + Math.sin(a) * R * 0.3); }
  }
  if (t.bits & F_GUARD) {
    ctx.strokeStyle = 'rgba(72, 219, 251, .5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(0, 0, R * 1.5, time, time + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (t.bits & F_BURN) {
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + i * 1.7, fx = Math.cos(a) * R * 0.6, fy = Math.sin(a * 1.3) * R * 0.5 - ((time * 40 + i * 9) % 16);
      ctx.fillStyle = i % 2 ? 'rgba(255,170,30,.85)' : 'rgba(255,80,20,.8)';
      ctx.beginPath(); ctx.arc(fx, fy, 5 - ((time * 40 + i * 9) % 16) / 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (t.bits & F_BUBBLE) {
    ctx.fillStyle = 'rgba(150, 235, 255, .35)'; ctx.strokeStyle = '#e8fcff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, R * (1.7 + Math.sin(time * 9) * 0.05), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(-R * 0.8, -R * 0.9, R * 0.3, R * 0.16, -0.7, 0, Math.PI * 2); ctx.fill();
  }
  if (t.bits & F_SHIELD) {
    ctx.strokeStyle = 'rgba(120, 220, 255, .55)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, R * 1.35, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/** One barrel, drawn pointing right from the middle of the tank. */
function gun(ctx: CanvasRenderingContext2D, style: GunStyle, accent: string, time: number, seed: number) {
  const R = TANK_R;
  const body = '#9aa0aa', line = '#3d4048';
  ctx.lineWidth = 2.5; ctx.strokeStyle = line; ctx.fillStyle = body;
  const barrel = (w: number, l: number, fill = body) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(0, -w / 2, l, w, 3); ctx.fill(); ctx.stroke(); };
  const tip = (w: number, l: number) => { ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(l - 6, -w / 2 - 1.5, 7, w + 3, 2); ctx.fill(); ctx.stroke(); };
  switch (style) {
    case 'flame': {
      // Tim's sketch: a barrel made of rings with a flame burst at the end
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#b0b5bd' : '#8a9099'; ctx.beginPath(); ctx.ellipse(R * (0.55 + i * 0.32), 0, R * 0.2, R * 0.27, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      const f = Math.sin(time * 25 + seed) * 0.15;
      ctx.fillStyle = '#ff5a1a';
      ctx.beginPath(); ctx.moveTo(R * 1.35, -R * 0.35);
      for (let i = 0; i <= 6; i++) { const a = -0.9 + (i / 6) * 1.8; const rr = R * (i % 2 ? 0.45 : 0.75 + f); ctx.lineTo(R * 1.35 + Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(R * 1.5, 0, R * 0.2, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'ice': {
      barrel(R * 0.46, R * 1.4, '#cdefff');
      ctx.fillStyle = '#e6fbff'; ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2;
      for (const [x, s] of [[0.6, -1], [0.95, 1], [1.25, -1]] as const) { ctx.beginPath(); ctx.moveTo(R * x - 4, s * R * 0.2); ctx.lineTo(R * x, s * R * 0.55); ctx.lineTo(R * x + 4, s * R * 0.2); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(R * 1.4, -R * 0.3); ctx.lineTo(R * 1.8, 0); ctx.lineTo(R * 1.4, R * 0.3); ctx.fill(); ctx.stroke();
      break;
    }
    case 'radar': {
      barrel(R * 0.4, R * 1.3); tip(R * 0.4, R * 1.3);
      ctx.strokeStyle = accent; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(R * 1.55, 0, R * 0.45, Math.PI * 0.6, Math.PI * 1.4); ctx.stroke();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.3, 0, 3, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sprinkler': {
      barrel(R * 0.3, R * 1.4);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.45, 0, R * 0.28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(R * 1.6, i * R * 0.13, 1.6, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'stubby': barrel(R * 0.72, R * 1.25); tip(R * 0.72, R * 1.25); break;
    case 'rail': {
      // two long rails with a glowing core between them
      for (const s of [-1, 1]) { ctx.fillStyle = '#5f6670'; ctx.beginPath(); ctx.roundRect(R * 0.2, s * R * 0.22 - R * 0.08, R * 1.75, R * 0.16, 2); ctx.fill(); ctx.stroke(); }
      const g = 0.6 + Math.sin(time * 8 + seed) * 0.4;
      ctx.strokeStyle = `rgba(0,229,255,${g})`; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(R * 0.3, 0); ctx.lineTo(R * 1.9, 0); ctx.stroke();
      ctx.fillStyle = accent;
      for (let i = 0; i < 3; i++) { ctx.fillRect(R * (0.5 + i * 0.45), -R * 0.34, 4, R * 0.68); }
      break;
    }
    case 'long': barrel(R * 0.34, R * 2.0); tip(R * 0.34, R * 2.0); break;
    case 'launcher': {
      barrel(R * 0.62, R * 1.35, '#7c8a5c'); 
      ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(R * 0.4, -R * 0.36, R * 0.22, R * 0.72, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.ellipse(R * 1.35, 0, R * 0.1, R * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'tube': {
      barrel(R * 0.5, R * 1.45, '#b8c1c9');
      ctx.fillStyle = accent; ctx.globalAlpha = 0.85; ctx.beginPath(); ctx.roundRect(R * 0.35, -R * 0.15, R * 0.95, R * 0.3, 3); ctx.fill(); ctx.globalAlpha = 1;
      break;
    }
    case 'saw': {
      barrel(R * 0.36, R * 1.1);
      ctx.save(); ctx.translate(R * 1.35, 0); ctx.rotate(time * 12);
      ctx.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, rr = i % 2 ? R * 0.28 : R * 0.42; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fillStyle = '#cfd8dc'; ctx.fill(); ctx.stroke(); ctx.restore();
      break;
    }
    case 'fork': {
      barrel(R * 0.36, R * 1.0);
      for (const s of [-1, 1]) { ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(R * 0.9, s * R * 0.22 - R * 0.09, R * 0.7, R * 0.18, 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = accent; ctx.fillRect(R * 0.85, -R * 0.32, 5, R * 0.64);
      break;
    }
    case 'orb': {
      barrel(R * 0.3, R * 1.1);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 1.35, 0, R * 0.36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(R * 1.25, -R * 0.12, R * 0.1, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spike': {
      barrel(R * 0.4, R * 1.4); tip(R * 0.4, R * 1.4);
      ctx.fillStyle = accent;
      for (const x of [0.55, 0.9]) for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * x - 3, s * R * 0.2); ctx.lineTo(R * x, s * R * 0.48); ctx.lineTo(R * x + 3, s * R * 0.2); ctx.fill(); }
      break;
    }
    case 'needle': {
      barrel(R * 0.26, R * 1.5);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(R * 1.5, -R * 0.13); ctx.lineTo(R * 2.0, 0); ctx.lineTo(R * 1.5, R * 0.13); ctx.fill(); ctx.stroke();
      break;
    }
    case 'drum': {
      barrel(R * 0.5, R * 1.5); tip(R * 0.5, R * 1.5);
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(R * 0.6, 0, R * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = line; for (let i = 0; i < 6; i++) { const a = time * 6 + (i * Math.PI) / 3; ctx.beginPath(); ctx.arc(R * 0.6 + Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2, 2, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'leaf': {
      barrel(R * 0.4, R * 1.3, '#a5d6a7');
      ctx.fillStyle = accent; ctx.beginPath(); ctx.moveTo(R * 1.2, 0); ctx.quadraticCurveTo(R * 1.6, -R * 0.5, R * 1.9, 0); ctx.quadraticCurveTo(R * 1.6, R * 0.5, R * 1.2, 0); ctx.fill(); ctx.stroke();
      break;
    }
    case 'vent': {
      barrel(R * 0.46, R * 1.5); tip(R * 0.46, R * 1.5);
      ctx.strokeStyle = accent; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(R * (0.5 + i * 0.22), -R * 0.18); ctx.lineTo(R * (0.5 + i * 0.22), R * 0.18); ctx.stroke(); }
      break;
    }
    default: barrel(R * 0.46, R * 1.5); tip(R * 0.46, R * 1.5);
  }
}

/** The practice ring on the floor of space. */
function ring(ctx: CanvasRenderingContext2D) {
  const { x, y, r } = LOBBY_RING;
  ctx.fillStyle = 'rgba(255, 120, 90, .13)'; ctx.strokeStyle = '#ff8a6a'; ctx.lineWidth = 5; ctx.setLineDash([22, 14]);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  ctx.font = '900 20px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffc9b8';
  ctx.fillText('⚔️ PRACTICE RING', x, y - r + 30);
}

function label(ctx: CanvasRenderingContext2D, t: RTank, mine: boolean, lobby: boolean) {
  const R = TANK_R;
  ctx.textAlign = 'center';
  ctx.font = `800 ${mine ? 13 : 12}px ui-rounded, system-ui, sans-serif`;
  const text = lobby ? t.name : `${t.name} · Lv ${t.lv}`;
  // a hat (Customize) sits on top of the tank, so lift the name above it
  const ly = t.y - R * (unpackLook(t.look).hat ? 2 : 1.45);
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)';
  ctx.strokeText(text, t.x, ly);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, t.x, ly);
  if (t.hp >= t.maxHp) return;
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
  const N = Math.min(250, m.w), step = m.w / N;
  c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d')!;
  const img = x.createImageData(N, N);
  for (let py = 0; py < N; py++) for (let px = 0; px < N; px++) {
    let solid = 0;
    for (let k = 0; k < 4; k++) if (m.walls[Math.min(m.h - 1, Math.floor((py + (k >> 1) * 0.5) * step)) * m.w + Math.min(m.w - 1, Math.floor((px + (k & 1) * 0.5) * step))]) solid++;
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
  if (v.tracker) {
    // Shape Tracker: the shapes worth the most show on the map too
    for (let i = 0; i < m.bn; i++) {
      if (m.bhp[i] <= 0 || m.bk[i] < 4) continue;
      ctx.fillStyle = SHAPES[m.bk[i]].color;
      ctx.fillRect(x + m.bx[i] * k - 1.5, y + m.by[i] * k - 1.5, 3, 3);
    }
  }
  m.towers.forEach((p, i) => {
    const [c, d] = sideColor(v.towers?.[i]?.[0] ?? 0, v.myId);
    star(ctx, x + p.x * k, y + p.y * k, 7, c, d);
  });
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
