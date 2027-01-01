// Drawing: the bugs (top-down, made of shapes so they look the same on every phone), the
// tree-stump arena and the hit effects.
import type { SpeciesId } from './bugs';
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

function legs(c: Ctx, s: number, pairs: number[], len: number, phase: number, color: string, bend = 0.5): void {
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.5, s * 0.09);
  c.lineCap = 'round';
  pairs.forEach((px, i) => {
    for (const side of [-1, 1]) {
      const wig = Math.sin(phase + i * 2.1 + (side > 0 ? Math.PI : 0)) * 0.35;
      const a = side * (Math.PI / 2 + (i - (pairs.length - 1) / 2) * -0.55 + wig);
      const kx = px * s + Math.cos(a) * len * s * 0.55;
      const ky = Math.sin(a) * len * s * 0.55;
      const fx = kx + Math.cos(a - side * bend) * len * s * 0.5;
      const fy = ky + Math.sin(a - side * bend) * len * s * 0.5;
      c.beginPath();
      c.moveTo(px * s, 0);
      c.lineTo(kx, ky);
      c.lineTo(fx, fy);
      c.stroke();
    }
  });
}

function eyes(c: Ctx, x: number, s: number, gap: number, r: number): void {
  for (const side of [-1, 1]) {
    ellipse(c, x, side * gap * s, r * s, r * s, '#fff');
    ellipse(c, x + r * s * 0.35, side * gap * s, r * s * 0.55, r * s * 0.55, '#111');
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
      legs(c, s, [-0.1, 0.05, 0.2], 1.1, phase, '#3a1408');
      ellipse(c, -0.75 * s, 0, 0.55 * s, 0.45 * s, '#8a2a14');
      ellipse(c, -0.05 * s, 0, 0.32 * s, 0.26 * s, '#9a3418');
      ellipse(c, 0.55 * s, 0, 0.4 * s, 0.38 * s, '#a63c1c');
      ellipse(c, -0.85 * s, -0.15 * s, 0.2 * s, 0.1 * s, 'rgba(255,255,255,.25)');
      jaws(c, 0.85 * s, s * 0.6, bite, '#3a1408');
      antennae(c, 0.75 * s, s, phase, '#3a1408');
      eyes(c, 0.62 * s, s, 0.22, 0.12);
      break;
    }
    case 'beetle': {
      legs(c, s, [-0.3, 0, 0.3], 0.95, phase, '#1c1c2e');
      ellipse(c, -0.1 * s, 0, 0.82 * s, 0.68 * s, '#2b3f8f');
      c.strokeStyle = '#18224f';
      c.lineWidth = s * 0.06;
      c.beginPath();
      c.moveTo(-0.9 * s, 0);
      c.lineTo(0.45 * s, 0);
      c.stroke();
      ellipse(c, -0.3 * s, -0.32 * s, 0.35 * s, 0.12 * s, 'rgba(160,190,255,.45)');
      ellipse(c, 0.72 * s, 0, 0.32 * s, 0.34 * s, '#1f2d66');
      // The horn.
      c.fillStyle = '#d8c9a3';
      c.beginPath();
      c.moveTo(0.85 * s, -0.13 * s);
      c.quadraticCurveTo((1.45 + bite * 0.2) * s, -0.05 * s, (1.55 + bite * 0.25) * s, -0.45 * s);
      c.quadraticCurveTo((1.4 + bite * 0.2) * s, 0.15 * s, 0.85 * s, 0.13 * s);
      c.fill();
      eyes(c, 0.82 * s, s, 0.22, 0.09);
      break;
    }
    case 'ladybug': {
      legs(c, s, [-0.2, 0.05, 0.3], 0.85, phase, '#111');
      ellipse(c, 0, 0, 0.85 * s, 0.8 * s, '#e3262b', '#7a0d10');
      c.strokeStyle = '#111';
      c.lineWidth = s * 0.06;
      c.beginPath();
      c.moveTo(-0.85 * s, 0);
      c.lineTo(0.45 * s, 0);
      c.stroke();
      for (const [x, y] of [[-0.45, -0.4], [-0.45, 0.4], [0.05, -0.5], [0.05, 0.5], [-0.15, -0.15], [-0.15, 0.15]] as const) ellipse(c, x * s, y * s, 0.14 * s, 0.14 * s, '#111');
      ellipse(c, -0.2 * s, -0.3 * s, 0.25 * s, 0.1 * s, 'rgba(255,255,255,.35)');
      ellipse(c, 0.72 * s, 0, 0.3 * s, 0.4 * s, '#111');
      ellipse(c, 0.82 * s, -0.22 * s, 0.09 * s, 0.09 * s, '#fff');
      ellipse(c, 0.82 * s, 0.22 * s, 0.09 * s, 0.09 * s, '#fff');
      jaws(c, 0.95 * s, s * 0.4, bite, '#111');
      break;
    }
    case 'spider': {
      legs(c, s, [-0.15, 0.05, 0.25, 0.45], 1.5, phase * 1.1, '#2a1b33', 0.9);
      ellipse(c, -0.5 * s, 0, 0.62 * s, 0.55 * s, '#3c2350');
      ellipse(c, -0.55 * s, 0, 0.25 * s, 0.12 * s, '#d94a8c');
      ellipse(c, -0.75 * s, 0, 0.12 * s, 0.2 * s, '#d94a8c');
      ellipse(c, 0.35 * s, 0, 0.42 * s, 0.38 * s, '#2a1838');
      for (const [x, y, r] of [[0.6, -0.12, 0.08], [0.6, 0.12, 0.08], [0.5, -0.24, 0.06], [0.5, 0.24, 0.06]] as const) ellipse(c, x * s, y * s, r * s, r * s, '#ff4d6d');
      jaws(c, 0.75 * s, s * 0.35, bite, '#c9b8d6');
      break;
    }
    case 'scorpion': {
      legs(c, s, [-0.3, -0.1, 0.1, 0.3], 0.9, phase, '#6b4512');
      // Tail curls back over the body; it straightens forward when stinging.
      const strike = bite;
      c.strokeStyle = '#b07a22';
      c.lineCap = 'round';
      c.lineWidth = s * 0.28;
      c.beginPath();
      c.moveTo(-0.5 * s, 0);
      c.quadraticCurveTo((-1.5 + strike * 0.4) * s, 0, (-1.1 + strike * 2.4) * s, -0.15 * s * (1 - strike));
      c.quadraticCurveTo((-0.7 + strike * 2.9) * s, -0.3 * s * (1 - strike), (-0.3 + strike * 2.4) * s, -0.05 * s);
      c.stroke();
      ellipse(c, (-0.25 + strike * 2.4) * s, -0.05 * s, 0.16 * s, 0.12 * s, '#3b2a10');
      ellipse(c, 0, 0, 0.75 * s, 0.48 * s, '#c48a2c', '#7a5212');
      for (const x of [-0.4, -0.1, 0.2]) {
        c.strokeStyle = '#7a5212';
        c.lineWidth = s * 0.05;
        c.beginPath();
        c.moveTo(x * s, -0.42 * s);
        c.lineTo(x * s, 0.42 * s);
        c.stroke();
      }
      // Pincers.
      for (const side of [-1, 1]) {
        c.strokeStyle = '#b07a22';
        c.lineWidth = s * 0.16;
        c.beginPath();
        c.moveTo(0.55 * s, side * 0.3 * s);
        c.lineTo(1.0 * s, side * 0.6 * s);
        c.stroke();
        ellipse(c, 1.2 * s, side * 0.55 * s, 0.25 * s, 0.17 * s, '#c48a2c', '#7a5212');
      }
      eyes(c, 0.62 * s, s, 0.12, 0.07);
      break;
    }
    case 'bee': {
      // Wings flutter all the time.
      const flap = Math.sin(phase * 3) * 0.25;
      c.globalAlpha = 0.55;
      for (const side of [-1, 1]) {
        c.save();
        c.rotate(side * (1.25 + flap));
        ellipse(c, 0.6 * s, 0, 0.6 * s, 0.28 * s, '#e8f6ff', '#9cc');
        c.restore();
      }
      c.globalAlpha = 1;
      legs(c, s, [-0.1, 0.1, 0.3], 0.6, phase, '#222');
      ellipse(c, -0.15 * s, 0, 0.8 * s, 0.6 * s, '#ffc928', '#7a5a00');
      c.save();
      c.beginPath();
      c.ellipse(-0.15 * s, 0, 0.8 * s, 0.6 * s, 0, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = '#222';
      for (const x of [-0.65, -0.25, 0.15]) c.fillRect(x * s, -s, 0.2 * s, 2 * s);
      c.restore();
      c.fillStyle = '#222';
      c.beginPath();
      c.moveTo(-0.9 * s, -0.1 * s);
      c.lineTo(-1.25 * s, 0);
      c.lineTo(-0.9 * s, 0.1 * s);
      c.fill();
      ellipse(c, 0.7 * s, 0, 0.32 * s, 0.34 * s, '#222');
      antennae(c, 0.85 * s, s * 0.8, phase, '#222');
      eyes(c, 0.78 * s, s, 0.18, 0.1);
      break;
    }
  }
}

function jaws(c: Ctx, x: number, len: number, open: number, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = Math.max(2, len * 0.2);
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    const a = side * (0.35 + open * 0.6);
    c.beginPath();
    c.moveTo(x, side * len * 0.2);
    c.quadraticCurveTo(x + Math.cos(a) * len * 0.6, side * len * 0.5, x + len * 0.55, side * len * 0.15 * (1 - open) + side * open * len * 0.5);
    c.stroke();
  }
}

function antennae(c: Ctx, x: number, s: number, phase: number, color: string): void {
  c.strokeStyle = color;
  c.lineWidth = Math.max(1.2, s * 0.06);
  for (const side of [-1, 1]) {
    const w = Math.sin(phase * 0.7 + side) * 0.1;
    c.beginPath();
    c.moveTo(x, side * 0.12 * s);
    c.quadraticCurveTo(x + 0.4 * s, side * (0.25 + w) * s, x + 0.65 * s, side * (0.55 + w) * s);
    c.stroke();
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
  // Stump edge.
  ellipse(c, 0, 8, R + 14, R + 14, '#4a2c14');
  ellipse(c, 0, 0, R + 10, R + 10, '#6b4220');
  const g = c.createRadialGradient(0, 0, 10, 0, 0, R);
  g.addColorStop(0, '#e9c48a');
  g.addColorStop(1, '#c9975a');
  ellipse(c, 0, 0, R, R, g as unknown as string);
  c.strokeStyle = 'rgba(120,70,30,.35)';
  c.lineWidth = 3;
  for (let r = 40; r < R; r += 42) {
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  }
  c.strokeStyle = 'rgba(90,50,20,.5)';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(30, -10);
  c.lineTo(120, -60);
  c.lineTo(160, -50);
  c.moveTo(-60, 80);
  c.lineTo(-170, 150);
  c.stroke();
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

export interface Camera {
  x: number;
  y: number;
  scale: number;
}

export function drawScene(c: Ctx, w: number, h: number, v: View, cam: Camera, fx: Fx, meId: number, time: number): void {
  c.save();
  c.fillStyle = '#2f6b2a';
  c.fillRect(0, 0, w, h);
  // Grass tufts, fixed to the world so they scroll with the camera.
  c.translate(w / 2, h / 2);
  const sx = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 24 : 0;
  const sy = fx.shake > 0 ? (Math.random() - 0.5) * fx.shake * 24 : 0;
  c.translate(sx, sy);
  c.scale(cam.scale, cam.scale);
  c.translate(-cam.x, -cam.y);
  c.fillStyle = '#3d8a35';
  for (let i = 0; i < 70; i++) {
    const a = i * 2.4;
    const r = ARENA_R + 40 + ((i * 53) % 260);
    ellipse(c, Math.cos(a) * r, Math.sin(a) * r, 10, 5, '#3d8a35');
  }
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
    ellipse(c, 0, 4, b.size * 1.15, b.size * 1.0, 'rgba(0,0,0,.25)');
    if (alive) {
      c.strokeStyle = b.color;
      c.lineWidth = b.id === meId ? 5 : 3;
      c.beginPath();
      c.arc(0, 0, b.size * 1.35, 0, Math.PI * 2);
      c.stroke();
    }
    c.save();
    c.rotate(b.face);
    if (!alive) {
      c.globalAlpha = 0.45;
      c.scale(1, -1);
    }
    if (b.flags & F_DASH) {
      c.fillStyle = 'rgba(255,255,255,.35)';
      for (let i = 1; i <= 3; i++) ellipse(c, -i * b.size * 0.6, 0, b.size * 0.5, b.size * 0.25, 'rgba(255,255,255,.25)');
    }
    const phase = (b.flags & F_MOVING) && alive ? time * 18 : 0;
    drawBug(c, b.species, b.size, phase, b.flags & F_BITE ? 1 : 0);
    c.restore();
    if (alive) {
      if (b.flags & F_SHIELD) {
        c.strokeStyle = 'rgba(150,230,255,.9)';
        c.fillStyle = 'rgba(150,230,255,.25)';
        c.lineWidth = 3;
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
        c.font = `${Math.round(b.size * 0.8)}px system-ui`;
        c.textAlign = 'center';
        c.fillText('💫', 0, -b.size * 1.4);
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
      c.strokeText(label, 0, by - 5);
      c.fillStyle = b.color;
      c.fillText(label, 0, by - 5);
    }
    c.restore();
  }

  // Helper ants.
  for (const m of v.minions) {
    c.save();
    c.translate(m.x, m.y);
    c.rotate(m.face);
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
      c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, p.y);
    } else {
      ellipse(c, p.x, p.y, p.r * a + 1, p.r * a + 1, p.color);
    }
  }
  c.globalAlpha = 1;
  c.restore();
}
