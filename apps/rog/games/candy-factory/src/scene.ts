import { MACHINES, TOWNS, buildCost, fmt, speedOf } from './game';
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

    // floor tiles
    ctx.fillStyle = town ? TOWNS[town].floor : '#fff4fa';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = town ? 'rgba(255,255,255,0.22)' : '#ffe3f0';
    const t = 28;
    for (let y = 0; y < H; y += t) for (let x = (y / t) % 2 ? t : 0; x < W; x += t * 2) ctx.fillRect(x, y, t, t);

    this.drawBelt(rush);

    // machines
    const next = levels.findIndex((l) => l === 0);
    for (let i = 0; i < SLOTS; i++) {
      if (levels[i]) this.drawMachine(i, levels[i], rush);
      else this.drawEmpty(i, i === next, coins >= buildCost(i));
    }

    // candies
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cs = Math.max(16, Math.min(26, this.sw * 0.34));
    for (const c of this.candies) {
      const p = this.at(c.s);
      if (c.golden) {
        const pulse = 1 + Math.sin(this.time * 8) * 0.12;
        ctx.save();
        ctx.shadowColor = '#ffd43b';
        ctx.shadowBlur = 20;
        ctx.font = `${cs * 1.5 * pulse}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        ctx.fillText('⭐', p.x, p.y - cs * 0.6);
        ctx.restore();
      } else {
        ctx.font = `${cs}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
        ctx.fillText(c.icon, p.x, p.y - cs * 0.35 + Math.sin(this.time * 6 + c.wobble) * 1.2);
      }
    }

    this.drawTruck();
    weather(ctx, W, H, this.time, TOWNS[town].mood, 0, 0.45);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // pops
    ctx.font = `900 ${Math.max(15, cs * 0.85)}px ui-rounded, system-ui, sans-serif`;
    for (const p of this.pops) {
      ctx.globalAlpha = 1 - p.age;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#fff';
      ctx.strokeText(p.text, p.x, p.y - p.age * 40);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y - p.age * 40);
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
    path();
    ctx.strokeStyle = '#6b5b73';
    ctx.lineWidth = th + 8;
    ctx.stroke();
    path();
    ctx.strokeStyle = rush ? '#5a3d12' : '#3b3142';
    ctx.lineWidth = th;
    ctx.stroke();
    // moving stripes
    path();
    ctx.setLineDash([6, 18]);
    ctx.lineDashOffset = -this.beltOffset;
    ctx.strokeStyle = rush ? '#ffd43b' : '#8c7c96';
    ctx.lineWidth = th - 4;
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    // start of the belt: a sugar hopper
    const hx = this.x0 - 6;
    ctx.fillStyle = '#c3b6cc';
    ctx.beginPath();
    ctx.moveTo(hx - this.x0 * 0.4, this.b1 - th * 2.2);
    ctx.lineTo(hx + this.x0 * 0.1, this.b1 - th * 2.2);
    ctx.lineTo(hx, this.b1 - th * 0.4);
    ctx.lineTo(hx - this.x0 * 0.3, this.b1 - th * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.font = `${Math.min(26, this.x0 * 0.32)}px system-ui, "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏭', hx - this.x0 * 0.15, this.b1 - th * 3.4);
  }

  private drawMachine(i: number, level: number, rush: boolean) {
    const { ctx } = this;
    const m = MACHINES[i];
    const p = this.spot(i);
    const sq = this.squish[i];
    const sx = 1 + sq * 0.08;
    const sy = 1 - sq * 0.08;
    const belt = i < PER_ROW ? this.b1 : this.b2;

    // nozzle down to the belt
    ctx.fillStyle = '#9a8aa6';
    const nw = p.w * 0.22;
    ctx.fillRect(p.cx - nw / 2, p.y + p.h - 4, nw, belt - (p.y + p.h) - this.H * 0.03);

    ctx.save();
    ctx.translate(p.cx, p.y + p.h);
    ctx.scale(sx, sy);
    ctx.translate(-p.cx, -(p.y + p.h));

    // body
    ctx.fillStyle = m.color;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y + p.h * 0.12, p.w, p.h * 0.88, Math.min(14, p.w * 0.18));
    ctx.fill();
    ctx.fillStyle = '#ffffff33';
    ctx.beginPath();
    ctx.roundRect(p.x + 4, p.y + p.h * 0.12 + 4, p.w - 8, p.h * 0.2, 8);
    ctx.fill();

    // gear on top, spinning faster with each level
    const gr = p.w * 0.16;
    this.drawGear(p.x + p.w * 0.78, p.y + p.h * 0.14, gr, this.gear[i], rush ? '#ffd43b' : '#dee2e6');

    // window with the candy
    const wr = Math.min(p.w * 0.3, p.h * 0.26);
    const wx = p.cx;
    const wy = p.y + p.h * 0.5;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(wx, wy, wr, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#00000022';
    ctx.stroke();
    ctx.font = `${wr * 1.3}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.candy, wx, wy + wr * 0.06);

    // level
    ctx.font = `800 ${Math.max(11, p.w * 0.2)}px ui-rounded, system-ui, sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.fillText(`Lv ${level}`, p.cx, p.y + p.h * 0.88);
    ctx.restore();
  }

  private drawGear(x: number, y: number, r: number, angle: number, color: string) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.rect(Math.cos(a) * r - r * 0.22, Math.sin(a) * r - r * 0.22, r * 0.44, r * 0.44);
    }
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#868e96';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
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
    ctx.strokeStyle = isNext && canAfford ? '#2b8a3e' : '#c9b8cf';
    ctx.fillStyle = isNext && canAfford ? '#ebfbee' : '#ffffff88';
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
      ctx.font = `${p.w * 0.38 * pulse}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.fillText(MACHINES[i].candy, p.cx, y + h * 0.36);
      ctx.globalAlpha = 1;
      ctx.font = `800 ${Math.max(10, p.w * 0.17)}px ui-rounded, system-ui, sans-serif`;
      ctx.fillStyle = canAfford ? '#2b8a3e' : '#8f7d99';
      ctx.fillText(canAfford ? 'BUILD!' : `🪙${fmt(buildCost(i))}`, p.cx, y + h * 0.76);
    } else {
      ctx.font = `${p.w * 0.3}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
      ctx.globalAlpha = 0.5;
      ctx.fillText('🔒', p.cx, y + h * 0.5);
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
    ctx.font = `${size}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🚚', 0, 0);
    ctx.restore();
  }
}
