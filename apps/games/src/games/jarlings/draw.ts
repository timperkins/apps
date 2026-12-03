// Drawing: the Jarlings themselves (made from simple shapes), the map tiles and the people.
import type { Look } from './data';

type Ctx = CanvasRenderingContext2D;

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  const r = c((n >> 16) & 255), g = c((n >> 8) & 255), b = c(n & 255);
  return `rgb(${r},${g},${b})`;
}

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke = true, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) ctx.stroke();
}

/** Where the head is, for each body shape (in the 100x100 box). */
function headOf(body: Look['body']) {
  switch (body) {
    case 'tall': return { x: 50, y: 32, r: 20 };
    case 'long': return { x: 30, y: 50, r: 18 };
    case 'bird': return { x: 50, y: 50, r: 22 };
    case 'bug': return { x: 50, y: 50, r: 20 };
    case 'blob': return { x: 50, y: 60, r: 24 };
    default: return { x: 50, y: 56, r: 26 };
  }
}

/**
 * Draws a Jarling into a 100x100 box at (x, y) scaled to `size` pixels.
 * `t` is time in seconds, for a little idle bounce. `flip` faces it right.
 */
export function drawCreature(ctx: Ctx, look: Look, x: number, y: number, size: number, t = 0, flip = false) {
  ctx.save();
  ctx.translate(x + size / 2, y);
  const k = (size / 100) * (look.size ?? 1);
  ctx.scale(flip ? -k : k, k);
  ctx.translate(-50, 0);
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2a1d33';
  // shadow sits still while the body bobs
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(50, 94, 30, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = Math.sin(t * 3) * 2 + (look.wings && (look.body === 'bug' || look.body === 'bird') ? Math.sin(t * 6) * 2 - 4 : 0);
  ctx.translate(0, bob);

  const c = look.color;
  const dark = shade(c, -0.18);
  const h = headOf(look.body);

  // wings go behind
  if (look.wings) {
    const flap = Math.sin(t * (look.body === 'bug' ? 18 : 7)) * 0.25;
    if (look.body === 'bug') {
      ctx.globalAlpha = 0.75;
      ell(ctx, 30, 44, 18, 11, '#eaf8ff', true, -0.6 - flap);
      ell(ctx, 70, 44, 18, 11, '#eaf8ff', true, 0.6 + flap);
      ctx.globalAlpha = 1;
    } else {
      ell(ctx, 24, 60, 16, 9, dark, true, -0.7 - flap);
      ell(ctx, 76, 60, 16, 9, dark, true, 0.7 + flap);
    }
  }

  // tail goes behind
  drawTail(ctx, look, t);

  // body
  switch (look.body) {
    case 'blob': {
      ctx.beginPath();
      ctx.moveTo(50, 34);
      ctx.bezierCurveTo(78, 40, 84, 90, 50, 90);
      ctx.bezierCurveTo(16, 90, 22, 40, 50, 34);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.stroke();
      ell(ctx, 50, 74, 18, 12, look.belly, false);
      break;
    }
    case 'round': {
      ell(ctx, 36, 88, 9, 5, dark);
      ell(ctx, 64, 88, 9, 5, dark);
      ell(ctx, 50, 60, 30, 28, c);
      ell(ctx, 50, 70, 18, 14, look.belly, false);
      break;
    }
    case 'tall': {
      ell(ctx, 38, 88, 9, 5, dark);
      ell(ctx, 62, 88, 9, 5, dark);
      ell(ctx, 50, 66, 24, 24, c);
      ell(ctx, 50, 70, 14, 16, look.belly, false);
      ell(ctx, 28, 64, 6, 10, dark, true, 0.4);
      ell(ctx, 72, 64, 6, 10, dark, true, -0.4);
      ell(ctx, h.x, h.y, h.r, h.r * 0.92, c);
      break;
    }
    case 'long': {
      for (const lx of [36, 52, 68, 80]) ell(ctx, lx, 86, 5, 5, dark);
      ell(ctx, 58, 70, 32, 16, c);
      ell(ctx, 58, 76, 22, 7, look.belly, false);
      ell(ctx, h.x, h.y, h.r, h.r * 0.9, c);
      break;
    }
    case 'bird': {
      ctx.beginPath();
      ctx.moveTo(42, 82); ctx.lineTo(40, 92); ctx.moveTo(58, 82); ctx.lineTo(60, 92);
      ctx.strokeStyle = '#e0902a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#2a1d33'; ctx.lineWidth = 2.5;
      ell(ctx, 50, 62, 26, 24, c);
      ell(ctx, 50, 70, 15, 12, look.belly, false);
      break;
    }
    case 'bug': {
      ell(ctx, 50, 66, 24, 22, c);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(50, 66, 24, 22, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = look.belly;
      for (const sy of [70, 80]) ctx.fillRect(20, sy, 60, 5);
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(50, 66, 24, 22, 0, 0, Math.PI * 2); ctx.stroke();
      ell(ctx, h.x, h.y, h.r * 0.8, h.r * 0.75, c);
      break;
    }
  }

  // spots
  if (look.spots) {
    ctx.fillStyle = look.spots;
    const sx = look.body === 'long' ? 62 : 50;
    const sy = look.body === 'long' ? 64 : look.body === 'tall' ? 60 : 56;
    for (const [dx, dy, r] of [[-14, -6, 3.5], [12, -10, 3], [16, 6, 2.6], [-18, 8, 2.4]]) {
      ctx.beginPath();
      ctx.arc(sx + dx, sy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTop(ctx, look, h, t);
  drawFace(ctx, look, h, t);
  ctx.restore();
}

function drawTail(ctx: Ctx, look: Look, t: number) {
  const tx = look.body === 'long' ? 88 : 76;
  const ty = look.body === 'long' ? 66 : 74;
  const wag = Math.sin(t * 4) * 0.2;
  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(wag);
  switch (look.tail) {
    case 'flame':
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.quadraticCurveTo(14, 0, 16, -16); ctx.stroke();
      flame(ctx, 16, -18, 9, t);
      break;
    case 'leaf':
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(10, -2, 14, -12); ctx.stroke();
      leaf(ctx, 16, -18, 9, 0.6);
      break;
    case 'fin':
      ctx.beginPath(); ctx.moveTo(-2, -6); ctx.lineTo(18, -16); ctx.lineTo(14, 2); ctx.lineTo(18, 14); ctx.lineTo(-2, 6); ctx.closePath();
      ctx.fillStyle = shade(look.color, 0.12); ctx.fill(); ctx.stroke();
      break;
    case 'bolt':
      ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(10, -8); ctx.lineTo(6, -2); ctx.lineTo(18, -10); ctx.lineTo(10, 6); ctx.lineTo(13, 0); ctx.closePath();
      ctx.fillStyle = '#ffd23a'; ctx.fill(); ctx.stroke();
      break;
    case 'stub':
      ell(ctx, 4, 0, 7, 5, shade(look.color, -0.1));
      break;
    case 'curl':
      ctx.beginPath(); ctx.moveTo(-2, 0); ctx.bezierCurveTo(14, -2, 18, -16, 8, -16); ctx.bezierCurveTo(2, -16, 4, -8, 10, -10);
      ctx.lineWidth = 5; ctx.strokeStyle = shade(look.color, -0.1); ctx.stroke(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#2a1d33';
      break;
  }
  ctx.restore();
}

function flame(ctx: Ctx, x: number, y: number, r: number, t: number) {
  const f = 1 + Math.sin(t * 12) * 0.12;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.8 * f);
  ctx.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r * 0.8);
  ctx.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.8 * f);
  ctx.fillStyle = '#ff7a1a'; ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y - r * f);
  ctx.quadraticCurveTo(x + r * 0.5, y, x, y + r * 0.5);
  ctx.quadraticCurveTo(x - r * 0.5, y, x, y - r * f);
  ctx.fillStyle = '#ffe27a'; ctx.fill();
}

function leaf(ctx: Ctx, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, r * 1.4);
  ctx.quadraticCurveTo(r, 0, 0, -r * 1.4);
  ctx.quadraticCurveTo(-r, 0, 0, r * 1.4);
  ctx.fillStyle = '#7fd85a'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, r * 1.2); ctx.lineTo(0, -r); ctx.lineWidth = 1.2; ctx.stroke(); ctx.lineWidth = 2.5;
  ctx.restore();
}

function drawTop(ctx: Ctx, look: Look, h: { x: number; y: number; r: number }, t: number) {
  const top = h.y - h.r * 0.9;
  const c = look.color;
  switch (look.top) {
    case 'pointy':
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(h.x + s * h.r * 0.25, top + 4); ctx.lineTo(h.x + s * h.r * 0.75, top - 14); ctx.lineTo(h.x + s * h.r * 0.85, top + 10); ctx.closePath();
        ctx.fillStyle = c; ctx.fill(); ctx.stroke();
      }
      break;
    case 'round':
      ell(ctx, h.x - h.r * 0.7, top + 4, 8, 8, shade(c, -0.1));
      ell(ctx, h.x + h.r * 0.7, top + 4, 8, 8, shade(c, -0.1));
      break;
    case 'horns':
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(h.x + s * h.r * 0.3, top + 6); ctx.quadraticCurveTo(h.x + s * h.r * 0.9, top - 4, h.x + s * h.r * 0.9, top - 16); ctx.lineTo(h.x + s * h.r * 0.65, top + 8); ctx.closePath();
        ctx.fillStyle = '#fff2c8'; ctx.fill(); ctx.stroke();
      }
      break;
    case 'antenna':
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(h.x + s * 5, top + 4); ctx.quadraticCurveTo(h.x + s * 8, top - 10, h.x + s * 14, top - 14); ctx.stroke();
        ell(ctx, h.x + s * 14, top - 14, 3.5, 3.5, look.belly === '#3a3a3a' || look.belly === '#2a2a40' ? '#ffe46a' : look.belly);
      }
      break;
    case 'leaf':
      ctx.beginPath(); ctx.moveTo(h.x, top + 4); ctx.lineTo(h.x + 2, top - 6); ctx.stroke();
      leaf(ctx, h.x + 8, top - 10, 7, 0.9 + Math.sin(t * 2) * 0.1);
      break;
    case 'flame':
      flame(ctx, h.x, top + 2, 9, t);
      break;
    case 'crystal':
      for (const [dx, hgt] of [[-10, 12], [0, 18], [10, 12]]) {
        ctx.beginPath();
        ctx.moveTo(h.x + dx - 5, top + 6); ctx.lineTo(h.x + dx, top + 6 - hgt); ctx.lineTo(h.x + dx + 5, top + 6); ctx.closePath();
        ctx.fillStyle = '#c8f4ff'; ctx.fill(); ctx.stroke();
      }
      break;
    case 'mushroom': {
      ctx.beginPath();
      ctx.ellipse(h.x, top + 4, h.r * 1.25, h.r * 0.75, 0, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#e8463a'; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const [dx, dy, r] of [[-12, -6, 4], [4, -12, 3.5], [16, -4, 3]]) { ctx.beginPath(); ctx.arc(h.x + dx, top + 4 + dy, r, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'fin':
      ctx.beginPath(); ctx.moveTo(h.x - 8, top + 6); ctx.quadraticCurveTo(h.x + 2, top - 18, h.x + 12, top + 6); ctx.closePath();
      ctx.fillStyle = shade(c, 0.15); ctx.fill(); ctx.stroke();
      break;
  }
}

function drawFace(ctx: Ctx, look: Look, h: { x: number; y: number; r: number }, t: number) {
  const ey = h.y - 2;
  const gap = h.r * 0.4;
  const blink = Math.sin(t * 1.3) > 0.985;
  const er = look.eyes === 'big' ? 6 : 4.5;
  for (const s of [-1, 1]) {
    const ex = h.x + s * gap;
    if (blink || look.eyes === 'happy') {
      ctx.beginPath();
      ctx.arc(ex, ey + 1, er * 0.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 2.5;
      continue;
    }
    ell(ctx, ex, ey, er, er * 1.1, '#fff', false);
    ell(ctx, ex + 1, ey + 1, er * 0.6, er * 0.7, '#1a1220', false);
    ell(ctx, ex + 2, ey - 1, er * 0.22, er * 0.22, '#fff', false);
    if (look.eyes === 'sleepy') {
      ctx.fillStyle = look.color;
      ctx.fillRect(ex - er - 1, ey - er * 1.3, er * 2 + 2, er * 1.1);
      ctx.beginPath(); ctx.moveTo(ex - er, ey - er * 0.2); ctx.lineTo(ex + er, ey - er * 0.2); ctx.stroke();
    }
    if (look.eyes === 'angry') {
      ctx.beginPath(); ctx.moveTo(ex - s * er * 1.2, ey - er * 1.7); ctx.lineTo(ex + s * er * 0.9, ey - er * 0.9); ctx.lineWidth = 3; ctx.stroke(); ctx.lineWidth = 2.5;
    }
  }
  // mouth / beak
  if (look.body === 'bird') {
    ctx.beginPath(); ctx.moveTo(h.x - 5, ey + 8); ctx.lineTo(h.x + 5, ey + 8); ctx.lineTo(h.x, ey + 15); ctx.closePath();
    ctx.fillStyle = '#ffb02a'; ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(h.x, ey + 9, 4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  // cheeks
  ctx.fillStyle = 'rgba(255,110,140,.45)';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(h.x + s * (gap + 7), ey + 8, 4, 2.6, 0, 0, Math.PI * 2); ctx.fill(); }
}

/** A little canvas picture of a Jarling (for menus and the battle screen). */
export function creatureCanvas(look: Look, px: number, flip = false, silhouette = false): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(px * dpr);
  cv.style.width = cv.style.height = `${px}px`;
  const ctx = cv.getContext('2d')!;
  ctx.scale(dpr, dpr);
  drawCreature(ctx, look, px * 0.08, px * 0.1, px * 0.84, 0, flip);
  if (silhouette) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#2a2440';
    ctx.fillRect(0, 0, px, px);
  }
  return cv;
}

// ---------- map tiles ----------

function hash(x: number, y: number) {
  let n = x * 374761393 + y * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

const GROUND: Record<string, string> = {
  '.': '#8fd46a', ',': '#7cc85a', ';': '#4f9a48', f: '#8fd46a', T: '#3f8a3e', c: '#4a4058', ':': '#4a4058', '#': '#3a3248',
  a: '#6a5a58', '^': '#6a5a58', L: '#e8501a', '~': '#3d8be0', b: '#3d8be0', H: '#8fd46a', D: '#8fd46a', S: '#8fd46a', W: '#8fd46a', s: '#8fd46a',
};

/** pass 0 draws the ground; pass 1 draws houses, the well and signs on top of everything. */
export function drawTile(ctx: Ctx, t: string, tx: number, ty: number, px: number, py: number, s: number, time: number, up: (dx: number, dy: number) => string, pass: 0 | 1) {
  if (pass === 1) {
    drawObject(ctx, t, px, py, s, time, up);
    return;
  }
  ctx.fillStyle = GROUND[t] ?? '#000';
  ctx.fillRect(px, py, s + 0.5, s + 0.5);
  const r = hash(tx, ty);
  const u = s / 16;
  switch (t) {
    case '.':
    case 'H': case 'D': case 'S': case 'W': case 's':
      if (r < 0.3) { ctx.fillStyle = '#7fc45c'; ctx.fillRect(px + r * 30 * u % (12 * u), py + 8 * u, u, 2 * u); ctx.fillRect(px + 10 * u, py + 4 * u, u, 2 * u); }
      break;
    case 'f':
      for (const [dx, dy, col] of [[4, 5, '#ff7ab8'], [11, 9, '#ffe066'], [6, 12, '#fff']] as const) {
        ctx.fillStyle = col; ctx.fillRect(px + dx * u, py + dy * u, 2 * u, 2 * u);
      }
      break;
    case ',':
    case ';':
    case '^': {
      const blade = t === ',' ? '#4f9a3a' : t === ';' ? '#2f6a2c' : '#a33a2a';
      const tip = t === ',' ? '#9be070' : t === ';' ? '#6fbf58' : '#e86a3a';
      const sway = Math.sin(time * 2 + tx * 0.7 + ty) * u;
      for (let i = 0; i < 4; i++) {
        const bx = px + (2 + i * 4) * u, by = py + (i % 2 ? 14 : 9) * u;
        ctx.fillStyle = blade;
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 1.5 * u + sway, by - 7 * u); ctx.lineTo(bx + 3 * u, by); ctx.fill();
        ctx.fillStyle = tip; ctx.fillRect(bx + 1 * u + sway, by - 7 * u, u, 2 * u);
      }
      break;
    }
    case 'T': {
      ctx.fillStyle = '#5a3a20'; ctx.fillRect(px + 6.5 * u, py + 10 * u, 3 * u, 6 * u);
      ctx.fillStyle = ty < 39 && ty >= 24 ? '#245c30' : '#2f7a34';
      ctx.beginPath(); ctx.arc(px + 8 * u, py + 7 * u, 7 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ty < 39 && ty >= 24 ? '#307a3c' : '#43a046';
      ctx.beginPath(); ctx.arc(px + 6 * u, py + 5 * u, 3.5 * u, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case '#': {
      ctx.fillStyle = '#4e4560'; ctx.fillRect(px + u, py + u, 14 * u, 13 * u);
      ctx.fillStyle = '#625878'; ctx.fillRect(px + 2 * u, py + 2 * u, 6 * u, 5 * u);
      if (r < 0.15) { ctx.fillStyle = '#7fe8ff'; ctx.fillRect(px + 10 * u, py + 8 * u, 2 * u, 3 * u); }
      break;
    }
    case 'c':
    case ':':
      if (r < 0.25) { ctx.fillStyle = '#3e3550'; ctx.fillRect(px + 4 * u, py + 6 * u, 3 * u, 2 * u); }
      if (t === ':') {
        ctx.fillStyle = '#5fbf8a';
        for (let i = 0; i < 4; i++) ctx.fillRect(px + (2 + i * 4) * u, py + (i % 2 ? 11 : 5) * u, 2 * u, 2 * u);
        ctx.fillStyle = `rgba(140,255,200,${0.25 + 0.2 * Math.sin(time * 2 + tx + ty)})`;
        ctx.fillRect(px + 7 * u, py + 8 * u, 2 * u, 2 * u);
      }
      break;
    case 'a':
      if (r < 0.3) { ctx.fillStyle = '#5a4a48'; ctx.fillRect(px + 3 * u, py + 9 * u, 4 * u, 2 * u); }
      break;
    case 'L': {
      const g = 0.5 + 0.5 * Math.sin(time * 3 + tx * 1.3 + ty);
      ctx.fillStyle = `rgba(255,${180 + g * 60},60,.8)`;
      ctx.fillRect(px + 3 * u, py + (5 + g * 2) * u, 5 * u, 2 * u);
      ctx.fillRect(px + 9 * u, py + (11 - g * 2) * u, 4 * u, 2 * u);
      break;
    }
    case '~': {
      const w = Math.sin(time * 2 + tx + ty * 0.5) * 2 * u;
      ctx.fillStyle = '#7fc0ff'; ctx.fillRect(px + 3 * u + w, py + 5 * u, 5 * u, u); ctx.fillRect(px + 8 * u - w, py + 11 * u, 5 * u, u);
      break;
    }
    case 'b':
      ctx.fillStyle = '#a0703a'; ctx.fillRect(px, py, s, s);
      ctx.fillStyle = '#7a5028';
      for (let i = 0; i < 4; i++) ctx.fillRect(px, py + (i * 4 + 3) * u, s, u);
      break;
  }
}

function drawObject(ctx: Ctx, t: string, px: number, py: number, s: number, time: number, up: (dx: number, dy: number) => string) {
  const u = s / 16;
  // houses: draw the whole roof once at the top-left H of each block
  if ((t === 'H' || t === 'D' || t === 'S') && up(-1, 0) !== 'H' && up(0, -1) !== 'H' && t === 'H') {
    let wdt = 0;
    while (['H', 'D', 'S'].includes(up(wdt, 0))) wdt++;
    let hgt = 0;
    while (['H', 'D', 'S'].includes(up(0, hgt))) hgt++;
    const shop = [...Array(wdt).keys()].some((i) => up(i, hgt - 1) === 'S');
    drawHouse(ctx, px, py, wdt * s, hgt * s, shop, u);
  }
  if (t === 'W') {
    ctx.fillStyle = '#9a9aa8'; ctx.beginPath(); ctx.ellipse(px + 8 * u, py + 10 * u, 7 * u, 5 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(120,240,255,${0.7 + 0.3 * Math.sin(time * 3)})`; ctx.beginPath(); ctx.ellipse(px + 8 * u, py + 9.5 * u, 5 * u, 3 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(px + 2 * u, py, 1.5 * u, 10 * u); ctx.fillRect(px + 12.5 * u, py, 1.5 * u, 10 * u);
    ctx.fillStyle = '#b5483a'; ctx.fillRect(px + u, py - 2 * u, 14 * u, 3 * u);
    ctx.fillStyle = `rgba(160,255,255,${0.5 + 0.5 * Math.sin(time * 4)})`; ctx.fillRect(px + 7 * u, py + (3 - (time * 4) % 4) * u, u, u);
  }
  if (t === 's') {
    ctx.fillStyle = '#6a4a2a'; ctx.fillRect(px + 7 * u, py + 8 * u, 2 * u, 8 * u);
    ctx.fillStyle = '#c99a5a'; ctx.fillRect(px + 2 * u, py + 3 * u, 12 * u, 7 * u);
    ctx.fillStyle = '#7a5a3a'; ctx.fillRect(px + 4 * u, py + 5 * u, 8 * u, u); ctx.fillRect(px + 4 * u, py + 7 * u, 6 * u, u);
  }
}

function drawHouse(ctx: Ctx, x: number, y: number, w: number, h: number, shop: boolean, u: number) {
  ctx.fillStyle = shop ? '#e8f0ff' : '#f2dcb8';
  ctx.fillRect(x + u, y + h * 0.42, w - 2 * u, h * 0.58);
  ctx.fillStyle = shop ? '#3a7ad0' : '#c0483a';
  ctx.beginPath();
  ctx.moveTo(x - 2 * u, y + h * 0.48);
  ctx.lineTo(x + w * 0.5, y - 4 * u);
  ctx.lineTo(x + w + 2 * u, y + h * 0.48);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.15)';
  ctx.fillRect(x + u, y + h * 0.48, w - 2 * u, 2 * u);
  // windows
  ctx.fillStyle = '#9fd8ff';
  ctx.fillRect(x + w * 0.12, y + h * 0.58, w * 0.16, h * 0.16);
  ctx.fillRect(x + w * 0.72, y + h * 0.58, w * 0.16, h * 0.16);
  // door in the middle bottom
  ctx.fillStyle = '#6a3a1a';
  ctx.fillRect(x + w * 0.4, y + h * 0.7, w * 0.2, h * 0.3);
  if (shop) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(x + w * 0.25, y + h * 0.18, w * 0.5, h * 0.18);
    ctx.fillStyle = '#3a7ad0';
    ctx.font = `900 ${Math.round(h * 0.14)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHOP', x + w / 2, y + h * 0.275);
  }
}

/** A little person seen from above-ish. `dir` 0 down, 1 left, 2 right, 3 up. */
export function drawPerson(ctx: Ctx, x: number, y: number, s: number, dir: number, hat: string, shirt: string, step: number) {
  const u = s / 16;
  const leg = Math.sin(step * Math.PI) * 1.5 * u;
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(x + 8 * u, y + 15 * u, 5 * u, 1.6 * u, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2f3a6a';
  ctx.fillRect(x + 5.5 * u, y + 11 * u + leg, 2 * u, 4 * u);
  ctx.fillRect(x + 8.5 * u, y + 11 * u - leg, 2 * u, 4 * u);
  ctx.fillStyle = shirt;
  ctx.fillRect(x + 4.5 * u, y + 6.5 * u, 7 * u, 5 * u);
  ctx.fillStyle = '#f1c9a0';
  ctx.fillRect(x + 3.5 * u, y + 7 * u - leg * 0.5, 1.5 * u, 3.5 * u);
  ctx.fillRect(x + 11 * u, y + 7 * u + leg * 0.5, 1.5 * u, 3.5 * u);
  ctx.beginPath(); ctx.arc(x + 8 * u, y + 4.5 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.arc(x + 8 * u, y + 3.6 * u, 3.6 * u, Math.PI, 0); ctx.fill();
  const brim = dir === 1 ? -2 : dir === 2 ? 2 : 0;
  if (dir !== 3) ctx.fillRect(x + (4.4 + brim) * u, y + 3.2 * u, 7.2 * u, 1.2 * u);
  if (dir !== 3) {
    ctx.fillStyle = '#1a1220';
    const ex = dir === 1 ? -1.2 : dir === 2 ? 1.2 : 0;
    if (dir !== 2) ctx.fillRect(x + (6.4 + ex) * u, y + 5 * u, u, u);
    if (dir !== 1) ctx.fillRect(x + (8.8 + ex) * u, y + 5 * u, u, u);
  }
}

/** A glowing jar. */
export function jarSvg(size = 40, glow = '#9ff4ff') {
  return `<svg viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true">
    <rect x="12" y="4" width="16" height="6" rx="2" fill="#a0703a" stroke="#2a1d33" stroke-width="2"/>
    <path d="M10 12q0-2 2-2h16q2 0 2 2v20q0 4-4 4H14q-4 0-4-4z" fill="${glow}" fill-opacity=".55" stroke="#2a1d33" stroke-width="2"/>
    <circle cx="20" cy="23" r="6" fill="#fff" opacity=".7"/><rect x="13" y="13" width="3" height="14" rx="1.5" fill="#fff" opacity=".6"/>
  </svg>`;
}
