// Canvas drawing for the corkboard: cork, notecards, pencil marks and paper scraps.

export const HAND = '"Caveat", "Bradley Hand", cursive';
export const NEWS = '"Old Standard TT", "Times New Roman", serif';
export const BLACKLETTER = '"UnifrakturMaguntia", "Old English Text MT", serif';
export const PENCIL = 'rgba(52, 54, 62, 0.88)';
export const INK = '#26324a';

export const CARD = {
  titleH: 62,
  lineH: 40,
  margin: 54,
  bottom: 20,
  textSize: 27,
  titleSize: 31,
};

export const PASTELS = ['#fdf2a6', '#f9d2df', '#cfe5f8', '#d5efcd', '#e4d8f6', '#fddfc3'];

export function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return Math.abs(h) || 1;
}

export function canvas(w: number, h: number, scale: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * scale));
  c.height = Math.max(1, Math.ceil(h * scale));
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  return { canvas: c, ctx };
}

/** Cork: warm brown base with layered granules. Tiles seamlessly enough at this density. */
export function corkCanvas(): HTMLCanvasElement {
  const size = 512;
  const { canvas: c, ctx } = canvas(size, size, 1);
  ctx.fillStyle = '#a5754b';
  ctx.fillRect(0, 0, size, size);
  const rand = seeded(42);
  const colors = ['#7d5232', '#8c5e3a', '#b8875a', '#c79a6b', '#6b4428', '#d2a876'];
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    ctx.globalAlpha = 0.25 + rand() * 0.5;
    const r = 0.6 + rand() * 2.4;
    const x = rand() * size;
    const y = rand() * size;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.7), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Old pin holes.
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#3a2414';
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 0.8 + rand() * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

/** Paper fibres and a gentle edge vignette, for realism. */
function paperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, strength = 1) {
  const rand = seeded(seed);
  for (let i = 0; i < (w * h) / 40; i++) {
    ctx.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${0.025 * strength})` : `rgba(255,255,255,${0.05 * strength})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 0.6);
  }
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(90,70,40,${0.12 * strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawCardBase(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, seed: number, lines: boolean) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  paperGrain(ctx, w, h, seed);
  if (!lines) return;
  // Red rule under the title, faint blue rules for each line, red margin line.
  ctx.strokeStyle = 'rgba(214, 72, 86, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, CARD.titleH);
  ctx.lineTo(w, CARD.titleH);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(70, 120, 200, 0.38)';
  ctx.lineWidth = 1;
  for (let y = CARD.titleH + CARD.lineH; y < h - 6; y += CARD.lineH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(214, 72, 86, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(CARD.margin, 0);
  ctx.lineTo(CARD.margin, h);
  ctx.stroke();
}

/** A wobbly pencil stroke through points, drawn up to `progress` (0..1) of its length. */
export function pencilStroke(ctx: CanvasRenderingContext2D, points: [number, number][], progress: number, seed: number, width = 2.6) {
  if (progress <= 0) return;
  const rand = seeded(seed);
  // Resample into many short segments so partial drawing looks continuous.
  const pts: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  pts.push(points[points.length - 1]);
  const count = Math.max(2, Math.floor(pts.length * Math.min(1, progress)));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Two passes with slight offsets give a graphite texture.
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? PENCIL : 'rgba(90, 92, 100, 0.45)';
    ctx.lineWidth = pass === 0 ? width : width * 0.6;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const jx = (rand() - 0.5) * 0.9 + (pass ? 0.6 : 0);
      const jy = (rand() - 0.5) * 0.9 - (pass ? 0.4 : 0);
      const [x, y] = pts[i];
      if (i === 0) ctx.moveTo(x + jx, y + jy);
      else ctx.lineTo(x + jx, y + jy);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** A hand-drawn check in the margin of a row whose top is at `top`. */
export function checkPoints(top: number, seed: number): [number, number][] {
  const r = seeded(seed);
  const cy = top + CARD.lineH * 0.55;
  return [
    [14 + r() * 3, cy - 2 + r() * 2],
    [21 + r() * 2, cy + 8 + r() * 2],
    [26, cy + 10],
    [40 + r() * 3, cy - 12 - r() * 3],
    [46 + r() * 2, cy - 17 - r() * 2],
  ];
}

export function strikePoints(top: number, x0: number, x1: number, seed: number): [number, number][] {
  const r = seeded(seed);
  const y = top + CARD.lineH * 0.58;
  const mid = (x0 + x1) / 2;
  return [
    [x0 - 4, y + r() * 2 - 1],
    [mid, y - 1.5 + r() * 3],
    [x1 + 6, y - 2 + r() * 3],
  ];
}

export function fitText(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(s + '…').width > max) s = s.slice(0, -1);
  return s + '…';
}

/** A torn paper scrap outline (random jagged edges) as a clip path. */
export function tornPath(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, inset = 4) {
  const r = seeded(seed);
  const step = 7;
  ctx.beginPath();
  ctx.moveTo(inset, inset + r() * 3);
  for (let x = inset; x <= w - inset; x += step) ctx.lineTo(x, inset + r() * 4);
  for (let y = inset; y <= h - inset; y += step) ctx.lineTo(w - inset - r() * 4, y);
  for (let x = w - inset; x >= inset; x -= step) ctx.lineTo(x, h - inset - r() * 4);
  for (let y = h - inset; y >= inset; y -= step) ctx.lineTo(inset + r() * 4, y);
  ctx.closePath();
}

export function drawNewspaper(ctx: CanvasRenderingContext2D, w: number, h: number, date: Date) {
  ctx.save();
  tornPath(ctx, w, h, 99);
  ctx.clip();
  ctx.fillStyle = '#efe9d6';
  ctx.fillRect(0, 0, w, h);
  paperGrain(ctx, w, h, 7, 1.6);
  ctx.fillStyle = '#1f1d1a';
  ctx.textBaseline = 'alphabetic';
  // Masthead strip.
  ctx.font = `30px ${BLACKLETTER}`;
  ctx.textAlign = 'center';
  ctx.fillText('The Daily Board', w / 2, 40);
  ctx.fillRect(16, 50, w - 32, 1.5);
  ctx.fillRect(16, 53, w - 32, 0.6);
  ctx.font = `700 10px ${NEWS}`;
  const year = date.getFullYear();
  ctx.fillText(`VOL. ${year - 2000}  ·  NO. ${dayOfYear(date)}  ·  FIVE CENTS`, w / 2, 66);
  ctx.fillRect(16, 72, w - 32, 0.6);
  // Headline: today's date.
  const weekday = date.toLocaleDateString(undefined, { weekday: 'long' }).toUpperCase();
  const rest = date.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
  ctx.font = `700 34px ${NEWS}`;
  ctx.fillText(weekday, w / 2, 108);
  ctx.font = `italic 400 19px ${NEWS}`;
  ctx.fillText(rest, w / 2, 134);
  // A few columns of tiny body text.
  const rand = seeded(5);
  ctx.fillStyle = 'rgba(30,28,25,0.42)';
  const cols = 3;
  const colW = (w - 40) / cols;
  for (let c = 0; c < cols; c++) {
    for (let y = 150; y < h - 8; y += 6) {
      const len = colW - 10 - (rand() < 0.15 ? rand() * colW * 0.5 : 0);
      ctx.fillRect(20 + c * colW, y, len, 2.2);
    }
  }
  ctx.restore();
}

function dayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 86400000);
}

export function drawScrap(ctx: CanvasRenderingContext2D, w: number, h: number, text: string, color: string, seed: number) {
  ctx.save();
  tornPath(ctx, w, h, seed, 3);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  paperGrain(ctx, w, h, seed, 1.2);
  ctx.fillStyle = PENCIL;
  ctx.font = `600 ${Math.round(h * 0.5)}px ${HAND}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  ctx.restore();
}

/** Blurred rounded rect for soft shadows. */
export function shadowCanvas(w: number, h: number, blur: number): HTMLCanvasElement {
  const pad = blur * 2;
  const { canvas: c, ctx } = canvas(w + pad * 2, h + pad * 2, 0.5);
  ctx.filter = `blur(${blur}px)`;
  ctx.fillStyle = '#000';
  ctx.fillRect(pad, pad, w, h);
  return c;
}
