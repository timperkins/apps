// The map breaking apart when the ground gives way: a picture of the last moment on the old map, cut into jagged pieces
// that tumble away and show the new map far below.

interface Piece { pts: [number, number][]; cx: number; cy: number; delay: number; spin: number; dx: number; dy: number }
export interface Crumble {
  /** How big to draw the new map: small while you're high above it, 1 when you land. */ zoom(now: number): number;
  /** Draws the falling pieces. False once they're all gone. */ draw(ctx: CanvasRenderingContext2D, W: number, H: number, now: number): boolean;
}
const TIME = 1.5;

export function crumble(canvas: HTMLCanvasElement): Crumble {
  const pic = document.createElement('canvas');
  pic.width = canvas.width; pic.height = canvas.height;
  pic.getContext('2d')!.drawImage(canvas, 0, 0);
  // a bumpy grid of corners, each square cut in two
  const NX = 7, NY = 5, at: [number, number][][] = [];
  for (let y = 0; y <= NY; y++) {
    at.push([]);
    for (let x = 0; x <= NX; x++) {
      const edgeX = x === 0 || x === NX, edgeY = y === 0 || y === NY;
      at[y].push([(x + (edgeX ? 0 : (Math.random() - 0.5) * 0.7)) / NX, (y + (edgeY ? 0 : (Math.random() - 0.5) * 0.7)) / NY]);
    }
  }
  const pieces: Piece[] = [];
  const add = (...pts: [number, number][]) => {
    const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
    // the middle goes first
    pieces.push({ pts, cx, cy, delay: Math.hypot(cx - 0.5, cy - 0.5) * 0.7 + Math.random() * 0.12, spin: (Math.random() - 0.5) * 3, dx: (cx - 0.5) * 0.25, dy: (cy - 0.5) * 0.25 });
  };
  for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) {
    const a = at[y][x], b = at[y][x + 1], c = at[y + 1][x], d = at[y + 1][x + 1];
    if ((x + y) % 2) { add(a, b, c); add(b, d, c); } else { add(a, b, d); add(a, d, c); }
  }
  const start = performance.now() / 1000;
  return {
    zoom(now) { const k = Math.min(1, (now - start) / TIME); return 0.45 + 0.55 * (1 - (1 - k) ** 3); },
    draw(ctx, W, H, now) {
      const t = now - start;
      if (t > TIME) return false;
      for (const p of pieces) {
        const k = Math.max(0, (t - p.delay) / (TIME - p.delay * 1.2));
        if (k >= 1) continue;
        const s = 1 - k * 0.92;
        ctx.save();
        ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        ctx.translate((p.cx - p.dx * k) * W, (p.cy - p.dy * k) * H);
        ctx.rotate(p.spin * k * k); ctx.scale(s, s);
        ctx.translate(-p.cx * W, -p.cy * H);
        ctx.beginPath();
        p.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)));
        ctx.closePath();
        ctx.save(); ctx.clip(); ctx.drawImage(pic, 0, 0, W, H); ctx.restore();
        ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.restore();
      }
      return true;
    },
  };
}
