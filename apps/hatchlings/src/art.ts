// Drawing monsters and eggs on a canvas. Every monster is built from its Look, so no two
// friends' monsters look quite the same.
import type { Element, Look } from './monster';

export interface Pose {
  t: number; // seconds, for the idle bounce and blinking
  stage: 0 | 1 | 2;
  face?: 1 | -1; // 1 faces right
  mood?: 'happy' | 'ok' | 'sad' | 'hungry' | 'tired' | 'sleep' | 'hurt' | 'attack';
  squash?: number; // extra squish, e.g. when jumping
}

const hsl = (h: number, s: number, l: number, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

function blobPath(ctx: CanvasRenderingContext2D, body: number, w: number, h: number): void {
  ctx.beginPath();
  if (body === 0) {
    ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  } else if (body === 1) {
    // pear: narrow top, wide bottom
    ctx.moveTo(0, -h);
    ctx.bezierCurveTo(w * 0.8, -h, w * 1.1, h * 0.2, w, h * 0.55);
    ctx.bezierCurveTo(w * 0.9, h * 1.05, -w * 0.9, h * 1.05, -w, h * 0.55);
    ctx.bezierCurveTo(-w * 1.1, h * 0.2, -w * 0.8, -h, 0, -h);
  } else if (body === 2) {
    ctx.ellipse(0, h * 0.1, w * 1.18, h * 0.85, 0, 0, Math.PI * 2);
  } else {
    const r = w * 0.45;
    ctx.roundRect(-w, -h, w * 2, h * 2, r);
  }
  ctx.closePath();
}

/** Draws a monster standing at (x, y) (its feet), `size` pixels tall when grown. */
export function drawMonster(ctx: CanvasRenderingContext2D, look: Look, element: Element, x: number, y: number, size: number, pose: Pose): void {
  const scale = [0.62, 0.82, 1][pose.stage];
  const s = size * scale;
  const t = pose.t;
  const mood = pose.mood ?? 'ok';
  const sleeping = mood === 'sleep';
  const bounce = sleeping ? Math.sin(t * 1.5) * 0.03 : Math.abs(Math.sin(t * (mood === 'happy' ? 5 : 3))) * 0.06;
  const squash = 1 + (sleeping ? bounce : -bounce * 0.6) + (pose.squash ?? 0);
  const w = s * (look.body === 1 ? 0.36 : 0.42);
  const h = s * (look.body === 1 ? 0.44 : 0.38);
  const hue = look.hue;
  const main = hsl(hue, 65, mood === 'hurt' ? 75 : 58);
  const dark = hsl(hue, 55, 32);
  const light = hsl(hue, 70, 80);

  ctx.save();
  ctx.translate(x, y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 1.1, s * 0.06, 0, 0, Math.PI * 2);
  ctx.fill();
  const hop = sleeping ? 0 : bounce * s * 0.8;
  ctx.translate(0, -h * squash - s * 0.08 - hop);
  ctx.scale((pose.face ?? 1) * (2 - squash), squash);
  ctx.lineWidth = Math.max(2, s * 0.025);
  ctx.strokeStyle = dark;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // tail (behind)
  if (look.tail || element === 'ember' || element === 'zap') {
    ctx.save();
    ctx.fillStyle = main;
    ctx.beginPath();
    const tx = -w * 0.9;
    const ty = h * 0.45;
    const wag = Math.sin(t * 4) * 0.15;
    ctx.rotate(wag);
    if (element === 'zap') {
      ctx.moveTo(tx, ty - s * 0.05);
      ctx.lineTo(tx - s * 0.2, ty - s * 0.12);
      ctx.lineTo(tx - s * 0.15, ty - s * 0.02);
      ctx.lineTo(tx - s * 0.32, ty - s * 0.22);
      ctx.lineTo(tx - s * 0.12, ty + s * 0.06);
      ctx.lineTo(tx, ty + s * 0.05);
    } else if (look.tail === 1) {
      ctx.moveTo(tx, ty - s * 0.06);
      ctx.bezierCurveTo(tx - s * 0.3, ty - s * 0.05, tx - s * 0.3, ty - s * 0.35, tx - s * 0.15, ty - s * 0.3);
      ctx.bezierCurveTo(tx - s * 0.22, ty - s * 0.15, tx - s * 0.12, ty + s * 0.02, tx, ty + s * 0.06);
    } else {
      ctx.moveTo(tx, ty - s * 0.07);
      ctx.quadraticCurveTo(tx - s * 0.25, ty - s * 0.08, tx - s * 0.33, ty - s * 0.22);
      ctx.quadraticCurveTo(tx - s * 0.2, ty + s * 0.05, tx, ty + s * 0.07);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (element === 'ember') {
      const fx = look.tail === 1 ? tx - s * 0.17 : tx - s * 0.33;
      const fy = look.tail === 1 ? ty - s * 0.36 : ty - s * 0.26;
      flame(ctx, fx, fy, s * 0.1, t);
    }
    ctx.restore();
  }

  // wings (grown-ups only, and kids a little)
  if (look.wings && pose.stage > 0) {
    const flap = Math.sin(t * 6) * 0.25;
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * w * 0.3, -h * 0.35);
      ctx.rotate(dir * (0.5 + flap));
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.ellipse(dir * s * 0.18, -s * 0.05, s * 0.2 * (pose.stage === 2 ? 1 : 0.7), s * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // fin for splash
  if (element === 'splash') {
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(-w * 0.35, -h * 0.85);
    ctx.quadraticCurveTo(-w * 0.1, -h * 1.5, w * 0.25, -h * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // top: ears, horns, antennae
  ctx.fillStyle = main;
  const grow = 0.6 + pose.stage * 0.25;
  if (look.top === 0) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * w * 0.45, -h * 0.85, s * 0.06 * grow, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (look.top === 1) {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * w * 0.2, -h * 0.85);
      ctx.lineTo(dir * w * 0.62, -h * 0.85 - s * 0.22 * grow);
      ctx.lineTo(dir * w * 0.8, -h * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (look.top === 2) {
    ctx.fillStyle = hsl(40, 30, 92);
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * w * 0.3, -h * 0.8);
      ctx.quadraticCurveTo(dir * w * 0.75, -h - s * 0.12 * grow, dir * w * 0.85, -h - s * 0.22 * grow);
      ctx.quadraticCurveTo(dir * w * 0.7, -h * 0.85, dir * w * 0.62, -h * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else {
    for (const dir of [-1, 1]) {
      const sway = Math.sin(t * 3 + dir) * s * 0.03;
      ctx.beginPath();
      ctx.moveTo(dir * w * 0.25, -h * 0.85);
      ctx.quadraticCurveTo(dir * w * 0.35, -h - s * 0.15 * grow, dir * w * 0.5 + sway, -h - s * 0.2 * grow);
      ctx.stroke();
      ctx.fillStyle = element === 'zap' ? hsl(50, 100, 60) : light;
      ctx.beginPath();
      ctx.arc(dir * w * 0.5 + sway, -h - s * 0.2 * grow, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // feet
  ctx.fillStyle = dark;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(dir * w * 0.5, h * 0.92, s * 0.1, s * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // body
  ctx.fillStyle = main;
  blobPath(ctx, look.body, w, h);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = light;
  if (look.pattern === 0) {
    ctx.beginPath();
    ctx.ellipse(0, h * 0.45, w * 0.6, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (look.pattern === 1) {
    ctx.fillStyle = hsl(hue, 55, 45);
    const spots = [
      [-0.55, -0.3, 0.13],
      [0.5, -0.45, 0.1],
      [0.6, 0.35, 0.12],
      [-0.4, 0.5, 0.09],
      [0.05, -0.7, 0.07],
    ];
    for (const [sx, sy, sr] of spots) {
      ctx.beginPath();
      ctx.arc(sx * w, sy * h, sr * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = hsl(hue, 55, 45);
    ctx.lineWidth = s * 0.05;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-w * 1.2, -h * 0.55 + i * h * 0.12);
      ctx.quadraticCurveTo(-w * 0.75, -h * 0.4 + i * h * 0.12, -w * 0.55, -h * 0.6 + i * h * 0.12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 1.2, -h * 0.55 + i * h * 0.12);
      ctx.quadraticCurveTo(w * 0.75, -h * 0.4 + i * h * 0.12, w * 0.55, -h * 0.6 + i * h * 0.12);
      ctx.stroke();
    }
  }
  ctx.restore();
  blobPath(ctx, look.body, w, h);
  ctx.stroke();

  // leaf sprout on top for leaf monsters
  if (element === 'leaf') {
    ctx.save();
    ctx.translate(0, -h * 0.95);
    ctx.rotate(Math.sin(t * 2) * 0.15);
    ctx.fillStyle = hsl(110, 60, 42);
    ctx.beginPath();
    ctx.ellipse(s * 0.07, -s * 0.07, s * 0.09, s * 0.04, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -s * 0.06);
    ctx.stroke();
    ctx.restore();
  }

  // arms
  ctx.fillStyle = main;
  const reach = mood === 'attack' ? 0.35 : 0;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(dir * w * (0.95 + (dir > 0 ? reach : 0)), h * 0.15, s * 0.07, s * 0.1, dir * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // face
  const blink = !sleeping && (t % 3.7) < 0.12;
  const eyeY = -h * 0.25;
  const eyeR = s * (look.eyes === 1 ? 0.13 : 0.085) * (1.15 - pose.stage * 0.08);
  const eyeXs = look.eyes === 1 ? [0.12] : look.eyes === 2 ? [-0.18, 0.38] : [-0.3, 0.1, 0.48];
  const eyeYs = look.eyes === 3 ? [0, -0.12, 0] : [0, 0, 0];
  eyeXs.forEach((ex, i) => {
    const cx = ex * w * 1.1;
    const cy = eyeY + eyeYs[i] * h;
    if (sleeping || blink || mood === 'hurt') {
      ctx.strokeStyle = '#2a1f2d';
      ctx.lineWidth = Math.max(2, s * 0.025);
      ctx.beginPath();
      if (mood === 'hurt') {
        ctx.moveTo(cx - eyeR * 0.7, cy - eyeR * 0.5);
        ctx.lineTo(cx + eyeR * 0.7, cy);
        ctx.lineTo(cx - eyeR * 0.7, cy + eyeR * 0.5);
      } else {
        ctx.arc(cx, cy, eyeR * 0.7, 0.15 * Math.PI, 0.85 * Math.PI);
      }
      ctx.stroke();
      return;
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = Math.max(1.5, s * 0.015);
    ctx.stroke();
    ctx.fillStyle = '#2a1f2d';
    ctx.beginPath();
    ctx.arc(cx + eyeR * 0.25, cy + eyeR * 0.1, eyeR * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx + eyeR * 0.4, cy - eyeR * 0.15, eyeR * 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (mood === 'attack') {
      ctx.strokeStyle = '#2a1f2d';
      ctx.lineWidth = Math.max(2, s * 0.025);
      ctx.beginPath();
      ctx.moveTo(cx - eyeR, cy - eyeR * 1.3);
      ctx.lineTo(cx + eyeR, cy - eyeR * 0.8);
      ctx.stroke();
    }
  });

  // blush
  ctx.fillStyle = 'rgba(255,120,140,0.45)';
  for (const bx of [-0.45, 0.7]) {
    ctx.beginPath();
    ctx.ellipse(bx * w, eyeY + h * 0.28, s * 0.05, s * 0.03, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // mouth
  ctx.strokeStyle = '#2a1f2d';
  ctx.lineWidth = Math.max(2, s * 0.022);
  const mx = w * 0.15;
  const my = eyeY + h * 0.38;
  ctx.beginPath();
  if (mood === 'attack' || mood === 'happy') {
    ctx.fillStyle = '#7a2238';
    ctx.moveTo(mx - s * 0.08, my);
    ctx.quadraticCurveTo(mx, my + s * (mood === 'attack' ? 0.14 : 0.1), mx + s * 0.08, my);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (element === 'ember' || look.top === 2) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(mx - s * 0.05, my);
      ctx.lineTo(mx - s * 0.035, my + s * 0.035);
      ctx.lineTo(mx - s * 0.02, my);
      ctx.fill();
    }
  } else if (mood === 'sad' || mood === 'hungry' || mood === 'hurt' || mood === 'tired') {
    ctx.arc(mx, my + s * 0.05, s * 0.05, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
  } else if (sleeping) {
    ctx.arc(mx, my + s * 0.01, s * 0.025, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.arc(mx, my - s * 0.02, s * 0.05, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function flame(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number): void {
  const flick = 1 + Math.sin(t * 12) * 0.12;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'hsl(30,100%,55%)';
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.6 * flick);
  ctx.quadraticCurveTo(r, -r * 0.2, 0, r * 0.6);
  ctx.quadraticCurveTo(-r, -r * 0.2, 0, -r * 1.6 * flick);
  ctx.fill();
  ctx.fillStyle = 'hsl(50,100%,65%)';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.8 * flick);
  ctx.quadraticCurveTo(r * 0.5, 0, 0, r * 0.4);
  ctx.quadraticCurveTo(-r * 0.5, 0, 0, -r * 0.8 * flick);
  ctx.fill();
  ctx.restore();
}

/** An egg standing at (x, y). `crack` 0..1 draws more cracks; `wobble` tilts it. */
export function drawEgg(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, hue: number, element: Element, crack: number, wobble: number): void {
  const w = size * 0.34;
  const h = size * 0.46;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 0, w * 0.9, size * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(wobble);
  ctx.translate(0, -h);
  const egg = () => {
    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.bezierCurveTo(w * 0.75, -h, w, h * 0.1, w, h * 0.3);
    ctx.bezierCurveTo(w, h * 0.85, w * 0.5, h, 0, h);
    ctx.bezierCurveTo(-w * 0.5, h, -w, h * 0.85, -w, h * 0.3);
    ctx.bezierCurveTo(-w, h * 0.1, -w * 0.75, -h, 0, -h);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(-w, -h, w, h);
  g.addColorStop(0, `hsl(${hue},40%,96%)`);
  g.addColorStop(1, `hsl(${hue},45%,82%)`);
  ctx.fillStyle = g;
  egg();
  ctx.fill();
  ctx.save();
  egg();
  ctx.clip();
  ctx.fillStyle = `hsl(${hue},65%,58%)`;
  if (element === 'ember') {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const bx = -w * 0.6 + i * w * 0.6;
      ctx.moveTo(bx - w * 0.25, h * 0.35);
      ctx.quadraticCurveTo(bx, -h * 0.1, bx + w * 0.25, h * 0.35);
      ctx.fill();
    }
  } else if (element === 'leaf') {
    for (const [lx, ly, rot] of [
      [-0.4, -0.3, -0.5],
      [0.35, 0.1, 0.6],
      [-0.2, 0.55, 0.2],
    ]) {
      ctx.beginPath();
      ctx.ellipse(lx * w, ly * h, w * 0.3, w * 0.13, rot, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (element === 'zap') {
    ctx.beginPath();
    ctx.moveTo(-w, -h * 0.05);
    for (let i = 0; i <= 8; i++) ctx.lineTo(-w + (i * w) / 4, -h * 0.05 + (i % 2 ? h * 0.18 : 0));
    ctx.lineTo(w, h * 0.35);
    for (let i = 8; i >= 0; i--) ctx.lineTo(-w + (i * w) / 4, h * 0.25 + (i % 2 ? h * 0.18 : 0));
    ctx.fill();
  } else {
    for (const [bx, by, br] of [
      [-0.35, -0.35, 0.18],
      [0.3, -0.1, 0.24],
      [-0.15, 0.4, 0.2],
      [0.45, 0.55, 0.12],
    ]) {
      ctx.beginPath();
      ctx.arc(bx * w, by * h, br * w, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.lineWidth = Math.max(2, size * 0.02);
  ctx.strokeStyle = `hsl(${hue},35%,40%)`;
  egg();
  ctx.stroke();
  if (crack > 0) {
    ctx.strokeStyle = '#3a2a30';
    ctx.lineWidth = Math.max(2, size * 0.018);
    const cracks = [
      [
        [-0.2, -0.5],
        [-0.05, -0.35],
        [-0.22, -0.2],
        [0, -0.05],
      ],
      [
        [0.5, -0.1],
        [0.3, 0.0],
        [0.42, 0.15],
        [0.2, 0.25],
      ],
      [
        [-0.7, 0.3],
        [-0.45, 0.35],
        [-0.55, 0.5],
        [-0.3, 0.6],
      ],
      [
        [0.0, -0.05],
        [0.15, 0.1],
        [0.0, 0.2],
        [0.2, 0.25],
      ],
    ];
    const n = Math.ceil(crack * cracks.length);
    for (let i = 0; i < n; i++) {
      ctx.beginPath();
      cracks[i].forEach(([cx, cy], j) => (j ? ctx.lineTo(cx * w, cy * h) : ctx.moveTo(cx * w, cy * h)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Sizes a canvas to its box at the device's pixel ratio and returns a context in CSS pixels. */
export function fitCanvas(c: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
  }
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}
