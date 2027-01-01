import { write } from '../../../shared/icons';
import { weather, type Mood } from '../../../shared/levels';
import { sfx } from './audio';
import { FIRE_EVERY, OVERLORD, QUEEN, SHIELD, FxKind, GROUND, H, KINDS, Phase, W, isBoss, towerTop, type Snap } from './game';
import { blend, clouds, fillOf, finish, fire, glow, outline, paint, planet, puff, shadow, solid, sphere, tire, tube } from '../../../shared/real';

// Draws the battle from snapshots. Positions glide toward the latest snapshot so a guest's screen
// stays smooth with 15 updates a second. Your own cannon is drawn where your finger puts it.

export interface Who {
  id: number;
  name: string;
  color: string;
}

interface Shown {
  x: number;
  y: number;
  tx: number;
  ty: number;
  k: number;
  hp: number;
}

interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

interface Building {
  x: number;
  w: number;
  h: number;
  lit: boolean[];
  tone: string;
}

/** A little seeded random, so the skyline looks the same on every device. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class View {
  snap: Snap | null = null;
  myId = 0;
  myX = W / 2;
  private ufos = new Map<number, Shown>();
  private bombs = new Map<number, { x: number; y: number; tx: number; ty: number }>();
  private guns = new Map<number, number>();
  private parts: Part[] = [];
  private maxFx = 0;
  private shake = 0;
  private time = 0;
  private zapCd = 0;
  private stars: { x: number; y: number; r: number; p: number }[] = [];
  private city: Building[] = [];
  private ctx: CanvasRenderingContext2D;
  private scale = 1;
  private ox = 0;
  private oy = 0;
  /** Screen pixels at the bottom covered by the buy buttons. */
  bottomPad = 0;
  mood: Mood = 'day';

  constructor(
    private canvas: HTMLCanvasElement,
    private who: (id: number) => Who | undefined,
  ) {
    this.ctx = canvas.getContext('2d')!;
    const rnd = seeded(7);
    for (let i = 0; i < 140; i++) this.stars.push({ x: rnd(), y: rnd(), r: 0.4 + rnd() * 1.3, p: rnd() * 6 });
    for (let x = -420; x < W + 420; ) {
      const w = 22 + rnd() * 30;
      const h = 26 + rnd() * 70;
      const lit: boolean[] = [];
      for (let i = 0; i < 40; i++) lit.push(rnd() < 0.55);
      this.city.push({ x, w, h, lit, tone: ['#1b2140', '#232a52', '#2a2448', '#1e2a4a'][Math.floor(rnd() * 4)] });
      x += w + 2 + rnd() * 6;
    }
  }

  /** Starting a new battle. */
  reset() {
    this.snap = null;
    this.ufos.clear();
    this.bombs.clear();
    this.guns.clear();
    this.parts = [];
    this.maxFx = 0;
  }

  setSnap(s: Snap) {
    this.snap = s;
    const seenU = new Set<number>();
    for (let i = 0; i < s.u.length; i += 5) {
      const [id, k, x, y, hp] = s.u.slice(i, i + 5);
      seenU.add(id);
      const v = this.ufos.get(id);
      if (v) Object.assign(v, { tx: x, ty: y, hp });
      else this.ufos.set(id, { x, y, tx: x, ty: y, k, hp });
    }
    for (const id of this.ufos.keys()) if (!seenU.has(id)) this.ufos.delete(id);
    const seenB = new Set<number>();
    for (let i = 0; i < s.b.length; i += 3) {
      const [id, x, y] = s.b.slice(i, i + 3);
      seenB.add(id);
      const v = this.bombs.get(id);
      if (v) Object.assign(v, { tx: x, ty: y });
      else this.bombs.set(id, { x, y, tx: x, ty: y });
    }
    for (const id of this.bombs.keys()) if (!seenB.has(id)) this.bombs.delete(id);
    let top = this.maxFx;
    for (let i = 0; i < s.fx.length; i += 4) {
      const [id, x, y, k] = s.fx.slice(i, i + 4);
      if (id <= this.maxFx) continue;
      top = Math.max(top, id);
      this.effect(k as FxKind, x, y);
    }
    this.maxFx = top;
  }

  private effect(k: FxKind, x: number, y: number) {
    if (k === FxKind.Pop) {
      this.burst(x, y, 16, ['#fff', '#5df07a', '#ffe66d'], 90);
      sfx.pop();
    } else if (k === FxKind.Boom) {
      this.burst(x, y, 50, ['#fff', '#ffb347', '#ff5a5f', '#3ec1ff'], 170);
      this.shake = Math.max(this.shake, 8);
      sfx.boom();
    } else if (k === FxKind.Crash) {
      this.burst(x, y, 24, ['#ff9f1c', '#ff5a5f', '#666'], 120, true);
      this.shake = Math.max(this.shake, 6);
      sfx.hurt();
    } else if (k === FxKind.Bomb) {
      this.burst(x, y, 8, ['#fff', '#ff5a5f'], 60);
    } else if (k === FxKind.Build) {
      this.burst(x, y, 18, ['#fff', '#7ae15a', '#3ec1ff'], 70);
    } else if (k === FxKind.Wave) sfx.wave();
  }

  private burst(x: number, y: number, n: number, colors: string[], speed: number, up = false) {
    for (let i = 0; i < n; i++) {
      const a = up ? -Math.PI * (0.1 + 0.8 * Math.random()) : Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      const life = 0.4 + Math.random() * 0.6;
      this.parts.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        max: life,
        size: 1.5 + Math.random() * 3,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  /** Screen point to world x. */
  toWorldX(px: number) {
    return (px - this.ox) / this.scale;
  }

  private gunners(): { id: number; x: number; power: number }[] {
    const s = this.snap;
    if (!s) return [];
    const out: { id: number; x: number; power: number }[] = [];
    for (let i = 0; i < s.g.length; i += 5) {
      const id = s.g[i];
      const x = id === this.myId ? this.myX : (this.guns.get(id) ?? s.g[i + 1]);
      out.push({ id, x, power: s.g[i + 3] });
    }
    return out;
  }

  /** The y a cannon at x is hitting, or null. Same rule as the battle uses. */
  private aboveY(x: number): number | null {
    let best: number | null = null;
    for (const u of this.ufos.values()) if (Math.abs(u.x - x) < KINDS[u.k].r && u.y > -10 && (best == null || u.y > best)) best = u.y;
    for (const b of this.bombs.values()) if (Math.abs(b.x - x) < 9 && (best == null || b.y > best)) best = b.y;
    return best;
  }

  draw(dt: number) {
    this.time += dt;
    const a = Math.min(1, dt * 12);
    for (const u of this.ufos.values()) {
      u.x += (u.tx - u.x) * a;
      u.y += (u.ty - u.y) * a;
    }
    for (const b of this.bombs.values()) {
      b.x += (b.tx - b.x) * a;
      b.y += (b.ty - b.y) * a;
    }
    const s = this.snap;
    if (s)
      for (let i = 0; i < s.g.length; i += 5) {
        const id = s.g[i],
          x = s.g[i + 1];
        const cur = this.guns.get(id);
        this.guns.set(id, cur == null ? x : cur + (x - cur) * a);
      }
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 120 * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter(p => p.life > 0);
    this.shake = Math.max(0, this.shake - dt * 20);

    const playing = s?.phase === Phase.Play;
    this.zapCd -= dt;
    if (playing && this.zapCd <= 0 && this.aboveY(this.myX) != null) {
      sfx.zap();
      this.zapCd = FIRE_EVERY * 2;
    }

    const c = this.canvas,
      ctx = this.ctx;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const cw = c.clientWidth,
      ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr);
      c.height = Math.round(ch * dpr);
    }
    const avail = Math.max(100, ch - this.bottomPad);
    this.scale = Math.min(cw / W, avail / H);
    this.ox = (cw - W * this.scale) / 2;
    this.oy = avail - H * this.scale;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, ch);
    sky.addColorStop(0, '#04061a');
    sky.addColorStop(0.6, '#1a1040');
    sky.addColorStop(1, '#3d1d5c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, cw, ch);
    for (const st of this.stars) {
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(this.time * 0.8 + st.p));
      ctx.fillStyle = '#fff';
      ctx.fillRect(st.x * cw, st.y * ch * 0.8, st.r, st.r);
    }
    ctx.globalAlpha = 1;
    clouds(ctx, cw, ch * 0.9, this.time * 0.004, '#5a4a7a', '#120c26', 0.6, 2);

    const sx = (Math.random() - 0.5) * this.shake,
      sy = (Math.random() - 0.5) * this.shake;
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * (this.ox + sx), dpr * (this.oy + sy));

    // the moon
    planet(ctx, 335, 95, 30, '#e6e0cf');

    this.drawCity(s?.city ?? 100);

    // towers
    if (s)
      for (let i = 0; i < s.tw.length; i += 5) {
        const [, x, owner, lvl, target] = s.tw.slice(i, i + 5);
        const color = this.who(owner)?.color ?? '#aab';
        const ty = towerTop(lvl);
        const t = target >= 0 ? this.ufos.get(target) : undefined;
        if (t && playing) this.beam(x, ty, t.x, t.y, color, 0.6 + 0.4 * Math.sin(this.time * 40));
        shadow(ctx, x + 5, GROUND + 3, 24, 6, 0.8);
        // a steel lattice mast
        const steel = fillOf(ctx, 'metal', x, 0, 50, '#7d8496');
        for (const [d, col] of [[1, 0.4], [-1, 0]] as const) solid(ctx, tube([[x + d * 12, GROUND + 2], [x + d * 5, ty + 6]], [4, 2.6]), col ? '#3a3f4c' : steel, 1.2, 0.3);
        ctx.strokeStyle = '#8a90a0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const n = 4 + lvl;
        for (let j = 0; j <= n; j++) {
          const k = j / n,
            yy = GROUND + (ty + 6 - GROUND) * k,
            ww = 12 - 7 * k;
          ctx.lineTo(x + (j % 2 ? ww : -ww), yy);
        }
        ctx.stroke();
        solid(ctx, new Path2D(`M${x - 9} ${ty + 9} h18 v-4 h-18 Z`), steel, 1.4, 0.3);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, ty, 5 + lvl, 0, Math.PI * 2);
        ctx.fill();
        sphere(ctx, x, ty, 5 + lvl, 0.8);
        glow(ctx, x, ty, 26 + lvl * 4, color, 0.6 + 0.2 * Math.sin(this.time * 4));
        for (let j = 0; j < lvl; j++) {
          ctx.fillStyle = '#ffe9a8';
          ctx.fillRect(x - 6 + j * 5, GROUND - 6, 2.4, 2.4);
          glow(ctx, x - 5 + j * 5, GROUND - 5, 7, '#ffd36a', 0.7);
        }
      }

    // cannon lasers
    const guns = this.gunners();
    if (playing)
      for (const g of guns) {
        const y = this.aboveY(g.x);
        if (y == null) continue;
        const color = this.who(g.id)?.color ?? '#fff';
        this.beam(g.x, GROUND - 26, g.x, y, color, 0.7 + 0.3 * Math.sin(this.time * 50 + g.id), 1 + g.power * 0.35);
      }

    // bombs
    for (const b of this.bombs.values()) {
      for (let i = 1; i < 5; i++) puff(ctx, b.x, b.y - i * 7, 5 + i * 1.6, '#4a4450', 0.4 - i * 0.07);
      fire(ctx, b.x, b.y, 6, this.time + b.x);
    }

    for (const u of this.ufos.values()) this.drawUfo(u);

    // cannons
    for (const g of guns) {
      const who = this.who(g.id);
      const color = who?.color ?? '#ccc';
      const x = g.x,
        y = GROUND;
      shadow(ctx, x + 4, y + 7, 26, 6, 0.8);
      // the barrel, its muzzle glowing hot
      solid(ctx, tube([[x, y - 8], [x, y - 28]], [8, 6.4]), fillOf(ctx, 'metal', x, y, 40, '#9aa2b2'), 2.4, 0.4);
      solid(ctx, tube([[x - 3, y - 27], [x + 3, y - 27]], [5, 5]), '#2c2f38', 1.4, 0.3);
      glow(ctx, x, y - 29, 11, color, 0.8);
      // armored turret and hull
      solid(ctx, new Path2D(`M${x - 12} ${y - 6} Q${x - 11} ${y - 18} ${x} ${y - 18} Q${x + 11} ${y - 18} ${x + 12} ${y - 6} Z`), paint(ctx, color, y - 18, y - 5), 3, 0.3);
      solid(ctx, new Path2D(`M${x - 18} ${y - 2} L${x - 15} ${y - 8} L${x + 15} ${y - 8} L${x + 18} ${y - 2} L${x + 16} ${y + 2} L${x - 16} ${y + 2} Z`), fillOf(ctx, 'metal', x, y, 60, blend(color, '#3a4038', 0.6)), 2.2, 0.2);
      ctx.fillStyle = '#1b1a1e';
      ctx.beginPath();
      ctx.roundRect(x - 18, y - 1, 36, 9, 4.5);
      ctx.fill();
      for (const wx of [-13, -6.5, 0, 6.5, 13]) tire(ctx, x + wx, y + 3.5, 3.4, x / 4);
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = g.id === this.myId ? '#fff' : 'rgba(255,255,255,0.75)';
      write(ctx, g.id === this.myId ? 'YOU' : (who?.name ?? ''), x, y + 18);
    }

    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      glow(ctx, p.x, p.y, p.size * 3.4 * k, p.color, k);
      if (k < 0.7) puff(ctx, p.x, p.y, p.size * (4 - k * 2), '#2c2830', 0.35 * k);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    finish(ctx, cw, ch, 'rgba(180,190,255,0.12)', 0.5);
    weather(ctx, cw, ch, this.time, this.mood, 0, 0.4);
  }

  private beam(x1: number, y1: number, x2: number, y2: number, color: string, alpha: number, width = 1.5) {
    const ctx = this.ctx;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    for (const [w, a] of [[9, 0.1], [5, 0.2], [2.6, 0.5]]) {
      ctx.globalAlpha = a * alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * w;
      ctx.stroke();
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = blend(color, '#ffffff', 0.85);
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
    glow(ctx, x2, y2, 14 + width * 5, color, alpha);
    glow(ctx, x2, y2, 5 + width * 2, '#ffffff', alpha);
  }

  private drawCity(hp: number) {
    const ctx = this.ctx;
    const left = -this.ox / this.scale - 10,
      right = (this.canvas.clientWidth - this.ox) / this.scale + 10;
    const bottom = (this.canvas.clientHeight - this.oy) / this.scale + 10;
    ctx.fillStyle = fillOf(ctx, 'asphalt', 0, GROUND, 90);
    ctx.fillRect(left, GROUND, right - left, bottom - GROUND);
    glow(ctx, W / 2, GROUND + 20, 420, '#ff9a4a', 0.22);
    const dark = 1 - hp / 100;
    this.city.forEach((b, bi) => {
      if (b.x + b.w < left || b.x > right) return;
      ctx.fillStyle = fillOf(ctx, bi % 3 ? 'concrete' : 'brick', b.x, GROUND, bi % 3 ? 60 : 26, blend(b.tone, '#6a6470', 0.4));
      ctx.fillRect(b.x, GROUND - b.h * 0.55 + 30, b.w, b.h);
      const round = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
      round.addColorStop(0, 'rgba(150,170,230,0.25)');
      round.addColorStop(0.35, 'rgba(0,0,10,0.1)');
      round.addColorStop(1, 'rgba(0,0,10,0.65)');
      ctx.fillStyle = round;
      ctx.fillRect(b.x, GROUND - b.h * 0.55 + 30, b.w, b.h);
      ctx.fillStyle = 'rgba(170,185,230,0.4)';
      ctx.fillRect(b.x, GROUND - b.h * 0.55 + 30, b.w, 1);
      if (bi % 4 === 0) ctx.fillRect(b.x + b.w * 0.6, GROUND - b.h * 0.55 + 18, 1, 12);
      if (bi % 5 === 0) {
        ctx.fillStyle = '#2c2a35';
        ctx.fillRect(b.x + 4, GROUND - b.h * 0.55 + 24, 9, 6);
      }
      const top = GROUND - b.h * 0.55 + 30;
      let n = 0;
      for (let wy = top + 5; wy < GROUND + 60; wy += 9)
        for (let wx = b.x + 4; wx < b.x + b.w - 5; wx += 7) {
          const on = b.lit[n++ % b.lit.length] && (n * 7 + bi) % 100 >= dark * 100;
          if (!on) continue;
          ctx.fillStyle = ['#ffd890', '#ffc070', '#cfe0f0'][(n * 5 + bi) % 3];
          ctx.globalAlpha = 0.55 + ((n * 13) % 5) * 0.09;
          ctx.fillRect(wx, wy, 3, 4);
        }
      ctx.globalAlpha = 1;
      // fires on the roofs when the city is hurt
      if (hp < 75 && (bi * 37) % 100 < dark * 70) {
        const fx = b.x + b.w / 2,
          fy = top;
        for (let i = 0; i < 6; i++) {
          const k = (this.time * 0.5 + i / 6 + bi * 0.13) % 1;
          puff(ctx, fx + Math.sin(k * 5 + bi) * 5, fy - k * 60, 6 + k * 16, '#1d1a20', 0.6 * (1 - k));
        }
        fire(ctx, fx, fy - 3, 6, this.time + bi);
      }
    });
    // a glowing shield line along the roofs
    ctx.strokeStyle = `rgba(62,193,255,${0.25 + 0.35 * (hp / 100)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left, GROUND - 14);
    ctx.lineTo(right, GROUND - 14);
    ctx.stroke();
  }

  private drawUfo(u: Shown) {
    const ctx = this.ctx;
    const kind = KINDS[u.k];
    const r = kind.r;
    const { x, y } = u;
    ctx.save();
    ctx.translate(x, y);
    if (u.k === 1) ctx.rotate(Math.sin(this.time * 6 + x) * 0.2);
    if (isBoss(u.k)) glow(ctx, 0, r * 0.3, r * 1.4, kind.color, 0.35);
    // the engine's glow underneath
    glow(ctx, 0, r * 0.35, r * 0.9, blend(kind.color, '#ffffff', 0.3), 0.6 + 0.2 * Math.sin(this.time * 9 + x));
    // the pilot, behind thick glass
    solid(ctx, tube([[0, r * 0.02], [0, -r * 0.16]], [r * 0.3, r * 0.14]), '#5d7a5a', r * 0.06);
    solid(ctx, outline([[-r * 0.2, -r * 0.42], [0, -r * 0.62], [r * 0.2, -r * 0.42], [r * 0.12, -r * 0.2], [0, -r * 0.12], [-r * 0.12, -r * 0.2]]), fillOf(ctx, 'leather', 0, 0, r, '#8fae88'), r * 0.09, 0.3);
    ctx.fillStyle = '#050608';
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(d * r * 0.085, -r * 0.34, r * 0.075, r * 0.045, d * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const d of [-1, 1]) ctx.fillRect(d * r * 0.085 - r * 0.03, -r * 0.37, r * 0.025, r * 0.025);
    const dome = new Path2D();
    dome.ellipse(0, -r * 0.16, r * 0.5, r * 0.56, 0, Math.PI, 0);
    const gl = ctx.createLinearGradient(-r * 0.5, -r * 0.7, r * 0.4, 0);
    gl.addColorStop(0, 'rgba(225,240,255,0.55)');
    gl.addColorStop(0.35, 'rgba(140,175,200,0.14)');
    gl.addColorStop(1, 'rgba(20,40,60,0.45)');
    ctx.fillStyle = gl;
    ctx.fill(dome);
    ctx.strokeStyle = 'rgba(230,245,255,0.8)';
    ctx.lineWidth = Math.max(0.7, r * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.16, r * 0.4, r * 0.46, 0, Math.PI * 1.12, Math.PI * 1.42);
    ctx.stroke();
    // brushed steel saucer
    const under = new Path2D();
    under.ellipse(0, r * 0.1, r * 0.62, r * 0.3, 0, 0, Math.PI * 2);
    solid(ctx, under, '#23262e', r * 0.12);
    const disc = new Path2D();
    disc.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2);
    solid(ctx, disc, fillOf(ctx, 'metal', 0, 0, r * 2, blend(kind.color, '#8b909c', 0.45)), r * 0.16, 0.4);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = Math.max(0.5, r * 0.02);
    for (const q of [0.78, 0.55]) {
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.05, r * q, r * 0.34 * q, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i / 8) * Math.PI + this.time * 0.2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.55, -r * 0.05 + Math.sin(a) * r * 0.19);
      ctx.lineTo(Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.33);
      ctx.stroke();
    }
    // blinking lights
    const lights = isBoss(u.k) ? 9 : 5;
    for (let i = 0; i < lights; i++) {
      const lx = -r * 0.75 + (i * r * 1.5) / (lights - 1);
      const on = Math.floor(this.time * 6 + i) % 2 === 0;
      if (on) glow(ctx, lx, r * 0.1, Math.max(5, r * 0.25), '#ffe28a', 0.9);
      ctx.fillStyle = on ? '#fffbe0' : '#4a4226';
      ctx.beginPath();
      ctx.arc(lx, r * 0.05 + r * 0.2 * Math.sqrt(1 - (lx / r) ** 2), Math.max(1.1, r * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    if (u.k === 3 || isBoss(u.k)) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.08, r * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (u.k === SHIELD) {
      // an energy bubble that fades as it takes hits
      const a = 0.25 + 0.6 * (u.hp / 100);
      ctx.strokeStyle = `rgba(150,220,255,${a})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 1.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(120,200,255,${a * 0.2})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r, Math.PI * 1.1, Math.PI * 1.45);
      ctx.stroke();
    } else if (u.k === QUEEN) {
      // egg pods hanging under the hive
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(this.time * 2 + i) * 3;
        solid(ctx, tube([[i * r * 0.28, r * 0.2], [i * r * 0.3 + sway, r * 0.42], [i * r * 0.3 + sway, r * 0.6]], [r * 0.03, r * 0.05, r * 0.1]), fillOf(ctx, 'leather', 0, 0, r, '#7c9a3c'), r * 0.05, 0.4);
        glow(ctx, i * r * 0.3 + sway, r * 0.6, r * 0.2, '#d8ff7a', 0.5 + 0.3 * Math.sin(this.time * 4 + i * 2));
      }
    } else if (u.k === OVERLORD) {
      // steel spikes round the rim and a burning red core
      for (let i = 0; i < 9; i++) {
        const px = -r * 0.92 + (i * r * 1.84) / 8;
        const py = r * 0.3 * Math.sqrt(Math.max(0, 1 - (px / r) ** 2));
        solid(ctx, outline([[px - r * 0.07, py], [px, py + r * 0.3], [px + r * 0.07, py]]), fillOf(ctx, 'metal', 0, 0, r, '#7a3a40'), r * 0.04, 0.4);
      }
      glow(ctx, 0, r * 0.2, r * 0.5, '#ff2a20', 0.7 + 0.3 * Math.sin(this.time * 7));
    }
    ctx.restore();
    if (u.hp < 100) {
      const w = Math.max(24, r * 1.4);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - w / 2, y - r * 0.9 - 6, w, 4);
      ctx.fillStyle = u.hp > 50 ? '#7ae15a' : u.hp > 25 ? '#ffd23f' : '#ff5a5f';
      ctx.fillRect(x - w / 2, y - r * 0.9 - 6, (w * u.hp) / 100, 4);
    }
  }
}
