// Shadowpaw's art, all drawn in code.
import type { Theme, TreasureKind } from './levels';

export const TS = 32;
type C = CanvasRenderingContext2D;

function rr(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

// ---------- static tiles ----------

export function drawFloor(c: C, x: number, y: number, ch: string, th: Theme) {
  const px = x * TS;
  const py = y * TS;
  if (ch === ',') {
    c.fillStyle = th.carpet;
    c.fillRect(px, py, TS, TS);
    c.fillStyle = 'rgba(255,255,255,.06)';
    if ((x + y) % 2 === 0) c.fillRect(px + 10, py + 10, 12, 12);
    return;
  }
  if (ch === 'X') {
    c.fillStyle = '#2a2a33';
    c.fillRect(px, py, TS, TS);
    c.fillStyle = '#ffd23a55';
    c.fillRect(px + 2, py + 2, TS - 4, 3);
    return;
  }
  c.fillStyle = (x + y) % 2 ? th.floor : th.floor2;
  c.fillRect(px, py, TS, TS);
  c.strokeStyle = 'rgba(0,0,0,.12)';
  c.lineWidth = 1;
  c.strokeRect(px + 0.5, py + 0.5, TS - 1, TS - 1);
}

export function drawWall(c: C, x: number, y: number, belowIsWall: boolean, th: Theme) {
  const px = x * TS;
  const py = y * TS;
  c.fillStyle = th.wallTop;
  c.fillRect(px, py, TS, TS);
  c.fillStyle = 'rgba(255,255,255,.07)';
  c.fillRect(px, py, TS, 3);
  if (!belowIsWall) {
    const fh = 13;
    c.fillStyle = th.wall;
    c.fillRect(px, py + TS - fh, TS, fh);
    c.strokeStyle = 'rgba(0,0,0,.25)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(px, py + TS - fh / 2);
    c.lineTo(px + TS, py + TS - fh / 2);
    const o = (x % 2) * 8;
    for (let i = o; i < TS; i += 16) {
      c.moveTo(px + i + 0.5, py + TS - fh);
      c.lineTo(px + i + 0.5, py + TS - fh / 2);
      c.moveTo(px + i + 8.5, py + TS - fh / 2);
      c.lineTo(px + i + 8.5, py + TS);
    }
    c.stroke();
  }
}

/** Soft shadow on the floor under a wall. */
export function drawWallShadow(c: C, x: number, y: number) {
  const g = c.createLinearGradient(0, y * TS, 0, y * TS + 12);
  g.addColorStop(0, 'rgba(0,0,0,.35)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.fillRect(x * TS, y * TS, TS, 12);
}

const CASE_ITEMS = ['#ff6ad5', '#7ae8ff', '#ffd23a', '#8aff7a', '#ff8a3a'];
export function drawDisplay(c: C, x: number, y: number) {
  const px = x * TS;
  const py = y * TS;
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.fillRect(px + 4, py + 8, TS - 4, TS - 6);
  c.fillStyle = '#3a3346';
  rr(c, px + 3, py + 5, TS - 6, TS - 7, 3);
  c.fill();
  c.fillStyle = '#d8d2e6';
  rr(c, px + 4, py + 4, TS - 8, TS - 12, 3);
  c.fill();
  const col = CASE_ITEMS[(x * 7 + y * 3) % CASE_ITEMS.length];
  c.fillStyle = col;
  c.beginPath();
  c.arc(px + TS / 2, py + 13, 5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(160,230,255,.35)';
  rr(c, px + 4, py + 4, TS - 8, TS - 12, 3);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.6)';
  c.fillRect(px + 7, py + 6, 2, 9);
}

export function drawDesk(c: C, x: number, y: number) {
  const px = x * TS;
  const py = y * TS;
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.fillRect(px + 3, py + 7, TS - 3, TS - 6);
  c.fillStyle = '#6b4424';
  rr(c, px + 2, py + 4, TS - 4, TS - 8, 3);
  c.fill();
  c.fillStyle = '#8a5a32';
  rr(c, px + 2, py + 4, TS - 4, TS - 14, 3);
  c.fill();
  c.fillStyle = '#f2ecd8';
  c.save();
  c.translate(px + 12, py + 10);
  c.rotate(-0.2);
  c.fillRect(-5, -4, 10, 8);
  c.restore();
  c.fillStyle = '#ffd23a';
  c.beginPath();
  c.arc(px + 23, py + 11, 3, 0, Math.PI * 2);
  c.fill();
}

export function drawCrate(c: C, x: number, y: number) {
  const px = x * TS;
  const py = y * TS;
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.fillRect(px + 5, py + 6, TS - 6, TS - 6);
  c.fillStyle = '#a8743c';
  rr(c, px + 3, py + 3, TS - 6, TS - 6, 3);
  c.fill();
  c.strokeStyle = '#6b4424';
  c.lineWidth = 2.5;
  c.strokeRect(px + 5, py + 5, TS - 10, TS - 10);
  c.beginPath();
  c.moveTo(px + 6, py + 6);
  c.lineTo(px + TS - 6, py + TS - 6);
  c.moveTo(px + TS - 6, py + 6);
  c.lineTo(px + 6, py + TS - 6);
  c.stroke();
}

export function drawPlant(c: C, x: number, y: number) {
  const cx = x * TS + TS / 2;
  const cy = y * TS + TS / 2;
  c.fillStyle = 'rgba(0,0,0,.3)';
  c.beginPath();
  c.ellipse(cx + 2, cy + 4, 14, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#b05a3a';
  c.beginPath();
  c.arc(cx, cy + 2, 8, 0, Math.PI * 2);
  c.fill();
  const leaves = 7;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + x;
    c.fillStyle = i % 2 ? '#2f8a3a' : '#3fae4a';
    c.beginPath();
    c.ellipse(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8, 9, 5, a, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#5fd06a';
  c.beginPath();
  c.arc(cx, cy, 5, 0, Math.PI * 2);
  c.fill();
}

// ---------- things ----------

const GEM_COLS = ['#ff4fd8', '#4fe3ff', '#7aff6a', '#ffd23a', '#ff7a4f', '#b48aff'];
export function drawGem(c: C, x: number, y: number, t: number, seed: number) {
  const col = GEM_COLS[seed % GEM_COLS.length];
  const bob = Math.sin(t * 3 + seed) * 2;
  const s = 0.75 + 0.25 * Math.abs(Math.cos(t * 2 + seed));
  c.save();
  c.translate(x, y + bob);
  c.fillStyle = 'rgba(0,0,0,.25)';
  c.beginPath();
  c.ellipse(0, 9 - bob, 6, 2, 0, 0, Math.PI * 2);
  c.fill();
  c.scale(s, 1);
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(7, -2);
  c.lineTo(0, 8);
  c.lineTo(-7, -2);
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.55)';
  c.beginPath();
  c.moveTo(0, -8);
  c.lineTo(3, -2);
  c.lineTo(-3, -2);
  c.closePath();
  c.fill();
  c.restore();
  if ((t * 1.3 + seed * 0.37) % 2 < 0.25) sparkle(c, x + 5, y - 7 + bob, 4);
}

export function sparkle(c: C, x: number, y: number, r: number) {
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r * 0.25, y - r * 0.25);
  c.lineTo(x + r, y);
  c.lineTo(x + r * 0.25, y + r * 0.25);
  c.lineTo(x, y + r);
  c.lineTo(x - r * 0.25, y + r * 0.25);
  c.lineTo(x - r, y);
  c.lineTo(x - r * 0.25, y - r * 0.25);
  c.closePath();
  c.fill();
}

export function drawCard(c: C, x: number, y: number, col: string, t: number) {
  c.save();
  c.translate(x, y + Math.sin(t * 3) * 2);
  c.rotate(Math.sin(t * 1.5) * 0.2);
  c.fillStyle = col;
  rr(c, -9, -6, 18, 12, 2);
  c.fill();
  c.fillStyle = '#ffe9a0';
  c.fillRect(-6, -3, 5, 4);
  c.fillStyle = 'rgba(255,255,255,.7)';
  c.fillRect(1, -3, 6, 1.5);
  c.fillRect(1, 0, 4, 1.5);
  c.restore();
}

export function drawGadgetBox(c: C, x: number, y: number, t: number) {
  c.save();
  c.translate(x, y + Math.sin(t * 3) * 2);
  c.fillStyle = '#3a8aff';
  rr(c, -9, -8, 18, 16, 4);
  c.fill();
  c.fillStyle = '#fff';
  c.font = 'bold 13px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('?', 0, 1);
  c.restore();
}

export function drawSwitch(c: C, x: number, y: number, on: boolean) {
  c.fillStyle = '#2a2a33';
  rr(c, x - 11, y - 11, 22, 22, 5);
  c.fill();
  c.fillStyle = on ? '#ff3a4e' : '#4adf6a';
  c.beginPath();
  c.arc(x, y, 7, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,.4)';
  c.beginPath();
  c.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2);
  c.fill();
}

export function drawDoor(c: C, tx: number, ty: number, col: string, open: number, vertical: boolean) {
  const px = tx * TS;
  const py = ty * TS;
  c.fillStyle = '#1a1a22';
  c.fillRect(px, py, TS, TS);
  c.save();
  c.translate(px + TS / 2, py + TS / 2);
  if (vertical) c.rotate(Math.PI / 2);
  // two sliding halves
  const slide = open * 13;
  c.fillStyle = col;
  c.fillRect(-16 - slide, -6, 16, 12);
  c.fillRect(0 + slide, -6, 16, 12);
  c.fillStyle = 'rgba(255,255,255,.3)';
  c.fillRect(-16 - slide, -6, 16, 3);
  c.fillRect(0 + slide, -6, 16, 3);
  if (open < 0.05) {
    c.fillStyle = '#111';
    c.beginPath();
    c.arc(0, 0, 4.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = col;
    c.fillRect(-1.5, -1, 3, 4);
  }
  c.restore();
}

export function drawVan(c: C, x: number, y: number, w: number, h: number, t: number, ready: boolean) {
  c.save();
  c.translate(x + w / 2, y + h / 2);
  const vertical = h > w;
  if (vertical) c.rotate(Math.PI / 2);
  const L = Math.max(w, h) - 6;
  const Wd = Math.min(w, h) - 14;
  c.fillStyle = 'rgba(0,0,0,.4)';
  rr(c, -L / 2 + 3, -Wd / 2 + 4, L, Wd, 8);
  c.fill();
  c.fillStyle = '#2b2440';
  rr(c, -L / 2, -Wd / 2, L, Wd, 8);
  c.fill();
  c.fillStyle = '#6b5bd6';
  c.fillRect(-L / 2 + 6, -3, L - 20, 6);
  c.fillStyle = '#9fe8ff';
  rr(c, L / 2 - 14, -Wd / 2 + 4, 8, Wd - 8, 3);
  c.fill();
  c.fillStyle = ready && Math.sin(t * 8) > 0 ? '#ffd23a' : '#ffe9a0';
  c.fillRect(L / 2 - 3, -Wd / 2 + 2, 3, 5);
  c.fillRect(L / 2 - 3, Wd / 2 - 7, 3, 5);
  // paw print logo
  c.fillStyle = '#ffd23a';
  c.beginPath();
  c.arc(-L / 4, 0, 4, 0, Math.PI * 2);
  c.arc(-L / 4 - 5, -5, 2, 0, Math.PI * 2);
  c.arc(-L / 4, -7, 2, 0, Math.PI * 2);
  c.arc(-L / 4 + 5, -5, 2, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

export function drawTreasure(c: C, kind: TreasureKind, x: number, y: number, t: number, scale = 1) {
  c.save();
  c.translate(x, y + Math.sin(t * 2.2) * 3 * scale);
  c.scale(scale, scale);
  // glow
  const g = c.createRadialGradient(0, 0, 2, 0, 0, 26);
  g.addColorStop(0, 'rgba(255,220,90,.55)');
  g.addColorStop(1, 'rgba(255,220,90,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 26, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 1.5;
  c.strokeStyle = '#5a3a0a';
  switch (kind) {
    case 'idol': {
      c.fillStyle = '#ffcf3a';
      c.beginPath();
      c.moveTo(-10, 8);
      c.quadraticCurveTo(-14, -8, 2, -14);
      c.quadraticCurveTo(-4, -4, 8, 8);
      c.quadraticCurveTo(0, 12, -10, 8);
      c.fill();
      c.stroke();
      c.fillStyle = '#5a3a0a';
      c.fillRect(-5, -3, 2, 2);
      c.fillRect(0, -3, 2, 2);
      c.fillStyle = '#c9902a';
      c.fillRect(-12, 9, 22, 4);
      break;
    }
    case 'diamond': {
      c.fillStyle = '#7ae8ff';
      c.beginPath();
      c.moveTo(-12, -4);
      c.lineTo(-6, -11);
      c.lineTo(6, -11);
      c.lineTo(12, -4);
      c.lineTo(0, 12);
      c.closePath();
      c.fill();
      c.strokeStyle = '#1a6a8a';
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.65)';
      c.beginPath();
      c.moveTo(-6, -11);
      c.lineTo(-2, -4);
      c.lineTo(-12, -4);
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(-2, -4);
      c.lineTo(0, 12);
      c.lineTo(4, -4);
      c.closePath();
      c.fillStyle = 'rgba(255,255,255,.3)';
      c.fill();
      break;
    }
    case 'crown': {
      c.fillStyle = '#ffcf3a';
      c.beginPath();
      c.moveTo(-12, 8);
      c.lineTo(-13, -8);
      c.lineTo(-6, -1);
      c.lineTo(0, -12);
      c.lineTo(6, -1);
      c.lineTo(13, -8);
      c.lineTo(12, 8);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#ff3a6a';
      c.beginPath();
      c.arc(0, 3, 3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3ad6ff';
      c.beginPath();
      c.arc(-7, 4, 2, 0, Math.PI * 2);
      c.arc(7, 4, 2, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'scarab': {
      c.fillStyle = '#2fd08a';
      c.beginPath();
      c.ellipse(0, 2, 9, 11, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#0a5a3a';
      c.stroke();
      c.beginPath();
      c.moveTo(0, -8);
      c.lineTo(0, 13);
      c.stroke();
      c.fillStyle = '#ffcf3a';
      c.beginPath();
      c.arc(0, -10, 5, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#ffcf3a';
      c.lineWidth = 2;
      c.beginPath();
      for (const s of [-1, 1]) {
        c.moveTo(s * 8, -2);
        c.lineTo(s * 14, -6);
        c.moveTo(s * 8, 4);
        c.lineTo(s * 14, 5);
        c.moveTo(s * 7, 9);
        c.lineTo(s * 12, 14);
      }
      c.stroke();
      break;
    }
    case 'egg': {
      c.fillStyle = '#b06aff';
      c.beginPath();
      c.ellipse(0, 1, 10, 13, 0, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = '#4a1a7a';
      c.stroke();
      c.fillStyle = '#ffd23a';
      for (const [a, b, r] of [
        [-4, -5, 2.5],
        [4, 0, 3],
        [-3, 6, 2],
        [5, -8, 1.6],
      ])
        c.beginPath(), c.arc(a, b, r, 0, Math.PI * 2), c.fill();
      c.fillStyle = 'rgba(255,255,255,.4)';
      c.beginPath();
      c.ellipse(-4, -6, 2, 4, -0.4, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'star': {
      c.rotate(t * 0.8);
      c.fillStyle = '#ffe14a';
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 6 : 14;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.strokeStyle = '#b07a0a';
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(-2, -2, 3, 0, Math.PI * 2);
      c.fill();
      break;
    }
  }
  c.restore();
  if ((t * 1.7) % 1.4 < 0.2) sparkle(c, x + 10 * scale, y - 12 * scale, 5 * scale);
}

/** Pip the raccoon, top-down, facing `ang`. */
export function drawRaccoon(c: C, x: number, y: number, ang: number, walk: number, sack: boolean, sneak: number) {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,.35)';
  c.beginPath();
  c.ellipse(1, 3, 13, 11, 0, 0, Math.PI * 2);
  c.fill();
  c.rotate(ang);
  const sw = Math.sin(walk * 14) * 0.35;
  // tail
  c.save();
  c.translate(-9, 0);
  c.rotate(Math.PI + sw * 0.8);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = i % 2 ? '#2a2630' : '#8d8798';
    c.beginPath();
    c.ellipse(3 + i * 3.4, Math.sin(walk * 10 + i) * 1.2, 4.5 - i * 0.3, 4.5 - i * 0.4, 0, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  // feet
  c.fillStyle = '#2a2630';
  const f = Math.sin(walk * 14) * 4;
  c.beginPath();
  c.arc(5 + f, -7, 2.6, 0, Math.PI * 2);
  c.arc(5 - f, 7, 2.6, 0, Math.PI * 2);
  c.arc(-5 - f, -7, 2.6, 0, Math.PI * 2);
  c.arc(-5 + f, 7, 2.6, 0, Math.PI * 2);
  c.fill();
  // body
  c.fillStyle = '#8d8798';
  c.beginPath();
  c.ellipse(-1, 0, 10, 8.5 - sneak, 0, 0, Math.PI * 2);
  c.fill();
  if (sack) {
    c.fillStyle = '#c9a060';
    c.beginPath();
    c.arc(-6, 0, 7.5, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#7a5a2a';
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = '#7a5a2a';
    c.font = 'bold 8px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('$', -6, 0.5);
  }
  // head
  c.fillStyle = '#a19bab';
  c.beginPath();
  c.arc(8, 0, 7, 0, Math.PI * 2);
  c.fill();
  // ears
  c.fillStyle = '#2a2630';
  c.beginPath();
  c.arc(5, -6.5, 2.8, 0, Math.PI * 2);
  c.arc(5, 6.5, 2.8, 0, Math.PI * 2);
  c.fill();
  // mask
  c.fillStyle = '#1a1620';
  c.beginPath();
  c.ellipse(10, 0, 3, 6.5, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#fff';
  c.beginPath();
  c.arc(10.5, -3, 1.8, 0, Math.PI * 2);
  c.arc(10.5, 3, 1.8, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#111';
  c.beginPath();
  c.arc(11.2, -3, 0.9, 0, Math.PI * 2);
  c.arc(11.2, 3, 0.9, 0, Math.PI * 2);
  c.fill();
  // nose
  c.fillStyle = '#111';
  c.beginPath();
  c.arc(15, 0, 1.6, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** A guard, top-down, facing `ang`. */
export function drawGuard(c: C, x: number, y: number, ang: number, walk: number, mood: 'calm' | 'sus' | 'chase' | 'dazed') {
  c.save();
  c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,.35)';
  c.beginPath();
  c.ellipse(1, 3, 13, 12, 0, 0, Math.PI * 2);
  c.fill();
  c.rotate(ang);
  const f = Math.sin(walk * 12) * 4;
  // shoes
  c.fillStyle = '#16161c';
  c.beginPath();
  c.ellipse(3 + f, -5, 4, 2.6, 0, 0, Math.PI * 2);
  c.ellipse(3 - f, 5, 4, 2.6, 0, 0, Math.PI * 2);
  c.fill();
  // shoulders
  c.fillStyle = mood === 'chase' ? '#2a4aa8' : '#2c3f7a';
  c.beginPath();
  c.ellipse(0, 0, 8, 12, 0, 0, Math.PI * 2);
  c.fill();
  // arm with flashlight
  c.fillStyle = '#2c3f7a';
  c.beginPath();
  c.ellipse(6, 9, 6, 3, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#c9c9d6';
  c.fillRect(9, 7, 8, 4);
  c.fillStyle = '#fff6b0';
  c.fillRect(16, 7, 2, 4);
  // badge
  c.fillStyle = '#ffd23a';
  c.beginPath();
  c.arc(3, -5, 1.8, 0, Math.PI * 2);
  c.fill();
  // head + cap
  c.fillStyle = '#f0c49a';
  c.beginPath();
  c.arc(1, 0, 6, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#1e2c5a';
  c.beginPath();
  c.arc(0, 0, 6.2, Math.PI * 0.35, Math.PI * 1.65);
  c.fill();
  c.fillStyle = '#16204a';
  c.beginPath();
  c.ellipse(5, 0, 3, 6, 0, -Math.PI / 2, Math.PI / 2);
  c.fill();
  c.restore();
}

export function drawCamera(c: C, x: number, y: number, ang: number, alert: boolean, off: boolean) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#2a2a33';
  c.beginPath();
  c.arc(0, 0, 6, 0, Math.PI * 2);
  c.fill();
  c.rotate(ang);
  c.fillStyle = '#d8d8e2';
  rr(c, -4, -5, 14, 10, 2);
  c.fill();
  c.fillStyle = '#16161c';
  c.fillRect(8, -4, 4, 8);
  c.fillStyle = off ? '#555' : alert ? '#ff3a4e' : '#ff7a8a';
  c.beginPath();
  c.arc(-1, -2.5, 1.5, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
