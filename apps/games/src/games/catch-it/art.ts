// Drawing for Catch it!: every pet is drawn in code from its body plan, type and seed,
// so 114 pets need no image files. Also the village people.
import { rng, SPECIES, type Species, type Type } from './data';

const PAL: Record<Type, string[]> = {
  leaf: ['#5cbf4a', '#8fd16a', '#3f9e5a', '#b5d86a'],
  flame: ['#ff7043', '#ff9a3c', '#e64a19', '#ffb74d'],
  splash: ['#42a5f5', '#4fc3f7', '#5c8df6', '#26c6da'],
  zap: ['#ffd54f', '#ffca28', '#fff176', '#ffb300'],
  stone: ['#a1887f', '#8d8d8d', '#b0a089', '#9e8a73'],
  frost: ['#b3e5fc', '#e1f5fe', '#80deea', '#cfd8dc'],
  gust: ['#cfd8dc', '#e3f2fd', '#b0bec5', '#f5f5f5'],
  shadow: ['#7e57c2', '#5e35b1', '#9575cd', '#4a3a6b'],
  glow: ['#ffe082', '#fff59d', '#ffcc80', '#f8bbd0'],
  fuzz: ['#d7b899', '#f0d9b5', '#c49a6c', '#e8c4c4'],
};
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

interface Look {
  main: string;
  light: string;
  dark: string;
  accent: string;
  ears: number; // 0 none 1 pointy 2 round 3 long 4 horns 5 antennae
  pattern: number; // 0 none 1 belly 2 spots 3 stripes
  eyes: number; // 0 dots 1 big shiny 2 sleepy
  tail: number;
  fat: number;
}
const looks = new Map<number, Look>();
function lookFor(sp: Species): Look {
  let l = looks.get(sp.id);
  if (l) return l;
  const r = rng(sp.seed ^ 0x9e3779b9);
  const pal = PAL[sp.type];
  const main = pal[Math.floor(r() * pal.length)];
  const other = PAL[sp.type2][Math.floor(r() * 4)];
  l = {
    main,
    light: shade(main, 0.45),
    dark: shade(main, -0.35),
    accent: sp.type2 === 'fuzz' ? shade(main, -0.15) : other,
    ears: Math.floor(r() * 6),
    pattern: Math.floor(r() * 4),
    eyes: Math.floor(r() * 3),
    tail: Math.floor(r() * 3),
    fat: 0.85 + r() * 0.3,
  };
  looks.set(sp.id, l);
  return l;
}

const OUT = '#2b2233';

function blobPath(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}
function fillStroke(ctx: CanvasRenderingContext2D, fill: string, lw: number) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, style: number, blink: boolean) {
  if (blink || style === 2) {
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.quadraticCurveTo(x, y + r * (style === 2 && !blink ? 0.9 : 0.4), x + r, y);
    ctx.lineWidth = r * 0.45;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    return;
  }
  if (style === 1) {
    blobPath(ctx, x, y, r * 1.1, r * 1.25);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = r * 0.25;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    blobPath(ctx, x + r * 0.2, y + r * 0.1, r * 0.7, r * 0.85);
    ctx.fillStyle = OUT;
    ctx.fill();
    blobPath(ctx, x + r * 0.45, y - r * 0.3, r * 0.28, r * 0.28);
    ctx.fillStyle = '#fff';
    ctx.fill();
  } else {
    blobPath(ctx, x, y, r * 0.6, r * 0.75);
    ctx.fillStyle = OUT;
    ctx.fill();
    blobPath(ctx, x + r * 0.2, y - r * 0.25, r * 0.2, r * 0.2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
}

function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, L: Look, blink: boolean) {
  eye(ctx, x - s * 0.32, y, s * 0.16, L.eyes, blink);
  eye(ctx, x + s * 0.32, y, s * 0.16, L.eyes, blink);
  ctx.beginPath();
  ctx.moveTo(x - s * 0.1, y + s * 0.25);
  ctx.quadraticCurveTo(x, y + s * 0.34, x + s * 0.1, y + s * 0.25);
  ctx.lineWidth = s * 0.05;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,120,140,.35)';
  blobPath(ctx, x - s * 0.5, y + s * 0.22, s * 0.1, s * 0.06);
  ctx.fill();
  blobPath(ctx, x + s * 0.5, y + s * 0.22, s * 0.1, s * 0.06);
  ctx.fill();
}

function ears(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, L: Look, lw: number) {
  const pair = (fn: (sx: number) => void) => { fn(-1); fn(1); };
  switch (L.ears) {
    case 1:
      pair((k) => {
        ctx.beginPath();
        ctx.moveTo(x + k * s * 0.2, y);
        ctx.lineTo(x + k * s * 0.42, y - s * 0.45);
        ctx.lineTo(x + k * s * 0.55, y + s * 0.05);
        ctx.closePath();
        fillStroke(ctx, L.main, lw);
      });
      break;
    case 2:
      pair((k) => { blobPath(ctx, x + k * s * 0.42, y - s * 0.12, s * 0.17, s * 0.17); fillStroke(ctx, L.dark, lw); });
      break;
    case 3:
      pair((k) => {
        ctx.beginPath();
        ctx.ellipse(x + k * s * 0.25, y - s * 0.45, s * 0.1, s * 0.4, k * 0.25, 0, Math.PI * 2);
        fillStroke(ctx, L.main, lw);
      });
      break;
    case 4:
      pair((k) => {
        ctx.beginPath();
        ctx.moveTo(x + k * s * 0.18, y - s * 0.05);
        ctx.quadraticCurveTo(x + k * s * 0.5, y - s * 0.2, x + k * s * 0.45, y - s * 0.55);
        ctx.quadraticCurveTo(x + k * s * 0.3, y - s * 0.2, x + k * s * 0.05, y - s * 0.12);
        fillStroke(ctx, '#f3ead2', lw);
      });
      break;
    case 5:
      pair((k) => {
        ctx.beginPath();
        ctx.moveTo(x + k * s * 0.12, y - s * 0.05);
        ctx.quadraticCurveTo(x + k * s * 0.2, y - s * 0.5, x + k * s * 0.4, y - s * 0.55);
        ctx.lineWidth = lw;
        ctx.strokeStyle = OUT;
        ctx.stroke();
        blobPath(ctx, x + k * s * 0.4, y - s * 0.55, s * 0.08, s * 0.08);
        fillStroke(ctx, L.accent, lw * 0.8);
      });
      break;
  }
}

/** A little type badge on the pet: leaf sprout, flame, droplet fin, zigzag, rocks, ice, swirl, wisps, stars. */
function typeBit(ctx: CanvasRenderingContext2D, type: Type, x: number, y: number, s: number, t: number, lw: number) {
  switch (type) {
    case 'leaf':
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - s * 0.35, y - s * 0.3, x - s * 0.05, y - s * 0.5);
      ctx.quadraticCurveTo(x + s * 0.1, y - s * 0.2, x, y);
      fillStroke(ctx, '#3fae4a', lw);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + s * 0.35, y - s * 0.25, x + s * 0.2, y - s * 0.42);
      ctx.quadraticCurveTo(x + s * 0.02, y - s * 0.2, x, y);
      fillStroke(ctx, '#6fd25a', lw);
      break;
    case 'flame': {
      const f = Math.sin(t * 12) * s * 0.05;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.18, y);
      ctx.quadraticCurveTo(x - s * 0.22, y - s * 0.3, x + f, y - s * 0.55);
      ctx.quadraticCurveTo(x + s * 0.25, y - s * 0.3, x + s * 0.18, y);
      ctx.closePath();
      fillStroke(ctx, '#ff8a1e', lw);
      ctx.beginPath();
      ctx.moveTo(x - s * 0.08, y);
      ctx.quadraticCurveTo(x - s * 0.08, y - s * 0.2, x + f * 0.5, y - s * 0.3);
      ctx.quadraticCurveTo(x + s * 0.1, y - s * 0.15, x + s * 0.08, y);
      ctx.fillStyle = '#ffe066';
      ctx.fill();
      break;
    }
    case 'splash':
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.45);
      ctx.quadraticCurveTo(x + s * 0.22, y - s * 0.12, x, y);
      ctx.quadraticCurveTo(x - s * 0.22, y - s * 0.12, x, y - s * 0.45);
      fillStroke(ctx, '#7fd6ff', lw);
      break;
    case 'zap':
      ctx.beginPath();
      ctx.moveTo(x - s * 0.05, y);
      ctx.lineTo(x + s * 0.12, y - s * 0.22);
      ctx.lineTo(x - s * 0.02, y - s * 0.24);
      ctx.lineTo(x + s * 0.15, y - s * 0.5);
      ctx.lineTo(x - s * 0.16, y - s * 0.18);
      ctx.lineTo(x, y - s * 0.16);
      ctx.closePath();
      fillStroke(ctx, '#ffe23a', lw);
      break;
    case 'stone':
      for (const [dx, dy, r] of [[-0.15, -0.08, 0.13], [0.12, -0.12, 0.16], [0, -0.3, 0.11]]) {
        ctx.beginPath();
        const cx = x + dx * s, cy = y + dy * s, rr = r * s;
        ctx.moveTo(cx - rr, cy + rr * 0.6);
        ctx.lineTo(cx - rr * 0.6, cy - rr);
        ctx.lineTo(cx + rr * 0.7, cy - rr * 0.8);
        ctx.lineTo(cx + rr, cy + rr * 0.6);
        ctx.closePath();
        fillStroke(ctx, '#9e9e9e', lw);
      }
      break;
    case 'frost':
      for (const a of [-0.5, 0, 0.5]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(-s * 0.07, 0);
        ctx.lineTo(0, -s * 0.45);
        ctx.lineTo(s * 0.07, 0);
        ctx.closePath();
        fillStroke(ctx, '#e0f7ff', lw);
        ctx.restore();
      }
      break;
    case 'gust':
      ctx.beginPath();
      ctx.arc(x, y - s * 0.22, s * 0.18, Math.PI * 0.2, Math.PI * 1.8);
      ctx.arc(x + s * 0.02, y - s * 0.24, s * 0.08, Math.PI * 1.8, Math.PI * 0.6, true);
      ctx.lineWidth = lw * 1.4;
      ctx.strokeStyle = '#eef6fb';
      ctx.stroke();
      break;
    case 'shadow':
      ctx.globalAlpha *= 0.7;
      for (let i = 0; i < 3; i++) {
        const wob = Math.sin(t * 3 + i * 2) * s * 0.06;
        blobPath(ctx, x + (i - 1) * s * 0.18 + wob, y - s * (0.15 + i * 0.12), s * 0.09, s * 0.12);
        ctx.fillStyle = '#3a2a5a';
        ctx.fill();
      }
      ctx.globalAlpha /= 0.7;
      break;
    case 'glow':
      star(ctx, x, y - s * 0.25, s * 0.22, t);
      break;
    case 'fuzz':
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(x + i * s * 0.07, y);
        ctx.quadraticCurveTo(x + i * s * 0.12, y - s * 0.2, x + i * s * 0.16, y - s * 0.25);
      }
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      break;
  }
}
function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t * 0.8);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = '#fff59d';
  ctx.fill();
  ctx.lineWidth = r * 0.12;
  ctx.strokeStyle = '#f9a825';
  ctx.stroke();
  ctx.restore();
}

function pattern(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, L: Look) {
  ctx.save();
  blobPath(ctx, x, y, rx, ry);
  ctx.clip();
  if (L.pattern === 1) {
    blobPath(ctx, x, y + ry * 0.45, rx * 0.65, ry * 0.6);
    ctx.fillStyle = L.light;
    ctx.fill();
  } else if (L.pattern === 2) {
    ctx.fillStyle = L.dark;
    for (const [dx, dy, r] of [[-0.5, -0.3, 0.16], [0.35, -0.45, 0.12], [0.5, 0.15, 0.14], [-0.2, 0.25, 0.1]]) {
      blobPath(ctx, x + dx * rx, y + dy * ry, r * rx, r * rx);
      ctx.fill();
    }
  } else if (L.pattern === 3) {
    ctx.strokeStyle = L.dark;
    ctx.lineWidth = rx * 0.12;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * rx * 0.35, y - ry);
      ctx.lineTo(x + i * rx * 0.35 + rx * 0.1, y - ry * 0.35);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws a pet standing on (x, y) (its feet), about `size` px tall, facing right
 * (pass face = -1 for left). `t` is time in seconds for wobble and blinking.
 */
export function drawCreature(ctx: CanvasRenderingContext2D, spId: number, x: number, y: number, size: number, t: number, face = 1, opts: { silhouette?: boolean } = {}) {
  const sp = SPECIES[spId];
  const L0 = lookFor(sp);
  const L: Look = opts.silhouette ? { ...L0, main: '#2b2233', light: '#2b2233', dark: '#2b2233', accent: '#2b2233' } : L0;
  const legend = sp.rarity === 'legend';
  const s = size * (legend ? 0.62 : 0.5);
  const lw = Math.max(1, size * 0.035);
  const bob = Math.sin(t * 3 + sp.id) * s * 0.04;
  const blink = !opts.silhouette && (t + sp.id * 0.37) % 4 < 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face, 1);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  blobPath(ctx, 0, 0, s * 0.75, s * 0.14);
  ctx.fill();
  if (legend && !opts.silhouette) {
    const g = ctx.createRadialGradient(0, -s * 0.8, s * 0.2, 0, -s * 0.8, s * 1.3);
    g.addColorStop(0, 'rgba(255,240,160,.55)');
    g.addColorStop(1, 'rgba(255,240,160,0)');
    ctx.fillStyle = g;
    blobPath(ctx, 0, -s * 0.8, s * 1.3, s * 1.3);
    ctx.fill();
  }
  ctx.translate(0, bob);
  const fat = L.fat;
  const typeOnHead = (hx: number, hy: number, hs: number) => typeBit(ctx, opts.silhouette ? 'fuzz' : sp.type, hx, hy, hs, t, lw);
  const tailOut = (bx: number, by: number) => {
    ctx.beginPath();
    if (L.tail === 0) {
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx - s * 0.45, by - s * 0.05, bx - s * 0.5, by - s * 0.45);
      ctx.lineWidth = s * 0.12;
      ctx.lineCap = 'round';
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ctx.lineWidth = s * 0.07;
      ctx.strokeStyle = L.main;
      ctx.stroke();
      if (!opts.silhouette && (sp.type === 'flame' || sp.type === 'glow' || sp.type === 'zap')) typeBit(ctx, sp.type, bx - s * 0.5, by - s * 0.4, s * 0.6, t, lw);
    } else if (L.tail === 1) {
      blobPath(ctx, bx - s * 0.12, by - s * 0.08, s * 0.16, s * 0.16);
      fillStroke(ctx, L.light, lw);
    } else {
      ctx.moveTo(bx, by - s * 0.1);
      ctx.lineTo(bx - s * 0.45, by - s * 0.35);
      ctx.lineTo(bx - s * 0.35, by);
      ctx.lineTo(bx - s * 0.45, by + s * 0.1);
      ctx.closePath();
      fillStroke(ctx, L.accent, lw);
    }
  };

  switch (sp.plan) {
    case 'blob': {
      const rx = s * 0.62 * fat, ry = s * 0.55;
      for (const k of [-1, 1]) { blobPath(ctx, k * rx * 0.5, -s * 0.06, s * 0.16, s * 0.1); fillStroke(ctx, L.dark, lw); }
      ears(ctx, 0, -ry * 1.75, s * 1.0, L, lw);
      blobPath(ctx, 0, -ry, rx, ry);
      fillStroke(ctx, L.main, lw);
      pattern(ctx, 0, -ry, rx, ry, L);
      blobPath(ctx, 0, -ry, rx, ry);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      typeOnHead(0, -ry * 1.95, s);
      if (!opts.silhouette) drawFace(ctx, s * 0.12, -ry * 1.1, s * 0.75, L, blink);
      break;
    }
    case 'quad': {
      const bx = -s * 0.1, by = -s * 0.5, rx = s * 0.55 * fat, ry = s * 0.3;
      tailOut(bx - rx * 0.9, by);
      for (const [lx, d] of [[-0.35, 1], [0.35, 1], [-0.25, 0], [0.45, 0]]) {
        ctx.beginPath();
        ctx.roundRect(bx + lx * rx * 1.4 - s * 0.07, by, s * 0.14, s * 0.48, s * 0.06);
        fillStroke(ctx, d ? L.dark : L.main, lw);
      }
      blobPath(ctx, bx, by, rx, ry);
      fillStroke(ctx, L.main, lw);
      pattern(ctx, bx, by, rx, ry, L);
      blobPath(ctx, bx, by, rx, ry);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      const hx = bx + rx * 0.85, hy = by - ry * 1.2, hr = s * 0.34;
      ears(ctx, hx, hy - hr * 0.55, s * 0.75, L, lw);
      blobPath(ctx, hx, hy, hr, hr * 0.92);
      fillStroke(ctx, L.main, lw);
      blobPath(ctx, hx + hr * 0.6, hy + hr * 0.3, hr * 0.42, hr * 0.32);
      fillStroke(ctx, L.light, lw);
      typeOnHead(hx - hr * 0.1, hy - hr * 0.85, s * 0.7);
      if (!opts.silhouette) {
        eye(ctx, hx + hr * 0.1, hy - hr * 0.15, hr * 0.22, L.eyes, blink);
        eye(ctx, hx + hr * 0.62, hy - hr * 0.15, hr * 0.2, L.eyes, blink);
        blobPath(ctx, hx + hr * 0.95, hy + hr * 0.2, hr * 0.12, hr * 0.09);
        ctx.fillStyle = OUT;
        ctx.fill();
      }
      break;
    }
    case 'bird': {
      const by = -s * 0.65, rx = s * 0.45 * fat, ry = s * 0.45;
      const flap = Math.sin(t * 8 + sp.id) * 0.4;
      for (const k of [-0.15, 0.15]) {
        ctx.beginPath();
        ctx.moveTo(k * s, by + ry * 0.8);
        ctx.lineTo(k * s, -s * 0.02);
        ctx.lineWidth = lw * 1.4;
        ctx.strokeStyle = '#e6a23a';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(-rx * 0.8, by + ry * 0.2);
      ctx.lineTo(-rx * 1.6, by + ry * 0.1);
      ctx.lineTo(-rx * 1.5, by + ry * 0.55);
      ctx.closePath();
      fillStroke(ctx, L.accent, lw);
      ctx.save();
      ctx.translate(-rx * 0.3, by);
      ctx.rotate(-0.5 - flap);
      blobPath(ctx, -s * 0.3, 0, s * 0.42, s * 0.16);
      fillStroke(ctx, L.dark, lw);
      ctx.restore();
      blobPath(ctx, 0, by, rx, ry);
      fillStroke(ctx, L.main, lw);
      pattern(ctx, 0, by, rx, ry, L);
      blobPath(ctx, 0, by, rx, ry);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      ears(ctx, s * 0.05, by - ry * 0.8, s * 0.7, L, lw);
      typeOnHead(s * 0.05, by - ry * 0.9, s * 0.7);
      ctx.beginPath();
      ctx.moveTo(rx * 0.85, by - ry * 0.1);
      ctx.lineTo(rx * 1.45, by + ry * 0.05);
      ctx.lineTo(rx * 0.85, by + ry * 0.25);
      ctx.closePath();
      fillStroke(ctx, '#ffb43a', lw);
      ctx.save();
      ctx.translate(rx * 0.1, by + ry * 0.1);
      ctx.rotate(0.4 + flap);
      blobPath(ctx, -s * 0.2, 0, s * 0.3, s * 0.13);
      fillStroke(ctx, L.dark, lw);
      ctx.restore();
      if (!opts.silhouette) { eye(ctx, rx * 0.25, by - ry * 0.25, s * 0.1, L.eyes, blink); eye(ctx, rx * 0.65, by - ry * 0.25, s * 0.09, L.eyes, blink); }
      break;
    }
    case 'fish': {
      const fy = -s * 0.6 + Math.sin(t * 2.5 + sp.id) * s * 0.06, rx = s * 0.6 * fat, ry = s * 0.36;
      const wag = Math.sin(t * 6 + sp.id) * s * 0.1;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.85, fy);
      ctx.lineTo(-rx * 1.55, fy - ry * 0.9 + wag);
      ctx.lineTo(-rx * 1.4, fy + wag * 0.3);
      ctx.lineTo(-rx * 1.55, fy + ry * 0.9 + wag);
      ctx.closePath();
      fillStroke(ctx, L.accent, lw);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.4, fy - ry * 0.8);
      ctx.quadraticCurveTo(0, fy - ry * 1.9, rx * 0.3, fy - ry * 0.85);
      ctx.closePath();
      fillStroke(ctx, L.dark, lw);
      blobPath(ctx, 0, fy, rx, ry);
      fillStroke(ctx, L.main, lw);
      pattern(ctx, 0, fy, rx, ry, L);
      blobPath(ctx, 0, fy, rx, ry);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      blobPath(ctx, -rx * 0.05, fy + ry * 0.35, rx * 0.25, ry * 0.18);
      fillStroke(ctx, L.dark, lw);
      typeOnHead(rx * 0.3, fy - ry * 0.75, s * 0.6);
      if (!opts.silhouette) {
        eye(ctx, rx * 0.5, fy - ry * 0.2, s * 0.12, L.eyes, blink);
        ctx.beginPath();
        ctx.arc(rx * 0.8, fy + ry * 0.25, s * 0.06, 0, Math.PI);
        ctx.lineWidth = lw;
        ctx.strokeStyle = OUT;
        ctx.stroke();
      }
      // bubbles
      ctx.globalAlpha *= 0.6;
      blobPath(ctx, rx * 1.2, fy - ry - ((t * s * 0.5) % (s * 0.6)), s * 0.05, s * 0.05);
      ctx.strokeStyle = '#bfe8ff';
      ctx.stroke();
      ctx.globalAlpha /= 0.6;
      break;
    }
    case 'snake': {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const px = -s * 0.7 + k * s * 1.1;
        const py = -s * 0.18 - Math.sin(k * Math.PI * 1.5 + t * 3) * s * 0.12 - k * s * 0.35;
        const r = s * (0.12 + k * 0.1) * fat;
        blobPath(ctx, px, py, r, r);
        fillStroke(ctx, i % 2 ? L.main : L.dark, lw);
      }
      const hx = s * 0.45, hy = -s * 0.75, hr = s * 0.3;
      ears(ctx, hx, hy - hr * 0.6, s * 0.7, L, lw);
      blobPath(ctx, hx, hy, hr * 1.1, hr * 0.85);
      fillStroke(ctx, L.main, lw);
      typeOnHead(hx - hr * 0.2, hy - hr * 0.75, s * 0.6);
      if (!opts.silhouette) {
        eye(ctx, hx + hr * 0.05, hy - hr * 0.15, hr * 0.24, L.eyes, blink);
        eye(ctx, hx + hr * 0.6, hy - hr * 0.15, hr * 0.22, L.eyes, blink);
        ctx.beginPath();
        ctx.moveTo(hx + hr * 1.05, hy + hr * 0.3);
        ctx.lineTo(hx + hr * 1.35, hy + hr * 0.3 + Math.sin(t * 10) * hr * 0.1);
        ctx.lineWidth = lw;
        ctx.strokeStyle = '#e53950';
        ctx.stroke();
      }
      break;
    }
    case 'bug': {
      const y0 = -s * 0.35;
      const legW = Math.sin(t * 10) * s * 0.04;
      for (let i = 0; i < 3; i++) {
        for (const k of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(-s * 0.2 + i * s * 0.22, y0);
          ctx.lineTo(-s * 0.25 + i * s * 0.22 + k * s * 0.1 + legW * k, -s * 0.02);
          ctx.lineWidth = lw * 1.2;
          ctx.strokeStyle = OUT;
          ctx.stroke();
        }
      }
      if (sp.type2 === 'gust' || sp.type === 'gust' || L.ears % 2 === 0) {
        ctx.globalAlpha *= 0.75;
        const fl = Math.sin(t * 20) * 0.3;
        for (const a of [-0.9 + fl, -0.5 - fl]) {
          ctx.save();
          ctx.translate(-s * 0.05, y0 - s * 0.2);
          ctx.rotate(a);
          blobPath(ctx, 0, -s * 0.3, s * 0.15, s * 0.32);
          fillStroke(ctx, 'rgba(230,250,255,.8)', lw * 0.8);
          ctx.restore();
        }
        ctx.globalAlpha /= 0.75;
      }
      blobPath(ctx, -s * 0.4, y0, s * 0.3 * fat, s * 0.24);
      fillStroke(ctx, L.dark, lw);
      pattern(ctx, -s * 0.4, y0, s * 0.3 * fat, s * 0.24, L);
      blobPath(ctx, -s * 0.05, y0 - s * 0.05, s * 0.2, s * 0.2);
      fillStroke(ctx, L.main, lw);
      const hx = s * 0.3, hy = y0 - s * 0.15, hr = s * 0.24;
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx + k * hr * 0.3, hy - hr * 0.7);
        ctx.quadraticCurveTo(hx + k * hr * 0.4 + hr * 0.3, hy - hr * 2, hx + hr * (0.8 + k * 0.3), hy - hr * 2);
        ctx.lineWidth = lw;
        ctx.strokeStyle = OUT;
        ctx.stroke();
        blobPath(ctx, hx + hr * (0.8 + k * 0.3), hy - hr * 2, hr * 0.15, hr * 0.15);
        fillStroke(ctx, L.accent, lw * 0.7);
      }
      blobPath(ctx, hx, hy, hr, hr);
      fillStroke(ctx, L.main, lw);
      typeOnHead(hx - hr * 0.3, hy - hr * 0.8, s * 0.5);
      if (!opts.silhouette) { eye(ctx, hx + hr * 0.05, hy - hr * 0.1, hr * 0.3, 1, blink); eye(ctx, hx + hr * 0.6, hy - hr * 0.1, hr * 0.26, 1, blink); }
      break;
    }
    case 'biped': {
      const ry = s * 0.45, rx = s * 0.38 * fat, by = -s * 0.75;
      tailOut(-rx * 0.8, by + ry * 0.5);
      for (const k of [-1, 1]) {
        blobPath(ctx, k * rx * 0.5, -s * 0.1, s * 0.13, s * 0.14);
        fillStroke(ctx, L.dark, lw);
      }
      ears(ctx, 0, by - ry * 1.5, s * 0.85, L, lw);
      blobPath(ctx, 0, by, rx, ry);
      fillStroke(ctx, L.main, lw);
      pattern(ctx, 0, by, rx, ry, L);
      blobPath(ctx, 0, by, rx, ry);
      ctx.lineWidth = lw;
      ctx.strokeStyle = OUT;
      ctx.stroke();
      const wave = Math.sin(t * 4 + sp.id) * 0.3;
      for (const k of [-1, 1]) {
        ctx.save();
        ctx.translate(k * rx * 0.9, by + ry * 0.1);
        ctx.rotate(k * (0.6 + (k > 0 ? wave : 0)));
        blobPath(ctx, 0, s * 0.15, s * 0.09, s * 0.2);
        fillStroke(ctx, L.main, lw);
        ctx.restore();
      }
      typeOnHead(0, by - ry * 1.55, s * 0.8);
      if (!opts.silhouette) drawFace(ctx, rx * 0.15, by - ry * 0.45, s * 0.6, L, blink);
      break;
    }
  }
  if (legend && !opts.silhouette) {
    // a little crown of light
    for (let i = 0; i < 3; i++) star(ctx, (i - 1) * s * 0.35, -s * 1.75 - Math.abs(i - 1) * -s * 0.1, s * 0.1, t + i);
  }
  ctx.restore();
}

export interface PersonLook { skin: string; hair: string; shirt: string; pants: string; hat?: string; captain?: boolean }
const SKINS = ['#f2c7a5', '#e0ac85', '#c68863', '#8d5a3c', '#f6d7bd'];
const HAIRS = ['#3a2416', '#7a4a22', '#e8c46a', '#1c1c1c', '#b5532a', '#cfcfcf'];
const SHIRTS = ['#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#f39c12', '#1abc9c', '#e84393', '#34495e'];
export function personLook(seed: number): PersonLook {
  const r = rng(seed);
  const p = <T>(a: T[]) => a[Math.floor(r() * a.length)];
  return { skin: p(SKINS), hair: p(HAIRS), shirt: p(SHIRTS), pants: p(['#2c3e50', '#5d4037', '#37474f', '#1a237e']), hat: r() < 0.3 ? p(SHIRTS) : undefined };
}

/** A village person standing on (x, y), `s` px tall-ish. dir 0 down 1 left 2 right 3 up. */
export function drawPerson(ctx: CanvasRenderingContext2D, look: PersonLook, x: number, y: number, s: number, dir: number, step: number) {
  ctx.save();
  ctx.translate(x, y);
  const lw = Math.max(1, s * 0.05);
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  blobPath(ctx, 0, 0, s * 0.3, s * 0.08);
  ctx.fill();
  const sw = Math.sin(step * Math.PI) * s * 0.08;
  ctx.lineWidth = lw;
  ctx.strokeStyle = OUT;
  // legs
  ctx.fillStyle = look.pants;
  ctx.beginPath();
  ctx.roundRect(-s * 0.17, -s * 0.32 + (sw > 0 ? -sw : 0), s * 0.14, s * 0.32, s * 0.04);
  ctx.roundRect(s * 0.03, -s * 0.32 + (sw < 0 ? sw : 0), s * 0.14, s * 0.32, s * 0.04);
  ctx.fill();
  ctx.stroke();
  // body
  ctx.beginPath();
  ctx.roundRect(-s * 0.24, -s * 0.66, s * 0.48, s * 0.38, s * 0.1);
  ctx.fillStyle = look.shirt;
  ctx.fill();
  ctx.stroke();
  if (look.captain) {
    star(ctx, 0, -s * 0.5, s * 0.1, 0);
  }
  // head
  blobPath(ctx, 0, -s * 0.84, s * 0.22, s * 0.21);
  ctx.fillStyle = look.skin;
  ctx.fill();
  ctx.stroke();
  // hair
  ctx.beginPath();
  if (dir === 3) ctx.ellipse(0, -s * 0.86, s * 0.22, s * 0.2, 0, 0, Math.PI * 2);
  else ctx.ellipse(0, -s * 0.92, s * 0.22, s * 0.13, 0, Math.PI, Math.PI * 2);
  ctx.fillStyle = look.hair;
  ctx.fill();
  if (look.hat || look.captain) {
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.98, s * 0.26, s * 0.06, 0, 0, Math.PI * 2);
    ctx.rect(-s * 0.15, -s * 1.12, s * 0.3, s * 0.14);
    ctx.fillStyle = look.captain ? '#ffcc33' : look.hat!;
    ctx.fill();
  }
  if (dir !== 3) {
    ctx.fillStyle = OUT;
    const ox = dir === 1 ? -s * 0.07 : dir === 2 ? s * 0.07 : 0;
    if (dir !== 2) { blobPath(ctx, ox - s * 0.07, -s * 0.83, s * 0.025, s * 0.035); ctx.fill(); }
    if (dir !== 1) { blobPath(ctx, ox + s * 0.07, -s * 0.83, s * 0.025, s * 0.035); ctx.fill(); }
  }
  ctx.restore();
}

/** A catch ball, closed, at (x, y) with radius r. */
export function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mega: boolean, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, Math.PI * 2);
  ctx.fillStyle = mega ? '#2f6fe0' : '#e53935';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI);
  ctx.fillStyle = '#fafafa';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.lineWidth = r * 0.16;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.stroke();
  if (mega) {
    ctx.fillStyle = '#ffd23a';
    blobPath(ctx, -r * 0.5, -r * 0.5, r * 0.15, r * 0.15);
    ctx.fill();
    blobPath(ctx, r * 0.5, -r * 0.5, r * 0.15, r * 0.15);
    ctx.fill();
  }
  ctx.restore();
}

/** A small canvas portrait of a pet, for menus. */
export function portrait(spId: number, px = 64, silhouette = false): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr;
  c.style.width = c.style.height = `${px}px`;
  const ctx = c.getContext('2d')!;
  ctx.scale(dpr, dpr);
  drawCreature(ctx, spId, px / 2, px * 0.9, px * 0.8, 0.5, 1, { silhouette });
  return c;
}
