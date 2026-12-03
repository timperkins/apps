// Draws every sea creature and the boats with plain canvas shapes, so there are no image files.
import type { Species } from './data';

const OUT = '#0d1424';
type C = CanvasRenderingContext2D;

function eye(ctx: C, x: number, y: number, r: number, glow?: string) {
  ctx.fillStyle = glow ?? '#fff';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a0a14';
  ctx.beginPath();
  ctx.arc(x + r * 0.25, y, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + r * 0.4, y - r * 0.3, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function glowDot(ctx: C, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 3, 0, Math.PI * 2);
  ctx.fill();
}

/** Draws a creature centered on (0,0) facing right. `t` is time in seconds, for wiggles. */
export function drawCreature(ctx: C, sp: Species, t: number, panic = 0) {
  const L = sp.size;
  const w = Math.sin(t * (6 + panic * 10)) * (1 + panic);
  ctx.lineWidth = Math.max(1.5, L / 30);
  ctx.strokeStyle = OUT;
  ctx.lineJoin = 'round';
  switch (sp.shape) {
    case 'fish':
    case 'long': {
      const long = sp.shape === 'long';
      const ry = L * (long ? 0.14 : 0.28);
      // tail
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.moveTo(-L * 0.38, 0);
      ctx.lineTo(-L * 0.62, -ry * 1.2 + w * 3);
      ctx.lineTo(-L * 0.55, w * 2);
      ctx.lineTo(-L * 0.62, ry * 1.2 + w * 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // fins
      ctx.beginPath();
      ctx.moveTo(-L * 0.15, -ry * 0.8);
      ctx.quadraticCurveTo(-L * 0.05, -ry * 1.7, L * 0.12, -ry * 0.85);
      ctx.fill();
      ctx.stroke();
      // body
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.42, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (long) {
        ctx.beginPath();
        ctx.moveTo(L * 0.38, -ry * 0.25);
        ctx.lineTo(L * 0.75, 0);
        ctx.lineTo(L * 0.38, ry * 0.25);
        ctx.fillStyle = sp.c2;
        ctx.fill();
        ctx.stroke();
      }
      // belly / stripes
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.42, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = sp.c2;
      ctx.globalAlpha = 0.7;
      if (sp.id === 'stripesnap') for (let i = -1; i <= 1; i++) ctx.fillRect(i * L * 0.18 - L * 0.04, -ry, L * 0.08, ry * 2);
      else {
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.75, L * 0.4, ry * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      if (sp.id === 'fangtooth') {
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(L * 0.28 + i * 4, ry * 0.2);
          ctx.lineTo(L * 0.3 + i * 4, ry * 0.9);
          ctx.lineTo(L * 0.32 + i * 4, ry * 0.2);
          ctx.fill();
        }
      }
      if (sp.glow) for (let i = 0; i < 4; i++) glowDot(ctx, -L * 0.25 + i * L * 0.13, ry * 0.4, L * 0.025, sp.glow);
      eye(ctx, L * 0.24, -ry * 0.25, Math.max(2.5, ry * 0.32));
      break;
    }
    case 'puffer': {
      const r = L * 0.42 * (1 + Math.max(0, Math.sin(t * 1.3)) * 0.25 + panic * 0.3);
      ctx.fillStyle = sp.c2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - 0.15) * r, Math.sin(a - 0.15) * r);
        ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35);
        ctx.lineTo(Math.cos(a + 0.15) * r, Math.sin(a + 0.15) * r);
        ctx.fill();
      }
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(-r - 8, -6 + w * 2);
      ctx.lineTo(-r - 8, 6 + w * 2);
      ctx.fill();
      eye(ctx, r * 0.4, -r * 0.3, r * 0.28);
      break;
    }
    case 'turtle': {
      ctx.fillStyle = sp.c1;
      const fl = Math.sin(t * 3) * 0.5;
      for (const [x, y, a] of [[L * 0.2, -L * 0.22, -0.6 + fl], [L * 0.2, L * 0.22, 0.6 - fl], [-L * 0.25, -L * 0.18, -2.4 - fl], [-L * 0.25, L * 0.18, 2.4 + fl]]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(L * 0.12, 0, L * 0.16, L * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.ellipse(L * 0.45, 0, L * 0.12, L * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.38, L * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(i * L * 0.18, 0, L * 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
      eye(ctx, L * 0.5, -L * 0.03, L * 0.03);
      break;
    }
    case 'crab': {
      ctx.strokeStyle = sp.c2;
      ctx.lineWidth = L * 0.05;
      for (let i = 0; i < 3; i++) {
        const k = Math.sin(t * 8 + i) * 4;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo((i - 1) * L * 0.15, 0);
          ctx.lineTo((i - 1) * L * 0.22 + k, s * L * 0.3);
          ctx.lineTo((i - 1) * L * 0.28 + k, s * L * 0.42);
          ctx.stroke();
        }
      }
      ctx.lineWidth = Math.max(1.5, L / 30);
      ctx.strokeStyle = OUT;
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.3, L * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(L * 0.42, s * L * 0.22, L * 0.12, L * 0.08, s * (0.3 + Math.sin(t * 4) * 0.2), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      eye(ctx, L * 0.2, -L * 0.08, L * 0.05);
      eye(ctx, L * 0.2, L * 0.08, L * 0.05);
      break;
    }
    case 'jelly': {
      const pulse = 1 + Math.sin(t * 3) * 0.12;
      ctx.strokeStyle = sp.c2;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      for (let i = 0; i < 6; i++) {
        const x0 = (i / 5 - 0.5) * L * 0.6;
        ctx.beginPath();
        ctx.moveTo(x0, 0);
        for (let k = 1; k <= 6; k++) ctx.lineTo(x0 + Math.sin(t * 3 + k * 0.8 + i) * 4, k * L * 0.15);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = sp.c1;
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, (L / 2) * pulse, (L / 2.6) / pulse, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath();
      ctx.ellipse(-L * 0.15, -L * 0.22, L * 0.08, L * 0.05, -0.4, 0, Math.PI * 2);
      ctx.fill();
      if (sp.glow) glowDot(ctx, 0, -L * 0.12, L * 0.12, sp.glow);
      break;
    }
    case 'squid': {
      // swims mantle first: mantle at the front (right), arms trailing left
      ctx.strokeStyle = sp.c2;
      ctx.lineWidth = Math.max(2, L * 0.04);
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const y0 = (i / 5 - 0.5) * L * 0.22;
        ctx.beginPath();
        ctx.moveTo(-L * 0.05, y0);
        const len = i === 1 || i === 4 ? 0.65 : 0.45;
        for (let k = 1; k <= 6; k++) ctx.lineTo(-L * 0.05 - (k / 6) * L * len, y0 * (1 + k * 0.2) + Math.sin(t * 5 + k * 0.7 + i) * L * 0.03 * k * 0.4);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.strokeStyle = OUT;
      ctx.lineWidth = Math.max(1.5, L / 30);
      ctx.fillStyle = sp.c1;
      ctx.globalAlpha = sp.id === 'glasssquid' ? 0.75 : 1;
      ctx.beginPath();
      ctx.moveTo(-L * 0.08, -L * 0.14);
      ctx.quadraticCurveTo(L * 0.3, -L * 0.18, L * 0.5, 0);
      ctx.quadraticCurveTo(L * 0.3, L * 0.18, -L * 0.08, L * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.moveTo(L * 0.32, -L * 0.1);
      ctx.lineTo(L * 0.5, -L * 0.2 + w);
      ctx.lineTo(L * 0.5, 0);
      ctx.lineTo(L * 0.5, L * 0.2 - w);
      ctx.lineTo(L * 0.32, L * 0.1);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (sp.glow) for (let i = 0; i < 3; i++) glowDot(ctx, L * (0.1 + i * 0.1), 0, L * 0.02, sp.glow);
      eye(ctx, 0, -L * 0.06, L * 0.06, sp.giant ? '#ffe9a0' : undefined);
      break;
    }
    case 'ray': {
      const flap = Math.sin(t * 2.5) * 0.35;
      ctx.strokeStyle = sp.c1;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-L * 0.25, 0);
      ctx.quadraticCurveTo(-L * 0.6, w * 4, -L * 0.85, Math.sin(t * 3) * 6);
      ctx.stroke();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = Math.max(1.5, L / 30);
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.moveTo(L * 0.35, 0);
      ctx.quadraticCurveTo(L * 0.05, -L * (0.45 + flap * 0.4), -L * 0.15, -L * (0.42 + flap * 0.3));
      ctx.quadraticCurveTo(-L * 0.1, 0, -L * 0.3, 0);
      ctx.quadraticCurveTo(-L * 0.1, 0, -L * 0.15, L * (0.42 - flap * 0.3));
      ctx.quadraticCurveTo(L * 0.05, L * (0.45 - flap * 0.4), L * 0.35, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.ellipse(L * 0.05, 0, L * 0.2, L * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (sp.glow) for (let i = 0; i < 8; i++) glowDot(ctx, Math.cos(i * 2.4) * L * 0.18, Math.sin(i * 3.7) * L * 0.25, L * 0.012, sp.glow);
      eye(ctx, L * 0.22, -L * 0.07, L * 0.03);
      eye(ctx, L * 0.22, L * 0.07, L * 0.03);
      break;
    }
    case 'angler': {
      const r = L * 0.36;
      // lure
      ctx.strokeStyle = sp.c2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(r * 0.3, -r * 0.85);
      const lx = r * 1.4 + Math.sin(t * 2) * 3;
      const ly = -r * 1.1 + Math.cos(t * 2) * 3;
      ctx.quadraticCurveTo(r * 0.8, -r * 1.9, lx, ly);
      ctx.stroke();
      ctx.strokeStyle = OUT;
      ctx.lineWidth = Math.max(1.5, L / 30);
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.8, 0);
      ctx.lineTo(-r * 1.5, -r * 0.6 + w * 2);
      ctx.lineTo(-r * 1.5, r * 0.6 + w * 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.25, Math.PI * 2 - 0.05);
      ctx.lineTo(r * 1.1, r * 0.05);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const a = 0.05 + i * 0.1;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95 - 2);
        ctx.lineTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7 - 7);
        ctx.lineTo(Math.cos(a + 0.05) * r * 0.95, Math.sin(a + 0.05) * r * 0.95);
        ctx.fill();
      }
      eye(ctx, r * 0.35, -r * 0.4, r * 0.18);
      glowDot(ctx, lx, ly, r * 0.14, sp.glow ?? '#fff');
      break;
    }
    case 'eel': {
      const segs = 14;
      const pts: [number, number][] = [];
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        pts.push([L * 0.5 - k * L, Math.sin(t * 5 - k * 6) * L * 0.07 * (0.3 + k)]);
      }
      const thick = L * (sp.id === 'gulper' ? 0.07 : 0.09);
      ctx.lineCap = 'round';
      ctx.lineWidth = thick + 4;
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.lineWidth = thick;
      ctx.strokeStyle = sp.c1;
      ctx.stroke();
      ctx.lineWidth = thick * 0.3;
      ctx.strokeStyle = sp.c2;
      ctx.setLineDash([L * 0.04, L * 0.05]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'butt';
      if (sp.glow) glowDot(ctx, pts[segs][0], pts[segs][1], L * 0.02, sp.glow);
      const [hx, hy] = pts[0];
      ctx.fillStyle = sp.c1;
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (sp.id === 'gulper') {
        ctx.moveTo(hx - L * 0.05, hy - L * 0.04);
        ctx.lineTo(hx + L * 0.12, hy - L * 0.1);
        ctx.lineTo(hx + L * 0.02, hy);
        ctx.lineTo(hx + L * 0.12, hy + L * 0.1);
        ctx.lineTo(hx - L * 0.05, hy + L * 0.04);
      } else ctx.ellipse(hx + L * 0.02, hy, L * 0.07, L * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      eye(ctx, hx + L * 0.02, hy - L * 0.02, Math.max(2.5, L * 0.018), sp.id === 'trenchdragon' ? sp.c2 : undefined);
      break;
    }
    case 'shark': {
      const hammer = sp.id === 'hammertitan';
      const ry = L * 0.13;
      const tw = Math.sin(t * 3.5 * (1 + panic)) * L * 0.04;
      ctx.fillStyle = sp.c1;
      ctx.beginPath();
      ctx.moveTo(-L * 0.4, 0);
      ctx.lineTo(-L * 0.58, -L * 0.2 + tw);
      ctx.lineTo(-L * 0.5, tw * 0.5);
      ctx.lineTo(-L * 0.56, L * 0.12 + tw);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-L * 0.05, -ry * 0.9);
      ctx.lineTo(-L * 0.14, -ry * 2.3);
      ctx.lineTo(L * 0.1, -ry * 0.9);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(L * 0.05, ry * 0.7);
      ctx.lineTo(-L * 0.08, ry * 1.9);
      ctx.lineTo(L * 0.15, ry * 0.7);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-L * 0.45, 0);
      ctx.quadraticCurveTo(-L * 0.1, -ry * 1.3, L * 0.3, -ry * 0.7);
      ctx.quadraticCurveTo(L * 0.5, -ry * 0.3, L * 0.5, ry * 0.1);
      ctx.quadraticCurveTo(L * 0.4, ry * 0.9, L * 0.1, ry);
      ctx.quadraticCurveTo(-L * 0.2, ry * 0.9, -L * 0.45, 0);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sp.c2;
      ctx.beginPath();
      ctx.moveTo(-L * 0.3, ry * 0.3);
      ctx.quadraticCurveTo(L * 0.1, ry * 1.1, L * 0.45, ry * 0.3);
      ctx.quadraticCurveTo(L * 0.1, ry * 0.5, -L * 0.3, ry * 0.3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.4)';
      ctx.lineWidth = Math.max(1, L / 140);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(L * (0.22 - i * 0.025), -ry * 0.35);
        ctx.lineTo(L * (0.21 - i * 0.025), ry * 0.35);
        ctx.stroke();
      }
      ctx.strokeStyle = OUT;
      ctx.lineWidth = Math.max(1.5, L / 30);
      if (hammer) {
        ctx.fillStyle = sp.c1;
        ctx.beginPath();
        ctx.roundRect(L * 0.42, -ry * 1.6, L * 0.1, ry * 3.2, ry * 0.4);
        ctx.fill();
        ctx.stroke();
        eye(ctx, L * 0.47, -ry * 1.35, ry * 0.18);
      } else {
        // toothy grin
        ctx.fillStyle = '#2a0a10';
        ctx.beginPath();
        ctx.moveTo(L * 0.28, ry * 0.45);
        ctx.quadraticCurveTo(L * 0.4, ry * 0.75, L * 0.48, ry * 0.25);
        ctx.lineTo(L * 0.28, ry * 0.45);
        ctx.fill();
        ctx.fillStyle = '#fff';
        for (let i = 0; i < 6; i++) {
          const x = L * (0.3 + i * 0.03);
          ctx.beginPath();
          ctx.moveTo(x, ry * 0.42);
          ctx.lineTo(x + L * 0.012, ry * 0.62);
          ctx.lineTo(x + L * 0.024, ry * 0.4);
          ctx.fill();
        }
        eye(ctx, L * 0.36, -ry * 0.25, ry * 0.16);
      }
      break;
    }
    case 'leviathan': {
      const segs = 22;
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= segs; i++) {
        const k = i / segs;
        pts.push([L * 0.45 - k * L, Math.sin(t * 2.2 * (1 + panic) - k * 7) * L * 0.08 * (0.4 + k), L * 0.11 * (1 - k * 0.75)]);
      }
      // spikes along the back
      for (let i = segs; i >= 1; i--) {
        const [x, y, r] = pts[i];
        ctx.fillStyle = sp.c2;
        ctx.beginPath();
        ctx.moveTo(x - r * 0.4, y - r * 0.8);
        ctx.lineTo(x, y - r * 1.8);
        ctx.lineTo(x + r * 0.4, y - r * 0.8);
        ctx.fill();
      }
      for (let i = segs; i >= 0; i--) {
        const [x, y, r] = pts[i];
        ctx.fillStyle = i % 2 ? sp.c1 : '#2a1240';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (i % 3 === 0 && i > 0) glowDot(ctx, x, y + r * 0.4, r * 0.12, sp.glow!);
      }
      const [hx, hy, hr] = pts[0];
      // jaw
      ctx.fillStyle = '#2a1240';
      ctx.beginPath();
      const open = 0.3 + Math.sin(t * 1.5) * 0.15 + panic * 0.2;
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + hr * 2.4, hy - hr * open * 2);
      ctx.lineTo(hx + hr * 0.6, hy - hr);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      ctx.lineTo(hx + hr * 2.2, hy + hr * open * 2);
      ctx.lineTo(hx + hr * 0.4, hy + hr);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (let i = 0; i < 5; i++) {
        const k = 0.6 + i * 0.35;
        ctx.beginPath();
        ctx.moveTo(hx + hr * k, hy - hr * open * k * 0.85);
        ctx.lineTo(hx + hr * (k + 0.1), hy - hr * open * k * 0.85 + hr * 0.35);
        ctx.lineTo(hx + hr * (k + 0.2), hy - hr * open * k * 0.85);
        ctx.fill();
      }
      // horns
      ctx.fillStyle = '#e8d8c8';
      for (const s of [0, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx - hr * 0.3 - s * hr * 0.4, hy - hr * 0.8);
        ctx.quadraticCurveTo(hx - hr * 1.4, hy - hr * 2.4, hx - hr * 2 - s * hr * 0.3, hy - hr * 2);
        ctx.quadraticCurveTo(hx - hr * 1, hy - hr * 1.6, hx + hr * 0.1 - s * hr * 0.4, hy - hr * 0.7);
        ctx.fill();
        ctx.stroke();
      }
      glowDot(ctx, hx + hr * 0.35, hy - hr * 0.35, hr * 0.16, sp.glow!);
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(hx + hr * 0.35, hy - hr * 0.35, hr * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/** A boat on the surface, centered at (0, waterline). Gets bigger and fancier with each level. */
export function drawBoat(ctx: C, lv: number, t: number, bend = 0) {
  const len = 90 + lv * 22;
  const h = 18 + lv * 3;
  ctx.save();
  ctx.translate(0, boatBob(t));
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = OUT;
  const hull = ['#b8743a', '#e85a4a', '#3a8ae8', '#f0f0f0', '#2a2a3a'][lv];
  const trim = ['#7a4a22', '#fff', '#fff', '#e8a83a', '#ffd84a'][lv];
  // cabin
  if (lv >= 2) {
    ctx.fillStyle = '#fff6e0';
    const cw = len * 0.32;
    ctx.beginPath();
    ctx.roundRect(-cw * 0.7, -h - 26 - lv * 3, cw, 26 + lv * 3, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7ad8ff';
    for (let i = 0; i < 2; i++) ctx.fillRect(-cw * 0.6 + i * cw * 0.45, -h - 20 - lv * 3, cw * 0.32, 10);
    if (lv >= 3) {
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.moveTo(-cw * 0.2, -h - 26 - lv * 3);
      ctx.lineTo(-cw * 0.2, -h - 60 - lv * 4);
      ctx.stroke();
      ctx.fillStyle = '#ff5a5a';
      ctx.beginPath();
      ctx.moveTo(-cw * 0.2, -h - 60 - lv * 4);
      ctx.lineTo(-cw * 0.2 + 18, -h - 55 - lv * 4 + Math.sin(t * 6) * 2);
      ctx.lineTo(-cw * 0.2, -h - 50 - lv * 4);
      ctx.fill();
    }
  } else if (lv === 1) {
    ctx.beginPath();
    ctx.moveTo(-10, -h);
    ctx.lineTo(-10, -h - 60);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-8, -h - 58);
    ctx.quadraticCurveTo(28, -h - 30, -8, -h - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // fisher (a little person with a hat)
  ctx.fillStyle = '#ffd84a';
  ctx.beginPath();
  ctx.roundRect(len * 0.18, -h - 22, 14, 20, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f1c9a0';
  ctx.beginPath();
  ctx.arc(len * 0.18 + 7, -h - 28, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a5a9a';
  ctx.beginPath();
  ctx.ellipse(len * 0.18 + 7, -h - 33, 10, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(len * 0.18 + 1, -h - 41, 12, 8);
  // hull
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-len / 2, -h);
  ctx.lineTo(len / 2 + 10, -h - 4);
  ctx.quadraticCurveTo(len / 2, 6, len / 3, 8);
  ctx.lineTo(-len / 2 + 12, 8);
  ctx.quadraticCurveTo(-len / 2 - 4, 0, -len / 2, -h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = trim;
  ctx.fillRect(-len / 2 + 2, -h + 2, len, 4);
  drawRod(ctx, lv, bend);
  ctx.restore();
}

export const boatBob = (t: number) => Math.sin(t * 1.8) * 2;

/** Where the rod tip is relative to the boat center, so the line can start there. */
export function rodTip(lv: number): [number, number] {
  const len = 90 + lv * 22;
  const h = 18 + lv * 3;
  return [len * 0.18 + 46, -h - 60];
}

export function drawRod(ctx: C, lv: number, bend: number) {
  const len = 90 + lv * 22;
  const h = 18 + lv * 3;
  const [tx, ty] = rodTip(lv);
  ctx.strokeStyle = '#5a3a1a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(len * 0.18 + 10, -h - 12);
  ctx.quadraticCurveTo(tx - 10, ty + 10 + bend * 8, tx, ty + bend * 20);
  ctx.stroke();
}
