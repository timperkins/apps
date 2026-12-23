import { write } from '../../../shared/icons';
import { weather } from '../../../shared/levels';
import { bevel, fillOf, finish, glow, puff, shadow, sphere } from '../../../shared/real';
import {
  BALL_R,
  BLADE_W,
  Ball,
  COURSE,
  CUP_R,
  H,
  HOLES,
  MAX_STROKES,
  W,
  bladeAngle,
  loopPos,
  moverAt,
  type BallEvent,
  type Circle,
  type Hole,
  type Rect,
} from './course';
import { sfx } from './audio';

// One round of 9 holes on your device: your ball, your strokes, and the balls of friends who are on
// the same hole (as their devices report them).

export interface Player {
  id: number;
  name: string;
  color: string;
}

export interface Outcome {
  /** Strokes on each hole. */
  cards: number[];
}

/** hole index, x, y, strokes on this hole, total so far, finished (0/1). */
export type Snap = [number, number, number, number, number, number];

interface Other extends Player {
  hole: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  strokes: number;
  total: number;
  done: boolean;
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
}

const HUD_TOP = 66;
const PAD = 10;
const MAX_PULL = 150;

export function scoreName(strokes: number, par: number) {
  if (strokes === 1) return 'HOLE IN ONE!';
  const d = strokes - par;
  if (d <= -3) return 'ALBATROSS!';
  if (d === -2) return 'EAGLE!';
  if (d === -1) return 'Birdie!';
  if (d === 0) return 'Par';
  if (d === 1) return 'Bogey';
  if (d === 2) return 'Double bogey';
  return `${strokes} strokes`;
}

export class Round {
  holeIdx = 0;
  strokes = 0;
  cards: number[] = [];
  ball: Ball;
  /** Seconds since this hole started: moving walls and windmills go by it. */
  holeT = 0;
  phase: 'play' | 'sunk' | 'done' = 'play';
  private phaseT = 0;
  private shotT = 0;
  private wasMoving = false;
  private banner = { text: '', sub: '', t: 0, color: '#fff' };
  private particles: Particle[] = [];
  private others = new Map<number, Other>();
  private raf = 0;
  private last = 0;
  private ctx: CanvasRenderingContext2D;
  private aim: { sx: number; sy: number; cx: number; cy: number; id: number } | null = null;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  private bumpT = new Map<Circle, number>();
  private me: Player;
  private onOutcome: (o: Outcome) => void;
  private canvas: HTMLCanvasElement;
  private offs: (() => void)[] = [];

  constructor(opts: { canvas: HTMLCanvasElement; me: Player; others: Player[]; onOutcome: (o: Outcome) => void }) {
    this.canvas = opts.canvas;
    this.ctx = opts.canvas.getContext('2d')!;
    this.me = opts.me;
    this.onOutcome = opts.onOutcome;
    for (const p of opts.others)
      this.others.set(p.id, { ...p, hole: 0, x: 0, y: 0, tx: 0, ty: 0, strokes: 0, total: 0, done: false, seen: false });
    this.ball = this.newBall();
    this.intro();
  }

  get hole(): Hole {
    return HOLES[Math.min(this.holeIdx, HOLES.length - 1)];
  }
  get total() {
    return this.cards.reduce((a, b) => a + b, 0) + (this.phase === 'play' ? this.strokes : 0);
  }
  /** Strokes compared with par, for the holes you've finished. */
  get toPar() {
    let d = 0;
    this.cards.forEach((c, i) => (d += c - HOLES[i].par));
    return d;
  }

  start() {
    const c = this.canvas;
    const down = (e: PointerEvent) => this.down(e);
    const move = (e: PointerEvent) => this.move(e);
    const up = (e: PointerEvent) => this.up(e, false);
    const cancel = (e: PointerEvent) => this.up(e, true);
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', cancel);
    this.offs.push(() => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', cancel);
    });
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
    for (const off of this.offs.splice(0)) off();
  }

  snapshot(): Snap {
    return [
      this.holeIdx,
      Math.round(this.ball.x * 10) / 10,
      Math.round(this.ball.y * 10) / 10,
      this.strokes,
      this.total,
      this.phase === 'done' ? 1 : 0,
    ];
  }

  setOther(id: number, ...[hole, x, y, strokes, total, done]: Snap) {
    const o = this.others.get(id);
    if (!o) return;
    if (!o.seen || o.hole !== hole) {
      o.x = x;
      o.y = y;
    }
    o.seen = true;
    o.hole = hole;
    o.tx = x;
    o.ty = y;
    o.strokes = strokes;
    o.total = total;
    o.done = !!done;
  }

  dropOther(id: number) {
    this.others.delete(id);
  }

  /** Everyone's progress, for the scoreboard. */
  board() {
    const rows = [
      { id: this.me.id, name: this.me.name, color: this.me.color, hole: this.holeIdx, total: this.total, done: this.phase === 'done' },
    ];
    for (const o of this.others.values()) rows.push({ id: o.id, name: o.name, color: o.color, hole: o.hole, total: o.total, done: o.done });
    return rows;
  }

  // ---- holes ----

  private newBall() {
    return new Ball(this.hole, (e, p) => this.onBall(e, p));
  }

  private intro() {
    const h = this.hole;
    this.say(`Hole ${this.holeIdx + 1}: ${h.name}`, `Par ${h.par}`, '#fff', 2);
  }

  private say(text: string, sub = '', color = '#fff', secs = 1.6) {
    this.banner = { text, sub, color, t: secs };
  }

  private nextHole() {
    this.cards.push(Math.min(this.strokes, MAX_STROKES));
    this.strokes = 0;
    this.holeIdx++;
    if (this.holeIdx >= HOLES.length) {
      this.phase = 'done';
      this.holeIdx = HOLES.length - 1;
      sfx.win();
      this.onOutcome({ cards: this.cards.slice() });
      return;
    }
    this.phase = 'play';
    this.holeT = 0;
    this.ball = this.newBall();
    this.wasMoving = false;
    this.intro();
  }

  private onBall(e: BallEvent, p: number) {
    const b = this.ball;
    switch (e) {
      case 'wall':
        sfx.wall(p);
        break;
      case 'bumper': {
        sfx.bumper();
        for (const c of this.hole.bumpers ?? []) if (Math.hypot(c.x - b.x, c.y - b.y) < c.r + BALL_R + 3) this.bumpT.set(c, 0.25);
        this.burst(b.x, b.y, '#ff7ad9', 8);
        break;
      }
      case 'cup': {
        sfx.cup();
        this.phase = 'sunk';
        this.phaseT = 0;
        const name = scoreName(this.strokes, this.hole.par);
        const good = this.strokes <= this.hole.par;
        this.say(name, this.strokes === 1 ? '' : `${this.strokes} strokes`, good ? '#ffe14d' : '#fff', 2);
        this.burst(b.x, b.y, good ? '#ffe14d' : '#fff', good ? 40 : 14);
        if (good) setTimeout(() => sfx.win(), 250);
        break;
      }
      case 'lava':
        sfx.sizzle();
        this.strokes++;
        this.burst(b.x, b.y, '#ff6a1a', 16);
        this.say('Lava! 🔥', '+1 stroke', '#ff8a3a', 1.3);
        break;
      case 'water':
        sfx.splash();
        this.strokes++;
        this.burst(b.x, b.y, '#7cc8ff', 16);
        this.say('Splash! 💦', '+1 stroke', '#9fd8ff', 1.3);
        break;
      case 'boost':
        sfx.boost();
        break;
      case 'loop':
        sfx.loop();
        this.say('LOOP!', '', '#7affc8', 1);
        break;
      case 'loopFail':
        this.say('Too slow!', 'Hit it harder', '#fff', 1.1);
        break;
      case 'warp':
        sfx.warp();
        this.burst(b.x, b.y, '#c77dff', 14);
        break;
    }
  }

  private update(dt: number) {
    this.holeT += dt;
    this.banner.t -= dt;
    for (const [c, t] of this.bumpT) t - dt <= 0 ? this.bumpT.delete(c) : this.bumpT.set(c, t - dt);
    if (this.phase === 'play') {
      this.ball.update(dt, this.holeT);
      if (this.ball.moving) {
        this.shotT += dt;
        // a ball that never settles (pinned by a windmill, say) stops after a while
        if (this.shotT > 25) this.ball.vx = this.ball.vy = 0;
      }
      const moving = this.ball.moving;
      if (this.wasMoving && !moving && !this.ball.sunk && this.strokes >= MAX_STROKES) {
        this.phase = 'sunk';
        this.phaseT = 0;
        this.say('Max strokes', `You score ${MAX_STROKES}`, '#fff', 1.8);
      }
      this.wasMoving = moving;
    } else if (this.phase === 'sunk') {
      this.phaseT += dt;
      if (this.phaseT > 2.2) this.nextHole();
    }
    for (const o of this.others.values()) {
      const k = Math.min(1, dt * 12);
      o.x += (o.tx - o.x) * k;
      o.y += (o.ty - o.y) * k;
    }
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 60 + Math.random() * 220;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.5, max: 1.1, color, size: 2 + Math.random() * 3 });
    }
  }

  // ---- aiming ----

  private canAim() {
    return this.phase === 'play' && !this.ball.moving && this.strokes < MAX_STROKES;
  }

  private down(e: PointerEvent) {
    if (!this.canAim() || this.aim) return;
    e.preventDefault();
    this.canvas.setPointerCapture?.(e.pointerId);
    this.aim = { sx: e.clientX, sy: e.clientY, cx: e.clientX, cy: e.clientY, id: e.pointerId };
  }
  private move(e: PointerEvent) {
    if (!this.aim || e.pointerId !== this.aim.id) return;
    this.aim.cx = e.clientX;
    this.aim.cy = e.clientY;
  }
  private up(e: PointerEvent, cancel: boolean) {
    const a = this.aim;
    if (!a || e.pointerId !== a.id) return;
    this.aim = null;
    if (cancel || !this.canAim()) return;
    const { angle, power } = this.pull(a);
    if (power < 0.04) return;
    this.strokes++;
    this.shotT = 0;
    this.ball.shoot(angle, power);
    this.wasMoving = true;
    sfx.hit(power);
  }
  /** Pull back from where you touched: the ball goes the other way, harder the further you pull. */
  private pull(a: { sx: number; sy: number; cx: number; cy: number }) {
    const dx = (a.sx - a.cx) / this.scale,
      dy = (a.sy - a.cy) / this.scale;
    return { angle: Math.atan2(dy, dx), power: Math.min(1, Math.hypot(dx, dy) / MAX_PULL) };
  }

  /** For automated playtests (?test): hit the ball. */
  testShot(angle: number, power: number) {
    if (!this.canAim()) return false;
    this.strokes++;
    this.shotT = 0;
    this.ball.shoot(angle, power);
    this.wasMoving = true;
    return true;
  }

  // ---- drawing ----

  private draw() {
    const c = this.canvas,
      ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth,
      ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const top = HUD_TOP + PAD;
    this.scale = Math.min((cw - PAD * 2) / W, (ch - top - PAD) / H);
    this.ox = (cw - W * this.scale) / 2;
    this.oy = top + (ch - top - PAD - H * this.scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // backdrop
    // rough grass around the course, with the shade of trees swaying over it
    ctx.fillStyle = COURSE.turf === 'grass' ? fillOf(ctx, 'leaves', 0, 0, 170) : COURSE.turf === 'snow' ? fillOf(ctx, 'snow', 0, 0, 170, '#b9c6d6') : fillOf(ctx, 'sand', 0, 0, 170, '#b98f5a');
    ctx.fillRect(0, 0, cw, ch);
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? cw - ((i * 31) % 70) : (i * 43) % 70;
      puff(ctx, side + Math.sin(this.holeT * 0.6 + i) * 6, (i * 97) % ch, 60 + ((i * 29) % 60), '#060a04', 0.4);
    }
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * this.ox, dpr * this.oy);
    this.drawHole();
    this.drawBalls();
    this.drawAim();
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    finish(ctx, cw, ch);
    weather(ctx, cw, ch, this.holeT, COURSE.mood, 0, 0.6);
    this.drawBanner(cw, ch);
  }

  private shape(s: Rect | Circle) {
    const ctx = this.ctx;
    ctx.beginPath();
    if ('r' in s) ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    else ctx.roundRect(s.x, s.y, s.w, s.h, 6);
  }

  /** The shadow a lip of turf throws into a pit. */
  private sunk(s: Rect | Circle) {
    const ctx = this.ctx;
    ctx.save();
    this.shape(s);
    ctx.clip();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetX = 5;
    ctx.shadowOffsetY = 7;
    ctx.strokeStyle = '#2b3a1a';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
  }

  private drawHole() {
    const ctx = this.ctx,
      h = this.hole,
      t = this.holeT;
    // fairway: short mown turf, sunk a little so its walls throw a shadow on it
    ctx.save();
    ctx.beginPath();
    h.outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = COURSE.turf === 'grass' ? fillOf(ctx, 'grass', 0, 0, 70) : COURSE.turf === 'snow' ? fillOf(ctx, 'grass', 0, 0, 70, '#9fb8b0') : fillOf(ctx, 'grass', 0, 0, 70, '#a59a4e');
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.clip();
    ctx.fillStyle = 'rgba(190,220,120,0.13)';
    for (let y = -W; y < H + W; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y + W * 0.4);
      ctx.lineTo(W, y + W * 0.4 + 20);
      ctx.lineTo(0, y + 20);
      ctx.fill();
    }
    // ground types
    for (const s of h.sand ?? []) {
      this.shape(s);
      ctx.fillStyle = fillOf(ctx, 'sand', 0, 0, 90);
      ctx.fill();
      this.sunk(s);
      ctx.fillStyle = 'rgba(160,120,50,0.25)';
      for (let i = 0; i < 14; i++) {
        const [px, py] = 'r' in s ? [s.x + Math.cos(i * 2.4) * s.r * 0.6, s.y + Math.sin(i * 2.4) * s.r * 0.6] : [s.x + ((i * 37) % s.w), s.y + ((i * 23) % s.h)];
        ctx.fillRect(px, py, 2, 2);
      }
    }
    for (const s of h.ice ?? []) {
      this.shape(s);
      ctx.fillStyle = fillOf(ctx, 'ice', 0, 0, 140);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      if (!('r' in s))
        for (let i = 0; i < 6; i++) {
          const y = s.y + 20 + i * (s.h / 6);
          ctx.beginPath();
          ctx.moveTo(s.x + 15 + (i % 2) * 40, y);
          ctx.lineTo(s.x + 45 + (i % 2) * 40, y - 14);
          ctx.stroke();
        }
    }
    for (const s of h.water ?? []) {
      this.shape(s);
      const [wt, wb] = 'r' in s ? [s.y - s.r, s.y + s.r] : [s.y, s.y + s.h];
      const wg = ctx.createLinearGradient(0, wt, 0, wb);
      wg.addColorStop(0, '#7fa7ab');
      wg.addColorStop(0.35, '#2f6470');
      wg.addColorStop(1, '#12323c');
      ctx.fillStyle = wg;
      ctx.fill();
      this.sunk(s);
      ctx.strokeStyle = 'rgba(235,245,240,0.22)';
      ctx.lineWidth = 1.2;
      const cx = 'r' in s ? s.x : s.x + s.w / 2,
        cy = 'r' in s ? s.y : s.y + s.h / 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(cx, cy, ((t * 18 + i * 15) % 45) + 2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const s of h.lava ?? []) {
      this.shape(s);
      const lg = ctx.createLinearGradient(0, 'r' in s ? s.y - s.r : s.y, 0, 'r' in s ? s.y + s.r : s.y + s.h);
      lg.addColorStop(0, '#ff9a1a');
      lg.addColorStop(0.5 + Math.sin(t * 2) * 0.2, '#ff4a12');
      lg.addColorStop(1, '#c01a08');
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgba(255,230,90,0.7)';
      const bx = 'r' in s ? s.x - s.r : s.x,
        by = 'r' in s ? s.y - s.r : s.y,
        bw = 'r' in s ? s.r * 2 : s.w,
        bh = 'r' in s ? s.r * 2 : s.h;
      for (let i = 0; i < 8; i++) {
        const k = (t * 0.6 + i * 0.37) % 1;
        ctx.beginPath();
        ctx.arc(bx + ((i * 53) % bw), by + bh * (1 - k), 3 + 4 * Math.sin(k * Math.PI), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const b of h.boosts ?? []) {
      ctx.fillStyle = '#2b2b3a';
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 6);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x, b.y, b.w, b.h);
      ctx.clip();
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
      ctx.rotate(b.dir);
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4;
      const span = Math.max(b.w, b.h);
      for (let i = -2; i <= 2; i++) {
        const x = i * 16 + ((t * 40) % 16);
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 8 - i);
        ctx.beginPath();
        ctx.moveTo(x - 6, -span / 3);
        ctx.lineTo(x + 4, 0);
        ctx.lineTo(x - 6, span / 3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // tee mat
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(h.tee[0] - 16, h.tee[1] - 10, 32, 20);
    // portals
    for (const p of h.portals ?? []) {
      this.portal(p.a.x, p.a.y, p.a.r, '#c77dff', t);
      this.portal(p.b[0], p.b[1], p.a.r * 0.8, '#ff9f1c', -t);
    }
    // the cup
    const [cx, cy] = h.cup;
    ctx.fillStyle = '#123018';
    ctx.beginPath();
    ctx.arc(cx, cy, CUP_R + 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#05100a';
    ctx.beginPath();
    ctx.arc(cx, cy, CUP_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // loops (a ramp up, and a ring over the top)
    for (const lp of h.loops ?? []) {
      ctx.fillStyle = '#5b3a8a';
      ctx.beginPath();
      ctx.roundRect(lp.entry.x, lp.entry.y - 6, lp.entry.w, lp.entry.h + 6, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        const x = lp.entry.x + (lp.entry.w * i) / 5;
        ctx.beginPath();
        ctx.moveTo(x - 6, lp.entry.y + 10);
        ctx.lineTo(x, lp.entry.y);
        ctx.lineTo(x + 6, lp.entry.y + 10);
        ctx.stroke();
      }
    }

    // walls and blocks
    for (const b of h.blocks ?? []) {
      shadow(ctx, b.x + b.w / 2 + 6, b.y + b.h / 2 + 9, b.w * 0.62, b.h * 0.62 + 6, 0.8);
      ctx.fillStyle = fillOf(ctx, 'wood', b.x, b.y, 60);
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 3);
      ctx.fill();
      bevel(ctx, b.x, b.y, b.w, b.h);
    }
    ctx.lineJoin = 'round';
    ctx.beginPath();
    h.outline.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    // timber edging: shadow side, grain, and a sunlit rim
    ctx.strokeStyle = '#1d120a';
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = fillOf(ctx, 'wood', 0, 0, 80);
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.save();
    ctx.translate(-1.5, -2);
    ctx.strokeStyle = 'rgba(255,226,176,0.4)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    for (const lp of h.loops ?? []) {
      const rg = ctx.createConicGradient(t * 2, lp.x, lp.y);
      ['#6d7379', '#d9dde0', '#8a9096', '#f2f4f5', '#7a8086', '#6d7379'].forEach((col, i) => rg.addColorStop(i / 5, col));
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(lp.x + 4, lp.y + 6, lp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = rg;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, lp.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      for (const rr of [lp.r - 9, lp.r + 9]) {
        ctx.beginPath();
        ctx.arc(lp.x, lp.y, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LOOP', lp.x, lp.y);
    }

    // bumpers
    for (const b of h.bumpers ?? []) {
      const hit = this.bumpT.get(b) ?? 0;
      const r = b.r * (1 + hit * 0.8);
      shadow(ctx, b.x + 5, b.y + 8, r * 1.15, r * 1.1, 0.8);
      if (hit) glow(ctx, b.x, b.y, r * 2.4, '#ff6a50', 0.9);
      ctx.fillStyle = '#a8231c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, b.x, b.y, r);
      ctx.strokeStyle = '#c9cdd0';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    // moving walls
    for (const m of h.movers ?? []) {
      const r = moverAt(m, t);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 4);
      ctx.fillStyle = '#a5281f';
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#d8d4cb';
      for (let x = r.x - 20; x < r.x + r.w + 20; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, r.y + r.h);
        ctx.lineTo(x + 10, r.y);
        ctx.lineTo(x + 18, r.y);
        ctx.lineTo(x + 8, r.y + r.h);
        ctx.fill();
      }
      bevel(ctx, r.x, r.y, r.w, r.h, 0.35, 0.55);
      ctx.restore();
      ctx.strokeStyle = '#3d0f0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 4);
      ctx.stroke();
    }
    // windmills
    for (const w of h.windmills ?? []) {
      ctx.lineCap = 'round';
      for (let i = 0; i < w.blades; i++) {
        const a = bladeAngle(w, i, t);
        const ex = w.x + Math.cos(a) * w.arm,
          ey = w.y + Math.sin(a) * w.arm;
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = BLADE_W + 6;
        ctx.beginPath();
        ctx.moveTo(w.x + 8, w.y + 12);
        ctx.lineTo(ex + 8, ey + 12);
        ctx.stroke();
        ctx.strokeStyle = '#2e1a0e';
        ctx.lineWidth = BLADE_W + 2;
        ctx.beginPath();
        ctx.moveTo(w.x, w.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = fillOf(ctx, 'wood', ex, ey, 50, i % 2 ? '#fff4e0' : '#c86a58');
        ctx.lineWidth = BLADE_W;
        ctx.stroke();
      }
      ctx.fillStyle = '#b08a3a';
      ctx.beginPath();
      ctx.arc(w.x, w.y, 10, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, w.x, w.y, 10);
      ctx.strokeStyle = '#5a2a12';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // flag (stays out of the way once you're close)
    const near = Math.hypot(this.ball.x - cx, this.ball.y - cy) < 50;
    ctx.globalAlpha = near ? 0.35 : 1;
    ctx.strokeStyle = '#eee';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 46);
    ctx.stroke();
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 46);
    ctx.quadraticCurveTo(cx + 14, cy - 44 + Math.sin(t * 5) * 3, cx + 26, cy - 38);
    ctx.lineTo(cx, cy - 30);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private portal(x: number, y: number, r: number, color: string, t: number) {
    const ctx = this.ctx;
    ctx.fillStyle = '#1a0f2a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y, r - i * 5, t * 3 + i, t * 3 + i + Math.PI * 1.3);
      ctx.stroke();
    }
  }

  private drawBalls() {
    const ctx = this.ctx;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const o of this.others.values()) {
      if (!o.seen || o.hole !== this.holeIdx || o.done) continue;
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = o.color;
      ctx.beginPath();
      ctx.arc(o.x, o.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, o.x, o.y, BALL_R);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fff';
      write(ctx, o.name, o.x, o.y - BALL_R - 3);
    }
    ctx.globalAlpha = 1;
    const b = this.ball;
    if (b.sunk && this.phase !== 'play') return;
    // up in a loop the ball rides high: bigger, with its shadow below
    let lift = 0;
    if (b.loopT >= 0) lift = Math.sin(b.loopT * Math.PI) * 10;
    shadow(ctx, b.x + 4 + lift * 0.4, b.y + 5 + lift, BALL_R * 1.25, BALL_R, 0.85);
    const r = BALL_R * (1 + lift / 25);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.fill();
    // dimples, then the light
    ctx.fillStyle = 'rgba(70,80,90,0.28)';
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4 + b.x * 0.05,
        d = Math.sqrt(i / 19) * r * 0.86;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    sphere(ctx, b.x, b.y, r, 0.8);
    ctx.strokeStyle = this.me.color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r + 1.4, 0, Math.PI * 2);
    ctx.stroke();
    if (this.canAim() && !this.aim) {
      // a gentle pulse says "your turn"
      ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.3 * Math.sin(this.holeT * 5)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_R + 7 + Math.sin(this.holeT * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawAim() {
    if (!this.aim || !this.canAim()) return;
    const ctx = this.ctx,
      b = this.ball;
    const { angle, power } = this.pull(this.aim);
    if (power < 0.04) return;
    const len = 30 + power * 170;
    const col = power < 0.5 ? `hsl(${120 - power * 120}, 90%, 55%)` : `hsl(${120 - power * 120}, 95%, 55%)`;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 7]);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    const ex = b.x + Math.cos(angle) * len,
      ey = b.y + Math.sin(angle) * len;
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(angle) * 10, ey + Math.sin(angle) * 10);
    ctx.lineTo(ex + Math.cos(angle + 2.4) * 10, ey + Math.sin(angle + 2.4) * 10);
    ctx.lineTo(ex + Math.cos(angle - 2.4) * 10, ey + Math.sin(angle - 2.4) * 10);
    ctx.fill();
    // power ring round the ball
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_R + 10, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
    ctx.stroke();
  }

  private drawBanner(cw: number, ch: number) {
    const bn = this.banner;
    if (bn.t <= 0 || !bn.text) return;
    const ctx = this.ctx;
    const a = Math.min(1, bn.t * 3);
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = Math.min(44, cw / 11);
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const y = ch * 0.42;
    write(ctx, bn.text, cw / 2, y, undefined, 'stroke');
    ctx.fillStyle = bn.color;
    write(ctx, bn.text, cw / 2, y);
    if (bn.sub) {
      ctx.font = `700 ${size * 0.5}px system-ui, sans-serif`;
      ctx.lineWidth = 5;
      write(ctx, bn.sub, cw / 2, y + size * 0.85, undefined, 'stroke');
      ctx.fillStyle = '#fff';
      write(ctx, bn.sub, cw / 2, y + size * 0.85);
    }
    ctx.globalAlpha = 1;
  }
}
