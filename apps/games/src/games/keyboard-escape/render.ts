// Keyboard Escape in 3D. Reads the Sim, never changes it. Each stage is built when you get near it: everything that
// stands still is one mesh, and the traps are a few more.
import * as THREE from 'three';
import type { Character } from '../../hub/character';
import { settings } from '../../hub/mods/state';
import { animate, nameTag, type Rig } from '../zombie-invasion/models';
import { mover } from '../squeeze-street/models';
import { arch, boulder, Caps, coin, desk, ESC, forget, groundWord, letterPicture, PLAIN, shared, shop, signWord, spikes, spinner, trampoline, treadmill } from './models';
import { FIRST } from './bots';
import { LASER, LOBBY, needFor, RUN0, stagePay, TREADMILL, type Sim } from './sim';
import { crushWarn, crushY, HALF, keyboardOf, LAVA, PER, seeded, slideX, spikeUp, spinAngle, type Block, type Stage } from './world';

export interface Friend { id: number; name: string; color: string; char: Character; x: number; y: number; d: number; f: number; v: number; p: number; g: number }
interface Built { s: Stage; g: THREE.Group; move: { b: Block; o: THREE.Object3D }[]; crush: THREE.Object3D[]; warn: THREE.Object3D[]; spin: THREE.Object3D[]; spikes: THREE.Object3D[]; caps: THREE.Object3D[] }
interface Body { rig: Rig; tag: THREE.Sprite | null; trail: Trail; key: string; x: number; d: number; shadow: THREE.Mesh }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number }

/** One look for each keyboard, then around again. */
const THEMES = [
  { top: '#56b9ff', low: '#d8f1ff', sun: '#fff4dc', keys: ['#ffffff', '#f4f6ff', '#e6eafc'], ink: '#5a5f8f', hot: ['#ff6fa5', '#ffc93c', '#47c9ff'] },
  { top: '#6a3fd0', low: '#ffb08a', sun: '#ffdcae', keys: ['#4a4470', '#413c64', '#555080'], ink: '#ffd76a', hot: ['#ff7a5c', '#ffb02e', '#ff5f9e'] },
  { top: '#1fb5a0', low: '#e6ffdf', sun: '#fffbe0', keys: ['#d9fff0', '#c4f5e2', '#eafff7'], ink: '#15705f', hot: ['#ff8a4a', '#ffe14a', '#7a6cf0'] },
  { top: '#141a4a', low: '#5b4bb5', sun: '#c9d2ff', keys: ['#2c3263', '#252a56', '#343b73'], ink: '#6ff0ff', hot: ['#ff4fa8', '#37e0ff', '#a6ff5e'] },
  { top: '#ff8fc0', low: '#fff0d9', sun: '#fff0e0', keys: ['#ffe3ef', '#ffd3e5', '#fff3f8'], ink: '#b8407a', hot: ['#8a6cf5', '#4fc7f0', '#ffb72e'] },
];
const BITS = 160, H = 1.4, AHEAD = 170, V = () => new THREE.Vector3();
const puffGeo = new THREE.IcosahedronGeometry(0.5, 1), beamGeo = new THREE.BoxGeometry(0.07, 0.07, 1).translate(0, 0, 0.5), blobGeo = new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2);

/** What a runner leaves behind. Tim's page: mostly see-through gray dust, darker the faster you are, and at about 25,000,000 blue lasers instead. Only while running. */
class Trail {
  private n = 60; private puffs: THREE.InstancedMesh; private beams: THREE.InstancedMesh; private glow: THREE.InstancedMesh; private l: { x: number; y: number; z: number; t: number; s: number }[]; private i = 0; private due = 0; private o = new THREE.Object3D(); private long = 0;
  readonly g = new THREE.Group();
  constructor() {
    this.puffs = new THREE.InstancedMesh(puffGeo, new THREE.MeshBasicMaterial({ color: '#999', transparent: true, depthWrite: false }), this.n); this.l = Array.from({ length: this.n }, () => ({ x: 0, y: 0, z: 0, t: 1, s: 0 }));
    const m = (color: string, opacity: number) => new THREE.InstancedMesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false }), 7); this.beams = m('#5cc0ff', 1); this.glow = m('#1450ff', 0.45);
    for (const k of [this.puffs, this.beams, this.glow]) { k.frustumCulled = false; this.g.add(k); }
  }
  /** `p` is the speed they run with, 0 when they don't run. */
  step(dt: number, t: number, p: number, x: number, y: number, z: number, px: number, pz: number, face: number, ground: boolean) {
    const laser = p >= LASER, k = Math.min(1, Math.max(0, Math.log(p / RUN0) / Math.log(LASER / RUN0))), o = this.o;
    if (p && !laser) { const mat = this.puffs.material as THREE.MeshBasicMaterial; mat.opacity = 0.16 + k * 0.42; mat.color.setScalar(0.72 - k * 0.56); }
    this.due += p && !laser && ground ? dt * (26 + k * 40) : 0;
    while (this.due > 1) { this.due--; const b = this.l[this.i = (this.i + 1) % this.n], f = Math.random(); b.x = x + (px - x) * f + (Math.random() - 0.5) * 0.7; b.z = z + (pz - z) * f + (Math.random() - 0.5) * 0.5; b.y = y + 0.15; b.t = 0; b.s = 0.5 + Math.random() * 0.5 + k * 0.7; }
    this.l.forEach((b, i) => { b.t = Math.min(1, b.t + dt / 0.75); b.y += dt * 0.9; b.x += (x - px) * 0.86; b.z += (z - pz) * 0.86; /* pulled along, or you'd be gone before you saw it */ o.position.set(b.x, b.y, b.z); o.rotation.set(0, i, 0); o.scale.setScalar(b.t >= 1 ? 0 : b.s * (0.5 + b.t) * (b.t > 0.7 ? (1 - b.t) / 0.3 : 1)); o.updateMatrix(); this.puffs.setMatrixAt(i, o.matrix); });
    this.long += ((laser ? 1 : 0) - this.long) * Math.min(1, dt * 9); const on = this.long > 0.02; this.beams.visible = this.glow.visible = on;
    if (on) for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.2, wave = Math.sin(t * 31 + i * 2.4); o.position.set(x + Math.cos(face) * a, y + 0.14 + ((i * 3) % 7) * 0.19, z - Math.sin(face) * a); o.rotation.set(wave * 0.02, face + Math.PI - a * 0.3, 0);
      const len = (6 + ((i * 5) % 7) + wave * 1.5) * this.long; o.scale.set(1, 1, len); o.updateMatrix(); this.beams.setMatrixAt(i, o.matrix); o.scale.set(3.4, 3.4, len * 1.04); o.updateMatrix(); this.glow.setMatrixAt(i, o.matrix);
    }
    for (const m of [this.puffs, this.beams, this.glow]) m.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const m of [this.puffs, this.beams, this.glow]) { (m.material as THREE.Material).dispose(); m.dispose(); } }
}

export class Render {
  readonly renderer: THREE.WebGLRenderer; readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 420); private scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight('#fff', 2.1); private hemi = new THREE.HemisphereLight('#ffffff', '#ffb9a0', 1.5); private sky: THREE.CanvasTexture; private skyCv = document.createElement('canvas');
  private letters: THREE.MeshBasicMaterial; private built = new Map<number, Built>(); private lobby = new THREE.Group(); private mill = treadmill(); private price = new THREE.Group(); private again = new THREE.Group(); private againKb = 0; private arrow: THREE.Mesh; private mat: THREE.Mesh;
  private lava: THREE.Mesh; private lavaTex: THREE.CanvasTexture; private giants: THREE.Group[] = []; private rock: THREE.Mesh; private coinGeo = coin(); private mine: Body | null = null; private friends = new Map<number, Body>();
  private bits: THREE.InstancedMesh; private bit: Bit[] = []; private bitAt = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private v = V(); private theme = -1; private t = 0; private shake = 0; private cam = V(); private look = V(); private snap = true; private wide = 1; private fov = 50; private step = 0; private lift = 0; private shared = new Set<THREE.BufferGeometry>([...shared, puffGeo, beamGeo, blobGeo]);
  private back = new THREE.PerspectiveCamera(62, 2, 0.3, 120);
  /** Where the mirror is on the screen while a boulder is after you: left, top, width, height. */
  mirror: [number, number, number, number] | null = null;
  /** Your foot came down (for the key clacks). */
  onStep = () => {};

  constructor(private canvas: HTMLCanvasElement, private me: () => Character) {
    const phone = matchMedia('(pointer: coarse)').matches, basic = settings().quality === 'basic';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(Math.min(phone ? 1.6 : 2, devicePixelRatio) * (basic ? 0.75 : 1));
    this.renderer.shadowMap.enabled = !basic; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap; this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    const s = this.sun.shadow.camera; s.left = -24; s.right = 24; s.top = 42; s.bottom = -20; s.near = 1; s.far = 120; s.updateProjectionMatrix();
    this.scene.fog = new THREE.Fog('#fff', 70, 190); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.letters = new THREE.MeshBasicMaterial({ map: letterPicture(), vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
    this.skyCv.width = 4; this.skyCv.height = 256; this.sky = new THREE.CanvasTexture(this.skyCv); this.sky.colorSpace = THREE.SRGBColorSpace; this.scene.background = this.sky;
    // lava: blobs of orange and yellow that drift
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d')!, rnd = seeded(99); c.fillStyle = '#ff5a1f'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) { const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 26; c.fillStyle = ['#ff7a22', '#ff9c2e', '#f0431a', '#ffc247'][i % 4]; for (const a of [-256, 0, 256]) for (const b of [-256, 0, 256]) { c.beginPath(); c.ellipse(x + a, y + b, r, r * 0.6, i, 0, 7); c.fill(); } }
    this.lavaTex = new THREE.CanvasTexture(cv); this.lavaTex.colorSpace = THREE.SRGBColorSpace; this.lavaTex.wrapS = this.lavaTex.wrapT = THREE.RepeatWrapping; this.lavaTex.repeat.set(40, 40); this.lavaTex.anisotropy = 4;
    this.lava = new THREE.Mesh(new THREE.PlaneGeometry(600, 600).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.lavaTex })); this.lava.position.y = LAVA; this.scene.add(this.lava);
    this.rock = new THREE.Mesh(boulder(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#3d3644' })); this.rock.scale.setScalar(5); this.rock.castShadow = true; this.rock.visible = false; this.scene.add(this.rock);
    this.bits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), BITS); this.bits.frustumCulled = false; this.o.scale.setScalar(0); this.o.updateMatrix();
    for (let i = 0; i < BITS; i++) { this.bits.setMatrixAt(i, this.o.matrix); this.bits.setColorAt(i, this.c.set('#fff')); this.bit.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0 }); } this.scene.add(this.bits);
    for (let i = 0; i < 16; i++) { const k = new Caps(), col = THEMES[i % 5].hot[i % 3]; k.cap(0, 0, 0, 9, 9, 6, col, i * 3 % PLAIN); const g = k.build(this.letters); g.children.forEach((m) => { m.castShadow = m.receiveShadow = false; }); this.giants.push(g); this.scene.add(g); }
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffe14a' })); this.scene.add(this.arrow);
    const tr = trampoline(4.6, 4.6); this.mat = tr.mat; for (const m of [tr.frame, tr.mat]) { m.position.set(LOBBY.tramp.x, 0.35, -LOBBY.tramp.d); this.lobby.add(m); }
    this.room(); this.dress();
  }

  private room() {
    const c = new Caps(), cols = ['#8f83f0', '#a295f7', '#9a8cf4'], rnd = seeded(5); let i = 0;
    for (let z = 1; z < -LOBBY.back; z += 4) for (let x = 2 - LOBBY.half; x < LOBBY.half; x += 4) c.cap(x, 0, z + 1, 4, 4, H, rnd() < 0.1 ? THEMES[0].hot[i % 3] : cols[i % 3], i++ * 7 % PLAIN, '#d8d2ff');
    this.lobby.add(c.build(this.letters));
    const at = (o: THREE.Object3D, x: number, y: number, d: number) => { o.position.set(x, y, -d); this.lobby.add(o); return o; }, L = LOBBY;
    at(arch(10.6, ['#ff6fa5', '#ffc93c', '#47c9ff', '#7df08a']), 0, 0, -0.9); at(signWord('START', 5), 0, 5.9, -1.75); at(groundWord('GO!', 4.5), 0, 0.05, -6);
    at(this.mill.all, L.mill.x, 0, L.mill.d); at(signWord('TREADMILL', 5.4), L.mill.x, 4.2, L.mill.d + 2.8);
    at(shop(), L.shop.x, 0, L.shop.d + 2.6); at(signWord('SHOP', 3.6), L.shop.x, 4.8, L.shop.d + 2.4); at(desk(), L.speeds.x, 0, L.speeds.d + 2.2); at(signWord('MY SPEEDS', 4.6), L.speeds.x, 2.9, L.speeds.d + 2.2);
    for (const p of [L.shop, L.speeds]) { const ring = new THREE.Mesh(new THREE.RingGeometry(p.r - 0.3, p.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe14a', transparent: true, opacity: 0.9 })); at(ring, p.x, 0.04, p.d); }
    at(signWord('TRAMPOLINE', 4.6), L.tramp.x, 3.1, L.tramp.d + 2.6);
    const tag = signWord(`🔒 ${TREADMILL} gold\nbuy it in the shop`, 4.4, '#ffe14a'); this.price.add(tag); at(this.price, L.mill.x, 1.2, L.mill.d - 0.5); at(this.again, L.again.x, 0, L.again.d);
    this.scene.add(this.lobby);
  }
  /** The second arch goes to the keyboard you got to. */
  private second(kb: number) {
    if (kb === this.againKb) return; this.againKb = kb; this.again.traverse((o) => { if (o instanceof THREE.Mesh && !this.shared.has(o.geometry)) o.geometry.dispose(); }); this.again.clear(); if (kb < 2) return;
    const a = arch(4.4, ['#8a5cf0', '#37e0ff']); a.position.z = -0.4; a.scale.set(1, 0.72, 1); const w = signWord(`KEYBOARD ${kb}`, 5); w.position.set(0, 5.5, 0.4); this.again.add(a, w);
  }

  private body(c: Character, name?: string, color?: string): Body {
    const rig = mover(c), trail = new Trail(), shadow = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({ color: '#1a1030', transparent: true, opacity: 0.28, depthWrite: false })); let tag: THREE.Sprite | null = null;
    if (name) { tag = nameTag(name, color); tag.position.y = 2.05; rig.root.add(tag); } this.scene.add(rig.root, trail.g, shadow); return { rig, tag, trail, shadow, key: JSON.stringify(c) + name, x: 0, d: 0 };
  }
  private drop(b: Body) { this.scene.remove(b.rig.root, b.trail.g, b.shadow); b.trail.dispose(); (b.shadow.material as THREE.Material).dispose(); b.rig.root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); if (b.tag) { b.tag.material.map?.dispose(); b.tag.material.dispose(); } }
  dress() { if (this.mine) this.drop(this.mine); this.mine = this.body(this.me()); }
  jump() { this.snap = true; }
  bump(n: number) { this.shake = Math.max(this.shake, n); }
  puff(x: number, y: number, d: number, color: string, n = 12, speed = 6, size = 0.3) { for (let i = 0; i < n; i++) { const b = this.bit[this.bitAt = (this.bitAt + 1) % BITS], a = Math.random() * 6.28; Object.assign(b, { x, y, z: -d, vx: Math.cos(a) * speed * Math.random(), vz: Math.sin(a) * speed * Math.random(), vy: speed * (0.4 + Math.random() * 0.8), life: 0.7 + Math.random() * 0.4, max: 1, size: size * (0.6 + Math.random() * 0.8) }); this.bits.setColorAt(this.bitAt, this.c.set(color)); } this.bits.instanceColor!.needsUpdate = true; }
  screen(x: number, y: number, d: number) { const v = this.v.set(x, y, -d).project(this.camera); return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 ? null : { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }; }
  resize(w: number, h: number) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.wide = w / h; this.camera.updateProjectionMatrix(); }

  // ---------- stages ----------
  private build(s: Stage, sim: Sim): Built {
    const T = THEMES[(keyboardOf(s.n) - 1) % THEMES.length], c = new Caps(), g = new THREE.Group(), rnd = seeded(31, s.n), out: Built = { s, g, move: [], crush: [], warn: [], spin: [], spikes: [], caps: [] };
    const any = () => Math.floor(rnd() * PLAIN), tone = () => (rnd() < 0.13 ? T.hot[Math.floor(rnd() * 3)] : T.keys[Math.floor(rnd() * 3)]), key = (k: Caps, x: number, y: number, z: number, w: number, l: number, color: string) => k.cap(x, y, z, w, l, H, color, any(), T.keys.includes(color) ? T.ink : '#ffffff');
    for (const b of s.blocks) {
      if (b.k === 'space') { c.cap(b.x, b.y, -b.d, b.w, b.l, H, T.hot[s.n % 3]); const w = groundWord(`STAGE ${s.n}  +${short(stagePay(s.n))}🪙`, 7.8); w.position.set(0, 0.03, -(s.d0 + 2)); g.add(w); }
      else if (b.k === 'floor') {
        // three lanes, like the drawing, of keys in different sizes
        const rows = Math.round(b.l / 4), l = b.l / rows; for (let r = 0; r < rows; r++) for (const x of [-4, 0, 4]) { const z = -(b.d - b.l / 2 + (r + 0.5) * l), lane = s.chase ? T.hot[(x / 4 + 1 + s.n) % 3] : tone(); if (s.chase) c.cap(x, 0, z, 4, l, H, r % 2 ? lane : T.keys[0]); else if (rnd() < 0.4) { key(c, x - 1, 0, z, 2, l, lane); key(c, x + 1, 0, z, 2, l, tone()); } else key(c, x, 0, z, 4, l, lane); }
        if (s.chase) for (const x of [-HALF - 0.4, HALF + 0.4]) for (let r = 0; r < rows; r++) c.cap(x, 1.1, -(b.d - b.l / 2 + (r + 0.5) * l), 0.8, l, 2.4, T.hot[(r + 1) % 3]);
      } else if (b.k === 'esc') { c.cap(b.x, b.y, -b.d, b.w, b.l, H, '#ff3d55'); c.label(b.x, b.y + 0.03, -b.d, 8, ESC, '#ffffff'); }
      else if (b.k === 'sink' || b.k === 'slide') { const k = new Caps(); key(k, 0, 0, 0, b.w, b.l, b.k === 'sink' ? '#ffb02e' : '#37c8ff'); const o = k.build(this.letters); o.position.set(b.x, b.y, -b.d); g.add(o); out.move.push({ b, o }); }
      else if (b.k === 'tramp') { const q = trampoline(b.w, b.l); for (const m of [q.frame, q.mat]) { m.position.set(b.x, b.y, -b.d); g.add(m); } out.move.push({ b, o: q.mat }); }
      else if (b.w > 8) for (let i = 0; i < 4; i++) key(c, (i - 1.5) * (b.w / 4), b.y, -b.d, b.w / 4, b.l, tone()); // a thin row of keys
      else key(c, b.x, b.y, -b.d, b.w, b.l, tone());
    }
    g.add(c.build(this.letters));
    for (const w of s.words) { const m = groundWord(w.text, w.w, '#ffe14a', '#a3123c'); m.position.set(w.x, 0.045, -w.d); g.add(m); }
    if (s.chase) { const q = needFor(s.n, sim.boost.slow), m = groundWord(`🪨 needs about ${short(q)} speed`, 7.8, '#ffffff', q > sim.save.max ? '#b3122f' : '#1e7a4a'); m.position.set(0, 0.04, -(s.d0 + 5)); g.add(m); }
    if (s.n % PER === 0) { const a = arch(10.8, [...T.hot, '#ff3d55']); a.position.z = -(s.chase!.to + 3.2); const w = signWord('PRESS ESC!', 7, '#ffe14a', '#a3123c'); w.position.set(0, 5.9, a.position.z + 0.9); g.add(a, w); }
    for (const k of s.crush) { const q = new Caps(); for (let i = 0; i < 3; i++) q.cap((i - 1) * 4, 2.6, 0, 4, k.l, 2.6, '#ff5263', any()); const o = q.build(this.letters); o.position.z = -k.d; g.add(o); out.crush.push(o); const w = new THREE.Mesh(new THREE.PlaneGeometry(11.8, k.l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2038', transparent: true, opacity: 0.3, depthWrite: false })); w.position.set(0, 0.05, -k.d); g.add(w); out.warn.push(w); }
    for (const p of s.spin) { const o = spinner(p.r); o.position.z = -p.d; g.add(o); out.spin.push(o); }
    for (const p of s.spikes) { const o = spikes(5.4, p.l); o.position.set(p.side * 3, 0, -p.d); g.add(o); out.spikes.push(o); const w = new THREE.Mesh(new THREE.PlaneGeometry(5.8, p.l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff2038', transparent: true, opacity: 0.28, depthWrite: false })); w.position.set(p.side * 3, 0.05, -p.d); g.add(w); }
    for (const k of s.caps) { const o = new THREE.Mesh(this.coinGeo, GOLD); o.position.set(k.x, k.y, -k.d); g.add(o); out.caps.push(o); }
    this.scene.add(g); return out;
  }
  private clear(b: Built) { this.scene.remove(b.g); b.g.traverse((o) => { if (o instanceof THREE.Mesh) { if (!this.shared.has(o.geometry) && o.geometry !== this.coinGeo) o.geometry.dispose(); } }); for (const o of [...b.warn]) ((o as THREE.Mesh).material as THREE.Material).dispose(); }
  /** Signs with your speed on them are drawn again when it changed a lot. */
  refresh() { for (const b of this.built.values()) this.clear(b); this.built.clear(); }

  private paintSky(kb: number) {
    const n = (kb - 1) % THEMES.length; if (n === this.theme) return; this.theme = n; const T = THEMES[n], c = this.skyCv.getContext('2d')!, g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, T.top); g.addColorStop(0.62, T.low); g.addColorStop(1, T.low); c.fillStyle = g; c.fillRect(0, 0, 4, 256); this.sky.needsUpdate = true; this.scene.fog!.color.set(T.low); this.sun.color.set(T.sun);
  }

  // ---------- every frame ----------
  draw(sim: Sim, dt: number, title: boolean, friends: Friend[]) {
    this.t += dt; const d = sim.d, t = sim.t; this.paintSky(sim.at ? keyboardOf(sim.at) : 1);
    // build what's near, one new stage a frame, and drop what's behind
    const first = Math.max(1, sim.at - 1), want: number[] = []; for (let n = first; n < first + 14; n++) { const s = sim.stage(n); if (s.d0 - d > AHEAD) break; want.push(n); }
    let made = 0; for (const n of want) { const b = this.built.get(n), s = sim.stage(n); if (b && b.s === s) continue; if (b) { this.clear(b); this.built.delete(n); } if (made++ < (this.snap ? 99 : 2)) this.built.set(n, this.build(s, sim)); }
    for (const [n, b] of this.built) if (!want.includes(n)) { this.clear(b); this.built.delete(n); } forget();
    this.lobby.visible = d < 60; this.price.visible = !sim.save.has; this.second(keyboardOf(sim.save.best));
    for (const b of this.built.values()) {
      for (const m of b.move) m.o.position.set(slideX(m.b, t), Math.max(-6, sim.top(m.b) + stretch(m.b, t)), -m.b.d);
      b.s.crush.forEach((c, i) => { const w = crushWarn(c, t), y = crushY(c, t); b.crush[i].position.set(w ? Math.sin(t * 70) * 0.06 : 0, y, -c.d); ((b.warn[i] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = y < 4.9 ? 0.5 : w ? 0.35 + Math.sin(t * 30) * 0.2 : 0.12; });
      b.s.spin.forEach((p, i) => { b.spin[i].rotation.y = spinAngle(p, t); }); b.s.spikes.forEach((p, i) => { const u = spikeUp(p, t); b.spikes[i].position.y = -1.2 + u * 1.2; b.spikes[i].visible = u > 0; });
      b.s.caps.forEach((c, i) => { const o = b.caps[i]; o.visible = !c.got; o.rotation.y = this.t * 2.4 + i; o.position.y = c.y + Math.sin(this.t * 3 + i) * 0.12; });
    }

    this.mat.position.y = sim.tramp.y + stretch(sim.tramp, t);

    // people
    const me = this.mine!, mill = sim.onMill, jog = mill ? 9 : sim.moving; me.rig.root.visible = sim.out <= 0 && !(sim.safe > 0 && Math.floor(t * 12) % 2); this.place(me, dt, sim.x, sim.y, d, sim.face, jog, !sim.ground, sim.floor);
    me.trail.step(dt, this.t, sim.running ? (mill ? sim.save.max : sim.points) : 0, sim.x, sim.y, -d, me.x, -me.d, sim.face, sim.ground); me.x = sim.x; me.d = d;
    if (jog > 2 && sim.ground && sim.out <= 0 && (this.step += dt * Math.min(9, 3 + jog * 0.35)) > 1) { this.step = 0; this.onStep(); }
    const seen = new Set<number>();
    for (const f of friends) {
      seen.add(f.id); let b = this.friends.get(f.id); const key = JSON.stringify(f.char) + f.name; if (b && b.key !== key) { this.drop(b); b = undefined; } if (!b) { b = this.body(f.char, f.name, f.color); if (f.id >= FIRST) b.rig.root.traverse((o) => { o.castShadow = false; }); /* the crowd has round shadows only: quick on phones */ this.friends.set(f.id, b); b.x = f.x; b.d = f.d; }
      const near = Math.abs(f.d - d) < 200; b.rig.root.visible = b.trail.g.visible = b.shadow.visible = near; if (near) { this.place(b, dt, f.x, f.y, f.d, f.f, f.v, f.g < 0.5); b.trail.step(dt, this.t, f.p, f.x, f.y, -f.d, b.x, -b.d, f.f, f.g > 0.5); } b.x = f.x; b.d = f.d;
    }
    for (const [id, b] of this.friends) if (!seen.has(id)) { this.drop(b); this.friends.delete(id); }

    const r = sim.boulder; this.rock.visible = !!r; if (r) { this.rock.position.set(0, 5 - r.fall ** 2 * 14, -r.d); this.rock.rotation.x = -r.d / 5; if (!r.fall) this.shake = Math.max(this.shake, 0.22 * Math.max(0, 1 - (d - r.d) / 20)); }
    // where to go in the training room
    const aim = !sim.save.has ? (sim.save.caps >= TREADMILL ? LOBBY.shop : { x: 0, d: -3 }) : null; this.arrow.visible = !sim.inRun && !title && !!aim; if (aim) { this.arrow.position.set(aim.x, 2.9 + Math.sin(this.t * 4) * 0.25, -aim.d); this.arrow.rotation.y = this.t * 2; }
    if (sim.save.has) this.mill.belt.offset.y = (this.mill.belt.offset.y + (mill ? dt * 2.6 : 0)) % 1;
    // there's no top: the higher you are, the further you see, so the keyboard never fades away below you
    const high = Math.max(0, sim.y - 10), fog = this.scene.fog as THREE.Fog, wide = 1 + high / 150; fog.near = 70 + high * 1.1; fog.far = 190 + high * 1.5; const far = 420 + high * 3; if (Math.abs(this.camera.far - far) > 1) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
    this.lava.scale.set(wide, 1, wide); this.lavaTex.repeat.set(40 * wide, 40 * wide); const mid = 20 * (wide - 1);
    this.lava.position.set(sim.x, LAVA, -d); this.lavaTex.offset.set(sim.x / 15 + Math.sin(this.t * 0.2) * 0.1 - mid, d / 15 + this.t * 0.03 - mid);
    this.giants.forEach((g, i) => { const gap = 23, row = Math.ceil((d - 30 - i * gap) / (gap * 16)), at = i * gap + row * gap * 16, side = i % 2 ? 1 : -1, k = Math.abs(Math.sin(i * 12.9 + row * 4.1)); g.position.set(side * (26 + k * 26), -1 + k * 16 + Math.sin(this.t * 0.5 + i) * 1.2, -at); g.rotation.set(0.5 + k * 0.5, side * -0.5 + k, side * (0.2 + k * 0.5)); });

    for (let i = 0; i < BITS; i++) { const b = this.bit[i]; if (b.life <= 0 && b.size === 0) continue; b.life -= dt; b.vy -= 16 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.life <= 0) b.size = 0; this.o.position.set(b.x, b.y, b.z); this.o.rotation.set(b.life * 5, b.life * 7, 0); this.o.scale.setScalar(b.size * Math.min(1, Math.max(0, b.life) * 3)); this.o.updateMatrix(); this.bits.setMatrixAt(i, this.o.matrix); } this.bits.instanceMatrix.needsUpdate = true;

    // the camera stays behind you; the faster you go, the wider it sees
    const quick = Math.max(0, Math.abs(sim.vy) - 14) * 2; /* keeps up with very high jumps */ const tall = Math.max(0, 1 - this.wide), q = Math.min(1, sim.moving / 130), up = Math.max(-0.5, sim.y), want2 = up < 2 ? up * 0.45 : 0.9 + (up - 2), y = this.lift += (want2 - this.lift) * (this.snap ? 1 : Math.min(1, dt * (10 + quick))); this.fov += (50 + tall * 16 + q * 26 - this.fov) * Math.min(1, dt * 4);
    if (Math.abs(this.camera.fov - this.fov) > 0.05) { this.camera.fov = this.fov; this.camera.updateProjectionMatrix(); }
    if (title) { const a = this.t * 0.1; this.v.set(Math.sin(a) * 9, 7.5 + tall * 3, 41 + tall * 9); this.look.set(0, 2.2, 10); } else { const over = Math.min(7, Math.max(0, y - 4) * 0.4) + Math.min(9, Math.max(0, y - 40) * 0.06); /* from high up you look down, to see where you land */ this.v.set(sim.x * 0.72, 5.6 + tall * 2.4 + y + over, -d + 9.4 + tall * 2.6); this.look.set(sim.x * 0.72, 0.9 + y - over * 0.75, -d - 6.5 + over * 0.5); }
    if (this.snap || Math.abs(this.cam.z - this.v.z) > 60) this.cam.copy(this.v); else { const k = Math.min(1, dt * (title ? 9 : 9 + quick)); this.cam.x += (this.v.x - this.cam.x) * k; this.cam.y += (this.v.y - this.cam.y) * k; this.cam.z = title ? this.cam.z + (this.v.z - this.cam.z) * k : this.v.z; } this.snap = false;
    this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * 0.45; this.camera.position.set(this.cam.x + (Math.random() - 0.5) * sh, this.cam.y + (Math.random() - 0.5) * sh, this.cam.z); this.camera.lookAt(this.look);
    const sz = title ? 20 : -d - 12; this.sun.position.set(-16, 40, sz + 22); this.sun.target.position.set(0, 0, sz); this.renderer.render(this.scene, this.camera);
    // the boulder comes from behind, so there's a mirror to see it in
    if (this.mirror && r && !title) {
      const [x, y, w, h] = this.mirror, R = this.renderer; this.back.aspect = w / h; this.back.updateProjectionMatrix(); this.back.position.set(sim.x * 0.5, 3.4, -d - 7); this.back.lookAt(sim.x * 0.3, 2.6, -d + 8);
      R.setScissorTest(true); R.setScissor(x, this.canvas.clientHeight - y - h, w, h); R.setViewport(x, this.canvas.clientHeight - y - h, w, h); R.shadowMap.autoUpdate = false; R.render(this.scene, this.back); R.shadowMap.autoUpdate = true;
      R.setScissorTest(false); R.setViewport(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    }
  }
  private place(b: Body, dt: number, x: number, y: number, d: number, face: number, v: number, air: boolean, floor = 0) {
    const r = b.rig.root; r.position.set(x, y, -d); let a = (face - r.rotation.y) % 6.2832; if (a > Math.PI) a -= 6.2832; if (a < -Math.PI) a += 6.2832; r.rotation.y += a * Math.min(1, dt * 14);
    animate(b.rig, this.t * (1 + Math.min(1.6, v / 22)), air ? 0 : v); b.rig.torso.rotation.x = Math.min(0.42, v * 0.022); if (air) { b.rig.arm[0].rotation.set(-2.5, 0, 0.35); b.rig.arm[1].rotation.set(-2.5, 0, -0.35); b.rig.leg[0].rotation.x = -0.7; b.rig.leg[1].rotation.x = 0.5; }
    b.shadow.visible = y > floor + 0.08 && floor > -9 && r.visible; b.shadow.position.set(x, floor + 0.07, -d); b.shadow.scale.setScalar(1.1);
  }
  dispose() {
    this.refresh(); if (this.mine) this.drop(this.mine); for (const b of this.friends.values()) this.drop(b); forget(0);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { if (!this.shared.has(o.geometry)) o.geometry.dispose(); } }); this.sky.dispose(); this.lavaTex.dispose(); this.letters.map?.dispose(); this.letters.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
/** How far a trampoline's mat is pushed down after somebody landed on it. */
const stretch = (b: Block, t: number) => { const a = b.hit === undefined || b.k !== 'tramp' ? 9 : t - b.hit; return a < 0 || a > 0.9 ? 0 : -0.5 * Math.cos(a * 26) * Math.exp(-a * 6); };
const GOLD = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#6a3c00' });
/** 12,345 then 12.3K, 4.5M. */
export function short(n: number): string {
  if (n < 1000) return n % 1 > 0.05 && n < 1000 ? n.toFixed(1) : `${Math.floor(n)}`; if (n < 100_000) return Math.floor(n).toLocaleString('en-US');
  const u = ['K', 'M', 'B', 'T', 'Qa', 'Qi']; let i = -1; while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; } return `${n < 100 ? (Math.floor(n * 10) / 10).toFixed(1).replace('.0', '') : Math.floor(n)}${u[i]}`;
}
