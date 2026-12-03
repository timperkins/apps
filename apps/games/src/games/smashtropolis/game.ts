// The world of Smashtropolis: the city, the monster, the army and the boss, plus all the smashing.
// index.ts owns the menus, HUD and controls and calls `update` once per frame.
import * as THREE from 'three';
import { buildMonster, type MonsterDef, type MonsterModel } from './monsters';
import { Bolts, Debris, Puffs, Rings } from './fx';
import { play } from './audio';

export interface CityDef {
  id: string;
  name: string;
  blurb: string;
  sky: string;
  fog: string;
  ground: string;
  pave: string;
  sun: string;
  sunI: number;
  amb: number;
  night: boolean;
  palette: string[];
  boss: boolean;
  goal: number; // fraction of buildings to flatten
}

export const CITIES: CityDef[] = [
  {
    id: 'bay', name: 'Sunny Bay', blurb: 'A sunny seaside town. A nice easy first snack.',
    sky: '#8fd0ff', fog: '#bfe4ff', ground: '#6cbf4e', pave: '#b9b4a8', sun: '#fff4dc', sunI: 2.4, amb: 1.1, night: false,
    palette: ['#f2e6d0', '#e8b27a', '#9ec8e8', '#f0a0a0', '#d8d8d0', '#a8d8a0', '#ffd88a'], boss: false, goal: 0.6,
  },
  {
    id: 'mesa', name: 'Dusty Mesa', blurb: 'A desert city at sunset. The army shows up faster here.',
    sky: '#ff9a5a', fog: '#f7b47a', ground: '#d8a860', pave: '#c8a888', sun: '#ffc890', sunI: 2.2, amb: 0.9, night: false,
    palette: ['#e8c8a0', '#d88a5a', '#c8b098', '#f0d8b0', '#a87858', '#e0a878'], boss: false, goal: 0.6,
  },
  {
    id: 'neon', name: 'Neon Night', blurb: 'The giant glowing city. Watch out for the MEGA MECH!',
    sky: '#0a0d2a', fog: '#141a40', ground: '#1e3a2a', pave: '#3a3c4a', sun: '#8fa0ff', sunI: 1.1, amb: 0.55, night: true,
    palette: ['#5a6080', '#40486a', '#6a5a8a', '#3a5a7a', '#7a7a9a'], boss: true, goal: 0.6,
  },
];

export interface Input { mx: number; mz: number; punch: boolean; stomp: boolean; special: boolean; turn: number }

export type WorldEvent =
  | { k: 'pop'; x: number; y: number; z: number; text: string; color: string; big?: boolean }
  | { k: 'banner'; text: string; color: string }
  | { k: 'grow'; level: number }
  | { k: 'alert'; level: number }
  | { k: 'win' }
  | { k: 'lose' };

// ---------- city layout ----------
const BLOCK = 30;
const ROAD = 8;
const GRID = 7;
const HALF = (GRID * BLOCK) / 2; // 105
const ROADS: number[] = Array.from({ length: GRID + 1 }, (_, k) => -HALF + k * BLOCK);
const LIMIT = HALF + 18;
const SCALES = [1, 1.45, 2, 2.7, 3.5];
const GROW_AT = [0, 1800, 5500, 13000, 26000];
const ALERT_AT = [0, 0.06, 0.18, 0.32, 0.46];

interface Building {
  x: number; z: number; w: number; d: number; h: number;
  hp: number; maxHp: number; pts: number;
  mesh: THREE.Mesh; side: THREE.MeshStandardMaterial; base: THREE.Color;
  alive: boolean; fall: number; tiltX: number; tiltZ: number; flash: number; wob: number;
  house: boolean;
}
interface Prop { x: number; z: number; mesh: THREE.Object3D; alive: boolean; car: boolean; tx: number; tz: number; speed: number }
interface Tank { x: number; z: number; tx: number; tz: number; ang: number; tur: number; cd: number; mesh: THREE.Group; turret: THREE.Object3D; alive: boolean }
interface Heli { x: number; z: number; y: number; orbit: number; dir: number; rad: number; cd: number; mesh: THREE.Group; rotor: THREE.Object3D; alive: boolean; fallV: number; dead: boolean }
interface Jet { x: number; z: number; y: number; vx: number; vz: number; bombs: number; mesh: THREE.Group; alive: boolean }
interface Shot { kind: 'shell' | 'missile' | 'bomb'; p: THREE.Vector3; v: THREE.Vector3; mesh: THREE.Mesh; alive: boolean; dmg: number; life: number }
interface Food { x: number; z: number; mesh: THREE.Object3D; alive: boolean; t: number }
interface Boss {
  x: number; z: number; ang: number; hp: number; max: number; mesh: THREE.Group;
  armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; eye: THREE.Mesh;
  state: 'walk' | 'aim' | 'fire' | 'punch' | 'dead'; t: number; cd: number; walk: number; flash: number;
  aim: THREE.Vector3; beam: THREE.Mesh; deadT: number;
}

function rand(a: number, b: number) { return a + Math.random() * (b - a); }
function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }
function clamp(v: number, a: number, b: number) { return v < a ? a : v > b ? b : v; }
/** Distance from a point to a box on the ground (0 inside). */
function boxDist(px: number, pz: number, b: { x: number; z: number; w: number; d: number }) {
  const dx = Math.max(Math.abs(px - b.x) - b.w / 2, 0);
  const dz = Math.max(Math.abs(pz - b.z) - b.d / 2, 0);
  return Math.hypot(dx, dz);
}

function windowTexture(night: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = night ? '#000' : '#fff';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (night) {
        const lit = Math.random() < 0.55;
        g.fillStyle = lit ? pick(['#ffe39a', '#fff2c8', '#9ff0ff', '#ffb0e8']) : '#000';
      } else {
        g.fillStyle = Math.random() < 0.15 ? '#5a6a7a' : '#3a4e66';
      }
      g.fillRect(x * 32 + 7, y * 32 + 6, 18, 20);
      if (!night) {
        g.fillStyle = 'rgba(255,255,255,.35)';
        g.fillRect(x * 32 + 7, y * 32 + 6, 6, 20);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roadTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3c3d42';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#e8c840';
  g.fillRect(29, 10, 6, 50);
  g.fillStyle = '#d8d8d8';
  g.fillRect(2, 0, 3, 128);
  g.fillRect(59, 0, 3, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.5, 900);
  events: WorldEvent[] = [];
  city: CityDef;
  def: MonsterDef;

  // monster
  model: MonsterModel;
  mx = 0; mz = 0; my = 0; face = 0;
  level = 0; scale = 1; shownScale = 1;
  hp: number; maxHp: number;
  rage = 0;
  score = 0; xp = 0; combo = 0; comboT = 0; best = 0;
  walk = 0; moving = 0;
  punchT = 0; punchCd = 0; punchArm = 0;
  stompT = 0; stompCd = 0;
  fireT = 0; slamT = -1; slamFrom = { x: 0, z: 0 };
  hurtT = 0; roarT = 0;
  over = false; won = false; time = 0;
  destroyed = 0; total = 0; alert = 1;
  kills = { tanks: 0, helis: 0, buildings: 0 };

  camYaw = 0.6;
  shake = 0;

  private buildings: Building[] = [];
  private props: Prop[] = [];
  private tanks: Tank[] = [];
  private helis: Heli[] = [];
  private jets: Jet[] = [];
  private shots: Shot[] = [];
  private foods: Food[] = [];
  boss: Boss | null = null;
  bossSpawned = false;
  private jetT = 8;
  private spawnT = 3;

  private debris: Debris;
  private dust: Puffs;
  private fire: Puffs;
  private rings: Rings;
  private bolts: Bolts;
  private flashLight: THREE.PointLight;
  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private rubbleGeo = new THREE.BoxGeometry(1, 1, 1);
  private rubbleMat: THREE.MeshStandardMaterial;
  private winTex: THREE.CanvasTexture;
  private nightTex: THREE.CanvasTexture | null = null;
  private roofMat: THREE.MeshStandardMaterial;
  private disposables: { dispose(): void }[] = [];
  private shared = {
    tankBody: new THREE.MeshStandardMaterial({ color: '#5a6a3a', flatShading: true, roughness: 0.8 }),
    tankDark: new THREE.MeshStandardMaterial({ color: '#3a4426', flatShading: true }),
    heli: new THREE.MeshStandardMaterial({ color: '#4a5a4a', flatShading: true, roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: '#8fd0ff', metalness: 0.5, roughness: 0.2 }),
    jet: new THREE.MeshStandardMaterial({ color: '#9aa4b0', flatShading: true, metalness: 0.4, roughness: 0.4 }),
    shell: new THREE.MeshBasicMaterial({ color: '#ffe080' }),
    missile: new THREE.MeshStandardMaterial({ color: '#e8e8e8' }),
    trunk: new THREE.MeshStandardMaterial({ color: '#7a5230', flatShading: true }),
    leaf: new THREE.MeshStandardMaterial({ color: '#3f8a3a', flatShading: true }),
    roofRed: new THREE.MeshStandardMaterial({ color: '#b8483a', flatShading: true }),
    donut: new THREE.MeshStandardMaterial({ color: '#ff7ab8', roughness: 0.5, emissive: '#401020' }),
    dough: new THREE.MeshStandardMaterial({ color: '#e0a860', roughness: 0.8 }),
  };
  private geos = {
    tankBody: new THREE.BoxGeometry(3, 1.2, 4.2),
    tankTur: new THREE.BoxGeometry(1.8, 0.9, 2),
    barrel: new THREE.CylinderGeometry(0.22, 0.22, 3, 6).rotateX(Math.PI / 2).translate(0, 0, 1.6),
    tread: new THREE.BoxGeometry(0.7, 1, 4.4),
    heliBody: new THREE.SphereGeometry(1.4, 8, 6),
    heliTail: new THREE.BoxGeometry(0.4, 0.4, 4).translate(0, 0.2, -3),
    rotor: new THREE.BoxGeometry(7, 0.1, 0.4),
    jetBody: new THREE.ConeGeometry(0.9, 7, 6).rotateX(Math.PI / 2),
    jetWing: new THREE.BoxGeometry(7, 0.2, 2.2),
    shell: new THREE.SphereGeometry(0.35, 6, 4),
    missile: new THREE.CylinderGeometry(0.2, 0.2, 1.6, 5).rotateX(Math.PI / 2),
    trunk: new THREE.CylinderGeometry(0.25, 0.35, 1.6, 5).translate(0, 0.8, 0),
    cone: new THREE.ConeGeometry(1.4, 3.2, 6).translate(0, 3, 0),
    ball: new THREE.IcosahedronGeometry(1.5, 0).translate(0, 2.6, 0),
    car: new THREE.BoxGeometry(1.6, 0.8, 3).translate(0, 0.6, 0),
    carTop: new THREE.BoxGeometry(1.4, 0.6, 1.6).translate(0, 1.3, -0.2),
    roof: new THREE.ConeGeometry(3.2, 2, 4).rotateY(Math.PI / 4),
    donut: new THREE.TorusGeometry(1.1, 0.5, 8, 16),
  };

  constructor(canvas: HTMLCanvasElement, city: CityDef, def: MonsterDef, lowPower: boolean) {
    this.city = city;
    this.def = def;
    this.hp = this.maxHp = def.hp;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const s = this.scene;
    s.background = new THREE.Color(city.sky);
    s.fog = new THREE.Fog(city.fog, 140, 420);
    s.add(new THREE.HemisphereLight(city.night ? '#5a6ab0' : '#ffffff', city.ground, city.amb));
    const sun = new THREE.DirectionalLight(city.sun, city.sunI);
    sun.position.set(60, 120, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.set(lowPower ? 1024 : 2048, lowPower ? 1024 : 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -90; sc.right = sc.top = 90; sc.near = 10; sc.far = 400;
    sun.shadow.bias = -0.0008;
    s.add(sun, sun.target);
    this.sun = sun;
    // a soft light from the camera so the monster's back is never a black shape
    this.fill = new THREE.DirectionalLight('#ffffff', city.night ? 1.1 : 0.5);
    s.add(this.fill, this.fill.target);
    this.flashLight = new THREE.PointLight('#ffb050', 0, 120, 1.4);
    s.add(this.flashLight);

    // ground and roads
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: city.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    s.add(ground);
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 14, HALF * 2 + 14), new THREE.MeshStandardMaterial({ color: city.pave, roughness: 1 }));
    pave.rotation.x = -Math.PI / 2;
    pave.position.y = 0.02;
    pave.receiveShadow = true;
    s.add(pave);
    const rt = roadTexture();
    rt.repeat.set(1, (HALF * 2 + 8) / 16);
    const roadMat = new THREE.MeshStandardMaterial({ map: rt, roughness: 0.95 });
    const roadGeo = new THREE.PlaneGeometry(ROAD, HALF * 2 + 8);
    for (const r of ROADS) {
      const a = new THREE.Mesh(roadGeo, roadMat);
      a.rotation.x = -Math.PI / 2;
      a.position.set(r, 0.04, 0);
      a.receiveShadow = true;
      const b = new THREE.Mesh(roadGeo, roadMat);
      b.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
      b.position.set(0, 0.05, r);
      b.receiveShadow = true;
      s.add(a, b);
    }
    this.disposables.push(rt, roadMat, roadGeo, ground.geometry, ground.material as THREE.Material, pave.geometry, pave.material as THREE.Material);
    if (city.night) this.addStars();

    this.winTex = windowTexture(false);
    if (city.night) this.nightTex = windowTexture(true);
    this.roofMat = new THREE.MeshStandardMaterial({ color: city.night ? '#2a2c3a' : '#8a8680', roughness: 0.9, flatShading: true });
    this.rubbleMat = new THREE.MeshStandardMaterial({ color: city.night ? '#4a4858' : '#8a8274', roughness: 1, flatShading: true });
    this.disposables.push(this.winTex, this.roofMat, this.rubbleMat, this.rubbleGeo);
    if (this.nightTex) this.disposables.push(this.nightTex);
    this.buildCity();
    for (const v of Object.values(this.shared)) this.disposables.push(v);
    for (const v of Object.values(this.geos)) this.disposables.push(v);

    this.debris = new Debris(s);
    this.dust = new Puffs(s, 360, false);
    this.fire = new Puffs(s, 520, true);
    this.rings = new Rings(s);
    this.bolts = new Bolts(s);

    // the monster starts on a road at the edge of town
    this.model = buildMonster(def);
    s.add(this.model.root);
    this.mx = ROADS[0];
    this.mz = ROADS[GRID] - 6;
    this.face = Math.PI * 0.75;
    this.camYaw = this.face + Math.PI;
    this.roarT = 1.2;
    play('roar');
  }

  private addStars() {
    const n = 500;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = rand(0.15, 1.3), r = 600;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: '#fff', size: 2, sizeAttenuation: false, fog: false });
    this.scene.add(new THREE.Points(g, m));
    const moon = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false }));
    moon.position.set(-250, 260, -380);
    this.scene.add(moon);
    this.disposables.push(g, m, moon.geometry, moon.material as THREE.Material);
  }

  // ---------- building the city ----------
  private buildCity() {
    for (let bi = 0; bi < GRID; bi++) {
      for (let bj = 0; bj < GRID; bj++) {
        const cx = -HALF + bi * BLOCK + BLOCK / 2;
        const cz = -HALF + bj * BLOCK + BLOCK / 2;
        const d = Math.hypot(cx, cz);
        const inner = (BLOCK - ROAD) / 2 - 1; // 10
        const outer = d > 80;
        const r = Math.random();
        if (outer && r < 0.18) {
          // a little park
          for (let i = 0; i < 8; i++) this.addTree(cx + rand(-inner, inner), cz + rand(-inner, inner));
          continue;
        }
        if (outer && r < 0.62) {
          // houses
          for (const ox of [-5, 5]) for (const oz of [-5, 5]) {
            if (Math.random() < 0.85) this.addBuilding(cx + ox + rand(-1, 1), cz + oz + rand(-1, 1), rand(5, 6.5), rand(5, 6.5), rand(3, 4), true);
            else this.addTree(cx + ox, cz + oz);
          }
          continue;
        }
        const hmax = 7 + Math.pow(1 - clamp(d / 125, 0, 1), 1.4) * 44;
        const H = () => Math.max(6, hmax * rand(0.5, 1.1));
        const pattern = d < 60 ? (r < 0.4 ? 'big' : r < 0.7 ? 'duo' : 'quad') : (r < 0.15 ? 'big' : r < 0.5 ? 'duo' : 'quad');
        if (pattern === 'big') {
          this.addBuilding(cx, cz, rand(14, 19), rand(14, 19), H() * 1.1, false);
        } else if (pattern === 'duo') {
          const alongX = Math.random() < 0.5;
          for (const o of [-5.5, 5.5]) {
            const w = rand(8, 9.5), l = rand(14, 19);
            this.addBuilding(cx + (alongX ? o : 0), cz + (alongX ? 0 : o), alongX ? w : l, alongX ? l : w, H(), false);
          }
        } else {
          for (const ox of [-5.5, 5.5]) for (const oz of [-5.5, 5.5]) {
            this.addBuilding(cx + ox, cz + oz, rand(7, 9.5), rand(7, 9.5), H() * rand(0.6, 1), false);
          }
        }
      }
    }
    // trees around the edge of town
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, rr = rand(HALF + 12, HALF + 60);
      this.addTree(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    // cars driving about
    for (let i = 0; i < 26; i++) this.addCar();
    this.total = this.buildings.length;
  }

  private addBuilding(x: number, z: number, w: number, d: number, h: number, house: boolean) {
    const geo = new THREE.BoxGeometry(w, h, d);
    // stretch the window texture so windows stay the same size on every building
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const T = 16;
    for (let f = 0; f < 6; f++) {
      const across = f < 2 ? d : f < 4 ? w : w;
      const up = f < 2 || f >= 4 ? h : d;
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, uv.getX(i) * across / T, uv.getY(i) * up / T);
      }
    }
    const color = house ? pick(['#f4e8d0', '#e8d0b0', '#d8e8f0', '#f0d8d8', '#e0f0d0']) : pick(this.city.palette);
    const side = new THREE.MeshStandardMaterial({
      color, map: house ? null : this.winTex, roughness: 0.75, flatShading: true,
      ...(this.nightTex && !house ? { emissiveMap: this.nightTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 1.1 } : {}),
    });
    const mesh = new THREE.Mesh(geo, [side, side, this.roofMat, this.roofMat, side, side]);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (house) {
      const roof = new THREE.Mesh(this.geos.roof, this.shared.roofRed);
      roof.scale.set(w / 4.4, 1, d / 4.4);
      roof.position.y = h / 2 + 1;
      roof.castShadow = true;
      mesh.add(roof);
    } else if (Math.random() < 0.35) {
      const top = new THREE.Mesh(this.rubbleGeo, this.roofMat);
      top.scale.set(rand(2, 4), rand(1.5, 3), rand(2, 4));
      top.position.set(rand(-w / 5, w / 5), h / 2 + top.scale.y / 2, rand(-d / 5, d / 5));
      top.castShadow = true;
      mesh.add(top);
      if (this.city.night && Math.random() < 0.6) {
        const neon = new THREE.Mesh(this.rubbleGeo, new THREE.MeshBasicMaterial({ color: pick(['#ff3ad0', '#3af0ff', '#ffe03a', '#7aff5a']) }));
        neon.scale.set(w + 0.2, 0.5, d + 0.2);
        neon.position.y = h / 2 - 1.2;
        mesh.add(neon);
      }
    }
    this.scene.add(mesh);
    const hp = h * (w + d) * 0.45;
    this.buildings.push({
      x, z, w, d, h, hp, maxHp: hp, pts: Math.round(hp * 3 / 10) * 10, mesh, side, base: new THREE.Color(color),
      alive: true, fall: -1, tiltX: 0, tiltZ: 0, flash: 0, wob: 0, house,
    });
  }

  private addTree(x: number, z: number) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.geos.trunk, this.shared.trunk));
    g.add(new THREE.Mesh(Math.random() < 0.5 ? this.geos.cone : this.geos.ball, this.shared.leaf));
    g.position.set(x, 0, z);
    const sc = rand(0.8, 1.3);
    g.scale.setScalar(sc);
    g.children[1].castShadow = true;
    this.scene.add(g);
    this.props.push({ x, z, mesh: g, alive: true, car: false, tx: 0, tz: 0, speed: 0 });
  }

  private addCar() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: pick(['#e83a3a', '#3a7ae8', '#f0d040', '#f0f0f0', '#40c070', '#ff8a2a']), flatShading: true, metalness: 0.3, roughness: 0.4 });
    this.disposables.push(m);
    g.add(new THREE.Mesh(this.geos.car, m));
    g.add(new THREE.Mesh(this.geos.carTop, this.shared.glass));
    g.children[0].castShadow = true;
    const vertical = Math.random() < 0.5;
    const r = pick(ROADS) + (Math.random() < 0.5 ? -1.8 : 1.8);
    const along = pick(ROADS);
    const x = vertical ? r : along, z = vertical ? along : r;
    g.position.set(x, 0, z);
    this.scene.add(g);
    const p: Prop = { x, z, mesh: g, alive: true, car: true, tx: x, tz: z, speed: rand(7, 12) };
    this.pickCarTarget(p);
    this.props.push(p);
  }

  private pickCarTarget(p: Prop) {
    // drive to the next crossing along the road it is on (or turn)
    const snapX = ROADS.reduce((a, r) => (Math.abs(r - p.x) < Math.abs(a - p.x) ? r : a), ROADS[0]);
    const snapZ = ROADS.reduce((a, r) => (Math.abs(r - p.z) < Math.abs(a - p.z) ? r : a), ROADS[0]);
    const onVertical = Math.abs(p.x - snapX) < 3;
    const onHorizontal = Math.abs(p.z - snapZ) < 3;
    const opts: [number, number][] = [];
    if (onVertical) for (const dz of [-BLOCK, BLOCK]) if (Math.abs(snapZ + dz) <= HALF) opts.push([p.x, snapZ + dz]);
    if (onHorizontal) for (const dx of [-BLOCK, BLOCK]) if (Math.abs(snapX + dx) <= HALF) opts.push([snapX + dx, p.z]);
    const o = opts.length ? pick(opts) : [snapX, snapZ];
    p.tx = o[0]; p.tz = o[1];
  }

  // ---------- helpers ----------
  get height() { return 8 * this.shownScale; }
  get radius() { return 1.9 * this.shownScale; }
  get destroyedFrac() { return this.total ? this.destroyed / this.total : 0; }
  private ev(e: WorldEvent) { this.events.push(e); }

  private addScore(base: number, x: number, y: number, z: number, label = '') {
    this.combo++;
    this.comboT = 2.5;
    const mult = Math.min(10, 1 + Math.floor(this.combo / 4));
    const pts = base * mult;
    this.score += pts;
    this.xp += base;
    this.ev({ k: 'pop', x, y, z, text: `${label}+${pts}${mult > 1 ? ` ×${mult}` : ''}`, color: mult >= 5 ? '#ff6a4a' : mult > 1 ? '#ffd23a' : '#fff', big: base >= 500 });
    while (this.level < SCALES.length - 1 && this.xp >= GROW_AT[this.level + 1]) {
      this.level++;
      this.scale = SCALES[this.level];
      this.maxHp = Math.round(this.def.hp * (1 + this.level * 0.25));
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.35);
      this.roarT = 1.4;
      this.shake = Math.max(this.shake, 1.2);
      play('grow');
      setTimeout(() => play('roar'), 350);
      this.ev({ k: 'grow', level: this.level + 1 });
      this.rings.spawn(this.mx, this.mz, 30 * this.scale, '#ffe066', 0.9);
    }
  }

  private addRage(v: number) { this.rage = Math.min(100, this.rage + v); }

  private flash(x: number, y: number, z: number, power: number) {
    this.flashLight.position.set(x, y + 4, z);
    this.flashLight.intensity = Math.max(this.flashLight.intensity, power * 400);
  }

  explode(x: number, y: number, z: number, size: number) {
    for (let i = 0; i < 10 + size * 6; i++) {
      this.fire.spawn({ x, y: y + rand(0, size), z, vx: rand(-1, 1) * 9 * size, vy: rand(1, 3) * 5 * size, vz: rand(-1, 1) * 9 * size, size: rand(0.8, 1.6) * size, life: rand(0.4, 0.9), color: pick(['#fff0a0', '#ffb030', '#ff7020']) });
    }
    for (let i = 0; i < 4 + size * 3; i++) {
      this.dust.spawn({ x: x + rand(-1, 1) * size, y: y + rand(0, size * 2), z: z + rand(-1, 1) * size, vx: rand(-1, 1) * 3, vy: rand(1, 4), vz: rand(-1, 1) * 3, size: rand(0.8, 1.6) * size, life: rand(1.2, 2.2), color: '#8a8580' });
    }
    this.flash(x, y, z, size);
  }

  // ---------- damage ----------
  private hitBuilding(b: Building, dmg: number, fx: number, fz: number) {
    if (!b.alive || b.fall >= 0) return;
    b.hp -= dmg;
    b.flash = 0.12;
    b.wob = 0.35;
    // a few chips fly off where it was hit
    const n = Math.min(6, 2 + Math.floor(dmg / 30));
    for (let i = 0; i < n; i++) {
      const px = clamp(fx, b.x - b.w / 2, b.x + b.w / 2), pz = clamp(fz, b.z - b.d / 2, b.z + b.d / 2);
      const py = rand(1, Math.min(b.h, this.height * 0.9));
      this.debris.spawn({ x: px, y: py, z: pz, vx: (px - b.x) * rand(0.5, 1.2) + rand(-4, 4), vy: rand(4, 12), vz: (pz - b.z) * rand(0.5, 1.2) + rand(-4, 4), size: rand(0.4, 1.1), color: b.base, life: rand(1.5, 2.5) });
    }
    this.dust.spawn({ x: clamp(fx, b.x - b.w / 2, b.x + b.w / 2), y: rand(1, Math.min(b.h, 6)), z: clamp(fz, b.z - b.d / 2, b.z + b.d / 2), size: rand(1.5, 2.5), life: 1.2, vy: 1 });
    if (b.hp <= 0) this.collapse(b);
  }

  private collapse(b: Building) {
    b.fall = 0;
    b.tiltX = rand(-0.25, 0.25);
    b.tiltZ = rand(-0.25, 0.25);
    this.destroyed++;
    this.kills.buildings++;
    const big = b.h > 20;
    play(big ? 'bigCrash' : b.house ? 'crunch' : 'crash');
    this.shake = Math.max(this.shake, big ? 0.9 : 0.35);
    this.addScore(b.pts, b.x, b.h * 0.7, b.z);
    this.addRage(b.house ? 3 : 6 + Math.min(10, b.h / 4));
    // a burst of chunks from the whole building
    const vol = b.w * b.d * b.h;
    const n = clamp(Math.round(vol / 60), 8, 45);
    for (let i = 0; i < n; i++) {
      const px = b.x + rand(-0.5, 0.5) * b.w, pz = b.z + rand(-0.5, 0.5) * b.d, py = rand(0.5, b.h);
      const out = rand(4, 12);
      const ang = Math.atan2(pz - b.z, px - b.x);
      this.debris.spawn({ x: px, y: py, z: pz, vx: Math.cos(ang) * out, vy: rand(2, 14), vz: Math.sin(ang) * out, size: rand(0.6, 1.4) * clamp(b.w / 7, 0.8, 2), color: Math.random() < 0.3 ? '#777' : b.base });
    }
    for (let i = 0; i < clamp(Math.round(b.w + b.d), 8, 30); i++) {
      const a = Math.random() * Math.PI * 2;
      this.dust.spawn({ x: b.x + Math.cos(a) * b.w * 0.5, y: rand(0, 4), z: b.z + Math.sin(a) * b.d * 0.5, vx: Math.cos(a) * rand(4, 10), vy: rand(0.5, 3), vz: Math.sin(a) * rand(4, 10), size: rand(2, 4) * clamp(b.w / 8, 0.8, 1.6), life: rand(1.8, 3.2) });
    }
    if (Math.random() < 0.13 || (this.hp < this.maxHp * 0.4 && Math.random() < 0.25)) this.addFood(b.x, b.z);
  }

  private crushProp(p: Prop) {
    if (!p.alive) return;
    p.alive = false;
    this.scene.remove(p.mesh);
    play('crunch');
    if (p.car) {
      this.addScore(30, p.x, 1, p.z);
      if (Math.random() < 0.5) this.explode(p.x, 0.5, p.z, 1);
      for (let i = 0; i < 4; i++) this.debris.spawn({ x: p.x, y: 0.8, z: p.z, vx: rand(-6, 6), vy: rand(4, 10), vz: rand(-6, 6), size: rand(0.3, 0.7), color: '#666' });
    } else {
      this.addScore(10, p.x, 2, p.z);
      for (let i = 0; i < 5; i++) this.debris.spawn({ x: p.x, y: rand(1, 4), z: p.z, vx: rand(-5, 5), vy: rand(3, 9), vz: rand(-5, 5), size: rand(0.4, 0.9), color: '#3f8a3a' });
    }
  }

  private killTank(t: Tank) {
    if (!t.alive) return;
    t.alive = false;
    this.kills.tanks++;
    this.scene.remove(t.mesh);
    this.explode(t.x, 1, t.z, 2);
    play('boom');
    for (let i = 0; i < 6; i++) this.debris.spawn({ x: t.x, y: 1, z: t.z, vx: rand(-8, 8), vy: rand(6, 16), vz: rand(-8, 8), size: rand(0.5, 1.1), color: '#4a5a32' });
    this.addScore(150, t.x, 2, t.z, '💥');
    this.addRage(5);
  }

  private killHeli(h: Heli) {
    if (h.dead) return;
    h.dead = true;
    h.fallV = 0;
    this.kills.helis++;
    this.explode(h.x, h.y, h.z, 1.5);
    play('boom');
    this.addScore(250, h.x, h.y, h.z, '🚁');
    this.addRage(6);
  }

  private hitBoss(dmg: number) {
    const b = this.boss;
    if (!b || b.state === 'dead') return;
    b.hp -= dmg;
    b.flash = 0.12;
    play('punch');
    for (let i = 0; i < 4; i++) this.fire.spawn({ x: b.x + rand(-2, 2), y: rand(8, 20), z: b.z + rand(-2, 2), vx: rand(-8, 8), vy: rand(2, 8), vz: rand(-8, 8), size: rand(0.4, 0.8), life: 0.4, color: '#ffe080' });
    if (b.hp <= 0) {
      b.state = 'dead';
      b.deadT = 0;
      b.beam.visible = false;
      play('bigCrash');
      this.ev({ k: 'banner', text: 'MEGA MECH DESTROYED!', color: '#7ff6ff' });
      this.addScore(5000, b.x, 20, b.z, '🤖 ');
    }
  }

  /** Damage everything in a circle around (x, z). `reach` is how high the hit goes (for helicopters). */
  private areaHit(x: number, z: number, r: number, dmg: number, reach: number, falloff = false) {
    for (const b of this.buildings) {
      if (!b.alive || b.fall >= 0) continue;
      const d = boxDist(x, z, b);
      if (d <= r) this.hitBuilding(b, falloff ? dmg * (1 - 0.6 * d / r) : dmg, x, z);
    }
    for (const p of this.props) if (p.alive && Math.hypot(p.x - x, p.z - z) < r + 0.8) this.crushProp(p);
    for (const t of this.tanks) if (t.alive && Math.hypot(t.x - x, t.z - z) < r + 2) this.killTank(t);
    for (const h of this.helis) if (!h.dead && h.y < reach && Math.hypot(h.x - x, h.z - z) < r + 3) this.killHeli(h);
    if (this.boss && this.boss.state !== 'dead' && Math.hypot(this.boss.x - x, this.boss.z - z) < r + 4) this.hitBoss(dmg * 0.5);
  }

  private hurt(dmg: number) {
    if (this.over || this.slamT >= 0) return;
    this.hp -= dmg;
    this.hurtT = 0.2;
    this.combo = Math.max(0, this.combo - 1);
    play('hurt');
    if (this.hp <= 0) {
      this.hp = 0;
      this.over = true;
      this.won = false;
      play('lose');
      this.ev({ k: 'lose' });
    }
  }

  private addFood(x: number, z: number) {
    const g = new THREE.Group();
    const d = new THREE.Mesh(this.geos.donut, this.shared.dough);
    const icing = new THREE.Mesh(this.geos.donut, this.shared.donut);
    icing.scale.set(1.02, 1.02, 0.6);
    icing.position.z = 0.25;
    g.add(d, icing);
    g.scale.setScalar(1.4);
    g.position.set(x, 2, z);
    this.scene.add(g);
    this.foods.push({ x, z, mesh: g, alive: true, t: 0 });
  }

  // ---------- the army ----------
  private spawnArmy(dt: number) {
    const f = this.destroyedFrac;
    let a = 1;
    for (let i = 0; i < ALERT_AT.length; i++) if (f >= ALERT_AT[i]) a = i + 1;
    if (this.city.id !== 'bay') a = Math.min(5, a + (f > 0.02 ? 1 : 0));
    if (a > this.alert) {
      this.alert = a;
      play('alarm');
      this.ev({ k: 'alert', level: a });
    }
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = rand(2.5, 4.5) / (1 + this.alert * 0.15);
    const tanks = this.tanks.filter((t) => t.alive).length;
    const helis = this.helis.filter((h) => !h.dead).length;
    if (tanks < Math.min(10, 1 + this.alert * 2)) this.addTank();
    else if (this.alert >= 2 && helis < Math.min(7, (this.alert - 1) * 2)) this.addHeli();
    if (this.alert >= 2 && helis < Math.min(7, (this.alert - 1) * 2) && Math.random() < 0.4) this.addHeli();
    if (this.city.boss && !this.bossSpawned && f >= 0.35) this.spawnBoss();
    if (this.alert >= 4) {
      this.jetT -= 4;
      if (this.jetT <= 0) {
        this.jetT = 14 - this.alert * 1.5;
        this.addJet();
      }
    }
  }

  private edgeCrossing(): [number, number] {
    // a road crossing far from the monster
    for (let i = 0; i < 20; i++) {
      const x = pick(ROADS), z = pick(ROADS);
      if (Math.hypot(x - this.mx, z - this.mz) > 70) return [x, z];
    }
    return [ROADS[0], ROADS[0]];
  }

  private addTank() {
    const [x, z] = this.edgeCrossing();
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.geos.tankBody, this.shared.tankBody);
    body.position.y = 1.1;
    body.castShadow = true;
    g.add(body);
    for (const s of [-1, 1]) {
      const tr = new THREE.Mesh(this.geos.tread, this.shared.tankDark);
      tr.position.set(s * 1.6, 0.6, 0);
      g.add(tr);
    }
    const tur = new THREE.Group();
    tur.position.y = 2.1;
    tur.add(new THREE.Mesh(this.geos.tankTur, this.shared.tankBody));
    tur.add(new THREE.Mesh(this.geos.barrel, this.shared.tankDark));
    g.add(tur);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.tanks.push({ x, z, tx: x, tz: z, ang: 0, tur: 0, cd: rand(1, 3), mesh: g, turret: tur, alive: true });
  }

  private addHeli() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.geos.heliBody, this.shared.heli);
    body.scale.set(1, 0.9, 1.5);
    body.castShadow = true;
    const glass = new THREE.Mesh(this.geos.heliBody, this.shared.glass);
    glass.scale.set(0.7, 0.6, 0.6);
    glass.position.set(0, 0.2, 1.3);
    const tail = new THREE.Mesh(this.geos.heliTail, this.shared.heli);
    const rotor = new THREE.Group();
    rotor.position.y = 1.5;
    rotor.add(new THREE.Mesh(this.geos.rotor, this.shared.tankDark));
    rotor.add(new THREE.Mesh(this.geos.rotor, this.shared.tankDark).rotateY(Math.PI / 2));
    g.add(body, glass, tail, rotor);
    const a = Math.random() * Math.PI * 2;
    const x = this.mx + Math.cos(a) * 160, z = this.mz + Math.sin(a) * 160;
    g.position.set(x, 30, z);
    this.scene.add(g);
    this.helis.push({ x, z, y: 30, orbit: a, dir: Math.random() < 0.5 ? 1 : -1, rad: rand(26, 38), cd: rand(2, 4), mesh: g, rotor, alive: true, fallV: 0, dead: false });
  }

  private addJet() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.geos.jetBody, this.shared.jet));
    const w = new THREE.Mesh(this.geos.jetWing, this.shared.jet);
    w.position.z = -0.8;
    g.add(w);
    const fin = new THREE.Mesh(this.rubbleGeo, this.shared.jet);
    fin.scale.set(0.2, 1.6, 1.4);
    fin.position.set(0, 0.8, -2.6);
    g.add(fin);
    const a = Math.random() * Math.PI * 2;
    const x = this.mx - Math.cos(a) * 220, z = this.mz - Math.sin(a) * 220;
    const y = this.height * 1.4 + 14;
    g.position.set(x, y, z);
    g.lookAt(this.mx + Math.cos(a) * 10, y, this.mz + Math.sin(a) * 10);
    this.scene.add(g);
    this.jets.push({ x, z, y, vx: Math.cos(a) * 90, vz: Math.sin(a) * 90, bombs: 5, mesh: g, alive: true });
    play('missile');
  }

  private fireShot(kind: Shot['kind'], p: THREE.Vector3, v: THREE.Vector3, dmg: number) {
    const m = new THREE.Mesh(kind === 'missile' ? this.geos.missile : this.geos.shell, kind === 'missile' ? this.shared.missile : this.shared.shell);
    m.position.copy(p);
    if (kind === 'bomb') m.scale.setScalar(2);
    this.scene.add(m);
    this.shots.push({ kind, p: p.clone(), v, mesh: m, alive: true, dmg, life: 8 });
  }

  private spawnBoss() {
    this.bossSpawned = true;
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#8a90a8', metalness: 0.7, roughness: 0.35, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#30344a', metalness: 0.6, roughness: 0.4, flatShading: true });
    const red = new THREE.MeshBasicMaterial({ color: '#ff3040' });
    this.disposables.push(steel, dark, red);
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      o.castShadow = true;
      this.disposables.push(o.geometry);
      return o;
    };
    g.add(box(9, 9, 6, steel, 0, 19, 0));
    g.add(box(6, 3, 6.4, dark, 0, 14, 0));
    g.add(box(4, 4, 0.5, red, 0, 19.5, 3.1));
    const head = box(5, 3.5, 4.5, steel, 0, 25.5, 0);
    g.add(head);
    const eye = box(3.6, 0.8, 0.4, red, 0, 25.8, 2.35);
    g.add(eye);
    const limbG = (x: number, y: number, len: number, w: number) => {
      const p = new THREE.Group();
      p.position.set(x, y, 0);
      p.add(box(w, len, w, dark, 0, -len / 2, 0));
      p.add(box(w * 1.3, w * 1.3, w * 1.3, steel, 0, -len, 0));
      g.add(p);
      return p;
    };
    const armL = limbG(-6.2, 22, 9, 2.4);
    const armR = limbG(6.2, 22, 9, 2.4);
    const legL = limbG(-2.6, 13, 11, 2.8);
    const legR = limbG(2.6, 13, 11, 2.8);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: '#ff3040', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.disposables.push(beam.geometry, beam.material as THREE.Material);
    beam.visible = false;
    this.scene.add(beam);
    // it stomps in from somewhere you can see it
    const a = this.camYaw + Math.PI + rand(-0.6, 0.6);
    const x = clamp(this.mx + Math.sin(a) * 75, -HALF, HALF), z = clamp(this.mz + Math.cos(a) * 75, -HALF, HALF);
    g.position.set(x, 0, z);
    this.scene.add(g);
    this.boss = { x, z, ang: 0, hp: 2600, max: 2600, mesh: g, armL, armR, legL, legR, eye, state: 'walk', t: 0, cd: 4, walk: 0, flash: 0, aim: new THREE.Vector3(), beam, deadT: 0 };
    play('alarm');
    this.ev({ k: 'banner', text: '⚠️ MEGA MECH INCOMING! ⚠️', color: '#ff5a5a' });
  }

  // ---------- one frame ----------
  update(dt: number, inp: Input) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (!this.over) {
      this.updateMonster(dt, inp);
      this.spawnArmy(dt);
    }
    this.updateBuildings(dt);
    this.updateProps(dt);
    this.updateArmy(dt);
    this.updateShots(dt);
    this.updateBoss(dt);
    this.updateFood(dt);
    this.debris.update(dt);
    this.dust.update(dt);
    this.fire.update(dt);
    this.rings.update(dt);
    this.bolts.update(dt);
    this.flashLight.intensity *= Math.exp(-dt * 8);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (!this.over && this.destroyedFrac >= this.city.goal && (!this.city.boss || (this.boss && this.boss.state === 'dead'))) {
      this.over = true;
      this.won = true;
      play('win');
      setTimeout(() => play('roar'), 400);
      this.ev({ k: 'win' });
    }
    this.updateCamera(dt, inp);
    this.renderer.render(this.scene, this.camera);
  }

  private updateMonster(dt: number, inp: Input) {
    const mdl = this.model;
    this.shownScale += (this.scale - this.shownScale) * Math.min(1, dt * 2.5);
    const S = this.shownScale;
    // movement relative to the camera
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    let vx = -fz * inp.mx + fx * inp.mz;
    let vz = fx * inp.mx + fz * inp.mz;
    const len = Math.hypot(vx, vz);
    if (len > 1) { vx /= len; vz /= len; }
    const busy = this.slamT >= 0 || this.stompT > 0.15;
    const sp = (7 + S * 3.2) * this.def.speed * (busy ? 0.25 : 1) * (this.fireT > 0 ? 0.5 : 1);
    this.moving += ((len > 0.1 ? 1 : 0) - this.moving) * Math.min(1, dt * 8);
    if (len > 0.1 && this.slamT < 0) {
      const want = Math.atan2(vx, vz);
      let d = want - this.face;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.face += d * Math.min(1, dt * 10);
      this.mx += vx * sp * dt;
      this.mz += vz * sp * dt;
      const before = Math.floor(this.walk / Math.PI);
      this.walk += dt * (5 + 2 / S) * Math.min(1, len) * this.def.speed;
      if (Math.floor(this.walk / Math.PI) !== before) {
        // footstep
        this.shake = Math.max(this.shake, 0.12 * S);
        if (S > 1.6) play('stomp');
        const side = Math.floor(this.walk / Math.PI) % 2 ? 1 : -1;
        const ox = Math.cos(this.face) * side * 1.2 * S, oz = -Math.sin(this.face) * side * 1.2 * S;
        for (let i = 0; i < 3; i++) this.dust.spawn({ x: this.mx + ox, y: 0.3, z: this.mz + oz, vx: rand(-3, 3), vy: rand(0.5, 2), vz: rand(-3, 3), size: 0.7 * S, life: 0.9 });
      }
    }
    this.mx = clamp(this.mx, -LIMIT, LIMIT);
    this.mz = clamp(this.mz, -LIMIT, LIMIT);

    // walking into buildings: little ones get squashed, big ones block
    const R = this.radius;
    const crushH = this.height * 0.55;
    for (const b of this.buildings) {
      if (!b.alive || b.fall >= 0) continue;
      const d = boxDist(this.mx, this.mz, b);
      if (d >= R) continue;
      if (b.h < crushH || this.slamT >= 0) {
        if (len > 0.1) this.hitBuilding(b, b.maxHp + 1, this.mx, this.mz);
        continue;
      }
      // push out of the box
      const cx = clamp(this.mx, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(this.mz, b.z - b.d / 2, b.z + b.d / 2);
      let nx = this.mx - cx, nz = this.mz - cz;
      let nl = Math.hypot(nx, nz);
      if (nl < 0.001) {
        // inside: push out the nearest side
        const dx = b.w / 2 - Math.abs(this.mx - b.x), dz = b.d / 2 - Math.abs(this.mz - b.z);
        if (dx < dz) { nx = Math.sign(this.mx - b.x) || 1; nz = 0; nl = 1; this.mx = b.x + nx * (b.w / 2 + R); }
        else { nz = Math.sign(this.mz - b.z) || 1; nx = 0; nl = 1; this.mz = b.z + nz * (b.d / 2 + R); }
        continue;
      }
      this.mx = cx + (nx / nl) * R;
      this.mz = cz + (nz / nl) * R;
    }
    for (const p of this.props) if (p.alive && Math.hypot(p.x - this.mx, p.z - this.mz) < R + 0.6) this.crushProp(p);
    for (const t of this.tanks) if (t.alive && S >= 2 && Math.hypot(t.x - this.mx, t.z - this.mz) < R + 1) this.killTank(t);

    const power = this.def.power * Math.pow(S, 1.4);
    const fwdX = Math.sin(this.face), fwdZ = Math.cos(this.face);

    // punch
    this.punchCd -= dt;
    if (inp.punch && this.punchCd <= 0 && this.slamT < 0) {
      this.punchT = 0.32;
      this.punchCd = 0.36;
      this.punchArm = 1 - this.punchArm;
      play('punch');
    }
    if (this.punchT > 0) {
      const before = this.punchT;
      this.punchT -= dt;
      if (before > 0.2 && this.punchT <= 0.2) {
        const hx = this.mx + fwdX * 2.8 * S, hz = this.mz + fwdZ * 2.8 * S;
        this.areaHit(hx, hz, 2.8 * S, 32 * power, this.height * 1.35);
        this.shake = Math.max(this.shake, 0.18);
        for (let i = 0; i < 5; i++) this.dust.spawn({ x: hx, y: this.height * 0.5, z: hz, vx: fwdX * 6 + rand(-3, 3), vy: rand(-1, 3), vz: fwdZ * 6 + rand(-3, 3), size: 0.6 * S, life: 0.5 });
      }
    }

    // stomp
    this.stompCd -= dt;
    if (inp.stomp && this.stompCd <= 0 && this.slamT < 0) {
      this.stompT = 0.45;
      this.stompCd = 0.75;
    }
    if (this.stompT > 0) {
      const before = this.stompT;
      this.stompT -= dt;
      if (before > 0.18 && this.stompT <= 0.18) {
        const r = 5.5 * S;
        this.areaHit(this.mx, this.mz, r, 24 * power, this.height * 0.5, true);
        this.rings.spawn(this.mx, this.mz, r * 1.2, '#fff4d0', 0.45);
        this.shake = Math.max(this.shake, 0.5 + S * 0.1);
        play('stomp');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.dust.spawn({ x: this.mx + Math.cos(a) * r * 0.4, y: 0.4, z: this.mz + Math.sin(a) * r * 0.4, vx: Math.cos(a) * 12, vy: rand(0.5, 2), vz: Math.sin(a) * 12, size: 1.1 * S, life: 1.1 });
        }
      }
    }

    // special
    if (inp.special && this.rage >= 100 && this.fireT <= 0 && this.slamT < 0) {
      this.rage = 0;
      this.roarT = 0.8;
      if (this.def.specialKind === 'fire') {
        this.fireT = 3.2;
        play('roar');
      } else if (this.def.specialKind === 'thunder') {
        this.thunder();
      } else {
        this.slamT = 0;
        this.slamFrom = { x: this.mx, z: this.mz };
        play('roar');
      }
    }
    if (this.fireT > 0) {
      this.fireT -= dt;
      const headY = this.height * 0.85;
      const L = 18 * S;
      if (Math.random() < 0.5) play('fire');
      for (let i = 0; i < 6; i++) {
        const sp2 = rand(20, 34) * Math.sqrt(S);
        const spread = rand(-0.28, 0.28);
        const dx = Math.sin(this.face + spread), dz = Math.cos(this.face + spread);
        this.fire.spawn({ x: this.mx + fwdX * 1.8 * S, y: headY, z: this.mz + fwdZ * 1.8 * S, vx: dx * sp2, vy: rand(-6, 0) * Math.sqrt(S), vz: dz * sp2, size: rand(0.8, 1.6) * S * 0.8, life: rand(0.5, 0.75), color: pick(['#fff0a0', '#ffb030', '#ff6020']) });
      }
      // everything inside the cone in front burns
      const dps = 95 * power * dt;
      for (const b of this.buildings) {
        if (!b.alive || b.fall >= 0) continue;
        const cx = clamp(this.mx + fwdX * L * 0.5, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(this.mz + fwdZ * L * 0.5, b.z - b.d / 2, b.z + b.d / 2);
        const rx = cx - this.mx, rz = cz - this.mz;
        const along = rx * fwdX + rz * fwdZ, across = Math.abs(rx * fwdZ - rz * fwdX);
        if (along > 0 && along < L && across < 2 * S + along * 0.35) {
          this.hitBuilding(b, dps, cx, cz);
          if (Math.random() < 0.15) this.fire.spawn({ x: cx, y: rand(1, Math.min(b.h, this.height)), z: cz, vy: 6, size: 1.2, life: 0.6 });
        }
      }
      const inCone = (x: number, z: number) => {
        const rx = x - this.mx, rz = z - this.mz;
        const along = rx * fwdX + rz * fwdZ, across = Math.abs(rx * fwdZ - rz * fwdX);
        return along > 0 && along < L && across < 2.5 * S + along * 0.4;
      };
      for (const t of this.tanks) if (t.alive && inCone(t.x, t.z)) this.killTank(t);
      for (const h of this.helis) if (!h.dead && inCone(h.x, h.z)) this.killHeli(h);
      for (const p of this.props) if (p.alive && inCone(p.x, p.z)) this.crushProp(p);
      if (this.boss && this.boss.state !== 'dead' && inCone(this.boss.x, this.boss.z)) {
        this.boss.hp -= 40 * power * dt;
        this.boss.flash = 0.05;
        if (this.boss.hp <= 0) this.hitBoss(1);
      }
    }
    if (this.slamT >= 0) {
      this.slamT += dt;
      const T = 1.15;
      const f = Math.min(1, this.slamT / T);
      this.my = Math.sin(f * Math.PI) * 14 * S;
      if (f >= 1) {
        this.slamT = -1;
        this.my = 0;
        const r = 16 * S;
        this.areaHit(this.mx, this.mz, r, 320 * power, 999, true);
        this.rings.spawn(this.mx, this.mz, r * 1.2, '#ffb0ff', 0.8);
        this.rings.spawn(this.mx, this.mz, r * 0.7, '#ffffff', 0.5);
        this.shake = 2.2;
        this.explode(this.mx, 0, this.mz, 3);
        play('slam');
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2;
          this.dust.spawn({ x: this.mx + Math.cos(a) * 3 * S, y: 0.5, z: this.mz + Math.sin(a) * 3 * S, vx: Math.cos(a) * 26, vy: rand(1, 5), vz: Math.sin(a) * 26, size: 2 * S, life: 1.6 });
        }
      }
    }

    // pose the model
    mdl.root.position.set(this.mx, this.my, this.mz);
    mdl.root.rotation.y = this.face;
    const sq = this.stompT > 0 ? Math.sin((1 - this.stompT / 0.45) * Math.PI) : 0;
    mdl.root.scale.set(S * (1 + sq * 0.08), S * (1 - sq * 0.1), S * (1 + sq * 0.08));
    const sw = Math.sin(this.walk) * 0.7 * this.moving;
    mdl.legL.rotation.x = sw - (this.stompT > 0 ? sq * 1.1 : 0);
    mdl.legR.rotation.x = -sw;
    const punchCurve = this.punchT > 0 ? Math.sin((1 - this.punchT / 0.32) * Math.PI) : 0;
    const special = this.fireT > 0 || this.slamT >= 0;
    mdl.armL.rotation.x = -sw * 0.8 - (this.punchArm === 0 ? punchCurve * 1.9 : 0) - (special ? 2.6 : 0);
    mdl.armR.rotation.x = sw * 0.8 - (this.punchArm === 1 ? punchCurve * 1.9 : 0) - (special ? 2.6 : 0);
    mdl.armL.rotation.z = -0.15 - (this.roarT > 0 ? 0.8 : 0);
    mdl.armR.rotation.z = 0.15 + (this.roarT > 0 ? 0.8 : 0);
    this.roarT -= dt;
    mdl.head.rotation.x = this.roarT > 0 ? -0.45 : Math.sin(this.time * 2) * 0.05 + (this.fireT > 0 ? 0.15 : 0);
    if (mdl.tail) mdl.tail.rotation.y = Math.sin(this.time * 2.2 + this.walk) * 0.35;
    this.hurtT -= dt;
    const red = this.hurtT > 0 ? 0.6 : this.rage >= 100 ? 0.07 + Math.sin(this.time * 8) * 0.05 : 0;
    for (const m of mdl.mats) m.emissive.setRGB(red, this.rage >= 100 && this.hurtT <= 0 ? red * 0.5 : 0, 0);
    // a glow when the special is ready
    if (this.rage >= 100 && Math.random() < 0.3) {
      this.fire.spawn({ x: this.mx + rand(-1.5, 1.5) * S, y: rand(1, this.height), z: this.mz + rand(-1.5, 1.5) * S, vy: 4, size: 0.4 * S, life: 0.6, color: '#ffd23a' });
    }
  }

  private thunder() {
    const S = this.shownScale;
    const r = 20 * S;
    play('zap');
    this.shake = 1.4;
    this.rings.spawn(this.mx, this.mz, r, '#7ff6ff', 0.7, 2);
    this.rings.spawn(this.mx, this.mz, r * 0.6, '#ffffff', 0.5, 4);
    this.flash(this.mx, this.height, this.mz, 3);
    this.flashLight.color.set('#7ff6ff');
    setTimeout(() => this.flashLight.color.set('#ffb050'), 400);
    const from = new THREE.Vector3(this.mx, this.height * 1.05, this.mz);
    const targets: THREE.Vector3[] = [];
    for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(this.mx, this.mz, b) < r) targets.push(new THREE.Vector3(b.x, b.h, b.z));
    for (const t of this.tanks) if (t.alive && Math.hypot(t.x - this.mx, t.z - this.mz) < r) targets.push(new THREE.Vector3(t.x, 2, t.z));
    for (const h of this.helis) if (!h.dead && Math.hypot(h.x - this.mx, h.z - this.mz) < r * 1.3) targets.push(new THREE.Vector3(h.x, h.y, h.z));
    targets.sort(() => Math.random() - 0.5).slice(0, 12).forEach((t) => this.bolts.spawn(from, t));
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      this.fire.spawn({ x: this.mx, y: this.height * 0.6, z: this.mz, vx: Math.cos(a) * rand(20, 40), vy: rand(-3, 8), vz: Math.sin(a) * rand(20, 40), size: rand(0.4, 0.9) * S, life: rand(0.4, 0.8), color: pick(['#bff8ff', '#7ff6ff', '#ffffff']) });
    }
    this.areaHit(this.mx, this.mz, r, 260 * this.def.power * Math.pow(S, 1.4), 999, true);
    for (const h of this.helis) if (!h.dead && Math.hypot(h.x - this.mx, h.z - this.mz) < r * 1.3) this.killHeli(h);
  }

  private updateBuildings(dt: number) {
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.fall >= 0) {
        b.fall += dt;
        const T = b.house ? 0.5 : 1.3 + b.h / 60;
        const f = Math.min(1, b.fall / T);
        const e = f * f;
        b.mesh.position.set(b.x + Math.sin(b.fall * 40) * 0.25, b.h / 2 - b.h * e, b.z + Math.cos(b.fall * 37) * 0.25);
        b.mesh.rotation.set(b.tiltX * f, 0, b.tiltZ * f);
        if (Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2;
          this.dust.spawn({ x: b.x + Math.cos(a) * b.w * 0.55, y: rand(0, 3), z: b.z + Math.sin(a) * b.d * 0.55, vx: Math.cos(a) * 4, vy: rand(1, 3), vz: Math.sin(a) * 4, size: rand(1.5, 3), life: rand(1.5, 2.5) });
        }
        if (Math.random() < 0.25 && !b.house) {
          this.debris.spawn({ x: b.x + rand(-0.5, 0.5) * b.w, y: b.h * (1 - e), z: b.z + rand(-0.5, 0.5) * b.d, vx: rand(-6, 6), vy: rand(2, 8), vz: rand(-6, 6), size: rand(0.5, 1.2), color: b.base });
        }
        if (f >= 1) {
          b.alive = false;
          this.scene.remove(b.mesh);
          b.mesh.geometry.dispose();
          b.side.dispose();
          // leave a pile of rubble
          const rub = new THREE.Mesh(this.rubbleGeo, this.rubbleMat);
          rub.scale.set(b.w * 0.95, rand(0.6, 1.2), b.d * 0.95);
          rub.position.set(b.x, rub.scale.y / 2, b.z);
          rub.rotation.y = rand(-0.1, 0.1);
          rub.receiveShadow = true;
          this.scene.add(rub);
          for (let i = 0; i < 3; i++) {
            const c = new THREE.Mesh(this.rubbleGeo, this.rubbleMat);
            const s = rand(1, 2.5) * Math.min(1.5, b.w / 8);
            c.scale.setScalar(s);
            c.position.set(b.x + rand(-0.35, 0.35) * b.w, s / 2 + 0.4, b.z + rand(-0.35, 0.35) * b.d);
            c.rotation.set(rand(0, 1), rand(0, 3), rand(0, 1));
            this.scene.add(c);
          }
        }
        continue;
      }
      if (b.flash > 0 || b.wob > 0) {
        b.flash -= dt;
        b.wob = Math.max(0, b.wob - dt);
        const hurt = 1 - b.hp / b.maxHp;
        b.side.color.copy(b.base).multiplyScalar(1 - hurt * 0.45);
        if (b.flash > 0) b.side.color.lerp(new THREE.Color('#ffffff'), 0.6);
        b.mesh.position.x = b.x + Math.sin(this.time * 60) * b.wob * 0.4;
        b.mesh.rotation.z = Math.sin(this.time * 45) * b.wob * 0.03;
      }
    }
  }

  private updateProps(dt: number) {
    for (const p of this.props) {
      if (!p.alive || !p.car) continue;
      const dx = p.tx - p.x, dz = p.tz - p.z;
      const d = Math.hypot(dx, dz);
      // cars panic and speed up when the monster is close
      const scared = Math.hypot(p.x - this.mx, p.z - this.mz) < 40 ? 1.8 : 1;
      if (d < 0.5) { this.pickCarTarget(p); continue; }
      const st = Math.min(d, p.speed * scared * dt);
      p.x += (dx / d) * st;
      p.z += (dz / d) * st;
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  private updateArmy(dt: number) {
    const S = this.shownScale;
    const tgt = new THREE.Vector3(this.mx, this.my + this.height * 0.55, this.mz);
    const dmgMul = 1 + (this.alert - 1) * 0.18 + (this.city.id === 'neon' ? 0.2 : 0);
    // tanks follow the roads toward the monster and shoot when close
    for (const t of this.tanks) {
      if (!t.alive) continue;
      const dist = Math.hypot(this.mx - t.x, this.mz - t.z);
      const range = 34 + S * 6;
      if (dist > range) {
        const dx = t.tx - t.x, dz = t.tz - t.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) {
          // pick the neighbouring crossing that gets closest to the monster
          let best: [number, number] = [t.tx, t.tz], bd = Infinity;
          for (const [ox, oz] of [[BLOCK, 0], [-BLOCK, 0], [0, BLOCK], [0, -BLOCK]]) {
            const nx = t.tx + ox, nz = t.tz + oz;
            if (Math.abs(nx) > HALF + 1 || Math.abs(nz) > HALF + 1) continue;
            const nd = Math.hypot(nx - this.mx, nz - this.mz) + Math.random() * 6;
            if (nd < bd) { bd = nd; best = [nx, nz]; }
          }
          t.tx = best[0]; t.tz = best[1];
        } else {
          const st = Math.min(d, 9 * dt);
          t.x += (dx / d) * st; t.z += (dz / d) * st;
          t.ang = Math.atan2(dx, dz);
        }
      }
      t.tur = Math.atan2(this.mx - t.x, this.mz - t.z) - t.ang;
      t.mesh.position.set(t.x, 0, t.z);
      t.mesh.rotation.y = t.ang;
      t.turret.rotation.y = t.tur;
      t.cd -= dt;
      if (t.cd <= 0 && dist < range + 10 && !this.over) {
        t.cd = rand(2.2, 3.5);
        const from = new THREE.Vector3(t.x, 2.3, t.z);
        const flight = clamp(dist / 45, 0.5, 1.6);
        const v = new THREE.Vector3((tgt.x - from.x) / flight, (tgt.y - from.y) / flight + 0.5 * 20 * flight, (tgt.z - from.z) / flight);
        this.fireShot('shell', from, v, 3 * dmgMul);
        play('shoot');
        this.fire.spawn({ x: from.x + Math.sin(t.ang + t.tur) * 3, y: 2.3, z: from.z + Math.cos(t.ang + t.tur) * 3, size: 1, life: 0.2, color: '#fff0a0' });
      }
    }
    // helicopters circle and fire missiles
    for (const h of this.helis) {
      if (!h.alive) continue;
      if (h.dead) {
        h.fallV += 25 * dt;
        h.y -= h.fallV * dt;
        h.mesh.rotation.y += dt * 9;
        h.mesh.position.set(h.x, h.y, h.z);
        if (Math.random() < 0.6) this.dust.spawn({ x: h.x, y: h.y, z: h.z, size: 1.2, life: 1, color: '#333' });
        if (h.y <= 0.5) {
          h.alive = false;
          this.scene.remove(h.mesh);
          this.explode(h.x, 0.5, h.z, 2.2);
          play('boom');
          // crashes into whatever is below
          for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(h.x, h.z, b) < 3) this.hitBuilding(b, 120, h.x, h.z);
        }
        continue;
      }
      h.orbit += h.dir * dt * 0.35;
      const want = { x: this.mx + Math.cos(h.orbit) * (h.rad + S * 4), z: this.mz + Math.sin(h.orbit) * (h.rad + S * 4) };
      const wy = clamp(this.height * 0.8, 9, 40);
      h.x += (want.x - h.x) * Math.min(1, dt * 0.8);
      h.z += (want.z - h.z) * Math.min(1, dt * 0.8);
      h.y += (wy - h.y) * Math.min(1, dt);
      h.mesh.position.set(h.x, h.y + Math.sin(this.time * 2 + h.orbit) * 0.5, h.z);
      h.mesh.rotation.y = Math.atan2(this.mx - h.x, this.mz - h.z);
      h.mesh.rotation.x = 0.15;
      h.rotor.rotation.y += dt * 30;
      h.cd -= dt;
      if (h.cd <= 0 && !this.over && Math.hypot(this.mx - h.x, this.mz - h.z) < 80) {
        h.cd = rand(2.8, 4.2);
        const from = new THREE.Vector3(h.x, h.y - 0.8, h.z);
        const v = tgt.clone().sub(from).normalize().multiplyScalar(34);
        this.fireShot('missile', from, v, 4 * dmgMul);
        play('missile');
      }
    }
    // jets swoop over and drop bombs
    for (const j of this.jets) {
      if (!j.alive) continue;
      j.x += j.vx * dt;
      j.z += j.vz * dt;
      j.mesh.position.set(j.x, j.y, j.z);
      const d = Math.hypot(j.x - this.mx, j.z - this.mz);
      if (j.bombs > 0 && d < 30 && Math.random() < dt * 12) {
        j.bombs--;
        this.fireShot('bomb', new THREE.Vector3(j.x, j.y - 1, j.z), new THREE.Vector3(j.vx * 0.3, -2, j.vz * 0.3), 6 * dmgMul);
      }
      if (d > 260) { j.alive = false; this.scene.remove(j.mesh); }
    }
    this.tanks = this.tanks.filter((t) => t.alive);
    this.helis = this.helis.filter((h) => h.alive);
    this.jets = this.jets.filter((j) => j.alive);
  }

  private updateShots(dt: number) {
    const S = this.shownScale;
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.life -= dt;
      if (s.kind !== 'missile') s.v.y -= 20 * dt;
      else {
        // missiles turn a little toward the monster
        const want = new THREE.Vector3(this.mx, this.my + this.height * 0.55, this.mz).sub(s.p).normalize().multiplyScalar(34);
        s.v.lerp(want, Math.min(1, dt * 0.9));
        if (Math.random() < 0.7) this.dust.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, size: 0.5, life: 0.7, color: '#ddd' });
      }
      s.p.addScaledVector(s.v, dt);
      s.mesh.position.copy(s.p);
      if (s.kind === 'missile') s.mesh.lookAt(s.p.clone().add(s.v));
      // did it hit the monster?
      const dx = s.p.x - this.mx, dz = s.p.z - this.mz;
      const inBody = Math.hypot(dx, dz) < this.radius * 1.3 && s.p.y > this.my && s.p.y < this.my + this.height * 1.05;
      let hitGround = s.p.y <= 0.2;
      // or a building in the way (the army hits its own city — points for you!)
      let hitB: Building | null = null;
      if (!inBody && !hitGround) {
        for (const b of this.buildings) {
          if (b.alive && b.fall < 0 && s.p.y < b.h && boxDist(s.p.x, s.p.z, b) < 0.3) { hitB = b; break; }
        }
      }
      if (inBody || hitGround || hitB || s.life <= 0) {
        s.alive = false;
        this.scene.remove(s.mesh);
        const big = s.kind === 'bomb';
        this.explode(s.p.x, Math.max(0.3, s.p.y), s.p.z, big ? 2 : 0.9);
        if (inBody) {
          this.hurt(s.dmg);
        } else if (big && Math.hypot(dx, dz) < this.radius + 6 && this.my < 3) {
          this.hurt(s.dmg * 0.7);
        }
        if (hitB) this.hitBuilding(hitB, big ? 60 : 15, s.p.x, s.p.z);
        if (big || hitGround) {
          play('boom');
          for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(s.p.x, s.p.z, b) < (big ? 5 : 1.5)) this.hitBuilding(b, big ? 50 : 8, s.p.x, s.p.z);
        } else play('punch');
        hitGround = false;
      }
    }
    this.shots = this.shots.filter((s) => s.alive);
    void S;
  }

  private updateBoss(dt: number) {
    const b = this.boss;
    if (!b) return;
    if (b.state === 'dead') {
      b.deadT += dt;
      if (b.deadT < 2.5 && Math.random() < 0.4) {
        this.explode(b.x + rand(-5, 5), rand(5, 25), b.z + rand(-5, 5), 2);
        play('boom');
      }
      b.mesh.rotation.x = Math.min(1.5, b.deadT * b.deadT * 0.25);
      b.mesh.position.y = -Math.max(0, b.deadT - 2) * 6;
      if (b.deadT > 2.4 && b.deadT - dt <= 2.4) {
        this.shake = 2.5;
        play('slam');
        this.rings.spawn(b.x, b.z, 40, '#ffb050', 1);
      }
      if (b.deadT > 5 && b.mesh.parent) this.scene.remove(b.mesh);
      return;
    }
    const dx = this.mx - b.x, dz = this.mz - b.z;
    const dist = Math.hypot(dx, dz);
    b.ang = Math.atan2(dx, dz);
    b.flash -= dt;
    b.cd -= dt;
    b.t += dt;
    const near = dist < 12 + this.radius;
    if (b.state === 'walk') {
      if (!near) {
        b.x += (dx / dist) * 7 * dt;
        b.z += (dz / dist) * 7 * dt;
        b.walk += dt * 3;
        // it tramples whatever is in its way too
        for (const bd of this.buildings) if (bd.alive && bd.fall < 0 && boxDist(b.x, b.z, bd) < 3.5) this.hitBuilding(bd, 200 * dt, b.x, b.z);
        if (Math.floor(b.walk / Math.PI) !== Math.floor((b.walk - dt * 3) / Math.PI)) { this.shake = Math.max(this.shake, 0.3); play('stomp'); }
      }
      if (b.cd <= 0) {
        if (near) { b.state = 'punch'; b.t = 0; play('warn'); }
        else if (dist < 110) { b.state = 'aim'; b.t = 0; b.aim.set(this.mx, this.height * 0.5, this.mz); play('warn'); }
      }
    } else if (b.state === 'aim') {
      // a thin red line shows where the laser will hit, so you can dodge
      b.aim.lerp(new THREE.Vector3(this.mx, this.height * 0.5, this.mz), Math.min(1, dt * 2.5));
      if (b.t > 1.3) { b.state = 'fire'; b.t = 0; play('laser'); }
    } else if (b.state === 'fire') {
      if (Math.hypot(b.aim.x - this.mx, b.aim.z - this.mz) < this.radius + 2.5) this.hurt(14 * dt * 2.2);
      for (const bd of this.buildings) if (bd.alive && bd.fall < 0 && boxDist(b.aim.x, b.aim.z, bd) < 3) this.hitBuilding(bd, 150 * dt, b.aim.x, b.aim.z);
      if (Math.random() < 0.6) this.fire.spawn({ x: b.aim.x + rand(-1, 1), y: rand(0.5, 3), z: b.aim.z + rand(-1, 1), vy: 6, size: 1.4, life: 0.5, color: '#ff4050' });
      if (b.t > 0.8) { b.state = 'walk'; b.cd = rand(3, 5); }
    } else if (b.state === 'punch') {
      if (b.t > 0.55 && b.t - dt <= 0.55) {
        play('punch');
        this.shake = Math.max(this.shake, 0.6);
        if (dist < 15 + this.radius) {
          this.hurt(12);
          // knocked back
          this.mx += (dx / dist) * 6;
          this.mz += (dz / dist) * 6;
        }
      }
      if (b.t > 1) { b.state = 'walk'; b.cd = rand(1.5, 2.5); }
    }
    b.mesh.position.set(b.x, 0, b.z);
    b.mesh.rotation.y = b.ang;
    const sw = Math.sin(b.walk) * 0.5;
    b.legL.rotation.x = sw;
    b.legR.rotation.x = -sw;
    const punch = b.state === 'punch' ? Math.sin(Math.min(1, b.t / 0.8) * Math.PI) : 0;
    b.armL.rotation.x = -sw * 0.6;
    b.armR.rotation.x = sw * 0.6 - punch * 1.8;
    (b.eye.material as THREE.MeshBasicMaterial).color.set(b.state === 'aim' || b.state === 'fire' ? (Math.sin(this.time * 30) > 0 ? '#ffffff' : '#ff3040') : '#ff3040');
    b.mesh.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && 'emissive' in m) m.emissive.setRGB(b.flash > 0 ? 0.8 : 0, b.flash > 0 ? 0.8 : 0, b.flash > 0 ? 0.8 : 0);
    });
    // the laser beam from its eye
    const eyePos = new THREE.Vector3(b.x + Math.sin(b.ang) * 2.5, 25.8, b.z + Math.cos(b.ang) * 2.5);
    if (b.state === 'aim' || b.state === 'fire') {
      const end = b.state === 'fire' ? new THREE.Vector3(b.aim.x, 0, b.aim.z) : b.aim;
      const len = eyePos.distanceTo(end);
      b.beam.visible = true;
      b.beam.position.copy(eyePos);
      b.beam.lookAt(end);
      const w = b.state === 'fire' ? 1.3 + Math.random() * 0.4 : 0.12;
      b.beam.scale.set(w, w, len);
      (b.beam.material as THREE.MeshBasicMaterial).opacity = b.state === 'fire' ? 0.9 : 0.5;
    } else b.beam.visible = false;
  }

  private updateFood(dt: number) {
    for (const f of this.foods) {
      if (!f.alive) continue;
      f.t += dt;
      f.mesh.position.y = 2 + Math.sin(f.t * 3) * 0.5;
      f.mesh.rotation.y += dt * 2;
      if (Math.hypot(f.x - this.mx, f.z - this.mz) < this.radius + 2.5) {
        f.alive = false;
        this.scene.remove(f.mesh);
        const heal = Math.round(this.maxHp * 0.25);
        this.hp = Math.min(this.maxHp, this.hp + heal);
        play('eat');
        this.ev({ k: 'pop', x: f.x, y: 4, z: f.z, text: `🍩 +${heal} HP`, color: '#7aff8a' });
      } else if (f.t > 25) {
        f.alive = false;
        this.scene.remove(f.mesh);
      }
    }
    this.foods = this.foods.filter((f) => f.alive);
  }

  private updateCamera(dt: number, inp: Input) {
    this.camYaw += inp.turn * dt * 2.2;
    const S = this.shownScale;
    const H = 8 * S;
    const D = 22 + H * 1.5 + (this.slamT >= 0 ? 10 : 0);
    const pitch = 0.52 + this.level * 0.04;
    // look a little past the monster so it does not block the view as it grows
    const ahead = H * 0.45;
    const tx = this.mx - Math.sin(this.camYaw) * ahead, ty = H * 0.55 + this.my * 0.5, tz = this.mz - Math.cos(this.camYaw) * ahead;
    const cx = tx + Math.sin(this.camYaw) * Math.cos(pitch) * D;
    const cy = ty + Math.sin(pitch) * D;
    const cz = tz + Math.cos(this.camYaw) * Math.cos(pitch) * D;
    this.shake *= Math.exp(-dt * 6);
    const k = Math.min(this.shake, 2.5);
    this.camera.position.set(cx + rand(-1, 1) * k, cy + rand(-1, 1) * k, cz + rand(-1, 1) * k);
    this.camera.lookAt(tx, ty, tz);
    // keep the shadow box around the monster
    this.sun.position.set(tx + 60, 120, tz + 40);
    this.sun.target.position.set(tx, 0, tz);
    this.fill.position.copy(this.camera.position);
    this.fill.target.position.set(this.mx, H * 0.5, this.mz);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /** Where a 3D point lands on screen, in pixels (or null if behind the camera). */
  project(x: number, y: number, z: number, w: number, h: number) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.InstancedMesh).isInstancedMesh) {
        m.geometry?.dispose();
        const mt = m.material;
        if (Array.isArray(mt)) mt.forEach((x) => x.dispose());
        else mt?.dispose();
      }
    });
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
  }
}
