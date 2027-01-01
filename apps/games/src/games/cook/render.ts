// Draws Cook in 3D with three.js, in the Steal! look: blocky land made of little pixel textures, blocky
// people. The town is small enough to build all of it, 16-block cubes at a time; changed cubes are rebuilt.
// Doors, crops and flowers are drawn on their own so they can be thin.
import * as THREE from 'three';
import { cleanCharacter, randomCharacter, type Character } from '../../hub/character';
import { buildBlockAvatar } from '../zombie-invasion/models';
import { B, D, EYE, H, W, World, isCrop, seeThrough } from './world';
import { COLORS, ITEM, RECIPES, type ItemId } from './data';
import { NPC_KIND, type NSnap, type OSnap } from './sim';

const TS = 16, TILES_X = 8, CH = 16;
const NCX = Math.ceil(W / CH), NCZ = Math.ceil(D / CH), NSY = Math.ceil(H / CH);
const SKY = new THREE.Color('#8fc8ff');

// ---------- the pixel textures ----------
function rng(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; }
type Painter = (c: CanvasRenderingContext2D, r: () => number) => void;
const noisy = (base: string, spread = 18, dots?: string, dotChance = 0): Painter => (c, r) => {
  const col = new THREE.Color(base);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const k = 1 + (r() - 0.5) * spread / 100;
    c.fillStyle = dots && r() < dotChance ? dots : `rgb(${Math.min(255, col.r * 255 * k)},${Math.min(255, col.g * 255 * k)},${Math.min(255, col.b * 255 * k)})`;
    c.fillRect(x, y, 1, 1);
  }
};
const shiny = (base: string, hi: string, lo: string): Painter => (c, r) => {
  noisy(base, 8)(c, r);
  c.fillStyle = hi; c.fillRect(1, 1, 14, 1); c.fillRect(1, 1, 1, 14);
  c.fillStyle = lo; c.fillRect(1, 14, 14, 1); c.fillRect(14, 1, 1, 14);
  c.fillStyle = hi; c.fillRect(4, 4, 3, 2); c.fillRect(9, 9, 2, 2);
};
const wool = (base: string): Painter => (c, r) => { noisy(base, 12)(c, r); c.fillStyle = 'rgba(0,0,0,0.07)'; for (let i = 0; i < 6; i++) c.fillRect(Math.floor(r() * 14), Math.floor(r() * 14), 3, 1); };
const crop = (stem: string, fruit: string, big: boolean): Painter => (c, r) => {
  c.clearRect(0, 0, TS, TS);
  for (const x of [2, 6, 10, 13]) { c.fillStyle = stem; c.fillRect(x, 6 + Math.floor(r() * 3), 1, 10); c.fillRect(x - 1, 9, 1, 2); c.fillRect(x + 1, 11, 1, 2); }
  c.fillStyle = fruit;
  if (big) { c.fillRect(4, 9, 8, 7); c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(6, 9, 1, 7); c.fillRect(9, 9, 1, 7); }
  else for (const x of [2, 6, 10, 13]) c.fillRect(x - 1, 3 + Math.floor(r() * 3), 3, 3);
};
const PAINT: Painter[] = [];
const T: Record<string, number> = {};
function tile(name: string, p: Painter) { T[name] = PAINT.length; PAINT.push(p); }
tile('grass', noisy('#5fae3e', 22));
tile('grassSide', (c, r) => { for (let x = 0; x < TS; x++) { const h = 3 + Math.floor(r() * 3); for (let y = 0; y < TS; y++) { c.fillStyle = y < h ? (r() < 0.5 ? '#5fae3e' : '#559c37') : r() < 0.5 ? '#7b5032' : '#946340'; c.fillRect(x, y, 1, 1); } } });
tile('dirt', noisy('#8a5a35', 25));
tile('stone', noisy('#8d8f94', 22, '#6c6e72', 0.12));
tile('cobble', (c, r) => { noisy('#8d8f94', 14)(c, r); c.fillStyle = '#5f6166'; for (const [x, y, w, h] of [[0, 4, 16, 1], [0, 10, 16, 1], [5, 0, 1, 4], [11, 4, 1, 6], [3, 10, 1, 6], [12, 11, 1, 5]]) c.fillRect(x, y, w, h); });
tile('path', (c, r) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { c.fillStyle = ['#a99a7a', '#968866', '#b8aa88', '#8f8262'][Math.floor(r() * 4)]; c.fillRect(x, y, 1, 1); } });
tile('log', (c, r) => { noisy('#6b4a2a', 16)(c, r); c.fillStyle = '#4e351c'; for (const x of [2, 6, 11, 14]) c.fillRect(x, 0, 1, TS); });
tile('logTop', (c, r) => { noisy('#b0884f', 10)(c, r); c.strokeStyle = '#8a6535'; c.strokeRect(2.5, 2.5, 11, 11); c.strokeRect(5.5, 5.5, 5, 5); });
tile('leaves', (c, r) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { if (r() < 0.18) continue; c.fillStyle = r() < 0.5 ? '#3f8a2e' : '#2f7224'; c.fillRect(x, y, 1, 1); } });
tile('planks', (c, r) => { noisy('#b88a4f', 12)(c, r); c.fillStyle = '#7d5a2e'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * TS), i * 4, 1, 3); });
tile('glass', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = 'rgba(220,240,255,0.95)'; c.fillRect(0, 0, TS, 1); c.fillRect(0, 15, TS, 1); c.fillRect(0, 0, 1, TS); c.fillRect(15, 0, 1, TS); c.fillRect(3, 3, 2, 1); c.fillRect(4, 4, 1, 1); });
tile('brick', (c, r) => { noisy('#a65a42', 14)(c, r); c.fillStyle = '#c9c0b0'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); for (let row = 0; row < 4; row++) for (const x of row % 2 ? [3, 11] : [7, 15]) c.fillRect(x, row * 4, 1, 3); });
tile('stoneBrick', (c, r) => { noisy('#9a9ca2', 10)(c, r); c.fillStyle = '#6a6c72'; c.fillRect(0, 7, 16, 1); c.fillRect(0, 15, 16, 1); c.fillRect(7, 0, 1, 7); c.fillRect(3, 8, 1, 7); c.fillRect(12, 8, 1, 7); });
tile('woolWhite', wool('#eeeeee'));
tile('woolRed', wool('#d0453a'));
tile('woolYellow', wool('#f2c63a'));
tile('woolBlue', wool('#3d74e0'));
tile('woolGreen', wool('#5aae3e'));
tile('woolPink', wool('#f08ab8'));
tile('woolGray', wool('#7d7f86'));
tile('farmland', (c, r) => { noisy('#5e3a1e', 18)(c, r); c.fillStyle = '#4a2c14'; for (const y of [2, 6, 10, 14]) c.fillRect(0, y, TS, 1); });
tile('wheat', crop('#9cb83a', '#e3c25a', false));
tile('carrot', crop('#4fa53a', '#f08a24', false));
tile('melon', crop('#4fa53a', '#3f9a2e', true));
tile('pumpkin', crop('#4fa53a', '#e8862a', true));
tile('oven', (c, r) => { noisy('#6f7076', 16)(c, r); c.fillStyle = '#2a2a2a'; c.fillRect(3, 7, 10, 7); c.fillStyle = '#ff8a1a'; c.fillRect(4, 11, 8, 2); c.fillStyle = '#c0c0c0'; c.fillRect(3, 4, 10, 1); c.strokeStyle = '#4a4a4f'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('ovenTop', (c, r) => { noisy('#6f7076', 16)(c, r); c.fillStyle = '#3a3a3a'; c.fillRect(5, 5, 6, 6); });
tile('chest', (c, r) => { noisy('#a8742f', 10)(c, r); c.fillStyle = '#5a3a14'; c.fillRect(0, 6, TS, 1); c.strokeStyle = '#5a3a14'; c.strokeRect(0.5, 0.5, 15, 15); c.fillStyle = '#f2d13a'; c.fillRect(7, 5, 2, 4); });
tile('ladder', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = '#a07a40'; c.fillRect(2, 0, 2, TS); c.fillRect(12, 0, 2, TS); c.fillStyle = '#8a6530'; for (const y of [1, 5, 9, 13]) c.fillRect(2, y, 12, 2); });
tile('menu', (c, r) => { noisy('#2f3338', 10)(c, r); c.fillStyle = '#8a6535'; c.fillRect(0, 0, 16, 1); c.fillRect(0, 15, 16, 1); c.fillRect(0, 0, 1, 16); c.fillRect(15, 0, 1, 16); c.fillStyle = '#f4f4f4'; for (const y of [3, 6, 9, 12]) { c.fillRect(3, y, 6, 1); c.fillRect(11, y, 2, 1); } });
tile('register', (c, r) => { noisy('#c9a35a', 10)(c, r); c.fillStyle = '#7a5a20'; c.fillRect(0, 12, 16, 4); c.fillStyle = '#3a3a3a'; c.fillRect(3, 3, 10, 5); c.fillStyle = '#7dffa0'; c.fillRect(4, 4, 8, 3); c.fillStyle = '#222'; for (const x of [4, 7, 10]) c.fillRect(x, 9, 2, 2); });
tile('registerTop', (c, r) => { noisy('#b88a4f', 10)(c, r); c.fillStyle = '#3a3a3a'; c.fillRect(4, 4, 8, 8); });
tile('openSign', (c, r) => {
  noisy('#e04848', 8)(c, r); c.fillStyle = '#fff';
  // O P E N in tiny pixels
  const px = (x: number, y: number) => c.fillRect(x, y, 1, 1);
  for (let y = 6; y <= 10; y++) { px(1, y); px(3, y); px(5, y); px(8, y); px(11, y); px(14, y); }
  for (const x of [2]) { px(x, 6); px(x, 10); }
  px(6, 6); px(7, 7); px(6, 8);
  for (const x of [9, 10]) { px(x, 6); px(x, 10); } px(9, 8);
  px(12, 7); px(13, 8);
});
tile('flowers', (c, r) => { c.clearRect(0, 0, TS, TS); for (const [x, col] of [[3, '#f06aa0'], [8, '#ffd23a'], [12, '#a45be0']] as [number, string][]) { c.fillStyle = '#4fa53a'; c.fillRect(x, 7 + Math.floor(r() * 3), 1, 9); c.fillStyle = col; c.fillRect(x - 1, 4 + Math.floor(r() * 3), 3, 3); c.fillStyle = '#fff6a0'; c.fillRect(x, 5, 1, 1); } });
tile('lamp', (c) => { c.fillStyle = '#ffe08a'; c.fillRect(0, 0, TS, TS); c.fillStyle = '#fff6cc'; c.fillRect(4, 4, 8, 8); c.fillStyle = '#8a6535'; c.fillRect(0, 0, TS, 2); c.fillRect(0, 14, TS, 2); c.fillRect(0, 0, 2, TS); c.fillRect(14, 0, 2, TS); });
tile('iron', shiny('#d8d8dc', '#ffffff', '#9a9aa0'));
tile('gold', shiny('#f2c63a', '#fff4a0', '#b88a1a'));
tile('diamond', shiny('#5fe8e0', '#d0fffb', '#2aa8a0'));
tile('obsidian', (c, r) => { noisy('#1c1430', 30)(c, r); for (let i = 0; i < 10; i++) { c.fillStyle = '#4b2f7a'; c.fillRect(Math.floor(r() * TS), Math.floor(r() * TS), 2, 1); } });
tile('dragon', (c, r) => { noisy('#5a2a8a', 14)(c, r); c.fillStyle = '#7a3ab8'; for (let y = 0; y < TS; y += 4) for (let x = (y / 4) % 2 ? 2 : 0; x < TS; x += 4) { c.fillRect(x, y, 3, 2); c.fillRect(x + 1, y + 2, 1, 1); } });
tile('water', (c, r) => { noisy('#3f78c8', 10)(c, r); c.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * 12), Math.floor(r() * TS), 4, 1); });
tile('sand', noisy('#e3d79a', 12, '#cfc184', 0.15));
tile('bedrock', noisy('#4a4a4a', 40, '#222', 0.25));
tile('door', (c, r) => { noisy('#9c6b35', 10)(c, r); c.fillStyle = '#6e4a22'; c.strokeStyle = '#6e4a22'; c.strokeRect(0.5, 0.5, 15, 15); c.strokeRect(3.5, 2.5, 9, 4); c.strokeRect(3.5, 9.5, 9, 5); c.fillStyle = '#f2d13a'; c.fillRect(12, 8, 2, 2); });
tile('deskSide', (c, r) => {
  c.clearRect(0, 0, TS, TS);
  noisy('#9c6b35', 10)(c, r); c.clearRect(2, 12, 12, 4);
  c.fillStyle = '#6e4a22'; c.fillRect(0, 0, TS, 2); c.strokeStyle = '#6e4a22'; c.strokeRect(1.5, 3.5, 13, 3); c.strokeRect(1.5, 7.5, 13, 3);
  c.fillStyle = '#f2d13a'; c.fillRect(7, 4, 2, 2); c.fillRect(7, 8, 2, 2);
});
tile('tableSide', (c, r) => { c.clearRect(0, 0, TS, TS); c.fillStyle = '#b88a4f'; c.fillRect(0, 0, TS, 3); c.fillStyle = '#7d5a2e'; c.fillRect(0, 3, TS, 1); c.fillRect(1, 4, 2, 12); c.fillRect(13, 4, 2, 12); void r; });
tile('displaySide', (c) => {
  c.clearRect(0, 0, TS, TS);
  c.fillStyle = '#7d5a2e'; c.fillRect(0, 12, TS, 4);
  c.fillStyle = 'rgba(220,240,255,0.95)'; c.fillRect(0, 0, TS, 1); c.fillRect(0, 0, 1, 12); c.fillRect(15, 0, 1, 12);
  c.fillStyle = '#f5b26b'; c.fillRect(2, 7, 5, 5); c.fillStyle = '#fff'; c.fillRect(2, 6, 5, 2); c.fillStyle = '#e0453a'; c.fillRect(4, 4, 1, 2);
  c.fillStyle = '#c48a4a'; c.fillRect(9, 9, 5, 3); c.fillStyle = '#ef6f7f'; c.fillRect(10, 8, 3, 1);
});
tile('displayTop', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = 'rgba(220,240,255,0.95)'; c.fillRect(0, 0, TS, 1); c.fillRect(0, 15, TS, 1); c.fillRect(0, 0, 1, TS); c.fillRect(15, 0, 1, TS); c.fillRect(4, 4, 3, 1); });
tile('plant', (c, r) => {
  c.clearRect(0, 0, TS, TS);
  c.fillStyle = '#b5583a'; c.fillRect(4, 11, 8, 5); c.fillStyle = '#8f3f26'; c.fillRect(4, 11, 8, 1);
  for (let i = 0; i < 14; i++) { c.fillStyle = r() < 0.5 ? '#3f8a2e' : '#5aae3e'; c.fillRect(3 + Math.floor(r() * 10), 1 + Math.floor(r() * 10), 2, 2); }
});
tile('painting', (c, r) => {
  c.fillStyle = '#d9a35a'; c.fillRect(0, 0, TS, TS); c.fillStyle = '#8a6535'; c.fillRect(1, 1, 14, 14);
  c.fillStyle = '#8fc8ff'; c.fillRect(2, 2, 12, 12); c.fillStyle = '#5fae3e'; c.fillRect(2, 11, 12, 3);
  c.fillStyle = '#f5b26b'; c.fillRect(5, 7, 6, 4); c.fillStyle = '#fff'; c.fillRect(5, 6, 6, 1); c.fillStyle = '#e0453a'; c.fillRect(8, 4, 1, 2); void r;
});
tile('shopSign', (c, r) => {
  noisy('#2f6fd0', 8)(c, r); c.fillStyle = '#fff';
  const px = (x: number, y: number) => c.fillRect(x, y, 1, 1);
  // S H O P in tiny pixels
  px(2, 5); px(3, 5); px(1, 6); px(2, 7); px(3, 8); px(1, 9); px(2, 9);
  for (let y = 5; y <= 9; y++) { px(5, y); px(7, y); px(9, y); px(11, y); px(13, y); }
  px(6, 7); px(10, 5); px(10, 9); px(14, 5); px(14, 7); px(15, 6);
});

function faceTile(b: number, face: 0 | 1 | 2): number {
  switch (b) {
    case B.GRASS: return face === 0 ? T.grass : face === 1 ? T.dirt : T.grassSide;
    case B.DIRT: return T.dirt;
    case B.STONE: return T.stone;
    case B.COBBLE: return T.cobble;
    case B.GRAVEL: case B.PATH: return T.path;
    case B.LOG: return face === 2 ? T.log : T.logTop;
    case B.LEAVES: return T.leaves;
    case B.PLANKS: return T.planks;
    case B.GLASS: return T.glass;
    case B.BRICK: return T.brick;
    case B.STONE_BRICK: return T.stoneBrick;
    case B.WOOL_WHITE: return T.woolWhite;
    case B.WOOL_RED: return T.woolRed;
    case B.WOOL_YELLOW: return T.woolYellow;
    case B.WOOL_BLUE: return T.woolBlue;
    case B.WOOL_GREEN: return T.woolGreen;
    case B.WOOL_PINK: return T.woolPink;
    case B.WOOL_GRAY: return T.woolGray;
    case B.FARMLAND: return face === 0 ? T.farmland : T.dirt;
    case B.WHEAT_CROP: return T.wheat;
    case B.CARROT_CROP: return T.carrot;
    case B.MELON_CROP: return T.melon;
    case B.PUMPKIN_CROP: return T.pumpkin;
    case B.OVEN: return face === 2 ? T.oven : T.ovenTop;
    case B.CHEST: return T.chest;
    case B.LADDER: return T.ladder;
    case B.MENU: return face === 2 ? T.menu : T.planks;
    case B.REGISTER: return face === 2 ? T.register : T.registerTop;
    case B.OPEN_SIGN: return face === 2 ? T.openSign : T.planks;
    case B.FLOWERS: return T.flowers;
    case B.LAMP: return T.lamp;
    case B.IRON_BLOCK: return T.iron;
    case B.GOLD_BLOCK: return T.gold;
    case B.DIAMOND_BLOCK: return T.diamond;
    case B.OBSIDIAN: return T.obsidian;
    case B.DRAGON_SCALE: return T.dragon;
    case B.WATER: return T.water;
    case B.SAND: return T.sand;
    case B.BEDROCK: return T.bedrock;
    case B.DOOR: case B.DOOR_TOP: return T.door;
    case B.DESK: return face === 2 ? T.deskSide : T.planks;
    case B.TABLE: return face === 2 ? T.tableSide : T.planks;
    case B.DISPLAY: return face === 2 ? T.displaySide : face === 0 ? T.displayTop : T.planks;
    case B.PLANT: return T.plant;
    case B.PAINTING: return face === 2 ? T.painting : T.planks;
    case B.SHOP_SIGN: return face === 2 ? T.shopSign : T.planks;
  }
  return T.stone;
}
const crossBlock = (b: number) => isCrop(b) || b === B.FLOWERS || b === B.PLANT;

function makeAtlas() {
  const rows = Math.ceil(PAINT.length / TILES_X);
  const cv = document.createElement('canvas');
  cv.width = TILES_X * TS; cv.height = rows * TS;
  const c = cv.getContext('2d')!;
  PAINT.forEach((p, i) => {
    const sub = document.createElement('canvas'); sub.width = sub.height = TS;
    p(sub.getContext('2d')!, rng(1000 + i * 77));
    c.drawImage(sub, (i % TILES_X) * TS, Math.floor(i / TILES_X) * TS);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, rows };
}
function tileTexture(t: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = TS;
  PAINT[t](cv.getContext('2d')!, rng(1000 + t * 77));
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A little picture of an item for the hotbar and menus: a block's side, or '' (use the emoji). */
const iconCache = new Map<string, string>();
export function itemIcon(id: ItemId): string {
  const hit = iconCache.get(id);
  if (hit !== undefined) return hit;
  const d = ITEM[id];
  let url = '';
  if (d.block !== undefined && typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = cv.height = TS;
    const t = faceTile(d.block, 2);
    PAINT[t](cv.getContext('2d')!, rng(1000 + t * 77));
    url = cv.toDataURL();
  }
  iconCache.set(id, url);
  return url;
}

// normal, 4 corners, shade, which texture
const FACES: { n: [number, number, number]; c: [number, number, number][]; s: number; f: 0 | 1 | 2 }[] = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1, f: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, f: 1 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, f: 2 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, f: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, f: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, f: 2 },
];
const CROSS: [number, number, number][][] = [
  [[0.1, 0, 0.1], [0.9, 0, 0.9], [0.9, 1, 0.9], [0.1, 1, 0.1]],
  [[0.9, 0, 0.1], [0.1, 0, 0.9], [0.1, 1, 0.9], [0.9, 1, 0.1]],
];

// ---------- people ----------
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const matCache = new Map<string, THREE.MeshLambertMaterial>();
const mat = (c: string) => { let m = matCache.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); matCache.set(c, m); } return m; };
function part(c: string, w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D) {
  const m = new THREE.Mesh(boxGeo, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
function limb(c: string, w: number, h: number, x: number, y: number, parent: THREE.Object3D, z = 0, d = w) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  part(c, w, h, d, 0, -h / 2, 0, pivot);
  return pivot;
}
function textSprite(text: string, color = '#fff', bg = 'rgba(0,0,0,0.45)', scale = 0.5) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d')!;
  c.font = 'bold 40px system-ui, sans-serif';
  const w = Math.ceil(c.measureText(text).width) + 24;
  cv.width = w; cv.height = 56;
  c.font = 'bold 40px system-ui, sans-serif';
  if (bg) { c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, w, 56, 12); c.fill(); }
  c.fillStyle = color; c.textBaseline = 'middle'; c.fillText(text, 12, 30);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  s.scale.set(w / 56 * scale, scale, 1);
  return s;
}
function setSpriteText(s: THREE.Sprite, text: string, color = '#fff', scale = 0.5, bg = 'rgba(0,0,0,0.45)') {
  const n = textSprite(text || ' ', color, text ? bg : '', scale);
  (s.material as THREE.SpriteMaterial).map?.dispose();
  (s.material as THREE.SpriteMaterial).map = (n.material as THREE.SpriteMaterial).map;
  s.material.needsUpdate = true;
  s.scale.copy(n.scale);
  s.visible = !!text;
}

interface Body3 { g: THREE.Group; head: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; crown?: THREE.Object3D; handR?: THREE.Object3D; held?: THREE.Mesh; wings?: THREE.Object3D[] }
interface Avatar extends Body3 { label: THREE.Sprite; icon: THREE.Sprite; key: string; iconKey: string; x: number; y: number; z: number; yaw: number; pitch: number; walk: number; lx: number; lz: number; look: number; kind: number; heldId: number; /** Built from their own My Character. */ known?: boolean }

const SKINS = ['#f1c9a5', '#e0ac7e', '#c68a5c', '#8d5a3b', '#f5d6c0', '#b77b52'];
const SHIRTS = ['#4f8ad8', '#d85a5a', '#6ab04c', '#e2a53b', '#9b6bd1', '#3bb5a8', '#e07ab0', '#7a8a9a'];
const HAIR = ['#3a2412', '#6b3f1d', '#d9b45a', '#1e1e1e', '#a0522d', '#e8e0d0'];

/** Someone's character as a townsperson. Faces -z. */
function person(c: Character): Body3 {
  const { inner, ...rest } = buildBlockAvatar(c);
  const g = new THREE.Group();
  g.add(inner);
  return { g, ...rest };
}
function hat(b: Body3, kind: string) {
  const h = b.crown ?? b.head;
  if (kind === 'chef') { part('#ffffff', 0.5, 0.12, 0.5, 0, 0.56, 0, h); part('#ffffff', 0.56, 0.32, 0.56, 0, 0.78, 0, h); }
  else if (kind === 'farmer') { part('#e3c25a', 0.86, 0.05, 0.86, 0, 0.55, 0, h); part('#d4b04a', 0.5, 0.18, 0.5, 0, 0.66, 0, h); part('#c0392b', 0.52, 0.05, 0.52, 0, 0.6, 0, h); }
  else if (kind === 'cashier') { part('#2f6fd0', 0.56, 0.1, 0.56, 0, 0.56, 0, h); part('#2f6fd0', 0.5, 0.04, 0.24, 0, 0.53, -0.36, h); }
  else if (kind === 'boss') { part('#1e1e1e', 0.62, 0.04, 0.62, 0, 0.54, 0, h); part('#1e1e1e', 0.44, 0.42, 0.44, 0, 0.77, 0, h); part('#c0392b', 0.45, 0.06, 0.45, 0, 0.6, 0, h); }
  else if (kind === 'seeker') part('#f4ecd0', 0.3, 0.2, 0.04, 0, 0.05, -0.1, b.handR ?? b.armR);
}
function apron(b: Body3, color: string) { part(color, 0.42, 0.42, 0.03, 0, 0.72, -0.185, b.g); }

/** Someone from town, the same on every screen. Hats and aprons come from their job. */
function townsperson(look: number): Character {
  const r = rng(look + 7);
  const one = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  return {
    ...randomCharacter(r), skin: one(SKINS), hairColor: one(HAIR), shirtColor: one(SHIRTS), pantsColor: one(['#3a4a6a', '#5a4030', '#2a2a2a', '#4a6a3a']),
    shoes: one(['#2a2a2a', '#5a3a24', '#f4f4f4']), hat: r() < 0.6 ? 'none' : one(['cap', 'beanie']), hatColor: one(['#c0392b', '#2f6fd0', '#e3c25a', '#6ab04c']), cape: 'none', necklace: 'none',
  };
}

const GUARD_COLORS = ['#8d8f94', '#d8d8dc', '#f2c63a', '#5fe8e0', '#6a2fa0'];
function guard(look: number): Body3 {
  const c = GUARD_COLORS[Math.floor(look / 100000) % 5] ?? '#8d8f94';
  const b = person({ ...townsperson(look), hat: 'none', shirt: 'hoodie', shirtColor: c, pants: 'pants', pantsColor: '#3a3a44', shoes: '#2a2a2a' });
  part(c, 0.6, 0.2, 0.6, 0, 0.5, 0, b.crown!); // a helmet
  part(c, 0.58, 0.34, 0.42, 0, 0.9, 0, b.g); // a chestplate
  const club = new THREE.Mesh(boxGeo, mat('#6b4a2a')); club.scale.set(0.1, 0.7, 0.1); club.position.set(0, 0.2, -0.08); b.handR!.add(club);
  return b;
}
function dragon(): Body3 {
  const g = new THREE.Group();
  const P = '#7a3ab8', L = '#c79bf0', E = '#ffcf3a';
  part(P, 0.9, 0.8, 1.8, 0, 0.9, 0.2, g);
  part(L, 0.7, 0.2, 1.4, 0, 0.55, 0.2, g);
  const head = new THREE.Group(); head.position.set(0, 1.3, -0.8); g.add(head);
  part(P, 0.7, 0.6, 0.7, 0, 0.1, -0.2, head);
  part(P, 0.5, 0.3, 0.5, 0, -0.05, -0.75, head);
  for (const sx of [-1, 1]) { part(E, 0.12, 0.12, 0.05, sx * 0.2, 0.25, -0.56, head); part('#f4ecd0', 0.08, 0.3, 0.08, sx * 0.22, 0.5, 0, head); }
  const tail = new THREE.Group(); tail.position.set(0, 0.9, 1.1); g.add(tail); part(P, 0.4, 0.4, 1.2, 0, 0, 0.6, tail); part(P, 0.2, 0.2, 0.6, 0, 0, 1.4, tail);
  const wings: THREE.Object3D[] = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(sx * 0.45, 1.2, 0.1); g.add(wing);
    part(L, 1.4, 0.06, 1.0, sx * 0.7, 0, 0, wing);
    wings.push(wing);
  }
  const legs: THREE.Object3D[] = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) legs.push(limb(P, 0.22, 0.5, sx * 0.3, 0.55, g, sz * 0.55));
  return { g, head, armL: legs[0], armR: legs[1], legL: legs[2], legR: legs[3], wings };
}

export interface PlayerView { id: number; x: number; y: number; z: number; yaw: number; pitch: number; held: number; loot: number; name: string; look?: Character; color: number }

export class Renderer {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam: THREE.PerspectiveCamera;
  private mat: THREE.MeshBasicMaterial;
  private waterMat: THREE.MeshBasicMaterial;
  private doorMat: THREE.MeshLambertMaterial;
  private atlasRows: number;
  private sections = new Map<number, { solid: THREE.Mesh | null; water: THREE.Mesh | null }>();
  private dirty = new Set<number>();
  private doorMeshes = new Map<number, THREE.Group>();
  private players = new Map<number, Avatar>();
  private npcs = new Map<number, Avatar>();
  private ovenTags = new Map<number, THREE.Sprite>();
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private viewItem: THREE.Mesh;
  private viewArm: THREE.Mesh;
  swing = 0;
  viewHeld: ItemId | null = null;

  constructor(private canvas: HTMLCanvasElement, private w: World) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.r.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = SKY.clone();
    this.scene.fog = new THREE.Fog(SKY.clone(), 50, 95);
    this.cam = new THREE.PerspectiveCamera(75, 1, 0.05, 140);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#8a7a60', 1.7));
    const sun = new THREE.DirectionalLight('#fff4dc', 1.3); sun.position.set(30, 60, 20); this.scene.add(sun);
    const atlas = makeAtlas();
    this.atlasRows = atlas.rows;
    this.mat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, alphaTest: 0.3, side: THREE.DoubleSide });
    this.waterMat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
    this.doorMat = new THREE.MeshLambertMaterial({ map: tileTexture(T.door) });
    w.onChange = (x, y, z) => {
      const add = (cx: number, sy: number, cz: number) => { if (cx >= 0 && cz >= 0 && sy >= 0 && cx < NCX && cz < NCZ && sy < NSY) this.dirty.add(this.key(cx, sy, cz)); };
      add(x >> 4, y >> 4, z >> 4);
      if ((x & 15) === 0) add((x >> 4) - 1, y >> 4, z >> 4);
      if ((x & 15) === 15) add((x >> 4) + 1, y >> 4, z >> 4);
      if ((z & 15) === 0) add(x >> 4, y >> 4, (z >> 4) - 1);
      if ((z & 15) === 15) add(x >> 4, y >> 4, (z >> 4) + 1);
      if ((y & 15) === 0) add(x >> 4, (y >> 4) - 1, z >> 4);
      if ((y & 15) === 15) add(x >> 4, (y >> 4) + 1, z >> 4);
      for (let sy = (y >> 4) - 1; sy >= 0; sy--) add(x >> 4, sy, z >> 4);
    };
    w.onDoor = (i) => this.syncDoor(i);
    for (const i of w.doors.keys()) this.syncDoor(i);
    for (let k = 0; k < NCX * NCZ * NSY; k++) this.dirty.add(k);
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#111' }));
    this.outline.visible = false; this.scene.add(this.outline);
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    this.crack.visible = false; this.scene.add(this.crack);
    this.viewItem = new THREE.Mesh(boxGeo, mat('#ccc'));
    this.viewArm = new THREE.Mesh(boxGeo, mat('#f1c9a5'));
    this.viewArm.scale.set(0.18, 0.18, 0.6);
    this.cam.add(this.viewItem, this.viewArm);
    this.resize();
  }

  private key(cx: number, sy: number, cz: number) { return (cz * NCX + cx) * NSY + sy; }

  private buildSection(k: number) {
    const sy = k % NSY, ci = Math.floor(k / NSY), cx = ci % NCX, cz = Math.floor(ci / NCX);
    const w = this.w;
    const x0 = cx * CH, z0 = cz * CH, y0 = sy * CH;
    const x1 = Math.min(W, x0 + CH), z1 = Math.min(D, z0 + CH), y1 = Math.min(H, y0 + CH);
    const S = { pos: [] as number[], uv: [] as number[], col: [] as number[], idx: [] as number[] };
    const L = { pos: [] as number[], uv: [] as number[], col: [] as number[], idx: [] as number[] };
    const tw = 1 / TILES_X, th = 1 / this.atlasRows;
    const data = w.data;
    const quad = (G: typeof S, t: number, corners: [number, number, number][], x: number, y: number, z: number, shade: number, top = 1) => {
      const u0 = (t % TILES_X) * tw, v0 = 1 - (Math.floor(t / TILES_X) + 1) * th;
      const base = G.pos.length / 3;
      for (const c of corners) G.pos.push(x + c[0], y + c[1] * top, z + c[2]);
      G.uv.push(u0, v0, u0 + tw, v0, u0 + tw, v0 + th, u0, v0 + th);
      for (let q = 0; q < 4; q++) G.col.push(shade, shade, shade);
      G.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const b = data[w.idx(x, y, z)];
      if (b === B.AIR || b === B.DOOR || b === B.DOOR_TOP) continue;
      if (crossBlock(b)) {
        const t = faceTile(b, 2), sh = w.sky(x, y, z) ? 1 : 0.6;
        for (const c of CROSS) quad(S, t, c, x, y, z, sh);
        continue;
      }
      const water = b === B.WATER;
      const out = water ? L : S;
      const lamp = b === B.LAMP;
      for (const f of FACES) {
        const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
        const n = w.peek(nx, ny, nz);
        if (ny < 0) continue;
        if (water) { if (n === b || !seeThrough(n)) continue; }
        else if (!seeThrough(n) || (n === b && b !== B.LADDER)) continue;
        const top = water && f.n[1] !== -1 && w.peek(x, y + 1, z) !== b ? 0.88 : 1;
        const shade = lamp ? 1 : f.s * (w.sky(nx, ny, nz) ? 1 : 0.5);
        quad(out, faceTile(b, f.f), f.c, x, y, z, shade, top);
      }
    }
    const old = this.sections.get(k);
    if (old) for (const m of [old.solid, old.water]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    const mk = (G: typeof S, m: THREE.Material) => {
      if (!G.pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(G.pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(G.col, 3));
      g.setIndex(G.idx);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, m);
      this.scene.add(mesh);
      return mesh;
    };
    this.sections.set(k, { solid: mk(S, this.mat), water: mk(L, this.waterMat) });
  }

  private syncDoor(i: number) {
    const old = this.doorMeshes.get(i);
    if (old) { this.scene.remove(old); this.doorMeshes.delete(i); }
    const d = this.w.doors.get(i);
    const { x, y, z } = this.w.xyz(i);
    if (!d || this.w.peek(x, y, z) !== B.DOOR) return;
    const g = new THREE.Group();
    // the hinge is at one corner; the panel swings 90° open
    const hinge = new THREE.Group();
    const panel = new THREE.Mesh(boxGeo, this.doorMat);
    panel.scale.set(1, 2, 0.14); panel.position.set(0.5, 1, 0);
    const knob = new THREE.Mesh(boxGeo, mat('#f2d13a')); knob.scale.set(0.08, 0.08, 0.2); knob.position.set(0.85, 0.95, 0);
    hinge.add(panel, knob);
    hinge.rotation.y = d.open ? -Math.PI / 2 : 0;
    const along = d.dir % 2 === 0;
    g.position.set(x + (along ? 0 : 0.07), y, z + (along ? 0.07 : 1));
    g.rotation.y = along ? 0 : Math.PI / 2;
    g.add(hinge);
    this.scene.add(g);
    this.doorMeshes.set(i, g);
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }
  setCamera(x: number, y: number, z: number, yaw: number, pitch: number) {
    this.cam.position.set(x, y + EYE, z);
    this.cam.rotation.set(pitch, yaw, 0);
  }
  setTarget(hit: { x: number; y: number; z: number } | null, crack: number) {
    this.outline.visible = !!hit;
    this.crack.visible = !!hit && crack > 0;
    if (hit) {
      this.outline.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
      this.crack.position.copy(this.outline.position);
      (this.crack.material as THREE.MeshBasicMaterial).opacity = crack * 0.6;
    }
  }

  private makePerson(kind: number, look: number, color = 0, mine?: Character): Avatar {
    let b: Body3;
    if (kind === -1) {
      const c = COLORS[color];
      const who = mine ? cleanCharacter(mine) : randomCharacter(rng(look * 131 + 9000));
      b = person({ ...who, shirtColor: c.color, pantsColor: c.dark, capeColor: c.dark });
      part('#ffffff', 0.42, 0.42, 0.03, 0, 0.72, -0.185, b.g); // a baker's apron
      const held = new THREE.Mesh(boxGeo, mat('#ccc')); held.position.set(0, 0, -0.1); held.visible = false; b.handR!.add(held); b.held = held;
    } else if (kind === NPC_KIND.guard) b = guard(look);
    else if (kind === NPC_KIND.dragon) b = dragon();
    else {
      const working = kind === NPC_KIND.worker || kind === NPC_KIND.baker || kind === NPC_KIND.keeper;
      const who = townsperson(look);
      b = person(working ? { ...who, hat: 'none' } : who);
      if (kind === NPC_KIND.worker) {
        const job = ['farmer', 'chef', 'cashier', 'boss'][Math.floor(look / 1000) - 1] ?? 'chef';
        hat(b, job);
        if (job === 'chef') apron(b, '#ffffff');
        if (job === 'farmer') apron(b, '#4a6a9a');
        if (job === 'cashier') apron(b, '#2f6fd0');
        if (job === 'boss') part('#c0392b', 0.08, 0.3, 0.03, 0, 0.9, -0.185, b.g);
      } else if (kind === NPC_KIND.baker) { hat(b, 'chef'); apron(b, '#ffffff'); }
      else if (kind === NPC_KIND.keeper) { hat(b, 'boss'); apron(b, '#3a8a4a'); }
    }
    const label = textSprite(' ', '#fff', '', 0.3); label.position.y = kind === NPC_KIND.dragon ? 2.6 : 2.15; label.visible = false; b.g.add(label);
    const icon = textSprite(' ', '#222', '', 0.55); icon.position.y = kind === NPC_KIND.dragon ? 3.1 : 2.6; icon.visible = false; b.g.add(icon);
    return { ...b, label, icon, key: '', iconKey: '', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, walk: 0, lx: 0, lz: 0, look, kind, heldId: -2 };
  }

  syncPlayers(ps: PlayerView[], me: number) {
    const seen = new Set<number>();
    for (const p of ps) {
      if (p.id === me) continue;
      seen.add(p.id);
      let a = this.players.get(p.id);
      if (a && (a.look !== p.color || (p.look && !a.known))) { this.scene.remove(a.g); this.players.delete(p.id); a = undefined; }
      if (!a) { a = this.makePerson(-1, p.color, p.color, p.look); a.known = !!p.look; this.players.set(p.id, a); this.scene.add(a.g); a.g.position.set(p.x, p.y, p.z); }
      a.x = p.x; a.y = p.y; a.z = p.z; a.yaw = p.yaw; a.pitch = p.pitch;
      if (a.held && a.heldId !== p.held) {
        a.heldId = p.held;
        const id = p.held >= 0 ? (Object.keys(ITEM) as ItemId[])[p.held] : undefined;
        a.held.visible = !!id;
        if (id) { a.held.material = mat(ITEM[id].color); const s = ITEM[id].kind === 'tool' || ITEM[id].kind === 'weapon' ? [0.08, 0.5, 0.08] : [0.22, 0.22, 0.22]; a.held.scale.set(s[0], s[1], s[2]); }
      }
      const key = `${p.name}|${p.loot}`;
      if (a.key !== key) { a.key = key; setSpriteText(a.label, p.loot ? `${p.name} 💎${p.loot}` : p.name, COLORS[p.color].color, 0.32); }
    }
    for (const [id, a] of this.players) if (!seen.has(id)) { this.scene.remove(a.g); this.players.delete(id); }
  }

  syncNpcs(list: NSnap[]) {
    const seen = new Set<number>();
    for (const [id, kind, x, y, z, yaw, look, icon, label] of list) {
      seen.add(id);
      let a = this.npcs.get(id);
      if (a && (a.kind !== kind || a.look !== look)) { this.scene.remove(a.g); this.npcs.delete(id); a = undefined; }
      if (!a) { a = this.makePerson(kind, look); this.npcs.set(id, a); this.scene.add(a.g); a.g.position.set(x, y, z); }
      a.x = x; a.y = y; a.z = z; a.yaw = yaw;
      if (a.key !== label) { a.key = label; setSpriteText(a.label, label, kind === NPC_KIND.guard || kind === NPC_KIND.dragon ? '#ffb0b0' : '#fff', 0.28); }
      if (a.iconKey !== icon) { a.iconKey = icon; setSpriteText(a.icon, icon, '#222', 0.55, 'rgba(255,255,255,0.9)'); }
    }
    for (const [id, a] of this.npcs) if (!seen.has(id)) { this.scene.remove(a.g); this.npcs.delete(id); }
  }

  setOvens(list: OSnap[]) {
    const seen = new Set<number>();
    for (const [i, r, f] of list) {
      seen.add(i);
      let s = this.ovenTags.get(i);
      if (!s) { s = textSprite(' ', '#fff', '', 0.4); const c = this.w.xyz(i); s.position.set(c.x + 0.5, c.y + 1.5, c.z + 0.5); this.scene.add(s); this.ovenTags.set(i, s); s.userData.k = ''; }
      const rec = RECIPES[r];
      const k = `🔥 ${rec ? ITEM[rec.id].icon : ''} ${Math.round(f * 100)}%`;
      if (s.userData.k !== k) { s.userData.k = k; setSpriteText(s, k, '#fff', 0.4, 'rgba(200,80,0,0.75)'); }
    }
    for (const [i, s] of this.ovenTags) if (!seen.has(i)) { this.scene.remove(s); this.ovenTags.delete(i); }
  }

  render(dt: number) {
    const t0 = performance.now();
    if (this.dirty.size) {
      // nearest first
      const p = this.cam.position;
      const list = [...this.dirty].map((k) => {
        const sy = k % NSY, ci = Math.floor(k / NSY), cx = ci % NCX, cz = Math.floor(ci / NCX);
        return [k, Math.hypot((cx + 0.5) * CH - p.x, (sy + 0.5) * CH - p.y, (cz + 0.5) * CH - p.z)] as const;
      }).sort((a, b) => a[1] - b[1]);
      for (const [k] of list) {
        this.dirty.delete(k);
        this.buildSection(k);
        if (performance.now() - t0 > 8) break;
      }
    }
    const now = performance.now() / 1000;
    const anim = (a: Avatar, k: number) => {
      const g = a.g;
      g.position.x += (a.x - g.position.x) * k; g.position.y += (a.y - g.position.y) * k; g.position.z += (a.z - g.position.z) * k;
      let dy = a.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * k;
      a.head.rotation.x = -a.pitch;
      const sp = Math.hypot(g.position.x - a.lx, g.position.z - a.lz) / Math.max(dt, 1e-3);
      a.lx = g.position.x; a.lz = g.position.z;
      a.walk += dt * Math.min(sp, 6) * 2.4;
      const s = Math.sin(a.walk) * Math.min(1, sp / 2.5) * 0.8;
      a.legL.rotation.x = s; a.legR.rotation.x = -s;
      a.armL.rotation.x = -s * 0.7; a.armR.rotation.x = s * 0.7 - (a.heldId >= 0 ? 0.35 : 0);
      if (a.wings) { const f = Math.sin(now * 9) * 0.6; a.wings[0].rotation.z = f; a.wings[1].rotation.z = -f; }
    };
    const k = Math.min(1, dt * 14);
    for (const a of this.players.values()) anim(a, k);
    for (const a of this.npcs.values()) anim(a, 1);
    this.swing = Math.max(0, this.swing - dt * 5);
    const sw = Math.sin(this.swing * Math.PI);
    const id = this.viewHeld;
    this.viewItem.visible = !!id;
    if (id) {
      const d = ITEM[id];
      this.viewItem.material = mat(d.color);
      if (d.kind === 'tool' || d.kind === 'weapon') this.viewItem.scale.set(0.05, 0.36, 0.05); else this.viewItem.scale.set(0.2, 0.2, 0.2);
    }
    this.viewItem.position.set(0.45 - sw * 0.15, -0.42 + sw * 0.12, -0.75 - sw * 0.2);
    this.viewItem.rotation.set(-0.3 - sw * 0.9, -0.4, 0);
    this.viewArm.position.set(0.5 - sw * 0.1, -0.55 + sw * 0.1, -0.55 - sw * 0.2);
    this.viewArm.rotation.set(-0.2 - sw * 0.8, -0.3, 0);
    this.viewArm.visible = !id;
    this.r.render(this.scene, this.cam);
  }

  /** A person under the crosshair (for talking to job seekers): the npc id, or -1. */
  pickNpc(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
    let best = -1, bt = max;
    for (const [id, a] of this.npcs) {
      const p = a.g.position;
      // a box 0.8 wide, 1.9 tall
      const min = [p.x - 0.4, p.y, p.z - 0.4], mx = [p.x + 0.4, p.y + 1.9, p.z + 0.4];
      const o = [ox, oy, oz], d = [dx, dy, dz];
      let t0 = 0, t1 = Infinity, hit = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(d[i]) < 1e-9) { if (o[i] < min[i] || o[i] > mx[i]) { hit = false; break; } continue; }
        let a1 = (min[i] - o[i]) / d[i], b1 = (mx[i] - o[i]) / d[i];
        if (a1 > b1) [a1, b1] = [b1, a1];
        t0 = Math.max(t0, a1); t1 = Math.min(t1, b1);
        if (t0 > t1) { hit = false; break; }
      }
      if (hit && t0 < bt) { bt = t0; best = id; }
    }
    return best;
  }

  dispose() {
    this.mat.map?.dispose(); this.mat.dispose(); this.waterMat.dispose(); this.doorMat.map?.dispose(); this.doorMat.dispose();
    for (const s of this.sections.values()) for (const m of [s.solid, s.water]) m?.geometry.dispose();
    this.r.dispose();
    this.r.forceContextLoss();
  }
}
