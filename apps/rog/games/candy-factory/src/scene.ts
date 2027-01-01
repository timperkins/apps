import { MACHINES, TOWNS, buildCost, fmt, speedOf } from './game';
import { blend, fillOf, finish, glow, outline, paint, puff, shadow, solid, sphere, tube } from '../../../shared/real';
import { icon, write } from '../../../shared/icons';
import { weather } from '../../../shared/levels';

// The factory floor, drawn on a canvas: eight machine spots in two rows over a conveyor belt
// that snakes from the top left, round the right side, and back to the truck at the bottom left.

export interface Candy {
  s: number; // distance along the belt
  icon: string;
  value: number;
  golden: boolean;
  wobble: number;
}

interface Pop {
  x: number;
  y: number;
  text: string;
  age: number;
  color: string;
}

const SLOTS = MACHINES.length;
const PER_ROW = SLOTS / 2;

export class Scene {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private W = 0;
  private H = 0;
  // belt geometry
  private x0 = 0;
  private x1 = 0;
  private b1 = 0;
  private b2 = 0;
  private R = 0;
  private len = 0;
  private sw = 0;
  private mw = 0;
  private mh = 0;
  private top1 = 0;
  private top2 = 0;

  candies: Candy[] = [];
  private pops: Pop[] = [];
  private squish = new Array<number>(SLOTS).fill(0);
  private gear = new Array<number>(SLOTS).fill(0);
  private beltOffset = 0;
  private truckBounce = 0;
  private truckPending = 0;
  private truckPopAt = 0;
  private time = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.layout();
  }

  layout() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    this.W = Math.max(200, r.width);
    this.H = Math.max(200, r.height);
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { W, H } = this;
    this.top1 = H * 0.03;
    this.mh = H * 0.27;
    this.b1 = H * 0.37;
    this.top2 = H * 0.47;
    this.b2 = H * 0.84;
    this.R = (this.b2 - this.b1) / 2;
    this.x1 = W - this.R - 8;
    this.x0 = Math.min(W * 0.2, 110);
    this.sw = (this.x1 - this.x0) / PER_ROW;
    this.mw = this.sw * 0.84;
    const a = this.x1 - this.x0;
    this.len = a + Math.PI * this.R + a;
  }

  /** Centre of machine spot i (top-left x, top y, width, height). */
  private spot(i: number) {
    const row = i < PER_ROW ? 0 : 1;
    const j = i % PER_ROW;
    const cx = row === 0 ? this.x0 + (j + 0.5) * this.sw : this.x1 - (j + 0.5) * this.sw;
    return { x: cx - this.mw / 2, y: row === 0 ? this.top1 : this.top2, w: this.mw, h: this.mh, cx };
  }

  /** Where on the belt the candy from spot i lands. */
  private spotS(i: number) {
    const { cx } = this.spot(i);
    const a = this.x1 - this.x0;
    return i < PER_ROW ? cx - this.x0 : a + Math.PI * this.R + (this.x1 - cx);
  }

  private at(s: number): { x: number; y: number } {
    const a = this.x1 - this.x0;
    if (s <= a) return { x: this.x0 + s, y: this.b1 };
    s -= a;
    const arc = Math.PI * this.R;
    if (s <= arc) {
      const t = -Math.PI / 2 + s / this.R;
      return { x: this.x1 + Math.cos(t) * this.R, y: (this.b1 + this.b2) / 2 + Math.sin(t) * this.R };
    }
    s -= arc;
    return { x: this.x1 - s, y: this.b2 };
  }

  /** Belt speed in px/s: the whole belt in about 5 seconds. */
  private get speed() {
    return this.len / 5;
  }

  emit(i: number, value: number) {
    this.candies.push({ s: this.spotS(i), icon: MACHINES[i].candy, value, golden: false, wobble: Math.random() * 6 });
    this.squish[i] = 1;
  }

  /** A golden candy rides the whole belt, slowly, so there's time to tap it. */
  spawnGolden() {
    this.candies.push({ s: 0, icon: '⭐', value: 0, golden: true, wobble: 0 });
  }

  hasGolden() {
    return this.candies.some((c) => c.golden);
  }

  tapped(i: number, value: number) {
    this.squish[i] = 1;
    const p = this.spot(i);
    this.pop(p.cx, p.y + p.h * 0.35, `+${fmt(value)}`, '#d6336c');
  }

  pop(x: number, y: number, text: string, color = '#2b8a3e') {
    this.pops.push({ x, y, text, age: 0, color });
  }

  /** What's under a tap: a golden candy first (they're small and moving), then a machine. */
  hit(x: number, y: number): { golden: Candy } | { slot: number } | null {
    for (const c of this.candies) {
      if (!c.golden) continue;
      const p = this.at(c.s);
      if (Math.hypot(p.x - x, p.y - 8 - y) < 34) return { golden: c };
    }
    for (let i = 0; i < SLOTS; i++) {
      const p = this.spot(i);
      if (x >= p.x - 4 && x <= p.x + p.w + 4 && y >= p.y - 4 && y <= this.b1 + (i < PER_ROW ? 0 : this.b2 - this.b1)) return { slot: i };
    }
    return null;
  }

  removeCandy(c: Candy) {
    const k = this.candies.indexOf(c);
    if (k >= 0) this.candies.splice(k, 1);
    const p = this.at(c.s);
    this.pop(p.x, p.y - 20, 'SUGAR RUSH!', '#e67700');
  }

  /** Moves everything along. Returns the coins of candy that reached the truck. */
  step(dt: number, beltMult: number, levels: number[], rush: number): number {
    this.time += dt;
    const v = this.speed * beltMult;
    this.beltOffset = (this.beltOffset + v * dt) % 24;
    let delivered = 0;
    const keep: Candy[] = [];
    for (const c of this.candies) {
      c.s += v * dt * (c.golden ? 0.45 : 1);
      if (c.s >= this.len) {
        if (!c.golden) {
          delivered += c.value;
          this.truckBounce = 1;
        }
      } else keep.push(c);
    }
    this.candies = keep;
    if (delivered) this.truckPending += delivered;
    if (this.truckPending && this.time - this.truckPopAt > 0.25) {
      this.truckPopAt = this.time;
      this.pop(this.x0 * 0.5, this.b2 - this.R * 0.55, `+${fmt(this.truckPending)}`);
      this.truckPending = 0;
    }
    for (let i = 0; i < SLOTS; i++) {
      this.squish[i] = Math.max(0, this.squish[i] - dt * 6);
      if (levels[i]) this.gear[i] += dt * speedOf(levels[i]) * rush * 2.5;
    }
    this.truckBounce = Math.max(0, this.truckBounce - dt * 5);
    for (const p of this.pops) p.age += dt;
    this.pops = this.pops.filter((p) => p.age < 1);
    return delivered;
  }

  draw(levels: number[], coins: number, rush: boolean, town: number) {
    const { ctx, W, H } = this;
    ctx.clearRect(0, 0, W, H);

    // polished concrete under a row of factory lamps, and a tiled wall behind
    ctx.fillStyle = fillOf(ctx, 'concrete', 0, 0, 220, TOWNS[town].floor);
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(30,20,28,0.28)';
    ctx.lineWidth = 1.4;
    const t = Math.max(60, W / 6);
    ctx.beginPath();
    for (let y = t; y < H; y += t) {
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
    }
    for (let x = t; x < W; x += t) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
    }
    ctx.stroke();
    for (let i = 0; i < 4; i++) glow(ctx, W * (0.15 + i * 0.24), H * (i % 2 ? 0.7 : 0.22), W * 0.24, '#ffd9a8', 0.3);

    this.drawBelt(rush);

    // machines
    const next = levels.findIndex((l) => l === 0);
    for (let i = 0; i < SLOTS; i++) {
      if (levels[i]) this.drawMachine(i, levels[i], rush);
      else this.drawEmpty(i, i === next, coins >= buildCost(i));
    }

    // candies
    const cs = Math.max(16, Math.min(26, this.sw * 0.34));
    for (const c of this.candies) {
      const p = this.at(c.s);
      shadow(ctx, p.x + 1, p.y + cs * 0.12, cs * 0.55, cs * 0.24, 0.7);
      if (c.golden) {
        const pulse = 1 + Math.sin(this.time * 8) * 0.12;
        glow(ctx, p.x, p.y - cs * 0.6, cs * 1.8, '#ffc83a', 0.9);
        icon(ctx, '⭐', p.x, p.y - cs * 0.6, cs * 1.5 * pulse);
      } else icon(ctx, c.icon, p.x, p.y - cs * 0.35 + Math.sin(this.time * 6 + c.wobble) * 1.2, cs * 1.1);
    }

    this.drawTruck();
    finish(ctx, W, H, 'rgba(255,220,180,0.12)', 0.34);
    weather(ctx, W, H, this.time, TOWNS[town].mood, 0, 0.45);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // pops
    ctx.font = `900 ${Math.max(15, cs * 0.85)}px ui-rounded, system-ui, sans-serif`;
    for (const p of this.pops) {
      ctx.globalAlpha = 1 - p.age;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fff';
      write(ctx, p.text, p.x, p.y - p.age * 40, undefined, 'stroke');
      ctx.fillStyle = p.color;
      write(ctx, p.text, p.x, p.y - p.age * 40);
    }
    ctx.globalAlpha = 1;
  }

  private drawBelt(rush: boolean) {
    const { ctx } = this;
    const th = Math.max(14, this.H * 0.07);
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(this.x0 - 6, this.b1);
      ctx.lineTo(this.x1, this.b1);
      ctx.arc(this.x1, (this.b1 + this.b2) / 2, this.R, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(this.x0 - 6, this.b2);
    };
    ctx.lineCap = 'round';
    // the belt's shadow on the floor, its steel frame, then the rubber
    ctx.save();
    ctx.translate(3, 7);
    path();
    ctx.strokeStyle = 'rgba(16,8,14,0.32)';
    ctx.lineWidth = th + 14;
    ctx.stroke();
    ctx.restore();
    for (const [extra, col] of [[12, '#33363a'], [9, '#8f979c'], [5, '#d3d8da'], [2, '#4a4f53']] as const) {
      path();
      ctx.strokeStyle = col;
      ctx.lineWidth = th + extra;
      ctx.stroke();
    }
    path();
    ctx.strokeStyle = fillOf(ctx, 'asphalt', 0, 0, 60, rush ? '#7a4a18' : '#4c484c');
    ctx.lineWidth = th;
    ctx.stroke();
    // moving ribs
    for (const [col, w, o] of [['rgba(0,0,0,0.5)', 5, 0], [rush ? '#e0a02c' : 'rgba(190,186,190,0.55)', 2, 2]] as const) {
      path();
      ctx.setLineDash([w, 24 - w]);
      ctx.lineDashOffset = -this.beltOffset + o;
      ctx.strokeStyle = col;
      ctx.lineWidth = th - 3;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    // rollers along the edge
    for (let s = 14; s < this.len; s += 34) {
      const p = this.at(s);
      const arc = s > this.x1 - this.x0 && s < this.x1 - this.x0 + Math.PI * this.R;
      if (arc) continue;
      for (const k of [-1, 1]) {
        ctx.fillStyle = '#2a2d30';
        ctx.beginPath();
        ctx.arc(p.x, p.y + k * (th / 2 + 3), 1.7, 0, 7);
        ctx.fill();
      }
    }
    // start of the belt: a sugar hopper
    const hx = this.x0 - 6;
    const steel = fillOf(ctx, 'metal', 0, 0, 90, '#c3c8cb');
    const u = this.x0;
    shadow(ctx, hx - u * 0.15, this.b1 + th * 0.4, u * 0.36, th * 0.5, 0.6);
    solid(ctx, tube([[hx - u * 0.15, this.b1 - th * 1.2], [hx - u * 0.12, this.b1 - th * 0.3]], [u * 0.2, u * 0.16]), steel, 4, 0.35);
    solid(ctx, outline([[hx - u * 0.46, this.b1 - th * 3.4], [hx + u * 0.16, this.b1 - th * 3.4], [hx + u * 0.12, this.b1 - th * 2], [hx - u * 0.05, this.b1 - th * 0.8], [hx - u * 0.25, this.b1 - th * 0.8], [hx - u * 0.42, this.b1 - th * 2]]), steel, 7, 0.35);
    // sugar heaped in the top
    solid(ctx, outline([[hx - u * 0.38, this.b1 - th * 3.1], [hx - u * 0.15, this.b1 - th * 4.3], [hx + u * 0.09, this.b1 - th * 3.1], [hx - u * 0.15, this.b1 - th * 2.8]]), fillOf(ctx, 'snow', 0, 0, 50, '#fbf7f0'), 5, 0.2);
    for (let i = 0; i < 3; i++) puff(ctx, hx - u * 0.15 + Math.sin(this.time + i * 2) * u * 0.1, this.b1 - th * (4.2 + ((this.time * 0.3 + i / 3) % 1) * 2), u * 0.14, '#ffffff', 0.25);
  }

  private drawMachine(i: number, level: number, rush: boolean) {
    const { ctx } = this;
    const m = MACHINES[i];
    const p = this.spot(i);
    const sq = this.squish[i];
    const sx = 1 + sq * 0.08;
    const sy = 1 - sq * 0.08;
    const belt = i < PER_ROW ? this.b1 : this.b2;

    // pipe down to the belt
    const nw = p.w * 0.2;
    shadow(ctx, p.cx + 4, p.y + p.h + 3, p.w * 0.56, p.h * 0.09, 0.7);
    solid(ctx, tube([[p.cx, p.y + p.h - 4], [p.cx, belt - this.H * 0.035]], [nw, nw * 0.8]), fillOf(ctx, 'metal', 0, 0, 60, '#aeb5b9'), 4, 0.4);

    ctx.save();
    ctx.translate(p.cx, p.y + p.h);
    ctx.scale(sx, sy);
    ctx.translate(-p.cx, -(p.y + p.h));

    // painted steel body, bolted together, with a chimney
    const y0 = p.y + p.h * 0.12;
    const bh = p.h * 0.88;
    const steam = p.x + p.w * 0.22;
    solid(ctx, tube([[steam, y0 + 6], [steam, y0 - p.h * 0.1]], [p.w * 0.15, p.w * 0.15]), fillOf(ctx, 'metal', 0, 0, 50, '#8f979c'), 3, 0.35);
    for (let k = 0; k < 3; k++) {
      const a = (this.time * 0.5 + k / 3 + i * 0.13) % 1;
      puff(ctx, steam + Math.sin(a * 5 + i) * p.w * 0.06, y0 - p.h * (0.1 + a * 0.22), p.w * (0.07 + a * 0.12), '#fdf6f2', 0.45 * (1 - a));
    }
    const body = new Path2D();
    body.roundRect(p.x, y0, p.w, bh, Math.min(12, p.w * 0.14));
    solid(ctx, body, fillOf(ctx, 'metal', 0, 0, 120, m.color), p.w * 0.13, 0.28);
    ctx.fillStyle = paint(ctx, m.color, y0, y0 + bh);
    ctx.globalAlpha = 0.45;
    ctx.fill(body);
    ctx.globalAlpha = 1;
    // a brushed steel strip that carries the level
    const strip = new Path2D();
    strip.roundRect(p.x + p.w * 0.12, p.y + p.h * 0.79, p.w * 0.76, p.h * 0.17, 3);
    solid(ctx, strip, fillOf(ctx, 'metal', 0, 0, 60, '#e2ddd2'), 2, 0.35);
    for (const [bx, by] of [[0.08, 0.06], [0.92, 0.06], [0.08, 0.94], [0.92, 0.94]]) {
      ctx.fillStyle = blend(m.color, '#ffffff', 0.5);
      ctx.beginPath();
      ctx.arc(p.x + p.w * bx, y0 + bh * by, Math.max(1.4, p.w * 0.022), 0, 7);
      ctx.fill();
      sphere(ctx, p.x + p.w * bx, y0 + bh * by, Math.max(1.4, p.w * 0.022), 0.6);
    }

    // gear on top, spinning faster with each level
    const gr = p.w * 0.16;
    this.drawGear(p.x + p.w * 0.78, p.y + p.h * 0.14, gr, this.gear[i], rush ? '#ffd43b' : '#dee2e6');

    // window with the candy
    const wr = Math.min(p.w * 0.3, p.h * 0.26);
    const wx = p.cx;
    const wy = p.y + p.h * 0.5;
    const ring = new Path2D();
    ring.arc(wx, wy, wr * 1.16, 0, Math.PI * 2);
    solid(ctx, ring, fillOf(ctx, 'metal', 0, 0, 50, '#c9ced1'), wr * 0.14, 0.4);
    const hole = ctx.createRadialGradient(wx, wy + wr * 0.4, wr * 0.1, wx, wy, wr);
    hole.addColorStop(0, rush ? '#ffd98a' : '#e8b987');
    hole.addColorStop(1, '#3a1f1a');
    ctx.fillStyle = hole;
    ctx.beginPath();
    ctx.arc(wx, wy, wr, 0, Math.PI * 2);
    ctx.fill();
    icon(ctx, m.candy, wx, wy + wr * 0.06, wr * 1.3);
    // light on the porthole's glass
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = wr * 0.13;
    ctx.beginPath();
    ctx.arc(wx, wy, wr * 0.8, 3.5, 4.6);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // level
    ctx.font = `800 ${Math.max(11, p.w * 0.2)}px ui-rounded, system-ui, sans-serif`;
    ctx.fillStyle = '#3a2430';
    write(ctx, `Lv ${level}`, p.cx, p.y + p.h * 0.88);
    ctx.restore();
  }

  private drawGear(x: number, y: number, r: number, angle: number, color: string) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const cog = new Path2D();
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const q = k % 5 < 2 ? r * 1.18 : k % 5 === 2 || k % 5 === 4 ? r * 0.98 : r * 0.88;
      cog.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    cog.closePath();
    solid(ctx, cog, fillOf(ctx, 'metal', 0, 0, 50, color), r * 0.2, 0.4);
    for (let k = 0; k < 5; k++) {
      ctx.fillStyle = 'rgba(20,16,20,0.75)';
      ctx.beginPath();
      ctx.arc(Math.cos(k * 1.2566) * r * 0.52, Math.sin(k * 1.2566) * r * 0.52, r * 0.15, 0, 7);
      ctx.fill();
    }
    const hub = new Path2D();
    hub.arc(0, 0, r * 0.26, 0, 7);
    solid(ctx, hub, '#868e96', r * 0.1, 0.5);
    ctx.restore();
  }

  private drawEmpty(i: number, isNext: boolean, canAfford: boolean) {
    const { ctx } = this;
    const p = this.spot(i);
    const y = p.y + p.h * 0.12;
    const h = p.h * 0.88;
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isNext && canAfford ? '#d8f07a' : 'rgba(255,255,255,0.35)';
    ctx.fillStyle = isNext && canAfford ? 'rgba(40,110,50,0.6)' : 'rgba(30,22,28,0.3)';
    ctx.beginPath();
    ctx.roundRect(p.x, y, p.w, h, Math.min(14, p.w * 0.18));
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (isNext) {
      const pulse = canAfford ? 1 + Math.sin(this.time * 5) * 0.08 : 1;
      ctx.globalAlpha = canAfford ? 1 : 0.45;
      icon(ctx, MACHINES[i].candy, p.cx, y + h * 0.36, p.w * 0.4 * pulse);
      ctx.globalAlpha = 1;
      ctx.font = `800 ${Math.max(10, p.w * 0.17)}px ui-rounded, system-ui, sans-serif`;
      ctx.fillStyle = canAfford ? '#e6ffb0' : '#f1e6e2';
      write(ctx, canAfford ? 'BUILD!' : fmt(buildCost(i)), p.cx, y + h * 0.76);
    } else {
      ctx.globalAlpha = 0.6;
      icon(ctx, '🔒', p.cx, y + h * 0.5, p.w * 0.3);
      ctx.globalAlpha = 1;
    }
  }

  private drawTruck() {
    const { ctx } = this;
    const size = Math.min(this.x0 * 0.9, this.R * 1.2);
    const b = this.truckBounce;
    ctx.save();
    ctx.translate(this.x0 * 0.5, this.b2 - size * 0.25);
    ctx.scale(1 + b * 0.1, 1 - b * 0.1);
    icon(ctx, '🚚', 0, -size * 0.06, size * 1.05);
    ctx.restore();
  }
}
