import { write } from '../../../shared/icons';
import {
  COLS,
  DAY_LEN,
  DIRS,
  HOUSE_CX,
  HOUSE_CY,
  HOUSE_HP,
  ROWS,
  TILE,
  WORLD_H,
  WORLD_W,
  ZOMBIE_R,
  canBuildAt,
  clamp,
  farmActionAt,
  frontTile,
  ground,
  tileBuild,
  tileBuildHp,
  tileCrop,
  tileWet,
  type Ev,
} from './world';
import { weather, type Mood } from '../../../shared/levels';
import { bevel, crown, fillOf, finish, glow, outline, person, puff, shadow, solid } from '../../../shared/real';

// Drawing the farm, top-down, with the camera on you. At night it gets dark except
// around the farmers, the farmhouse and the pumpkin cannons.

export interface ZView {
  id: number;
  x: number;
  y: number;
  hp: number;
  kind: number;
  hit: boolean;
}

export interface FView {
  id: number;
  x: number;
  y: number;
  dir: number;
  swing: boolean;
  down: number;
  hearts: number;
  name: string;
  color: string;
}

export interface View {
  ph: number;
  tl: number;
  n: number;
  c: number;
  hh: number;
  g: number[];
  zombies: ZView[];
  farmers: FView[];
}

interface Pop {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
}
interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  color: string;
  size: number;
}
interface Shot {
  x: number;
  y: number;
  x2: number;
  y2: number;
  t: number;
}

const VEG = ['🥕', '🎃', '🌽', '🍅', '🥬', '🍆'];
const hash = (i: number) => {
  let h = i * 374761393;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

// a few trees around the edge of the farm, the same every time
const TREES: [number, number, number][] = [];
for (let i = 0; i < 70; i++) {
  const side = i % 4,
    r = hash(i + 7),
    off = 20 + hash(i + 99) * 90;
  const x = side === 0 ? -off : side === 1 ? WORLD_W + off : r * WORLD_W;
  const y = side === 2 ? -off : side === 3 ? WORLD_H + off : r * WORLD_H;
  TREES.push([x, y, 22 + hash(i + 3) * 16]);
}

export class Painter {
  mood: Mood = 'day';
  private ctx: CanvasRenderingContext2D;
  private dark = document.createElement('canvas');
  private dctx = this.dark.getContext('2d')!;
  private pops: Pop[] = [];
  private bits: Bit[] = [];
  private shots: Shot[] = [];
  private lastZ = new Map<number, [number, number, number]>();
  scale = 1;
  camX = 0;
  camY = 0;
  t = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = innerWidth,
      h = innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.dark.width = Math.round(w / 2);
    this.dark.height = Math.round(h / 2);
    this.scale = clamp(Math.min(w, h) / (TILE * 8.5), 0.55, 1.7) * dpr;
  }

  pop(x: number, y: number, text: string, color = '#fff') {
    this.pops.push({ x, y, text, color, t: 0 });
  }

  burst(x: number, y: number, color: string, n = 10, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        s = 40 + Math.random() * 120;
      this.bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0, color, size: size * (0.6 + Math.random()) });
    }
  }

  /** Little bursts and numbers for what just happened. */
  event(e: Ev) {
    switch (e.k) {
      case 'plant':
        this.burst(e.x, e.y, '#7a4e2d', 6, 3);
        this.pop(e.x, e.y - 10, `${e.n} 🪙`, '#ffd23f');
        break;
      case 'water':
        this.burst(e.x, e.y, '#6cc6ff', 12, 3);
        break;
      case 'harvest':
        this.burst(e.x, e.y, '#ffb43f', 10, 4);
        this.pop(e.x, e.y - 10, `+${e.n} 🪙`, '#ffd23f');
        break;
      case 'build':
        this.burst(e.x, e.y, '#a0703a', 8, 4);
        this.pop(e.x, e.y - 10, `${e.n} 🪙`, '#ffd23f');
        break;
      case 'kill':
        this.burst(e.x, e.y, e.n ? '#6fbf4a' : '#ff9d2e', 16, 5);
        if (e.n) this.pop(e.x, e.y - 16, `+${e.n} 🪙`, '#ffd23f');
        break;
      case 'chomp':
        this.burst(e.x, e.y, '#4caf50', 10, 4);
        this.pop(e.x, e.y - 10, 'CHOMP!', '#ff6b6b');
        break;
      case 'smash':
        this.burst(e.x, e.y, '#8b5a2b', 18, 5);
        break;
      case 'house':
        this.burst(e.x, e.y, '#c8553d', 4, 3);
        break;
      case 'down':
        this.pop(e.x, e.y - 24, 'BONK! 💫', '#ff6b6b');
        break;
      case 'ouch':
        this.pop(e.x, e.y - 24, 'Ouch!', '#ff9d9d');
        this.burst(e.x, e.y, '#ff4d4d', 6, 3);
        break;
      case 'shoot':
        if (e.x2 != null && e.y2 != null) this.shots.push({ x: e.x, y: e.y, x2: e.x2, y2: e.y2, t: 0 });
        break;
    }
  }

  /** How dark it is: 0 bright day, about 0.75 deep night. */
  darkness(v: View) {
    const NIGHT = 0.75;
    if (v.ph === 1) return v.tl < 2 ? NIGHT * (v.tl / 2) : NIGHT;
    if (v.tl < 6) return NIGHT * (1 - v.tl / 6);
    if (v.tl > DAY_LEN - 2 && v.n > 1) return NIGHT * ((v.tl - (DAY_LEN - 2)) / 2) * 0.5;
    return 0;
  }

  draw(v: View, me: FView | null, dt: number) {
    this.t += dt;
    const { ctx, canvas } = this;
    const s = this.scale;
    const vw = canvas.width / s,
      vh = canvas.height / s;
    // the camera follows you, and doesn't wander far past the farm
    const fx = me ? me.x : HOUSE_CX,
      fy = me ? me.y : HOUSE_CY;
    const pad = TILE * 1.5;
    this.camX = vw >= WORLD_W + pad * 2 ? WORLD_W / 2 - vw / 2 : clamp(fx - vw / 2, -pad, WORLD_W + pad - vw);
    this.camY = vh >= WORLD_H + pad * 2 ? WORLD_H / 2 - vh / 2 : clamp(fy - vh / 2, -pad, WORLD_H + pad - vh);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.setTransform(s, 0, 0, s, -this.camX * s, -this.camY * s);
    ctx.fillStyle = fillOf(ctx, 'leaves', 0, 0, 170);
    ctx.fillRect(this.camX, this.camY, vw, vh);

    this.drawGround(v);
    this.drawTargets(v, me);
    this.drawHouse(v);
    this.drawTiles(v);

    // farmers and zombies, back to front
    const things: { y: number; f: () => void }[] = [];
    for (const z of v.zombies) things.push({ y: z.y, f: () => this.drawZombie(z, dt) });
    for (const f of v.farmers) things.push({ y: f.y, f: () => this.drawFarmer(f, f === me) });
    things.sort((a, b) => a.y - b.y);
    for (const t of things) t.f();
    for (const [x, y, r] of TREES) this.drawTree(x, y, r);
    const seen = new Set(v.zombies.map(z => z.id));
    for (const id of this.lastZ.keys()) if (!seen.has(id)) this.lastZ.delete(id);

    this.drawFx(dt);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    finish(ctx, canvas.width, canvas.height);
    weather(ctx, canvas.width, canvas.height, this.t, this.mood, this.camX * s, v.ph ? 0.35 : 0.8);
    this.drawNight(v);
    // names on top of the dark
    ctx.setTransform(s, 0, 0, s, -this.camX * s, -this.camY * s);
    // zombie eyes glow in the dark
    if (this.darkness(v) > 0.2) {
      ctx.fillStyle = '#ff3b3b';
      ctx.shadowColor = '#ff0000';
      ctx.shadowBlur = 8;
      for (const z of v.zombies) {
        const a = this.lastZ.get(z.id)?.[2] ?? 0,
          r = ZOMBIE_R[z.kind] ?? 14;
        // two eyes side by side in the face, turned the way it walks
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(z.x + r * (0.35 * Math.cos(a) + 0.16 * side), z.y - r * 2.05, r * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of v.farmers) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      write(ctx, f.name, f.x, f.y - 34, undefined, 'stroke');
      ctx.fillStyle = f === me ? '#fff' : f.color;
      write(ctx, f.name, f.x, f.y - 34);
      if (f.down > 0) {
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillStyle = '#ffd23f';
        write(ctx, `💫 ${Math.ceil(f.down)}`, f.x, f.y - 50);
      }
    }
    this.drawPops(dt);
  }

  private drawGround(v: View) {
    const { ctx } = this;
    ctx.fillStyle = fillOf(ctx, 'grass', 0, 0, 130);
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let ty = 0; ty < ROWS; ty++)
      for (let tx = 0; tx < COLS; tx++) {
        const x = tx * TILE,
          y = ty * TILE,
          g = ground(tx, ty),
          i = ty * COLS + tx;
        if (g === 1) {
          ctx.fillStyle = fillOf(ctx, tileWet(v.g[i]) ? 'mud' : 'dirt', 0, 0, 120);
          ctx.fillRect(x, y, TILE, TILE);
          // plowed furrows: a dark trough and a sunlit ridge
          for (let r = 0; r < 3; r++) {
            const fy = y + 7 + r * 15;
            const fg = ctx.createLinearGradient(0, fy, 0, fy + 11);
            fg.addColorStop(0, 'rgba(15,8,3,0)');
            fg.addColorStop(0.45, 'rgba(15,8,3,0.6)');
            fg.addColorStop(0.55, 'rgba(255,214,160,0.22)');
            fg.addColorStop(1, 'rgba(255,214,160,0)');
            ctx.fillStyle = fg;
            ctx.fillRect(x, fy, TILE, 11);
          }
        } else {
          if (hash(i + 40) < 0.3) puff(ctx, x + hash(i) * TILE, y + hash(i + 5) * TILE, 40, i % 2 ? '#1d2a0c' : '#a99a55', 0.22);
          if (hash(i) < 0.35) {
            ctx.fillStyle = '#7f9440';
            const gx = x + 8 + hash(i + 1) * 30,
              gy = y + 8 + hash(i + 2) * 30;
            ctx.fillRect(gx, gy, 2, 6);
            ctx.fillRect(gx + 4, gy - 2, 2, 8);
            ctx.fillRect(gx + 8, gy + 1, 2, 5);
          }
        }
      }
    // the farm's edge
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, WORLD_W, WORLD_H);
  }

  /** The tile your action button works on, and where a fence or cannon would go. */
  private drawTargets(v: View, me: FView | null) {
    if (!me || me.down > 0) return;
    const { ctx } = this;
    const pulse = 0.6 + Math.sin(this.t * 6) * 0.3;
    if (farmActionAt(v.g, me.x, me.y)) {
      ctx.strokeStyle = `rgba(255,230,90,${pulse})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(Math.floor(me.x / TILE) * TILE + 2, Math.floor(me.y / TILE) * TILE + 2, TILE - 4, TILE - 4);
    }
    const [bx, by] = frontTile(me.x, me.y, me.dir);
    if (canBuildAt(v.g, bx, by)) {
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx * TILE + 3, by * TILE + 3, TILE - 6, TILE - 6);
      ctx.setLineDash([]);
    }
  }

  private drawHouse(v: View) {
    const { ctx } = this;
    const x = HOUSE_CX - TILE,
      y = HOUSE_CY - TILE,
      w = TILE * 2,
      h = TILE * 2;
    shadow(ctx, x + w * 0.6, y + h * 0.8, w * 0.85, h * 0.5, 0.85);
    // weathered red boards
    ctx.fillStyle = fillOf(ctx, 'wood', x, y, 50, '#b0483a');
    ctx.fillRect(x, y + h * 0.45, w, h * 0.55);
    bevel(ctx, x, y + h * 0.45, w, h * 0.55, 0.2, 0.5);
    ctx.fillStyle = '#f3e6c8';
    ctx.fillRect(x + w / 2 - 11, y + h - 26, 22, 26);
    ctx.fillStyle = fillOf(ctx, 'wood', x, y, 40);
    ctx.fillRect(x + w / 2 - 8, y + h - 22, 16, 22);
    // roof
    ctx.fillStyle = '#5b3a29';
    ctx.beginPath();
    ctx.moveTo(x - 6, y + h * 0.5);
    ctx.lineTo(x + w / 2, y - 6);
    ctx.lineTo(x + w + 6, y + h * 0.5);
    ctx.closePath();
    ctx.fill();
    // shingles, sunny on the left slope
    for (const side of [0, 1]) {
      ctx.fillStyle = fillOf(ctx, 'brick', x, y, 48, side ? '#4a3a30' : '#8a6c56');
      ctx.beginPath();
      ctx.moveTo(side ? x + w - 4 : x + 4, y + h * 0.46);
      ctx.lineTo(x + w / 2, y + 2);
      ctx.lineTo(x + w / 2, y + h * 0.46);
      ctx.fill();
    }
    // window glows at night
    if (v.ph === 1) for (const gx of [x + 17, x + w - 17]) glow(ctx, gx, y + h * 0.64, 34, '#ffb84a', 0.7);
    ctx.fillStyle = v.ph === 1 ? '#ffd86b' : '#5b7383';
    ctx.fillRect(x + 10, y + h * 0.58, 14, 12);
    ctx.fillRect(x + w - 24, y + h * 0.58, 14, 12);
    // health
    const f = v.hh / HOUSE_HP;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y - 16, w, 7);
    ctx.fillStyle = f > 0.5 ? '#5bd45b' : f > 0.25 ? '#ffc23f' : '#ff4d4d';
    ctx.fillRect(x + 1, y - 15, (w - 2) * f, 5);
  }

  private drawTiles(v: View) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < v.g.length; i++) {
      const e = v.g[i];
      if (!e) continue;
      const cx = ((i % COLS) + 0.5) * TILE,
        cy = (Math.floor(i / COLS) + 0.5) * TILE;
      const c = tileCrop(e);
      if (c === 1) {
        ctx.fillStyle = '#e8d29a';
        for (const [ox, oy] of [
          [-8, -4],
          [6, -6],
          [-2, 6],
          [9, 7],
        ]) {
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (c === 2) {
        ctx.font = '22px serif';
        write(ctx, '🌱', cx, cy);
      } else if (c === 3) {
        const bob = Math.sin(this.t * 3 + i) * 1.5;
        ctx.font = '30px serif';
        write(ctx, VEG[Math.floor(hash(i) * VEG.length)], cx, cy + bob);
      }
      if (c && tileWet(e)) {
        ctx.fillStyle = '#6cc6ff';
        ctx.beginPath();
        ctx.arc(cx + 15, cy - 15, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      const b = tileBuild(e);
      if (b === 1) this.drawFence(cx, cy, tileBuildHp(e));
      else if (b === 2) {
        ctx.fillStyle = '#6d4a2a';
        ctx.fillRect(cx - 18, cy + 4, 36, 14);
        ctx.font = '34px serif';
        write(ctx, '🎃', cx, cy - 2);
      }
      if (b && tileBuildHp(e) < 3) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(cx - 16, cy - 26, 32, 5);
        ctx.fillStyle = tileBuildHp(e) === 2 ? '#ffc23f' : '#ff4d4d';
        ctx.fillRect(cx - 15, cy - 25, (30 * tileBuildHp(e)) / 3, 3);
      }
    }
  }

  private drawFence(cx: number, cy: number, hp: number) {
    const { ctx } = this;
    shadow(ctx, cx + 5, cy + 14, 27, 8, 0.7);
    ctx.fillStyle = fillOf(ctx, 'wood', cx, cy, 40, hp === 1 ? '#9c8f80' : '#a8825c');
    ctx.fillRect(cx - 22, cy - 10, 44, 6);
    ctx.fillRect(cx - 22, cy + 4, 44, 6);
    ctx.fillStyle = fillOf(ctx, 'wood', cx, cy, 34, hp === 1 ? '#b5a894' : '#d0a478');
    for (const ox of [-18, -2, 14]) ctx.fillRect(cx + ox, cy - 18, 6, 34);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (const ox of [-18, -2, 14]) ctx.fillRect(cx + ox, cy + 12, 6, 4);
  }

  private drawTree(x: number, y: number, r: number) {
    const { ctx } = this;
    crown(ctx, x, y, r * 1.25, x + y);
  }

  private drawZombie(z: ZView, dt: number) {
    const { ctx } = this;
    const prev = this.lastZ.get(z.id);
    let ang = prev ? prev[2] : Math.atan2(HOUSE_CY - z.y, HOUSE_CX - z.x);
    if (prev && Math.hypot(z.x - prev[0], z.y - prev[1]) > 0.5) {
      const want = Math.atan2(z.y - prev[1], z.x - prev[0]);
      let d = want - ang;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      ang += d * Math.min(1, dt * 8);
    }
    this.lastZ.set(z.id, [z.x, z.y, ang]);
    const r = ZOMBIE_R[z.kind] ?? 14;
    const wob = Math.sin(this.t * 7 + z.id) * 0.15;
    ctx.save();
    ctx.translate(z.x, z.y);
    shadow(ctx, 5, r * 0.7, r * 1.3, r * 0.75, 0.75);
    const zx = Math.cos(ang);
    const rags = z.kind === 3 ? '#5a1f4a' : z.kind === 2 ? '#7a3a2a' : z.kind ? '#4b4358' : ['#6a5a44', '#4d5a66', '#5f4a4a'][z.id % 3];
    person(
      ctx,
      0,
      r,
      r * 3.5,
      {
        shirt: z.hit ? '#f4f4f4' : rags,
        pants: z.hit ? '#f4f4f4' : '#3a3730',
        skin: z.hit ? '#ffffff' : z.kind ? '#6d7f5c' : '#93a37c',
        hair: '#2a241c',
        shoes: '#241f1a',
        head: 1.4,
      },
      { face: Math.abs(zx) > 0.3 ? Math.sign(zx) : 0, walk: this.t * (z.kind === 2 ? 11 : z.kind === 3 ? 3 : 5) + z.id, stride: z.kind === 2 ? 0.9 : 0.55, pose: 'walk', lean: wob + 0.08 },
    );
    // torn, stained clothes and burning eyes
    ctx.fillStyle = 'rgba(90,14,12,0.75)';
    ctx.beginPath();
    ctx.ellipse(r * 0.1, -r * 0.7, r * 0.28, r * 0.16, 0.6, 0, Math.PI * 2);
    ctx.fill();
    if (z.kind === 3) {
      // a bent gold crown
      ctx.save();
      ctx.translate(zx * r * 0.12, -r * 2.42);
      ctx.rotate(0.12);
      const crown = outline([[-r * 0.5, r * 0.16], [-r * 0.56, -r * 0.34], [-r * 0.26, -r * 0.06], [0, -r * 0.46], [r * 0.26, -r * 0.06], [r * 0.56, -r * 0.34], [r * 0.5, r * 0.16]]);
      solid(ctx, crown, fillOf(ctx, 'metal', 0, 0, 40, '#d9a520'), r * 0.12, 0.6);
      ctx.restore();
    }
    glow(ctx, zx * r * 0.35, -r * 2.05, r * 0.5, '#ff3b2a', 0.8);
    ctx.restore();
    if (z.hp < 10) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(z.x - r, z.y - r * 2.8, r * 2, 4);
      ctx.fillStyle = '#ff5050';
      ctx.fillRect(z.x - r, z.y - r * 2.8, (r * 2 * z.hp) / 10, 4);
    }
  }

  private drawFarmer(f: FView, isMe: boolean) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.down > 0) ctx.globalAlpha = 0.5;
    shadow(ctx, 5, 12, 20, 10, 0.75);
    if (isMe) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 12, 19, 9, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const [dx, dy] = DIRS[f.dir] ?? DIRS[0];
    // the shovel
    const base = Math.atan2(dy, dx);
    const swingA = f.swing ? Math.sin(this.t * 30) * 1.2 : -0.5;
    ctx.save();
    ctx.rotate(base + swingA);
    ctx.fillStyle = fillOf(ctx, 'wood', 0, 0, 24);
    ctx.fillRect(6, -2, 22, 4);
    ctx.fillStyle = fillOf(ctx, 'metal', 0, 0, 30);
    ctx.fillRect(26, -6, 10, 12);
    ctx.restore();
    if (f.swing) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 36, base - 1.1, base + 1.1);
      ctx.stroke();
    }
    const was = this.lastF.get(f.color) ?? [f.x, f.y];
    const moving = Math.hypot(f.x - was[0], f.y - was[1]) > 0.2;
    this.lastF.set(f.color, [f.x, f.y]);
    person(
      ctx,
      0,
      13,
      46,
      { shirt: f.color, pants: '#3b5478', shoes: '#4a3524', hat: 'straw', head: 1.4 },
      { face: Math.sign(dx), walk: this.t * 11, stride: moving ? 0.85 : 0, pose: f.swing ? 'throw' : 'walk' },
    );
    ctx.restore();
  }
  private lastF = new Map<string, number[]>();

  private drawFx(dt: number) {
    const { ctx } = this;
    for (const b of this.bits) {
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 300 * dt;
      ctx.globalAlpha = Math.max(0, 1 - b.t / 0.6);
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
    }
    ctx.globalAlpha = 1;
    this.bits = this.bits.filter(b => b.t < 0.6);
    for (const s of this.shots) {
      s.t += dt;
      const k = Math.min(1, s.t / 0.15);
      ctx.fillStyle = '#ff9d2e';
      ctx.beginPath();
      ctx.arc(s.x + (s.x2 - s.x) * k, s.y - 10 + (s.y2 - s.y + 10) * k, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    this.shots = this.shots.filter(s => s.t < 0.15);
  }

  private drawPops(dt: number) {
    const { ctx } = this;
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px system-ui, sans-serif';
    for (const p of this.pops) {
      p.t += dt;
      const y = p.y - p.t * 40;
      ctx.globalAlpha = Math.max(0, 1 - p.t / 1.1);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      write(ctx, p.text, p.x, y, undefined, 'stroke');
      ctx.fillStyle = p.color;
      write(ctx, p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
    this.pops = this.pops.filter(p => p.t < 1.1);
  }

  private drawNight(v: View) {
    const a = this.darkness(v);
    if (a <= 0.01) return;
    const { dctx, dark, ctx, canvas } = this;
    const k = dark.width / canvas.width;
    const s = this.scale * k;
    dctx.globalCompositeOperation = 'source-over';
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, dark.width, dark.height);
    dctx.fillStyle = `rgba(8,10,40,${a})`;
    dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = 'destination-out';
    dctx.setTransform(s, 0, 0, s, -this.camX * s, -this.camY * s);
    const light = (x: number, y: number, r: number, power = 1) => {
      const g = dctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${power})`);
      g.addColorStop(0.6, `rgba(0,0,0,${power * 0.6})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    light(HOUSE_CX, HOUSE_CY + 20, 150, 0.9);
    for (const f of v.farmers) light(f.x, f.y, 130, f.down > 0 ? 0.5 : 0.95);
    for (let i = 0; i < v.g.length; i++)
      if (tileBuild(v.g[i]) === 2) light(((i % COLS) + 0.5) * TILE, (Math.floor(i / COLS) + 0.5) * TILE, 90, 0.7);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dark, 0, 0, canvas.width, canvas.height);
  }
}
