// Mine's drawing: block textures (painted in code), the block worlds in 16 × 16 × 16 pieces near you (with soft
// shadows in the corners, and darker the deeper you dig, with a lamp on your head), everyone as their own My
// Character holding what they hold, the lobby's portals, the shrinking border, arrows and effects, the room you
// go to when you're out, and its TV, which shows the round still going.
import * as THREE from 'three';
import type { Character } from '../../hub/character';
import { animate, bakeRig, buildPerson, healthBar, nameTag, stout, type Rig } from '../zombie-invasion/models';
import { ARENA, B, BLOCKS, CHUNK, HP_MAX } from './data';
import { LOBBY, ORE_STAND, PAD, PADS, RING, ROOM, ROOM_PROPS, World, type RayHit } from './world';
import { HELD } from './sim';
import { buildRoom, canvasTex, drawComputer, heldModel, portalTexture, signSprite, soda, chips, type RoomProps } from './models';

// ---------- block textures ----------
const TILE = 16, COLS = 8, ROWS = 4;
const T = {
  grassTop: 0, grassSide: 1, dirt: 2, stone: 3, bedrock: 4, coal: 5, copper: 6, iron: 7, gold: 8, ruby: 9, diamond: 10,
  logSide: 11, logTop: 12, leaves: 13, planks: 14, glass: 15, obsidian: 16, tntSide: 17, tntTop: 18, bricks: 19, sand: 20,
  carpet: 21, wallpaper: 22, frame: 23, quartz: 24, lamp: 25, cobble: 26, gravel: 27,
};
/** Each block's [top, bottom, side] picture. */
const FACES: [number, number, number][] = [];
const f3 = (b: number, top: number, bottom = top, side = top) => { FACES[b] = [top, bottom, side]; };
f3(B.grass, T.grassTop, T.dirt, T.grassSide); f3(B.dirt, T.dirt); f3(B.stone, T.stone); f3(B.bedrock, T.bedrock);
f3(B.coal, T.coal); f3(B.copper, T.copper); f3(B.iron, T.iron); f3(B.gold, T.gold); f3(B.ruby, T.ruby); f3(B.diamond, T.diamond);
f3(B.log, T.logTop, T.logTop, T.logSide); f3(B.leaves, T.leaves); f3(B.planks, T.planks); f3(B.glass, T.glass); f3(B.obsidian, T.obsidian);
f3(B.tnt, T.tntTop, T.tntTop, T.tntSide); f3(B.bricks, T.bricks); f3(B.sand, T.sand); f3(B.carpet, T.carpet); f3(B.wallpaper, T.wallpaper);
f3(B.frame, T.frame); f3(B.quartz, T.quartz); f3(B.lamp, T.lamp); f3(B.cobble, T.cobble); f3(B.gravel, T.gravel);

function makeAtlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = TILE * COLS; cv.height = TILE * ROWS;
  const c = cv.getContext('2d')!;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const hex = (h: string, k: number) => {
    const n = parseInt(h.slice(1), 16);
    const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const tile = (i: number, draw: (px: (x: number, y: number, col: string) => void) => void) => {
    const ox = (i % COLS) * TILE, oy = Math.floor(i / COLS) * TILE;
    seed = 1000 + i * 77;
    c.save();
    c.beginPath(); c.rect(ox, oy, TILE, TILE); c.clip();
    draw((x, y, col) => { c.fillStyle = col; c.fillRect(ox + x, oy + y, 1, 1); });
    c.restore();
  };
  const speckle = (px: (x: number, y: number, col: string) => void, base: string, amt = 0.18) => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) px(x, y, hex(base, 1 - amt + rnd() * amt * 2));
  };
  const blobs = (px: (x: number, y: number, col: string) => void, col: string, n: number, hi = '#ffffff') => {
    for (let i = 0; i < n; i++) {
      const bx = 2 + Math.floor(rnd() * 11), by = 2 + Math.floor(rnd() * 11);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) if (rnd() < 0.8) px(bx + dx, by + dy, hex(col, 0.85 + rnd() * 0.3));
      px(bx, by, hi);
    }
  };
  tile(T.grassTop, (px) => speckle(px, '#5fae3e', 0.2));
  tile(T.dirt, (px) => { speckle(px, '#8a5a36', 0.2); for (let i = 0; i < 8; i++) px(Math.floor(rnd() * 16), Math.floor(rnd() * 16), '#6a4426'); });
  tile(T.grassSide, (px) => {
    speckle(px, '#8a5a36', 0.2);
    for (let x = 0; x < TILE; x++) { const d = 3 + Math.floor(rnd() * 3); for (let y = 0; y < d; y++) px(x, y, hex('#5fae3e', 0.85 + rnd() * 0.3)); }
  });
  tile(T.stone, (px) => { speckle(px, '#8b8f96', 0.12); for (let i = 0; i < 10; i++) { const x = Math.floor(rnd() * 14), y = Math.floor(rnd() * 16); px(x, y, '#74787e'); px(x + 1, y, '#74787e'); } });
  tile(T.bedrock, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, hex('#3a3a3a', 0.4 + rnd() * 1.1)); });
  const ore = (i: number, col: string, hi: string) => tile(i, (px) => { speckle(px, '#8b8f96', 0.12); blobs(px, col, 5, hi); });
  ore(T.coal, '#1e1e1e', '#444'); ore(T.copper, '#d0773a', '#ffb070'); ore(T.iron, '#d9b59a', '#fff0e0');
  ore(T.gold, '#ffd23a', '#fff6b0'); ore(T.ruby, '#e0244a', '#ff9ab0'); ore(T.diamond, '#4ee0d8', '#e0ffff');
  tile(T.logSide, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, hex('#6b4a2a', (x % 4 === 0 ? 0.75 : 0.95) + rnd() * 0.15)); });
  tile(T.logTop, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5); px(x, y, r > 7 ? '#6b4a2a' : hex('#c49a62', Math.floor(r) % 3 === 0 ? 0.8 : 1)); } });
  tile(T.leaves, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, rnd() < 0.18 ? 'rgba(0,0,0,0)' : hex('#3f8f2c', 0.7 + rnd() * 0.5)); });
  tile(T.planks, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, y % 4 === 3 || (x === (y < 4 ? 3 : y < 8 ? 11 : y < 12 ? 6 : 13)) ? '#8a6438' : hex('#c08f55', 0.92 + rnd() * 0.12)); });
  tile(T.glass, (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      px(x, y, edge ? '#e8f6ff' : (x - y === 3 || x - y === 5 || x - y === -6) && x > 2 && x < 13 ? 'rgba(255,255,255,.9)' : 'rgba(0,0,0,0)');
    }
  });
  tile(T.obsidian, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, rnd() < 0.08 ? '#7a4ab0' : hex('#1a1028', 0.8 + rnd() * 0.5)); });
  tile(T.tntSide, (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, y >= 5 && y <= 10 ? '#f4f0e8' : hex('#d0302a', x % 4 === 0 ? 0.8 : 1));
    // "TNT"
    const glyph = ['111.11..1.111', '.1..1.1.1..1.', '.1..1..11..1.'];
    glyph.forEach((row, gy) => [...row].forEach((ch, gx) => { if (ch === '1') px(gx + 1, gy + 6, '#222'); }));
  });
  tile(T.tntTop, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, Math.hypot(x - 7.5, y - 7.5) < 2.5 ? '#333' : hex('#d0302a', 0.9 + rnd() * 0.1)); });
  tile(T.bricks, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const off = Math.floor(y / 4) % 2 ? 4 : 0; px(x, y, y % 4 === 3 || (x + off) % 8 === 7 ? '#cfc6b8' : hex('#a8513c', 0.85 + rnd() * 0.25)); } });
  tile(T.sand, (px) => speckle(px, '#e8d49a', 0.08));
  tile(T.carpet, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, (x + y) % 8 === 0 || (x - y + 16) % 8 === 0 ? '#e8c66a' : hex('#b03040', 0.92 + rnd() * 0.1)); });
  tile(T.wallpaper, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x % 8 < 2 ? '#c9b48a' : (x % 8 === 4 && y % 4 === 1) ? '#9a6aa0' : hex('#ecdcb4', 0.97 + rnd() * 0.05)); });
  tile(T.frame, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, rnd() < 0.12 ? '#b070ff' : hex('#2a1a40', 0.8 + rnd() * 0.4)); });
  tile(T.quartz, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || y === 0 ? '#d8d2c6' : hex('#f4f0e8', 0.97 + rnd() * 0.04)); });
  tile(T.lamp, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || y === 0 || x === 15 || y === 15 ? '#a07a2a' : hex('#ffe9a0', 0.92 + rnd() * 0.1)); });
  tile(T.cobble, (px) => {
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const cx = Math.floor((x + (Math.floor(y / 5) % 2) * 3) / 5), cy = Math.floor(y / 5);
      const edge = (x + (Math.floor(y / 5) % 2) * 3) % 5 === 0 || y % 5 === 0;
      px(x, y, edge ? '#55585c' : hex('#8a8d92', 0.85 + ((cx * 7 + cy * 3) % 5) * 0.06));
    }
  });
  tile(T.gravel, (px) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, hex(rnd() < 0.5 ? '#8d8580' : '#6f6a66', 0.8 + rnd() * 0.4)); });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  return t;
}

// ---------- making block shapes ----------
// Each face: its normal and 4 corners (counter-clockwise from outside), which line up with uv (0,0) (1,0) (1,1) (0,1).
const DIRS: { n: [number, number, number]; c: [number, number, number][]; shade: number; slot: 0 | 1 | 2 }[] = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.8, slot: 2 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.8, slot: 2 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1, slot: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55, slot: 1 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.9, slot: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.7, slot: 2 },
];
const AO = [0.45, 0.62, 0.8, 1];
const isClear = (b: number) => b === B.air || !!BLOCKS[b]?.clear;
const blocksLight = (b: number) => b !== B.air && !BLOCKS[b]?.clear;

interface Buf { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
const newBuf = (): Buf => ({ pos: [], nor: [], uv: [], col: [], idx: [] });

function buildSection(w: World, cx: number, cy: number, cz: number): { o: Buf; c: Buf } | null {
  const x0 = cx * CHUNK, y0 = cy * CHUNK, z0 = cz * CHUNK;
  const x1 = Math.min(w.sx, x0 + CHUNK), y1 = Math.min(w.sy, y0 + CHUNK), z1 = Math.min(w.sz, z0 + CHUNK);
  const o = newBuf(), c = newBuf();
  let any = false;
  const eps = 0.001;
  const u = 1 / COLS, v = 1 / ROWS;
  for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const b = w.peek(x, y, z);
    if (b === B.air) continue;
    const clearB = !!BLOCKS[b]?.clear;
    const faces = FACES[b] ?? FACES[B.stone];
    for (const d of DIRS) {
      const nx = x + d.n[0], ny = y + d.n[1], nz = z + d.n[2];
      const nb = w.peek(nx, ny, nz);
      if (!isClear(nb) || (clearB && nb === b)) continue;
      // don't draw the outside of the world's walls
      if (!w.inside(nx, ny, nz) && ny >= 0 && ny < w.sy) continue;
      any = true;
      const buf = clearB ? c : o;
      const ti = faces[d.slot];
      const tu = (ti % COLS) * u, tv = 1 - (Math.floor(ti / COLS) + 1) * v;
      // darker the deeper you go below the column's starting surface
      const top = w.topAt(Math.max(0, Math.min(w.sx - 1, nx)), Math.max(0, Math.min(w.sz - 1, nz)));
      const deep = w.kind === 'arena' && ny < top ? Math.max(0.38, 1 - (top - ny) * 0.035) : 1;
      const lamp = b === B.lamp ? 1.6 : 1;
      const base = buf.pos.length / 3;
      const ao: number[] = [];
      // the two directions along the face
      const ax = d.n[0] !== 0 ? [1, 2] : d.n[1] !== 0 ? [0, 2] : [0, 1];
      for (let k = 0; k < 4; k++) {
        const cc = d.c[k];
        buf.pos.push(x + cc[0], y + cc[1], z + cc[2]);
        buf.nor.push(d.n[0], d.n[1], d.n[2]);
        const uu = k === 1 || k === 2 ? 1 - eps : eps, vv = k >= 2 ? 1 - eps : eps;
        buf.uv.push(tu + uu * u, tv + vv * v);
        let a = 3;
        if (!clearB && b !== B.lamp) {
          const s: number[] = [0, 0, 0];
          s[ax[0]] = cc[ax[0]] * 2 - 1;
          const t2: number[] = [0, 0, 0];
          t2[ax[1]] = cc[ax[1]] * 2 - 1;
          const s1 = blocksLight(w.peek(nx + s[0], ny + s[1], nz + s[2])) ? 1 : 0;
          const s2 = blocksLight(w.peek(nx + t2[0], ny + t2[1], nz + t2[2])) ? 1 : 0;
          const cr = blocksLight(w.peek(nx + s[0] + t2[0], ny + s[1] + t2[1], nz + s[2] + t2[2])) ? 1 : 0;
          a = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
        }
        ao.push(a);
        const l = d.shade * AO[a] * deep * lamp;
        buf.col.push(l, l, l);
      }
      if (ao[0] + ao[2] >= ao[1] + ao[3]) buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      else buf.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
  }
  return any ? { o, c } : null;
}

function toMesh(b: Buf, m: THREE.Material): THREE.Mesh | null {
  if (!b.idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, m);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

/** The blocks of one world, drawn piece by piece around a point. */
export class VoxelView {
  group = new THREE.Group();
  private secs = new Map<number, THREE.Mesh[]>();
  private dirty = new Set<number>();
  private order: [number, number][] = [];
  private orderAt = '';
  private readonly ncx: number; private readonly ncy: number; private readonly ncz: number;

  constructor(readonly world: World, private opaque: THREE.Material, private clearM: THREE.Material, public radius: number) {
    this.ncx = Math.ceil(world.sx / CHUNK); this.ncy = Math.ceil(world.sy / CHUNK); this.ncz = Math.ceil(world.sz / CHUNK);
    world.onMade = (cx, cz) => {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let cy = 0; cy < this.ncy; cy++) {
        const k = this.key(cx + dx, cy, cz + dz);
        if (this.secs.has(k)) this.dirty.add(k);
      }
    };
  }
  private key(cx: number, cy: number, cz: number) { return (cz * 64 + cx) * 16 + cy; }

  markBlock(x: number, y: number, z: number) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), cz = Math.floor(z / CHUNK);
    const add = (a: number, b: number, c: number) => { if (a >= 0 && b >= 0 && c >= 0 && a < this.ncx && b < this.ncy && c < this.ncz) this.dirty.add(this.key(a, b, c)); };
    add(cx, cy, cz);
    const lx = x - cx * CHUNK, ly = y - cy * CHUNK, lz = z - cz * CHUNK;
    if (lx === 0) add(cx - 1, cy, cz); if (lx === CHUNK - 1) add(cx + 1, cy, cz);
    if (ly === 0) add(cx, cy - 1, cz); if (ly === CHUNK - 1) add(cx, cy + 1, cz);
    if (lz === 0) add(cx, cy, cz - 1); if (lz === CHUNK - 1) add(cx, cy, cz + 1);
    // corner shadows reach one block further
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ax = Math.floor((x + dx) / CHUNK), az = Math.floor((z + dz) / CHUNK);
      if (ax !== cx || az !== cz) add(ax, cy, az);
    }
  }

  /** Builds what's missing near (fx, fz), for about `ms` milliseconds. Returns how many pieces are still to build nearby. */
  update(fx: number, fz: number, ms: number): number {
    const w = this.world;
    const pcx = Math.floor(fx / CHUNK), pcz = Math.floor(fz / CHUNK);
    const r = this.radius;
    const at = `${pcx},${pcz},${r}`;
    if (at !== this.orderAt) {
      this.orderAt = at;
      this.order = [];
      for (let dz = -r - 1; dz <= r + 1; dz++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        const cx = pcx + dx, cz = pcz + dz;
        if (cx < 0 || cz < 0 || cx >= this.ncx || cz >= this.ncz) continue;
        this.order.push([cx, cz]);
      }
      this.order.sort((a, b) => Math.hypot(a[0] - pcx, a[1] - pcz) - Math.hypot(b[0] - pcx, b[1] - pcz));
      // drop pieces that are far away now
      for (const [k, ms2] of this.secs) {
        const cy = k % 16, cx = Math.floor(k / 16) % 64, cz = Math.floor(k / 16 / 64);
        void cy;
        if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > r + 2) { for (const m of ms2) { this.group.remove(m); m.geometry.dispose(); } this.secs.delete(k); this.dirty.delete(k); }
      }
    }
    const t0 = performance.now();
    let left = 0;
    // dirty pieces first (someone dug or built)
    for (const k of this.dirty) {
      if (performance.now() - t0 > ms) break;
      this.dirty.delete(k);
      const cy = k % 16, cx = Math.floor(k / 16) % 64, cz = Math.floor(k / 16 / 64);
      if (this.secs.has(k) || Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) <= r) this.build(cx, cy, cz);
    }
    for (const [cx, cz] of this.order) {
      const far = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
      if (w.kind === 'arena' && !w.isMade(cx, cz)) {
        if (performance.now() - t0 > ms) { left++; continue; }
        w.ensure(cx * CHUNK, cz * CHUNK);
      }
      if (far > r) continue;
      if (!this.secs.has(this.key(cx, 0, cz))) {
        // only once the columns around it are made, so its edges are right
        let ready = true;
        if (w.kind === 'arena') for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ax = cx + dx, az = cz + dz;
          if (ax >= 0 && az >= 0 && ax < this.ncx && az < this.ncz && !w.isMade(ax, az)) ready = false;
        }
        if (!ready || performance.now() - t0 > ms) { left++; continue; }
        for (let cy = 0; cy < this.ncy; cy++) this.build(cx, cy, cz);
      }
    }
    return left;
  }

  private build(cx: number, cy: number, cz: number) {
    const k = this.key(cx, cy, cz);
    const old = this.secs.get(k);
    if (old) for (const m of old) { this.group.remove(m); m.geometry.dispose(); }
    const s = buildSection(this.world, cx, cy, cz);
    const list: THREE.Mesh[] = [];
    if (s) {
      const a = toMesh(s.o, this.opaque), b = toMesh(s.c, this.clearM);
      if (a) list.push(a);
      if (b) list.push(b);
      for (const m of list) { m.updateMatrix(); this.group.add(m); }
    }
    this.secs.set(k, list);
  }

  dispose() {
    for (const ms of this.secs.values()) for (const m of ms) m.geometry.dispose();
    this.secs.clear();
    this.group.clear();
    this.world.onMade = null;
  }
}

// ---------- people ----------
export interface ShownP { id: number; me: boolean; name: string; look: Character; x: number; y: number; z: number; yaw: number; pitch: number; hp: number; held: number; swing: number }
interface PersonV { rig: Rig; key: string; tag: THREE.Sprite | null; bar: THREE.Sprite | null; barV: number; item: THREE.Object3D | null; itemCode: number; lastSwing: number; swingT: number; pos: THREE.Vector3; speed: number }

interface Fx { o: THREE.Object3D; life: number; max: number; vx: number; vy: number; vz: number; grav: number; kind: 'bit' | 'text' | 'puff' | 'ring' }

/** One place (the lobby, the room, or a round's map) with everything in it. */
export class Stage {
  scene = new THREE.Scene();
  voxels: VoxelView;
  people = new Map<number, PersonV>();
  private fx: Fx[] = [];
  private arrowMeshes: THREE.Mesh[] = [];
  private arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5).rotateX(Math.PI / 2);
  private arrowMat = new THREE.MeshLambertMaterial({ color: '#d8c090' });
  private bitGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
  border: THREE.Group | null = null;
  private borderMat: THREE.MeshBasicMaterial | null = null;
  room: RoomProps | null = null;
  pads: { plane: THREE.Mesh; beam: THREE.Mesh; sign: THREE.Sprite; key: string }[] = [];
  sun: THREE.DirectionalLight;
  lamp: THREE.PointLight;
  time = 0;

  constructor(readonly world: World, opaque: THREE.Material, clearM: THREE.Material, radius: number) {
    this.voxels = new VoxelView(world, opaque, clearM, radius);
    this.scene.add(this.voxels.group);
    const arena = world.kind === 'arena';
    this.scene.background = new THREE.Color(arena ? '#8fc8ff' : world.kind === 'lobby' ? '#1a1030' : '#9fd4ff');
    if (arena) this.scene.fog = new THREE.Fog('#8fc8ff', radius * CHUNK * 0.55, radius * CHUNK * 0.98);
    this.scene.add(new THREE.HemisphereLight('#dff0ff', '#6a5a48', arena ? 1.5 : 1.25));
    this.scene.add(new THREE.AmbientLight('#ffffff', arena ? 0.55 : 0.85));
    this.sun = new THREE.DirectionalLight('#fff4e0', arena ? 1.7 : 0.9);
    this.sun.position.set(0.5, 1, 0.3);
    this.scene.add(this.sun);
    this.lamp = new THREE.PointLight('#ffe0b0', 0, 18, 1.1);
    this.scene.add(this.lamp);
    if (arena) this.makeBorder();
    if (world.kind === 'lobby') this.makeLobby();
    if (world.kind === 'room') {
      const p = ROOM_PROPS;
      this.room = buildRoom(p.tv, p.couch, p.table, p.vend, p.computer);
      this.scene.add(this.room.g);
      const l = new THREE.PointLight('#fff0d0', 6, 20, 1);
      l.position.set(ROOM.sx / 2, ROOM.sy - 1.5, ROOM.sz / 2);
      this.scene.add(l);
    }
  }

  // ---------- the lobby ----------
  private makeLobby() {
    const tex = portalTexture();
    PADS.forEach(([px, pz], i) => {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(PAD * 1.3, PAD * 1.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.9, depthWrite: false }));
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(px + PAD / 2, 1.03, pz + PAD / 2);
      const clip = new THREE.Group();
      clip.add(plane);
      this.scene.add(clip);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(PAD, 5, PAD), new THREE.MeshBasicMaterial({ color: '#b070ff', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.set(px + PAD / 2, 3.5, pz + PAD / 2);
      this.scene.add(beam);
      const sign = signSprite([`PORTAL ${i + 1}`, 'Step in to play!']);
      sign.position.set(px + PAD / 2, 8.4, pz + PAD / 2);
      this.scene.add(sign);
      this.pads.push({ plane, beam, sign, key: '' });
    });
    // the big sign on the back wall
    const title = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(512, 128, (c) => {
      c.font = '900 100px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 14; c.strokeStyle = '#3a1a06'; c.strokeText('MINE', 256, 66);
      c.fillStyle = '#ffb23a'; c.fillText('MINE', 256, 66);
    }) }));
    title.position.set(LOBBY.sx / 2, 11.9, 1.05);
    this.scene.add(title);
    for (const [x, y, z, a, b] of [[ORE_STAND.x + 0.5, 6.6, ORE_STAND.z - 0.5, 'ORES', 'Dig these in a round!'], [RING.x, 4.6, RING.z - RING.r, 'PRACTICE RING', 'Just for fun']] as const) {
      const s = signSprite([a, b]); s.position.set(x, y, z); this.scene.add(s);
    }
    const l = new THREE.PointLight('#ffe0b0', 13, 58, 1);
    l.position.set(LOBBY.sx / 2, LOBBY.sy - 2, LOBBY.sz / 2);
    this.scene.add(l);
  }

  setPads(pads: [number, number, number][], hostTime: number) {
    pads.forEach(([on, at, going], i) => {
      const v = this.pads[i];
      if (!v) return;
      const left = at ? Math.max(0, Math.ceil(at - hostTime)) : 0;
      const lines = going >= 0 ? [`PORTAL ${i + 1}`, `Round going: ${going} left`, 'Step in to watch'] : on ? [`PORTAL ${i + 1}`, `${on} in · starts in ${left}`] : [`PORTAL ${i + 1}`, 'Step in to play!'];
      const key = lines.join('|');
      if (key !== v.key) {
        v.key = key;
        const old = v.sign;
        v.sign = signSprite(lines, going >= 0 ? '#ff9a5a' : '#ffffff');
        v.sign.position.copy(old.position);
        this.scene.remove(old);
        (old.material as THREE.SpriteMaterial).map?.dispose();
        this.scene.add(v.sign);
      }
      (v.beam.material as THREE.MeshBasicMaterial).opacity = going >= 0 ? 0.06 : on ? 0.22 + 0.08 * Math.sin(this.time * 6) : 0.12;
      (v.beam.material as THREE.MeshBasicMaterial).color.set(going >= 0 ? '#ff7a3a' : '#b070ff');
    });
  }

  // ---------- the border ----------
  private makeBorder() {
    const t = canvasTex(64, 64, (c) => {
      c.fillStyle = 'rgba(255,40,60,.35)'; c.fillRect(0, 0, 64, 64);
      c.strokeStyle = 'rgba(255,200,210,.6)'; c.lineWidth = 6;
      for (let i = -64; i < 128; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 64, 64); c.stroke(); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    this.borderMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    this.border = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.borderMat);
      this.border.add(m);
    }
    this.scene.add(this.border);
  }

  setBorder(half: number) {
    if (!this.border || !this.borderMat) return;
    const c = ARENA / 2, H = 110;
    const sides: [number, number, number][] = [[c, c - half, 0], [c, c + half, 0], [c - half, c, Math.PI / 2], [c + half, c, Math.PI / 2]];
    this.border.children.forEach((m, i) => {
      const [x, z, r] = sides[i];
      m.position.set(x, H / 2 - 5, z);
      m.rotation.y = r;
      m.scale.set(half * 2, H, 1);
    });
    this.borderMat.map!.repeat.set(half / 4, H / 8);
    this.borderMat.map!.offset.x = this.time * 0.3;
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number, hideMe: boolean) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { this.dropPerson(s.id); v = undefined; }
      if (!v) {
        const rig = bakeRig(stout(buildPerson(s.look)));
        const tag = s.me ? null : nameTag(s.name);
        // walls hide name tags in a round, so they don't give away where people are digging
        if (tag) { tag.position.y = 2.2; tag.material.depthTest = this.world.kind === 'arena'; rig.root.add(tag); }
        this.scene.add(rig.root);
        v = { rig, key, tag, bar: null, barV: -1, item: null, itemCode: -99, lastSwing: s.swing, swingT: 1, pos: new THREE.Vector3(s.x, s.y, s.z), speed: 0 };
        this.people.set(s.id, v);
      }
      if (v.itemCode !== s.held) {
        v.item?.removeFromParent();
        v.item = heldModel(s.held);
        if (v.item) { v.item.rotation.x = Math.PI / 2; v.item.position.set(0, -0.02, 0.02); v.rig.hand[1].add(v.item); }
        v.itemCode = s.held;
      }
      const hp = Math.max(0, Math.round(s.hp));
      if (!s.me && this.world.kind === 'arena' && hp !== v.barV) {
        v.barV = hp;
        if (v.bar) { v.rig.root.remove(v.bar); (v.bar.material as THREE.SpriteMaterial).map?.dispose(); v.bar.material.dispose(); }
        v.bar = healthBar(hp / HP_MAX, hp > 50 ? '#5ad05a' : hp > 25 ? '#f0c43a' : '#e0443c');
        v.bar.position.y = 2.0;
        v.rig.root.add(v.bar);
      }
      const target = new THREE.Vector3(s.x, s.y, s.z);
      const moved = Math.hypot(target.x - v.pos.x, target.z - v.pos.z);
      if (s.me || moved > 6) v.pos.copy(target); else v.pos.lerp(target, Math.min(1, dt * 14));
      v.speed = v.speed * 0.8 + (dt > 0 ? Math.min(8, moved / Math.max(dt, 0.016)) : 0) * 0.2;
      v.rig.root.position.copy(v.pos);
      v.rig.root.rotation.y = s.yaw;
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(1, v.swingT + dt * 3.5);
      const holding = s.held === HELD.soda || s.held === HELD.chips || s.held === HELD.remote;
      animate(v.rig, this.time, v.speed, 0, v.swingT < 1 ? { swing: v.swingT } : {});
      if (holding) { v.rig.arm[1].rotation.set(-0.9, 0, -0.1); v.rig.elbow[1].rotation.x = -0.9; }
      v.rig.root.visible = !(s.me && hideMe);
    }
    for (const id of [...this.people.keys()]) if (!seen.has(id)) this.dropPerson(id);
  }
  /** People come and go in the lobby all the time, so their shapes are given back. */
  private dropPerson(id: number) {
    const v = this.people.get(id);
    if (!v) return;
    v.item?.removeFromParent(); // held things are shared
    this.scene.remove(v.rig.root);
    v.rig.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    for (const s of [v.tag, v.bar]) if (s) { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); }
    this.people.delete(id);
  }

  personAt(id: number) { return this.people.get(id)?.pos ?? null; }

  // ---------- arrows ----------
  setArrows(pr: number[]) {
    const n = pr.length / 6;
    while (this.arrowMeshes.length < n) { const m = new THREE.Mesh(this.arrowGeo, this.arrowMat); this.scene.add(m); this.arrowMeshes.push(m); }
    this.arrowMeshes.forEach((m, i) => {
      m.visible = i < n;
      if (i >= n) return;
      const [x, y, z, vx, vy, vz] = pr.slice(i * 6, i * 6 + 6).map((v) => v / 100);
      m.position.set(x, y, z);
      m.lookAt(x + vx, y + vy, z + vz);
    });
  }

  // ---------- effects ----------
  bits(x: number, y: number, z: number, color: string, n = 10, spread = 0.5) {
    const m = new THREE.MeshLambertMaterial({ color });
    for (let i = 0; i < n; i++) {
      const o = new THREE.Mesh(this.bitGeo, m);
      o.position.set(x + (Math.random() - 0.5) * spread * 2, y + (Math.random() - 0.5) * spread * 2, z + (Math.random() - 0.5) * spread * 2);
      o.scale.setScalar(0.5 + Math.random());
      this.scene.add(o);
      this.fx.push({ o, life: 0.7 + Math.random() * 0.4, max: 1, vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 3, vz: (Math.random() - 0.5) * 4, grav: 14, kind: 'bit' });
    }
  }
  text(x: number, y: number, z: number, s: string, color: string) {
    const sp = nameTag(s, color);
    sp.position.set(x, y, z);
    sp.scale.multiplyScalar(0.7);
    this.scene.add(sp);
    this.fx.push({ o: sp, life: 0.9, max: 0.9, vx: 0, vy: 1.2, vz: 0, grav: 0, kind: 'text' });
  }
  boom(x: number, y: number, z: number) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.85 }));
    s.position.set(x, y, z);
    this.scene.add(s);
    this.fx.push({ o: s, life: 0.5, max: 0.5, vx: 0, vy: 0, vz: 0, grav: 0, kind: 'ring' });
    this.bits(x, y, z, '#555555', 18, 1.5);
    this.bits(x, y, z, '#ff8a30', 10, 1);
  }
  puff(x: number, y: number, z: number, color = '#ffffff', n = 8) {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
    for (let i = 0; i < n; i++) {
      const o = new THREE.Mesh(this.bitGeo, m);
      o.position.set(x, y, z);
      this.scene.add(o);
      this.fx.push({ o, life: 0.5, max: 0.5, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 3, grav: 0, kind: 'puff' });
    }
  }

  tick(dt: number) {
    this.time += dt;
    for (const f of this.fx) {
      f.life -= dt;
      f.vy -= f.grav * dt;
      f.o.position.x += f.vx * dt; f.o.position.y += f.vy * dt; f.o.position.z += f.vz * dt;
      if (f.kind === 'ring') { const k = 1 - f.life / f.max; f.o.scale.setScalar(1 + k * 5); ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k); }
      if (f.kind === 'text') ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = Math.min(1, f.life * 3);
      if (f.kind === 'puff') f.o.scale.setScalar(1 + (1 - f.life / f.max) * 2);
      if (f.kind === 'bit' && this.world.get(f.o.position.x, f.o.position.y - 0.06, f.o.position.z) !== B.air && f.vy < 0) { f.vy = 0; f.vx *= 0.5; f.vz *= 0.5; f.grav = 0; }
    }
    for (const f of this.fx) if (f.life <= 0) { this.scene.remove(f.o); if (f.kind === 'text' || f.kind === 'ring') ((f.o as THREE.Mesh).material as THREE.Material).dispose(); }
    this.fx = this.fx.filter((f) => f.life > 0);
    for (const p of this.pads) p.plane.rotation.z += dt * 1.5;
  }

  dispose() {
    this.voxels.dispose();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
}

// ---------- the first-person hand ----------
function buildHand(look: Character) {
  const g = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.5), new THREE.MeshLambertMaterial({ color: look.skin }));
  arm.position.set(0, 0, 0.18);
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.125, 0.2), new THREE.MeshLambertMaterial({ color: look.shirtColor }));
  sleeve.position.set(0, 0, 0.36);
  g.add(arm, sleeve);
  return g;
}

/** Everything drawn on the screen. */
export class View {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(72, 1, 0.05, 400);
  stage: Stage | null = null;
  tvStage: Stage | null = null;
  private atlas = makeAtlas();
  private opaque: THREE.MeshLambertMaterial;
  private clearM: THREE.MeshLambertMaterial;
  private handScene = new THREE.Scene();
  private hand = new THREE.Group();
  private handItem: THREE.Object3D | null = null;
  private handCode = -99;
  private handLook = '';
  private handArm: THREE.Group | null = null;
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private crackTex: THREE.CanvasTexture[] = [];
  tvCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 300);
  private tvRT: THREE.WebGLRenderTarget;
  private compCanvas = document.createElement('canvas');
  private compTex: THREE.CanvasTexture;
  private noiseTex: THREE.CanvasTexture;
  private tvLabel: THREE.Mesh | null = null;
  private tvLabelKey = '';
  readonly radius: number;
  swingT = 1;
  bob = 0;

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = false;
    this.radius = phone ? 4 : 6;
    this.opaque = new THREE.MeshLambertMaterial({ map: this.atlas, vertexColors: true });
    this.clearM = new THREE.MeshLambertMaterial({ map: this.atlas, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
    // the block you're pointing at, and cracks while you dig
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#111111' }));
    for (let s = 0; s < 8; s++) this.crackTex.push(canvasTex(16, 16, (c) => {
      let seed = 5;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      c.fillStyle = 'rgba(0,0,0,.85)';
      const lines = 2 + s * 2;
      for (let i = 0; i < lines; i++) {
        let x = 8, y = 8;
        const a = rnd() * Math.PI * 2;
        for (let k = 0; k < 3 + s; k++) { x += Math.cos(a + (rnd() - 0.5)) * 1.3; y += Math.sin(a + (rnd() - 0.5)) * 1.3; c.fillRect(Math.floor(x), Math.floor(y), 1, 1); }
      }
    }, true));
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ map: this.crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
    this.handScene.add(new THREE.HemisphereLight('#ffffff', '#776655', 1.6));
    const hl = new THREE.DirectionalLight('#ffffff', 1.2);
    hl.position.set(0.3, 1, 0.6);
    this.handScene.add(hl);
    this.handScene.add(this.hand);
    this.tvRT = new THREE.WebGLRenderTarget(phone ? 384 : 640, phone ? 216 : 360);
    this.tvRT.texture.colorSpace = THREE.SRGBColorSpace;
    this.compCanvas.width = 256; this.compCanvas.height = 160;
    this.compTex = new THREE.CanvasTexture(this.compCanvas);
    this.compTex.colorSpace = THREE.SRGBColorSpace;
    this.noiseTex = canvasTex(128, 72, (c) => { for (let y = 0; y < 72; y++) for (let x = 0; x < 128; x++) { const v = Math.floor(Math.random() * 255); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, y, 1, 1); } });
    this.resize();
  }

  makeStage(w: World) { return new Stage(w, this.opaque, this.clearM, w.kind === 'arena' ? this.radius : 3); }

  setStage(s: Stage) {
    if (this.stage === s) return;
    if (this.stage) { this.stage.scene.remove(this.outline); this.stage.scene.remove(this.crack); }
    this.stage = s;
    s.scene.add(this.outline);
    s.scene.add(this.crack);
    if (s.room) {
      (s.room.computerScreen.material as THREE.MeshBasicMaterial).map = this.compTex;
      (s.room.computerScreen.material as THREE.MeshBasicMaterial).needsUpdate = true;
    }
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setTarget(hit: RayHit | null, progress: number) {
    this.outline.visible = !!hit;
    this.crack.visible = !!hit && progress > 0;
    if (!hit) return;
    this.outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    this.crack.position.copy(this.outline.position);
    if (progress > 0) (this.crack.material as THREE.MeshBasicMaterial).map = this.crackTex[Math.min(7, Math.floor(progress * 8))];
  }

  /** Your own arm and what's in it, drawn on top of everything. */
  setHand(code: number, look: Character, show: boolean, sipLevel = 1) {
    const lk = look.skin + look.shirtColor;
    if (lk !== this.handLook) {
      this.handLook = lk;
      if (this.handArm) this.hand.remove(this.handArm);
      this.handArm = buildHand(look);
      this.hand.add(this.handArm);
    }
    if (code !== this.handCode) {
      this.handCode = code;
      if (this.handItem) this.hand.remove(this.handItem);
      this.handItem = code === HELD.soda ? soda(sipLevel) : code === HELD.chips ? chips() : heldModel(code);
      if (this.handItem) this.hand.add(this.handItem);
    }
    this.hand.visible = show;
  }

  /** The TV in the room: a camera in the round's map, wherever whoever has the remote points it. */
  setTv(target: THREE.Vector3 | null, yaw: number, pitch: number, dist: number, label: string) {
    const st = this.stage;
    if (!st?.room) return;
    const scr = st.room.screen.material as THREE.MeshBasicMaterial;
    if (!this.tvStage || !target) {
      if (scr.map !== this.noiseTex) { scr.map = this.noiseTex; scr.needsUpdate = true; }
      this.noiseTex.offset.set(Math.random(), Math.random());
      this.noiseTex.repeat.set(0.5, 0.5);
      this.noiseTex.wrapS = this.noiseTex.wrapT = THREE.RepeatWrapping;
    } else {
      if (scr.map !== this.tvRT.texture) { scr.map = this.tvRT.texture; scr.needsUpdate = true; }
      this.tvCam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + 1 + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      this.tvCam.lookAt(target.x, target.y + 1, target.z);
      this.tvStage.voxels.update(target.x, target.z, 3);
    }
    if (label !== this.tvLabelKey) {
      this.tvLabelKey = label;
      if (this.tvLabel) { st.room.g.remove(this.tvLabel); ((this.tvLabel.material as THREE.MeshBasicMaterial).map)?.dispose(); }
      this.tvLabel = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 0.34), new THREE.MeshBasicMaterial({ transparent: true, map: canvasTex(1024, 80, (c) => {
        c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 0, 1024, 80);
        c.fillStyle = '#ff3a3a'; c.beginPath(); c.arc(36, 40, 14, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff'; c.font = '700 44px system-ui, sans-serif'; c.textBaseline = 'middle'; c.fillText(label, 64, 42);
      }) }));
      const [x, y, z] = ROOM_PROPS.tv;
      this.tvLabel.position.set(x, y - 1.04, z + 0.09);
      st.room.g.add(this.tvLabel);
    }
  }

  setComputer(lines: string[]) {
    drawComputer(this.compCanvas.getContext('2d')!, lines);
    this.compTex.needsUpdate = true;
  }

  setRemoteOnTable(shown: boolean) { if (this.stage?.room) this.stage.room.remoteOnTable.visible = shown; }

  /** What you clicked in the room (vending machine, computer, remote, TV). */
  pick(nx: number, ny: number, maxDist = 4.5): string | null {
    const st = this.stage;
    if (!st?.room) return null;
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    rc.far = maxDist;
    const hits = rc.intersectObjects(st.room.clickables, true);
    for (const h of hits) if (h.object.visible !== false && h.object.userData.act) {
      let o: THREE.Object3D | null = h.object, vis = true;
      while (o) { if (!o.visible) vis = false; o = o.parent; }
      if (vis) return String(h.object.userData.act);
    }
    return null;
  }

  frame(dt: number, eye: { x: number; y: number; z: number; yaw: number; pitch: number }, opts: { underground: number; third: boolean; tv: boolean }) {
    const st = this.stage;
    if (!st) return;
    st.tick(dt);
    const cam = this.camera;
    if (opts.third) {
      const d = 3.6;
      cam.position.set(eye.x - Math.sin(eye.yaw) * Math.cos(eye.pitch) * d, eye.y - Math.sin(eye.pitch) * d + 0.3, eye.z - Math.cos(eye.yaw) * Math.cos(eye.pitch) * d);
      cam.lookAt(eye.x, eye.y, eye.z);
    } else {
      cam.position.set(eye.x, eye.y, eye.z);
      cam.rotation.set(0, 0, 0);
      cam.rotation.order = 'YXZ';
      cam.rotation.y = eye.yaw + Math.PI;
      cam.rotation.x = eye.pitch;
    }
    st.lamp.position.copy(cam.position);
    st.lamp.intensity = opts.underground * 9;
    if (st.world.kind === 'arena' && st.scene.fog instanceof THREE.Fog) {
      // the sky fades out the deeper you go
      const k = Math.min(1, opts.underground);
      const col = new THREE.Color('#8fc8ff').lerp(new THREE.Color('#0c0c12'), k * 0.85);
      (st.scene.background as THREE.Color).copy(col);
      st.scene.fog.color.copy(col);
    }
    st.voxels.update(eye.x, eye.z, this.phone ? 5 : 8);
    // the hand: a little bob as you walk, and a swing when you dig or hit
    this.swingT = Math.min(1, this.swingT + dt * 4);
    const sw = Math.sin(Math.min(1, this.swingT) * Math.PI);
    this.hand.position.copy(cam.position);
    this.hand.quaternion.copy(cam.quaternion);
    const b = Math.sin(this.bob * 9) * 0.015;
    // the arm reaches in from the bottom right; the item sits in its hand
    if (this.handArm) { this.handArm.position.set(0.42 + b, -0.42 - Math.abs(b) - sw * 0.04, -0.42 + sw * 0.05); this.handArm.rotation.set(0.35 - sw * 0.8, 0.2, 0); }
    if (this.handItem) {
      const food = this.handCode === HELD.soda || this.handCode === HELD.chips || this.handCode === HELD.remote;
      this.handItem.scale.setScalar(food ? 0.9 : 0.55);
      this.handItem.position.set(0.38 + b, -0.36 - Math.abs(b) - sw * 0.04, -0.6 + sw * 0.04);
      if (food) this.handItem.rotation.set(-0.15 - sw * 0.7, -0.35, 0);
      else this.handItem.rotation.set(-0.35 - sw * 1.1, -0.25, 0.35 - sw * 0.3);
    }
    const r = this.renderer;
    if (opts.tv && this.tvStage && st.room) {
      this.tvStage.tick(dt);
      r.setRenderTarget(this.tvRT);
      r.clear();
      r.render(this.tvStage.scene, this.tvCam);
      r.setRenderTarget(null);
    }
    r.clear();
    r.render(st.scene, cam);
    if (this.hand.visible && !opts.third) {
      r.clearDepth();
      r.render(this.handScene, cam);
    }
  }

  dispose() {
    this.stage?.dispose();
    this.tvStage?.dispose();
    this.tvRT.dispose();
    this.renderer.dispose();
  }
}
