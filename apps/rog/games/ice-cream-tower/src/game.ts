import { write } from '../../../shared/icons';
import { sfx } from './audio';
import { weather, type Stage } from '../../../shared/levels';
import { blend, cloud, facade, fillOf, finish, glow, mountains, outline, shadow, solid, sphere, tree, tube } from '../../../shared/real';

// One round: a scoop swings over your cone, you tap to drop it, and the tower grows (or wobbles over).
// Everyone in a round uses the same seed, so the flavors, golden scoops and swing starts match.

/** One place to build a tower. */
export interface Parlor extends Stage {
  /** Scoops high the tower has to get. */
  goal: number;
  /** How fast the server swings, and how far (1 is normal). */
  speed: number;
  reach: number;
  /** How far the whole cone slides from side to side. */
  slide: number;
  /** A side wind that pushes falling scoops, and a server that swings unevenly. */
  wind: number;
  jerky: boolean;
}

export const PARLORS: Parlor[] = [
  { name: 'Corner parlor', note: 'Build a tower 8 scoops high.', goal: 8, speed: 1, reach: 1, slide: 0, wind: 0, jerky: false },
  { name: 'Beach stand', note: '12 scoops, before they melt.', mood: 'dawn', goal: 12, speed: 1, reach: 1, slide: 0, wind: 0, jerky: false },
  { name: 'Windy pier', note: 'The wind pushes your scoops to the right.', goal: 12, speed: 0.95, reach: 0.95, slide: 0, wind: 420, jerky: false },
  { name: 'Ferris wheel', note: 'The server speeds up and slows down.', mood: 'dusk', goal: 14, speed: 0.9, reach: 1, slide: 0, wind: 0, jerky: true },
  { name: 'Ice cream truck', note: 'The cone rolls from side to side.', goal: 14, speed: 0.85, reach: 0.9, slide: 26, wind: 0, jerky: false },
  { name: 'Snowy market', note: 'A long swing in the snow.', mood: 'snow', goal: 16, speed: 1.05, reach: 1.15, slide: 0, wind: -300, jerky: false },
  { name: 'Night fair', note: 'Uneven swings and a rolling cone.', mood: 'night', goal: 16, speed: 0.85, reach: 0.95, slide: 20, wind: 0, jerky: true },
  { name: 'Storm on the pier', note: 'Strong wind. Drop early!', mood: 'storm', goal: 18, speed: 0.95, reach: 1, slide: 0, wind: 720, jerky: false },
  { name: 'Roller coaster', note: 'Everything moves at once.', mood: 'dusk', goal: 20, speed: 0.95, reach: 1, slide: 34, wind: 200, jerky: true },
  { name: 'To the moon', note: '25 scoops, all the way to the stars.', mood: 'night', goal: 25, speed: 1, reach: 1, slide: 14, wind: 0, jerky: false },
];

/** The place being played. */
export let PARLOR = PARLORS[0];
/** Switches to a place (a number from another device is made safe first) and says which one it is. */
export function setParlor(i: number): number {
  const n = Math.max(0, Math.min(PARLORS.length - 1, Math.floor(Number(i) || 0)));
  PARLOR = PARLORS[n];
  return n;
}

/** The world is 360 units wide on every device, so the swing is the same everywhere. */
export const WW = 360;
const CX = WW / 2;
const R = 34; // scoop radius
const STEP = R * 1.32; // height each scoop adds
const CONE_TOP = 118;
const CONE_W = 40; // half width of the cone's rim
const BASE_Y = CONE_TOP + R * 0.5; // center of the first scoop
const DROP_H = 175; // how far above the top the swinging scoop hangs
const AMP = 128; // how far it swings either side
const G = 2600;
const PERFECT = R * 0.14;
const STICK = R * 1.05;
const LEAN_MAX = 40;
const COUNTDOWN = 3;
export const LIVES = 3;
/** Rounds with friends end after this many seconds, so nobody waits forever. */
export const TIME_LIMIT = 120;

export interface Player {
  id: number;
  name: string;
  color: string;
}

/** 0 stacking, 1 done, 3 left the round. */
export type Status = 0 | 1 | 3;

export interface Outcome {
  /** Points: 1 a scoop, +1 for a perfect drop, +2 for a golden scoop, counting only scoops still on the tower. */
  score: number;
  scoops: number;
  /** Most scoops the tower ever had. */
  best: number;
}

/** [score, scoops, lives, status] sent about 15 times a second. */
export type Snap = [number, number, number, Status];

interface Scoop {
  x: number;
  flavor: number;
  gold: boolean;
  value: number;
}

interface Loose {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  a: number;
  flavor: number;
  gold: boolean;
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
}

interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

interface Other extends Player {
  score: number;
  scoops: number;
  lives: number;
  status: Status;
}

const FLAVORS = [
  { name: 'strawberry', c: '#ff8fb1', d: '#e0607f' },
  { name: 'vanilla', c: '#fff1cf', d: '#e8cf9a' },
  { name: 'chocolate', c: '#8a5634', d: '#5e3520' },
  { name: 'mint', c: '#9ff0c8', d: '#5cc79a' },
  { name: 'blueberry', c: '#9fb0ff', d: '#6a7ee0' },
  { name: 'mango', c: '#ffc24d', d: '#e0951f' },
  { name: 'bubblegum', c: '#ff9cf0', d: '#d466c4' },
  { name: 'lemon', c: '#fff27a', d: '#d9c63c' },
];
const GOLD = { c: '#ffd84a', d: '#d9a514' };
const SPRINKLES = ['#ff4d6d', '#3ec1ff', '#7ae15a', '#ffd23f', '#c77dff', '#ffffff'];

/** A number in [0, 1) from the seed and an index, the same on every device. */
function hash(seed: number, i: number, salt = 0) {
  let h = (seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export interface RoundOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Player;
  others: Player[];
  /** A time limit in seconds, or 0 for none (solo). */
  limit: number;
  /** When you run out of drops or the time runs out. */
  onOutcome: (o: Outcome) => void;
}

export class Round {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private last = 0;
  private readonly seed: number;
  private readonly limit: number;
  private readonly onOutcome: (o: Outcome) => void;
  /** Seconds since GO (negative during the countdown). */
  t = -COUNTDOWN;
  stack: Scoop[] = [];
  lives = LIVES;
  status: Status = 0;
  best = 0;
  /** How many scoops have been handed out (the next one's index). */
  private dealt = 0;
  private phase = 0;
  /** aim: swinging; fall: dropped; wait: a moment after a miss. */
  private mode: 'aim' | 'fall' | 'wait' = 'aim';
  private cur = { x: CX, y: 0, vy: 0, flavor: 0, gold: false };
  private waitT = 0;
  private loose: Loose[] = [];
  private parts: Particle[] = [];
  private pops: Popup[] = [];
  private camB = -30;
  private shake = 0;
  private streak = 0;
  private others = new Map<number, Other>();
  private lastBeep = 4;
  private onKey = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (['Space', 'Enter', 'ArrowDown', 'KeyS'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) this.drop();
    }
  };
  private onTap = (e: PointerEvent) => {
    e.preventDefault();
    this.drop();
  };

  constructor(private o: RoundOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.seed = o.seed;
    this.limit = o.limit;
    this.onOutcome = o.onOutcome;
    for (const p of o.others) this.others.set(p.id, { ...p, score: 0, scoops: 0, lives: LIVES, status: 0 });
    this.deal();
  }

  start() {
    addEventListener('keydown', this.onKey);
    this.o.canvas.addEventListener('pointerdown', this.onTap);
    this.last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    removeEventListener('keydown', this.onKey);
    this.o.canvas.removeEventListener('pointerdown', this.onTap);
  }

  get score() {
    return this.stack.reduce((s, c) => s + c.value, 0);
  }

  get topY() {
    return BASE_Y + (this.stack.length - 1) * STEP;
  }

  private get topX() {
    return this.stack.length ? this.stack[this.stack.length - 1].x : CX;
  }

  /** Where the rolling cone has slid to. */
  private get slide() {
    return PARLOR.slide ? Math.sin(Math.max(0, this.t) * 1.1) * PARLOR.slide : 0;
  }

  /** Mean sideways offset of the tower from the cone; past LEAN_MAX the top tips off. */
  get lean() {
    if (!this.stack.length) return 0;
    return this.stack.reduce((s, c) => s + (c.x - CX), 0) / this.stack.length;
  }

  /** Seconds left with a time limit, else -1. */
  get timeLeft() {
    return this.limit ? Math.max(0, this.limit - Math.max(0, this.t)) : -1;
  }

  /** How fast the scoop swings: faster as the tower grows. */
  private speed() {
    const beat = PARLOR.jerky ? 1 + 0.55 * Math.sin(this.t * 2.3) : 1;
    return Math.min(4.4, 1.55 + this.stack.length * 0.075) * PARLOR.speed * beat;
  }

  private deal() {
    const i = this.dealt++;
    this.cur.flavor = Math.floor(hash(this.seed, i, 1) * FLAVORS.length);
    this.cur.gold = i > 3 && hash(this.seed, i, 2) < 0.12;
    this.phase = hash(this.seed, i, 3) * Math.PI * 2;
    this.cur.vy = 0;
    this.mode = 'aim';
  }

  drop() {
    if (this.status !== 0 || this.t < 0 || this.mode !== 'aim') return;
    this.mode = 'fall';
    this.cur.vy = 0;
    sfx.drop();
  }

  snapshot(): Snap {
    return [this.score, this.stack.length, this.lives, this.status];
  }

  setOther(id: number, score: number, scoops: number, lives: number, status: Status) {
    const p = this.others.get(id);
    if (!p) return;
    Object.assign(p, { score, scoops, lives, status });
  }

  dropOther(id: number) {
    this.others.delete(id);
  }

  /** Your place among everyone by score (1 = first). */
  place() {
    const me = this.score;
    let n = 1;
    for (const p of this.others.values()) if (p.score > me) n++;
    return n;
  }

  private finish() {
    if (this.status !== 0) return;
    this.status = 1;
    this.mode = 'wait';
    this.onOutcome({ score: this.score, scoops: this.stack.length, best: this.best });
  }

  // ---- update ----

  private update(dt: number) {
    const before = this.t;
    this.t += dt;
    if (this.t < 0) {
      const n = Math.ceil(-this.t);
      if (n < this.lastBeep) {
        this.lastBeep = n;
        sfx.beep();
      }
    } else if (before < 0) sfx.beep(true);

    if (this.status === 0 && this.limit && this.t >= this.limit) {
      sfx.win();
      this.finish();
    }

    const c = this.cur;
    if (this.status === 0) {
      if (this.mode === 'aim') {
        if (this.t >= 0) this.phase += this.speed() * dt;
        c.x = CX + AMP * PARLOR.reach * Math.sin(this.phase);
        c.y = this.topY + DROP_H;
      } else if (this.mode === 'fall') {
        c.vy -= G * dt;
        c.y += c.vy * dt;
        // the wind takes hold the longer it falls
        c.x += (PARLOR.wind * -c.vy * dt) / 2600;
        const land = this.topY + STEP;
        if (c.y <= land) this.land(land);
      } else if (this.mode === 'wait') {
        this.waitT -= dt;
        if (this.waitT <= 0) {
          if (this.lives <= 0) this.finish();
          else this.deal();
        }
      }
    }

    for (const l of this.loose) {
      l.vy -= G * 0.7 * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.a += l.spin * dt;
    }
    this.loose = this.loose.filter(l => l.y > this.camB - 400);
    for (const p of this.parts) {
      p.vy -= 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    for (const p of this.pops) {
      p.y += 50 * dt;
      p.life -= dt;
    }
    this.pops = this.pops.filter(p => p.life > 0);
    this.shake = Math.max(0, this.shake - dt * 30);
  }

  private land(y: number) {
    const c = this.cur;
    // from here on, measure from the cone, wherever it has rolled to
    c.x -= this.slide;
    const dx = c.x - this.topX;
    const adx = Math.abs(dx);
    if (adx > (this.stack.length ? STICK : CONE_W * 1.15)) {
      // it slides off the side
      this.loose.push({ x: c.x, y, vx: Math.sign(dx || 1) * 160, vy: 150, spin: Math.sign(dx || 1) * 6, a: 0, flavor: c.flavor, gold: c.gold });
      this.miss('Oops!');
      return;
    }
    const perfect = adx <= PERFECT;
    const x = perfect ? this.topX : c.x;
    const value = 1 + (perfect ? 1 : 0) + (c.gold ? 2 : 0);
    this.stack.push({ x, flavor: c.flavor, gold: c.gold, value });
    if (this.best < PARLOR.goal && this.stack.length >= PARLOR.goal) {
      sfx.win();
      this.pop(CX, y + R * 3, 'You did it! Keep going!', '#7ae15a');
    }
    this.best = Math.max(this.best, this.stack.length);
    this.shake = perfect ? 3 : 6;
    if (perfect) {
      this.streak++;
      sfx.perfect(this.streak);
      this.burst(x, y + R * 0.6, 18, SPRINKLES);
      this.pop(x, y + R * 1.4, this.streak > 1 ? `Perfect ×${this.streak}!` : 'Perfect!', '#fff27a');
    } else {
      this.streak = 0;
      sfx.plop();
      this.burst(x, y - R * 0.6, 6, [FLAVORS[c.flavor].c]);
    }
    if (c.gold) {
      sfx.gold();
      this.burst(x, y, 16, ['#ffd84a', '#fff7c2']);
      this.pop(x, y + R * 2, '+2 golden!', '#ffd84a');
    }
    if (Math.abs(this.lean) > LEAN_MAX) {
      // the tower tips: the top scoops tumble off
      const n = Math.min(3, this.stack.length);
      const dir = Math.sign(this.lean);
      const off = this.stack.splice(this.stack.length - n, n);
      off.forEach((s, i) => {
        const sy = BASE_Y + (this.stack.length + i) * STEP;
        this.loose.push({ x: s.x, y: sy, vx: dir * (140 + i * 60), vy: 220 + i * 80, spin: dir * (4 + i), a: 0, flavor: s.flavor, gold: s.gold });
      });
      this.miss('Too wobbly!');
      return;
    }
    this.deal();
  }

  private miss(text: string) {
    this.lives--;
    this.streak = 0;
    this.shake = 10;
    sfx.splat();
    this.pop(this.cur.x, this.topY + STEP * 2, text, '#ff8fb1');
    this.mode = 'wait';
    this.waitT = this.lives <= 0 ? 1.1 : 0.7;
  }

  private burst(x: number, y: number, n: number, colors: string[]) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 120 + Math.random() * 260;
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s + 160,
        life: 0.6 + Math.random() * 0.5,
        max: 1.1,
        color: colors[i % colors.length],
        size: 3 + Math.random() * 3,
      });
    }
  }

  private pop(x: number, y: number, text: string, color: string) {
    this.pops.push({ x, y, text, life: 1.1, color });
  }

  // ---- draw ----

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
    const scale = Math.min(cw / WW, ch / 600);
    const viewH = ch / scale;
    const ox = (cw - WW * scale) / 2;

    // camera: keep the swinging scoop about a quarter of the way down the screen
    const want = Math.max(-30, this.topY + DROP_H + R + 70 - viewH * 0.86);
    this.camB += (want - this.camB) * 0.08;
    const camB = this.camB;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawSky(ctx, cw, ch, camB, viewH);

    const sh = this.shake ? (Math.random() - 0.5) * this.shake : 0;
    ctx.setTransform(dpr * scale, 0, 0, -dpr * scale, dpr * (ox + sh * scale), dpr * ch);
    ctx.translate(0, -camB);
    const slide = this.slide;

    // the counter
    const floorL = -ox / scale - 10,
      floorR = WW + ox / scale + 10;
    // a marble counter with a tiled front, and the parlor's shadow under the stand
    ctx.fillStyle = fillOf(ctx, 'brick', 0, 0, 120, '#d9c9c4');
    ctx.fillRect(floorL, -400, floorR - floorL, 400);
    const deep = ctx.createLinearGradient(0, 0, 0, -160);
    deep.addColorStop(0, 'rgba(40,20,24,0.55)');
    deep.addColorStop(0.25, 'rgba(40,20,24,0.1)');
    deep.addColorStop(1, 'rgba(40,20,24,0.6)');
    ctx.fillStyle = deep;
    ctx.fillRect(floorL, -400, floorR - floorL, 400);
    ctx.fillStyle = fillOf(ctx, 'ice', 0, 0, 260, '#f3eee9');
    ctx.fillRect(floorL, -16, floorR - floorL, 20);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(floorL, 2, floorR - floorL, 2);
    ctx.fillStyle = 'rgba(60,40,40,0.35)';
    ctx.fillRect(floorL, -16, floorR - floorL, 2.5);
    shadow(ctx, CX + 24 + slide, 1, 90, 8, 0.7);
    // jars of toppings along the back
    for (let i = 0; i < 9; i++) {
      const jx = Math.floor(floorL / 90) * 90 + i * 90 + 20;
      if (jx > floorR || Math.abs(jx - CX) < 95) continue;
      const h = 44 + ((i * 13) % 20);
      const jar = new Path2D();
      jar.roundRect(jx - 17, 2, 34, h, 7);
      ctx.save();
      ctx.clip(jar);
      for (let k = 0; k < 60; k++) {
        ctx.fillStyle = [['#b03a48', '#d8903a', '#4f86a8', '#e2c25a'], ['#4a2816', '#5e351f'], ['#c9a063', '#b88a4c', '#dbb67c']][i % 3][k % (i % 3 === 1 ? 2 : 3)];
        ctx.beginPath();
        ctx.arc(jx - 15 + ((k * 37) % 31), 4 + (k / 60) * h * 0.72, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const gl = ctx.createLinearGradient(jx - 17, 0, jx + 17, 0);
      gl.addColorStop(0, 'rgba(255,255,255,0.55)');
      gl.addColorStop(0.2, 'rgba(255,255,255,0.08)');
      gl.addColorStop(0.75, 'rgba(255,255,255,0.12)');
      gl.addColorStop(1, 'rgba(40,40,60,0.35)');
      ctx.fillStyle = gl;
      ctx.fillRect(jx - 17, 2, 34, h);
      ctx.restore();
      ctx.fillStyle = fillOf(ctx, 'metal', jx, 0, 50);
      ctx.fillRect(jx - 16, h, 32, 8);
    }

    ctx.save();
    ctx.translate(slide, 0);
    this.drawCone(ctx);

    // the tower, wobbling more the further it leans
    const wob = Math.min(1, Math.abs(this.lean) / LEAN_MAX);
    const sway = Math.sin(performance.now() / 260) * (0.4 + wob * 2.2);
    this.stack.forEach((s, i) => {
      const k = (i + 1) / Math.max(1, this.stack.length);
      this.drawScoop(ctx, s.x + sway * k * Math.min(this.stack.length, 12) * 0.5, BASE_Y + i * STEP, s.flavor, s.gold, i);
    });

    ctx.restore();

    // the next scoop and where it will land
    if (this.status === 0 && this.mode !== 'wait') {
      const cu = this.cur;
      if (this.mode === 'aim') {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(cu.x, cu.y - R);
        ctx.lineTo(cu.x, this.topY + R);
        ctx.stroke();
        ctx.setLineDash([]);
        // the scoop hangs from a steel server
        solid(ctx, tube([[cu.x, cu.y + R * 0.7], [cu.x, cu.y + R + 46]], [9, 7]), fillOf(ctx, 'metal', cu.x, cu.y, 60), 3, 0.4);
        solid(ctx, tube([[cu.x, cu.y + R + 40], [cu.x, cu.y + R + 120]], [16, 14]), fillOf(ctx, 'leather', cu.x, cu.y, 40, '#7a2f3c'), 5, 0.25);
        const bowl = new Path2D();
        bowl.ellipse(cu.x, cu.y + R * 0.42, R * 1.02, R * 0.66, 0, 0, Math.PI);
        solid(ctx, bowl, fillOf(ctx, 'metal', cu.x, cu.y, 90), 6, 0.45);
      }
      this.drawScoop(ctx, cu.x, cu.y, cu.flavor, cu.gold, this.dealt);
    }

    for (const l of this.loose) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.a);
      this.drawScoop(ctx, 0, 0, l.flavor, l.gold, 3);
      ctx.restore();
    }
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.4));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.55, p.size, p.x, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, p.x, p.y, p.size * 0.6, 0.5);
    }
    ctx.globalAlpha = 1;

    // words (drawn the right way up)
    ctx.save();
    ctx.scale(1, -1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const p of this.pops) {
      ctx.globalAlpha = Math.min(1, p.life / 0.4);
      ctx.font = '900 28px system-ui, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(60,20,50,0.8)';
      write(ctx, p.text, Math.max(70, Math.min(WW - 70, p.x)), -p.y, undefined, 'stroke');
      ctx.fillStyle = p.color;
      write(ctx, p.text, Math.max(70, Math.min(WW - 70, p.x)), -p.y);
    }
    ctx.globalAlpha = 1;
    // height marker beside the tower
    if (this.stack.length >= 5) {
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      write(ctx, `${this.stack.length}/${PARLOR.goal} 🍨`, WW - 30, -this.topY);
    }
    ctx.restore();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    finish(ctx, cw, ch, 'rgba(255,240,214,0.2)', 0.36);
    weather(ctx, cw, ch, performance.now() / 1000, PARLOR.mood, 0, 0.8);
    this.drawOverlay(ctx, cw, ch);
  }

  private drawSky(ctx: CanvasRenderingContext2D, cw: number, ch: number, camB: number, viewH: number) {
    // the higher you go, the darker the sky: parlor pink, sky blue, sunset, then space
    const stops: [number, [number, number, number]][] = [
      [0, [214, 226, 236]],
      [900, [92, 146, 196]],
      [2200, [214, 142, 112]],
      [3600, [60, 40, 120]],
      [5200, [12, 10, 40]],
    ];
    const at = (h: number) => {
      for (let i = 1; i < stops.length; i++) {
        if (h <= stops[i][0]) {
          const [h0, a] = stops[i - 1],
            [h1, b] = stops[i];
          const k = Math.max(0, (h - h0) / (h1 - h0));
          return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * k)).join(',')})`;
        }
      }
      return `rgb(${stops[stops.length - 1][1].join(',')})`;
    };
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, at(camB + viewH));
    g.addColorStop(1, at(camB));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    // the street outside the parlor, dropping away as you climb
    const drop = camB * 0.55;
    if (drop < ch * 1.2) {
      const base = ch * 0.86 + drop;
      mountains(ctx, cw, base, ch * 0.3, 0, 4, 0.2, 0.6, '#c4d6e4');
      for (let i = -1; i < cw / 120 + 1; i++) facade(ctx, i * 124 + 20, base - (120 + ((i * 53 + 200) % 90)), 112, 260 + ((i * 53 + 200) % 90), i + 3, false, 22);
      for (let i = 0; i < cw / 150 + 1; i++) tree(ctx, i * 156 + 60, base + 30, 120 + ((i * 31) % 40), i, 'broad', 0.15, '#c4d6e4');
      ctx.fillStyle = 'rgba(226,234,240,0.35)';
      ctx.fillRect(0, 0, cw, ch);
    }
    // stars once you're high up
    const night = Math.max(0, Math.min(1, (camB - 2800) / 1500));
    if (night > 0) {
      ctx.fillStyle = `rgba(255,255,255,${night})`;
      for (let i = 0; i < 60; i++) {
        const x = hash(7, i, 9) * cw;
        const y = (((hash(7, i, 10) * ch * 2 + camB * 0.15) % (ch * 1.2)) + ch * 1.2) % (ch * 1.2) - ch * 0.1;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // clouds drift past in the middle heights
    const cloudy = Math.max(0, 1 - Math.abs(camB - 1600) / 1400);
    if (cloudy > 0) {
      for (let i = 0; i < 7; i++) {
        const x = ((hash(3, i, 4) * cw * 1.4 + performance.now() / (60 + i * 15)) % (cw * 1.4)) - cw * 0.2;
        const y = (((hash(3, i, 5) * ch * 3 + camB * 0.35) % (ch * 1.5)) + ch * 1.5) % (ch * 1.5) - ch * 0.25;
        cloud(ctx, x, y, 150 + i * 26, '#ffffff', '#93a4bb', i, 0.9 * cloudy);
      }
    }
  }

  private drawCone(ctx: CanvasRenderingContext2D) {
    const cone = new Path2D();
    cone.moveTo(CX - 4, 1);
    cone.lineTo(CX - CONE_W, CONE_TOP);
    cone.lineTo(CX + CONE_W, CONE_TOP);
    cone.lineTo(CX + 4, 1);
    cone.closePath();
    ctx.save();
    ctx.fillStyle = fillOf(ctx, 'sand', 0, 0, 70, '#d99a4e');
    ctx.fill(cone);
    ctx.clip(cone);
    // baked waffle squares: a dark groove with a lit edge
    for (const [o, col, w] of [[1.2, 'rgba(255,226,170,0.55)', 1.6], [0, 'rgba(98,50,14,0.75)', 3]] as const) {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      for (let i = -8; i < 14; i++) {
        ctx.beginPath();
        ctx.moveTo(CX - CONE_W + i * 13 + o, 0);
        ctx.lineTo(CX - CONE_W + i * 13 + 60 + o, CONE_TOP + 10);
        ctx.moveTo(CX + CONE_W - i * 13 + o, 0);
        ctx.lineTo(CX + CONE_W - i * 13 - 60 + o, CONE_TOP + 10);
        ctx.stroke();
      }
    }
    const round = ctx.createLinearGradient(CX - CONE_W, 0, CX + CONE_W, 0);
    round.addColorStop(0, 'rgba(70,30,6,0.5)');
    round.addColorStop(0.3, 'rgba(255,232,190,0.28)');
    round.addColorStop(0.55, 'rgba(0,0,0,0)');
    round.addColorStop(1, 'rgba(60,24,4,0.75)');
    ctx.fillStyle = round;
    ctx.fillRect(CX - CONE_W, 0, CONE_W * 2, CONE_TOP);
    ctx.restore();
    solid(ctx, tube([[CX - CONE_W, CONE_TOP - 4], [CX + CONE_W, CONE_TOP - 4]], [13, 13]), fillOf(ctx, 'sand', 0, 0, 50, '#c98a3e'), 5, 0.2);
  }

  private drawScoop(ctx: CanvasRenderingContext2D, x: number, y: number, flavor: number, gold: boolean, n: number) {
    const f = gold ? GOLD : FLAVORS[flavor];
    // a rolled ball of ice cream with a ragged skirt where it was pressed down
    const pts: [number, number][] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const low = Math.max(0, -Math.sin(a) - 0.25);
      const rough = (hash(n, i, 21) - 0.5) * (low > 0 ? 0.2 : 0.035);
      pts.push([x + Math.cos(a) * R * (1 + rough + low * 0.16), y + Math.sin(a) * R * (0.97 + rough - low * 0.1)]);
    }
    const ball = outline(pts);
    const color = blend(f.c, f.d, 0.25);
    solid(ctx, ball, fillOf(ctx, 'snow', x + n * 31, y, R * 2.6, color), R * 0.5, 0.2);
    ctx.save();
    ctx.clip(ball);
    // streaks and air pockets left by the scoop
    for (let i = 0; i < 9; i++) {
      const yy = y + R * (0.75 - i * 0.2);
      ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(40,14,10,0.16)';
      ctx.lineWidth = 1 + hash(n, i, 23) * 2.4;
      ctx.beginPath();
      ctx.moveTo(x - R, yy - 6);
      ctx.bezierCurveTo(x - R * 0.4, yy + 9 * hash(n, i, 24), x + R * 0.4, yy + 9 * hash(n, i, 25), x + R, yy - 7);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(30,8,8,0.25)';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(x + (hash(n, i, 26) - 0.5) * R * 1.7, y + (hash(n, i, 27) - 0.5) * R * 1.6, 1 + hash(n, i, 28) * 2, 1, hash(n, i, 29) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // wet highlight
    glow(ctx, x - R * 0.36, y + R * 0.46, R * 0.34, '#ffffff', 0.7);
    // sprinkles on some scoops, chips on chocolate
    if (gold) {
      ctx.fillStyle = '#fff';
      const tw = (performance.now() / 300 + n) % 1;
      ctx.globalAlpha = 1 - tw;
      ctx.fillRect(x + R * 0.3 - 2, y + R * 0.1 - 7, 4, 14);
      ctx.fillRect(x + R * 0.3 - 7, y + R * 0.1 - 2, 14, 4);
      ctx.globalAlpha = 1;
    } else if (n % 3 === 0 || flavor === 2) {
      for (let i = 0; i < 7; i++) {
        const a = hash(n, i, 11) * Math.PI * 2,
          d = hash(n, i, 12) * R * 0.7;
        ctx.save();
        ctx.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
        ctx.rotate(a * 2);
        const bit = new Path2D();
        bit.roundRect(-4.4, -1.6, 8.8, 3.2, flavor === 2 ? 0.6 : 1.6);
        solid(ctx, bit, flavor === 2 ? '#2c160b' : SPRINKLES[i % SPRINKLES.length], 1.2, 0.35);
        ctx.restore();
      }
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, cw: number, ch: number) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (this.t < 0.6) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'STACK!';
      ctx.font = `900 ${this.t < 0 ? 96 : 64}px system-ui, sans-serif`;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(90,30,70,0.8)';
      write(ctx, text, cw / 2, ch * 0.42, undefined, 'stroke');
      ctx.fillStyle = '#fff';
      write(ctx, text, cw / 2, ch * 0.42);
      if (this.t < 0) {
        ctx.font = '700 18px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(70,20,60,0.9)';
        ctx.fillText('Tap anywhere to drop the scoop', cw / 2, ch * 0.42 + 70);
      }
    }
    // everyone else, under the top bar
    if (this.others.size) {
      const rows = [...this.others.values(), { ...this.o.me, score: this.score, scoops: this.stack.length, lives: this.lives, status: this.status }].sort(
        (a, b) => b.score - a.score,
      );
      ctx.textAlign = 'left';
      ctx.font = '700 13px system-ui, sans-serif';
      let y = 74;
      for (const p of rows) {
        const me = p.id === this.o.me.id;
        ctx.fillStyle = 'rgba(40,10,40,0.45)';
        ctx.beginPath();
        ctx.roundRect(8, y - 10, 150, 20, 10);
        ctx.fill();
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(19, y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = me ? '#fff27a' : '#fff';
        const name = p.name.length > 9 ? p.name.slice(0, 9) + '…' : p.name;
        write(ctx, `${name}${p.status !== 0 ? ' ✓' : ''}`, 30, y + 1);
        ctx.textAlign = 'right';
        write(ctx, `${p.score}⭐`, 152, y + 1);
        ctx.textAlign = 'left';
        y += 23;
      }
    }
  }
}
