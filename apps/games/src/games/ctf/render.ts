// CTF drawing: the top-down field, bushes, flags, jails, sky items, the three characters and their bats.
import { BUSH, MID, ROCK, TREE, WALL, type Field, type Team } from './map';
import {
  BOMB, BOMB_FUSE, BOMB_REACH, BLOCKER, CHARACTERS, GHOSTLY, ITEMS, ITEM_FALL, TEAM_COLORS, ZIP, hiddenness, type Flag, type Item, type P, type Phase,
} from './sim';
import { says, type Mood } from './living';

export interface Look { name: string; team: Team; ch: number; }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string; }

export interface View {
  field: Field;
  me: P | null;
  players: P[];
  look: (id: number) => Look;
  flags: Flag[];
  items: Item[];
  phase: Phase;
  time: number;
  slow: number[];
  particles: Particle[];
  cam: { x: number; y: number };
}

const TAU = Math.PI * 2;
const TEAM_DARK = ['#8e1b1b', '#0d47a1'];

export function tileSize(w: number, h: number) {
  return Math.max(24, Math.min(54, Math.min(w / 24, h / 14)));
}

/** How see-through someone is to you: 1 seen, 0 hidden. Teammates are always shown. */
export function alphaFor(v: View, o: P) {
  const me = v.me;
  const h = hiddenness(v.field, o, v.time);
  if (!me || v.phase !== 'play') return 1;
  // a screaming flag gives you away, even in a bush
  if (v.flags.some((f) => f.carrier === o.id && f.loud)) return 1;
  if (o.id === me.id || v.look(o.id).team === v.look(me.id).team) return h.alpha < 1 ? 0.55 : 1;
  if (Math.hypot(o.x - me.x, o.y - me.y) < h.seenFrom) return Math.max(h.alpha, 0.6);
  return h.alpha;
}

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const S = tileSize(W, H);
  const m = v.field;
  const ox = W / 2 - v.cam.x * S, oy = H / 2 - v.cam.y * S;
  const px = (x: number) => ox + x * S, py = (y: number) => oy + y * S;
  ctx.fillStyle = '#26402a';
  ctx.fillRect(0, 0, W, H);
  const x0 = Math.max(0, Math.floor(v.cam.x - W / 2 / S) - 1), x1 = Math.min(m.w - 1, Math.ceil(v.cam.x + W / 2 / S) + 1);
  const y0 = Math.max(0, Math.floor(v.cam.y - H / 2 / S) - 1), y1 = Math.min(m.h - 1, Math.ceil(v.cam.y + H / 2 / S) + 1);

  // ground: each side tinted its team's color
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const red = x < MID;
    const n = hash(x, y);
    ctx.fillStyle = red ? (n < 0.5 ? '#7dbb52' : '#78b54e') : (n < 0.5 ? '#5fb86a' : '#5ab265');
    ctx.fillRect(px(x), py(y), S + 1, S + 1);
    if (n > 0.85) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(px(x) + S * 0.3, py(y) + S * 0.4, S * 0.08, S * 0.2); }
  }
  ctx.fillStyle = 'rgba(229,57,53,.08)'; ctx.fillRect(px(0), py(0), MID * S, m.h * S);
  ctx.fillStyle = 'rgba(30,136,229,.08)'; ctx.fillRect(px(MID), py(0), MID * S, m.h * S);
  // the middle line
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = Math.max(2, S * 0.08);
  ctx.setLineDash([S * 0.5, S * 0.35]);
  ctx.beginPath(); ctx.moveTo(px(MID), py(1)); ctx.lineTo(px(MID), py(m.h - 1)); ctx.stroke();
  ctx.setLineDash([]);

  // bases and jails
  for (const t of [0, 1] as Team[]) {
    const b = m.base[t];
    ctx.fillStyle = TEAM_COLORS[t] + '55';
    ctx.strokeStyle = TEAM_COLORS[t];
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px(b.x), py(b.y), S * 1.3, 0, TAU); ctx.fill(); ctx.stroke();
    const j = m.jail[t];
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(px(j.x), py(j.y), j.w * S, j.h * S);
    ctx.fillStyle = 'rgba(0,0,0,.12)';
    for (let i = 0; i < j.w; i++) for (let k = 0; k < j.h; k++) if ((i + k) % 2) ctx.fillRect(px(j.x + i), py(j.y + k), S, S);
    ctx.strokeStyle = '#424242';
    ctx.lineWidth = Math.max(2, S * 0.07);
    ctx.strokeRect(px(j.x), py(j.y), j.w * S, j.h * S);
    for (let i = 0.5; i < j.w; i += 0.5) { ctx.beginPath(); ctx.moveTo(px(j.x + i), py(j.y)); ctx.lineTo(px(j.x + i), py(j.y) + S * 0.35); ctx.moveTo(px(j.x + i), py(j.y + j.h)); ctx.lineTo(px(j.x + i), py(j.y + j.h) - S * 0.35); ctx.stroke(); }
    ctx.fillStyle = TEAM_DARK[t];
    ctx.font = `900 ${S * 0.42}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('JAIL', px(j.x + j.w / 2), py(j.y + j.h / 2));
  }

  // solid things
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = m.tiles[y * m.w + x];
    const X = px(x), Y = py(y);
    if (t === WALL) {
      ctx.fillStyle = '#8a8f99'; ctx.fillRect(X, Y, S + 1, S + 1);
      ctx.fillStyle = '#a3a8b2'; ctx.fillRect(X + 1, Y + 1, S - 2, S * 0.45);
      ctx.strokeStyle = '#6b707a'; ctx.lineWidth = 1;
      ctx.strokeRect(X + 0.5, Y + 0.5, S - 1, S - 1);
      ctx.beginPath(); ctx.moveTo(X, Y + S / 2); ctx.lineTo(X + S, Y + S / 2); ctx.moveTo(X + S / 2, Y); ctx.lineTo(X + S / 2, Y + S / 2); ctx.stroke();
    } else if (t === ROCK) {
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(X + S / 2, Y + S * 0.75, S * 0.42, S * 0.18, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#9aa0a6'; ctx.beginPath(); ctx.ellipse(X + S / 2, Y + S * 0.52, S * 0.44, S * 0.36, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b8bec4'; ctx.beginPath(); ctx.ellipse(X + S * 0.4, Y + S * 0.42, S * 0.2, S * 0.13, -0.4, 0, TAU); ctx.fill();
    } else if (t === TREE) {
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(X + S / 2, Y + S * 0.8, S * 0.45, S * 0.18, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6d4c2f'; ctx.fillRect(X + S * 0.42, Y + S * 0.5, S * 0.16, S * 0.35);
      ctx.fillStyle = '#2e7d32'; ctx.beginPath(); ctx.arc(X + S / 2, Y + S * 0.4, S * 0.48, 0, TAU); ctx.fill();
      ctx.fillStyle = '#43a047'; ctx.beginPath(); ctx.arc(X + S * 0.38, Y + S * 0.3, S * 0.22, 0, TAU); ctx.fill();
    }
  }

  // flags at home or dropped (carried ones are drawn with the carrier)
  for (const [t, f] of v.flags.entries()) {
    if (f.carrier !== -1) continue;
    flag(ctx, px(f.x), py(f.y), S, t as Team, v.time, 1, f);
    if (f.home) zees(ctx, px(f.x), py(f.y), S, v.time + t);
    else {
      ctx.fillStyle = '#fff'; ctx.font = `700 ${S * 0.3}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('dropped', px(f.x), py(f.y) + S * 0.5);
    }
  }

  // sky items
  for (const it of v.items) {
    const left = it.land - v.time;
    const X = px(it.x), Y = py(it.y);
    const info = ITEMS[it.k];
    if (left > 0) {
      const k = 1 - left / ITEM_FALL;
      ctx.fillStyle = `rgba(0,0,0,${0.1 + k * 0.25})`;
      ctx.beginPath(); ctx.ellipse(X, Y + S * 0.2, S * 0.4 * k + 2, S * 0.15 * k + 1, 0, 0, TAU); ctx.fill();
      const lift = left * S * 4;
      // a little parachute
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.fillStyle = info.color;
      ctx.beginPath(); ctx.arc(X, Y - lift - S * 0.7, S * 0.45, Math.PI, 0); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X - S * 0.45, Y - lift - S * 0.7); ctx.lineTo(X, Y - lift); ctx.lineTo(X + S * 0.45, Y - lift - S * 0.7); ctx.stroke();
      itemBox(ctx, X, Y - lift, S, info.icon, info.color);
    } else {
      const bob = Math.sin(v.time * 4 + it.id) * S * 0.06;
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(X, Y + S * 0.25, S * 0.32, S * 0.1, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = info.color + '55'; ctx.beginPath(); ctx.arc(X, Y + bob, S * (0.5 + Math.sin(v.time * 6) * 0.04), 0, TAU); ctx.fill();
      if (it.k === BOMB) {
        // the ring shows how far the boom reaches, and fills up as it fizzes
        const k = Math.min(1, -left / BOMB_FUSE), r = S * BOMB_REACH;
        ctx.fillStyle = 'rgba(255,70,40,.16)'; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,70,40,.3)'; ctx.beginPath(); ctx.arc(X, Y, r * k, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ff5a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.stroke();
      }
      itemBox(ctx, X, Y + bob, S, info.icon, info.color);
    }
  }

  // players, lowest first
  const list = [...v.players].sort((a, b) => a.y - b.y);
  for (const p of list) {
    const a = alphaFor(v, p);
    if (a <= 0.01) continue;
    const lk = v.look(p.id);
    const X = px(p.x), Y = py(p.y);
    const hurt = v.time < p.hurt && Math.floor(v.time * 12) % 2 === 0;
    ctx.globalAlpha = a * (hurt ? 0.45 : 1);
    character(ctx, lk.ch, lk.team, X, Y, p.f, S, { swing: v.time - p.swing, t: v.time, blocked: lk.ch === BLOCKER && v.time < p.ab, zip: lk.ch === ZIP && v.time - (p.ab - CHARACTERS[ZIP].dur) < 0.4 && p.ab > 0 });
    if (p.shield) { ctx.strokeStyle = '#4fc3f7'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(X, Y - S * 0.15, S * 0.62, 0, TAU); ctx.stroke(); }
    const carried = v.flags.findIndex((f) => f.carrier === p.id);
    if (carried >= 0) { ctx.globalAlpha = Math.max(0.35, a); const shakeX = v.flags[carried].loud ? Math.sin(v.time * 60) * S * 0.05 : 0; flag(ctx, X + S * 0.25 + shakeX, Y - S * 0.3, S * 0.85, carried as Team, v.time, 1, v.flags[carried]); }
    ctx.globalAlpha = Math.max(a, 0.5);
    // name and hearts
    ctx.font = `800 ${Math.max(10, S * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const label = lk.name;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    ctx.strokeText(label, X, Y - S * 0.85);
    ctx.fillStyle = p.id === v.me?.id ? '#ffe66d' : '#fff';
    ctx.fillText(label, X, Y - S * 0.85);
    if (v.phase === 'play' && !p.jail) {
      const max = CHARACTERS[lk.ch].hearts;
      for (let i = 0; i < max; i++) {
        ctx.fillStyle = i < p.hp ? '#ff4d6d' : 'rgba(255,255,255,.45)';
        heart(ctx, X + (i - (max - 1) / 2) * S * 0.24, Y - S * 0.68, S * 0.1);
      }
    }
    if (p.jail) {
      ctx.fillStyle = '#fff'; ctx.font = `800 ${S * 0.26}px system-ui, sans-serif`;
      ctx.fillText(`${Math.max(0, Math.ceil(p.jail - v.time))}s`, X, Y + S * 0.62);
    }
    ctx.globalAlpha = 1;
  }

  // bushes go on top, so you hide in them
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (m.tiles[y * m.w + x] !== BUSH) continue;
    const X = px(x), Y = py(y);
    const n = hash(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    ctx.fillRect(X, Y + S * 0.7, S, S * 0.3);
    ctx.fillStyle = '#2f8a3a';
    for (let i = 0; i < 4; i++) {
      const cx = X + S * (0.25 + (i % 2) * 0.5), cy = Y + S * (0.3 + Math.floor(i / 2) * 0.42);
      ctx.beginPath(); ctx.arc(cx, cy, S * 0.38, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#3fa64a';
    ctx.beginPath(); ctx.arc(X + S * (0.3 + n * 0.4), Y + S * 0.3, S * 0.2, 0, TAU); ctx.fill();
    if (n > 0.7) { ctx.fillStyle = '#ff6b9d'; ctx.beginPath(); ctx.arc(X + S * 0.7, Y + S * 0.55, S * 0.06, 0, TAU); ctx.fill(); }
  }

  // particles
  for (const q of v.particles) {
    ctx.globalAlpha = Math.max(0, q.life / q.max);
    if (q.text) {
      ctx.font = `900 ${S * q.size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.strokeText(q.text, px(q.x), py(q.y));
      ctx.fillStyle = q.color; ctx.fillText(q.text, px(q.x), py(q.y));
    } else {
      ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(px(q.x), py(q.y), S * q.size, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // what the flags are saying, and rings around a screaming one
  for (const [t, f] of v.flags.entries()) {
    const carrier = f.carrier === -1 ? null : v.players.find((p) => p.id === f.carrier) ?? null;
    if (carrier && alphaFor(v, carrier) < 0.3) continue;
    const X = px(f.x), Y = py(f.y);
    if (f.loud) for (let i = 0; i < 3; i++) {
      const k = (v.time * 0.9 + i / 3) % 1;
      ctx.strokeStyle = `rgba(255,82,82,${(1 - k) * 0.7})`; ctx.lineWidth = S * 0.09;
      ctx.beginPath(); ctx.arc(X, Y - S * 0.4, S * (0.6 + k * 3.4), 0, TAU); ctx.stroke();
    }
    const text = says(f, f.carrier !== -1, f.home, Math.floor(v.time / (f.loud ? 1.6 : 3)) + t);
    if (text) bubble(ctx, X + S * 0.3, Y - S * 1.55, S * (f.loud ? 0.4 : 0.28), text, f.loud);
  }

  // slowed: a green tint at the edges
  if (v.me && v.phase === 'play' && v.time < v.slow[v.look(v.me.id).team]) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(125,220,106,0)'); g.addColorStop(1, 'rgba(125,220,106,.35)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  if (v.phase !== 'lobby' || v.me) minimap(ctx, W, H, v);
}

function minimap(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const m = v.field;
  const s = W < 700 ? 1.6 : W < 1000 ? 2.2 : 3;
  const mw = m.w * s, mh = m.h * s;
  const X = W - mw - 10, Y = 58;
  ctx.fillStyle = 'rgba(14,20,34,.6)';
  ctx.fillRect(X - 4, Y - 4, mw + 8, mh + 8);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y * m.w + x];
    ctx.fillStyle = t === BUSH ? '#2f8a3a' : t ? '#555c66' : x < MID ? '#8a6a5a' : '#5a6a8a';
    ctx.fillRect(X + x * s, Y + y * s, s, s);
  }
  const mine = v.me ? v.look(v.me.id).team : -1;
  for (const [t, f] of v.flags.entries()) {
    // your own flag was taken quietly: you only see an empty spot, until it screams
    if (t === mine && f.carrier !== -1 && !f.loud) {
      const b = m.base[t];
      ctx.fillStyle = '#fff'; ctx.font = `900 ${s * 5}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('?', X + b.x * s, Y + b.y * s + s * 2);
      continue;
    }
    if (f.loud) {
      const k = (v.time * 1.5) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(X + f.x * s, Y + f.y * s, s * (1 + k * 6), 0, TAU); ctx.stroke();
    }
    ctx.fillStyle = TEAM_COLORS[t];
    ctx.fillRect(X + f.x * s - s, Y + f.y * s - s * 2, s * 2, s * 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(X + f.x * s - s, Y + f.y * s - s * 2, s * 0.5, s * 3);
  }
  const myTeam = v.me ? v.look(v.me.id).team : -1;
  for (const p of v.players) {
    const lk = v.look(p.id);
    if (lk.team !== myTeam && alphaFor(v, p) < 0.5) continue;
    ctx.fillStyle = p.id === v.me?.id ? '#fff' : TEAM_COLORS[lk.team];
    ctx.beginPath(); ctx.arc(X + p.x * s, Y + p.y * s, p.id === v.me?.id ? s * 1.4 : s, 0, TAU); ctx.fill();
  }
}

function itemBox(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, icon: string, color: string) {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(X - S * 0.32, Y - S * 0.32, S * 0.64, S * 0.64, S * 0.12); ctx.fill(); ctx.stroke();
  ctx.font = `${S * 0.4}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000';
  ctx.fillText(icon, X, Y + S * 0.02);
  ctx.textBaseline = 'alphabetic';
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
  ctx.fill();
}

export function flag(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, team: Team, t: number, alpha: number, mood?: Mood) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(X, Y + S * 0.05, S * 0.18, S * 0.07, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e0e0e0';
  ctx.fillRect(X - S * 0.04, Y - S * 0.95, S * 0.08, S);
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(X, Y - S * 0.97, S * 0.07, 0, TAU); ctx.fill();
  ctx.fillStyle = TEAM_COLORS[team];
  ctx.beginPath();
  ctx.moveTo(X + S * 0.04, Y - S * 0.92);
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    ctx.lineTo(X + S * 0.04 + k * S * 0.55, Y - S * 0.92 + Math.sin(t * 6 + k * 4) * S * 0.05 * k);
  }
  for (let i = 6; i >= 0; i--) {
    const k = i / 6;
    ctx.lineTo(X + S * 0.04 + k * S * 0.55, Y - S * 0.58 + Math.sin(t * 6 + k * 4) * S * 0.05 * k);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = TEAM_DARK[team]; ctx.lineWidth = 1.5; ctx.stroke();
  // a little face: asleep, waking up or screaming
  const wake = mood?.wake ?? 0, loud = !!mood?.loud;
  const cx = X + S * 0.32, cy = Y - S * 0.77 + Math.sin(t * 6 + 2) * S * 0.025;
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(1, S * 0.035); ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const ex = cx + side * S * 0.1, ey = cy - S * 0.03;
    if (wake < 0.5 && !loud) { ctx.beginPath(); ctx.arc(ex, ey, S * 0.045, 0.15, Math.PI - 0.15); ctx.stroke(); }
    else {
      const r = S * (loud ? 0.07 : 0.05);
      ctx.beginPath(); ctx.arc(ex, ey, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1b1b2a'; ctx.beginPath(); ctx.arc(ex, ey, r * 0.45, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff';
    }
  }
  if (loud) { ctx.fillStyle = '#1b1b2a'; ctx.beginPath(); ctx.ellipse(cx, cy + S * 0.09, S * 0.07, S * (0.06 + Math.abs(Math.sin(t * 14)) * 0.04), 0, 0, TAU); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(cx, cy + S * 0.05, S * 0.03, 0, Math.PI); ctx.stroke(); }
  ctx.lineCap = 'butt';
  ctx.globalAlpha = a;
}

/** Little z's floating off a sleeping flag. */
function zees(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, t: number) {
  ctx.textAlign = 'center';
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.4 + i / 2) % 1;
    ctx.fillStyle = `rgba(255,255,255,${(1 - k) * 0.9})`;
    ctx.font = `800 ${S * (0.18 + k * 0.14)}px system-ui, sans-serif`;
    ctx.fillText('z', X + S * (0.5 + k * 0.35), Y - S * (0.95 + k * 0.6));
  }
}

function bubble(ctx: CanvasRenderingContext2D, X: number, Y: number, size: number, text: string, loud: boolean) {
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size, h = size * 1.6;
  ctx.fillStyle = loud ? '#fff3c4' : 'rgba(255,255,255,.88)';
  ctx.strokeStyle = loud ? '#e53935' : 'rgba(0,0,0,.35)'; ctx.lineWidth = loud ? 3 : 1.5;
  ctx.beginPath(); ctx.roundRect(X - w / 2, Y - h / 2, w, h, h * 0.4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = loud ? '#b71c1c' : '#37415a';
  ctx.fillText(text, X, Y + size * 0.05);
  ctx.textBaseline = 'alphabetic';
}

export interface CharOpts { swing: number; t: number; blocked: boolean; zip: boolean; }

/** One of the three characters, standing at (X, Y) facing f, S pixels per tile. */
export function character(ctx: CanvasRenderingContext2D, ch: number, team: Team, X: number, Y: number, f: number, S: number, o: CharOpts) {
  const tc = TEAM_COLORS[team], dark = TEAM_DARK[team];
  const r = S * 0.34;
  // team ring on the ground
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(X, Y + r * 0.85, r * 1.05, r * 0.38, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = tc; ctx.lineWidth = Math.max(2, S * 0.07);
  ctx.beginPath(); ctx.ellipse(X, Y + r * 0.85, r * 1.05, r * 0.38, 0, 0, TAU); ctx.stroke();

  // the bat, behind or in front depending on which way you face
  const batInFront = Math.sin(f) > 0;
  const drawBat = () => {
    const swinging = o.swing >= 0 && o.swing < 0.25;
    const sweep = swinging ? -1.2 + (o.swing / 0.25) * 2.4 : 0.9;
    const a = f + sweep;
    const hx = X + Math.cos(f + 0.9) * r * 0.7, hy = Y - r * 0.1 + Math.sin(f + 0.9) * r * 0.5;
    const len = S * 0.75;
    ctx.strokeStyle = '#a8743d'; ctx.lineCap = 'round';
    ctx.lineWidth = S * 0.1;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(a) * len, hy + Math.sin(a) * len * 0.8); ctx.stroke();
    ctx.lineWidth = S * 0.16;
    ctx.beginPath(); ctx.moveTo(hx + Math.cos(a) * len * 0.55, hy + Math.sin(a) * len * 0.44); ctx.lineTo(hx + Math.cos(a) * len, hy + Math.sin(a) * len * 0.8); ctx.stroke();
    ctx.lineCap = 'butt';
    if (swinging) {
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = S * 0.06;
      ctx.beginPath(); ctx.arc(X, Y, S * 1.1, f - 1.1, f - 1.1 + (o.swing / 0.25) * 2.2); ctx.stroke();
    }
  };
  if (!batInFront) drawBat();

  const ex = Math.cos(f) * r * 0.28, ey = Math.sin(f) * r * 0.15;
  if (ch === GHOSTLY) {
    const bob = Math.sin(o.t * 4) * S * 0.04;
    const top = Y - r * 1.15 + bob;
    ctx.fillStyle = '#eef1ff'; ctx.strokeStyle = '#b9bfe0'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(X - r, Y + r * 0.6 + bob);
    ctx.lineTo(X - r, top + r);
    ctx.arc(X, top + r, r, Math.PI, 0);
    ctx.lineTo(X + r, Y + r * 0.6 + bob);
    for (let i = 0; i < 4; i++) {
      const x2 = X + r - ((i + 0.5) * r * 2) / 4, x3 = X + r - ((i + 1) * r * 2) / 4;
      ctx.quadraticCurveTo(x2, Y + r * (i % 2 ? 0.95 : 0.3) + bob, x3, Y + r * 0.6 + bob);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // team bandana
    ctx.fillStyle = tc;
    ctx.fillRect(X - r, top + r * 1.25, r * 2, r * 0.32);
    ctx.fillStyle = '#1b1b2a';
    ctx.beginPath(); ctx.ellipse(X - r * 0.35 + ex, top + r * 0.85 + ey, r * 0.14, r * 0.22, 0, 0, TAU); ctx.ellipse(X + r * 0.35 + ex, top + r * 0.85 + ey, r * 0.14, r * 0.22, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(X + ex, top + r * 1.12 + ey, r * 0.12, r * 0.08, 0, 0, TAU); ctx.fill();
  } else if (ch === ZIP) {
    if (o.zip) {
      ctx.strokeStyle = 'rgba(255,210,63,.8)'; ctx.lineWidth = S * 0.06;
      for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(X - Math.cos(f) * S * 0.5, Y - r * 0.4 + i * r * 0.4 - Math.sin(f) * S * 0.5); ctx.lineTo(X - Math.cos(f) * S * 1.4, Y - r * 0.4 + i * r * 0.4 - Math.sin(f) * S * 1.4); ctx.stroke(); }
    }
    // legs
    const step = Math.sin(o.t * 14) * r * 0.25;
    ctx.fillStyle = '#333';
    ctx.fillRect(X - r * 0.45, Y + r * 0.2 + step * 0.3, r * 0.3, r * 0.55);
    ctx.fillRect(X + r * 0.15, Y + r * 0.2 - step * 0.3, r * 0.3, r * 0.55);
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#c49a00'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(X, Y - r * 0.35, r * 0.78, r * 0.85, 0, 0, TAU); ctx.fill(); ctx.stroke();
    // lightning bolt
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(X + r * 0.1, Y - r * 0.55); ctx.lineTo(X - r * 0.25, Y - r * 0.1); ctx.lineTo(X, Y - r * 0.1); ctx.lineTo(X - r * 0.15, Y + r * 0.3); ctx.lineTo(X + r * 0.3, Y - r * 0.25); ctx.lineTo(X + r * 0.05, Y - r * 0.25); ctx.closePath(); ctx.fill();
    // team headband and goggles
    ctx.fillStyle = tc; ctx.fillRect(X - r * 0.78, Y - r * 0.95, r * 1.56, r * 0.28);
    ctx.fillStyle = '#1b1b2a';
    ctx.beginPath(); ctx.arc(X - r * 0.28 + ex, Y - r * 0.82 + ey, r * 0.13, 0, TAU); ctx.arc(X + r * 0.28 + ex, Y - r * 0.82 + ey, r * 0.13, 0, TAU); ctx.fill();
    // tail streamer
    ctx.strokeStyle = dark; ctx.lineWidth = S * 0.05;
    ctx.beginPath(); ctx.moveTo(X - Math.cos(f) * r * 0.7, Y - r * 0.85); ctx.quadraticCurveTo(X - Math.cos(f) * r * 1.3, Y - r * 1.1 + Math.sin(o.t * 10) * r * 0.2, X - Math.cos(f) * r * 1.6, Y - r * 0.7); ctx.stroke();
  } else {
    // Blocker: big and square, with a team helmet
    const w = r * 1.9, h = r * 1.8;
    if (o.blocked) {
      ctx.fillStyle = 'rgba(255,215,64,.35)';
      ctx.strokeStyle = '#ffd740'; ctx.lineWidth = S * 0.08;
      ctx.beginPath(); ctx.arc(X, Y - r * 0.4, S * 0.7 + Math.sin(o.t * 20) * S * 0.03, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#8d6e63'; ctx.strokeStyle = '#4e342e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(X - w / 2, Y - h * 0.82, w, h, r * 0.25); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a1887f'; ctx.fillRect(X - w / 2 + 3, Y - h * 0.82 + 3, w - 6, h * 0.22);
    ctx.fillStyle = tc;
    ctx.beginPath(); ctx.roundRect(X - w / 2 - 1, Y - h * 0.95, w + 2, h * 0.38, [r * 0.3, r * 0.3, 2, 2]); ctx.fill();
    ctx.fillStyle = '#1b1b2a';
    ctx.fillRect(X - w * 0.32 + ex, Y - h * 0.5 + ey, w * 0.64, h * 0.12);
    ctx.fillStyle = '#fff';
    ctx.fillRect(X - w * 0.24 + ex, Y - h * 0.48 + ey, w * 0.12, h * 0.07);
    ctx.fillRect(X + w * 0.12 + ex, Y - h * 0.48 + ey, w * 0.12, h * 0.07);
    // fists
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath(); ctx.arc(X - w / 2 - r * 0.1, Y - h * 0.15, r * 0.22, 0, TAU); ctx.arc(X + w / 2 + r * 0.1, Y - h * 0.15, r * 0.22, 0, TAU); ctx.fill();
  }
  if (batInFront) drawBat();
}
