// Drawing: the bugs (top-down, made of shapes so they look the same on every phone), the
// tree-stump arena and the hit effects.
import { write } from '../../../shared/icons';
import type { SpeciesId } from './bugs';
import { blend, boulder, fillOf, finish, glow, outline, puff, shadow, solid, star, tube } from '../../../shared/real';
import { ARENA_R, F_ALIVE, F_BITE, F_DASH, F_MOVING, F_POISON, F_SHIELD, F_SLOW, F_STUN, type Ev } from './sim';

type Ctx = CanvasRenderingContext2D;

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke?: string): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}

type Pt = [number, number];
const oval = (x: number, y: number, rx: number, ry: number) => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  return p;
};
/** A shiny piece of shell. */
function shell(c: Ctx, p: Path2D, color: string, s: number, deep = 0.22, grain = true): void {
  solid(c, p, grain ? fillOf(c, 'leather', 0, 0, s * 0.8, color) : color, s * deep, 0.3);
}
function gleam(c: Ctx, x: number, y: number, rx: number, ry: number, a = 0.6): void {
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.save();
  c.translate(x, y);
  c.scale(rx, ry);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 1, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Jointed legs: thigh, shin and a hooked foot, with little bristles. */
function legs(c: Ctx, s: number, pairs: number[], len: number, phase: number, color: string, bend = 0.5): void {
  pairs.forEach((px, i) => {
    for (const side of [-1, 1]) {
      const wig = Math.sin(phase + i * 2.1 + (side > 0 ? Math.PI : 0)) * 0.35;
      const a = side * (Math.PI / 2 + (i - (pairs.length - 1) / 2) * -0.55 + wig);
      const kx = px * s + Math.cos(a) * len * s * 0.55;
      const ky = Math.sin(a) * len * s * 0.55;
      const fx = kx + Math.cos(a - side * bend) * len * s * 0.5;
      const fy = ky + Math.sin(a - side * bend) * len * s * 0.5;
      const tx = fx + Math.cos(a - side * bend * 2.2) * len * s * 0.16;
      const ty = fy + Math.sin(a - side * bend * 2.2) * len * s * 0.16;
      c.strokeStyle = 'rgba(20,10,4,0.28)';
      c.lineWidth = s * 0.09;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(px * s + 2, 3);
      c.lineTo(kx + 3, ky + 6);
      c.lineTo(fx + 1, fy + 2);
      c.stroke();
      solid(c, tube([[px * s, 0], [(px * s + kx) / 2, ky / 2], [kx, ky]], [s * 0.15, s * 0.17, s * 0.1]), color, s * 0.05, 0.4);
      solid(c, tube([[kx, ky], [fx, fy], [tx, ty]], [s * 0.1, s * 0.055, s * 0.03]), color, s * 0.03, 0.4);
      if (s > 14) {
        c.strokeStyle = blend(color, '#d8b48a', 0.35);
        c.lineWidth = Math.max(0.4, s * 0.014);
        c.beginPath();
        for (let k = 1; k < 5; k++) {
          const x = kx + ((fx - kx) * k) / 5;
          const y = ky + ((fy - ky) * k) / 5;
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a + 1.1) * s * 0.09, y + Math.sin(a + 1.1) * s * 0.09);
          c.moveTo(x, y);
          c.lineTo(x + Math.cos(a - 1.1) * s * 0.09, y + Math.sin(a - 1.1) * s * 0.09);
        }
        c.stroke();
      }
    }
  });
}

/** An insect's big many-sided eyes. */
function eyes(c: Ctx, x: number, s: number, gap: number, r: number, color = '#1c1008'): void {
  for (const side of [-1, 1]) {
    solid(c, oval(x, side * gap * s, r * s * 1.25, r * s), color, r * s * 0.4, 0.4);
    gleam(c, x - r * s * 0.2, side * gap * s - r * s * 0.35, r * s * 0.6, r * s * 0.4, 0.95);
  }
}
/** Fine hair over a body. */
function fuzz(c: Ctx, x: number, y: number, rx: number, ry: number, color: string, n = 90): void {
  c.lineWidth = Math.max(0.5, rx * 0.025);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const q = Math.sqrt(i / n);
    const l = 0.2 + (i % 5) * 0.03;
    c.strokeStyle = blend(color, i % 2 ? '#ffffff' : '#000000', 0.32);
    c.beginPath();
    c.moveTo(x + Math.cos(a) * rx * q, y + Math.sin(a) * ry * q);
    c.lineTo(x + Math.cos(a) * rx * (q + l) - rx * 0.05, y + Math.sin(a) * ry * (q + l));
    c.stroke();
  }
}

/**
 * Draws one bug facing +x at the origin of the current transform. `s` is its radius.
 * `phase` makes the legs walk; `bite` (0..1) opens the jaws.
 */
export function drawBug(c: Ctx, species: SpeciesId, s: number, phase: number, bite = 0): void {
  c.lineJoin = 'round';
  switch (species) {
    case 'ant': {
      const k = '#8a2f14';
      legs(c, s, [-0.1, 0.05, 0.2], 1.1, phase, '#4a180a');
      shell(c, outline([[-1.32 * s, 0], [-1.05 * s, -0.46 * s], [-0.5 * s, -0.42 * s], [-0.28 * s, 0], [-0.5 * s, 0.42 * s], [-1.05 * s, 0.46 * s]]), '#6d2410', s, 0.24, false);
      c.strokeStyle = 'rgba(20,6,2,0.5)';
      c.lineWidth = s * 0.035;
      for (const x of [-1.02, -0.8, -0.58]) {
        c.beginPath();
        c.ellipse(x * s - s * 0.2, 0, s * 0.26, s * 0.42, 0, -1.2, 1.2);
        c.stroke();
      }
      gleam(c, -0.85 * s, -0.17 * s, 0.32 * s, 0.13 * s, 0.7);
      shell(c, oval(-0.24 * s, 0, 0.12 * s, 0.13 * s), k, s, 0.05, false);
      shell(c, outline([[-0.24 * s, 0], [-0.08 * s, -0.27 * s], [0.22 * s, -0.24 * s], [0.34 * s, 0], [0.22 * s, 0.24 * s], [-0.08 * s, 0.27 * s]]), k, s, 0.14, false);
      gleam(c, 0, -0.09 * s, 0.17 * s, 0.07 * s, 0.6);
      jaws(c, 0.85 * s, s * 0.6, bite, '#3a1408');
      antennae(c, 0.75 * s, s, phase, '#4a180a');
      shell(c, outline([[0.22 * s, -0.24 * s], [0.5 * s, -0.42 * s], [0.86 * s, -0.24 * s], [0.96 * s, 0], [0.86 * s, 0.24 * s], [0.5 * s, 0.42 * s], [0.22 * s, 0.24 * s]]), '#97381a', s, 0.18, false);
      gleam(c, 0.5 * s, -0.12 * s, 0.2 * s, 0.09 * s, 0.6);
      eyes(c, 0.62 * s, s, 0.27, 0.09);
      break;
    }
    case 'beetle': {
      legs(c, s, [-0.3, 0, 0.3], 0.95, phase, '#1c1c26');
      const wings = outline([[-0.98 * s, 0], [-0.8 * s, -0.56 * s], [-0.1 * s, -0.74 * s], [0.5 * s, -0.56 * s], [0.62 * s, 0], [0.5 * s, 0.56 * s], [-0.1 * s, 0.74 * s], [-0.8 * s, 0.56 * s]]);
      const g = c.createLinearGradient(-s, -s, s * 0.4, s);
      g.addColorStop(0, '#3f6f9a');
      g.addColorStop(0.45, '#1d2f6a');
      g.addColorStop(0.75, '#3a2458');
      g.addColorStop(1, '#0e1428');
      solid(c, wings, g, s * 0.26, 0.3);
      c.save();
      c.clip(wings);
      c.lineWidth = s * 0.03;
      for (let i = -5; i < 6; i++) {
        c.strokeStyle = i ? 'rgba(4,6,20,0.45)' : '#05070f';
        c.beginPath();
        c.moveTo(-s, i * s * 0.07);
        c.quadraticCurveTo(-0.2 * s, i * s * 0.16, 0.6 * s, i * s * 0.1);
        c.stroke();
      }
      c.restore();
      gleam(c, -0.25 * s, -0.34 * s, 0.5 * s, 0.12 * s, 0.75);
      gleam(c, -0.3 * s, 0.34 * s, 0.4 * s, 0.08 * s, 0.35);
      shell(c, outline([[0.42 * s, -0.48 * s], [0.78 * s, -0.42 * s], [1.02 * s, -0.14 * s], [1.02 * s, 0.14 * s], [0.78 * s, 0.42 * s], [0.42 * s, 0.48 * s]]), '#1b2650', s, 0.18, false);
      gleam(c, 0.66 * s, -0.2 * s, 0.2 * s, 0.09 * s, 0.7);
      // the horn
      const b = bite * 0.2;
      solid(c, tube([[0.8 * s, 0], [(1.2 + b) * s, -0.05 * s], [(1.48 + b) * s, -0.2 * s], [(1.56 + b) * s, -0.46 * s]], [s * 0.26, s * 0.17, s * 0.12, s * 0.03]), '#2a2432', s * 0.06, 0.5);
      eyes(c, 0.88 * s, s, 0.25, 0.08);
      break;
    }
    case 'ladybug': {
      legs(c, s, [-0.2, 0.05, 0.3], 0.85, phase, '#15110f');
      shell(c, oval(0.7 * s, 0, 0.32 * s, 0.42 * s), '#15120f', s, 0.14, false);
      for (const side of [-1, 1]) solid(c, oval(0.74 * s, side * 0.27 * s, 0.13 * s, 0.1 * s), '#e9e0cc', s * 0.03, 0.3);
      const dome = oval(-0.04 * s, 0, 0.84 * s, 0.8 * s);
      const g = c.createRadialGradient(-0.25 * s, -0.35 * s, s * 0.05, -0.05 * s, 0, s * 0.9);
      g.addColorStop(0, '#f25a34');
      g.addColorStop(0.55, '#b91a14');
      g.addColorStop(1, '#5c0808');
      solid(c, dome, g, s * 0.2, 0.25);
      c.save();
      c.clip(dome);
      for (const [x, y, q] of [[-0.45, -0.42, 0.15], [-0.45, 0.42, 0.15], [0.08, -0.5, 0.14], [0.08, 0.5, 0.14], [-0.2, -0.16, 0.12], [-0.2, 0.16, 0.12], [0.42, 0, 0.16]] as const) solid(c, oval(x * s, y * s, q * s, q * s * 0.92), '#140c0a', s * 0.04, 0.2);
      c.restore();
      c.strokeStyle = '#1c0605';
      c.lineWidth = s * 0.045;
      c.beginPath();
      c.moveTo(-0.88 * s, 0);
      c.lineTo(0.78 * s, 0);
      c.stroke();
      gleam(c, -0.2 * s, -0.36 * s, 0.34 * s, 0.15 * s, 0.9);
      antennae(c, 0.9 * s, s * 0.6, phase, '#15110f');
      eyes(c, 0.94 * s, s, 0.2, 0.07);
      jaws(c, 0.95 * s, s * 0.4, bite, '#15110f');
      break;
    }
    case 'spider': {
      legs(c, s, [-0.15, 0.05, 0.25, 0.45], 1.5, phase * 1.1, '#3a2a22', 0.9);
      const back = outline([[-1.16 * s, 0], [-0.95 * s, -0.5 * s], [-0.4 * s, -0.56 * s], [0.02 * s, -0.2 * s], [0.02 * s, 0.2 * s], [-0.4 * s, 0.56 * s], [-0.95 * s, 0.5 * s]]);
      solid(c, back, fillOf(c, 'fur', 0, 0, s, '#4a3428'), s * 0.22, 0.2);
      fuzz(c, -0.55 * s, 0, 0.5 * s, 0.44 * s, '#5a4030', 150);
      for (const [x, w] of [[-0.86, 0.2], [-0.62, 0.32], [-0.36, 0.26]]) solid(c, outline([[x * s, -w * s], [(x + 0.13) * s, 0], [x * s, w * s], [(x - 0.06) * s, 0]]), '#c89a5a', s * 0.03, 0.2);
      solid(c, outline([[-0.08 * s, -0.16 * s], [0.16 * s, -0.38 * s], [0.56 * s, -0.33 * s], [0.78 * s, 0], [0.56 * s, 0.33 * s], [0.16 * s, 0.38 * s], [-0.08 * s, 0.16 * s]]), fillOf(c, 'fur', 0, 0, s * 0.8, '#3a281e'), s * 0.15, 0.2);
      fuzz(c, 0.3 * s, 0, 0.32 * s, 0.26 * s, '#4a3428', 80);
      jaws(c, 0.75 * s, s * 0.35, bite, '#1c100c');
      for (const [x, y, q] of [[0.63, -0.1, 0.085], [0.63, 0.1, 0.085], [0.55, -0.23, 0.055], [0.55, 0.23, 0.055], [0.42, -0.1, 0.045], [0.42, 0.1, 0.045]] as const) {
        solid(c, oval(x * s, y * s, q * s, q * s), '#0a0606', q * s * 0.4, 0.5);
        gleam(c, x * s - q * s * 0.3, y * s - q * s * 0.3, q * s * 0.6, q * s * 0.5, 1);
      }
      break;
    }
    case 'scorpion': {
      legs(c, s, [-0.3, -0.1, 0.1, 0.3], 0.9, phase, '#7a4a18');
      const k = '#a8702a';
      // armoured body, one plate at a time
      for (let i = 0; i < 6; i++) {
        const x = -0.62 + i * 0.19;
        const w = 0.3 + Math.sin((i + 1) * 0.5) * 0.2;
        shell(c, outline([[x * s, -w * s], [(x + 0.26) * s, -w * 0.95 * s], [(x + 0.3) * s, 0], [(x + 0.26) * s, w * 0.95 * s], [x * s, w * s], [(x - 0.05) * s, 0]]), blend(k, '#4a2408', i % 2 ? 0.1 : 0.2), s, 0.1);
      }
      shell(c, outline([[0.36 * s, -0.42 * s], [0.7 * s, -0.36 * s], [0.84 * s, 0], [0.7 * s, 0.36 * s], [0.36 * s, 0.42 * s]]), k, s, 0.16);
      gleam(c, 0, -0.18 * s, 0.45 * s, 0.09 * s, 0.5);
      for (const side of [-1, 1]) {
        solid(c, tube([[0.55 * s, side * 0.3 * s], [0.82 * s, side * 0.62 * s], [1.08 * s, side * 0.56 * s]], [s * 0.15, s * 0.14, s * 0.13]), k, s * 0.05, 0.35);
        const open = 0.08 + bite * 0.14;
        shell(c, outline([[1.0 * s, side * 0.42 * s], [1.26 * s, side * 0.34 * s], [1.6 * s, side * (0.5 - open) * s], [1.3 * s, side * 0.55 * s]]), k, s, 0.09);
        shell(c, outline([[0.98 * s, side * 0.52 * s], [1.2 * s, side * 0.76 * s], [1.6 * s, side * (0.56 + open) * s], [1.3 * s, side * 0.56 * s]]), blend(k, '#4a2408', 0.15), s, 0.09);
      }
      eyes(c, 0.68 * s, s, 0.08, 0.05);
      // the tail curls over the back and whips forward to sting
      const t = bite;
      const P: Pt[] = [[-0.62, 0], [-1.1 + t * 0.3, 0.1], [-1.38 + t * 0.9, 0.02], [-1.2 + t * 1.6, -0.14], [-0.8 + t * 2.1, -0.18], [-0.42 + t * 2.4, -0.08]].map(([x, y]) => [x * s, y * s * (1 - t * 0.6)] as Pt);
      for (let i = 0; i < 5; i++) shell(c, tube([P[i], P[i + 1]], [s * (0.27 - i * 0.02), s * (0.24 - i * 0.02)]), blend(k, '#5c2c0a', i * 0.09), s, 0.07);
      const [ex, ey] = P[5];
      shell(c, oval(ex, ey, 0.17 * s, 0.13 * s), '#6d3410', s, 0.07, false);
      solid(c, tube([[ex + 0.1 * s, ey], [ex + 0.26 * s, ey + 0.04 * s], [ex + 0.36 * s, ey + 0.13 * s]], [s * 0.09, s * 0.05, s * 0.015]), '#1f1008', s * 0.02, 0.5);
      break;
    }
    case 'bee': {
      legs(c, s, [-0.1, 0.1, 0.3], 0.6, phase, '#241a12');
      solid(c, tube([[-0.8 * s, 0], [-1.3 * s, 0]], [s * 0.16, s * 0.02]), '#1a120c', s * 0.03, 0.4);
      const body = outline([[-1.0 * s, 0], [-0.76 * s, -0.5 * s], [-0.2 * s, -0.56 * s], [0.12 * s, -0.3 * s], [0.12 * s, 0.3 * s], [-0.2 * s, 0.56 * s], [-0.76 * s, 0.5 * s]]);
      solid(c, body, '#d9971c', s * 0.2, 0.3);
      c.save();
      c.clip(body);
      for (const x of [-0.82, -0.5, -0.18]) {
        c.strokeStyle = '#1c130c';
        c.lineWidth = s * 0.15;
        c.beginPath();
        c.ellipse((x - 0.3) * s, 0, s * 0.34, s * 0.62, 0, -1.3, 1.3);
        c.stroke();
      }
      c.restore();
      fuzz(c, -0.45 * s, 0, 0.44 * s, 0.42 * s, '#c98a24', 100);
      gleam(c, -0.45 * s, -0.24 * s, 0.34 * s, 0.1 * s, 0.6);
      solid(c, oval(0.3 * s, 0, 0.4 * s, 0.42 * s), fillOf(c, 'fur', 0, 0, s * 0.7, '#b5822e'), s * 0.14, 0.2);
      fuzz(c, 0.3 * s, 0, 0.36 * s, 0.38 * s, '#c9953c', 130);
      shell(c, oval(0.74 * s, 0, 0.26 * s, 0.32 * s), '#20160f', s, 0.1, false);
      antennae(c, 0.88 * s, s * 0.8, phase, '#20160f');
      eyes(c, 0.78 * s, s, 0.22, 0.12, '#2c150c');
      // clear wings with veins, always beating
      const flap = Math.sin(phase * 3) * 0.25;
      for (const side of [-1, 1])
        for (const [turn, len] of [[2.0, 1.25], [2.45, 0.85]]) {
          c.save();
          c.translate(0.2 * s, side * 0.2 * s);
          c.rotate(side * (turn + flap));
          const w = outline([[0, 0], [len * 0.4 * s, -0.22 * s], [len * s, -0.14 * s], [len * 1.02 * s, 0.1 * s], [len * 0.4 * s, 0.16 * s]]);
          c.fillStyle = 'rgba(214,232,240,0.42)';
          c.fill(w);
          c.strokeStyle = 'rgba(70,50,30,0.7)';
          c.lineWidth = s * 0.02;
          c.stroke(w);
          c.beginPath();
          for (const y of [-0.12, -0.02, 0.07]) {
            c.moveTo(0, 0);
            c.quadraticCurveTo(len * 0.5 * s, y * 1.6 * s, len * 0.95 * s, y * s);
          }
          c.stroke();
          gleam(c, len * 0.5 * s, -0.06 * s, len * 0.4 * s, 0.07 * s, 0.6);
          c.restore();
        }
      break;
    }
  }
}

function jaws(c: Ctx, x: number, len: number, open: number, color: string): void {
  for (const side of [-1, 1]) {
    const o = side * open * len * 0.5;
    solid(c, tube([[x - len * 0.05, side * len * 0.22], [x + len * 0.32, side * len * 0.42 + o * 0.6], [x + len * 0.62, side * len * 0.1 + o]], [len * 0.26, len * 0.22, len * 0.04]), color, len * 0.07, 0.5);
  }
}

function antennae(c: Ctx, x: number, s: number, phase: number, color: string): void {
  for (const side of [-1, 1]) {
    const w = Math.sin(phase * 0.7 + side) * 0.1;
    solid(c, tube([[x, side * 0.12 * s], [x + 0.36 * s, side * (0.24 + w) * s], [x + 0.72 * s, side * (0.56 + w) * s]], [s * 0.07, s * 0.05, s * 0.035]), color, s * 0.02, 0.4);
  }
}

/** A bug for menus: on a small canvas, facing up-right. */
export function bugPortrait(species: SpeciesId, px = 96, phase = 0): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = px * dpr;
  cv.style.width = cv.style.height = `${px}px`;
  const c = cv.getContext('2d')!;
  c.scale(dpr, dpr);
  c.translate(px / 2, px / 2);
  c.rotate(-Math.PI / 2 + 0.5);
  drawBug(c, species, px * 0.28, phase);
  return cv;
}

// ---------------------------------------------------------------------------
// The arena
// ---------------------------------------------------------------------------
export interface ViewBug {
  id: number;
  name: string;
  color: string;
  species: SpeciesId;
  level: number;
  x: number;
  y: number;
  face: number;
  hp: number;
  maxHp: number;
  size: number;
  flags: number;
  spCd: number;
  spMax: number;
  kos: number;
  place: number;
}
export interface View {
  t: number;
  safeR: number;
  bugs: ViewBug[];
  minions: { x: number; y: number; face: number }[];
  shots: { kind: 'web' | 'stinger'; x: number; y: number; a: number }[];
}

interface Pop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  max: number;
  color: string;
  text?: string;
  r: number;
}

export class Fx {
  pops: Pop[] = [];
  shake = 0;
  add(ev: Ev, meId: number): void {
    if (ev.k === 'hit') {
      for (let i = 0; i < (ev.big ? 10 : 5); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 60 + Math.random() * 120;
        this.pops.push({ x: ev.x, y: ev.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, max: 0.4, color: ev.big ? '#ffd23f' : '#fff6c2', r: 3 + Math.random() * 3 });
      }
      this.pops.push({ x: ev.x + (Math.random() - 0.5) * 20, y: ev.y - 20, vx: 0, vy: -50, t: 0, max: 0.8, color: ev.big ? '#ffd23f' : '#fff', text: `-${ev.n}`, r: ev.big ? 22 : 17 });
      if (ev.big) this.shake = Math.max(this.shake, 0.25);
    } else if (ev.k === 'heal') {
      this.pops.push({ x: ev.x, y: ev.y - 24, vx: 0, vy: -45, t: 0, max: 1, color: '#6dff8a', text: `+${ev.n}`, r: 20 });
    } else if (ev.k === 'block') {
      this.pops.push({ x: ev.x, y: ev.y - 24, vx: 0, vy: -40, t: 0, max: 0.6, color: '#9fe8ff', text: 'BLOCK', r: 14 });
    } else if (ev.k === 'ko') {
      if (ev.id === meId) this.shake = 0.5;
    }
  }
  tick(dt: number): void {
    this.shake = Math.max(0, this.shake - dt);
    for (const p of this.pops) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
    this.pops = this.pops.filter((p) => p.t < p.max);
  }
}

/** Grass, the stump, cracks and the shrinking safe ring. */
function drawArena(c: Ctx, safeR: number, time: number): void {
  const R = ARENA_R;
  // The stump: bark, then pale wood with rings, on the forest floor.
  shadow(c, 14, 26, R + 46, R + 44, 0.75);
  const bark = new Path2D();
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    const q = R + 20 + Math.sin(a * 23) * 4 + Math.sin(a * 9 + 1) * 5;
    bark.lineTo(Math.cos(a) * q, Math.sin(a) * q + 6);
  }
  bark.closePath();
  c.fillStyle = fillOf(c, 'bark', 0, 0, 90);
  c.fill(bark);
  c.lineWidth = 7;
  c.strokeStyle = 'rgba(20,10,4,0.55)';
  c.stroke(bark);
  c.save();
  c.beginPath();
  c.arc(0, 0, R + 3, 0, Math.PI * 2);
  c.clip();
  c.fillStyle = fillOf(c, 'sand', 0, 0, 190, '#c99c66');
  c.fillRect(-R - 6, -R - 6, R * 2 + 12, R * 2 + 12);
  for (let r = 7, k = 0; r < R + 20; r += 6 + ((k * 7) % 5) * 1.6, k++) {
    c.strokeStyle = k % 4 ? 'rgba(112,64,26,0.28)' : 'rgba(84,42,14,0.5)';
    c.lineWidth = 1.2 + (k % 3) * 0.8;
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const q = r * (1 + 0.025 * Math.sin(a * 3 + 1) + 0.012 * Math.sin(a * 7));
      c.lineTo(12 + Math.cos(a) * q, -8 + Math.sin(a) * q);
    }
    c.stroke();
  }
  // cracks that opened as the wood dried
  for (const [a, l, w] of [[-0.45, 0.62, 9], [2.35, 0.5, 7], [1.1, 0.3, 5], [-2.2, 0.38, 6]]) {
    const at = (q: number, o: number): Pt => [12 + Math.cos(a + o) * R * q, -8 + Math.sin(a + o) * R * q];
    const p = tube([at(0.04, 0), at(0.04 + l * 0.35, 0.06), at(0.04 + l * 0.7, -0.03), at(0.04 + l, 0.03)], [w, w * 0.9, w * 0.5, 1]);
    c.fillStyle = '#2c1608';
    c.fill(p);
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(255,226,170,0.35)';
    c.stroke(p);
  }
  const g = c.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.2, 0, 0, R * 1.05);
  g.addColorStop(0, 'rgba(255,232,180,0.32)');
  g.addColorStop(0.6, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(40,18,6,0.5)');
  c.fillStyle = g;
  c.fillRect(-R - 6, -R - 6, R * 2 + 12, R * 2 + 12);
  c.restore();
  // Danger outside the safe ring: red sap creeping in.
  if (safeR < R - 1) {
    c.save();
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.arc(0, 0, safeR, 0, Math.PI * 2, true);
    c.fillStyle = `rgba(220,40,40,${0.32 + Math.sin(time * 6) * 0.08})`;
    c.fill();
    c.restore();
    c.strokeStyle = '#ff4040';
    c.lineWidth = 4;
    c.setLineDash([14, 10]);
    c.beginPath();
    c.arc(0, 0, safeR, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
}

let forest: HTMLCanvasElement | null = null;
/** The forest floor round the stump. It never changes, so it is painted once. */
function drawForest(c: Ctx): void {
  const R = ARENA_R * 2.6;
  if (!forest) {
    forest = document.createElement('canvas');
    forest.width = forest.height = 1100;
    const g = forest.getContext('2d')!;
    g.scale(550 / R, 550 / R);
    g.translate(R, R);
    g.fillStyle = fillOf(g, 'grass', 0, 0, 330);
    g.fillRect(-R, -R, R * 2, R * 2);
    const rnd = (i: number) => ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1;
    for (let i = 0; i < 26; i++) puff(g, (rnd(i) - 0.5) * 2 * R, (rnd(i + 50) - 0.5) * 2 * R, 60 + rnd(i + 9) * 130, i % 3 ? '#1c2a10' : '#5a4020', 0.4);
    // fallen leaves
    for (let i = 0; i < 210; i++) {
      const a = rnd(i + 200) * 6.283;
      const q = ARENA_R + 24 + rnd(i + 400) * (R - ARENA_R);
      g.save();
      g.translate(Math.cos(a) * q, Math.sin(a) * q);
      g.rotate(rnd(i + 600) * 6.283);
      const l = 13 + rnd(i + 800) * 17;
      shadow(g, 3, 4, l * 0.7, l * 0.36, 0.6);
      solid(g, outline([[-l, 0], [-l * 0.2, -l * 0.42], [l * 0.6, -l * 0.26], [l, 0], [l * 0.6, l * 0.26], [-l * 0.2, l * 0.42]]), fillOf(g, 'leaves', 0, 0, 60, ['#a8662a', '#8a4a1c', '#b8923a', '#6d7a34', '#7a3420'][i % 5]), l * 0.13, 0.25);
      g.strokeStyle = 'rgba(255,230,170,0.4)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(-l * 1.2, 0);
      g.lineTo(l * 0.9, 0);
      g.stroke();
      g.restore();
    }
    for (let i = 0; i < 13; i++) {
      const a = i * 0.5 + 0.2;
      const q = ARENA_R + 70 + rnd(i + 31) * 170;
      boulder(g, Math.cos(a) * q, Math.sin(a) * q, 15 + rnd(i) * 24, 11 + rnd(i) * 17, i);
    }
    for (let i = 0; i < 90; i++) {
      const a = rnd(i + 900) * 6.283;
      const q = ARENA_R + 26 + rnd(i + 950) * 240;
      const x = Math.cos(a) * q;
      const y = Math.sin(a) * q;
      for (let k = -2; k < 3; k++) {
        g.strokeStyle = ['#7d9a3c', '#5c7d2c', '#a0b04c'][(i + k + 3) % 3];
        g.lineWidth = 2;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(x + k * 2, y);
        g.quadraticCurveTo(x + k * 4, y - 12, x + k * 8, y - 19 + Math.abs(k) * 3);
        g.stroke();
      }
    }
  }
  c.drawImage(forest, -R, -R, R * 2, R * 2);
}

export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export function drawScene(c: Ctx, w: number, h: number, v: View, cam: Camera, fx: Fx, meId: number, time: number): void {
  c.save();
  // Grass tufts, fixed to the world so they scroll with the camera.
  c.translate(w / 2, h / 2);
  const sx = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 24 : 0;
  const sy = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 24 : 0;
  c.translate(sx, sy);
  c.scale(cam.scale, cam.scale);
  c.translate(-cam.x, -cam.y);
  drawForest(c);
  drawArena(c, v.safeR, time);

  // Webs and stingers.
  for (const s of v.shots) {
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.a);
    if (s.kind === 'web') {
      c.strokeStyle = 'rgba(255,255,255,.9)';
      c.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(Math.cos(i) * 11, Math.sin(i) * 11);
        c.stroke();
      }
      c.beginPath();
      c.arc(0, 0, 7, 0, Math.PI * 2);
      c.stroke();
    } else {
      c.fillStyle = '#222';
      c.beginPath();
      c.moveTo(9, 0);
      c.lineTo(-7, -3);
      c.lineTo(-7, 3);
      c.fill();
    }
    c.restore();
  }

  // Knocked-out bugs lie on their backs under the others.
  const order = [...v.bugs].sort((a, b) => (a.flags & F_ALIVE) - (b.flags & F_ALIVE));
  for (const b of order) {
    const alive = (b.flags & F_ALIVE) !== 0;
    c.save();
    c.translate(b.x, b.y);
    // Player ring and shadow.
    shadow(c, 4, 7, b.size * 1.35, b.size * 1.05, 0.65);
    if (alive) {
      c.strokeStyle = b.color;
      c.globalAlpha = 0.75;
      c.lineWidth = b.id === meId ? 4 : 2.4;
      c.beginPath();
      c.arc(0, 0, b.size * 1.35, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
    }
    c.save();
    c.rotate(b.face);
    if (!alive) {
      c.globalAlpha = 0.45;
      c.scale(1, -1);
    }
    if (b.flags & F_DASH) {
      for (let i = 1; i <= 4; i++) puff(c, -i * b.size * 0.6, 0, b.size * (0.4 + i * 0.12), '#d8bf98', 0.4 - i * 0.07);
    }
    const phase = (b.flags & F_MOVING) && alive ? time * 18 : 0;
    drawBug(c, b.species, b.size, phase, b.flags & F_BITE ? 1 : 0);
    c.restore();
    if (alive) {
      if (b.flags & F_SHIELD) {
        glow(c, 0, 0, b.size * 2, '#6ac8ff', 0.35);
        const bub = c.createRadialGradient(-b.size * 0.4, -b.size * 0.5, 0, 0, 0, b.size * 1.5);
        bub.addColorStop(0, 'rgba(255,255,255,0.45)');
        bub.addColorStop(0.5, 'rgba(150,220,255,0.08)');
        bub.addColorStop(1, 'rgba(150,220,255,0.55)');
        c.strokeStyle = 'rgba(220,245,255,0.9)';
        c.fillStyle = bub;
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(0, 0, b.size * 1.5, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
      if (b.flags & F_SLOW) {
        c.strokeStyle = 'rgba(255,255,255,.75)';
        c.lineWidth = 1.2;
        for (let i = 0; i < 5; i++) {
          c.beginPath();
          c.moveTo(Math.cos(i * 1.3) * b.size * 1.3, Math.sin(i * 1.3) * b.size * 1.3);
          c.lineTo(Math.cos(i * 1.3 + 2.5) * b.size * 1.3, Math.sin(i * 1.3 + 2.5) * b.size * 1.3);
          c.stroke();
        }
      }
      if (b.flags & F_POISON) {
        for (let i = 0; i < 3; i++) {
          const k = (time * 1.5 + i / 3) % 1;
          ellipse(c, Math.sin(i * 2 + time) * b.size * 0.7, -b.size - k * 20, 3 + k * 2, 3 + k * 2, `rgba(120,230,80,${1 - k})`);
        }
      }
      if (b.flags & F_STUN) {
        for (let i = 0; i < 4; i++) {
          const a = time * 5 + i * 1.57;
          star(c, Math.cos(a) * b.size * 0.8, -b.size * 1.1 + Math.sin(a) * b.size * 0.25, b.size * 0.2, a);
          c.fillStyle = '#ffd85a';
          c.fill();
          c.strokeStyle = '#7a4a08';
          c.lineWidth = 1;
          c.stroke();
        }
      }
      // Name and health bar.
      const bw = Math.max(44, b.size * 2.6);
      const by = -b.size * 1.55 - 12;
      c.fillStyle = 'rgba(0,0,0,.55)';
      c.fillRect(-bw / 2 - 1, by - 1, bw + 2, 8);
      const k = Math.max(0, b.hp / b.maxHp);
      c.fillStyle = k > 0.5 ? '#54d96b' : k > 0.25 ? '#ffd23f' : '#ff5a5a';
      c.fillRect(-bw / 2, by, bw * k, 6);
      c.font = `bold ${b.id === meId ? 15 : 13}px ui-rounded, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(0,0,0,.7)';
      const label = b.id === meId ? 'You' : b.name;
      write(c, label, 0, by - 5, undefined, 'stroke');
      c.fillStyle = b.color;
      write(c, label, 0, by - 5);
    }
    c.restore();
  }

  // Helper ants.
  for (const m of v.minions) {
    c.save();
    c.translate(m.x, m.y);
    c.rotate(m.face);
    shadow(c, 1, 2, 11, 8, 0.6);
    drawBug(c, 'ant', 8, time * 22);
    c.restore();
  }

  // Sparks and numbers.
  for (const p of fx.pops) {
    const a = 1 - p.t / p.max;
    c.globalAlpha = Math.max(0, a);
    if (p.text) {
      c.font = `900 ${p.r}px ui-rounded, system-ui, sans-serif`;
      c.textAlign = 'center';
      c.lineWidth = 4;
      c.strokeStyle = 'rgba(0,0,0,.7)';
      write(c, p.text, p.x, p.y, undefined, 'stroke');
      c.fillStyle = p.color;
      write(c, p.text, p.x, p.y);
    } else {
      ellipse(c, p.x, p.y, p.r * a + 1, p.r * a + 1, p.color);
    }
  }
  c.globalAlpha = 1;
  c.restore();
  finish(c, w, h, 'rgba(255,224,150,0.18)', 0.5);
}
