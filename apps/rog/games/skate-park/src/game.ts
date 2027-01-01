import { DURATION, SESSION, buildPark, groundAt, railY, rng, type Park, type Rail } from './park';
import { boardById, type Board } from './boards';
import { sfx } from './audio';
import { weather } from '../../../shared/levels';
import { shadow } from '../../../shared/flat';

// One run: your skater, everyone else's skaters (as their devices report them), and the park.

const COUNTDOWN = 3;
const STEP = 1 / 120;
const VX = 330;
const G = 1500;
const OLLIE = 560;
/** Land a trick this far through and it still counts. */
const LAND_OK = 0.72;

export interface Skater {
  id: number;
  name: string;
  color: string;
  board: string;
}

/** 0 skating, 1 run over, 3 left. */
export type Status = 0 | 1 | 3;

/** 0 rolling, 1 air, 2 grind, 3 grab, 4 flip, 5 bail. */
export type Pose = 0 | 1 | 2 | 3 | 4 | 5;

/** What a device sends: [x, y, pose, spin angle, score, status]. */
export type Snap = [number, number, Pose, number, number, Status];

export interface Outcome {
  score: number;
  /** The biggest combo you landed. */
  best: number;
  tricks: number;
}

type TrickKind = 'flip' | 'grab' | 'spin';

interface Part {
  name: string;
  pts: number;
}

interface Other extends Skater {
  b: Board;
  x: number;
  y: number;
  tx: number;
  ty: number;
  pose: Pose;
  ang: number;
  score: number;
  status: Status;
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

interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

// ---- input ----

const edges = { jump: false, flip: false, grab: false, spin: false };
type Btn = keyof typeof edges;
const KEYS: Record<string, Btn> = {
  Space: 'jump',
  ArrowUp: 'jump',
  KeyW: 'jump',
  KeyJ: 'flip',
  KeyZ: 'flip',
  ArrowLeft: 'flip',
  KeyK: 'grab',
  KeyX: 'grab',
  ArrowDown: 'grab',
  KeyL: 'spin',
  KeyC: 'spin',
  ArrowRight: 'spin',
};
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  const b = KEYS[e.code];
  if (!b) return;
  e.preventDefault();
  if (!e.repeat) edges[b] = true;
});

/** Hooks up the on-screen buttons: each one fires the moment it's touched. */
export function bindButtons(btns: Record<Btn, HTMLElement>) {
  for (const [k, el] of Object.entries(btns) as [Btn, HTMLElement][]) {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      edges[k] = true;
      el.classList.add('down');
    });
    const off = () => el.classList.remove('down');
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
}

const GRABS = ['Indy Grab', 'Melon Grab', 'Stalefish', 'Method', 'Nosegrab', 'Rocket Air', 'Tailgrab', 'Japan Air'];
const FLIPS = ['Kickflip', 'Double Kickflip', 'Triple Kickflip', 'Quad Kickflip'];
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// ---- the run ----

export interface RunOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Skater;
  others: Skater[];
  /** When your run ends. */
  onOutcome: (o: Outcome) => void;
}

export class Run {
  readonly park: Park;
  readonly board: Board;
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private acc = 0;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  // your skater
  x = 0;
  y = 0;
  vy = 0;
  slope = 0;
  mode: 'ground' | 'air' | 'grind' | 'bail' = 'ground';
  status: Status = 0;
  score = 0;
  best = 0;
  tricks = 0;
  private rail: Rail | null = null;
  private speedK = 1;
  private bailT = 0;
  private respawnX = 0;
  private jumpBuf = 0;
  private trick: { kind: TrickKind; t: number; dur: number } | null = null;
  private queued: TrickKind | null = null;
  private spin = 0;
  private spinFrom = 0;
  private airT = 0;
  private counts = { flip: 0, grab: 0, spin: 0 };
  private grabN = 0;
  private parts: Part[] = [];
  private grindSfx = 0;
  private timeUp = false;
  private hint = { i: 0 };
  // the rest
  readonly others = new Map<number, Other>();
  private particles: Particle[] = [];
  private popups: Popup[] = [];
  private camX = 0;
  private camY = 0;
  private shake = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private bannerColor = '#fff';
  private skyline: { w: number; h: number; c: string }[] = [];

  constructor(private o: RunOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.board = boardById(o.me.board);
    this.park = buildPark(o.seed, VX * 1.15 * (DURATION + 4));
    for (const r of o.others)
      this.others.set(r.id, { ...r, b: boardById(r.board), x: 0, y: 0, tx: 0, ty: 0, pose: 0, ang: 0, score: 0, status: 0, seen: false });
    const br = rng(o.seed ^ 0x5bd1e995);
    const tones = ['#7d8db8', '#8e9cc4', '#6f7fae', '#9aa6cc'];
    for (let i = 0; i < 40; i++) this.skyline.push({ w: 50 + br() * 70, h: 80 + br() * 200, c: tones[Math.floor(br() * tones.length)] });
    for (const k of Object.keys(edges) as Btn[]) edges[k] = false;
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

  get pose(): Pose {
    if (this.mode === 'bail') return 5;
    if (this.mode === 'grind') return 2;
    if (this.mode === 'air') return this.trick?.kind === 'grab' ? 3 : this.trick?.kind === 'flip' ? 4 : 1;
    return 0;
  }

  snapshot(): Snap {
    return [Math.round(this.x), Math.round(this.y), this.pose, Math.round(this.spin), Math.round(this.score), this.status];
  }

  setOther(id: number, x: number, y: number, pose: Pose, ang: number, score: number, status: Status) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen || Math.abs(p.tx - x) > 300) {
      p.x = x;
      p.y = y;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    if (p.pose !== 5 && pose === 5) this.burst(x, y + 30, p.color, 14);
    p.pose = pose;
    p.ang = ang;
    p.score = score;
    p.status = status;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  show(text: string, color = '#fff', time = 1.4) {
    this.banner = text;
    this.bannerT = time;
    this.bannerColor = color;
  }

  /** Place among everyone still skating, by score. */
  place(): number {
    let p = 1;
    for (const o of this.others.values()) if (o.status !== 3 && o.score > this.score) p++;
    return p;
  }

  /** The combo you're in the middle of: its tricks, points and multiplier. */
  get combo() {
    const pts = this.parts.reduce((s, p) => s + p.pts, 0);
    return { parts: this.parts, pts, mult: this.parts.length };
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
        this.show(String(n), '#fff', 0.9);
      }
      for (const k of Object.keys(edges) as Btn[]) edges[k] = false;
      return;
    }
    if (prevT < 0) {
      sfx.beep(true);
      this.show('GO!', '#7ae15a', 0.9);
    }
    if (this.status !== 0) return;
    if (!this.timeUp && this.t >= DURATION) {
      this.timeUp = true;
      sfx.whistle();
      this.show("Time's up!", '#ffe066', 2);
    }
    if (this.timeUp && (this.mode === 'ground' || this.mode === 'bail' || this.t > DURATION + 3)) {
      this.finishRun();
      return;
    }

    const b = this.board;
    this.jumpBuf = Math.max(0, this.jumpBuf - dt);
    if (edges.jump) this.jumpBuf = 0.14;
    const press: TrickKind[] = [];
    for (const k of ['flip', 'grab', 'spin'] as TrickKind[]) if (edges[k]) press.push(k);
    for (const k of Object.keys(edges) as Btn[]) edges[k] = false;

    if (this.mode === 'bail') {
      this.bailT -= dt;
      if (this.bailT <= 0) {
        this.x = Math.max(this.x, this.respawnX);
        const g = groundAt(this.park, this.x, this.hint);
        this.y = g ? g.y : 0;
        this.slope = g ? g.slope : 0;
        this.mode = 'ground';
        this.speedK = 0;
        this.spin = 0;
      }
      return;
    }

    // pressing a trick on the ground (or a rail) pops an ollie first, then does the trick
    if (press.length && this.mode !== 'air') this.jumpBuf = 0.14;

    this.speedK = Math.min(1, this.speedK + dt * 1.5);
    const vx = VX * b.speed * (0.3 + 0.7 * this.speedK);
    const prevX = this.x,
      prevY = this.y;
    this.x += vx * dt;

    if (this.mode === 'ground') {
      const g = groundAt(this.park, this.x, this.hint);
      if (!g || g.y < prevY - 5) {
        // rolled off a lip or into a pit
        this.takeOff(this.slope * vx);
      } else {
        this.y = g.y;
        this.slope = g.slope;
        if (this.jumpBuf > 0) this.ollie(vx);
      }
    } else if (this.mode === 'grind' && this.rail) {
      const r = this.rail;
      this.slope = (r.y2 - r.y1) / (r.x2 - r.x1);
      this.y = railY(r, Math.min(this.x, r.x2));
      const last = this.parts[this.parts.length - 1];
      if (last) last.pts += 260 * dt;
      this.grindSfx -= dt;
      if (this.grindSfx <= 0) {
        this.grindSfx = 0.16;
        sfx.grind();
      }
      if (Math.random() < 0.6)
        this.particles.push({ x: this.x + (Math.random() - 0.5) * 20, y: this.y, vx: -60 - Math.random() * 120, vy: 40 + Math.random() * 120, life: 0.35, max: 0.35, color: Math.random() < 0.5 ? '#ffe066' : '#ffae2e', size: 2.5, grav: 700 });
      if (this.jumpBuf > 0) this.ollie(vx);
      else if (this.x >= r.x2) {
        this.rail = null;
        this.takeOff(this.slope * vx + 140);
      }
    } else if (this.mode === 'air') {
      this.vy -= G * b.grav * SESSION.gravity * dt;
      this.y += this.vy * dt;
      this.airT += dt;
      // tricks
      if (this.trick) {
        this.trick.t += dt * b.trick;
        const k = Math.min(1, this.trick.t / this.trick.dur);
        if (this.trick.kind === 'spin') this.spin = this.spinFrom + 180 * k;
        if (this.trick.t >= this.trick.dur) this.completeTrick();
      }
      for (const k of press) {
        if (!this.trick) this.startTrick(k);
        else this.queued = k;
      }
      if (!this.trick && this.queued) {
        const q = this.queued;
        this.queued = null;
        this.startTrick(q);
      }
      // onto a rail?
      if (this.vy <= 0) {
        for (const r of this.park.rails) {
          if (this.x < r.x1 || this.x > r.x2 - 10) continue;
          const ry = railY(r, this.x),
            pry = railY(r, Math.max(r.x1, prevX));
          if (prevY >= pry - 4 && this.y <= ry) {
            this.landRail(r);
            break;
          }
        }
      }
      if (this.mode === 'air') {
        const g = groundAt(this.park, this.x, this.hint);
        if (g && this.y <= g.y && prevY >= g.y - 40) this.landGround(g.y, g.slope);
        else if (this.y < -180) {
          // down a pit: climb out on the far side
          let gx = this.x;
          while (!groundAt(this.park, gx) && gx < this.x + 600) gx += 10;
          this.bail(gx + 40);
        }
      }
    }

    // crates: over them, or into them
    if (this.mode === 'ground' || this.mode === 'air')
      for (const c of this.park.crates)
        if (this.x > c.x - 12 && this.x < c.x + c.w + 6 && this.y < c.h - 6) {
          this.burst(this.x + 20, this.y + 20, '#b98a55', 14);
          this.bail(c.x + c.w + 40);
          break;
        }

    // stars
    for (const s of this.park.stars) {
      if (s.taken || Math.abs(s.x - this.x) > 34) continue;
      if (Math.abs(s.y - (this.y + 40)) < 48) {
        s.taken = true;
        const pts = Math.round(100 * b.points);
        this.score += pts;
        this.popups.push({ x: s.x, y: s.y + 10, text: `⭐ +${pts}`, life: 1, color: '#ffe066' });
        this.burst(s.x, s.y, '#ffe066', 10);
        sfx.star();
      }
    }

    // board trails
    if (b.trail !== 'none' && this.pose !== 5 && Math.random() < 0.7) {
      const c =
        b.trail === 'fire'
          ? ['#ff4a1a', '#ffb02e', '#ffe066'][Math.floor(Math.random() * 3)]
          : b.trail === 'rainbow'
            ? b.deck[Math.floor(Math.random() * b.deck.length)]
            : b.trail === 'stars'
              ? ['#ffffff', '#9ef0ff', '#ff6fd8'][Math.floor(Math.random() * 3)]
              : b.trail === 'glow'
                ? '#2ee6c5'
                : '#fff24a';
      this.particles.push({ x: this.x - 20, y: this.y + 6 + Math.random() * 6, vx: -40 - Math.random() * 60, vy: (Math.random() - 0.3) * 50, life: 0.5, max: 0.5, color: c, size: b.trail === 'stars' ? 2 : 3.5, grav: b.trail === 'fire' ? -120 : 0 });
    }
  }

  private takeOff(vy: number) {
    this.mode = 'air';
    this.vy = vy;
    this.airT = 0;
    this.counts = { flip: 0, grab: 0, spin: 0 };
  }

  private ollie(vx: number) {
    this.jumpBuf = 0;
    const base = Math.max(0, this.slope * vx);
    this.rail = null;
    this.takeOff(base + OLLIE * this.board.pop);
    sfx.pop();
  }

  private startTrick(kind: TrickKind) {
    const dur = kind === 'flip' ? 0.36 : kind === 'grab' ? 0.46 : 0.42;
    this.trick = { kind, t: 0, dur };
    if (kind === 'spin') this.spinFrom = this.spin;
    (kind === 'flip' ? sfx.flip : kind === 'grab' ? sfx.grab : sfx.spin)();
  }

  private completeTrick() {
    const tr = this.trick;
    if (!tr) return;
    this.trick = null;
    this.tricks++;
    if (tr.kind === 'spin') this.spin = this.spinFrom + 180;
    const n = ++this.counts[tr.kind];
    if (tr.kind === 'flip') this.addPart(FLIPS[n - 1] ?? `${n}x Kickflip`, 150 + 60 * (n - 1));
    else if (tr.kind === 'grab') this.addPart(GRABS[this.grabN++ % GRABS.length], 200);
    else this.addPart(String(180 * n), 180 + 90 * (n - 1));
  }

  private addPart(name: string, pts: number) {
    // a bigger spin replaces the smaller one (180, then 360, in one air)
    const last = this.parts[this.parts.length - 1];
    if (last && /^\d+$/.test(name) && /^\d+$/.test(last.name) && this.counts.spin > 1) {
      last.name = name;
      last.pts += pts;
      return;
    }
    this.parts.push({ name, pts });
  }

  /** Mid-trick when you touch down? Finish it if it's nearly done, or bail. */
  private safeToLand() {
    if (!this.trick) return true;
    if (this.trick.t / this.trick.dur < LAND_OK) return false;
    this.completeTrick();
    return true;
  }

  private landGround(gy: number, slope: number) {
    if (!this.safeToLand()) {
      this.y = gy;
      this.bail(this.x);
      return;
    }
    this.y = gy;
    this.slope = slope;
    this.mode = 'ground';
    this.queued = null;
    this.spin = Math.round(this.spin / 180) * 180;
    if (this.airT > 0.9 && this.parts.length) this.addPart('Big Air', Math.round(120 * this.airT));
    this.bank();
    sfx.land();
    for (let i = 0; i < 6; i++)
      this.particles.push({ x: this.x + (Math.random() - 0.5) * 40, y: gy + 2, vx: (Math.random() - 0.5) * 120, vy: Math.random() * 60, life: 0.4, max: 0.4, color: '#d8d2c4', size: 3, grav: 300 });
    if (this.jumpBuf > 0) this.ollie(VX * this.board.speed);
  }

  private landRail(r: Rail) {
    if (!this.safeToLand()) {
      this.bail(this.x);
      return;
    }
    this.mode = 'grind';
    this.rail = r;
    this.vy = 0;
    this.queued = null;
    this.spin = Math.round(this.spin / 180) * 180;
    this.y = railY(r, this.x);
    this.addPart(r.hand ? 'Boardslide' : this.parts.length % 2 ? 'Crooked Grind' : '50-50 Grind', 100);
    sfx.land();
  }

  private bank() {
    const { pts, mult } = this.combo;
    this.parts = [];
    if (!pts) return;
    const total = Math.round(pts * mult * this.board.points);
    this.score += total;
    this.best = Math.max(this.best, total);
    this.popups.push({ x: this.x, y: this.y + 100, text: `+${fmt(total)}`, life: 1.2, color: mult >= 3 ? '#ff6fd8' : '#7ae15a' });
    if (mult >= 4) this.show(`${mult}x COMBO! +${fmt(total)}`, '#ff6fd8', 1.6);
    else if (mult >= 3) this.show(`Sweet! +${fmt(total)}`, '#7ae15a', 1.2);
    sfx.bank(mult >= 3);
  }

  private bail(respawnX: number) {
    this.mode = 'bail';
    this.bailT = 1.1;
    this.respawnX = respawnX;
    this.rail = null;
    this.trick = null;
    this.queued = null;
    this.parts = [];
    this.vy = 0;
    this.shake = 0.35;
    this.show('BAIL!', '#ff5a5f', 1);
    sfx.bail();
    this.burst(this.x, this.y + 30, this.o.me.color, 18);
  }

  private finishRun() {
    if (this.status !== 0) return;
    this.status = 1;
    this.trick = null;
    if (this.mode === 'ground') this.bank();
    this.parts = [];
    this.o.onOutcome({ score: Math.round(this.score), best: Math.round(this.best), tricks: this.tricks });
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 80 + Math.random() * 220;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 80, life: 0.7, max: 0.7, color, size: 2 + Math.random() * 3, grav: 600 });
    }
  }

  /** Once per drawn frame: smooth the other skaters, particles and the camera. */
  private frame(dt: number) {
    for (const p of this.others.values()) {
      if (p.status === 0 && p.pose !== 5 && this.t > 0) p.tx += VX * p.b.speed * dt;
      p.x += (p.tx - p.x) * Math.min(1, dt * 14);
      p.y += (p.ty - p.y) * Math.min(1, dt * 14);
    }
    for (const q of this.particles) {
      q.life -= dt;
      q.vy -= q.grav * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    this.particles = this.particles.filter(q => q.life > 0);
    if (this.particles.length > 400) this.particles.splice(0, this.particles.length - 400);
    for (const q of this.popups) {
      q.life -= dt;
      q.y += 60 * dt;
    }
    this.popups = this.popups.filter(q => q.life > 0);
    this.bannerT -= dt;
    this.shake = Math.max(0, this.shake - dt);
  }

  // ---- drawing ----

  private draw() {
    const cv = this.o.canvas,
      ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = cv.clientWidth,
      H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
    }
    const k = Math.max(0.35, Math.min(W / 600, H / 420));
    const baseY = H - Math.max(H * 0.3, 170);
    const viewW = W / k;
    // camera: you ride a third of the way across; it rises when you get big air
    const targetX = this.x - viewW * 0.32;
    this.camX = this.t < 0 ? targetX : this.camX + (targetX - this.camX) * 0.25;
    const targetY = Math.max(0, this.y - (baseY / k) * 0.5);
    this.camY += (targetY - this.camY) * 0.08;
    const sh = this.shake > 0 ? (Math.random() - 0.5) * 10 * this.shake : 0;

    // sky
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#5bc0ff');
    sky.addColorStop(0.65, '#bfe6ff');
    sky.addColorStop(1, '#ffe2b0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff6b0';
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.16, 34, 0, Math.PI * 2);
    ctx.fill();
    // far city
    const groundScreen = baseY + this.camY * k;
    let bx = -((this.camX * k * 0.15) % 4000);
    for (let i = 0; bx < W; i = (i + 1) % this.skyline.length) {
      const s = this.skyline[i];
      ctx.fillStyle = s.c;
      ctx.fillRect(bx, groundScreen - s.h * 0.9 * Math.min(1, k + 0.2) - 30, s.w, s.h * 1.2 + 200);
      bx += s.w + 6;
    }
    // trees
    const tp = 0.45,
      spacing = 170;
    const off = (this.camX * k * tp) % spacing;
    for (let tx = -off - spacing; tx < W + spacing; tx += spacing) {
      const idx = Math.floor((this.camX * k * tp + tx) / spacing);
      const h = 50 + ((idx * 73) % 40);
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(tx + 30, groundScreen - h * k - 10, 8 * k + 2, h * k + 10);
      ctx.fillStyle = idx % 3 ? '#3f9b4a' : '#58b356';
      ctx.beginPath();
      ctx.arc(tx + 34, groundScreen - h * k - 18, 30 * k + 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // world: y up
    ctx.setTransform(k * dpr, 0, 0, -k * dpr, (-this.camX * k + sh) * dpr, (baseY + this.camY * k) * dpr);
    const x0 = this.camX - 50,
      x1 = this.camX + viewW + 50;
    const bottom = this.camY - (H - baseY) / k - 20;
    // concrete under everything
    ctx.fillStyle = '#b7b9bf';
    ctx.fillRect(x0, bottom, x1 - x0, -bottom);
    ctx.fillStyle = '#a4a7ae';
    for (let gx = Math.floor(x0 / 160) * 160; gx < x1; gx += 160) ctx.fillRect(gx, bottom, 3, -bottom);
    // pits
    for (const p of this.park.pits) {
      if (p.b < x0 || p.a > x1) continue;
      ctx.fillStyle = '#2a2d36';
      ctx.fillRect(p.a, bottom, p.b - p.a, -bottom + 1);
      ctx.fillStyle = '#1a1c22';
      ctx.fillRect(p.a + 8, bottom, p.b - p.a - 16, -bottom - 20);
    }
    // ramps and boxes
    for (const s of this.park.segs) {
      if (s.x2 < x0 || s.x1 > x1) continue;
      if (s.y1 > 0.5 || s.y2 > 0.5) {
        const fill =
          s.kind === 'kicker' ? '#d99a55' : s.kind === 'mega' ? '#e85d4a' : s.kind === 'box' ? '#5a7fd6' : s.kind === 'stairs' ? '#9ea2aa' : '#aeb2b9';
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(s.x1, 0);
        ctx.lineTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.lineTo(s.x2, 0);
        ctx.fill();
        if (s.kind === 'stairs') {
          const n = Math.max(3, Math.round(s.y1 / 18));
          ctx.fillStyle = '#c9ccd2';
          for (let i = 0; i < n; i++) {
            const sx = s.x1 + ((s.x2 - s.x1) * i) / n,
              sy = s.y1 - (s.y1 * (i + 1)) / n;
            ctx.fillRect(sx, sy, (s.x2 - s.x1) / n, s.y1 / n);
          }
        }
        if (s.kind === 'kicker' || s.kind === 'mega') {
          ctx.strokeStyle = 'rgba(0,0,0,0.12)';
          ctx.lineWidth = 2;
          for (let yy = 14; yy < Math.max(s.y1, s.y2); yy += 14) {
            ctx.beginPath();
            ctx.moveTo(s.x1, yy);
            ctx.lineTo(s.x2, yy);
            ctx.stroke();
          }
        }
      }
    }
    // crates
    for (const c of this.park.crates) {
      if (c.x + c.w < x0 || c.x > x1) continue;
      for (let q = 0; q < Math.round(c.w / c.h); q++) {
        const qx = c.x + q * c.h;
        shadow(ctx, qx + c.h / 2, 0, c.h * 0.75, 7, 0.6);
        const box = new Path2D();
        box.rect(qx + 1, 0, c.h - 2, c.h);
        ctx.fillStyle = '#a8783e';
        ctx.fill(box);
        ctx.fillStyle = '#7e5628';
        for (const e of [0, c.h - 7]) ctx.fillRect(qx + 1, e, c.h - 2, 7);
        for (const e of [1, c.h - 8]) ctx.fillRect(qx + e, 0, 7, c.h);
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#7e5628';
        ctx.beginPath();
        ctx.moveTo(qx + 8, 7);
        ctx.lineTo(qx + c.h - 8, c.h - 7);
        ctx.stroke();
        const lit = ctx.createLinearGradient(qx, c.h, qx + c.h, 0);
        lit.addColorStop(0, 'rgba(255,236,190,0.3)');
        lit.addColorStop(1, 'rgba(0,0,0,0.5)');
        ctx.fillStyle = lit;
        ctx.fill(box);
      }
    }
    // a back edge on each kicker, and coping on the lip
    for (let i = 0; i < this.park.segs.length; i++) {
      const s = this.park.segs[i],
        n = this.park.segs[i + 1];
      if (s.x2 < x0 || s.x1 > x1) continue;
      if ((s.kind === 'kicker' || s.kind === 'mega') && (!n || n.kind !== s.kind)) {
        ctx.fillStyle = s.kind === 'mega' ? '#b8402f' : '#b07a3e';
        ctx.fillRect(s.x2 - 6, 0, 6, s.y2);
        ctx.fillStyle = '#e8ecf0';
        ctx.beginPath();
        ctx.arc(s.x2 - 3, s.y2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // the riding surface
    ctx.strokeStyle = '#6d7079';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let open = false,
      lastX = -Infinity;
    for (const s of this.park.segs) {
      if (s.x2 < x0 || s.x1 > x1) continue;
      if (!open || Math.abs(s.x1 - lastX) > 1) ctx.moveTo(s.x1, s.y1);
      else ctx.lineTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      open = true;
      lastX = s.x2;
    }
    ctx.stroke();
    // box art
    for (const s of this.park.segs) {
      if (s.kind !== 'box' || s.y1 !== s.y2 || s.x2 < x0 || s.x1 > x1) continue;
      this.text('SK8', (s.x1 + s.x2) / 2, s.y1 / 2 - 8, `bold 26px system-ui`, '#ffe066', 'center');
    }
    // rails
    for (const r of this.park.rails) {
      if (r.x2 < x0 || r.x1 > x1) continue;
      ctx.strokeStyle = '#5c6370';
      ctx.lineWidth = 4;
      for (const px of [r.x1 + 12, (r.x1 + r.x2) / 2, r.x2 - 12]) {
        const g = groundAt(this.park, px);
        ctx.beginPath();
        ctx.moveTo(px, railY(r, px));
        ctx.lineTo(px, g ? g.y : 0);
        ctx.stroke();
      }
      ctx.strokeStyle = '#3d434d';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.lineTo(r.x2, r.y2);
      ctx.stroke();
      ctx.strokeStyle = '#e6ebf2';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    // stars
    const now = performance.now() / 1000;
    for (const s of this.park.stars) {
      if (s.taken || s.x < x0 || s.x > x1) continue;
      this.star(s.x, s.y + Math.sin(now * 3 + s.x) * 5, 15, now * 1.5 + s.x);
    }

    // everyone else, then you on top
    for (const p of this.others.values()) {
      if (p.status === 3 || !p.seen || p.x < x0 - 60 || p.x > x1 + 60) continue;
      const g = groundAt(this.park, p.x);
      this.drawSkater(p.x, p.y, p.pose === 0 && g ? g.slope : 0, p.pose, p.ang, now * 9, p.color, p.b, 0.6, p.name);
    }
    const flipPh = this.trick?.kind === 'flip' ? this.trick.t / this.trick.dur : 0;
    this.drawSkater(this.x, this.y, this.mode === 'ground' || this.mode === 'grind' ? this.slope : 0, this.pose, this.spin, flipPh * Math.PI * 2, this.o.me.color, this.board, 1, '');

    for (const q of this.particles) {
      ctx.globalAlpha = Math.max(0, q.life / q.max);
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;
    for (const q of this.popups) {
      ctx.globalAlpha = Math.min(1, q.life * 2);
      this.text(q.text, q.x, q.y, 'bold 24px system-ui', q.color, 'center', true);
    }
    ctx.globalAlpha = 1;

    weather(ctx, W, H, now, SESSION.mood, this.camX * k, 0.85);
    // screen text: the combo you're building, and banners
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const top = Math.max(64, H * 0.12);
    if (this.parts.length) {
      const { pts, mult } = this.combo;
      const names = this.parts.map(p => p.name);
      const line = names.length > 4 ? '… + ' + names.slice(-4).join(' + ') : names.join(' + ');
      const size = Math.min(22, Math.max(14, W / 30));
      ctx.font = `800 ${size}px system-ui`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(line, W / 2, top + 20, W - 20);
      ctx.fillStyle = '#fff';
      ctx.fillText(line, W / 2, top + 20, W - 20);
      ctx.font = `900 ${size + 8}px system-ui`;
      const sum = `${fmt(pts)} × ${mult}`;
      ctx.strokeText(sum, W / 2, top + 20 + size + 14);
      ctx.fillStyle = mult >= 3 ? '#ff6fd8' : '#ffe066';
      ctx.fillText(sum, W / 2, top + 20 + size + 14);
    }
    if (this.bannerT > 0 && this.banner) {
      const big = this.banner.length <= 4;
      ctx.font = `900 ${big ? 72 : Math.min(40, W / 12)}px system-ui`;
      ctx.globalAlpha = Math.min(1, this.bannerT * 3);
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      const by = H * 0.42;
      ctx.strokeText(this.banner, W / 2, by, W - 20);
      ctx.fillStyle = this.bannerColor;
      ctx.fillText(this.banner, W / 2, by, W - 20);
      ctx.globalAlpha = 1;
    }
  }

  /** Text in world space (the world is drawn upside down, so flip it back). */
  private text(s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign, outline = false) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, -1);
    ctx.font = font;
    ctx.textAlign = align;
    if (outline) {
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeText(s, 0, 0);
    }
    ctx.fillStyle = color;
    ctx.fillText(s, 0, 0);
    ctx.restore();
  }

  private star(x: number, y: number, r: number, rot: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(rot) * 0.4);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffd93b';
    ctx.strokeStyle = '#c98f00';
    ctx.lineWidth = 2.5;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSkater(x: number, y: number, slope: number, pose: Pose, ang: number, flipA: number, color: string, b: Board, alpha: number, name: string) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (name) this.text(name, 0, 104, 'bold 15px system-ui', '#fff', 'center', true);
    if (pose === 5) {
      // bailed: lying on the ground, board rolled away
      ctx.save();
      ctx.translate(46, 0);
      ctx.rotate(0.3);
      drawBoard(ctx, b, 0);
      ctx.restore();
      ctx.rotate(Math.PI / 2);
      ctx.translate(14, 4);
      drawBody(ctx, color, 0.2, false, true);
      ctx.restore();
      return;
    }
    ctx.rotate(Math.atan(slope));
    const sx = Math.cos((ang * Math.PI) / 180);
    ctx.scale(Math.abs(sx) < 0.12 ? 0.12 * Math.sign(sx || 1) : sx, 1);
    const crouch = pose === 0 ? 0.15 : pose === 2 ? 0.35 : pose === 3 ? 1 : 0.6;
    // a flip kicks the board spinning under your feet; you float a bit above it
    if (pose === 4) {
      ctx.save();
      ctx.translate(0, -6);
      drawBoard(ctx, b, flipA);
      ctx.restore();
      ctx.translate(0, 8);
      drawBody(ctx, color, 0.75, false, false);
    } else {
      drawBoard(ctx, b, 0);
      drawBody(ctx, color, crouch, pose === 3, false);
    }
    ctx.restore();
  }
}

function drawBoard(ctx: CanvasRenderingContext2D, b: Board, flipA: number) {
  ctx.save();
  ctx.translate(0, 9);
  // flipping: the board turns over along its length
  const c = Math.cos(flipA);
  ctx.scale(1, Math.max(0.15, Math.abs(c)));
  const showBottom = c < 0 || (flipA !== 0 && Math.abs(c) < 0.5);
  if (b.trail === 'glow') {
    ctx.fillStyle = 'rgba(46, 230, 197, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -8, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // deck
  ctx.beginPath();
  ctx.moveTo(-28, 5);
  ctx.quadraticCurveTo(-26, 0, -20, 0);
  ctx.lineTo(20, 0);
  ctx.quadraticCurveTo(26, 0, 28, 5);
  ctx.lineTo(27, 7);
  ctx.quadraticCurveTo(24, 3, 20, 3);
  ctx.lineTo(-20, 3);
  ctx.quadraticCurveTo(-24, 3, -27, 7);
  ctx.closePath();
  if (showBottom) {
    const g = ctx.createLinearGradient(-28, 0, 28, 0);
    b.deck.forEach((col, i) => g.addColorStop(b.deck.length === 1 ? 0 : i / (b.deck.length - 1), col));
    ctx.fillStyle = g;
  } else ctx.fillStyle = b.grip;
  ctx.fill();
  ctx.fillStyle = b.deck[0];
  ctx.fillRect(-20, 1.6, 40, 1.4);
  // wheels (a hoverboard has none)
  if (b.trail !== 'glow' && !showBottom && flipA === 0) {
    ctx.fillStyle = '#555';
    ctx.fillRect(-16, -2, 6, 2);
    ctx.fillRect(10, -2, 6, 2);
    ctx.fillStyle = b.wheels;
    for (const wx of [-13, 13]) {
      ctx.beginPath();
      ctx.arc(wx, -4, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBody(ctx: CanvasRenderingContext2D, color: string, crouch: number, grab: boolean, lying: boolean) {
  const c = crouch;
  const hipY = 44 - 14 * c,
    shY = hipY + 24 - 3 * c;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // legs
  ctx.strokeStyle = '#2f4a6b';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.lineTo(-5 + 6 * c, 28 - 6 * c);
  ctx.lineTo(-2, hipY);
  ctx.moveTo(11, 12);
  ctx.lineTo(13 + 3 * c, 28 - 6 * c);
  ctx.lineTo(3, hipY);
  ctx.stroke();
  // shoes
  ctx.fillStyle = '#222';
  ctx.fillRect(-16, 11, 10, 4);
  ctx.fillRect(7, 11, 10, 4);
  // shirt
  ctx.strokeStyle = color;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, hipY + 2);
  ctx.lineTo(3 + 4 * c, shY);
  ctx.stroke();
  // arms
  ctx.strokeStyle = '#f2c79b';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  if (grab) {
    ctx.moveTo(4 + 4 * c, shY - 2);
    ctx.lineTo(14, hipY - 6);
    ctx.lineTo(16, 12);
    ctx.moveTo(2 + 4 * c, shY - 2);
    ctx.lineTo(-18, shY + 10);
  } else if (lying) {
    ctx.moveTo(3, shY - 2);
    ctx.lineTo(-14, shY + 8);
    ctx.moveTo(3, shY - 2);
    ctx.lineTo(18, shY + 10);
  } else {
    ctx.moveTo(3 + 4 * c, shY - 2);
    ctx.lineTo(-12, shY - 10 + 8 * c);
    ctx.lineTo(-22, shY - 4 + 10 * c);
    ctx.moveTo(4 + 4 * c, shY - 2);
    ctx.lineTo(16, shY - 12 + 6 * c);
    ctx.lineTo(25, shY - 6 + 10 * c);
  }
  ctx.stroke();
  // head and helmet
  const hx = 5 + 5 * c,
    hy = shY + 11;
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(hx, hy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(hx, hy + 1, 9.5, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(hx - 2, hy + 7, 6, 2);
  // eye
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(hx + 4, hy - 1, 1.4, 0, Math.PI * 2);
  ctx.fill();
}
