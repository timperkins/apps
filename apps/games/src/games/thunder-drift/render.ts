// Draws Thunder Drift with three.js: the track and its scenery, the cars, smoke, sparks, flames,
// skid marks and the chase camera. Everything is built in code (no model or picture files).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DRIFT_COLORS, type CarDef, type Theme } from './data';
import type { Car, Coin, Race } from './sim';
import type { Track } from './track';

interface ThemeLook {
  skyTop: number;
  skyBottom: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  ground: number;
  sun: number;
  sunI: number;
  hemiSky: number;
  hemiGround: number;
  hemiI: number;
  road: string;
  line: string;
  curb: [number, number];
  wall: [number, number];
  skirt: number;
  night: boolean;
}

const LOOKS: Record<Theme, ThemeLook> = {
  meadow: { skyTop: 0x3f8fe0, skyBottom: 0xd6f0ff, fog: 0xcfe9ff, fogNear: 180, fogFar: 950, ground: 0x6cc04a, sun: 0xfff6e0, sunI: 2.0, hemiSky: 0xcfeaff, hemiGround: 0x4a7a2a, hemiI: 1.3, road: '#50535c', line: '#f4f4f4', curb: [0xff3b3b, 0xffffff], wall: [0x2f6fe0, 0xffffff], skirt: 0x8a6a44, night: false },
  desert: { skyTop: 0x5a3aa8, skyBottom: 0xffa25a, fog: 0xffa877, fogNear: 160, fogFar: 900, ground: 0xe0a86a, sun: 0xffc890, sunI: 2.1, hemiSky: 0xffc7a0, hemiGround: 0x8a5030, hemiI: 1.2, road: '#5a4e4a', line: '#ffd84a', curb: [0xffd84a, 0x2a2a2a], wall: [0xff6a2a, 0xfff2d0], skirt: 0xb0683a, night: false },
  neon: { skyTop: 0x05031a, skyBottom: 0x3a1460, fog: 0x1a0b3a, fogNear: 120, fogFar: 700, ground: 0x14122a, sun: 0xc0c0ff, sunI: 1.2, hemiSky: 0x9a8aff, hemiGround: 0x403060, hemiI: 1.8, road: '#3a3a52', line: '#3ff0ff', curb: [0xff2fd0, 0x2ff0ff], wall: [0xff2fd0, 0x2ff0ff], skirt: 0x2a2440, night: true },
  snow: { skyTop: 0x6aa8e8, skyBottom: 0xeef6ff, fog: 0xe6f0fa, fogNear: 140, fogFar: 800, ground: 0xf4f8fc, sun: 0xffffff, sunI: 1.8, hemiSky: 0xdfefff, hemiGround: 0x8aa0b8, hemiI: 1.3, road: '#5b6270', line: '#ffffff', curb: [0x2f8fff, 0xffffff], wall: [0xe23a4a, 0xffffff], skirt: 0xc8d6e6, night: false },
};

// ---------- small helpers ----------
function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const rand = (a: number, b: number) => a + Math.random() * (b - a);

// ---------- particles ----------
const PVERT = `
attribute float size; attribute vec4 col; varying vec4 vC; uniform float uScale;
void main(){ vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
const PFRAG = `
varying vec4 vC;
void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.1, d)); }`;

class Particles {
  n: number;
  pos: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  s0: Float32Array;
  s1: Float32Array;
  rgb: Float32Array;
  a0: Float32Array;
  grav: Float32Array;
  sizeA: Float32Array;
  colA: Float32Array;
  geo: THREE.BufferGeometry;
  points: THREE.Points;
  next = 0;
  constructor(n: number, additive: boolean, scale: number) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.rgb = new Float32Array(n * 3);
    this.a0 = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.sizeA = new Float32Array(n);
    this.colA = new Float32Array(n * 4);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.sizeA, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('col', new THREE.BufferAttribute(this.colA, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      vertexShader: PVERT, fragmentShader: PFRAG, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uScale: { value: scale } },
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, color: THREE.Color, a = 1, grav = 0) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.rgb[i * 3] = color.r; this.rgb[i * 3 + 1] = color.g; this.rgb[i * 3 + 2] = color.b;
    this.a0[i] = a; this.grav[i] = grav;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.sizeA[i] = 0; continue; }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.max[i]);
      this.vel[i * 3 + 1] -= this.grav[i] * dt;
      const drag = Math.exp(-1.6 * dt);
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.sizeA[i] = this.s1[i] + (this.s0[i] - this.s1[i]) * k;
      this.colA[i * 4] = this.rgb[i * 3]; this.colA[i * 4 + 1] = this.rgb[i * 3 + 1]; this.colA[i * 4 + 2] = this.rgb[i * 3 + 2];
      this.colA[i * 4 + 3] = this.a0[i] * k;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.col.needsUpdate = true;
  }
}

// ---------- skid marks: a ring of thin quads on the road ----------
class Skids {
  max = 2400;
  pos = new Float32Array(this.max * 18);
  geo = new THREE.BufferGeometry();
  mesh: THREE.Mesh;
  next = 0;
  constructor(color: number, opacity: number) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number) {
    const dx = bx - ax, dz = bz - az;
    const l = Math.hypot(dx, dz);
    if (l < 0.05 || l > 6) return;
    const nx = (-dz / l) * w, nz = (dx / l) * w;
    const p = this.pos, o = this.next * 18;
    const v = [ax - nx, ay, az - nz, ax + nx, ay, az + nz, bx + nx, by, bz + nz, ax - nx, ay, az - nz, bx + nx, by, bz + nz, bx - nx, by, bz - nz];
    for (let k = 0; k < 18; k++) p[o + k] = v[k];
    this.next = (this.next + 1) % this.max;
    this.geo.attributes.position.needsUpdate = true;
  }
}

// ---------- cars ----------
export interface CarView {
  car: Car;
  root: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Mesh[];
  fronts: THREE.Group[];
  tail: THREE.MeshLambertMaterial;
  flames: THREE.Mesh[];
  flameMat: THREE.MeshBasicMaterial;
  tag?: THREE.Sprite;
  lastWheel: [number, number, number][] | null;
  smokeT: number;
}

export function buildCarModel(def: CarDef, color: string): { group: THREE.Group; body: THREE.Group; wheels: THREE.Mesh[]; fronts: THREE.Group[]; tail: THREE.MeshLambertMaterial; flames: THREE.Mesh[]; flameMat: THREE.MeshBasicMaterial } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const paint = new THREE.MeshLambertMaterial({ color });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b1d24 });
  const glass = new THREE.MeshLambertMaterial({ color: 0x1a2a44, emissive: 0x0a1a33 });
  const stripe = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const L = def.len, W = def.wid, H = def.hgt, R = 0.42;

  // Body: a box with the nose pushed down into a wedge.
  const bg = new THREE.BoxGeometry(W, H, L, 1, 1, 2);
  const bp = bg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i), z = bp.getZ(i);
    if (z > L * 0.4 && y > 0) bp.setY(i, y - H * 0.55);
    if (z > L * 0.4) bp.setX(i, bp.getX(i) * 0.92);
  }
  bg.computeVertexNormals();
  const bm = new THREE.Mesh(bg, paint);
  bm.position.y = R + H / 2 - 0.05;
  body.add(bm);
  // Racing stripe
  const sg = new THREE.BoxGeometry(W * 0.22, 0.02, L * 0.98, 1, 1, 2);
  const sp = sg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sp.count; i++) if (sp.getZ(i) > L * 0.4) sp.setY(i, sp.getY(i) - H * 0.55);
  const sm = new THREE.Mesh(sg, stripe);
  sm.position.y = R + H - 0.04;
  body.add(sm);

  // Cabin: narrower on top, sloped windscreen.
  const cl = L * def.cabin;
  const cg = new THREE.BoxGeometry(W * 0.82, 0.55, cl);
  const cp = cg.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cp.count; i++) {
    if (cp.getY(i) > 0) {
      cp.setX(i, cp.getX(i) * 0.78);
      if (cp.getZ(i) > 0) cp.setZ(i, cp.getZ(i) - cl * 0.38);
      else cp.setZ(i, cp.getZ(i) + cl * 0.12);
    }
  }
  cg.computeVertexNormals();
  const cm = new THREE.Mesh(cg, glass);
  cm.position.set(0, R + H + 0.22, L * (0.5 - def.cabinBack) );
  body.add(cm);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W * 0.62, 0.06, cl * 0.5), paint);
  roof.position.set(0, R + H + 0.5, cm.position.z - cl * 0.12);
  body.add(roof);

  if (def.spoiler) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(W * 1.02, 0.08, 0.5), paint);
    wing.position.set(0, R + H + 0.45, -L / 2 + 0.3);
    body.add(wing);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.2), dark);
      post.position.set(s * W * 0.32, R + H + 0.22, -L / 2 + 0.3);
      body.add(post);
    }
  }
  if (def.fins) {
    for (const s of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, L * 0.45), paint);
      fin.position.set(s * (W / 2 + 0.02), R + H * 0.4, -L * 0.12);
      body.add(fin);
    }
  }
  // Bumper and lights
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(W * 0.96, 0.22, 0.22), dark);
  bumper.position.set(0, R + 0.02, -L / 2 - 0.02);
  body.add(bumper);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff6c8 });
  const tail = new THREE.MeshLambertMaterial({ color: 0x550000, emissive: 0xff1020, emissiveIntensity: 0.5 });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.06), headMat);
    hl.position.set(s * W * 0.32, R + H * 0.25, L / 2 - 0.01);
    body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.06), tail);
    tl.position.set(s * W * 0.32, R + H * 0.55, -L / 2 - 0.01);
    body.add(tl);
  }
  // Flames (hidden until boosting)
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const fg = new THREE.ConeGeometry(0.17, 1, 10);
  fg.rotateX(-Math.PI / 2);
  fg.translate(0, 0, -0.5);
  const flames: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.3, 8).rotateX(Math.PI / 2), dark);
    pipe.position.set(s * W * 0.22, R + 0.05, -L / 2 - 0.1);
    body.add(pipe);
    const f = new THREE.Mesh(fg, flameMat);
    f.position.set(s * W * 0.22, R + 0.05, -L / 2 - 0.2);
    f.visible = false;
    body.add(f);
    flames.push(f);
  }

  // Wheels
  const wg = new THREE.CylinderGeometry(R, R, 0.34, 16).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(R * 0.5, R * 0.5, 0.36, 8).rotateZ(Math.PI / 2);
  const tyre = new THREE.MeshLambertMaterial({ color: 0x18181c });
  const rim = new THREE.MeshLambertMaterial({ color: 0xd8dce4 });
  const wheels: THREE.Mesh[] = [];
  const fronts: THREE.Group[] = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const holder = new THREE.Group();
    holder.position.set(sx * (W / 2 - 0.12), R, sz * L * 0.32);
    const w = new THREE.Mesh(wg, tyre);
    const h = new THREE.Mesh(hub, rim);
    w.add(h);
    // A spoke so the spin shows.
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.37, R * 1.3, 0.12), rim);
    w.add(spoke);
    holder.add(w);
    group.add(holder);
    wheels.push(w);
    if (sz > 0) fronts.push(holder);
  }
  // Blob shadow
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, L * 1.25), shadowMat());
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.06;
  sh.renderOrder = -1;
  group.add(sh);
  return { group, body, wheels, fronts, tail, flames, flameMat };
}

let shadowMatCached: THREE.MeshBasicMaterial | null = null;
function shadowMat() {
  if (shadowMatCached) return shadowMatCached;
  const t = canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  });
  shadowMatCached = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  return shadowMatCached;
}

function nameTag(name: string, color: string) {
  const t = canvasTex(256, 64, (g) => {
    g.font = '900 34px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 7;
    g.strokeStyle = 'rgba(0,0,0,.75)';
    g.strokeText(name, 128, 34);
    g.fillStyle = color;
    g.fillText(name, 128, 34);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false, sizeAttenuation: false }));
  s.scale.set(0.16, 0.04, 1);
  s.position.y = 2.8;
  return s;
}

// ---------- the world ----------
export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(68, 1, 0.3, 2000);
  cars: CarView[] = [];
  smoke: Particles;
  glow: Particles;
  skids: Skids;
  coins: { coin: Coin; mesh: THREE.Mesh }[] = [];
  padTex: THREE.Texture[] = [];
  snow: THREE.Points | null = null;
  shake = 0;
  camPos = new THREE.Vector3();
  camLook = new THREE.Vector3();
  camInit = false;
  camYaw = 0;
  camY = 0;
  camDist = 8.5;
  fov = 68;
  look: ThemeLook;
  tr: Track;
  private tmpC = new THREE.Color();
  private disposables: { dispose(): void }[] = [];

  /** One renderer is made per game and shared by every track's View (phones allow few WebGL contexts). */
  static makeRenderer(canvas: HTMLCanvasElement) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    return r;
  }

  constructor(renderer: THREE.WebGLRenderer, tr: Track) {
    this.tr = tr;
    this.look = LOOKS[tr.def.theme];
    this.renderer = renderer;
    const L = this.look;
    this.scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
    this.scene.add(new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI));
    const sun = new THREE.DirectionalLight(L.sun, L.sunI);
    sun.position.set(-300, 400, 200);
    this.scene.add(sun);
    this.smoke = new Particles(700, false, 260);
    this.glow = new Particles(900, true, 260);
    this.skids = new Skids(L.night ? 0x000000 : 0x1a1a1a, L.night ? 0.6 : 0.42);
    this.scene.add(this.skids.mesh, this.smoke.points, this.glow.points);
    this.buildSky();
    this.buildTrack();
    this.buildScenery();
  }

  private buildSky() {
    const L = this.look;
    const geo = new THREE.SphereGeometry(1500, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(L.skyTop) }, bottom: { value: new THREE.Color(L.skyBottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.08, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0); }',
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.renderOrder = -10;
    this.scene.add(sky);
    this.skyMesh = sky;
    if (L.night || this.tr.def.theme === 'desert') {
      // Stars
      const n = L.night ? 900 : 250;
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, e = rand(0.12, 1.4);
        p[i * 3] = Math.cos(a) * Math.cos(e) * 1400;
        p[i * 3 + 1] = Math.sin(e) * 1400;
        p[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 1400;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: L.night ? 0.9 : 0.5 }));
      sky.add(stars);
    }
    // Sun / moon disc
    const disc = new THREE.Sprite(new THREE.SpriteMaterial({
      map: canvasTex(128, 128, (g) => {
        const gr = g.createRadialGradient(64, 64, 10, 64, 64, 64);
        const c = L.night ? '230,230,255' : this.tr.def.theme === 'desert' ? '255,190,110' : '255,250,220';
        gr.addColorStop(0, `rgba(${c},1)`);
        gr.addColorStop(0.35, `rgba(${c},0.9)`);
        gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
      }),
      fog: false, depthWrite: false, transparent: true,
    }));
    const big = this.tr.def.theme === 'desert' ? 520 : 260;
    disc.scale.set(big, big, 1);
    disc.position.set(-700, this.tr.def.theme === 'desert' ? 120 : 650, 900);
    sky.add(disc);
  }
  skyMesh: THREE.Mesh | null = null;

  /** A strip along the track between two sideways offsets. */
  private ribbon(o1: number, h1: number, o2: number, h2: number, color: (i: number) => number, opts: { abs2?: boolean; uv?: boolean; mat?: THREE.Material } = {}) {
    const tr = this.tr, n = tr.n;
    const pos: number[] = [], col: number[] = [], uv: number[] = [];
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      // Don't stretch a strip across a ramp's cliff edge.
      const cliff = tr.py[i] - tr.py[j] > 1;
      const P = (k: number, o: number, h: number, abs: boolean) => [tr.px[k] - tr.tz[k] * o, abs ? h : (cliff && k === j ? tr.py[i] - 0.0 : tr.py[k]) + h, tr.pz[k] + tr.tx[k] * o];
      const a = P(i, o1, h1, false), b = P(i, o2, h2, !!opts.abs2), cc = P(j, o2, h2, !!opts.abs2), d = P(j, o1, h1, false);
      if (cliff) {
        // End the strip at the lip; the next sample starts low.
        d[1] = tr.py[i] + h1;
        if (!opts.abs2) cc[1] = tr.py[i] + h2;
      }
      pos.push(...a, ...b, ...cc, ...a, ...cc, ...d);
      c.setHex(color(i));
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
      if (opts.uv) {
        const v0 = (i * tr.step) / 12, v1 = ((i + 1) * tr.step) / 12;
        uv.push(0, v0, 1, v0, 1, v1, 0, v0, 1, v1, 0, v1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (opts.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, opts.mat ?? new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    this.scene.add(m);
    return m;
  }

  private buildTrack() {
    const tr = this.tr, L = this.look, hw = tr.hw;
    // Ground
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: L.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((tr.minX + tr.maxX) / 2, -0.02, (tr.minZ + tr.maxZ) / 2);
    this.scene.add(ground);
    // Ground patches for texture
    const patchG = new THREE.CircleGeometry(1, 7);
    patchG.rotateX(-Math.PI / 2);
    const patches = new THREE.InstancedMesh(patchG, new THREE.MeshLambertMaterial({ color: new THREE.Color(L.ground).offsetHSL(0, 0, L.night ? 0.03 : -0.05) }), 160);
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < 160; k++) {
      const s = rand(15, 60);
      m4.makeScale(s, 1, s * rand(0.5, 1));
      m4.setPosition(rand(tr.minX - 300, tr.maxX + 300), -0.01, rand(tr.minZ - 300, tr.maxZ + 300));
      patches.setMatrixAt(k, m4);
    }
    this.scene.add(patches);

    // Road with a painted texture
    const roadTex = canvasTex(128, 256, (g) => {
      g.fillStyle = L.road;
      g.fillRect(0, 0, 128, 256);
      for (let k = 0; k < 1400; k++) {
        const v = Math.random() * 40 - 20;
        g.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 260})`;
        g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
      }
      g.fillStyle = L.line;
      g.fillRect(62, 0, 4, 120); // dashed centre line
      g.globalAlpha = 0.8;
      g.fillRect(6, 0, 3, 256); // edge lines
      g.fillRect(119, 0, 3, 256);
    }, true);
    this.disposables.push(roadTex);
    const roadMat = new THREE.MeshLambertMaterial({ map: roadTex, side: THREE.DoubleSide });
    if (L.night) roadMat.emissive = new THREE.Color(0x1c1c34);
    this.ribbon(-hw, 0, hw, 0, () => 0xffffff, { uv: true, mat: roadMat });

    // Curbs: stripes every 4 m
    const curbEvery = Math.max(1, Math.round(4 / tr.step));
    const curbCol = (i: number) => (Math.floor(i / curbEvery) % 2 ? L.curb[0] : L.curb[1]);
    const curbMat = L.night ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : undefined;
    this.ribbon(hw, 0.04, hw - 1.1, 0.04, curbCol, { mat: curbMat });
    this.ribbon(-hw + 1.1, 0.04, -hw, 0.04, curbCol, { mat: curbMat });
    // Walls
    const wallEvery = Math.max(1, Math.round(6 / tr.step));
    const wallCol = (i: number) => (Math.floor(i / wallEvery) % 2 ? L.wall[0] : L.wall[1]);
    const wallMat = L.night ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }) : undefined;
    for (const s of [-1, 1]) {
      this.ribbon(s * (hw + 0.4), 0, s * (hw + 0.4), 1.1, wallCol, { mat: wallMat });
      this.ribbon(s * (hw + 0.4), 1.1, s * (hw + 0.9), 1.1, () => (L.night ? 0x201a33 : 0xe8e8e8));
      // Embankment down to the ground where the road is raised (hazard stripes on ramps).
      const rampy = (i: number) => {
        const j = (i + 1) % tr.n;
        return tr.py[i] - tr.py[j] > 1 || this.onRamp(i);
      };
      this.ribbon(s * (hw + 0.9), 1.1, s * (hw + 0.9 + 0.01), 0, (i) => (rampy(i) ? (Math.floor(i / 2) % 2 ? 0xffd23a : 0x222222) : L.skirt), { abs2: true });
    }
    // Ramp lips: a hazard-striped face where the road drops away.
    for (let i = 0; i < tr.n; i++) {
      const j = (i + 1) % tr.n;
      if (tr.py[i] - tr.py[j] > 1) {
        const tex = canvasTex(128, 32, (g) => {
          for (let k = 0; k < 8; k++) {
            g.fillStyle = k % 2 ? '#222' : '#ffd23a';
            g.beginPath();
            g.moveTo(k * 16, 32); g.lineTo(k * 16 + 16, 0); g.lineTo(k * 16 + 32, 0); g.lineTo(k * 16 + 16, 32);
            g.fill();
          }
        });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width + 1.8, tr.py[i]), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
        face.position.set(tr.px[i] + tr.tx[i] * 0.3, tr.py[i] / 2, tr.pz[i] + tr.tz[i] * 0.3);
        face.rotation.y = Math.atan2(tr.tx[i], tr.tz[i]);
        this.scene.add(face);
        // Arrows on the ramp itself
        const arrows = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width * 0.6, 10), new THREE.MeshBasicMaterial({ map: this.chevronTex('#ffd23a'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
        const back = (i - 8 + tr.n) % tr.n;
        arrows.position.set(tr.px[back], (tr.py[back] + tr.py[(back + 1) % tr.n]) / 2 + 0.06, tr.pz[back]);
        arrows.rotation.order = 'YXZ';
        arrows.rotation.y = Math.atan2(tr.tx[back], tr.tz[back]) + Math.PI;
        arrows.rotation.x = -Math.PI / 2 + Math.atan2(tr.py[i] - tr.py[(i - 10 + tr.n) % tr.n], 10 * tr.step) * -1;
        this.scene.add(arrows);
      }
    }

    // Start line + arch
    const s0 = 0;
    const startTex = canvasTex(256, 32, (g) => {
      for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
        g.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        g.fillRect(x * 16, y * 16, 16, 16);
      }
    });
    const line = new THREE.Mesh(new THREE.PlaneGeometry(tr.def.width, 2.4), new THREE.MeshLambertMaterial({ map: startTex, polygonOffset: true, polygonOffsetFactor: -1 }));
    line.rotation.order = 'YXZ';
    line.rotation.y = Math.atan2(tr.tx[s0], tr.tz[s0]);
    line.rotation.x = -Math.PI / 2;
    line.position.set(tr.px[s0], tr.py[s0] + 0.03, tr.pz[s0]);
    this.scene.add(line);
    const arch = new THREE.Group();
    const postMat = new THREE.MeshLambertMaterial({ color: 0x2a2d38 });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(1, 9, 1), postMat);
      post.position.set(s * (hw + 1.6), 4.5, 0);
      arch.add(post);
    }
    const bannerTex = canvasTex(1024, 128, (g) => {
      const gr = g.createLinearGradient(0, 0, 1024, 0);
      gr.addColorStop(0, '#ff2f6a');
      gr.addColorStop(0.5, '#ff9a2a');
      gr.addColorStop(1, '#ff2f6a');
      g.fillStyle = gr;
      g.fillRect(0, 0, 1024, 128);
      for (let x = 0; x < 64; x++) {
        g.fillStyle = x % 2 ? '#111' : '#fff';
        g.fillRect(x * 16, 0, 16, 12);
        g.fillStyle = x % 2 ? '#fff' : '#111';
        g.fillRect(x * 16, 116, 16, 12);
      }
      g.font = 'italic 900 78px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 10;
      g.strokeStyle = '#2a0a2a';
      g.strokeText('⚡ THUNDER DRIFT ⚡', 512, 68);
      g.fillStyle = '#fff6a0';
      g.fillText('⚡ THUNDER DRIFT ⚡', 512, 68);
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(tr.def.width + 4.4, 2.2, 0.5), [postMat, postMat, postMat, postMat, new THREE.MeshBasicMaterial({ map: bannerTex }), new THREE.MeshBasicMaterial({ map: bannerTex })]);
    banner.position.y = 8.4;
    arch.add(banner);
    arch.position.set(tr.px[s0], tr.py[s0], tr.pz[s0]);
    arch.rotation.y = Math.atan2(tr.tx[s0], tr.tz[s0]);
    this.scene.add(arch);
    // Grandstand with a crowd by the start
    const crowdTex = canvasTex(256, 64, (g) => {
      g.fillStyle = '#3a3f4f';
      g.fillRect(0, 0, 256, 64);
      const cols = ['#ff4d5a', '#ffd23f', '#3fa7ff', '#4fe08a', '#ffffff', '#ff8a2a', '#b56bff', '#f1c9a0'];
      for (let y = 0; y < 4; y++) for (let x = 0; x < 32; x++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.beginPath();
        g.arc(x * 8 + 4 + (y % 2) * 2, y * 16 + 6, 3, 0, Math.PI * 2);
        g.fill();
        g.fillRect(x * 8 + 1 + (y % 2) * 2, y * 16 + 9, 6, 6);
      }
    });
    crowdTex.wrapS = THREE.RepeatWrapping;
    crowdTex.repeat.set(3, 1);
    const standI = (tr.n - 25) % tr.n;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(60, 8, 8), [postMat, postMat, postMat, postMat, new THREE.MeshLambertMaterial({ map: crowdTex, emissive: L.night ? 0x333333 : 0x000000, emissiveMap: L.night ? crowdTex : null }), postMat]);
    const so = -(hw + 9);
    stand.position.set(tr.px[standI] - tr.tz[standI] * so, tr.py[standI] + 4, tr.pz[standI] + tr.tx[standI] * so);
    stand.rotation.y = Math.atan2(tr.tx[standI], tr.tz[standI]) - Math.PI / 2;
    stand.rotation.order = 'YXZ';
    stand.rotation.x = -0.35;
    this.scene.add(stand);

    // Boost pads
    for (const p of tr.pads) {
      const tex = this.chevronTex(L.night ? '#2ff0ff' : '#ffb02a');
      tex.wrapT = THREE.RepeatWrapping;
      this.padTex.push(tex);
      const pad = new THREE.Mesh(new THREE.PlaneGeometry(5, 8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
      const i = (p.i + 2) % tr.n;
      const off = p.side * hw * 0.5;
      pad.position.set(tr.px[i] - tr.tz[i] * off, tr.py[i] + 0.05, tr.pz[i] + tr.tx[i] * off);
      pad.rotation.order = 'YXZ';
      pad.rotation.y = Math.atan2(tr.tx[i], tr.tz[i]) + Math.PI;
      pad.rotation.x = -Math.PI / 2;
      this.scene.add(pad);
      const base = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 8.4), new THREE.MeshBasicMaterial({ color: 0x111122, polygonOffset: true, polygonOffsetFactor: -0.5 }));
      base.position.copy(pad.position).y -= 0.02;
      base.rotation.copy(pad.rotation);
      this.scene.add(base);
    }
  }

  onRamp(i: number) {
    const d = i * this.tr.step;
    return this.tr.def.ramps.some(([d0, l]) => d >= d0 && d <= d0 + l);
  }

  private chevronTex(color: string) {
    return canvasTex(64, 128, (g) => {
      g.clearRect(0, 0, 64, 128);
      g.strokeStyle = color;
      g.lineWidth = 11;
      g.lineCap = 'round';
      for (let k = 0; k < 2; k++) {
        const y = 20 + k * 64;
        g.beginPath();
        g.moveTo(8, y + 28);
        g.lineTo(32, y);
        g.lineTo(56, y + 28);
        g.stroke();
      }
    }, true);
  }

  /** Random spots near the road but never on it (or on another part of the loop). */
  private spots(count: number, near: number, far: number, clear: number) {
    const tr = this.tr, out: [number, number][] = [];
    let guard = 0;
    while (out.length < count && guard++ < count * 8) {
      const i = Math.floor(Math.random() * tr.n);
      const off = (Math.random() < 0.5 ? -1 : 1) * (tr.hw + near + Math.random() * (far - near));
      const x = tr.px[i] - tr.tz[i] * off, z = tr.pz[i] + tr.tx[i] * off;
      let ok = true;
      for (let k = 0; k < tr.n; k += 3) if ((tr.px[k] - x) ** 2 + (tr.pz[k] - z) ** 2 < (tr.hw + clear) ** 2) { ok = false; break; }
      if (ok) out.push([x, z]);
    }
    return out;
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, list: { x: number; y?: number; z: number; s: number; sy?: number; r?: number; color?: number }[]) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    list.forEach((it, k) => {
      e.set(0, it.r ?? Math.random() * Math.PI * 2, 0);
      q.setFromEuler(e);
      sv.set(it.s, it.sy ?? it.s, it.s);
      pv.set(it.x, it.y ?? 0, it.z);
      m4.compose(pv, q, sv);
      m.setMatrixAt(k, m4);
      if (it.color !== undefined) m.setColorAt(k, this.tmpC.setHex(it.color));
    });
    this.scene.add(m);
    return m;
  }

  private buildScenery() {
    const tr = this.tr, theme = tr.def.theme;
    const cx = (tr.minX + tr.maxX) / 2, cz = (tr.minZ + tr.maxZ) / 2;
    const rad = Math.max(tr.maxX - tr.minX, tr.maxZ - tr.minZ) / 2;
    const far = (n: number) => Array.from({ length: n }, () => {
      const a = Math.random() * Math.PI * 2, r = rad + rand(220, 650);
      return [cx + Math.cos(a) * r, cz + Math.sin(a) * r] as [number, number];
    });
    if (theme === 'meadow') {
      const trunk = new THREE.CylinderGeometry(0.35, 0.5, 3, 6).translate(0, 1.5, 0);
      const crown = mergeGeometries([new THREE.IcosahedronGeometry(2.6, 0).translate(0, 4.6, 0), new THREE.IcosahedronGeometry(1.9, 0).translate(1.2, 5.8, 0.4)])!;
      const trees = this.spots(380, 4, 70, 3).map(([x, z]) => ({ x, z, s: rand(0.8, 1.6), color: [0x3f9a3a, 0x4fb048, 0x2f8a3a, 0x6cbf3a][(Math.random() * 4) | 0] }));
      this.instanced(trunk, new THREE.MeshLambertMaterial({ color: 0x7a5230 }), trees);
      this.instanced(crown, new THREE.MeshLambertMaterial({ color: 0xffffff }), trees);
      const bush = new THREE.IcosahedronGeometry(1, 0);
      this.instanced(bush, new THREE.MeshLambertMaterial({ color: 0x4caa3a }), this.spots(200, 2.5, 30, 2).map(([x, z]) => ({ x, z, s: rand(0.7, 1.4), sy: rand(0.5, 0.9) })));
      const flower = new THREE.IcosahedronGeometry(0.35, 0);
      this.instanced(flower, new THREE.MeshLambertMaterial({ color: 0xffffff }), this.spots(400, 2, 25, 1.5).map(([x, z]) => ({ x, z, y: 0.25, s: 1, color: [0xff5a8a, 0xffe14a, 0xffffff, 0xb57aff][(Math.random() * 4) | 0] })));
      // Rolling hills far away
      const hill = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      this.instanced(hill, new THREE.MeshLambertMaterial({ color: 0x5fae45 }), far(40).map(([x, z]) => ({ x, z, s: rand(60, 140), sy: rand(25, 60) })));
      this.clouds(0xffffff);
    } else if (theme === 'desert') {
      const cactus = mergeGeometries([
        new THREE.CylinderGeometry(0.45, 0.5, 5, 8).translate(0, 2.5, 0),
        new THREE.CylinderGeometry(0.3, 0.3, 1.6, 6).rotateZ(Math.PI / 2).translate(0.9, 2.2, 0),
        new THREE.CylinderGeometry(0.3, 0.3, 1.8, 6).translate(1.6, 3, 0),
        new THREE.CylinderGeometry(0.28, 0.28, 1.2, 6).rotateZ(Math.PI / 2).translate(-0.7, 3, 0),
        new THREE.CylinderGeometry(0.28, 0.28, 1.4, 6).translate(-1.25, 3.6, 0),
      ])!;
      this.instanced(cactus, new THREE.MeshLambertMaterial({ color: 0x3f8a4a }), this.spots(220, 4, 70, 3).map(([x, z]) => ({ x, z, s: rand(0.8, 1.5) })));
      const rock = new THREE.DodecahedronGeometry(1, 0);
      this.instanced(rock, new THREE.MeshLambertMaterial({ color: 0xb8683a }), this.spots(220, 3, 60, 3).map(([x, z]) => ({ x, z, s: rand(0.8, 3.5), sy: rand(0.5, 1.2) })));
      // Mesas: flat-topped cliffs in layers
      const mesa = mergeGeometries([
        new THREE.CylinderGeometry(1, 1.15, 1, 9).translate(0, 0.5, 0),
        new THREE.CylinderGeometry(0.85, 1, 0.5, 9).translate(0, 1.25, 0),
      ])!;
      const mesas = [...far(30), ...this.spots(14, 60, 160, 50)];
      this.instanced(mesa, new THREE.MeshLambertMaterial({ color: 0xc4602e }), mesas.map(([x, z]) => ({ x, z, s: rand(25, 70), sy: rand(30, 90) })));
      this.instanced(new THREE.CylinderGeometry(1.02, 1.02, 0.08, 9), new THREE.MeshLambertMaterial({ color: 0xe8904a }), mesas.map(([x, z]) => ({ x, z, s: 0, sy: 0 })));
      this.clouds(0xffc2a0);
    } else if (theme === 'neon') {
      // Buildings with lit windows
      const winTex = canvasTex(64, 128, (g) => {
        g.fillStyle = '#000';
        g.fillRect(0, 0, 64, 128);
        for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) {
          if (Math.random() < 0.55) {
            g.fillStyle = ['#ffe6a0', '#9ff4ff', '#ff9ae6', '#ffffff'][(Math.random() * 4) | 0];
            g.fillRect(x * 16 + 4, y * 8 + 2, 8, 4);
          }
        }
      }, true);
      winTex.repeat.set(1, 1);
      const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
      const bmat = new THREE.MeshLambertMaterial({ color: 0x2a2a44, emissive: 0xffffff, emissiveMap: winTex, map: winTex });
      const near = this.spots(220, 8, 90, 7).map(([x, z]) => ({ x, z, s: rand(10, 22), sy: rand(15, 80), color: [0x3a3a66, 0x2a3a5a, 0x4a2a5a, 0x2a2a3a][(Math.random() * 4) | 0] }));
      const farB = far(80).map(([x, z]) => ({ x, z, s: rand(20, 45), sy: rand(40, 160), color: 0x2a2a4a }));
      this.instanced(box, bmat, [...near, ...farB]);
      // Neon rooftop strips
      const strip = new THREE.BoxGeometry(1.02, 0.03, 1.02).translate(0, 1, 0);
      this.instanced(strip, new THREE.MeshBasicMaterial({ color: 0xffffff }), near.map((b) => ({ ...b, color: [0xff2fd0, 0x2ff0ff, 0xffe14a, 0x7a5aff][(Math.random() * 4) | 0] })));
      // Street lamps along both sides
      const lamps: { x: number; z: number; s: number; r: number }[] = [];
      for (let i = 0; i < tr.n; i += Math.round(30 / tr.step)) {
        for (const s of [-1, 1]) {
          const o = s * (tr.hw + 2.2);
          lamps.push({ x: tr.px[i] - tr.tz[i] * o, z: tr.pz[i] + tr.tx[i] * o, s: 1, r: Math.atan2(tr.tx[i], tr.tz[i]) + (s > 0 ? Math.PI : 0) });
        }
      }
      const pole = mergeGeometries([new THREE.CylinderGeometry(0.15, 0.2, 8, 6).translate(0, 4, 0), new THREE.BoxGeometry(2.6, 0.2, 0.2).translate(-1.2, 8, 0)])!;
      const lampsM = this.instanced(pole, new THREE.MeshLambertMaterial({ color: 0x3a3a50 }), lamps);
      lampsM.instanceMatrix.needsUpdate = true;
      const bulbs = lamps.map((l) => ({ ...l }));
      this.instanced(new THREE.BoxGeometry(1, 0.25, 0.5).translate(-2.3, 7.85, 0), new THREE.MeshBasicMaterial({ color: 0xbff8ff }), bulbs);
      // Light pools on the road
      const pool = new THREE.CircleGeometry(4.5, 16).rotateX(-Math.PI / 2);
      const poolMat = new THREE.MeshBasicMaterial({ color: 0x4a6aa0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
      const pools: { x: number; z: number; y: number; s: number }[] = [];
      for (let i = 0; i < tr.n; i += Math.round(30 / tr.step)) for (const s of [-1, 1]) {
        const o = s * (tr.hw - 2.5);
        pools.push({ x: tr.px[i] - tr.tz[i] * o, z: tr.pz[i] + tr.tx[i] * o, y: tr.py[i] + 0.05, s: 1 });
      }
      this.instanced(pool, poolMat, pools);
      // Neon arches over the road
      for (let i = 60; i < tr.n - 20; i += Math.round(160 / tr.step)) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(tr.hw + 2, 0.35, 6, 32, Math.PI), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff2fd0 : 0x2ff0ff }));
        ring.position.set(tr.px[i], tr.py[i], tr.pz[i]);
        ring.rotation.y = Math.atan2(tr.tx[i], tr.tz[i]);
        this.scene.add(ring);
      }
    } else {
      // Snowy pines
      const pine = mergeGeometries([
        new THREE.CylinderGeometry(0.3, 0.4, 2, 6).translate(0, 1, 0),
        new THREE.ConeGeometry(2.4, 3.6, 7).translate(0, 3.2, 0),
        new THREE.ConeGeometry(1.9, 3, 7).translate(0, 5, 0),
        new THREE.ConeGeometry(1.3, 2.6, 7).translate(0, 6.7, 0),
      ])!;
      const snowCap = mergeGeometries([
        new THREE.ConeGeometry(1.0, 1.2, 7).translate(0, 7.5, 0),
        new THREE.CylinderGeometry(1.95, 2.4, 0.4, 7).translate(0, 1.6, 0),
      ])!;
      const pines = this.spots(400, 4, 80, 3).map(([x, z]) => ({ x, z, s: rand(0.8, 1.7) }));
      this.instanced(pine, new THREE.MeshLambertMaterial({ color: 0x245c43 }), pines);
      this.instanced(snowCap, new THREE.MeshLambertMaterial({ color: 0xffffff }), pines);
      const rock = new THREE.DodecahedronGeometry(1, 0);
      this.instanced(rock, new THREE.MeshLambertMaterial({ color: 0x8a96a6 }), this.spots(120, 3, 50, 3).map(([x, z]) => ({ x, z, s: rand(0.8, 3), sy: rand(0.5, 1.1) })));
      // Mountains with snowy tops
      const mtn = new THREE.ConeGeometry(1, 1, 7);
      const peaks = far(40).map(([x, z]) => ({ x, z, s: rand(80, 180), sy: rand(120, 260) }));
      this.instanced(mtn.clone().translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x7d8ea6 }), peaks);
      this.instanced(mtn.clone().scale(0.42, 0.42, 0.42).translate(0, 0.79 + 0.0, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), peaks);
      // Falling snow around the camera
      const n = 1500;
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { p[i * 3] = rand(-60, 60); p[i * 3 + 1] = rand(0, 40); p[i * 3 + 2] = rand(-60, 60); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.9, depthWrite: false }));
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
      this.clouds(0xffffff);
    }
  }

  private clouds(color: number) {
    const tr = this.tr;
    const g = mergeGeometries([
      new THREE.IcosahedronGeometry(1, 1).scale(1.4, 0.7, 1),
      new THREE.IcosahedronGeometry(0.8, 1).translate(1.2, 0.1, 0.2),
      new THREE.IcosahedronGeometry(0.9, 1).translate(-1.1, 0.05, -0.1),
    ])!;
    const list = Array.from({ length: 30 }, () => ({ x: rand(tr.minX - 600, tr.maxX + 600), y: rand(120, 220), z: rand(tr.minZ - 600, tr.maxZ + 600), s: rand(14, 30) }));
    const m = this.instanced(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, fog: false }), list);
    m.renderOrder = -5;
  }

  addCar(car: Car) {
    const m = buildCarModel(car.def, car.color);
    this.scene.add(m.group);
    const v: CarView = { car, root: m.group, body: m.body, wheels: m.wheels, fronts: m.fronts, tail: m.tail, flames: m.flames, flameMat: m.flameMat, lastWheel: null, smokeT: 0 };
    if (!car.player) {
      v.tag = nameTag(car.name, car.color);
      m.group.add(v.tag);
    }
    if (this.look.night) {
      // Headlight beams on the road at night
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(4, 14), new THREE.MeshBasicMaterial({
        map: canvasTex(64, 128, (g) => {
          const gr = g.createLinearGradient(0, 128, 0, 0);
          gr.addColorStop(0, 'rgba(255,250,210,0.5)');
          gr.addColorStop(1, 'rgba(255,250,210,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.moveTo(24, 128); g.lineTo(40, 128); g.lineTo(64, 0); g.lineTo(0, 0);
          g.fill();
        }),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
      }));
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.08, car.def.len / 2 + 7);
      m.group.add(beam);
    }
    this.cars.push(v);
    return v;
  }

  addCoins(coins: Coin[]) {
    const geo = new THREE.CylinderGeometry(0.75, 0.75, 0.18, 18).rotateX(Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffd23a, emissive: 0x8a5a00 });
    const star = new THREE.MeshBasicMaterial({ color: 0xfff6c0 });
    const starG = new THREE.CircleGeometry(0.35, 5);
    for (const c of coins) {
      const m = new THREE.Mesh(geo, mat);
      const s1 = new THREE.Mesh(starG, star);
      s1.position.z = 0.1;
      const s2 = s1.clone();
      s2.position.z = -0.1;
      s2.rotation.y = Math.PI;
      m.add(s1, s2);
      m.position.set(c.x, c.y, c.z);
      this.scene.add(m);
      this.coins.push({ coin: c, mesh: m });
    }
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const scale = h * this.renderer.getPixelRatio() * 0.5;
    (this.smoke.points.material as THREE.ShaderMaterial).uniforms.uScale.value = scale;
    (this.glow.points.material as THREE.ShaderMaterial).uniforms.uScale.value = scale;
  }

  /** Move the car models, make smoke and sparks. */
  updateCars(race: Race, dt: number, time: number) {
    const tr = this.tr;
    const white = this.tmpC;
    for (const v of this.cars) {
      const c = v.car;
      v.root.position.set(c.x, c.y, c.z);
      // Pitch from the road slope, or from flying.
      const a = (c.idx + 2) % tr.n, b = (c.idx - 2 + tr.n) % tr.n;
      let pitch = Math.atan2(tr.py[a] - tr.py[b], 4 * tr.step);
      if (Math.abs(tr.py[a] - tr.py[b]) > 1.5) pitch = 0;
      if (c.air && c.airT > 0.15) pitch = Math.max(-0.5, Math.min(0.4, Math.atan2(c.vy, Math.max(10, c.speed)) * 0.6));
      v.root.rotation.order = 'YXZ';
      v.root.rotation.y = c.h;
      v.root.rotation.x += (-pitch - v.root.rotation.x) * Math.min(1, dt * 10);
      // Body roll and drift lean
      const roll = c.drift !== 0 ? c.drift * 0.09 : -c.steer * Math.min(1, c.speed / 50) * 0.05;
      v.body.rotation.z += (roll - v.body.rotation.z) * Math.min(1, dt * 8);
      v.body.rotation.x = c.braking && c.speed > 2 ? 0.03 : 0;
      const spin = (c.speed * dt) / 0.42;
      for (const w of v.wheels) w.rotation.x += spin;
      for (const f of v.fronts) f.rotation.y = -c.steer * 0.45 + (c.drift !== 0 ? c.drift * 0.25 : 0);
      // Flames
      const boosting = c.boostT > 0 || c.nitroOn;
      for (const f of v.flames) {
        f.visible = boosting;
        if (boosting) f.scale.set(1, 1, 1.2 + Math.random() * 1.6);
      }
      if (boosting) v.flameMat.color.set(c.nitroOn ? '#5ad8ff' : c.boostLvl > 0 ? DRIFT_COLORS[c.boostLvl] : '#ff9a2a');
      v.tail.emissiveIntensity = c.braking ? 2.2 : 0.6;
      if (v.tag) {
        const dc = Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z);
        v.tag.visible = dc > 14 && dc < 90;
      }

      // Rear wheel positions for skids and smoke
      const fx = Math.sin(c.h), fz = Math.cos(c.h), rx = -Math.cos(c.h), rz = Math.sin(c.h);
      const back = -c.def.len * 0.32, side = c.def.wid / 2 - 0.12;
      const wheels: [number, number, number][] = [-1, 1].map((s) => [c.x + fx * back + rx * side * s, c.y + 0.04, c.z + fz * back + rz * side * s]);
      const sliding = !c.air && c.speed > 8 && (c.drift !== 0 || Math.abs(c.slip) > 4.5);
      if (sliding && v.lastWheel) for (let k = 0; k < 2; k++) this.skids.add(v.lastWheel[k][0], v.lastWheel[k][1], v.lastWheel[k][2], wheels[k][0], wheels[k][1], wheels[k][2], 0.17);
      v.lastWheel = sliding ? wheels : null;
      if (time < 0) continue;
      v.smokeT -= dt;
      if (sliding && v.smokeT <= 0) {
        v.smokeT = 0.03;
        const sc = this.tr.def.theme === 'snow' ? 0xffffff : this.tr.def.theme === 'desert' ? 0xe8c09a : 0xdddddd;
        for (const w of wheels) this.smoke.emit(w[0], w[1] + 0.3, w[2], rand(-1, 1) - fx * 2, rand(1, 2.5), rand(-1, 1) - fz * 2, rand(0.6, 1.1), 1.0, rand(3.5, 5.5), white.setHex(sc), 0.45);
      }
      if (c.drift !== 0 && !c.air) {
        // Sparks show the drift charge colour.
        const col = white.set(DRIFT_COLORS[c.driftLvl]);
        const nSp = c.driftLvl === 0 ? 1 : 3;
        for (let k = 0; k < nSp; k++) {
          const w = wheels[c.drift > 0 ? 0 : 1];
          this.glow.emit(w[0], w[1] + 0.15, w[2], rand(-3, 3) - fx * 6 - rx * c.drift * 3, rand(2, 5), rand(-3, 3) - fz * 6 - rz * c.drift * 3, rand(0.15, 0.35), c.driftLvl ? 0.55 : 0.3, 0.05, col, 1, 12);
        }
      }
      if (boosting) {
        const col = white.set(c.nitroOn ? '#5ad8ff' : c.boostLvl > 0 ? DRIFT_COLORS[c.boostLvl] : '#ff9a2a');
        for (const s of [-1, 1]) {
          const ex = c.x - fx * (c.def.len / 2 + 0.4) + rx * c.def.wid * 0.22 * s, ez = c.z - fz * (c.def.len / 2 + 0.4) + rz * c.def.wid * 0.22 * s;
          this.glow.emit(ex, c.y + 0.5, ez, c.vx * 0.6 - fx * 6 + rand(-1, 1), rand(0, 1.5), c.vz * 0.6 - fz * 6 + rand(-1, 1), rand(0.15, 0.3), 0.9, 0.1, col, 0.9);
        }
      }
    }
    // Coins spin and hide while taken
    for (const k of this.coins) {
      k.mesh.visible = k.coin.takenT <= 0;
      k.mesh.rotation.y = time * 3 + k.coin.i * 0.3;
      k.mesh.position.y = k.coin.y + Math.sin(time * 3 + k.coin.i) * 0.2;
    }
    for (const t of this.padTex) t.offset.y = (t.offset.y + dt * 1.6) % 1;
  }

  burst(x: number, y: number, z: number, color: string, n: number, speed: number, glow = true) {
    const c = this.tmpC.set(color);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * rand(0.4, 1);
      const r = Math.sqrt(1 - u * u);
      (glow ? this.glow : this.smoke).emit(x, y, z, Math.cos(a) * r * s, Math.abs(u) * s + 2, Math.sin(a) * r * s, rand(0.3, 0.7), glow ? 0.6 : 2.5, glow ? 0.05 : 5, c, 1, glow ? 14 : 0);
    }
  }

  /** Chase camera behind `c`, or a slow orbit for menus. */
  updateCamera(c: Car, dt: number, mode: 'chase' | 'orbit' | 'intro', t: number) {
    const fx = Math.sin(c.h), fz = Math.cos(c.h);
    const boosting = c.boostT > 0 || c.nitroOn;
    const want = new THREE.Vector3(), look = new THREE.Vector3();
    if (mode === 'orbit') {
      const a = t * 0.25;
      want.set(c.x + Math.sin(a) * 9, c.y + 2.6, c.z + Math.cos(a) * 9);
      look.set(c.x, c.y + 0.9, c.z);
      this.camPos.copy(want);
      this.camLook.copy(look);
      this.camInit = false;
    } else if (mode === 'intro') {
      // Swing round from the front of the car to behind it during the countdown.
      const k = Math.min(1, Math.max(0, t));
      const e = k * k * (3 - 2 * k);
      const ang = c.h + Math.PI * (1 - e) * 0.9 + 0.0001;
      const dist = 7 + e * 2.5;
      want.set(c.x - Math.sin(ang) * dist, c.y + 1.6 + e * 2, c.z - Math.cos(ang) * dist);
      look.set(c.x + fx * e * 6, c.y + 1, c.z + fz * e * 6);
      this.camPos.copy(want);
      this.camLook.copy(look);
      this.camInit = false;
    } else {
      // Look a little into the slide so drifts feel wide. Only the camera's angle is smoothed, never
      // its distance, so it can't fall behind the car at high speed.
      const vh = Math.atan2(c.vx, c.vz);
      const sp = Math.hypot(c.vx, c.vz);
      const camH = sp > 5 ? c.h + Math.atan2(Math.sin(vh - c.h), Math.cos(vh - c.h)) * 0.35 : c.h;
      if (!this.camInit) {
        this.camYaw = camH;
        this.camY = c.y + 3.3;
        this.camInit = true;
      }
      this.camYaw += Math.atan2(Math.sin(camH - this.camYaw), Math.cos(camH - this.camYaw)) * Math.min(1, dt * 6);
      this.camY += (c.y + 3.3 - this.camY) * Math.min(1, dt * 5);
      const bx = Math.sin(this.camYaw), bz = Math.cos(this.camYaw);
      this.camDist += (8.5 + Math.min(1, sp / 70) * 1.5 + (boosting ? 1.3 : 0) - this.camDist) * Math.min(1, dt * 3);
      this.camPos.set(c.x - bx * this.camDist, this.camY, c.z - bz * this.camDist);
      look.set(c.x + fx * 6, c.y + 1.3, c.z + fz * 6);
      this.camLook.lerp(look, 1 - Math.exp(-dt * 14));
      // Never sink below the road under the camera
      if (this.camPos.y < c.y + 1.5) this.camPos.y = c.y + 1.5;
    }
    this.camera.position.copy(this.camPos);
    if (this.shake > 0) {
      this.camera.position.x += rand(-1, 1) * this.shake;
      this.camera.position.y += rand(-1, 1) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 2.5);
    }
    this.camera.lookAt(this.camLook);
    const fov = 66 + Math.min(1, Math.max(0, c.speed) / 70) * 8 + (boosting ? 12 : 0);
    this.fov += (fov - this.fov) * Math.min(1, dt * 4);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    if (this.snow) {
      this.snow.position.set(this.camera.position.x, this.camera.position.y - 15, this.camera.position.z);
      const p = this.snow.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) - dt * 4;
        if (y < 0) y += 40;
        p.setY(i, y);
        p.setX(i, ((p.getX(i) + dt * 1.5 + 60) % 120) - 60);
      }
      p.needsUpdate = true;
    }
    if (this.skyMesh) this.skyMesh.position.copy(this.camera.position);
  }

  render(dt: number) {
    this.smoke.update(dt);
    this.glow.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const mm = x as THREE.MeshBasicMaterial;
        mm.map?.dispose();
        mm.dispose();
      }
    });
    for (const d of this.disposables) d.dispose();
    shadowMatCached = null;
  }
}
