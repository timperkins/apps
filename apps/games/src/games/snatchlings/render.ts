// Drawing: everything is drawn in code (no image files).
import { drawBlocky, gait } from '../../hub/blocky';
import { BASES, CREATURES, H, LANE_H, LANE_Y, RARITIES, W, fmt } from './data';
import { income, isLocked, type Player, type State } from './sim';

export function drawCreature(ctx: CanvasRenderingContext2D, cid: number, x: number, y: number, k: number, t: number, phase = 0, walking = false) {
  const c = CREATURES[cid];
  if (!c) return;
  const bob = Math.sin(t * (walking ? 9 : 3) + phase) * (walking ? 2.5 : 1.5);
  const [rx, ry] = c.shape === 'tall' ? [20, 30] : c.shape === 'wide' ? [31, 21] : c.shape === 'bean' ? [24, 27] : [26, 25];
  ctx.save();
  ctx.translate(x, y + bob * k);
  ctx.scale(k, k);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath();
  ctx.ellipse(0, ry + 6 - bob, rx * 0.9, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // feet
  const step = walking ? Math.sin(t * 9 + phase) * 4 : 0;
  ctx.fillStyle = shade(c.body, -0.25);
  ctx.beginPath();
  ctx.ellipse(-rx * 0.45 + step, ry - 1, 7, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(rx * 0.45 - step, ry - 1, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = c.rarity;
  if (r === 'legendary' || r === 'mythic' || r === 'cosmic') {
    ctx.shadowColor = r === 'cosmic' ? `hsl(${(t * 120) % 360},100%,65%)` : RARITIES[r].color;
    ctx.shadowBlur = 18 + Math.sin(t * 4) * 6;
  }
  // extras behind the head
  if (c.extra === 'ears') {
    ctx.fillStyle = c.body;
    ctx.beginPath();
    ctx.arc(-rx * 0.65, -ry * 0.8, 9, 0, Math.PI * 2);
    ctx.arc(rx * 0.65, -ry * 0.8, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  if (c.extra === 'horns') {
    ctx.fillStyle = '#fff4d6';
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * rx * 0.35, -ry * 0.85);
      ctx.lineTo(sx * rx * 0.75, -ry * 1.45);
      ctx.lineTo(sx * rx * 0.7, -ry * 0.7);
      ctx.fill();
    }
  }
  // body
  ctx.fillStyle = c.body;
  ctx.beginPath();
  if (c.shape === 'bean') ctx.ellipse(0, 0, rx, ry, 0.25, 0, Math.PI * 2);
  else ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = r === 'cosmic' ? `hsl(${(t * 120) % 360},100%,60%)` : shade(c.body, -0.35);
  ctx.stroke();
  // belly
  ctx.fillStyle = c.belly;
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.35, rx * 0.6, ry * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // googly eyes
  const look = Math.sin(t * 1.3 + phase * 2) * 2;
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(sx * rx * 0.36, -ry * 0.3, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(sx * rx * 0.36 + look, -ry * 0.3 + 2 + Math.cos(t * 2 + phase + sx) * 1.2, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // grin
  ctx.strokeStyle = '#3a1f1f';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, -ry * 0.05, rx * 0.3, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // extras on top
  if (c.extra === 'antennae') {
    ctx.strokeStyle = shade(c.body, -0.4);
    ctx.lineWidth = 2;
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 6, -ry + 2);
      ctx.quadraticCurveTo(sx * 10, -ry - 14, sx * (14 + Math.sin(t * 5 + sx) * 3), -ry - 18);
      ctx.stroke();
      ctx.fillStyle = '#ff5a8a';
      ctx.beginPath();
      ctx.arc(sx * (14 + Math.sin(t * 5 + sx) * 3), -ry - 18, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (c.extra === 'crown') {
    ctx.fillStyle = '#ffd700';
    ctx.strokeStyle = '#a07000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-14, -ry + 4);
    ctx.lineTo(-14, -ry - 12);
    ctx.lineTo(-7, -ry - 4);
    ctx.lineTo(0, -ry - 16);
    ctx.lineTo(7, -ry - 4);
    ctx.lineTo(14, -ry - 12);
    ctx.lineTo(14, -ry + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (c.extra === 'halo') {
    ctx.strokeStyle = '#ffe866';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -ry - 10 + Math.sin(t * 3) * 2, 15, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // the prop it carries around
  ctx.font = '22px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(c.prop, rx * 0.95, ry * 0.15 + Math.sin(t * 2.5 + phase) * 2);
  ctx.restore();
}

function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function drawPlayer(ctx: CanvasRenderingContext2D, s: State, p: Player, me: boolean, t: number) {
  const stunned = p.stunUntil > s.t;
  ctx.save();
  ctx.translate(p.x, p.y);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath();
  ctx.ellipse(0, 20, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  if (me) {
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -t * 20;
    ctx.beginPath();
    ctx.arc(0, 4, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // body: a round sneaky snatcher in a bandit mask
  const wob = stunned ? Math.sin(t * 20) * 0.15 : 0;
  ctx.rotate(wob);
  drawBlocky(ctx, 0, 22, 50, { skin: '#f1c9a0', hair: '#3a2416', shirt: p.color, trim: '#1b1b2a', pants: '#2b2d42', hat: p.color, hatKind: 'cap' }, { look: p.face, walk: gait('snatch' + p.id, p.x, p.y, t, 50), arms: p.carry ? 1 : 0, noShadow: true });
  // the bandit mask
  ctx.fillStyle = '#1b1b2a';
  ctx.fillRect(-9.5, -21, 19, 7);
  ctx.fillStyle = '#fff';
  for (const sx of [-4, 4]) ctx.fillRect(sx + p.face * 3 - 1.8, -19.6, 3.6, 4);
  ctx.fillStyle = '#1b1b2a';
  for (const sx of [-4, 4]) ctx.fillRect(sx + p.face * 3.8 - 0.8, -18.8, 1.8, 2.4);
  if (stunned) {
    ctx.fillStyle = '#ffe14d';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      ctx.fillText('★', Math.cos(a) * 22, -28 + Math.sin(a) * 6);
    }
  }
  ctx.restore();
  if (p.carry) {
    const cid = s.bases[p.carry.base].peds[p.carry.ped];
    drawCreature(ctx, cid, p.x, p.y - 46, 0.75, t, p.id, true);
  }
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  const ny = p.carry ? p.y - 84 : p.y - 32;
  ctx.strokeText(p.name, p.x, ny);
  ctx.fillStyle = '#fff';
  ctx.fillText(p.name, p.x, ny);
}

export interface Camera { x: number; y: number; k: number }

export function camera(s: State, meId: number, cw: number, ch: number, prev?: Camera): Camera {
  const me = s.players.find((p) => p.id === meId);
  const k = Math.min(cw / 950, ch / 620) * (cw < 700 && ch > cw ? 1.5 : 1);
  let x = me ? me.x : W / 2, y = me ? me.y : H / 2;
  const vw = cw / k, vh = ch / k;
  x = vw >= W ? W / 2 : Math.max(vw / 2, Math.min(W - vw / 2, x));
  y = vh >= H ? H / 2 : Math.max(vh / 2, Math.min(H - vh / 2, y));
  if (prev) { x = prev.x + (x - prev.x) * 0.25; y = prev.y + (y - prev.y) * 0.25; }
  return { x, y, k };
}

export function draw(ctx: CanvasRenderingContext2D, s: State, meId: number, cam: Camera, t: number) {
  const cw = ctx.canvas.width, ch = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#2f7d3a';
  ctx.fillRect(0, 0, cw, ch);
  ctx.setTransform(cam.k, 0, 0, cam.k, cw / 2 - cam.x * cam.k, ch / 2 - cam.y * cam.k);
  const me = s.players.find((p) => p.id === meId);

  // grass
  ctx.fillStyle = '#48a34f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#52b058';
  for (let gx = 0; gx < W; gx += 60) for (let gy = 0; gy < H; gy += 60) if (((gx + gy) / 60) % 2 === 0) ctx.fillRect(gx, gy, 60, 60);

  // the parade carpet
  ctx.fillStyle = '#7a2148';
  ctx.fillRect(0, LANE_Y - LANE_H / 2, W, LANE_H);
  ctx.fillStyle = '#e8b33a';
  ctx.fillRect(0, LANE_Y - LANE_H / 2, W, 6);
  ctx.fillRect(0, LANE_Y + LANE_H / 2 - 6, W, 6);
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let ax = ((t * 60) % 160) - 160; ax < W + 160; ax += 160) ctx.fillText('›››', ax, LANE_Y);

  // bases
  BASES.forEach((b, i) => {
    const base = s.bases[i];
    const owner = s.players.find((p) => p.id === base.owner);
    const col = owner?.color ?? '#888';
    ctx.fillStyle = owner ? '#d9cbb0' : '#b8b0a2';
    ctx.fillRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
    ctx.fillStyle = col + '33';
    ctx.fillRect(b.rect.x, b.rect.y, b.rect.w, b.rect.h);
    ctx.fillStyle = '#3a2f3a';
    for (const w of b.walls) ctx.fillRect(w.x, w.y, w.w, w.h);
    ctx.fillStyle = col;
    for (const w of b.walls) {
      if (w.h === 16) ctx.fillRect(w.x, w.y + 6, w.w, 4);
      else ctx.fillRect(w.x + 6, w.y, 4, w.h);
    }
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    const label = owner ? `${owner.name}'s base · ${fmt(income(s, i))}/s` : 'Empty base';
    ctx.fillText(label, b.rect.x + b.rect.w / 2, b.top ? b.rect.y + 30 : b.rect.y + b.rect.h - 26);
    // pedestals
    b.peds.forEach((q, k) => {
      const cid = base.peds[k];
      ctx.fillStyle = '#8b8e98';
      ctx.beginPath();
      ctx.ellipse(q.x, q.y + 26, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b9bcc6';
      ctx.beginPath();
      ctx.ellipse(q.x, q.y + 22, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      if (cid < 0) return;
      const c = CREATURES[cid];
      ctx.strokeStyle = RARITIES[c.rarity].color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(q.x, q.y + 22, 34, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (base.out[k]) {
        ctx.fillStyle = '#ff3d3d';
        ctx.font = 'bold 30px system-ui, sans-serif';
        ctx.fillText('!', q.x, q.y + (Math.sin(t * 10) * 3));
        return;
      }
      drawCreature(ctx, cid, q.x, q.y, 0.8, t, k + i * 8);
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = '#1d5e1d';
      ctx.fillText(`+${fmt(c.income)}/s`, q.x, q.y + 46);
    });
    // lock button
    const locked = isLocked(s, i);
    const ready = base.lockReadyAt <= s.t;
    ctx.fillStyle = locked ? '#e0323c' : ready ? '#2fbf55' : '#777';
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(b.button.x, b.button.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '18px system-ui, "Apple Color Emoji", sans-serif';
    ctx.fillText(locked ? '🔒' : '🔓', b.button.x, b.button.y);
    if (locked || !ready) {
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = '#222';
      ctx.fillText(`${Math.ceil((locked ? base.lockedUntil : base.lockReadyAt) - s.t)}s`, b.button.x, b.button.y + 34);
    }
    if (locked) {
      // laser door
      const d = b.door;
      for (let k = 0; k < 3; k++) {
        ctx.strokeStyle = `rgba(255,${40 + k * 40},60,${0.6 + Math.sin(t * 20 + k) * 0.3})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y + 3 + k * 5);
        ctx.lineTo(d.x + d.w, d.y + 3 + k * 5);
        ctx.stroke();
      }
    }
  });

  // walkers on the parade
  for (const w of s.parade) {
    drawCreature(ctx, w.cid, w.x, LANE_Y - 8, 0.9, t, w.uid, true);
    const c = CREATURES[w.cid];
    const can = me ? me.cash >= c.price : false;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tag = fmt(c.price);
    const tw = ctx.measureText(tag).width + 12;
    ctx.fillStyle = can ? '#2fbf55' : '#333';
    ctx.fillRect(w.x - tw / 2, LANE_Y + 26, tw, 18);
    ctx.fillStyle = '#fff';
    ctx.fillText(tag, w.x, LANE_Y + 36);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = RARITIES[c.rarity].color;
    ctx.strokeStyle = 'rgba(0,0,0,.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(c.name, w.x, LANE_Y - 50);
    ctx.fillText(c.name, w.x, LANE_Y - 50);
  }

  // players, front ones last
  for (const p of [...s.players].sort((a, b) => a.y - b.y)) drawPlayer(ctx, s, p, p.id === meId, t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
