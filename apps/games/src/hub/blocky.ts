// A small blocky toy person for the 2D games that draw their own people: square head, block body,
// block arms and legs. Everything is drawn from the feet up, so it can stand anywhere at any size.

export interface BlockyLook {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  shoes?: string;
  style?: 'short' | 'long' | 'bun' | 'curly' | 'spiky' | 'bald' | 'none';
  hat?: string;
  /** Hat shape: a cap with a peak, or a helmet or hood that wraps the head. */
  hatKind?: 'cap' | 'helmet' | 'hood' | 'top';
  /** A stripe across the shirt. */
  trim?: string;
  glasses?: boolean;
}

export interface BlockyPose {
  /** Which way it looks across the screen, -1 left to 1 right. */
  look?: number;
  /** Seen from behind. */
  back?: boolean;
  /** Walk swing, -1 to 1 (0 is standing still). */
  step?: number;
  /** Arms up, 0 to 1. */
  arms?: number;
  /** Leave out the shadow on the floor. */
  noShadow?: boolean;
}

const cache = new Map<string, string>();
/** Lighter (f > 0) or darker (f < 0). Only #rrggbb colours change; anything else comes back as it is. */
function tone(hex: string, f: number): string {
  if (hex.length !== 7 || hex[0] !== '#') return hex;
  const key = hex + f;
  let v = cache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16);
    const m = (c: number) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f);
    v = `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
    if (cache.size > 4000) cache.clear();
    cache.set(key, v);
  }
  return v;
}

/** Draws a person with its feet at (x, y), `h` tall from feet to the top of the head. */
export function drawBlocky(c: CanvasRenderingContext2D, x: number, y: number, h: number, l: BlockyLook, p: BlockyPose = {}) {
  const u = h / 40; // drawn on a 40-high grid
  const step = p.step ?? 0;
  const look = Math.max(-1, Math.min(1, p.look ?? 0));
  const back = !!p.back;
  const arms = p.arms ?? 0;
  const style = l.style ?? 'short';
  c.save();
  c.translate(x, y);
  c.scale(u, u);
  const box = (bx: number, by: number, w: number, hh: number, col: string, r = 1) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(bx, by, w, hh, r);
    c.fill();
  };
  // A block: a flat front with a light top edge and a dark side, so it looks solid.
  const block = (bx: number, by: number, w: number, hh: number, col: string, r = 1) => {
    box(bx, by, w, hh, col, r);
    box(bx + w - Math.min(1.6, w * 0.25), by + 0.4, Math.min(1.6, w * 0.25), hh - 0.8, tone(col, -0.22), 0.5);
    box(bx + 0.6, by, w - 1.2, 0.9, tone(col, 0.28), 0.4);
  };
  if (!p.noShadow) {
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.beginPath();
    c.ellipse(0, 0, 11, 3.6, 0, 0, Math.PI * 2);
    c.fill();
  }
  const bob = -Math.abs(step) * 0.8;
  // legs
  for (const s of [-1, 1]) {
    const up = Math.max(0, step * s) * 2.6;
    block(s < 0 ? -6 : 0.4, -12, 5.6, 10.5 - up, l.pants, 0.6);
    box(s < 0 ? -6.4 : 0.2, -2.6 - up, 6.2, 2.6, l.shoes ?? '#2b2530', 0.8);
  }
  c.translate(0, bob);
  // arms, on their shoulders
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 8.9, -23.5);
    c.rotate(-s * (0.08 + arms * 2.6) + (arms ? 0 : step * 0.35));
    block(-2.1, 0, 4.2, 6.5, l.shirt, 0.8);
    box(-1.9, 6.2, 3.8, 5.2, l.skin, 1);
    c.restore();
  }
  // body
  if (style === 'long' && !back) box(-8.2, -34, 16.4, 13, tone(l.hair, -0.15), 1.5);
  block(-6.9, -24.4, 13.8, 13.2, l.shirt, 1.2);
  if (l.trim) box(-6.9, -17.6, 13.8, 2.2, l.trim, 0);
  box(-6.9, -12.6, 13.8, 1.8, tone(l.pants, -0.25), 0);
  // head
  block(-7.4, -39.4, 14.8, 14.4, l.skin, 2);
  if (!back) {
    const e = look * 2.4;
    for (const s of [-1, 1]) {
      box(e + s * 3.1 - 1.2, -33.4, 2.4, 3.4, '#241a26', 0.8);
      box(e + s * 3.1 - 0.8, -33, 0.9, 1.1, '#ffffff', 0.4);
    }
    c.strokeStyle = tone(l.skin, -0.5);
    c.lineWidth = 0.9;
    c.beginPath();
    c.moveTo(e - 1.8, -28.4);
    c.quadraticCurveTo(e, -27, e + 1.8, -28.4);
    c.stroke();
    if (l.glasses) {
      c.strokeStyle = '#16141a';
      c.lineWidth = 0.9;
      c.strokeRect(e - 5.4, -34, 4.6, 4.6);
      c.strokeRect(e + 0.8, -34, 4.6, 4.6);
      c.beginPath(); c.moveTo(e - 0.8, -32); c.lineTo(e + 0.8, -32); c.stroke();
    }
  }
  // hair
  const hc = l.hair;
  if (style !== 'none' && style !== 'bald') {
    if (back) box(-8, -40.4, 16, style === 'long' ? 20 : 12.5, hc, 2);
    else {
      box(-8, -40.6, 16, 4.6, hc, 1.6);
      box(-8, -38, 2.2, 6, hc, 0.6);
      box(5.8, -38, 2.2, 6, tone(hc, -0.15), 0.6);
      if (style === 'long') { box(-8.4, -38, 2.6, 15, hc, 1); box(5.8, -38, 2.6, 15, tone(hc, -0.15), 1); }
    }
    box(-6.4, -40.4, 9, 1, tone(hc, 0.22), 0.5);
    if (style === 'bun') box(-3.2, -45, 6.4, 5.4, hc, 1.4);
    if (style === 'curly') for (let i = 0; i < 5; i++) box(-9 + i * 3.7, -43 + (i % 2), 4.4, 4.4, i % 2 ? tone(hc, 0.1) : hc, 1.4);
    if (style === 'spiky') {
      c.fillStyle = hc;
      c.beginPath();
      for (let i = 0; i < 4; i++) { c.moveTo(-8 + i * 4, -39.6); c.lineTo(-5.6 + i * 4, -45.4); c.lineTo(-4 + i * 4, -39.6); }
      c.fill();
    }
  } else if (style === 'bald' && !back) {
    box(-4.6, -27.6, 9.2, 3.4, hc, 1); // a beard instead
  }
  // hats
  if (l.hat) {
    const k = l.hatKind ?? 'cap';
    if (k === 'cap') {
      block(-8.2, -43, 16.4, 6, l.hat, 1.6);
      if (!back) box(-6 + look * 5, -38, 12, 1.8, tone(l.hat, -0.25), 0.8);
    } else if (k === 'helmet') {
      block(-8.6, -43, 17.2, 8, l.hat, 2.4);
      box(-9.4, -36.4, 18.8, 1.8, tone(l.hat, -0.2), 0.6);
    } else if (k === 'hood') {
      if (back) block(-8.8, -42, 17.6, 18, l.hat, 2.6);
      else { block(-8.8, -42, 17.6, 6, l.hat, 2.4); box(-8.8, -38, 2.4, 13.5, l.hat, 0.8); box(6.4, -38, 2.4, 13.5, tone(l.hat, -0.2), 0.8); }
    } else {
      block(-6, -49, 12, 10, l.hat, 0.8);
      box(-9.6, -40.4, 19.2, 2, tone(l.hat, -0.25), 0.8);
    }
  }
  c.restore();
}
