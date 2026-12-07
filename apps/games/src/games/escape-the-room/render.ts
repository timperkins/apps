// Escape the Room drawing: everything is drawn in code on a 2D canvas, seen from above.
import { ITEM_INFO, KEY_COLORS, T, TK_MAX, type Item } from './data';
import { BARS, FLOOR, GLASS, SHELF, TABLE, VOID, WALL, ITEM_LIST, FOE_KINDS, type Parsed, type Seen } from './sim';

export interface Look { name: string; color: string; bot: boolean }
export interface DObj { id: number; kind: number; x: number; y: number; v: number; held: number }
export interface DFoe { id: number; kind: number; x: number; y: number; hp: number; face: number; flags: number }
export interface DBolt { id: number; x: number; y: number; vx: number; vy: number; foe: boolean }
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string; ring?: boolean; cloud?: boolean; beam?: { x2: number; y2: number } }

export interface View {
  lv: Parsed; st: number[]; players: Seen[]; look: (id: number) => Look; me: number;
  objs: DObj[]; foes: DFoe[]; bolts: DBolt[]; particles: Particle[]; time: number;
  cam: { x: number; y: number; z: number };
  useT: number; tk: { x: number; y: number } | null;
}

export function aimCamera(cam: View['cam'], lv: Parsed, me: Seen | undefined, W: number, H: number, dt: number) {
  const lw = lv.w * T, lh = lv.h * T;
  const fit = Math.min(W / lw, H / lh) * 0.96;
  const z = Math.min(1.7, Math.max(fit, Math.min(W, H) / (9.5 * T)));
  cam.z = cam.z ? cam.z + (z - cam.z) * Math.min(1, dt * 4) : z;
  let tx = me ? me.x : lw / 2, ty = me ? me.y : lh / 2;
  const vw = W / cam.z, vh = H / cam.z;
  tx = vw >= lw ? lw / 2 : Math.max(vw / 2, Math.min(lw - vw / 2, tx));
  ty = vh >= lh ? lh / 2 : Math.max(vh / 2, Math.min(lh - vh / 2, ty));
  if (!cam.x && !cam.y) { cam.x = tx; cam.y = ty; }
  cam.x += (tx - cam.x) * Math.min(1, dt * 8);
  cam.y += (ty - cam.y) * Math.min(1, dt * 8);
}

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function draw(ctx: CanvasRenderingContext2D, W: number, H: number, v: View) {
  const { lv, st, cam, time } = v;
  ctx.fillStyle = '#0d0b12';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.z, cam.z);
  ctx.translate(-cam.x, -cam.y);
  const floor = lv.lv.floor, wall = lv.lv.wall;
  const x0 = Math.max(0, Math.floor((cam.x - W / 2 / cam.z) / T) - 1), x1 = Math.min(lv.w - 1, Math.ceil((cam.x + W / 2 / cam.z) / T) + 1);
  const y0 = Math.max(0, Math.floor((cam.y - H / 2 / cam.z) / T) - 1), y1 = Math.min(lv.h - 1, Math.ceil((cam.y + H / 2 / cam.z) / T) + 1);

  // floor and walls
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const tile = lv.tiles[ty * lv.w + tx], x = tx * T, y = ty * T;
    if (tile === VOID) continue;
    if (tile !== WALL) {
      ctx.fillStyle = (tx + ty) % 2 ? floor : shade(floor, 0.05);
      ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = 'rgba(0,0,0,.12)';
      ctx.strokeRect(x + 0.5, y + 0.5, T - 1, T - 1);
    }
    if (tile === WALL) {
      ctx.fillStyle = wall; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = shade(wall, 0.12); ctx.fillRect(x, y, T, 6);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      ctx.fillRect(x + (ty % 2 ? 0 : 20), y + 14, 1.5, 12); ctx.fillRect(x, y + 26, T, 1.5);
    } else if (tile === SHELF) {
      ctx.fillStyle = '#5b3a22'; ctx.fillRect(x + 1, y + 2, T - 2, T - 6);
      const cols = ['#c0392b', '#2e86c1', '#27ae60', '#f1c40f', '#8e44ad', '#e67e22'];
      for (let r = 0; r < 2; r++) for (let b = 0; b < 6; b++) { ctx.fillStyle = cols[(tx * 3 + ty + b + r) % 6]; ctx.fillRect(x + 4 + b * 5.4, y + 5 + r * 16, 4.4, 13); }
    } else if (tile === TABLE) {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; rr(ctx, x + 5, y + 8, T - 8, T - 10, 5); ctx.fill();
      ctx.fillStyle = '#8a5a35'; rr(ctx, x + 3, y + 4, T - 8, T - 12, 5); ctx.fill();
      ctx.fillStyle = '#a06c43'; ctx.fillRect(x + 6, y + 7, T - 14, 3);
    } else if (tile === BARS) {
      ctx.fillStyle = '#2b2b33'; ctx.fillRect(x, y + 16, T, 8);
      ctx.fillStyle = '#9aa1ad';
      for (let b = 0; b < 4; b++) ctx.fillRect(x + 4 + b * 10, y, 3, T);
    } else if (tile === GLASS) {
      ctx.fillStyle = 'rgba(160,220,255,.35)'; ctx.fillRect(x, y, T, T);
      ctx.strokeStyle = 'rgba(220,245,255,.8)'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, T - 2, T - 2);
      ctx.beginPath(); ctx.moveTo(x + 8, y + 30); ctx.lineTo(x + 18, y + 10); ctx.stroke(); ctx.lineWidth = 1;
    }
    void FLOOR;
  }

  // things
  lv.things.forEach((th, i) => {
    if (th.tx < x0 || th.tx > x1 || th.ty < y0 || th.ty > y1) return;
    drawThing(ctx, v, i, th.tx * T, th.ty * T, st[i], time);
  });

  // use target outline
  if (v.useT >= 0) {
    const th = lv.things[v.useT];
    ctx.strokeStyle = `rgba(255,240,120,${0.6 + Math.sin(time * 6) * 0.3})`;
    ctx.lineWidth = 3;
    rr(ctx, th.tx * T + 1, th.ty * T + 1, T - 2, T - 2, 6); ctx.stroke();
    ctx.lineWidth = 1;
  }

  // objects on the floor
  for (const o of v.objs) if (!o.held) drawObj(ctx, o, time);
  // telekinesis target
  if (v.tk) {
    ctx.strokeStyle = `rgba(150,120,255,${0.55 + Math.sin(time * 8) * 0.35})`;
    ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(v.tk.x, v.tk.y, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 1;
  }
  for (const f of v.foes) drawFoe(ctx, f, time);
  for (const p of v.players) drawPlayer(ctx, p, v.look(p.id), p.id === v.me, time);
  // levitated things float above everyone, with a beam
  for (const o of v.objs) if (o.held) {
    const p = v.players.find((q) => q.id === o.held);
    if (p) {
      ctx.strokeStyle = 'rgba(170,140,255,.55)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(o.x, o.y - 10); ctx.stroke(); ctx.lineWidth = 1;
    }
    ctx.save(); ctx.translate(0, -10 + Math.sin(time * 5) * 2);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(o.x, o.y + 22, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    drawObj(ctx, o, time);
    ctx.restore();
  }
  for (const b of v.bolts) {
    const a = Math.atan2(b.vy, b.vx);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
    ctx.strokeStyle = b.foe ? '#ff5a5a' : '#ffe08a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(6, 0); ctx.stroke();
    ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(3, -4); ctx.lineTo(3, 4); ctx.fill();
    ctx.restore(); ctx.lineWidth = 1;
  }
  // particles
  for (const q of v.particles) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = a;
    if (q.text) {
      ctx.font = `900 ${q.size}px ui-rounded, system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(q.text, q.x, q.y);
      ctx.fillStyle = q.color; ctx.fillText(q.text, q.x, q.y); ctx.lineWidth = 1;
    } else if (q.beam) {
      ctx.strokeStyle = q.color; ctx.lineWidth = q.size;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.beam.x2, q.beam.y2); ctx.stroke(); ctx.lineWidth = 1;
    } else if (q.ring) {
      ctx.strokeStyle = q.color; ctx.lineWidth = 6 * a;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1 - a) + 8, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
    } else if (q.cloud) {
      ctx.fillStyle = q.color; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * (1.4 - a * 0.4), 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawThing(ctx: CanvasRenderingContext2D, v: View, i: number, x: number, y: number, s: number, time: number) {
  const th = v.lv.things[i], d = th.def, cx = x + T / 2, cy = y + T / 2;
  switch (th.k) {
    case 'door': {
      const hidden = d?.k === 'door' && d.hidden;
      if (s) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x, y, T, T); ctx.fillStyle = '#4a3020'; ctx.fillRect(x, y, 5, T); ctx.fillRect(x + T - 5, y, 5, T); return; }
      if (hidden) { ctx.fillStyle = v.lv.lv.wall; ctx.fillRect(x, y, T, T); ctx.fillStyle = shade(v.lv.lv.wall, 0.12); ctx.fillRect(x, y, T, 6); ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(x + 4, y + 8, T - 8, T - 12); return; }
      const key = d?.k === 'door' ? d.key : undefined;
      ctx.fillStyle = key ? '#6b4a2b' : '#555c6b';
      ctx.fillRect(x, y, T, T);
      ctx.fillStyle = key ? '#8a6038' : '#717a8c'; ctx.fillRect(x + 4, y + 4, T - 8, T - 8);
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.strokeRect(x + 8, y + 8, T - 16, T - 16);
      if (key) {
        ctx.fillStyle = KEY_COLORS[key] ?? '#fc0'; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillRect(cx - 1.5, cy - 2, 3, 6);
      } else { ctx.fillStyle = '#ffcf4a'; ctx.fillRect(cx - 8, cy - 2, 16, 4); }
      return;
    }
    case 'drawer':
      ctx.fillStyle = '#6e4529'; rr(ctx, x + 3, y + 3, T - 6, T - 6, 4); ctx.fill();
      ctx.fillStyle = '#87593a'; ctx.fillRect(x + 6, y + 7, T - 12, 11); ctx.fillRect(x + 6, y + 21, T - 12, 11);
      ctx.fillStyle = '#e8c070'; ctx.fillRect(cx - 4, y + 11, 8, 3); ctx.fillRect(cx - 4, y + 25, 8, 3);
      if (s) { ctx.fillStyle = '#3a2416'; ctx.fillRect(x + 6, y + 21, T - 12, 14); }
      return;
    case 'lever': {
      ctx.fillStyle = '#3d3d47'; rr(ctx, x + 10, y + 14, 20, 16, 4); ctx.fill();
      const a = s ? 0.7 : -0.7;
      ctx.strokeStyle = '#c9ccd4'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx + Math.sin(a) * 15, cy + 4 - Math.cos(a) * 15); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = s ? '#4fe36b' : '#e04848'; ctx.beginPath(); ctx.arc(cx + Math.sin(a) * 15, cy + 4 - Math.cos(a) * 15, 5, 0, Math.PI * 2); ctx.fill();
      return;
    }
    case 'plate':
      ctx.fillStyle = s ? '#7a7f89' : '#a9afba'; rr(ctx, x + 6, y + 6, T - 12, T - 12, 4); ctx.fill();
      ctx.strokeStyle = s ? '#4fe36b' : '#585d66'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      return;
    case 'button':
      ctx.fillStyle = '#4a4f5c'; rr(ctx, x + 8, y + 8, T - 16, T - 16, 5); ctx.fill();
      ctx.fillStyle = s ? '#ffde59' : '#e04848'; ctx.beginPath(); ctx.arc(cx, cy, s ? 7 : 8, 0, Math.PI * 2); ctx.fill();
      if (s) { ctx.strokeStyle = 'rgba(255,222,89,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 12 + Math.sin(time * 10) * 2, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
      return;
    case 'secret':
      ctx.fillStyle = v.lv.lv.wall; ctx.fillRect(x, y, T, T);
      if (!s) {
        // a painting of a crow on the wall
        ctx.fillStyle = '#c9a24a'; ctx.fillRect(x + 6, y + 5, T - 12, T - 10);
        ctx.fillStyle = '#6d8fb3'; ctx.fillRect(x + 9, y + 8, T - 18, T - 16);
        ctx.fillStyle = '#1b1b22'; ctx.beginPath(); ctx.ellipse(cx, cy + 2, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(cx + 5, cy); ctx.lineTo(cx + 10, cy - 1); ctx.lineTo(cx + 5, cy + 2); ctx.fill();
      } else {
        ctx.fillStyle = '#120d0a'; rr(ctx, x + 6, y + 6, T - 12, T - 12, 3); ctx.fill();
        if (s === 1) { ctx.fillStyle = `rgba(255,230,120,${0.5 + Math.sin(time * 6) * 0.4})`; ctx.fillText('✨', x + 12, y + 26); }
      }
      return;
    case 'vent':
      ctx.fillStyle = v.lv.lv.wall; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = s ? '#0c0c10' : '#8c929c'; rr(ctx, x + 5, y + 7, T - 10, T - 14, 3); ctx.fill();
      if (!s) {
        ctx.fillStyle = '#5a5f68'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 8, y + 10 + k * 5.5, T - 16, 2.5);
        ctx.fillStyle = '#d6d9de'; for (const [sx, sy] of [[8, 10], [T - 8, 10], [8, T - 10], [T - 8, T - 10]]) { ctx.beginPath(); ctx.arc(x + sx, y + sy, 1.8, 0, Math.PI * 2); ctx.fill(); }
      }
      return;
    case 'keypad':
      ctx.fillStyle = v.lv.lv.wall; ctx.fillRect(x, y, T, T);
      ctx.fillStyle = '#2a2d36'; rr(ctx, x + 8, y + 4, T - 16, T - 8, 3); ctx.fill();
      ctx.fillStyle = s ? '#4fe36b' : '#e04848'; ctx.fillRect(x + 11, y + 7, T - 22, 4);
      ctx.fillStyle = '#c8ccd6';
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) ctx.fillRect(x + 11 + c * 6.5, y + 14 + r * 6.5, 4.5, 4.5);
      return;
    case 'tube':
      ctx.fillStyle = '#7a5a2a'; rr(ctx, x + 4, y + 4, T - 8, T - 8, 8); ctx.fill();
      ctx.fillStyle = '#d4a64a'; rr(ctx, x + 8, y + 8, T - 16, T - 16, 6); ctx.fill();
      ctx.fillStyle = '#2b2116'; ctx.beginPath(); ctx.arc(cx, cy, 7, 0, Math.PI * 2); ctx.fill();
      if (s) { ctx.fillStyle = '#e9edf2'; rr(ctx, cx - 5, cy - 9, 10, 18, 5); ctx.fill(); ctx.fillStyle = '#e04848'; ctx.fillRect(cx - 5, cy - 2, 10, 3); }
      return;
    case 'ptube':
      ctx.fillStyle = '#2d3a4a'; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = s ? `rgba(120,220,255,${0.35 + Math.sin(time * 5) * 0.15})` : 'rgba(80,90,100,.5)';
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d4a64a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 16, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      if (s) { ctx.fillStyle = '#fff'; ctx.font = '900 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TUBE', cx, cy + 3); }
      return;
    case 'gas': {
      const trap = d?.k === 'gas' && d.trap;
      if (!trap || s) {
        ctx.fillStyle = '#3d4440'; rr(ctx, x + 9, y + 9, T - 18, T - 18, 3); ctx.fill();
        ctx.fillStyle = '#20251f'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 11, y + 12 + k * 5, T - 22, 2);
      }
      if (s) {
        for (let k = 0; k < 5; k++) {
          const a = time * 1.7 + k * 1.3, r = 14 + (k % 3) * 5;
          ctx.fillStyle = `rgba(140,230,90,${0.22 + 0.08 * Math.sin(time * 3 + k)})`;
          ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, r, 0, Math.PI * 2); ctx.fill();
        }
      }
      return;
    }
    case 'fire':
      if (!s) { ctx.fillStyle = 'rgba(20,20,20,.45)'; ctx.beginPath(); ctx.ellipse(cx, cy, 15, 11, 0, 0, Math.PI * 2); ctx.fill(); return; }
      for (let k = 0; k < 4; k++) {
        const fx = cx - 12 + k * 8, h = 18 + Math.sin(time * 12 + k * 2 + th.tx) * 6;
        ctx.fillStyle = '#ff6a1a'; ctx.beginPath(); ctx.moveTo(fx - 7, cy + 14); ctx.quadraticCurveTo(fx, cy + 14 - h * 1.6, fx + 7, cy + 14); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.moveTo(fx - 4, cy + 14); ctx.quadraticCurveTo(fx, cy + 14 - h, fx + 4, cy + 14); ctx.fill();
      }
      return;
    case 'candle':
      ctx.fillStyle = '#8a5a35'; rr(ctx, x + 4, y + 6, T - 8, T - 12, 5); ctx.fill();
      ctx.fillStyle = '#f4ecd6'; ctx.fillRect(cx - 4, cy - 4, 8, 14);
      ctx.fillStyle = `rgba(255,200,80,${0.25 + Math.sin(time * 9) * 0.08})`; ctx.beginPath(); ctx.arc(cx, cy - 8, 14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb02a'; ctx.beginPath(); ctx.ellipse(cx, cy - 9, 3, 6 + Math.sin(time * 14) * 1, 0, 0, Math.PI * 2); ctx.fill();
      return;
    case 'crack':
      if (s) {
        ctx.fillStyle = v.lv.lv.wall; ctx.fillRect(x, y, T, T);
        ctx.strokeStyle = '#0b0a0c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 10, y + 4); ctx.lineTo(x + 18, y + 16); ctx.lineTo(x + 12, y + 24); ctx.lineTo(x + 22, y + 36); ctx.moveTo(x + 18, y + 16); ctx.lineTo(x + 30, y + 12); ctx.stroke(); ctx.lineWidth = 1;
      } else {
        ctx.fillStyle = '#5c544c'; for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.arc(x + 6 + (k * 13) % 30, y + 8 + (k * 7) % 26, 3 + (k % 3), 0, Math.PI * 2); ctx.fill(); }
      }
      return;
    case 'pit':
      if (s) {
        ctx.fillStyle = '#050407'; ctx.fillRect(x, y, T, T);
        ctx.fillStyle = 'rgba(255,255,255,.04)'; ctx.fillRect(x, y, T, 5);
      } else {
        ctx.fillStyle = '#7d5531'; ctx.fillRect(x + 2, y + 2, T - 4, T - 4);
        ctx.strokeStyle = '#4e321b'; ctx.lineWidth = 2; ctx.strokeRect(x + 4, y + 4, T - 8, T - 8);
        ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + T - 4, y + T - 4); ctx.stroke(); ctx.lineWidth = 1;
      }
      return;
    case 'exit':
      ctx.fillStyle = s ? '#123a1c' : '#3d3f46'; rr(ctx, x + 3, y + 3, T - 6, T - 6, 6); ctx.fill();
      if (s) {
        ctx.fillStyle = `rgba(90,255,140,${0.35 + Math.sin(time * 4) * 0.2})`; rr(ctx, x + 6, y + 6, T - 12, T - 12, 4); ctx.fill();
        ctx.fillStyle = '#b5ffcb'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 11, y + 10 + k * 8, T - 22, 3);
        ctx.fillStyle = '#fff'; ctx.font = '900 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('EXIT', cx, y + T + 9);
      } else {
        ctx.strokeStyle = '#6b6e78'; ctx.lineWidth = 2; ctx.strokeRect(x + 7, y + 7, T - 14, T - 14); ctx.lineWidth = 1;
        ctx.fillStyle = '#e04848'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
      }
      return;
    case 'trip':
      if (!s) return;
      ctx.strokeStyle = 'rgba(230,230,240,.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x + 2, cy); ctx.lineTo(x + T - 2, cy); ctx.stroke();
      ctx.fillStyle = '#e04848'; ctx.fillRect(x, cy - 2, 4, 4); ctx.fillRect(x + T - 4, cy - 2, 4, 4);
      return;
    case 'device': {
      const off = !!s;
      ctx.fillStyle = off ? '#4a4d55' : '#5b2a6e'; rr(ctx, x + 1, y + 1, T - 2, T - 2, 6); ctx.fill();
      ctx.fillStyle = off ? '#666a74' : '#8c3fb0'; rr(ctx, x + 5, y + 5, T - 10, T - 16, 4); ctx.fill();
      if (!off) {
        for (let k = 0; k < 3; k++) { ctx.fillStyle = Math.sin(time * 8 + k * 2) > 0 ? '#ff4d6d' : '#ffd23f'; ctx.beginPath(); ctx.arc(x + 11 + k * 9, y + T - 8, 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = `rgba(255,80,120,${0.4 + Math.sin(time * 6) * 0.3})`; ctx.lineWidth = 3; rr(ctx, x - 2, y - 2, T + 4, T + 4, 8); ctx.stroke(); ctx.lineWidth = 1;
      } else { ctx.fillStyle = '#4fe36b'; ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('✓', cx, cy + 4); }
      return;
    }
    case 'gen': {
      if (s <= 0) { ctx.fillStyle = '#2b2b31'; ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#555'; ctx.fillRect(cx - 10, cy - 3, 20, 6); return; }
      ctx.fillStyle = '#3c3f4a'; ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(110,200,255,${0.5 + Math.sin(time * 10) * 0.3})`; ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const a = time * 3 + k; ctx.lineTo(cx + Math.cos(a) * (8 + (k % 2) * 8), cy + Math.sin(a) * (8 + (k % 2) * 8)); } ctx.stroke(); ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k < s ? '#6cf' : '#333'; ctx.fillRect(x + 6 + k * 7.5, y + T - 5, 6, 3); }
      return;
    }
    case 'note':
      ctx.fillStyle = '#f2ead4'; ctx.fillRect(x + 10, y + 8, T - 20, T - 16);
      ctx.fillStyle = '#9a8f78'; for (let k = 0; k < 3; k++) ctx.fillRect(x + 13, y + 13 + k * 5, T - 26, 1.5);
      return;
  }
}

function drawObj(ctx: CanvasRenderingContext2D, o: DObj, time: number) {
  if (o.kind === 0) {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(o.x - 15, o.y - 11, 32, 30);
    ctx.fillStyle = '#b07a3e'; ctx.fillRect(o.x - 16, o.y - 16, 32, 32);
    ctx.strokeStyle = '#6e4620'; ctx.lineWidth = 3; ctx.strokeRect(o.x - 14.5, o.y - 14.5, 29, 29);
    ctx.beginPath(); ctx.moveTo(o.x - 14, o.y - 14); ctx.lineTo(o.x + 14, o.y + 14); ctx.moveTo(o.x + 14, o.y - 14); ctx.lineTo(o.x - 14, o.y + 14); ctx.stroke(); ctx.lineWidth = 1;
  } else if (o.kind === 1) {
    const it = ITEM_LIST[o.v] as Item | undefined;
    const bob = Math.sin(time * 3 + o.id) * 2;
    ctx.fillStyle = 'rgba(255,240,150,.25)'; ctx.beginPath(); ctx.arc(o.x, o.y + bob, 15, 0, Math.PI * 2); ctx.fill();
    ctx.font = '20px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(it ? ITEM_INFO[it].icon : '?', o.x, o.y + bob);
    if (it && KEY_COLORS[it]) { ctx.fillStyle = KEY_COLORS[it]; ctx.beginPath(); ctx.arc(o.x + 10, o.y + 9 + bob, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.textBaseline = 'alphabetic';
  } else {
    const lit = o.v > 0;
    ctx.fillStyle = '#2f4a2a'; ctx.beginPath(); ctx.arc(o.x, o.y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#58744f'; ctx.beginPath(); ctx.arc(o.x - 3, o.y - 3, 3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#999'; ctx.fillRect(o.x - 2, o.y - 13, 4, 5);
    if (lit) {
      const blink = Math.sin(time * (o.v < 10 ? 30 : 12)) > 0;
      if (blink) { ctx.fillStyle = 'rgba(255,60,60,.45)'; ctx.beginPath(); ctx.arc(o.x, o.y, 16, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.font = '900 11px sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText(String(Math.ceil(o.v / 10)), o.x, o.y - 16); ctx.fillText(String(Math.ceil(o.v / 10)), o.x, o.y - 16); ctx.lineWidth = 1;
    }
  }
}

function drawFoe(ctx: CanvasRenderingContext2D, f: DFoe, time: number) {
  const kind = FOE_KINDS[f.kind];
  const boss = kind === 'boss';
  const r = boss ? 20 : 14;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(f.x, f.y + r * 0.7, r, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
  ctx.save(); ctx.translate(f.x, f.y);
  if (f.flags & 1) ctx.rotate(Math.sin(time * 30) * 0.2);
  // cloak
  ctx.fillStyle = boss ? '#2a1838' : '#17151c';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  const sash = boss ? '#a14dd6' : kind === 'blade' ? '#e04848' : kind === 'bow' ? '#3fbf6a' : '#f08a24';
  ctx.strokeStyle = sash; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r - 3, -0.6, 0.6); ctx.stroke(); ctx.lineWidth = 1;
  // hood and face
  const fx = Math.cos(f.face), fy = Math.sin(f.face);
  ctx.fillStyle = boss ? '#3b2550' : '#24212b'; ctx.beginPath(); ctx.arc(fx * 3, fy * 3, r * 0.65, 0, Math.PI * 2); ctx.fill();
  if (boss) {
    // Crowe's beaked mask and tall hat brim
    ctx.fillStyle = '#e7d9b8';
    ctx.beginPath(); ctx.moveTo(fx * 4 - fy * 6, fy * 4 + fx * 6); ctx.lineTo(fx * 22, fy * 22); ctx.lineTo(fx * 4 + fy * 6, fy * 4 - fx * 6); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a14dd6'; ctx.fillRect(-9, -2, 18, 3);
  } else {
    ctx.fillStyle = '#ffeb6b';
    ctx.beginPath(); ctx.arc(fx * 7 - fy * 3, fy * 7 + fx * 3, 1.8, 0, Math.PI * 2); ctx.arc(fx * 7 + fy * 3, fy * 7 - fx * 3, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  // weapon
  ctx.rotate(f.face);
  if (kind === 'blade') { ctx.fillStyle = '#d8dde6'; ctx.fillRect(r - 2, 4, 12, 3); }
  else if (kind === 'bow') { ctx.strokeStyle = '#8a5a35'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r - 4, 0, 9, -1.2, 1.2); ctx.stroke(); ctx.lineWidth = 1; }
  else if (kind === 'bomb') { ctx.fillStyle = '#2f4a2a'; ctx.beginPath(); ctx.arc(r, 6, 5, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  if (f.flags & 2) {
    ctx.strokeStyle = `rgba(120,200,255,${0.6 + Math.sin(time * 7) * 0.3})`; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(120,200,255,.15)';
    ctx.beginPath(); ctx.arc(f.x, f.y, r + 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
  }
  // health
  const max = boss ? 14 : 2;
  if (boss || f.hp < max) {
    const w = boss ? 60 : 26;
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(f.x - w / 2, f.y - r - 12, w, 5);
    ctx.fillStyle = '#ff4d6d'; ctx.fillRect(f.x - w / 2, f.y - r - 12, (w * Math.max(0, f.hp)) / max, 5);
  }
  if (boss) {
    ctx.font = '900 12px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('Dr. Crowe', f.x, f.y - r - 16); ctx.fillStyle = '#e6c8ff'; ctx.fillText('Dr. Crowe', f.x, f.y - r - 16); ctx.lineWidth = 1;
  } else if (f.flags & 4) {
    ctx.font = '900 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff4d4d'; ctx.fillText('!', f.x, f.y - r - 14);
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Seen, look: Look, me: boolean, time: number) {
  if (!p.alive) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = look.color; ctx.beginPath(); ctx.ellipse(p.x, p.y, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💫', p.x, p.y - 8);
    return;
  }
  const fx = Math.cos(p.face), fy = Math.sin(p.face);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
  if (me) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(p.x, p.y + 10, 18, 8, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; }
  // suit
  ctx.fillStyle = p.hurt ? '#fff' : '#22252e';
  ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = look.color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
  // telekinesis gloves
  const glow = p.held ? 1 : 0.4 + 0.1 * Math.sin(time * 4);
  for (const side of [-1, 1]) {
    const hx = p.x + fx * 11 - fy * 10 * side, hy = p.y + fy * 11 + fx * 10 * side;
    ctx.fillStyle = `rgba(170,140,255,${glow * 0.5})`; ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9b7bff'; ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill();
  }
  // head with sunglasses
  ctx.fillStyle = '#f1c9a5'; ctx.beginPath(); ctx.arc(p.x + fx * 2, p.y + fy * 2, 7.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = look.color; ctx.beginPath(); ctx.arc(p.x - fx * 1.5, p.y - fy * 1.5, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(p.x + fx * 6 - fy * 3, p.y + fy * 6 + fx * 3, 2.2, 0, Math.PI * 2); ctx.arc(p.x + fx * 6 + fy * 3, p.y + fy * 6 - fx * 3, 2.2, 0, Math.PI * 2); ctx.fill();
  if (p.shield) {
    ctx.strokeStyle = '#c0d4ff'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(p.x, p.y, 20, p.face - 1, p.face + 1); ctx.stroke();
    ctx.strokeStyle = '#4a6fb5'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  }
  ctx.font = '700 11px ui-rounded, system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
  const label = look.name + (look.bot ? ' 🤖' : '');
  ctx.strokeText(label, p.x, p.y - 20); ctx.fillStyle = '#fff'; ctx.fillText(label, p.x, p.y - 20); ctx.lineWidth = 1;
  if (!me && p.hp < 5) { for (let k = 0; k < 5; k++) { ctx.fillStyle = k < p.hp ? '#ff4d6d' : 'rgba(255,255,255,.25)'; ctx.fillRect(p.x - 12 + k * 5, p.y + 18, 4, 3); } }
  void TK_MAX;
}
