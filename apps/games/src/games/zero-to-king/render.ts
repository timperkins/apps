// Zero to King: all the drawing, on one 2D canvas. Buildings and moldy food are drawn once and kept as pictures.
import { drawBlocky, gait, type BlockyLook } from '../../hub/blocky';
import { shade, type Character } from '../../hub/character';
import { drawJumper, myJumper } from '../boing-up/jumper';
import { ASKS, FOUNTAIN, HOMES, OUTFIT_COLORS, PEOPLE, PIGS, POND, SPOTS, STAGE, BUILDS, kingdom, plotsOf, sizeOf, spot, type BKind, type KId, type Place } from './data';
import { PLAYER_H, type Foe, type Game, type Npc } from './sim';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const INK = '#3a2a2a';
const FONT = "ui-rounded, 'Baloo 2', 'Segoe UI', system-ui, sans-serif";

function make(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
const box = (c: C, x: number, y: number, w: number, h: number, f: string, r = 0) => { c.fillStyle = f; if (r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); } else c.fillRect(x, y, w, h); };
const oval = (c: C, x: number, y: number, rx: number, ry: number, f: string) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
const poly = (c: C, pts: number[], f: string, line = 0) => { c.beginPath(); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = f; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); } };
const emoji = (c: C, e: string, x: number, y: number, s: number) => { c.font = `${s}px ${FONT}, "Apple Color Emoji", "Noto Color Emoji"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(e, x, y); };
function rng(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

// ---------- pictures kept between frames ----------
const SC = 2;
interface Pic { cv: HTMLCanvasElement; ox: number; oy: number }
const pics = new Map<string, Pic>();
/** Draws `key` once onto its own canvas: `l`, `t`, `r`, `b` are how far it reaches from its feet. */
function pic(c: C, key: string, x: number, y: number, l: number, t: number, r: number, b: number, draw: (c: C) => void) {
  let p = pics.get(key);
  if (!p) {
    const cv = make((l + r) * SC, (t + b) * SC), q = cv.getContext('2d')!;
    q.scale(SC, SC); q.translate(l, t); q.lineJoin = 'round'; draw(q);
    p = { cv, ox: l, oy: t }; pics.set(key, p);
  }
  c.drawImage(p.cv, x - p.ox, y - p.oy, p.cv.width / SC, p.cv.height / SC);
}
export function dropPics() { pics.clear(); grounds.clear(); }

function windowAt(c: C, x: number, y: number, w = 20, h = 24) {
  box(c, x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6, '#6b4a2e', 3); box(c, x - w / 2, y - h / 2, w, h, '#ffe9a0', 2);
  box(c, x - w / 2, y - h / 2, w, h * 0.45, 'rgba(255,255,255,.35)'); box(c, x - 1.2, y - h / 2, 2.4, h, '#6b4a2e'); box(c, x - w / 2, y - 1.2, w, 2.4, '#6b4a2e');
}
function flowerBox(c: C, x: number, y: number) { box(c, x - 14, y, 28, 7, '#8a5a34', 2); ['#ff6f91', '#ffd84a', '#ff9f4a', '#fff'].forEach((f, i) => { oval(c, x - 10 + i * 7, y - 2, 3.6, 3.6, i % 2 ? f : f); }); }
function door(c: C, x: number, w = 28, h = 42, col = '#7a4a28') {
  c.fillStyle = shade(col, -0.35); c.beginPath(); c.roundRect(x - w / 2 - 4, -h - 4, w + 8, h + 4, [w / 2 + 3, w / 2 + 3, 0, 0]); c.fill();
  c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, -h, w, h, [w / 2, w / 2, 0, 0]); c.fill();
  box(c, x - 1, -h + 3, 1.6, h - 3, shade(col, -0.2)); oval(c, x + w * 0.28, -h * 0.42, 2.2, 2.2, '#ffd84a');
}
function roofOn(c: C, w: number, base: number, rise: number, col: string, over = 14) {
  const l = -w / 2 - over, r = w / 2 + over, top = base - rise;
  poly(c, [l, base + 8, l + 26, top, r - 26, top, r, base + 8], col, 2.5);
  c.save(); c.beginPath(); c.moveTo(l, base + 8); c.lineTo(l + 26, top); c.lineTo(r - 26, top); c.lineTo(r, base + 8); c.clip();
  for (let y = top + 6, row = 0; y < base + 8; y += 11, row++) for (let x = l - 10 + (row % 2) * 9; x < r; x += 18) { c.fillStyle = row % 2 ? shade(col, 0.07) : shade(col, -0.05); c.beginPath(); c.arc(x + 9, y, 9, 0, Math.PI); c.fill(); }
  box(c, l, top, r - l, 6, shade(col, 0.25)); c.restore();
  box(c, l, base + 5, r - l, 5, shade(col, -0.35), 2);
}
function cottage(c: C, w: number, d: number, wall: string, roof: string, o: { sign?: string; awning?: string; seed?: number } = {}) {
  const h = 66, R = rng((o.seed ?? 1) * 991 + 7);
  oval(c, 0, -2, w / 2 + 16, 15, 'rgba(30,40,20,.22)');
  box(c, w * 0.22, -h - d - 26, 22, 52, '#9a8a80', 2); box(c, w * 0.22 - 3, -h - d - 30, 28, 9, '#7a6a62', 2);
  box(c, -w / 2, -h, w, h, wall); box(c, -w / 2, -h, w, 14, 'rgba(60,40,20,.16)');
  box(c, -w / 2, -11, w, 11, '#a39a90'); for (let x = -w / 2; x < w / 2; x += 15) box(c, x + 1, -10 + R() * 3, 12, 7, R() < 0.5 ? '#b5aca2' : '#928a80', 2);
  const beam = '#7a5334';
  box(c, -w / 2, -h, 7, h - 11, beam); box(c, w / 2 - 7, -h, 7, h - 11, beam); box(c, -w / 2, -h, w, 6, beam);
  c.strokeStyle = beam; c.lineWidth = 5; c.beginPath(); c.moveTo(-w / 2 + 6, -13); c.lineTo(-w / 2 + 24, -h + 4); c.moveTo(w / 2 - 6, -13); c.lineTo(w / 2 - 24, -h + 4); c.stroke();
  c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(-w / 2, -h, w, h);
  roofOn(c, w, -h, d + 4, roof);
  door(c, 0); windowAt(c, -w * 0.29, -38); windowAt(c, w * 0.29, -38); flowerBox(c, -w * 0.29, -24); flowerBox(c, w * 0.29, -24);
  if (o.awning) { const n = 8, aw = (w * 0.94) / n; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#fff6e6' : o.awning; c.beginPath(); c.roundRect(-w * 0.47 + i * aw, -h + 4, aw, 17, [0, 0, 7, 7]); c.fill(); } }
  if (o.sign) { box(c, -25, -h - 32, 50, 34, '#5a3a20', 7); box(c, -21, -h - 28, 42, 26, '#f6e3b8', 5); emoji(c, o.sign, 0, -h - 14, 20); }
}
function stones(c: C, x: number, y: number, w: number, h: number, col: string, seed = 3) {
  box(c, x, y, w, h, col); const R = rng(seed * 131 + 11);
  for (let i = 0; i < (w * h) / 260; i++) box(c, x + 3 + R() * (w - 18), y + 3 + R() * (h - 12), 9 + R() * 6, 6, R() < 0.5 ? shade(col, 0.1) : shade(col, -0.08), 2);
  box(c, x + w - 7, y, 7, h, 'rgba(30,20,50,.13)'); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(x, y, w, h);
}
function turret(c: C, x: number, w: number, h: number, col: string, roof: string | null, flag?: string) {
  stones(c, x - w / 2, -h, w, h, col, x + 40);
  for (let i = 0; i < 4; i++) box(c, x - w / 2 - 4 + i * ((w + 8) / 4), -h - 11, (w + 8) / 4 - 4, 13, shade(col, 0.08));
  box(c, x - w / 2 - 4, -h - 1, w + 8, 6, shade(col, -0.15));
  if (roof) { poly(c, [x - w / 2 - 9, -h - 8, x, -h - w * 1.25, x + w / 2 + 9, -h - 8], roof, 2.2); poly(c, [x - w / 2 - 9, -h - 8, x, -h - w * 1.25, x - w * 0.1, -h - 8], shade(roof, 0.18)); }
  box(c, x - 5, -h + 18, 10, 20, '#3a3048', 5);
  if (flag) { const t = roof ? -h - w * 1.25 : -h - 8; box(c, x - 1.2, t - 24, 2.4, 26, '#6a5040'); poly(c, [x + 1, t - 24, x + 24, t - 17, x + 1, t - 10], flag); }
}
export function castle(c: C, lv: number, wall: string, roof: string) {
  const flag = '#ffcf3a', w = [0, 120, 200, 240, 280, 300][lv];
  oval(c, 0, -2, w / 2 + 26, 20, 'rgba(30,40,20,.25)');
  if (lv === 1) {
    cottage(c, 130, 50, '#c9a878', '#b99a4a', { seed: 5 }); box(c, 36, -150, 3, 46, '#6a5040'); poly(c, [39, -150, 70, -141, 39, -131], flag);
    box(c, -52, -101, 26, 18, '#8a6a42', 2); c.strokeStyle = '#5a4028'; c.lineWidth = 2; c.strokeRect(-52, -101, 26, 18); return;
  }
  if (lv === 2) {
    for (let x = -100; x < 100; x += 14) { box(c, x, -70, 13, 70, x % 28 ? '#a87848' : '#9a6c3e'); poly(c, [x, -70, x + 6.5, -84, x + 13, -70], '#c08c58'); }
    box(c, -100, -48, 200, 6, '#7a5230'); box(c, -100, -20, 200, 6, '#7a5230');
    for (const s of [-1, 1]) { box(c, s * 84 - 24, -118, 48, 118, '#9a6c3e'); for (let i = 0; i < 3; i++) box(c, s * 84 - 24 + i * 16, -118, 2, 118, '#7a5230'); poly(c, [s * 84 - 34, -116, s * 84, -160, s * 84 + 34, -116], roof, 2.2); box(c, s * 84 - 6, -98, 12, 18, '#3a2a20', 3); }
    door(c, 0, 46, 56, '#6b4526'); box(c, -1, -130, 3, 60, '#6a5040'); poly(c, [2, -130, 36, -119, 2, -108], flag); return;
  }
  const H = lv === 3 ? 90 : lv === 4 ? 108 : 118;
  if (lv >= 4) { turret(c, -64, 44, H + 66, shade(wall, 0.05), roof, flag); turret(c, 64, 44, H + 66, shade(wall, 0.05), roof, flag); }
  if (lv >= 5) turret(c, 0, 62, H + 104, shade(wall, 0.12), '#e8b83a', '#ff5f7a');
  stones(c, -w / 2 + 20, -H, w - 40, H, wall, 9);
  for (let x = -w / 2 + 22; x < w / 2 - 30; x += 22) { box(c, x, -H - 12, 14, 14, shade(wall, 0.08)); c.strokeStyle = INK; c.lineWidth = 1.4; c.strokeRect(x, -H - 12, 14, 13); }
  turret(c, -w / 2 + 18, 46, H + 26, wall, roof, lv === 3 ? flag : undefined); turret(c, w / 2 - 18, 46, H + 26, wall, roof, lv === 3 ? flag : undefined);
  for (const s of [-1, 1]) { windowAt(c, s * 54, -H * 0.62, 18, 28); box(c, s * 86 - 11, -H + 14, 22, 40, lv === 5 ? '#c83a5a' : '#8a3a9a', 2); poly(c, [s * 86 - 11, -H + 54, s * 86, -H + 46, s * 86 + 11, -H + 54, s * 86 + 11, -H + 60, s * 86, -H + 66, s * 86 - 11, -H + 60], lv === 5 ? '#c83a5a' : '#8a3a9a'); emoji(c, '👑', s * 86, -H + 32, 15); }
  door(c, 0, 52, 62, '#6b4526');
  if (lv >= 5) { box(c, -w / 2 + 20, -H - 1, w - 40, 6, '#ffcf3a'); poly(c, [-34, -72, 0, -92, 34, -72], '#ffcf3a', 2); }
}
function building(c: C, k: BKind, lv: number, kid: KId) {
  const snow = kid === 'snow', wall = snow ? '#c8d2e4' : kid === 'swamp' ? '#b8b49a' : '#d8cfc4', roof = snow ? '#4a78c0' : kid === 'swamp' ? '#5f8a4a' : '#d2553f';
  const { w, d } = BUILDS[k];
  if (k === 'castle') { castle(c, lv, wall, roof); return; }
  if (k === 'house') {
    oval(c, 0, 0, w / 2 + 8, 14, 'rgba(30,40,20,.2)');
    const n = Math.min(3, 1 + Math.floor(lv / 2)), cols = ['#c8604a', '#4c7a9a', '#c89a3a'];
    for (let i = 0; i < n; i++) { c.save(); const s = n === 1 ? 0.95 : n === 2 ? 0.72 : 0.6; c.translate(n === 1 ? 0 : (i - (n - 1) / 2) * (w / n) * 1.02, i % 2 ? -26 : 0); c.scale(s, s * (0.94 + lv * 0.06)); cottage(c, 104, 48, ['#f2e3c6', '#e9d3b2', '#f5e8d2'][i], cols[i], { seed: i + lv }); c.restore(); }
  } else if (k === 'farm') {
    box(c, -w / 2, -d, w, d, '#8a5f3a', 8); for (let r = 0; r < 4; r++) { box(c, -w / 2 + 8, -d + 8 + r * 19, w - 74, 11, '#744c2c', 5); for (let i = 0; i < 9; i++) { const x = -w / 2 + 15 + i * 12.5, y = -d + 13 + r * 19, g = 5 + lv * 1.6; box(c, x - 1, y - g, 2.4, g, '#4f9a3a'); oval(c, x, y - g, 4, 4 + lv * 0.5, lv < 2 ? '#7cc24a' : r % 2 ? '#f0c040' : '#ff8a3a'); } }
    c.save(); c.translate(w / 2 - 32, -8); c.scale(0.62, 0.62 + lv * 0.03); cottage(c, 84, 50, '#c8503c', '#7a3a30', { seed: 3 }); c.restore();
    c.strokeStyle = '#e8d8b8'; c.lineWidth = 3; c.strokeRect(-w / 2, -d, w, d);
  } else if (k === 'market') {
    oval(c, 0, 0, w / 2 + 6, 12, 'rgba(30,40,20,.2)'); const n = Math.min(3, 1 + Math.ceil(lv / 2)), ew = w / n, col = ['#e0523c', '#3c8ad0', '#e8a83a'], g = ['🍎', '🧵', '🐟', '🏺', '🧁'];
    for (let i = 0; i < n; i++) { const x = -w / 2 + ew * i + 4, q = ew - 8; box(c, x + 3, -74, 4, 74, '#7a5230'); box(c, x + q - 7, -74, 4, 74, '#7a5230'); box(c, x, -34, q, 34, '#a87848', 4); box(c, x, -36, q, 7, '#c89458', 3); for (let j = 0; j < Math.floor(q / 22); j++) emoji(c, g[(i * 2 + j) % 5], x + 14 + j * 22, -44, 17); for (let j = 0; j < 6; j++) { c.fillStyle = j % 2 ? '#fff8ea' : col[i]; c.beginPath(); c.roundRect(x - 5 + (j * (q + 10)) / 6, -96 - lv * 2, (q + 10) / 6, 32 + lv * 2, [2, 2, 8, 8]); c.fill(); } }
  } else if (k === 'tower') {
    oval(c, 0, 0, 52, 14, 'rgba(30,40,20,.22)'); if (lv < 2) { for (const s of [-1, 1]) poly(c, [s * 30, 0, s * 22, -84, s * 16, -84, s * 22, 0], '#8a5c34'); c.strokeStyle = '#7a5230'; c.lineWidth = 4; c.beginPath(); c.moveTo(-26, -10); c.lineTo(22, -60); c.moveTo(26, -10); c.lineTo(-22, -60); c.stroke(); box(c, -34, -108, 68, 28, '#a87848', 3); poly(c, [-40, -108, 0, -140, 40, -108], roof, 2); }
    else turret(c, 0, 50 + lv * 3, 78 + lv * 9, wall, lv >= 3 ? roof : null, lv >= 4 ? '#ffcf3a' : undefined);
    emoji(c, '🏹', 0, -58 - lv * 4, 20);
  } else if (k === 'statue') {
    oval(c, 0, 0, 50, 13, 'rgba(30,40,20,.22)'); stones(c, -34, -26 - lv * 2, 68, 26 + lv * 2, '#a8a8b4', 4); box(c, -26, -14 - lv, 52, 10, '#ffcf3a', 3);
    const m = ['#a8a8b0', '#a8a8b0', '#b87a4a', '#b87a4a', '#d8dce6', '#ffcf3a'][lv], dk = shade(m, -0.18);
    c.save(); c.translate(0, -26 - lv * 2); drawBlocky(c, 0, 0, 58 + lv * 8, { skin: m, hair: dk, shirt: dk, pants: m, shoes: dk, hat: dk, hatKind: 'top' }, { arms: 0.35, noShadow: true }); c.restore();
  } else if (k === 'fair') {
    oval(c, 0, 0, w / 2, 14, 'rgba(30,40,20,.2)');
    for (const [x, col, s] of [[-52, '#e0523c', 1], [54, '#3c8ad0', 0.85]] as const) { c.save(); c.translate(x, 0); c.scale(s, s); for (let i = 0; i < 6; i++) box(c, -36 + i * 12, -44, 12, 44, i % 2 ? '#fff8ea' : col); poly(c, [-44, -42, 0, -88 - lv * 3, 44, -42], col, 2); poly(c, [-14, -42, 0, -88 - lv * 3, 14, -42], '#fff8ea'); door(c, 0, 20, 32, '#5a3a5a'); c.restore(); }
  }
}

// ---------- the ground ----------
const grounds = new Map<Place, HTMLCanvasElement>();
interface Bush { x: number; y: number; k: number; s: number }
const trees = new Map<Place, Bush[]>();
function ground(place: Place): HTMLCanvasElement {
  let g = grounds.get(place); if (g) return g;
  grounds.clear();
  const z = sizeOf(place), R = rng(place.length * 7919 + 5);
  g = make(z.w, z.h); const c = g.getContext('2d')!;
  const th = place === 'town' ? { ground: '#93c663', dark: '#80b554', path: '#d9b988' } : kingdom(place);
  box(c, 0, 0, z.w, z.h, th.ground);
  for (let i = 0; i < 90; i++) { c.globalAlpha = 0.35; oval(c, R() * z.w, R() * z.h, 60 + R() * 130, 30 + R() * 60, i % 2 ? th.dark : shade(th.ground, 0.12)); } c.globalAlpha = 1;
  const road = (x1: number, y1: number, x2: number, y2: number, w: number) => { const mx = (x1 + x2) / 2 + (R() - 0.5) * 60, my = (y1 + y2) / 2 + 40; for (const [ww, col] of [[w + 10, shade(th.path, -0.14)], [w, th.path]] as const) { c.strokeStyle = col; c.lineWidth = ww; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2); c.stroke(); } };
  const plaza = (x: number, y: number, rx: number, ry: number) => { oval(c, x, y, rx + 7, ry + 7, shade(th.path, -0.16)); oval(c, x, y, rx, ry, '#cfc6bb'); c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.clip(); for (let yy = y - ry, r = 0; yy < y + ry; yy += 15, r++) for (let xx = x - rx + (r % 2) * 13; xx < x + rx; xx += 27) box(c, xx + 1, yy + 1, 24, 12, ['#c2b8ac', '#d8d0c6', '#bdb4a9', '#cdc4b8'][Math.floor(R() * 4)], 4); c.restore(); };
  if (place === 'town') {
    for (const s of SPOTS) road(s.x, s.y + 14, FOUNTAIN.x, FOUNTAIN.y + 40, s.kind === 'castle' ? 74 : 38);
    road(PIGS.x, PIGS.y + 20, FOUNTAIN.x, FOUNTAIN.y + 40, 34); plaza(FOUNTAIN.x, FOUNTAIN.y + 20, 320, 200);
    oval(c, POND.x, POND.y, POND.rx + 12, POND.ry + 10, '#c8b27a'); oval(c, POND.x, POND.y, POND.rx, POND.ry, '#4fa8d8'); oval(c, POND.x - 20, POND.y - 14, POND.rx * 0.7, POND.ry * 0.55, '#6cc0ea');
    for (let i = 0; i < 6; i++) { const x = POND.x + (R() - 0.5) * 220, y = POND.y + (R() - 0.5) * 100; oval(c, x, y, 13, 7, '#4f9a4a'); if (i % 2) oval(c, x, y - 3, 4, 4, '#ffb0d0'); }
    box(c, PIGS.x - PIGS.w / 2, PIGS.y - PIGS.d, PIGS.w, PIGS.d, '#a8794c', 16); for (let i = 0; i < 9; i++) oval(c, PIGS.x + (R() - 0.5) * 230, PIGS.y - 25 - R() * 120, 24, 11, '#8a5f38');
  } else {
    const p = plotsOf(place); for (const q of p.slice(1)) road(q.x, q.y + 12, 900, 560, 34);
    road(900, 420, 900, z.h, 66); plaza(900, 540, 210, 90);
    if (place === 'swamp') for (let i = 0; i < 9; i++) { const x = 90 + R() * 1620, y = 1000 + R() * 300; if (Math.abs(x - 900) < 190 || (x > 640 && x < 930 && y < 1190)) continue; oval(c, x, y, 62, 28, '#6d8a52'); oval(c, x, y, 54, 23, '#5f9a8a'); oval(c, x + 12, y - 4, 13, 6, '#4f8a3a'); }
  }
  // grass, flowers and little stones
  for (let i = 0; i < (z.w * z.h) / 2600; i++) { const x = R() * z.w, y = R() * z.h; if (place === 'town' ? Math.hypot((x - FOUNTAIN.x) / 330, (y - FOUNTAIN.y - 20) / 212) < 1 : Math.hypot((x - 900) / 220, (y - 540) / 100) < 1) continue; c.strokeStyle = place === 'snow' ? '#c2d2e2' : shade(th.ground, R() < 0.5 ? -0.13 : 0.14); c.lineWidth = 2; c.beginPath(); c.moveTo(x - 4, y - 6); c.lineTo(x - 1, y); c.lineTo(x + 1, y - 8); c.moveTo(x + 1, y); c.lineTo(x + 5, y - 6); c.stroke(); if (place !== 'snow' && i % 5 === 0) { const f = ['#fff', '#ffe26a', '#ff9ec4', '#b9a0ff'][Math.floor(R() * 4)]; for (let k = 0; k < 4; k++) oval(c, x + 9 + Math.cos(k * 1.57) * 2.8, y + Math.sin(k * 1.57) * 2.8, 2.3, 2.3, f); oval(c, x + 9, y, 1.7, 1.7, '#e8a020'); } }
  grounds.set(place, g);
  return g;
}
/** Trees go around the edge and in corners nobody needs to walk through. */
function treeList(place: Place): Bush[] {
  let l = trees.get(place); if (l) return l;
  l = []; const z = sizeOf(place), R = rng(place.length * 313 + 17);
  for (let x = 10; x < z.w; x += 74) { l.push({ x: x + R() * 30, y: 70 + R() * 60, k: Math.floor(R() * 3), s: 1 + R() * 0.4 }); if (R() < 0.7) l.push({ x: x + R() * 40, y: 128 + R() * 40, k: Math.floor(R() * 3), s: 0.8 + R() * 0.3 }); l.push({ x: x + R() * 30, y: z.h + 26 + R() * 20, k: Math.floor(R() * 3), s: 1 + R() * 0.4 }); }
  for (let y = 200; y < z.h; y += 80) { l.push({ x: 8 + R() * 14, y, k: Math.floor(R() * 3), s: 1 + R() * 0.3 }); l.push({ x: z.w - 8 - R() * 14, y: y + 30, k: Math.floor(R() * 3), s: 1 + R() * 0.3 }); }
  trees.set(place, l); return l;
}
function tree(c: C, b: Bush, place: Place) {
  const col = place === 'town' ? ['#4f9e46', '#5cae4c', '#3f8a4a'][b.k] : shade(kingdom(place).tree, b.k * 0.07), pine = place === 'snow' || (b.k === 2 && place !== 'swamp');
  pic(c, `tree${place}${b.k}`, b.x, b.y, 60, 130, 60, 16, (q) => {
    oval(q, 0, 0, 34, 10, 'rgba(30,40,20,.24)'); box(q, -7, -36, 14, 38, '#7a5232', 3);
    if (pine) for (let i = 0; i < 4; i++) { const w = 44 - i * 9, y = -26 - i * 23; poly(q, [-w, y, 0, y - 40, w, y], shade(col, i * 0.05)); if (place === 'snow') poly(q, [-w * 0.42, y - 22, 0, y - 40, w * 0.42, y - 22, w * 0.15, y - 17, -w * 0.12, y - 24], '#fff'); }
    else { for (const [x, y, r] of [[-24, -52, 25], [24, -52, 25], [0, -78, 32], [0, -48, 28]]) oval(q, x, y, r, r * 0.92, col); for (const [x, y, r] of [[-22, -60, 13], [-6, -90, 17], [20, -62, 11]]) oval(q, x, y, r, r * 0.8, shade(col, 0.16)); if (place === 'town' && b.k === 0) for (const [x, y] of [[-14, -58], [18, -76], [6, -46]]) oval(q, x, y, 4.5, 4.5, '#e8483a'); }
  });
}

// ---------- small things ----------
const food = new Map<string, HTMLCanvasElement>();
function moldy(c: C, e: string, x: number, y: number, s: number, a: number) {
  let p = food.get(e);
  if (!p) { p = make(72, 72); const q = p.getContext('2d')!; emoji(q, e, 36, 38, 50); q.globalCompositeOperation = 'source-atop'; const R = rng((e.codePointAt(0) ?? 1) % 9973); for (let i = 0; i < 7; i++) { oval(q, 12 + R() * 48, 12 + R() * 48, 4 + R() * 6, 4 + R() * 5, 'rgba(96,150,60,.72)'); oval(q, 12 + R() * 48, 12 + R() * 48, 2.5, 2.5, 'rgba(220,240,190,.85)'); } food.set(e, p); }
  c.save(); c.translate(x, y); c.rotate(a); c.drawImage(p, -s / 2, -s / 2, s, s); c.restore();
}
function bubble(c: C, x: number, y: number, s: string) {
  c.font = `700 14px ${FONT}`; const words = s.split(' '), lines: string[] = []; let cur = '';
  for (const w of words) { if (c.measureText(`${cur} ${w}`).width > 190 && cur) { lines.push(cur); cur = w; } else cur = cur ? `${cur} ${w}` : w; } lines.push(cur);
  const w = Math.max(...lines.map((l) => c.measureText(l).width)) + 20, h = lines.length * 18 + 12, t = y - h - 9;
  c.fillStyle = '#fffdf5'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.roundRect(x - w / 2, t, w, h, 10); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(x - 7, t + h - 1); c.lineTo(x, t + h + 9); c.lineTo(x + 7, t + h - 1); c.fill(); c.beginPath(); c.moveTo(x - 7, t + h); c.lineTo(x, t + h + 9); c.lineTo(x + 7, t + h); c.stroke();
  c.fillStyle = '#3a2a2a'; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, x, t + 15 + i * 18));
}
function crown(c: C, x: number, y: number, w: number) {
  const h = w * 0.6; poly(c, [x - w / 2, y, x - w / 2 - 2, y - h, x - w / 4, y - h * 0.5, x, y - h * 1.15, x + w / 4, y - h * 0.5, x + w / 2 + 2, y - h, x + w / 2, y], '#ffcf3a', 1.6);
  oval(c, x, y - h * 0.28, w * 0.08, w * 0.08, '#e0385a'); oval(c, x - w * 0.28, y - h * 0.25, w * 0.06, w * 0.06, '#3c8ad0'); oval(c, x + w * 0.28, y - h * 0.25, w * 0.06, w * 0.06, '#3c8ad0');
}
function stinkLines(c: C, x: number, y: number, n: number, t: number) {
  c.strokeStyle = 'rgba(130,180,60,.85)'; c.lineWidth = 3; c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const px = x - 20 + (i * 40) / Math.max(1, n - 1 || 1), k = (t * 0.7 + i * 0.31) % 1; c.globalAlpha = 1 - k; c.beginPath(); for (let j = 0; j <= 8; j++) c.lineTo(px + Math.sin(j * 0.9 + t * 4) * 4, y - k * 34 - j * 3); c.stroke(); } c.globalAlpha = 1;
}

const GREEN: BlockyLook = { skin: '#9cc45a', hair: '#5a7a34', shirt: '#c8b84a', pants: '#7a7040', style: 'none', hat: '#e8c84a', hatKind: 'helmet' };
const GREEN2: BlockyLook = { skin: '#a8cc6a', hair: '#5a7a34', shirt: '#8a5a9a', pants: '#5a4066', style: 'none', hat: '#6a4478', hatKind: 'hood' };
const BANDIT: BlockyLook = { skin: '#e0a878', hair: '#2a1a10', shirt: '#3a3a48', pants: '#2a2a34', style: 'none', hat: '#2a2a34', hatKind: 'hood', trim: '#c83a3a' };

function drawFoe(c: C, f: Foe, t: number) {
  c.save(); if (f.flash > 0) c.filter = 'brightness(1.9)';
  const st = Math.sin(f.step * 3), tall = f.kind === 'king' ? 190 : f.n === 9 ? 104 : f.kind === 'bandit' ? 60 : 54, g = gait(f, f.x, f.y, t, tall);
  if (f.kind === 'rat') {
    oval(c, f.x, f.y, 15, 5, 'rgba(0,0,0,.22)'); c.translate(f.x, f.y); c.scale(f.face, 1); c.strokeStyle = '#d89aa0'; c.lineWidth = 3; c.beginPath(); c.moveTo(-14, -7); c.quadraticCurveTo(-28, -14 + st * 5, -32, -4); c.stroke();
    oval(c, 0, -9, 16, 10, '#7a7078'); oval(c, 14, -11, 8, 7, '#8a8088'); oval(c, 10, -19, 5, 5, '#d89aa0'); oval(c, 22, -10, 2.4, 2.4, '#e87a8a'); oval(c, 16, -13, 1.7, 1.7, '#201820'); box(c, -8 + st * 3, -3, 5, 4, '#5a5058', 2); box(c, 6 - st * 3, -3, 5, 4, '#5a5058', 2);
  } else if (f.kind === 'king') {
    drawBlocky(c, f.x, f.y, 190, { skin: '#a8cc5a', hair: '#5a7a34', shirt: '#7a3a8a', pants: '#5a4030', style: 'bald', trim: '#ffcf3a' }, { look: f.face * 0.7, walk: g, arms: f.cd < 0.5 ? 0.8 : 0.1 });
    crown(c, f.x, f.y - 186, 74); for (const [x, y, r] of [[-26, -120, 9], [30, -90, 12], [-20, -76, 8], [22, -152, 6]]) oval(c, f.x + x, f.y + y, r, r * 0.8, 'rgba(80,130,50,.55)');
    for (let i = 0; i < 3; i++) { const a = t * 2.4 + i * 2.1; oval(c, f.x + Math.cos(a) * 74, f.y - 110 + Math.sin(a * 1.3) * 40, 3, 3, '#2a2a2a'); }
  } else drawBlocky(c, f.x, f.y, tall, f.kind === 'bandit' ? BANDIT : f.kind === 'flinger' ? GREEN2 : GREEN, { look: f.face, walk: g, arms: f.kind === 'flinger' && f.cd < 0.4 ? 1 : 0 });
  c.restore();
  if (f.hp < f.max && f.kind !== 'king') { const w = 40, y = f.y - (f.kind === 'rat' ? 36 : f.n === 9 ? 116 : 72); box(c, f.x - w / 2 - 2, y - 2, w + 4, 9, INK, 4); box(c, f.x - w / 2, y, (w * Math.max(0, f.hp)) / f.max, 5, '#ff5f5f', 3); }
}

// ---------- everything ----------
export interface Cam { x: number; y: number; s: number }
export interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; r: number }
export interface Word { x: number; y: number; t: number; s: string; c: string }

function hero(c: C, G: Game, x: number, y: number, t: number, me: Character) {
  const p = G.p, king = Object.keys(G.s.k).length > 0;
  const o: Character = { ...me };
  if (!king) { o.shirtColor = OUTFIT_COLORS[G.s.items.outfit]; if (G.s.items.outfit === 0) { o.pantsColor = '#6a5a42'; o.shoes = me.skin; } o.cape = G.s.items.outfit >= 3 ? 'cape' : 'none'; o.hat = 'none'; o.shirt = 'tee'; }
  else { o.shirtColor = '#8a2f8f'; o.shirt = 'suit'; o.cape = 'long'; o.capeColor = '#d23a4a'; o.hat = 'crown'; o.hatColor = '#ffcf3a'; }
  const g = gait(p, p.x, p.y, t, PLAYER_H), across = Math.abs(g.side) * g.amount, carry = Math.sin(g.at) * across; // the broom goes where the hand goes
  oval(c, x, y, 24, 8, 'rgba(0,0,0,.25)');
  c.save(); c.translate(x, y); if (p.stun > 0) c.rotate(Math.sin(t * 40) * 0.06);
  drawJumper(c, o, PLAYER_H, { facing: p.face, arms: p.swing > 0 ? 0.55 : G.show ? 0.5 + Math.sin(t * 8) * 0.4 : 0.04, t, ko: p.stun > 0.4, walk: g, back: g.back });
  if (G.s.items.outfit === 0 && !king) { box(c, -9, -29, 8, 7, '#a08a5a', 1); box(c, 3, -22, 7, 6, '#6a5a3a', 1); }
  if (p.stink > 0) for (let i = 0; i < p.stink; i++) oval(c, [-10, 9, -3, 13, -14][i], [-52, -34, -22, -58, -36][i], 6, 5, ['#a8c84a', '#d8683a', '#8aa84a', '#e0c04a', '#7a9a3a'][i]);
  // the broom (and what it turns into)
  if (!G.show) {
    const lv = G.s.items.broom; c.save(); c.translate(p.face * (19 - across * 5) - carry * 9, -26 - Math.abs(carry) * 2);
    c.rotate(p.face * (p.swing > 0 ? 2.5 - (p.swing / 0.34) * 2.6 : 0.35));
    if (lv < 2) { box(c, -2.2, -42, 4.4, 58, '#9a6c3e', 2); if (lv === 0) poly(c, [-6, -40, -12, -64, 12, -64, 6, -40], '#e0b84a', 1.5); else for (let i = 0; i < 5; i++) oval(c, -10 + i * 5, -50 - (i % 2) * 5, 5, 12, i % 2 ? '#e8e8f0' : '#cfd4e2'); }
    else if (lv < 4) { poly(c, [-5, -8, -5, -52, 0, -62, 5, -52, 5, -8], lv === 2 ? '#c89458' : '#dfe6f0', 1.5); box(c, -11, -10, 22, 5, '#8a5a2a', 2); box(c, -2.4, -6, 4.8, 16, '#5a3a20', 2); }
    else { box(c, -2.6, -46, 5.2, 62, '#ffcf3a', 2); oval(c, 0, -54, 11, 11, '#e0385a'); oval(c, -3, -57, 3.5, 3.5, '#ffb0c0'); }
    c.restore();
  }
  c.restore();
  if (p.swing > 0) { const k = 1 - p.swing / 0.34; c.strokeStyle = `rgba(255,255,255,${0.7 * (1 - k)})`; c.lineWidth = 9; c.beginPath(); c.ellipse(x, y - 26, 62, 46, 0, k * 5 - 1.6, k * 5 + 0.6); c.stroke(); }
  const q = G.quest; let hold = '';
  if (q?.kind === 'pie' && !q.done) hold = '🥧'; else if (q?.kind === 'chicken' && q.done) hold = '🐔'; else if (q?.full || G.bucket) hold = '🪣';
  if (hold) emoji(c, hold, x, y - PLAYER_H - 22 + Math.sin(t * 5) * 2, 30);
  if (G.s.items.umbrella && p.umb <= 0 && !hold && !G.show) emoji(c, '☂️', x - p.face * 24, y - 48, 24);
  if (p.stink >= 2) stinkLines(c, x, y - PLAYER_H - 4, p.stink, t);
}

function person(c: C, G: Game, n: Npc, t: number) {
  const town = G.place === 'town', l = town ? G.like(n.i) : G.happy() * 1.6 - 60, look = PEOPLE[n.i].look, kid = n.i === 14 || n.i === 15;
  const cheer = G.show && G.show.lastT > 0 && G.show.last !== 'Oops!' && G.show.last !== 'Missed!';
  const g = gait(n, n.x, n.y, t, kid ? 46 : 60);
  drawBlocky(c, n.x, n.y, kid ? 46 : 60, look, { look: n.face * 0.8, walk: g, back: g.back && n.arm <= 0, arms: n.arm > 0 ? 0.95 : cheer ? 0.5 + Math.abs(Math.sin(t * 9 + n.i)) * 0.5 : 0 });
  const top = n.y - (kid ? 52 : 68) - (look.hatKind === 'top' ? 12 : 0);
  if (n.sayT > 0) { return; }
  if (n.ask && !G.quest) { const b = Math.sin(t * 5 + n.i) * 3; c.fillStyle = '#ffd23a'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(n.x, top - 14 + b, 14, 0, TAU); c.fill(); c.stroke(); c.fillStyle = INK; c.font = `900 21px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', n.x, top - 13 + b); return; }
  if (Math.hypot(n.x - G.p.x, n.y - G.p.y) < 260) emoji(c, l < -60 ? '😡' : l < -12 ? '😠' : l < 30 ? '😐' : l < 70 ? '🙂' : '😍', n.x, top - 9, 19);
}

export function draw(c: C, G: Game, cam: Cam, W: number, H: number, t: number, bits: Bit[], words: Word[], me: Character) {
  const place = G.place, z = sizeOf(place), p = G.p;
  c.setTransform(1, 0, 0, 1, 0, 0); c.scale(c.canvas.width / W, c.canvas.height / H);
  c.fillStyle = place === 'snow' ? '#c8d6e4' : '#4f7f3c'; c.fillRect(0, 0, W, H);
  c.save(); c.scale(cam.s, cam.s); c.translate(-cam.x, -cam.y);
  const vw = W / cam.s, vh = H / cam.s;
  const sees = (x: number, y: number, r = 220) => x > cam.x - r && x < cam.x + vw + r && y > cam.y - 60 && y < cam.y + vh + r + 60;
  c.drawImage(ground(place), 0, 0, z.w, z.h);
  for (const s of G.splats) { c.globalAlpha = Math.min(1, s.life / 2) * 0.85; oval(c, s.x, s.y, 19, 9, s.c); oval(c, s.x - 17, s.y + 5, 6, 3.5, s.c); oval(c, s.x + 19, s.y - 4, 5, 3, s.c); oval(c, s.x + 9, s.y + 9, 4, 2.4, s.c); } c.globalAlpha = 1;
  for (const f of G.flies) if (!f.target && f.from !== 'fan') { const k = f.t / f.dur; c.strokeStyle = `rgba(210,40,40,${0.35 + k * 0.5})`; c.lineWidth = 3; c.beginPath(); c.ellipse(f.x, f.y, 34 - k * 12, 17 - k * 6, 0, 0, TAU); c.stroke(); oval(c, f.x, f.y, 6 + k * 12, 3 + k * 6, 'rgba(20,20,20,.28)'); }

  const list: { y: number; d: () => void }[] = [];
  const put = (y: number, x: number, d: () => void, r = 220) => { if (sees(x, y, r)) list.push({ y, d }); };
  for (const b of treeList(place)) put(b.y, b.x, () => tree(c, b, place), 130);
  if (place === 'town') {
    for (const s of SPOTS) put(s.y, s.x, () => {
      if (s.kind === 'castle') pic(c, 'kingcastle', s.x, s.y, 250, 330, 250, 30, (q) => { q.scale(1.36, 1.3); castle(q, 4, s.wall, s.roof); });
      else pic(c, `spot${s.id}`, s.x, s.y, s.w / 2 + 40, 210, s.w / 2 + 40, 26, (q) => cottage(q, s.w, s.d, s.wall, s.roof, { seed: s.x, sign: { shop: '👕', bakery: '🥖', office: '📜' }[s.kind as string], awning: s.kind === 'shop' ? '#2f8f8a' : s.kind === 'bakery' ? '#e07a4a' : undefined }));
      if (s.kind === 'home') { c.globalAlpha = 0.35; for (let i = 0; i < 3; i++) { const k = (t * 0.22 + i / 3 + s.x * 0.01) % 1; oval(c, s.x + s.w * 0.22 + 11 + Math.sin(k * 5) * 8, s.y - 66 - s.d - 30 - k * 60, 6 + k * 11, 5 + k * 9, '#fff'); } c.globalAlpha = 1; }
      if (G.town?.kind === 'fire' && HOMES[G.town.spot].id === s.id) for (let i = 0; i < 6 - G.town.n; i++) emoji(c, '🔥', s.x - 55 + i * 23, s.y - 70 - (i % 2) * 34 + Math.sin(t * 9 + i) * 5, 38 + Math.sin(t * 12 + i * 2) * 6);
    }, 300);
    put(FOUNTAIN.y + 40, FOUNTAIN.x, () => {
      const y = FOUNTAIN.y + 34; oval(c, FOUNTAIN.x, y + 6, 96, 34, 'rgba(30,30,30,.2)'); pic(c, 'fountain', FOUNTAIN.x, y, 100, 130, 100, 40, (q) => { oval(q, 0, 4, 88, 34, '#8f8a9a'); oval(q, 0, -8, 88, 34, '#b8b4c4'); oval(q, 0, -9, 76, 27, '#4fa8d8'); oval(q, -14, -13, 46, 13, '#7fd0f4'); box(q, -10, -74, 20, 66, '#a8a4b4', 4); oval(q, 0, -72, 36, 13, '#8f8a9a'); oval(q, 0, -76, 36, 13, '#c8c4d4'); oval(q, 0, -77, 28, 9, '#7fd0f4'); });
      c.fillStyle = 'rgba(190,235,255,.9)'; for (let i = 0; i < 16; i++) { const k = (t * 0.9 + i / 16) % 1, a = i * 2.4; c.beginPath(); c.arc(FOUNTAIN.x + Math.cos(a) * k * 52, y - 80 - Math.sin(k * Math.PI) * 32 + k * k * 66, 3, 0, TAU); c.fill(); }
    });
    put(STAGE.y - 40, STAGE.x, () => pic(c, 'stage', STAGE.x, STAGE.y, 150, 190, 150, 24, (q) => {
      const w = STAGE.w; oval(q, 0, 0, w / 2 + 14, 14, 'rgba(0,0,0,.22)'); box(q, -w / 2, -150, w, 80, '#a02f42'); for (let i = 0; i < 11; i++) box(q, -w / 2 + i * 20, -150, 9, 80, '#c23f54');
      box(q, -w / 2, -72, w, 56, '#c08a52'); for (let i = 0; i < 5; i++) box(q, -w / 2, -72 + i * 11, w, 1.6, '#96683a'); box(q, -w / 2, -18, w, 18, '#7a5230');
      for (const s of [-1, 1]) { box(q, s * (w / 2 + 2) - 6, -160, 12, 160, '#8a5c34', 3); oval(q, s * (w / 2 + 2), -164, 9, 9, '#ffcf3a'); } for (let i = 0; i < 9; i++) { q.fillStyle = i % 2 ? '#ffcf3a' : '#fff4d8'; q.beginPath(); q.arc(-w / 2 + 12 + i * 24.5, -150, 12.5, 0, Math.PI); q.fill(); }
      for (let i = 0; i < 8; i++) oval(q, -w / 2 + 14 + i * 27, -9, 4, 4, '#fff2a0');
    }));
    put(PIGS.y, PIGS.x, () => {
      for (let i = 0; i < 4; i++) { const a = t * 0.25 + i * 1.7, x = PIGS.x + Math.sin(a * 1.3 + i) * 100, y = PIGS.y - 78 + Math.cos(a + i * 2) * 44, f = Math.cos(a * 1.3 + i) > 0 ? 1 : -1; c.save(); c.translate(x, y); c.scale(f, 1); oval(c, 0, 0, 24, 7, 'rgba(0,0,0,.2)'); for (const k of [-13, -5, 7, 14]) box(c, k - 3, -9, 6, 9, '#e08a9a', 2); oval(c, 0, -19, 24, 16, '#f5a8b8'); oval(c, 20, -23, 13, 12, '#f8b8c6'); oval(c, 31, -21, 6, 5, '#e88a9e'); oval(c, 22, -27, 2, 2.4, INK); poly(c, [10, -32, 16, -40, 20, -31], '#e88a9e'); c.restore(); }
      const l = PIGS.x - PIGS.w / 2, tp = PIGS.y - PIGS.d; c.fillStyle = '#b07c48'; for (let x = l; x <= l + PIGS.w; x += 30) { c.fillRect(x - 4, tp - 26, 8, 28); c.fillRect(x - 4, PIGS.y - 28, 8, 30); } for (const y of [tp - 20, tp - 8, PIGS.y - 22, PIGS.y - 10]) box(c, l, y, PIGS.w, 5, '#c89458'); for (const x of [l, l + PIGS.w]) { box(c, x - 3, tp - 18, 6, PIGS.d, '#c89458'); }
      box(c, PIGS.x - 46, PIGS.y - 50, 92, 24, '#f6e3b8', 5); c.fillStyle = INK; c.font = `800 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PIGS EAT IT', PIGS.x, PIGS.y - 37);
    });
    const q = G.quest;
    if (q) {
      if (q.kind === 'water') put(q.y - 8, q.x, () => { box(c, q.x - 42, q.y - 30, 84, 44, '#8a5f3a', 8); for (let i = 0; i < 6; i++) { const x = q.x - 28 + (i % 3) * 28, y = q.y - 12 + Math.floor(i / 3) * 18, g = 6 + q.n * 9; box(c, x - 1.5, y - g, 3, g, '#4f9a3a'); oval(c, x, y - g, 4 + q.n * 2.4, 4 + q.n * 2.4, q.n ? ['#ff7aa8', '#ffd23a', '#a880ff'][i % 3] : '#b8a040'); } });
      if (q.kind === 'fix') put(q.y, q.x, () => { for (let i = 0; i < 5; i++) { c.save(); c.translate(q.x - 40 + i * 20, q.y); c.rotate(i >= 1 + q.hits ? [0.4, -0.5, 0.6, -0.35, 0.5][i] : 0); box(c, -5, -34, 10, 36, '#e8d8b8', 2); poly(c, [-5, -34, 0, -41, 5, -34], '#f4e8d0'); c.restore(); } if (!q.done) { const w = 110, y = q.y - 74; box(c, q.x - w / 2 - 4, y - 4, w + 8, 22, INK, 9); box(c, q.x - w / 2, y, w, 14, '#d8604a', 6); box(c, q.x - w * 0.17, y, w * 0.34, 14, '#6cc84a'); box(c, q.x - w / 2 + q.pos * w - 3, y - 6, 6, 26, '#fff', 3); } });
      for (const b of q.bushes) put(b.y, b.x, () => { oval(c, b.x, b.y, 30, 9, 'rgba(0,0,0,.2)'); for (const [x, y, r] of [[-17, -14, 17], [17, -14, 17], [0, -23, 20]]) oval(c, b.x + x, b.y + y, r, r * 0.9, b.open ? '#7a9a5a' : '#3f9a48'); if (!b.open) for (let i = 0; i < 3; i++) { c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + i * 2); emoji(c, '✨', b.x - 16 + i * 16, b.y - 30 - (i % 2) * 11, 16); c.globalAlpha = 1; } });
    }
    const k = G.chicken;
    if (k && q && !q.done) put(k.y, k.x, () => { const b = Math.abs(Math.sin(t * 14)) * 5; oval(c, k.x, k.y, 14, 5, 'rgba(0,0,0,.2)'); c.save(); c.translate(k.x, k.y - b); c.scale(k.face, 1); box(c, -4, -7, 2.5, 8, '#e8a030'); box(c, 3, -7, 2.5, 8, '#e8a030'); oval(c, 0, -17, 15, 12, '#fffaf0'); oval(c, -13, -23, 7, 8, '#f0e6d8'); oval(c, 11, -29, 8, 9, '#fffaf0'); oval(c, 9, -39, 4, 4, '#e0382a'); oval(c, 14, -38, 3.4, 3.4, '#e0382a'); poly(c, [18, -30, 26, -27, 18, -25], '#f0a030'); oval(c, 14, -31, 1.8, 2, INK); c.restore(); });
  } else {
    const k = G.k!, plots = plotsOf(place as KId);
    plots.forEach((q, i) => {
      const b = BUILDS[q.kind], lv = k.b[i];
      if (!lv) { put(q.y - 60, q.x, () => { c.setLineDash([10, 8]); c.strokeStyle = 'rgba(90,60,30,.65)'; c.lineWidth = 3; c.fillStyle = 'rgba(160,120,70,.3)'; c.beginPath(); c.roundRect(q.x - b.w / 2, q.y - b.d, b.w, b.d, 10); c.fill(); c.stroke(); c.setLineDash([]); emoji(c, b.icon, q.x, q.y - b.d / 2, 34); }); return; }
      put(q.y, q.x, () => {
        pic(c, `${place}${q.kind}${lv}`, q.x, q.y, 190, 290, 190, 26, (d) => building(d, q.kind, lv, place as KId));
        if (q.kind === 'fair' && lv >= 2) { c.save(); c.translate(q.x, q.y - 92 - lv * 4); const R = 34 + lv * 7; c.strokeStyle = '#8a5ad0'; c.lineWidth = 5; c.beginPath(); c.moveTo(-26, 92 + lv * 4); c.lineTo(0, 0); c.lineTo(26, 92 + lv * 4); c.stroke(); c.strokeStyle = '#ffcf3a'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke(); c.lineWidth = 2; for (let j = 0; j < 8; j++) { const a = t * 0.5 + (j * TAU) / 8; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * R, Math.sin(a) * R); c.stroke(); box(c, Math.cos(a) * R - 7, Math.sin(a) * R, 14, 12, ['#ff5f7a', '#5ac8fa', '#ffd23a', '#7ad05a'][j % 4], 4); } c.restore(); }
        if (k.dirty[i]) { for (let j = 0; j < 5; j++) { const x = q.x - b.w * 0.32 + (j * b.w * 0.64) / 4, y = q.y - 40 - (j % 2) * 26; oval(c, x, y, 19, 15, '#8aa84a'); oval(c, x + 4, y + 14, 5, 13, '#8aa84a'); oval(c, x - 5, y - 4, 6, 4, '#b8d07a'); } emoji(c, '🧽', q.x, q.y - 130 + Math.sin(t * 4) * 5, 34); }
        const lx = q.x + (q.kind === 'castle' ? [0, 74, 110, 130, 150, 160][lv] : b.w / 2); c.fillStyle = 'rgba(40,26,20,.8)'; c.beginPath(); c.roundRect(lx - 26, q.y - 10, 34, 18, 9); c.fill(); c.fillStyle = lv >= 5 ? '#ffd23a' : '#fff'; c.font = `800 12px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lv >= 5 ? 'MAX' : `Lv ${lv}`, lx - 9, q.y - 0.5);
      }, 260);
    });
    if (k.b[0] < 3) { const x = plots[0].x + 190, y = plots[0].y + 20; put(y, x, () => { oval(c, x, y, 28, 8, 'rgba(0,0,0,.2)'); box(c, x - 24, y - 26, 48, 26, '#9a6434', 4); box(c, x - 24, y - 36, 48, 14, '#b87a42', 6); box(c, x - 26, y - 25, 52, 4, '#ffcf3a'); box(c, x - 5, y - 28, 10, 11, '#ffcf3a', 2); const n = Math.floor(k.bank); if (n >= 5) { for (let i = 0; i < Math.min(7, 1 + n / 12); i++) emoji(c, '🪙', x - 16 + (i % 4) * 11, y - 40 - Math.floor(i / 4) * 9, 17); c.font = `900 16px ${FONT}`; c.lineWidth = 4; c.strokeStyle = INK; c.strokeText(`${n}`, x, y - 66); c.fillStyle = '#ffe066'; c.fillText(`${n}`, x, y - 66); } }); }
    const a = G.asker; if (a) put(a.y, a.x, () => { oval(c, a.x, a.y, 18, 6, 'rgba(0,0,0,.22)'); drawBlocky(c, a.x, a.y, 58, { skin: '#e0a878', hair: '#5a3618', shirt: '#d8a03a', pants: '#5a4a3a' }, {}); emoji(c, ASKS[a.i].who, a.x, a.y - 84 + Math.sin(t * 4) * 3, 30); emoji(c, '❗', a.x + 24, a.y - 92, 22); });
  }
  for (const d of G.drops) put(d.y - 6, d.x, () => { if (d.life < 3 && Math.sin(t * 18) > 0.3) return; oval(c, d.x, d.y, 11, 4, 'rgba(0,0,0,.2)'); if (d.kind === 'food') moldy(c, d.e, d.x, d.y - 11, 28, 0.3); else emoji(c, d.e, d.x, d.y - 12 + Math.sin(t * 5 + d.x) * 3, 24); });
  for (const n of G.npcs) put(n.y, n.x, () => person(c, G, n, t));
  for (const f of G.foes) put(f.y, f.x, () => drawFoe(c, f, t));
  put(p.y, p.x, () => hero(c, G, p.x, p.y - (G.show ? 26 : 0), t, me));
  list.sort((a, b) => a.y - b.y); for (const o of list) o.d();

  for (const f of G.flies) {
    const k = Math.min(1, f.t / f.dur), x = f.sx + (f.x - f.sx) * k, up = f.from === 'me' || f.from === 'tower' ? 30 : 120, y = f.sy + (f.y - f.sy) * k - Math.sin(k * Math.PI) * up - 12;
    if (f.from === 'fan') emoji(c, f.e, x, y, 26); else if (f.from === 'tower') { c.save(); c.translate(x, y); c.rotate(Math.atan2(f.y - f.sy, f.x - f.sx)); box(c, -15, -1.5, 28, 3, '#7a5230'); poly(c, [12, -5, 21, 0, 12, 5], '#dfe6f0'); c.restore(); } else moldy(c, f.e, x, y, f.owner && 'kind' in f.owner && f.owner.kind === 'king' ? 54 : 46, f.t * 7);
  }
  for (const b of bits) { c.globalAlpha = Math.max(0, b.life / b.max); oval(c, b.x, b.y, b.r, b.r, b.c); } c.globalAlpha = 1;
  for (const n of G.npcs) if (n.sayT > 0 && sees(n.x, n.y, 100)) bubble(c, n.x, n.y - 72, n.say);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const w of words) { c.globalAlpha = Math.min(1, (1.3 - w.t) * 2.5); c.font = `900 20px ${FONT}, "Noto Color Emoji"`; c.lineWidth = 5; c.strokeStyle = 'rgba(40,24,24,.85)'; c.lineJoin = 'round'; c.strokeText(w.s, w.x, w.y - w.t * 42); c.fillStyle = w.c; c.fillText(w.s, w.x, w.y - w.t * 42); } c.globalAlpha = 1;
  // the arrow to where you need to go
  const g = G.show ? null : G.guide();
  if (g) {
    const sx = (g.x - cam.x) * cam.s, sy = (g.y - 60 - cam.y) * cam.s;
    if (sx < 30 || sx > W - 30 || sy < 60 || sy > H - 40) { const a = Math.atan2(g.y - p.y, g.x - p.x), r = 74 + Math.sin(t * 6) * 5; c.save(); c.translate(p.x + Math.cos(a) * r, p.y - 30 + Math.sin(a) * r); c.rotate(a); poly(c, [-10, -12, 16, 0, -10, 12, -4, 0], '#ffd23a', 3); c.restore(); }
    else if (!G.foes.length) { const y = g.y - (g === G.asker ? 128 : 108) + Math.sin(t * 6) * 6; const tall = place !== 'town' || g === spot('office') || HOMES.includes(g as never) ? -60 : 0; if (!(g as Npc).ask) poly(c, [g.x - 13, y + tall - 12, g.x + 13, y + tall - 12, g.x, y + tall + 8], '#ffd23a', 3); }
  }
  c.restore();
}
export const lookNow = () => myJumper();
