// Pixel-art sprites, painted in code on small grids and outlined automatically,
// in the style of the Lenny reference drawing (black outlines, flat muted colours).

import type { Keepsake } from './keepsakes';

export type Dir = 'down' | 'up' | 'side';

const PAL: Record<string, string> = {
  K: '#212121', // outline
  s: '#a1887f', // Lenny skin
  d: '#8d6e63', // skin shade
  b: '#6d4c41', // dirt
  h: '#3e2723', // hair
  H: '#5d4037', // hair highlight
  w: '#bdbdbd', // grey shirt
  g: '#9e9e9e', // shirt shade
  W: '#fafafa', // white
  L: '#e0e0e0', // light grey
  m: '#424242', // mouth
  e: '#d7ccc8', // eye shade
  t: '#00838f', // teal trousers
  T: '#006064', // dark teal
  // Jeff
  p: '#efe9e1', // pale skin
  q: '#cbbfb1', // pale shade
  o: '#0b0b0d', // jeff outline / black
  X: '#26262f', // tuxedo
  Y: '#3d3d4b', // lapel
  r: '#c62828', // red
  i: '#4a0e0e', // dark red iris
  u: '#8fd0ff', // sweat
  z: '#9e9e9e', // grey wisps
  // guards
  n: '#1f2a44', // navy cap
  N: '#2d3b5c', // cap highlight
  c: '#c9a27e', // guard skin
  C: '#a9825e', // guard skin shade
  v: '#454c56', // uniform
  V: '#353a42', // uniform shade
  y: '#f2c94c', // badge yellow
  // dog
  k: '#1b1b1b', // black coat
  a: '#a0602a', // tan
  A: '#7a4520', // tan shade
  // items
  G: '#2e7d32', // bottle green
  F: '#66bb6a', // bottle light
  R: '#8d6e63', // meat brown
  M: '#e57373', // meat pink
  O: '#ff9800', // orange spark
  S: '#757575', // stone
  P: '#9e9e9e', // stone light
  Q: '#5a5a5a', // stone dark
};

function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * k + (k > 1 ? 6 : 0))));
  return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
}

class Painter {
  w: number;
  h: number;
  px: (string | null)[];
  ox = 0;
  oy = 0;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.px = new Array(w * h).fill(null);
  }
  set(x: number, y: number, c: string) {
    x += this.ox;
    y += this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x];
  }
  rect(x: number, y: number, w: number, h: number, c: string) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  dots(c: string, pts: [number, number][]) {
    for (const [x, y] of pts) this.set(x, y, c);
  }
  row(y: number, x0: number, x1: number, c: string) {
    for (let x = x0; x <= x1; x++) this.set(x, y, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, c);
      }
  }
  /** Rim shading: darkens pixels on the lower/right edge of a shape, lightens the upper/left. */
  shade(colors: string[]) {
    const set = new Set(colors);
    const out = this.px.slice();
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c || !set.has(c)) continue;
        const hex = PAL[c] ?? c;
        const empty = (dx: number, dy: number) => {
          const n = this.get(x + dx, y + dy);
          return !n || n === 'K' || n === 'o';
        };
        if (empty(1, 0) || empty(0, 1)) out[y * this.w + x] = tint(hex, 0.78);
        else if (empty(-1, 0) || empty(0, -1)) out[y * this.w + x] = tint(hex, 1.14);
      }
    this.px = out;
  }
  /** Adds a 1px outline around everything painted so far. */
  outline(c = 'K') {
    const add: [number, number][] = [];
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y)) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
      }
    for (const [x, y] of add) this.set(x, y, c);
  }
  canvas(): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = this.w;
    cv.height = this.h;
    const ctx = cv.getContext('2d')!;
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        const c = this.px[y * this.w + x];
        if (!c) continue;
        ctx.fillStyle = PAL[c] ?? c;
        ctx.fillRect(x, y, 1, 1);
      }
    return cv;
  }
}

// ---------------------------------------------------------------- Lenny

/**
 * Lenny's look by stage: 0 (levels 1-20) terrified, filthy and twitchy, then step by step
 * (21-25, 26-30 ... 46-50) cleaner, calmer and more muscular until stage 6: smug and ripped.
 * pose: 0 scared tiptoe, 1 normal walk, 2 confident swagger.
 */
function paintLenny(st: number, dir: Dir, frame: number, twitch: boolean, pose: number): Painter {
  const p = new Painter(32, 32);
  const grime = [3, 2, 1, 1, 0, 0, 0][st];
  const m = [0, 0, 0, 1, 1, 2, 3][st];
  const aw = [3, 3, 3, 3, 4, 4, 5][st];
  const tank = st >= 4;
  const shirt = tank ? 'W' : 'w';
  const shade = tank ? 'L' : 'g';
  const tip = pose === 0;
  const swing = frame === 0 ? 0 : frame === 1 ? 1 : -1;
  const armSwing = pose === 2 ? swing * 2 : swing;
  const tx0 = 10 - m;
  const tx1 = 21 + m;

  // ---- legs (drawn without the body offset)
  if (dir === 'side') {
    if (tip) {
      // tiptoe: knee up in front, back foot on its toes
      const fwd = frame === 0 ? 0 : 1;
      p.rect(13, 25, 7, 2, 't');
      p.rect(13, 27, 3, 3, 'T');
      p.rect(13, 30, 3, 1, 'K');
      if (fwd) {
        p.rect(17, 26, 3, 2, 't');
        p.rect(18, 28, 4, 1, 'K');
      } else {
        p.rect(16, 27, 3, 3, 't');
        p.rect(16, 30, 4, 1, 'K');
      }
    } else {
      const fx = frame === 1 ? 3 : frame === 2 ? -3 : 0;
      p.rect(12, 25, 9, 2, 't');
      p.rect(14 - fx, 27, 4, 3, 'T');
      p.rect(14 + fx, 27, 4, 3, 't');
      p.rect(14 - fx, 30, 5, 1, 'K');
      p.rect(14 + fx, 30, 5, 1, 'K');
      p.set(18 + fx, 30, 'm');
    }
  } else if (tip) {
    // knees together, up on the toes, one foot lifted while walking
    p.rect(12, 25, 8, 2, 't');
    p.row(25, 12, 19, 'T');
    const lL = frame === 1 ? 2 : 0;
    const lR = frame === 2 ? 2 : 0;
    p.rect(12, 27 - lL, 3, 3, 't');
    p.rect(17, 27 - lR, 3, 3, 't');
    p.rect(12, 30 - lL, 3, 1, 'K');
    p.rect(17, 30 - lR, 3, 1, 'K');
  } else {
    const wide = pose === 2 ? 1 : 0;
    p.rect(11 - wide, 25, 10 + wide * 2, 2, 't');
    p.row(25, 11 - wide, 20 + wide, 'T');
    const legL = frame === 1 ? -1 : 0;
    const legR = frame === 2 ? -1 : 0;
    p.rect(11 - wide, 27 + legL, 4, 3, 't');
    p.rect(17 + wide, 27 + legR, 4, 3, 't');
    p.rect(11 - wide, 30, 4, 1, 'K');
    p.rect(17 + wide, 30, 4, 1, 'K');
    p.set(11 - wide, 27, 'T');
    p.set(20 + wide, 27, 'T');
  }

  // ---- upper body: hunched lower when tiptoeing, bobbing up on the step
  p.oy = tip ? (frame ? 0 : 1) : pose === 2 && frame ? -1 : 0;

  if (dir === 'side') {
    p.rect(12 - Math.floor(m / 2), 17, 9 + m, 8, shirt);
    p.rect(12 - Math.floor(m / 2), 17, 2, 8, shade);
    if (!tank && grime) p.dots('K', [[15, 20], [16, 21], [18, 23]]);
    if (tip) {
      // arms raised, hands up by the chin like a nervous mouse
      p.rect(15, 18, aw, 3, 's');
      p.rect(15, 17, aw, 2, st <= 3 ? shirt : 's');
      p.rect(18, 17, 3, 2, 's');
      p.dots('d', [[20, 18], [18, 18]]);
    } else {
      const ax = 14 + armSwing * 2;
      p.rect(ax, 18, aw, 6, 's');
      p.rect(ax, 17, aw, 2, st <= 3 ? shirt : 's');
      p.rect(ax, 24, aw, 2, 's');
      if (st >= 4) p.dots('d', [[ax, 20], [ax, 21]]);
    }
  } else {
    p.rect(tx0, 17, tx1 - tx0 + 1, 8, shirt);
    p.rect(tx0, 17, 2, 8, shade);
    p.rect(tx1 - 1, 17, 2, 8, shade);
    if (tank) {
      p.rect(tx0, 17, 3, 2, 's');
      p.rect(tx1 - 2, 17, 3, 2, 's');
      if (dir === 'down') {
        p.row(17, 14, 17, 's');
        p.set(13, 17, 'd');
        p.set(18, 17, 'd');
        if (st >= 5) {
          p.row(20, tx0 + 3, 15, 'L');
          p.row(20, 16, tx1 - 3, 'L');
        }
        if (st >= 6) p.dots('L', [[15, 22], [16, 22], [15, 24], [16, 24], [15, 23]]);
      }
    } else if (dir === 'down') {
      // collar
      p.row(17, 13, 18, 'g');
      p.row(18, 14, 17, 's');
    }
    if (dir === 'down' && !tank) {
      if (grime >= 1) {
        p.dots('K', [[13, 20], [14, 21], [19, 22], [18, 23]]);
        p.dots('g', [[13, 21], [18, 22]]);
      }
      if (grime >= 2) p.dots('K', [[12, 23], [20, 19]]), p.dots('s', [[13, 22], [19, 23]]);
      if (grime >= 3) p.dots('b', [[16, 24], [15, 19], [11, 21]]);
    }
    if (dir === 'up' && grime >= 1) p.dots('K', [[14, 20], [15, 21], [19, 23]]);

    const lx = tx0 - aw - (pose === 2 ? 1 : 0);
    const rx = tx1 + 1 + (pose === 2 ? 1 : 0);
    const sleeve = st <= 3 ? shirt : 's';
    if (tip && dir === 'down') {
      // upper arms tucked in, fists raised in front of the chest
      p.rect(lx + 1, 17, aw, 4, 's');
      p.rect(lx + 1, 17, aw, 2, sleeve);
      p.rect(rx - 1, 17, aw, 4, 's');
      p.rect(rx - 1, 17, aw, 2, sleeve);
      const hy = 19 + (frame === 1 ? -1 : 0);
      const hy2 = 19 + (frame === 2 ? -1 : 0);
      for (const [hx, yy] of [
        [tx0 + 1, hy],
        [tx1 - 3, hy2],
      ] as [number, number][]) {
        p.rect(hx - 1, yy - 1, 5, 4, 'K');
        p.rect(hx, yy, 3, 2, 's');
        p.set(hx + 1, yy + 1, 'd');
      }
    } else {
      const ls = dir === 'up' ? -armSwing : armSwing;
      p.rect(lx, 18 + ls, aw, 7, 's');
      p.rect(lx, 17 + ls, aw, 2, sleeve);
      p.rect(rx, 18 - ls, aw, 7, 's');
      p.rect(rx, 17 - ls, aw, 2, sleeve);
      p.rect(lx, 24 + ls, aw, 1, 'd');
      p.rect(rx, 24 - ls, aw, 1, 'd');
      if (st >= 4) {
        p.set(lx - 1, 19 + ls, 's');
        p.set(lx - 1, 20 + ls, 's');
        p.set(rx + aw, 19 - ls, 's');
        p.set(rx + aw, 20 - ls, 's');
        p.set(lx + 1, 21 + ls, 'd');
        p.set(rx + aw - 2, 21 - ls, 'd');
      }
      if (st >= 6) {
        p.set(lx - 1, 21 + ls, 's');
        p.set(rx + aw, 21 - ls, 's');
      }
      if (grime >= 2) p.dots('b', [[lx + 1, 22 + ls], [rx + 1, 20 - ls]]);
    }
  }

  // neck
  p.rect(13, 15, 6, 2, 's');
  p.row(16, 13, 18, 'd');

  // ---- head
  const messy = st <= 1;
  if (dir === 'side') {
    p.rect(9, 3, 15, 12, 's');
    p.rect(8, 5, 17, 8, 's');
    p.rect(10, 15, 12, 1, 's');
    p.dots('s', [[25, 10], [25, 11]]);
    p.set(24, 12, 'd');
    p.rect(8, 1, 16, 5, 'h');
    p.rect(7, 3, 6, 10, 'h');
    p.rect(13, 6, 4, 1, 'h');
    if (messy) p.dots('h', [[9, 0], [12, 0], [13, 0], [17, 0], [20, 0], [24, 3], [25, 4], [6, 5], [6, 8], [21, 6], [22, 6]]);
    else {
      p.row(1, 10, 21, 'H');
      p.row(2, 12, 18, 'H');
      p.rect(7, 11, 3, 3, 'h');
    }
    if (st >= 4) p.rect(7, 10, 2, 3, 's');
    p.rect(13, 8, 2, 3, 's');
    p.dots('d', [[13, 9], [14, 10]]);
    if (st <= 1) {
      p.rect(19, 8, 3, 3, 'W');
      p.set(21, 8, 'L');
      p.set(21, 9, 'K');
      if (twitch) p.row(8, 19, 21, 'K');
      p.row(6, 19, 22, 'h');
    } else {
      p.rect(20, 8, 2, 2, 'W');
      p.set(21, 9, 'K');
      p.row(7, 19, 22, 'h');
      if (st >= 4) p.row(8, 20, 21, 'd');
      if (st === 2 && twitch) p.row(8, 20, 21, 'K');
    }
    if (st <= 1) {
      p.row(12, 21, 23, 'W');
      p.row(13, 21, 23, 'm');
    } else if (st <= 3) p.row(13, 21, 23, 'm');
    else {
      p.row(13, 21, 23, 'm');
      p.set(24, 12, 'm');
    }
    if (grime >= 2) p.dots('b', [[16, 12], [17, 13], [19, 14]]);
    else if (grime === 1) p.dots('b', [[17, 13]]);
  } else if (dir === 'up') {
    p.rect(6, 3, 20, 12, 'h');
    p.rect(5, 5, 22, 8, 'h');
    p.rect(8, 15, 16, 1, 'h');
    p.rect(4, 8, 2, 3, 's');
    p.rect(26, 8, 2, 3, 's');
    p.row(1, 7, 24, 'h');
    p.row(2, 6, 25, 'h');
    if (messy) p.dots('h', [[8, 0], [11, 0], [12, 0], [16, 0], [19, 0], [23, 0], [3, 5], [28, 6], [4, 12], [27, 11]]);
    else p.dots('H', [[10, 3], [11, 3], [12, 4], [18, 3], [19, 4], [20, 4], [14, 6], [15, 7]]);
    if (st >= 3) p.rect(10, 13, 12, 3, 's');
  } else {
    p.rect(6, 3, 20, 12, 's');
    p.rect(5, 5, 22, 8, 's');
    p.rect(7, 14, 18, 1, 's');
    p.rect(9, 15, 14, 1, 's');
    // cheek shading
    p.dots('d', [[6, 12], [25, 12], [7, 13], [24, 13]]);
    // hair
    if (messy) {
      p.rect(4, 1, 23, 5, 'h');
      p.row(6, 4, 7, 'h');
      p.row(6, 16, 27, 'h');
      p.row(7, 22, 26, 'h');
      p.row(8, 25, 26, 'h');
      p.dots('h', [[6, 0], [7, 0], [9, 0], [10, 0], [11, 0], [13, 0], [14, 0], [17, 0], [18, 0], [21, 0], [22, 0], [24, 0], [3, 3], [3, 4], [27, 4], [28, 5]]);
      p.rect(10, 4, 4, 2, 's');
      p.row(6, 11, 15, 's');
      p.dots('s', [[6, 5], [17, 6]]);
      p.dots('H', [[8, 2], [9, 3], [16, 2], [20, 3], [23, 2]]);
    } else if (st <= 3) {
      p.rect(4, 1, 24, 5, 'h');
      p.row(6, 4, 9, 'h');
      p.row(6, 18, 27, 'h');
      p.dots('h', [[7, 0], [8, 0], [12, 0], [13, 0], [18, 0], [19, 0], [23, 0]]);
      if (st === 3) p.row(6, 4, 7, 'h'), p.row(6, 20, 27, 'h');
      p.rect(11, 5, 5, 1, 's');
      p.dots('H', [[9, 2], [10, 2], [11, 3], [17, 2], [18, 2], [21, 3]]);
    } else {
      p.rect(5, 1, 22, 4, 'h');
      p.row(0, 8, 23, 'h');
      p.row(5, 5, 7, 'h');
      p.row(5, 16, 26, 'h');
      p.row(6, 20, 26, 'h');
      p.row(2, 9, 14, 'H');
      p.row(1, 15, 22, 'H');
      if (st >= 6) p.row(3, 17, 23, 'H');
      p.set(15, 2, 's');
      p.set(15, 3, 'h');
    }
    // ears
    p.rect(3, 8, 2, 3, 's');
    p.rect(27, 8, 2, 3, 's');
    p.dots('d', [[4, 9], [27, 9]]);
    // nose
    p.dots('d', [[15, 9], [15, 10], [16, 11]]);
    p.set(14, 11, 'd');

    // eyes and brows
    if (st <= 1) {
      const eye = (x: number, look: number) => {
        p.rect(x, 8, 4, 3, 'W');
        p.set(x + 3, 8, 'L');
        p.set(x + 3, 10, 'e');
        p.set(x + 2 + look, 9, 'K');
      };
      eye(7, st === 0 ? 1 : 0);
      eye(18, st === 0 ? 1 : 0);
      if (twitch) {
        // a half twitch: the upper lid drops to the middle of the eye
        p.row(7, 7, 10, 'd');
        p.row(8, 7, 10, 'K');
        p.set(6, 8, 'd');
      }
      if (st === 1) {
        // worried brows
        p.dots('h', [[7, 6], [8, 6], [9, 5], [10, 5], [21, 6], [20, 6], [19, 5], [18, 5]]);
      }
    } else {
      const eye = (x: number) => {
        p.rect(x, 9, 3, 2, 'W');
        p.set(x + 1, 9, 'K');
        p.set(x + 1, 10, 'K');
      };
      eye(8);
      eye(19);
      if (st === 2) {
        p.dots('h', [[7, 7], [8, 7], [9, 6], [10, 6], [11, 6], [22, 7], [21, 7], [20, 6], [19, 6], [18, 6]]);
        if (twitch) p.row(9, 8, 10, 'd');
      } else if (st === 3) {
        p.row(7, 7, 11, 'h');
        p.row(7, 18, 22, 'h');
      } else if (st <= 5) {
        p.row(9, 8, 10, 'd');
        p.row(9, 19, 21, 'd');
        p.dots('h', [[7, 8], [8, 7], [9, 7], [10, 7], [11, 8], [18, 8], [19, 7], [20, 7], [21, 7], [22, 8]]);
      } else {
        p.row(9, 8, 10, 'd');
        p.dots('h', [[7, 8], [8, 7], [9, 7], [10, 7], [11, 7], [18, 6], [19, 6], [20, 6], [21, 6], [22, 7]]);
      }
    }

    // mouth
    if (st === 0) {
      p.dots('m', [[12, 12], [18, 12]]);
      p.row(13, 12, 18, 'm');
      p.dots('m', [[12, 14], [13, 14], [17, 14], [18, 14]]);
      p.row(12, 13, 17, 'W');
      p.set(15, 12, 'L');
    } else if (st === 1) {
      p.row(12, 13, 17, 'W');
      p.dots('m', [[12, 12], [18, 12]]);
      p.row(13, 12, 18, 'm');
    } else if (st === 2) {
      p.row(13, 14, 17, 'm');
      p.dots('m', [[13, 14], [18, 14]]);
    } else if (st === 3) {
      p.row(13, 13, 18, 'm');
    } else if (st === 4) {
      p.row(13, 13, 18, 'm');
      p.dots('m', [[12, 12], [19, 12]]);
    } else if (st === 5) {
      p.row(13, 13, 18, 'm');
      p.dots('m', [[12, 12], [19, 12]]);
      p.row(12, 14, 17, 'W');
    } else {
      p.row(13, 13, 18, 'm');
      p.dots('m', [[19, 12], [20, 11]]);
      p.dots('W', [[14, 12], [15, 12], [16, 12], [17, 12]]);
    }

    // grime and a cut lip early on
    if (grime >= 3) p.dots('b', [[8, 13], [9, 13], [9, 14], [23, 11], [22, 12], [24, 8], [17, 4], [6, 11]]);
    else if (grime === 2) p.dots('b', [[8, 13], [9, 14], [23, 11], [22, 12]]);
    else if (grime === 1) p.dots('b', [[23, 11]]);
    if (st === 0) p.set(19, 14, 'r');
  }

  p.oy = 0;
  p.shade(['s', 'w', 'W', 'h', 't', 'g']);
  p.outline('K');
  return p;
}

// ---------------------------------------------------------------- Jeff

/** Jeff's look by frazzle stage: 0 smug and immaculate ... 4 sweating, wild-eyed, tux torn. */
/**
 * Jeff, after Tim's "beff jezos" reference: a pale, bald egg of a head with big
 * ears, a heavy unibrow, a big nose and a very wide grin. He wears a burgundy
 * bathrobe with gold trim over his tuxedo. st 0..4 goes from smug to frazzled:
 * the grin tightens, the sweat starts, the robe comes loose and tears.
 */
const JS = '#f6d6ca'; // pale skin
const JD = '#dfb2a2'; // skin shade
const JE = '#f39a82'; // ears, nose, cheeks
const JB = '#4e3027'; // unibrow
const JR = '#6e1430'; // robe
const JRD = '#4a0c20'; // robe shade
const JG = '#d8b040'; // gold trim
const JM = '#8e2a2a'; // mouth
const JT = '#fbf6ee'; // teeth

function paintJeff(st: number, dir: Dir, frame: number): Painter {
  const p = new Painter(32, 32);
  const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const loose = st >= 3; // belt undone, robe hanging open
  const torn = st >= 4;

  // tux trousers and velvet slippers under the robe
  if (dir === 'side') {
    const fx = frame === 1 ? 2 : frame === 2 ? -2 : 0;
    p.rect(14 - fx, 26, 3, 4, 'X');
    p.rect(14 + fx, 26, 3, 4, 'X');
    p.rect(14 - fx, 30, 5, 1, JR);
    p.rect(14 + fx, 30, 5, 1, JR);
  } else {
    p.rect(12, 26 - (frame === 1 ? 1 : 0), 3, 4, 'X');
    p.rect(17, 26 - (frame === 2 ? 1 : 0), 3, 4, 'X');
    p.rect(11, 30 - (frame === 1 ? 1 : 0), 4, 1, JR);
    p.rect(17, 30 - (frame === 2 ? 1 : 0), 4, 1, JR);
    p.set(12, 30 - (frame === 1 ? 1 : 0), JG);
    p.set(19, 30 - (frame === 2 ? 1 : 0), JG);
  }

  // body: bathrobe over the tuxedo
  if (dir === 'side') {
    p.rect(11, 14, 9, 13, JR);
    p.rect(11, 14, 2, 13, JRD);
    p.rect(18, 14, 2, 9, 'X'); // tux front peeking out
    p.rect(19, 14, 1, 6, 'W');
    p.row(14, 17, 19, JG);
    p.rect(17, 15, 1, 11, JG);
    if (!loose) p.rect(11, 21, 9, 1, JG);
    p.row(26, 11, 19, JG);
    const ax = 13 + swing * 2;
    p.rect(ax, 15, 4, 8, JR); // wide sleeve
    p.rect(ax, 23, 4, 1, JG);
    p.rect(ax + 1, 24, 2, 2, JS);
    if (torn) p.dots(JRD, [[12, 25], [13, 26], [19, 26]]);
  } else if (dir === 'up') {
    p.rect(9, 14, 14, 13, JR);
    p.rect(9, 14, 2, 13, JRD);
    p.rect(15, 15, 2, 11, JRD); // back seam
    p.row(14, 11, 20, JG); // collar
    if (!loose) p.rect(9, 21, 14, 1, JG);
    p.row(26, 9, 22, JG);
    p.rect(6, 15 + swing, 3, 9, JR);
    p.rect(23, 15 - swing, 3, 9, JR);
    p.rect(6, 23 + swing, 3, 1, JG);
    p.rect(23, 23 - swing, 3, 1, JG);
    p.rect(7, 24 + swing, 2, 2, JS);
    p.rect(23, 24 - swing, 2, 2, JS);
  } else {
    // robe body
    p.rect(9, 14, 14, 13, JR);
    p.rect(9, 14, 1, 13, JRD);
    // the open V shows the tux jacket, white shirt and bow tie
    const v0 = loose ? 11 : 12;
    for (let r = 0; r < 8; r++) {
      const half = Math.max(0, 4 - Math.floor(r / 2)) + (loose ? 1 : 0);
      p.row(14 + r, 16 - half, 15 + half, 'X');
    }
    if (loose) p.rect(12, 22, 8, 5, 'X');
    p.rect(15, 14, 2, 6, 'W');
    p.dots('o', [[15, 17], [16, 19]]); // studs
    const tilt = st >= 3 ? 1 : 0;
    p.row(14 + tilt, 13, 14, 'o'); // bow tie
    p.row(14, 17, 18, 'o');
    p.rect(15, 14, 2, 1, 'o');
    // gold trim down the robe's lapels
    for (let r = 0; r < 8; r++) {
      const half = Math.max(0, 4 - Math.floor(r / 2)) + (loose ? 1 : 0);
      p.set(16 - half - 1, 14 + r, JG);
      p.set(15 + half + 1, 14 + r, JG);
    }
    p.rect(v0, 22, 1, 5, JG);
    p.rect(31 - v0, 22, 1, 5, JG);
    // belt with a knot and dangling ends
    if (!loose) {
      p.rect(9, 21, 14, 2, JRD);
      p.row(21, 9, 22, JG);
      p.rect(17, 21, 3, 2, JG);
      p.rect(18, 23, 1, 3, JG);
      p.rect(20, 23, 1, 2, JG);
    } else {
      // undone belt hanging from one loop
      p.rect(9, 21, 1, 6, JG);
      p.rect(22, 22, 1, 4, JG);
    }
    p.row(26, 9, 22, JG); // hem
    // monogram on the breast pocket
    p.rect(19, 17, 3, 2, JRD);
    p.set(20, 17, JG);
    // wide sleeves with gold cuffs, pale hands
    p.rect(6, 15 + swing, 3, 9, JR);
    p.rect(23, 15 - swing, 3, 9, JR);
    p.rect(6, 15 + swing, 1, 9, JRD);
    p.rect(6, 23 + swing, 3, 1, JG);
    p.rect(23, 23 - swing, 3, 1, JG);
    p.rect(7, 24 + swing, 2, 2, JS);
    p.rect(23, 24 - swing, 2, 2, JS);
    if (st >= 4) p.set(24, 22, JS); // hand wringing
    if (torn) {
      p.dots(JS, [[10, 25], [21, 24]]);
      p.dots(JRD, [[10, 24], [11, 25], [21, 25], [22, 25]]);
      p.dots('W', [[13, 25], [18, 25]]); // untucked shirt
    }
  }

  // head: a pale egg with big ears
  if (dir === 'side') {
    p.ellipse(16, 6.5, 5.5, 6, JS);
    p.rect(12, 6, 10, 6, JS);
    p.rect(13, 12, 6, 2, JS); // jaw and neck
    p.rect(11, 5, 3, 5, JE); // big ear
    p.set(12, 7, JD);
    p.dots(JE, [[22, 6], [22, 7], [23, 7], [22, 8]]); // big nose
    p.set(22, 8, JD);
    p.row(4, 17, 21, JB); // brow
    p.set(19, 6, 'W');
    p.set(20, 6, 'o');
    p.row(10, 17, 21, JM); // grin, right up the cheek
    p.row(10, 18, 21, JT);
    p.set(16, 9, JM);
    p.set(17, 8, JE);
    if (st >= 2) p.dots('u', [[15, 2], [15, 3]]);
    if (st >= 3) p.dots('z', [[11, 3], [10, 2]]);
  } else if (dir === 'up') {
    p.ellipse(16, 7, 6, 6.5, JS);
    p.rect(13, 12, 6, 2, JS);
    p.rect(8, 5, 2, 5, JE);
    p.rect(22, 5, 2, 5, JE);
    p.dots(JD, [[13, 3], [14, 2], [17, 2], [18, 3], [13, 11], [18, 11]]);
    p.set(16, 1, '#ffffff'); // shine on the dome
    if (st >= 3) p.dots('z', [[8, 3], [23, 3]]);
  } else {
    // egg-shaped skull, widest at the ears, narrow chin
    p.ellipse(16, 6.5, 6, 6, JS);
    p.rect(11, 7, 10, 5, JS);
    p.rect(12, 12, 8, 1, JS);
    p.rect(14, 13, 4, 1, JS); // neck
    // ears that stick right out
    p.rect(8, 5, 2, 5, JE);
    p.rect(22, 5, 2, 5, JE);
    p.dots(JD, [[9, 6], [9, 7], [22, 6], [22, 7]]);
    // shading and a shine on the dome
    p.dots(JD, [[20, 3], [21, 5], [21, 8], [20, 11], [19, 12]]);
    p.dots('#ffffff', [[14, 1], [13, 2]]);
    // one magnificent unibrow
    p.row(4, 11, 20, JB);
    if (st >= 3) p.dots(JB, [[11, 3], [20, 3]]); // raised in alarm
    // small dark eyes
    if (st <= 2) {
      p.dots('o', [[13, 5], [18, 5]]);
    } else {
      p.dots('W', [[12, 5], [13, 5], [18, 5], [19, 5]]);
      p.dots('o', [[13, 5], [18, 5]]);
      p.dots('r', [[12, 6], [19, 6]]);
    }
    // big nose
    p.rect(15, 5, 2, 3, JE);
    p.dots(JD, [[14, 7], [17, 7]]);
    // the grin: very wide, with dimples, tightening as he panics
    if (st <= 1) {
      p.row(9, 12, 19, JM);
      p.row(9, 13, 18, JT);
      p.row(10, 13, 18, JM);
      p.dots(JM, [[11, 8], [20, 8]]);
      p.dots(JE, [[11, 7], [20, 7]]); // cheeks
    } else if (st === 2) {
      p.row(9, 12, 19, JM);
      p.row(9, 13, 18, JT);
      p.dots(JM, [[11, 8], [20, 8]]);
      p.dots(JE, [[11, 7], [20, 7]]);
    } else if (st === 3) {
      p.row(9, 12, 19, JM);
      p.row(10, 12, 19, JM);
      p.row(9, 13, 18, JT);
      p.row(10, 13, 18, JT);
      p.dots('o', [[14, 9], [14, 10], [17, 9], [17, 10]]); // clenched
    } else {
      p.row(10, 12, 19, JM);
      p.row(9, 13, 18, JT);
      p.dots(JM, [[11, 11], [20, 11], [12, 9], [19, 9]]); // grimace
      p.dots(JD, [[13, 11], [16, 12], [18, 11]]); // stubble
    }
    if (st >= 2) p.dots('u', [[10, 3], [10, 4], [21, 2]]);
    if (st >= 3) p.dots('u', [[11, 8], [21, 6]]);
    if (st >= 3) p.dots('z', [[8, 3], [7, 2], [23, 3], [24, 2]]);
  }

  p.shade([JS, 'X', JR]);
  p.outline('o');
  return p;
}

// ---------------------------------------------------------------- Hannah and her cats

/**
 * Hannah, after Tim's comic: black hair with a bun on top and a heavy fringe,
 * big round worried eyes with dark rings, pale skin, black t-shirt.
 * happy: grinning (once Lenny lets her out).
 */
const HS = '#f3dccd'; // skin
const HD = '#d9b8a6'; // skin shade
const HH = '#17151a'; // hair
const HHL = '#3a3540'; // hair highlight
const HT = '#202024'; // t-shirt
const HJ = '#3e4a62'; // jeans
const HE = '#b89a92'; // eye rings

function paintHannah(dir: Dir, frame: number, happy: boolean): Painter {
  const p = new Painter(32, 32);
  const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  // legs
  if (dir === 'side') {
    const fx = frame === 1 ? 3 : frame === 2 ? -3 : 0;
    p.rect(14 - fx, 25, 3, 5, HJ);
    p.rect(14 + fx, 25, 3, 5, HJ);
    p.rect(14 - fx, 30, 4, 1, '#e8e4dc');
    p.rect(14 + fx, 30, 4, 1, '#e8e4dc');
  } else {
    p.rect(12, 25 - (frame === 1 ? 1 : 0), 3, 5, HJ);
    p.rect(17, 25 - (frame === 2 ? 1 : 0), 3, 5, HJ);
    p.rect(12, 30 - (frame === 1 ? 1 : 0), 3, 1, '#e8e4dc');
    p.rect(17, 30 - (frame === 2 ? 1 : 0), 3, 1, '#e8e4dc');
  }
  // t-shirt and arms
  if (dir === 'side') {
    p.rect(12, 17, 8, 8, HT);
    p.rect(12, 17, 2, 8, '#111114');
    const ax = 15 + swing * 2;
    p.rect(ax, 17, 3, 3, HT);
    p.rect(ax, 20, 3, 4, HS);
  } else {
    p.rect(10, 17, 12, 8, HT);
    if (dir === 'down') {
      p.rect(14, 17, 4, 1, HS); // neckline
      p.set(15, 18, HS);
      p.set(16, 18, HS);
    }
    p.rect(8, 17 + swing, 2, 3, HT);
    p.rect(22, 17 - swing, 2, 3, HT);
    p.rect(8, 20 + swing, 2, 4, HS);
    p.rect(22, 20 - swing, 2, 4, HS);
  }
  // head
  if (dir === 'side') {
    p.ellipse(16, 10, 6, 6.5, HS);
    // hair: back of the head, fringe and the bun on top
    p.ellipse(13.5, 8, 5, 5, HH);
    p.rect(10, 8, 4, 7, HH);
    p.rect(16, 4, 5, 3, HH); // fringe
    p.ellipse(13, 2.5, 3, 2.5, HH); // bun
    p.dots(HHL, [[12, 2], [14, 5], [11, 9]]);
    // eye and mouth
    p.rect(19, 9, 2, 2, 'W');
    p.set(20, 10, HH);
    p.set(19, 11, HE);
    if (happy) p.dots('#9a3a3a', [[20, 13], [21, 13], [21, 12]]);
    else p.set(20, 13, '#6a3a3a');
    p.set(22, 11, HS); // nose
  } else if (dir === 'up') {
    p.ellipse(16, 10, 6.5, 6.5, HH);
    p.rect(10, 10, 13, 5, HH);
    p.ellipse(16, 3, 3.5, 2.8, HH); // bun
    p.dots(HHL, [[14, 2], [12, 7], [19, 6], [16, 11]]);
    p.rect(13, 15, 6, 1, HS); // neck
  } else {
    p.ellipse(16, 10.5, 6.5, 6, HS);
    p.rect(11, 13, 10, 3, HS);
    p.rect(13, 16, 6, 1, HS);
    // hair: a big dark mop, heavy fringe, bun up top
    p.ellipse(16, 7, 7, 4.5, HH);
    p.rect(9, 6, 2, 9, HH);
    p.rect(21, 6, 2, 9, HH);
    p.row(9, 11, 13, HH); // fringe strands
    p.row(9, 18, 20, HH);
    p.set(15, 9, HH);
    p.ellipse(19, 2, 3, 2.5, HH); // bun, a little to one side
    p.dots(HHL, [[13, 5], [14, 4], [18, 1], [10, 9], [21, 9]]);
    // big round eyes with dark rings underneath
    p.rect(12, 10, 3, 3, 'W');
    p.rect(17, 10, 3, 3, 'W');
    p.rect(13, 11, 2, 2, HH);
    p.rect(17, 11, 2, 2, HH);
    p.dots('W', [[13, 11], [17, 11]]); // shine
    p.dots(HE, [[12, 13], [13, 13], [14, 13], [17, 13], [18, 13], [19, 13]]);
    p.set(16, 12, HD); // nose
    if (happy) {
      p.row(14, 14, 17, '#9a3a3a');
      p.row(14, 15, 16, '#ffffff');
      p.dots(HD, [[12, 14], [19, 14]]);
    } else {
      p.rect(15, 14, 2, 1, '#6a3a3a'); // a worried little "o"
    }
  }
  p.shade([HS, HT, HJ]);
  p.outline('K');
  return p;
}

/**
 * Hannah's cats, side view facing right (24x16): 0 is a round black-and-white
 * tuxedo cat with huge eyes, 1 a chunky grey cat with a permanent scowl.
 */
function paintCat(kind: number, frame: number): Painter {
  const p = new Painter(24, 16);
  const tux = kind === 0;
  const B = tux ? '#18181c' : '#8a8a92'; // body
  const BD = tux ? '#0c0c0e' : '#6a6a72';
  const W2 = '#f4f0ea';
  const l = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  // legs
  p.rect(5 + l, 12, 2, 3, B);
  p.rect(8 - l, 12, 2, 3, B);
  p.rect(14 + l, 12, 2, 3, B);
  p.rect(17 - l, 12, 2, 3, B);
  if (tux) p.dots(W2, [[5 + l, 14], [8 - l, 14], [14 + l, 14], [17 - l, 14]]); // white socks
  // body: a big loaf
  p.ellipse(11, 9, tux ? 8 : 9, tux ? 4 : 4.5, B);
  p.row(12, 5, 17, BD);
  // tail
  p.rect(1, 6, 2, 4, B);
  p.set(1, 5, B);
  p.set(2, 10, B);
  // head
  p.ellipse(18.5, 6, 4, 3.5, B);
  p.dots(B, [[16, 2], [16, 3], [21, 2], [21, 3]]); // ears
  p.dots(tux ? '#e09a9a' : '#c08a8a', [[16, 3], [21, 3]]);
  if (tux) {
    // white chest and muzzle, huge startled eyes
    p.rect(17, 7, 4, 3, W2);
    p.rect(17, 10, 3, 2, W2);
    p.rect(16, 4, 3, 3, W2);
    p.rect(20, 4, 3, 3, W2);
    p.rect(17, 5, 2, 2, '#000');
    p.rect(21, 5, 2, 2, '#000');
    p.set(19, 8, '#e09a9a');
  } else {
    // flat, unimpressed eyelids
    p.row(5, 16, 18, '#2e2e34');
    p.row(5, 20, 22, '#2e2e34');
    p.dots('#2e2e34', [[18, 4], [20, 4]]); // brows pulled down
    p.dots('#e8d040', [[16, 6], [17, 6], [20, 6], [21, 6]]);
    p.dots('#000', [[17, 6], [21, 6]]);
    p.dots('#2e2e34', [[18, 9], [19, 8], [20, 9]]); // frown
    p.dots('#b0b0b8', [[15, 4], [13, 6]]);
  }
  p.shade([B]);
  p.outline('K');
  return p;
}

// ---------------------------------------------------------------- Guard

function paintGuard(dir: Dir, frame: number, variant: number): Painter {
  const p = new Painter(32, 32);
  const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const skin = variant % 2 ? 'C' : 'c';
  if (dir === 'side') {
    const fx = frame === 1 ? 3 : frame === 2 ? -3 : 0;
    p.rect(14 - fx, 25, 4, 5, 'V');
    p.rect(14 + fx, 25, 4, 5, 'v');
    p.rect(14 - fx, 30, 5, 1, 'K');
    p.rect(14 + fx, 30, 5, 1, 'K');
    p.rect(11, 14, 10, 11, 'v');
    p.row(22, 11, 20, 'K');
    p.set(17, 22, 'y');
    p.set(19, 16, 'y');
    p.rect(12, 23, 3, 2, 'K'); // holster
    const ax = 14 + swing * 2;
    p.rect(ax, 15, 3, 8, 'V');
    p.rect(ax, 23, 3, 2, skin);
    // torch in hand
    p.rect(ax + 2, 22, 4, 2, 'm');
    p.set(ax + 6, 22, 'y');
    p.set(ax + 6, 23, 'y');
    // head
    p.rect(11, 5, 10, 9, skin);
    p.rect(10, 3, 11, 4, 'n');
    p.rect(17, 6, 6, 1, 'n');
    p.row(3, 12, 18, 'N');
    p.set(18, 9, 'K');
    p.row(8, 17, 19, 'K');
    p.row(12, 17, 19, 'C');
    p.set(21, 10, skin);
    p.rect(12, 8, 2, 2, 'C');
  } else {
    p.rect(11, 25 - (frame === 1 ? 1 : 0), 4, 5, 'V');
    p.rect(17, 25 - (frame === 2 ? 1 : 0), 4, 5, 'V');
    p.rect(11, 30 - (frame === 1 ? 1 : 0), 4, 1, 'K');
    p.rect(17, 30 - (frame === 2 ? 1 : 0), 4, 1, 'K');
    p.rect(9, 14, 14, 11, 'v');
    p.row(22, 9, 22, 'K');
    p.rect(15, 22, 2, 1, 'y');
    p.rect(6, 15 + swing, 3, 8, 'V');
    p.rect(23, 15 - swing, 3, 8, 'V');
    p.rect(6, 15 + swing, 3, 2, 'N'); // epaulettes
    p.rect(23, 15 - swing, 3, 2, 'N');
    p.rect(6, 23 + swing, 3, 2, skin);
    p.rect(23, 23 - swing, 3, 2, skin);
    p.rect(10, 5, 12, 9, skin);
    p.rect(9, 7, 1, 3, skin);
    p.rect(22, 7, 1, 3, skin);
    p.rect(9, 2, 14, 4, 'n');
    p.row(2, 11, 20, 'N');
    if (dir === 'down') {
      p.row(6, 8, 23, 'n');
      p.rect(15, 3, 2, 2, 'y');
      p.dots('K', [[12, 8], [13, 8], [18, 8], [19, 8]]);
      p.row(7, 11, 14, 'K');
      p.row(7, 17, 20, 'K');
      p.row(11, 14, 17, 'K');
      p.dots('C', [[15, 9], [16, 10], [10, 12], [21, 12]]);
      p.dots('V', [[13, 15], [14, 16], [15, 17], [16, 17], [17, 16], [18, 15]]);
      p.set(12, 17, 'y');
      p.dots('V', [[19, 18], [20, 18], [19, 19], [20, 19]]); // pocket
      p.dots('K', [[16, 19], [16, 21]]); // buttons
      // torch in the right hand
      p.rect(23, 25 - swing, 3, 3, 'm');
      p.set(24, 28 - swing, 'y');
    } else {
      p.rect(10, 5, 12, 3, 'n');
      p.row(13, 11, 20, 'C');
    }
  }
  p.shade(['v', 'V', 'n', 'c', 'C']);
  p.outline('K');
  return p;
}

/**
 * Armoured guard (after level 35): a walking suit of armour with glowing red
 * eyes. Fluted plate with rivets, a gorget, tassets over the hips, gauntlets,
 * a halberd and a crested great helm with a red plume.
 */
function paintKnight(dir: Dir, frame: number): Painter {
  const p = new Painter(32, 32);
  const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  const S = '#a7b0ba'; // steel
  const D = '#5f6873'; // steel shade
  const DD = '#3c434c'; // deep shade
  const L = '#e6ebef'; // highlight
  const B = '#b08a3a'; // brass rivets and trim
  const E = '#ff2b2b'; // eyes
  const EH = '#ffb0a0'; // eye core
  const PL = '#b3201c'; // plume
  const PLD = '#7a1410';
  const HAFT = '#5a3a20';
  if (dir === 'side') {
    const fx = frame === 1 ? 3 : frame === 2 ? -3 : 0;
    // legs: greaves, knee cops, sabatons
    p.rect(13 - fx, 23, 5, 7, D);
    p.rect(13 + fx, 23, 5, 7, S);
    p.rect(13 + fx, 25, 5, 2, L);
    p.set(17 + fx, 25, B);
    p.rect(12 - fx, 30, 7, 1, DD);
    p.rect(12 + fx, 30, 8, 1, D);
    // tassets
    p.rect(11, 21, 10, 3, D);
    p.row(21, 11, 20, L);
    p.row(23, 11, 20, DD);
    // breastplate, fluted
    p.rect(10, 13, 12, 8, S);
    p.rect(10, 13, 3, 8, D);
    p.rect(19, 14, 2, 6, L);
    p.row(17, 13, 21, D);
    p.dots(B, [[14, 15], [18, 15], [14, 19]]);
    // gorget
    p.rect(12, 12, 8, 2, D);
    p.row(12, 13, 19, L);
    // halberd behind the arm
    p.rect(22, 4, 1, 26, HAFT);
    p.rect(23, 4, 3, 4, S);
    p.rect(23, 4, 3, 1, L);
    p.set(26, 5, S);
    p.rect(21, 2, 1, 3, S);
    // arm: pauldron, vambrace, gauntlet
    const ax = 14 + swing * 2;
    p.rect(ax - 1, 13, 6, 4, L);
    p.row(16, ax - 1, ax + 4, D);
    p.set(ax + 2, 14, B);
    p.rect(ax, 17, 4, 5, S);
    p.rect(ax, 19, 4, 1, D);
    p.rect(ax, 22, 4, 2, DD);
    // great helm with crest and visor
    p.rect(11, 2, 11, 10, S);
    p.rect(11, 2, 3, 10, D);
    p.row(2, 14, 20, L);
    p.rect(17, 5, 5, 3, '#141418');
    p.set(19, 6, E);
    p.set(20, 6, EH);
    p.set(21, 6, E);
    p.rect(16, 9, 6, 2, D);
    p.dots(DD, [[18, 9], [20, 9]]);
    p.row(8, 16, 21, L);
    p.set(14, 5, B);
    p.set(14, 9, B);
    // plume sweeping back
    p.rect(12, 0, 6, 2, PL);
    p.rect(8, 1, 4, 2, PL);
    p.rect(7, 3, 3, 2, PLD);
    p.set(17, 0, '#ff5a4a');
  } else {
    const up = dir === 'up';
    // legs
    const l1 = frame === 1 ? 1 : 0;
    const l2 = frame === 2 ? 1 : 0;
    p.rect(11, 23 - l1, 5, 7, S);
    p.rect(17, 23 - l2, 5, 7, S);
    p.rect(11, 25 - l1, 5, 2, L);
    p.rect(17, 25 - l2, 5, 2, L);
    p.dots(B, [[13, 25 - l1], [19, 25 - l2]]);
    p.rect(11, 23 - l1, 1, 7, D);
    p.rect(17, 23 - l2, 1, 7, D);
    p.rect(10, 30, 6, 1, D);
    p.rect(17, 30, 6, 1, D);
    // tassets: overlapping hip plates
    p.rect(10, 21, 13, 3, D);
    p.row(21, 10, 22, L);
    p.row(22, 10, 22, S);
    p.rect(16, 21, 1, 3, DD);
    // breastplate
    p.rect(9, 13, 15, 8, S);
    p.rect(9, 13, 2, 8, D);
    p.rect(22, 13, 2, 8, D);
    if (!up) {
      p.rect(15, 14, 2, 6, L); // central ridge
      p.dots(L, [[12, 15], [13, 16], [20, 15], [19, 16]]);
      p.dots(D, [[12, 18], [13, 19], [20, 18], [19, 19]]);
      p.dots(B, [[11, 14], [21, 14], [11, 19], [21, 19]]);
      p.row(20, 11, 21, DD); // fauld line
      // belt with a brass buckle
      p.row(20, 10, 22, '#3a2414');
      p.rect(15, 20, 2, 1, B);
    } else {
      p.rect(15, 14, 2, 7, D);
      p.dots(B, [[11, 15], [21, 15]]);
    }
    // gorget
    p.rect(12, 12, 9, 2, D);
    p.row(12, 13, 19, L);
    // halberd in the right hand
    if (!up) {
      p.rect(26, 3, 1, 27 - swing, HAFT);
      p.rect(27, 4, 3, 5, S);
      p.rect(27, 4, 3, 1, L);
      p.rect(23, 5, 3, 2, S);
      p.rect(26, 1, 1, 2, S);
      p.set(26, 0, L);
    }
    // pauldrons, rerebraces and gauntlets
    p.rect(5, 13 + swing, 5, 4, L);
    p.rect(23, 13 - swing, 5, 4, L);
    p.row(16 + swing, 5, 9, D);
    p.row(16 - swing, 23, 27, D);
    p.dots(B, [[7, 14 + swing], [25, 14 - swing]]);
    p.rect(6, 17 + swing, 3, 5, S);
    p.rect(24, 17 - swing, 3, 5, S);
    p.row(19 + swing, 6, 8, D);
    p.row(19 - swing, 24, 26, D);
    p.rect(6, 22 + swing, 3, 2, DD);
    p.rect(24, 22 - swing, 3, 2, DD);
    // great helm
    p.rect(10, 2, 12, 10, S);
    p.rect(10, 2, 2, 10, D);
    p.rect(20, 2, 2, 10, D);
    p.row(2, 12, 19, L);
    p.rect(15, 2, 2, 9, L); // crest ridge
    if (!up) {
      p.rect(11, 5, 10, 3, '#141418'); // visor slit
      p.rect(15, 5, 2, 3, S);
      p.dots(E, [[12, 6], [13, 6], [18, 6], [19, 6]]);
      p.dots(EH, [[13, 6], [18, 6]]);
      p.row(8, 11, 20, L);
      for (let y = 9; y < 11; y++) p.dots(DD, [[12, y], [14, y], [17, y], [19, y]]); // breathing holes
      p.dots(B, [[11, 3], [20, 3], [11, 10], [20, 10]]);
    } else {
      p.rect(13, 4, 6, 7, D);
      p.dots(B, [[11, 4], [20, 4]]);
    }
    // plume
    p.rect(13, 0, 6, 2, PL);
    p.row(0, 14, 17, '#ff5a4a');
    if (up) p.rect(14, 2, 4, 3, PLD);
  }
  p.shade([S, L]);
  p.outline('o');
  return p;
}

// ---------------------------------------------------------------- Dog (side view only, faces right)

function paintDog(frame: number): Painter {
  const p = new Painter(32, 32);
  const l = frame === 1 ? 1 : frame === 2 ? -1 : 0;
  // legs
  p.rect(9 + l, 24, 2, 5, 'k');
  p.rect(12 - l, 24, 2, 5, 'k');
  p.rect(19 + l, 24, 2, 5, 'k');
  p.rect(22 - l, 24, 2, 5, 'k');
  p.dots('a', [[9 + l, 28], [12 - l, 28], [19 + l, 28], [22 - l, 28]]);
  // body
  p.rect(8, 17, 17, 7, 'k');
  p.row(23, 10, 22, 'a');
  p.rect(5, 15, 3, 2, 'k'); // tail
  p.set(4, 14, 'k');
  // neck + head
  p.rect(21, 12, 5, 7, 'k');
  p.rect(23, 11, 7, 5, 'k');
  p.rect(26, 14, 4, 2, 'a');
  p.rect(22, 7, 2, 4, 'k'); // ear
  p.set(22, 6, 'k');
  p.set(26, 12, 'a');
  p.set(27, 12, 'r');
  p.set(30, 14, 'K');
  p.rect(21, 16, 3, 1, 'r'); // collar
  p.shade(['k', 'a']);
  p.outline('o');
  return p;
}

// ---------------------------------------------------------------- Items (16x16)

export type ItemKind = 'rock' | 'bottle' | 'meat' | 'smoke' | 'toy' | 'bandage' | 'robe' | 'hammer';

function paintItem(kind: ItemKind): Painter {
  const p = new Painter(16, 16);
  switch (kind) {
    case 'rock':
      p.ellipse(8, 9.5, 5, 4, 'S');
      p.dots('P', [[6, 7], [7, 7], [8, 7], [5, 8]]);
      p.dots('Q', [[10, 11], [11, 10], [9, 12]]);
      break;
    case 'bottle':
      p.rect(6, 7, 5, 7, 'G');
      p.rect(7, 3, 3, 4, 'G');
      p.rect(7, 2, 3, 1, 'R');
      p.dots('F', [[7, 8], [7, 9], [7, 10], [8, 4]]);
      p.rect(6, 10, 5, 2, 'W');
      break;
    case 'meat':
      p.ellipse(6.5, 7.5, 4.5, 4, 'R');
      p.dots('M', [[5, 6], [6, 5], [4, 7], [7, 6]]);
      p.rect(9, 9, 4, 2, 'W');
      p.rect(12, 8, 2, 2, 'W');
      p.rect(12, 11, 2, 2, 'W');
      break;
    case 'smoke':
      p.ellipse(7.5, 9.5, 4.5, 4.5, 'm');
      p.dots('L', [[5, 7], [6, 6]]);
      p.rect(7, 3, 2, 2, 'g');
      p.dots('O', [[9, 2], [10, 1], [8, 1]]);
      break;
    case 'toy':
      p.ellipse(7.5, 10, 5, 3.5, 'P');
      p.rect(11, 9, 2, 2, 'P');
      p.dots('L', [[5, 8], [6, 8], [7, 8]]);
      p.dots('K', [[11, 9]]);
      p.dots('M', [[10, 7], [13, 10]]);
      p.rect(5, 4, 1, 4, 'y');
      p.rect(4, 4, 3, 1, 'y');
      break;
    case 'robe':
      // Jeff's burgundy bathrobe, folded, with gold trim and the belt on top
      p.rect(2, 5, 12, 8, '#6e1430');
      p.rect(2, 5, 12, 1, '#d8b040');
      p.rect(2, 12, 12, 1, '#d8b040');
      p.rect(7, 5, 2, 8, '#4a0c20');
      p.rect(2, 8, 12, 1, '#d8b040');
      p.dots('#ffe28a', [[4, 6], [11, 9]]);
      p.rect(9, 9, 3, 2, '#d8b040');
      break;
    case 'hammer':
      // a sledgehammer: long wooden handle, heavy iron head
      for (let i = 0; i < 10; i++) p.set(4 + i, 13 - i, '#a0703a');
      for (let i = 0; i < 9; i++) p.set(5 + i, 13 - i, '#7a5228');
      p.rect(8, 1, 7, 5, '#5f6670');
      p.rect(8, 1, 7, 1, '#9aa3ad');
      p.rect(8, 1, 1, 5, '#7d8590');
      p.rect(14, 1, 1, 5, '#444a52');
      p.dots('#c8d0d8', [[10, 2]]);
      break;
    case 'bandage':
      p.rect(3, 4, 10, 9, 'W');
      p.rect(7, 5, 2, 7, 'r');
      p.rect(5, 7, 6, 3, 'r');
      break;
  }
  p.outline(kind === 'bandage' ? 'K' : 'o');
  return p;
}

// ---------------------------------------------------------------- Lenny's things (16x16)

function paintKeepsake(kind: Keepsake): Painter {
  const p = new Painter(16, 16);
  switch (kind) {
    case 'backpack':
      p.rect(3, 4, 10, 10, '#c0392b');
      p.rect(4, 2, 8, 2, '#c0392b');
      p.rect(5, 9, 6, 4, '#a93226');
      p.row(9, 5, 10, '#f1c40f');
      p.dots('#7b241c', [[3, 6], [12, 6]]);
      p.rect(6, 1, 4, 1, '#7b241c');
      break;
    case 'comb':
      p.rect(2, 6, 12, 2, '#e67e22');
      for (let x = 2; x < 14; x += 2) p.rect(x, 8, 1, 4, '#e67e22');
      p.row(6, 2, 13, '#f5b041');
      break;
    case 'toothbrush':
      for (let i = 0; i < 10; i++) p.set(2 + i, 13 - i, '#3498db');
      for (let i = 0; i < 9; i++) p.set(3 + i, 13 - i, '#2e86c1');
      p.rect(10, 1, 4, 3, '#fafafa');
      p.dots('#85c1e9', [[11, 1], [13, 2]]);
      break;
    case 'gum':
      p.rect(2, 5, 12, 6, '#2ecc71');
      p.rect(2, 7, 12, 2, '#fafafa');
      p.rect(11, 5, 3, 6, '#d5f5e3');
      p.dots('#1e8449', [[4, 7], [6, 8], [8, 7]]);
      break;
    case 'snowglobe':
      p.ellipse(8, 7, 5.5, 5.5, '#aed6f1');
      p.rect(4, 12, 8, 3, '#8e5a2b');
      p.rect(6, 7, 4, 4, '#fafafa');
      p.rect(7, 5, 2, 2, '#27ae60');
      p.dots('#fafafa', [[5, 4], [10, 3], [11, 6], [4, 8]]);
      p.dots('#ebf5fb', [[5, 3], [6, 3]]);
      break;
    case 'candy':
      p.rect(3, 5, 10, 7, '#e84393');
      p.dots('#e84393', [[2, 4], [13, 4], [2, 12], [13, 12]]);
      p.ellipse(8, 8.5, 2.5, 2.5, '#fdcb6e');
      p.dots('#fafafa', [[4, 6], [11, 10]]);
      break;
    case 'watch':
      p.rect(6, 1, 4, 14, '#6d4c41');
      p.ellipse(8, 8, 4.5, 4.5, '#d4ac0d');
      p.ellipse(8, 8, 3.2, 3.2, '#fdfefe');
      p.rect(8, 5, 1, 3, '#212121');
      p.rect(8, 8, 2, 1, '#212121');
      break;
    case 'cube':
      p.rect(3, 3, 10, 10, '#212121');
      [['#e74c3c', '#f1c40f', '#2ecc71'], ['#3498db', '#fafafa', '#e67e22'], ['#2ecc71', '#e74c3c', '#3498db']].forEach((row, j) =>
        row.forEach((c, i) => p.rect(4 + i * 3, 4 + j * 3, 2, 2, c)),
      );
      break;
    case 'mp3':
      // headphones over a little player
      p.rect(3, 2, 10, 2, '#34495e');
      p.rect(2, 3, 2, 6, '#34495e');
      p.rect(12, 3, 2, 6, '#34495e');
      p.rect(1, 6, 3, 4, '#e74c3c');
      p.rect(12, 6, 3, 4, '#e74c3c');
      p.rect(6, 7, 5, 8, '#bdc3c7');
      p.rect(7, 8, 3, 3, '#5dade2');
      p.ellipse(8.5, 13, 1.5, 1.2, '#7f8c8d');
      break;
    case 'harmonica':
      p.rect(1, 6, 14, 5, '#bdc3c7');
      p.row(6, 1, 14, '#ecf0f1');
      p.rect(2, 8, 12, 2, '#5d6d7e');
      for (let x = 3; x < 14; x += 2) p.set(x, 8, '#212121');
      break;
    case 'teddy':
      p.ellipse(8, 11, 4.5, 4, '#b9770e');
      p.ellipse(8, 5.5, 3.8, 3.5, '#b9770e');
      p.ellipse(4.5, 2.8, 1.6, 1.6, '#b9770e');
      p.ellipse(11.5, 2.8, 1.6, 1.6, '#b9770e');
      p.ellipse(8, 7, 1.8, 1.2, '#f0b27a');
      p.dots('#212121', [[6, 5], [9, 5], [7, 6]]);
      p.ellipse(8, 11.5, 2.2, 2, '#f0b27a');
      p.dots('#e74c3c', [[7, 9], [8, 9]]);
      break;
    case 'diary':
      p.rect(3, 2, 10, 12, '#6c3483');
      p.rect(3, 2, 2, 12, '#4a235a');
      p.rect(12, 3, 1, 10, '#fdfefe');
      p.rect(7, 6, 4, 3, '#f4d03f');
      p.rect(10, 7, 3, 2, '#d4ac0d');
      break;
    case 'shirt':
      p.rect(4, 4, 8, 10, '#fdfefe');
      p.rect(1, 4, 3, 4, '#fdfefe');
      p.rect(12, 4, 3, 4, '#fdfefe');
      p.dots('#d5d8dc', [[6, 4], [7, 5], [8, 5], [9, 4], [8, 8], [8, 10], [8, 12]]);
      p.dots('#aeb6bf', [[5, 13], [10, 13]]);
      break;
    case 'socks':
      p.rect(2, 1, 4, 9, '#9b59b6');
      p.rect(2, 9, 6, 4, '#9b59b6');
      p.rect(9, 2, 4, 9, '#f39c12');
      p.rect(9, 10, 6, 4, '#f39c12');
      p.dots('#f1c40f', [[3, 3], [4, 6], [3, 10], [6, 11]]);
      p.dots('#27ae60', [[10, 4], [11, 7], [12, 11], [14, 12]]);
      p.row(1, 2, 5, '#fafafa');
      p.row(2, 9, 12, '#fafafa');
      break;
    case 'yoyo':
      p.ellipse(8, 9, 5, 5, '#e74c3c');
      p.ellipse(8, 9, 2, 2, '#922b21');
      p.dots('#f5b7b1', [[5, 6], [6, 5]]);
      p.rect(8, 0, 1, 4, '#fafafa');
      break;
    case 'cap':
      p.ellipse(8, 8, 5.5, 4.5, '#1f618d');
      p.rect(2, 9, 12, 3, '#1f618d');
      p.rect(9, 11, 6, 2, '#154360');
      p.rect(7, 5, 3, 2, '#fafafa');
      p.set(8, 3, '#f4d03f');
      break;
  }
  p.outline('K');
  return p;
}

// ---------------------------------------------------------------- cache + public API

const cache = new Map<string, HTMLCanvasElement>();
function cached(key: string, make: () => Painter): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = make().canvas();
    cache.set(key, c);
  }
  return c;
}

export const lennySprite = (st: number, dir: Dir, frame: number, twitch: boolean, pose = 1) =>
  cached(`L${st}${dir}${frame}${twitch ? 1 : 0}${pose}`, () => paintLenny(st, dir, frame, twitch, pose));
export const jeffSprite = (st: number, dir: Dir, frame: number) => cached(`J${st}${dir}${frame}`, () => paintJeff(st, dir, frame));
export const guardSprite = (dir: Dir, frame: number, variant: number, armored = false) =>
  armored ? cached(`K${dir}${frame}`, () => paintKnight(dir, frame)) : cached(`G${dir}${frame}${variant % 2}`, () => paintGuard(dir, frame, variant));
export const hannahSprite = (dir: Dir, frame: number, happy: boolean) => cached(`H${dir}${frame}${happy ? 1 : 0}`, () => paintHannah(dir, frame, happy));
export const catSprite = (kind: number, frame: number) => cached(`C${kind}${frame}`, () => paintCat(kind, frame));
export const dogSprite = (frame: number) => cached(`D${frame}`, () => paintDog(frame));
export const itemSprite = (kind: ItemKind) => cached(`I${kind}`, () => paintItem(kind));
export const keepsakeSprite = (kind: Keepsake) => cached(`P${kind}`, () => paintKeepsake(kind));

/** Stage of Lenny's transformation: terrified until level 20, then a step every 5 levels. */
export const lennyStage = (level: number) => (level <= 20 ? 0 : Math.min(6, 1 + Math.floor((level - 21) / 5)));
/** How Lenny walks: a scared tiptoe for the first half, then normal, then a swagger. */
export const lennyPose = (level: number) => (level <= 25 ? 0 : level <= 37 ? 1 : 2);
/** How frazzled Jeff is for a level (1..50). */
export const jeffStage = (level: number) => Math.min(4, Math.floor((level - 1) / 10));
