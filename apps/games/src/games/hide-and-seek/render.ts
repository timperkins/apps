// H&S drawing: top-down village, characters, the bat, and the dark where you can't see.
import { BURP, NOISES } from './noises';
import {
  BARREL, BUSH, CRATE, FENCE, FLOWERS, GRASS, HAY, LOG, PAD, PLAZA, PUMPKIN, ROAD, STONE, TREE, WALL, WATER,
  canSee, sightPolygon, type GameMap,
} from './map';
import { animal, isAnimal } from './props';
import { modOn } from '../../hub/mods/state';
import { CHARACTERS, ECHO, HIDER, MOSS, SEEKER, SPOOK, VIEW, WATCH, type Decoy, type P, type Phase } from './sim';

export interface Look { name: string; color: string; ch: number; }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string; }

export interface View {
  map: GameMap;
  me: P | null;
  players: P[];
  decoys: Decoy[];
  look: (id: number) => Look;
  phase: Phase;
  time: number;
  particles: Particle[];
  cam: { x: number; y: number };
  gems: number[][];
  /** Everybody shows until this host time (Advanced mode's radar). */ radar: number;
  /** Prop Hunt: the animals, who's jumping from a stomp until when, and who's walking. */
  animals?: { k: number; x: number; y: number; f: number; walking: boolean }[];
  wiggle?: Map<number, number>; moving?: Set<number>;
  stomps?: { x: number; y: number; at: number }[];
}

const TAU = Math.PI * 2;

export function tileSize(w: number, h: number) {
  return Math.max(28, Math.min(58, Math.min(w, h) / 15));
}

/** Who you can see right now. Teammates always; others only in your line of sight. */
export function canSeePlayer(v: View, o: P) {
  const me = v.me;
  if (!me || o.id === me.id) return true;
  const fog = (v.phase === 'hide' || v.phase === 'seek') && (me.role === HIDER || me.role === SEEKER);
  if (o.role === WATCH) return me.role === WATCH;
  if (!fog) return true;
  if (o.role === me.role) return true;
  if (v.time < v.radar && v.phase === 'seek') return true;
  if (me.role === SEEKER && modOn('xray') && v.phase === 'seek') return true;
  if (me.role === SEEKER && o.ch === SPOOK && v.time < o.ab) return false;
  if (me.role === SEEKER && v.phase === 'hide') return false;
  return canSee(v.map, me.x, me.y, o.x, o.y, VIEW);
}

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const S = tileSize(W, H);
  const m = v.map;
  const ox = W / 2 - v.cam.x * S, oy = H / 2 - v.cam.y * S;
  const px = (x: number) => ox + x * S, py = (y: number) => oy + y * S;
  ctx.fillStyle = '#2f5d34';
  ctx.fillRect(0, 0, W, H);
  const x0 = Math.max(0, Math.floor(v.cam.x - W / 2 / S) - 1), x1 = Math.min(m.w - 1, Math.ceil(v.cam.x + W / 2 / S) + 1);
  const y0 = Math.max(0, Math.floor(v.cam.y - H / 2 / S) - 1), y1 = Math.min(m.h - 1, Math.ceil(v.cam.y + H / 2 / S) + 1);

  // ground
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = m.tiles[y * m.w + x];
    const X = px(x), Y = py(y);
    const g = t === ROAD ? ROAD : t === PLAZA || t === PAD ? PLAZA : t === WATER ? WATER : GRASS;
    ground(ctx, g, X, Y, S, x, y, v.time);
    if (t === FLOWERS) flowers(ctx, X, Y, S, x, y);
    if (t === PAD) pad(ctx, X, Y, S, m.pads.find((p) => p.x === x && p.y === y)?.ch ?? 0, v.time);
  }
  // blocks, fences, house walls
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = m.tiles[y * m.w + x];
    const X = px(x), Y = py(y);
    if (t === FENCE) fence(ctx, m, x, y, X, Y, S);
    else if (t >= CRATE) block(ctx, t, X, Y, S);
    else if (t === TREE) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(X + S * 0.55, Y + S * 0.62, S * 0.5, S * 0.32, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#6b4424'; ctx.fillRect(X + S * 0.42, Y + S * 0.45, S * 0.16, S * 0.35); }
  }

  // Prop Hunt's animals
  for (const a of v.animals ?? []) {
    if (!v.me || (v.phase !== 'end' && !canSee(m, v.me.x, v.me.y, a.x, a.y, VIEW))) continue;
    animal(ctx, a.k, px(a.x), py(a.y), a.f, S, v.time + a.x, a.walking);
  }

  // players and fakes
  const people: { p: P; fake?: boolean }[] = v.players.filter((p) => canSeePlayer(v, p)).map((p) => ({ p }));
  for (const d of v.decoys) {
    const owner = v.players.find((p) => p.id === d.owner);
    if (!owner) continue;
    const fakeP: P = { ...owner, x: d.x, y: d.y, f: d.f, ab: 0, blk: 0, hurt: 0 };
    if (canSeePlayer(v, fakeP)) people.push({ p: fakeP, fake: true });
  }
  people.sort((a, b) => a.p.y - b.p.y);
  for (const { p, fake } of people) {
    const L = v.look(p.id);
    const X = px(p.x), Y = py(p.y);
    if (p.blk) {
      // a stomp makes fakes jump
      const w = v.time < (v.wiggle?.get(p.id) ?? 0) ? 1 : 0;
      drawProp(ctx, p.blk, X + w * Math.sin(v.time * 40) * S * 0.08, Y - w * Math.abs(Math.sin(v.time * 12)) * S * 0.3, p.f, S, v.time, !!v.moving?.has(p.id));
      if (v.me && (v.me.role === HIDER || p.id === v.me.id)) { ctx.strokeStyle = 'rgba(140,255,120,.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.strokeRect(X - S / 2 + 1, Y - S / 2 + 1, S - 2, S - 2); ctx.setLineDash([]); }
      continue;
    }
    let alpha = 1;
    if (p.ch === SPOOK && v.time < p.ab && !fake) alpha = 0.32;
    if (p.role === WATCH) alpha = 0.35;
    if (v.time < p.hurt && Math.floor(v.time * 10) % 2 === 0) alpha *= 0.4;
    if (fake && v.me && v.me.role === HIDER) alpha = 0.55;
    const swingAge = v.time - p.swing;
    character(ctx, L.ch, L.color, X, Y, p.f, S, { seeker: p.role === SEEKER, bat: v.phase === 'lobby' && swingAge >= 0 && swingAge < 0.25, alpha, swing: swingAge >= 0 && swingAge < 0.25 ? swingAge / 0.25 : -1, t: v.time + p.id });
  }


  // the dark outside what you can see
  const me = v.me;
  const fog = me && (v.phase === 'hide' || v.phase === 'seek') && (me.role === HIDER || me.role === SEEKER);
  if (fog && me) {
    const poly = sightPolygon(m, me.x, me.y, VIEW, 220);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(px(poly[0]), py(poly[1]));
    for (let i = 2; i < poly.length; i += 2) ctx.lineTo(px(poly[i]), py(poly[i + 1]));
    ctx.closePath();
    ctx.fillStyle = 'rgba(8,12,28,.62)';
    ctx.fill('evenodd');
    ctx.restore();
    // soft edge at the far end of your view
    const grd = ctx.createRadialGradient(px(me.x), py(me.y), S * (VIEW - 3), px(me.x), py(me.y), S * VIEW);
    grd.addColorStop(0, 'rgba(8,12,28,0)');
    grd.addColorStop(1, 'rgba(8,12,28,.62)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(px(me.x), py(me.y), S * VIEW, 0, TAU);
    ctx.fill();
  }

  // houses and tree tops go over the dark (you can't see through them anyway) and over people (good for hiding)
  for (const h of m.houses) {
    if (h.x > x1 + 1 || h.x + h.w < x0 - 1 || h.y > y1 + 1 || h.y + h.h < y0 - 1) continue;
    house(ctx, px(h.x), py(h.y), h.w * S, h.h * S, h.roof, S);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (m.tiles[y * m.w + x] === TREE) treeTop(ctx, px(x), py(y), S, x, y);

  // Advanced mode: gems shine through the dark, and the radar sweeps over everything
  for (const [gx, gy] of v.gems) {
    const X = px(gx), Y = py(gy) + Math.sin(v.time * 3 + gx) * S * 0.08;
    if (X < -S || X > W + S || Y < -S || Y > H + S) continue;
    ctx.fillStyle = 'rgba(120,230,255,.28)'; ctx.beginPath(); ctx.arc(X, Y, S * (0.42 + 0.05 * Math.sin(v.time * 5)), 0, TAU); ctx.fill();
    ctx.fillStyle = '#5fe0ff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X, Y - S * 0.27); ctx.lineTo(X + S * 0.22, Y - S * 0.05); ctx.lineTo(X, Y + S * 0.27); ctx.lineTo(X - S * 0.22, Y - S * 0.05); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (const s of v.stomps ?? []) {
    const k = (v.time - s.at) / 0.7;
    if (k < 0 || k > 1) continue;
    ctx.strokeStyle = `rgba(255,190,90,${1 - k})`; ctx.lineWidth = S * 0.22 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(px(s.x), py(s.y), S * 5.5 * k, 0, TAU); ctx.stroke();
  }
  if (v.time < v.radar) {
    const k = 1 - ((v.radar - v.time) % 1);
    ctx.strokeStyle = `rgba(110,255,150,${0.7 * (1 - k)})`; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, k * Math.hypot(W, H) / 2, 0, TAU); ctx.stroke();
  }

  // names and hearts on top
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const { p, fake } of people) {
    if (p.blk && v.me && v.me.role === SEEKER) continue;
    if (p.ch === SPOOK && v.time < p.ab && !fake && v.me?.id !== p.id && v.me?.role !== HIDER) continue;
    const L = v.look(p.id);
    const X = px(p.x), Y = py(p.y) - S * 0.78;
    const label = L.name + (p.role === SEEKER ? ' 🏏' : '');
    ctx.font = `700 ${Math.round(S * 0.3)}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = p.id === v.me?.id ? 'rgba(255,255,255,.92)' : 'rgba(10,14,24,.68)';
    roundRect(ctx, X - tw / 2, Y - S * 0.2, tw, S * 0.4, S * 0.2);
    ctx.fill();
    ctx.fillStyle = p.id === v.me?.id ? '#1b2333' : L.color;
    ctx.fillText(label, X, Y + 1);
    if (p.role === HIDER && v.phase !== 'lobby') {
      const hp = fake ? 2 : p.hp;
      ctx.font = `${Math.round(S * 0.28)}px system-ui, sans-serif`;
      ctx.fillText('❤️'.repeat(Math.max(0, hp)) + '🤍'.repeat(Math.max(0, 2 - hp)), X, Y - S * 0.36);
    }
  }

  // sparkles, puffs and words
  for (const q of v.particles) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = a;
    if (q.text) { ctx.font = `900 ${Math.round(S * q.size)}px system-ui, sans-serif`; ctx.fillStyle = q.color; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.strokeText(q.text, px(q.x), py(q.y)); ctx.fillText(q.text, px(q.x), py(q.y)); }
    else { ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(px(q.x), py(q.y), S * q.size * (0.5 + a * 0.5), 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

/** What a hider turned into. */
function drawProp(ctx: CanvasRenderingContext2D, k: number, X: number, Y: number, f: number, S: number, t: number, walking: boolean) {
  if (isAnimal(k)) animal(ctx, k, X, Y, f, S, t, walking);
  else if (k === TREE) {
    ctx.fillStyle = '#6b4424'; ctx.fillRect(X - S * 0.08, Y - S * 0.05, S * 0.16, S * 0.35);
    treeTop(ctx, X - S / 2, Y - S / 2, S, 3, 7);
  } else block(ctx, k, X - S / 2, Y - S / 2, S);
}

/** How long a noise's ring stays, in seconds. */
export const RING_TIME = 4.5;
/** The noises you heard, right through the dark: a ring where it came from, or an arrow at the edge of the screen. */
export function drawNoises(ctx: CanvasRenderingContext2D, W: number, H: number, cam: { x: number; y: number }, rings: { x: number; y: number; n: number; at: number; mine: boolean }[], t: number) {
  const S = tileSize(W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const q of rings) {
    const N = NOISES[q.n], age = t - q.at, a = Math.min(1, (RING_TIME - age) / 1.2) * (q.mine ? 0.55 : 1);
    const X = W / 2 + (q.x - cam.x) * S, Y = H / 2 + (q.y - cam.y) * S, r = Math.max(0.55, N.r) * S;
    ctx.save();
    ctx.globalAlpha = a;
    const M = 46;
    if (X > M && X < W - M && Y > M && Y < H - M) {
      ctx.strokeStyle = N.color; ctx.fillStyle = N.color;
      ctx.globalAlpha = a * 0.16; ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.fill();
      ctx.globalAlpha = a; ctx.lineWidth = 3; ctx.setLineDash(N.r ? [10, 8] : []); ctx.beginPath(); ctx.arc(X, Y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      // waves going out, more for the louder ones
      for (let i = 0; i < (q.n === BURP ? 4 : 2); i++) { const k = age * 0.9 - i * 0.22; if (k <= 0 || k >= 1) continue; ctx.globalAlpha = a * (1 - k); ctx.lineWidth = q.n === BURP ? 7 : 3; ctx.beginPath(); ctx.arc(X, Y, r + k * S * (q.n === BURP ? 6 : 2), 0, TAU); ctx.stroke(); }
      ctx.globalAlpha = a;
      const pop = Math.min(1, age * 5), size = (q.n === BURP ? 34 : 20) * (0.5 + 0.5 * pop), shake = q.n === BURP && age < 1.3 ? Math.sin(age * 70) * 3 : 0;
      ctx.font = `900 ${size}px system-ui, sans-serif`; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,14,24,.85)';
      const s = `${N.icon} ${N.say}`, ly = Math.max(70, Y - r - size * 0.7);
      ctx.strokeText(s, X + shake, ly); ctx.fillText(s, X + shake, ly);
    } else {
      const ang = Math.atan2(Y - H / 2, X - W / 2), kx = (W / 2 - M) / Math.abs(Math.cos(ang) || 1e-6), ky = (H / 2 - M) / Math.abs(Math.sin(ang) || 1e-6), d = Math.min(kx, ky);
      ctx.translate(W / 2 + Math.cos(ang) * d, H / 2 + Math.sin(ang) * d);
      const beat = 1 + Math.sin(age * 9) * 0.08;
      ctx.scale(beat, beat);
      ctx.save(); ctx.rotate(ang); ctx.fillStyle = N.color; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(18, -15); ctx.lineTo(18, 15); ctx.fill(); ctx.restore();
      ctx.fillStyle = 'rgba(14,20,34,.92)'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
      ctx.strokeStyle = N.color; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '22px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(N.icon, 0, -3);
      ctx.font = '800 10px system-ui, sans-serif'; ctx.fillText(`${Math.round(Math.hypot(q.x - cam.x, q.y - cam.y))} steps`, 0, 15);
    }
    ctx.restore();
  }
}

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ground(ctx: CanvasRenderingContext2D, t: number, X: number, Y: number, S: number, x: number, y: number, time: number) {
  const r = hash(x, y);
  if (t === GRASS) {
    ctx.fillStyle = r < 0.5 ? '#6fb24e' : '#69ab49';
    ctx.fillRect(X, Y, S + 1, S + 1);
    if (r > 0.75) { ctx.fillStyle = '#5c9a3e'; ctx.fillRect(X + r * S * 0.6, Y + S * 0.3, 2, S * 0.18); ctx.fillRect(X + r * S * 0.6 + 4, Y + S * 0.34, 2, S * 0.14); }
  } else if (t === ROAD) {
    ctx.fillStyle = r < 0.5 ? '#c9b48a' : '#c4ae84';
    ctx.fillRect(X, Y, S + 1, S + 1);
    if (r > 0.8) { ctx.fillStyle = '#ad9870'; ctx.beginPath(); ctx.arc(X + S * r, Y + S * (1 - r), S * 0.06, 0, TAU); ctx.fill(); }
  } else if (t === PLAZA) {
    ctx.fillStyle = '#c8c3b8';
    ctx.fillRect(X, Y, S + 1, S + 1);
    ctx.strokeStyle = '#aaa59a';
    ctx.lineWidth = 1;
    ctx.strokeRect(X + 0.5, Y + 0.5, S / 2, S / 2);
    ctx.strokeRect(X + S / 2 + 0.5, Y + S / 2 + 0.5, S / 2, S / 2);
  } else if (t === WATER) {
    ctx.fillStyle = '#3d8fd1';
    ctx.fillRect(X, Y, S + 1, S + 1);
    const w = Math.sin(time * 2 + x * 0.9 + y * 0.6);
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X + S * 0.2, Y + S * (0.45 + w * 0.06));
    ctx.quadraticCurveTo(X + S * 0.4, Y + S * 0.35, X + S * 0.6, Y + S * (0.45 + w * 0.06));
    ctx.stroke();
  }
}

function flowers(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, x: number, y: number) {
  const cols = ['#ffd93d', '#ff6b9d', '#fff', '#b388ff'];
  for (let i = 0; i < 4; i++) {
    const a = hash(x * 4 + i, y), b = hash(y * 4 + i, x);
    ctx.fillStyle = cols[i];
    ctx.beginPath();
    ctx.arc(X + S * (0.15 + a * 0.7), Y + S * (0.15 + b * 0.7), S * 0.07, 0, TAU);
    ctx.fill();
  }
}

function pad(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, ch: number, time: number) {
  const c = CHARACTERS[ch];
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(X + S / 2, Y + S / 2, S * 0.48, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d9a52b'; ctx.lineWidth = 3; ctx.stroke();
  ctx.globalAlpha = 0.45 + Math.sin(time * 3 + ch) * 0.15;
  character(ctx, ch, '#ffd23f', X + S / 2, Y + S / 2, Math.PI / 2, S * 0.8, { seeker: false, alpha: 1, swing: -1, t: time });
  ctx.globalAlpha = 1;
  ctx.font = `800 ${Math.round(S * 0.28)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#3b2a12';
  ctx.fillText(c.short, X + S / 2, Y - S * 0.25);
}

function fence(ctx: CanvasRenderingContext2D, m: GameMap, x: number, y: number, X: number, Y: number, S: number) {
  const at = (a: number, b: number) => a >= 0 && b >= 0 && a < m.w && b < m.h && m.tiles[b * m.w + a] === FENCE;
  ctx.fillStyle = '#9a6b3d';
  ctx.strokeStyle = '#6e4a27';
  ctx.lineWidth = Math.max(2, S * 0.08);
  ctx.beginPath();
  if (at(x - 1, y) || at(x + 1, y) || (!at(x, y - 1) && !at(x, y + 1))) { ctx.moveTo(at(x - 1, y) ? X : X + S / 2, Y + S * 0.45); ctx.lineTo(at(x + 1, y) ? X + S : X + S / 2, Y + S * 0.45); ctx.moveTo(at(x - 1, y) ? X : X + S / 2, Y + S * 0.65); ctx.lineTo(at(x + 1, y) ? X + S : X + S / 2, Y + S * 0.65); }
  if (at(x, y - 1) || at(x, y + 1)) { ctx.moveTo(X + S * 0.42, at(x, y - 1) ? Y : Y + S / 2); ctx.lineTo(X + S * 0.42, at(x, y + 1) ? Y + S : Y + S / 2); ctx.moveTo(X + S * 0.58, at(x, y - 1) ? Y : Y + S / 2); ctx.lineTo(X + S * 0.58, at(x, y + 1) ? Y + S : Y + S / 2); }
  ctx.stroke();
  ctx.fillRect(X + S * 0.38, Y + S * 0.3, S * 0.24, S * 0.45);
}

export function block(ctx: CanvasRenderingContext2D, t: number, X: number, Y: number, S: number) {
  const c = X + S / 2, d = Y + S / 2;
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath(); ctx.ellipse(c + S * 0.06, d + S * 0.36, S * 0.42, S * 0.14, 0, 0, TAU); ctx.fill();
  ctx.lineWidth = Math.max(1.5, S * 0.05);
  switch (t) {
    case CRATE:
      ctx.fillStyle = '#c08a4a'; ctx.fillRect(X + S * 0.08, Y + S * 0.08, S * 0.84, S * 0.84);
      ctx.strokeStyle = '#7a5226'; ctx.strokeRect(X + S * 0.08, Y + S * 0.08, S * 0.84, S * 0.84);
      ctx.beginPath(); ctx.moveTo(X + S * 0.12, Y + S * 0.12); ctx.lineTo(X + S * 0.88, Y + S * 0.88); ctx.moveTo(X + S * 0.88, Y + S * 0.12); ctx.lineTo(X + S * 0.12, Y + S * 0.88); ctx.stroke();
      break;
    case HAY:
      ctx.fillStyle = '#e9c45a'; roundRect(ctx, X + S * 0.06, Y + S * 0.16, S * 0.88, S * 0.72, S * 0.14); ctx.fill();
      ctx.strokeStyle = '#b48a2c'; ctx.stroke();
      ctx.beginPath(); for (let i = 1; i < 4; i++) { ctx.moveTo(X + S * 0.1, Y + S * (0.16 + i * 0.18)); ctx.lineTo(X + S * 0.9, Y + S * (0.16 + i * 0.18)); } ctx.stroke();
      ctx.strokeStyle = '#a0522d'; ctx.beginPath(); ctx.moveTo(X + S * 0.3, Y + S * 0.16); ctx.lineTo(X + S * 0.3, Y + S * 0.88); ctx.moveTo(X + S * 0.7, Y + S * 0.16); ctx.lineTo(X + S * 0.7, Y + S * 0.88); ctx.stroke();
      break;
    case BARREL:
      ctx.fillStyle = '#9c5f2f'; ctx.beginPath(); ctx.arc(c, d, S * 0.36, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#4b4b52'; ctx.lineWidth = Math.max(2, S * 0.07); ctx.beginPath(); ctx.arc(c, d, S * 0.36, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(c, d, S * 0.22, 0, TAU); ctx.stroke();
      break;
    case STONE:
      ctx.fillStyle = '#9aa0a8'; ctx.beginPath();
      ctx.moveTo(X + S * 0.15, Y + S * 0.7); ctx.lineTo(X + S * 0.22, Y + S * 0.28); ctx.lineTo(X + S * 0.55, Y + S * 0.12); ctx.lineTo(X + S * 0.86, Y + S * 0.35); ctx.lineTo(X + S * 0.88, Y + S * 0.78); ctx.lineTo(X + S * 0.5, Y + S * 0.9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#6b7079'; ctx.stroke();
      ctx.fillStyle = '#b9bec5'; ctx.beginPath(); ctx.ellipse(X + S * 0.45, Y + S * 0.35, S * 0.14, S * 0.08, -0.4, 0, TAU); ctx.fill();
      break;
    case BUSH:
      ctx.fillStyle = '#2f7d32';
      for (const [a, b, r] of [[0.32, 0.55, 0.26], [0.68, 0.55, 0.26], [0.5, 0.35, 0.28], [0.5, 0.65, 0.26]]) { ctx.beginPath(); ctx.arc(X + S * a, Y + S * b, S * r, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#3f9a43'; ctx.beginPath(); ctx.arc(X + S * 0.42, Y + S * 0.38, S * 0.14, 0, TAU); ctx.fill();
      break;
    case PUMPKIN:
      ctx.fillStyle = '#ef8a25';
      for (const a of [0.3, 0.7, 0.5]) { ctx.beginPath(); ctx.ellipse(X + S * a, d + S * 0.05, S * 0.2, S * 0.3, 0, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#b85f10'; ctx.beginPath(); ctx.ellipse(c, d + S * 0.05, S * 0.38, S * 0.3, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#4c7a2a'; ctx.fillRect(c - S * 0.04, Y + S * 0.12, S * 0.08, S * 0.14);
      break;
    case LOG:
      ctx.fillStyle = '#8a5a30'; roundRect(ctx, X + S * 0.04, Y + S * 0.3, S * 0.92, S * 0.42, S * 0.2); ctx.fill();
      ctx.strokeStyle = '#5c3a1c'; ctx.stroke();
      ctx.fillStyle = '#d9b07a'; ctx.beginPath(); ctx.ellipse(X + S * 0.82, Y + S * 0.51, S * 0.1, S * 0.19, 0, 0, TAU); ctx.fill(); ctx.stroke();
      break;
  }
}

function house(ctx: CanvasRenderingContext2D, X: number, Y: number, w: number, h: number, roof: string, S: number) {
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(X + S * 0.15, Y + S * 0.2, w, h);
  // front wall at the bottom with a door and windows
  const wallH = Math.min(S * 0.9, h * 0.35);
  ctx.fillStyle = '#efe2c6';
  ctx.fillRect(X, Y + h - wallH, w, wallH);
  ctx.fillStyle = '#7a4a26';
  ctx.fillRect(X + w / 2 - S * 0.22, Y + h - wallH * 0.85, S * 0.44, wallH * 0.85);
  ctx.fillStyle = '#9fd3ea';
  ctx.fillRect(X + S * 0.4, Y + h - wallH * 0.75, S * 0.4, wallH * 0.4);
  ctx.fillRect(X + w - S * 0.8, Y + h - wallH * 0.75, S * 0.4, wallH * 0.4);
  // roof
  const rh = h - wallH;
  ctx.fillStyle = roof;
  ctx.fillRect(X - 2, Y, w + 4, rh);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.fillRect(X - 2, Y, w + 4, rh / 2);
  ctx.strokeStyle = 'rgba(0,0,0,.25)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X - 2, Y + rh / 2); ctx.lineTo(X + w + 2, Y + rh / 2); ctx.stroke();
  ctx.strokeRect(X - 2, Y, w + 4, rh);
  ctx.fillStyle = '#8a8f99';
  ctx.fillRect(X + w * 0.72, Y + rh * 0.08, S * 0.35, S * 0.45);
}

function treeTop(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, x: number, y: number) {
  const r = hash(x, y);
  ctx.fillStyle = r < 0.5 ? '#2e7a3a' : '#357f33';
  ctx.beginPath(); ctx.arc(X + S * 0.5, Y + S * 0.3, S * (0.6 + r * 0.1), 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.beginPath(); ctx.arc(X + S * 0.36, Y + S * 0.14, S * 0.28, 0, TAU); ctx.fill();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** One of the four characters, at pixel (X, Y), size S, facing angle f. */
export function character(ctx: CanvasRenderingContext2D, ch: number, color: string, X: number, Y: number, f: number, S: number,
  o: { seeker: boolean; /** Swinging a bat in the lobby. */ bat?: boolean; alpha: number; swing: number; t: number }) {
  ctx.save();
  ctx.globalAlpha *= o.alpha;
  ctx.translate(X, Y);
  // ring in the player's colour
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(0, S * 0.3, S * 0.34, S * 0.12, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(2, S * 0.06);
  ctx.beginPath(); ctx.ellipse(0, S * 0.3, S * 0.36, S * 0.13, 0, 0, TAU); ctx.stroke();
  const bob = Math.sin(o.t * 6) * S * 0.02;
  const fx = Math.cos(f), fy = Math.sin(f);
  const s = S;
  ctx.translate(0, bob);
  if (ch === SPOOK) {
    ctx.fillStyle = '#f4f6ff';
    ctx.beginPath();
    ctx.moveTo(-s * 0.28, s * 0.22);
    ctx.lineTo(-s * 0.28, -s * 0.1);
    ctx.arc(0, -s * 0.1, s * 0.28, Math.PI, 0);
    ctx.lineTo(s * 0.28, s * 0.22);
    for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(s * (0.28 - (i + 0.5) * 0.14), s * (0.32 + Math.sin(o.t * 8 + i) * 0.04), s * (0.28 - (i + 1) * 0.14), s * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9cde8'; ctx.lineWidth = 1.5; ctx.stroke();
    eyes(ctx, s, fx, fy, -0.12, '#2a2a3a');
    ctx.fillStyle = '#2a2a3a'; ctx.beginPath(); ctx.ellipse(fx * s * 0.06, s * 0.04 + fy * s * 0.04, s * 0.05, s * 0.07, 0, 0, TAU); ctx.fill();
  } else if (ch === MOSS) {
    ctx.fillStyle = '#4f9a3a';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.32, s * 0.3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3c7d2b';
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.28, Math.sin(a) * s * 0.26, s * 0.08, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#7cc45a'; ctx.beginPath(); ctx.arc(-s * 0.12, -s * 0.18, s * 0.07, 0, TAU); ctx.arc(s * 0.14, -s * 0.2, s * 0.05, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8d24a'; ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.24, s * 0.04, 0, TAU); ctx.fill();
    eyes(ctx, s, fx, fy, -0.04, '#1d2a12');
    ctx.strokeStyle = '#1d2a12'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(fx * s * 0.05, s * 0.06, s * 0.1, 0.2, Math.PI - 0.2); ctx.stroke();
  } else if (ch === 2) {
    // Zoomer the squirrel: big curly tail behind
    ctx.fillStyle = '#a8612a';
    ctx.beginPath(); ctx.ellipse(-fx * s * 0.28, -fy * s * 0.2 - s * 0.12, s * 0.18, s * 0.3, -fx * 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c27a3a';
    ctx.beginPath(); ctx.ellipse(0, s * 0.02, s * 0.22, s * 0.26, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2d2a8'; ctx.beginPath(); ctx.ellipse(fx * s * 0.04, s * 0.08, s * 0.12, s * 0.14, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c27a3a';
    ctx.beginPath(); ctx.moveTo(-s * 0.16, -s * 0.16); ctx.lineTo(-s * 0.2, -s * 0.34); ctx.lineTo(-s * 0.06, -s * 0.2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.16, -s * 0.16); ctx.lineTo(s * 0.2, -s * 0.34); ctx.lineTo(s * 0.06, -s * 0.2); ctx.fill();
    eyes(ctx, s, fx, fy, -0.08, '#1a1208');
    ctx.fillStyle = '#3a2210'; ctx.beginPath(); ctx.arc(fx * s * 0.08, -s * 0.01 + fy * s * 0.03, s * 0.035, 0, TAU); ctx.fill();
  } else if (ch === ECHO) {
    ctx.fillStyle = '#2f7de0';
    ctx.beginPath(); ctx.ellipse(-s * 0.22, s * 0.04, s * 0.1, s * 0.2, 0.4, 0, TAU); ctx.ellipse(s * 0.22, s * 0.04, s * 0.1, s * 0.2, -0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e64545';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.22, s * 0.28, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.ellipse(0, s * 0.16, s * 0.12, s * 0.08, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath(); ctx.moveTo(fx * s * 0.1 - s * 0.06, -s * 0.06); ctx.lineTo(fx * s * 0.3, -s * 0.02 + fy * s * 0.1); ctx.lineTo(fx * s * 0.1 + s * 0.06, -s * 0.06); ctx.fill();
    eyes(ctx, s, fx, fy, -0.14, '#111');
    ctx.fillStyle = '#e64545'; ctx.beginPath(); ctx.moveTo(-s * 0.04, -s * 0.26); ctx.lineTo(0, -s * 0.4); ctx.lineTo(s * 0.05, -s * 0.26); ctx.fill();
  }
  if (o.seeker || o.bat) {
    // red headband and the bat
    if (o.seeker) ctx.fillStyle = '#e53935', ctx.fillRect(-s * 0.26, -s * 0.26, s * 0.52, s * 0.07);
    const base = f + (o.swing >= 0 ? -1.2 + o.swing * 2.4 : 0.7);
    ctx.save();
    ctx.rotate(base);
    ctx.fillStyle = '#d8a35a'; ctx.strokeStyle = '#7a5226'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(s * 0.18, -s * 0.03); ctx.lineTo(s * 0.75, -s * 0.08); ctx.arc(s * 0.75, 0, s * 0.08, -Math.PI / 2, Math.PI / 2); ctx.lineTo(s * 0.18, s * 0.03); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (o.swing >= 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - o.swing)})`; ctx.lineWidth = s * 0.08;
      ctx.beginPath(); ctx.arc(0, 0, s * 0.8, f - 1.2, base); ctx.stroke();
    }
  }
  ctx.restore();
}

function eyes(ctx: CanvasRenderingContext2D, s: number, fx: number, fy: number, yo: number, pupil: string) {
  const ex = fx * s * 0.06, ey = s * yo + fy * s * 0.04;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(ex - s * 0.09, ey, s * 0.07, 0, TAU); ctx.arc(ex + s * 0.09, ey, s * 0.07, 0, TAU); ctx.fill();
  ctx.fillStyle = pupil;
  ctx.beginPath(); ctx.arc(ex - s * 0.09 + fx * s * 0.025, ey + fy * s * 0.025, s * 0.035, 0, TAU); ctx.arc(ex + s * 0.09 + fx * s * 0.025, ey + fy * s * 0.025, s * 0.035, 0, TAU); ctx.fill();
}

