import { weather } from '../../../shared/levels';
import { FALL_Y, FINISH, FLAME_H, FLAME_W, LASER_H, LEVEL, SAW_R, TIME_LIMIT, buildLevel, laserAt, rng, sawAt, shadowAt, type Building, type Level } from './level';
import { sfx } from './audio';
import { fire, glow } from '../../../shared/flat';

// One race: your ninja, everyone else's ninjas (as their devices report them), the rooftops and the traps.

const HW = 10; // half the ninja's width
const NH = 34; // the ninja's height
const SPEED = 300;
const JUMP = 760;
const AIR_JUMP = 640;
const WALL_JUMP = 700;
const G = 1900;
const MAX_FALL = 1100;
const WALL_SLIDE = 230;
const COUNTDOWN = 3;
const STEP = 1 / 120;
const KO_TIME = 0.9;
const SAFE_TIME = 1.4;
const STAR_SPEED = 720;
const STAR_LIFE = 0.75;
const STAR_COOLDOWN = 1.1;
const STUN = 0.8;
/** The Shadow's place among the racers. */
const SHADOW = -1;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 running, 1 out of time, 2 finished, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  finished: boolean;
  /** Seconds from GO to the gong. */
  time: number;
  /** Furthest point reached, in world units. */
  best: number;
  /** Times a trap or a fall sent you back. */
  kos: number;
}

/** What a device sends about its ninja: [x, y, face, status, best, flags] (flags: 1 knocked out, 2 stunned). */
export type Snap = [number, number, number, Status, number, number];

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
  status: Status;
  best: number;
  flags: number;
  seen: boolean;
  run: number;
  air: boolean;
}

interface Star {
  x: number;
  y: number;
  vx: number;
  life: number;
  from: number;
  spin: number;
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

// ---- input ----

const keys = new Set<string>();
const touch = { left: false, right: false, jump: false, star: false };
let jumpEdge = false;
let starEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code) && !keys.has(e.code)) jumpEdge = true;
  if (['KeyF', 'KeyX', 'Enter', 'ShiftLeft', 'ShiftRight'].includes(e.code) && !keys.has(e.code)) starEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen buttons (hold to run, tap to jump or throw). */
export function bindTouch(left: HTMLElement, right: HTMLElement, jump: HTMLElement, star: HTMLElement) {
  const hold = (el: HTMLElement, k: keyof typeof touch) => {
    const on = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      if (k === 'jump' && !touch.jump) jumpEdge = true;
      if (k === 'star' && !touch.star) starEdge = true;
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
  hold(star, 'star');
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
  others: Racer[];
  /** Stars are only in races with friends. */
  stars: boolean;
  /** When you reach the gong or time runs out. */
  onOutcome: (o: Outcome) => void;
  /** When you throw a star (to tell the others). */
  onThrow?: (x: number, y: number, dir: number) => void;
}

export class Race {
  readonly level: Level;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  // your ninja
  x = 60;
  y = 160;
  vx = 0;
  vy = 0;
  face = 1;
  status: Status = 0;
  best = 0;
  kos = 0;
  private grounded = true;
  private airJumps = 1;
  private wall = 0;
  private kick = 0;
  private coyote = 0;
  private buffer = 0;
  private squash = 0;
  private run = 0;
  private finishTime = 0;
  /** Counting down while knocked out; back at the checkpoint when it hits 0. */
  ko = 0;
  private safe = 0;
  stun = 0;
  private cp = 0;
  starCool = 0;
  // the rest
  readonly others = new Map<number, Other>();
  private stars: Star[] = [];
  private parts: Particle[] = [];
  private camX = 0;
  private camY = 120;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private far: { x: number; w: number; h: number }[] = [];
  private mid: { x: number; w: number; h: number; win: number }[] = [];
  private skyStars: { x: number; y: number; s: number }[] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.level = buildLevel(o.seed);
    // line up across the start roof so nobody hides behind anyone
    const all = [o.me, ...o.others].sort((a, b) => a.id - b.id);
    const startX = (i: number) => 60 + (i % 8) * 28 - Math.min(7, all.length - 1) * 14 + 100;
    const slot = all.findIndex(r => r.id === o.me.id);
    this.x = startX(slot);
    this.y = this.level.buildings[0].h;
    this.camX = this.x;
    this.camY = this.y + 60;
    for (const r of o.others) {
      const x = startX(all.findIndex(a => a.id === r.id));
      this.others.set(r.id, { ...r, x, y: this.y, tx: x, ty: this.y, face: 1, status: 0, best: 0, flags: 0, seen: false, run: 0, air: false });
    }
    if (LEVEL.shadow) {
      const s = shadowAt(this.level, 0);
      this.others.set(SHADOW, { id: SHADOW, name: 'SHADOW', color: '#c04a6a', x: s.x, y: s.y, tx: s.x, ty: s.y, face: 1, status: 0, best: 0, flags: 0, seen: true, run: 0, air: false });
    }
    const br = rng(o.seed ^ 0x5bd1e995);
    for (let x = -600; x < FINISH * 0.5 + 1200; x += 30 + br() * 60) this.far.push({ x, w: 40 + br() * 70, h: 120 + br() * 260 });
    for (let x = -600; x < FINISH * 0.75 + 1200; x += 50 + br() * 80) this.mid.push({ x, w: 60 + br() * 90, h: 80 + br() * 220, win: Math.floor(br() * 1000) });
    for (let i = 0; i < 90; i++) this.skyStars.push({ x: br(), y: br(), s: br() });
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

  snapshot(): Snap {
    return [Math.round(this.x), Math.round(this.y), this.face, this.status, Math.round(this.best), (this.ko > 0 ? 1 : 0) | (this.stun > 0 ? 2 : 0)];
  }

  setOther(id: number, x: number, y: number, face: number, status: Status, best: number, flags = 0) {
    const p = this.others.get(id);
    if (!p) return;
    // a big jump (back to a checkpoint) snaps instead of sliding
    if (!p.seen || Math.abs(p.tx - x) > 300 || Math.abs(p.ty - y) > 300) {
      p.x = x;
      p.y = y;
    }
    p.air = Math.abs(y - p.ty) > 1;
    p.seen = true;
    if (!(p.flags & 1) && flags & 1) this.poof(p.x, p.y, p.color);
    p.tx = x;
    p.ty = y;
    p.face = face;
    p.flags = flags;
    if (p.status === 0 && status === 2) this.show(`${p.name} hit the gong! 🔔`);
    p.status = status;
    p.best = best;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  /** Someone else threw a star. */
  addStar(from: number, x: number, y: number, dir: number) {
    this.stars.push({ x, y, vx: dir * STAR_SPEED, life: STAR_LIFE, from, spin: 0 });
    sfx.whoosh();
  }

  show(text: string, time = 2.2) {
    this.banner = text;
    this.bannerT = time;
  }

  /** Place among everyone still in the race, by distance (finished first). */
  place(): number {
    const score = (s: Status, x: number, t: number) => (s === 2 ? 1e6 - t : s === 3 ? -1 : x);
    const mine = score(this.status, this.x, this.finishTime);
    let p = 1;
    for (const o of this.others.values()) {
      if (o.status === 3) continue;
      if (score(o.status, o.tx, 0) > mine && !(o.status === 2 && this.status === 2)) p++;
    }
    return p;
  }

  // ---- simulation ----

  private step(dt: number) {
    const prevT = this.t;
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.lastBeep) {
        this.lastBeep = n;
        sfx.beep(false);
      }
    } else if (prevT < 0) sfx.beep(true);

    this.moveStars(dt);

    // the Shadow runs the same race on every device
    const shade = this.others.get(SHADOW);
    if (shade && shade.status === 0 && this.t > 0) {
      const s = shadowAt(this.level, this.t);
      shade.tx = shade.best = s.x;
      shade.ty = s.y;
      shade.air = s.air;
      if (s.x >= FINISH) {
        shade.status = 2;
        sfx.gong(false);
        this.show('The Shadow hit the gong first!', 3);
        if (this.status === 0) {
          this.status = 1;
          this.o.onOutcome({ finished: false, time: this.t, best: this.best, kos: this.kos });
        }
      }
    }

    if (this.status !== 0 || this.t < 0) return;

    if (this.t >= TIME_LIMIT) {
      this.status = 1;
      sfx.gong(false);
      this.o.onOutcome({ finished: false, time: TIME_LIMIT, best: this.best, kos: this.kos });
      return;
    }

    this.safe = Math.max(0, this.safe - dt);
    this.starCool = Math.max(0, this.starCool - dt);
    if (this.ko > 0) {
      this.ko -= dt;
      if (this.ko <= 0) this.respawn();
      jumpEdge = starEdge = false;
      return;
    }
    this.stun = Math.max(0, this.stun - dt);
    this.kick = Math.max(0, this.kick - dt);

    // run (not while stunned, and not for a moment after a wall kick)
    const dir = this.stun > 0 ? 0 : dirHeld();
    if (dir && this.kick <= 0) this.face = dir;
    if (this.kick <= 0) {
      const target = dir * SPEED;
      this.vx += (target - this.vx) * Math.min(1, dt * (this.grounded ? 20 : 9));
    }

    // throw a star
    if (starEdge) {
      starEdge = false;
      if (this.o.stars && this.starCool <= 0 && this.stun <= 0) {
        this.starCool = STAR_COOLDOWN;
        const sx = this.x + this.face * 12,
          sy = this.y + NH * 0.6;
        this.stars.push({ x: sx, y: sy, vx: this.face * STAR_SPEED, life: STAR_LIFE, from: this.o.me.id, spin: 0 });
        this.o.onThrow?.(Math.round(sx), Math.round(sy), this.face);
        sfx.whoosh();
      }
    }

    // jump: from the roof (with a little grace), off a wall, or once in the air
    if (jumpEdge) {
      this.buffer = 0.13;
      jumpEdge = false;
    }
    this.buffer -= dt;
    this.coyote = this.grounded ? 0.1 : this.coyote - dt;
    if (this.buffer > 0 && this.stun <= 0) {
      if (this.coyote > 0) {
        this.vy = JUMP;
        this.grounded = false;
        this.coyote = 0;
        this.buffer = 0;
        sfx.jump();
      } else if (this.wall) {
        this.vy = WALL_JUMP;
        this.vx = -this.wall * SPEED * 1.1;
        this.face = -this.wall;
        this.kick = 0.2;
        this.airJumps = 1;
        this.buffer = 0;
        sfx.wallJump();
        this.dust(this.x + this.wall * HW, this.y + NH / 2, 8);
      } else if (this.airJumps > 0) {
        this.vy = AIR_JUMP;
        this.airJumps--;
        this.buffer = 0;
        sfx.airJump();
        for (let i = 0; i < 10; i++)
          this.parts.push({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 200, vy: -Math.random() * 120, life: 0.45, max: 0.45, color: '#ffffff', size: 3, grav: 0 });
      }
    }

    const g = this.vy > 0 && jumpHeld() ? G : G * 1.8;
    if (!this.grounded) this.vy = Math.max(-MAX_FALL, this.vy - g * dt);
    if (this.wall && this.vy < -WALL_SLIDE && dir === this.wall) this.vy = -WALL_SLIDE;

    // move sideways, stopping at walls
    const near = this.nearBuildings();
    let nx = this.x + this.vx * dt;
    for (const b of near) {
      if (this.y >= b.h - 0.5) continue;
      if (nx + HW > b.x && nx - HW < b.x + b.w) {
        if (this.x <= b.x + b.w / 2) nx = b.x - HW;
        else nx = b.x + b.w + HW;
        this.vx = 0;
      }
    }
    this.run += Math.abs(nx - this.x);
    this.x = nx;

    // move up and down, landing on roofs
    const prevY = this.y;
    let ny = this.y + this.vy * dt;
    let landed: Building | null = null;
    if (this.vy <= 0) {
      for (const b of near) {
        if (this.x + HW <= b.x || this.x - HW >= b.x + b.w) continue;
        if (prevY >= b.h - 0.5 && ny <= b.h) {
          if (!landed || b.h > landed.h) landed = b;
        }
      }
    }
    if (landed) {
      ny = landed.h;
      if (!this.grounded && this.vy < -300) {
        this.squash = 0.12;
        this.dust(this.x, ny, 6);
        sfx.land();
      }
      this.vy = 0;
      this.grounded = true;
      this.airJumps = 1;
    } else if (this.grounded) {
      this.grounded = false;
      this.coyote = 0.1;
    }
    this.y = ny;

    // touching a wall in the air?
    this.wall = 0;
    if (!this.grounded) {
      for (const b of near) {
        if (this.y >= b.h - 2 || this.y < FALL_Y) continue;
        if (Math.abs(this.x + HW - b.x) < 1.5) this.wall = 1;
        else if (Math.abs(this.x - HW - (b.x + b.w)) < 1.5) this.wall = -1;
      }
      if (this.wall) this.airJumps = Math.max(this.airJumps, 1);
    }

    // checkpoints
    const cps = this.level.checkpoints;
    while (this.cp + 1 < cps.length && this.x >= cps[this.cp + 1].x && this.grounded) {
      this.cp++;
      sfx.checkpoint();
      this.show('⛩️ Checkpoint!');
    }

    this.best = Math.max(this.best, Math.min(FINISH, this.x));

    // traps
    if (this.safe <= 0) {
      if (this.hitTrap()) return this.knockOut();
    }
    if (this.y < FALL_Y) return this.knockOut(true);

    // stars from friends
    for (const s of this.stars) {
      if (s.from === this.o.me.id || s.life <= 0) continue;
      if (Math.abs(s.x - this.x) < HW + 8 && s.y > this.y - 4 && s.y < this.y + NH + 4) {
        s.life = 0;
        if (this.safe > 0) continue;
        this.stun = STUN;
        this.vx = Math.sign(s.vx) * 160;
        this.vy = Math.max(this.vy, 220);
        this.grounded = false;
        this.shake = 0.25;
        sfx.hit();
        navigator.vibrate?.(80);
        this.show('⭐ Hit by a star!');
      }
    }

    // the gong
    if (this.x >= FINISH && this.y <= this.level.finishY + 200) {
      this.status = 2;
      this.finishTime = this.t;
      this.best = FINISH;
      sfx.gong(true);
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.firework(), i * 250);
      this.o.onOutcome({ finished: true, time: this.t, best: FINISH, kos: this.kos });
    }
  }

  private nearBuildings(): Building[] {
    return this.level.buildings.filter(b => b.x - 60 < this.x && b.x + b.w + 60 > this.x);
  }

  private hitTrap(): boolean {
    const l = this.x - HW + 2,
      r = this.x + HW - 2,
      bot = this.y,
      top = this.y + NH;
    for (const tr of this.level.traps) {
      if (Math.abs(tr.x - this.x) > 200) continue;
      if (tr.kind === 'spikes') {
        if (r > tr.x - tr.w / 2 + 3 && l < tr.x + tr.w / 2 - 3 && bot < tr.y + 12) return true;
      } else if (tr.kind === 'saw' || tr.kind === 'drone') {
        const [cx, cy] = sawAt(tr, this.t);
        const px = Math.max(l, Math.min(r, cx)),
          py = Math.max(bot, Math.min(top, cy));
        if (Math.hypot(px - cx, py - cy) < SAW_R - 2) return true;
      } else if (tr.kind === 'flame') {
        if (laserAt(tr, this.t) === 2 && r > tr.x - FLAME_W && l < tr.x + FLAME_W && bot < tr.y + FLAME_H) return true;
      } else if (laserAt(tr, this.t) === 2) {
        if (r > tr.x - 3 && l < tr.x + 3 && bot < tr.y + LASER_H && top > tr.y) return true;
      }
    }
    return false;
  }

  private knockOut(fell = false) {
    this.ko = KO_TIME;
    this.kos++;
    this.vx = this.vy = 0;
    this.stun = 0;
    this.shake = 0.4;
    navigator.vibrate?.(150);
    if (fell) sfx.fall();
    else {
      sfx.hit();
      this.poof(this.x, this.y, this.o.me.color);
    }
  }

  private respawn() {
    const c = this.level.checkpoints[this.cp];
    this.x = c.x;
    this.y = c.y;
    this.vx = this.vy = 0;
    this.grounded = true;
    this.airJumps = 1;
    this.safe = SAFE_TIME;
    this.poof(this.x, this.y, '#ffffff');
  }

  private moveStars(dt: number) {
    for (const s of this.stars) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.x += s.vx * dt;
      s.spin += dt * 20;
      // stars stick in walls
      for (const b of this.level.buildings)
        if (s.x > b.x && s.x < b.x + b.w && s.y < b.h) {
          s.life = 0;
          this.dust(s.x, s.y, 4);
        }
    }
    this.stars = this.stars.filter(s => s.life > 0);
  }

  private poof(x: number, y: number, color: string) {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 60 + Math.random() * 220;
      this.parts.push({ x, y: y + NH / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.7, max: 0.7, color: i % 3 ? '#d8d8e8' : color, size: 4 + Math.random() * 5, grav: -40 });
    }
  }

  private dust(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++)
      this.parts.push({ x, y, vx: (Math.random() - 0.5) * 140, vy: Math.random() * 70, life: 0.35, max: 0.35, color: '#b9b4c8', size: 3, grav: 200 });
  }

  private firework() {
    const x = FINISH - 200 + Math.random() * 400,
      y = this.level.finishY + 220 + Math.random() * 140;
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
      const ox = p.x;
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.run += Math.abs(p.x - ox);
    }
    for (const p of this.parts) {
      p.life -= dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    this.squash = Math.max(0, this.squash - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.bannerT -= dt;
  }

  /** Who the camera follows: you, or after you're done, the furthest ninja still running. */
  private focus(): { x: number; y: number; name?: string } {
    if (this.status === 0 || this.status === 2) return { x: this.x, y: this.y };
    let best: Other | null = null;
    for (const o of this.others.values()) if (o.status === 0 && o.seen && (!best || o.x > best.x)) best = o;
    return best ? { x: best.x, y: best.y, name: best.name } : { x: this.x, y: this.y };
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
    const scale = Math.min(ch / 410, cw / 410);
    const viewW = cw / scale,
      viewH = ch / scale;
    const f = this.focus();
    // look ahead in the direction of the course
    const wantX = f.x + viewW * 0.18;
    const wantY = Math.max(f.y + 70, FALL_Y + viewH * 0.42);
    this.camX += (wantX - this.camX) * 0.1;
    this.camY += (wantY - this.camY) * 0.08;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    const left = this.camX - viewW / 2,
      midY = this.camY;
    const sx = (x: number) => (x - left) * scale + shake;
    const sy = (y: number) => ch / 2 - (y - midY) * scale;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // night sky
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#0b0b26');
    sky.addColorStop(0.65, '#2a1a4e');
    sky.addColorStop(1, '#5a2a5a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#fff';
    for (const s of this.skyStars) {
      ctx.globalAlpha = 0.3 + s.s * 0.6;
      const x = (((s.x * cw * 1.3 - this.camX * 0.02 * scale) % (cw * 1.3)) + cw * 1.3) % (cw * 1.3);
      ctx.fillRect(x, s.y * ch * 0.6, 1 + s.s, 1 + s.s);
    }
    ctx.globalAlpha = 1;
    // the moon
    const mx = cw * 0.78,
      my = ch * 0.2,
      mr = Math.min(cw, ch) * 0.09;
    ctx.fillStyle = 'rgba(255,240,200,0.12)';
    ctx.beginPath();
    ctx.arc(mx, my, mr * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,180,140,0.35)';
    for (const [dx, dy, rr] of [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.1, -0.35, 0.1]])
      ctx.beginPath(), ctx.arc(mx + dx * mr, my + dy * mr, rr * mr, 0, Math.PI * 2), ctx.fill();

    // far skyline, then nearer buildings with lit windows
    const base = sy(FALL_Y - 40);
    ctx.fillStyle = '#1c1638';
    for (const b of this.far) {
      const x = (b.x - this.camX * 0.5) * scale + cw / 2;
      if (x > cw || x + b.w * scale < 0) continue;
      ctx.fillRect(x, base - (b.h + 100) * scale * 0.9 + (this.camY - 200) * scale * 0.4, b.w * scale, ch * 2);
    }
    for (const b of this.mid) {
      const x = (b.x - this.camX * 0.75) * scale + cw / 2;
      if (x > cw || x + b.w * scale < 0) continue;
      const top = base - b.h * scale + (this.camY - 200) * scale * 0.2;
      ctx.fillStyle = '#251c46';
      ctx.fillRect(x, top, b.w * scale, ch * 2);
      ctx.fillStyle = 'rgba(255,214,120,0.35)';
      let k = b.win;
      for (let wy = top + 10 * scale; wy < ch; wy += 22 * scale)
        for (let wx = x + 8 * scale; wx < x + b.w * scale - 12 * scale; wx += 18 * scale) {
          k = (k * 1103515245 + 12345) & 0x7fffffff;
          if (k % 5 === 0) ctx.fillRect(wx, wy, 8 * scale, 10 * scale);
        }
    }

    // the street far below
    ctx.fillStyle = '#0a0814';
    ctx.fillRect(0, sy(FALL_Y - 10), cw, ch);

    // rooftops
    const lo = left - 50,
      hi = left + viewW + 50;
    for (const b of this.level.buildings) {
      if (b.x > hi || b.x + b.w < lo) continue;
      this.drawBuilding(b, sx(b.x), sy(b.h), b.w * scale, scale, ch);
    }

    // checkpoints (torii gates)
    this.level.checkpoints.forEach((cp, i) => {
      if (i === 0 || cp.x < lo || cp.x > hi) return;
      drawTorii(ctx, sx(cp.x), sy(cp.y), scale, i <= this.cp);
    });

    // the finish gong
    if (FINISH > lo && FINISH < hi + 100) this.drawGong(sx(FINISH), sy(this.level.finishY), scale);

    // traps
    for (const tr of this.level.traps) {
      if (tr.x < lo - 100 || tr.x > hi + 100) continue;
      if (tr.kind === 'spikes') drawSpikes(ctx, sx(tr.x - tr.w / 2), sy(tr.y), tr.w * scale, scale);
      else if (tr.kind === 'drone') {
        const [cx, cy] = sawAt(tr, this.t);
        drawDrone(ctx, sx(cx), sy(cy), scale, this.t);
      } else if (tr.kind === 'flame') drawFlame(ctx, sx(tr.x), sy(tr.y), scale, laserAt(tr, this.t), this.t);
      else if (tr.kind === 'saw') {
        const [cx, cy] = sawAt(tr, this.t);
        if (tr.dir) {
          ctx.strokeStyle = '#5a5470';
          ctx.lineWidth = 3 * scale;
          ctx.beginPath();
          ctx.moveTo(sx(tr.x), sy(tr.y));
          ctx.lineTo(sx(tr.x), sy(tr.y + SAW_R * 2 + 6 + tr.w + 8));
          ctx.stroke();
        } else {
          ctx.fillStyle = '#3a3450';
          ctx.fillRect(sx(tr.x - tr.w - SAW_R), sy(tr.y) - 3 * scale, (tr.w + SAW_R) * 2 * scale, 3 * scale);
        }
        drawSaw(ctx, sx(cx), sy(cy), scale, this.t);
      } else this.drawLaser(sx(tr.x), sy(tr.y), scale, laserAt(tr, this.t));
    }

    // stars in the air
    for (const s of this.stars) drawStar(ctx, sx(s.x), sy(s.y), scale, s.spin);

    // others, then you on top
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen || o.flags & 1) continue;
      this.drawNinja(sx(o.x), sy(o.y), scale, o.color, o.face, o.name, false, o.run, o.air, (o.flags & 2) !== 0, 1);
    }
    if (this.ko <= 0 && this.status !== 1) {
      const blink = this.safe > 0 && Math.floor(this.safe * 10) % 2 === 0 ? 0.4 : 1;
      this.drawNinja(sx(this.x), sy(this.y), scale, this.o.me.color, this.face, this.o.me.name, true, this.run, !this.grounded, this.stun > 0, blink);
    }

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(sx(p.x) - (p.size * scale) / 2, sy(p.y) - (p.size * scale) / 2, p.size * scale, p.size * scale);
    }
    ctx.globalAlpha = 1;

    weather(ctx, cw, ch, performance.now() / 1000, LEVEL.mood, this.camX * scale, 0.45);

    // off-screen friends: an arrow at the left or right edge
    ctx.font = `bold ${Math.round(11 * Math.max(1, scale * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (const o of this.others.values()) {
      if (o.status !== 0 || !o.seen) continue;
      const x = sx(o.x);
      if (x > 0 && x < cw) continue;
      const ahead = x >= cw;
      const ex = ahead ? cw - 14 : 14,
        ey = Math.max(110, Math.min(ch - 140, sy(o.y + 20)));
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.moveTo(ex + (ahead ? 10 : -10), ey);
      ctx.lineTo(ex + (ahead ? -4 : 4), ey - 8);
      ctx.lineTo(ex + (ahead ? -4 : 4), ey + 8);
      ctx.fill();
      ctx.textAlign = ahead ? 'right' : 'left';
      ctx.fillText(o.name, ahead ? ex - 6 : ex + 6, ey - 12);
    }

    this.drawRaceBar(cw);

    // countdown
    ctx.textAlign = 'center';
    if (this.t < 0.8) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'GO!';
      const frac = this.t < 0 ? -this.t - Math.floor(-this.t) : 1 - this.t / 0.8;
      ctx.font = `900 ${Math.round(Math.min(cw, 500) * (this.t < 0 ? 0.28 : 0.2) * (0.8 + frac * 0.3))}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(10,0,30,0.85)';
      ctx.fillStyle = this.t < 0 ? '#ffe066' : '#ff4f6a';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      ctx.strokeText(text, cw / 2, ch * 0.42);
      ctx.fillText(text, cw / 2, ch * 0.42);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.045))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText('Run across the rooftops to the gong! →', cw / 2, ch * 0.42 + 48);
      }
    }

    // banner
    let banner = this.bannerT > 0 ? this.banner : '';
    if (!banner && this.status !== 0 && f.name) banner = `Watching ${f.name}`;
    if (this.ko > 0) banner = '💥 Ouch! Back to the checkpoint…';
    if (banner) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(banner).width + 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, cw / 2 - w / 2, 84, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(banner, cw / 2, 107);
    }
  }

  private drawBuilding(b: Building, x: number, y: number, w: number, s: number, ch: number) {
    const ctx = this.ctx;
    const palettes: [string, string, string][] = [
      ['#3b3352', '#4f4570', '#2a2440'],
      ['#47314a', '#644868', '#30202f'],
      ['#2f3d55', '#46597a', '#212b3d'],
      ['#4a3a36', '#6a544c', '#332824'],
    ];
    const [wall, lip, dark] = palettes[b.look % palettes.length];
    ctx.fillStyle = wall;
    ctx.fillRect(x, y, w, ch - y + 10);
    // windows, some lit
    let k = b.look * 7919 + 17;
    const ww = 12 * s,
      wh = 16 * s;
    for (let wy = y + 26 * s; wy < ch; wy += 34 * s)
      for (let wx = x + 14 * s; wx < x + w - 24 * s; wx += 30 * s) {
        k = (k * 1103515245 + 12345) & 0x7fffffff;
        ctx.fillStyle = k % 4 === 0 ? '#ffd77a' : dark;
        ctx.fillRect(wx, wy, ww, wh);
      }
    // roof lip
    ctx.fillStyle = lip;
    ctx.fillRect(x - 4 * s, y - 2 * s, w + 8 * s, 8 * s);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x - 4 * s, y - 2 * s, w + 8 * s, 2 * s);
    // something on the roof: a water tower, an air vent or an antenna
    if (w > 160 * s) {
      const kind = b.look % 3;
      const rx = x + w - 60 * s;
      if (kind === 0) {
        ctx.fillStyle = '#5a3f2c';
        ctx.fillRect(rx, y - 20 * s, 3 * s, 20 * s);
        ctx.fillRect(rx + 27 * s, y - 20 * s, 3 * s, 20 * s);
        ctx.fillStyle = '#7a5638';
        ctx.fillRect(rx - 2 * s, y - 52 * s, 34 * s, 34 * s);
        ctx.beginPath();
        ctx.moveTo(rx - 5 * s, y - 52 * s);
        ctx.lineTo(rx + 15 * s, y - 66 * s);
        ctx.lineTo(rx + 35 * s, y - 52 * s);
        ctx.fill();
      } else if (kind === 1) {
        ctx.fillStyle = '#6b6880';
        ctx.fillRect(rx, y - 16 * s, 30 * s, 16 * s);
        ctx.strokeStyle = '#4a475c';
        ctx.lineWidth = 1.5 * s;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(rx + i * 7.5 * s, y - 14 * s);
          ctx.lineTo(rx + i * 7.5 * s, y - 2 * s);
          ctx.stroke();
        }
      } else {
        ctx.strokeStyle = '#7a7690';
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.moveTo(rx + 10 * s, y);
        ctx.lineTo(rx + 10 * s, y - 60 * s);
        ctx.moveTo(rx + 2 * s, y - 44 * s);
        ctx.lineTo(rx + 18 * s, y - 44 * s);
        ctx.stroke();
        ctx.fillStyle = Math.floor(performance.now() / 600) % 2 ? '#ff4040' : '#601818';
        ctx.beginPath();
        ctx.arc(rx + 10 * s, y - 62 * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawLaser(x: number, y: number, s: number, state: 0 | 1 | 2) {
    const ctx = this.ctx;
    const top = y - LASER_H * s;
    // the two emitters
    ctx.fillStyle = '#5a5470';
    ctx.fillRect(x - 7 * s, y - 8 * s, 14 * s, 8 * s);
    ctx.fillRect(x - 7 * s, top, 14 * s, 8 * s);
    ctx.fillStyle = state === 0 ? '#5a2030' : '#ff3050';
    ctx.fillRect(x - 3 * s, y - 10 * s, 6 * s, 3 * s);
    ctx.fillRect(x - 3 * s, top + 7 * s, 6 * s, 3 * s);
    if (state === 2) {
      ctx.fillStyle = 'rgba(255,40,80,0.3)';
      ctx.fillRect(x - 7 * s, top + 8 * s, 14 * s, LASER_H * s - 16 * s);
      ctx.fillStyle = '#ff5070';
      ctx.fillRect(x - 2 * s, top + 8 * s, 4 * s, LASER_H * s - 16 * s);
      ctx.fillStyle = '#ffe0e6';
      ctx.fillRect(x - 0.75 * s, top + 8 * s, 1.5 * s, LASER_H * s - 16 * s);
    } else {
      ctx.fillStyle = state === 1 && Math.floor(performance.now() / 80) % 2 ? 'rgba(255,60,90,0.5)' : 'rgba(255,60,90,0.12)';
      ctx.fillRect(x - 1 * s, top + 8 * s, 2 * s, LASER_H * s - 16 * s);
    }
  }

  private drawGong(x: number, y: number, s: number) {
    const ctx = this.ctx;
    // a frame with a big gold gong
    ctx.fillStyle = '#b8262e';
    ctx.fillRect(x - 46 * s, y - 120 * s, 8 * s, 120 * s);
    ctx.fillRect(x + 38 * s, y - 120 * s, 8 * s, 120 * s);
    ctx.fillStyle = '#1a1020';
    ctx.fillRect(x - 56 * s, y - 128 * s, 112 * s, 10 * s);
    const swing = this.status === 2 ? Math.sin(performance.now() / 90) * 3 * s : 0;
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(x - 14 * s, y - 118 * s);
    ctx.lineTo(x - 10 * s + swing, y - 98 * s);
    ctx.moveTo(x + 14 * s, y - 118 * s);
    ctx.lineTo(x + 10 * s + swing, y - 98 * s);
    ctx.stroke();
    const g = ctx.createRadialGradient(x + swing - 8 * s, y - 72 * s, 4 * s, x + swing, y - 66 * s, 32 * s);
    g.addColorStop(0, '#fff3a0');
    g.addColorStop(0.5, '#f0b830');
    g.addColorStop(1, '#a8701a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x + swing, y - 66 * s, 32 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a12';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.arc(x + swing, y - 66 * s, 20 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.round(14 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, y - 134 * s);
  }

  private drawNinja(x: number, y: number, s: number, color: string, face: number, name: string, me: boolean, run: number, air: boolean, dizzy: boolean, alpha: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    const sq = me ? this.squash : 0;
    ctx.scale(face * s * (1 + sq), s * (1 - sq));
    const suit = '#1b1b2a';
    // legs
    const ph = run / 9;
    const swing = air ? 0.6 : Math.sin(ph) * 0.9;
    ctx.strokeStyle = suit;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    for (const k of [1, -1]) {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(Math.sin(swing * k) * 10, -14 + Math.cos(swing * k) * 13);
      ctx.stroke();
    }
    // body
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.roundRect(-8, -28, 16, 16, 5);
    ctx.fill();
    // belt
    ctx.fillStyle = color;
    ctx.fillRect(-8, -16, 16, 3);
    // arms
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(-Math.sin(swing) * 9 - 3, -16);
    ctx.moveTo(0, -24);
    ctx.lineTo(Math.sin(swing) * 9 + 4, -17);
    ctx.stroke();
    // head
    ctx.fillStyle = suit;
    ctx.beginPath();
    ctx.arc(0, -36, 9, 0, Math.PI * 2);
    ctx.fill();
    // eye slit
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.roundRect(-1, -39, 10, 5, 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(4, -38, 2, 3);
    // headband with tails flapping behind
    ctx.fillStyle = color;
    ctx.fillRect(-9, -44, 18, 3.5);
    const flap = Math.sin(performance.now() / 90 + run / 20) * 3;
    ctx.beginPath();
    ctx.moveTo(-8, -43);
    ctx.lineTo(-20, -46 + flap);
    ctx.lineTo(-19, -41 + flap);
    ctx.closePath();
    ctx.moveTo(-8, -42);
    ctx.lineTo(-18, -38 - flap);
    ctx.lineTo(-16, -35 - flap);
    ctx.closePath();
    ctx.fill();
    if (dizzy) {
      ctx.fillStyle = '#ffe066';
      ctx.font = 'bold 10px system-ui';
      ctx.fillText('★', Math.sin(performance.now() / 120) * 10 - 4, -52);
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const label = me ? 'YOU' : name;
    ctx.strokeText(label, x, y - 58 * s);
    ctx.fillStyle = me ? '#fff' : color;
    ctx.fillText(label, x, y - 58 * s);
    ctx.restore();
  }

  /** A bar under the top bar: start to gong, a dot per ninja. */
  private drawRaceBar(cw: number) {
    const ctx = this.ctx;
    const l = 30,
      r = cw - 40,
      y = 66;
    const bx = (x: number) => l + (Math.max(0, Math.min(FINISH, x)) / FINISH) * (r - l);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, l - 6, y - 4, r - l + 12, 8, 4);
    ctx.fill();
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('🔔', r + 18, y + 5);
    const dot = (x: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx(x), y, big ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && o.status !== 3) dot(o.status === 2 ? FINISH : o.tx, o.color, false);
    dot(this.status === 2 ? FINISH : this.x, this.o.me.color, true);
  }
}

function drawSpikes(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, s: number) {
  const n = Math.max(2, Math.round(w / (9 * s)));
  const step = w / n;
  ctx.fillStyle = '#c8cbe0';
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    ctx.moveTo(x + i * step, y);
    ctx.lineTo(x + i * step + step / 2, y - 14 * s);
    ctx.lineTo(x + (i + 1) * step, y);
  }
  ctx.fill();
  ctx.fillStyle = '#7a7d96';
  ctx.fillRect(x, y - 2 * s, w, 3 * s);
}

function drawSaw(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 12);
  const r = SAW_R * s;
  ctx.fillStyle = '#d8dbe8';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + 0.26) * r * 0.75, Math.sin(a + 0.26) * r * 0.75);
  }
  ctx.fill();
  ctx.fillStyle = '#8a8da8';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c0283c';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, spin: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = '#e8eaf6';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.lineTo(Math.cos(a) * 9 * s, Math.sin(a) * 9 * s);
    ctx.lineTo(Math.cos(a + Math.PI / 4) * 3 * s, Math.sin(a + Math.PI / 4) * 3 * s);
  }
  ctx.fill();
  ctx.fillStyle = '#333';
  ctx.beginPath();
  ctx.arc(0, 0, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTorii(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, lit: boolean) {
  ctx.fillStyle = lit ? '#e8362e' : '#7a2a30';
  ctx.fillRect(x - 22 * s, y - 56 * s, 5 * s, 56 * s);
  ctx.fillRect(x + 17 * s, y - 56 * s, 5 * s, 56 * s);
  ctx.fillRect(x - 26 * s, y - 46 * s, 52 * s, 4 * s);
  ctx.fillStyle = lit ? '#1a1020' : '#2a2030';
  ctx.beginPath();
  ctx.moveTo(x - 32 * s, y - 60 * s);
  ctx.lineTo(x + 32 * s, y - 60 * s);
  ctx.lineTo(x + 28 * s, y - 54 * s);
  ctx.lineTo(x - 28 * s, y - 54 * s);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

/** A steel vent that shoots fire. state: 0 off, 1 about to fire, 2 on. */
function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, state: 0 | 1 | 2, now: number) {
  if (state === 2) {
    glow(ctx, x, y - FLAME_H * 0.5 * s, FLAME_H * s, '#ff7a20', 0.6);
    for (let i = 0; i < 6; i++) fire(ctx, x + Math.sin(now * 13 + i * 2) * 2 * s, y - (10 + i * 15) * s, (19 - i * 1.6) * s, now * 1.4 + i);
  } else if (state === 1) fire(ctx, x, y - 10 * s, (8 + Math.sin(now * 30) * 2) * s, now);
  ctx.fillStyle = '#6d6460';
  ctx.beginPath();
  ctx.roundRect(x - 13 * s, y - 9 * s, 26 * s, 9 * s, 2 * s);
  ctx.fill();
  ctx.fillStyle = '#120c0a';
  ctx.fillRect(x - 8 * s, y - 8 * s, 16 * s, 3 * s);
}

/** A patrol drone: a round steel body, two spinning rotors and a red eye. */
function drawDrone(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, now: number) {
  glow(ctx, x, y, 34 * s, '#ff3020', 0.35 + 0.2 * Math.sin(now * 8));
  ctx.strokeStyle = '#2a2c30';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(x - 20 * s, y - 11 * s);
  ctx.lineTo(x + 20 * s, y - 11 * s);
  ctx.stroke();
  ctx.fillStyle = 'rgba(210,216,224,0.4)';
  for (const d of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + d * 20 * s, y - 14 * s, (6 + 7 * Math.abs(Math.sin(now * 40 + d))) * s, 2 * s, 0, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#565c66';
  ctx.beginPath();
  ctx.arc(x, y, 14 * s, 0, 7);
  ctx.fill();
  ctx.strokeStyle = '#1d2026';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  ctx.fillStyle = '#ff4030';
  ctx.beginPath();
  ctx.arc(x - 3 * s, y + 1 * s, 4 * s, 0, 7);
  ctx.fill();
}
