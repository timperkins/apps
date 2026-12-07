// Deep Sneak drawing: the ocean, the submarine (drawn once into its own canvas), sea critters in diving
// helmets, ink splats, stations, and the dark beyond what you can see.
import {
  BELL, FLOOR, FURN, HATCHES, LIGHTS, MACH, OUT, ROOMS, TANK, TASKS, VALVES, WALL, sightPolygon, tileAt, type GameMap,
} from './map';
import { CRITTERS, DARK_VIEW, SNEAK_VIEW, VIEW, bodyColor, type Body, type P, type Phase, type SabKind } from './sim';

export interface Look { name: string; ch: number; color: string; }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string; }

export interface View {
  map: GameMap;
  me: P | null;
  sneak: boolean;
  mates: Set<number>;
  players: P[];
  bodies: Body[];
  look: (id: number) => Look;
  phase: Phase;
  time: number;
  sab: { kind: SabKind; valves: boolean[] };
  /** My tasks not done yet (fake ones for sneaks). */
  todo: Set<number>;
  particles: Particle[];
  cam: { x: number; y: number };
}

const TAU = Math.PI * 2;
const BASE = 48;

export function tileSize(w: number, h: number) {
  return Math.max(30, Math.min(62, Math.min(w, h) / 12.5));
}

/** How far I can see. */
export function viewRange(v: { me: P | null; sneak: boolean; sab: { kind: SabKind } }) {
  if (v.sneak) return SNEAK_VIEW;
  return v.sab.kind === 'lights' ? DARK_VIEW : VIEW;
}

/** Is fog on for me? (Ghosts and the lobby see everything.) */
export const fogOn = (v: { me: P | null; phase: Phase }) => !!v.me && v.me.alive && !v.me.spec && (v.phase === 'play');

function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

let cache: { m: GameMap; c: HTMLCanvasElement } | null = null;

/** The submarine, drawn once at BASE pixels per tile. */
function subCanvas(m: GameMap) {
  if (cache?.m === m) return cache.c;
  const c = document.createElement('canvas');
  c.width = m.w * BASE; c.height = m.h * BASE;
  const g = c.getContext('2d')!;
  const S = BASE;
  // floors
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y * m.w + x];
    if (t === OUT || t === WALL) continue;
    const r = m.room[y * m.w + x];
    const base = r >= 0 ? ROOMS[r].floor : ROOMS[10].floor;
    g.fillStyle = base;
    g.fillRect(x * S, y * S, S, S);
    // metal plates with rivets
    g.fillStyle = 'rgba(255,255,255,.05)';
    g.fillRect(x * S + 2, y * S + 2, S - 4, S - 4);
    g.strokeStyle = 'rgba(0,0,0,.22)';
    g.lineWidth = 1.5;
    g.strokeRect(x * S + 0.75, y * S + 0.75, S - 1.5, S - 1.5);
    g.fillStyle = 'rgba(0,0,0,.25)';
    for (const [dx, dy] of [[6, 6], [S - 6, 6], [6, S - 6], [S - 6, S - 6]]) { g.beginPath(); g.arc(x * S + dx, y * S + dy, 1.6, 0, TAU); g.fill(); }
    if (hash(x, y) < 0.06) { g.fillStyle = 'rgba(30,20,10,.18)'; g.beginPath(); g.ellipse(x * S + S * 0.5, y * S + S * 0.55, S * 0.3, S * 0.16, hash(y, x) * 3, 0, TAU); g.fill(); }
  }
  // walls: thick riveted steel, portholes on the hull
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (m.tiles[y * m.w + x] !== WALL) continue;
    const X = x * S, Y = y * S;
    const grd = g.createLinearGradient(X, Y, X, Y + S);
    grd.addColorStop(0, '#9aa7b6'); grd.addColorStop(1, '#5d6978');
    g.fillStyle = grd;
    g.fillRect(X, Y, S, S);
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.fillRect(X, Y + S - 5, S, 5);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(X, Y, S, 3);
    g.fillStyle = '#3e4652';
    for (const [dx, dy] of [[7, 9], [S - 7, 9], [7, S - 12], [S - 7, S - 12]]) { g.beginPath(); g.arc(X + dx, Y + dy, 2.2, 0, TAU); g.fill(); }
    const hull = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => tileAt(m, x + dx, y + dy) === OUT);
    if (hull && (x + y) % 4 === 0) {
      g.fillStyle = '#c9a24a';
      g.beginPath(); g.arc(X + S / 2, Y + S / 2, S * 0.34, 0, TAU); g.fill();
      const wg = g.createRadialGradient(X + S * 0.42, Y + S * 0.4, 2, X + S / 2, Y + S / 2, S * 0.26);
      wg.addColorStop(0, '#9fe6ff'); wg.addColorStop(1, '#1a6a96');
      g.fillStyle = wg;
      g.beginPath(); g.arc(X + S / 2, Y + S / 2, S * 0.25, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2;
      g.beginPath(); g.arc(X + S / 2, Y + S / 2, S * 0.18, Math.PI * 1.1, Math.PI * 1.5); g.stroke();
    }
  }
  // furniture and machines
  const seen = new Set<number>();
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const t = m.tiles[y * m.w + x];
    if ((t !== FURN && t !== MACH && t !== TANK) || seen.has(y * m.w + x)) continue;
    // find the whole block of this kind
    let w = 0; while (tileAt(m, x + w, y) === t && !seen.has(y * m.w + x + w)) w++;
    let h = 0; while (h < 20 && [...Array(w)].every((_, k) => tileAt(m, x + k, y + h) === t)) h++;
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) seen.add(yy * m.w + xx);
    furniture(g, t, x * S, y * S, w * S, h * S, S, m.room[y * m.w + x]);
  }
  // hatches (everyone sees the grates; only Sneaks can use them)
  for (const h of HATCHES) {
    const X = h.x * S, Y = h.y * S;
    g.fillStyle = '#2b3138'; g.beginPath(); g.arc(X, Y, S * 0.36, 0, TAU); g.fill();
    g.strokeStyle = '#7b8794'; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, S * 0.36, 0, TAU); g.stroke();
    g.lineWidth = 2;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(X - S * 0.26, Y + k * S * 0.1); g.lineTo(X + S * 0.26, Y + k * S * 0.1); g.stroke(); }
  }
  // room names on the floor
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${S * 0.42}px ui-rounded, system-ui, sans-serif`;
  ROOMS.forEach((r, i) => {
    if (i === 10) return;
    const cx = (r.x + r.w / 2) * S, cy = (r.y + (r.name === 'Bridge' || r.name === 'Engine Room' ? 1.2 : r.h - 0.9)) * S;
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.fillText(r.name.toUpperCase(), cx, cy);
  });
  cache = { m, c };
  return c;
}

function furniture(g: CanvasRenderingContext2D, t: number, X: number, Y: number, w: number, h: number, S: number, room: number) {
  const name = room >= 0 ? ROOMS[room].name : '';
  g.save();
  g.fillStyle = 'rgba(0,0,0,.25)';
  g.fillRect(X + 4, Y + 6, w, h);
  if (t === TANK) {
    g.fillStyle = '#1f6f8b'; g.fillRect(X, Y, w, h);
    const wg = g.createLinearGradient(X, Y, X, Y + h);
    wg.addColorStop(0, 'rgba(140,230,255,.55)'); wg.addColorStop(1, 'rgba(20,90,140,.2)');
    g.fillStyle = wg; g.fillRect(X, Y, w, h);
    g.fillStyle = '#e8c27a'; g.fillRect(X, Y + h - S * 0.3, w, S * 0.3);
    g.font = `${S * 0.55}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('🐠', X + w * 0.3, Y + h * 0.4); g.fillText('🐡', X + w * 0.7, Y + h * 0.6); g.fillText('🌿', X + w * 0.5, Y + h - S * 0.4);
    g.strokeStyle = '#cfefff'; g.lineWidth = 4; g.strokeRect(X + 2, Y + 2, w - 4, h - 4);
  } else if (t === MACH) {
    const grd = g.createLinearGradient(X, Y, X + w, Y + h);
    grd.addColorStop(0, '#7a8592'); grd.addColorStop(1, '#46505c');
    g.fillStyle = grd; g.fillRect(X, Y, w, h);
    g.strokeStyle = '#2d343c'; g.lineWidth = 3; g.strokeRect(X + 1.5, Y + 1.5, w - 3, h - 3);
    if (name === 'Engine Room') {
      for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#c9a24a' : '#a07c32'; g.fillRect(X + 6, Y + 10 + k * (h - 20) / 4, w - 12, 8); }
      g.fillStyle = '#ff7b39'; g.beginPath(); g.arc(X + w / 2, Y + h / 2, S * 0.3, 0, TAU); g.fill();
    } else if (name === 'Boiler') {
      g.fillStyle = '#a14b2a'; g.beginPath(); g.arc(X + w / 2, Y + h / 2, Math.min(w, h) * 0.42, 0, TAU); g.fill();
      g.fillStyle = '#ffb347'; g.beginPath(); g.arc(X + w / 2, Y + h / 2, Math.min(w, h) * 0.18, 0, TAU); g.fill();
    } else if (name === 'Ballast') {
      g.fillStyle = '#3a6f9a'; g.fillRect(X + 6, Y + 6, w - 12, h - 12);
      g.fillStyle = 'rgba(160,220,255,.5)'; g.fillRect(X + 6, Y + h * 0.5, w - 12, h * 0.5 - 6);
    } else {
      g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(X + w / 2, Y + h / 2, S * 0.18, 0, TAU); g.fill();
    }
  } else {
    // FURN: tables, beds, racks, consoles
    if (name === 'Med Bay' || name === 'Quarters') {
      g.fillStyle = '#d8dde4'; g.fillRect(X, Y, w, h);
      g.fillStyle = name === 'Quarters' ? '#5b7bd5' : '#e9f2f7'; g.fillRect(X + 3, Y + h * 0.3, w - 6, h * 0.7 - 3);
      g.fillStyle = '#fff'; g.fillRect(X + 4, Y + 4, w - 8, h * 0.22);
    } else if (name === 'Torpedo Bay') {
      g.fillStyle = '#4b5560'; g.fillRect(X, Y, w, h);
      for (let k = 0; k < w / S; k++) { g.fillStyle = '#9aa5b0'; g.beginPath(); g.ellipse(X + (k + 0.5) * S, Y + h / 2, S * 0.42, S * 0.24, 0, 0, TAU); g.fill(); g.fillStyle = '#e04848'; g.beginPath(); g.arc(X + (k + 0.5) * S + S * 0.3, Y + h / 2, S * 0.1, 0, TAU); g.fill(); }
    } else if (name === 'Sonar' || name === 'Bridge' && w < S * 3) {
      g.fillStyle = '#26323e'; g.fillRect(X, Y, w, h);
      g.fillStyle = '#2fe08a'; for (let k = 0; k < w / S; k++) { g.fillRect(X + k * S + 8, Y + 8, S - 16, h - 16); }
    } else {
      // round-cornered wooden table
      g.fillStyle = '#8b5e3c';
      rr(g, X, Y, w, h, S * 0.3); g.fill();
      g.fillStyle = '#a97448';
      rr(g, X + 4, Y + 4, w - 8, h - 8, S * 0.25); g.fill();
      if (name === 'Galley') { g.font = `${S * 0.5}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🍲', X + w * 0.3, Y + h / 2); g.fillText('🥖', X + w * 0.7, Y + h / 2); }
    }
  }
  g.restore();
}

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export const roundRect = rr;

/** Who I can see right now. */
export function canSeeP(v: View, o: P, visible: (x: number, y: number) => boolean) {
  const me = v.me;
  if (!me || o.id === me.id) return true;
  const ghostMe = !me.alive || me.spec;
  if (!o.alive || o.spec) return ghostMe || v.phase === 'lobby' || v.phase === 'end';
  if (o.hatch >= 0) return ghostMe || (v.sneak && v.mates.has(o.id));
  if (!fogOn(v)) return true;
  return visible(o.x, o.y);
}

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const S = tileSize(W, H);
  const m = v.map;
  const ox = W / 2 - v.cam.x * S, oy = H / 2 - v.cam.y * S;
  const px = (x: number) => ox + x * S, py = (y: number) => oy + y * S;
  ocean(ctx, W, H, v.time, ox, oy, S);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(subCanvas(m), ox, oy, m.w * S, m.h * S);

  // stations
  const flood = v.sab.kind === 'flood', dark = v.sab.kind === 'lights';
  for (const tk of TASKS) {
    const mine = v.todo.has(tk.id);
    station(ctx, px(tk.x), py(tk.y), S, tk.icon, mine ? (v.sneak ? '#ff8a8a' : '#ffe14d') : '', v.time);
  }
  station(ctx, px(LIGHTS.x), py(LIGHTS.y), S, '💡', dark ? '#ffe14d' : '', v.time);
  VALVES.forEach((vv, i) => station(ctx, px(vv.x), py(vv.y), S, '🔧', flood && !v.sab.valves[i] ? '#ff5252' : '', v.time));
  // the bell
  const bx = px(BELL.x), by = py(BELL.y);
  ctx.fillStyle = '#7a1c1c'; ctx.beginPath(); ctx.arc(bx, by, S * 0.46, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e53935'; ctx.beginPath(); ctx.arc(bx, by - 3, S * 0.38, 0, TAU); ctx.fill();
  ctx.font = `${S * 0.42}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🔔', bx, by - 3);

  // what I can see
  const me = v.me;
  const fog = fogOn(v) && me;
  const range = viewRange(v);
  let poly: number[] | null = null;
  if (fog && me) poly = sightPolygon(m, me.x, me.y, range, 160);
  const visible = (x: number, y: number) => {
    if (!poly || !me) return true;
    const d = Math.hypot(x - me.x, y - me.y);
    if (d > range) return false;
    // inside the sight polygon? check the ray in that direction
    const a = (Math.atan2(y - me.y, x - me.x) + TAU) % TAU;
    const i = Math.round((a / TAU) * 160) % 160;
    const rx = poly[i * 2] - me.x, ry = poly[i * 2 + 1] - me.y;
    return d <= Math.hypot(rx, ry) + 0.3;
  };

  // ink splats (bodies)
  for (const b of v.bodies) {
    if (fog && !visible(b.x, b.y)) continue;
    const L = v.look(b.id);
    inked(ctx, px(b.x), py(b.y), S, L.ch, bodyColor(L.ch, L.color));
  }

  // critters
  const people = v.players.filter((p) => canSeeP(v, p, visible)).sort((a, b) => a.y - b.y);
  for (const p of people) {
    const L = v.look(p.id);
    const ghost = !p.alive || p.spec;
    const inHatch = p.hatch >= 0;
    const moving = (p as P & { moving?: boolean }).moving;
    critter(ctx, L.ch, bodyColor(L.ch, L.color), px(p.x), py(p.y), S, {
      f: p.f, alpha: ghost ? 0.45 : inHatch ? 0.35 : 1, ghost, t: v.time + p.id * 0.7, walk: !!moving,
    });
    if (p.busy && !ghost) { ctx.font = `${S * 0.34}px sans-serif`; ctx.fillText('🔧', px(p.x) + S * 0.42, py(p.y) - S * 0.95); }
  }

  // particles
  for (const q of v.particles) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = a;
    if (q.text) {
      ctx.font = `900 ${Math.round(S * q.size)}px system-ui, sans-serif`;
      ctx.fillStyle = q.color; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3;
      ctx.strokeText(q.text, px(q.x), py(q.y)); ctx.fillText(q.text, px(q.x), py(q.y));
    } else {
      ctx.fillStyle = q.color;
      ctx.beginPath(); ctx.arc(px(q.x), py(q.y), S * q.size, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // the dark
  if (fog && me && poly) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.moveTo(px(poly[0]), py(poly[1]));
    for (let i = 2; i < poly.length; i += 2) ctx.lineTo(px(poly[i]), py(poly[i + 1]));
    ctx.closePath();
    ctx.fillStyle = dark ? 'rgba(2,6,16,.9)' : 'rgba(4,10,26,.72)';
    ctx.fill('evenodd');
    ctx.restore();
    const grd = ctx.createRadialGradient(px(me.x), py(me.y), S * Math.max(0.5, range - 2.5), px(me.x), py(me.y), S * range);
    grd.addColorStop(0, 'rgba(4,10,26,0)');
    grd.addColorStop(1, dark ? 'rgba(2,6,16,.9)' : 'rgba(4,10,26,.72)');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(px(me.x), py(me.y), S * range, 0, TAU); ctx.fill();
  }
  // flood: water rising, red alarm light
  if (flood) {
    const pulse = (Math.sin(v.time * 6) + 1) / 2;
    ctx.fillStyle = `rgba(255,30,40,${0.08 + pulse * 0.12})`;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(40,140,220,.12)';
    ctx.fillRect(0, 0, W, H);
  }

  // names on top
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of people) {
    if (p.hatch >= 0 && p.id !== me?.id && !(v.sneak && v.mates.has(p.id))) continue;
    const L = v.look(p.id);
    const X = px(p.x), Y = py(p.y) - S * 1.05;
    const mate = v.sneak && (v.mates.has(p.id) || p.id === me?.id) && v.phase !== 'lobby';
    const label = L.name + (!p.alive || p.spec ? ' 👻' : '');
    ctx.font = `800 ${Math.round(S * 0.28)}px system-ui, sans-serif`;
    const tw = ctx.measureText(label).width + 10;
    ctx.fillStyle = p.id === me?.id ? 'rgba(255,255,255,.92)' : 'rgba(6,12,26,.7)';
    rr(ctx, X - tw / 2, Y - S * 0.19, tw, S * 0.38, S * 0.19);
    ctx.fill();
    ctx.fillStyle = mate ? '#ff4d4d' : p.id === me?.id ? '#13203a' : '#fff';
    ctx.fillText(label, X, Y + 1);
  }
}

function station(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, icon: string, glow: string, t: number) {
  if (glow) {
    const a = 0.45 + Math.sin(t * 5) * 0.25;
    ctx.fillStyle = glow;
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(X, Y, S * 0.52, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#2a3440';
  rr(ctx, X - S * 0.32, Y - S * 0.32, S * 0.64, S * 0.64, S * 0.12); ctx.fill();
  ctx.strokeStyle = glow || '#8896a6'; ctx.lineWidth = 2;
  rr(ctx, X - S * 0.32, Y - S * 0.32, S * 0.64, S * 0.64, S * 0.12); ctx.stroke();
  ctx.font = `${S * 0.38}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(icon, X, Y + 1);
}

const bubbles = Array.from({ length: 70 }, (_, i) => ({ x: hash(i, 3) * 80 - 6, y: hash(i, 7) * 40, r: 0.04 + hash(i, 11) * 0.12, s: 0.4 + hash(i, 13) * 0.8 }));
const fish = Array.from({ length: 7 }, (_, i) => ({ y: 0.5 + hash(i, 21) * 29, s: 0.6 + hash(i, 23) * 1.2, off: hash(i, 29) * 100, dir: hash(i, 31) < 0.5 ? 1 : -1, size: 0.4 + hash(i, 37) * 0.6 }));

function ocean(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, ox: number, oy: number, S: number) {
  const grd = ctx.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#0e4a72'); grd.addColorStop(1, '#061a33');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, W, H);
  // light rays
  ctx.save();
  ctx.globalAlpha = 0.06;
  ctx.fillStyle = '#bfefff';
  for (let i = 0; i < 6; i++) {
    const x = ((i * 220 + t * 12) % (W + 400)) - 200;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 70, 0); ctx.lineTo(x - 80, H); ctx.lineTo(x - 170, H); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // fish silhouettes
  ctx.fillStyle = 'rgba(2,12,28,.45)';
  for (const f of fish) {
    const span = 90;
    const x = ((f.off + t * f.s * f.dir) % span + span) % span - 11;
    const X = ox + x * S, Y = oy + f.y * S + Math.sin(t + f.off) * S * 0.3, s = S * f.size;
    ctx.beginPath(); ctx.ellipse(X, Y, s, s * 0.45, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(X - f.dir * s * 0.8, Y); ctx.lineTo(X - f.dir * s * 1.5, Y - s * 0.45); ctx.lineTo(X - f.dir * s * 1.5, Y + s * 0.45); ctx.closePath(); ctx.fill();
  }
  // bubbles
  ctx.strokeStyle = 'rgba(200,240,255,.35)'; ctx.lineWidth = 1.5;
  for (const b of bubbles) {
    const y = ((b.y - t * b.s) % 40 + 40) % 40 - 5;
    const X = ox + (b.x + Math.sin(t * 1.3 + b.y) * 0.3) * S, Y = oy + y * S;
    if (X < -10 || X > W + 10 || Y < -10 || Y > H + 10) continue;
    ctx.beginPath(); ctx.arc(X, Y, S * b.r, 0, TAU); ctx.stroke();
  }
  // sand and seaweed under the sub
  ctx.fillStyle = '#2b2a2a';
  const sandY = oy + 28.6 * S;
  if (sandY < H) {
    ctx.fillStyle = '#7d6a4a'; ctx.fillRect(0, sandY, W, H - sandY);
    ctx.strokeStyle = '#2f7a4a'; ctx.lineWidth = 4;
    for (let i = -2; i < 72; i += 3) {
      const X = ox + (i + hash(i, 5)) * S;
      if (X < -20 || X > W + 20) continue;
      ctx.beginPath(); ctx.moveTo(X, sandY + 6);
      ctx.quadraticCurveTo(X + Math.sin(t + i) * 10, sandY - S * 0.6, X + Math.sin(t * 1.2 + i) * 6, sandY - S * 1.1);
      ctx.stroke();
    }
  }
  // the propeller behind the engine room
  const pX = ox + 0.4 * S, pY = oy + 15 * S;
  ctx.save(); ctx.translate(pX, pY); ctx.rotate(t * 3);
  ctx.fillStyle = '#c9a24a';
  for (let k = 0; k < 3; k++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.ellipse(0, -S * 0.9, S * 0.3, S * 0.9, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#7a5f24'; ctx.beginPath(); ctx.arc(0, 0, S * 0.3, 0, TAU); ctx.fill();
  ctx.restore();
}

export interface CritterOpts { f: number; alpha: number; ghost: boolean; t: number; walk: boolean; }

/** A sea critter in a glass diving helmet, standing with its feet at (X, Y). */
export function critter(ctx: CanvasRenderingContext2D, ch: number, color: string, X: number, Y: number, S: number, o: CritterOpts) {
  const s = S * 0.82;
  const dir = Math.cos(o.f) >= -0.05 ? 1 : -1;
  const bob = o.walk ? Math.abs(Math.sin(o.t * 12)) * s * 0.06 : Math.sin(o.t * 2) * s * 0.015;
  const float = o.ghost ? Math.sin(o.t * 2.5) * s * 0.1 - s * 0.15 : 0;
  ctx.save();
  ctx.globalAlpha = o.alpha;
  ctx.translate(X, Y + float - bob);
  if (!o.ghost) {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, bob, s * 0.36, s * 0.1, 0, 0, TAU); ctx.fill();
  }
  const cy = -s * 0.42, R = s * 0.36;
  const dark = shade(color, -0.3), light = shade(color, 0.35);
  // feet
  if (!o.ghost) {
    const step = o.walk ? Math.sin(o.t * 12) * s * 0.06 : 0;
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.ellipse(-s * 0.15, -s * 0.04 + step, s * 0.1, s * 0.07, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.15, -s * 0.04 - step, s * 0.1, s * 0.07, 0, 0, TAU); ctx.fill();
  }
  // things that stick out of the body (behind the body)
  if (ch === 1) {
    // crab claws
    for (const sd of [-1, 1]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(sd * s * 0.46, cy + s * 0.08, s * 0.14, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0b2a40';
      ctx.beginPath(); ctx.moveTo(sd * s * 0.46, cy + s * 0.08); ctx.lineTo(sd * s * 0.62, cy - s * 0.02); ctx.lineTo(sd * s * 0.6, cy + s * 0.12); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 2) {
    // puffer spikes
    ctx.fillStyle = dark;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - 0.15) * R, cy + Math.sin(a - 0.15) * R);
      ctx.lineTo(Math.cos(a) * R * 1.32, cy + Math.sin(a) * R * 1.32);
      ctx.lineTo(Math.cos(a + 0.15) * R, cy + Math.sin(a + 0.15) * R);
      ctx.fill();
    }
  } else if (ch === 3) {
    // turtle shell on the back
    ctx.fillStyle = '#6b4f2a';
    ctx.beginPath(); ctx.ellipse(-dir * s * 0.16, cy + s * 0.04, R * 0.95, R * 1.02, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3e2e17'; ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-dir * s * 0.16, cy + s * 0.04, R * (0.3 + k * 0.3), 0, TAU); ctx.stroke(); }
  } else if (ch === 4) {
    // seal flippers
    ctx.fillStyle = dark;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * s * 0.38, cy + s * 0.2, s * 0.16, s * 0.07, sd * 0.6, 0, TAU); ctx.fill(); }
  } else if (ch === 5) {
    // axolotl gills
    for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) {
      ctx.fillStyle = '#e0457b';
      const a = -0.6 + k * 0.5;
      ctx.beginPath(); ctx.ellipse(sd * (R + s * 0.05), cy - s * 0.12 + k * s * 0.1, s * 0.13, s * 0.045, sd * a, 0, TAU); ctx.fill();
    }
  }
  // body
  const bg = ctx.createRadialGradient(-s * 0.1, cy - s * 0.12, R * 0.2, 0, cy, R * 1.1);
  bg.addColorStop(0, light); bg.addColorStop(1, color);
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, cy, R, R * 1.05, 0, 0, TAU); ctx.fill();
  // belly
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.beginPath(); ctx.ellipse(dir * s * 0.03, cy + s * 0.14, R * 0.58, R * 0.5, 0, 0, TAU); ctx.fill();
  // ears and face bits
  if (ch === 0) {
    ctx.fillStyle = dark;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * R * 0.7, cy - R * 0.78, s * 0.07, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#f2dfc2'; ctx.beginPath(); ctx.ellipse(dir * s * 0.06, cy - s * 0.02, R * 0.5, R * 0.34, 0, 0, TAU); ctx.fill();
  }
  if (ch === 4) { ctx.fillStyle = dark; for (const [dx, dy] of [[-0.18, 0.1], [0.12, 0.2], [0.2, -0.02]]) { ctx.beginPath(); ctx.arc(dx * s, cy + dy * s, s * 0.025, 0, TAU); ctx.fill(); } }
  // eyes
  const ex = dir * s * 0.07, ey = cy - s * 0.1;
  if (ch === 1) {
    // eye stalks
    ctx.strokeStyle = dark; ctx.lineWidth = s * 0.04;
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ex + sd * s * 0.1, cy - R * 0.7); ctx.lineTo(ex + sd * s * 0.12, cy - R * 1.0); ctx.stroke(); }
    eyes(ctx, ex, cy - R * 1.02, s, dir, 0.12);
  } else eyes(ctx, ex, ey, s, dir, ch === 2 ? 0.13 : 0.1);
  // mouth / nose
  ctx.strokeStyle = '#3a1f1a'; ctx.lineWidth = Math.max(1.2, s * 0.025);
  if (ch === 0 || ch === 4) {
    ctx.fillStyle = '#2b1a14'; ctx.beginPath(); ctx.ellipse(ex + dir * s * 0.02, ey + s * 0.1, s * 0.035, s * 0.025, 0, 0, TAU); ctx.fill();
    for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(ex + sd * s * 0.06, ey + s * 0.12); ctx.lineTo(ex + sd * s * 0.2, ey + s * 0.1 + sd * 0); ctx.stroke(); }
  } else {
    ctx.beginPath(); ctx.arc(ex + dir * s * 0.02, ey + s * 0.1, s * 0.06, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  // glass helmet
  const hy = cy - s * 0.08, hr = s * 0.44;
  ctx.fillStyle = o.ghost ? 'rgba(200,240,255,.15)' : 'rgba(170,225,255,.18)';
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(225,248,255,.85)'; ctx.lineWidth = Math.max(1.5, s * 0.04);
  ctx.beginPath(); ctx.arc(0, hy, hr, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.beginPath(); ctx.arc(0, hy, hr * 0.78, Math.PI * 1.12, Math.PI * 1.42); ctx.stroke();
  // brass collar
  ctx.fillStyle = '#c9a24a';
  ctx.beginPath(); ctx.ellipse(0, hy + hr * 0.92, hr * 0.62, s * 0.06, 0, 0, TAU); ctx.fill();
  if (o.ghost) {
    // halo and bubbles
    ctx.strokeStyle = 'rgba(255,240,150,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, hy - hr - s * 0.08, hr * 0.5, s * 0.06, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(220,245,255,.8)'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) {
      const by = ((o.t * 0.6 + k / 3) % 1);
      ctx.beginPath(); ctx.arc(Math.sin(o.t * 2 + k) * s * 0.15, hy - hr - by * s * 0.8, s * 0.04 * (1 - by * 0.5), 0, TAU); ctx.stroke();
    }
  }
  ctx.restore();
}

function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, dir: number, size: number) {
  for (const sd of [-1, 1]) {
    const X = x + sd * s * 0.11;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X, y, s * size * 0.75, 0, TAU); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(X + dir * s * 0.025, y + s * 0.01, s * size * 0.42, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X + dir * s * 0.025 - s * 0.015, y - s * 0.015, s * size * 0.14, 0, TAU); ctx.fill();
  }
}

/** An inked crewmate: a splat of purple ink, the critter flat with swirly eyes and a cracked helmet. */
export function inked(ctx: CanvasRenderingContext2D, X: number, Y: number, S: number, ch: number, color: string) {
  const s = S * 0.82;
  ctx.save();
  ctx.translate(X, Y);
  ctx.fillStyle = '#3b1b5a';
  for (let k = 0; k < 9; k++) {
    const a = k * 0.7 + 0.3, d = s * (0.25 + hash(k, ch) * 0.3);
    ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d * 0.6, s * (0.12 + hash(ch, k) * 0.12), 0, TAU); ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.45, s * 0.28, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.05, s * 0.32, s * 0.2, 0, 0, TAU); ctx.fill();
  // swirly eyes
  ctx.strokeStyle = '#111'; ctx.lineWidth = 1.6;
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * s * 0.1, -s * 0.08, s * 0.05, 0, Math.PI * 1.6); ctx.stroke(); }
  // cracked helmet
  ctx.strokeStyle = 'rgba(225,248,255,.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(s * 0.36, -s * 0.3, s * 0.2, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.46); ctx.lineTo(s * 0.38, -s * 0.33); ctx.lineTo(s * 0.32, -s * 0.24); ctx.lineTo(s * 0.42, -s * 0.14); ctx.stroke();
  ctx.restore();
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  if (k > 0) { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; } else { r *= 1 + k; g *= 1 + k; b *= 1 + k; }
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/** A critter picture for menus, as a data URL. */
const icons = new Map<string, string>();
export function critterIcon(ch: number, color: string, ghost = false) {
  const k = `${ch}${color}${ghost}`;
  let u = icons.get(k);
  if (!u) {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    critter(c.getContext('2d')!, ch, color, 48, 86, 100, { f: 0, alpha: ghost ? 0.5 : 1, ghost, t: 0, walk: false });
    u = c.toDataURL();
    icons.set(k, u);
  }
  return u;
}

export { CRITTERS, FLOOR };
