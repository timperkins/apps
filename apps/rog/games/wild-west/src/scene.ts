import { sfx } from './audio';
import { DRAW_WINDOW, EARLY, GOLD_COUNTDOWN, GOLD_MS, ITEM_VALUE, MISSED, type DrawPlan, type Item } from './rules';
import { weather, type Mood } from '../../../shared/levels';
import { fillOf, glow, solid, outline } from '../../../shared/flat';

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

const SKIN = '#f1c27d';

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
    if (s?.kind !== 'gold') weather(c, this.w, this.h, performance.now() / 1000, this.mood, 0, 0.6);
    // water drops
    c.fillStyle = '#6fd3ff';
    for (const d of this.drops) {
      d.life -= dt;
      d.vy += 900 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      c.beginPath();
      c.arc(d.x, d.y, 3.2, 0, Math.PI * 2);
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
      c.strokeText(f.text, f.x, f.y - age * 50);
      c.fillStyle = f.color;
      c.fillText(f.text, f.x, f.y - age * 50);
    }
    c.globalAlpha = 1;
    this.floats = this.floats.filter(f => t - f.born < 1200);
    c.restore();
  }

  private drawDesert() {
    const { ctx: c, w, h } = this;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, '#ff9a4d');
    sky.addColorStop(1, '#ffd98a');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // sun
    c.fillStyle = '#fff2b0';
    c.beginPath();
    c.arc(w * 0.78, h * 0.16, Math.min(w, h) * 0.08, 0, Math.PI * 2);
    c.fill();
    // mesas
    c.fillStyle = '#c96a3c';
    c.beginPath();
    c.moveTo(0, h * 0.52);
    c.lineTo(w * 0.06, h * 0.4);
    c.lineTo(w * 0.24, h * 0.4);
    c.lineTo(w * 0.3, h * 0.52);
    c.moveTo(w * 0.62, h * 0.52);
    c.lineTo(w * 0.7, h * 0.43);
    c.lineTo(w * 0.94, h * 0.43);
    c.lineTo(w, h * 0.48);
    c.lineTo(w, h * 0.52);
    c.fill();
    // ground
    const g = c.createLinearGradient(0, h * 0.5, 0, h);
    g.addColorStop(0, '#e9b872');
    g.addColorStop(1, '#c98f4f');
    c.fillStyle = g;
    c.fillRect(0, h * 0.5, w, h * 0.5);
    this.cactus(w * 0.1, h * 0.64, Math.min(w, h) * 0.07);
    this.cactus(w * 0.9, h * 0.6, Math.min(w, h) * 0.055);
    // a little tumbleweed rolling by
    const tw = ((performance.now() / 22) % (w + 200)) - 100;
    c.strokeStyle = '#a57a45';
    c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(tw, h * 0.7 - Math.abs(Math.sin(performance.now() / 300)) * 14, 10 + i * 2, i, i + 4.5);
      c.stroke();
    }
  }

  private cactus(x: number, y: number, s: number) {
    const c = this.ctx;
    c.fillStyle = '#3f8f4a';
    const r = s * 0.22;
    const rr = (x0: number, y0: number, ww: number, hh: number) => {
      c.beginPath();
      c.roundRect(x0, y0, ww, hh, ww / 2);
      c.fill();
    };
    rr(x - r, y - s * 1.4, r * 2, s * 1.4);
    rr(x - s * 0.65, y - s * 1.0, r * 1.5, s * 0.55);
    rr(x - s * 0.65, y - s * 0.6, s * 0.6, r * 1.3);
    rr(x + s * 0.32, y - s * 1.2, r * 1.5, s * 0.6);
    rr(x + r * 0.5, y - s * 0.75, s * 0.45, r * 1.3);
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
      c.font = `${size * 1.4}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('🐄', w / 2, by + size * 1.6 * (1 - k));
      if (!this.cues.has('moo')) {
        this.cues.add('moo');
        sfx.moo();
      }
    }
    c.restore();
    // the fence
    c.fillStyle = '#8a5a2b';
    c.fillRect(w / 2 - size * 1.4, by + size * 0.62, size * 2.8, size * 0.16);
    c.fillRect(w / 2 - size * 1.4, by + size * 0.9, size * 2.8, size * 0.16);
    for (let i = -2; i <= 2; i++) c.fillRect(w / 2 + i * size * 0.65 - 6, by + size * 0.5, 12, size * 0.75);

    // the cowboys
    s.players.forEach((p, i) => {
      const pos = this.cowboyPos(i, s.players.length);
      const shot = s.shots.get(p.id);
      this.cowboy(pos.x, pos.y, pos.s, p.color, shot ? (shot.ms >= 0 ? 'aim' : 'wet') : t >= drawAt ? 'reach' : 'ready');
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.font = `700 ${Math.max(11, Math.min(15, pos.s * 0.32))}px system-ui, sans-serif`;
      c.fillStyle = p.id === this.myId ? '#fff' : 'rgba(60,30,10,0.9)';
      c.fillText(p.id === this.myId ? 'You' : p.name, pos.x, pos.y + pos.s * 0.95);
      if (shot) {
        const label = shot.ms >= 0 ? `${(shot.ms / 1000).toFixed(3)}s` : shot.ms === EARLY ? 'Too soon' : 'Missed';
        c.font = `800 ${Math.max(11, Math.min(16, pos.s * 0.34))}px system-ui, sans-serif`;
        c.fillStyle = shot.ms >= 0 ? '#1d5f8a' : '#a33';
        c.fillText(label, pos.x, pos.y + pos.s * 1.3);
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
      c.strokeText(word, w / 2, h * 0.14);
      c.fillStyle = col;
      c.fillText(word, w / 2, h * 0.14);
    }
    if (!mine && t < drawAt) {
      c.font = `700 15px system-ui, sans-serif`;
      c.fillStyle = 'rgba(60,30,10,0.85)';
      c.fillText('Tap when the bandit pops up. Not the cow!', w / 2, h * 0.14 + 46);
    }
  }

  private bandit(x: number, y: number, s: number) {
    const c = this.ctx;
    // the wooden board and post
    c.fillStyle = '#7a4a22';
    c.fillRect(x - 6, y, 12, s * 1.3);
    c.fillStyle = '#d9a066';
    c.strokeStyle = '#7a4a22';
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(x, y, s * 0.55, s * 0.62, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // face
    c.fillStyle = SKIN;
    c.beginPath();
    c.arc(x, y + s * 0.05, s * 0.38, 0, Math.PI * 2);
    c.fill();
    // mask
    c.fillStyle = '#222';
    c.beginPath();
    c.roundRect(x - s * 0.36, y - s * 0.08, s * 0.72, s * 0.16, s * 0.08);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(x - s * 0.15, y, s * 0.045, 0, Math.PI * 2);
    c.arc(x + s * 0.15, y, s * 0.045, 0, Math.PI * 2);
    c.fill();
    // bandana
    c.fillStyle = '#d23b3b';
    c.beginPath();
    c.moveTo(x - s * 0.36, y + s * 0.14);
    c.lineTo(x + s * 0.36, y + s * 0.14);
    c.lineTo(x, y + s * 0.48);
    c.fill();
    // hat
    c.fillStyle = '#3a2a1a';
    c.beginPath();
    c.ellipse(x, y - s * 0.28, s * 0.62, s * 0.1, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.roundRect(x - s * 0.3, y - s * 0.62, s * 0.6, s * 0.36, s * 0.1);
    c.fill();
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
    // legs
    c.fillStyle = '#3b4f80';
    c.fillRect(x - s * 0.28, y + s * 0.2, s * 0.22, s * 0.7);
    c.fillRect(x + s * 0.06, y + s * 0.2, s * 0.22, s * 0.7);
    // boots
    c.fillStyle = '#5a3418';
    c.fillRect(x - s * 0.34, y + s * 0.8, s * 0.3, s * 0.14);
    c.fillRect(x + s * 0.04, y + s * 0.8, s * 0.3, s * 0.14);
    // body
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x - s * 0.34, y - s * 0.5, s * 0.68, s * 0.78, s * 0.14);
    c.fill();
    // belt and holster
    c.fillStyle = '#5a3418';
    c.fillRect(x - s * 0.34, y + s * 0.12, s * 0.68, s * 0.1);
    // arms and the water pistol
    c.strokeStyle = color;
    c.lineCap = 'round';
    c.lineWidth = s * 0.16;
    const gunColor = '#ff8a1f';
    c.beginPath();
    c.moveTo(x - s * 0.34, y - s * 0.4);
    c.lineTo(x - s * 0.5, y + s * 0.05);
    c.stroke();
    if (pose === 'aim') {
      c.beginPath();
      c.moveTo(x + s * 0.3, y - s * 0.4);
      c.lineTo(x + s * 0.2, y - s * 0.95);
      c.stroke();
      c.fillStyle = gunColor;
      c.fillRect(x + s * 0.12, y - s * 1.2, s * 0.16, s * 0.3);
      c.fillStyle = '#2f8bd6';
      c.fillRect(x + s * 0.14, y - s * 1.0, s * 0.12, s * 0.14);
    } else {
      const up = pose === 'reach' ? 0.1 : 0;
      c.beginPath();
      c.moveTo(x + s * 0.34, y - s * 0.4);
      c.lineTo(x + s * 0.5, y + s * (0.05 - up));
      c.stroke();
      c.fillStyle = gunColor;
      c.fillRect(x + s * 0.42, y + s * (0.02 - up), s * 0.14, s * 0.26);
    }
    // head
    c.fillStyle = SKIN;
    c.beginPath();
    c.arc(x, y - s * 0.72, s * 0.24, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#2a1a10';
    c.beginPath();
    c.arc(x - s * 0.08, y - s * 0.74, s * 0.03, 0, Math.PI * 2);
    c.arc(x + s * 0.08, y - s * 0.74, s * 0.03, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#2a1a10';
    c.lineWidth = 2;
    c.beginPath();
    if (pose === 'wet') c.arc(x, y - s * 0.6, s * 0.07, Math.PI * 1.1, Math.PI * 1.9);
    else c.arc(x, y - s * 0.66, s * 0.08, Math.PI * 0.15, Math.PI * 0.85);
    c.stroke();
    // hat
    c.fillStyle = '#8a5a2b';
    c.beginPath();
    c.ellipse(x, y - s * 0.92, s * 0.46, s * 0.09, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.roundRect(x - s * 0.24, y - s * 1.2, s * 0.48, s * 0.3, s * 0.1);
    c.fill();
    c.fillStyle = color;
    c.fillRect(x - s * 0.24, y - s * 1.0, s * 0.48, s * 0.07);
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
          c.fillText('🐱', x, y);
        } else this.bottle(x, y, r * 1.15, it.kind === 'big', spin);
      } else if (it.kind === 'snake') {
        c.font = `${r * 1.8}px system-ui, sans-serif`;
        c.fillText('🐍', x, y);
      } else this.nugget(x, y, r, it.kind === 'big');
    });

    // top bar: your gold, the clock, the leaders
    c.fillStyle = 'rgba(40,20,10,0.55)';
    c.fillRect(0, 0, w, 84);
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#ffe066';
    c.font = '900 30px system-ui, sans-serif';
    c.fillText(`💰 ${s.gold}`, 14, 30);
    c.textAlign = 'right';
    c.fillStyle = '#fff';
    const left = Math.max(0, Math.ceil((GOLD_MS - Math.max(0, t)) / 1000));
    c.fillText(`⏱ ${left}`, w - 14, 30);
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
        c.fillText(label, x + 14, 66);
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
    c.fillStyle = '#a8743f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#956434';
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 137) % 100) / 100,
        ry = ((i * 61) % 100) / 100;
      c.beginPath();
      c.ellipse(rx * w, ry * h, 30 + (i % 4) * 12, 18 + (i % 3) * 8, i, 0, Math.PI * 2);
      c.fill();
    }
    const creek = c.createLinearGradient(0, 0, w, 0);
    creek.addColorStop(0, 'rgba(90,180,230,0.55)');
    creek.addColorStop(1, 'rgba(60,150,210,0.55)');
    c.fillStyle = creek;
    c.beginPath();
    c.moveTo(0, h * 0.42);
    for (let x = 0; x <= w; x += 20) c.lineTo(x, h * 0.42 + Math.sin(x / 60 + performance.now() / 700) * 10);
    for (let x = w; x >= 0; x -= 20) c.lineTo(x, h * 0.6 + Math.sin(x / 50 + performance.now() / 800) * 10);
    c.fill();
  }

  /** The rail the bottles are thrown from behind. */
  private fence() {
    const { ctx: c, w, h } = this;
    const y = h - 70;
    for (let x = 30; x < w; x += Math.max(110, w / 8)) {
      const post = new Path2D();
      post.roundRect(x, y - 34, 16, 110, 3);
      solid(c, post, fillOf('wood'));
    }
    for (const dy of [-18, 14]) {
      const rail = new Path2D();
      rail.rect(-10, y + dy, w + 20, 14);
      solid(c, rail, fillOf('wood'));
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
    solid(c, b, big ? '#e3a92c' : ['#3f7a4a', '#7a4a22', '#4f7f94'][Math.floor(Math.abs(x)) % 3], ((r * 0.34) * 0.4) * 0.4);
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
    c.strokeText(word, w / 2, h * 0.45);
    c.fillStyle = color;
    c.fillText(word, w / 2, h * 0.45);
  }

  private nugget(x: number, y: number, r: number, big: boolean) {
    const c = this.ctx;
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff7b0');
    g.addColorStop(0.5, '#ffcc33');
    g.addColorStop(1, '#c98a10');
    c.fillStyle = g;
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2,
        rr = r * (0.8 + ((i * 7) % 3) * 0.1);
      if (i === 0) c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath();
    c.fill();
    c.strokeStyle = '#8a5a08';
    c.lineWidth = 2;
    c.stroke();
    if (big) {
      const tw = (Math.sin(performance.now() / 120) + 1) / 2;
      c.fillStyle = `rgba(255,255,255,${0.5 + tw * 0.5})`;
      c.font = `${r * 0.8}px system-ui, sans-serif`;
      c.fillText('✨', x + r * 0.7, y - r * 0.7);
    }
  }

  destroy() {
    cancelAnimationFrame(this.raf);
  }
}
