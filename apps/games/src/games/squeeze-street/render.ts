// Squeeze Street in 3D: the street, the grove, the factory and everybody on it. Reads the Sim, never changes it.
import * as THREE from 'three';
import { getCharacter, randomCharacter, type Character } from '../../hub/character';
import { settings } from '../../hub/mods/state';
import { seeded } from '../../net/together';
import { animate, nameTag, type Rig } from '../zombie-invasion/models';
import { BUILDS, CREW, DOCK, fmt, LAUNCH, MACHINES, MACHINE_PAD_Z, MACHINE_Z, PAD_Z, ROCKET, STANDS, STAND_Z, TOWNS, TREES, type BuildId, type Spot } from './data';
import {
  apron, ball, bottle, box, busModel, crate, cup, cyl, droneModel, factoryModel, group, hardHat, houseModel, lemon, LEMON_SPOTS, machineModel, merged, mold, mover, paint, part, raccoonModel, robotModel,
  rocketModel, solid, standModel, tankModel, textPlane, treeModel, truckModel, walker, type Walker, type WalkerMold,
} from './models';
import { pilePos, type PadKey, type Sim } from './sim';

export interface Guest extends Spot { id: number; name: string; color: string; char: Character; dir: number; moving: boolean; carry: number }

const FONT = "900 {}px ui-rounded, 'Segoe UI', system-ui, sans-serif";
const font = (px: number) => FONT.replace('{}', `${Math.round(px)}`);
const STACK = 28, BITS = 240;

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number; grow: number }
interface Flyer { m: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t: number; secs: number; up: number; done?: () => void }

export class Render {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 160);
  private scene = new THREE.Scene();
  private world = new THREE.Group();
  private sun = new THREE.DirectionalLight('#fff1d0', 2.15);
  private hemi = new THREE.HemisphereLight('#eaf6ff', '#a9c07c', 1.4);
  private me!: Rig; private myChar = '';
  private stack: THREE.InstancedMesh; private bits: THREE.InstancedMesh; private bit: Bit[] = []; private bitAt = 0;
  private molds: WalkerMold[] = []; private vipMold: WalkerMold;
  private walkers = new Map<number, Walker & { look: string }>(); private spare: (Walker & { look: string })[] = [];
  private cupGeo: THREE.BufferGeometry[];
  private made = new Map<string, { o: THREE.Object3D; born: number }>();
  private crewRigs = new Map<string, Rig>();
  private pads = new Map<string, { m: THREE.Mesh; again: (d?: (c: CanvasRenderingContext2D, W: number, H: number) => void) => void; key: string }>();
  private treeLemons: THREE.Mesh[][] = [];
  private bills: THREE.Object3D[][] = [];
  private guests = new Map<number, { rig: Rig; key: string }>();
  private flyers: Flyer[] = [];
  private arrow: THREE.Mesh; private pointer: THREE.Mesh;
  private belt: THREE.Object3D[][] = []; private crates: THREE.Object3D[] = [];
  private truck: THREE.Mesh | null = null; private truckBig = false; private bus: THREE.Mesh; private raccoon: THREE.Mesh; private robot: THREE.Mesh | null = null;
  private look = new THREE.Vector3(0, 0, 0); private snap = true; private shake = 0; private t = 0; private town = -1; private zoom = 1;
  private lemonGeo = merged(lemon(1))!; private billGeo = merged(group(box(0.5, 0.09, 0.28, '#57c46a'), box(0.14, 0.1, 0.29, '#d8ffdf')))!;
  private tmp = new THREE.Object3D(); private col = new THREE.Color();

  constructor(private canvas: HTMLCanvasElement) {
    const phone = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.6 : 2, devicePixelRatio) * (settings().quality === 'basic' ? 0.75 : 1));
    this.renderer.shadowMap.enabled = settings().quality !== 'basic';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.world, this.sun, this.sun.target, this.hemi);

    const rnd = seeded(4711);
    for (let i = 0; i < 14; i++) this.molds.push(mold({ ...randomCharacter(rnd), cape: 'none' }));
    this.vipMold = mold({ ...randomCharacter(rnd), hat: 'crown', hatColor: '#ffcf3a', shirt: 'suit', shirtColor: '#7a3ad0', cape: 'long', capeColor: '#e0443c', glasses: 'sun' });
    this.cupGeo = STANDS.map((s) => merged(cup(s.drink))!);
    this.stack = new THREE.InstancedMesh(this.lemonGeo, paint, STACK);
    this.stack.castShadow = true; this.stack.count = 0; this.stack.frustumCulled = false;
    this.bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial(), BITS);
    this.bits.frustumCulled = false;
    this.tmp.scale.setScalar(0); this.tmp.updateMatrix();
    for (let i = 0; i < BITS; i++) { this.bits.setMatrixAt(i, this.tmp.matrix); this.bits.setColorAt(i, this.col.set('#fff')); this.bit.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, g: 0, grow: 0 }); }
    const down = new THREE.Shape();
    down.moveTo(0, 0); down.lineTo(0.62, 0.72); down.lineTo(0.26, 0.72); down.lineTo(0.26, 1.5); down.lineTo(-0.26, 1.5); down.lineTo(-0.26, 0.72); down.lineTo(-0.62, 0.72);
    const glow = new THREE.MeshBasicMaterial({ color: '#ffe14a' });
    this.arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(down, { depth: 0.22, bevelEnabled: false }), glow);
    const tri = new THREE.Shape(); tri.moveTo(0, 0.55); tri.lineTo(0.42, -0.25); tri.lineTo(0, -0.05); tri.lineTo(-0.42, -0.25);
    this.pointer = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: '#ffe14a', side: THREE.DoubleSide }));
    this.bus = busModel(); this.raccoon = raccoonModel();
    this.bus.visible = this.raccoon.visible = false;
    this.scene.add(this.stack, this.bits, this.arrow, this.pointer, this.bus, this.raccoon);
    this.dress();
  }

  /** Puts My Character's looks on you (again, when they change). */
  dress() {
    const c = getCharacter(), key = JSON.stringify(c);
    if (key === this.myChar) return;
    this.myChar = key;
    if (this.me) this.scene.remove(this.me.root);
    this.me = mover(c);
    this.scene.add(this.me.root);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.zoom = w < h ? 1.28 : w / h < 1.4 ? 1.1 : 1;
    this.camera.updateProjectionMatrix();
  }

  // ---------- the place ----------
  private build(town: number) {
    this.town = town;
    const T = TOWNS[town % TOWNS.length], snow = T.icon === '❄️', moon = T.icon === '🌙';
    this.world.traverse((o) => { if (o instanceof THREE.Mesh && o.material !== paint) { (o.material as THREE.MeshBasicMaterial).map?.dispose(); (o.material as THREE.Material).dispose(); } });
    this.world.clear(); this.made.clear(); this.crewRigs.clear(); this.pads.clear(); this.treeLemons = []; this.bills = []; this.belt = []; this.crates = []; this.truck = null; this.robot = null;
    this.scene.background = new THREE.Color(T.sky);
    this.scene.fog = new THREE.Fog(T.sky, 36, 78);
    this.hemi.groundColor.set(T.grass); this.hemi.intensity = moon ? 1.6 : 1.4;
    this.sun.color.set(moon ? '#d8d4ff' : '#fff1d0');

    const g = new THREE.Group(), rnd = seeded(99 + town);
    g.add(box(160, 0.4, 120, T.grass, 0, -0.22, -20, 0.01));
    for (let i = 0; i < 46; i++) g.add(cyl(1, 1, 0.02, T.grass2, -45 + rnd() * 92, -0.012 + i * 0.0002, -34 + rnd() * 40, 18).translateY(0));
    // the road and the sidewalk
    g.add(box(160, 0.06, 5.4, T.road, 0, 0.0, 12.2, 0.01), box(160, 0.14, 0.3, '#eef0f4', 0, 0.03, 9.35, 0.02), box(160, 0.1, 3.4, T.path, 0, 0.0, 7.55, 0.01));
    for (let x = -60; x < 60; x += 4) g.add(box(1.8, 0.02, 0.2, '#fff6d0', x, 0.035, 12.2, 0.005));
    for (let x = -60; x < 60; x += 2) g.add(box(0.06, 0.02, 3.3, T.grass2, x, 0.045, 7.55, 0.004));
    // paths: along the stands, to the grove and to the factory
    g.add(box(24, 0.05, 3.6, T.path, 9, 0.0, -0.5, 0.02), box(2.2, 0.05, 10, T.path, 2.6, 0.001, -6, 0.02), box(9, 0.05, 1.8, T.path, -6, 0.002, -0.4, 0.02));
    for (const s of STANDS) g.add(box(2.4, 0.05, 6, T.path, s.x, 0.003, 4.6, 0.02));
    // houses and trees around the edge
    for (let i = 0; i < 8; i++) { const h = houseModel(T.roof[i % 4], ['#fff3dc', '#f7d9c4', '#dfeaf7', '#f3e3f7'][(i * 3) % 4]); h.position.set(-34 + i * 9.5 + rnd() * 2, 0, -31 - rnd() * 3); h.rotation.y = (rnd() - 0.5) * 0.3; h.scale.setScalar(1.15); h.updateMatrixWorld(); g.add(h); }
    const far = new THREE.Group();
    for (let i = 0; i < 34; i++) {
      const left = i % 3 === 0, x = left ? -24 - rnd() * 14 : i % 3 === 1 ? 29 + rnd() * 14 : -40 + rnd() * 85, z = i % 3 === 2 ? -26 - rnd() * 2 : -24 + rnd() * 26;
      if (x > 20 && z < -13 && z > -21) continue;
      const s = 0.8 + rnd() * 0.7;
      if (moon) far.add(ball(0.9 * s, '#c4c0dc', x, 0.2, z, 1.2, 0.6, 1), cyl(0.7 * s, 0.9 * s, 0.1, '#8e8aac', x + 2, 0.02, z + 1));
      else if (snow) far.add(cyl(0.14, 0.2, 0.8, '#7a5634', x, 0.4, z, 7), part(new THREE.ConeGeometry(1.1 * s, 1.5 * s, 10), T.leaf, x, 1.3 * s, z), part(new THREE.ConeGeometry(0.85 * s, 1.3 * s, 10), '#ffffff', x, 2.1 * s, z), part(new THREE.ConeGeometry(0.55 * s, 1 * s, 10), T.leaf, x, 2.8 * s, z));
      else far.add(cyl(0.16, 0.24, 1.2, '#8f6238', x, 0.6, z, 7), ball(1.05 * s, T.leaf, x, 1.9 * s, z, 1, 0.95, 1), ball(0.7 * s, T.leaf, x + 0.6 * s, 2.4 * s, z + 0.2));
    }
    for (let i = 0; i < 40; i++) { // flowers (or snowballs)
      const x = -19 + rnd() * 42, z = -11 + rnd() * 17;
      if (z > 3 || (Math.abs(z) < 1.8 && x > -11)) continue;
      const c = snow ? '#ffffff' : moon ? '#ffd23f' : ['#ff7eb6', '#ffffff', '#ffd23f', '#b388ff'][i % 4];
      far.add(ball(0.1, c, x, 0.16, z, 1, 0.6, 1), ball(0.045, '#ffb21e', x, 0.22, z));
    }
    for (let x = -26; x < -10; x += 1.5) far.add(box(0.14, 0.9, 0.14, '#ffffff', x, 0.45, 4.6, 0.03), box(1.5, 0.12, 0.07, '#ffffff', x + 0.75, 0.62, 4.6, 0.02), box(1.5, 0.12, 0.07, '#ffffff', x + 0.75, 0.3, 4.6, 0.02));
    const ground = solid(g, false), stuff = solid(far);
    this.world.add(ground, stuff);
    // the street's name on a sign
    const sign = solid(group(box(0.16, 2.4, 0.16, '#8f6238', -1.4, 1.2, 0), box(0.16, 2.4, 0.16, '#8f6238', 1.4, 1.2, 0), box(3.6, 1.1, 0.16, '#3a8f5a', 0, 2.1, 0.05, 0.08)));
    sign.position.set(-4.8, 0, 5.4);
    const words = textPlane(3.4, 0.9, (c, W, H) => { c.fillStyle = '#fff'; c.font = font(H * 0.42); c.fillText(T.name, W / 2, H * 0.54); });
    words.m.position.set(0, 2.1, 0.15); sign.add(words.m); this.world.add(sign);

    TREES.forEach(() => this.treeLemons.push([]));
    STANDS.forEach((_, i) => { const p = pilePos(i); this.bills.push(Array.from({ length: 18 }, (_, k) => { const b = new THREE.Mesh(this.billGeo, paint); b.castShadow = true; b.position.set(p.x + ((k % 3) - 1) * 0.54, 0.08 + Math.floor(k / 6) * 0.1, p.z + (Math.floor(k / 3) % 2) * 0.34); b.visible = false; this.world.add(b); return b; })); });
    this.snap = true;
  }

  /** Makes a thing the first time it's needed. It pops up with a bounce unless the street was only just loaded. */
  private thing(key: string, x: number, z: number, make: () => THREE.Object3D): THREE.Object3D {
    let e = this.made.get(key);
    if (!e) { e = { o: make(), born: this.snap ? -9 : this.t }; e.o.position.set(x, 0, z); this.world.add(e.o); this.made.set(key, e); }
    const a = this.t - e.born;
    e.o.scale.setScalar(a > 0.8 ? 1 : Math.max(0.01, 1 + Math.sin(a * 14) * 0.25 * (1 - a / 0.8) - (1 - Math.min(1, a / 0.18))));
    return e.o;
  }

  private circle(key: string, at: Spot, r: number, state: string, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void) {
    let p = this.pads.get(key);
    if (!p) { const { m, again } = textPlane(r * 2, r * 2, draw, 84); m.rotation.x = -Math.PI / 2; m.position.set(at.x, 0.17, at.z); this.world.add(m); p = { m, again, key: state }; this.pads.set(key, p); }
    if (p.key !== state) { p.key = state; p.again(draw); }
    p.m.userData.seen = this.t;
    return p.m;
  }

  private person(key: string, id: BuildId, seed: number, dress: (r: Rig) => void) {
    let r = this.crewRigs.get(key);
    if (!r) {
      r = mover({ ...randomCharacter(seeded(seed)), hat: 'none', cape: 'none', necklace: 'none', shirt: 'tee', pants: 'pants' }, dress);
      const tag = nameTag(CREW[id] ?? '', '#ffffff'); tag.scale.multiplyScalar(0.8); tag.position.y = 1.75;
      r.root.add(tag); this.world.add(r.root); this.crewRigs.set(key, r);
    }
    return r;
  }

  // ---------- little bits ----------
  puff(x: number, y: number, z: number, color: string, n: number, o: { speed?: number; size?: number; life?: number; g?: number; up?: number; grow?: number } = {}) {
    for (let i = 0; i < n; i++) {
      const k = this.bitAt++ % BITS, a = Math.random() * 6.283, v = (o.speed ?? 2.5) * (0.4 + Math.random() * 0.6);
      Object.assign(this.bit[k], { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 4) * (0.6 + Math.random() * 0.6), life: o.life ?? 0.9, max: o.life ?? 0.9, size: (o.size ?? 0.16) * (0.7 + Math.random() * 0.6), g: o.g ?? 11, grow: o.grow ?? 0 });
      this.bits.setColorAt(k, this.col.set(color));
    }
    this.bits.instanceColor!.needsUpdate = true;
  }
  party(x: number, z: number, n = 14) { for (const c of ['#ffd23f', '#ff6b9d', '#4fc3f7', '#7ddc6a', '#b388ff']) this.puff(x, 1, z, c, n, { speed: 4.5, up: 7, life: 1.4 }); }
  bump(n: number) { this.shake = Math.max(this.shake, n); }
  private fly(geo: THREE.BufferGeometry, from: THREE.Vector3, to: () => THREE.Vector3, secs: number, up: number, done?: () => void) {
    if (this.flyers.length > 40) { done?.(); return; }
    const m = new THREE.Mesh(geo, paint); m.position.copy(from); this.scene.add(m);
    this.flyers.push({ m, from, to, t: 0, secs, up, done });
  }
  private hands = () => new THREE.Vector3(this.me.root.position.x, 1.1, this.me.root.position.z);
  flyLemon(from: Spot, toMe: boolean) {
    if (toMe) this.fly(this.lemonGeo, new THREE.Vector3(from.x, 1.8, from.z), this.hands, 0.28, 0.6);
    else this.fly(this.lemonGeo, this.hands(), () => new THREE.Vector3(from.x + 1, 1.4, from.z + (from.z < -9 ? -2.6 : 2.7)), 0.3, 1);
  }
  flyCash(from: Spot, n = 1) { for (let i = 0; i < n; i++) this.fly(this.billGeo, new THREE.Vector3(from.x + (Math.random() - 0.5) * n * 0.1, 1.2, from.z), this.hands, 0.32 + i * 0.035, 1.1); }
  flyPay(to: Spot) { this.fly(this.billGeo, this.hands(), () => new THREE.Vector3(to.x, 0.1, to.z), 0.25, 0.9); }

  /** Where a spot in the world is on the page, or null when it's off the screen. */
  screen(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.15 || Math.abs(v.y) > 1.15) return null;
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight };
  }

  // ---------- every frame ----------
  draw(sim: Sim, dt: number, guests: Guest[], goal: { at: Spot; build?: BuildId }, title: boolean) {
    this.t += dt;
    if (sim.town !== this.town) this.build(sim.town);
    const T = TOWNS[sim.town % TOWNS.length], t = this.t, moon = T.icon === '🌙';

    // you
    const me = this.me, launching = sim.launch > 0;
    if (title) me.root.position.set(STANDS[0].x, 0.02, PAD_Z); else me.root.position.set(sim.me.x, 0.02, sim.me.z);
    me.root.rotation.y = turn(me.root.rotation.y, sim.me.dir, dt * 14);
    animate(me, t, sim.me.moving ? sim.speed * 0.8 : 0);
    const working = !sim.me.moving && ([0, 1, 2].some((i) => (sim.standOpen(i) && sim.onPad(`s${i}`)) || (sim.has('factory') && sim.onPad(`m${i}`))));
    if (sim.me.carry) this.holdArms(me); else if (working) { this.workArms(me, t); me.root.rotation.y = turn(me.root.rotation.y, sim.me.z < -9 ? Math.PI : 0, dt * 10); } else this.freeArms(me, t, sim.me.moving);
    if (title) { me.root.rotation.y = 0; this.freeArms(me, t, false); }
    const n = title ? 0 : Math.min(STACK, sim.me.carry), f = new THREE.Vector3(Math.sin(me.root.rotation.y), 0, Math.cos(me.root.rotation.y));
    this.stack.count = n;
    for (let i = 0; i < n; i++) {
      const lay = Math.floor(i / 4), a = ((i % 4) / 4) * 6.283 + lay * 0.8, sway = lay * 0.018 * Math.sin(t * 7 + lay * 0.4) * (sim.me.moving ? 1 : 0.2);
      this.tmp.position.set(sim.me.x + f.x * 0.52 + Math.cos(a) * 0.16 + sway, 0.74 + lay * 0.22, sim.me.z + f.z * 0.52 + Math.sin(a) * 0.16);
      this.tmp.rotation.set(0, a, 0); this.tmp.scale.setScalar(0.85); this.tmp.updateMatrix(); this.stack.setMatrixAt(i, this.tmp.matrix);
    }
    this.stack.instanceMatrix.needsUpdate = true;

    // trees
    TREES.forEach((d, i) => {
      if (!sim.treeOpen(i)) return;
      const o = this.thing(`tree${i}`, d.x, d.z, () => {
        const m = treeModel(T.leaf, moon); m.rotation.y = i * 1.3;
        m.add(...LEMON_SPOTS.map(([x, y, z]) => { const l = new THREE.Mesh(this.lemonGeo, paint); l.position.set(x, y, z); l.scale.setScalar(1.35); this.treeLemons[i].push(l); return l; }));
        m.rotation.y = (i % 3 - 1) * 0.35;
        return m;
      });
      o.rotation.z = Math.sin(t * 1.3 + i) * 0.012;
      this.treeLemons[i].forEach((l, k) => { l.visible = k < sim.trees[i].n; });
    });

    // stands and their piles of money
    STANDS.forEach((d, i) => {
      const k = `s${i}` as PadKey;
      if (sim.standOpen(i)) {
        this.thing(k, d.x, STAND_Z, () => standModel(i, d.color, d.drink));
        this.workPad(k, { x: d.x, z: PAD_Z }, sim, sim.hired(k) ? 'HELP' : 'SELL', i === 0 && title);
        if (sim.hired(k)) {
          const r = this.person(k, `seller${i}` as BuildId, 300 + i * 7, apron(d.color));
          r.root.position.set(d.x - 0.75, 0.02, PAD_Z + 0.6); r.root.rotation.y = 0;
          animate(r, t, 0); this.workArms(r, t + i, sim.stands[i].cups >= 1);
        }
      }
      const p = sim.stands[i].pile, count = p <= 0 ? 0 : Math.min(18, 1 + Math.floor(Math.log2(1 + p / sim.cupPrice(i)) * 2.6));
      this.bills[i].forEach((b, j) => { b.visible = j < count; });
    });

    // customers
    const here = new Set<number>();
    for (const c of sim.customers) {
      here.add(c.id);
      let w = this.walkers.get(c.id);
      if (!w) {
        const look = c.vip ? 'vip' : `${c.look % this.molds.length}`, j = this.spare.findIndex((s) => s.look === look);
        w = j >= 0 ? this.spare.splice(j, 1)[0] : { ...walker(c.vip ? this.vipMold : this.molds[c.look % this.molds.length], this.cupGeo[0]), look };
        w.cup.geometry = this.cupGeo[c.stand]; this.scene.add(w.root); this.walkers.set(c.id, w); w.root.rotation.y = c.dir;
      }
      w.root.position.set(c.x, 0.05, c.z);
      w.root.rotation.y = turn(w.root.rotation.y, c.dir, dt * 10);
      const s = c.moving ? Math.sin(t * 11 + w.phase) * 0.6 : 0;
      w.legs[0].rotation.x = s; w.legs[1].rotation.x = -s;
      w.body.position.y = c.moving ? Math.abs(Math.cos(t * 11 + w.phase)) * 0.05 : c.state === 'leave' ? 0 : Math.sin(t * 2.4 + w.phase) * 0.012;
      w.cup.visible = c.got > 0;
    }
    for (const [id, w] of this.walkers) if (!here.has(id)) { this.scene.remove(w.root); this.walkers.delete(id); this.spare.push(w); }

    // pickers
    for (const p of sim.pickers) {
      if (p.id === 'picker3') {
        const o = this.thing('drone', p.x, p.z, droneModel);
        o.position.set(p.x, 2.7 + Math.sin(t * 5) * 0.12, p.z); o.rotation.y = turn(o.rotation.y, p.dir, dt * 8); o.rotation.x = p.moving ? 0.2 : 0;
        this.held(o, p.carry, -0.25, 0);
        continue;
      }
      const r = this.person(p.id, p.id, p.id === 'picker1' ? 41 : 77, apron('#4caf50'));
      r.root.position.set(p.x, 0.02, p.z); r.root.rotation.y = turn(r.root.rotation.y, p.dir, dt * 12);
      animate(r, t, p.moving ? 3.4 : 0);
      if (p.carry) this.holdArms(r); else this.freeArms(r, t, p.moving);
      this.held(r.root, p.carry, 0.72, 0.5);
    }

    if (sim.has('factory')) this.factory(sim, t, dt);
    else this.thing('soon', 11, -15, () => {
      const g = new THREE.Group();
      for (let x = -11; x <= 11; x += 2) for (const z of [-5, 3]) g.add(box(0.16, 1, 0.16, '#d9a05c', x, 0.5, z, 0.03), box(2, 0.14, 0.08, '#d9a05c', x + (x < 11 ? 1 : -1), 0.7, z, 0.02));
      g.add(box(0.16, 2.6, 0.16, '#8f6238', -1.6, 1.3, 0), box(0.16, 2.6, 0.16, '#8f6238', 1.6, 1.3, 0));
      const o = solid(g), w = textPlane(4.6, 1.5, (c, W, H) => { c.fillStyle = '#34405a'; c.beginPath(); c.roundRect(0, 0, W, H, 20); c.fill(); c.fillStyle = '#ffd23f'; c.font = font(H * 0.3); c.fillText('🏭 FACTORY', W / 2, H * 0.34); c.fillStyle = '#fff'; c.font = font(H * 0.22); c.fillText('coming soon', W / 2, H * 0.7); });
      w.m.position.set(0, 2.5, 0.12); w.m.rotation.x = -0.25; o.add(w.m);
      return o;
    });
    if (sim.has('factory')) { const s = this.made.get('soon'); if (s) { this.world.remove(s.o); this.made.delete('soon'); } }

    if (sim.has('billboard')) this.thing('billboard', 13.5, -5.4, () => {
      const o = solid(group(box(0.24, 1.6, 0.24, '#6c7689', -1.8, 0.8, 0), box(0.24, 1.6, 0.24, '#6c7689', 1.8, 0.8, 0), box(5.4, 2.4, 0.25, '#ffffff', 0, 2.3, 0, 0.1)));
      const w = textPlane(5.1, 2.3, (c, W, H) => { c.fillStyle = '#ff5a8a'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(W * 0.16, H * 0.5, H * 0.72, 0, 7); c.fill(); c.font = font(H * 0.42); c.fillText('🍋', W * 0.17, H * 0.54); c.fillStyle = '#fff'; c.font = font(H * 0.25); c.fillText('SO SOUR', W * 0.66, H * 0.34); c.fillText('SO GOOD!', W * 0.66, H * 0.68); });
      w.m.position.set(0, 2.3, 0.14); w.m.scale.y = 0.93; o.add(w.m); return o;
    });
    if (sim.has('robot')) {
      this.robot ??= this.thing('robot', sim.me.x, sim.me.z, robotModel) as THREE.Mesh;
      const r = this.robot, pile = sim.stands.findIndex((s) => s.pile > 0), to = pile >= 0 ? pilePos(pile) : { x: 4.5, z: -2 };
      r.position.x += (to.x - r.position.x) * Math.min(1, dt * 3); r.position.z += (to.z - 0.6 - r.position.z) * Math.min(1, dt * 3); r.position.y = Math.abs(Math.sin(t * 6)) * 0.08;
    }
    if (sim.has('rocket')) {
      const o = this.thing('rocket', ROCKET.x, ROCKET.z, rocketModel), up = sim.launched ? 200 : Math.max(0, sim.launch - 3);
      o.position.y = up * up * 1.6 + 0.2; o.visible = !sim.launched;
      if (sim.launch > 0.2) { o.position.x = ROCKET.x + (Math.random() - 0.5) * 0.07; this.bump(0.12); this.puff(ROCKET.x, o.position.y + 0.3, ROCKET.z, ['#ffd23f', '#ff8a3c', '#ffffff'][Math.floor(Math.random() * 3)], 3, { speed: 3, up: -2, size: 0.5, life: 0.8, g: -2, grow: 0.7 }); }
      this.thing('launchpad', ROCKET.x, ROCKET.z, () => solid(group(cyl(3, 3.2, 0.3, '#9aa3b5', 0, 0.1, 0, 26), cyl(2.3, 2.3, 0.32, '#ffd23f', 0, 0.11, 0, 26), cyl(1.9, 1.9, 0.34, '#9aa3b5', 0, 0.12, 0, 26))));
    }

    // the circles you build on
    const open = new Set(sim.openBuilds().map((b) => b.id));
    for (const b of BUILDS) {
      if (!open.has(b.id)) continue;
      const left = sim.left(b), can = sim.money >= left, f = 1 - left / sim.cost(b), on = sim.padHere() === b;
      const m = this.circle(`b-${b.id}`, b, 1.5, `${Math.ceil(left)}|${can}`, (c, W) => {
        const R = W / 2; c.save(); c.translate(R, R);
        c.fillStyle = can ? 'rgba(76,190,92,.92)' : 'rgba(52,64,90,.72)'; c.beginPath(); c.arc(0, 0, R * 0.92, 0, 7); c.fill();
        c.lineWidth = R * 0.09; c.strokeStyle = '#ffffff'; c.setLineDash([R * 0.2, R * 0.13]); c.beginPath(); c.arc(0, 0, R * 0.86, 0, 7); c.stroke(); c.setLineDash([]);
        if (f > 0.001) { c.strokeStyle = '#ffd23f'; c.lineWidth = R * 0.14; c.beginPath(); c.arc(0, 0, R * 0.86, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); c.stroke(); }
        c.fillStyle = '#fff'; c.font = font(R * 0.5); c.fillText(b.icon, 0, -R * 0.38);
        c.font = font(R * 0.215); c.fillText(b.name, 0, R * 0.07, R * 1.5);
        c.font = font(R * 0.36); c.fillStyle = can ? '#fff' : '#ffe07a'; c.fillText(`$${fmt(Math.ceil(left))}`, 0, R * 0.42);
        c.restore();
      });
      m.scale.setScalar(on ? 1.08 : can ? 1 + Math.sin(t * 5) * 0.035 : 0.92);
    }
    if (sim.has('rocket') && !sim.launched) this.circle('launch', LAUNCH, 1.6, 'x', (c, W) => { const R = W / 2; c.fillStyle = '#e0443c'; c.beginPath(); c.arc(R, R, R * 0.92, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = R * 0.08; c.beginPath(); c.arc(R, R, R * 0.84, 0, 7); c.stroke(); c.fillStyle = '#fff'; c.font = font(R * 0.6); c.fillText('🚀', R, R * 0.68); c.font = font(R * 0.34); c.fillText('LAUNCH', R, R * 1.32); });
    for (const [k, p] of this.pads) if (p.m.userData.seen !== this.t) { this.world.remove(p.m); p.m.geometry.dispose(); (p.m.material as THREE.MeshBasicMaterial).map?.dispose(); (p.m.material as THREE.Material).dispose(); this.pads.delete(k); }

    // the bus and the raccoon
    this.bus.visible = sim.bus.on; this.bus.position.set(sim.bus.x, 0.05 + Math.abs(Math.sin(t * 9)) * 0.03, 12);
    this.raccoon.visible = !!sim.raccoon;
    if (sim.raccoon) { this.raccoon.position.set(sim.raccoon.x, Math.abs(Math.sin(t * 12)) * 0.12, sim.raccoon.z); this.raccoon.rotation.y = sim.raccoon.dir; }

    // friends
    const seen = new Set<number>();
    for (const g of guests) {
      seen.add(g.id);
      const key = JSON.stringify(g.char) + g.name;
      let e = this.guests.get(g.id);
      if (!e || e.key !== key) {
        if (e) this.scene.remove(e.rig.root);
        e = { rig: mover(g.char), key };
        const tag = nameTag(g.name, g.color); tag.position.y = 1.8; e.rig.root.add(tag);
        this.scene.add(e.rig.root); this.guests.set(g.id, e);
      }
      e.rig.root.position.set(g.x, 0.02, g.z); e.rig.root.rotation.y = turn(e.rig.root.rotation.y, g.dir, dt * 10);
      animate(e.rig, t, g.moving ? 4 : 0);
      if (g.carry) this.holdArms(e.rig); else this.freeArms(e.rig, t, g.moving);
      this.held(e.rig.root, g.carry, 0.72, 0.5);
    }
    for (const [id, e] of this.guests) if (!seen.has(id)) { this.scene.remove(e.rig.root); this.guests.delete(id); }

    // which way to go
    const dx = goal.at.x - sim.me.x, dz = goal.at.z - sim.me.z, d = Math.hypot(dx, dz);
    this.arrow.visible = !title && d > 1.2 && !launching;
    this.arrow.position.set(goal.at.x, (goal.at.z === PAD_Z || goal.build || d < 3 ? 1.6 : 3.4) + Math.abs(Math.sin(t * 4)) * 0.5, goal.at.z); this.arrow.rotation.y = Math.sin(t * 2) * 0.5;
    this.pointer.visible = this.arrow.visible && d > 3;
    this.pointer.position.set(sim.me.x + (dx / d) * 1.15, 0.2, sim.me.z + (dz / d) * 1.15); this.pointer.rotation.set(-Math.PI / 2, 0, Math.atan2(-dx, -dz));

    this.flyers = this.flyers.filter((q) => {
      q.t += dt / q.secs; const k = Math.min(1, q.t), to = q.to();
      q.m.position.lerpVectors(q.from, to, k); q.m.position.y += Math.sin(k * Math.PI) * q.up; q.m.rotation.y += dt * 9;
      if (k < 1) return true;
      this.scene.remove(q.m); q.done?.(); return false;
    });
    this.bit.forEach((b, i) => {
      if (b.life <= 0) return;
      b.life -= dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < 0.08 && b.g > 0) { b.y = 0.08; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; }
      const a = Math.max(0, b.life / b.max);
      this.tmp.position.set(b.x, b.y, b.z); this.tmp.rotation.set(0, 0, 0); this.tmp.scale.setScalar(b.grow ? (b.size + b.grow * (1 - a)) * Math.min(1, a * 3) : b.size * Math.min(1, a * 2)); this.tmp.updateMatrix(); this.bits.setMatrixAt(i, this.tmp.matrix);
    });
    this.bits.instanceMatrix.needsUpdate = true;

    // the camera
    const lx = title ? STANDS[0].x : sim.me.x, lz = title ? -0.1 : sim.me.z - 0.9, e = this.snap ? 1 : 1 - Math.exp(-dt * 6), z = this.zoom * (launching ? 1.35 : title ? 0.72 : 1);
    this.look.x += (lx - this.look.x) * e; this.look.z += (lz - this.look.z) * e;
    const ly = launching ? 2 + Math.min(5, sim.launch * 0.8) : title ? 0.9 : 0.4; this.look.y += (ly - this.look.y) * (this.snap ? 1 : Math.min(1, dt * 3));
    const s = this.shake; this.shake = Math.max(0, s - dt * 0.8);
    const cam = new THREE.Vector3(this.look.x + (title ? Math.sin(t * 0.3) * 1.2 : 0) + (Math.random() - 0.5) * s, (title ? 11.5 : 12.6) * z, this.look.z + (title ? 10 : 11.2) * z);
    if (this.snap) this.camera.position.copy(cam); else this.camera.position.lerp(cam, Math.min(1, dt * 8));
    this.camera.lookAt(this.look);
    this.sun.position.set(this.look.x + 11, 22, this.look.z + 9); this.sun.target.position.set(this.look.x, 0, this.look.z - 3);
    this.snap = false;
    this.renderer.render(this.scene, this.camera);
  }

  private workPad(k: PadKey, at: Spot, sim: Sim, label: string, hide = false) {
    const on = sim.onPad(k), m = this.circle(k, at, 1.25, `${label}${on}`, (c, W) => {
      const R = W / 2;
      c.fillStyle = on ? 'rgba(255,225,74,.95)' : 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(R, R, R * 0.92, 0, 7); c.fill();
      c.strokeStyle = on ? '#fff' : '#ffb21e'; c.lineWidth = R * 0.12; c.beginPath(); c.arc(R, R, R * 0.84, 0, 7); c.stroke();
      c.fillStyle = '#5a3a10'; c.font = font(R * 0.42); c.fillText(label, R, R * 1.05, R * 1.5);
    });
    m.visible = !hide;
    m.scale.setScalar(on ? 1.05 : sim.hired(k) ? 0.8 : 1 + Math.sin(this.t * 4) * 0.04);
  }

  private factory(sim: Sim, t: number, dt: number) {
    this.thing('factory', 0, 0, () => {
      const o = factoryModel(), w = textPlane(8.6, 1.6, (c, W, H) => { c.fillStyle = '#ffd23f'; c.font = font(H * 0.62); c.fillText('🍋 SQUEEZE CO. 🍋', W / 2, H * 0.54, W * 0.94); });
      w.m.position.set(11, 4.8, -21.72); o.add(w.m); return o;
    });
    MACHINES.forEach((d, i) => {
      const k = `m${i}` as PadKey, o = this.thing(k, d.x, MACHINE_Z, () => machineModel(i));
      const busy = sim.machines[i].busy;
      if (busy) { o.scale.set(1 + Math.sin(t * 16) * 0.015, 1 + Math.sin(t * 16 + 1) * 0.03, 1); }
      this.workPad(k, { x: d.x, z: MACHINE_PAD_Z }, sim, sim.hired(k) ? 'HELP' : ['SQUEEZE', 'BOTTLE', 'PACK'][i]);
      if (sim.hired(k)) {
        const r = this.person(k, `worker${i}` as BuildId, 500 + i * 3, hardHat);
        r.root.position.set(d.x - 0.7, 0.14, MACHINE_PAD_Z - 0.55); r.root.rotation.y = Math.PI; animate(r, t, 0); this.workArms(r, t + i, busy);
      }
    });
    if (!this.belt.length) {
      const drinks = ['#ffe98a', '#ff9ccb', '#b0f0ff'];
      this.belt = [0, 1, 2].map((b) => Array.from({ length: 3 }, (_, i) => { const m = b === 0 ? solid(cyl(0.2, 0.2, 0.34, '#ffe14a', 0, 0.18, 0)) : b === 1 ? solid(bottle(drinks[i])) : solid(crate()); if (b === 1) m.scale.setScalar(1.6); this.world.add(m); return m; }));
      this.crates = Array.from({ length: 12 }, (_, i) => { const m = solid(crate()); m.position.set(20 + (i % 3) * 0.95, 0.12 + Math.floor(i / 6) * 0.62, -13.6 - (Math.floor(i / 3) % 2) * 0.75); this.world.add(m); return m; });
    }
    const have = [sim.juice, sim.bottles, sim.dock], x0 = [6.7, 12.7, 18.6], len = [2.6, 2.6, 3];
    this.belt.forEach((row, b) => row.forEach((m, i) => { m.visible = have[b] > i * 2 || (b === 2 && i < have[b]); m.position.set(x0[b] + ((i / 3 + t * 0.22) % 1) * len[b], 0.85, MACHINE_Z); }));
    this.crates.forEach((m, i) => { m.visible = sim.dock > i + 2; });
    if (sim.has('pink')) this.thing('pinktank', 8, -20.3, () => tankModel('#ff7eb6'));
    if (sim.has('fizz')) this.thing('fizztank', 14, -20.3, () => tankModel('#6fd8f5'));
    const big = sim.has('truck2');
    if (!this.truck || this.truckBig !== big) { if (this.truck) this.world.remove(this.truck); this.truck = truckModel(big); this.truckBig = big; this.world.add(this.truck); }
    this.truck.position.set(DOCK.x + (big ? 5.6 : 4) + sim.truck.x, 0.06 + (sim.truck.state === 'here' ? 0 : Math.abs(Math.sin(t * 14)) * 0.05), DOCK.z);
    if (sim.machines.some((m) => m.busy) && Math.random() < dt * 5) this.puff(Math.random() < 0.5 ? 2.5 : 20, 7.4, -23, '#ffffff', 1, { speed: 0.4, up: 1.6, g: -0.4, size: 0.5, grow: 1.3, life: 2.4 });
  }

  /** Lemons in somebody else's arms (or under the drone). */
  private held(o: THREE.Object3D, n: number, y: number, z: number) {
    let g = o.getObjectByName('held');
    if (!g) { g = new THREE.Group(); g.name = 'held'; for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(this.lemonGeo, paint), lay = Math.floor(i / 3), a = (i % 3) * 2.1 + lay; m.position.set(Math.cos(a) * 0.15, y + lay * 0.22, z + Math.sin(a) * 0.15); m.scale.setScalar(0.85); g.add(m); } o.add(g); }
    g.children.forEach((m, i) => { m.visible = i < Math.min(9, n); });
  }
  private holdArms(r: Rig) { for (const i of [0, 1]) { r.arm[i].rotation.set(-1.15, 0, i ? 0.12 : -0.12); r.elbow[i].rotation.x = -0.25; } }
  private workArms(r: Rig, t: number, on = true) { for (const i of [0, 1]) { r.arm[i].rotation.set(on ? -1.05 + Math.sin(t * 9 + i * Math.PI) * 0.45 : -0.1, 0, i ? -0.05 : 0.05); r.elbow[i].rotation.x = -0.3; } }
  private freeArms(r: Rig, t: number, moving: boolean) { const s = moving ? Math.sin(t * 8 + r.phase) * 0.6 : 0; r.arm[0].rotation.set(-s, 0, 0.08); r.arm[1].rotation.set(s, 0, -0.08); r.elbow[1].rotation.x = -0.25; }

  /** How much there is to draw, for tests. */
  stats() { return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles }; }
  jump() { this.snap = true; }
  dispose() {
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); if (o.material !== paint && !(o.material instanceof Array)) { (o.material as THREE.MeshBasicMaterial).map?.dispose(); (o.material as THREE.Material).dispose(); } } });
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}

function turn(a: number, b: number, k: number) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, k);
}
