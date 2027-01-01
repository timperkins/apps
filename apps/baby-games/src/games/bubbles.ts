import { playNote, playPop } from '../audio';
import type { Game } from '../stage';
import { BubbleWorld, type Bubble } from './bubble-world';
import { SOLFEGGIETTO } from './solfeggietto';

const HUES = [345, 28, 48, 150, 195, 268];
const SPRITE = 360;
const MAX_BITS = 420;

interface Bit {
  kind: 'drop' | 'star' | 'heart' | 'mini';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: number;
  spin: number;
  age: number;
  life: number;
}

interface Ring {
  x: number;
  y: number;
  r: number;
  hue: number;
  age: number;
}

const RING_LIFE = 0.55;

export function createBubbles(): Game {
  const world = new BubbleWorld();
  const sprites = HUES.map(bubbleSprite);
  const bits: Bit[] = [];
  const rings: Ring[] = [];
  let time = 0;
  let popped = 0;
  let backdrop: HTMLCanvasElement | null = null;

  function burst(b: Bubble): void {
    const hue = HUES[b.hue];
    rings.push({ x: b.x, y: b.y, r: b.r, hue, age: 0 });
    const treat = (['star', 'heart', 'mini'] as const)[Math.floor(Math.random() * 3)];
    const add = (kind: Bit['kind'], count: number, speed: number, size: number, life: number) => {
      for (let i = 0; i < count && bits.length < MAX_BITS; i++) {
        const angle = ((i + Math.random() * 0.8) / count) * Math.PI * 2;
        const v = speed * (0.5 + Math.random() * 0.7);
        bits.push({
          kind,
          x: b.x + Math.cos(angle) * b.r * 0.7,
          y: b.y + Math.sin(angle) * b.r * 0.7,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          r: size * (0.6 + Math.random() * 0.7),
          hue: hue + Math.random() * 50 - 25,
          spin: Math.random() * 6 - 3,
          age: 0,
          life: life * (0.7 + Math.random() * 0.5),
        });
      }
    };
    add('drop', 18, b.r * 4.2, Math.max(3, b.r * 0.07), 0.8);
    add(treat, treat === 'mini' ? 9 : 8, b.r * 2.4, Math.max(8, b.r * 0.2), 1.5);
    playPop(b.size);
    // Each pop plays the next note of the piece, and it starts over after the last one.
    playNote(SOLFEGGIETTO[popped++ % SOLFEGGIETTO.length]);
  }

  const touch = (x: number, y: number) => {
    const bubble = world.popAt(x, y);
    if (bubble) burst(bubble);
    return bubble !== null;
  };

  return {
    resize(width, height) {
      world.resize(width, height);
      backdrop = paintBackdrop(width, height);
    },
    down(_id, x, y) {
      if (!touch(x, y)) rings.push({ x, y, r: 16, hue: 195, age: 0 });
    },
    move(_id, x, y) {
      touch(x, y);
    },
    up() {},
    update(dt) {
      time += dt;
      world.update(dt);
      for (const ring of rings) ring.age += dt;
      for (const bit of bits) {
        bit.age += dt;
        const drag = Math.exp(-2.6 * dt);
        bit.vx *= drag;
        bit.vy *= drag;
        bit.vy += (bit.kind === 'drop' ? 420 : bit.kind === 'mini' ? -90 : 30) * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
      }
      sweep(rings, (ring) => ring.age < RING_LIFE);
      sweep(bits, (bit) => bit.age < bit.life);
    },
    draw(ctx) {
      if (backdrop) ctx.drawImage(backdrop, 0, 0, world.width, world.height);
      for (const b of world.bubbles) {
        const grow = Math.min(1, 0.4 + b.age * 1.4);
        const wobble = Math.sin(time * 2.1 + b.phase) * 0.025;
        const half = b.r * grow;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(Math.sin(time * 0.4 + b.phase) * 0.25);
        ctx.scale(1 + wobble, 1 - wobble);
        ctx.drawImage(sprites[b.hue], -half, -half, half * 2, half * 2);
        ctx.restore();
      }
      for (const ring of rings) {
        const t = ring.age / RING_LIFE;
        const out = 1 - (1 - t) ** 3;
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.strokeStyle = `hsl(${ring.hue} 100% 88%)`;
        ctx.lineWidth = Math.max(1, ring.r * 0.16 * (1 - t));
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r * (1 + out * 0.75), 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const bit of bits) drawBit(ctx, bit);
      ctx.globalAlpha = 1;
    },
  };
}

function sweep<T>(items: T[], keep: (item: T) => boolean): void {
  let n = 0;
  for (const item of items) if (keep(item)) items[n++] = item;
  items.length = n;
}

function drawBit(ctx: CanvasRenderingContext2D, bit: Bit): void {
  const t = bit.age / bit.life;
  const r = bit.r * Math.min(1, bit.age * 12) * (1 - t * 0.4);
  ctx.globalAlpha = Math.min(1, (1 - t) * 2);
  if (bit.kind === 'mini') {
    ctx.strokeStyle = `hsl(${bit.hue} 100% 90%)`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bit.x, bit.y, r, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = `hsl(${bit.hue} 95% ${bit.kind === 'drop' ? 84 : 76}%)`;
  ctx.save();
  ctx.translate(bit.x, bit.y);
  ctx.beginPath();
  if (bit.kind === 'drop') {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
  } else {
    ctx.rotate(bit.spin * bit.age * (bit.kind === 'star' ? 1 : 0.25));
    if (bit.kind === 'star') {
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const d = i % 2 ? r * 0.5 : r;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath();
    } else {
      ctx.moveTo(0, r);
      ctx.bezierCurveTo(-r * 1.6, -r * 0.1, -r * 0.8, -r * 1.2, 0, -r * 0.4);
      ctx.bezierCurveTo(r * 0.8, -r * 1.2, r * 1.6, -r * 0.1, 0, r);
    }
  }
  ctx.fill();
  ctx.restore();
}

/** Bubbles are painted once per color, so drawing many stays cheap on a phone. */
function bubbleSprite(hue: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext('2d')!;
  const c = SPRITE / 2;
  const r = c - 4;
  const disc = (fill: CanvasGradient) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
  };

  const film = ctx.createRadialGradient(c, c, r * 0.3, c, c, r);
  film.addColorStop(0, `hsl(${hue} 90% 80% / 0.12)`);
  film.addColorStop(0.7, `hsl(${hue} 90% 76% / 0.3)`);
  film.addColorStop(0.92, `hsl(${hue + 25} 95% 80% / 0.72)`);
  film.addColorStop(1, `hsl(${hue + 45} 100% 92% / 0.95)`);
  disc(film);

  // A second tint along one side gives the soap-film shimmer.
  const shimmer = ctx.createLinearGradient(c - r, c + r, c + r, c - r);
  shimmer.addColorStop(0, `hsl(${hue + 130} 90% 78% / 0.42)`);
  shimmer.addColorStop(0.35, `hsl(${hue + 130} 90% 78% / 0)`);
  shimmer.addColorStop(0.7, `hsl(${hue - 60} 95% 82% / 0)`);
  shimmer.addColorStop(1, `hsl(${hue - 60} 95% 82% / 0.4)`);
  disc(shimmer);

  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.beginPath();
  ctx.ellipse(c - r * 0.45, c - r * 0.5, r * 0.2, r * 0.11, -0.75, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(c - r * 0.66, c - r * 0.2, r * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 255 255 / 0.4)';
  ctx.lineWidth = r * 0.045;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(c, c, r * 0.8, 0.35, 1.15);
  ctx.stroke();
  return canvas;
}

function paintBackdrop(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  // It is all soft gradients, so half size looks the same.
  canvas.width = Math.ceil(width / 2);
  canvas.height = Math.ceil(height / 2);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(canvas.width / width, canvas.height / height);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#14405a');
  sky.addColorStop(0.55, '#2b7685');
  sky.addColorStop(0.85, '#7fa99b');
  sky.addColorStop(1, '#e3b48c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  const spots = [
    [0.15, 0.2, 0.3],
    [0.85, 0.35, 0.38],
    [0.3, 0.75, 0.42],
  ];
  for (const [x, y, size] of spots) {
    const r = size * Math.max(width, height);
    const glow = ctx.createRadialGradient(x * width, y * height, 0, x * width, y * height, r);
    glow.addColorStop(0, 'rgb(190 235 230 / 0.16)');
    glow.addColorStop(1, 'rgb(190 235 230 / 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
  }
  return canvas;
}
