import { write } from '../../../shared/icons';
import { weather } from '../../../shared/levels';
import { FINISH, FLYER_LOW, LEVEL, METEOR_LAND, buildTrack, gapAt, meteorHeight, rng, type Thing, type Track } from './track';
import { sfx } from './audio';
import { blend, boulder, eyeball, fillOf, finish, fire, glow, mountains, outline, person, puff, shadow, solid, tree, tube } from '../../../shared/real';

// One race: your dino, everyone else's dinos (as their devices report them), and the jungle track.

export type DinoKind = 'rex' | 'raptor' | 'trike' | 'stego';
export const DINOS: { kind: DinoKind; name: string }[] = [
  { kind: 'rex', name: 'T-Rex' },
  { kind: 'raptor', name: 'Raptor' },
  { kind: 'trike', name: 'Trike' },
  { kind: 'stego', name: 'Stego' },
];

const SPEED = 330;
const FAST = 560;
const MUD = 150;
const STUMBLE = 70;
const JUMP = 720;
const G = 1900;
const MAX_FALL = 1200;
const COUNTDOWN = 3;
const STEP = 1 / 120;
/** Hitbox, from the dino's feet: back edge, front edge, height. */
const BACK = 20,
  FRONT = 26,
  TALL = 44;
const ROAR_TIME = 2;
const PAD_TIME = 1.1;
/** The hunter never falls further behind than this. */
const HUNT_FAR = 620;
/** How far back it drops after it knocks you down, or when you ROAR at it. */
const HUNT_BACK = 460;

export interface Racer {
  id: number;
  name: string;
  color: string;
  dino: DinoKind;
}

/** 0 racing, 2 finished, 3 left the race. */
export type Status = 0 | 2 | 3;
/** Bits: 1 stumbling, 2 going fast (roar or speed arrows), 4 in the river. */
export type Flags = number;
/** What a device sends: [x, y, status, flags]. */
export type Snap = [number, number, Status, Flags];

export interface Outcome {
  finished: boolean;
  /** Seconds from GO to the finish line. */
  time: number;
  /** How far you got, in world units. */
  dist: number;
}

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  /** Speed worked out from the last two reports, to fill in between them. */
  v: number;
  lastAt: number;
  status: Status;
  flags: Flags;
  /** Race time they crossed the line (for places). */
  fin: number;
  phase: number;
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
const touch = { jump: false };
let jumpEdge = false;
let roarEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code) && !keys.has(e.code)) jumpEdge = true;
  if (['KeyR', 'ShiftLeft', 'ShiftRight', 'ArrowRight', 'KeyD'].includes(e.code) && !keys.has(e.code)) roarEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen buttons (hold JUMP to jump higher, tap ROAR to go fast). */
export function bindTouch(jump: HTMLElement, roar: HTMLElement) {
  const press = (el: HTMLElement, on: () => void, off?: () => void) => {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      on();
      el.classList.add('down');
    });
    const up = () => {
      off?.();
      el.classList.remove('down');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  press(
    jump,
    () => {
      if (!touch.jump) jumpEdge = true;
      touch.jump = true;
    },
    () => (touch.jump = false),
  );
  press(roar, () => (roarEdge = true));
}

const jumpHeld = () => keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space') || touch.jump;

// ---- the race ----

export interface RaceOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Racer;
  others: Racer[];
  /** When you cross the finish line. */
  onOutcome: (o: Outcome) => void;
}

export class Race {
  readonly track: Track;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  // your dino
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  status: Status = 0;
  /** 0 to 1: full means you can ROAR. */
  roar = 0;
  private ground = true;
  private coyote = 0;
  private buffer = 0;
  private stumbleT = 0;
  private invuln = 0;
  private fastT = 0;
  private roaring = 0;
  private splashT = 0;
  private respawnX = 0;
  private inMud = false;
  private phase = 0;
  private finishTime = 0;
  private smashed = new Set<Thing>();
  /** The giant rex behind you, on levels that have one. */
  private hunter = -HUNT_FAR;
  private hunterScared = 0;
  // the rest
  readonly others = new Map<number, Other>();
  private parts: Particle[] = [];
  private camX = -200;
  private camY = 0;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private trees: { x: number; h: number; r: number; tone: number }[][] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.track = buildTrack(o.seed);
    for (const r of o.others)
      this.others.set(r.id, { ...r, x: 0, y: 0, tx: 0, ty: 0, v: 0, lastAt: 0, status: 0, flags: 0, fin: 0, phase: Math.random() * 6, seen: false });
    // background trees, three layers, the same on every device
    const br = rng(o.seed ^ 0x5bd1e995);
    for (let l = 0; l < 3; l++) {
      const row: { x: number; h: number; r: number; tone: number }[] = [];
      for (let x = 0; x < 2400; x += 90 + br() * 140) row.push({ x, h: 70 + br() * 110 + l * 30, r: 26 + br() * 22 + l * 6, tone: br() });
      this.trees.push(row);
    }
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

  private get flags(): Flags {
    return (this.stumbleT > 0 ? 1 : 0) | (this.fastT > 0 ? 2 : 0) | (this.splashT > 0 ? 4 : 0);
  }

  snapshot(): Snap {
    return [Math.round(this.x), Math.round(this.y), this.status, this.flags];
  }

  setOther(id: number, x: number, y: number, status: Status, flags: Flags) {
    const p = this.others.get(id);
    if (!p) return;
    const now = performance.now();
    if (!p.seen || Math.abs(p.tx - x) > 600) {
      p.x = x;
      p.y = y;
      p.v = 0;
    } else if (p.lastAt) {
      const dt = (now - p.lastAt) / 1000;
      if (dt > 0.02) p.v = Math.max(0, Math.min(700, (x - p.tx) / dt));
    }
    p.lastAt = now;
    p.seen = true;
    p.tx = x;
    p.ty = y;
    if (p.status === 0 && status === 2) {
      p.fin = this.t;
      this.show(`${p.name} crossed the line! 🏁`);
    }
    if (!(p.flags & 4) && flags & 4) this.splash(x, p.color);
    p.status = status;
    p.flags = flags;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  show(text: string, time = 2.2) {
    this.banner = text;
    this.bannerT = time;
  }

  /** Metres left to the finish line. */
  get toGo() {
    return Math.max(0, Math.ceil((FINISH - this.x) / 10));
  }

  /** Place among everyone still in the race: finished first (in the order they crossed), then by distance. */
  place(): number {
    const score = (s: Status, x: number, fin: number) => (s === 2 ? 1e7 - fin : x);
    const mine = score(this.status, this.x, this.finishTime);
    let p = 1;
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen) continue;
      if (score(o.status, o.tx, o.fin) > mine) p++;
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

    if (this.status === 3 || this.t < 0) return;
    const racing = this.status === 0;

    // in the river: wait, then climb out on the far bank
    if (this.splashT > 0) {
      this.splashT -= dt;
      if (this.splashT <= 0) {
        this.x = this.respawnX;
        this.y = 0;
        this.vy = 0;
        this.vx = 140;
        this.ground = true;
        this.invuln = 1;
      }
      return;
    }

    this.stumbleT -= dt;
    this.invuln -= dt;
    this.fastT -= dt;
    this.roaring -= dt;

    // ROAR when the fruit meter is full
    if (roarEdge) {
      roarEdge = false;
      if (racing && this.roar >= 1) {
        this.roar = 0;
        this.fastT = ROAR_TIME;
        this.roaring = 0.8;
        this.stumbleT = 0;
        this.shake = 0.4;
        sfx.roar();
        navigator.vibrate?.(120);
        if (LEVEL.chase && this.x - this.hunter < 420) {
          this.hunter = this.x - HUNT_BACK - 120;
          this.hunterScared = 1.2;
          this.show('You scared it off! 🦖', 1.4);
        } else this.show('ROAAAR! 🦖', 1.2);
      }
    }

    // speed: the dino runs by itself
    let target = racing ? SPEED : 0;
    if (racing && this.fastT > 0) target = FAST;
    else if (racing && this.stumbleT > 0) target = STUMBLE;
    else if (racing && this.inMud && this.ground) target = MUD;
    const k = target > this.vx ? 2.6 : 9;
    this.vx += (target - this.vx) * Math.min(1, dt * k);

    if (racing && LEVEL.chase) this.hunt(dt, LEVEL.chase);

    // jump (with a little grace before landing and after running off an edge)
    if (jumpEdge) {
      this.buffer = 0.13;
      jumpEdge = false;
    }
    this.buffer -= dt;
    this.coyote = this.ground ? 0.1 : this.coyote - dt;
    if (this.buffer > 0 && this.coyote > 0 && this.stumbleT <= 0) {
      this.vy = JUMP;
      this.ground = false;
      this.coyote = 0;
      this.buffer = 0;
      sfx.jump();
    }

    const g = this.vy > 0 && jumpHeld() ? G : G * 1.9;
    if (!this.ground) this.vy = Math.max(-MAX_FALL, this.vy - g * dt);

    // move
    this.x = Math.min(FINISH + 700, this.x + this.vx * dt);
    if (!this.ground) this.y += this.vy * dt;
    this.phase += (this.vx * dt) / 18;

    const gap = gapAt(this.track, this.x);
    if (this.ground && gap) {
      this.ground = false;
      this.coyote = 0.1;
    } else if (!this.ground && this.vy <= 0 && this.y <= 0 && !gap) {
      this.y = 0;
      this.vy = 0;
      this.ground = true;
      sfx.thud();
      for (let i = 0; i < 6; i++) this.dust(this.x, 0, '#c9a06a');
    }
    if (gap && this.y < -30) {
      this.splashT = 1.1;
      this.respawnX = gap.x + gap.w + 30;
      this.splash(this.x, this.o.me.color);
      sfx.splash();
      navigator.vibrate?.(150);
      this.show(LEVEL.river === 'lava' ? 'Hot hot hot! 🌋' : 'Splash! 💦', 1.1);
      return;
    }

    // logs, rocks, mud, speed arrows
    this.inMud = false;
    for (const th of this.track.things) {
      if (th.x > this.x + FRONT + 10) break;
      if (th.x + th.w < this.x - BACK) continue;
      if (th.kind === 'mud') {
        if (this.ground && this.x > th.x && this.x < th.x + th.w) {
          if (!this.inMud && racing && Math.random() < dt * 6) sfx.squelch();
          this.inMud = true;
          if (Math.random() < dt * 20) this.dust(this.x - 10, 2, '#6b4a2a');
        }
      } else if (th.kind === 'boost') {
        if (racing && this.y < 6 && this.x > th.x && this.x < th.x + th.w && this.fastT < PAD_TIME - 0.1) {
          this.fastT = Math.max(this.fastT, PAD_TIME);
          sfx.boost();
        }
      } else if (racing && !this.smashed.has(th) && this.y < th.h - 3 && (th.kind !== 'flyer' || this.y + TALL > FLYER_LOW)) {
        if (this.fastT > 0) {
          // going fast smashes straight through
          this.smashed.add(th);
          this.smash(th);
        } else if (this.invuln <= 0) {
          this.stumbleT = 0.6;
          this.invuln = 1.4;
          this.vx *= 0.3;
          this.vy = 260;
          this.ground = false;
          this.shake = 0.3;
          sfx.bonk();
          navigator.vibrate?.(80);
          for (let i = 0; i < 8; i++) this.parts.push({ x: this.x + FRONT, y: 30, vx: (Math.random() - 0.5) * 160, vy: 80 + Math.random() * 160, life: 0.6, max: 0.6, color: '#ffe066', size: 4, grav: 600 });
        }
      }
    }

    // fruit fills the ROAR meter (each device has its own fruit)
    for (const f of this.track.fruit) {
      if (f.taken || Math.abs(f.x - this.x - 6) > 30) continue;
      if (f.y > this.y - 10 && f.y < this.y + TALL + 30) {
        f.taken = true;
        if (racing) {
          const was = this.roar;
          this.roar = Math.min(1, this.roar + 0.25);
          sfx.fruit();
          if (was < 1 && this.roar >= 1) this.show('ROAR is ready! Tap ROAR 🦖', 1.8);
        }
        for (let i = 0; i < 6; i++) this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 120, vy: Math.random() * 120, life: 0.5, max: 0.5, color: '#fff36a', size: 3, grav: 200 });
      }
    }

    if (racing && this.x >= FINISH) {
      this.status = 2;
      this.finishTime = this.t;
      sfx.win();
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.confetti(), i * 220);
      this.show('🏁 Finished!', 3);
      this.o.onOutcome({ finished: true, time: this.t, dist: FINISH });
    }
  }

  /** The giant rex: a little slower than a clean run, so only mistakes let it catch up. */
  private hunt(dt: number, pace: number) {
    this.hunterScared -= dt;
    if (this.t < 2) return;
    const near = this.x - this.hunter;
    this.hunter += (near > HUNT_FAR ? Math.max(this.vx, SPEED * pace) : this.hunterScared > 0 ? 60 : SPEED * pace) * dt;
    this.hunter = Math.max(this.hunter, this.x - HUNT_FAR - 40);
    if (this.x - this.hunter < 105 && this.invuln <= 0) {
      this.hunter = this.x - HUNT_BACK;
      this.stumbleT = 0.8;
      this.invuln = 1.6;
      this.vx *= 0.3;
      this.vy = 320;
      this.ground = false;
      this.roar *= 0.5;
      this.shake = 0.6;
      sfx.roar();
      navigator.vibrate?.(200);
      this.show('CHOMP! It got your tail!', 1.6);
    }
  }

  private dust(x: number, y: number, color: string) {
    this.parts.push({ x: x + (Math.random() - 0.5) * 30, y: y + 2, vx: (Math.random() - 0.5) * 80, vy: 20 + Math.random() * 60, life: 0.45, max: 0.45, color, size: 3 + Math.random() * 3, grav: 300 });
  }

  private splash(x: number, color: string) {
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.15 + Math.random() * 0.7),
        v = 150 + Math.random() * 260;
      this.parts.push({ x, y: -20, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8, max: 0.8, color: i % 3 ? (LEVEL.river === 'lava' ? '#ff8a2a' : '#8fdcff') : color, size: 3 + Math.random() * 3, grav: 900 });
    }
  }

  private smash(th: Thing) {
    sfx.smash();
    this.shake = 0.25;
    const color = th.kind === 'log' ? '#8a5a2b' : th.kind === 'flyer' ? '#7a6a52' : '#8d8d96';
    for (let i = 0; i < 18; i++)
      this.parts.push({ x: th.x + Math.random() * th.w, y: Math.random() * th.h, vx: 80 + Math.random() * 300, vy: 100 + Math.random() * 300, life: 0.9, max: 0.9, color, size: 4 + Math.random() * 5, grav: 1100 });
  }

  private confetti() {
    const colors = ['#ffd23f', '#3ec1ff', '#ff5a5f', '#7ae15a', '#c77dff'];
    for (let i = 0; i < 40; i++) {
      const a = Math.PI * (0.2 + Math.random() * 0.6),
        v = 250 + Math.random() * 300;
      this.parts.push({ x: FINISH, y: 140, vx: Math.cos(a) * v * (Math.random() < 0.5 ? -1 : 1), vy: Math.sin(a) * v, life: 1.6, max: 1.6, color: colors[i % 5], size: 4, grav: 500 });
    }
  }

  // ---- per-frame (not fixed step) ----

  private frame(dt: number) {
    const now = performance.now();
    for (const p of this.others.values()) {
      // carry on at their last speed between reports (for up to a quarter second)
      if (p.status === 0 && now - p.lastAt < 250) p.tx += p.v * dt;
      const k = Math.min(1, dt * 10);
      p.x += (p.tx - p.x) * k;
      p.y += (p.ty - p.y) * Math.min(1, dt * 14);
      p.phase += (Math.max(0, p.v) * dt) / 18;
    }
    for (const p of this.parts) {
      p.life -= dt;
      p.vy -= p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    // dust behind a fast dino
    if (this.fastT > 0 && this.ground && this.splashT <= 0) this.dust(this.x - BACK, 0, '#ffe7a0');
    this.shake = Math.max(0, this.shake - dt);
    this.bannerT -= dt;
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
    const scale = Math.min(ch / 380, cw / 520);
    const viewW = cw / scale;
    const groundBase = Math.round(ch * 0.7);
    const want = this.x - viewW * 0.3;
    this.camX += (want - this.camX) * 0.2;
    const camX = this.camX;
    // follow big jumps up a little so the dino stays clear of the top bar
    this.camY += (Math.max(0, (this.splashT > 0 ? 0 : this.y) - 40) * 0.6 - this.camY) * 0.15;
    const camY = this.camY;
    const groundY = groundBase + camY * scale;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 12 * this.shake : 0;
    const sx = (x: number) => (x - camX) * scale + shake;
    const sy = (y: number) => groundY - y * scale + shake * 0.5;
    const now = performance.now() / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#4f7f9c');
    sky.addColorStop(0.55, '#a9bfb4');
    sky.addColorStop(1, '#e6d9ae');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, groundY + 2);
    glow(ctx, cw * 0.2, groundY * 0.2, 260 * scale, '#ffd890', 0.7);
    glow(ctx, cw * 0.2, groundY * 0.2, 60 * scale, '#fff6dc', 1);
    // drifting cloud banks
    for (let i = 0; i < 26; i++) {
      const span = cw + 500 * scale;
      const px = ((((i * 211 * scale - camX * 0.04 * scale + now * 4) % span) + span) % span) - 250 * scale;
      puff(ctx, px, groundY * (0.12 + ((i * 37) % 40) / 130), (60 + ((i * 53) % 70)) * scale, i % 3 ? '#f4eee0' : '#c9cfcc', 0.3);
    }

    // far hills and a volcano
    mountains(ctx, cw, groundY, 210 * scale, camX * 0.1 * scale, 4, 0, 0.45, '#cfd3bd', '#5f6a58');
    const vx = ((((2600 - camX * 0.1) % 3000) + 3000) % 3000) * scale - 200 * scale;
    ctx.fillStyle = '#7b8a86';
    ctx.beginPath();
    ctx.moveTo(vx - 160 * scale, groundY - 60 * scale);
    ctx.lineTo(vx - 30 * scale, groundY - 220 * scale);
    ctx.lineTo(vx + 30 * scale, groundY - 220 * scale);
    ctx.lineTo(vx + 160 * scale, groundY - 60 * scale);
    ctx.fill();
        for (let i = 0; i < 3; i++) {
      const pt = (now * 0.3 + i / 3) % 1;
      puff(ctx, vx + pt * 60 * scale, groundY - (226 + pt * 90) * scale, (18 + pt * 46) * scale, '#5c5a58', 0.7 * (1 - pt));
    }

    // jungle trees, far to near
    const layers = [
      { p: 0.25 },
      { p: 0.5 },
      { p: 0.75 },
    ];
    layers.forEach((L, li) => {
      for (const tr of this.trees[li]) {
        const period = 2400;
        let x = ((((tr.x - camX * L.p) % period) + period) % period) - 200;
        for (; x < viewW + 200; x += period) {
          const px = x * scale;
          const base = groundY + (li - 2) * 4 * scale;
          tree(ctx, px, base + 6 * scale, (tr.h + tr.r) * 1.25 * scale, Math.floor(tr.tone * 40), tr.tone > 0.78 && LEVEL.trees === 'broad' ? 'palm' : LEVEL.trees, 0.55 - li * 0.24);
          if (li === 2 && tr.tone > 0.6 && LEVEL.trees === 'broad') {
            // hanging vine
            ctx.strokeStyle = '#4a5a2a';
            ctx.lineWidth = 2 * scale;
            ctx.beginPath();
            ctx.moveTo(px + tr.r * 0.5 * scale, base - tr.h * scale);
            ctx.quadraticCurveTo(px + (tr.r * 0.5 + Math.sin(now + tr.x) * 6) * scale, base - tr.h * 0.6 * scale, px + tr.r * 0.4 * scale, base - tr.h * 0.35 * scale);
            ctx.stroke();
          }
        }
      }
    });

    // ground, with rivers cut out
    const left = camX - 60,
      right = camX + viewW + 60;
    const drawGround = (a: number, b: number) => {
      if (b < left || a > right) return;
      const x0 = sx(Math.max(a, left)),
        x1 = sx(Math.min(b, right));
      const top = sy(0);
      ctx.fillStyle = fillOf(ctx, LEVEL.ground === 'lava' ? 'rock' : 'dirt', sx(0), top, 150 * scale);
      ctx.fillRect(x0, top, x1 - x0, ch - top + 20);
      const deep = ctx.createLinearGradient(0, top, 0, ch);
      deep.addColorStop(0, 'rgba(20,12,6,0.05)');
      deep.addColorStop(1, 'rgba(20,12,6,0.75)');
      ctx.fillStyle = deep;
      ctx.fillRect(x0, top, x1 - x0, ch - top + 20);
      // turf with a ragged edge, and blades standing up along the top
      ctx.fillStyle = fillOf(ctx, LEVEL.ground, sx(0), top, 90 * scale);
      ctx.beginPath();
      ctx.moveTo(x0, top - 2 * scale);
      ctx.lineTo(x1, top - 2 * scale);
      const g0 = Math.floor(Math.max(a, left) / 6) * 6;
      const g1 = Math.min(b, right);
      for (let w = g1; w >= g0; w -= 6) ctx.lineTo(Math.min(x1, Math.max(x0, sx(w))), top + (9 + Math.sin(w * 1.7) * 3 + Math.sin(w * 0.31) * 4) * scale);
      ctx.fill();
      if (LEVEL.ground !== 'grass') return;
      ctx.beginPath();
      for (let w = g0; w < g1; w += 6) {
        const bx = sx(w);
        const tall = (4 + ((w * 31) % 7)) * scale;
        const lean = Math.sin(now * 1.6 + w * 0.05) * 2 * scale + ((w % 5) - 2) * scale;
        ctx.moveTo(bx - 1.6 * scale, top);
        ctx.lineTo(bx + lean, top - tall);
        ctx.lineTo(bx + 1.6 * scale, top);
      }
      ctx.fill();
    };
    let from = -10000;
    for (const g of this.track.gaps) {
      drawGround(from, g.x);
      from = g.x + g.w;
      if (g.x + g.w > left && g.x < right) {
        // river
        const x0 = sx(g.x),
          x1 = sx(g.x + g.w);
        ctx.fillStyle = fillOf(ctx, 'mud', sx(0), sy(0), 150 * scale);
        ctx.fillRect(x0, sy(0), x1 - x0, ch);
        const wy = sy(-34);
        const wg = ctx.createLinearGradient(0, wy, 0, ch);
        const [foam, mid, deep] = LEVEL.river === 'lava' ? ['#ffe08a', '#f0641a', '#5a1206'] : LEVEL.river === 'ice' ? ['#eef8ff', '#6fa6c4', '#173a55'] : ['#9db8a8', '#4f7a72', '#12302f'];
        wg.addColorStop(0, foam);
        wg.addColorStop(0.08, mid);
        wg.addColorStop(1, deep);
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(x0, ch);
        for (let px = x0; px <= x1; px += 4) ctx.lineTo(px, wy + Math.sin(px / (8 * scale) + now * 4) * 2.5 * scale);
        ctx.lineTo(x1, ch);
        ctx.fill();
        if (LEVEL.river === 'lava') glow(ctx, (x0 + x1) / 2, wy, (x1 - x0) * 0.8, '#ff7a20', 0.6);
        // sun glinting on the ripples
        for (let i = 0; i < 9; i++) {
          const gx = x0 + (((i * 0.37 + now * 0.03) % 1) * 0.86 + 0.07) * (x1 - x0);
          const a = 0.15 + 0.25 * Math.max(0, Math.sin(now * 3 + i * 2.1));
          ctx.fillStyle = `rgba(255,244,214,${a})`;
          ctx.fillRect(gx - 9 * scale, wy + (6 + (i % 4) * 7) * scale, 18 * scale, 1.2 * scale);
        }
      }
    }
    drawGround(from, 1e9);

    // start line, distance signs, finish arch
    this.drawLine(sx(0), sy(0), scale, false);
    ctx.textAlign = 'center';
    for (let m = 1000; m < FINISH; m += 1000) {
      const x = sx(m);
      if (x < -60 || x > cw + 60 || gapAt(this.track, m)) continue;
      ctx.fillStyle = '#6b4a2a';
      ctx.fillRect(x - 2 * scale, sy(46), 4 * scale, 46 * scale);
      ctx.fillStyle = '#c8995a';
      roundRect(ctx, x - 22 * scale, sy(60), 44 * scale, 18 * scale, 4 * scale);
      ctx.fill();
      ctx.fillStyle = '#3a2410';
      ctx.font = `bold ${Math.round(11 * scale)}px system-ui, sans-serif`;
      write(ctx, `${(FINISH - m) / 10} m`, x, sy(47));
    }
    this.drawLine(sx(FINISH), sy(0), scale, true);

    // things on the track
    for (const th of this.track.things) {
      if (th.x + th.w < left || th.x > right || this.smashed.has(th)) continue;
      this.drawThing(th, sx(th.x), sy(0), scale, now);
    }

    // fruit
    const FRUIT = ['🍌', '🍎', '🍇', '🥭'];
    ctx.font = `${Math.round(22 * scale)}px system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    this.track.fruit.forEach((f, i) => {
      if (f.taken || f.x < left || f.x > right) return;
      const bob = Math.sin(now * 3 + i) * 3;
      write(ctx, FRUIT[i % 4], sx(f.x), sy(f.y + bob));
    });
    ctx.textBaseline = 'alphabetic';

    // the hunter, three times your size
    if (LEVEL.chase && this.t > 0.5 && this.status === 0) {
      const hx = this.hunter - 60;
      const pace = this.hunter / 34;
      if (sx(hx) > -260 * scale) {
        shadow(ctx, sx(hx), sy(-2), 150 * scale, 14 * scale, 0.7);
        this.drawDino(sx(hx), sy(Math.abs(Math.sin(pace)) * 5), scale * 3, 'rex', blend('#6a2f22', '#2a1a18', 0.4), pace, this.hunterScared > 0 ? 1 : 0, '', false, false);
      } else {
        // off screen: a red glow at the edge that grows as it closes in
        const close = 1 - Math.min(1, (this.x - this.hunter) / HUNT_FAR);
        glow(ctx, 0, sy(70), (60 + close * 130) * scale, '#c02414', 0.25 + close * 0.6);
      }
    }

    // others, then you on top
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen || o.flags & 4) continue;
      if (o.x < left - 60 || o.x > right + 60) continue;
      ctx.globalAlpha = 0.85;
      this.drawDino(sx(o.x), sy(o.y), scale, o.dino, o.color, o.phase, o.flags, o.name, false, o.y > 2);
      ctx.globalAlpha = 1;
    }
    if (this.splashT <= 0) {
      const blink = this.invuln > 0 && this.stumbleT <= 0 && Math.floor(now * 12) % 2 === 0;
      if (!blink) this.drawDino(sx(this.x), sy(this.y), scale, this.o.me.dino, this.o.me.color, this.phase, this.flags, 'YOU', true, !this.ground);
    }

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(sx(p.x) - (p.size * scale) / 2, sy(p.y) - (p.size * scale) / 2, p.size * scale, p.size * scale);
    }
    ctx.globalAlpha = 1;

    // speed lines while going fast
    if (this.fastT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const y = ((i * 97 + now * 50) % (groundY - 40)) + 30;
        const x = cw - ((now * 1400 + i * 173) % (cw + 200));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 60, y);
        ctx.stroke();
      }
    }

    finish(ctx, cw, ch);
    weather(ctx, cw, ch, now, LEVEL.mood, camX * scale);

    // friends off screen: an arrow at the left or right edge
    ctx.font = `bold ${Math.round(11 * Math.max(1, scale * 0.9))}px system-ui, sans-serif`;
    let ahead = 0,
      behind = 0;
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen) continue;
      const x = sx(o.x);
      if (x > -20 && x < cw + 20) continue;
      const isAhead = x >= cw + 20;
      const n = isAhead ? ahead++ : behind++;
      const ey = 110 + n * 30,
        ex = isAhead ? cw - 14 : 14;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      if (isAhead) {
        ctx.moveTo(ex + 8, ey);
        ctx.lineTo(ex - 4, ey - 8);
        ctx.lineTo(ex - 4, ey + 8);
      } else {
        ctx.moveTo(ex - 8, ey);
        ctx.lineTo(ex + 4, ey - 8);
        ctx.lineTo(ex + 4, ey + 8);
      }
      ctx.fill();
      ctx.textAlign = isAhead ? 'right' : 'left';
      write(ctx, o.name, isAhead ? ex - 8 : ex + 8, ey + 4);
    }

    this.drawRaceBar(cw);

    // countdown
    ctx.textAlign = 'center';
    if (this.t < 0.8) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'GO!';
      const frac = this.t < 0 ? -this.t - Math.floor(-this.t) : 1 - this.t / 0.8;
      ctx.font = `900 ${Math.round(Math.min(cw, 500) * (this.t < 0 ? 0.26 : 0.2) * (0.8 + frac * 0.3))}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(20,50,10,0.85)';
      ctx.fillStyle = this.t < 0 ? '#ffe066' : '#7ae15a';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      write(ctx, text, cw / 2, ch * 0.4, undefined, 'stroke');
      write(ctx, text, cw / 2, ch * 0.4);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.042))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 4;
        const tip = LEVEL.note;
        write(ctx, tip, cw / 2, ch * 0.4 + 44, undefined, 'stroke');
        write(ctx, tip, cw / 2, ch * 0.4 + 44);
      }
    }

    // banner
    let banner = this.bannerT > 0 ? this.banner : '';
    if (!banner && this.status === 2) banner = 'Waiting for the others to finish…';
    if (banner) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(banner).width + 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, cw / 2 - w / 2, 86, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      write(ctx, banner, cw / 2, 109);
    }
  }

  private drawLine(x: number, gy: number, s: number, finish: boolean) {
    const ctx = this.ctx;
    const h = 150 * s;
    if (x < -120 * s || x > this.o.canvas.clientWidth + 120 * s) return;
    // checkered strip on the ground
    const sq = 8 * s;
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
        ctx.fillRect(x - sq + i * sq, gy - 3 * s + j * sq, sq, sq);
      }
    if (!finish) return;
    ctx.fillStyle = '#6b4a2a';
    ctx.fillRect(x - 90 * s, gy - h, 8 * s, h);
    ctx.fillRect(x + 82 * s, gy - h, 8 * s, h);
    // banner
    const bw = 180 * s,
      bh = 28 * s,
      by = gy - h;
    for (let i = 0; i < 18; i++)
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
        ctx.fillRect(x - bw / 2 + (i * bw) / 18, by + (j * bh) / 2, bw / 18 + 0.5, bh / 2 + 0.5);
      }
    ctx.fillStyle = '#e8461a';
    roundRect(ctx, x - 50 * s, by + bh - 4 * s, 100 * s, 22 * s, 6 * s);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.round(15 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', x, by + bh + 13 * s);
  }

  /** A pterosaur gliding towards you. */
  private drawFlyer(x: number, y: number, s: number, beat: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const up = Math.sin(beat) * 26;
    const skin = fillOf(ctx, 'leather', 0, 0, 40, '#8a6f52');
    const far = fillOf(ctx, 'leather', 0, 0, 40, '#54432f');
    const wing = (dx: number, lift: number) => outline([[-8 + dx, -3], [4 + dx, -20 - lift * 0.5], [30 + dx, -30 - lift], [58 + dx, -14 - lift * 1.4], [34 + dx, -8 - lift * 0.6], [16 + dx, 3]]);
    solid(ctx, wing(6, up * 0.8), far, 5);
    solid(ctx, tube([[34, -2], [14, 0], [-10, 0], [-26, -7]], [2, 6, 9, 6]), skin, 5);
    // head: a long beak in front, a crest behind
    solid(ctx, outline([[-22, -14], [-30, -15], [-62, -5], [-34, -2], [-24, -3]]), '#b08a5a', 4, 0.25);
    solid(ctx, outline([[-26, -14], [-8, -30], [-18, -9]]), '#a5462c', 3);
    eyeball(ctx, -29, -10, 2, '#d99a2a', true);
    solid(ctx, wing(-4, up), skin, 6);
    ctx.restore();
  }

  private drawThing(th: Thing, x: number, gy: number, s: number, now: number) {
    const ctx = this.ctx;
    const w = th.w * s,
      h = th.h * s;
    if (th.kind === 'log' || th.kind === 'rock') shadow(ctx, x + w * 0.55, gy + 2 * s, w * 0.7, 7 * s, 0.65);
    if (th.kind === 'log') {
      ctx.fillStyle = fillOf(ctx, 'bark', x, gy, 60 * s);
      roundRect(ctx, x, gy - h, w, h, h / 2);
      ctx.fill();
      const round = ctx.createLinearGradient(0, gy - h, 0, gy);
      round.addColorStop(0, 'rgba(255,226,170,0.35)');
      round.addColorStop(0.4, 'rgba(0,0,0,0)');
      round.addColorStop(1, 'rgba(0,0,0,0.7)');
      ctx.fillStyle = round;
      ctx.fill();
      ctx.strokeStyle = '#5a3412';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(x + h / 2, gy - h * 0.65);
      ctx.lineTo(x + w - h / 2, gy - h * 0.65);
      ctx.moveTo(x + h / 2, gy - h * 0.3);
      ctx.lineTo(x + w - h, gy - h * 0.3);
      ctx.stroke();
      ctx.fillStyle = '#d9a86a';
      ctx.beginPath();
      ctx.ellipse(x + w - h / 2, gy - h / 2, h * 0.36, h / 2 - 1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#a9783a';
      ctx.beginPath();
      ctx.ellipse(x + w - h / 2, gy - h / 2, h * 0.18, h * 0.25, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#4caf50';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.35, gy - h, 6 * s, 3 * s, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (th.kind === 'rock') {
      boulder(ctx, x + w / 2, gy - h * 0.42, w * 0.58, h * 0.62, th.x);
    } else if (th.kind === 'meteor') {
      const up = meteorHeight(th.x - this.x) * s;
      if (th.x - this.x > METEOR_LAND) {
        // a warning on the ground while it falls
        ctx.strokeStyle = `rgba(255,90,30,${0.5 + Math.sin(now * 14) * 0.3})`;
        ctx.lineWidth = 3 * s;
        ctx.beginPath();
        ctx.ellipse(x + w / 2, gy + 2 * s, w * 0.8, 7 * s, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 1; i < 6; i++) fire(ctx, x + w / 2 + i * 15 * s, gy - up - h / 2 - i * 22 * s, (22 - i * 3) * s, now + i);
      } else shadow(ctx, x + w * 0.5, gy + 2 * s, w * 0.8, 7 * s, 0.7);
      glow(ctx, x + w / 2, gy - up - h / 2, w * 1.3, '#ff7a20', 0.7);
      boulder(ctx, x + w / 2, gy - up - h * 0.42, w * 0.56, h * 0.62, th.x, 'lava');
      fire(ctx, x + w / 2, gy - up - h * 0.9, 13 * s, now + th.x);
    } else if (th.kind === 'flyer') {
      this.drawFlyer(x + w / 2, gy - (FLYER_LOW + 22 + Math.sin(now * 3 + th.x) * 4) * s, s, now * 9 + th.x);
      shadow(ctx, x + w / 2, gy + 2 * s, w * 0.7, 5 * s, 0.35);
    } else if (th.kind === 'mud') {
      ctx.fillStyle = fillOf(ctx, 'mud', x, gy, 70 * s);
      ctx.beginPath();
      ctx.ellipse(x + w / 2, gy + 1 * s, w / 2, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6e4a26';
      for (let i = 0; i < 3; i++) {
        const p = (now * 0.8 + i / 3) % 1;
        ctx.beginPath();
        ctx.arc(x + w * (0.25 + i * 0.25), gy - p * 4 * s, (2 + p * 3) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // speed arrows
      const pulse = 0.6 + Math.sin(now * 10) * 0.3;
      ctx.fillStyle = `rgba(255,230,60,${pulse})`;
      for (let i = 0; i < 3; i++) {
        const ax = x + (i * w) / 3 + 4 * s;
        ctx.beginPath();
        ctx.moveTo(ax, gy - 2 * s);
        ctx.lineTo(ax + 12 * s, gy + 3 * s);
        ctx.lineTo(ax, gy + 8 * s);
        ctx.lineTo(ax + 6 * s, gy + 3 * s);
        ctx.fill();
      }
    }
  }

  /** A dino with a little rider, facing right, feet at (x, y). */
  private drawDino(x: number, y: number, s: number, kind: DinoKind, color: string, phase: number, flags: Flags, label: string, me: boolean, air: boolean) {
    const ctx = this.ctx;
    const dark = mix(color, '#000000', 0.35);
    const light = mix(color, '#ffffff', 0.35);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (flags & 1) ctx.rotate(-0.25 + Math.sin(performance.now() / 40) * 0.08);
    const bob = air ? 0 : Math.abs(Math.sin(phase)) * 2;
    ctx.translate(0, -bob);
    const swing = air ? 0.5 : Math.sin(phase) * 0.7;
    const four = kind === 'trike' || kind === 'stego';

    const hide = (c: string) => fillOf(ctx, 'leather', 0, 0, 34, c);
    const skin = hide(mix(color, '#6b6250', 0.35));
    const shade = hide(mix(dark, '#3a352c', 0.35));
    const belly = mix(mix(color, '#6b6250', 0.35), '#e6d8b4', 0.55);
    const horn = '#d8cba6';
    const wag = Math.sin(phase * 0.5) * 3;
    const roar = flags & 2 ? 1 : 0;
    const thick = kind === 'rex' ? 1.25 : four ? 1.15 : 0.85;
    const leg = (hx: number, hy: number, a: number, len: number, near: boolean) => {
      const fy = hy + len - bob - Math.max(0, -Math.cos(phase + (near ? 0 : Math.PI))) * (air ? 0 : 5);
      const kx = hx + Math.sin(a) * len * 0.5 + (four ? 1 : 6),
        ky = hy + len * 0.45;
      const ax = hx + Math.sin(a) * len * 0.85 - (four ? 0 : 4),
        ay = hy + len * 0.78 - (air ? 3 : 0);
      const tx = ax + (four ? 1 : 5);
      solid(ctx, tube([[hx, hy], [kx, ky], [ax, ay], [tx, fy - 2]], [15 * thick, 10 * thick, 5.6 * thick, 5 * thick]), near ? skin : shade, 4);
      solid(ctx, outline([[tx - 4 * thick, fy - 4], [tx + 4 * thick, fy - 4.4], [tx + 9 * thick, fy - 1], [tx + 8 * thick, fy + 1], [tx - 4 * thick, fy + 1]]), near ? skin : shade, 1.8);
      ctx.fillStyle = '#2b2620';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(tx + (3 + i * 2.4) * thick, fy - 1.4);
        ctx.lineTo(tx + (7 + i * 2.2) * thick, fy + 1.2);
        ctx.lineTo(tx + (3.4 + i * 2) * thick, fy + 1);
        ctx.fill();
      }
    };
    // stripes and mottling, kept inside a shape
    const marks = (p: Path2D, x0: number, x1: number, yTop: number, yBot: number) => {
      ctx.save();
      ctx.clip(p);
      ctx.fillStyle = 'rgba(20,14,8,0.3)';
      for (let q = x0; q < x1; q += 7) {
        ctx.beginPath();
        ctx.moveTo(q - 2.6, yTop);
        ctx.quadraticCurveTo(q + 1, (yTop + yBot) / 2, q - 4, yBot);
        ctx.quadraticCurveTo(q + 4, (yTop + yBot) / 2, q + 2.6, yTop);
        ctx.fill();
      }
      ctx.restore();
    };

    if (four) {
      leg(-16, -24, -swing, 24, false);
      leg(13, -22, swing, 22, false);
      const stego = kind === 'stego';
      const body = stego
        ? tube([[-62, -16 + wag], [-42, -23 + wag * 0.5], [-22, -34], [-2, -38], [16, -28], [28, -20], [39, -17]], [3, 9, 24, 31, 20, 11, 9])
        : tube([[-58, -14 + wag], [-40, -20 + wag * 0.5], [-22, -31], [0, -34], [18, -33], [28, -31]], [3, 9, 26, 31, 26, 20]);
      if (stego) {
        for (let i = 0; i < 8; i++) {
          const px = -38 + i * 7.6;
          const ph = 19 - Math.abs(i - 4) * 3.4;
          const py = -25 - Math.sin(((i + 0.6) / 8) * Math.PI) * 25;
          solid(ctx, outline([[px - 4.4, py + 4], [px - 5.6, py - ph * 0.5], [px, py - ph], [px + 5.6, py - ph * 0.5], [px + 4.4, py + 4]]), hide(mix(light, '#b4643a', 0.4)), 2.6);
        }
        for (const tx of [-60, -54]) solid(ctx, outline([[tx - 1.6, -17 + wag], [tx - 7, -31 + wag], [tx + 2.4, -18 + wag]]), horn, 1.4);
      }
      solid(ctx, body, skin, 11);
      marks(body, -44, 22, -56, stego ? -34 : -31);
      if (!stego) {
        // the frill, then the beaked face with three horns
        const frill = outline([[17, -22], [9, -42], [12, -57], [22, -60], [30, -50], [32, -34]]);
        solid(ctx, frill, hide(mix(light, '#a5603a', 0.3)), 6);
        for (let i = 0; i < 6; i++) {
          const a = 2.4 + i * 0.42;
          solid(ctx, outline([[20 + Math.cos(a) * 11, -42 + Math.sin(a) * 17], [20 + Math.cos(a + 0.12) * 15, -42 + Math.sin(a + 0.12) * 21], [20 + Math.cos(a + 0.25) * 11, -42 + Math.sin(a + 0.25) * 17]]), horn, 1);
        }
        solid(ctx, outline([[36, -40], [47, -50], [56, -55], [50, -45], [40, -36]]), horn, 1.8, 0.3);
        solid(ctx, outline([[22, -40], [34, -44], [44, -36], [52, -28], [52, -22], [46, -19], [34, -18], [24, -23]]), skin, 6);
        solid(ctx, outline([[32, -42], [42, -53], [50, -59], [45, -48], [37, -38]]), horn, 1.8, 0.3);
        solid(ctx, outline([[45, -33], [50, -42], [51, -31]]), horn, 1.4);
        solid(ctx, outline([[47, -29], [55, -25], [54, -18], [48, -20]]), '#6a5b45', 2);
        eyeball(ctx, 36, -34, 1.9, '#c98a2a', true);
      } else {
        solid(ctx, outline([[32, -23], [41, -24], [51, -19], [52, -14], [44, -11], [34, -13]]), skin, 4);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(51, -15);
        ctx.lineTo(43, -14);
        ctx.stroke();
        eyeball(ctx, 42, -19.4, 1.6, '#c98a2a', true);
      }
      leg(-13, -24, swing, 24, true);
      leg(17, -22, -swing, 22, true);
    } else {
      const rex = kind === 'rex';
      leg(-4, -34, -swing, 34, false);
      const body = rex
        ? tube([[-68, -40 + wag], [-44, -45 + wag * 0.5], [-20, -45], [0, -45], [15, -54], [22, -66]], [2, 9, 21, 30, 23, 17])
        : tube([[-74, -48 + wag], [-44, -47 + wag * 0.5], [-16, -42], [0, -42], [14, -48], [23, -60]], [2, 6, 15, 21, 13, 8]);
      solid(ctx, body, skin, rex ? 11 : 7);
      ctx.save();
      ctx.clip(body);
      puff(ctx, 10, rex ? -32 : -34, 17, belly, 0.7);
      ctx.restore();
      marks(body, -62, 14, -68, rex ? -42 : -40);
      if (rex) {
        const jaw = 0.12 + roar * 0.42 + Math.abs(Math.sin(phase * 0.5)) * 0.08;
        ctx.save();
        ctx.translate(20, -64);
        ctx.rotate(jaw);
        solid(ctx, outline([[-4, -3], [12, -1], [27, 0], [28, 4], [16, 7], [0, 6]]), shade, 3);
        ctx.fillStyle = '#efe6cf';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(10 + i * 3, 0.4);
          ctx.lineTo(11.4 + i * 3, -3.4);
          ctx.lineTo(12.6 + i * 3, 0.4);
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = '#efe6cf';
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.moveTo(26 + i * 2.8, -66);
          ctx.lineTo(27.4 + i * 2.8, -60.6 - (i % 2));
          ctx.lineTo(28.8 + i * 2.8, -66);
          ctx.fill();
        }
        solid(ctx, outline([[13, -72], [20, -82], [31, -81], [36, -78], [48, -75], [51, -69], [48, -65], [34, -64], [22, -62], [14, -64]]), skin, 6);
        solid(ctx, tube([[25, -80.4], [33, -78]], [3, 2]), shade, 1.2);
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(46.6, -73, 1.8, 1.2);
        eyeball(ctx, 30, -76, 1.9, '#e0a41e', true);
      } else {
        ctx.save();
        ctx.translate(23, -63);
        ctx.rotate(0.1 + roar * 0.35);
        solid(ctx, outline([[-3, -2], [12, 0], [21, 0.6], [20, 3], [4, 4]]), shade, 1.8);
        ctx.restore();
        ctx.fillStyle = '#efe6cf';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.moveTo(30 + i * 2.3, -63);
          ctx.lineTo(31 + i * 2.3, -60);
          ctx.lineTo(32 + i * 2.3, -63);
          ctx.fill();
        }
        solid(ctx, outline([[17, -64], [21, -71], [30, -70], [40, -67], [46, -64.6], [45, -62], [32, -61.4], [20, -60]]), skin, 4);
        // feathers along the neck and arm
        for (let i = 0; i < 7; i++) solid(ctx, outline([[19 - i * 2.6, -67 + i * 4], [10 - i * 3, -73 + i * 4.4], [16 - i * 2.8, -62 + i * 4]]), hide(i % 2 ? dark : light), 1.4);
        eyeball(ctx, 28.6, -67, 1.7, '#e0a41e', true);
      }
      const ay = rex ? -47 : -42;
      const rch = Math.sin(phase) * 2;
      solid(ctx, tube([[13, ay], [17, ay + 8], [24, ay + 8 + rch]], rex ? [6, 4.4, 2.6] : [6.4, 4.4, 3]), skin, 2);
      if (!rex) solid(ctx, outline([[14, ay + 3], [4, ay + 13], [12, ay + 14], [20, ay + 10]]), hide(light), 2);
      ctx.strokeStyle = '#2b2620';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(24, ay + 8 + rch);
      ctx.lineTo(27, ay + 11 + rch);
      ctx.moveTo(24, ay + 8 + rch);
      ctx.lineTo(28, ay + 8.6 + rch);
      ctx.stroke();
      leg(2, -34, swing, 34, true);
    }

    // a wild one (no name) has no saddle
    if (!label) {
      ctx.restore();
      return;
    }
    // saddle and rider
    const ry = kind === 'rex' ? -58 : kind === 'raptor' ? -50 : kind === 'stego' ? -55 : -49;
    const rx = -6;
    if (kind !== 'stego') solid(ctx, outline([[rx - 9, ry + 1], [rx, ry + 3], [rx + 9, ry - 1], [rx + 7, ry + 9], [rx - 7, ry + 10]]), fillOf(ctx, 'leather', 0, 0, 20, '#7a4a28'), 2.4);
    person(ctx, rx, ry + 20, 42, { shirt: '#2f5fae', pants: '#4a3b2c', hat: 'helmet', hatColor: color, head: 1.4 }, { face: 1, pose: roar ? 'throw' : 'ride' });

    // roar puff
    if (flags & 2 && Math.floor(performance.now() / 120) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      write(ctx, '💨', -80, -20);
    }
    ctx.restore();

    // name
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const ly = y - (four ? 78 : 90) * s;
    write(ctx, label, x, ly, undefined, 'stroke');
    ctx.fillStyle = me ? '#fff' : color;
    write(ctx, label, x, ly);
    if (me && this.roaring > 0) {
      ctx.font = `900 ${Math.round(22 * s)}px system-ui, sans-serif`;
      ctx.fillStyle = '#ffe066';
      ctx.strokeStyle = '#7a2a00';
      ctx.lineWidth = 4;
      ctx.strokeText('ROAR!', x + 50 * s, y - 80 * s);
      ctx.fillText('ROAR!', x + 50 * s, y - 80 * s);
    }
  }

  /** A bar along the top: start to finish, a dot per dino. */
  private drawRaceBar(cw: number) {
    const ctx = this.ctx;
    const top = 66,
      l = 30,
      r = cw - 40;
    const bx = (x: number) => l + (Math.max(0, Math.min(FINISH, x)) / FINISH) * (r - l);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, l - 6, top - 4, r - l + 12, 8, 4);
    ctx.fill();
    ctx.font = '14px system-ui';
    ctx.textAlign = 'left';
    write(ctx, '🏁', r + 6, top + 5);
    const dot = (x: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx(x), top, big ? 7 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && o.status !== 3) dot(o.x, o.color, false);
    dot(this.x, this.o.me.color, true);
  }
}


function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

function mix(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `#${[ch(16), ch(8), ch(0)].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A small preview of a dino, for the picker on the title screen. */
export function drawDinoPreview(canvas: HTMLCanvasElement, kind: DinoKind, color: string) {
  const fake = Object.create(Race.prototype) as { ctx: CanvasRenderingContext2D; roaring: number };
  const ctx = canvas.getContext('2d')!;
  fake.ctx = ctx;
  fake.roaring = 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const s = canvas.height / 100;
  (Race.prototype as unknown as { drawDino: (...a: unknown[]) => void }).drawDino.call(fake, canvas.width / 2 + 8 * s, canvas.height - 6 * s, s, kind, color, 0.6, 0, ' ', false, false);
}
