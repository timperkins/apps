// Hoardfire: the dragons, drawn in code. One dragon shape in many colors, on the canvas and as little SVG icons.
import type { Dragon } from './data';

const INK = '#2a1a10';

/**
 * Draws a dragon facing right (face = -1 flips it) centered at x, y. `s` is its length in px, `flap` is -1..1.
 * `rider` draws whoever sits on its back, with the seat at (0, 0) and the dragon 60 units long.
 */
export function drawDragon(c: CanvasRenderingContext2D, x: number, y: number, s: number, d: Dragon, flap: number, face: number, rider?: () => void) {
  c.save();
  c.translate(x, y);
  c.scale((face * s) / 60, s / 60);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.strokeStyle = INK;
  c.lineWidth = 2;
  const wingY = -6 - 22 * flap;
  // tail
  c.beginPath();
  c.moveTo(-12, 2);
  c.quadraticCurveTo(-26, 12, -34, 0);
  c.lineWidth = 7;
  c.stroke();
  c.strokeStyle = d.body;
  c.lineWidth = 4;
  c.stroke();
  c.strokeStyle = INK;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-32, -1);
  c.lineTo(-40, -7);
  c.lineTo(-37, 3);
  c.closePath();
  c.fillStyle = d.wing;
  c.fill();
  c.stroke();
  // back wing
  c.beginPath();
  c.moveTo(-4, -5);
  c.lineTo(-16, wingY - 2);
  c.quadraticCurveTo(-6, wingY + 6, 6, wingY + 2);
  c.lineTo(4, -5);
  c.closePath();
  c.fillStyle = shade(d.wing, -0.25);
  c.fill();
  c.stroke();
  // legs
  c.fillStyle = d.body;
  for (const lx of [-8, 6]) {
    c.beginPath();
    c.ellipse(lx, 9, 3, 4.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  // body
  c.beginPath();
  c.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2);
  c.fillStyle = d.body;
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(3, 4, 10, 4.5, 0, 0, Math.PI * 2);
  c.fillStyle = d.belly;
  c.fill();
  // back spikes
  c.fillStyle = d.wing;
  for (const sx of [-10, -4, 2]) {
    c.beginPath();
    c.moveTo(sx - 3, -8.5);
    c.lineTo(sx, -14);
    c.lineTo(sx + 3, -9.5);
    c.closePath();
    c.fill();
    c.stroke();
  }
  // neck and head
  c.beginPath();
  c.moveTo(8, -6);
  c.quadraticCurveTo(14, -10, 16, -16);
  c.lineTo(22, -12);
  c.quadraticCurveTo(18, -4, 13, 2);
  c.closePath();
  c.fillStyle = d.body;
  c.fill();
  c.stroke();
  // horns
  c.fillStyle = d.belly;
  for (const [hx, tx] of [[14, 9], [18, 15]]) {
    c.beginPath();
    c.moveTo(hx, -20);
    c.lineTo(tx, -30);
    c.lineTo(hx + 4, -21);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.beginPath();
  c.ellipse(20, -17, 8, 6.5, 0, 0, Math.PI * 2);
  c.fillStyle = d.body;
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(27, -15, 5.5, 4, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  // eye and nostril
  c.beginPath();
  c.arc(20, -19, 2.8, 0, Math.PI * 2);
  c.fillStyle = '#fff';
  c.fill();
  c.beginPath();
  c.arc(21, -19, 1.5, 0, Math.PI * 2);
  c.fillStyle = INK;
  c.fill();
  c.beginPath();
  c.arc(29.5, -16, 0.9, 0, Math.PI * 2);
  c.fill();
  // front wing
  c.beginPath();
  c.moveTo(-2, -4);
  c.lineTo(-12, wingY - 6);
  c.quadraticCurveTo(0, wingY + 4, 14, wingY);
  c.lineTo(8, -3);
  c.closePath();
  c.fillStyle = d.wing;
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(0, -4);
  c.lineTo(-2, wingY + 1);
  c.moveTo(4, -4);
  c.lineTo(7, wingY + 1);
  c.strokeStyle = shade(d.wing, -0.35);
  c.lineWidth = 1.2;
  c.stroke();
  if (rider) {
    c.save();
    c.translate(-3, -8);
    rider();
    c.restore();
  }
  c.restore();
}

/** Lighter (amt > 0) or darker (amt < 0) version of a #rrggbb color. */
export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.round(Math.max(0, Math.min(255, amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

/** A small dragon head-and-wing icon for the shop list. */
export function dragonIcon(d: Dragon) {
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M20 26L6 8Q16 12 24 6L26 22Z" fill="${d.wing}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M10 40Q4 34 12 30" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M10 40Q4 34 12 30" stroke="${d.body}" stroke-width="2.5" fill="none" stroke-linecap="round"/>
    <ellipse cx="20" cy="34" rx="11" ry="8" fill="${d.body}" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="22" cy="37" rx="7" ry="3.5" fill="${d.belly}"/>
    <path d="M28 14l-3-9 6 7M34 13l1-9 3 9" fill="${d.belly}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M24 30Q28 24 28 20L36 22Q34 30 28 36Z" fill="${d.body}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="33" cy="18" rx="8" ry="6.5" fill="${d.body}" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="40" cy="20" rx="5" ry="3.8" fill="${d.body}" stroke="${INK}" stroke-width="2"/>
    <circle cx="33" cy="16" r="2.8" fill="#fff"/><circle cx="34" cy="16" r="1.5" fill="${INK}"/><circle cx="42.5" cy="19" r=".9" fill="${INK}"/>
  </svg>`;
}

export const ICONS: Record<string, string> = {
  claw: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M10 40Q8 20 18 10Q16 24 22 40Z M22 40Q22 18 32 8Q28 24 32 40Z M32 40Q34 22 44 14Q38 28 40 40Z" fill="#f4ead2" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/><rect x="6" y="38" width="38" height="6" rx="3" fill="#a0522d" stroke="${INK}" stroke-width="2"/></svg>`,
  hoard: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M4 42Q10 22 24 18Q38 22 44 42Z" fill="#ffc83a" stroke="${INK}" stroke-width="2.2"/><g fill="#ffe27a" stroke="#b07a10" stroke-width="1.2"><ellipse cx="16" cy="34" rx="4" ry="2.5"/><ellipse cx="28" cy="28" rx="4" ry="2.5"/><ellipse cx="33" cy="37" rx="4" ry="2.5"/></g><path d="M22 22l3-6 3 6-3 3z" fill="#ff4f6a" stroke="${INK}" stroke-width="1.4"/></svg>`,
  chest: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="20" width="36" height="22" rx="3" fill="#a0612d" stroke="${INK}" stroke-width="2.2"/><path d="M6 22Q6 8 24 8Q42 8 42 22Z" fill="#c07a3a" stroke="${INK}" stroke-width="2.2"/><rect x="6" y="20" width="36" height="5" fill="#ffc83a" stroke="${INK}" stroke-width="1.6"/><rect x="20" y="22" width="8" height="10" rx="2" fill="#ffe27a" stroke="${INK}" stroke-width="1.6"/></svg>`,
};
