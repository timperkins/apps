import { write } from '../../../shared/icons';
import { sfx } from './audio';
import { COUNTDOWN, type Frame, type PlayerView, type SharkView, type Treasure } from './sim';
import { weather } from '../../../shared/levels';
import { BOAT, DIVE, H, JELLY_R, ROUND, jelliesAt, TREASURE, W, collide, inBoat, inKelp, type Reef } from './world';
import { blend, boulder, coin, eyeball, fillOf, finish, fishy, glow, outline, puff, shadow, solid, sphere, tube } from '../../../shared/real';

// One device's view of the game: moves your own diver, and draws the reef, the sharks,
// the treasure and everyone else from the frames it's given.

export interface Diver {
  id: number;
  name: string;
  color: string;
}

const SWIM = 168;
const DASH = 400;
const DASH_TIME = 0.28;
const DASH_COOLDOWN = 2;

// ---- input ----

const keys = new Set<string>();
addEventListener('keydown', e => {
  if (e.target instanceof HTMLInputElement) return;
  keys.add(e.code);
  if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') dashEdge = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let dashEdge = false;
/** Touch joystick: where the finger went down, and where it is now (screen px). */
let stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;

export function bindTouch(canvas: HTMLCanvasElement, dash: HTMLElement) {
  canvas.addEventListener('pointerdown', e => {
    if (stick) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    stick = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', e => {
    if (!stick || stick.id !== e.pointerId) return;
    stick.x = e.clientX;
    stick.y = e.clientY;
    // drag far and the stick follows your thumb
    const dx = stick.x - stick.ox,
      dy = stick.y - stick.oy,
      d = Math.hypot(dx, dy);
    if (d > 70) {
      stick.ox = stick.x - (dx / d) * 70;
      stick.oy = stick.y - (dy / d) * 70;
    }
  });
  const end = (e: PointerEvent) => {
    if (stick?.id === e.pointerId) stick = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  dash.addEventListener('pointerdown', e => {
    e.preventDefault();
    dashEdge = true;
    dash.classList.add('down');
  });
  const up = () => dash.classList.remove('down');
  dash.addEventListener('pointerup', up);
  dash.addEventListener('pointercancel', up);
  dash.addEventListener('contextmenu', e => e.preventDefault());
}

function inputDir(): [number, number] {
  let x = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  let y = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
  if (stick) {
    const dx = stick.x - stick.ox,
      dy = stick.y - stick.oy,
      d = Math.hypot(dx, dy);
    if (d > 6) {
      const m = Math.min(1, d / 50);
      x = (dx / d) * m;
      y = (dy / d) * m;
    }
  }
  const m = Math.hypot(x, y);
  return m > 1 ? [x / m, y / m] : [x, y];
}

// ---- the game ----

interface Fx {
  x: number;
  y: number;
  t: number;
  life: number;
  text?: string;
  color?: string;
  kind: 'text' | 'bubble' | 'spark';
  vx?: number;
  vy?: number;
}

interface Smooth {
  x: number;
  y: number;
  a: number;
}

export class Game {
  x = BOAT.x;
  y = BOAT.y;
  a = Math.PI / 2;
  private vx = 0;
  private vy = 0;
  private dashT = 0;
  dashCd = 0;
  private kick = 0;
  frame: Frame;
  private raf = 0;
  private last = 0;
  private ctx: CanvasRenderingContext2D;
  private fx: Fx[] = [];
  private shake = 0;
  private flash = 0;
  private prevMe: PlayerView | null = null;
  private smooth = new Map<string, Smooth>();
  private lastBeep = 99;
  private camX = BOAT.x;
  private camY = BOAT.y;
  private rockShapes: number[][];
  ended = false;

  constructor(
    private o: {
      canvas: HTMLCanvasElement;
      reef: Reef;
      me: Diver;
      divers: Map<number, Diver>;
      /** Moves the reef on by dt (host and solo) or returns the latest news (guests). */
      world: (dt: number, game: Game) => Frame;
      onEnd: () => void;
    },
  ) {
    this.ctx = o.canvas.getContext('2d')!;
    this.frame = o.world(0, this);
    this.rockShapes = o.reef.rocks.map((_, i) => Array.from({ length: 11 }, (_, j) => 0.86 + 0.14 * Math.sin(i * 7.3 + j * 2.1) * Math.cos(j * 1.7 + i)));
  }

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - this.last) / 1000);
      this.last = now;
      this.update(dt);
      this.draw(dt);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.raf);
  }

  setDivers(divers: Map<number, Diver>) {
    this.o.divers = divers;
  }

  get me(): PlayerView | undefined {
    return this.frame.players.find(p => p.id === this.o.me.id);
  }

  get hidden() {
    return inKelp(this.o.reef, this.x, this.y);
  }

  private update(dt: number) {
    const t = this.frame.t;
    const live = t >= 0 && t < ROUND;
    const bag = this.me?.bag ?? 0;
    // a full bag is heavy
    const speed = SWIM * Math.max(0.62, 1 - bag * 0.011);
    const [ix, iy] = live ? inputDir() : [0, 0];
    this.dashCd = Math.max(0, this.dashCd - dt);
    if (dashEdge && live && this.dashCd <= 0) {
      const m = Math.hypot(ix, iy);
      const dx = m > 0.1 ? ix / m : Math.cos(this.a),
        dy = m > 0.1 ? iy / m : Math.sin(this.a);
      this.vx = dx * DASH;
      this.vy = dy * DASH;
      this.dashT = DASH_TIME;
      this.dashCd = DASH_COOLDOWN;
      sfx.dash();
      for (let i = 0; i < 6; i++) this.bubble(this.x - dx * 14, this.y - dy * 14);
    }
    dashEdge = false;
    if (this.dashT > 0) this.dashT -= dt;
    else {
      // water: you glide a little
      const k = Math.min(1, dt * 5.5);
      this.vx += (ix * speed - this.vx) * k;
      this.vy += (iy * speed - this.vy) * k;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    collide(this.o.reef, this, 13);
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > 20) {
      const want = Math.atan2(this.vy, this.vx);
      let da = want - this.a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      this.a += da * Math.min(1, dt * 10);
    }
    this.kick += dt * (2 + sp / 25);
    if (Math.random() < dt * (0.8 + sp / 120)) this.bubble(this.x, this.y);

    const f = this.o.world(dt, this);
    this.frame = f;
    this.react(f);
  }

  /** Sounds and effects from what changed since the last frame. */
  private react(f: Frame) {
    const me = f.players.find(p => p.id === this.o.me.id);
    const prev = this.prevMe;
    if (me && prev) {
      if (me.bites > prev.bites) {
        // chomp: back to the boat
        this.text(this.x, this.y - 30, 'CHOMP!', '#ff4d4d', 1.4);
        this.x = BOAT.x;
        this.y = BOAT.y + 10;
        this.vx = this.vy = 0;
        this.dashT = 0;
        this.shake = 0.5;
        this.flash = 1;
        sfx.chomp();
        if (navigator.vibrate) navigator.vibrate(200);
      } else if (me.bag > prev.bag) {
        const gain = me.bag - prev.bag;
        sfx.pickup(gain);
        this.text(this.x, this.y - 30, `+${gain}`, gain >= 10 ? '#ffd23f' : '#fff3b0', 0.9);
        for (let i = 0; i < 8; i++) this.spark(this.x, this.y);
      }
      if (me.banked > prev.banked) {
        sfx.bank();
        this.text(BOAT.x, BOAT.y - 10, `+${me.banked - prev.banked} 💰`, '#ffd23f', 1.6);
      }
    }
    this.prevMe = me ? { ...me } : null;
    // countdown beeps
    const left = Math.ceil(-f.t);
    if (f.t < 0 && left !== this.lastBeep && left <= COUNTDOWN) sfx.beep(false);
    if (f.t >= 0 && this.lastBeep > 0) sfx.beep(true);
    this.lastBeep = f.t < 0 ? left : 0;
    if (f.t >= ROUND && !this.ended) {
      this.ended = true;
      this.o.onEnd();
    }
  }

  private bubble(x: number, y: number) {
    this.fx.push({ kind: 'bubble', x: x + (Math.random() - 0.5) * 8, y, t: 0, life: 1.2 + Math.random(), vx: (Math.random() - 0.5) * 10, vy: -30 - Math.random() * 30 });
  }
  private spark(x: number, y: number) {
    const a = Math.random() * Math.PI * 2,
      s = 60 + Math.random() * 80;
    this.fx.push({ kind: 'spark', x, y, t: 0, life: 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color: '#ffe066' });
  }
  private text(x: number, y: number, text: string, color: string, life: number) {
    this.fx.push({ kind: 'text', x, y, t: 0, life, text, color });
  }

  /** Smooths jumpy network positions toward where things really are. */
  private eased(key: string, x: number, y: number, a: number, dt: number): Smooth {
    let s = this.smooth.get(key);
    if (!s || Math.hypot(s.x - x, s.y - y) > 250) {
      s = { x, y, a };
      this.smooth.set(key, s);
    }
    const k = Math.min(1, dt * 14);
    s.x += (x - s.x) * k;
    s.y += (y - s.y) * k;
    let da = a - s.a;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    s.a += da * k;
    return s;
  }

  /** Place among everyone, by what's banked. */
  place(): number {
    const mine = this.me?.banked ?? 0;
    return 1 + this.frame.players.filter(p => p.banked > mine).length;
  }

  // ---- drawing ----

  private draw(dt: number) {
    const { canvas } = this.o;
    const ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = canvas.clientWidth,
      ch = canvas.clientHeight;
    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
    }
    const scale = Math.max(Math.min(cw, ch) / 560, cw / W, ch / H) * dpr;
    const vw = canvas.width / scale,
      vh = canvas.height / scale;
    // camera: follow you, a little ahead of where you're swimming
    const tx = this.x + this.vx * 0.25,
      ty = this.y + this.vy * 0.25;
    this.camX += (tx - this.camX) * Math.min(1, dt * 4);
    this.camY += (ty - this.camY) * Math.min(1, dt * 4);
    const cx = Math.max(vw / 2, Math.min(W - vw / 2, this.camX)),
      cy = Math.max(vh / 2 - 60, Math.min(H - vh / 2, this.camY));
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 14;
    const now = performance.now() / 1000;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#9fdcf0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, (vw / 2 - cx + (Math.random() - 0.5) * sh) * scale, (vh / 2 - cy + (Math.random() - 0.5) * sh) * scale);

    this.drawWater(now);
    this.drawBoat(now);
    for (const tr of this.frame.treasures) this.drawTreasure(tr, now);
    for (const r of this.o.reef.rocks.keys()) this.drawRock(r);

    // other divers (eased), then you
    for (const p of this.frame.players) {
      if (p.id === this.o.me.id) continue;
      const s = this.eased('p' + p.id, p.x, p.y, p.a, dt);
      const d = this.o.divers.get(p.id);
      this.drawDiver(s.x, s.y, s.a, d?.color ?? '#888', now + p.id, p.inv > 0, 1);
    }
    const me = this.me;
    this.drawDiver(this.x, this.y, this.a, this.o.me.color, this.kick, (me?.inv ?? 0) > 0, 1);

    const sharks = this.frame.sharks.map((s, i) => ({ ...s, ...this.eased('s' + i, s.x, s.y, s.a, dt) }));
    for (const [i, s] of sharks.entries()) this.drawShark(s, now + i * 1.7);

    for (const [i, [x, y]] of jelliesAt(this.o.reef, this.frame.t).entries()) this.drawJelly(x, y, now + i);

    for (const k of this.o.reef.kelp) this.drawKelp(k, now);
    // you can always see yourself, even in kelp
    if (this.hidden) {
      ctx.globalAlpha = 0.55;
      this.drawDiver(this.x, this.y, this.a, this.o.me.color, this.kick, false, 1);
      ctx.globalAlpha = 1;
    }

    // names and bags
    ctx.textAlign = 'center';
    ctx.font = 'bold 13px system-ui, sans-serif';
    for (const p of this.frame.players) {
      const mine = p.id === this.o.me.id;
      const s = mine ? { x: this.x, y: this.y } : this.smooth.get('p' + p.id);
      if (!s) continue;
      if (!mine && inKelp(this.o.reef, p.x, p.y)) continue;
      const label = (mine ? '' : (this.o.divers.get(p.id)?.name ?? '') + ' ') + (p.bag ? `🎒${p.bag}` : '');
      if (!label.trim()) continue;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,20,40,0.7)';
      write(ctx, label, s.x, s.y - 26, undefined, 'stroke');
      ctx.fillStyle = '#fff';
      write(ctx, label, s.x, s.y - 26);
    }

    this.drawFx(dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    finish(ctx, cw, ch, 'rgba(160,230,240,0.16)', 0.55);
    weather(ctx, cw, ch, now, DIVE.mood === 'storm' ? 'dusk' : DIVE.mood, 0, 0.7);
    if (DIVE.light) {
      // only your lamp lights up the deep
      const lx = ((this.x - cx) * scale) / dpr + cw / 2,
        ly = ((this.y - cy) * scale) / dpr + ch / 2,
        lr = (DIVE.light * scale) / dpr;
      const dark = ctx.createRadialGradient(lx, ly, lr * 0.35, lx, ly, lr);
      dark.addColorStop(0, 'rgba(1,8,18,0)');
      dark.addColorStop(1, 'rgba(1,8,18,0.86)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, cw, ch);
    }

    // screen space: danger glow, arrows to sharks and the boat, countdown
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const toScreen = (x: number, y: number) => [((x - cx) * scale) / dpr + cw / 2, ((y - cy) * scale) / dpr + ch / 2];
    let near = 1e9;
    for (const s of sharks) near = Math.min(near, Math.hypot(s.x - this.x, s.y - this.y));
    if (near < 230 && !this.hidden && !inBoat(this.x, this.y)) {
      const k = 1 - near / 230;
      const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(255,30,30,${0.45 * k})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }
    for (const s of sharks) {
      const [sx, sy] = toScreen(s.x, s.y);
      if (sx > -20 && sx < cw + 20 && sy > -20 && sy < ch + 20) continue;
      const d = Math.hypot(s.x - this.x, s.y - this.y);
      if (d > 750) continue;
      this.edgeArrow(sx, sy, cw, ch, s.mode ? '#ff3b3b' : 'rgba(255,255,255,0.75)', '🦈');
    }
    if ((me?.bag ?? 0) > 0) {
      const [bx, by] = toScreen(BOAT.x, BOAT.y);
      if (bx < 0 || bx > cw || by < 0 || by > ch) this.edgeArrow(bx, by, cw, ch, '#ffd23f', '⛵');
    }
    if (stick) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(stick.ox, stick.oy, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      const dx = stick.x - stick.ox,
        dy = stick.y - stick.oy,
        d = Math.hypot(dx, dy),
        m = Math.min(d, 50);
      ctx.arc(stick.ox + (d ? (dx / d) * m : 0), stick.oy + (d ? (dy / d) * m : 0), 22, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.frame.t < 0.8) {
      const n = Math.ceil(-this.frame.t);
      const label = this.frame.t < 0 ? String(n) : 'GO!';
      ctx.font = `900 ${Math.min(cw, ch) * 0.28}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#06325a';
      write(ctx, label, cw / 2, ch / 2, undefined, 'stroke');
      ctx.fillStyle = this.frame.t < 0 ? '#fff' : '#ffd23f';
      write(ctx, label, cw / 2, ch / 2);
      ctx.textBaseline = 'alphabetic';
      if (this.frame.t < 0) {
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillStyle = '#e6f7ff';
        write(ctx, 'Grab treasure, bring it to the boat ⛵', cw / 2, ch / 2 + Math.min(cw, ch) * 0.2);
      }
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(200,0,0,${this.flash * 0.5})`;
      ctx.fillRect(0, 0, cw, ch);
      this.flash = Math.max(0, this.flash - dt * 1.8);
    }
  }

  private edgeArrow(sx: number, sy: number, cw: number, ch: number, color: string, icon: string) {
    const ctx = this.ctx;
    const ang = Math.atan2(sy - ch / 2, sx - cw / 2);
    const pad = 34;
    const k = Math.min((cw / 2 - pad) / Math.abs(Math.cos(ang) || 1e-6), (ch / 2 - pad) / Math.abs(Math.sin(ang) || 1e-6));
    const ax = cw / 2 + Math.cos(ang) * k,
      ay = ch / 2 + Math.sin(ang) * k;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.fillStyle = 'rgba(0,20,40,0.55)';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    write(ctx, icon, 0, 1);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(20, -8);
    ctx.lineTo(20, 8);
    ctx.fill();
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
  }

  private drawWater(now: number) {
    const ctx = this.ctx;
    // the sandy bottom, seen through deepening water
    ctx.fillStyle = fillOf(ctx, 'sand', 0, 0, 300, '#9fc0b8');
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(62,170,190,0.5)');
    g.addColorStop(0.25, 'rgba(18,110,145,0.66)');
    g.addColorStop(0.7, 'rgba(8,62,98,0.8)');
    g.addColorStop(1, 'rgba(4,30,58,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const d of this.o.reef.deco) {
      const n = Math.floor(d.hue * 97);
      if (d.kind === 0) {
        for (let i = 0; i < 4; i++) boulder(ctx, d.x + Math.cos(i * 2.1 + n) * d.size * 1.4, d.y + Math.sin(i * 2.1 + n) * d.size, d.size * (0.2 + (i % 3) * 0.12), d.size * (0.16 + (i % 3) * 0.09), n + i, 'stone');
      } else if (d.kind === 1) {
        // branching coral swaying a little
        shadow(ctx, d.x + 6, d.y + 3, d.size * 0.8, d.size * 0.25, 0.6);
        const col = blend('#c2566e', '#d98a4a', d.hue);
        const grow = (x: number, y: number, a: number, len: number, w: number, deep: number) => {
          const ex = x + Math.cos(a) * len,
            ey = y + Math.sin(a) * len;
          ctx.strokeStyle = blend(col, deep ? '#ffe2d0' : '#30101c', deep ? deep * 0.16 : 0.25);
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          if (deep < 3) for (const q of [-0.45, 0.4]) grow(ex, ey, a + q + Math.sin(now + d.x) * 0.03, len * 0.72, w * 0.72, deep + 1);
        };
        ctx.lineCap = 'round';
        for (let i = 0; i < 3; i++) grow(d.x, d.y, -Math.PI / 2 + (i - 1) * 0.6, d.size * 0.38, d.size * 0.12, 0);
      } else if (d.kind === 2) {
        // brain coral with its maze of ridges
        const r = d.size * 0.6;
        shadow(ctx, d.x + 5, d.y + r * 0.5, r * 1.3, r * 0.8, 0.7);
        ctx.fillStyle = fillOf(ctx, 'leather', d.x, d.y, 60, blend('#8a6a9a', '#a59a5a', d.hue));
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(20,10,30,0.4)';
        ctx.lineWidth = 1.6;
        ctx.save();
        ctx.clip();
        for (let i = 0; i < 9; i++) {
          ctx.beginPath();
          for (let q = -r; q <= r; q += 3) ctx.lineTo(d.x + q, d.y - r + i * r * 0.26 + Math.sin(q * 0.5 + i * 2 + n) * 3);
          ctx.stroke();
        }
        ctx.restore();
        sphere(ctx, d.x, d.y, r, 0.25);
      } else {
        // starfish
        const p = new Path2D();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + d.hue,
            r = i % 2 ? d.size * 0.2 : d.size * 0.55;
          p.lineTo(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r);
        }
        p.closePath();
        shadow(ctx, d.x + 3, d.y + 4, d.size * 0.6, d.size * 0.5, 0.6);
        solid(ctx, p, fillOf(ctx, 'leather', d.x, d.y, 30, blend('#b8502e', '#c98f3a', d.hue)), d.size * 0.12, 0.2);
      }
    }
    // schools of small fish, just passing
    for (let i = 0; i < 26; i++) {
      const school = i % 3;
      const fx = W - ((now * (22 + school * 9) + school * 900 + (i * 47) % 190) % (W + 300)) + 100;
      const fy = H * (0.25 + school * 0.24) + ((i * 31) % 90) + Math.sin(now * 1.3 + i) * 8;
      ctx.globalAlpha = 0.6;
      fishy(ctx, fx, fy, 0.55 + (i % 4) * 0.08, ['#8fa9b8', '#c9a24a', '#5f8fa8'][school], Math.sin(now * 11 + i) * 2.5);
      ctx.globalAlpha = 1;
    }
    // sunlight rippling
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const x = ((i * 260 + now * 18) % (W + 400)) - 200;
      const gr = ctx.createLinearGradient(0, 0, 0, H * 0.8);
      gr.addColorStop(0, 'rgba(255,255,255,0.07)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 70, 0);
      ctx.lineTo(x + 240, H * 0.8);
      ctx.lineTo(x + 150, H * 0.8);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // light caught by the waves, dancing on the sand
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(190,240,250,0.07)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      for (let q = 0; q <= W; q += 34) ctx.lineTo(q, (i * H) / 26 + Math.sin(q * 0.021 + i * 1.7 + now * 0.7) * 24 + Math.sin(q * 0.047 - now * 0.9 + i) * 11);
      ctx.stroke();
    }
    ctx.restore();
    // the surface
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 14 + Math.sin(x / 70 + now * 2) * 5);
    ctx.lineTo(W, 0);
    ctx.fill();
  }

  private drawBoat(now: number) {
    const ctx = this.ctx;
    // the safe ring
    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -now * 20;
    ctx.strokeStyle = 'rgba(255,230,120,0.7)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(BOAT.x, BOAT.y, BOAT.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,230,120,0.08)';
    ctx.beginPath();
    ctx.arc(BOAT.x, BOAT.y, BOAT.r, 0, Math.PI * 2);
    ctx.fill();
    // hull, seen from above
    ctx.save();
    ctx.translate(BOAT.x, BOAT.y - 28 + Math.sin(now * 1.5) * 2);
    ctx.fillStyle = 'rgba(0,30,60,0.25)';
    ctx.beginPath();
    ctx.ellipse(6, 10, 78, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    const hull = new Path2D('M-75 0 Q-60 -28 0 -28 L50 -24 Q85 -10 92 0 Q85 10 50 24 L0 28 Q-60 28 -75 0 Z');
    solid(ctx, hull, fillOf(ctx, 'wood', 0, 0, 70, '#7c5636'), 9, 0.25);
    const deck = new Path2D('M-64 0 Q-52 -20 0 -20 L46 -17 Q74 -7 80 0 Q74 7 46 17 L0 20 Q-52 20 -64 0 Z');
    ctx.fillStyle = fillOf(ctx, 'wood', 0, 0, 46, '#b48a5c');
    ctx.fill(deck);
    ctx.save();
    ctx.clip(deck);
    ctx.strokeStyle = 'rgba(10,5,2,0.6)';
    ctx.lineWidth = 7;
    ctx.stroke(deck);
    ctx.lineWidth = 1;
    for (let y = -18; y <= 18; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-80, y);
      ctx.lineTo(90, y);
      ctx.stroke();
    }
    ctx.restore();
    // benches, a coil of rope and yesterday's haul
    for (const bx of [-34, 34]) solid(ctx, new Path2D(`M${bx - 5} -20 h10 v40 h-10 Z`), fillOf(ctx, 'wood', bx, 0, 34, '#93683f'), 2);
    ctx.strokeStyle = '#c9b184';
    ctx.lineWidth = 2;
    for (const r of [3, 5.5, 8]) {
      ctx.beginPath();
      ctx.arc(58, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 16; i++) coin(ctx, -8 + Math.cos(i * 2.4) * (i * 0.9), Math.sin(i * 2.4) * (i * 0.7), 4, i * 0.5);
    ctx.fillStyle = fillOf(ctx, 'wood', 0, 0, 30, '#5b3a1a');
    for (const lx of [-8, 5]) ctx.fillRect(lx, 26, 3, 24);
    for (let i = 0; i < 4; i++) ctx.fillRect(-8, 30 + i * 6, 16, 2.4);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,180,0.9)';
    ctx.textAlign = 'center';
    write(ctx, 'SAFE · BANK HERE', BOAT.x, BOAT.y + BOAT.r - 12);
  }

  private drawTreasure(tr: Treasure, now: number) {
    const ctx = this.ctx;
    const bob = Math.sin(now * 3 + tr.id) * 2;
    const x = tr.x,
      y = tr.y + bob;
    const r = TREASURE[tr.k].r;
    ctx.fillStyle = 'rgba(0,20,40,0.25)';
    ctx.beginPath();
    ctx.ellipse(x + 2, tr.y + r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // a glow so it stands out
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.2);
    g.addColorStop(0, tr.k === 1 ? 'rgba(255,220,255,0.35)' : 'rgba(255,230,90,0.35)');
    g.addColorStop(1, 'rgba(255,230,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (tr.k === 0) coin(ctx, x, y, r * 0.85, now * 1.6 + tr.id);
    else if (tr.k === 1) {
      // a pearl in its shell
      const shell = (dy: number, flip: number) => {
        const p = new Path2D();
        p.moveTo(x - r * 0.3, y + dy);
        for (let i = 0; i <= 8; i++) {
          const a = Math.PI + (i / 8) * Math.PI;
          const q = r * (i % 2 ? 1.08 : 1);
          p.lineTo(x + Math.cos(a) * q, y + dy + Math.sin(a) * q * flip);
        }
        p.closePath();
        solid(ctx, p, fillOf(ctx, 'leather', x, y, 40, flip > 0 ? '#d6a79a' : '#b98478'), r * 0.3, 0.3);
        ctx.strokeStyle = 'rgba(80,30,30,0.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let i = 1; i < 8; i++) {
          const a = Math.PI + (i / 8) * Math.PI;
          ctx.moveTo(x, y + dy);
          ctx.lineTo(x + Math.cos(a) * r, y + dy + Math.sin(a) * r * flip);
        }
        ctx.stroke();
      };
      shell(2, 0.95);
      shell(4, -0.6);
      ctx.fillStyle = '#ece6ee';
      ctx.beginPath();
      ctx.arc(x, y + 2, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, x, y + 2, r * 0.42, 0.9);
    } else {
      // an old iron-bound chest, lid up, full of gold
      const b = new Path2D();
      b.rect(x - r, y - r * 0.1, r * 2, r * 0.85);
      const lid = new Path2D(`M${x - r} ${y - r * 0.35} Q${x - r} ${y - r * 0.95} ${x} ${y - r * 0.95} Q${x + r} ${y - r * 0.95} ${x + r} ${y - r * 0.35} Z`);
      solid(ctx, lid, fillOf(ctx, 'wood', x, y, r * 2, '#5e3d20'), r * 0.2);
      for (let i = 0; i < 9; i++) coin(ctx, x - r * 0.75 + i * r * 0.19, y - r * (0.14 + (i % 3) * 0.1), r * 0.2, i);
      solid(ctx, b, fillOf(ctx, 'wood', x, y, r * 2, '#7c5230'), r * 0.2);
      ctx.fillStyle = fillOf(ctx, 'metal', x, y, r * 2, '#b08a48');
      ctx.fillRect(x - r, y - r * 0.12, r * 2, r * 0.14);
      for (const q of [-0.96, -0.09, 0.8]) ctx.fillRect(x + r * q, y - r * 0.1, r * 0.17, r * 0.85);
      ctx.fillRect(x - r * 0.16, y + r * 0.02, r * 0.32, r * 0.34);
      ctx.fillStyle = '#1a120a';
      ctx.fillRect(x - r * 0.04, y + r * 0.1, r * 0.08, r * 0.16);
    }
  }

  private drawRock(i: number) {
    const ctx = this.ctx;
    const c = this.o.reef.rocks[i],
      shape = this.rockShapes[i];
    shadow(ctx, c.x + 10, c.y + 14, c.r * 1.35, c.r * 1.25, 0.85);
    const pts = shape.map((m, j) => {
      const a = (j / shape.length) * Math.PI * 2;
      return [c.x + Math.cos(a) * c.r * 1.08 * m, c.y + Math.sin(a) * c.r * 1.08 * m] as [number, number];
    });
    const p = outline(pts);
    solid(ctx, p, fillOf(ctx, 'rock', c.x, c.y, 170, '#6f8288'), c.r * 0.42, 0.16);
    // weed and small corals clinging to it
    ctx.save();
    ctx.clip(p);
    for (let j = 0; j < 5; j++) {
      const a = i * 2.3 + j * 1.3;
      puff(ctx, c.x + Math.cos(a) * c.r * 0.7, c.y + Math.sin(a) * c.r * 0.7, c.r * 0.4, j % 2 ? '#3f6b3e' : '#5b5a30', 0.55);
    }
    ctx.restore();
    for (let j = 0; j < 5; j++) {
      const a = i * 2.3 + j * 1.9;
      const px = c.x + Math.cos(a) * c.r * 0.6,
        py = c.y + Math.sin(a) * c.r * 0.6,
        r = 3.5 + (j % 3) * 1.8;
      ctx.fillStyle = fillOf(ctx, 'leather', px, py, 18, j % 2 ? '#b8566e' : '#c98a48');
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      sphere(ctx, px, py, r, 0.3);
    }
  }

  private drawKelp(k: { x: number; y: number; r: number }, now: number) {
    const ctx = this.ctx;
    puff(ctx, k.x, k.y, k.r * 1.25, '#0a2a1c', 0.7);
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k.x;
      const rr = (0.35 + ((i * 37) % 10) / 15) * k.r * 0.95;
      const bx = k.x + Math.cos(a) * rr * 0.3,
        by = k.y + Math.sin(a) * rr * 0.3;
      const sway = Math.sin(now * 1.3 + i * 0.7) * 9;
      const ex = k.x + Math.cos(a + 0.4) * rr + sway,
        ey = k.y + Math.sin(a + 0.4) * rr + sway * 0.4;
      const mx = (bx + ex) / 2 + Math.cos(a - 0.8) * rr * 0.2,
        my = (by + ey) / 2 + Math.sin(a - 0.8) * rr * 0.2;
      const blade = tube([[bx, by], [mx, my], [ex, ey]], [6, 11, 2]);
      solid(ctx, blade, ['#4c5f24', '#6b7a2c', '#38522a'][i % 3], 3.5, 0.2);
      ctx.strokeStyle = 'rgba(210,210,120,0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.stroke();
    }
  }

  private drawDiver(x: number, y: number, a: number, color: string, kick: number, blink: boolean, alpha: number) {
    const ctx = this.ctx;
    if (blink && Math.floor(performance.now() / 120) % 2) return;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    ctx.rotate(a);
    shadow(ctx, 0, 9, 30, 14, 0.55);
    const f = Math.sin(kick * 3) * 0.35;
    const suit = fillOf(ctx, 'leather', 0, 0, 16, '#23272e');
    const trim = fillOf(ctx, 'cloth', 0, 0, 16, color);
    // long fins and legs, kicking in turn
    for (const side of [-1, 1]) {
      const q = side * 4 + f * side * 5;
      solid(ctx, tube([[-7, side * 3.4], [-17, side * 4.2 + f * 3], [-25, q]], [7, 5.4, 4]), suit, 2);
      solid(ctx, outline([[-24, q - 2.6], [-38, q - 5 + f * 6], [-40, q + f * 7], [-38, q + 5 + f * 6], [-24, q + 2.6]]), blend(color, '#101418', 0.35), 1.6);
    }
    for (const side of [-1, 1]) {
      solid(ctx, tube([[5, side * 7], [11, side * 13 + f * 3], [19, side * 9 + f * 5]], [5.4, 4.4, 3.2]), suit, 1.7);
      solid(ctx, tube([[19, side * 9 + f * 5], [22, side * 7.6 + f * 5]], [3.4, 3]), '#d9a47c', 1.2);
    }
    solid(ctx, outline([[-11, -5.4], [2, -9], [9, -6], [10, 0], [9, 6], [2, 9], [-11, 5.4]]), suit, 4, 0.2);
    solid(ctx, tube([[-7, -6.4], [5, -7.6]], [2.4, 2.4]), trim, 0.8);
    solid(ctx, tube([[-7, 6.4], [5, 7.6]], [2.4, 2.4]), trim, 0.8);
    // hair in the water, mask strap, tank and hose
    solid(ctx, outline([[8, -5.6], [15, -6], [18.6, 0], [15, 6], [8, 5.6], [6, 0]]), fillOf(ctx, 'fur', 0, 0, 14, '#4a3324'), 2.4);
    ctx.strokeStyle = '#101216';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12.4, -6);
    ctx.lineTo(12.4, 6);
    ctx.stroke();
    solid(ctx, outline([[16.6, -4.6], [20, -3.6], [20.6, 0], [20, 3.6], [16.6, 4.6]]), '#7fb8c8', 1.4, 0.5);
    solid(ctx, tube([[-11, 0], [3, 0]], [7.6, 7.6]), fillOf(ctx, 'metal', 0, 0, 30, '#c9b14a'), 2.6, 0.4);
    ctx.strokeStyle = '#15171b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.quadraticCurveTo(8, 9, 17, 5);
    ctx.stroke();
    ctx.restore();
  }

  private drawJelly(x: number, y: number, now: number) {
    const ctx = this.ctx;
    const beat = 1 + Math.sin(now * 2.6) * 0.1;
    ctx.save();
    ctx.translate(x, y);
    shadow(ctx, 10, 18, 30, 16, 0.5);
    glow(ctx, 0, 0, 58, '#ff7ad0', 0.4);
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ctx.strokeStyle = `rgba(255,190,232,${0.35 + (i % 3) * 0.15})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
      ctx.quadraticCurveTo(Math.cos(a + 0.4) * 26, Math.sin(a + 0.4) * 26, Math.cos(a + Math.sin(now * 2 + i) * 0.4) * 38, Math.sin(a + Math.sin(now * 2 + i) * 0.4) * 38);
      ctx.stroke();
    }
    const bell = ctx.createRadialGradient(-6, -7, 1, 0, 0, JELLY_R * beat);
    bell.addColorStop(0, 'rgba(255,240,250,0.95)');
    bell.addColorStop(0.45, 'rgba(240,130,200,0.7)');
    bell.addColorStop(0.85, 'rgba(180,70,160,0.6)');
    bell.addColorStop(1, 'rgba(255,190,235,0.25)');
    ctx.fillStyle = bell;
    ctx.beginPath();
    ctx.arc(0, 0, JELLY_R * beat, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,30,100,0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(Math.cos((i * Math.PI) / 2 + 0.4) * 8, Math.sin((i * Math.PI) / 2 + 0.4) * 8, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawShark(s: SharkView & Smooth, now: number) {
    const ctx = this.ctx;
    const swim = Math.sin(now * (s.mode === 2 ? 14 : s.mode ? 9 : 5));
    ctx.save();
    ctx.translate(s.x, s.y);
    if (s.big) ctx.scale(1.9, 1.9);
    shadow(ctx, 16, 24, 82, 34, 0.75);
    ctx.rotate(s.a);
    ctx.scale(1.3, 1.3);
    const hide = fillOf(ctx, 'leather', 0, 0, 14, '#66757f');
    const dark = blend('#55636d', '#0c1420', 0.15);
    // one long body, bending like a whip toward the tail
    const bend = swim * 7;
    for (const side of [-1, 1]) {
      solid(ctx, outline([[16, side * 9], [4, side * 24], [-12, side * 37], [-10, side * 28], [-4, side * 11]]), dark, 3);
      solid(ctx, outline([[-24, side * 5 + bend * 0.2], [-33, side * 14 + bend * 0.3], [-34, side * 5 + bend * 0.3]]), dark, 1.6);
    }
    const tx = -56,
      ty = bend;
    solid(ctx, outline([[tx + 9, ty * 0.8 - 2], [tx - 10, ty * 1.5 - 5], [tx - 22, ty * 2.1 - 3], [tx - 9, ty * 1.6 + 1], [tx - 15, ty * 1.8 + 5], [tx + 8, ty * 0.8 + 2]]), dark, 2);
    const body = tube([[tx, ty], [-38, bend * 0.45], [-16, -bend * 0.1], [8, 0], [27, 0], [42, 0]], [4, 11, 26, 34, 27, 11]);
    solid(ctx, body, hide, 10, 0.2);
    // sunlight along the back, gills, scars
    ctx.save();
    ctx.clip(body);
    puff(ctx, 14, -3, 26, '#a9bac4', 0.35);
    ctx.strokeStyle = 'rgba(8,14,20,0.6)';
    ctx.lineWidth = 1;
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(17 - i * 2.6, side * 17);
      ctx.quadraticCurveTo(19 - i * 2.6, side * 13, 17.6 - i * 2.6, side * 9.5);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(210,220,226,0.35)';
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(3, -5);
    ctx.moveTo(-5, -5);
    ctx.lineTo(4, -2.6);
    ctx.stroke();
    ctx.restore();
    // the fin that cuts the water, from above
    shadow(ctx, 2, 5, 17, 5, 0.6);
    solid(ctx, outline([[12, 0], [2, -2.6], [-14, -1.4 + swim], [-19, swim], [-14, 1.4 + swim], [2, 2.6]]), dark, 1.6, 0.35);
    ctx.fillStyle = '#0c1116';
    ctx.beginPath();
    ctx.ellipse(43, -2.6, 1.1, 0.7, 0, 0, Math.PI * 2);
    ctx.ellipse(43, 2.6, 1.1, 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [-1, 1]) {
      eyeball(ctx, 33, side * 9.6, 1.9, '#0b0d10');
      if (s.mode) glow(ctx, 33, side * 9.6, 8, '#ff2a20', 0.7);
    }
    // mouth: open wide when lunging
    if (s.mode === 2) {
      ctx.fillStyle = '#7a0f1a';
      ctx.beginPath();
      ctx.moveTo(46, 0);
      ctx.lineTo(28, -9);
      ctx.lineTo(28, 9);
      ctx.fill();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(30 + i * 4, -8 + i * 2);
        ctx.lineTo(32 + i * 4, -4 + i * 2);
        ctx.lineTo(34 + i * 4, -7 + i * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(30 + i * 4, 8 - i * 2);
        ctx.lineTo(32 + i * 4, 4 - i * 2);
        ctx.lineTo(34 + i * 4, 7 - i * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    if (s.mode === 1 || s.mode === 2) {
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff4040';
      ctx.fillText('!', s.x, s.y - 44);
    } else if (s.mode === 3) {
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText('chomp chomp', s.x, s.y - 40);
    }
  }

  private drawFx(dt: number) {
    const ctx = this.ctx;
    this.fx = this.fx.filter(f => (f.t += dt) < f.life);
    for (const f of this.fx) {
      const k = f.t / f.life;
      if (f.kind === 'bubble') {
        f.x += (f.vx ?? 0) * dt + Math.sin(f.t * 6) * 0.3;
        f.y += (f.vy ?? 0) * dt;
        const r = 2 + k * 3;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = 'rgba(225,245,250,0.7)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(f.x - r * 0.4, f.y - r * 0.4, r * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (f.kind === 'spark') {
        f.x += (f.vx ?? 0) * dt;
        f.y += (f.vy ?? 0) * dt;
        ctx.fillStyle = f.color ?? '#fff';
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 1 - k * k;
        ctx.font = '900 24px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(0,20,40,0.8)';
        const y = f.y - k * 40;
        write(ctx, f.text!, f.x, y, undefined, 'stroke');
        ctx.fillStyle = f.color ?? '#fff';
        write(ctx, f.text!, f.x, y);
        ctx.globalAlpha = 1;
      }
    }
  }
}
