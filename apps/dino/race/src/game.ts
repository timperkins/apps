import { weather } from '../../src/levels';
import { FINISH, FLYER_LOW, LEVEL, METEOR_LAND, buildTrack, gapAt, meteorHeight, rng, type Thing, type Track } from './track';
import { sfx } from './audio';
import { blend, boulder, eyeball, fire, glow, outline, shadow, solid, tree, tube } from '../../src/flat';

// One race: your dino, everyone else's dinos (as their devices report them), and the jungle track.

export type DinoKind = 'rex' | 'raptor' | 'trike' | 'stego';
export const DINOS: { kind: DinoKind; name: string }[] = [
  { kind: 'rex', name: 'T-Rex' },
  { kind: 'raptor', name: 'Raptor' },
  { kind: 'trike', name: 'Trike' },
  { kind: 'stego', name: 'Stego' },
];

/** The ground of each level: soil, the strip on top, and pebbles. */
const GROUND: Record<'grass' | 'dirt' | 'sand' | 'snow' | 'lava', [string, string, string]> = {
  grass: ['#7a5230', '#5aa83a', '#6a4424'],
  dirt: ['#7a5230', '#a87a48', '#5e3c20'],
  sand: ['#c99a58', '#f0d494', '#a87c40'],
  snow: ['#9fc0da', '#ffffff', '#83a6c4'],
  lava: ['#3d3030', '#6a4a44', '#ff7a2f'],
};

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
    sky.addColorStop(0, '#5ec2ec');
    sky.addColorStop(1, '#d4f4c4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, groundY + 2);
    ctx.fillStyle = 'rgba(255,250,200,0.9)';
    ctx.beginPath();
    ctx.arc(cw * 0.82, groundY * 0.22, 34 * scale, 0, Math.PI * 2);
    ctx.fill();

    // far hills and a volcano
    ctx.fillStyle = '#7fb889';
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let px = 0; px <= cw + 10; px += 10) {
      const wx = px / scale + camX * 0.1;
      ctx.lineTo(px, groundY - (90 + Math.sin(wx * 0.006) * 34 + Math.sin(wx * 0.017) * 14) * scale);
    }
    ctx.lineTo(cw, groundY);
    ctx.fill();
    const vx = ((((2600 - camX * 0.1) % 3000) + 3000) % 3000) * scale - 200 * scale;
    ctx.fillStyle = '#6a7d6a';
    ctx.beginPath();
    ctx.moveTo(vx - 160 * scale, groundY - 60 * scale);
    ctx.lineTo(vx - 30 * scale, groundY - 220 * scale);
    ctx.lineTo(vx + 30 * scale, groundY - 220 * scale);
    ctx.lineTo(vx + 160 * scale, groundY - 60 * scale);
    ctx.fill();
    ctx.fillStyle = 'rgba(240,240,240,0.7)';
    for (let i = 0; i < 3; i++) {
      const pt = (now * 0.3 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(vx + pt * 40 * scale, groundY - (230 + pt * 70) * scale, (10 + pt * 18) * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // jungle trees, far to near
    const layers = [
      { p: 0.25, trunk: '#4d6b45', leaf: ['#3f8a4a', '#4c9a55'] },
      { p: 0.5, trunk: '#4a3a24', leaf: ['#2f7a3a', '#3a8c44'] },
      { p: 0.75, trunk: '#3a2a18', leaf: ['#1f6a2c', '#2a7a34'] },
    ];
    layers.forEach((L, li) => {
      for (const tr of this.trees[li]) {
        const period = 2400;
        let x = ((((tr.x - camX * L.p) % period) + period) % period) - 200;
        for (; x < viewW + 200; x += period) {
          const px = x * scale;
          const base = groundY + (li - 2) * 4 * scale;
          if (LEVEL.trees !== 'broad') {
            tree(ctx, px, base, (tr.h + tr.r) * 1.25 * scale, LEVEL.trees, 0.4 - li * 0.18, '#a9c4b8');
            continue;
          }
          ctx.fillStyle = L.trunk;
          ctx.fillRect(px - 5 * scale, base - tr.h * scale, 10 * scale, tr.h * scale);
          ctx.fillStyle = L.leaf[tr.tone < 0.5 ? 0 : 1];
          for (const [dx, dy, rr] of [[0, 0, 1], [-0.8, 0.35, 0.75], [0.8, 0.35, 0.75]]) {
            ctx.beginPath();
            ctx.arc(px + dx * tr.r * scale, base - (tr.h - dy * tr.r) * scale, tr.r * rr * scale, 0, Math.PI * 2);
            ctx.fill();
          }
          if (li === 2 && tr.tone > 0.6) {
            // hanging vine
            ctx.strokeStyle = '#2f8a3a';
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
      const [soil, top, pebble] = GROUND[LEVEL.ground];
      ctx.fillStyle = soil;
      ctx.fillRect(x0, sy(0), x1 - x0, ch - sy(0) + 20);
      ctx.fillStyle = top;
      ctx.fillRect(x0, sy(0) - 3 * scale, x1 - x0, 10 * scale);
      ctx.fillStyle = pebble;
      for (let s = Math.ceil(Math.max(a, left) / 70) * 70; s < Math.min(b, right); s += 70) ctx.fillRect(sx(s + ((s * 13) % 40)), sy(-26 - ((s * 7) % 30)), 6 * scale, 4 * scale);
    };
    let from = -10000;
    for (const g of this.track.gaps) {
      drawGround(from, g.x);
      from = g.x + g.w;
      if (g.x + g.w > left && g.x < right) {
        // river
        const x0 = sx(g.x),
          x1 = sx(g.x + g.w);
        ctx.fillStyle = '#5a3a20';
        ctx.fillRect(x0, sy(0), x1 - x0, ch);
        const wy = sy(-34);
        const wg = ctx.createLinearGradient(0, wy, 0, ch);
        wg.addColorStop(0, LEVEL.river === 'lava' ? '#ffb02e' : LEVEL.river === 'ice' ? '#d8f1ff' : '#4fc3f7');
        wg.addColorStop(1, LEVEL.river === 'lava' ? '#d0340f' : LEVEL.river === 'ice' ? '#5f9fc8' : '#1a5f9a');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.moveTo(x0, ch);
        for (let px = x0; px <= x1; px += 4) ctx.lineTo(px, wy + Math.sin(px / (8 * scale) + now * 4) * 2.5 * scale);
        ctx.lineTo(x1, ch);
        ctx.fill();
        if (LEVEL.river === 'lava') glow(ctx, (x0 + x1) / 2, wy, (x1 - x0) * 0.8, '#ff7a20', 0.6);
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
      ctx.fillText(`${(FINISH - m) / 10} m`, x, sy(47));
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
      ctx.fillText(FRUIT[i % 4], sx(f.x), sy(f.y + bob));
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
      ctx.fillText(o.name, isAhead ? ex - 8 : ex + 8, ey + 4);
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
      ctx.strokeText(text, cw / 2, ch * 0.4);
      ctx.fillText(text, cw / 2, ch * 0.4);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.042))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 4;
        const tip = LEVEL.note;
        ctx.strokeText(tip, cw / 2, ch * 0.4 + 44);
        ctx.fillText(tip, cw / 2, ch * 0.4 + 44);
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
      ctx.fillText(banner, cw / 2, 109);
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
    const skin = '#8a6f52';
    const far = '#54432f';
    const wing = (dx: number, lift: number) => outline([[-8 + dx, -3], [4 + dx, -20 - lift * 0.5], [30 + dx, -30 - lift], [58 + dx, -14 - lift * 1.4], [34 + dx, -8 - lift * 0.6], [16 + dx, 3]]);
    solid(ctx, wing(6, up * 0.8), far);
    solid(ctx, tube([[34, -2], [14, 0], [-10, 0], [-26, -7]], [2, 6, 9, 6]), skin);
    // head: a long beak in front, a crest behind
    solid(ctx, outline([[-22, -14], [-30, -15], [-62, -5], [-34, -2], [-24, -3]]), '#b08a5a');
    solid(ctx, outline([[-26, -14], [-8, -30], [-18, -9]]), '#a5462c');
    eyeball(ctx, -29, -10, 2, '#d99a2a', true);
    solid(ctx, wing(-4, up), skin);
    ctx.restore();
  }

  private drawThing(th: Thing, x: number, gy: number, s: number, now: number) {
    const ctx = this.ctx;
    const w = th.w * s,
      h = th.h * s;
    if (th.kind === 'log') {
      ctx.fillStyle = '#7a4a22';
      roundRect(ctx, x, gy - h, w, h, h / 2);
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
      ctx.fillStyle = '#7d7d88';
      ctx.beginPath();
      ctx.moveTo(x, gy + 2);
      ctx.lineTo(x + w * 0.08, gy - h * 0.6);
      ctx.lineTo(x + w * 0.35, gy - h);
      ctx.lineTo(x + w * 0.75, gy - h * 0.92);
      ctx.lineTo(x + w, gy - h * 0.45);
      ctx.lineTo(x + w, gy + 2);
      ctx.fill();
      ctx.fillStyle = '#a3a3ae';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.15, gy - h * 0.6);
      ctx.lineTo(x + w * 0.36, gy - h * 0.92);
      ctx.lineTo(x + w * 0.55, gy - h * 0.8);
      ctx.lineTo(x + w * 0.3, gy - h * 0.5);
      ctx.fill();
      ctx.fillStyle = '#5c9a3a';
      ctx.beginPath();
      ctx.ellipse(x + w * 0.7, gy - h * 0.88, 7 * s, 3 * s, 0.2, 0, Math.PI * 2);
      ctx.fill();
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
      boulder(ctx, x + w / 2, gy - up - h * 0.42, w * 0.56, h * 0.62);
      fire(ctx, x + w / 2, gy - up - h * 0.9, 13 * s, now + th.x);
    } else if (th.kind === 'flyer') {
      this.drawFlyer(x + w / 2, gy - (FLYER_LOW + 22 + Math.sin(now * 3 + th.x) * 4) * s, s, now * 9 + th.x);
      shadow(ctx, x + w / 2, gy + 2 * s, w * 0.7, 5 * s, 0.35);
    } else if (th.kind === 'mud') {
      ctx.fillStyle = '#5a3a1c';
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

    const leg = (hx: number, hy: number, a: number, len: number, col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      const kx = hx + Math.sin(a) * len * 0.55,
        ky = hy + Math.cos(a) * len * 0.55;
      ctx.lineTo(kx, ky);
      ctx.lineTo(kx + Math.sin(a * 0.4) * len * 0.45 + 2, hy + len - bob);
      ctx.stroke();
    };

    // far legs
    if (four) {
      leg(-16, -22, -swing, 22, dark);
      leg(14, -22, swing, 22, dark);
    } else leg(-4, -30, -swing, 30, dark);

    // tail
    ctx.fillStyle = color;
    const wag = Math.sin(phase * 0.5) * 3;
    ctx.beginPath();
    if (kind === 'raptor') {
      ctx.moveTo(-14, -42);
      ctx.lineTo(-64, -46 + wag);
      ctx.lineTo(-14, -32);
    } else if (four) {
      ctx.moveTo(-20, -36);
      ctx.lineTo(-58, -18 + wag);
      ctx.lineTo(-20, -22);
    } else {
      ctx.moveTo(-16, -46);
      ctx.lineTo(-56, -36 + wag);
      ctx.lineTo(-16, -30);
    }
    ctx.fill();
    if (kind === 'stego') {
      ctx.fillStyle = light;
      for (const [tx, ty] of [[-50, -20], [-44, -22]]) {
        ctx.beginPath();
        ctx.moveTo(tx, ty + wag * 0.8);
        ctx.lineTo(tx - 4, ty - 10 + wag * 0.8);
        ctx.lineTo(tx + 4, ty + wag * 0.8);
        ctx.fill();
      }
    }

    // back plates (stego), under the body
    if (kind === 'stego') {
      ctx.fillStyle = light;
      for (let i = 0; i < 5; i++) {
        const px = -22 + i * 11,
          ph = 14 - Math.abs(i - 2) * 3;
        ctx.beginPath();
        ctx.moveTo(px - 6, -40 + Math.abs(i - 2) * 2);
        ctx.lineTo(px, -40 - ph + Math.abs(i - 2) * 2);
        ctx.lineTo(px + 6, -40 + Math.abs(i - 2) * 2);
        ctx.fill();
      }
    }

    // body
    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === 'raptor') ctx.ellipse(0, -40, 20, 11, -0.1, 0, Math.PI * 2);
    else if (four) ctx.ellipse(-2, -32, 27, 15, 0, 0, Math.PI * 2);
    else ctx.ellipse(0, -42, 22, 15, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    if (four) ctx.ellipse(0, -24, 18, 5, 0, 0, Math.PI * 2);
    else ctx.ellipse(6, -34, 12, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    if (kind === 'raptor') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      for (const sx of [-10, -3, 4]) {
        ctx.beginPath();
        ctx.moveTo(sx, -50);
        ctx.lineTo(sx - 3, -42);
        ctx.stroke();
      }
    }

    // head
    ctx.fillStyle = color;
    if (kind === 'rex') {
      ctx.beginPath();
      ctx.roundRect(10, -76, 32, 20, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(10, -60);
      ctx.lineTo(18, -48);
      ctx.lineTo(24, -60);
      ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.roundRect(16, -60, 24, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(20 + i * 5, -60);
        ctx.lineTo(22 + i * 5, -56);
        ctx.lineTo(24 + i * 5, -60);
        ctx.fill();
      }
      eye(ctx, 30, -70);
      // little arm
      ctx.strokeStyle = dark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(14, -40);
      ctx.lineTo(22, -36 + Math.sin(phase) * 2);
      ctx.stroke();
    } else if (kind === 'raptor') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(12, -44);
      ctx.lineTo(20, -58);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(28, -62, 14, 7, 0.1, 0, Math.PI * 2);
      ctx.fill();
      eye(ctx, 30, -64);
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, -38);
      ctx.lineTo(22, -32);
      ctx.stroke();
    } else if (kind === 'trike') {
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.ellipse(20, -42, 11, 15, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(32, -32, 14, 10, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4ead0';
      for (const [hx, hy, l] of [[30, -40, 14], [36, -40, 12], [44, -30, 7]]) {
        ctx.beginPath();
        ctx.moveTo(hx - 3, hy);
        ctx.lineTo(hx + l * 0.8, hy - l * 0.6);
        ctx.lineTo(hx + 3, hy + 2);
        ctx.fill();
      }
      eye(ctx, 34, -36);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(20, -30);
      ctx.lineTo(30, -26);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(34, -24, 9, 6, 0.2, 0, Math.PI * 2);
      ctx.fill();
      eye(ctx, 36, -26);
    }

    // a wild one (no name) has no saddle
    if (!label) {
      ctx.restore();
      return;
    }
    // near legs
    if (four) {
      leg(-12, -22, swing, 22, color);
      leg(18, -22, -swing, 22, color);
    } else leg(2, -30, swing, 30, color);

    // rider
    const ry = kind === 'raptor' ? -50 : four ? -44 : -54;
    const rx = kind === 'stego' ? -2 : -6;
    ctx.fillStyle = '#2a6ee8';
    ctx.beginPath();
    ctx.roundRect(rx - 5, ry - 14, 10, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#f2c79a';
    ctx.beginPath();
    ctx.arc(rx + 1, ry - 20, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(rx + 1, ry - 22, 6.5, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(rx - 5.5, ry - 23, 13, 2);
    ctx.strokeStyle = '#f2c79a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rx + 2, ry - 10);
    ctx.lineTo(rx + 10, ry - 4 + (flags & 2 ? -8 : 0));
    ctx.stroke();

    // roar puff
    if (flags & 2 && Math.floor(performance.now() / 120) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('💨', -80, -20);
    }
    ctx.restore();

    // name
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const ly = y - (four ? 78 : 90) * s;
    ctx.strokeText(label, x, ly);
    ctx.fillStyle = me ? '#fff' : color;
    ctx.fillText(label, x, ly);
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
    ctx.fillText('🏁', r + 6, top + 5);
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

function eye(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(x + 1, y, 1.8, 0, Math.PI * 2);
  ctx.fill();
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
