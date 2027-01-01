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
    m.normalScale.setScalar(kind === 'skin' ? 0.25 : kind === 'panel' ? 0.4 : 0.7);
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
  const softMat = bladeGlow(0.42, 2.4);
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

export type Action = 'none' | 'whirl' | 'windup' | 'swing' | 'recover' | 'block' | 'roll' | 'stun' | 'slam' | 'shoot' | 'leap' | 'jump' | 'push' | 'ride' | 'dead';

export interface Look {
  /** A cyborg is a thin machine with four arms; the second pair stays hidden until unfold is set. */
  kind: 'human' | 'robot' | 'cyborg';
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
  /** Painted patterns on the face. */
  marks?: C;
  /** A ring of short horns. */
  thorns?: boolean;
  /** A closed helmet and a jetpack. */
  helmet?: C;
  age?: number;
}

/** A blade in a hand, with markers at both ends for the streak of light behind it. */
export interface Blade {
  weapon: Weapon;
  tip: THREE.Object3D;
  base: THREE.Object3D;
}
interface Arm {
  arm: THREE.Group;
  fore: THREE.Group;
  hand: THREE.Group;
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
  /** Blades in the other hands: left, then the second pair. */
  others: Blade[] = [];
  private more: Arm[] = [];
  /** How far the second pair of arms is out, 0 to 1. */
  unfold = 0;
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
    if (L.kind === 'cyborg') for (const s of [-1, 1]) {
      const m: Arm = { arm: new THREE.Group(), fore: new THREE.Group(), hand: new THREE.Group() };
      m.arm.position.set(0.17 * k * s, 0.36, 0.01);
      m.fore.position.y = -0.3;
      m.hand.position.y = -0.29;
      m.fore.add(m.hand);
      m.arm.add(m.fore);
      m.arm.visible = false;
      this.upper.add(m.arm);
      this.more.push(m);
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
    const joints = [this.hips, this.upper, this.head, this.armR, this.armL, this.foreR, this.foreL, this.handR, this.handL, ...this.legs.flatMap((l) => [l.hip, l.knee]), ...this.more.flatMap((m) => [m.arm, m.fore, m.hand])];
    const parts = bodies.get(this.look);
    if (parts) {
      joints.forEach((j, i) => parts[i].forEach((o) => j.add(o.clone())));
      return;
    }
    if (this.look.kind === 'cyborg') this.cyborgBody(k);
    else if (robot) this.robotBody(k);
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
    const leather = mat(L.hood || L.helmet || L.marks ? '#1b1613' : '#3b2a1e', 0, 0.75, false, 'leather');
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
    if (L.helmet) {
      const shell = mat(L.helmet, 0.7, 0.4);
      const black = mat('#050507', 0.5, 0.12);
      add(this.upper, loft(s3([[0.5, 0.09, 0.08, -0.01], [0.6, 0.068, 0.068, -0.004], [0.7, 0.064, 0.064, 0]])), dark);
      add(this.head, loft([[-0.005, 0.074, 0.086, 0.004], [0.03, 0.084, 0.098, 0.004], [0.13, 0.09, 0.108], [0.2, 0.086, 0.104, -0.002], [0.25, 0.062, 0.078, -0.004], [0.276, 0.02, 0.026, -0.006]], 36, { power: 0.86 }), shell);
      add(this.head, loft([[0.128, 0.074, 0.03], [0.136, 0.08, 0.036], [0.17, 0.08, 0.036], [0.178, 0.074, 0.03]], 28, { power: 0.8 }), black, 0, 0, 0.078);
      add(this.head, box(0.028, 0.12, 0.02), black, 0, 0.075, 0.1);
      add(this.head, box(0.19, 0.012, 0.16), mat(L.trim, 0.8, 0.35), 0, 0.2, 0.026);
      for (const s of [-1, 1]) {
        add(this.head, cyl(0.03, 0.034, 0.026, 18), mat(L.trim, 0.8, 0.35), 0.092 * s, 0.13, -0.01).rotation.z = Math.PI / 2;
        // jetpack
        add(this.upper, loft([[0.1, 0.035, 0.035], [0.14, 0.055, 0.055], [0.42, 0.055, 0.055], [0.5, 0.02, 0.02]], 18), shell, 0.075 * s * k, 0, -0.19 * k);
        add(this.upper, cyl(0.03, 0.05, 0.07), mat('#17161a', 0.8, 0.5), 0.075 * s * k, 0.08, -0.19 * k);
      }
      add(this.upper, box(0.16 * k, 0.2, 0.05), mat(L.trim, 0.8, 0.35), 0, 0.3, -0.15 * k);
      add(this.head, cyl(0.003, 0.004, 0.17, 6), mat('#a9adb5', 0.95, 0.3), 0.096, 0.24, -0.02);
      return;
    }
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
    add(this.head, headShape({ skin: skinC, brow: L.hair ?? '#2b1b12', age, marks: L.marks }), faceMat, 0, 0.13, 0);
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

  /** Bone-colored armor on thin steel limbs, hunched forward, with a mask for a face. */
  private cyborgBody(k: number) {
    const L = this.look;
    const bone = mat(L.main, 0.22, 0.5);
    const dark = mat(L.dark, 0.85, 0.42);
    const steel = mat('#8f949c', 0.95, 0.3);
    const flesh = mat('#5c1a16', 0, 0.4, false, 'leather');
    const s3 = (r: Ring[]): Ring[] => r.map(([y, x, z, o]) => [y, x * k, z * k, (o ?? 0) * k]);
    const rod = (p: THREE.Object3D, r: number, h: number, x: number, y: number, z: number, m = steel) => add(p, cyl(r * k, r * k, h, 10), m, x * k, y, z * k);
    const joint = (p: THREE.Object3D, r: number, w: number) => (add(p, cyl(r * k, r * k, w * k, 18), dark).rotation.z = Math.PI / 2);

    add(this.hips, loft(s3([[-0.12, 0.035, 0.04], [-0.06, 0.09, 0.07], [0.02, 0.11, 0.075], [0.06, 0.06, 0.05]]), 20, { power: 0.75 }), dark);
    add(this.hips, loft(s3([[-0.2, 0.02, 0.012, 0.075], [-0.1, 0.05, 0.02, 0.075], [0.03, 0.065, 0.026, 0.066]]), 14), bone);
    for (const { hip, knee } of this.legs) {
      joint(hip, 0.048, 0.07);
      add(hip, loft(s3([[-0.4, 0.022, 0.026], [-0.34, 0.036, 0.046, 0.006], [-0.16, 0.05, 0.062, 0.012], [-0.05, 0.04, 0.05, 0.004], [-0.02, 0.026, 0.03]]), 18, { power: 0.8 }), bone);
      for (const x of [-0.016, 0.016]) rod(hip, 0.009, 0.38, x, -0.22, -0.045);
      joint(knee, 0.04, 0.075);
      add(knee, loft(s3([[-0.38, 0.018, 0.02], [-0.3, 0.026, 0.03, 0.004], [-0.14, 0.042, 0.048, 0.012], [-0.03, 0.036, 0.04, 0.02], [0.03, 0.02, 0.022, 0.03]]), 18, { power: 0.8 }), bone);
      for (const x of [-0.014, 0.014]) rod(knee, 0.008, 0.36, x, -0.22, -0.036);
      // two toes in front and one behind
      for (const [x, z, a] of [[-0.03, 0.07, -0.25], [0.03, 0.07, 0.25], [0, -0.05, Math.PI]] as const) {
        const t = add(knee, loft([[-0.075, 0.006, 0.008], [-0.03, 0.017, 0.016], [0.05, 0.022, 0.022]], 10), dark, x * k, -0.405, z);
        t.rotation.set(-Math.PI / 2 + 0.16, 0, a, 'YXZ');
        t.rotation.y = a;
        t.rotation.z = 0;
      }
    }
    // a bare spine, then ribs open at the front with something alive inside
    for (let i = 0; i < 7; i++) add(this.upper, loft([[-0.011, 0.034 * k, 0.034 * k], [0, 0.047 * k, 0.045 * k], [0.011, 0.034 * k, 0.034 * k]], 14), i % 2 ? steel : dark, 0, 0.03 + i * 0.03, -0.012);
    for (const s of [-1, 1]) {
      rod(this.upper, 0.011, 0.24, 0.05 * s, 0.13, 0.01);
      rod(this.upper, 0.008, 0.22, 0.072 * s, 0.14, -0.02, dark);
    }
    add(this.upper, loft(s3([[0.22, 0.05, 0.04], [0.29, 0.1, 0.07], [0.42, 0.12, 0.075], [0.5, 0.08, 0.05]]), 22), flesh);
    const ember = glow('#ff5a2e', 0.2, 0.3);
    ember.position.set(0, 0.33, 0.1 * k);
    this.upper.add(ember);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const y = 0.25 + i * 0.032;
      const rib = add(this.upper, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.02 * s, y + 0.03, -0.09), new THREE.Vector3((0.11 + i * 0.008) * s, y + 0.02, -0.04),
        new THREE.Vector3((0.115 + i * 0.008) * s, y, 0.05), new THREE.Vector3(0.03 * s, y - 0.012, 0.106),
      ].map((v) => v.multiply(new THREE.Vector3(k, 1, k)))), 16, 0.0095, 7), bone);
      rib.castShadow = true;
    }
    // two chest plates that meet over the ribs, and a raised collar
    for (const s of [-1, 1]) {
      const g = loft([[0.36, 0.05, 0.012, 0.088], [0.385, 0.078, 0.02, 0.084], [0.46, 0.1, 0.028, 0.07], [0.53, 0.092, 0.034, 0.04], [0.56, 0.05, 0.03, 0.016]], 20, { power: 0.5 });
      g.scale(k, 1, k);
      add(this.upper, g, bone, 0.088 * s * k, 0, 0).rotation.set(0, 0.22 * s, 0.05 * s);
    }
    add(this.upper, loft(s3([[0.33, 0.012, 0.012, 0.108], [0.4, 0.026, 0.018, 0.108], [0.52, 0.02, 0.018, 0.078], [0.56, 0.01, 0.012, 0.05]]), 14, { power: 0.6 }), dark);
    add(this.upper, loft(s3([[0.4, 0.14, 0.05, -0.08], [0.5, 0.17, 0.075, -0.05], [0.57, 0.12, 0.07, -0.05], [0.6, 0.06, 0.04, -0.05]]), 24, { power: 0.8 }), dark);
    add(this.upper, loft(s3([[0.53, 0.1, 0.085, -0.02], [0.6, 0.082, 0.082, -0.02], [0.645, 0.09, 0.09, -0.03]]), 28, { open: true }), dark);

    const arms: [Arm, number, number][] = [
      [{ arm: this.armR, fore: this.foreR, hand: this.handR }, -1, 1], [{ arm: this.armL, fore: this.foreL, hand: this.handL }, 1, 1],
      [this.more[0], -1, 0.86], [this.more[1], 1, 0.86],
    ];
    for (const [{ arm, fore, hand }, s, q] of arms) {
      add(arm, ball(0.046 * k * q), dark);
      if (q === 1) {
        const g = new THREE.SphereGeometry(0.085 * k, 22, 12, 0, Math.PI * 2, 0, 1.3);
        g.scale(0.95, 0.75, 1.1);
        add(arm, g, bone, 0.014 * s, 0.004, 0).rotation.z = -s * 0.5;
      }
      add(arm, loft(s3([[-0.28, 0.018, 0.02], [-0.22, 0.028, 0.032], [-0.1, 0.034, 0.04, 0.004], [-0.04, 0.024, 0.026]]), 16, { power: 0.8 }), bone);
      rod(arm, 0.008, 0.26, 0.02 * s, -0.15, -0.03);
      joint(fore, 0.028, 0.06);
      add(fore, loft(s3([[-0.26, 0.02, 0.022], [-0.2, 0.03, 0.034], [-0.08, 0.037, 0.043, 0.004], [-0.02, 0.022, 0.026]]), 16, { power: 0.8 }), bone);
      for (const x of [-0.014, 0.014]) rod(fore, 0.007, 0.26, x, -0.14, -0.03);
      add(hand, handShape(k * 1.1), dark, 0, 0.012, 0).scale.x = -s;
    }

    // the mask: tall brow, sunk eyes, cheek plates and a slotted mouth
    for (const x of [-0.022, 0, 0.022]) rod(this.upper, 0.011, 0.14, x, 0.61, 0.0, x ? dark : steel);
    add(this.head, loft([[0.02, 0.04, 0.05, 0.012], [0.08, 0.066, 0.082, 0.004], [0.15, 0.074, 0.092, -0.004], [0.23, 0.066, 0.086, -0.014], [0.29, 0.04, 0.056, -0.026], [0.31, 0.012, 0.018, -0.032]], 32, { power: 0.88 }), dark);
    add(this.head, loft([[0.172, 0.05, 0.02, 0.082], [0.186, 0.066, 0.034, 0.072], [0.24, 0.06, 0.04, 0.05], [0.3, 0.036, 0.03, 0.014], [0.325, 0.01, 0.012, -0.012]], 26, { power: 0.85 }), bone);
    add(this.head, loft([[-0.035, 0.012, 0.012, 0.09], [0.0, 0.024, 0.022, 0.088], [0.07, 0.03, 0.026, 0.084], [0.13, 0.013, 0.018, 0.09], [0.18, 0.012, 0.014, 0.094]], 18, { power: 0.8 }), bone);
    for (let i = 0; i < 5; i++) add(this.head, box(0.034, 0.004, 0.008), dark, 0, 0.004 + i * 0.014, 0.109);
    for (const s of [-1, 1]) {
      const cheek = add(this.head, loft([[-0.01, 0.01, 0.02], [0.04, 0.017, 0.04], [0.1, 0.018, 0.045], [0.128, 0.01, 0.03]], 14, { power: 0.8 }), bone, 0.05 * s, 0, 0.056);
      cheek.rotation.set(0, 0.35 * s, -0.12 * s);
      // tall fins at the sides of the head
      const fin = add(this.head, loft([[-0.02, 0.008, 0.012], [0.05, 0.012, 0.034], [0.16, 0.011, 0.036, -0.01], [0.25, 0.006, 0.016, -0.03]], 12), bone, 0.083 * s, 0.09, -0.015);
      fin.rotation.z = -0.1 * s;
      add(this.head, loft([[0.133, 0.02, 0.01], [0.15, 0.023, 0.012], [0.168, 0.018, 0.01]], 14), mat('#120606', 0.1, 0.3), 0.031 * s, 0, 0.081);
      const eye = add(this.head, ball(0.0085), neon(L.eye), 0.031 * s, 0.151, 0.092, false);
      eye.scale.set(1.35, 0.8, 0.6);
      eye.rotation.z = 0.25 * s;
      const gl = glow(L.eye, 0.08, 0.6);
      gl.position.set(0.031 * s, 0.151, 0.102);
      this.head.add(gl);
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
    if (L.thorns) for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const up = i % 2 ? 0.55 : 0.85;
      const n = new THREE.Vector3(Math.sin(a) * Math.sqrt(1 - up * up), up, Math.cos(a) * Math.sqrt(1 - up * up));
      const c = add(this.head, new THREE.ConeGeometry(0.0105, 0.055, 8), mat('#cbbb98', 0, 0.55, false, 'leather'), n.x * 0.077, 0.13 + n.y * 0.122, n.z * 0.096);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.setY(n.y + 0.3).normalize());
      c.translateY(0.018);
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

  /** Fills the other hands: left first, then the second pair of arms. */
  holdMore(ws: Weapon[]) {
    ws.forEach((weapon, i) => {
      const b: Blade = { weapon, tip: new THREE.Object3D(), base: new THREE.Object3D() };
      weapon.group.add(b.tip, b.base);
      b.base.position.z = 0.2;
      b.tip.position.z = 0.15 + weapon.length;
      [this.handL, this.more[0]?.hand, this.more[1]?.hand][i]?.add(weapon.group);
      this.others.push(b);
    });
  }
  get blades(): Blade[] {
    return [...(this.weapon ? [{ weapon: this.weapon, tip: this.tip, base: this.base }] : []), ...this.others];
  }

  hitFlash() {
    if (this.flashT <= 0) for (const m of this.flash) {
      m.userData.m = m.material;
      m.material = neon('#a8806c');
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
    } else if (action === 'whirl') {
      aRx = aLx = -1.35;
      aRz = -0.4;
      aLz = 0.4;
      fR = fL = -0.3;
      wx = 0;
      twist = Math.sin(this.t * 5) * 0.12;
      lean = 0.24;
      crouch = 0.12;
      fast = 14;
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
    } else if (action === 'jump') {
      crouch = 0.2;
      lean = 0.08;
      aLx = -0.9;
      aLz = 0.6;
      aRx = -1.6;
      fast = 14;
    } else if (action === 'push') {
      aLx = -1.62;
      aLz = -0.05;
      fL = -0.04;
      twist = -0.4;
      lean = 0.22;
      crouch = 0.12;
      fast = 30;
    } else if (action === 'ride') {
      crouch = 0.42;
      lean = 0.72;
      twist = 0;
      aRx = aLx = -1.62;
      aRz = 0.05;
      aLz = -0.05;
      fR = fL = -0.35;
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

    let wl = action === 'shoot' || this.gunUp > 0 ? 1.5 : 0;
    let wlz = 0;
    const both = this.others.length > 0 && action !== 'shoot';
    if (both) {
      // a blade in each hand: the left arm does what the right one does
      if (action === 'none') {
        aRx = -0.5 - run * 0.2;
        aRz = -0.62;
        fR = -0.7;
        wx = 0.1;
        lean += 0.16;
        crouch += 0.05;
      }
      aLx = aRx + (action === 'none' ? run * 0.4 : 0);
      aLz = -aRz;
      fL = fR;
      wl = wx;
      wlz = -wz;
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
    this.handL.rotation.x = to(this.handL.rotation.x, wl);
    this.handL.rotation.z = to(this.handL.rotation.z, wlz);
    const spin = action === 'whirl' ? this.t * 21 : 0;
    this.handR.rotation.y = spin;
    this.handL.rotation.y = -spin + (spin ? 1 : 0);
    this.more.forEach(({ arm, fore, hand }, i) => {
      const s = i ? 1 : -1;
      arm.visible = this.unfold > 0;
      arm.scale.setScalar(Math.max(0.01, this.unfold));
      arm.rotation.x = to(arm.rotation.x, aRx * 0.72 - 0.1);
      arm.rotation.z = to(arm.rotation.z, s * (0.55 + Math.abs(aRz) * 0.7));
      fore.rotation.x = to(fore.rotation.x, fR - 0.15);
      hand.rotation.x = to(hand.rotation.x, wx + (action === 'whirl' ? 0 : 0.35));
      hand.rotation.z = to(hand.rotation.z, -s * wz * 0.5);
      hand.rotation.y = spin ? s * -spin + 2 : 0;
    });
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
        p.setZ(i, 0.09 * across * across * (1 - down * 0.5) - (this.look.kind === 'human' ? 0.1 : 0.05) - down * (0.08 + speed * 0.5)
          + Math.sin(across * 15) * 0.032 * (0.35 + down) + Math.sin(this.t * 3 + down * 4 + across * 3) * 0.04 * down);
      }
      p.needsUpdate = true;
      this.cape.geometry.computeVertexNormals();
    }
  }
}

export const LOOKS = {
  boy: { kind: 'human', scale: 0.72, main: '#b3a384', dark: '#54442f', trim: '#a98f66', skin: '#c99272', hair: '#5a3c26', eye: '#3f6f96', headScale: 1.16, age: 0 },
  hero: { kind: 'human', scale: 0.96, main: '#8d7f68', dark: '#2a2724', trim: '#7d8490', cape: '#33251b', skin: '#c99272', hair: '#5a3c26', eye: '#3f6f96', armor: true },
  master: { kind: 'human', scale: 0.95, main: '#7a3b2c', dark: '#4a2a22', trim: '#c98d43', skin: '#a8714e', hair: '#d9d4cc', eye: '#4a3322', beard: true },
  trainer: { kind: 'robot', scale: 0.86, main: '#b08a55', dark: '#5a4630', trim: '#8c6b3f', eye: '#ffcf5a' },
  guard: { kind: 'robot', scale: 0.95, main: '#7b808c', dark: '#33353f', trim: '#a8452f', eye: '#ff5a3c' },
  shooter: { kind: 'robot', scale: 0.9, main: '#5f7480', dark: '#2b323a', trim: '#3f8f8a', eye: '#4dffc8' },
  brute: { kind: 'robot', scale: 1.35, main: '#6a5a62', dark: '#2d262c', trim: '#c2782d', eye: '#ffb02e', bulk: 1.35 },
  shield: { kind: 'robot', scale: 1.02, main: '#5d626c', dark: '#24262c', trim: '#3f5f94', eye: '#6ab8ff', bulk: 1.12 },
  bomber: { kind: 'robot', scale: 0.98, main: '#6e6a4e', dark: '#2a2920', trim: '#c79a2e', eye: '#ffd24a', bulk: 1.2 },
  knight: { kind: 'robot', scale: 1.12, main: '#26262c', dark: '#121215', trim: '#7a1a1c', eye: '#ff2a1e', cape: '#4a0e14' },
  golden: { kind: 'robot', scale: 1.04, main: '#c79a34', dark: '#4a3a1c', trim: '#e2b94e', eye: '#ff3a24', cape: '#6b6353', bulk: 1.02 },
  rider: { kind: 'human', scale: 0.95, main: '#d9d6cc', dark: '#1a1a1c', trim: '#8a8c90', eye: '#111111', armor: true, helmet: '#e2dfd6' },
  prisoner: { kind: 'human', scale: 0.88, main: '#8a6f4e', dark: '#4a3b2c', trim: '#b39a6a', skin: '#a8714e', hair: '#2b1b12', eye: '#4a3322' },
  champion: { kind: 'human', scale: 0.96, main: '#8d7f68', dark: '#2a2724', trim: '#c79a3c', skin: '#c99272', hair: '#5a3c26', eye: '#3f6f96', armor: true, cape: '#b08a34' },
  chambu: { kind: 'human', scale: 1.22, main: '#26202c', dark: '#17141c', trim: '#4a4653', eye: '#ff3a2e', armor: true, bulk: 1.12, cape: '#5e1420', hood: '#1f1a26', horns: 2 },
} satisfies Record<string, Look>;

/** A shield droid: a hunched bronze body on three thin legs, with two guns for arms. Curls up to roll. */
export function makeRoller(): { group: THREE.Group; pose(t: number, speed: number, roll: boolean, fire: boolean): void } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  const bronze = mat('#8a5f3c', 0.75, 0.42, false, 'panel');
  const dark = mat('#33261c', 0.7, 0.5, false, 'panel');
  const steel = mat('#7a7268', 0.85, 0.4);
  body.position.y = 0.78;
  group.add(body);
  // a curved, ribbed back
  for (let i = 0; i < 6; i++) {
    const a = -0.5 + i * 0.42;
    const r = 0.5 - Math.abs(i - 2.2) * 0.035;
    const p = add(body, box(0.5 - Math.abs(i - 2.5) * 0.05, 0.16, 0.25), i % 2 ? bronze : dark, 0, Math.sin(a + 0.6) * r + 0.12, -Math.cos(a + 0.6) * r * 0.72);
    p.rotation.x = -(a + 0.6) + Math.PI / 2;
  }
  add(body, cyl(0.2, 0.26, 0.5, 14), dark, 0, 0.1, 0);
  // head on a low neck
  const head = add(body, ball(0.17), bronze, 0, 0.52, 0.24);
  head.scale.set(1, 0.72, 1.35);
  for (const s of [-1, 1]) add(body, ball(0.035), neon('#ff4a2e'), 0.075 * s, 0.55, 0.45, false);
  const legs: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const a = [0.75, -0.75, Math.PI][i];
    const l = new THREE.Group();
    l.rotation.y = a;
    const up = add(l, cyl(0.045, 0.06, 0.62, 10), bronze, 0, 0.02, 0.32);
    up.rotation.x = 1.15;
    const low = add(l, cyl(0.03, 0.05, 0.92, 10), steel, 0, -0.36, 0.66);
    low.rotation.x = -0.16;
    add(l, ball(0.07), dark, 0, 0.13, 0.6);
    add(l, box(0.13, 0.05, 0.24), dark, 0, -0.76, 0.76);
    body.add(l);
    legs.push(l);
  }
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(0.36 * s, 0.24, 0.1);
    add(g, ball(0.11), bronze);
    add(g, box(0.13, 0.15, 0.42), dark, 0.03 * s, 0, 0.2);
    for (const k of [-1, 1]) add(g, cyl(0.026, 0.026, 0.62, 10), steel, 0.03 * s + 0.035 * k, 0.02, 0.62).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.06, 0.018, 6, 14), bronze, 0.03 * s, 0.02, 0.82);
    body.add(g);
    arms.push(g);
  }
  return {
    group,
    pose(t, speed, roll, fire) {
      body.rotation.x = roll ? t * 15 : speed * 0.1;
      body.position.y = roll ? 0.55 : 0.78 + Math.sin(t * 3) * 0.015 + Math.abs(Math.sin(t * 11)) * 0.05 * speed;
      legs.forEach((l, i) => {
        l.scale.setScalar(roll ? 0.45 : 1);
        l.rotation.x = roll ? 0 : Math.sin(t * 11 + i * 2.1) * 0.22 * speed;
      });
      arms.forEach((a, i) => {
        a.scale.setScalar(roll ? 0.5 : 1);
        a.position.z = 0.1 - (fire && !roll ? Math.max(0, Math.sin(t * 50 + i * Math.PI)) * 0.07 : 0);
      });
    },
  };
}

/** A tall shield, held in front. */
export function makeShield(): THREE.Group {
  const g = new THREE.Group();
  const s = add(g, new THREE.CylinderGeometry(0.62, 0.62, 1.25, 20, 1, true, -0.55, 1.1), mat('#7c828d', 0.75, 0.4, false, 'panel').clone(), 0, 0, -0.42);
  (s.material as THREE.Material).side = THREE.DoubleSide;
  for (const y of [-0.62, 0.62]) add(g, new THREE.TorusGeometry(0.62, 0.025, 6, 20, 1.1), mat('#33363d', 0.8, 0.4), 0, y, -0.42).rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.55);
  add(g, box(0.3, 0.05, 0.03), neon('#6ab8ff'), 0, 0.3, 0.21, false);
  return g;
}

/** A machine that builds robots until it's broken. */
export function makeMaker(): THREE.Group {
  const g = new THREE.Group();
  const dark = mat('#2b2d34', 0.7, 0.5, false, 'panel');
  const steel = mat('#7c818b', 0.8, 0.4, false, 'panel');
  add(g, cyl(0.85, 1.05, 0.4, 8), dark, 0, 0.2, 0);
  add(g, cyl(0.5, 0.62, 1.5, 8), steel, 0, 1.1, 0);
  add(g, cyl(0.72, 0.5, 0.35, 8), dark, 0, 1.95, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    add(g, box(0.16, 1.7, 0.16), dark, Math.cos(a) * 0.72, 1, Math.sin(a) * 0.72);
    add(g, box(0.1, 0.9, 0.1), neon('#ff5a2e'), Math.cos(a + 0.785) * 0.57, 1.1, Math.sin(a + 0.785) * 0.57, false);
  }
  const ring = add(g, new THREE.TorusGeometry(0.62, 0.05, 8, 28), neon('#ff8a3c'), 0, 2.3, 0, false);
  ring.rotation.x = Math.PI / 2;
  ring.name = 'spin';
  const gl = glow('#ff6a2e', 2.6, 0.5);
  gl.position.y = 2.2;
  g.add(gl);
  return g;
}

/** Bars of light around a prisoner. */
export function makeCage(): THREE.Group {
  const g = new THREE.Group();
  const dark = mat('#2b2d34', 0.7, 0.5, false, 'panel');
  add(g, cyl(0.85, 0.95, 0.2, 20), dark, 0, 0.1, 0);
  add(g, cyl(0.9, 0.8, 0.22, 20), dark, 0, 2.15, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    add(g, cyl(0.022, 0.022, 1.95, 6), neon('#5ac8ff'), Math.cos(a) * 0.76, 1.12, Math.sin(a) * 0.76, false);
  }
  const gl = glow('#4ab0ff', 2.4, 0.3);
  gl.position.y = 1.1;
  g.add(gl);
  return g;
}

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

/** A smooth hull over cross-sections along the ship: how far forward, half width, half height, and height of the middle. */
function hullShape(rows: [z: number, w: number, h: number, y?: number][], seg = 24, power = 0.7, fine = 0.12): THREE.BufferGeometry {
  const tile = fine * 2;
  const g = loft([...rows].sort((a, b) => a[0] - b[0]).map(([z, w, h, y]) => [z, w, h, -(y ?? 0)]), seg, { power });
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // wrap the texture by real size, so panels don't stretch
  const wide = Math.max(...rows.map((r) => r[1] + r[2])) * 2;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) / 2) * Math.max(1, Math.round(wide * tile)), p.getZ(i) * tile);
  return g;
}

/** Hundreds of small boxes, pipes and vents: what makes a ship look big. */
function greeble(g: THREE.Object3D, m: THREE.Material, n: number, spot: (i: number) => [x: number, y: number, z: number, w: number, h: number, d: number]) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, n);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const [x, y, z, w, h, d] = spot(i);
    im.setMatrixAt(i, m4.makeScale(w, h, d).setPosition(x, y, z));
  }
  im.frustumCulled = false;
  g.add(im);
}
const R = Math.random;
const between = (a: number, b: number) => a + R() * (b - a);

function engine(g: THREE.Object3D, x: number, y: number, z: number, r: number, color: C, name = '') {
  const steel = mat('#3a3d44', 0.8, 0.45);
  const bell = add(g, new THREE.CylinderGeometry(r * 0.8, r * 1.05, r * 1.2, 28, 1, true), steel, x, y, z - r * 0.3);
  (bell.material as THREE.Material).side = THREE.DoubleSide;
  bell.rotation.x = Math.PI / 2;
  add(g, new THREE.TorusGeometry(r * 1.02, r * 0.09, 8, 32), steel, x, y, z - r * 0.9);
  const f = add(g, new THREE.CircleGeometry(r * 0.78, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.45).multiplyScalar(2.2) }), x, y, z - r * 0.45, false);
  f.rotation.y = Math.PI;
  const gl = glow(color, r * 3.6, 0.5);
  gl.position.set(x, y, z - r * 1.1);
  gl.name = name;
  g.add(gl);
}

export function makePlayerShip(): THREE.Group {
  const g = new THREE.Group();
  const hull = mat('#c9c6bd', 0.3, 0.5, false, 'panel');
  const dark = mat('#3b3f47', 0.7, 0.45, false, 'panel');
  const steel = mat('#8d9199', 0.9, 0.35);
  const red = mat('#9c2f22', 0.25, 0.55, false, 'panel');
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0b1016', roughness: 0.06, metalness: 0.2, clearcoat: 1 });
  add(g, hullShape([[4.75, 0.07, 0.06, -0.08], [4.6, 0.17, 0.12, -0.08], [4, 0.25, 0.18, -0.07], [2, 0.38, 0.3, -0.02], [0.9, 0.5, 0.4], [-0.4, 0.62, 0.45], [-2.2, 0.62, 0.45], [-2.5, 0.42, 0.32]], 28, 0.72, 0.7), hull);
  add(g, hullShape([[4.05, 0.262, 0.19, -0.07], [3.7, 0.285, 0.21, -0.062]], 28, 0.72, 0.7), red);
  // canopy with its frame
  const can = hullShape([[1.75, 0.06, 0.04, 0.27], [1.3, 0.27, 0.2, 0.34], [0.6, 0.34, 0.3, 0.4], [-0.1, 0.3, 0.24, 0.42], [-0.4, 0.16, 0.1, 0.42]], 24, 0.9);
  add(g, can, glass);
  for (const z of [1.15, 0.55, -0.02]) {
    const r = 0.34 - Math.abs(z - 0.5) * 0.09;
    const f = add(g, new THREE.TorusGeometry(r, 0.018, 6, 20, Math.PI), steel, 0, 0.42, z);
    f.scale.y = 0.86;
  }
  add(g, box(0.03, 0.03, 1.5), steel, 0, 0.7, 0.35).rotation.x = -0.1;
  // the little helper robot behind the pilot
  add(g, ball(0.17), mat('#b9c2cc', 0.6, 0.3), 0, 0.53, -0.78);
  add(g, box(0.1, 0.05, 0.03), neon('#4aa8ff'), 0, 0.63, -0.64, false);
  greeble(g, steel, 46, () => [between(-0.42, 0.42), between(0.42, 0.52), between(-2.3, -1.05), between(0.05, 0.22), between(0.03, 0.16), between(0.08, 0.4)]);
  for (const s of [-1, 1]) for (const u of [-1, 1]) {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.35);
    shape.lineTo(3.05, -0.75);
    shape.lineTo(3.05, -1.75);
    shape.lineTo(0, -2.05);
    const wg = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 1 });
    wg.rotateX(Math.PI / 2);
    const uv = wg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7, uv.getY(i) * 0.7);
    const wing = new THREE.Group();
    wing.position.set(0.3 * s, 0.1 * u, 0);
    wing.rotation.z = 0.15 * u * s;
    g.add(wing);
    const plate = add(wing, wg, hull);
    if (s < 0) plate.rotation.set(0, 0, Math.PI);
    for (const [x, w] of [[1.75, 0.34], [2.3, 0.12]] as const) add(wing, box(w, 0.09, 1.25), red, x * s, s < 0 ? 0.035 : -0.035, -1.05);
    // long cannon at the tip
    const y = 0;
    for (const [r, l, z] of [[0.1, 1.5, -1.1], [0.05, 1.7, 0.4], [0.026, 1.1, 1.7], [0.05, 0.12, 2.2]] as const) add(wing, cyl(r, r, l, 12), r > 0.08 ? dark : steel, 3.08 * s, y, z).rotation.x = Math.PI / 2;
    // engine against the body
    const e = add(g, cyl(0.3, 0.34, 1.9, 22), dark, 0.86 * s, 0.36 * u, -1.35);
    e.rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.29, 0.06, 8, 24), red, 0.86 * s, 0.36 * u, -0.42);
    add(g, new THREE.CircleGeometry(0.27, 20), mat('#0a0b0d', 0.5, 0.6), 0.86 * s, 0.36 * u, -0.4);
    for (const z of [-0.9, -1.5, -2]) add(g, new THREE.TorusGeometry(0.335, 0.025, 6, 24), steel, 0.86 * s, 0.36 * u, z);
    engine(g, 0.86 * s, 0.36 * u, -2.35, 0.27, '#ff8a5a', 'flame');
  }
  return g;
}

/** A speeder bike: a long thin nose with two steering fins, floating just above the ground. Faces +z. */
export function makeSpeeder(color: C = '#6a4a34'): THREE.Group {
  const g = new THREE.Group();
  const hull = mat(color, 0.35, 0.55, false, 'panel');
  const dark = mat('#26282d', 0.7, 0.5, false, 'panel');
  const steel = mat('#8d9199', 0.9, 0.35);
  add(g, hullShape([[0.75, 0.1, 0.09], [0.5, 0.2, 0.17], [-0.2, 0.26, 0.2], [-0.95, 0.24, 0.2], [-1.25, 0.14, 0.13]], 22, 0.75, 0.8), hull, 0, 0.62, 0);
  add(g, box(0.3, 0.1, 0.8), mat('#2a1d15', 0, 0.8, false, 'leather'), 0, 0.84, -0.42);
  for (const s of [-1, 1]) {
    const rod = add(g, cyl(0.028, 0.035, 1.75, 10), steel, 0.11 * s, 0.64, 1.45);
    rod.rotation.x = Math.PI / 2;
    const fin = add(g, box(0.035, 0.42, 0.5), hull, 0.3 * s, 0.56, 2.3);
    fin.rotation.set(-0.15, 0, 0.35 * s);
    add(g, box(0.3, 0.035, 0.12), steel, 0.17 * s, 0.63, 2.2);
    add(g, box(0.05, 0.05, 0.4), steel, 0.3 * s, 0.95, 0.42).rotation.x = 0.5;
    add(g, box(0.16, 0.06, 0.3), dark, 0.3 * s, 0.42, -0.25);
    const e = add(g, cyl(0.1, 0.13, 0.75, 14), dark, 0.27 * s, 0.6, -0.95);
    e.rotation.x = Math.PI / 2;
    const fl = add(g, new THREE.CircleGeometry(0.09, 16), neon('#ffb070'), 0.27 * s, 0.6, -1.34, false);
    fl.rotation.y = Math.PI;
    const gl = glow('#ff8a4a', 0.7, 0.8);
    gl.position.set(0.27 * s, 0.6, -1.42);
    gl.name = 'flame';
    g.add(gl);
  }
  add(g, cyl(0.05, 0.05, 0.5, 10), dark, 0, 0.42, 0.75).rotation.x = Math.PI / 2;
  greeble(g, steel, 16, () => [between(-0.2, 0.2), between(0.42, 0.5), between(-0.9, 0.4), between(0.04, 0.12), between(0.04, 0.1), between(0.08, 0.25)]);
  return g;
}

export function makeFighter(color: C = '#3b3e46'): THREE.Group {
  const g = new THREE.Group();
  const grey = mat('#6e737c', 0.6, 0.45, false, 'panel');
  const dark = mat(color, 0.7, 0.45);
  const wing = mat('#0d0e12', 0.5, 0.38, false, 'panel');
  add(g, ball(0.8), grey);
  add(g, new THREE.TorusGeometry(0.46, 0.07, 6, 8), dark, 0, 0, 0.66);
  add(g, new THREE.CircleGeometry(0.44, 8), mat('#1a0504', 0.3, 0.15), 0, 0, 0.72);
  for (let i = 0; i < 4; i++) add(g, box(0.04, 0.9, 0.04), dark, 0, 0, 0.74).rotation.z = (i * Math.PI) / 4;
  for (const s of [-1, 1]) {
    const arm = add(g, cyl(0.2, 0.42, 1.2, 14), grey, 1.25 * s, 0, 0);
    arm.rotation.z = (Math.PI / 2) * s;
    for (const u of [-1, 0, 1]) {
      // each wing is bent in three
      const p = new THREE.Group();
      p.position.set((1.95 - Math.abs(u) * 0.36) * s, u * 1.5, 0);
      p.rotation.z = -u * s * -0.5;
      g.add(p);
      const l = u ? 2.5 : 3.1;
      add(p, box(0.07, 1.42, l), wing);
      for (const e of [-1, 1]) {
        add(p, box(0.13, 1.46, 0.09), grey, 0, 0, (e * l) / 2);
        add(p, box(0.13, 0.08, l), grey, 0, e * 0.72, 0);
        add(p, box(0.1, 1.42, 0.05), grey, 0, 0, (e * l) / 6);
      }
    }
    add(g, box(0.07, 0.07, 0.5), dark, 0.25 * s, -0.42, 0.75);
  }
  engine(g, 0, 0, -0.62, 0.3, '#ff5a3c');
  return g;
}

/** Rows of tiny lit windows along both sides. */
function windows(g: THREE.Object3D, n: number, spot: () => [number, number, number], color: C, size = 0.22) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(size * 0.6, size, size * 1.5), neon(color), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) im.setMatrixAt(i, m.makeTranslation(...spot()));
  im.frustumCulled = false;
  g.add(im);
}

export function makeRaider(kind: number): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('#33363d', 0.7, 0.5, false, 'panel');
  const side = () => (R() < 0.5 ? -1 : 1);
  if (kind === 0) {
    // Iron Shark: long and sleek, with a tall fin
    const main = mat('#7d868f', 0.45, 0.5, false, 'panel');
    add(g, hullShape([[25, 0.4, 0.3, -0.6], [23, 1.4, 0.9, -0.5], [16, 3, 2, -0.2], [6, 4, 2.9], [-6, 3.7, 2.9], [-14, 2.7, 2.3, 0.2], [-15, 2, 1.7, 0.2]], 40, 0.66, 0.11), main);
    add(g, hullShape([[21, 1.8, 0.3, -1], [8, 4.6, 0.7, -0.9], [-8, 4.5, 0.8, -0.9], [-13, 3.2, 0.5, -0.8]], 30, 0.6, 0.11), steel);
    const fin = new THREE.Shape([[-13, 2], [-2, 2.4], [-9, 10.5], [-13.5, 11]].map(([a, b]) => new THREE.Vector2(a, b)));
    const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.6, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.2, bevelSegments: 1 });
    fg.rotateY(-Math.PI / 2);
    fg.translate(0.3, 0, 0);
    const fu = fg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fu.count; i++) fu.setXY(i, fu.getX(i) * 0.24, fu.getY(i) * 0.24);
    add(g, fg, main);
    add(g, box(2.6, 0.8, 2.6), steel, 0, 10.6, -11);
    windows(g, 14, () => [between(-1.2, 1.2), 10.6, -9.7], '#fff0c8', 0.2);
    for (const s of [-1, 1]) {
      const w = add(g, hullShape([[4, 0.4, 0.2], [0, 3, 0.35], [-8, 4.4, 0.4], [-10, 4, 0.3]], 24, 0.7, 0.11), main, 4.4 * s, -0.6, 0);
      w.rotation.z = -0.24 * s;
      engine(g, 5.6 * s, -1.2, -10.5, 1, '#6ab8ff');
      engine(g, 1.4 * s, 0.2, -15.2, 1.15, '#6ab8ff');
    }
    greeble(g, steel, 170, () => {
      const z = between(-13, 14);
      const w = 2.6 - Math.max(0, z - 4) * 0.12;
      return [between(-w, w), (R() < 0.6 ? 1 : -1) * (2.5 - Math.max(0, z - 4) * 0.08), z, between(0.2, 1.1), between(0.2, 0.9), between(0.3, 2)];
    });
    windows(g, 90, () => {
      const z = between(-12, 14);
      return [side() * (3.98 - Math.max(0, z - 6) * 0.13 - Math.max(0, -z - 6) * 0.16), Math.round(between(-1, 2)) * 0.42, z];
    }, '#fff0c8', 0.16);
  } else if (kind === 1) {
    // Rust Bucket: a long spine hung with stolen cargo
    const main = mat('#7a5a42', 0.45, 0.68, false, 'panel');
    const box2 = ['#7d4a30', '#5d6155', '#8a7350', '#4b4f56'].map((c) => mat(c, 0.4, 0.7, false, 'panel'));
    add(g, box(2.2, 2.2, 28), steel, 0, 0, -1);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) for (const u of [-1, 1]) {
      if (i === 2 && s * u > 0) continue;
      add(g, box(3.4, 2.7, 4.3), box2[(i * 3 + s + u * 2 + 5) % 4], 2.95 * s, 1.5 * u, -9 + i * 4.7);
      for (const e of [-1, 1]) add(g, box(3.6, 2.9, 0.22), steel, 2.95 * s, 1.5 * u, -9 + i * 4.7 + e * 1.6);
    }
    add(g, hullShape([[21, 1.6, 0.8, 0.4], [20, 2.8, 1.5, 0.4], [16, 3.4, 2.3, 0.3], [12.5, 3, 2.4], [12, 1.8, 1.6]], 30, 0.55, 0.16), main);
    add(g, box(4, 0.7, 0.3), mat('#10151b', 0.4, 0.1), 0, 1.25, 20.1).rotation.x = -0.6;
    windows(g, 12, () => [between(-1.8, 1.8), 1.2, 20.35], '#ffcf8a', 0.18);
    add(g, cyl(0.12, 0.12, 5, 8), steel, 1.6, 4.4, 15);
    const dish = add(g, new THREE.SphereGeometry(1.5, 20, 10, 0, Math.PI * 2, 0, 1), main, -1.4, 4.2, 14.5);
    dish.rotation.x = 2.4;
    add(g, hullShape([[-11.5, 2, 1.6], [-12.5, 5, 2.6], [-16.5, 5, 2.6], [-17, 4, 2]], 30, 0.5, 0.16), main);
    for (const x of [-3.2, 0, 3.2]) engine(g, x, 0, -17, 1.25, '#ff9a4a');
    greeble(g, steel, 210, (i) => (i % 3
      ? [between(-4.6, 4.6), side() * between(2.7, 3.2), between(-11, 11), between(0.2, 0.9), between(0.2, 0.8), between(0.3, 1.8)]
      : [between(-4, 4), side() * 2.6, between(-16, -12.6), between(0.3, 1.2), between(0.3, 0.9), between(0.3, 1.4)]));
    windows(g, 40, () => [side() * 3.38, Math.round(between(-1, 2)) * 0.5 + 0.3, between(13, 17.5)], '#ffcf8a', 0.18);
  } else {
    // Night Hammer: a black blade with a hammer for a head
    const main = mat('#62626c', 0.55, 0.45, false, 'panel');
    const red = mat('#6a1614', 0.5, 0.45, false, 'panel');
    add(g, hullShape([[19, 1.4, 1], [12, 1.9, 1.5], [0, 3, 2.4], [-10, 5, 3], [-14, 4.4, 2.6], [-15, 3, 2]], 34, 0.55, 0.11), main);
    add(g, hullShape([[22.5, 7.4, 0.4], [21.5, 8.4, 1.1], [18.5, 8.4, 1.5], [16.5, 6.5, 0.9]], 34, 0.45, 0.11), main);
    for (const s of [-1, 1]) {
      add(g, box(1.6, 3.6, 6.4), red, 8.4 * s, 0, 19.4);
      const w = add(g, hullShape([[5, 0.3, 0.2], [-4, 2.4, 0.3], [-13, 4.2, 0.35], [-17, 3.6, 0.2]], 24, 0.7, 0.11), main, 6.4 * s, 0.6, 0);
      w.rotation.z = 0.5 * s;
      add(g, box(0.25, 0.25, 9), neon('#ff3524'), 3.35 * s, 0.6, -5, false).rotation.y = -0.2 * s;
      for (const u of [-1, 1]) engine(g, 2.2 * s, 1.1 * u, -15, 1.05, '#ff4a32');
    }
    add(g, box(3.4, 2.2, 4), main, 0, 3.9, -8);
    add(g, box(6.4, 1.1, 2.2), main, 0, 5.4, -8.6);
    windows(g, 20, () => [between(-3, 3), 5.4, -7.45], '#ff6a50', 0.18);
    greeble(g, steel, 200, (i) => (i % 3
      ? [between(-1.7, 1.7), side() * between(2, 2.8), between(-13, 6), between(0.2, 1), between(0.2, 0.9), between(0.3, 2)]
      : [between(-6.8, 6.8), side() * 1.4, between(17.2, 21), between(0.2, 1), between(0.15, 0.6), between(0.3, 1.2)]));
    windows(g, 60, () => [between(-7.5, 7.5), Math.round(between(-1, 1)) * 0.4, 22.45], '#ff6a50', 0.14);
  }
  g.scale.setScalar(1 + kind * 0.2);
  return g;
}

/** Chambu's ship. Returns the shield towers and the hangar opening too. */
export function makeGiant(): { group: THREE.Group; towers: THREE.Group[]; hangar: THREE.Object3D; door: THREE.Mesh } {
  const group = new THREE.Group();
  const main = mat('#8c9098', 0.35, 0.6, false, 'panel');
  const mid = mat('#6d7179', 0.45, 0.55, false, 'panel');
  const dark = mat('#2c2f36', 0.6, 0.5, false, 'panel');
  const slab = (k: number, depth: number, y: number, z0: number, z1: number, m: THREE.Material, bevel = 1) => {
    // a wedge: narrow at the front, wide at the back
    const half = (z: number) => Math.max(1.5, (46 - ((z + 60) / 170) * 38) * k);
    const s = new THREE.Shape();
    s.moveTo(-half(z1), z1);
    s.lineTo(half(z1), z1);
    s.lineTo(half(Math.max(z0, -60)), Math.max(z0, -60));
    s.lineTo(half(-60) * 0.72, z0);
    s.lineTo(-half(-60) * 0.72, z0);
    s.lineTo(-half(Math.max(z0, -60)), Math.max(z0, -60));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1 });
    g.rotateX(Math.PI / 2);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.11, uv.getY(i) * 0.11);
    add(group, g, m, 0, y + depth, 0, false);
  };
  // two shells with a deep trench of machinery between them
  slab(1, 5, 2.2, -90, 110, main, 4);
  slab(0.97, 5, -7.2, -90, 108, main, 4);
  slab(0.99, 3, -1.5, -88, 109, dark, 1);
  slab(0.6, 2, 11, -84, 62, mid);
  slab(0.42, 2.4, 13.6, -80, 26, main);
  slab(0.5, 2, -13, -80, 40, mid);
  const wide = (z: number) => 50 - ((Math.max(z, -60) + 60) / 170) * 38;
  greeble(group, mid, 520, (i) => {
    const z = between(-78, i % 2 ? 60 : 98);
    const w = wide(z) - 9;
    const on = i % 2 && Math.abs(z) < 60;
    return [between(-1, 1) * w * (on ? 0.56 : 1), i % 5 ? (on ? 13.6 : 11.3) : -13, z, between(0.6, 4), between(0.4, 1.9), between(0.8, 7)];
  });
  greeble(group, dark, 460, (i) => {
    const z = between(-60, 106);
    return [(i % 2 ? 1 : -1) * (wide(z) - 2.2 + between(-0.7, 0.7)), between(-2, 2), z, between(0.8, 2.4), between(0.4, 1.8), between(0.6, 5)];
  });
  windows(group, 900, () => {
    const z = between(-60, 106);
    const row = Math.floor(R() * 5);
    return [(R() < 0.5 ? 1 : -1) * (wide(z) - 1.6 - row * 0.05), [3.2, 4.1, 5, -4.2, -5.1][row], z];
  }, '#fff0c8', 0.24);
  windows(group, 120, () => [between(-1, 1) * 16, 14.5 + Math.round(R() * 2) * 0.6, 26.9], '#fff0c8', 0.24);
  // the bridge on its neck
  add(group, box(22, 9, 26), mid, 0, 19, -58, false);
  add(group, box(12, 9, 13), main, 0, 27, -60, false);
  add(group, hullShape([[-49.5, 14, 0.8, 34], [-51, 18, 2.6, 34], [-64, 18, 3, 34.4], [-67, 14, 2, 34.4]], 34, 0.45, 0.06), main, 0, 0, 0, false);
  windows(group, 90, () => [between(-13, 13), 33.4 + Math.round(R()) * 0.7, -49.9], '#fff6dc', 0.26);
  greeble(group, mid, 90, () => [between(-15, 15), between(36.6, 37.8), between(-65, -53), between(0.4, 2.4), between(0.3, 1.6), between(0.4, 3)]);
  greeble(group, mid, 80, (i) => [(i % 2 ? 1 : -1) * 11.2, between(15, 23), between(-70, -46), between(0.4, 1.4), between(0.5, 2.4), between(0.5, 3)]);
  for (const x of [-20, 0, 20]) engine(group, x, 0, -94, 7, '#7ab4ff');
  for (const x of [-10, 10]) engine(group, x, 5.5, -94, 2.6, '#7ab4ff');
  // hangar in the front
  add(group, box(18, 11, 6), dark, 0, 0, 115, false);
  for (const s of [-1, 1]) {
    add(group, box(0.25, 7.6, 0.3), neon('#f0f5ff'), 7.3 * s, 0, 118.2, false);
    add(group, box(14.6, 0.25, 0.3), neon('#f0f5ff'), 0, 3.95 * s, 118.2, false);
  }
  add(group, box(14, 7.5, 0.4), mat('#05060a', 0.2, 0.9), 0, 0, 118.05, false);
  const door = add(group, box(14, 7.5, 0.3), new THREE.MeshBasicMaterial({ color: '#ff3a3a', transparent: true, opacity: 0.5 }), 0, 0, 118.5, false);
  const hangar = new THREE.Object3D();
  hangar.position.set(0, 0, 122);
  group.add(hangar);
  const towers = ([[-24, 12, -20], [24, 12, -20], [-14, 12, 45], [14, 12, 45]] as const).map(([x, y, z]) => {
    const t = new THREE.Group();
    t.position.set(x, y, z);
    add(t, cyl(1.5, 3.2, 6, 8), dark, 0, 1.4, 0, false);
    // a caged ball of power: easy to spot, and it looks like part of the ship
    add(t, ball(1.7), neon('#ff4a6a'), 0, 7, 0, false);
    for (let i = 0; i < 4; i++) add(t, new THREE.TorusGeometry(2.7, 0.16, 6, 28), mid, 0, 7, 0, false).rotation.y = (i * Math.PI) / 4;
    const gl = glow('#ff3a5a', 11, 0.75);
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
  const [W, H] = [768, 384];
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
