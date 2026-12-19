// The Endless Library's drawing: each world (the Great Stacks, Hearthpage, the three books and the Margin), the
// heroes from My Character, monsters, bosses, story folk, steeds, pickups, warning circles and effects.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { CHIBI_HEAD, animate, bakeRig, buildPerson, chibify, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import { AREAS, ENEMIES, PAINT, type SteedKind, FLOWERS, FOLK, GROW_MS, PARTY, PLOTS, SPLASHES, SWORDS, checkpoint, plotPos, type AreaId, type Pad } from './data';
import {
  addSatchel, bookArt, buildFlower, buildFolk, buildMonster, buildOwl, buildPickup, buildPlot, buildSteed, buildSword, buildWand,
  canvasTex, glow, mat, mesh, noOutline, paper, toon, type Monster,
} from './models';
import { BOOK_COLORS, buildProp, spineMat } from './props';
import { COCOON, ES, PK, PR, WS, type State } from './sim';
import { heightAt, paintable, paintGrid, propsOf } from './world';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character;
  x: number; y: number; z: number; yaw: number; hp: number; max: number;
  held: number; swing: number; dead: boolean; sword: number; splash: number; riding: boolean;
}

interface PersonV {
  rig: Rig; key: string; tag: THREE.Sprite | null; sword: THREE.Group | null; wand: THREE.Group | null; gear: string;
  lastSwing: number; swingT: number; px: number; pz: number; speed: number; steed: ReturnType<typeof buildSteed> | null; held: number;
}
interface EnemyV { m: Monster; rig?: Rig; k: number; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; speed: number; atk: number; atkT: number; bar: THREE.Sprite | null; barV: number; seen: boolean; flag: number }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'ring' | 'puff' | 'text' | 'flash' | 'swipe' | 'rise'; vx?: number; vy?: number; vz?: number; s?: number }
interface FolkV { g: THREE.Group; who: string; hx: number; hz: number; tx: number; tz: number; wait: number; tag: THREE.Sprite }

const BONES = ['hips', 'torso', 'head', 'jaw', 'armL', 'armR', 'elbowL', 'elbowR', 'handL', 'handR', 'legL', 'legR', 'kneeL', 'kneeR'];
function rigFrom(root: THREE.Object3D): Rig {
  const g = (n: string) => root.getObjectByName(n) as THREE.Group;
  void BONES;
  return {
    root: root as THREE.Group, hips: g('hips'), torso: g('torso'), head: g('head'), jaw: root.getObjectByName('jaw') ?? undefined,
    arm: [g('armL'), g('armR')], elbow: [g('elbowL'), g('elbowR')], leg: [g('legL'), g('legR')], knee: [g('kneeL'), g('kneeR')], hand: [g('handL'), g('handR')],
    phase: Math.random() * 10,
  };
}

const AREAS_NEED = Math.round(PAINT.need * 100);
const PAINT_COLORS = ['#ff5a7a', '#ffd23a', '#5ad88a', '#6fb6ff', '#b07aff', '#ff8a3a'];

function skyTex(c: [string, string, string]) {
  return canvasTex(16, 256, (x) => {
    const gr = x.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, c[0]); gr.addColorStop(0.55, c[1]); gr.addColorStop(1, c[2]);
    x.fillStyle = gr; x.fillRect(0, 0, 16, 256);
  });
}

function runeCircle(color = '#f2b544') {
  return canvasTex(512, 512, (c) => {
    c.translate(256, 256);
    c.strokeStyle = color; c.fillStyle = color;
    c.globalAlpha = 0.85;
    for (const [r, w] of [[250, 6], [228, 3], [160, 4], [90, 3]]) { c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke(); }
    c.font = '700 22px Georgia, serif'; c.textAlign = 'center';
    const runes = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 24; i++) { c.save(); c.rotate((i / 24) * Math.PI * 2); c.fillText(runes[i], 0, -236); c.restore(); }
    c.lineWidth = 3;
    for (let i = 0; i < 8; i++) { c.save(); c.rotate((i / 8) * Math.PI * 2); c.beginPath(); c.moveTo(0, -160); c.lineTo(0, -228); c.stroke(); c.beginPath(); c.moveTo(-60, -60); c.lineTo(0, -158); c.lineTo(60, -60); c.stroke(); c.restore(); }
    c.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 88, a = (i / 10) * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.stroke();
  });
}

/** Floating things: pages, snow, sand, fireflies, embers. */
class Particles {
  mesh: THREE.InstancedMesh;
  private p: Float32Array;
  private v: Float32Array;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private s = new THREE.Vector3();
  constructor(private n: number, geo: THREE.BufferGeometry, material: THREE.Material, private kind: 'page' | 'snow' | 'dust' | 'fly' | 'candle', private size = 1) {
    this.mesh = new THREE.InstancedMesh(geo, material, n);
    this.mesh.frustumCulled = false;
    noOutline(this.mesh);
    this.p = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.reset(i, 0, 0, true);
  }
  private reset(i: number, cx: number, cz: number, any: boolean) {
    const k = this.kind;
    this.p[i * 3] = cx + (Math.random() - 0.5) * 70;
    this.p[i * 3 + 1] = k === 'candle' ? 6 + Math.random() * 9 : any || k === 'fly' || k === 'dust' ? Math.random() * 18 : 18 + Math.random() * 4;
    this.p[i * 3 + 2] = cz + (Math.random() - 0.5) * 70;
    if (k === 'candle') { const a = Math.random() * 6.28, d = Math.random() * 26; this.p[i * 3] = Math.sin(a) * d; this.p[i * 3 + 2] = Math.cos(a) * d; }
    this.v[i * 3] = k === 'snow' ? 0.4 : k === 'dust' ? 2 : (Math.random() - 0.5) * 1.2;
    this.v[i * 3 + 1] = k === 'snow' ? -1.6 - Math.random() : k === 'page' ? -0.5 - Math.random() * 0.4 : (Math.random() - 0.5) * 0.4;
    this.v[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
  }
  update(dt: number, t: number, cx: number, cz: number) {
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      if (this.kind === 'candle') this.p[o + 1] += Math.sin(t * 0.8 + i) * 0.004;
      else { this.p[o] += this.v[o] * dt; this.p[o + 1] += this.v[o + 1] * dt; this.p[o + 2] += this.v[o + 2] * dt; }
      if (this.kind !== 'candle' && (this.p[o + 1] < -0.5 || Math.abs(this.p[o] - cx) > 36 || Math.abs(this.p[o + 2] - cz) > 36)) this.reset(i, cx, cz, this.kind === 'fly' || this.kind === 'dust');
      if (this.kind === 'fly') this.p[o + 1] = 0.8 + Math.abs(Math.sin(t * 0.5 + i)) * 3;
      this.e.set(t * (i % 3 + 1) * 0.6, t * 0.7 + i, t * 0.3 * (i % 2));
      this.q.setFromEuler(this.kind === 'page' ? this.e : this.e.set(0, 0, 0));
      const sc = this.size * (this.kind === 'fly' ? 0.6 + Math.sin(t * 4 + i) * 0.4 : 1);
      this.s.set(sc, sc, sc);
      this.m.compose(new THREE.Vector3(this.p[o], this.p[o + 1], this.p[o + 2]), this.q, this.s);
      this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 500);
  area: AreaId | '' = '';
  private world = new THREE.Group();
  private outline: OutlineEffect;
  private hemi = new THREE.HemisphereLight('#ffffff', '#806040', 1.8);
  private sun = new THREE.DirectionalLight('#ffffff', 2.4);
  private myLight = new THREE.PointLight('#ffd88a', 0, 16, 1.6);
  private people = new Map<number, PersonV>();
  private enemies = new Map<number, EnemyV>();
  private templates = new Map<number, Monster>();
  private projPool: THREE.Mesh[] = [];
  private pickV = new Map<number, THREE.Group>();
  private pickTpl = new Map<number, THREE.Group>();
  private warnPool: THREE.Mesh[] = [];
  private fxs: Fx[] = [];
  private particles: Particles[] = [];
  private time = 0;
  private owl: ReturnType<typeof buildOwl> | null = null;
  private lanternCore: THREE.Object3D | null = null;
  private steedKind: SteedKind = 'horse';
  private plots: { g: THREE.Group; flower: THREE.Group | null; key: string; sparkle: THREE.Mesh }[] = [];
  private folk = new Map<string, FolkV>();
  private gates: THREE.Group[] = [];
  private circle: THREE.Group | null = null;
  private padKey = '';
  private padGroup = new THREE.Group();
  private falls: THREE.Mesh[] = [];
  private projGeo = new THREE.SphereGeometry(0.16, 10, 8);
  private projMats = new Map<number, THREE.Material>();
  private warnMats = [0, 1, 2, 3, 4].map((k) => new THREE.MeshBasicMaterial({ color: ['#ff3a2a', '#ff7a1a', '#ffffff', '#5ac8ff', '#ffd23a'][k], transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
  private warnGeo = new THREE.RingGeometry(0.0, 1, 32).rotateX(-Math.PI / 2);
  private warnRimGeo = new THREE.RingGeometry(0.92, 1, 40).rotateX(-Math.PI / 2);
  private warnRims: THREE.Mesh[] = [];
  twist = '';
  private night = false;
  // ---------- paint: books start grey and get painted back to life ----------
  private paintArea: AreaId | '' = '';
  private paintCells = new Uint8Array(0);
  private paintPct = 0;
  private ground: { mesh: THREE.Mesh; base: Float32Array; grey: Float32Array; cx: Int16Array; cz: Int16Array; tx: Float32Array; tz: Float32Array; byCell: Map<number, number[]>; outside: Uint8Array } | null = null;
  private paintProps: { g: THREE.Object3D; cells: number[]; on: boolean; x: number; y: number; z: number; s: number }[] = [];
  private sceneryObjs: THREE.Object3D[] = [];
  private greyMats = new Map<THREE.Material, THREE.Material>();
  private origMat = new WeakMap<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private worldBright = true;
  /** How much of this book is painted, 0-100. */
  get color() { return this.paintPct; }
  /** Where things you can talk to are (for E). */
  talkSpots = new Map<string, THREE.Vector3>();

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !phone;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = !phone;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -34; sc.right = sc.top = 34; sc.near = 5; sc.far = 140;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.world, this.camera, this.myLight);
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.0045 : 0.0034, defaultColor: [0.1, 0.07, 0.06], defaultAlpha: 1 });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- worlds ----------
  private clearWorld() {
    const geos = new Set<THREE.BufferGeometry>();
    this.world.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) geos.add(m.geometry); });
    for (const g of geos) if (!g.userData.keep) g.dispose();
    this.world.clear();
    this.particles = []; this.plots = []; this.gates = []; this.falls = [];
    this.ground = null; this.paintProps = []; this.sceneryObjs = []; this.worldBright = true;
    this.owl = null; this.lanternCore = null; this.circle = null; this.padKey = '';
    for (const f of this.folk.values()) f.g.removeFromParent();
    this.folk.clear();
    this.talkSpots.clear();
    for (const v of this.enemies.values()) v.m.g.removeFromParent();
    this.enemies.clear();
    for (const v of this.pickV.values()) v.removeFromParent();
    this.pickV.clear();
    this.padGroup = new THREE.Group();
  }

  setArea(id: AreaId, st: State) {
    if (this.area === id) return;
    this.area = id;
    this.clearWorld();
    const a = AREAS[id];
    this.scene.background = skyTex(a.sky);
    this.scene.fog = new THREE.Fog(a.fog, id === 'stacks' ? 40 : 60, id === 'stacks' ? 150 : 190);
    this.hemi.color.set(id === 'stacks' ? '#ffe0b0' : '#ffffff');
    this.hemi.groundColor.set(a.ground[0]);
    this.sun.color.set(a.sun);
    this.applyLight();
    this.world.add(this.terrain(id));
    this.world.add(this.padGroup);
    for (const p of propsOf(id)) {
      if (p.k === 'quill') {
        this.owl = buildOwl();
        this.owl.g.position.set(p.x, 0, p.z);
        this.world.add(this.owl.g);
        this.talkSpots.set('quill', new THREE.Vector3(p.x, 0, p.z));
        continue;
      }
      const g = buildProp(p.k, Math.floor(Math.abs(p.x * 13 + p.z * 7)));
      g.position.set(p.x, heightAt(id, p.x, p.z) - (p.k === 'mesa' ? 0.5 : 0), p.z);
      g.rotation.y = p.rot;
      g.scale.setScalar(p.s);
      this.world.add(g);
      if (paintable(id)) this.paintProps.push({ g, cells: this.cellsNear(id, p.x, p.z, Math.max(1.3, p.r * 0.9)), on: true, x: p.x, y: g.position.y, z: p.z, s: p.s });
      if (p.k === 'lantern') {
        this.lanternCore = g.getObjectByName('core') ?? null;
      }
      if (p.k === 'waterfall') { const f = g.getObjectByName('falls') as THREE.Mesh; if (f) this.falls.push(f); }
    }
    const before = this.world.children.length;
    this.scenery(id);
    this.sceneryObjs = this.world.children.slice(before);
    if (paintable(id)) this.applyPaintAll();
    if (id === 'hearth') {
      for (let i = 0; i < PLOTS; i++) {
        const [x, z] = plotPos(i);
        const g = buildPlot();
        g.position.set(x, 0, z);
        g.rotation.y = Math.atan2(x, z);
        const sparkle = noOutline(mesh(new THREE.OctahedronGeometry(0.25), glow('#ffd23a', 2), 0, 1.6, 0));
        sparkle.visible = false;
        g.add(sparkle);
        this.world.add(g);
        this.plots.push({ g, flower: null, key: '', sparkle });
      }
      const shop = AREAS.hearth;
      void shop;
      for (let i = 0; i < PARTY.checkpoints; i++) {
        const [x, z] = checkpoint(i);
        const gate = new THREE.Group();
        gate.position.set(x, 0, z);
        gate.rotation.y = Math.atan2(x, z) + Math.PI / 2;
        gate.add(mesh(new THREE.TorusGeometry(3.2, 0.2, 8, 24, Math.PI), glow('#ffd23a', 0.8), 0, 0, 0));
        gate.visible = false;
        this.world.add(gate);
        this.gates.push(gate);
      }
    }
    if (id === 'margin') {
      const c = new THREE.Group();
      const [bx, bz] = a.bossAt!;
      c.position.set(bx, 0.05, bz + 8);
      c.add(noOutline(mesh(new THREE.CircleGeometry(6, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeCircle('#6fb6ff'), transparent: true, depthWrite: false }))));
      const lectern = new THREE.Group();
      lectern.add(mesh(new THREE.CylinderGeometry(0.3, 0.5, 1.1, 10), mat('#6a4a2a'), 0, 0.55, 0));
      const book = mesh(new THREE.BoxGeometry(1.2, 0.08, 0.8), toon({ color: '#ffffff', map: paper(), emissive: '#fff4c0', emissiveIntensity: 0.6 }), 0, 1.2, 0);
      book.rotation.x = -0.4;
      lectern.add(book);
      c.add(lectern);
      c.visible = false;
      this.world.add(c);
      this.circle = c;
    }
    this.update(st);
  }

  private terrain(id: AreaId) {
    const a = AREAS[id];
    const size = (a.radius + 40) * 2, seg = this.phone ? 90 : 140;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const cols = new Float32Array(pos.count * 3);
    const c0 = new THREE.Color(a.ground[0]), c1 = new THREE.Color(a.ground[1]), c = new THREE.Color();
    const stone = new THREE.Color('#c8b89a'), road = new THREE.Color('#a89a86'), wood = new THREE.Color('#7a5232'), wood2 = new THREE.Color('#9a6a42');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z);
      pos.setY(i, heightAt(id, x, z));
      const n = Math.sin(x * 0.31) * Math.cos(z * 0.27) * 0.5 + Math.sin(x * 0.9 + z * 0.7) * 0.25 + 0.5;
      c.copy(c0).lerp(c1, Math.max(0, Math.min(1, n)));
      if (id === 'stacks') {
        const ring = Math.floor(d / 2.2) % 2, ang = Math.floor(((Math.atan2(x, z) + Math.PI) / (Math.PI * 2)) * 48) % 2;
        c.copy(ring ^ ang ? wood : wood2);
      } else if (id === 'hearth') {
        if (d < 20) c.copy(stone).lerp(c1, ((Math.floor(x) + Math.floor(z)) & 1) * 0.06);
        else if (d > 22 && d < 30) c.copy(road).multiplyScalar(0.92 + ((Math.floor(x * 0.7) + Math.floor(z * 0.7)) & 1) * 0.08);
      } else if (id === 'jungle' && heightAt(id, x, z) < 0.15 && n > 0.7) c.set('#3a7a3a');
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const m = toon({ vertexColors: true });
    m.userData.outlineParameters = { visible: false };
    const g = new THREE.Mesh(geo, m);
    g.receiveShadow = true;
    if (paintable(id)) {
      // remember the real colors, make a paper-grey copy, and work out which paint cells each corner of the ground
      // sits between (so painted patches blend softly instead of looking like squares)
      const grid = paintGrid(id);
      const n = pos.count, base = cols.slice(), grey = new Float32Array(n * 3);
      const cx = new Int16Array(n), cz = new Int16Array(n), tx = new Float32Array(n), tz = new Float32Array(n), outside = new Uint8Array(n);
      const byCell = new Map<number, number[]>();
      for (let i = 0; i < n; i++) {
        const x = pos.getX(i), z = pos.getZ(i);
        const lum = base[i * 3] * 0.3 + base[i * 3 + 1] * 0.55 + base[i * 3 + 2] * 0.15;
        const k = 0.62 + lum * 0.5, wob = Math.sin(x * 1.7 + z * 0.9) * 0.02;
        grey[i * 3] = (0.93 + wob) * k; grey[i * 3 + 1] = (0.91 + wob) * k; grey[i * 3 + 2] = (0.86 + wob) * k;
        const fx = (x + grid.R) / grid.cell - 0.5, fz = (z + grid.R) / grid.cell - 0.5;
        const ix = Math.floor(fx), iz = Math.floor(fz);
        tx[i] = fx - ix; tz[i] = fz - iz;
        outside[i] = Math.hypot(x, z) > grid.R - 3 ? 1 : 0;
        cx[i] = ix; cz[i] = iz;
        if (ix >= -1 && iz >= -1 && ix < grid.G && iz < grid.G) {
          const key = (iz + 1) * (grid.G + 1) + (ix + 1);
          let l = byCell.get(key);
          if (!l) byCell.set(key, (l = []));
          l.push(i);
        }
      }
      this.ground = { mesh: g, base, grey, cx, cz, tx, tz, byCell, outside };
    }
    return g;
  }

  /** Walls, far-off castles and mountains, and floating things for each world. */
  private scenery(id: AreaId) {
    const a = AREAS[id];
    const W = this.world;
    const add = (o: THREE.Object3D) => { W.add(o); return o; };
    const P = (n: number) => (this.phone ? Math.round(n * 0.5) : n);
    if (id === 'stacks') {
      add(noOutline(mesh(new THREE.CircleGeometry(9.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeCircle(), transparent: true, depthWrite: false }), 0, 0.03, 0)));
      // the circular wall of bookshelves, two floors high, with a balcony
      const segs = 40, R = 31.5, H = 17;
      const shelf = mat('#4a2e1a', 0.9);
      const sh = mesh(new THREE.CylinderGeometry(R + 1.2, R + 1.2, H, segs, 1, true), toon({ color: '#3a2412', side: THREE.BackSide }), 0, H / 2, 0);
      sh.receiveShadow = false;
      add(sh);
      const shelves = 7;
      const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), toon({ color: '#ffffff' }), segs * shelves * 9);
      noOutline(books);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
      let n = 0;
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2;
        const cx = Math.sin(ang) * R, cz = Math.cos(ang) * R;
        const post = mesh(new THREE.BoxGeometry(0.4, H, 1.2), shelf, Math.sin(ang + 0.078) * R, H / 2, Math.cos(ang + 0.078) * R);
        post.rotation.y = ang;
        add(post);
        for (let row = 0; row < shelves; row++) {
          const y = 0.6 + row * 2.3 + (row > 2 ? 0.6 : 0);
          const board = mesh(new THREE.BoxGeometry(5.0, 0.15, 1.0), shelf, cx, y - 0.1, cz);
          board.rotation.y = ang;
          add(board);
          for (let b = 0; b < 9; b++) {
            const off = -2.1 + b * 0.5 + ((s * 7 + row * 3 + b) % 3) * 0.04;
            const h = 1.2 + ((s * 13 + row * 5 + b * 7) % 5) * 0.14;
            const bx = cx + Math.cos(ang) * off * -1, bz = cz + Math.sin(ang) * off;
            q.setFromEuler(new THREE.Euler(0, ang, ((s + b + row) % 7 === 0) ? 0.25 : 0));
            m4.compose(new THREE.Vector3(bx, y + h / 2, bz), q, new THREE.Vector3(0.42, h, 0.8));
            books.setMatrixAt(n, m4);
            books.setColorAt(n, col.set(BOOK_COLORS[(s * 3 + row * 7 + b * 11) % BOOK_COLORS.length]));
            n++;
          }
        }
      }
      books.count = n;
      add(books);
      add(mesh(new THREE.RingGeometry(R - 2.2, R + 0.6, 64).rotateX(-Math.PI / 2), mat('#5a3a22'), 0, 7.6, 0));
      add(mesh(new THREE.TorusGeometry(R - 2.2, 0.12, 6, 80).rotateX(Math.PI / 2), mat('#f2b544', 0.3, 0.8), 0, 8.6, 0));
      for (let i = 0; i < 40; i++) { const a2 = (i / 40) * Math.PI * 2; add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6), mat('#f2b544', 0.3, 0.8), Math.sin(a2) * (R - 2.2), 8.1, Math.cos(a2) * (R - 2.2))); }
      // tall towers of books outside, with clouds between
      for (let i = 0; i < 9; i++) {
        const a2 = (i / 9) * Math.PI * 2 + 0.3, d = 70 + (i % 3) * 18, h = 70 + (i % 4) * 15;
        const t = mesh(new THREE.CylinderGeometry(9, 10, h, 20), spineMat(), Math.sin(a2) * d, h / 2 - 20, Math.cos(a2) * d);
        ((t.material as THREE.MeshToonMaterial).map as THREE.Texture).wrapS = THREE.RepeatWrapping;
        add(t);
        add(mesh(new THREE.CylinderGeometry(10.5, 10.5, 1.2, 20), mat('#c8963a', 0.3, 0.8), t.position.x, h - 20, t.position.z));
      }
      const fly = new Particles(P(60), new THREE.CylinderGeometry(0.06, 0.06, 0.35, 6), glow('#fff0c8', 0.8), 'candle');
      const flames = new Particles(P(60), new THREE.SphereGeometry(0.07, 6, 4), glow('#ffb04a', 3), 'candle');
      this.particles.push(fly, flames);
      // flames sit on top of their candles: share the same positions, a little higher
      flames.mesh.position.y = 0.25;
      (flames as unknown as { p: Float32Array }).p = (fly as unknown as { p: Float32Array }).p;
      add(fly.mesh); add(flames.mesh);
      const pages = new Particles(P(40), new THREE.PlaneGeometry(0.5, 0.65), toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide }), 'page');
      this.particles.push(pages); add(pages.mesh);
    } else if (id === 'hearth') {
      for (let i = 0; i < 14; i++) {
        const a2 = (i / 14) * Math.PI * 2, d = 52 + (i % 3) * 6, h = 22 + (i % 5) * 6;
        const b = mesh(new THREE.BoxGeometry(7, h, 5), mat(BOOK_COLORS[i % BOOK_COLORS.length], 0.8), Math.sin(a2) * d, h / 2, Math.cos(a2) * d);
        b.rotation.y = a2;
        add(b);
        for (const y of [3, h - 3]) add(mesh(new THREE.BoxGeometry(7.1, 0.5, 5.1), mat('#f2b544', 0.3, 0.8), b.position.x, y, b.position.z).rotateY(a2));
      }
      for (let i = 0; i < 26; i++) {
        const a2 = (i / 26) * Math.PI * 2 + 0.1, d = 41 + (i % 4) * 2.5;
        const t = buildProp('tree', i);
        t.position.set(Math.sin(a2) * d, heightAt(id, Math.sin(a2) * d, Math.cos(a2) * d), Math.cos(a2) * d);
        t.scale.setScalar(1.3 + (i % 3) * 0.3);
        add(t);
      }
      const fl = new Particles(P(50), new THREE.SphereGeometry(0.06, 6, 4), glow('#fff6a0', 2), 'fly');
      this.particles.push(fl); add(fl.mesh);
    } else if (id === 'gulch') {
      for (let i = 0; i < 16; i++) {
        const a2 = (i / 16) * Math.PI * 2, d = a.radius + 8 + (i % 3) * 7;
        const m = buildProp('mesa', i);
        m.position.set(Math.sin(a2) * d, heightAt(id, Math.sin(a2) * d, Math.cos(a2) * d) - 1, Math.cos(a2) * d);
        m.scale.set(1.8 + (i % 2), 1.6 + (i % 3) * 0.5, 1.8 + (i % 2));
        add(m);
      }
      // a castle on a far mesa, with a dragon resting on it
      const base = buildProp('mesa', 2);
      base.position.set(46, 0, -96); base.scale.set(3, 3, 3);
      add(base);
      for (let i = 0; i < 4; i++) { const t = buildProp('icetower', 0); t.position.set(40 + i * 5, 28, -96 + (i % 2) * 4); t.scale.setScalar(0.8); t.traverse((o) => { const mm = o as THREE.Mesh; if (mm.isMesh) mm.material = mat('#b8a890', 0.9); }); add(t); }
      const drag = buildFolk('cinder');
      drag.scale.setScalar(9); drag.position.set(54, 36, -92); drag.rotation.y = -0.8;
      add(drag);
      const dust = new Particles(P(60), new THREE.SphereGeometry(0.05, 4, 3), toon({ color: '#f0d0a0', transparent: true, opacity: 0.6 }), 'dust');
      const pages = new Particles(P(30), new THREE.PlaneGeometry(0.6, 0.8), toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide }), 'page');
      this.particles.push(dust, pages); add(dust.mesh); add(pages.mesh);
    } else if (id === 'frost') {
      for (let i = 0; i < 18; i++) {
        const a2 = (i / 18) * Math.PI * 2, d = a.radius + 30 + (i % 3) * 14, h = 34 + (i % 4) * 12;
        add(mesh(new THREE.ConeGeometry(18 + (i % 3) * 4, h, 8), mat(i % 2 ? '#e8f0fa' : '#d0dcec', 0.8), Math.sin(a2) * d, h / 2 - 2, Math.cos(a2) * d));
        add(mesh(new THREE.ConeGeometry(7, h * 0.32, 8), mat('#ffffff', 0.6), Math.sin(a2) * d, h * 0.84 - 2, Math.cos(a2) * d));
      }
      for (const [x, s] of [[-14, 1.6], [-6, 2.1], [2, 2.5], [10, 1.9], [18, 1.5]] as const) { const t = buildProp('icetower', 0); t.position.set(x * 1.6, heightAt(id, x, -78), -82 + Math.abs(x) * 0.3); t.scale.setScalar(s); add(t); }
      add(mesh(new THREE.BoxGeometry(56, 9, 4), mat('#c8e4f8', 0.6), 4, 4.5, -82));
      add(mesh(new THREE.CircleGeometry(9, 30).rotateX(-Math.PI / 2), toon({ color: '#bfe8ff', emissive: '#6ab8e8', emissiveIntensity: 0.2 }), -14, heightAt(id, -14, 30) + 0.04, 30));
      const snow = new Particles(P(160), new THREE.SphereGeometry(0.06, 4, 3), toon({ color: '#ffffff' }), 'snow');
      this.particles.push(snow); add(snow.mesh);
    } else if (id === 'jungle') {
      for (let i = 0; i < 22; i++) {
        const a2 = (i / 22) * Math.PI * 2, d = a.radius + 6 + (i % 2) * 6;
        const c = mesh(new THREE.BoxGeometry(14, 10 + (i % 4) * 4, 10), mat(i % 2 ? '#6a7a6a' : '#5a6a5a', 0.95), Math.sin(a2) * d, 4, Math.cos(a2) * d);
        c.rotation.y = a2;
        add(c);
        const t = buildProp('bigtree', i);
        t.position.set(Math.sin(a2) * (d + 4), 9 + (i % 4) * 2, Math.cos(a2) * (d + 4));
        t.scale.setScalar(1.3);
        add(t);
      }
      add(mesh(new THREE.CircleGeometry(8, 30).rotateX(-Math.PI / 2), toon({ color: '#5ac8c0', emissive: '#2a8a8a', emissiveIntensity: 0.25 }), -26, heightAt(id, -26, -4) + 0.06, -4));
      const fl = new Particles(P(70), new THREE.SphereGeometry(0.06, 6, 4), glow('#d8ff6a', 2), 'fly');
      this.particles.push(fl); add(fl.mesh);
    } else if (id === 'margin') {
      for (let i = 0; i < 14; i++) {
        const a2 = (i / 14) * Math.PI * 2, d = a.radius + 12 + (i % 3) * 10;
        const t = buildProp('greytower', i);
        t.position.set(Math.sin(a2) * d, 0, Math.cos(a2) * d); t.scale.setScalar(1.6 + (i % 3) * 0.5);
        add(t);
      }
      for (let i = 0; i < 10; i++) {
        const p = mesh(new THREE.PlaneGeometry(10, 13), toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide }), Math.sin(i * 0.63) * 80, 14 + (i % 4) * 8, Math.cos(i * 0.63) * 80);
        p.rotation.set(Math.sin(i) * 0.5, i * 0.63 + Math.PI, Math.cos(i) * 0.3);
        add(p);
      }
      const pages = new Particles(P(80), new THREE.PlaneGeometry(0.6, 0.8), toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide }), 'page');
      this.particles.push(pages); add(pages.mesh);
    }
  }

  private buildPad(p: Pad, open: boolean) {
    const g = new THREE.Group();
    g.position.set(p.x, heightAt(this.area as AreaId, p.x, p.z), p.z);
    const c = open ? (p.kind === 'party' ? '#ff6fb4' : '#6fb6ff') : '#5a5a6a';
    const ring = noOutline(mesh(new THREE.RingGeometry(p.r - 0.25, p.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, depthWrite: false }), 0, 0.05, 0));
    ring.name = 'ring';
    g.add(ring);
    g.add(noOutline(mesh(new THREE.CircleGeometry(p.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.18, depthWrite: false }), 0, 0.04, 0)));
    // face the middle of the room
    const face = Math.atan2(-p.x, -p.z);
    if (p.kind === 'book') {
      const book = new THREE.Group();
      book.position.set(-Math.sin(face) * 2.6, 0, -Math.cos(face) * 2.6);
      book.rotation.y = face;
      book.add(mesh(new THREE.CylinderGeometry(0.9, 1.2, 1.4, 10), mat('#6a4a2a'), 0, 0.7, 0));
      const id = p.to;
      const art = bookArt(id);
      for (const s of [-1, 1]) {
        const pg = new THREE.Group();
        pg.position.set(0, 3.6, 0);
        pg.rotation.y = s * 0.42;
        const pageGeo = new THREE.PlaneGeometry(2.6, 3.6);
        const uv = pageGeo.attributes.uv as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setX(i, s < 0 ? uv.getX(i) * 0.5 : 0.5 + uv.getX(i) * 0.5);
        const page = mesh(pageGeo, open ? toon({ map: art, emissive: '#ffffff', emissiveMap: art, emissiveIntensity: 0.6 }) : toon({ color: '#3a3a44', map: art }), s * 1.3, 0, 0.05);
        pg.add(page);
        pg.add(mesh(new THREE.BoxGeometry(2.8, 3.8, 0.12), mat(id === 'margin' ? '#1a1a22' : BOOK_COLORS[(id.length * 3) % BOOK_COLORS.length], 0.8), s * 1.35, 0, -0.06));
        book.add(pg);
      }
      if (open) book.add(noOutline(mesh(new THREE.PlaneGeometry(5.6, 4.2), new THREE.MeshBasicMaterial({ color: '#fff4c0', transparent: true, opacity: 0.15, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 3.6, -0.4)));
      if (!open) for (let i = 0; i < 2; i++) { const ch = mesh(new THREE.TorusGeometry(2.6, 0.08, 6, 30), mat('#8a8a90', 0.4, 0.8), 0, 3.6, 0.4); ch.rotation.z = i ? 0.6 : -0.6; ch.scale.set(1, 0.7, 1); book.add(ch); }
      g.add(book);
    } else if (p.kind === 'door') {
      const d = new THREE.Group();
      d.position.set(-Math.sin(face) * -1.8, 0, -Math.cos(face) * -1.8);
      d.rotation.y = face;
      const stone = mat('#a8946a', 0.9);
      for (const s of [-1, 1]) d.add(mesh(new THREE.BoxGeometry(0.6, 4, 0.6), stone, s * 1.7, 2, 0));
      d.add(mesh(new THREE.TorusGeometry(1.7, 0.3, 8, 20, Math.PI), stone, 0, 4, 0));
      d.add(noOutline(mesh(new THREE.PlaneGeometry(2.8, 4), new THREE.MeshBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), 0, 2, 0)));
      d.add(noOutline(mesh(new THREE.CircleGeometry(1.4, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: '#ffe6a0', transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }), 0, 4, 0)));
      g.add(d);
    } else if (p.kind === 'party') {
      g.add(mesh(new THREE.CylinderGeometry(p.r, p.r + 0.2, 0.3, 24), mat('#8a3a6a'), 0, 0.15, 0));
      for (let i = 0; i < 6; i++) {
        const a2 = (i / 6) * Math.PI * 2;
        g.add(mesh(new THREE.CylinderGeometry(0.01, 0.01, 2.4, 4), mat('#ffffff'), Math.sin(a2) * (p.r + 0.4), 1.4, Math.cos(a2) * (p.r + 0.4)));
        g.add(mesh(new THREE.SphereGeometry(0.4, 12, 10).scale(1, 1.2, 1), mat(['#ff6fb4', '#ffd23a', '#6fb6ff', '#9a6aff', '#5ad88a', '#ff7a4a'][i], 0.3), Math.sin(a2) * (p.r + 0.4), 2.9, Math.cos(a2) * (p.r + 0.4)));
      }
    }
    const tag = nameTag(open ? p.label : `🔒 ${p.label}`, open ? '#ffe6a0' : '#a0a0b0');
    tag.position.y = p.kind === 'book' ? 7 : 4.8;
    tag.scale.multiplyScalar(2.2);
    g.add(tag);
    return g;
  }

  /** Things that change with the game's state: locks, flowers, who lives in town, the reading circle... */
  update(st: State) {
    if (st.area !== this.area) return;
    const a = AREAS[st.area];
    const key = `${st.chapters}`;
    if (this.padKey !== key) {
      this.padKey = key;
      this.padGroup.clear();
      for (const p of a.pads) this.padGroup.add(this.buildPad(p, !p.need || (st.chapters & p.need) === p.need));
    }
    // flowers
    const now = Date.now();
    st.plots.forEach(([f, ready], i) => {
      const pl = this.plots[i];
      if (!pl) return;
      const left = ready - now;
      const stage = f < 0 ? -1 : left > GROW_MS * 0.6 ? 0 : left > 0 ? 1 : 2;
      const k = `${f}:${stage}`;
      pl.sparkle.visible = stage === 2;
      if (pl.key === k) return;
      pl.key = k;
      pl.flower?.removeFromParent();
      pl.flower = null;
      if (stage >= 0) { pl.flower = buildFlower(FLOWERS[f], stage); pl.g.add(pl.flower); }
    });
    // story folk living in Hearthpage
    if (st.area === 'hearth') {
      st.folk.forEach((who, i) => {
        if (this.folk.has(who)) return;
        const ang = (i / 10) * Math.PI * 2 + 0.4, d = who === 'gus' ? 18 : who === 'marina' ? 2.4 : 6 + (i % 3) * 3.5;
        const g = buildFolk(who);
        const hx = Math.sin(ang) * d, hz = Math.cos(ang) * d;
        g.position.set(hx, who === 'marina' ? 0.5 : 0, hz);
        const tag = nameTag(FOLK[who].name, '#ffffff', 'E to talk');
        tag.position.y = who === 'gus' ? 4.0 : 1.75;
        g.add(tag);
        this.world.add(g);
        this.folk.set(who, { g, who, hx, hz, tx: hx, tz: hz, wait: Math.random() * 3, tag });
      });
    }
    // the party's checkpoints
    for (const g of this.gates) g.visible = st.phase === 'race';
    if (this.circle) this.circle.visible = st.phase === 'read' || st.phase === 'end';
    const tw = st.party ? (st.phase === 'pages' || st.phase === 'race' ? st.twist : '') : st.twist;
    if (tw !== this.twist) { this.twist = tw; this.applyLight(); }
    if (st.steed !== this.steedKind) { this.steedKind = st.steed; for (const v of this.people.values()) if (v.steed) { v.steed.g.removeFromParent(); v.steed = null; } }
  }

  /** The next race gate glows brighter. */
  nextGate(i: number) { this.gates.forEach((g, k) => g.scale.setScalar(k === i % PARTY.checkpoints ? 1.15 : 0.8)); }

  private applyLight() {
    this.night = this.twist === 'night';
    const stacks = this.area === 'stacks';
    this.hemi.intensity = this.night ? 0.25 : stacks ? 1.5 : 1.9;
    this.sun.intensity = this.night ? 0.15 : stacks ? 1.6 : 2.6;
    this.myLight.intensity = this.night ? 40 : 0;
    this.renderer.toneMappingExposure = this.night ? 1.4 : 1.15;
    const ar = AREAS[(this.area || 'stacks') as AreaId];
    const blank = !!this.area && paintable(this.area as AreaId) && !this.worldBright;
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(this.night ? '#101828' : blank ? '#e4e0d6' : ar.fog);
    this.scene.background = this.night ? new THREE.Color('#0a1020') : blank ? skyTex(['#c8c6c0', '#e0ded8', '#f0ece2']) : skyTex(ar.sky);
  }

  // ---------- paint ----------
  private cellsNear(id: AreaId, x: number, z: number, r: number) {
    const g = paintGrid(id);
    const out: number[] = [];
    for (let iz = Math.floor((z - r + g.R) / g.cell); iz <= Math.floor((z + r + g.R) / g.cell); iz++) {
      for (let ix = Math.floor((x - r + g.R) / g.cell); ix <= Math.floor((x + r + g.R) / g.cell); ix++) {
        if (ix < 0 || iz < 0 || ix >= g.G || iz >= g.G) continue;
        const cx = ix * g.cell - g.R + g.cell / 2, cz = iz * g.cell - g.R + g.cell / 2;
        if (Math.hypot(cx - x, cz - z) <= r + g.cell * 0.5 && g.inside(iz * g.G + ix)) out.push(iz * g.G + ix);
      }
    }
    return out;
  }

  /** Paint news from the host. */
  paint(m: { area: AreaId; on: number[]; off: number[]; full?: boolean; c: number }) {
    const g = paintGrid(m.area);
    if (m.full || this.paintArea !== m.area) {
      this.paintArea = m.area;
      this.paintCells = new Uint8Array(g.G * g.G);
      if (m.on[0] === -1) { for (let i = 0; i < this.paintCells.length; i++) if (g.inside(i)) this.paintCells[i] = 1; }
    }
    const changed: number[] = [];
    if (m.on[0] !== -1) for (const i of m.on) { if (!this.paintCells[i]) { this.paintCells[i] = 1; changed.push(i); } }
    for (const i of m.off) { if (this.paintCells[i]) { this.paintCells[i] = 0; changed.push(i); } }
    const was = this.paintPct;
    this.paintPct = m.c;
    if (this.area !== m.area) return;
    if (m.full) { this.applyPaintAll(); return; }
    this.paintGround(changed);
    this.paintTheProps(true);
    if ((was < AREAS_NEED) !== (m.c < AREAS_NEED)) this.brighten();
  }

  private applyPaintAll() {
    if (!this.area || this.paintArea !== this.area) {
      this.paintArea = this.area as AreaId;
      this.paintCells = new Uint8Array(paintGrid(this.area as AreaId).G ** 2);
      this.paintPct = 0;
    }
    this.paintGround(null);
    this.paintTheProps(false);
    this.brighten();
  }

  private paintGround(changed: number[] | null) {
    const gr = this.ground;
    if (!gr || !this.area) return;
    const g = paintGrid(this.area as AreaId);
    const attr = gr.mesh.geometry.attributes.color as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const val = (ix: number, iz: number) => (ix < 0 || iz < 0 || ix >= g.G || iz >= g.G ? 0 : this.paintCells[iz * g.G + ix]);
    const bright = this.paintPct >= AREAS_NEED;
    const doV = (i: number) => {
      let v: number;
      if (gr.outside[i]) v = bright ? 1 : 0;
      else {
        const ix = gr.cx[i], iz = gr.cz[i];
        const t = gr.tx[i], u = gr.tz[i];
        const a0 = val(ix, iz), a1 = val(ix + 1, iz), b0 = val(ix, iz + 1), b1 = val(ix + 1, iz + 1);
        v = (a0 * (1 - t) + a1 * t) * (1 - u) + (b0 * (1 - t) + b1 * t) * u;
        v = Math.min(1, v * 1.6);
      }
      for (let k = 0; k < 3; k++) arr[i * 3 + k] = gr.grey[i * 3 + k] + (gr.base[i * 3 + k] - gr.grey[i * 3 + k]) * v;
    };
    if (!changed) { for (let i = 0; i < gr.cx.length; i++) doV(i); }
    else {
      const seen = new Set<number>();
      for (const c of changed) {
        const ix = c % g.G, iz = Math.floor(c / g.G);
        for (let dz = -1; dz <= 0; dz++) for (let dx = -1; dx <= 0; dx++) {
          const key = (iz + dz + 1) * (g.G + 1) + (ix + dx + 1);
          if (seen.has(key)) continue;
          seen.add(key);
          for (const i of gr.byCell.get(key) ?? []) doV(i);
        }
      }
    }
    attr.needsUpdate = true;
  }

  private grey(m: THREE.Material): THREE.Material {
    let gm = this.greyMats.get(m);
    if (!gm) {
      gm = m.clone();
      const c = (gm as THREE.MeshToonMaterial).color;
      if (c) { const l = c.r * 0.3 + c.g * 0.55 + c.b * 0.15; c.setRGB(0.55 + l * 0.42, 0.54 + l * 0.41, 0.5 + l * 0.4); }
      const e = (gm as THREE.MeshToonMaterial).emissive;
      if (e) { const l = (e.r + e.g + e.b) / 3; e.setRGB(l * 0.5, l * 0.5, l * 0.5); }
      gm.userData = m.userData;
      this.greyMats.set(m, gm);
    }
    return gm;
  }

  private setGrey(o: THREE.Object3D, greyOn: boolean) {
    o.traverse((x) => {
      const mm = x as THREE.Mesh;
      if (!mm.isMesh || !mm.material) return;
      if (greyOn) {
        if (!this.origMat.has(mm)) this.origMat.set(mm, mm.material);
        const orig = this.origMat.get(mm)!;
        mm.material = Array.isArray(orig) ? orig.map((q) => this.grey(q)) : this.grey(orig);
      } else if (this.origMat.has(mm)) mm.material = this.origMat.get(mm)!;
    });
  }

  private paintTheProps(pop: boolean) {
    for (const p of this.paintProps) {
      const on = p.cells.some((c) => this.paintCells[c]);
      if (on === p.on) continue;
      p.on = on;
      this.setGrey(p.g, !on);
      if (on && pop) {
        this.puff(p.x, p.y + 1.2 * p.s, p.z, PAINT_COLORS[Math.floor(Math.random() * PAINT_COLORS.length)], 8, 4, 0.16);
        p.g.scale.setScalar(p.s * 1.12);
        setTimeout(() => p.g.scale.setScalar(p.s), 140);
      }
    }
  }

  /** The sky, far scenery and the edges of the book get their color back once enough is painted. */
  private brighten() {
    if (!this.area || !paintable(this.area as AreaId)) return;
    const bright = this.paintPct >= AREAS_NEED;
    if (bright !== this.worldBright || !this.sceneryObjs.length) {
      this.worldBright = bright;
      for (const o of this.sceneryObjs) this.setGrey(o, !bright);
      this.paintGround(null);
    }
    this.applyLight();
  }

  // ---------- heroes ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    const tiny = this.twist === 'tiny', heads = this.twist === 'heads';
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { v.rig.root.removeFromParent(); v.steed?.g.removeFromParent(); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = bakeRig(chibify(buildPerson(s.look)));
        addSatchel(rig);
        const tag = s.me ? null : nameTag(s.name);
        if (tag) { tag.position.y = 1.7; rig.root.add(tag); }
        this.scene.add(rig.root);
        v = { rig, key, tag, sword: null, wand: null, gear: '', lastSwing: s.swing, swingT: 1, px: s.x, pz: s.z, speed: 0, steed: null, held: s.held };
        this.people.set(s.id, v);
      }
      const gear = `${s.sword}/${s.splash}`;
      if (v.gear !== gear) {
        v.sword?.removeFromParent(); v.wand?.removeFromParent();
        v.sword = buildSword(Math.min(SWORDS.length - 1, s.sword)); v.sword.rotation.x = Math.PI / 2;
        v.wand = buildWand(Math.min(SPLASHES.length - 1, s.splash)); v.wand.rotation.x = Math.PI / 2;
        v.rig.hand[1].add(v.sword, v.wand);
        v.gear = gear;
      }
      v.sword!.visible = !s.held && !s.riding; v.wand!.visible = !!s.held && !s.riding;
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(12, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      const r = v.rig.root;
      const target = new THREE.Vector3(s.x, s.y, s.z);
      if (s.me) r.position.copy(target);
      else r.position.lerp(target, Math.min(1, dt * 14));
      r.rotation.set(0, s.yaw, 0);
      r.scale.setScalar(tiny ? 0.45 : 1);
      v.rig.head.scale.setScalar(CHIBI_HEAD * (heads ? 1.9 : 1));
      // riding a clockwork steed
      if (s.riding && !s.dead) {
        if (!v.steed) { v.steed = buildSteed(this.area && paintable(this.area as AreaId) ? this.steedKind : 'horse'); this.scene.add(v.steed.g); }
        const st = v.steed;
        st.g.position.copy(r.position);
        st.g.rotation.y = s.yaw;
        st.g.scale.setScalar(tiny ? 0.45 : 1);
        const gal = this.time * 12, run = Math.min(1, v.speed / 6);
        st.legs.forEach((l, i) => { l.rotation.x = Math.sin(gal + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.8 : 0)) * 0.7 * run; });
        st.head.rotation.x = Math.sin(gal) * 0.08 * run;
        st.g.children.forEach((c) => { if (c.name === 'wing') c.rotation.z = Math.sin(this.time * 7) * 0.5 * Math.sign(c.position.x); });
        r.position.y += (1.05 + Math.abs(Math.sin(gal)) * 0.08 * run) * (tiny ? 0.45 : 1);
        animate(v.rig, this.time, 0, 0, {});
        v.rig.leg[0].rotation.set(-1.3, 0, 0.35); v.rig.leg[1].rotation.set(-1.3, 0, -0.35);
        v.rig.knee[0].rotation.x = v.rig.knee[1].rotation.x = 1.4;
        v.rig.arm[0].rotation.set(-0.9, 0, 0.1); v.rig.arm[1].rotation.set(-0.9, 0, -0.1);
      } else {
        if (v.steed) { v.steed.g.removeFromParent(); v.steed = null; }
        animate(v.rig, this.time, s.dead ? 0 : v.speed, 0, s.held ? (v.swingT < 1 ? { aim: 0.1 } : {}) : { swing: v.swingT });
      }
      if (s.dead) { r.rotation.x = -Math.PI / 2; r.position.y = s.y + 0.15; }
      if (v.tag) v.tag.visible = !s.dead;
      if (s.me) { this.myLight.position.set(s.x, s.y + 3, s.z); }
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { v.rig.root.removeFromParent(); v.steed?.g.removeFromParent(); this.people.delete(id); }
  }

  // ---------- monsters ----------
  private makeMonster(k: number): { m: Monster; rig?: Rig } {
    let t = this.templates.get(k);
    if (!t) { t = buildMonster(k); this.templates.set(k, t); }
    const g = t.g.clone(true);
    const parts: Record<string, THREE.Object3D> = {};
    for (const n of Object.keys(t.parts)) { const o = g.getObjectByName(n); if (o) parts[n] = o; }
    const rr = g.getObjectByName('rigroot');
    return { m: { g, parts }, rig: rr ? rigFrom(rr) : undefined };
  }

  setEnemies(es: number[], dt: number) {
    for (const v of this.enemies.values()) v.seen = false;
    for (let i = 0; i < es.length; i += ES) {
      const id = es[i], k = es[i + 1];
      const x = es[i + 2] / 100, y = es[i + 3] / 100, z = es[i + 4] / 100, yaw = es[i + 5] / 100, hp = es[i + 6], max = es[i + 7], atk = es[i + 8], flag = es[i + 9];
      let v = this.enemies.get(id);
      if (!v) {
        const { m, rig } = this.makeMonster(k);
        m.g.position.set(x, y, z);
        this.world.add(m.g);
        const boss = ENEMIES[k]?.brain === 'boss';
        let bar: THREE.Sprite | null = null;
        if (!boss) {
          bar = healthBar(1, k === COCOON ? '#ffd23a' : '#e0443c');
          bar.position.y = (k === COCOON ? 2.9 : ENEMIES[k].h + 0.5);
          bar.visible = false;
          m.g.add(bar);
        }
        v = { m, rig, k, x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, speed: 0, atk, atkT: 1, bar, barV: 1, seen: true, flag };
        this.enemies.set(id, v);
      }
      v.seen = true;
      v.tx = x; v.ty = y; v.tz = z; v.tyaw = yaw; v.flag = flag;
      if (atk !== v.atk) { v.atk = atk; v.atkT = 0; }
      const frac = max ? hp / max : 1;
      if (v.bar && Math.abs(frac - v.barV) > 0.02) {
        const nb = healthBar(Math.max(0, frac), k === COCOON ? '#ffd23a' : '#e0443c');
        nb.position.copy(v.bar.position);
        nb.visible = frac < 1;
        v.m.g.remove(v.bar);
        v.m.g.add(nb);
        v.bar = nb; v.barV = frac;
      }
    }
    for (const [id, v] of this.enemies) {
      if (!v.seen) { v.m.g.removeFromParent(); this.enemies.delete(id); continue; }
      const k = Math.min(1, dt * 12);
      const ox = v.x, oz = v.z;
      v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k;
      let dy = v.tyaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * k;
      v.speed += (Math.hypot(v.x - ox, v.z - oz) / Math.max(dt, 0.001) - v.speed) * Math.min(1, dt * 8);
      v.atkT = Math.min(1, v.atkT + dt / 0.5);
      v.m.g.position.set(v.x, v.y, v.z);
      v.m.g.rotation.y = v.yaw;
      this.pose(v);
    }
  }

  private pose(v: EnemyV) {
    const t = this.time + v.m.g.id * 0.37, P = v.m.parts, run = Math.min(1, v.speed / 3);
    const hit = v.atkT < 1 ? Math.sin(v.atkT * Math.PI) : 0;
    switch (v.k) {
      case 0: {
        const hop = Math.abs(Math.sin(t * 7)) * run;
        P.body.position.y = hop * 0.35;
        P.body.scale.set(1 + hit * 0.2, 1 - hop * 0.12 + hit * 0.15, 1 + hit * 0.2);
        break;
      }
      case 1:
        P.wl.rotation.y = -0.6 - Math.sin(t * 16) * 0.5; P.wr.rotation.y = 0.6 + Math.sin(t * 16) * 0.5;
        P.body.rotation.x = hit * -0.5;
        break;
      case 2: case 20:
        P.body.rotation.z = Math.sin(t * 8) * 0.1 * run;
        P.al.rotation.x = -hit * 1.6 + Math.sin(t * 8) * 0.3 * run; P.ar.rotation.x = -hit * 1.6 - Math.sin(t * 8) * 0.3 * run;
        if (v.flag === 2) P.body.rotation.x = 0.35;
        else P.body.rotation.x = 0;
        break;
      case 3:
        P.body.position.y = Math.abs(Math.sin(t * 5)) * 0.08 * run;
        P.al.rotation.x = Math.sin(t * 5) * 0.5 * run - hit * 1.5; P.ar.rotation.x = -Math.sin(t * 5) * 0.5 * run - hit * 1.5;
        break;
      case 4: case 7: {
        const g = t * (v.k === 4 ? 13 : 11);
        if (P.l0) P.l0.rotation.x = Math.sin(g) * 0.7 * run;
        if (P.l1) P.l1.rotation.x = -Math.sin(g) * 0.7 * run;
        if (P.l2) P.l2.rotation.x = -Math.sin(g) * 0.7 * run;
        if (P.l3) P.l3.rotation.x = Math.sin(g) * 0.7 * run;
        P.head.rotation.x = -hit * 0.6;
        P.body.position.y = Math.abs(Math.sin(g)) * 0.06 * run;
        break;
      }
      case 5: if (v.rig) animate(v.rig, t, v.speed, 0, { swing: v.atkT }); break;
      case 6:
        P.stalk.rotation.z = Math.sin(t * 1.5) * 0.12;
        P.stalk.rotation.x = -hit * 0.5;
        P.jaw.rotation.x = 0.15 + hit * 0.7 + Math.abs(Math.sin(t * 2)) * 0.15;
        break;
      case 8:
        P.body.position.y = 0.3 + Math.sin(t * 2) * 0.15;
        P.body.rotation.z = Math.sin(t * 1.3) * 0.08;
        P.body.rotation.x = -hit * 0.4;
        break;
      case 21:
        P.wl.rotation.z = Math.sin(t * 2.5) * 0.35; P.wr.rotation.z = -Math.sin(t * 2.5) * 0.35;
        P.neck.rotation.x = -hit * 0.5 + Math.sin(t) * 0.05;
        P.head.rotation.x = hit * 0.4;
        break;
      case 22:
        P.jaw.rotation.x = 0.1 + hit * 0.5 + Math.abs(Math.sin(t * 1.4)) * 0.08;
        P.tail.rotation.y = Math.sin(t * 1.2) * 0.4 + hit * 1.2;
        P.body.position.y = Math.abs(Math.sin(t * 3)) * 0.1 * run;
        break;
      case 23:
        P.body.rotation.z = Math.sin(t * 0.6) * 0.04;
        P.hl.rotation.x = -hit * 1.1 + Math.sin(t * 0.9) * 0.1;
        P.hr.rotation.x = -hit * 1.1 + Math.sin(t * 0.9 + 1) * 0.1;
        P.head.rotation.y = Math.sin(t * 0.4) * 0.2;
        v.m.g.visible = true;
        break;
      case COCOON:
        P.shield.visible = v.flag === 1;
        P.shield.rotation.y = t * 0.6;
        P.body.rotation.z = v.flag === 1 ? 0 : Math.sin(t * 9) * 0.06;
        break;
    }
  }

  setProjectiles(pr: number[]) {
    let n = 0;
    for (let i = 0; i < pr.length; i += PR) {
      let m = this.projPool[n];
      const k = pr[i + 3];
      if (!m) { m = noOutline(new THREE.Mesh(this.projGeo, this.projMat(k))) as THREE.Mesh; this.scene.add(m); this.projPool.push(m); }
      m.material = this.projMat(k);
      m.scale.setScalar(k === 11 ? 2.6 : k === 10 ? 1.6 : 1 + (SPLASHES[k]?.splash ? 0.5 : 0));
      m.visible = true;
      m.position.set(pr[i] / 100, pr[i + 1] / 100, pr[i + 2] / 100);
      n++;
    }
    for (let i = n; i < this.projPool.length; i++) this.projPool[i].visible = false;
  }
  private projMat(k: number) {
    let m = this.projMats.get(k);
    if (!m) { m = k >= 10 ? toon({ color: '#14141e', emissive: k === 11 ? '#5a2aa0' : '#3a2a8a', emissiveIntensity: 0.9 }) : glow(SPLASHES[k]?.color ?? '#4a7aff', 1.6); this.projMats.set(k, m); }
    return m;
  }

  setPickups(pk: number[]) {
    const seen = new Set<number>();
    for (let i = 0; i < pk.length; i += PK) {
      const id = pk[i], x = pk[i + 1] / 100, z = pk[i + 2] / 100, k = pk[i + 3];
      seen.add(id);
      let g = this.pickV.get(id);
      if (!g) {
        let t = this.pickTpl.get(k);
        if (!t) { t = buildPickup(k); this.pickTpl.set(k, t); }
        g = t.clone(true);
        this.world.add(g);
        this.pickV.set(id, g);
      }
      const y = this.area ? heightAt(this.area, x, z) : 0;
      g.position.set(x, y + 0.6 + Math.sin(this.time * 3 + id) * 0.15, z);
      g.rotation.y = this.time * 2 + id;
    }
    for (const [id, g] of this.pickV) if (!seen.has(id)) { g.removeFromParent(); this.pickV.delete(id); }
  }

  setWarns(ws: number[]) {
    let n = 0;
    for (let i = 0; i < ws.length; i += WS) {
      const x = ws[i] / 100, z = ws[i + 1] / 100, r = ws[i + 2] / 10, left = ws[i + 3] / 10, kind = ws[i + 4];
      let m = this.warnPool[n], rim = this.warnRims[n];
      if (!m) {
        m = noOutline(new THREE.Mesh(this.warnGeo, this.warnMats[0])) as THREE.Mesh; this.world.add(m); this.warnPool.push(m);
        rim = noOutline(new THREE.Mesh(this.warnRimGeo, this.warnMats[0])) as THREE.Mesh; this.world.add(rim); this.warnRims.push(rim);
      }
      if (!m.parent) { this.world.add(m); this.world.add(rim); }
      m.material = rim.material = this.warnMats[kind] ?? this.warnMats[0];
      const y = (this.area ? heightAt(this.area, x, z) : 0) + 0.08;
      const fill = kind === 2 ? 1 : Math.max(0.05, 1 - left / 1.5);
      m.position.set(x, y, z); m.scale.set(r * fill, 1, r * fill); m.visible = true;
      rim.position.set(x, y + 0.01, z); rim.scale.set(r, 1, r); rim.visible = true;
      n++;
    }
    for (let i = n; i < this.warnPool.length; i++) { this.warnPool[i].visible = false; this.warnRims[i].visible = false; }
  }

  // ---------- effects ----------
  private add(o: THREE.Object3D, life: number, kind: Fx['kind'], extra: Partial<Fx> = {}) {
    noOutline(o);
    this.scene.add(o);
    this.fxs.push({ o, life, max: life, kind, ...extra });
  }
  puff(x: number, y: number, z: number, color: string, n = 6, spd = 3, size = 0.12) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(size * (0.6 + Math.random() * 0.8), 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.set(x, y, z);
      this.add(m, 0.7 + Math.random() * 0.4, 'puff', { vx: (Math.random() - 0.5) * spd, vy: Math.random() * spd + 1, vz: (Math.random() - 0.5) * spd });
    }
  }
  pages(x: number, y: number, z: number, n = 8) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.45), new THREE.MeshBasicMaterial({ color: '#f6f1e2', map: paper(), transparent: true, side: THREE.DoubleSide }));
      m.position.set(x, y, z);
      this.add(m, 1.4, 'puff', { vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 5, s: 1 });
    }
  }
  ring(x: number, y: number, z: number, r: number, color: string, life = 0.6) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y + 0.15, z);
    this.add(m, life, 'ring', { vx: r });
  }
  text(x: number, y: number, z: number, s: string, color = '#ffe066') {
    const sp = nameTag(s, color);
    sp.position.set(x + (Math.random() - 0.5) * 0.4, y, z);
    sp.scale.multiplyScalar(0.8);
    this.add(sp, 0.9, 'text');
  }
  swipe(x: number, y: number, z: number, yaw: number, tier: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.1, 20, 1, -0.9, 1.8), new THREE.MeshBasicMaterial({ color: SWORDS[tier]?.color ?? '#ffffff', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.set(-Math.PI / 2, 0, yaw - Math.PI / 2 + Math.PI);
    m.position.set(x - Math.sin(yaw) * 1.2, y, z - Math.cos(yaw) * 1.2);
    this.add(m, 0.22, 'swipe');
  }
  burst(x: number, y: number, z: number, r: number) {
    this.ring(x, y, z, r, '#ff6fb4', 0.8);
    this.ring(x, y + 0.2, z, r * 0.7, '#ffd23a', 0.6);
    this.ring(x, y + 0.4, z, r * 0.45, '#6fb6ff', 0.5);
    const cs = ['#ff6fb4', '#ffd23a', '#6fb6ff', '#9a6aff', '#5ad88a'];
    for (let i = 0; i < 26; i++) this.puff(x + (Math.random() - 0.5) * r, y + 0.4, z + (Math.random() - 0.5) * r, cs[i % cs.length], 1, 4, 0.18);
  }
  rise(x: number, y: number, z: number, color: string) {
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color, transparent: true }));
      m.position.set(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2);
      this.add(m, 1.2, 'rise', { vy: 1.5 + Math.random() });
    }
  }

  /** The middle of the screen's direction, for shooting. */
  aimDir() {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return d;
  }

  /** The boss's position (for the camera to frame it during story moments). */
  folkNear(x: number, z: number, r = 3) {
    let best: string | null = null, bd = r;
    for (const f of this.folk.values()) {
      const d = Math.hypot(f.g.position.x - x, f.g.position.z - z);
      if (d < bd + (f.who === 'gus' ? 2 : 0)) { bd = d; best = f.who; }
    }
    return best;
  }

  private reach = 1;

  /** dev only: what is under this spot on the screen */
  pick(nx: number, ny: number) {
    const r = new THREE.Raycaster();
    r.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    return r.intersectObjects(this.scene.children, true).slice(0, 3).map((h) => {
      const path: string[] = [];
      for (let o: THREE.Object3D | null = h.object; o; o = o.parent) path.push(o.name || o.type);
      return { d: +h.distance.toFixed(1), p: h.point.toArray().map((v) => +v.toFixed(1)), path: path.join('<') };
    });
  }

  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }, look?: { x: number; z: number }) {
    this.time += dt;
    const t = this.time;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const tiny = this.twist === 'tiny';
    const eye = new THREE.Vector3(cam.x, cam.y + (tiny ? 0.9 : 1.7), cam.z);
    const dist = cam.dist * (tiny ? 0.6 : 1);
    const back = new THREE.Vector3(-fx * cp * dist, -sp * dist + 0.5, -fz * cp * dist);
    // pull the camera in so it never sits inside a hill, a mesa or a house
    let reach = 1;
    if (this.area) {
      const id = this.area;
      for (let i = 1; i <= 16; i++) {
        const k = i / 16, x = eye.x + back.x * k, y = eye.y + back.y * k, z = eye.z + back.z * k;
        let blocked = heightAt(id, x, z) + 0.35 > y && k > 0.25;
        if (!blocked) for (const o of propsOf(id)) {
          if (!o.r) continue;
          if (Math.hypot(x - o.x, z - o.z) < o.r + (o.r < 1 ? 0.3 : 0.5)) { blocked = true; break; }
        }
        if (blocked) { reach = Math.max(0.18, (i - 1) / 16); break; }
      }
    }
    this.reach = reach < this.reach ? reach : Math.min(reach, this.reach + dt * 1.5);
    const pos = eye.clone().addScaledVector(back, this.reach);
    const minY = (this.area ? heightAt(this.area, pos.x, pos.z) : 0) + 0.5;
    if (pos.y < minY) pos.y = minY;
    this.camera.position.copy(pos);
    this.camera.lookAt(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
    // shadows follow you around
    this.sun.position.set(cam.x - 30, cam.y + 60, cam.z + 22);
    this.sun.target.position.set(cam.x, cam.y, cam.z);
    for (const p of this.particles) p.update(dt, t, cam.x, cam.z);
    for (const f of this.falls) ((f.material as THREE.MeshToonMaterial).map as THREE.Texture).offset.y = -t * 0.8;
    if (this.owl) {
      const o = this.owl;
      o.wings[0].rotation.z = Math.sin(t * 1.4) * 0.08 - 0.05; o.wings[1].rotation.z = -Math.sin(t * 1.4) * 0.08 + 0.05;
      const tx = look ? look.x : cam.x, tz = look ? look.z : cam.z;
      o.head.rotation.y = Math.max(-1, Math.min(1, Math.atan2(tx - o.g.position.x, tz - o.g.position.z)));
      o.head.rotation.z = Math.sin(t * 0.7) * 0.06;
    }
    if (this.lanternCore) this.lanternCore.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
    for (const pl of this.plots) if (pl.sparkle.visible) { pl.sparkle.rotation.y = t * 2; pl.sparkle.position.y = 1.6 + Math.sin(t * 3) * 0.15; }
    // folk wander around their homes
    for (const f of this.folk.values()) {
      const g = f.g;
      if (f.who === 'gus' || f.who === 'marina') { g.rotation.y = Math.sin(t * 0.3) * 0.6; continue; }
      f.wait -= dt;
      const dx = f.tx - g.position.x, dz = f.tz - g.position.z, d = Math.hypot(dx, dz);
      if (d > 0.2) { g.position.x += (dx / d) * 1.2 * dt; g.position.z += (dz / d) * 1.2 * dt; g.rotation.y = Math.atan2(dx, dz); g.position.y = Math.abs(Math.sin(t * 8)) * 0.05; }
      else if (f.wait < 0) { f.wait = 3 + Math.random() * 5; const a = Math.random() * 6.28, r = Math.random() * 2.5; f.tx = f.hx + Math.sin(a) * r; f.tz = f.hz + Math.cos(a) * r; }
      this.talkSpots.set(f.who, g.position);
    }
    for (const f of this.fxs) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      const m = f.o as THREE.Mesh;
      const mm = m.material as THREE.MeshBasicMaterial;
      if (f.kind === 'ring') { const s = (f.vx ?? 3) * (1 - k * 0.8 + 0.2); f.o.scale.set(s, 1, s); mm.opacity = k; }
      else if (f.kind === 'puff') { f.vy! -= (f.s ? 3 : 9) * dt; f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt; if (f.s) f.o.rotation.set(t * 3, t * 2, 0); mm.opacity = k; }
      else if (f.kind === 'text') { f.o.position.y += dt * 1.3; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k; }
      else if (f.kind === 'swipe') mm.opacity = k * 0.8;
      else if (f.kind === 'rise') { f.o.position.y += (f.vy ?? 1) * dt; f.o.rotation.y += dt * 4; mm.opacity = k; }
      if (f.life <= 0) {
        f.o.removeFromParent();
        if (f.kind === 'text') { const s = f.o as THREE.Sprite; s.material.map?.dispose(); s.material.dispose(); }
        else { m.geometry?.dispose?.(); mm?.dispose?.(); }
      }
    }
    this.fxs = this.fxs.filter((f) => f.life > 0);
    this.outline.render(this.scene, this.camera);
  }

  dispose() {
    this.clearWorld();
    this.renderer.dispose();
  }
}

export { canvasTex };
