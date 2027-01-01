// Tower Defence: drawing. Everything is drawn in code with thick outlines for a cartoon look.
import { towerStats } from './sim';
import { COLS, ENEMIES, ROWS, TILE, TOWER, WORLD_H, WORLD_W, type Theme, type TowerId } from './data';
import type { Enemy, Game, Tower } from './sim';

const INK = '#2b1d3a';

export interface UiState {
  hover: { col: number; row: number } | null;
  placing: TowerId | null;
  selected: Tower | null;
}

const THEMES: Record<Theme, { a: string; b: string; path: string; edge: string; deco: string[] }> = {
  meadow: { a: '#86cf5e', b: '#7cc654', path: '#ecd29a', edge: '#c39a5e', deco: ['#ff7aa8', '#fff27a', '#ffffff'] },
  desert: { a: '#f4d58f', b: '#efcd80', path: '#d7a866', edge: '#a8763f', deco: ['#5fae5a', '#c98f5a', '#e0b070'] },
  snow: { a: '#f2f8ff', b: '#e6f0fb', path: '#a9daf5', edge: '#6fa9d3', deco: ['#3f8f5f', '#ffffff', '#c8dcef'] },
  lava: { a: '#6a5560', b: '#614d58', path: '#ffa64a', edge: '#d9442a', deco: ['#ff7a2a', '#8f7683', '#ffd23f'] },
};

// A little seeded random so the scenery is the same every time.
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

/** Grass, path, scenery and the cave, drawn once per map. */
export function drawBackground(g: Game): HTMLCanvasElement {
  const S = 2; // drawn at 2x so it stays crisp
  const c = document.createElement('canvas');
  c.width = WORLD_W * S;
  c.height = WORLD_H * S;
  const ctx = c.getContext('2d')!;
  ctx.scale(S, S);
  const th = THEMES[g.map.theme];
  for (let col = 0; col < COLS; col++)
    for (let row = 0; row < ROWS; row++) {
      ctx.fillStyle = (col + row) % 2 ? th.a : th.b;
      ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
    }

  // Scenery on tiles away from the path.
  const r = rng(g.map.id.length * 7919 + 13);
  for (let i = 0; i < 90; i++) {
    const x = r() * WORLD_W;
    const y = r() * WORLD_H;
    const near = g.pathTiles.has(`${Math.floor(x / TILE)},${Math.floor(y / TILE)}`);
    if (near) continue;
    const kind = r();
    if (g.map.theme === 'meadow') {
      if (kind < 0.55) tuft(ctx, x, y, '#5fae45');
      else flower(ctx, x, y, th.deco[Math.floor(r() * th.deco.length)]);
    } else if (g.map.theme === 'desert') {
      if (kind < 0.25) cactus(ctx, x, y);
      else if (kind < 0.6) pebble(ctx, x, y, '#c9a26a');
      else tuft(ctx, x, y, '#b8a050');
    } else if (g.map.theme === 'lava') {
      if (kind < 0.7) pebble(ctx, x, y, kind < 0.35 ? '#8f7683' : '#463640');
      else flower(ctx, x, y, th.deco[Math.floor(r() * th.deco.length)]);
    } else {
      if (kind < 0.2) pine(ctx, x, y);
      else if (kind < 0.6) pebble(ctx, x, y, '#cfe0f2');
      else sparkle(ctx, x, y);
    }
  }

  // The path: a dark edge, then the fill, with rounded corners.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    g.pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x - TILE, p.y)));
  };
  ctx.strokeStyle = INK;
  ctx.lineWidth = TILE * 0.86 + 4;
  trace();
  ctx.stroke();
  ctx.strokeStyle = th.edge;
  ctx.lineWidth = TILE * 0.86;
  trace();
  ctx.stroke();
  ctx.strokeStyle = th.path;
  ctx.lineWidth = TILE * 0.68;
  trace();
  ctx.stroke();
  // Little stones / footprints along the path.
  ctx.fillStyle = th.edge;
  ctx.globalAlpha = 0.45;
  for (let d = 10; d < g.pathLen; d += 26) {
    const p = g.at(d);
    const o = (Math.sin(d * 0.37) * TILE) / 5;
    ctx.beginPath();
    ctx.ellipse(p.x + Math.sin(p.angle) * o, p.y - Math.cos(p.angle) * o, 2.2, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The thieves' cave on the edge of the map.
  const cv = g.at(0);
  const cx = Math.max(10, cv.x + TILE * 0.55);
  const cy = cv.y;
  ctx.fillStyle = '#7d7468';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, cy + 30);
  ctx.quadraticCurveTo(cx + 22, cy + 36, cx + 18, cy);
  ctx.quadraticCurveTo(cx + 14, cy - 40, 0, cy - 38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1b1324';
  ctx.beginPath();
  ctx.moveTo(0, cy + 22);
  ctx.quadraticCurveTo(cx + 8, cy + 22, cx + 4, cy);
  ctx.quadraticCurveTo(cx, cy - 24, 0, cy - 22);
  ctx.closePath();
  ctx.fill();
  // Spooky eyes in the dark.
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.ellipse(cx - 12, cy - 6, 2.4, 1.5, 0, 0, Math.PI * 2);
  ctx.ellipse(cx - 4, cy - 6, 2.4, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

function tuft(ctx: CanvasRenderingContext2D, x: number, y: number, c: string) {
  ctx.strokeStyle = c;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 4, y);
  ctx.lineTo(x - 6, y - 6);
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 8);
  ctx.moveTo(x + 4, y);
  ctx.lineTo(x + 6, y - 6);
  ctx.stroke();
}
function flower(ctx: CanvasRenderingContext2D, x: number, y: number, c: string) {
  ctx.fillStyle = c;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffcf3a';
  ctx.beginPath();
  ctx.arc(x, y, 1.8, 0, Math.PI * 2);
  ctx.fill();
}
function cactus(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = '#5fae5a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 4, y - 18, 8, 20, 4);
  ctx.roundRect(x - 11, y - 12, 6, 9, 3);
  ctx.roundRect(x + 5, y - 15, 6, 8, 3);
  ctx.fill();
  ctx.stroke();
}
function pebble(ctx: CanvasRenderingContext2D, x: number, y: number, c: string) {
  ctx.fillStyle = c;
  ctx.strokeStyle = 'rgba(43,29,58,.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(x, y, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
function pine(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.fillStyle = '#7a5a3a';
  ctx.fillRect(x - 2, y - 4, 4, 6);
  ctx.fillStyle = '#3f8f5f';
  ctx.beginPath();
  ctx.moveTo(x, y - 24);
  ctx.lineTo(x + 10, y - 3);
  ctx.lineTo(x - 10, y - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(x, y - 24);
  ctx.lineTo(x + 4, y - 16);
  ctx.lineTo(x - 4, y - 16);
  ctx.closePath();
  ctx.fill();
}
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.strokeStyle = '#b8d6f2';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 3, y);
  ctx.lineTo(x + 3, y);
  ctx.moveTo(x, y - 3);
  ctx.lineTo(x, y + 3);
  ctx.stroke();
}

/** A glowing orb. */
export function orb(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const gr = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.35, '#9ff4ff');
  gr.addColorStop(1, '#4a7dff');
  ctx.fillStyle = 'rgba(140,230,255,.25)';
  ctx.beginPath();
  ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = gr;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, r * 0.25);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawVault(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const { x, y } = g.vault;
  // Pedestal.
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 22, 44, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.fillStyle = '#b9a6d9';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 40, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d8cbef';
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 36, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // The orb pile: one orb for every 5.
  const n = Math.ceil(g.vaultOrbs / 5);
  const spots: [number, number][] = [];
  const rows = [6, 5, 4, 3, 2];
  let k = 0;
  for (let ri = 0; ri < rows.length && k < 20; ri++) {
    for (let i = 0; i < rows[ri] && k < 20; i++, k++) spots.push([x + (i - (rows[ri] - 1) / 2) * 11, y + 4 - ri * 8]);
  }
  for (let i = 0; i < Math.min(n, spots.length); i++) {
    const [ox, oy] = spots[i];
    orb(ctx, ox, oy + Math.sin(t * 2 + i) * 0.8, 5.5);
  }
  // Count.
  ctx.font = '900 13px ui-rounded, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#fff';
  const label = `${g.vaultOrbs}`;
  ctx.strokeText(label, x, y + 38);
  ctx.fillText(label, x, y + 38);
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, f: number, color: string) {
  ctx.fillStyle = INK;
  ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
  ctx.fillStyle = '#5a2030';
  ctx.fillRect(x - w / 2, y, w, 4);
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, y, w * Math.max(0, f), 4);
}

function eyes(ctx: CanvasRenderingContext2D, x: number, y: number, gap: number, r: number, look: number) {
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + s * gap, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = INK;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + s * gap + look * r * 0.4, y + r * 0.1, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, g: Game) {
  const def = ENEMIES[e.type];
  const sz = def.size * (e.mini ? 0.6 : 1) * (e.rank === 'king' ? 1.5 : 1);
  const bob = Math.abs(Math.sin(e.walk)) * 2.5;
  const look = Math.cos(e.angle) >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(e.x, e.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath();
  ctx.ellipse(0, sz * 0.7, sz, sz * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  if (e.type === 'ghost' && e.faded) ctx.globalAlpha = 0.28;
  if (e.rank) { // golden thieves glow, the king wears a crown
    ctx.fillStyle = 'rgba(255,210,60,.4)';
    ctx.beginPath();
    ctx.arc(0, -bob, sz * 1.35, 0, Math.PI * 2);
    ctx.fill();
    if (e.rank === 'king') {
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(-sz * 0.5, -sz * 1.65 - bob, sz, sz * 0.25);
      for (const q of [-0.5, -0.13, 0.24]) ctx.fillRect(sz * q, -sz * 1.95 - bob, sz * 0.26, sz * 0.4);
    }
  }
  ctx.translate(0, -bob);
  ctx.scale(look, 1);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  const fill = e.hitT > 0 ? '#ffffff' : def.color;
  ctx.fillStyle = fill;

  switch (e.type) {
    case 'goblin': {
      // Ears.
      ctx.beginPath();
      ctx.moveTo(-sz * 0.6, -sz * 0.6);
      ctx.lineTo(-sz * 1.4, -sz * 1.2);
      ctx.lineTo(-sz * 0.3, -sz * 0.95);
      ctx.moveTo(sz * 0.6, -sz * 0.6);
      ctx.lineTo(sz * 1.4, -sz * 1.2);
      ctx.lineTo(sz * 0.3, -sz * 0.95);
      ctx.fill();
      ctx.stroke();
      // Feet.
      ctx.fillStyle = '#4a8a32';
      ctx.beginPath();
      ctx.ellipse(-sz * 0.4, sz * 0.75 + Math.sin(e.walk * 2) * 2, sz * 0.32, sz * 0.2, 0, 0, Math.PI * 2);
      ctx.ellipse(sz * 0.4, sz * 0.75 - Math.sin(e.walk * 2) * 2, sz * 0.32, sz * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      eyes(ctx, sz * 0.15, -sz * 0.25, sz * 0.35, sz * 0.28, 1);
      ctx.beginPath();
      ctx.arc(sz * 0.2, sz * 0.25, sz * 0.4, 0.2, Math.PI - 0.2);
      ctx.stroke();
      break;
    }
    case 'imp': {
      // Tail.
      ctx.beginPath();
      ctx.moveTo(-sz * 0.8, sz * 0.2);
      ctx.quadraticCurveTo(-sz * 2, sz * 0.2 + Math.sin(e.walk * 2) * 4, -sz * 1.8, -sz * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-sz * 1.8, -sz * 1.2);
      ctx.lineTo(-sz * 1.5, -sz * 0.6);
      ctx.lineTo(-sz * 2.1, -sz * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Horns.
      ctx.fillStyle = '#fff2d0';
      ctx.beginPath();
      ctx.moveTo(-sz * 0.6, -sz * 0.6);
      ctx.lineTo(-sz * 0.8, -sz * 1.5);
      ctx.lineTo(-sz * 0.1, -sz * 0.9);
      ctx.moveTo(sz * 0.6, -sz * 0.6);
      ctx.lineTo(sz * 0.8, -sz * 1.5);
      ctx.lineTo(sz * 0.1, -sz * 0.9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      eyes(ctx, sz * 0.2, -sz * 0.15, sz * 0.35, sz * 0.3, 1);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.moveTo(-sz * 0.1, sz * 0.35);
      ctx.lineTo(sz * 0.6, sz * 0.35);
      ctx.lineTo(sz * 0.25, sz * 0.6);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'troll': {
      ctx.fillStyle = e.hitT > 0 ? '#fff' : '#6c7a8c';
      ctx.beginPath();
      ctx.ellipse(-sz * 0.6, sz * 0.75 + Math.sin(e.walk) * 2, sz * 0.35, sz * 0.22, 0, 0, Math.PI * 2);
      ctx.ellipse(sz * 0.5, sz * 0.75 - Math.sin(e.walk) * 2, sz * 0.35, sz * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, sz * 1.05, sz * 0.92, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Rock armor on the back.
      ctx.fillStyle = e.hitT > 0 ? '#fff' : '#a59a8c';
      for (const [ax, ay, ar] of [
        [-sz * 0.65, -sz * 0.45, sz * 0.38],
        [-sz * 0.2, -sz * 0.75, sz * 0.34],
        [-sz * 0.8, sz * 0.15, sz * 0.32],
      ]) {
        ctx.beginPath();
        ctx.moveTo(ax - ar, ay);
        ctx.lineTo(ax - ar * 0.4, ay - ar);
        ctx.lineTo(ax + ar * 0.7, ay - ar * 0.7);
        ctx.lineTo(ax + ar, ay + ar * 0.3);
        ctx.lineTo(ax, ay + ar * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      eyes(ctx, sz * 0.45, -sz * 0.2, sz * 0.22, sz * 0.16, 1);
      // Tusks.
      ctx.fillStyle = '#fff6dd';
      ctx.beginPath();
      ctx.moveTo(sz * 0.3, sz * 0.25);
      ctx.lineTo(sz * 0.38, -sz * 0.02);
      ctx.lineTo(sz * 0.48, sz * 0.25);
      ctx.moveTo(sz * 0.7, sz * 0.22);
      ctx.lineTo(sz * 0.78, -sz * 0.04);
      ctx.lineTo(sz * 0.88, sz * 0.22);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'ghost': {
      ctx.beginPath();
      ctx.moveTo(-sz, sz * 0.2);
      ctx.arc(0, -sz * 0.1, sz, Math.PI, 0);
      ctx.lineTo(sz, sz * 0.9);
      for (let i = 0; i < 4; i++) {
        const x0 = sz - ((i + 0.5) * 2 * sz) / 4;
        ctx.quadraticCurveTo(x0, sz * (0.9 + (i % 2 ? -0.35 : 0.35) * Math.sin(e.walk)), sz - ((i + 1) * 2 * sz) / 4, sz * 0.9);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(sz * 0.05, -sz * 0.25, sz * 0.16, sz * 0.26, 0, 0, Math.PI * 2);
      ctx.ellipse(sz * 0.5, -sz * 0.25, sz * 0.16, sz * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sz * 0.28, sz * 0.25, sz * 0.18, sz * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'slime': {
      const sq = 1 + Math.sin(e.walk * 1.5) * 0.12;
      ctx.beginPath();
      ctx.moveTo(-sz * sq, sz * 0.7);
      ctx.bezierCurveTo(-sz * sq * 1.1, -sz * 1.1 / sq, sz * sq * 1.1, -sz * 1.1 / sq, sz * sq, sz * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath();
      ctx.ellipse(-sz * 0.4, -sz * 0.35 / sq, sz * 0.2, sz * 0.12, -0.6, 0, Math.PI * 2);
      ctx.fill();
      eyes(ctx, sz * 0.2, -sz * 0.05, sz * 0.32, sz * 0.24, 1);
      break;
    }
    case 'shaman': {
      // Staff.
      ctx.strokeStyle = '#7a5030';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sz * 0.9, sz * 0.9);
      ctx.lineTo(sz * 1.1, -sz * 1.3);
      ctx.stroke();
      ctx.fillStyle = '#7dffb0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sz * 1.1, -sz * 1.4, sz * 0.3 + Math.sin(g.time * 6) * 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 2.5;
      // Body.
      ctx.fillStyle = e.hitT > 0 ? '#fff' : '#f3e2c4';
      ctx.beginPath();
      ctx.roundRect(-sz * 0.55, -sz * 0.2, sz * 1.1, sz * 1.05, sz * 0.4);
      ctx.fill();
      ctx.stroke();
      eyes(ctx, sz * 0.1, sz * 0.2, sz * 0.25, sz * 0.18, 1);
      // Mushroom cap.
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(-sz * 1.15, -sz * 0.1);
      ctx.quadraticCurveTo(0, -sz * 1.9, sz * 1.15, -sz * 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff';
      for (const [sx, sy, sr] of [
        [-sz * 0.5, -sz * 0.45, sz * 0.18],
        [sz * 0.15, -sz * 0.75, sz * 0.2],
        [sz * 0.65, -sz * 0.35, sz * 0.14],
      ]) {
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;

  // Stolen orbs held up high.
  if (e.carry > 0) {
    const n = Math.min(e.carry, 5);
    for (let i = 0; i < n; i++) orb(ctx, e.x + (i - (n - 1) / 2) * 5, e.y - sz - 10 - bob - (i % 2) * 3, 4);
  }
  if (e.slowT > 0) {
    ctx.fillStyle = 'rgba(190,240,255,.35)';
    ctx.beginPath();
    ctx.arc(e.x, e.y, sz + 3, 0, Math.PI * 2);
    ctx.fill();
  }
  if (e.hp < e.maxHp && !(e.type === 'ghost' && e.faded)) bar(ctx, e.x, e.y - sz - (e.carry ? 22 : 10) - bob, sz * 2 + 4, e.hp / e.maxHp, e.carry ? '#ffcf3a' : '#7dea5a');
}

function base(ctx: CanvasRenderingContext2D, t: Tower) {
  const s = TILE / 2 - 4;
  ctx.fillStyle = 'rgba(0,0,0,.2)';
  ctx.beginPath();
  ctx.ellipse(t.x, t.y + s * 0.75, s, s * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9b89a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(t.x - s, t.y - s + 4, s * 2, s * 2 - 4, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ddd0b6';
  ctx.beginPath();
  ctx.roundRect(t.x - s + 3, t.y - s + 6, s * 2 - 6, s * 2 - 14, 7);
  ctx.fill();
  // Level stars.
  for (let i = 0; i <= t.level; i++) star(ctx, t.x - (t.level * 7) / 2 + i * 7, t.y + s - 3, 3.4);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = '#ffcf3a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function barrel(ctx: CanvasRenderingContext2D, len: number, w: number, color: string, off = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, -w / 2 + off, len, w, w / 3);
  ctx.fill();
  ctx.stroke();
}

export function drawTowerShape(ctx: CanvasRenderingContext2D, type: TowerId, level: number, aim: number, time: number, x: number, y: number, heat = 0, flash = 0) {
  const def = TOWER[type];
  ctx.save();
  ctx.translate(x, y - 2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  const big = 1 + level * 0.08;
  ctx.scale(big, big);
  switch (type) {
    case 'turret': {
      ctx.save();
      ctx.rotate(aim);
      if (level === 2) {
        barrel(ctx, 18 + (flash ? -3 : 0), 5, '#3b6fb0', -4);
        barrel(ctx, 18 + (flash ? -3 : 0), 5, '#3b6fb0', 4);
      } else barrel(ctx, 18 + (flash ? -3 : 0), 6 + level, '#3b6fb0');
      ctx.restore();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.beginPath();
      ctx.arc(-3, -4, 3.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'inferno': {
      ctx.fillStyle = '#5a2a2a';
      ctx.beginPath();
      ctx.moveTo(-11, 9);
      ctx.lineTo(-7, -14);
      ctx.lineTo(7, -14);
      ctx.lineTo(11, 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Glowing core.
      const glow = 0.4 + heat * 0.6;
      ctx.fillStyle = `rgba(255,${Math.round(200 - heat * 120)},40,${glow})`;
      ctx.beginPath();
      ctx.arc(0, -4, 5 + heat * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -14);
      ctx.rotate(aim);
      barrel(ctx, 10, 6, '#ff6a2a');
      ctx.restore();
      // Little flame on top.
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      const fl = Math.sin(time * 18) * 1.5;
      ctx.moveTo(-4, -14);
      ctx.quadraticCurveTo(0, -26 - fl, 4, -14);
      ctx.fill();
      break;
    }
    case 'laser': {
      ctx.fillStyle = '#6d6d8a';
      ctx.beginPath();
      ctx.roundRect(-5, -6, 10, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -8);
      ctx.rotate(aim);
      barrel(ctx, 16, 5, '#e0e0f0');
      ctx.restore();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(7, -9);
      ctx.lineTo(0, 1);
      ctx.lineTo(-7, -9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath();
      ctx.moveTo(-1, -16);
      ctx.lineTo(-4, -9);
      ctx.lineTo(-1, -6);
      ctx.fill();
      break;
    }
    case 'comet': {
      ctx.save();
      ctx.rotate(aim);
      ctx.fillStyle = '#c96a1a';
      ctx.beginPath();
      ctx.moveTo(-6, -8);
      ctx.lineTo(16, -6);
      ctx.lineTo(16, 6);
      ctx.lineTo(-6, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b1d3a';
      ctx.beginPath();
      ctx.ellipse(16, 0, 2.5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff6a2a';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'meteor': {
      // An observatory dome with a telescope.
      ctx.fillStyle = '#8a6a4a';
      ctx.beginPath();
      ctx.roundRect(-13, -4, 26, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, -4, 13, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -10);
      ctx.rotate(-Math.PI / 2 + Math.cos(aim) * 0.6);
      barrel(ctx, 16, 7, '#d8d0c0');
      ctx.restore();
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      ctx.arc(-6, 3, 2, 0, Math.PI * 2);
      ctx.arc(6, 3, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'tesla': {
      ctx.fillStyle = '#9a6a3a';
      ctx.beginPath();
      ctx.moveTo(-8, 10);
      ctx.lineTo(-4, -14);
      ctx.lineTo(4, -14);
      ctx.lineTo(8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#e8a050';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-6 + i * 0.5, 6 - i * 5);
        ctx.lineTo(6 - i * 0.5, 4 - i * 5);
        ctx.stroke();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.5;
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, -18, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(200,250,255,.9)';
      ctx.lineWidth = 1.5;
      const a = time * 9;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 8, -18 + Math.sin(a) * 8);
      ctx.lineTo(Math.cos(a) * 12, -18 + Math.sin(a) * 12);
      ctx.stroke();
      break;
    }
    case 'frost': {
      ctx.fillStyle = '#e8f8ff';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#5ab8e8';
      ctx.lineWidth = 2.5;
      ctx.save();
      ctx.rotate(time * 0.6);
      for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -9);
        ctx.moveTo(0, -6);
        ctx.lineTo(-3, -8.5);
        ctx.moveTo(0, -6);
        ctx.lineTo(3, -8.5);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 'sniper': {
      ctx.save();
      ctx.rotate(aim);
      barrel(ctx, 26, 4, '#3a4a2a');
      ctx.fillStyle = '#2b1d3a';
      ctx.fillRect(4, -6, 8, 3);
      ctx.restore();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.roundRect(-10, -8, 20, 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4a6a32';
      ctx.beginPath();
      ctx.arc(-4, -2, 3, 0, Math.PI * 2);
      ctx.arc(4, 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'magnet': {
      ctx.save();
      ctx.rotate(Math.sin(time * 2) * 0.15);
      ctx.lineCap = 'butt';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(0, -2, 9, Math.PI, 0, false);
      ctx.lineTo(9, 9);
      ctx.moveTo(-9, -2);
      ctx.lineTo(-9, 9);
      ctx.stroke();
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.fillStyle = '#e8e8f0';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(-13, 5, 8, 6);
      ctx.strokeRect(-13, 5, 8, 6);
      ctx.fillRect(5, 5, 8, 6);
      ctx.strokeRect(5, 5, 8, 6);
      ctx.restore();
      break;
    }
  }
  ctx.restore();
}

function drawTower(ctx: CanvasRenderingContext2D, t: Tower, g: Game) {
  base(ctx, t);
  drawTowerShape(ctx, t.type, t.level, t.aim, g.time + t.id, t.x, t.y, t.heat, t.flash);
  if (t.flash > 0.1) {
    ctx.fillStyle = `rgba(255,240,150,${t.flash})`;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  // Inferno beam.
  if (t.type === 'inferno' && t.target >= 0) {
    const e = g.enemies.find((x) => x.id === t.target);
    if (e) {
      const sx = t.x + Math.cos(t.aim) * 10;
      const sy = t.y - 16 + Math.sin(t.aim) * 10;
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,${Math.round(180 - t.heat * 130)},40,.85)`;
      ctx.lineWidth = 4 + t.heat * 8;
      wavy(ctx, sx, sy, e.x, e.y, g.time * 30, 3);
      ctx.strokeStyle = '#fff2a0';
      ctx.lineWidth = 2 + t.heat * 2;
      wavy(ctx, sx, sy, e.x, e.y, g.time * 30, 1.5);
    }
  }
}

function wavy(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, ph: number, amp: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const f = i / 12;
    const o = Math.sin(f * 10 + ph) * amp * Math.sin(f * Math.PI);
    const x = x1 + dx * f + nx * o;
    const y = y1 + dy * f + ny * o;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.stroke();
}

function range(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ok: boolean) {
  ctx.fillStyle = ok ? 'rgba(255,255,255,.16)' : 'rgba(255,80,80,.16)';
  ctx.strokeStyle = ok ? 'rgba(255,255,255,.8)' : 'rgba(255,80,80,.8)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
}

export function render(ctx: CanvasRenderingContext2D, g: Game, bg: HTMLCanvasElement, ui: UiState) {
  ctx.drawImage(bg, 0, 0, WORLD_W, WORLD_H);
  const t = g.time;

  // Tile highlight while placing.
  if (ui.placing && ui.hover) {
    const ok = g.canBuild(ui.hover.col, ui.hover.row) && g.coins >= TOWER[ui.placing].cost;
    ctx.fillStyle = ok ? 'rgba(120,255,120,.35)' : 'rgba(255,80,80,.35)';
    ctx.fillRect(ui.hover.col * TILE, ui.hover.row * TILE, TILE, TILE);
  }

  // Shaman heal auras, under everything.
  for (const e of g.enemies) {
    if (e.type !== 'shaman') continue;
    ctx.fillStyle = `rgba(125,255,176,${0.1 + Math.sin(t * 4) * 0.04})`;
    ctx.beginPath();
    ctx.arc(e.x, e.y, 75, 0, Math.PI * 2);
    ctx.fill();
  }

  // Meteor target circles.
  for (const m of g.meteors) {
    const f = m.t / m.max;
    ctx.strokeStyle = `rgba(255,60,40,${0.5 + f * 0.5})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r * (1.3 - f * 0.3), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Dropped orbs rolling home.
  for (const l of g.loose) {
    const p = g.at(l.d);
    const n = Math.min(5, l.n);
    for (let i = 0; i < n; i++) orb(ctx, p.x + (i - (n - 1) / 2) * 6, p.y - 4 + Math.sin(l.bob * 6 + i) * 2, 4.5);
  }

  drawVault(ctx, g, t);

  // Towers and enemies, sorted by y so the closer things are on top.
  const things: { y: number; draw: () => void }[] = [];
  for (const tw of g.towers) things.push({ y: tw.y, draw: () => drawTower(ctx, tw, g) });
  for (const e of g.enemies) things.push({ y: e.y + 1, draw: () => drawEnemy(ctx, e, g) });
  things.sort((a, b) => a.y - b.y);
  for (const th of things) th.draw();

  // Selected tower range.
  if (ui.selected) range(ctx, ui.selected.x, ui.selected.y, towerStats(ui.selected.type, ui.selected.level).range, true);

  // Ghost of the tower being placed.
  if (ui.placing && ui.hover) {
    const x = ui.hover.col * TILE + TILE / 2;
    const y = ui.hover.row * TILE + TILE / 2;
    const ok = g.canBuild(ui.hover.col, ui.hover.row) && g.coins >= TOWER[ui.placing].cost;
    range(ctx, x, y, towerStats(ui.placing, 0).range, ok);
    ctx.globalAlpha = 0.7;
    drawTowerShape(ctx, ui.placing, 0, -Math.PI / 2, t, x, y);
    ctx.globalAlpha = 1;
  }

  // Comets.
  for (const c of g.comets) {
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    const f = c.t / c.max;
    ctx.beginPath();
    ctx.ellipse(c.sx + (c.tx - c.sx) * f, c.sy + (c.ty - c.sy) * f, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffdf6a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Falling meteors.
  for (const m of g.meteors) {
    const f = m.t / m.max;
    const mx = m.x + (1 - f) * 160;
    const my = m.y - (1 - f) * 320;
    ctx.strokeStyle = 'rgba(255,140,40,.6)';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(mx + 40, my - 80);
    ctx.lineTo(mx, my);
    ctx.stroke();
    ctx.fillStyle = '#7a5038';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(mx, my, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5a3828';
    ctx.beginPath();
    ctx.arc(mx - 4, my - 3, 3.5, 0, Math.PI * 2);
    ctx.arc(mx + 5, my + 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Effects.
  for (const f of g.fx) {
    if (f.t < 0) continue;
    const k = f.t / f.max;
    switch (f.k) {
      case 'bullet': {
        const x = f.x + (f.tx - f.x) * k;
        const y = f.y + (f.ty - f.y) * k;
        ctx.fillStyle = f.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
      case 'beam': {
        ctx.globalAlpha = 1 - k;
        ctx.lineCap = 'round';
        ctx.strokeStyle = f.color;
        ctx.lineWidth = f.w;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.tx, f.ty);
        ctx.stroke();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = f.w / 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }
      case 'bolt': {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#7ae8ff';
        ctx.lineWidth = 4;
        ctx.lineJoin = 'round';
        for (let pass = 0; pass < 2; pass++) {
          ctx.beginPath();
          for (let i = 0; i < f.pts.length - 1; i++) {
            const a = f.pts[i];
            const b = f.pts[i + 1];
            ctx.moveTo(a.x, a.y);
            for (let s = 1; s <= 4; s++) {
              const ff = s / 4;
              const j = s < 4 ? (Math.random() - 0.5) * 12 : 0;
              ctx.lineTo(a.x + (b.x - a.x) * ff + j, a.y + (b.y - a.y) * ff + j);
            }
          }
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
        }
        ctx.globalAlpha = 1;
        break;
      }
      case 'boom': {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.4 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff2a0';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.2 + k * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'ring': {
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (0.3 + k * 0.7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      }
      case 'puff': {
        ctx.globalAlpha = 1 - k;
        ctx.fillStyle = f.color;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }
      case 'orb': {
        const x = f.x + (f.tx - f.x) * k;
        const y = f.y + (f.ty - f.y) * k - Math.sin(k * Math.PI) * 60;
        orb(ctx, x, y, 4.5);
        break;
      }
      case 'text': {
        ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        ctx.font = '900 14px ui-rounded, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = INK;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
        ctx.globalAlpha = 1;
        break;
      }
    }
  }
}

/** Small picture of a tower for the shop buttons. */
export function towerIcon(type: TowerId): string {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  const fake = { x: 24, y: 26, level: 0, type, id: 0 } as Tower;
  base(ctx, fake);
  drawTowerShape(ctx, type, 0, -Math.PI / 4, 0, 24, 26);
  return c.toDataURL();
}

/** Small picture of an enemy for the guide. */
export function enemyIcon(type: Enemy['type'], g: Game): string {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.scale(2, 2);
  const e = { type, mini: false, x: 24, y: 28, angle: 0, walk: 0, hp: 1, maxHp: 1, carry: 0, hitT: 0, slowT: 0, faded: false } as Enemy;
  drawEnemy(ctx, e, g);
  return c.toDataURL();
}

