// Draws Bombots: backgrounds, blocks, Grumblins, bots, the cannon and all the particles. All art is drawn in code.
import { BOT_INFO, WORLDS, type BotKind, type WorldTheme } from './levels';
import { CANNON, type Sim, type SimEvent, type Thing } from './sim';

export interface Camera {
  x: number; // world x at the left edge of the screen
  s: number; // pixels per metre
  W: number; // css pixels
  H: number;
  groundY: number; // screen y of world y = 0
}

export const toScreenX = (c: Camera, x: number) => (x - c.x) * c.s;
export const toScreenY = (c: Camera, y: number) => c.groundY - y * c.s;

interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  w: number;
  h: number;
  life: number;
  max: number;
  color: string;
  kind: 'chunk' | 'smoke' | 'spark' | 'goo' | 'star';
}
interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  big: boolean;
}
interface Boom {
  x: number;
  y: number;
  r: number;
  life: number;
}

const MAT_COLORS: Record<string, string[]> = {
  wood: ['#c98a4b', '#a86b34', '#e0a866'],
  ice: ['#bfefff', '#8fd8f5', '#ffffff'],
  stone: ['#9a9aa2', '#76767e', '#b8b8c0'],
  tnt: ['#d63a2a', '#ffd23a', '#6a2a1a'],
  goo: ['#7ad94a', '#4fae2a', '#b8ff7a'],
  rock: ['#6a5a50', '#544640'],
  bot: ['#ff4d4d'],
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

export class Renderer {
  bits: Bit[] = [];
  popups: Popup[] = [];
  booms: Boom[] = [];
  shake = 0;
  flash = 0;
  trail: { x: number; y: number }[] = [];
  oldTrail: { x: number; y: number }[] = [];
  clock = 0;
  private clouds = Array.from({ length: 7 }, (_, i) => ({ x: i * 17 + rand(0, 10), y: rand(9, 17), s: rand(0.7, 1.4) }));
  private starsBg = Array.from({ length: 120 }, () => ({ x: Math.random(), y: Math.random(), r: rand(0.4, 1.6), tw: rand(0, 6) }));
  private snow = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.5, 1.5) }));
  private embers = Array.from({ length: 40 }, () => ({ x: Math.random(), y: Math.random(), s: rand(0.5, 1.5) }));

  constructor(private ctx: CanvasRenderingContext2D) {}

  reset() {
    this.bits = [];
    this.popups = [];
    this.booms = [];
    this.trail = [];
    this.oldTrail = [];
    this.shake = 0;
    this.flash = 0;
  }

  /** Turns physics events into particles, popups and shake. */
  handle(ev: SimEvent) {
    switch (ev.t) {
      case 'break': {
        const cols = MAT_COLORS[ev.mat] ?? ['#888'];
        const n = Math.min(14, 4 + Math.round(ev.w * ev.h * 10));
        for (let i = 0; i < n; i++) {
          const ox = rand(-ev.w / 2, ev.w / 2);
          const oy = rand(-ev.h / 2, ev.h / 2);
          const c = Math.cos(ev.angle);
          const s = Math.sin(ev.angle);
          this.bits.push({
            x: ev.x + ox * c - oy * s,
            y: ev.y + ox * s + oy * c,
            vx: rand(-4, 4),
            vy: rand(0, 6),
            a: rand(0, 6),
            va: rand(-10, 10),
            w: rand(0.1, 0.3),
            h: rand(0.06, 0.18),
            life: rand(0.8, 1.6),
            max: 1.6,
            color: cols[i % cols.length],
            kind: 'chunk',
          });
        }
        for (let i = 0; i < 3; i++) this.smoke(ev.x, ev.y, 0.4);
        this.popup(ev.x, ev.y + 0.4, `+${ev.points}`, '#fff', false);
        break;
      }
      case 'pop': {
        for (let i = 0; i < (ev.big ? 40 : 22); i++) {
          const a = rand(0, Math.PI * 2);
          const sp = rand(2, ev.big ? 9 : 6);
          this.bits.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp + 2,
            a: 0,
            va: 0,
            w: rand(0.08, 0.22),
            h: 0,
            life: rand(0.6, 1.2),
            max: 1.2,
            color: MAT_COLORS.goo[i % 3],
            kind: 'goo',
          });
        }
        for (let i = 0; i < 5; i++) this.smoke(ev.x, ev.y, 0.7);
        this.popup(ev.x, ev.y + 0.8, `+${ev.points}`, '#b8ff7a', true);
        this.shake = Math.max(this.shake, ev.big ? 0.6 : 0.25);
        break;
      }
      case 'boom': {
        this.booms.push({ x: ev.x, y: ev.y, r: ev.r, life: 0 });
        this.shake = Math.max(this.shake, 1);
        this.flash = Math.max(this.flash, 0.5);
        for (let i = 0; i < 30; i++) {
          const a = rand(0, Math.PI * 2);
          const sp = rand(4, 14);
          this.bits.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp,
            a: 0,
            va: 0,
            w: rand(0.05, 0.12),
            h: 0,
            life: rand(0.3, 0.8),
            max: 0.8,
            color: i % 2 ? '#ffd23a' : '#ff7a1a',
            kind: 'spark',
          });
        }
        for (let i = 0; i < 12; i++) this.smoke(ev.x + rand(-1, 1), ev.y + rand(-1, 1), 1.4, '#3a3036');
        break;
      }
      case 'hit':
        this.shake = Math.max(this.shake, Math.min(0.5, ev.power / 40));
        for (let i = 0; i < 6; i++)
          this.bits.push({
            x: ev.x,
            y: ev.y,
            vx: rand(-3, 3),
            vy: rand(0, 4),
            a: 0,
            va: 0,
            w: rand(0.04, 0.09),
            h: 0,
            life: rand(0.2, 0.5),
            max: 0.5,
            color: '#fff6c0',
            kind: 'spark',
          });
        break;
      case 'ability':
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.bits.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(a) * 5,
            vy: Math.sin(a) * 5,
            a: 0,
            va: 0,
            w: 0.08,
            h: 0,
            life: 0.4,
            max: 0.4,
            color: BOT_INFO[ev.bot].color,
            kind: 'star',
          });
        }
        if (ev.bot === 'chonk') this.shake = Math.max(this.shake, 0.4);
        break;
      case 'balloon':
        this.popup(ev.x, ev.y + 0.6, '🎈', '#ff5a6a', true);
        for (let i = 0; i < 4; i++) this.smoke(ev.x, ev.y + 0.5, 0.5, '#ff9aa4');
        break;
      case 'launch':
        for (let i = 0; i < 8; i++) this.smoke(ev.x + rand(0, 0.6), ev.y + rand(0, 0.6), 0.5, '#e8e8e8');
        this.shake = Math.max(this.shake, 0.2 * ev.power);
        this.oldTrail = this.trail;
        this.trail = [];
        break;
    }
  }

  smoke(x: number, y: number, size: number, color = '#d8d0c8') {
    this.bits.push({
      x,
      y,
      vx: rand(-0.8, 0.8),
      vy: rand(0.3, 1.5),
      a: 0,
      va: 0,
      w: size * rand(0.6, 1.2),
      h: 0,
      life: rand(0.6, 1.2),
      max: 1.2,
      color,
      kind: 'smoke',
    });
  }

  popup(x: number, y: number, text: string, color: string, big: boolean) {
    this.popups.push({ x, y, text, life: 0, color, big });
  }

  update(dt: number, sim: Sim | null, gravity: number) {
    this.clock += dt;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.flash = Math.max(0, this.flash - dt * 2);
    for (const b of this.bits) {
      b.life -= dt;
      if (b.kind === 'smoke') {
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.w += dt * 0.6;
      } else {
        b.vy += gravity * dt * (b.kind === 'spark' ? 0.3 : 1);
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += b.va * dt;
        if (b.y < 0.05 && b.kind !== 'spark') {
          b.y = 0.05;
          b.vy *= -0.3;
          b.vx *= 0.6;
          b.va *= 0.5;
        }
      }
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    if (this.bits.length > 500) this.bits.splice(0, this.bits.length - 500);
    for (const p of this.popups) p.life += dt;
    this.popups = this.popups.filter((p) => p.life < 1.3);
    for (const b of this.booms) b.life += dt;
    this.booms = this.booms.filter((b) => b.life < 0.7);
    // trail puffs behind the newest bot
    if (sim && sim.bots.length) {
      const b = sim.bots[sim.bots.length - 1].body.getPosition();
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(last.x - b.x, last.y - b.y) > 0.7) this.trail.push({ x: b.x, y: b.y });
      if (this.trail.length > 120) this.trail.shift();
    }
  }

  // ------------------------------------------------------------------ drawing
  draw(cam: Camera, sim: Sim | null, theme: WorldTheme, aim: { dx: number; dy: number; power: number; dots: { x: number; y: number }[] } | null, nextBot: BotKind | null, levelWidth: number) {
    const { ctx } = this;
    const { W, H } = cam;
    // sky
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, theme.sky[0]);
    g.addColorStop(1, theme.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    this.drawBackdrop(cam, theme, levelWidth);

    ctx.save();
    if (this.shake > 0) {
      const m = this.shake * 9;
      ctx.translate(rand(-m, m), rand(-m, m));
    }
    // ground
    const gy = cam.groundY;
    ctx.fillStyle = theme.ground;
    ctx.fillRect(-20, gy, W + 40, H - gy + 20);
    ctx.fillStyle = theme.groundTop;
    ctx.fillRect(-20, gy, W + 40, Math.max(6, cam.s * 0.35));
    this.drawGroundDetail(cam, theme);

    // old shot path (faint dots) and the current one
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    for (const p of this.oldTrail) this.dot(cam, p.x, p.y, 0.07);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    this.trail.forEach((p, i) => this.dot(cam, p.x, p.y, i % 2 ? 0.08 : 0.12));

    if (sim) {
      for (const t of sim.things) if (t.kind === 'rock') this.drawRock(cam, t, theme);
      for (const t of sim.things) if (t.kind !== 'rock') this.drawThing(cam, t, sim);
    }
    this.drawCannon(cam, aim, nextBot);
    if (aim) {
      aim.dots.forEach((p, i) => {
        ctx.fillStyle = `rgba(255,255,255,${0.9 - i * 0.025})`;
        this.dot(cam, p.x, p.y, 0.11 - i * 0.002);
      });
    }

    // particles
    for (const b of this.bits) this.drawBit(cam, b);
    for (const b of this.booms) this.drawBoom(cam, b);
    for (const p of this.popups) {
      const a = Math.min(1, 1.3 - p.life);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `900 ${p.big ? 26 : 16}px ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      const sx = toScreenX(cam, p.x);
      const sy = toScreenY(cam, p.y) - p.life * 40;
      ctx.strokeText(p.text, sx, sy);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, sx, sy);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,240,200,${this.flash * 0.6})`;
      ctx.fillRect(0, 0, W, H);
    }
    // weather on top
    if (theme.snow) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of this.snow) {
        const x = ((f.x * W + Math.sin(this.clock + f.y * 9) * 20 - cam.x * cam.s * 0.2) % W + W) % W;
        const y = ((f.y + this.clock * 0.05 * f.s) % 1) * H;
        ctx.beginPath();
        ctx.arc(x, y, 1.5 * f.s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (theme.embers) {
      for (const f of this.embers) {
        const x = ((f.x * W + Math.sin(this.clock * 0.7 + f.y * 9) * 30 - cam.x * cam.s * 0.2) % W + W) % W;
        const y = H - ((f.y + this.clock * 0.04 * f.s) % 1) * H;
        ctx.fillStyle = `rgba(255,${120 + f.s * 60},40,${0.5 + 0.4 * Math.sin(this.clock * 4 + f.x * 20)})`;
        ctx.fillRect(x, y, 2.5 * f.s, 2.5 * f.s);
      }
    }
  }

  private dot(cam: Camera, x: number, y: number, r: number) {
    const { ctx } = this;
    ctx.beginPath();
    ctx.arc(toScreenX(cam, x), toScreenY(cam, y), Math.max(1.5, r * cam.s), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawBackdrop(cam: Camera, theme: WorldTheme, levelWidth: number) {
    const { ctx } = this;
    const { W, H } = cam;
    const gy = cam.groundY;
    const par = (f: number) => -cam.x * cam.s * f;
    const wi = WORLDS.indexOf(theme);
    if (theme.stars) {
      for (const s of this.starsBg) {
        ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(this.clock * 2 + s.tw)})`;
        ctx.fillRect(((s.x * W * 1.3 + par(0.05)) % W + W) % W, s.y * gy, s.r, s.r);
      }
      // the earth hanging in the sky
      const ex = W * 0.78 + par(0.03);
      const ey = H * 0.18;
      const er = Math.min(W, H) * 0.09;
      ctx.fillStyle = '#2a6ad8';
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#4fc24a';
      ctx.beginPath();
      ctx.ellipse(ex - er * 0.3, ey - er * 0.2, er * 0.35, er * 0.25, 0.5, 0, Math.PI * 2);
      ctx.ellipse(ex + er * 0.35, ey + er * 0.3, er * 0.3, er * 0.2, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,20,.45)';
      ctx.beginPath();
      ctx.arc(ex + er * 0.35, ey + er * 0.15, er, 0, Math.PI * 2);
      ctx.fill();
    } else if (wi === 2) {
      // lava glow + volcano
      const vx = W * 0.65 + par(0.08);
      ctx.fillStyle = theme.far;
      ctx.beginPath();
      ctx.moveTo(vx - W * 0.5, gy);
      ctx.lineTo(vx - W * 0.06, gy - H * 0.45);
      ctx.lineTo(vx + W * 0.06, gy - H * 0.45);
      ctx.lineTo(vx + W * 0.5, gy);
      ctx.fill();
      const glow = 0.6 + 0.3 * Math.sin(this.clock * 3);
      ctx.fillStyle = `rgba(255,120,30,${glow})`;
      ctx.beginPath();
      ctx.ellipse(vx, gy - H * 0.45, W * 0.06, H * 0.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255,90,20,${glow * 0.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(vx - W * 0.02, gy - H * 0.44);
      ctx.quadraticCurveTo(vx - W * 0.08, gy - H * 0.3, vx - W * 0.12, gy - H * 0.15);
      ctx.stroke();
    } else {
      // sun
      ctx.fillStyle = wi === 1 ? 'rgba(255,255,240,.9)' : '#fff6a8';
      ctx.beginPath();
      ctx.arc(W * 0.82 + par(0.02), H * 0.15, Math.min(W, H) * 0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,200,.25)';
      ctx.beginPath();
      ctx.arc(W * 0.82 + par(0.02), H * 0.15, Math.min(W, H) * 0.1, 0, Math.PI * 2);
      ctx.fill();
      // clouds
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      const span = (levelWidth + 40) * cam.s * 0.5;
      for (const c of this.clouds) {
        const x = (((c.x + this.clock * 0.3) * cam.s * 0.5 + par(0.5)) % span + span) % span - 60;
        const y = toScreenY(cam, c.y);
        const r = cam.s * c.s;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.arc(x + r * 1.1, y - r * 0.4, r * 1.2, 0, Math.PI * 2);
        ctx.arc(x + r * 2.2, y, r * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // far hills / mountains
    const layer = (f: number, color: string, amp: number, base: number, jag: boolean, snowCap: boolean) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      const off = par(f);
      for (let x = 0; x <= W + 20; x += 20) {
        const wx = (x - off) / 90;
        const h = jag
          ? Math.abs(Math.sin(wx * 0.9)) * amp + Math.abs(Math.sin(wx * 2.3 + 1)) * amp * 0.35
          : Math.sin(wx) * amp * 0.5 + Math.sin(wx * 0.37 + 2) * amp * 0.5 + amp * 0.5;
        ctx.lineTo(x, gy - base - h);
      }
      ctx.lineTo(W + 20, gy);
      ctx.fill();
      if (snowCap) {
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        for (let x = 0; x <= W + 20; x += 20) {
          const wx = (x - off) / 90;
          const h = Math.abs(Math.sin(wx * 0.9)) * amp + Math.abs(Math.sin(wx * 2.3 + 1)) * amp * 0.35;
          if (h > amp * 0.85) ctx.fillRect(x - 10, gy - base - h, 20, 8);
        }
      }
    };
    const jag = wi === 1 || wi === 2;
    layer(0.15, theme.far, H * 0.16, H * 0.05, jag, wi === 1);
    layer(0.3, theme.near, H * 0.08, 0, wi === 3, false);
    if (theme.stars) {
      // craters on the near layer
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (let i = 0; i < 6; i++) {
        const x = ((i * 230 + par(0.3)) % (W + 200) + W + 200) % (W + 200) - 100;
        ctx.beginPath();
        ctx.ellipse(x, gy - 8, 40, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawGroundDetail(cam: Camera, theme: WorldTheme) {
    const { ctx } = this;
    const gy = cam.groundY;
    const wi = WORLDS.indexOf(theme);
    if (wi === 0) {
      ctx.strokeStyle = '#3f9a34';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const start = Math.floor(cam.x) - 1;
      for (let x = start; x < start + cam.W / cam.s + 2; x += 0.5) {
        const sx = toScreenX(cam, x);
        ctx.moveTo(sx, gy + 2);
        ctx.lineTo(sx + 3, gy - 5 - ((x * 7) % 3));
      }
      ctx.stroke();
    } else if (wi === 2) {
      // lava cracks
      const glow = 0.5 + 0.3 * Math.sin(this.clock * 2);
      ctx.strokeStyle = `rgba(255,100,20,${glow})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const start = Math.floor(cam.x / 3) * 3 - 3;
      for (let x = start; x < start + cam.W / cam.s + 6; x += 3) {
        const sx = toScreenX(cam, x);
        ctx.moveTo(sx, gy + 6);
        ctx.lineTo(sx + 10, gy + 18);
        ctx.lineTo(sx + 4, gy + 30);
      }
      ctx.stroke();
    }
  }

  private drawRock(cam: Camera, t: Thing, theme: WorldTheme) {
    const { ctx } = this;
    const p = t.body.getPosition();
    ctx.save();
    ctx.translate(toScreenX(cam, p.x), toScreenY(cam, p.y));
    ctx.rotate(-t.body.getAngle());
    const w = t.w * cam.s;
    const h = t.h * cam.s;
    ctx.fillStyle = theme.stars ? '#6a6a76' : WORLDS.indexOf(theme) === 2 ? '#3a2220' : WORLDS.indexOf(theme) === 1 ? '#7a8ca4' : '#8a7460';
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(10, h / 3));
    ctx.fill();
    ctx.fillStyle = theme.groundTop;
    roundRect(ctx, -w / 2, -h / 2, w, Math.min(h, cam.s * 0.3), 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    for (let i = 0; i < Math.floor(t.w); i++) {
      ctx.beginPath();
      ctx.arc(-w / 2 + (i + 0.5) * cam.s, ((i * 37) % 10) / 10 * h * 0.5, cam.s * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawThing(cam: Camera, t: Thing, sim: Sim) {
    const { ctx } = this;
    const p = t.body.getPosition();
    const sx = toScreenX(cam, p.x);
    const sy = toScreenY(cam, p.y);
    if (sx < -200 || sx > cam.W + 200) return;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-t.body.getAngle());
    const s = cam.s;
    const flash = t.hurtT < 0.08;
    if (t.kind === 'block') this.drawBlock(t, s, flash);
    else if (t.kind === 'ball') this.drawBall(t, s);
    else if (t.kind === 'tnt') this.drawTnt(t, s, flash);
    else if (t.kind === 'goo') {
      ctx.rotate(t.body.getAngle()); // grumblins stay upright-ish: draw eyes facing the bot
      this.drawGoo(t, s, sim, flash, p.x, p.y);
    } else if (t.kind === 'bot') this.drawBot(t.bot!, t.r * s, t.body.getAngle(), !!t.big, !t.used && sim.activeBot === t);
    ctx.restore();
  }

  private drawBlock(t: Thing, s: number, flash: boolean) {
    const { ctx } = this;
    const w = t.w * s;
    const h = t.h * s;
    const mat = t.mat as string;
    const [base, dark, light] = MAT_COLORS[mat];
    const r = Math.min(3, w / 4, h / 4);
    if (mat === 'ice') {
      ctx.fillStyle = 'rgba(170,230,255,.75)';
      roundRect(ctx, -w / 2, -h / 2, w, h, r);
      ctx.fill();
      ctx.strokeStyle = '#e8fbff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath();
      const m = Math.min(w, h);
      ctx.moveTo(-w / 2 + m * 0.2, -h / 2 + m * 0.5);
      ctx.lineTo(-w / 2 + m * 0.5, -h / 2 + m * 0.2);
      ctx.stroke();
    } else {
      ctx.fillStyle = dark;
      roundRect(ctx, -w / 2, -h / 2, w, h, r);
      ctx.fill();
      ctx.fillStyle = base;
      roundRect(ctx, -w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, r);
      ctx.fill();
      if (mat === 'wood') {
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1;
        ctx.beginPath();
        const along = w > h;
        const n = Math.max(1, Math.floor((along ? h : w) / 6));
        for (let i = 1; i <= n; i++) {
          const f = i / (n + 1);
          if (along) {
            ctx.moveTo(-w / 2 + 3, -h / 2 + h * f);
            ctx.lineTo(w / 2 - 3, -h / 2 + h * f + Math.sin(i * 3) * 1.5);
          } else {
            ctx.moveTo(-w / 2 + w * f, -h / 2 + 3);
            ctx.lineTo(-w / 2 + w * f + Math.sin(i * 3) * 1.5, h / 2 - 3);
          }
        }
        ctx.stroke();
      } else {
        // stone bricks
        ctx.fillStyle = light;
        ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, Math.max(2, h * 0.15));
        ctx.fillStyle = dark;
        const dots = Math.max(1, Math.floor((w * h) / 120));
        for (let i = 0; i < dots; i++) {
          const fx = ((t.id * 13 + i * 37) % 100) / 100 - 0.5;
          const fy = ((t.id * 7 + i * 53) % 100) / 100 - 0.5;
          ctx.fillRect(fx * (w - 6), fy * (h - 6), 2, 2);
        }
      }
    }
    // cracks as it gets hurt
    const hurt = 1 - t.hp / t.maxHp;
    if (hurt > 0.3) {
      ctx.strokeStyle = mat === 'ice' ? 'rgba(255,255,255,.95)' : 'rgba(30,15,5,.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const n = hurt > 0.65 ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const seed = t.id * 31 + i * 17;
        let x = (((seed * 7) % 100) / 100 - 0.5) * w * 0.6;
        let y = (((seed * 11) % 100) / 100 - 0.5) * h * 0.6;
        ctx.moveTo(x, y);
        for (let k = 0; k < 3; k++) {
          x += (((seed * (k + 3)) % 9) - 4) * Math.min(w, h) * 0.08 + w * 0.08;
          y += (((seed * (k + 5)) % 9) - 4) * Math.min(w, h) * 0.08;
          ctx.lineTo(Math.max(-w / 2, Math.min(w / 2, x)), Math.max(-h / 2, Math.min(h / 2, y)));
        }
      }
      ctx.stroke();
    }
    if (flash) {
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      roundRect(ctx, -w / 2, -h / 2, w, h, r);
      ctx.fill();
    }
  }

  private drawBall(t: Thing, s: number) {
    const { ctx } = this;
    const r = t.r * s;
    const [base, dark, light] = MAT_COLORS[t.mat as string];
    ctx.fillStyle = t.mat === 'ice' ? 'rgba(220,245,255,.95)' : base;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(-r * 0.35, -r * 0.35, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.6, 0.3, 1.6);
    ctx.stroke();
  }

  private drawTnt(t: Thing, s: number, flash: boolean) {
    const { ctx } = this;
    const w = t.w * s;
    ctx.fillStyle = '#6a2a1a';
    roundRect(ctx, -w / 2, -w / 2, w, w, 3);
    ctx.fill();
    ctx.fillStyle = flash || Math.sin(this.clock * 6 + t.id) > 0.92 ? '#ff6a5a' : '#d63a2a';
    roundRect(ctx, -w / 2 + 2, -w / 2 + 2, w - 4, w - 4, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd23a';
    ctx.fillRect(-w / 2 + 2, -w * 0.14, w - 4, w * 0.28);
    ctx.fillStyle = '#2a0a04';
    ctx.font = `900 ${Math.max(7, w * 0.26)}px ui-rounded, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);
    ctx.textBaseline = 'alphabetic';
  }

  private drawGoo(t: Thing, s: number, sim: Sim, flash: boolean, wx: number, wy: number) {
    const { ctx } = this;
    const r = t.r * s;
    const v = t.body.getLinearVelocity();
    const squash = 1 + Math.min(0.15, v.length() * 0.02);
    const wob = Math.sin(this.clock * 3 + t.id) * 0.04;
    const hurt = 1 - t.hp / t.maxHp;
    ctx.save();
    ctx.scale(squash - wob, 1 / squash + wob);
    // body
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, flash ? '#ffffff' : '#b8ff7a');
    g.addColorStop(1, flash ? '#d0ffd0' : t.big ? '#3f9a22' : '#5cc236');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a6a14';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.stroke();
    // little horns
    ctx.fillStyle = '#e8e0a0';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sgn * r * 0.35, -r * 0.88);
      ctx.lineTo(sgn * r * 0.55, -r * 1.25);
      ctx.lineTo(sgn * r * 0.65, -r * 0.75);
      ctx.fill();
    }
    // eyes look at the newest bot (or the cannon)
    let lx = CANNON.x - wx;
    let ly = CANNON.y - wy;
    if (sim.bots.length) {
      const bp = sim.bots[sim.bots.length - 1].body.getPosition();
      lx = bp.x - wx;
      ly = bp.y - wy;
    }
    const ll = Math.hypot(lx, ly) || 1;
    const ex = (lx / ll) * r * 0.1;
    const ey = (-ly / ll) * r * 0.1;
    const blink = Math.sin(this.clock * 1.3 + t.id * 2) > 0.985;
    for (const sgn of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(sgn * r * 0.33, -r * 0.15, r * 0.24, blink ? r * 0.03 : r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = '#1a1a1a';
        ctx.beginPath();
        ctx.arc(sgn * r * 0.33 + ex, -r * 0.12 + ey, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // grumpy brows
    ctx.strokeStyle = '#1f4a10';
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.5);
    ctx.lineTo(-r * 0.12, -r * 0.36);
    ctx.moveTo(r * 0.58, -r * 0.5);
    ctx.lineTo(r * 0.12, -r * 0.36);
    ctx.stroke();
    // mouth: grin, or "O" when scared/hurt
    ctx.fillStyle = '#1f3a10';
    ctx.beginPath();
    if (hurt > 0.2 || v.length() > 2) ctx.ellipse(0, r * 0.38, r * 0.16, r * 0.2, 0, 0, Math.PI * 2);
    else {
      ctx.moveTo(-r * 0.35, r * 0.3);
      ctx.quadraticCurveTo(0, r * 0.62, r * 0.35, r * 0.3);
      ctx.closePath();
    }
    ctx.fill();
    if (!(hurt > 0.2 || v.length() > 2)) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(-r * 0.2, r * 0.3, r * 0.12, r * 0.1);
      ctx.fillRect(r * 0.08, r * 0.3, r * 0.12, r * 0.1);
    }
    // the boss wears a crown
    if (t.big || t.king) {
      ctx.fillStyle = '#ffd23a';
      ctx.strokeStyle = '#a07a10';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.82);
      ctx.lineTo(-r * 0.55, -r * 1.3);
      ctx.lineTo(-r * 0.25, -r * 1.05);
      ctx.lineTo(0, -r * 1.4);
      ctx.lineTo(r * 0.25, -r * 1.05);
      ctx.lineTo(r * 0.55, -r * 1.3);
      ctx.lineTo(r * 0.5, -r * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff3a5a';
      ctx.beginPath();
      ctx.arc(0, -r * 1.0, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    // bruises
    if (hurt > 0.4) {
      ctx.fillStyle = 'rgba(80,40,120,.5)';
      ctx.beginPath();
      ctx.arc(r * 0.5, r * 0.15, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A bot at the origin with radius r (px). Used by the HUD too. */
  drawBot(kind: BotKind, r: number, angle: number, big: boolean, ready: boolean, c: CanvasRenderingContext2D = this.ctx) {
    const color = BOT_INFO[kind].color;
    c.save();
    // glow when the power is ready to use
    if (ready) {
      c.fillStyle = `rgba(255,255,255,${0.25 + 0.2 * Math.sin(this.clock * 10)})`;
      c.beginPath();
      c.arc(0, 0, r * 1.45, 0, Math.PI * 2);
      c.fill();
    }
    if (kind === 'zoom') {
      // fins
      c.save();
      c.rotate(-angle);
      c.fillStyle = '#e05a1a';
      c.beginPath();
      c.moveTo(-r * 0.6, -r * 0.7);
      c.lineTo(-r * 1.3, -r * 1.1);
      c.lineTo(-r * 0.9, -r * 0.2);
      c.moveTo(-r * 0.6, r * 0.7);
      c.lineTo(-r * 1.3, r * 1.1);
      c.lineTo(-r * 0.9, r * 0.2);
      c.fill();
      c.restore();
    }
    // shell
    const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, lighten(color));
    g.addColorStop(1, color);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,.55)';
    c.lineWidth = Math.max(1.5, r * 0.09);
    c.stroke();
    // metal band
    c.save();
    c.rotate(-angle * 0.15);
    c.strokeStyle = 'rgba(255,255,255,.35)';
    c.lineWidth = r * 0.12;
    c.beginPath();
    c.arc(0, 0, r * 0.82, Math.PI * 0.9, Math.PI * 1.35);
    c.stroke();
    c.restore();
    // visor with one big eye (always faces right-ish)
    c.fillStyle = '#1a1e2a';
    roundRect(c, -r * 0.15, -r * 0.45, r * 0.95, r * 0.6, r * 0.25);
    c.fill();
    const eyeCol = kind === 'kaboom' ? '#ff4a2a' : '#7af0ff';
    c.fillStyle = eyeCol;
    c.shadowColor = eyeCol;
    c.shadowBlur = r * 0.6;
    c.beginPath();
    c.arc(r * 0.33, -r * 0.15, r * 0.17, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    // antenna
    c.strokeStyle = '#2a2a2a';
    c.lineWidth = Math.max(1, r * 0.08);
    c.beginPath();
    c.moveTo(-r * 0.2, -r * 0.92);
    c.lineTo(-r * 0.35, -r * 1.35);
    c.stroke();
    c.fillStyle = kind === 'kaboom' ? (Math.sin(this.clock * 20) > 0 ? '#ffd23a' : '#ff3a1a') : '#ffd23a';
    c.beginPath();
    c.arc(-r * 0.35, -r * 1.38, r * 0.14, 0, Math.PI * 2);
    c.fill();
    if (kind === 'chonk') {
      c.fillStyle = 'rgba(255,140,200,.7)';
      c.beginPath();
      c.arc(r * 0.6, r * 0.35, r * 0.15, 0, Math.PI * 2);
      c.fill();
      if (big) {
        // angry brow when huge
        c.strokeStyle = '#1a1a1a';
        c.lineWidth = r * 0.08;
        c.beginPath();
        c.moveTo(r * 0.05, -r * 0.55);
        c.lineTo(r * 0.6, -r * 0.4);
        c.stroke();
      }
    }
    if (kind === 'trio') {
      c.fillStyle = '#fff';
      c.font = `900 ${r * 0.6}px ui-rounded, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.fillText('3', -r * 0.45, r * 0.62);
    }
    c.restore();
  }

  private drawCannon(cam: Camera, aim: { dx: number; dy: number; power: number } | null, next: BotKind | null) {
    const { ctx } = this;
    const bx = toScreenX(cam, CANNON.x - 0.4);
    const by = cam.groundY;
    const s = cam.s;
    let ang = 0.6;
    if (aim && (aim.dx || aim.dy)) ang = Math.atan2(-aim.dy, -aim.dx);
    else if (this.lastAng !== null) ang = this.lastAng;
    this.lastAng = ang;
    const px = toScreenX(cam, CANNON.x - 0.4);
    const py = toScreenY(cam, CANNON.y - 0.15);
    // barrel
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-ang);
    const recoil = aim ? -aim.power * s * 0.35 : 0;
    ctx.fillStyle = '#3a4258';
    roundRect(ctx, recoil - s * 0.2, -s * 0.38, s * 1.6, s * 0.76, s * 0.18);
    ctx.fill();
    ctx.fillStyle = '#5a6684';
    roundRect(ctx, recoil - s * 0.2, -s * 0.38, s * 1.6, s * 0.22, s * 0.1);
    ctx.fill();
    ctx.fillStyle = '#ffd23a';
    ctx.fillRect(recoil + s * 1.2, -s * 0.42, s * 0.22, s * 0.84);
    // the next bot peeking out of the barrel
    if (next) {
      ctx.save();
      ctx.translate(recoil + s * 1.15, 0);
      ctx.rotate(ang);
      this.drawBot(next, s * 0.3, 0, false, false);
      ctx.restore();
    }
    ctx.restore();
    // base: wheels and body
    ctx.fillStyle = '#2a2f40';
    roundRect(ctx, bx - s * 0.9, by - s * 0.9, s * 1.8, s * 0.9, s * 0.25);
    ctx.fill();
    ctx.fillStyle = '#ff4d4d';
    ctx.fillRect(bx - s * 0.9, by - s * 0.65, s * 1.8, s * 0.12);
    for (const ox of [-0.55, 0.55]) {
      ctx.fillStyle = '#1a1a22';
      ctx.beginPath();
      ctx.arc(bx + ox * s, by - s * 0.18, s * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8a8aa0';
      ctx.beginPath();
      ctx.arc(bx + ox * s, by - s * 0.18, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // power meter while aiming
    if (aim) {
      const w = s * 2;
      const x = bx - w / 2;
      const y = by + s * 0.25;
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      roundRect(ctx, x, y, w, s * 0.3, 4);
      ctx.fill();
      const pg = ctx.createLinearGradient(x, 0, x + w, 0);
      pg.addColorStop(0, '#5bd36a');
      pg.addColorStop(0.6, '#ffd23a');
      pg.addColorStop(1, '#ff4a3a');
      ctx.fillStyle = pg;
      roundRect(ctx, x + 2, y + 2, (w - 4) * aim.power, s * 0.3 - 4, 3);
      ctx.fill();
    }
  }
  private lastAng: number | null = null;

  private drawBit(cam: Camera, b: Bit) {
    const { ctx } = this;
    const sx = toScreenX(cam, b.x);
    const sy = toScreenY(cam, b.y);
    const f = Math.max(0, b.life / b.max);
    if (b.kind === 'smoke') {
      ctx.fillStyle = b.color;
      ctx.globalAlpha = f * 0.55;
      ctx.beginPath();
      ctx.arc(sx, sy, b.w * cam.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }
    if (b.kind === 'chunk') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(b.a);
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.fillStyle = b.color;
      ctx.fillRect((-b.w * cam.s) / 2, (-b.h * cam.s) / 2, b.w * cam.s, b.h * cam.s);
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = Math.min(1, f * 1.5);
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.5, b.w * cam.s), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private drawBoom(cam: Camera, b: Boom) {
    const { ctx } = this;
    const sx = toScreenX(cam, b.x);
    const sy = toScreenY(cam, b.y);
    const f = b.life / 0.7;
    const R = b.r * cam.s;
    // shockwave ring
    ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - f)})`;
    ctx.lineWidth = 6 * (1 - f) + 1;
    ctx.beginPath();
    ctx.arc(sx, sy, R * (0.3 + f), 0, Math.PI * 2);
    ctx.stroke();
    // fireball
    const fr = R * (0.25 + 0.6 * Math.min(1, f * 3)) * (1 - f * 0.5);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fr);
    g.addColorStop(0, `rgba(255,255,220,${1 - f})`);
    g.addColorStop(0.4, `rgba(255,200,60,${1 - f})`);
    g.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function lighten(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 90);
  const g = Math.min(255, ((n >> 8) & 255) + 90);
  const b = Math.min(255, (n & 255) + 90);
  return `rgb(${r},${g},${b})`;
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
