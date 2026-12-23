// Mythmash Academy's drawing: the zone and its scenery, every student in their robe and class gear, the
// teachers, enemies, beasts, turrets, shots and effects, and the camera (over the shoulder, or a slow
// cinematic sweep during the story).
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { animate, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import { BEASTS, CLASSES, ENEMIES, NPC_LINES, Z, type BeastId, type ZoneId } from './data';
import {
  NPC_LOOKS, buildAirship, buildArch, buildArenaGate, buildBeast, buildBench, buildBoard, buildCircle, buildClouds,
  buildCritter, buildDummy, buildEgg, buildGearProp, buildRingProp, buildTargetProp,
  buildColossus, buildColumn, buildDock, buildFire, buildFlag, buildGate, buildGuardian, buildHall, buildHeartstone,
  buildIsland, buildIslet, buildLamp, buildNpc, buildPad, buildPen, buildRuinBlock, buildRunePillar, buildShade,
  buildShadowKnight, buildStables, buildStand, buildStudent, buildSweeper, buildTempleBack, buildTempleWall,
  buildThornling, buildTower, buildTree, buildTrophy, buildTurret, buildVesper, buildWaterfall, glowTex, kindMat,
  mat, mesh, skyTexture, texBox, toon, type BeastModel, type Monster, type Student,
} from './models';
import { BS, ES, PR, PROJ, TS } from './sim';
import { World, blinkLeft, blinkOn, ventState } from './world';
import { AFFIXES, MARKS } from './underhall';
import {
  buildAshMage, buildCinderling, buildFirstFlame, buildHusk, buildLampStand, buildMemory, buildMine, buildPortal, buildStairsDown, buildVent,
  buildWarden, buildWisp, markSprite,
} from './ember-models';
void NPC_LINES;

export interface ShownP {
  id: number; me: boolean; name: string; look: Character; cls: number; robe: number;
  x: number; y: number; z: number; yaw: number; pitch: number; hp: number; max: number; down: boolean; swing: number; flags: number;
}

interface PersonV { st: Student; key: string; tag: THREE.Sprite | null; bar: THREE.Sprite | null; barV: number; lastSwing: number; swingT: number; px: number; pz: number; speed: number; pos: THREE.Vector3; yaw: number; bubble: THREE.Mesh; trail: THREE.Mesh; ranged: boolean }
interface EnemyV { kind: number; m: Monster | null; rig: Rig | null; bar: THREE.Sprite | null; barV: number; lastAtk: number; atkT: number; pos: THREE.Vector3; yaw: number; px: number; pz: number; speed: number; root: THREE.Group; spawnT: number; tag: THREE.Sprite | null; mark: number; badge: THREE.Sprite | null; ice: THREE.Mesh | null; plates: THREE.Object3D[]; aff: number }
interface PetV { b: number; scale: number; m: BeastModel; pos: THREE.Vector3; yaw: number; px: number; pz: number; speed: number; lastAct: number; actT: number }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'puff' | 'text' | 'ring' | 'boom' | 'beam' | 'flash' | 'wave'; vx?: number; vy?: number; vz?: number; s?: number; grow?: number }
export interface Cam { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }
export interface Cine { px: number; py: number; pz: number; lx: number; ly: number; lz: number }

const SHARPNESS = [2, 1.5, 1.25, 1, 0.8, 0.65];
const PROJ_COLORS: Record<string, string> = { bolt: '#c08aff', spark: '#4ae8e0', note: '#ff7ad0', arrow: '#e8d8b0', orb: '#d050ff', rock: '#8a7a6a', bomb: '#3a3a44', turret: '#ff9a3a', hawk: '#ffe27a', ember: '#ff7a1a' };

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
  world: World | null = null;
  zone: ZoneId | -1 = -1;
  private zoneG: THREE.Group | null = null;
  private lights: THREE.Object3D[] = [];
  private sun: THREE.DirectionalLight | null = null;
  private people = new Map<number, PersonV>();
  private enemies = new Map<number, EnemyV>();
  private pets = new Map<number, PetV>();
  private turrets = new Map<number, THREE.Group>();
  private npcs: { id: string; rig: Rig; x: number; z: number; a: number; tag: THREE.Sprite }[] = [];
  private projMeshes: THREE.Mesh[] = [];
  private projGeo: Record<string, THREE.BufferGeometry> = {};
  private projMat: Record<string, THREE.Material> = {};
  private fx: Fx[] = [];
  private spare: THREE.Mesh[] = [];
  private flashes: { l: THREE.PointLight; until: number }[] = [];
  private outline: OutlineEffect;
  private shadows: boolean;
  private quality = 0;
  private slowT = 0;
  private useOutline = true;
  private puffGeo = new THREE.SphereGeometry(1, 6, 4);
  private ringGeo = new THREE.RingGeometry(0.85, 1, 48).rotateX(-Math.PI / 2);
  private boomGeo = new THREE.SphereGeometry(1, 18, 12);
  // things that move in the zone
  private sweepers: { g: THREE.Group; spin: number; phase: number }[] = [];
  private blinks: { m: THREE.Mesh; group: 0 | 1 }[] = [];
  private spinners: THREE.Object3D[] = [];
  private bobbers: { o: THREE.Object3D; y: number; ph: number }[] = [];
  private flames: THREE.Object3D[] = [];
  private falls: THREE.Mesh[] = [];
  private crowds: THREE.Object3D[] = [];
  private cloths: THREE.Mesh[] = [];
  private props: THREE.Object3D[] = [];
  private airship: THREE.Object3D | null = null;
  private heart: THREE.Group | null = null;
  private trophy: THREE.Object3D | null = null;
  private egg: THREE.Object3D | null = null;
  /** How full the Golden Egg's health is (Egg Guard), 0 to 1. */
  eggFrac = 1;
  private door: THREE.Object3D | null = null;
  private runes: THREE.Group[] = [];
  private griffin: { m: BeastModel; vines: THREE.Group; y: number } | null = null;
  private warnRings: { m: THREE.Mesh; until: number; secs: number }[] = [];
  private vents: THREE.Group[] = [];
  private lamps: THREE.Object3D[] = [];
  private portal: THREE.Object3D | null = null;
  private wells: { g: THREE.Group; until: number }[] = [];
  time = 0;
  /** The host's clock, for the moving bits in the Tourney. */
  clock = 0;
  fov = 62;
  runesLit = 0;
  doorOpen = false;
  calm = 0;
  tamed = false;
  heartFrac = 1;

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.quality = SHARPNESS.findIndex((r) => r <= Math.min(phone ? 1.5 : 1.75, devicePixelRatio));
    if (this.quality < 0) this.quality = SHARPNESS.length - 1;
    this.renderer.setPixelRatio(Math.min(SHARPNESS[this.quality], devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.shadows = !phone;
    this.renderer.shadowMap.enabled = this.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.add(this.camera);
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffd080, 0, 8); this.scene.add(l); this.flashes.push({ l, until: 0 }); }
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.0045 : 0.0032, defaultColor: [0.08, 0.06, 0.12], defaultAlpha: 1 });
    for (const k of PROJ) {
      this.projGeo[k] = k === 'arrow' || k === 'turret' ? new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5).rotateX(Math.PI / 2)
        : k === 'hawk' ? new THREE.ConeGeometry(0.45, 2.2, 4).rotateX(Math.PI / 2).scale(1.6, 0.35, 1)
        : k === 'rock' ? new THREE.DodecahedronGeometry(0.8, 0) : k === 'bomb' ? new THREE.SphereGeometry(0.25, 10, 8) : k === 'note' ? new THREE.OctahedronGeometry(0.22) : new THREE.SphereGeometry(k === 'orb' ? 0.32 : k === 'ember' ? 0.24 : 0.18, 10, 8);
      this.projMat[k] = k === 'rock' ? kindMat('rock') : k === 'bomb' ? mat('#2a2a34', 0.5) : toon({ color: PROJ_COLORS[k], emissive: PROJ_COLORS[k], emissiveIntensity: 1.6 });
    }
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- building a zone ----------
  lesson = -1;
  floor = 0;
  setZone(zone: ZoneId, lesson = -1, floor = 0) {
    if (zone === this.zone && lesson === this.lesson && floor === this.floor) return;
    this.floor = floor;
    this.zone = zone;
    this.lesson = lesson;
    if (this.zoneG) {
      this.scene.remove(this.zoneG);
      this.zoneG.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && !m.userData.keep) m.geometry.dispose(); });
    }
    for (const l of this.lights) this.scene.remove(l);
    this.lights = [];
    for (const v of this.enemies.values()) this.scene.remove(v.root);
    this.enemies.clear();
    for (const t of this.turrets.values()) this.scene.remove(t);
    this.turrets.clear();
    this.sweepers = []; this.blinks = []; this.spinners = []; this.bobbers = []; this.flames = []; this.falls = []; this.crowds = []; this.cloths = []; this.props = [];
    this.npcs = []; this.runes = []; this.griffin = null; this.airship = null; this.heart = null; this.trophy = null; this.egg = null; this.door = null;
    for (const w of this.warnRings) this.scene.remove(w.m);
    for (const w of this.wells) this.scene.remove(w.g);
    this.warnRings = []; this.wells = []; this.vents = []; this.lamps = []; this.portal = null;
    this.runesLit = 0; this.doorOpen = false; this.calm = 0; this.tamed = false; this.heartFrac = 1;
    const w = new World(zone, lesson, floor);
    this.world = w;
    const g = new THREE.Group();
    this.zoneG = g;
    this.scene.add(g);
    this.light(zone);
    // ground pieces
    const heartSpot = w.spots.find((s) => s.t === 'heartstone');
    for (const d of w.discs) {
      if (d.k === 'tower' || d.k === 'pillar') continue;
      if (heartSpot && Math.hypot(d.x - heartSpot.x, d.z - heartSpot.z) < 0.1 && d.r < 2.5) continue;
      if (d.r >= 8 && d.k !== 'plaza') {
        const isl = buildIsland(d.r, d.k === 'jungle' ? 'jungle' : d.k === 'jade' ? 'jade' : d.k === 'ember' ? 'ember' : 'grass', Math.min(30, d.r * 0.7), Math.round(d.r * 3 + d.x));
        isl.position.set(d.x, d.y1, d.z);
        g.add(isl);
      } else if (d.k === 'plaza') {
        const geo = new THREE.CylinderGeometry(d.r, d.r, 0.3, 48);
        const uv = geo.attributes.uv as THREE.BufferAttribute, pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 4, pos.getZ(i) / 4);
        const m = mesh(geo, kindMat('plaza'), d.x, d.y1 - 0.15, d.z);
        g.add(m);
        const rim = mesh(new THREE.TorusGeometry(d.r, 0.12, 6, 64).rotateX(Math.PI / 2), mat('#f0c040', 0.3, 0.8), d.x, d.y1, d.z);
        g.add(rim);
      } else {
        const h = Math.min(d.y1 - d.y0, 6);
        const m = mesh(new THREE.CylinderGeometry(d.r, d.r * (d.k === 'course' ? 0.9 : 1.1), h, 24), kindMat(d.k === 'stone' ? 'rock' : d.k), d.x, d.y1 - h / 2, d.z);
        g.add(m);
        if (d.k === 'course') g.add(mesh(new THREE.ConeGeometry(d.r * 0.9, 3, 12).rotateX(Math.PI), kindMat('rock'), d.x, d.y1 - h - 1.5, d.z));
      }
    }
    for (const b of w.boxes) {
      if (b.k === 'hidden' || b.nodraw) continue;
      const bw = b.x1 - b.x0, bh = b.y1 - b.y0, bd = b.z1 - b.z0;
      const m = texBox(bw, bh, bd, kindMat(b.k), b.k === 'course' ? 4 : 3);
      m.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
      if (b.k === 'course' && bh >= 1.5) {
        // a gold edge stripe on the course
        for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.2, 0.25, bd), mat('#ffd040', 0.4, 0.6), m.position.x + (bw / 2) * s, b.y1 + 0.12, m.position.z));
      }
    }
    for (const r of w.ramps) {
      if (r.axis === 'x') {
        const len = Math.hypot(r.x1 - r.x0, r.b - r.a), ang = Math.atan2(r.b - r.a, r.x1 - r.x0);
        const m = texBox(len, 0.5, r.z1 - r.z0, kindMat(r.k), 4);
        m.position.set((r.x0 + r.x1) / 2, (r.a + r.b) / 2 - 0.25, (r.z0 + r.z1) / 2);
        m.rotation.z = ang;
        m.castShadow = m.receiveShadow = true;
        g.add(m);
        continue;
      }
      const len = Math.hypot(r.z1 - r.z0, r.b - r.a), ang = Math.atan2(r.b - r.a, r.z1 - r.z0);
      const m = texBox(r.x1 - r.x0, 0.5, len, kindMat(r.k), 4);
      m.position.set((r.x0 + r.x1) / 2, (r.a + r.b) / 2 - 0.25, (r.z0 + r.z1) / 2);
      m.rotation.x = -ang;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    for (const s of w.sweepers) { const sw = buildSweeper(s.len); sw.position.set(s.x, s.y, s.z); g.add(sw); this.sweepers.push({ g: sw, spin: s.spin, phase: s.phase }); }
    for (const b of w.blinks) {
      const m = mesh(new THREE.BoxGeometry(b.s - 0.15, 0.5, b.s - 0.15), toon({ color: b.group ? '#ffb05a' : '#6adcff', transparent: true }), b.x, b.y - 0.25, b.z);
      g.add(m);
      this.blinks.push({ m, group: b.group });
    }
    for (const p of w.pads) { const pd = buildPad(); pd.position.set(p.x, p.y, p.z); g.add(pd); this.collect(pd); }
    for (const v of w.vents) { const o = buildVent(v.r); o.position.set(v.x, 0, v.z); g.add(o); this.vents.push(o); }
    for (const sp of w.spots) this.addSpot(g, sp);
    // a sea of clouds below and big ones around
    const clouds = buildClouds(zone * 31 + 7, zone === Z.siege ? '#e8a8c8' : zone === Z.under ? '#6a3a44' : '#ffffff');
    g.add(clouds);
  }

  private collect(o: THREE.Object3D) {
    o.traverse((c) => {
      if (c.name === 'spin') this.spinners.push(c);
      else if (c.name === 'bob') this.bobbers.push({ o: c, y: c.position.y, ph: Math.random() * 6 });
      else if (c.name === 'flame') this.flames.push(c);
      else if (c.name === 'fall') this.falls.push(c as THREE.Mesh);
      else if (c.name === 'crowd') this.crowds.push(c);
      else if (c.name === 'cloth') this.cloths.push(c as THREE.Mesh);
      else if (c.name === 'prop') this.props.push(c);
    });
  }

  private addSpot(g: THREE.Group, sp: import('./world').Spot) {
    let o: THREE.Object3D | null = null;
    switch (sp.t) {
      case 'heartstone': o = buildHeartstone(); this.heart = o as THREE.Group; break;
      case 'tower': o = buildTower(sp.n ?? 0); o.rotation.y = sp.a ?? 0; break;
      case 'circle': o = buildCircle(sp.n ?? 0); break;
      case 'lamp': o = buildLamp(); break;
      case 'tree': o = buildTree(sp.n ?? 0, sp.s ?? 1); break;
      case 'jtree': o = buildTree(sp.n ?? 0, sp.s ?? 1, true); break;
      case 'bench': o = buildBench(); o.rotation.y = sp.a ?? 0; break;
      case 'islet': o = buildIslet(sp.s ?? 4, sp.n ?? 0); break;
      case 'dock': o = buildDock(); break;
      case 'airship': o = buildAirship(); o.rotation.y = sp.a ?? 0; this.airship = o; break;
      case 'stables': o = buildStables(); break;
      case 'pen': {
        o = buildPen();
        // the stable's beasts wait in the pen
        BEASTS.slice(0, 3).forEach((b, i) => { const bm = buildBeast(b.id); bm.root.position.set(Math.sin(i * 2.1) * 1.4, b.id === 'owl' ? 1.2 : 0, Math.cos(i * 2.1) * 1.4); bm.root.rotation.y = i * 2; o!.add(bm.root); });
        break;
      }
      case 'arena': o = buildArenaGate(); break;
      case 'dorm': o = buildHall('dorm'); break;
      case 'library': o = buildHall('library'); break;
      case 'board': o = buildBoard(); o.rotation.y = sp.a ?? 0; break;
      case 'npc': {
        const id = sp.c ?? 'orrin';
        const rig = buildNpc(id);
        rig.root.position.set(sp.x, sp.y, sp.z);
        rig.root.rotation.y = sp.a ?? 0;
        const tag = nameTag(NPC_LOOKS[id]?.name ?? id, '#ffe27a');
        tag.position.y = 1.75;
        rig.root.add(tag);
        g.add(rig.root);
        this.npcs.push({ id, rig, x: sp.x, z: sp.z, a: sp.a ?? 0, tag });
        return;
      }
      case 'fire': {
        o = buildFire(sp.s ?? 1);
        if (this.lights.length < 9 && this.zone !== Z.under) { const l = new THREE.PointLight('#ff7a3a', 12, 12, 1.8); l.position.set(sp.x, 1.5, sp.z); this.scene.add(l); this.lights.push(l); }
        break;
      }
      case 'ruinblock': o = buildRuinBlock(sp.s ?? 1); o.rotation.y = sp.a ?? 0; break;
      case 'waterfall': o = buildWaterfall(); o.rotation.y = sp.a ?? 0; break;
      case 'rune': { const r = buildRunePillar(sp.n ?? 0); this.runes[sp.n ?? 0] = r; o = r; break; }
      case 'griffin': {
        const m = buildBeast('griffin');
        m.root.scale.setScalar(1.7);
        m.root.rotation.y = sp.a ?? 0;
        const vines = new THREE.Group();
        for (let i = 0; i < 5; i++) { const v = mesh(new THREE.TorusGeometry(0.9 + i * 0.15, 0.06, 6, 20), mat('#3a8a2a', 0.9), 0, 0.5 + i * 0.25, 0); v.rotation.set(Math.PI / 2 + (i - 2) * 0.3, i * 0.6, 0); vines.add(v); }
        m.root.add(vines);
        m.root.position.set(sp.x, sp.y, sp.z);
        g.add(m.root);
        this.griffin = { m, vines, y: sp.y };
        return;
      }
      case 'gate': o = buildGate(); break;
      case 'templeWall': { o = buildTempleWall(); this.door = o.getObjectByName('door') ?? null; break; }
      case 'column': o = buildColumn(); break;
      case 'ecolumn': o = mesh(new THREE.CylinderGeometry(0.9, 1.05, 6, 10), kindMat('ember')); g.add(o); o.position.set(sp.x, 3, sp.z); return;
      case 'stairs': o = buildStairsDown(); break;
      case 'portal': o = buildPortal(); this.portal = o; break;
      case 'lampstand': o = buildLampStand(); this.lamps[sp.n ?? 0] = o; break;
      case 'memory': o = new THREE.Group(); o.add(buildMemory()); break;
      case 'upstairs': o = buildArch('UP', '#7a5a4a'); o.scale.setScalar(0.34); break;
      case 'templeBack': o = buildTempleBack(); break;
      case 'bridge': {
        o = new THREE.Group();
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) (o as THREE.Group).add(mesh(new THREE.BoxGeometry(0.5, 1, 0.5), kindMat('jade'), 3.2 * s, 0.5, -4 + i * 2.7));
        break;
      }
      case 'startArch': o = buildArch('START', '#4a8cff'); break;
      case 'exitArch': o = buildArch('EXIT', '#a96bff'); break;
      case 'egg': o = buildEgg(); this.egg = o; break;
      case 'finishArch': o = buildArch('FINISH', '#ff4a6a'); break;
      case 'trophy': o = buildTrophy(); this.trophy = o; break;
      case 'stand': o = buildStand(); o.rotation.y = sp.a ?? 0; break;
      case 'flag': o = buildFlag(sp.c ?? '#ff4a6a'); break;
    }
    if (!o) return;
    o.position.set(sp.x, sp.y, sp.z);
    g.add(o);
    this.collect(o);
  }

  private light(zone: ZoneId) {
    const L = {
      [Z.academy]: { sky: ['#4a90e0', '#a8d4ff', '#ffe8c8'], fog: '#cfe4ff', fd: 0.0042, sun: '#fff0d0', si: 2.7, hs: '#d8ecff', hg: '#7a8a5a', hi: 1.5 },
      [Z.ruins]: { sky: ['#5aa8e0', '#cdeee0', '#fff2c8'], fog: '#d8ecd8', fd: 0.0055, sun: '#fff0c0', si: 2.5, hs: '#e0ffe8', hg: '#5a6a3a', hi: 1.5 },
      [Z.tourney]: { sky: ['#2f7ae0', '#9ccaff', '#fff0d0'], fog: '#cfe4ff', fd: 0.003, sun: '#ffffff', si: 2.8, hs: '#e0f0ff', hg: '#6a7a8a', hi: 1.6 },
      [Z.siege]: { sky: ['#1a1040', '#6a2a5a', '#ff8a4a'], fog: '#5a2a4a', fd: 0.0075, sun: '#ff9a6a', si: 1.7, hs: '#9a7aff', hg: '#3a2030', hi: 1.15 },
      [Z.under]: { sky: ['#140a1a', '#3a1420', '#c8502a'], fog: '#2a1218', fd: 0.012, sun: '#ffd8c0', si: 1.9, hs: '#c0b4e0', hg: '#4a3440', hi: 1.5 },
      [Z.grounds]: { sky: ['#5a7ae8', '#b8c8ff', '#ffd8e8'], fog: '#d8dcff', fd: 0.0048, sun: '#fff4e0', si: 2.7, hs: '#e8e0ff', hg: '#6a8a5a', hi: 1.55 },
    }[zone];
    this.scene.background = skyTexture(L.sky[0], L.sky[1], L.sky[2]);
    this.scene.fog = new THREE.FogExp2(L.fog, L.fd);
    const hemi = new THREE.HemisphereLight(L.hs, L.hg, L.hi);
    this.scene.add(hemi);
    this.lights.push(hemi);
    const sun = new THREE.DirectionalLight(L.sun, L.si);
    sun.position.set(40, 70, 30);
    sun.castShadow = this.shadows;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.near = 5; sc.far = 220;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.lights.push(sun, sun.target);
    this.sun = sun;
    if (zone === Z.siege || zone === Z.academy) {
      const hl = new THREE.PointLight('#6ad8ff', zone === Z.siege ? 40 : 15, 26, 1.5);
      hl.position.set(0, 3.5, 0);
      this.scene.add(hl);
      this.lights.push(hl);
    }
    if (zone === Z.under) for (const [x, z] of [[0, 0], [11, -11], [-11, -11]]) { const l = new THREE.PointLight('#ffa870', 15, 24, 1.4); l.position.set(x, 5, z); this.scene.add(l); this.lights.push(l); }
    // a big soft sun disc in the sky
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(zone === Z.siege || zone === Z.under ? '#ff6a8a' : '#fff4c8'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    sunSprite.position.set(240, 170, 180);
    sunSprite.scale.set(140, 140, 1);
    this.scene.add(sunSprite);
    this.lights.push(sunSprite);
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = `${JSON.stringify(s.look)}|${s.cls}|${s.robe}|${s.name}`;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { this.scene.remove(v.st.rig.root); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const st = buildStudent(s.look, s.cls, s.robe);
        const tag = s.me ? null : nameTag(s.name, '#ffffff', `${CLASSES[s.cls]?.icon ?? ''} ${CLASSES[s.cls]?.name ?? ''}`);
        if (tag) { tag.position.y = 1.85; st.rig.root.add(tag); }
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), new THREE.MeshBasicMaterial({ color: '#7ab8ff', transparent: true, opacity: 0.22, depthWrite: false }));
        bubble.position.y = 0.7;
        bubble.scale.setScalar(0.85);
        bubble.visible = false;
        st.rig.root.add(bubble);
        const trail = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff9ad8', transparent: true, opacity: 0.6, depthWrite: false }));
        trail.position.y = 0.05;
        trail.visible = false;
        st.rig.root.add(trail);
        this.scene.add(st.rig.root);
        v = { st, key, tag, bar: null, barV: -1, lastSwing: s.swing, swingT: 1, px: s.x, pz: s.z, speed: 0, pos: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw, bubble, trail, ranged: CLASSES[s.cls]?.atk.kind === 'proj' };
        this.people.set(s.id, v);
      }
      if (!s.me) {
        const frac = Math.max(0, s.hp) / Math.max(1, s.max);
        const hv = Math.round(frac * 40);
        if (hv !== v.barV) {
          v.barV = hv;
          const fresh = healthBar(frac, frac > 0.5 ? '#5ad05a' : frac > 0.25 ? '#f0c43a' : '#e0443c');
          if (v.bar) { v.bar.material.map?.dispose(); v.bar.material.map = fresh.material.map; fresh.material.dispose(); }
          else { v.bar = fresh; v.bar.position.y = 1.6; v.st.rig.root.add(v.bar); }
        }
        v.bar!.visible = !s.down && frac < 0.999;
      }
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(3, v.swingT + dt / 0.32);
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(9, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      if (s.me) { v.pos.set(s.x, s.y, s.z); v.yaw = s.yaw; }
      else {
        const k = Math.min(1, dt * 12);
        v.pos.x += (s.x - v.pos.x) * k; v.pos.y += (s.y - v.pos.y) * k; v.pos.z += (s.z - v.pos.z) * k;
        let d = s.yaw - v.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        v.yaw += d * k;
      }
      const r = v.st.rig.root;
      r.position.copy(v.pos);
      r.rotation.set(s.down ? -Math.PI / 2 : 0, v.yaw, 0);
      if (s.down) r.position.y += 0.25;
      r.visible = true;
      v.bubble.visible = !!(s.flags & 1);
      v.trail.visible = !!(s.flags & 2);
      if (v.trail.visible) v.trail.rotation.y = this.time * 4;
      const pose = v.ranged ? (v.swingT < 1.4 ? { aim: s.pitch } : {}) : { swing: Math.min(1, v.swingT) };
      animate(v.st.rig, this.time, s.down ? 0 : v.speed, 0, pose);
      // the staff's orb glows brighter just after a spell
      const orb = v.st.rig.root.getObjectByName('orb');
      if (orb) orb.scale.setScalar(1 + Math.max(0, 1 - v.swingT) * 0.8);
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { this.scene.remove(v.st.rig.root); this.people.delete(id); }
  }

  personPos(id: number) { return this.people.get(id)?.pos ?? null; }

  // ---------- enemies ----------
  setEnemies(es: number[], dt: number) {
    const seen = new Set<number>();
    for (let i = 0; i < es.length; i += ES) {
      const id = es[i], k = es[i + 1], x = es[i + 2] / 100, y = es[i + 3] / 100, z = es[i + 4] / 100, yaw = es[i + 5] / 100, hp = es[i + 6], max = es[i + 7], atk = es[i + 8], state = es[i + 9], status = es[i + 10] ?? 0;
      const aff = (status >> 8) & 15;
      seen.add(id);
      let v = this.enemies.get(id);
      if (v && v.aff !== aff) { this.scene.remove(v.root); this.enemies.delete(id); v = undefined; }
      if (!v) {
        const def = ENEMIES[k];
        let m: Monster | null = null, rig: Rig | null = null;
        if (def.id === 'guardian') m = buildGuardian();
        else if (def.id === 'colossus') m = buildColossus();
        else if (def.id === 'thornling') m = buildThornling();
        else if (def.id === 'shade') m = buildShade();
        else if (def.id === 'shadowknight') rig = buildShadowKnight();
        else if (def.id === 'dummy') m = buildDummy();
        else if (def.id === 'critter') m = buildCritter(state);
        else if (def.id === 'target') m = buildTargetProp();
        else if (def.id === 'ring') m = buildRingProp();
        else if (def.id === 'gear') m = buildGearProp();
        else if (def.id === 'cinderling') m = buildCinderling();
        else if (def.id === 'ashmage') m = buildAshMage();
        else if (def.id === 'husk') m = buildHusk();
        else if (def.id === 'warden') m = buildWarden();
        else if (def.id === 'flame') m = buildFirstFlame();
        else if (def.id === 'wisp') m = buildWisp();
        else rig = buildVesper();
        const root = (m?.root ?? rig!.root) as THREE.Group;
        let tag: THREE.Sprite | null = null;
        if (!def.boss && !def.prop) {
          // a name and a health bar over regular enemies (bosses get the big bar at the top)
          tag = nameTag(aff ? `👑 ${AFFIXES[aff]} ${def.name}` : def.name, aff ? '#ffd45a' : '#ff9a9a');
          tag.scale.multiplyScalar(0.8);
          tag.position.y = def.h / root.scale.y + 0.5;
          root.add(tag);
        }
        root.position.set(x, y, z);
        this.scene.add(root);
        v = { kind: k, m, rig, bar: null, barV: -1, lastAtk: atk, atkT: 9, pos: new THREE.Vector3(x, y, z), yaw, px: x, pz: z, speed: 0, root, spawnT: 0, tag, mark: 0, badge: null, ice: null, plates: [], aff };
        const plates = v.plates;
        root.traverse((o) => { if (o.name === 'plate') plates.push(o); });
        this.enemies.set(id, v);
      }
      const def = ENEMIES[k];
      if (!def.boss && !def.prop) {
        const frac = Math.max(0, hp) / Math.max(1, max);
        const hv = Math.round(frac * 30);
        if (hv !== v.barV) {
          v.barV = hv;
          const fresh = healthBar(frac, '#e0443c');
          if (v.bar) { v.bar.material.map?.dispose(); v.bar.material.map = fresh.material.map; fresh.material.dispose(); }
          else { v.bar = fresh; v.bar.position.y = def.h / v.root.scale.y + 0.25; v.root.add(v.bar); }
        }
        v.bar!.visible = frac < 0.999;
      }
      if (atk !== v.lastAtk) { v.lastAtk = atk; v.atkT = 0; }
      v.atkT += dt;
      v.spawnT = Math.min(1, v.spawnT + dt * 2);
      const moved = Math.hypot(x - v.px, z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(8, moved) - v.speed) * Math.min(1, dt * 8);
      v.px = x; v.pz = z;
      const kk = Math.min(1, dt * 10);
      v.pos.x += (x - v.pos.x) * kk; v.pos.y += (y - v.pos.y) * kk; v.pos.z += (z - v.pos.z) * kk;
      let d = yaw - v.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      v.yaw += d * kk;
      v.root.position.copy(v.pos);
      v.root.rotation.y = v.yaw;
      const base = def.id === 'colossus' ? 2.9 : def.id === 'shadowknight' ? 1.18 : def.id === 'vesper' || def.id === 'friend' ? 1.12 : def.id === 'warden' ? 2 : def.id === 'flame' ? 1.15 : aff === 3 ? 1.9 : aff ? 1.35 : 1;
      v.root.scale.setScalar(base * (0.3 + 0.7 * v.spawnT));
      this.animMonster(v, state);
      this.showStatus(v, status, def.h, base);
    }
    for (const [id, v] of this.enemies) if (!seen.has(id)) { this.scene.remove(v.root); this.enemies.delete(id); }
  }

  /** Marks, ice, armor plates, fire and the First Flame's guard. */
  private showStatus(v: EnemyV, status: number, h: number, base: number) {
    const mark = status & 15, t = this.time;
    if (mark !== v.mark) {
      v.mark = mark;
      if (v.badge) { v.root.remove(v.badge); v.badge.material.dispose(); v.badge = null; }
      if (mark) { v.badge = markSprite(MARKS[mark - 1].icon, MARKS[mark - 1].color); v.badge.position.y = h / base + 0.95 / base; v.root.add(v.badge); }
    }
    if (v.badge) v.badge.scale.setScalar(((h > 3 ? 1.1 : 0.62) + Math.sin(t * 6) * 0.05) / base);
    const frozen = !!(status & 16);
    if (frozen && !v.ice) {
      v.ice = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#a8e4ff', transparent: true, opacity: 0.38, depthWrite: false }));
      v.ice.scale.set(0.75, (h / base) * 0.6, 0.75); v.ice.position.y = (h / base) * 0.5;
      v.root.add(v.ice);
    }
    if (v.ice) v.ice.visible = frozen;
    for (const p of v.plates) p.visible = !!(status & 128);
    if (status & 32 && Math.random() < 0.35) this.puff(v.pos.x, v.pos.y + h * 0.5, v.pos.z, 0xff7a1a, 1.4, 0.13);
    if (status & 64 && Math.random() < 0.15) this.puff(v.pos.x, v.pos.y + 0.3, v.pos.z, 0x9ad8ff, 0.8, 0.1);
    if (status & 128 && !v.plates.length && Math.random() < 0.2) this.puff(v.pos.x, v.pos.y + h * 0.6, v.pos.z, 0xc8d4e4, 1, 0.12);
    if (status & 4096 && Math.random() < 0.6) this.puff(v.pos.x + (Math.random() - 0.5) * 3, v.pos.y + Math.random() * 3, v.pos.z + (Math.random() - 0.5) * 3, 0xfff0a0, 0.6, 0.12);
  }

  private animMonster(v: EnemyV, state: number) {
    const t = this.time;
    const walk = Math.min(1, v.speed / 2);
    const atk = v.atkT < 0.5 ? Math.sin((v.atkT / 0.5) * Math.PI) : 0;
    if (v.m) {
      const m = v.m, id = ENEMIES[v.kind].id;
      m.root.traverse((o) => { if (o.name === 'flame') o.scale.set(1 + Math.sin(t * 13 + o.id) * 0.1, 1 + Math.sin(t * 9 + o.id) * 0.14, 1); });
      if (id === 'flame') {
        m.body.position.y = 0.3 + Math.sin(t * 2) * 0.2;
        m.body.rotation.set(Math.sin(t * 1.3) * 0.06 + atk * 0.2, 0, Math.sin(t * 1.7) * 0.08);
        m.extra.forEach((o, i) => { const a = t * 1.6 + i * 1.05; o.position.set(Math.sin(a) * 1.7, 1.6 + Math.sin(t * 2 + i) * 0.7, Math.cos(a) * 1.7); });
        return;
      }
      // a Cinderling about to pop swells up and flashes
      if (id === 'cinderling') m.body.scale.setScalar(state === 1 ? 1.25 + Math.sin(t * 40) * 0.18 : 1);
      if (m.kind === 'critter') {
        m.body.position.y = Math.abs(Math.sin(t * 12 + v.pos.x)) * 0.18 * walk;
        m.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.8 * walk; });
        m.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (0.3 + Math.sin(t * 14) * 0.5 * walk); });
        return;
      }
      if (m.kind === 'ring' || m.kind === 'gear') {
        m.body.position.y = Math.sin(t * 2.4 + v.pos.x) * 0.15;
        for (const e of m.extra) e.rotation.y = t * (m.kind === 'gear' ? 2 : 1.2);
        return;
      }
      if (m.kind === 'target') { m.head.scale.setScalar(1 + Math.max(0, 0.4 - v.spawnT * 0.4)); return; }
      if (m.kind === 'golem') {
        const p = t * 5;
        m.legs.forEach((l, i) => { l.rotation.x = Math.sin(p + i * Math.PI) * 0.5 * walk; });
        m.arms.forEach((a, i) => { a.rotation.x = -Math.sin(p + i * Math.PI) * 0.4 * walk - atk * 1.8; });
        m.body.rotation.z = Math.sin(p) * 0.05 * walk;
        if (state === 1) { m.arms.forEach((a) => { a.rotation.x = -2.8; }); m.body.rotation.x = -0.15; } else m.body.rotation.x = atk * 0.25;
        for (const c of m.extra) c.rotation.y = t;
      } else if (m.kind === 'thornling') {
        m.body.position.y = 0.5 + Math.abs(Math.sin(t * 10)) * 0.15 * walk;
        m.body.rotation.x = atk * 0.8;
        m.legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 14 + i * Math.PI) * 0.7 * walk; });
      } else {
        m.body.position.y = 0.2 + Math.sin(t * 2.5 + v.pos.x) * 0.12;
        m.arms.forEach((a, i) => { a.rotation.x = -0.3 - atk * 1.4 + Math.sin(t * 3 + i) * 0.15; a.rotation.z = (i ? -1 : 1) * 0.2; });
        m.body.rotation.x = 0.15 + atk * 0.3;
        if (m.extra[0]) m.extra[0].scale.setScalar(1 + Math.sin(t * 4) * 0.1);
      }
    } else if (v.rig) {
      animate(v.rig, t, v.speed, 0, atk > 0 ? { swing: v.atkT / 0.5 } : {});
      if (ENEMIES[v.kind].id === 'vesper' || ENEMIES[v.kind].id === 'friend') {
        v.rig.leg[0].rotation.x = 0.2; v.rig.leg[1].rotation.x = -0.1; v.rig.knee[0].rotation.x = 0.4; v.rig.knee[1].rotation.x = 0.2;
        v.rig.arm[0].rotation.set(-0.4, 0, 0.6 + Math.sin(t * 2) * 0.1);
        const aura = v.root.getObjectByName('aura');
        if (aura) aura.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
        if (state === 2) { v.rig.torso.rotation.x = 0.5; v.rig.head.rotation.x = 0.4; }
      }
    }
  }

  enemyPos(id: number) { return this.enemies.get(id)?.pos ?? null; }

  // ---------- beasts and turrets ----------
  setPets(bs: number[], dt: number) {
    const seen = new Set<number>();
    for (let i = 0; i < bs.length; i += BS) {
      const owner = bs[i], code = bs[i + 1], b = code % 10, size = Math.floor(code / 10) % 10, giant = code >= 100, x = bs[i + 2] / 100, y = bs[i + 3] / 100, z = bs[i + 4] / 100, yaw = bs[i + 5] / 100, act = bs[i + 6];
      seen.add(owner);
      let v = this.pets.get(owner);
      if (v && v.b !== b) { this.scene.remove(v.m.root); this.pets.delete(owner); v = undefined; }
      if (!v) {
        const m = buildBeast(BEASTS[b]?.id as BeastId ?? 'fox');
        if (BEASTS[b]?.id === 'griffin') m.root.scale.setScalar(0.9);
        this.scene.add(m.root);
        v = { b, scale: 1, m, pos: new THREE.Vector3(x, y, z), yaw, px: x, pz: z, speed: 0, lastAct: act, actT: 9 };
        this.pets.set(owner, v);
      }
      if (act !== v.lastAct) { v.lastAct = act; v.actT = 0; }
      v.actT += dt;
      const moved = Math.hypot(x - v.px, z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(10, moved) - v.speed) * Math.min(1, dt * 8);
      v.px = x; v.pz = z;
      const k = Math.min(1, dt * 10);
      if (v.pos.distanceTo(new THREE.Vector3(x, y, z)) > 6) v.pos.set(x, y, z);
      v.pos.x += (x - v.pos.x) * k; v.pos.y += (y - v.pos.y) * k; v.pos.z += (z - v.pos.z) * k;
      let d = yaw - v.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      v.yaw += d * k;
      const m = v.m;
      m.root.position.copy(v.pos);
      m.root.rotation.y = v.yaw;
      v.scale += ((BEASTS[b]?.id === 'griffin' ? 0.9 : 1) * [1, 1.2, 1.42][Math.min(2, size)] * (giant ? 1.7 : 1) - v.scale) * Math.min(1, dt * 6);
      m.root.scale.setScalar(v.scale);
      if (size === 2 && Math.random() < 0.12) this.puff(v.pos.x, v.pos.y + 0.8, v.pos.z, [0xff8a2a, 0x7ae06a, 0xa8b8ff, 0xffe27a][b] ?? 0xffffff, 0.8, 0.08);
      const walk = Math.min(1, v.speed / 3), p = this.time * 11;
      m.legs.forEach((l, i) => { l.rotation.x = Math.sin(p + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI / 2 : 0)) * 0.6 * walk; });
      const flap = BEASTS[b]?.id === 'owl' || BEASTS[b]?.id === 'griffin';
      m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (flap && (walk > 0.3 || BEASTS[b].id === 'owl') ? Math.sin(this.time * 12) * 0.6 : 0.1); });
      if (m.tail) m.tail.rotation.y = Math.sin(this.time * 6) * 0.4;
      const pounce = v.actT < 0.35 ? Math.sin((v.actT / 0.35) * Math.PI) : 0;
      m.body.position.y = pounce * 0.6 + (walk > 0.2 ? Math.abs(Math.sin(p)) * 0.05 : 0);
      m.body.rotation.x = -pounce * 0.4;
    }
    for (const [id, v] of this.pets) if (!seen.has(id)) { this.scene.remove(v.m.root); this.pets.delete(id); }
  }

  petPos(owner: number) { return this.pets.get(owner)?.pos ?? null; }

  setTurrets(ts: number[]) {
    const seen = new Set<number>();
    for (let i = 0; i < ts.length; i += TS) {
      const id = ts[i];
      seen.add(id);
      let g = this.turrets.get(id);
      if (!g) { g = ts[i + 4] === 9999 ? buildMine() : buildTurret(); this.scene.add(g); this.turrets.set(id, g); this.sparkle(ts[i + 1] / 100, ts[i + 2] / 100, ts[i + 3] / 100, 0xff9a3a); }
      g.position.set(ts[i + 1] / 100, ts[i + 2] / 100, ts[i + 3] / 100);
      const head = g.getObjectByName('head');
      if (head) head.rotation.y = ts[i + 4] / 100;
    }
    for (const [id, g] of this.turrets) if (!seen.has(id)) { this.scene.remove(g); this.turrets.delete(id); }
  }

  setProjectiles(pr: number[]) {
    const n = pr.length / PR;
    while (this.projMeshes.length < n) { const m = new THREE.Mesh(this.projGeo.bolt, this.projMat.bolt); m.castShadow = false; this.scene.add(m); this.projMeshes.push(m); }
    this.projMeshes.forEach((m, i) => {
      if (i >= n) { m.visible = false; return; }
      const o = i * PR, kind = PROJ[pr[o]] ?? 'bolt';
      const x = pr[o + 1] / 100, y = pr[o + 2] / 100, z = pr[o + 3] / 100;
      if (m.userData.kind !== kind) { m.geometry = this.projGeo[kind]; m.material = this.projMat[kind]; m.userData.kind = kind; }
      // point it the way it's flying (the host sends its heading and tilt)
      m.rotation.set(-pr[o + 5] / 100, pr[o + 4] / 100, 0, 'YXZ');
      if (kind === 'note' || kind === 'rock') { m.rotation.x = this.time * 8; }
      m.position.set(x, y, z);
      m.visible = true;
      if ((kind === 'orb' || kind === 'bolt') && Math.random() < 0.5) this.puff(x, y, z, kind === 'orb' ? 0x9a3aff : 0xc08aff, 0.4, 0.08);
      if (kind === 'ember' && Math.random() < 0.4) this.puff(x, y, z, 0xffa040, 0.3, 0.08);
      if (kind === 'hawk') this.puff(x, y, z, 0xffe27a, 0.6, 0.12);
      if (kind === 'bomb' && Math.random() < 0.4) this.puff(x, y + 0.3, z, 0xffd040, 0.5, 0.05);
    });
  }

  // ---------- story state shown in the world ----------
  setNpcFocus(px: number, pz: number) {
    for (const n of this.npcs) {
      const d = Math.hypot(px - n.x, pz - n.z);
      const want = d < 6 ? Math.atan2(px - n.x, pz - n.z) : n.a;
      let dd = want - n.rig.root.rotation.y; while (dd > Math.PI) dd -= Math.PI * 2; while (dd < -Math.PI) dd += Math.PI * 2;
      n.rig.root.rotation.y += dd * 0.08;
    }
  }

  // ---------- effects ----------
  puff(x: number, y: number, z: number, color: number, spd = 2, size = 0.09) {
    const m = this.grab(this.puffGeo, color, 1);
    m.scale.setScalar(size * (0.7 + Math.random() * 0.6));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2;
    this.fx.push({ o: m, life: 0.7, max: 0.7, kind: 'puff', vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }
  sparkle(x: number, y: number, z: number, color = 0xffe066, n = 14) { for (let i = 0; i < n; i++) this.puff(x, y + 0.5, z, color, 2.6, 0.07); }
  ring(x: number, y: number, z: number, r: number, color: number, life = 0.6, grow = 1) {
    const m = this.grab(this.ringGeo, color, 0.9);
    (m.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
    m.position.set(x, y + 0.08, z);
    m.scale.setScalar(grow ? r * 0.2 : r);
    this.fx.push({ o: m, life, max: life, kind: 'ring', s: r, grow });
  }
  boom(x: number, y: number, z: number, r: number, color = 0xffa040) {
    const m = this.grab(this.boomGeo, color, 1);
    m.position.set(x, y, z);
    this.fx.push({ o: m, life: 0.5, max: 0.5, kind: 'boom', s: r });
    this.flash(x, y + 1, z, color, 60, r * 5, 0.35);
    for (let i = 0; i < 12; i++) this.puff(x, y, z, 0x5a5050, 4, 0.2);
  }
  beam(x: number, y: number, z: number, color: number, h = 14) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.2, h, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y + h / 2, z);
    this.scene.add(m);
    this.fx.push({ o: m, life: 1.4, max: 1.4, kind: 'beam' });
  }
  /** A jagged line of lightning (or a bouncing shield's path). */
  zap(x: number, y: number, z: number, x2: number, y2: number, z2: number, color = 0xfff0a0) {
    const a = new THREE.Vector3(x, y, z), b = new THREE.Vector3(x2, y2, z2), n = 5;
    let from = a;
    for (let i = 1; i <= n; i++) {
      const to = a.clone().lerp(b, i / n);
      if (i < n) to.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7));
      const l = from.distanceTo(to), m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, l), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
      m.position.copy(from).lerp(to, 0.5);
      m.lookAt(to);
      this.scene.add(m);
      this.fx.push({ o: m, life: 0.3, max: 0.3, kind: 'beam' });
      from = to;
    }
  }
  /** A ring of fire rolling outward: jump over it. It grows just like the host's. */
  wave(x: number, y: number, z: number, r: number, secs: number) {
    const g = new THREE.TorusGeometry(1, 0.03, 6, 64).rotateX(Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.95 }));
    m.position.set(x, y + 0.3, z);
    this.scene.add(m);
    this.fx.push({ o: m, life: secs, max: secs, kind: 'wave', s: r });
  }
  /** The Gravity Gadget: a dark ball with rings closing in on it. */
  well(x: number, y: number, z: number, secs: number) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 12), new THREE.MeshBasicMaterial({ color: '#0e2a30' })));
    for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.06, 6, 32), new THREE.MeshBasicMaterial({ color: '#4ae8e0' })); o.rotation.x = i; g.add(o); }
    g.position.set(x, y + 1.2, z);
    this.scene.add(g);
    this.wells.push({ g, until: this.time + secs });
  }
  /** A red ring on the ground that grows until the slam lands. */
  warn(x: number, y: number, z: number, r: number, secs = 1.5) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff3030', transparent: true, opacity: 0.35, depthWrite: false }));
    m.position.set(x, y + 0.1, z);
    m.scale.setScalar(0.1);
    this.scene.add(m);
    this.warnRings.push({ m, until: this.time + secs, secs });
  }
  text(x: number, y: number, z: number, s: string, color = '#ffdd55', size = 0.55) {
    const t = nameTag(s, color);
    t.scale.multiplyScalar(size);
    t.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
    this.scene.add(t);
    this.fx.push({ o: t, life: 0.9, max: 0.9, kind: 'text' });
  }
  flash(x: number, y: number, z: number, color: number, power: number, dist: number, life: number) {
    let f = this.flashes[0];
    for (const c of this.flashes) if (c.until < f.until) f = c;
    f.l.position.set(x, y, z); f.l.color.set(color); f.l.distance = dist; f.l.intensity = power;
    f.until = this.time + life;
    this.fx = this.fx.filter((e) => e.o !== f.l);
    this.fx.push({ o: f.l, life, max: life, kind: 'flash', s: power });
  }
  private grab(geo: THREE.BufferGeometry, color: number, opacity: number) {
    let m = this.spare.pop();
    if (!m) { m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })); m.userData.pooled = true; this.scene.add(m); }
    m.geometry = geo;
    const mt = m.material as THREE.MeshBasicMaterial;
    mt.color.set(color); mt.opacity = opacity; mt.side = THREE.FrontSide;
    m.scale.setScalar(1);
    m.rotation.set(0, 0, 0);
    m.visible = true;
    return m;
  }

  // ---------- each frame ----------
  frame(dt: number, cam: Cam, cine: Cine | null = null) {
    this.time += dt;
    const w = this.world;
    if (w) w.t = this.clock;
    if (Math.abs(this.camera.fov - this.fov) > 0.1) { this.camera.fov += (this.fov - this.camera.fov) * Math.min(1, dt * 8); this.camera.updateProjectionMatrix(); }
    let focus: THREE.Vector3;
    if (cine) {
      this.camera.position.lerp(new THREE.Vector3(cine.px, cine.py, cine.pz), Math.min(1, dt * 2));
      focus = new THREE.Vector3(cine.lx, cine.ly, cine.lz);
      this.camera.lookAt(focus);
    } else {
      const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
      const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
      const eye = new THREE.Vector3(cam.x - fz * 0.45, cam.y + 1.7, cam.z + fx * 0.45);
      const back = new THREE.Vector3(-fx * cp * cam.dist, -sp * cam.dist + 0.4, -fz * cp * cam.dist);
      let dist = back.length();
      const dir = back.clone().normalize();
      if (w) dist = Math.min(dist, Math.max(0.6, w.ray(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, dist) - 0.2));
      const pos = eye.clone().addScaledVector(dir, dist);
      this.camera.position.lerp(pos, Math.min(1, dt * 18));
      focus = new THREE.Vector3(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
      this.camera.lookAt(focus);
      focus = new THREE.Vector3(cam.x, cam.y, cam.z);
    }
    if (this.sun) {
      this.sun.target.position.set(focus.x, 0, focus.z);
      this.sun.position.set(focus.x + 40, 70, focus.z + 30);
    }
    this.shrinkTags();
    this.animateZone(dt);
    this.tickFx(dt);
    if (this.useOutline) this.outline.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
    this.adapt(dt);
  }

  /** Names stay the same size on screen when someone comes close, instead of filling it, and step aside right up close. */
  private shrinkTags() {
    const cam = this.camera.position, at = new THREE.Vector3();
    const fit = (s: THREE.Sprite | null) => {
      if (!s) return;
      const base = (s.userData.base ??= s.scale.clone()) as THREE.Vector3;
      const d = s.getWorldPosition(at).distanceTo(cam);
      s.scale.copy(base).multiplyScalar(Math.min(1, Math.max(0.12, d / 9)));
      s.material.opacity = Math.min(1, Math.max(0, (d - 1.4) / 1.2));
    };
    for (const v of this.people.values()) { fit(v.tag); fit(v.bar); }
    for (const v of this.enemies.values()) { fit(v.tag); fit(v.bar); if (v.badge) v.badge.scale.multiplyScalar(Math.min(1, Math.max(0.25, v.badge.getWorldPosition(at).distanceTo(cam) / 10))); }
    for (const n of this.npcs) fit(n.tag);
  }

  private animateZone(dt: number) {
    const t = this.time;
    for (const s of this.sweepers) { const arm = s.g.getObjectByName('arm'); if (arm) arm.rotation.y = s.phase + s.spin * this.clock; }
    for (const b of this.blinks) {
      const on = blinkOn(b.group, this.clock);
      const left = blinkLeft(b.group, this.clock);
      const mtl = b.m.material as THREE.MeshToonMaterial;
      b.m.visible = true;
      mtl.opacity = on ? (left < 0.8 ? (Math.sin(t * 30) > 0 ? 1 : 0.35) : 1) : 0.12;
      b.m.position.y = (on ? 4 : 3.7) - 0.25;
    }
    const W = this.world;
    if (W) this.vents.forEach((g, i) => {
      const st = ventState(W.vents[i], this.clock), jet = g.getObjectByName('jet')!, crack = (g.getObjectByName('crack') as THREE.Mesh).material as THREE.MeshBasicMaterial;
      crack.color.set(st === 2 ? '#ffd060' : st === 1 ? (Math.sin(t * 24) > 0 ? '#ff7a2a' : '#8a2a10') : '#3a1610');
      jet.visible = st === 2;
      if (st === 2) jet.scale.set(1 + Math.sin(t * 30) * 0.12, 0.8 + Math.sin(t * 21) * 0.2, 1);
    });
    this.lamps.forEach((l, i) => { const f = l.getObjectByName('lit')!; f.visible = !!(this.runesLit & (1 << i)); f.scale.set(1, 1 + Math.sin(t * 9 + i) * 0.15, 1); });
    if (this.portal) {
      const face = (this.portal.getObjectByName('face') as THREE.Mesh).material as THREE.MeshBasicMaterial;
      face.color.set(this.doorOpen ? '#ffa040' : '#1a1014');
      this.portal.getObjectByName('spin')!.visible = this.doorOpen;
    }
    this.wells = this.wells.filter((w) => {
      if (this.time > w.until) { this.scene.remove(w.g); return false; }
      w.g.children.forEach((c, i) => { if (i) { c.rotation.x += dt * 5; c.rotation.y += dt * (3 + i); c.scale.setScalar(2.6 - ((t * 2 + i * 0.6) % 1.8)); } });
      return true;
    });
    for (const o of this.spinners) o.rotation.z += dt * 0.6;
    for (const b of this.bobbers) b.o.position.y = b.y + Math.sin(t * 2 + b.ph) * 0.2;
    for (const f of this.flames) { f.scale.set(1 + Math.sin(t * 17 + f.id) * 0.12, 1 + Math.sin(t * 13 + f.id) * 0.2, 1); }
    for (const f of this.falls) { const mp = (f.material as THREE.MeshBasicMaterial).map; if (mp) mp.offset.y = (mp.offset.y + dt * 1.2) % 1; }
    for (const c of this.crowds) c.children.forEach((p) => { p.position.y = Math.floor(p.position.y / 0.8) * 0.8 + 0.8 + Math.max(0, Math.sin(t * 6 + p.userData.phase)) * 0.25; });
    for (const c of this.cloths) c.rotation.y = Math.sin(t * 3 + c.id) * 0.3;
    for (const p of this.props) p.rotation.z += dt * 8;
    if (this.airship) this.airship.position.y = (this.zone === Z.ruins ? 3.2 : 3.2) + Math.sin(t * 0.8) * 0.3;
    if (this.heart) {
      const c = this.heart.getObjectByName('crystal');
      if (c) {
        c.rotation.y = t * 0.6;
        c.position.y = 2.4 + Math.sin(t * 1.5) * 0.15;
        const mt = (c as THREE.Mesh).material as THREE.MeshToonMaterial;
        mt.emissive.set(this.heartFrac > 0.5 ? '#3ac8ff' : this.heartFrac > 0.25 ? '#c8a03a' : '#ff4040');
        mt.emissiveIntensity = 1 + Math.sin(t * (this.heartFrac < 0.3 ? 9 : 2)) * 0.3;
      }
      this.heart.children.forEach((o) => { if (o.name === 'ring') o.rotation.z += dt * 0.5; });
    }
    if (this.trophy) this.trophy.rotation.y = t * 1.2;
    if (this.egg) { const e = this.egg.getObjectByName('egg'); if (e) { const shake = (1 - this.eggFrac) * 0.12; e.rotation.z = Math.sin(t * 9) * shake; e.rotation.y = t * 0.4; } }
    if (this.door) {
      const L = this.door.getObjectByName('doorL'), R = this.door.getObjectByName('doorR');
      const want = this.doorOpen ? 5.8 : 0;
      if (L && R) { L.position.x += (-3 - want - L.position.x) * Math.min(1, dt * 1.5); R.position.x += (3 + want - R.position.x) * Math.min(1, dt * 1.5); }
    }
    this.runes.forEach((r, i) => {
      const lit = !!(this.runesLit & (1 << i));
      r.traverse((o) => {
        if (o.name === 'rune') ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(lit ? '#7affe0' : '#1a4a40');
        if (o.name === 'orb') { const mt = (o as THREE.Mesh).material as THREE.MeshToonMaterial; mt.emissiveIntensity = lit ? 2 + Math.sin(t * 4) * 0.5 : 0; o.position.y = 4.2 + (lit ? Math.sin(t * 2) * 0.2 : 0); }
      });
    });
    if (this.griffin) {
      const gr = this.griffin;
      if (this.tamed) {
        gr.m.root.position.y += dt * 6;
        gr.m.root.position.x += dt * 2;
        gr.m.root.visible = gr.m.root.position.y < 60;
        gr.m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(t * 14) * 0.8; });
      } else {
        gr.vines.scale.setScalar(Math.max(0.01, 1 - this.calm * 0.9));
        const scared = 1 - this.calm;
        gr.m.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.2 + Math.abs(Math.sin(t * (6 + scared * 8))) * 0.5 * scared); });
        gr.m.head.rotation.y = Math.sin(t * (1 + scared * 3)) * 0.5 * scared;
      }
    }
    for (const n of this.npcs) {
      animate(n.rig, t, 0);
      n.rig.torso.rotation.y = Math.sin(t * 0.7 + n.x) * 0.06;
      n.rig.arm[0].rotation.x = Math.sin(t * 1.2 + n.z) * 0.08;
    }
    this.warnRings = this.warnRings.filter((w) => {
      const left = w.until - this.time;
      if (left <= 0) { this.scene.remove(w.m); w.m.geometry.dispose(); return false; }
      w.m.scale.setScalar(Math.min(1, 1.1 - left / w.secs));
      (w.m.material as THREE.MeshBasicMaterial).opacity = 0.25 + Math.abs(Math.sin(t * 14)) * 0.3;
      return true;
    });
  }

  private tickFx(dt: number) {
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      if (f.kind === 'boom') { f.o.scale.setScalar((f.s ?? 3) * (1 - k * 0.7)); ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k; }
      else if (f.kind === 'flash') (f.o as THREE.PointLight).intensity = (f.s ?? 10) * k;
      else if (f.kind === 'puff') {
        f.vy! -= 6 * dt;
        f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt;
        ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k;
      } else if (f.kind === 'ring') {
        if (f.grow) f.o.scale.setScalar((f.s ?? 3) * (1 - k * 0.85));
        ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k * 0.9;
      } else if (f.kind === 'text') { f.o.position.y += dt * 1.3; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = Math.min(1, k * 2); }
      else if (f.kind === 'wave') { const s = (f.s ?? 10) * (0.15 + 0.85 * (1 - k)); f.o.scale.set(s, 12, s); }
      else if (f.kind === 'beam') ((f.o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k * 0.5;
      if (f.life <= 0) {
        const m = f.o as THREE.Mesh;
        if (f.kind === 'flash') { if (this.time >= (this.flashes.find((c) => c.l === f.o)?.until ?? 0) - 1e-6) (f.o as THREE.PointLight).intensity = 0; }
        else if (m.userData.pooled) { m.visible = false; this.spare.push(m); }
        else {
          this.scene.remove(f.o);
          if (f.kind === 'text') { ((m.material as THREE.SpriteMaterial).map)?.dispose(); }
          else m.geometry?.dispose?.();
          (m.material as THREE.Material)?.dispose?.();
        }
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
  }

  private adapt(dt: number) {
    if (dt > 1 / 40) this.slowT += dt; else this.slowT = Math.max(0, this.slowT - dt * 0.5);
    if (this.slowT > 1.5) {
      this.slowT = 0;
      if (this.quality < SHARPNESS.length - 1) { this.quality++; this.renderer.setPixelRatio(Math.min(SHARPNESS[this.quality], devicePixelRatio)); this.resize(); }
      else if (this.shadows) {
        this.shadows = false;
        this.renderer.shadowMap.enabled = false;
        this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
      } else this.useOutline = false;
    }
  }

  /** Which way the camera is looking (for aiming up and down). */
  aimPitch() {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return Math.asin(Math.max(-1, Math.min(1, d.y)));
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
  }
}
