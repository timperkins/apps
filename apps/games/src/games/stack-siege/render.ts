// Castle Wars (first called Stack & Siege) drawing: sky, hills, the field, every castle piece, shots, aiming dots and particles.
// The canvas is set up so 1 unit = 1 metre with y going up, so pieces draw in their own body frame.
import { isWeapon, type PieceKind, type WeaponKind } from './data';

export interface Camera {
  x0: number; // world x at the left edge
  s: number; // pixels per metre
  groundY: number; // pixel y of the ground
  W: number;
  H: number;
  dpr: number;
}

export const toScreen = (c: Camera, x: number, y: number) => ({ x: (x - c.x0) * c.s, y: c.groundY - y * c.s });
export const toWorld = (c: Camera, px: number, py: number) => ({ x: px / c.s + c.x0, y: (c.groundY - py) / c.s });

interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number;
  size: number; color: string; kind: 'chunk' | 'smoke' | 'spark' | 'ring'; rot: number; spin: number;
}

const MAT: Record<string, { fill: string; edge: string; line: string }> = {
  wood: { fill: '#c8894a', edge: '#6a3a14', line: '#9a5e2a' },
  stone: { fill: '#b4b0a8', edge: '#4a4640', line: '#8a857c' },
  iron: { fill: '#7a8696', edge: '#2a3240', line: '#5a6474' },
};

export class Renderer {
  particles: Particle[] = [];
  shake = 0;
  private clouds = Array.from({ length: 7 }, (_, i) => ({ x: i * 23 + Math.random() * 10, y: 0.55 + Math.random() * 0.3, s: 0.6 + Math.random() * 0.8 }));

  constructor(public ctx: CanvasRenderingContext2D) {}

  /** Switch to world space (metres, y up). */
  world(c: Camera) {
    const sx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    const sy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 14 : 0;
    this.ctx.setTransform(c.dpr * c.s, 0, 0, -c.dpr * c.s, c.dpr * (-c.x0 * c.s + sx), c.dpr * (c.groundY + sy));
  }
  screen(c: Camera) {
    this.ctx.setTransform(c.dpr, 0, 0, c.dpr, 0, 0);
  }

  background(c: Camera, t: number, dusk = 0) {
    const g = this.ctx;
    this.screen(c);
    const sky = g.createLinearGradient(0, 0, 0, c.groundY);
    sky.addColorStop(0, dusk ? '#2a2a6a' : '#5ab4f0');
    sky.addColorStop(0.7, dusk ? '#c86a7a' : '#a8dcf8');
    sky.addColorStop(1, dusk ? '#f0b07a' : '#e8f6ff');
    g.fillStyle = sky;
    g.fillRect(0, 0, c.W, c.H);
    // sun
    g.fillStyle = dusk ? '#ffb070' : '#fff3b0';
    g.beginPath();
    g.arc(c.W * 0.82, c.groundY * 0.22, Math.min(c.W, c.H) * 0.06, 0, Math.PI * 2);
    g.fill();
    // clouds drift
    g.fillStyle = 'rgba(255,255,255,.85)';
    for (const cl of this.clouds) {
      const w = c.W + 300;
      const x = ((cl.x * 40 + t * 8 * cl.s) % w) - 150;
      const y = c.groundY * cl.y * 0.45;
      const r = 22 * cl.s;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.arc(x + r, y - r * 0.4, r * 1.2, 0, Math.PI * 2);
      g.arc(x + r * 2.2, y, r * 0.9, 0, Math.PI * 2);
      g.fill();
    }
    // far hills (parallax)
    const hill = (col: string, amp: number, base: number, k: number, par: number) => {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(0, c.H);
      for (let px = 0; px <= c.W + 20; px += 20) {
        const wx = px / c.s + c.x0 * par;
        g.lineTo(px, c.groundY - base * c.s - Math.sin(wx * k) * amp * c.s - Math.sin(wx * k * 2.7 + 1) * amp * 0.4 * c.s);
      }
      g.lineTo(c.W, c.H);
      g.fill();
    };
    hill(dusk ? '#6a5a8a' : '#9ccfa0', 2.2, 3.5, 0.09, 0.3);
    hill(dusk ? '#4a5a6a' : '#6ab46a', 1.4, 1.2, 0.15, 0.6);
    // ground
    const gy = c.groundY;
    g.fillStyle = '#5aa83a';
    g.fillRect(0, gy, c.W, Math.max(6, c.s * 0.35));
    const dirt = g.createLinearGradient(0, gy, 0, c.H);
    dirt.addColorStop(0, '#8a5a32');
    dirt.addColorStop(1, '#4a2e18');
    g.fillStyle = dirt;
    g.fillRect(0, gy + Math.max(6, c.s * 0.35), c.W, c.H);
    g.fillStyle = '#4a8a2a';
    for (let px = ((-c.x0 * c.s) % 14 + 14) % 14; px < c.W; px += 14) g.fillRect(px, gy - 3, 3, 5);
  }

  /** The build grid over your land. */
  grid(c: Camera, x0: number, w: number, h: number, hover: { x: number; y: number; ok: boolean } | null) {
    const g = this.ctx;
    this.world(c);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fillRect(x0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.35)';
    g.lineWidth = 0.03;
    g.beginPath();
    for (let i = 0; i <= w; i++) { g.moveTo(x0 + i, 0); g.lineTo(x0 + i, h); }
    for (let j = 0; j <= h; j++) { g.moveTo(x0, j); g.lineTo(x0 + w, j); }
    g.stroke();
    g.strokeStyle = 'rgba(255,230,120,.9)';
    g.lineWidth = 0.07;
    g.setLineDash([0.3, 0.2]);
    g.strokeRect(x0, 0, w, h);
    g.setLineDash([]);
    if (hover) {
      g.fillStyle = hover.ok ? 'rgba(120,255,140,.35)' : 'rgba(255,90,90,.35)';
      g.fillRect(x0 + hover.x, hover.y, 1, 1);
    }
  }

  piece(k: PieceKind, x: number, y: number, angle: number, o: { color: string; dark: string; facing: number; hp: number; top: boolean; aim?: number; ready?: number; hurt?: number; t: number; ghost?: boolean; selected?: boolean }) {
    const g = this.ctx;
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    if (o.ghost) g.globalAlpha = 0.5;
    if (k === 'wood' || k === 'stone' || k === 'iron') this.block(k, o.hp, o.top, o.color);
    else if (k === 'king') this.king(o.color, o.dark, o.facing, o.t, o.hp);
    else if (k === 'flag') this.flag(o.color, o.facing, o.t);
    else if (isWeapon(k)) this.weapon(k, o.color, o.dark, o.facing, o.aim ?? 0, angle, o.ready ?? 1, o.t, o.selected ?? false);
    if ((o.hurt ?? 9) < 0.12) {
      g.fillStyle = 'rgba(255,255,255,.55)';
      g.fillRect(-0.5, -0.5, 1, 1);
    }
    g.restore();
  }

  private block(k: 'wood' | 'stone' | 'iron', hp: number, top: boolean, color: string) {
    const g = this.ctx;
    const m = MAT[k];
    g.fillStyle = m.fill;
    g.fillRect(-0.5, -0.5, 1, 1);
    g.lineWidth = 0.05;
    g.strokeStyle = m.line;
    g.beginPath();
    if (k === 'wood') {
      for (const yy of [-0.17, 0.17]) { g.moveTo(-0.5, yy); g.lineTo(0.5, yy); }
      g.moveTo(0.1, -0.5); g.lineTo(0.1, -0.17); g.moveTo(-0.2, 0.17); g.lineTo(-0.2, 0.5);
    } else if (k === 'stone') {
      g.moveTo(-0.5, 0); g.lineTo(0.5, 0);
      g.moveTo(0, 0); g.lineTo(0, 0.5);
      g.moveTo(-0.25, 0); g.lineTo(-0.25, -0.5); g.moveTo(0.25, 0); g.lineTo(0.25, -0.5);
    } else {
      g.rect(-0.38, -0.38, 0.76, 0.76);
    }
    g.stroke();
    if (k === 'iron') {
      g.fillStyle = '#c8d0dc';
      for (const [px, py] of [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]]) { g.beginPath(); g.arc(px, py, 0.05, 0, 7); g.fill(); }
    }
    // a bit of team colour so you can tell castles apart
    g.fillStyle = color;
    g.globalAlpha *= 0.18;
    g.fillRect(-0.5, -0.5, 1, 1);
    g.globalAlpha /= 0.18;
    g.strokeStyle = m.edge;
    g.lineWidth = 0.06;
    g.strokeRect(-0.47, -0.47, 0.94, 0.94);
    // battlements on stone and iron tops
    if (top && k !== 'wood') {
      g.fillStyle = m.fill;
      g.strokeStyle = m.edge;
      for (const bx of [-0.5, -0.1, 0.3]) {
        g.fillRect(bx, 0.5, 0.2, 0.18);
        g.strokeRect(bx, 0.5, 0.2, 0.18);
      }
    }
    // cracks
    if (hp < 0.7) {
      g.strokeStyle = 'rgba(30,20,10,.75)';
      g.lineWidth = 0.05;
      g.beginPath();
      g.moveTo(-0.3, 0.45); g.lineTo(-0.1, 0.15); g.lineTo(-0.25, -0.05); g.lineTo(0.05, -0.3);
      if (hp < 0.4) { g.moveTo(0.45, 0.2); g.lineTo(0.15, 0.05); g.lineTo(0.3, -0.25); g.lineTo(0.1, -0.45); }
      g.stroke();
    }
  }

  private king(color: string, dark: string, facing: number, t: number, hp: number) {
    const g = this.ctx;
    const bob = Math.sin(t * 3) * 0.02;
    g.save();
    g.scale(facing, 1);
    // cape and round body
    g.fillStyle = dark;
    g.beginPath(); g.ellipse(-0.04, -0.2, 0.36, 0.26, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = color;
    g.beginPath(); g.ellipse(0, -0.2 + bob, 0.3, 0.24, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff';
    g.fillRect(-0.04, -0.42 + bob, 0.08, 0.36);
    // head
    g.fillStyle = '#ffd8b0';
    g.strokeStyle = '#7a4a2a';
    g.lineWidth = 0.035;
    g.beginPath(); g.arc(0.02, 0.17 + bob, 0.24, 0, Math.PI * 2); g.fill(); g.stroke();
    // beard
    g.fillStyle = '#f2f2f2';
    g.beginPath(); g.ellipse(0.04, 0.04 + bob, 0.15, 0.09, 0, Math.PI, Math.PI * 2, true); g.fill();
    // eyes (worried when hurt)
    g.fillStyle = '#1a1a2a';
    const ey = 0.2 + bob;
    g.beginPath(); g.ellipse(-0.05, ey, 0.035, hp < 0.5 ? 0.02 : 0.05, 0, 0, 7); g.fill();
    g.beginPath(); g.ellipse(0.12, ey, 0.035, hp < 0.5 ? 0.02 : 0.05, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,120,120,.6)';
    g.beginPath(); g.arc(-0.12, 0.12 + bob, 0.04, 0, 7); g.arc(0.19, 0.12 + bob, 0.04, 0, 7); g.fill();
    // crown
    g.fillStyle = '#ffd23a';
    g.strokeStyle = '#8a5a00';
    g.beginPath();
    g.moveTo(-0.17, 0.33 + bob);
    g.lineTo(-0.19, 0.5 + bob); g.lineTo(-0.09, 0.41 + bob); g.lineTo(0.02, 0.54 + bob); g.lineTo(0.13, 0.41 + bob); g.lineTo(0.23, 0.5 + bob); g.lineTo(0.21, 0.33 + bob);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ff4a6a';
    g.beginPath(); g.arc(0.02, 0.4 + bob, 0.035, 0, 7); g.fill();
    g.restore();
  }

  private flag(color: string, facing: number, t: number) {
    const g = this.ctx;
    g.fillStyle = '#6a4a2a';
    g.fillRect(-0.04, -0.48, 0.08, 0.96);
    g.fillStyle = '#ffd23a';
    g.beginPath(); g.arc(0, 0.5, 0.06, 0, 7); g.fill();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0.04 * facing, 0.45);
    for (let i = 0; i <= 6; i++) {
      const px = (0.04 + i * 0.08) * facing;
      g.lineTo(px, 0.45 + Math.sin(t * 6 + i) * 0.03);
    }
    for (let i = 6; i >= 0; i--) {
      const px = (0.04 + i * 0.08) * facing;
      g.lineTo(px, 0.1 + Math.sin(t * 6 + i) * 0.03 + (i === 6 ? 0.06 : 0));
    }
    g.closePath();
    g.fill();
  }

  private weapon(k: WeaponKind, color: string, dark: string, facing: number, aim: number, bodyAngle: number, ready: number, t: number, selected: boolean) {
    const g = this.ctx;
    // aim is a world angle; turn it into the body frame
    const local = aim - bodyAngle;
    if (selected) {
      g.strokeStyle = 'rgba(255,240,120,' + (0.6 + Math.sin(t * 8) * 0.3) + ')';
      g.lineWidth = 0.08;
      g.beginPath(); g.arc(0, 0, 0.75, 0, Math.PI * 2); g.stroke();
    }
    if (k === 'cannon') {
      // carriage
      g.fillStyle = '#7a4a22';
      g.fillRect(-0.42, -0.4, 0.84, 0.3);
      g.fillStyle = color;
      g.fillRect(-0.42, -0.2, 0.84, 0.08);
      // barrel
      g.save();
      g.translate(0, -0.05);
      g.rotate(local);
      g.fillStyle = '#2a2a32';
      g.fillRect(-0.15, -0.14, 0.62, 0.28);
      g.fillRect(0.4, -0.17, 0.12, 0.34);
      g.fillStyle = '#4a4a56';
      g.fillRect(-0.15, 0.04, 0.55, 0.06);
      g.restore();
      // wheels
      for (const wx of [-0.25, 0.25]) {
        g.fillStyle = '#4a2a12';
        g.beginPath(); g.arc(wx, -0.32, 0.12, 0, 7); g.fill();
        g.fillStyle = '#c8a070';
        g.beginPath(); g.arc(wx, -0.32, 0.04, 0, 7); g.fill();
      }
    } else if (k === 'catapult') {
      g.fillStyle = '#8a5a2a';
      g.fillRect(-0.42, -0.4, 0.84, 0.14);
      g.fillStyle = color;
      g.fillRect(-0.42, -0.3, 0.84, 0.05);
      g.strokeStyle = '#6a3a14';
      g.lineWidth = 0.09;
      g.beginPath(); g.moveTo(-0.3, -0.3); g.lineTo(0, 0.12); g.lineTo(0.3, -0.3); g.stroke();
      // the arm swings back while reloading
      const swing = ready < 1 ? -0.9 + ready * 0.9 : 0;
      g.save();
      g.translate(0, 0.08);
      g.scale(facing, 1);
      g.rotate(-1.1 - swing);
      g.fillStyle = '#a8743a';
      g.fillRect(-0.05, -0.05, 0.75, 0.1);
      g.fillStyle = '#5a3a1a';
      g.beginPath(); g.arc(0.72, 0.05, 0.12, 0, Math.PI); g.fill();
      if (ready >= 1) { g.fillStyle = '#8a8680'; g.beginPath(); g.arc(0.72, 0.13, 0.11, 0, 7); g.fill(); }
      g.restore();
    } else {
      // fire mortar: a squat pot
      g.fillStyle = '#5a3a2a';
      g.fillRect(-0.42, -0.4, 0.84, 0.16);
      g.save();
      g.translate(0, -0.15);
      g.rotate(local - Math.PI / 2);
      g.fillStyle = '#3a3a44';
      g.beginPath();
      g.moveTo(-0.3, -0.2); g.lineTo(-0.22, 0.45); g.lineTo(0.22, 0.45); g.lineTo(0.3, -0.2); g.closePath();
      g.fill();
      g.fillStyle = '#ff6a3a';
      g.fillRect(-0.24, 0.38, 0.48, 0.08);
      g.restore();
      g.fillStyle = color;
      g.fillRect(-0.42, -0.3, 0.84, 0.06);
    }
    // little banner on every weapon so you can tell whose it is
    g.fillStyle = dark;
    g.fillRect(-0.44 * facing - 0.03, -0.4, 0.06, 0.55);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-0.44 * facing, 0.15); g.lineTo(-0.44 * facing - 0.22 * facing, 0.08); g.lineTo(-0.44 * facing, 0.0);
    g.fill();
    // reload ring
    if (ready < 1) {
      g.strokeStyle = 'rgba(255,255,255,.9)';
      g.lineWidth = 0.07;
      g.beginPath(); g.arc(0, 0.75, 0.17, Math.PI / 2, Math.PI / 2 - ready * Math.PI * 2, true); g.stroke();
    }
  }

  shot(kind: WeaponKind, x: number, y: number, r: number, angle: number, trail: { x: number; y: number }[], t: number) {
    const g = this.ctx;
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        g.fillStyle = `rgba(255,255,255,${(i / trail.length) * 0.45})`;
        g.beginPath(); g.arc(trail[i].x, trail[i].y, r * (0.3 + 0.5 * i / trail.length), 0, 7); g.fill();
      }
    }
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    if (kind === 'cannon') {
      g.fillStyle = '#1a1a22';
      g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.arc(-r * 0.3, r * 0.3, r * 0.3, 0, 7); g.fill();
    } else if (kind === 'catapult') {
      g.fillStyle = '#8a8680';
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const rr = r * (0.85 + ((i * 37) % 5) * 0.04); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      g.closePath(); g.fill();
      g.strokeStyle = '#5a5650'; g.lineWidth = 0.05; g.stroke();
    } else {
      g.fillStyle = '#2a2a32';
      g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.strokeStyle = '#8a6a3a'; g.lineWidth = 0.05;
      g.beginPath(); g.moveTo(0, r); g.lineTo(0.1, r + 0.14); g.stroke();
      g.fillStyle = Math.sin(t * 40) > 0 ? '#ffe04a' : '#ff6a2a';
      g.beginPath(); g.arc(0.1, r + 0.16, 0.07, 0, 7); g.fill();
    }
    g.restore();
  }

  /** The dragon of Advanced mode, made of blocks. */
  dragon(x: number, y: number, dir: number, t: number) {
    const g = this.ctx;
    g.save();
    g.translate(x, y + Math.sin(t * 5) * 0.25);
    g.scale(dir, 1);
    const box = (bx: number, by: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(bx, by, w, h); };
    const flap = Math.sin(t * 9);
    // tail, body, neck and head
    for (let i = 0; i < 4; i++) box(-2 - i * 0.55, -0.1 + Math.sin(t * 4 + i) * 0.12, 0.6, 0.6 - i * 0.11, i % 2 ? '#a8323c' : '#c8404a');
    box(-1.5, -0.45, 2.7, 1.1, '#c8404a');
    box(-1.4, -0.45, 2.5, 0.35, '#f0b45a');
    box(1, 0.1, 0.6, 1, '#c8404a');
    box(1.2, 0.7, 1.3, 0.8, '#d84e58');
    box(2.1, 0.7, 0.6, 0.4, '#a8323c');
    box(1.75, 1.15, 0.22, 0.22, '#ffe066');
    box(1.2, 1.5, 0.2, 0.4, '#f4e8d0');
    box(1.6, 1.5, 0.2, 0.3, '#f4e8d0');
    // a flapping wing
    g.fillStyle = '#7a2230';
    g.beginPath(); g.moveTo(-0.9, 0.5); g.lineTo(0.5, 0.5); g.lineTo(-0.1, 0.6 + flap * 1.9); g.lineTo(-2.2, 0.6 + flap * 1.6); g.closePath(); g.fill();
    g.restore();
  }

  aimDots(pts: { x: number; y: number }[]) {
    const g = this.ctx;
    pts.forEach((p, i) => {
      if (i % 2) return;
      g.fillStyle = `rgba(255,255,255,${0.95 - (i / pts.length) * 0.75})`;
      g.beginPath(); g.arc(p.x, p.y, 0.11, 0, 7); g.fill();
    });
  }

  // ---------- particles ----------
  burst(x: number, y: number, k: string, n = 8) {
    const col = k === 'wood' ? '#c8894a' : k === 'stone' ? '#b4b0a8' : k === 'iron' ? '#7a8696' : k === 'king' ? '#ffd23a' : k === 'flag' ? '#e04a4a' : '#5a4a3a';
    for (let i = 0; i < n; i++) {
      this.particles.push({ x: x + (Math.random() - 0.5) * 0.6, y: y + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 7 + 1, life: 0, max: 0.9 + Math.random() * 0.6, size: 0.12 + Math.random() * 0.18, color: col, kind: 'chunk', rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12 });
    }
    for (let i = 0; i < 4; i++) this.smoke(x, y, 0.5);
  }
  smoke(x: number, y: number, size = 0.4) {
    this.particles.push({ x, y, vx: (Math.random() - 0.5) * 1.5, vy: Math.random() * 1.5 + 0.3, life: 0, max: 0.8 + Math.random() * 0.6, size: size * (0.7 + Math.random() * 0.6), color: 'rgba(230,225,215,', kind: 'smoke', rot: 0, spin: 0 });
  }
  sparks(x: number, y: number, n = 6) {
    for (let i = 0; i < n; i++) this.particles.push({ x, y, vx: (Math.random() - 0.5) * 9, vy: Math.random() * 6, life: 0, max: 0.35 + Math.random() * 0.3, size: 0.07, color: Math.random() < 0.5 ? '#ffe04a' : '#ff8a2a', kind: 'spark', rot: 0, spin: 0 });
  }
  explosion(x: number, y: number, r: number) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.4, size: r, color: '#fff0a0', kind: 'ring', rot: 0, spin: 0 });
    this.sparks(x, y, 22);
    for (let i = 0; i < 10; i++) this.smoke(x + (Math.random() - 0.5) * r, y + (Math.random() - 0.3) * r, 0.9);
    this.shake = Math.max(this.shake, 0.9);
  }

  particlesStep(dt: number) {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'chunk' || p.kind === 'spark') {
        p.vy -= 16 * dt;
        if (p.y < 0.05 && p.vy < 0) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; }
      } else if (p.kind === 'smoke') { p.vx *= 0.97; }
      p.rot += p.spin * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
    this.shake = Math.max(0, this.shake - dt * 2.5);
  }

  drawParticles() {
    const g = this.ctx;
    for (const p of this.particles) {
      const f = p.life / p.max;
      if (p.kind === 'chunk') {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.globalAlpha = 1 - f * f;
        g.fillStyle = p.color;
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        g.restore();
      } else if (p.kind === 'smoke') {
        g.fillStyle = p.color + (0.55 * (1 - f)).toFixed(3) + ')';
        g.beginPath(); g.arc(p.x, p.y, p.size * (1 + f), 0, 7); g.fill();
      } else if (p.kind === 'spark') {
        g.fillStyle = p.color;
        g.globalAlpha = 1 - f;
        g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill();
        g.globalAlpha = 1;
      } else {
        g.strokeStyle = `rgba(255,240,160,${1 - f})`;
        g.lineWidth = 0.25 * (1 - f) + 0.02;
        g.beginPath(); g.arc(p.x, p.y, p.size * (0.3 + f), 0, 7); g.stroke();
        g.fillStyle = `rgba(255,200,80,${0.5 * (1 - f)})`;
        g.beginPath(); g.arc(p.x, p.y, p.size * (0.3 + f * 0.7), 0, 7); g.fill();
      }
    }
  }
}
