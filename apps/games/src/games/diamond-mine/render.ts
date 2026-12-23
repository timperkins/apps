// Diamond Mine: drawing. One 2D canvas; the mine is dark with lantern light, the kingdom is sunny.
import type { Character } from '../../hub/character';
import { drawBlocky, type BlockyLook } from '../../hub/blocky';
import { nameTag, type Other } from '../../net/together';
import { drawJumper } from '../boing-up/jumper';
import { KEEP, STORES, STUFF, type Kind, type Stuff, type TroopKind } from './data';
import { GATE, KEEP_AT, KH, KT, KW, KX, ROOM, type Built, type Person } from './kingdom';
import type { Ev, Miner, Sim } from './sim';
import { COAL, COPPER, COUNTER, CRYSTAL, CRYSTALS, DOOR, FLOOR, GOLD, H, HARD, IRON, LAMPS, LIFT, mid, rng, SECRET, SHOP, T, TILE_HP, W } from './world';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SKIN = ['#f6d7b8', '#f2c9a0', '#e0a878', '#c68a5a', '#9a6440', '#6b4428'];
const HAIR = ['#2a1a10', '#5a3618', '#a86b2d', '#e8c66a', '#d8d8d8', '#b0452a'];
const SHIRT = ['#c0563a', '#4a7ab8', '#5a9a52', '#b08a3a', '#8a5ab0', '#3a9a94', '#c86a94', '#7a8494', '#d8843a'];
const STYLE = ['short', 'long', 'bun', 'curly', 'spiky', 'bald'] as const;

const looks = new Map<string, BlockyLook>();
function lookOf(kind: string, n: number, make: () => Partial<BlockyLook>): BlockyLook {
  const key = kind + n;
  let l = looks.get(key);
  if (!l) { l = { skin: SKIN[(n * 7) % 6], hair: HAIR[(n * 5 + 1) % 6], shirt: SHIRT[(n * 11) % 9], pants: ['#3a4256', '#5a4632', '#444a3a'][n % 3], style: STYLE[(n * 3) % 6], ...make() }; looks.set(key, l); }
  return l;
}

const box = (c: C, x: number, y: number, w: number, h: number, col: string, r = 0) => { c.fillStyle = col; if (r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); } else c.fillRect(x, y, w, h); };
const dot = (c: C, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const poly = (c: C, pts: number[], col: string) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fill(); };
const shadow = (c: C, x: number, y: number, rx: number, ry = rx * 0.35) => { c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };

function sheet(w: number, h: number, draw: (c: C) => void) { const k = document.createElement('canvas'); k.width = w * 2; k.height = h * 2; const c = k.getContext('2d')!; c.scale(2, 2); draw(c); return k; }

/** Ground, rock and ore pictures, drawn once. */
function makeTiles() {
  const rnd = rng(42), tiles: Record<string, HTMLCanvasElement[]> = {};
  const rock = (base: string, lite: string, dark: string) => sheet(T, T, (c) => {
    box(c, 0, 0, T, T, base);
    for (let i = 0; i < 7; i++) { const x = rnd() * T, y = rnd() * T, s = 6 + rnd() * 11; poly(c, [x - s, y, x - s * 0.3, y - s * 0.7, x + s * 0.8, y - s * 0.3, x + s * 0.6, y + s * 0.5, x - s * 0.4, y + s * 0.6], rnd() < 0.5 ? lite : dark); }
    for (let i = 0; i < 10; i++) box(c, rnd() * T, rnd() * T, 2, 2, rnd() < 0.5 ? lite : dark);
  });
  tiles.rock = [0, 1, 2, 3].map(() => rock('#5d4c46', '#6a5850', '#51413d'));
  tiles.hard = [0, 1, 2, 3].map(() => rock('#393847', '#444357', '#302f3d'));
  tiles.floor = [0, 1, 2, 3].map(() => sheet(T, T, (c) => {
    box(c, 0, 0, T, T, '#8f7355');
    for (let i = 0; i < 9; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,230,180,.07)' : 'rgba(50,25,10,.1)'; c.beginPath(); c.ellipse(rnd() * T, rnd() * T, 5 + rnd() * 9, 3 + rnd() * 5, rnd() * 3, 0, TAU); c.fill(); }
    for (let i = 0; i < 4; i++) { const x = rnd() * T, y = rnd() * T; dot(c, x, y + 1, 2, 'rgba(40,20,10,.35)'); dot(c, x, y, 1.8, '#a88b6b'); }
  }));
  return tiles;
}

interface Part { x: number; y: number; vx: number; vy: number; g: number; t: number; life: number; r: number; col: string; s?: string }

/** What friends see of you: which place, where, facing, step, swinging. */
export interface Seen { p: string; x: number; y: number; f: number; s: number; w: number }

export class View {
  private c: C;
  private tiles = makeTiles();
  private dark = document.createElement('canvas');
  private glow: HTMLCanvasElement;
  private grass: HTMLCanvasElement | null = null;
  private parts: Part[] = [];
  private arrows: { x: number; y: number; tx: number; ty: number; t: number }[] = [];
  cam = { x: 0, y: 0, z: 1, w: 1, h: 1 };
  private shake = 0;
  private snap = true;
  t = 0;
  /** Building: what's picked and the cell under the pointer. */
  ghost: { k: Kind | 'remove'; c: number; r: number; ok: boolean } | null = null;

  constructor(private cv: HTMLCanvasElement, private me: Character) {
    this.c = cv.getContext('2d')!;
    this.glow = sheet(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  }
  moved() { this.snap = true; this.parts = []; this.arrows = []; }

  toWorld(px: number, py: number) { return { x: this.cam.x + px / this.cam.z, y: this.cam.y + py / this.cam.z }; }
  toScreen(x: number, y: number) { return { x: (x - this.cam.x) * this.cam.z, y: (y - this.cam.y) * this.cam.z }; }

  event(e: Ev) {
    if (e.t === 'chips') for (let i = 0; i < e.n && this.parts.length < 400; i++) { const a = Math.random() * TAU, v = 40 + Math.random() * 130; this.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, g: 420, t: 0, life: 0.4 + Math.random() * 0.35, r: 1.5 + Math.random() * 3, col: Math.random() < 0.3 ? '#fff' : e.c }); }
    else if (e.t === 'float') this.parts.push({ x: e.x, y: e.y, vx: 0, vy: -38, g: 0, t: 0, life: 1.3, r: 0, col: e.c, s: e.s });
    else if (e.t === 'arrow') this.arrows.push({ ...e, t: 0 });
    else if (e.t === 'sfx' && (e.k === 'ouch' || e.k === 'crash')) this.shake = 0.25;
  }

  draw(sim: Sim, dt: number) {
    const cv = this.cv, c = this.c, dpr = Math.min(2, devicePixelRatio || 1), vw = cv.clientWidth, vh = cv.clientHeight;
    if (!vw || !vh) return;
    if (cv.width !== Math.round(vw * dpr) || cv.height !== Math.round(vh * dpr)) { cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr); this.snap = true; }
    this.t += dt; this.shake = Math.max(0, this.shake - dt);
    const cam = this.cam, store = sim.place === 'store', ww = sim.place === 'mine' ? W * T : store ? ROOM.w : KW * KT, wh = sim.place === 'mine' ? H * T : store ? ROOM.h : KH * KT;
    cam.z = store ? Math.min(vw / (ROOM.w + 30), vh / (ROOM.h + 60), 2) : Math.max(0.62, Math.min(2.4, Math.max(vw / 1120, vh / 680)));
    cam.w = vw / cam.z; cam.h = vh / cam.z;
    const fit = (p: number, v: number, max: number) => (v >= max ? (max - v) / 2 : Math.max(0, Math.min(max - v, p - v / 2)));
    const tx = fit(sim.p.x, cam.w, ww), ty = fit(sim.p.y, cam.h, wh), k = this.snap ? 1 : 1 - Math.pow(0.001, dt);
    cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; this.snap = false;
    const z = cam.z * dpr, sh = this.shake * 26;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = sim.place === 'mine' ? '#1a1520' : store ? '#2a1c14' : '#4d8a42'; c.fillRect(0, 0, cv.width, cv.height);
    c.setTransform(z, 0, 0, z, (-cam.x + (Math.random() - 0.5) * sh) * z, (-cam.y + (Math.random() - 0.5) * sh) * z);
    c.imageSmoothingEnabled = true; c.textAlign = 'center';
    if (sim.place === 'mine') this.mine(sim); else if (store) this.store(sim); else this.kingdom(sim);
    this.effects(dt);
  }

  private effects(dt: number) {
    const c = this.c;
    for (const a of this.arrows) {
      a.t += dt * 5; const k = Math.min(1, a.t), x = a.x + (a.tx - a.x) * k, y = a.y + (a.ty - a.y) * k - Math.sin(k * Math.PI) * 18, an = Math.atan2(a.ty - a.y, a.tx - a.x);
      c.save(); c.translate(x, y); c.rotate(an); box(c, -12, -1, 20, 2, '#6b4a2a'); poly(c, [8, -4, 15, 0, 8, 4], '#e8eef4'); box(c, -14, -3, 5, 6, '#e0605a'); c.restore();
    }
    this.arrows = this.arrows.filter((a) => a.t < 1);
    for (const p of this.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt;
      c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.t) * 3));
      if (p.s) { c.font = '900 17px ui-rounded, system-ui, sans-serif'; c.lineWidth = 4; c.strokeStyle = 'rgba(20,10,20,.85)'; c.lineJoin = 'round'; c.strokeText(p.s, p.x, p.y); c.fillStyle = p.col; c.fillText(p.s, p.x, p.y); }
      else box(c, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2, p.col);
    }
    c.globalAlpha = 1;
    this.parts = this.parts.filter((p) => p.t < p.life);
  }

  // ---------- people ----------
  private bubble(x: number, y: number, s: string, a = 1) {
    const c = this.c;
    c.font = '700 13px ui-rounded, system-ui, sans-serif';
    const w = c.measureText(s).width + 16;
    c.globalAlpha = Math.max(0, Math.min(1, a));
    box(c, x - w / 2, y - 24, w, 22, '#fffdf4', 9); poly(c, [x - 5, y - 3, x + 5, y - 3, x, y + 4], '#fffdf4');
    c.fillStyle = '#2a1f2a'; c.fillText(s, x, y - 9); c.globalAlpha = 1;
  }
  private bar(x: number, y: number, k: number, col: string, w = 34) { box(this.c, x - w / 2 - 1, y - 1, w + 2, 6, 'rgba(0,0,0,.6)', 3); box(this.c, x - w / 2, y, Math.max(0, w * k), 4, col, 2); }

  /** A swinging tool or weapon, by the hand on the side they face. */
  private tool(x: number, y: number, face: number, swing: number, kind: 'pick' | 'club' | 'sword' | 'hammer' | 'bow' | 'spear', col = '#b8c0cc') {
    const c = this.c;
    c.save(); c.translate(x + face * 11, y - 17); c.scale(face, 1); c.rotate(0.35 + (swing > 0 ? Math.sin((1 - swing) * Math.PI) * 1.7 - 0.7 : 0));
    if (kind === 'pick') { box(c, -1.8, -24, 3.6, 28, '#8a5a2b', 1.5); c.strokeStyle = col; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-11, -18); c.quadraticCurveTo(0, -30, 12, -17); c.stroke(); }
    else if (kind === 'club') { poly(c, [-2, 4, 2, 4, 5, -24, -5, -24], '#9a6a35'); dot(c, 0, -23, 5, '#a87840'); }
    else if (kind === 'sword') { box(c, -1.8, -4, 3.6, 9, '#6b4a2a'); box(c, -6, -6, 12, 3, '#f0c040', 1); poly(c, [-2.6, -6, 2.6, -6, 2.6, -27, 0, -32, -2.6, -27], col); box(c, -0.5, -26, 1, 19, 'rgba(255,255,255,.7)'); }
    else if (kind === 'hammer') { box(c, -2, -26, 4, 31, '#6b4a2a', 1.5); box(c, -13, -36, 26, 15, '#8a94a4', 3); box(c, -13, -36, 26, 4, '#b8c2d0', 2); }
    else if (kind === 'bow') { c.strokeStyle = '#8a5a2b'; c.lineWidth = 3; c.beginPath(); c.arc(-4, -8, 15, -1.2, 1.2); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 1; c.beginPath(); c.moveTo(1.4, -22); c.lineTo(1.4, 6); c.stroke(); }
    else { box(c, -1.3, -30, 2.6, 38, '#8a5a2b'); poly(c, [-4, -29, 4, -29, 0, -40], '#d8dee6'); }
    c.restore();
  }

  /** Friends in the same place, each with their own mine and kingdom. */
  friends: Other<Seen>[] = [];
  private others(sim: Sim) {
    const c = this.c;
    for (const o of this.friends) {
      const v = o.view;
      if (!v || v.p !== sim.place) continue;
      shadow(c, v.x, v.y, 14);
      c.save(); c.translate(v.x, v.y - Math.abs(Math.sin(v.s)) * 3); c.globalAlpha = 0.85;
      drawJumper(c, o.char, 50, { facing: v.f < 0 ? -1 : 1, t: this.t, arms: v.w > 0 ? v.w * 0.5 : 0 });
      c.restore();
      nameTag(c, o, v.x, v.y - 62, 12);
    }
  }

  private player(sim: Sim) {
    this.others(sim);
    const c = this.c, p = sim.p, face = p.fx < -0.05 ? -1 : 1;
    shadow(c, p.x, p.y, 14);
    c.save(); c.translate(p.x, p.y - Math.abs(Math.sin(p.step)) * 3);
    if (p.safe > 0 && Math.sin(this.t * 25) > 0.2) c.globalAlpha = 0.4;
    drawJumper(c, this.me, 50, { facing: face, t: this.t, arms: p.swing > 0 ? p.swing * 0.5 : 0, squash: p.moving ? Math.abs(Math.sin(p.step)) * 0.22 : 0 });
    c.restore();
    const w = sim.s.weapon, fighting = w > 0 && (sim.place === 'kingdom' || sim.miners.some((m) => (m.state === 'attack' || m.state === 'thief') && Math.hypot(m.x - p.x, m.y - p.y) < 130));
    if (sim.place !== 'store') this.tool(p.x, p.y + 1, face, p.swing, fighting ? (['pick', 'club', 'sword', 'hammer'] as const)[w] : 'pick', ['#a8683a', '#c8ced8', '#8ab4d8', '#ff5a6a'][sim.s.pick]);
    if (p.hurt > 0) { c.globalAlpha = p.hurt * 1.6; dot(c, p.x, p.y - 24, 28, '#ff4a4a'); c.globalAlpha = 1; }
    if (sim.s.hp < 100) this.bar(p.x, p.y - 62, sim.s.hp / 100, sim.s.hp > 50 ? '#6adf7a' : sim.s.hp > 25 ? '#ffc83a' : '#ff5a4a', 42);
  }

  private miner(m: Miner) {
    const c = this.c;
    if (m.state === 'gone') return;
    const mad = m.state === 'attack', thief = m.state === 'thief';
    const l = lookOf(mad ? 'mad' : 'miner', m.look, () => ({ hat: mad ? '#c03a2a' : '#e8b83a', hatKind: 'helmet' }));
    if (m.state === 'ko') { c.save(); c.translate(m.x, m.y); c.rotate(-1.45 * m.face); drawBlocky(c, 0, 8, 46, l, { noShadow: true }); c.restore(); for (let i = 0; i < 3; i++) { const a = this.t * 4 + (i * TAU) / 3; c.font = '13px sans-serif'; c.fillText('⭐', m.x - m.face * 38 + Math.cos(a) * 16, m.y - 12 + Math.sin(a) * 6); } return; }
    drawBlocky(c, m.x, m.y - Math.abs(Math.sin(m.step)) * 2, 46, l, { look: m.face, step: Math.sin(m.step), arms: thief ? 1 : 0 });
    dot(c, m.x + m.face * 3, m.y - 46, 3, '#fff6c0');
    if (thief) { c.font = '18px sans-serif'; c.fillText('💎', m.x, m.y - 52); } else this.tool(m.x, m.y, m.face, m.swing, 'pick');
    if (m.hurt > 0) { c.globalAlpha = 0.5; dot(c, m.x, m.y - 22, 22, '#fff'); c.globalAlpha = 1; }
    if ((mad || thief) && m.hp < m.max) this.bar(m.x, m.y - 60, m.hp / m.max, '#ff6a5a');
    const icon = mad ? '😡' : thief ? '🏃' : m.state === 'snoop' || m.state === 'blocked' ? '❓' : m.state === 'grab' ? '🤩' : '';
    if (icon && m.sayT <= 0) { c.font = '18px sans-serif'; c.fillText(icon, m.x, m.y - 62 + Math.sin(this.t * 5) * 2); }
  }

  // ---------- the mine ----------
  private mine(sim: Sim) {
    const c = this.c, cam = this.cam, g = sim.grid;
    const c0 = Math.max(0, Math.floor(cam.x / T)), c1 = Math.min(W - 1, Math.ceil((cam.x + cam.w) / T)), r0 = Math.max(0, Math.floor(cam.y / T)), r1 = Math.min(H - 1, Math.ceil((cam.y + cam.h) / T));
    const fl = (a: number, b: number) => a >= 0 && b >= 0 && a < W && b < H && g[b * W + a] === FLOOR;
    for (let r = r0; r <= r1; r++) for (let q = c0; q <= c1; q++) {
      const i = r * W + q, t = g[i], x = q * T, y = r * T, v = (q * 7 + r * 13) % 4;
      const set = t === FLOOR || t === CRYSTAL ? this.tiles.floor : t === HARD || t === DOOR ? this.tiles.hard : this.tiles.rock;
      c.drawImage(set[v], x, y, T + 0.5, T + 0.5);
      if (t === FLOOR) {
        if (q >= 26 && q <= 37 && r >= 17 && r <= 23) { box(c, x, y, T, T, 'rgba(120,80,40,.4)'); for (let k = 0; k < 3; k++) box(c, x, y + k * 16, T, 1.5, 'rgba(50,25,10,.35)'); }
        if (!fl(q, r - 1)) { c.fillStyle = 'rgba(20,8,20,.35)'; c.fillRect(x, y, T, 10); }
        if ((r === 20) && (q < 26 || q > 37) && q > 4 && q < 60) { for (let k = 0; k < 3; k++) box(c, x + 4 + k * 16, y + 28, 6, 26, '#5a3c22'); box(c, x, y + 31, T + 0.5, 3, '#9aa0aa'); box(c, x, y + 47, T + 0.5, 3, '#9aa0aa'); }
        continue;
      }
      if (t !== CRYSTAL && fl(q, r + 1)) { // the front of a wall
        box(c, x, y + 26, T + 0.5, 22, t === HARD || t === DOOR ? '#272632' : '#3f322f'); box(c, x, y + 24, T + 0.5, 3, t === HARD || t === DOOR ? '#5a596f' : '#836e63');
        for (let k = 0; k < 3; k++) box(c, x + ((k * 17 + v * 5) % 44), y + 30 + ((k * 7) % 12), 8, 3, 'rgba(255,255,255,.05)');
      }
      c.fillStyle = 'rgba(255,225,190,.14)';
      if (fl(q, r - 1)) c.fillRect(x, y, T, 3);
      if (fl(q - 1, r)) c.fillRect(x, y, 3, T);
      if (fl(q + 1, r)) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + T - 3, y, 3, T); }
      if (t === CRYSTAL) this.crystal(x + T / 2, y + T / 2, sim.grow.get(i), q);
      else if (t === DOOR) this.door(x, y);
      else if (t >= COAL && t <= GOLD) this.ore(t, x, y, v);
      const d = sim.dug.get(i);
      if (d) { const n = Math.ceil((d / TILE_HP[t]) * 4); c.strokeStyle = 'rgba(15,8,12,.75)'; c.lineWidth = 2; c.beginPath(); for (let k = 0; k < n; k++) { const a = k * 1.7 + v; c.moveTo(x + 24, y + 24); c.lineTo(x + 24 + Math.cos(a) * 12, y + 24 + Math.sin(a) * 10); c.lineTo(x + 24 + Math.cos(a + 0.4) * 22, y + 24 + Math.sin(a + 0.4) * 21); } c.stroke(); }
    }
    this.hall(sim);
    for (const [q, r] of LAMPS) if (fl(q, r) || r === 23) { const x = mid(q), y = r * T + 6; box(c, x - 1, y - 8, 2, 10, '#4a3a2a'); box(c, x - 5, y + 1, 10, 12, '#ffdf7a', 3); box(c, x - 6, y, 12, 3, '#4a3a2a'); }
    const list: { y: number; f: () => void }[] = [];
    for (const [i, b] of sim.boards) { const x = (i % W) * T, y = Math.floor(i / W) * T; list.push({ y: y + 40, f: () => this.boardAt(x, y, b.hp / b.max, sim.s.board) }); }
    for (const m of sim.miners) list.push({ y: m.y, f: () => this.miner(m) });
    for (const gd of sim.guards) list.push({ y: gd.y, f: () => this.trooper('soldier', gd, 0) });
    list.push({ y: sim.p.y, f: () => this.player(sim) });
    list.sort((a, b) => a.y - b.y); for (const o of list) o.f();
    this.lights(sim);
    for (const m of sim.miners) if (m.sayT > 0 && m.say && m.state !== 'gone' && m.state !== 'ko') this.bubble(m.x, m.y - 52, m.say, m.sayT * 2);
    this.label(COUNTER.x, COUNTER.y - 74, 'GUS · SELL', '#ffe14a'); this.label(SHOP.x, SHOP.y - 74, 'DOT · TOOLS', '#9ad8ff'); this.label(LIFT.x, LIFT.y - 70, sim.s.ticket ? 'LIFT' : 'WAY OUT', '#a8ffb0');
    // the arrow only you can see
    if (!sim.inCave && (!sim.s.ticket || sim.s.inv.diamond === 0)) {
      const full = sim.s.inv.diamond >= Math.min(8, sim.cap() * 0.5), tx = full ? COUNTER.x : mid(SECRET.c), ty = full ? COUNTER.y : mid(SECRET.r), d = Math.hypot(tx - sim.p.x, ty - sim.p.y);
      if (d > 170) { const a = Math.atan2(ty - sim.p.y, tx - sim.p.x), R = 78 + Math.sin(this.t * 4) * 4, x = sim.p.x + Math.cos(a) * R, y = sim.p.y - 22 + Math.sin(a) * R; c.save(); c.translate(x, y); c.rotate(a); poly(c, [20, 0, 8, -8, 8, 8], full ? '#ffe14a' : '#7ff0ff'); c.restore(); c.font = '20px sans-serif'; c.fillText(full ? '💰' : '💎', x, y + 7); }
    }
  }
  private label(x: number, y: number, s: string, col: string) { const c = this.c; c.font = '900 13px ui-rounded, system-ui, sans-serif'; const w = c.measureText(s).width + 16; box(c, x - w / 2, y, w, 20, 'rgba(25,15,25,.85)', 7); c.fillStyle = col; c.fillText(s, x, y + 14.500); }

  private ore(t: number, x: number, y: number, v: number) {
    const c = this.c, [a, b, d] = t === COAL ? ['#26242c', '#3c3a46', '#15131a'] : t === COPPER ? ['#d8824a', '#f4b07a', '#9a5228'] : t === IRON ? ['#c8ccd8', '#f0f4fa', '#8a90a0'] : ['#ffcb2e', '#fff0a0', '#c08a10'];
    for (const [px, py, s] of [[14, 14, 7], [32, 18, 6], [22, 32, 7.500], [37, 35, 5]] as const) { const ox = x + px + ((v * 3) % 5), oy = y + py - 2; poly(c, [ox - s, oy + 1, ox - s * 0.3, oy - s * 0.8, ox + s * 0.9, oy - s * 0.3, ox + s * 0.6, oy + s * 0.8, ox - s * 0.5, oy + s * 0.8], d); poly(c, [ox - s * 0.8, oy, ox - s * 0.2, oy - s * 0.8, ox + s * 0.7, oy - s * 0.3, ox + s * 0.3, oy + s * 0.5, ox - s * 0.5, oy + s * 0.5], a); poly(c, [ox - s * 0.5, oy - s * 0.1, ox - s * 0.1, oy - s * 0.6, ox + s * 0.3, oy - s * 0.3], b); }
    if (t === GOLD || t === IRON) { const k = (this.t * 0.7 + v * 0.3 + x) % 1; if (k < 0.25) this.spark(x + 16 + v * 5, y + 14, Math.sin((k / 0.25) * Math.PI) * 6); }
  }
  private spark(x: number, y: number, s: number) { const c = this.c; poly(c, [x, y - s, x + s * 0.2, y - s * 0.2, x + s, y, x + s * 0.2, y + s * 0.2, x, y + s, x - s * 0.2, y + s * 0.2, x - s, y, x - s * 0.2, y - s * 0.2], '#fff'); }
  private crystal(x: number, y: number, growing: number | undefined, seed: number) {
    const c = this.c, k = growing === undefined ? 1 : Math.max(0.15, 1 - growing / 2.4);
    shadow(c, x, y + 17, 20);
    c.save(); c.translate(x, y + 18); c.scale(k, k);
    for (const [dx, h, w, l] of [[-12, 24, 8, -0.3], [12, 26, 8, 0.28], [0, 40, 11, 0]] as const) {
      c.save(); c.translate(dx, 0); c.rotate(l);
      poly(c, [-w, 0, -w, -h * 0.65, 0, -h, 0, 0], '#8ff4ff'); poly(c, [0, 0, 0, -h, w, -h * 0.65, w, 0], '#3cb8e8'); poly(c, [-w * 0.6, -4, -w * 0.6, -h * 0.6, -w * 0.15, -h * 0.75, -w * 0.15, -4], 'rgba(255,255,255,.65)');
      c.restore();
    }
    c.restore();
    const s = (this.t * 0.6 + seed * 0.37) % 1; if (s < 0.3 && k === 1) this.spark(x - 8 + (seed % 3) * 9, y - 12, Math.sin((s / 0.3) * Math.PI) * 9);
  }
  private door(x: number, y: number) {
    const c = this.c; c.strokeStyle = `rgba(127,240,255,${0.35 + Math.sin(this.t * 3) * 0.2})`; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 12, y + 4); c.lineTo(x + 20, y + 16); c.lineTo(x + 14, y + 26); c.lineTo(x + 24, y + 44); c.stroke();
    const s = (this.t * 0.8) % 1; if (s < 0.4) this.spark(x + 22, y + 18, Math.sin((s / 0.4) * Math.PI) * 7);
  }
  private boardAt(x: number, y: number, k: number, lv: number) {
    const c = this.c, [a, b, d] = [['#b07a3e', '#d09a58', '#6a4420'], ['#8a92a0', '#b0b8c6', '#4c525e'], ['#6a8ab8', '#a0c4ec', '#33486a']][lv] ?? ['#b07a3e', '#d09a58', '#6a4420'];
    shadow(c, x + 24, y + 44, 24, 6);
    for (let i = 0; i < 3; i++) { box(c, x + 2 + i * 15, y - 6 + (i % 2) * 3, 13.500, 50, d, 2); box(c, x + 2 + i * 15, y - 6 + (i % 2) * 3, 12, 48, a, 2); box(c, x + 3 + i * 15, y - 5 + (i % 2) * 3, 3, 46, b, 1); }
    box(c, x, y + 6, T, 7, d, 2); box(c, x, y + 28, T, 7, d, 2); for (const px of [8, 24, 39]) { dot(c, x + px, y + 9.500, 1.600, '#ddd'); dot(c, x + px, y + 31.500, 1.600, '#ddd'); }
    if (k < 1) this.bar(x + 24, y - 14, k, '#ffc83a', 38);
    if (k < 0.6) { c.strokeStyle = 'rgba(20,10,5,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 10, y); c.lineTo(x + 20, y + 16); c.lineTo(x + 14, y + 30); c.stroke(); }
  }

  private hall(sim: Sim) {
    const c = this.c;
    // Gus and his ore counter
    const stall = (x: number, y: number, a: string, b: string, look: BlockyLook) => {
      box(c, x - 40, y - 48, 80, 8, '#5a3c22'); for (let i = 0; i < 6; i++) { box(c, x - 42 + i * 14, y - 46, 14, 14, i % 2 ? b : a); dot(c, x - 35 + i * 14, y - 32, 7, i % 2 ? b : a); }
      box(c, x - 40, y - 34, 4, 34, '#5a3c22'); box(c, x + 36, y - 34, 4, 34, '#5a3c22');
      c.save(); c.beginPath(); c.rect(x - 60, y - 60, 120, 58); c.clip(); drawBlocky(c, x, y + 10, 44, look, { noShadow: true, look: Math.sin(this.t * 0.7) }); c.restore();
      box(c, x - 42, y - 6, 84, 8, '#b07a3e', 2); box(c, x - 40, y + 2, 80, 16, '#7a4e28'); for (let i = 1; i < 5; i++) box(c, x - 40 + i * 16, y + 2, 1.5, 16, '#5a3818');
    };
    stall(COUNTER.x, COUNTER.y, '#e0a02e', '#fff4d8', lookOf('gus', 1, () => ({ skin: '#f2c9a0', hair: '#d8d8d8', style: 'bald', shirt: '#7a4e8a', hat: '#4a4a54' })));
    stall(SHOP.x, SHOP.y, '#3c8ac8', '#e8f6ff', lookOf('dot', 2, () => ({ skin: '#9a6440', hair: '#2a1a10', style: 'bun', shirt: '#3aa88a' })));
    c.font = '15px sans-serif'; c.fillText('⚖️', COUNTER.x + 26, COUNTER.y - 8); c.fillText('⛏️', SHOP.x - 26, SHOP.y - 8); c.fillText('🧱', SHOP.x + 26, SHOP.y - 8);
    // the lift
    const x = LIFT.x, y = LIFT.y;
    box(c, x - 34, y - 52, 68, 58, '#3a3f4a', 4); box(c, x - 28, y - 46, 56, 50, '#14161c', 2);
    c.strokeStyle = sim.s.ticket ? '#f0c040' : '#7a828e'; c.lineWidth = 2; c.beginPath(); for (let i = -3; i <= 3; i++) { c.moveTo(x + i * 8, y - 46); c.lineTo(x + i * 8, y + 4); } c.stroke();
    box(c, x - 34, y - 52, 68, 7, '#f0c040'); for (let i = 0; i < 6; i++) poly(c, [x - 34 + i * 12, y - 45, x - 28 + i * 12, y - 52, x - 22 + i * 12, y - 52, x - 28 + i * 12, y - 45], '#2a2a30');
  }

  private lights(sim: Sim) {
    const c = this.c, cam = this.cam, q = 0.34, d = this.dark, w = Math.max(2, Math.ceil(cam.w * q)), h = Math.max(2, Math.ceil(cam.h * q));
    if (d.width !== w || d.height !== h) { d.width = w; d.height = h; }
    const k = d.getContext('2d')!;
    k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, w, h); k.fillStyle = 'rgba(12,8,22,.9)'; k.fillRect(0, 0, w, h);
    k.globalCompositeOperation = 'destination-out';
    const lamp = (x: number, y: number, r: number, a = 1) => { const sx = (x - cam.x) * q, sy = (y - cam.y) * q, sr = r * q; if (sx < -sr || sy < -sr || sx > w + sr || sy > h + sr) return; k.globalAlpha = a; k.drawImage(this.glow, sx - sr, sy - sr, sr * 2, sr * 2); };
    const fk = 1 + Math.sin(this.t * 9) * 0.015;
    lamp(sim.p.x, sim.p.y - 20, 290 * fk);
    for (const m of sim.miners) if (m.state !== 'gone') lamp(m.x, m.y - 20, 125, 0.8);
    for (const g of sim.guards) lamp(g.x, g.y - 20, 130, 0.8);
    for (const [a, b] of LAMPS) lamp(mid(a), b * T + 8, 230 * fk, 0.9);
    lamp(COUNTER.x, COUNTER.y, 210); lamp(SHOP.x, SHOP.y, 210); lamp(LIFT.x, LIFT.y, 170);
    for (const [a, b] of CRYSTALS) lamp(mid(a), mid(b), 130, 0.85);
    lamp(mid(57), mid(8), 210, 0.8);
    k.globalAlpha = 1;
    c.drawImage(d, cam.x, cam.y, cam.w, cam.h);
    // warm and icy glows on top
    c.globalCompositeOperation = 'lighter';
    const hue = (x: number, y: number, r: number, col: string) => { if (x < cam.x - r || y < cam.y - r || x > cam.x + cam.w + r || y > cam.y + cam.h + r) return; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
    for (const [a, b] of LAMPS) hue(mid(a), b * T + 8, 120, 'rgba(255,160,50,.2)');
    for (const [a, b] of CRYSTALS) hue(mid(a), mid(b), 90, 'rgba(60,200,255,.2)');
    c.globalCompositeOperation = 'source-over';
  }

  // ---------- the kingdom ----------
  private makeGrass() {
    const rnd = rng(99);
    return sheet((KW * KT) / 2, (KH * KT) / 2, (c) => {
      c.scale(0.5, 0.5);
      box(c, 0, 0, KW * KT, KH * KT, '#7cba58');
      for (let r = 0; r < KH; r++) for (let q = 0; q < KW; q++) if ((q + r) % 2) box(c, q * KT, r * KT, KT, KT, 'rgba(255,255,255,.035)');
      for (let i = 0; i < 160; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(50,110,40,.14)' : 'rgba(210,240,130,.13)'; c.beginPath(); c.ellipse(rnd() * KW * KT, rnd() * KH * KT, 30 + rnd() * 70, 18 + rnd() * 40, rnd() * 3, 0, TAU); c.fill(); }
      for (const [w, col] of [[60, '#a88a58'], [48, '#cdb07a']] as const) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 11.5 * KT); for (let x = 0; x <= KW; x++) c.lineTo(x * KT, (11.5 + Math.sin(x * 0.8) * 0.06) * KT); c.stroke(); }
      for (let i = 0; i < 260; i++) { const x = rnd() * KW * KT, y = rnd() * KH * KT; if (Math.abs(y - 11.5 * KT) < 40) { dot(c, x, y, 2, '#b89a68'); continue; } c.strokeStyle = '#5a9a40'; c.lineWidth = 2; c.beginPath(); for (const a of [-4, 0, 4]) { c.moveTo(x + a * 0.5, y); c.lineTo(x + a, y - 8); } c.stroke(); if (rnd() < 0.3) { dot(c, x + 8, y - 4, 3, ['#fff', '#ffd84a', '#ff9ac0', '#c0a0ff'][Math.floor(rnd() * 4)]); dot(c, x + 8, y - 4, 1.2, '#f0a020'); } }
      // the hill with the way down to the old mine
      c.fillStyle = '#6a5a50'; c.beginPath(); c.ellipse(-10, 11 * KT, 78, 120, 0, 0, TAU); c.fill(); c.fillStyle = '#7c6a5e'; c.beginPath(); c.ellipse(-16, 10.7 * KT, 64, 96, 0, 0, TAU); c.fill();
    });
  }

  private kingdom(sim: Sim) {
    const c = this.c, k = sim.k!, cam = this.cam;
    this.grass ??= this.makeGrass();
    c.drawImage(this.grass, 0, 0, KW * KT, KH * KT);
    box(c, 2, GATE.y - 40, 46, 56, '#5a3c22', 5); box(c, 8, GATE.y - 32, 36, 48, '#17121a', 3); this.label(GATE.x + 6, GATE.y - 66, '⛏️ OLD MINE', '#7ff0ff');
    // ground your walls close in
    c.fillStyle = 'rgba(226,206,160,.38)'; for (const i of k.inside) c.fillRect((i % KW) * KT, Math.floor(i / KW) * KT, KT + 0.5, KT + 0.5);
    if (k.inside.size) c.fillRect(KEEP_AT.c * KT, KEEP_AT.r * KT, KT * 3, KT * 3);
    if (this.ghost) { c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1; c.beginPath(); for (let q = 0; q <= KW; q++) { c.moveTo(q * KT, 0); c.lineTo(q * KT, KH * KT); } for (let r = 0; r <= KH; r++) { c.moveTo(0, r * KT); c.lineTo(KW * KT, r * KT); } c.stroke(); }
    const seen = (x: number, y: number) => x > cam.x - 90 && x < cam.x + cam.w + 90 && y > cam.y - 90 && y < cam.y + cam.h + 140;
    for (const b of k.built) if (b.k === 'pipe' || b.k === 'splitter' || b.k === 'park' || b.k === 'farm') if (seen((b.c + 0.5) * KT, (b.r + 0.5) * KT)) this.flat(sim, b);
    const list: { y: number; f: () => void }[] = [];
    for (const b of k.built) if (!(b.k === 'pipe' || b.k === 'splitter' || b.k === 'farm') && seen((b.c + 0.5) * KT, (b.r + 0.5) * KT)) list.push({ y: (b.r + (b.k === 'park' ? 0.6 : 0.98)) * KT, f: () => this.building(sim, b) });
    list.push({ y: (KEEP_AT.r + 2.95) * KT, f: () => this.keep(k.layers, k.level()) });
    for (const p of k.people) if (p.inside <= 0 && seen(p.x, p.y)) list.push({ y: p.y, f: () => this.folk(p) });
    for (const t of k.troops) list.push({ y: t.y, f: () => this.trooper(t.k, t, 0) });
    for (const e of k.enemies) list.push({ y: e.y, f: () => { const l = lookOf('foe' + e.rival, e.look, () => ({ hat: '#4a4a56', hatKind: 'helmet', shirt: ['#8a2f2a', '#5a3a8a', '#a8641e'][e.rival], trim: '#22202a' })); drawBlocky(c, e.x, e.y - Math.abs(Math.sin(e.step)) * 2, 46, l, { look: e.face, step: Math.sin(e.step), arms: e.loot ? 1 : 0 }); if (e.loot) { c.font = '18px sans-serif'; c.fillText('💰', e.x, e.y - 52); } else this.tool(e.x, e.y, e.face, e.swing, 'sword', '#8a92a0'); if (e.hurt > 0) { c.globalAlpha = 0.5; dot(c, e.x, e.y - 22, 22, '#fff'); c.globalAlpha = 1; } if (e.hp < e.max) this.bar(e.x, e.y - 60, e.hp / e.max, '#ff6a5a'); } });
    list.push({ y: sim.p.y, f: () => this.player(sim) });
    list.sort((a, b) => a.y - b.y); for (const o of list) o.f();
    this.food(sim);
    for (const p of k.people) if (p.inside <= 0 && seen(p.x, p.y)) { if (p.act === 'ask') { c.font = '24px sans-serif'; c.fillText('❗', p.x, p.y - 56 + Math.sin(this.t * 6) * 4); } else if (p.sayT > 0 && p.say) this.bubble(p.x, p.y - 50, p.say, p.sayT * 2); }
    // pointers to things off the screen
    const point = (x: number, y: number, s: string) => { const m = 34, ex = Math.max(cam.x + m, Math.min(cam.x + cam.w - m, x)), ey = Math.max(cam.y + 110, Math.min(cam.y + cam.h - 120, y)); if (Math.abs(ex - x) + Math.abs(ey - y) < 30) return; dot(c, ex, ey, 19, 'rgba(25,15,25,.8)'); c.font = '20px sans-serif'; c.fillText(s, ex, ey + 7); };
    if (k.enemies[0]) point(k.enemies[0].x, k.enemies[0].y, '⚔️');
    if (k.ask?.who) point(k.ask.who.x, k.ask.who.y, '❗');
    else if (k.ask?.k === 'refuge') { const r = k.people.find((p) => p.job === 'refugee'); if (r) point(r.x, r.y, '🏃'); }
    const g = this.ghost;
    if (g) {
      const x = g.c * KT, y = g.r * KT;
      c.globalAlpha = 0.65;
      if (g.k !== 'remove') { const f = { ...k.built[0], k: g.k, c: g.c, r: g.r, hp: 99, item: null, stock: {}, own: false, name: '' } as Built; if (g.k === 'pipe' || g.k === 'splitter' || g.k === 'farm') this.flat(sim, f); else this.building(sim, f); }
      c.globalAlpha = 1; c.strokeStyle = g.k === 'remove' ? '#ff6a5a' : g.ok ? '#8dff9a' : '#ff6a5a'; c.lineWidth = 3; c.strokeRect(x + 1.5, y + 1.5, KT - 3, KT - 3);
    }
  }
  private food(sim: Sim) { const c = this.c; for (const f of sim.k!.foods) if (f.in === (sim.place === 'store')) { const z = Math.sin(f.t * Math.PI) * 70; shadow(c, f.x, f.y + 2, 9); c.save(); c.translate(f.x, f.y - 6 - z - (f.t >= 1 ? Math.abs(Math.sin(this.t * 4)) * 4 : 0)); if (f.t < 1) c.rotate(f.t * 7); if (f.life < 3) c.globalAlpha = f.life / 3; c.font = '22px sans-serif'; c.fillText(f.icon, 0, 7); c.restore(); } }

  private folk(p: Person) {
    const c = this.c;
    if (p.down > 0) { c.save(); c.translate(p.x, p.y); c.rotate(-1.4); drawBlocky(c, 0, 8, 44, this.folkLook(p), { noShadow: true }); c.restore(); return; }
    drawBlocky(c, p.x, p.y - Math.abs(Math.sin(p.step)) * 2, 44, this.folkLook(p), { look: p.face, step: Math.sin(p.step), arms: p.act === 'ask' ? 0.5 + Math.sin(this.t * 8) * 0.4 : 0 });
    if (p.job === 'warrior') this.tool(p.x, p.y, p.face, p.swing, 'sword', '#d8e4f0'); else if (p.act === 'build' && !p.path.length) this.tool(p.x, p.y, p.face, p.swing, 'pick', '#cfc6b4');
    if (p.hp < p.max && p.job === 'warrior') this.bar(p.x, p.y - 58, p.hp / p.max, '#6adf7a');
  }
  private folkLook(p: Person) { return lookOf(p.job === 'warrior' ? 'war' + (p.armor ? 'a' : '') : 'folk', p.look, () => (p.job === 'warrior' ? { hat: p.armor ? '#c8d4e4' : undefined, hatKind: 'helmet', trim: '#7ff0ff', shirt: p.armor ? '#a8b4c4' : SHIRT[(p.look * 11) % 9] } : { style: STYLE[p.look % 5] })); }
  private trooper(k: TroopKind, t: { x: number; y: number; face: number; step: number; swing: number; hp: number; down: number; max?: number }, look: number) {
    const c = this.c, l = lookOf('troop' + k, look, () => ({ hat: k === 'knight' ? '#e8eef8' : k === 'archer' ? '#3a7a4a' : '#8a96a8', hatKind: k === 'archer' ? 'hood' : 'helmet', shirt: k === 'archer' ? '#4a9a5a' : '#3c7be0', trim: k === 'knight' ? '#ffd84a' : '#ffffff' }));
    if (t.down > 0) { c.save(); c.translate(t.x, t.y); c.rotate(-1.4); drawBlocky(c, 0, 8, 46, l, { noShadow: true }); c.restore(); c.font = '14px sans-serif'; c.fillText('💫', t.x - 30, t.y - 20); return; }
    drawBlocky(c, t.x, t.y - Math.abs(Math.sin(t.step)) * 2, k === 'knight' ? 50 : 46, l, { look: t.face, step: Math.sin(t.step) });
    this.tool(t.x, t.y, t.face, t.swing, k === 'archer' ? 'bow' : k === 'knight' ? 'sword' : 'spear');
    const max = t.max ?? 14; if (t.hp < max) this.bar(t.x, t.y - 60, t.hp / max, '#6adf7a');
  }

  private bit(it: Stuff, x: number, y: number) { const c = this.c, s = STUFF[it]; if (s.bar) { poly(c, [x - 7, y + 4, x - 4, y - 4, x + 7, y - 4, x + 4, y + 4], '#2a2230'); poly(c, [x - 5.5, y + 3, x - 3, y - 3, x + 5.5, y - 3, x + 3, y + 3], s.color); } else { dot(c, x, y, 6, '#2a2230'); dot(c, x, y, 4.8, s.color); dot(c, x - 1.5, y - 1.5, 1.4, 'rgba(255,255,255,.7)'); } }

  private flat(sim: Sim, b: Built) {
    const c = this.c, x = b.c * KT, y = b.r * KT, m = KT / 2, k = sim.k!;
    if (b.k === 'farm') {
      box(c, x + 2, y + 2, KT - 4, KT - 4, '#7a5430', 5);
      for (let i = 0; i < 4; i++) { box(c, x + 6, y + 9 + i * 12, KT - 12, 5, '#64421f', 2); for (let j = 0; j < 6; j++) { const w = Math.sin(this.t * 2 + j + i + b.c) * 1.5; c.strokeStyle = '#d8a830'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + 10 + j * 7.4, y + 13 + i * 12); c.lineTo(x + 10 + j * 7.4 + w, y + 3 + i * 12); c.stroke(); dot(c, x + 10 + j * 7.4 + w, y + 2 + i * 12, 2.6, '#f4cc50'); } }
      return;
    }
    if (b.k === 'park') { box(c, x + 2, y + 2, KT - 4, KT - 4, '#68ac4a', 10); return; }
    const on = (dc: number, dr: number) => { const q = k.map.get((b.r + dr) * KW + b.c + dc)?.k; return q === 'pipe' || q === 'splitter' || q === 'chest' || q === 'refinery' || q === 'mine'; };
    const arms = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, d]) => on(a, d)), use = arms.length ? arms : [[1, 0], [-1, 0]];
    for (const [w, col] of [[22, '#4a5260'], [18, '#8e9aac'], [10, '#2f3642']] as const) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); for (const [a, d] of use) { c.moveTo(x + m, y + m); c.lineTo(x + m + a * m, y + m + d * m); } c.stroke(); dot(c, x + m, y + m, w / 2, col); }
    c.strokeStyle = 'rgba(160,220,255,.35)'; c.lineWidth = 3; c.beginPath(); for (const [a, d] of use) { c.moveTo(x + m, y + m - 2); c.lineTo(x + m + a * m, y + m + d * m - 2); } c.stroke();
    if (b.item) { const f = b.from, t = Math.min(1, b.t); let fx = 0, fy = 0; if (f >= 0) { fx = Math.sign((f % KW) - b.c); fy = Math.sign(Math.floor(f / KW) - b.r); } this.bit(b.item, x + m + fx * m * (1 - t), y + m + fy * m * (1 - t)); }
    if (b.k === 'splitter') { box(c, x + 13, y + 13, KT - 26, KT - 26, '#e0a02e', 6); box(c, x + 16, y + 16, KT - 32, KT - 32, '#ffcf5a', 4); c.save(); c.translate(x + m, y + m); c.rotate(this.t * 2); poly(c, [-8, -2.500, 2, -2.500, 2, -7, 9, 0, 2, 7, 2, 2.500, -8, 2.500], '#6a4410'); c.restore(); }
  }

  private building(sim: Sim, b: Built) {
    const c = this.c, ga = c.globalAlpha, x = b.c * KT, y = b.r * KT, m = x + KT / 2, bot = y + KT, k = sim.k!, s = (b.c * 7 + b.r * 3) % 5;
    const at = (dc: number, dr: number) => { const q = k.map.get((b.r + dr) * KW + b.c + dc)?.k; return q === 'wall' || q === 'gate'; };
    const roof = (w: number, top: number, h: number, a: string, d: string) => { poly(c, [m - w / 2 - 5, top, m, top - h, m + w / 2 + 5, top], d); poly(c, [m - w / 2 - 5, top - 3, m, top - h - 3, m, top - 3], a); };
    if (b.k !== 'wall' && b.k !== 'gate' && b.k !== 'park') shadow(c, m, bot - 5, 27, 8);
    switch (b.k) {
      case 'wall': {
        const lv = k.level(), [a, l, d] = lv < 3 ? ['#a87642', '#c89660', '#70481f'] : lv < 5 ? ['#a8a49c', '#c8c4ba', '#6e6a66'] : ['#8ccce0', '#c8f4ff', '#4a8aa8'];
        box(c, x, at(0, -1) ? y - 1 : y + 4, KT + 0.5, at(0, -1) ? 32 : KT - 26, l); box(c, x, y + 30, KT + 0.5, 26, a); box(c, x, y + 30, KT + 0.5, 2, 'rgba(255,255,255,.25)');
        if (lv < 3) for (let i = 0; i < 4; i++) { box(c, x + i * 14 + 12, y + 4, 2, 52, d); }
        else { for (let r = 0; r < 2; r++) for (let i = 0; i < 3; i++) box(c, x + ((i * 20 + r * 10) % 56), y + 34 + r * 11, 1.8, 9, d); box(c, x, y + 43, KT, 1.8, d); }
        for (let i = 0; i < 3; i++) if (!at(0, 1)) box(c, x + 3 + i * 19, y + 24, 12, 9, l, 1); if (!at(0, -1)) for (let i = 0; i < 3; i++) box(c, x + 3 + i * 19, y - 4, 12, 10, l, 1);
        if (!at(-1, 0)) box(c, x, y + 4, 2.500, KT - 4, d); if (!at(1, 0)) box(c, x + KT - 2.500, y + 4, 2.500, KT - 4, d); if (!at(0, 1)) box(c, x, bot - 3, KT + 0.5, 3, d);
        if (b.hp < 17.500) this.bar(m, y - 8, b.hp / 18, '#ffc83a', 40);
        break;
      }
      case 'gate': {
        const side = at(0, 1) || at(0, -1);
        if (side) { box(c, x, y - 12, KT, 16, '#8a8478', 3); box(c, x + 4, y + 4, KT - 8, 8, '#5a3c22'); box(c, x, bot - 12, KT, 14, '#a8a294', 3); c.globalAlpha *= 0.55; for (let i = 0; i < 5; i++) box(c, m - 3, y + 8 + i * 8, 6, 5, '#4a2e14'); c.globalAlpha = ga; }
        else { box(c, x, y - 14, 11, KT + 14, '#a8a294', 2); box(c, x + KT - 11, y - 14, 11, KT + 14, '#a8a294', 2); box(c, x, y - 16, KT, 14, '#8a8478', 3); c.strokeStyle = '#5a3c22'; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 4; i++) { c.moveTo(x + 15 + i * 9, y); c.lineTo(x + 15 + i * 9, y + 18); } c.stroke(); }
        poly(c, [m, y - 40, m + 18, y - 34, m, y - 28], '#3c7be0'); box(c, m - 1, y - 41, 2, 28, '#5a3c22');
        if (b.hp < 25.500) this.bar(m, y - 22, b.hp / 26, '#ffc83a', 40);
        break;
      }
      case 'house': {
        const [a, d] = [['#e0604a', '#a83a2c'], ['#4a8ad0', '#2c5a98'], ['#e8a83a', '#b0701a'], ['#8a6ac8', '#5a3f94'], ['#4aa878', '#2a7450']][s];
        box(c, m - 21, bot - 34, 42, 30, '#f4e4c0', 2); box(c, m - 21, bot - 10, 42, 6, '#c8a878'); roof(42, bot - 32, 26, a, d); box(c, m + 9, bot - 58, 8, 16, '#8a6a5a');
        box(c, m - 6, bot - 22, 12, 18, '#7a4a24', 3); dot(c, m + 3, bot - 13, 1.2, '#ffd84a'); for (const w of [-17, 9]) { box(c, m + w, bot - 26, 9, 9, '#5a3c22', 1); box(c, m + w + 1.2, bot - 24.800, 6.600, 6.600, '#ffe69a'); }
        const z = (this.t * 0.4 + s * 0.2) % 1; c.globalAlpha *= (1 - z) * 0.5; dot(c, m + 13 + z * 8, bot - 60 - z * 22, 4 + z * 5, '#fff'); c.globalAlpha = ga; break;
      }
      case 'park': { const w = Math.sin(this.t + b.c) * 1.5; shadow(c, m, y + 40, 20); box(c, m - 4, y + 16, 8, 24, '#7a5030', 2); dot(c, m - 10 + w, y + 8, 14, '#3f8a3c'); dot(c, m + 10 + w, y + 8, 14, '#478f40'); dot(c, m + w, y - 4, 17, '#57a84a'); dot(c, m - 5 + w, y - 9, 6, '#78c462'); for (const [a, d, q] of [[-20, 46, '#ff7eb6'], [18, 48, '#ffd84a'], [22, 38, '#fff']] as const) dot(c, m + a, y + d, 3.500, q); break; }
      case 'mine': {
        const lv = k.mineLevel(b) || 1; c.fillStyle = '#6a5a50'; c.beginPath(); c.ellipse(m, bot - 6, 30, 38, 0, Math.PI, TAU); c.fill(); c.fillStyle = '#80705f'; c.beginPath(); c.ellipse(m - 5, bot - 12, 20, 28, 0, Math.PI, TAU); c.fill();
        box(c, m - 17, bot - 36, 34, 32, '#120e16', 3); box(c, m - 20, bot - 38, 6, 34, '#9a6a35'); box(c, m + 14, bot - 38, 6, 34, '#9a6a35'); box(c, m - 23, bot - 42, 46, 7, '#b07c40', 2);
        const gem = ['#3a3a44', '#e08a4a', '#d8dce4', '#ffd23f', '#7ff0ff'][lv - 1]; for (const [a, d] of [[-24, -14], [23, -10], [-9, -47], [10, -46]]) { dot(c, m + a, bot + d, 4, gem); dot(c, m + a - 1, bot + d - 1, 1.3, '#fff'); }
        dot(c, m, bot - 24, 4.500 + Math.sin(this.t * 6) * 0.500, '#ffcf5a'); if (b.bonus > 0) { c.font = '15px sans-serif'; c.fillText('💛', m + 22, bot - 46 + Math.sin(this.t * 4) * 3); }
        this.tag(m, bot - 54, b.own ? b.name : `${k.workers(b).length}/4 👷`); break;
      }
      case 'chest': { const f = k.held(b) / 80; box(c, m - 20, bot - 26, 40, 22, '#9a5a2a', 3); c.fillStyle = '#b8743a'; c.beginPath(); c.roundRect(m - 21, bot - 40, 42, 17, [10, 10, 2, 2]); c.fill(); for (const a of [-15, 11]) box(c, m + a, bot - 40, 4, 36, '#f0c040'); box(c, m - 4, bot - 28, 8, 9, '#ffe07a', 2); if (f > 0) { let n = 0; for (const q in b.stock) if (n < 4) this.bit(q as Stuff, m - 12 + n++ * 8, bot - 42); this.bar(m, bot - 58, f, f >= 1 ? '#ff6a5a' : '#7ff0ff'); } break; }
      case 'refinery': {
        const n = k.workers(b).length, hot = !!(b.stock.iron || b.stock.gold || b.stock.copper || b.craft > 0); box(c, m - 24, bot - 34, 48, 30, '#8a5a4c', 2); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) box(c, m - 23 + i * 12 + (r % 2) * 5, bot - 32 + r * 10, 9, 1.500, 'rgba(0,0,0,.2)'); box(c, m - 26, bot - 40, 52, 8, '#5a5f6c', 2); box(c, m + 8, bot - 68, 12, 30, '#6a7080', 2); box(c, m + 6, bot - 70, 16, 5, '#8a92a4', 1);
        c.fillStyle = '#1c1216'; c.beginPath(); c.roundRect(m - 18, bot - 26, 20, 21, [10, 10, 0, 0]); c.fill(); if (hot) { const fl = Math.sin(this.t * 14) * 2; poly(c, [m - 15, bot - 6, m - 12, bot - 17 - fl, m - 8, bot - 11, m - 5, bot - 20 + fl, m - 1, bot - 6], '#ff8a2a'); poly(c, [m - 11, bot - 6, m - 8, bot - 13 + fl, m - 5, bot - 6], '#ffe07a'); const z = (this.t * 0.7) % 1; c.globalAlpha *= (1 - z) * 0.6; dot(c, m + 14 + z * 10, bot - 74 - z * 26, 5 + z * 8, '#d8d8e0'); c.globalAlpha = ga; }
        c.font = '14px sans-serif'; c.fillText(b.makes === 'armor' ? '🦺' : b.makes === 'sword' ? '🗡️' : '🧱', m + 13, bot - 14); this.tag(m - 8, bot - 58, `${n}/10 👷`); break;
      }
      case 'barracks': { box(c, m - 24, bot - 36, 48, 32, '#a8a294', 2); for (let i = 0; i < 4; i++) box(c, m - 25 + i * 14, bot - 43, 9, 9, '#c0baac', 1); box(c, m - 8, bot - 24, 16, 20, '#5a3c22', 6); c.font = '17px sans-serif'; c.fillText('⚔️', m, bot - 42); for (const a of [-20, 13]) box(c, m + a, bot - 28, 7, 14, '#3c7be0'); break; }
      case 'tower': { box(c, m - 14, bot - 66, 28, 62, '#a8a294', 2); box(c, m + 6, bot - 66, 8, 62, 'rgba(0,0,0,.12)'); for (let i = 0; i < 5; i++) box(c, m - 11 + (i % 2) * 10, bot - 58 + i * 11, 8, 2, 'rgba(0,0,0,.18)'); box(c, m - 18, bot - 76, 36, 13, '#c0baac', 2); for (let i = 0; i < 3; i++) box(c, m - 18 + i * 14, bot - 83, 8, 9, '#c0baac', 1); box(c, m - 3, bot - 50, 6, 13, '#2a2230', 3); poly(c, [m, bot - 104, m + 20, bot - 98, m, bot - 91], '#e0443c'); box(c, m - 1, bot - 105, 2, 28, '#5a3c22'); break; }
      case 'fountain': { c.fillStyle = '#b8b4aa'; c.beginPath(); c.ellipse(m, bot - 16, 25, 14, 0, 0, TAU); c.fill(); c.fillStyle = '#5ac0ec'; c.beginPath(); c.ellipse(m, bot - 18, 20, 10, 0, 0, TAU); c.fill(); box(c, m - 4, bot - 44, 8, 26, '#d0ccc2', 2); c.fillStyle = '#c8c4ba'; c.beginPath(); c.ellipse(m, bot - 42, 12, 5, 0, 0, TAU); c.fill(); for (let i = 0; i < 10; i++) { const t = (this.t * 0.9 + i / 10) % 1, a = (i % 2 ? 1 : -1) * (6 + i); dot(c, m + a * t * 1.3, bot - 46 - Math.sin(t * Math.PI) * 16 + t * 26, 2.200, '#c8f0ff'); } break; }
      case 'store': {
        const st = STORES[b.shop] ?? STORES[0]; box(c, m - 24, bot - 40, 48, 36, '#f8ecd0', 2); box(c, m - 27, bot - 46, 54, 8, st.color, 2); for (let i = 0; i < 6; i++) { box(c, m - 27 + i * 9, bot - 38, 9, 8, i % 2 ? '#fff' : st.color); dot(c, m - 22.500 + i * 9, bot - 30, 4.500, i % 2 ? '#fff' : st.color); }
        box(c, m - 20, bot - 24, 18, 14, '#5a3c22', 1); box(c, m - 18.500, bot - 22.500, 15, 11, '#bfe8ff'); box(c, m + 4, bot - 24, 14, 20, '#7a4a24', 2); box(c, m - 12, bot - 66, 24, 21, '#5a3c22', 4); c.font = '15px sans-serif'; c.fillText(st.icon, m, bot - 50); break;
      }
    }
  }
  private tag(x: number, y: number, s: string) { const c = this.c; c.font = '800 11px ui-rounded, system-ui, sans-serif'; const w = c.measureText(s).width + 10; box(c, x - w / 2, y - 8, w, 15, 'rgba(25,15,25,.75)', 6); c.fillStyle = '#fff'; c.fillText(s, x, y + 3.500); }

  /** The castle: every layer makes it a tiny bit taller, and each level looks grander. */
  private keep(layers: number, lv: number) {
    const c = this.c, k = Math.min(1, layers / KEEP[4].at), bot = (KEEP_AT.r + 2.95) * KT, w = 104 + k * 56, h = 44 + k * 92, x = KX;
    const [a, l, d] = lv < 2 ? ['#d8b880', '#ecd4a4', '#a08050'] : lv < 3 ? ['#b07c44', '#cc9a62', '#74491f'] : lv < 5 ? ['#b4b0a6', '#d2cec2', '#7c7872'] : ['#9adcec', '#d4f8ff', '#5a9ab8'];
    shadow(c, x, bot - 2, w * 0.72, 22);
    const wall = (cx: number, ww: number, hh: number) => {
      box(c, cx - ww / 2, bot - hh, ww, hh, a); box(c, cx + ww / 2 - ww * 0.16, bot - hh, ww * 0.16, hh, 'rgba(0,0,0,.13)');
      if (lv < 3) for (let i = 1; i < ww / 11; i++) box(c, cx - ww / 2 + i * 11, bot - hh, 1.5, hh, d); else for (let r = 0; r < hh / 11; r++) for (let i = 0; i < ww / 22; i++) box(c, Math.min(cx + ww / 2 - 9, cx - ww / 2 + 3 + i * 22 + (r % 2) * 11), bot - hh + 5 + r * 11, 9, 1.8, 'rgba(0,0,0,.12)');
      if (lv > 1) for (let i = 0; i < Math.floor(ww / 15); i++) box(c, cx - ww / 2 + 1 + i * (ww / Math.floor(ww / 15)), bot - hh - 9, 9, 10, l, 1); else poly(c, [cx - ww / 2 - 8, bot - hh, cx, bot - hh - 34, cx + ww / 2 + 8, bot - hh], '#c8584a');
      box(c, cx - ww / 2, bot - hh, ww, 3, l);
    };
    const spire = (cx: number, ww: number, hh: number, col: string) => { wall(cx, ww, hh); if (lv > 2) { poly(c, [cx - ww / 2 - 4, bot - hh - 6, cx, bot - hh - 42, cx + ww / 2 + 4, bot - hh - 6], col); poly(c, [cx - ww / 2 - 4, bot - hh - 6, cx, bot - hh - 42, cx - 2, bot - hh - 6], 'rgba(255,255,255,.18)'); } box(c, cx - 3, bot - hh + 14, 6, 13, '#2a2230', 3); };
    const roof = lv === 5 ? '#3c9ae0' : '#4a6ac0';
    if (lv > 3) { spire(x - w * 0.24, 30, h * 1.35, roof); spire(x + w * 0.24, 30, h * 1.35, roof); }
    if (lv > 2) spire(x, 40, h * 1.62, lv === 5 ? '#7a5ae0' : roof);
    wall(x, w, h);
    if (lv > 1) { spire(x - w / 2, 30, h * 1.2, roof); spire(x + w / 2, 30, h * 1.2, roof); }
    c.fillStyle = '#3a2616'; c.beginPath(); c.roundRect(x - 15, bot - 36, 30, 36, [15, 15, 0, 0]); c.fill(); c.fillStyle = '#6b4424'; c.beginPath(); c.roundRect(x - 12, bot - 33, 24, 33, [12, 12, 0, 0]); c.fill(); box(c, x - 1, bot - 33, 2, 33, '#3a2616'); dot(c, x + 4, bot - 15, 1.8, '#ffd84a');
    for (let i = 0; i < 1 + Math.floor(k * 2); i++) for (const s of [-1, 1]) if (h > 40 + i * 30) { box(c, x + s * w * 0.27 - 5, bot - 34 - i * 30, 10, 15, '#2a2230', 5); box(c, x + s * w * 0.27 - 3.500, bot - 32 - i * 30, 7, 12, '#ffdf8a', 3.500); }
    const top = bot - (lv > 2 ? h * 1.62 + 42 : lv > 1 ? h + 8 : h + 34), f = Math.sin(this.t * 4) * 3; box(c, x - 1.500, top - 26, 3, 28, '#5a3c22'); poly(c, [x, top - 26, x + 28, top - 20 + f, x, top - 10], '#3c7be0'); c.font = '10px sans-serif'; c.fillText('💎', x + 9, top - 14 + f * 0.4);
    if (lv === 5) for (let i = 0; i < 5; i++) { const s = (this.t * 0.5 + i * 0.21) % 1; if (s < 0.4) this.spark(x - w / 2 + ((i * 47) % w), bot - h * 0.4 - i * 22, Math.sin((s / 0.4) * Math.PI) * 10); }
  }

  // ---------- inside a store ----------
  private store(sim: Sim) {
    const c = this.c, k = sim.k!, b = k.map.get(k.store), st = STORES[b?.shop ?? 0], w = ROOM.w, h = ROOM.h;
    box(c, 0, 0, w, h, '#c89a62', 10); for (let r = 0; r < 8; r++) { box(c, 0, 110 + r * 38, w, 2, 'rgba(80,45,15,.3)'); for (let i = 0; i < 6; i++) box(c, i * 120 + (r % 2) * 60, 110 + r * 38, 2, 38, 'rgba(80,45,15,.22)'); }
    box(c, 0, 0, w, 112, '#f4e2bc', 10); box(c, 0, 104, w, 9, '#8a5a2b'); box(c, 0, 0, w, 14, st.color, 8);
    for (const sx of [24, w - 194]) for (let r = 0; r < 2; r++) { box(c, sx, 52 + r * 40, 170, 6, '#7a4a24', 2); c.font = '22px sans-serif'; for (let i = 0; i < 6; i++) c.fillText(st.icon, sx + 18 + i * 27, 49 + r * 40); }
    this.label(w / 2, 22, (b?.name ?? st.name).toUpperCase(), '#ffe14a');
    const keeper = k.people.find((p) => p.job === 'store' && p.at === k.store);
    if (keeper) drawBlocky(c, w / 2, 128, 54, this.folkLook(keeper), { arms: k.mood() >= 58 ? 0.6 + Math.sin(this.t * 7) * 0.3 : 0 });
    box(c, w / 2 - 80, 108, 160, 12, '#b07a3e', 4); box(c, w / 2 - 76, 120, 152, 24, '#7a4e28', 2); c.font = '20px sans-serif'; c.fillText('🍪', w / 2 - 48, 108); c.fillText('🥤', w / 2 + 48, 108);
    box(c, w / 2 - 50, h - 14, 100, 14, st.color, 4);
    const list: { y: number; f: () => void }[] = [{ y: sim.p.y, f: () => this.player(sim) }], pals = k.settled(), love = k.mood() >= 58;
    for (let i = 0; i < k.shoppers(); i++) { const s = k.shopper(i), p = pals[(i * 3 + 1) % pals.length]; if (p) list.push({ y: s.y, f: () => { drawBlocky(c, s.x, s.y, 50, lookOf('folk', (p.look + i * 13) % 1000, () => ({ style: STYLE[(p.look + i) % 5] })), { look: Math.sign(sim.p.x - s.x) * 0.8, arms: love ? 0.45 + Math.sin(this.t * 6 + i * 2) * 0.45 : 0 }); if (love && (this.t * 0.5 + i * 0.4) % 2 < 0.8) { c.font = '15px sans-serif'; c.fillText('💛', s.x, s.y - 58); } } }); }
    list.sort((a, q) => a.y - q.y); for (const o of list) o.f();
    this.food(sim);
  }

  /** The little map of your kingdom or the mine in the corner. */
  mini(sim: Sim, cv: HTMLCanvasElement) {
    const c = cv.getContext('2d')!, mine = sim.place === 'mine', w = mine ? W : KW, h = mine ? H : KH, s = 3;
    if (cv.width !== w * s) { cv.width = w * s; cv.height = h * s; }
    c.fillStyle = mine ? '#1c1620' : '#6aa84a'; c.fillRect(0, 0, w * s, h * s);
    const px = (x: number, y: number, col: string, q = 1) => { c.fillStyle = col; c.fillRect((x - (q - 1) / 2) * s, (y - (q - 1) / 2) * s, q * s, q * s); };
    if (mine) {
      for (let i = 0; i < W * H; i++) { const t = sim.grid[i]; if (t === FLOOR) px(i % W, Math.floor(i / W), '#8a7055'); else if (t === CRYSTAL) px(i % W, Math.floor(i / W), '#7ff0ff'); }
      for (const m of sim.miners) if (m.state !== 'gone' && m.state !== 'ko') px(m.x / T - 0.5, m.y / T - 0.5, m.state === 'work' ? '#e8c84a' : m.state === 'snoop' || m.state === 'blocked' ? '#ff9a3a' : '#ff4a3a', 1.6);
      for (const i of sim.boards.keys()) px(i % W, Math.floor(i / W), '#d09a58');
    } else {
      for (const i of sim.k!.inside) px(i % KW, Math.floor(i / KW), '#d8c898');
      for (const b of sim.k!.built) px(b.c, b.r, b.k === 'wall' ? '#6a5a4a' : b.k === 'gate' ? '#3c7be0' : b.k === 'pipe' || b.k === 'splitter' ? '#7a8698' : b.k === 'park' || b.k === 'farm' ? '#3f8a3c' : '#e8a85a');
      px(KEEP_AT.c + 1, KEEP_AT.r + 1, '#fff', 3); for (const p of sim.k!.people) if (p.inside <= 0) px(p.x / KT - 0.5, p.y / KT - 0.5, p.job === 'refugee' ? '#ffe14a' : '#fff4c8', 0.7); for (const e of sim.k!.enemies) px(e.x / KT - 0.5, e.y / KT - 0.5, '#ff3a2a', 1.4);
    }
    px(sim.p.x / (mine ? T : KT) - 0.5, sim.p.y / (mine ? T : KT) - 0.5, '#fff', 2); px(sim.p.x / (mine ? T : KT) - 0.5, sim.p.y / (mine ? T : KT) - 0.5, '#e0443c', 1.3);
  }
}
