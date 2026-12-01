// Draws Bed Wars in 3D with three.js: blocky islands made from little pixel textures, blocky players
// in team colours, shopkeepers, spinning iron/gold/diamonds/emeralds, arrows, TNT and fire.
import * as THREE from 'three';
import { B, CX, CZ, D, EYE, GROUND, H, NT, TEAMS, W, World, isBed, isPad, isWool } from './world';
import { FLAG, HELD_IDS, LEATHER, PH_ST, RES, type ItemId, type PlayerView, type Snap } from './sim';

const CH = 16; // chunk size (x and z)
const TS = 16; // texture tile size in pixels
const TILES_X = 8;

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
const PAINT: Painter[] = [];
const T: Record<string, number> = {};
function tile(name: string, p: Painter) { T[name] = PAINT.length; PAINT.push(p); }
tile('grass', noisy('#5fae3e', 22));
tile('grassSide', (c, r) => { noisy('#8a5a35', 20)(c, r); noisy('#5fae3e', 22)(c, r); c.clearRect(0, 0, 0, 0); for (let x = 0; x < TS; x++) { const h = 3 + Math.floor(r() * 3); c.fillStyle = '#86593a'; c.fillRect(x, h, 1, TS - h); for (let y = h; y < TS; y++) { c.fillStyle = r() < 0.5 ? '#7b5032' : '#946340'; c.fillRect(x, y, 1, 1); } } });
tile('dirt', noisy('#8a5a35', 25));
tile('stone', noisy('#8d8f94', 22, '#6c6e72', 0.12));
tile('planks', (c, r) => { noisy('#b88a4f', 12)(c, r); c.fillStyle = '#7d5a2e'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); for (let i = 0; i < 4; i++) c.fillRect(Math.floor(r() * TS), i * 4, 1, 3); });
tile('wood', (c, r) => { noisy('#9c6b35', 14)(c, r); c.fillStyle = '#6e4a22'; for (const y of [5, 10, 15]) c.fillRect(0, y, TS, 1); c.fillRect(4, 0, 1, 5); c.fillRect(11, 6, 1, 4); c.fillRect(7, 11, 1, 4); });
tile('obsidian', (c, r) => { noisy('#1c1430', 30)(c, r); for (let i = 0; i < 10; i++) { c.fillStyle = '#4b2f7a'; c.fillRect(Math.floor(r() * TS), Math.floor(r() * TS), 2, 1); } });
tile('tntSide', (c, r) => { noisy('#d23a2a', 12)(c, r); c.fillStyle = '#eee'; c.fillRect(0, 5, TS, 6); c.fillStyle = '#222'; c.font = 'bold 6px monospace'; c.fillText('TNT', 3, 10.5); });
tile('tntTop', (c, r) => { noisy('#c43426', 12)(c, r); c.fillStyle = '#ddd'; c.fillRect(5, 5, 6, 6); c.fillStyle = '#333'; c.fillRect(7, 7, 2, 2); });
for (let t = 0; t < NT; t++) tile(`wool${t}`, (c, r) => { noisy(TEAMS[t].color, 14)(c, r); c.fillStyle = 'rgba(0,0,0,0.12)'; for (let i = 0; i < 16; i++) c.fillRect(Math.floor(r() * TS), Math.floor(r() * TS), 2, 1); });
for (let t = 0; t < NT; t++) tile(`bedTop${t}`, (c, r) => { noisy(TEAMS[t].color, 10)(c, r); c.fillStyle = '#f4f4f4'; c.fillRect(2, 1, 12, 5); c.fillStyle = '#ddd'; c.fillRect(2, 5, 12, 1); });
for (let t = 0; t < NT; t++) tile(`bedSide${t}`, (c, r) => { c.fillStyle = '#7a5530'; c.fillRect(0, 0, TS, TS); noisy(TEAMS[t].color, 10)(c, r); c.fillStyle = '#7a5530'; c.fillRect(0, 9, TS, 7); c.clearRect(3, 12, 10, 4); });
tile('iron', (c, r) => { noisy('#d8d8d8', 8)(c, r); c.strokeStyle = '#aaa'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('gold', (c, r) => { noisy('#f4cf3a', 10)(c, r); c.strokeStyle = '#c99b1c'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('diamond', (c, r) => { noisy('#5fe0d8', 12)(c, r); c.strokeStyle = '#2aa59e'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('emerald', (c, r) => { noisy('#3fd36a', 12)(c, r); c.strokeStyle = '#1f9a42'; c.strokeRect(0.5, 0.5, 15, 15); });
tile('log', (c, r) => { noisy('#6b4a2a', 16)(c, r); c.fillStyle = '#4e351c'; for (const x of [2, 6, 11, 14]) c.fillRect(x, 0, 1, TS); });
tile('logTop', (c, r) => { noisy('#b0884f', 10)(c, r); c.strokeStyle = '#8a6535'; c.strokeRect(2.5, 2.5, 11, 11); c.strokeRect(5.5, 5.5, 5, 5); });
tile('hut', (c, r) => { noisy('#c79a5c', 10)(c, r); c.fillStyle = '#8f6a38'; for (const y of [3, 7, 11, 15]) c.fillRect(0, y, TS, 1); });
tile('glass', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = 'rgba(220,240,255,0.95)'; c.fillRect(0, 0, TS, 1); c.fillRect(0, 15, TS, 1); c.fillRect(0, 0, 1, TS); c.fillRect(15, 0, 1, TS); c.fillRect(3, 3, 2, 1); c.fillRect(4, 4, 1, 1); });
for (let t = 0; t < NT; t++) tile(`pad${t}`, (c, r) => { noisy(TEAMS[t].color, 8)(c, r); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(6, 6, 4, 4); });

tile('ladder', (c) => { c.clearRect(0, 0, TS, TS); c.fillStyle = '#8a6535'; c.fillRect(2, 0, 2, TS); c.fillRect(12, 0, 2, TS); c.fillStyle = '#a77c45'; for (const y of [2, 7, 12]) c.fillRect(2, y, 12, 2); });
tile('web', (c) => { c.clearRect(0, 0, TS, TS); c.strokeStyle = 'rgba(240,240,240,0.9)'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, 0); c.lineTo(16, 16); c.moveTo(16, 0); c.lineTo(0, 16); c.moveTo(8, 0); c.lineTo(8, 16); c.moveTo(0, 8); c.lineTo(16, 8); c.stroke(); c.strokeRect(3.5, 3.5, 9, 9); c.strokeRect(6.5, 6.5, 3, 3); });
tile('plate', (c, r) => { noisy('#9a9a9a', 10)(c, r); c.strokeStyle = '#6a6a6a'; c.strokeRect(1.5, 1.5, 13, 13); });
tile('piston', (c, r) => { noisy('#b88a4f', 10)(c, r); c.fillStyle = '#7a7a7a'; c.fillRect(0, 0, TS, 4); c.fillRect(0, 12, TS, 4); c.fillStyle = '#555'; c.fillRect(6, 4, 4, 8); });
tile('chest', (c, r) => { noisy('#a8742f', 10)(c, r); c.fillStyle = '#5a3a14'; c.fillRect(0, 6, TS, 1); c.strokeStyle = '#5a3a14'; c.strokeRect(0.5, 0.5, 15, 15); c.fillStyle = '#f2d13a'; c.fillRect(7, 5, 2, 4); });
tile('chestTop', (c, r) => { noisy('#a8742f', 10)(c, r); c.strokeStyle = '#5a3a14'; c.strokeRect(0.5, 0.5, 15, 15); c.strokeRect(2.5, 2.5, 11, 11); });
tile('arena', noisy('#6f7480', 14, '#5a5f6a', 0.15));

function faceTile(b: number, face: 0 | 1 | 2): number {
  switch (b) {
    case B.GRASS: return face === 0 ? T.grass : face === 1 ? T.dirt : T.grassSide;
    case B.DIRT: return T.dirt;
    case B.STONE: return T.stone;
    case B.PLANKS: return T.planks;
    case B.WOOD: return T.wood;
    case B.OBSIDIAN: return T.obsidian;
    case B.TNT: return face === 2 ? T.tntSide : T.tntTop;
    case B.IRON: return T.iron;
    case B.GOLD: return T.gold;
    case B.DIAMOND: return T.diamond;
    case B.EMERALD: return T.emerald;
    case B.LOG: return face === 2 ? T.log : T.logTop;
    case B.HUT: return T.hut;
    case B.GLASS: return T.glass;
    case B.LADDER: return T.ladder;
    case B.WEB: return T.web;
    case B.PLATE: return T.plate;
    case B.PISTON: return T.piston;
    case B.CHEST: return face === 2 ? T.chest : T.chestTop;
    case B.ARENA: return T.arena;
  }
  if (isWool(b)) return T[`wool${b - B.WOOL0}`];
  if (isBed(b)) return face === 0 ? T[`bedTop${b - B.BED0}`] : T[`bedSide${b - B.BED0}`];
  if (isPad(b)) return T[`pad${b - B.PAD0}`];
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

/** A canvas picture of an item, for the hotbar and the shop. */
const iconCache = new Map<string, string>();
export function itemIcon(id: ItemId | 'res0' | 'res1' | 'res2' | 'res3', team = 0): string {
  const key = `${id}:${team}`;
  const hit = iconCache.get(key);
  if (hit !== undefined) return hit;
  const map: Record<string, string> = { wool: `wool${Math.max(0, team)}`, wood: 'wood', obsidian: 'obsidian', tnt: 'tntSide', res0: 'iron', res1: 'gold', res2: 'diamond', res3: 'emerald' };
  let url = '';
  if (map[id]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = TS;
    PAINT[T[map[id]]](cv.getContext('2d')!, rng(5));
    url = cv.toDataURL();
  }
  iconCache.set(key, url);
  return url;
}

/** Blocks you can see past, so the faces behind them are drawn. */
const seeThrough = (b: number) => b === B.AIR || b === B.GLASS || b === B.LADDER || b === B.WEB || b === B.PLATE || isBed(b);

// FACES: normal, 4 corners, shade
const FACES: { n: [number, number, number]; c: [number, number, number][]; s: number; f: 0 | 1 | 2 }[] = [
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1, f: 0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, f: 1 },
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, f: 2 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, f: 2 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, f: 2 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, f: 2 },
];

// ---------- people ----------
interface Avatar { inner: THREE.Group; shield: THREE.Mesh; bubble: THREE.Sprite | null; bubbleT: number; shieldUp: boolean; crouch: boolean; g: THREE.Group; head: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; held: THREE.Mesh; label: THREE.Sprite; team: number; armor: boolean; armorMeshes: THREE.Mesh[]; x: number; y: number; z: number; yaw: number; pitch: number; walk: number; swing: number; lx: number; lz: number; heldId: number; hp: number; look: number }
interface PhantomView { g: THREE.Group; body: THREE.Group; wingL: THREE.Group; wingR: THREE.Group; eyes: THREE.Mesh[]; zzz: THREE.Sprite; label: THREE.Sprite | null; x: number; y: number; z: number; yaw: number; st: string; team: number; flap: number; key: string }
const eyeMat = new THREE.MeshBasicMaterial({ color: '#6dff5a', fog: false });

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const puffGeo = new THREE.IcosahedronGeometry(0.6, 1);
const matCache = new Map<string, THREE.MeshLambertMaterial>();
const mat = (c: string) => { let m = matCache.get(c); if (!m) { m = new THREE.MeshLambertMaterial({ color: c }); matCache.set(c, m); } return m; };
function part(c: string, w: number, h: number, d: number, x: number, y: number, z: number, parent: THREE.Object3D) {
  const m = new THREE.Mesh(boxGeo, mat(c)); m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
/** A limb that swings from its top. */
function limb(c: string, w: number, h: number, x: number, y: number, parent: THREE.Object3D) {
  const pivot = new THREE.Group(); pivot.position.set(x, y, 0); parent.add(pivot);
  part(c, w, h, w, 0, -h / 2, 0, pivot);
  return pivot;
}

/** A rounded rectangle path. (ctx.roundRect is missing on older iPads, Chromebooks and Firefox, and threw there.) */
function roundedRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function textSprite(text: string, color = '#fff', bg = 'rgba(0,0,0,0.45)', scale = 0.5) {
  const cv = document.createElement('canvas');
  const c = cv.getContext('2d')!;
  c.font = 'bold 40px system-ui, sans-serif';
  const w = Math.ceil(c.measureText(text).width) + 24;
  cv.width = w; cv.height = 56;
  c.font = 'bold 40px system-ui, sans-serif';
  c.fillStyle = bg; roundedRect(c, 0, 0, w, 56, 12); c.fill();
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

const HELD_COLOR: Partial<Record<ItemId, string>> = { wood: '#9c6b35', obsidian: '#2a1d45', tnt: '#d23a2a', apple: '#f2d13a', arrow: '#ccc', bow: '#7a5530', axe: '#9aa', sword1: '#a87a45', sword2: '#8d8f94', sword3: '#5fe0d8', flint: '#555' };
function heldLook(m: THREE.Mesh, id: ItemId | null, team: number) {
  m.visible = !!id;
  if (!id) return;
  const sword = id.startsWith('sword');
  const block = id === 'wool' || id === 'wood' || id === 'obsidian' || id === 'tnt';
  m.material = mat(id === 'wool' ? TEAMS[team].color : HELD_COLOR[id] ?? '#ccc');
  if (sword) m.scale.set(0.08, 0.7, 0.14);
  else if (block) m.scale.set(0.3, 0.3, 0.3);
  else if (id === 'bow') m.scale.set(0.06, 0.7, 0.2);
  else m.scale.set(0.2, 0.2, 0.2);
}

export class Renderer {
  r: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam: THREE.PerspectiveCamera;
  private mat: THREE.MeshBasicMaterial;
  private atlasRows: number;
  private chunks: (THREE.Mesh | null)[] = [];
  private dirty = new Set<number>();
  private avatars = new Map<number, Avatar>();
  private drops = new Map<number, THREE.Group>();
  private arrows = new Map<number, { m: THREE.Mesh; x: number; y: number; z: number; vx: number; vz: number; vy: number }>();
  private lit = new Map<number, THREE.Mesh>();
  private fire: THREE.InstancedMesh;
  private outline: THREE.LineSegments;
  private crack: THREE.Mesh;
  private viewItem: THREE.Mesh;
  private viewArm: THREE.Mesh;
  private labels: { s: THREE.Sprite; kind: 'diamond' | 'emerald'; last: string; i: number }[] = [];
  private owners: number[] = [];
  private chestLabels: { s: THREE.Sprite; last: string }[] = [];
  private puffs: { m: THREE.Mesh; vx: number; vy: number; vz: number; life: number; max: number; grow: number }[] = [];
  private viewShieldMesh: THREE.Mesh;
  viewShield = false;
  private names = new Map<number, string>();
  private bedMarks: THREE.Sprite[] = [];
  private phantoms = new Map<number, PhantomView>();
  private hearts: { s: THREE.Sprite; vy: number; life: number }[] = [];
  /** the phantom I'm riding: drawn right under me instead of where the host last saw it */
  rideId = -1;
  ridePos = { x: 0, y: 0, z: 0, yaw: 0 };
  private night = 0;
  private nightGoal = 0;
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private stars: THREE.Points;
  private moon: THREE.Mesh;
  swing = 0;
  viewHeld: ItemId | null = null;
  showHand = true;
  myTeam = 0;

  constructor(private canvas: HTMLCanvasElement, private w: World) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color('#8fc8ff');
    this.scene.fog = new THREE.Fog('#8fc8ff', 45, 110);
    this.cam = new THREE.PerspectiveCamera(75, 1, 0.05, 200);
    this.cam.rotation.order = 'YXZ';
    this.scene.add(this.cam);
    this.hemi = new THREE.HemisphereLight('#ffffff', '#8a7a60', 1.6); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4dc', 1.4); this.sun.position.set(30, 60, 20); this.scene.add(this.sun);
    // stars and a moon for the night
    const sp: number[] = [];
    const rnd = rng(7);
    for (let i = 0; i < 500; i++) {
      const a = rnd() * Math.PI * 2, e = 0.1 + rnd() * 1.4;
      sp.push(Math.cos(a) * Math.cos(e) * 150, Math.sin(e) * 150, Math.sin(a) * Math.cos(e) * 150);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 }));
    this.stars.visible = false; this.scene.add(this.stars);
    this.moon = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 1), new THREE.MeshBasicMaterial({ color: '#f4f1d8', fog: false, transparent: true, opacity: 0 }));
    this.moon.visible = false; this.scene.add(this.moon);
    const atlas = makeAtlas();
    this.atlasRows = atlas.rows;
    this.mat = new THREE.MeshBasicMaterial({ map: atlas.tex, vertexColors: true, alphaTest: 0.3, side: THREE.FrontSide });
    for (let i = 0; i < (W / CH) * (D / CH); i++) { this.chunks.push(null); this.dirty.add(i); }
    w.onChange = (x, _y, z) => {
      this.dirty.add(this.chunkOf(x, z));
      // a block on a chunk edge changes the neighbour's faces too
      if (x % CH === 0 && x > 0) this.dirty.add(this.chunkOf(x - 1, z));
      if (x % CH === CH - 1 && x < W - 1) this.dirty.add(this.chunkOf(x + 1, z));
      if (z % CH === 0 && z > 0) this.dirty.add(this.chunkOf(x, z - 1));
      if (z % CH === CH - 1 && z < D - 1) this.dirty.add(this.chunkOf(x, z + 1));
    };
    // fire, the block outline, the cracks
    this.fire = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ color: '#ff8a1a', transparent: true, opacity: 0.7, depthWrite: false }), 200);
    this.fire.count = 0; this.fire.frustumCulled = false;
    this.scene.add(this.fire);
    this.outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: '#111' }));
    this.outline.visible = false; this.scene.add(this.outline);
    this.crack = new THREE.Mesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, depthWrite: false }));
    this.crack.visible = false; this.scene.add(this.crack);
    // what you hold, in the corner of the screen
    this.viewItem = new THREE.Mesh(boxGeo, mat('#ccc'));
    this.viewArm = new THREE.Mesh(boxGeo, mat('#e0b48a'));
    this.viewArm.scale.set(0.18, 0.18, 0.6);
    this.viewShieldMesh = new THREE.Mesh(boxGeo, mat('#8a6535'));
    this.viewShieldMesh.scale.set(0.45, 0.55, 0.05);
    this.viewShieldMesh.position.set(-0.32, -0.3, -0.6);
    this.viewShieldMesh.visible = false;
    part('#c0c0c0', 0.25, 0.25, 0.5, 0, 0, -0.6, this.viewShieldMesh);
    this.cam.add(this.viewItem, this.viewArm, this.viewShieldMesh);
    // shopkeepers
    for (const v of w.villagers) {
      const g = new THREE.Group();
      part('#7a5230', 0.6, 0.75, 0.4, 0, 0.375, 0, g); // legs (robe)
      part(v.shop === 'iron' ? '#8a8f99' : '#2fb3a8', 0.62, 0.7, 0.42, 0, 1.1, 0, g); // robe
      part('#c69a6d', 0.5, 0.5, 0.5, 0, 1.7, 0, g); // head
      part('#a77a52', 0.12, 0.25, 0.12, 0, 1.6, -0.3, g); // nose
      part('#2a2a2a', 0.09, 0.07, 0.02, -0.12, 1.78, -0.26, g); part('#2a2a2a', 0.09, 0.07, 0.02, 0.12, 1.78, -0.26, g);
      part('#5a3b20', 0.66, 0.2, 0.3, 0, 1.15, -0.2, g); // folded arms
      g.position.set(v.x, v.y, v.z); g.rotation.y = v.yaw + Math.PI;
      const label = textSprite(v.shop === 'iron' ? 'Iron & Gold' : 'Diamonds & Emeralds', v.shop === 'iron' ? '#fff' : '#7ff5ec', 'rgba(0,0,0,0.55)', 0.24);
      label.position.set(0, 2.2, 0); g.add(label);
      this.scene.add(g);
    }
    // countdowns above the diamond and emerald spawners
    for (const sp of w.spawners) {
      if (sp.kind === 'iron') continue;
      const s = textSprite('', '#fff');
      s.position.set(sp.x, sp.y + 2.6, sp.z);
      this.scene.add(s);
      this.labels.push({ s, kind: sp.kind, last: '', i: w.spawners.indexOf(sp) });
    }
    // markers over the beds so you can find them from far away
    for (const bed of w.beds) {
      const [x, y, z] = bed.cells[0], [x2, , z2] = bed.cells[1];
      const s = textSprite(`🛏️ ${TEAMS[bed.team].name}`, TEAMS[bed.team].color, 'rgba(0,0,0,0.5)', 0.45);
      s.position.set((x + x2) / 2 + 0.5, y + 2, (z + z2) / 2 + 0.5);
      this.scene.add(s);
      this.bedMarks.push(s);
    }
    // signs over the golden apple chests
    for (const c of w.chests) {
      const s = textSprite('🍏 Golden apples', '#ffe066', 'rgba(0,0,0,0.5)', 0.32);
      s.position.set(c.x + 0.5, c.y + 1.5, c.z + 0.5);
      s.visible = false;
      this.scene.add(s);
      this.chestLabels.push({ s, last: '' });
    }
    this.resize();
  }

  private chunkOf(x: number, z: number) { return Math.floor(z / CH) * (W / CH) + Math.floor(x / CH); }

  private buildChunk(i: number) {
    const cx = (i % (W / CH)) * CH, cz = Math.floor(i / (W / CH)) * CH;
    const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
    const w = this.w;
    const tw = 1 / TILES_X, th = 1 / this.atlasRows;
    for (let y = 0; y < H; y++) for (let z = cz; z < cz + CH; z++) for (let x = cx; x < cx + CH; x++) {
      const b = w.data[w.idx(x, y, z)];
      if (b === B.AIR) continue;
      for (const f of FACES) {
        const n = w.get(x + f.n[0], y + f.n[1], z + f.n[2]);
        if (!seeThrough(n) || (n === b && n !== B.PLATE)) continue;
        const t = faceTile(b, f.f);
        const u0 = (t % TILES_X) * tw, v0 = 1 - (Math.floor(t / TILES_X) + 1) * th;
        const base = pos.length / 3;
        // beds are a bit lower than a full block
        const top = isBed(b) ? 0.56 : b === B.PLATE ? 0.08 : 1;
        for (const c of f.c) pos.push(x + c[0], y + c[1] * top, z + c[2]);
        uv.push(u0, v0, u0 + tw, v0, u0 + tw, v0 + th * (f.f === 2 ? top : 1), u0, v0 + th * (f.f === 2 ? top : 1));
        for (let k = 0; k < 4; k++) col.push(f.s, f.s, f.s);
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const old = this.chunks[i];
    if (old) { this.scene.remove(old); old.geometry.dispose(); }
    if (!pos.length) { this.chunks[i] = null; return; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat);
    this.scene.add(m);
    this.chunks[i] = m;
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
  syncPlayers(ps: PlayerView[], me: number, mePark: boolean) {
    const seen = new Set<number>();
    for (const [slot, team, x, y, z, yaw, pitch, held, flags, hp, lc] of ps) {
      const leather = lc ?? -1, look = team * 100 + leather;
      if (slot === me) continue;
      const alive = (flags & FLAG.alive) !== 0, park = (flags & FLAG.park) !== 0;
      // people who are out are only seen by others who are out (in the arena and parkour)
      if (park ? !mePark : !alive) continue;
      seen.add(slot);
      let a = this.avatars.get(slot);
      if (a && a.look !== look) { this.scene.remove(a.g); this.avatars.delete(slot); a = undefined; }
      if (!a) { a = this.makeAvatar(team, leather); this.avatars.set(slot, a); this.scene.add(a.g); a.g.position.set(x, y, z); a.look = look; }
      a.x = x; a.y = y; a.z = z; a.yaw = yaw; a.pitch = pitch;
      if (a.heldId !== held) { a.heldId = held; heldLook(a.held, HELD_IDS[held] ?? null, Math.max(0, team)); if (a.held.visible) a.held.scale.multiplyScalar(0.7); }
      const armor = (flags & FLAG.armor) !== 0;
      if (a.armor !== armor) { a.armor = armor; a.armorMeshes.forEach((m) => m.visible = armor); }
      a.shieldUp = (flags & FLAG.shield) !== 0; a.shield.visible = a.shieldUp;
      a.crouch = (flags & FLAG.crouch) !== 0;
      const nm = this.names.get(slot) ?? 'Player';
      const key = hp * 1000 + nm.length;
      if (a.hp !== key) { a.hp = key; setSpriteText(a.label, `${nm} ❤${Math.ceil(hp / 2)}`, leather >= 0 ? LEATHER[leather].color : team >= 0 ? TEAMS[team].color : '#fff', 0.32); }
    }
    for (const [slot, a] of this.avatars) if (!seen.has(slot)) { this.scene.remove(a.g); this.avatars.delete(slot); }
  }
  /** Someone swung. */
  swingOf(slot: number) { const a = this.avatars.get(slot); if (a) a.swing = 1; }
  /** A taunt in a speech bubble over someone's head. */
  bubble(slot: number, text: string) {
    const a = this.avatars.get(slot);
    if (!a) return;
    if (a.bubble) a.g.remove(a.bubble);
    a.bubble = textSprite(`💬 ${text}`, '#222', 'rgba(255,255,255,0.92)', 0.38);
    a.bubble.position.y = 2.75;
    a.g.add(a.bubble);
    a.bubbleT = 3;
  }

  /** A neat, symmetrical blocky person in team colours (or the colour of their leather armor). Faces -z. */
  private makeAvatar(team: number, leather = -1): Avatar {
    const L = leather >= 0 ? LEATHER[leather] : null;
    const c = L ? L.color : team >= 0 ? TEAMS[team].color : '#cccccc', dark = L ? L.dark : team >= 0 ? TEAMS[team].dark : '#888';
    const skin = '#e8b98f', hair = '#5a3b20';
    const g = new THREE.Group();
    const inner = new THREE.Group(); g.add(inner);
    const head = new THREE.Group(); head.position.y = 1.5; inner.add(head);
    part(skin, 0.5, 0.5, 0.5, 0, 0.25, 0, head);
    part(hair, 0.54, 0.12, 0.54, 0, 0.5, 0, head); // top
    part(hair, 0.54, 0.3, 0.06, 0, 0.36, 0.25, head); // back
    part(hair, 0.54, 0.07, 0.04, 0, 0.42, -0.26, head); // fringe
    for (const sx of [-1, 1]) {
      part(hair, 0.04, 0.2, 0.5, sx * 0.26, 0.38, 0.02, head); // sides
      part('#ffffff', 0.12, 0.08, 0.02, sx * 0.11, 0.29, -0.255, head); // eyes
      part('#2a3a7a', 0.06, 0.08, 0.025, sx * 0.08, 0.29, -0.26, head);
      part('#7a3b2a', 0.03, 0.03, 0.02, sx * 0.09, 0.15, -0.255, head); // smile corners
    }
    part('#7a3b2a', 0.15, 0.03, 0.02, 0, 0.13, -0.255, head); // smile
    part(c, 0.5, 0.75, 0.25, 0, 1.125, 0, inner); // shirt
    part(skin, 0.18, 0.06, 0.02, 0, 1.47, -0.13, inner); // neck
    const armL = limb(c, 0.25, 0.75, -0.375, 1.5, inner), armR = limb(c, 0.25, 0.75, 0.375, 1.5, inner);
    for (const arm of [armL, armR]) part(skin, 0.26, 0.15, 0.26, 0, -0.68, 0, arm); // hands
    const legL = limb(dark, 0.25, 0.75, -0.125, 0.75, inner), legR = limb(dark, 0.25, 0.75, 0.125, 0.75, inner);
    for (const leg of [legL, legR]) part('#2a2a2a', 0.27, 0.14, 0.29, 0, -0.69, -0.01, leg); // shoes
    const held = new THREE.Mesh(boxGeo, mat('#ccc')); held.position.set(0, -0.72, -0.18); held.visible = false; armR.add(held);
    const shield = new THREE.Mesh(boxGeo, mat('#8a6535')); shield.scale.set(0.5, 0.65, 0.06); shield.position.set(0.05, -0.5, -0.2); shield.visible = false; armL.add(shield);
    part('#c0c0c0', 0.16, 0.16, 0.02, 0, 0, -0.6, shield);
    const armorMeshes = [part('#5fe0d8', 0.56, 0.8, 0.31, 0, 1.12, 0, inner), part('#5fe0d8', 0.56, 0.16, 0.56, 0, 2.04, 0, inner)];
    armorMeshes.forEach((m) => m.visible = false);
    if (L) { part(dark, 0.56, 0.14, 0.56, 0, 2.02, 0, inner); part('#5a3a1e', 0.52, 0.08, 0.27, 0, 0.8, 0, inner); } // leather cap and belt
    const label = textSprite('', c, undefined, 0.32); label.position.y = 2.35; g.add(label);
    return { inner, shield, bubble: null, bubbleT: 0, shieldUp: false, crouch: false, g, head, armL, armR, legL, legR, held, label, team, armor: false, armorMeshes, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, walk: 0, swing: 0, lx: 0, lz: 0, heldId: -1, hp: -1, look: 0 };
  }

  /** How dark it is, 0 (day) to 1 (night). */
  setNight(v: number) { this.nightGoal = v; }

  /** Phantoms from the snapshot. */
  setPhantoms(ph: Snap['ph']) {
    const seen = new Set<number>();
    for (const [id, x, y, z, yaw, st, team, hp, baby] of ph) {
      seen.add(id);
      let p = this.phantoms.get(id);
      if (!p) { p = this.makePhantom(); this.phantoms.set(id, p); this.scene.add(p.g); p.g.position.set(x, y, z); }
      p.x = x; p.y = y; p.z = z; p.yaw = yaw; p.st = PH_ST[st]; p.team = team;
      p.g.scale.setScalar(baby ? 0.55 : 1);
      const key = team < 0 ? '' : `${team},${hp},${baby},${st}`;
      if (key !== p.key) {
        p.key = key;
        if (p.label) { p.g.remove(p.label); p.label = null; }
        if (team >= 0) {
          const what = PH_ST[st] === 'sleep' ? 'asleep' : PH_ST[st] === 'rest' ? 'resting' : baby ? '🍼 training' : `❤ ${hp}%`;
          p.label = textSprite(`🦇 ${TEAMS[team].name} · ${what}`, TEAMS[team].color, 'rgba(0,0,0,0.5)', 0.26);
          p.label.position.y = 1.2 / (baby ? 0.55 : 1);
          p.g.add(p.label);
        }
      }
    }
    for (const [id, p] of this.phantoms) if (!seen.has(id)) { this.scene.remove(p.g); this.phantoms.delete(id); }
  }
  /** A flying night creature: dark blue-grey body, big wings and glowing green eyes. Faces -z. */
  private makePhantom(): PhantomView {
    const g = new THREE.Group();
    const body = new THREE.Group(); g.add(body);
    const c = '#3c4d74', dark = '#26324f', light = '#5c7aa8';
    part(c, 0.55, 0.28, 1.0, 0, 0, 0, body); // body
    part(light, 0.4, 0.06, 0.8, 0, -0.16, 0, body); // belly
    part(c, 0.5, 0.36, 0.45, 0, 0.04, -0.68, body); // head
    part(dark, 0.3, 0.12, 0.5, 0, 0.02, 0.7, body); // tail
    part(dark, 0.5, 0.06, 0.35, 0, 0.0, 1.05, body); // tail fin
    const eyes: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(boxGeo, eyeMat); e.scale.set(0.14, 0.08, 0.03); e.position.set(sx * 0.13, 0.1, -0.915); body.add(e); eyes.push(e); }
    const wing = (sx: number) => {
      const w = new THREE.Group(); w.position.set(sx * 0.27, 0.08, -0.1); body.add(w);
      part(c, 0.7, 0.05, 0.6, sx * 0.35, 0, 0, w);
      part(dark, 0.6, 0.05, 0.4, sx * 0.95, 0, 0.12, w);
      return w;
    };
    const zzz = textSprite('💤', '#fff', 'rgba(0,0,0,0)', 0.35); zzz.position.y = 0.7; zzz.visible = false; g.add(zzz);
    return { g, body, wingL: wing(-1), wingR: wing(1), eyes, zzz, label: null, x: 0, y: 0, z: 0, yaw: 0, st: 'fly', team: -1, flap: Math.random() * 6, key: '' };
  }
  /** Little hearts float up when a phantom is tamed or has a baby. */
  love(x: number, y: number, z: number) {
    for (let i = 0; i < 9; i++) {
      const s = textSprite('❤️', '#fff', 'rgba(0,0,0,0)', 0.4);
      s.position.set(x + (Math.random() - 0.5) * 1.6, y + Math.random() * 0.8, z + (Math.random() - 0.5) * 1.6);
      this.scene.add(s);
      this.hearts.push({ s, vy: 0.8 + Math.random() * 0.8, life: 2 + Math.random() });
    }
  }
  /** A phantom under the crosshair (for hitting or jumping on). */
  pickPhantom(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best = -1, bt = max;
    for (const [id, p] of this.phantoms) {
      if (id === this.rideId) continue;
      const q = p.g.position, r = 0.7 * p.g.scale.x;
      const t = (q.x - ox) * dx + (q.y - oy) * dy + (q.z - oz) * dz;
      if (t < 0 || t > bt) continue;
      if (Math.hypot(ox + dx * t - q.x, oy + dy * t - q.y, oz + dz * t - q.z) < r) { bt = t; best = id; }
    }
    return { id: best, t: bt };
  }
  phantomAt(id: number) { const p = this.phantoms.get(id); return p ? { pos: p.g.position, st: p.st, team: p.team } : null; }
  nearestPhantom(x: number, y: number, z: number, max: number, ok: (st: string, team: number) => boolean) {
    let best = -1, bd = max;
    for (const [id, p] of this.phantoms) {
      if (!ok(p.st, p.team)) continue;
      const d = Math.hypot(p.g.position.x - x, p.g.position.y - y, p.g.position.z - z);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  private stepSky(dt: number, now: number) {
    this.night += (this.nightGoal - this.night) * Math.min(1, dt * 2);
    const n = this.night;
    const day = new THREE.Color('#8fc8ff'), dark = new THREE.Color('#0b1030');
    const sky = day.lerp(dark, n);
    (this.scene.background as THREE.Color).copy(sky);
    (this.scene.fog as THREE.Fog).color.copy(sky);
    const lit = 1 - n * 0.66;
    this.mat.color.setRGB(lit, lit, lit * (1 + n * 0.25));
    this.hemi.intensity = 1.6 - n * 1.1;
    this.sun.intensity = 1.4 - n * 1.2;
    this.stars.visible = this.moon.visible = n > 0.02;
    (this.stars.material as THREE.PointsMaterial).opacity = n;
    (this.moon.material as THREE.MeshBasicMaterial).opacity = n;
    this.stars.position.copy(this.cam.position);
    this.stars.rotation.y = now * 0.005;
    this.moon.position.set(this.cam.position.x + 60, this.cam.position.y + 70, this.cam.position.z - 80);
    this.moon.lookAt(this.cam.position);
  }
  private stepPhantoms(dt: number) {
    const k = Math.min(1, dt * 10);
    for (const [id, p] of this.phantoms) {
      const g = p.g;
      if (id === this.rideId) { g.position.set(this.ridePos.x, this.ridePos.y - 0.45, this.ridePos.z); p.yaw = this.ridePos.yaw; }
      else { g.position.x += (p.x - g.position.x) * k; g.position.y += (p.y - g.position.y) * k; g.position.z += (p.z - g.position.z) * k; }
      let dy = p.yaw - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      g.rotation.y += dy * Math.min(1, dt * 6);
      const asleep = p.st === 'sleep' || p.st === 'rest';
      p.flap += dt * (p.st === 'swoop' ? 6 : 9);
      const f = asleep ? 0 : p.st === 'swoop' ? -0.25 + Math.sin(p.flap) * 0.15 : Math.sin(p.flap) * 0.6;
      p.wingL.rotation.z = f; p.wingR.rotation.z = -f;
      if (asleep) { p.wingL.rotation.z = 0.9; p.wingR.rotation.z = -0.9; }
      p.body.rotation.x = p.st === 'swoop' ? -0.45 : p.st === 'rise' ? 0.35 : 0;
      p.body.position.y = asleep ? 0 : Math.sin(p.flap * 0.5) * 0.08;
      p.eyes.forEach((e) => e.visible = !asleep);
      p.zzz.visible = asleep;
    }
    for (const h of this.hearts) { h.life -= dt; h.s.position.y += h.vy * dt; if (h.life <= 0) this.scene.remove(h.s); }
    this.hearts = this.hearts.filter((h) => h.life > 0);
  }

  setDrops(drops: Snap['drops']) {
    const seen = new Set<number>();
    const colors = ['#e6e6e6', '#f4cf3a', '#5fe0d8', '#3fd36a'];
    for (const [id, k, x, y, z, n] of drops) {
      seen.add(id);
      let g = this.drops.get(id);
      if (!g) {
        g = new THREE.Group();
        const m = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: colors[k], emissive: colors[k], emissiveIntensity: 0.35 }));
        m.scale.setScalar(0.3); g.add(m);
        g.position.set(x, y + 0.3, z);
        g.userData = { n: -1 };
        this.scene.add(g); this.drops.set(id, g);
      }
      if (g.userData.n !== n) {
        g.userData.n = n;
        const s = 0.25 + Math.min(0.25, n * 0.01);
        (g.children[0] as THREE.Mesh).scale.setScalar(s);
        if (g.children[1]) g.remove(g.children[1]);
        if (n > 1) { const l = textSprite(`${n} ${RES[k]}`, colors[k], 'rgba(0,0,0,0.4)', 0.28); l.position.y = 0.55; g.add(l); }
      }
    }
    for (const [id, g] of this.drops) if (!seen.has(id)) { this.scene.remove(g); this.drops.delete(id); }
  }

  setArrows(arrows: Snap['arrows']) {
    const seen = new Set<number>();
    for (const [id, x, y, z, vx, vz] of arrows) {
      seen.add(id);
      let a = this.arrows.get(id);
      if (!a) { const m = new THREE.Mesh(boxGeo, mat('#ddd')); m.scale.set(0.05, 0.05, 0.6); this.scene.add(m); a = { m, x, y, z, vx, vz, vy: 0 }; this.arrows.set(id, a); }
      a.vy = (y - a.y) * 15; a.x = x; a.y = y; a.z = z; a.vx = vx; a.vz = vz;
      a.m.position.set(x, y, z);
      a.m.lookAt(x + vx, y + a.vy * 0.06, z + vz);
    }
    for (const [id, a] of this.arrows) if (!seen.has(id)) { this.scene.remove(a.m); this.arrows.delete(id); }
  }

  setLit(lit: Snap['lit']) {
    const seen = new Set<number>();
    for (const [id, x, y, z] of lit) {
      seen.add(id);
      let m = this.lit.get(id);
      if (!m) { m = new THREE.Mesh(boxGeo, new THREE.MeshLambertMaterial({ color: '#d23a2a', emissive: '#ffffff', emissiveIntensity: 0 })); m.position.set(x, y + 0.5, z); this.scene.add(m); this.lit.set(id, m); }
    }
    for (const [id, m] of this.lit) if (!seen.has(id)) { this.scene.remove(m); this.lit.delete(id); }
  }

  private fireCells: number[] = [];
  setFire(cells: number[]) { this.fireCells = cells; }

  setTimers(dia: number, em: number, playing: boolean) {
    for (const l of this.labels) {
      const t = l.kind === 'diamond' ? dia : em;
      const own = this.owners[l.i] ?? -1;
      const text = playing ? `${own >= 0 ? `🚩 ${TEAMS[own].name}: ` : ''}${l.kind === 'diamond' ? '💎 Diamond' : '🟩 Emerald'} in ${t}s` : '';
      if (text !== l.last) { l.last = text; setSpriteText(l.s, text || ' ', own >= 0 ? TEAMS[own].color : l.kind === 'diamond' ? '#7ff5ec' : '#7ff59a', 0.42); l.s.visible = !!text; }
    }
  }
  setOwners(owner: number[]) { this.owners = owner; }
  setChests(empty: boolean[], playing: boolean) {
    this.chestLabels.forEach((l, t) => {
      const text = empty[t] ? '🍏 Empty' : '🍏 Golden apples';
      if (text !== l.last) { l.last = text; setSpriteText(l.s, text, empty[t] ? '#bbbbbb' : '#ffe066', 0.32); }
      l.s.visible = playing;
    });
  }
  /** TNT going off: a flash and big puffs of smoke. */
  explode(x: number, y: number, z: number) {
    for (let i = 0; i < 26; i++) {
      const fire = i < 8;
      const m = new THREE.Mesh(fire ? boxGeo : puffGeo, new THREE.MeshLambertMaterial({ color: fire ? (i % 2 ? '#ffb02e' : '#ff6a1a') : ['#f2f2f2', '#d9d9d9', '#bdbdbd', '#a0a0a0'][i % 4], transparent: true, opacity: 0.9, depthWrite: false }));
      const a = Math.random() * Math.PI * 2, up = Math.random();
      const sp = fire ? 6 : 2 + Math.random() * 3;
      m.position.set(x + (Math.random() - 0.5), y + 0.5 + Math.random() * 0.5, z + (Math.random() - 0.5));
      m.scale.setScalar(fire ? 0.5 : 0.6 + Math.random() * 0.5);
      this.scene.add(m);
      const max = fire ? 0.35 : 1.2 + Math.random() * 0.8;
      this.puffs.push({ m, vx: Math.cos(a) * sp * (1 - up * 0.5), vy: 1 + up * 3, vz: Math.sin(a) * sp * (1 - up * 0.5), life: max, max, grow: fire ? 3 : 1.6 });
    }
  }
  setBeds(up: boolean[], inGame: boolean[], playing: boolean) {
    this.bedMarks.forEach((s, t) => s.visible = playing && up[t] && inGame[t]);
  }

  /** Clear the waiting platform (when the game starts). */
  clearLobby() { this.w.clearLobby(); }

  render(dt: number) {
    // rebuild a few changed chunks a frame
    let n = 0;
    for (const i of this.dirty) { this.dirty.delete(i); this.buildChunk(i); if (++n >= 6) break; }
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
      // holding something: the arm comes forward a little
      a.armR.rotation.x = s * 0.5 - Math.sin(a.swing * Math.PI) * 1.6 - (a.heldId > 0 ? 0.35 : 0);
      // crouching: lean forward and bend down a bit
      a.inner.rotation.x = a.crouch ? 0.35 : 0;
      a.inner.position.y = a.crouch ? -0.15 : 0;
      if (a.bubble) { a.bubbleT -= dt; if (a.bubbleT <= 0) { a.g.remove(a.bubble); a.bubble = null; } }
    }
    for (const g of this.drops.values()) { g.children[0].rotation.y += dt * 2; g.children[0].position.y = Math.sin(now * 3 + g.id) * 0.08; }
    for (const a of this.arrows.values()) { a.m.position.x += a.vx * dt; a.m.position.z += a.vz * dt; }
    for (const m of this.lit.values()) { const f = Math.sin(now * 18) > 0; (m.material as THREE.MeshLambertMaterial).emissiveIntensity = f ? 0.8 : 0; m.scale.setScalar(1 + (f ? 0.06 : 0)); }
    // fire flickers
    const tmp = new THREE.Object3D();
    let fc = 0;
    for (let i = 0; i + 2 < this.fireCells.length && fc < 200; i += 3) {
      const fl = 0.85 + Math.sin(now * 20 + i) * 0.1;
      tmp.position.set(this.fireCells[i] + 0.5, this.fireCells[i + 1] + 0.5 + Math.sin(now * 13 + i) * 0.05, this.fireCells[i + 2] + 0.5);
      tmp.scale.set(1.05 * fl, 1.1 * fl, 1.05 * fl);
      tmp.updateMatrix();
      this.fire.setMatrixAt(fc++, tmp.matrix);
    }
    this.fire.count = fc;
    this.fire.instanceMatrix.needsUpdate = true;
    // the held item swings when you hit or place
    this.swing = Math.max(0, this.swing - dt * 5);
    const sw = Math.sin(this.swing * Math.PI);
    const id = this.viewHeld;
    heldLook(this.viewItem, id, this.myTeam);
    this.viewItem.scale.multiplyScalar(0.55);
    this.viewItem.position.set(0.45 - sw * 0.15, -0.42 + sw * 0.12, -0.75 - sw * 0.2);
    this.viewItem.rotation.set(-0.3 - sw * 0.9, -0.4, id?.startsWith('sword') ? 0.5 : 0);
    if (id?.startsWith('sword')) this.viewItem.scale.set(0.04, 0.4, 0.07);
    this.viewArm.position.set(0.5 - sw * 0.1, -0.55 + sw * 0.1, -0.55 - sw * 0.2);
    this.viewArm.rotation.set(-0.2 - sw * 0.8, -0.3, 0);
    this.viewArm.visible = !id && this.showHand;
    this.viewShieldMesh.visible = this.viewShield;
    // smoke puffs drift, grow and fade
    for (const p of this.puffs) {
      p.life -= dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      p.vx *= Math.pow(0.15, dt); p.vz *= Math.pow(0.15, dt); p.vy *= Math.pow(0.4, dt);
      p.m.scale.multiplyScalar(1 + p.grow * dt);
      p.m.rotation.y += dt;
      (p.m.material as THREE.MeshLambertMaterial).opacity = Math.max(0, p.life / p.max) * 0.85;
      if (p.life <= 0) { this.scene.remove(p.m); (p.m.material as THREE.Material).dispose(); }
    }
    this.puffs = this.puffs.filter((p) => p.life > 0);
    this.stepPhantoms(dt);
    this.stepSky(dt, now);
    this.r.render(this.scene, this.cam);
  }

  /** A person under the crosshair (for hitting). */
  pickPlayer(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, rayBody: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, x: number, y: number, z: number) => number) {
    let best = -1, bt = max;
    for (const [slot, a] of this.avatars) {
      const t = rayBody(ox, oy, oz, dx, dy, dz, a.g.position.x, a.g.position.y, a.g.position.z);
      if (t >= 0 && t < bt) { bt = t; best = slot; }
    }
    return { slot: best, t: bt };
  }
  avatarPos(slot: number) { const a = this.avatars.get(slot); return a ? a.g.position : null; }

  dispose() {
    this.mat.map?.dispose(); this.mat.dispose();
    for (const c of this.chunks) c?.geometry.dispose();
    this.r.dispose();
    // hand the graphics memory back straight away, so the next game (or Steal!) gets a fresh start
    this.r.forceContextLoss();
  }
}
