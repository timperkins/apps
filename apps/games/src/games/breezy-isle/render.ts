// Breezy Isle drawing: isometric tiles and everything on them, all drawn in code.
import type { Ground, Obj } from './world';

export const groundHeight = (g: Ground) => (g === 'water' ? 0 : g === 'sand' ? 0.14 : 0.22);

export interface View { u: number; ox: number; oy: number } // u = tile width in px, (ox, oy) = screen spot of tile (0,0)'s top corner at sea level

/** Screen centre of a tile's top face. */
export function tileCenter(v: View, x: number, y: number, h: number) {
  return { cx: v.ox + (x - y) * v.u / 2, cy: v.oy + (x + y + 1) * v.u / 4 - h * v.u };
}

export interface Glow { x: number; y: number; r: number; c: string }

const TOPS: Record<Ground, string> = { water: '#4fc3e8', sand: '#f3dc9a', grass: '#79cf5b', path: '#e2c08a' };
const SIDES: Record<Ground, [string, string]> = {
  water: ['#2f9fcb', '#2a8fb8'],
  sand: ['#d9b56c', '#c39c55'],
  grass: ['#9a6a3e', '#835733'],
  path: ['#9a6a3e', '#835733'],
};

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh); ctx.lineTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx - hw, cy); ctx.closePath();
}

/** Point-in-diamond test, used to find which tile a tap hit. */
export function inDiamond(px: number, py: number, cx: number, cy: number, u: number) {
  return Math.abs(px - cx) / (u / 2) + Math.abs(py - cy) / (u / 4) <= 1;
}

export function drawWater(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, t: number) {
  const { cx, cy } = tileCenter(v, x, y, 0);
  const u = v.u;
  diamond(ctx, cx, cy, u / 2 + 0.5, u / 4 + 0.5);
  ctx.fillStyle = (x + y) % 2 ? '#56c6ea' : '#4fc0e6';
  ctx.fill();
  // little shimmer lines
  const s = Math.sin(t * 1.6 + x * 1.3 + y * 0.7);
  if (s > 0.55) {
    ctx.strokeStyle = `rgba(255,255,255,${(s - 0.55) * 1.2})`;
    ctx.lineWidth = Math.max(1, u / 22);
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.12, cy); ctx.quadraticCurveTo(cx, cy - u * 0.04, cx + u * 0.12, cy);
    ctx.stroke();
  }
}

/** White foam around the bottom of a land tile. */
export function drawFoam(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, t: number) {
  const { cx, cy } = tileCenter(v, x, y, 0);
  const u = v.u;
  const p = 0.5 + 0.5 * Math.sin(t * 2 + (x + y) * 0.8);
  diamond(ctx, cx, cy, u / 2 + u * (0.06 + p * 0.07), u / 4 + u * (0.03 + p * 0.035));
  ctx.fillStyle = `rgba(255,255,255,${0.45 + p * 0.25})`;
  ctx.fill();
}

export function drawBlock(ctx: CanvasRenderingContext2D, v: View, x: number, y: number, g: Ground, seed: number) {
  const u = v.u, h = groundHeight(g);
  const { cx, cy } = tileCenter(v, x, y, h);
  const hw = u / 2, hh = u / 4, depth = h * u + u * 0.06;
  // left side
  ctx.beginPath();
  ctx.moveTo(cx - hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx, cy + hh + depth); ctx.lineTo(cx - hw, cy + depth); ctx.closePath();
  ctx.fillStyle = SIDES[g][0]; ctx.fill();
  // right side
  ctx.beginPath();
  ctx.moveTo(cx + hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx, cy + hh + depth); ctx.lineTo(cx + hw, cy + depth); ctx.closePath();
  ctx.fillStyle = SIDES[g][1]; ctx.fill();
  if (g === 'grass' || g === 'path') {
    // a strip of grass over the dirt
    ctx.fillStyle = '#5fb247';
    ctx.beginPath();
    ctx.moveTo(cx - hw, cy); ctx.lineTo(cx, cy + hh); ctx.lineTo(cx + hw, cy);
    ctx.lineTo(cx + hw, cy + u * 0.06); ctx.lineTo(cx, cy + hh + u * 0.06); ctx.lineTo(cx - hw, cy + u * 0.06); ctx.closePath();
    ctx.fill();
  }
  diamond(ctx, cx, cy, hw + 0.4, hh + 0.4);
  ctx.fillStyle = g === 'grass' && (x + y) % 2 ? '#74ca57' : TOPS[g];
  ctx.fill();
  // texture specks
  const r = rand(seed);
  if (g === 'grass') {
    ctx.strokeStyle = '#5db544'; ctx.lineWidth = Math.max(1, u / 30);
    for (let i = 0; i < 3; i++) {
      const sx = cx + (r() - 0.5) * hw, sy = cy + (r() - 0.5) * hh;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - u * 0.02, sy - u * 0.05); ctx.moveTo(sx, sy); ctx.lineTo(sx + u * 0.02, sy - u * 0.05); ctx.stroke();
    }
  } else if (g === 'sand') {
    ctx.fillStyle = '#e3c57e';
    for (let i = 0; i < 4; i++) ctx.fillRect(cx + (r() - 0.5) * hw, cy + (r() - 0.5) * hh, u / 28 + 0.5, u / 28 + 0.5);
  } else if (g === 'path') {
    ctx.fillStyle = '#cfa96e';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.ellipse(cx + (r() - 0.5) * hw, cy + (r() - 0.5) * hh, u * 0.05, u * 0.025, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Tiny seeded random so tile specks don't jump around between frames. */
export function rand(seed: number) {
  let s = (seed * 9301 + 49297) % 233280 || 1;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

const HOUSE_ROOFS = ['#e9566b', '#4f8ee8', '#f59f3a', '#9b6be0'];
const HOUSE_WALLS = ['#fff4e0', '#ffe9c7', '#e9f4ff', '#fde7f0'];
const FLOWER_COLS = [['#ff6fa3', '#ffd23f'], ['#ffffff', '#ff8fb8'], ['#b38cff', '#ffe066'], ['#ff8a3d', '#fff']];
const BOAT_COLS = ['#e9566b', '#ffd23f', '#4f8ee8', '#6bd66b'];

function shadow(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number) {
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, rx / 2, 0, 0, Math.PI * 2); ctx.fill();
}

/**
 * Draws a thing standing on the tile whose top centre is (cx, cy).
 * `s` scales it (for the pop-in), `night` turns lights on, glows collect light spots for the night pass.
 */
export function drawObj(ctx: CanvasRenderingContext2D, o: Obj, cx: number, cy: number, u: number, t: number, s: number, night: boolean, glows: Glow[], seed: number) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const ol = Math.max(1, u / 28);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(40,30,50,.55)';
  ctx.lineWidth = ol;
  const sway = Math.sin(t * 1.5 + seed) * u * 0.012;
  switch (o.k) {
    case 'tree': {
      shadow(ctx, 0, 0, u * 0.2);
      ctx.fillStyle = '#8a5a32'; ctx.fillRect(-u * 0.035, -u * 0.22, u * 0.07, u * 0.22);
      const greens = ['#4fb648', '#5cc04c', '#46a845', '#62c25a'];
      ctx.fillStyle = greens[o.v % 4];
      for (const [dx, dy, r] of [[-0.09, -0.3, 0.13], [0.09, -0.3, 0.13], [0, -0.42, 0.15]]) {
        ctx.beginPath(); ctx.arc(dx * u + sway, dy * u, r * u, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(-u * 0.04 + sway, -u * 0.47, u * 0.05, 0, Math.PI * 2); ctx.fill();
      if (o.v === 3) { // apples
        ctx.fillStyle = '#ff5050';
        for (const [dx, dy] of [[-0.1, -0.3], [0.08, -0.36], [0.02, -0.25]]) { ctx.beginPath(); ctx.arc(dx * u + sway, dy * u, u * 0.025, 0, 7); ctx.fill(); }
      }
      break;
    }
    case 'pine': {
      shadow(ctx, 0, 0, u * 0.16);
      ctx.fillStyle = '#7a4e2c'; ctx.fillRect(-u * 0.03, -u * 0.12, u * 0.06, u * 0.12);
      ctx.fillStyle = o.v % 2 ? '#2f8f5b' : '#358f4e';
      for (let i = 0; i < 3; i++) {
        const y0 = -u * (0.1 + i * 0.14), w = u * (0.2 - i * 0.045);
        ctx.beginPath(); ctx.moveTo(-w + sway * i, y0); ctx.lineTo(sway * (i + 1), y0 - u * 0.22); ctx.lineTo(w + sway * i, y0); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      break;
    }
    case 'palm': {
      shadow(ctx, 0, 0, u * 0.16);
      ctx.strokeStyle = '#a0703c'; ctx.lineWidth = u * 0.06; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(u * 0.1, -u * 0.25, u * 0.04 + sway, -u * 0.48); ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.fillStyle = '#4cbf4f'; ctx.strokeStyle = 'rgba(40,30,50,.45)'; ctx.lineWidth = ol;
      const tx = u * 0.04 + sway * 2, ty = -u * 0.48;
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.75 + Math.sin(t * 2 + i + seed) * 0.05;
        const ex = tx + Math.cos(a) * u * 0.24, ey = ty + Math.sin(a) * u * 0.12 + u * 0.06;
        ctx.beginPath(); ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(a - 0.4) * u * 0.18, ty + Math.sin(a - 0.4) * u * 0.18 - u * 0.04, ex, ey);
        ctx.quadraticCurveTo(tx + Math.cos(a + 0.3) * u * 0.1, ty + Math.sin(a + 0.3) * u * 0.08, tx, ty);
        ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = '#7a4a22';
      ctx.beginPath(); ctx.arc(tx - u * 0.02, ty + u * 0.03, u * 0.025, 0, 7); ctx.arc(tx + u * 0.03, ty + u * 0.03, u * 0.025, 0, 7); ctx.fill();
      break;
    }
    case 'flowers': {
      const [petal, mid] = FLOWER_COLS[o.v % 4];
      const r = rand(seed + 7);
      for (let i = 0; i < 6; i++) {
        const fx = (r() - 0.5) * u * 0.5, fy = (r() - 0.5) * u * 0.22;
        const bob = Math.sin(t * 2 + i + seed) * u * 0.006;
        ctx.strokeStyle = '#3f9a3a'; ctx.lineWidth = ol;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - u * 0.07); ctx.stroke();
        ctx.fillStyle = petal;
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(fx + Math.cos(a) * u * 0.025 + bob, fy - u * 0.08 + Math.sin(a) * u * 0.025, u * 0.022, 0, 7); ctx.fill();
        }
        ctx.fillStyle = mid; ctx.beginPath(); ctx.arc(fx + bob, fy - u * 0.08, u * 0.017, 0, 7); ctx.fill();
      }
      break;
    }
    case 'bush': {
      shadow(ctx, 0, 0, u * 0.18);
      ctx.fillStyle = '#4fae46';
      for (const [dx, dy, r] of [[-0.1, -0.07, 0.09], [0.1, -0.07, 0.09], [0, -0.12, 0.11]]) {
        ctx.beginPath(); ctx.arc(dx * u, dy * u, r * u, 0, 7); ctx.fill(); ctx.stroke();
      }
      if (o.v % 2 === 0) { ctx.fillStyle = '#ff5d8a'; for (const [dx, dy] of [[-0.08, -0.1], [0.06, -0.16], [0.11, -0.06]]) { ctx.beginPath(); ctx.arc(dx * u, dy * u, u * 0.02, 0, 7); ctx.fill(); } }
      break;
    }
    case 'rock': {
      shadow(ctx, 0, 0, u * 0.17);
      ctx.fillStyle = '#9aa0ad';
      ctx.beginPath();
      ctx.moveTo(-u * 0.17, 0); ctx.lineTo(-u * 0.13, -u * 0.12); ctx.lineTo(-u * 0.02, -u * 0.18); ctx.lineTo(u * 0.12, -u * 0.13); ctx.lineTo(u * 0.17, 0);
      ctx.quadraticCurveTo(0, u * 0.05, -u * 0.17, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#c0c6d1';
      ctx.beginPath(); ctx.moveTo(-u * 0.11, -u * 0.11); ctx.lineTo(-u * 0.02, -u * 0.16); ctx.lineTo(u * 0.04, -u * 0.1); ctx.closePath(); ctx.fill();
      if (o.v === 1) { ctx.fillStyle = '#6fbf5a'; ctx.beginPath(); ctx.ellipse(u * 0.06, -u * 0.12, u * 0.05, u * 0.02, 0, 0, 7); ctx.fill(); }
      break;
    }
    case 'house': {
      shadow(ctx, 0, u * 0.02, u * 0.3);
      const wall = HOUSE_WALLS[o.v % 4], roof = HOUSE_ROOFS[o.v % 4];
      const w = u * 0.27, d = u * 0.135, hgt = u * 0.24;
      // walls: left face and right face of a box
      ctx.fillStyle = shade(wall, -0.06);
      ctx.beginPath(); ctx.moveTo(-w, -d * 0); ctx.lineTo(0, d); ctx.lineTo(0, d - hgt); ctx.lineTo(-w, -hgt); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(wall, -0.16);
      ctx.beginPath(); ctx.moveTo(w, 0); ctx.lineTo(0, d); ctx.lineTo(0, d - hgt); ctx.lineTo(w, -hgt); ctx.closePath(); ctx.fill(); ctx.stroke();
      // door on the left face
      ctx.fillStyle = '#9a6234';
      ctx.beginPath(); ctx.moveTo(-w * 0.42, d * 0.58); ctx.lineTo(-w * 0.16, d * 0.84); ctx.lineTo(-w * 0.16, d * 0.84 - hgt * 0.55); ctx.lineTo(-w * 0.42, d * 0.58 - hgt * 0.55); ctx.closePath(); ctx.fill();
      // windows
      const win = night ? '#ffd966' : '#9fdcff';
      ctx.fillStyle = win;
      const wy = -hgt * 0.62;
      ctx.beginPath(); ctx.moveTo(-w * 0.85, wy + d * 0.15 * 0); ctx.lineTo(-w * 0.62, wy + d * 0.23); ctx.lineTo(-w * 0.62, wy + d * 0.23 + hgt * 0.28); ctx.lineTo(-w * 0.85, wy + hgt * 0.28); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.3, wy + d * 0.7 - hgt * 0.02); ctx.lineTo(w * 0.7, wy + d * 0.3 - hgt * 0.02); ctx.lineTo(w * 0.7, wy + d * 0.3 + hgt * 0.26); ctx.lineTo(w * 0.3, wy + d * 0.7 + hgt * 0.26); ctx.closePath(); ctx.fill();
      if (night) { glows.push({ x: cx - w * 0.7 * s, y: cy + wy * s + hgt * 0.2 * s, r: u * 0.35, c: '255,210,90' }); glows.push({ x: cx + w * 0.5 * s, y: cy + wy * s + hgt * 0.25 * s, r: u * 0.35, c: '255,210,90' }); }
      // roof
      ctx.fillStyle = roof;
      const ry = -hgt, peak = -hgt - u * 0.2;
      ctx.beginPath(); ctx.moveTo(-w - u * 0.04, ry + u * 0.01); ctx.lineTo(-w * 0.5, peak - d * 0.5); ctx.lineTo(w * 0.5, peak - d * 0.5 * 0 - d * 0.5 + d * 0); ctx.lineTo(0, ry + d + u * 0.02); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = shade(roof, -0.18);
      ctx.beginPath(); ctx.moveTo(0, ry + d + u * 0.02); ctx.lineTo(w * 0.5, peak - d * 0.5); ctx.lineTo(w + u * 0.04, ry + u * 0.01); ctx.closePath(); ctx.fill(); ctx.stroke();
      // chimney
      ctx.fillStyle = '#b9837a'; ctx.fillRect(w * 0.45, peak - d * 0.2, u * 0.06, u * 0.1);
      if (!night || true) {
        const sm = (t * 0.6 + seed * 0.13) % 1;
        ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - sm)})`;
        ctx.beginPath(); ctx.arc(w * 0.48 + sm * u * 0.08, peak - d * 0.2 - sm * u * 0.25, u * (0.025 + sm * 0.03), 0, 7); ctx.fill();
      }
      break;
    }
    case 'windmill': {
      shadow(ctx, 0, 0, u * 0.2);
      ctx.fillStyle = '#f1e3c9';
      ctx.beginPath(); ctx.moveTo(-u * 0.14, 0); ctx.lineTo(-u * 0.08, -u * 0.5); ctx.lineTo(u * 0.08, -u * 0.5); ctx.lineTo(u * 0.14, 0); ctx.quadraticCurveTo(0, u * 0.06, -u * 0.14, 0); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d6c4a4';
      ctx.beginPath(); ctx.moveTo(0, u * 0.03); ctx.lineTo(u * 0.14, 0); ctx.lineTo(u * 0.08, -u * 0.5); ctx.lineTo(0, -u * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c0504d';
      ctx.beginPath(); ctx.moveTo(-u * 0.11, -u * 0.5); ctx.lineTo(0, -u * 0.64); ctx.lineTo(u * 0.11, -u * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9a6234'; ctx.fillRect(-u * 0.035, -u * 0.12, u * 0.07, u * 0.12);
      // sails
      ctx.save(); ctx.translate(0, -u * 0.46); ctx.rotate(t * 1.2 + seed);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(u * 0.02, -u * 0.035, u * 0.26, u * 0.07); ctx.strokeRect(u * 0.02, -u * 0.035, u * 0.26, u * 0.07);
      }
      ctx.fillStyle = '#7a4a22'; ctx.beginPath(); ctx.arc(0, 0, u * 0.03, 0, 7); ctx.fill();
      ctx.restore();
      break;
    }
    case 'lighthouse': {
      shadow(ctx, 0, 0, u * 0.18);
      const H = u * 0.72;
      for (let i = 0; i < 4; i++) {
        const y0 = -i * H / 4, y1 = -(i + 1) * H / 4;
        const w0 = u * (0.13 - i * 0.015), w1 = u * (0.13 - (i + 1) * 0.015);
        ctx.fillStyle = i % 2 ? '#ffffff' : '#e9566b';
        ctx.beginPath(); ctx.moveTo(-w0, y0); ctx.lineTo(-w1, y1); ctx.lineTo(w1, y1); ctx.lineTo(w0, y0); ctx.closePath(); ctx.fill();
      }
      ctx.beginPath(); ctx.moveTo(-u * 0.13, 0); ctx.lineTo(-u * 0.07, -H); ctx.lineTo(u * 0.07, -H); ctx.lineTo(u * 0.13, 0); ctx.stroke();
      ctx.fillStyle = '#3d3d55'; ctx.fillRect(-u * 0.1, -H - u * 0.02, u * 0.2, u * 0.03);
      ctx.fillStyle = night ? '#fff3a0' : '#bfe9ff'; ctx.fillRect(-u * 0.06, -H - u * 0.12, u * 0.12, u * 0.1); ctx.strokeRect(-u * 0.06, -H - u * 0.12, u * 0.12, u * 0.1);
      ctx.fillStyle = '#e9566b'; ctx.beginPath(); ctx.moveTo(-u * 0.08, -H - u * 0.12); ctx.lineTo(0, -H - u * 0.2); ctx.lineTo(u * 0.08, -H - u * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
      if (night) {
        const lx = cx, ly = cy + (-H - u * 0.07) * s;
        glows.push({ x: lx, y: ly, r: u * 0.6, c: '255,240,150' });
        glows.push({ x: lx, y: ly, r: 0, c: 'beam:' + (t * 0.9 + seed) });
      }
      break;
    }
    case 'campfire': {
      ctx.fillStyle = '#8f8a85';
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; ctx.beginPath(); ctx.ellipse(Math.cos(a) * u * 0.13, Math.sin(a) * u * 0.065, u * 0.035, u * 0.025, 0, 0, 7); ctx.fill(); }
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = u * 0.04; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-u * 0.08, u * 0.01); ctx.lineTo(u * 0.08, -u * 0.03); ctx.moveTo(-u * 0.07, -u * 0.03); ctx.lineTo(u * 0.08, u * 0.02); ctx.stroke();
      ctx.lineCap = 'butt';
      const f = 1 + Math.sin(t * 13 + seed) * 0.08 + Math.sin(t * 7.3) * 0.06;
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.moveTo(-u * 0.07, -u * 0.01); ctx.quadraticCurveTo(-u * 0.06, -u * 0.12 * f, 0, -u * 0.2 * f); ctx.quadraticCurveTo(u * 0.06, -u * 0.12 * f, u * 0.07, -u * 0.01); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.moveTo(-u * 0.035, -u * 0.01); ctx.quadraticCurveTo(-u * 0.03, -u * 0.07 * f, 0, -u * 0.12 * f); ctx.quadraticCurveTo(u * 0.03, -u * 0.07 * f, u * 0.035, -u * 0.01); ctx.closePath(); ctx.fill();
      glows.push({ x: cx, y: cy - u * 0.08 * s, r: u * (night ? 0.9 : 0.3) * f, c: '255,150,60' });
      break;
    }
    case 'boat': {
      const bob = Math.sin(t * 1.8 + seed) * u * 0.02;
      ctx.translate(0, bob);
      ctx.rotate(Math.sin(t * 1.3 + seed) * 0.05);
      ctx.fillStyle = BOAT_COLS[o.v % 4];
      ctx.beginPath(); ctx.moveTo(-u * 0.24, -u * 0.06); ctx.lineTo(u * 0.24, -u * 0.06); ctx.quadraticCurveTo(u * 0.18, u * 0.06, 0, u * 0.06); ctx.quadraticCurveTo(-u * 0.18, u * 0.06, -u * 0.24, -u * 0.06); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(-u * 0.22, -u * 0.06, u * 0.44, u * 0.025);
      ctx.strokeStyle = '#7a4a22'; ctx.lineWidth = u * 0.025;
      ctx.beginPath(); ctx.moveTo(0, -u * 0.06); ctx.lineTo(0, -u * 0.42); ctx.stroke();
      ctx.lineWidth = ol; ctx.strokeStyle = 'rgba(40,30,50,.45)';
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.moveTo(u * 0.015, -u * 0.4); ctx.quadraticCurveTo(u * 0.2, -u * 0.25, u * 0.18, -u * 0.1); ctx.lineTo(u * 0.015, -u * 0.1); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = BOAT_COLS[(o.v + 1) % 4];
      ctx.beginPath(); ctx.moveTo(0, -u * 0.42); ctx.lineTo(-u * 0.08, -u * 0.39); ctx.lineTo(0, -u * 0.36); ctx.closePath(); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + c * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

const SHIRTS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#69db7c', '#b197fc', '#ff922b'];
const SKINS = ['#f1c9a0', '#d9a273', '#a86b43', '#f6d7b8', '#7c4a2b'];
const HAIRS = ['#3b2a1a', '#e8c26a', '#16141a', '#a5502a', '#6b4a2b'];

export function drawIslander(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, look: number, walking: number, flip: boolean) {
  const hop = Math.abs(Math.sin(walking * Math.PI * 2)) * u * 0.03;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(0, 0, u * 0.07, u * 0.035, 0, 0, 7); ctx.fill();
  ctx.translate(0, -hop);
  ctx.strokeStyle = 'rgba(40,30,50,.6)'; ctx.lineWidth = Math.max(1, u / 30);
  // legs
  ctx.fillStyle = '#3d4a7a';
  const leg = Math.sin(walking * Math.PI * 2) * u * 0.015;
  ctx.fillRect(-u * 0.035 + leg, -u * 0.07, u * 0.028, u * 0.07);
  ctx.fillRect(u * 0.008 - leg, -u * 0.07, u * 0.028, u * 0.07);
  // body
  ctx.fillStyle = SHIRTS[look % SHIRTS.length];
  ctx.beginPath(); ctx.roundRect(-u * 0.05, -u * 0.16, u * 0.1, u * 0.1, u * 0.03); ctx.fill(); ctx.stroke();
  // head
  ctx.fillStyle = SKINS[(look >> 2) % SKINS.length];
  ctx.beginPath(); ctx.arc(0, -u * 0.21, u * 0.055, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = HAIRS[(look >> 4) % HAIRS.length];
  ctx.beginPath(); ctx.arc(0, -u * 0.225, u * 0.056, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.arc(u * 0.022, -u * 0.21, u * 0.009, 0, 7); ctx.fill();
  ctx.restore();
}

/** A small preview of a tool, drawn into a toolbar button canvas. */
export function drawToolIcon(cv: HTMLCanvasElement, tool: string) {
  const ctx = cv.getContext('2d')!;
  const W = cv.width, u = W * 0.62;
  ctx.clearRect(0, 0, W, W);
  const v: View = { u, ox: W / 2, oy: W * 0.5 };
  const g: Ground = tool === 'water' || tool === 'boat' ? 'water' : tool === 'sand' || tool === 'palm' || tool === 'lighthouse' ? 'sand' : tool === 'path' ? 'path' : 'grass';
  if (tool === 'erase') {
    ctx.font = `${W * 0.55}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('🧹', W / 2, W / 2);
    return;
  }
  const tall = ['tree', 'pine', 'palm', 'house', 'windmill', 'lighthouse', 'boat'].includes(tool);
  v.oy = tall ? W * 0.48 : W * 0.28;
  if (g === 'water') { drawWater(ctx, v, 0, 0, 0); } else drawBlock(ctx, v, 0, 0, g, 3);
  if (!['grass', 'sand', 'path', 'water'].includes(tool)) {
    const { cx, cy } = tileCenter(v, 0, 0, groundHeight(g));
    const k = tool === 'lighthouse' ? 0.7 : tool === 'windmill' ? 0.85 : 1;
    drawObj(ctx, { k: tool as Obj['k'], v: 0 }, cx, cy, u, 0, k, false, [], 5);
  }
}
