import * as THREE from 'three';
import { glow } from './fx';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, box, makePlanet, mat, neon } from './models';
import { loft } from './shapes';
import { noise3, surface } from './surfaces';

export type Prop = 'pine' | 'rock' | 'ice' | 'crystal' | 'spire' | 'crate' | 'pipe' | 'mushroom' | 'lantern' | 'palm' | 'metal';

export interface Theme {
  indoor?: boolean;
  floor: string;
  floor2: string;
  wall: string;
  accent: string;
  skyTop: string;
  skyLow: string;
  fog: string;
  fogFar: number;
  sun: string;
  sunPower: number;
  ambient: string;
  ambientLow: string;
  props: Prop[];
  propColor: string;
  /** Slow drifting specks: snow, embers, dust. */
  specks?: string;
  speckRise?: number;
}

const base = { fogFar: 75, sunPower: 2.6 };
export const THEMES = {
  dojo: { ...base, floor: '#9b8464', floor2: '#7d684b', wall: '#6e5a45', accent: '#ffb35c', skyTop: '#4a5f94', skyLow: '#f2a86a', fog: '#d79a72', sun: '#ffd9a0', ambient: '#8fa0d0', ambientLow: '#6b4a3a', props: ['lantern', 'pine', 'rock'], propColor: '#3f5a3c', specks: '#ffe0b0' },
  valley: { ...base, floor: '#6c7a4a', floor2: '#56653c', wall: '#6f6a62', accent: '#ff6a3c', skyTop: '#3a4f86', skyLow: '#f0986a', fog: '#c08a78', sun: '#ffcf96', ambient: '#8b9cd0', ambientLow: '#4a4432', props: ['pine', 'rock', 'pine'], propColor: '#35523a' },
  rust: { ...base, indoor: true, floor: '#4a3f35', floor2: '#332b25', wall: '#6b5747', accent: '#ffb45c', skyTop: '#030305', skyLow: '#030305', fog: '#171210', fogFar: 85, sun: '#ffdcb0', sunPower: 1.5, ambient: '#a88c74', ambientLow: '#3a2c22', props: ['crate', 'pipe'], propColor: '#6d6154' },
  shark: { ...base, indoor: true, floor: '#3a4047', floor2: '#2b3037', wall: '#5b636d', accent: '#cfe6ff', skyTop: '#030305', skyLow: '#030305', fog: '#11161c', fogFar: 85, sun: '#e8f2ff', sunPower: 1.5, ambient: '#8a9cb0', ambientLow: '#2a323c', props: ['crate', 'pipe'], propColor: '#59616b' },
  night: { ...base, indoor: true, floor: '#2b2b31', floor2: '#1e1e23', wall: '#44444c', accent: '#ff3528', skyTop: '#030305', skyLow: '#030305', fog: '#140e10', fogFar: 85, sun: '#ffe6dc', sunPower: 1.4, ambient: '#8f8a94', ambientLow: '#3a1c1c', props: ['crate', 'pipe'], propColor: '#45454d' },
  giant: { ...base, indoor: true, floor: '#2e3036', floor2: '#212328', wall: '#565a63', accent: '#f0f5ff', skyTop: '#030305', skyLow: '#030305', fog: '#121419', fogFar: 95, sun: '#f0f4ff', sunPower: 1.6, ambient: '#8f97a5', ambientLow: '#2c2e35', props: ['crate', 'pipe'], propColor: '#4a4d55' },
} satisfies Record<string, Theme>;

/** Height of the land: flat where you fight, rising into hills on both sides. */
export function landHeight(x: number, z: number, half: number, end: number): number {
  const out = Math.max(0, Math.abs(x) - half - 2.5, -z - end - 6, z - 9);
  if (out <= 0) return 0;
  const k = Math.min(1, out / 45);
  return noise3(x * 0.05 + 9, 3, z * 0.05) * out * 0.34 + k * k * noise3(x * 0.022, 8, z * 0.022 + 5) * 34;
}

const cache = new Map<string, THREE.BufferGeometry>();
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
}

/** A weathered boulder: a ball pushed in and out by noise, with a few flat broken faces. */
export function boulder(seed: number, tall = 0.8, small = false): THREE.BufferGeometry {
  return shared(`boulder${seed}|${tall}|${small}`, () => {
    const g = new THREE.SphereGeometry(1, small ? 12 : 22, small ? 8 : 15);
    const p = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    const cuts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(Math.sin(seed * 7 + i * 2.4), Math.sin(seed + i * 1.7) * 0.8, Math.cos(seed * 3 + i * 2.1)).normalize());
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      let r = 1;
      for (const c of cuts) r = Math.min(r, 0.76 / Math.max(0.05, v.dot(c)));
      const n = noise3(v.x * 2 + seed * 5, v.y * 2, v.z * 2);
      r *= 0.86 + n * 0.3 + (noise3(v.x * 7, v.y * 7 + seed, v.z * 7) - 0.5) * 0.1;
      p.setXYZ(i, v.x * r, v.y * r * tall, v.z * r);
      const l = 0.55 + n * 0.55 + Math.max(0, v.y) * 0.16;
      col.set([l, l, l], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  });
}

const rockMats = new Map<string, THREE.MeshStandardMaterial>();
export function rockMat(color: string): THREE.MeshStandardMaterial {
  let m = rockMats.get(color);
  if (!m) {
    const s = surface('rock');
    m = new THREE.MeshStandardMaterial({ color, map: s.map, normalMap: s.normalMap, roughness: 0.97, vertexColors: true });
    m.normalScale.setScalar(1.1);
    rockMats.set(color, m);
  }
  return m;
}

/** Leaves, needles and grass painted on see-through cards. */
const cards = new Map<string, THREE.MeshStandardMaterial>();
function card(kind: 'needles' | 'grass' | 'frond', color: string): THREE.MeshStandardMaterial {
  const key = kind + color;
  const old = cards.get(key);
  if (old) return old;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const base = new THREE.Color(color);
  const shade = (l: number) => `#${base.clone().offsetHSL((Math.random() - 0.5) * 0.03, 0, 0).multiplyScalar(l).getHexString()}`;
  g.lineCap = 'round';
  if (kind === 'needles') {
    // a branch from the bottom middle, with side twigs covered in needles
    const twig = (x: number, y: number, a: number, len: number, w: number) => {
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      g.strokeStyle = '#3a2c20';
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(ex, ey);
      g.stroke();
      for (let i = 0; i < len / 1.5; i++) {
        const t = i / (len / 1.5);
        for (const s of [-1, 1]) {
          const b = a + s * (0.75 + Math.random() * 0.4);
          const l = (11 + Math.random() * 8) * (1 - t * 0.45);
          g.strokeStyle = shade(0.55 + Math.random() * 0.9);
          g.lineWidth = 1.7;
          g.beginPath();
          g.moveTo(x + (ex - x) * t, y + (ey - y) * t);
          g.lineTo(x + (ex - x) * t + Math.cos(b) * l, y + (ey - y) * t + Math.sin(b) * l);
          g.stroke();
        }
      }
    };
    twig(128, 254, -Math.PI / 2, 232, 4);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) twig(128, 236 - i * 23, -Math.PI / 2 + s * 0.95, (96 - i * 8.5) * (0.85 + Math.random() * 0.25), 2.4);
  } else if (kind === 'grass') {
    for (let i = 0; i < 75; i++) {
      const x = 20 + Math.random() * 216;
      const h = 70 + Math.random() * 165;
      const lean = (Math.random() - 0.5) * 95;
      const l = 0.6 + Math.random() * 0.8;
      const gr = g.createLinearGradient(0, 256, 0, 256 - h);
      gr.addColorStop(0, shade(l * 0.4));
      gr.addColorStop(1, shade(l * 1.25));
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x - 3.5, 256);
      g.quadraticCurveTo(x - 2 + lean * 0.2, 256 - h * 0.6, x + lean, 256 - h);
      g.quadraticCurveTo(x + 3 + lean * 0.2, 256 - h * 0.55, x + 3.5, 256);
      g.fill();
    }
  } else {
    g.strokeStyle = shade(0.5);
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(128, 256);
    g.lineTo(128, 6);
    g.stroke();
    for (let i = 0; i < 44; i++) for (const s of [-1, 1]) {
      const y = 246 - i * 5.4;
      const l = Math.sin(((i + 5) / 51) * Math.PI) * 112;
      g.strokeStyle = shade(0.55 + Math.random() * 0.7);
      g.lineWidth = 4.2;
      g.beginPath();
      g.moveTo(128, y);
      g.quadraticCurveTo(128 + s * l * 0.6, y - 16, 128 + s * l, y - 2);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95 });
  // both sides of a leaf catch the light the same way
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  cards.set(key, m);
  return m;
}

/** Cards in rings up the trunk, drooping, longest at the bottom. */
function needles(seed: number): THREE.BufferGeometry {
  return shared(`needles${seed}`, () => {
    const parts: THREE.BufferGeometry[] = [];
    let s = seed * 97 + 5;
    const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const rows = 13;
    for (let i = 0; i < rows; i++) {
      const t = i / (rows - 1);
      const n = Math.round(9 - t * 4);
      const len = (1.95 * (1 - t) ** 0.85 + 0.35) * (0.85 + R() * 0.3);
      for (let j = 0; j < n; j++) {
        const g = new THREE.PlaneGeometry(len * 0.8, len, 2, 3);
        g.translate(0, len / 2, 0);
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let k = 0; k < p.count; k++) p.setZ(k, 0.2 * (p.getY(k) / len) ** 2 * len + Math.abs(p.getX(k)) * 0.3);
        g.rotateX(1.5 - t * 0.75 + (R() - 0.5) * 0.2);
        g.rotateY(((j + R() * 0.6) / n) * Math.PI * 2 + i);
        g.translate(0, 0.9 + t * 4.3 + R() * 0.12, 0);
        parts.push(g);
      }
    }
    const g = mergeGeometries(parts)!;
    // light it like a full tree, not like flat cards
    const p = g.attributes.position as THREE.BufferAttribute;
    const nm = g.attributes.normal as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), 0.55, p.getZ(i)).normalize();
      nm.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  });
}

export function sky(scene: THREE.Scene, top: string, low: string) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, cloud: { value: top === low ? 0 : 1 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 a; uniform vec3 b; uniform float cloud; varying vec3 d;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fb(vec2 p){ float v=0., s=.5; for(int i=0;i<5;i++){ v+=s*n(p); p=p*2.07+3.1; s*=.5; } return v; }
        void main(){
          vec3 v = normalize(d);
          vec3 c = mix(b, a, smoothstep(-.02,.5,v.y));
          vec2 p = v.xz/(v.y+.18)*1.1;
          float k = smoothstep(.46,.78,fb(p+fb(p*1.7)*.5))*smoothstep(.0,.16,v.y)*cloud;
          float lit = fb(p+vec2(.16,-.1));
          c = mix(c, mix(b*1.12+.04, mix(a,b,.45)*.62, smoothstep(.35,.75,lit)), k*.72);
          float sun = max(0., dot(v, normalize(vec3(.45,.3,-1.))));
          c += b*(pow(sun,14.)*.4+pow(sun,220.)*1.3)*cloud;
          gl_FragColor = vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  m.name = 'sky';
  m.renderOrder = -10;
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

export function lights(scene: THREE.Scene, t: Theme): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(t.ambient, t.ambientLow, t.indoor ? 2.3 : 1.35));
  const sun = new THREE.DirectionalLight(t.sun, t.sunPower * 1.25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  const s = sun.shadow.camera;
  s.left = s.bottom = -17;
  s.right = s.top = 17;
  s.near = 1;
  s.far = 60;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(t.fog, t.indoor ? 16 : 24, t.fogFar);
  scene.background = new THREE.Color(t.fog);
  return sun;
}

/** Rows of lamps in a dark corridor, for polished metal to reflect. */
export function deckLight(): THREE.Scene {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#08090b');
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, power: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power * 1.03, power * 1.08) }));
    m.position.set(x, y, z);
    s.add(m);
  };
  const shell = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 40), new THREE.MeshBasicMaterial({ color: '#23262c', side: THREE.BackSide }));
  s.add(shell);
  for (let z = -18; z <= 18; z += 4) for (const x of [-1, 1]) bar(0.2, 4, 0.7, 7.6 * x, 0.5, z, 5);
  for (const x of [-2.4, 2.4]) bar(0.7, 0.1, 36, x, 4.8, 0, 7);
  bar(9, 5, 0.1, 0, 0.5, -19.8, 1.1);
  return s;
}

const DECK_H = 8;
/** Inside a warship: ribs, lamps, blinking panels, and a great window at the far end. The floor mirrors the lamps. */
function deck(scene: THREE.Scene, t: Theme, width: number, total: number) {
  const g = new THREE.Group();
  const W = width / 2;
  const L = total + 16;
  const cz = -total / 2 + 4;
  const wall = mat(t.wall, 0.45, 0.6, false, 'panel');
  const dark = mat('#1b1d22', 0.6, 0.5, false, 'panel');
  const black = mat('#08090b', 0.4, 0.5);
  const shine = new THREE.MeshBasicMaterial({ color: new THREE.Color(t.accent).multiplyScalar(1.3) });
  const ghost = new THREE.MeshBasicMaterial({ color: new THREE.Color(t.accent).multiplyScalar(0.55) });
  const lamp = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    add(g, box(w, h, d), shine, x, y, z, false);
    add(g, box(w, h, d), ghost, x, -y, z, false);
  };
  const flat = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = add(g, geo, m, x, y, z);
    o.castShadow = false;
    return o;
  };
  for (const s of [-1, 1]) {
    // a stretch at a time, so far-off parts can be skipped
    for (let z = 8; z > -total - 4; z -= 8) {
      flat(box(0.6, 5.2, 8), wall, s * (W + 0.3), 2.6, z - 4);
      const slope = flat(box(0.3, 3.75, 8), dark, s * (W - 1), 6.5, z - 4);
      slope.rotation.z = s * 0.66;
      flat(box(0.5, 0.45, 8), dark, s * (W - 0.05), 0.22, z - 4);
      flat(box(0.36, 0.3, 8), dark, s * (W - 0.05), 4.75, z - 4);
      // ribs
      flat(box(0.75, 5.3, 0.9), dark, s * (W - 0.1), 2.65, z);
      const rib = flat(box(0.5, 3.9, 0.9), dark, s * (W - 1.15), 6.4, z);
      rib.rotation.z = s * 0.66;
      lamp(0.05, 3.2, 0.1, s * (W - 0.5), 2.4, z);
      // tall lamps set into the wall
      for (const k of [2, 3.35, 4.7, 6.05]) {
        flat(box(0.12, 3.1, 0.62), black, s * (W + 0.0), 2.65, z - k);
        lamp(0.1, 2.7, 0.2, s * (W - 0.05), 2.65, z - k);
      }
    }
  }
  for (let z = 8; z > -total - 4; z -= 8) {
    flat(box(width - 3.2, 0.3, 8), dark, 0, DECK_H + 0.1, z - 4);
    flat(box(width - 3.4, 0.5, 0.8), wall, 0, DECK_H - 0.15, z);
    for (const x of [-2.2, 2.2]) lamp(0.3, 0.06, 5.2, x, DECK_H - 0.08, z - 4);
  }
  // little lights on the wall panels
  const n = Math.floor(L * 5);
  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.05, 0.05), new THREE.MeshBasicMaterial(), n);
  const m4 = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1;
    m4.makeTranslation(s * (W - 0.01), 1 + Math.floor(Math.random() * 14) * 0.24, cz + (Math.round((Math.random() - 0.5) * L * 6) / 6));
    dots.setMatrixAt(i, m4);
    dots.setColorAt(i, c.set(['#ff4a3a', '#ffffff', '#ffc45a', '#6ab8ff'][i % 4]).multiplyScalar(1.5));
  }
  dots.frustumCulled = false;
  scene.add(dots);

  // the far window, with space behind it
  const z = -total - 0.4;
  flat(box(width + 1, 1.1, 0.8), wall, 0, 0.55, z);
  flat(box(width + 1, 1.5, 0.8), dark, 0, DECK_H - 0.6, z);
  lamp(width - 2, 0.06, 0.06, 0, 1.13, z + 0.42);
  for (let i = -3; i <= 3; i++) {
    const b = flat(box(0.2, 6.4, 0.4), dark, i * (width / 6.4), 4, z);
    b.rotation.z = -i * 0.05;
  }
  flat(box(width, 0.16, 0.4), dark, 0, 3.4, z);
  const stars = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) stars.set([(Math.random() - 0.5) * 420, Math.random() * 190 - 60, -total - 190 - Math.random() * 20], i * 3);
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(stars, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: '#dfe8ff', size: 1.7, sizeAttenuation: false, fog: false })));
  const planet = makePlanet(62, '#4f7a4a', '#2f5a8a', '#8ac8ff');
  planet.position.set(46, 34, -total - 170);
  const ball = planet.getObjectByName('ball') as THREE.Mesh;
  (ball.material as THREE.MeshStandardMaterial).fog = false;
  ball.rotation.y = 2;
  scene.add(g);
  return planet;
}

export function makeProp(kind: Prop, t: Theme): THREE.Group {
  const g = new THREE.Group();
  const R = Math.random;
  const stone = rockMat(t.wall);
  const rockAt = (x: number, z: number, r: number, tall: number, m: THREE.Material) => {
    const o = add(g, boulder(Math.floor(R() * 5), tall, r < 0.5), m, x, r * tall * 0.42, z);
    o.scale.setScalar(r);
    o.rotation.y = R() * 6;
    return o;
  };
  if (kind === 'pine') {
    const h = 0.8 + R() * 0.45;
    const trunk = add(g, shared('trunk', () => new THREE.CylinderGeometry(0.04, 0.2, 5, 10, 6).translate(0, 2.4, 0)), mat('#5a4636', 0, 0.95, false, 'bark'));
    const leaves = add(g, needles(Math.floor(R() * 3)), card('needles', t.propColor));
    leaves.castShadow = true;
    leaves.receiveShadow = false;
    trunk.scale.setScalar(h);
    leaves.scale.setScalar(h);
  } else if (kind === 'rock') {
    rockAt(0, 0, 0.75 + R() * 0.6, 0.8, stone);
    for (let i = 0; i < 4; i++) {
      const a = R() * 6;
      rockAt(Math.cos(a) * (0.8 + R() * 0.7), Math.sin(a) * (0.8 + R() * 0.7), 0.12 + R() * 0.34, 0.7, stone);
    }
  } else if (kind === 'spire') {
    const m = rockMat(t.propColor);
    for (let i = 0; i < 3; i++) {
      const o = rockAt((R() - 0.5) * 1.3, (R() - 0.5) * 1.3, 0.5 + R() * 0.35, 1, m);
      o.scale.y *= 2.6 + R() * 3.6;
      o.rotation.set((R() - 0.5) * 0.25, R() * 6, (R() - 0.5) * 0.25);
    }
    rockAt(0.7, 0.5, 0.5, 0.7, stone);
  } else if (kind === 'ice' || kind === 'crystal') {
    const s = surface('leather');
    const cm = new THREE.MeshPhysicalMaterial({
      color: t.propColor, roughness: 0.13, metalness: 0, flatShading: true, clearcoat: 1, clearcoatRoughness: 0.08, bumpMap: s.roughnessMap, bumpScale: 0.6,
      transparent: true, opacity: 0.9, emissive: t.propColor, emissiveIntensity: kind === 'crystal' ? 0.32 : 0.06,
    });
    for (let i = 0; i < 6; i++) {
      const h = 0.8 + R() * 2.3;
      const w = 0.16 + R() * 0.2;
      const c = add(g, new THREE.CylinderGeometry(w * 0.85, w, h, 6), cm, (R() - 0.5) * 1.1, h * 0.4, (R() - 0.5) * 1.1);
      add(c, new THREE.ConeGeometry(w * 0.85, w * 2, 6), cm, 0, h / 2 + w, 0);
      c.rotation.set((R() - 0.5) * 0.85, R() * 6, (R() - 0.5) * 0.85);
    }
    rockAt(0.3, 0.4, 0.55, 0.6, stone);
    rockAt(-0.5, -0.1, 0.4, 0.6, stone);
  } else if (kind === 'mushroom') {
    const m = mat(t.propColor, 0, 0.55, false, 'leather');
    for (let i = 0; i < 4; i++) {
      const h = 0.7 + R() * 1.9;
      const r = 0.32 + h * 0.24;
      const x = (R() - 0.5) * 1.7;
      const z = (R() - 0.5) * 1.7;
      const stem = add(g, loft([[0, 0.17, 0.17], [h * 0.2, 0.11, 0.11], [h * 0.8, 0.075, 0.075], [h, 0.1, 0.1]], 14), mat('#b3a68c', 0, 0.8, false, 'leather'), x, 0, z);
      stem.scale.x = stem.scale.z = 0.7 + h * 0.3;
      add(g, loft([[-0.06 * r, r * 0.55, r * 0.55], [-0.14 * r, r * 0.98, r * 0.98], [0.02, r, r], [0.32 * r, r * 0.74, r * 0.74], [0.5 * r, r * 0.3, r * 0.3], [0.54 * r, 0.03, 0.03]], 30, { folds: 0.05, count: 6 }), m, x, h, z);
    }
  } else if (kind === 'palm') {
    const h = 2.6 + R() * 1.4;
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0.12, h * 0.4, 0), new THREE.Vector3(0.45, h, 0)]);
    add(g, new THREE.TubeGeometry(curve, 14, 0.13, 10), mat('#6b5642', 0, 0.95, false, 'bark'));
    const m = card('frond', t.propColor);
    for (let i = 0; i < 13; i++) {
      const f = new THREE.PlaneGeometry(1, 2.6, 2, 8);
      f.translate(0, 1.3, 0);
      const p = f.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k) / 2.6;
        p.setZ(k, y ** 2 * 1.25 + Math.abs(p.getX(k)) * 0.35);
      }
      f.computeVertexNormals();
      const l = add(g, f, m, 0.45, h, 0);
      l.rotation.set(0.7 + (i % 3) * 0.32, (i / 13) * 12.6, 0, 'YXZ');
    }
  } else if (kind === 'lantern') {
    const slab = mat(t.wall, 0, 0.95, false, 'rock');
    add(g, box(0.5, 0.25, 0.5), slab, 0, 0.12, 0);
    add(g, box(0.18, 0.9, 0.18), slab, 0, 0.65, 0);
    add(g, box(0.34, 0.34, 0.34), neon(t.accent), 0, 1.25, 0, false);
    const roof = add(g, new THREE.ConeGeometry(0.5, 0.35, 4), slab, 0, 1.6, 0);
    roof.rotation.y = Math.PI / 4;
    const gl = glow(t.accent, 2, 0.5);
    gl.position.y = 1.25;
    g.add(gl);
  } else if (kind === 'crate' || kind === 'metal') {
    const cm = mat(t.propColor, 0.55, 0.55, false, 'panel');
    const edge = mat('#23252b', 0.7, 0.45);
    for (const [x, y, z, w, h, d] of [[0, 0.5, 0, 1.7, 1, 1], [0.95, 0.35, 0.95, 0.9, 0.7, 0.8], [-0.15, 1.35, 0, 1.15, 0.66, 0.8]] as const) {
      const c = new THREE.Group();
      add(c, box(w, h, d), cm);
      for (const e of [-1, 1]) {
        for (const f of [-1, 1]) add(c, box(0.09, h + 0.05, 0.09), edge, e * (w / 2 - 0.02), 0, f * (d / 2 - 0.02));
        add(c, box(w + 0.03, 0.08, d + 0.03), edge, 0, e * (h / 2 - 0.03), 0);
        add(c, box(0.07, h, d + 0.05), edge, e * w * 0.2, 0, 0);
      }
      add(c, box(w * 0.2, 0.035, d + 0.06), neon(t.accent), 0, h * 0.2, 0, false);
      c.position.set(x, y, z);
      c.rotation.y = (R() - 0.5) * 0.35;
      g.add(c);
    }
  } else {
    const pm = mat(t.propColor, 0.6, 0.4);
    for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(0.16, 0.16, 4, 12), pm, i * 0.42 - 0.42, 2, 0);
    add(g, box(1.5, 0.3, 0.5), mat('#2c2a33', 0.6, 0.5), 0, 0.9, 0);
    add(g, box(0.3, 0.3, 0.1), neon(t.accent), 0, 1.6, 0.2, false);
  }
  if (kind !== 'pipe' && kind !== 'crate') g.rotation.y = R() * 6;
  return g;
}

export interface Gate {
  z: number;
  open: boolean;
  /** Metal walls stay shut until the lightsaber cuts them. */
  metal: boolean;
  /** A hatch above a solid wall: jump to cut it, then jump through. */
  high: boolean;
  cuts: number;
  group: THREE.Group;
  leaves: THREE.Object3D[];
  light: THREE.Mesh;
  t: number;
}

export interface Solid {
  x: number;
  z: number;
  r: number;
  group: THREE.Group;
  /** Metal crates: the upgraded lightsaber cuts them apart. */
  cut: boolean;
}

/** How high up a hatch starts. */
export const HATCH = 1.65;

/** Rooms run away from the camera, toward -z. Room 0 starts at z = 0. */
export function buildPlace(scene: THREE.Scene, t: Theme, width: number, lengths: number[], metal: (boolean | 'high')[], crates = false) {
  const total = lengths.reduce((a, b) => a + b, 0);
  const wide = t.indoor ? width : 230;
  const long = t.indoor ? total + 16 : total + 190;
  const sf = surface(t.indoor ? 'panel' : 'ground');
  const geo = new THREE.PlaneGeometry(wide, long, t.indoor ? 1 : 130, t.indoor ? 1 : 110);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, t.indoor ? -total / 2 + 7 : -total / 2 - 55);
  const gp = geo.attributes.position as THREE.BufferAttribute;
  const gu = geo.attributes.uv as THREE.BufferAttribute;
  const gc = new Float32Array(gp.count * 3);
  const dirt = new THREE.Color(t.floor);
  const dark = new THREE.Color(t.floor2);
  const cliff = new THREE.Color(t.wall);
  const mix = new THREE.Color();
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i);
    const z = gp.getZ(i);
    const h = t.indoor ? 0 : landHeight(x, z, width / 2, total);
    gp.setY(i, h);
    gu.setXY(i, x / (t.indoor ? 2.4 : 4), z / (t.indoor ? 2.4 : 4));
    mix.copy(dirt).lerp(dark, Math.min(1, Math.max(0, noise3(x * 0.22, 1, z * 0.22) * 2.4 - 0.7)));
    if (!t.indoor) mix.lerp(cliff, Math.min(0.85, h / 16));
    // the map darkens it, so start a little brighter (but not snow)
    const lift = t.indoor ? 1 : Math.min(1.5, 0.78 / Math.max(mix.r, mix.g, mix.b));
    gc.set([mix.r * lift, mix.g * lift, mix.b * lift], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  geo.computeVertexNormals();
  const floorMat = new THREE.MeshStandardMaterial({ map: sf.map, normalMap: sf.normalMap, roughnessMap: sf.roughnessMap, vertexColors: true, roughness: t.indoor ? 0.5 : 1, metalness: t.indoor ? 0.6 : 0, transparent: !!t.indoor, opacity: t.indoor ? 0.8 : 1 });
  floorMat.normalScale.setScalar(t.indoor ? 0.35 : 1);
  const floor = new THREE.Mesh(geo, floorMat);
  floor.receiveShadow = true;
  scene.add(floor);
  const grassy = t.props.includes('pine') || t.props.includes('palm');
  if (!t.indoor && grassy) {
    // tufts of grass, thick at the sides and thin where you fight
    const n = 900;
    const blade = new THREE.PlaneGeometry(0.62, 0.42);
    blade.translate(0, 0.19, 0);
    const cross = mergeGeometries([blade, blade.clone().rotateY(1.05), blade.clone().rotateY(2.1)])!;
    const nm = cross.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
    const grass = new THREE.InstancedMesh(cross, card('grass', new THREE.Color(t.floor).lerp(new THREE.Color(t.propColor), 0.35).getStyle()), n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      // the training yard is swept clean in the middle
      const side = i % 4 !== 0 || t.props.includes('lantern');
      const x = side ? (Math.random() < 0.5 ? -1 : 1) * (width / 2 - 1 + Math.random() ** 1.5 * 16) : (Math.random() - 0.5) * width;
      const z = 6 - Math.random() * (total + 26);
      o.position.set(x, landHeight(x, z, width / 2, total) - 0.02, z);
      o.rotation.y = Math.random() * 6;
      o.scale.setScalar(side ? 0.8 + Math.random() * 1.1 : 0.4 + Math.random() * 0.35);
      o.updateMatrix();
      grass.setMatrixAt(i, o.matrix);
    }
    scene.add(grass);
  }
  const wallMat = mat(t.wall, t.indoor ? 0.6 : 0, t.indoor ? 0.62 : 0.95, false, t.indoor ? 'panel' : 'rock');
  const darkMat = mat('#24222b', 0.6, 0.5);
  const solids: Solid[] = [];

  let planet: THREE.Object3D | undefined;
  if (t.indoor) {
    planet = deck(scene, t, width, total);
  } else {
    // hills on both sides
    for (let z = 10; z > -total - 40; z -= 3.6) for (const s of [-1, 1]) {
      const p = makeProp(t.props[Math.floor(Math.random() * t.props.length)], t);
      const put = (o: THREE.Object3D, x: number, zz: number) => {
        o.position.set(x, landHeight(x, zz, width / 2, total) - 0.06, zz);
        scene.add(o);
      };
      put(p, s * (width / 2 + 1.8 + Math.random() * 2), z + Math.random() * 2);
      if (Math.random() < 0.8) {
        const q = makeProp(t.props[Math.floor(Math.random() * t.props.length)], t);
        q.scale.setScalar(1.2 + Math.random() * 0.9);
        put(q, s * (width / 2 + 7 + Math.random() * 17), z);
      }
    }
    for (let i = 0; i < 26; i++) {
      const q = makeProp(t.props[Math.floor(Math.random() * t.props.length)], t);
      const x = (Math.random() - 0.5) * 70;
      const z = -total - 9 - Math.random() * 28;
      q.scale.setScalar(1.3 + Math.random());
      q.position.set(x, landHeight(x, z, width / 2, total) - 0.06, z);
      scene.add(q);
    }
  }

  // a few things to walk around inside the rooms
  let z0 = 0;
  lengths.forEach((len, i) => {
    if (len >= 14 && i < lengths.length - 1) {
      for (const s of [-1, 1]) {
        const p = makeProp(crates && !t.indoor ? 'metal' : t.indoor ? t.props[0] : t.props.includes('rock') ? 'rock' : t.props[0], t);
        const x = s * (width / 2 - 1.7);
        const z = z0 - len * (0.35 + Math.random() * 0.3);
        p.position.set(x, 0, z);
        scene.add(p);
        solids.push({ x, z, r: 1.15, group: p, cut: crates });
      }
    }
    z0 -= len;
  });

  bakeScenery(scene, solids);
  if (planet) scene.add(planet);

  const gates: Gate[] = [];
  let z = 0;
  for (let i = 0; i < lengths.length - 1; i++) {
    z -= lengths[i];
    const g = new THREE.Group();
    g.position.z = z;
    const side = width / 2 - 1.8;
    for (const s of [-1, 1]) {
      const h = t.indoor ? DECK_H : 2.4;
      add(g, box(side, h, 0.6), wallMat, s * (1.8 + side / 2), h / 2, 0);
      add(g, box(0.4, h + 0.4, 0.9), darkMat, s * 1.95, h / 2 + 0.2, 0);
    }
    const leaves: THREE.Object3D[] = [];
    const lightMat = new THREE.MeshBasicMaterial({ color: '#ff4b4b' });
    const isMetal = !!metal[i];
    const high = metal[i] === 'high';
    if (high) {
      // solid at the bottom, with a glowing-edged hatch above
      add(g, box(3.7, HATCH, 0.5), wallMat, 0, HATCH / 2, 0);
      for (const y of [0.35, 1.0]) add(g, box(3.5, 0.1, 0.62), darkMat, 0, y, 0);
      add(g, box(3.7, 0.16, 0.8), darkMat, 0, HATCH, 0);
      for (let k = 0; k < 7; k++) add(g, box(0.26, 0.2, 0.02), neon(k % 2 ? '#1a1712' : '#c8901e'), -1.56 + k * 0.52, 1.42, 0.27, false).rotation.z = -0.5;
    }
    for (const s of [-1, 1]) {
      const l = new THREE.Group();
      l.position.x = s * 0.9;
      if (high) {
        l.position.y = HATCH + 0.08;
        l.scale.y = 0.62;
      } else if (t.indoor) l.scale.y = 1.22;
      if (isMetal) {
        add(l, box(1.8, 2.6, 0.4), mat('#a2a7b2', 0.85, 0.42, false, 'plates'), 0, 1.3, 0);
        for (const y of [0.35, 1.3, 2.25]) add(l, box(1.82, 0.12, 0.5), mat('#4b4f5a', 0.8, 0.45), 0, y, 0);
        for (const y of [0.8, 1.8]) for (const x of [-0.7, 0, 0.7]) add(l, new THREE.SphereGeometry(0.05, 8, 6), mat('#c9ccd4', 0.9, 0.3), x, y, 0.22);
      } else {
        add(l, box(1.8, 2.6, 0.3), mat('#7b808a', 0.65, 0.45, false, 'panel'), 0, 1.3, 0);
        add(l, box(0.05, 2.3, 0.33), lightMat, -s * 0.78, 1.3, 0, false);
        // heavy slats across a blast door
        for (let i = 0; i < 4; i++) add(l, box(1.45, 0.42, 0.42), mat('#3b3e46', 0.7, 0.45, false, 'panel'), s * 0.12, 0.42 + i * 0.59, 0);
      }
      g.add(l);
      leaves.push(l);
    }
    const light = add(g, box(1.4, 0.1, 0.1), lightMat, 0, high ? 3.62 : t.indoor ? 3.5 : 2.85, t.indoor ? 0.6 : 0.4, false);
    if (t.indoor) {
      add(g, box(3.7, DECK_H - 3.1, 0.6), wallMat, 0, 3.1 + (DECK_H - 3.1) / 2, 0);
      add(g, box(4.6, 0.7, 1.1), darkMat, 0, 3.5, 0);
      for (const s of [-1, 1]) {
        add(g, box(0.08, 3, 0.08), lightMat, s * 2.2, 1.6, 0.42, false);
        for (const x of [3.2, 4.4, 5.6]) if (x < side + 1.4) add(g, box(0.16, 2.7, 0.1), neon(t.accent), s * x, 2.6, 0.32, false);
      }
      g.traverse((o) => (o.castShadow = o.castShadow && o.position.y < 3));
    }
    scene.add(g);
    gates.push({ z, open: false, metal: isMetal, high, cuts: 0, group: g, leaves, light, t: 0 });
  }
  return { total, solids, gates };
}

/** Joins scenery that shares a material, a stretch of the level at a time, so phones draw far fewer things. */
function bakeScenery(scene: THREE.Scene, solids: Solid[]) {
  const keep = new Set<THREE.Object3D>(solids.filter((s) => s.cut).map((s) => s.group));
  const groups = new Map<string, { m: THREE.Material; list: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const gone: THREE.Object3D[] = [];
  scene.updateMatrixWorld(true);
  for (const o of scene.children) {
    if (!(o instanceof THREE.Group) || keep.has(o)) continue;
    o.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      const at = mesh.getWorldPosition(new THREE.Vector3());
      const key = `${(mesh.material as THREE.Material).uuid}|${Math.floor(at.z / 16)}|${mesh.castShadow}|${mesh.receiveShadow}|${Object.keys(mesh.geometry.attributes).sort()}|${!!mesh.geometry.index}`;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { m: mesh.material as THREE.Material, list: [], cast: mesh.castShadow, receive: mesh.receiveShadow }));
      g.list.push(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
      gone.push(mesh);
    });
  }
  for (const m of gone) m.removeFromParent();
  for (const g of groups.values()) {
    const merged = mergeGeometries(g.list);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, g.m);
    mesh.castShadow = g.cast;
    mesh.receiveShadow = g.receive;
    scene.add(mesh);
  }
}

/** Floating dust, snow or embers around the player. */
export class Specks {
  private pts: THREE.Points;
  constructor(scene: THREE.Scene, color: string, private rise: number) {
    const n = 140;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (Math.random() - 0.5) * 26;
      a[i * 3 + 1] = Math.random() * 9;
      a[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }
  update(dt: number, t: number, z: number) {
    this.pts.position.z = z - 6;
    const p = this.pts.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      p.setY(i, (p.getY(i) + this.rise * dt + 9) % 9);
      p.setX(i, p.getX(i) + Math.sin(t + i) * 0.3 * dt);
    }
    p.needsUpdate = true;
  }
}
