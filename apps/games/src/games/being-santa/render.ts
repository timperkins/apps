// Being Santa drawing: the house from above (lit for Santa, pitch black but for flashlights for kids),
// the North Pole and the sleigh ride. All drawn in code.
import { drawBlocky, gait, type Walk } from '../../hub/blocky';
import { KID_COLORS } from './data';
import { rayLen, type House } from './house';
import type { Gift, KidState } from './sim';
import type { TrapKind } from './data';

export interface DKid { id: number; pid: number; x: number; y: number; a: number; st: KidState; nice: boolean; gift: Gift; color: number; name: string; bed: number; range: number; half: number; }
export interface DrawState {
  hs: House;
  santa: { x: number; y: number; a: number; hid: number; seen: number; stuck: number; lit: number } | null;
  kids: DKid[];
  decoys: { x: number; y: number; a: number }[];
  traps: { x: number; y: number; k: TrapKind; by: number }[];
  plate: { taken: boolean; milk: boolean };
  /** Stray cookies still on the floor. */
  extras: { x: number; y: number }[];
  /** 'santa' sees the dim house; 'kid' sees only flashlights. */
  role: 'santa' | 'kid';
  myKid: number; // kid id (kid view)
  myPid: number;
  time: number;
  gifts: number; // presents under the tree
}
export interface Cam { x: number; y: number; S: number; w: number; h: number; }

const isUp = (st: KidState) => st !== 'sleep';
const looking = (st: KidState) => st === 'awake' || st === 'chase' || st === 'search' || st === 'back' || st === 'prep';

let shade: HTMLCanvasElement | null = null;

/** Each house is painted in one of these (house.ts picks one from the seed). */
const THEME = [
  { bed: '#6a5a86', kit: ['#d9d2bf', '#b8ae96'], liv: ['#8a5c3a', '#80542f'], tree: ['#7a4e30', '#71472a'], wall: '#2b2236', wallTop: '#4a3a5e', rug: 'rgba(170,40,50,.55)', rug2: 'rgba(40,90,60,.45)' },
  { bed: '#4f7a8a', kit: ['#e6e0d0', '#9fb4c2'], liv: ['#a07a52', '#946e48'], tree: ['#8c6a46', '#82603e'], wall: '#1f2c3a', wallTop: '#36506a', rug: 'rgba(40,80,160,.5)', rug2: 'rgba(200,160,60,.4)' },
  { bed: '#8a5a6a', kit: ['#f0e6d8', '#d4a8a0'], liv: ['#6e4a36', '#65432f'], tree: ['#5e3f2c', '#563926'], wall: '#3a2220', wallTop: '#64403a', rug: 'rgba(40,120,70,.55)', rug2: 'rgba(160,60,120,.4)' },
  { bed: '#5c7a52', kit: ['#ddd8c4', '#b9c29a'], liv: ['#7c6a5a', '#736252'], tree: ['#6e5a48', '#665341'], wall: '#26281e', wallTop: '#45503a', rug: 'rgba(180,50,40,.5)', rug2: 'rgba(60,70,150,.4)' },
];

export function drawHouse(ctx: CanvasRenderingContext2D, cam: Cam, d: DrawState) {
  const { hs } = d, S = cam.S;
  const X = (x: number) => (x - cam.x) * S + cam.w / 2, Y = (y: number) => (y - cam.y) * S + cam.h / 2;
  ctx.fillStyle = '#05060d';
  ctx.fillRect(0, 0, cam.w, cam.h);

  // floors
  for (let j = 0; j < hs.h; j++) for (let i = 0; i < hs.w; i++) {
    const t = hs.t[j * hs.w + i];
    if (t === 1) continue;
    const room = hs.room[j * hs.w + i];
    const th = THEME[hs.theme] ?? THEME[0];
    let c = th.bed;
    if (room === 'kitchen') c = (i + j) % 2 ? th.kit[0] : th.kit[1];
    else if (room === 'living') c = j % 2 ? th.liv[0] : th.liv[1];
    else if (room === 'tree') c = j % 2 ? th.tree[0] : th.tree[1];
    ctx.fillStyle = c;
    ctx.fillRect(X(i), Y(j), S + 0.5, S + 0.5);
  }
  // rugs
  const th = THEME[hs.theme] ?? THEME[0];
  ctx.fillStyle = th.rug;
  ctx.fillRect(X(hs.tree.x - 2.2), Y(hs.tree.y - 2.2), S * 4.4, S * 4.4);
  ctx.fillStyle = th.rug2;
  ctx.fillRect(X(hs.flip ? hs.fire.x - 3.6 : hs.fire.x + 0.6), Y(hs.fire.y - 1.5), S * 3, S * 3);

  // walls
  for (let j = 0; j < hs.h; j++) for (let i = 0; i < hs.w; i++) {
    if (hs.t[j * hs.w + i] !== 1) continue;
    ctx.fillStyle = th.wall;
    ctx.fillRect(X(i), Y(j), S + 0.5, S + 0.5);
    if (j + 1 < hs.h && hs.t[(j + 1) * hs.w + i] !== 1) { ctx.fillStyle = th.wallTop; ctx.fillRect(X(i), Y(j + 0.7), S + 0.5, S * 0.3); }
  }
  // fireplace
  {
    ctx.save();
    if (hs.flip) { const c = X(hs.fireWall.x); ctx.translate(2 * c, 0); ctx.scale(-1, 1); }
    const fx = X(hs.fireWall.x - 0.5), fy = Y(hs.fireWall.y - 1.2);
    ctx.fillStyle = '#8a3b2a'; ctx.fillRect(fx, fy, S * 1.2, S * 2.4);
    ctx.fillStyle = '#1a0d08'; ctx.fillRect(fx + S * 0.25, fy + S * 0.5, S * 0.7, S * 1.4);
    const fl = 0.8 + Math.sin(d.time * 13) * 0.1 + Math.sin(d.time * 7.3) * 0.1;
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath(); ctx.ellipse(fx + S * 0.6, fy + S * 1.5, S * 0.28 * fl, S * 0.4 * fl, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd34a';
    ctx.beginPath(); ctx.ellipse(fx + S * 0.6, fy + S * 1.6, S * 0.14, S * 0.22 * fl, 0, 0, Math.PI * 2); ctx.fill();
    // stockings
    ctx.fillStyle = '#e33'; ctx.fillRect(fx + S * 0.95, fy + S * 0.3, S * 0.18, S * 0.35);
    ctx.fillRect(fx + S * 0.95, fy + S * 1.6, S * 0.18, S * 0.35);
    ctx.restore();
  }

  // stray cookies along the way
  for (const c of d.extras) {
    const cx = X(c.x), cy = Y(c.y), b = Math.sin(d.time * 4 + c.x) * S * 0.04;
    ctx.fillStyle = 'rgba(255,220,120,.25)'; ctx.beginPath(); ctx.arc(cx, cy, S * 0.34, 0, 7); ctx.fill();
    ctx.fillStyle = '#c98a3a'; ctx.beginPath(); ctx.arc(cx, cy + b, S * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a2a12';
    for (const [p, q] of [[-0.07, -0.05], [0.06, 0.02], [-0.02, 0.09]]) ctx.fillRect(cx + p * S - 1, cy + b + q * S - 1, 2.5, 2.5);
  }

  // hiding spots
  for (const h of hs.hides) {
    const x = X(h.x), y = Y(h.y);
    if (h.kind === 'closet' || h.kind === 'pantry') {
      ctx.fillStyle = h.kind === 'closet' ? '#5a3f2a' : '#6d5a3a';
      ctx.fillRect(x + S * 0.05, y + S * 0.05, S * 0.9, S * 0.9);
      ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = Math.max(1, S * 0.05);
      ctx.strokeRect(x + S * 0.05, y + S * 0.05, S * 0.9, S * 0.9);
      ctx.beginPath(); ctx.moveTo(x + S * 0.5, y + S * 0.08); ctx.lineTo(x + S * 0.5, y + S * 0.92); ctx.stroke();
      ctx.fillStyle = '#e8c35a';
      ctx.fillRect(x + S * 0.4, y + S * 0.45, S * 0.06, S * 0.12); ctx.fillRect(x + S * 0.54, y + S * 0.45, S * 0.06, S * 0.12);
    } else if (h.kind === 'curtain') {
      ctx.fillStyle = '#9fc8ff'; ctx.fillRect(x + S * 0.6, y, S * 0.4, S);
      ctx.fillStyle = '#b8273a';
      for (let k = 0; k < 4; k++) ctx.fillRect(x + S * (0.1 + k * 0.2), y, S * 0.14, S);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x, y, S, S);
    }
  }

  // furniture
  for (const f of hs.furn) drawFurn(ctx, f.kind, X(f.x), Y(f.y), f.w * S, f.h * S, S, d);

  // cookies and milk
  {
    const px = X(hs.plate.x), py = Y(hs.plate.y);
    ctx.fillStyle = '#f4f4f4'; ctx.beginPath(); ctx.arc(px - S * 0.2, py, S * 0.36, 0, Math.PI * 2); ctx.fill();
    if (!d.plate.taken) {
      ctx.fillStyle = '#c98a3a';
      for (const [a, b] of [[-0.35, -0.1], [-0.1, 0.1], [-0.25, 0.18], [-0.05, -0.15]]) { ctx.beginPath(); ctx.arc(px + a * S, py + b * S, S * 0.13, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#4a2a12';
      for (const [a, b] of [[-0.35, -0.1], [-0.1, 0.1], [-0.25, 0.18], [-0.05, -0.15]]) ctx.fillRect(px + a * S - 1, py + b * S - 1, 2, 2);
    }
    if (d.plate.milk) {
      ctx.fillStyle = 'rgba(220,235,255,.8)'; ctx.fillRect(px + S * 0.25, py - S * 0.25, S * 0.25, S * 0.4);
      if (!d.plate.taken) { ctx.fillStyle = '#fff'; ctx.fillRect(px + S * 0.27, py - S * 0.15, S * 0.21, S * 0.28); }
    }
  }

  // traps: kids see them; Santa only just
  for (const t of d.traps) {
    if (d.role === 'santa') ctx.globalAlpha = 0.22;
    if (t.k === 'light') {
      ctx.fillStyle = '#dfe9ff'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y), S * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7aa8ff'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y), S * 0.07, 0, Math.PI * 2); ctx.fill();
    } else if (t.k === 'bell') {
      ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y), S * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a8740a'; ctx.beginPath(); ctx.arc(X(t.x), Y(t.y) + S * 0.08, S * 0.05, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#d99a1a'; ctx.beginPath(); ctx.ellipse(X(t.x), Y(t.y), S * 0.32, S * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // kids in bed
  for (const k of d.kids) {
    const b = hs.beds[k.bed];
    if (!b) continue;
    const bx = X(b.head.x - 0.5), by = Y(1);
    ctx.fillStyle = KID_COLORS[k.color] + (isUp(k.st) ? '55' : '');
    ctx.fillRect(bx + S * 0.1, by + S * 0.75, S * 0.8, S * 1.15);
    if (!isUp(k.st)) {
      ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(X(b.head.x), Y(b.head.y), S * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a2e1a'; ctx.beginPath(); ctx.arc(X(b.head.x), Y(b.head.y) - S * 0.07, S * 0.19, Math.PI, Math.PI * 2); ctx.fill();
      if (d.role === 'santa' || k.id === d.myKid) {
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        ctx.font = `bold ${Math.round(S * 0.4)}px sans-serif`;
        const zz = (d.time * 0.7 + k.id * 0.3) % 1;
        ctx.globalAlpha = 1 - zz;
        ctx.fillText('z', X(b.head.x) + S * (0.3 + zz * 0.3), Y(b.head.y) - S * zz * 0.8);
        ctx.globalAlpha = 1;
      }
    }
  }

  // people
  const order: { y: number; f: () => void }[] = [];
  for (const k of d.kids) if (isUp(k.st)) order.push({ y: k.y, f: () => drawKid(ctx, X(k.x), Y(k.y), S, k.a, KID_COLORS[k.color], k.st === 'stun', gait('kid' + k.id, k.x, k.y, d.time, 0.74)) });
  for (const [i, dc] of d.decoys.entries()) order.push({ y: dc.y, f: () => drawSanta(ctx, X(dc.x), Y(dc.y), S, dc.a, d.time, d.role === 'santa', gait('decoy' + i, dc.x, dc.y, d.time, 0.95)) });
  if (d.santa && !(d.role === 'kid' && d.santa.hid >= 0 && d.santa.lit <= 0)) {
    const s = d.santa;
    order.push({ y: s.y, f: () => { ctx.globalAlpha = s.hid >= 0 ? 0.45 : 1; drawSanta(ctx, X(s.x), Y(s.y), S, s.a, d.time, false, gait('santa', s.x, s.y, d.time, 0.95)); ctx.globalAlpha = 1; } });
  }
  order.sort((a, b) => a.y - b.y);
  for (const o of order) o.f();

  // light and dark
  const W = cam.w, H = cam.h;
  shade ??= document.createElement('canvas');
  if (shade.width !== W || shade.height !== H) { shade.width = W; shade.height = H; }
  const g = shade.getContext('2d')!;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, W, H);
  g.fillStyle = d.role === 'santa' ? 'rgba(6,10,32,.58)' : 'rgba(0,0,0,.985)';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  const glow = (x: number, y: number, r: number, a = 1) => {
    const gr = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * S);
    gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(X(x), Y(y), r * S, 0, Math.PI * 2); g.fill();
  };
  const cones: { k: DKid; pts: [number, number][] }[] = [];
  for (const k of d.kids) {
    if (!looking(k.st)) continue;
    const pts: [number, number][] = [[k.x, k.y]];
    const n = 22;
    for (let i = 0; i <= n; i++) {
      const a = k.a - k.half + (2 * k.half * i) / n;
      const L = rayLen(hs, k.x, k.y, a, k.range);
      pts.push([k.x + Math.cos(a) * L, k.y + Math.sin(a) * L]);
    }
    cones.push({ k, pts });
    const gr = g.createRadialGradient(X(k.x), Y(k.y), 0, X(k.x), Y(k.y), k.range * S);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.75, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); g.fill();
    if (d.role === 'kid') glow(k.x, k.y, 1.3, 0.8);
  }
  if (d.role === 'santa') {
    if (d.santa) glow(d.santa.x, d.santa.y, 3.2);
    glow(hs.flip ? (hs.mx + hs.w) / 2 : hs.mx / 2, 3, 2, 0.5); // night light
    glow(hs.tree.x, hs.tree.y, 3.8 + Math.sin(d.time * 3) * 0.2);
    glow(hs.fire.x - 0.3, hs.fire.y, 3.4 + Math.sin(d.time * 11) * 0.15);
  }
  // a light bomb went off: Santa glows for everyone to see
  const lit = d.santa && d.santa.lit > 0 ? d.santa : null;
  if (lit) glow(lit.x, lit.y, 2.6 + Math.sin(d.time * 9) * 0.25);
  ctx.drawImage(shade, 0, 0);
  if (lit) {
    const r = S * (0.7 + 0.12 * Math.sin(d.time * 9));
    ctx.strokeStyle = 'rgba(255,250,180,.9)'; ctx.lineWidth = Math.max(2, S * 0.08);
    ctx.beginPath(); ctx.arc(X(lit.x), Y(lit.y), r, 0, 7); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = d.time * 2 + (i * Math.PI) / 4;
      ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(X(lit.x) + Math.cos(a) * r * 1.3, Y(lit.y) + Math.sin(a) * r * 1.3, S * 0.06, 0, 7); ctx.fill();
    }
    ctx.textAlign = 'center'; ctx.font = `900 ${Math.round(S * 0.45)}px ui-rounded, system-ui, sans-serif`;
    ctx.fillStyle = '#fff6a0'; ctx.fillText(`💡 ${Math.ceil(lit.lit)}`, X(lit.x), Y(lit.y) - S * 0.95); ctx.textAlign = 'left';
  }
  // warm flashlight beams on top
  for (const c of cones) {
    ctx.fillStyle = d.role === 'santa' ? 'rgba(255,236,140,.17)' : 'rgba(255,240,190,.08)';
    ctx.beginPath(); c.pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.closePath(); ctx.fill();
  }

  // labels
  ctx.textAlign = 'center';
  ctx.font = `bold ${Math.max(10, Math.round(S * 0.32))}px ui-rounded, system-ui, sans-serif`;
  for (const k of d.kids) {
    if (d.role === 'kid' && k.id !== d.myKid && !isUp(k.st)) continue;
    const b = hs.beds[k.bed];
    const up = isUp(k.st);
    const lx = up ? X(k.x) : X(b.head.x), ly = up ? Y(k.y) - S * 0.55 : Y(b.head.y + 1.9);
    let label = k.name;
    if (d.role === 'santa') label = `${k.nice ? '😇' : '😈'} ${k.name}${k.gift ? (k.gift === 1 ? ' 🎁' : ' 🪨') : ''}`;
    if (d.role === 'santa' || up) {
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      const w = ctx.measureText(label).width + 8;
      ctx.fillRect(lx - w / 2, ly - S * 0.32, w, S * 0.42);
      ctx.fillStyle = k.pid === d.myPid ? '#ffe36b' : '#fff';
      ctx.fillText(label, lx, ly);
    }
    if (up && d.santa && k.st === 'chase') { ctx.fillStyle = '#ff4d4d'; ctx.font = `900 ${Math.round(S * 0.6)}px sans-serif`; ctx.fillText('!', X(k.x), ly - S * 0.35); ctx.font = `bold ${Math.max(10, Math.round(S * 0.32))}px ui-rounded, system-ui, sans-serif`; }
  }
  ctx.textAlign = 'left';
}

function drawFurn(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, w: number, h: number, S: number, d: DrawState) {
  const r = (c: string, a: number, b: number, ww: number, hh: number) => { ctx.fillStyle = c; ctx.fillRect(x + a * S, y + b * S, ww * S, hh * S); };
  switch (kind) {
    case 'bed': r('#6b4428', 0.05, 0.05, 0.9, 1.9); r('#f4f1ea', 0.15, 0.12, 0.7, 0.5); r('#b9b4c8', 0.1, 0.7, 0.8, 1.2); break;
    case 'dresser': r('#7a4a2a', 0.05, 0.05, 0.9, 1.9); for (let i = 0; i < 4; i++) r('#e0b060', 0.42, 0.25 + i * 0.45, 0.16, 0.08); break;
    case 'counter': r('#9a9aa6', 0, 0, 1, 1); r('#c9c9d2', 0, 0, 1, 0.75); break;
    case 'stove': r('#3a3a44', 0, 0, 1, 1); ctx.strokeStyle = '#777'; ctx.lineWidth = 2; for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) { ctx.beginPath(); ctx.arc(x + a * S, y + b * S, S * 0.13, 0, 7); ctx.stroke(); } break;
    case 'fridge': r('#e8eef4', 0.05, 0, 0.9, 1); r('#aab4c0', 0.75, 0.2, 0.06, 0.5); break;
    case 'table': r('#a0703a', 0.1, 0.1, w / S - 0.2, h / S - 0.2); r('#b8854a', 0.2, 0.2, w / S - 0.4, h / S - 0.4); break;
    case 'couch': r('#3c6e9e', 0, 0, w / S, 1); r('#5288bd', 0.1, 0.35, w / S - 0.2, 0.6); r('#2f5a85', 0, 0, 0.25, 1); r('#2f5a85', w / S - 0.25, 0, 0.25, 1); break;
    case 'chair': r('#8e3b4a', 0.1, 0.1, 0.8, 0.8); r('#b14d5e', 0.25, 0.3, 0.5, 0.5); break;
    case 'shelf': r('#6b4428', 0.05, 0.05, 0.9, 0.9); r('#e25', 0.15, 0.2, 0.15, 0.6); r('#3a8', 0.35, 0.25, 0.15, 0.55); r('#58f', 0.55, 0.2, 0.12, 0.6); break;
    case 'toybox': r('#d94', 0.05, 0.1, 0.9, 0.8); r('#fc6', 0.05, 0.1, 0.9, 0.2); break;
    case 'tree': {
      const cx = x + w / 2, cy = y + h / 2;
      // presents under the tree
      const cols = ['#e33', '#3a6', '#38f', '#fc3', '#c4f', '#f80'];
      for (let i = 0; i < d.gifts; i++) {
        const a = i * 1.3 + 0.4, rr = S * 1.05;
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(cx + Math.cos(a) * rr - S * 0.17, cy + Math.sin(a) * rr - S * 0.17, S * 0.34, S * 0.34);
        ctx.fillStyle = '#fff'; ctx.fillRect(cx + Math.cos(a) * rr - S * 0.03, cy + Math.sin(a) * rr - S * 0.17, S * 0.06, S * 0.34);
      }
      for (const [rad, c] of [[0.95, '#1f5a30'], [0.72, '#2a7a3e'], [0.48, '#36924c']] as [number, string][]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, rr = S * rad * (i % 2 ? 0.78 : 1); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
        ctx.fill();
      }
      const lights = ['#ff4b4b', '#ffd23f', '#4bc8ff', '#ff7af0', '#7dff6b'];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, rr = S * (0.3 + (i % 3) * 0.22);
        ctx.fillStyle = lights[(i + Math.floor(d.time * 3)) % lights.length];
        ctx.beginPath(); ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, S * 0.07, 0, 7); ctx.fill();
      }
      star(ctx, cx, cy, S * 0.22, '#ffe066');
      break;
    }
  }
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string) {
  ctx.fillStyle = c; ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.fill();
}

/** Santa from above. A wind-up Santa looks exactly the same, except Santa himself sees its key. */
export function drawSanta(ctx: CanvasRenderingContext2D, x: number, y: number, S: number, a: number, time: number, key: boolean, walk: Walk) {
  const fx = Math.cos(a), back = Math.sin(a) < -0.6;
  const feet = y + S * 0.34, h = S * 0.95;
  const sack = () => {
    ctx.fillStyle = '#7a5230';
    ctx.beginPath(); ctx.roundRect(x - fx * S * 0.26 - S * 0.2, feet - h * 0.62, S * 0.4, S * 0.42, S * 0.1); ctx.fill();
    ctx.fillStyle = '#e8c66a'; ctx.fillRect(x - fx * S * 0.26 - S * 0.1, feet - h * 0.62, S * 0.2, S * 0.05);
  };
  if (!back) sack();
  drawBlocky(ctx, x, feet, h, { skin: '#f5c9a2', hair: '#ffffff', shirt: '#d42a2a', trim: '#1a1a1a', pants: '#b52222', shoes: '#1a1a1a' }, { look: fx, back, walk });
  if (back) sack();
  else { // the beard
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - h * 0.16 + fx * h * 0.03, feet - h * 0.72, h * 0.32, h * 0.18);
  }
  // the hat
  ctx.fillStyle = '#d42a2a'; ctx.fillRect(x - h * 0.17, feet - h * 1.13, h * 0.34, h * 0.13); ctx.fillRect(x - (fx < 0 ? 0 : h * 0.15), feet - h * 1.24, h * 0.15, h * 0.12);
  ctx.fillStyle = '#fff'; ctx.fillRect(x - h * 0.21, feet - h * 1.03, h * 0.42, h * 0.07); ctx.fillRect(x - (fx < 0 ? -h * 0.13 : h * 0.22), feet - h * 1.26, h * 0.09, h * 0.09);
  if (key) {
    ctx.save(); ctx.translate(x, feet - h * 0.45); ctx.rotate(time * 6);
    ctx.strokeStyle = '#e0c060'; ctx.lineWidth = S * 0.06;
    ctx.beginPath(); ctx.moveTo(-S * 0.18, 0); ctx.lineTo(S * 0.18, 0); ctx.stroke();
    ctx.restore();
  }
}

function drawKid(ctx: CanvasRenderingContext2D, x: number, y: number, S: number, a: number, color: string, dizzy: boolean, walk: Walk) {
  const fx = Math.cos(a), feet = y + S * 0.3;
  drawBlocky(ctx, x, feet, S * 0.74, { skin: '#f2c9a0', hair: '#4a2e1a', shirt: color, pants: color, shoes: '#ffffff' }, { look: fx, back: Math.sin(a) < -0.6, walk });
  ctx.save();
  ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = '#444'; ctx.fillRect(S * 0.18, S * 0.02, S * 0.2, S * 0.08); // flashlight
  ctx.fillStyle = '#ffe680'; ctx.fillRect(S * 0.36, S * 0.01, S * 0.05, S * 0.1);
  ctx.restore();
  if (dizzy) { ctx.fillStyle = '#ffd23f'; ctx.font = `${Math.round(S * 0.35)}px sans-serif`; ctx.fillText('💫', x - S * 0.2, y - S * 0.5); }
}

// ---------- the North Pole ----------
export function drawPole(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, smoke: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#071433'); sky.addColorStop(0.6, '#1d3a6e'); sky.addColorStop(1, '#3d6aa8');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  // northern lights
  for (let b = 0; b < 3; b++) {
    ctx.fillStyle = ['rgba(80,255,170,.10)', 'rgba(120,180,255,.08)', 'rgba(200,120,255,.07)'][b];
    ctx.beginPath(); ctx.moveTo(0, h * 0.1);
    for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h * (0.12 + b * 0.05) + Math.sin(x / 120 + time * 0.4 + b) * h * 0.05);
    for (let x = w; x >= 0; x -= 20) ctx.lineTo(x, h * (0.25 + b * 0.05) + Math.sin(x / 90 + time * 0.3 + b * 2) * h * 0.05);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 60; i++) { const sx = (i * 137.5) % w, sy = ((i * 71.3) % (h * 0.45)); ctx.globalAlpha = 0.4 + 0.4 * Math.sin(time * 2 + i); ctx.fillRect(sx, sy, 2, 2); }
  ctx.globalAlpha = 1;
  const g = h * 0.62;
  // hills and snow
  ctx.fillStyle = '#cfe0f2'; ctx.beginPath(); ctx.moveTo(0, g); for (let x = 0; x <= w; x += 30) ctx.lineTo(x, g - 20 - Math.sin(x / 140) * 18); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
  ctx.fillStyle = '#eef5ff'; ctx.fillRect(0, g + 10, w, h - g);
  const u = Math.min(w / 10, h / 6);
  // mountain with the mine
  const mx = w * 0.82;
  ctx.fillStyle = '#5c6a80'; ctx.beginPath(); ctx.moveTo(mx - u * 2.2, g + 12); ctx.lineTo(mx - u * 0.2, g - u * 2.6); ctx.lineTo(mx + u * 2.2, g + 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx - u * 0.75, g - u * 1.9); ctx.lineTo(mx - u * 0.2, g - u * 2.6); ctx.lineTo(mx + u * 0.4, g - u * 1.8); ctx.fill();
  ctx.fillStyle = '#1b1410'; ctx.beginPath(); ctx.arc(mx, g + 8, u * 0.6, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#6b4428'; ctx.fillRect(mx - u * 0.7, g - u * 0.62, u * 1.4, u * 0.14);
  ctx.fillStyle = '#333'; ctx.fillRect(mx + u * 0.8, g - u * 0.1, u * 0.6, u * 0.35); ctx.fillStyle = '#111'; ctx.fillRect(mx + u * 0.85, g - u * 0.18, u * 0.5, u * 0.12);
  // workshop
  const wx = w * 0.5;
  ctx.fillStyle = '#a83a2a'; ctx.fillRect(wx - u * 1.5, g - u * 1.5, u * 3, u * 1.6);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(wx - u * 1.8, g - u * 1.45); ctx.lineTo(wx, g - u * 2.5); ctx.lineTo(wx + u * 1.8, g - u * 1.45); ctx.fill();
  ctx.fillStyle = '#5b2a1a'; ctx.fillRect(wx - u * 0.3, g - u * 0.6, u * 0.6, u * 0.7);
  ctx.fillStyle = '#ffd27a'; ctx.fillRect(wx - u * 1.2, g - u * 1.1, u * 0.5, u * 0.4); ctx.fillRect(wx + u * 0.7, g - u * 1.1, u * 0.5, u * 0.4);
  ctx.fillStyle = '#7a3a2a'; ctx.fillRect(wx + u * 0.8, g - u * 2.4, u * 0.35, u * 0.7);
  for (let i = 0; i < 4; i++) { const k = (time * 0.5 + i / 4) % 1; ctx.fillStyle = `rgba(230,230,240,${0.5 * (1 - k)})`; ctx.beginPath(); ctx.arc(wx + u * 0.97 + Math.sin(k * 6) * u * 0.2, g - u * 2.5 - k * u * 1.4, u * (0.15 + k * 0.25) * (0.6 + smoke * 0.08), 0, 7); ctx.fill(); }
  // Santa's house
  const hx = w * 0.17;
  ctx.fillStyle = '#7a4a28'; ctx.fillRect(hx - u, g - u * 1.1, u * 2, u * 1.2);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(hx - u * 1.3, g - u * 1.05); ctx.lineTo(hx, g - u * 1.9); ctx.lineTo(hx + u * 1.3, g - u * 1.05); ctx.fill();
  ctx.fillStyle = '#ffd27a'; ctx.fillRect(hx - u * 0.6, g - u * 0.8, u * 0.4, u * 0.35);
  ctx.fillStyle = '#3e2412'; ctx.fillRect(hx + u * 0.2, g - u * 0.6, u * 0.4, u * 0.7);
  // north pole itself
  ctx.fillStyle = '#fff'; ctx.fillRect(w * 0.33 - 4, g - u * 1.4, 8, u * 1.5);
  ctx.fillStyle = '#e33'; for (let i = 0; i < 6; i++) ctx.fillRect(w * 0.33 - 4, g - u * 1.4 + i * u * 0.25, 8, u * 0.1);
  ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(w * 0.33, g - u * 1.45, 7, 0, 7); ctx.fill();
  // the sleigh
  drawSleigh(ctx, w * 0.67, g + u * 0.6, u * 0.55, time, false);
  // falling snow
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 90; i++) {
    const sx = ((i * 97.3) + Math.sin(time + i) * 20 + time * 8) % w, sy = ((i * 53.7) + time * (30 + (i % 5) * 10)) % h;
    ctx.beginPath(); ctx.arc(sx, sy, 1 + (i % 3) * 0.7, 0, 7); ctx.fill();
  }
}

export function drawSleigh(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, time: number, flying: boolean) {
  ctx.save(); ctx.translate(x, y);
  // reindeer
  for (let i = 0; i < 3; i++) {
    const rx = u * (2.2 + i * 1.5), ry = Math.sin(time * (flying ? 10 : 2) + i) * u * 0.12 - u * 0.1;
    ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(u * 1.1, -u * 0.2); ctx.lineTo(rx, ry); ctx.stroke();
    ctx.fillStyle = '#8a5a32'; ctx.beginPath(); ctx.ellipse(rx, ry, u * 0.5, u * 0.25, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(rx + u * 0.5, ry - u * 0.25, u * 0.18, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5a3a1a'; ctx.beginPath(); ctx.moveTo(rx + u * 0.45, ry - u * 0.4); ctx.lineTo(rx + u * 0.35, ry - u * 0.7); ctx.moveTo(rx + u * 0.55, ry - u * 0.4); ctx.lineTo(rx + u * 0.7, ry - u * 0.7); ctx.stroke();
    ctx.fillStyle = i === 2 ? '#ff2a2a' : '#3a2412'; ctx.beginPath(); ctx.arc(rx + u * 0.68, ry - u * 0.22, u * 0.07, 0, 7); ctx.fill();
    ctx.strokeStyle = '#8a5a32'; ctx.lineWidth = 3;
    for (const lx of [-0.3, 0.3]) { ctx.beginPath(); ctx.moveTo(rx + lx * u, ry + u * 0.15); ctx.lineTo(rx + lx * u + Math.sin(time * 12 + i) * (flying ? u * 0.15 : 0), ry + u * 0.5); ctx.stroke(); }
  }
  // sleigh
  ctx.fillStyle = '#c4202a'; ctx.beginPath(); ctx.moveTo(-u * 1.2, -u * 0.8); ctx.lineTo(u * 1.1, -u * 0.5); ctx.lineTo(u * 1.0, u * 0.2); ctx.lineTo(-u * 1.1, u * 0.2); ctx.fill();
  ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-u * 1.3, u * 0.45); ctx.lineTo(u * 1.3, u * 0.45); ctx.quadraticCurveTo(u * 1.6, u * 0.4, u * 1.5, u * 0.1); ctx.stroke();
  ctx.fillStyle = '#7a5230'; ctx.beginPath(); ctx.arc(-u * 0.8, -u * 0.95, u * 0.45, 0, 7); ctx.fill();
  if (flying) {
    ctx.fillStyle = '#d42a2a'; ctx.beginPath(); ctx.arc(u * 0.1, -u * 0.8, u * 0.35, 0, 7); ctx.fill();
    ctx.fillStyle = '#f5c9a2'; ctx.beginPath(); ctx.arc(u * 0.2, -u * 1.25, u * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(u * 0.25, -u * 1.12, u * 0.17, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#d42a2a'; ctx.beginPath(); ctx.moveTo(u * 0.0, -u * 1.35); ctx.lineTo(u * 0.4, -u * 1.35); ctx.lineTo(-u * 0.2, -u * 1.75); ctx.fill();
  }
  ctx.restore();
}

export function drawFly(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, p: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#050b22'); sky.addColorStop(1, '#1a2c55');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 80; i++) { ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(i * 3.1 + time)); ctx.fillRect((i * 137.5) % w, (i * 61.7) % (h * 0.7), 2, 2); }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fdf6d0'; ctx.beginPath(); ctx.arc(w * 0.8, h * 0.2, Math.min(w, h) * 0.08, 0, 7); ctx.fill();
  // rooftops going by
  const base = h * 0.8, scroll = time * 160;
  for (let i = -1; i < w / 120 + 2; i++) {
    const bx = i * 120 - (scroll % 120), seed = Math.floor((scroll / 120) + i);
    const bh = 50 + ((seed * 37) % 50);
    ctx.fillStyle = '#26203a'; ctx.fillRect(bx, base - bh, 100, bh + h);
    ctx.fillStyle = '#eef5ff'; ctx.beginPath(); ctx.moveTo(bx - 8, base - bh); ctx.lineTo(bx + 50, base - bh - 40); ctx.lineTo(bx + 108, base - bh); ctx.fill();
    ctx.fillStyle = '#6a3a2a'; ctx.fillRect(bx + 70, base - bh - 34, 14, 26);
    ctx.fillStyle = (seed % 3) ? '#ffd27a' : '#3a3450'; ctx.fillRect(bx + 20, base - bh + 20, 18, 16); ctx.fillRect(bx + 60, base - bh + 20, 18, 16);
  }
  ctx.fillStyle = '#eef5ff'; ctx.fillRect(0, base + 30, w, h);
  const u = Math.min(w, h) * 0.05;
  drawSleigh(ctx, -u * 6 + (w + u * 8) * p, h * 0.35 + Math.sin(time * 3) * u * 0.5 + p * h * 0.12, u, time, true);
  ctx.fillStyle = 'rgba(255,230,120,.8)';
  for (let i = 0; i < 12; i++) { const k = (time * 2 + i / 12) % 1; ctx.fillRect(-u * 6 + (w + u * 8) * p - k * u * 6, h * 0.35 + p * h * 0.12 + Math.sin(i) * u * 0.4, 3, 3); }
}
