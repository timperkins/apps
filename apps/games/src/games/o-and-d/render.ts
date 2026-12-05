// Draws O&D on a 2D canvas: a top-down town, everyone in it, and the cop gear you've earned.
import { GATE_X, LIGHT_R, TANK_R, TS } from './data';
import type { Game, Person } from './sim';
import { T } from './world';

const TILE_COLORS: Record<number, string> = {
  [T.grass]: '#7cc35a',
  [T.road]: '#5b5d66',
  [T.walk]: '#c9c3b6',
  [T.building]: '#000',
  [T.course]: '#c7a46a',
  [T.fence]: '#8a6a3a',
  [T.gate]: '#6a6f7a',
  [T.cells]: '#3f3f4a',
  [T.tree]: '#7cc35a',
  [T.wall]: '#8d8576',
  [T.park]: '#86cf62',
  [T.gold]: '#e8d590',
};

const SKIN = '#f1c9a0';

export function draw(ctx: CanvasRenderingContext2D, g: Game, vw: number, vh: number, dpr: number) {
  const zoom = Math.max(1, Math.min(2.2, Math.min(vw / (20 * TS), vh / (13 * TS)))) * dpr;
  const pl = g.player;
  const w = g.world;
  let cx = pl.x - vw * dpr / zoom / 2;
  let cy = pl.y - vh * dpr / zoom / 2;
  const maxX = (w.gateOpen ? w.w : GATE_X + 2) * TS - vw * dpr / zoom;
  cx = Math.max(0, Math.min(Math.max(0, maxX), cx));
  cy = Math.max(0, Math.min(Math.max(0, w.h * TS - vh * dpr / zoom), cy));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#4c7a3a';
  ctx.fillRect(0, 0, vw * dpr, vh * dpr);
  ctx.setTransform(zoom, 0, 0, zoom, -cx * zoom, -cy * zoom);

  const tx0 = Math.max(0, Math.floor(cx / TS)), ty0 = Math.max(0, Math.floor(cy / TS));
  const tx1 = Math.min(w.w - 1, Math.ceil((cx + vw * dpr / zoom) / TS)), ty1 = Math.min(w.h - 1, Math.ceil((cy + vh * dpr / zoom) / TS));

  // ground
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) {
    const t = w.get(x, y);
    if (t === T.building) continue;
    ctx.fillStyle = TILE_COLORS[t] ?? '#7cc35a';
    ctx.fillRect(x * TS, y * TS, TS + 0.5, TS + 0.5);
    if (t === T.road) {
      // dashed centre lines
      ctx.fillStyle = '#e8d36a';
      const hr = w.get(x, y - 1) === T.road && w.get(x, y + 1) !== T.road;
      const vr = w.get(x - 1, y) === T.road && w.get(x + 1, y) !== T.road;
      const cross = w.get(x, y - 1) === T.road && w.get(x, y + 1) === T.road || w.get(x - 1, y) === T.road && w.get(x + 1, y) === T.road;
      if (hr && !vr && x % 2 === 0 && !(w.get(x - 1, y - 2) === T.road || w.get(x + 1, y - 2) === T.road)) ctx.fillRect(x * TS + 6, y * TS - 1, 18, 2);
      if (vr && !hr && y % 2 === 0 && !(w.get(x - 2, y - 1) === T.road || w.get(x - 2, y + 1) === T.road)) ctx.fillRect(x * TS - 1, y * TS + 6, 2, 18);
      void cross;
    } else if (t === T.walk) {
      ctx.strokeStyle = 'rgba(0,0,0,.08)'; ctx.lineWidth = 1;
      ctx.strokeRect(x * TS + 0.5, y * TS + 0.5, TS - 1, TS - 1);
    } else if (t === T.grass || t === T.park) {
      if ((x * 31 + y * 17) % 7 === 0) { ctx.fillStyle = 'rgba(40,90,30,.25)'; ctx.fillRect(x * TS + 8, y * TS + 12, 3, 6); ctx.fillRect(x * TS + 20, y * TS + 6, 3, 5); }
      if (t === T.park && (x * 13 + y * 7) % 9 === 0) { ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.arc(x * TS + 16, y * TS + 16, 3, 0, 7); ctx.fill(); }
    } else if (t === T.gold) {
      ctx.strokeStyle = 'rgba(160,120,20,.25)'; ctx.strokeRect(x * TS + 0.5, y * TS + 0.5, TS - 1, TS - 1);
    } else if (t === T.fence) {
      ctx.fillStyle = '#6a4a22';
      ctx.fillRect(x * TS + 2, y * TS + 6, TS - 4, 5); ctx.fillRect(x * TS + 2, y * TS + 20, TS - 4, 5);
      ctx.fillStyle = '#a07a44'; ctx.fillRect(x * TS + 4, y * TS + 2, 5, TS - 4); ctx.fillRect(x * TS + 22, y * TS + 2, 5, TS - 4);
    } else if (t === T.gate) {
      if (!w.gateOpen) {
        ctx.fillStyle = '#c9b23a';
        for (let i = 0; i < 4; i++) ctx.fillRect(x * TS + 3 + i * 7, y * TS + 2, 3, TS - 4);
        ctx.fillRect(x * TS, y * TS + 8, TS, 3); ctx.fillRect(x * TS, y * TS + 22, TS, 3);
      } else { ctx.fillStyle = '#5b5d66'; ctx.fillRect(x * TS, y * TS, TS + 0.5, TS + 0.5); }
    } else if (t === T.wall) {
      ctx.fillStyle = '#a49b8a'; ctx.fillRect(x * TS, y * TS, TS, 6);
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.strokeRect(x * TS + 0.5, y * TS + 6.5, 15, 12); ctx.strokeRect(x * TS + 16.5, y * TS + 18.5, 15, 12);
    } else if (t === T.cells) {
      ctx.fillStyle = '#4c4c58'; ctx.fillRect(x * TS, y * TS, TS, TS);
    }
  }

  // coins
  for (const co of g.coins) {
    if (co.x < cx - 20 || co.y < cy - 20 || co.x > cx + vw * dpr / zoom + 20 || co.y > cy + vh * dpr / zoom + 20) continue;
    const by = Math.sin(co.bob) * 2;
    const r = co.v >= 20 ? 8 : co.v >= 5 ? 7 : 6;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(co.x, co.y + 7, r, 3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = co.v >= 15 ? '#7ae0ff' : co.v >= 5 ? '#ffcf3a' : '#e6b04a';
    ctx.strokeStyle = co.v >= 15 ? '#2a7fa0' : '#9a6a10'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(co.x, co.y + by, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a08'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('$', co.x, co.y + by + 0.5);
  }

  // breakout course: flags + searchlights
  {
    w.flags.forEach((f, i) => {
      const done = g.breakout ? i < g.breakout.idx : false;
      const next = g.breakout ? i === g.breakout.idx : false;
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(f.x, f.y + 8); ctx.lineTo(f.x, f.y - 16); ctx.stroke();
      ctx.fillStyle = done ? '#7cd65a' : next ? '#ffdd33' : '#e04a3a';
      ctx.beginPath(); ctx.moveTo(f.x, f.y - 16); ctx.lineTo(f.x + 13, f.y - 11); ctx.lineTo(f.x, f.y - 6); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), f.x + 5, f.y - 10);
      if (next) { ctx.strokeStyle = 'rgba(255,221,51,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 14 + Math.sin(g.time * 6) * 3, 0, 7); ctx.stroke(); }
    });
    for (const l of w.lights) {
      ctx.fillStyle = g.breakout ? 'rgba(255,250,170,.42)' : 'rgba(255,250,170,.16)';
      ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.arc(l.x, l.y, LIGHT_R, l.ang - 0.3, l.ang + 0.3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#444'; ctx.beginPath(); ctx.arc(l.x, l.y, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(l.x + Math.cos(l.ang) * 4, l.y + Math.sin(l.ang) * 4, 3, 0, 7); ctx.fill();
    }
  }

  // things that stand up: trees, buildings, people, sorted by their foot y
  type Drawable = { y: number; draw: () => void };
  const list: Drawable[] = [];
  for (let y = ty0; y <= ty1 + 2 && y < w.h; y++) for (let x = tx0; x <= tx1; x++) {
    if (w.get(x, y) === T.tree) list.push({ y: (y + 0.8) * TS, draw: () => drawTree(ctx, (x + 0.5) * TS, (y + 0.8) * TS) });
  }
  for (const b of w.buildings) {
    if ((b.x + b.w) * TS < cx || b.x * TS > cx + vw * dpr / zoom + TS || (b.y + b.h + 1) * TS < cy || (b.y - 2) * TS > cy + vh * dpr / zoom) continue;
    list.push({ y: (b.y + b.h) * TS, draw: () => drawBuilding(ctx, b, g) });
  }
  for (const p of g.people) {
    if (p.state === 'gone') continue;
    list.push({ y: p.y + (p.state === 'jailed' ? -1000 : 0) + 8, draw: () => drawPerson(ctx, p, g) });
  }
  list.push({ y: pl.y + 8, draw: () => drawPlayer(ctx, g) });
  list.sort((a, b) => a.y - b.y);
  for (const d of list) d.draw();

  // jailed stealers peek through the bars, drawn over the jail
  for (const p of g.people) if (p.state === 'jailed') drawJailBars(ctx, p);

  // shells
  for (const sh of g.shells) {
    ctx.fillStyle = '#d9e6c8'; ctx.strokeStyle = '#4a5a3a'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sh.x, sh.y, 5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sh.x - 4, sh.y); ctx.lineTo(sh.x + 4, sh.y); ctx.moveTo(sh.x, sh.y - 4); ctx.lineTo(sh.x, sh.y + 4); ctx.stroke();
  }
  // puffs
  for (const p of g.puffs) {
    const k = 1 - p.t / 0.6;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = p.color;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * 16 * k, p.y - 10 + Math.sin(a) * 12 * k, 6 * (1 - k * 0.5), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // speech bubbles
  for (const p of g.people) if (p.sayT > 0 && p.state !== 'gone') bubble(ctx, p.x, p.y - 44, p.say);
  // popups
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const p of g.popups) {
    ctx.globalAlpha = Math.min(1, p.t * 1.5);
    ctx.font = 'bold 15px ui-rounded, system-ui, sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = '#1a1a1a'; ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
    ctx.globalAlpha = 1;
  }

  // arrows to the police station / course for new players
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (g.copsChase > 0) {
    ctx.fillStyle = `rgba(${Math.sin(g.time * 8) > 0 ? '255,40,60' : '40,90,255'},.13)`;
    ctx.fillRect(0, 0, vw * dpr, vh * dpr);
  }
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y, 13, 5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a4a22'; ctx.fillRect(x - 3, y - 12, 6, 12);
  ctx.fillStyle = '#3f9a3a'; ctx.beginPath(); ctx.arc(x, y - 22, 14, 0, 7); ctx.fill();
  ctx.fillStyle = '#56b84a'; ctx.beginPath(); ctx.arc(x - 4, y - 26, 8, 0, 7); ctx.fill();
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number; name: string; roof: string; wall: string; far: boolean }, g: Game) {
  const x = b.x * TS, y = b.y * TS, w = b.w * TS, h = b.h * TS;
  const wallH = Math.min(h * 0.45, 30);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + 6, y + 6, w, h);
  // roof (top) and front wall
  ctx.fillStyle = b.roof; ctx.fillRect(x, y - 14, w, h - wallH + 14);
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y - 14, w, 6);
  ctx.fillStyle = b.wall; ctx.fillRect(x, y + h - wallH, w, wallH);
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y - 13, w - 2, h + 12);
  // windows
  ctx.fillStyle = b.far ? '#ffe78a' : '#9fd4f2';
  for (let wx = x + 10; wx < x + w - 16; wx += 26) {
    if (Math.abs(wx + 7 - (x + w / 2)) < 12) continue;
    ctx.fillRect(wx, y + h - wallH + 6, 14, Math.min(12, wallH - 12));
  }
  // door
  ctx.fillStyle = '#5a3a1e'; ctx.fillRect(x + w / 2 - 7, y + h - Math.min(22, wallH - 2), 14, Math.min(22, wallH - 2));
  // sign
  const name = b.name;
  ctx.font = `bold ${name.length > 10 ? 11 : 13}px ui-rounded, system-ui, sans-serif`;
  const tw = ctx.measureText(name).width + 12;
  const sy = y + (h - wallH) / 2 - 7;
  const special = name === 'Police Station' || name === 'Jail' || name === 'Home';
  ctx.fillStyle = special ? (name === 'Police Station' ? '#1a3a7a' : name === 'Jail' ? '#2a2a32' : '#7a3a12') : 'rgba(0,0,0,.45)';
  ctx.fillRect(x + w / 2 - tw / 2, sy - 9, tw, 18);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name, x + w / 2, sy);
  if (name === 'Police Station') {
    // flashing light on the roof
    ctx.fillStyle = Math.sin(g.time * 5) > 0 ? '#ff3a4a' : '#3a6aff';
    ctx.beginPath(); ctx.arc(x + w / 2, y - 8, 4, 0, 7); ctx.fill();
    // star badge
    star(ctx, x + 18, sy, 7, '#ffd23a');
  }
  if (name === 'Jail') {
    ctx.fillStyle = '#222';
    for (let i = 0; i < 6; i++) ctx.fillRect(x + w / 2 - 30 + i * 12, y + h - wallH + 4, 3, wallH - 8);
  }
}

function drawJailBars(ctx: CanvasRenderingContext2D, p: Person) {
  // head + orange suit behind bars
  ctx.fillStyle = '#ff8a2a'; ctx.fillRect(p.x - 7, p.y - 6, 14, 12);
  ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(p.x, p.y - 12, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(p.x - 5, p.y - 14, 10, 3);
  ctx.fillStyle = '#9a9aa6';
  for (let i = -2; i <= 2; i++) ctx.fillRect(p.x + i * 5 - 1, p.y - 20, 2, 28);
  ctx.fillRect(p.x - 13, p.y - 20, 26, 2);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

function bubble(ctx: CanvasRenderingContext2D, x: number, y: number, text: string) {
  ctx.font = 'bold 12px ui-rounded, system-ui, sans-serif';
  const w = Math.min(220, ctx.measureText(text).width + 14);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 22, w, 22, 8);
  ctx.moveTo(x - 4, y); ctx.lineTo(x, y + 6); ctx.lineTo(x + 4, y);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#222'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y - 11, 210);
}

interface Look {
  shirt: string | 'stripes' | 'jail';
  pants: string;
  hair: string;
  hat?: 'cop' | 'camo' | 'beanie';
  glasses?: 'camo';
  mask?: 'eyes' | 'camo';
  badge?: boolean;
  bag?: boolean;
  mouth?: number; // -1 frown .. 1 smile
}

function body(ctx: CanvasRenderingContext2D, x: number, y: number, face: number, stepT: number, moving: boolean, look: Look) {
  const sw = moving ? Math.sin(stepT * 2.2) * 3 : 0;
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 8, 10, 4, 0, 0, 7); ctx.fill();
  // legs
  ctx.fillStyle = look.pants;
  ctx.fillRect(x - 6, y - 2 + sw * 0.4, 5, 10 - sw * 0.4);
  ctx.fillRect(x + 1, y - 2 - sw * 0.4, 5, 10 + sw * 0.4);
  // body
  if (look.shirt === 'stripes') {
    ctx.save(); ctx.beginPath(); ctx.roundRect(x - 8, y - 16, 16, 15, 4); ctx.clip();
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#d93a32' : '#3aa14a'; ctx.fillRect(x - 8, y - 16 + i * 2.6, 16, 2.6); }
    ctx.restore();
  } else {
    ctx.fillStyle = look.shirt === 'jail' ? '#ff8a2a' : look.shirt;
    ctx.beginPath(); ctx.roundRect(x - 8, y - 16, 16, 15, 4); ctx.fill();
  }
  // arms
  ctx.fillStyle = SKIN;
  ctx.fillRect(x - 11, y - 14 - sw * 0.5, 4, 10);
  ctx.fillRect(x + 7, y - 14 + sw * 0.5, 4, 10);
  if (look.badge) star(ctx, x - 3, y - 11, 3.2, '#ffd23a');
  if (look.bag) {
    ctx.fillStyle = '#c9a56a'; ctx.beginPath(); ctx.arc(x + 12, y - 4, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a7a2a'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x + 12, y - 3.5);
  }
  // head
  const hx = x, hy = y - 24;
  ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(hx, hy, 8, 0, 7); ctx.fill();
  const back = Math.sin(face) < -0.5; // facing up: we see the back of the head
  ctx.fillStyle = look.hair;
  ctx.beginPath(); ctx.arc(hx, hy - 2, 8.3, Math.PI, 0); ctx.fill();
  if (back) { ctx.beginPath(); ctx.arc(hx, hy, 8, 0, 7); ctx.fill(); }
  const lx = Math.cos(face) * 2;
  if (!back) {
    // eyes
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(hx - 3 + lx, hy, 1.3, 0, 7); ctx.arc(hx + 3 + lx, hy, 1.3, 0, 7); ctx.fill();
    // mouth
    const m = look.mouth ?? 0.4;
    ctx.strokeStyle = '#6a2a1a'; ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hx - 3 + lx, hy + 4 - m * 0.5);
    ctx.quadraticCurveTo(hx + lx, hy + 4 + m * 2.6, hx + 3 + lx, hy + 4 - m * 0.5);
    ctx.stroke();
    if (look.glasses === 'camo') {
      ctx.strokeStyle = '#1f3a2e'; ctx.lineWidth = 1.5;
      ctx.strokeRect(hx - 6 + lx, hy - 2.5, 5, 4); ctx.strokeRect(hx + 1 + lx, hy - 2.5, 5, 4);
      ctx.fillStyle = 'rgba(40,70,55,.55)'; ctx.fillRect(hx - 6 + lx, hy - 2.5, 5, 4); ctx.fillRect(hx + 1 + lx, hy - 2.5, 5, 4);
      ctx.fillStyle = '#5a7a4a'; ctx.fillRect(hx - 5 + lx, hy - 2.5, 1.5, 1.5); ctx.fillRect(hx + 3 + lx, hy + 0, 1.5, 1.5);
      ctx.beginPath(); ctx.moveTo(hx - 1 + lx, hy - 1); ctx.lineTo(hx + 1 + lx, hy - 1); ctx.stroke();
    }
    if (look.mask === 'eyes') {
      ctx.fillStyle = '#111'; ctx.fillRect(hx - 7 + lx, hy - 2.5, 14, 4);
      ctx.fillStyle = '#fff'; ctx.fillRect(hx - 4 + lx, hy - 1.2, 2, 1.6); ctx.fillRect(hx + 2 + lx, hy - 1.2, 2, 1.6);
    }
    if (look.mask === 'camo') {
      camo(ctx, hx - 7, hy + 1.5, 14, 6);
    }
  }
  if (look.hat === 'cop') {
    ctx.fillStyle = '#1d2f5a'; ctx.beginPath(); ctx.ellipse(hx, hy - 7, 9.5, 4, 0, 0, 7); ctx.fill();
    ctx.fillRect(hx - 7, hy - 12, 14, 5);
    ctx.fillStyle = '#ffd23a'; ctx.fillRect(hx - 1.5, hy - 11, 3, 3);
  } else if (look.hat === 'camo') {
    ctx.save(); ctx.beginPath(); ctx.ellipse(hx, hy - 6, 10, 4, 0, 0, 7); ctx.rect(hx - 7.5, hy - 13, 15, 7); ctx.clip();
    camo(ctx, hx - 10, hy - 13, 20, 12); ctx.restore();
  } else if (look.hat === 'beanie') {
    ctx.fillStyle = '#2a2a2a'; ctx.beginPath(); ctx.arc(hx, hy - 3, 8.6, Math.PI, 0); ctx.fill();
  }
}

/** The navy green pattern from Tim's page. */
function camo(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = '#2a4a3e'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1b2f4a';
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(x + (i * 0.27 + 0.1) * w, y + ((i * 37) % 10) / 10 * h, w * 0.14, h * 0.25, i, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#4a6a4a';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(x + (i * 0.33 + 0.2) * w, y + ((i * 53 + 5) % 10) / 10 * h, w * 0.1, h * 0.2, i * 2, 0, 7); ctx.fill(); }
}

function drawPerson(ctx: CanvasRenderingContext2D, p: Person, g: Game) {
  if (p.state === 'jailed') return;
  const moving = p.state !== 'stunned';
  if (p.kind === 'cop') {
    const near = Math.hypot(p.x - g.player.x, p.y - g.player.y) < 3 * TS;
    const smile = g.copSmile();
    const mouth = g.save.everCop ? (near ? -0.7 + smile * 1.7 : -0.5) : 0.2;
    body(ctx, p.x, p.y, p.face, p.step, moving, { shirt: '#2d4f9f', pants: '#1d2f5a', hair: '#3a2a1a', hat: 'cop', badge: true, mouth });
    if (p.state === 'chase' || p.state === 'chasePlayer') {
      ctx.fillStyle = '#ff3a4a'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', p.x, p.y - 40);
    }
  } else if (p.kind === 'buddy') {
    body(ctx, p.x, p.y, p.face, p.step, moving, { shirt: '#e86a2a', pants: '#3a4a6a', hair: '#1a1a1a', hat: 'beanie', mouth: 0.9 });
    ctx.fillStyle = '#ff6a8a'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥', p.x, p.y - 42);
  } else {
    body(ctx, p.x, p.y, p.face, p.step, moving, { shirt: '#3a3a44', pants: '#22222a', hair: '#1a1a1a', hat: 'beanie', mask: 'eyes', bag: p.carry > 0, mouth: -0.3 });
    if (p.state === 'stalk' && g.smart) { /* smart ones creep */ }
    if (p.state === 'stunned') {
      ctx.fillStyle = '#ffe14a'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) { const a = g.time * 5 + i * 2.1; ctx.fillText('★', p.x + Math.cos(a) * 10, p.y - 36 + Math.sin(a) * 3); }
    }
    if (g.smart) { ctx.fillStyle = '#ff4a4a'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('2x', p.x, p.y - 37); }
    if (p.hp > 1) { ctx.fillStyle = '#9fd0ff'; ctx.fillRect(p.x - 8, p.y - 46, 16, 3); }
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, g: Game) {
  const pl = g.player, s = g.save;
  if (pl.invuln > 0 && Math.floor(pl.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.5;
  if (pl.inTank) {
    drawTank(ctx, pl.x, pl.y, pl.face, pl.step, s.gear, s.mask);
  } else {
    body(ctx, pl.x, pl.y, pl.face, pl.step, pl.moving, {
      shirt: s.shirt ? 'stripes' : pl.onDuty ? '#2d4f9f' : '#4aa3e0',
      pants: '#2f4f8f',
      hair: '#7a4a22',
      hat: s.gear ? 'camo' : pl.onDuty ? 'cop' : undefined,
      glasses: s.gear ? 'camo' : undefined,
      mask: s.gear && s.mask ? 'camo' : undefined,
      badge: pl.onDuty,
      mouth: 0.8,
    });
    if (pl.grabT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(pl.x, pl.y - 8, 26, pl.face - 0.8, pl.face + 0.8); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

function drawTank(ctx: CanvasRenderingContext2D, x: number, y: number, face: number, step: number, gear: boolean, mask: boolean) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(0, 6, TANK_R + 4, TANK_R * 0.7, 0, 0, 7); ctx.fill();
  ctx.rotate(face);
  // treads
  ctx.fillStyle = '#2a2a24';
  ctx.fillRect(-TANK_R, -TANK_R + 1, TANK_R * 2, 9); ctx.fillRect(-TANK_R, TANK_R - 10, TANK_R * 2, 9);
  ctx.fillStyle = '#4a4a40';
  const off = (step * 6) % 6;
  for (let i = -TANK_R + off; i < TANK_R; i += 6) { ctx.fillRect(i, -TANK_R + 1, 2, 9); ctx.fillRect(i, TANK_R - 10, 2, 9); }
  // hull in the navy green pattern
  ctx.save(); ctx.beginPath(); ctx.roundRect(-TANK_R + 2, -TANK_R + 8, TANK_R * 2 - 4, TANK_R * 2 - 16, 4); ctx.clip();
  camo(ctx, -TANK_R, -TANK_R, TANK_R * 2, TANK_R * 2); ctx.restore();
  // barrel
  ctx.fillStyle = '#1f3a2e'; ctx.fillRect(4, -3, TANK_R + 10, 6);
  ctx.fillStyle = '#16281f'; ctx.fillRect(TANK_R + 10, -4, 4, 8);
  ctx.restore();
  // turret + you in the hatch
  ctx.fillStyle = '#2a4a3e'; ctx.beginPath(); ctx.arc(x, y - 2, 10, 0, 7); ctx.fill();
  ctx.fillStyle = SKIN; ctx.beginPath(); ctx.arc(x, y - 8, 6.5, 0, 7); ctx.fill();
  if (gear) {
    ctx.save(); ctx.beginPath(); ctx.ellipse(x, y - 12, 7.5, 3.5, 0, 0, 7); ctx.clip(); camo(ctx, x - 8, y - 16, 16, 8); ctx.restore();
    ctx.fillStyle = 'rgba(40,70,55,.8)'; ctx.fillRect(x - 5, y - 9, 4, 3); ctx.fillRect(x + 1, y - 9, 4, 3);
    if (mask) camo(ctx, x - 5, y - 6, 10, 4);
  }
  const star5 = (sx: number, sy: number) => star(ctx, sx, sy, 4, '#ffd23a');
  star5(x, y + 6);
}
