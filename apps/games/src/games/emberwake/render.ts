// Emberwake's picture: the open world (terrain, forests, the lake, Emberhollow, the Last Wall, ruins, shrines and
// the crater), the sky with Solenne flying across it, the grey the color is painted back into, the Lightbearers, the Legion and the effects.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Character } from '../../hub/character';
import { addToTorso, animate, bakeRig, buildPerson, chibify, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import {
  animateEnemy, buildChain, buildChainStone, buildDragon, buildEnemy, buildGlider, buildHouse, buildKing, buildLantern,
  buildHeart, buildNpc, buildRuinTower, buildShield, buildShrine, buildLostLight, buildRing, buildStar, buildStoneBox, buildWeapon, toon, type ERig,
} from './models';
import { EK, ELITES, ENEMIES, ROLES, isBeast } from './data';
import {
  CHAIN_SPOTS, CRATER, HEARTH, HOUSES, LAKE, LAMPS, NPCS, SHRINES, SIZE, SMOTHER_R, SOLIDS, SPIRE,
  RING_R, UPDRAFTS, VILLAGE, WALL, WATER, groundAt, terrain,
} from './world';
import { ES, PK, PRS, TS, type WorldState } from './sim';
import { LN, type LightMap } from './light';

export interface ShownP {
  id: number; me: boolean; name: string; look: Character; role: number;
  x: number; y: number; z: number; yaw: number; mode: number; hp: number; max: number; down: boolean; swing: number; flags: number;
}

interface PersonV { rig: Rig; key: string; tag: THREE.Sprite | null; weapon: THREE.Group; shield: THREE.Group | null; glider: THREE.Group; lantern: THREE.Group; lanternLight: THREE.PointLight | null; aura: THREE.Mesh; role: number; lastSwing: number; swingT: number; px: number; pz: number; speed: number; pos: THREE.Vector3 }
interface EnemyV { rig: ERig | null; king?: ReturnType<typeof buildKing>; stone?: ReturnType<typeof buildChainStone>; heart?: ReturnType<typeof buildHeart>; k: number; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; speed: number; bar: THREE.Sprite | null; barV: number; flags: number; aura?: THREE.Mesh; stars?: THREE.Group; atk: number; atkT: number; seen: boolean }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: string; vx?: number; vy?: number; vz?: number; r?: number }

export interface Light { day: number; sun: number; sunset: number; done: boolean }

const PROJ_COLORS: Record<number, number> = { [PK.arrow]: 0xe8d8a8, [PK.orb]: 0xfff2a0, [PK.note]: 0xffe066, [PK.bolt]: 0xd8d8e8, [PK.thorn]: 0x5ad86a, [PK.dark]: 0xb070ff, [PK.ballista]: 0xffc070, [PK.shard]: 0xd0e0ff, [PK.spark]: 0x8ae0ff, [PK.feather]: 0xffc070, [PK.frost]: 0xb0f0ff };

/** Glowing and see-through things get no dark cartoon outline. */
function noOutline(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m && (m.transparent || m instanceof THREE.MeshBasicMaterial || m instanceof THREE.PointsMaterial || m instanceof THREE.SpriteMaterial)) m.userData.outlineParameters = { visible: false };
  });
}

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 900);
  private outline: OutlineEffect | null;
  private people = new Map<number, PersonV>();
  private enemies = new Map<number, EnemyV>();
  private projMeshes: THREE.Mesh[] = [];
  private projGeo = new THREE.SphereGeometry(0.14, 8, 6);
  private arrowGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.8, 4).rotateX(Math.PI / 2);
  private projMats = new Map<number, THREE.MeshBasicMaterial>();
  private fx: Fx[] = [];
  private time = 0;
  private sunLight: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private hearthLight: THREE.PointLight;
  private hearthFire: THREE.Group;
  private sky: { dragon: ReturnType<typeof buildDragon>; moon: THREE.Mesh; stars: THREE.Points; dome: THREE.Mesh; domeMat: THREE.ShaderMaterial };
  private sleeping: ReturnType<typeof buildDragon>;
  private windowMats = new Set<THREE.MeshToonMaterial>();
  private nightK = 0;
  private lampGlobes!: THREE.InstancedMesh;
  private lampHalos!: THREE.InstancedMesh;
  private lampLit: number[] = [];
  /** The light map as a picture every world material reads, to know how much color to show. */
  private lightTex = new THREE.DataTexture(new Uint8Array(LN * LN), LN, LN, THREE.RedFormat, THREE.UnsignedByteType);
  private lightVersion = -1;
  private shrines: (ReturnType<typeof buildShrine> & { light: THREE.PointLight; lit: boolean })[] = [];
  private turrets: THREE.Group[] = [];
  private turretTemplate: THREE.Group;
  private chains: (THREE.Group | null)[] = [];
  private water!: THREE.Mesh;
  private mist: THREE.Mesh;
  private updrafts: THREE.Points[] = [];
  private npcs: THREE.Group[] = [];
  private evStar = buildStar();
  private evLight = buildLostLight();
  private evBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 90, 12, 1, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: '#ffe9a0', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, fog: false }));
  private evRings: THREE.Mesh[] = [];
  private evKey = '';
  private flames: { d: ReturnType<typeof buildDragon>; x: number; z: number; dx: number; dz: number; t: number }[] = [];
  private phone: boolean;

  constructor(private canvas: HTMLCanvasElement, phone: boolean) {
    this.phone = phone;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.4 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !phone;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.Fog('#c8b8d8', 80, 420);

    this.hemi = new THREE.HemisphereLight('#ffe8c8', '#4a5a3a', 1.6);
    this.scene.add(this.hemi);
    this.sunLight = new THREE.DirectionalLight('#ffd8a0', 2.6);
    this.sunLight.castShadow = !phone;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const sc = this.sunLight.shadow.camera;
    sc.left = sc.bottom = -50; sc.right = sc.top = 50; sc.near = 1; sc.far = 260;
    this.sunLight.shadow.bias = -0.0006;
    this.scene.add(this.sunLight, this.sunLight.target);
    this.scene.add(this.camera);

    this.buildTerrain();
    this.buildTrees();
    this.buildVillage();
    this.buildWallAndRuins();
    this.buildShrines();
    this.buildLamps();
    this.sky = this.buildSky();
    this.sleeping = buildDragon(false, 1.4);
    this.sleeping.g.position.set(CRATER.x, CRATER.floor + 2.2, CRATER.z - 4);
    this.sleeping.g.rotation.y = 2.4;
    this.sleeping.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * 0.15; });
    this.scene.add(this.sleeping.g);

    // the Hearth
    this.hearthFire = new THREE.Group();
    const flameCols = ['#ff5a10', '#ff8a20', '#ffb030', '#ffe27a'];
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = i === 0 ? 0 : 0.55 + (i % 3) * 0.15, h = i === 0 ? 2.8 : 1.2 + (i % 4) * 0.35;
      const f = new THREE.Mesh(new THREE.ConeGeometry(i === 0 ? 0.9 : 0.4, h, 7), new THREE.MeshBasicMaterial({ color: flameCols[(i + 1) % 4], transparent: true, opacity: 0.92 }));
      f.position.set(Math.sin(a) * r, h / 2, Math.cos(a) * r);
      f.userData.base = h;
      this.hearthFire.add(f);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff4c0' }));
    core.position.y = 0.5;
    this.hearthFire.add(core);
    for (let i = 0; i < 6; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2, 6), toon({ color: '#4a2a14' })); log.rotation.set(Math.PI / 2 - 0.5, i, 0); log.position.y = 0.3; this.hearthFire.add(log); }
    this.hearthFire.position.set(HEARTH.x, VILLAGE.y + 0.8, HEARTH.z);
    this.scene.add(this.hearthFire);
    this.hearthLight = new THREE.PointLight('#ffaa50', 60, 40, 1.4);
    this.hearthLight.position.set(HEARTH.x, VILLAGE.y + 3.5, HEARTH.z);
    this.scene.add(this.hearthLight);

    // the mist that hides the crater until the shrines burn
    this.mist = new THREE.Mesh(new THREE.CylinderGeometry(CRATER.rim + 4, CRATER.rim + 4, 50, 32, 1, true), new THREE.MeshBasicMaterial({ color: '#3a2a5a', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
    this.mist.position.set(CRATER.x, CRATER.floor + 20, CRATER.z);
    this.scene.add(this.mist);

    this.turretTemplate = new THREE.Group();
    this.turretTemplate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.7, 8), toon({ color: '#b87a3a' })));
    const tHead = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), toon({ color: '#8ae0ff', emissive: '#3ab0ff', emissiveIntensity: 0.8 }));
    tHead.position.y = 0.55;
    this.turretTemplate.add(tHead);

    this.mergeStatics();
    this.lightTex.magFilter = this.lightTex.minFilter = THREE.LinearFilter;
    this.lightTex.needsUpdate = true;
    this.greyWorld();
    noOutline(this.scene);
    this.outline = phone ? null : new OutlineEffect(this.renderer, { defaultThickness: 0.0032, defaultColor: [0.08, 0.06, 0.1], defaultAlpha: 1 });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- building the world ----------
  private buildTerrain() {
    const seg = this.phone ? 180 : 260;
    const geo = new THREE.PlaneGeometry(SIZE * 2, SIZE * 2, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const grass = new THREE.Color('#6aa84a'), grass2 = new THREE.Color('#8ab84a'), dry = new THREE.Color('#b8a860'), rock = new THREE.Color('#8a8478'), dark = new THREE.Color('#5a5650');
    const sand = new THREE.Color('#d8c890'), path = new THREE.Color('#b89a6a'), ash = new THREE.Color('#4a3a3a'), snow = new THREE.Color('#eef0f4'), mesa = new THREE.Color('#c87a4a');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = terrain(x, z);
      pos.setY(i, h);
      const slope = Math.abs(terrain(x + 1, z) - h) + Math.abs(terrain(x, z + 1) - h);
      const n = Math.sin(x * 0.13) * Math.cos(z * 0.11) * 0.5 + 0.5;
      c.copy(grass).lerp(grass2, n);
      if (z < 0) c.lerp(dry, Math.min(0.5, -z / 400));
      if (h < WATER + 0.6) c.copy(sand);
      if (slope > 1.1) c.lerp(rock, Math.min(1, (slope - 1.1) * 1.4));
      if (slope > 2.4) c.copy(dark);
      if (h > 42) c.lerp(snow, Math.min(1, (h - 42) / 8));
      if (Math.hypot(x - 152, z + 64) < 30 && h > 20) c.copy(mesa).lerp(rock, slope > 1 ? 0.6 : 0);
      const dc = Math.hypot(x - CRATER.x, z - CRATER.z);
      if (dc < CRATER.rim + 10) c.lerp(ash, Math.min(1, (CRATER.rim + 10 - dc) / 20));
      // dirt paths: village to the gate, and around the Hearth
      const dv = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
      if ((Math.abs(x) < 2.6 && z > WALL.z0 - 40 && z < VILLAGE.z) || (dv > 8 && dv < 11) || (Math.abs(z - 150) < 2.2 && Math.abs(x) < 40)) c.lerp(path, 0.85);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, toon({ vertexColors: true }));
    m.receiveShadow = true;
    this.scene.add(m);
    // water
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 2.4, SIZE * 2.4).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: '#4aa8d8', transparent: true, opacity: 0.78 }));
    this.water.position.y = WATER;
    this.scene.add(this.water);
    void LAKE;
  }

  private buildTrees() {
    const spots: { x: number; z: number; s: number; kind: number }[] = [];
    const step = this.phone ? 9 : 7;
    for (let x = -SIZE + 6; x < SIZE - 6; x += step) for (let z = -SIZE + 6; z < SIZE - 6; z += step) {
      const jx = x + Math.sin(x * 12.9898 + z * 78.233) * 3, jz = z + Math.cos(x * 39.3468 + z * 11.135) * 3;
      const dens = Math.sin(jx * 0.03) * Math.cos(jz * 0.025) + Math.sin(jx * 0.011 + 2) * 0.6;
      if (dens < 0.25) continue;
      const h = groundAt(jx, jz), t = terrain(jx, jz);
      if (h !== t) continue; // on something
      if (h < WATER + 0.8 || h > 40) continue;
      const slope = Math.abs(terrain(jx + 1, jz) - t) + Math.abs(terrain(jx, jz + 1) - t);
      if (slope > 1.3) continue;
      if (Math.hypot(jx - VILLAGE.x, jz - VILLAGE.z) < VILLAGE.r + 4) continue;
      if (Math.abs(jz - (WALL.z0 + WALL.z1) / 2) < 30 && Math.abs(jx) < WALL.x + 4) continue;
      if (Math.abs(jx) < 8 && jz > 40 && jz < 140) continue;
      if (Math.hypot(jx - CRATER.x, jz - CRATER.z) < CRATER.rim + 12) continue;
      if (SHRINES.some((s) => Math.hypot(jx - s.x, jz - s.z) < 14)) continue;
      if (Math.hypot(jx - SPIRE.x, jz - SPIRE.z) < 9) continue;
      const r = Math.abs(Math.sin(jx * 3.1 + jz * 1.7));
      spots.push({ x: jx, z: jz, s: 0.8 + r * 0.7, kind: jz < 20 ? (r > 0.35 ? 0 : 1) : (r > 0.7 ? 0 : 1) });
    }
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6).translate(0, 1.2, 0);
    const pineGeo = new THREE.ConeGeometry(1.7, 4.6, 7).translate(0, 4.2, 0);
    const pine2 = new THREE.ConeGeometry(1.25, 3, 7).translate(0, 6, 0);
    const roundGeo = new THREE.IcosahedronGeometry(1.9, 1).translate(0, 3.8, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, toon({ color: '#6a4a2a' }), spots.length);
    const pines = spots.filter((s) => s.kind === 0), rounds = spots.filter((s) => s.kind === 1);
    const pineM = new THREE.InstancedMesh(pineGeo, toon({ color: '#3a7a4a' }), pines.length);
    const pineM2 = new THREE.InstancedMesh(pine2, toon({ color: '#4a8a52' }), pines.length);
    const roundM = new THREE.InstancedMesh(roundGeo, toon({ color: '#5a9a3a' }), rounds.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const col = new THREE.Color();
    spots.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.x * 7.1);
      mtx.compose(v.set(s.x, groundAt(s.x, s.z) - 0.1, s.z), q, sc.setScalar(s.s));
      trunks.setMatrixAt(i, mtx);
    });
    pines.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.x * 7.1);
      mtx.compose(v.set(s.x, groundAt(s.x, s.z) - 0.1, s.z), q, sc.setScalar(s.s));
      pineM.setMatrixAt(i, mtx); pineM2.setMatrixAt(i, mtx);
      col.setHSL(0.36 + Math.sin(s.x) * 0.03, 0.4, 0.33 + Math.cos(s.z) * 0.05);
      pineM.setColorAt(i, col); pineM2.setColorAt(i, col.offsetHSL(0, 0, 0.05));
    });
    rounds.forEach((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.x * 7.1);
      mtx.compose(v.set(s.x, groundAt(s.x, s.z) - 0.1, s.z), q, sc.set(s.s, s.s * (0.9 + Math.sin(s.z) * 0.15), s.s));
      roundM.setMatrixAt(i, mtx);
      const autumn = s.z < -40 && Math.sin(s.x * 0.7) > 0.3;
      col.setHSL(autumn ? 0.08 + Math.sin(s.z) * 0.03 : 0.25 + Math.sin(s.x) * 0.04, autumn ? 0.7 : 0.45, autumn ? 0.5 : 0.38);
      roundM.setColorAt(i, col);
    });
    for (const m of [trunks, pineM, pineM2, roundM]) { m.castShadow = !this.phone; m.receiveShadow = true; this.scene.add(m); }
    // rocks
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rocks: THREE.Vector3[] = [];
    for (let i = 0; i < 420; i++) {
      const x = Math.sin(i * 91.7) * (SIZE - 15), z = Math.cos(i * 47.3) * (SIZE - 15);
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < VILLAGE.r) continue;
      const h = groundAt(x, z);
      if (h !== terrain(x, z) || h < WATER) continue;
      rocks.push(new THREE.Vector3(x, h, z));
    }
    const rockM = new THREE.InstancedMesh(rockGeo, toon({ color: '#9a9488' }), rocks.length);
    rocks.forEach((p, i) => {
      const s = 0.5 + Math.abs(Math.sin(i * 3.3)) * 1.6;
      q.setFromEuler(new THREE.Euler(i, i * 2, 0));
      mtx.compose(p, q, sc.set(s, s * 0.7, s));
      rockM.setMatrixAt(i, mtx);
    });
    rockM.castShadow = !this.phone; rockM.receiveShadow = true;
    this.scene.add(rockM);
    // flowers and grass tufts around the village
    const flowerGeo = new THREE.SphereGeometry(0.12, 5, 4);
    const fl: THREE.Vector3[] = [];
    for (let i = 0; i < 700; i++) {
      const a = i * 2.39996, r = 14 + (i % 97) * 0.6;
      const x = VILLAGE.x + Math.sin(a) * r, z = VILLAGE.z + Math.cos(a) * r;
      if (groundAt(x, z) > VILLAGE.y + 0.3) continue;
      fl.push(new THREE.Vector3(x, terrain(x, z) + 0.12, z));
    }
    const flowers = new THREE.InstancedMesh(flowerGeo, new THREE.MeshToonMaterial({ color: '#ffffff' }), fl.length);
    const fc = ['#ffd23f', '#ff7eb6', '#ffffff', '#9a7aff', '#ff8a3a'];
    fl.forEach((p, i) => { mtx.compose(p, q.identity(), sc.setScalar(1)); flowers.setMatrixAt(i, mtx); flowers.setColorAt(i, col.set(fc[i % fc.length])); });
    this.scene.add(flowers);
  }

  /** Static things go in one group that's merged into a few big meshes at the end (much quicker to draw). */
  private statics = new THREE.Group();
  private add(o: THREE.Object3D, x: number, y: number, z: number, ry = 0, dyn = false) {
    o.position.set(x, y, z);
    o.rotation.y = ry;
    (dyn ? this.scene : this.statics).add(o);
    return o;
  }

  private mergeStatics() {
    this.statics.updateMatrixWorld(true);
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const keep: THREE.Object3D[] = [];
    this.statics.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || Array.isArray(m.material)) { if ((o as THREE.Sprite).isSprite || (o as THREE.Light).isLight) keep.push(o); return; }
      let g = (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(m.matrixWorld);
      if (g.index) g = g.toNonIndexed();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const list = byMat.get(m.material) ?? [];
      list.push(g);
      byMat.set(m.material, list);
    });
    for (const [mat, geos] of byMat) {
      const merged = mergeGeometries(geos);
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, mat);
      mm.castShadow = !this.phone; mm.receiveShadow = true;
      this.scene.add(mm);
      for (const g of geos) g.dispose();
    }
    for (const o of keep) { const wp = o.getWorldPosition(new THREE.Vector3()); o.removeFromParent(); o.position.copy(wp); this.scene.add(o); }
    this.statics.clear();
  }

  private buildVillage() {
    HOUSES.forEach(([x, z, w, d, h], i) => {
      const { g, windows } = buildHouse(w, d, h, i * 7 + 3);
      const face = Math.atan2(VILLAGE.x - x, VILLAGE.z - z);
      // houses are boxes in the world, so only turn them in 90 degree steps
      const ry = Math.round(face / (Math.PI / 2)) * (Math.PI / 2);
      if (Math.abs(Math.sin(ry)) > 0.5) { g.scale.set(d / w, 1, w / d); }
      this.add(g, x, VILLAGE.y, z, ry);
      for (const wm of windows) this.windowMats.add(wm.material as THREE.MeshToonMaterial);
    });
    // the Hearth's stone ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.8, 14), toon({ color: '#8a8478' }));
    this.add(ring, HEARTH.x, VILLAGE.y + 0.4, HEARTH.z);
    const bulbM = new THREE.MeshBasicMaterial({ color: '#ffcf6a' });
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, r = 20;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), i % 3 ? bulbM : new THREE.MeshBasicMaterial({ color: ['#ff7eb6', '#8ae0ff'][i % 2] }));
      this.add(b, VILLAGE.x + Math.sin(a) * r, VILLAGE.y + 3.6 + Math.sin(i * 0.5 * Math.PI) * 0.3, VILLAGE.z + Math.cos(a) * r);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.8, 5), toon({ color: '#6a4a2a' }));
      this.add(pole, VILLAGE.x + Math.sin(a) * 20, VILLAGE.y + 1.9, VILLAGE.z + Math.cos(a) * 20);
    }
    // the villagers
    NPCS.forEach((n) => {
      const g = buildNpc(n.look);
      g.scale.setScalar(0.75); // about as tall as the short, round players
      this.add(g, n.x, groundAt(n.x, n.z), n.z, Math.atan2(HEARTH.x - n.x, HEARTH.z - n.z), true);
      const tag = nameTag(n.name, '#ffe9a8');
      tag.position.y = 2.6;
      tag.scale.multiplyScalar(0.8 / 0.75);
      g.add(tag);
      this.npcs.push(g);
    });
  }

  private buildWallAndRuins() {
    const stone = toon({ color: '#b0a690' }), stone2 = toon({ color: '#9a9080' }), banner = toon({ color: '#2c3e86', side: THREE.DoubleSide });
    for (const s of SOLIDS) {
      if (s.tag === 'wall' || s.tag === 'tower' || s.tag === 'gatetower') {
        const w = s.x1 - s.x0, d = s.z1 - s.z0, h = s.top - (WALL.base - 1);
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), s.tag === 'wall' ? stone : stone2);
        m.castShadow = m.receiveShadow = true;
        this.add(m, (s.x0 + s.x1) / 2, WALL.base - 1 + h / 2, (s.z0 + s.z1) / 2);
        // battlements
        const n = Math.floor(w / 1.6);
        for (let i = 0; i < n; i++) for (const side of [s.z0 + 0.3, s.z1 - 0.3]) {
          if (i % 2) continue;
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 0.6), stone);
          b.castShadow = true;
          this.add(b, s.x0 + 0.8 + i * 1.6, s.top + 0.5, side);
        }
        if (s.tag === 'tower' || s.tag === 'gatetower') {
          const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3), banner);
          this.add(flag, (s.x0 + s.x1) / 2, s.top - 2.5, s.z0 - 0.05);
          const sun = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: '#ffc040' }));
          this.add(sun, (s.x0 + s.x1) / 2, s.top - 2.2, s.z0 - 0.08, Math.PI);
          const torch = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.6, 6), new THREE.MeshBasicMaterial({ color: '#ffa030' }));
          this.add(torch, (s.x0 + s.x1) / 2, s.top + 0.5, (s.z0 + s.z1) / 2);
        }
      } else if (s.tag === 'stairs') {
        const len = s.z1 - s.z0, steps = Math.floor(len / 0.8);
        for (let i = 0; i < steps; i++) {
          const z = s.z0 + (i + 0.5) * (len / steps), top = s.y0! + (s.y1! - s.y0!) * ((i + 1) / steps);
          const st = new THREE.Mesh(new THREE.BoxGeometry(s.x1 - s.x0, top - WALL.base + 1, len / steps + 0.05), stone2);
          st.receiveShadow = true;
          this.add(st, (s.x0 + s.x1) / 2, (top + WALL.base - 1) / 2, z);
        }
      } else if (s.tag === 'ruin' && s.kind === 'cyl') {
        const base = terrain(s.cx!, s.cz!) - 1;
        this.add(buildRuinTower(s.r!, s.top - base, Math.round(s.cx! + s.cz!)), s.cx!, base, s.cz!);
      } else if (s.tag === 'ruin') {
        const base = Math.min(terrain(s.x0, s.z0), terrain(s.x1, s.z1)) - 1.5;
        const m = buildStoneBox(s.x1 - s.x0, s.top - base, s.z1 - s.z0, '#a29a86');
        m.castShadow = m.receiveShadow = true;
        this.add(m, (s.x0 + s.x1) / 2, base, (s.z0 + s.z1) / 2);
        // broken top
        for (let i = 0; i < 4; i++) {
          const along = s.x1 - s.x0 > s.z1 - s.z0;
          const t = (i + 0.5) / 4;
          const chunk = buildStoneBox(along ? 1.4 : s.x1 - s.x0, 0.6 + (i % 2) * 0.9, along ? s.z1 - s.z0 : 1.4, '#a29a86');
          this.add(chunk, along ? s.x0 + (s.x1 - s.x0) * t : (s.x0 + s.x1) / 2, s.top, along ? (s.z0 + s.z1) / 2 : s.z0 + (s.z1 - s.z0) * t);
        }
      } else if (s.tag === 'spire') {
        const base = terrain(s.cx!, s.cz!) - 2;
        const h = s.top - base;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(s.r! * 0.85, s.r! * 1.4, h, 9), toon({ color: '#8a7a6a' }));
        m.castShadow = true;
        this.add(m, s.cx!, base + h / 2, s.cz!);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(s.r! * 1.05, s.r! * 0.85, 1.2, 9), toon({ color: '#6aa84a' }));
        this.add(cap, s.cx!, s.top - 0.4, s.cz!);
      } else if (s.tag === 'pillar') {
        const base = terrain(s.cx!, s.cz!) - 1;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(s.r! * 0.85, s.r!, s.top - base, 8), toon({ color: '#c8bca0' }));
        m.castShadow = true;
        this.add(m, s.cx!, (s.top + base) / 2, s.cz!);
      }
    }
    // warm air columns
    UPDRAFTS.forEach((u) => {
      const n = 60, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * u.r; pos[i * 3] = Math.sin(a) * r; pos[i * 3 + 1] = Math.random() * 1; pos[i * 3 + 2] = Math.cos(a) * r; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#fff2c8', size: 0.35, transparent: true, opacity: 0.7 }));
      const base = groundAt(u.x, u.z);
      p.position.set(u.x, base, u.z);
      p.userData = { base, h: u.top - base };
      this.scene.add(p);
      this.updrafts.push(p);
    });
  }

  private buildShrines() {
    SHRINES.forEach((s) => {
      const sh = buildShrine();
      this.add(sh.g, s.x, groundAt(s.x, s.z), s.z, 0, true);
      const light = new THREE.PointLight('#ffa040', 0, 30, 1.4);
      light.position.set(s.x, groundAt(s.x, s.z) + 4, s.z);
      this.scene.add(light);
      this.shrines.push({ ...sh, light, lit: false });
    });
    CHAIN_SPOTS.forEach(() => this.chains.push(null));
  }

  /** Ember Lamps: a stone post with a glass globe. Lit ones glow gold with a soft halo. */
  private buildLamps() {
    const post = toon({ color: '#6a6258' }), cap = toon({ color: '#3a3430' });
    for (const l of LAMPS) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 2.6, 6), post);
      this.add(p, l.x, l.y + 1.3, l.z);
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.5, 6), cap);
      this.add(top, l.x, l.y + 3.55, l.z);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.35, 6), post);
      this.add(foot, l.x, l.y + 0.15, l.z);
    }
    this.lampGlobes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 12, 9), new THREE.MeshBasicMaterial({ color: '#ffffff' }), LAMPS.length);
    this.lampHalos = new THREE.InstancedMesh(new THREE.SphereGeometry(1.4, 12, 9), new THREE.MeshBasicMaterial({ color: '#ffc860', transparent: true, opacity: 0.22, depthWrite: false }), LAMPS.length);
    const m = new THREE.Matrix4();
    LAMPS.forEach((l, i) => {
      m.makeTranslation(l.x, l.y + 3.05, l.z);
      this.lampGlobes.setMatrixAt(i, m);
      this.lampGlobes.setColorAt(i, new THREE.Color('#4a4a58'));
      this.lampHalos.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.lampLit.push(-1);
    });
    (this.lampGlobes.material as THREE.Material).userData.outlineParameters = { visible: false };
    (this.lampHalos.material as THREE.Material).userData.outlineParameters = { visible: false };
    this.scene.add(this.lampGlobes, this.lampHalos);
  }

  /** Every world material shows grey where the light map is dark and full color where it's lit. People, shadows,
   *  fire and the sky keep their own colors (they're added later, or skipped here). */
  private greyWorld() {
    const tex = this.lightTex, size = SIZE;
    // patched copies, so materials shared with other models (and other games) stay as they were
    const copies = new Map<THREE.Material, THREE.Material>();
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const orig = mesh.material as THREE.Material;
      const have = copies.get(orig);
      if (have) { mesh.material = have; return; }
      if (!(orig instanceof THREE.MeshToonMaterial || orig instanceof THREE.MeshStandardMaterial || orig instanceof THREE.MeshLambertMaterial)) return;
      if ((orig as THREE.MeshToonMaterial).emissiveIntensity > 0.3 && (orig as THREE.MeshToonMaterial).emissive?.getHex()) return; // glowing things stay bright
      const mat = orig.clone();
      mat.userData = { ...(orig as THREE.Material).userData };
      copies.set(orig, mat);
      mesh.material = mat;
      if (this.windowMats.has(orig as THREE.MeshToonMaterial)) { this.windowMats.delete(orig as THREE.MeshToonMaterial); this.windowMats.add(mat as THREE.MeshToonMaterial); }
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.ewLight = { value: tex };
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vEwUv;')
          .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 ewW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  ewW = instanceMatrix * ewW;
  #endif
  ewW = modelMatrix * ewW;
  vEwUv = (ewW.xz + ${size.toFixed(1)}) / ${(size * 2).toFixed(1)};`);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 vEwUv;\nuniform sampler2D ewLight;')
          .replace('#include <tonemapping_fragment>', `float ewL = smoothstep(0.12, 0.62, texture2D(ewLight, vEwUv).r);
  float ewG = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11));
  gl_FragColor.rgb = mix(vec3(ewG) * vec3(0.66, 0.66, 0.78), gl_FragColor.rgb * (1.0 + 0.06 * ewL), ewL);
  #include <tonemapping_fragment>`);
      };
      mat.customProgramCacheKey = () => 'ew-grey';
      mat.needsUpdate = true;
    });
  }

  /** Copies the light map into the picture (only when it changed). */
  setLightMap(map: LightMap) {
    if (map.version === this.lightVersion) return;
    this.lightVersion = map.version;
    (this.lightTex.image.data as Uint8Array).set(map.v);
    this.lightTex.needsUpdate = true;
  }

  private buildSky() {
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color('#3a6ac8') }, mid: { value: new THREE.Color('#f0b080') }, bottom: { value: new THREE.Color('#e8c8a8') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h*1.6,0.0,1.0),0.7)) : mix(mid, bottom, clamp(-h*4.0,0.0,1.0)); gl_FragColor = vec4(c,1.0); }',
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(800, 24, 16), domeMat);
    domeMat.userData.outlineParameters = { visible: false };
    this.scene.add(dome);
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 0.48 * Math.PI + 0.05;
      pos[i * 3] = Math.cos(a) * Math.cos(b) * 700; pos[i * 3 + 1] = Math.sin(b) * 700; pos[i * 3 + 2] = Math.sin(a) * Math.cos(b) * 700;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    stars.material.userData.outlineParameters = { visible: false };
    this.scene.add(stars);
    const dragon = buildDragon(true, 4);
    this.scene.add(dragon.g);
    // a halo around her
    const halo = new THREE.Mesh(new THREE.SphereGeometry(16, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffcf70', transparent: true, opacity: 0.25, fog: false, depthWrite: false }));
    dragon.g.add(halo);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(22, 20, 14), new THREE.MeshBasicMaterial({ color: '#e8f0ff', fog: false }));
    moon.visible = false;
    this.scene.add(moon);
    return { dragon, moon, stars, dome, domeMat };
  }

  // ---------- the world's state ----------
  setWorld(w: WorldState) {
    this.hearthFire.children.forEach((f, i) => { if (f.userData.base) { f.scale.y = 0.85 + Math.sin(this.time * (7 + i) + i * 2) * 0.18; f.rotation.y += 0.02; } });
    // lamps
    const m = new THREE.Matrix4(), col = new THREE.Color();
    let changed = false;
    w.lamps.forEach((on, i) => {
      if (this.lampLit[i] === on) return;
      this.lampLit[i] = on;
      changed = true;
      const l = LAMPS[i];
      this.lampGlobes.setColorAt(i, col.set(on ? '#ffe08a' : '#4a4a58'));
      this.lampHalos.setMatrixAt(i, on ? m.makeTranslation(l.x, l.y + 3.05, l.z) : m.makeScale(0, 0, 0));
    });
    if (changed) { this.lampGlobes.instanceColor!.needsUpdate = true; this.lampHalos.instanceMatrix.needsUpdate = true; }
    (this.lampHalos.material as THREE.MeshBasicMaterial).opacity = 0.2 + Math.sin(this.time * 3) * 0.04;
    // shrines
    this.shrines.forEach((s, i) => {
      const lit = !!(w.shrines & (1 << i));
      s.fire.visible = lit;
      s.beam.visible = lit;
      s.light.intensity = lit ? 40 : 0;
      if (lit) s.fire.scale.set(1, 1 + Math.sin(this.time * 8 + i) * 0.1, 1);
      if (lit !== s.lit) {
        s.lit = lit;
        s.g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial; if (m?.emissive && m.color?.getHexString() === 'ffb347') m.emissiveIntensity = lit ? 1.2 : 0; });
      }
    });
    // the crater: mist until the shrines are lit, the sleeping dragon until the end
    this.mist.visible = w.shrines !== 7;
    this.sleeping.g.visible = w.quest < 6;
    // the Moon Chains
    CHAIN_SPOTS.forEach((c, i) => {
      const on = w.boss.on && (w.boss.chains[i] ?? 0) > 0;
      if (on && !this.chains[i]) {
        const ch = buildChain(new THREE.Vector3(c.x, CRATER.floor + 3.4, c.z), new THREE.Vector3(CRATER.x + (c.x - CRATER.x) * 0.15, CRATER.floor + 8, CRATER.z + (c.z - CRATER.z) * 0.15));
        this.scene.add(ch);
        this.chains[i] = ch;
      } else if (!on && this.chains[i]) {
        this.scene.remove(this.chains[i]!);
        this.chains[i] = null;
      }
    });
  }

  /** The extra thing to find: a star, a lost light (at whoever carries it) or the wind rings. */
  setEvent(ev: WorldState['ev'], carrier: { x: number; y: number; z: number } | null) {
    if (!this.evStar.parent) { for (const o of [this.evStar, this.evLight, this.evBeam]) { noOutline(o); this.scene.add(o); } }
    this.evStar.visible = ev?.kind === 'star';
    this.evLight.visible = ev?.kind === 'light';
    this.evBeam.visible = !!ev && !(ev.kind === 'light' && ev.by >= 0);
    const key = ev?.kind === 'rings' ? ev.path.join() : '';
    if (key !== this.evKey) {
      this.evKey = key;
      for (const m of this.evRings) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      this.evRings = [];
      if (ev?.kind === 'rings') for (let i = 0; i + 2 < ev.path.length; i += 3) {
        const m = buildRing(RING_R), p = ev.path;
        m.position.set(p[i], p[i + 1], p[i + 2]);
        const j = i ? i - 3 : i, n = i ? i : i + 3;
        m.rotation.y = Math.atan2(p[n] - p[j], p[n + 2] - p[j + 2]);
        noOutline(m); this.scene.add(m); this.evRings.push(m);
      }
    }
    if (!ev) return;
    if (ev.kind === 'star') { this.evStar.position.set(ev.x, ev.y + 2.2 + Math.sin(this.time * 2) * 0.25, ev.z); this.evStar.rotation.y = this.time; }
    if (ev.kind === 'light') {
      const c = carrier ?? ev;
      this.evLight.position.set(c.x + Math.sin(this.time * 2) * 0.9, c.y + (carrier ? 2.1 : 1.1) + Math.sin(this.time * 3) * 0.2, c.z + Math.cos(this.time * 2) * 0.9);
    }
    this.evRings.forEach((m, i) => {
      m.visible = i >= ev.n;
      const next = i === ev.n, mat = m.material as THREE.MeshBasicMaterial;
      mat.color.set(next ? '#ffe066' : '#8ae8ff'); mat.opacity = next ? 0.95 : 0.5;
      m.scale.setScalar(next ? 1 + Math.sin(this.time * 6) * 0.05 : 1);
    });
    const o = ev.kind === 'rings' ? Math.min(ev.n * 3, ev.path.length - 3) : -1;
    this.evBeam.position.set(o >= 0 ? ev.path[o] : ev.x, o >= 0 ? ev.path[o + 1] - 90 : ev.y, o >= 0 ? ev.path[o + 2] : ev.z);
  }

  /** Dragonfire: a dragon of flame rushes along the ground. */
  dragon(x: number, z: number, dx: number, dz: number) {
    const d = buildDragon(true, 0.75);
    noOutline(d.g);
    d.g.rotation.y = Math.atan2(dx, dz);
    d.g.position.set(x + dx * 9, groundAt(x, z) + 3, z + dz * 9);
    d.g.scale.setScalar(0.01);
    this.scene.add(d.g);
    this.flames.push({ d, x, z, dx, dz, t: 0 });
  }

  // ---------- light ----------
  setLight(l: Light, focus: THREE.Vector3) {
    const day = l.day;
    // Solenne flies across the sky from east to west; at night she's under the world
    const ang = l.sun * Math.PI;
    const dir = new THREE.Vector3(Math.cos(ang) * 0.9, Math.sin(ang) * 0.75 + 0.05, -0.35).normalize();
    const d = this.sky.dragon.g;
    d.visible = day > 0.05;
    d.position.copy(focus).addScaledVector(dir, 560);
    d.lookAt(focus.clone().addScaledVector(new THREE.Vector3(Math.cos(ang + 0.1) * 0.9, Math.sin(ang + 0.1) * 0.75 + 0.05, -0.35).normalize(), 560));
    this.sky.dragon.wings.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * Math.sin(this.time * 1.6) * 0.45; });
    // sick Solenne is dim and red; once she's lit again she's bright gold
    const sick = l.done ? 0 : 1;
    // the moon (only after the ending)
    this.sky.moon.visible = l.done && day < 0.6;
    this.sky.moon.position.copy(focus).addScaledVector(new THREE.Vector3(-0.5, 0.55, -0.6).normalize(), 600);
    // colors
    const sunset = l.sunset;
    const topDay = new THREE.Color('#4a82d8'), topNight = new THREE.Color('#0e1030'), topDusk = new THREE.Color('#4a3a7a');
    const midDay = new THREE.Color('#f8d8b0'), midNight = new THREE.Color('#2a2050'), midDusk = new THREE.Color('#ff8a4a');
    const u = this.sky.domeMat.uniforms;
    (u.top.value as THREE.Color).copy(topNight).lerp(topDay, day).lerp(topDusk, sunset * 0.7);
    (u.mid.value as THREE.Color).copy(midNight).lerp(midDay, day).lerp(midDusk, sunset * 0.8);
    (u.bottom.value as THREE.Color).copy(u.mid.value as THREE.Color).multiplyScalar(0.85);
    this.sky.dome.position.copy(this.camera.position);
    this.sky.stars.position.copy(this.camera.position);
    (this.sky.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - day * 1.6);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(u.mid.value as THREE.Color).lerp(new THREE.Color('#9a9ab8'), 0.25);
    fog.near = 60 + day * 40; fog.far = 260 + day * 200;
    this.hemi.color.set('#ffe8c8').lerp(new THREE.Color('#7a8ad0'), 1 - day);
    this.hemi.groundColor.set('#4a5a3a').lerp(new THREE.Color('#2a2a48'), 1 - day);
    this.hemi.intensity = 1.05 + day * 0.75;
    this.sunLight.color.set(sick ? '#ffc890' : '#fff0d0').lerp(new THREE.Color('#ff8a4a'), sunset);
    if (day < 0.15) this.sunLight.color.set('#8aa0e0');
    this.sunLight.intensity = 0.5 + day * 2.4;
    const ld = day > 0.15 ? dir : new THREE.Vector3(-0.4, 0.8, -0.3).normalize();
    this.sunLight.position.copy(focus).addScaledVector(ld, 120);
    this.sunLight.target.position.copy(focus);
    this.renderer.toneMappingExposure = 0.9 + day * 0.3;
    // windows and lamps glow at night
    const night = 1 - day;
    for (const m of this.windowMats) m.emissiveIntensity = night * 1.4;
    this.nightK = night;
    this.hearthLight.intensity = 30 + night * 70;
  }

  // ---------- people ----------
  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      const key = JSON.stringify(s.look) + s.name + s.role;
      let v = this.people.get(s.id);
      if (v && v.key !== key) { this.scene.remove(v.rig.root); this.people.delete(s.id); v = undefined; }
      if (!v) v = this.makePerson(s, key);
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      const r = v.rig.root;
      if (s.me) v.pos.set(s.x, s.y, s.z);
      else v.pos.lerp(new THREE.Vector3(s.x, s.y, s.z), Math.min(1, dt * 12));
      const moved = Math.hypot(v.pos.x - v.px, v.pos.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(10, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = v.pos.x; v.pz = v.pos.z;
      r.position.copy(v.pos);
      r.rotation.set(0, s.yaw, 0);
      const role = ROLES[s.role];
      const gliding = s.mode === 2, climbing = s.mode === 1, swimming = s.mode === 3;
      if (s.down) {
        animate(v.rig, this.time, 0);
        r.rotation.x = -Math.PI / 2; r.position.y = s.y + 0.2;
      } else if (gliding) {
        animate(v.rig, this.time, 0);
        v.rig.arm[0].rotation.set(-2.9, 0, 0.25); v.rig.arm[1].rotation.set(-2.9, 0, -0.25);
        v.rig.leg[0].rotation.x = 0.3; v.rig.leg[1].rotation.x = 0.15;
        r.rotation.x = 0.25;
      } else if (climbing) {
        animate(v.rig, this.time, 0);
        const k = Math.sin(this.time * 8);
        v.rig.arm[0].rotation.set(-2.6 + k * 0.4, 0, 0.2); v.rig.arm[1].rotation.set(-2.6 - k * 0.4, 0, -0.2);
        v.rig.leg[0].rotation.x = -0.6 - k * 0.3; v.rig.leg[1].rotation.x = -0.6 + k * 0.3;
      } else if (swimming) {
        animate(v.rig, this.time, 4);
        r.rotation.x = 1.1; r.position.y = s.y - 0.6;
      } else {
        animate(v.rig, this.time, v.speed, 0, role.melee ? { swing: v.swingT } : v.swingT < 1 ? { aim: 0 } : {});
        if (s.flags & 4) { v.rig.arm[0].rotation.set(-1.4, 0.4, 0.4); }
      }
      v.glider.visible = gliding;
      v.weapon.visible = !gliding && !climbing && !swimming;
      if (v.shield) v.shield.visible = v.weapon.visible;
      v.lantern.visible = !s.down;
      if (v.lanternLight) v.lanternLight.intensity = s.down ? 0 : 2 + this.nightK * 6;
      v.aura.visible = !!(s.flags & 8) || !!(s.flags & 4);
      if (v.aura.visible) {
        const m = v.aura.material as THREE.MeshBasicMaterial;
        m.color.set(s.flags & 4 ? '#8ab8ff' : s.flags & 8 ? '#ff6a4a' : '#ffb060');
        m.opacity = 0.25 + Math.sin(this.time * 6) * 0.05;
      }
      if (v.tag) v.tag.visible = !s.down || Math.sin(this.time * 6) > 0;
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { this.scene.remove(v.rig.root); this.people.delete(id); }
  }

  private makePerson(s: ShownP, key: string): PersonV {
    const rig = bakeRig(chibify(buildPerson(s.look)));
    const role = ROLES[s.role];
    const tag = s.me ? null : nameTag(s.name, '#ffffff', `${role.icon} ${role.name}`);
    if (tag) { tag.position.y = 1.75; rig.root.add(tag); }
    // a cape in the role's color, so you can tell the roles apart
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.85, 1, 3).translate(0, -0.42, 0), toon({ color: role.color, side: THREE.DoubleSide }));
    cape.position.set(0, 0.58, -0.13); cape.rotation.x = 0.15;
    addToTorso(rig, cape);
    const pad = toon({ color: role.color });
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).scale(1.2, 0.7, 1.1), pad); p.position.set(sx * 0.2, 0.52, 0); addToTorso(rig, p); }
    const weapon = buildWeapon(role.weapon);
    weapon.rotation.x = Math.PI / 2;
    if (role.weapon === 'bow') weapon.rotation.set(0, 0, 0);
    rig.hand[1].add(weapon);
    let shield: THREE.Group | null = null;
    if (role.weapon === 'sword') { shield = buildShield(role.color); shield.position.set(0, 0, 0.06); rig.hand[0].add(shield); }
    if (role.weapon === 'claws' || role.weapon === 'fists') { const w2 = buildWeapon(role.weapon); w2.rotation.x = Math.PI / 2; rig.hand[0].add(w2); }
    const glider = buildGlider(role.color);
    glider.position.y = -0.6; // the glider was made for a taller person
    rig.root.add(glider);
    const lan = buildLantern();
    lan.g.position.set(0, -0.35, 0.05);
    rig.hand[0].add(lan.g);
    let lanternLight: THREE.PointLight | null = null;
    if (s.me || !this.phone) { lanternLight = new THREE.PointLight('#ffc060', 0, 18, 1.3); lanternLight.position.set(0, 0.2, 0.4); lan.g.add(lanternLight); }
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.1, 14, 10), new THREE.MeshBasicMaterial({ color: '#ffb060', transparent: true, opacity: 0.2, depthWrite: false }));
    aura.position.y = 0.7;
    aura.scale.setScalar(0.85);
    rig.root.add(aura);
    noOutline(rig.root);
    this.scene.add(rig.root);
    const v: PersonV = { rig, key, tag, weapon, shield, glider, lantern: lan.g, lanternLight, aura, role: s.role, lastSwing: s.swing, swingT: 1, px: s.x, pz: s.z, speed: 0, pos: new THREE.Vector3(s.x, s.y, s.z) };
    this.people.set(s.id, v);
    return v;
  }

  // ---------- the Legion ----------
  setEnemies(es: number[], dt: number) {
    for (const v of this.enemies.values()) v.seen = false;
    for (let i = 0; i < es.length; i += ES) {
      const id = es[i], k = es[i + 1];
      const x = es[i + 2] / 100, y = es[i + 3] / 100, z = es[i + 4] / 100, yaw = es[i + 5] / 100, hp = es[i + 6], max = es[i + 7], atk = es[i + 8];
      let v = this.enemies.get(id);
      if (!v) {
        v = { rig: null, k, x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, speed: 0, bar: null, barV: -1, flags: 0, atk, atkT: 1, seen: true };
        if (k === EK.king) { v.king = buildKing(); noOutline(v.king.g); this.add(v.king.g, x, y, z, 0, true); }
        else if (k === EK.chain) { v.stone = buildChainStone(); noOutline(v.stone.g); this.add(v.stone.g, x, CRATER.floor, z, 0, true); }
        else if (k === EK.heart) { v.heart = buildHeart(SMOTHER_R); noOutline(v.heart.g); this.add(v.heart.g, x, y, z, 0, true); }
        else {
          v.rig = buildEnemy(k);
          noOutline(v.rig.root);
          const elite = ELITES[(es[i + 9] >> 3) & 7];
          if (elite?.name) {
            // a special shadow glows in its own color
            v.aura = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.05, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: elite.color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
            v.aura.position.y = 0.12;
            const tag = nameTag(elite.name, elite.color);
            tag.scale.multiplyScalar(0.55); tag.position.y = ENEMIES[k].size * 2.1 + 0.6;
            v.rig.root.add(v.aura, tag);
            noOutline(v.aura);
          }
          this.add(v.rig.root, x, y, z, 0, true);
        }
        this.enemies.set(id, v);
      }
      v.seen = true;
      v.flags = es[i + 9];
      v.tx = x; v.ty = y; v.tz = z; v.tyaw = yaw;
      if (atk !== v.atk) { v.atk = atk; v.atkT = 0; }
      const frac = Math.max(0, hp / max);
      const pct = Math.round(frac * 50);
      if (pct !== v.barV && k !== EK.king) {
        v.barV = pct;
        const holder = v.rig?.root ?? v.stone?.g ?? v.heart?.crystal;
        if (v.bar) { holder?.remove(v.bar); (v.bar.material as THREE.SpriteMaterial).map?.dispose(); v.bar.material.dispose(); }
        v.bar = healthBar(frac, k === EK.chain ? '#8ab8ff' : '#c070ff');
        v.bar.position.y = k === EK.chain ? 4.2 : k === EK.heart ? 3.4 : ENEMIES[k].size * 2.1 + 0.2;
        if (k === EK.brute || k === EK.chain || k === EK.heart) v.bar.scale.set(1.6, 0.16, 1);
        if (isBeast(k)) v.bar.scale.set(3.2, 0.3, 1);
        holder?.add(v.bar);
      }
      if (v.bar) v.bar.visible = frac < 1 || k === EK.chain || k === EK.heart;
      if (v.rig) {
        v.rig.root.scale.setScalar(((v.flags >> 3) & 7) === 2 ? 1.5 : 1);
      }
    }
    for (const [id, v] of this.enemies) {
      if (!v.seen) {
        const o = v.rig?.root ?? v.king?.g ?? v.stone?.g ?? v.heart?.g;
        if (o) this.scene.remove(o);
        this.enemies.delete(id);
        continue;
      }
      const k = Math.min(1, dt * 9);
      const px = v.x, pz = v.z;
      v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k;
      let dy = v.tyaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * Math.min(1, dt * 8);
      const sp = Math.hypot(v.x - px, v.z - pz) / Math.max(dt, 0.001);
      v.speed += (sp - v.speed) * Math.min(1, dt * 6);
      v.atkT = Math.min(1, v.atkT + dt / 0.4);
      const atkPose = v.atkT < 1 ? Math.sin(v.atkT * Math.PI) : 0;
      if (v.rig) {
        v.rig.root.position.set(v.x, v.y, v.z);
        v.rig.root.rotation.y = v.yaw;
        const asleep = !!(v.flags & 64), dizzy = !!(v.flags & 128);
        animateEnemy(v.rig, this.time, v.speed, atkPose, asleep, dizzy);
        if (v.aura) (v.aura.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(this.time * 5) * 0.25;
        if (v.flags & 4 && Math.random() < dt * 12) this.puff(v.x, v.y + ENEMIES[v.k].size, v.z, '#ff9a3a', 1.4);
        if (asleep && Math.random() < dt * 1.5) this.puff(v.x, v.y + 4, v.z, '#c8b0ff', 0.6, 2.5);
        if (dizzy && Math.random() < dt * 14) this.puff(v.x + Math.sin(this.time * 6) * 1.6, v.y + 4.6, v.z + Math.cos(this.time * 6) * 1.6, '#ffe066', 0.6, 1.8);
      } else if (v.king) {
        const g = v.king.g;
        g.position.set(v.x, v.y + Math.sin(this.time * 0.8) * 0.6, v.z);
        const cam = this.camera.position;
        g.rotation.y = Math.atan2(cam.x - v.x, cam.z - v.z);
        v.king.crown.rotation.y += dt * 0.4;
        v.king.hands.forEach((h, i) => { h.rotation.x = -0.3 - atkPose * 1.2 + Math.sin(this.time + i) * 0.15; });
      } else if (v.heart) {
        v.heart.crystal.rotation.y += dt * 0.6;
        v.heart.crystal.position.y = 2.2 + Math.sin(this.time * 1.4) * 0.25;
        const beat = 1 + Math.max(0, Math.sin(this.time * 3)) * 0.08 + (v.atkT < 1 ? 0.1 : 0);
        v.heart.crystal.scale.setScalar(beat);
      } else if (v.stone) {
        v.stone.rune.rotation.y += dt * 1.5;
        v.stone.rune.position.y = 2.4 + Math.sin(this.time * 2) * 0.2;
      }
    }
  }

  setProjectiles(pr: number[]) {
    const n = pr.length / PRS;
    while (this.projMeshes.length < n) { const m = new THREE.Mesh(this.projGeo, new THREE.MeshBasicMaterial()); this.scene.add(m); this.projMeshes.push(m); }
    this.projMeshes.forEach((m, i) => {
      if (i >= n) { m.visible = false; return; }
      const o = i * PRS, kind = pr[o];
      let mat = this.projMats.get(kind);
      if (!mat) { mat = new THREE.MeshBasicMaterial({ color: PROJ_COLORS[kind] ?? 0xffffff }); this.projMats.set(kind, mat); }
      m.material = mat;
      const arrow = kind === PK.arrow || kind === PK.bolt || kind === PK.ballista;
      m.geometry = arrow ? this.arrowGeo : this.projGeo;
      const nx = pr[o + 1] / 100, ny = pr[o + 2] / 100, nz = pr[o + 3] / 100;
      m.position.set(nx, ny, nz);
      m.rotation.set(-pr[o + 5] / 100, pr[o + 4] / 100, 0, 'YXZ');
      m.scale.setScalar(kind === PK.orb ? 2.2 : kind === PK.ballista ? 2 : kind === PK.dark ? 1.6 : 1);
      m.visible = true;
    });
  }

  setTurrets(ts: number[]) {
    const n = ts.length / TS;
    while (this.turrets.length < n) { const t = this.turretTemplate.clone(); this.scene.add(t); this.turrets.push(t); }
    this.turrets.forEach((t, i) => {
      t.visible = i < n;
      if (i < n) t.position.set(ts[i * TS] / 100, ts[i * TS + 1] / 100 + 0.35, ts[i * TS + 2] / 100);
    });
  }

  // ---------- effects ----------
  private addFx(o: THREE.Object3D, life: number, kind: string, extra: Partial<Fx> = {}) {
    noOutline(o);
    this.scene.add(o);
    this.fx.push({ o, life, max: life, kind, ...extra });
  }

  puff(x: number, y: number, z: number, color: string | number, spd = 2, size = 1) {
    if (this.fx.length > 400) return;
    const m = new THREE.Mesh(new THREE.SphereGeometry((0.07 + Math.random() * 0.07) * size, 6, 4), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2;
    this.addFx(m, 0.7, 'puff', { vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }

  ring(x: number, y: number, z: number, r: number, color: string, life = 0.6) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y + 0.15, z);
    this.addFx(m, life, 'ring', { r });
  }

  mark(x: number, y: number, z: number, r: number, life: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b080ff', transparent: true, opacity: 0.35, depthWrite: false }));
    m.position.set(x, y + 0.2, z);
    this.addFx(m, life, 'mark');
  }

  text(x: number, y: number, z: number, s: string, color = '#ffe066') {
    const t = nameTag(s, color);
    t.scale.multiplyScalar(0.5);
    t.position.set(x + (Math.random() - 0.5) * 0.5, y, z);
    this.addFx(t, 0.8, 'text');
  }

  pillar(x: number, y: number, z: number, color: string) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(x, y + 20, z);
    this.addFx(m, 1.6, 'pillar');
  }

  flash(x: number, y: number, z: number, color: string, power = 60, range = 14) {
    const l = new THREE.PointLight(color, power, range, 1.5);
    l.position.set(x, y, z);
    this.addFx(l, 0.35, 'flash', { r: power });
  }

  // ---------- camera and drawing ----------
  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number }) {
    this.time += dt;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const eye = new THREE.Vector3(cam.x - fz * 0.6, cam.y + 1.7, cam.z + fx * 0.6);
    let dist = cam.dist;
    // don't go inside walls and hills: pull the camera in
    for (let t = 0.8; t < cam.dist; t += 0.4) {
      const px = eye.x - fx * cp * t, py = eye.y - sp * t + 0.4, pz = eye.z - fz * cp * t;
      if (py < groundAt(px, pz) + 0.3) { dist = Math.max(0.8, t - 0.4); break; }
    }
    const pos = new THREE.Vector3(eye.x - fx * cp * dist, eye.y - sp * dist + 0.4, eye.z - fz * cp * dist);
    const minY = Math.max(groundAt(pos.x, pos.z), WATER) + 0.35;
    if (pos.y < minY) pos.y = minY;
    this.camera.position.lerp(pos, Math.min(1, dt * 18));
    this.camera.lookAt(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
    // NPCs bob, the updrafts rise, water moves
    this.npcs.forEach((n, i) => { n.position.y = groundAt(n.position.x, n.position.z) + Math.abs(Math.sin(this.time * 1.5 + i)) * 0.04; });
    for (const u of this.updrafts) {
      const pos2 = (u.geometry.attributes.position as THREE.BufferAttribute);
      const h = u.userData.h as number;
      for (let i = 0; i < pos2.count; i++) { let y = pos2.getY(i) + dt * 7; if (y > h) y = 0; pos2.setY(i, y); }
      pos2.needsUpdate = true;
    }
    this.water.position.y = WATER + Math.sin(this.time * 0.8) * 0.05;
    this.sleeping.g.position.y = CRATER.floor + 2.2 + Math.sin(this.time * 0.4) * 0.15; // she's breathing
    this.flames = this.flames.filter((f) => {
      f.t += dt;
      const go = 9 + Math.max(0, f.t - 0.4) * 45, x = f.x + f.dx * go, z = f.z + f.dz * go;
      f.d.g.position.set(x, groundAt(Math.max(-SIZE, Math.min(SIZE, x)), Math.max(-SIZE, Math.min(SIZE, z))) + 3.2, z);
      f.d.g.scale.setScalar(0.75 * Math.min(1, f.t * 3));
      f.d.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * Math.sin(f.t * 14) * 0.5; });
      for (let i = 0; i < 4; i++) this.puff(x + (Math.random() - 0.5) * 7, f.d.g.position.y - 1.5, z + (Math.random() - 0.5) * 7, i % 2 ? '#ff8a2a' : '#ffe066', 3, 3);
      if (f.t < 1.75) return true;
      this.scene.remove(f.d.g);
      return false;
    });
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      const mm = (f.o as THREE.Mesh).material as THREE.MeshBasicMaterial;
      if (f.kind === 'puff') { f.vy! -= 6 * dt; f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt; mm.opacity = k; }
      else if (f.kind === 'ring') { f.o.scale.setScalar((f.r ?? 3) * (1 - k * 0.85)); mm.opacity = k; }
      else if (f.kind === 'text') { f.o.position.y += dt * 1.4; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k; }
      else if (f.kind === 'mark') mm.opacity = 0.2 + (1 - k) * 0.5 + Math.sin(this.time * 20) * 0.1;
      else if (f.kind === 'pillar') { mm.opacity = k * 0.6; f.o.scale.set(1 + (1 - k) * 2, 1, 1 + (1 - k) * 2); }
      else if (f.kind === 'flash') (f.o as THREE.PointLight).intensity = (f.r ?? 60) * k;
      if (f.life <= 0) {
        this.scene.remove(f.o);
        const m = f.o as THREE.Mesh;
        if (f.kind !== 'flash') { m.geometry?.dispose?.(); (m.material as THREE.Material)?.dispose?.(); }
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    if (this.outline) this.outline.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  aimRay() {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return { o, d };
  }

  /** Where the middle of the screen points: the first enemy near the ray (a little help aiming), or the ground. */
  aimPoint(): THREE.Vector3 {
    const { o, d } = this.aimRay();
    let best = 70, bestMiss = Infinity, pick: THREE.Vector3 | null = null;
    for (const v of this.enemies.values()) {
      if (v.k === EK.king) continue;
      const size = v.k === EK.chain ? 1.5 : ENEMIES[v.k].size;
      const c = new THREE.Vector3(v.x, (v.k === EK.chain ? CRATER.floor + 2.4 : v.y + size), v.z);
      const tc = c.clone().sub(o).dot(d);
      if (tc < 2 || tc > best) continue;
      const miss = o.clone().addScaledVector(d, tc).distanceTo(c);
      const allow = size * 0.9 + 0.6 + tc * 0.05; // aim assist grows with distance
      if (miss < allow && miss / tc < bestMiss) { bestMiss = miss / tc; pick = c; }
    }
    if (pick) return pick;
    for (let t = 2; t < best; t += 0.6) {
      const p = o.clone().addScaledVector(d, t);
      if (p.y < groundAt(p.x, p.z)) { best = t; break; }
    }
    return o.clone().addScaledVector(d, best);
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); });
  }
}
