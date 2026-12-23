// Drawing the field. Everyone sees their own fort at the bottom: Red players see the field turned around.

import { write } from '../../../shared/icons';
import { weather, type Mood } from '../../../shared/levels';
import { BLOCK_HP, Ev, H, HP, MID, R, BALL_R, TEAM_COLORS, W, buildRows, type Event, type Member, type Snap, type Team } from './world';
import { fillOf, finish, person, puff, shadow, sphere } from '../../../shared/real';

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
}

export interface Stick {
  /** Screen centre of the pad, and how far the knob is pushed (-1..1). */
  cx: number;
  cy: number;
  r: number;
  kx: number;
  ky: number;
  on: boolean;
}

export interface Extra {
  myId: number;
  myTeam: Team;
  me: { x: number; y: number } | null;
  /** Seconds since the snapshot was made, to move snowballs on. */
  age: number;
  aim: { x: number; y: number } | null;
  buildMode: boolean;
  hover: { cx: number; cy: number; ok: boolean } | null;
  stick: Stick | null;
}

export class Renderer {
  mood: Mood = 'day';
  ctx: CanvasRenderingContext2D;
  w = 0;
  h = 0;
  cs = 20;
  ox = 0;
  oy = 0;
  flip = false;
  private dpr = 1;
  private shown = new Map<number, { x: number; y: number }>();
  private puffs: Puff[] = [];
  private shake = 0;
  private flakes: { x: number; y: number; s: number; v: number }[] = [];

  constructor(public canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
    for (let i = 0; i < 60; i++) this.flakes.push({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2.5, v: 0.02 + Math.random() * 0.05 });
  }

  /** Fits the field into the screen, leaving room at the top for the scores and at the bottom for the controls. */
  layout(top: number, bottom: number) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const aw = this.w - 12,
      ah = this.h - top - bottom;
    this.cs = Math.max(8, Math.min(aw / W, ah / H));
    this.ox = (this.w - this.cs * W) / 2;
    this.oy = top + Math.max(0, (ah - this.cs * H) / 2);
  }

  /** World cell coordinates to screen pixels. */
  sx(x: number, y: number): [number, number] {
    if (this.flip) {
      x = W - x;
      y = H - y;
    }
    return [this.ox + x * this.cs, this.oy + y * this.cs];
  }

  /** Screen pixels to world cell coordinates. */
  toWorld(px: number, py: number): [number, number] {
    let x = (px - this.ox) / this.cs,
      y = (py - this.oy) / this.cs;
    if (this.flip) {
      x = W - x;
      y = H - y;
    }
    return [x, y];
  }

  reset() {
    this.shown.clear();
    this.puffs = [];
    this.shake = 0;
  }

  /** Puffs and shakes for what just happened. */
  effects(evs: Event[], myId: number) {
    for (const [k, x, y, id] of evs) {
      if (k === Ev.Hit) {
        this.burst(x, y, 10, '#ffffff', 3.5);
        if (id === myId) this.shake = 0.35;
      } else if (k === Ev.Chip) this.burst(x, y, 6, '#dcecff', 2.5);
      else if (k === Ev.Break) this.burst(x, y, 16, '#e8f3ff', 4);
      else if (k === Ev.Place) this.burst(x, y, 5, '#ffffff', 1.5);
      else if (k === Ev.Out) this.burst(x, y, 22, '#ffffff', 5);
    }
  }

  private burst(x: number, y: number, n: number, color: string, speed: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        v = speed * (0.3 + Math.random() * 0.7);
      const max = 0.35 + Math.random() * 0.35;
      this.puffs.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: max, max, size: 0.06 + Math.random() * 0.1, color });
    }
  }

  draw(snap: Snap, members: Member[], ex: Extra, dt: number) {
    const c = this.ctx,
      cs = this.cs;
    this.flip = ex.myTeam === 1;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // night sky around the field
    const sky = c.createLinearGradient(0, 0, 0, this.h);
    sky.addColorStop(0, '#0d1b3a');
    sky.addColorStop(1, '#22406e');
    c.fillStyle = sky;
    c.fillRect(0, 0, this.w, this.h);
    // snowy ground beyond the field, blue in the evening light
    c.globalAlpha = 0.5;
    c.fillStyle = fillOf(c, 'snow', this.ox, this.oy, 200, '#7f9cc8');
    c.fillRect(0, 0, this.w, this.h);
    c.globalAlpha = 1;

    c.save();
    if (this.shake > 0) {
      this.shake -= dt;
      const s = this.shake * 18;
      c.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    this.drawField(snap, ex);
    this.drawBlocks(snap.k);
    this.drawHover(ex);

    // kids: shadows first, then bodies
    const byId = new Map(members.map(m => [m.id, m]));
    const kids = snap.p.map(([id, x, y, hp]) => {
      let pos: { x: number; y: number };
      if (id === ex.myId && ex.me) pos = { x: ex.me.x, y: ex.me.y };
      else {
        const s = this.shown.get(id);
        if (!s || Math.hypot(s.x - x, s.y - y) > 3) pos = { x, y };
        else {
          const f = Math.min(1, dt * 14);
          pos = { x: s.x + (x - s.x) * f, y: s.y + (y - s.y) * f };
        }
      }
      this.shown.set(id, pos);
      return { id, x: pos.x, y: pos.y, hp, m: byId.get(id) };
    });
    // the lower ones on screen are drawn last so they sit in front
    kids.sort((a, b) => this.sx(a.x, a.y)[1] - this.sx(b.x, b.y)[1]);
    for (const k of kids) if (k.hp > 0) this.drawShadow(k.x, k.y, R * (k.m?.size ?? 1));
    this.drawAim(ex);
    for (const k of kids) if (k.m) this.drawKid(k.x, k.y, k.hp, k.m, k.id === ex.myId);

    // snowballs, carried on from the snapshot
    for (const [bx, by, vx, vy] of snap.b) {
      const x = bx + vx * ex.age,
        y = by + vy * ex.age;
      this.drawShadow(x + 0.12, y + 0.12, BALL_R * 0.9);
      const [px, py] = this.sx(x, y);
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(px, py, BALL_R * cs * 1.15, 0, Math.PI * 2);
      c.fill();
      sphere(c, px, py, BALL_R * cs * 1.15, 0.4);
    }

    // puffs
    this.puffs = this.puffs.filter(p => (p.life -= dt) > 0);
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.9;
      p.vy *= 0.9;
      const [px, py] = this.sx(p.x, p.y);
      c.globalAlpha = Math.max(0, p.life / p.max);
      puff(c, px, py, p.size * cs * 2.2, p.color, 0.9);
    }
    c.globalAlpha = 1;
    c.restore();

    finish(c, this.w, this.h, 'rgba(255,220,170,0.12)');
    weather(c, this.w, this.h, performance.now() / 1000, this.mood, 0, 0.6);
    this.drawSnowfall(dt);
    if (ex.stick) this.drawStick(ex.stick);
  }

  private drawField(snap: Snap, ex: Extra) {
    const c = this.ctx,
      cs = this.cs;
    const fw = W * cs,
      fh = H * cs;
    shadow(c, this.ox + fw / 2, this.oy + fh / 2, fw * 0.62, fh * 0.56, 0.6);
    c.fillStyle = fillOf(c, 'snow', this.ox, this.oy, cs * 6);
    this.roundRect(this.ox - 4, this.oy - 4, fw + 8, fh + 8, 10);
    c.fill();
    // each half tinted with its team's colour; yours is at the bottom
    for (const t of [0, 1] as Team[]) {
      const [x0, y0] = this.sx(0, t === 0 ? MID : 0);
      const [x1, y1] = this.sx(W, t === 0 ? H : MID);
      const g = c.createLinearGradient(0, Math.min(y0, y1), 0, Math.max(y0, y1));
      const col = TEAM_COLORS[t];
      const near = (t === 0) !== this.flip; // this half is at the bottom of the screen
      g.addColorStop(near ? 0 : 1, 'rgba(255,255,255,0)');
      g.addColorStop(near ? 1 : 0, col + '33');
      c.fillStyle = g;
      c.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
    }
    // build zone hint while building
    if (snap.ph === 'build') {
      const [r0, r1] = buildRows(ex.myTeam);
      const [ax, ay] = this.sx(0, r0),
        [bx, by] = this.sx(W, r1 + 1);
      c.strokeStyle = 'rgba(40,90,160,0.35)';
      c.setLineDash([6, 6]);
      c.lineWidth = 2;
      c.strokeRect(Math.min(ax, bx) + 2, Math.min(ay, by) + 2, Math.abs(bx - ax) - 4, Math.abs(by - ay) - 4);
      c.setLineDash([]);
    }
    // little bumps of snow for texture (fixed pattern)
    c.fillStyle = 'rgba(96,124,168,0.3)';
    for (let i = 0; i < 110; i++) {
      const x = ((i * 7.31) % W) + 0.2,
        y = ((i * 3.77) % H) + 0.3;
      const [px, py] = this.sx(x, y);
      c.beginPath();
      c.ellipse(px, py, cs * 0.09, cs * 0.14, (i % 7) * 0.2 - 0.6, 0, Math.PI * 2);
      c.fill();
    }
    // the middle line nobody can cross
    const [lx0, ly] = this.sx(0, MID),
      [lx1] = this.sx(W, MID);
    c.strokeStyle = '#7fa6d8';
    c.lineWidth = Math.max(2, cs * 0.08);
    c.setLineDash([cs * 0.35, cs * 0.25]);
    c.beginPath();
    c.moveTo(lx0, ly);
    c.lineTo(lx1, ly);
    c.stroke();
    c.setLineDash([]);
  }

  private drawBlocks(k: string) {
    const c = this.ctx,
      cs = this.cs;
    for (let i = 0; i < k.length; i++) {
      const hp = k.charCodeAt(i) - 48;
      if (hp <= 0) continue;
      const cx = i % W,
        cy = Math.floor(i / W);
      const [ax, ay] = this.sx(cx, cy),
        [bx, by] = this.sx(cx + 1, cy + 1);
      const x = Math.min(ax, bx),
        y = Math.min(ay, by);
      const shrink = (Math.max(0, BLOCK_HP - hp) * cs) / 14;
      const s = cs - 2 - shrink * 2;
      // shadow, then the block with a lit top
      shadow(c, x + cs * 0.62, y + cs * 0.72, s * 0.68, s * 0.6, 0.6);
      const g = c.createLinearGradient(0, y, 0, y + cs);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(1, hp > BLOCK_HP ? '#7fc4ea' : hp === BLOCK_HP ? '#cfe2fb' : hp === 2 ? '#c4d8f2' : '#b6c9e4');
      // packed snow with a sunny side and a blue shaded side
      c.fillStyle = fillOf(c, 'snow', x + i * 31, y + i * 17, cs * 3);
      this.roundRect(x + 1 + shrink, y + 1 + shrink, s, s, cs * 0.16);
      c.fill();
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = g;
      c.fill();
      c.globalCompositeOperation = 'source-over';
      const edge = c.createLinearGradient(x, y, x + cs * 0.5, y + cs);
      edge.addColorStop(0, 'rgba(255,250,240,0.7)');
      edge.addColorStop(0.35, 'rgba(255,255,255,0)');
      edge.addColorStop(1, 'rgba(40,66,118,0.6)');
      c.fillStyle = edge;
      c.fill();
      // cracks
      if (hp < BLOCK_HP) {
        c.strokeStyle = '#7a98c4';
        c.lineWidth = Math.max(1, cs * 0.04);
        c.beginPath();
        c.moveTo(x + cs * 0.3, y + cs * 0.2);
        c.lineTo(x + cs * 0.5, y + cs * 0.45);
        c.lineTo(x + cs * 0.4, y + cs * 0.75);
        if (hp === 1) {
          c.moveTo(x + cs * 0.5, y + cs * 0.45);
          c.lineTo(x + cs * 0.78, y + cs * 0.55);
          c.moveTo(x + cs * 0.65, y + cs * 0.2);
          c.lineTo(x + cs * 0.55, y + cs * 0.38);
        }
        c.stroke();
      }
    }
  }

  private drawHover(ex: Extra) {
    if (!ex.hover) return;
    const c = this.ctx,
      cs = this.cs;
    const [ax, ay] = this.sx(ex.hover.cx, ex.hover.cy),
      [bx, by] = this.sx(ex.hover.cx + 1, ex.hover.cy + 1);
    c.fillStyle = ex.hover.ok ? 'rgba(255,255,255,0.55)' : 'rgba(239,75,85,0.25)';
    c.strokeStyle = ex.hover.ok ? '#5a8fd8' : '#ef4b55';
    c.lineWidth = 2;
    c.setLineDash([4, 4]);
    this.roundRect(Math.min(ax, bx) + 2, Math.min(ay, by) + 2, cs - 4, cs - 4, cs * 0.2);
    c.fill();
    c.stroke();
    c.setLineDash([]);
  }

  private drawAim(ex: Extra) {
    if (!ex.aim || !ex.me || ex.buildMode) return;
    const c = this.ctx;
    const [ax, ay] = this.sx(ex.me.x, ex.me.y),
      [bx, by] = this.sx(ex.aim.x, ex.aim.y);
    c.strokeStyle = 'rgba(30,60,120,0.35)';
    c.lineWidth = Math.max(2, this.cs * 0.08);
    c.setLineDash([this.cs * 0.2, this.cs * 0.25]);
    c.beginPath();
    c.moveTo(ax, ay);
    c.lineTo(bx, by);
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.arc(bx, by, this.cs * 0.3, 0, Math.PI * 2);
    c.stroke();
  }

  private drawShadow(x: number, y: number, r: number) {
    const c = this.ctx;
    const [px, py] = this.sx(x, y);
    shadow(c, px + this.cs * 0.1, py + r * this.cs * 0.75, r * this.cs * 1.2, r * this.cs * 0.55, 0.6);
  }

  private lastAt = new Map<string, [number, number]>();
  private drawKid(x: number, y: number, hp: number, m: Member, me: boolean) {
    const c = this.ctx,
      cs = this.cs;
    const [px, py] = this.sx(x, y);
    const r = R * cs * (m.size ?? 1);
    const team = TEAM_COLORS[m.team];
    if (hp <= 0) {
      // knocked out: a little snow pile with a hat on top
      c.globalAlpha = 0.75;
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#a9c0de';
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(px, py + r * 0.3, r * 1.1, r * 0.6, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = team;
      c.beginPath();
      c.arc(px, py - r * 0.05, r * 0.42, Math.PI, 0);
      c.fill();
      c.globalAlpha = 1;
      return;
    }
    if (me) {
      c.strokeStyle = '#ffe066';
      c.lineWidth = Math.max(2, cs * 0.09);
      c.beginPath();
      c.ellipse(px, py + r * 0.75, r * 1.35, r * 0.62, 0, 0, Math.PI * 2);
      c.stroke();
    }
    // bundled up, looking toward the other team
    const away = (m.team === 0) !== this.flip;
    const old = this.lastAt.get(m.name) ?? [x, y];
    const gone = Math.hypot(x - old[0], y - old[1]);
    this.lastAt.set(m.name, [x, y]);
    const side = Math.abs(x - old[0]) > 0.004 ? Math.sign(x - old[0]) : 0;
    person(
      c,
      px,
      py + r * 1.05,
      r * 2.75,
      m.size
        ? { shirt: '#e4eef6', pants: '#d3e0ec', shoes: '#b9cadb', skin: '#8fa9c4', hair: '#f4f9fd', head: 1.5 }
        : { shirt: m.color, pants: '#39445a', shoes: '#3b2a20', hat: 'beanie', hatColor: team, head: 1.6 },
      { face: side, walk: performance.now() / 90, stride: gone > 0.003 ? 0.8 : 0 },
    );
    if (away && !side && !m.size) {
      // from behind you see the back of the hat
      const hy = py - r * 1.02;
      c.fillStyle = fillOf(c, 'cloth', 0, 0, r, team);
      c.beginPath();
      c.arc(px, hy, r * 0.42, 0, Math.PI * 2);
      c.fill();
      sphere(c, px, hy, r * 0.42, 0.2);
    }
    // name and hearts above
    const fs = Math.max(9, Math.min(13, cs * 0.42));
    c.font = `700 ${fs}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'bottom';
    const label = me ? 'You' : m.name;
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    write(c, label, px, py - r * 1.75, undefined, 'stroke');
    c.fillStyle = team;
    write(c, label, px, py - r * 1.75);
    const hs = Math.max(3, cs * 0.1);
    if (m.size) {
      // a giant has a health bar instead
      const w = r * 2.4;
      c.fillStyle = 'rgba(0,0,0,0.4)';
      c.fillRect(px - w / 2, py + r * 1.35, w, 6);
      c.fillStyle = '#ff3b5c';
      c.fillRect(px - w / 2, py + r * 1.35, (w * hp) / (m.hp ?? HP), 6);
      return;
    }
    const full = m.hp ?? HP;
    for (let i = 0; i < full; i++) {
      const hx = px + (i - (full - 1) / 2) * hs * 2.6;
      c.fillStyle = i < hp ? '#ff3b5c' : 'rgba(0,0,0,0.18)';
      c.beginPath();
      c.arc(hx, py + r * 1.45, hs, 0, Math.PI * 2);
      c.fill();
    }
  }

  private drawStick(s: Stick) {
    const c = this.ctx;
    c.globalAlpha = s.on ? 0.7 : 0.4;
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.strokeStyle = 'rgba(255,255,255,0.7)';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.arc(s.cx + s.kx * s.r * 0.6, s.cy + s.ky * s.r * 0.6, s.r * 0.42, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = 1;
  }

  private drawSnowfall(dt: number) {
    const c = this.ctx;
    c.fillStyle = 'rgba(255,255,255,0.7)';
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(f.y * 20) * 0.0006;
      if (f.y > 1) {
        f.y = 0;
        f.x = Math.random();
      }
      c.beginPath();
      c.arc(f.x * this.w, f.y * this.h, f.s, 0, Math.PI * 2);
      c.fill();
    }
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const c = this.ctx;
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
}
