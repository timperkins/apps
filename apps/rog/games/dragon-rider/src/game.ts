import { write } from '../../../shared/icons';
import { weather } from '../../../shared/levels';
import { W, FINISH, BOLT_LEN, BOSS_GAP, LEVEL, buildLevel, rng, stormX, windAt, zapPhase, type Level, type Storm } from './level';
import { sfx } from './audio';
import { blend, cloud, clouds, eyeball, fillOf, finish, fire, gem, glow, lightning, mountains, outline, solid, sphere, tree, tube } from '../../../shared/real';

// One flight: your dragon, everyone else's dragons (as their devices report them), the gems and the storms.

const R = 16; // dragon hit radius
const SIDE = 270; // steering speed
const CLIMB = 205; // how fast a dragon flies up
const BOOST = 190; // extra speed from a golden ring
const BOOST_TIME = 1.8;
const STUN_TIME = 1.1;
const SAFE_TIME = 2.2;
const ZAP_LOSS = 3;
const FIRE_EVERY = 1.0;
const FIRE_SPEED = 620;
const COUNTDOWN = 3;
const STEP = 1 / 120;

export interface Racer {
  id: number;
  name: string;
  color: string;
}

/** 0 flying, 1 (unused), 2 reached the castle, 3 left the race. */
export type Status = 0 | 1 | 2 | 3;

export interface Outcome {
  /** Gems held at the castle. */
  gems: number;
  /** Seconds from GO to the castle. */
  time: number;
}

/** What each device sends: [x, y, tilt, status, gems]. */
export type Snap = [number, number, number, Status, number];

interface Other extends Racer {
  x: number;
  y: number;
  tx: number;
  ty: number;
  tilt: number;
  status: Status;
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
  gem?: boolean;
}

interface Fireball {
  x: number;
  y: number;
  life: number;
}

// ---- input ----

const keys = new Set<string>();
const touch = { left: false, right: false, fire: false };
let fireEdge = false;
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  if (['ArrowUp', 'KeyW', 'Space'].includes(e.code) && !keys.has(e.code)) fireEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

/** Hooks up the on-screen buttons (hold to steer, tap to breathe fire). */
export function bindTouch(left: HTMLElement, right: HTMLElement, fire: HTMLElement) {
  const hold = (el: HTMLElement, k: 'left' | 'right' | 'fire') => {
    const on = (e: PointerEvent) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      if (k === 'fire' && !touch.fire) fireEdge = true;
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
  hold(fire, 'fire');
}

const dirHeld = () =>
  (keys.has('ArrowRight') || keys.has('KeyD') || touch.right ? 1 : 0) -
  (keys.has('ArrowLeft') || keys.has('KeyA') || touch.left ? 1 : 0);

// ---- the flight ----

export interface RaceOpts {
  canvas: HTMLCanvasElement;
  seed: number;
  me: Racer;
  others: Racer[];
  /** When you reach the castle. */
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
  // your dragon
  x = W / 2;
  y = 0;
  vx = 0;
  tilt = 0;
  status: Status = 0;
  gems = 0;
  boost = 0;
  stun = 0;
  safe = 0;
  fireWait = 0;
  finishTime = 0;
  // the rest
  readonly others = new Map<number, Other>();
  private parts: Particle[] = [];
  private fire: Fireball[] = [];
  private camY = -200;
  private shake = 0;
  private flash = 0;
  private lastBeep = 99;
  private banner = '';
  private bannerT = 0;
  private puffs: { x: number; y: number; w: number; p: number }[] = [];
  private stars: { x: number; y: number; s: number }[] = [];

  constructor(private o: RaceOpts) {
    this.ctx = o.canvas.getContext('2d')!;
    this.level = buildLevel(o.seed);
    // start spread out across the meadow so nobody hides behind anyone
    const all = [o.me, ...o.others].sort((a, b) => a.id - b.id);
    const slot = all.findIndex(r => r.id === o.me.id);
    this.x = (W / (all.length + 1)) * (slot + 1);
    for (const r of o.others) {
      const s = all.findIndex(a => a.id === r.id);
      const x = (W / (all.length + 1)) * (s + 1);
      this.others.set(r.id, { ...r, x, y: 0, tx: x, ty: 0, tilt: 0, status: 0, gems: 0, seen: false });
    }
    const br = rng(o.seed ^ 0x5bd1e995);
    for (let i = 0; i < 70; i++) this.puffs.push({ x: br() * W * 1.4 - W * 0.2, y: br() * FINISH, w: 50 + br() * 90, p: 0.35 + br() * 0.4 });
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

  snapshot(): Snap {
    return [Math.round(this.x), Math.round(this.y), Math.round(this.tilt * 100) / 100, this.status, this.gems];
  }

  setOther(id: number, x: number, y: number, tilt: number, status: Status, gems: number) {
    const p = this.others.get(id);
    if (!p) return;
    if (!p.seen || Math.abs(p.ty - y) > 400) {
      p.x = x;
      p.y = y;
    }
    p.seen = true;
    p.tx = x;
    p.ty = y;
    p.tilt = tilt;
    if (p.status === 0 && status === 2) this.show(`${p.name} reached the castle! 🏰`);
    p.status = status;
    p.gems = gems;
  }

  dropOther(id: number) {
    const p = this.others.get(id);
    if (p) p.status = 3;
  }

  show(text: string, time = 2.2) {
    this.banner = text;
    this.bannerT = time;
  }

  /** Place among everyone still in the race, by gems (then who's ahead). */
  place(): number {
    let p = 1;
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen) continue;
      if (o.gems > this.gems || (o.gems === this.gems && o.ty > this.y + 1)) p++;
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

    for (const s of this.level.storms) s.x = stormX(s, this.t);

    // fireballs fly up and pop storm clouds
    for (const f of this.fire) {
      f.y += FIRE_SPEED * dt;
      f.life -= dt;
      for (const s of this.level.storms) {
        if (s.popped || f.life <= 0) continue;
        if (Math.hypot(s.x - f.x, s.y - f.y) < s.r + 10) {
          f.life = 0;
          sfx.pop();
          if (s.hp && --s.hp > 0) {
            for (let i = 0; i < 12; i++) this.parts.push({ x: f.x, y: f.y, vx: (Math.random() - 0.5) * 260, vy: -40 - Math.random() * 160, life: 0.6, max: 0.6, color: '#ffb04a', size: 5, grav: 0 });
            continue;
          }
          s.popped = true;
          const king = s.hp !== undefined;
          this.gems += king ? 20 : 1;
          this.show(king ? '👑 You beat the Storm King! +20 💎' : '💥 Storm popped! +1 💎', king ? 3.5 : 2.2);
          if (king) this.shake = 0.8;
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2,
              v = 60 + Math.random() * 180;
            this.parts.push({ x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.8, max: 0.8, color: i % 3 ? '#5a5f78' : '#ffe066', size: 5 + Math.random() * 6, grav: 0 });
          }
        }
      }
    }
    this.fire = this.fire.filter(f => f.life > 0);

    if (this.status !== 0 || this.t < 0) return;

    this.boost = Math.max(0, this.boost - dt);
    this.stun = Math.max(0, this.stun - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.fireWait = Math.max(0, this.fireWait - dt);

    // steer
    const dir = this.stun > 0 ? 0 : dirHeld();
    this.vx += (dir * SIDE - this.vx) * Math.min(1, dt * 9);
    this.x = Math.max(R, Math.min(W - R, this.x + (this.vx + windAt(this.y)) * dt));
    this.tilt = this.vx / SIDE;

    // fly up
    const speed = (CLIMB + (this.boost > 0 ? BOOST : 0)) * (this.stun > 0 ? 0.35 : 1) * Math.min(1, 0.4 + this.t);
    this.y += speed * dt;
    // the Storm King won't let you past
    const king = this.king();
    if (king) this.y = Math.min(this.y, king.y - BOSS_GAP);

    // breathe fire
    if (fireEdge) {
      fireEdge = false;
      if (this.fireWait <= 0 && this.stun <= 0) {
        this.fireWait = king && king.y - this.y < BOSS_GAP + 60 ? FIRE_EVERY * 0.55 : FIRE_EVERY;
        this.fire.push({ x: this.x, y: this.y + 30, life: 0.7 });
        sfx.fire();
      }
    }

    // gems
    for (const g of this.level.gems) {
      if (g.taken || Math.abs(g.y - this.y) > 40) continue;
      if (Math.hypot(g.x - this.x, g.y - this.y) < R + (g.big ? 18 : 12)) {
        g.taken = true;
        this.gems += g.big ? 5 : 1;
        if (g.big) {
          sfx.bigGem();
          this.show('💜 Big gem! +5');
        } else sfx.gem();
        for (let i = 0; i < (g.big ? 16 : 6); i++)
          this.parts.push({ x: g.x, y: g.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.5, max: 0.5, color: g.big ? '#d68aff' : '#7ff0ff', size: 3, grav: 0 });
      }
    }

    // golden rings
    for (const g of this.level.rings) {
      if (g.taken || Math.abs(g.y - this.y) > 30) continue;
      if (Math.abs(g.x - this.x) < 34) {
        g.taken = true;
        this.boost = BOOST_TIME;
        sfx.boost();
        this.show('⚡ Speed boost!');
      }
    }

    // storms: touching a cloud or a lightning bolt zaps you
    if (this.safe <= 0) {
      for (const s of this.level.storms) {
        if (s.popped) continue;
        const hitCloud = Math.hypot(s.x - this.x, s.y - this.y) < s.r + R * 0.7;
        const hitBolt = zapPhase(s, this.t) === 2 && Math.abs(s.x - this.x) < R + 8 && this.y < s.y && this.y > s.y - BOLT_LEN;
        if (hitCloud || hitBolt) {
          this.zapped();
          break;
        }
      }
    }

    if (this.y >= FINISH) {
      this.y = FINISH;
      this.status = 2;
      this.finishTime = this.t;
      sfx.win();
      navigator.vibrate?.([60, 40, 60]);
      for (let i = 0; i < 6; i++) setTimeout(() => this.firework(), i * 250);
      this.o.onOutcome({ gems: this.gems, time: this.t });
    }
  }

  /** The Storm King, until he's beaten. */
  private king(): Storm | undefined {
    return this.level.storms.find(s => s.hp && !s.popped);
  }

  private zapped() {
    const lost = Math.min(ZAP_LOSS, this.gems);
    this.gems -= lost;
    this.stun = STUN_TIME;
    this.safe = SAFE_TIME;
    this.boost = 0;
    this.shake = 0.45;
    this.flash = 0.25;
    sfx.zap();
    navigator.vibrate?.(180);
    this.show(lost ? `⚡ Zapped! Dropped ${lost} 💎` : '⚡ Zapped!');
    // the dropped gems tumble away
    for (let i = 0; i < lost; i++)
      this.parts.push({ x: this.x, y: this.y, vx: (Math.random() - 0.5) * 260, vy: 100 + Math.random() * 120, life: 1.2, max: 1.2, color: '#7ff0ff', size: 8, grav: 500, gem: true });
  }

  private firework() {
    const x = 60 + Math.random() * (W - 120),
      y = FINISH + 140 + Math.random() * 120;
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
    // a sparkly trail while boosting
    if (this.boost > 0 && this.status === 0)
      this.parts.push({ x: this.x + (Math.random() - 0.5) * 16, y: this.y - 24, vx: (Math.random() - 0.5) * 40, vy: -60, life: 0.5, max: 0.5, color: Math.random() < 0.5 ? '#ffd23f' : '#fff3b0', size: 3 + Math.random() * 3, grav: 0 });
    this.shake = Math.max(0, this.shake - dt);
    this.flash = Math.max(0, this.flash - dt);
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
    const scale = Math.min(cw / W, ch / 600);
    const ox = (cw - W * scale) / 2;
    const viewH = ch / scale;
    const want = Math.min(this.y - viewH * 0.3, FINISH + 340 - viewH);
    this.camY += (want - this.camY) * 0.15;
    const camY = this.camY;
    const shake = this.shake > 0 ? (Math.random() - 0.5) * 12 * this.shake : 0;
    const sy = (y: number) => ch - (y - camY) * scale;
    const sx = (x: number) => ox + x * scale + shake;
    const now = performance.now() / 1000;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky: bright day at the bottom, sunset in the middle, starry night by the castle
    const h = Math.max(0, Math.min(1, camY / FINISH));
    const top = h < 0.5 ? mix('#4aa8ff', '#ff8a5c', h * 2) : mix('#ff8a5c', '#1a1450', (h - 0.5) * 2);
    const bot = h < 0.5 ? mix('#bfe6ff', '#ffd08a', h * 2) : mix('#ffd08a', '#4a2a78', (h - 0.5) * 2);
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, top);
    sky.addColorStop(1, bot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    if (h > 0.6) {
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = Math.min(1, (h - 0.6) * 2.5);
      for (const s of this.stars) {
        const y = ((s.y * ch * 1.6 + camY * 0.05 * scale) % (ch * 1.6)) - ch * 0.3;
        ctx.fillRect(s.x * cw, y, 1 + s.s, 1 + s.s);
      }
      ctx.globalAlpha = 1;
    }

    // soft clouds drifting by; their colour changes in steps so the paintings can be reused
    const hue = Math.round(h * 10) / 10;
    const lit = hue < 0.5 ? blend('#ffffff', '#ffd9b0', hue * 2) : blend('#ffd9b0', '#4d4a78', (hue - 0.5) * 2);
    const dim = hue < 0.5 ? blend('#9fb6cc', '#b06a6a', hue * 2) : blend('#b06a6a', '#1c1a3c', (hue - 0.5) * 2);
    clouds(ctx, cw, ch * 1.1, camY * 0.02, lit, dim, 0.75 - h * 0.2, 3);
    for (const b of this.puffs) {
      const y = ch - (b.y - camY * b.p) * scale * 0.5;
      if (y < -60 || y > ch + 60) continue;
      cloud(ctx, ox + b.x * scale, y, b.w * scale * 1.7, lit, dim, b.x, 0.85);
    }

    // the meadow at the start
    const gy = sy(-20);
    if (gy < ch + 10) {
      mountains(ctx, cw, gy + 8, 150 * scale, 0, 5, 0.4, 0.45, '#bcd3e4');
      for (let i = 0; i < 9; i++) tree(ctx, ((i * 0.137 + 0.03) % 1) * cw, gy + 6, (70 + ((i * 37) % 50)) * scale, i, LEVEL.ground === 'snow' ? 'snowpine' : LEVEL.ground === 'sand' ? 'palm' : i % 3 && LEVEL.ground === 'grass' ? 'broad' : 'pine', 0.12, '#bcd3e4');
      ctx.fillStyle = fillOf(ctx, LEVEL.ground, 0, gy, 190 * scale);
      ctx.fillRect(0, gy, cw, ch - gy + 10);
      ctx.strokeStyle = '#4c7a2c';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < cw && LEVEL.ground === 'grass'; i += 4) {
        const n = Math.abs(Math.sin(i * 12.99) * 437.5) % 1;
        ctx.moveTo(i, gy + 2);
        ctx.lineTo(i + n * 6 - 3, gy - 4 - n * 7);
      }
      ctx.stroke();
    }

    // lane edges, softly
    if (ox > 4) {
      const edge = ctx.createLinearGradient(0, 0, cw, 0);
      const e = ox / cw;
      edge.addColorStop(0, 'rgba(10,20,50,0.42)');
      edge.addColorStop(e, 'rgba(10,20,50,0.12)');
      edge.addColorStop(Math.min(0.5, e * 1.12), 'rgba(10,20,50,0)');
      edge.addColorStop(Math.max(0.5, 1 - e * 1.12), 'rgba(10,20,50,0)');
      edge.addColorStop(1 - e, 'rgba(10,20,50,0.12)');
      edge.addColorStop(1, 'rgba(10,20,50,0.42)');
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, cw, ch);
    }

    // streaks showing which way the wind blows
    const blow = windAt(this.y);
    if (Math.abs(blow) > 30) {
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.5, Math.abs(blow) / 420)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const span = cw + 160;
        const px = ((((i * 197 + now * blow * 3.4) % span) + span) % span) - 80;
        const py = (((i * 83 + camY * 0.6 * scale) % ch) + ch) % ch;
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + 30, py - 5, px + 64, py + 2);
      }
      ctx.stroke();
    }

    // height marks every 100 m
    ctx.font = `bold ${Math.round(12 * Math.max(1, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    for (let m = 1000; m < FINISH; m += 1000) {
      const y = sy(m);
      if (y < -20 || y > ch + 20) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(sx(0), y, W * scale, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      write(ctx, `${m / 10} m`, sx(4), y - 4);
    }

    this.drawCastle(sx(W / 2), sy(FINISH), scale);

    // golden rings
    for (const g of this.level.rings) {
      const y = sy(g.y);
      if (y < -40 || y > ch + 40) continue;
      if (!g.taken) glow(ctx, sx(g.x), y, 60 * scale, '#ffc44a', 0.4);
      const gold = ctx.createLinearGradient(0, y - 14 * scale, 0, y + 14 * scale);
      gold.addColorStop(0, '#7a4d10');
      gold.addColorStop(0.35, '#ffe9a8');
      gold.addColorStop(0.6, '#d9982a');
      gold.addColorStop(1, '#6a3f0c');
      ctx.lineWidth = 7 * scale;
      ctx.strokeStyle = g.taken ? 'rgba(255,210,63,0.2)' : gold;
      ctx.beginPath();
      ctx.ellipse(sx(g.x), y, 34 * scale, 12 * scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (!g.taken) {
        ctx.lineWidth = 2 * scale;
        ctx.strokeStyle = 'rgba(255,250,220,0.35)';
        ctx.stroke();
      }
    }

    // gems
    for (const g of this.level.gems) {
      if (g.taken) continue;
      const y = sy(g.y);
      if (y < -30 || y > ch + 30) continue;
      drawGem(ctx, sx(g.x), y + Math.sin(now * 3 + g.x) * 3 * scale, scale * (g.big ? 1.7 : 1), g.big);
    }

    // storms and their lightning
    for (const s of this.level.storms) {
      if (s.popped) continue;
      const y = sy(s.y);
      if (y < -s.r * scale - 20 || y > ch + (BOLT_LEN + s.r) * scale) continue;
      const ph = zapPhase(s, this.t);
      if (ph === 2) lightning(ctx, sx(s.x), y, sx(s.x), y + BOLT_LEN * scale, 5 * scale, now * 18);
      drawStorm(ctx, sx(s.x), y, s.r * scale, ph, now);
      if (s.hp) drawKing(ctx, sx(s.x), y, s.r * scale, s.hp / LEVEL.boss!, (this.x - s.x) / W, now);
    }

    // fireballs
    for (const f of this.fire) {
      const x = sx(f.x),
        y = sy(f.y);
      fire(ctx, x, y, 13 * scale, now + f.x);
    }

    // others, then you on top
    for (const o of this.others.values()) {
      if (o.status === 3 || !o.seen) continue;
      ctx.globalAlpha = 0.85;
      this.drawDragon(sx(o.x), sy(o.y), scale, o.color, o.tilt, o.name, false, now);
      ctx.globalAlpha = 1;
    }
    const blink = this.safe > 0 && Math.floor(now * 12) % 2 === 0;
    if (!blink) this.drawDragon(sx(this.x), sy(this.y), scale, this.o.me.color, this.tilt, this.o.me.name, true, now);

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      if (p.gem) drawGem(ctx, sx(p.x), sy(p.y), scale * 0.8, false);
      else {
        const k = Math.max(0, p.life / p.max);
        ctx.globalAlpha = 1;
        glow(ctx, sx(p.x), sy(p.y), p.size * scale * 2, p.color, k);
      }
    }
    ctx.globalAlpha = 1;

    // lightning flash
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,255,200,${this.flash * 2})`;
      ctx.fillRect(0, 0, cw, ch);
    }

    finish(ctx, cw, ch, 'rgba(255,236,196,0.2)', 0.38);
    weather(ctx, cw, ch, now, LEVEL.mood, this.camY);

    // friends off the top or bottom of the screen: an arrow at the edge
    ctx.font = `bold ${Math.round(11 * Math.max(1, scale * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    for (const o of this.others.values()) {
      if (o.status !== 0 || !o.seen) continue;
      const y = sy(o.y);
      if (y > 30 && y < ch - 10) continue;
      const above = y <= 30;
      const ex = sx(o.x),
        ey = above ? 74 : ch - 140;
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
      write(ctx, o.name, ex, above ? ey + 18 : ey - 10);
    }

    this.drawRaceBar(cw, ch);

    // countdown
    ctx.textAlign = 'center';
    if (this.t < 0.8) {
      const n = Math.ceil(-this.t);
      const text = this.t < 0 ? String(n) : 'FLY!';
      const frac = this.t < 0 ? -this.t - Math.floor(-this.t) : 1 - this.t / 0.8;
      ctx.font = `900 ${Math.round(Math.min(cw, 500) * (this.t < 0 ? 0.28 : 0.18) * (0.8 + frac * 0.3))}px system-ui, sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(20,20,70,0.8)';
      ctx.fillStyle = this.t < 0 ? '#ffe066' : '#7ff0ff';
      ctx.globalAlpha = this.t < 0 ? 1 : Math.max(0, frac);
      write(ctx, text, cw / 2, ch * 0.4, undefined, 'stroke');
      write(ctx, text, cw / 2, ch * 0.4);
      ctx.globalAlpha = 1;
      if (this.t < 0) {
        ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.045))}px system-ui, sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = 'rgba(20,20,70,0.6)';
        ctx.lineWidth = 4;
        const line = LEVEL.note;
        write(ctx, line, cw / 2, ch * 0.4 + 48, undefined, 'stroke');
        write(ctx, line, cw / 2, ch * 0.4 + 48);
      }
    }

    // banner
    let banner = this.bannerT > 0 ? this.banner : '';
    if (!banner && this.status === 2 && [...this.others.values()].some(o => o.status === 0 && o.seen)) banner = 'Waiting for the others…';
    if (banner) {
      ctx.font = `bold ${Math.round(Math.max(14, Math.min(cw, 500) * 0.04))}px system-ui, sans-serif`;
      const w = ctx.measureText(banner).width + 28;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, cw / 2 - w / 2, 66, w, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#fff';
      write(ctx, banner, cw / 2, 89);
    }
  }

  private drawCastle(x: number, y: number, s: number) {
    const ctx = this.ctx;
    for (const [dx, dy, w] of [[-150, 26, 260], [140, 30, 270], [0, 40, 380]]) cloud(ctx, x + dx * s, y + dy * s, w * s, '#8d88b8', '#2a2850', dx);
    const stone = fillOf(ctx, 'stone', x, y, 74 * s, '#b9b2c6');
    const wall = new Path2D();
    wall.rect(x - 110 * s, y - 120 * s, 220 * s, 124 * s);
    for (let i = 0; i < 11; i++) wall.rect(x + (-110 + i * 20.6) * s, y - 132 * s, 13 * s, 13 * s);
    solid(ctx, wall, stone, 10 * s, 0.05);
    for (const tx of [-110, 110, -50, 50]) {
      const big = Math.abs(tx) === 50;
      const tw = big ? 40 : 34,
        th = big ? 190 : 150;
      const l = x + (tx - tw / 2) * s,
        t = y - th * s;
      ctx.fillStyle = fillOf(ctx, 'stone', l, t, 60 * s, '#b9b2c6');
      ctx.fillRect(l, t, tw * s, th * s);
      // round towers: dark at both sides, moonlit on the left
      const rnd = ctx.createLinearGradient(l, 0, l + tw * s, 0);
      rnd.addColorStop(0, 'rgba(5,4,20,0.55)');
      rnd.addColorStop(0.28, 'rgba(220,225,255,0.25)');
      rnd.addColorStop(0.55, 'rgba(5,4,20,0.2)');
      rnd.addColorStop(1, 'rgba(5,4,20,0.8)');
      ctx.fillStyle = rnd;
      ctx.fillRect(l, t, tw * s, th * s);
      const roof = new Path2D();
      roof.moveTo(l - 6 * s, t + 2 * s);
      roof.quadraticCurveTo(x + (tx - 4) * s, t - 20 * s, x + tx * s, t - 54 * s);
      roof.quadraticCurveTo(x + (tx + 4) * s, t - 20 * s, l + (tw + 6) * s, t + 2 * s);
      roof.closePath();
      solid(ctx, roof, fillOf(ctx, 'brick', l, t, 40 * s, big ? '#54467c' : '#7a3b4c'), 9 * s, 0.12);
      const wave = Math.sin(performance.now() / 300 + tx) * 3 * s;
      ctx.fillStyle = '#b8862c';
      ctx.beginPath();
      ctx.moveTo(x + tx * s, t - 54 * s);
      ctx.lineTo(x + tx * s, t - 72 * s);
      ctx.quadraticCurveTo(x + (tx + 9) * s, t - 72 * s + wave, x + (tx + 18) * s, t - 66 * s);
      ctx.quadraticCurveTo(x + (tx + 9) * s, t - 62 * s + wave, x + tx * s, t - 60 * s);
      ctx.fill();
      glow(ctx, x + tx * s, t + 38 * s, 24 * s, '#ffb040', 0.8);
      ctx.fillStyle = '#ffd98a';
      ctx.beginPath();
      ctx.roundRect(x + (tx - 4) * s, t + 30 * s, 8 * s, 16 * s, [4 * s, 4 * s, 0, 0]);
      ctx.fill();
    }
    // the gate: fly in here
    glow(ctx, x, y - 26 * s, 74 * s, '#ffb040', 0.8);
    ctx.fillStyle = '#1c1018';
    ctx.beginPath();
    ctx.roundRect(x - 26 * s, y - 64 * s, 52 * s, 64 * s, [26 * s, 26 * s, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.font = `900 ${Math.round(16 * s)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('SKY CASTLE', x, y - 128 * s);
    // the finish line
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 20; i++) if (i % 2 === 0) ctx.fillRect(x - 200 * s + i * 20 * s, y, 20 * s, 6 * s);
  }

  private drawDragon(x: number, y: number, s: number, color: string, tilt: number, name: string, me: boolean, now: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt * 0.35);
    const flap = Math.sin(now * (me && this.boost > 0 ? 22 : 12) + (me ? 0 : x));
    ctx.scale(s, s);
    const hide = fillOf(ctx, 'leather', 0, 0, 17, color);
    const dusk = blend(color, '#1a0c10', 0.5);
    const wag = Math.sin(now * 5 + (me ? 1 : x)) * 8;
    // wings: thin skin stretched over long finger bones
    for (const d of [-1, 1]) {
      ctx.save();
      ctx.scale(d, 1);
      const up = -flap * 9;
      const wrist: [number, number] = [25, -23 + up * 0.7];
      const tips: [number, number][] = [[55, -13 + up * 1.5], [50, 5 + up * 1.1], [36, 15 + up * 0.6], [20, 17 + up * 0.2]];
      const skin = new Path2D();
      skin.moveTo(4, -9);
      skin.quadraticCurveTo(14, -18 + up * 0.4, ...wrist);
      skin.quadraticCurveTo(44, -24 + up * 1.2, ...tips[0]);
      for (let i = 1; i < 4; i++) {
        const a = tips[i - 1],
          b = tips[i];
        skin.quadraticCurveTo((a[0] + b[0]) / 2 - 5, (a[1] + b[1]) / 2 - 5, ...b);
      }
      skin.quadraticCurveTo(12, 8, 5, 9);
      skin.closePath();
      const web = ctx.createLinearGradient(0, -20, 50, 10);
      web.addColorStop(0, dusk);
      web.addColorStop(0.5, blend(color, '#c0603a', 0.45));
      web.addColorStop(1, blend(color, '#1a0c10', 0.35));
      solid(ctx, skin, web, 5, 0.1);
      ctx.save();
      ctx.clip(skin);
      ctx.strokeStyle = 'rgba(40,8,6,0.28)';
      ctx.lineWidth = 0.6;
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.moveTo(...wrist);
        ctx.quadraticCurveTo(20 + i * 2, 0, 6 + i * 4.5, 20);
        ctx.stroke();
      }
      ctx.restore();
      for (const tip of tips) solid(ctx, tube([wrist, [(wrist[0] + tip[0]) / 2 + 1.5, (wrist[1] + tip[1]) / 2 - 2], tip], [2.6, 1.8, 0.8]), dusk, 1);
      solid(ctx, tube([[3, -7], [13, -17 + up * 0.4], wrist], [6, 4.4, 3.4]), hide, 2);
      solid(ctx, outline([[wrist[0] - 1, wrist[1] - 1], [wrist[0] + 2, wrist[1] - 7], [wrist[0] + 2.4, wrist[1]]]), '#d8cba6', 0.8);
      // hind leg tucked back
      solid(ctx, tube([[5, 9], [11, 15], [8, 23]], [7, 5, 3]), hide, 2);
      ctx.restore();
    }
    // tail, body, neck and head in one long scaly line
    solid(ctx, outline([[-wag * 0.7 - 7, 46], [-wag * 0.7, 60], [-wag * 0.7 + 7, 46], [-wag * 0.7, 43]]), dusk, 2);
    solid(ctx, tube([[-wag * 0.7, 48], [wag * 0.6, 32], [0, 14], [0, 0], [0, -12], [tilt * 2, -22]], [2, 6, 15, 21, 16, 9]), hide, 7, 0.2);
    // ridge spines down the back
    for (let i = 0; i < 8; i++) {
      const yy = 38 - i * 5;
      const xx = i < 3 ? wag * 0.4 * (1 - i / 3) : 0;
      if (i > 3 && i < 7) continue; // the saddle sits here
      solid(ctx, outline([[xx - 2, yy + 2], [xx, yy - 5], [xx + 2, yy + 2]]), '#cbbb92', 0.9);
    }
    ctx.save();
    ctx.translate(tilt * 2, -24);
    ctx.rotate(tilt * 0.25);
    for (const d of [-1, 1]) {
      solid(ctx, tube([[d * 4, 1], [d * 9, 6], [d * 10, 14]], [3.6, 2.4, 0.8]), '#d8cba6', 1.2, 0.25);
      solid(ctx, outline([[d * 5, -1], [d * 11, 2], [d * 6, 5]]), dusk, 1);
    }
    solid(ctx, outline([[-6.4, 3], [-7.4, -4], [-5, -10], [-3.6, -17], [0, -19.6], [3.6, -17], [5, -10], [7.4, -4], [6.4, 3], [0, 6]]), hide, 4, 0.22);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -12);
    ctx.stroke();
    ctx.fillStyle = '#140608';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(d * 1.8, -16.6, 0.7, 1.2, d * 0.4, 0, Math.PI * 2);
      ctx.fill();
      eyeball(ctx, d * 5, -6, 1.7, '#ffc02a', true);
    }
    ctx.restore();
    // the rider, seen from behind and above
    solid(ctx, outline([[-7, -9], [7, -9], [8, 4], [0, 8], [-8, 4]]), fillOf(ctx, 'leather', 0, 0, 12, '#6a3f22'), 2);
    for (const d of [-1, 1]) {
      solid(ctx, tube([[d * 2, 0], [d * 8, 1], [d * 9, 7]], [5, 4, 3]), '#3b3f4c', 1.6);
      solid(ctx, tube([[d * 3.6, -6], [d * 6.4, -10], [d * 2.4, -15]], [3.6, 3, 2.2]), fillOf(ctx, 'cloth', 0, 0, 12, '#5a6b86'), 1.4);
    }
    solid(ctx, outline([[-5, -8], [5, -8], [4.4, 2], [-4.4, 2]]), fillOf(ctx, 'cloth', 0, 0, 12, '#5a6b86'), 2.4);
    ctx.fillStyle = '#9aa2ae';
    ctx.beginPath();
    ctx.arc(0, -8.6, 4.4, 0, Math.PI * 2);
    ctx.fill();
    sphere(ctx, 0, -8.6, 4.4, 0.8);
    ctx.scale(1 / s, 1 / s);
    if (me && this.stun > 0) {
      ctx.font = `${Math.round(14 * s)}px system-ui`;
      ctx.textAlign = 'center';
      write(ctx, '💫', 0, -42 * s);
    }
    ctx.restore();
    // name
    ctx.font = `bold ${Math.round(11 * Math.max(1, s * 0.9))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const label = me ? 'YOU' : name;
    write(ctx, label, x, y + 60 * s, undefined, 'stroke');
    ctx.fillStyle = me ? '#fff' : color;
    write(ctx, label, x, y + 60 * s);
  }

  /** A thin bar on the right: the flight from meadow to castle, a dot per dragon. */
  private drawRaceBar(cw: number, ch: number) {
    const ctx = this.ctx;
    const x = cw - 16,
      top = 110,
      bot = ch - 150;
    const hy = (y: number) => bot - (Math.max(0, Math.min(FINISH, y)) / FINISH) * (bot - top);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundRect(ctx, x - 4, top - 6, 8, bot - top + 12, 4);
    ctx.fill();
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    write(ctx, '🏰', x, top - 10);
    const dot = (y: number, color: string, big: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, hy(y), big ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = big ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.stroke();
    };
    for (const o of this.others.values()) if (o.seen && (o.status === 0 || o.status === 2)) dot(o.ty, o.color, false);
    dot(this.y, this.o.me.color, true);
  }
}

function drawGem(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, big: boolean) {
  gem(ctx, x, y, 12 * s, big ? '#a03be0' : '#1fa9d8');
}

function drawStorm(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ph: 0 | 1 | 2, now: number) {
  if (ph === 1) {
    // glowing: lightning is coming
    const a = 0.35 + 0.3 * Math.sin(now * 30);
    const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.6);
    g.addColorStop(0, `rgba(150,170,255,${a})`);
    g.addColorStop(1, 'rgba(150,170,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // a thunderhead, lit from inside when it's about to strike
  const wob = Math.sin(now * 2 + x) * r * 0.04;
  cloud(ctx, x, y + r * 0.35, r * 2.7, ph === 2 ? '#c6ccec' : '#6d7288', ph === 2 ? '#4c5172' : '#15161f', x);
  cloud(ctx, x - r * 0.3, y + r * 0.45 + wob, r * 1.7, ph === 2 ? '#9aa0c8' : '#4a4e60', '#0e0f16', x + 1);
  if (ph) glow(ctx, x + Math.sin(now * 9) * r * 0.4, y + r * 0.1, r * 0.9, '#aebcff', ph === 2 ? 1 : 0.35 + 0.35 * Math.sin(now * 31));
  ctx.strokeStyle = 'rgba(170,190,220,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const px = x + ((i * 37) % 100) / 50 * r - r;
    const py = y + r * 0.5 + ((now * 260 + i * 53) % (r * 1.2));
    ctx.moveTo(px, py);
    ctx.lineTo(px - 2, py + r * 0.22);
  }
  ctx.stroke();
}

/** The Storm King's crown, glowing eyes and mouth, and how much fight he has left (0 to 1). */
function drawKing(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, left: number, look: number, now: number) {
  for (const d of [-1, 1]) {
    const ex = x + d * r * 0.36,
      ey = y - r * 0.02;
    glow(ctx, ex, ey, r * 0.5, left < 0.4 ? '#ff5a3a' : '#9fc4ff', 0.9);
    solid(ctx, outline([[ex - d * r * 0.24, ey + r * 0.02], [ex, ey - r * 0.12], [ex + d * r * 0.24, ey - r * 0.16], [ex + d * r * 0.1, ey + r * 0.14], [ex - d * r * 0.1, ey + r * 0.14]]), '#e8f2ff', r * 0.05);
    ctx.fillStyle = '#0c1230';
    ctx.beginPath();
    ctx.arc(ex + look * r * 0.12, ey + r * 0.02, r * 0.07, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#070912';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.44, r * 0.32, r * (0.1 + 0.05 * Math.sin(now * 5)), 0, 0, 7);
  ctx.fill();
  const top = y - r * 0.5;
  const band = outline([[x - r * 0.5, top + r * 0.12], [x - r * 0.62, top - r * 0.42], [x - r * 0.28, top - r * 0.14], [x, top - r * 0.58], [x + r * 0.28, top - r * 0.14], [x + r * 0.62, top - r * 0.42], [x + r * 0.5, top + r * 0.12]]);
  solid(ctx, band, fillOf(ctx, 'metal', x, top, r, '#d9a02a'), r * 0.1, 0.4);
  for (const d of [-0.3, 0, 0.3]) gem(ctx, x + d * r, top, r * 0.09, d ? '#3f7fe0' : '#c0283a');
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - r, y - r * 1.4, r * 2, r * 0.13);
  ctx.fillStyle = '#d8402c';
  ctx.fillRect(x - r, y - r * 1.4, r * 2 * left, r * 0.13);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

function mix(a: string, b: string, t: number): string {
  const hex = (c: string) => {
    if (c.startsWith('#')) return parseInt(c.slice(1), 16);
    const m = c.match(/\d+/g)!.map(Number);
    return (m[0] << 16) | (m[1] << 8) | m[2];
  };
  const pa = hex(a),
    pb = hex(b);
  const ch = (sh: number) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
