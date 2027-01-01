import { write } from '../../../shared/icons';
import { sfx } from './audio';
import { DRAW_WINDOW, EARLY, GOLD_COUNTDOWN, GOLD_MS, ITEM_VALUE, MISSED, type DrawPlan, type Item } from './rules';
import { weather, type Mood } from '../../../shared/levels';
import { beast, boulder, clouds, fillOf, finish, glow, outline, person, shadow, snake, solid, tube } from '../../../shared/real';

// Everything on the canvas: the desert, the cowboys, the bandit cut-out, the gold field.

export interface Player {
  id: number;
  name: string;
  color: string;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface Float {
  x: number;
  y: number;
  text: string;
  color: string;
  born: number;
}

type DrawState = {
  kind: 'draw';
  plan: DrawPlan;
  players: Player[];
  /** id -> reaction ms (or EARLY / MISSED), and when the shot was seen here. */
  shots: Map<number, { ms: number; at: number }>;
  onShot: (ms: number) => void;
};

type GoldState = {
  kind: 'gold';
  /** Bottles thrown in the air instead of nuggets on the ground, and cats instead of snakes. */
  bottles: boolean;
  items: Item[];
  taken: Set<number>;
  gold: number;
  live: [id: number, gold: number][];
  players: Player[];
  onGold: (gold: number, done: boolean) => void;
  ended: boolean;
};

export class Stage {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private raf = 0;
  /** performance.now() when the current round started. */
  private t0 = 0;
  private state: DrawState | GoldState | null = null;
  private drops: Drop[] = [];
  private floats: Float[] = [];
  private shake = 0;
  myId = 0;
  mood: Mood = 'day';
  /** What the bandit cut-out looks like when it's soaked: 0 dry, 1 dripping. */
  private wet = 0;
  private cues = new Set<string>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    const fit = () => {
      this.dpr = Math.min(2, devicePixelRatio || 1);
      this.w = innerWidth;
      this.h = innerHeight;
      canvas.width = Math.round(this.w * this.dpr);
      canvas.height = Math.round(this.h * this.dpr);
    };
    fit();
    addEventListener('resize', fit);
    canvas.addEventListener('pointerdown', e => this.tap(e.clientX, e.clientY));
    addEventListener('keydown', e => {
      if (e.repeat || !this.state) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.tap(this.w / 2, this.h / 2);
      }
    });
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.frame();
    };
    this.raf = requestAnimationFrame(loop);
  }

  get now() {
    return performance.now() - this.t0;
  }

  /** Just the desert, behind the menus. */
  idle() {
    this.state = null;
  }

  startDraw(players: Player[], plan: DrawPlan, onShot: (ms: number) => void) {
    this.t0 = performance.now();
    this.state = { kind: 'draw', plan, players, shots: new Map(), onShot };
    this.wet = 0;
    this.drops = [];
    this.floats = [];
    this.cues.clear();
  }

  /** Someone's draw (yours included), to show their splash. */
  shot(id: number, ms: number) {
    const s = this.state;
    if (s?.kind !== 'draw' || s.shots.has(id)) return;
    s.shots.set(id, { ms, at: this.now });
    const p = this.cowboyPos(s.players.findIndex(p => p.id === id), s.players.length);
    if (ms >= 0) {
      sfx.squirt();
      this.squirt(p.x, p.y - p.s * 0.9, this.w / 2, this.banditY());
      setTimeout(() => {
        if (this.state !== s) return;
        sfx.splash();
        this.wet = Math.min(1, this.wet + 0.35);
        this.splash(this.w / 2, this.banditY(), 26);
      }, 260);
    } else if (ms === EARLY) {
      // too soon: the water goes straight up and comes down on them
      sfx.oops();
      this.squirt(p.x, p.y - p.s * 0.9, p.x + (Math.random() - 0.5) * 30, p.y - p.s * 2.6);
      setTimeout(() => this.state === s && this.splash(p.x, p.y - p.s * 1.1, 18), 300);
    }
  }

  startGold(players: Player[], items: Item[], onGold: (gold: number, done: boolean) => void, bottles = false) {
    this.t0 = performance.now();
    this.state = { kind: 'gold', bottles, items, taken: new Set(), gold: 0, live: [], players, onGold, ended: false };
    this.drops = [];
    this.floats = [];
    this.cues.clear();
  }

  setLive(live: [number, number][]) {
    if (this.state?.kind === 'gold') this.state.live = live;
  }

  /** Stops input for the round; the picture stays until the next one. */
  freeze() {
    if (this.state?.kind === 'gold') this.state.ended = true;
    if (this.state?.kind === 'draw') this.state.onShot = () => {};
  }

  // ---- input ----

  private tap(x: number, y: number) {
    const s = this.state;
    if (!s) return;
    if (s.kind === 'draw') {
      if (s.shots.has(this.myId)) return;
      const t = this.now;
      if (t < 300) return; // a tap left over from the menu
      if (t < s.plan.drawAt) {
        const cow = s.plan.fakeAt && t >= s.plan.fakeAt;
        this.say(cow ? 'You splashed the cow! 🐄' : 'Too soon! 💦', '#ffb3b3');
        if (cow) sfx.moo();
        s.onShot(EARLY);
        this.shot(this.myId, EARLY);
      } else if (t <= s.plan.drawAt + DRAW_WINDOW) {
        const ms = Math.round(t - s.plan.drawAt);
        s.onShot(ms);
        this.shot(this.myId, ms);
        this.shake = 6;
      }
    } else {
      if (s.ended) return;
      const t = this.now - GOLD_COUNTDOWN;
      if (t < 0 || t > GOLD_MS) return;
      const area = this.goldArea();
      let best = -1,
        bestD = Infinity;
      s.items.forEach((it, i) => {
        if (s.taken.has(i) || t < it.t || t > it.t + it.life) return;
        const ix = area.x + it.x * area.w,
          iy = this.itemY(it, t);
        const d = Math.hypot(ix - x, iy - y);
        const r = Math.max(36, this.itemSize(it) * 1.15);
        if (d < r && d < bestD) {
          best = i;
          bestD = d;
        }
      });
      if (best < 0) return;
      const it = s.items[best];
      s.taken.add(best);
      const v = ITEM_VALUE[it.kind];
      s.gold = Math.max(0, s.gold + v);
      const ix = area.x + it.x * area.w,
        iy = this.itemY(it, t);
      if (v > 0) {
        if (s.bottles) this.splash(ix, iy, 26);
        sfx.coin(it.kind === 'big');
        this.floats.push({ x: ix, y: iy, text: `+${v}`, color: '#ffe066', born: this.now });
      } else {
        if (!s.bottles) sfx.hiss();
        else sfx.moo();
        this.shake = 8;
        this.floats.push({ x: ix, y: iy, text: `${s.bottles ? 'Meow!' : 'Hiss!'} ${v}`, color: '#ff8a8a', born: this.now });
      }
      s.onGold(s.gold, false);
    }
  }

  // ---- layout ----

  private banditY() {
    return this.h * 0.36;
  }

  private cowboyPos(i: number, n: number) {
    const s = Math.min(this.w / (n + 1) / 1.5, this.h * 0.085, 54);
    const gap = this.w / (n + 1);
    return { x: gap * (i + 1), y: this.h * 0.76, s };
  }

  private goldArea() {
    const top = 96,
      bottom = 76;
    return { x: 20, y: top, w: this.w - 40, h: this.h - top - bottom };
  }

  /** Bottles fly up and come down again; gold stays put. */
  private itemY(it: Item, t: number) {
    const area = this.goldArea();
    const y = area.y + it.y * area.h;
    if (this.state?.kind !== 'gold' || !this.state.bottles) return y;
    const k = (t - it.t) / it.life;
    return area.y + area.h * (1.02 - (1 - it.y * 0.6) * 4 * k * (1 - k));
  }

  private itemSize(it: Item) {
    const base = Math.min(this.w, this.h) * 0.065;
    return it.kind === 'big' ? base * 1.45 : base;
  }

  // ---- effects ----

  private squirt(x0: number, y0: number, x1: number, y1: number) {
    for (let i = 0; i < 22; i++) {
      const k = i / 22;
      this.drops.push({
        x: x0,
        y: y0,
        vx: (x1 - x0) / 0.28 + (Math.random() - 0.5) * 40,
        vy: (y1 - y0) / 0.28 - 120 + (Math.random() - 0.5) * 40,
        life: 0.28 - k * 0.12,
      });
    }
  }

  private splash(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = 80 + Math.random() * 220;
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.5 + Math.random() * 0.4 });
    }
  }

  private say(text: string, color: string) {
    this.floats.push({ x: this.w / 2, y: this.h * 0.6, text, color, born: this.now });
  }

  // ---- drawing ----

  private last = performance.now();

  private frame() {
    const nowAbs = performance.now();
    const dt = Math.min(0.05, (nowAbs - this.last) / 1000);
    this.last = nowAbs;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.save();
    if (this.shake > 0) {
      c.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.shake = Math.max(0, this.shake - dt * 40);
    }
    const s = this.state;
    if (s?.kind === 'gold') this.drawGold(s);
    else {
      this.drawDesert();
      if (s?.kind === 'draw') this.drawDraw(s);
    }
    if (s?.kind !== 'gold') {
      finish(c, this.w, this.h, 'rgba(255,214,160,0.25)', 0.36);
      weather(c, this.w, this.h, performance.now() / 1000, this.mood, 0, 0.6);
    }
    // water drops
    for (const d of this.drops) {
      d.life -= dt;
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const a = Math.atan2(d.vy, d.vx);
      c.fillStyle = 'rgba(196,228,242,0.75)';
      c.beginPath();
      c.ellipse(d.x, d.y, 6, 2.6, a, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.beginPath();
      c.arc(d.x - 1, d.y - 1, 1, 0, Math.PI * 2);
      c.fill();
    }
    this.drops = this.drops.filter(d => d.life > 0);
    // floating words
    const t = this.now;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const f of this.floats) {
      const age = (t - f.born) / 1000;
      c.globalAlpha = Math.max(0, 1 - age / 1.2);
      c.font = `900 ${f.text.length > 4 ? 26 : 30}px system-ui, sans-serif`;
      c.lineWidth = 5;
      c.strokeStyle = 'rgba(40,20,10,0.8)';
      write(c, f.text, f.x, f.y - age * 50, undefined, 'stroke');
      c.fillStyle = f.color;
      write(c, f.text, f.x, f.y - age * 50);
    }
    c.globalAlpha = 1;
    this.floats = this.floats.filter(f => t - f.born < 1200);
    c.restore();
  }

  private drawDesert() {
    const { ctx: c, w, h } = this;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.55);
    sky.addColorStop(0, '#5d7f9e');
    sky.addColorStop(0.55, '#d9a878');
    sky.addColorStop(1, '#f5cf98');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sunX = w * 0.78,
      sunY = h * 0.2;
    glow(c, sunX, sunY, Math.min(w, h) * 0.55, '#ffd9a0', 0.75);
    glow(c, sunX, sunY, Math.min(w, h) * 0.1, '#fffbe6', 1);
    clouds(c, w, h * 0.55, performance.now() / 90000, '#ffe6c4', '#b98a72', 0.6, 4);
    // layered sandstone buttes, hazier the farther they are
    const base = h * 0.52;
    const butte = (x0: number, wide: number, tall: number, haze: number, seed: number) => {
      const p = new Path2D();
      p.moveTo(x0 - wide * 0.3, base);
      const n = 16;
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const j = Math.sin(i * 7.3 + seed) * tall * 0.03;
        p.lineTo(x0 + wide * k, base - tall * (k < 0.08 || k > 0.92 ? 0.55 : 1) + j);
      }
      p.lineTo(x0 + wide * 1.3, base);
      p.closePath();
      c.fillStyle = fillOf(c, 'rock', x0, base, 170, '#a5603c');
      c.fill(p);
      c.save();
      c.clip(p);
      // bands in the rock, scree at the foot, the side away from the sun
      for (let i = 0; i < 9; i++) {
        c.fillStyle = i % 2 ? 'rgba(70,26,12,0.22)' : 'rgba(255,214,170,0.14)';
        c.fillRect(x0 - wide, base - tall * (1 - i * 0.11), wide * 3, tall * 0.05);
      }
      const side = c.createLinearGradient(x0, 0, x0 + wide, 0);
      side.addColorStop(sunX > x0 + wide / 2 ? 0 : 1, 'rgba(30,10,20,0.55)');
      side.addColorStop(sunX > x0 + wide / 2 ? 1 : 0, 'rgba(255,200,140,0.18)');
      c.fillStyle = side;
      c.fillRect(x0 - wide, base - tall * 1.2, wide * 3, tall * 1.3);
      c.globalAlpha = haze;
      c.fillStyle = '#ecc79c';
      c.fillRect(x0 - wide, base - tall * 1.2, wide * 3, tall * 1.3);
      c.restore();
    };
    butte(w * 0.34, w * 0.2, h * 0.07, 0.62, 3);
    butte(w * 0.52, w * 0.07, h * 0.12, 0.55, 9);
    butte(w * 0.02, w * 0.22, h * 0.15, 0.25, 1);
    butte(w * 0.7, w * 0.26, h * 0.11, 0.32, 5);
    // the ground runs away into the distance
    c.fillStyle = fillOf(c, 'sand', 0, h * 0.5, 240, '#c99a66');
    c.fillRect(0, h * 0.5, w, h * 0.5);
    const g = c.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, 'rgba(240,206,158,0.85)');
    g.addColorStop(0.35, 'rgba(240,206,158,0.05)');
    g.addColorStop(1, 'rgba(60,30,14,0.45)');
    c.fillStyle = g;
    c.fillRect(0, h * 0.5, w, h * 0.5);
    for (let i = 0; i < 22; i++) {
      const k = ((i * 61) % 100) / 100;
      const q = Math.pow(((i * 37) % 100) / 100, 1.6);
      boulder(c, k * w, h * (0.535 + q * 0.44), 3 + q * 13, 2 + q * 8, i, 'sand');
    }
    this.cactus(w * 0.1, h * 0.64, Math.min(w, h) * 0.09);
    this.cactus(w * 0.9, h * 0.6, Math.min(w, h) * 0.07);
    // a little tumbleweed rolling by
    const tw = ((performance.now() / 22) % (w + 200)) - 100;
    const ty = h * 0.7 - Math.abs(Math.sin(performance.now() / 300)) * 14;
    shadow(c, tw, h * 0.7 + 15, 18, 5, 0.6);
    c.lineWidth = 0.9;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4 + tw / 16;
      c.strokeStyle = i % 3 ? '#7c5a34' : '#c09a62';
      c.beginPath();
      c.ellipse(tw + Math.cos(a) * 4, ty + Math.sin(a) * 4, 13 - (i % 4), 6 + (i % 5) * 1.6, a, 0, 5);
      c.stroke();
    }
  }

  private cactus(x: number, y: number, s: number) {
    const c = this.ctx;
    shadow(c, x + s * 0.4, y, s * 0.9, s * 0.13, 0.7);
    const flesh = fillOf(c, 'fur', x, y, s * 1.1, '#5f7d45');
    const arm = (pts: [number, number][], wide: number) => {
      const p = tube(pts.map(([a, b]) => [x + a * s, y + b * s]), pts.map(() => wide * s));
      solid(c, p, flesh, wide * s * 0.36, 0.16);
      c.save();
      c.clip(p);
      // ribs and spines
      for (let i = -2; i <= 2; i++) {
        c.strokeStyle = 'rgba(16,30,12,0.45)';
        c.lineWidth = Math.max(0.8, s * 0.018);
        c.beginPath();
        pts.forEach(([a, b], k) => (k ? c.lineTo(x + a * s + i * wide * s * 0.2, y + b * s) : c.moveTo(x + a * s + i * wide * s * 0.2, y + b * s)));
        c.stroke();
      }
      c.restore();
      c.strokeStyle = 'rgba(244,232,196,0.75)';
      c.lineWidth = 0.7;
      c.beginPath();
      const [a0, b0] = pts[pts.length - 2],
        [a1, b1] = pts[pts.length - 1];
      for (let i = 0; i < 26; i++) {
        const k = i / 26;
        const px = x + (a0 + (a1 - a0) * k) * s + (((i * 7) % 5) - 2) * wide * s * 0.22,
          py = y + (b0 + (b1 - b0) * k) * s;
        c.moveTo(px, py);
        c.lineTo(px + ((i % 3) - 1) * s * 0.05, py - s * 0.035);
      }
      c.stroke();
    };
    arm([[-0.1, -0.6], [-0.42, -0.62], [-0.5, -0.8], [-0.5, -1.12]], 0.2);
    arm([[0.1, -0.78], [0.38, -0.8], [0.46, -0.96], [0.46, -1.34]], 0.2);
    arm([[0, 0.02], [0, -0.7], [0, -1.55]], 0.34);
  }

  private drawDraw(s: DrawState) {
    const { ctx: c, w, h } = this;
    const t = this.now;
    const { drawAt, fakeAt } = s.plan;
    // fence the cut-out pops up from behind
    const by = this.banditY();
    const size = Math.min(w * 0.3, h * 0.17);
    const popped = t >= drawAt;
    const cow = fakeAt > 0 && t >= fakeAt && t < fakeAt + 1000;
    const rise = (start: number) => {
      const k = Math.min(1, (t - start) / 140);
      return 1 - Math.pow(1 - k, 3);
    };
    c.save();
    c.beginPath();
    c.rect(0, 0, w, by + size * 0.75);
    c.clip();
    if (popped) this.bandit(w / 2, by + size * 1.6 * (1 - rise(drawAt)), size);
    else if (cow) {
      const k = t < fakeAt + 800 ? rise(fakeAt) : 1 - (t - fakeAt - 800) / 200;
      beast(c, w / 2 - size * 0.15, by + size * 0.8 + size * 1.6 * (1 - k), size * 1.05, 'cow', '#e8e2d8', { patch: '#3a2a22' });
      if (!this.cues.has('moo')) {
        this.cues.add('moo');
        sfx.moo();
      }
    }
    c.restore();
    // the fence
    shadow(c, w / 2 + 6, by + size * 1.26, size * 1.6, size * 0.09, 0.7);
    const plank = (px: number, py: number, pw: number, ph: number, tilt = 0) => {
      c.save();
      c.translate(px, py);
      c.rotate(tilt);
      const p = new Path2D();
      p.rect(-pw / 2, -ph / 2, pw, ph);
      shadow(c, 3, ph * 0.5, pw * 0.5, ph * 0.5, 0.4);
      if (ph > pw) c.rotate(Math.PI / 2);
      const q = new Path2D();
      if (ph > pw) q.rect(-ph / 2, -pw / 2, ph, pw);
      else q.rect(-pw / 2, -ph / 2, pw, ph);
      solid(c, q, fillOf(c, 'wood', px, py, size * 0.9, '#9a7a58'), 3, 0.2);
      c.fillStyle = '#2b2420';
      if (pw > ph) for (const k of [-0.46, -0.23, 0, 0.23, 0.46]) c.fillRect(k * pw, -1.5, 3, 3);
      c.restore();
    };
    for (let i = -2; i <= 2; i++) plank(w / 2 + i * size * 0.65, by + size * 0.88, 14, size * 0.8, i * 0.012);
    plank(w / 2, by + size * 0.7, size * 2.8, size * 0.17, 0.008);
    plank(w / 2, by + size * 0.98, size * 2.8, size * 0.17, -0.01);

    // the cowboys
    s.players.forEach((p, i) => {
      const pos = this.cowboyPos(i, s.players.length);
      const shot = s.shots.get(p.id);
      this.cowboy(pos.x, pos.y, pos.s, p.color, shot ? (shot.ms >= 0 ? 'aim' : 'wet') : t >= drawAt ? 'reach' : 'ready');
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.font = `700 ${Math.max(11, Math.min(15, pos.s * 0.32))}px system-ui, sans-serif`;
      c.fillStyle = p.id === this.myId ? '#fff' : 'rgba(60,30,10,0.9)';
      write(c, p.id === this.myId ? 'You' : p.name, pos.x, pos.y + pos.s * 0.95);
      if (shot) {
        const label = shot.ms >= 0 ? `${(shot.ms / 1000).toFixed(3)}s` : shot.ms === EARLY ? 'Too soon' : 'Missed';
        c.font = `800 ${Math.max(11, Math.min(16, pos.s * 0.34))}px system-ui, sans-serif`;
        c.fillStyle = shot.ms >= 0 ? '#1d5f8a' : '#a33';
        write(c, label, pos.x, pos.y + pos.s * 1.3);
      }
    });

    // the big word
    let word = '',
      col = '#fff';
    const mine = s.shots.get(this.myId);
    if (t < 900) word = 'Ready…';
    else if (t < drawAt) word = 'Steady…';
    else if (t < drawAt + DRAW_WINDOW + 400 || !mine) {
      word = 'DRAW!';
      col = '#ffe14d';
      if (!this.cues.has('draw')) {
        this.cues.add('draw');
        sfx.draw();
      }
    }
    if (mine && mine.ms >= 0) {
      word = `${(mine.ms / 1000).toFixed(3)} s`;
      col = '#bdf0ff';
    } else if (mine && mine.ms === MISSED) word = 'Too slow!';
    if (word) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const big = word === 'DRAW!';
      const pulse = big ? 1 + Math.max(0, 0.25 - (t - drawAt) / 800) : 1;
      c.font = `900 ${Math.min(w * 0.16, 72) * pulse}px system-ui, sans-serif`;
      c.lineWidth = 8;
      c.strokeStyle = 'rgba(70,30,10,0.85)';
      write(c, word, w / 2, h * 0.14, undefined, 'stroke');
      c.fillStyle = col;
      write(c, word, w / 2, h * 0.14);
    }
    if (!mine && t < drawAt) {
      c.font = `700 15px system-ui, sans-serif`;
      c.fillStyle = 'rgba(60,30,10,0.85)';
      c.fillText('Tap when the bandit pops up. Not the cow!', w / 2, h * 0.14 + 46);
    }
  }

  private bandit(x: number, y: number, s: number) {
    const c = this.ctx;
    // a painted plywood cut-out on a post
    solid(c, new Path2D(`M${x - 7} ${y} h14 v${s * 1.3} h-14 Z`), fillOf(c, 'wood', x, y, 60), 3);
    c.save();
    c.beginPath();
    c.rect(x - s * 1.2, y - s * 1.3, s * 2.4, s * 1.95);
    c.clip();
    // white cut edge round the picture
    glow(c, x, y - s * 0.1, s * 1.1, '#fff3dc', 0.35);
    person(c, x, y + s * 2.5, s * 3.25, { shirt: '#4c3a30', pants: '#2c2622', skin: '#c08a62', hair: '#1c1410', hat: 'cowboy', hatColor: '#2b211b', mask: '#8f2626', head: 1.75 }, { face: 0, pose: 'aim' });
    c.restore();
    // soaked
    if (this.wet > 0) {
      c.fillStyle = `rgba(111,211,255,${0.25 + this.wet * 0.4})`;
      for (let i = 0; i < 6; i++) {
        const dx = (i - 2.5) * s * 0.16,
          dy = ((performance.now() / 6 + i * 37) % (s * 0.9)) - s * 0.2;
        c.beginPath();
        c.ellipse(x + dx, y + dy, 3, 6, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  /** A cowboy seen from the front, holding a water pistol. */
  private cowboy(x: number, y: number, s: number, color: string, pose: 'ready' | 'reach' | 'aim' | 'wet') {
    const c = this.ctx;
    shadow(c, x + s * 0.3, y + s * 0.92, s * 0.8, s * 0.13, 0.75);
    const hand = person(
      c,
      x,
      y + s * 0.92,
      s * 2.15,
      { shirt: color, pants: '#41506e', shoes: '#4a2c18', hat: 'cowboy', hatColor: '#7a5835', head: 1.45 },
      { face: 0, pose: pose === 'aim' ? 'aim' : 'walk', lean: pose === 'reach' ? 0.04 : 0 },
    );
    // the water pistol in the right hand, and a gun belt
    const u = (s * 2.15) / 100;
    c.save();
    c.translate(x + hand[0] * u, y + s * 0.92 + hand[1] * u);
    if (pose !== 'aim') c.rotate(Math.PI);
    solid(c, new Path2D(`M${-s * 0.05} ${s * 0.06} L${-s * 0.05} ${-s * 0.34} L${s * 0.05} ${-s * 0.34} L${s * 0.06} ${-s * 0.06} L${s * 0.17} ${-s * 0.02} L${s * 0.16} ${s * 0.08} Z`), '#c9651c', s * 0.03, 0.4);
    c.fillStyle = 'rgba(120,190,225,0.9)';
    c.beginPath();
    c.ellipse(s * 0.1, -s * 0.16, s * 0.06, s * 0.09, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
    solid(c, tube([[x - s * 0.27, y - s * 0.02], [x, y + s * 0.03], [x + s * 0.28, y + s * 0.02]], [s * 0.09, s * 0.09, s * 0.09]), fillOf(c, 'leather', x, y, s * 0.4, '#5a3418'), s * 0.03);
    c.fillStyle = '#cfa648';
    c.fillRect(x - s * 0.05, y - s * 0.02, s * 0.1, s * 0.09);
    if (pose === 'wet') {
      c.fillStyle = 'rgba(111,211,255,0.8)';
      for (let i = 0; i < 3; i++) {
        const dy = (performance.now() / 5 + i * 30) % (s * 0.9);
        c.beginPath();
        c.ellipse(x + (i - 1) * s * 0.2, y - s * 0.9 + dy, 2.5, 5, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  private drawGold(s: GoldState) {
    if (s.bottles) {
      this.drawDesert();
      finish(this.ctx, this.w, this.h, 'rgba(255,214,160,0.25)', 0.36);
      this.fence();
    } else this.drawCreek();
    const { ctx: c, w, h } = this;
    weather(c, w, h, performance.now() / 1000, this.mood, 0, 0.6);


    const t = this.now - GOLD_COUNTDOWN;
    const area = this.goldArea();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    s.items.forEach((it, i) => {
      if (s.taken.has(i) || t < it.t || t > it.t + it.life) return;
      const age = t - it.t,
        left = it.t + it.life - t;
      const k = Math.min(1, age / 120, left / 150);
      const x = area.x + it.x * area.w,
        y = this.itemY(it, t),
        r = this.itemSize(it) * k;
      if (s.bottles) {
        const spin = (age / it.life) * (i % 2 ? 7 : -7) + i;
        if (it.kind === 'snake') {
          c.font = `${Math.round(r * 2.3)}px system-ui, sans-serif`;
          write(c, '🐱', x, y);
        } else this.bottle(x, y, r * 1.15, it.kind === 'big', spin);
      } else if (it.kind === 'snake') {
        snake(c, x, y, r);
      } else this.nugget(x, y, r, it.kind === 'big');
    });

    // top bar: your gold, the clock, the leaders
    c.fillStyle = 'rgba(40,20,10,0.55)';
    c.fillRect(0, 0, w, 84);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#ffe066';
    c.font = '900 30px system-ui, sans-serif';
    write(c, `💰 ${s.gold}`, 14, 30);
    c.textAlign = 'right';
    c.fillStyle = '#fff';
    const left = Math.max(0, Math.ceil((GOLD_MS - Math.max(0, t)) / 1000));
    write(c, `⏱ ${left}`, w - 14, 30);
    if (s.live.length > 1) {
      c.textAlign = 'left';
      c.font = '700 13px system-ui, sans-serif';
      let x = 14;
      for (const [id, g] of s.live.slice(0, 8)) {
        const p = s.players.find(p => p.id === id);
        if (!p) continue;
        const label = `${id === this.myId ? 'You' : p.name} ${g}`;
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(x + 5, 66, 5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#fff';
        write(c, label, x + 14, 66);
        x += c.measureText(label).width + 28;
        if (x > w - 60) break;
      }
    }

    // countdown and the end
    c.textAlign = 'center';
    if (t < 600) {
      const word = t < 0 ? String(Math.ceil(-t / 1000)) : 'GO!';
      const cue = 'c' + word;
      if (!this.cues.has(cue)) {
        this.cues.add(cue);
        if (t < 0) sfx.tick();
        else sfx.draw();
      }
      if (t < 0) {
        c.font = '700 20px system-ui, sans-serif';
        c.fillStyle = '#fff';
        c.fillText(s.bottles ? "Tap the bottles. Don't splash the cats!" : 'Tap the gold. Leave the snakes alone!', w / 2, h * 0.32);
      }
      this.bigWord(word, '#ffe066');
    } else if (t >= GOLD_MS) {
      if (!s.ended) {
        s.ended = true;
        s.onGold(s.gold, true);
      }
      this.bigWord("Time's up!", '#fff');
    }
  }

  private drawCreek() {
    const { ctx: c, w, h } = this;
    // the creek bed
    c.fillStyle = fillOf(c, 'sand', 0, 0, 260, '#a5794e');
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      const rx = ((i * 137) % 101) / 101,
        ry = ((i * 61) % 97) / 97;
      const r = 5 + ((i * 29) % 17);
      boulder(c, rx * w, ry * h, r * 1.3, r, i, i % 3 ? 'stone' : 'rock');
    }
    // clear water running over the pebbles
    const now = performance.now();
    const creek = new Path2D();
    creek.moveTo(0, h * 0.42);
    for (let x = 0; x <= w + 20; x += 20) creek.lineTo(x, h * 0.42 + Math.sin(x / 60 + now / 700) * 6 + Math.sin(x / 140) * 14);
    for (let x = w + 20; x >= -20; x -= 20) creek.lineTo(x, h * 0.6 + Math.sin(x / 50 + now / 800) * 6 + Math.sin(x / 110) * 12);
    c.lineWidth = 16;
    c.strokeStyle = 'rgba(50,28,12,0.4)';
    c.stroke(creek);
    const deep = c.createLinearGradient(0, h * 0.4, 0, h * 0.62);
    deep.addColorStop(0, 'rgba(70,110,110,0.55)');
    deep.addColorStop(0.5, 'rgba(24,66,78,0.82)');
    deep.addColorStop(1, 'rgba(70,110,110,0.55)');
    c.fillStyle = deep;
    c.fill(creek);
    c.save();
    c.clip(creek);
    c.lineWidth = 1.4;
    for (let i = 0; i < 46; i++) {
      const px = ((i * 97 + now * (0.05 + (i % 5) * 0.012)) % (w + 120)) - 60,
        py = h * (0.41 + ((i * 41) % 100) / 510);
      c.strokeStyle = `rgba(230,246,250,${0.15 + (i % 4) * 0.1})`;
      c.beginPath();
      c.moveTo(px, py);
      c.quadraticCurveTo(px + 18, py - 4 + (i % 3) * 3, px + 40, py);
      c.stroke();
    }
    c.restore();
    c.lineWidth = 2;
    c.strokeStyle = 'rgba(244,250,250,0.45)';
    c.stroke(creek);
    finish(c, w, h, 'rgba(255,222,170,0.22)', 0.4);
  }

  /** The rail the bottles are thrown from behind. */
  private fence() {
    const { ctx: c, w, h } = this;
    const y = h - 70;
    for (let x = 30; x < w; x += Math.max(110, w / 8)) {
      const post = new Path2D();
      post.roundRect(x, y - 34, 16, 110, 3);
      solid(c, post, fillOf(c, 'wood', x, 0, 60), 5, 0.1);
    }
    for (const dy of [-18, 14]) {
      const rail = new Path2D();
      rail.rect(-10, y + dy, w + 20, 14);
      solid(c, rail, fillOf(c, 'wood', 0, dy * 3, 120), 5, 0.1);
    }
  }

  private bottle(x: number, y: number, r: number, big: boolean, spin: number) {
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    if (big) glow(c, 0, 0, r * 2, '#ffd060', 0.5);
    c.rotate(spin);
    const b = outline([[-r * 0.14, -r * 1.15], [r * 0.14, -r * 1.15], [r * 0.16, -r * 0.55], [r * 0.46, -r * 0.2], [r * 0.46, r * 0.95], [-r * 0.46, r * 0.95], [-r * 0.46, -r * 0.2], [-r * 0.16, -r * 0.55]]);
    c.globalAlpha = 0.92;
    solid(c, b, big ? fillOf(c, 'metal', 0, 0, 60, '#e3a92c') : ['#3f7a4a', '#7a4a22', '#4f7f94'][Math.floor(Math.abs(x)) % 3], r * 0.34, 0.7);
    c.globalAlpha = 1;
    c.fillStyle = '#e9dcc0';
    c.fillRect(-r * 0.46, r * 0.08, r * 0.92, r * 0.46);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.fillRect(-r * 0.32, -r * 0.1, r * 0.08, r * 0.95);
    c.restore();
  }

  private bigWord(word: string, color: string) {
    const { ctx: c, w, h } = this;
    c.font = `900 ${Math.min(w * 0.16, 76)}px system-ui, sans-serif`;
    c.lineWidth = 8;
    c.strokeStyle = 'rgba(70,30,10,0.85)';
    write(c, word, w / 2, h * 0.45, undefined, 'stroke');
    c.fillStyle = color;
    write(c, word, w / 2, h * 0.45);
  }

  private nugget(x: number, y: number, r: number, big: boolean) {
    const c = this.ctx;
    shadow(c, x + r * 0.2, y + r * 0.6, r * 1.1, r * 0.5, 0.75);
    if (big) glow(c, x, y, r * 2, '#ffd060', 0.5);
    const pts = Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2;
      const q = r * (0.78 + ((i * 7) % 4) * 0.09);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.86] as [number, number];
    });
    const lump = outline(pts);
    solid(c, lump, fillOf(c, 'rock', x, y, r * 2.4, '#ffbe2e'), r * 0.42, 0.45);
    c.save();
    c.clip(lump);
    for (let i = 0; i < 7; i++) glow(c, x + Math.cos(i * 2.4) * r * 0.5, y + Math.sin(i * 2.4) * r * 0.4, r * 0.24, '#fff3bf', 0.9);
    c.restore();
    const tw = Math.max(0, Math.sin(performance.now() / 260 + x));
    c.strokeStyle = `rgba(255,255,240,${tw})`;
    c.lineWidth = 1.6;
    c.beginPath();
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      c.moveTo(x - r * 0.35 - dx * r * 0.35, y - r * 0.4 - dy * r * 0.35);
      c.lineTo(x - r * 0.35 + dx * r * 0.35, y - r * 0.4 + dy * r * 0.35);
    }
    c.stroke();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }
}
