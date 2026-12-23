// Coin Flip's sparkles: snow and mist for an ice coin, flames for a burning one, shards and smoke when a streak ends.
import type { Mood } from './streak';

interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; kind: 'flame' | 'snow' | 'shard' | 'smoke' | 'spark'; color: string; spin: number }

export class Sparkles {
  private ctx: CanvasRenderingContext2D;
  private bits: Bit[] = [];
  private raf = 0;
  private last = performance.now();
  private owed = 0;
  mood: Mood = 'plain';

  constructor(private cv: HTMLCanvasElement, private coin: HTMLElement) {
    this.ctx = cv.getContext('2d')!;
    const loop = (now: number) => { this.raf = requestAnimationFrame(loop); this.frame(Math.min(0.05, (now - this.last) / 1000)); this.last = now; };
    this.raf = requestAnimationFrame(loop);
  }
  stop() { cancelAnimationFrame(this.raf); }

  private spot() {
    const a = this.cv.getBoundingClientRect(), b = this.coin.getBoundingClientRect();
    return { x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, r: b.width / 2 };
  }
  private add(b: Partial<Bit> & { x: number; y: number; kind: Bit['kind'] }) {
    if (this.bits.length > 420) return;
    const life = b.life ?? 1;
    this.bits.push({ vx: 0, vy: 0, size: 6, color: '#fff', spin: Math.random() * 6, ...b, life, max: life });
  }
  /** Ice breaks into shards, fire goes out in a puff, and the surprise bursts into every color. */
  burst(kind: 'shard' | 'smoke' | 'spark', n: number) {
    const c = this.spot();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * (kind === 'smoke' ? 60 : 320);
      this.add({
        x: c.x + Math.cos(a) * c.r * 0.6, y: c.y + Math.sin(a) * c.r * 0.6, kind, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (kind === 'smoke' ? 60 : 120),
        life: 0.8 + Math.random() * 0.9, size: kind === 'smoke' ? 18 + Math.random() * 16 : 6 + Math.random() * 12,
        color: kind === 'shard' ? ['#e6fbff', '#9fe8ff', '#5cc8f2'][i % 3] : kind === 'smoke' ? '#cfcfcf' : `hsl(${(i * 47) % 360} 95% 62%)`,
      });
    }
  }

  private frame(dt: number) {
    const { cv, ctx } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (this.mood === 'plain' && !this.bits.length) return;
    this.owed += dt * (this.mood === 'fire' ? 200 : this.mood === 'rainbow' ? 90 : this.mood === 'ice' ? 22 : 0);
    if (this.owed >= 1) {
      const c = this.spot();
      for (; this.owed >= 1; this.owed--) {
        const a = Math.random() * Math.PI * 2;
        if (this.mood === 'ice') this.add({ kind: 'snow', x: c.x + (Math.random() - 0.5) * c.r * 2.6, y: c.y - c.r * (0.4 + Math.random()), vx: (Math.random() - 0.5) * 20, vy: 30 + Math.random() * 40, life: 2, size: 2 + Math.random() * 4 });
        else this.add({
          kind: 'flame', x: c.x + Math.cos(a) * c.r * 0.92, y: c.y + Math.sin(a) * c.r * 0.92, vx: (Math.random() - 0.5) * 40, vy: -90 - Math.random() * 130,
          life: 0.45 + Math.random() * 0.4, size: c.r * (0.1 + Math.random() * 0.13), color: this.mood === 'rainbow' ? `hsl(${Math.random() * 360} 95% 60%)` : ['#ff3d00', '#ff7a1a', '#ffc21a'][Math.floor(Math.random() * 3)],
        });
      }
    }
    for (const b of this.bits) {
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.spin += dt * 5;
      if (b.kind === 'shard' || b.kind === 'spark') b.vy += 620 * dt;
      const k = Math.max(0, b.life / b.max);
      ctx.fillStyle = b.color;
      if (b.kind === 'flame') {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k * 0.55;
        ctx.beginPath(); ctx.ellipse(b.x, b.y, b.size * k * 0.7, b.size * (0.5 + k * 0.7), 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (b.kind === 'smoke') {
        ctx.globalAlpha = k * 0.35; ctx.beginPath(); ctx.arc(b.x, b.y, b.size * (1.6 - k * 0.6), 0, Math.PI * 2); ctx.fill();
      } else if (b.kind === 'snow') {
        ctx.globalAlpha = Math.min(1, k * 2) * 0.9; ctx.beginPath(); ctx.arc(b.x + Math.sin(b.spin) * 5, b.y, b.size, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.globalAlpha = Math.min(1, k * 2); ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin);
        ctx.beginPath(); ctx.moveTo(0, -b.size); ctx.lineTo(b.size * 0.55, b.size * 0.4); ctx.lineTo(-b.size * 0.5, b.size * 0.7); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    this.bits = this.bits.filter((b) => b.life > 0);
  }
}

/** The surprise: a chick that hatches out of the coin, still wearing a bit of it as a hat. */
export const CHICK = `<svg viewBox="0 0 60 60" aria-hidden="true">
  <path d="M22 52v5m-3 0h6M37 52v5m-3 0h6" stroke="#e8761e" stroke-width="3" stroke-linecap="round"/>
  <ellipse cx="30" cy="36" rx="19" ry="18" fill="#ffd94a" stroke="#b9820a" stroke-width="2"/>
  <path class="cf-wing" d="M13 34q-7 8 1 13 5-4 5-11z" fill="#ffc41f" stroke="#b9820a" stroke-width="2"/>
  <circle cx="24" cy="32" r="3.4" fill="#2a1a10"/><circle cx="38" cy="32" r="3.4" fill="#2a1a10"/><circle cx="25" cy="31" r="1.1" fill="#fff"/><circle cx="39" cy="31" r="1.1" fill="#fff"/>
  <path d="M27 37h8l-4 6z" fill="#f08a24" stroke="#a8560c" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M12 24A19 15 0 0 1 48 24l-5-3-5 5-5-5-5 5-5-5-5 4z" fill="#d98a4a" stroke="#7a3f16" stroke-width="2" stroke-linejoin="round"/>
</svg>`;
