// Draws Steal! in 3D with three.js, the Bed Wars way: blocky land made from little pixel textures,
// blocky people, animals and monsters. The world is too big to draw at once, so it's cut into 16-block
// cubes that are only built near the camera (and thrown away again when you walk off).
import * as THREE from 'three';
import { B, CH, EYE, H, NCX, NCZ, W, D, World, liquid, seeThrough } from './world';
import { COLORS, FLAG, MFLAG, MOB, MOB_KINDS, daylight, type MobKind, type MobView, type PlayerView, type Snap } from './sim';
import { ITEM_IDS, itemDef, type ItemId } from './items';

const TS = 16; // texture tile size in pixels
const TILES_X = 8;
const NSY = Math.ceil(H / CH);
const RD = 76; // how far you can see
const DAY_SKY = new THREE.Color('#8fc8ff'), NIGHT_SKY = new THREE.Color('#0a0f2a'), WATER_FOG = new THREE.Color('#1d3f7a');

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
const ore = (spot: string): Painter => (c, r) => {
  noisy('#8d8f94', 22, '#6c6e72', 0.12)(c, r);
  for (let i = 0; i < 6; i++) { const x = Math.floor(r() * 13), y = Math.floor(r() * 13); c.fillStyle = spot; c.fillRect(x, y, 3, 2); c.fillRect(x + 1, y + 2, 1, 1); }
};
const PAINT: Painter[] = [];
const T: Record<string, number> = {};
function tile(name: string, p: Painter) { T[name] = PAINT.length; PAINT.push(p); }
tile('grass', noisy('#5fae3e', 22));
tile('grassSide', (c, r) => { for (let x = 0; x < TS; x++) { const h = 3 + Math.floor(r() * 3); for (let y = 0; y < TS; y++) { c.fillStyle = y < h ? (r() < 0.5 ? '#5fae3e' : '#559c37') : r() < 0.5 ? '#7b5032' : '#946340'; c.fillRect(x, y, 1, 1); } } });
tile('dirt', noisy('#8a5a35', 25));
tile('stone', noisy('#8d8f94', 22, '#6c6e72', 0.12));
tile('sand', noisy('#e3d79a', 12, '#cfc184', 0.15));
tile('gravel', (c, r) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { c.fillStyle = ['#8b8580', '#6f6a66', '#a39d97', '#7d7772'][Math.floor(r() * 4)]; c.fillRect(x, y, 1, 1); } });
tile('log', (c, r) => { noisy('#6b4a2a', 16)(c, r); c.fillStyle = '#4e351c'; for (const x of [2, 6, 11, 14]) c.fillRect(x, 0, 1, TS); });
tile('logTop', (c, r) => { noisy('#b0884f', 10)(c, r); c.strokeStyle = '#8a6535'; c.strokeRect(2.5, 2.5, 11, 11); c.strokeRect(5.5, 5.5, 5, 5); });
tile('leaves', (c, r) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { if (r() < 0.18) continue; c.fillStyle = r() < 0.5 ? '#3f8a2e' : '#2f7224'; c.fillRect(x, y, 1, 1); } });
tile('planks', (c, r) => { noisy('#b88a4f', 12)(c, r); c.fillStyle = '#7d5a2e'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * TS), i * 4, 1, 3); });
tile('water', (c, r) => { noisy('#3f78c8', 10)(c, r); c.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * 12), Math.floor(r() * TS), 4, 1); });
tile('lava', (c, r) => { noisy('#f06a12', 18, '#ffd23a', 0.12)(c, r); c.fillStyle = 'rgba(160,30,0,0.5)'; for (let i = 0; i < 5; i++) c.fillRect(Math.floor(r() * 12), Math.floor(r() * TS), 4, 1); });
tile('coal', ore('#1e1e1e'));
tile('iron', ore('#d8af93'));
tile('gold', ore('#f6d73c'));
tile('diamond', ore('#5fe8e0'));
tile('snow', noisy('#f4f6fa', 6));
tile('snowSide', (c, r) => { noisy('#8d8f94', 20)(c, r); c.fillStyle = '#f4f6fa'; for (let x = 0; x < TS; x++) c.fillRect(x, 0, 1, 3 + Math.floor(r() * 2)); });
tile('cane', (c, r) => { c.clearRect(0, 0, TS, TS); for (const x of [2, 7, 12]) { c.fillStyle = '#8fd16a'; c.fillRect(x, 0, 2, TS); c.fillStyle = '#6aa84a'; c.fillRect(x, Math.floor(r() * 4) + 4, 2, 1); c.fillRect(x, Math.floor(r() * 4) + 11, 2, 1); } });
tile('glass', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = 'rgba(220,240,255,0.95)'; c.fillRect(0, 0, TS, 1); c.fillRect(0, 15, TS, 1); c.fillRect(0, 0, 1, TS); c.fillRect(15, 0, 1, TS); c.fillRect(3, 3, 2, 1); c.fillRect(4, 4, 1, 1); });
tile('tableTop', (c, r) => { noisy('#b88a4f', 12)(c, r); c.strokeStyle = '#6e4a22'; c.strokeRect(0.5, 0.5, 15, 15); c.beginPath(); c.moveTo(8, 1); c.lineTo(8, 15); c.moveTo(1, 8); c.lineTo(15, 8); c.stroke(); });
tile('tableSide', (c, r) => { noisy('#9c6b35', 12)(c, r); c.fillStyle = '#6e4a22'; c.fillRect(0, 0, TS, 3); c.fillStyle = '#c0c0c0'; c.fillRect(3, 6, 3, 6); c.fillStyle = '#7a5530'; c.fillRect(10, 5, 2, 8); });
tile('furnace', (c, r) => { noisy('#6f7076', 16)(c, r); c.fillStyle = '#2a2a2a'; c.fillRect(4, 8, 8, 6); c.fillStyle = '#ff8a1a'; c.fillRect(5, 11, 6, 2); c.strokeStyle = '#4a4a4f'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('furnaceTop', noisy('#6f7076', 16));
tile('chest', (c, r) => { noisy('#a8742f', 10)(c, r); c.fillStyle = '#5a3a14'; c.fillRect(0, 6, TS, 1); c.strokeStyle = '#5a3a14'; c.strokeRect(0.5, 0.5, 15, 15); c.fillStyle = '#f2d13a'; c.fillRect(7, 5, 2, 4); });
tile('brick', (c, r) => { noisy('#a65a42', 14)(c, r); c.fillStyle = '#c9c0b0'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); for (let row = 0; row < 4; row++) for (const x of row % 2 ? [3, 11] : [7, 15]) c.fillRect(x, row * 4, 1, 3); });
tile('wool', noisy('#eeeeee', 10));
tile('obsidian', (c, r) => { noisy('#1c1430', 30)(c, r); for (let i = 0; i < 10; i++) { c.fillStyle = '#4b2f7a'; c.fillRect(Math.floor(r() * TS), Math.floor(r() * TS), 2, 1); } });
tile('bedrock', noisy('#4a4a4a', 40, '#222', 0.25));

function faceTile(b: number, face: 0 | 1 | 2): number {
  switch (b) {
    case B.GRASS: return face === 0 ? T.grass : face === 1 ? T.dirt : T.grassSide;
    case B.DIRT: return T.dirt;
    case B.STONE: return T.stone;
    case B.SAND: return T.sand;
    case B.GRAVEL: return T.gravel;
    case B.LOG: return face === 2 ? T.log : T.logTop;
    case B.LEAVES: return T.leaves;
    case B.PLANKS: return T.planks;
    case B.WATER: return T.water;
    case B.LAVA: return T.lava;
    case B.COAL_ORE: return T.coal;
    case B.IRON_ORE: return T.iron;
    case B.GOLD_ORE: return T.gold;
    case B.DIAMOND_ORE: return T.diamond;
    case B.SNOW: return face === 0 ? T.snow : face === 1 ? T.stone : T.snowSide;
    case B.CANE: return T.cane;
    case B.GLASS: return T.glass;
    case B.TABLE: return face === 0 ? T.tableTop : face === 1 ? T.planks : T.tableSide;
    case B.FURNACE: return face === 2 ? T.furnace : T.furnaceTop;
    case B.CHEST: return T.chest;
    case B.BRICK: return T.brick;
    case B.WOOL: return T.wool;
    case B.OBSIDIAN: return T.obsidian;
    case B.BEDROCK: return T.bedrock;
  }
  return T.stone;
}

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

/** A little pixel picture of a tool. */
function paintTool(c: CanvasRenderingContext2D, kind: string, head: string) {
  c.clearRect(0, 0, TS, TS);
  const px = (x: number, y: number, col: string) => { c.fillStyle = col; c.fillRect(x, y, 1, 1); };
  // the handle, corner to corner
  for (let i = 0; i < 10; i++) { px(3 + i, 12 - i, '#7a5530'); px(4 + i, 12 - i, '#5a3b20'); }
  if (kind === 'sword') { c.fillStyle = '#5a3b20'; for (let i = 0; i < 4; i++) px(2 + i, 13 - i, '#5a3b20'); for (let i = 0; i < 10; i++) { px(5 + i, 10 - i, head); px(6 + i, 10 - i, head); px(5 + i, 9 - i, head); } px(3, 9, '#5a3b20'); px(6, 12, '#5a3b20'); }
  else if (kind === 'pick') { for (let i = 0; i < 9; i++) { px(4 + i, 2 + Math.round(Math.abs(i - 4) * 0.4), head); px(4 + i, 3 + Math.round(Math.abs(i - 4) * 0.4), head); } }
  else if (kind === 'axe') { c.fillStyle = head; c.fillRect(9, 1, 5, 6); c.fillRect(8, 2, 1, 3); }
  else if (kind === 'shovel') { c.fillStyle = head; c.fillRect(10, 1, 5, 5); c.fillRect(11, 6, 3, 1); }
}

/** A canvas picture of an item, for the hotbar and the crafting list ('' means use the emoji). */
const iconCache = new Map<string, string>();
export function itemIcon(id: ItemId): string {
  const hit = iconCache.get(id);
  if (hit !== undefined) return hit;
  const d = itemDef(id);
  let url = '';
  const cv = document.createElement('canvas'); cv.width = cv.height = TS;
  const c = cv.getContext('2d')!;
  if (d.block !== undefined) { PAINT[faceTile(d.block, 2)](c, rng(5)); url = cv.toDataURL(); }
  else if (d.tool) { paintTool(c, d.tool, d.color ?? '#ccc'); url = cv.toDataURL(); }
  iconCache.set(id, url);
  return url;
}

// FACES: normal, 4 corners, shade, which texture
const FACES: { n: [number, number, number]; c: [number, number, number][]; s: number; f: 0 | 1 | 2 }[] = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1, f: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, f: 1 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, f: 2 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, f: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, f: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, f: 2 },
];

// ---------- people, animals and monsters ----------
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
  c.fillStyle = bg; c.beginPath(); c.roundRect(0, 0, w, 56, 12); c.fill();
  c.fillStyle = color; c.textBaseline = 'middle'; c.fillText(text, 12, 30);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  s.scale.set(w / 56 * scale, scale, 1);
  return s;
}
function setSpriteText(s: THREE.Sprite, text: string, color = '#fff', scale = 0.5) {
  const n = textSprite(text, color, undefined, scale);
  (s.material as THREE.SpriteMaterial).map?.dispose();
  (s.material as THREE.SpriteMaterial).map = (n.material as THREE.SpriteMaterial).map;
  s.material.needsUpdate = true;
  s.scale.copy(n.scale);
}

function heldLook(m: THREE.Mesh, id: ItemId | null) {
  m.visible = !!id;
  if (!id) return;
  const d = itemDef(id);
  m.material = mat(d.color ?? '#ccc');
  if (d.tool === 'sword') m.scale.set(0.08, 0.7, 0.14);
  else if (d.tool) m.scale.set(0.08, 0.6, 0.3);
  else if (d.block !== undefined) m.scale.set(0.3, 0.3, 0.3);
  else if (id === 'bow') m.scale.set(0.06, 0.7, 0.2);
  else if (id === 'shield') m.scale.set(0.05, 0.5, 0.4);
  else m.scale.set(0.2, 0.2, 0.2);
}

interface Avatar { inner: THREE.Group; shield: THREE.Mesh; bubble: THREE.Sprite | null; bubbleT: number; shieldUp: boolean; crouch: boolean; g: THREE.Group; head: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; held: THREE.Mesh; label: THREE.Sprite; color: number; armor: number; armorMeshes: THREE.Mesh[]; x: number; y: number; z: number; yaw: number; pitch: number; walk: number; swing: number; lx: number; lz: number; heldId: number; key: string }
interface MobAvatar { g: THREE.Group; legs: THREE.Object3D[]; head: THREE.Object3D | null; kind: MobKind; x: number; y: number; z: number; yaw: number; walk: number; lx: number; lz: number; hurt: boolean; tag: THREE.Sprite | null; tamed: boolean; mats: THREE.Mesh[] }

/** A blocky model for each kind of animal or monster. Faces -z. */
function makeMob(kind: MobKind): MobAvatar {
  const g = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  let head: THREE.Object3D | null = null;
  const four = (c: string, w: number, h: number, sx: number, sz: number, y: number) => { for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) legs.push(limb(c, w, h, a * sx, y, g, b * sz)); };
  switch (kind) {
    case 'chicken': {
      part('#fbfaf4', 0.4, 0.35, 0.5, 0, 0.45, 0, g);
      head = new THREE.Group(); head.position.set(0, 0.7, -0.25); g.add(head);
      part('#fbfaf4', 0.25, 0.3, 0.22, 0, 0, 0, head); part('#f5a623', 0.12, 0.08, 0.12, 0, 0, -0.16, head); part('#e8302a', 0.06, 0.1, 0.06, 0, -0.1, -0.14, head);
      part('#111', 0.04, 0.04, 0.02, -0.09, 0.05, -0.115, head); part('#111', 0.04, 0.04, 0.02, 0.09, 0.05, -0.115, head);
      legs.push(limb('#f5a623', 0.06, 0.28, -0.1, 0.28, g), limb('#f5a623', 0.06, 0.28, 0.1, 0.28, g));
      break;
    }
    case 'cow': case 'pig': {
      const cow = kind === 'cow';
      const body = cow ? '#3a2a20' : '#f2a0a8';
      part(body, 0.8, cow ? 0.65 : 0.55, 1.2, 0, cow ? 0.95 : 0.6, 0, g);
      if (cow) { part('#f4f4f4', 0.82, 0.3, 0.4, 0, 1.05, 0.2, g); part('#f4f4f4', 0.82, 0.25, 0.3, 0, 0.85, -0.3, g); }
      head = new THREE.Group(); head.position.set(0, cow ? 1.15 : 0.7, -0.7); g.add(head);
      part(body, 0.55, 0.5, 0.4, 0, 0, 0, head);
      part(cow ? '#d9b49a' : '#e8808a', 0.35, 0.2, 0.08, 0, -0.1, -0.22, head);
      part('#111', 0.07, 0.07, 0.02, -0.15, 0.08, -0.21, head); part('#111', 0.07, 0.07, 0.02, 0.15, 0.08, -0.21, head);
      if (cow) { part('#ddd', 0.08, 0.15, 0.08, -0.3, 0.3, 0, head); part('#ddd', 0.08, 0.15, 0.08, 0.3, 0.3, 0, head); }
      four(body, 0.22, cow ? 0.65 : 0.35, 0.25, 0.4, cow ? 0.65 : 0.35);
      break;
    }
    case 'wolf': {
      part('#c9c9c9', 0.45, 0.45, 0.8, 0, 0.6, 0, g);
      head = new THREE.Group(); head.position.set(0, 0.75, -0.5); g.add(head);
      part('#d4d4d4', 0.4, 0.38, 0.32, 0, 0, 0, head); part('#bdbdbd', 0.2, 0.16, 0.2, 0, -0.08, -0.22, head); part('#111', 0.07, 0.06, 0.06, 0, -0.03, -0.33, head);
      part('#c9c9c9', 0.1, 0.14, 0.06, -0.12, 0.25, 0.05, head); part('#c9c9c9', 0.1, 0.14, 0.06, 0.12, 0.25, 0.05, head);
      part('#111', 0.06, 0.05, 0.02, -0.1, 0.06, -0.165, head); part('#111', 0.06, 0.05, 0.02, 0.1, 0.06, -0.165, head);
      const tail = part('#c9c9c9', 0.12, 0.12, 0.4, 0, 0.75, 0.55, g); tail.rotation.x = 0.6;
      four('#c9c9c9', 0.14, 0.4, 0.14, 0.28, 0.4);
      break;
    }
    case 'zombie': case 'skeleton': case 'villager': {
      const skel = kind === 'skeleton', vil = kind === 'villager';
      const skin = skel ? '#d9d9d2' : vil ? '#c69a6d' : '#5a9a4a';
      const shirt = skel ? '#cfcfc8' : vil ? '#7a5230' : '#2f8fae';
      const pants = skel ? '#cfcfc8' : vil ? '#5a3b20' : '#3a3f8a';
      const thin = skel ? 0.14 : 0.25;
      head = new THREE.Group(); head.position.set(0, 1.5, 0); g.add(head);
      part(skin, 0.5, 0.5, 0.5, 0, 0.25, 0, head);
      if (skel) { part('#222', 0.12, 0.1, 0.02, -0.11, 0.3, -0.255, head); part('#222', 0.12, 0.1, 0.02, 0.11, 0.3, -0.255, head); part('#444', 0.2, 0.04, 0.02, 0, 0.12, -0.255, head); }
      else if (vil) { part('#a77a52', 0.12, 0.25, 0.12, 0, 0.12, -0.3, head); part('#2a6a2a', 0.09, 0.07, 0.02, -0.12, 0.3, -0.26, head); part('#2a6a2a', 0.09, 0.07, 0.02, 0.12, 0.3, -0.26, head); }
      else { part('#1a1a1a', 0.1, 0.08, 0.02, -0.11, 0.3, -0.255, head); part('#1a1a1a', 0.1, 0.08, 0.02, 0.11, 0.3, -0.255, head); part('#3a6a2a', 0.2, 0.05, 0.02, 0, 0.13, -0.255, head); }
      part(shirt, vil ? 0.6 : 0.5, 0.75, vil ? 0.4 : 0.25, 0, 1.125, 0, g);
      const armL = limb(skel ? skin : vil ? shirt : skin, thin, 0.75, -0.375, 1.5, g), armR = limb(skel ? skin : vil ? shirt : skin, thin, 0.75, 0.375, 1.5, g);
      if (!vil) { armL.rotation.x = -1.4; armR.rotation.x = -1.4; } else { armL.rotation.x = -0.6; armR.rotation.x = -0.6; }
      if (skel) { const bow = part('#7a5530', 0.05, 0.6, 0.12, 0, -0.65, -0.1, armR); bow.rotation.x = 1.4; }
      legs.push(limb(pants, thin, 0.75, -0.125, 0.75, g), limb(pants, thin, 0.75, 0.125, 0.75, g));
      break;
    }
    case 'spider': {
      part('#2a2420', 0.8, 0.5, 0.9, 0, 0.5, 0.25, g);
      head = new THREE.Group(); head.position.set(0, 0.5, -0.35); g.add(head);
      part('#2a2420', 0.5, 0.45, 0.4, 0, 0, 0, head);
      for (const x of [-0.15, -0.06, 0.06, 0.15]) part('#e8302a', 0.06, 0.06, 0.02, x, 0.08, -0.21, head);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
        const l = limb('#2a2420', 0.08, 0.7, s * 0.35, 0.55, g, -0.2 + i * 0.22, 0.08);
        l.rotation.z = s * 1.0;
        legs.push(l);
      }
      break;
    }
  }
  return { g, legs, head, kind, x: 0, y: 0, z: 0, yaw: 0, walk: 0, lx: 0, lz: 0, hurt: false, tag: null, tamed: false, mats: [] };
}

interface Section { solid: THREE.Mesh | null; water: THREE.Mesh | null }

export class Renderer {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam: THREE.PerspectiveCamera;
  private mat: THREE.MeshBasicMaterial;
  private waterMat: THREE.MeshBasicMaterial;
  private atlasRows: number;
  private sections = new Map<number, Section>();
  private dirty = new Set<number>();
  private queue: number[] = [];
  private queueT = 0;
  private avatars = new Map<number, Avatar>();
  private mobs = new Map<number, MobAvatar>();
  private beams = new Map<number, THREE.Mesh>();
  private drops = new Map<number, THREE.Mesh>();
  private arrows = new Map<number, { m: THREE.Mesh; vx: number; vz: number; y: number }>();
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private viewItem: THREE.Mesh;
  private viewArm: THREE.Mesh;
  private viewShieldMesh: THREE.Mesh;
  private names = new Map<number, string>();
  private fog: THREE.Fog;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private beamGeo = new THREE.CylinderGeometry(0.6, 0.6, 1, 12, 1, true);
  viewShield = false;
  swing = 0;
  viewHeld: ItemId | null = null;
  showHand = true;
  time = 0;
  /** Blocks: no hearts to show over people's heads. */
  survive = false;
  underwater = false;

  constructor(private canvas: HTMLCanvasElement, private w: World) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.r.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = DAY_SKY.clone();
    this.fog = new THREE.Fog(DAY_SKY.clone(), RD * 0.6, RD);
    this.scene.fog = this.fog;
    this.cam = new THREE.PerspectiveCamera(75, 1, 0.05, RD + 30);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#8a7a60', 1.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4dc', 1.4); this.sun.position.set(30, 60, 20); this.scene.add(this.sun);
    const atlas = makeAtlas();
    this.atlasRows = atlas.rows;
    this.mat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, alphaTest: 0.3, side: THREE.FrontSide });
    this.waterMat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
    w.onChange = (x, y, z) => {
      this.dirty.add(this.key(x >> 4, y >> 4, z >> 4));
      const mx = x & 15, my = y & 15, mz = z & 15;
      if (mx === 0) this.dirty.add(this.key((x >> 4) - 1, y >> 4, z >> 4));
      if (mx === 15) this.dirty.add(this.key((x >> 4) + 1, y >> 4, z >> 4));
      if (mz === 0) this.dirty.add(this.key(x >> 4, y >> 4, (z >> 4) - 1));
      if (mz === 15) this.dirty.add(this.key(x >> 4, y >> 4, (z >> 4) + 1));
      if (my === 0) this.dirty.add(this.key(x >> 4, (y >> 4) - 1, z >> 4));
      if (my === 15) this.dirty.add(this.key(x >> 4, (y >> 4) + 1, z >> 4));
      // the shade below changes when a roof comes or goes
      for (let sy = (y >> 4) - 1; sy >= Math.max(0, (y >> 4) - 3); sy--) this.dirty.add(this.key(x >> 4, sy, z >> 4));
    };
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#111' }));
    this.outline.visible = false; this.scene.add(this.outline);
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    this.crack.visible = false; this.scene.add(this.crack);
    this.viewItem = new THREE.Mesh(boxGeo, mat('#ccc'));
    this.viewArm = new THREE.Mesh(boxGeo, mat('#e0b48a'));
    this.viewArm.scale.set(0.18, 0.18, 0.6);
    this.viewShieldMesh = new THREE.Mesh(boxGeo, mat('#8a6535'));
    this.viewShieldMesh.scale.set(0.45, 0.55, 0.05);
    this.viewShieldMesh.position.set(-0.32, -0.3, -0.6);
    this.viewShieldMesh.visible = false;
    part('#c0c0c0', 0.25, 0.25, 0.5, 0, 0, -0.6, this.viewShieldMesh);
    this.cam.add(this.viewItem, this.viewArm, this.viewShieldMesh);
    this.resize();
  }

  private key(cx: number, sy: number, cz: number) { return (cz * NCX + cx) * NSY + sy; }

  private buildSection(k: number) {
    const sy = k % NSY, ci = Math.floor(k / NSY), cx = ci % NCX, cz = Math.floor(ci / NCX);
    const w = this.w;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) w.ensure(cx + dx, cz + dz);
    const x0 = cx * CH, z0 = cz * CH, y0 = sy * CH;
    const x1 = Math.min(W, x0 + CH), z1 = Math.min(D, z0 + CH), y1 = Math.min(H, y0 + CH);
    const S = { pos: [] as number[], uv: [] as number[], col: [] as number[], idx: [] as number[] };
    const L = { pos: [] as number[], uv: [] as number[], col: [] as number[], idx: [] as number[] };
    const tw = 1 / TILES_X, th = 1 / this.atlasRows;
    const data = w.data;
    for (let y = y0; y < y1; y++) for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const b = data[w.idx(x, y, z)];
      if (b === B.AIR) continue;
      const fluid = b === B.WATER || b === B.LAVA;
      const out = b === B.WATER ? L : S;
      for (const f of FACES) {
        const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
        const n = w.peek(nx, ny, nz);
        if (ny < 0) continue;
        if (fluid) { if (n === b || !seeThrough(n) || liquid(n)) continue; }
        else if (!seeThrough(n) || (n === b && b !== B.CANE)) continue;
        const t = faceTile(b, f.f);
        const u0 = (t % TILES_X) * tw, v0 = 1 - (Math.floor(t / TILES_X) + 1) * th;
        const base = out.pos.length / 3;
        // water's top sits a little lower
        const top = fluid && f.n[1] !== -1 && w.peek(x, y + 1, z) !== b ? 0.88 : 1;
        for (const c of f.c) out.pos.push(x + c[0], y + c[1] * top, z + c[2]);
        out.uv.push(u0, v0, u0 + tw, v0, u0 + tw, v0 + th, u0, v0 + th);
        const shade = b === B.LAVA ? 1 : f.s * (w.sky(nx, ny, nz) ? 1 : 0.45);
        for (let q = 0; q < 4; q++) out.col.push(shade, shade, shade);
        out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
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

  private dropSection(k: number) {
    const s = this.sections.get(k);
    if (!s) return;
    for (const m of [s.solid, s.water]) if (m) { this.scene.remove(m); m.geometry.dispose(); }
    this.sections.delete(k);
  }

  /** Which cubes of the world should be built next, closest first. */
  private plan() {
    const p = this.cam.position;
    const pcx = Math.floor(p.x / CH), pcz = Math.floor(p.z / CH), psy = Math.floor(p.y / CH);
    const r = Math.ceil(RD / CH) + 1;
    const want: [number, number][] = [];
    for (let cz = Math.max(0, pcz - r); cz <= Math.min(NCZ - 1, pcz + r); cz++) for (let cx = Math.max(0, pcx - r); cx <= Math.min(NCX - 1, pcx + r); cx++) {
      const hd = Math.hypot((cx + 0.5) * CH - p.x, (cz + 0.5) * CH - p.z);
      if (hd > RD + 12) continue;
      for (let sy = 0; sy < NSY; sy++) {
        const k = this.key(cx, sy, cz);
        if (this.sections.has(k) && !this.dirty.has(k)) continue;
        const d = Math.hypot(hd, ((sy + 0.5) * CH - p.y) * 1.3);
        if (d > RD + 14) continue;
        want.push([k, d - (sy === psy ? 8 : 0) - (this.dirty.has(k) && this.sections.has(k) ? 40 : 0)]);
      }
    }
    want.sort((a, b) => a[1] - b[1]);
    this.queue = want.map((x) => x[0]);
    // forget the ones far away
    for (const k of this.sections.keys()) {
      const sy = k % NSY, ci = Math.floor(k / NSY), cx = ci % NCX, cz = Math.floor(ci / NCX);
      const d = Math.hypot((cx + 0.5) * CH - p.x, (cz + 0.5) * CH - p.z, ((sy + 0.5) * CH - p.y));
      if (d > RD + 40) this.dropSection(k);
    }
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

  setName(slot: number, name: string) { this.names.set(slot, name); }

  /** Everyone but you, from the host's latest snapshot. */
  syncPlayers(ps: PlayerView[], me: number) {
    const seen = new Set<number>();
    for (const [slot, color, x, y, z, yaw, pitch, held, flags, hp, hearts] of ps) {
      if (slot === me) continue;
      const alive = (flags & FLAG.alive) !== 0 && (flags & FLAG.out) === 0;
      // a beam of light shows where someone is who just came back
      let beam = this.beams.get(slot);
      if (flags & FLAG.beam && alive) {
        if (!beam) {
          beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: COLORS[color].color, transparent: true, opacity: 0.55, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
          beam.scale.set(1, 260, 1); beam.renderOrder = 5;
          this.scene.add(beam); this.beams.set(slot, beam);
        }
        beam.position.set(x, y + 130, z);
      } else if (beam) { this.scene.remove(beam); (beam.material as THREE.Material).dispose(); this.beams.delete(slot); }
      if (!alive) continue;
      seen.add(slot);
      let a = this.avatars.get(slot);
      if (a && a.color !== color) { this.scene.remove(a.g); this.avatars.delete(slot); a = undefined; }
      if (!a) { a = this.makeAvatar(color); this.avatars.set(slot, a); this.scene.add(a.g); a.g.position.set(x, y, z); }
      a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.pitch = pitch;
      if (a.heldId !== held) { a.heldId = held; heldLook(a.held, held ? ITEM_IDS[held - 1] : null); if (a.held.visible) a.held.scale.multiplyScalar(0.7); }
      const armor = flags & FLAG.diamond ? 2 : flags & FLAG.iron ? 1 : 0;
      if (a.armor !== armor) { a.armor = armor; a.armorMeshes.forEach((m) => { m.visible = armor > 0; m.material = mat(armor === 2 ? '#5fe0d8' : '#d8d8d8'); }); }
      a.shieldUp = (flags & FLAG.shield) !== 0; a.shield.visible = a.shieldUp;
      a.crouch = (flags & FLAG.crouch) !== 0;
      const nm = this.names.get(slot) ?? 'Player';
      const key = `${nm}|${hp}|${hearts}`;
      if (a.key !== key) { a.key = key; setSpriteText(a.label, this.survive ? `${nm} ❤${Math.ceil(hp / 2)}` : `${nm} 💖${hearts} ❤${Math.ceil(hp / 2)}`, COLORS[color].color, 0.32); }
    }
    for (const [slot, a] of this.avatars) if (!seen.has(slot)) { this.scene.remove(a.g); this.avatars.delete(slot); }
    for (const [slot, b] of this.beams) if (!ps.some((p) => p[0] === slot)) { this.scene.remove(b); this.beams.delete(slot); }
  }
  bubble(slot: number, text: string) {
    const a = this.avatars.get(slot);
    if (!a) return;
    if (a.bubble) a.g.remove(a.bubble);
    a.bubble = textSprite(`💬 ${text}`, '#222', 'rgba(255,255,255,0.92)', 0.38);
    a.bubble.position.y = 2.75;
    a.g.add(a.bubble);
    a.bubbleT = 3;
  }

  private makeAvatar(color: number): Avatar {
    const c = COLORS[color].color, dark = COLORS[color].dark;
    const skin = '#e8b98f', hair = '#5a3b20';
    const g = new THREE.Group();
    const inner = new THREE.Group(); g.add(inner);
    const head = new THREE.Group(); head.position.y = 1.5; inner.add(head);
    part(skin, 0.5, 0.5, 0.5, 0, 0.25, 0, head);
    part(hair, 0.54, 0.12, 0.54, 0, 0.5, 0, head);
    part(hair, 0.54, 0.3, 0.06, 0, 0.36, 0.25, head);
    part(hair, 0.54, 0.07, 0.04, 0, 0.42, -0.26, head);
    for (const sx of [-1, 1]) {
      part(hair, 0.04, 0.2, 0.5, sx * 0.26, 0.38, 0.02, head);
      part('#ffffff', 0.12, 0.08, 0.02, sx * 0.11, 0.29, -0.255, head);
      part('#2a3a7a', 0.06, 0.08, 0.025, sx * 0.08, 0.29, -0.26, head);
      part('#7a3b2a', 0.03, 0.03, 0.02, sx * 0.09, 0.15, -0.255, head);
    }
    part('#7a3b2a', 0.15, 0.03, 0.02, 0, 0.13, -0.255, head);
    part(c, 0.5, 0.75, 0.25, 0, 1.125, 0, inner);
    part(skin, 0.18, 0.06, 0.02, 0, 1.47, -0.13, inner);
    const armL = limb(c, 0.25, 0.75, -0.375, 1.5, inner), armR = limb(c, 0.25, 0.75, 0.375, 1.5, inner);
    for (const arm of [armL, armR]) part(skin, 0.26, 0.15, 0.26, 0, -0.68, 0, arm);
    const legL = limb(dark, 0.25, 0.75, -0.125, 0.75, inner), legR = limb(dark, 0.25, 0.75, 0.125, 0.75, inner);
    for (const leg of [legL, legR]) part('#2a2a2a', 0.27, 0.14, 0.29, 0, -0.69, -0.01, leg);
    const held = new THREE.Mesh(boxGeo, mat('#ccc')); held.position.set(0, -0.72, -0.18); held.visible = false; armR.add(held);
    const shield = new THREE.Mesh(boxGeo, mat('#8a6535')); shield.scale.set(0.5, 0.65, 0.06); shield.position.set(0.05, -0.5, -0.2); shield.visible = false; armL.add(shield);
    part('#c0c0c0', 0.16, 0.16, 0.02, 0, 0, -0.6, shield);
    const armorMeshes = [part('#d8d8d8', 0.56, 0.8, 0.31, 0, 1.12, 0, inner)];
    armorMeshes.forEach((m) => m.visible = false);
    const label = textSprite('', c, undefined, 0.32); label.position.y = 2.35; g.add(label);
    return { inner, shield, bubble: null, bubbleT: 0, shieldUp: false, crouch: false, g, head, armL, armR, legL, legR, held, label, color, armor: 0, armorMeshes, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, walk: 0, swing: 0, lx: 0, lz: 0, heldId: -1, key: '' };
  }

  syncMobs(list: MobView[], me: number) {
    const seen = new Set<number>();
    const p = this.cam.position;
    for (const [id, k, x, y, z, yaw, flags, owner, hp] of list) {
      if (Math.hypot(x - p.x, z - p.z) > RD + 10) continue;
      seen.add(id);
      let a = this.mobs.get(id);
      if (!a) {
        a = makeMob(MOB_KINDS[k]);
        a.g.position.set(x, y, z); a.g.rotation.y = yaw;
        a.g.traverse((o) => { if (o instanceof THREE.Mesh) { o.userData.mat = o.material; a!.mats.push(o); } });
        this.scene.add(a.g); this.mobs.set(id, a);
      }
      a.x = x; a.y = y; a.z = z; a.yaw = yaw;
      const hurt = (flags & MFLAG.hurt) !== 0;
      if (hurt !== a.hurt) { a.hurt = hurt; for (const m of a.mats) m.material = hurt ? mat('#ff5a5a') : m.userData.mat; }
      const tamed = (flags & MFLAG.tamed) !== 0;
      if (tamed !== a.tamed || (tamed && a.tag && a.tag.userData.hp !== hp)) {
        a.tamed = tamed;
        if (a.tag) { a.g.remove(a.tag); a.tag = null; }
        if (tamed) {
          a.tag = textSprite(`${owner === me ? '🐺 Your wolf' : `🐺 ${this.names.get(owner) ?? ''}`} ❤${Math.ceil(hp / 2)}`, owner === me ? '#ffe066' : '#fff', 'rgba(0,0,0,0.45)', 0.26);
          a.tag.position.y = MOB[a.kind].h + 0.5; a.tag.userData.hp = hp;
          a.g.add(a.tag);
          if (!a.g.userData.collar) { a.g.userData.collar = part('#e8302a', 0.42, 0.1, 0.1, 0, 0.7, -0.4, a.g); }
        }
      }
    }
    for (const [id, a] of this.mobs) if (!seen.has(id)) { this.scene.remove(a.g); this.mobs.delete(id); }
  }

  setDrops(drops: Snap['drops']) {
    const seen = new Set<number>();
    for (const [id, k, x, y, z] of drops) {
      seen.add(id);
      let m = this.drops.get(id);
      if (!m) {
        const d = itemDef(ITEM_IDS[k]);
        m = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: d.color ?? '#ccc', emissive: d.color ?? '#ccc', emissiveIntensity: 0.25 }));
        m.scale.setScalar(d.block !== undefined ? 0.28 : 0.2);
        m.position.set(x, y + 0.2, z);
        this.scene.add(m); this.drops.set(id, m);
      }
      m.userData.y = y;
      m.position.x = x; m.position.z = z;
    }
    for (const [id, m] of this.drops) if (!seen.has(id)) { this.scene.remove(m); (m.material as THREE.Material).dispose(); this.drops.delete(id); }
  }

  setArrows(arrows: Snap['arrows']) {
    const seen = new Set<number>();
    for (const [id, x, y, z, vx, vz] of arrows) {
      seen.add(id);
      let a = this.arrows.get(id);
      if (!a) { const m = new THREE.Mesh(boxGeo, mat('#ddd')); m.scale.set(0.05, 0.05, 0.6); this.scene.add(m); a = { m, vx, vz, y }; this.arrows.set(id, a); }
      const vy = (y - a.y) * 15; a.y = y; a.vx = vx; a.vz = vz;
      a.m.position.set(x, y, z);
      a.m.lookAt(x + vx, y + vy * 0.06, z + vz);
    }
    for (const [id, a] of this.arrows) if (!seen.has(id)) { this.scene.remove(a.m); this.arrows.delete(id); }
  }

  render(dt: number) {
    // day and night
    const light = daylight(this.time);
    this.mat.color.setScalar(light); this.waterMat.color.setScalar(light);
    this.hemi.intensity = 0.4 + light * 1.2; this.sun.intensity = light * 1.4;
    const sky = NIGHT_SKY.clone().lerp(DAY_SKY, (light - 0.15) / 0.85);
    if (this.underwater) { (this.scene.background as THREE.Color).copy(WATER_FOG).multiplyScalar(light); this.fog.color.copy(this.scene.background as THREE.Color); this.fog.near = 1; this.fog.far = 18; }
    else { (this.scene.background as THREE.Color).copy(sky); this.fog.color.copy(sky); this.fog.near = RD * 0.55; this.fog.far = RD; }

    // build the closest cubes of world, a few each frame
    this.queueT -= dt;
    if (this.queueT <= 0 || (!this.queue.length && this.dirty.size)) { this.queueT = 0.3; this.plan(); }
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < 7) {
      const k = this.queue.shift()!;
      this.dirty.delete(k);
      this.buildSection(k);
    }
    const now = performance.now() / 1000;
    for (const a of this.avatars.values()) {
      const g = a.g;
      const k = Math.min(1, dt * 14);
      g.position.x += (a.x - g.position.x) * k;
      g.position.y += (a.y - g.position.y) * k;
      g.position.z += (a.z - g.position.z) * k;
      let dy = a.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * k;
      a.head.rotation.x = a.pitch;
      const sp = Math.hypot(g.position.x - a.lx, g.position.z - a.lz) / Math.max(dt, 1e-3);
      a.lx = g.position.x; a.lz = g.position.z;
      a.walk += dt * Math.min(sp, 6) * 2.2;
      const s = Math.sin(a.walk) * Math.min(1, sp / 3) * 0.8;
      a.legL.rotation.x = s; a.legR.rotation.x = -s;
      a.armL.rotation.x = a.shieldUp ? -1.3 : -s * 0.8;
      a.armL.rotation.y = a.shieldUp ? 0.5 : 0;
      a.swing = Math.max(0, a.swing - dt * 4);
      a.armR.rotation.x = s * 0.5 - Math.sin(a.swing * Math.PI) * 1.6 - (a.heldId > 0 ? 0.35 : 0);
      a.inner.rotation.x = a.crouch ? 0.35 : 0;
      a.inner.position.y = a.crouch ? -0.15 : 0;
      if (a.bubble) { a.bubbleT -= dt; if (a.bubbleT <= 0) { a.g.remove(a.bubble); a.bubble = null; } }
    }
    for (const a of this.mobs.values()) {
      const g = a.g, k = Math.min(1, dt * 12);
      g.position.x += (a.x - g.position.x) * k; g.position.y += (a.y - g.position.y) * k; g.position.z += (a.z - g.position.z) * k;
      let dy = a.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * k;
      const sp = Math.hypot(g.position.x - a.lx, g.position.z - a.lz) / Math.max(dt, 1e-3);
      a.lx = g.position.x; a.lz = g.position.z;
      a.walk += dt * Math.min(sp, 6) * 3;
      const s = Math.sin(a.walk) * Math.min(1, sp / 2) * 0.7;
      a.legs.forEach((l, i) => { l.rotation.x = (i % 2 ? s : -s) * (a.kind === 'spider' ? 0.5 : 1); });
    }
    for (const b of this.beams.values()) (b.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.sin(now * 8) * 0.15;
    for (const m of this.drops.values()) { m.rotation.y += dt * 2; m.position.y = (m.userData.y ?? m.position.y) + 0.15 + Math.sin(now * 3 + m.id) * 0.06; }
    for (const a of this.arrows.values()) { a.m.position.x += a.vx * dt; a.m.position.z += a.vz * dt; }
    this.swing = Math.max(0, this.swing - dt * 5);
    const sw = Math.sin(this.swing * Math.PI);
    const id = this.viewHeld;
    heldLook(this.viewItem, id);
    this.viewItem.scale.multiplyScalar(0.55);
    this.viewItem.position.set(0.45 - sw * 0.15, -0.42 + sw * 0.12, -0.75 - sw * 0.2);
    const tool = id ? itemDef(id).tool : undefined;
    this.viewItem.rotation.set(-0.3 - sw * 0.9, -0.4, tool ? 0.5 : 0);
    if (tool === 'sword') this.viewItem.scale.set(0.04, 0.4, 0.07);
    this.viewArm.position.set(0.5 - sw * 0.1, -0.55 + sw * 0.1, -0.55 - sw * 0.2);
    this.viewArm.rotation.set(-0.2 - sw * 0.8, -0.3, 0);
    this.viewArm.visible = !id && this.showHand;
    this.viewShieldMesh.visible = this.viewShield;
    this.r.render(this.scene, this.cam);
  }

  /** A person under the crosshair (for hitting). */
  pickPlayer(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, ray: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number, pad: number, pw?: number, ph?: number) => number) {
    let best = -1, bt = max;
    for (const [slot, a] of this.avatars) {
      const t = ray(ox, oy, oz, dx, dy, dz, a.g.position.x, a.g.position.y, a.g.position.z, 0.15);
      if (t >= 0 && t < bt) { bt = t; best = slot; }
    }
    let mob = -1;
    for (const [id, a] of this.mobs) {
      const info = MOB[a.kind];
      const t = ray(ox, oy, oz, dx, dy, dz, a.g.position.x, a.g.position.y, a.g.position.z, 0.15, info.w, info.h);
      if (t >= 0 && t < bt) { bt = t; best = -1; mob = id; }
    }
    return { slot: best, mob, t: bt };
  }
  mobKind(id: number) { return this.mobs.get(id)?.kind ?? null; }
  mobTamed(id: number) { return this.mobs.get(id)?.tamed ?? false; }

  dispose() {
    this.mat.map?.dispose(); this.mat.dispose(); this.waterMat.dispose();
    for (const s of this.sections.values()) for (const m of [s.solid, s.water]) m?.geometry.dispose();
    this.r.dispose();
    // give the graphics memory back right away (a big world uses a lot), so the next game can start
    this.r.forceContextLoss();
  }
}
