// Draws Shifter's world on one canvas: sky, hills, blocks, plants, water, animals, sparkles and the dark.
import { nameTag, type Other } from '../../net/together';
import { drawJumper, myJumper } from '../boing-up/jumper';
import { ANIMALS, HUMAN, type Animal } from './animals';
import { drawAnimal, type Pose } from './draw';
import type { Fx, Sim } from './sim';
import { ARENA, BRICK, CLOUD, CRACK, DIRT, GATE, H, ICE, isSolid, LEAF, SAND, SEA, SNOW, STONE, STORM, T, W, WOOD, AIR, biomeAt, type Biome, type Decor } from './world';

type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const CH = 16; // blocks per chunk side
const RES = 1.5;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; color: string; g: number }
interface Ring { x: number; y: number; r: number; t: number; color: string }
interface Label { x: number; y: number; text: string; t: number; color: string }

const SKY: Record<Biome, [string, string]> = {
  ice: ['#7fb2e6', '#e6f4ff'], sea: ['#4aa6ec', '#c9f0ff'], beach: ['#4fb0f0', '#fff0d0'], meadow: ['#58b4f4', '#dcf6ff'], jungle: ['#4aa8b8', '#d8f4d0'], savanna: ['#f0a860', '#ffeebc'], mountain: ['#6a92d8', '#e4ecfa'], castle: ['#3a2658', '#c06a98'],
};
const HILL: Record<Biome, [string, string]> = { ice: ['#b4d2ee', '#d4e8f8'], sea: ['#8accf0', '#a4dcf4'], beach: ['#a4d8c8', '#c4e4b8'], meadow: ['#9ad8a4', '#7cc684'], jungle: ['#6ab08a', '#4c9470'], savanna: ['#e4b478', '#d09c5c'], mountain: ['#a8b8dc', '#8c9ec8'], castle: ['#5a3a74', '#472c60'] };
const TOP: Record<Biome, [string, string]> = { ice: ['#f4faff', '#d4e6f6'], sea: ['#f0dca4', '#dcc484'], beach: ['#f8e6b0', '#e8cc88'], meadow: ['#6ed452', '#48a83a'], jungle: ['#3fae58', '#26803f'], savanna: ['#e0c050', '#b89234'], mountain: ['#8cb878', '#648e58'], castle: ['#8a6aa4', '#66487e'] };
const mix = (a: string, b: string, k: number) => { const p = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16); return `rgb(${[1, 3, 5].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k)).join(',')})`; };

/** What friends see of you: animal, place, facing, step, moving, on the ground, in water. */
export interface Seen { id: string; x: number; y: number; f: number; s: number; m: number; g: number; w: number }

export function createRenderer(canvas: HTMLCanvasElement, sim: Sim, quality: () => boolean) {
  let friends: Other<Seen>[] = [];
  const ctx = canvas.getContext('2d')!;
  const { world, player: p } = sim;
  const cam = { x: p.x, y: p.y - 80, z: 1, shake: 0 };
  const bits: Bit[] = [], rings: Ring[] = [], labels: Label[] = [];
  const chunks = new Map<number, HTMLCanvasElement>();
  const dirty = new Set<number>();
  let cw = 1, ch = 1, scale = 1, dpr = 1;
  let me = myJumper();
  const lightCv = document.createElement('canvas');
  const light = lightCv.getContext('2d')!;
  // nearby biomes blend, so the sky never jumps
  const sky = { a: '#58b4f4', b: '#dcf6ff', h1: '#9ad8a4', h2: '#7cc684' };

  const decorBy = new Map<number, Decor[]>();
  for (const d of world.decor) { const k = Math.floor(d.x / CH); if (!decorBy.has(k)) decorBy.set(k, []); decorBy.get(k)!.push(d); }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    cw = Math.max(1, Math.round(canvas.clientWidth * dpr)); ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    canvas.width = cw; canvas.height = ch;
  }

  // ---------- blocks ----------
  const at = sim.tile;
  const same = (x: number, y: number) => isSolid(at(x, y));
  function baseColor(t: number, x: number, y: number): string {
    const b = biomeAt(x), deep = clamp((y - world.top[clamp(x, 0, W - 1)]) / 45, 0, 1);
    if (t === DIRT) return mix(b === 'savanna' ? '#c08a4e' : b === 'jungle' ? '#86603c' : b === 'castle' ? '#6a4a6c' : '#a87444', '#5a3c2c', deep);
    if (t === SAND) return mix('#ecd498', '#b89a68', clamp(deep * 2, 0, 1));
    if (t === STONE) return b === 'mountain' && y < 57 ? mix('#98a0b4', '#6c748c', clamp((y - 20) / 40, 0, 1)) : mix('#868c9c', '#484c60', deep);
    if (t === SNOW) return '#eef4fc';
    if (t === ICE) return '#b4def4';
    if (t === WOOD) return biomeAt(x) === 'sea' ? '#7e5836' : '#8a5e38';
    if (t === BRICK) return '#5c4474';
    if (t === GATE) return '#8a7030';
    if (t === CRACK) return b === 'ice' ? '#94cce8' : '#aca49a';
    return '#888';
  }
  function drawTile(c: C, x: number, y: number) {
    const t = at(x, y), X = x * T, Y = y * T;
    if (t === AIR) return;
    if (t === CLOUD) {
      c.fillStyle = '#ffffff'; const l = at(x - 1, y) !== CLOUD, r = at(x + 1, y) !== CLOUD;
      c.beginPath(); c.ellipse(X + 16, Y + 12, l || r ? 16 : 21, 12, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(X + 9 + hash(x, y) * 14, Y + 8 - hash(y, x) * 3, 10, 0, TAU); c.fill();
      c.fillStyle = 'rgba(150,185,230,.4)'; c.beginPath(); c.ellipse(X + 16, Y + 20, 14, 5, 0, 0, TAU); c.fill(); return;
    }
    if (t === LEAF) {
      const b = biomeAt(x);
      if (b === 'mountain' || b === 'castle') { c.fillStyle = b === 'castle' ? '#8a6ab0' : '#8088a0'; c.beginPath(); c.roundRect(X - 0.5, Y, T + 1, 12, at(x - 1, y) === t && at(x + 1, y) === t ? 0 : 5); c.fill(); c.fillStyle = b === 'castle' ? '#b48ad8' : '#eef4fc'; c.fillRect(X - 0.5, Y, T + 1, 4); return; }
      for (let i = 0; i < 4; i++) { c.fillStyle = ['#2e8c48', '#3fa858', '#56c06a', '#3a9c50'][i]; c.beginPath(); c.arc(X + 4 + i * 8, Y + 9 + hash(x + i, y) * 6, 9 + hash(i, x) * 4, 0, TAU); c.fill(); }
      c.fillStyle = 'rgba(190,255,170,.4)'; c.fillRect(X, Y + 1, T, 2.5); return;
    }
    const u = same(x, y - 1), d = same(x, y + 1), l = same(x - 1, y), r = same(x + 1, y);
    const R = t === BRICK || t === GATE || t === WOOD ? 2 : 11;
    const col = baseColor(t, x, y);
    c.fillStyle = col;
    c.beginPath(); c.roundRect(X - (l ? 0.6 : 0), Y - (u ? 0.6 : 0), T + (l ? 0.6 : 0) + (r ? 0.6 : 0), T + (u ? 0.6 : 0) + (d ? 0.6 : 0), [!u && !l ? R : 0, !u && !r ? R : 0, !d && !r ? R : 0, !d && !l ? R : 0]); c.fill();
    const h = hash(x, y);
    if (t === DIRT || t === SAND || t === STONE) {
      if (h < 0.5) { c.fillStyle = 'rgba(255,255,255,.09)'; c.beginPath(); c.ellipse(X + 8 + h * 32, Y + 10 + hash(y, x) * 14, 3.5 + h * 5, 2.6 + h * 3, h * 3, 0, TAU); c.fill(); }
      if (h > 0.4) { c.fillStyle = 'rgba(30,14,30,.12)'; c.beginPath(); c.ellipse(X + 6 + hash(y, x + 3) * 20, Y + 8 + h * 16, 3 + h * 4, 2.4 + h * 2, h * 2, 0, TAU); c.fill(); }
    }
    if (t === STONE && h > 0.72) { c.strokeStyle = 'rgba(20,16,40,.2)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(X + 6, Y + 10 + h * 6); c.lineTo(X + 15, Y + 15); c.lineTo(X + 26, Y + 9); c.stroke(); }
    if (t === BRICK) { c.fillStyle = 'rgba(20,8,36,.32)'; c.fillRect(X, Y + 15, T, 2); c.fillRect(X, Y + 31, T, 1.5); c.fillRect(X + (y % 2 ? 8 : 22), Y, 2, 15); c.fillRect(X + (y % 2 ? 24 : 6), Y + 16, 2, 15); c.fillStyle = 'rgba(255,220,255,.08)'; c.fillRect(X, Y, T, 3); }
    if (t === WOOD) { c.fillStyle = 'rgba(40,18,8,.25)'; if (biomeAt(x) === 'sea') { c.fillRect(X, Y + 9, T, 2); c.fillRect(X, Y + 21, T, 2); } else for (let i = 0; i < 3; i++) c.fillRect(X + 4 + i * 10 + h * 4, Y, 2, T); }
    if (t === ICE) { c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(X + 4 + h * 8, Y + 26); c.lineTo(X + 18 + h * 8, Y + 6); c.lineTo(X + 22 + h * 8, Y + 6); c.lineTo(X + 9 + h * 8, Y + 26); c.fill(); }
    if (t === GATE) { c.fillStyle = '#3a2c14'; for (let i = 0; i < 3; i++) c.fillRect(X + 4 + i * 10, Y, 4, T); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(X + 16, Y + 16, 4, 0, TAU); c.fill(); }
    if (t === CRACK) { c.strokeStyle = biomeAt(x) === 'ice' ? '#ffffff' : '#4a4048'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(X + 3, Y + 6 + h * 8); c.lineTo(X + 13, Y + 14); c.lineTo(X + 11, Y + 27); c.moveTo(X + 13, Y + 14); c.lineTo(X + 28, Y + 7 + h * 6); c.moveTo(X + 20, Y + 11); c.lineTo(X + 25, Y + 25); c.stroke(); }
    // the top: grass, sand, snow
    if (!u && (t === DIRT || t === SAND || t === SNOW || (t === STONE && y <= world.top[x] + 1) || t === ICE)) {
      const wet = world.water[(y - 1) * W + x] === 1;
      let [g1, g2] = TOP[biomeAt(x)];
      if (wet || t === SAND) [g1, g2] = ['#f4e2ac', '#d8be80'];
      if (t === SNOW || t === ICE) [g1, g2] = ['#ffffff', '#d8e8f6'];
      const surface = y <= world.top[x] + 1 || y < 30;
      if (surface) {
        c.fillStyle = g2; c.beginPath(); c.roundRect(X - (l ? 1 : 0), Y, T + (l ? 1 : 0) + (r ? 1 : 0), 12, [l ? 0 : R, r ? 0 : R, 5, 5]); c.fill();
        if (!wet && t === DIRT) { c.beginPath(); for (let i = 0; i < 4; i++) { const gx = X + 1 + i * 8; c.moveTo(gx, Y + 9); c.lineTo(gx + 4, Y + 16 + hash(x + i, y) * 5); c.lineTo(gx + 8, Y + 9); } c.fill(); }
        c.fillStyle = g1; c.beginPath(); c.roundRect(X - (l ? 1 : 0), Y, T + (l ? 1 : 0) + (r ? 1 : 0), 7, [l ? 0 : R, r ? 0 : R, 3, 3]); c.fill();
        if (!wet && t === DIRT) { c.strokeStyle = g1; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < 4; i++) { const gx = X + 3 + i * 8; c.moveTo(gx, Y + 2); c.lineTo(gx - 2 + hash(i, x) * 5, Y - 3 - hash(x, i) * 4); } c.stroke(); }
      } else { c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(X, Y, T, 3); }
    } else if (!u) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(X + (l ? 0 : 4), Y, T - (l ? 0 : 4) - (r ? 0 : 4), 3); }
  }
  /** The dark wall you see behind caves and dug tunnels. */
  function backWall(x: number, y: number): string | null {
    if (x >= ARENA.x0 && x <= ARENA.x1 && y >= ARENA.y0 && y <= ARENA.y1) return '#2e2042';
    if (x === ARENA.door && y > 51) return '#241834';
    if (x >= 213 && x <= 218 && y > 31 && y < world.top[x]) return '#4a2e1a';
    if (x >= 82 && x <= 96 && y >= world.top[x] - 9 && y < world.top[x]) return null;
    if (x >= 312 && x <= 320 && y < world.top[x] && y > world.top[x] - 6) return '#4c4a58';
    if (y < world.top[x] + (world.water[y * W + x] ? 1 : 0)) return x >= 330 && x < 388 && y > 50 ? '#3c3e54' : null;
    if (y < 60 && x < 32) return null;
    return biomeAt(x) === 'meadow' || biomeAt(x) === 'jungle' ? '#4a3428' : '#33303f';
  }
  function chunk(cx: number, cy: number): HTMLCanvasElement {
    const k = cy * 1000 + cx;
    let cv = chunks.get(k);
    if (cv && !dirty.has(k)) { chunks.delete(k); chunks.set(k, cv); return cv; }
    if (!cv) {
      if (chunks.size > 46) { const old = chunks.keys().next().value as number; cv = chunks.get(old)!; chunks.delete(old); } else { cv = document.createElement('canvas'); cv.width = cv.height = CH * T * RES + 12; }
    }
    dirty.delete(k); chunks.set(k, cv);
    const c = cv.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(RES, 0, 0, RES, 6 - cx * CH * T * RES, 6 - cy * CH * T * RES);
    for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) { if (y >= H || x < 0 || x >= W) { c.fillStyle = '#2a2634'; c.fillRect(x * T - 0.5, y * T - 0.5, T + 1, T + 1); } continue; }
      const b = isSolid(at(x, y)) && !isSolid(at(x, y - 1)) && y <= world.top[x] + 1 ? null : backWall(x, y);
      if (b) {
        c.fillStyle = b; c.fillRect(x * T - 0.6, y * T - 0.6, T + 1.2, T + 1.2);
        if (b === '#2e2042') { c.fillStyle = 'rgba(255,200,255,.05)'; c.fillRect(x * T + (y % 2 ? 0 : 16), y * T, 30, 14); }
        else if (hash(x, y) > 0.6) { c.fillStyle = 'rgba(255,240,230,.05)'; c.beginPath(); c.arc(x * T + 16, y * T + 14, 5 + hash(y, x) * 6, 0, TAU); c.fill(); }
      }
    }
    for (let y = cy * CH; y < (cy + 1) * CH; y++) for (let x = cx * CH; x < (cx + 1) * CH; x++) if (x >= 0 && y >= 0 && x < W && y < H) drawTile(c, x, y);
    return cv;
  }
  function tileChanged(x: number, y: number) { for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) dirty.add(Math.floor((y + dy) / CH) * 1000 + Math.floor((x + dx) / CH)); }

  // ---------- plants ----------
  const circles = (c: C, col: string, list: number[]) => { c.fillStyle = col; for (let i = 0; i < list.length; i += 3) { c.beginPath(); c.arc(list[i], list[i + 1], list[i + 2], 0, TAU); c.fill(); } };
  function drawDecor(c: C, d: Decor, t: number) {
    const x = d.x * T, y = d.y * T;
    c.save(); c.translate(x, y + 3); c.scale(d.s, d.s);
    const w = Math.sin(t * 1.4 + d.x) * 0.02, v = d.v;
    const trunk = (h: number, wd: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(-wd, 0); c.quadraticCurveTo(-wd * 0.5, -h * 0.4, -wd * 0.5, -h); c.lineTo(wd * 0.5, -h); c.quadraticCurveTo(wd * 0.5, -h * 0.4, wd, 0); c.fill(); };
    switch (d.k) {
      case 'tree': { trunk(66, 9, '#7a5030'); c.rotate(w); const pink = v > 0.86; circles(c, pink ? '#e07aa8' : '#2f8c44', [-24, -74, 24, 24, -72, 24, 0, -98, 30]); circles(c, pink ? '#f49cc4' : '#46aa56', [-20, -84, 19, 18, -86, 20, 2, -106, 21]); circles(c, pink ? '#ffc4de' : '#74cc70', [-8, -108, 10, -24, -90, 7, 20, -94, 8]); if (!pink && v > 0.6) circles(c, '#ff5a4a', [-20, -70, 4, 12, -78, 4, 28, -64, 4]); break; }
      case 'jungletree': { trunk(120, 12, '#6a4a30'); c.strokeStyle = '#4c9a50'; c.lineWidth = 3; for (const s of [-26, 20]) { c.beginPath(); c.moveTo(s, -120); c.quadraticCurveTo(s + 6 + w * 200, -90, s + w * 300, -56 - v * 20); c.stroke(); } c.rotate(w); circles(c, '#1f6e40', [-34, -122, 28, 32, -120, 30, 0, -146, 36]); circles(c, '#2f8c50', [-28, -134, 22, 26, -136, 24, -2, -156, 25]); circles(c, '#54b468', [-12, -160, 10, 26, -146, 9]); break; }
      case 'bigtree': { c.rotate(w * 0.3); circles(c, '#1f6e40', [-150, -880, 80, 150, -880, 84, -70, -950, 100, 70, -950, 104, 0, -880, 90]); circles(c, '#2f8c50', [-140, -910, 60, 140, -915, 64, -40, -990, 74, 70, -990, 66]); circles(c, '#54b468', [-60, -1010, 30, 90, -1010, 26, -160, -930, 24, 150, -940, 26]); break; }
      case 'acacia': { c.strokeStyle = '#7a5436'; c.lineCap = 'round'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-4, -40, 6, -70); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(0, -44); c.lineTo(-34, -82); c.moveTo(6, -66); c.lineTo(38, -90); c.stroke(); c.rotate(w); c.fillStyle = '#7c9a3c'; c.beginPath(); c.ellipse(-30, -90, 40, 13, 0, 0, TAU); c.ellipse(28, -98, 48, 15, 0, 0, TAU); c.fill(); c.fillStyle = '#a4bc54'; c.beginPath(); c.ellipse(-32, -95, 28, 6, 0, 0, TAU); c.ellipse(26, -104, 34, 7, 0, 0, TAU); c.fill(); break; }
      case 'pine': { trunk(24, 6, '#5a4030'); c.rotate(w); for (let i = 0; i < 3; i++) { c.fillStyle = ['#2c6a56', '#36806a', '#44967c'][i]; c.beginPath(); c.moveTo(-28 + i * 6, -18 - i * 24); c.lineTo(0, -62 - i * 24); c.lineTo(28 - i * 6, -18 - i * 24); c.fill(); } c.fillStyle = '#f4faff'; c.beginPath(); c.moveTo(-8, -92); c.lineTo(0, -110); c.lineTo(8, -92); c.lineTo(3, -95); c.lineTo(-2, -90); c.fill(); break; }
      case 'palm': { c.strokeStyle = '#a87c4c'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(4, -50, 22, -88); c.stroke(); c.translate(22, -90); c.rotate(w * 2); for (let i = 0; i < 6; i++) { const an = -Math.PI * 0.96 + i * 0.78; c.strokeStyle = i % 2 ? '#3a9c50' : '#54b862'; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(an) * 30, Math.sin(an) * 26 - 8, Math.cos(an) * 48, Math.sin(an) * 26 + 16); c.stroke(); } circles(c, '#6a4428', [-3, 5, 5, 6, 6, 5]); break; }
      case 'bush': c.rotate(w); circles(c, '#378c44', [-14, -10, 13, 13, -10, 13, 0, -17, 15]); circles(c, '#5cb85c', [-8, -18, 8, 10, -17, 7]); break;
      case 'fern': c.strokeStyle = v > 0.5 ? '#3a9c56' : '#54b46a'; c.lineWidth = 3.4; c.lineCap = 'round'; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(i * 5, -20, i * 10 + w * 160, -16 - (3 - Math.abs(i)) * 5); c.stroke(); } break;
      case 'drygrass': c.strokeStyle = v > 0.5 ? '#caa038' : '#e4c45c'; c.lineWidth = 2.6; c.lineCap = 'round'; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 2.4, 0); c.quadraticCurveTo(i * 3, -12, i * 5 + w * 240, -18 - (i * i * 7) % 10); c.stroke(); } break;
      case 'flower': { const col = ['#ff6a8a', '#ffd23f', '#ffffff', '#b08aff', '#ff9a4a'][Math.floor(v * 4.99)]; c.strokeStyle = '#3f9a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(1, -7, w * 120, -13); c.stroke(); c.translate(w * 120, -15); c.fillStyle = col; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(Math.cos(i * 1.257) * 4, Math.sin(i * 1.257) * 4, 3.2, 0, TAU); c.fill(); } circles(c, '#ffe88a', [0, 0, 2.6]); break; }
      case 'mushroom': c.fillStyle = '#f4e6d0'; c.beginPath(); c.roundRect(-4, -13, 8, 13, 3); c.fill(); c.fillStyle = v > 0.5 ? '#e0544a' : '#8a6ae0'; c.beginPath(); c.ellipse(0, -13, 14, 10, 0, Math.PI, TAU); c.fill(); circles(c, '#ffffff', [-6, -17, 2.2, 3, -19, 2.6, 8, -15, 1.7]); break;
      case 'rock': c.fillStyle = '#7e8698'; c.beginPath(); c.moveTo(-22, 0); c.quadraticCurveTo(-22, -20, -6, -23); c.quadraticCurveTo(18, -24, 23, 0); c.fill(); c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.ellipse(-5, -17, 9, 4, -0.2, 0, TAU); c.fill(); break;
      case 'weed': c.lineCap = 'round'; for (let i = -1; i <= 1; i++) { c.strokeStyle = ['#2f8c6a', '#3fae74', '#58c88a'][i + 1]; c.lineWidth = 6; const s = (k: number) => Math.sin(t * 1.5 + d.x + k + i) * 7; c.beginPath(); c.moveTo(i * 9, 0); c.bezierCurveTo(i * 9 + s(0), -20, i * 9 - s(1), -42, i * 10 + s(2), -60 - v * 30 + i * 9); c.stroke(); } break;
      case 'coral': { const col = ['#ff7a8a', '#ffa04a', '#e07ae0', '#ffd45a', '#6ad8d0'][Math.floor(v * 4.99)]; c.strokeStyle = col; c.fillStyle = col; c.lineCap = 'round'; if (v * 10 % 1 > 0.5) { c.lineWidth = 7; for (const [a, b, e, f] of [[0, 0, 0, -34], [0, -14, -15, -30], [0, -18, 14, -36], [-9, -24, -10, -40], [10, -28, 20, -44]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(e, f); c.stroke(); } } else { c.beginPath(); c.ellipse(0, -9, 23, 18, 0, Math.PI, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-9 + i * 9, -13, 4, 0.4, 3); c.stroke(); } } break; }
      case 'shell': circles(c, '#ffd0dc', [0, -4, 6]); c.strokeStyle = '#e08aa4'; c.lineWidth = 1.2; for (const s of [-3, 0, 3]) { c.beginPath(); c.moveTo(0, 1); c.lineTo(s, -9); c.stroke(); } break;
      case 'mast': c.strokeStyle = '#6a4628'; c.lineWidth = 10; c.beginPath(); c.moveTo(0, 0); c.lineTo(-26, -150); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(-58, -104); c.lineTo(28, -118); c.stroke(); c.fillStyle = 'rgba(226,220,196,.75)'; c.beginPath(); c.moveTo(-52, -102); c.quadraticCurveTo(-30, -70 + w * 200, -40, -42); c.lineTo(-6, -58); c.quadraticCurveTo(10, -84, 22, -114); c.fill(); break;
      case 'xmark': c.strokeStyle = '#e0443c'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-12, -4); c.lineTo(12, -16); c.moveTo(-12, -16); c.lineTo(12, -4); c.stroke(); break;
      case 'home': {
        c.fillStyle = '#e8c89a'; c.beginPath(); c.roundRect(-58, -72, 116, 72, 6); c.fill(); c.fillStyle = 'rgba(90,50,20,.18)'; for (let i = 0; i < 4; i++) c.fillRect(-58, -58 + i * 16, 116, 2);
        c.fillStyle = '#7a4ae0'; c.beginPath(); c.moveTo(-74, -68); c.quadraticCurveTo(-20, -90, 4, -146); c.quadraticCurveTo(24, -92, 74, -68); c.fill(); c.fillStyle = '#9a70f4'; c.beginPath(); c.moveTo(-54, -76); c.quadraticCurveTo(-14, -96, 2, -132); c.quadraticCurveTo(0, -96, -20, -74); c.fill();
        circles(c, '#ffe66a', [22, -92, 4, -24, -84, 3, 44, -78, 3]); c.fillStyle = '#8a5630'; c.beginPath(); c.roundRect(-16, -44, 32, 44, [16, 16, 0, 0]); c.fill(); circles(c, '#ffd23f', [9, -20, 3]); c.fillStyle = '#ffe9a0'; c.beginPath(); c.arc(40, -40, 10, 0, TAU); c.arc(-40, -40, 10, 0, TAU); c.fill(); c.strokeStyle = '#8a5630'; c.lineWidth = 3; for (const s of [40, -40]) { c.beginPath(); c.arc(s, -40, 10, 0, TAU); c.moveTo(s - 10, -40); c.lineTo(s + 10, -40); c.moveTo(s, -50); c.lineTo(s, -30); c.stroke(); }
        break;
      }
      case 'sign': { c.fillStyle = '#7a5030'; c.fillRect(-3, -34, 6, 34); c.fillStyle = '#c89458'; c.beginPath(); c.roundRect(-24, -56, 48, 26, 5); c.fill(); c.strokeStyle = '#7a5030'; c.lineWidth = 2.4; c.stroke(); c.font = '17px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#4a2a10'; c.fillText(['🪄', '🐭', '🐝', '🦏', '🦇'][v] ?? '⭐', 0, -37); break; }
    }
    c.restore();
  }

  // ---------- animals ----------
  function put(c: C, a: Animal, b: { x: number; y: number; face: number }, pose: Pose, angle: number, k = 1, alpha = 1, stepUp = 0) {
    c.save();
    c.globalAlpha *= alpha;
    c.translate(b.x, b.y + stepUp); c.scale(b.face < 0 ? -k : k, k);
    if (angle) { c.translate(0, -a.h * 0.5); c.rotate(angle); c.translate(0, a.h * 0.5); }
    drawAnimal(c, a, pose);
    c.restore();
  }
  /** Friends in the same world, as whatever animal they are right now. */
  function drawFriends(c: C, t: number) {
    for (const o of friends) {
      const v = o.view!, a = ANIMALS.find((x) => x.id === v.id), moving = v.m > 0.5;
      if (a) put(c, a, { x: v.x, y: v.y, face: v.f }, { step: v.s, t, moving, ground: v.g > 0.5, flying: v.g < 0.5 && v.w < 0.5, wet: v.w > 0.5, act: 0, puffed: false, tucked: false }, 0, 1, 0.85);
      else { c.save(); c.globalAlpha *= 0.85; c.translate(v.x, v.y); drawJumper(c, o.char, 52, { facing: v.f < 0 ? -1 : 1, arms: v.g > 0.5 ? 0 : 0.6, squash: moving && v.g > 0.5 ? Math.abs(Math.sin(v.s / 9)) * 0.22 : 0, t }); c.restore(); }
      nameTag(c, o, v.x, v.y - (a?.h ?? 52) - 14, 12);
    }
  }
  function drawPlayer(c: C, t: number) {
    const a = p.form, moving = Math.abs(p.vx) > 14 || ((p.wet || p.flying) && Math.abs(p.vy) > 40);
    const blink = p.safe > 0 && p.hurtT <= 0 && p.dashT <= 0 && Math.sin(t * 34) > 0.35 ? 0.45 : 1;
    const alpha = (p.hideT > 0 ? 0.32 + Math.sin(t * 6) * 0.07 : 1) * blink;
    if (p.speedT > 0 || p.dashT > 0) for (let i = 3; i > 0; i--) { c.save(); c.globalAlpha = 0.13 * (4 - i); c.translate(-p.vx * 0.022 * i, -p.vy * 0.022 * i); body(1); c.restore(); }
    body(alpha);
    function body(al: number) {
      if (a === HUMAN) {
        c.save(); c.globalAlpha *= al; c.translate(p.x, p.y + p.stepUp);
        const air = !p.ground && !p.wet;
        if (moving && p.ground) c.rotate(Math.sin(p.step / 9) * 0.05);
        if (p.wet) c.rotate(p.face * clamp(Math.abs(p.vx) / 200, 0, 0.6));
        drawJumper(c, me, 52 + (moving && p.ground ? Math.abs(Math.sin(p.step / 9)) * 1.5 : 0), { facing: p.face, arms: air ? 0.6 : 0, squash: moving && p.ground ? Math.abs(Math.sin(p.step / 9)) * 0.22 : 0, t });
        // the magic wand
        c.scale(p.face, 1); c.translate(17, -19); c.rotate(0.5 - (p.act > 0 ? p.act * 4 : 0) + Math.sin(t * 2) * 0.05);
        c.strokeStyle = '#3a2050'; c.lineWidth = 4.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -19); c.stroke(); c.strokeStyle = '#a070f0'; c.lineWidth = 2.4; c.stroke();
        star(c, 0, -23, 7 + Math.sin(t * 5) * 0.8, '#ffe14a', '#a86a10'); c.restore();
        return;
      }
      const pose: Pose = { step: p.step, t, moving, ground: p.ground || p.climbing, flying: p.flying, wet: p.wet, act: p.act, puffed: p.shieldT > 0, tucked: p.shieldT > 0 && a.id === 'turtle' };
      const up = p.climbing && p.vy < -10 ? -0.9 : 0;
      const flop = a.dry > 0 && !p.wet && p.ground ? Math.sin(t * 13) * 0.16 : 0;
      put(c, a, p, pose, up || p.angle * 1 + flop || 0, 1, al, p.stepUp);
    }
    if (p.shieldT > 0) { const r = Math.max(p.w, p.h) * 0.72 + 8; c.save(); c.globalAlpha = p.shieldT < 1 ? 0.3 + Math.sin(t * 20) * 0.2 : 0.6; const g = c.createRadialGradient(p.x, p.y - p.h / 2, r * 0.5, p.x, p.y - p.h / 2, r); g.addColorStop(0, 'rgba(160,230,255,0)'); g.addColorStop(1, 'rgba(160,230,255,.75)'); c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y - p.h / 2, r, 0, TAU); c.fill(); c.strokeStyle = '#e8fbff'; c.lineWidth = 2; c.stroke(); c.restore(); }
  }
  function star(c: C, x: number, y: number, r: number, fill: string, line?: string) {
    c.beginPath(); for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; c.lineTo(x + Math.cos(an) * q, y + Math.sin(an) * q); } c.closePath(); c.fillStyle = fill; c.fill(); if (line) { c.strokeStyle = line; c.lineWidth = 1.4; c.stroke(); }
  }
  function gem(c: C, x: number, y: number, r: number, t: number, hue: number) {
    c.save(); c.translate(x, y + Math.sin(t * 2.2 + x) * 4);
    const g = c.createRadialGradient(0, 0, 2, 0, 0, r * 2.8); g.addColorStop(0, `hsla(${hue},100%,80%,.65)`); g.addColorStop(1, `hsla(${hue},100%,70%,0)`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.8, 0, TAU); c.fill();
    c.scale(0.82 + Math.abs(Math.cos(t * 1.3)) * 0.18, 1);
    const P = [[-r * 0.55, -r * 0.75], [r * 0.55, -r * 0.75], [r, -r * 0.15], [0, r * 1.1], [-r, -r * 0.15]];
    c.beginPath(); for (const [a, b] of P) c.lineTo(a, b); c.closePath(); c.fillStyle = `hsl(${hue},85%,60%)`; c.fill(); c.lineWidth = 2; c.strokeStyle = `hsl(${hue},60%,28%)`; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.moveTo(-r * 0.55, -r * 0.75); c.lineTo(-r * 0.35, -r * 0.15); c.lineTo(-r, -r * 0.15); c.fill(); c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.moveTo(-r * 0.35, -r * 0.15); c.lineTo(r * 0.35, -r * 0.15); c.lineTo(0, r * 1.1); c.fill(); c.restore();
  }
  function snack(c: C, x: number, y: number, k: string, t: number) {
    c.save(); c.translate(x, y + Math.sin(t * 2.4 + x) * 2.5); c.lineWidth = 1.5; c.lineJoin = 'round';
    if (k === 'heart') { c.fillStyle = '#ff5a78'; c.strokeStyle = '#8a1a34'; c.beginPath(); c.moveTo(0, 9); c.bezierCurveTo(-15, -2, -9, -13, 0, -5); c.bezierCurveTo(9, -13, 15, -2, 0, 9); c.fill(); c.stroke(); }
    else if (k === 'shrimp') { c.strokeStyle = '#a8442a'; c.lineWidth = 7.5; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 6, 2.4, 6.4); c.stroke(); c.strokeStyle = '#ff9a78'; c.lineWidth = 5; c.stroke(); }
    else if (k === 'banana') { c.strokeStyle = '#8a6410'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.arc(0, -7, 10, 0.5, 2.5); c.stroke(); c.strokeStyle = '#ffe14a'; c.lineWidth = 5.4; c.stroke(); }
    else if (k === 'melon') { c.fillStyle = '#3f9a4a'; c.beginPath(); c.arc(0, -4, 11, 0, Math.PI); c.fill(); c.fillStyle = '#ff5a64'; c.beginPath(); c.arc(0, -4, 8, 0, Math.PI); c.fill(); c.fillStyle = '#3a1a1a'; for (const s of [-4, 0, 4]) c.fillRect(s - 0.7, -1, 1.5, 2.6); }
    else if (k === 'star') star(c, 0, 0, 9, '#fff0a0', '#c89a2a');
    else if (k === 'mushroom') { c.fillStyle = '#d8f8ff'; c.fillRect(-2.5, -3, 5, 10); c.fillStyle = '#4ae0e0'; c.beginPath(); c.arc(0, -2, 9, Math.PI, TAU); c.fill(); }
    else { circles(c, '#8a1a3a', [-4.500, 2, 5.8, 4.500, 2, 5.8, 0, -4, 5.8]); circles(c, '#ff4a6a', [-4.500, 2, 4.5, 4.500, 2, 4.5, 0, -4, 4.5]); circles(c, 'rgba(255,255,255,.7)', [-6, 0.5, 1.3, 3, 0.5, 1.3, -1.5, -5.5, 1.3]); }
    c.restore();
  }
  function bubble(c: C, x: number, y: number, text: string) {
    c.font = '800 13px ui-rounded, system-ui, sans-serif'; const w = c.measureText(text).width + 18;
    c.fillStyle = 'rgba(255,255,255,.94)'; c.beginPath(); c.roundRect(x - w / 2, y - 24, w, 24, 11); c.fill(); c.beginPath(); c.moveTo(x - 5, y - 1); c.lineTo(x, y + 6); c.lineTo(x + 5, y - 1); c.fill();
    c.fillStyle = '#3a2458'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y - 11.5); c.textBaseline = 'alphabetic';
  }

  // ---------- effects ----------
  function effect(f: Fx) {
    if (f.k === 'puff') { const n = quality() ? f.n : Math.ceil(f.n / 2); for (let i = 0; i < n && bits.length < 420; i++) { const an = Math.random() * TAU, v = f.v * (0.3 + Math.random() * 0.8), life = 0.35 + Math.random() * 0.5; bits.push({ x: f.x, y: f.y, vx: Math.cos(an) * v, vy: Math.sin(an) * v - (f.up ?? 0), life, max: life, r: 2.5 + Math.random() * 4.5, color: f.color, g: f.up ? 700 : 60 }); } }
    else if (f.k === 'ring') rings.push({ x: f.x, y: f.y, r: f.r, t: 0, color: f.color });
    else if (f.k === 'text') labels.push({ x: f.x, y: f.y, text: f.text, t: 0, color: f.color });
    else if (f.k === 'shake') cam.shake = Math.max(cam.shake, f.n);
    else if (f.k === 'tile') tileChanged(f.x, f.y);
  }

  let hints = false;
  let vx0 = 0, vy0 = 0, vw = 1, vh = 1;
  function frame(dt: number, t: number) {
    if (canvas.clientWidth && Math.abs(canvas.clientWidth * dpr - cw) > 1) resize();
    // small animals get a closer look, giants a wider one
    const size = Math.max(p.w, p.h);
    const zoom = sim.inArena() ? 0.86 : size < 24 ? 1.3 : size < 45 ? 1.12 : size < 70 ? 1 : size < 100 ? 0.92 : 0.8;
    cam.z += (zoom - cam.z) * Math.min(1, dt * 3);
    scale = Math.max(ch / 720, cw / 1500, Math.min(cw / 620, ch / 480)) * cam.z;
    vw = cw / scale; vh = ch / scale;
    sim.state.view.w = vw; sim.state.view.h = vh;
    const look = clamp(p.vx * 0.32, -150, 150), tx = p.x + look, ty = p.y - p.h / 2 - (p.ground ? vh * 0.09 : 0) + clamp(p.vy * 0.12, -60, 90);
    const far = Math.hypot(tx - cam.x, ty - cam.y) > 1400;
    cam.x += (tx - cam.x) * (far ? 1 : Math.min(1, dt * 4.5)); cam.y += (ty - cam.y) * (far ? 1 : Math.min(1, dt * 5));
    cam.x = clamp(cam.x, vw / 2, W * T - vw / 2); cam.y = clamp(cam.y, vh / 2 - 40, H * T - vh / 2);
    cam.shake = Math.max(0, cam.shake - dt * 26);
    vx0 = cam.x - vw / 2 + (Math.random() - 0.5) * cam.shake; vy0 = cam.y - vh / 2 + (Math.random() - 0.5) * cam.shake;
    const c = ctx, pretty = quality();

    // ---------- sky and hills ----------
    const b = biomeAt(clamp(Math.floor(cam.x / T), 0, W - 1)), k = Math.min(1, dt * 1.6);
    sky.a = blend(sky.a, SKY[b][0], k); sky.b = blend(sky.b, SKY[b][1], k); sky.h1 = blend(sky.h1, HILL[b][0], k); sky.h2 = blend(sky.h2, HILL[b][1], k);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const high = clamp(1 - cam.y / (30 * T), 0, 1);
    const g = c.createLinearGradient(0, 0, 0, ch); g.addColorStop(0, blend(sky.a, '#2a3a8a', high * 0.6)); g.addColorStop(1, blend(sky.b, '#7ab0f0', high * 0.6)); c.fillStyle = g; c.fillRect(0, 0, cw, ch);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    if (vy0 < 62 * T) {
      circles(c, 'rgba(255,250,210,.35)', [vw * 0.78, vh * 0.2, 62]); circles(c, '#fff8d8', [vw * 0.78, vh * 0.2, 40]);
      for (let i = 0; i < 9; i++) { const s = 0.5 + hash(i, 3) * 0.8, X = ((((i * 330 - vx0 * 0.12 * s + t * 7 * s) % (vw + 500)) + vw + 500) % (vw + 500)) - 250, Y = 60 + hash(i, 9) * vh * 0.42 - (vy0 - 45 * T) * 0.12; c.fillStyle = `rgba(255,255,255,${0.42 + s * 0.25})`; c.beginPath(); c.ellipse(X, Y, 70 * s, 20 * s, 0, 0, TAU); c.ellipse(X - 26 * s, Y - 13 * s, 30 * s, 22 * s, 0, 0, TAU); c.ellipse(X + 20 * s, Y - 18 * s, 34 * s, 26 * s, 0, 0, TAU); c.fill(); }
      for (const [col, par, amp, base] of [[sky.h1, 0.22, 90, 0.1], [sky.h2, 0.42, 60, 0.2]] as const) {
        const horizon = (57 * T - vy0) * par + vh * (0.52 + base - par * 0.35);
        c.fillStyle = col; c.beginPath(); c.moveTo(0, vh);
        for (let X = 0; X <= vw + 24; X += 24) { const wx = X + vx0 * par; c.lineTo(X, horizon - (Math.sin(wx * 0.0042) * 0.5 + Math.sin(wx * 0.0113 + 2) * 0.3 + Math.abs(Math.sin(wx * 0.0027 + 1)) * (b === 'mountain' ? 1.6 : 0.4)) * amp); }
        c.lineTo(vw + 24, vh); c.fill();
      }
    }
    c.setTransform(scale, 0, 0, scale, -vx0 * scale, -vy0 * scale);

    const X0 = Math.max(0, Math.floor(vx0 / T) - 1), X1 = Math.min(W - 1, Math.floor((vx0 + vw) / T) + 1), Y0 = Math.max(0, Math.floor(vy0 / T) - 1), Y1 = Math.min(H - 1, Math.floor((vy0 + vh) / T) + 1);
    // ---------- water, behind ----------
    const wp = new Path2D(); let anyWater = false; const tops: [number, number][] = [];
    for (let y = Y0; y <= Y1; y++) { let s = -1; for (let x = X0; x <= X1 + 1; x++) { const w = x <= X1 && world.water[y * W + x] === 1; if (w && s < 0) s = x; if (!w && s >= 0) { wp.rect(s * T - 1, y * T, (x - s) * T + 2, T + 1); anyWater = true; s = -1; } if (w && y > 0 && !world.water[(y - 1) * W + x] && at(x, y - 1) === AIR) tops.push([x, y]); } }
    let wg: CanvasGradient | null = null;
    if (anyWater) { wg = c.createLinearGradient(0, SEA * T, 0, 122 * T); wg.addColorStop(0, '#3cb0dc'); wg.addColorStop(0.16, '#1f86c4'); wg.addColorStop(0.45, '#14508e'); wg.addColorStop(1, '#071a3c'); c.fillStyle = wg; c.fill(wp); }

    // ---------- blocks ----------
    const chunksDraw = () => { for (let cy = Math.floor(Y0 / CH); cy <= Math.floor(Y1 / CH); cy++) for (let cx = Math.floor(X0 / CH); cx <= Math.floor(X1 / CH); cx++) c.drawImage(chunk(cx, cy), 6, 6, CH * T * RES, CH * T * RES, cx * CH * T, cy * CH * T, CH * T + 0.4, CH * T + 0.4); };
    const seen = (x: number, y: number, m: number) => x > vx0 - m && x < vx0 + vw + m && y > vy0 - m && y < vy0 + vh + m;
    for (let k2 = Math.floor((X0 - 6) / CH); k2 <= Math.floor((X1 + 6) / CH); k2++) for (const d of decorBy.get(k2) ?? []) if (d.k === 'bigtree' ? seen(d.x * T, d.y * T - 900, 700) || seen(d.x * T, d.y * T, 200) : seen(d.x * T, d.y * T - 40, 190)) drawDecor(c, d, t);
    chunksDraw();
    world.camps.forEach((q, i) => { if (seen(q.x, q.y, 90)) fire(c, q.x, q.y, t, i === sim.save.camp); });

    // ---------- things ----------
    for (const s of sim.snacks) if (s.back <= 0 && seen(s.x, s.y, 20)) snack(c, s.x, s.y, s.k, t);
    world.gems.forEach((q, i) => { if (sim.save.gems.includes(q.id) || !seen(q.x, q.y, 60)) return; if (q.ghost && p.sonarT <= 0) return; gem(c, q.x, q.y, 14, t, (i * 360) / 12 + 180); });
    const near = hints && p.form === HUMAN ? sim.nearWild() : null;
    for (const w of sim.wild) if (seen(w.x, w.y, 140)) {
      put(c, w.art, w, { step: w.step, t: t + w.hx, moving: Math.abs(w.vx) > 8, ground: w.ground, flying: w.med === 'air' && !w.ground, wet: w.med === 'water' }, 0, 1);
      if (w === near) bubble(c, w.x, w.y - w.h - 16 - Math.sin(t * 4) * 2, `Be me!  ${w.art.name}`);
    }
    if (sim.boss.on || (sim.boss.state !== 'beaten' && seen(sim.boss.x, sim.boss.y, 200))) {
      const q = sim.boss;
      if (q.state === 'change' || !q.on) mixo(c, q.x, q.y, t);
      else {
        const aura = c.createRadialGradient(q.x, q.y - q.h / 2, 10, q.x, q.y - q.h / 2, q.w); aura.addColorStop(0, 'rgba(255,80,200,.4)'); aura.addColorStop(1, 'rgba(255,80,200,0)'); c.fillStyle = aura; c.beginPath(); c.arc(q.x, q.y - q.h / 2, q.w, 0, TAU); c.fill();
        const air = q.art.fly && !q.ground; if (q.flash > 0) c.filter = 'brightness(2)';
        put(c, q.art, q, { step: q.step / 1.35, t, moving: Math.abs(q.vx) > 14, ground: q.ground, flying: !!air, wet: false, angry: true, act: q.state === 'ready' ? 0.2 : q.state === 'fire' ? 0.3 : 0, sleepy: q.stun > 0 }, q.state === 'swoop' ? clamp(q.vy / 700, -0.6, 0.6) : 0, 1.35);
        c.filter = 'none'; if (q.stun > 0) dizzy(c, q.x, q.y - q.h - 14, t);
        if (q.state === 'ready') { c.fillStyle = '#ff4a5a'; c.font = '900 34px system-ui'; c.textAlign = 'center'; c.fillText('!', q.x, q.y - q.h - 14); }
      }
    }
    for (const h of sim.hunters) if (seen(h.x, h.y, 160)) {
      if (h.flash > 0 && pretty) c.filter = 'brightness(1.9)';
      put(c, h.art, h, { step: h.step, t: t + 3, moving: Math.abs(h.vx) + Math.abs(h.vy) > 14, ground: h.ground, flying: h.med === 'air', wet: h.med === 'water', angry: h.out === 'no', act: h.rest > 0.85 ? 0.25 : 0, sleepy: h.stun > 0 || h.out === 'ko' }, h.angle, 1, h.out === 'no' ? 1 : clamp(h.gone, 0, 1));
      c.filter = 'none';
      if (h.out === 'no') { if (h.stun > 0) dizzy(c, h.x, h.y - h.h - 12, t); for (let i = 0; i < h.max; i++) { c.fillStyle = i < h.hp ? '#ff5a6a' : 'rgba(0,0,0,.35)'; c.beginPath(); c.roundRect(h.x - h.max * 6 + i * 12 + 1, h.y - h.h - 16, 10, 5, 2.5); c.fill(); } }
    }
    drawFriends(c, t);
    drawPlayer(c, t);
    for (const s of sim.shots) shot(c, s.x, s.y, s.r, s.color, s.kind, Math.atan2(s.vy, s.vx), t);
    for (let i = bits.length - 1; i >= 0; i--) { const q = bits[i]; q.life -= dt; if (q.life <= 0) { bits.splice(i, 1); continue; } q.vy += q.g * dt; q.vx *= 1 - dt * 1.6; q.x += q.vx * dt; q.y += q.vy * dt; c.globalAlpha = clamp((q.life / q.max) * 1.4, 0, 1); c.fillStyle = q.color; c.beginPath(); c.arc(q.x, q.y, q.r * (0.4 + (q.life / q.max) * 0.6), 0, TAU); c.fill(); }
    c.globalAlpha = 1;
    for (let i = rings.length - 1; i >= 0; i--) { const q = rings[i]; q.t += dt * 2.2; if (q.t >= 1) { rings.splice(i, 1); continue; } c.globalAlpha = (1 - q.t) * 0.85; c.strokeStyle = q.color; c.lineWidth = 9 * (1 - q.t) + 1; c.beginPath(); c.arc(q.x, q.y, q.r * (1 - Math.pow(1 - q.t, 3)), 0, TAU); c.stroke(); }
    c.globalAlpha = 1;

    // ---------- water, in front ----------
    if (anyWater) {
      c.fillStyle = 'rgba(40,150,210,.2)'; c.fill(wp);
      if (pretty && vy0 < 84 * T && vx0 < 130 * T) { c.save(); c.clip(wp); for (let i = 0; i < 8; i++) { const X = Math.floor(vx0 / 260) * 260 + i * 260 + Math.sin(t * 0.3 + i) * 30; const rg = c.createLinearGradient(0, SEA * T, 0, 84 * T); rg.addColorStop(0, 'rgba(210,250,255,.17)'); rg.addColorStop(1, 'rgba(210,250,255,0)'); c.fillStyle = rg; c.beginPath(); c.moveTo(X, SEA * T); c.lineTo(X + 70, SEA * T); c.lineTo(X - 90, 84 * T); c.lineTo(X - 230, 84 * T); c.fill(); } c.restore(); }
      for (let i = 0; i < 22; i++) { const X = Math.floor(vx0 / 90) * 90 + i * 90 + Math.sin(t + i) * 8, Y = vy0 + vh - ((t * 34 + hash(i, Math.floor(vx0 / 90)) * 900 + i * 131) % (vh + 40)); if (X < W * T && sim.wetAt(X, Y) && sim.wetAt(X, Y - 12)) { c.strokeStyle = 'rgba(220,248,255,.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(X, Y, 2.5 + (i % 3) * 1.6, 0, TAU); c.stroke(); } }
      c.fillStyle = 'rgba(236,252,255,.85)'; for (const [x, y] of tops) { c.beginPath(); c.moveTo(x * T - 0.5, y * T + 5); for (let q = 0; q <= T; q += 8) c.lineTo(x * T + q, y * T - 1 + Math.sin(t * 2.4 + (x * T + q) * 0.045) * 2.6); c.lineTo(x * T + T + 0.5, y * T + 5); for (let q = T; q >= 0; q -= 8) c.lineTo(x * T + q, y * T + 4 + Math.sin(t * 2.4 + (x * T + q) * 0.045) * 2.6); c.fill(); }
    }
    // ---------- the storm ----------
    if (vy0 < (STORM.y1 + 6) * T) {
      for (let i = 0; i < 46; i++) { const X = Math.floor(vx0 / 120) * 120 + i * 120 + Math.sin(t * 0.5 + i) * 26, Y = (STORM.y0 + 2 + hash(i, 5) * 2.4) * T + Math.sin(t + i * 2) * 10; if (X > vx0 + vw + 150) break; c.fillStyle = i % 2 ? 'rgba(66,70,110,.72)' : 'rgba(92,96,140,.72)'; c.beginPath(); c.ellipse(X, Y, 118, 48, 0, 0, TAU); c.fill(); }
      if ((t * 0.7) % 1 < 0.09) { const X = vx0 + hash(Math.floor(t * 0.7), 2) * vw; c.strokeStyle = '#fff8b0'; c.lineWidth = 4; c.beginPath(); c.moveTo(X, 11 * T); c.lineTo(X + 16, 13 * T); c.lineTo(X - 8, 13.6 * T); c.lineTo(X + 14, 16.5 * T); c.stroke(); }
    }
    darkness(c, t);
    if (p.sonarT > 0) finder(c, t);
    for (let i = labels.length - 1; i >= 0; i--) { const q = labels[i]; q.t += dt; if (q.t > 1.5) { labels.splice(i, 1); continue; } c.globalAlpha = clamp((1.5 - q.t) * 2, 0, 1); c.font = '900 17px ui-rounded, system-ui, sans-serif'; c.textAlign = 'center'; c.lineWidth = 4.5; c.strokeStyle = 'rgba(30,14,50,.85)'; c.lineJoin = 'round'; c.strokeText(q.text, q.x, q.y - q.t * 34); c.fillStyle = q.color; c.fillText(q.text, q.x, q.y - q.t * 34); }
    c.globalAlpha = 1;
  }
  function blend(a: string, b: string, k: number) { return a === b ? a : hexed(mix(hexed(a), hexed(b), k)); }
  function hexed(s: string) { if (s[0] === '#') return s; const m = s.match(/\d+/g)!; return '#' + m.slice(0, 3).map((v) => (+v).toString(16).padStart(2, '0')).join(''); }
  function dizzy(c: C, x: number, y: number, t: number) { for (let i = 0; i < 3; i++) star(c, x + Math.cos(t * 5 + i * 2.1) * 18, y + Math.sin(t * 5 + i * 2.1) * 5, 5, '#ffe14a', '#a86a10'); }
  function mixo(c: C, x: number, y: number, t: number) {
    c.save(); c.translate(x, y); c.scale(-1.25, 1.25);
    drawJumper(c, { skin: '#c8b0e8', hair: 'spiky', hairColor: '#e0408a', shirt: 'suit', shirtColor: '#3a1a4a', pants: 'pants', pantsColor: '#241030', shoes: '#120818', hat: 'top', hatColor: '#3a1a4a', necklace: 'bowtie', cape: 'long', capeColor: '#e0408a', glasses: 'none', bg: '#000' }, 56, { facing: 1, t, arms: 0.3 });
    c.strokeStyle = '#ff6ad0'; c.lineWidth = 3; c.beginPath(); c.moveTo(18, -20); c.lineTo(28, -42); c.stroke(); star(c, 29, -45, 7, '#ff6ad0', '#5a1040'); c.restore();
  }
  function shot(c: C, x: number, y: number, r: number, color: string, kind: string, an: number, t: number) {
    c.save(); c.translate(x, y);
    if (kind.startsWith('human')) star(c, 0, 0, r + 3 + Math.sin(t * 30) * 1.5, color, '#c88a10');
    else if (kind.startsWith('monkey')) { c.rotate(t * 14); snack(c, 0, 0, 'banana', 0); }
    else if (kind.startsWith('bee')) { c.scale(0.7, 0.7); if (Math.cos(an) < 0) c.scale(-1, 1); drawAnimal(c, sim.player.form.id === 'bee' ? sim.player.form : HUMAN, { step: 0, t, moving: true, ground: false, flying: true, wet: false }); }
    else {
      c.rotate(an); const g = c.createRadialGradient(0, 0, 1, 0, 0, r * 2.1); g.addColorStop(0, color); g.addColorStop(1, 'rgba(255,255,255,0)'); c.globalAlpha = 0.6; c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.1, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.fillStyle = color; c.beginPath(); c.moveTo(r, 0); c.quadraticCurveTo(0, -r * 1.2, -r * 2.4, 0); c.quadraticCurveTo(0, r * 1.2, r, 0); c.fill(); circles(c, 'rgba(255,255,255,.8)', [r * 0.1, -r * 0.1, r * 0.4]);
      if (kind.startsWith('chameleon') || kind.startsWith('frog')) { c.rotate(-an); c.strokeStyle = color; c.lineWidth = 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(p.x - x + p.face * p.w * 0.4, p.y - p.h * 0.6 - y); c.stroke(); }
    }
    c.restore();
  }
  function fire(c: C, x: number, y: number, t: number, lit: boolean) {
    c.save(); c.translate(x, y);
    c.strokeStyle = '#6a4428'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(-15, -2); c.lineTo(13, -8); c.moveTo(15, -2); c.lineTo(-13, -8); c.stroke();
    if (lit) { const g = c.createRadialGradient(0, -18, 4, 0, -18, 74); g.addColorStop(0, 'rgba(255,190,80,.5)'); g.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, -18, 74, 0, TAU); c.fill(); }
    for (const [col, s] of [['#ff7a2a', 1], ['#ffc23a', 0.66], ['#fff4b0', 0.34]] as const) { const h = (lit ? 38 : 15) * s + Math.sin(t * 11 + s * 9) * 3; c.fillStyle = col; c.beginPath(); c.moveTo(-12 * s, -6); c.quadraticCurveTo(-13 * s, -h * 0.6, Math.sin(t * 8) * 4 * s, -h - 6); c.quadraticCurveTo(13 * s, -h * 0.6, 12 * s, -6); c.fill(); }
    c.restore();
  }
  let darkNow = 0;
  function darkness(c: C, t: number) {
    const px = p.x / T, py = p.y / T;
    const inDark = world.dark.some(([a, b, d, e]) => px >= a && px <= d && py >= b && py <= e);
    const seesDark = p.form.eyes || p.sonarT > 0;
    const want = inDark ? (seesDark ? 0.24 : 0.9) : 0;
    darkNow += (want - darkNow) * 0.06;
    if (darkNow < 0.02) return;
    const q = 6; const lw = Math.ceil(cw / q), lh = Math.ceil(ch / q);
    if (lightCv.width !== lw || lightCv.height !== lh) { lightCv.width = lw; lightCv.height = lh; }
    light.globalCompositeOperation = 'source-over'; light.clearRect(0, 0, lw, lh); light.fillStyle = `rgba(6,4,22,${darkNow})`; light.fillRect(0, 0, lw, lh); light.globalCompositeOperation = 'destination-out';
    const glow = (x: number, y: number, r: number, a = 1) => { const X = ((x - vx0) * scale) / q, Y = ((y - vy0) * scale) / q, R = (r * scale) / q; if (X < -R || Y < -R || X > lw + R || Y > lh + R) return; const g = light.createRadialGradient(X, Y, R * 0.15, X, Y, R); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); light.fillStyle = g; light.fillRect(X - R, Y - R, R * 2, R * 2); };
    glow(p.x, p.y - p.h / 2, 175 + Math.sin(t * 3) * 5); for (const s of sim.snacks) if (s.k === 'mushroom') glow(s.x, s.y, 95, 0.8); for (const g of world.gems) if (!g.ghost && !sim.save.gems.includes(g.id)) glow(g.x, g.y, 100, 0.9); for (const s of sim.shots) glow(s.x, s.y, 90, 0.9);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(lightCv, 0, 0, cw, ch); c.restore();
  }
  /** Sonar and super noses: arrows to the nearest gems and snacks. */
  function finder(c: C, t: number) {
    const list = world.gems.filter((q) => !sim.save.gems.includes(q.id)).map((q) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((a, b) => a.d - b.d).slice(0, 2);
    for (const { q, d } of list) { const an = Math.atan2(q.y - (p.y - p.h / 2), q.x - p.x), R = Math.min(d - 30, 95 + Math.sin(t * 6) * 6 + Math.max(p.w, p.h) * 0.4); if (R < 40) continue; c.save(); c.translate(p.x + Math.cos(an) * R, p.y - p.h / 2 + Math.sin(an) * R); c.rotate(an); c.fillStyle = '#8af0ff'; c.strokeStyle = '#0a4a6a'; c.lineWidth = 2; c.beginPath(); c.moveTo(15, 0); c.lineTo(-8, -10); c.lineTo(-3, 0); c.lineTo(-8, 10); c.closePath(); c.fill(); c.stroke(); c.restore(); }
  }

  resize();
  addEventListener('resize', resize);
  return { frame, effect, friends: (list: Other<Seen>[]) => { friends = list; }, hints: (on: boolean) => { hints = on; }, cam, onScreen: (x: number, y: number) => ({ x: ((x - vx0) * scale) / dpr, y: ((y - vy0) * scale) / dpr }), newLook: () => { me = myJumper(); }, stop: () => removeEventListener('resize', resize), view: () => ({ w: canvas.clientWidth, h: canvas.clientHeight }) };
}
