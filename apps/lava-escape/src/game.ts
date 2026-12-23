import { fillOf, finish, fire, glow, outline, person, puff, shadow, solid, tube, blend } from './real';
import { weather } from './levels';
import { W, SUMMIT, TOWER, buildLevel, lavaAt, rng, type Level, type Plat } from './level';
import { sfx } from './audio';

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
  private strides = new Map<number, { x: number; y: number; walk: number }>();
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

    // the inside of the volcano: far rock lit red from below, opening to the night sky higher up
    const now = performance.now() / 1000;
    const h = Math.max(0, Math.min(1, camY / SUMMIT));
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, mix('#2a0f14', '#070b1c', h));
    sky.addColorStop(1, mix('#8a2a10', '#1f1830', h));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    if (h > 0.35) {
      ctx.fillStyle = '#fff';
      for (const s of this.stars) {
        const y = ((s.y * ch * 1.6 + camY * 0.05 * scale) % (ch * 1.6)) - ch * 0.3;
        ctx.globalAlpha = Math.min(1, (h - 0.35) * 2) * (0.4 + 0.6 * Math.abs(Math.sin(now * 1.3 + s.s * 40)));
        ctx.beginPath();
        ctx.arc(s.x * cw, y, 0.4 + s.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // columns of basalt in the haze
    for (const b of this.bg) {
      const y = ch - (b.y - camY * b.p) * scale;
      const bh = b.h * scale;
      if (y < -bh || y - bh > ch) continue;
      this.basalt(ox + b.x * scale, y - bh, b.w * scale, bh, scale, mix('#4a2620', '#262338', h));
    }
    puff(ctx, cw / 2, ch * 1.05, cw * 0.9, '#ff6a20', 0.35 * (1 - h));

    // the walls of the shaft
    for (const side of [0, 1]) {
      const wx = side ? ox + W * scale : 0;
      const ww = side ? cw - wx : ox;
      if (ww > 0.5) {
        ctx.fillStyle = fillOf(ctx, 'rock', 0, camY * scale, 260 * scale, '#5a4540');
        ctx.fillRect(wx, 0, ww, ch);
        const edge = side ? wx : ox;
        const shade = ctx.createLinearGradient(edge, 0, edge + (side ? 1 : -1) * Math.min(ww, 130 * scale), 0);
        shade.addColorStop(0, 'rgba(255,130,60,0.22)');
        shade.addColorStop(0.12, 'rgba(0,0,0,0.25)');
        shade.addColorStop(1, 'rgba(0,0,0,0.8)');
        ctx.fillStyle = shade;
        ctx.fillRect(wx, 0, ww, ch);
      }
      // jagged rock along the edge
      const ex = side ? ox + W * scale : ox;
      const step = 46;
      const first = Math.floor(camY / step) - 1;
      for (let i = first; i < first + viewH / step + 3; i++) {
        const r = Math.abs(Math.sin(i * 12.9898 + side * 78.2) * 43758.5) % 1;
        const y = sy(i * step);
        const out = (5 + r * 9) * scale * (side ? -1 : 1);
        solid(ctx, outline([[ex - out * 1.4, y + 30 * scale], [ex + out * 0.6, y + 22 * scale], [ex + out, y], [ex + out * 0.4, y - 20 * scale], [ex - out * 1.4, y - 28 * scale]]), fillOf(ctx, 'rock', r * 90, y, 120 * scale, '#6a524a'), 5 * scale);
      }
    }

    // height marks every 50 m, painted on the rock
    ctx.font = `bold ${Math.round(12 * Math.max(1, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    for (let m = 500; m < SUMMIT; m += 500) {
      const y = sy(m);
      if (y < -20 || y > ch + 20) continue;
      ctx.fillStyle = 'rgba(255,240,220,0.14)';
      ctx.fillRect(sx(0), y, W * scale, 1);
      ctx.fillStyle = 'rgba(255,240,220,0.55)';
      ctx.fillText(`${m / 10} m`, sx(16), y - 4);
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
      solid(ctx, outline(pts), fillOf(ctx, h.bomb ? 'lava' : 'rock', hx, hy, 60 * scale, h.bomb ? '#ff9a50' : '#8f7a68'), 5 * scale);
    }

    // others, then you on top
    ctx.textAlign = 'center';
    for (const o of this.others.values()) {
      if (o.status === 1 || o.status === 3 || !o.seen) continue;
      this.drawClimber(o.id, sx(o.x), sy(o.y), scale, o.color, o.face, o.name, false, 0);
    }
    if (this.status !== 1) this.drawClimber(this.o.me.id, sx(this.x), sy(this.y), scale, this.o.me.color, this.face, this.o.me.name, true, this.airJumps);

    // sparks, grit and dust
    for (const p of this.parts) {
      const a = Math.max(0, p.life / p.max);
      const px = sx(p.x);
      const py = sy(p.y);
      if (py < -20 || py > ch + 20) continue;
      const r = p.size * scale;
      if (p.color === '#ffb347' || p.color === '#ff6a2a' || p.color === '#ffb020') {
        glow(ctx, px, py, r * 2.6, '#ff7a20', 0.55 * a);
        puff(ctx, px, py, r * 0.8, '#ffe0a0', a);
      } else if (p.color === '#8a6a4a') {
        ctx.globalAlpha = a;
        solid(ctx, outline([[px - r * 0.6, py + r * 0.3], [px - r * 0.2, py - r * 0.6], [px + r * 0.6, py - r * 0.2], [px + r * 0.3, py + r * 0.6]]), '#7a6250', r * 0.4);
        ctx.globalAlpha = 1;
      } else puff(ctx, px, py, r * 1.6, p.color, a * 0.8);
    }

    // lava
    const lava = this.lava;
    const ly = sy(lava);
    if (ly < ch + 40) {
      const heat = ctx.createLinearGradient(0, ly - 220 * scale, 0, ly);
      heat.addColorStop(0, 'rgba(255,90,20,0)');
      heat.addColorStop(1, 'rgba(255,120,40,0.5)');
      ctx.fillStyle = heat;
      ctx.fillRect(0, ly - 220 * scale, cw, 220 * scale);
      const surf = (x: number) => ly + Math.sin(x / (34 * scale) + now * 1.5) * 5 * scale + Math.sin(x / (13 * scale) - now * 2.1) * 2.2 * scale;
      const pool = new Path2D();
      pool.moveTo(0, ch + 60);
      for (let x = 0; x <= cw + 8; x += 8) pool.lineTo(x, surf(x));
      pool.lineTo(cw + 8, ch + 60);
      pool.closePath();
      ctx.fillStyle = fillOf(ctx, 'lava', now * 14, -ly - now * 5, 210 * scale);
      ctx.fill(pool);
      const deep = ctx.createLinearGradient(0, ly, 0, Math.max(ly + 260 * scale, ch));
      deep.addColorStop(0, 'rgba(255,190,70,0.95)');
      deep.addColorStop(0.07, 'rgba(255,104,16,0.75)');
      deep.addColorStop(0.35, 'rgba(236,60,8,0.55)');
      deep.addColorStop(1, 'rgba(70,8,0,0.65)');
      ctx.fillStyle = deep;
      ctx.fill(pool);
      // plates of cooling crust drift and tip on the surface
      for (let i = 0; i < 11; i++) {
        const drift = ((i * 173 + now * 14 * (i % 2 ? 1 : -1)) % (cw + 160)) + (i % 2 ? 0 : cw + 160);
        const bx = (drift % (cw + 160)) - 80;
        const by = surf(bx) + (3 + (i % 4) * 9) * scale;
        const r = (15 + (i % 3) * 9) * scale;
        solid(ctx, outline([[bx - r, by], [bx - r * 0.4, by - r * 0.2], [bx + r * 0.6, by - r * 0.16], [bx + r, by + r * 0.06], [bx + r * 0.3, by + r * 0.26], [bx - r * 0.6, by + r * 0.22]]), fillOf(ctx, 'rock', i * 40, 0, 60 * scale, '#4a2a22'), 3 * scale);
      }
      for (let i = 0; i < 6; i++) {
        const k = (now * 0.55 + i * 0.37) % 1;
        const bx = ((Math.floor(now * 0.55 + i * 0.37) * 137 + i * 211) % 997) / 997 * cw;
        const by = surf(bx);
        glow(ctx, bx, by, 26 * scale * k, '#ffd070', 0.8 * (1 - k));
        if (k > 0.75) for (let q = 0; q < 4; q++) puff(ctx, bx + (q - 1.5) * 26 * (k - 0.75) * scale, by - Math.sin((k - 0.75) * 12) * 16 * scale, 3 * scale, '#ffe6a0', 1);
      }
    }
    finish(ctx, cw, ch, 'rgba(255,150,80,0.1)', 0.45);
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

  /** A six-sided column of cooled lava, with joints across it. */
  private basalt(x: number, y: number, w: number, h: number, s: number, color: string) {
    const ctx = this.ctx;
    const n = Math.max(2, Math.round(w / (17 * s)));
    for (let i = 0; i < n; i++) {
      const cx = x + (w * i) / n;
      const cw = w / n;
      const drop = ((i * 37 + x) % 5) * 5 * s;
      const g = ctx.createLinearGradient(cx, 0, cx + cw, 0);
      g.addColorStop(0, 'rgba(255,170,110,0.25)');
      g.addColorStop(0.3, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = color;
      ctx.fillRect(cx, y + drop, cw + 0.5, h - drop + 6);
      ctx.fillStyle = g;
      ctx.fillRect(cx, y + drop, cw + 0.5, h - drop + 6);
      ctx.fillStyle = 'rgba(255,200,160,0.16)';
      ctx.fillRect(cx, y + drop, cw, 3 * s);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      for (let q = y + drop + (26 + ((i * 29) % 17)) * s; q < y + h; q += 38 * s) ctx.fillRect(cx, q, cw, 1.2 * s);
    }
  }

  private drawPlat(p: Plat, x: number, y: number, w: number, s: number) {
    const ctx = this.ctx;
    const base = p.kind === 'floor' || p.kind === 'summit';
    const h = (base ? 24 : 17) * s;
    const r = (k: number) => Math.abs(Math.sin(p.x * 0.37 + p.y * 0.113 + k * 9.7) * 43758.5) % 1;
    // a broken underside, flat on top so the footing is clear
    const slab = (drop: number) => {
      const pts: [number, number][] = [[x + 1 * s, y + 0.6 * s], [x + w * 0.5, y], [x + w - 1 * s, y + 0.6 * s], [x + w, y + h * 0.4]];
      const n = Math.max(3, Math.round(w / (22 * s)));
      for (let i = n; i >= 0; i--) pts.push([x + (w * i) / n, y + h * (0.62 + r(i) * drop)]);
      pts.push([x, y + h * 0.4]);
      const path = new Path2D();
      pts.forEach(([a, b], i) => (i ? path.lineTo(a, b) : path.moveTo(a, b)));
      path.closePath();
      return path;
    };
    if (p.kind === 'floor') {
      // the floor glows hotter as the lava comes
      const heat = Math.max(0, Math.min(1, (this.t + COUNTDOWN) / (COUNTDOWN + 2.5)));
      const body = new Path2D();
      body.rect(x - 30 * s, y, w + 60 * s, h + 400 * s);
      solid(ctx, body, fillOf(ctx, 'rock', 0, y, 170 * s, '#8a6a5a'), 8 * s);
      ctx.save();
      ctx.clip(body);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const cx = x + (w * (i + r(i))) / 9;
        for (const [lw, col] of [[7, '#a02a08'], [2.4, '#ffb050']] as const) {
          ctx.strokeStyle = col;
          ctx.globalAlpha = heat;
          ctx.lineWidth = lw * s;
          ctx.beginPath();
          ctx.moveTo(cx, y + 2 * s);
          ctx.lineTo(cx + (r(i + 3) - 0.5) * 40 * s, y + 24 * s);
          ctx.lineTo(cx + (r(i + 5) - 0.5) * 70 * s, y + 60 * s);
          ctx.lineTo(cx + (r(i + 7) - 0.5) * 90 * s, y + 130 * s);
          ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }
    const mat = { stone: ['rock', '#a39690'], bounce: ['rock', '#a39690'], crumble: ['dirt', '#c09a6c'], move: ['metal', '#8fa6b4'], ice: ['ice', '#cfe6f2'], summit: ['rock', '#9a9488'] } as const;
    const [kind, plain] = mat[p.kind];
    const color = TOWER.rock && kind === 'rock' && p.kind !== 'summit' ? TOWER.rock : plain;
    if (p.kind === 'move') {
      // a riveted steel lift
      const beam = new Path2D();
      beam.roundRect(x, y, w, h * 0.8, 2.5 * s);
      solid(ctx, beam, fillOf(ctx, kind, x, y, 70 * s, color), 4 * s, 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 3 * s, y + 5 * s, w - 6 * s, h * 0.42);
      ctx.clip();
      for (let q = -1; q < w / (12 * s) + 1; q++) {
        ctx.fillStyle = q % 2 ? 'rgba(20,18,14,0.75)' : 'rgba(224,168,30,0.75)';
        ctx.beginPath();
        ctx.moveTo(x + q * 12 * s, y + h);
        ctx.lineTo(x + (q + 1) * 12 * s, y + h);
        ctx.lineTo(x + (q + 2) * 12 * s, y);
        ctx.lineTo(x + (q + 1) * 12 * s, y);
        ctx.fill();
      }
      ctx.restore();
      for (const d of [0.06, 0.94]) puff(ctx, x + w * d, y + h * 0.4, 2.6 * s, '#f0f6fa', 1);
      return;
    }
    solid(ctx, slab(0.42), fillOf(ctx, kind, r(1) * 90, r(2) * 90, 90 * s, color), 5 * s);
    // warm light from the lava on the underside
    const under = ctx.createLinearGradient(0, y + h * 0.5, 0, y + h);
    under.addColorStop(0, 'rgba(255,100,30,0)');
    under.addColorStop(1, 'rgba(255,110,40,0.5)');
    ctx.fillStyle = under;
    ctx.fill(slab(0.42));
    if (p.kind === 'summit') {
      const turf = new Path2D();
      turf.roundRect(x, y - 1.5 * s, w, 8 * s, 3 * s);
      solid(ctx, turf, fillOf(ctx, 'grass', 0, 0, 80 * s, '#a8c070'), 2 * s);
    }
    if (p.kind === 'ice') {
      ctx.fillStyle = 'rgba(240,250,255,0.85)';
      ctx.fillRect(x + 2 * s, y, w - 4 * s, 2.4 * s);
      for (let i = 0; i < w / (13 * s); i++) {
        const ix = x + (6 + i * 13) * s;
        const len = (6 + r(i + 4) * 11) * s;
        solid(ctx, outline([[ix - 2.6 * s, y + h * 0.7], [ix + 2.6 * s, y + h * 0.7], [ix, y + h * 0.7 + len]]), '#d6ecf6', 1.6 * s, 0.6);
      }
    }
    if (p.kind === 'crumble') {
      ctx.strokeStyle = 'rgba(30,14,6,0.85)';
      ctx.lineWidth = 1.3 * s;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 1; i < 5; i++) {
        const cx = x + (w * (i - 0.3 + r(i) * 0.6)) / 5;
        ctx.moveTo(cx, y);
        ctx.lineTo(cx - (2 + r(i) * 4) * s, y + 5 * s);
        ctx.lineTo(cx + 3 * s, y + 9 * s);
        ctx.lineTo(cx - 1 * s, y + h * 0.7);
        ctx.moveTo(cx - 3 * s, y + 5 * s);
        ctx.lineTo(cx - 9 * s, y + 8 * s);
      }
      ctx.stroke();
    }
    if (p.kind === 'bounce') {
      // a fat spotted toadstool that springs you upward
      const mx = x + w / 2;
      solid(ctx, tube([[mx, y + 2 * s], [mx, y - 5 * s]], [17 * s, 13 * s]), '#e6d9c0', 3 * s);
      const cap = outline([[mx - 25 * s, y - 2 * s], [mx - 19 * s, y - 10 * s], [mx, y - 14 * s], [mx + 19 * s, y - 10 * s], [mx + 25 * s, y - 2 * s], [mx, y + 1 * s]]);
      solid(ctx, cap, fillOf(ctx, 'leather', 0, 0, 90 * s, '#c23a34'), 5 * s, 0.45);
      for (const [d, e, q] of [[-14, -6, 2.6], [-4, -10.5, 2.2], [6, -6, 3], [16, -5.5, 2]]) {
        ctx.fillStyle = '#f0e4d2';
        ctx.beginPath();
        ctx.ellipse(mx + d * s, y + e * s, q * 1.25 * s, q * 0.8 * s, d * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawBalloon(x: number, y: number, s: number) {
    const ctx = this.ctx;
    const t = performance.now();
    const bob = Math.sin(t / 600) * 4 * s;
    const by = y - 142 * s + bob;
    const R1 = 62 * s;
    // panels of cloth, each lit as it curves away
    const edge = (u: number, k: number): [number, number] => {
      const a = -Math.PI / 2 + k * Math.PI;
      const wide = Math.cos(a) * R1 * (k > 0.62 ? 1 - (k - 0.62) * 1.5 : 1);
      return [x + wide * u, by + Math.sin(a) * R1 * 1.12 + (k > 0.62 ? (k - 0.62) * 26 * s : 0)];
    };
    const cols = ['#a82a30', '#d9a22c', '#2f6f9e', '#e2dccb', '#a82a30', '#d9a22c', '#2f6f9e'];
    for (let i = 0; i < 7; i++) {
      const u0 = Math.sin(((i / 7) * 2 - 1) * (Math.PI / 2));
      const u1 = Math.sin((((i + 1) / 7) * 2 - 1) * (Math.PI / 2));
      const panel = new Path2D();
      for (let k = 0; k <= 16; k++) panel.lineTo(...edge(u0, k / 16));
      for (let k = 16; k >= 0; k--) panel.lineTo(...edge(u1, k / 16));
      panel.closePath();
      ctx.fillStyle = fillOf(ctx, 'cloth', x, by, 60 * s, cols[i]);
      ctx.fill(panel);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 0.8 * s;
      ctx.stroke(panel);
    }
    const whole = new Path2D();
    for (let k = 0; k <= 16; k++) whole.lineTo(...edge(-1, k / 16));
    for (let k = 16; k >= 0; k--) whole.lineTo(...edge(1, k / 16));
    const round = ctx.createRadialGradient(x - R1 * 0.35, by - R1 * 0.4, R1 * 0.1, x, by, R1 * 1.25);
    round.addColorStop(0, 'rgba(255,250,230,0.5)');
    round.addColorStop(0.45, 'rgba(255,255,255,0)');
    round.addColorStop(1, 'rgba(10,4,16,0.75)');
    ctx.fillStyle = round;
    ctx.fill(whole);
    // the burner
    fire(ctx, x, y - 62 * s + bob, (4 + Math.sin(t / 90)) * s, t / 1000);
    ctx.strokeStyle = '#2a1c10';
    ctx.lineWidth = 1.1 * s;
    ctx.beginPath();
    for (const d of [-1, -0.35, 0.35, 1]) {
      ctx.moveTo(x + d * 15 * s, y - 78 * s + bob);
      ctx.lineTo(x + d * 13 * s, y - 36 * s + bob);
    }
    ctx.stroke();
    const basket = outline([[x - 15 * s, y - 38 * s + bob], [x + 15 * s, y - 38 * s + bob], [x + 13 * s, y - 15 * s + bob], [x - 13 * s, y - 15 * s + bob]]);
    solid(ctx, basket, fillOf(ctx, 'wood', x, 0, 26 * s, '#b08048'), 4 * s);
    ctx.save();
    ctx.clip(basket);
    for (let i = 0; i < 6; i++)
      for (let k = 0; k < 9; k++) {
        ctx.fillStyle = (i + k) % 2 ? 'rgba(50,26,8,0.4)' : 'rgba(255,226,170,0.2)';
        ctx.fillRect(x + (-15 + k * 3.4) * s, y + (-37 + i * 4) * s + bob, 3 * s, 3.4 * s);
      }
    ctx.restore();
    solid(ctx, tube([[x - 16 * s, y - 38 * s + bob], [x + 16 * s, y - 38 * s + bob]], [4 * s, 4 * s]), '#6a4422', 1.6 * s);
    ctx.font = `bold ${Math.round(14 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4 * s;
    ctx.strokeStyle = 'rgba(30,14,8,0.8)';
    ctx.strokeText('ESCAPE', x, by - 6 * s);
    ctx.fillStyle = '#fff6e0';
    ctx.fillText('ESCAPE', x, by - 6 * s);
  }

  private drawClimber(id: number, x: number, y: number, s: number, color: string, face: number, name: string, me: boolean, wings: number) {
    const ctx = this.ctx;
    const sq = me ? this.squash : 0;
    const tall = 47 * s * (1 - sq * 0.6);
    // work out from how they moved whether they're running, jumping or standing
    const wx = me ? this.x : (this.others.get(id)?.x ?? 0);
    const wy = me ? this.y : (this.others.get(id)?.y ?? 0);
    const was = this.strides.get(id) ?? { x: wx, y: wy, walk: 0 };
    const dx = Math.abs(wx - was.x);
    const air = me ? !this.ground && this.t > 0 : Math.abs(wy - was.y) > 1.2;
    const walk = was.walk + Math.min(12, dx) * 0.085;
    this.strides.set(id, { x: wx, y: wy, walk });
    if (!air) shadow(ctx, x, y, 13 * s, 3.5 * s, 0.6);
    if (wings > 0) {
      const flap = Math.sin(performance.now() / 120) * 0.25;
      for (const d of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const a = -0.9 + i * 0.32 + flap;
          const len = (25 - i * 2.4) * s;
          const rx = x + d * 3 * s;
          const ry = y - tall * 0.66;
          const ex = rx + d * Math.cos(a) * len;
          const ey = ry + Math.sin(a) * len;
          solid(ctx, tube([[rx, ry], [(rx + ex) / 2, (ry + ey) / 2 - 1.5 * s], [ex, ey]], [2 * s, 5.4 * s, 1.6 * s]), '#f1efe8', 1.4 * s, 0.2);
        }
    }
    if (me) glow(ctx, x, y - tall * 0.5, 34 * s, '#fff0d0', 0.4);
    person(
      ctx,
      x,
      y,
      tall,
      { shirt: blend(color, '#5a5048', 0.18), pants: '#3a4252', shoes: '#4a3220', hat: 'helmet', hatColor: blend(color, '#ffffff', 0.15), skin: SKIN[Math.abs(id) % SKIN.length], head: 1.4 },
      { face: face < 0 ? -1 : 1, walk, stride: air ? 0 : dx > 0.3 ? 1 : 0, pose: air ? 'air' : 'walk', crouch: Math.max(0, sq) },
    );
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const label = me ? 'YOU' : name;
    ctx.strokeText(label, x, y - tall - 9 * s);
    ctx.fillStyle = me ? '#fff' : color;
    ctx.fillText(label, x, y - tall - 9 * s);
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
    balloonMark(ctx, x, top - 18);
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

const SKIN = ['#e0ac84', '#c98d62', '#8d5a3a', '#f0c4a0', '#6b432b'];

/** The little balloon at the top of the climb bar. */
function balloonMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  solid(ctx, outline([[x - 7, y - 3], [x, y - 11], [x + 7, y - 3], [x + 2, y + 5], [x - 2, y + 5]]), '#b8323a', 4, 0.5);
  solid(ctx, outline([[x - 2.4, y + 7], [x + 2.4, y + 7], [x + 2, y + 11], [x - 2, y + 11]]), '#8a5a2a', 1);
}

function drawFeather(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  glow(ctx, x, y, 26 * s, '#fff2cc', 0.7);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.rotate(0.5);
  // barbs sweep off a curved quill
  for (let i = 0; i < 26; i++) {
    const k = i / 25;
    const y0 = 9 - k * 22;
    const len = Math.sin(Math.PI * Math.min(1, k * 0.86 + 0.12)) * 6.4;
    for (const d of [-1, 1]) {
      ctx.strokeStyle = d < 0 ? `rgba(255,255,255,${0.9 - k * 0.1})` : `rgba(206,214,226,${0.95 - k * 0.1})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(Math.sin(k * 2) * 1.5, y0);
      ctx.quadraticCurveTo(d * len * 0.6, y0 - 1, d * len + Math.sin(k * 2) * 1.5, y0 - 4.4);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#a89a84';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-0.5, 16);
  ctx.quadraticCurveTo(1.5, 2, 1, -14);
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

/** Blends two #rrggbb colours. */
function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
