// Big Little Life's picture: the island and its seasons, day and night, buildings that open up when you look inside,
// the people, the pet, you (the little star) and all the silly things that happen after a choice.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';
import type { Character } from '../../hub/character';
import { CHIBI_HEAD as CH, animate, bakeRig, buildPerson, chibify, nameTag, toon, type Rig } from '../zombie-invasion/models';
import { buildHouse, critter, extraThing, glass, glow, heightOf, item, lampMat, muralTexture, ride, Shapes, type Critter, type HouseLook } from './props';
import { BUILDINGS, ITEMS, POND, SPOTS, TREES, WATER, groundAt, inside, kindAt, landAt } from './world';

export type Pose = 'none' | 'cheer' | 'dash' | 'spin' | 'sit' | 'think' | 'sleep' | 'boom' | 'flop' | 'splash' | 'dance' | 'float' | 'build' | 'plant' | 'grow' | 'fireworks' | 'ufo' | 'wave';
export interface Actor {
  id: string; name: string; look: Character; scale: number; x: number; y: number; z: number; yaw: number; speed: number;
  crawl?: boolean; ride?: string; tag?: string; air?: number; pose: Pose; poseT: number; swim?: boolean;
}
interface Body { g: THREE.Group; rig: Rig; key: string; tag: THREE.Sprite | null; tagText: string; ride: ReturnType<typeof ride> | null; rideKey: string; balloons: THREE.Group | null; scale: number }
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

const GRASS: Record<Season, [string, string]> = { spring: ['#93d56e', '#a8e07c'], summer: ['#76c353', '#8bd05f'], autumn: ['#c3b04f', '#d1bb5c'], winter: ['#e9f1f7', '#f8fbff'] };
const LEAF: Record<Season, string[]> = { spring: ['#ffb3cf', '#ffd0e2', '#8fd46a', '#a6e080'], summer: ['#4fae48', '#62bd55', '#74c963', '#48a045'], autumn: ['#e8862e', '#d9532c', '#f0b636', '#c76a2a'], winter: ['#f2f7fb', '#e2ecf4', '#ffffff', '#d8e4ee'] };
const PINE: Record<Season, string> = { spring: '#3f9a58', summer: '#33884c', autumn: '#3d7f4b', winter: '#b9d4cf' };
const GN = 1024, GS = 180;

function noOutline(root: THREE.Object3D) { root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m)) m.userData.outlineParameters = { visible: false }; }); }

const emojiTex = new Map<string, THREE.Texture>();
function emojiTexture(e: string) {
  let t = emojiTex.get(e);
  if (!t) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 96;
    const c = cv.getContext('2d')!; c.font = '70px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e, 48, 53);
    t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; emojiTex.set(e, t);
  }
  return t;
}
export const splitEmoji = (s: string) => s.match(/\p{Extended_Pictographic}\uFE0F?/gu) ?? [];

interface Bit { s: THREE.Sprite; vx: number; vy: number; vz: number; t: number; max: number; g: number; size: number }
interface Marker { g: THREE.Group; beam: THREE.Mesh; icon: THREE.Sprite }

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.15, 520);
  /** Where the camera looks, how it's turned, and how far away it is. */
  focus = new THREE.Vector3(-26, 1, -8); yaw = 0; pitch = 0.62; dist = 12; private shake = 0;
  map = document.createElement('canvas');
  time = 0;
  private outline: OutlineEffect | null;
  private sun: THREE.DirectionalLight; private hemi: THREE.HemisphereLight;
  private sky: THREE.ShaderMaterial; private sea: THREE.ShaderMaterial; private stars: THREE.Points; private clouds: THREE.InstancedMesh; private moon: THREE.Mesh;
  private kinds = new Uint8Array(GN * GN); private groundCv = document.createElement('canvas'); private groundTex: THREE.CanvasTexture;
  private leaves: THREE.InstancedMesh; private pines: THREE.InstancedMesh; private tufts: THREE.InstancedMesh; private flowers: THREE.InstancedMesh;
  private houses: { low: THREE.Group; up: THREE.Group; open: number }[] = [];
  private homeKey = '';
  private bodies = new Map<string, Body>();
  private bits: Bit[] = []; private pool: THREE.Sprite[] = [];
  private crowns: { x: number; y: number; z: number; r: number; k: number; mesh: THREE.InstancedMesh; from: number; base: THREE.Matrix4[] }[] = [];
  private markers = new Map<string, Marker>(); private funIcons = new Map<string, THREE.Sprite>();
  private pets = new Map<string, Critter & { key: string }>();
  private ducks: { c: Critter; a: number; r: number; sp: number }[] = []; private cow!: Critter; private cowHat = false;
  private hens: { c: Critter; x: number; z: number; a: number; t: number }[] = [];
  private extras = new Map<string, { g: THREE.Object3D; key: string }>();
  private water: THREE.Mesh[] = []; private pondMat: THREE.MeshBasicMaterial; private fountainMat: THREE.MeshBasicMaterial; private flames: THREE.Mesh[] = [];
  star = new THREE.Group(); private starLight: THREE.PointLight; private halo: THREE.Sprite; private flat = new THREE.Vector3(); private m1 = new THREE.Matrix4();
  private fall: THREE.Points; private fallMat: THREE.PointsMaterial;
  private ufo: THREE.Group; balls: { m: THREE.Mesh; x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number }[] = [];
  private season: Season = 'spring'; private night = 0; nightWant = 0; private w = 0; private h = 0;
  private c1 = new THREE.Color(); private c2 = new THREE.Color();

  constructor(private canvas: HTMLCanvasElement, private phone: boolean) {
    const R = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !phone, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(phone ? 1.4 : 2, devicePixelRatio));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    this.outline = phone ? null : new OutlineEffect(R, { defaultThickness: 0.0022, defaultColor: [0.12, 0.09, 0.12] });
    const S = this.scene;
    S.fog = new THREE.Fog('#cfeaf7', 70, 240);
    this.hemi = new THREE.HemisphereLight('#eaf6ff', '#c9b48c', 1.3); S.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 1.95); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
    const sc = this.sun.shadow.camera; sc.left = sc.bottom = -30; sc.right = sc.top = 30; sc.near = 1; sc.far = 120; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    S.add(this.sun, this.sun.target);

    // sky
    this.sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color('#5ab4ee') }, low: { value: new THREE.Color('#d8f0fb') } }, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 p; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(-.02,.55,p.y)),1.); \n#include <colorspace_fragment>\n }' });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), this.sky); dome.name = 'dome'; S.add(dome);
    const sp: number[] = []; for (let i = 0; i < 900; i++) { const a = Math.random() * 6.283, y = Math.random() ** 0.8; sp.push(Math.cos(a) * Math.sqrt(1 - y * y * 0.98) * 380, y * 380 + 8, Math.sin(a) * Math.sqrt(1 - y * y * 0.98) * 380); }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); S.add(this.stars);
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff6d6', transparent: true, opacity: 0, fog: false, depthWrite: false })); this.moon.position.set(-90, 190, -290); S.add(this.moon);
    const cg = new THREE.SphereGeometry(1, 10, 8); this.clouds = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, transparent: true, opacity: 0.92 }), 70);
    { const m = new THREE.Matrix4(); for (let i = 0; i < 70; i++) { const c = Math.floor(i / 5), a = c * 0.45 * 2.1, r = 190 + (c % 4) * 30, k = i % 5; m.makeScale(13 - k * 1.4, 6 - Math.abs(k - 1), 9).setPosition(Math.cos(a) * r + (k - 2) * 11, 74 + (c % 5) * 11 + (k % 2) * 3, Math.sin(a) * r); this.clouds.setMatrixAt(i, m); } this.clouds.frustumCulled = false; S.add(this.clouds); }

    // ground
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) this.kinds[j * GN + i] = kindAt((i / GN - 0.5) * GS + (Math.sin(j * 0.06) + Math.sin(j * 0.023 + i * 0.01)) * 0.14, (j / GN - 0.5) * GS + (Math.sin(i * 0.055) + Math.sin(i * 0.027 + j * 0.01)) * 0.14);
    this.groundCv.width = this.groundCv.height = GN; this.map.width = this.map.height = 256;
    this.groundTex = new THREE.CanvasTexture(this.groundCv); this.groundTex.colorSpace = THREE.SRGBColorSpace; this.groundTex.anisotropy = 8;
    const SEG = 150, gg = new THREE.PlaneGeometry(200, 200, SEG, SEG).rotateX(-Math.PI / 2), gp = gg.getAttribute('position'), uv = gg.getAttribute('uv');
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), z = gp.getZ(i); gp.setY(i, landAt(x, z)); uv.setXY(i, x / GS + 0.5, 0.5 - z / GS); }
    gg.computeVertexNormals();
    const ground = new THREE.Mesh(gg, toon({ map: this.groundTex })); ground.receiveShadow = true; ground.name = 'ground'; S.add(ground); noOutline(ground);

    // sea and pond
    const wg = new THREE.PlaneGeometry(760, 760, 220, 220).rotateX(-Math.PI / 2), wp = wg.getAttribute('position'), dep = new Float32Array(wp.count);
    for (let i = 0; i < wp.count; i++) { let x = wp.getX(i), z = wp.getZ(i); const k = (v: number) => Math.sign(v) * (Math.abs(v) / 380) ** 1.7 * 380; x = k(x); z = k(z); wp.setX(i, x); wp.setZ(i, z); dep[i] = Math.hypot(x, z) > 110 ? 4 : WATER - landAt(x, z); }
    wg.setAttribute('dep', new THREE.BufferAttribute(dep, 1));
    this.sea = new THREE.ShaderMaterial({ transparent: true, uniforms: { t: { value: 0 }, near: { value: new THREE.Color('#6fd6e6') }, far: { value: new THREE.Color('#2f93cf') }, haze: { value: new THREE.Color('#cfeaf7') }, lit: { value: 1 } },
      vertexShader: 'attribute float dep; varying float d; varying vec3 w; varying float f; void main(){ d = dep; w = position; vec4 m = modelViewMatrix * vec4(position,1.); f = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `uniform float t; uniform vec3 near; uniform vec3 far; uniform vec3 haze; uniform float lit; varying float d; varying vec3 w; varying float f;
        void main(){ float n = sin(w.x*.35 + t*.7 + sin(w.z*.2)*2.) * sin(w.z*.42 - t*.5 + sin(w.x*.17)*2.);
          vec3 c = mix(near, far, smoothstep(.2, 3., d)); c += step(.82, n) * .09;
          float edge = d + sin(t*.9 + w.x*.3 + w.z*.25)*.09; float foam = step(edge, .16) + step(abs(edge - .42 - sin(t*.6)*.12), .035)*.8;
          c = mix(c, vec3(1.), clamp(foam, 0., 1.)); c *= lit; c = mix(c, haze, smoothstep(90., 330., f)); gl_FragColor = vec4(c, mix(.72, 1., smoothstep(.1, 2., d)));
          #include <colorspace_fragment>
        }` });
    const sea = new THREE.Mesh(wg, this.sea); sea.position.y = WATER; S.add(sea);
    this.pondMat = new THREE.MeshBasicMaterial({ color: '#7fd4ec', transparent: true, opacity: 0.75 });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r - 0.7, 40).rotateX(-Math.PI / 2), this.pondMat); pond.position.set(POND.x, WATER + 0.02, POND.z); S.add(pond);
    { const s = new Shapes(); for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.4, r = POND.r * (0.45 + (i % 3) * 0.13); s.cyl(0.55, 0.55, 0.04, '#5cb85a', POND.x + Math.cos(a) * r, WATER + 0.06, POND.z + Math.sin(a) * r, 12); if (i % 2) s.ball(0.2, '#ff9ac0', POND.x + Math.cos(a) * r, WATER + 0.18, POND.z + Math.sin(a) * r); } for (let i = 0; i < 26; i++) { const a = i * 2.4, r = POND.r * 0.86; s.cyl(0.03, 0.04, 1.1, '#5a9a4a', POND.x + Math.cos(a) * r, 0, POND.z + Math.sin(a) * r, 5).cyl(0.08, 0.08, 0.3, '#8a5a3a', POND.x + Math.cos(a) * r, 0.6, POND.z + Math.sin(a) * r, 7); }
      // pier, stage, rocket pad, hill bench stones, fences
      for (let x = -89; x < -72; x += 0.7) s.box(0.6, 0.12, 2.8, Math.round(x * 10) % 3 ? '#c08a55' : '#b37d48', x, 0.06, 24.2); for (let x = -89; x < -76; x += 3) for (const z of [22.9, 25.5]) s.cyl(0.12, 0.14, 4, '#8a5a3a', x, -1.3, z, 8);
      s.box(17, 0.34, 6.4, '#a8693c', 0, 0.05, 61.4).box(17.4, 0.5, 0.2, '#7a4a2b', 0, 0.1, 58.2); for (const x of [-8, 8]) s.cyl(0.18, 0.18, 6, '#4a525c', x, 3, 64, 8); s.box(17, 0.4, 0.4, '#4a525c', 0, 6, 64).box(15.6, 5.4, 0.1, '#7a3a8a', 0, 3, 64.2); for (let k = 0; k < 7; k++) s.lamp(0.22, -6.6 + k * 2.2, 5.6, 63.7);
      s.cyl(8.4, 8.6, 0.14, '#b9c0c9', 69, 0.03, 0, 40).ring(6.4, 0.14, '#f0c43a', 69, 0.05, 0, Math.PI / 2).cyl(2.4, 2.6, 0.4, '#8a93a0', 70, 0.2, -1.6, 24);
      const fence = (x1: number, z1: number, x2: number, z2: number, c = '#ffffff') => { const l = Math.hypot(x2 - x1, z2 - z1), n = Math.round(l / 1.3), a = Math.atan2(z2 - z1, x2 - x1); for (let k = 0; k <= n; k++) s.box(0.12, 0.8, 0.12, c, x1 + (x2 - x1) * k / n, 0.4, z1 + (z2 - z1) * k / n); for (const y of [0.35, 0.65]) s.box(l, 0.08, 0.06, c, (x1 + x2) / 2, y, (z1 + z2) / 2, 0, -a); };
      fence(46.6, -48, 60, -48, '#c08a55'); fence(60, -48, 60, -28.6, '#c08a55'); fence(-42.4, -2.8, -28.4, -2.8); fence(-42.4, -2.8, -42.4, -19); fence(-23.6, -2.8, -17, -2.8);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 9; c++) if (r % 2 === 0) { const x = 48.2 + c * 1.2, z = -39.6 + r * 1.9; s.ball(0.22, ['#f08a2a', '#6cc058', '#e0605a'][r / 2 % 3], x, 0.18, z).cone(0.12, 0.3, '#4aa83a', x, 0.45, z, 6); }
      const line = (x: number, z: number, w: number, d: number) => s.box(w, 0.02, d, '#ffffff', x, 0.03, z); line(31, 4.6, 21, 0.14); line(31, 16.4, 21, 0.14); line(20.6, 10.5, 0.14, 11.8); line(41.4, 10.5, 0.14, 11.8); line(31, 10.5, 0.14, 11.8); s.ring(2, 0.07, '#ffffff', 31, 0, 10.5, Math.PI / 2);
      const g = s.done(); S.add(g); }

    // trees, grass and flowers
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.26, 1.6, 8).translate(0, 0.8, 0), toon({ color: '#8a5f3f' }), TREES.length);
    const round = TREES.filter((t) => !t.pine), pine = TREES.filter((t) => t.pine), LB = 4;
    this.leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), toon({ color: '#ffffff' }), round.length * LB);
    this.pines = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1.5, 9), toon({ color: '#ffffff' }), pine.length * 3);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sv = new THREE.Vector3();
    TREES.forEach((t, i) => { m.compose(v.set(t.x, groundAt(t.x, t.z) - 0.1, t.z), q.identity(), sv.setScalar(t.s)); trunk.setMatrixAt(i, m); });
    round.forEach((t, i) => { const y = groundAt(t.x, t.z); [[0, 2.5, 0, 1.25], [0.75, 2, 0.3, 0.9], [-0.7, 2.1, 0.25, 0.92], [0.05, 2, -0.7, 0.95]].forEach(([a, b, c, r], k) => { m.compose(v.set(t.x + a * t.s, y + b * t.s, t.z + c * t.s), q.identity(), sv.setScalar(r * t.s)); this.leaves.setMatrixAt(i * LB + k, m); }); });
    pine.forEach((t, i) => { const y = groundAt(t.x, t.z); for (let k = 0; k < 3; k++) { const r = (1.5 - k * 0.38) * t.s; m.compose(v.set(t.x, y + (1.7 + k * 1) * t.s, t.z), q.identity(), sv.set(r, t.s * 1.2, r)); this.pines.setMatrixAt(i * 3 + k, m); } });
    const crown = (mesh: THREE.InstancedMesh, n: number) => (t: (typeof TREES)[number], i: number) => this.crowns.push({ x: t.x, y: groundAt(t.x, t.z) + 2.2 * t.s, z: t.z, r: 1.7 * t.s, k: 1, mesh, from: i * n, base: Array.from({ length: n }, (_, k) => { const b = new THREE.Matrix4(); mesh.getMatrixAt(i * n + k, b); return b; }) });
    round.forEach(crown(this.leaves, LB)); pine.forEach(crown(this.pines, 3));
    for (const o of [trunk, this.leaves, this.pines]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; S.add(o); noOutline(o); }
    const blade = new THREE.BufferGeometry(); { const p: number[] = []; for (const [a, l] of [[0, 0.2], [2.1, 0.17], [4.2, 0.15]]) { const x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1; p.push(x - 0.045, 0, z, x + 0.045, 0, z, x * 2.1, l, z * 2.1); } blade.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); }
    const nT = phone ? 2200 : 5200, nF = phone ? 300 : 620;
    this.tufts = new THREE.InstancedMesh(blade, toon({ color: '#ffffff', side: THREE.DoubleSide }), nT);
    this.flowers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.1, 1), toon({ color: '#ffffff' }), nF);
    const spot = () => { for (let n = 0; n < 40; n++) { const x = (Math.random() - 0.5) * 156, z = (Math.random() - 0.5) * 146; if (kindAt(x, z) === 0 && inside(x, z, 0.4) < 0 && groundAt(x, z) > -0.1) return [x, z]; } return [0, -70]; };
    for (let i = 0; i < nT; i++) { const [x, z] = spot(); m.makeRotationY(Math.random() * 6).scale(sv.setScalar(0.8 + Math.random() * 0.9)).setPosition(x, groundAt(x, z), z); this.tufts.setMatrixAt(i, m); }
    const FC = ['#ffffff', '#ffd23f', '#ff8ab8', '#b48aff', '#ff6a5a'];
    for (let i = 0; i < nF; i++) { const [x, z] = spot(); m.makeScale(1, 0.8, 1).setPosition(x, groundAt(x, z) + 0.16, z); this.flowers.setMatrixAt(i, m); this.flowers.setColorAt(i, this.c1.set(FC[i % 5])); }
    for (const o of [this.tufts, this.flowers]) { o.frustumCulled = false; o.receiveShadow = true; S.add(o); noOutline(o); }

    // buildings and things, in a few chunks so far ones can be skipped
    BUILDINGS.forEach((_, i) => { const h = buildHouse(i); this.houses.push({ ...h, open: 0 }); S.add(h.low, h.up); });
    const chunks = new Map<string, Shapes>();
    for (const i of ITEMS) { const k = `${Math.floor((i.x + 90) / 45)},${Math.floor((i.z + 90) / 45)}`; let s = chunks.get(k); if (!s) chunks.set(k, (s = new Shapes())); item(s, i, i.k === 'mic' || i.k === 'speaker' ? 0 : groundAt(i.x, i.z)); }
    for (const s of chunks.values()) S.add(s.done());

    // moving bits: fountain water, campfire, ducks, hens, the cow, a ball or two
    this.fountainMat = new THREE.MeshBasicMaterial({ color: '#a8e4f8', transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    for (const [r0, r1, h, y] of [[0.1, 0.9, 0.9, 2.25], [1, 1.9, 1.15, 1.2]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 20, 1, true), this.fountainMat); w.position.y = y; S.add(w); this.water.push(w); }
    for (const [r, h, c] of [[0.38, 1.1, '#ff8a2a'], [0.24, 0.8, '#ffd23f']] as const) { const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9).translate(0, h / 2, 0), glow(c)); f.position.set(-32, 0.12, 61); S.add(f); this.flames.push(f); }
    for (let i = 0; i < 5; i++) { const c = critter('duck'); S.add(c.g); this.ducks.push({ c, a: i * 1.3, r: 2.6 + i * 0.9, sp: 0.14 + (i % 3) * 0.05 }); }
    for (let i = 0; i < 4; i++) { const c = critter('hen'); S.add(c.g); this.hens.push({ c, x: 52 + i, z: -44 + i * 1.7, a: i * 2, t: 0 }); }
    this.setCow(false);
    const ball = (x: number, z: number, r: number, c: string) => { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 64); g.fillStyle = c; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { g.beginPath(); g.arc(16 + i * 32 + j * 16, 16 + j * 32, 9, 0, 7); g.fill(); } const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), toon({ map: t })); b.castShadow = true; S.add(b); this.balls.push({ m: b, x, y: r, z, vx: 0, vy: 0, vz: 0, r }); };
    ball(31, 10.5, 0.28, '#23262e'); ball(-70, 7, 0.42, '#e0443c'); ball(-33.5, -6.6, 0.26, '#3c7be0');

    // you: a little star
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.11 : 0.24; if (i) st.lineTo(Math.cos(a) * r, Math.sin(a) * r); else st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -0.035), new THREE.MeshBasicMaterial({ color: '#ffe066' }));
    const eye = new THREE.MeshBasicMaterial({ color: '#4a3010' }); for (const a of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), eye); e.position.set(a * 0.06, 0.02, 0.075); body.add(e); }
    const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d')!, rg = gx.createRadialGradient(64, 64, 4, 64, 64, 62); rg.addColorStop(0, 'rgba(255,236,150,.8)'); rg.addColorStop(0.4, 'rgba(255,220,110,.28)'); rg.addColorStop(1, 'rgba(255,210,90,0)'); gx.fillStyle = rg; gx.fillRect(0, 0, 128, 128);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(gc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); halo.scale.setScalar(1.3); this.halo = halo;
    this.starLight = new THREE.PointLight('#ffdf90', 0, 11, 1.4); this.star.add(body, halo, this.starLight); S.add(this.star); noOutline(this.star);

    // blossom, leaves or snow in the air
    const fp: number[] = []; for (let i = 0; i < 420; i++) fp.push((Math.random() - 0.5) * 44, Math.random() * 18, (Math.random() - 0.5) * 44);
    this.fallMat = new THREE.PointsMaterial({ color: '#ffc3da', size: 0.13, transparent: true, opacity: 0.9, depthWrite: false }); this.fall = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)), this.fallMat); this.fall.frustumCulled = false; S.add(this.fall);

    { const s = new Shapes(); s.cyl(2.2, 1.2, 0.4, '#9aa8b8', 0, 0, 0, 24).cyl(1.2, 2.2, 0.35, '#b9c6d4', 0, 0.36, 0, 24); for (let k = 0; k < 8; k++) s.lamp(0.14, Math.cos(k * 0.785) * 1.85, 0.05, Math.sin(k * 0.785) * 1.85); this.ufo = s.done(); const d = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 10, 0, 7, 0, 1.6), glow('#8affc0', 0.6)); d.position.y = 0.5; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2, 6, 20, 1, true), glow('#b8ff9a', 0.28)); beam.position.y = -3.2; this.ufo.add(d, beam); noOutline(this.ufo); this.ufo.visible = false; S.add(this.ufo); }
    noOutline(dome); noOutline(sea); noOutline(pond); noOutline(this.stars); noOutline(this.moon); noOutline(this.clouds); noOutline(this.fall); for (const w of [...this.water, ...this.flames]) noOutline(w);
    this.setSeason('spring');
  }

  // ---------- seasons and night ----------

  setSeason(s: Season) {
    this.season = s;
    const c = this.groundCv.getContext('2d')!, img = c.createImageData(GN, GN), d = img.data, col = new THREE.Color();
    const rgb = (h: string) => { col.set(h).convertLinearToSRGB(); return [col.r * 255, col.g * 255, col.b * 255]; };
    const w = s === 'winter', [g1, g2] = GRASS[s].map(rgb);
    const pal = [g1, rgb(w ? '#d9d6d0' : '#e6cf9c'), rgb('#f4e2ae'), rgb(w ? '#d5d9df' : '#d9d3c8'), rgb(w ? '#e2eef2' : '#69b94c'), rgb(w ? '#cbb8a8' : '#a8744a')];
    for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
      const k = this.kinds[j * GN + i], o = (j * GN + i) * 4; let p = pal[k];
      if (k === 0 && Math.sin(i * 0.045 + Math.sin(j * 0.03) * 2) + Math.sin(j * 0.05 + Math.sin(i * 0.021) * 2) > 0.5) p = g2;
      if (k === 4 && !w && Math.floor(i / 14) % 2) p = [p[0] + 14, p[1] + 14, p[2] + 10];
      let f = 1; if (k === 3 && (i % 12 === 0 || (j + (Math.floor(i / 12) % 2) * 6) % 12 === 0)) f = 0.93; if (k === 5 && j % 8 < 3) f = 0.88;
      if (k === 1 && k !== this.kinds[Math.max(0, j - 2) * GN + i]) f = 0.92;
      f *= 0.985 + ((i * 7 + j * 13) % 11) * 0.003;
      d[o] = p[0] * f; d[o + 1] = p[1] * f; d[o + 2] = p[2] * f; d[o + 3] = 255;
    }
    c.putImageData(img, 0, 0); this.groundTex.needsUpdate = true;
    LEAF[s].forEach((l, i) => { this.c1.set(l); for (let k = i; k < this.leaves.count / 4; k += 4) for (let n = 0; n < 4; n++) this.leaves.setColorAt(k * 4 + n, this.c2.copy(this.c1).multiplyScalar(n === 0 ? 1.04 : 0.96 - n * 0.02)); });
    this.c1.set(PINE[s]); for (let i = 0; i < this.pines.count; i++) this.pines.setColorAt(i, this.c2.copy(this.c1).multiplyScalar(0.92 + (i % 3) * 0.08));
    this.c1.set(GRASS[s][0]); for (let i = 0; i < this.tufts.count; i++) this.tufts.setColorAt(i, this.c2.copy(this.c1).multiplyScalar(0.86 + (i % 5) * 0.05));
    for (const o of [this.leaves, this.pines, this.tufts]) if (o.instanceColor) o.instanceColor.needsUpdate = true;
    this.tufts.visible = !w; this.flowers.visible = s === 'spring' || s === 'summer';
    this.fallMat.color.set(s === 'spring' ? '#ffc3da' : s === 'autumn' ? '#e8862e' : '#ffffff'); this.fallMat.size = w ? 0.15 : 0.13; this.fall.visible = s !== 'summer';
    // the little map
    const mc = this.map.getContext('2d')!; mc.fillStyle = '#4fb4dc'; mc.fillRect(0, 0, 256, 256); mc.save(); mc.beginPath();
    for (let a = 0; a <= 64; a++) { const t = (a / 64) * Math.PI * 2; let r = 60; while (landAt(Math.cos(t) * r, Math.sin(t) * r) > WATER && r < 100) r += 1; mc.lineTo((Math.cos(t) * r / GS + 0.5) * 256, (Math.sin(t) * r / GS + 0.5) * 256); }
    mc.clip(); mc.drawImage(this.groundCv, 0, 0, 256, 256); mc.restore(); mc.fillStyle = '#6fd0ea'; mc.beginPath(); mc.arc((POND.x / GS + 0.5) * 256, (POND.z / GS + 0.5) * 256, 11, 0, 7); mc.fill();
    for (const b of BUILDINGS) { mc.fillStyle = b.roof; mc.fillRect(((b.x - b.w / 2) / GS + 0.5) * 256, ((b.z - b.d / 2) / GS + 0.5) * 256, (b.w / GS) * 256, (b.d / GS) * 256); }
    mc.fillStyle = PINE[s]; for (const t of TREES) { mc.beginPath(); mc.arc((t.x / GS + 0.5) * 256, (t.z / GS + 0.5) * 256, 1.7, 0, 7); mc.fill(); }
  }
  static mapPos(x: number, z: number) { return [(x / GS + 0.5) * 100, (z / GS + 0.5) * 100]; }

  private light(dt: number) {
    this.night += (this.nightWant - this.night) * Math.min(1, dt * 1.6);
    const n = this.night, w = this.season === 'winter', a = this.season === 'autumn';
    const mix = (o: THREE.Color, x: string, y: string) => o.set(x).lerp(this.c1.set(y), n);
    mix(this.sky.uniforms.top.value as THREE.Color, w ? '#9cc6e4' : a ? '#6fb3e0' : '#4fb0f0', '#101a44');
    mix(this.sky.uniforms.low.value as THREE.Color, w ? '#eef5fa' : a ? '#fbe6cc' : '#d8f2fc', '#3a4a86');
    mix((this.scene.fog as THREE.Fog).color, w ? '#e4eef5' : a ? '#f3e2cf' : '#cfeaf7', '#2b3a70');
    (this.sea.uniforms.haze.value as THREE.Color).copy((this.scene.fog as THREE.Fog).color); this.sea.uniforms.lit.value = 1 - n * 0.55;
    this.sun.intensity = 1.95 - n * 1.45; mix(this.sun.color, a ? '#ffe2b8' : '#fff1d6', '#9db4ff');
    this.hemi.intensity = 1.25 - n * 0.55; mix(this.hemi.color, '#eaf6ff', '#8a9cff'); mix(this.hemi.groundColor, w ? '#dfe6f0' : '#c9b48c', '#4a4a78');
    (this.stars.material as THREE.PointsMaterial).opacity = n; (this.moon.material as THREE.MeshBasicMaterial).opacity = n;
    (this.clouds.material as THREE.MeshBasicMaterial).color.set('#ffffff').lerp(this.c1.set('#46558e'), n);
    mix(glass.color, '#bfe6f5', '#ffd77a'); mix(lampMat.color, '#fff6d8', '#ffe28a');
    this.pondMat.color.multiplyScalar(1); this.starLight.intensity = n * 13; this.halo.material.opacity = 0.55 + n * 0.45;
  }

  // ---------- what choices changed ----------

  private setCow(hat: boolean) { if (this.cow) this.cow.g.removeFromParent(); this.cow = critter('cow', hat); this.cow.g.position.set(50, 0, -45); this.cow.g.rotation.y = Math.PI / 2; this.cowHat = hat; this.scene.add(this.cow.g); }
  /** Makes the town match the choices so far. */
  town(flags: Record<string, 1>, age: number) {
    const look: HouseLook = flags['house-rainbow'] ? { rainbow: true } : flags['house-castle'] ? { castle: true, wall: '#c9ced6' } : flags['house-garden'] ? { garden: true } : flags['house-yellow'] ? { wall: '#ffe27a', roof: '#f08a3a' } : {};
    const hk = JSON.stringify(look);
    if (hk !== this.homeKey) { this.homeKey = hk; const o = this.houses[0]; for (const g of [o.low, o.up]) { g.removeFromParent(); g.traverse((x) => (x as THREE.Mesh).geometry?.dispose()); } const h = buildHouse(0, look); this.scene.add(h.low, h.up); this.houses[0] = { ...h, open: 0 }; }
    if (!!flags.cowhat !== this.cowHat) this.setCow(!!flags.cowhat);
    this.fountainMat.color.set(flags.chocofountain ? '#7a4526' : '#a8e4f8'); this.fountainMat.opacity = flags.chocofountain ? 0.95 : 0.6;
    this.pondMat.color.set(flags.pinkpond ? '#ff9ad8' : '#7fd4ec');
    const want = new Map<string, string>();
    for (const f of ['sapling', 'secondtree', 'treehouse', 'trampoline', 'lemonade', 'wooddino', 'sandcastle', 'cowstatue', 'pumpkin', 'dino', 'lighthouse', 'hallslide']) if (flags[f]) want.set(f, f === 'sapling' ? `${Math.round(age / 5)}${flags.candytree}` : '1');
    for (const f of ['mural', 'moonflag', 'cropcircle', 'chocofountain']) if (flags[f]) want.set(f, '1');
    for (const [f, e] of this.extras) if (want.get(f) !== e.key) { e.g.removeFromParent(); this.extras.delete(f); }
    for (const [f, key] of want) if (!this.extras.has(f)) {
      let g: THREE.Object3D | null = extraThing(f, age / 90, !!flags.candytree);
      if (f === 'mural') { g = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.4), new THREE.MeshBasicMaterial({ map: muralTexture() })); g.position.set(-30.7, 1.6, 26); g.rotation.y = -Math.PI / 2; }
      if (f === 'moonflag') { g = new Shapes().cyl(0.4, 0.4, 20, '#ffffff', 0, 14, 0, 6).box(14, 9, 0.6, '#e0443c', 7, 20, 0).ball(2.4, '#ffd23f', 7, 20, 0.4).done(false); g.scale.setScalar(0.7); g.position.set(-90, 200, -290); }
      if (f === 'cropcircle') { g = new Shapes().ring(4.2, 0.35, '#e8d27a', 53, 0.02, -35.6, Math.PI / 2).ring(2.4, 0.3, '#e8d27a', 53, 0.02, -35.6, Math.PI / 2).cyl(0.9, 0.9, 0.06, '#e8d27a', 53, 0.03, -35.6).done(false); }
      if (f === 'chocofountain') { const s = new Shapes(); s.cyl(2.2, 2.2, 0.08, '#7a4526', 0, 0.62, 0, 28).cyl(0.97, 0.97, 0.08, '#7a4526', 0, 1.85, 0, 20); for (let k = 0; k < 9; k++) s.soft(0.3, 0.22, 0.3, '#fff6ea', Math.cos(k * 2.3) * 1.6, 0.7, Math.sin(k * 2.3) * 1.6, 0.3, k); g = s.done(); }
      if (g && /sapling|secondtree|treehouse/.test(f)) { const b = new THREE.Box3().setFromObject(g), c = b.getCenter(new THREE.Vector3()); g.userData.tree = { x: c.x, y: c.y + (b.max.y - c.y) * 0.4, z: c.z, r: (b.max.x - b.min.x) * 0.42 }; }
      if (g) { this.scene.add(g); this.extras.set(f, { g, key }); }
    }
  }

  // ---------- people ----------

  actors(list: Actor[], dt: number) {
    const live = new Set<string>();
    for (const a of list) {
      live.add(a.id);
      let b = this.bodies.get(a.id);
      const key = JSON.stringify(a.look);
      if (!b || b.key !== key) {
        const rig = bakeRig(chibify(buildPerson(a.look)));
        if (b) { b.g.remove(b.rig.root); b.rig = rig; b.key = key; b.g.add(rig.root); }
        else { b = { g: new THREE.Group(), rig, key, tag: null, tagText: '', ride: null, rideKey: '', balloons: null, scale: a.scale }; b.g.add(rig.root); this.scene.add(b.g); this.bodies.set(a.id, b); }
      }
      b.scale += (a.scale - b.scale) * Math.min(1, dt * 3);
      if ((a.tag ?? '') !== b.tagText) { if (b.tag) { b.tag.removeFromParent(); b.tag.material.map?.dispose(); b.tag.material.dispose(); } b.tag = null; b.tagText = a.tag ?? ''; if (a.tag) { b.tag = nameTag(a.tag); b.g.add(b.tag); } }
      if ((a.ride ?? '') !== b.rideKey) { b.ride?.g.removeFromParent(); b.rideKey = a.ride ?? ''; b.ride = a.ride ? ride(a.ride) : null; if (b.ride) b.g.add(b.ride.g); }
      this.pose(a, b);
      b.g.position.set(a.x, a.y, a.z); b.g.rotation.y = a.yaw;
      if (b.tag) { b.tag.position.y = b.scale * 1.34 + 0.34; b.tag.visible = this.camera.position.distanceToSquared(b.g.position) < 26 * 26; }
      b.g.visible = this.focus.distanceToSquared(b.g.position) < 85 * 85;
    }
    for (const [id, b] of this.bodies) if (!live.has(id)) { b.g.removeFromParent(); this.bodies.delete(id); }
  }

  private pose(a: Actor, b: Body) {
    const r = b.rig, t = this.time, R = r.root, s = b.scale;
    R.position.set(0, 0, 0); R.rotation.set(0, 0, 0); R.scale.setScalar(s);
    const v = a.ride ? 0 : a.speed;
    animate(r, t * (a.crawl ? 0.8 : 1), Math.min(v, 4));
    const p = t * 8 * (a.crawl ? 0.8 : 1) + r.phase, sw = Math.sin(p) * Math.min(1, v / 2.4);
    r.arm[0].rotation.set(-sw * 0.8, 0, 0.14); r.arm[1].rotation.set(sw * 0.8, 0, -0.14); r.elbow[0].rotation.x = r.elbow[1].rotation.x = -0.2 - Math.abs(sw) * 0.5;
    r.torso.rotation.set(v > 5 ? 0.16 : 0, Math.sin(t * 1.3 + r.phase) * 0.03, 0); r.head.rotation.set(Math.sin(t * 1.1 + r.phase) * 0.04, Math.sin(t * 0.6 + r.phase) * 0.18 * (v > 0.5 ? 0 : 1), 0);
    if (v > 0.5) R.position.y += Math.abs(Math.sin(p)) * 0.05 * s;
    const sit = () => { r.leg[0].rotation.x = r.leg[1].rotation.x = -1.45; r.knee[0].rotation.x = r.knee[1].rotation.x = 0.35; R.position.y -= 0.27 * s; };
    if (a.crawl) { R.rotation.x = 1.15; R.position.set(0, 0.22 * s, -0.35 * s); r.head.rotation.x = -0.95; r.arm[0].rotation.x = -1.35 + sw * 0.5; r.arm[1].rotation.x = -1.35 - sw * 0.5; r.leg[0].rotation.x = -1 + sw * 0.4; r.leg[1].rotation.x = -1 - sw * 0.4; r.knee[0].rotation.x = r.knee[1].rotation.x = 1.5; R.rotation.z = sw * 0.08; }
    if (a.swim) { R.rotation.x = v > 0.4 ? 0.9 : 0.15; r.arm[0].rotation.x = -2.2 + Math.sin(t * 6) * 0.9; r.arm[1].rotation.x = -2.2 - Math.sin(t * 6) * 0.9; r.head.rotation.x = v > 0.4 ? -0.7 : 0; R.position.y += Math.sin(t * 2.4) * 0.05; }
    if (b.ride) { R.position.y = b.ride.h; if (b.ride.sit) { sit(); R.position.y = b.ride.h + 0.02; r.arm[0].rotation.x = r.arm[1].rotation.x = -1.2; if (a.ride === 'bike') { r.leg[0].rotation.x = -1.1 + Math.sin(t * a.speed) * 0.35; r.leg[1].rotation.x = -1.1 - Math.sin(t * a.speed) * 0.35; } } else { r.arm[0].rotation.z = 0.9; r.arm[1].rotation.z = -0.9; R.rotation.y = a.ride === 'board' ? 1.1 : 0; if (a.ride === 'rocket') { r.arm[0].rotation.set(-1.2, 0, 0); r.arm[1].rotation.set(-1.2, 0, 0); } } }
    if ((a.air ?? 0) > 0.05 && a.pose === 'none') { r.arm[0].rotation.z = 1.2; r.arm[1].rotation.z = -1.2; r.leg[0].rotation.x = -0.5; r.leg[1].rotation.x = 0.4; }
    // what they do after a choice; k runs 0 to 1
    const q = a.poseT, D = POSE_LEN[a.pose] ?? 3, k = Math.min(1, q / D), up = Math.sin(Math.PI * k);
    if (b.balloons) b.balloons.visible = false;
    const hands = (x: number) => { r.arm[0].rotation.set(x, 0, 0.3); r.arm[1].rotation.set(x, 0, -0.3); };
    switch (a.pose) {
      case 'cheer': hands(-2.7 + Math.sin(q * 14) * 0.25); R.position.y += Math.abs(Math.sin(q * 6.5)) * 0.4 * (1 - k * 0.5); r.elbow[0].rotation.x = r.elbow[1].rotation.x = -0.15; break;
      case 'wave': r.arm[1].rotation.set(-2.6, 0, -0.35 + Math.sin(q * 12) * 0.35); break;
      case 'dance': R.rotation.y = Math.sin(q * 4) * 0.7; R.position.y += Math.abs(Math.sin(q * 8)) * 0.16; r.arm[0].rotation.set(-1.6 + Math.sin(q * 8) * 1.1, 0, 0.4); r.arm[1].rotation.set(-1.6 - Math.sin(q * 8) * 1.1, 0, -0.4); r.torso.rotation.z = Math.sin(q * 8) * 0.18; r.leg[0].rotation.x = Math.sin(q * 8) * 0.5; r.leg[1].rotation.x = -Math.sin(q * 8) * 0.5; break;
      case 'spin': R.rotation.y = q * 9 * (1 - k * 0.6); hands(-1.5); r.arm[0].rotation.z = 1.3; r.arm[1].rotation.z = -1.3; break;
      case 'sit': sit(); hands(-0.5); break;
      case 'think': r.arm[1].rotation.set(-1.5, 0.5, 0); r.elbow[1].rotation.x = -1.7; r.head.rotation.set(-0.15, Math.sin(q * 2) * 0.35, 0.16); break;
      case 'sleep': R.rotation.x = -Math.PI / 2; R.position.set(0, 0.3 * s + Math.sin(q * 2.4) * 0.03, 0.5 * s); hands(-0.1); break;
      case 'flop': { const f = Math.min(1, q * 2.6); R.rotation.x = -1.5 * f * f; R.position.y = 0.22 * s * f; hands(-1 * f); r.arm[0].rotation.z = 1.4 * f; r.arm[1].rotation.z = -1.4 * f; r.leg[0].rotation.x = -0.3 * f + Math.sin(q * 9) * 0.12; break; }
      case 'boom': { const h = Math.min(1, q / 1.7); R.position.y = Math.sin(Math.PI * h) * 3.4; R.rotation.x = h < 1 ? -h * Math.PI * 4 : 0; if (h >= 1) { sit(); r.head.rotation.z = Math.sin(q * 6) * 0.2; } else hands(-2.6); break; }
      case 'splash': { const h = Math.min(1, q / 1.1); R.position.y = Math.sin(Math.PI * h) * 1.9; if (h < 1) { sit(); R.position.y += 0.5; hands(-2.4); } else hands(-2.6 + Math.sin(q * 12) * 0.4); break; }
      case 'dash': { const c = q * 5.2, rr = 1.7 * Math.min(1, q * 2) * Math.min(1, (D - q) * 2); R.position.x = Math.sin(c) * rr; R.position.z = (1 - Math.cos(c)) * rr; R.rotation.y = rr < 0.2 ? 0 : Math.PI / 2 - c; const m = q * 20; r.leg[0].rotation.x = Math.sin(m); r.leg[1].rotation.x = -Math.sin(m); hands(0); r.arm[0].rotation.x = -Math.sin(m); r.arm[1].rotation.x = Math.sin(m); R.rotation.z = -0.2; break; }
      case 'float': case 'ufo': R.position.y = up ** 0.7 * (a.pose === 'ufo' ? 4 : 3.4); R.rotation.y = Math.sin(q * 1.3) * 0.8; hands(-2.8); r.leg[0].rotation.x = Math.sin(q * 3) * 0.4; r.leg[1].rotation.x = -Math.sin(q * 3) * 0.4;
        if (a.pose === 'float') { if (!b.balloons) { b.balloons = new Shapes().ball(0.36, '#e0443c', -0.35, 2.3, 0).ball(0.36, '#f0c43a', 0.3, 2.5, 0.1).ball(0.36, '#3c7be0', 0, 2.8, -0.1).ball(0.32, '#ff7eb6', 0.05, 2.2, 0.35).cyl(0.012, 0.012, 1.2, '#ffffff', 0, 1.65, 0, 4).done(); b.g.add(b.balloons); } b.balloons.visible = true; b.balloons.position.set(0, R.position.y + s - 1, 0); b.balloons.rotation.y = q; } break;
      case 'build': r.arm[1].rotation.set(-1.4 - Math.abs(Math.sin(q * 9)) * 1.2, 0, 0); r.elbow[1].rotation.x = -0.5; r.torso.rotation.x = 0.25; break;
      case 'plant': r.torso.rotation.x = 0.75 * Math.min(1, up * 2); r.leg[0].rotation.x = r.leg[1].rotation.x = -0.4 * up; hands(-1.1 + Math.sin(q * 8) * 0.2); break;
      case 'grow': R.scale.setScalar(s * (1 + up * 1.3)); hands(-2.4 * up); break;
      case 'fireworks': hands(-2.8); r.head.rotation.x = -0.45; R.position.y += Math.abs(Math.sin(q * 5)) * 0.18; break;
      default: break;
    }
    if (this.big !== 1) r.head.scale.setScalar(CH * this.big); else r.head.scale.setScalar(CH);
  }
  /** The big heads mod. */
  big = 1;

  // ---------- effects ----------

  burst(emoji: string[], x: number, y: number, z: number, n: number, mode: 'up' | 'out' | 'rain' = 'up') {
    if (!emoji.length) return;
    for (let i = 0; i < n; i++) {
      const s = this.pool.pop() ?? new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })), a = Math.random() * 6.283, v = mode === 'out' ? 3 + Math.random() * 3 : 0.7 + Math.random() * 1.3;
      s.material.map = emojiTexture(emoji[i % emoji.length]); s.material.needsUpdate = true; s.material.opacity = 1; s.material.rotation = 0;
      const rain = mode === 'rain'; s.position.set(x + (rain ? (Math.random() - 0.5) * 7 : 0), y + (rain ? 4 + Math.random() * 3 : 0), z + (rain ? (Math.random() - 0.5) * 7 : 0));
      this.scene.add(s); this.bits.push({ s, vx: Math.cos(a) * v, vy: rain ? -0.5 : mode === 'out' ? 3 + Math.random() * 4 : 2 + Math.random() * 1.8, vz: Math.sin(a) * v, t: -i * (mode === 'up' ? 0.09 : 0.012), max: 1.5 + Math.random() * 0.9, g: mode === 'out' ? 8 : rain ? 1 : 1.6, size: 0.45 + Math.random() * 0.25 });
    }
  }
  jolt(n: number) { this.shake = Math.max(this.shake, n); }
  ufoAt: { x: number; y: number; z: number; k: number } | null = null;

  setMarkers(list: { id: string; at: string; icon: string }[]) {
    const ids = new Set(list.map((l) => l.id));
    for (const [id, m] of this.markers) if (!ids.has(id)) { m.g.removeFromParent(); this.markers.delete(id); }
    for (const l of list) if (!this.markers.has(l.id)) {
      const s = SPOTS[l.at], g = new THREE.Group(); g.position.set(s.x, groundAt(s.x, s.z), s.z);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 9, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: 'varying vec2 u; uniform float t; void main(){ float a = pow(1. - u.y, 1.8) * (.42 + .12 * sin(t*3. + u.x*25.)); gl_FragColor = vec4(1., .82, .3, a); }' })); beam.position.y = 4.5;
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1, 32).rotateX(-Math.PI / 2), glow('#ffd23f', 0.85)); ring.position.y = 0.1;
      const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!; c.fillStyle = '#fff'; c.strokeStyle = '#ffb21f'; c.lineWidth = 9; c.beginPath(); c.arc(64, 56, 46, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(46, 94); c.lineTo(64, 122); c.lineTo(82, 94); c.fillStyle = '#ffb21f'; c.fill(); c.font = '52px system-ui, "Noto Color Emoji", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(l.icon, 64, 60);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); icon.scale.setScalar(1.3); icon.renderOrder = 9;
      g.add(beam, ring, icon); noOutline(g); this.scene.add(g); this.markers.set(l.id, { g, beam, icon });
    }
  }
  setFuns(list: { id: string; icon: string; x: number; z: number; done: boolean }[]) {
    for (const f of list) { let s = this.funIcons.get(f.id); if (!s) { s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(f.icon), transparent: true, depthTest: false })); s.renderOrder = 8; s.scale.setScalar(0.55); s.position.set(f.x, groundAt(f.x, f.z) + 1.9, f.z); this.scene.add(s); this.funIcons.set(f.id, s); } s.userData.done = f.done; }
  }

  pet(id: string, kind: string, x: number, z: number, yaw: number, speed: number) {
    let p = this.pets.get(id);
    if (!p || p.key !== kind) { p?.g.removeFromParent(); p = { ...critter(kind), key: kind }; this.scene.add(p.g); this.pets.set(id, p); }
    this.step(p, x, Math.max(groundAt(x, z), WATER - 0.15), z, yaw, speed);
  }
  dropPet(id: string) { const p = this.pets.get(id); if (p) { p.g.removeFromParent(); this.pets.delete(id); } }
  private step(c: Critter, x: number, y: number, z: number, yaw: number, speed: number) {
    const m = Math.min(1, speed / 2), t = this.time * 11;
    c.g.position.set(x, y + (c.hop ? Math.abs(Math.sin(t * 0.55)) * 0.35 * m : Math.abs(Math.sin(t)) * 0.03 * m), z); c.g.rotation.y = yaw;
    c.legs.forEach((l, i) => { l.rotation.x = Math.sin(t + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 * m; }); if (c.head) c.head.rotation.x = Math.sin(this.time * 2) * 0.06;
  }

  // ---------- every frame ----------

  resize() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h || (w === this.w && h === this.h)) return; this.w = w; this.h = h; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 48; this.camera.updateProjectionMatrix(); }

  frame(dt: number, /** big: walking around (your star floats by their shoulder), not talking (it hovers over them). */ hero: { x: number; y: number; z: number; h: number; big: boolean }, lookIn: { x: number; z: number }) {
    this.time += dt; const t = this.time;
    this.resize(); this.light(dt);
    // the camera
    const cp = Math.cos(this.pitch), C = this.camera, F = this.focus;
    C.position.set(F.x + Math.sin(this.yaw) * cp * this.dist, F.y + Math.sin(this.pitch) * this.dist, F.z + Math.cos(this.yaw) * cp * this.dist);
    const floor = Math.max(WATER, groundAt(C.position.x, C.position.z)) + 0.7; if (C.position.y < floor) C.position.y = floor;
    if (this.shake > 0.01) { C.position.x += (Math.random() - 0.5) * this.shake; C.position.y += (Math.random() - 0.5) * this.shake; this.shake *= Math.exp(-dt * 5); }
    C.lookAt(F); C.updateMatrixWorld();
    this.scene.getObjectByName('dome')!.position.copy(C.position); this.stars.position.set(C.position.x, 0, C.position.z);
    this.sun.position.set(F.x + 22, 44, F.z + 24); this.sun.target.position.copy(F);
    // buildings open up when someone is inside, or when they're in the way
    const inn = inside(lookIn.x, lookIn.z, 0.2);
    BUILDINGS.forEach((b, i) => {
      let open = i === inn;
      if (!open) { const top = heightOf(b) + b.d * 0.3 + (b.id === 'townhall' ? 4 : 0); for (let k = 1; k < 14 && !open; k++) { const f = k / 14, x = F.x + (C.position.x - F.x) * f, y = F.y + (C.position.y - F.y) * f, z = F.z + (C.position.z - F.z) * f; open = y < top && Math.abs(x - b.x) < b.w / 2 + 0.7 && Math.abs(z - b.z) < b.d / 2 + 0.7; } }
      const h = this.houses[i]; h.open += ((open ? 1 : 0) - h.open) * Math.min(1, dt * 9); h.up.visible = h.open < 0.6; h.up.position.y = h.open * 1.6;
    });
    // so do trees: their leaves shrink away while they're between you and the person
    const dx = C.position.x - F.x, dy = C.position.y - F.y, dz = C.position.z - F.z, len = dx * dx + dy * dy + dz * dz;
    const blocks = (x: number, y: number, z: number, r: number) => { const f = ((x - F.x) * dx + (y - F.y) * dy + (z - F.z) * dz) / len; if (f < 0.12 || f > 1.15) return false; return Math.hypot(F.x + dx * f - x, F.y + dy * f - y, F.z + dz * f - z) < r + 0.7; };
    for (const c of this.crowns) {
      const to = blocks(c.x, c.y, c.z, c.r) ? 0.02 : 1; if (Math.abs(to - c.k) < 0.005) continue;
      c.k += (to - c.k) * Math.min(1, dt * 9);
      c.base.forEach((b, i) => { const m = this.m1.copy(b), k = c.k; m.scale(this.flat.setScalar(k)); m.elements[12] = c.x + (b.elements[12] - c.x) * k; m.elements[14] = c.z + (b.elements[14] - c.z) * k; c.mesh.setMatrixAt(c.from + i, m); });
      c.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const e of this.extras.values()) { const c = e.g.userData.tree; if (c) e.g.visible = !blocks(c.x, c.y, c.z, c.r); }
    // you
    const sy = hero.y + hero.h + (hero.big ? 0.75 : 1.15) + Math.sin(t * 2.2) * 0.12, side = this.flat.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(hero.big ? 0.75 : 0); this.star.position.lerp(new THREE.Vector3(hero.x + side.x, sy, hero.z + side.z), Math.min(1, dt * 5 + (this.star.position.distanceToSquared(F) > 900 ? 1 : 0))); this.star.lookAt(C.position); this.star.children[0].rotation.z = Math.sin(t * 1.7) * 0.2;
    // sea, clouds, falling things
    this.sea.uniforms.t.value = t; this.clouds.rotation.y = t * 0.004;
    if (this.fall.visible) { this.fall.position.set(F.x, 0, F.z); const p = this.fall.geometry.getAttribute('position') as THREE.BufferAttribute, sp = this.season === 'winter' ? 1.5 : 1; for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * sp * (0.6 + (i % 5) * 0.12); if (y < 0) y += 18; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.5); } p.needsUpdate = true; this.fall.visible = true; }
    this.fallMat.opacity = inn >= 0 ? 0 : 0.9;
    this.water.forEach((w, i) => { w.rotation.y = t * (i ? 1 : -1.5); w.scale.y = 1 + Math.sin(t * 5 + i) * 0.04; });
    this.flames.forEach((f, i) => { f.scale.set(1 + Math.sin(t * 13 + i) * 0.1, 1 + Math.sin(t * 9 + i * 2) * 0.2, 1); f.rotation.y = t * 3; });
    for (const d of this.ducks) { d.a += dt * d.sp; const x = POND.x + Math.cos(d.a) * d.r, z = POND.z + Math.sin(d.a) * d.r; d.c.g.position.set(x, WATER + Math.sin(t * 2 + d.r) * 0.03, z); d.c.g.rotation.y = -d.a; }
    for (const h of this.hens) { h.t -= dt; if (h.t < 0) { h.t = 1 + Math.random() * 3; h.a = Math.atan2(53 - h.x, -44 - h.z) + (Math.random() - 0.5) * 4; } const m = h.t % 2 > 1; if (m) { h.x += Math.sin(h.a) * dt; h.z += Math.cos(h.a) * dt; } this.step(h.c, h.x, 0, h.z, h.a, m ? 2 : 0); }
    if (this.cow.head) this.cow.head.rotation.x = 0.35 + Math.sin(t * 0.8) * 0.4;
    for (const b of this.balls) { b.m.position.set(b.x, b.y, b.z); }
    // markers and icons
    for (const m of this.markers.values()) { m.g.visible = hero.big; (m.beam.material as THREE.ShaderMaterial).uniforms.t.value = t; m.icon.position.y = 2.7 + Math.sin(t * 2.6) * 0.16; }
    for (const s of this.funIcons.values()) { const d = Math.hypot(s.position.x - hero.x, s.position.z - hero.z); s.visible = hero.big && d < 15 && d > 0.2; s.material.opacity = (s.userData.done ? 0.4 : 1) * Math.min(1, (15 - d) / 4); s.position.y = groundAt(s.position.x, s.position.z) + 1.9 + Math.sin(t * 2 + s.position.x) * 0.08; }
    // emoji bits
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b.t += dt; if (b.t < 0) { b.s.visible = false; continue; } b.s.visible = true; b.vy -= b.g * dt; b.s.position.x += b.vx * dt; b.s.position.y += b.vy * dt; b.s.position.z += b.vz * dt; const k = b.t / b.max; b.s.scale.setScalar(b.size * Math.min(1, b.t * 7) * Math.min(1, C.position.distanceTo(b.s.position) / 6)); b.s.material.opacity = Math.min(1, (1 - k) * 3); if (k >= 1) { b.s.removeFromParent(); this.pool.push(b.s); this.bits.splice(i, 1); } }
    this.ufo.visible = !!this.ufoAt; if (this.ufoAt) { const u = this.ufoAt; this.ufo.position.set(u.x, u.y + 7 + (1 - Math.sin(Math.PI * u.k)) * 22, u.z); this.ufo.rotation.y = t * 2; }
    this.draw();
  }
  draw() { if (this.outline) this.outline.render(this.scene, this.camera); else this.renderer.render(this.scene, this.camera); }

  /** A little picture of right now, for the scrapbook. */
  photo(): string {
    this.draw();
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 160;
    const s = this.canvas, k = Math.min(s.width / 240, s.height / 160), w = 240 * k * 0.86, h = 160 * k * 0.86;
    cv.getContext('2d')!.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, 240, 160);
    return cv.toDataURL('image/jpeg', 0.6);
  }
  /** Where something is on the screen (0 to 1), and whether it's in front. */
  onScreen(x: number, y: number, z: number) { const v = new THREE.Vector3(x, y, z).project(this.camera); return { x: v.x * 0.5 + 0.5, y: 0.5 - v.y * 0.5, front: v.z < 1 }; }
  /** The spot on the ground under a tap. */
  pick(px: number, py: number): { x: number; z: number } | null {
    const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(px * 2 - 1, 1 - py * 2), this.camera);
    const o = rc.ray.origin, d = rc.ray.direction; if (d.y > -0.02) return null;
    for (let s = 1; s < 160; s += 0.25) { const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s; if (y <= Math.max(groundAt(x, z), WATER)) return { x, z }; }
    return null;
  }
  dispose() { this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); this.groundTex.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); }
}
export const POSE_LEN: Record<Pose, number> = { none: 0, cheer: 2.6, dash: 2.8, spin: 2.4, sit: 3, think: 3, sleep: 3.4, boom: 3, flop: 2.8, splash: 2.6, dance: 3.6, float: 4, build: 2.8, plant: 2.6, grow: 3, fireworks: 3.6, ufo: 4.6, wave: 1.6 };
