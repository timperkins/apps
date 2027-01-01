import { sfx } from './audio';
import { COUNTDOWN, type Frame, type PlayerView, type SharkView, type Treasure } from './sim';
import { weather } from '../../../shared/levels';
import { BOAT, DIVE, H, JELLY_R, ROUND, jelliesAt, TREASURE, W, collide, inBoat, inKelp, type Reef } from './world';
import { shadow, glow } from '../../../shared/flat';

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
      ctx.strokeText(label, s.x, s.y - 26);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, s.x, s.y - 26);
    }

    this.drawFx(dt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
      ctx.strokeText(label, cw / 2, ch / 2);
      ctx.fillStyle = this.frame.t < 0 ? '#fff' : '#ffd23f';
      ctx.fillText(label, cw / 2, ch / 2);
      ctx.textBaseline = 'alphabetic';
      if (this.frame.t < 0) {
        ctx.font = 'bold 18px system-ui, sans-serif';
        ctx.fillStyle = '#e6f7ff';
        ctx.fillText('Grab treasure, bring it to the boat ⛵', cw / 2, ch / 2 + Math.min(cw, ch) * 0.2);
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
    ctx.fillText(icon, 0, 1);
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
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#46c6e0');
    g.addColorStop(0.15, '#1f93bd');
    g.addColorStop(0.6, '#0f5f92');
    g.addColorStop(1, '#0a3866');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // sandy patches and coral
    for (const d of this.o.reef.deco) {
      if (d.kind === 0) {
        ctx.fillStyle = 'rgba(240,215,150,0.1)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, d.size * 2.6, d.size * 1.5, d.hue * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 1) {
        // fan coral
        ctx.strokeStyle = `hsl(${330 + d.hue * 50},75%,62%)`;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i - 2) * 0.35;
          ctx.beginPath();
          ctx.moveTo(d.x, d.y);
          ctx.lineTo(d.x + Math.cos(a) * d.size, d.y + Math.sin(a) * d.size);
          ctx.stroke();
        }
      } else if (d.kind === 2) {
        // brain coral
        ctx.fillStyle = `hsl(${270 + d.hue * 50},45%,55%)`;
        ctx.beginPath();
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2,
            r = d.size * (i % 2 ? 0.5 : 0.62);
          ctx.lineTo(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r);
        }
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * 0.35, 0.3, 4);
        ctx.stroke();
      } else {
        // starfish
        ctx.fillStyle = `hsl(${d.hue * 60},85%,60%)`;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + d.hue,
            r = i % 2 ? d.size * 0.22 : d.size * 0.55;
          ctx.lineTo(d.x + Math.cos(a) * r, d.y + Math.sin(a) * r);
        }
        ctx.fill();
      }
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
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.moveTo(-75, 0);
    ctx.quadraticCurveTo(-60, -28, 0, -28);
    ctx.lineTo(50, -24);
    ctx.quadraticCurveTo(85, -10, 92, 0);
    ctx.quadraticCurveTo(85, 10, 50, 24);
    ctx.lineTo(0, 28);
    ctx.quadraticCurveTo(-60, 28, -75, 0);
    ctx.fill();
    ctx.fillStyle = '#c28a4a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 2;
    for (let x = -45; x <= 45; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, -17);
      ctx.lineTo(x, 17);
      ctx.stroke();
    }
    // treasure pile and ladder
    ctx.font = '22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('💰', -20, 0);
    ctx.fillText('⚓', 30, 0);
    ctx.fillStyle = '#5b3a1a';
    ctx.fillRect(-8, 26, 16, 22);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,240,180,0.9)';
    ctx.textAlign = 'center';
    ctx.fillText('SAFE · BANK HERE', BOAT.x, BOAT.y + BOAT.r - 12);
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
    if (tr.k === 0) {
      ctx.fillStyle = '#f2b705';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(x - 1, y - 1, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d18f00';
      ctx.font = `bold ${r}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', x - 1, y);
      ctx.textBaseline = 'alphabetic';
    } else if (tr.k === 1) {
      ctx.fillStyle = '#ff8fb3';
      ctx.beginPath();
      ctx.arc(x, y + 3, r, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#ffc2d6';
      ctx.beginPath();
      ctx.arc(x, y + 3, r, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x, y + 1, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(180,200,255,0.8)';
      ctx.beginPath();
      ctx.arc(x - 2, y - 1, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a4a1e';
      ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 1.3);
      ctx.fillStyle = '#a0662d';
      ctx.fillRect(x - r, y - r * 0.6, r * 2, r * 0.45);
      ctx.fillStyle = '#f2c230';
      ctx.fillRect(x - r, y - r * 0.2, r * 2, 3);
      ctx.fillRect(x - 3, y - r * 0.3, 6, 8);
      ctx.fillRect(x - r, y - r * 0.6, 3, r * 1.3);
      ctx.fillRect(x + r - 3, y - r * 0.6, 3, r * 1.3);
      if (Math.sin(now * 4 + tr.id) > 0.85) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x + r * 0.5, y - r * 0.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawRock(i: number) {
    const ctx = this.ctx;
    const c = this.o.reef.rocks[i],
      shape = this.rockShapes[i];
    const path = (rr: number, dx = 0, dy = 0) => {
      ctx.beginPath();
      shape.forEach((m, j) => {
        const a = (j / shape.length) * Math.PI * 2;
        ctx.lineTo(c.x + dx + Math.cos(a) * rr * m, c.y + dy + Math.sin(a) * rr * m);
      });
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(0,20,40,0.35)';
    path(c.r * 1.05, 8, 10);
    ctx.fill();
    ctx.fillStyle = '#5d6b78';
    path(c.r * 1.08);
    ctx.fill();
    ctx.fillStyle = '#7d8c99';
    path(c.r * 0.82, -c.r * 0.12, -c.r * 0.14);
    ctx.fill();
    ctx.fillStyle = '#9aaab6';
    path(c.r * 0.4, -c.r * 0.3, -c.r * 0.32);
    ctx.fill();
    // a bit of coral growing on it
    ctx.fillStyle = i % 2 ? '#ff7aa8' : '#ffa94d';
    for (let j = 0; j < 3; j++) {
      const a = i * 2.3 + j * 1.9;
      ctx.beginPath();
      ctx.arc(c.x + Math.cos(a) * c.r * 0.6, c.y + Math.sin(a) * c.r * 0.6, 4 + j * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawKelp(k: { x: number; y: number; r: number }, now: number) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(20,90,50,0.45)';
    ctx.beginPath();
    ctx.arc(k.x, k.y, k.r, 0, Math.PI * 2);
    ctx.fill();
    const n = 16;
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + k.x;
      const rr = (0.25 + ((i * 37) % 10) / 14) * k.r * 0.85;
      const bx = k.x + Math.cos(a) * rr * 0.5,
        by = k.y + Math.sin(a) * rr * 0.5;
      const sway = Math.sin(now * 1.6 + i) * 10;
      ctx.strokeStyle = i % 3 ? 'rgba(60,170,80,0.92)' : 'rgba(110,200,90,0.92)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + Math.cos(a) * rr * 0.6 + sway, by + Math.sin(a) * rr * 0.6, bx + Math.cos(a + 0.4) * rr + sway, by + Math.sin(a + 0.4) * rr);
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
    // flippers
    const f = Math.sin(kick * 3) * 0.35;
    ctx.fillStyle = '#1b2a3a';
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(-14, side * 4);
      ctx.rotate(side * f + side * 0.15);
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(-14, -6);
      ctx.lineTo(-14, 6);
      ctx.lineTo(0, 3);
      ctx.fill();
      ctx.restore();
    }
    // body
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // arms
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -7);
    ctx.lineTo(13, -11 - f * 4);
    ctx.moveTo(4, 7);
    ctx.lineTo(13, 11 + f * 4);
    ctx.stroke();
    // air tank
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(-12, -4, 14, 8);
    ctx.fillStyle = '#90a4ae';
    ctx.fillRect(-12, -4, 14, 2);
    // head and mask
    ctx.fillStyle = '#f1c27d';
    ctx.beginPath();
    ctx.arc(11, 0, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(13, -5, 4, 10);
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
    // shadow
    ctx.fillStyle = 'rgba(0,20,40,0.3)';
    ctx.beginPath();
    ctx.ellipse(10, 14, 64, 22, s.a, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(s.a);
    ctx.scale(1.3, 1.3);
    const body = s.mode ? '#6f8394' : '#7f93a3';
    // tail
    ctx.save();
    ctx.translate(-40, 0);
    ctx.rotate(swim * 0.35);
    ctx.fillStyle = '#5f7384';
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(-22, -18);
    ctx.lineTo(-14, 0);
    ctx.lineTo(-22, 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // pectoral fins
    ctx.fillStyle = '#5f7384';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(10, side * 10);
      ctx.lineTo(-10, side * 32);
      ctx.lineTo(-4, side * 10);
      ctx.fill();
    }
    // body: wide at the shoulders, thin at the tail, bending as it swims
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(44, 0);
    ctx.quadraticCurveTo(38, -14, 10, -16);
    ctx.quadraticCurveTo(-20, -14 + swim * 3, -42, -4 + swim * 5);
    ctx.lineTo(-42, 4 + swim * 5);
    ctx.quadraticCurveTo(-20, 14 + swim * 3, 10, 16);
    ctx.quadraticCurveTo(38, 14, 44, 0);
    ctx.fill();
    // lighter belly stripe and dorsal fin
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.ellipse(8, 0, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4e6172';
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-14, -3 + swim * 2);
    ctx.lineTo(-14, 3 + swim * 2);
    ctx.fill();
    // eyes
    ctx.fillStyle = s.mode ? '#ff3030' : '#111';
    ctx.beginPath();
    ctx.arc(30, -9, 2.6, 0, Math.PI * 2);
    ctx.arc(30, 9, 2.6, 0, Math.PI * 2);
    ctx.fill();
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
        ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - k)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 2 + k * 3, 0, Math.PI * 2);
        ctx.stroke();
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
        ctx.strokeText(f.text!, f.x, y);
        ctx.fillStyle = f.color ?? '#fff';
        ctx.fillText(f.text!, f.x, y);
        ctx.globalAlpha = 1;
      }
    }
  }
}
