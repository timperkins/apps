import { weather } from './levels';
import { CX, CY, ISLE, Island, PIRATE_R, PLAYER_R, ROUND, SAFE_R, rng } from './world';
import { BOOTS_TIME, HINT_R, type Gift, type Ev, type Snap } from './sim';
import { sfx } from './audio';
import { blend, glow, puff, solid, icon } from './flat';

// What you see and steer: your explorer, everyone else (as the host reports them), the pirates,
// the map circles, and the island. The rules live in sim.ts on the host's device.

const SPEED = 165;
const VIEW = 500; // world units across the short side of the screen
const DIG_LOCK = 0.7;
const STUN_LOCK = 1.6;

export interface Player {
  id: number;
  name: string;
  color: string;
}

interface Body {
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
}

interface Other extends Body {
  carry: number;
  bank: number;
  stun: boolean;
  dig: boolean;
}

interface Pirate extends Body {
  chase: boolean;
  captain: boolean;
}

const GIFT_ICON: Record<Gift, string> = { boots: '👟', shield: '🛡️', glass: '🔍' };

interface Float {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  life: number;
  color: string;
}

// ---- input ----

const keys = new Set<string>();
let digEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if ((e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) digEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** The thumbstick: touch anywhere on the island and drag. */
const stick = { on: false, id: -1, ox: 0, oy: 0, x: 0, y: 0 };

export function bindControls(canvas: HTMLCanvasElement, digBtn: HTMLElement) {
  canvas.addEventListener('pointerdown', e => {
    if (stick.on) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    Object.assign(stick, { on: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY });
  });
  canvas.addEventListener('pointermove', e => {
    if (stick.on && e.pointerId === stick.id) {
      stick.x = e.clientX;
      stick.y = e.clientY;
    }
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId === stick.id) stick.on = false;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  digBtn.addEventListener('pointerdown', e => {
    e.preventDefault();
    digEdge = true;
    digBtn.classList.add('down');
  });
  const up = () => digBtn.classList.remove('down');
  digBtn.addEventListener('pointerup', up);
  digBtn.addEventListener('pointercancel', up);
  digBtn.addEventListener('contextmenu', e => e.preventDefault());
}

function inputDir(): [number, number] {
  let x = 0,
    y = 0;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) y -= 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) y += 1;
  if (stick.on) {
    const dx = stick.x - stick.ox,
      dy = stick.y - stick.oy,
      d = Math.hypot(dx, dy);
    if (d > 8) {
      const k = Math.min(1, d / 50) / d;
      x += dx * k;
      y += dy * k;
    }
  }
  const d = Math.hypot(x, y);
  return d > 1 ? [x / d, y / d] : [x, y];
}

// ---- the game view ----

export interface GameOpts {
  canvas: HTMLCanvasElement;
  map: HTMLCanvasElement;
  seed: number;
  myId: number;
  players: Player[];
  start: { x: number; y: number };
  /** Each frame, before drawing (the host runs the rules here). */
  onFrame?: (dt: number) => void;
  onDig: (x: number, y: number) => void;
  toast: (text: string, color?: string) => void;
}

export class Game {
  island: Island;
  me: Body;
  carry = 0;
  bank = 0;
  time = 0;
  others = new Map<number, Other>();
  pirates: Pirate[] = [];
  hints: { id: number; x: number; y: number; born: number }[] = [];
  coins = new Map<number, { x: number; y: number }>();
  gifts: { id: number; x: number; y: number; k: Gift }[] = [];
  private boots = 0;
  private shield = false;
  holes: { x: number; y: number }[] = [];
  private floats: Float[] = [];
  private bits: Bit[] = [];
  private digT = 0;
  private stunT = 0;
  private walk = 0;
  private raf = 0;
  private last = 0;
  private clock = 0;
  private ctx: CanvasRenderingContext2D;
  private mctx: CanvasRenderingContext2D;
  private names = new Map<number, Player>();
  private shore: Path2D;
  private sand: Path2D;
  private grass: Path2D;
  private tufts: [number, number, number][] = [];
  private smooth = true;
  private lastBeep = -1;

  constructor(private o: GameOpts) {
    this.island = new Island(o.seed);
    this.ctx = o.canvas.getContext('2d')!;
    this.mctx = o.map.getContext('2d')!;
    this.me = { x: o.start.x, y: o.start.y, tx: o.start.x, ty: o.start.y, face: 1 };
    for (const p of o.players) this.names.set(p.id, p);
    const path = (inset: number) => {
      const p = new Path2D();
      this.island.outline(240, inset).forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.closePath();
      return p;
    };
    this.shore = path(-45);
    this.sand = path(0);
    this.grass = path(65);
    const r = rng(o.seed ^ 77);
    for (let i = 0; i < 900; i++) {
      const x = CX + (r() * 2 - 1) * 860,
        y = CY + (r() * 2 - 1) * 860;
      if (this.island.isLand(x, y, 75)) this.tufts.push([x, y, r()]);
    }
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  get stunned() {
    return this.stunT > 0;
  }
  get digging() {
    return this.digT > 0;
  }

  /** The latest from the host. `smooth` false when it comes from this device. */
  apply(s: Snap, smooth: boolean) {
    this.smooth = smooth;
    this.time = s.time;
    const seen = new Set<number>();
    for (const [id, x, y, carry, bank, stun, dig] of s.P) {
      if (id === this.o.myId) {
        this.carry = carry;
        this.bank = bank;
        continue;
      }
      seen.add(id);
      let p = this.others.get(id);
      if (!p) {
        p = { x, y, tx: x, ty: y, face: 1, carry, bank, stun: !!stun, dig: !!dig };
        this.others.set(id, p);
      }
      Object.assign(p, { tx: x, ty: y, carry, bank, stun: !!stun, dig: !!dig });
      if (!smooth) Object.assign(p, { x, y });
    }
    for (const id of this.others.keys()) if (!seen.has(id)) this.others.delete(id);
    s.R.forEach(([x, y, c, cap], i) => {
      let r = this.pirates[i];
      if (!r) r = this.pirates[i] = { x, y, tx: x, ty: y, face: 1, chase: false, captain: !!cap };
      Object.assign(r, { tx: x, ty: y, chase: !!c, captain: !!cap });
      if (!smooth) Object.assign(r, { x, y });
    });
    this.pirates.length = s.R.length;
    const now = this.clock;
    this.hints = s.T.map(([id, x, y]) => this.hints.find(h => h.id === id) ?? { id, x, y, born: now });
    this.gifts = s.G.map(([id, x, y, k]) => ({ id, x, y, k }));
    this.coins.clear();
    for (const [id, x, y] of s.C) this.coins.set(id, { x, y });
  }

  event(ev: Ev) {
    const mine = 'id' in ev && ev.id === this.o.myId;
    const who = 'id' in ev ? this.whoAt(ev.id) : null;
    switch (ev.e) {
      case 'hole':
        this.holes.push({ x: ev.x, y: ev.y });
        if (this.holes.length > 200) this.holes.shift();
        break;
      case 'found':
        this.float(ev.x, ev.y - 20, `+${ev.v} 💰`, '#ffd23f', ev.big ? 30 : 22);
        this.sparkle(ev.x, ev.y, ev.big ? 40 : 24);
        if (mine) {
          sfx.found(ev.big);
          this.o.toast(ev.big ? `HUGE treasure! +${ev.v} gold!` : `Treasure! +${ev.v} gold`, '#ffd23f');
        } else if (who && this.near(who, 400)) sfx.coin();
        break;
      case 'miss':
        if (mine) {
          sfx.thud();
          const t = { hot: ['🔥 Hot! It’s really close!', '#ff7a3c'], warm: ['☀️ Warm…', '#ffd23f'], cold: ['❄️ Cold. Nothing here.', '#9fd8ff'] }[ev.h];
          this.o.toast(t[0], t[1]);
        }
        break;
      case 'hit':
        this.float(ev.x, ev.y - 26, ev.lost ? `-${ev.lost}` : 'Arrr!', '#ff5a5f', 22);
        if (mine) {
          this.stunT = STUN_LOCK;
          this.digT = 0;
          sfx.hit();
          this.o.toast(ev.lost ? `A pirate got you! You dropped ${ev.lost} gold.` : 'A pirate got you! Arrr!', '#ff5a5f');
        } else if (who && this.near(who, 400)) sfx.arr();
        break;
      case 'bank':
        if (mine) {
          sfx.bank();
          this.o.toast(`⚓ ${ev.v} gold safe on your ship!`, '#7ae15a');
          this.float(this.me.x, this.me.y - 30, `+${ev.v} ⚓`, '#7ae15a', 22);
        }
        break;
      case 'coin':
        if (mine) sfx.coin();
        break;
      case 'item':
        if (!mine) break;
        sfx.found(false);
        if (ev.k === 'boots') this.boots = BOOTS_TIME;
        if (ev.k === 'shield') this.shield = true;
        this.o.toast({ boots: '👟 Fast boots! Run!', shield: '🛡️ A shield! It stops one pirate.', glass: '🔍 A spyglass! The nearest chest is right under the middle of its circle.' }[ev.k], '#9fd8ff');
        break;
      case 'saved':
        if (!mine) break;
        this.shield = false;
        sfx.hit();
        this.o.toast('🛡️ Your shield stopped a pirate!', '#7ae15a');
        break;
      case 'pirates':
        sfx.arr();
        this.o.toast('🏴‍☠️ More pirates landed on the island!', '#ff9f1c');
        break;
    }
  }

  private whoAt(id: number): Body | null {
    return id === this.o.myId ? this.me : this.others.get(id) ?? null;
  }
  private near(b: Body, d: number) {
    return Math.hypot(b.x - this.me.x, b.y - this.me.y) < d;
  }

  private float(x: number, y: number, text: string, color: string, size: number) {
    this.floats.push({ x, y, text, color, life: 1.4, size });
  }

  private sparkle(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 40 + Math.random() * 120;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, z: 0, vz: 150 + Math.random() * 200, life: 1, color: Math.random() < 0.7 ? '#ffd23f' : '#fff6c2' });
    }
  }

  private dirt(x: number, y: number) {
    for (let i = 0; i < 3; i++) {
      const a = Math.random() * Math.PI * 2;
      this.bits.push({ x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 40, z: 0, vz: 120 + Math.random() * 90, life: 0.6, color: Math.random() < 0.5 ? '#8a5a2b' : '#b07a3e' });
    }
  }

  private frame(dt: number) {
    this.clock += dt;
    // you
    this.stunT = Math.max(0, this.stunT - dt);
    const wasDigging = this.digT > 0;
    this.digT = Math.max(0, this.digT - dt);
    if (wasDigging) this.dirt(this.me.x + this.me.face * 12, this.me.y + 8);
    const [dx, dy] = inputDir();
    this.boots = Math.max(0, this.boots - dt);
    if (!this.stunT && !this.digT && (dx || dy)) {
      const pace = SPEED * (this.boots ? 1.4 : 1) * this.island.pace(this.me.x, this.me.y) * dt;
      const m = this.island.move(this.me.x, this.me.y, dx * pace, dy * pace, PLAYER_R);
      this.me.x = m.x;
      this.me.y = m.y;
      if (dx) this.me.face = dx > 0 ? 1 : -1;
      this.walk += dt * 10;
    }
    if (digEdge) {
      digEdge = false;
      if (!this.stunT && !this.digT && this.time < ROUND) {
        if (this.island.inSafe(this.me.x, this.me.y)) this.o.toast('No digging on the dock! Go find the treasure.', '#9fd8ff');
        else {
          this.digT = DIG_LOCK;
          sfx.dig();
          this.o.onDig(this.me.x, this.me.y);
        }
      }
    }
    this.o.onFrame?.(dt);
    // everyone else glides to where the host last saw them
    const k = this.smooth ? Math.min(1, dt * 12) : 1;
    for (const b of [...this.others.values(), ...this.pirates]) {
      const mx = b.tx - b.x;
      if (Math.abs(mx) > 0.5) b.face = mx > 0 ? 1 : -1;
      b.x += mx * k;
      b.y += (b.ty - b.y) * k;
    }
    for (const p of this.others.values()) if (p.dig && Math.random() < 0.5) this.dirt(p.x + p.face * 12, p.y + 8);
    for (const f of this.floats) {
      f.life -= dt;
      f.y -= 30 * dt;
    }
    this.floats = this.floats.filter(f => f.life > 0);
    for (const b of this.bits) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vz -= 600 * dt;
      b.z = Math.max(0, b.z + b.vz * dt);
    }
    this.bits = this.bits.filter(b => b.life > 0);
    // last 10 seconds
    const left = Math.ceil(ROUND - this.time);
    if (left <= 10 && left > 0 && left !== this.lastBeep) {
      this.lastBeep = left;
      sfx.beep(left <= 3);
    }
    this.draw();
    if (Math.floor(this.clock * 10) % 3 === 0) this.drawMap();
  }

  // ---- drawing ----

  private draw() {
    const cv = this.o.canvas,
      dpr = Math.min(2, devicePixelRatio || 1);
    const w = cv.clientWidth,
      h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const c = this.ctx;
    const s = Math.min(w, h) / VIEW;
    const camX = this.me.x,
      camY = this.me.y - 20;
    const vw = w / s / 2 + 60,
      vh = h / s / 2 + 60;
    const inView = (x: number, y: number, m = 0) => Math.abs(x - camX) < vw + m && Math.abs(y - camY) < vh + m;

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#1f7fbf';
    c.fillRect(0, 0, w, h);
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - camX * s), dpr * (h / 2 - camY * s));

    // waves
    c.strokeStyle = 'rgba(255,255,255,0.18)';
    c.lineWidth = 2;
    const gx0 = Math.floor((camX - vw) / 120) * 120,
      gy0 = Math.floor((camY - vh) / 90) * 90;
    for (let y = gy0; y < camY + vh; y += 90)
      for (let x = gx0; x < camX + vw; x += 120) {
        const o = Math.sin(this.clock * 1.5 + x * 0.01 + y * 0.02) * 10;
        c.beginPath();
        c.moveTo(x + o, y);
        c.quadraticCurveTo(x + o + 12, y - 8, x + o + 24, y);
        c.stroke();
      }

    // the island
    c.fillStyle = '#4cb3d9';
    c.fill(this.shore);
    c.fillStyle = ISLE.sand ?? '#f2d48a';
    c.fill(this.sand);
    c.fillStyle = ISLE.grass ?? '#5fb84a';
    c.fill(this.grass);
    c.fillStyle = ISLE.grass ? blend(ISLE.grass, '#3a4a20', 0.18) : '#4fa63e';
    for (const [x, y, r] of this.tufts) {
      if (!inView(x, y)) continue;
      c.beginPath();
      c.ellipse(x, y, 10 + r * 10, 5 + r * 4, 0, 0, Math.PI * 2);
      c.fill();
    }

    for (const q of this.island.things) if (q.kind === 'quick' && inView(q.x, q.y)) this.drawQuicksand(q.x, q.y, q.r);

    // the dock and your ship
    const isl = this.island,
      d = isl.dock,
      sh = isl.ship;
    c.fillStyle = '#9b6a3c';
    c.fillRect(d.x - 18, d.y, 36, sh.y - d.y - 20);
    c.strokeStyle = '#6e4622';
    c.lineWidth = 2;
    for (let y = d.y + 8; y < sh.y - 20; y += 12) {
      c.beginPath();
      c.moveTo(d.x - 18, y);
      c.lineTo(d.x + 18, y);
      c.stroke();
    }
    c.setLineDash([10, 8]);
    c.strokeStyle = '#ffd23f';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(d.x, d.y, SAFE_R, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = 'rgba(255,210,63,0.12)';
    c.fill();
    this.emoji('⛵', sh.x, sh.y + 10, 120);
    this.label('⚓ BANK YOUR GOLD', d.x, d.y - SAFE_R - 10, 15, '#fff');

    // pirate camp
    this.emoji('⛺', CX - 30, CY - 20, 54);
    this.emoji('🏴‍☠️', CX + 35, CY - 35, 34);
    this.emoji('🔥', CX + 10, CY + 25, 26 + Math.sin(this.clock * 9) * 2);

    // holes you've dug
    for (const hl of this.holes) {
      if (!inView(hl.x, hl.y)) continue;
      c.fillStyle = '#7a4f26';
      c.beginPath();
      c.ellipse(hl.x, hl.y + 4, 13, 8, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4a2c12';
      c.beginPath();
      c.ellipse(hl.x, hl.y + 4, 9, 5, 0, 0, Math.PI * 2);
      c.fill();
    }

    // the map circles
    for (const hn of this.hints) {
      const grow = Math.min(1, (this.clock - hn.born) * 2);
      c.fillStyle = 'rgba(220,40,40,0.1)';
      c.beginPath();
      c.arc(hn.x, hn.y, HINT_R * grow, 0, Math.PI * 2);
      c.fill();
      c.setLineDash([12, 9]);
      c.lineDashOffset = -this.clock * 20;
      c.strokeStyle = 'rgba(200,30,30,0.85)';
      c.lineWidth = 4;
      c.stroke();
      c.setLineDash([]);
      this.emoji('🗺️', hn.x, hn.y - HINT_R * grow - 4, 22);
    }

    // coins
    for (const [, cn] of this.coins) {
      if (!inView(cn.x, cn.y)) continue;
      const b = Math.sin(this.clock * 5 + cn.x) * 2;
      c.fillStyle = 'rgba(0,0,0,0.2)';
      c.beginPath();
      c.ellipse(cn.x, cn.y + 7, 7, 3, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffd23f';
      c.strokeStyle = '#c28f00';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cn.x, cn.y - b, 7, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }

    // things that washed ashore
    for (const g of this.gifts) {
      if (!inView(g.x, g.y)) continue;
      const b = Math.sin(this.clock * 3 + g.x) * 3;
      glow(c, g.x, g.y - 8, 34, '#bfe8ff', 0.7);
      this.shadow(g.x, g.y + 9, 13);
      icon(c, GIFT_ICON[g.k], g.x, g.y - 8 + b, 30);
    }
    if (this.shield) icon(c, '🛡️', this.me.x + 24, this.me.y - 34, 20);
    if (this.boots) icon(c, '👟', this.me.x - 24, this.me.y - 34, 18);

    // rocks and bushes under everyone
    for (const t of isl.things) {
      if (t.kind === 'palm' || t.kind === 'quick' || !inView(t.x, t.y)) continue;
      this.emoji(t.kind === 'rock' ? '🪨' : '🌿', t.x, t.y, t.r * 2.6);
    }

    // people, back to front
    type Drawable = { y: number; draw: () => void };
    const list: Drawable[] = [];
    for (const [id, p] of this.others) if (inView(p.x, p.y)) list.push({ y: p.y, draw: () => this.drawExplorer(p, id, p.stun, p.dig, p.carry) });
    list.push({ y: this.me.y, draw: () => this.drawExplorer(this.me, this.o.myId, this.stunT > 0, this.digT > 0, this.carry) });
    for (const r of this.pirates) if (inView(r.x, r.y)) list.push({ y: r.y, draw: () => this.drawPirate(r) });
    for (const t of isl.things) if (t.kind === 'palm' && inView(t.x, t.y, 40)) list.push({ y: t.y, draw: () => this.drawPalm(t.x, t.y, t.r) });
    list.sort((a, b) => a.y - b.y);
    for (const dr of list) dr.draw();

    for (const b of this.bits) {
      c.globalAlpha = Math.min(1, b.life * 2);
      c.fillStyle = b.color;
      c.fillRect(b.x - 2.5, b.y - b.z - 2.5, 5, 5);
    }
    c.globalAlpha = 1;
    for (const f of this.floats) {
      c.globalAlpha = Math.min(1, f.life);
      this.label(f.text, f.x, f.y, f.size, f.color);
    }
    c.globalAlpha = 1;

    // screen space: arrows to map circles off screen, and the thumbstick
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    weather(c, w, h, this.clock, ISLE.mood ?? 'day', camX * s, ISLE.dark ? 0.9 : 0.8);
    if (ISLE.mood === 'night') {
      // your lantern
      const reach = VIEW * s;
      const lamp = c.createRadialGradient(w / 2, h / 2 + 8, reach * 0.1, w / 2, h / 2 + 8, reach * (ISLE.dark ? 0.5 : 0.85));
      lamp.addColorStop(0, 'rgba(255,190,90,0.16)');
      lamp.addColorStop(0.5, `rgba(6,8,24,${ISLE.dark ? 0.45 : 0.2})`);
      lamp.addColorStop(1, `rgba(3,4,16,${ISLE.dark ? 0.8 : 0.55})`);
      c.fillStyle = lamp;
      c.fillRect(0, 0, w, h);
    }
    for (const hn of this.hints) {
      const sx = (hn.x - camX) * s + w / 2,
        sy = (hn.y - camY) * s + h / 2;
      if (sx > -HINT_R * s * 0.5 && sx < w + HINT_R * s * 0.5 && sy > -HINT_R * s * 0.5 && sy < h + HINT_R * s * 0.5) continue;
      const a = Math.atan2(sy - h / 2, sx - w / 2);
      const m = 34;
      const rx = (w / 2 - m) / Math.abs(Math.cos(a) || 1e-6),
        ry = (h / 2 - m - 70) / Math.abs(Math.sin(a) || 1e-6);
      const rr = Math.min(rx, ry);
      const ax = w / 2 + Math.cos(a) * rr,
        ay = h / 2 + Math.sin(a) * rr;
      c.save();
      c.translate(ax, ay);
      c.rotate(a);
      c.fillStyle = 'rgba(200,30,30,0.9)';
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(14, 0);
      c.lineTo(-8, -10);
      c.lineTo(-8, 10);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    if (stick.on) {
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2);
      c.stroke();
      const dx = stick.x - stick.ox,
        dy = stick.y - stick.oy,
        dd = Math.hypot(dx, dy),
        k = dd > 50 ? 50 / dd : 1;
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.beginPath();
      c.arc(stick.ox + dx * k, stick.oy + dy * k, 22, 0, Math.PI * 2);
      c.fill();
    }
  }

  private emoji(e: string, x: number, y: number, size: number) {
    const c = this.ctx;
    c.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(e, x, y);
  }

  private label(t: string, x: number, y: number, size: number, color: string) {
    const c = this.ctx;
    c.font = `900 ${size}px system-ui, -apple-system, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.strokeText(t, x, y);
    c.fillStyle = color;
    c.fillText(t, x, y);
  }

  /** A wet, slowly turning pool of sand. */
  private drawQuicksand(x: number, y: number, r: number) {
    const c = this.ctx;
    const pool = new Path2D();
    pool.ellipse(x, y, r * 1.08, r * 0.86, 0, 0, Math.PI * 2);
    solid(c, pool, '#e8c48a');
    c.save();
    c.clip(pool);
    puff(c, x, y, r * 0.75, '#5e4222', 0.28);
    c.lineWidth = 2.2;
    for (let i = 1; i < 5; i++) {
      c.strokeStyle = i % 2 ? 'rgba(50,30,12,0.4)' : 'rgba(255,232,180,0.3)';
      c.beginPath();
      const a = this.clock * 0.35 + i * 1.7;
      c.ellipse(x, y, r * i * 0.22, r * i * 0.17, 0, a, a + 4.6);
      c.stroke();
    }
    c.restore();
  }

  private shadow(x: number, y: number, rx: number) {
    const c = this.ctx;
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.beginPath();
    c.ellipse(x, y, rx, rx * 0.4, 0, 0, Math.PI * 2);
    c.fill();
  }

  private drawPalm(x: number, y: number, r: number) {
    this.shadow(x + 6, y + 6, r * 1.6);
    this.emoji('🌴', x, y - r * 1.2, r * 4.2);
  }

  private drawExplorer(b: Body, id: number, stun: boolean, dig: boolean, carry: number) {
    const c = this.ctx;
    const info = this.names.get(id);
    const color = info?.color ?? '#ccc';
    const moving = id === this.o.myId ? Math.sin(this.walk) : Math.sin(this.clock * 10 + id) * (Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) > 1 ? 1 : 0);
    const bob = Math.abs(moving) * 3;
    const x = b.x,
      y = b.y - bob;
    this.shadow(b.x, b.y + PLAYER_R, PLAYER_R);
    // body
    c.fillStyle = color;
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, PLAYER_R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // face
    c.fillStyle = '#ffe0bd';
    c.beginPath();
    c.arc(x + b.face * 4, y - 2, 8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#222';
    if (stun) {
      this.label('x x', x + b.face * 4, y - 3, 8, '#222');
    } else {
      c.fillRect(x + b.face * 4 - 4, y - 5, 2.4, 3);
      c.fillRect(x + b.face * 4 + 2, y - 5, 2.4, 3);
    }
    // explorer hat
    c.fillStyle = '#c9a46a';
    c.beginPath();
    c.ellipse(x, y - 10, 15, 4, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(x, y - 13, 9, 6, 0, Math.PI, 0);
    c.fill();
    c.fillStyle = color;
    c.fillRect(x - 9, y - 13, 18, 2.5);
    // shovel
    if (dig) {
      const a = Math.sin(this.clock * 22) * 0.6;
      c.save();
      c.translate(x + b.face * 14, y + 2);
      c.rotate(b.face * (0.6 + a));
      c.fillStyle = '#7a4f26';
      c.fillRect(-1.5, -14, 3, 18);
      c.fillStyle = '#bfc5cc';
      c.fillRect(-5, 4, 10, 8);
      c.restore();
    }
    if (stun) {
      for (let i = 0; i < 3; i++) {
        const a = this.clock * 5 + (i * Math.PI * 2) / 3;
        this.emoji('⭐', x + Math.cos(a) * 14, y - 24 + Math.sin(a) * 4, 9);
      }
    }
    const nm = info?.name ?? '';
    if (id !== this.o.myId || this.others.size > 0) this.label(nm, b.x, y - 32, 12, '#fff');
    if (carry > 0) this.label(`💰${carry}`, b.x, b.y + 30, 12, '#ffd23f');
  }

  private drawPirate(r: Pirate) {
    const c = this.ctx;
    const bob = Math.abs(Math.sin(this.clock * (r.chase ? 14 : 7) + r.tx)) * 3;
    const x = r.x,
      y = r.y - bob,
      f = r.face;
    this.shadow(r.x, r.y + PIRATE_R, PIRATE_R);
    // striped shirt
    c.fillStyle = r.captain ? '#ffd23f' : '#f3f3f3';
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y + 2, PIRATE_R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.save();
    c.clip();
    c.fillStyle = r.captain ? '#6a1a20' : '#c62828';
    for (let k = -2; k <= 2; k++) c.fillRect(x - PIRATE_R, y + 2 + k * 7, PIRATE_R * 2, 3.5);
    c.restore();
    if (r.captain) this.label('CAPTAIN', x, y - (r.chase ? 48 : 30), 12, '#ffd23f');
    // head
    c.fillStyle = '#e0a878';
    c.beginPath();
    c.arc(x + f * 3, y - 8, 9, 0, Math.PI * 2);
    c.fill();
    // beard
    c.fillStyle = '#3b2412';
    c.beginPath();
    c.arc(x + f * 3, y - 4, 7, 0, Math.PI);
    c.fill();
    // bandana
    c.fillStyle = '#1b1b1b';
    c.beginPath();
    c.arc(x + f * 3, y - 10, 9.5, Math.PI, 0);
    c.fill();
    c.fillRect(x - f * 8 - 3, y - 13, 6, 3);
    if (r.captain) {
      // a captain's big hat
      c.fillStyle = '#5a1418';
      c.beginPath();
      c.moveTo(x - 17, y - 13);
      c.quadraticCurveTo(x + f * 3, y - 34, x + 21, y - 13);
      c.quadraticCurveTo(x + f * 3, y - 18, x - 17, y - 13);
      c.fill();
      c.strokeStyle = '#ffd23f';
      c.lineWidth = 2;
      c.stroke();
    }
    // eye and patch
    c.fillStyle = '#111';
    c.fillRect(x + f * 6 - 1, y - 10, 3, 3);
    c.beginPath();
    c.arc(x + f * 0, y - 9, 3, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#111';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x - f * 6, y - 15);
    c.lineTo(x + f * 6, y - 5);
    c.stroke();
    // sword
    c.save();
    c.translate(x + f * 15, y);
    c.rotate(f * (r.chase ? -0.6 + Math.sin(this.clock * 16) * 0.5 : -0.2));
    c.fillStyle = '#d7dde3';
    c.fillRect(-1.5, -20, 3, 18);
    c.fillStyle = '#c28f00';
    c.fillRect(-5, -3, 10, 3);
    c.restore();
    if (r.chase) this.label('!', x, y - 30, 20, '#ff5a5f');
  }

  private drawMap() {
    const cv = this.o.map,
      c = this.mctx;
    const size = cv.clientWidth || 110,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(size * dpr)) {
      cv.width = Math.round(size * dpr);
      cv.height = Math.round(size * dpr);
    }
    const k = size / 1900;
    c.setTransform(dpr * k, 0, 0, dpr * k, dpr * (size / 2 - CX * k), dpr * (size / 2 - CY * k));
    c.fillStyle = '#ecd9a8';
    c.fillRect(CX - 1000, CY - 1000, 2000, 2000);
    c.fillStyle = '#c8b27a';
    c.fill(this.sand);
    c.strokeStyle = '#7a5a2a';
    c.lineWidth = 14;
    c.stroke(this.sand);
    c.fillStyle = 'rgba(80,140,60,0.35)';
    c.fill(this.grass);
    // the dock
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.arc(this.island.dock.x, this.island.dock.y, SAFE_R, 0, Math.PI * 2);
    c.fill();
    // treasure circles as red X's
    c.strokeStyle = '#c62828';
    c.lineWidth = 26;
    for (const h of this.hints) {
      c.beginPath();
      c.moveTo(h.x - 45, h.y - 45);
      c.lineTo(h.x + 45, h.y + 45);
      c.moveTo(h.x + 45, h.y - 45);
      c.lineTo(h.x - 45, h.y + 45);
      c.stroke();
    }
    c.fillStyle = '#222';
    for (const r of this.pirates) {
      c.beginPath();
      c.arc(r.x, r.y, 26, 0, Math.PI * 2);
      c.fill();
    }
    for (const [id, p] of this.others) {
      c.fillStyle = this.names.get(id)?.color ?? '#888';
      c.beginPath();
      c.arc(p.x, p.y, 34, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = this.names.get(this.o.myId)?.color ?? '#fff';
    c.strokeStyle = '#fff';
    c.lineWidth = 14;
    c.beginPath();
    c.arc(this.me.x, this.me.y, 48, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
}
