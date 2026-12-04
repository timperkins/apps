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

/** Draws `fn` at (x, y) and at its wrapped copies, so a tile repeats without seams. */
function wrapped(size: number, x: number, y: number, r: number, fn: (x: number, y: number) => void) {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || py + r < 0 || px - r > size || py - r > size) continue;
      fn(px, py);
    }
  }
}

/**
 * Cork: a seamless tile of pressed granules. Returns the colour map and a height map for lighting.
 * Granules are lit from the top left in the colour map and raised in the height map; pores are dark.
 */
export function corkCanvas(): { color: HTMLCanvasElement; bump: HTMLCanvasElement } {
  const size = 512;
  const { canvas: c, ctx } = canvas(size, size, 1);
  const { canvas: bc, ctx: b } = canvas(size, size, 1);
  const rand = seeded(42);
  ctx.fillStyle = '#9a6a40';
  ctx.fillRect(0, 0, size, size);
  b.fillStyle = '#707070';
  b.fillRect(0, 0, size, size);

  // Broad blotches: cork is never one even colour.
  for (let i = 0; i < 70; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 20 + rand() * 60;
    const dark = rand() < 0.5;
    wrapped(size, x, y, r, (px, py) => {
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, dark ? 'rgba(80,48,24,0.22)' : 'rgba(200,150,100,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }

  // Granules, small and large, each with a lit top-left and shaded bottom-right.
  const tones = [
    [122, 80, 46],
    [140, 94, 56],
    [168, 118, 74],
    [186, 136, 88],
    [104, 66, 36],
    [204, 156, 104],
  ];
  for (let i = 0; i < 14000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const big = rand() < 0.08;
    const r = big ? 2.4 + rand() * 2.6 : 0.7 + rand() * 1.8;
    const ry = r * (0.55 + rand() * 0.6);
    const rot = rand() * Math.PI;
    const [cr, cg, cb] = tones[Math.floor(rand() * tones.length)];
    const a = 0.45 + rand() * 0.5;
    const height = 120 + Math.floor(rand() * 110);
    wrapped(size, x, y, r + 1, (px, py) => {
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = 'rgb(60,36,18)';
      ctx.beginPath();
      ctx.ellipse(px + 0.5, py + 0.6, r, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = a;
      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.beginPath();
      ctx.ellipse(px, py, r, ry, rot, 0, Math.PI * 2);
      ctx.fill();
      if (r > 1.4) {
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = 'rgb(236,196,148)';
        ctx.beginPath();
        ctx.ellipse(px - r * 0.3, py - ry * 0.3, r * 0.45, ry * 0.4, rot, 0, Math.PI * 2);
        ctx.fill();
      }
      b.globalAlpha = 0.7;
      b.fillStyle = `rgb(${height},${height},${height})`;
      b.beginPath();
      b.ellipse(px, py, r, ry, rot, 0, Math.PI * 2);
      b.fill();
    });
  }

  // Pores and old pin holes.
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.4 + rand() * (i < 60 ? 1.4 : 0.9);
    wrapped(size, x, y, r, (px, py) => {
      ctx.globalAlpha = 0.5 + rand() * 0.3;
      ctx.fillStyle = '#2e1b0e';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      b.globalAlpha = 0.9;
      b.fillStyle = '#101010';
      b.beginPath();
      b.arc(px, py, r, 0, Math.PI * 2);
      b.fill();
    });
  }
  ctx.globalAlpha = 1;
  b.globalAlpha = 1;
  return { color: c, bump: bc };
}

/** A small seamless grey noise tile, used as a bump map for paper fibre. */
export function paperBumpCanvas(): HTMLCanvasElement {
  const size = 256;
  const { canvas: c, ctx } = canvas(size, size, 1);
  const img = ctx.createImageData(size, size);
  const rand = seeded(11);
  for (let i = 0; i < size * size; i++) {
    const v = 118 + rand() * 20;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  // Fibres.
  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 9;
    const ang = rand() * Math.PI;
    const v = rand() < 0.5 ? 165 : 95;
    ctx.strokeStyle = `rgba(${v},${v},${v},0.5)`;
    ctx.lineWidth = 0.6;
    wrapped(size, x, y, len, (px, py) => {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      ctx.stroke();
    });
  }
  return c;
}

/** Paper fibres, fine mottling, slightly worn edges and a gentle vignette. */
function paperGrain(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, strength = 1) {
  const rand = seeded(seed);
  // Per-pixel mottling.
  const cw = ctx.canvas.width;
  const ch = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, cw, ch);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 9 * strength;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // Fibres.
  for (let i = 0; i < (w * h) / 60; i++) {
    ctx.strokeStyle = rand() < 0.5 ? `rgba(80,60,30,${0.05 * strength})` : `rgba(255,255,255,${0.09 * strength})`;
    ctx.lineWidth = 0.5;
    const x = rand() * w;
    const y = rand() * h;
    const len = 2 + rand() * 6;
    const ang = rand() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  // A few faint smudges and specks.
  for (let i = 0; i < 6; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 10 + rand() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(110,90,60,${0.035 * strength})`);
    g.addColorStop(1, 'rgba(110,90,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 10 * strength; i++) {
    ctx.fillStyle = `rgba(70,55,35,${0.15 + rand() * 0.2})`;
    ctx.fillRect(rand() * w, rand() * h, 0.6 + rand(), 0.6 + rand());
  }
  // Edges handled a lot get a touch darker.
  const edge = 7;
  const sides: [number, number, number, number, number, number, number, number][] = [
    [0, 0, 0, edge, 0, 0, w, edge],
    [0, h, 0, h - edge, 0, h - edge, w, edge],
    [0, 0, edge, 0, 0, 0, edge, h],
    [w, 0, w - edge, 0, w - edge, 0, edge, h],
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of sides) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(100,80,50,${0.16 * strength})`);
    g.addColorStop(1, 'rgba(100,80,50,0)');
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(90,70,40,${0.1 * strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawCardBase(ctx: CanvasRenderingContext2D, w: number, h: number, color: string, seed: number, lines: boolean) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  paperGrain(ctx, w, h, seed);
  // Light falls from the upper left across the sheet.
  const light = ctx.createLinearGradient(0, 0, w * 0.6, h * 1.2);
  light.addColorStop(0, 'rgba(255,255,255,0.07)');
  light.addColorStop(1, 'rgba(60,40,20,0.06)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);
  if (!lines) return;
  // Red rule under the title, faint blue rules for each line, red margin line.
  ctx.strokeStyle = 'rgba(214, 72, 86, 0.75)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, CARD.titleH);
  ctx.lineTo(w, CARD.titleH);
  ctx.stroke();
  // Printed rules soak into the paper unevenly.
  const rand = seeded(seed + 5);
  ctx.lineWidth = 1;
  for (let y = CARD.titleH + CARD.lineH; y < h - 6; y += CARD.lineH) {
    for (let x = 0; x < w; x += 24) {
      ctx.strokeStyle = `rgba(70, 120, 200, ${0.3 + rand() * 0.14})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(Math.min(w, x + 24), y);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(214, 72, 86, 0.7)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(CARD.margin, 0);
  ctx.lineTo(CARD.margin, h);
  ctx.stroke();
}

/**
 * A graphite pencil stroke through points, drawn up to `progress` (0..1) of its length.
 * Pressure tapers at both ends; the line is built from a soft core plus grainy specks, so it
 * catches the paper texture the way graphite does.
 */
export function pencilStroke(ctx: CanvasRenderingContext2D, points: [number, number][], progress: number, seed: number, width = 2.6) {
  if (progress <= 0) return;
  const rand = seeded(seed);
  const pts: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 1.5));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
    }
  }
  pts.push(points[points.length - 1]);
  const total = pts.length;
  const count = Math.max(2, Math.floor(total * Math.min(1, progress)));
  // A slow wobble, as a hand never draws perfectly straight.
  const wobble = pts.map((_, i) => Math.sin(i * 0.11 + seed) * 0.5 + Math.sin(i * 0.37 + seed * 3) * 0.25);
  const pressure = (i: number) => {
    const t = i / (total - 1);
    return 0.45 + 0.55 * Math.min(1, t / 0.12, (1 - t) / 0.18);
  };
  ctx.save();
  ctx.lineCap = 'round';
  // Soft core, segment by segment so the width follows the pressure.
  for (let i = 1; i < count; i++) {
    const p = pressure(i);
    ctx.strokeStyle = `rgba(58, 60, 68, ${0.5 * p})`;
    ctx.lineWidth = width * (0.7 + 0.3 * p);
    ctx.beginPath();
    ctx.moveTo(pts[i - 1][0], pts[i - 1][1] + wobble[i - 1]);
    ctx.lineTo(pts[i][0], pts[i][1] + wobble[i]);
    ctx.stroke();
  }
  // Graphite grain: dark specks and a few light, shiny ones.
  for (let i = 0; i < count; i++) {
    const p = pressure(i);
    const [x, y] = pts[i];
    for (let k = 0; k < 4; k++) {
      const ox = (rand() - 0.5) * width * 1.1;
      const oy = (rand() - 0.5) * width * 1.1 + wobble[i];
      const sz = 0.5 + rand() * 0.9;
      const shine = rand() < 0.12;
      ctx.fillStyle = shine ? `rgba(150,152,162,${0.35 * p})` : `rgba(38,40,48,${(0.18 + rand() * 0.4) * p})`;
      ctx.fillRect(x + ox, y + oy, sz, sz);
    }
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

/** The pale, fibrous rim a torn sheet shows along its edge. */
function tornRim(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, inset: number, color: string) {
  ctx.save();
  tornPath(ctx, w, h, seed, inset);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(120,100,70,0.25)';
  ctx.stroke();
  ctx.restore();
}

const WORDS = (
  'the board met on tuesday to discuss plans for the new library wing and residents spoke ' +
  'in favor of longer hours while others asked about parking near the park a light rain is ' +
  'expected through the afternoon with clearing skies by evening the market reported steady ' +
  'trade in apples pears and winter squash local schools will close early friday for the ' +
  'holiday concert tickets remain available at the box office council members agreed to ' +
  'repair the old bridge before spring and the mayor thanked volunteers for their work'
).split(' ');

export function drawNewspaper(ctx: CanvasRenderingContext2D, w: number, h: number, date: Date) {
  ctx.save();
  tornPath(ctx, w, h, 99);
  ctx.clip();
  // Newsprint: off-white, a little yellowed, with foxing.
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#eee6cf');
  base.addColorStop(1, '#e4d9bb');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  paperGrain(ctx, w, h, 7, 1.7);
  const rand = seeded(5);
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(150,110,50,${0.04 + rand() * 0.06})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 1 + rand() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  const inkColor = 'rgba(28,26,24,0.9)';
  ctx.fillStyle = inkColor;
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
  ctx.fillRect(16, 142, w - 32, 0.6);
  // Columns of real (tiny) body text, with a halftone photo in the middle column.
  ctx.textAlign = 'left';
  const cols = 3;
  const gap = 8;
  const colW = (w - 32 - gap * (cols - 1)) / cols;
  let word = 0;
  for (let c = 0; c < cols; c++) {
    const x0 = 16 + c * (colW + gap);
    if (c > 0) ctx.fillRect(x0 - gap / 2, 148, 0.5, h - 150);
    let y = 154;
    if (c === 1) {
      halftone(ctx, x0, 148, colW, 30, seeded(77));
      y = 186;
    } else {
      ctx.font = `700 7.5px ${NEWS}`;
      ctx.fillText(c === 0 ? 'TOWN NOTES' : 'WEATHER', x0, y);
      y += 8;
    }
    ctx.font = `400 6px ${NEWS}`;
    while (y < h - 4) {
      let line = '';
      while (ctx.measureText(`${line} ${WORDS[word % WORDS.length]}`).width < colW) {
        line = line ? `${line} ${WORDS[word % WORDS.length]}` : WORDS[word % WORDS.length];
        word++;
      }
      ctx.fillText(line, x0, y);
      y += 6.6;
    }
  }
  // A faint fold crease.
  const crease = ctx.createLinearGradient(0, h * 0.62 - 3, 0, h * 0.62 + 3);
  crease.addColorStop(0, 'rgba(255,255,255,0)');
  crease.addColorStop(0.45, 'rgba(255,255,255,0.35)');
  crease.addColorStop(0.55, 'rgba(90,70,40,0.12)');
  crease.addColorStop(1, 'rgba(90,70,40,0)');
  ctx.fillStyle = crease;
  ctx.fillRect(0, h * 0.62 - 3, w, 6);
  ctx.restore();
  tornRim(ctx, w, h, 99, 4, 'rgba(250,246,234,0.9)');
}

/** A small halftone "photo": dots sized by a soft made-up image. */
function halftone(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rand: () => number) {
  const blobs = Array.from({ length: 4 }, () => [rand() * w, rand() * h, 6 + rand() * 14]);
  const step = 2.2;
  ctx.save();
  ctx.fillStyle = 'rgba(28,26,24,0.85)';
  for (let py = 0; py < h; py += step) {
    for (let px = (py / step) % 2 ? step / 2 : 0; px < w; px += step) {
      let v = 0.25 + 0.25 * (py / h);
      for (const [bx, by, br] of blobs) v += 0.5 * Math.max(0, 1 - Math.hypot(px - bx, py - by) / br);
      const r = Math.min(1, v) * step * 0.55;
      if (r < 0.15) continue;
      ctx.beginPath();
      ctx.arc(x + px, y + py, r, 0, Math.PI * 2);
      ctx.fill();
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
  tornRim(ctx, w, h, seed, 3, 'rgba(255,255,255,0.75)');
}

/**
 * A soft blurred rectangle for shadows. Uses the canvas shadow (shadowBlur) rather than
 * ctx.filter, which Safari doesn't support: the rect itself is drawn off-canvas and only its
 * blurred shadow lands inside.
 */
export function shadowCanvas(w: number, h: number, blur: number): HTMLCanvasElement {
  const pad = blur * 3;
  const scale = w < 80 ? 2 : 0.5;
  const { canvas: c, ctx } = canvas(w + pad * 2, h + pad * 2, scale);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const away = c.width + 100;
  ctx.shadowColor = '#000';
  // shadowBlur is roughly twice the Gaussian sigma, in canvas pixels.
  ctx.shadowBlur = blur * scale * 2;
  ctx.shadowOffsetX = away;
  ctx.fillStyle = '#000';
  ctx.fillRect(pad * scale - away, pad * scale, w * scale, h * scale);
  return c;
}
