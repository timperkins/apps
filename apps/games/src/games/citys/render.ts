// Citys: drawing helpers. Everything is drawn in code.
import type { Building, Furn } from './map';

export type Hair = 'short' | 'long' | 'bun' | 'bald' | 'curly' | 'cap';

export function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A little chibi person standing at (px, py) in pixels (feet), `s` = tile size. */
export function drawPerson(
  c: CanvasRenderingContext2D, px: number, py: number, s: number,
  colors: [string, string, string], hair: Hair, dir: number, walk: number, opts: { baby?: boolean; hat?: string } = {},
) {
  const k = opts.baby ? 0.55 : 1;
  const u = s * k;
  const bob = Math.abs(Math.sin(walk * 8)) * u * 0.04;
  c.save();
  c.translate(px, py);
  c.fillStyle = 'rgba(0,0,0,.22)';
  c.beginPath(); c.ellipse(0, 0, u * 0.28, u * 0.1, 0, 0, Math.PI * 2); c.fill();
  // legs
  const step = Math.sin(walk * 8) * u * 0.06;
  c.fillStyle = '#4a3b30';
  c.fillRect(-u * 0.13, -u * 0.22 + step, u * 0.1, u * 0.2);
  c.fillRect(u * 0.03, -u * 0.22 - step, u * 0.1, u * 0.2);
  c.translate(0, -bob);
  // body
  c.fillStyle = colors[0];
  round(c, -u * 0.2, -u * 0.55, u * 0.4, u * 0.36, u * 0.1); c.fill();
  // arms
  c.fillStyle = colors[1];
  c.beginPath(); c.arc(-u * 0.22, -u * 0.32 - step * 0.5, u * 0.06, 0, Math.PI * 2); c.arc(u * 0.22, -u * 0.32 + step * 0.5, u * 0.06, 0, Math.PI * 2); c.fill();
  // head
  const hy = -u * 0.78;
  c.fillStyle = colors[1];
  c.beginPath(); c.arc(0, hy, u * 0.24, 0, Math.PI * 2); c.fill();
  // hair
  c.fillStyle = colors[2];
  const back = dir === 3; // facing up
  if (hair === 'short' || hair === 'cap') {
    c.beginPath(); c.arc(0, hy - u * 0.04, u * 0.25, Math.PI, 0); c.fill();
    if (back) { c.beginPath(); c.arc(0, hy, u * 0.25, 0, Math.PI * 2); c.fill(); }
  } else if (hair === 'long') {
    c.beginPath(); c.arc(0, hy - u * 0.04, u * 0.26, Math.PI, 0); c.fill();
    c.fillRect(-u * 0.26, hy - u * 0.04, u * 0.1, u * 0.34); c.fillRect(u * 0.16, hy - u * 0.04, u * 0.1, u * 0.34);
    if (back) { c.fillRect(-u * 0.26, hy - u * 0.1, u * 0.52, u * 0.4); }
  } else if (hair === 'bun') {
    c.beginPath(); c.arc(0, hy - u * 0.05, u * 0.25, Math.PI, 0); c.fill();
    c.beginPath(); c.arc(0, hy - u * 0.3, u * 0.11, 0, Math.PI * 2); c.fill();
    if (back) { c.beginPath(); c.arc(0, hy, u * 0.25, 0, Math.PI * 2); c.fill(); }
  } else if (hair === 'curly') {
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      c.beginPath(); c.arc(Math.cos(a) * u * 0.22, hy + Math.sin(a) * u * 0.2 - u * 0.03, u * 0.1, 0, Math.PI * 2); c.fill();
    }
    if (back) { c.beginPath(); c.arc(0, hy, u * 0.26, 0, Math.PI * 2); c.fill(); }
  } else if (hair === 'bald') {
    c.fillRect(-u * 0.25, hy - u * 0.02, u * 0.07, u * 0.12); c.fillRect(u * 0.18, hy - u * 0.02, u * 0.07, u * 0.12);
    // beard
    if (!back) { c.beginPath(); c.arc(0, hy + u * 0.12, u * 0.15, 0, Math.PI); c.fill(); }
  }
  if (hair === 'cap' || opts.hat) {
    c.fillStyle = opts.hat ?? '#f2c14e';
    c.beginPath(); c.arc(0, hy - u * 0.08, u * 0.24, Math.PI, 0); c.fill();
    if (!back) c.fillRect(dir === 1 ? -u * 0.38 : dir === 2 ? -u * 0.06 : -u * 0.22, hy - u * 0.1, dir === 0 ? u * 0.44 : u * 0.32, u * 0.06);
  }
  // face
  if (!back) {
    const ox = dir === 1 ? -u * 0.08 : dir === 2 ? u * 0.08 : 0;
    c.fillStyle = '#2a1e18';
    c.beginPath(); c.arc(ox - u * 0.08, hy + u * 0.02, u * 0.03, 0, Math.PI * 2); c.arc(ox + u * 0.08, hy + u * 0.02, u * 0.03, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,120,120,.45)';
    c.beginPath(); c.arc(ox - u * 0.14, hy + u * 0.09, u * 0.035, 0, Math.PI * 2); c.arc(ox + u * 0.14, hy + u * 0.09, u * 0.035, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

export function round(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function emoji(c: CanvasRenderingContext2D, e: string, x: number, y: number, size: number) {
  c.font = `${Math.round(size)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(e, x, y);
}

export function drawPalm(c: CanvasRenderingContext2D, x: number, y: number, s: number, t: number, winter: boolean) {
  const sway = Math.sin(t * 1.3 + x) * s * 0.04;
  c.fillStyle = 'rgba(0,0,0,.18)';
  c.beginPath(); c.ellipse(x + s * 0.5, y + s * 0.88, s * 0.4, s * 0.14, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#8a5a32'; c.lineWidth = s * 0.14; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + s * 0.5, y + s * 0.85); c.quadraticCurveTo(x + s * 0.6, y + s * 0.2, x + s * 0.5 + sway, y - s * 0.5); c.stroke();
  c.strokeStyle = '#6e4626'; c.lineWidth = s * 0.03;
  for (let i = 0; i < 5; i++) { const yy = y + s * 0.75 - i * s * 0.25; c.beginPath(); c.moveTo(x + s * 0.44, yy); c.lineTo(x + s * 0.6, yy - s * 0.03); c.stroke(); }
  const cx = x + s * 0.5 + sway;
  const cy = y - s * 0.5;
  c.fillStyle = winter ? '#5f8f6a' : '#3f9a4a';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    c.save(); c.translate(cx, cy); c.rotate(a);
    c.beginPath(); c.ellipse(s * 0.38, s * 0.06, s * 0.42, s * 0.12, 0.35, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  if (winter) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx, cy - s * 0.08, s * 0.3, s * 0.1, 0, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#7a4a22';
  c.beginPath(); c.arc(cx - s * 0.06, cy + s * 0.08, s * 0.07, 0, Math.PI * 2); c.arc(cx + s * 0.07, cy + s * 0.1, s * 0.07, 0, Math.PI * 2); c.fill();
}

export function drawBush(c: CanvasRenderingContext2D, x: number, y: number, s: number, season: string, shaken: boolean, shake: number) {
  const dx = Math.sin(shake * 40) * shake * s * 0.15;
  c.save(); c.translate(x + dx, y);
  c.fillStyle = 'rgba(0,0,0,.2)';
  c.beginPath(); c.ellipse(s * 0.5, s * 0.85, s * 0.42, s * 0.13, 0, 0, Math.PI * 2); c.fill();
  const green = season === 'fall' ? '#9a8a3a' : season === 'winter' ? '#2f6b3f' : season === 'summer' ? '#3e8f3c' : '#4fa548';
  c.fillStyle = green;
  c.beginPath(); c.arc(s * 0.3, s * 0.55, s * 0.26, 0, Math.PI * 2); c.arc(s * 0.7, s * 0.55, s * 0.26, 0, Math.PI * 2); c.arc(s * 0.5, s * 0.35, s * 0.3, 0, Math.PI * 2); c.arc(s * 0.5, s * 0.62, s * 0.28, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.15)';
  c.beginPath(); c.arc(s * 0.42, s * 0.3, s * 0.12, 0, Math.PI * 2); c.fill();
  if (!shaken) {
    const dot = season === 'spring' ? '#ff6b8a' : season === 'summer' ? '#ffa62b' : season === 'fall' ? '#5a2a6a' : '#d8202a';
    c.fillStyle = dot;
    for (const [bx, by] of [[0.3, 0.45], [0.62, 0.32], [0.7, 0.62], [0.45, 0.6], [0.5, 0.2]]) { c.beginPath(); c.arc(s * bx, s * by, s * 0.055, 0, Math.PI * 2); c.fill(); }
    if (season === 'winter') {
      // holly leaves
      c.fillStyle = '#1d5a2c';
      for (const [bx, by] of [[0.36, 0.42], [0.66, 0.36]]) { c.beginPath(); c.ellipse(s * bx, s * by, s * 0.08, s * 0.035, 0.6, 0, Math.PI * 2); c.fill(); }
    }
  }
  if (season === 'winter') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(s * 0.5, s * 0.12, s * 0.24, s * 0.08, 0, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

export function drawBuilding(c: CanvasRenderingContext2D, b: Building, s: number, ox: number, oy: number, night: number, winter: boolean, level: number, locked: boolean) {
  const x = ox + b.x * s;
  const y = oy + b.y * s;
  const w = b.w * s;
  const h = b.h * s;
  c.fillStyle = 'rgba(0,0,0,.2)';
  c.fillRect(x + s * 0.15, y + h - s * 0.1, w, s * 0.25);
  // front wall (bottom 2 tiles)
  c.fillStyle = b.wall;
  c.fillRect(x, y + s * 1.6, w, h - s * 1.6);
  c.fillStyle = 'rgba(0,0,0,.06)';
  for (let i = 0; i < b.w * 3; i++) c.fillRect(x + hash(i, b.x) * w, y + s * 1.8 + hash(b.y, i) * (h - s * 2), s * 0.12, s * 0.06);
  // roof
  c.fillStyle = b.roof;
  round(c, x - s * 0.15, y, w + s * 0.3, s * 1.75, s * 0.2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.18)';
  c.fillRect(x - s * 0.1, y + s * 0.08, w + s * 0.2, s * 0.18);
  c.fillStyle = 'rgba(0,0,0,.18)';
  c.fillRect(x - s * 0.15, y + s * 1.55, w + s * 0.3, s * 0.2);
  if (winter) { c.fillStyle = '#fdfdff'; round(c, x - s * 0.15, y - s * 0.05, w + s * 0.3, s * 0.45, s * 0.2); c.fill(); }
  // home grows fancier as it's upgraded
  if (b.id === 'home') {
    if (level >= 1) { c.fillStyle = '#8a5a32'; c.fillRect(x + w - s * 1.1, y - s * 0.6, s * 0.5, s * 0.8); }
    if (level >= 2) { c.fillStyle = '#ffd25a'; for (let i = 0; i < b.w; i++) c.fillRect(x + i * s + s * 0.35, y + s * 1.45, s * 0.3, s * 0.12); }
    if (level >= 3) { c.fillStyle = '#ffe27a'; c.beginPath(); c.moveTo(x + w / 2, y - s * 0.7); c.lineTo(x + w / 2 + s * 0.3, y - s * 0.2); c.lineTo(x + w / 2 - s * 0.3, y - s * 0.2); c.fill(); }
  }
  // windows
  const lit = night > 0.15;
  for (let i = 0; i < b.w; i++) {
    if (b.x + i === b.door.x) continue;
    if (i % 2 === 1 || b.w <= 4) continue;
    const wx = x + i * s + s * 0.2;
    const wy = y + s * 2.1;
    c.fillStyle = '#6b4a2e'; c.fillRect(wx - s * 0.05, wy - s * 0.05, s * 0.7, s * 0.6);
    c.fillStyle = lit ? '#ffd86b' : '#9fd3ea'; c.fillRect(wx, wy, s * 0.6, s * 0.5);
    c.fillStyle = '#6b4a2e'; c.fillRect(wx + s * 0.27, wy, s * 0.05, s * 0.5);
  }
  // door
  const dx = ox + b.door.x * s;
  const dy = oy + b.door.y * s;
  c.fillStyle = '#5a3a20';
  round(c, dx + s * 0.15, dy - s * 0.25, s * 0.7, s * 1.2, s * 0.2); c.fill();
  c.fillStyle = '#8a5a32';
  round(c, dx + s * 0.22, dy - s * 0.18, s * 0.56, s * 1.1, s * 0.16); c.fill();
  c.fillStyle = '#f2c14e';
  c.beginPath(); c.arc(dx + s * 0.68, dy + s * 0.35, s * 0.05, 0, Math.PI * 2); c.fill();
  if (locked) emoji(c, '🔒', dx + s * 0.5, dy + s * 0.25, s * 0.3);
  // sign
  c.font = `800 ${Math.max(9, s * 0.28)}px ui-rounded, system-ui, sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const tw = c.measureText(b.name).width + s * 0.3;
  c.fillStyle = '#fff6e0';
  round(c, x + w / 2 - tw / 2, y + s * 0.62, tw, s * 0.42, s * 0.1); c.fill();
  c.fillStyle = '#4a3020';
  c.fillText(b.name, x + w / 2, y + s * 0.84);
}

export function drawFurn(c: CanvasRenderingContext2D, f: Furn, s: number, ox: number, oy: number, t: number) {
  const x = ox + f.x * s;
  const y = oy + f.y * s;
  const w = f.w * s;
  const h = f.h * s;
  switch (f.kind) {
    case 'rug':
      c.fillStyle = '#c2504a'; round(c, x, y, w, h, s * 0.3); c.fill();
      c.strokeStyle = '#f2c14e'; c.lineWidth = s * 0.06; round(c, x + s * 0.15, y + s * 0.15, w - s * 0.3, h - s * 0.3, s * 0.2); c.stroke();
      return;
    case 'bed':
      c.fillStyle = '#6b4a2e'; round(c, x + s * 0.05, y, w - s * 0.1, h - s * 0.05, s * 0.12); c.fill();
      c.fillStyle = '#fff'; round(c, x + s * 0.2, y + s * 0.12, w - s * 0.4, s * 0.45, s * 0.12); c.fill();
      c.fillStyle = '#5a8fd0'; round(c, x + s * 0.12, y + s * 0.6, w - s * 0.24, h - s * 0.75, s * 0.12); c.fill();
      c.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 3; i++) c.fillRect(x + s * 0.12, y + s * 0.8 + i * s * 0.3, w - s * 0.24, s * 0.06);
      return;
    case 'crib':
      c.fillStyle = '#f0d9b5'; round(c, x + s * 0.05, y + s * 0.1, w - s * 0.1, h - s * 0.15, s * 0.12); c.fill();
      c.strokeStyle = '#b5853a'; c.lineWidth = s * 0.05;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(x + s * 0.15 + i * s * 0.17, y + s * 0.1); c.lineTo(x + s * 0.15 + i * s * 0.17, y + h - s * 0.1); c.stroke(); }
      return;
    case 'counter':
      c.fillStyle = '#8a5a32'; c.fillRect(x, y + s * 0.15, w, h * 0.85);
      c.fillStyle = '#b5853a'; c.fillRect(x - s * 0.05, y, w + s * 0.1, s * 0.3);
      return;
    case 'table':
      c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(x + s * 0.1, y + h - s * 0.1, w - s * 0.1, s * 0.12);
      c.fillStyle = '#a9743f'; round(c, x + s * 0.05, y + s * 0.1, w - s * 0.1, h - s * 0.25, s * 0.1); c.fill();
      emoji(c, '🍵', x + w * 0.35, y + h * 0.4, s * 0.4);
      return;
    case 'bench':
      c.fillStyle = '#a9743f'; c.fillRect(x + s * 0.05, y + s * 0.3, w - s * 0.1, s * 0.4);
      return;
    case 'shelf': case 'books':
      c.fillStyle = '#7a4f2c'; c.fillRect(x, y, w, h);
      for (let i = 0; i < f.w * 4; i++) { c.fillStyle = ['#c2504a', '#4a6fb5', '#5ea04a', '#f2c14e'][i % 4]; c.fillRect(x + s * 0.08 + i * s * 0.23, y + s * 0.15, s * 0.16, s * 0.3); c.fillRect(x + s * 0.08 + i * s * 0.23, y + s * 0.55, s * 0.16, s * 0.3); }
      return;
  }
  const icon: Record<string, string> = { plant: '🪴', stove: '🍳', easel: '🖼️', barrel: '🛢️', chest: '🧰', ship: '⛵', gears: '⚙️', oven: '🥖', lamp: '🕯️' };
  if (f.kind === 'oven' || f.kind === 'gears' || f.kind === 'ship') { c.fillStyle = f.kind === 'oven' ? '#a8503a' : '#7a6a5a'; round(c, x + s * 0.05, y + s * 0.05, w - s * 0.1, h - s * 0.1, s * 0.12); c.fill(); }
  const bob = f.kind === 'lamp' ? Math.sin(t * 6) * s * 0.02 : 0;
  for (let i = 0; i < f.w; i++) emoji(c, icon[f.kind] ?? '❔', x + i * s + s * 0.5, y + s * 0.5 + bob, s * 0.7);
}
