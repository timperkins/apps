// Cartoon sprites for Cookies! Cookies!, drawn with canvas paths: thick dark outlines, round shapes, bright colors.
// Every sprite is drawn standing on (x, y), its foot point on the floor of a box, and `s` tall-ish.
import type { Kind } from './data';

type C = CanvasRenderingContext2D;
export const OUTLINE = '#3b2314';

const CHIPS: [number, number, number][] = [
  [-0.42, -0.25, 0.13],
  [0.1, -0.5, 0.11],
  [0.45, -0.05, 0.12],
  [-0.1, 0.12, 0.1],
  [0.2, 0.48, 0.12],
  [-0.48, 0.38, 0.1],
  [-0.12, -0.12, 0.07],
  [0.55, -0.45, 0.07],
];

function line(c: C, s: number) {
  c.strokeStyle = OUTLINE;
  c.lineWidth = Math.max(1, s * 0.07);
  c.lineJoin = 'round';
  c.lineCap = 'round';
}

function rrect(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

function shadow(c: C, x: number, y: number, w: number) {
  c.fillStyle = 'rgba(60,30,10,.18)';
  c.beginPath();
  c.ellipse(x, y, w, w * 0.4, 0, 0, Math.PI * 2);
  c.fill();
}

/** A round cookie. `flat` squashes it into an ellipse (lying on the floor). */
export function cookie(c: C, x: number, y: number, r: number, flat = 1, rot = 0, lw = 0.12) {
  c.save();
  c.translate(x, y);
  c.scale(1, flat);
  c.rotate(rot);
  c.fillStyle = '#d98f3e';
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f0b562';
  c.beginPath();
  c.arc(-r * 0.08, -r * 0.1, r * 0.82, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#5a3216';
  for (const [cx, cy, cr] of CHIPS) {
    c.beginPath();
    c.ellipse(cx * r, cy * r, cr * r * 1.15, cr * r, cx * 2, 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = OUTLINE;
  c.lineWidth = Math.max(1, r * lw);
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.stroke();
  c.restore();
}

/** The big cartoon hand with its pointer finger out, pointing down (angle 0). Fingertip at (x, y). */
export function pointer(c: C, x: number, y: number, s: number, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  line(c, s * 0.9);
  // sleeve
  c.fillStyle = '#4f8de8';
  rrect(c, -s * 0.36, -s * 1.38, s * 0.72, s * 0.34, s * 0.1);
  c.fill();
  c.stroke();
  // fist
  c.fillStyle = '#ffd2a8';
  rrect(c, -s * 0.33, -s * 1.08, s * 0.66, s * 0.6, s * 0.22);
  c.fill();
  c.stroke();
  // curled fingers
  c.beginPath();
  c.moveTo(-s * 0.02, -s * 0.58);
  c.lineTo(s * 0.3, -s * 0.58);
  c.moveTo(s * 0.04, -s * 0.74);
  c.lineTo(s * 0.3, -s * 0.74);
  c.stroke();
  // thumb
  c.fillStyle = '#ffc596';
  rrect(c, -s * 0.42, -s * 0.9, s * 0.22, s * 0.38, s * 0.11);
  c.fill();
  c.stroke();
  // pointer finger
  c.fillStyle = '#ffd2a8';
  rrect(c, -s * 0.2, -s * 0.66, s * 0.22, s * 0.66, s * 0.11);
  c.fill();
  c.stroke();
  // fingernail
  c.fillStyle = '#ffeede';
  rrect(c, -s * 0.15, -s * 0.2, s * 0.12, s * 0.14, s * 0.05);
  c.fill();
  c.restore();
}

function finger(c: C, x: number, y: number, s: number, t: number, k: number) {
  cookie(c, x, y, s * 0.26, 0.5, 0, 0.16);
  const tap = Math.max(0, Math.sin(t * 7 + k * 1.7));
  const press = tap < 0.15;
  pointer(c, x, y - s * 0.06 - tap * s * 0.22, s * 0.5);
  if (press) {
    line(c, s);
    c.lineWidth = s * 0.05;
    c.beginPath();
    c.moveTo(x - s * 0.34, y - s * 0.1);
    c.lineTo(x - s * 0.44, y - s * 0.16);
    c.moveTo(x + s * 0.34, y - s * 0.1);
    c.lineTo(x + s * 0.44, y - s * 0.16);
    c.stroke();
  }
}

function grandma(c: C, x: number, y: number, s: number, t: number, k: number) {
  const bob = Math.abs(Math.sin(t * 3 + k)) * s * 0.06;
  shadow(c, x, y, s * 0.28);
  c.save();
  c.translate(x, y - bob);
  line(c, s);
  // dress
  c.fillStyle = ['#b06ad6', '#e8638f', '#5f9ee8'][k % 3];
  c.beginPath();
  c.moveTo(-s * 0.28, 0);
  c.quadraticCurveTo(-s * 0.26, -s * 0.5, 0, -s * 0.52);
  c.quadraticCurveTo(s * 0.26, -s * 0.5, s * 0.28, 0);
  c.closePath();
  c.fill();
  c.stroke();
  // apron
  c.fillStyle = '#fff6ea';
  rrect(c, -s * 0.14, -s * 0.36, s * 0.28, s * 0.3, s * 0.06);
  c.fill();
  // head
  c.fillStyle = '#ffd9b8';
  c.beginPath();
  c.arc(0, -s * 0.66, s * 0.18, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // hair + bun
  c.fillStyle = '#e4e4ee';
  c.beginPath();
  c.arc(0, -s * 0.72, s * 0.18, Math.PI * 1.05, Math.PI * 1.95);
  c.closePath();
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(0, -s * 0.9, s * 0.09, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // glasses
  c.lineWidth = s * 0.035;
  c.beginPath();
  c.arc(-s * 0.07, -s * 0.66, s * 0.05, 0, Math.PI * 2);
  c.moveTo(s * 0.12, -s * 0.66);
  c.arc(s * 0.07, -s * 0.66, s * 0.05, 0, Math.PI * 2);
  c.moveTo(-s * 0.02, -s * 0.66);
  c.lineTo(s * 0.02, -s * 0.66);
  c.stroke();
  // smile
  c.beginPath();
  c.arc(0, -s * 0.6, s * 0.05, 0.2, Math.PI - 0.2);
  c.stroke();
  c.restore();
  // cookie she's holding up
  cookie(c, x + s * 0.24, y - bob - s * 0.38, s * 0.11);
}

function cow(c: C, x: number, y: number, s: number, t: number, k: number) {
  const dir = k % 2 ? -1 : 1;
  shadow(c, x, y, s * 0.34);
  c.save();
  c.translate(x, y);
  c.scale(dir, 1);
  line(c, s);
  c.fillStyle = '#fffaf2';
  // legs
  for (const lx of [-0.24, -0.1, 0.1, 0.22]) {
    rrect(c, lx * s - s * 0.04, -s * 0.2, s * 0.08, s * 0.2, s * 0.03);
    c.fill();
    c.stroke();
  }
  // body
  rrect(c, -s * 0.32, -s * 0.5, s * 0.6, s * 0.34, s * 0.14);
  c.fill();
  c.stroke();
  // chocolate-chip spots
  c.fillStyle = '#5a3216';
  for (const [sx, sy, sr] of [[-0.16, -0.38, 0.06], [0.06, -0.3, 0.05], [0.14, -0.42, 0.04], [-0.06, -0.24, 0.035]]) {
    c.beginPath();
    c.arc(sx * s, sy * s, sr * s, 0, Math.PI * 2);
    c.fill();
  }
  // tail
  c.beginPath();
  c.moveTo(-s * 0.32, -s * 0.44);
  c.quadraticCurveTo(-s * 0.44, -s * 0.4 + Math.sin(t * 4 + k) * s * 0.06, -s * 0.42, -s * 0.28);
  c.stroke();
  // head
  const chew = Math.sin(t * 8 + k) * s * 0.015;
  c.fillStyle = '#fffaf2';
  rrect(c, s * 0.18, -s * 0.7, s * 0.26, s * 0.28, s * 0.1);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffb3c1';
  rrect(c, s * 0.22, -s * 0.54 + chew, s * 0.24, s * 0.13, s * 0.06);
  c.fill();
  c.stroke();
  // horns + eye
  c.fillStyle = '#f4d58a';
  c.beginPath();
  c.moveTo(s * 0.22, -s * 0.68);
  c.lineTo(s * 0.18, -s * 0.8);
  c.lineTo(s * 0.28, -s * 0.7);
  c.moveTo(s * 0.36, -s * 0.7);
  c.lineTo(s * 0.42, -s * 0.8);
  c.lineTo(s * 0.42, -s * 0.66);
  c.fill();
  c.stroke();
  c.fillStyle = OUTLINE;
  c.beginPath();
  c.arc(s * 0.36, -s * 0.6, s * 0.025, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function mine(c: C, x: number, y: number, s: number, t: number, k: number) {
  line(c, s);
  // rock mound
  c.fillStyle = '#9b8f86';
  c.beginPath();
  c.moveTo(x - s * 0.4, y);
  c.quadraticCurveTo(x - s * 0.38, y - s * 0.6, x, y - s * 0.62);
  c.quadraticCurveTo(x + s * 0.38, y - s * 0.6, x + s * 0.4, y);
  c.closePath();
  c.fill();
  c.stroke();
  // cookie ore
  c.fillStyle = '#e8a650';
  for (const [ox, oy] of [[-0.24, -0.34], [0.22, -0.42], [0.04, -0.52]]) {
    c.beginPath();
    c.arc(x + ox * s, y + oy * s, s * 0.05, 0, Math.PI * 2);
    c.fill();
  }
  // entrance
  c.fillStyle = '#2b1a10';
  c.beginPath();
  c.moveTo(x - s * 0.16, y);
  c.lineTo(x - s * 0.16, y - s * 0.24);
  c.quadraticCurveTo(x, y - s * 0.38, x + s * 0.16, y - s * 0.24);
  c.lineTo(x + s * 0.16, y);
  c.fill();
  c.fillStyle = '#a36a3a';
  rrect(c, x - s * 0.2, y - s * 0.32, s * 0.06, s * 0.32, s * 0.02);
  c.fill();
  c.stroke();
  rrect(c, x + s * 0.14, y - s * 0.32, s * 0.06, s * 0.32, s * 0.02);
  c.fill();
  c.stroke();
  rrect(c, x - s * 0.22, y - s * 0.36, s * 0.44, s * 0.07, s * 0.02);
  c.fill();
  c.stroke();
  // mine cart rolling in and out
  const cx = x + Math.sin(t * 1.5 + k) * s * 0.22;
  c.fillStyle = '#6f7a86';
  c.beginPath();
  c.moveTo(cx - s * 0.16, y - s * 0.16);
  c.lineTo(cx + s * 0.16, y - s * 0.16);
  c.lineTo(cx + s * 0.12, y - s * 0.04);
  c.lineTo(cx - s * 0.12, y - s * 0.04);
  c.closePath();
  c.fill();
  c.stroke();
  cookie(c, cx - s * 0.05, y - s * 0.2, s * 0.06);
  cookie(c, cx + s * 0.06, y - s * 0.19, s * 0.055);
  c.fillStyle = OUTLINE;
  c.beginPath();
  c.arc(cx - s * 0.08, y - s * 0.03, s * 0.03, 0, Math.PI * 2);
  c.arc(cx + s * 0.08, y - s * 0.03, s * 0.03, 0, Math.PI * 2);
  c.fill();
}

function farm(c: C, x: number, y: number, s: number, t: number, k: number) {
  line(c, s);
  c.fillStyle = '#8a5a35';
  c.beginPath();
  c.ellipse(x, y - s * 0.02, s * 0.38, s * 0.15, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  for (let i = 0; i < 3; i++) {
    const px = x + (i - 1) * s * 0.22;
    const py = y - s * 0.02 + (i === 1 ? -s * 0.04 : s * 0.02);
    const sway = Math.sin(t * 2 + k + i) * s * 0.06;
    c.strokeStyle = '#3b7d2a';
    c.lineWidth = s * 0.05;
    c.beginPath();
    c.moveTo(px, py);
    c.quadraticCurveTo(px, py - s * 0.3, px + sway, py - s * 0.5);
    c.stroke();
    c.fillStyle = '#6cc04a';
    c.beginPath();
    c.ellipse(px - s * 0.07, py - s * 0.2, s * 0.08, s * 0.035, -0.6, 0, Math.PI * 2);
    c.ellipse(px + s * 0.07, py - s * 0.28, s * 0.08, s * 0.035, 0.6, 0, Math.PI * 2);
    c.fill();
    cookie(c, px + sway, py - s * 0.56, s * 0.11);
  }
}

function planet(c: C, x: number, y: number, s: number, t: number, k: number) {
  const hover = Math.sin(t * 1.6 + k) * s * 0.05;
  shadow(c, x, y, s * 0.24);
  const py = y - s * 0.5 + hover;
  // ring behind
  c.strokeStyle = '#ff7ab8';
  c.lineWidth = s * 0.06;
  c.beginPath();
  c.ellipse(x, py, s * 0.42, s * 0.12, -0.3, Math.PI, Math.PI * 2);
  c.stroke();
  cookie(c, x, py, s * 0.27, 1, t * 0.4 + k, 0.1);
  // shading
  c.fillStyle = 'rgba(80,40,120,.18)';
  c.beginPath();
  c.arc(x, py, s * 0.27, -0.6, Math.PI * 0.6);
  c.arc(x - s * 0.06, py - s * 0.04, s * 0.25, Math.PI * 0.6, -0.6, true);
  c.fill();
  // ring in front
  c.strokeStyle = OUTLINE;
  c.lineWidth = s * 0.1;
  c.beginPath();
  c.ellipse(x, py, s * 0.42, s * 0.12, -0.3, 0, Math.PI);
  c.stroke();
  c.strokeStyle = '#ff7ab8';
  c.lineWidth = s * 0.06;
  c.stroke();
  // little moon
  const a = t * 1.2 + k;
  cookie(c, x + Math.cos(a) * s * 0.45, py - s * 0.25 + Math.sin(a) * s * 0.08, s * 0.06);
}

function rocket(c: C, x: number, y: number, s: number, t: number, k: number) {
  const hover = Math.sin(t * 2.4 + k) * s * 0.06;
  shadow(c, x, y, s * 0.18);
  c.save();
  c.translate(x, y - s * 0.16 + hover);
  line(c, s);
  // flame
  const f = 0.8 + Math.sin(t * 30 + k * 3) * 0.2;
  c.fillStyle = '#ffb020';
  c.beginPath();
  c.moveTo(-s * 0.08, -s * 0.06);
  c.quadraticCurveTo(0, s * 0.22 * f, s * 0.08, -s * 0.06);
  c.fill();
  c.fillStyle = '#fff2a0';
  c.beginPath();
  c.moveTo(-s * 0.04, -s * 0.06);
  c.quadraticCurveTo(0, s * 0.12 * f, s * 0.04, -s * 0.06);
  c.fill();
  // fins
  c.fillStyle = '#e8403a';
  c.beginPath();
  c.moveTo(-s * 0.12, -s * 0.3);
  c.lineTo(-s * 0.24, -s * 0.06);
  c.lineTo(-s * 0.1, -s * 0.1);
  c.closePath();
  c.moveTo(s * 0.12, -s * 0.3);
  c.lineTo(s * 0.24, -s * 0.06);
  c.lineTo(s * 0.1, -s * 0.1);
  c.closePath();
  c.fill();
  c.stroke();
  // body
  c.fillStyle = '#f4f6fb';
  c.beginPath();
  c.moveTo(0, -s * 0.84);
  c.quadraticCurveTo(s * 0.2, -s * 0.6, s * 0.13, -s * 0.08);
  c.lineTo(-s * 0.13, -s * 0.08);
  c.quadraticCurveTo(-s * 0.2, -s * 0.6, 0, -s * 0.84);
  c.closePath();
  c.fill();
  c.stroke();
  // nose
  c.fillStyle = '#e8403a';
  c.beginPath();
  c.moveTo(0, -s * 0.84);
  c.quadraticCurveTo(s * 0.12, -s * 0.74, s * 0.15, -s * 0.66);
  c.lineTo(-s * 0.15, -s * 0.66);
  c.quadraticCurveTo(-s * 0.12, -s * 0.74, 0, -s * 0.84);
  c.fill();
  c.stroke();
  c.restore();
  // cookie window
  cookie(c, x, y - s * 0.16 + hover - s * 0.42, s * 0.085);
}

function timeMachine(c: C, x: number, y: number, s: number, t: number, k: number) {
  shadow(c, x, y, s * 0.3);
  line(c, s);
  c.fillStyle = '#7c4fc8';
  rrect(c, x - s * 0.24, y - s * 0.7, s * 0.48, s * 0.7, s * 0.08);
  c.fill();
  c.stroke();
  // swirling portal door
  c.save();
  c.beginPath();
  c.roundRect(x - s * 0.16, y - s * 0.46, s * 0.32, s * 0.42, s * 0.06);
  c.clip();
  c.fillStyle = '#2a1060';
  c.fillRect(x - s * 0.2, y - s * 0.5, s * 0.4, s * 0.5);
  c.strokeStyle = '#7ef0ff';
  c.lineWidth = s * 0.04;
  c.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = i * 0.45 + t * 4 + k;
    const r = i * s * 0.006;
    const px = x + Math.cos(a) * r;
    const py = y - s * 0.25 + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.stroke();
  c.restore();
  line(c, s);
  rrect(c, x - s * 0.16, y - s * 0.46, s * 0.32, s * 0.42, s * 0.06);
  c.stroke();
  // clock on top
  c.fillStyle = '#fff6d8';
  c.beginPath();
  c.arc(x, y - s * 0.72, s * 0.15, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  const h = t * 2 + k;
  c.lineWidth = s * 0.035;
  c.beginPath();
  c.moveTo(x, y - s * 0.72);
  c.lineTo(x + Math.cos(h) * s * 0.1, y - s * 0.72 + Math.sin(h) * s * 0.1);
  c.moveTo(x, y - s * 0.72);
  c.lineTo(x + Math.cos(h / 12) * s * 0.06, y - s * 0.72 + Math.sin(h / 12) * s * 0.06);
  c.stroke();
}

function ai(c: C, x: number, y: number, s: number, t: number, k: number) {
  shadow(c, x, y, s * 0.26);
  line(c, s);
  const bob = Math.sin(t * 2 + k) * s * 0.02;
  // stand
  c.fillStyle = '#8a96a8';
  rrect(c, x - s * 0.16, y - s * 0.08, s * 0.32, s * 0.08, s * 0.03);
  c.fill();
  c.stroke();
  rrect(c, x - s * 0.04, y - s * 0.2, s * 0.08, s * 0.14, s * 0.02);
  c.fill();
  c.stroke();
  // monitor head
  c.fillStyle = '#d6dde8';
  rrect(c, x - s * 0.3, y - s * 0.66 + bob, s * 0.6, s * 0.46, s * 0.1);
  c.fill();
  c.stroke();
  c.fillStyle = '#16323a';
  rrect(c, x - s * 0.23, y - s * 0.59 + bob, s * 0.46, s * 0.32, s * 0.06);
  c.fill();
  // cookie eyes that blink
  const blink = (t * 0.7 + k * 0.37) % 3 < 0.12;
  if (blink) {
    c.strokeStyle = '#6ff0d0';
    c.lineWidth = s * 0.03;
    c.beginPath();
    c.moveTo(x - s * 0.15, y - s * 0.46 + bob);
    c.lineTo(x - s * 0.05, y - s * 0.46 + bob);
    c.moveTo(x + s * 0.05, y - s * 0.46 + bob);
    c.lineTo(x + s * 0.15, y - s * 0.46 + bob);
    c.stroke();
  } else {
    cookie(c, x - s * 0.1, y - s * 0.46 + bob, s * 0.055, 1, 0, 0.08);
    cookie(c, x + s * 0.1, y - s * 0.46 + bob, s * 0.055, 1, 0, 0.08);
  }
  c.strokeStyle = '#6ff0d0';
  c.lineWidth = s * 0.03;
  c.beginPath();
  c.arc(x, y - s * 0.38 + bob, s * 0.06, 0.3, Math.PI - 0.3);
  c.stroke();
  // antenna
  line(c, s);
  c.beginPath();
  c.moveTo(x, y - s * 0.66 + bob);
  c.lineTo(x, y - s * 0.8 + bob);
  c.stroke();
  const glow = 0.5 + Math.sin(t * 5 + k) * 0.5;
  c.fillStyle = `rgb(255,${Math.round(120 + glow * 100)},${Math.round(60 + glow * 40)})`;
  c.beginPath();
  c.arc(x, y - s * 0.83 + bob, s * 0.05, 0, Math.PI * 2);
  c.fill();
  c.stroke();
}

export const SPRITES: Record<Kind, (c: C, x: number, y: number, s: number, t: number, k: number) => void> = {
  finger,
  grandma,
  cow,
  mine,
  farm,
  planet,
  rocket,
  time: timeMachine,
  ai,
};

/** Icons for the shop: a producer, or the two extra upgrade lines (cursor, recipe). Centered in a w×w square. */
export function icon(c: C, line: string, w: number, t = 0) {
  const s = w * 0.86;
  if (line === 'cursor') {
    cookie(c, w * 0.5, w * 0.72, w * 0.24, 0.55);
    pointer(c, w * 0.52, w * 0.66, w * 0.5, -0.15);
    return;
  }
  if (line === 'recipe') {
    c.save();
    c.translate(w / 2, w / 2);
    c.rotate(-0.12);
    c.strokeStyle = OUTLINE;
    c.lineWidth = w * 0.05;
    c.lineJoin = 'round';
    c.fillStyle = '#fff3d6';
    c.beginPath();
    c.roundRect(-w * 0.3, -w * 0.36, w * 0.6, w * 0.72, w * 0.06);
    c.fill();
    c.stroke();
    c.fillStyle = '#e8403a';
    c.fillRect(-w * 0.3, -w * 0.36, w * 0.08, w * 0.72);
    c.strokeStyle = '#b89870';
    c.lineWidth = w * 0.03;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      c.moveTo(-w * 0.14, -w * 0.16 + i * w * 0.12);
      c.lineTo(w * 0.2, -w * 0.16 + i * w * 0.12);
    }
    c.stroke();
    c.restore();
    cookie(c, w * 0.62, w * 0.24, w * 0.12);
    return;
  }
  const off: Partial<Record<Kind, number>> = { planet: 0.08, rocket: 0.02, time: 0.06 };
  SPRITES[line as Kind](c, w / 2, w * (0.9 - (off[line as Kind] ?? 0)), s, t, 0);
}
