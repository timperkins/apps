import * as THREE from 'three';
import { glow, glowTexture } from './fx';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { add, ball, box, cyl, makePlanet, mat, neon } from './models';
import { makeChest } from './treasure';
import { loft } from './shapes';
import { noise3, surface } from './surfaces';

export type Prop = 'pine' | 'rock' | 'ice' | 'crystal' | 'spire' | 'mushroom' | 'palm' | 'cactus' | 'vent' | 'statue' | 'deadtree' | 'bones';

export interface Theme {
  floor: string;
  floor2: string;
  wall: string;
  accent: string;
  skyTop: string;
  skyLow: string;
  fog: string;
  fogFar: number;
  fogNear: number;
  sun: string;
  sunPower: number;
  ambient: string;
  ambientLow: string;
  /** How bright the shadows are. */
  ambientPower: number;
  props: Prop[];
  propColor: string;
  /** Slow drifting specks: snow, embers, dust. */
  specks?: string;
  speckRise?: number;
}

/** How far you can walk from the middle. */
export const FIELD = 44;

/** Height of the land: flat where you fight, rising into hills all around. */
export function landHeight(x: number, z: number): number {
  const out = Math.max(0, Math.hypot(x, z) - FIELD - 2);
  if (out <= 0) return 0;
  const k = Math.min(1, out / 60);
  return noise3(x * 0.05 + 9, 3, z * 0.05) * out * 0.2 + k * k * noise3(x * 0.02 + 40, 8, z * 0.02 + 5) * 34;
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
      uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) }, cloud: { value: top === low ? 0 : 1 }, flash: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 a; uniform vec3 b; uniform float cloud; uniform float flash; varying vec3 d;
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
          c += vec3(.5,.58,.75)*flash*(.25+k*lit*1.6);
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
  scene.add(new THREE.HemisphereLight(t.ambient, t.ambientLow, t.ambientPower));
  const sun = new THREE.DirectionalLight(t.sun, t.sunPower * 1.25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  const s = sun.shadow.camera;
  s.left = s.bottom = -24;
  s.right = s.top = 24;
  s.near = 1;
  s.far = 90;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(t.fog, t.fogNear, t.fogFar);
  scene.background = new THREE.Color(t.fog);
  return sun;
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
  } else if (kind === 'cactus') {
    const m = mat('#5f7f45', 0, 0.8, false, 'leather');
    const h = 1.7 + R() * 1.5;
    add(g, loft([[0, 0.2, 0.2], [h * 0.3, 0.25, 0.25], [h * 0.8, 0.23, 0.23], [h, 0.13, 0.13], [h + 0.06, 0.02, 0.02]], 40, { folds: 0.16, count: 10 }), m);
    for (const s of [-1, 1]) {
      if (R() < 0.25) continue;
      const y = h * (0.35 + R() * 0.25);
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1 * s, y, 0), new THREE.Vector3(0.42 * s, y + 0.02, 0), new THREE.Vector3(0.56 * s, y + 0.25, 0), new THREE.Vector3(0.56 * s, y + 0.75, 0)]);
      add(g, new THREE.TubeGeometry(c, 16, 0.13, 10), m);
      add(g, ball(0.13), m, 0.56 * s, y + 0.75, 0);
      if (R() < 0.5) add(g, ball(0.06), mat('#e8608a', 0, 0.6), 0.56 * s, y + 0.9, 0);
    }
  } else if (kind === 'vent') {
    // a small volcano that glows inside
    add(g, loft([[-0.1, 1.5, 1.5], [0.3, 1.1, 1.1], [0.8, 0.65, 0.65], [1.15, 0.5, 0.5]], 26, { folds: 0.12, count: 5, open: true }), mat('#352828', 0, 0.95, false, 'rock'));
    add(g, new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), neon('#ff5a14'), 0, 1.02, 0, false);
    const rim = add(g, new THREE.TorusGeometry(0.5, 0.05, 6, 24), neon('#ff8a2e'), 0, 1.14, 0, false);
    rim.rotation.x = Math.PI / 2;
    const gl = glow('#ff5a1e', 3.4, 0.55);
    gl.position.y = 1.5;
    g.add(gl);
  } else if (kind === 'statue') {
    // a pillar with a golden slug idol on top
    const st = mat(t.wall, 0, 0.9, false, 'rock');
    const gold = mat('#d8a63a', 0.95, 0.3);
    add(g, box(1.3, 0.4, 1.3), st, 0, 0.2, 0);
    add(g, cyl(0.42, 0.5, 3.2, 18), st, 0, 2, 0);
    add(g, box(1.15, 0.3, 1.15), st, 0, 3.7, 0);
    for (const y of [0.55, 3.45]) add(g, new THREE.TorusGeometry(0.48, 0.07, 8, 26), gold, 0, y, 0).rotation.x = Math.PI / 2;
    add(g, loft([[3.85, 0.5, 0.45], [4.1, 0.52, 0.46], [4.4, 0.36, 0.33], [4.7, 0.3, 0.28], [4.95, 0.14, 0.14]], 22), gold);
    for (const s of [-1, 1]) {
      add(g, cyl(0.03, 0.04, 0.3, 8), gold, 0.12 * s, 5.02, 0.05);
      add(g, ball(0.08), neon('#ff9a1e'), 0.12 * s, 5.2, 0.05, false);
    }
  } else if (kind === 'deadtree') {
    // bare and twisted, with branches like claws
    const m = mat('#2a2322', 0, 1, false, 'bark');
    const limb = (x: number, y: number, z: number, a: number, up: number, len: number, r: number, deep: number) => {
      const pts = [new THREE.Vector3(x, y, z)];
      for (let i = 0; i < 4; i++) {
        a += (R() - 0.5) * 1.3;
        up += (R() - 0.5) * 0.7;
        const q = pts[i].clone();
        q.x += Math.cos(a) * Math.cos(up) * len * 0.25;
        q.y += Math.sin(up) * len * 0.25;
        q.z += Math.sin(a) * Math.cos(up) * len * 0.25;
        pts.push(q);
      }
      const c = new THREE.CatmullRomCurve3(pts);
      const [n, e] = deep ? [10, 7] : [5, 4];
      const t2 = new THREE.TubeGeometry(c, n, r, e);
      const p = t2.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let i = 0; i <= n; i++) {
        const mid = c.getPointAt(i / n);
        for (let j = 0; j <= e; j++) {
          v.fromBufferAttribute(p, i * (e + 1) + j).sub(mid).multiplyScalar(1 - (i / n) * (deep ? 0.62 : 0.96)).add(mid);
          p.setXYZ(i * (e + 1) + j, v.x, v.y, v.z);
        }
      }
      t2.computeVertexNormals();
      add(g, t2, m);
      if (!deep) return;
      for (let i = 0; i < (deep > 1 ? 5 : 3); i++) {
        const q = c.getPointAt(0.5 + (i / 5) * 0.5);
        limb(q.x, q.y, q.z, a + i * 2.3, 0.35 + R() * 0.5, len * (0.45 + R() * 0.2), r * 0.45, deep - 1);
      }
    };
    limb(0, -0.1, 0, R() * 6, 1.45, 2.9 + R() * 0.9, 0.24, 2);
  } else if (kind === 'bones') {
    // the ribs of something huge
    const m = mat('#b5aa90', 0, 0.75, false, 'leather');
    const rib = (pts: number[][], r: number) => add(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 12, r, 7), m);
    rib([[0, 0.05, -1.9], [0, 0.25, -0.9], [0, 0.3, 0.3], [0, 0.1, 1.5]], 0.13);
    for (let i = 0; i < 6; i++) {
      const z = -1.5 + i * 0.5;
      const h = 1.2 + Math.sin(((i + 1) / 7) * Math.PI) * 1.1;
      for (const s of [-1, 1]) {
        if (R() < 0.12) continue;
        rib([[0, 0.2, z], [0.75 * s, 0.35, z], [1.05 * s, h * 0.65, z + 0.1], [0.5 * s, h, z + 0.22]], 0.065);
      }
      add(g, ball(0.19), m, 0, 0.24, z).scale.z = 0.7;
    }
  }
  g.rotation.y = R() * 6;
  return g;
}

/** Bare land. Mixes its picture at two sizes, so it doesn't look like repeated tiles on the hills. */
export function landMat(): THREE.MeshStandardMaterial {
  const sf = surface('ground');
  const m = new THREE.MeshStandardMaterial({ map: sf.map, normalMap: sf.normalMap, vertexColors: true, roughness: 1, envMapIntensity: 0.4 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', 'vec3 near = texture2D(map, vMapUv).rgb; vec3 wide = texture2D(map, vMapUv.yx*.173+.37).rgb; vec3 vast = mix(vec3(.66), texture2D(map, vMapUv*.031+.11).rgb, .6); diffuseColor.rgb *= mix(near, vec3(.6), smoothstep(30.,110.,vViewPosition.z)*.7)*mix(vec3(.66), wide, .7)*vast*2.7;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv ).xyz', 'mix(mix(texture2D( normalMap, vNormalMapUv ).xyz, texture2D( normalMap, vNormalMapUv.yx*.19+.3 ).xyz, .5), vec3(.5,.5,1.), smoothstep(20.,90.,vViewPosition.z)*.8)'));
  };
  return m;
}

/** Something solid. Bolts stop at it, and you can land on a flat top with the jetpack. */
export interface Solid {
  x: number;
  z: number;
  r: number;
  h: number;
  /** Flat on top. */
  top?: boolean;
}
export interface Chest {
  pos: THREE.Vector3;
  group: THREE.Group;
  open: number;
}
export interface Camp {
  x: number;
  z: number;
  beam: THREE.Mesh;
  flame: THREE.Sprite;
}

/** A round hunting ground with hills all around, three camps, and treasure on top of tall rocks. */
export function buildField(scene: THREE.Scene, t: Theme, moon: [string, string, string], moonRing?: string) {
  const R = Math.random;
  const size = 300;
  const geo = new THREE.PlaneGeometry(size, size, 150, 150);
  geo.rotateX(-Math.PI / 2);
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
    const h = landHeight(x, z);
    gp.setY(i, h);
    gu.setXY(i, x / 4.5, z / 4.5);
    mix.copy(dirt).lerp(dark, Math.min(1, Math.max(0, noise3(x * 0.14, 1, z * 0.14) * 2.6 - 0.8)));
    mix.lerp(cliff, Math.min(0.85, h / 22));
    // the picture on top darkens it, so start a little brighter
    const lift = Math.min(1.45, 0.55 / Math.max(mix.r, mix.g, mix.b));
    gc.set([mix.r * lift, mix.g * lift, mix.b * lift], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
  geo.computeVertexNormals();
  const floor = new THREE.Mesh(geo, landMat());
  floor.receiveShadow = true;
  scene.add(floor);

  const solids: Solid[] = [];
  const chests: Chest[] = [];
  const camps: Camp[] = [];
  const free = (x: number, z: number, r: number) => solids.every((s) => Math.hypot(s.x - x, s.z - z) > s.r + r) && camps.every((c) => Math.hypot(c.x - x, c.z - z) > 9);
  const turn = R() * 6;
  for (let i = 0; i < 3; i++) {
    const a = turn + (i / 3) * Math.PI * 2 + (R() - 0.5) * 0.4;
    camps.push(makeCamp(scene, t, Math.sin(a) * 29, Math.cos(a) * 29, a, solids));
  }
  // tall flat rocks with a treasure chest on top
  for (let i = 0; i < 3; i++) {
    const a = turn + ((i + 0.5) / 3) * Math.PI * 2 + (R() - 0.5) * 0.3;
    const d = 22 + R() * 9;
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    const h = 3.4 + i * 0.9;
    const g = new THREE.Group();
    const m = mat(t.wall, 0, 0.95, false, 'rock');
    const mesa = loft([[-0.3, 2.9, 2.7], [0.6, 2.35, 2.2], [h * 0.55, 1.95, 1.9], [h * 0.85, 2.15, 2.05], [h, 2.05, 1.95]], 44, { folds: 0.16, count: 6 });
    const uv = mesa.attributes.uv as THREE.BufferAttribute;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 2, uv.getY(j) * 0.1);
    add(g, mesa, m);
    add(g, new THREE.TorusGeometry(1.75, 0.045, 6, 48), neon('#ffcf5a'), 0, h + 0.03, 0, false).rotation.x = Math.PI / 2;
    g.position.set(x, 0, z);
    scene.add(g);
    solids.push({ x, z, r: 2.15, h, top: true });
    const c = makeChest();
    c.position.set(x, h, z);
    c.rotation.y = a + Math.PI;
    const gl = glow('#ffc247', 3, 0.4);
    gl.position.y = 0.9;
    gl.name = 'shine';
    c.add(gl);
    chests.push({ pos: c.position.clone(), group: c, open: 0 });
  }
  const put = (kind: Prop, x: number, z: number, k: number) => {
    const p = makeProp(kind, t);
    p.scale.setScalar(k);
    p.position.set(x, landHeight(x, z) - 0.06, z);
    scene.add(p);
  };
  const any = () => t.props[Math.floor(R() * t.props.length)];
  // things to hide behind
  for (let i = 0, tries = 0; i < 17 && tries < 300; tries++) {
    const a = R() * Math.PI * 2;
    const d = 9 + Math.sqrt(R()) * (FIELD - 11);
    const [x, z] = [Math.sin(a) * d, Math.cos(a) * d];
    if (!free(x, z, 4)) continue;
    const kind = any();
    const k = 1 + R() * 0.6;
    put(kind, x, z, k);
    const [r, h] = kind === 'pine' || kind === 'palm' || kind === 'deadtree' ? [0.4, 3] : kind === 'bones' ? [1.2, 1.7] : kind === 'cactus' ? [0.45, 2.4] : kind === 'spire' ? [1.25, 3.4] : kind === 'rock' ? [1.15, 1.1] : kind === 'statue' ? [0.8, 4.4] : [1.05, 1.7];
    solids.push({ x, z, r: r * k, h: h * k });
    i++;
  }
  // a thick belt around the edge, thinner up in the hills
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2 + R() * 0.05;
    const d = FIELD + 2.5 + (i % 3 === 0 ? R() * 2.5 : 5 + R() ** 1.4 * 38);
    put(any(), Math.sin(a) * d, Math.cos(a) * d, 1 + R() * 0.7 + (d - FIELD) * 0.02);
  }

  if (t.props.includes('pine') || t.props.includes('palm') || t.props.includes('cactus')) {
    const dry = t.props.includes('cactus');
    const n = dry ? 260 : t.props.includes('palm') ? 2200 : 420;
    const blade = new THREE.PlaneGeometry(0.7, 0.5);
    blade.translate(0, 0.22, 0);
    const cross = mergeGeometries([blade, blade.clone().rotateY(1.05), blade.clone().rotateY(2.1)])!;
    const nm = cross.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < nm.count; i++) nm.setXYZ(i, 0, 1, 0);
    const grass = new THREE.InstancedMesh(cross, card('grass', dry ? '#b08a50' : new THREE.Color(t.floor).lerp(new THREE.Color(t.propColor), 0.35).getStyle()), n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2;
      const d = Math.sqrt(R()) * (FIELD + 14);
      o.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      o.position.y = landHeight(o.position.x, o.position.z) - 0.02;
      o.rotation.y = R() * 6;
      o.scale.setScalar(0.6 + R() * 0.9);
      o.updateMatrix();
      grass.setMatrixAt(i, o.matrix);
    }
    grass.frustumCulled = false;
    scene.add(grass);
  }
  bakeScenery(scene);
  for (const c of chests) scene.add(c.group);
  for (const c of camps) scene.add(c.beam, c.flame);

  const big = makePlanet(46, moon[0], moon[1], moon[2], moonRing);
  big.position.set(-150, 92, -190);
  big.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m) m.fog = false;
  });
  scene.add(big);
  return { solids, chests, camps };
}

/** Tents, crates and a fire, with a red light you can see from far away. */
function makeCamp(scene: THREE.Scene, t: Theme, x: number, z: number, a: number, solids: Solid[]): Camp {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = a;
  const cloth = mat('#8a4a30', 0, 0.95).clone();
  cloth.side = THREE.DoubleSide;
  const wood = mat('#5a3d28', 0, 0.9, false, 'wood');
  const cm = mat('#6a6258', 0.5, 0.55, false, 'panel');
  const edge = mat('#2a2622', 0.7, 0.45);
  const at = (lx: number, lz: number, r: number, h: number, top = false) => {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    solids.push({ x: x + lx * c + lz * s, z: z - lx * s + lz * c, r, h, top });
  };
  for (const s of [-1, 1]) {
    const tent = new THREE.Group();
    tent.position.set(4.4 * s, 0, 3.6);
    tent.rotation.y = -0.5 * s;
    add(tent, loft([[0, 1.75, 1.6], [0.7, 1.35, 1.25], [1.7, 0.55, 0.5], [2.3, 0.12, 0.12], [2.5, 0.16, 0.16]], 40, { folds: 0.1, count: 8, open: true }), cloth);
    add(tent, cyl(0.04, 0.05, 2.9, 8), wood, 0, 1.45, 0);
    add(tent, box(0.9, 1.25, 0.1), mat('#1c120d'), 0, 0.6, -1.32).rotation.x = 0.33;
    g.add(tent);
    at(4.4 * s, 3.6, 1.6, 2.2);
  }
  for (const [px, py, pz, w, h, d, r] of [[-5, 0.5, -1.6, 1.3, 1, 1, 0.2], [-5.1, 1.35, -1.5, 0.9, 0.7, 0.8, 0.5], [-4.1, 0.35, -2.5, 0.8, 0.7, 0.7, 0.9], [5.2, 0.55, -1.8, 1.1, 1.1, 1.1, -0.4]] as const) {
    const c = new THREE.Group();
    add(c, box(w, h, d), cm);
    for (const e of [-1, 1]) {
      for (const f of [-1, 1]) add(c, box(0.08, h + 0.04, 0.08), edge, e * (w / 2 - 0.02), 0, f * (d / 2 - 0.02));
      add(c, box(w + 0.03, 0.07, d + 0.03), edge, 0, e * (h / 2 - 0.03), 0);
    }
    add(c, box(w * 0.3, 0.05, d + 0.05), neon('#ff5a3c'), 0, h * 0.2, 0, false);
    c.position.set(px, py, pz);
    c.rotation.y = r;
    g.add(c);
  }
  at(-4.8, -1.9, 1.1, 1.6);
  at(5.2, -1.8, 0.8, 1.1);
  // the fire
  const stone = rockMat(t.wall);
  for (let i = 0; i < 9; i++) {
    const b = (i / 9) * Math.PI * 2;
    add(g, boulder(i % 5, 0.8, true), stone, Math.cos(b) * 0.75, 0.08, Math.sin(b) * 0.75).scale.setScalar(0.2);
  }
  for (let i = 0; i < 4; i++) {
    const l = add(g, cyl(0.07, 0.08, 1, 8), wood, 0, 0.2, 0);
    l.rotation.set(1.2, (i / 4) * Math.PI * 2, 0, 'YXZ');
  }
  add(g, new THREE.ConeGeometry(0.26, 0.5, 9), neon('#ff7a1e'), 0, 0.35, 0, false);
  scene.add(g);
  const flame = glow('#ff7a2a', 3, 0.7);
  flame.position.set(x, 0.7, z);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.5, 60, 16, 1, true).translate(0, 30, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 1 } },
      vertexShader: 'varying float h; varying vec3 n; varying vec3 p; void main(){ h = position.y/60.; n = normalize(normalMatrix*normal); vec4 q = modelViewMatrix*vec4(position,1.); p = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
      fragmentShader: 'uniform float a; varying float h; varying vec3 n; varying vec3 p; void main(){ gl_FragColor = vec4(1.,.22,.1, a*(1.-h)*(1.-h)*pow(abs(dot(normalize(n),p)),1.5)*.6); }',
    }),
  );
  beam.position.set(x, 0, z);
  return { x, z, beam, flame };
}

/** Joins scenery that shares a material, a stretch of the level at a time, so phones draw far fewer things. */
export function bakeScenery(scene: THREE.Scene) {
  const groups = new Map<string, { m: THREE.Material; list: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const gone: THREE.Object3D[] = [];
  scene.updateMatrixWorld(true);
  for (const o of scene.children) {
    if (!(o instanceof THREE.Group)) continue;
    o.traverse((c) => {
      const mesh = c as THREE.Mesh;
      if (!mesh.isMesh) return;
      const at = mesh.getWorldPosition(new THREE.Vector3());
      const key = `${(mesh.material as THREE.Material).uuid}|${Math.floor(at.x / 34)},${Math.floor(at.z / 34)}|${mesh.castShadow}|${mesh.receiveShadow}|${Object.keys(mesh.geometry.attributes).sort()}|${!!mesh.geometry.index}`;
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
    const n = 220;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      a[i * 3] = (Math.random() - 0.5) * 34;
      a[i * 3 + 1] = Math.random() * 9;
      a[i * 3 + 2] = (Math.random() - 0.5) * 34;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color, map: glowTexture(), size: 0.13, transparent: true, opacity: 0.8, depthWrite: false }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
  }
  update(dt: number, t: number, at: THREE.Vector3) {
    this.pts.position.set(at.x, 0, at.z);
    const p = this.pts.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      p.setY(i, (p.getY(i) + this.rise * dt + 18) % 9);
      p.setX(i, p.getX(i) + Math.sin(t + i) * 0.3 * dt);
    }
    p.needsUpdate = true;
  }
}
