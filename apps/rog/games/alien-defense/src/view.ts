import { weather, type Mood } from '../../../shared/levels';
import { sfx } from './audio';
import { FIRE_EVERY, OVERLORD, QUEEN, SHIELD, FxKind, GROUND, H, KINDS, Phase, W, isBoss, towerTop, type Snap } from './game';
import { glow, solid, tube, outline } from '../../../shared/flat';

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

    const sx = (Math.random() - 0.5) * this.shake,
      sy = (Math.random() - 0.5) * this.shake;
    ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, dpr * (this.ox + sx), dpr * (this.oy + sy));

    // the moon
    ctx.fillStyle = '#e8e4d0';
    ctx.beginPath();
    ctx.arc(335, 95, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfc9ae';
    for (const [x, y, r] of [
      [326, 88, 5],
      [343, 103, 4],
      [340, 84, 3],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawCity(s?.city ?? 100);

    // towers
    if (s)
      for (let i = 0; i < s.tw.length; i += 5) {
        const [, x, owner, lvl, target] = s.tw.slice(i, i + 5);
        const color = this.who(owner)?.color ?? '#aab';
        const ty = towerTop(lvl);
        const t = target >= 0 ? this.ufos.get(target) : undefined;
        if (t && playing) this.beam(x, ty, t.x, t.y, color, 0.6 + 0.4 * Math.sin(this.time * 40));
        ctx.fillStyle = '#3b4266';
        ctx.beginPath();
        ctx.moveTo(x - 12, GROUND + 2);
        ctx.lineTo(x + 12, GROUND + 2);
        ctx.lineTo(x + 5, ty + 6);
        ctx.lineTo(x - 5, ty + 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillRect(x - 2, ty + 6, 4, GROUND - ty - 6);
        ctx.shadowColor = color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(x, ty, 6 + lvl, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x - 2, ty - 2, 2, 0, Math.PI * 2);
        ctx.fill();
        for (let j = 0; j < lvl; j++) {
          ctx.fillStyle = '#ffe66d';
          ctx.fillRect(x - 7 + j * 5, GROUND - 8, 3, 3);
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
      ctx.fillStyle = 'rgba(255,90,95,0.35)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - 8, 3, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff5a5f';
      ctx.shadowColor = '#ff5a5f';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    for (const u of this.ufos.values()) this.drawUfo(u);

    // cannons
    for (const g of guns) {
      const who = this.who(g.id);
      const color = who?.color ?? '#ccc';
      const x = g.x,
        y = GROUND;
      ctx.fillStyle = '#20243f';
      ctx.fillRect(x - 15, y - 6, 30, 8);
      ctx.fillStyle = '#555c88';
      for (const wx of [-9, 0, 9]) {
        ctx.beginPath();
        ctx.arc(x + wx, y + 2, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#dde2ff';
      ctx.fillRect(x - 3.5, y - 27, 7, 16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y - 7, 12, Math.PI, 0);
      ctx.fill();
      ctx.fillRect(x - 14, y - 8, 28, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.arc(x - 4, y - 12, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = 'bold 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = g.id === this.myId ? '#fff' : 'rgba(255,255,255,0.75)';
      ctx.fillText(g.id === this.myId ? 'YOU' : (who?.name ?? ''), x, y + 18);
    }

    for (const p of this.parts) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    weather(ctx, cw, ch, this.time, this.mood, 0, 0.4);
  }

  private beam(x1: number, y1: number, x2: number, y2: number, color: string, alpha: number, width = 1.5) {
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.35 * alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * 4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x2, y2, 3 + width, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawCity(hp: number) {
    const ctx = this.ctx;
    const left = -this.ox / this.scale - 10,
      right = (this.canvas.clientWidth - this.ox) / this.scale + 10;
    const bottom = (this.canvas.clientHeight - this.oy) / this.scale + 10;
    ctx.fillStyle = '#121633';
    ctx.fillRect(left, GROUND, right - left, bottom - GROUND);
    const dark = 1 - hp / 100;
    this.city.forEach((b, bi) => {
      if (b.x + b.w < left || b.x > right) return;
      ctx.fillStyle = b.tone;
      ctx.fillRect(b.x, GROUND - b.h * 0.55 + 30, b.w, b.h);
      const top = GROUND - b.h * 0.55 + 30;
      let n = 0;
      for (let wy = top + 5; wy < GROUND + 60; wy += 9)
        for (let wx = b.x + 4; wx < b.x + b.w - 5; wx += 7) {
          const on = b.lit[n++ % b.lit.length] && (n * 7 + bi) % 100 >= dark * 100;
          if (!on) continue;
          ctx.fillStyle = '#ffd86b';
          ctx.globalAlpha = 0.7;
          ctx.fillRect(wx, wy, 3, 4);
        }
      ctx.globalAlpha = 1;
      // fires on the roofs when the city is hurt
      if (hp < 75 && (bi * 37) % 100 < dark * 70) {
        const fx = b.x + b.w / 2,
          fy = top;
        const f = Math.sin(this.time * 12 + bi) * 2;
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.ellipse(fx, fy - 4, 5 + f * 0.5, 8 + f, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe66d';
        ctx.beginPath();
        ctx.ellipse(fx, fy - 2, 2.5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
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
    // dome
    ctx.fillStyle = 'rgba(180,240,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.25, r * 0.5, r * 0.5, 0, Math.PI, 0);
    ctx.fill();
    // little alien inside
    ctx.fillStyle = '#5df07a';
    ctx.beginPath();
    ctx.arc(0, -r * 0.35, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.38, r * 0.05, 0, Math.PI * 2);
    ctx.arc(r * 0.08, -r * 0.38, r * 0.05, 0, Math.PI * 2);
    ctx.fill();
    // saucer
    ctx.fillStyle = kind.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.12, r * 0.9, r * 0.2, 0, 0, Math.PI);
    ctx.fill();
    // blinking lights
    const lights = isBoss(u.k) ? 9 : 5;
    for (let i = 0; i < lights; i++) {
      const lx = -r * 0.75 + (i * r * 1.5) / (lights - 1);
      const on = Math.floor(this.time * 6 + i) % 2 === 0;
      ctx.fillStyle = on ? '#fff7a8' : '#7a6a30';
      ctx.beginPath();
      ctx.arc(lx, r * 0.05, Math.max(1.5, r * 0.07), 0, Math.PI * 2);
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
        solid(ctx, tube([[i * r * 0.28, r * 0.2], [i * r * 0.3 + sway, r * 0.42], [i * r * 0.3 + sway, r * 0.6]], [r * 0.03, r * 0.05, r * 0.1]), '#7c9a3c', ((r * 0.05) * 0.4) * 0.4);
        glow(ctx, i * r * 0.3 + sway, r * 0.6, r * 0.2, '#d8ff7a', 0.5 + 0.3 * Math.sin(this.time * 4 + i * 2));
      }
    } else if (u.k === OVERLORD) {
      // steel spikes round the rim and a burning red core
      for (let i = 0; i < 9; i++) {
        const px = -r * 0.92 + (i * r * 1.84) / 8;
        const py = r * 0.3 * Math.sqrt(Math.max(0, 1 - (px / r) ** 2));
        solid(ctx, outline([[px - r * 0.07, py], [px, py + r * 0.3], [px + r * 0.07, py]]), '#7a3a40', ((r * 0.04) * 0.4) * 0.4);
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
