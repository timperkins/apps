import { write } from '../../../shared/icons';
import { ARENA, ROUND, Track, CRUSHED, type Car } from './track';
import { weather } from '../../../shared/levels';
import { engine, sfx } from './audio';
import { blend, boulder, coin, fillOf, finish, fire, glass, glow, paint, puff, shadow, solid, tire, tube } from '../../../shared/real';

// One round: your truck (a little physics body on two big springy wheels), everyone else's trucks
// as their devices report them, and the arena track full of cars to crush.

const COUNTDOWN = 3;
const STEP = 1 / 240;
const G = 1150;
const K = 420; // wheel spring
const C = 26; // wheel damping
const INERTIA = 1500;
const WHEELS = [
  [-36, -22],
  [38, -22],
] as const;
/** Points on the cab and body that mean a crash if they hit the ground. */
const HEAD = [
  [-40, 24],
  [-12, 40],
  [16, 40],
  [34, 26],
] as const;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** Upgrade levels, 0 to 5 each. */
export interface Upgrades {
  engine: number;
  tires: number;
  nitro: number;
  smash: number;
}

/** 0 driving, 1 round over, 3 left the round. */
export type Status = 0 | 1 | 3;

export interface Outcome {
  score: number;
  cars: number;
  flips: number;
  /** How far you drove, in world units. */
  dist: number;
}

/** What each device sends about its truck: x, y, angle, score, status. */
export type Snap = [number, number, number, number, Status];

interface Other extends Racer {
  x: number;
  y: number;
  a: number;
  tx: number;
  ty: number;
  ta: number;
  score: number;
  status: Status;
  seen: boolean;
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

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  big: boolean;
}

// ---- input ----

const keys = new Set<string>();
const touch = { gas: false, brake: false, nitro: false };
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen pedals (hold them down). */
export function bindTouch(brake: HTMLElement, nitro: HTMLElement, gas: HTMLElement) {
  const hold = (el: HTMLElement, k: keyof typeof touch) => {
    const on = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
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
  hold(brake, 'brake');
  hold(nitro, 'nitro');
  hold(gas, 'gas');
}

const gasHeld = () => keys.has('ArrowRight') || keys.has('KeyD') || touch.gas;
const brakeHeld = () => keys.has('ArrowLeft') || keys.has('KeyA') || touch.brake;
const nitroHeld = () => keys.has('Space') || keys.has('ArrowUp') || keys.has('KeyW') || keys.has('ShiftLeft') || touch.nitro;

/** For automated playtests: pretend a pedal is held. */
export const testInput = { gas: false, brake: false, nitro: false };

// ---- the round ----

export interface RoundOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Racer;
  others: Racer[];
  up: Upgrades;
  onOutcome: (o: Outcome) => void;
}

export class Round {
  readonly track: Track;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  // your truck
  x = 60;
  y = 45;
  vx = 0;
  vy = 0;
  a = 0;
  w = 0;
  status: Status = 0;
  score = 0;
  cars = 0;
  flips = 0;
  crashes = 0;
  nitro: number;
  readonly nitroMax: number;
  private readonly r: number;
  private readonly vmax: number;
  private readonly accel: number;
  private readonly smashMul: number;
  private contact = [false, false];
  private airT = 0;
  private airRot = 0;
  private crashT = 0;
  private safeX = 60;
  private combo = 0;
  private comboT = 0;
  private boosting = false;
  private spin = 0;
  private lastBeep = 99;
  private shake = 0;
  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private others = new Map<number, Other>();
  private parts: Particle[] = [];
  private pops: Popup[] = [];
  private banner = '';
  private bannerT = 0;
  private done = false;

  constructor(private o: RoundOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.track = new Track(o.seed);
    this.track.ensure(2000);
    const u = o.up;
    this.r = 21 + u.tires * 2;
    this.vmax = 600 + u.engine * 70;
    this.accel = 1250 + u.engine * 130;
    this.nitroMax = 1.6 + u.nitro * 0.7;
    this.nitro = this.nitroMax;
    this.smashMul = 1 + u.smash * 0.25;
    this.y = this.track.ground(this.x) + this.r + 22;
    for (const r of o.others)
      this.others.set(r.id, { ...r, x: 60, y: this.y, a: 0, tx: 60, ty: this.y, ta: 0, score: 0, status: 0, seen: false, spin: 0 });
    this.camX = this.x;
    this.camY = this.y;
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    engine(false);
  }

  snapshot(): Snap {
    return [Math.round(this.x), Math.round(this.y), Math.round(this.a * 100) / 100, this.score, this.status];
  }

  setOther(id: number, x: number, y: number, a: number, score: number, status: Status) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen) {
      p.x = x;
      p.y = y;
      p.a = a;
      p.seen = true;
    }
    p.tx = x;
    p.ty = y;
    p.ta = a;
    p.score = score;
    p.status = status;
  }

  dropOther(id: number) {
    this.others.delete(id);
  }

  /** 1 = first, by score. */
  place(): number {
    let n = 1;
    for (const p of this.others.values()) if (p.status !== 3 && p.score > this.score) n++;
    return n;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  // ---- physics ----

  private wheelPos(i: number) {
    const [lx, ly] = WHEELS[i];
    const c = Math.cos(this.a),
      s = Math.sin(this.a);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }

  private local(lx: number, ly: number) {
    const c = Math.cos(this.a),
      s = Math.sin(this.a);
    return { x: this.x + lx * c - ly * s, y: this.y + lx * s + ly * c };
  }

  /** The deepest point where the wheel circle dips into the ground (or a car). */
  private probe(wx: number, wy: number) {
    const r = this.r;
    let best = -Infinity,
      bx = wx,
      by = 0,
      car: Car | null = null;
    for (let i = -6; i <= 6; i++) {
      const dx = (i / 6) * r * 0.98;
      const s = this.track.surface(wx + dx);
      const pen = s.y - (wy - Math.sqrt(r * r - dx * dx));
      if (pen > best) {
        best = pen;
        bx = wx + dx;
        by = s.y;
        car = s.car && s.y > this.track.ground(wx + dx) + 1 ? s.car : null;
      }
    }
    let nx = wx - bx,
      ny = wy - by;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    if (ny < 0.2) {
      // pushed from the side by a car's edge: never pull the wheel down
      ny = 0.2;
      const l = Math.hypot(nx, ny);
      nx /= l;
      ny /= l;
    }
    return { pen: best, nx, ny, car };
  }

  private step(dt: number) {
    if (this.t < 0) return;
    const tr = this.track;
    tr.ensure(this.x + 3000);
    const driving = this.status === 0 && this.crashT <= 0;
    const gas = driving && (gasHeld() || testInput.gas);
    const brake = driving && (brakeHeld() || testInput.brake);
    const wantNitro = driving && (nitroHeld() || testInput.nitro);

    if (this.crashT > 0) {
      this.crashT -= dt;
      this.vx *= 1 - 2 * dt;
      if (this.crashT <= 0) this.respawn();
    }

    this.boosting = wantNitro && this.nitro > 0;
    if (this.boosting) this.nitro = Math.max(0, this.nitro - dt);

    this.vy -= G * ARENA.gravity * dt;
    let fx = 0,
      fy = 0,
      tq = 0;
    let touching = 0;
    for (let i = 0; i < 2; i++) {
      const wp = this.wheelPos(i);
      const pr = this.probe(wp.x, wp.y);
      this.contact[i] = pr.pen > 0;
      if (pr.pen <= 0) continue;
      touching++;
      const rx = wp.x - this.x,
        ry = wp.y - this.y;
      const vpx = this.vx - this.w * ry,
        vpy = this.vy + this.w * rx;
      const vn = vpx * pr.nx + vpy * pr.ny;
      // hard stop: a wheel can only sink so far into the dirt
      const hard = this.r * 0.45;
      if (pr.pen > hard) {
        const d = pr.pen - hard;
        this.x += pr.nx * d;
        this.y += pr.ny * d;
        if (vn < 0) {
          this.vx -= vn * pr.nx * 0.85;
          this.vy -= vn * pr.ny * 0.85;
        }
      }
      const fn = Math.max(0, K * pr.pen - C * vn);
      const tx = pr.ny,
        ty = -pr.nx;
      const vt = vpx * tx + vpy * ty;
      let fd = -vt * 0.1; // rolling resistance
      const top = this.vmax + (this.boosting ? 260 : 0);
      if (gas) fd += (this.accel / 2) * Math.max(0, 1 - (Math.max(0, vt) / top) ** 2);
      if (this.boosting) fd += 380;
      if (brake) fd += vt > 30 ? -700 : -(this.accel / 2) * 0.5 * Math.max(0, 1 + vt / 160);
      const fxi = pr.nx * fn + tx * fd,
        fyi = pr.ny * fn + ty * fd;
      fx += fxi;
      fy += fyi;
      // the push of the ground tilts the truck; the engine only a little (a wheelie, not a flip)
      tq += rx * (pr.ny * fn) - ry * (pr.nx * fn) + (rx * ty * fd - ry * tx * fd) * 0.15;
      if (pr.car && !pr.car.crushed && vn < 40) this.crush(pr.car);
    }
    this.vx += fx * dt;
    this.vy += fy * dt;
    this.w += (tq / INERTIA) * dt;
    if (touching) {
      this.w *= 1 - 2.5 * dt;
      // on the ground, the truck leans back onto its wheels instead of tipping over (unless it's really upside down)
      const gl = tr.ground(this.x - 40),
        gr = tr.ground(this.x + 40);
      const rel = Math.atan2(Math.sin(this.a - Math.atan2(gr - gl, 80)), Math.cos(this.a - Math.atan2(gr - gl, 80)));
      if (Math.abs(rel) < 1.7 && this.crashT <= 0) this.w += (-rel * 16 - this.w * 3) * dt;
    }
    else {
      // in the air: gas tips you back, brake tips you forward
      if (gas) this.w += 15 * dt;
      if (brake) this.w -= 15 * dt;
      if (!gas && !brake && this.crashT <= 0) {
        // no pedal: the truck slowly levels itself out, so a ramp doesn't end on your roof
        const tilt = Math.atan2(Math.sin(this.a), Math.cos(this.a));
        this.w += (-tilt * 7 - this.w * 2.2) * dt;
      }
      this.w *= 1 - 0.4 * dt;
      this.w = Math.max(-8, Math.min(8, this.w));
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.a += this.w * dt;
    this.spin += (this.vx * dt) / this.r;

    // airtime, flips and landings
    if (!touching) {
      this.airT += dt;
      this.airRot += this.w * dt;
    } else {
      if (this.airT > 0.35 && this.crashT <= 0) this.landed();
      this.airT = 0;
      this.airRot = 0;
    }

    // crashing: the cab hits the ground
    if (this.crashT <= 0 && this.status === 0) {
      for (const [lx, ly] of HEAD) {
        const p = this.local(lx, ly);
        if (p.y < tr.surface(p.x).y - 2) {
          this.crash();
          break;
        }
      }
      // stuck on your back
      if (this.crashT <= 0 && Math.cos(this.a) < -0.2 && touching === 0 && this.speed < 30) this.crash();
    }
    if (touching === 2 && Math.cos(this.a) > 0.7 && this.crashT <= 0) this.safeX = this.x;

    // coins
    for (const c of tr.coins) {
      if (c.taken || Math.abs(c.x - this.x) > 60) continue;
      if (Math.hypot(c.x - this.x, c.y - this.y) < 48) {
        c.taken = true;
        this.addScore(5, c.x, c.y, '+5', '#ffd84a', false);
        sfx.coin();
      }
    }

    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    this.vx = Math.max(-300, Math.min(1100, this.vx));
  }

  private crush(car: Car) {
    car.crushed = true;
    car.ct = 0;
    this.combo++;
    this.comboT = 1.6;
    this.cars++;
    const base = car.kind === 'tanker' ? 60 : car.kind === 'bus' ? 30 : car.kind === 'van' ? 15 : 10;
    const pts = Math.round(base * this.smashMul * (1 + Math.min(this.combo - 1, 9) * 0.2));
    const cx = car.x + car.w / 2;
    this.addScore(pts, cx, car.y + car.h + 30, this.combo > 1 ? `+${pts}  x${this.combo} COMBO` : `+${pts} CRUSH!`, '#ffffff', this.combo >= 4);
    this.nitro = Math.min(this.nitroMax, this.nitro + 0.25);
    // squash the truck down a touch and keep it rolling
    this.vy = Math.min(this.vy, 80);
    this.vx *= 0.985;
    this.shake = Math.max(this.shake, car.kind === 'bus' ? 9 : 5);
    if (car.kind === 'tanker') this.blast(car);
    sfx.crush(car.kind === 'bus' || car.kind === 'tanker');
    sfx.glass();
    for (let i = 0; i < 14; i++)
      this.parts.push({
        x: car.x + Math.random() * car.w,
        y: car.y + car.h * CRUSHED + 4,
        vx: (Math.random() - 0.3) * 260,
        vy: 150 + Math.random() * 260,
        life: 0.8,
        max: 0.8,
        color: Math.random() < 0.5 ? '#bfe6ff' : car.color,
        size: 3 + Math.random() * 4,
        grav: 900,
      });
  }

  /** A fuel tanker goes up in a ball of fire, and you with it. */
  private blast(car: Car) {
    this.vy = 640;
    this.w *= 0.4;
    this.shake = 16;
    this.nitro = this.nitroMax;
    this.say('KABOOM! 🔥');
    sfx.crash();
    for (let i = 0; i < 46; i++)
      this.parts.push({
        x: car.x + Math.random() * car.w,
        y: car.y + Math.random() * 40,
        vx: (Math.random() - 0.5) * 620,
        vy: 80 + Math.random() * 520,
        life: 0.7 + Math.random() * 0.8,
        max: 1.5,
        color: ['#ff8a1a', '#ffd23f', '#e8420f', '#4a4440', '#2c2826'][i % 5],
        size: 10 + Math.random() * 16,
        grav: 260,
      });
  }

  private landed() {
    const rot = Math.abs(this.airRot);
    const n = Math.floor((rot + 1.2) / (Math.PI * 2));
    sfx.land();
    this.shake = Math.max(this.shake, 3);
    this.dust(this.x, this.y - this.r - 18, 10);
    if (n > 0) {
      const back = this.airRot > 0;
      const pts = 50 * n * n;
      this.flips += n;
      this.addScore(pts, this.x, this.y + 70, `${n > 1 ? n + 'x ' : ''}${back ? 'BACKFLIP' : 'FRONTFLIP'}! +${pts}`, '#7dff7a', true);
      sfx.flip();
    } else if (this.airT > 1.1) {
      const pts = Math.round(this.airT * 10);
      this.addScore(pts, this.x, this.y + 70, `BIG AIR +${pts}`, '#7fd4ff', false);
    }
  }

  private crash() {
    this.crashT = 1.4;
    this.crashes++;
    this.combo = 0;
    this.shake = 12;
    this.say('CRASH! 💥');
    sfx.crash();
    for (let i = 0; i < 30; i++)
      this.parts.push({
        x: this.x + (Math.random() - 0.5) * 60,
        y: this.y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 400,
        vy: Math.random() * 400,
        life: 1.1,
        max: 1.1,
        color: ['#ff8a1a', '#ffd23f', '#555', '#333', this.o.me.color][i % 5],
        size: 4 + Math.random() * 7,
        grav: 500,
      });
  }

  private respawn() {
    // back on your wheels where you crashed, moved on to flat ground with no car under you
    const tr = this.track;
    let rx = Math.max(60, this.x);
    const steep = (x: number) => Math.abs(tr.ground(x + 50) - tr.ground(x - 50)) > 12;
    for (let i = 0; i < 200 && (tr.carAt(rx) || tr.carAt(rx + 60) || tr.carAt(rx - 60) || steep(rx)); i++) rx += 20;
    this.x = rx;
    const g1 = this.track.ground(rx - 36),
      g2 = this.track.ground(rx + 38);
    this.a = Math.atan2(g2 - g1, 74);
    this.y = Math.max(g1, g2) + this.r + 30;
    this.vx = 160;
    this.vy = 0;
    this.w = 0;
    this.safeX = rx;
    this.airT = 0;
    this.airRot = 0;
  }

  private addScore(pts: number, x: number, y: number, text: string, color: string, big: boolean) {
    this.score += pts;
    this.pops.push({ x, y, text, color, life: big ? 1.6 : 1.1, big });
  }

  private dust(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++)
      this.parts.push({
        x: x + (Math.random() - 0.5) * 80,
        y,
        vx: (Math.random() - 0.5) * 200,
        vy: 40 + Math.random() * 120,
        life: 0.6,
        max: 0.6,
        color: '#b98a55',
        size: 5 + Math.random() * 6,
        grav: 300,
      });
  }

  say(text: string) {
    this.banner = text;
    this.bannerT = 1.3;
  }

  // ---- each frame ----

  private frame(dt: number) {
    const before = this.t;
    if (this.status === 0) this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n !== this.lastBeep) {
        this.lastBeep = n;
        sfx.beep(false);
      }
    } else if (before < 0) sfx.beep(true);
    this.acc += dt;
    while (this.acc >= STEP) {
      this.step(STEP);
      this.acc -= STEP;
    }
    if (this.status === 0 && this.t >= ROUND && !this.done) {
      this.done = true;
      this.status = 1;
      engine(false);
      sfx.win();
      this.say('TIME! 🏁');
      this.o.onOutcome({ score: this.score, cars: this.cars, flips: this.flips, dist: Math.round(this.x) });
    }
    if (this.status === 0 && this.t >= 0) engine(true, Math.min(1.4, this.speed / this.vmax) + (this.boosting ? 0.4 : 0));
    // dirt kicked up when you drive, flames when you boost
    if (this.status === 0 && this.t >= 0 && this.crashT <= 0) {
      if ((this.contact[0] || this.contact[1]) && this.speed > 200 && Math.random() < dt * 20) {
        const wp = this.wheelPos(0);
        this.parts.push({ x: wp.x - 10, y: wp.y - this.r + 4, vx: -this.vx * 0.3, vy: 80 + Math.random() * 80, life: 0.5, max: 0.5, color: '#9c7044', size: 4 + Math.random() * 4, grav: 600 });
      }
      if (this.boosting) {
        const p = this.local(-54, 6);
        for (let i = 0; i < 2; i++)
          this.parts.push({ x: p.x, y: p.y, vx: -Math.cos(this.a) * 300 + (Math.random() - 0.5) * 60, vy: -Math.sin(this.a) * 300 + (Math.random() - 0.5) * 60, life: 0.3, max: 0.3, color: Math.random() < 0.5 ? '#ffd23f' : '#4fc8ff', size: 6 + Math.random() * 5, grav: -100 });
      }
    }
    for (const p of this.others.values()) {
      const k = Math.min(1, dt * 12);
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * k;
      p.a += (p.ta - p.a) * k;
      p.spin += (p.tx - p.x) * 0.02 + dt * 3;
    }
    for (const c of this.track.cars) if (c.crushed) c.ct += dt;
    for (const p of this.parts) {
      p.life -= dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const p of this.pops) {
      p.life -= dt;
      p.y += dt * 50;
    }
    this.pops = this.pops.filter(p => p.life > 0);
    this.shake = Math.max(0, this.shake - dt * 30);
    if (this.bannerT > 0) this.bannerT -= dt;
    this.draw(dt);
  }

  // ---- drawing ----

  private draw(dt: number) {
    const cv = this.o.canvas;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = cv.clientWidth,
      ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr);
      cv.height = Math.round(ch * dpr);
    }
    const g = this.ctx;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // camera: the truck sits left of center, and the view widens as you speed up
    const want = Math.min(1, ch / 560) * (1 - Math.min(0.25, this.speed / 3000));
    this.zoom += (want - this.zoom) * Math.min(1, dt * 2);
    const s = this.zoom * Math.max(0.6, Math.min(1.2, cw / 700));
    const lead = Math.max(-40, Math.min(160, this.vx * 0.25));
    this.camX += (this.x + lead - this.camX) * Math.min(1, dt * 5);
    this.camY += (this.y + 40 - this.camY) * Math.min(1, dt * 4);
    const shx = (Math.random() - 0.5) * this.shake,
      shy = (Math.random() - 0.5) * this.shake;
    const ox = cw * 0.38 - this.camX * s + shx,
      oy = ch * 0.58 + this.camY * s + shy;
    const SX = (x: number) => ox + x * s,
      SY = (y: number) => oy - y * s;

    // sky and stadium
    const sky = g.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#0b1030');
    sky.addColorStop(0.6, '#2a2058');
    sky.addColorStop(1, '#5a3060');
    g.fillStyle = sky;
    g.fillRect(0, 0, cw, ch);
    this.drawStadium(cw, ch, s);

    // ground
    const tr = this.track;
    const x0 = (0 - ox) / s - 50,
      x1 = (cw - ox) / s + 50;
    tr.ensure(x1 + 200);
    g.beginPath();
    g.moveTo(SX(x0), ch + 10);
    for (const p of tr.pts) {
      if (p.x < x0 - 400 || p.x > x1 + 400) continue;
      g.lineTo(SX(p.x), SY(p.y));
    }
    g.lineTo(SX(x1), ch + 10);
    g.closePath();
    g.fillStyle = ARENA.dirt ? fillOf(g, 'dirt', ox, oy, 230 * s, ARENA.dirt) : fillOf(g, 'dirt', ox, oy, 230 * s);
    g.fill();
    const deep = g.createLinearGradient(0, SY(this.y), 0, ch);
    deep.addColorStop(0, 'rgba(12,6,3,0)');
    deep.addColorStop(1, 'rgba(12,6,3,0.75)');
    g.fillStyle = deep;
    g.fill();
    g.lineJoin = 'round';
    g.strokeStyle = fillOf(g, 'mud', ox, oy, 120 * s, ARENA.dirt ? blend(ARENA.dirt, '#ffffff', 0.25) : '#b98c5c');
    g.lineWidth = 5 * s;
    g.beginPath();
    let first = true;
    for (const p of tr.pts) {
      if (p.x < x0 - 400 || p.x > x1 + 400) continue;
      if (first) g.moveTo(SX(p.x), SY(p.y));
      else g.lineTo(SX(p.x), SY(p.y));
      first = false;
    }
    g.stroke();

    // clods and tire marks along the top
    for (let q = Math.floor(x0 / 34) * 34; q < x1; q += 34) {
      const n = Math.abs(Math.sin(q * 12.9898) * 43758.5453) % 1;
      boulder(g, SX(q + n * 30), SY(tr.ground(q + n * 30)) + 2 * s, (2 + n * 4) * s, (1.6 + n * 2.6) * s, Math.floor(n * 9), 'mud');
    }

    // finish-line-ish distance markers every 500
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.font = `bold ${Math.round(12 * s)}px system-ui`;
    g.textAlign = 'center';
    for (let m = Math.ceil(x0 / 500) * 500; m < x1; m += 500) {
      if (m <= 0) continue;
      const gy = tr.ground(m);
      g.fillRect(SX(m) - 1.5 * s, SY(gy + 60), 3 * s, 60 * s);
      write(g, `${Math.round(m / 10)} m`, SX(m), SY(gy + 66));
    }

    // cars
    for (const c of tr.cars) {
      if (c.x + c.w < x0 || c.x > x1) continue;
      this.drawCar(c, SX, SY, s);
    }

    // coins
    const tt = performance.now() / 1000;
    for (const c of tr.coins) {
      if (c.taken || c.x < x0 || c.x > x1) continue;
      coin(g, SX(c.x), SY(c.y), 12 * s, tt * 4 + c.x);
    }

    shadow(g, SX(this.x), SY(tr.ground(this.x)) + 2 * s, 70 * s, 9 * s, Math.max(0.1, 0.7 - Math.max(0, this.y - tr.ground(this.x) - 40) / 400));

    // other trucks (see-through), then yours
    for (const p of this.others.values()) {
      if (!p.seen || p.status === 3) continue;
      g.globalAlpha = 0.5;
      this.drawTruck(SX(p.x), SY(p.y), p.a, s, p.color, p.spin, false, 21);
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.font = `bold ${Math.round(13 * Math.max(0.8, s))}px system-ui`;
      const label = `${p.name} · ${p.score}`;
      const tw = g.measureText(label).width + 10;
      g.fillRect(SX(p.x) - tw / 2, SY(p.y + 70) - 14, tw, 18);
      g.fillStyle = p.color;
      write(g, label, SX(p.x), SY(p.y + 70));
    }
    if (this.crashT > 0) g.globalAlpha = Math.floor(this.crashT * 10) % 2 ? 0.35 : 0.8;
    this.drawTruck(SX(this.x), SY(this.y), this.a, s, this.o.me.color, this.spin, this.boosting, this.r);
    g.globalAlpha = 1;

    // particles
    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      puff(g, SX(p.x), SY(p.y), p.size * s * (3.2 - k * 1.6), p.color, 0.55 * k);
      if (p.size > 3) {
        g.globalAlpha = k;
        g.fillStyle = p.color;
        g.fillRect(SX(p.x), SY(p.y), p.size * s * 0.5, p.size * s * 0.4);
        g.globalAlpha = 1;
      }
    }
    g.globalAlpha = 1;

    // score pop-ups
    g.textAlign = 'center';
    for (const p of this.pops) {
      g.globalAlpha = Math.min(1, p.life * 2);
      g.font = `900 ${Math.round((p.big ? 26 : 18) * Math.max(0.8, s))}px system-ui`;
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(0,0,0,0.7)';
      write(g, p.text, SX(p.x), SY(p.y), undefined, 'stroke');
      g.fillStyle = p.color;
      write(g, p.text, SX(p.x), SY(p.y));
    }
    g.globalAlpha = 1;

    finish(g, cw, ch, 'rgba(255,244,214,0.14)', 0.4);
    weather(g, cw, ch, tt, ARENA.mood, this.camX * s, 0.7);
    this.drawRaceBar(cw);

    // countdown and banners
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (this.t < 0.7) {
      const txt = this.t < 0 ? String(Math.ceil(-this.t)) : 'SMASH!';
      g.font = `900 ${Math.round(Math.min(cw, ch) * 0.22)}px system-ui`;
      g.lineWidth = 10;
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      write(g, txt, cw / 2, ch * 0.38, undefined, 'stroke');
      g.fillStyle = this.t < 0 ? '#fff' : '#ffd23f';
      write(g, txt, cw / 2, ch * 0.38);
    } else if (this.bannerT > 0) {
      g.globalAlpha = Math.min(1, this.bannerT * 3);
      g.font = `900 ${Math.round(Math.min(cw, ch) * 0.12)}px system-ui`;
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      write(g, this.banner, cw / 2, ch * 0.32, undefined, 'stroke');
      g.fillStyle = '#ffd23f';
      write(g, this.banner, cw / 2, ch * 0.32);
      g.globalAlpha = 1;
    }
    g.textBaseline = 'alphabetic';
  }

  private drawStadium(cw: number, ch: number, s: number) {
    const g = this.ctx;
    // far stands, scrolling slowly
    const par = 0.15;
    const scroll = this.camX * s * par;
    const baseY = ch * 0.58 + this.camY * s * 0.1;
    // steep stands packed with people, darker toward the back
    const rows = 11;
    for (let row = rows; row >= 0; row--) {
      const k = row / rows;
      const y = baseY - row * 17 * s;
      g.fillStyle = blend('#2c2a36', '#0c0c16', k);
      g.fillRect(0, y - 17 * s, cw, 18 * s);
      const gap = 11 * s;
      const first = Math.floor(scroll / gap) - 1;
      for (let i = first; i < first + cw / gap + 3; i++) {
        const n = Math.abs(Math.sin(i * 91.7 + row * 47.3) * 43758.5) % 1;
        if (n < 0.1 || (i + row * 3) % 26 === 0) continue; // empty seats and stairs
        const x = i * gap - scroll + (row % 2) * gap * 0.5;
        const up = n > 0.75 ? Math.max(0, Math.sin(performance.now() / 160 + i)) * 3 * s : 0;
        const lit = (0.95 - k * 0.6) * (0.7 + n * 0.3);
        g.globalAlpha = lit;
        g.fillStyle = ['#8c3434', '#a58a3c', '#33587e', '#a8a8ac', '#47703f', '#3b3b48', '#7a5140'][Math.floor(n * 97) % 7];
        g.beginPath();
        g.ellipse(x, y - 3 * s - up, 4.4 * s, 6 * s, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = ['#c99770', '#8a5c40', '#e0b48e', '#5f3d2b'][Math.floor(n * 53) % 4];
        g.beginPath();
        g.arc(x, y - 11 * s - up, 2.9 * s, 0, Math.PI * 2);
        g.fill();
        if (n > 0.985 && Math.floor(performance.now() / 90 + i * 7) % 23 === 0) {
          g.globalAlpha = 1;
          glow(g, x, y - 9 * s, 26 * s, '#ffffff', 1); // a camera flash
        }
      }
    }
    g.globalAlpha = 1;
    // the wall around the dirt
    g.fillStyle = fillOf(g, 'concrete', -this.camX * s * 0.3, baseY, 160 * s);
    g.fillRect(0, baseY, cw, 46 * s);
    g.fillStyle = fillOf(g, 'dirt', -this.camX * s * 0.6, baseY, 200 * s, '#6b4a30');
    g.fillRect(0, baseY + 42 * s, cw, ch);
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, baseY + 42 * s, cw, ch);
    // lights on tall masts, with beams through the dust
    for (let i = 0; i < 4; i++) {
      const span = cw + 500;
      const x = ((((i * span) / 4 - scroll * 1.2) % span) + span) % span - 250;
      const y = baseY - rows * 17 * s - 60 * s;
      g.strokeStyle = '#0a0a12';
      g.lineWidth = 6 * s;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x, baseY - rows * 15 * s);
      g.stroke();
      const beam = g.createLinearGradient(x, y, x + 120 * s, ch);
      beam.addColorStop(0, 'rgba(255,248,220,0.2)');
      beam.addColorStop(1, 'rgba(255,248,220,0)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(x - 30 * s, y);
      g.lineTo(x + 30 * s, y);
      g.lineTo(x + 330 * s, ch);
      g.lineTo(x - 80 * s, ch);
      g.fill();
      for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) {
        g.fillStyle = '#fffbe8';
        g.beginPath();
        g.arc(x + (a - 2) * 13 * s, y + (b - 0.5) * 13 * s, 4.6 * s, 0, Math.PI * 2);
        g.fill();
      }
      glow(g, x, y, 150 * s, '#fff3cc', 0.8);
    }
  }

  private drawCar(c: Car, SX: (x: number) => number, SY: (y: number) => number, s: number) {
    const g = this.ctx;
    const x = SX(c.x),
      y = SY(c.y),
      w = c.w * s;
    if (c.crushed) {
      if (c.kind === 'tanker') fire(g, x + w * 0.4, y - 14 * s, (16 + 5 * Math.sin(c.ct * 9)) * s, c.ct + c.x);
      // squash from full height to flat over a moment
      const k = Math.min(1, c.ct / 0.12);
      const h = c.h * s * (1 - (1 - CRUSHED) * k);
      shadow(g, x + w / 2, y, w * 0.6, 7 * s, 0.7);
      for (const q of [0.2, 0.78]) {
        g.fillStyle = '#19181c';
        g.beginPath();
        g.ellipse(x + w * q, y - 4 * s, 9 * s, 5 * s, q - 0.5, 0, Math.PI * 2);
        g.fill();
      }
      const n = 12;
      const wreck: [number, number][] = [[x - 2 * s, y - 3 * s]];
      for (let i = 0; i <= n; i++) wreck.push([x + (w * i) / n, y - h - (((i * 37) % 7) - 3) * s * 0.8]);
      wreck.push([x + w + 2 * s, y - 3 * s]);
      const hull = new Path2D();
      wreck.forEach((p, i) => (i ? hull.lineTo(...p) : hull.moveTo(...p)));
      hull.closePath();
      solid(g, hull, paint(g, c.color, y - h - 3 * s, y), 5 * s, 0.3);
      // creases in the steel and broken glass
      g.save();
      g.clip(hull);
      for (let i = 0; i < 9; i++) {
        const q = x + (w * ((i * 29) % 90)) / 90;
        g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.5)';
        g.lineWidth = 1.3 * s;
        g.beginPath();
        g.moveTo(q, y - h);
        g.lineTo(q + ((i * 13) % 11 - 5) * s, y - h * 0.5);
        g.lineTo(q + ((i * 7) % 9 - 4) * s, y);
        g.stroke();
      }
      g.restore();
      g.fillStyle = 'rgba(205,230,240,0.85)';
      for (let i = 0; i < 12; i++) g.fillRect(x + w * (((i * 31) % 100) / 100), y - h * (0.1 + ((i * 17) % 10) / 14), 1.8 * s, 1.3 * s);
      return;
    }
    const h = c.h * s;
    shadow(g, x + w / 2, y, w * 0.6, 7 * s, 0.75);
    const coat = paint(g, c.color, y - h, y - 3 * s);
    const pane = glass(g, y - h, y - h * 0.5);
    const wheel = (fx: number, r: number) => {
      tire(g, x + w * fx, y - r, r * 1.08);
    };
    if (c.kind === 'bus') {
      g.fillStyle = coat;
      rounded(g, x, y - h, w, h - 5 * s, 6 * s);
      g.fill();
      g.fillStyle = '#222';
      g.fillRect(x, y - h * 0.45, w, 3 * s);
      g.fillStyle = pane;
      for (let i = 0; i < 7; i++) g.fillRect(x + w * 0.06 + i * w * 0.13, y - h + 6 * s, w * 0.09, h * 0.3);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      for (const q of [0.3, 0.38]) g.fillRect(x, y - h * q, w, 1.2 * s);
      g.fillStyle = '#ffe9b0';
      g.fillRect(x + w - 3 * s, y - h * 0.28, 3 * s, 5 * s);
      wheel(0.15, 7 * s);
      wheel(0.82, 7 * s);
      return;
    }
    if (c.kind === 'tanker') {
      // a steel tank with a red band, and the cab in front
      g.fillStyle = '#26262b';
      g.fillRect(x, y - 9 * s, w, 5 * s);
      const tank = new Path2D();
      tank.roundRect(x, y - h, w * 0.76, h - 8 * s, h * 0.42);
      const steel = g.createLinearGradient(0, y - h, 0, y - 8 * s);
      steel.addColorStop(0, '#9aa2aa');
      steel.addColorStop(0.25, '#f2f5f7');
      steel.addColorStop(0.6, '#8b939b');
      steel.addColorStop(1, '#474d54');
      solid(g, tank, steel, 5 * s, 0.35);
      g.fillStyle = 'rgba(190,40,28,0.85)';
      g.fillRect(x + w * 0.3, y - h + 1 * s, w * 0.16, h - 10 * s);
      g.fillStyle = '#ffd23f';
      g.beginPath();
      g.moveTo(x + w * 0.38, y - h * 0.86);
      g.lineTo(x + w * 0.435, y - h * 0.46);
      g.lineTo(x + w * 0.325, y - h * 0.46);
      g.fill();
      g.fillStyle = '#1b1b1f';
      g.fillRect(x + w * 0.374, y - h * 0.72, 1.8 * s, h * 0.14);
      g.fillRect(x + w * 0.374, y - h * 0.54, 1.8 * s, h * 0.05);
      g.fillStyle = coat;
      rounded(g, x + w * 0.79, y - h * 0.82, w * 0.21, h * 0.82 - 5 * s, 4 * s);
      g.fill();
      g.fillStyle = pane;
      g.fillRect(x + w * 0.87, y - h * 0.74, w * 0.1, h * 0.26);
      wheel(0.12, 6.5 * s);
      wheel(0.26, 6.5 * s);
      wheel(0.88, 6.5 * s);
      return;
    }
    if (c.kind === 'van') {
      g.fillStyle = coat;
      rounded(g, x, y - h, w * 0.8, h - 4 * s, 5 * s);
      g.fill();
      rounded(g, x + w * 0.7, y - h * 0.6, w * 0.3, h * 0.6 - 4 * s, 4 * s);
      g.fill();
      g.fillStyle = pane;
      g.fillRect(x + w * 0.62, y - h + 5 * s, w * 0.14, h * 0.32);
      wheel(0.2, 6 * s);
      wheel(0.8, 6 * s);
      return;
    }
    // a sedan: body, then a cabin with windows
    g.fillStyle = coat;
    rounded(g, x, y - h * 0.55, w, h * 0.55 - 4 * s, 4 * s);
    g.fill();
    g.beginPath();
    g.moveTo(x + w * 0.22, y - h * 0.55);
    g.lineTo(x + w * 0.32, y - h);
    g.lineTo(x + w * 0.72, y - h);
    g.lineTo(x + w * 0.82, y - h * 0.55);
    g.fill();
    g.fillStyle = pane;
    g.beginPath();
    g.moveTo(x + w * 0.28, y - h * 0.58);
    g.lineTo(x + w * 0.35, y - h * 0.92);
    g.lineTo(x + w * 0.5, y - h * 0.92);
    g.lineTo(x + w * 0.5, y - h * 0.58);
    g.moveTo(x + w * 0.54, y - h * 0.58);
    g.lineTo(x + w * 0.54, y - h * 0.92);
    g.lineTo(x + w * 0.69, y - h * 0.92);
    g.lineTo(x + w * 0.77, y - h * 0.58);
    g.fill();
    // door line, handle, lamps and sills
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.lineWidth = 0.9 * s;
    g.beginPath();
    g.moveTo(x + w * 0.52, y - h * 0.92);
    g.lineTo(x + w * 0.52, y - 5 * s);
    g.moveTo(x + w * 0.3, y - h * 0.55);
    g.lineTo(x + w * 0.31, y - 5 * s);
    g.moveTo(x + w * 0.02, y - h * 0.3);
    g.lineTo(x + w * 0.98, y - h * 0.3);
    g.stroke();
    g.fillStyle = '#d9dce0';
    g.fillRect(x + w * 0.45, y - h * 0.42, 6 * s, 1.4 * s);
    g.fillStyle = '#fff3cf';
    g.fillRect(x + w - 4 * s, y - h * 0.46, 4 * s, 4 * s);
    g.fillStyle = '#b01c1c';
    g.fillRect(x, y - h * 0.46, 3 * s, 4 * s);
    wheel(0.2, 6 * s);
    wheel(0.8, 6 * s);
  }

  private drawTruck(sx: number, sy: number, a: number, s: number, color: string, spin: number, boost: boolean, r: number) {
    const g = this.ctx;
    g.save();
    g.translate(sx, sy);
    g.rotate(-a);
    g.scale(s, s);
    // local coordinates: y down on screen, so flip the physics offsets
    // axles, coil springs and shocks
    for (const [lx, ly] of WHEELS) {
      const top = 2,
        bot = -ly;
      for (const o of [-7, 9]) {
        g.strokeStyle = '#8f949c';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(lx, bot);
        g.lineTo(lx * 0.72 + o, top);
        g.stroke();
        g.strokeStyle = o < 0 ? '#c23a2a' : '#d8a628';
        g.lineWidth = 2;
        g.beginPath();
        for (let i = 0; i <= 10; i++) {
          const k = i / 10;
          g.lineTo(lx + (lx * 0.72 + o - lx) * k + (i % 2 ? 4 : -4), bot + (top - bot) * k);
        }
        g.stroke();
      }
    }
    // tube chassis
    g.strokeStyle = '#17181c';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(-50, 6);
    g.lineTo(50, 6);
    g.moveTo(-34, 6);
    g.lineTo(-20, -4);
    g.lineTo(18, -4);
    g.lineTo(34, 6);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(-50, 4);
    g.lineTo(50, 4);
    g.stroke();
    // pickup body with the wheel arches cut out
    const body = new Path2D();
    body.moveTo(-55, -20);
    body.lineTo(-22, -21);
    body.lineTo(-15, -42);
    body.quadraticCurveTo(-13, -45, -8, -45);
    body.lineTo(12, -45);
    body.quadraticCurveTo(17, -45, 20, -41);
    body.lineTo(30, -25);
    body.lineTo(51, -21);
    body.quadraticCurveTo(57, -19, 57, -10);
    body.lineTo(56, -2);
    for (const cx of [38, -38]) {
      body.lineTo(cx + 17, -1);
      body.arc(cx, 2, 17, -0.15, Math.PI + 0.15, true);
      body.lineTo(cx - 17, -1);
    }
    body.lineTo(-56, -3);
    body.closePath();
    solid(g, body, paint(g, color, -46, 2), 7, 0.24);
    // airbrushed flames
    g.save();
    g.clip(body);
    const fl = g.createLinearGradient(56, 0, -30, 0);
    fl.addColorStop(0, '#ffe58a');
    fl.addColorStop(0.5, 'rgba(255,140,30,0.85)');
    fl.addColorStop(1, 'rgba(200,40,10,0)');
    g.fillStyle = fl;
    g.beginPath();
    g.moveTo(60, -20);
    for (let i = 0; i < 5; i++) {
      g.quadraticCurveTo(44 - i * 14, -22 + i * 2.4, 22 - i * 13, -17 + i * 2.6);
      g.quadraticCurveTo(34 - i * 13, -14 + i * 2.4, 42 - i * 13, -14 + i * 2.6);
    }
    g.lineTo(60, 0);
    g.fill();
    g.restore();
    // windows, roll cage and driver
    const win = new Path2D('M-13 -26 L-8 -41 L12 -41 L16 -38 L24 -26 Z');
    solid(g, win, glass(g, -41, -26), 2);
    g.fillStyle = '#14151a';
    g.fillRect(3, -41, 2.4, 15);
    g.fillStyle = 'rgba(20,16,16,0.75)';
    g.beginPath();
    g.arc(10, -31, 4.4, 0, Math.PI * 2);
    g.fill();
    // door, handle, grille, bumper and lamps
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(-15, -26);
    g.lineTo(-14, -4);
    g.lineTo(13, -4);
    g.lineTo(25, -25);
    g.stroke();
    g.fillStyle = '#dfe2e6';
    g.fillRect(-9, -19, 7, 1.8);
    solid(g, tube([[54, -4], [60, -5], [60, -12]], [5, 5, 4]), '#c4c8ce', 2, 0.4);
    g.fillStyle = '#fff6d6';
    g.fillRect(52, -18, 4, 5);
    glow(g, 58, -15, 26, '#fff0c0', 0.7);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#1b1c20';
      g.fillRect(-10 + i * 7, -50, 5, 5);
      g.fillStyle = '#fff2c4';
      g.fillRect(-6.6 + i * 7, -49, 1.8, 3);
    }
    // chrome stacks, with real flames when boosting
    solid(g, tube([[-24, -14], [-25, -38], [-29, -44]], [4, 4, 4.4]), '#b9bdc4', 1.6, 0.4);
    if (boost) {
      for (let i = 0; i < 7; i++) puff(g, -58 - i * 6 + Math.random() * 3, -8 + (Math.random() - 0.5) * 5, 13 - i * 1.5, i < 2 ? '#dff2ff' : i < 4 ? '#5ab4ff' : '#ff8a2a', 0.8);
      glow(g, -70, -8, 50, '#6ab8ff', 0.8);
    }
    for (const [lx, ly] of WHEELS) tire(g, lx, -ly, r, spin, 16);
    g.restore();
  }

  /** A strip at the top: how far everyone has driven. */
  private drawRaceBar(cw: number) {
    if (!this.others.size) return;
    const g = this.ctx;
    const y = 82,
      x0 = 20,
      x1 = cw - 20;
    let far = this.x;
    for (const p of this.others.values()) if (p.seen) far = Math.max(far, p.tx);
    const span = Math.max(2000, far * 1.1);
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(x0, y - 3, x1 - x0, 6);
    const dot = (x: number, color: string, me: boolean) => {
      g.fillStyle = color;
      g.beginPath();
      g.arc(x0 + ((x1 - x0) * Math.max(0, x)) / span, y, me ? 8 : 6, 0, Math.PI * 2);
      g.fill();
      if (me) {
        g.strokeStyle = '#fff';
        g.lineWidth = 2;
        g.stroke();
      }
    };
    for (const p of this.others.values()) if (p.seen && p.status !== 3) dot(p.x, p.color, false);
    dot(this.x, this.o.me.color, true);
  }
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
