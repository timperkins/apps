// Sweetotron drawing: candies, machines, workers. All drawn in code (original art).
import type { LineId } from './data';

const INK = '#3a1d3a';
const GUM_COLORS = ['#ff4f7a', '#52d46a', '#ffcc33', '#5aa9ff', '#ff8a3d', '#b46cff'];

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/** One candy centred on (x, y), about r wide each way. `seed` picks colours and spin. */
export function drawCandy(c: CanvasRenderingContext2D, kind: LineId, x: number, y: number, r: number, seed = 0, t = 0) {
  c.save();
  c.translate(x, y);
  c.lineWidth = Math.max(1, r * 0.12);
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  switch (kind) {
    case 'gumdrop': {
      const col = GUM_COLORS[Math.abs(seed) % GUM_COLORS.length];
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-r, r * 0.7);
      c.bezierCurveTo(-r, -r * 0.9, r, -r * 0.9, r, r * 0.7);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 6; i++) {
        const a = seed * 1.7 + i * 2.1;
        c.fillRect(Math.cos(a) * r * 0.55 - r * 0.06, Math.sin(a) * r * 0.35 + r * 0.05 - r * 0.06, r * 0.12, r * 0.12);
      }
      c.beginPath();
      c.ellipse(-r * 0.35, -r * 0.2, r * 0.18, r * 0.28, -0.5, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'lolly': {
      c.fillStyle = '#fff';
      rr(c, -r * 0.1, 0, r * 0.2, r * 1.2, r * 0.1);
      c.fill();
      c.stroke();
      c.translate(0, -r * 0.2);
      c.rotate(seed + t * 2);
      c.fillStyle = seed % 2 ? '#ff6fb5' : '#6fd0ff';
      c.beginPath();
      c.arc(0, 0, r * 0.8, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.strokeStyle = '#fff';
      c.lineWidth = r * 0.16;
      c.beginPath();
      for (let a = 0; a < Math.PI * 5; a += 0.2) {
        const rad = (a / (Math.PI * 5)) * r * 0.62;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (a === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
      break;
    }
    case 'cane': {
      c.rotate(-0.25 + (seed % 3) * 0.1);
      const path = () => {
        c.beginPath();
        c.moveTo(-r * 0.25, r * 1.0);
        c.lineTo(-r * 0.25, -r * 0.3);
        c.arc(r * 0.2, -r * 0.3, r * 0.45, Math.PI, 0);
        c.lineTo(r * 0.65, -r * 0.05);
      };
      path();
      c.lineWidth = r * 0.5;
      c.stroke();
      path();
      c.strokeStyle = '#fff';
      c.lineWidth = r * 0.32;
      c.stroke();
      path();
      c.strokeStyle = '#e8303a';
      c.setLineDash([r * 0.18, r * 0.18]);
      c.lineCap = 'butt';
      c.stroke();
      c.setLineDash([]);
      break;
    }
    case 'choc': {
      c.rotate((seed % 5) * 0.06 - 0.12);
      const w = r * 1.8, h = r * 1.1;
      c.fillStyle = '#7a4520';
      rr(c, -w / 2, -h / 2, w, h, r * 0.15);
      c.fill();
      c.stroke();
      c.strokeStyle = '#5a3014';
      c.lineWidth = r * 0.08;
      for (let i = 1; i < 3; i++) {
        c.beginPath();
        c.moveTo(-w / 2 + (w / 3) * i, -h / 2 + 2);
        c.lineTo(-w / 2 + (w / 3) * i, h / 2 - 2);
        c.stroke();
      }
      c.beginPath();
      c.moveTo(-w / 2 + 2, 0);
      c.lineTo(w / 2 - 2, 0);
      c.stroke();
      // the wrapper on one end
      c.fillStyle = seed % 2 ? '#e8303a' : '#2f7de0';
      c.strokeStyle = INK;
      c.lineWidth = Math.max(1, r * 0.12);
      rr(c, w * 0.1, -h / 2 - r * 0.08, w * 0.42, h + r * 0.16, r * 0.1);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffd23a';
      c.fillRect(w * 0.22, -h * 0.18, w * 0.18, h * 0.36);
      break;
    }
    case 'swirl': {
      c.rotate(seed * 0.7 + t * 3);
      const cols = ['#ff4f5a', '#ff9a2a', '#ffe23a', '#52d46a', '#4fa8ff', '#a66bff'];
      for (let i = 0; i < 6; i++) {
        c.fillStyle = cols[i];
        c.beginPath();
        c.moveTo(0, 0);
        c.arc(0, 0, r * 0.85, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
        c.closePath();
        c.fill();
      }
      c.beginPath();
      c.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      break;
    }
    case 'gob': {
      const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 0.9);
      g.addColorStop(0, '#9a7bff');
      g.addColorStop(0.6, '#3a2390');
      g.addColorStop(1, '#170b40');
      c.shadowColor = '#b49aff';
      c.shadowBlur = r * 0.8;
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      c.fill();
      c.shadowBlur = 0;
      c.stroke();
      c.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const a = seed * 2.3 + i * 1.9 + t;
        const d = r * (0.25 + ((i * 37) % 10) / 20);
        const s = r * (0.06 + (i % 2) * 0.05) * (0.7 + 0.3 * Math.sin(t * 5 + i));
        c.fillRect(Math.cos(a) * d - s / 2, Math.sin(a) * d - s / 2, s, s);
      }
      c.strokeStyle = 'rgba(255,220,120,.85)';
      c.lineWidth = r * 0.1;
      c.beginPath();
      c.ellipse(0, 0, r * 1.15, r * 0.3, -0.35, 0, Math.PI * 2);
      c.stroke();
      break;
    }
    case 'cotton': {
      c.fillStyle = '#fff6e0';
      c.beginPath();
      c.moveTo(-r * 0.22, r * 0.2);
      c.lineTo(r * 0.22, r * 0.2);
      c.lineTo(0, r * 1.15);
      c.closePath();
      c.fill();
      c.stroke();
      const puffs = [[-0.5, 0.05, 0.42], [0.5, 0.05, 0.42], [0, -0.05, 0.55], [-0.28, -0.42, 0.42], [0.3, -0.42, 0.42]];
      for (const [px, py, pr] of puffs) {
        c.beginPath();
        c.arc(px * r, py * r, pr * r, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = seed % 2 ? '#ffb3dc' : '#a9dcff';
      for (const [px, py, pr] of puffs) {
        c.beginPath();
        c.arc(px * r, py * r, pr * r, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
    case 'jelly': {
      const wob = 1 + Math.sin(t * 7 + seed) * 0.08;
      c.scale(wob, 2 - wob);
      c.fillStyle = ['#5fe08a', '#ff7a7a', '#ffc83a'][Math.abs(seed) % 3];
      // a wavy jelly body with a head, two spikes and an eye
      c.beginPath();
      c.moveTo(-r, r * 0.55);
      c.quadraticCurveTo(-r * 0.8, -r * 0.2, -r * 0.3, r * 0.1);
      c.quadraticCurveTo(0, r * 0.25, r * 0.1, -r * 0.35);
      c.quadraticCurveTo(r * 0.2, -r * 0.95, r * 0.75, -r * 0.7);
      c.quadraticCurveTo(r * 1.15, -r * 0.45, r * 0.7, -r * 0.2);
      c.quadraticCurveTo(r * 0.8, r * 0.75, 0, r * 0.75);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,.6)';
      c.fillRect(-r * 0.5, r * 0.3, r * 0.5, r * 0.12);
      c.fillStyle = INK;
      c.beginPath();
      c.arc(r * 0.6, -r * 0.5, r * 0.1, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'comet': {
      c.rotate(-0.5);
      c.fillStyle = 'rgba(120,220,255,.75)';
      c.beginPath();
      c.moveTo(-r * 1.2, 0);
      c.lineTo(r * 0.2, -r * 0.6);
      c.lineTo(r * 0.2, r * 0.6);
      c.closePath();
      c.fill();
      c.fillStyle = '#fff3a0';
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + t * 2;
        const d = r * (i % 2 ? 0.38 : 0.8);
        c.lineTo(r * 0.35 + Math.cos(a) * d, Math.sin(a) * d);
      }
      c.closePath();
      c.fill();
      c.stroke();
      break;
    }
  }
  c.restore();
}

const MACHINE_COLORS: Record<LineId, [string, string]> = {
  gumdrop: ['#ff7aa8', '#c23a6a'],
  lolly: ['#6fc8ff', '#2a7ab8'],
  cane: ['#ff6b5a', '#b8322a'],
  choc: ['#a8683a', '#6a3a18'],
  swirl: ['#b48cff', '#6a3ac8'],
  gob: ['#4a3aa0', '#20145a'],
  cotton: ['#8fd8f5', '#4a94bd'],
  jelly: ['#58c878', '#2a7a48'],
  comet: ['#5a78e8', '#26388f'],
};

/** A candy machine: a body with a hopper, a window, a chute and a crank on its side. */
export function drawMachine(
  c: CanvasRenderingContext2D, kind: LineId, x: number, y: number, w: number, h: number, t: number, bounce: number, crankA: number, running: boolean,
) {
  const [body, dark] = MACHINE_COLORS[kind];
  const sq = 1 + bounce * 0.08;
  c.save();
  c.translate(x + w / 2, y + h);
  c.scale(1 / sq, sq);
  c.lineWidth = Math.max(1.5, h * 0.035);
  c.strokeStyle = INK;
  c.lineJoin = 'round';
  // legs
  c.fillStyle = '#5a5060';
  c.fillRect(-w * 0.36, -h * 0.12, w * 0.12, h * 0.12);
  c.fillRect(w * 0.18, -h * 0.12, w * 0.12, h * 0.12);
  // hopper
  c.fillStyle = '#e8e2f0';
  c.beginPath();
  c.moveTo(-w * 0.34, -h * 0.98);
  c.lineTo(w * 0.24, -h * 0.98);
  c.lineTo(w * 0.1, -h * 0.78);
  c.lineTo(-w * 0.2, -h * 0.78);
  c.closePath();
  c.fill();
  c.stroke();
  // body
  c.fillStyle = body;
  rr(c, -w * 0.42, -h * 0.8, w * 0.74, h * 0.7, h * 0.08);
  c.fill();
  c.stroke();
  c.fillStyle = dark;
  rr(c, -w * 0.42, -h * 0.26, w * 0.74, h * 0.16, h * 0.05);
  c.fill();
  // window with a candy inside
  c.fillStyle = '#fffbe8';
  c.beginPath();
  c.arc(-w * 0.05, -h * 0.52, h * 0.17, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  drawCandy(c, kind, -w * 0.05, -h * 0.52, h * 0.1, 1, running ? t : 0);
  // lights
  for (let i = 0; i < 3; i++) {
    const on = running && Math.floor(t * 4 + i) % 3 === 0;
    c.fillStyle = on ? ['#ffe23a', '#52ff7a', '#ff5a5a'][i] : '#4a3a4a';
    c.beginPath();
    c.arc(-w * 0.3 + i * w * 0.1, -h * 0.71, h * 0.035, 0, Math.PI * 2);
    c.fill();
  }
  // chute to the belt
  c.fillStyle = '#c9c2d4';
  c.beginPath();
  c.moveTo(w * 0.3, -h * 0.5);
  c.lineTo(w * 0.5, -h * 0.4);
  c.lineTo(w * 0.5, -h * 0.22);
  c.lineTo(w * 0.3, -h * 0.28);
  c.closePath();
  c.fill();
  c.stroke();
  // crank on the side
  c.save();
  c.translate(-w * 0.42, -h * 0.5);
  c.fillStyle = '#ffd23a';
  c.beginPath();
  c.arc(0, 0, h * 0.08, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.rotate(crankA);
  c.lineWidth = h * 0.05;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -h * 0.2);
  c.stroke();
  c.fillStyle = '#e8303a';
  c.beginPath();
  c.arc(0, -h * 0.2, h * 0.055, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = Math.max(1.5, h * 0.03);
  c.stroke();
  c.restore();
  c.restore();
}

/** A crank gnome: pointy hat, beard, little legs. `step` animates the walk. */
export function drawGnome(c: CanvasRenderingContext2D, x: number, y: number, s: number, step: number, face: number, hat: string) {
  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.lineWidth = Math.max(1, s * 0.08);
  c.strokeStyle = INK;
  const lift = Math.abs(Math.sin(step)) * s * 0.1;
  c.fillStyle = '#4a3a2a';
  c.fillRect(-s * 0.25, -s * 0.2 - (Math.sin(step) > 0 ? lift : 0), s * 0.18, s * 0.2);
  c.fillRect(s * 0.07, -s * 0.2 - (Math.sin(step) < 0 ? lift : 0), s * 0.18, s * 0.2);
  c.fillStyle = '#3f7ad8';
  rr(c, -s * 0.32, -s * 0.62, s * 0.64, s * 0.45, s * 0.12);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffd2a8';
  c.beginPath();
  c.arc(0, -s * 0.75, s * 0.22, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#fff';
  c.beginPath();
  c.moveTo(-s * 0.2, -s * 0.72);
  c.quadraticCurveTo(0, -s * 0.25, s * 0.2, -s * 0.72);
  c.fill();
  c.stroke();
  c.fillStyle = hat;
  c.beginPath();
  c.moveTo(-s * 0.26, -s * 0.85);
  c.lineTo(s * 0.04, -s * 1.45);
  c.lineTo(s * 0.26, -s * 0.85);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = INK;
  c.beginPath();
  c.arc(s * 0.08, -s * 0.8, s * 0.035, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** A taste tester: tall white chef hat and a spoon. */
export function drawTester(c: CanvasRenderingContext2D, x: number, y: number, s: number, step: number, face: number) {
  c.save();
  c.translate(x, y);
  c.scale(face, 1);
  c.lineWidth = Math.max(1, s * 0.08);
  c.strokeStyle = INK;
  const lift = Math.abs(Math.sin(step)) * s * 0.1;
  c.fillStyle = '#2a2a3a';
  c.fillRect(-s * 0.22, -s * 0.3 - (Math.sin(step) > 0 ? lift : 0), s * 0.16, s * 0.3);
  c.fillRect(s * 0.06, -s * 0.3 - (Math.sin(step) < 0 ? lift : 0), s * 0.16, s * 0.3);
  c.fillStyle = '#fff';
  rr(c, -s * 0.3, -s * 0.85, s * 0.6, s * 0.58, s * 0.12);
  c.fill();
  c.stroke();
  c.fillStyle = '#ff6fb5';
  c.fillRect(-s * 0.3, -s * 0.5, s * 0.6, s * 0.08);
  c.fillStyle = '#c98a5a';
  c.beginPath();
  c.arc(0, -s * 1.02, s * 0.2, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#fff';
  rr(c, -s * 0.2, -s * 1.5, s * 0.4, s * 0.32, s * 0.05);
  c.fill();
  c.stroke();
  c.beginPath();
  c.arc(-s * 0.12, -s * 1.5, s * 0.14, 0, Math.PI * 2);
  c.arc(s * 0.12, -s * 1.5, s * 0.14, 0, Math.PI * 2);
  c.arc(0, -s * 1.6, s * 0.15, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = '#c9c2d4';
  c.lineWidth = s * 0.08;
  c.beginPath();
  c.moveTo(s * 0.3, -s * 0.6);
  c.lineTo(s * 0.55, -s * 0.95);
  c.stroke();
  c.fillStyle = '#c9c2d4';
  c.beginPath();
  c.ellipse(s * 0.58, -s * 1.0, s * 0.08, s * 0.11, 0.6, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** A candy bot: round, a propeller on top and an oil can arm. */
export function drawBot(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  c.save();
  c.translate(x, y);
  c.lineWidth = Math.max(1, s * 0.07);
  c.strokeStyle = INK;
  c.beginPath();
  c.moveTo(0, -s * 0.45);
  c.lineTo(0, -s * 0.65);
  c.stroke();
  const spin = Math.abs(Math.cos(t * 30));
  c.fillStyle = '#e8e2f0';
  c.beginPath();
  c.ellipse(0, -s * 0.66, s * 0.6 * spin + s * 0.05, s * 0.07, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffb3d1';
  c.beginPath();
  c.ellipse(0, 0, s * 0.5, s * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.fillStyle = '#2a1d3a';
  c.beginPath();
  c.ellipse(s * 0.05, -s * 0.05, s * 0.32, s * 0.18, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#7ff3ff';
  c.fillRect(-s * 0.12, -s * 0.1, s * 0.1, s * 0.1);
  c.fillRect(s * 0.1, -s * 0.1, s * 0.1, s * 0.1);
  c.restore();
}
