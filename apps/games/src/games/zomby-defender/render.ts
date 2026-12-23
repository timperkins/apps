// Zomby Defender drawing with three.js: a blocky island (one InstancedMesh per block type per 16 x 16 chunk, only the
// blocks you can see, rebuilt when a block is mined), the Mob Heart, our own mobs (Groaner, Rattlebones, Fizzlump,
// Brewbeak, Blinkstalk, Rumblor), players drawn like My Character, the Giant Head and Stompy Shoes bosses, and effects.
import * as THREE from 'three';
import { onScreen, type AimPoint } from '../../hub/mods/aim';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { shade, type Character } from '../../hub/character';
import { BL, BLOCK_TYPES, CHUNK, CHUNKS, HALF, HEART, KINDS, YMAX, idx, type World } from './sim';

export interface Shown {
  id: number; kind: number; name: string; me: boolean; human: boolean;
  x: number; y: number; z: number; yaw: number; pitch: number;
  hp: number; max: number; swing: number; dead: boolean; flags: number; look: Character;
}

const BLOCK_COLOR: Record<number, number> = {
  [BL.grass]: 0xffffff, [BL.dirt]: 0x8a5a33, [BL.stone]: 0x8d9198, [BL.bedrock]: 0x34343a, [BL.log]: 0x6e4a26,
  [BL.leaves]: 0x3f8f3a, [BL.gem]: 0xffffff, [BL.power]: 0xffffff, [BL.brick]: 0x9a4f3c,
};
export const blockColor = (t: number) => (t === BL.grass ? 0x5cb247 : t === BL.gem ? 0x8d9198 : t === BL.power ? 0x8d9198 : BLOCK_COLOR[t] ?? 0x888888);

/** A box whose faces have their own colors: [+x, -x, +y, -y, +z, -z]. Optionally the sides fade to `topEdge` at the top. */
function colorBox(w: number, h: number, d: number, faces: number[], topEdge?: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const cols = new Float32Array(pos.count * 3);
  const c = new THREE.Color(), e = new THREE.Color(topEdge ?? 0);
  for (let i = 0; i < pos.count; i++) {
    const f = Math.floor(i / 4);
    c.setHex(faces[f]);
    if (topEdge !== undefined && f !== 2 && f !== 3 && pos.getY(i) > 0) c.copy(e);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}
const solidBox = (w: number, h: number, d: number, color: number) => colorBox(w, h, d, [color, color, color, color, color, color]);

function oreGeo(spot: number) {
  const parts = [solidBox(1, 1, 1, 0x8d9198)];
  const r = [[0.3, 0.2, 0.51], [-0.25, -0.2, 0.51], [0.51, 0.25, -0.2], [0.51, -0.3, 0.2], [-0.51, 0.1, 0.25], [-0.2, 0.51, -0.2], [0.25, 0.51, 0.2], [0.1, -0.1, -0.51], [-0.51, -0.3, -0.25]];
  for (const [x, y, z] of r) parts.push(solidBox(0.22, 0.22, 0.22, spot).translate(x * 0.98, y * 0.98, z * 0.98));
  return mergeGeometries(parts)!;
}

interface Fx { obj: THREE.Object3D; life: number; max: number; kind: 'boom' | 'shot' | 'bit' | 'ring' | 'float'; vx?: number; vy?: number; vz?: number; grow?: number }

interface Avatar {
  kind: number;
  g: THREE.Group; inner: THREE.Group; arm: THREE.Object3D | null; legs: THREE.Object3D[]; key: string;
  tag: THREE.Sprite | null; bar: THREE.Group; barFill: THREE.Mesh; held: THREE.Group | null; heldBlaster: boolean;
  swing: number; swingT: number; pos: THREE.Vector3; yaw: number; walk: number; glow: THREE.Mesh | null; extra: THREE.Object3D[];
}

const hex = (h: string) => parseInt(h.slice(1), 16);

export class View {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
  firstPerson = false;
  private chunks = new Map<number, { g: THREE.Group; v: number }>();
  private seed = -1;
  private geos = new Map<string, THREE.BufferGeometry>();
  private mats: THREE.Material[] = [];
  private blockMat: THREE.MeshLambertMaterial;
  private avatars = new Map<number, Avatar>();
  private fx: Fx[] = [];
  private projMeshes: THREE.Mesh[] = [];
  private heart: THREE.Group;
  private heartMesh: THREE.Mesh;
  private heartFlash = 0;
  private target: THREE.LineSegments;
  private textures: THREE.Texture[] = [];
  private time = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    // a purple dusk: the mobs' favorite time
    this.scene.background = new THREE.Color(0x7a78c8);
    this.scene.fog = new THREE.Fog(0x7a78c8, 45, 120);
    this.scene.add(new THREE.HemisphereLight(0xe6e0ff, 0x4a4a3a, 1.55));
    const sun = new THREE.DirectionalLight(0xffd8b0, 1.5);
    sun.position.set(30, 60, 20);
    this.scene.add(sun);
    this.blockMat = this.mat(new THREE.MeshLambertMaterial({ vertexColors: true }));
    // the sea around the island
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), this.mat(new THREE.MeshLambertMaterial({ color: 0x3a5fa8 })));
    sea.position.y = 2.6;
    this.scene.add(sea);
    // a moon
    const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14), this.mat(new THREE.MeshBasicMaterial({ color: 0xfff6c0, fog: false })));
    moon.position.set(-80, 70, -120);
    this.scene.add(moon);
    // the Mob Heart
    this.heart = new THREE.Group();
    this.heart.position.set(HEART.x, HEART.y, HEART.z);
    const heartMat = this.mat(new THREE.MeshLambertMaterial({ color: 0x5a2a7a, emissive: 0x20c060, emissiveIntensity: 0.1 }));
    this.heartMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), heartMat);
    this.heartMesh.scale.set(1.05, 1.4, 1.05);
    this.heartMesh.position.y = 1.35;
    this.heart.add(this.heartMesh);
    const spotMat = this.mat(new THREE.MeshLambertMaterial({ color: 0x9a5ae0, emissive: 0x6a2aa0, emissiveIntensity: 0.6 }));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, y = 0.6 + (i % 3) * 0.6;
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.18 + (i % 2) * 0.08, 8, 6), spotMat);
      const rr = Math.sqrt(Math.max(0, 1 - ((y - 1.35) / 1.4) ** 2)) * 1.02;
      s.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      this.heart.add(s);
    }
    const label = this.label('MOB HEART', '#c8ffd8', 512, 96, '900 64px system-ui');
    label.position.y = 4;
    label.scale.multiplyScalar(0.3);
    this.heart.add(label);
    this.scene.add(this.heart);
    // the outline on the block you're about to mine
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    this.target = new THREE.LineSegments(edges, this.mat(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })));
    this.target.visible = false;
    this.scene.add(this.target);
    this.resize();
  }

  private mat<T extends THREE.Material>(m: T) { this.mats.push(m); return m; }
  private geo(name: string, make: () => THREE.BufferGeometry) {
    let g = this.geos.get(name);
    if (!g) { g = make(); this.geos.set(name, g); }
    return g;
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private label(text: string, color: string, w = 256, h = 64, font = 'bold 40px system-ui', keep = true) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d')!;
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 8;
    c.strokeStyle = 'rgba(0,0,0,.75)';
    c.strokeText(text, w / 2, h / 2);
    c.fillStyle = color;
    c.fillText(text, w / 2, h / 2);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true });
    if (keep) { this.mat(sm); this.textures.push(tex); }
    const sp = new THREE.Sprite(sm);
    sp.scale.set(w / 64, h / 64, 1);
    return sp;
  }

  // ---------- the island ----------
  private blockGeo(t: number) {
    if (t === BL.grass) return this.geo('grass', () => colorBox(1, 1, 1, [0x7a5a36, 0x7a5a36, 0x5cb247, 0x7a5a36, 0x7a5a36, 0x7a5a36], 0x4f9a3c));
    if (t === BL.gem) return this.geo('gem', () => oreGeo(0x3ef0e0));
    if (t === BL.power) return this.geo('power', () => oreGeo(0xff4ad8));
    if (t === BL.log) return this.geo('log', () => colorBox(1, 1, 1, [0x6e4a26, 0x6e4a26, 0xb08a58, 0xb08a58, 0x6e4a26, 0x6e4a26]));
    return this.geo(`b${t}`, () => solidBox(1, 1, 1, BLOCK_COLOR[t] ?? 0x888888));
  }

  private buildChunk(w: World, c: number) {
    const cx0 = (c % CHUNKS) * CHUNK - HALF, cz0 = Math.floor(c / CHUNKS) * CHUNK - HALF;
    const lists: number[][] = Array.from({ length: BLOCK_TYPES }, () => []);
    const clear = (x: number, y: number, z: number) => {
      const t = w.get(x, y, z);
      return t === BL.air || t === BL.leaves || t === BL.heart;
    };
    for (let x = cx0; x < cx0 + CHUNK; x++) for (let z = cz0; z < cz0 + CHUNK; z++) for (let y = 0; y < YMAX; y++) {
      const t = w.b[idx(x, y, z)];
      if (t === BL.air || t === BL.heart) continue;
      if (t !== BL.leaves && !(clear(x + 1, y, z) || clear(x - 1, y, z) || clear(x, y + 1, z) || (y > 0 && clear(x, y - 1, z)) || clear(x, y, z + 1) || clear(x, y, z - 1))) continue;
      lists[t].push(x, y, z);
    }
    const g = new THREE.Group();
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    for (let t = 1; t < BLOCK_TYPES; t++) {
      const ks = lists[t];
      if (!ks.length) continue;
      const im = new THREE.InstancedMesh(this.blockGeo(t), this.blockMat, ks.length / 3);
      for (let i = 0; i < ks.length; i += 3) {
        const x = ks[i], y = ks[i + 1], z = ks[i + 2];
        m4.makeTranslation(x + 0.5, y + 0.5, z + 0.5);
        im.setMatrixAt(i / 3, m4);
        const n = ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) >>> 0;
        const v = 0.93 + ((n % 100) / 100) * 0.12;
        col.setRGB(v, v, v);
        if (t === BL.leaves) col.setRGB(v * 0.95, v, v * 0.9);
        im.setColorAt(i / 3, col);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      g.add(im);
    }
    return g;
  }

  private dropChunk(g: THREE.Group) {
    this.scene.remove(g);
    g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
  }

  /** Rebuilds the chunks whose blocks changed (a few per frame, so mining stays smooth). */
  syncWorld(w: World) {
    if (w.seed !== this.seed) {
      for (const c of this.chunks.values()) this.dropChunk(c.g);
      this.chunks.clear();
      this.seed = w.seed;
    }
    let built = 0;
    for (let c = 0; c < CHUNKS * CHUNKS; c++) {
      const cur = this.chunks.get(c);
      if (cur && cur.v === w.chunkVer[c]) continue;
      if (cur && built >= 3) continue;
      if (cur) this.dropChunk(cur.g);
      const g = this.buildChunk(w, c);
      this.scene.add(g);
      this.chunks.set(c, { g, v: w.chunkVer[c] });
      built++;
    }
  }

  setTarget(at: [number, number, number] | null) {
    this.target.visible = !!at;
    if (at) this.target.position.set(at[0] + 0.5, at[1] + 0.5, at[2] + 0.5);
  }

  setHeart(hp: number, max: number) {
    const m = this.heartMesh.material as THREE.MeshLambertMaterial;
    const k = Math.max(0, Math.min(1, hp / max));
    m.color.setHex(0x5a2a7a).lerp(new THREE.Color(0x3a3440), 1 - k);
    const pulse = 0.12 + Math.sin(this.time * (2 + (1 - k) * 6)) * 0.08;
    m.emissive.setHex(this.heartFlash > 0 ? 0xff3030 : 0x20c060);
    m.emissiveIntensity = this.heartFlash > 0 ? 0.7 : pulse;
    this.heart.visible = hp > 0;
  }

  // ---------- effects ----------
  private bitMats = new Map<number, THREE.Material>();
  debris(x: number, y: number, z: number, color: number, n = 6) {
    let m = this.bitMats.get(color);
    if (!m) { m = this.mat(new THREE.MeshLambertMaterial({ color })); this.bitMats.set(color, m); }
    const g = this.geo('bit', () => new THREE.BoxGeometry(0.2, 0.2, 0.2));
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(g, m);
      b.position.set(x + 0.5 + (Math.random() - 0.5) * 0.7, y + 0.5 + (Math.random() - 0.5) * 0.7, z + 0.5 + (Math.random() - 0.5) * 0.7);
      this.scene.add(b);
      this.fx.push({ obj: b, life: 0.9, max: 0.9, kind: 'bit', vx: (Math.random() - 0.5) * 5, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 5 });
    }
  }

  boom(x: number, y: number, z: number, r: number, color = 0xffa030) {
    const m = new THREE.Mesh(this.geo('ball', () => new THREE.SphereGeometry(1, 16, 12)), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    m.position.set(x, y, z);
    m.scale.setScalar(r * 0.3);
    this.scene.add(m);
    this.fx.push({ obj: m, life: 0.5, max: 0.5, kind: 'boom', grow: r });
  }

  ring(x: number, y: number, z: number, color: number, r = 0.6) {
    const m = new THREE.Mesh(this.geo('ring', () => new THREE.TorusGeometry(1, 0.08, 6, 28).rotateX(Math.PI / 2)), new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    this.scene.add(m);
    this.fx.push({ obj: m, life: 0.55, max: 0.55, kind: 'ring', grow: r });
  }

  shot(a: number[], b: number[], color = 0xfff3a0) {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])]);
    const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true }));
    this.scene.add(l);
    this.fx.push({ obj: l, life: 0.18, max: 0.18, kind: 'shot' });
  }

  /** A number (or word) that floats up and fades. */
  float(x: number, y: number, z: number, text: string, color: string) {
    const s = this.label(text, color, 256, 64, 'bold 44px system-ui', false);
    s.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    s.scale.multiplyScalar(0.3);
    this.scene.add(s);
    this.fx.push({ obj: s, life: 0.9, max: 0.9, kind: 'float' });
  }

  heartHit() { this.heartFlash = 0.15; }

  // ---------- characters ----------
  private part(parent: THREE.Object3D, w: number, h: number, d: number, c: number, x: number, y: number, z: number, emissive = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color: c, emissive, emissiveIntensity: emissive ? 1 : 0 }));
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  /** A pivot for an arm or leg, hanging from (x, y, z). */
  private limb(parent: THREE.Object3D, w: number, h: number, d: number, c: number, x: number, y: number, z: number) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    this.part(g, w, h, d, c, 0, -h / 2, 0);
    parent.add(g);
    return g;
  }

  /** A player, drawn from their My Character look (like the other blocky games here). */
  private personModel(root: THREE.Group, c: Character, held: 'sword' | 'bow') {
    const P = (w: number, h: number, d: number, col: number, x: number, y: number, z: number) => this.part(root, w, h, d, col, x, y, z);
    const sk = hex(c.skin), shirt = hex(c.shirtColor), pants = hex(c.pantsColor), hair = hex(c.hairColor), hat = hex(c.hatColor);
    const shortLegs = c.pants === 'shorts' || c.pants === 'skirt';
    const legs: THREE.Object3D[] = [];
    for (const x of [-0.13, 0.13]) {
      const leg = this.limb(root, 0.22, 0.7, 0.25, shortLegs ? sk : pants, x, 0.7, 0);
      if (shortLegs) this.part(leg, 0.23, 0.3, 0.26, pants, 0, -0.14, 0);
      this.part(leg, 0.24, 0.12, 0.32, hex(c.shoes), 0, -0.64, 0.03);
      legs.push(leg);
    }
    if (c.pants === 'skirt') P(0.6, 0.3, 0.38, pants, 0, 0.62, 0);
    P(0.55, 0.6, 0.32, shirt, 0, 1.0, 0);
    if (c.shirt === 'stripes') for (const y of [0.82, 1.0, 1.18]) P(0.56, 0.06, 0.33, hex(shade(c.shirtColor, 0.35)), 0, y, 0);
    if (c.shirt === 'jacket' || c.shirt === 'suit') P(0.06, 0.6, 0.33, c.shirt === 'suit' ? 0xffffff : hex(shade(c.shirtColor, -0.3)), 0, 1.0, 0.005);
    if (c.pants === 'overalls') { P(0.5, 0.3, 0.33, pants, 0, 0.85, 0); P(0.08, 0.3, 0.33, pants, -0.17, 1.12, 0); P(0.08, 0.3, 0.33, pants, 0.17, 1.12, 0); }
    this.headModel(root, c, 1.55, 1);
    if (c.cape !== 'none') { const h = c.cape === 'long' ? 1.15 : 0.8; P(0.6, h, 0.04, hex(c.capeColor), 0, 1.3 - h / 2, -0.2); }
    const sleeve = c.shirt === 'tank' ? sk : shirt;
    const left = this.limb(root, 0.16, 0.6, 0.18, sleeve, -0.36, 1.28, 0);
    legs.push(left);
    const arm = this.limb(root, 0.16, 0.6, 0.18, sleeve, 0.36, 1.28, 0);
    this.part(arm, 0.15, 0.1, 0.17, sk, 0, -0.62, 0);
    const h = new THREE.Group();
    h.position.set(0, -0.62, 0.05);
    if (held === 'sword') {
      this.part(h, 0.06, 0.12, 0.85, 0xdfe6ee, 0, 0, 0.5);
      this.part(h, 0.3, 0.06, 0.06, 0x8a6a2a, 0, 0, 0.08);
    } else {
      this.part(h, 0.05, 0.9, 0.06, 0x8a5a2b, 0, 0, 0.15);
      this.part(h, 0.02, 0.86, 0.02, 0xeeeeee, 0, 0, 0.05);
    }
    arm.add(h);
    return { arm, legs, held: h };
  }

  /** A blocky head from a look; size 1 is a normal head. Used for players and the Giant Head boss. */
  private headModel(root: THREE.Object3D, c: Character, y: number, s: number) {
    const P = (w: number, h: number, d: number, col: number, x: number, yy: number, z: number, em = 0) => this.part(root, w * s, h * s, d * s, col, x * s, y + yy * s, z * s, em);
    const hair = hex(c.hairColor), hat = hex(c.hatColor);
    P(0.5, 0.45, 0.45, hex(c.skin), 0, 0, 0);
    P(0.08, 0.08, 0.02, 0x222222, -0.11, 0.05, 0.23);
    P(0.08, 0.08, 0.02, 0x222222, 0.11, 0.05, 0.23);
    if (s > 1) { P(0.2, 0.04, 0.02, 0x7a2a2a, 0, -0.12, 0.23); P(0.1, 0.1, 0.02, 0xffffff, -0.11, 0.05, 0.226); P(0.1, 0.1, 0.02, 0xffffff, 0.11, 0.05, 0.226); P(0.05, 0.05, 0.03, 0xff2020, -0.11, 0.05, 0.235, 0xff0000); P(0.05, 0.05, 0.03, 0xff2020, 0.11, 0.05, 0.235, 0xff0000); }
    if ((c.hair === 'short' || c.hair === 'wavy') || c.hair === 'ponytail') P(0.52, 0.12, 0.47, hair, 0, 0.25, 0);
    if ((c.hair === 'short' || c.hair === 'wavy') || c.hair === 'ponytail' || c.hair === 'long') P(0.52, 0.3, 0.12, hair, 0, 0.09, -0.19);
    if (c.hair === 'spiky') for (const x of [-0.16, 0, 0.16]) P(0.12, 0.2, 0.3, hair, x, 0.31, 0);
    if (c.hair === 'long') { P(0.54, 0.12, 0.49, hair, 0, 0.25, 0); P(0.54, 0.6, 0.12, hair, 0, -0.1, -0.2); }
    if ((c.hair === 'afro' || c.hair === 'curly')) P(0.66, 0.4, 0.6, hair, 0, 0.27, -0.04);
    if (c.glasses === 'sun') P(0.42, 0.1, 0.03, 0x111111, 0, 0.05, 0.235);
    const top = (c.hair === 'afro' || c.hair === 'curly') ? 0.47 : 0.31;
    if (c.hat === 'cap') { P(0.54, 0.12, 0.49, hat, 0, top, 0); P(0.4, 0.04, 0.22, hat, 0, top - 0.05, 0.3); }
    if (c.hat === 'beanie') P(0.54, 0.18, 0.49, hat, 0, top + 0.02, 0);
    if (c.hat === 'top') { P(0.36, 0.4, 0.36, 0x1a1a1a, 0, top + 0.18, 0); P(0.6, 0.04, 0.6, 0x1a1a1a, 0, top - 0.04, 0); }
    if (c.hat === 'pirate') P(0.7, 0.18, 0.4, 0x1a1a1a, 0, top + 0.04, 0);
    if (c.hat === 'cowboy') { P(0.4, 0.22, 0.4, hat, 0, top + 0.08, 0); P(0.8, 0.04, 0.8, hat, 0, top - 0.04, 0); }
    if (c.hat === 'crown') for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) P(0.1, 0.18, 0.1, 0xffd23f, x, top + 0.04, z);
    if (c.hat === 'party') { P(0.26, 0.26, 0.26, hat, 0, top + 0.08, 0); P(0.14, 0.2, 0.14, hat, 0, top + 0.28, 0); }
  }

  /** Our own mobs. Each returns its swinging arm and its legs. */
  private mobModel(root: THREE.Group, kind: number) {
    const P = (w: number, h: number, d: number, c: number, x: number, y: number, z: number, em = 0) => this.part(root, w, h, d, c, x, y, z, em);
    const id = KINDS[kind].id;
    const legs: THREE.Object3D[] = [];
    let arm: THREE.Object3D;
    const extra: THREE.Object3D[] = [];
    if (id === 'groaner') {
      // a gray-violet zomby in a ragged orange vest, one big eye and stitches
      const skin = 0x8f86a8;
      for (const x of [-0.13, 0.13]) legs.push(this.limb(root, 0.23, 0.72, 0.25, 0x5a3e2a, x, 0.72, 0));
      P(0.58, 0.62, 0.34, 0x4c4a5c, 0, 1.03, 0);
      P(0.6, 0.5, 0.35, 0xe07a2a, 0, 1.1, 0.005);
      P(0.1, 0.5, 0.36, 0x4c4a5c, 0, 1.1, 0.005);
      P(0.52, 0.48, 0.46, skin, 0, 1.58, 0);
      P(0.14, 0.14, 0.03, 0xfff6a0, -0.11, 1.62, 0.235, 0x806a00);
      P(0.07, 0.07, 0.03, 0xfff6a0, 0.13, 1.6, 0.235, 0x806a00);
      P(0.26, 0.05, 0.02, 0x3a2a3a, 0, 1.44, 0.235);
      for (const x of [-0.08, 0, 0.08]) P(0.02, 0.1, 0.02, 0x3a2a3a, x, 1.44, 0.24);
      P(0.03, 0.2, 0.02, 0x4a3a4a, 0.18, 1.72, 0.235);
      // arms reach forward, like zombies do
      const l = this.limb(root, 0.17, 0.62, 0.18, skin, -0.38, 1.3, 0);
      l.rotation.x = -Math.PI / 2.2;
      extra.push(l);
      arm = this.limb(root, 0.17, 0.62, 0.18, skin, 0.38, 1.3, 0);
    } else if (id === 'rattlebones') {
      // a bony mob with a slingshot and red eye lights
      const bone = 0xe8e4d4;
      for (const x of [-0.12, 0.12]) legs.push(this.limb(root, 0.1, 0.74, 0.1, bone, x, 0.74, 0));
      P(0.42, 0.08, 0.2, bone, 0, 0.74, 0);
      P(0.08, 0.6, 0.08, bone, 0, 1.05, -0.06);
      for (const y of [0.9, 1.04, 1.18]) P(0.46, 0.05, 0.24, bone, 0, y, 0);
      P(0.48, 0.44, 0.44, bone, 0, 1.56, 0);
      P(0.12, 0.1, 0.03, 0x1a1010, -0.11, 1.6, 0.225);
      P(0.12, 0.1, 0.03, 0x1a1010, 0.11, 1.6, 0.225);
      P(0.05, 0.05, 0.03, 0xff3020, -0.11, 1.6, 0.235, 0xff2000);
      P(0.05, 0.05, 0.03, 0xff3020, 0.11, 1.6, 0.235, 0xff2000);
      for (const x of [-0.12, -0.04, 0.04, 0.12]) P(0.05, 0.07, 0.03, 0x1a1010, x, 1.42, 0.225);
      legs.push(this.limb(root, 0.09, 0.62, 0.09, bone, -0.3, 1.28, 0));
      arm = this.limb(root, 0.09, 0.62, 0.09, bone, 0.3, 1.28, 0);
      const s = new THREE.Group();
      s.position.set(0, -0.62, 0.1);
      this.part(s, 0.05, 0.3, 0.05, 0x6b4423, 0, 0.1, 0);
      this.part(s, 0.3, 0.05, 0.05, 0x6b4423, 0, 0.25, 0);
      this.part(s, 0.05, 0.16, 0.05, 0x6b4423, -0.13, 0.33, 0);
      this.part(s, 0.05, 0.16, 0.05, 0x6b4423, 0.13, 0.33, 0);
      arm.add(s);
    } else if (id === 'fizzlump') {
      // a round orange blob with yellow spots, stubby feet and a sparking fuse
      for (const x of [-0.2, 0.2]) legs.push(this.limb(root, 0.26, 0.3, 0.32, 0xb85a1a, x, 0.3, 0.02));
      P(0.9, 0.85, 0.85, 0xf08a3a, 0, 0.72, 0);
      P(0.76, 0.2, 0.7, 0xf6a85a, 0, 1.2, 0);
      for (const [x, y, z] of [[0.3, 0.9, 0.43], [-0.25, 0.55, 0.43], [0.46, 0.6, 0.1], [-0.46, 0.85, -0.15], [0.1, 0.5, -0.43], [-0.2, 1.0, -0.43]]) P(0.14, 0.14, 0.02 + Math.abs(x) * 0, 0xffd23f, x, y, z);
      P(0.14, 0.18, 0.03, 0x1a1a1a, -0.17, 0.85, 0.43);
      P(0.14, 0.18, 0.03, 0x1a1a1a, 0.17, 0.85, 0.43);
      P(0.3, 0.06, 0.03, 0x1a1a1a, 0, 0.62, 0.43);
      P(0.06, 0.3, 0.06, 0x3a3a3a, 0, 1.42, 0);
      const spark = P(0.14, 0.14, 0.14, 0xffee60, 0, 1.6, 0, 0xffaa00);
      extra.push(spark);
      arm = new THREE.Group();
      root.add(arm);
    } else if (id === 'brewbeak') {
      // a cloaked potion maker with a crow-beak mask and a round hat with a feather
      for (const x of [-0.13, 0.13]) legs.push(this.limb(root, 0.22, 0.6, 0.24, 0x2a1e3a, x, 0.6, 0));
      P(0.66, 0.85, 0.44, 0x5a3a8a, 0, 0.9, 0);
      P(0.7, 0.1, 0.48, 0x3cb85a, 0, 1.0, 0);
      P(0.5, 0.46, 0.44, 0xd8c8a8, 0, 1.56, 0);
      P(0.16, 0.14, 0.4, 0x2a2a2a, 0, 1.5, 0.36);
      P(0.1, 0.1, 0.03, 0x60ff90, -0.12, 1.64, 0.225, 0x20c050);
      P(0.1, 0.1, 0.03, 0x60ff90, 0.12, 1.64, 0.225, 0x20c050);
      P(0.9, 0.06, 0.9, 0x2a1e3a, 0, 1.82, 0);
      P(0.5, 0.26, 0.5, 0x2a1e3a, 0, 1.96, 0);
      P(0.04, 0.4, 0.12, 0xe0443c, 0.26, 2.08, -0.1);
      legs.push(this.limb(root, 0.16, 0.6, 0.18, 0x5a3a8a, -0.4, 1.28, 0));
      arm = this.limb(root, 0.16, 0.6, 0.18, 0x5a3a8a, 0.4, 1.28, 0);
      const bottle = new THREE.Group();
      bottle.position.set(0, -0.66, 0.08);
      this.part(bottle, 0.18, 0.2, 0.18, 0x9a5ae0, 0, 0, 0, 0x4a1a80);
      this.part(bottle, 0.07, 0.1, 0.07, 0xd8c8a8, 0, 0.14, 0);
      arm.add(bottle);
    } else if (id === 'blinkstalk') {
      // tall and thin, dark violet, two-pronged antenna and glowing cyan eyes
      const dark = 0x241f36;
      for (const x of [-0.12, 0.12]) legs.push(this.limb(root, 0.13, 1.35, 0.13, dark, x, 1.35, 0));
      P(0.42, 0.75, 0.24, dark, 0, 1.72, 0);
      P(0.44, 0.4, 0.4, dark, 0, 2.3, 0);
      P(0.14, 0.06, 0.03, 0x60f8ff, -0.1, 2.32, 0.205, 0x30e0ff);
      P(0.14, 0.06, 0.03, 0x60f8ff, 0.1, 2.32, 0.205, 0x30e0ff);
      P(0.04, 0.3, 0.04, dark, -0.12, 2.62, 0);
      P(0.04, 0.3, 0.04, dark, 0.12, 2.62, 0);
      P(0.08, 0.08, 0.08, 0x60f8ff, -0.12, 2.8, 0, 0x30e0ff);
      P(0.08, 0.08, 0.08, 0x60f8ff, 0.12, 2.8, 0, 0x30e0ff);
      legs.push(this.limb(root, 0.11, 1.15, 0.11, dark, -0.28, 2.05, 0));
      arm = this.limb(root, 0.11, 1.15, 0.11, dark, 0.28, 2.05, 0);
    } else {
      // Rumblor: a hulking mossy stone brute with glowing amber cracks and huge fists
      const stone = 0x6e7468, moss = 0x4f7a3a, glow = 0xffa030;
      for (const x of [-0.32, 0.32]) legs.push(this.limb(root, 0.45, 0.9, 0.5, stone, x, 0.9, 0));
      P(1.3, 1.1, 0.8, stone, 0, 1.55, 0);
      P(1.32, 0.2, 0.82, moss, 0, 2.05, 0);
      P(0.08, 0.6, 0.02, glow, 0.15, 1.5, 0.41, 0xff7a00);
      P(0.4, 0.08, 0.02, glow, -0.1, 1.35, 0.41, 0xff7a00);
      P(0.08, 0.4, 0.02, glow, -0.3, 1.7, 0.41, 0xff7a00);
      P(0.5, 0.42, 0.45, stone, 0, 2.3, 0.1);
      P(0.12, 0.08, 0.03, glow, -0.12, 2.33, 0.335, 0xff7a00);
      P(0.12, 0.08, 0.03, glow, 0.12, 2.33, 0.335, 0xff7a00);
      const l = this.limb(root, 0.36, 1.2, 0.4, stone, -0.85, 2.0, 0);
      this.part(l, 0.5, 0.45, 0.5, 0x5a6058, 0, -1.25, 0);
      legs.push(l);
      arm = this.limb(root, 0.36, 1.2, 0.4, stone, 0.85, 2.0, 0);
      this.part(arm, 0.5, 0.45, 0.5, 0x5a6058, 0, -1.25, 0);
    }
    return { arm, legs, extra };
  }

  /** The Stompy Shoes boss: a giant pair of sneakers. */
  private shoesModel(root: THREE.Group, c: Character) {
    const legs: THREE.Object3D[] = [];
    const col = hex(['#ffffff', '#1a1a1a', '#3a3f4a', '#9aa3ad'].includes(c.shirtColor) ? '#ff7eb6' : c.shirtColor);
    for (const x of [-0.32, 0.32]) {
      const s = new THREE.Group();
      s.position.set(x, 0, 0);
      this.part(s, 0.5, 0.1, 1.05, 0xf4f4f4, 0, 0.05, 0.05);
      this.part(s, 0.48, 0.32, 0.95, col, 0, 0.26, 0);
      this.part(s, 0.46, 0.3, 0.42, col, 0, 0.55, -0.24);
      this.part(s, 0.5, 0.08, 0.5, 0xf4f4f4, 0, 0.72, -0.24);
      for (const z of [0.08, 0.22, 0.36]) this.part(s, 0.4, 0.04, 0.05, 0xffffff, 0, 0.43, z);
      this.part(s, 0.06, 0.12, 0.3, 0xffffff, x > 0 ? 0.25 : -0.25, 0.25, 0.05);
      root.add(s);
      legs.push(s);
    }
    // angry eyes on the toes
    for (const x of [-0.32, 0.32]) {
      this.part(root, 0.12, 0.1, 0.03, 0xffffff, x - 0.1, 0.3, 0.48);
      this.part(root, 0.05, 0.06, 0.03, 0x111111, x - 0.08, 0.29, 0.5);
      this.part(root, 0.16, 0.04, 0.03, 0x111111, x - 0.1, 0.38, 0.49).rotation.z = x < 0 ? -0.4 : 0.4;
    }
    return { arm: null, legs };
  }

  private makeAvatar(s: Shown): Avatar {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.add(inner);
    const k = KINDS[s.kind];
    let arm: THREE.Object3D | null = null, legs: THREE.Object3D[] = [], held: THREE.Group | null = null, extra: THREE.Object3D[] = [];
    if (k.team === 0) ({ arm, legs, extra } = this.mobModel(inner, s.kind));
    else if (k.id === 'head') { this.headModel(inner, s.look, 0, 1); inner.position.y = 0.6 * k.scale; }
    else if (k.id === 'shoes') ({ arm, legs } = this.shoesModel(inner, s.look));
    else ({ arm, legs, held } = this.personModel(inner, s.look, k.id === 'archer' ? 'bow' : 'sword'));
    inner.scale.setScalar(k.scale);
    let tag: THREE.Sprite | null = null;
    const top = (k.id === 'head' ? 1.0 : k.h / k.scale + 0.2) * k.scale + 0.35;
    if (s.human || k.team === 0) {
      tag = this.label(s.name, k.team === 0 ? '#9dff9d' : '#ff9d9d', 256, 64, 'bold 40px system-ui', false);
      tag.position.y = top + 0.35;
      tag.scale.multiplyScalar(0.4);
      g.add(tag);
    }
    const bar = new THREE.Group();
    const back = new THREE.Mesh(this.geo('barbg', () => new THREE.PlaneGeometry(1, 0.12)), this.mat(new THREE.MeshBasicMaterial({ color: 0x220000, depthTest: false, transparent: true, opacity: 0.7 })));
    const fill = new THREE.Mesh(this.geo('barfill', () => new THREE.PlaneGeometry(1, 0.12).translate(0.5, 0, 0)), new THREE.MeshBasicMaterial({ color: k.team === 0 ? 0x4ee06a : 0xff4a4a, depthTest: false, transparent: true }));
    fill.position.set(-0.5, 0, 0.001);
    bar.add(back, fill);
    bar.position.y = top;
    bar.renderOrder = 10;
    bar.scale.setScalar(k.boss ? 2.5 : 1);
    g.add(bar);
    let glow: THREE.Mesh | null = null;
    glow = new THREE.Mesh(this.geo('glow', () => new THREE.SphereGeometry(1, 14, 10)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
    glow.scale.set(k.r * k.scale + 0.5, (k.h * 0.6) + 0.3, k.r * k.scale + 0.5);
    glow.position.y = k.h * 0.5;
    glow.visible = false;
    g.add(glow);
    this.scene.add(g);
    return { kind: s.kind, g, inner, arm, legs, key: avatarKey(s), tag, bar, barFill: fill, held, heldBlaster: false, swing: s.swing, swingT: -1, pos: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw, walk: 0, glow, extra };
  }

  private static free(o: THREE.Object3D) {
    o.traverse((c) => {
      if (c instanceof THREE.Mesh || c instanceof THREE.Sprite) (c.material as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
    });
  }
  private dropAvatar(a: Avatar) {
    this.scene.remove(a.g);
    View.free(a.g);
    const shared = new Set(this.geos.values());
    const sharedMats = new Set(this.mats);
    a.g.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        if (!shared.has(c.geometry)) c.geometry.dispose();
        const m = c.material as THREE.Material;
        if (!sharedMats.has(m)) m.dispose();
      } else if (c instanceof THREE.Sprite) c.material.dispose();
    });
  }

  private blasterMesh() {
    const g = new THREE.Group();
    this.part(g, 0.14, 0.18, 0.55, 0x2a2d33, 0, 0, 0.25);
    this.part(g, 0.08, 0.08, 0.2, 0x5ff0ff, 0, 0.02, 0.58, 0x30c0ff);
    return g;
  }

  /** Where to aim (aim assist): everyone on the other team. */
  aimPoints(myTeam: number) {
    const out: AimPoint[] = [];
    for (const a of this.avatars.values()) {
      const k = KINDS[a.kind];
      if (k.team === myTeam || !a.g.visible) continue;
      const p = onScreen({ x: a.pos.x, y: a.pos.y + k.h * 0.6, z: a.pos.z }, this.camera, this.canvas);
      if (p) out.push(p);
    }
    return out;
  }

  setPlayers(list: Shown[], dt: number) {
    const seen = new Set<number>();
    const camQ = this.camera.quaternion;
    for (const s of list) {
      seen.add(s.id);
      let a = this.avatars.get(s.id);
      if (a && a.key !== avatarKey(s)) { this.dropAvatar(a); a = undefined; }
      if (!a) { a = this.makeAvatar(s); this.avatars.set(s.id, a); }
      const k = KINDS[s.kind];
      a.g.visible = !s.dead && !(s.me && this.firstPerson);
      const target = new THREE.Vector3(s.x, s.y, s.z);
      const before = a.pos.clone();
      if (s.me || a.pos.distanceTo(target) > 6) a.pos.copy(target);
      else a.pos.lerp(target, 1 - Math.exp(-14 * dt));
      let dy = s.yaw - a.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      a.yaw += s.me ? dy : dy * Math.min(1, dt * 14);
      a.g.position.copy(a.pos);
      a.g.rotation.y = a.yaw;
      // walking
      const moved = Math.hypot(a.pos.x - before.x, a.pos.z - before.z) / Math.max(dt, 1e-3);
      a.walk += dt * Math.min(moved, 8) * (k.id === 'shoes' ? 1.2 : 2.2);
      const sw = moved > 0.3 ? Math.sin(a.walk) * 0.6 : 0;
      if (k.id === 'shoes') a.legs.forEach((l, i) => { l.position.y = Math.max(0, Math.sin(a!.walk + i * Math.PI)) * 0.35; l.rotation.x = Math.max(0, Math.sin(a!.walk + i * Math.PI)) * -0.3; });
      else a.legs.forEach((l, i) => { l.rotation.x = (i % 2 ? -sw : sw); });
      if (k.id === 'head') { a.inner.position.y = 0.6 * k.scale + Math.sin(this.time * 2 + s.id) * 0.25; a.inner.rotation.x = -s.pitch * 0.3; }
      if (k.id === 'fizzlump' && a.extra[0]) { const f = 0.8 + Math.random() * 0.5; a.extra[0].scale.setScalar(f); }
      if (k.id === 'blinkstalk' && !s.me) a.inner.position.y = Math.sin(this.time * 3 + s.id) * 0.03;
      // the blaster power-up shows in your hand
      const blaster = !!(s.flags & 8);
      if (a.arm && blaster !== a.heldBlaster) {
        a.heldBlaster = blaster;
        const old = a.arm.getObjectByName('blaster');
        if (old) a.arm.remove(old);
        if (a.held) a.held.visible = !blaster;
        if (blaster) { const b = this.blasterMesh(); b.name = 'blaster'; b.position.set(0, -0.62, 0.05); a.arm.add(b); }
      }
      if (a.glow) {
        a.glow.visible = !!(s.flags & 7);
        const m = a.glow.material as THREE.MeshBasicMaterial;
        m.color.setHex(s.flags & 4 ? 0x60c0ff : s.flags & 2 ? 0xff5040 : 0xfff060);
        m.opacity = 0.12 + Math.sin(this.time * 6) * 0.06;
      }
      if (s.swing !== a.swing) { a.swing = s.swing; a.swingT = 0; }
      if (a.arm) {
        if (a.swingT >= 0) {
          a.swingT += dt;
          const t = a.swingT / 0.3;
          a.arm.rotation.x = t < 1 ? -2.4 + Math.sin(t * Math.PI) * 0.6 + t * 1.6 : -0.2;
          if (t >= 1) a.swingT = -1;
        } else a.arm.rotation.x = (k.id === 'groaner' ? -Math.PI / 2.2 : blaster || k.atk.type !== 'melee' ? -Math.PI / 2.4 : -sw * 0.5);
      } else if (a.swingT >= 0) {
        a.swingT += dt;
        a.inner.scale.setScalar(k.scale * (1 + Math.sin(Math.min(1, a.swingT / 0.3) * Math.PI) * 0.12));
        if (a.swingT > 0.3) { a.swingT = -1; a.inner.scale.setScalar(k.scale); }
      }
      // health bar
      a.bar.visible = !s.me && s.hp < s.max && !s.dead;
      if (a.bar.visible) {
        a.bar.quaternion.copy(camQ);
        a.bar.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a.yaw));
        a.barFill.scale.x = Math.max(0.001, s.hp / s.max);
      }
      if (a.tag) a.tag.visible = !s.me;
    }
    for (const [id, a] of this.avatars) if (!seen.has(id)) { this.dropAvatar(a); this.avatars.delete(id); }
  }

  setProjectiles(pr: number[]) {
    const PRZ = 6; // kind, x, y, z, heading*100, tilt*100
    const n = pr.length / PRZ;
    while (this.projMeshes.length < n) {
      const m = new THREE.Mesh(this.geo('proj', () => new THREE.BoxGeometry(1, 1, 1)), this.mat(new THREE.MeshLambertMaterial({ color: 0xffffff })));
      this.scene.add(m);
      this.projMeshes.push(m);
    }
    this.projMeshes.forEach((m, i) => {
      m.visible = i < n;
      if (i >= n) return;
      const o = i * PRZ, kind = pr[o];
      m.position.set(pr[o + 1] / 10, pr[o + 2] / 10, pr[o + 3] / 10);
      const mat = m.material as THREE.MeshLambertMaterial;
      if (kind === 0) { m.scale.set(0.12, 0.12, 0.45); mat.color.setHex(0xf2eee0); }
      else if (kind === 1) { m.scale.set(0.06, 0.06, 0.7); mat.color.setHex(0x8a5a2b); }
      else { m.scale.set(0.25, 0.3, 0.25); mat.color.setHex(0x9a5ae0); }
      // point it the way it's flying; only the round blobs spin
      if (kind === 2) m.rotation.y += 0.3;
      else m.rotation.set(-pr[o + 5] / 100, pr[o + 4] / 100, 0, 'YXZ');
    });
  }

  frame(dt: number, cam: { x: number; y: number; z: number; yaw: number; pitch: number; dist: number; eye: number }) {
    this.time += dt;
    this.heartFlash -= dt;
    this.heart.rotation.y += dt * 0.4;
    for (const f of this.fx) {
      f.life -= dt;
      const k = 1 - f.life / f.max;
      if (f.kind === 'bit') {
        f.vy! -= 20 * dt;
        f.obj.position.x += f.vx! * dt; f.obj.position.y += f.vy! * dt; f.obj.position.z += f.vz! * dt;
        f.obj.rotation.x += dt * 8;
      } else if (f.kind === 'boom') {
        f.obj.scale.setScalar(f.grow! * (0.3 + k * 0.9));
        ((f.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - k);
      } else if (f.kind === 'ring') {
        f.obj.scale.setScalar(f.grow! * (0.4 + k * 1.2));
        ((f.obj as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
      } else if (f.kind === 'shot') {
        ((f.obj as THREE.Line).material as THREE.LineBasicMaterial).opacity = 1 - k;
      } else if (f.kind === 'float') {
        f.obj.position.y += dt * 1.2;
        (f.obj as THREE.Sprite).material.opacity = 1 - k * k;
      }
      if (f.life <= 0) {
        this.scene.remove(f.obj);
        if (f.kind !== 'bit') {
          const m = (f.obj as THREE.Mesh).material as THREE.Material & { map?: THREE.Texture | null };
          m.map?.dispose();
          m.dispose();
        }
        if (f.kind === 'shot') (f.obj as THREE.Line).geometry.dispose();
      }
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    const fx = Math.sin(cam.yaw) * Math.cos(cam.pitch), fy = Math.sin(cam.pitch), fz = Math.cos(cam.yaw) * Math.cos(cam.pitch);
    const ex = cam.x, ey = cam.y + cam.eye, ez = cam.z;
    if (this.firstPerson || cam.dist <= 0) this.camera.position.set(ex, ey, ez);
    else this.camera.position.set(ex - fx * cam.dist + Math.cos(cam.yaw) * -0.5, ey - fy * cam.dist + 0.5, ez - fz * cam.dist - Math.sin(cam.yaw) * -0.5);
    this.camera.lookAt(this.camera.position.x + fx, this.camera.position.y + fy, this.camera.position.z + fz);
    this.renderer.render(this.scene, this.camera);
  }

  aimRay() {
    const d = new THREE.Vector3();
    this.camera.getWorldDirection(d);
    return { o: this.camera.position.clone(), d };
  }

  dispose() {
    for (const c of this.chunks.values()) this.dropChunk(c.g);
    for (const a of this.avatars.values()) this.dropAvatar(a);
    for (const f of this.fx) this.scene.remove(f.obj);
    for (const t of this.textures) t.dispose();
    for (const g of this.geos.values()) g.dispose();
    for (const m of this.mats) m.dispose();
    this.renderer.dispose();
  }
}

const avatarKey = (s: Shown) => `${s.kind}|${s.name}|${s.human}|${JSON.stringify(s.look)}`;
