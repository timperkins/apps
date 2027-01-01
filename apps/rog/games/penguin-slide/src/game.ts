import { weather } from '../../../shared/levels';
import { FINISH, LEVEL, SEG, TALL, buildLevel, heightAt, inHole, rng, rockX, slopeAt, type Level } from './level';
import { sfx } from './audio';
import { fillOf, glow, outline, puff, shadow, solid, tube } from '../../../shared/flat';

// One race: your penguin, everyone else's penguins (as their devices report them), and the hill.

const R = 12; // penguin "radius" for fish and rocks
const G = 1600;
const JUMP = 560;
const PUSH = 260; // ▶ held: waddle-push
const BRAKE = 520; // ◀ held: dig your flippers in
const DRAG = 0.0009;
const FRICTION = 18;
const MIN_SPEED = 70; // a penguin always waddles on
const MAX_SPEED = 640;
const BOOST_SPEED = 900;
const COUNTDOWN = 3;
const STEP = 1 / 120;
const SPLASH_TIME = 1.1;
/** The avalanche never falls further behind than this, and drops back this far after it catches you. */
const SNOW_FAR = 1100;
const SNOW_BACK = 700;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 sliding, 1 in the water (for a moment), 2 at the igloo, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  /** Seconds from GO to the igloo. */
  time: number;
  /** Fish grabbed on the way. */
  fish: number;
}

/** What each device sends about its penguin: [x, y, angle×100, status, fish]. */
export type Snap = [number, number, number, Status, number];

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  ang: number;
  status: Status;
  fish: number;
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

/** Hooks up the on-screen buttons (hold to brake or push, tap to jump). */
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

const pushHeld = () => keys.has('ArrowRight') || keys.has('KeyD') || touch.right;
const brakeHeld = () => keys.has('ArrowLeft') || keys.has('KeyA') || keys.has('ArrowDown') || keys.has('KeyS') || touch.left;

// ---- the race ----

export interface RaceOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Racer;
  others: Racer[];
  /** When you reach the igloo. */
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
  // your penguin
  x = 60;
  y = 0;
  vx = 0;
  vy = 0;
  ang = 0;
  ground = true;
  status: Status = 0;
  fish = 0;
  private boost = 0;
  private stun = 0;
  private splashT = 0;
  private splashFrom = 0;
  private hitRocks = new Set<number>();
  private finishTime = 0;
  private airTime = 0;
  /** The front of the avalanche, on levels that have one. */
  private snow = -SNOW_FAR;
  private flap = 0;
  // the rest
  readonly others = new Map<number, Other>();
  private parts: Particle[] = [];
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private peaks: { x: number; h: number; w: number; p: number; c: string }[] = [];
  private flakes: { x: number; y: number; s: number }[] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.level = buildLevel(o.seed);
    // everyone starts in a little line on the top ledge
    const all = [o.me, ...o.others].sort((a, b) => a.id - b.id);
    const startX = (slot: number) => 40 + ((all.length - 1 - slot) * 220) / Math.max(1, all.length);
    this.x = startX(all.findIndex(r => r.id === o.me.id));
    this.y = heightAt(this.level, this.x);
    for (const r of o.others) {
      const x = startX(all.findIndex(a => a.id === r.id));
      const y = heightAt(this.level, x);
      this.others.set(r.id, { ...r, x, y, tx: x, ty: y, ang: 0, status: 0, fish: 0, seen: true });
    }
    this.camX = this.x;
    this.camY = this.y;
    const br = rng(o.seed ^ 0x5bd1e995);
    for (let i = 0; i < 40; i++)
      this.peaks.push({ x: br() * 9000 - 1000, h: 180 + br() * 320, w: 300 + br() * 500, p: 0.12, c: '#b9cde6' });
    for (let i = 0; i < 50; i++)
      this.peaks.push({ x: br() * 13000 - 1000, h: 90 + br() * 160, w: 200 + br() * 320, p: 0.3, c: '#d5e3f3' });
    for (let i = 0; i < 70; i++) this.flakes.push({ x: br(), y: br(), s: br() });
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
    return [Math.round(this.x), Math.round(this.y), Math.round(this.ang * 100), this.splashT > 0 ? 1 : this.status, this.fish];
  }

  setOther(id: number, x: number, y: number, ang: number, status: Status, fish: number) {
    const p = this.others.get(id);
    if (!p) return;
    if (Math.abs(p.tx - x) > 600) {
      p.x = x;
      p.y = y;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    p.ang = ang / 100;
    if (p.status === 0 && status === 1) this.splash(p.x, p.y, 18);
    if (p.status !== 2 && status === 2) this.show(`${p.name} made it to the igloo! 🏁`);
    p.status = status;
    p.fish = fish;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  show(text: string, time = 2.2) {
    this.banner = text;
    this.bannerT = time;
  }

  /** Place among everyone still in the race, by how far down the hill (finished first). */
  place(): number {
    const mine = this.status === 2 ? 1e9 - this.finishTime : this.x;
    let p = 1;
    for (const o of this.others.values()) {
      if (o.status === 3) continue;
      if (o.status === 2 && this.status !== 2) p++;
      else if (o.status !== 2 && this.status !== 2 && o.tx > mine) p++;
    }
    return p;
  }

  /** Your time at the igloo. */
  get doneTime() {
    return this.finishTime;
  }

  /** Metres left to the igloo. */
  get toGo() {
    return Math.max(0, Math.round((FINISH - this.x) / 10));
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
      return; // frozen in the countdown
    } else if (prevT < 0) {
      sfx.beep(true);
      this.vx = 120;
    }
    if (this.status === 3) return;
    const lv = this.level;
    if (LEVEL.avalanche && this.status === 0 && this.t > 2) {
      this.snow = Math.max(this.x - SNOW_FAR, this.snow + LEVEL.avalanche * dt);
      if (this.x - this.snow < 40 && this.splashT <= 0) {
        this.snow = this.x - SNOW_BACK;
        this.stun = 1.2;
        this.vx = MIN_SPEED;
        this.shake = 0.6;
        const lost = Math.min(3, this.fish);
        this.fish -= lost;
        sfx.bonk();
        navigator.vibrate?.(200);
        this.show(lost ? `Caught in the snow! Lost ${lost} 🐟` : 'Caught in the snow!');
        for (let i = 0; i < 40; i++) this.puff(this.x + (Math.random() - 0.5) * 80, this.y + Math.random() * 50, 1.6);
      }
    }

    // in the water: wait, then hop out back up the hill
    if (this.splashT > 0) {
      this.splashT -= dt;
      if (this.splashT <= 0) {
        this.x = this.splashFrom;
        this.y = heightAt(lv, this.x);
        this.vx = 220;
        this.vy = 0;
        this.ground = true;
      }
      return;
    }

    const done = this.status === 2;
    this.boost = Math.max(0, this.boost - dt);
    this.stun = Math.max(0, this.stun - dt);
    const top = this.boost > 0 ? BOOST_SPEED : MAX_SPEED;

    if (jumpEdge) {
      jumpEdge = false;
      if (this.ground && !done && this.stun <= 0) {
        this.ground = false;
        this.vy = Math.max(0, slopeAt(lv, this.x) * this.vx) + JUMP;
        this.airTime = 0;
        sfx.jump();
        for (let i = 0; i < 8; i++) this.puff(this.x, this.y, 1);
      }
    }

    if (this.ground) {
      const s = slopeAt(lv, this.x);
      let a = -G * s * 0.85 - FRICTION - DRAG * this.vx * this.vx;
      if (!done && this.stun <= 0) {
        if (pushHeld() && this.vx < 520) a += PUSH;
        if (brakeHeld()) a -= BRAKE;
      }
      if (done) a = -700;
      this.vx += a * dt;
      if (this.vx > top) this.vx += (top - this.vx) * Math.min(1, dt * 3);
      this.vx = Math.max(done ? 0 : MIN_SPEED, this.vx);
      const nx = this.x + this.vx * dt;
      const s2 = slopeAt(lv, nx);
      // over a crest fast enough, the snow drops away under you
      if (s2 < s && ((s - s2) * this.vx * this.vx) / SEG > G * 1.15) {
        this.ground = false;
        this.vy = s * this.vx;
        this.airTime = 0;
        this.x = nx;
        this.y = heightAt(lv, this.x - this.vx * dt) + s * this.vx * dt;
      } else {
        this.x = nx;
        this.y = heightAt(lv, nx);
      }
      this.ang = Math.atan(s2);
      // snow spray when going fast
      if (this.vx > 380 && Math.random() < dt * 30) this.puff(this.x - 10, this.y, 0.6);
    } else {
      this.airTime += dt;
      this.vy -= G * dt;
      this.vx = Math.min(top, Math.max(MIN_SPEED, this.vx - DRAG * this.vx * this.vx * dt * 0.5));
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      // lean nose-down as you fall
      const want = Math.atan2(this.vy, this.vx) * 0.7;
      this.ang += (want - this.ang) * Math.min(1, dt * 6);
      const gy = heightAt(lv, this.x);
      if (this.y <= gy) {
        this.y = gy;
        this.ground = true;
        // landing on a downhill keeps your speed; a big flat landing costs a little
        const s = slopeAt(lv, this.x);
        const along = (this.vx + this.vy * s) / Math.sqrt(1 + s * s);
        this.vx = Math.max(MIN_SPEED, Math.max(this.vx * 0.82, along));
        this.vy = 0;
        if (this.airTime > 0.35) {
          sfx.land();
          for (let i = 0; i < 10; i++) this.puff(this.x, this.y, 1.2);
        }
      }
    }

    if (this.ground && !done && inHole(lv, this.x)) {
      const h = inHole(lv, this.x)!;
      this.splashT = SPLASH_TIME;
      this.splashFrom = h.a - 280;
      this.splash(this.x, this.y, 30);
      this.shake = 0.35;
      sfx.splash();
      navigator.vibrate?.(150);
      this.show('Splash! 💦 Jump over the icy water');
      return;
    }

    // rocks and snowmen
    if (!done)
      lv.rocks.forEach((r, i) => {
        if (this.hitRocks.has(i) || Math.abs(rockX(r, this.x) - this.x) > (r.kind === 2 ? 26 : 18) + R) return;
        const top = heightAt(lv, rockX(r, this.x)) + TALL[r.kind];
        if (this.y > top) return;
        this.hitRocks.add(i);
        this.vx = Math.min(this.vx, 90);
        this.stun = 0.7;
        this.shake = 0.3;
        sfx.bonk();
        navigator.vibrate?.(80);
        for (let k = 0; k < 14; k++) this.puff(r.x, this.y + 10, 1.5);
        this.show(['Bonk! 🪨 Jump over rocks', 'Bonk! ⛄ Jump over snowmen', 'Bonk! Jump over sleeping seals', 'Splat! Jump over snowballs'][r.kind]);
      });

    // fish
    for (const f of lv.fish) {
      if (f.taken || Math.abs(f.x - this.x) > 40) continue;
      if (Math.hypot(f.x - this.x, f.y - (this.y + R)) < 30) {
        f.taken = true;
        if (f.gold) {
          this.fish += 5;
          this.boost = 2.5;
          this.vx = Math.max(this.vx, 700);
          sfx.gold();
          this.show('⭐ Golden fish! Super speed!');
        } else {
          this.fish++;
          this.vx = Math.min(top, this.vx + 35);
          sfx.fish();
        }
        for (let k = 0; k < 8; k++)
          this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 160, vy: Math.random() * 160, life: 0.5, max: 0.5, color: f.gold ? '#ffd23f' : '#9fdcff', size: 3, grav: 300 });
      }
    }

    if (!done && this.x >= FINISH) {
      this.status = 2;
      this.finishTime = this.t;
      sfx.win();
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.firework(), i * 250);
      this.o.onOutcome({ time: this.t, fish: this.fish });
    }
  }

  private puff(x: number, y: number, k: number) {
    this.parts.push({ x, y: y + 3, vx: (-Math.random() * 120 - 30) * k, vy: (40 + Math.random() * 120) * k, life: 0.6, max: 0.6, color: '#ffffff', size: 3 + Math.random() * 3, grav: 500 });
  }

  private splash(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (0.2 + Math.random() * 0.6),
        v = 120 + Math.random() * 260;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.9, max: 0.9, color: i % 2 ? '#5fb8ff' : '#d8f0ff', size: 3 + Math.random() * 4, grav: 900 });
    }
  }

  private firework() {
    const x = FINISH + 60 + (Math.random() - 0.5) * 300,
      y = heightAt(this.level, FINISH) + 200 + Math.random() * 120;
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
    this.shake = Math.max(0, this.shake - dt);
    this.bannerT -= dt;
    this.flap += dt * (pushHeld() && this.ground ? 18 : 4);
  }

  // ---- drawing ----

  private draw() {
    const c = this.o.canvas,
      ctx = this.ctx,
      lv = this.level;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth,
      ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const scale = Math.min(cw / 440, ch / 420);
    // the camera keeps your penguin on the left third and looks a little ahead down the hill
    const ahead = heightAt(lv, this.x + 260);
    const wantY = (this.y + ahead) / 2 + 30;
    this.camX += (this.x - this.camX) * 0.25;
    this.camY += (wantY - this.camY) * 0.1;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    const fx = cw * 0.32,
      fy = ch * 0.5;
    const sx = (x: number) => fx + (x - this.camX) * scale + shake;
    const sy = (y: number) => fy - (y - this.camY) * scale;
    const x0 = this.camX - fx / scale - 40,
      x1 = this.camX + (cw - fx) / scale + 40;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#6db6f2');
    sky.addColorStop(0.7, '#cfe8fb');
    sky.addColorStop(1, '#eef7ff');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = 'rgba(255,250,220,0.9)';
    ctx.beginPath();
    ctx.arc(cw * 0.82, ch * 0.16, 26, 0, Math.PI * 2);
    ctx.fill();

    // far mountains, moving slowly
    for (const m of this.peaks) {
      const px = fx + (m.x - this.camX * m.p) * scale * 0.6;
      const w = m.w * scale * 0.6;
      if (px + w < 0 || px - w > cw) continue;
      const base = ch * (m.p < 0.2 ? 0.62 : 0.72) - (this.camY - this.y) * 0;
      const peak = base - m.h * scale * 0.6;
      ctx.fillStyle = m.c;
      ctx.beginPath();
      ctx.moveTo(px - w, base + 400);
      ctx.lineTo(px - w, base);
      ctx.lineTo(px, peak);
      ctx.lineTo(px + w, base);
      ctx.lineTo(px + w, base + 400);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(px, peak);
      ctx.lineTo(px - w * 0.22, peak + (base - peak) * 0.22);
      ctx.lineTo(px + w * 0.22, peak + (base - peak) * 0.22);
      ctx.fill();
    }

    // trees behind the slope
    for (const tr of lv.trees) {
      if (tr.x < x0 - 60 || tr.x > x1 + 60) continue;
      drawTree(ctx, sx(tr.x), sy(heightAt(lv, tr.x)) + 4, scale * tr.s);
    }

    // the snow
    ctx.beginPath();
    ctx.moveTo(sx(x0), ch + 10);
    const i0 = Math.max(0, Math.floor(x0 / SEG)),
      i1 = Math.min(lv.h.length - 1, Math.ceil(x1 / SEG));
    for (let i = i0; i <= i1; i++) ctx.lineTo(sx(i * SEG), sy(lv.h[i]));
    ctx.lineTo(sx(i1 * SEG), ch + 10);
    ctx.closePath();
    const snow = ctx.createLinearGradient(0, sy(this.camY), 0, ch);
    snow.addColorStop(0, '#ffffff');
    snow.addColorStop(1, '#cfe2f5');
    ctx.fillStyle = snow;
    ctx.fill();
    ctx.strokeStyle = '#a9cbe9';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) ctx[i === i0 ? 'moveTo' : 'lineTo'](sx(i * SEG), sy(lv.h[i]));
    ctx.stroke();

    // icy holes
    for (const h of lv.holes) {
      if (h.b < x0 || h.a > x1) continue;
      const ya = heightAt(lv, h.a),
        yb = heightAt(lv, h.b);
      ctx.fillStyle = '#1d5fa8';
      ctx.beginPath();
      ctx.moveTo(sx(h.a), sy(ya) - 1);
      ctx.lineTo(sx(h.b), sy(yb) - 1);
      ctx.lineTo(sx(h.b - 8), sy(yb - 50));
      ctx.lineTo(sx(h.a + 8), sy(ya - 50));
      ctx.closePath();
      ctx.fill();
      // little waves
      const now = performance.now() / 1000;
      ctx.strokeStyle = 'rgba(200,235,255,0.7)';
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      for (let x = h.a + 6; x < h.b - 6; x += 4) {
        const y = sy(heightAt(lv, x) - 8) + Math.sin(x / 9 + now * 4) * 2 * scale;
        ctx[x === h.a + 6 ? 'moveTo' : 'lineTo'](sx(x), y);
      }
      ctx.stroke();
      // ice edges
      ctx.fillStyle = '#e8f6ff';
      for (const [ex, d] of [
        [h.a, 1],
        [h.b, -1],
      ] as const) {
        const ey = sy(heightAt(lv, ex));
        ctx.beginPath();
        ctx.moveTo(sx(ex) - d * 2 * scale, ey - 3 * scale);
        ctx.lineTo(sx(ex) + d * 12 * scale, ey);
        ctx.lineTo(sx(ex) - d * 2 * scale, ey + 14 * scale);
        ctx.fill();
      }
    }

    // start gate, distance flags, finish banner and the igloo
    this.drawFlagsAndIgloo(sx, sy, scale, x0, x1);

    // rocks and snowmen
    for (const r of lv.rocks) {
      const rx = rockX(r, this.x);
      if (rx < x0 - 40 || rx > x1 + 40) continue;
      const bx = sx(rx),
        by = sy(heightAt(lv, rx));
      if (r.kind === 2) drawSeal(ctx, bx, by, scale, Math.atan(slopeAt(lv, rx)));
      else if (r.kind === 3) drawBall(ctx, bx, by, scale, rx / 20);
      else if (r.kind) drawSnowman(ctx, bx, by, scale);
      else drawRock(ctx, bx, by, scale);
    }

    // fish
    const now = performance.now() / 1000;
    for (const f of lv.fish) {
      if (f.taken || f.x < x0 || f.x > x1) continue;
      drawFish(ctx, sx(f.x), sy(f.y + Math.sin(now * 3 + f.x) * 3), scale, f.gold, now);
    }

    // others, then you on top
    for (const o of this.others.values()) {
      if (o.status === 3 || o.status === 1 || !o.seen) continue;
      if (o.x < x0 - 40 || o.x > x1 + 40) continue;
      ctx.globalAlpha = 0.85;
      this.drawPenguin(sx(o.x), sy(o.y), scale, o.ang, o.color, o.name, false, 0);
      ctx.globalAlpha = 1;
    }
    if (this.splashT <= 0) this.drawPenguin(sx(this.x), sy(this.y), scale, this.ang, this.o.me.color, this.o.me.name, true, this.stun);

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx(p.x), sy(p.y), (p.size * scale) / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (LEVEL.avalanche && this.status === 0) this.drawAvalanche(sx, sy, scale, x0, performance.now() / 1000);

    // falling snow
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const f of this.flakes) {
      const x = (((f.x * cw * 1.2 - this.camX * scale * 0.4 + Math.sin(now + f.s * 6) * 10) % (cw * 1.2)) + cw * 1.2) % (cw * 1.2);
      const y = (f.y * ch + now * (20 + f.s * 30)) % ch;
      ctx.fillRect(x - cw * 0.1, y, 1.5 + f.s * 2, 1.5 + f.s * 2);
    }

    weather(ctx, cw, ch, now, LEVEL.mood, this.camX * scale);
    this.drawRaceBar(cw);

    // countdown
    ctx.textAlign = 'center';
    if (this.t < 0.8) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'SLIDE!';
      const frac = this.t < 0 ? -this.t - Math.floor(-this.t) : 1 - this.t / 0.8;
      ctx.font = `900 ${Math.round(Math.min(cw, 500) * (this.t < 0 ? 0.28 : 0.16) * (0.8 + frac * 0.3))}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(10,40,80,0.8)';
      ctx.fillStyle = this.t < 0 ? '#ffffff' : '#ffd23f';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      ctx.strokeText(text, cw / 2, ch * 0.38);
      ctx.fillText(text, cw / 2, ch * 0.38);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.045))}px system-ui, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(10,40,80,0.7)';
        ctx.fillStyle = '#fff';
        ctx.strokeText(LEVEL.note, cw / 2, ch * 0.38 + 48);
        ctx.fillText(LEVEL.note, cw / 2, ch * 0.38 + 48);
      }
    }

    if (this.bannerT > 0) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(this.banner).width + 28;
      ctx.fillStyle = 'rgba(10,30,60,0.6)';
      roundRect(ctx, cw / 2 - w / 2, 96, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(this.banner, cw / 2, 119);
    }
  }

  /** The wall of tumbling snow behind you, or a white glow at the edge when it's off screen. */
  private drawAvalanche(sx: (x: number) => number, sy: (y: number) => number, s: number, x0: number, now: number) {
    const ctx = this.ctx,
      lv = this.level;
    if (this.snow < x0 - 60) {
      const close = Math.max(0, 1 - (this.x - this.snow) / SNOW_FAR);
      glow(ctx, 0, sy(heightAt(lv, x0 + 60) + 60), (90 + close * 220) * s, '#ffffff', 0.35 + close * 0.6);
      return;
    }
    for (let i = 0; i < 70; i++) {
      const back = (i * 47) % 420;
      const x = this.snow - back + Math.sin(now * 5 + i) * 12;
      const tall = Math.min(230, 40 + back * 0.75);
      const up = ((i * 71 + now * 160) % 100) / 100;
      puff(ctx, sx(x), sy(heightAt(lv, x) + up * tall), (46 + ((i * 31) % 50)) * s, i % 3 ? '#f4f8fd' : '#aebfd4', 0.62);
    }
    for (let i = 0; i < 9; i++) {
      const x = this.snow - 10 - ((i * 53) % 130);
      const y = heightAt(lv, x) + Math.abs(Math.sin(now * 4 + i * 1.7)) * 60 + 8;
      drawBall(ctx, sx(x), sy(y), s * (0.3 + (i % 3) * 0.16), now * 6 + i);
    }
  }

  private drawFlagsAndIgloo(sx: (x: number) => number, sy: (y: number) => number, s: number, x0: number, x1: number) {
    const ctx = this.ctx,
      lv = this.level;
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(11 * Math.max(1, s))}px system-ui, sans-serif`;
    // a little flag every 100 m showing how far is left
    for (let x = 1000; x < FINISH; x += 1000) {
      if (x < x0 || x > x1) continue;
      const bx = sx(x),
        by = sy(heightAt(lv, x));
      ctx.fillStyle = '#5a4a3a';
      ctx.fillRect(bx - 1.5 * s, by - 50 * s, 3 * s, 50 * s);
      ctx.fillStyle = '#ff5a5f';
      ctx.beginPath();
      ctx.moveTo(bx + 1.5 * s, by - 50 * s);
      ctx.lineTo(bx + 30 * s, by - 43 * s);
      ctx.lineTo(bx + 1.5 * s, by - 36 * s);
      ctx.fill();
      ctx.fillStyle = '#2a4a6a';
      ctx.fillText(`${(FINISH - x) / 10} m`, bx + 10 * s, by - 56 * s);
    }
    // the start gate
    if (x0 < 300) {
      const by = sy(heightAt(lv, 0));
      for (const px of [-20, 280]) {
        ctx.fillStyle = '#3a6ea8';
        ctx.fillRect(sx(px) - 3 * s, by - 90 * s, 6 * s, 90 * s);
      }
      ctx.fillStyle = '#3a6ea8';
      ctx.fillRect(sx(-20), by - 96 * s, (300 * s), 22 * s);
      ctx.fillStyle = '#fff';
      ctx.fillText('START', sx(130), by - 80 * s);
    }
    // the finish: a checkered banner, then the igloo
    if (FINISH + 400 > x0 && FINISH - 100 < x1) {
      const by = sy(heightAt(lv, FINISH));
      ctx.fillStyle = '#444';
      ctx.fillRect(sx(FINISH) - 2 * s, by - 110 * s, 4 * s, 110 * s);
      const cell = 10 * s;
      for (let r = 0; r < 2; r++)
        for (let q = 0; q < 8; q++) {
          ctx.fillStyle = (r + q) % 2 ? '#111' : '#fff';
          ctx.fillRect(sx(FINISH) + q * cell, by - 110 * s + r * cell, cell, cell);
        }
      drawIgloo(ctx, sx(FINISH + 200), sy(heightAt(lv, FINISH + 200)), s);
    }
  }

  private drawPenguin(x: number, y: number, s: number, ang: number, color: string, name: string, me: boolean, stun: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    // lying on its belly along the snow (screen y is flipped)
    ctx.rotate(-ang + (stun > 0 ? Math.sin(stun * 30) * 0.5 : 0));
    const k = s;
    // feet at the back
    ctx.fillStyle = '#ff9a1a';
    ctx.beginPath();
    ctx.ellipse(-20 * k, -4 * k, 5 * k, 3 * k, 0.4, 0, Math.PI * 2);
    ctx.fill();
    // body
    ctx.fillStyle = '#1b2230';
    ctx.beginPath();
    ctx.ellipse(-2 * k, -11 * k, 19 * k, 10.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    // belly on the snow
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-1 * k, -6 * k, 15 * k, 5.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    // flipper (flaps when you push)
    const f = Math.sin(this.flap) * 0.6;
    ctx.fillStyle = '#121822';
    ctx.beginPath();
    ctx.ellipse(-4 * k, -14 * k, 9 * k, 3.2 * k, 0.25 + (me ? f : 0), 0, Math.PI * 2);
    ctx.fill();
    // head
    ctx.fillStyle = '#1b2230';
    ctx.beginPath();
    ctx.arc(16 * k, -15 * k, 8.5 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(19 * k, -13.5 * k, 5 * k, 5.5 * k, 0, 0, Math.PI * 2);
    ctx.fill();
    // eye
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(20 * k, -16 * k, 1.8 * k, 0, Math.PI * 2);
    ctx.fill();
    // beak
    ctx.fillStyle = '#ff9a1a';
    ctx.beginPath();
    ctx.moveTo(23.5 * k, -15 * k);
    ctx.lineTo(31 * k, -13 * k);
    ctx.lineTo(23.5 * k, -11 * k);
    ctx.fill();
    // a scarf in your color
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(9.5 * k, -12 * k, 3.2 * k, 8 * k, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8 * k, -18 * k);
    ctx.lineTo(-4 * k, -26 * k + Math.sin(this.flap * 0.7) * 2 * k);
    ctx.lineTo(-2 * k, -21 * k);
    ctx.closePath();
    ctx.fill();
    // a bobble hat in your color too
    ctx.beginPath();
    ctx.arc(15 * k, -21 * k, 6.5 * k, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(15 * k, -28.5 * k, 2.6 * k, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(10,30,60,0.75)';
    const label = me ? 'YOU' : name;
    ctx.strokeText(label, x, y - 40 * s);
    ctx.fillStyle = me ? '#fff' : color;
    ctx.fillText(label, x, y - 40 * s);
  }

  /** A bar under the top buttons: the hill from start to igloo, a dot per penguin. */
  private drawRaceBar(cw: number) {
    const ctx = this.ctx;
    const left = 30,
      right = cw - 44,
      y = 76;
    const bx = (x: number) => left + (Math.max(0, Math.min(FINISH, x)) / FINISH) * (right - left);
    ctx.fillStyle = 'rgba(10,30,60,0.35)';
    roundRect(ctx, left - 6, y - 4, right - left + 12, 8, 4);
    ctx.fill();
    ctx.font = '16px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('🏁', right + 16, y + 6);
    const dot = (x: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx(x), y, big ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && o.status !== 3) dot(o.status === 2 ? FINISH : o.tx, o.color, false);
    dot(this.x, this.o.me.color, true);
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#6a4a2a';
  ctx.fillRect(x - 3 * s, y - 12 * s, 6 * s, 12 * s);
  for (let i = 0; i < 3; i++) {
    const w = (26 - i * 6) * s,
      by = y - 10 * s - i * 16 * s;
    ctx.fillStyle = '#2f7a4f';
    ctx.beginPath();
    ctx.moveTo(x - w, by);
    ctx.lineTo(x, by - 26 * s);
    ctx.lineTo(x + w, by);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.45, by - 14 * s);
    ctx.lineTo(x, by - 26 * s);
    ctx.lineTo(x + w * 0.45, by - 14 * s);
    ctx.fill();
  }
}

function drawRock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#6f7887';
  ctx.beginPath();
  ctx.moveTo(x - 18 * s, y + 3 * s);
  ctx.lineTo(x - 14 * s, y - 14 * s);
  ctx.lineTo(x - 2 * s, y - 23 * s);
  ctx.lineTo(x + 12 * s, y - 17 * s);
  ctx.lineTo(x + 18 * s, y + 3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(x - 12 * s, y - 15 * s);
  ctx.lineTo(x - 2 * s, y - 23 * s);
  ctx.lineTo(x + 10 * s, y - 17 * s);
  ctx.lineTo(x - 2 * s, y - 18 * s);
  ctx.closePath();
  ctx.fill();
}

function drawSnowman(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#b8d0ea';
  ctx.lineWidth = 1.5 * s;
  for (const [cy, r] of [
    [-11, 12],
    [-29, 8],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y + cy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(x - 4 * s, y - 31 * s, 1.4 * s, 0, Math.PI * 2);
  ctx.arc(x + 1 * s, y - 31 * s, 1.4 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff8a1a';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y - 28 * s);
  ctx.lineTo(x - 15 * s, y - 27 * s);
  ctx.lineTo(x - 6 * s, y - 26 * s);
  ctx.fill();
  ctx.fillStyle = '#2a2a2a';
  ctx.fillRect(x - 7 * s, y - 38 * s, 14 * s, 3 * s);
  ctx.fillRect(x - 4.5 * s, y - 46 * s, 9 * s, 8 * s);
}

function drawFish(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, gold: boolean, now: number) {
  if (gold) {
    ctx.fillStyle = `rgba(255,220,80,${0.3 + Math.sin(now * 6) * 0.15})`;
    ctx.beginPath();
    ctx.arc(x, y, 20 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  const k = gold ? s * 1.3 : s;
  ctx.fillStyle = gold ? '#ffc61a' : '#4aa3e8';
  ctx.beginPath();
  ctx.ellipse(x, y, 10 * k, 5.5 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 7 * k, y);
  ctx.lineTo(x + 15 * k, y - 6 * k);
  ctx.lineTo(x + 15 * k, y + 6 * k);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x - 5 * k, y - 1.5 * k, 1.8 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(x - 5.3 * k, y - 1.5 * k, 0.9 * k, 0, Math.PI * 2);
  ctx.fill();
}

function drawIgloo(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = '#f4fbff';
  ctx.strokeStyle = '#9fc3e6';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(x, y, 80 * s, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  for (const r of [26, 52]) {
    const yy = y - r * s;
    const half = Math.sqrt(80 * 80 - r * r) * s;
    ctx.moveTo(x - half, yy);
    ctx.lineTo(x + half, yy);
  }
  ctx.stroke();
  ctx.fillStyle = '#2a3a52';
  ctx.beginPath();
  ctx.arc(x - 30 * s, y, 20 * s, Math.PI, 0);
  ctx.fill();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

/** A seal asleep on the snow. */
function drawSeal(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, lean: number) {
  shadow(ctx, x, y, 34 * s, 6 * s, 0.5);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-lean);
  ctx.scale(s, s);
  const coat = '#7c8088';
  const breath = Math.sin(performance.now() / 700 + x) * 0.6;
  solid(ctx, outline([[24, -6], [38, -15], [36, -7], [40, -1], [28, -2]]), '#4a4d55');
  solid(ctx, tube([[30, -5], [10, -9 - breath], [-12, -9], [-26, -9]], [3, 9 + breath, 9, 7]), coat);
  solid(ctx, outline([[-6, -5], [4, -4], [8, 1], [-4, 0]]), '#4a4d55');
  ctx.strokeStyle = '#15161a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-27, -11, 2, 0.2, 2.9);
  ctx.moveTo(-32, -7);
  ctx.lineTo(-40, -9);
  ctx.moveTo(-32, -6);
  ctx.lineTo(-40, -5);
  ctx.stroke();
  ctx.fillStyle = '#15161a';
  ctx.beginPath();
  ctx.ellipse(-33, -9, 2, 1.5, 0, 0, 7);
  ctx.fill();
  ctx.restore();
}

/** A big rolling snowball, standing on y. */
function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, turn: number) {
  const r = 21 * s;
  shadow(ctx, x, y, r * 1.1, r * 0.25, 0.45);
  ctx.save();
  ctx.translate(x, y - r);
  ctx.rotate(-turn);
  ctx.fillStyle = fillOf('snow');
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 7);
  ctx.fill();
  // clumps that show it turning
  for (let i = 0; i < 6; i++) puff(ctx, Math.cos(i * 2.4) * r * 0.6, Math.sin(i * 2.4) * r * 0.6, r * 0.42, i % 2 ? '#b9d0ea' : '#ffffff', 0.6);
  ctx.restore();
  ctx.strokeStyle = '#a9c0da';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.arc(x, y - r, r, 0, 7);
  ctx.stroke();
}
