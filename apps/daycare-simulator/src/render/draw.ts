// Draws one frame of the daycare onto a W x H canvas. Emoji do most of the art.
import { babyPos, isDirty, isHungry, isTired, lineParents } from '../game/actions';
import {
  BABY_LOOKS,
  BIN,
  BOTTLE,
  COLORS,
  CRATE,
  CRIBS,
  DESK,
  DOOR,
  FLOOR,
  H,
  PHONE,
  PLAYER_R,
  ROOM,
  TABLES,
  W,
} from '../game/constants';
import type { GameState } from '../game/types';

const MESS_COLORS = ['#8a5a2b', '#e5d04a', '#f2efe4', '#f08a2a'];

function emoji(ctx: CanvasRenderingContext2D, e: string, x: number, y: number, size: number) {
  ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e, x, y);
}

function text(
  ctx: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = 700,
  align: CanvasTextAlign = 'center',
) {
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(t, x, y);
}

function wrap(ctx: CanvasRenderingContext2D, t: string, maxW: number, size: number): string[] {
  ctx.font = `600 ${size}px system-ui, -apple-system, sans-serif`;
  const words = t.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function bubble(
  ctx: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  maxW: number,
  opts: { fill?: string; color?: string; size?: number } = {},
) {
  const size = opts.size ?? 10;
  const lines = wrap(ctx, t, maxW, size);
  ctx.font = `600 ${size}px system-ui, -apple-system, sans-serif`;
  const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 12;
  const h = lines.length * (size + 3) + 8;
  let bx = x - w / 2;
  bx = Math.max(4, Math.min(W - w - 4, bx));
  const by = y - h - 8;
  ctx.fillStyle = opts.fill ?? '#fff';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, by, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 5, by + h);
  ctx.lineTo(x + 5, by + h);
  ctx.lineTo(x, by + h + 7);
  ctx.closePath();
  ctx.fill();
  lines.forEach((l, i) => text(ctx, l, bx + w / 2, by + 4 + size / 2 + i * (size + 3), size, opts.color ?? '#222', 600));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ringProgress(ctx: CanvasRenderingContext2D, x: number, y: number, p: number, color: string, r = 16) {
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, p)));
  ctx.stroke();
}

function station(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, label: string) {
  ctx.fillStyle = fill;
  roundRect(ctx, x - w / 2, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x, y + h / 2 + 7, 8, '#5a4a3a', 800);
}

export interface Positions {
  players: Record<string, { x: number; y: number }>;
}

export function draw(ctx: CanvasRenderingContext2D, s: GameState, me: string, time: number, pos: Positions) {
  const shake = (amp: number) => Math.sin(time * 40) * amp;
  ctx.clearRect(0, 0, W, H);

  // Outside: sidewalk and grass.
  ctx.fillStyle = '#7cb36b';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c9c4bb';
  ctx.fillRect(0, ROOM.y1, W, H - ROOM.y1);
  ctx.strokeStyle = '#b3ada3';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, ROOM.y1);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Rival daycare: pastel, sparkly, smug.
  const rx = ROOM.x1 + 14;
  const grad = ctx.createLinearGradient(rx, 0, W, 0);
  grad.addColorStop(0, '#ffe3f1');
  grad.addColorStop(1, '#fff6d6');
  ctx.fillStyle = grad;
  ctx.fillRect(rx, 8, W - rx - 6, ROOM.y1 - 8);
  ctx.strokeStyle = '#e6b800';
  ctx.lineWidth = 3;
  ctx.strokeRect(rx, 8, W - rx - 6, ROOM.y1 - 8);
  text(ctx, 'Little Angels', rx + (W - rx) / 2 - 3, 26, 11, '#c2185b', 900);
  text(ctx, 'Elite Academy', rx + (W - rx) / 2 - 3, 40, 10, '#c2185b', 800);
  text(ctx, '★ 10.0', rx + (W - rx) / 2 - 3, 58, 14, '#e6a800', 900);
  for (let i = 0; i < 7; i++) {
    const sx = rx + 10 + ((i * 37 + time * 12) % (W - rx - 20));
    const sy = 80 + ((i * 53) % 280);
    emoji(ctx, '✨', sx, sy + Math.sin(time * 2 + i) * 4, 10 + (i % 3) * 3);
  }
  emoji(ctx, '👼', rx + 28, 130 + Math.sin(time * 1.5) * 3, 22);
  emoji(ctx, '👶', rx + 80, 160, 18);
  emoji(ctx, '😇', rx + 50, 210, 18);
  emoji(ctx, '🌈', rx + 64, 260, 24);
  emoji(ctx, '💁', rx + 40, 340, 30);
  emoji(ctx, '🕺', rx + 90, 345, 26);

  // The room.
  ctx.fillStyle = '#f3e1c7';
  ctx.fillRect(ROOM.x0, ROOM.y0, ROOM.x1 - ROOM.x0, ROOM.y1 - ROOM.y0);
  ctx.fillStyle = '#ead3b2';
  for (let x = ROOM.x0; x < ROOM.x1; x += 32) {
    for (let y = ROOM.y0; y < ROOM.y1; y += 32) {
      if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
    }
  }
  // Play mat.
  ctx.fillStyle = 'rgba(120,180,230,0.35)';
  roundRect(ctx, FLOOR.x0 - 20, FLOOR.y0 - 20, FLOOR.x1 - FLOOR.x0 + 40, FLOOR.y1 - FLOOR.y0 + 40, 18);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,140,220,0.22)';
  ctx.fillRect(510, 96, ROOM.x1 - 510, ROOM.y1 - 96);
  text(ctx, 'NAP ROOM', 565, 104, 9, '#7a5a9a', 900);

  // Walls with the front door gap.
  ctx.strokeStyle = '#6b4f3a';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(DOOR.x + 26, ROOM.y1);
  ctx.lineTo(ROOM.x1, ROOM.y1);
  ctx.lineTo(ROOM.x1, ROOM.y0);
  ctx.lineTo(ROOM.x0, ROOM.y0);
  ctx.lineTo(ROOM.x0, ROOM.y1);
  ctx.lineTo(DOOR.x - 26, ROOM.y1);
  ctx.stroke();
  text(ctx, 'DOOR', DOOR.x, ROOM.y1 + 1, 8, '#6b4f3a', 900);

  // Stations.
  station(ctx, PHONE.x, PHONE.y, 56, 26, '#d7c1a5', 'PHONE');
  const ringing = s.phone.ringing;
  emoji(ctx, '☎️', PHONE.x + (ringing ? shake(2 + s.phone.age * 0.15) : 0), PHONE.y, 20);
  if (ringing) {
    const big = Math.min(16, 9 + s.phone.age * 0.3);
    text(ctx, 'RING!', PHONE.x + 30 + shake(1.5), PHONE.y - 18, big, '#d32f2f', 900);
  }

  station(ctx, BOTTLE.x, BOTTLE.y, 70, 26, '#cfd8dc', `BOTTLES (${s.formula} formula)`);
  emoji(ctx, '🍼', BOTTLE.x - 14, BOTTLE.y, 18);
  emoji(ctx, '🔥', BOTTLE.x + 14, BOTTLE.y, 16);

  TABLES.forEach((t, i) => {
    station(ctx, t.x, t.y, 60, 26, '#b3e5fc', i === 0 ? `CHANGING (${s.diapers} diapers)` : 'CHANGING');
    if (s.tables[i] === null) emoji(ctx, '🧷', t.x, t.y, 14);
  });
  station(ctx, BIN.x, BIN.y, 44, 26, '#ffe0b2', 'TOY BIN');
  emoji(ctx, '🧺', BIN.x, BIN.y, 20);

  if (s.crate.present) {
    emoji(ctx, '📦', CRATE.x + shake(Math.min(2, s.crate.age * 0.05)), CRATE.y, 30);
    text(ctx, 'DELIVERY · 2 people', CRATE.x, CRATE.y + 22, 8, '#5a4a3a', 900);
    if (s.crate.p > 0) ringProgress(ctx, CRATE.x, CRATE.y, s.crate.p, '#4caf50', 20);
  }

  CRIBS.forEach((c, i) => {
    ctx.fillStyle = '#fff8ee';
    ctx.fillRect(c.x - 22, c.y - 18, 44, 36);
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 2;
    ctx.strokeRect(c.x - 22, c.y - 18, 44, 36);
    ctx.lineWidth = 1;
    for (let bx = c.x - 18; bx <= c.x + 18; bx += 6) {
      ctx.beginPath();
      ctx.moveTo(bx, c.y - 18);
      ctx.lineTo(bx, c.y - 12);
      ctx.stroke();
    }
    if (s.cribs[i] === null) text(ctx, 'crib', c.x, c.y + 4, 8, '#bcaaa4', 700);
  });

  station(ctx, DESK.x, DESK.y, 90, 20, '#a1887f', '');
  text(ctx, 'FRONT DESK', DESK.x, DESK.y, 9, '#fff', 900);

  // Messes.
  for (const m of s.messes) {
    ctx.fillStyle = MESS_COLORS[m.kind % MESS_COLORS.length];
    ctx.globalAlpha = 0.85 * (1 - m.p * 0.7);
    ctx.beginPath();
    for (let a = 0; a < 8; a++) {
      const r = 9 + ((m.id * 7 + a * 13) % 6);
      const ang = (a / 8) * Math.PI * 2;
      const px = m.x + Math.cos(ang) * r;
      const py = m.y + Math.sin(ang) * r * 0.6;
      if (a === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
    if (m.kind === 0) emoji(ctx, '💩', m.x, m.y - 2, 11);
  }

  // Toys and bottles on the floor.
  for (const t of s.things) emoji(ctx, t.emoji, t.x, t.y, 15);

  if (s.roomba) emoji(ctx, '🤖', s.roomba.x, s.roomba.y, 18);

  // Babies not being carried.
  const held = new Set<number>();
  for (const b of s.babies) {
    if (b.at === 'held') {
      held.add(b.id);
      continue;
    }
    if (b.at !== 'floor' && b.at !== 'crib' && b.at !== 'table') continue;
    drawBaby(ctx, s, b.id, babyPos(s, b), time);
  }

  // Players, with whatever they carry.
  const players = Object.values(s.players);
  for (const p of players) {
    const at = pos.players[p.id] ?? p;
    const color = COLORS[p.color % COLORS.length];
    if (p.id === me) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(at.x, at.y, PLAYER_R + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(at.x, at.y + PLAYER_R, PLAYER_R, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(at.x, at.y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.stroke();
    const stressed = p.mini ? '😰' : p.holding?.kind === 'baby' ? '😬' : '😐';
    emoji(ctx, stressed, at.x, at.y, 16);
    text(ctx, p.name, at.x, at.y + PLAYER_R + 9, 9, '#222', 800);
    const h = p.holding;
    if (h?.kind === 'baby') drawBaby(ctx, s, h.id, { x: at.x + 10, y: at.y - 12 }, time);
    else if (h?.kind === 'bottle') emoji(ctx, '🍼', at.x + 12, at.y - 10, 16);
    else if (h?.kind === 'toy') emoji(ctx, h.emoji, at.x + 12, at.y - 10, 14);
    if (p.mini) {
      const label = p.mini.kind === 'bottle' ? '🔥 heating…' : p.mini.kind === 'crib' ? '🤫 lowering…' : '💬 talking…';
      text(ctx, label, at.x, at.y - PLAYER_R - 10, 9, '#333', 800);
    }
  }
  for (const p of players) {
    const a = p.act;
    if (!a) continue;
    ringProgress(ctx, a.x, a.y, a.p, a.waiting ? '#ff9800' : COLORS[p.color % COLORS.length]);
    if (a.waiting && Math.floor(time * 3) % 2 === 0) text(ctx, a.waiting, a.x, a.y - 26, 10, '#d84315', 900);
  }

  // Parents lined up outside.
  const line = lineParents(s);
  for (const q of s.parents) {
    if (q.state === 'waiting' || q.state === 'done') continue;
    const slot = line.indexOf(q);
    const angry = q.patience < 0.35 && q.state !== 'leaving';
    emoji(ctx, q.emoji, q.x + (angry ? shake(1.5) : 0), q.y, 24);
    if (q.kind === 'drop' && q.state !== 'leaving') {
      const b = s.babies.find((x) => x.id === q.babyId);
      if (b) emoji(ctx, BABY_LOOKS[b.look], q.x + 12, q.y + 8, 12);
    }
    if (q.state !== 'leaving') {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(q.x - 14, q.y + 16, 28, 4);
      ctx.fillStyle = q.patience > 0.6 ? '#4caf50' : q.patience > 0.3 ? '#ffb300' : '#e53935';
      ctx.fillRect(q.x - 14, q.y + 16, 28 * q.patience, 4);
      if (slot >= 0 && slot < 2 && q.state === 'queue' && q.talksLeft > 0) {
        text(ctx, q.talking ? '💬' : '❗', q.x + 14, q.y - 14, 12, '#e53935', 900);
      }
    }
    if (q.bubble && s.t < q.bubbleUntil) {
      bubble(ctx, q.bubble, q.x, q.y - 12, 140, { fill: q.state === 'leaving' ? '#ffebee' : '#fff' });
    } else if (q.state === 'waitBaby') {
      const b = s.babies.find((x) => x.id === q.babyId);
      bubble(ctx, `Where's ${b?.name ?? 'my baby'}?!`, q.x, q.y - 12, 120, { fill: '#fff3e0' });
    }
  }

  // The rival's taunt.
  if (s.taunt) bubble(ctx, s.taunt.text, rx + 40, 318, 200, { fill: '#fce4ec', color: '#880e4f', size: 11 });
}

function drawBaby(ctx: CanvasRenderingContext2D, s: GameState, id: number, at: { x: number; y: number }, time: number) {
  const b = s.babies.find((x) => x.id === id);
  if (!b) return;
  const crying = b.cry > 0.25 && !b.asleep;
  const dx = crying ? Math.sin(time * 35 + id) * (1 + b.cry * 2) : 0;
  emoji(ctx, BABY_LOOKS[b.look], at.x + dx, at.y, b.at === 'held' ? 18 : 20);
  if (b.asleep) emoji(ctx, '💤', at.x + 12, at.y - 12 + Math.sin(time * 2) * 2, 11);
  const icons: string[] = [];
  if (isHungry(b)) icons.push('🍼');
  if (isDirty(b)) icons.push(b.blowout ? '💥' : '💩');
  if (isTired(b)) icons.push('🥱');
  icons.forEach((ic, i) => emoji(ctx, ic, at.x - (icons.length - 1) * 6 + i * 12, at.y - 17, 10));
  if (crying) {
    const size = 8 + b.cry * 6;
    text(ctx, 'WAAH', at.x + dx * 2, at.y + 16, size, `rgba(211,47,47,${0.5 + b.cry * 0.5})`, 900);
  } else if (b.at !== 'held') {
    text(ctx, b.name, at.x, at.y + 15, 8, '#555', 700);
  }
}
