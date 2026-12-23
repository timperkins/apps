import { icon } from './icons';
import { blend, boulder, coin, fillOf, finish, fire, glow, outline, person, puff, shadow, solid, star, tree, tube } from './real';
import { weather } from './levels';
import { CX, CY, ISLE, Island, PIRATE_R, PLAYER_R, ROUND, SAFE_R, rng } from './world';
import { BOOTS_TIME, HINT_R, type Gift, type Ev, type Snap } from './sim';
import { sfx } from './audio';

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
    c.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - camX * s), dpr * (h / 2 - camY * s));
    // open sea: slow swells, glints and streaks of foam
    const t = this.clock;
    c.fillStyle = '#12506f';
    c.fillRect(camX - vw, camY - vh, vw * 2, vh * 2);
    const gx0 = Math.floor((camX - vw) / 120) * 120,
      gy0 = Math.floor((camY - vh) / 60) * 60;
    for (let y = gy0; y < camY + vh; y += 60)
      for (let x = gx0; x < camX + vw; x += 120) {
        if (Math.hypot(x - CX, y - CY) < 560) continue;
        const r = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5) % 1;
        const o = Math.sin(t * 0.9 + x * 0.01 + y * 0.02) * 12;
        const px = x + o + r * 80,
          py = y + r * 40;
        c.globalAlpha = 0.5;
        c.drawImage(this.swell('#0a3550'), px - 80, py - 9, 160, 30);
        c.globalAlpha = 0.55;
        c.drawImage(this.swell('#4b98ae'), px - 70, py - 15, 140, 20);
        c.globalAlpha = Math.max(0, Math.sin(t * 1.7 + r * 40)) * 0.5;
        c.strokeStyle = '#e8f6f4';
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(px - 16 - r * 10, py - 4);
        c.quadraticCurveTo(px, py - 8, px + 16, py - 5);
        c.stroke();
      }
    c.globalAlpha = 1;

    // the island
    // the water pales over the shallows and breaks on the beach
    c.lineJoin = 'round';
    for (const [wide, col] of [[150, 'rgba(38,130,150,0.35)'], [90, 'rgba(70,170,178,0.4)'], [44, 'rgba(130,208,200,0.45)']] as const) {
      c.strokeStyle = col;
      c.lineWidth = wide;
      c.stroke(this.shore);
    }
    c.fillStyle = 'rgba(150,216,204,0.75)';
    c.fill(this.shore);
    const surge = Math.sin(t * 1.1);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 10 + surge * 5;
    c.setLineDash([46, 9, 80, 15, 22, 7]);
    c.stroke(this.sand);
    c.setLineDash([]);
    c.strokeStyle = 'rgba(255,255,255,0.28)';
    c.lineWidth = 34 + surge * 12;
    c.stroke(this.sand);
    c.fillStyle = fillOf(c, 'sand', 0, 0, 260, ISLE.sand ?? '#e6cb92');
    c.fill(this.sand);
    c.save();
    c.clip(this.sand);
    c.strokeStyle = 'rgba(96,66,32,0.3)';
    c.lineWidth = 26 - surge * 9;
    c.stroke(this.sand);
    c.strokeStyle = 'rgba(96,66,32,0.16)';
    c.lineWidth = 60;
    c.stroke(this.sand);
    c.restore();
    c.strokeStyle = 'rgba(70,64,30,0.25)';
    c.lineWidth = 26;
    c.stroke(this.grass);
    c.strokeStyle = 'rgba(70,72,30,0.35)';
    c.lineWidth = 10;
    c.stroke(this.grass);
    c.fillStyle = fillOf(c, ISLE.ground ?? 'grass', 0, 0, 190, ISLE.grass ?? '#d2e288');
    c.fill(this.grass);
    for (const [x, y, r] of this.tufts) {
      if (!inView(x, y, 60)) continue;
      if (r < 0.4) puff(c, x, y, 70 + r * 120, r < 0.2 ? '#1c2408' : '#f4e8a8', 0.16);
      if (!ISLE.ground || r > 0.8) this.tuft(x, y, r);
    }

    for (const q of this.island.things) if (q.kind === 'quick' && inView(q.x, q.y)) this.drawQuicksand(q.x, q.y, q.r);

    // the dock and your ship
    const isl = this.island,
      d = isl.dock,
      sh = isl.ship;
    const end = sh.y - 20;
    c.fillStyle = 'rgba(4,30,44,0.4)';
    c.fillRect(d.x - 12, d.y + 8, 40, end - d.y);
    for (let y = d.y; y < end; y += 11) {
      const r = Math.abs(Math.sin(y * 3.7)) * 4;
      const plank = new Path2D();
      plank.rect(d.x - 19 - r * 0.5, y, 38 + r, 10);
      solid(c, plank, fillOf(c, 'wood', r * 30, y * 7, 60, r > 2 ? '#a5784a' : '#8d6238'), 2);
      c.fillStyle = 'rgba(30,20,12,0.8)';
      c.fillRect(d.x - 14, y + 4, 1.6, 1.6);
      c.fillRect(d.x + 12.5, y + 4, 1.6, 1.6);
    }
    for (let y = d.y + 30; y < end; y += 44)
      for (const q of [-1, 1]) {
        solid(c, tube([[d.x + q * 20, y + 8], [d.x + q * 20, y - 8]], [7, 6]), fillOf(c, 'bark', y, 0, 30, '#8a6844'), 2.4);
        c.fillStyle = '#c9a878';
        c.beginPath();
        c.ellipse(d.x + q * 20, y - 8, 3, 1.7, 0, 0, Math.PI * 2);
        c.fill();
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
    this.drawShip(sh.x, sh.y + 40);
    this.label('BANK YOUR GOLD', d.x, d.y - SAFE_R - 10, 15, '#fff');

    // pirate camp
    glow(c, CX + 10, CY + 20, 120, '#ff9a40', 0.35 + Math.sin(t * 9) * 0.05);
    shadow(c, CX - 26, CY + 4, 40, 12, 0.5);
    icon(c, '⛺', CX - 30, CY - 20, 66);
    this.drawFlag(CX + 35, CY - 6);
    shadow(c, CX + 10, CY + 34, 20, 6, 0.5);
    for (let i = 0; i < 9; i++) boulder(c, CX + 10 + Math.cos(i * 0.7) * 17, CY + 32 + Math.sin(i * 0.7) * 6, 5, 4, i);
    for (const q of [-1, 1]) solid(c, tube([[CX + 10 - q * 11, CY + 34], [CX + 10 + q * 10, CY + 27]], [4, 4]), fillOf(c, 'bark', 0, 0, 20, '#6a4a30'), 1.6);
    fire(c, CX + 10, CY + 22, 10 + Math.sin(t * 9), t);

    // holes you've dug
    for (const hl of this.holes) {
      if (!inView(hl.x, hl.y)) continue;
      solid(c, outline([[hl.x - 17, hl.y + 5], [hl.x - 9, hl.y - 4], [hl.x + 6, hl.y - 5], [hl.x + 17, hl.y + 3], [hl.x + 10, hl.y + 12], [hl.x - 9, hl.y + 13]]), fillOf(c, 'dirt', hl.x, hl.y, 60, '#a87848'), 3);
      const pit = c.createLinearGradient(0, hl.y - 1, 0, hl.y + 10);
      pit.addColorStop(0, '#120904');
      pit.addColorStop(1, '#5a3a1c');
      c.fillStyle = pit;
      c.beginPath();
      c.ellipse(hl.x, hl.y + 4, 10, 5.4, 0, 0, Math.PI * 2);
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
      icon(c, '🗺️', hn.x, hn.y - HINT_R * grow - 4, 30);
    }

    // coins
    for (const [, cn] of this.coins) {
      if (!inView(cn.x, cn.y)) continue;
      const b = Math.sin(this.clock * 5 + cn.x) * 2;
      shadow(c, cn.x + 1, cn.y + 7, 8, 3, 0.5);
      coin(c, cn.x, cn.y - b, 7.4, t * 2.4 + cn.x);
    }

    // things that washed ashore
    for (const g of this.gifts) {
      if (!inView(g.x, g.y)) continue;
      const b = Math.sin(this.clock * 3 + g.x) * 3;
      glow(c, g.x, g.y - 8, 34, '#bfe8ff', 0.7);
      shadow(c, g.x, g.y + 9, 13, 4, 0.5);
      icon(c, GIFT_ICON[g.k], g.x, g.y - 8 + b, 30);
    }
    if (this.shield) icon(c, '🛡️', this.me.x + 24, this.me.y - 34, 20);
    if (this.boots) icon(c, '👟', this.me.x - 24, this.me.y - 34, 18);

    // rocks and bushes under everyone
    for (const t of isl.things) {
      if (t.kind === 'palm' || t.kind === 'quick' || !inView(t.x, t.y)) continue;
      shadow(c, t.x + 4, t.y + t.r * 0.7, t.r * 1.25, t.r * 0.45, 0.5);
      if (t.kind === 'rock') boulder(c, t.x, t.y, t.r * 1.12, t.r * 0.95, Math.round(t.x) % 9);
      else this.drawBush(t.x, t.y, t.r);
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
      puff(c, b.x, b.y - b.z, 4.6, b.color, Math.min(1, b.life * 2));
    }
    c.globalAlpha = 1;
    for (const f of this.floats) {
      c.globalAlpha = Math.min(1, f.life);
      this.label(f.text, f.x, f.y, f.size, f.color);
    }
    c.globalAlpha = 1;

    // screen space: arrows to map circles off screen, and the thumbstick
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    finish(c, w, h, 'rgba(255,232,170,0.18)', 0.36);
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

  private swells = new Map<string, HTMLCanvasElement>();
  /** A soft wide smear of one colour, for the backs and faces of waves. */
  private swell(color: string) {
    let cv = this.swells.get(color);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d')!;
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, color);
      r.addColorStop(1, color + '00');
      g.fillStyle = r;
      g.fillRect(0, 0, 64, 64);
      this.swells.set(color, cv);
    }
    return cv;
  }

  private stamps = new Map<string, HTMLCanvasElement>();
  /** Paints a plant once and stamps it after that. */
  private stamp(key: string, size: number, draw: (g: CanvasRenderingContext2D) => void) {
    let cv = this.stamps.get(key);
    if (!cv) {
      cv = document.createElement('canvas');
      cv.width = cv.height = size * 4;
      const g = cv.getContext('2d')!;
      g.setTransform(4, 0, 0, 4, size * 2, size * 3);
      draw(g);
      this.stamps.set(key, cv);
    }
    return cv;
  }

  private tuft(x: number, y: number, r: number) {
    const k = Math.floor(r * 4);
    const cv = this.stamp(`tuft${k}`, 40, g => {
      const rand = rng(k + 3);
      for (let i = 0; i < 40; i++) {
        const a = rand() * 2 - 1,
          h = 8 + rand() * 11;
        g.strokeStyle = `hsl(${68 + rand() * 26},${34 + rand() * 18}%,${24 + rand() * 26}%)`;
        g.lineWidth = 0.7 + rand() * 0.7;
        g.beginPath();
        g.moveTo(a * 6, 0);
        g.quadraticCurveTo(a * 7, -h * 0.6, a * 13, -h);
        g.stroke();
      }
      if (k === 2)
        for (let i = 0; i < 5; i++) {
          const fx = rand() * 18 - 9,
            fy = -8 - rand() * 9;
          for (let q = 0; q < 6; q++) puff(g, fx + Math.cos(q) * 1.8, fy + Math.sin(q) * 1.4, 1.5, '#f4eee0', 1);
          puff(g, fx, fy, 1.3, '#d9a020', 1);
        }
    });
    this.ctx.drawImage(cv, x - 20, y - 30, 40, 40);
  }

  private drawBush(x: number, y: number, r: number) {
    const k = Math.round(x) % 3;
    const cv = this.stamp(`bush${k}`, 60, g => {
      const rand = rng(k + 11);
      for (let i = 0; i < 90; i++) {
        const a = rand() * Math.PI * 2;
        const len = 13 + rand() * 13;
        const lit = 14 + (i / 90) * 28 - Math.sin(a) * 5;
        g.save();
        g.rotate(a);
        g.scale(1, 0.75);
        g.fillStyle = `hsl(${88 + rand() * 24},${40 + rand() * 14}%,${lit}%)`;
        g.beginPath();
        g.moveTo(3, 0);
        g.quadraticCurveTo(len * 0.55, -4.4, len * (1 - i / 160), 0);
        g.quadraticCurveTo(len * 0.55, 4.4, 3, 0);
        g.fill();
        g.strokeStyle = 'rgba(230,240,170,0.35)';
        g.lineWidth = 0.4;
        g.beginPath();
        g.moveTo(3, 0);
        g.lineTo(len * 0.8, 0);
        g.stroke();
        g.restore();
      }
    });
    const s = (r / 22) * 60;
    this.ctx.drawImage(cv, x - s / 2, y - s * 0.75, s, s);
  }

  /** A two-masted ship at anchor, bow to the left. */
  private drawShip(x: number, y: number) {
    const c = this.ctx;
    const t = this.clock;
    c.save();
    c.translate(x, y + Math.sin(t * 1.2) * 1.6);
    c.rotate(Math.sin(t * 0.9) * 0.015);
    c.scale(1.35, 1.35);
    c.fillStyle = 'rgba(3,26,40,0.45)';
    c.beginPath();
    c.ellipse(4, 6, 62, 11, 0, 0, Math.PI * 2);
    c.fill();
    const wood = (col: string, size = 34) => fillOf(c, 'wood', 0, 0, size, col);
    const mast = (mx: number, top: number) => solid(c, tube([[mx, -16], [mx, top]], [4.4, 2.6]), wood('#7a5230', 20), 1.6);
    const sail = (mx: number, top: number, bot: number, half: number) => {
      const belly = 6 + Math.sin(t * 1.3 + mx) * 1.2;
      const p = new Path2D();
      p.moveTo(mx - half * 0.86, top);
      p.quadraticCurveTo(mx, top - 2, mx + half * 0.86, top);
      p.quadraticCurveTo(mx + half * 1.12 + belly * 0.3, (top + bot) / 2, mx + half, bot);
      p.quadraticCurveTo(mx + belly * 0.4, bot - belly, mx - half, bot);
      p.quadraticCurveTo(mx - half * 0.76 + belly * 0.3, (top + bot) / 2, mx - half * 0.86, top);
      solid(c, p, fillOf(c, 'cloth', mx, top, 26, '#ecdfc2'), 6, 0.1);
      c.strokeStyle = 'rgba(90,66,40,0.35)';
      c.lineWidth = 0.6;
      c.beginPath();
      for (const k of [-0.4, 0, 0.4]) {
        c.moveTo(mx + half * k * 0.86, top);
        c.quadraticCurveTo(mx + half * k + belly * 0.4, (top + bot) / 2, mx + half * k, bot - belly * 0.7);
      }
      c.stroke();
      solid(c, tube([[mx - half, top], [mx + half, top]], [2, 2]), wood('#6a4426', 20), 1);
    };
    mast(-20, -92);
    mast(18, -100);
    c.strokeStyle = 'rgba(40,26,14,0.7)';
    c.lineWidth = 0.6;
    c.beginPath();
    for (const [a, b, q, e] of [[-20, -90, -58, -18], [-20, -90, 4, -14], [18, -98, -6, -14], [18, -98, 46, -20], [-20, -90, 18, -98]]) {
      c.moveTo(a, b);
      c.lineTo(q, e);
    }
    c.stroke();
    sail(-20, -86, -60, 15);
    sail(-20, -56, -26, 20);
    sail(18, -94, -66, 16);
    sail(18, -62, -28, 22);
    solid(c, tube([[-44, -18], [-68, -30]], [3.4, 1.6]), wood('#7a5230', 20), 1.2);
    const hull = outline([[-56, -20], [-40, -15], [0, -13], [34, -16], [52, -28], [52, -8], [42, 6], [-30, 7], [-46, -4]]);
    solid(c, hull, wood('#8a5a32'), 8);
    c.save();
    c.clip(hull);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = 'rgba(24,12,4,0.45)';
      c.fillRect(-60, -16 + i * 4, 120, 0.7);
    }
    c.fillStyle = '#b8903a';
    c.fillRect(-60, -9.4, 120, 1.3);
    c.fillStyle = 'rgba(10,40,50,0.5)';
    c.fillRect(-60, 2, 120, 8);
    c.restore();
    for (let i = 0; i < 5; i++) {
      c.fillStyle = '#1a0f08';
      c.fillRect(-30 + i * 15, -6, 5, 4.4);
      c.fillStyle = 'rgba(255,220,160,0.35)';
      c.fillRect(-30 + i * 15, -6.6, 5, 0.7);
    }
    const wave = (k: number) => Math.sin(t * 4 - k * 4) * 1.6 * k;
    solid(c, outline([[18, -112], [26, -111 + wave(0.5)], [36, -108 + wave(1)], [26, -105 + wave(0.5)], [18, -103]]), fillOf(c, 'cloth', 0, 0, 14, '#b8382c'), 1.6);
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 1.6;
    c.beginPath();
    for (let q = -46; q <= 46; q += 2) c.lineTo(q, 6 + Math.sin(q * 0.4 + t * 3) * 1.1);
    c.stroke();
    c.restore();
  }

  /** A black flag with a skull on it. */
  private drawFlag(x: number, y: number) {
    const c = this.ctx;
    const wave = (k: number) => Math.sin(this.clock * 4 - k * 5) * 3 * k;
    shadow(c, x + 2, y, 9, 3, 0.5);
    solid(c, tube([[x, y], [x, y - 66]], [4, 3]), fillOf(c, 'wood', 0, 0, 20, '#7a5230'), 1.5);
    const p = new Path2D();
    for (let k = 0; k <= 1; k += 0.1) p.lineTo(x + 1 + k * 40, y - 64 + wave(k));
    for (let k = 1; k >= 0; k -= 0.1) p.lineTo(x + 1 + k * 38, y - 38 + wave(k));
    p.closePath();
    solid(c, p, fillOf(c, 'cloth', 0, 0, 20, '#26242a'), 3);
    const sx = x + 20,
      sy = y - 53 + wave(0.5);
    for (const q of [-1, 1]) solid(c, tube([[sx - q * 9, sy + 1], [sx + q * 9, sy + 9]], [2.2, 2.2]), '#e8e0cc', 0.8);
    solid(c, outline([[sx - 6, sy - 1], [sx - 4, sy - 6.4], [sx + 4, sy - 6.4], [sx + 6, sy - 1], [sx + 3, sy + 5], [sx - 3, sy + 5]]), '#efe8d6', 1.6);
    c.fillStyle = '#1a1614';
    for (const q of [-2.4, 2.4]) {
      c.beginPath();
      c.arc(sx + q, sy - 1, 1.6, 0, Math.PI * 2);
      c.fill();
    }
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
    solid(c, pool, fillOf(c, 'mud', x, y, 120, '#e8c48a'), 6, 0.1);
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

  private drawPalm(x: number, y: number, r: number) {
    const c = this.ctx;
    shadow(c, x + r * 1.8, y + r * 0.5, r * 3.4, r * 1.2, 0.24);
    shadow(c, x + 2, y + r * 0.5, r * 0.9, r * 0.35, 0.5);
    tree(c, x, y + r * 0.7, r * 7.6, Math.round(x) % 4, 'palm');
  }

  private drawExplorer(b: Body, id: number, stun: boolean, dig: boolean, carry: number) {
    const c = this.ctx;
    const info = this.names.get(id);
    const color = info?.color ?? '#cccccc';
    const mine = id === this.o.myId;
    const go = mine ? this.walk !== this.lastWalk : Math.abs(b.tx - b.x) + Math.abs(b.ty - b.y) > 1;
    if (mine) this.lastWalk = this.walk;
    const foot = b.y + PLAYER_R;
    shadow(c, b.x + 2, foot, PLAYER_R * 1.1, 5, 0.55);
    if (mine) {
      c.strokeStyle = 'rgba(255,255,255,0.6)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(b.x, foot, 17, 6.5, 0, 0, Math.PI * 2);
      c.stroke();
    }
    const face = b.face < 0 ? -1 : 1;
    const chop = Math.sin(this.clock * 22);
    const hand = person(
      c,
      b.x,
      foot,
      52,
      { shirt: blend(color, '#6a5a40', 0.2), pants: '#8a7450', shoes: '#4a2f1a', hat: 'safari', hatColor: '#cdb27c', skin: SKIN[Math.abs(id) % SKIN.length], head: 1.4 },
      { face, walk: mine ? this.walk : this.clock * 10 + id, stride: go && !dig && !stun ? 0.9 : 0, pose: 'walk', crouch: dig ? 0.35 + chop * 0.15 : stun ? 0.3 : 0, lean: stun ? Math.sin(this.clock * 6) * 0.12 : 0 },
    );
    if (dig) {
      c.save();
      c.translate(b.x + face * hand[0] * 0.52, foot + hand[1] * 0.52);
      c.rotate(face * (-0.5 + chop * 0.35));
      solid(c, tube([[0, -16], [0, 14]], [2.6, 2.6]), fillOf(c, 'wood', 0, 0, 16, '#8a5c34'), 1.1);
      solid(c, outline([[-5, 12], [5, 12], [5, 20], [0, 26], [-5, 20]]), fillOf(c, 'metal', 0, 0, 20, '#b4bcc2'), 1.8, 0.5);
      c.restore();
      for (let i = 0; i < 4; i++) puff(c, b.x + face * (16 + i * 4), foot - Math.abs(Math.sin(this.clock * 11 + i)) * 14, 3, '#8a5c34', 0.8);
    }
    if (stun)
      for (let i = 0; i < 3; i++) {
        const a = this.clock * 5 + (i * Math.PI * 2) / 3;
        star(c, b.x + Math.cos(a) * 14, foot - 56 + Math.sin(a) * 4, 5, a);
      }
    const nm = info?.name ?? '';
    if (!mine || this.others.size > 0) this.label(nm, b.x, foot - 64, 12, '#fff');
    if (carry > 0) {
      icon(c, '💰', b.x - 12, foot + 14, 17);
      this.label(String(carry), b.x + 8, foot + 15, 13, '#ffd23f');
    }
  }
  private lastWalk = 0;

  private drawPirate(r: Pirate) {
    const c = this.ctx;
    const foot = r.y + PIRATE_R;
    const face = r.face < 0 ? -1 : 1;
    const k = Math.abs(Math.round(r.tx)) % 3;
    shadow(c, r.x + 2, foot, PIRATE_R * 1.1, 5, 0.55);
    if (r.chase) glow(c, r.x, foot - 26, 46, '#ff3a20', 0.35);
    const hand = person(
      c,
      r.x,
      foot,
      r.captain ? 68 : 56,
      { shirt: r.captain ? '#6a1a20' : ['#8c2f2a', '#3a4658', '#6b5a34'][k], pants: '#2b2830', shoes: '#1a1410', hat: r.captain ? 'cowboy' : 'beanie', hatColor: r.captain ? '#5a1418' : '#26222a', skin: '#c08a60', mask: '#33211a', head: 1.4 },
      { face, walk: this.clock * (r.chase ? 14 : 7) + k * 2, stride: r.chase ? 1 : 0.55, pose: r.chase ? 'aim' : 'walk' },
    );
    c.save();
    c.translate(r.x + face * hand[0] * 0.56, foot + hand[1] * 0.56);
    c.scale(face, 1);
    c.rotate(r.chase ? 0.9 + Math.sin(this.clock * 16) * 0.6 : 0.5);
    solid(c, outline([[-1.4, 0], [-1.8, -14], [1, -25], [6, -31], [4, -18], [1.8, 0]]), fillOf(c, 'metal', 0, 0, 24, '#cdd5da'), 1.6, 0.8);
    solid(c, tube([[-4.4, 0], [4.4, 0]], [2.6, 2.6]), '#c69a34', 1, 0.7);
    solid(c, tube([[0, 1], [0, 6]], [2.8, 2.8]), '#4a2f1a', 1);
    c.restore();
    if (r.captain) this.label('CAPTAIN', r.x, foot - 86, 12, '#ffd23f');
    if (r.chase) this.label('!', r.x, foot - 72, 20, '#ff5a5f');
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
    c.fillStyle = fillOf(c, 'sand', 0, 0, 700, '#ecd9a8');
    c.fillRect(CX - 1000, CY - 1000, 2000, 2000);
    c.fillStyle = 'rgba(150,110,56,0.4)';
    c.fill(this.sand);
    c.strokeStyle = '#6a4a20';
    c.lineWidth = 14;
    c.stroke(this.sand);
    c.fillStyle = 'rgba(80,110,50,0.4)';
    c.fill(this.grass);
    for (const [q, e] of [[-1000, -1000], [1000, -1000], [-1000, 1000], [1000, 1000]]) puff(c, CX + q, CY + e, 700, '#5a3a14', 0.3);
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

const SKIN = ['#e0ac84', '#c98d62', '#8d5a3a', '#f0c4a0', '#6b432b'];
