// Draws every animal in code. All of them face right with their feet (or belly) at 0, 0.
import type { Animal, BirdArt, FishArt, OtherArt, QuadArt } from './animals';

type C = CanvasRenderingContext2D;
export interface Pose { step: number; t: number; moving: boolean; ground: boolean; flying: boolean; wet: boolean; act?: number; puffed?: boolean; tucked?: boolean; angry?: boolean; sleepy?: boolean }

const TAU = Math.PI * 2;
const shadeCache = new Map<string, string>();
export function tone(hex: string, f: number): string {
  const key = hex + f;
  let v = shadeCache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16), m = (c: number) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f);
    v = `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})`;
    shadeCache.set(key, v);
  }
  return v;
}
function ell(c: C, x: number, y: number, rx: number, ry: number, fill: string, line?: string, lw = 1.6, rot = 0) {
  c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU); c.fillStyle = fill; c.fill();
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
function path(c: C, d: (c: C) => void, fill: string | null, line?: string, lw = 1.6) {
  c.beginPath(); d(c); if (fill) { c.fillStyle = fill; c.fill(); }
  if (line) { c.strokeStyle = line; c.lineWidth = lw; c.stroke(); }
}
/** A limb: a thick rounded line with a dark edge. */
function limb(c: C, pts: number[], w: number, fill: string, line: string) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [lw, col] of [[w + 2.4, line], [w, fill]] as const) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineWidth = lw; c.strokeStyle = col; c.stroke();
  }
}
function eye(c: C, x: number, y: number, r: number, p: Pose, iris = '#241a2a') {
  if (p.t % 4.3 < 0.12 || p.sleepy) { c.strokeStyle = '#241a2a'; c.lineWidth = Math.max(1, r * 0.5); c.beginPath(); c.moveTo(x - r, y); c.lineTo(x + r, y); c.stroke(); return; }
  ell(c, x, y, r * 1.12, r * 1.28, '#ffffff', 'rgba(30,20,40,.55)', Math.max(0.6, r * 0.22));
  ell(c, x + r * 0.22, y + r * 0.08, r * 0.74, r * 0.92, iris);
  ell(c, x + r * 0.45, y - r * 0.35, r * 0.3, r * 0.34, '#ffffff');
  if (p.angry) { c.strokeStyle = '#241a2a'; c.lineWidth = r * 0.75; c.beginPath(); c.moveTo(x - r * 1.4, y - r * 2); c.lineTo(x + r * 1.5, y - r * 1.05); c.stroke(); }
}

function quad(c: C, a: QuadArt, p: Pose) {
  const line = tone(a.c, -0.55), far = tone(a.c, -0.25), k = a.L / 44;
  const run = p.moving && (p.ground || p.wet), ph = p.step / (a.leg * 0.85 + 5);
  const bob = run ? Math.abs(Math.sin(ph)) * -a.leg * 0.09 : Math.sin(p.t * 2.2) * 0.4;
  const swing = (o: number) => (run ? Math.sin(ph + o) * a.leg * 0.55 : p.ground || p.wet ? 0 : (o < 2 ? 1 : -1) * a.leg * 0.4);
  const lift = (o: number) => (run ? Math.max(0, Math.cos(ph + o)) * a.leg * 0.3 : 0);
  const hip = -a.leg - a.H * 0.28 + bob, bx = a.L * 0.36;
  const has = (s: string) => a.x?.includes(s);
  const legEnd = has('socks') ? (a.c === '#e8682a' ? '#3a2420' : '#fff4e6') : null;
  const leg = (x: number, o: number, col: string) => {
    const fx = x + swing(o), fy = -a.lw * 0.45 - lift(o);
    limb(c, [x, hip, x + swing(o) * 0.2 + (x < 0 ? -1 : 1) * 1.5 * k, (hip + fy) / 2, fx, fy], a.lw, col, line);
    if (legEnd) limb(c, [x + swing(o) * 0.75, fy + (hip - fy) * 0.25, fx, fy], a.lw * 0.85, legEnd, legEnd);
    ell(c, fx + a.lw * 0.25, fy, a.lw * 0.66, a.lw * 0.45, legEnd ?? tone(a.c, -0.35));
  };
  leg(-bx + a.lw * 0.5, Math.PI, far); leg(bx - a.lw * 0.3, 0.4, far);
  const by = -a.leg - a.H / 2 + bob;
  // tail
  const tw = Math.sin(p.t * 3.4 + ph) * 4 * k, tx = -a.L / 2 + 2 * k, ty = by - a.H * 0.18;
  if (a.tail === 'long') limb(c, [tx, ty, tx - 15 * k, ty + 5 + tw, tx - 22 * k, ty - 11 * k + tw], Math.max(2, a.lw * 0.5), a.x?.includes('mane') ? a.c2! : a.x?.includes('bigear') ? '#e8a8b4' : a.c, line);
  else if (a.tail === 'tuft') { limb(c, [tx, ty, tx - 9 * k, ty + 2 + tw, tx - 13 * k, ty + a.H * 0.5 + tw], Math.max(2, a.lw * 0.32), a.c, line); ell(c, tx - 13 * k, ty + a.H * 0.55 + tw, 4 * k, 5.5 * k, a.c2 ?? far, line); }
  else if (a.tail === 'up') limb(c, [tx, ty, tx - 9 * k, ty - 2, tx - 12 * k + tw, ty - 15 * k], Math.max(3, a.lw * 0.6), a.c, line);
  else if (a.tail === 'bushy') {
    const up = a.pat === 'skunk';
    c.save(); c.translate(tx, ty); c.rotate((up ? 1.05 : -0.1) + tw * 0.03);
    path(c, (q) => { q.moveTo(2, 3); q.bezierCurveTo(-10 * k, 13 * k, -30 * k, 11 * k, -34 * k, -1); q.bezierCurveTo(-26 * k, -9 * k, -10 * k, -8 * k, 2, -4); }, a.c, line);
    path(c, (q) => { q.moveTo(-23 * k, 7 * k); q.quadraticCurveTo(-31 * k, 8 * k, -34 * k, -1); q.quadraticCurveTo(-28 * k, -6 * k, -22 * k, -5 * k); q.quadraticCurveTo(-26 * k, 1, -23 * k, 7 * k); }, a.b);
    c.restore();
  } else if (a.tail === 'puff') ell(c, tx - 2, ty + 1, 5 * k, 5 * k, '#ffffff', line);
  else ell(c, tx, ty, 4 * k, 3 * k, a.c, line);

  // body
  const body = (q: C) => { q.ellipse(0, by, a.L / 2, a.H / 2, 0, 0, TAU); };
  if (has('quills')) {
    const out = p.puffed ? 1.5 : 1;
    for (let i = 0; i < 17; i++) { const an = Math.PI * (0.98 + (i / 16) * 0.86); const r1 = a.L * 0.4, r2 = (a.L * 0.72 + (i % 2) * 5) * out; path(c, (q) => { q.moveTo(Math.cos(an - 0.09) * r1, by + Math.sin(an - 0.09) * a.H * 0.4); q.lineTo(Math.cos(an) * r2 - 3, by + Math.sin(an) * r2 * 0.95); q.lineTo(Math.cos(an + 0.09) * r1, by + Math.sin(an + 0.09) * a.H * 0.4); }, i % 2 ? '#f2e6cc' : '#4a3426', '#2e2018', 0.9); }
  }
  path(c, body, a.c, line, 1.8);
  c.save(); c.beginPath(); body(c); c.clip();
  ell(c, 2 * k, by + a.H * 0.42, a.L * 0.42, a.H * 0.3, a.b);
  ell(c, -a.L * 0.05, by - a.H * 0.42, a.L * 0.4, a.H * 0.16, tone(a.c, 0.22));
  const c2 = a.c2 ?? line;
  if (a.pat === 'spots') for (let i = 0; i < 16; i++) ell(c, ((i * 13.7) % a.L) - a.L / 2, by - a.H * 0.36 + ((i * 7.3) % (a.H * 0.62)), 1.7, 1.4, c2);
  if (a.pat === 'stripes') for (let i = 0; i < 5; i++) path(c, (q) => { const x = -a.L * 0.36 + i * a.L * 0.17; q.moveTo(x - 1.6, by - a.H / 2); q.lineTo(x + 1.6, by - a.H / 2); q.lineTo(x + 0.6, by); }, c2);
  if (a.pat === 'patch') ell(c, -a.L * 0.16, by - a.H * 0.3, a.L * 0.24, a.H * 0.42, c2);
  if (a.pat === 'giraffe') for (let i = 0; i < 9; i++) { c.fillStyle = c2; c.beginPath(); c.roundRect(-a.L / 2 + (i % 5) * 10 + (i > 4 ? 5 : 0), by - a.H * 0.46 + (i > 4 ? 10 : 0), 7.5, 7.5, 2.4); c.fill(); }
  if (a.pat === 'skunk') ell(c, -2, by - a.H * 0.42, a.L * 0.52, a.H * 0.2, '#ffffff');
  if (has('crest')) for (let i = 0; i < 4; i++) ell(c, -a.L * 0.3 + i * a.L * 0.2, by, 2.2, a.H * 0.3, '#ffe66a');
  c.restore();
  leg(-bx, 0, a.c); leg(bx, Math.PI + 0.4, a.c);

  // neck and head
  const lean = a.neck * 0.42, hx = a.L * 0.42 + lean + a.head * 0.32, hy = by - a.H * 0.24 - a.neck * 0.9 - a.head * 0.42 + (run ? Math.sin(ph * 2) * 0.8 : 0) + (p.act ? -p.act * 6 : 0);
  if (a.neck > 5) {
    const nw = a.neck > 20 ? a.head * 1.05 : a.head * 1.35;
    limb(c, [a.L * 0.34, by - a.H * 0.08, a.L * 0.4 + lean * 0.4, by - a.H * 0.3 - a.neck * 0.45, hx - a.head * 0.25, hy + a.head * 0.3], nw, a.c, line);
    if (a.pat === 'giraffe') for (let i = 0; i < 5; i++) ell(c, a.L * 0.37 + lean * (i / 6) + (i % 2) * 2, by - a.H * 0.25 - i * a.neck * 0.19, 3, 3.6, c2);
  }
  if (has('mane')) for (let i = 0; i < 6; i++) ell(c, a.L * 0.32 + lean * (i / 5) - 4, by - a.H * 0.34 - (a.neck * i) / 5.4, 4.6, 6, a.c2!, undefined, 1, 0.5);
  if (has('bigmane')) { for (let i = 0; i < 13; i++) { const an = (i / 13) * TAU; ell(c, hx - 3 + Math.cos(an) * a.head * 1.15, hy + 1 + Math.sin(an) * a.head * 1.2, a.head * 0.52, a.head * 0.52, a.c2!, tone(a.c2!, -0.4), 1); } ell(c, hx - 3, hy + 1, a.head * 1.25, a.head * 1.25, a.c2!); }
  const R = a.head;
  const ear = (dx: number, col: string) => {
    const ex = hx + dx, ey = hy - R * 0.62, pink = '#f4a8b4';
    if (a.ear === 'point') { path(c, (q) => { q.moveTo(ex - R * 0.4, ey + R * 0.2); q.lineTo(ex - R * 0.08, ey - R * 0.85); q.lineTo(ex + R * 0.42, ey + R * 0.08); q.closePath(); }, col, line); path(c, (q) => { q.moveTo(ex - R * 0.18, ey + 0.4); q.lineTo(ex - R * 0.03, ey - R * 0.48); q.lineTo(ex + R * 0.2, ey); }, pink); }
    else if (a.ear === 'round') { const r = has('bigear') ? R * 0.8 : R * 0.42; ell(c, ex, ey - r * 0.3, r, r, col, line); ell(c, ex, ey - r * 0.25, r * 0.58, r * 0.58, pink); }
    else if (a.ear === 'long') { const w = Math.sin(p.t * 2 + dx) * 0.08 - (run ? 0.45 : 0.12); ell(c, ex - R * 0.2, ey - R * 0.9, R * 0.3, R * 1.05, col, line, 1.6, w); ell(c, ex - R * 0.2, ey - R * 0.85, R * 0.14, R * 0.75, pink, undefined, 1, w); }
    else if (a.ear === 'flop') ell(c, ex - R * 0.35, ey + R * 0.55, R * 0.34, R * 0.68, a.c2 ?? far, line, 1.6, 0.25);
    else if (a.ear === 'small') ell(c, ex - R * 0.1, ey - R * 0.15, R * 0.2, R * 0.38, col, line, 1.4, -0.3);
  };
  if (a.ear !== 'flop' && a.ear !== 'big') ear(R * 0.42, far);
  if (has('knobs')) for (const d of [-1, 3]) { limb(c, [hx + d, hy - R * 0.7, hx + d - 1, hy - R * 1.6], 2, a.c, line); ell(c, hx + d - 1, hy - R * 1.65, 2.4, 2.4, '#4a2a14'); }
  if (a.snout) ell(c, hx + R * 0.72, hy + R * 0.32, a.snout * 0.92, R * 0.5, has('pinknose') ? '#f4a8b4' : a.b, line);
  ell(c, hx, hy, R, R * 0.94, a.c, line, 1.8);
  if (a.snout) ell(c, hx + R * 0.66, hy + R * 0.33, a.snout * 0.82, R * 0.42, has('pinknose') ? '#f4a8b4' : a.b);
  else if (!has('trunk')) ell(c, hx + R * 0.4, hy + R * 0.4, R * 0.5, R * 0.4, a.b);
  if (a.pat === 'skunk') path(c, (q) => q.ellipse(hx - 1, hy - R * 0.72, R * 0.6, R * 0.2, 0.1, 0, TAU), '#ffffff');
  if (has('dome')) { path(c, (q) => { q.moveTo(hx - R, hy - 2); q.lineTo(hx - R * 1.1, hy - R * 1.3); q.lineTo(hx + R * 0.3, hy - R * 0.85); }, a.c, line); ell(c, hx + R * 0.25, hy - R * 0.2, R * 0.5, R * 0.5, tone(a.c, 0.35), line, 1.2); }
  ear(-R * 0.3, a.c);
  if (a.ear === 'big') { const flap = Math.sin(p.t * 2.4) * 0.1; c.save(); c.translate(hx - R * 0.5, hy - R * 0.1); c.rotate(flap); ell(c, -R * 0.42, R * 0.15, R * 0.72, R * 0.98, tone(a.c, -0.08), line, 1.8); ell(c, -R * 0.4, R * 0.18, R * 0.48, R * 0.7, '#e0a8b4'); c.restore(); }
  if (has('trunk')) {
    const w = Math.sin(p.t * 1.8) * 4 - (p.act ?? 0) * 40;
    limb(c, [hx + R * 0.35, hy + R * 0.65, hx + R * 0.7, hy + R * 1.05, hx + R * 0.95, hy + R * 0.95], 4, '#fff8e8', '#b8a888');
    limb(c, [hx + R * 0.62, hy + R * 0.1, hx + R * 1.5, hy + R * 0.7 + w * 0.4, hx + R * 1.3 - w * 0.2, hy + R * 2 + w], 9, a.c, line);
  }
  if (has('horn')) { path(c, (q) => { q.moveTo(hx + R * 0.95, hy - R * 0.1); q.quadraticCurveTo(hx + R * 1.75, hy - R * 0.3, hx + R * 1.75, hy - R * 1.15); q.quadraticCurveTo(hx + R * 1.25, hy - R * 0.75, hx + R * 0.6, hy - R * 0.42); }, '#f4ead0', line); path(c, (q) => { q.moveTo(hx + R * 0.35, hy - R * 0.7); q.lineTo(hx + R * 0.72, hy - R * 1.2); q.lineTo(hx + R * 0.72, hy - R * 0.5); }, '#f4ead0', line, 1.2); }
  if (has('curl')) limb(c, [hx - R * 0.1, hy - R * 0.7, hx - R * 1.2, hy - R * 1.7, hx - R * 1.35, hy - R * 0.2], 4, '#c8b48a', '#6a5a3a');
  if (has('beard')) path(c, (q) => { q.moveTo(hx + R * 0.3, hy + R * 0.7); q.lineTo(hx + R * 0.5, hy + R * 1.7); q.lineTo(hx + R * 0.95, hy + R * 0.65); }, '#ffffff', line, 1);
  eye(c, hx + R * 0.26, hy - R * 0.16, Math.max(1.7, R * 0.24), p);
  if (a.snout) {
    ell(c, hx + R * 0.68 + a.snout * 0.72, hy + R * 0.16, Math.max(1.3, R * 0.17), Math.max(1, R * 0.13), '#2e1e24');
    c.strokeStyle = line; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hx + R * 0.45, hy + R * 0.52); c.quadraticCurveTo(hx + R * 0.75, hy + R * (p.angry ? 0.42 : 0.72), hx + R * 0.68 + a.snout * 0.5, hy + R * 0.42); c.stroke();
    if (p.angry && !has('pinknose')) for (const d of [0.62, 0.95]) path(c, (q) => { q.moveTo(hx + R * d - 1.6, hy + R * 0.46); q.lineTo(hx + R * d, hy + R * 0.82); q.lineTo(hx + R * d + 1.6, hy + R * 0.46); }, '#ffffff');
  }
  if (a.c !== '#2a2a34') ell(c, hx + R * 0.02, hy + R * 0.34, R * 0.19, R * 0.13, 'rgba(255,120,130,.38)');
}

function birdy(c: C, a: BirdArt, p: Pose) {
  c.save(); c.scale(a.s, a.s);
  const line = tone(a.c, -0.5), fl = p.flying, tiny = a.s < 0.7;
  const flap = fl ? Math.sin(p.t * (tiny ? 60 : 13)) : 0;
  const run = p.moving && p.ground, ph = p.step / 6;
  const y = fl ? -13 : -15;
  if (!fl) for (const o of [0, Math.PI]) { const s = run ? Math.sin(ph + o) * 4 : 0; limb(c, [(o ? -2 : 3), -8, (o ? -2 : 3) + s, -1], 1.8, a.beak === '#2a2a34' ? '#444' : a.beak, '#6a4410'); }
  const wing = (col: string, s: number) => path(c, (q) => { const u = fl ? -flap * 20 : 7; q.moveTo(7 * s, y - 3); q.quadraticCurveTo(-4, y - 6 + u * 0.7, fl ? -16 : -17, y + u); q.quadraticCurveTo(-12, y + u * 0.55 + 6, -8, y + 5); q.quadraticCurveTo(0, y + 6, 7 * s, y - 3); }, col, line, 1.5);
  if (fl) wing(tone(a.c, -0.22), 0.7);
  path(c, (q) => { q.moveTo(-10, y - 2); q.lineTo(-25, y - 3 + flap * 2); q.lineTo(-24, y + 5 + flap * 2); q.lineTo(-10, y + 5); }, a.head === '#ffffff' ? '#ffffff' : tone(a.c, -0.18), line, 1.5);
  path(c, (q) => q.ellipse(0, y, 14, 9.5, fl ? -0.06 : -0.35, 0, TAU), a.c, line, 1.6);
  ell(c, 3, y + 3.5, 9.5, 5.6, a.b, undefined, 1, fl ? 0 : -0.35);
  const hx = 12, hy = y - (a.bill === 'flat' ? 12 : 8), hc = a.head ?? a.c;
  if (a.bill === 'flat') limb(c, [9, y - 2, 12, hy + 2], 8, hc, line);
  if (a.x?.includes('tufts')) for (const d of [-4, 4]) path(c, (q) => { q.moveTo(hx + d - 3, hy - 5); q.lineTo(hx + d * 1.4, hy - 14); q.lineTo(hx + d + 3, hy - 5); }, a.c, line, 1.3);
  if (a.bill === 'hook') path(c, (q) => { q.moveTo(hx + 5, hy - 3); q.quadraticCurveTo(hx + 15, hy - 3, hx + 14, hy + 6); q.quadraticCurveTo(hx + 10, hy + 3, hx + 5, hy + 4); }, a.beak, tone(a.beak, -0.4), 1.2);
  else if (a.bill === 'flat') path(c, (q) => q.ellipse(hx + 10, hy + 1.5, 6, 2.6, 0.08, 0, TAU), a.beak, tone(a.beak, -0.4), 1.2);
  else if (a.bill === 'needle') limb(c, [hx + 5, hy, hx + 22, hy + 1], 1.6, a.beak, a.beak);
  ell(c, hx, hy, 8, 7.6, hc, line, 1.6);
  if (a.x?.includes('ring')) { c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(hx - 6, hy + 8); c.lineTo(hx + 3, hy + 9); c.stroke(); }
  if (a.x?.includes('throat')) ell(c, hx + 2, hy + 5, 5, 3.4, '#ff4a7a');
  if (a.x?.includes('bigeyes')) { for (const d of [-2.6, 4]) { ell(c, hx + d, hy - 0.5, 4.5, 4.7, a.b, line, 0.9); eye(c, hx + d, hy - 0.5, 2.6, p, '#3a2410'); } path(c, (q) => { q.moveTo(hx - 1, hy + 1); q.lineTo(hx + 3, hy + 1); q.lineTo(hx + 1, hy + 6); }, a.beak, tone(a.beak, -0.4), 1); }
  else eye(c, hx + 2.6, hy - 1, tiny ? 2.6 : 2, p);
  wing(tone(a.c, 0.1), 1);
  c.restore();
}

function fishy(c: C, a: FishArt, p: Pose) {
  const has = (s: string) => !!a.x?.includes(s);
  const line = tone(a.c, has('orca') ? 0.25 : -0.5), L = a.L, h = a.H;
  const w = Math.sin(p.t * (p.moving ? 13 : 5) + p.step * 0.02) * h * 0.13, mid = -h / 2;
  const big = has('whale');
  // tail
  path(c, (q) => { const x = -L * 0.38; q.moveTo(x, mid - h * 0.1); q.quadraticCurveTo(-L * 0.46, mid - h * 0.15 + w, -L * 0.56, mid - h * (big ? 0.42 : 0.5) + w * 1.6); q.quadraticCurveTo(-L * 0.47, mid + w, -L * 0.55, mid + h * (has('fin') ? 0.36 : 0.5) + w * 1.6); q.quadraticCurveTo(-L * 0.46, mid + h * 0.12 + w, x, mid + h * 0.12); }, has('bands') ? '#ff9a3a' : a.c, line, 1.8);
  // top fin
  if (has('fin')) path(c, (q) => { q.moveTo(-L * 0.02, mid - h * 0.4); q.quadraticCurveTo(-L * 0.06, mid - h * 0.82, -L * 0.16, mid - h * (has('orca') ? 1.05 : 0.86)); q.quadraticCurveTo(-L * 0.12, mid - h * 0.6, -L * 0.2, mid - h * 0.34); }, a.c, line, 1.8);
  else if (!big) path(c, (q) => { q.moveTo(L * 0.12, mid - h * 0.4); q.quadraticCurveTo(-L * 0.05, mid - h * 0.85, -L * 0.24, mid - h * 0.3); }, tone(a.c, 0.15), line, 1.4);
  if (has('sword')) path(c, (q) => { q.moveTo(L * 0.4, mid - 3); q.lineTo(L * 0.86, mid - 0.5); q.lineTo(L * 0.4, mid + 3); }, '#c8d4e4', line, 1.4);
  if (has('nose')) ell(c, L * 0.5, mid + h * 0.12, L * 0.11, h * 0.13, a.c, line);
  const body = (q: C) => { q.moveTo(L * 0.5, mid + (has('teeth') ? -h * 0.04 : 0)); q.bezierCurveTo(L * 0.42, mid - h * 0.62, -L * 0.06, mid - h * 0.62, -L * 0.42, mid - h * 0.07 + w * 0.6); q.lineTo(-L * 0.42, mid + h * 0.09 + w * 0.6); q.bezierCurveTo(-L * 0.06, mid + h * 0.62, L * 0.42, mid + h * 0.6, L * 0.5, mid); };
  path(c, body, a.c, line, 1.9);
  c.save(); c.beginPath(); body(c); c.clip();
  if (has('bands')) { for (const x of [0.24, -0.08, -0.36]) { ell(c, L * x, mid, L * 0.085, h * 0.62, '#1e1a24'); ell(c, L * x, mid, L * 0.058, h * 0.62, '#ffffff'); } }
  else ell(c, L * 0.06, mid + h * 0.45, L * 0.46, h * 0.33, a.b);
  ell(c, 0, mid - h * 0.44, L * 0.34, h * 0.1, tone(a.c, 0.28));
  if (big) { c.strokeStyle = 'rgba(40,80,120,.45)'; c.lineWidth = 1.6; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(L * 0.44, mid + h * (0.2 + i * 0.07)); c.quadraticCurveTo(L * 0.1, mid + h * (0.3 + i * 0.07), -L * 0.12, mid + h * (0.2 + i * 0.06)); c.stroke(); } }
  if (has('orca')) { ell(c, L * 0.29, mid - h * 0.22, L * 0.075, h * 0.11, '#ffffff', undefined, 1, -0.2); ell(c, -L * 0.12, mid - h * 0.08, L * 0.12, h * 0.08, '#aab4c4'); }
  c.restore();
  if (has('gills')) { c.strokeStyle = tone(a.c, -0.35); c.lineWidth = 1.6; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(L * 0.16 - i * 4, mid, 6, -0.6, 0.6); c.stroke(); } }
  // side fin
  path(c, (q) => { const f = Math.sin(p.t * 5) * 2; q.moveTo(L * 0.14, mid + h * 0.2); q.quadraticCurveTo(L * 0.02, mid + h * 0.6 + f, -L * 0.07, mid + h * (big ? 0.6 : 0.68) + f); q.quadraticCurveTo(-L * 0.04, mid + h * 0.3, L * 0.02, mid + h * 0.18); }, has('bands') ? '#ff9a3a' : tone(a.c, -0.12), line, 1.5);
  const er = big ? 4 : Math.min(4, Math.max(2.4, h * 0.13));
  eye(c, L * (big ? 0.33 : 0.33), mid - h * (has('orca') ? 0.04 : 0.1), er, p);
  c.strokeStyle = tone(a.c, -0.6); c.lineWidth = 1.6;
  if (has('teeth')) {
    path(c, (q) => { q.moveTo(L * 0.46, mid + h * 0.1); q.quadraticCurveTo(L * 0.36, mid + h * 0.34, L * 0.22, mid + h * 0.2); q.quadraticCurveTo(L * 0.34, mid + h * 0.16, L * 0.46, mid + h * 0.1); }, '#7a2434', line, 1.2);
    for (let i = 0; i < 5; i++) path(c, (q) => { const x = L * (0.26 + i * 0.04); q.moveTo(x - 1.8, mid + h * 0.16); q.lineTo(x, mid + h * 0.26); q.lineTo(x + 1.8, mid + h * 0.15); }, '#ffffff');
  } else { c.beginPath(); c.moveTo(L * 0.47, mid + h * 0.12); c.quadraticCurveTo(L * 0.4, mid + h * 0.24, L * 0.3, mid + h * 0.14); c.stroke(); }
}

const other: Record<OtherArt['t'], (c: C, a: OtherArt, p: Pose) => void> = {
  frog(c, a, p) {
    const line = tone(a.c, -0.5), up = !p.ground && !p.wet;
    for (const s of [-7, 1]) limb(c, up ? [s, -6, s - 9, -1, s - 15, 5] : [s, -5, s - 7, -10, s - 3, -1.5], 4, tone(a.c, -0.15), line);
    path(c, (q) => q.ellipse(0, -8, 11, 7.5, -0.18, 0, TAU), a.c, line); ell(c, 3, -5, 8, 4, a.b);
    limb(c, [6, -5, 8, up ? 0 : -1.5], 3, a.c, line);
    for (const s of [2, 8]) { ell(c, s, -15, 3.8, 3.8, a.c, line, 1.3); eye(c, s + 0.4, -15, 2.4, p); }
    c.strokeStyle = line; c.lineWidth = 1.3; c.beginPath(); c.moveTo(1, -9.5); c.quadraticCurveTo(7, -6, 11.5, -10); c.stroke();
  },
  spider(c, a, p) {
    const line = tone(a.c, -0.5), ph = p.step / 4;
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const w = p.moving ? Math.sin(ph + i * 1.7 + s) * 2 : 0, x = s * (6 + i * 2.2) + (i - 1.5) * 1.5; limb(c, [0, -7, x * 0.7, -14 - i, x + w, 0], 1.5, a.c, line); }
    ell(c, -5, -8, 7, 6, a.c, line); ell(c, -5, -9.5, 2.6, 2.2, a.b); ell(c, 5, -7.5, 4.6, 4.4, a.c, line);
    eye(c, 6, -9, 2.2, p); eye(c, 2.6, -9.4, 1.6, p);
  },
  bee(c, a, p) {
    const f = Math.sin(p.t * 70) * 5;
    ell(c, -2, -13 - f * 0.4, 4, 6.5, 'rgba(220,245,255,.85)', '#8ab', 1, -0.5); ell(c, 3, -13 + f * 0.4, 4, 6.5, 'rgba(220,245,255,.85)', '#8ab', 1, 0.2);
    path(c, (q) => { q.moveTo(-9, -8); q.lineTo(-14, -7); q.lineTo(-9, -5); }, a.b);
    ell(c, 0, -7, 10, 6.4, a.c, a.b, 1.6);
    c.save(); c.beginPath(); c.ellipse(0, -7, 9.6, 6, 0, 0, TAU); c.clip(); c.fillStyle = a.b; c.fillRect(-6, -14, 3.4, 14); c.fillRect(0, -14, 3.4, 14); c.restore();
    eye(c, 6.4, -8.4, 2.3, p); c.strokeStyle = a.b; c.lineWidth = 1.2; c.beginPath(); c.moveTo(6, -13); c.lineTo(8, -17); c.moveTo(8, -12); c.lineTo(12, -15); c.stroke();
  },
  bat(c, a, p) {
    const line = tone(a.c, -0.5), f = p.flying ? Math.sin(p.t * 16) * 9 : 6;
    for (const s of [-1, 1]) path(c, (q) => { q.moveTo(s * 3, -11); q.quadraticCurveTo(s * 12, -20 - f, s * 23, -12 - f); q.quadraticCurveTo(s * 18, -8 - f * 0.4, s * 17, -3 - f * 0.4); q.quadraticCurveTo(s * 13, -8, s * 10, -3); q.quadraticCurveTo(s * 7, -7, s * 3, -4); }, a.b, line);
    ell(c, 0, -9, 6.6, 8, a.c, line);
    for (const s of [-1, 1]) { path(c, (q) => { q.moveTo(s * 1.4, -15); q.lineTo(s * 6.5, -23); q.lineTo(s * 6.6, -12); }, a.c, line); eye(c, s * 2.7 + 0.6, -11.5, 2, p); }
    path(c, (q) => { q.moveTo(-1.5, -6.6); q.lineTo(-0.4, -4); q.lineTo(0.6, -6.6); q.lineTo(1.7, -4); q.lineTo(2.8, -6.6); }, '#fff');
  },
  octopus(c, a, p) {
    c.save(); c.scale(a.s, a.s);
    const line = tone(a.c, -0.5), squid = a.s > 1.5;
    if (squid) { c.translate(-2, -13); c.rotate(Math.PI / 2 * -1); c.translate(0, 13); }
    for (let i = 0; i < 6; i++) { const x = -10 + i * 4, w = Math.sin(p.t * 5 + i * 1.1) * 4; limb(c, [x * 0.6, -10, x + w * 0.4, -5, x * 1.15 + w, squid ? 10 + (i % 2) * 5 : 0], 3.4, i % 2 ? a.c : tone(a.c, -0.14), line); }
    if (squid) path(c, (q) => { q.moveTo(-8, -20); q.quadraticCurveTo(-13, -26, 0, -38); q.quadraticCurveTo(13, -26, 8, -20); }, tone(a.c, 0.12), line);
    path(c, (q) => { q.moveTo(-10, -9); q.bezierCurveTo(-15, -32, 15, -32, 10, -9); q.quadraticCurveTo(0, -5, -10, -9); }, a.c, line);
    for (const [x, y] of [[-6, -20], [-2, -23], [4, -22]]) ell(c, x, y, 1.7, 1.4, a.b);
    for (const s of [0, 7]) eye(c, s, -13.5, 2.9, p);
    c.strokeStyle = line; c.lineWidth = 1.1; c.beginPath(); c.arc(3.5, -10, 1.8, 0.2, 2.9); c.stroke();
    c.restore();
  },
  snake(c, a, p) { wiggle(c, a, p, 38, 8.5, 4.4); },
  eel(c, a, p) { wiggle(c, a, p, 46, 9, 4); if (Math.sin(p.t * 9) > 0.3) { c.strokeStyle = '#fff69a'; c.lineWidth = 1.4; for (let i = 0; i < 3; i++) { const x = -14 + i * 11, y = -14 - (i % 2) * 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3, y - 4); c.lineTo(x + 2, y - 5); c.lineTo(x + 6, y - 9); c.stroke(); } } },
  puffer(c, a, p) {
    const line = tone(a.c, -0.5), r = p.puffed ? 19 : 11, y = -11;
    path(c, (q) => { const w = Math.sin(p.t * 9) * 2; q.moveTo(-r + 2, y); q.lineTo(-r - 8, y - 6 + w); q.lineTo(-r - 8, y + 6 + w); }, tone(a.c, 0.1), line);
    for (let i = 0; i < 14; i++) { const an = (i / 14) * TAU; path(c, (q) => { q.moveTo(Math.cos(an - 0.14) * r, y + Math.sin(an - 0.14) * r); q.lineTo(Math.cos(an) * (r + (p.puffed ? 9 : 3.5)), y + Math.sin(an) * (r + (p.puffed ? 9 : 3.5))); q.lineTo(Math.cos(an + 0.14) * r, y + Math.sin(an + 0.14) * r); }, a.b, line, 1); }
    ell(c, 0, y, r, r, a.c, line); ell(c, 1, y + r * 0.42, r * 0.82, r * 0.5, a.b);
    for (const [x, yy] of [[-0.4, -0.5], [0, -0.66], [-0.6, -0.1]]) ell(c, x * r, y + yy * r, r * 0.13, r * 0.1, '#a87820');
    eye(c, r * 0.45, y - r * 0.18, r * 0.24, p); ell(c, r * 0.86, y + r * 0.22, 2.4, 2, '#e88a7a', line, 1);
  },
  kangaroo(c, a, p) {
    const line = tone(a.c, -0.5), up = !p.ground, hop = p.moving && p.ground ? Math.abs(Math.sin(p.step / 14)) * -7 : 0;
    c.save(); c.translate(0, hop); c.rotate(up ? 0.12 : 0);
    limb(c, [-8, -14, -22, -4, -30, up ? -10 : -2 - hop], 6, a.c, line);
    limb(c, up ? [-3, -14, -8, -4, -12, 3] : [-3, -14, 5, -12, -3, -4], 8, tone(a.c, -0.16), line); limb(c, up ? [-12, 3, -4, 6] : [-3, -2.6, 11, -2.6], 4.6, tone(a.c, -0.16), line);
    path(c, (q) => q.ellipse(-1, -25, 10, 16, 0.2, 0, TAU), a.c, line); ell(c, 3, -21, 6, 11, a.b, undefined, 1, 0.2);
    c.strokeStyle = line; c.lineWidth = 1.2; c.beginPath(); c.arc(4, -20, 5.5, 0.2, 2.9); c.stroke();
    const punch = (p.act ?? 0) * 40; limb(c, [6, -31, 12 + punch * 0.5, -26, 14 + punch, -28], 3.6, a.c, line); if (punch) ell(c, 16 + punch, -28, 5, 5, '#e0443c', '#7a1a1a');
    limb(c, [5, -36, 9, -44], 7, a.c, line);
    for (const s of [0, 5]) ell(c, 5 + s, -57, 2.7, 7.5, a.c, line, 1.4, -0.2 + s * 0.05);
    ell(c, 16, -45.5, 6, 4, a.b, line); ell(c, 10, -48, 7.4, 6.8, a.c, line); ell(c, 15.500, -45.5, 5, 3.3, a.b);
    ell(c, 20.4, -46.6, 1.7, 1.4, '#2e1e24'); eye(c, 12, -49.5, 2, p);
    c.restore();
  },
  monkey(c, a, p) {
    const line = tone(a.c, -0.5), ph = p.step / 8, s = p.moving ? Math.sin(ph) * 5 : 0;
    limb(c, [-7, -12, -21, -8, -20, -26 + Math.sin(p.t * 3) * 3], 3, a.c, line);
    limb(c, [-3, -12, -4 - s, -1.5], 5, tone(a.c, -0.15), line); limb(c, [4, -12, 4 + s, -1.5], 5, a.c, line);
    limb(c, [-6, -21, -12 + s, -9], 4, tone(a.c, -0.15), line);
    ell(c, 0, -17, 8.4, 9.6, a.c, line); ell(c, 2, -15, 5.4, 7, a.b);
    limb(c, [5, -21, 11, -17 - (p.act ?? 0) * 40, 13 - s, -11 - (p.act ?? 0) * 60], 4, a.c, line);
    for (const d of [-8.5, 10]) { ell(c, d, -31, 4, 4.4, a.c, line); ell(c, d, -31, 2.2, 2.6, a.b); }
    ell(c, 1, -31, 9.2, 8.8, a.c, line); ell(c, 3.4, -32.4, 6, 4.4, a.b); ell(c, 4, -27.6, 6.4, 4.4, a.b);
    eye(c, 1.4, -32.6, 2, p); eye(c, 6.4, -32.6, 2, p); ell(c, 4.6, -29, 1.3, 0.9, '#4a2a1a'); c.strokeStyle = line; c.lineWidth = 1.2; c.beginPath(); c.arc(4.4, -27.8, 3, 0.3, 2.8); c.stroke();
  },
  penguin(c, a, p) {
    const line = '#141a2a', ph = p.step / 7;
    c.save();
    if (p.wet) { c.translate(0, -16); c.rotate(Math.PI / 2.3); c.translate(0, 16); } else if (p.moving && p.ground) c.rotate(Math.sin(ph) * 0.14);
    for (const s of [-4, 5]) ell(c, s, -1.5, 5, 2.4, '#ffa82a', '#a85a10', 1.2);
    path(c, (q) => q.ellipse(0, -16, 10.5, 15, 0, 0, TAU), a.c, line); ell(c, 2.6, -13, 7.6, 11, a.b);
    ell(c, 1.5, -29, 8.4, 7.6, a.c, line); ell(c, 4.6, -28, 5.2, 4.4, a.b);
    path(c, (q) => { q.moveTo(8, -30); q.lineTo(16, -27.5); q.lineTo(8, -25.5); }, '#ffa82a', '#a85a10', 1.2); eye(c, 5, -30, 2, p);
    const f = p.wet ? Math.sin(p.t * 12) * 0.5 : Math.sin(ph * 2) * 0.12; c.save(); c.translate(-3, -22); c.rotate(0.35 + f); ell(c, 0, 8, 3.4, 10, tone(a.c, 0.12), line); c.restore();
    ell(c, 3.4, -20.5, 5, 1.6, '#ffd23f');
    c.restore();
  },
  croc(c, a, p) {
    const line = tone(a.c, -0.5), ph = p.step / 9, w = Math.sin(p.t * 4) * 3;
    path(c, (q) => { q.moveTo(-18, -20); q.quadraticCurveTo(-38, -16 + w * 0.3, -54, -7 + w); q.quadraticCurveTo(-38, -3, -18, -6); }, a.c, line);
    for (const [x, o] of [[-14, 0], [14, 2]]) limb(c, [x, -10, x + 5 + (p.moving ? Math.sin(ph + o) * 5 : 0), -2], 6, tone(a.c, -0.2), line);
    path(c, (q) => q.ellipse(0, -13, 25, 9.5, 0, 0, TAU), a.c, line); ell(c, 1, -7.5, 21, 4, a.b);
    for (let i = 0; i < 9; i++) path(c, (q) => { const x = -36 + i * 7, y = i < 3 ? -13 - i * 2.6 : -21.5; q.moveTo(x - 3, y + 2); q.lineTo(x, y - 4); q.lineTo(x + 3, y + 2); }, tone(a.c, -0.25));
    const jaw = p.angry || p.act ? 0.24 + Math.sin(p.t * 9) * 0.12 : 0.04;
    c.save(); c.translate(20, -12); c.rotate(jaw); path(c, (q) => q.roundRect(-2, 0, 32, 6, 3), a.b, line); c.restore();
    c.save(); c.translate(20, -13); c.rotate(-jaw); path(c, (q) => { q.moveTo(-4, -8); q.quadraticCurveTo(8, -11, 14, -5); q.lineTo(30, -5); q.quadraticCurveTo(34, 0, 30, 2); q.lineTo(-4, 3); }, a.c, line); for (let i = 0; i < 6; i++) path(c, (q) => { const x = 7 + i * 4.2; q.moveTo(x - 1.6, 1.6); q.lineTo(x, 5.4); q.lineTo(x + 1.6, 1.6); }, '#fff'); ell(c, 29, -5, 1.6, 1.2, line); ell(c, 5, -9, 4.4, 4, a.c, line, 1.3); eye(c, 5.4, -9.4, 2.6, p, '#5a3a00'); c.restore();
    for (const [x, o] of [[-18, 3], [18, 1]]) limb(c, [x, -9, x + 6 + (p.moving ? Math.sin(ph + o) * 5 : 0), -2], 6.5, a.c, line);
  },
  turtle(c, a, p) {
    const line = tone(a.c, -0.5), f = Math.sin(p.t * 4) * (p.moving ? 6 : 2);
    if (!p.tucked) {
      limb(c, [-13, -8, -20, -4 + f * 0.6, -24, -2 + f], 6, a.c, line); limb(c, [10, -8, 8, 0 + f, -2, 5 + f], 7, a.c, line);
      limb(c, [16, -11, 22, -14], 8, a.c, line); ell(c, 26, -16, 7.4, 6.4, a.c, line); eye(c, 28, -17.5, 2.2, p); c.strokeStyle = line; c.lineWidth = 1.2; c.beginPath(); c.moveTo(26, -12.5); c.quadraticCurveTo(30, -11.5, 32.5, -14); c.stroke();
    }
    ell(c, 0, -8, 19, 5, a.b, line);
    path(c, (q) => { q.moveTo(-21, -8); q.bezierCurveTo(-19, -32, 19, -32, 21, -8); q.closePath(); }, '#8a6a3a', '#4a3418', 2);
    c.fillStyle = '#b8924e'; for (const [x, y, r] of [[0, -19, 6], [-11, -14, 4.6], [11, -14, 4.6]]) { c.beginPath(); for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU; c.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r * 0.86); } c.fill(); }
  },
  dragon(c, a, p) {
    const line = tone(a.c, -0.5), fl = Math.sin(p.t * (p.flying ? 9 : 2)) * (p.flying ? 22 : 3), ph = p.step / 14, air = p.flying || p.wet;
    const wing = (col: string, dx: number) => path(c, (q) => { const u = air ? fl : 14; q.moveTo(4 + dx, -40); q.quadraticCurveTo(-8 + dx, -66 + u * 0.4, -34 + dx, -66 + u * 1.4); q.quadraticCurveTo(-32 + dx, -52 + u, -26 + dx, -46 + u * 0.8); q.quadraticCurveTo(-20 + dx, -48 + u * 0.7, -15 + dx, -38 + u * 0.3); q.quadraticCurveTo(-8 + dx, -42, -4 + dx, -32); }, col, line, 1.8);
    wing(tone(a.b, -0.25), 7);
    limb(c, [-16, -24, -36, -14, -50, -26 + Math.sin(p.t * 3) * 4], 9, a.c, line); path(c, (q) => { const y = -26 + Math.sin(p.t * 3) * 4; q.moveTo(-48, y - 6); q.lineTo(-62, y - 5); q.lineTo(-50, y + 6); }, a.b, line);
    for (const [x, o] of [[-12, 0], [13, 2]]) limb(c, [x, -18, x + (air ? -8 : p.moving ? Math.sin(ph + o) * 8 : 0), air ? -6 : -3], 8, tone(a.c, -0.2), line);
    path(c, (q) => q.ellipse(0, -28, 24, 14.500, -0.12, 0, TAU), a.c, line, 2); ell(c, 4, -21, 18, 7.5, a.b, undefined, 1, -0.12);
    for (const [x, o] of [[-16, 3], [16, 1]]) limb(c, [x, -18, x + (air ? -7 : p.moving ? Math.sin(ph + o) * 8 : 0), air ? -5 : -3], 9, a.c, line);
    limb(c, [16, -34, 26, -40, 27, -50], 12, a.c, line);
    for (let i = 0; i < 5; i++) path(c, (q) => { const x = -18 + i * 9; q.moveTo(x - 4, -39 - i); q.lineTo(x - 2, -48 - i); q.lineTo(x + 4, -40 - i); }, '#ffb84a', line, 1.2);
    for (const d of [0, 7]) path(c, (q) => { q.moveTo(22 + d, -61); q.quadraticCurveTo(14 + d, -68, 13 + d, -76); q.quadraticCurveTo(22 + d, -72, 27 + d, -63); }, '#fff0c8', line, 1.3);
    path(c, (q) => q.roundRect(28, -59, 19, 11 + (p.act ?? 0) * 12, 5), a.b, line); ell(c, 28, -56, 11, 10, a.c, line, 2); path(c, (q) => q.roundRect(29, -60, 19, 8, 4), a.c); ell(c, 45, -58, 1.5, 1.3, line); eye(c, 30, -59, 3.2, p, '#c8380a');
    wing(a.b, -3);
  },
};

function wiggle(c: C, a: OtherArt, p: Pose, L: number, w: number, amp: number) {
  const line = tone(a.c, -0.5), n = 11, sp = p.t * (p.moving ? 10 : 2.5);
  const at = (i: number): [number, number] => [-L / 2 + (i / n) * L, -w * 0.62 + Math.sin(sp - i * 0.75) * amp * (p.ground && !p.wet ? 0.3 : 0.8) * (1 - (i / n) * 0.5)];
  for (const [lw, col] of [[2.6, line], [0, a.c]] as const) for (let i = 1; i <= n; i++) { const [x, y] = at(i), [x0, y0] = at(i - 1); c.lineCap = 'round'; c.lineWidth = w * (0.35 + 0.65 * Math.min(1, i / 5)) + lw; c.strokeStyle = col; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x, y); c.stroke(); }
  for (let i = 2; i < n; i += 2) { const [x, y] = at(i); ell(c, x, y - 1, 2, 1.8, a.b); }
  const [hx, hy] = at(n);
  ell(c, hx + 3, hy - 1.5, w * 0.85, w * 0.66, a.c, line); eye(c, hx + 4.5, hy - 3, 2.2, p);
  if (a.t === 'snake' && Math.sin(p.t * 5) > 0.5) { c.strokeStyle = '#e0304a'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(hx + 10, hy); c.lineTo(hx + 16, hy); c.lineTo(hx + 19, hy - 2); c.moveTo(hx + 16, hy); c.lineTo(hx + 19, hy + 2); c.stroke(); }
}

/** Draws an animal with its feet at 0, 0, facing right. */
export function drawAnimal(c: C, a: Animal, p: Pose) {
  c.lineCap = 'round'; c.lineJoin = 'round';
  const art = a.art;
  if (art.t === 'quad') quad(c, art, p); else if (art.t === 'bird') birdy(c, art, p); else if (art.t === 'fish') fishy(c, art, p); else other[art.t](c, art, p);
}

export const STILL: Pose = { step: 0, t: 1, moving: false, ground: true, flying: false, wet: false };
const thumbs = new Map<string, string>();
/** A little picture of the animal for buttons and lists. */
export function thumb(a: Animal, size = 132): string {
  const key = a.id + size;
  let v = thumbs.get(key);
  if (!v) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const big = document.createElement('canvas'); big.width = 700; big.height = 560;
    const b = big.getContext('2d', { willReadFrequently: true })!;
    const k = 2; b.translate(350, 420); b.scale(k, k);
    drawAnimal(b, a, { ...STILL, flying: !!a.fly && a.id !== 'duck' && a.id !== 'owl', ground: !a.fly, wet: a.breath === 0 && a.id !== 'penguin' && a.id !== 'frog', t: 1.03 });
    // find the edges, so every animal fills its picture
    const d = b.getImageData(0, 0, 700, 560).data;
    let x0 = 700, y0 = 560, x1 = 0, y1 = 0;
    for (let y = 0; y < 560; y += 2) for (let x = 0; x < 700; x += 2) if (d[(y * 700 + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const w = x1 - x0 + 4, h = y1 - y0 + 4, s = Math.min((size - 8) / w, (size - 8) / h);
    const g = cv.getContext('2d')!; g.imageSmoothingQuality = 'high';
    g.drawImage(big, x0 - 2, y0 - 2, w, h, (size - w * s) / 2, (size - h * s) / 2, w * s, h * s);
    v = cv.toDataURL(); thumbs.set(key, v);
  }
  return v;
}
