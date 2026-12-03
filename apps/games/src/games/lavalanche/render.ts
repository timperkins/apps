// Draws the volcano scene on a canvas: sky, the volcano, lava rivers, the workers at its feet,
// blobs flying out of the crater, lava bombs and the "+5" numbers when you scoop.
import { WORKERS, type WorkerId } from './data';
import { fmt, type Game } from './game';

interface Blob { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; smoke: boolean }
interface Float { x: number; y: number; text: string; life: number; big: boolean }
export interface Bomb { x0: number; y0: number; x1: number; y1: number; t: number; dur: number }

// Where each worker type stands. x is across the ground (0..1); flying ones get a height.
const SPOTS: Record<WorkerId, { x: number; fly?: number }> = {
  salamander: { x: 0.12 }, bucket: { x: 0.27 }, pump: { x: 0.73 }, pipe: { x: 0.88 },
  golem: { x: 0.2 }, forge: { x: 0.8 }, dragon: { x: 0.5, fly: 0.3 }, engine: { x: 0.36 },
  drill: { x: 0.64 }, sun: { x: 0.86, fly: 0.13 },
};

const STAGE_SKY: [string, string][] = [
  ['#8fd0ff', '#ffe2b8'], ['#86b8e8', '#ffcc99'], ['#6f8fc7', '#ffb37a'], ['#545c9a', '#ff9a5a'],
  ['#3a3570', '#ff7a3a'], ['#2a1f4f', '#e8502a'], ['#1d1030', '#c0301a'], ['#12061c', '#ff3a0a'],
];

export class Scene {
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  dpr = 1;
  time = 0;
  blobs: Blob[] = [];
  floats: Float[] = [];
  bomb: Bomb | null = null;
  shake = 0;
  private spawn = 0;
  private stars: { x: number; y: number; r: number }[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 60; i++) this.stars.push({ x: Math.random(), y: Math.random() * 0.55, r: Math.random() * 1.4 + 0.3 });
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
  }

  get ground() { return this.h * 0.8; }
  /** The crater's middle. */
  crater(g: Game) {
    const grow = 1 + g.stage() * 0.04;
    const vh = Math.max(40, Math.min(this.h * 0.52 * grow, this.h * 0.72, this.ground - 120));
    return { x: this.w / 2, y: this.ground - vh, top: Math.min(this.w * 0.09, 70) * grow, base: Math.min(this.w * 0.42, 340) * grow };
  }
  /** Is (x, y) on the volcano? (used for the scoop splash, the whole scene scoops) */
  onVolcano(g: Game, x: number, y: number) {
    const c = this.crater(g);
    if (y < c.y - 20 || y > this.ground + 10) return false;
    const f = (y - c.y) / (this.ground - c.y);
    return Math.abs(x - c.x) < c.top + (c.base - c.top) * f;
  }

  addFloat(x: number, y: number, n: number, big = false) {
    this.floats.push({ x, y, text: '+' + fmt(n), life: 1.1, big });
    if (this.floats.length > 40) this.floats.shift();
  }
  addFloatText(x: number, y: number, text: string) {
    // a newer banner replaces an older one so they never pile up on top of each other
    this.floats = this.floats.filter((f) => !(f.big && f.text.startsWith('Your volcano') && text.startsWith('Your volcano')));
    this.floats.push({ x, y, text, life: 2, big: true });
  }
  splash(x: number, y: number, n = 6) {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const sp = 120 + Math.random() * 160;
      this.blobs.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2 + Math.random() * 4, life: 0.8, max: 0.8, smoke: false });
    }
  }
  burst(g: Game, n: number) {
    const c = this.crater(g);
    for (let i = 0; i < n; i++) this.shoot(c.x, c.y, 1.6);
    this.shake = Math.max(this.shake, 0.6);
  }
  private shoot(x: number, y: number, power = 1) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
    const sp = (180 + Math.random() * 220) * power;
    this.blobs.push({ x: x + (Math.random() - 0.5) * 30, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 3 + Math.random() * 5 * power, life: 2.2, max: 2.2, smoke: false });
  }

  bombPos(b: Bomb) {
    const t = b.t / b.dur;
    return { x: b.x0 + (b.x1 - b.x0) * t, y: b.y0 + (b.y1 - b.y0) * t - Math.sin(t * Math.PI) * this.h * 0.25 };
  }
  hitBomb(x: number, y: number) {
    if (!this.bomb) return false;
    const p = this.bombPos(this.bomb);
    return Math.hypot(p.x - x, p.y - y) < 38;
  }
  launchBomb() {
    const left = Math.random() < 0.5;
    this.bomb = {
      x0: left ? -40 : this.w + 40, x1: left ? this.w + 40 : -40,
      y0: this.h * (0.35 + Math.random() * 0.2), y1: this.h * (0.3 + Math.random() * 0.25),
      t: 0, dur: 9,
    };
  }

  update(g: Game, dt: number) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    // the crater spits blobs faster the more lava you make
    const lps = g.lps();
    const rate = lps <= 0 ? 0.3 : Math.min(30, 0.6 + Math.log10(1 + lps) * 2.2);
    this.spawn += dt * rate;
    const c = this.crater(g);
    while (this.spawn >= 1) {
      this.spawn--;
      this.shoot(c.x, c.y, 0.6 + Math.min(1.2, Math.log10(2 + lps) / 6));
      if (Math.random() < 0.6) this.blobs.push({ x: c.x + (Math.random() - 0.5) * c.top, y: c.y - 6, vx: (Math.random() - 0.5) * 20 + 14, vy: -30 - Math.random() * 30, r: 10 + Math.random() * 10, life: 4, max: 4, smoke: true });
    }
    if (this.blobs.length > 400) this.blobs.splice(0, this.blobs.length - 400);
    for (const b of this.blobs) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.smoke) { b.r += dt * 9; b.vx += dt * 4; } else b.vy += 420 * dt;
    }
    this.blobs = this.blobs.filter((b) => b.life > 0 && (b.smoke || b.y < this.ground + 20));
    for (const f of this.floats) { f.life -= dt; f.y -= dt * 60; }
    this.floats = this.floats.filter((f) => f.life > 0);
    if (this.bomb) {
      this.bomb.t += dt;
      if (this.bomb.t >= this.bomb.dur) this.bomb = null;
    }
  }

  draw(g: Game) {
    const { ctx, w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake * 10, (Math.random() - 0.5) * this.shake * 10);
    const stage = g.stage();
    const [skyTop, skyBot] = STAGE_SKY[Math.min(stage, STAGE_SKY.length - 1)];
    const sky = ctx.createLinearGradient(0, 0, 0, this.ground);
    sky.addColorStop(0, skyTop);
    sky.addColorStop(1, skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    if (stage >= 3) {
      ctx.fillStyle = '#fff8e0';
      ctx.globalAlpha = Math.min(1, (stage - 2) * 0.25);
      for (const s of this.stars) { ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }

    // far mountains
    ctx.fillStyle = 'rgba(40,24,40,.35)';
    ctx.beginPath();
    ctx.moveTo(0, this.ground);
    for (let i = 0; i <= 10; i++) ctx.lineTo((i / 10) * w, this.ground - h * (0.12 + 0.08 * Math.sin(i * 1.7 + 1)));
    ctx.lineTo(w, this.ground);
    ctx.fill();

    this.drawFlying(g, true);
    this.drawVolcano(g);

    // ground
    const gr = ctx.createLinearGradient(0, this.ground, 0, h);
    gr.addColorStop(0, '#3a2a24');
    gr.addColorStop(1, '#1a110d');
    ctx.fillStyle = gr;
    ctx.fillRect(-20, this.ground, w + 40, h - this.ground + 20);
    // lava pool across the ground, wider as you grow
    const pool = Math.min(1, 0.25 + stage * 0.11);
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath();
    ctx.ellipse(w / 2, this.ground + 6, (w / 2) * pool, 7, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffd04a';
    ctx.beginPath();
    ctx.ellipse(w / 2, this.ground + 5, (w / 2) * pool * 0.7, 3, 0, 0, 7);
    ctx.fill();

    this.drawWorkers(g);

    // blobs and smoke
    for (const b of this.blobs) {
      const a = b.life / b.max;
      if (b.smoke) {
        ctx.fillStyle = `rgba(60,50,55,${0.35 * a})`;
      } else {
        ctx.fillStyle = a > 0.5 ? '#ffcf3a' : '#ff5a1a';
      }
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, 7);
      ctx.fill();
    }

    this.drawFlying(g, false);
    if (this.bomb) this.drawBomb(this.bomb);

    if (g.s.frenzy > 0) {
      ctx.fillStyle = `rgba(255,120,20,${0.12 + 0.08 * Math.sin(this.time * 8)})`;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }

    // floating numbers
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.font = `900 ${f.big ? 26 : 19}px ui-rounded, system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#3a1004';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.big ? '#fff36b' : '#ffd9a0';
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawVolcano(g: Game) {
    const { ctx } = this;
    const c = this.crater(g);
    const G = this.ground;
    // body
    const body = ctx.createLinearGradient(c.x - c.base, 0, c.x + c.base, 0);
    body.addColorStop(0, '#4a3630');
    body.addColorStop(0.5, '#6e5046');
    body.addColorStop(1, '#3b2a25');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(c.x - c.base, G + 2);
    ctx.quadraticCurveTo(c.x - c.base * 0.45, G - (G - c.y) * 0.55, c.x - c.top, c.y);
    ctx.lineTo(c.x + c.top, c.y);
    ctx.quadraticCurveTo(c.x + c.base * 0.45, G - (G - c.y) * 0.55, c.x + c.base, G + 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2a1a16';
    ctx.lineWidth = 3;
    ctx.stroke();
    // rocky stripes
    ctx.strokeStyle = 'rgba(30,18,14,.35)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
      const y = c.y + ((G - c.y) * i) / 5;
      const half = c.top + (c.base - c.top) * Math.pow(i / 5, 0.8) * 0.85;
      ctx.beginPath();
      ctx.moveTo(c.x - half, y);
      ctx.quadraticCurveTo(c.x, y + 8, c.x + half * 0.6, y - 3);
      ctx.stroke();
    }
    // lava rivers: one more for every stage
    const rivers = Math.min(7, 1 + g.stage());
    for (let i = 0; i < rivers; i++) {
      const side = i % 2 ? 1 : -1;
      const off = (Math.floor(i / 2) + 0.4) * 0.28;
      const sx = c.x + side * c.top * Math.min(0.9, off);
      const ex = c.x + side * c.base * Math.min(0.92, 0.2 + off);
      const wob = Math.sin(this.time * 2 + i) * 4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#d8320a';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(sx, c.y + 2);
      ctx.bezierCurveTo(sx + side * 10 + wob, c.y + (G - c.y) * 0.35, ex - side * 30, G - (G - c.y) * 0.35, ex, G);
      ctx.stroke();
      ctx.strokeStyle = '#ff9a2a';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.setLineDash([6, 14]);
      ctx.lineDashOffset = -this.time * 40;
      ctx.strokeStyle = '#ffe36b';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // crater
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.top, 9, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffe36b';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.top * 0.6, 4 + Math.sin(this.time * 5) * 1.5, 0, 0, 7);
    ctx.fill();
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.top * 2.6);
    glow.addColorStop(0, 'rgba(255,170,60,.45)');
    glow.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.top * 2.6, 0, 7);
    ctx.fill();
  }

  /** Up to 6 of each worker stand (or fly) in their spot, with a ×N tag when there are more. */
  private drawWorkers(g: Game) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const size = Math.max(18, Math.min(30, this.w / 26));
    for (const wk of WORKERS) {
      const n = g.s.owned[wk.id];
      const spot = SPOTS[wk.id];
      if (!n || spot.fly !== undefined) continue;
      const show = Math.min(6, n);
      const baseX = spot.x * this.w;
      const row = ['salamander', 'bucket', 'pump', 'pipe'].includes(wk.id) ? 0 : 1;
      const y0 = this.ground + 18 + row * (size + 6);
      ctx.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      for (let i = 0; i < show; i++) {
        const x = baseX + (i - (show - 1) / 2) * size * 0.62;
        const bob = Math.abs(Math.sin(this.time * 4 + i * 1.3 + spot.x * 9)) * 4;
        ctx.fillText(wk.icon, x, y0 - bob);
      }
      if (n > show) this.tag(`×${fmt(n)}`, baseX, y0 + size * 0.55);
    }
  }

  private drawFlying(g: Game, behind: boolean) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (behind && g.s.owned.sun > 0) {
      const x = SPOTS.sun.x * this.w, y = (SPOTS.sun.fly ?? 0.1) * this.h + 20;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 70);
      glow.addColorStop(0, 'rgba(255,230,120,.8)');
      glow.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 70, 0, 7);
      ctx.fill();
      ctx.font = '44px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      ctx.fillText('☀️', x, y);
      if (g.s.owned.sun > 1) this.tag(`×${fmt(g.s.owned.sun)}`, x, y + 34);
    }
    if (!behind && g.s.owned.dragon > 0) {
      const n = Math.min(4, g.s.owned.dragon);
      const c = this.crater(g);
      ctx.font = '34px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      for (let i = 0; i < n; i++) {
        const a = this.time * 0.7 + (i * Math.PI * 2) / n;
        const x = c.x + Math.cos(a) * Math.min(this.w * 0.38, 260);
        const y = c.y - 30 + Math.sin(a * 2) * 26;
        ctx.save();
        ctx.translate(x, y);
        if (-Math.sin(a) < 0) ctx.scale(-1, 1);
        ctx.fillText('🐉', 0, 0);
        ctx.restore();
      }
      if (g.s.owned.dragon > 1) this.tag(`🐉×${fmt(g.s.owned.dragon)}`, c.x, c.y - 70);
    }
  }

  private tag(text: string, x: number, y: number) {
    const { ctx } = this;
    ctx.font = '800 12px ui-rounded, system-ui, sans-serif';
    const tw = ctx.measureText(text).width + 10;
    ctx.fillStyle = 'rgba(20,8,4,.75)';
    ctx.beginPath();
    ctx.roundRect(x - tw / 2, y - 8, tw, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText(text, x, y + 1);
  }

  private drawBomb(b: Bomb) {
    const { ctx } = this;
    const p = this.bombPos(b);
    const dir = b.x1 > b.x0 ? -1 : 1;
    // flame trail
    for (let i = 6; i > 0; i--) {
      ctx.fillStyle = `rgba(255,${120 + i * 15},40,${0.5 - i * 0.06})`;
      ctx.beginPath();
      ctx.arc(p.x + dir * i * 9, p.y + Math.sin(this.time * 20 + i) * 3, 16 - i * 1.6, 0, 7);
      ctx.fill();
    }
    const pulse = 1 + Math.sin(this.time * 10) * 0.08;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    ctx.rotate(this.time * 3);
    ctx.fillStyle = '#3a2420';
    ctx.strokeStyle = '#ffcf3a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, r = i % 2 ? 17 : 22;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.arc(-4, -3, 5, 0, 7);
    ctx.arc(6, 5, 3.5, 0, 7);
    ctx.fill();
    ctx.restore();
  }
}
