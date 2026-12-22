import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow, glowTexture } from './fx';
import { bootShape, eyeTexture, hairShape, handShape, headShape, loft, type Ring } from './shapes';
import { noise3, surface, type Kind } from './surfaces';

type C = THREE.ColorRepresentation;

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Shared materials with real grain: cloth by default, scuffed metal when metal is set. */
export function mat(color: C, metal = 0, rough = 0.82, flat = false, kind: Kind = metal > 0.25 ? 'metal' : 'cloth'): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${metal}|${rough}|${flat}|${kind}`;
  let m = mats.get(key);
  if (!m) {
    const s = surface(kind);
    m = new THREE.MeshStandardMaterial({ color, metalness: Math.min(1, metal * 1.25), roughness: Math.min(1, rough * 1.1), flatShading: flat, map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap });
    m.normalScale.setScalar(kind === 'skin' ? 0.25 : 0.7);
    mats.set(key, m);
  }
  return m;
}
const lit = new Map<string, THREE.MeshBasicMaterial>();
export function neon(color: C): THREE.MeshBasicMaterial {
  const key = new THREE.Color(color).getHexString();
  let m = lit.get(key);
  if (!m) lit.set(key, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.9) })));
  return m;
}

export function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = shadow;
  parent.add(mesh);
  return mesh;
}
/** A box whose texture keeps the same size however big the box is. */
export function box(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const k = Math.max(w, h, d) < 0.5 ? 2 : 0.5;
  [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([a, b], f) => {
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, uv.getX(i) * a * k, uv.getY(i) * b * k);
  });
  return g;
}
const caps = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10);
const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r: number) => new THREE.SphereGeometry(r, 18, 14);

// ---------- weapons ----------

export interface Weapon {
  group: THREE.Group;
  length: number;
  color: THREE.Color;
  setColor(c: C): void;
  setLength(l: number): void;
}

/** Light that fades out toward the edge of the shape, so the blade has no hard outline. */
function bladeGlow(power: number, falloff: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color() }, a: { value: power }, f: { value: falloff } },
    vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n = normalize(normalMatrix*normal); vec4 q = modelViewMatrix*vec4(position,1.); p = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
    fragmentShader: 'uniform vec3 c; uniform float a; uniform float f; varying vec3 n; varying vec3 p; void main(){ gl_FragColor = vec4(c, a*pow(abs(dot(normalize(n),p)), f)); \n#include <colorspace_fragment>\n }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Points along +z from the hand. */
export function makeSaber(color: C, length = 1.2, double = false): Weapon {
  const group = new THREE.Group();
  const hilt = add(group, cyl(0.032, 0.036, 0.27), mat('#8d929b', 0.85, 0.35), 0, 0, 0.02);
  hilt.rotation.x = Math.PI / 2;
  const grip = add(group, cyl(0.039, 0.039, 0.12), mat('#22222a', 0.2, 0.7), 0, 0, -0.03);
  grip.rotation.x = Math.PI / 2;
  const coreMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.2, 2.2) });
  const haloMat = bladeGlow(1.1, 0.9);
  const softMat = bladeGlow(0.55, 2.4);
  const blades: THREE.Group[] = [];
  for (const dir of double ? [1, -1] : [1]) {
    const b = new THREE.Group();
    b.position.z = 0.15 * dir;
    b.scale.z = dir;
    for (const [r, m] of [[0.026, coreMat], [0.06, haloMat], [0.2, softMat]] as const) {
      const g = new THREE.CapsuleGeometry(r, 1, 4, 10);
      g.rotateX(Math.PI / 2);
      g.translate(0, 0, 0.5);
      add(b, g, m, 0, 0, 0, false);
    }
    group.add(b);
    blades.push(b);
  }
  const w: Weapon = {
    group,
    length,
    color: new THREE.Color(),
    setColor(c) {
      w.color.set(c);
      coreMat.color.set('#ffffff').lerp(w.color, 0.3).multiplyScalar(2.1);
      haloMat.uniforms.c.value.set(c);
      softMat.uniforms.c.value.set(c);
    },
    setLength(l) {
      w.length = l;
      blades.forEach((b, i) => (b.scale.z = Math.max(0.001, l * (i ? -0.75 : 1))));
    },
  };
  w.setColor(color);
  w.setLength(length);
  return w;
}

export function makeStick(): Weapon {
  const group = new THREE.Group();
  const s = add(group, cyl(0.028, 0.034, 1.35), mat('#8a5a33', 0, 0.75), 0, 0, 0.42);
  s.rotation.x = Math.PI / 2;
  for (const z of [-0.05, 0.05]) {
    const w = add(group, cyl(0.041, 0.041, 0.07), mat('#d9c7a2'), 0, 0, z);
    w.rotation.x = Math.PI / 2;
  }
  return { group, length: 1.1, color: new THREE.Color('#ffe9c2'), setColor() {}, setLength() {} };
}

/** The robots' weapon: a dark rod with a hot end. */
export function makeBaton(color: C): Weapon {
  const group = new THREE.Group();
  const s = add(group, cyl(0.03, 0.035, 0.7), mat('#33343d', 0.7, 0.4), 0, 0, 0.2);
  s.rotation.x = Math.PI / 2;
  const t = add(group, caps(0.05, 0.4), neon(color), 0, 0, 0.72, false);
  t.rotation.x = Math.PI / 2;
  const g = glow(color, 0.7, 0.45);
  g.position.z = 0.75;
  group.add(g);
  return { group, length: 1, color: new THREE.Color(color), setColor() {}, setLength() {} };
}

export function makeGun(color: C = '#ff5a3c', big = false): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('#3b3d47', 0.75, 0.35);
  add(g, box(0.07, 0.1, 0.36), steel, 0, 0.03, 0.12);
  add(g, box(0.05, 0.15, 0.07), mat('#1c1c22', 0.2, 0.7), 0, -0.06, -0.02);
  const b = add(g, cyl(0.028, 0.034, 0.22), mat('#9a9ea8', 0.9, 0.3), 0, 0.045, 0.38);
  b.rotation.x = Math.PI / 2;
  add(g, box(0.078, 0.025, 0.2), neon(color), 0, 0.04, 0.12, false);
  if (big) g.scale.setScalar(1.35);
  return g;
}

// ---------- people and robots ----------

export type Action = 'none' | 'windup' | 'swing' | 'recover' | 'block' | 'roll' | 'stun' | 'slam' | 'shoot' | 'leap' | 'dead';

export interface Look {
  kind: 'human' | 'robot';
  scale: number;
  main: C;
  dark: C;
  trim: C;
  skin?: C;
  hair?: C;
  /** Eye or visor color. */
  eye: C;
  headScale?: number;
  bulk?: number;
  armor?: boolean;
  cape?: C;
  hood?: C;
  horns?: number;
  crown?: C;
  spikes?: C;
  beard?: boolean;
  age?: number;
}

const bodies = new Map<Look, THREE.Object3D[][]>();

/** Joins the meshes of one joint that share a material. */
function joinMeshes(joint: THREE.Group) {
  const groups = new Map<string, THREE.Mesh[]>();
  for (const c of joint.children) {
    const m = c as THREE.Mesh;
    if (!m.isMesh || m.children.length) continue;
    const key = `${(m.material as THREE.Material).uuid}|${m.castShadow}|${Object.keys(m.geometry.attributes).sort()}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const g = mergeGeometries(list.map((m) => {
      m.updateMatrix();
      const x = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      x.applyMatrix4(m.matrix);
      // a mirrored part would be inside out
      if (m.matrix.determinant() < 0) {
        for (const a of Object.values(x.attributes) as THREE.BufferAttribute[]) {
          const s = a.itemSize;
          for (let i = 0; i < a.count; i += 3) for (let k = 0; k < s; k++) {
            const t = a.array[(i + 1) * s + k];
            a.array[(i + 1) * s + k] = a.array[(i + 2) * s + k];
            a.array[(i + 2) * s + k] = t;
          }
        }
      }
      return x;
    }));
    if (!g) continue;
    const first = list[0];
    const mesh = add(joint, g, first.material as THREE.Material, 0, 0, 0, first.castShadow);
    mesh.receiveShadow = first.receiveShadow;
    joint.remove(...list);
  }
}

export class Rig {
  root = new THREE.Group();
  body = new THREE.Group();
  private hips = new THREE.Group();
  private upper = new THREE.Group();
  private head = new THREE.Group();
  private armR = new THREE.Group();
  private armL = new THREE.Group();
  private foreR = new THREE.Group();
  private foreL = new THREE.Group();
  handR = new THREE.Group();
  handL = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private cape?: THREE.Mesh;
  private flash: THREE.Mesh[] = [];
  private flashT = 0;
  private t = Math.random() * 9;
  private phase = 0;
  weapon?: Weapon;
  tip = new THREE.Object3D();
  base = new THREE.Object3D();
  /** Which swing of a combo: 0 from the right, 1 from the left, 2 overhead, 3 spin. */
  combo = 0;
  gunUp = 0;

  constructor(public look: Look) {
    const L = look;
    const robot = L.kind === 'robot';
    const k = L.bulk ?? 1;
    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = 0.93;
    this.hips.add(this.upper);
    this.head.position.y = 0.605;
    this.head.scale.setScalar(L.headScale ?? 1);
    this.upper.add(this.head);
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.1 * k * s, -0.03, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      hip.add(knee);
      this.hips.add(hip);
      this.legs.push({ hip, knee });
      // the model faces +z, so its right hand is at -x
      const [arm, fore, hand] = s === -1 ? [this.armR, this.foreR, this.handR] : [this.armL, this.foreL, this.handL];
      arm.position.set((robot ? 0.25 : 0.205) * k * s, 0.49, 0);
      fore.position.y = -0.3;
      hand.position.y = -0.29;
      fore.add(hand);
      arm.add(fore);
      this.upper.add(arm);
    }
    this.build(robot, k);

    if (L.cape) {
      const g = new THREE.PlaneGeometry(1, 1.32, 28, 12);
      g.translate(0, -0.66, 0);
      const m = mat(L.cape, 0, 0.95, false, 'cloth').clone();
      m.side = THREE.DoubleSide;
      this.cape = add(this.upper, g, m, 0, 0.53, -0.1 * k);
    }

    this.root.scale.setScalar(L.scale);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) this.flash.push(m);
    });
  }

  /** Builds the body once for each look, then copies it for every later character. */
  private build(robot: boolean, k: number) {
    const joints = [this.hips, this.upper, this.head, this.armR, this.armL, this.foreR, this.foreL, this.handR, this.handL, ...this.legs.flatMap((l) => [l.hip, l.knee])];
    const parts = bodies.get(this.look);
    if (parts) {
      joints.forEach((j, i) => parts[i].forEach((o) => j.add(o.clone())));
      return;
    }
    if (robot) this.robotBody(k);
    else this.humanBody(k);
    this.extras(k);
    bodies.set(this.look, joints.map((j) => {
      joinMeshes(j);
      return j.children.filter((c) => !(c instanceof THREE.Group)).map((c) => c.clone());
    }));
  }

  private humanBody(k: number) {
    const L = this.look;
    const cloth = mat(L.main, 0, 0.9);
    const dark = mat(L.dark, 0, 0.92);
    const plate = mat(L.trim, 0.75, 0.42);
    const leather = mat('#3b2a1e', 0, 0.75, false, 'leather');
    const glove = mat(L.armor ? '#201b1c' : '#4a3424', 0, 0.7, false, 'leather');
    const s3 = (r: Ring[]): Ring[] => r.map(([y, x, z, o]) => [y, x * k, z * k, (o ?? 0) * k]);

    // hips and legs
    add(this.hips, loft(s3([[-0.13, 0.09, 0.08], [-0.07, 0.15, 0.105], [0.02, 0.155, 0.105], [0.12, 0.135, 0.09]])), dark);
    for (const { hip, knee } of this.legs) {
      add(hip, loft(s3([[-0.47, 0.052, 0.056], [-0.42, 0.06, 0.066, 0.004], [-0.3, 0.068, 0.075, 0.006], [-0.14, 0.083, 0.092], [0, 0.088, 0.095], [0.05, 0.06, 0.07]]), 18, { folds: 0.05, count: 5 }), dark);
      add(knee, loft(s3([[-0.42, 0.04, 0.046, -0.008], [-0.34, 0.045, 0.05, -0.012], [-0.2, 0.058, 0.066, -0.016], [-0.1, 0.062, 0.068, -0.01], [0.0, 0.064, 0.068], [0.03, 0.055, 0.058]])), leather);
      add(knee, bootShape(1 + (k - 1) * 0.6), leather, 0, -0.427, 0.045);
      for (const y of [-0.12, -0.27]) add(knee, loft(s3([[y - 0.014, 0.064, 0.071, -0.013], [y + 0.014, 0.066, 0.073, -0.013]])), mat('#241811', 0, 0.7, false, 'leather'));
      if (L.armor) {
        add(knee, loft(s3([[-0.31, 0.04, 0.03, 0.028], [-0.2, 0.056, 0.036, 0.034], [-0.08, 0.06, 0.036, 0.04], [-0.05, 0.045, 0.03, 0.038]]), 16), plate);
        add(knee, ball(0.052 * k), plate, 0, 0.005, 0.04).scale.set(1, 1.05, 0.62);
      }
    }

    // chest, belly and shoulders in cloth
    add(this.upper, loft(s3([[0, 0.135, 0.092], [0.08, 0.128, 0.088, 0.002], [0.2, 0.148, 0.1, 0.006], [0.34, 0.175, 0.113, 0.01], [0.45, 0.178, 0.1, 0.0], [0.53, 0.135, 0.075, -0.012], [0.575, 0.07, 0.06, -0.012]]), 28, { folds: 0.018, count: 7 }), cloth);
    // the tunic's skirt hangs in folds
    const skirt = cloth.clone();
    skirt.side = THREE.DoubleSide;
    add(this.upper, loft(s3([[-0.36, 0.262, 0.215], [-0.2, 0.232, 0.185], [-0.06, 0.196, 0.148], [0.03, 0.156, 0.112], [0.09, 0.138, 0.096]]), 60, { folds: 0.09, count: 11, open: true }), skirt);
    add(this.upper, loft(s3([[0.045, 0.143, 0.1], [0.06, 0.147, 0.104], [0.105, 0.143, 0.101], [0.12, 0.138, 0.096]]), 28), leather);
    add(this.upper, box(0.055, 0.048, 0.016), mat('#a98a4e', 0.9, 0.4), 0, 0.083, 0.106 * k);
    for (const [x, w] of [[-0.09, 0.045], [0.1, 0.035]] as const) add(this.upper, box(w, 0.07, 0.035), leather, x * k, 0.055, 0.088 * k);
    // collar, one side crossing over the other
    for (const s of [-1, 1]) {
      const c = add(this.upper, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.075 * s, 0.575, -0.045), new THREE.Vector3(0.088 * s, 0.56, 0.02), new THREE.Vector3(0.055 * s, 0.49, 0.086),
        new THREE.Vector3(-0.012 * s, 0.36, 0.122), new THREE.Vector3(-0.07 * s, 0.2, 0.104),
      ].map((v) => v.multiply(new THREE.Vector3(k, 1, k)))), 28, 0.019 * k, 8), mat(L.armor ? L.dark : L.trim, 0, 0.9));
      c.scale.z = 1;
    }
    if (L.armor) {
      add(this.upper, loft(s3([[0.19, 0.125, 0.09, 0.022], [0.23, 0.152, 0.106, 0.022], [0.35, 0.184, 0.124, 0.018], [0.44, 0.186, 0.112, 0.008], [0.5, 0.15, 0.09, 0]]), 32, { power: 0.88 }), plate);
      add(this.upper, loft(s3([[0.13, 0.136, 0.096, 0.01], [0.16, 0.143, 0.102, 0.012], [0.21, 0.138, 0.1, 0.014]]), 28), plate);
      const seam = mat('#17161a', 0.6, 0.6);
      add(this.upper, box(0.006, 0.23, 0.01), seam, 0, 0.34, 0.139 * k).rotation.x = -0.02;
      if (L.hood) for (const [x, c] of [[0.045, L.eye], [0.063, '#d8a24a']] as const) add(this.upper, box(0.01, 0.03, 0.006), neon(c), x * k, 0.38, 0.138 * k, false);
    }

    // arms
    for (const [arm, fore, hand, s] of [[this.armR, this.foreR, this.handR, -1], [this.armL, this.foreL, this.handL, 1]] as const) {
      add(arm, loft(s3([[-0.33, 0.044, 0.046], [-0.27, 0.05, 0.053], [-0.15, 0.058, 0.061], [-0.04, 0.066, 0.07], [0.03, 0.058, 0.064], [0.062, 0.028, 0.034]]), 18, { folds: 0.07, count: 4 }), cloth);
      add(fore, loft(s3([[-0.26, 0.03, 0.032], [-0.2, 0.036, 0.039], [-0.09, 0.047, 0.049], [0, 0.046, 0.048], [0.03, 0.036, 0.038]]), 18), L.armor ? cloth : leather);
      if (L.armor) {
        add(fore, loft(s3([[-0.25, 0.037, 0.04], [-0.23, 0.041, 0.044], [-0.1, 0.053, 0.056], [-0.05, 0.053, 0.056], [-0.035, 0.047, 0.05]]), 20), plate);
        // layered shoulder guards
        for (let i = 0; i < 3; i++) {
          const g = new THREE.SphereGeometry((0.093 - i * 0.004) * k, 22, 12, 0, Math.PI * 2, 0, 1.25);
          g.scale(0.92, 0.8, 1.05);
          const m = add(arm, g, plate, (0.012 + i * 0.013) * s, 0.012 - i * 0.038, 0);
          m.rotation.z = -s * (0.35 + i * 0.13);
        }
      } else for (const y of [-0.06, -0.13, -0.2]) add(fore, loft(s3([[y - 0.01, 0.043 + y * 0.03, 0.046 + y * 0.03], [y + 0.01, 0.052 + y * 0.05, 0.055 + y * 0.05]])), mat('#8a7a5e', 0, 0.95));
      const h = add(hand, handShape(k * 1.08), L.armor || L.hood ? glove : mat(L.skin ?? '#c98f68', 0, 0.55, false, 'skin'), 0, 0.012, 0);
      h.scale.x = -s;
    }

    // neck and head
    const age = L.age ?? 1;
    const skinC = new THREE.Color(L.skin ?? '#c98f68');
    if (L.hood) {
      add(this.upper, loft(s3([[0.5, 0.09, 0.08, -0.01], [0.6, 0.066, 0.066, -0.004], [0.7, 0.062, 0.062, 0]])), dark);
      // a scarred iron mask deep inside the hood
      const mask = add(this.head, headShape({ skin: '#4a474e', brow: '#1c1a1e', age: 1 }), mat('#ffffff', 0.85, 0.42, false, 'metal').clone(), 0, 0.13, 0.004);
      (mask.material as THREE.MeshStandardMaterial).vertexColors = true;
      const hoodMat = mat(L.hood, 0, 0.95).clone();
      hoodMat.side = THREE.DoubleSide;
      const g = new THREE.SphereGeometry(1, 48, 40);
      const p = g.attributes.position as THREE.BufferAttribute;
      const idx: number[] = [];
      const open: boolean[] = [];
      for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        open.push(z > 0.35 && (x / 0.72) ** 2 + ((y + 0.16) / 0.92) ** 2 < 1);
        const peak = Math.max(0, z) * Math.max(0, y) * 0.07;
        const fold = 1 + Math.sin(Math.atan2(x, y + 1.4) * 22) * 0.022 * (1 - Math.max(0, z));
        const wide = 1 + Math.max(0, -y) * 0.35;
        p.setXYZ(i, x * 0.107 * fold * wide, y * 0.16 + 0.005 + peak * 0.2, z * (z > 0 ? 0.142 : 0.137) * fold + peak);
      }
      const src = g.index!;
      for (let i = 0; i < src.count; i += 3) {
        const t = [src.getX(i), src.getX(i + 1), src.getX(i + 2)];
        if (!t.every((v) => open[v])) idx.push(...t);
      }
      g.setIndex(idx);
      g.computeVertexNormals();
      add(this.head, g, hoodMat, 0, 0.13, -0.006);
      // cloth gathered around the neck
      add(this.upper, loft(s3([[0.47, 0.2, 0.135, -0.01], [0.53, 0.165, 0.125, -0.008], [0.585, 0.118, 0.11, 0], [0.63, 0.09, 0.095, 0]]), 44, { folds: 0.05, count: 8, open: true }), hoodMat);
      for (const s of [-1, 1]) {
        add(this.head, ball(0.0085), neon(L.eye), 0.031 * s, 0.146, 0.087, false).scale.set(1.5, 0.7, 0.6);
        const gl = glow(L.eye, 0.09, 0.8);
        gl.position.set(0.031 * s, 0.146, 0.098);
        this.head.add(gl);
      }
      return;
    }
    const skin = mat(skinC, 0, 0.55, false, 'skin');
    add(this.upper, loft(s3([[0.52, 0.075, 0.066, -0.014], [0.58, 0.052, 0.054, -0.01], [0.66, 0.049, 0.052, -0.004], [0.72, 0.05, 0.054, 0.0]])), skin);
    const faceMat = mat('#ffffff', 0, 0.55, false, 'skin').clone();
    faceMat.vertexColors = true;
    add(this.head, headShape({ skin: skinC, brow: L.hair ?? '#2b1b12', age }), faceMat, 0, 0.13, 0);
    const eyeR = age < 0.5 ? 0.0148 : 0.0132;
    for (const s of [-1, 1]) {
      const e = add(this.head, new THREE.SphereGeometry(eyeR, 20, 16), new THREE.MeshStandardMaterial({ map: eyeTexture(String(L.eye)), roughness: 0.12 }), 0.031 * s, 0.146, 0.0665, false);
      e.rotation.y = 0.04 * s;
      const lid = add(this.head, new THREE.SphereGeometry(eyeR * 1.1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.37), skin, 0.031 * s, 0.146, 0.0662, false);
      lid.rotation.x = 0.12;
      const low = add(this.head, new THREE.SphereGeometry(eyeR * 1.08, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.27), skin, 0.031 * s, 0.146, 0.066, false);
      low.rotation.x = Math.PI - 0.08;
      const ear = add(this.head, new THREE.TorusGeometry(0.018, 0.0065, 8, 16), skin, 0.076 * s, 0.135, -0.008);
      ear.rotation.set(0.15, 1.25 * s, 0);
      ear.scale.y = 1.45;
      add(this.head, ball(0.015), skin, 0.074 * s, 0.135, -0.006).scale.set(0.4, 1.3, 1);
    }
    if (L.hair) {
      const hm = mat(L.hair, 0, 0.62, false, 'wood');
      add(this.head, hairShape(false, age < 0.5 ? 1.05 : 1), hm, 0, 0.134, 0);
      const cap = add(this.head, new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.43), hm, 0, 0.134, -0.003);
      cap.scale.set(0.0785, 0.1235, 0.0985);
      cap.rotation.x = -0.32;
      if (L.beard) add(this.head, hairShape(true, 1.1), hm, 0, 0.13, 0);
    }
  }

  private robotBody(k: number) {
    const L = this.look;
    const main = mat(L.main, 0.72, 0.46, false, 'plates');
    const dark = mat(L.dark, 0.7, 0.55);
    const trim = mat(L.trim, 0.6, 0.45);
    const steel = mat('#a9adb5', 0.95, 0.28);
    const s3 = (r: Ring[]): Ring[] => r.map(([y, x, z, o]) => [y, x * k, z * k, (o ?? 0) * k]);
    const rod = (p: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, m = steel) => add(p, cyl(r * k, r * k, h, 10), m, x * k, y, z * k);

    add(this.hips, loft(s3([[-0.1, 0.06, 0.06], [-0.06, 0.13, 0.085], [0.03, 0.14, 0.09], [0.07, 0.09, 0.07]]), 20, { power: 0.7 }), main);
    for (const { hip, knee } of this.legs) {
      const j = add(hip, cyl(0.055 * k, 0.055 * k, 0.09 * k, 18), dark, 0, 0, 0);
      j.rotation.z = Math.PI / 2;
      add(hip, loft(s3([[-0.38, 0.034, 0.038], [-0.33, 0.052, 0.06, 0.006], [-0.15, 0.062, 0.073, 0.006], [-0.05, 0.05, 0.06]]), 18, { power: 0.72 }), main);
      rod(hip, 0.014, 0.36, 0, -0.22, -0.066);
      const kn = add(knee, cyl(0.046 * k, 0.046 * k, 0.1 * k, 18), dark);
      kn.rotation.z = Math.PI / 2;
      add(knee, loft(s3([[-0.37, 0.034, 0.036], [-0.32, 0.044, 0.048, 0.006], [-0.14, 0.056, 0.062, 0.01], [-0.05, 0.046, 0.05, 0.012]]), 18, { power: 0.72 }), trim);
      rod(knee, 0.012, 0.3, 0.02, -0.22, -0.052);
      rod(knee, 0.012, 0.3, -0.02, -0.22, -0.052);
      add(knee, bootShape(1.15 * k), dark, 0, -0.427, 0.045);
    }
    // spine, chest armor and cables
    for (let i = 0; i < 5; i++) add(this.upper, cyl((0.066 - i * 0.002) * k, 0.07 * k, 0.026, 18), i % 2 ? steel : dark, 0, 0.075 + i * 0.03, 0);
    for (const s of [-1, 1]) rod(this.upper, 0.013, 0.2, 0.085 * s, 0.13, 0.02);
    add(this.upper, loft(s3([[0.19, 0.1, 0.075], [0.23, 0.15, 0.108, 0.008], [0.36, 0.2, 0.135, 0.014], [0.47, 0.205, 0.12, 0.004], [0.53, 0.15, 0.09, -0.004], [0.56, 0.07, 0.06, -0.004]]), 32, { power: 0.74 }), main);
    add(this.upper, loft(s3([[0.29, 0.05, 0.03], [0.32, 0.085, 0.036], [0.43, 0.105, 0.036], [0.46, 0.075, 0.03]]), 24, { power: 0.6 }), trim, 0, 0, 0.12 * k);
    add(this.upper, box(0.09 * k, 0.014, 0.012), neon(L.eye), 0, 0.4, 0.156 * k, false);
    for (let i = 0; i < 3; i++) add(this.upper, box(0.07 * k, 0.008, 0.012), dark, 0, 0.345 + i * 0.016, 0.155 * k);
    add(this.upper, box(0.2 * k, 0.24, 0.07 * k), dark, 0, 0.38, -0.13 * k);
    for (const s of [-1, 1]) rod(this.upper, 0.03, 0.2, 0.055 * s, 0.39, -0.17, steel);

    for (const [arm, fore, hand, s] of [[this.armR, this.foreR, this.handR, -1], [this.armL, this.foreL, this.handL, 1]] as const) {
      const g = new THREE.SphereGeometry(0.098 * k, 24, 14, 0, Math.PI * 2, 0, 1.45);
      g.scale(0.9, 0.95, 1.05);
      add(arm, g, trim, 0.012 * s, -0.012, 0).rotation.z = -s * 0.42;
      add(arm, ball(0.058 * k), dark);
      add(arm, loft(s3([[-0.26, 0.032, 0.034], [-0.2, 0.042, 0.046], [-0.07, 0.044, 0.048], [-0.03, 0.036, 0.04]]), 16, { power: 0.75 }), main);
      const el = add(fore, cyl(0.036 * k, 0.036 * k, 0.085 * k, 16), dark);
      el.rotation.z = Math.PI / 2;
      add(fore, loft(s3([[-0.25, 0.034, 0.036], [-0.21, 0.044, 0.048], [-0.08, 0.05, 0.054], [-0.04, 0.036, 0.04]]), 16, { power: 0.72 }), main);
      rod(fore, 0.01, 0.2, 0.03 * s, -0.14, -0.045);
      add(hand, handShape(k * 1.12), dark, 0, 0.012, 0).scale.x = -s;
    }

    // head: a helmet with a sunk visor
    add(this.upper, cyl(0.036 * k, 0.045 * k, 0.12, 14), dark, 0, 0.6, 0);
    for (const s of [-1, 1]) rod(this.upper, 0.008, 0.13, 0.045 * s, 0.6, 0.01);
    add(this.head, loft([[0.0, 0.05, 0.062, 0.014], [0.03, 0.072, 0.086, 0.012], [0.12, 0.086, 0.1], [0.2, 0.082, 0.098, -0.006], [0.25, 0.055, 0.068, -0.012], [0.268, 0.018, 0.022, -0.014]], 32, { power: 0.82 }), main, 0, 0, 0);
    add(this.head, loft([[0.112, 0.08, 0.04], [0.12, 0.086, 0.046], [0.162, 0.086, 0.046], [0.17, 0.08, 0.04]], 28, { power: 0.8 }), mat('#0b0b0e', 0.4, 0.2), 0, 0, 0.06);
    add(this.head, box(0.118, 0.013, 0.008), neon(L.eye), 0, 0.142, 0.106, false);
    const gl = glow(L.eye, 0.22, 0.55);
    gl.position.set(0, 0.142, 0.13);
    this.head.add(gl);
    for (let i = 0; i < 4; i++) add(this.head, box(0.034, 0.006, 0.01), dark, 0, 0.045 + i * 0.013, 0.1);
    for (const s of [-1, 1]) add(this.head, cyl(0.026, 0.03, 0.02, 16), trim, 0.088 * s, 0.12, -0.01).rotation.z = Math.PI / 2;
    add(this.head, cyl(0.003, 0.005, 0.13, 6), steel, 0.088, 0.21, -0.02);
  }

  private extras(k: number) {
    const L = this.look;
    if (L.horns) {
      for (let i = 0; i < L.horns; i++) {
        const s = i % 2 ? 1 : -1;
        const j = i >> 1;
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.07 * s, 0.21 - j * 0.05, 0.03 - j * 0.05), new THREE.Vector3(0.13 * s, 0.26 - j * 0.05, 0.01 - j * 0.06),
          new THREE.Vector3(0.155 * s, 0.335 - j * 0.05, -0.01 - j * 0.06), new THREE.Vector3(0.12 * s, 0.42 - j * 0.07, 0.03 - j * 0.07),
        ]);
        const g = new THREE.TubeGeometry(c, 24, 0.024, 10);
        const p = g.attributes.position as THREE.BufferAttribute;
        const v = new THREE.Vector3();
        for (let a = 0; a <= 24; a++) {
          const m = c.getPointAt(a / 24);
          const w = (1 - a / 24) ** 0.8 * (1 + Math.sin(a * 2.4) * 0.06);
          for (let b = 0; b <= 10; b++) {
            const n = a * 11 + b;
            v.fromBufferAttribute(p, n).sub(m).multiplyScalar(Math.max(0.03, w)).add(m);
            p.setXYZ(n, v.x, v.y, v.z);
          }
        }
        g.computeVertexNormals();
        add(this.head, g, mat('#6b5f4e', 0.05, 0.5, false, 'wood'));
      }
    }
    if (L.crown) {
      const gold = mat(L.crown, 0.95, 0.25);
      add(this.head, new THREE.TorusGeometry(0.115, 0.011, 10, 40), gold, 0, 0.235, -0.006).rotation.x = Math.PI / 2;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const p = add(this.head, new THREE.ConeGeometry(0.014, i % 3 ? 0.08 : 0.14, 6), gold, Math.sin(a) * 0.116, i % 3 ? 0.27 : 0.3, Math.cos(a) * 0.116 - 0.006);
        p.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2);
      }
    }
    if (L.spikes) {
      for (const [x, y, z, r] of [[-0.27, 0.6, 0, 0.6], [0.27, 0.6, 0, -0.6], [-0.33, 0.52, 0, 1.1], [0.33, 0.52, 0, -1.1], [0, 0.5, -0.17, 0], [0, 0.32, -0.16, 0], [-0.13, 0.44, -0.15, 0.3], [0.13, 0.44, -0.15, -0.3]] as const) {
        const p = add(this.upper, new THREE.ConeGeometry(0.035, 0.24, 8), mat(L.spikes, 0.4, 0.35), x * k, y, z * k);
        p.rotation.z = r;
        if (z) p.rotation.x = -1.1;
      }
    }
  }

  hold(w: Weapon) {
    if (this.weapon) this.handR.remove(this.weapon.group);
    this.weapon = w;
    this.handR.add(w.group);
    w.group.add(this.tip, this.base);
    this.base.position.z = 0.2;
    this.tip.position.z = 0.15 + w.length;
  }

  hitFlash() {
    if (this.flashT <= 0) for (const m of this.flash) {
      m.userData.m = m.material;
      m.material = neon('#ffe6d8');
    }
    this.flashT = 0.07;
  }

  /** at: how far through the action, 0 to 1. speed: 0 standing, 1 running. */
  pose(dt: number, speed: number, action: Action, at: number) {
    this.t += dt;
    this.phase += dt * (5 + speed * 7);
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) for (const m of this.flash) m.material = m.userData.m as THREE.Material;
    }
    const run = Math.sin(this.phase) * speed;
    const breathe = Math.sin(this.t * 2) * 0.02;

    // targets
    let twist = -run * 0.15;
    let lean = 0.16 * speed;
    let aRx = -0.45 - run * 0.35;
    let aRz = -0.12;
    let fR = -0.75;
    let wx = -0.35;
    let wz = 0;
    let aLx = -0.1 + run * 0.6;
    let aLz = 0.14;
    let fL = -0.35 - 0.6 * speed;
    let crouch = 0.03 + breathe * 0.4;
    let fast = 16;
    this.body.rotation.x = 0;
    this.body.position.y = 0;

    if (action === 'windup' || action === 'slam') {
      const over = action === 'slam' || this.combo === 2;
      twist = over ? 0.1 : this.combo === 1 ? 1.0 : -1.1;
      aRx = over ? -2.9 : -1.7;
      aRz = over ? -0.1 : this.combo === 1 ? 0.5 : -0.5;
      fR = -0.5;
      wx = over ? 0.1 : 0.5;
      if (action === 'slam') aLx = -2.8;
      crouch = 0.1;
      lean = -0.12;
      fast = 12;
    } else if (action === 'swing') {
      const e = Math.min(1, at * 1.55);
      const s = 1 - (1 - e) ** 3;
      fast = 60;
      if (this.combo === 2) {
        aRx = -2.9 + s * 2.4;
        fR = -0.15;
        wx = 1.0;
        lean = 0.05 + s * 0.3;
        twist = 0.15;
        crouch = 0.12 * s;
      } else if (this.combo === 3) {
        twist = 1.2 - s * Math.PI * 2.4;
        aRx = -1.5;
        fR = -0.1;
        wx = 1.4;
        crouch = 0.14;
      } else {
        const d = this.combo === 1 ? -1 : 1;
        // facing +z with the right hand at -x: a swing from the right turns the chest left (+y)
        twist = d * (-1.35 + s * 2.5);
        aRx = -1.45;
        aRz = d * -0.2;
        fR = -0.12;
        wx = 1.35;
        lean = 0.14;
        crouch = 0.08;
      }
    } else if (action === 'recover') {
      twist = 0.5;
      aRx = -0.6;
      lean = 0.3;
      crouch = 0.12;
      wx = 0.7;
      fast = 8;
    } else if (action === 'block') {
      twist = 0.35;
      aRx = -1.25;
      aRz = 0.45;
      fR = -0.75;
      wx = -0.1;
      wz = 0.75;
      aLx = -1.1;
      aLz = -0.35;
      fL = -1.0;
      crouch = 0.1;
      fast = 40;
    } else if (action === 'stun') {
      lean = -0.22;
      twist = Math.sin(this.t * 9) * 0.25;
      aRx = 0.3;
      aLx = 0.4;
      aRz = -0.7;
      aLz = 0.7;
      crouch = 0.14;
      wx = 0.8;
    } else if (action === 'shoot') {
      aLx = -1.55;
      aLz = -0.12;
      fL = -0.05;
      twist = -0.25;
    } else if (action === 'roll') {
      crouch = 0.35;
      lean = 0.7;
      this.body.rotation.x = at * Math.PI * 2;
      this.body.position.y = Math.sin(at * Math.PI) * 0.35 + (1 - Math.cos(at * Math.PI * 2)) * 0.42;
      fast = 40;
    } else if (action === 'leap') {
      this.body.position.y = Math.sin(at * Math.PI) * 2.6;
      aRx = aLx = -2.9;
      fast = 14;
    } else if (action === 'dead') {
      this.body.rotation.x = -Math.min(1, at * 2.2) * 1.5;
      this.body.position.y = -at * 0.3;
    }
    if (this.gunUp > 0) {
      this.gunUp -= dt;
      aLx = -1.55 - lean;
      aLz = -0.1;
      fL = -0.03;
      twist = -0.2;
    }

    const f = 1 - Math.exp(-fast * dt);
    const to = (cur: number, goal: number) => cur + (goal - cur) * f;
    if (action === 'swing' && this.combo === 3) this.upper.rotation.y = twist;
    else {
      if (Math.abs(this.upper.rotation.y) > Math.PI) this.upper.rotation.y %= Math.PI * 2;
      this.upper.rotation.y = to(this.upper.rotation.y, twist);
    }
    this.upper.rotation.x = to(this.upper.rotation.x, lean);
    this.armR.rotation.x = to(this.armR.rotation.x, aRx);
    this.armR.rotation.z = to(this.armR.rotation.z, aRz);
    this.foreR.rotation.x = to(this.foreR.rotation.x, fR);
    this.armL.rotation.x = to(this.armL.rotation.x, aLx);
    this.armL.rotation.z = to(this.armL.rotation.z, aLz);
    this.foreL.rotation.x = to(this.foreL.rotation.x, fL);
    this.handR.rotation.x = to(this.handR.rotation.x, wx);
    this.handR.rotation.z = to(this.handR.rotation.z, wz);
    this.head.rotation.y = -this.upper.rotation.y * 0.6;
    this.head.rotation.x = -this.upper.rotation.x * 0.7;
    this.hips.position.y = 0.93 - crouch + Math.abs(Math.cos(this.phase)) * 0.05 * speed;
    const bend = Math.acos(Math.max(0, 1 - crouch / 0.86));
    this.legs.forEach((l, i) => {
      const s = i ? -1 : 1;
      const spread = action === 'none' ? 0.06 : 0.3;
      l.hip.rotation.x = -bend - run * 0.85 * s - (1 - speed) * spread * s;
      l.knee.rotation.x = bend * 2 + Math.max(0, Math.cos(this.phase) * s) * 1.25 * speed;
      l.hip.rotation.z = (i ? 1 : -1) * (action === 'none' ? 0.03 : 0.1);
    });
    if (this.cape) {
      const p = this.cape.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const down = -p.getY(i);
        const across = ((i % 29) / 28) * 2 - 1;
        const wide = (this.look.bulk ?? 1) * (0.2 + down * 0.17);
        // deep folds that open toward the hem, wrapped around the shoulders
        p.setX(i, across * wide);
        p.setZ(i, 0.09 * across * across * (1 - down * 0.5) - 0.05 - down * (0.08 + speed * 0.5)
          + Math.sin(across * 15) * 0.032 * (0.35 + down) + Math.sin(this.t * 3 + down * 4 + across * 3) * 0.04 * down);
      }
      p.needsUpdate = true;
      this.cape.geometry.computeVertexNormals();
    }
  }
}

export const LOOKS = {
  boy: { kind: 'human', scale: 0.72, main: '#b3a384', dark: '#54442f', trim: '#a98f66', skin: '#c99272', hair: '#5a3c26', eye: '#3f6f96', headScale: 1.16, age: 0 },
  hero: { kind: 'human', scale: 0.96, main: '#2f4260', dark: '#23252d', trim: '#7d8490', skin: '#c99272', hair: '#5a3c26', eye: '#3f6f96', armor: true },
  master: { kind: 'human', scale: 0.95, main: '#7a3b2c', dark: '#4a2a22', trim: '#c98d43', skin: '#a8714e', hair: '#d9d4cc', eye: '#4a3322', beard: true },
  trainer: { kind: 'robot', scale: 0.86, main: '#b08a55', dark: '#5a4630', trim: '#8c6b3f', eye: '#ffcf5a' },
  guard: { kind: 'robot', scale: 0.95, main: '#7b808c', dark: '#33353f', trim: '#a8452f', eye: '#ff5a3c' },
  shooter: { kind: 'robot', scale: 0.9, main: '#5f7480', dark: '#2b323a', trim: '#3f8f8a', eye: '#4dffc8' },
  brute: { kind: 'robot', scale: 1.35, main: '#6a5a62', dark: '#2d262c', trim: '#c2782d', eye: '#ffb02e', bulk: 1.35 },
  chambu: { kind: 'human', scale: 1.22, main: '#26202c', dark: '#17141c', trim: '#4a4653', eye: '#ff3a2e', armor: true, bulk: 1.12, cape: '#5e1420', hood: '#1f1a26', horns: 2 },
} satisfies Record<string, Look>;

export function makeDrone(eye: C = '#ff5a3c'): THREE.Group {
  const g = new THREE.Group();
  add(g, ball(0.26), mat('#8a8f9b', 0.6, 0.4)).scale.y = 0.85;
  const r = add(g, new THREE.TorusGeometry(0.32, 0.045, 8, 24), mat('#3a3c47', 0.7, 0.4));
  r.rotation.x = Math.PI / 2;
  const e = add(g, ball(0.1), neon(eye), 0, 0, 0.2, false);
  e.scale.z = 0.6;
  const gl = glow(eye, 0.7, 0.5);
  gl.position.z = 0.3;
  g.add(gl);
  for (const s of [-1, 1]) add(g, box(0.05, 0.3, 0.12), mat('#3a3c47', 0.7, 0.4), 0.38 * s, 0, 0);
  return g;
}

// ---------- ships (nose along +z) ----------

export function makePlayerShip(): THREE.Group {
  const g = new THREE.Group();
  const hull = mat('#d5d2c8', 0.35, 0.45);
  const dark = mat('#3c4250', 0.6, 0.45);
  const red = mat('#b8402e', 0.3, 0.5);
  const body = add(g, new THREE.CylinderGeometry(0.28, 0.8, 5.4, 10), hull, 0, 0, 0.7);
  body.rotation.x = Math.PI / 2;
  body.scale.z = 0.72;
  add(g, new THREE.SphereGeometry(0.62, 18, 12), mat('#1d3a55', 0.3, 0.12), 0, 0.42, 0.6).scale.set(0.8, 0.75, 1.8);
  add(g, box(0.5, 0.42, 2.4), dark, 0, 0.2, -1.3);
  for (const s of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 1.1);
    shape.lineTo(3.3, -1.1);
    shape.lineTo(3.3, -2);
    shape.lineTo(0, -2);
    const wg = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
    wg.rotateX(Math.PI / 2);
    wg.scale(s, 1, 1);
    const wing = add(g, wg, new THREE.MeshStandardMaterial({ color: '#d5d2c8', metalness: 0.35, roughness: 0.45, side: THREE.DoubleSide }), 0.35 * s, 0.05, 0);
    wing.rotation.z = -0.1 * s;
    add(g, box(0.5, 0.14, 1), red, 2.7 * s, -0.24, -1.45);
    const gun = add(g, cyl(0.07, 0.09, 2.2), dark, 3.35 * s, -0.28, -0.6);
    gun.rotation.x = Math.PI / 2;
    const eng = add(g, cyl(0.42, 0.5, 1.7), dark, 0.95 * s, 0.1, -1.7);
    eng.rotation.x = Math.PI / 2;
    const ring = add(g, cyl(0.52, 0.52, 0.2), red, 0.95 * s, 0.1, -1.1);
    ring.rotation.x = Math.PI / 2;
    const fl = add(g, new THREE.CircleGeometry(0.36, 16), neon('#9fe8ff'), 0.95 * s, 0.1, -2.57, false);
    fl.rotation.y = Math.PI;
    const gl = glow('#56c8ff', 2.4, 0.9);
    gl.position.set(0.95 * s, 0.1, -2.8);
    gl.name = 'flame';
    g.add(gl);
    const fin = add(g, box(0.1, 1, 0.9), hull, 0.95 * s, 0.85, -1.9);
    fin.rotation.x = -0.3;
  }
  return g;
}

export function makeFighter(color: C = '#a8452f'): THREE.Group {
  const g = new THREE.Group();
  const dark = mat('#3a3a45', 0.6, 0.45);
  const c = mat(color, 0.4, 0.45);
  const b = add(g, new THREE.ConeGeometry(0.8, 4.2, 6), dark, 0, 0, 0.4);
  b.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    add(g, box(2, 0.12, 1.1), dark, 1.2 * s, 0, -0.8);
    const w = add(g, box(0.16, 2.6, 2.4), c, 2.2 * s, 0, -0.6);
    w.rotation.z = 0.25 * s;
  }
  add(g, box(0.5, 0.12, 0.3), neon('#ff5a3c'), 0, 0.3, 1, false);
  const gl = glow('#ff7a3c', 2, 0.8);
  gl.position.z = -1.9;
  g.add(gl);
  return g;
}

function windows(g: THREE.Object3D, n: number, w: number, h: number, l: number, color: C) {
  const im = new THREE.InstancedMesh(box(0.12, 0.35, 0.7), neon(color), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation((i % 2 ? 1 : -1) * (w / 2 + 0.03), (Math.floor(Math.random() * 4) - 1.5) * h * 0.2, (Math.random() - 0.5) * l * 0.92);
    im.setMatrixAt(i, m);
  }
  g.add(im);
}

export function makeRaider(kind: number): THREE.Group {
  const g = new THREE.Group();
  const main = mat(['#8d6a4a', '#5f6b75', '#4a3c55'][kind], 0.5, 0.5, false, 'plates');
  const dark = mat('#2e2d36', 0.6, 0.5);
  const trim = mat(['#c2782d', '#3f8f8a', '#a8323c'][kind], 0.4, 0.5);
  const s = 1 + kind * 0.25;
  add(g, box(7, 5, 24), main);
  windows(g, 34, 7, 5, 24, '#ffd890');
  const nose = add(g, new THREE.CylinderGeometry(1.2, 4.2, 9, 4), main, 0, 0, 16);
  nose.rotation.set(Math.PI / 2, Math.PI / 4, 0, 'XYZ');
  nose.scale.y = 1;
  add(g, box(4.4, 3, 6), dark, 0, 3.8, -5);
  add(g, box(4, 0.6, 0.2), neon('#ffd890'), 0, 4.4, -1.95, false);
  add(g, box(18, 0.8, 7), dark, 0, 0, -5);
  for (const x of [-1, 1]) {
    add(g, box(2.4, 2.8, 12), trim, 9 * x, 0, -5);
    const e = add(g, cyl(1.5, 1.9, 4), dark, 2.4 * x, 0, -13);
    e.rotation.x = Math.PI / 2;
    const gl = glow('#ff8a3c', 7, 0.9);
    gl.position.set(2.4 * x, 0, -15.5);
    g.add(gl);
  }
  if (kind > 0) add(g, box(1, 6, 7), trim, 0, 5, -9);
  if (kind > 1) for (const x of [-1, 1]) add(g, box(0.8, 9, 4), trim, 9 * x, 0, -8);
  g.scale.setScalar(s);
  return g;
}

/** Chambu's ship. Returns the shield towers and the hangar opening too. */
export function makeGiant(): { group: THREE.Group; towers: THREE.Group[]; hangar: THREE.Object3D; door: THREE.Mesh } {
  const group = new THREE.Group();
  const main = mat('#6a6676', 0.5, 0.55, false, 'plates');
  const dark = mat('#26242e', 0.6, 0.5);
  const trim = mat('#7c2430', 0.4, 0.5);
  const shape = new THREE.Shape();
  shape.moveTo(-8, 110);
  shape.lineTo(8, 110);
  shape.lineTo(46, -60);
  shape.lineTo(30, -90);
  shape.lineTo(-30, -90);
  shape.lineTo(-46, -60);
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 13, bevelEnabled: true, bevelSize: 5, bevelThickness: 5, bevelSegments: 1 });
  hull.rotateX(Math.PI / 2);
  hull.translate(0, 6.5, 0);
  const hu = hull.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < hu.count; i++) hu.setXY(i, hu.getX(i) * 0.09, hu.getY(i) * 0.09);
  add(group, hull, main, 0, 0, 0, false);
  // plating and lights on the deck
  const n = 150;
  const plates = new THREE.InstancedMesh(box(1, 1, 1), dark, n);
  const lights = new THREE.InstancedMesh(box(0.7, 0.4, 0.7), neon('#ffd08a'), 260);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const z = -80 + Math.random() * 170;
    const w = 40 - ((z + 60) / 170) * 32;
    m.makeScale(2 + Math.random() * 6, 0.8 + Math.random() * 2.6, 3 + Math.random() * 9).setPosition((Math.random() * 2 - 1) * w, i % 3 ? 11.5 : -12, z);
    plates.setMatrixAt(i, m);
  }
  for (let i = 0; i < 260; i++) {
    const z = -58 + Math.random() * 165;
    const w = 50.4 - ((z + 60) / 170) * 38;
    m.makeTranslation((i % 2 ? 1 : -1) * w, -5 + Math.floor(Math.random() * 4) * 3, z);
    lights.setMatrixAt(i, m);
  }
  group.add(plates, lights);
  add(group, box(26, 12, 34), dark, 0, 17, -58, false);
  add(group, box(16, 10, 18), main, 0, 28, -62, false);
  add(group, box(30, 5, 10), trim, 0, 34, -62, false);
  add(group, box(28, 1, 0.4), neon('#ff6a4a'), 0, 34, -56.8, false);
  for (const x of [-20, 0, 20]) {
    const e = add(group, cyl(6, 7, 10, 18), dark, x, 0, -98, false);
    e.rotation.x = Math.PI / 2;
    const gl = glow('#ff5a4a', 34, 0.95);
    gl.position.set(x, 0, -106);
    group.add(gl);
  }
  // hangar in the front
  add(group, box(18, 11, 6), dark, 0, 0, 115, false);
  add(group, box(14, 7.5, 0.4), neon('#120c18'), 0, 0, 118.1, false);
  const door = add(group, box(14, 7.5, 0.3), new THREE.MeshBasicMaterial({ color: '#ff3a3a', transparent: true, opacity: 0.55 }), 0, 0, 118.5, false);
  const hangar = new THREE.Object3D();
  hangar.position.set(0, 0, 122);
  group.add(hangar);
  const towers = ([[-24, 12, -20], [24, 12, -20], [-14, 12, 45], [14, 12, 45]] as const).map(([x, y, z]) => {
    const t = new THREE.Group();
    t.position.set(x, y, z);
    add(t, cyl(1.6, 3, 6, 8), dark, 0, 2, 0, false);
    add(t, ball(2.6), neon('#ff7ae0'), 0, 7, 0, false);
    const gl = glow('#ff5ad0', 13, 0.8);
    gl.position.y = 7;
    t.add(gl);
    group.add(t);
    return t;
  });
  return { group, towers, hangar, door };
}

const maps = new Map<string, THREE.Texture>();
/** Land, cracks and craters on rocky planets, swirling bands on the ones with rings. */
function planetMap(a: C, b: C, bands: boolean): THREE.Texture {
  const key = `${a}|${b}|${bands}`;
  const old = maps.get(key);
  if (old) return old;
  const [W, H] = [384, 192];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d')!;
  const d = x.createImageData(W, H);
  const A = new THREE.Color(a);
  const B = new THREE.Color(b);
  const m = new THREE.Color();
  const seed = key.length + key.charCodeAt(2);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = (i / W) * Math.PI * 2;
    const q = (j / H) * Math.PI;
    const [vx, vy, vz] = [Math.cos(p) * Math.sin(q), Math.cos(q), Math.sin(p) * Math.sin(q)];
    const w = noise3(vx * 2.4 + seed, vy * 2.4, vz * 2.4);
    const n = bands ? noise3(vx * 0.6 + w * 0.8, vy * 9 + w * 1.6 + seed, vz * 0.6) : noise3(vx * 3 + w * 2.4, vy * 3 + seed, vz * 3 + w * 2);
    const k = THREE.MathUtils.smoothstep(n, 0.33, 0.62);
    m.copy(A).lerp(B, k).multiplyScalar(0.62 + w * 0.75).convertLinearToSRGB();
    d.data.set([m.r * 255, m.g * 255, m.b * 255, 255], (j * W + i) * 4);
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  maps.set(key, t);
  return t;
}

/** Rocky or cloudy planet with a rim of air. */
export function makePlanet(r: number, a: C, b: C, air: C, ring?: C): THREE.Group {
  const g = new THREE.Group();
  const t = planetMap(a, b, !!ring);
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: ring ? 0 : r * 0.12, roughness: 0.95 }));
  s.name = 'ball';
  g.add(s);
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(r * 1.06, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(air) } },
      vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n = normalize(normalMatrix*normal); vec4 q = modelViewMatrix*vec4(position,1.); p = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
      fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 p; void main(){ float f = pow(clamp(1.-abs(dot(n,p)),0.,1.),2.2); gl_FragColor = vec4(c, f*smoothstep(0.,.28,abs(dot(n,p)))*1.5); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  g.add(rim);
  if (ring) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.4, r * 2.1, 72),
      new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = 1.25;
    g.add(m);
  }
  return g;
}

export { glowTexture };
