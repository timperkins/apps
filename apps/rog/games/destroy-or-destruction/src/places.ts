import * as THREE from 'three';
import { glow } from './fx';
import { add, box, mat, neon } from './models';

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
  rust: { ...base, indoor: true, floor: '#6b5a4c', floor2: '#50443a', wall: '#5d4a3c', accent: '#ffae4a', skyTop: '#17121c', skyLow: '#17121c', fog: '#1d1418', sun: '#ffe2ba', sunPower: 1.9, ambient: '#b08a78', ambientLow: '#3a2620', props: ['crate', 'pipe'], propColor: '#8d6a4a' },
  shark: { ...base, indoor: true, floor: '#4c5a62', floor2: '#3b464d', wall: '#46545c', accent: '#4de0c8', skyTop: '#0e151c', skyLow: '#0e151c', fog: '#101a20', sun: '#dff4ff', sunPower: 1.9, ambient: '#80a8b8', ambientLow: '#22343a', props: ['crate', 'pipe'], propColor: '#5f7480' },
  night: { ...base, indoor: true, floor: '#4a4056', floor2: '#383042', wall: '#43384f', accent: '#ff5ad0', skyTop: '#120c18', skyLow: '#120c18', fog: '#160f1e', sun: '#f0dcff', sunPower: 1.8, ambient: '#9a80b8', ambientLow: '#2c2038', props: ['crate', 'pipe'], propColor: '#5d4a70' },
  giant: { ...base, indoor: true, floor: '#474450', floor2: '#34323c', wall: '#3c3a46', accent: '#ff3a3a', skyTop: '#100c12', skyLow: '#100c12', fog: '#170e13', sun: '#ffe4dc', sunPower: 1.9, ambient: '#9c8c9c', ambientLow: '#3a1c20', props: ['pipe', 'crate'], propColor: '#5a5566' },
} satisfies Record<string, Theme>;

function floorTexture(t: Theme): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = t.floor;
  g.fillRect(0, 0, 512, 512);
  if (t.indoor) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = Math.random() < 0.3 ? t.floor2 : t.floor;
      g.fillRect(x * 128, y * 128, 128, 128);
      g.strokeStyle = '#0006';
      g.lineWidth = 5;
      g.strokeRect(x * 128, y * 128, 128, 128);
      g.strokeStyle = '#ffffff14';
      g.lineWidth = 2;
      g.strokeRect(x * 128 + 5, y * 128 + 5, 118, 118);
      g.fillStyle = '#0005';
      for (const [a, b] of [[14, 14], [114, 14], [14, 114], [114, 114]]) g.fillRect(x * 128 + a - 3, y * 128 + b - 3, 6, 6);
    }
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = i % 2 ? '#ffffff0c' : '#00000022';
      g.lineWidth = 1 + Math.random() * 2;
      g.beginPath();
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      g.moveTo(x, y);
      g.lineTo(x + Math.random() * 60 - 30, y + Math.random() * 60 - 30);
      g.stroke();
    }
  } else {
    for (let i = 0; i < 900; i++) {
      g.globalAlpha = 0.12 + Math.random() * 0.22;
      g.fillStyle = Math.random() < 0.7 ? t.floor2 : t.floor;
      const r = 3 + Math.random() * 26;
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      for (const ox of [0, -512, 512]) for (const oy of [0, -512, 512]) {
        if (x + ox < -30 || x + ox > 542 || y + oy < -30 || y + oy > 542) continue;
        g.beginPath();
        g.ellipse(x + ox, y + oy, r, r * 0.6, i, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function sky(scene: THREE.Scene, top: string, low: string) {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(low) } },
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 a; uniform vec3 b; varying float h; void main(){ gl_FragColor = vec4(mix(b,a,smoothstep(-.02,.42,h)),1.); \n#include <colorspace_fragment>\n }',
    }),
  );
  m.name = 'sky';
  m.renderOrder = -10;
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

export function lights(scene: THREE.Scene, t: Theme): THREE.DirectionalLight {
  scene.add(new THREE.HemisphereLight(t.ambient, t.ambientLow, 1.7));
  const sun = new THREE.DirectionalLight(t.sun, t.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const s = sun.shadow.camera;
  s.left = s.bottom = -17;
  s.right = s.top = 17;
  s.near = 1;
  s.far = 60;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(t.fog, 24, t.fogFar);
  scene.background = new THREE.Color(t.fog);
  return sun;
}

export function makeProp(kind: Prop, t: Theme): THREE.Group {
  const g = new THREE.Group();
  const m = mat(t.propColor, 0, 0.9, true);
  const R = Math.random;
  const stone = mat(t.wall, 0, 0.95, true);
  if (kind === 'pine') {
    add(g, new THREE.CylinderGeometry(0.14, 0.22, 1.4, 7), mat('#54402e'), 0, 0.6, 0);
    const h = 0.85 + R() * 0.5;
    for (let i = 0; i < 4; i++) {
      const c = add(g, new THREE.ConeGeometry((1.35 - i * 0.28) * h, 1.35 * h, 9), m, (R() - 0.5) * 0.1, (1.4 + i * 0.8) * h, (R() - 0.5) * 0.1);
      c.rotation.y = R() * 6;
    }
  } else if (kind === 'rock' || kind === 'spire') {
    const n = kind === 'rock' ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const s = 0.5 + R() * 0.8;
      const r = add(g, new THREE.IcosahedronGeometry(s, 1), kind === 'rock' ? stone : m, (R() - 0.5) * 1.3, s * 0.35, (R() - 0.5) * 1.3);
      r.rotation.set(R() * 6, R() * 6, R() * 6);
      r.scale.set(1, kind === 'spire' ? 1.1 : 0.75, 0.9);
    }
    if (kind === 'spire') {
      const c = add(g, new THREE.ConeGeometry(0.7, 3.5 + R() * 2.5, 6), m, 0, 1.8, 0);
      c.rotation.set((R() - 0.5) * 0.3, R() * 6, (R() - 0.5) * 0.3);
    }
  } else if (kind === 'ice' || kind === 'crystal') {
    const cm = new THREE.MeshStandardMaterial({
      color: t.propColor, roughness: 0.18, metalness: 0.1, flatShading: true,
      emissive: t.propColor, emissiveIntensity: kind === 'crystal' ? 0.45 : 0.12,
    });
    for (let i = 0; i < 4; i++) {
      const h = 1 + R() * 2.4;
      const c = add(g, new THREE.CylinderGeometry(0.02, 0.3 + R() * 0.2, h, 6), cm, (R() - 0.5) * 1.1, h * 0.42, (R() - 0.5) * 1.1);
      c.rotation.set((R() - 0.5) * 0.7, R() * 6, (R() - 0.5) * 0.7);
    }
  } else if (kind === 'mushroom') {
    for (let i = 0; i < 3; i++) {
      const h = 0.8 + R() * 1.8;
      const x = (R() - 0.5) * 1.5;
      const z = (R() - 0.5) * 1.5;
      add(g, new THREE.CylinderGeometry(0.1, 0.17, h, 8), mat('#b9ad95'), x, h / 2, z);
      add(g, new THREE.SphereGeometry(0.55 + R() * 0.3, 14, 8, 0, 7, 0, Math.PI / 2), m, x, h - 0.1, z).scale.y = 0.7;
    }
  } else if (kind === 'palm') {
    const h = 2.4 + R();
    const tr = add(g, new THREE.CylinderGeometry(0.12, 0.2, h, 7), mat('#6b5238'), 0, h / 2, 0);
    tr.rotation.z = 0.08;
    for (let i = 0; i < 8; i++) {
      const l = add(g, new THREE.ConeGeometry(0.28, 2, 4), m, 0, h, 0);
      l.geometry.translate(0, 1, 0);
      l.scale.z = 0.25;
      l.rotation.set(0, (i / 8) * 6.28, 1.75 + R() * 0.3, 'YXZ');
    }
  } else if (kind === 'lantern') {
    add(g, box(0.5, 0.25, 0.5), stone, 0, 0.12, 0);
    add(g, box(0.18, 0.9, 0.18), stone, 0, 0.65, 0);
    add(g, box(0.34, 0.34, 0.34), neon(t.accent), 0, 1.25, 0, false);
    const roof = add(g, new THREE.ConeGeometry(0.5, 0.35, 4), stone, 0, 1.6, 0);
    roof.rotation.y = Math.PI / 4;
    const gl = glow(t.accent, 2, 0.5);
    gl.position.y = 1.25;
    g.add(gl);
  } else if (kind === 'crate' || kind === 'metal') {
    const cm = mat(t.propColor, 0.4, 0.6);
    for (const [x, y, z, s] of [[0, 0.5, 0, 1], [1.05, 0.4, 0.15, 0.8], [0.1, 1.35, 0.05, 0.7]] as const) {
      const c = new THREE.Group();
      add(c, box(s, s, s), cm);
      for (const e of [-1, 1]) add(c, box(s * 1.05, s * 0.12, s * 1.05), mat('#2c2a33', 0.6, 0.5), 0, e * s * 0.44, 0);
      add(c, box(s * 0.3, s * 0.08, s * 1.06), neon(t.accent), 0, 0, 0, false);
      c.position.set(x, y, z);
      c.rotation.y = R() * 0.5;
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

/** Rooms run away from the camera, toward -z. Room 0 starts at z = 0. */
export function buildPlace(scene: THREE.Scene, t: Theme, width: number, lengths: number[], metal: boolean[], crates = false) {
  const total = lengths.reduce((a, b) => a + b, 0);
  const tex = floorTexture(t);
  const wide = t.indoor ? width : 130;
  const long = t.indoor ? total + 8 : total + 90;
  tex.repeat.set(wide / 8, long / 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(wide, long), new THREE.MeshStandardMaterial({ map: tex, roughness: t.indoor ? 0.55 : 0.98, metalness: t.indoor ? 0.35 : 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -total / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wallMat = mat(t.wall, t.indoor ? 0.45 : 0, t.indoor ? 0.55 : 0.95);
  const darkMat = mat('#24222b', 0.6, 0.5);
  const solids: Solid[] = [];

  if (t.indoor) {
    for (const s of [-1, 1]) {
      add(scene, box(0.5, 3.4, total + 6), wallMat, s * (width / 2 + 0.25), 1.7, -total / 2);
      add(scene, box(0.12, 0.12, total), neon(t.accent), s * (width / 2 - 0.06), 0.35, -total / 2, false);
      add(scene, box(0.7, 0.25, total + 6), darkMat, s * (width / 2 + 0.15), 3.5, -total / 2);
      for (let z = -3; z > -total; z -= 6) {
        add(scene, box(0.5, 3.4, 0.7), darkMat, s * (width / 2 - 0.15), 1.7, z);
        add(scene, box(0.08, 1.3, 1.8), mat('#1b2438', 0.2, 0.2), s * (width / 2 - 0.02), 2, z - 3, false);
      }
    }
  } else {
    // hills on both sides
    for (let z = 10; z > -total - 40; z -= 3.6) for (const s of [-1, 1]) {
      const p = makeProp(t.props[Math.floor(Math.random() * t.props.length)], t);
      p.position.set(s * (width / 2 + 1.6 + Math.random() * 2), 0, z + Math.random() * 2);
      scene.add(p);
      if (Math.random() < 0.7) {
        const q = makeProp(t.props[Math.floor(Math.random() * t.props.length)], t);
        q.scale.setScalar(1.3 + Math.random());
        q.position.set(s * (width / 2 + 7 + Math.random() * 14), 0, z);
        scene.add(q);
      }
    }
    for (let i = 0; i < 16; i++) {
      const r = 14 + Math.random() * 20;
      const hill = add(scene, new THREE.ConeGeometry(r, r * (0.7 + Math.random() * 0.5), 7), mat(t.wall, 0, 1, true), (i - 7.5) * 13, -2, -total - 48 - Math.random() * 25, false);
      hill.rotation.y = Math.random() * 6;
    }
  }

  // a few things to walk around inside the rooms
  let z0 = 0;
  lengths.forEach((len, i) => {
    if (len >= 14 && i < lengths.length - 1) {
      for (const s of [-1, 1]) {
        const p = makeProp(crates ? 'metal' : t.indoor ? t.props[0] : t.props.includes('rock') ? 'rock' : t.props[0], t);
        const x = s * (width / 2 - 1.7);
        const z = z0 - len * (0.35 + Math.random() * 0.3);
        p.position.set(x, 0, z);
        scene.add(p);
        solids.push({ x, z, r: 1.15, group: p, cut: crates });
      }
    }
    z0 -= len;
  });

  const gates: Gate[] = [];
  let z = 0;
  for (let i = 0; i < lengths.length - 1; i++) {
    z -= lengths[i];
    const g = new THREE.Group();
    g.position.z = z;
    const side = width / 2 - 1.8;
    for (const s of [-1, 1]) {
      const h = t.indoor ? 3.4 : 2.4;
      add(g, box(side, h, 0.6), t.indoor ? wallMat : mat(t.wall, 0, 0.95, true), s * (1.8 + side / 2), h / 2, 0);
      add(g, box(0.4, h + 0.4, 0.9), darkMat, s * 1.95, h / 2 + 0.2, 0);
    }
    const leaves: THREE.Object3D[] = [];
    const lightMat = new THREE.MeshBasicMaterial({ color: '#ff4b4b' });
    const isMetal = metal[i] ?? false;
    for (const s of [-1, 1]) {
      const l = new THREE.Group();
      l.position.x = s * 0.9;
      if (isMetal) {
        add(l, box(1.8, 2.6, 0.4), mat('#8d929e', 0.85, 0.38), 0, 1.3, 0);
        for (const y of [0.35, 1.3, 2.25]) add(l, box(1.82, 0.12, 0.5), mat('#4b4f5a', 0.8, 0.45), 0, y, 0);
        for (const y of [0.8, 1.8]) for (const x of [-0.7, 0, 0.7]) add(l, new THREE.SphereGeometry(0.05, 8, 6), mat('#c9ccd4', 0.9, 0.3), x, y, 0.22);
      } else {
        add(l, box(1.8, 2.6, 0.3), mat('#5c5a68', 0.7, 0.45), 0, 1.3, 0);
        add(l, box(0.14, 2.2, 0.34), lightMat, -s * 0.7, 1.3, 0, false);
        add(l, box(1.1, 0.7, 0.34), mat('#3a3944', 0.7, 0.5), s * 0.2, 1.3, 0);
      }
      g.add(l);
      leaves.push(l);
    }
    const light = add(g, box(1.4, 0.16, 0.16), lightMat, 0, 2.85, 0.4, false);
    if (t.indoor) add(g, box(4.3, 0.8, 0.7), darkMat, 0, 3.05, 0);
    scene.add(g);
    gates.push({ z, open: false, metal: isMetal, cuts: 0, group: g, leaves, light, t: 0 });
  }
  return { total, solids, gates };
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
