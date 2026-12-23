// Eight Crowns' drawing: the kingdom (hills, forests, the walled town with its Crown Altar, the Greyvale and the
// Throne of Thorns), the heirs, enemies, buildings, shard beacons, effects and an over-the-shoulder camera.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import { animate, bakeRig, cloneRig, healthBar, nameTag, type Rig } from '../zombie-invasion/models';
import {
  animateM, banner, beamMat, buildAltar, buildBallista, buildLater, dressBuilding, buildBuilding, buildDarkKnight, buildGolem, buildGriffin, buildHeir, buildMaren, buildPlot,
  buildSoldier, buildThornling, buildVillager, buildWolf, glowMat, mat, mesh, noOutline, noiseCanvas, oakParts, pineParts, roofTex, stoneTex, tex, toon, type MRig,
} from './models';
import {
  ALTAR, BELL, GATE_ANGLES, GATE_HALF, HEIRS, KEEP, KEEP_WALL, MAREN, NODES, NODE, PLOTS, SCENERY, SHARDS, TOWN_R, WORLD_R, heightAt,
} from './world';
import { RARITY_COLORS } from './loot';
import { GROW } from './kingdom';
import { EK, ES, IT, PK, PR, RING, type KState } from './sim';

export interface ShownP {
  id: number; me: boolean; name: string; heir: number; lvl: number;
  x: number; y: number; z: number; yaw: number; pitch: number; hp: number; max: number;
  swing: number; dead: boolean; fly: boolean; sp: number; buff: boolean; ranged: boolean;
}

interface PersonV { rig: Rig; heir: number; tag: THREE.Sprite | null; tagKey: string; griffin: ReturnType<typeof buildGriffin>; aura: THREE.Mesh; lastSwing: number; swingT: number; aimT: number; px: number; pz: number; speed: number; flyT: number }
interface EntV { kind: number; rig?: Rig; m?: MRig; root: THREE.Group; x: number; y: number; z: number; yaw: number; tx: number; ty: number; tz: number; tyaw: number; speed: number; bar: THREE.Sprite | null; barV: number; atk: number; atkT: number; seen: boolean; ice: THREE.Mesh | null; helmet: THREE.Object3D[] }
interface Fx { o: THREE.Object3D; life: number; max: number; kind: 'puff' | 'ring' | 'text' | 'flash' | 'beam' | 'spark' | 'rain'; vx?: number; vy?: number; vz?: number; r?: number }
interface Walker { rig: Rig; a: number; b: number; t: number; speed: number; from: [number, number]; to: [number, number] }

const MOODS = {
  day: { top: '#3a7ad8', mid: '#8cc0f0', low: '#e8e0c8', fog: '#b8d4ec', sun: '#fff2d8', sunI: 3.2, hemi: 1.7, exp: 1.15 },
  war: { top: '#2a2040', mid: '#a04a3a', low: '#f0a060', fog: '#a08070', sun: '#ffb070', sunI: 2.6, hemi: 1.3, exp: 1.2 },
  feast: { top: '#141a40', mid: '#3a3a7a', low: '#e08a5a', fog: '#4a4a70', sun: '#b0c0ff', sunI: 1.6, hemi: 1.2, exp: 1.35 },
  boss: { top: '#140a24', mid: '#4a2a6a', low: '#a04a7a', fog: '#4a3058', sun: '#d0a0ff', sunI: 2.0, hemi: 1.2, exp: 1.3 },
};
type Mood = keyof typeof MOODS;

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  private outline: OutlineEffect;
  private people = new Map<number, PersonV>();
  private ents = new Map<number, EntV>();
  private rigCache = new Map<string, Rig>();
  private fx: Fx[] = [];
  private time = 0;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private mood: Mood | '' = '';
  private skyMats: Record<string, THREE.Texture> = {};
  private plotObjs = new Map<number, { kind: number; lv?: number; broken?: boolean; g: THREE.Group & { spin?: THREE.Object3D } }>();
  private altarShards: THREE.Mesh[];
  private crown: THREE.Group;
  private beacons: { g: THREE.Group; beam: THREE.Mesh; gem: THREE.Mesh; camp: THREE.Group; heir: number }[] = [];
  private nodeMeshes: THREE.InstancedMesh[][] = [];
  private nodeDown = new Set<number>();
  private ringMesh: THREE.Mesh;
  private flags: THREE.Object3D[] = [];
  private proj: Map<number, THREE.Mesh[]> = new Map();
  private items = new Map<number, { m: THREE.Mesh; born: number }>();
  private walkers: Walker[] = [];
  private villagers = 0;
  private clouds: THREE.Group;
  private phone: boolean;
  private kingRevealed = false;
  private maren: Rig;
  shake = 0;
  private bell!: THREE.Group;
  private reticle!: THREE.Mesh;
  private bellSwing = 0;

  constructor(private canvas: HTMLCanvasElement, phone: boolean) {
    this.phone = phone;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.4 : 2, devicePixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = !phone;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.hemi = new THREE.HemisphereLight('#d8e8ff', '#5a6a3a', 1.7);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff2d8', 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -40; sc.right = sc.top = 40; sc.near = 5; sc.far = 220;
    this.sun.shadow.bias = -0.0006;
    this.scene.add(this.sun, this.sun.target);
    this.scene.add(this.camera);
    this.buildTerrain();
    this.buildScenery();
    this.buildTown();
    const a = buildAltar();
    this.scene.add(a.g);
    this.altarShards = a.shards; this.crown = a.crown;
    this.buildKeep();
    this.buildBeacons();
    this.maren = bakeRig(buildMaren());
    this.maren.root.position.set(MAREN.x, 0.1, MAREN.z);
    this.maren.root.rotation.y = 0.6;
    const mt = nameTag('Old Maren', '#ffe8b0', 'E to talk');
    mt.position.y = 1.7;
    this.maren.root.add(mt);
    this.scene.add(this.maren.root);
    this.ringMesh = mesh(new THREE.RingGeometry(RING.r - 0.35, RING.r, 40).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#ffd860', transparent: true, opacity: 0.8 })), RING.x, 0.17, RING.z);
    this.scene.add(this.ringMesh);
    // the war bell by the altar
    const bell = new THREE.Group();
    const wood = toon({ color: '#7a5030' });
    for (const s of [-1, 1]) bell.add(mesh(new THREE.BoxGeometry(0.25, 3.2, 0.25), wood, s * 1.1, 1.6, 0));
    bell.add(mesh(new THREE.BoxGeometry(2.6, 0.3, 0.35), wood, 0, 3.2, 0));
    bell.add(mesh(new THREE.CylinderGeometry(0.25, 0.75, 1.1, 14, 1, true), toon({ color: '#e0b040', side: THREE.DoubleSide }), 0, 2.4, 0));
    bell.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), toon({ color: '#6a4a20' }), 0, 1.85, 0));
    const bt = nameTag('War Bell', '#ffd860', 'E to ring');
    bt.position.y = 4;
    bell.add(bt);
    bell.position.set(BELL.x, heightAt(BELL.x, BELL.z), BELL.z);
    bell.rotation.y = -0.6;
    this.bell = bell;
    this.scene.add(bell);
    // where the mouse points (top-down aiming)
    this.reticle = mesh(new THREE.RingGeometry(0.45, 0.62, 28).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#fff6c0', transparent: true, opacity: 0.85, depthTest: false })));
    this.reticle.renderOrder = 10;
    this.reticle.visible = false;
    this.scene.add(this.reticle);
    this.clouds = new THREE.Group();
    const cm = noOutline(new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
    for (let i = 0; i < 26; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) c.add(new THREE.Mesh(new THREE.IcosahedronGeometry(4 + Math.random() * 4, 1), cm).translateX(k * 5 - 10).translateY(Math.random() * 2));
      c.position.set((Math.random() - 0.5) * 500, 70 + Math.random() * 40, (Math.random() - 0.5) * 500);
      this.clouds.add(c);
    }
    this.scene.add(this.clouds);
    this.setMood('day');
    this.outline = new OutlineEffect(this.renderer, { defaultThickness: phone ? 0.0045 : 0.0035, defaultColor: [0.08, 0.06, 0.08], defaultAlpha: 1 });
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- the world ----------
  private buildTerrain() {
    const size = WORLD_R * 2 + 40, seg = this.phone ? 150 : 200;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color(), grass = new THREE.Color('#7cb84a'), grass2 = new THREE.Color('#5a9a3a'), dirt = new THREE.Color('#b09068'), cobble = new THREE.Color('#c8bca4');
    const grey = new THREE.Color('#8a9070'), rock = new THREE.Color('#8a847a'), snow = new THREE.Color('#f4f4fa'), dark = new THREE.Color('#4a4050'), thorn = new THREE.Color('#5a5048');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const r = Math.hypot(x, z);
      const n = Math.sin(x * 0.21) * Math.cos(z * 0.17) * 0.5 + 0.5;
      c.copy(grass).lerp(grass2, n * 0.7);
      if (r < TOWN_R + 1) {
        // the town: grass with cobbled squares and a ring road
        if (r < 10 || Math.abs(r - 20) < 3 || Math.abs(r - 44) < 2.5) c.copy(cobble).multiplyScalar(0.92 + n * 0.12);
      }
      // the gate roads
      for (const g of GATE_ANGLES) {
        const gx = Math.cos(g), gz = Math.sin(g);
        const along = x * gx + z * gz, across = Math.abs(-x * gz + z * gx);
        if (along > 8 && across < 3.2 && along < (g === -Math.PI / 2 ? 120 : 75)) c.copy(r < TOWN_R ? cobble : dirt).multiplyScalar(0.9 + n * 0.15);
      }
      if (z < -45 && Math.abs(x) > 3.2) c.lerp(grey, Math.min(1, (-z - 45) / 60) * 0.7);
      const dk = Math.hypot(x - KEEP.x, z - KEEP.z);
      if (dk < KEEP_WALL + 12) c.lerp(dk < KEEP_WALL ? dark : thorn, dk < KEEP_WALL ? 0.9 : 0.6);
      if (h > 9) c.lerp(rock, Math.min(1, (h - 9) / 8));
      if (h > 26) c.lerp(snow, Math.min(1, (h - 26) / 8));
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const t = tex('grass', () => noiseCanvas(256, '#d8d8d8', [['#a0a0a0', 160, 1, 4], ['#ffffff', 120, 1, 3]], 30), 90);
    const m = noOutline(toon({ color: '#ffffff', vertexColors: true, map: t }));
    const ground = new THREE.Mesh(geo, m);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // water far out, under the mountains' feet
    const water = new THREE.Mesh(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), noOutline(toon({ color: '#5a8aba' })));
    water.position.y = -1;
    this.scene.add(water);
  }

  private instanced(geos: THREE.BufferGeometry[], mats: THREE.Material[], spots: { x: number; z: number; s: number; y?: number }[], shadow = true) {
    const list: THREE.InstancedMesh[] = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    geos.forEach((g, gi) => {
      const im = new THREE.InstancedMesh(g, mats[gi], spots.length);
      spots.forEach((s, i) => {
        e.set(0, (s.x * 13.7 + s.z * 7.1) % 6.28, 0);
        q.setFromEuler(e);
        m4.compose(new THREE.Vector3(s.x, s.y ?? heightAt(s.x, s.z) - 0.1, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
        im.setMatrixAt(i, m4);
      });
      im.castShadow = shadow; im.receiveShadow = true;
      this.scene.add(im);
      list.push(im);
    });
    return list;
  }

  private buildScenery() {
    const bark = toon({ map: tex('trunk', () => noiseCanvas(64, '#6a4a2a', [['#3a2a1a', 20, 1, 4]], 20)), color: '#ffffff' });
    const pineM = toon({ color: '#2e6a3a' }), oakM = toon({ color: '#4a9a3a' }), oakM2 = toon({ color: '#5aaa44' });
    const p = pineParts(), o = oakParts();
    const pines = SCENERY.filter((s) => s.kind === 'pine'), oaks = SCENERY.filter((s) => s.kind === 'oak');
    this.cutGroups.push({ ims: this.instanced([p.trunk, ...p.leaves], [bark, pineM, pineM, pineM], pines), spots: pines, hidden: new Set() });
    this.cutGroups.push({ ims: this.instanced([o.trunk, ...o.leaves], [bark, oakM, oakM2, oakM, oakM2], oaks), spots: oaks, hidden: new Set() });
    const bushes = SCENERY.filter((s) => s.kind === 'bush');
    this.instanced([new THREE.IcosahedronGeometry(0.9, 1).translate(0, 0.5, 0), new THREE.IcosahedronGeometry(0.6, 1).translate(0.6, 0.4, 0.2)], [toon({ color: '#4a8a34' }), toon({ color: '#6aa844' })], bushes, false);
    const boulders = SCENERY.filter((s) => s.kind === 'boulder');
    this.instanced([new THREE.DodecahedronGeometry(1.4, 0).scale(1, 0.7, 1).translate(0, 0.5, 0)], [toon({ map: stoneTex(), color: '#c0bab0' })], boulders);
    // flowers in the meadows
    const flowers: { x: number; z: number; s: number }[] = [];
    for (let i = 0; i < 500; i++) { const a = i * 2.39, r = TOWN_R + 6 + (i % 97) * 1.2; const x = Math.cos(a) * r, z = Math.sin(a) * r; if (z > -40) flowers.push({ x, z, s: 1 }); }
    this.instanced([new THREE.SphereGeometry(0.15, 6, 4).translate(0, 0.25, 0)], [noOutline(toon({ color: '#ffe060', emissive: '#604000', emissiveIntensity: 0.3 }))], flowers.filter((_, i) => i % 2), false);
    this.instanced([new THREE.SphereGeometry(0.15, 6, 4).translate(0, 0.25, 0)], [noOutline(toon({ color: '#ff7eb6' }))], flowers.filter((_, i) => !(i % 2)), false);
    // resource nodes (they can be cut down, so each kind gets its own instanced meshes)
    const trees = NODES.filter((n) => n.kind === NODE.tree), rocks = NODES.filter((n) => n.kind === NODE.rock), gold = NODES.filter((n) => n.kind === NODE.gold);
    const fruit = toon({ color: '#3a8a30' });
    this.nodeMeshes[NODE.tree] = this.instanced([o.trunk, o.leaves[0], o.leaves[1], o.leaves[2]], [bark, fruit, oakM2, fruit], trees);
    this.cutGroups.push({ ims: this.nodeMeshes[NODE.tree], spots: trees, hidden: new Set(), ids: trees.map((t) => t.id) });
    const rockG = new THREE.DodecahedronGeometry(1.3, 0).scale(1, 0.8, 1).translate(0, 0.6, 0);
    this.nodeMeshes[NODE.rock] = this.instanced([rockG, new THREE.DodecahedronGeometry(0.7, 0).translate(0.9, 0.4, 0.5)], [toon({ map: stoneTex(), color: '#d8d2c8' }), toon({ map: stoneTex(), color: '#b8b2a8' })], rocks);
    const crystals = new THREE.OctahedronGeometry(0.35).scale(0.6, 1.4, 0.6);
    const cg = [crystals.clone().translate(0.3, 1.3, 0.3), crystals.clone().rotateZ(0.5).translate(-0.5, 1.1, 0), crystals.clone().rotateX(-0.4).translate(0, 1.0, -0.6)];
    this.nodeMeshes[NODE.gold] = this.instanced([rockG, ...cg], [toon({ map: stoneTex(), color: '#8a8478' }), glowMat('#ffd040', 0.7), glowMat('#ffd040', 0.7), glowMat('#ffd040', 0.7)], gold);
  }

  private buildTown() {
    const stone = toon({ map: stoneTex(), color: '#d0c8b8' }, );
    const stoneG = new THREE.Group();
    // the wall: segments between the gates, with towers
    const segs = 64;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, a2 = ((i + 1) / segs) * Math.PI * 2, mid = (a + a2) / 2;
      const inGate = GATE_ANGLES.some((g) => Math.abs(Math.atan2(Math.sin(mid - g), Math.cos(mid - g))) < GATE_HALF);
      if (inGate) continue;
      const len = TOWN_R * (a2 - a) + 0.3;
      const w = mesh(new THREE.BoxGeometry(2, 5, len), stone, Math.cos(mid) * TOWN_R, 2.5, Math.sin(mid) * TOWN_R);
      w.rotation.y = -mid;
      stoneG.add(w);
      for (let k = 0; k < 2; k++) {
        const ma = a + (a2 - a) * (0.25 + k * 0.5);
        const c = mesh(new THREE.BoxGeometry(0.6, 0.8, 0.9), stone, Math.cos(ma) * (TOWN_R + 0.7), 5.4, Math.sin(ma) * (TOWN_R + 0.7));
        c.rotation.y = -ma;
        stoneG.add(c);
      }
      if (i % 8 === 4) {
        stoneG.add(mesh(new THREE.CylinderGeometry(2.2, 2.5, 8, 10), stone, Math.cos(mid) * TOWN_R, 4, Math.sin(mid) * TOWN_R));
        stoneG.add(mesh(new THREE.ConeGeometry(2.7, 3.4, 10), toon({ map: roofTex('#3a5a9a') }), Math.cos(mid) * TOWN_R, 9.7, Math.sin(mid) * TOWN_R));
      }
    }
    // gatehouses
    GATE_ANGLES.forEach((g) => {
      for (const s of [-1, 1]) {
        const a = g + s * (GATE_HALF + 0.035);
        const x = Math.cos(a) * TOWN_R, z = Math.sin(a) * TOWN_R;
        stoneG.add(mesh(new THREE.CylinderGeometry(2.4, 2.7, 10, 10), stone, x, 5, z));
        stoneG.add(mesh(new THREE.ConeGeometry(3, 4, 10), toon({ map: roofTex('#b8483a') }), x, 12, z));
        const b = banner(s > 0 ? '#2a4aa8' : '#c0392b');
        b.position.set(Math.cos(g) * (TOWN_R + 3.2) + Math.cos(a) * 0, 0, Math.sin(g) * (TOWN_R + 3.2));
        b.position.x += -Math.sin(g) * s * 4.5; b.position.z += Math.cos(g) * s * 4.5;
        b.rotation.y = -g;
        this.flags.push(b.getObjectByName('flag')!);
        stoneG.add(b);
      }
      const arch = mesh(new THREE.BoxGeometry(2.4, 2, TOWN_R * GATE_HALF * 2 + 2), stone, Math.cos(g) * TOWN_R, 8, Math.sin(g) * TOWN_R);
      arch.rotation.y = -g;
      stoneG.add(arch);
    });
    this.scene.add(stoneG);
    // the eight districts: a banner with each house's sigil and the empty plots
    for (let h = 0; h < 8; h++) {
      const a = (h + 0.5) * (Math.PI / 4) - Math.PI / 2;
      const b = banner(HEIRS[h].color, HEIRS[h].sigil);
      b.position.set(Math.cos(a) * 31, 0, Math.sin(a) * 31);
      b.rotation.y = -a + Math.PI / 2;
      this.flags.push(b.getObjectByName('flag')!);
      this.scene.add(b);
      // a few lamps
      const lamp = new THREE.Group();
      lamp.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 3, 6), mat('#2a2a30', 0.4, 0.6), 0, 1.5, 0));
      lamp.add(mesh(new THREE.BoxGeometry(0.35, 0.45, 0.35), glowMat('#ffd890', 1.3), 0, 3.1, 0));
      lamp.position.set(Math.cos(a + 0.4) * 20, 0, Math.sin(a + 0.4) * 20);
      this.scene.add(lamp);
    }
    for (const p of PLOTS) {
      const g = buildPlot(HEIRS[p.heir].color);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rot;
      this.scene.add(g);
      this.plotObjs.set(p.id, { kind: -1, g });
    }
    // the feast stage by the altar
    const stage = mesh(new THREE.CylinderGeometry(RING.r + 0.6, RING.r + 0.9, 0.14, 32), stone, RING.x, 0.07, RING.z);
    this.scene.add(stage);
    // a few ruined houses so the town looks lived-in (and burned) before you rebuild it
    const ruins = [[14, 12], [-15, 10], [12, -14], [-13, -15]];
    for (const [x, z] of ruins) {
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(3, 1.5, 0.4), stone, 0, 0.75, -1.2));
      g.add(mesh(new THREE.BoxGeometry(0.4, 2.2, 2.4), stone, -1.3, 1.1, 0));
      g.add(mesh(new THREE.BoxGeometry(1.2, 0.6, 0.3), toon({ color: '#3a2a20' }), 0.6, 0.3, 0.6));
      g.position.set(x, 0, z);
      g.rotation.y = Math.atan2(x, z);
      this.scene.add(g);
    }
  }

  private buildKeep() {
    const g = new THREE.Group();
    const dark = toon({ map: stoneTex(), color: '#5a5266' });
    const thorn = mat('#20141e', 0.6, 0.3);
    const red = glowMat('#ff3a5a', 1.6);
    const y = heightAt(KEEP.x, KEEP.z);
    const segs = 40;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2, a2 = ((i + 1) / segs) * Math.PI * 2, mid = (a + a2) / 2;
      const x = Math.cos(mid) * KEEP_WALL, z = Math.sin(mid) * KEEP_WALL;
      if (z > 0 && Math.abs(x) < 7) continue; // the way in
      const w = mesh(new THREE.BoxGeometry(2.2, 8, KEEP_WALL * (a2 - a) + 0.3), dark, KEEP.x + x, y + 4, KEEP.z + z);
      w.rotation.y = -mid;
      g.add(w);
      if (i % 2) { const sp = mesh(new THREE.ConeGeometry(0.4, 2.2, 5), thorn, KEEP.x + x * 1.02, y + 9, KEEP.z + z * 1.02); g.add(sp); }
      if (i % 5 === 0) {
        g.add(mesh(new THREE.CylinderGeometry(2.2, 2.6, 14, 8), dark, KEEP.x + x, y + 7, KEEP.z + z));
        g.add(mesh(new THREE.ConeGeometry(2.6, 6, 8), mat('#2a1a2a'), KEEP.x + x, y + 17, KEEP.z + z));
        g.add(mesh(new THREE.BoxGeometry(0.5, 1.2, 0.2), red, KEEP.x + x * 0.93, y + 10, KEEP.z + z * 0.93));
      }
    }
    // the great dark spires behind the throne
    for (const [dx, dz, h] of [[-14, -20, 34], [0, -24, 46], [14, -20, 34], [-22, -8, 26], [22, -8, 26]]) {
      g.add(mesh(new THREE.CylinderGeometry(2.4, 3.2, h, 8), dark, KEEP.x + dx, y + h / 2, KEEP.z + dz));
      g.add(mesh(new THREE.ConeGeometry(3.2, h * 0.4, 8), mat('#24141e'), KEEP.x + dx, y + h + h * 0.2, KEEP.z + dz));
      for (let k = 0; k < 4; k++) g.add(mesh(new THREE.BoxGeometry(0.6, 1.6, 0.3), red, KEEP.x + dx, y + 6 + k * h * 0.2, KEEP.z + dz + 3));
    }
    // the Throne of Thorns
    const tz = KEEP.z - 16;
    g.add(mesh(new THREE.CylinderGeometry(7, 8, 1.2, 10), dark, KEEP.x, y + 0.6, tz));
    for (let s = 0; s < 3; s++) g.add(mesh(new THREE.BoxGeometry(8 - s * 1.5, 0.5, 1.4), dark, KEEP.x, y + 1.4 + s * 0.5, tz + 5 - s * 1.2));
    const throne = new THREE.Group();
    throne.add(mesh(new THREE.BoxGeometry(2.6, 1.2, 2.2), thorn, 0, 2.6, 0));
    throne.add(mesh(new THREE.BoxGeometry(2.6, 6, 0.6), thorn, 0, 5, -1));
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * Math.PI - Math.PI / 2;
      const sp = mesh(new THREE.ConeGeometry(0.22, 2.4 + (k % 3), 5), thorn, Math.sin(a) * 2.4, 4 + Math.cos(a) * 3.6, -1.1 + (k % 2) * 0.3);
      sp.rotation.z = -a * 0.9;
      throne.add(sp);
    }
    throne.position.set(KEEP.x, y, tz - 2);
    g.add(throne);
    // tattered banners
    for (const s of [-1, 1]) {
      const b = mesh(new THREE.PlaneGeometry(2.4, 7, 1, 6), mat('#3a1a2a', 0.9, 0, { side: THREE.DoubleSide }), KEEP.x + s * 6, y + 7, tz - 3.5);
      g.add(b);
      this.flags.push(b);
    }
    g.add(new THREE.PointLight('#ff4060', 60, 40, 1.5).translateX(KEEP.x).translateY(y + 6).translateZ(tz));
    this.scene.add(g);
  }

  private buildBeacons() {
    for (const s of SHARDS) {
      const g = new THREE.Group();
      const y = heightAt(s.x, s.z);
      g.position.set(s.x, y, s.z);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 160, 12, 1, true), beamMat(HEIRS[s.heir].color === '#d8d2c4' ? '#ffe890' : HEIRS[s.heir].glow));
      beam.position.y = 80;
      g.add(beam);
      const gem = mesh(new THREE.OctahedronGeometry(0.7), glowMat(HEIRS[s.heir].glow, 2), 0, 2.2, 0);
      g.add(gem);
      g.add(mesh(new THREE.CylinderGeometry(1.3, 1.6, 0.6, 8), toon({ map: stoneTex(), color: '#a8a0b0' }), 0, 0.3, 0));
      // the Thornling camp: bramble walls and a spiky tent
      const camp = new THREE.Group();
      const thorn = mat('#2a1e24', 0.7), bram = toon({ color: '#4a3a4a' });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        const b = new THREE.Group();
        b.add(mesh(new THREE.IcosahedronGeometry(1.1, 0), bram, 0, 0.6, 0));
        for (let k = 0; k < 6; k++) { const c = mesh(new THREE.ConeGeometry(0.12, 0.8, 4), thorn, Math.cos(k) * 0.9, 0.8 + (k % 2) * 0.5, Math.sin(k) * 0.9); c.rotation.set(Math.sin(k), 0, Math.cos(k)); b.add(c); }
        b.position.set(Math.cos(a) * 9.5, heightAt(s.x + Math.cos(a) * 9.5, s.z + Math.sin(a) * 9.5) - y, Math.sin(a) * 9.5);
        camp.add(b);
      }
      const tent = mesh(new THREE.ConeGeometry(2, 3, 6), toon({ color: '#5a3a5a' }), 5, heightAt(s.x + 5, s.z - 4) - y + 1.5, -4);
      camp.add(tent);
      camp.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 8), glowMat('#ff7a30', 1.2), -4, heightAt(s.x - 4, s.z + 3) - y + 0.15, 3));
      g.add(camp);
      this.scene.add(g);
      this.beacons.push({ g, beam, gem, camp, heir: s.heir });
    }
  }

  private skyTex(m: Mood) {
    let t = this.skyMats[m];
    if (!t) {
      const d = MOODS[m];
      const cv = document.createElement('canvas');
      cv.width = 16; cv.height = 256;
      const c = cv.getContext('2d')!;
      const gr = c.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, d.top); gr.addColorStop(0.55, d.mid); gr.addColorStop(0.75, d.low); gr.addColorStop(1, d.fog);
      c.fillStyle = gr; c.fillRect(0, 0, 16, 256);
      t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace;
      this.skyMats[m] = t;
    }
    return t;
  }

  setMood(m: Mood) {
    if (this.mood === m) return;
    this.mood = m;
    const d = MOODS[m];
    this.scene.background = this.skyTex(m);
    this.scene.fog = new THREE.Fog(d.fog, 130, 460);
    this.sun.color.set(d.sun); this.sun.intensity = d.sunI;
    this.hemi.intensity = d.hemi;
    this.renderer.toneMappingExposure = d.exp;
  }

  // ---------- the kingdom's state ----------
  setKingdom(k: KState) {
    const kind = k.vote && k.sub === 'choice' ? 'boss' : '';
    void kind;
    for (const [id, o] of this.plotObjs) {
      const want = k.plots[id] ?? -1;
      const lv = want >= 0 ? k.lv?.[id] ?? 0 : 0, broken = !!k.broken?.includes(id);
      // a broken building leans over and smokes until someone fixes it
      o.g.rotation.z = broken ? 0.22 : 0;
      o.broken = broken;
      if (o.kind === want && o.lv === lv) continue;
      const p = PLOTS[id];
      this.scene.remove(o.g);
      const g = want >= 0 ? buildBuilding(want) : buildPlot(HEIRS[p.heir].color);
      if (want >= 0) dressBuilding(g, lv, lv >= 2 ? GROW[want].crests[lv - 2].icon : '');
      g.position.set(p.x, 0, p.z);
      g.rotation.y = p.rot;
      if (want >= 0 && o.kind === -1 && this.time > 1) { g.scale.set(1, 0.01, 1); (g.userData as { grow?: number }).grow = 0; }
      this.scene.add(g);
      this.plotObjs.set(id, { kind: want, g, lv, broken });
    }
    this.villagers = Math.min(this.phone ? 8 : 20, 3 + k.plots.filter((v) => v === 0).length * 3);
    // the crown pieces light up as shards come home
    this.altarShards.forEach((m, i) => {
      const lit = !!(k.shards & (1 << i));
      const mm = m.material as THREE.MeshToonMaterial;
      if (lit) { mm.color.set(HEIRS[i].glow); mm.emissive.set(HEIRS[i].glow); mm.emissiveIntensity = 1.8; } else { mm.color.set('#555'); mm.emissive.set('#000'); }
    });
    for (const b of this.beacons) {
      const got = !!(k.shards & (1 << b.heir));
      b.g.visible = !got;
      const free = !!((k.camps >> 8) & (1 << b.heir));
      b.camp.visible = !free;
      (b.beam.material as THREE.MeshBasicMaterial).opacity = free ? 0.6 : 0.3;
    }
    // trees and rocks that were cut down
    const down = new Set(k.down);
    if (down.size !== this.nodeDown.size || [...down].some((d) => !this.nodeDown.has(d))) {
      this.nodeDown = down;
      const idx = [0, 0, 0];
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      for (const n of NODES) {
        const i = idx[n.kind]++;
        const s = down.has(n.id) ? 0.0001 : n.s;
        const cut = n.kind === NODE.tree && this.cutGroups[2]?.hidden.has(i);
        e.set(0, (n.x * 13.7 + n.z * 7.1) % 6.28, 0); q.setFromEuler(e);
        this.nodeMeshes[n.kind].forEach((im, gi) => {
          const k = cut && gi > 0 ? 0.0001 : s;
          m4.compose(new THREE.Vector3(n.x, heightAt(n.x, n.z) - 0.1, n.z), q, new THREE.Vector3(k, k, k));
          im.setMatrixAt(i, m4);
        });
      }
      for (const l of this.nodeMeshes) for (const im of l) im.instanceMatrix.needsUpdate = true;
    }
  }

  setRing(on: boolean) { this.ringMesh.visible = on; }
  revealKing(on: boolean) { this.kingRevealed = on; }

  // ---------- heroes ----------
  private heirRig(h: number) {
    const key = `heir${h}`;
    let t = this.rigCache.get(key);
    if (!t) { t = bakeRig(buildHeir(h)); this.rigCache.set(key, t); }
    const r = cloneRig(t);
    r.root.scale.copy(t.root.scale);
    return r;
  }

  setPeople(list: ShownP[], dt: number) {
    const seen = new Set<number>();
    for (const s of list) {
      seen.add(s.id);
      let v = this.people.get(s.id);
      if (v && v.heir !== s.heir) { this.scene.remove(v.rig.root, v.griffin); this.people.delete(s.id); v = undefined; }
      if (!v) {
        const rig = this.heirRig(s.heir);
        const griffin = buildGriffin();
        griffin.visible = false;
        this.scene.add(rig.root, griffin);
        const aura = mesh(new THREE.RingGeometry(0.6, 0.85, 24).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#ffd860', transparent: true, opacity: 0.7 })), 0, 0.08, 0);
        rig.root.add(aura);
        v = { rig, heir: s.heir, tag: null, tagKey: '', griffin, aura, lastSwing: s.swing, swingT: 1, aimT: 0, px: s.x, pz: s.z, speed: 0, flyT: 0 };
        this.people.set(s.id, v);
      }
      const key = `${s.name} · Lv ${s.lvl}`;
      if (!s.me && v.tagKey !== key) {
        if (v.tag) v.rig.root.remove(v.tag);
        v.tag = nameTag(s.name, HEIRS[s.heir].glow, `${HEIRS[s.heir].sigil} Lv ${s.lvl}`);
        v.tag.position.y = 1.75 / HEIRS[s.heir].scale;
        v.rig.root.add(v.tag);
        v.tagKey = key;
      }
      if (s.swing !== v.lastSwing) { v.lastSwing = s.swing; v.swingT = 0; v.aimT = 0.6; }
      v.swingT = Math.min(1, v.swingT + dt / 0.3);
      v.aimT = Math.max(0, v.aimT - dt);
      const moved = Math.hypot(s.x - v.px, s.z - v.pz) / Math.max(dt, 0.001);
      v.speed += (Math.min(9, moved) - v.speed) * Math.min(1, dt * 10);
      v.px = s.x; v.pz = s.z;
      const r = v.rig.root;
      const target = new THREE.Vector3(s.x, s.y, s.z);
      if (s.me) r.position.copy(target); else r.position.lerp(target, Math.min(1, dt * 14));
      r.rotation.set(0, s.yaw, 0);
      v.flyT += ((s.fly ? 1 : 0) - v.flyT) * Math.min(1, dt * 5);
      v.griffin.visible = v.flyT > 0.05;
      if (v.griffin.visible) {
        v.griffin.position.set(r.position.x, r.position.y - 0.25, r.position.z);
        v.griffin.rotation.set(0, s.yaw, 0);
        v.griffin.scale.setScalar(v.flyT);
        const flap = Math.sin(this.time * 7 + s.id);
        v.griffin.wings?.forEach((w, i) => { w.rotation.z = (i ? -1 : 1) * (0.2 + flap * 0.7); });
        r.position.y += 0.75 * v.flyT;
      }
      if (s.dead) { r.rotation.x = -Math.PI / 2; r.position.y = s.y + 0.2; }
      const ranged = s.ranged;
      animate(v.rig, this.time, s.dead || v.flyT > 0.5 ? 0 : v.speed, 0, ranged ? (v.aimT > 0 ? { aim: s.pitch } : {}) : { swing: v.swingT });
      if (v.flyT > 0.5) { v.rig.leg[0].rotation.x = v.rig.leg[1].rotation.x = -1.2; v.rig.knee[0].rotation.x = v.rig.knee[1].rotation.x = 1.4; }
      v.aura.visible = s.buff;
      if (v.tag) v.tag.visible = !s.dead;
    }
    for (const [id, v] of this.people) if (!seen.has(id)) { this.scene.remove(v.rig.root, v.griffin); this.people.delete(id); }
  }

  // ---------- enemies and allies ----------
  private makeEnt(kind: number, id: number): Omit<EntV, 'x' | 'y' | 'z' | 'yaw' | 'tx' | 'ty' | 'tz' | 'tyaw'> {
    let rig: Rig | undefined, m: MRig | undefined, root: THREE.Group;
    let helmet: THREE.Object3D[] = [];
    const cached = (key: string, make: () => Rig) => {
      let t = this.rigCache.get(key);
      if (!t) { t = bakeRig(make()); this.rigCache.set(key, t); }
      const r = cloneRig(t);
      r.root.scale.copy(t.root.scale);
      return r;
    };
    if (kind === EK.thornling || kind === EK.archer) m = buildThornling(kind === EK.archer);
    else if (kind === EK.golem) m = buildGolem();
    else if (kind >= EK.ram && kind <= EK.colossus) m = buildLater(kind);
    else if (kind === EK.wolf) m = buildWolf();
    else if (kind === EK.ballista) m = buildBallista();
    else if (kind === EK.soldier) rig = cached('soldier', buildSoldier);
    else if (kind === EK.guest) rig = cached(`v${id % 6}`, () => buildVillager(id % 6 + 1));
    else {
      const rank = kind === EK.king ? 1 : 0;
      rig = cached(`dk${rank}`, () => buildDarkKnight(rank).rig);
      rig.root.traverse((o) => { const mm = (o as THREE.Mesh).material as THREE.Material | undefined; if (mm?.userData?.helmet) helmet.push(o); });
    }
    root = rig ? rig.root : m!.root;
    if (kind === EK.golem) root.scale.setScalar(0.95);
    let bar: THREE.Sprite | null = null;
    if (kind !== EK.guest && kind !== EK.king) {
      bar = healthBar(1, DEFS_ALLY.has(kind) ? '#5ad05a' : '#e0443c');
      bar.position.y = kind === EK.golem || kind === EK.colossus ? 4.6 : kind === EK.ram ? 3.3 : kind === EK.witch ? 2.4 : kind === EK.knight ? 2.0 : kind === EK.ballista ? 2.2 : kind === EK.soldier ? 1.5 : 1.9;
      if (kind === EK.golem || kind === EK.ram || kind === EK.colossus) bar.scale.set(1.4, 0.15, 1);
      root.add(bar);
    }
    if (kind === EK.guest) { const tag = nameTag(['Baker Tom', 'Old Wynn', 'Little Bea'][(id - 1) % 3] ?? 'Villager', '#ffe8b0'); tag.position.y = 1.65; root.add(tag); }
    this.scene.add(root);
    return { kind, rig, m, root, speed: 0, bar, barV: 100, atk: 0, atkT: 1, seen: true, ice: null, helmet };
  }

  setEnts(es: number[], dt: number) {
    for (const v of this.ents.values()) v.seen = false;
    for (let i = 0; i < es.length; i += ES) {
      const id = es[i], kind = es[i + 1];
      const x = es[i + 2] / 100, y = es[i + 3] / 100, z = es[i + 4] / 100, yaw = es[i + 5] / 100, hp = es[i + 6], atk = es[i + 7], frozen = es[i + 8];
      let v = this.ents.get(id);
      if (v && v.kind !== kind) { this.scene.remove(v.root); this.ents.delete(id); v = undefined; }
      if (!v) {
        v = { ...this.makeEnt(kind, id), x, y, z, yaw, tx: x, ty: y, tz: z, tyaw: yaw, atk };
        v.root.position.set(x, y, z);
        this.ents.set(id, v);
        if (kind === EK.thornling || kind === EK.archer || kind === EK.golem) for (let k = 0; k < 6; k++) this.puff(x, y + 0.5, z, 0x3a2a3a, 2);
      }
      v.seen = true;
      v.tx = x; v.ty = y; v.tz = z; v.tyaw = yaw;
      if (atk !== v.atk) { v.atk = atk; v.atkT = 0; }
      if (v.bar && hp !== v.barV) {
        v.barV = hp;
        const nb = healthBar(Math.max(0, hp / 100), DEFS_ALLY.has(kind) ? '#5ad05a' : '#e0443c');
        nb.position.copy(v.bar.position); nb.scale.copy(v.bar.scale);
        (v.bar.material as THREE.SpriteMaterial).map?.dispose(); v.bar.material.dispose();
        v.root.remove(v.bar); v.root.add(nb); v.bar = nb;
      }
      if (v.bar) v.bar.visible = hp < 100;
      if (frozen && !v.ice) {
        v.ice = mesh(new THREE.IcosahedronGeometry(kind === EK.golem ? 2.4 : 1, 1), noOutline(new THREE.MeshBasicMaterial({ color: '#a8e0ff', transparent: true, opacity: 0.45 })), 0, kind === EK.golem ? 2 : 0.8, 0);
        v.root.add(v.ice);
      } else if (!frozen && v.ice) { v.root.remove(v.ice); v.ice = null; }
      for (const h of v.helmet) h.visible = !this.kingRevealed;
    }
    for (const [id, v] of this.ents) {
      if (!v.seen) { this.scene.remove(v.root); this.ents.delete(id); continue; }
      const k = Math.min(1, dt * 9);
      const px = v.x, pz = v.z;
      v.x += (v.tx - v.x) * k; v.y += (v.ty - v.y) * k; v.z += (v.tz - v.z) * k;
      let dy = v.tyaw - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += dy * Math.min(1, dt * 8);
      const sp = Math.hypot(v.x - px, v.z - pz) / Math.max(dt, 0.001);
      v.speed += (sp - v.speed) * Math.min(1, dt * 6);
      v.root.position.set(v.x, v.y, v.z);
      v.root.rotation.y = v.yaw;
      v.atkT = Math.min(1, v.atkT + dt / (v.kind === EK.golem ? 0.7 : 0.35));
      const frozen = !!v.ice;
      if (v.m) animateM(v.m, frozen ? 0 : this.time, frozen ? 0 : v.speed, v.atkT < 1 ? v.atkT : 0);
      else if (v.rig) {
        if (v.kind === EK.guest) animate(v.rig, this.time, v.speed, 0, {});
        else animate(v.rig, frozen ? 0 : this.time, frozen ? 0 : v.speed, 0, { swing: v.atkT });
        if (v.kind === EK.king && this.kingRevealed) { v.rig.torso.rotation.x = 0.4; v.rig.head.rotation.x = 0.3; v.rig.hips.position.y = 0.7; }
      }
    }
  }

  /** Where the boss is (for the camera to look at in cutscenes). */
  entPos(kind: number) { for (const v of this.ents.values()) if (v.kind === kind) return new THREE.Vector3(v.x, v.y, v.z); return null; }

  // ---------- projectiles and feast gems ----------
  private projMesh(kind: number) {
    switch (kind) {
      case PK.frost: return mesh(new THREE.IcosahedronGeometry(0.22, 1), glowMat('#7ac8ff', 2));
      case PK.light: return mesh(new THREE.IcosahedronGeometry(0.2, 1), glowMat('#fff6c0', 2));
      case PK.note: { const g = new THREE.Group(); g.add(mesh(new THREE.SphereGeometry(0.13, 8, 6).scale(1.2, 0.9, 1), glowMat('#ffd040', 1.8))); g.add(mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), glowMat('#ffd040', 1.8), 0.13, 0.2, 0)); return g as unknown as THREE.Mesh; }
      case PK.thorn: return mesh(new THREE.ConeGeometry(0.16, 0.9, 5).rotateX(Math.PI / 2), glowMat('#b040ff', 1.2));
      case PK.bolt: return mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5).rotateX(Math.PI / 2), mat('#8a6038'));
      case PK.enemyArrow: return mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 4).rotateX(Math.PI / 2), mat('#2a1a2a'));
      case PK.ice: return mesh(new THREE.OctahedronGeometry(0.24, 0).scale(0.7, 0.7, 1.8), glowMat('#9ae8ff', 2));
      case PK.ball: return mesh(new THREE.SphereGeometry(0.34, 12, 10), mat('#2a2a30', 0.4, 0.6));
      default: return mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 4).rotateX(Math.PI / 2), mat('#e8d0a0'));
    }
  }

  setProjectiles(pr: number[]) {
    const counts = new Map<number, number>();
    for (let i = 0; i < pr.length; i += PR) {
      const kind = pr[i];
      const n = counts.get(kind) ?? 0;
      counts.set(kind, n + 1);
      let pool = this.proj.get(kind);
      if (!pool) this.proj.set(kind, (pool = []));
      if (!pool[n]) { const m = this.projMesh(kind); this.scene.add(m); pool[n] = m; }
      const m = pool[n];
      m.visible = true;
      m.position.set(pr[i + 1] / 100, pr[i + 2] / 100, pr[i + 3] / 100);
      m.rotation.set(-pr[i + 5] / 100, pr[i + 4] / 100, 0, 'YXZ');
      if (kind === PK.frost || kind === PK.light) m.rotation.z = this.time * 8;
    }
    for (const [kind, pool] of this.proj) { const n = counts.get(kind) ?? 0; for (let i = n; i < pool.length; i++) pool[i].visible = false; }
  }

  setItems(it: number[]) {
    const seen = new Set<number>();
    for (let i = 0; i < it.length; i += IT) {
      const id = it[i], kind = it[i + 1], x = it[i + 2] / 100, z = it[i + 3] / 100;
      seen.add(id);
      let v = this.items.get(id);
      if (!v) {
        let m: THREE.Mesh;
        if (kind >= 2) {
          // loot: a little treasure chest with a beam in its rarity's color
          const c = RARITY_COLORS[kind - 2];
          m = mesh(new THREE.BoxGeometry(0.9, 0.55, 0.6), toon({ color: '#8a5a2a' }));
          m.add(mesh(new THREE.BoxGeometry(0.94, 0.2, 0.64), glowMat(c, 1.2), 0, 0.3, 0));
          m.add(mesh(new THREE.BoxGeometry(0.16, 0.2, 0.08), glowMat('#ffe070', 1.4), 0, 0.12, 0.32));
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 7, 10, 1, true), beamMat(c));
          beam.position.y = 3.6;
          m.add(beam);
          m.position.set(x, heightAt(x, z) + 6, z);
        } else {
          const color = kind ? '#ffd040' : ['#4ac8ff', '#ff5a8a', '#6aff7a', '#c080ff'][id % 4];
          m = mesh(new THREE.OctahedronGeometry(kind ? 0.55 : 0.38), glowMat(color, 1.6));
          m.position.set(x, 14, z);
        }
        this.scene.add(m);
        v = { m, born: this.time };
        this.items.set(id, v);
      }
      const age = this.time - v.born;
      if (kind >= 2) {
        const g = heightAt(x, z) + 0.3;
        v.m.position.y = Math.max(g + Math.sin(this.time * 2.5 + id) * 0.08, g + 6 - age * age * 14);
        v.m.rotation.y = Math.sin(this.time + id) * 0.4;
        continue;
      }
      v.m.position.y = Math.max(0.9 + Math.sin(this.time * 3 + id) * 0.15, 14 - age * age * 20);
      v.m.rotation.y = this.time * 2;
    }
    for (const [id, v] of this.items) if (!seen.has(id)) { this.scene.remove(v.m); this.items.delete(id); }
  }

  // ---------- effects ----------
  puff(x: number, y: number, z: number, color: number, spd = 2, size = 0.12) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size * (0.6 + Math.random() * 0.8), 6, 4), noOutline(new THREE.MeshBasicMaterial({ color, transparent: true })));
    m.position.set(x, y, z);
    this.scene.add(m);
    const a = Math.random() * Math.PI * 2;
    this.fx.push({ o: m, life: 0.7, max: 0.7, kind: 'puff', vx: Math.cos(a) * spd * Math.random(), vy: 1 + Math.random() * spd, vz: Math.sin(a) * spd * Math.random() });
  }

  spark(x: number, y: number, z: number, color: string, n = 12, spd = 4) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), noOutline(new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending })));
      m.position.set(x, y, z);
      this.scene.add(m);
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      this.fx.push({ o: m, life: 0.9, max: 0.9, kind: 'spark', vx: Math.cos(a) * Math.cos(b) * spd, vy: Math.sin(b) * spd + 2, vz: Math.sin(a) * Math.cos(b) * spd });
    }
  }

  ring(x: number, y: number, z: number, r: number, color: string, life = 0.6, grow = true) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })));
    m.position.set(x, y + 0.15, z);
    m.scale.setScalar(grow ? 0.1 : r);
    this.scene.add(m);
    this.fx.push({ o: m, life, max: life, kind: 'ring', r: grow ? r : -r });
  }

  text(x: number, y: number, z: number, s: string, color = '#ffdd55', big = false) {
    const t = nameTag(s, color);
    t.scale.multiplyScalar(big ? 1 : 0.55);
    t.position.set(x + (Math.random() - 0.5) * 0.5, y, z);
    this.scene.add(t);
    this.fx.push({ o: t, life: 0.9, max: 0.9, kind: 'text' });
  }

  beam(x: number, y: number, z: number, color: string, life = 1.2) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 60, 12, 1, true), beamMat(color));
    m.position.set(x, y + 30, z);
    this.scene.add(m);
    this.fx.push({ o: m, life, max: life, kind: 'beam' });
  }

  rain(x: number, z: number, r: number) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      const m = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), mat('#e8d0a0'));
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      m.position.set(px, heightAt(px, pz) + 14 + Math.random() * 10, pz);
      this.scene.add(m);
      this.fx.push({ o: m, life: 1.6, max: 1.6, kind: 'rain', vy: -26, r: heightAt(px, pz) });
    }
    this.ring(x, heightAt(x, z), z, r, '#ffe0a0', 2.2, false);
  }

  /** The Hollow King's warning circle: red, so you know to get out. */
  warn(x: number, y: number, z: number, r: number) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2), noOutline(new THREE.MeshBasicMaterial({ color: '#ff2040', transparent: true, opacity: 0.35, depthWrite: false })));
    m.position.set(x, y + 0.2, z);
    this.scene.add(m);
    this.fx.push({ o: m, life: 1.1, max: 1.1, kind: 'flash' });
  }

  grow(id: number) { void id; }

  // ---------- town life ----------
  private walkersTick(dt: number) {
    while (this.walkers.length < this.villagers) {
      const key = `v${this.walkers.length % 6}`;
      let t = this.rigCache.get(key);
      if (!t) { t = bakeRig(buildVillager(this.walkers.length % 6 + 1)); this.rigCache.set(key, t); }
      const rig = cloneRig(t);
      this.scene.add(rig.root);
      const pick = (): [number, number] => { const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 34; return [Math.cos(a) * r, Math.sin(a) * r]; };
      this.walkers.push({ rig, a: 0, b: 0, t: 0, speed: 1.1 + Math.random() * 0.6, from: pick(), to: pick() });
    }
    while (this.walkers.length > this.villagers) this.scene.remove(this.walkers.pop()!.rig.root);
    for (const w of this.walkers) {
      const len = Math.hypot(w.to[0] - w.from[0], w.to[1] - w.from[1]) || 1;
      w.t += (dt * w.speed) / len;
      if (w.t >= 1) { w.from = w.to; const a = Math.random() * Math.PI * 2, r = 8 + Math.random() * 34; w.to = [Math.cos(a) * r, Math.sin(a) * r]; w.t = 0; }
      const x = w.from[0] + (w.to[0] - w.from[0]) * w.t, z = w.from[1] + (w.to[1] - w.from[1]) * w.t;
      w.rig.root.position.set(x, 0, z);
      w.rig.root.rotation.y = Math.atan2(w.to[0] - w.from[0], w.to[1] - w.from[1]);
      animate(w.rig, this.time, w.speed, 0, {});
    }
  }

  // ---------- top-down: trees between the camera and the heir lose their leaves for a moment ----------
  private cutGroups: { ims: THREE.InstancedMesh[]; spots: { x: number; z: number; s: number }[]; hidden: Set<number>; ids?: number[] }[] = [];
  private cutAt = 0;
  cutaway(px: number, pz: number, on: boolean) {
    if (this.time - this.cutAt < 0.1) return;
    this.cutAt = this.time;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const g of this.cutGroups) {
      let changed = false;
      g.spots.forEach((s, i) => {
        const dz = s.z - pz, dx = Math.abs(s.x - px);
        const hide = on && dz > -2.5 && dz < 11 && dx < 3.2 + s.s * 1.6 + dz * 0.12;
        if (hide === g.hidden.has(i)) return;
        if (hide) g.hidden.add(i); else g.hidden.delete(i);
        changed = true;
        const down = g.ids ? this.nodeDown.has(g.ids[i]) : false;
        e.set(0, (s.x * 13.7 + s.z * 7.1) % 6.28, 0); q.setFromEuler(e);
        v.set(s.x, heightAt(s.x, s.z) - 0.1, s.z);
        g.ims.forEach((im, gi) => {
          const k = down ? 0.0001 : gi > 0 && hide ? 0.0001 : s.s;
          m4.compose(v, q, sc.set(k, k, k));
          im.setMatrixAt(i, m4);
        });
      });
      if (changed) for (const im of g.ims) im.instanceMatrix.needsUpdate = true;
    }
  }

  // ---------- camera and drawing ----------
  private blockers?: { x: number; z: number; r: number; id: number }[];
  private camBlock() {
    if (!this.blockers) {
      this.blockers = [];
      for (const s of SCENERY) if (s.kind !== 'bush') this.blockers.push({ x: s.x, z: s.z, r: (s.kind === 'boulder' ? 1.4 : 2.1) * s.s, id: -1 });
      for (const n of NODES) this.blockers.push({ x: n.x, z: n.z, r: (n.kind === NODE.tree ? 2.1 : 1.3) * n.s, id: n.id });
    }
    return this.blockers;
  }
  /** Ring the war bell (it swings for a moment). */
  ringBell() { this.bellSwing = 1; }

  /** Top-down aiming: where the screen point (-1..1) hits the ground near height y. */
  groundPoint(nx: number, ny: number, y: number): THREE.Vector3 {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    const o = ray.ray.origin, d = ray.ray.direction;
    let h = y;
    let p = o.clone();
    // walk the plane hit over the hills a couple of times
    for (let i = 0; i < 3; i++) {
      const tt = d.y < -0.01 ? (h - o.y) / d.y : 40;
      p = o.clone().addScaledVector(d, Math.max(0, tt));
      h = heightAt(p.x, p.z) + 1.1;
    }
    return p;
  }
  showReticle(p: THREE.Vector3 | null) {
    this.reticle.visible = !!p;
    if (p) { this.reticle.position.set(p.x, heightAt(p.x, p.z) + 0.12, p.z); this.reticle.rotation.y = this.time; }
  }

  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number; look?: THREE.Vector3; top?: number }) {
    this.time += dt;
    if (this.bellSwing > 0) { this.bellSwing = Math.max(0, this.bellSwing - dt * 0.5); this.bell.children[3].rotation.x = Math.sin(this.time * 14) * 0.5 * this.bellSwing; this.bell.children[4].rotation.x = this.bell.children[3].rotation.x; }
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const eye = new THREE.Vector3(cam.x - fz * 0.7, cam.y + 1.7, cam.z + fx * 0.7);
    const back = new THREE.Vector3(-fx * cp * cam.dist, -sp * cam.dist + 0.5, -fz * cp * cam.dist);
    // pull the camera in front of trees and rocks so it never ends up inside one
    const bl = Math.hypot(back.x, back.z);
    if (bl > 0.01 && !cam.top) {
      let hit = 1;
      const ux = back.x / bl, uz = back.z / bl;
      for (const o of this.camBlock()) {
        if (o.id >= 0 && this.nodeDown.has(o.id)) continue;
        const ox = o.x - eye.x, oz = o.z - eye.z;
        if (Math.abs(ox) > bl + o.r || Math.abs(oz) > bl + o.r) continue;
        const along = ox * ux + oz * uz, side = Math.abs(ox * uz - oz * ux);
        if (along < 0 || side > o.r) continue;
        const enter = (along - Math.sqrt(o.r * o.r - side * side)) / bl;
        if (enter < hit) hit = Math.max(0.15, enter - 0.3 / bl);
      }
      if (hit < 1) back.multiplyScalar(hit);
    }
    const pos = eye.clone().add(back);
    let target: THREE.Vector3 | null = null;
    if (cam.top && !cam.look) {
      // the dungeon-crawler view: high up behind, looking down at the heir. North is up the screen.
      const a = 0.96;
      target = new THREE.Vector3(cam.x, cam.y + 1, cam.z - 0.8);
      pos.set(cam.x, cam.y + 1 + cam.top * Math.sin(a), cam.z + cam.top * Math.cos(a));
    }
    const minY = heightAt(pos.x, pos.z) + 0.5;
    if (pos.y < minY) pos.y = minY;
    if (this.shake > 0) { pos.x += (Math.random() - 0.5) * this.shake; pos.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 2); }
    this.camera.position.copy(pos);
    if (target) this.camera.lookAt(target);
    else if (cam.look) this.camera.lookAt(cam.look);
    else this.camera.lookAt(eye.x + fx * cp * 20, eye.y + sp * 20, eye.z + fz * cp * 20);
    // the sun follows the camera so shadows stay sharp nearby
    this.sun.position.set(cam.x + 40, cam.y + 80, cam.z + 30);
    this.sun.target.position.set(cam.x, cam.y, cam.z);
    // little things that move
    this.crown.rotation.y = this.time * 0.3;
    this.crown.position.y = 4.4 + Math.sin(this.time * 1.2) * 0.15;
    for (const f of this.flags) f.rotation.y = Math.sin(this.time * 1.7 + f.id) * 0.25;
    for (const b of this.beacons) { b.gem.rotation.y = this.time * 1.5; b.gem.position.y = 2.4 + Math.sin(this.time * 2 + b.heir) * 0.3; }
    for (const o of this.plotObjs.values()) {
      if (o.g.spin && !o.broken) o.g.spin.rotation.z = this.time * 0.8;
      if (o.broken && Math.random() < dt * 5) this.puff(o.g.position.x + (Math.random() - 0.5) * 3, 3, o.g.position.z + (Math.random() - 0.5) * 3, 0x4a4448, 1.5, 0.4);
      const ud = o.g.userData as { grow?: number };
      if (ud.grow !== undefined) { ud.grow = Math.min(1, ud.grow + dt * 0.8); o.g.scale.y = 0.01 + ud.grow * 0.99; if (ud.grow >= 1) delete ud.grow; }
      const ring = o.g.getObjectByName('ring') as THREE.Mesh | undefined;
      if (ring) (ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(this.time * 3) * 0.2;
    }
    if (this.ringMesh.visible) (this.ringMesh.material as THREE.MeshBasicMaterial).opacity = 0.6 + Math.sin(this.time * 5) * 0.3;
    this.clouds.position.x = (this.time * 1.5) % 200;
    this.walkersTick(dt);
    animate(this.maren, this.time, 0, 0, {});
    this.maren.head.rotation.y = Math.sin(this.time * 0.5) * 0.4;
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      const mm = (f.o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (f.kind === 'puff' || f.kind === 'spark') { f.vy! -= (f.kind === 'spark' ? 4 : 9) * dt; f.o.position.x += f.vx! * dt; f.o.position.y += f.vy! * dt; f.o.position.z += f.vz! * dt; if (mm) mm.opacity = k; }
      else if (f.kind === 'ring') { if (f.r! > 0) f.o.scale.setScalar(0.1 + (1 - k) * f.r!); if (mm) mm.opacity = k * 0.9; }
      else if (f.kind === 'text') { f.o.position.y += dt * 1.4; ((f.o as THREE.Sprite).material as THREE.SpriteMaterial).opacity = k; }
      else if (f.kind === 'beam' || f.kind === 'flash') { if (mm) mm.opacity = k * 0.5; }
      else if (f.kind === 'rain') { f.o.position.y = Math.max(f.r!, f.o.position.y + f.vy! * dt); }
      if (f.life <= 0) {
        this.scene.remove(f.o);
        const m = f.o as THREE.Mesh;
        m.geometry?.dispose?.(); (m.material as THREE.Material)?.dispose?.();
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    this.outline.render(this.scene, this.camera);
  }

  /** Where the middle of the screen points: the first enemy, or the ground along the camera's ray. */
  /** Phones: the closest enemy roughly in front (or anywhere close), for auto-aim. */
  nearestFoe(x: number, z: number, fx: number, fz: number, reach: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null, bd = Infinity;
    for (const v of this.ents.values()) {
      if (DEFS_ALLY.has(v.kind)) continue;
      const dx = v.x - x, dz = v.z - z, d = Math.hypot(dx, dz);
      if (d > reach + 1) continue;
      const front = (dx * fx + dz * fz) / (d || 1);
      const score = d * (front > 0.3 ? 1 : 2.2);
      if (score < bd) { bd = score; best = new THREE.Vector3(v.x, v.y + (v.kind === EK.golem || v.kind === EK.colossus ? 2 : 1), v.z); }
    }
    return best;
  }

  aimPoint(): THREE.Vector3 {
    const o = this.camera.position.clone();
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    let best = 70;
    for (const v of this.ents.values()) {
      if (DEFS_ALLY.has(v.kind)) continue;
      const big = v.kind === EK.golem || v.kind === EK.colossus ? 2.2 : v.kind === EK.king ? 1.8 : v.kind === EK.knight ? 1.3 : 0.7;
      const c = new THREE.Vector3(v.x, v.y + big, v.z);
      const tc = c.clone().sub(o).dot(d);
      if (tc < 0 || tc > best) continue;
      const miss = o.clone().addScaledVector(d, tc).distanceTo(c);
      if (miss < big + 0.3) best = tc;
    }
    for (let t = 2; t < best; t += 0.6) {
      const p = o.clone().addScaledVector(d, t);
      if (p.y < heightAt(p.x, p.z)) { best = t; break; }
    }
    return o.clone().addScaledVector(d, best);
  }

  dispose() {
    this.renderer.dispose();
    this.scene.traverse((o) => { (o as THREE.Mesh).geometry?.dispose?.(); });
  }
}

const DEFS_ALLY = new Set<number>([EK.soldier, EK.wolf, EK.ballista, EK.guest]);
export { ALTAR };
