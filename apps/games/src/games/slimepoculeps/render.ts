// Slimepoculeps: the farm you see. Pens with fences, bouncing slimes, goo drops and floating numbers.
// It only draws: the numbers live in index.ts and are handed over with sync().
import { SLIMES, SLIME_BY_ID, type SlimeId, type SlimeInfo } from './data';
import { infoOf, isMix, type MixInfo, type MixKey } from './mix';

/** The farm shows at most this many pens, and this many slimes in each. */
const MAX_PENS_SHOWN = 12;
const MAX_IN_PEN = 8;

interface Sprite {
  /** A plain slime's id, or a mixed one's key. */
  type: string;
  pen: number;
  /** Spot inside the pen, 0..1 each way. */
  x: number; y: number;
  fx: number; fy: number; tx: number; ty: number;
  /** Hop progress 0..1, or -1 when sitting. */
  hop: number;
  wait: number;
  squash: number;
  blink: number;
  pop: number;
  /** Where your finger is holding it, in pixels. */
  held?: { x: number; y: number };
}
interface Floater { x: number; y: number; text: string; life: number; color: string; big: boolean }
interface Drop { x: number; y: number; vx: number; vy: number; life: number; color: string }
interface Rect { x: number; y: number; w: number; h: number }

export class Farm {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  private sprites: Sprite[] = [];
  private floaters: Floater[] = [];
  private drops: Drop[] = [];
  private pens: Rect[] = [];
  private pensTotal = 1;
  private tufts: { x: number; y: number; s: number }[] = [];
  private t = 0;
  /** The golden goo drop you can tap for a bonus. */
  lucky: { x: number; y: number; life: number } | null = null;
  private luckyIn = 40 + Math.random() * 30;

  constructor(private cv: HTMLCanvasElement) {
    this.ctx = cv.getContext('2d')!;
    for (let i = 0; i < 90; i++) this.tufts.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 });
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, r.width); this.h = Math.max(1, r.height);
    this.cv.width = Math.round(this.w * this.dpr); this.cv.height = Math.round(this.h * this.dpr);
    this.layout();
  }

  private layout() {
    const n = Math.min(this.pensTotal, MAX_PENS_SHOWN);
    const top = 56, pad = 10, bottom = this.pensTotal > MAX_PENS_SHOWN ? 34 : 10;
    const aw = this.w - pad * 2, ah = this.h - top - bottom;
    // Pick the column count that makes the pens closest to a nice wide shape.
    let best = 1, bestScore = Infinity;
    for (let c = 1; c <= n; c++) {
      const rows = Math.ceil(n / c);
      const ratio = (aw / c) / (ah / rows);
      const score = Math.abs(Math.log(ratio / 1.35));
      if (score < bestScore) { bestScore = score; best = c; }
    }
    const cols = best, rows = Math.ceil(n / cols);
    const cw = aw / cols, ch = ah / rows, gap = Math.min(14, cw * 0.06);
    this.pens = [];
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      this.pens.push({ x: pad + c * cw + gap / 2, y: top + r * ch + gap / 2, w: cw - gap, h: ch - gap });
    }
  }

  /** Slime size for a pen, in pixels. */
  private radius(p: Rect) {
    return Math.max(9, Math.min(30, Math.min(p.w, p.h) * 0.13));
  }

  /** Tells the farm how many slimes and pens there are. */
  sync(owned: Record<SlimeId, number>, mash: Record<MixKey, number>, pens: number, roomPerPen: number) {
    if (pens !== this.pensTotal) { this.pensTotal = pens; this.layout(); }
    // Mixed slimes and the fanciest slimes first, so a new one always shows up.
    const kinds: [string, number][] = [...Object.entries(mash).filter(([, n]) => n > 0).reverse(), ...[...SLIMES].reverse().map((s): [string, number] => [s.id, owned[s.id]]).filter(([, n]) => n > 0)];
    const total = kinds.reduce((a, [, n]) => a + n, 0);
    const order: string[] = [];
    const shown = this.pens.length;
    const perPen: number[] = [];
    for (let i = 0; i < shown; i++) perPen.push(Math.min(MAX_IN_PEN, Math.max(0, Math.min(roomPerPen, total - i * roomPerPen))));
    const need = perPen.reduce((a, b) => a + b, 0);
    // Show at least one of each kind you own, and the rest in proportion.
    const show = new Map<string, number>();
    let left = need;
    for (const [id] of kinds) if (left > 0) { show.set(id, 1); left--; }
    // two of each plain kind if you have them, so you can always squish a pair together
    for (const [id, n] of kinds) if (left > 0 && n > 1 && !isMix(infoOf(id))) { show.set(id, 2); left--; }
    for (const [id, n] of kinds) { const has = show.get(id) ?? 0, more = Math.min(left, n - has, Math.round((n / Math.max(1, total)) * need) - has); if (more > 0) { show.set(id, has + more); left -= more; } }
    for (const [id, n] of kinds) { const has = show.get(id) ?? 0, more = Math.min(left, n - has); if (more > 0) { show.set(id, has + more); left -= more; } }
    for (const [id, n] of show) for (let j = 0; j < n; j++) order.push(id);
    // Everyone who can stay put stays put; only the new ones pop in.
    const free = [...perPen];
    const keep: Sprite[] = [];
    for (const s of this.sprites) {
      const n = show.get(s.type) ?? 0;
      if (n > 0 && free[s.pen] > 0) { show.set(s.type, n - 1); free[s.pen]--; keep.push(s); }
    }
    for (const id of order) {
      const n = show.get(id) ?? 0;
      if (n <= 0) continue;
      show.set(id, n - 1);
      const pen = free.findIndex((f) => f > 0);
      if (pen < 0) break;
      free[pen]--;
      const x = 0.15 + Math.random() * 0.7, y = 0.25 + Math.random() * 0.6;
      keep.push({ type: id, pen, x, y, fx: x, fy: y, tx: x, ty: y, hop: -1, wait: Math.random() * 2, squash: 0, blink: Math.random() * 4, pop: 1 });
    }
    this.sprites = keep;
    if (this.grabbed && !keep.includes(this.grabbed)) this.grabbed = null;
  }

  // ---- dragging ----
  private grabbed: Sprite | null = null;
  private target: Sprite | null = null;
  private preview = '';
  private near(x: number, y: number, skip?: Sprite | null) {
    let best: Sprite | null = null, bd = Infinity;
    for (const s of this.sprites) {
      if (s === skip) continue;
      const p = this.spot(s), d = Math.hypot(p.x - x, p.y - p.lift - p.r * 0.7 - y);
      if (d < Math.max(24, p.r * 1.7) && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  /** Picks up the slime under your finger, if there is one. */
  grab(x: number, y: number) { this.grabbed = this.near(x, y); this.target = null; return !!this.grabbed; }
  dragTo(x: number, y: number, nameOf: (a: SlimeId, b: SlimeId) => string) {
    const g = this.grabbed;
    if (!g) return;
    g.held = { x, y };
    this.target = this.near(x, y, g);
    const t = this.target;
    this.preview = !t ? '' : isMix(infoOf(g.type)) || isMix(infoOf(t.type)) ? '✋' : nameOf(g.type as SlimeId, t.type as SlimeId);
  }
  /** Lets go. If it landed on another slime, says which two (null for a slime that's already mixed). */
  drop(): { a: SlimeId | null; b: SlimeId | null; x: number; y: number } | null {
    const g = this.grabbed, t = this.target;
    this.grabbed = this.target = null;
    if (!g) return null;
    if (g.held && !t) { g.hop = -1; g.squash = 1; }
    g.held = undefined;
    if (!t) return null;
    const p = this.spot(t), plain = (s: Sprite) => (isMix(infoOf(s.type)) ? null : (s.type as SlimeId));
    return { a: plain(g), b: plain(t), x: p.x, y: p.y - p.r };
  }
  /** The new slime pops out right where the two met, with a big splash of both colors. */
  mashed(key: MixKey, x: number, y: number) {
    const s = this.sprites.filter((q) => q.type === key).pop();
    const info = infoOf(key);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, v = 90 + Math.random() * 190;
      this.drops.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130, life: 0.9, color: i % 2 ? info.body : info.dark });
    }
    if (!s) return;
    const k = this.pens.findIndex((p) => x >= p.x && x <= p.x + p.w && y >= p.y - 20 && y <= p.y + p.h);
    if (k >= 0 && k !== s.pen) { const swap = this.sprites.find((q) => q.pen === k && q !== s); if (swap && this.sprites.filter((q) => q.pen === k).length >= MAX_IN_PEN) swap.pen = s.pen; s.pen = k; }
    const p = this.pens[s.pen], r = this.radius(p), cl = (v: number) => Math.max(0, Math.min(1, v));
    s.x = s.fx = s.tx = cl((x - p.x - r) / (p.w - r * 2)); s.y = s.fy = s.ty = cl((y + r - p.y - r * 2) / (p.h - r * 2.6));
    s.hop = -1; s.wait = 2; s.pop = 3.2; s.squash = 1;
  }

  private spot(s: Sprite) {
    const p = this.pens[s.pen];
    const r = this.radius(p);
    if (s.held) return { x: s.held.x, y: s.held.y + r * 0.9, r: r * 1.15, lift: 0 };
    const lift = s.hop >= 0 ? Math.sin(s.hop * Math.PI) * r * 1.1 : 0;
    return { x: p.x + r + s.x * (p.w - r * 2), y: p.y + r * 2 + s.y * (p.h - r * 2.6), r, lift };
  }

  /** A tap at (x, y): squishes the slime there (or the nearest one). Returns where, or null if there are none. */
  squishAt(x: number, y: number): { x: number; y: number } | null {
    let best: Sprite | null = null, bd = Infinity;
    for (const s of this.sprites) {
      const p = this.spot(s);
      const d = Math.hypot(p.x - x, p.y - p.lift - p.r * 0.5 - y);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best) return null;
    best.squash = 1;
    const p = this.spot(best);
    const info = infoOf(best.type);
    for (let i = 0; i < 3; i++) this.drops.push({ x: p.x, y: p.y - p.r * 0.6, vx: (Math.random() - 0.5) * 120, vy: -120 - Math.random() * 80, life: 0.8, color: info.body });
    return { x: p.x, y: p.y - p.lift - p.r };
  }

  /** Squishes a random slime (the Goo Vacuum does this). */
  squishRandom(): { x: number; y: number } | null {
    if (!this.sprites.length) return null;
    const s = this.sprites[Math.floor(Math.random() * this.sprites.length)];
    const p = this.spot(s);
    return this.squishAt(p.x, p.y - p.r * 0.5);
  }

  center() { return { x: this.w / 2, y: this.h / 2 }; }

  /** Is (x, y) on the golden drop? */
  hitLucky(x: number, y: number) {
    return !!this.lucky && Math.hypot(this.lucky.x - x, this.lucky.y - y) < 34;
  }

  float(x: number, y: number, text: string, color = '#eaffd0', big = false) {
    if (this.floaters.length > 40) this.floaters.shift();
    this.floaters.push({ x: x + (Math.random() - 0.5) * 16, y, text, life: big ? 2 : 1.1, color, big });
  }

  frame(dt: number) {
    this.t += dt;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawGround();
    for (const s of this.sprites) this.step(s, dt);
    // Lucky golden drop.
    if (this.lucky) {
      this.lucky.life -= dt;
      if (this.lucky.life <= 0) this.lucky = null;
    } else if (this.sprites.length && (this.luckyIn -= dt) <= 0) {
      this.luckyIn = 45 + Math.random() * 60;
      const p = this.pens[Math.floor(Math.random() * this.pens.length)];
      this.lucky = { x: p.x + 30 + Math.random() * Math.max(1, p.w - 60), y: p.y + 30 + Math.random() * Math.max(1, p.h - 60), life: 13 };
    }
    // Draw pens, then slimes back to front.
    this.pens.forEach((p, i) => this.drawPen(p, i));
    const list = this.sprites.map((s) => ({ s, p: this.spot(s) })).sort((a, b) => (a.s.held ? 1 : 0) - (b.s.held ? 1 : 0) || a.p.y - b.p.y);
    for (const { s, p } of list) {
      const info = infoOf(s.type);
      if (s === this.target) {
        ctx.strokeStyle = '#fff6a8'; ctx.lineWidth = 4; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -this.t * 30;
        ctx.beginPath(); ctx.arc(p.x, p.y - p.lift - p.r * 0.7, p.r * 1.7, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      this.drawSlime(p.x, p.y - p.lift, p.r * (1 + s.pop * 0.25) * (isMix(info) ? (info.mix[0] === info.mix[1] ? 1.4 : 1.18) : 1), info, s);
    }
    if (this.target && this.preview) {
      const p = this.spot(this.target);
      ctx.font = '900 19px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,40,10,.85)'; ctx.fillStyle = '#fff6a8';
      ctx.strokeText(this.preview, p.x, p.y - p.r * 3.4); ctx.fillText(this.preview, p.x, p.y - p.r * 3.4);
    }
    if (this.lucky) this.drawLucky(this.lucky.x, this.lucky.y);
    if (this.pensTotal > MAX_PENS_SHOWN) {
      ctx.font = '800 15px ui-rounded, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff6d0';
      ctx.strokeStyle = 'rgba(30,50,20,.8)'; ctx.lineWidth = 4;
      const txt = `+ ${this.pensTotal - MAX_PENS_SHOWN} more pens over the hill`;
      ctx.strokeText(txt, this.w / 2, this.h - 12); ctx.fillText(txt, this.w / 2, this.h - 12);
    }
    // Goo drops.
    for (const d of this.drops) {
      d.life -= dt; d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, d.life * 2));
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(d.x, d.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.drops = this.drops.filter((d) => d.life > 0);
    // Floating numbers.
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      f.life -= dt; f.y -= (f.big ? 30 : 55) * dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
      ctx.font = `900 ${f.big ? 24 : 17}px ui-rounded, system-ui, sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,40,10,.85)';
      ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    this.floaters = this.floaters.filter((f) => f.life > 0);
  }

  private step(s: Sprite, dt: number) {
    if (s.held) { s.blink = -0.05; s.squash = 0; return; }
    s.squash = Math.max(0, s.squash - dt * 4);
    s.pop = Math.max(0, s.pop - dt * 3);
    s.blink -= dt;
    if (s.blink < -0.12) s.blink = 2 + Math.random() * 4;
    if (s.hop < 0) {
      s.wait -= dt;
      if (s.wait <= 0) {
        s.hop = 0; s.fx = s.x; s.fy = s.y;
        s.tx = Math.max(0, Math.min(1, s.x + (Math.random() - 0.5) * 0.5));
        s.ty = Math.max(0, Math.min(1, s.y + (Math.random() - 0.5) * 0.5));
      }
    } else {
      s.hop += dt * 1.8;
      const k = Math.min(1, s.hop);
      s.x = s.fx + (s.tx - s.fx) * k; s.y = s.fy + (s.ty - s.fy) * k;
      if (s.hop >= 1) {
        s.hop = -1; s.squash = 0.6; s.wait = 0.6 + Math.random() * 2.2;
        if (Math.random() < 0.25 && this.drops.length < 60) {
          const p = this.spot(s);
          this.drops.push({ x: p.x, y: p.y, vx: (Math.random() - 0.5) * 50, vy: -70, life: 0.5, color: infoOf(s.type).body });
        }
      }
    }
  }

  private drawGround() {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, this.h);
    g.addColorStop(0, '#8fd86a'); g.addColorStop(1, '#5fb548');
    ctx.fillStyle = g; ctx.fillRect(0, 0, this.w, this.h);
    ctx.strokeStyle = 'rgba(40,110,30,.45)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (const t of this.tufts) {
      const x = t.x * this.w, y = t.y * this.h, s = 5 * t.s;
      ctx.moveTo(x - s, y); ctx.lineTo(x - s * 0.4, y - s * 1.4);
      ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.8);
      ctx.moveTo(x + s, y); ctx.lineTo(x + s * 0.4, y - s * 1.4);
    }
    ctx.stroke();
  }

  private drawPen(p: Rect, i: number) {
    const ctx = this.ctx;
    // Dirt floor.
    ctx.fillStyle = 'rgba(150,110,60,.28)';
    ctx.beginPath(); ctx.roundRect(p.x, p.y, p.w, p.h, 10); ctx.fill();
    // Goo puddles so pens look lived in.
    ctx.fillStyle = 'rgba(140,255,120,.18)';
    ctx.beginPath(); ctx.ellipse(p.x + p.w * 0.3, p.y + p.h * 0.7, p.w * 0.12, p.h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    // Fence: posts and two rails.
    const post = Math.max(4, Math.min(7, p.w * 0.03));
    ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = Math.max(2, post * 0.55);
    ctx.beginPath();
    for (const f of [0.3, 0.7]) {
      ctx.rect(p.x, p.y + 2 + f * 10, p.w, p.h - 4 - f * 10);
    }
    ctx.stroke();
    ctx.fillStyle = '#a8703a'; ctx.strokeStyle = '#5a3414'; ctx.lineWidth = 1.5;
    const nx = Math.max(2, Math.round(p.w / 46)), ny = Math.max(2, Math.round(p.h / 46));
    const posts: [number, number][] = [];
    for (let k = 0; k <= nx; k++) { posts.push([p.x + (p.w * k) / nx, p.y]); posts.push([p.x + (p.w * k) / nx, p.y + p.h]); }
    for (let k = 1; k < ny; k++) { posts.push([p.x, p.y + (p.h * k) / ny]); posts.push([p.x + p.w, p.y + (p.h * k) / ny]); }
    for (const [x, y] of posts) {
      ctx.beginPath(); ctx.roundRect(x - post / 2, y - post * 1.6, post, post * 2.4, 2); ctx.fill(); ctx.stroke();
    }
    // Number sign.
    ctx.fillStyle = '#f3d79a'; ctx.strokeStyle = '#5a3414';
    ctx.beginPath(); ctx.roundRect(p.x + 8, p.y + 6, 24, 16, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5a3414'; ctx.font = '800 11px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), p.x + 20, p.y + 18);
  }

  private drawLucky(x: number, y: number) {
    const ctx = this.ctx;
    const b = Math.sin(this.t * 5) * 4;
    const glow = ctx.createRadialGradient(x, y + b, 2, x, y + b, 34);
    glow.addColorStop(0, 'rgba(255,240,120,.9)'); glow.addColorStop(1, 'rgba(255,240,120,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + b, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + b - 16);
    ctx.bezierCurveTo(x + 12, y + b - 2, x + 12, y + b + 12, x, y + b + 12);
    ctx.bezierCurveTo(x - 12, y + b + 12, x - 12, y + b - 2, x, y + b - 16);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffbe0'; ctx.beginPath(); ctx.ellipse(x - 4, y + b + 1, 2.5, 4, -0.4, 0, Math.PI * 2); ctx.fill();
  }

  private drawSlime(x: number, y: number, r: number, info: SlimeInfo | MixInfo, s: Sprite) {
    const ctx = this.ctx;
    const mix = isMix(info) ? info : null;
    const is = (id: SlimeId) => (mix ? mix.mix.includes(id) : info.id === id);
    const sq = s.squash * 0.35;
    const w = r * (1 + sq), h = r * (1 - sq) * 0.95;
    const king = is('king');
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,.18)';
    const sh = s.hop >= 0 ? 1 - Math.sin(s.hop * Math.PI) * 0.4 : 1;
    ctx.beginPath(); ctx.ellipse(x, y + (s.hop >= 0 ? Math.sin(s.hop * Math.PI) * r * 1.1 : 0) + 2, w * sh, r * 0.28 * sh, 0, 0, Math.PI * 2); ctx.fill();
    // Body.
    let body = info.body;
    if (is('rainbow')) body = `hsl(${(this.t * 90 + x) % 360} 90% 65%)`;
    const g = ctx.createLinearGradient(0, y - h * 1.6, 0, y);
    g.addColorStop(0, body); g.addColorStop(1, is('rainbow') && !(mix && mix.mix[0] !== mix.mix[1]) ? `hsl(${(this.t * 90 + x + 120) % 360} 80% 50%)` : info.dark);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(20,20,30,.55)'; ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w, y - h * 1.2, x - w * 0.55, y - h * 1.75, x, y - h * 1.75);
    ctx.bezierCurveTo(x + w * 0.55, y - h * 1.75, x + w, y - h * 1.2, x + w, y);
    ctx.quadraticCurveTo(x, y + h * 0.18, x - w, y);
    ctx.fill(); ctx.stroke();
    if (mix) this.drawMix(x, y, w, h, r, mix);
    // Extras for the fancy ones (a mixed slime gets both).
    if (is('galaxy')) {
      ctx.fillStyle = '#fff';
      for (let k = 0; k < 5; k++) {
        const a = k * 2.4 + this.t * 0.3;
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(this.t * 3 + k);
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * w * 0.55, y - h * 0.7 + Math.sin(a) * h * 0.45, r * 0.06, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (is('lava')) {
      ctx.fillStyle = '#ffe14a';
      ctx.beginPath(); ctx.arc(x + w * 0.45, y - h * 0.5, r * 0.1, 0, Math.PI * 2); ctx.arc(x - w * 0.5, y - h * 0.35, r * 0.07, 0, Math.PI * 2); ctx.fill();
    }
    if (is('crystal')) {
      ctx.fillStyle = '#e8d4ff'; ctx.strokeStyle = '#5a2fa3'; ctx.lineWidth = 1;
      for (const [dx, hh] of [[-0.3, 0.5], [0.05, 0.75], [0.35, 0.45]]) {
        const cx = x + dx * w, cy = y - h * 1.6 - (dx === 0.05 ? h * 0.1 : 0);
        ctx.beginPath(); ctx.moveTo(cx - r * 0.12, cy + r * 0.15); ctx.lineTo(cx, cy - r * hh); ctx.lineTo(cx + r * 0.12, cy + r * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    if (is('frost')) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(x, y - h * 1.6, w * 0.5, h * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Shine.
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(x - w * 0.45, y - h * 1.2, w * 0.14, h * 0.22, -0.5, 0, Math.PI * 2); ctx.fill();
    // Face.
    const eyeY = y - h * 0.85, ex = w * 0.3;
    const dark = is('galaxy') ? '#fff' : '#1a1420';
    if (s.blink < 0 || s.squash > 0.5) {
      ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.5, r * 0.08);
      ctx.beginPath(); ctx.moveTo(x - ex - r * 0.12, eyeY); ctx.lineTo(x - ex + r * 0.12, eyeY); ctx.moveTo(x + ex - r * 0.12, eyeY); ctx.lineTo(x + ex + r * 0.12, eyeY); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.ellipse(x - ex, eyeY, r * 0.15, r * 0.2, 0, 0, Math.PI * 2); ctx.ellipse(x + ex, eyeY, r * 0.15, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1420';
      ctx.beginPath(); ctx.arc(x - ex + r * 0.03, eyeY + r * 0.04, r * 0.09, 0, Math.PI * 2); ctx.arc(x + ex + r * 0.03, eyeY + r * 0.04, r * 0.09, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = dark; ctx.lineWidth = Math.max(1.2, r * 0.07);
    ctx.beginPath(); ctx.arc(x, y - h * 0.6, r * 0.16, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    if (is('pink') || is('king') || is('gold')) {
      ctx.fillStyle = 'rgba(255,90,140,.45)';
      ctx.beginPath(); ctx.ellipse(x - ex - r * 0.15, y - h * 0.62, r * 0.1, r * 0.06, 0, 0, Math.PI * 2); ctx.ellipse(x + ex + r * 0.15, y - h * 0.62, r * 0.1, r * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (king) {
      const cy = y - h * 1.7;
      ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = '#8a5a00'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.4, cy); ctx.lineTo(x - r * 0.45, cy - r * 0.45); ctx.lineTo(x - r * 0.2, cy - r * 0.2); ctx.lineTo(x, cy - r * 0.55);
      ctx.lineTo(x + r * 0.2, cy - r * 0.2); ctx.lineTo(x + r * 0.45, cy - r * 0.45); ctx.lineTo(x + r * 0.4, cy); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff3a5a'; ctx.beginPath(); ctx.arc(x, cy - r * 0.15, r * 0.07, 0, Math.PI * 2); ctx.fill();
    }
    if (is('gold') && Math.sin(this.t * 2 + x) > 0.85) {
      ctx.fillStyle = '#fff';
      const sx = x + w * 0.5, sy = y - h * 1.4, k = r * 0.22;
      ctx.beginPath(); ctx.moveTo(sx, sy - k); ctx.lineTo(sx + k * 0.25, sy); ctx.lineTo(sx, sy + k); ctx.lineTo(sx - k * 0.25, sy); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(sx - k, sy); ctx.lineTo(sx, sy + k * 0.25); ctx.lineTo(sx + k, sy); ctx.lineTo(sx, sy - k * 0.25); ctx.closePath(); ctx.fill();
    }
  }

  /** What makes a mixed slime look mixed: the other slime's color in patches, and something silly grown on top. */
  private drawMix(x: number, y: number, w: number, h: number, r: number, mix: MixInfo) {
    const ctx = this.ctx, mega = mix.mix[0] === mix.mix[1];
    ctx.save();
    ctx.clip();
    ctx.fillStyle = mega ? 'rgba(255,255,255,.28)' : mix.mix[1] === 'rainbow' ? `hsl(${(this.t * 90 + x) % 360} 90% 65%)` : mix.dark;
    if (mix.look % 2) for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(x + i * w * 0.5, y - h * 0.8, w * 0.1, h * 1.4, 0.35, 0, Math.PI * 2); ctx.fill(); }
    else for (const [dx, dy, k] of [[-0.6, 0.35, 0.24], [0.55, 0.3, 0.2], [0.62, 1.05, 0.16], [-0.35, 1.35, 0.2], [0.1, 0.18, 0.16]]) { ctx.beginPath(); ctx.arc(x + dx * w, y - dy * h, k * w, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.fillStyle = mix.dark; ctx.strokeStyle = 'rgba(20,20,30,.6)'; ctx.lineWidth = Math.max(1.2, r * 0.07);
    const top = y - h * 1.6;
    if (mix.look === 0) for (const k of [-1, 1]) { // horns
      ctx.beginPath(); ctx.moveTo(x + k * w * 0.25, top); ctx.quadraticCurveTo(x + k * w * 0.75, top - r * 0.1, x + k * w * 0.7, top - r * 0.6); ctx.quadraticCurveTo(x + k * w * 0.95, top + r * 0.1, x + k * w * 0.5, top + r * 0.25); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (mix.look === 1) for (const k of [-1, 1]) { // antennae
      const wob = Math.sin(this.t * 5 + k) * r * 0.08;
      ctx.beginPath(); ctx.moveTo(x + k * w * 0.25, top); ctx.lineTo(x + k * w * 0.45 + wob, top - r * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + k * w * 0.45 + wob, top - r * 0.65, r * 0.15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (mix.look === 2) { // a third eye
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(x, y - h * 1.3, r * 0.17, r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.arc(x + Math.sin(this.t) * r * 0.05, y - h * 1.28, r * 0.09, 0, Math.PI * 2); ctx.fill();
    } else if (mix.look === 3) for (let i = -2; i <= 2; i++) { // spikes
      const a = i * 0.42 - Math.PI / 2, bx = x + Math.cos(a) * w * 0.75, by = y - h * 0.8 + Math.sin(a) * h * 0.88;
      ctx.beginPath(); ctx.moveTo(bx - r * 0.15, by); ctx.lineTo(bx + Math.cos(a) * r * 0.45, by + Math.sin(a) * r * 0.45); ctx.lineTo(bx + r * 0.15, by); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else for (const k of [-1, 1]) { // big ears
      ctx.beginPath(); ctx.ellipse(x + k * w * 0.62, top - r * 0.02, r * 0.18, r * 0.42, k * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }
}

/** A small slime picture for the shop list. */
export function slimeIcon(info: SlimeInfo | MixInfo, locked = false): string {
  const mix = !locked && isMix(info) ? info : null;
  const is = (id: SlimeId) => (mix ? mix.mix.includes(id) : info.id === id);
  const two = mix ? (mix.mix[0] === mix.mix[1] ? '#ffffff66' : mix.dark) : '';
  const grown = !mix ? '' : [
    '<path d="M12 9Q6 7 6 1q6 2 10 6zM28 9q6-2 6-8-6 2-10 6z"/>', '<path d="M15 8L11 2M25 8l4-6" stroke-width="1.6"/><circle cx="11" cy="2.5" r="2.2"/><circle cx="29" cy="2.5" r="2.2"/>',
    '<circle cx="20" cy="12" r="3" fill="#fff"/><circle cx="20" cy="12.4" r="1.4" fill="#1a1420"/>', '<path d="M8 12L4 5l8 3zM15 8l1-7 5 6zM25 8l5-6 1 8z"/>', '<ellipse cx="9" cy="8" rx="3" ry="6.5" transform="rotate(-25 9 8)"/><ellipse cx="31" cy="8" rx="3" ry="6.5" transform="rotate(25 31 8)"/>',
  ][mix.look];
  const spots = mix ? `<g fill="${two}" stroke="none"><circle cx="9" cy="26" r="3.4"/><circle cx="31.5" cy="27" r="3"/><circle cx="29" cy="12.5" r="2.4"/><circle cx="20" cy="30" r="2.6"/></g>
    <g fill="${mix.dark}" stroke="#1a1420" stroke-width=".9">${grown}</g>` : '';
  const body = locked ? '#2c3a2a' : is('rainbow') ? 'url(#sp-rb)' : info.body;
  const stroke = locked ? '#1a2418' : mix ? '#1a1420' : info.dark;
  const extra = locked
    ? `<text x="20" y="25" font-size="14" font-weight="900" text-anchor="middle" fill="#6a8a62" font-family="sans-serif">?</text>`
    : `<ellipse cx="14" cy="18" rx="3" ry="4" fill="#fff"/><ellipse cx="26" cy="18" rx="3" ry="4" fill="#fff"/>
       <circle cx="14.6" cy="19" r="1.8" fill="#1a1420"/><circle cx="26.6" cy="19" r="1.8" fill="#1a1420"/>
       <path d="M17 24q3 3 6 0" stroke="#1a1420" stroke-width="1.6" fill="none"/>
       <ellipse cx="10" cy="13" rx="2" ry="3.4" fill="rgba(255,255,255,.55)" transform="rotate(-25 10 13)"/>
       ${is('king') ? '<path d="M12 7l-1-6 5 3 4-4 4 4 5-3-1 6z" fill="#ffd23a" stroke="#8a5a00" stroke-width="1"/>' : ''}
       ${is('galaxy') ? '<g fill="#fff"><circle cx="12" cy="27" r="1"/><circle cx="29" cy="25" r="1.2"/><circle cx="22" cy="10" r=".9"/></g>' : ''}
       ${is('crystal') ? '<path d="M17 6l3-7 3 7z" fill="#e8d4ff" stroke="#5a2fa3" stroke-width="1"/>' : ''}`;
  return `<svg viewBox="0 0 40 36" aria-hidden="true">
    <defs><linearGradient id="sp-rb" x1="0" x2="1"><stop offset="0" stop-color="#ff5d5d"/><stop offset=".33" stop-color="#ffd23a"/><stop offset=".66" stop-color="#5adc7a"/><stop offset="1" stop-color="#5a8cff"/></linearGradient></defs>
    <ellipse cx="20" cy="33" rx="15" ry="3" fill="rgba(0,0,0,.2)"/>
    <path d="M4 31C4 15 11 7 20 7S36 15 36 31Q20 35 4 31Z" fill="${body}" stroke="${stroke}" stroke-width="2"/>
    ${spots}${extra}
  </svg>`;
}
