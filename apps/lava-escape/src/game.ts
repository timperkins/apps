import { weather } from './levels';
import { W, SUMMIT, TOWER, buildLevel, lavaAt, rng, type Level, type Plat } from './level';
import { sfx } from './audio';
import { fillOf, glow, outline, puff, solid } from './flat';

// One race: your climber, everyone else's climbers (as their devices report them), the tower and the lava.

const R = 13; // climber radius
const SPEED = 250;
const JUMP = 730;
const AIR_JUMP = 680;
const BOUNCE = 1180;
const G = 1900;
const MAX_FALL = 1150;
const COUNTDOWN = 3;
const STEP = 1 / 120;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 climbing, 1 fell in the lava, 2 escaped, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  escaped: boolean;
  /** Seconds from GO to the balloon. */
  time: number;
  /** Highest point reached, in world units. */
  best: number;
}

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
  status: Status;
  best: number;
  seen: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  grav: number;
}

/** A rock falling down the shaft, or a glob of lava thrown up from below. */
interface Hazard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  bomb: boolean;
  hit: boolean;
}

// ---- input ----

const keys = new Set<string>();
const touch = { left: false, right: false, jump: false };
let jumpEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code) && !keys.has(e.code)) jumpEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen buttons (hold to run, tap to jump). */
export function bindTouch(left: HTMLElement, right: HTMLElement, jump: HTMLElement) {
  const hold = (el: HTMLElement, k: 'left' | 'right' | 'jump') => {
    const on = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      if (k === 'jump' && !touch.jump) jumpEdge = true;
      touch[k] = true;
      el.classList.add('down');
    };
    const off = () => {
      touch[k] = false;
      el.classList.remove('down');
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  hold(left, 'left');
  hold(right, 'right');
  hold(jump, 'jump');
}

const dirHeld = () =>
  (keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0) -
  (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0);
const jumpHeld = () => keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space') || touch.jump;

// ---- the race ----

export interface RaceOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Racer;
  solo?: boolean;
  others: Racer[];
  /** When you escape or fall. */
  onOutcome: (o: Outcome) => void;
}

export class Race {
  readonly level: Level;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  // your climber
  x = W / 2;
  y = 0;
  vx = 0;
  vy = 0;
  face = 1;
  status: Status = 0;
  best = 0;
  airJumps = 0;
  private ground: Plat | null = null;
  private coyote = 0;
  private buffer = 0;
  private squash = 0;
  private finishTime = 0;
  // the rest
  readonly others = new Map<number, Other>();
  private parts: Particle[] = [];
  private camY = -120;
  private shake = 0;
  private hazards: Hazard[] = [];
  private nextRock = 5;
  private nextBomb = 6;
  private stun = 0;
  private wind = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private bg: { x: number; y: number; w: number; h: number; p: number }[] = [];
  private stars: { x: number; y: number; s: number }[] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.level = buildLevel(o.seed);
    // start spread out along the floor so nobody hides behind anyone
    const all = [o.me, ...o.others].sort((a, b) => a.id - b.id);
    const slot = all.findIndex(r => r.id === o.me.id);
    this.x = (W / (all.length + 1)) * (slot + 1);
    for (const r of o.others) {
      const s = all.findIndex(a => a.id === r.id);
      const x = (W / (all.length + 1)) * (s + 1);
      this.others.set(r.id, { ...r, x, y: 0, tx: x, ty: 0, face: 1, status: 0, best: 0, seen: false });
    }
    const br = rng(o.seed ^ 0x5bd1e995);
    for (let i = 0; i < 60; i++)
      this.bg.push({ x: br() * W * 1.4 - W * 0.2, y: br() * SUMMIT * 0.7, w: 20 + br() * 60, h: 60 + br() * 220, p: 0.3 + br() * 0.35 });
    for (let i = 0; i < 120; i++) this.stars.push({ x: br(), y: br(), s: br() });
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.acc += dt;
      while (this.acc >= STEP) {
        this.step(STEP);
        this.acc -= STEP;
      }
      this.frame(dt);
      this.draw();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  /** What your device sends: [x, y, face, status, best]. */
  snapshot(): [number, number, number, Status, number] {
    return [Math.round(this.x), Math.round(this.y), this.face, this.status, Math.round(this.best)];
  }

  setOther(id: number, x: number, y: number, face: number, status: Status, best: number) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen || Math.abs(p.ty - y) > 400) {
      p.x = x;
      p.y = y;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    p.face = face;
    if (p.status === 0 && status === 1) this.burst(x, y, p.color, 30);
    if (p.status === 0 && status === 2) this.show(`${p.name} escaped! 🎈`);
    p.status = status;
    p.best = best;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  show(text: string) {
    this.banner = text;
    this.bannerT = 2.2;
  }

  get lava() {
    return lavaAt(this.t);
  }

  /** Place among everyone still in the race, by height (escaped first). */
  place(): number {
    const score = (s: Status, y: number, t: number) => (s === 2 ? 1e6 - t : s === 0 ? y : -1);
    const mine = score(this.status, this.status === 2 ? 0 : this.y, this.finishTime);
    let p = 1;
    for (const o of this.others.values()) {
      if (o.status === 3) continue;
      if (score(o.status, o.ty, 0) > mine && !(o.status === 2 && this.status === 2)) p++;
    }
    return p;
  }

  // ---- simulation ----

  private step(dt: number) {
    const prevT = this.t;
    this.t += dt;
    // countdown beeps
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.lastBeep) {
        this.lastBeep = n;
        sfx.beep(false);
      }
    } else if (prevT < 0) sfx.beep(true);

    for (const p of this.level.plats) {
      if (p.kind === 'move') {
        const nx = p.bx + p.amp * Math.sin(Math.max(0, this.t) * p.spd + p.ph);
        p.dx = nx - p.x;
        p.x = nx;
      }
      if (p.kind === 'crumble' && p.touched >= 0 && !p.gone && this.t - p.touched > 0.55) {
        p.gone = true;
        sfx.crumble();
        for (let i = 0; i < 10; i++)
          this.parts.push({ x: p.x + (Math.random() - 0.5) * p.w, y: p.y - 6, vx: (Math.random() - 0.5) * 60, vy: Math.random() * 60, life: 1, max: 1, color: '#8a6a4a', size: 4 + Math.random() * 4, grav: 900 });
        if (this.ground === p) this.ground = null;
      }
    }

    const lava = this.lava;
    // the floor melts once the lava is over it
    const floor = this.level.plats[0];
    if (!floor.gone && lava > 2) {
      floor.gone = true;
      if (this.ground === floor) this.ground = null;
    }

    if (this.status !== 0) return;
    if (this.t < 0) return; // frozen in the countdown

    this.throwThings(dt);
    this.stun = Math.max(0, this.stun - dt);
    this.wind = TOWER.wind ? Math.sin(this.t * 0.55) * TOWER.wind : 0;

    // run
    const dir = this.stun ? 0 : dirHeld();
    if (dir) this.face = dir;
    const target = dir * SPEED + (this.ground ? this.wind * 0.12 : this.wind);
    this.vx += (target - this.vx) * Math.min(1, dt * (!this.ground ? 10 : this.ground.kind === 'ice' ? 2.6 : 22));

    // jump (with a little grace before landing and after running off a ledge)
    if (jumpEdge) {
      if (!this.stun) this.buffer = 0.13;
      jumpEdge = false;
    }
    this.buffer -= dt;
    this.coyote = this.ground ? 0.1 : this.coyote - dt;
    if (this.buffer > 0) {
      if (this.coyote > 0) {
        this.vy = JUMP;
        this.ground = null;
        this.coyote = 0;
        this.buffer = 0;
        sfx.jump();
      } else if (this.airJumps > 0) {
        this.vy = AIR_JUMP;
        this.airJumps--;
        this.buffer = 0;
        sfx.airJump();
        for (let i = 0; i < 12; i++)
          this.parts.push({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 200, vy: -Math.random() * 120, life: 0.5, max: 0.5, color: '#ffffff', size: 3, grav: 0 });
      }
    }

    const g = this.vy > 0 && jumpHeld() ? G : G * 1.8;
    if (!this.ground) this.vy = Math.max(-MAX_FALL, this.vy - g * dt);

    // move
    if (this.ground) this.x += this.ground.dx;
    this.x = Math.max(R, Math.min(W - R, this.x + this.vx * dt));
    const prevY = this.y;
    if (!this.ground) this.y += this.vy * dt;

    if (this.ground) {
      const p = this.ground;
      if (p.gone || Math.abs(this.x - p.x) > p.w / 2 + R * 0.5) {
        this.ground = null;
        this.coyote = 0.1;
      } else this.y = p.y;
    } else if (this.vy <= 0) {
      // highest ledge crossed this step (the list is sorted bottom to top)
      for (let i = this.level.plats.length - 1; i >= 0; i--) {
        const p = this.level.plats[i];
        if (p.gone || p.y > prevY + 0.01 || p.y < this.y) continue;
        if (Math.abs(this.x - p.x) > p.w / 2 + R * 0.5) continue;
        this.land(p);
        break;
      }
    }

    // feathers give one extra jump in the air
    for (const f of this.level.feathers) {
      if (f.taken) continue;
      if (Math.hypot(f.x - this.x, f.y - (this.y + R)) < 30) {
        f.taken = true;
        this.airJumps = Math.min(2, this.airJumps + 1);
        sfx.feather();
        this.show('🪶 Feather! Jump again in the air');
      }
    }

    this.best = Math.max(this.best, this.y);

    if (this.y < lava + 4) {
      this.status = 1;
      this.burst(this.x, this.y, this.o.me.color, 40);
      this.shake = 0.5;
      sfx.sizzle();
      navigator.vibrate?.(200);
      this.o.onOutcome({ escaped: false, time: this.t, best: this.best });
    }
  }

  /** Rocks from above and lava bombs from below. Every player has their own to dodge. */
  private throwThings(dt: number) {
    if (TOWER.rocks && this.t > this.nextRock && this.y < SUMMIT - 700) {
      this.nextRock = this.t + TOWER.rocks * (0.6 + Math.random() * 0.8);
      // most come down close to you
      const x = Math.random() < 0.6 ? this.x + (Math.random() - 0.5) * 120 : Math.random() * W;
      this.hazards.push({ x: Math.max(24, Math.min(W - 24, x)), y: this.y + 620, vx: (Math.random() - 0.5) * 30, vy: -240, r: 13 + Math.random() * 8, bomb: false, hit: false });
    }
    if (TOWER.bombs && this.t > this.nextBomb && this.y - this.lava < 900) {
      this.nextBomb = this.t + TOWER.bombs * (0.6 + Math.random() * 0.8);
      const up = Math.max(140, this.y - this.lava + 60 + Math.random() * 120);
      this.hazards.push({ x: 30 + Math.random() * (W - 60), y: this.lava, vx: (Math.random() - 0.5) * 90, vy: Math.sqrt(2 * 620 * up), r: 11, bomb: true, hit: false });
      sfx.sizzle();
    }
    for (const h of this.hazards) {
      h.vy -= (h.bomb ? 620 : 260) * dt;
      h.vy = Math.max(-430, h.vy);
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      if (h.x < h.r || h.x > W - h.r) h.vx *= -1;
      if (h.hit || Math.hypot(h.x - this.x, h.y - this.y - 20) > h.r + R + 3) continue;
      h.hit = true;
      this.stun = 0.65;
      this.vx = Math.sign(this.x - h.x || 1) * 120;
      this.vy = Math.min(this.vy, 0);
      this.shake = 0.35;
      this.burst(h.x, h.y, h.bomb ? '#ff6a2a' : '#8a6a4a', 12);
      sfx.crumble();
      navigator.vibrate?.(60);
      this.show(h.bomb ? 'Ouch, a lava bomb!' : 'Ouch, a rock!');
    }
    this.hazards = this.hazards.filter(h => h.y > this.lava - 40 && h.y > this.camY - 200);
  }

  private land(p: Plat) {
    this.y = p.y;
    if (p.kind === 'bounce') {
      this.vy = BOUNCE;
      this.ground = null;
      this.squash = 0.2;
      sfx.bounce();
      return;
    }
    this.vy = 0;
    this.ground = p;
    this.squash = 0.12;
    if (p.kind === 'crumble' && p.touched < 0) p.touched = this.t;
    if (p.kind === 'summit') {
      this.status = 2;
      this.finishTime = this.t;
      this.best = SUMMIT;
      sfx.win();
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.firework(), i * 250);
      this.o.onOutcome({ escaped: true, time: this.t, best: SUMMIT });
    }
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI,
        v = 120 + Math.random() * 320;
      this.parts.push({ x, y: y + R, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9, max: 0.9, color: i % 2 ? color : '#ffb020', size: 3 + Math.random() * 4, grav: 900 });
    }
  }

  private firework() {
    const x = 60 + Math.random() * (W - 120),
      y = SUMMIT + 160 + Math.random() * 120;
    const color = ['#ffd23f', '#3ec1ff', '#ff5a5f', '#7ae15a', '#c77dff'][Math.floor(Math.random() * 5)];
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 60 + Math.random() * 200;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2, max: 1.2, color, size: 3, grav: 150 });
    }
  }

  // ---- per-frame (not fixed step) ----

  private frame(dt: number) {
    for (const p of this.others.values()) {
      const k = Math.min(1, dt * 12);
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
    }
    for (const p of this.parts) {
      p.life -= dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    // embers off the lava
    if (Math.random() < dt * 14) {
      const lava = this.lava;
      this.parts.push({ x: Math.random() * W, y: lava, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 90, life: 1.6, max: 1.6, color: Math.random() < 0.5 ? '#ffb347' : '#ff6a2a', size: 2 + Math.random() * 2.5, grav: -10 });
    }
    this.squash = Math.max(0, this.squash - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.bannerT -= dt;
  }

  /** Who the camera follows: you, or after you're out, the highest climber still going. */
  private focus(): { y: number; name?: string } {
    if (this.status === 0 || this.status === 2) return { y: this.y };
    let best: Other | null = null;
    for (const o of this.others.values()) if (o.status === 0 && (!best || o.y > best.y)) best = o;
    return best ? { y: best.y, name: best.name } : { y: this.y };
  }

  // ---- drawing ----

  private draw() {
    const c = this.o.canvas,
      ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth,
      ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const scale = Math.min(cw / W, ch / 560);
    const ox = (cw - W * scale) / 2;
    const viewH = ch / scale;
    const f = this.focus();
    const want = Math.min(f.y - viewH * 0.38, SUMMIT + 260 - viewH);
    this.camY += (want - this.camY) * 0.12;
    const camY = this.camY;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    // world y -> screen y
    const sy = (y: number) => ch - (y - camY) * scale;
    const sx = (x: number) => ox + x * scale + shake;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky: hot red near the bottom, night with stars higher up
    const h = Math.max(0, Math.min(1, camY / SUMMIT));
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, mix('#3a1020', '#0d1030', h));
    sky.addColorStop(1, mix('#7a2412', '#2a1238', h));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    if (h > 0.35) {
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = Math.min(1, (h - 0.35) * 2);
      for (const s of this.stars) {
        const y = ((s.y * ch * 1.6 + camY * 0.05 * scale) % (ch * 1.6)) - ch * 0.3;
        ctx.fillRect(s.x * cw, y, 1 + s.s, 1 + s.s);
      }
      ctx.globalAlpha = 1;
    }
    // far rock pillars
    ctx.fillStyle = 'rgba(20,6,14,0.45)';
    for (const b of this.bg) {
      const y = ch - (b.y - camY * b.p) * scale;
      if (y < -b.h * scale || y - b.h * scale > ch) continue;
      ctx.fillRect(ox + b.x * scale, y - b.h * scale, b.w * scale, b.h * scale + 4);
    }

    // tower walls
    ctx.fillStyle = '#1a0d10';
    ctx.fillRect(0, 0, ox, ch);
    ctx.fillRect(ox + W * scale, 0, cw - ox - W * scale, ch);
    ctx.fillStyle = '#2c1618';
    ctx.fillRect(ox - 6, 0, 6, ch);
    ctx.fillRect(ox + W * scale, 0, 6, ch);

    // height marks every 50 m
    ctx.font = `bold ${Math.round(12 * Math.max(1, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    for (let m = 500; m < SUMMIT; m += 500) {
      const y = sy(m);
      if (y < -20 || y > ch + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(sx(0), y, W * scale, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText(`${m / 10} m`, sx(4), y - 4);
    }

    // balloon at the top
    this.drawBalloon(sx(W / 2 + 90), sy(SUMMIT), scale);

    // ledges
    for (const p of this.level.plats) {
      if (p.gone) continue;
      const y = sy(p.y);
      if (y < -30 || y > ch + 60) continue;
      let x = sx(p.x - p.w / 2);
      if (p.kind === 'crumble' && p.touched >= 0) x += (Math.random() - 0.5) * 4;
      this.drawPlat(p, x, y, p.w * scale, scale);
    }

    // feathers
    for (const fe of this.level.feathers) {
      if (fe.taken) continue;
      const bob = Math.sin(performance.now() / 300 + fe.x) * 4;
      drawFeather(ctx, sx(fe.x), sy(fe.y + bob), scale);
    }

    const now = performance.now() / 1000;
    for (const h of this.hazards) {
      const hx = sx(h.x);
      const hy = sy(h.y);
      const hr = h.r * scale;
      if (hy < -hr) {
        // still above the screen: grit trickles down first
        puff(ctx, hx, 62, 12 * scale, '#e0c8a0', 0.55);
        puff(ctx, hx + Math.sin(now * 30) * 5, 80, 6 * scale, '#c0a880', 0.6);
        continue;
      }
      if (h.bomb) glow(ctx, hx, hy, hr * 3.4, '#ff7a20', 0.8);
      const turn = now * (h.bomb ? 5 : 3) + h.r;
      const pts: [number, number][] = [];
      for (let i = 0; i < 8; i++) {
        const a = turn + (i / 8) * Math.PI * 2;
        const q = hr * (0.85 + Math.abs(Math.sin(i * 7.3 + h.r * 3)) * 0.3);
        pts.push([hx + Math.cos(a) * q, hy + Math.sin(a) * q]);
      }
      solid(ctx, outline(pts), fillOf(h.bomb ? 'lava' : 'rock', h.bomb ? '#ff9a50' : '#8f7a68'), ((5 * scale) * 0.4) * 0.4);
    }

    // others, then you on top
    ctx.textAlign = 'center';
    for (const o of this.others.values()) {
      if (o.status === 1 || o.status === 3 || !o.seen) continue;
      this.drawClimber(sx(o.x), sy(o.y), scale, o.color, o.face, o.name, false, 0);
    }
    if (this.status !== 1) this.drawClimber(sx(this.x), sy(this.y), scale, this.o.me.color, this.face, this.o.me.name, true, this.airJumps);

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(sx(p.x) - (p.size * scale) / 2, sy(p.y) - (p.size * scale) / 2, p.size * scale, p.size * scale);
    }
    ctx.globalAlpha = 1;

    // lava
    const lava = this.lava;
    const ly = sy(lava);
    if (ly < ch + 40) {
      const glow = ctx.createLinearGradient(0, ly - 140 * scale, 0, ly);
      glow.addColorStop(0, 'rgba(255,90,20,0)');
      glow.addColorStop(1, 'rgba(255,110,30,0.45)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, ly - 140 * scale, cw, 140 * scale);
      const now = performance.now() / 1000;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let x = 0; x <= cw + 8; x += 8) {
        const wave = Math.sin(x / (22 * scale) + now * 2.2) * 5 * scale + Math.sin(x / (9 * scale) - now * 3.1) * 2.5 * scale;
        ctx.lineTo(x, ly + wave);
      }
      ctx.lineTo(cw, ch);
      ctx.closePath();
      const lg = ctx.createLinearGradient(0, ly, 0, Math.max(ly + 1, ch));
      lg.addColorStop(0, '#ffcf3a');
      lg.addColorStop(0.08, '#ff7a1a');
      lg.addColorStop(0.5, '#d8300e');
      lg.addColorStop(1, '#7a1206');
      ctx.fillStyle = lg;
      ctx.fill();
      // blobs in the lava
      ctx.fillStyle = 'rgba(255,220,90,0.5)';
      for (let i = 0; i < 9; i++) {
        const bx = ((i * 97 + now * 18 * (i % 2 ? 1 : -1)) % cw + cw) % cw;
        const by = ly + (18 + ((i * 37) % 60)) * scale;
        if (by < ch) {
          ctx.beginPath();
          ctx.ellipse(bx, by, 10 * scale, 3 * scale, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    weather(ctx, cw, ch, now, TOWER.mood ?? 'day', this.wind * now * 0.2, 0.55);
    if (TOWER.dark) {
      // a lamp on the helmet, and the glow from below
      const lx = sx(this.x);
      const lyou = sy(this.y + 22);
      const lamp = ctx.createRadialGradient(lx, lyou, 60 * scale, lx, lyou, 260 * scale);
      lamp.addColorStop(0, 'rgba(4,3,10,0)');
      lamp.addColorStop(0.55, 'rgba(4,3,10,0.55)');
      lamp.addColorStop(1, 'rgba(4,3,10,0.93)');
      ctx.fillStyle = lamp;
      ctx.fillRect(0, 0, cw, Math.max(0, Math.min(ch, ly - 40 * scale)));
    }

    // off-screen friends: an arrow at the top or bottom edge
    ctx.font = `bold ${Math.round(11 * Math.max(1, scale * 0.9))}px system-ui, sans-serif`;
    for (const o of this.others.values()) {
      if (o.status !== 0 || !o.seen) continue;
      const y = sy(o.y);
      if (y > 30 && y < ch - 10) continue;
      const above = y <= 30;
      const ex = sx(o.x),
        ey = above ? 74 : Math.min(ch - 120, ly - 20);
      ctx.fillStyle = o.color;
      ctx.beginPath();
      if (above) {
        ctx.moveTo(ex, ey - 10);
        ctx.lineTo(ex - 8, ey + 4);
        ctx.lineTo(ex + 8, ey + 4);
      } else {
        ctx.moveTo(ex, ey + 10);
        ctx.lineTo(ex - 8, ey - 4);
        ctx.lineTo(ex + 8, ey - 4);
      }
      ctx.fill();
      ctx.fillText(o.name, ex, above ? ey + 18 : ey - 10);
    }

    this.drawRaceBar(cw, ch, lava);

    // countdown
    ctx.textAlign = 'center';
    if (this.t < 0.8) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'CLIMB!';
      const frac = this.t < 0 ? -this.t - Math.floor(-this.t) : 1 - this.t / 0.8;
      ctx.font = `900 ${Math.round(Math.min(cw, 500) * (this.t < 0 ? 0.28 : 0.16) * (0.8 + frac * 0.3))}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(60,10,0,0.8)';
      ctx.fillStyle = this.t < 0 ? '#ffe066' : '#ff7b2a';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      ctx.strokeText(text, cw / 2, ch * 0.42);
      ctx.fillText(text, cw / 2, ch * 0.42);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.045))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText(this.o.solo || !TOWER.note ? `${TOWER.name}: ${TOWER.metres} m to the balloon!` : 'The floor is melting. Climb to the balloon!', cw / 2, ch * 0.42 + 48);
      }
    }

    // banner (feather, someone escaped, watching)
    let banner = this.bannerT > 0 ? this.banner : '';
    if (!banner && this.status === 1 && f.name) banner = `Watching ${f.name}`;
    if (banner) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(banner).width + 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, cw / 2 - w / 2, 66, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(banner, cw / 2, 89);
    }
  }

  private drawPlat(p: Plat, x: number, y: number, w: number, s: number) {
    const ctx = this.ctx;
    const h = (p.kind === 'floor' || p.kind === 'summit' ? 22 : 14) * s;
    const colors: Record<string, [string, string]> = {
      floor: ['#5a3a30', '#7a5244'],
      stone: ['#4a4452', '#6e6778'],
      crumble: ['#7a5a3a', '#a88058'],
      bounce: ['#4a4452', '#6e6778'],
      ice: ['#8fc4dc', '#e8f8ff'],
      move: ['#2f5670', '#4f86a8'],
      summit: ['#2f6a34', '#5cb85c'],
    };
    if (TOWER.rock) colors.stone = colors.bounce = [mix(TOWER.rock, '#000000', 0.4), TOWER.rock];
    const [dark, light] = colors[p.kind];
    if (p.kind === 'floor' && this.t > -COUNTDOWN) {
      // the floor glows hotter as the lava comes
      const heat = Math.max(0, Math.min(1, (this.t + COUNTDOWN) / (COUNTDOWN + 2.5)));
      ctx.fillStyle = mix(dark, '#ff5a1a', heat * 0.8);
    } else ctx.fillStyle = dark;
    roundRect(ctx, x, y, w, h, 5 * s);
    ctx.fill();
    ctx.fillStyle = light;
    roundRect(ctx, x, y, w, 5 * s, 3 * s);
    ctx.fill();
    if (p.kind === 'crumble') {
      ctx.strokeStyle = 'rgba(40,20,10,0.7)';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      for (let i = 1; i < 4; i++) {
        const cx = x + (w * i) / 4;
        ctx.moveTo(cx, y + 2 * s);
        ctx.lineTo(cx - 4 * s, y + 7 * s);
        ctx.lineTo(cx + 2 * s, y + h);
      }
      ctx.stroke();
    }
    if (p.kind === 'bounce') {
      // a springy mushroom pad
      ctx.fillStyle = '#ff4f7b';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y, 24 * s, 9 * s, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffd6e2';
      for (const d of [-12, 0, 12]) {
        ctx.beginPath();
        ctx.arc(x + w / 2 + d * s, y - 4 * s, 2.4 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (p.kind === 'ice') {
      ctx.fillStyle = '#d6ecf6';
      ctx.beginPath();
      for (let i = 0; i < w / (13 * s); i++) {
        const ix = x + (6 + i * 13) * s;
        ctx.moveTo(ix - 2.6 * s, y + h - 1);
        ctx.lineTo(ix + 2.6 * s, y + h - 1);
        ctx.lineTo(ix, y + h + (4 + ((i * 7) % 5) * 1.6) * s);
      }
      ctx.fill();
    }
    if (p.kind === 'move') {
      ctx.fillStyle = '#c8e4f4';
      for (const d of [0.15, 0.85]) {
        ctx.beginPath();
        ctx.arc(x + w * d, y + h / 2 + 2 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (p.kind === 'floor') {
      ctx.fillStyle = '#5a3a30';
      ctx.fillRect(x, y + h - 2, w, 400 * s);
    }
  }

  private drawBalloon(x: number, y: number, s: number) {
    const ctx = this.ctx;
    const bob = Math.sin(performance.now() / 600) * 4 * s;
    const by = y - 120 * s + bob;
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(x - 30 * s, by + 18 * s);
    ctx.lineTo(x - 12 * s, y - 34 * s + bob);
    ctx.moveTo(x + 30 * s, by + 18 * s);
    ctx.lineTo(x + 12 * s, y - 34 * s + bob);
    ctx.stroke();
    const stripes = ['#ff5a5f', '#ffd23f', '#3ec1ff', '#ffd23f', '#ff5a5f'];
    for (let i = 0; i < stripes.length; i++) {
      ctx.fillStyle = stripes[i];
      ctx.beginPath();
      ctx.ellipse(x, by - 20 * s, 48 * s * (1 - Math.abs(i - 2) * 0.22), 56 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#8a5a2a';
    roundRect(ctx, x - 14 * s, y - 36 * s + bob, 28 * s, 20 * s, 4 * s);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.round(13 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ESCAPE', x, by - 16 * s);
  }

  private drawClimber(x: number, y: number, s: number, color: string, face: number, name: string, me: boolean, wings: number) {
    const ctx = this.ctx;
    const sq = me ? this.squash : 0;
    const rx = R * s * (1 + sq * 1.5),
      ry = R * s * (1 - sq * 1.5);
    const cy = y - ry;
    if (wings > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const d of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(x + d * rx * 1.1, cy - 2 * s, 9 * s, 5 * s, d * -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (me) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5 * s;
      ctx.stroke();
    }
    // eyes look where it's going
    for (const d of [-4.5, 4.5]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x + (d + face * 3) * s, cy - 3 * s, 3.6 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(x + (d + face * 4.4) * s, cy - 3 * s, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const label = me ? 'YOU' : name;
    ctx.strokeText(label, x, cy - ry - 6 * s);
    ctx.fillStyle = me ? '#fff' : color;
    ctx.fillText(label, x, cy - ry - 6 * s);
  }

  /** A thin bar on the right: the climb from floor to balloon, a dot per climber, the lava below. */
  private drawRaceBar(cw: number, ch: number, lava: number) {
    const ctx = this.ctx;
    const x = cw - 16,
      top = 110,
      bot = ch - 150;
    const hy = (y: number) => bot - (Math.max(0, Math.min(SUMMIT, y)) / SUMMIT) * (bot - top);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, x - 4, top - 6, 8, bot - top + 12, 4);
    ctx.fill();
    if (lava > 0) {
      ctx.fillStyle = '#ff6a1a';
      ctx.fillRect(x - 4, hy(lava), 8, bot - hy(lava) + 6);
    }
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('🎈', x, top - 10);
    const dot = (y: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, hy(y), big ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && (o.status === 0 || o.status === 2)) dot(o.status === 2 ? SUMMIT : o.ty, o.color, false);
    if (this.status !== 1) dot(this.status === 2 ? SUMMIT : this.y, this.o.me.color, true);
  }
}

function drawFeather(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(0, 0, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.ellipse(0, 0, 5 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9ad';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(0, 15 * s);
  ctx.lineTo(0, -12 * s);
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
