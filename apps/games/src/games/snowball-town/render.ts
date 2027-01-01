// Snowball Town in 3D. Reads the Sim, never changes it. Every kind of thing is one InstancedMesh for the whole town,
// and a thing that's stuck to a snowball is the same instance as before: it just moves with the ball from then on.
import * as THREE from 'three';
import type { Character } from '../../hub/character';
import { settings } from '../../hub/mods/state';
import { animate, nameTag, type Rig } from '../zombie-invasion/models';
import { ARENA, BLOCK, HALF, KIND, KINDS, manSize, PEOPLE, place, rng, THEMES } from './data';
import { ball as sphere, box, cyl, farPeople, shapes, SNOW, snowball, snowmanFace } from './models';
import { merged, mover, paint, part } from '../squeeze-street/models';
import { Sim, type Ball, type Shot } from './sim';

export interface Look { color: string; char: Character }
interface Skin {
  key: string; root: THREE.Group; snow: THREE.Mesh[]; ghost: THREE.Mesh; ring: THREE.Mesh; rig: Rig; tag: THREE.Sprite; face: THREE.Mesh | null; arms: THREE.Mesh | null; bar: THREE.Mesh | null; barBg: THREE.Mesh | null;
  q: THREE.Quaternion; x: number; z: number; r: number; man: number; fall: number; swing: number; track: number; hurt: number; dir: number;
}
/** How a thing sits on a snowball: which way from the middle, how it's turned, how far out. */
interface Stuck { u: string; d: THREE.Vector3; q: THREE.Quaternion; far: number; part: number; at: number }
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; g: number }

const SKY = [
  { top: '#8fd0ff', fog: '#cfeaff', sun: '#fff3da', sunI: 1.9, hemi: '#e6f4ff', hemiI: 1.25, ground: '#b9cbe6', snow: '#e9f2ff', road: '#b4c7e2', drift: '#d8e6fa' },
  { top: '#ffb27a', fog: '#ffd9bd', sun: '#ffd3a6', sunI: 2, hemi: '#f3e2f5', hemiI: 1.35, ground: '#b69ac8', snow: '#f7e9ee', road: '#cbb2cc', drift: '#ead3e0' },
  { top: '#27386e', fog: '#4a5f9c', sun: '#a9c0ff', sunI: 1.5, hemi: '#9fb6f5', hemiI: 1.35, ground: '#51619a', snow: '#c3d2fb', road: '#8497cd', drift: '#b0c1f2' },
];
const BITS = 320, TRACKS = 420, FLAKES = 380;
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** The three balls of a snowman: how high the middle is and how big, for a snowman of size 1. */
const MAN = [{ y: 0.85, r: 1 }, { y: 2.15, r: 0.74 }, { y: 3.13, r: 0.53 }];

export class Render {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.5, 420);
  private scene = new THREE.Scene();
  private sun = new THREE.DirectionalLight('#fff', 2); private hemi = new THREE.HemisphereLight('#fff', '#abc', 1.4);
  private ground = new THREE.Group(); private ring: THREE.Group;
  /** meshes[kind][color], and for every item which mesh and which place in it. */
  private meshes: THREE.InstancedMesh[][] = []; private geos = shapes(); private far = farPeople(); private isFar = false; private slot: { m: THREE.InstancedMesh; size: number; wide: number }[] = [];
  /** Where every item is (16 numbers each; the last one is 0 when it's hidden). Only the ones on the screen are drawn. */
  private mats = new Float32Array(0); private view = new THREE.Frustum(); private vm = new THREE.Matrix4(); private around1 = new THREE.Sphere();
  private seen: string[] = []; private stuck = new Map<number, Stuck>(); private moving: number[] = [];
  private skins = new Map<string, Skin>(); private ballGeo = snowball(3);
  private bits: THREE.InstancedMesh; private bit: Bit[] = []; private bitAt = 0;
  private tracks: THREE.InstancedMesh; private trackAt = 0; private flakes: THREE.Points; private shotGeo = snowball(5, 1);
  private shots = new Map<string, THREE.Mesh>(); private snowMat = paint;
  private town = ''; private t = 0; private shake = 0; private zoom = 1; private look = V(); private dist = 20; private snap = true;
  private o = new THREE.Object3D(); private v = V(); private w = V(); private q = new THREE.Quaternion(); private c = new THREE.Color(); private spot = { x: 0, z: 0, rot: 0 };
  /** Which way the camera looks from, going slowly around on the title screen. */
  private around = 0;

  constructor(private canvas: HTMLCanvasElement, private looks: (b: Ball) => Look) {
    const phone = matchMedia('(pointer: coarse)').matches, basic = settings().quality === 'basic';
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(phone ? 1.6 : 2, devicePixelRatio) * (basic ? 0.75 : 1));
    this.renderer.shadowMap.enabled = !basic; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target, this.hemi, this.ground);
    this.scene.fog = new THREE.Fog('#fff', 60, 200);

    this.bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial(), BITS);
    this.tracks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7f9cc8', transparent: true, opacity: 0.12, depthWrite: false }), TRACKS);
    this.o.scale.setScalar(0); this.o.updateMatrix();
    for (let i = 0; i < BITS; i++) { this.bits.setMatrixAt(i, this.o.matrix); this.bits.setColorAt(i, this.c.set('#fff')); this.bit.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, g: 0 }); }
    for (let i = 0; i < TRACKS; i++) this.tracks.setMatrixAt(i, this.o.matrix);
    this.bits.frustumCulled = this.tracks.frustumCulled = false; this.tracks.renderOrder = -1;
    const p = new Float32Array(FLAKES * 3); for (let i = 0; i < p.length; i++) p[i] = Math.random();
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false })); this.flakes.frustumCulled = false;
    this.ring = this.arena(); this.ring.visible = false;
    this.scene.add(this.bits, this.tracks, this.flakes, this.ring);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    this.zoom = w < h ? 1.38 : w / h < 1.4 ? 1.12 : 1; this.camera.updateProjectionMatrix();
  }
  jump() { this.snap = true; }

  // ---------- the place ----------
  private build(sim: Sim) {
    const S = SKY[sim.n % THEMES.length], rnd = rng(sim.base + sim.n);
    for (const l of this.meshes) for (const m of l) { this.scene.remove(m); m.dispose(); }
    this.meshes = []; this.slot = []; this.seen = []; this.stuck.clear(); this.moving = [];
    this.ground.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); this.ground.clear();
    this.scene.background = new THREE.Color(S.top); this.scene.fog!.color.set(S.fog);
    this.sun.color.set(S.sun); this.sun.intensity = S.sunI; this.hemi.color.set(S.hemi); this.hemi.groundColor.set(S.ground); this.hemi.intensity = S.hemiI;

    const count = this.geos.map((g) => g.map(() => 0));
    sim.items.forEach((it) => count[it.k][it.i % this.geos[it.k].length]++);
    this.meshes = this.geos.map((g, k) => g.map((geo, v) => {
      const m = new THREE.InstancedMesh(geo, paint, Math.max(1, count[k][v])); m.count = count[k][v];
      m.castShadow = true; m.receiveShadow = KINDS[k].vol > 0.5; m.frustumCulled = false; this.scene.add(m); return m;
    }));
    this.isFar = false; this.mats = new Float32Array(sim.items.length * 16);
    for (const it of sim.items) {
      const k = KINDS[it.k]; this.slot.push({ m: this.meshes[it.k][it.i % this.geos[it.k].length], size: Math.cbrt(k.vol), wide: 1 + k.need * 1.4 + k.c }); this.seen.push('');
      if (it.path) this.moving.push(it.i); else { this.o.position.set(it.x, 0, it.z); this.o.rotation.set(0, it.rot, 0); this.o.scale.setScalar(1); this.put(it.i); }
    }

    // snow, roads, sidewalks, and hills with trees all around
    const g = new THREE.Group(), edge = HALF + 5;
    g.add(box(700, 0.4, 700, S.snow, 0, -0.24, 0, 0.01));
    for (const r of [-90, -54, -18, 18, 54, 90]) { g.add(box(8, 0.05, edge * 2, S.road, r, -0.02, 0, 0.01), box(edge * 2, 0.05, 8, S.road, 0, -0.018, r, 0.01)); }
    for (let i = -24; i <= 24; i++) for (const r of [-54, -18, 18, 54]) if (Math.abs(((i * 4 + 18 + 360) % 36)) > 5 && Math.abs(((i * 4 + 18 + 360) % 36) - 36) > 5) g.add(box(0.2, 0.02, 1.7, '#ffffff', r, 0.015, i * 4, 0.005), box(1.7, 0.02, 0.2, '#ffffff', i * 4, 0.016, r, 0.005));
    for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) g.add(box(28, 0.1, 28, S.snow, x * BLOCK, -0.01, z * BLOCK, 0.04), box(28.6, 0.07, 28.6, S.ground, x * BLOCK, -0.01, z * BLOCK, 0.03));
    for (let i = 0; i < 260; i++) { const x = (rnd() - 0.5) * 176, z = (rnd() - 0.5) * 176, r = 0.7 + rnd() * 2.4, road = [18, 54, 90].some((q) => Math.abs(Math.abs(x) - q) < 5 + r || Math.abs(Math.abs(z) - q) < 5 + r); if (!road) g.add(cyl(r, r, 0.02, i % 2 ? S.drift : '#ffffff', x, 0.045 + i * 0.00004, z, 14)); }
    for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283 + rnd() * 0.05, d = edge * (1.22 + rnd() * 0.5) / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), s = 14 + rnd() * 16; g.add(sphere(s, i % 3 ? S.snow : '#ffffff', Math.sin(a) * d, -s * 0.52, Math.cos(a) * d, 1.35, 0.8, 1.35)); }
    for (let i = 0; i < 90; i++) { const a = rnd() * 6.283, d = edge * (1.04 + rnd() * 0.1) / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))), h = 5 + rnd() * 4, x = Math.sin(a) * d, z = Math.cos(a) * d; g.add(part(new THREE.ConeGeometry(h * 0.32, h * 0.8, 7), '#3f8a68', x, h * 0.5, z), part(new THREE.ConeGeometry(h * 0.22, h * 0.45, 7), SNOW, x, h * 0.75, z)); }
    const floor = new THREE.Mesh(merged(g)!, paint); floor.receiveShadow = true; this.ground.add(floor);
    this.ring.visible = false; this.snap = true;
    for (const s of this.skins.values()) { this.scene.remove(s.root, s.ghost, s.ring); } this.skins.clear();
    this.o.scale.setScalar(0); this.o.updateMatrix(); for (let i = 0; i < TRACKS; i++) this.tracks.setMatrixAt(i, this.o.matrix); this.tracks.instanceMatrix.needsUpdate = true;
  }

  private arena() {
    const g = new THREE.Group(); g.add(cyl(ARENA + 1.4, ARENA + 1.4, 0.2, '#ffffff', 0, 0.06, 0, 72), cyl(ARENA, ARENA, 0.22, '#a8dcf7', 0, 0.07, 0, 72), cyl(ARENA * 0.5, ARENA * 0.5, 0.24, '#c3e9fb', 0, 0.07, 0, 48), cyl(ARENA * 0.44, ARENA * 0.44, 0.26, '#a8dcf7', 0, 0.07, 0, 48));
    for (let i = 0; i < 40; i++) { const a = i * 0.157; g.add(sphere(1.3, SNOW, Math.sin(a) * (ARENA + 1.8), 0.4, Math.cos(a) * (ARENA + 1.8), 1.3, 0.9, 1.3)); if (i % 5 === 0) g.add(cyl(0.14, 0.18, 5, '#33405a', Math.sin(a) * (ARENA + 2.2), 2.5, Math.cos(a) * (ARENA + 2.2)), box(2, 1.3, 0.12, ['#e8455a', '#ffd23f', '#3cb85a', '#4fb3ff'][(i / 5) % 4], Math.sin(a) * (ARENA + 2.2) + 1, 4.4, Math.cos(a) * (ARENA + 2.2))); }
    const m = new THREE.Mesh(merged(g)!, paint); m.receiveShadow = true; const out = new THREE.Group(); out.add(m); return out;
  }

  // ---------- snowballs ----------
  private skin(b: Ball): Skin {
    const l = this.looks(b), key = l.color + b.name + JSON.stringify(l.char); let s = this.skins.get(b.u);
    if (s && s.key === key) return s;
    if (s) this.scene.remove(s.root, s.ghost, s.ring);
    const mk = () => { const m = new THREE.Mesh(this.ballGeo, this.snowMat); m.castShadow = true; m.receiveShadow = true; m.renderOrder = 2; return m; };
    const snow = [mk(), mk(), mk()], root = new THREE.Group(), rig = mover(l.char), tag = nameTag(b.name, l.color);
    rig.root.traverse((o) => { o.renderOrder = 2; });
    // seen through houses, so you never lose a snowball
    const ghost = new THREE.Mesh(this.ballGeo, new THREE.MeshBasicMaterial({ color: l.color, depthFunc: THREE.GreaterDepth, depthWrite: false })); ghost.renderOrder = 1; ghost.visible = b.u === 'me' || !b.bot;
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.08, 1.24, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: l.color, transparent: true, opacity: 0.85, depthWrite: false }));
    root.add(...snow, rig.root, tag); this.scene.add(root, ghost, ring);
    const n: Skin = { key, root, snow, ghost, ring, rig, tag, face: null, arms: null, bar: null, barBg: null, q: s?.q ?? new THREE.Quaternion(), x: b.x, z: b.z, r: s?.r ?? b.r, man: s?.man ?? 0, fall: s?.fall ?? 0, swing: 0, track: 0, hurt: 0, dir: b.dir };
    this.skins.set(b.u, n); return n;
  }
  /** Somebody changed My Character. */
  dress() { for (const [u, s] of this.skins) if (u) s.key = ''; }

  private face(s: Skin, color: string) {
    if (s.face) return;
    const g = snowmanFace(1, color); g.add(cyl(1.02, 1.02, 0.12, color, 0, 0.78, 0, 24), cyl(0.74, 0.74, 0.6, color, 0, 1.08, 0, 24), cyl(0.76, 0.76, 0.16, '#ffffff', 0, 0.92, 0, 24));
    s.face = new THREE.Mesh(merged(g)!, paint);
    const a = new THREE.Group(); for (const k of [-1, 1]) { const arm = cyl(0.07, 0.11, 1.5, '#7a4e2c', k * 1.2, 0.35, 0.1, 7); arm.rotation.z = -k * 0.95; a.add(arm, sphere(0.27, color, k * 1.85, 0.8, 0.1), sphere(0.12, color, k * 1.68, 1, 0.12)); }
    s.arms = new THREE.Mesh(merged(a)!, paint);
    s.barBg = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.16), new THREE.MeshBasicMaterial({ color: '#1d2740', depthTest: false, transparent: true, opacity: 0.8 })); s.bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.11), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }));
    s.barBg.renderOrder = 11; s.bar.renderOrder = 12;
    for (const m of [s.face, s.arms]) { m.castShadow = true; m.renderOrder = 2; } s.root.add(s.face, s.arms, s.bar, s.barBg);
  }

  private drawBall(b: Ball, sim: Sim, dt: number, meU: string) {
    const s = this.skin(b), l = this.looks(b), fight = sim.phase !== 'roll';
    s.r += (b.r - s.r) * Math.min(1, dt * (b.r < s.r ? 5 : 9)); s.hurt = Math.max(0, s.hurt - dt);
    const dx = b.x - s.x, dz = b.z - s.z, go = Math.hypot(dx, dz), v = Math.hypot(b.vx, b.vz); s.x = b.x; s.z = b.z;
    s.man += ((fight ? 1 : 0) - s.man) * Math.min(1, dt * 1.6); if (!fight) s.man = 0; else if (s.man > 0.985) s.man = 1;
    let turn = (b.dir - s.dir) % 6.2832; if (turn > Math.PI) turn -= 6.2832; if (turn < -Math.PI) turn += 6.2832; s.dir += turn * Math.min(1, dt * 12);
    const m = s.man, R = THREE.MathUtils.lerp(s.r, manSize(b.r), m);
    if (!fight && go > 0.0001 && go < 8) { this.q.setFromAxisAngle(this.v.set(dz / go, 0, -dx / go), go / Math.max(0.2, s.r)); s.q.premultiply(this.q); }
    if (fight) { this.q.setFromAxisAngle(UP, s.dir); s.q.slerp(this.q, Math.min(1, dt * (m === 1 ? 60 : 4))); }
    // knocked out: the snowman tumbles into a heap
    s.fall = b.out && fight ? Math.min(1, s.fall + dt * 2.2) : 0;
    const up = 1 - s.fall * 0.86, hop = fight && !b.out ? Math.abs(Math.sin(this.t * 9 + s.rig.phase)) * Math.min(1, v / 8) * R * 0.12 : 0, win = sim.phase === 'over' && sim.rank[0] === b.u ? Math.abs(Math.sin(this.t * 6)) * R * 0.5 : 0;
    s.root.position.set(b.x, hop + win, b.z);
    const lean = fight ? s.hurt * 0.5 : 0; s.root.rotation.set(-Math.cos(s.dir) * lean, 0, Math.sin(s.dir) * lean);
    s.snow.forEach((o, i) => {
      const M = MAN[i], y = i ? THREE.MathUtils.lerp(R, M.y * R * up, m) : THREE.MathUtils.lerp(R, M.y * R * up, m), r = i ? R * M.r * m : R * THREE.MathUtils.lerp(1, M.r, m);
      o.visible = i === 0 || m > 0.05; o.position.set(s.fall * Math.sin(i * 2.2) * R * i * 0.5, y, s.fall * Math.cos(i * 2.2) * R * i * 0.5); o.scale.set(r, r * (1 - s.fall * 0.45), r); o.quaternion.copy(s.q);
    });
    if (m > 0.4) {
      this.face(s, l.color); const h = s.snow[2], f = Math.min(1, (m - 0.4) / 0.4);
      s.face!.visible = s.arms!.visible = true; s.face!.position.copy(h.position); s.face!.scale.setScalar(R * MAN[2].r * f); s.face!.rotation.set(s.fall * 0.7, s.dir, 0);
      s.swing = Math.max(0, s.swing - dt * 3.2); s.arms!.position.copy(s.snow[1].position); s.arms!.scale.setScalar(R * MAN[1].r * f); s.arms!.rotation.set(-Math.sin(s.swing * Math.PI) * 1.5, s.dir, Math.sin(this.t * 3 + s.rig.phase) * 0.06, 'YXZ');
    } else if (s.face) s.face.visible = s.arms!.visible = false;
    // the person on top
    const P = fight ? 0.9 + R * 0.24 : 0.85 + s.r * 0.3, rig = s.rig, top = fight ? s.snow[2].position.y + R * MAN[2].r * THREE.MathUtils.lerp(1, 2.4, m) * up : s.r * 1.97;
    rig.root.scale.setScalar(P); rig.root.position.set(0, top, 0); rig.root.rotation.y = fight ? s.dir : s.dir; rig.root.visible = !(b.out && fight);
    animate(rig, this.t * (fight ? 1 : 1.35), fight ? 0 : Math.min(8, v * 1.1));
    const wave = fight ? 1 : 0.5 + Math.min(0.5, v * 0.05);
    for (const i of [0, 1] as const) { const k = i ? -1 : 1; rig.arm[i].rotation.set(win ? Math.sin(this.t * 14) * 0.2 : Math.sin(this.t * 9 + i * 3) * 0.25, 0, -k * -1 * (win ? 2.7 : 1.15 * wave + Math.sin(this.t * 7 + i) * 0.18)); rig.elbow[i].rotation.x = -0.15; }
    s.tag.position.set(0, top + P * 1.75, 0); const T = Math.max(1.3, this.dist * 0.085); s.tag.scale.set(1.6 * T, 0.35 * T, 1); s.tag.visible = b.u !== meU || fight;
    // rings on the ground show whose it is; it blinks while nobody can roll over you
    s.ring.visible = !(b.out && fight); s.ring.position.set(b.x, fight ? 0.22 : 0.06, b.z); s.ring.scale.setScalar(R); (s.ring.material as THREE.MeshBasicMaterial).opacity = b.shield > 0 ? 0.4 + Math.sin(this.t * 16) * 0.4 : 0.8;
    s.root.visible = !(b.shield > 0 && !fight && Math.sin(this.t * 26) > 0.75);
    s.ghost.position.set(b.x, s.r, b.z).addScaledVector(this.v.copy(this.camera.position).sub(s.ghost.position).normalize(), s.r * 0.9); s.ghost.scale.setScalar(s.r * 0.97); s.ghost.visible = !fight && (b.u === meU || !b.bot) && this.hidden(b, sim);
    if (s.bar && s.barBg) {
      const show = fight && !b.out && sim.phase === 'fight', f = Math.max(0, Math.min(1, b.hp / b.max)), W = this.dist * 0.085; s.bar.visible = s.barBg.visible = show;
      for (const o of [s.bar, s.barBg]) { o.quaternion.copy(s.root.quaternion).invert().multiply(this.camera.quaternion); o.position.set(0, top + P * 1.55 - W * 0.1, 0); }
      s.barBg.scale.set(W, W, 1); s.bar.scale.set(W * 0.96 * f + 0.001, W, 1); s.bar.position.add(this.v.set(-(1 - f) * W * 0.48, 0, 0).applyQuaternion(this.camera.quaternion));
    }
    // a groove in the snow behind you
    if (!fight && (s.track += go) > Math.max(0.35, s.r * 0.35)) { s.track = 0; const i = this.trackAt++ % TRACKS; this.o.position.set(b.x, 0.05 + (i % 50) * 0.0003, b.z); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(s.r * 0.62); this.o.updateMatrix(); this.tracks.setMatrixAt(i, this.o.matrix); this.tracks.instanceMatrix.needsUpdate = true; }
    if (v > 3 && !b.out && Math.random() < dt * (b.dash > 0 ? 60 : 9)) this.puff(b.x - (b.vx / v) * R * 0.7, 0.2, b.z - (b.vz / v) * R * 0.7, '#ffffff', 1, 1.5 + R, 0.18 + R * 0.09, 0.6);
  }

  /** Is something tall standing between the camera and this snowball? */
  private hidden(b: Ball, sim: Sim) {
    for (const it of sim.items) {
      if (it.o || KINDS[it.k].need < 1.6 || it.path) continue;
      const w = this.slot[it.i].wide, dz = it.z - b.z; if (dz > 0 && dz < w + b.r && Math.abs(it.x - b.x) < w * 0.6 + b.r * 0.7) return true;
    }
    return false;
  }

  // ---------- things ----------
  /** Puts item `i` where `this.o` is. */
  private put(i: number) { this.o.updateMatrix(); this.o.matrix.toArray(this.mats, i * 16); if (this.o.scale.x === 0) this.mats[i * 16 + 15] = 0; }
  /** Hands the graphics card only the things you can see. */
  private fill() {
    const far = this.dist > 34; // people that small don't need faces
    if (far !== this.isFar) { this.isFar = far; for (let i = 0; i < PEOPLE; i++) this.meshes[KIND.person0 + i][0].geometry = far ? this.far[i] : this.geos[KIND.person0 + i][0]; }
    this.view.setFromProjectionMatrix(this.vm.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse));
    for (const l of this.meshes) for (const m of l) m.count = 0;
    const A = this.mats, tiny = this.dist * 0.0035;
    for (let i = 0; i < this.slot.length; i++) {
      const a = i * 16, s = this.slot[i]; if (!A[a + 15] || s.size < tiny) continue;
      this.around1.center.set(A[a + 12], A[a + 13] + s.wide * 0.4, A[a + 14]); this.around1.radius = s.wide;
      if (!this.view.intersectsSphere(this.around1)) continue;
      const to = s.m.instanceMatrix.array as Float32Array, at = s.m.count++ * 16; for (let n = 0; n < 16; n++) to[at + n] = A[a + n];
    }
    for (const l of this.meshes) for (const m of l) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true; } }
  }
  private things(sim: Sim) {
    for (const i of this.moving) if (!sim.items[i].o) { // cars and people going for a walk
      const it = sim.items[i]; place(it, sim.T, this.spot);
      const walk = it.path!.kind === 'walk', near = walk && sim.me && Math.hypot(sim.me.x - this.spot.x, sim.me.z - this.spot.z) < 5 + sim.me.r * 2;
      this.o.position.set(this.spot.x, walk ? Math.abs(Math.sin(this.t * (near ? 16 : 8) + i)) * (near ? 0.35 : 0.1) : 0, this.spot.z); this.o.rotation.set(0, this.spot.rot, walk ? Math.sin(this.t * 8 + i) * 0.07 : 0); this.o.scale.setScalar(1); this.put(i);
    }
    for (let i = 0; i < sim.items.length; i++) {
      const o = sim.items[i].o; if (o === this.seen[i]) continue;
      const was = this.seen[i]; this.seen[i] = o;
      if (o === '#' || !o) { this.stuck.delete(i); this.o.scale.setScalar(0); this.put(i); continue; }
      const b = sim.balls.get(o), k = this.skins.get(o); if (!b || !k) { this.seen[i] = was; continue; }
      const it = sim.items[i], d = V(); place(it, sim.T, this.spot);
      d.set(this.spot.x - b.x, -b.r * 0.55, this.spot.z - b.z);
      const q = new THREE.Quaternion().setFromAxisAngle(UP, this.spot.rot);
      if (was || d.length() > b.r + 9) { d.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5); q.setFromUnitVectors(UP, d.clone().normalize()); } // stolen: it lands anywhere
      d.normalize();
      // stands up out of the snow a bit, but stays turned the way it was
      const out = new THREE.Quaternion().setFromUnitVectors(V().set(0, 1, 0).applyQuaternion(q), d); q.slerp(out.multiply(q), 0.65);
      const inv = k.q.clone().invert(); this.stuck.set(i, { u: o, d: d.applyQuaternion(inv), q: inv.multiply(q), far: b.r * 0.86, part: i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2, at: this.t });
    }
    for (const [i, a] of this.stuck) {
      const k = this.skins.get(a.u), b = sim.balls.get(a.u), s = this.slot[i]; if (!k || !b) continue;
      const m = k.man, R = k.r; let size = 1, x = 0, y = R, z = 0;
      a.far = Math.max(a.far, R * 0.86); if (a.far > R * 1.02) a.far = R * 0.95;
      this.v.copy(a.d).applyQuaternion(k.q); let far = a.far;
      if (s.size < R * 0.085) size = 0; // too small to see any more: snowed in
      if (m > 0) {
        const M = k.snow[a.part], S = manSize(b.r); far = THREE.MathUtils.lerp(far, M.scale.x * 0.9, m); size *= THREE.MathUtils.lerp(1, Math.min(1.1, S / b.r, (M.scale.x * (a.part === 2 ? 0.3 : 0.42)) / s.size), m);
        x = M.position.x * m; y = THREE.MathUtils.lerp(R, M.position.y, m); z = M.position.z * m;
        if (a.part === 2) { this.v.applyQuaternion(this.q.setFromAxisAngle(UP, -k.dir)); if (this.v.z > 0.1) this.v.z *= -1; this.v.applyQuaternion(this.q.setFromAxisAngle(UP, k.dir)); } // keep the face clear
      }
      const pop = Math.min(1, (this.t - a.at) * 5); size *= 1 + Math.sin(pop * Math.PI) * 0.35; if (!k.root.visible) size = 0;
      this.o.position.set(b.x + x + this.v.x * far, k.root.position.y + y + this.v.y * far, b.z + z + this.v.z * far); this.o.quaternion.multiplyQuaternions(k.q, a.q); this.o.scale.setScalar(size); this.put(i);
    }
  }

  private thrown(sim: Sim) {
    const here = new Set<string>();
    for (const s of sim.shots) {
      here.add(s.id); let m = this.shots.get(s.id);
      if (!m) { const g = s.k >= 0 ? this.geos[s.k][Math.max(0, s.item) % this.geos[s.k].length] : this.shotGeo; m = new THREE.Mesh(g, paint); m.castShadow = true; m.scale.setScalar(s.k >= 0 ? this.shotSize(s) : 0.7); this.scene.add(m); this.shots.set(s.id, m); const k = this.skins.get(s.u); if (k) k.swing = 1; }
      m.position.set(s.x, Sim.height(s), s.z); m.rotation.set(s.t * 7, s.t * 4, 0);
    }
    for (const [id, m] of this.shots) if (!here.has(id)) { this.scene.remove(m); this.shots.delete(id); }
  }
  private shotSize = (s: Shot) => { const v = Math.cbrt(KINDS[s.k].vol); return v < 0.8 ? 1.9 : v < 1.6 ? 1.15 : 0.8; };

  // ---------- little bits ----------
  puff(x: number, y: number, z: number, color: string, n: number, speed = 4, size = 0.3, life = 0.8, g = 9) {
    for (let i = 0; i < n; i++) {
      const k = this.bitAt++ % BITS, a = Math.random() * 6.283, v = speed * (0.3 + Math.random() * 0.7);
      Object.assign(this.bit[k], { x, y, z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: speed * (0.4 + Math.random() * 0.9), life, max: life, size: size * (0.6 + Math.random() * 0.8), g }); this.bits.setColorAt(k, this.c.set(color));
    }
    this.bits.instanceColor!.needsUpdate = true;
  }
  party(x: number, y: number, z: number, n = 14) { for (const c of ['#ffd23f', '#ff6b9d', '#4fc3f7', '#7ddc6a', '#b388ff']) this.puff(x, y, z, c, n, 12, 0.5, 1.6); }
  bump(n: number) { this.shake = Math.max(this.shake, n); }
  ouch(u: string) { const s = this.skins.get(u); if (s) s.hurt = 0.35; }
  screen(x: number, y: number, z: number) { const v = this.w.set(x, y, z).project(this.camera); return v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1 ? null : { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight }; }

  // ---------- every frame ----------
  draw(sim: Sim, dt: number, title: boolean) {
    this.t += dt; const key = `${sim.base}.${sim.n}`;
    if (key !== this.town) { this.town = key; this.build(sim); }
    const fight = sim.phase !== 'roll', me = sim.me, meU = me?.u ?? '';
    this.ring.visible = fight;
    for (const [u, s] of this.skins) if (!sim.balls.has(u)) { this.scene.remove(s.root, s.ghost, s.ring); this.skins.delete(u); }
    for (const b of sim.balls.values()) this.drawBall(b, sim, dt, meU);
    this.things(sim); this.thrown(sim);

    // the camera: behind and above, farther away the bigger you are
    const star = title ? null : me && !me.out ? me : null; let want = 30, pitch = 0.9; const at = this.v.set(0, 0, 0);
    if (sim.phase === 'over' && sim.rank[0] && sim.balls.has(sim.rank[0])) { const w = sim.balls.get(sim.rank[0])!; at.set(w.x, manSize(w.r) * 1.9, w.z); want = 20 + manSize(w.r) * 4; pitch = 0.36; }
    else if (fight) { if (star) { const f = this.camera.aspect < 1 ? 0.72 : 0.42; at.set(star.x * f, 4, star.z * f + 2); } else at.set(0, 3, 2); want = this.camera.aspect < 1 ? 74 : 66; pitch = 0.82; if (sim.intro > 1.5) { want = 56; pitch = 0.55; } }
    else if (star) { const r = this.skins.get(star.u)?.r ?? star.r; at.set(star.x + star.vx * 0.22, r, star.z + star.vz * 0.22); want = 9.5 + r * 5.6; pitch = 0.9; }
    else { at.set(0, 5, 0); want = 74; pitch = 0.5; }
    this.around = title && !fight ? this.around + dt * 0.05 : this.around * Math.max(0, 1 - dt * 3); if (!title && Math.abs(this.around) < 0.01) this.around = 0;
    const k = this.snap ? 1 : 1 - Math.exp(-dt * (star && !fight ? 7 : 2.5)); this.look.lerp(at, k); this.dist += (want * this.zoom - this.dist) * (this.snap ? 1 : 1 - Math.exp(-dt * 2.2));
    const cam = this.camera, p0 = cam.userData.pitch as number | undefined, P = p0 === undefined || this.snap ? pitch : p0 + (pitch - p0) * (1 - Math.exp(-dt * 2.2)); cam.userData.pitch = P; this.snap = false;
    this.shake = Math.max(0, this.shake - dt * 2.4); const j = this.shake ** 2 * this.dist * 0.03;
    cam.position.set(this.look.x + Math.sin(this.around) * Math.cos(P) * this.dist + (Math.random() - 0.5) * j, this.look.y + Math.sin(P) * this.dist + (Math.random() - 0.5) * j, this.look.z + Math.cos(this.around) * Math.cos(P) * this.dist); cam.lookAt(this.look);
    cam.near = Math.max(0.5, this.dist * 0.08); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const f = this.scene.fog as THREE.Fog; f.near = this.dist * 1.6 + 15; f.far = this.dist * 3 + 130;
    const S = this.dist * 0.95 + 4, sc = this.sun.shadow.camera; sc.left = sc.bottom = -S; sc.right = sc.top = S; sc.near = 1; sc.far = S * 5 + 60; sc.updateProjectionMatrix();
    const step = (S * 2) / this.sun.shadow.mapSize.x * 4, sx = Math.round(this.look.x / step) * step, sz = Math.round((this.look.z - this.dist * 0.12) / step) * step;
    this.sun.target.position.set(sx, 0, sz); this.sun.position.set(sx + S * 0.9, S * 1.9 + 10, sz + S * 0.7);

    // bits and snowflakes
    for (let i = 0; i < BITS; i++) { const b = this.bit[i]; if (b.life <= -1) continue; b.life -= dt; if (b.life <= 0) { b.life = -1; this.o.scale.setScalar(0); } else { b.vy -= b.g * dt; b.x += b.vx * dt; b.y = Math.max(0.05, b.y + b.vy * dt); b.z += b.vz * dt; this.o.position.set(b.x, b.y, b.z); this.o.rotation.set(0, 0, 0); this.o.scale.setScalar(b.size * Math.min(1, (b.life / b.max) * 1.6)); } this.o.updateMatrix(); this.bits.setMatrixAt(i, this.o.matrix); }
    this.bits.instanceMatrix.needsUpdate = true;
    const D = this.dist * 1.7, H = this.dist * 1.1, fp = this.flakes.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < FLAKES; i++) {
      const a = i * 7.13, wrap = (n: number) => ((n % 1) + 1) % 1;
      fp.setXYZ(i, this.look.x + (wrap(a * 0.37 + this.t * 0.02 - this.look.x / D) - 0.5) * D, wrap(a * 0.71 - this.t * (0.09 + (i % 7) * 0.012)) * H, this.look.z + (wrap(a * 0.53 - this.look.z / D) - 0.5) * D);
    }
    fp.needsUpdate = true; this.fill();
    this.renderer.render(this.scene, cam);
  }
  get calls() { return this.renderer.info.render; }

  dispose() {
    for (const l of this.meshes) for (const m of l) m.dispose();
    for (const l of this.geos) for (const g of l) g.dispose();
    for (const g of this.far) g.dispose();
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Points) { o.geometry.dispose(); if (o.material !== paint) (o.material as THREE.Material).dispose(); } });
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}
