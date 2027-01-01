import { write } from '../../../shared/icons';
import { weather } from '../../../shared/levels';
import { CANOPY, DART_Y, END, LEVEL, WATER, buildLevel, dartGone, rng, snakeX, sway, worth, type Level, type Plat, type Vine } from './level';
import { sfx } from './audio';
import { bevel, crown, fillOf, finish, glow as light, person, puff, shadow, snake, solid, outline, tree, water } from '../../../shared/real';

// One run through the jungle: your explorer, everyone else's (as their devices report them), the vines,
// the river and the temple at the end.

const R = 13; // explorer radius
const SPEED = 260;
const JUMP = 720;
const G = 1900;
const MAX_FALL = 1150;
/** Gravity on a vine. Stronger than real so swings feel snappy. */
const GS = 2300;
/** How hard holding ◀ ▶ pumps a swing. */
const PUMP = 2.6;
const MAX_SWING = 1.4;
/** Extra lift when you let go of a vine. */
const RELEASE_LIFT = 240;
/** The slowest you leave a vine at. */
const MIN_FLING = 340;
const COUNTDOWN = 3;
const STEP = 1 / 120;
/** Seconds in the river before you're back on the last bit of ground. */
const SPLASH = 1.1;
/** Seconds everyone else gets once someone reaches the temple. */
export const HURRY = 30;
/** Seconds you can't be hurt again after a bite or a dart, and how much treasure you drop. */
const OUCH = 1.6;
const OUCH_LOSS = 2;
/** How far a dart flies. */
const DART_REACH = 620;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 exploring, 1 in the river (back in a moment), 2 reached the temple, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

/** What a device sends about its explorer: x, y, face, status, vine (-1: none), treasure. */
export type Snap = [number, number, number, Status, number, number];

export interface Outcome {
  done: boolean;
  /** Seconds from GO to the temple door (or to the end of the race). */
  time: number;
  /** How far you got, in world units. */
  dist: number;
  /** Gems are worth 1, golden idols 5. */
  gems: number;
}

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  face: number;
  status: Status;
  vine: number;
  gems: number;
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

/** Hooks up the on-screen buttons (hold to run or swing, tap to jump or let go). */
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
  others: Racer[];
  /** When you reach the temple, or the race runs out of time for you. */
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
  /** Race time when the race ends for anyone not at the temple yet. */
  deadline = LEVEL.time;
  // your explorer
  x = 120;
  y = 0;
  vx = 0;
  vy = 0;
  face = 1;
  status: Status = 0;
  gems = 0;
  /** Index of the vine you're holding (-1: none). */
  vine = -1;
  private theta = 0;
  private omega = 0;
  private vlen = 0;
  private lastVine = -1;
  private letGoAt = -9;
  private ground: Plat | null = null;
  private coyote = 0;
  private buffer = 0;
  private squash = 0;
  private ouch = 0;
  private splashT = 0;
  private finishTime = 0;
  private ended = false;
  // the rest
  readonly others = new Map<number, Other>();
  private parts: Particle[] = [];
  private camX = 0;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private trees: { x: number; w: number; h: number; p: number; c: string }[] = [];
  private leaves: { x: number; r: number; dy: number }[] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.level = buildLevel(o.seed);
    // start in a row so nobody hides behind anyone
    const all = [o.me, ...o.others].sort((a, b) => a.id - b.id);
    const slotX = (i: number) => 60 + i * 34;
    this.x = slotX(all.findIndex(r => r.id === o.me.id));
    for (const r of o.others) {
      const x = slotX(all.findIndex(a => a.id === r.id));
      this.others.set(r.id, { ...r, x, y: 0, tx: x, ty: 0, face: 1, status: 0, vine: -1, gems: 0, seen: false });
    }
    const br = rng(o.seed ^ 0x5bd1e995);
    const greens = ['#1f4d33', '#24583a', '#2b6342'];
    for (let i = 0; i < 70; i++) {
      const p = i % 2 ? 0.25 : 0.5;
      this.trees.push({ x: br() * (END + 2000) * p, w: 16 + br() * 26, h: 200 + br() * 300, p, c: greens[Math.floor(br() * 3)] });
    }
    for (let x = -800; x < END + 1400; x += 34 + br() * 20) this.leaves.push({ x, r: 26 + br() * 26, dy: br() * 30 });
    this.camX = this.x - 200;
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
    return [Math.round(this.x), Math.round(this.y), this.face, this.status, this.vine, this.gems];
  }

  setOther(id: number, x: number, y: number, face: number, status: Status, vine: number, gems: number) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen || Math.abs(p.tx - x) > 400) {
      p.x = x;
      p.y = y;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    p.face = face;
    if (p.status === 0 && status === 1) this.splash(x, p.color);
    if (p.status !== 2 && status === 2) this.show(`${p.name} found the temple! 🛕`);
    p.status = status;
    p.vine = vine;
    p.gems = gems;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  /** Someone reached the temple: everyone else has HURRY seconds left. */
  hurry() {
    if (this.deadline > this.t + HURRY) {
      this.deadline = Math.max(0, this.t) + HURRY;
      if (this.status !== 2) this.show(`Hurry! ${HURRY} seconds left!`);
    }
  }

  show(text: string, time = 2.4) {
    this.banner = text;
    this.bannerT = time;
  }

  /** Place among everyone still in the race: at the temple first, then by how far they got. */
  place(): number {
    const score = (s: Status, x: number) => (s === 2 ? 1e6 : s === 3 ? -1e9 : x);
    const mine = score(this.status, this.x);
    let p = 1;
    for (const o of this.others.values()) if (score(o.status, o.tx) > mine) p++;
    return p;
  }

  get timeLeft() {
    return this.deadline - this.t;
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
      return;
    } else if (prevT < 0) sfx.beep(true);

    if (!this.ended && this.status !== 2 && this.t >= this.deadline) {
      this.ended = true;
      this.vine = -1;
      this.o.onOutcome({ done: false, time: this.t, dist: Math.min(END, this.x), gems: this.gems });
    }
    if (this.ended) return;

    if (this.status === 1) {
      this.splashT -= dt;
      if (this.splashT <= 0) this.respawn();
      return;
    }
    if (this.status !== 0) {
      // at the temple: walk into the door
      this.x += (END + 40 - this.x) * Math.min(1, dt * 3);
      return;
    }

    const dir = dirHeld();
    if (dir) this.face = dir;
    if (jumpEdge) {
      this.buffer = 0.13;
      jumpEdge = false;
    }
    this.buffer -= dt;

    if (this.vine >= 0) this.swing(dt, dir);
    else this.move(dt, dir);

    this.ouch -= dt;
    if (this.ouch <= 0 && this.vine < 0) this.dangers();

    // treasure
    for (const tr of this.level.treasures) {
      if (tr.taken || Math.abs(tr.x - this.x) > 40) continue;
      if (Math.hypot(tr.x - this.x, tr.y - (this.y + R)) < 28) {
        tr.taken = true;
        this.gems += worth(tr.kind);
        if (tr.kind === 'idol') {
          sfx.idol();
          this.show('🗿 Golden idol! +5');
          this.sparkle(tr.x, tr.y, '#ffd23f', 30);
        } else {
          sfx.gem();
          this.sparkle(tr.x, tr.y, '#6ff0ff', 8);
        }
      }
    }

    if (this.x >= END) {
      this.status = 2;
      this.vine = -1;
      this.finishTime = this.t;
      sfx.win();
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.firework(), i * 250);
      this.o.onOutcome({ done: true, time: this.t, dist: END, gems: this.gems });
      return;
    }

    if (this.y < WATER) {
      this.status = 1;
      this.splashT = SPLASH;
      this.vine = -1;
      this.splash(this.x, this.o.me.color);
      this.shake = 0.3;
      sfx.splash();
      navigator.vibrate?.(120);
    }
  }

  /** Snakes and darts knock you back and make you drop a little treasure. */
  private dangers() {
    let from = 0;
    if (this.y < 14 && this.y > -2) for (const s of this.level.snakes) if (Math.abs(snakeX(s, this.t) - this.x) < R + 16) from = 1;
    for (const h of this.level.heads) {
      const gone = dartGone(h, this.t);
      if (gone < DART_REACH && Math.abs(h.x - 20 - gone - this.x) < R + 8 && this.y < DART_Y + 5 && this.y + R * 2.6 > DART_Y) from = 2;
    }
    if (!from) return;
    this.ouch = OUCH;
    const lost = Math.min(OUCH_LOSS, this.gems);
    this.gems -= lost;
    this.vx = -260;
    this.vy = 330;
    this.ground = null;
    this.shake = 0.3;
    sfx.splash();
    navigator.vibrate?.(120);
    this.sparkle(this.x, this.y + R, '#ff6a4a', 14);
    this.show((from === 1 ? 'A snake!' : 'A dart!') + (lost ? ` You dropped ${lost} 💎` : ' Jump over it.'));
  }

  private move(dt: number, dir: number) {
    // running is snappy; a fling off a vine keeps its speed for a while
    const fast = !this.ground && Math.abs(this.vx) > SPEED && (dir === 0 || dir === Math.sign(this.vx));
    if (fast) this.vx *= 1 - 0.4 * dt;
    else this.vx += (dir * SPEED - this.vx) * Math.min(1, dt * (this.ground ? 20 : 5));

    this.coyote = this.ground ? 0.1 : this.coyote - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.vy = JUMP;
      this.ground = null;
      this.coyote = 0;
      this.buffer = 0;
      sfx.jump();
    }
    const g = this.vy > 0 && jumpHeld() ? G : G * 1.8;
    if (!this.ground) this.vy = Math.max(-MAX_FALL, this.vy - g * dt);

    this.x = Math.max(R, this.x + this.vx * dt);
    const prevY = this.y;
    if (!this.ground) this.y += this.vy * dt;

    if (this.ground) {
      const p = this.ground;
      if (this.x < p.x0 - R * 0.5 || this.x > p.x1 + R * 0.5) {
        this.ground = null;
        this.coyote = 0.1;
      } else this.y = p.y;
    } else if (this.vy <= 0) {
      let best: Plat | null = null;
      for (const p of this.level.plats) {
        if (p.y > prevY + 0.01 || p.y < this.y) continue;
        if (this.x < p.x0 - R * 0.5 || this.x > p.x1 + R * 0.5) continue;
        if (!best || p.y > best.y) best = p;
      }
      if (best) {
        this.y = best.y;
        this.vy = 0;
        this.ground = best;
        this.squash = 0.12;
      }
    }

    // in a river gap, the banks are walls, but if you only just missed you scramble up
    if (this.y < -2) {
      for (const p of this.level.plats) {
        if (p.kind !== 'ground' || this.x < p.x0 - R || this.x > p.x1 + R) continue;
        const left = this.x < (p.x0 + p.x1) / 2;
        if (this.y > -20) {
          this.x = left ? p.x0 + 2 : p.x1 - 2;
          this.y = 0;
          this.vy = 0;
          this.ground = p;
          this.squash = 0.12;
        } else {
          this.x = left ? p.x0 - R : p.x1 + R;
          this.vx = 0;
        }
      }
    }

    // grab a vine on the way past
    if (!this.ground) {
      const cx = this.x,
        cy = this.y + R;
      for (let i = 0; i < this.level.vines.length; i++) {
        const v = this.level.vines[i];
        if (Math.abs(v.ax - cx) > v.len + 40) continue;
        if (i === this.lastVine && this.t - this.letGoAt < 0.45) continue;
        const a = sway(v, this.t);
        const bx = v.ax + Math.sin(a) * v.len,
          by = v.ay - Math.cos(a) * v.len;
        if (segDist(cx, cy, v.ax, v.ay, bx, by) > R + 12) continue;
        this.grab(i, v);
        break;
      }
    }
  }

  private grab(i: number, v: Vine) {
    const cx = this.x,
      cy = this.y + R;
    const dx = cx - v.ax,
      dy = cy - v.ay;
    this.vlen = Math.max(70, Math.min(v.len, Math.hypot(dx, dy)));
    this.theta = Math.atan2(dx, -dy);
    // keep the speed you had, along the swing, plus a little push
    this.omega = ((this.vx * Math.cos(this.theta) + this.vy * Math.sin(this.theta)) / this.vlen) * 1.15;
    this.vine = i;
    this.ground = null;
    this.buffer = 0;
    sfx.grab();
    this.placeOnVine();
  }

  private swing(dt: number, dir: number) {
    let alpha = -(GS / this.vlen) * Math.sin(this.theta);
    // pumping works best in the direction you're already swinging
    if (dir) alpha += dir * PUMP * (Math.sign(this.omega) === dir ? 1 : 0.45);
    this.omega += alpha * dt;
    this.omega *= 1 - 0.12 * dt;
    this.theta += this.omega * dt;
    if (Math.abs(this.theta) > MAX_SWING) {
      this.theta = Math.sign(this.theta) * MAX_SWING;
      this.omega = 0;
    }
    if (Math.abs(this.omega) > 0.05) this.face = this.omega > 0 ? 1 : -1;
    this.placeOnVine();
    if (this.buffer > 0) {
      // let go: fly off along the swing
      const sp = this.vlen * this.omega;
      this.vx = Math.cos(this.theta) * sp;
      this.vy = Math.sin(this.theta) * sp + RELEASE_LIFT;
      // even an early let-go flies a fair way, so younger players aren't stuck
      const way = Math.abs(this.omega) > 0.2 ? Math.sign(this.omega) : dir || this.face;
      if (this.vx * way < MIN_FLING) this.vx = way * MIN_FLING;
      this.vy = Math.max(this.vy, 330);
      this.lastVine = this.vine;
      this.letGoAt = this.t;
      this.vine = -1;
      this.buffer = 0;
      sfx.jump();
    }
  }

  private placeOnVine() {
    const v = this.level.vines[this.vine];
    this.x = v.ax + Math.sin(this.theta) * this.vlen;
    this.y = v.ay - Math.cos(this.theta) * this.vlen - R;
    this.vx = 0;
    this.vy = 0;
  }

  private respawn() {
    let cp = this.level.checkpoints[0];
    for (const c of this.level.checkpoints) if (c <= this.x) cp = c;
    this.x = cp + 40;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.ground = null;
    this.status = 0;
    this.show('Splash! Try that again 🐊');
  }

  private splash(x: number, color: string) {
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.15 + Math.random() * 0.7),
        v = 150 + Math.random() * 300;
      this.parts.push({ x, y: WATER + 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8, max: 0.8, color: i % 4 ? '#9fe6ff' : color, size: 3 + Math.random() * 4, grav: 1100 });
    }
  }

  private sparkle(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 60 + Math.random() * 160;
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, max: 0.6, color: i % 2 ? color : '#fff', size: 3, grav: 200 });
    }
  }

  private firework() {
    const x = END - 150 + Math.random() * 300,
      y = 300 + Math.random() * 120;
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
    // fireflies
    if (Math.random() < dt * 3) {
      this.parts.push({ x: this.camX + Math.random() * 900, y: 40 + Math.random() * 300, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 2.5, max: 2.5, color: '#eaff8a', size: 2.5, grav: 0 });
    }
    this.squash = Math.max(0, this.squash - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.bannerT -= dt;
  }

  /** Who the camera follows: you, or once you're done, whoever is furthest along and still going. */
  private focus(): { x: number; name?: string } {
    if (this.status !== 2 && !this.ended) return { x: this.x };
    let best: Other | null = null;
    for (const o of this.others.values()) if ((o.status === 0 || o.status === 1) && o.seen && (!best || o.x > best.x)) best = o;
    return best && this.status !== 2 ? { x: best.x, name: best.name } : { x: this.status === 2 ? END : this.x };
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
    const s = Math.min(ch / 600, cw / 460);
    const viewW = cw / s;
    const f = this.focus();
    const want = Math.min(f.x - viewW * 0.34, END + 600 - viewW);
    this.camX += (want - this.camX) * 0.12;
    const camX = this.camX;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;
    // the ground sits above the on-screen buttons
    // (on a tall phone, the treetops stay near the top instead of a big dark band)
    const groundY = Math.min(ch - Math.max(90 * s, 120), 70 + (CANOPY + 30) * s);
    const sx = (x: number) => (x - camX) * s + shake;
    const sy = (y: number) => groundY - y * s;
    const t = Math.max(0, this.t);
    const now = performance.now() / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky glow through the trees
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#1c2c20');
    sky.addColorStop(0.45, '#6f8468');
    sky.addColorStop(0.8, '#d3cf9c');
    sky.addColorStop(1, '#8a9468');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    // far trees
    for (const tr of this.trees) {
      const x = (tr.x - camX * tr.p) * s;
      if (x < -tr.w * s || x > cw + 10) continue;
      const far = tr.p < 0.3;
      const tw = tr.w * s * (far ? 0.7 : 1);
      ctx.fillStyle = fillOf(ctx, 'bark', x, 0, 120 * s);
      ctx.fillRect(x, 0, tw, ch);
      const round = ctx.createLinearGradient(x, 0, x + tw, 0);
      round.addColorStop(0, far ? 'rgba(168,176,136,0.8)' : 'rgba(226,214,160,0.35)');
      round.addColorStop(0.4, far ? 'rgba(140,150,116,0.75)' : 'rgba(20,26,14,0.2)');
      round.addColorStop(1, far ? 'rgba(110,122,94,0.85)' : 'rgba(8,12,6,0.8)');
      ctx.fillStyle = round;
      ctx.fillRect(x, 0, tw, ch);
    }
    // undergrowth and mist between the trunks
    for (let i = 0; i < 16; i++) {
      const span = cw + 300 * s;
      const px = ((((i * 137 * s - camX * 0.45 * s) % span) + span) % span) - 150 * s;
      tree(ctx, px, groundY + 40 * s, (120 + ((i * 53) % 90)) * s, i, i % 3 ? 'broad' : 'palm', 0.3, '#8a9670');
    }
    for (let i = 0; i < 9; i++) puff(ctx, ((i * 0.37 + now * 0.006) % 1.2) * cw, groundY - (30 + ((i * 47) % 160)) * s, 170 * s, '#e6e2bc', 0.2);
    // sunbeams
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) {
      const bx = ((((i * 0.27 - camX * 0.0002) % 1.2) + 1.2) % 1.2) * cw;
      const beam = ctx.createLinearGradient(bx, 0, bx + groundY * 0.5, groundY);
      beam.addColorStop(0, `rgba(255,236,170,${0.16 + 0.05 * Math.sin(now * 0.7 + i)})`);
      beam.addColorStop(1, 'rgba(255,236,170,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx + 46 * s, 0);
      ctx.lineTo(bx + groundY * 0.5 + 110 * s, groundY);
      ctx.lineTo(bx + groundY * 0.5, groundY);
      ctx.fill();
    }
    ctx.restore();

    // the river, under everything
    const wy = sy(WATER + 14);
    water(ctx, 0, wy, cw, ch, now, s, ['#b7bd94', '#5c6e4a', '#141d12']);

    // crocodiles
    for (const cr of this.level.crocs) {
      const x = sx(cr.x);
      if (x < -80 || x > cw + 80) continue;
      this.drawCroc(x, wy, s, cr.ph + now);
    }

    // vines
    for (let i = 0; i < this.level.vines.length; i++) {
      const v = this.level.vines[i];
      if (sx(v.ax) < -v.len * s || sx(v.ax) > cw + v.len * s) continue;
      let ex: number, ey: number;
      if (i === this.vine) {
        ex = this.x;
        ey = this.y + R;
      } else {
        const held = [...this.others.values()].find(o => o.vine === i && o.status === 0);
        if (held) {
          ex = held.x;
          ey = held.y + R;
        } else {
          const a = sway(v, t);
          ex = v.ax + Math.sin(a) * v.len;
          ey = v.ay - Math.cos(a) * v.len;
        }
      }
      this.drawVine(sx(v.ax), sy(v.ay), sx(ex), sy(ey), s);
    }

    // temple
    this.drawTemple(sx(END), sy(0), s);

    // ground, branches, rocks
    for (const p of this.level.plats) {
      const x0 = sx(p.x0),
        x1 = sx(p.x1);
      if (x1 < -20 || x0 > cw + 20) continue;
      this.drawPlat(p, x0, x1, sy(p.y), s, ch);
    }

    // snakes, and stone heads with their darts
    for (const sn of this.level.snakes) {
      const x = snakeX(sn, t);
      if (sx(x) > -60 && sx(x) < cw + 60) snake(ctx, sx(x), sy(7), 15 * s, '#8a7a30');
    }
    for (const h of this.level.heads) {
      if (sx(h.x) < -DART_REACH * s || sx(h.x) > cw + DART_REACH * s) continue;
      drawHead(ctx, sx(h.x), sy(0), s, dartGone(h, t) > DART_REACH);
      const gone = dartGone(h, t);
      if (this.t > 0 && gone < DART_REACH) drawDart(ctx, sx(h.x - 20 - gone), sy(DART_Y), s);
    }

    // treasure
    for (const tr of this.level.treasures) {
      if (tr.taken) continue;
      const x = sx(tr.x);
      if (x < -30 || x > cw + 30) continue;
      const bob = Math.sin(now * 3 + tr.x) * 3 * s;
      if (tr.kind === 'gem') drawGem(ctx, x, sy(tr.y) + bob, s);
      else drawIdol(ctx, x, sy(tr.y - 18), s, now);
    }

    // canopy on top
    // when the treetops are above the screen, the leaves still hang along the top edge
    const cy = Math.max(sy(CANOPY), 22);
    ctx.fillStyle = fillOf(ctx, 'leaves', -camX * s, 0, 130 * s);
    ctx.fillRect(0, 0, cw, cy + 6 * s);
    this.leaves.forEach((l, i) => {
      const x = sx(l.x);
      if (x < -60 * s || x > cw + 60 * s) return;
      crown(ctx, x, cy + l.dy * s * 0.6 - 4 * s, l.r * 1.15 * s, i, 92);
    });

    // others, then you on top
    for (const o of this.others.values()) {
      if (o.status === 1 || o.status === 3 || !o.seen) continue;
      this.drawExplorer(sx(o.x), sy(o.y), s, o.color, o.face, o.name, false, o.vine >= 0);
    }
    if (this.status !== 1) this.drawExplorer(sx(this.x), sy(this.y), s, this.o.me.color, this.face, this.o.me.name, true, this.vine >= 0);

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(sx(p.x) - (p.size * s) / 2, sy(p.y) - (p.size * s) / 2, p.size * s, p.size * s);
    }
    ctx.globalAlpha = 1;

    finish(ctx, cw, ch, 'rgba(255,226,150,0.16)', 0.6);
    weather(ctx, cw, ch, now, LEVEL.mood, this.camX * s, 0.75);

    // friends off screen: an arrow at the side
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    for (const o of this.others.values()) {
      if (o.status !== 0 || !o.seen) continue;
      const x = sx(o.x);
      if (x > 0 && x < cw) continue;
      const right = x >= cw;
      const ex = right ? cw - 14 : 14,
        ey = Math.max(130, Math.min(groundY - 30, sy(o.y + 30)));
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.moveTo(ex + (right ? 10 : -10), ey);
      ctx.lineTo(ex + (right ? -4 : 4), ey - 8);
      ctx.lineTo(ex + (right ? -4 : 4), ey + 8);
      ctx.fill();
      ctx.textAlign = right ? 'right' : 'left';
      write(ctx, o.name, ex + (right ? -8 : 8), ey - 12);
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
      ctx.strokeStyle = 'rgba(10,40,10,0.8)';
      ctx.fillStyle = this.t < 0 ? '#ffe066' : '#8aff5a';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      write(ctx, text, cw / 2, ch * 0.4, undefined, 'stroke');
      write(ctx, text, cw / 2, ch * 0.4);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.045))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.fillText('Swing on the vines to the hidden temple!', cw / 2, ch * 0.4 + 48);
      }
    }

    // banner
    let banner = this.bannerT > 0 ? this.banner : '';
    if (!banner && this.status === 2 && this.others.size) banner = 'You found the temple! 🛕';
    if (!banner && this.ended && f.name) banner = `Watching ${f.name}`;
    if (banner) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(banner).width + 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, cw / 2 - w / 2, 96, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      write(ctx, banner, cw / 2, 119);
    }
  }

  private drawVine(ax: number, ay: number, bx: number, by: number, s: number) {
    const ctx = this.ctx;
    ctx.strokeStyle = '#4b4a26';
    ctx.lineWidth = 4 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    // a slight sag
    ctx.quadraticCurveTo((ax + bx) / 2 + 8 * s, (ay + by) / 2, bx, by);
    ctx.stroke();
    ctx.fillStyle = '#5f7a30';
    for (let k = 1; k < 6; k++) {
      const q = k / 6;
      const x = ax + (bx - ax) * q,
        y = ay + (by - ay) * q;
      ctx.beginPath();
      ctx.ellipse(x + (k % 2 ? 5 : -5) * s, y, 5 * s, 2.5 * s, k % 2 ? 0.5 : -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPlat(p: Plat, x0: number, x1: number, y: number, s: number, ch: number) {
    const ctx = this.ctx;
    const w = x1 - x0;
    if (p.kind === 'ground') {
      ctx.fillStyle = fillOf(ctx, 'dirt', x0, y, 150 * s);
      ctx.fillRect(x0, y, w, ch - y);
      const deep = ctx.createLinearGradient(0, y, 0, ch);
      deep.addColorStop(0, 'rgba(14,10,4,0.1)');
      deep.addColorStop(1, 'rgba(14,10,4,0.8)');
      ctx.fillStyle = deep;
      ctx.fillRect(x0, y, w, ch - y);
      ctx.fillStyle = fillOf(ctx, 'grass', x0, y, 90 * s);
      ctx.beginPath();
      ctx.moveTo(x0 - 2 * s, y);
      for (let k = 0; k < w; k += 5 * s) {
        const q = Math.round(k / (5 * s));
        ctx.lineTo(x0 + k, y);
        ctx.lineTo(x0 + k + (2 + (q % 3)) * s, y - (4 + ((q * 13) % 8)) * s);
      }
      ctx.lineTo(x1 + 2 * s, y);
      for (let k = w; k > 0; k -= 9 * s) ctx.lineTo(x0 + k, y + (9 + ((Math.round(k / (9 * s)) * 7) % 9)) * s);
      ctx.fill();
    } else if (p.kind === 'branch') {
      ctx.fillStyle = fillOf(ctx, 'bark', x0, y, 60 * s);
      roundRect(ctx, x0, y, w, 13 * s, 6 * s);
      ctx.fill();
      const log = ctx.createLinearGradient(0, y, 0, y + 13 * s);
      log.addColorStop(0, 'rgba(255,230,170,0.45)');
      log.addColorStop(0.4, 'rgba(0,0,0,0)');
      log.addColorStop(1, 'rgba(0,0,0,0.75)');
      ctx.fillStyle = log;
      ctx.fill();
      crown(ctx, x1 - 6 * s, y - 1 * s, 11 * s, x1 | 0);
    } else {
      ctx.fillStyle = fillOf(ctx, 'rock', x0, y, 110 * s);
      ctx.beginPath();
      ctx.ellipse((x0 + x1) / 2, y + 14 * s, w / 2, 26 * s, 0, Math.PI, 0);
      ctx.lineTo(x1, y + 60 * s);
      ctx.lineTo(x0, y + 60 * s);
      ctx.fill();
      const face = ctx.createLinearGradient(x0, y, x1, y + 50 * s);
      face.addColorStop(0, 'rgba(255,240,200,0.3)');
      face.addColorStop(0.4, 'rgba(0,0,0,0)');
      face.addColorStop(1, 'rgba(0,0,0,0.75)');
      ctx.fillStyle = face;
      ctx.fill();
      ctx.fillStyle = fillOf(ctx, 'grass', x0, y, 60 * s);
      roundRect(ctx, x0 + w * 0.2, y - 2 * s, w * 0.6, 5 * s, 3 * s);
      ctx.fill();
    }
  }

  private drawTemple(x: number, gy: number, s: number) {
    const ctx = this.ctx;
    if (x < -400 * s || x > this.o.canvas.clientWidth + 400 * s) return;
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const w = (440 - i * 70) * s,
        h = 52 * s;
      ctx.fillStyle = fillOf(ctx, 'stone', x + i * 31, gy, 150 * s, i % 2 ? '#a8a284' : '#b8b294');
      ctx.fillRect(x + 40 * s - w / 2, gy - (i + 1) * h, w, h);
      bevel(ctx, x + 40 * s - w / 2, gy - (i + 1) * h, w, h, 0.35, 0.5);
      ctx.fillStyle = 'rgba(0,0,0,0.15)';
      ctx.fillRect(x + 40 * s - w / 2, gy - (i + 1) * h + h - 5 * s, w, 5 * s);
    }
    // moss and vines on the stones
    ctx.fillStyle = fillOf(ctx, 'leaves', x, gy, 60 * s);
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(x + (-160 + i * 42) * s, gy - (30 + ((i * 37) % 120)) * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // the door, glowing
    const glow = 0.6 + Math.sin(performance.now() / 300) * 0.2;
    light(ctx, x + 40 * s, gy - 60 * s, 130 * s, '#ffb84a', glow);
    ctx.fillStyle = '#1a120a';
    roundRect(ctx, x + 10 * s, gy - 96 * s, 60 * s, 96 * s, 28 * s);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = `${Math.round(34 * s)}px system-ui`;
    ctx.textAlign = 'center';
    write(ctx, '🗿', x + 40 * s, gy - 5 * 52 * s - 10 * s);
  }

  private drawCroc(x: number, wy: number, s: number, ph: number) {
    const ctx = this.ctx;
    const bob = Math.sin(ph * 1.5) * 2 * s;
    const snap = Math.max(0, Math.sin(ph * 0.9)) ** 8;
    ctx.fillStyle = fillOf(ctx, 'rock', x, wy, 22 * s, '#6a7048');
    ctx.beginPath();
    ctx.ellipse(x, wy + 4 * s + bob, 46 * s, 9 * s, 0, Math.PI, 0);
    ctx.fill();
    // ridged back
    for (let k = -4; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(x + k * 9 * s, wy - (3 - Math.abs(k) * 0.7) * s + bob);
      ctx.lineTo(x + (k * 9 + 3) * s, wy - (9 - Math.abs(k)) * s + bob);
      ctx.lineTo(x + (k * 9 + 8) * s, wy - (3 - Math.abs(k) * 0.7) * s + bob);
      ctx.fill();
    }
    // snout, opening now and then
    ctx.save();
    ctx.translate(x + 40 * s, wy + 2 * s + bob);
    ctx.rotate(-snap * 0.5);
    ctx.fillStyle = fillOf(ctx, 'rock', 0, 0, 20 * s, '#747a50');
    roundRect(ctx, 0, -6 * s, 30 * s, 7 * s, 3 * s);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (let k = 0; k < 4; k++) ctx.fillRect((6 + k * 6) * s, 1 * s, 2 * s, 3 * s);
    ctx.restore();
    for (const d of [8, 20]) {
      ctx.fillStyle = '#b8a040';
      ctx.beginPath();
      ctx.arc(x + d * s, wy - 4 * s + bob, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(x + d * s - 0.8 * s, wy - 7 * s + bob, 1.6 * s, 6 * s);
    }
  }

  private lastPx = new Map<string, number>();
  private drawExplorer(x: number, y: number, s: number, color: string, face: number, name: string, me: boolean, hanging: boolean) {
    const ctx = this.ctx;
    const sq = me ? this.squash : 0;
    const ry = R * s * (1 - sq * 1.5);
    const cy = y - ry;
    const tall = R * s * 4 * (1 - sq);
    const stride = Math.min(1, Math.abs(x - (this.lastPx.get(name) ?? x)) / (2.2 * s));
    this.lastPx.set(name, x);
    if (me) light(ctx, x, cy, R * s * 2.2, '#ffffff', 0.18);
    person(
      ctx,
      x,
      hanging ? y + R * s * 0.9 : y,
      tall,
      { shirt: color, pants: '#8a7648', shoes: '#4a3322', hat: 'safari' },
      { face: face < 0 ? -1 : 1, walk: performance.now() / 95, stride: hanging ? 0.3 : stride, pose: hanging ? 'hang' : 'walk' },
    );
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const label = me ? 'YOU' : name;
    const ly = y - tall - (hanging ? 10 : 5) * s;
    write(ctx, label, x, ly, undefined, 'stroke');
    ctx.fillStyle = me ? '#fff' : color;
    write(ctx, label, x, ly);
  }

  /** A thin bar under the top buttons: start to temple, a dot per explorer. */
  private drawRaceBar(cw: number) {
    const ctx = this.ctx;
    const left = 24,
      right = cw - 40,
      y = 72;
    const bx = (x: number) => left + (Math.max(0, Math.min(END, x)) / END) * (right - left);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, left - 6, y - 4, right - left + 12, 8, 4);
    ctx.fill();
    ctx.font = '16px system-ui';
    ctx.textAlign = 'center';
    write(ctx, '🛕', right + 18, y + 6);
    const dot = (x: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx(x), y, big ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && o.status !== 3) dot(o.status === 2 ? END : o.tx, o.color, false);
    dot(this.status === 2 ? END : this.x, this.o.me.color, true);
  }
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax,
    dy = by - ay;
  const q = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - q * dx, py - ay - q * dy);
}

function drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.fillStyle = 'rgba(120,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(x, y, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3fe0d0';
  ctx.beginPath();
  ctx.moveTo(x, y - 9 * s);
  ctx.lineTo(x + 7 * s, y - 2 * s);
  ctx.lineTo(x, y + 9 * s);
  ctx.lineTo(x - 7 * s, y - 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c8fffa';
  ctx.beginPath();
  ctx.moveTo(x, y - 9 * s);
  ctx.lineTo(x + 3 * s, y - 2 * s);
  ctx.lineTo(x - 3 * s, y - 2 * s);
  ctx.fill();
}

/** A golden idol in a little hidden shrine. */
function drawIdol(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, now: number) {
  ctx.fillStyle = '#7d7a5e';
  ctx.fillRect(x - 24 * s, y - 2 * s, 48 * s, 20 * s);
  ctx.fillRect(x - 20 * s, y - 44 * s, 6 * s, 42 * s);
  ctx.fillRect(x + 14 * s, y - 44 * s, 6 * s, 42 * s);
  ctx.fillStyle = '#9e9a76';
  ctx.beginPath();
  ctx.moveTo(x - 28 * s, y - 42 * s);
  ctx.lineTo(x, y - 60 * s);
  ctx.lineTo(x + 28 * s, y - 42 * s);
  ctx.fill();
  const glow = 0.35 + Math.sin(now * 4) * 0.15;
  ctx.fillStyle = `rgba(255,220,80,${glow})`;
  ctx.beginPath();
  ctx.arc(x, y - 18 * s, 18 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffcc33';
  roundRect(ctx, x - 8 * s, y - 32 * s, 16 * s, 30 * s, 6 * s);
  ctx.fill();
  ctx.fillStyle = '#a8741a';
  ctx.fillRect(x - 5 * s, y - 24 * s, 3 * s, 3 * s);
  ctx.fillRect(x + 2 * s, y - 24 * s, 3 * s, 3 * s);
  ctx.fillRect(x - 4 * s, y - 15 * s, 8 * s, 2 * s);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, h / 2, w / 2)));
}

/** An old carved head on the ground, facing left. Its eyes glow just before it spits. */
function drawHead(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, ready: boolean) {
  shadow(ctx, x, y, 34 * s, 6 * s, 0.6);
  const stone = fillOf(ctx, 'stone', x, y, 60 * s, '#8f8a74');
  solid(ctx, outline([[x - 20 * s, y], [x - 24 * s, y - 14 * s], [x - 20 * s, y - 30 * s], [x - 22 * s, y - 44 * s], [x - 12 * s, y - 60 * s], [x + 18 * s, y - 60 * s], [x + 26 * s, y - 40 * s], [x + 24 * s, y]]), stone, 8 * s, 0.05);
  // brow, eye and mouth, cut into the stone
  ctx.fillStyle = 'rgba(12,10,6,0.8)';
  ctx.beginPath();
  ctx.ellipse(x - 12 * s, y - 42 * s, 6 * s, 3.5 * s, 0.1, 0, 7);
  ctx.ellipse(x - 19 * s, y - 24 * s, 5 * s, 5 * s, 0, 0, 7);
  ctx.fill();
  if (ready) {
    light(ctx, x - 12 * s, y - 42 * s, 18 * s, '#ff7a20', 0.9);
    light(ctx, x - 20 * s, y - 24 * s, 16 * s, '#ff7a20', 0.6);
  }
  ctx.fillStyle = fillOf(ctx, 'leaves', x, y, 40 * s);
  ctx.beginPath();
  ctx.ellipse(x + 6 * s, y - 60 * s, 18 * s, 5 * s, 0.05, 0, 7);
  ctx.fill();
}

/** A feathered dart flying left. */
function drawDart(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.moveTo(x - 10 * s, y);
  ctx.lineTo(x + 14 * s, y);
  ctx.stroke();
  solid(ctx, outline([[x - 19 * s, y], [x - 9 * s, y - 4 * s], [x - 9 * s, y + 4 * s]]), '#a7adb3', 1.5 * s, 0.4);
  solid(ctx, outline([[x + 9 * s, y], [x + 21 * s, y - 6 * s], [x + 17 * s, y], [x + 21 * s, y + 6 * s]]), '#a5342a', 1.5 * s);
}
