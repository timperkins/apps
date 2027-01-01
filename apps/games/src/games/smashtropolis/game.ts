// The world of Smashtropolis: the city, up to 6 players (monsters or army vehicles), the AI army and the boss.
// index.ts owns the menus, HUD, controls and network links and calls `update` once per frame.
//
// Multiplayer: the host's World is the real one. It runs everything and, about 15 times a second, `takeSnap()`
// packs the positions of everything plus a list of effects (crashes, booms, sounds) for the friends.
// A friend's World is a "mirror": it builds the same city from the same seed, then only moves things to where
// the host says and replays the effects, so it looks the same.
import * as THREE from 'three';
import { buildMonster, MONSTERS, type MonsterDef, type MonsterModel } from './monsters';
import { buildVehicle, VEHICLES, type VehicleDef, type VehicleModel } from './vehicles';
import { Bolts, Debris, Puffs, Rings } from './fx';
import { play, type Sound } from './audio';
import { TITANS, TITAN_H, TITAN_R, TITAN_STATES, TitanBrain, TitanModel, type TitanData, type TitanKind } from './titan';
import { gameEvent, modOn, perk, type Card } from '../../hub/mods/state';

/** Advanced mode's power cards: one every time your monster grows, and one for beating the Titan. */
export const CARDS: Card[] = [
  { id: 'fist', icon: '👊', name: 'Bigger fists', note: 'All your hits are 20% stronger.' },
  { id: 'arm', icon: '🏈', name: 'Throwing arm', note: 'Things you throw hit 35% harder and blast wider.' },
  { id: 'skin', icon: '🛡️', name: 'Thick skin', note: 'Take 12% less damage.', max: 4 },
  { id: 'feet', icon: '👟', name: 'Fast feet', note: 'Run 10% faster.', max: 4 },
  { id: 'rage', icon: '🔥', name: 'Bad temper', note: 'Your special fills up 25% faster.' },
  { id: 'snack', icon: '🍩', name: 'Snack attack', note: 'Every tank and helicopter you beat heals you.', max: 3 },
];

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
  goal: number; // fraction of the city's buildings to flatten (rebuilt ones count again)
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

// ---------- players ----------
export type Team = 'monster' | 'army';
export type RoleId = string;
export interface Slot { id: number; name: string; role: RoleId; bot: boolean }
export const MAX_PLAYERS = 6;
export const PLAYER_COLORS = ['#ffe066', '#ff6a9a', '#6ad8ff', '#8aff6a', '#c08aff', '#ffa04a'];
export const ROLE_IDS: RoleId[] = [...MONSTERS.map((m) => m.id), ...VEHICLES.map((v) => v.id)];
export const teamOf = (role: RoleId): Team => (VEHICLES.some((v) => v.id === role) ? 'army' : 'monster');
export const roleName = (role: RoleId) => MONSTERS.find((m) => m.id === role)?.name ?? VEHICLES.find((v) => v.id === role)?.name ?? role;

/** Monsters have this many times the health they had in the one-player game. */
export const MONSTER_HP = 3;
/** Seconds before a knocked-out player is back. */
export const RESPAWN = 10;
/** With army players in the game, they win if the city is still standing after this many seconds. */
export const TIME_LIMIT = 7 * 60;

/** What a player wants to do this frame. mx/mz is a direction on the ground in world space (length up to 1). */
export interface Input { mx: number; mz: number; punch: boolean; stomp: boolean; special: boolean; /** Pick something up, or throw it (Advanced mode). */ grab?: boolean }
const NO_INPUT: Input = { mx: 0, mz: 0, punch: false, stomp: false, special: false };

export type WorldEvent =
  | { k: 'pop'; x: number; y: number; z: number; text: string; color: string; big?: boolean; who?: number }
  | { k: 'banner'; text: string; color: string; who?: number }
  | { k: 'grow'; level: number; who?: number }
  | { k: 'alert'; level: number; who?: number }
  | { k: 'card'; title: string; who?: number }
  | { k: 'end'; winner: Team; who?: number };

/** What the host sends a friend about 15 times a second. */
export interface Snap {
  g: number[]; // time, smashed, alert, over, winner (0 none, 1 monsters, 2 army)
  u: number[][];
  a: number[][];
  h: number[][];
  j: number[][];
  s: number[][];
  f: number[][];
  c: number[][];
  b: number[] | null;
  /** Advanced mode: the Titan, and things being carried or thrown. */
  ti?: number[];
  th?: number[][];
  fx: unknown[][];
}

// ---------- city layout ----------
const BLOCK = 30;
const ROAD = 8;
const GRID = 7;
const HALF = (GRID * BLOCK) / 2; // 105
const ROADS: number[] = Array.from({ length: GRID + 1 }, (_, k) => -HALF + k * BLOCK);
const LIMIT = HALF + 18;
const SCALES = [1, 1.45, 2, 2.7, 3.5];
export const GROW_AT = [0, 1800, 5500, 13000, 26000];
const ALERT_AT = [0, 0.06, 0.18, 0.32, 0.46];
const HELI_Y = 24;
const JET_Y = 62;
const BOSS_STATES = ['walk', 'aim', 'fire', 'punch', 'dead'] as const;

interface Building {
  x: number; z: number; w: number; d: number; h: number;
  hp: number; maxHp: number; pts: number;
  mesh: THREE.Mesh; side: THREE.MeshStandardMaterial; base: THREE.Color;
  alive: boolean; fall: number; tiltX: number; tiltZ: number; flash: number; wob: number;
  house: boolean; rubble: THREE.Object3D[]; downT: number; rise: number;
}
interface Prop { x: number; z: number; hx: number; hz: number; mesh: THREE.Object3D; alive: boolean; car: boolean; tx: number; tz: number; speed: number; back: number }
interface Tank { id: number; x: number; z: number; tx: number; tz: number; ang: number; tur: number; cd: number; mesh: THREE.Group; turret: THREE.Object3D; alive: boolean }
interface Heli { id: number; x: number; z: number; y: number; orbit: number; dir: number; rad: number; cd: number; mesh: THREE.Group; rotor: THREE.Object3D; alive: boolean; fallV: number; dead: boolean; ry: number }
interface Jet { id: number; x: number; z: number; y: number; vx: number; vz: number; bombs: number; mesh: THREE.Group; alive: boolean }
interface Shot { id: number; kind: 'shell' | 'missile' | 'bomb'; p: THREE.Vector3; v: THREE.Vector3; mesh: THREE.Mesh; alive: boolean; dmg: number; life: number; by: Unit | null; target: Unit | null }
const THROW_KINDS = ['heli', 'tank', 'car', 'tree', 'building'] as const;
/** Something a monster is carrying (`by.held` is this) or has thrown. `src` is the car, tree or building it was. */
interface Thrown {
  id: number; kind: typeof THROW_KINDS[number]; src: number; mesh: THREE.Object3D; by: Unit | null; held: boolean;
  p: THREE.Vector3; v: THREE.Vector3; spin: number; size: number; half: number; dmg: number; pierce: number; hits: Set<Building>; life: number; alive: boolean;
}
/** Seconds of ULTRA FORM for beating the Titan. */
export const ULTRA_TIME = 30;
interface Food { id: number; x: number; z: number; mesh: THREE.Object3D; alive: boolean; t: number }
interface Boss {
  x: number; z: number; ang: number; hp: number; max: number; mesh: THREE.Group;
  armL: THREE.Object3D; armR: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; eye: THREE.Mesh;
  state: typeof BOSS_STATES[number]; t: number; cd: number; walk: number; flash: number;
  aim: THREE.Vector3; beam: THREE.Mesh; deadT: number;
}

// Random numbers: the city is built from a seed so the host and friends get the same one.
let rnd: () => number = Math.random;
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rand(a: number, b: number) { return a + rnd() * (b - a); }
function pick<T>(a: T[]): T { return a[Math.floor(rnd() * a.length)]; }
function clamp(v: number, a: number, b: number) { return v < a ? a : v > b ? b : v; }
const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;
function angDiff(a: number, b: number) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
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

function nameTag(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.font = 'bold 34px ui-rounded, system-ui, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 28);
  g.fillStyle = 'rgba(10,8,24,.7)';
  g.beginPath();
  g.roundRect((256 - w) / 2, 8, w, 48, 18);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 33, 230);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(8, 2, 1);
  s.renderOrder = 10;
  return s;
}

/** One player: a monster or an army vehicle, played by a person or a bot. */
export class Unit {
  id: number; name: string; bot: boolean; role: RoleId; team: Team; color: string;
  mdef: MonsterDef | null; vdef: VehicleDef | null;
  mm: MonsterModel | null = null; vm: VehicleModel | null = null;
  root!: THREE.Group;
  tag: THREE.Sprite | null = null;
  x = 0; y = 0; z = 0; face = 0;
  level = 0; scale = 1; shownScale = 1;
  hp: number; maxHp: number;
  rage = 0; score = 0; xp = 0; combo = 0; comboT = 0;
  walk = 0; moving = 0; px = 0; pz = 0;
  punchT = 0; punchCd = 0; punchArm = 0; stompT = 0; stompCd = 0;
  fireT = 0; slamT = -1; hurtT = 0; roarT = 0; safeT = 0;
  rageLock = 0; boostT = 0; volley = 0; volleyT = 0; tur = 0; bank = 0;
  downT = 0; downAnim = 0;
  kos = 0; outs = 0;
  held: Thrown | null = null; ultra = 0; auraT = 0;
  kills = { tanks: 0, helis: 0, buildings: 0, players: 0 };
  // bots
  botT = 0; punchWait = 0; goal: { x: number; z: number; b: Building | null } | null = null;
  // mirror smoothing
  tx = 0; ty = 0; tz = 0; tface = 0;

  constructor(s: Slot) {
    this.id = s.id; this.name = s.name; this.bot = s.bot; this.role = s.role;
    this.team = teamOf(s.role);
    this.color = PLAYER_COLORS[s.id % PLAYER_COLORS.length];
    this.mdef = MONSTERS.find((m) => m.id === s.role) ?? null;
    this.vdef = VEHICLES.find((v) => v.id === s.role) ?? null;
    if (!this.mdef && !this.vdef) { this.mdef = MONSTERS[0]; this.team = 'monster'; this.role = MONSTERS[0].id; }
    this.hp = this.maxHp = this.mdef ? this.mdef.hp * MONSTER_HP : this.vdef!.hp;
  }
  get monster() { return this.team === 'monster'; }
  get up() { return this.downT <= 0; }
  get height() { return this.monster ? 8 * this.shownScale : 3; }
  get radius() { return this.monster ? 1.9 * this.shownScale : 2.6; }
}

export interface WorldOpts {
  city: CityDef;
  seed: number;
  slots: Slot[];
  meId: number;
  mirror: boolean;
  /** True when friends are watching this (host) world. */
  share: boolean;
  /** Advanced mode: grab and throw, and the Titan. */
  titans: boolean;
  lowPower: boolean;
}

export class World {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(55, 1, 0.5, 900);
  events: WorldEvent[] = [];
  city: CityDef;
  mirror: boolean;
  /** Collect effects for friends (only a host with friends does). */
  netOn: boolean;
  meId: number;
  units: Unit[] = [];

  over = false; winner: Team | null = null; time = 0;
  smashed = 0; total = 0; target = 0; alert = 1;
  hasArmy: boolean;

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
  readonly titans: boolean;
  titan: TitanData | null = null;
  readonly titanKind: TitanKind;
  private titanModel: TitanModel | null = null;
  private brain: TitanBrain | null = null;
  private thrown: Thrown[] = [];
  private jetT = 8;
  private spawnT = 3;
  private nextId = 1;
  private dt = 0.016;
  private fx: unknown[][] = [];
  private hitQueue = new Map<number, [number, number]>();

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

  constructor(canvas: HTMLCanvasElement, o: WorldOpts) {
    const city = o.city;
    this.city = city;
    this.mirror = o.mirror;
    this.netOn = !o.mirror && o.share;
    this.meId = o.meId;
    this.titans = o.titans;
    this.titanKind = TITANS[city.id] ?? TITANS.bay;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.5 : 2));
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
    sun.shadow.mapSize.set(o.lowPower ? 1024 : 2048, o.lowPower ? 1024 : 2048);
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
    rnd = seeded(o.seed);
    this.buildCity();
    rnd = Math.random;
    for (const v of Object.values(this.shared)) this.disposables.push(v);
    for (const v of Object.values(this.geos)) this.disposables.push(v);

    this.debris = new Debris(s);
    this.dust = new Puffs(s, 360, false);
    this.fire = new Puffs(s, 520, true);
    this.rings = new Rings(s);
    this.bolts = new Bolts(s);

    // the players: monsters start on the roads at one edge of town, the army at the other
    let mi = 0, ai = 0;
    for (const sl of o.slots) {
      const u = new Unit(sl);
      if (u.mdef) {
        u.mm = buildMonster(u.mdef);
        u.root = u.mm.root;
        u.x = ROADS[Math.min(GRID, mi * 2)];
        u.z = ROADS[GRID] - 6 - (mi % 2) * 8;
        u.face = Math.PI * (mi % 2 ? 1 : 0.75);
        mi++;
      } else {
        u.vm = buildVehicle(u.vdef!, u.color);
        u.root = u.vm.root;
        u.x = ROADS[GRID - Math.min(GRID, ai * 2)];
        u.z = ROADS[0] + 4;
        u.face = 0;
        u.y = u.role === 'heli' ? HELI_Y : u.role === 'jet' ? JET_Y : 0;
        ai++;
      }
      u.tx = u.px = u.x; u.tz = u.pz = u.z; u.ty = u.y; u.tface = u.face;
      s.add(u.root);
      if (u.id !== this.meId) {
        u.tag = nameTag(u.name, u.color);
        s.add(u.tag);
      }
      this.units.push(u);
    }
    const mine = this.me;
    if (mine?.monster && !this.mirror && modOn('giant')) { mine.level = 3; mine.scale = SCALES[3]; mine.xp = GROW_AT[3]; mine.maxHp = mine.hp = Math.round(mine.mdef!.hp * MONSTER_HP * 1.75); }
    this.hasArmy = this.units.some((u) => !u.monster);
    // more monsters smash faster, so they need to smash more
    this.target = Math.round(this.total * this.city.goal * (1 + 0.75 * (this.units.filter((u) => u.monster).length - 1)));
    const me = this.me;
    if (me) {
      this.camYaw = me.face + Math.PI;
      if (me.monster) me.roarT = 1.2;
    }
    play('roar');
  }

  get me(): Unit | undefined { return this.units.find((u) => u.id === this.meId); }
  get destroyedFrac() { return this.total ? Math.min(1, this.smashed / this.total) : 0; }
  get timeLeft() { return this.hasArmy ? Math.max(0, TIME_LIMIT - this.time) : Infinity; }

  /** Turns a stick or WASD direction (relative to this screen's camera) into a direction in the world. */
  toWorld(mx: number, mz: number) {
    const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw);
    let vx = -fz * mx + fx * mz;
    let vz = fx * mx + fz * mz;
    const len = Math.hypot(vx, vz);
    if (len > 1) { vx /= len; vz /= len; }
    return { x: vx, z: vz };
  }

  private addStars() {
    const n = 500;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.15 + Math.random() * 1.15, r = 600;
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
        const r = rnd();
        if (outer && r < 0.18) {
          // a little park
          for (let i = 0; i < 8; i++) this.addTree(cx + rand(-inner, inner), cz + rand(-inner, inner));
          continue;
        }
        if (outer && r < 0.62) {
          // houses
          for (const ox of [-5, 5]) for (const oz of [-5, 5]) {
            if (rnd() < 0.85) this.addBuilding(cx + ox + rand(-1, 1), cz + oz + rand(-1, 1), rand(5, 6.5), rand(5, 6.5), rand(3, 4), true);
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
          const alongX = rnd() < 0.5;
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
      const a = rnd() * Math.PI * 2, rr = rand(HALF + 12, HALF + 60);
      this.addTree(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    // cars driving about
    for (let i = 0; i < 26; i++) this.addCar();
    this.total = this.buildings.length;
    this.target = Math.round(this.total * this.city.goal);
  }

  private addBuilding(x: number, z: number, w: number, d: number, h: number, house: boolean) {
    const geo = new THREE.BoxGeometry(w, h, d);
    // stretch the window texture so windows stay the same size on every building
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const T = 16;
    for (let f = 0; f < 6; f++) {
      const across = f < 2 ? d : w;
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
    } else if (rnd() < 0.35) {
      const top = new THREE.Mesh(this.rubbleGeo, this.roofMat);
      top.scale.set(rand(2, 4), rand(1.5, 3), rand(2, 4));
      top.position.set(rand(-w / 5, w / 5), h / 2 + top.scale.y / 2, rand(-d / 5, d / 5));
      top.castShadow = true;
      mesh.add(top);
      if (this.city.night && rnd() < 0.6) {
        const nm = new THREE.MeshBasicMaterial({ color: pick(['#ff3ad0', '#3af0ff', '#ffe03a', '#7aff5a']) });
        this.disposables.push(nm);
        const neon = new THREE.Mesh(this.rubbleGeo, nm);
        neon.scale.set(w + 0.2, 0.5, d + 0.2);
        neon.position.y = h / 2 - 1.2;
        mesh.add(neon);
      }
    }
    this.scene.add(mesh);
    this.disposables.push(geo, side);
    const hp = h * (w + d) * 0.45;
    this.buildings.push({
      x, z, w, d, h, hp, maxHp: hp, pts: Math.round(hp * 3 / 10) * 10, mesh, side, base: new THREE.Color(color),
      alive: true, fall: -1, tiltX: 0, tiltZ: 0, flash: 0, wob: 0, house, rubble: [], downT: 0, rise: 1,
    });
  }

  private addTree(x: number, z: number) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.geos.trunk, this.shared.trunk));
    g.add(new THREE.Mesh(rnd() < 0.5 ? this.geos.cone : this.geos.ball, this.shared.leaf));
    g.position.set(x, 0, z);
    const sc = rand(0.8, 1.3);
    g.scale.setScalar(sc);
    g.children[1].castShadow = true;
    this.scene.add(g);
    this.props.push({ x, z, hx: x, hz: z, mesh: g, alive: true, car: false, tx: 0, tz: 0, speed: 0, back: 0 });
  }

  private addCar() {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: pick(['#e83a3a', '#3a7ae8', '#f0d040', '#f0f0f0', '#40c070', '#ff8a2a']), flatShading: true, metalness: 0.3, roughness: 0.4 });
    this.disposables.push(m);
    g.add(new THREE.Mesh(this.geos.car, m));
    g.add(new THREE.Mesh(this.geos.carTop, this.shared.glass));
    g.children[0].castShadow = true;
    const vertical = rnd() < 0.5;
    const r = pick(ROADS) + (rnd() < 0.5 ? -1.8 : 1.8);
    const along = pick(ROADS);
    const x = vertical ? r : along, z = vertical ? along : r;
    g.position.set(x, 0, z);
    this.scene.add(g);
    const p: Prop = { x, z, hx: x, hz: z, mesh: g, alive: true, car: true, tx: x, tz: z, speed: rand(7, 12), back: 0 };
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
  private emit(e: WorldEvent) {
    this.events.push(e);
    if (this.netOn) this.fx.push(['e', e]);
  }
  /** A sound for everyone, or only for one player's screen. */
  private snd(s: Sound, who = -1) {
    if (who < 0 || who === this.meId) play(s);
    if (this.netOn) this.fx.push(['s', s, who]);
  }
  /** Shakes the camera of anyone close to (x, z). */
  private shakeAt(x: number, z: number, amt: number) {
    const v = this.viewPos();
    const f = clamp(1.15 - Math.hypot(x - v.x, z - v.z) / 140, 0, 1);
    this.shake = Math.max(this.shake, amt * f);
    if (this.netOn) this.fx.push(['k', r1(x), r1(z), r2(amt)]);
  }
  private ring(x: number, z: number, r: number, color: string, dur = 0.5, y = 0.3) {
    this.rings.spawn(x, z, r, color, dur, y);
    if (this.netOn) this.fx.push(['g', r1(x), r1(z), r1(r), color, dur, y]);
  }
  private bolt(a: THREE.Vector3, b: THREE.Vector3) {
    this.bolts.spawn(a, b);
    if (this.netOn) this.fx.push(['b', r1(a.x), r1(a.y), r1(a.z), r1(b.x), r1(b.y), r1(b.z)]);
  }
  private viewPos() {
    const me = this.me;
    return me ? { x: me.x, z: me.z } : { x: 0, z: 0 };
  }
  private monsters() { return this.units.filter((u) => u.monster && u.up); }
  private nearestMonster(x: number, z: number, max = Infinity): Unit | null {
    let best: Unit | null = null, bd = max;
    for (const u of this.units) {
      if (!u.monster || !u.up) continue;
      const d = Math.hypot(u.x - x, u.z - z);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }

  private addScore(u: Unit | null, base: number, x: number, y: number, z: number, label = '') {
    if (!u) return;
    if (!u.monster) {
      u.score += base;
      this.emit({ k: 'pop', x, y, z, text: `${label}+${base}`, color: '#9ff4ff', who: u.id });
      return;
    }
    u.combo++;
    u.comboT = 2.5;
    const mult = Math.min(10, 1 + Math.floor(u.combo / 4));
    const pts = base * mult;
    u.score += pts;
    u.xp += base;
    this.emit({ k: 'pop', x, y, z, text: `${label}+${pts}${mult > 1 ? ` ×${mult}` : ''}`, color: mult >= 5 ? '#ff6a4a' : mult > 1 ? '#ffd23a' : '#fff', big: base >= 500, who: u.id });
    while (u.level < SCALES.length - 1 && u.xp >= GROW_AT[u.level + 1]) {
      u.level++;
      u.scale = SCALES[u.level];
      const old = u.maxHp;
      u.maxHp = Math.round(u.mdef!.hp * MONSTER_HP * (1 + u.level * 0.25));
      u.hp = Math.min(u.maxHp, u.hp + (u.maxHp - old) + u.maxHp * 0.35);
      u.roarT = 1.4;
      this.shakeAt(u.x, u.z, 1.2);
      this.snd('grow', u.id);
      this.snd('roar');
      this.emit({ k: 'grow', level: u.level + 1, who: u.id });
      if (this.titans && u.id === this.meId) this.emit({ k: 'card', title: 'You grew!', who: u.id });
      this.ring(u.x, u.z, 30 * u.scale, '#ffe066', 0.9);
    }
  }

  /** Rage fills from smashing, but not for a few seconds after a special (so specials can't chain forever). */
  private addRage(u: Unit | null, v: number) { if (u && u.rageLock <= 0) u.rage = Math.min(100, u.rage + v * (u.id === this.meId ? 1 + 0.25 * perk('rage') : 1)); }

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
    if (this.netOn) this.fx.push(['x', r1(x), r1(y), r1(z), r1(size)]);
  }

  // ---------- damage ----------
  private hitBuilding(b: Building, dmg: number, fx: number, fz: number, by: Unit | null) {
    if (!b.alive || b.fall >= 0) return;
    b.hp -= dmg;
    this.hitFx(b, dmg, fx, fz);
    if (this.netOn) this.hitQueue.set(this.buildings.indexOf(b), [r1(fx), r1(fz)]);
    if (b.hp <= 0) this.collapse(b, by);
  }

  private hitFx(b: Building, dmg: number, fx: number, fz: number) {
    b.flash = 0.12;
    b.wob = 0.35;
    // a few chips fly off where it was hit
    const n = Math.min(6, 2 + Math.floor(dmg / 30));
    for (let i = 0; i < n; i++) {
      const px = clamp(fx, b.x - b.w / 2, b.x + b.w / 2), pz = clamp(fz, b.z - b.d / 2, b.z + b.d / 2);
      const py = rand(1, Math.min(b.h, 12));
      this.debris.spawn({ x: px, y: py, z: pz, vx: (px - b.x) * rand(0.5, 1.2) + rand(-4, 4), vy: rand(4, 12), vz: (pz - b.z) * rand(0.5, 1.2) + rand(-4, 4), size: rand(0.4, 1.1), color: b.base, life: rand(1.5, 2.5) });
    }
    this.dust.spawn({ x: clamp(fx, b.x - b.w / 2, b.x + b.w / 2), y: rand(1, Math.min(b.h, 6)), z: clamp(fz, b.z - b.d / 2, b.z + b.d / 2), size: rand(1.5, 2.5), life: 1.2, vy: 1 });
  }

  private collapse(b: Building, by: Unit | null) {
    const tiltX = rand(-0.25, 0.25), tiltZ = rand(-0.25, 0.25);
    this.collapseFx(b, tiltX, tiltZ);
    if (this.netOn) this.fx.push(['c', this.buildings.indexOf(b), r2(tiltX), r2(tiltZ)]);
    this.smashed++;
    if (by) by.kills.buildings++;
    this.addScore(by?.monster ? by : null, b.pts, b.x, b.h * 0.7, b.z);
    this.addRage(by?.monster ? by : null, b.house ? 3 : 6 + Math.min(10, b.h / 4));
    const hurt = this.units.some((u) => u.monster && u.hp < u.maxHp * 0.4);
    if (Math.random() < 0.13 || (hurt && Math.random() < 0.25)) this.addFood(b.x, b.z);
  }

  private collapseFx(b: Building, tiltX: number, tiltZ: number) {
    b.fall = 0;
    b.tiltX = tiltX;
    b.tiltZ = tiltZ;
    const big = b.h > 20;
    play(big ? 'bigCrash' : b.house ? 'crunch' : 'crash');
    const v = this.viewPos();
    this.shake = Math.max(this.shake, (big ? 0.9 : 0.35) * clamp(1.15 - Math.hypot(b.x - v.x, b.z - v.z) / 140, 0, 1));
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
  }

  /** A flattened building grows back out of its rubble. */
  private rebuild(b: Building) {
    for (const r of b.rubble) this.scene.remove(r);
    b.rubble = [];
    b.alive = true;
    b.fall = -1;
    b.hp = b.maxHp;
    b.flash = 0; b.wob = 0;
    b.rise = 0;
    b.side.color.copy(b.base);
    b.mesh.rotation.set(0, 0, 0);
    b.mesh.position.set(b.x, -b.h / 2, b.z);
    this.scene.add(b.mesh);
    if (this.netOn) this.fx.push(['r', this.buildings.indexOf(b)]);
  }

  private crushProp(p: Prop, by: Unit | null) {
    if (!p.alive) return;
    this.crushFx(p);
    p.back = rand(35, 55);
    if (this.netOn) this.fx.push(['p', this.props.indexOf(p)]);
    if (by?.monster) this.addScore(by, p.car ? 30 : 10, p.x, p.car ? 1 : 2, p.z);
  }

  private crushFx(p: Prop) {
    p.alive = false;
    this.scene.remove(p.mesh);
    play('crunch');
    if (p.car) {
      if (Math.random() < 0.5) this.explode(p.x, 0.5, p.z, 1);
      for (let i = 0; i < 4; i++) this.debris.spawn({ x: p.x, y: 0.8, z: p.z, vx: rand(-6, 6), vy: rand(4, 10), vz: rand(-6, 6), size: rand(0.3, 0.7), color: '#666' });
    } else {
      for (let i = 0; i < 5; i++) this.debris.spawn({ x: p.x, y: rand(1, 4), z: p.z, vx: rand(-5, 5), vy: rand(3, 9), vz: rand(-5, 5), size: rand(0.4, 0.9), color: '#3f8a3a' });
    }
  }

  private propBack(p: Prop) {
    p.alive = true;
    p.x = p.hx; p.z = p.hz;
    p.mesh.position.set(p.x, 0, p.z);
    this.scene.add(p.mesh);
    if (p.car) this.pickCarTarget(p);
    if (this.netOn) this.fx.push(['q', this.props.indexOf(p)]);
  }

  private killTank(t: Tank, by: Unit | null) {
    if (!t.alive) return;
    t.alive = false;
    if (by) by.kills.tanks++;
    this.snack(by);
    this.scene.remove(t.mesh);
    this.explode(t.x, 1, t.z, 2);
    this.snd('boom');
    for (let i = 0; i < 6; i++) this.debris.spawn({ x: t.x, y: 1, z: t.z, vx: rand(-8, 8), vy: rand(6, 16), vz: rand(-8, 8), size: rand(0.5, 1.1), color: '#4a5a32' });
    this.addScore(by, 150, t.x, 2, t.z, '💥');
    this.addRage(by, 5);
  }

  private killHeli(h: Heli, by: Unit | null) {
    if (h.dead) return;
    h.dead = true;
    h.fallV = 0;
    if (by) by.kills.helis++;
    this.snack(by);
    this.explode(h.x, h.y, h.z, 1.5);
    this.snd('boom');
    this.addScore(by, 250, h.x, h.y, h.z, '🚁');
    this.addRage(by, 6);
  }

  private snack(by: Unit | null) {
    if (by?.id !== this.meId) return;
    gameEvent('ko');
    if (perk('snack') && by.up) by.hp = Math.min(by.maxHp, by.hp + by.maxHp * 0.03 * perk('snack'));
  }

  private hitBoss(dmg: number, by: Unit | null) {
    const b = this.boss;
    if (!b || b.state === 'dead') return;
    b.hp -= dmg;
    b.flash = 0.12;
    this.snd('punch');
    for (let i = 0; i < 4; i++) this.fire.spawn({ x: b.x + rand(-2, 2), y: rand(8, 20), z: b.z + rand(-2, 2), vx: rand(-8, 8), vy: rand(2, 8), vz: rand(-8, 8), size: rand(0.4, 0.8), life: 0.4, color: '#ffe080' });
    if (b.hp <= 0) {
      b.state = 'dead';
      b.deadT = 0;
      b.beam.visible = false;
      this.snd('bigCrash');
      this.emit({ k: 'banner', text: 'MEGA MECH DESTROYED!', color: '#7ff6ff' });
      this.addScore(by, 5000, b.x, 20, b.z, '🤖 ');
    }
  }

  /** A monster's hit: damages everything in a circle around (x, z). `reach` is how high it goes (for things that fly). */
  private areaHit(by: Unit, x: number, z: number, r: number, dmg: number, reach: number, falloff = false) {
    for (const b of this.buildings) {
      if (!b.alive || b.fall >= 0) continue;
      const d = boxDist(x, z, b);
      if (d <= r) this.hitBuilding(b, falloff ? dmg * (1 - 0.6 * d / r) : dmg, x, z, by);
    }
    for (const p of this.props) if (p.alive && Math.hypot(p.x - x, p.z - z) < r + 0.8) this.crushProp(p, by);
    for (const t of this.tanks) if (t.alive && Math.hypot(t.x - x, t.z - z) < r + 2) this.killTank(t, by);
    for (const h of this.helis) if (!h.dead && h.y < reach && Math.hypot(h.x - x, h.z - z) < r + 3) this.killHeli(h, by);
    for (const v of this.units) {
      if (v.monster || !v.up) continue;
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < r + (v.role === 'tank' ? 2.5 : 3.5) && v.y < reach) this.hurtVehicle(v, dmg, by);
    }
    if (this.boss && this.boss.state !== 'dead' && Math.hypot(this.boss.x - x, this.boss.z - z) < r + 4) this.hitBoss(dmg * 0.5, by);
    if (this.titanUp && Math.hypot(this.titan!.x - x, this.titan!.z - z) < r + TITAN_R) this.hitTitan(dmg * 0.5, by);
  }

  private hurtMonster(u: Unit, dmg: number, by: Unit | null) {
    if (this.over || !u.up || u.slamT >= 0 || u.safeT > 0 || u.ultra > 0) return;
    if (u.id === this.meId) { if (modOn('god')) return; dmg *= 1 - 0.12 * perk('skin'); }
    u.hp -= dmg;
    u.hurtT = 0.2;
    u.combo = Math.max(0, u.combo - 1);
    this.snd('hurt', u.id);
    if (by && !by.monster) {
      by.score += Math.round(dmg * 5);
      by.rage = Math.min(100, by.rage + dmg * 0.7);
    }
    if (u.hp <= 0) this.knockOut(u, by);
  }

  private hurtVehicle(v: Unit, dmg: number, by: Unit | null) {
    if (this.over || !v.up || v.safeT > 0) return;
    v.hp -= dmg;
    v.hurtT = 0.2;
    this.snd('hurt', v.id);
    if (v.hp <= 0) {
      this.explode(v.x, v.y + 1, v.z, 2.2);
      this.snd('boom');
      this.knockOut(v, by);
    }
  }

  private knockOut(u: Unit, by: Unit | null) {
    u.hp = 0;
    u.downT = RESPAWN;
    u.outs++;
    if (u.held) this.release(u, 4);
    u.fireT = 0; u.slamT = -1; u.volley = 0; u.y = u.monster ? 0 : u.y;
    if (by) {
      by.kos++;
      by.kills.players++;
      this.addScore(by, u.monster ? 1500 : 400, u.x, u.height, u.z, '💫 ');
      this.addRage(by, 15);
    }
    this.snd(u.monster ? 'lose' : 'boom', u.id);
    this.emit({ k: 'banner', text: u.monster ? 'KNOCKED OUT!' : 'BLOWN UP!', color: '#ff8a6a', who: u.id });
    this.emit({ k: 'pop', x: u.x, y: u.height + 2, z: u.z, text: `💫 ${u.name}${by ? ` by ${by.name}` : ''}`, color: u.color, big: true });
  }

  private revive(u: Unit) {
    u.downT = 0;
    u.hp = u.maxHp;
    u.safeT = 2.5;
    u.rage = Math.max(u.rage, 30);
    if (!u.monster) {
      // back at the edge of town, away from the monsters
      const [x, z] = this.edgeCrossing();
      u.x = x; u.z = z;
      u.y = u.role === 'heli' ? HELI_Y : u.role === 'jet' ? JET_Y : 0;
      const m = this.nearestMonster(x, z);
      u.face = m ? Math.atan2(m.x - x, m.z - z) : 0;
    } else u.roarT = 1.2;
    this.snd('roar', u.id);
    this.emit({ k: 'banner', text: 'BACK IN THE FIGHT!', color: '#7aff8a', who: u.id });
  }

  private addFood(x: number, z: number) {
    const id = this.nextId++;
    this.foods.push({ id, x, z, mesh: this.makeFood(x, z), alive: true, t: 0 });
  }
  private makeFood(x: number, z: number) {
    const g = new THREE.Group();
    const d = new THREE.Mesh(this.geos.donut, this.shared.dough);
    const icing = new THREE.Mesh(this.geos.donut, this.shared.donut);
    icing.scale.set(1.02, 1.02, 0.6);
    icing.position.z = 0.25;
    g.add(d, icing);
    g.scale.setScalar(1.4);
    g.position.set(x, 2, z);
    this.scene.add(g);
    return g;
  }

  // ---------- the AI army ----------
  private spawnArmy(dt: number) {
    const f = this.destroyedFrac;
    let a = 1;
    for (let i = 0; i < ALERT_AT.length; i++) if (f >= ALERT_AT[i]) a = i + 1;
    if (this.city.id !== 'bay') a = Math.min(5, a + (f > 0.02 ? 1 : 0));
    if (a > this.alert) {
      this.alert = a;
      this.snd('alarm');
      this.emit({ k: 'alert', level: a });
    }
    const mons = this.monsters().length;
    if (!mons) return;
    this.spawnT -= dt;
    if (this.titans && !this.titan && f >= 0.16) this.spawnTitan();
    if (this.spawnT > 0) return;
    this.spawnT = (modOn('sleepy') ? 3 : 1) * rand(2.5, 4.5) / (1 + this.alert * 0.15);
    // more monsters, more army; army players take some of the AI army's places
    const more = 1 + 0.35 * (mons - 1);
    const players = this.units.filter((u) => !u.monster).length;
    const tankCap = Math.max(1, Math.round(Math.min(10, 1 + this.alert * 2) * more) - players);
    const heliCap = Math.max(0, Math.round(Math.min(7, (this.alert - 1) * 2) * more) - players);
    const tanks = this.tanks.filter((t) => t.alive).length;
    const helis = this.helis.filter((h) => !h.dead).length;
    if (tanks < tankCap) this.addTank();
    else if (this.alert >= 2 && helis < heliCap) this.addHeli();
    if (this.alert >= 2 && helis < heliCap && Math.random() < 0.4) this.addHeli();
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
    // a road crossing far from every monster
    const mons = this.monsters();
    for (let i = 0; i < 30; i++) {
      const x = pick(ROADS), z = pick(ROADS);
      if (mons.every((m) => Math.hypot(x - m.x, z - m.z) > 70)) return [x, z];
    }
    return [pick([ROADS[0], ROADS[GRID]]), pick([ROADS[0], ROADS[GRID]])];
  }

  private makeTank(x: number, z: number) {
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
    return { mesh: g, turret: tur };
  }
  private addTank() {
    const [x, z] = this.edgeCrossing();
    const { mesh, turret } = this.makeTank(x, z);
    this.tanks.push({ id: this.nextId++, x, z, tx: x, tz: z, ang: 0, tur: 0, cd: rand(1, 3), mesh, turret, alive: true });
  }

  private makeHeli() {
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
    this.scene.add(g);
    return { mesh: g, rotor };
  }
  private addHeli() {
    const m = pick(this.monsters());
    if (!m) return;
    const { mesh, rotor } = this.makeHeli();
    const a = Math.random() * Math.PI * 2;
    const x = m.x + Math.cos(a) * 160, z = m.z + Math.sin(a) * 160;
    mesh.position.set(x, 30, z);
    this.helis.push({ id: this.nextId++, x, z, y: 30, orbit: a, dir: Math.random() < 0.5 ? 1 : -1, rad: rand(26, 38), cd: rand(2, 4), mesh, rotor, alive: true, fallV: 0, dead: false, ry: 0 });
  }

  private makeJet() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.geos.jetBody, this.shared.jet));
    const w = new THREE.Mesh(this.geos.jetWing, this.shared.jet);
    w.position.z = -0.8;
    g.add(w);
    const fin = new THREE.Mesh(this.rubbleGeo, this.shared.jet);
    fin.scale.set(0.2, 1.6, 1.4);
    fin.position.set(0, 0.8, -2.6);
    g.add(fin);
    this.scene.add(g);
    return g;
  }
  private addJet() {
    const m = pick(this.monsters());
    if (!m) return;
    const g = this.makeJet();
    const a = Math.random() * Math.PI * 2;
    const x = m.x - Math.cos(a) * 220, z = m.z - Math.sin(a) * 220;
    const y = m.height * 1.4 + 14;
    g.position.set(x, y, z);
    g.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    this.jets.push({ id: this.nextId++, x, z, y, vx: Math.cos(a) * 90, vz: Math.sin(a) * 90, bombs: 5, mesh: g, alive: true });
    this.snd('missile');
  }

  private makeShot(kind: Shot['kind']) {
    const m = new THREE.Mesh(kind === 'missile' ? this.geos.missile : this.geos.shell, kind === 'missile' ? this.shared.missile : this.shared.shell);
    if (kind === 'bomb') m.scale.setScalar(2);
    this.scene.add(m);
    return m;
  }
  private fireShot(kind: Shot['kind'], p: THREE.Vector3, v: THREE.Vector3, dmg: number, by: Unit | null = null, target: Unit | null = null) {
    const m = this.makeShot(kind);
    m.position.copy(p);
    this.shots.push({ id: this.nextId++, kind, p: p.clone(), v, mesh: m, alive: true, dmg, life: 8, by, target });
  }
  /** Velocity for a shell from `from` that lands on `to` after `flight` seconds. */
  private lob(from: THREE.Vector3, to: THREE.Vector3, flight: number) {
    return new THREE.Vector3((to.x - from.x) / flight, (to.y - from.y) / flight + 0.5 * 20 * flight, (to.z - from.z) / flight);
  }

  private makeBoss(x: number, z: number): Boss {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#8a90a8', metalness: 0.7, roughness: 0.35, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: '#30344a', metalness: 0.6, roughness: 0.4, flatShading: true });
    const red = new THREE.MeshBasicMaterial({ color: '#ff3040' });
    this.disposables.push(steel, dark, red);
    const box = (w: number, h: number, d: number, m: THREE.Material, bx: number, by: number, bz: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(bx, by, bz);
      o.castShadow = true;
      this.disposables.push(o.geometry);
      return o;
    };
    g.add(box(9, 9, 6, steel, 0, 19, 0));
    g.add(box(6, 3, 6.4, dark, 0, 14, 0));
    g.add(box(4, 4, 0.5, red, 0, 19.5, 3.1));
    g.add(box(5, 3.5, 4.5, steel, 0, 25.5, 0));
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#ff3040' });
    this.disposables.push(eyeMat);
    const eye = box(3.6, 0.8, 0.4, eyeMat, 0, 25.8, 2.35);
    g.add(eye);
    const limbG = (lx: number, ly: number, len: number, w: number) => {
      const p = new THREE.Group();
      p.position.set(lx, ly, 0);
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
    g.position.set(x, 0, z);
    this.scene.add(g);
    return { x, z, ang: 0, hp: 2600, max: 2600, mesh: g, armL, armR, legL, legR, eye, state: 'walk', t: 0, cd: 4, walk: 0, flash: 0, aim: new THREE.Vector3(), beam, deadT: 0 };
  }
  private spawnBoss() {
    this.bossSpawned = true;
    const m = pick(this.monsters());
    if (!m) return;
    // it stomps in from somewhere the monster can see it
    const a = (m.id === this.meId ? this.camYaw + Math.PI : m.face) + rand(-0.6, 0.6);
    const x = clamp(m.x + Math.sin(a) * 75, -HALF, HALF), z = clamp(m.z + Math.cos(a) * 75, -HALF, HALF);
    this.boss = this.makeBoss(x, z);
    const n = this.monsters().length;
    this.boss.hp = this.boss.max = 2600 * (1 + 0.5 * (n - 1));
    this.snd('alarm');
    this.emit({ k: 'banner', text: '⚠️ MEGA MECH INCOMING! ⚠️', color: '#ff5a5a' });
  }

  // ---------- one frame ----------
  /** `inputs` holds what each person wants (bots think for themselves). `turn` turns this screen's camera. */
  update(dt: number, inputs: Map<number, Input>, turn: number) {
    dt = Math.min(dt, 0.05);
    this.dt = dt;
    if (!this.mirror) {
      this.time += dt;
      for (const u of this.units) {
        u.safeT -= dt;
        u.hurtT -= dt;
        if (!u.up) {
          if (!this.over) {
            u.downT -= dt;
            if (u.downT <= 0) this.revive(u);
          }
          continue;
        }
        if (this.over) continue;
        const inp = u.bot ? this.botInput(u, dt) : inputs.get(u.id) ?? NO_INPUT;
        if (u.monster) this.logicMonster(u, dt, inp);
        else this.logicVehicle(u, dt, inp);
        if (u.comboT > 0) {
          u.comboT -= dt;
          if (u.comboT <= 0) u.combo = 0;
        }
      }
      if (!this.over) this.spawnArmy(dt);
      this.updateTitan(dt);
      this.updateThrown(dt);
      this.updateArmy(dt);
      this.updateShots(dt);
      this.updateBoss(dt);
      this.updateFood(dt);
      this.updateProps(dt);
      if (!this.over) {
        if (this.smashed >= this.target && (!this.city.boss || (this.boss && this.boss.state === 'dead')) && (!this.titans || (this.titan && !this.titanUp))) this.finish('monster');
        else if (this.hasArmy && this.time >= TIME_LIMIT) this.finish('army');
      }
    } else {
      this.mirrorStep(dt);
    }
    this.updateBuildings(dt);
    for (const u of this.units) {
      if (u.monster) this.poseMonster(u, dt);
      else this.poseVehicle(u, dt);
      if (u.tag) {
        u.tag.visible = u.up;
        u.tag.position.set(u.x, u.y + u.height + (u.monster ? 3 : 4), u.z);
        u.tag.scale.set(8 * Math.max(1, u.shownScale * 0.7), 2 * Math.max(1, u.shownScale * 0.7), 1);
      }
    }
    if (this.boss) this.poseBoss(this.boss);
    if (this.titan) this.drawTitan(this.titan);
    for (const t of this.thrown) this.poseThrown(t, dt);
    this.debris.update(dt);
    this.dust.update(dt);
    this.fire.update(dt);
    this.rings.update(dt);
    this.bolts.update(dt);
    this.flashLight.intensity *= Math.exp(-dt * 8);
    this.updateCamera(dt, turn);
    this.renderer.render(this.scene, this.camera);
  }

  private finish(winner: Team) {
    this.over = true;
    this.winner = winner;
    for (const u of this.units) {
      const won = u.team === winner;
      this.snd(won ? 'win' : 'lose', u.id);
    }
    this.snd('roar');
    this.emit({ k: 'end', winner });
  }

  // ---------- Advanced mode: the Titan ----------
  /** True while there is a living Titan in the city. */
  get titanUp() { return !!this.titan && this.titan.state !== 'dead'; }

  private spawnTitan() {
    const m = pick(this.monsters());
    if (!m) return;
    // it comes up in front of the player, far enough away to see all of it
    const a = (m.id === this.meId ? this.camYaw + Math.PI : m.face) + rand(-0.4, 0.4);
    const x = clamp(m.x + Math.sin(a) * 58, -HALF, HALF), z = clamp(m.z + Math.cos(a) * 58, -HALF, HALF);
    const hp = Math.round(2400 * (1 + 0.55 * (this.monsters().length - 1)) * (this.city.id === 'bay' ? 1 : 1.3));
    this.titan = { x, z, ang: Math.atan2(m.x - x, m.z - z), hp, max: hp, state: 'rise', t: 0, walk: 0, flash: 0 };
    this.brain = new TitanBrain({
      target: (tx, tz) => this.nearestMonster(tx, tz),
      smash: (sx, sz, r, dmg, push) => this.titanSmash(sx, sz, r, dmg, push),
      spit: (sx, sz, tx, tz) => {
        const from = new THREE.Vector3(sx, TITAN_H, sz);
        this.fireShot('bomb', from, this.lob(from, new THREE.Vector3(tx, 0, tz), 1.3), 13);
      },
      sound: (s) => this.snd(s),
      shake: (sx, sz, amt) => this.shakeAt(sx, sz, amt),
      ring: (sx, sz, r, color) => this.ring(sx, sz, r, color, 0.7),
      limit: HALF + 6,
    });
    for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(x, z, b) < TITAN_R + 3) this.hitBuilding(b, 9999, x, z, null);
    this.ring(x, z, 40, this.titanKind.glow, 1.4);
    this.explode(x, 1, z, 4);
    this.snd('alarm');
    this.emit({ k: 'banner', text: this.titanKind.arrive, color: this.titanKind.glow });
  }

  private titanSmash(x: number, z: number, r: number, dmg: number, push: number) {
    let wall = false;
    for (const b of this.buildings) {
      if (!b.alive || b.fall >= 0 || boxDist(x, z, b) > r) continue;
      if (b.h > 14) wall = true;
      this.hitBuilding(b, push ? dmg * 12 : dmg, x, z, null);
    }
    for (const p of this.props) if (p.alive && Math.hypot(p.x - x, p.z - z) < r) this.crushProp(p, null);
    for (const t of this.tanks) if (t.alive && Math.hypot(t.x - x, t.z - z) < r) this.killTank(t, null);
    if (push) for (const u of this.units) {
      const d = Math.hypot(u.x - x, u.z - z) || 1;
      if (!u.up || d > r + u.radius || u.y > 10) continue;
      if (u.monster) this.hurtMonster(u, dmg * 1.6, null);
      else this.hurtVehicle(u, dmg, null);
      if (u.ultra > 0) continue;
      u.x += ((u.x - x) / d) * push; u.z += ((u.z - z) / d) * push;
    }
    return wall;
  }

  private hitTitan(dmg: number, by: Unit | null) {
    const t = this.titan;
    if (!t || t.state === 'dead' || t.state === 'rise') return;
    if (t.state === 'dizzy') dmg *= 2;
    t.hp -= dmg;
    t.flash = 0.12;
    for (let i = 0; i < 4; i++) this.fire.spawn({ x: t.x + rand(-5, 5), y: rand(6, 15), z: t.z + rand(-5, 5), vx: rand(-9, 9), vy: rand(3, 9), vz: rand(-9, 9), size: rand(0.5, 0.9), life: 0.4, color: this.titanKind.glow });
    if (dmg > 20) this.emit({ k: 'pop', x: t.x, y: TITAN_H + 3, z: t.z, text: `${t.state === 'dizzy' ? '💫 ' : ''}-${Math.round(dmg)}`, color: t.state === 'dizzy' ? '#ffd23a' : '#fff', big: dmg > 150, who: by?.id });
    if (t.hp > 0) return;
    t.hp = 0; t.state = 'dead'; t.t = 0;
    this.shakeAt(t.x, t.z, 2.5);
    this.snd('bigCrash');
    this.addScore(by, 4000, t.x, TITAN_H, t.z, '👑 ');
    // every monster soaks up its power
    for (const u of this.units) if (u.monster) {
      if (!u.up) this.revive(u);
      u.ultra = ULTRA_TIME; u.hp = u.maxHp; u.rage = 100; u.roarT = 1.5;
      this.emit({ k: 'banner', text: '⚡ ULTRA FORM! ⚡', color: '#ffe066', who: u.id });
    }
    if (by?.id === this.meId) gameEvent('win');
    const me = this.me;
    if (me?.monster && !this.mirror) this.emit({ k: 'card', title: `${this.titanKind.name} is beaten!`, who: me.id });
  }

  private updateTitan(dt: number) {
    const t = this.titan;
    if (!t) return;
    if (!this.over || t.state === 'dead') this.brain?.step(t, dt);
    if (t.state === 'dead') {
      if (t.t < 2.4 && Math.random() < 0.35) { this.explode(t.x + rand(-6, 6), rand(2, 14), t.z + rand(-6, 6), 2); this.snd('boom'); }
    }
  }

  private drawTitan(t: TitanData) {
    if (t.state === 'dead' && t.t > 5) { this.titanModel?.dispose(); this.titanModel = null; return; }
    this.titanModel ??= new TitanModel(this.scene, this.titanKind);
    this.titanModel.pose(t, this.time);
    if (t.state === 'charge') this.dust.spawn({ x: t.x + rand(-6, 6), y: 1, z: t.z + rand(-6, 6), vy: 3, size: 3, life: 1 });
  }

  // ---------- Advanced mode: grab and throw ----------
  /** The best thing within reach: flying things first, then tanks, cars, buildings and trees. */
  private reachFor(u: Unit): { kind: Thrown['kind']; i: number } | null {
    const S = u.shownScale, r = 3 + 3.4 * S;
    const hx = u.x + Math.sin(u.face) * 2.4 * S, hz = u.z + Math.cos(u.face) * 2.4 * S;
    const near = <T extends { x: number; z: number }>(list: T[], ok: (t: T) => boolean, extra: number) => {
      let best = -1, bd = r + extra;
      list.forEach((t, i) => { const d = Math.hypot(t.x - hx, t.z - hz); if (d < bd && ok(t)) { bd = d; best = i; } });
      return best;
    };
    let i = near(this.helis, (h) => !h.dead && h.y < u.height * 1.35 + 14, 6);
    if (i >= 0) return { kind: 'heli', i };
    i = near(this.tanks, (t) => t.alive, 1.5);
    if (i >= 0) return { kind: 'tank', i };
    // buildings no taller than the monster come right out of the ground
    let best = -1, bd = 1.5 + 1.6 * S;
    this.buildings.forEach((b, k) => {
      if (!b.alive || b.fall >= 0 || b.rise < 1 || b.h > u.height * 1.3) return;
      const d = boxDist(hx, hz, b);
      if (d < bd) { bd = d; best = k; }
    });
    if (best >= 0) return { kind: 'building', i: best };
    i = near(this.props, (p) => p.alive && p.car, 1);
    if (i >= 0) return { kind: 'car', i };
    i = near(this.props, (p) => p.alive && !p.car, 0);
    return i >= 0 ? { kind: 'tree', i } : null;
  }

  private grab(u: Unit) {
    const f = this.reachFor(u);
    if (!f) { this.emit({ k: 'pop', x: u.x, y: u.height + 3, z: u.z, text: 'Nothing to grab here!', color: '#cfd8ff', who: u.id }); return; }
    let src = f.i, size = 2, half = 1, hp = 60;
    if (f.kind === 'heli') { const h = this.helis[f.i]; h.alive = false; this.scene.remove(h.mesh); this.helis.splice(f.i, 1); src = -1; hp = 90; u.kills.helis++; this.snack(u); this.addScore(u, 250, h.x, h.y, h.z, '🚁'); }
    else if (f.kind === 'tank') { const t = this.tanks[f.i]; t.alive = false; this.scene.remove(t.mesh); this.tanks.splice(f.i, 1); src = -1; hp = 110; u.kills.tanks++; this.snack(u); this.addScore(u, 150, t.x, 2, t.z, '💥'); }
    else if (f.kind === 'building') {
      const b = this.buildings[f.i];
      size = Math.max(b.w, b.d) * 0.6; half = b.h / 2; hp = 80 + b.maxHp * 1.1;
      this.smashed++;
      u.kills.buildings++;
      this.addScore(u, b.pts, b.x, b.h, b.z);
      this.explode(b.x, 0, b.z, 1.5);
    } else hp = f.kind === 'car' ? 70 : 40;
    if (f.kind === 'building' || f.kind === 'car' || f.kind === 'tree') {
      this.takeAway(f.kind, src);
      if (this.netOn) this.fx.push(['l', f.kind === 'building' ? 1 : 0, src]);
    }
    const mine = u.id === this.meId;
    const t: Thrown = {
      id: this.nextId++, kind: f.kind, src, mesh: this.makeThrown(f.kind, src), by: u, held: true,
      p: new THREE.Vector3(u.x, u.height, u.z), v: new THREE.Vector3(), spin: 0, size, half,
      dmg: hp * (mine ? 1 + 0.35 * perk('arm') : 1), pierce: f.kind === 'building' ? 2 : f.kind === 'tree' ? 0 : 1, hits: new Set(), life: 6, alive: true,
    };
    this.thrown.push(t);
    u.held = t;
    this.snd('crunch', -1);
    this.shakeAt(u.x, u.z, 0.4);
  }

  /** A car, tree or building leaves its place without breaking: it's in somebody's hands now. */
  private takeAway(kind: 'building' | 'car' | 'tree', i: number) {
    if (kind === 'building') {
      const b = this.buildings[i];
      if (!b) return;
      b.alive = false; b.fall = -1; b.downT = rand(30, 45);
      this.scene.remove(b.mesh);
      for (let k = 0; k < 12; k++) this.dust.spawn({ x: b.x + rand(-0.6, 0.6) * b.w, y: rand(0, 2), z: b.z + rand(-0.6, 0.6) * b.d, vy: rand(1, 4), size: rand(1.5, 3), life: 1.6 });
    } else {
      const p = this.props[i];
      if (!p) return;
      p.alive = false; p.back = rand(35, 55);
      this.scene.remove(p.mesh);
    }
  }

  private makeThrown(kind: Thrown['kind'], src: number): THREE.Object3D {
    if (kind === 'heli' || kind === 'tank') return kind === 'heli' ? this.makeHeli().mesh : this.makeTank(0, 0).mesh;
    const from = kind === 'building' ? this.buildings[src]?.mesh : this.props[src]?.mesh;
    const m = from ? from.clone() : new THREE.Group();
    m.rotation.set(0, 0, 0);
    this.scene.add(m);
    return m;
  }

  private release(u: Unit, speed: number, to?: THREE.Vector3) {
    const t = u.held;
    if (!t) return;
    u.held = null;
    t.held = false;
    t.spin = speed > 10 ? rand(3, 6) : 0;
    if (to) t.v.copy(this.lob(t.p, to, clamp(t.p.distanceTo(to) / (55 + u.height), 0.45, 1.3)));
    else t.v.set(Math.sin(u.face) * speed, 2, Math.cos(u.face) * speed);
  }

  /** Throws at whatever is most worth hitting in front, or far ahead. */
  private throwIt(u: Unit) {
    const S = u.shownScale, far = 60 + S * 18;
    let to: THREE.Vector3 | null = null, best = Infinity;
    const look = (x: number, y: number, z: number, worth: number) => {
      const d = Math.hypot(x - u.x, z - u.z);
      if (d > far * 1.3 || Math.abs(angDiff(Math.atan2(x - u.x, z - u.z), u.face)) > 0.75) return;
      if (d / worth < best) { best = d / worth; to = new THREE.Vector3(x, y, z); }
    };
    if (this.titanUp) look(this.titan!.x, 9, this.titan!.z, 6);
    if (this.boss && this.boss.state !== 'dead') look(this.boss.x, 14, this.boss.z, 6);
    for (const h of this.helis) if (!h.dead) look(h.x, h.y, h.z, 2);
    for (const v of this.units) if (!v.monster && v.up) look(v.x, v.y + 1, v.z, 3);
    for (const t of this.tanks) if (t.alive) look(t.x, 1, t.z, 2);
    this.release(u, 60, to ?? new THREE.Vector3(u.x + Math.sin(u.face) * far, 3, u.z + Math.cos(u.face) * far));
    u.punchT = 0.32;
    u.punchCd = 0.4;
    this.snd('missile');
  }

  private updateThrown(dt: number) {
    for (const t of this.thrown) {
      const u = t.by;
      if (t.held && u) {
        const S = u.shownScale;
        t.p.set(u.x + Math.sin(u.face) * 0.6 * S, u.y + u.height * 1.12 + t.half * 0.6, u.z + Math.cos(u.face) * 0.6 * S);
        continue;
      }
      t.life -= dt;
      t.v.y -= 20 * dt;
      t.p.addScaledVector(t.v, dt);
      const r = t.size + 1.5;
      let land = t.p.y < Math.min(3, t.half * 0.5) || t.life <= 0;
      if (this.titanUp && Math.hypot(this.titan!.x - t.p.x, this.titan!.z - t.p.z) < TITAN_R + r && t.p.y < TITAN_H + 3) {
        this.brain?.dizzy(this.titan!);
        this.hitTitan(t.dmg, u);
        this.emit({ k: 'banner', text: '🎯 DIRECT HIT!', color: '#ffd23a', who: u?.id });
        land = true;
      }
      if (this.boss && this.boss.state !== 'dead' && Math.hypot(this.boss.x - t.p.x, this.boss.z - t.p.z) < 6 + r && t.p.y < 30) { this.hitBoss(t.dmg, u); land = true; }
      for (const h of this.helis) if (!h.dead && Math.hypot(h.x - t.p.x, h.y - t.p.y, h.z - t.p.z) < r + 3) this.killHeli(h, u);
      if (!land) for (const b of this.buildings) {
        if (!b.alive || b.fall >= 0 || t.hits.has(b) || t.p.y - t.half * 0.5 > b.h || boxDist(t.p.x, t.p.z, b) > t.size * 0.7) continue;
        t.hits.add(b);
        this.hitBuilding(b, t.dmg * 2, t.p.x, t.p.z, u);
        this.shakeAt(b.x, b.z, 0.7);
        if (t.hits.size === 3) this.emit({ k: 'banner', text: '🎳 CITY BOWLING!', color: '#7aff8a', who: u?.id });
        if (t.hits.size > t.pierce) { land = true; break; }
        t.v.multiplyScalar(0.85);
      }
      if (land) {
        t.alive = false;
        this.scene.remove(t.mesh);
        const x = t.p.x, z = t.p.z, y = Math.max(0.5, t.p.y), wide = (4 + t.size * 0.9) * (u?.id === this.meId ? (1 + 0.15 * perk('arm')) * (modOn('boomthrow') ? 2.2 : 1) : 1);
        this.explode(x, y, z, clamp(1 + t.size * 0.3, 1.5, 4));
        this.ring(x, z, wide * 1.2, '#ffd23a', 0.5);
        this.snd(t.kind === 'building' ? 'bigCrash' : 'boom');
        this.shakeAt(x, z, 0.8);
        // the Titan already took the full hit above, so the blast is for everything else
        const ti = this.titan, bo = this.boss;
        this.titan = null; this.boss = null;
        if (u) this.areaHit(u, x, z, wide, t.dmg, 999, true);
        this.titan = ti; this.boss = bo;
      }
    }
    this.thrown = this.thrown.filter((t) => t.alive);
  }

  private poseThrown(t: Thrown, dt: number) {
    t.mesh.position.set(t.p.x, t.p.y - (t.kind === 'building' ? 0 : 1), t.p.z);
    if (t.held) t.mesh.rotation.set(t.kind === 'building' ? 0.12 : 0, t.by?.face ?? 0, Math.sin(this.time * 6) * 0.05);
    else { t.mesh.rotation.x += dt * (t.spin || 4); t.mesh.rotation.z += dt * 2; }
  }

  /** What the grab button would do right now, for the button's picture. */
  grabIcon(): string {
    const me = this.me;
    if (!me?.monster || !me.up) return '🫳';
    if (me.held || this.thrown.some((t) => t.held && t.by === me)) return '🏈';
    return '🫳';
  }

  /** ULTRA FORM: gold, huge, can't be hurt, and every step shakes the ground. */
  private ultraStep(u: Unit, dt: number, moving: boolean) {
    u.ultra -= dt;
    u.rage = Math.min(100, u.rage + dt * 22);
    u.auraT -= dt;
    if (moving && u.auraT <= 0) {
      u.auraT = 0.55;
      const r = 5 * u.shownScale;
      this.areaHit(u, u.x, u.z, r, 45 * Math.pow(u.shownScale, 1.4), u.height, true);
      this.ring(u.x, u.z, r * 1.2, '#ffe066', 0.4);
    }
    if (u.ultra <= 0) { u.ultra = 0; u.safeT = 1.5; this.emit({ k: 'banner', text: 'Ultra form is over. That was AWESOME!', color: '#ffe066', who: u.id }); }
  }

  // ---------- monsters ----------
  private logicMonster(u: Unit, dt: number, inp: Input) {
    const mine = u.id === this.meId;
    u.shownScale += (u.scale * (u.ultra > 0 ? 1.35 : 1) - u.shownScale) * Math.min(1, dt * 2.5);
    const S = u.shownScale;
    let vx = inp.mx, vz = inp.mz;
    const len = Math.hypot(vx, vz);
    if (len > 1) { vx /= len; vz /= len; }
    const busy = u.slamT >= 0 || u.stompT > 0.15;
    const sp = (7 + S * 3.2) * u.mdef!.speed * (busy ? 0.25 : 1) * (u.fireT > 0 ? 0.5 : 1) * (u.ultra > 0 ? 1.3 : 1) * (mine ? (1 + 0.1 * perk('feet')) * (modOn('quick') ? 1.5 : 1) : 1);
    if (u.ultra > 0) this.ultraStep(u, dt, len > 0.1);
    if (mine && modOn('angry')) { u.rage = 100; u.rageLock = 0; }
    if (len > 0.1 && u.slamT < 0) {
      const want = Math.atan2(vx, vz);
      u.face += angDiff(want, u.face) * Math.min(1, dt * 10);
      u.x += vx * sp * dt;
      u.z += vz * sp * dt;
    }
    u.x = clamp(u.x, -LIMIT, LIMIT);
    u.z = clamp(u.z, -LIMIT, LIMIT);

    // walking into buildings: little ones get squashed, big ones block
    const R = u.radius;
    const crushH = u.height * 0.55;
    for (const b of this.buildings) {
      if (!b.alive || b.fall >= 0) continue;
      if (boxDist(u.x, u.z, b) >= R) continue;
      if (b.h < crushH || u.slamT >= 0) {
        if (len > 0.1) this.hitBuilding(b, b.maxHp + 1, u.x, u.z, u);
        continue;
      }
      this.pushOut(u, b, R);
    }
    for (const p of this.props) if (p.alive && Math.hypot(p.x - u.x, p.z - u.z) < R + 0.6) this.crushProp(p, u);
    if (S >= 2) {
      for (const t of this.tanks) if (t.alive && Math.hypot(t.x - u.x, t.z - u.z) < R + 1) this.killTank(t, u);
      for (const v of this.units) if (v.role === 'tank' && v.up && Math.hypot(v.x - u.x, v.z - u.z) < R + 1) this.hurtVehicle(v, 999, u);
    }

    const power = u.mdef!.power * Math.pow(S, 1.4) * (mine ? (1 + 0.2 * perk('fist')) * (modOn('mega') ? 3 : 1) : 1);
    const fwdX = Math.sin(u.face), fwdZ = Math.cos(u.face);

    // grab and throw
    if (this.titans && u.slamT < 0) {
      if (u.held && (inp.grab || inp.punch) && u.punchCd <= 0) this.throwIt(u);
      else if (!u.held && inp.grab && u.punchCd <= 0) { this.grab(u); u.punchCd = 0.35; }
    }

    // punch
    u.punchCd -= dt;
    if (inp.punch && u.punchCd <= 0 && u.slamT < 0) {
      u.punchT = 0.32;
      u.punchCd = 0.36;
      u.punchArm = 1 - u.punchArm;
      this.snd('punch');
    }
    if (u.punchT > 0) {
      const before = u.punchT;
      u.punchT -= dt;
      if (before > 0.2 && u.punchT <= 0.2) {
        const hx = u.x + fwdX * 2.8 * S, hz = u.z + fwdZ * 2.8 * S;
        this.areaHit(u, hx, hz, 2.8 * S, 32 * power, u.height * 1.35 + 14);
        this.shakeAt(u.x, u.z, 0.18);
        for (let i = 0; i < 5; i++) this.dust.spawn({ x: hx, y: u.height * 0.5, z: hz, vx: fwdX * 6 + rand(-3, 3), vy: rand(-1, 3), vz: fwdZ * 6 + rand(-3, 3), size: 0.6 * S, life: 0.5 });
      }
    }

    // stomp
    u.stompCd -= dt;
    if (inp.stomp && u.stompCd <= 0 && u.slamT < 0) {
      u.stompT = 0.45;
      u.stompCd = 0.75;
    }
    if (u.stompT > 0) {
      const before = u.stompT;
      u.stompT -= dt;
      if (before > 0.18 && u.stompT <= 0.18) {
        const r = 5.5 * S;
        this.areaHit(u, u.x, u.z, r, 24 * power, u.height * 0.5, true);
        this.ring(u.x, u.z, r * 1.2, '#fff4d0', 0.45);
        this.shakeAt(u.x, u.z, 0.5 + S * 0.1);
        this.snd('stomp');
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          this.dust.spawn({ x: u.x + Math.cos(a) * r * 0.4, y: 0.4, z: u.z + Math.sin(a) * r * 0.4, vx: Math.cos(a) * 12, vy: rand(0.5, 2), vz: Math.sin(a) * 12, size: 1.1 * S, life: 1.1 });
        }
      }
    }

    // special
    u.rageLock -= dt;
    if (inp.special && u.rage >= 100 && u.fireT <= 0 && u.slamT < 0) {
      u.rage = 0;
      u.rageLock = 8;
      u.roarT = 0.8;
      if (u.mdef!.specialKind === 'fire') {
        u.fireT = 3.2;
        this.snd('roar');
      } else if (u.mdef!.specialKind === 'thunder') {
        this.thunder(u);
      } else if (u.mdef!.specialKind === 'quake') {
        this.quake(u, fwdX, fwdZ, power);
      } else if (u.mdef!.specialKind === 'frost') {
        this.blizzard(u, power);
      } else {
        u.slamT = 0;
        this.snd('roar');
      }
    }
    if (u.fireT > 0) {
      u.fireT -= dt;
      const L = 18 * S;
      if (Math.random() < 0.08) this.snd('fire');
      // everything inside the cone in front burns
      const dps = 95 * power * dt;
      for (const b of this.buildings) {
        if (!b.alive || b.fall >= 0) continue;
        const cx = clamp(u.x + fwdX * L * 0.5, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(u.z + fwdZ * L * 0.5, b.z - b.d / 2, b.z + b.d / 2);
        const rx = cx - u.x, rz = cz - u.z;
        const along = rx * fwdX + rz * fwdZ, across = Math.abs(rx * fwdZ - rz * fwdX);
        if (along > 0 && along < L && across < 2 * S + along * 0.35) this.hitBuilding(b, dps, cx, cz, u);
      }
      const inCone = (x: number, z: number) => {
        const rx = x - u.x, rz = z - u.z;
        const along = rx * fwdX + rz * fwdZ, across = Math.abs(rx * fwdZ - rz * fwdX);
        return along > 0 && along < L && across < 2.5 * S + along * 0.4;
      };
      for (const t of this.tanks) if (t.alive && inCone(t.x, t.z)) this.killTank(t, u);
      for (const h of this.helis) if (!h.dead && inCone(h.x, h.z)) this.killHeli(h, u);
      for (const p of this.props) if (p.alive && inCone(p.x, p.z)) this.crushProp(p, u);
      for (const v of this.units) if (!v.monster && v.up && inCone(v.x, v.z) && v.y < u.height * 2 + 10) this.hurtVehicle(v, 60 * power * dt, u);
      if (this.boss && this.boss.state !== 'dead' && inCone(this.boss.x, this.boss.z)) {
        this.boss.hp -= 40 * power * dt;
        this.boss.flash = 0.05;
        if (this.boss.hp <= 0) this.hitBoss(1, u);
      }
      if (this.titanUp && inCone(this.titan!.x, this.titan!.z)) this.hitTitan(45 * power * dt, u);
    }
    if (u.slamT >= 0) {
      u.slamT += dt;
      const T = 1.15;
      const f = Math.min(1, u.slamT / T);
      u.y = Math.sin(f * Math.PI) * 14 * S;
      if (f >= 1) {
        u.slamT = -1;
        u.y = 0;
        const r = 16 * S;
        this.areaHit(u, u.x, u.z, r, 320 * power, 999, true);
        this.ring(u.x, u.z, r * 1.2, '#ffb0ff', 0.8);
        this.ring(u.x, u.z, r * 0.7, '#ffffff', 0.5);
        this.shakeAt(u.x, u.z, 2.2);
        this.explode(u.x, 0, u.z, 3);
        this.snd('slam');
      }
    }
    u.roarT -= dt;
  }

  /** Pushes a unit out of a building it walked into. */
  private pushOut(u: Unit, b: Building, R: number) {
    const cx = clamp(u.x, b.x - b.w / 2, b.x + b.w / 2), cz = clamp(u.z, b.z - b.d / 2, b.z + b.d / 2);
    const nx = u.x - cx, nz = u.z - cz;
    const nl = Math.hypot(nx, nz);
    if (nl < 0.001) {
      // inside: push out the nearest side
      const dx = b.w / 2 - Math.abs(u.x - b.x), dz = b.d / 2 - Math.abs(u.z - b.z);
      if (dx < dz) u.x = b.x + (Math.sign(u.x - b.x) || 1) * (b.w / 2 + R);
      else u.z = b.z + (Math.sign(u.z - b.z) || 1) * (b.d / 2 + R);
      return;
    }
    u.x = cx + (nx / nl) * R;
    u.z = cz + (nz / nl) * R;
  }

  /** Magmox: three eruptions in a row, each further down the street. */
  private quake(u: Unit, fx: number, fz: number, power: number) {
    const S = u.shownScale;
    this.snd('roar');
    this.snd('slam');
    this.shakeAt(u.x, u.z, 2);
    u.stompT = 0.18;
    for (let i = 0; i < 3; i++) {
      const d = (7 + i * 10) * S, r = 7 * S, x = u.x + fx * d, z = u.z + fz * d;
      this.areaHit(u, x, z, r, 300 * power, 999, true);
      this.ring(x, z, r * 1.2, '#ff7a1a', 0.5 + i * 0.2);
      this.explode(x, 0, z, 2 + i * 0.4);
    }
  }

  /** Frostina: a very wide ring of ice that also gives her back a third of her health. */
  private blizzard(u: Unit, power: number) {
    const S = u.shownScale, r = 22 * S;
    this.snd('zap');
    this.shakeAt(u.x, u.z, 1.2);
    this.areaHit(u, u.x, u.z, r, 210 * power, 999, true);
    u.hp = Math.min(u.maxHp, u.hp + u.maxHp / 3);
    for (const [k, c, t] of [[1, '#9fe6ff', 0.9], [0.7, '#ffffff', 0.7], [0.4, '#c8f3ff', 0.5]] as const) this.ring(u.x, u.z, r * k, c, t, 2);
    this.flash(u.x, u.height, u.z, 3);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2, d = rand(0.15, 0.6) * r;
      this.dust.spawn({ x: u.x + Math.cos(a) * d, y: rand(1, 6), z: u.z + Math.sin(a) * d, vx: Math.cos(a) * 14, vy: rand(1, 4), vz: Math.sin(a) * 14, size: 1.2 * S, life: 1.4 });
    }
  }

  private thunder(u: Unit) {
    const S = u.shownScale;
    const r = 20 * S;
    this.snd('zap');
    this.shakeAt(u.x, u.z, 1.4);
    this.ring(u.x, u.z, r, '#7ff6ff', 0.7, 2);
    this.ring(u.x, u.z, r * 0.6, '#ffffff', 0.5, 4);
    this.flash(u.x, u.height, u.z, 3);
    const from = new THREE.Vector3(u.x, u.height * 1.05, u.z);
    const targets: THREE.Vector3[] = [];
    for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(u.x, u.z, b) < r) targets.push(new THREE.Vector3(b.x, b.h, b.z));
    for (const t of this.tanks) if (t.alive && Math.hypot(t.x - u.x, t.z - u.z) < r) targets.push(new THREE.Vector3(t.x, 2, t.z));
    for (const h of this.helis) if (!h.dead && Math.hypot(h.x - u.x, h.z - u.z) < r * 1.3) targets.push(new THREE.Vector3(h.x, h.y, h.z));
    for (const v of this.units) if (!v.monster && v.up && Math.hypot(v.x - u.x, v.z - u.z) < r * 1.3) targets.push(new THREE.Vector3(v.x, v.y + 1, v.z));
    targets.sort(() => Math.random() - 0.5).slice(0, 12).forEach((t) => this.bolt(from, t));
    this.sparkBurst(u);
    this.areaHit(u, u.x, u.z, r, 260 * u.mdef!.power * Math.pow(S, 1.4), 999, true);
    for (const h of this.helis) if (!h.dead && Math.hypot(h.x - u.x, h.z - u.z) < r * 1.3) this.killHeli(h, u);
    if (this.netOn) this.fx.push(['z', u.id]);
  }
  private sparkBurst(u: Unit) {
    const S = u.shownScale;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI * 2;
      this.fire.spawn({ x: u.x, y: u.height * 0.6, z: u.z, vx: Math.cos(a) * rand(20, 40), vy: rand(-3, 8), vz: Math.sin(a) * rand(20, 40), size: rand(0.4, 0.9) * S, life: rand(0.4, 0.8), color: pick(['#bff8ff', '#7ff6ff', '#ffffff']) });
    }
  }

  /** Moves a monster's legs and arms to match what it is doing (on every screen). */
  private poseMonster(u: Unit, dt: number) {
    const mdl = u.mm!;
    if (this.mirror) u.shownScale += (u.scale * (u.ultra > 0 ? 1.35 : 1) - u.shownScale) * Math.min(1, dt * 2.5);
    const S = u.shownScale;
    // walking: worked out from how far it moved, so a friend's screen walks the same way
    const moved = Math.hypot(u.x - u.px, u.z - u.pz);
    u.px = u.x; u.pz = u.z;
    const mv = clamp(moved / Math.max(dt, 0.001) / (5 + S * 2.5), 0, 1);
    u.moving += ((mv > 0.15 ? 1 : 0) - u.moving) * Math.min(1, dt * 8);
    if (mv > 0.15 && u.up) {
      const before = Math.floor(u.walk / Math.PI);
      u.walk += dt * (5 + 2 / S) * mv * u.mdef!.speed;
      if (Math.floor(u.walk / Math.PI) !== before) {
        // footstep
        const v = this.viewPos();
        const near = clamp(1.15 - Math.hypot(u.x - v.x, u.z - v.z) / 140, 0, 1);
        this.shake = Math.max(this.shake, 0.12 * S * near);
        if (S > 1.6 && near > 0.5) play('stomp');
        const side = Math.floor(u.walk / Math.PI) % 2 ? 1 : -1;
        const ox = Math.cos(u.face) * side * 1.2 * S, oz = -Math.sin(u.face) * side * 1.2 * S;
        for (let i = 0; i < 3; i++) this.dust.spawn({ x: u.x + ox, y: 0.3, z: u.z + oz, vx: rand(-3, 3), vy: rand(0.5, 2), vz: rand(-3, 3), size: 0.7 * S, life: 0.9 });
      }
    }
    // knocked out: falls over, then gets back up
    u.downAnim += ((u.up ? 0 : 1) - u.downAnim) * Math.min(1, dt * (u.up ? 3 : 5));
    mdl.root.position.set(u.x, u.y, u.z);
    mdl.root.rotation.set(0, u.face, 0);
    mdl.root.rotateX(-u.downAnim * 1.45);
    const sq = u.stompT > 0 ? Math.sin((1 - u.stompT / 0.45) * Math.PI) : 0;
    mdl.root.scale.set(S * (1 + sq * 0.08), S * (1 - sq * 0.1), S * (1 + sq * 0.08));
    const sw = Math.sin(u.walk) * 0.7 * u.moving;
    mdl.legL.rotation.x = sw - (u.stompT > 0 ? sq * 1.1 : 0);
    mdl.legR.rotation.x = -sw;
    const punchCurve = u.punchT > 0 ? Math.sin((1 - u.punchT / 0.32) * Math.PI) : 0;
    const carrying = this.thrown.some((t) => t.held && t.by === u);
    const special = u.fireT > 0 || u.slamT >= 0 || carrying;
    mdl.armL.rotation.x = -sw * 0.8 - (u.punchArm === 0 ? punchCurve * 1.9 : 0) - (special ? 2.6 : 0);
    mdl.armR.rotation.x = sw * 0.8 - (u.punchArm === 1 ? punchCurve * 1.9 : 0) - (special ? 2.6 : 0);
    mdl.armL.rotation.z = -0.15 - (u.roarT > 0 ? 0.8 : 0);
    mdl.armR.rotation.z = 0.15 + (u.roarT > 0 ? 0.8 : 0);
    if (this.mirror) u.roarT -= dt;
    mdl.head.rotation.x = u.roarT > 0 ? -0.45 : Math.sin(this.time * 2) * 0.05 + (u.fireT > 0 ? 0.15 : 0);
    if (mdl.tail) mdl.tail.rotation.y = Math.sin(this.time * 2.2 + u.walk) * 0.35;
    const blink = u.safeT > 0 && Math.sin(this.time * 25) > 0;
    const red = u.hurtT > 0 ? 0.6 : u.rage >= 100 ? 0.07 + Math.sin(this.time * 8) * 0.05 : 0;
    for (const m of mdl.mats) m.emissive.setRGB(blink ? 0.5 : red, blink ? 0.5 : u.rage >= 100 && u.hurtT <= 0 ? red * 0.5 : 0, blink ? 0.5 : 0);
    if (u.ultra > 0) {
      const g = 0.35 + Math.sin(this.time * 10) * 0.12;
      for (const m of mdl.mats) m.emissive.setRGB(g * 1.4, g, 0.05);
      this.fire.spawn({ x: u.x + rand(-1.8, 1.8) * S, y: rand(0, u.height), z: u.z + rand(-1.8, 1.8) * S, vy: 9, size: 0.55 * S, life: 0.6, color: pick(['#ffe066', '#fff6c0', '#ffb030']) });
    }
    if (!u.up) return;
    // fire breath
    if (u.fireT > 0) {
      const headY = u.height * 0.85;
      const fwdX = Math.sin(u.face), fwdZ = Math.cos(u.face);
      for (let i = 0; i < 6; i++) {
        const sp2 = rand(20, 34) * Math.sqrt(S);
        const spread = rand(-0.28, 0.28);
        const dx = Math.sin(u.face + spread), dz = Math.cos(u.face + spread);
        this.fire.spawn({ x: u.x + fwdX * 1.8 * S, y: headY, z: u.z + fwdZ * 1.8 * S, vx: dx * sp2, vy: rand(-6, 0) * Math.sqrt(S), vz: dz * sp2, size: rand(0.8, 1.6) * S * 0.8, life: rand(0.5, 0.75), color: pick(['#fff0a0', '#ffb030', '#ff6020']) });
      }
    }
    // a glow when the special is ready
    if (u.rage >= 100 && Math.random() < 0.3) {
      this.fire.spawn({ x: u.x + rand(-1.5, 1.5) * S, y: rand(1, u.height), z: u.z + rand(-1.5, 1.5) * S, vy: 4, size: 0.4 * S, life: 0.6, color: '#ffd23a' });
    }
  }

  // ---------- army vehicles played by people (or bots) ----------
  private logicVehicle(u: Unit, dt: number, inp: Input) {
    const def = u.vdef!;
    u.punchCd -= dt; u.stompCd -= dt; u.boostT -= dt;
    u.rage = Math.min(100, u.rage + dt * 2.5);
    if (inp.stomp && u.stompCd <= 0) {
      u.boostT = 1.5;
      u.stompCd = 4;
      this.snd('missile', u.id);
    }
    const boost = u.boostT > 0 ? 1.8 : 1;
    const len = Math.min(1, Math.hypot(inp.mx, inp.mz));
    if (def.id === 'jet') {
      // a jet never stops: the stick steers it
      let turn = 0;
      if (len > 0.2) turn = clamp(angDiff(Math.atan2(inp.mx, inp.mz), u.face) * 3, -1.8, 1.8);
      if (Math.hypot(u.x, u.z) > LIMIT + 60) turn = clamp(angDiff(Math.atan2(-u.x, -u.z), u.face) * 3, -1.8, 1.8);
      u.face += turn * dt;
      u.bank += (-turn * 0.4 - u.bank) * Math.min(1, dt * 4);
      const sp = 40 * boost;
      u.x += Math.sin(u.face) * sp * dt;
      u.z += Math.cos(u.face) * sp * dt;
      u.y += (JET_Y - u.y) * Math.min(1, dt);
    } else if (def.id === 'heli') {
      const sp = 22 * boost;
      if (len > 0.1) {
        u.face += angDiff(Math.atan2(inp.mx, inp.mz), u.face) * Math.min(1, dt * 5);
        u.x += inp.mx * sp * dt;
        u.z += inp.mz * sp * dt;
      }
      u.bank += (len * 0.25 - u.bank) * Math.min(1, dt * 4);
      // fly over the buildings, and lower down over the streets
      let want = HELI_Y;
      for (const b of this.buildings) if (b.alive && b.h + 5 > want && boxDist(u.x, u.z, b) < 7) want = b.h + 5;
      u.y += (want - u.y) * Math.min(1, dt * 2);
      u.x = clamp(u.x, -LIMIT - 30, LIMIT + 30);
      u.z = clamp(u.z, -LIMIT - 30, LIMIT + 30);
    } else {
      const sp = 15 * boost;
      if (len > 0.1) {
        const d = angDiff(Math.atan2(inp.mx, inp.mz), u.face);
        u.face += clamp(d, -3.2 * dt, 3.2 * dt);
        const go = Math.max(0, Math.cos(d)) * len;
        u.x += Math.sin(u.face) * sp * go * dt;
        u.z += Math.cos(u.face) * sp * go * dt;
      }
      u.x = clamp(u.x, -LIMIT, LIMIT);
      u.z = clamp(u.z, -LIMIT, LIMIT);
      for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(u.x, u.z, b) < u.radius) this.pushOut(u, b, u.radius);
      for (const p of this.props) if (p.alive && Math.hypot(p.x - u.x, p.z - u.z) < 2.4) this.crushProp(p, null);
    }
    const tgt = this.nearestMonster(u.x, u.z, def.id === 'tank' ? 110 : 140);
    if (def.id === 'tank') {
      const want = tgt ? angDiff(Math.atan2(tgt.x - u.x, tgt.z - u.z), u.face) : 0;
      u.tur += angDiff(want, u.tur) * Math.min(1, dt * 8);
    }
    if (inp.punch && u.punchCd <= 0) {
      u.punchCd = def.id === 'tank' ? 0.9 : def.id === 'heli' ? 0.75 : 0.35;
      this.fireVehicle(u, tgt, false);
    }
    if (inp.special && u.rage >= 100) {
      u.rage = 0;
      u.volley = def.id === 'tank' ? 6 : def.id === 'heli' ? 8 : 12;
      u.volleyT = 0;
      this.snd('alarm', u.id);
    }
    if (u.volley > 0) {
      u.volleyT -= dt;
      if (u.volleyT <= 0) {
        u.volleyT = def.id === 'tank' ? 0.22 : def.id === 'heli' ? 0.1 : 0.09;
        u.volley--;
        this.fireVehicle(u, tgt, true);
      }
    }
  }

  private fireVehicle(u: Unit, tgt: Unit | null, spread: boolean) {
    const def = u.vdef!;
    const dmg = (def.id === 'tank' ? 18 : def.id === 'heli' ? 15 : 28) * def.power;
    const j = spread ? 4 : 0;
    if (def.id === 'tank') {
      const a = u.face + u.tur;
      const from = new THREE.Vector3(u.x + Math.sin(a) * 3.6, 2.5, u.z + Math.cos(a) * 3.6);
      let to: THREE.Vector3;
      if (tgt) to = new THREE.Vector3(tgt.x + rand(-j, j), tgt.y + tgt.height * 0.55, tgt.z + rand(-j, j));
      else to = new THREE.Vector3(u.x + Math.sin(a) * 50, 0, u.z + Math.cos(a) * 50);
      const flight = clamp(from.distanceTo(to) / 55, 0.45, 1.5);
      this.fireShot('shell', from, this.lob(from, to, flight), dmg, u);
      this.snd('shoot');
      this.fire.spawn({ x: from.x, y: 2.5, z: from.z, size: 1.2, life: 0.2, color: '#fff0a0' });
      if (this.netOn) this.fx.push(['m', r1(from.x), r1(from.z)]);
    } else if (def.id === 'heli') {
      const from = new THREE.Vector3(u.x, u.y - 1, u.z);
      const dir = tgt
        ? new THREE.Vector3(tgt.x - from.x + rand(-j, j), tgt.y + tgt.height * 0.55 - from.y, tgt.z - from.z + rand(-j, j)).normalize()
        : new THREE.Vector3(Math.sin(u.face), -0.3, Math.cos(u.face)).normalize();
      this.fireShot('missile', from, dir.multiplyScalar(42), dmg, u, tgt);
      this.snd('missile');
    } else {
      const from = new THREE.Vector3(u.x + rand(-j, j) * 0.5, u.y - 1, u.z + rand(-j, j) * 0.5);
      const sp = 40 * (u.boostT > 0 ? 1.8 : 1);
      this.fireShot('bomb', from, new THREE.Vector3(Math.sin(u.face) * sp * 0.25, -18, Math.cos(u.face) * sp * 0.25), dmg, u);
      this.snd('shoot');
    }
  }

  private poseVehicle(u: Unit, dt: number) {
    const vm = u.vm!;
    vm.root.visible = u.up;
    vm.root.position.set(u.x, u.y + (u.role === 'heli' ? Math.sin(this.time * 2 + u.id) * 0.4 : 0), u.z);
    vm.root.rotation.set(0, u.face, 0);
    if (u.role === 'jet') vm.root.rotateZ(u.bank);
    else if (u.role === 'heli') vm.root.rotateX(u.bank);
    if (vm.turret) vm.turret.rotation.y = u.tur;
    if (vm.rotor) vm.rotor.rotation.y += dt * 30;
    const blink = u.safeT > 0 && Math.sin(this.time * 25) > 0;
    for (const m of vm.mats) if (m.emissiveIntensity !== 0.35) m.emissive.setRGB(u.hurtT > 0 ? 0.7 : blink ? 0.4 : 0, blink ? 0.4 : 0, blink ? 0.4 : 0);
    if (u.up && u.boostT > 0 && Math.random() < 0.7) {
      this.fire.spawn({ x: u.x - Math.sin(u.face) * 3, y: u.y + 1, z: u.z - Math.cos(u.face) * 3, vy: 1, size: 0.8, life: 0.3, color: '#9ff4ff' });
    }
    if (u.up && u.hp < u.maxHp * 0.35 && Math.random() < 0.3) this.dust.spawn({ x: u.x, y: u.y + 2, z: u.z, vy: 3, size: 1, life: 1, color: '#333' });
  }

  // ---------- bots ----------
  private botInput(u: Unit, dt: number): Input {
    return u.monster ? this.botMonster(u, dt) : this.botVehicle(u);
  }

  private botMonster(u: Unit, dt: number): Input {
    const S = u.shownScale;
    u.botT -= dt;
    if (u.goal?.b && (!u.goal.b.alive || u.goal.b.fall >= 0)) u.goal = null;
    if (u.botT <= 0 || !u.goal) {
      u.botT = rand(0.6, 1.2);
      u.goal = null;
      if (u.hp < u.maxHp * 0.4 && this.foods.length) {
        const f = this.foods.reduce((a, b) => (Math.hypot(b.x - u.x, b.z - u.z) < Math.hypot(a.x - u.x, a.z - u.z) ? b : a));
        u.goal = { x: f.x, z: f.z, b: null };
      }
      if (!u.goal) {
        let best: Unit | null = null, bd = 26 + S * 4;
        for (const v of this.units) {
          if (v.monster || !v.up || v.y > u.height * 1.4 + 8) continue;
          const d = Math.hypot(v.x - u.x, v.z - u.z);
          if (d < bd) { bd = d; best = v; }
        }
        if (best) u.goal = { x: best.x, z: best.z, b: null };
      }
      if (!u.goal) {
        let best: Building | null = null, bd = Infinity;
        for (const b of this.buildings) {
          if (!b.alive || b.fall >= 0) continue;
          const d = boxDist(u.x, u.z, b) - Math.min(b.h, 40) * 0.25 + Math.random() * 12;
          if (d < bd) { bd = d; best = b; }
        }
        if (best) u.goal = { x: best.x, z: best.z, b: best };
      }
    }
    const g = u.goal;
    if (!g) return NO_INPUT;
    const reach = u.radius + 2.8 * S;
    const d = g.b ? boxDist(u.x, u.z, g.b) : Math.hypot(g.x - u.x, g.z - u.z) - 2;
    const dx = g.x - u.x, dz = g.z - u.z, dl = Math.hypot(dx, dz) || 1;
    const close = d < reach;
    const armyNear = this.tanks.some((t) => t.alive && Math.hypot(t.x - u.x, t.z - u.z) < 6 * S)
      || this.units.some((v) => v.role === 'tank' && v.up && Math.hypot(v.x - u.x, v.z - u.z) < 6 * S);
    // when close, keep turning to face the target so punches land. Bots take their time, so people get the best bits.
    const m = close ? 0.25 : 0.75;
    u.punchWait -= dt;
    const act = u.punchWait <= 0;
    // Advanced mode: bots throw things too, at the Titan when there is one
    const ti = this.titanUp ? this.titan! : null;
    if (this.titans && act && u.held) {
      const ang = ti ? Math.atan2(ti.x - u.x, ti.z - u.z) : u.face;
      if (Math.abs(angDiff(ang, u.face)) < 0.5) { u.punchWait = rand(1.5, 3); return { ...NO_INPUT, grab: true }; }
      return { mx: Math.sin(ang) * 0.3, mz: Math.cos(ang) * 0.3, punch: false, stomp: false, special: false };
    }
    if (this.titans && act && close && Math.random() < 0.3 && this.reachFor(u)) { u.punchWait = 0.6; return { ...NO_INPUT, grab: true }; }
    const punch = act && close && Math.abs(angDiff(Math.atan2(dx, dz), u.face)) < 0.8;
    const stomp = act && (armyNear || (close && Math.random() < 0.05));
    if (punch || stomp) u.punchWait = rand(0.8, 1.4);
    return { mx: (dx / dl) * m, mz: (dz / dl) * m, punch, stomp, special: u.rage >= 100 && (close || armyNear) && Math.random() < 0.01 };
  }

  private botVehicle(u: Unit): Input {
    const t = this.nearestMonster(u.x, u.z);
    if (!t) return NO_INPUT;
    const dx = t.x - u.x, dz = t.z - u.z, d = Math.hypot(dx, dz) || 1;
    let mx = 0, mz = 0, punch = false;
    if (u.role === 'tank') {
      // drive along the roads, crossing to crossing, like the army's own tanks
      if (d > 40) {
        if (!u.goal || Math.hypot(u.goal.x - u.x, u.goal.z - u.z) < 3) {
          const sx = ROADS.reduce((a, r) => (Math.abs(r - u.x) < Math.abs(a - u.x) ? r : a), ROADS[0]);
          const sz = ROADS.reduce((a, r) => (Math.abs(r - u.z) < Math.abs(a - u.z) ? r : a), ROADS[0]);
          if (!u.goal && Math.hypot(sx - u.x, sz - u.z) > 3) u.goal = { x: sx, z: sz, b: null };
          else {
            let best = { x: sx, z: sz, b: null }, bd = Infinity;
            for (const [ox, oz] of [[BLOCK, 0], [-BLOCK, 0], [0, BLOCK], [0, -BLOCK]]) {
              const nx = sx + ox, nz = sz + oz;
              if (Math.abs(nx) > HALF + 1 || Math.abs(nz) > HALF + 1) continue;
              const nd = Math.hypot(nx - t.x, nz - t.z) + Math.random() * 8;
              if (nd < bd) { bd = nd; best = { x: nx, z: nz, b: null }; }
            }
            u.goal = best;
          }
        }
        const gx = u.goal.x - u.x, gz = u.goal.z - u.z, gl = Math.hypot(gx, gz) || 1;
        mx = gx / gl; mz = gz / gl;
      } else {
        u.goal = null;
        if (d < 18 + t.radius) { mx = -dx / d; mz = -dz / d; }
      }
      punch = d < 100;
    } else if (u.role === 'heli') {
      const a = Math.atan2(u.z - t.z, u.x - t.x) + 0.5;
      const wx = t.x + Math.cos(a) * (34 + t.radius), wz = t.z + Math.sin(a) * (34 + t.radius);
      const ex = wx - u.x, ez = wz - u.z, el = Math.hypot(ex, ez) || 1;
      mx = ex / el * Math.min(1, el / 10); mz = ez / el * Math.min(1, el / 10);
      punch = d < 80;
    } else {
      // fly at it and let go of the bombs just before passing over
      if (d > 20) { mx = dx / d; mz = dz / d; }
      const along = dx * Math.sin(u.face) + dz * Math.cos(u.face), across = Math.abs(dx * Math.cos(u.face) - dz * Math.sin(u.face));
      punch = along > 2 && along < 26 && across < 6 + t.radius;
    }
    return { mx, mz, punch, stomp: d > 120 && Math.random() < 0.01, special: u.rage >= 100 && d < 60 };
  }

  // ---------- buildings, cars, the AI army, shots, the boss, donuts ----------
  private updateBuildings(dt: number) {
    for (const b of this.buildings) {
      if (!b.alive) {
        if (!this.mirror && b.downT > 0 && !this.over) {
          b.downT -= dt;
          if (b.downT <= 0) {
            // only grow back when nobody is standing on it
            if (this.units.some((u) => u.up && u.y < b.h && boxDist(u.x, u.z, b) < u.radius + 3)) b.downT = 3;
            else this.rebuild(b);
          }
        }
        continue;
      }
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
          b.downT = rand(30, 45);
          this.scene.remove(b.mesh);
          // leave a pile of rubble
          const rub = new THREE.Mesh(this.rubbleGeo, this.rubbleMat);
          rub.scale.set(b.w * 0.95, rand(0.6, 1.2), b.d * 0.95);
          rub.position.set(b.x, rub.scale.y / 2, b.z);
          rub.rotation.y = rand(-0.1, 0.1);
          rub.receiveShadow = true;
          this.scene.add(rub);
          b.rubble.push(rub);
          for (let i = 0; i < 3; i++) {
            const c = new THREE.Mesh(this.rubbleGeo, this.rubbleMat);
            const s = rand(1, 2.5) * Math.min(1.5, b.w / 8);
            c.scale.setScalar(s);
            c.position.set(b.x + rand(-0.35, 0.35) * b.w, s / 2 + 0.4, b.z + rand(-0.35, 0.35) * b.d);
            c.rotation.set(rand(0, 1), rand(0, 3), rand(0, 1));
            this.scene.add(c);
            b.rubble.push(c);
          }
        }
        continue;
      }
      if (b.rise < 1) {
        b.rise = Math.min(1, b.rise + dt / 1.6);
        const e = 1 - (1 - b.rise) * (1 - b.rise);
        b.mesh.position.y = b.h / 2 - b.h * (1 - e);
        if (Math.random() < 0.5) {
          const a = Math.random() * Math.PI * 2;
          this.dust.spawn({ x: b.x + Math.cos(a) * b.w * 0.55, y: rand(0, 2), z: b.z + Math.sin(a) * b.d * 0.55, vy: rand(1, 3), size: rand(1, 2), life: 1.2, color: '#c8c0b0' });
        }
      }
      if (b.flash > 0 || b.wob > 0) {
        b.flash -= dt;
        b.wob = Math.max(0, b.wob - dt);
        const hurt = 1 - Math.max(0, b.hp) / b.maxHp;
        b.side.color.copy(b.base).multiplyScalar(1 - hurt * 0.45);
        if (b.flash > 0) b.side.color.lerp(new THREE.Color('#ffffff'), 0.6);
        b.mesh.position.x = b.x + Math.sin(this.time * 60) * b.wob * 0.4;
        b.mesh.rotation.z = Math.sin(this.time * 45) * b.wob * 0.03;
      }
    }
  }

  private updateProps(dt: number) {
    const mons = this.monsters();
    for (const p of this.props) {
      if (!p.alive) {
        if (p.back > 0 && !this.over) {
          p.back -= dt;
          if (p.back <= 0) {
            if (mons.some((m) => Math.hypot(m.x - p.hx, m.z - p.hz) < m.radius + 4)) p.back = 3;
            else this.propBack(p);
          }
        }
        continue;
      }
      if (!p.car) continue;
      const dx = p.tx - p.x, dz = p.tz - p.z;
      const d = Math.hypot(dx, dz);
      // cars panic and speed up when a monster is close
      const scared = mons.some((m) => Math.hypot(p.x - m.x, p.z - m.z) < 40) ? 1.8 : 1;
      if (d < 0.5) { this.pickCarTarget(p); continue; }
      const st = Math.min(d, p.speed * scared * dt);
      p.x += (dx / d) * st;
      p.z += (dz / d) * st;
      p.mesh.position.set(p.x, 0, p.z);
      p.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  private updateArmy(dt: number) {
    const dmgMul = 1 + (this.alert - 1) * 0.18 + (this.city.id === 'neon' ? 0.2 : 0);
    // tanks follow the roads toward the nearest monster and shoot when close
    for (const t of this.tanks) {
      if (!t.alive) continue;
      const m = this.nearestMonster(t.x, t.z);
      if (!m) { t.mesh.position.set(t.x, 0, t.z); continue; }
      const S = m.shownScale;
      const dist = Math.hypot(m.x - t.x, m.z - t.z);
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
            const nd = Math.hypot(nx - m.x, nz - m.z) + Math.random() * 6;
            if (nd < bd) { bd = nd; best = [nx, nz]; }
          }
          t.tx = best[0]; t.tz = best[1];
        } else {
          const st = Math.min(d, 9 * dt);
          t.x += (dx / d) * st; t.z += (dz / d) * st;
          t.ang = Math.atan2(dx, dz);
        }
      }
      t.tur = Math.atan2(m.x - t.x, m.z - t.z) - t.ang;
      t.mesh.position.set(t.x, 0, t.z);
      t.mesh.rotation.y = t.ang;
      t.turret.rotation.y = t.tur;
      t.cd -= dt;
      if (t.cd <= 0 && dist < range + 10 && !this.over) {
        t.cd = rand(2.2, 3.5);
        const from = new THREE.Vector3(t.x, 2.3, t.z);
        const flight = clamp(dist / 45, 0.5, 1.6);
        const tgt = new THREE.Vector3(m.x, m.y + m.height * 0.55, m.z);
        this.fireShot('shell', from, this.lob(from, tgt, flight), 3 * dmgMul);
        this.snd('shoot');
        this.fire.spawn({ x: from.x + Math.sin(t.ang + t.tur) * 3, y: 2.3, z: from.z + Math.cos(t.ang + t.tur) * 3, size: 1, life: 0.2, color: '#fff0a0' });
      }
    }
    // helicopters circle and fire missiles
    for (const h of this.helis) {
      if (!h.alive) continue;
      if (h.dead) {
        h.fallV += 25 * dt;
        h.y -= h.fallV * dt;
        h.ry += dt * 9;
        h.mesh.rotation.y = h.ry;
        h.mesh.position.set(h.x, h.y, h.z);
        if (Math.random() < 0.6) this.dust.spawn({ x: h.x, y: h.y, z: h.z, size: 1.2, life: 1, color: '#333' });
        if (h.y <= 0.5) {
          h.alive = false;
          this.scene.remove(h.mesh);
          this.explode(h.x, 0.5, h.z, 2.2);
          this.snd('boom');
          // crashes into whatever is below
          for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(h.x, h.z, b) < 3) this.hitBuilding(b, 120, h.x, h.z, null);
        }
        continue;
      }
      const m = this.nearestMonster(h.x, h.z);
      if (!m) continue;
      const S = m.shownScale;
      h.orbit += h.dir * dt * 0.35;
      const want = { x: m.x + Math.cos(h.orbit) * (h.rad + S * 4), z: m.z + Math.sin(h.orbit) * (h.rad + S * 4) };
      const wy = clamp(m.height * 0.8, 9, 40);
      h.x += (want.x - h.x) * Math.min(1, dt * 0.8);
      h.z += (want.z - h.z) * Math.min(1, dt * 0.8);
      h.y += (wy - h.y) * Math.min(1, dt);
      h.ry = Math.atan2(m.x - h.x, m.z - h.z);
      h.mesh.position.set(h.x, h.y + Math.sin(this.time * 2 + h.orbit) * 0.5, h.z);
      h.mesh.rotation.set(0.15, h.ry, 0);
      h.rotor.rotation.y += dt * 30;
      h.cd -= dt;
      if (h.cd <= 0 && !this.over && Math.hypot(m.x - h.x, m.z - h.z) < 80) {
        h.cd = rand(2.8, 4.2);
        const from = new THREE.Vector3(h.x, h.y - 0.8, h.z);
        const v = new THREE.Vector3(m.x, m.y + m.height * 0.55, m.z).sub(from).normalize().multiplyScalar(34);
        this.fireShot('missile', from, v, 4 * dmgMul, null, m);
        this.snd('missile');
      }
    }
    // jets swoop over and drop bombs
    for (const j of this.jets) {
      if (!j.alive) continue;
      j.x += j.vx * dt;
      j.z += j.vz * dt;
      j.mesh.position.set(j.x, j.y, j.z);
      const m = this.nearestMonster(j.x, j.z);
      const d = m ? Math.hypot(j.x - m.x, j.z - m.z) : 999;
      if (j.bombs > 0 && d < 30 && Math.random() < dt * 12) {
        j.bombs--;
        this.fireShot('bomb', new THREE.Vector3(j.x, j.y - 1, j.z), new THREE.Vector3(j.vx * 0.3, -2, j.vz * 0.3), 6 * dmgMul);
      }
      if (Math.hypot(j.x, j.z) > 360) { j.alive = false; this.scene.remove(j.mesh); }
    }
    this.tanks = this.tanks.filter((t) => t.alive);
    this.helis = this.helis.filter((h) => h.alive);
    this.jets = this.jets.filter((j) => j.alive);
  }

  private updateShots(dt: number) {
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.life -= dt;
      if (s.kind !== 'missile') s.v.y -= 20 * dt;
      else {
        // missiles turn a little toward their monster
        const m = s.target?.up ? s.target : this.nearestMonster(s.p.x, s.p.z, 120);
        if (m) {
          const want = new THREE.Vector3(m.x, m.y + m.height * 0.55, m.z).sub(s.p).normalize().multiplyScalar(s.v.length());
          s.v.lerp(want, Math.min(1, dt * (s.by ? 1.6 : 0.9)));
        }
        if (Math.random() < 0.7) this.dust.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, size: 0.5, life: 0.7, color: '#ddd' });
      }
      s.p.addScaledVector(s.v, dt);
      s.mesh.position.copy(s.p);
      if (s.kind === 'missile') s.mesh.lookAt(s.p.clone().add(s.v));
      // did it hit a monster?
      let hitM: Unit | null = null;
      for (const m of this.units) {
        if (!m.monster || !m.up) continue;
        if (Math.hypot(s.p.x - m.x, s.p.z - m.z) < m.radius * 1.3 && s.p.y > m.y && s.p.y < m.y + m.height * 1.05) { hitM = m; break; }
      }
      const hitGround = s.p.y <= 0.2;
      // or a building in the way (the army hits its own city!)
      let hitB: Building | null = null;
      if (!hitM && !hitGround) {
        for (const b of this.buildings) {
          if (b.alive && b.fall < 0 && s.p.y < b.h && boxDist(s.p.x, s.p.z, b) < 0.3) { hitB = b; break; }
        }
      }
      if (hitM || hitGround || hitB || s.life <= 0) {
        s.alive = false;
        this.scene.remove(s.mesh);
        const big = s.kind === 'bomb';
        this.explode(s.p.x, Math.max(0.3, s.p.y), s.p.z, big ? 2 : 0.9);
        if (hitM) this.hurtMonster(hitM, s.dmg, s.by);
        if (big) {
          for (const m of this.units) {
            if (m !== hitM && m.monster && m.up && Math.hypot(s.p.x - m.x, s.p.z - m.z) < m.radius + 6 && m.y < 3) this.hurtMonster(m, s.dmg * 0.7, s.by);
          }
        }
        if (hitB) this.hitBuilding(hitB, big ? 60 : 15, s.p.x, s.p.z, null);
        if (big || hitGround) {
          this.snd('boom');
          for (const b of this.buildings) if (b.alive && b.fall < 0 && boxDist(s.p.x, s.p.z, b) < (big ? 5 : 1.5)) this.hitBuilding(b, big ? 50 : 8, s.p.x, s.p.z, null);
        } else this.snd('punch');
      }
    }
    this.shots = this.shots.filter((s) => s.alive);
  }

  private updateBoss(dt: number) {
    const b = this.boss;
    if (!b) return;
    b.flash -= dt;
    if (b.state === 'dead') {
      b.deadT += dt;
      if (b.deadT < 2.5 && Math.random() < 0.4) {
        this.explode(b.x + rand(-5, 5), rand(5, 25), b.z + rand(-5, 5), 2);
        this.snd('boom');
      }
      if (b.deadT > 2.4 && b.deadT - dt <= 2.4) {
        this.shakeAt(b.x, b.z, 2.5);
        this.snd('slam');
        this.ring(b.x, b.z, 40, '#ffb050', 1);
      }
      return;
    }
    const m = this.nearestMonster(b.x, b.z);
    if (!m) return;
    const dx = m.x - b.x, dz = m.z - b.z;
    const dist = Math.hypot(dx, dz) || 1;
    b.ang = Math.atan2(dx, dz);
    b.cd -= dt;
    b.t += dt;
    const near = dist < 12 + m.radius;
    if (b.state === 'walk') {
      if (!near) {
        b.x += (dx / dist) * 7 * dt;
        b.z += (dz / dist) * 7 * dt;
        b.walk += dt * 3;
        // it tramples whatever is in its way too
        for (const bd of this.buildings) if (bd.alive && bd.fall < 0 && boxDist(b.x, b.z, bd) < 3.5) this.hitBuilding(bd, 200 * dt, b.x, b.z, null);
        if (Math.floor(b.walk / Math.PI) !== Math.floor((b.walk - dt * 3) / Math.PI)) { this.shakeAt(b.x, b.z, 0.3); this.snd('stomp'); }
      }
      if (b.cd <= 0) {
        if (near) { b.state = 'punch'; b.t = 0; this.snd('warn'); }
        else if (dist < 110) { b.state = 'aim'; b.t = 0; b.aim.set(m.x, m.height * 0.5, m.z); this.snd('warn'); }
      }
    } else if (b.state === 'aim') {
      // a thin red line shows where the laser will hit, so you can dodge
      b.aim.lerp(new THREE.Vector3(m.x, m.height * 0.5, m.z), Math.min(1, dt * 2.5));
      if (b.t > 1.3) { b.state = 'fire'; b.t = 0; this.snd('laser'); }
    } else if (b.state === 'fire') {
      for (const u of this.units) if (u.monster && u.up && Math.hypot(b.aim.x - u.x, b.aim.z - u.z) < u.radius + 2.5) this.hurtMonster(u, 14 * MONSTER_HP * dt * 2.2, null);
      for (const bd of this.buildings) if (bd.alive && bd.fall < 0 && boxDist(b.aim.x, b.aim.z, bd) < 3) this.hitBuilding(bd, 150 * dt, b.aim.x, b.aim.z, null);
      if (b.t > 0.8) { b.state = 'walk'; b.cd = rand(3, 5); }
    } else if (b.state === 'punch') {
      if (b.t > 0.55 && b.t - dt <= 0.55) {
        this.snd('punch');
        this.shakeAt(b.x, b.z, 0.6);
        if (dist < 15 + m.radius) {
          this.hurtMonster(m, 12 * MONSTER_HP, null);
          // knocked back
          m.x += (dx / dist) * 6;
          m.z += (dz / dist) * 6;
        }
      }
      if (b.t > 1) { b.state = 'walk'; b.cd = rand(1.5, 2.5); }
    }
  }

  private poseBoss(b: Boss) {
    if (b.state === 'dead') {
      b.beam.visible = false;
      b.mesh.rotation.x = Math.min(1.5, b.deadT * b.deadT * 0.25);
      b.mesh.position.y = -Math.max(0, b.deadT - 2) * 6;
      if (b.deadT > 5 && b.mesh.parent) this.scene.remove(b.mesh);
      return;
    }
    if (b.state === 'fire' && Math.random() < 0.6) this.fire.spawn({ x: b.aim.x + rand(-1, 1), y: rand(0.5, 3), z: b.aim.z + rand(-1, 1), vy: 6, size: 1.4, life: 0.5, color: '#ff4050' });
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
      const eater = this.units.find((u) => u.monster && u.up && Math.hypot(f.x - u.x, f.z - u.z) < u.radius + 2.5);
      if (eater) {
        f.alive = false;
        this.scene.remove(f.mesh);
        const heal = Math.round(eater.maxHp * 0.25);
        eater.hp = Math.min(eater.maxHp, eater.hp + heal);
        this.snd('eat', eater.id);
        this.emit({ k: 'pop', x: f.x, y: 4, z: f.z, text: `🍩 +${heal} HP`, color: '#7aff8a', who: eater.id });
      } else if (f.t > 25) {
        f.alive = false;
        this.scene.remove(f.mesh);
      }
    }
    this.foods = this.foods.filter((f) => f.alive);
  }

  private updateCamera(dt: number, turn: number) {
    const me = this.me;
    this.camYaw += turn * dt * 2.2;
    let tx = 0, ty = 10, tz = 0, D = 40, pitch = 0.6;
    if (me && me.monster) {
      const S = me.shownScale;
      const H = 8 * S;
      D = 22 + H * 1.5 + (me.slamT >= 0 ? 10 : 0) + me.downAnim * 6;
      pitch = 0.52 + me.level * 0.04;
      // look a little past the monster so it does not block the view as it grows
      const ahead = H * 0.45;
      tx = me.x - Math.sin(this.camYaw) * ahead; ty = H * 0.55 + me.y * 0.5; tz = me.z - Math.cos(this.camYaw) * ahead;
    } else if (me) {
      if (me.role === 'jet' && me.up) this.camYaw += angDiff(me.face + Math.PI, this.camYaw) * Math.min(1, dt * 2.5);
      const ahead = me.role === 'tank' ? 4 : 8;
      tx = me.x - Math.sin(this.camYaw) * ahead; tz = me.z - Math.cos(this.camYaw) * ahead;
      if (me.role === 'tank') { ty = 3; D = 26; pitch = 0.42; }
      else if (me.role === 'heli') { ty = me.y - 4; D = 26; pitch = 0.4; }
      else { ty = me.y - 6; D = 30; pitch = 0.28; }
      if (!me.up) { D += 14; pitch += 0.2; }
    }
    const cx = tx + Math.sin(this.camYaw) * Math.cos(pitch) * D;
    const cy = ty + Math.sin(pitch) * D;
    const cz = tz + Math.cos(this.camYaw) * Math.cos(pitch) * D;
    this.shake *= Math.exp(-dt * 6);
    const k = Math.min(this.shake, 2.5);
    this.camera.position.set(cx + rand(-1, 1) * k, cy + rand(-1, 1) * k, cz + rand(-1, 1) * k);
    this.camera.lookAt(tx, ty, tz);
    // keep the shadow box around the player
    const gx = me ? me.x : tx, gz = me ? me.z : tz;
    this.sun.position.set(gx + 60, 120, gz + 40);
    this.sun.target.position.set(gx, 0, gz);
    this.fill.position.copy(this.camera.position);
    this.fill.target.position.set(tx, ty, tz);
  }

  // ---------- network: the host packs, the friends unpack ----------
  takeSnap(): Snap {
    for (const [i, [fx, fz]] of this.hitQueue) this.fx.push(['h', i, r1(this.buildings[i].hp), fx, fz]);
    this.hitQueue.clear();
    const fx = this.fx;
    this.fx = [];
    const b = this.boss;
    return {
      g: [r2(this.time), this.smashed, this.alert, this.over ? 1 : 0, this.winner === 'monster' ? 1 : this.winner === 'army' ? 2 : 0],
      u: this.units.map((u) => [u.id, r1(u.x), r1(u.y), r1(u.z), r2(u.face), Math.ceil(u.hp), u.maxHp, Math.floor(u.rage), u.level, r1(u.downT), u.score,
        r2(u.punchT), r2(u.stompT), r2(u.fireT), u.slamT >= 0 ? 1 : 0, r2(u.roarT), u.hurtT > 0 ? 1 : 0, u.punchArm, r2(u.tur), u.combo, u.boostT > 0 ? 1 : 0, r2(u.bank), u.safeT > 0 ? 1 : 0, u.kos, u.outs, r1(u.ultra)]),
      a: this.tanks.map((t) => [t.id, r1(t.x), r1(t.z), r2(t.ang), r2(t.tur)]),
      h: this.helis.map((h) => [h.id, r1(h.x), r1(h.y), r1(h.z), r2(h.ry), h.dead ? 1 : 0]),
      j: this.jets.map((j) => [j.id, r1(j.x), r1(j.y), r1(j.z), r1(j.vx), r1(j.vz)]),
      s: this.shots.map((s) => [s.id, s.kind === 'shell' ? 0 : s.kind === 'missile' ? 1 : 2, r1(s.p.x), r1(s.p.y), r1(s.p.z), r1(s.v.x), r1(s.v.y), r1(s.v.z)]),
      f: this.foods.map((f) => [f.id, r1(f.x), r1(f.z)]),
      c: this.props.flatMap((p, i) => (p.alive && p.car ? [[i, r1(p.x), r1(p.z), r2(p.mesh.rotation.y)]] : [])),
      b: b ? [r1(b.x), r1(b.z), r2(b.ang), Math.ceil(b.hp), b.max, BOSS_STATES.indexOf(b.state), r2(b.t), r1(b.aim.x), r1(b.aim.y), r1(b.aim.z), r2(b.walk), r2(b.deadT), b.flash > 0 ? 1 : 0] : null,
      ...(this.titan ? { ti: [r1(this.titan.x), r1(this.titan.z), r2(this.titan.ang), Math.ceil(this.titan.hp), this.titan.max, TITAN_STATES.indexOf(this.titan.state), r2(this.titan.t), r2(this.titan.walk), this.titan.flash > 0 ? 1 : 0] } : {}),
      ...(this.thrown.length ? { th: this.thrown.map((t) => [t.id, THROW_KINDS.indexOf(t.kind), t.src, t.held && t.by ? t.by.id : -1, r1(t.p.x), r1(t.p.y), r1(t.p.z), r1(t.half)]) } : {}),
      fx,
    };
  }

  private snapT = 0;
  private titanTo = { x: 0, z: 0 };
  /** One-time effects sent on their own (snapshots can be lost on the fast lane; these mustn't be). */
  applyFxList(list: unknown[][]) {
    for (const f of list) if (Array.isArray(f)) this.applyFx(f);
  }

  applySnap(s: Snap) {
    this.snapT = 0;
    const [time, smashed, alert, over, win] = s.g;
    this.time = time;
    this.smashed = smashed;
    this.alert = alert;
    this.over = over === 1;
    this.winner = win === 1 ? 'monster' : win === 2 ? 'army' : null;
    for (const a of s.u) {
      const u = this.units.find((x) => x.id === a[0]);
      if (!u) continue;
      const jump = Math.hypot(a[1] - u.tx, a[3] - u.tz) > 30;
      u.tx = a[1]; u.ty = a[2]; u.tz = a[3]; u.tface = a[4];
      if (jump) { u.x = u.px = u.tx; u.z = u.pz = u.tz; u.y = u.ty; u.face = u.tface; }
      u.hp = a[5]; u.maxHp = a[6]; u.rage = a[7];
      if (a[8] !== u.level) { u.level = a[8]; u.scale = SCALES[u.level]; }
      u.downT = a[9]; u.score = a[10]; u.punchT = a[11]; u.stompT = a[12]; u.fireT = a[13]; u.slamT = a[14] ? 0 : -1;
      if (a[15] > u.roarT) u.roarT = a[15];
      u.hurtT = a[16] ? 0.1 : 0; u.punchArm = a[17]; u.tur = a[18]; u.combo = a[19]; u.boostT = a[20] ? 0.1 : 0; u.bank = a[21];
      u.safeT = a[22] ? 0.1 : 0; u.kos = a[23]; u.outs = a[24]; u.ultra = a[25] ?? 0;
    }
    // the AI army, shots and donuts: make, move or remove to match the host
    this.syncList(this.tanks, s.a, (a) => {
      const { mesh, turret } = this.makeTank(a[1], a[2]);
      return { id: a[0], x: a[1], z: a[2], tx: 0, tz: 0, ang: a[3], tur: a[4], cd: 0, mesh, turret, alive: true };
    }, (t, a) => { t.x = a[1]; t.z = a[2]; t.ang = a[3]; t.tur = a[4]; }, (t) => this.scene.remove(t.mesh));
    this.syncList(this.helis, s.h, (a) => {
      const { mesh, rotor } = this.makeHeli();
      return { id: a[0], x: a[1], y: a[2], z: a[3], orbit: 0, dir: 1, rad: 0, cd: 0, mesh, rotor, alive: true, fallV: 0, dead: !!a[5], ry: a[4] };
    }, (h, a) => { h.x = a[1]; h.y = a[2]; h.z = a[3]; h.ry = a[4]; h.dead = !!a[5]; }, (h) => this.scene.remove(h.mesh));
    this.syncList(this.jets, s.j, (a) => {
      const mesh = this.makeJet();
      return { id: a[0], x: a[1], y: a[2], z: a[3], vx: a[4], vz: a[5], bombs: 0, mesh, alive: true };
    }, (j, a) => { j.x = a[1]; j.y = a[2]; j.z = a[3]; j.vx = a[4]; j.vz = a[5]; }, (j) => this.scene.remove(j.mesh));
    this.syncList(this.shots, s.s, (a) => {
      const kind = (['shell', 'missile', 'bomb'] as const)[a[1]];
      return { id: a[0], kind, p: new THREE.Vector3(a[2], a[3], a[4]), v: new THREE.Vector3(a[5], a[6], a[7]), mesh: this.makeShot(kind), alive: true, dmg: 0, life: 8, by: null, target: null };
    }, (sh, a) => { sh.p.set(a[2], a[3], a[4]); sh.v.set(a[5], a[6], a[7]); }, (sh) => this.scene.remove(sh.mesh));
    this.syncList(this.foods, s.f, (a) => ({ id: a[0], x: a[1], z: a[2], mesh: this.makeFood(a[1], a[2]), alive: true, t: 0 }), () => {}, (f) => this.scene.remove(f.mesh));
    for (const c of s.c) {
      const p = this.props[c[0]];
      if (!p || !p.alive) continue;
      p.tx = c[1]; p.tz = c[2];
      if (Math.hypot(p.x - p.tx, p.z - p.tz) > 12) { p.x = p.tx; p.z = p.tz; }
      p.mesh.rotation.y = c[3];
    }
    if (s.b) {
      const b = s.b;
      if (!this.boss) { this.boss = this.makeBoss(b[0], b[1]); this.bossSpawned = true; }
      const bo = this.boss;
      bo.x = b[0]; bo.z = b[1]; bo.ang = b[2]; bo.hp = b[3]; bo.max = b[4]; bo.state = BOSS_STATES[b[5]]; bo.t = b[6];
      bo.aim.set(b[7], b[8], b[9]); bo.walk = b[10]; bo.deadT = b[11]; bo.flash = b[12] ? 0.1 : 0;
    }
    if (s.ti) {
      const [x, z, ang, hp, max, st, t, walk, flash] = s.ti;
      if (!this.titan) this.titan = { x, z, ang, hp, max, state: TITAN_STATES[st], t, walk, flash };
      Object.assign(this.titan, { ang, hp, max, state: TITAN_STATES[st], t, walk, flash: flash ? 0.1 : 0 });
      this.titanTo = { x, z };
    }
    this.syncList(this.thrown, s.th ?? [], (a) => ({
      id: a[0], kind: THROW_KINDS[a[1]], src: a[2], mesh: this.makeThrown(THROW_KINDS[a[1]], a[2]), by: null, held: false,
      p: new THREE.Vector3(a[4], a[5], a[6]), v: new THREE.Vector3(a[4], a[5], a[6]), spin: 0, size: 2, half: a[7], dmg: 0, pierce: 0, hits: new Set<Building>(), life: 9, alive: true,
    }), () => {}, (t) => this.scene.remove(t.mesh));
    for (const a of s.th ?? []) {
      const t = this.thrown.find((o) => o.id === a[0]);
      if (!t) continue;
      t.held = a[3] >= 0;
      t.by = this.units.find((u) => u.id === a[3]) ?? null;
      t.v.set(a[4], a[5], a[6]); // on a friend's screen `v` is where the host says it is
    }
    for (const f of s.fx) this.applyFx(f);
  }

  private syncList<T extends { id: number; mesh: THREE.Object3D }>(list: T[], data: number[][], make: (a: number[]) => T, set: (t: T, a: number[]) => void, drop: (t: T) => void) {
    const byId = new Map(list.map((t) => [t.id, t]));
    const keep: T[] = [];
    for (const a of data) {
      let t = byId.get(a[0]);
      if (t) { byId.delete(a[0]); set(t, a); } else t = make(a);
      keep.push(t);
    }
    for (const t of byId.values()) drop(t);
    list.length = 0;
    list.push(...keep);
  }

  private applyFx(f: unknown[]) {
    const n = (i: number) => f[i] as number;
    switch (f[0]) {
      case 's': { const who = n(2); if (who < 0 || who === this.meId) play(f[1] as Sound); break; }
      case 'k': this.shakeAt(n(1), n(2), n(3)); break;
      case 'e': this.events.push(f[1] as WorldEvent); break;
      case 'h': {
        const b = this.buildings[n(1)];
        if (b && b.alive && b.fall < 0) { b.hp = n(2); this.hitFx(b, 20, n(3), n(4)); }
        break;
      }
      case 'c': { const b = this.buildings[n(1)]; if (b && b.alive && b.fall < 0) this.collapseFx(b, n(2), n(3)); break; }
      case 'r': {
        const b = this.buildings[n(1)];
        if (!b) break;
        if (b.fall >= 0 && b.alive) { b.alive = false; this.scene.remove(b.mesh); }
        if (!b.alive) this.rebuild(b);
        break;
      }
      case 'p': { const p = this.props[n(1)]; if (p?.alive) this.crushFx(p); break; }
      case 'q': { const p = this.props[n(1)]; if (p && !p.alive) this.propBack(p); break; }
      case 'l': this.takeAway(n(1) ? 'building' : 'car', n(2)); break;
      case 'x': this.explode(n(1), n(2), n(3), n(4)); break;
      case 'g': this.ring(n(1), n(2), n(3), f[4] as string, n(5), n(6)); break;
      case 'b': this.bolt(new THREE.Vector3(n(1), n(2), n(3)), new THREE.Vector3(n(4), n(5), n(6))); break;
      case 'z': { const u = this.units.find((x) => x.id === n(1)); if (u) { this.sparkBurst(u); this.flash(u.x, u.height, u.z, 3); } break; }
      case 'm': this.fire.spawn({ x: n(1), y: 2.5, z: n(2), size: 1.2, life: 0.2, color: '#fff0a0' }); break;
    }
  }

  /** A friend's screen between messages from the host: glide everything toward where it should be. */
  private mirrorStep(dt: number) {
    this.snapT += dt;
    this.time += dt;
    const k = Math.min(1, dt * 12);
    for (const u of this.units) {
      u.x += (u.tx - u.x) * k;
      u.y += (u.ty - u.y) * k;
      u.z += (u.tz - u.z) * k;
      u.face += angDiff(u.tface, u.face) * k;
      if (u.punchT > 0) u.punchT -= dt;
      if (u.stompT > 0) u.stompT -= dt;
    }
    for (const t of this.tanks) {
      t.mesh.position.lerp(new THREE.Vector3(t.x, 0, t.z), k);
      t.mesh.rotation.y = t.ang;
      t.turret.rotation.y = t.tur;
    }
    for (const h of this.helis) {
      h.mesh.position.lerp(new THREE.Vector3(h.x, h.y, h.z), k);
      h.mesh.rotation.set(h.dead ? 0 : 0.15, h.ry, 0);
      h.rotor.rotation.y += dt * 30;
    }
    for (const j of this.jets) {
      j.x += j.vx * dt; j.z += j.vz * dt;
      j.mesh.position.set(j.x, j.y, j.z);
      j.mesh.rotation.y = Math.atan2(j.vx, j.vz);
    }
    for (const s of this.shots) {
      if (s.kind !== 'missile') s.v.y -= 20 * dt;
      s.p.addScaledVector(s.v, dt);
      s.mesh.position.copy(s.p);
      if (s.kind === 'missile') {
        s.mesh.lookAt(s.p.clone().add(s.v));
        if (Math.random() < 0.7) this.dust.spawn({ x: s.p.x, y: s.p.y, z: s.p.z, size: 0.5, life: 0.7, color: '#ddd' });
      }
    }
    for (const f of this.foods) {
      f.t += dt;
      f.mesh.position.y = 2 + Math.sin(f.t * 3) * 0.5;
      f.mesh.rotation.y += dt * 2;
    }
    for (const p of this.props) {
      if (!p.alive || !p.car) continue;
      p.x += (p.tx - p.x) * k;
      p.z += (p.tz - p.z) * k;
      p.mesh.position.set(p.x, 0, p.z);
    }
    if (this.titan) {
      this.titan.x += (this.titanTo.x - this.titan.x) * k;
      this.titan.z += (this.titanTo.z - this.titan.z) * k;
      this.titan.t += dt;
    }
    for (const t of this.thrown) t.p.lerp(t.v, k);
    if (this.boss) {
      const b = this.boss;
      if (b.state === 'dead') b.deadT += dt;
      else b.t += dt;
    }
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
    this.titanModel?.dispose();
    for (const b of this.buildings) if (!b.mesh.parent) this.scene.add(b.mesh);
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.InstancedMesh).isInstancedMesh) {
        m.geometry?.dispose();
        const mt = m.material;
        if (Array.isArray(mt)) mt.forEach((x) => x.dispose());
        else mt?.dispose();
      }
      const sp = o as THREE.Sprite;
      if (sp.isSprite) { sp.material.map?.dispose(); sp.material.dispose(); }
    });
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
  }
}
