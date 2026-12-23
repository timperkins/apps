import { write } from '../../../shared/icons';
import { body, drawRobot, gadget, maxHp, type Build } from './parts';
import { weather, type Mood } from '../../../shared/levels';
import { ARENA, F, PIT_OPEN, PIT_START, SAW_R, sawsAt, type Snap } from './sim';
import { sfx } from './audio';
import { fillOf, finish, glow, puff, shadow, solid, tube } from '../../../shared/real';

// Drawing the arena from snapshots, and reading the stick and buttons.

interface Shown {
  x: number;
  y: number;
  a: number;
  hp: number;
  flags: number;
  swing: number;
  /** When it went out, for the KO and falling animations. */
  outT: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  text?: string;
}

const MID = ARENA / 2;
const FLOOR_SCALE = 1.4;

export class View {
  private ctx: CanvasRenderingContext2D;
  private snap: Snap | null = null;
  private shown = new Map<number, Shown>();
  private parts: Particle[] = [];
  private cam = { x: MID, y: MID, s: 1 };
  private clock = 0;
  private lastCount = 99;
  /** Smooth toward snapshots (for guests, whose snapshots come 20 times a second). */
  smooth = false;
  /** Big saws rolling round the floor, and the weather, in tournament fights. */
  saws = 0;
  /** Full armor of a robot, when it isn't what its parts add up to. */
  maxOf?: (id: number) => number | undefined;
  mood: Mood = 'day';

  constructor(
    private canvas: HTMLCanvasElement,
    private builds: Map<number, Build>,
    private myId: number,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  push(s: Snap) {
    for (const [kind, x, y] of s.e) this.event(kind, x, y);
    for (const [id, x, y, a, hp, flags, swing] of s.r) {
      const prev = this.shown.get(id);
      const ang = a / 100;
      if (!prev || !this.smooth) {
        const outT = prev && prev.flags & F.alive && !(flags & F.alive) ? this.clock : prev?.outT ?? -1;
        this.shown.set(id, { x: prev && this.smooth ? prev.x : x, y: prev && this.smooth ? prev.y : y, a: ang, hp, flags, swing: swing / 100, outT });
      } else {
        if (prev.flags & F.alive && !(flags & F.alive)) prev.outT = this.clock;
        prev.hp = hp;
        prev.flags = flags;
        prev.swing = swing / 100;
        (prev as Shown & { tx?: number }).tx = x;
        (prev as Shown & { ty?: number }).ty = y;
        (prev as Shown & { ta?: number }).ta = ang;
      }
    }
    this.snap = s;
  }

  me() {
    return this.shown.get(this.myId);
  }

  private event(kind: number, x: number, y: number) {
    const burst = (n: number, color: string, speed: number, size: number, life = 0.5) => {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2,
          v = speed * (0.3 + Math.random());
        this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color, size });
      }
    };
    const near = (r: number) => {
      const m = this.me();
      return !m || Math.hypot(m.x - x, m.y - y) < r;
    };
    switch (kind) {
      case 0:
        burst(5, '#ffd84a', 260, 3, 0.3);
        if (near(500)) sfx.hit();
        break;
      case 1:
        burst(24, '#ff8a2a', 320, 7, 0.6);
        burst(10, '#555', 120, 12, 0.9);
        sfx.boom();
        break;
      case 2:
        burst(30, '#ffd84a', 380, 4, 0.8);
        burst(14, '#444', 120, 14, 1.2);
        this.parts.push({ x, y: y - 30, vx: 0, vy: -40, life: 1.4, max: 1.4, color: '#fff', size: 34, text: 'KO!' });
        sfx.ko();
        break;
      case 3:
        burst(6, '#8fe0ff', 200, 3, 0.3);
        if (near(500)) sfx.block();
        break;
      case 4:
        burst(10, '#ffef9a', 300, 3, 0.35);
        sfx.wall();
        break;
      case 5:
        burst(8, '#fff', 300, 3, 0.3);
        sfx.flip();
        break;
      case 6:
        if (near(600)) sfx.laser();
        break;
      case 7:
        sfx.rocket();
        break;
      case 8:
        burst(14, '#c9b48a', 240, 5, 0.45);
        sfx.smash();
        break;
      case 9:
        this.parts.push({ x, y: y - 30, vx: 0, vy: -40, life: 1.4, max: 1.4, color: '#ffb34a', size: 30, text: 'FELL!' });
        sfx.fell();
        break;
    }
  }

  frame(dt: number) {
    this.clock += dt;
    const { canvas, ctx } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    if (this.smooth) {
      const k = Math.min(1, dt * 14);
      for (const s of this.shown.values()) {
        const t = s as Shown & { tx?: number; ty?: number; ta?: number };
        if (t.tx === undefined) continue;
        if (Math.hypot(t.tx - s.x, t.ty! - s.y) > 200) (s.x = t.tx), (s.y = t.ty!);
        s.x += (t.tx - s.x) * k;
        s.y += (t.ty! - s.y) * k;
        let d = t.ta! - s.a;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        s.a += d * k;
      }
    }

    // camera: follow your robot; when you're out, show the whole arena
    const me = this.me();
    const meAlive = !!me && !!(me.flags & F.alive);
    const view = meAlive ? 720 : ARENA + 80;
    const ts = Math.min(w, h - 60) / view;
    let tx = meAlive ? me!.x : MID,
      ty = meAlive ? me!.y : MID;
    const halfW = w / 2 / ts,
      halfH = h / 2 / ts;
    const clamp = (v: number, half: number) => (half * 2 >= ARENA + 80 ? MID : Math.max(half - 40, Math.min(ARENA + 40 - half, v)));
    tx = clamp(tx, halfW);
    ty = clamp(ty, halfH);
    const k = Math.min(1, dt * 6);
    this.cam.s += (ts - this.cam.s) * k;
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0d1018';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(this.cam.s, this.cam.s);
    ctx.translate(-this.cam.x, -this.cam.y);
    this.drawArena();
    if (this.snap) this.drawThings();
    this.drawParticles(dt);
    ctx.restore();
    finish(ctx, w, h, 'rgba(255,220,170,0.1)', 0.6);
    weather(ctx, w, h, performance.now() / 1000, this.mood, 0, 0.5);
    this.drawOverlay(w, h);
  }

  private floor: HTMLCanvasElement | null = null;

  private drawArena() {
    if (!this.floor) {
      this.floor = document.createElement('canvas');
      this.floor.width = this.floor.height = Math.round((ARENA + 60) * FLOOR_SCALE);
      const g = this.floor.getContext('2d')!;
      g.scale(FLOOR_SCALE, FLOOR_SCALE);
      g.translate(30, 30);
      this.paintFloor(g);
    }
    this.ctx.drawImage(this.floor, -30, -30, ARENA + 60, ARENA + 60);
    this.drawPit();
  }

  /** The floor and walls never change, so they are painted once. */
  private paintFloor(ctx: CanvasRenderingContext2D) {
    // floor plates
    ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 250, '#66707c');
    ctx.fillRect(0, 0, ARENA, ARENA);
    // oil, scorch marks and scrapes from old fights
    for (let i = 0; i < 26; i++) puff(ctx, (i * 397) % ARENA, (i * 233 + i * i * 7) % ARENA, 60 + ((i * 41) % 90), i % 4 ? '#07080a' : '#5a3420', 0.42);
    ctx.lineWidth = 2;
    for (let i = 0; i < 40; i++) {
      const sx = (i * 271) % ARENA;
      const sy = (i * 157) % ARENA;
      ctx.strokeStyle = i % 2 ? 'rgba(210,216,222,0.16)' : 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + 30, sy + ((i * 13) % 50) - 25, sx + 40 + ((i * 29) % 70), sy + ((i * 37) % 80) - 40);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(8,10,14,0.8)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= ARENA; i += 125) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, ARENA);
      ctx.moveTo(0, i);
      ctx.lineTo(ARENA, i);
      ctx.stroke();
    }
    ctx.fillStyle = '#9aa2aa';
    for (let x = 0; x < ARENA; x += 125)
      for (let y = 0; y < ARENA; y += 125)
        for (const [dx, dy] of [
          [10, 10],
          [115, 10],
          [10, 115],
          [115, 115],
        ])
          ctx.fillRect(x + dx - 3, y + dy - 3, 6, 6);
    // pools of light from the lamps overhead
    for (const lx of [0.22, 0.78]) for (const ly of [0.22, 0.78]) glow(ctx, lx * ARENA, ly * ARENA, ARENA * 0.36, '#ffe2b0', 0.28);
    // spiky walls
    ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 160, '#c89a28');
    ctx.fillRect(-30, -30, ARENA + 60, 30);
    ctx.fillRect(-30, ARENA, ARENA + 60, 30);
    ctx.fillRect(-30, 0, 30, ARENA);
    ctx.fillRect(ARENA, 0, 30, ARENA);
    ctx.fillStyle = '#1a1a1a';
    for (let i = -30; i < ARENA + 30; i += 40) {
      for (const [x, y, w, h] of [
        [i, -30, 20, 30],
        [i + 20, ARENA, 20, 30],
      ])
        ctx.fillRect(x, y, w, h);
      if (i >= 0 && i < ARENA) {
        ctx.fillRect(-30, i, 30, 20);
        ctx.fillRect(ARENA, i + 20, 30, 20);
      }
    }
    ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 60);
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 6;
    const spikes = (x: number, y: number, dx: number, dy: number, nx: number, ny: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.lineTo(x + dx / 2 + nx * 16, y + dy / 2 + ny * 16);
      ctx.fill();
    };
    for (let i = 0; i < ARENA; i += 25) {
      spikes(i, 0, 25, 0, 0, 1);
      spikes(i, ARENA, 25, 0, 0, -1);
      spikes(0, i, 0, 25, 1, 0);
      spikes(ARENA, i, 0, 25, -1, 0);
    }
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
  }

  /** The pit: a closed hatch until it opens. */
  private drawPit() {
    const ctx = this.ctx;
    const pit = this.snap?.pit ?? 0;
    ctx.save();
    ctx.translate(MID, MID);
    if (!pit) {
      const t = this.snap?.t ?? -3;
      const warn = t > PIT_OPEN - 4 && Math.floor(t * 4) % 2 === 0;
      ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 180, warn ? '#8a3a1a' : '#4a525c');
      ctx.beginPath();
      ctx.arc(0, 0, PIT_START, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = warn ? '#ff7a2a' : '#ffcf33';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-PIT_START, 0);
      ctx.lineTo(PIT_START, 0);
      ctx.stroke();
      if (t > PIT_OPEN - 4) {
        ctx.font = '900 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        write(ctx, `PIT ${Math.ceil(PIT_OPEN - t)}`, 0, -12);
      }
      ctx.restore();
      return;
    }
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#ffcf33';
    ctx.setLineDash([22, 22]);
    ctx.beginPath();
    ctx.arc(0, 0, pit + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const g = ctx.createRadialGradient(0, 0, pit * 0.2, 0, 0, pit);
    g.addColorStop(0, '#000');
    g.addColorStop(0.75, '#140808');
    g.addColorStop(1, '#5a1a08');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, pit, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawThings() {
    const ctx = this.ctx;
    const s = this.snap!;
    for (const [x, y] of sawsAt(s.t, this.saws)) {
      // the slot it stands in, then the blade
      shadow(ctx, x + 4, y + 6, SAW_R * 2.4, SAW_R * 2.2, 0.8);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(this.clock * 14);
      const blade = new Path2D();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        blade.lineTo(Math.cos(a) * SAW_R * 0.84, Math.sin(a) * SAW_R * 0.84);
        blade.lineTo(Math.cos(a + 0.24) * SAW_R * 1.06, Math.sin(a + 0.24) * SAW_R * 1.06);
      }
      blade.closePath();
      solid(ctx, blade, fillOf(ctx, 'metal', 0, 0, 80, '#9aa3ad'), 6, 0.45);
      const hub = new Path2D();
      hub.arc(0, 0, SAW_R * 0.34, 0, Math.PI * 2);
      solid(ctx, hub, fillOf(ctx, 'metal', 0, 0, 50, '#a33a26'), 5, 0.3);
      ctx.restore();
    }
    for (const [x, y, armed] of s.m) {
      shadow(ctx, x + 3, y + 4, 19, 17, 0.8);
      const shell = new Path2D();
      shell.arc(x, y, 13, 0, Math.PI * 2);
      solid(ctx, shell, fillOf(ctx, 'metal', 0, 0, 60, '#4b4f45'), 6, 0.25);
      ctx.fillStyle = '#1b1c1e';
      for (let i = 0; i < 6; i++) ctx.fillRect(x + Math.cos(i * 1.047) * 10 - 1.5, y + Math.sin(i * 1.047) * 10 - 1.5, 3, 3);
      const on = armed && Math.floor(this.clock * 4) % 2;
      ctx.fillStyle = on ? '#ff5038' : '#5a1a14';
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      if (on) glow(ctx, x, y, 26, '#ff4a30', 0.8);
    }
    // robots: knocked-out ones first, underneath
    const order = [...this.shown.entries()].sort(([, a], [, b]) => (a.flags & F.alive) - (b.flags & F.alive));
    for (const [id, r] of order) {
      const b = this.builds.get(id);
      if (!b) continue;
      const alive = !!(r.flags & F.alive);
      const since = this.clock - r.outT;
      ctx.save();
      ctx.translate(r.x, r.y);
      if (!alive && r.flags & F.fell) {
        if (r.outT < 0 || since > 1) {
          ctx.restore();
          continue;
        }
        // spin down into the pit
        const k = 1 - since;
        ctx.scale(k, k);
        ctx.rotate(since * 8);
        ctx.globalAlpha = k;
      }
      if (alive) shadow(ctx, 7, 11, body(b).r * 1.5, body(b).r * 1.35, 0.9);
      ctx.rotate(r.a);
      if (!alive && !(r.flags & F.fell)) {
        ctx.globalAlpha = 0.9;
      }
      drawRobot(ctx, b, {
        t: this.clock,
        swing: r.swing,
        firing: !!(r.flags & F.firing),
        moving: !!(r.flags & F.moving),
        shield: !!(r.flags & F.shield),
        boost: !!(r.flags & F.boost),
        hurt: r.flags & F.hurt ? 1 : 0,
        wreck: !alive,
      });
      ctx.restore();
      if (!alive && !(r.flags & F.fell)) {
        for (let i = 0; i < 4; i++) {
          const u = (this.clock * 0.35 + i / 4) % 1;
          puff(ctx, r.x + Math.sin(i * 2 + u * 3) * 10 + u * 18, r.y - u * 70, 14 + u * 34, '#17171a', 0.6 * (1 - u));
        }
      }
      if (alive) this.drawTag(id, b, r);
    }
    for (const [kind, x, y, a] of s.s) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a / 100);
      if (kind === 0) {
        for (let i = 0; i < 5; i++) glow(ctx, -20 + i * 5.5, 0, 13, '#ff4ae0', 0.55);
        ctx.strokeStyle = '#fff0fc';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
      } else {
        for (let i = 4; i >= 0; i--) glow(ctx, -12 - i * 6 - Math.random() * 3, 0, 14 - i * 1.6, ['#fff3c8', '#ffc24a', '#ff8a20', '#c8480c', '#6a2a14'][i], 0.85);
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#5c2018';
          ctx.beginPath();
          ctx.moveTo(-3, s * 4);
          ctx.lineTo(-12, s * 10);
          ctx.lineTo(-10, s * 3);
          ctx.fill();
        }
        solid(ctx, tube([[-10, 0], [6, 0], [15, 0]], [10, 10, 1]), fillOf(ctx, 'metal', 0, 0, 40, '#b9bec4'), 4, 0.35);
        ctx.fillStyle = '#a32a1c';
        ctx.fillRect(3, -5, 3, 10);
      }
      ctx.restore();
    }
  }

  private drawTag(id: number, b: Build, r: Shown) {
    const ctx = this.ctx;
    const rad = body(b).r;
    const max = this.maxOf?.(id) ?? maxHp(b);
    const y = r.y - rad - 30;
    const isMe = id === this.myId;
    ctx.font = `bold ${isMe ? 17 : 15}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    const label = isMe ? `▼ ${b.name}` : b.name;
    write(ctx, label, r.x, y, undefined, 'stroke');
    ctx.fillStyle = isMe ? '#ffe066' : '#fff';
    write(ctx, label, r.x, y);
    const bw = 56,
      f = Math.max(0, r.hp / max);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(r.x - bw / 2 - 2, y + 6, bw + 4, 9);
    ctx.fillStyle = f > 0.5 ? '#5fe05a' : f > 0.25 ? '#ffc93a' : '#ff4a3a';
    ctx.fillRect(r.x - bw / 2, y + 8, bw * f, 5);
  }

  private drawParticles(dt: number) {
    const ctx = this.ctx;
    this.parts = this.parts.filter(p => (p.life -= dt) > 0);
    for (const p of this.parts) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      ctx.globalAlpha = Math.min(1, (p.life / p.max) * 1.5);
      if (p.text) {
        ctx.font = `900 ${p.size}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#000';
        write(ctx, p.text, p.x, p.y, undefined, 'stroke');
        ctx.fillStyle = p.color;
        write(ctx, p.text, p.x, p.y);
      } else {
        const smoke = p.color === '#555' || p.color === '#444';
        if (smoke) puff(ctx, p.x, p.y, p.size * 2.4, '#1c1c1e', 0.8);
        else {
          glow(ctx, p.x, p.y, p.size * 3, p.color, 0.8);
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - p.size / 4, p.y - p.size / 4, p.size / 2, p.size / 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawOverlay(w: number, h: number) {
    const ctx = this.ctx;
    const t = this.snap?.t ?? -3;
    let text = '';
    if (t < 0) {
      const n = Math.ceil(-t);
      text = String(n);
      if (n !== this.lastCount) {
        this.lastCount = n;
        sfx.beep();
      }
    } else if (t < 0.8) {
      text = 'FIGHT!';
      if (this.lastCount !== 0) {
        this.lastCount = 0;
        sfx.beep(true);
      }
    }
    if (text) {
      ctx.font = `900 ${Math.min(120, w * 0.25)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#000';
      write(ctx, text, w / 2, h * 0.4, undefined, 'stroke');
      ctx.fillStyle = '#ffcf33';
      write(ctx, text, w / 2, h * 0.4);
      ctx.textBaseline = 'alphabetic';
    }
  }
}

// ---- controls ----

export const pad = { x: 0, y: 0, atk: false, gad: 0 };
const keys = new Set<string>();
addEventListener('keydown', e => {
  if ((e.target as HTMLElement).tagName === 'INPUT') return;
  if (!keys.has(e.code) && ['ShiftLeft', 'ShiftRight', 'KeyE', 'KeyK'].includes(e.code)) pressGadget();
  keys.add(e.code);
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

let gadgetCd = 0;
let gadgetMax = 1;
let gadgetEl: HTMLElement | null = null;
function pressGadget() {
  if (gadgetCd > 0) return;
  pad.gad++;
  gadgetCd = gadgetMax;
  sfx.gadget();
}

/** The stick and buttons right now, keys and touch together. */
export function readInput() {
  let x = pad.x,
    y = pad.y;
  const kx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  const ky = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
  if (kx || ky) {
    const m = Math.hypot(kx, ky);
    x = kx / m;
    y = ky / m;
  }
  return { x, y, atk: pad.atk || keys.has('Space') || keys.has('KeyJ'), gad: pad.gad };
}

export function resetControls(b: Build) {
  pad.x = pad.y = 0;
  pad.atk = false;
  gadgetCd = 0;
  gadgetMax = gadget(b).cd;
  if (gadgetEl) {
    gadgetEl.textContent = gadget(b).emoji;
    gadgetEl.style.setProperty('--cd', '0');
  }
}

export function tickControls(dt: number) {
  gadgetCd = Math.max(0, gadgetCd - dt);
  gadgetEl?.style.setProperty('--cd', String(gadgetCd / gadgetMax));
}

export function bindControls(zone: HTMLElement, stick: HTMLElement, knob: HTMLElement, atk: HTMLElement, gad: HTMLElement) {
  gadgetEl = gad;
  let stickId = -1,
    ox = 0,
    oy = 0;
  const R = 55;
  zone.addEventListener('pointerdown', e => {
    if (stickId >= 0) return;
    e.preventDefault();
    stickId = e.pointerId;
    zone.setPointerCapture?.(e.pointerId);
    ox = e.clientX;
    oy = e.clientY;
    stick.style.left = ox + 'px';
    stick.style.top = oy + 'px';
    stick.hidden = false;
    knob.style.transform = 'translate(-50%,-50%)';
  });
  const move = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    let dx = e.clientX - ox,
      dy = e.clientY - oy;
    const m = Math.hypot(dx, dy);
    if (m > R) {
      dx = (dx / m) * R;
      dy = (dy / m) * R;
    }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const f = Math.hypot(dx, dy) / R;
    pad.x = f < 0.15 ? 0 : dx / R;
    pad.y = f < 0.15 ? 0 : dy / R;
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = -1;
    pad.x = pad.y = 0;
    stick.hidden = true;
  };
  zone.addEventListener('pointermove', move);
  zone.addEventListener('pointerup', up);
  zone.addEventListener('pointercancel', up);
  zone.addEventListener('lostpointercapture', up);

  const hold = (el: HTMLElement, on: () => void, off: () => void) => {
    el.addEventListener('pointerdown', e => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId);
      el.classList.add('down');
      on();
    });
    const stop = () => {
      el.classList.remove('down');
      off();
    };
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('lostpointercapture', stop);
    el.addEventListener('contextmenu', e => e.preventDefault());
  };
  hold(
    atk,
    () => (pad.atk = true),
    () => (pad.atk = false),
  );
  hold(gad, pressGadget, () => {});
}
