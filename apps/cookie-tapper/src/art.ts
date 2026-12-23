// Baked art: the big cookie and the rolling pin, painted onto canvases and used as pictures.
import { urlOf } from './icons';
import { fillOf, outline, puff, shadow, solid, tube } from './real';

function canvas(px: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = px;
  const g = cv.getContext('2d')!;
  g.scale(px / 210, px / 210);
  draw(g);
  return cv;
}

/** Steady random numbers, so the cookie always bakes the same way. */
function dice(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function edge(cx: number, cy: number, r: number, rough: number): Path2D {
  const p = new Path2D();
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * Math.PI * 2;
    const k = 1 + rough * (Math.sin(a * 5 + 1) + 0.7 * Math.sin(a * 11 + 2) + 0.5 * Math.sin(a * 23) + 0.35 * Math.sin(a * 41 + 4));
    p.lineTo(cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k);
  }
  p.closePath();
  return p;
}

// Chocolate chunks: x, y, size, turn
const CHIPS: [number, number, number, number][] = [
  [70, 62, 13, 20], [128, 52, 11, -15], [150, 98, 14, 40], [96, 104, 12, 0], [56, 118, 11, 60],
  [112, 150, 14, -30], [156, 146, 10, 10], [74, 158, 10, 80], [132, 80, 7, 0], [92, 70, 7, 30],
  [170, 120, 7, 0], [40, 90, 7, 50],
];

function bake(g: CanvasRenderingContext2D): void {
  const r = dice(77);
  const disc = edge(105, 103, 93, 0.013);
  g.save();
  g.shadowColor = 'rgba(60,28,8,0.55)';
  g.shadowBlur = 22;
  g.shadowOffsetY = 14;
  g.fillStyle = '#a8662a';
  g.fill(disc);
  g.restore();
  solid(g, disc, fillOf(g, 'sand', 0, 0, 120, '#dc9c50'), 20, 0.05);
  g.save();
  g.clip(disc);
  // darker toward the rim, where the oven caught it
  const toast = g.createRadialGradient(98, 92, 30, 105, 103, 95);
  toast.addColorStop(0, 'rgba(255,222,150,0.4)');
  toast.addColorStop(0.6, 'rgba(230,160,80,0.05)');
  toast.addColorStop(0.86, 'rgba(140,72,20,0.4)');
  toast.addColorStop(1, 'rgba(84,36,6,0.8)');
  g.fillStyle = toast;
  g.fillRect(0, 0, 210, 210);
  // bumps and dimples in the dough
  for (let i = 0; i < 260; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 88;
    const x = 105 + Math.cos(a) * d;
    const y = 103 + Math.sin(a) * d;
    const s = 2 + r() * 7;
    puff(g, x + s * 0.3, y + s * 0.35, s, '#7a4212', 0.28);
    puff(g, x - s * 0.25, y - s * 0.3, s * 0.8, '#ffe2a6', 0.3);
  }
  // cracks where it rose
  g.lineCap = g.lineJoin = 'round';
  for (let i = 0; i < 17; i++) {
    const a = r() * Math.PI * 2;
    const d = 24 + r() * 58;
    let x = 105 + Math.cos(a) * d;
    let y = 103 + Math.sin(a) * d;
    let turn = a + Math.PI / 2 + (r() - 0.5);
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < 6; k++) {
      turn += (r() - 0.5) * 1.3;
      x += Math.cos(turn) * 6;
      y += Math.sin(turn) * 6;
      pts.push([x, y]);
    }
    for (const [dx, col, w] of [[1.1, 'rgba(255,232,180,0.6)', 1.6], [0, 'rgba(84,40,8,0.75)', 2]] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      pts.forEach(([px, py], k) => (k ? g.lineTo(px + dx, py + dx) : g.moveTo(px + dx, py + dx)));
      g.stroke();
    }
  }
  for (let i = 0; i < 420; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 90;
    g.fillStyle = r() < 0.5 ? 'rgba(255,240,205,0.55)' : 'rgba(90,44,10,0.45)';
    g.fillRect(105 + Math.cos(a) * d, 103 + Math.sin(a) * d, 0.5 + r(), 0.5 + r());
  }
  g.restore();
  // chunks of chocolate, half sunk and a little melted
  for (const [x, y, s, t] of CHIPS) {
    g.save();
    g.translate(x, y - 2);
    puff(g, 1, 3, s * 1.7, '#5a2a08', 0.6);
    g.rotate((t * Math.PI) / 180);
    const k = () => 0.86 + r() * 0.28;
    const chunk = outline([[-s * k(), -s * 0.3], [-s * 0.5, -s * k()], [s * 0.45, -s * 0.9 * k()], [s * k(), -s * 0.1], [s * 0.6, s * 0.85 * k()], [-s * 0.4, s * 0.9 * k()]]);
    const melt = g.createLinearGradient(-s, -s, s, s);
    melt.addColorStop(0, '#8a5434');
    melt.addColorStop(0.4, '#4f2814');
    melt.addColorStop(1, '#1e0c04');
    g.fillStyle = melt;
    g.fill(chunk);
    g.fillStyle = 'rgba(122,72,44,0.55)';
    g.fill(outline([[-s * 0.55, -s * 0.24], [-s * 0.2, -s * 0.58], [s * 0.42, -s * 0.5], [s * 0.5, 0], [s * 0.1, s * 0.3], [-s * 0.38, s * 0.28]]));
    g.restore();
    puff(g, x - s * 0.35, y - s * 0.6, s * 0.28, '#ffe0c4', 0.5);
  }
  // flakes of sea salt
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 76;
    g.save();
    g.translate(105 + Math.cos(a) * d, 101 + Math.sin(a) * d);
    g.rotate(r() * 3);
    g.fillStyle = 'rgba(60,24,4,0.4)';
    g.fillRect(0.6, 0.8, 2.4, 1.7);
    g.fillStyle = 'rgba(255,253,246,0.92)';
    g.fillRect(0, 0, 2.4, 1.7);
    g.restore();
  }
}

export const cookieHtml = (): string => `<img src="${urlOf('big-cookie', () => canvas(840, bake))}" alt="" draggable="false">`;

export const rollingPinHtml = (): string =>
  `<img src="${urlOf('rolling-pin', () =>
    canvas(192, (g) => {
      g.translate(105, 105);
      shadow(g, 4, 50, 76, 12, 0.4);
      g.rotate(-0.5);
      for (const d of [-1, 1]) solid(g, tube([[d * 56, 0], [d * 96, 0]], [15, 20]), fillOf(g, 'wood', 0, 0, 50, '#7a4a26'), 6, 0.5);
      const barrel = new Path2D();
      barrel.roundRect(-64, -24, 128, 48, 12);
      solid(g, barrel, fillOf(g, 'wood', 0, 0, 110, '#dcb07a'), 15, 0.4);
      for (let i = 0; i < 24; i++) puff(g, Math.sin(i * 7) * 58, Math.cos(i * 5) * 19, 4, '#fffaf0', 0.35);
    }),
  )}" alt="">`;
