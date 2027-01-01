import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { glow } from './fx';
import { bootShape, handShape, loft, type Ring } from './shapes';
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
export const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
export const ball = (r: number) => new THREE.SphereGeometry(r, 18, 14);

// ---------- weapons ----------

/** 0 blaster, 1 twin blaster, 2 fast rifle, 3 star cannon. They point along +z from the hand. */
export function makeGun(color: C = '#ff5a3c', kind = 0): THREE.Group {
  const g = new THREE.Group();
  const steel = mat('#3b3d47', 0.75, 0.35);
  const bright = mat('#a4a8b2', 0.95, 0.25);
  const grip = mat('#2a1c14', 0, 0.6, false, 'leather');
  const tube = (r1: number, r2: number, l: number, m: THREE.Material, x: number, y: number, z: number) => (add(g, cyl(r1, r2, l), m, x, y, z).rotation.x = Math.PI / 2);
  add(g, box(0.045, 0.16, 0.065), grip, 0, -0.06, -0.02).rotation.x = 0.2;
  if (kind < 2) {
    add(g, box(0.065, 0.09, 0.32), steel, 0, 0.04, 0.12);
    tube(0.025, 0.03, 0.26, bright, 0, 0.052, 0.38);
    tube(0.036, 0.036, 0.05, steel, 0, 0.052, 0.5);
    add(g, box(0.071, 0.02, 0.2), neon(color), 0, 0.05, 0.12, false);
    add(g, box(0.02, 0.03, 0.05), bright, 0, 0.1, 0.02);
  } else if (kind === 2) {
    add(g, box(0.075, 0.11, 0.5), steel, 0, 0.04, 0.14);
    add(g, box(0.05, 0.1, 0.28), grip, 0, 0.01, -0.24);
    tube(0.022, 0.026, 0.5, bright, 0, 0.06, 0.6);
    for (let i = 0; i < 5; i++) tube(0.04, 0.04, 0.022, steel, 0, 0.06, 0.44 + i * 0.06);
    tube(0.03, 0.03, 0.2, bright, 0, 0.135, 0.12);
    add(g, box(0.08, 0.022, 0.36), neon(color), 0, 0.045, 0.16, false);
    add(g, box(0.05, 0.13, 0.08), steel, 0, -0.06, 0.24);
  } else {
    tube(0.085, 0.085, 0.62, mat('#c9a24a', 0.95, 0.25), 0, 0.07, 0.2);
    tube(0.12, 0.09, 0.16, steel, 0, 0.07, 0.58);
    tube(0.07, 0.085, 0.16, steel, 0, 0.07, -0.18);
    for (const z of [0.02, 0.2, 0.38]) add(g, new THREE.TorusGeometry(0.09, 0.014, 8, 22), neon(color), 0, 0.07, z, false);
    add(g, new THREE.CircleGeometry(0.085, 20), neon(color), 0, 0.07, 0.662, false);
    add(g, box(0.05, 0.12, 0.07), grip, 0, -0.06, 0.3);
  }
  return g;
}

// ---------- people and robots ----------

export type Action = 'none' | 'aim' | 'windup' | 'recover' | 'roll' | 'stun' | 'slam' | 'leap' | 'fly' | 'ride' | 'cheer' | 'dead';

export interface Look {
  kind: 'human' | 'robot';
  scale: number;
  main: C;
  dark: C;
  trim: C;
  skin?: C;
  /** Eye or visor color. */
  eye: C;
  headScale?: number;
  bulk?: number;
  armor?: boolean;
  /** 0 is dull and scuffed, 1 is a mirror. */
  shine?: number;
  cape?: C;
  /** A lizard's face looks out of this hood. */
  hood?: C;
  horns?: number;
  crown?: C;
  spikes?: C;
  /** A closed helmet and a jetpack. */
  helmet?: C;
  /** Stripes on the helmet and lamps on the armor. */
  stripe?: C;
  /** A robot with a bare skull for a head. */
  skull?: C;
  /** Hunches over, and its head tilts and jerks. */
  creepy?: boolean;
}

const bodies = new Map<string, THREE.Object3D[][]>();

/** Joins the meshes of one joint that share a material. */
export function joinMeshes(joint: THREE.Object3D) {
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

/** A person, a lizard or a robot, with joints that move. */
export class Rig {
  root = new THREE.Group();
  body = new THREE.Group();
  private hips = new THREE.Group();
  upper = new THREE.Group();
  head = new THREE.Group();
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
  private jerk = Math.random() * 2;
  private tilt = 0;
  /** Guns in both hands, or one long gun held with both. */
  hold: 'one' | 'two' | 'long' = 'one';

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
    const parts = bodies.get(JSON.stringify(this.look));
    if (parts) {
      joints.forEach((j, i) => parts[i].forEach((o) => j.add(o.clone())));
      return;
    }
    if (robot) this.robotBody(k);
    else this.humanBody(k);
    this.extras(k);
    bodies.set(JSON.stringify(this.look), joints.map((j) => {
      joinMeshes(j);
      return j.children.filter((c) => !(c instanceof THREE.Group)).map((c) => c.clone());
    }));
  }

  private humanBody(k: number) {
    const L = this.look;
    const cloth = mat(L.main, 0, 0.9);
    const dark = mat(L.dark, 0, 0.92);
    const plate = mat(L.trim, 0.75 + (L.shine ?? 0) * 0.1, 0.42 - (L.shine ?? 0) * 0.26);
    const leather = mat(L.hood || L.helmet ? '#1b1613' : '#3b2a1e', 0, 0.75, false, 'leather');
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
        add(hip, loft(s3([[-0.36, 0.045, 0.028, 0.042], [-0.26, 0.062, 0.034, 0.05], [-0.1, 0.066, 0.036, 0.058], [-0.05, 0.048, 0.028, 0.056]]), 16), plate);
        add(knee, ball(0.052 * k), plate, 0, 0.005, 0.04).scale.set(1, 1.05, 0.62);
      }
    }

    // chest, belly and shoulders in cloth
    add(this.upper, loft(s3([[0, 0.135, 0.092], [0.08, 0.128, 0.088, 0.002], [0.2, 0.148, 0.1, 0.006], [0.34, 0.175, 0.113, 0.01], [0.45, 0.178, 0.1, 0.0], [0.53, 0.135, 0.075, -0.012], [0.575, 0.07, 0.06, -0.012]]), 28, { folds: 0.018, count: 7 }), cloth);
    if (!L.helmet) {
      // the tunic's skirt hangs in folds
      const skirt = cloth.clone();
      skirt.side = THREE.DoubleSide;
      add(this.upper, loft(s3([[-0.36, 0.262, 0.215], [-0.2, 0.232, 0.185], [-0.06, 0.196, 0.148], [0.03, 0.156, 0.112], [0.09, 0.138, 0.096]]), 60, { folds: 0.09, count: 11, open: true }), skirt);
    }
    add(this.upper, loft(s3([[0.045, 0.143, 0.1], [0.06, 0.147, 0.104], [0.105, 0.143, 0.101], [0.12, 0.138, 0.096]]), 28), leather);
    add(this.upper, box(0.055, 0.048, 0.016), mat('#a98a4e', 0.9, 0.4), 0, 0.083, 0.106 * k);
    for (const [x, w] of [[-0.09, 0.045], [0.1, 0.035]] as const) add(this.upper, box(w, 0.07, 0.035), leather, x * k, 0.055, 0.088 * k);
    if (!L.helmet) {
      // collar, one side crossing over the other
      for (const s of [-1, 1]) {
        const c = add(this.upper, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.075 * s, 0.575, -0.045), new THREE.Vector3(0.088 * s, 0.56, 0.02), new THREE.Vector3(0.055 * s, 0.49, 0.086),
          new THREE.Vector3(-0.012 * s, 0.36, 0.122), new THREE.Vector3(-0.07 * s, 0.2, 0.104),
        ].map((v) => v.multiply(new THREE.Vector3(k, 1, k)))), 28, 0.019 * k, 8), mat(L.trim, 0, 0.9));
        c.scale.z = 1;
      }
    }
    if (L.armor) {
      add(this.upper, loft(s3([[0.19, 0.125, 0.09, 0.022], [0.23, 0.152, 0.106, 0.022], [0.35, 0.184, 0.124, 0.018], [0.44, 0.186, 0.112, 0.008], [0.5, 0.15, 0.09, 0]]), 32, { power: 0.88 }), plate);
      add(this.upper, loft(s3([[0.13, 0.136, 0.096, 0.01], [0.16, 0.143, 0.102, 0.012], [0.21, 0.138, 0.1, 0.014]]), 28), plate);
      const seam = mat('#17161a', 0.6, 0.6);
      add(this.upper, box(0.006, 0.23, 0.01), seam, 0, 0.34, 0.139 * k).rotation.x = -0.02;
      if (L.stripe) for (const [x, c] of [[0.045, L.stripe], [0.063, '#ffb54a']] as const) add(this.upper, box(0.01, 0.03, 0.006), neon(c), x * k, 0.38, 0.138 * k, false);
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
      const h = add(hand, handShape(k * 1.08), L.armor ? glove : mat(L.skin ?? '#c98f68', 0, 0.55, false, 'skin'), 0, 0.012, 0);
      h.scale.x = -s;
    }

    // neck and head
    if (L.helmet) this.helmet(k, dark, s3);
    else this.lizardHead(s3);
  }

  /** Swept-back helmet with a glowing-edged visor shaped like a bird of prey, and twin rockets on the back. */
  private helmet(k: number, dark: THREE.Material, s3: (r: Ring[]) => Ring[]) {
    const L = this.look;
    const shine = L.shine ?? 0;
    const shell = mat(L.helmet!, 0.75 + shine * 0.1, 0.4 - shine * 0.26);
    const stripe = mat(L.stripe ?? L.trim, 0.5, 0.35);
    const steel = mat('#a9adb5', 0.95, 0.3);
    const black = mat('#050507', 0.5, 0.1);
    add(this.upper, loft(s3([[0.5, 0.09, 0.08, -0.01], [0.6, 0.068, 0.068, -0.004], [0.7, 0.064, 0.064, 0]])), dark);
    add(this.head, loft([[-0.012, 0.05, 0.07, 0.016], [0.02, 0.07, 0.092, 0.012], [0.08, 0.085, 0.104, 0.004], [0.15, 0.092, 0.11, -0.002], [0.21, 0.086, 0.104, -0.008], [0.255, 0.062, 0.08, -0.014], [0.28, 0.02, 0.028, -0.018]], 36, { power: 0.88 }), shell);
    // the visor: two wings that meet in a point over the nose
    for (const s of [-1, 1]) {
      const wrapFace = (y: number, x: number, out: number) => {
        const w = 0.0925 - Math.abs(y - 0.15) * 0.05;
        const a = Math.min(1, Math.abs(x) / w);
        return 0.108 * (1 - a ** 2.3) ** (1 / 2.3) + out;
      };
      // cut finely so it follows the curve of the helmet
      const fine = new THREE.PlaneGeometry(1, 1, 16, 6);
      const p = fine.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5;
        const v = p.getY(i) + 0.5;
        const x = u * 0.087;
        const lo = 0.08 + u ** 1.4 * 0.07;
        const hi = 0.158 + u ** 1.3 * 0.028;
        const y = lo + (hi - lo) * v;
        p.setXYZ(i, x * s, y, wrapFace(y, x, 0.006));
      }
      if (s < 0) fine.setIndex(Array.from(fine.index!.array).reverse());
      fine.computeVertexNormals();
      add(this.head, fine, black);
      const brow = new THREE.CatmullRomCurve3([0, 0.35, 0.7, 1].map((u) => new THREE.Vector3(u * 0.088 * s, 0.161 + u ** 1.3 * 0.03, wrapFace(0.17, u * 0.088, 0.008))));
      add(this.head, new THREE.TubeGeometry(brow, 14, 0.0055, 7), stripe);
      add(this.head, new THREE.TubeGeometry(brow, 14, 0.0022, 5), neon(L.eye), 0, -0.009, 0.004, false);
      // cheek plate with three slots
      for (let i = 0; i < 3; i++) add(this.head, box(0.024, 0.005, 0.012), black, 0.034 * s, 0.022 + i * 0.013, 0.098).rotation.y = 0.35 * s;
      add(this.head, cyl(0.028, 0.034, 0.026, 18), stripe, 0.094 * s, 0.115, -0.018).rotation.z = Math.PI / 2;
      add(this.head, cyl(0.014, 0.014, 0.034, 14), steel, 0.096 * s, 0.115, -0.018).rotation.z = Math.PI / 2;
      // jetpack
      add(this.upper, loft([[0.08, 0.035, 0.035], [0.13, 0.058, 0.058], [0.4, 0.06, 0.06], [0.47, 0.04, 0.04], [0.52, 0.008, 0.008]], 18), shell, 0.08 * s * k, 0, -0.2 * k);
      add(this.upper, new THREE.TorusGeometry(0.06, 0.008, 8, 20), stripe, 0.08 * s * k, 0.33, -0.2 * k).rotation.x = Math.PI / 2;
      add(this.upper, cyl(0.032, 0.055, 0.08), mat('#17161a', 0.8, 0.5), 0.08 * s * k, 0.06, -0.2 * k);
      add(this.upper, loft([[-0.09, 0.006, 0.05], [0, 0.01, 0.075], [0.1, 0.005, 0.03]], 12), stripe, 0.155 * s * k, 0.2, -0.21 * k).rotation.z = -0.5 * s;
    }
    // a low crest from brow to neck
    const crest = new THREE.CatmullRomCurve3([[0.2, 0.09], [0.262, 0.05], [0.29, -0.02], [0.262, -0.085], [0.17, -0.118]].map(([y, z]) => new THREE.Vector3(0, y, z)));
    const c = add(this.head, new THREE.TubeGeometry(crest, 24, 0.011, 8), stripe);
    c.scale.x = 0.8;
    add(this.upper, box(0.16 * k, 0.24, 0.06), mat('#2a2a30', 0.7, 0.4), 0, 0.3, -0.15 * k);
    add(this.head, cyl(0.002, 0.004, 0.15, 6), steel, 0.1, 0.21, -0.03).rotation.x = -0.25;
  }

  /** A scaly snout and yellow eyes in the shadow of a hood, and a tail under the cloak. */
  private lizardHead(s3: (r: Ring[]) => Ring[]) {
    const L = this.look;
    const scales = mat(L.skin ?? '#5d7a3a', 0.05, 0.42, false, 'leather');
    const belly = mat(new THREE.Color(L.skin ?? '#5d7a3a').lerp(new THREE.Color('#d8cf9a'), 0.55), 0, 0.5, false, 'leather');
    add(this.upper, loft(s3([[0.5, 0.09, 0.08, -0.01], [0.6, 0.06, 0.06, -0.004], [0.7, 0.056, 0.056, 0]])), scales);
    // the snout runs forward: rings from the back of the skull to the nose
    const snout = (rings: Ring[], m: THREE.Material, y: number, tilt: number) => {
      const g = loft(rings, 24, { power: 0.85 });
      g.rotateX(Math.PI / 2);
      add(this.head, g, m, 0, y, 0).rotation.x = tilt;
    };
    snout([[-0.08, 0.05, 0.05], [-0.02, 0.078, 0.075], [0.06, 0.074, 0.066], [0.12, 0.052, 0.042, 0.004], [0.2, 0.042, 0.03, 0.01], [0.245, 0.032, 0.022, 0.012], [0.262, 0.012, 0.01, 0.012]], scales, 0.14, 0.12);
    snout([[-0.04, 0.045, 0.03], [0.06, 0.058, 0.034], [0.14, 0.042, 0.02], [0.225, 0.03, 0.014], [0.24, 0.01, 0.006]], belly, 0.087, 0.2);
    const ridge = mat(new THREE.Color(L.skin ?? '#5d7a3a').multiplyScalar(0.5), 0, 0.5, false, 'leather');
    for (const s of [-1, 1]) {
      add(this.head, ball(0.021), mat('#141008', 0, 0.2), 0.05 * s, 0.172, 0.082).scale.set(0.8, 0.85, 1);
      const eye = add(this.head, ball(0.0165), neon(L.eye), 0.056 * s, 0.173, 0.089, false);
      eye.scale.set(0.8, 0.8, 1);
      const gl = glow(L.eye, 0.12, 0.7);
      gl.position.set(0.064 * s, 0.173, 0.11);
      this.head.add(gl);
      const slit = add(this.head, box(0.004, 0.026, 0.01), mat('#050505', 0, 0.3), 0.0665 * s, 0.173, 0.098, false);
      slit.rotation.y = 0.75 * s;
      add(this.head, loft([[-0.04, 0.006, 0.008], [0, 0.012, 0.014], [0.05, 0.005, 0.006]], 10), ridge, 0.05 * s, 0.196, 0.078).rotation.set(1.35, 0, 0);
      add(this.head, ball(0.005), mat('#0a0805', 0, 0.4), 0.014 * s, 0.137, 0.254, false);
      for (let i = 0; i < 6; i++) {
        const t = add(this.head, new THREE.ConeGeometry(0.0042, 0.017, 5), mat('#e8dfc2', 0, 0.4), (0.044 - i * 0.0042) * s, 0.094 - i * 0.004, 0.13 + i * 0.02, false);
        t.rotation.x = Math.PI;
      }
    }
    for (let i = 0; i < 5; i++) add(this.head, new THREE.ConeGeometry(0.009, 0.026, 6), ridge, 0, 0.187 - i * 0.012, 0.105 + i * 0.024).rotation.x = -0.4;
    // tail
    const curve = new THREE.CatmullRomCurve3([[0.02, -0.08], [-0.25, -0.24], [-0.6, -0.4], [-0.8, -0.68], [-0.76, -0.98]].map(([y, z]) => new THREE.Vector3(z * 0.12, y, z)));
    const tail = new THREE.TubeGeometry(curve, 26, 0.07, 10);
    const p = tail.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let a = 0; a <= 26; a++) {
      const m = curve.getPointAt(a / 26);
      for (let b = 0; b <= 10; b++) {
        v.fromBufferAttribute(p, a * 11 + b).sub(m).multiplyScalar(1 - (a / 26) * 0.93).add(m);
        p.setXYZ(a * 11 + b, v.x, v.y, v.z);
      }
    }
    tail.computeVertexNormals();
    add(this.hips, tail, scales);
    if (!L.hood) return;
    const hoodMat = mat(L.hood, 0, 0.95).clone();
    hoodMat.side = THREE.DoubleSide;
    const g = new THREE.SphereGeometry(1, 48, 40);
    const q = g.attributes.position as THREE.BufferAttribute;
    const idx: number[] = [];
    const open: boolean[] = [];
    for (let i = 0; i < q.count; i++) {
      const [x, y, z] = [q.getX(i), q.getY(i), q.getZ(i)];
      open.push(z > 0.3 && (x / 0.8) ** 2 + ((y + 0.16) / 0.94) ** 2 < 1);
      const peak = Math.max(0, z) * Math.max(0, y) * 0.1;
      const fold = 1 + Math.sin(Math.atan2(x, y + 1.4) * 22) * 0.022 * (1 - Math.max(0, z));
      const wide = 1 + Math.max(0, -y) * 0.35;
      q.setXYZ(i, x * 0.122 * fold * wide, y * 0.165 + 0.01 + peak * 0.2, z * (z > 0 ? 0.15 : 0.14) * fold + peak);
    }
    const src = g.index!;
    for (let i = 0; i < src.count; i += 3) {
      const t = [src.getX(i), src.getX(i + 1), src.getX(i + 2)];
      if (!t.every((w) => open[w])) idx.push(...t);
    }
    g.setIndex(idx);
    g.computeVertexNormals();
    add(this.head, g, hoodMat, 0, 0.135, -0.01);
    add(this.upper, loft(s3([[0.44, 0.23, 0.155, -0.01], [0.53, 0.18, 0.135, -0.008], [0.585, 0.125, 0.115, 0], [0.63, 0.095, 0.1, 0]]), 44, { folds: 0.05, count: 8, open: true }), hoodMat);
  }

  private robotBody(k: number) {
    const L = this.look;
    const main = mat(L.main, 0.72, 0.46, false, 'plates');
    const dark = mat(L.dark, 0.7, 0.55);
    const trim = mat(L.trim, 0.6, 0.45);
    const steel = mat('#8f7a68', 0.9, 0.4);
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

    add(this.upper, cyl(0.036 * k, 0.045 * k, 0.12, 14), dark, 0, 0.6, 0);
    for (const s of [-1, 1]) rod(this.upper, 0.008, 0.13, 0.045 * s, 0.6, 0.01);
    if (L.skull) return this.skullHead(L.skull);
    // head: a helmet with a sunk visor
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

  /** Old bone, black eye holes with a light far inside, and too many teeth. */
  private skullHead(color: C) {
    const bone = mat(color, 0, 0.62, false, 'leather');
    const hole = mat('#040304', 0, 0.9);
    const tooth = mat('#d8ccaa', 0, 0.4);
    const h = this.head;
    add(h, loft([[0.085, 0.05, 0.06, 0.02], [0.11, 0.07, 0.088, 0.006], [0.15, 0.088, 0.108, -0.008], [0.2, 0.094, 0.116, -0.016], [0.25, 0.075, 0.095, -0.022], [0.285, 0.03, 0.04, -0.026], [0.292, 0.006, 0.008, -0.026]], 32, { power: 0.9 }), bone);
    // face: brow, cheekbones and the upper jaw
    add(h, loft([[0.045, 0.036, 0.03, 0.062], [0.075, 0.046, 0.038, 0.062], [0.11, 0.064, 0.036, 0.056], [0.14, 0.05, 0.03, 0.06], [0.18, 0.066, 0.03, 0.062], [0.2, 0.05, 0.02, 0.06]], 26), bone);
    for (const s of [-1, 1]) {
      const e = add(h, ball(0.03), hole, 0.036 * s, 0.146, 0.083);
      e.scale.set(1, 1.08, 0.55);
      e.rotation.z = 0.3 * s;
      add(h, ball(0.0105), neon(this.look.eye), 0.035 * s, 0.144, 0.101, false);
      const g = glow(this.look.eye, 0.13, 0.75);
      g.position.set(0.035 * s, 0.144, 0.115);
      h.add(g);
      const brow = add(h, loft([[-0.036, 0.006, 0.008], [0, 0.012, 0.012], [0.036, 0.007, 0.008]], 10), bone, 0.04 * s, 0.18, 0.092);
      brow.rotation.z = Math.PI / 2 + 0.42 * s;
      add(h, ball(0.02), bone, 0.058 * s, 0.1, 0.06).scale.set(0.8, 0.7, 1.3);
      add(h, loft([[-0.055, 0.007, 0.014], [0.055, 0.008, 0.02]], 10), bone, 0.064 * s, 0.045, 0.01).rotation.x = -0.25;
    }
    for (const s of [-1, 1]) {
      const n = add(h, new THREE.ConeGeometry(0.009, 0.03, 6), hole, 0.007 * s, 0.106, 0.094);
      n.rotation.z = -0.25 * s;
      n.scale.z = 0.5;
    }
    // the jaw hangs open
    add(h, loft([[-0.055, 0.02, 0.018, 0.05], [-0.045, 0.04, 0.034, 0.042], [-0.022, 0.05, 0.046, 0.032], [-0.008, 0.046, 0.042, 0.03]], 22), bone);
    add(h, ball(0.04), hole, 0, 0.018, 0.04).scale.set(0.9, 0.9, 0.9);
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.29;
      const [x, z] = [Math.sin(a) * 0.04, Math.cos(a) * 0.036];
      add(h, new THREE.ConeGeometry(0.0058, 0.026, 5), tooth, x, 0.036, 0.056 + z, false).rotation.x = Math.PI;
      if (i && i < 6) add(h, new THREE.ConeGeometry(0.0052, 0.022, 5), tooth, x * 0.95, 0.002, 0.04 + z, false);
    }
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

  hitFlash() {
    if (this.flashT <= 0) for (const m of this.flash) {
      m.userData.m = m.material;
      m.material = neon('#a8806c');
    }
    this.flashT = 0.07;
  }

  /** at: how far through the action, 0 to 1. speed: 0 standing, 1 running. */
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.t += dt;
    this.phase += dt * (5 + speed * 7);
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) for (const m of this.flash) m.material = m.userData.m as THREE.Material;
    }
    const run = Math.sin(this.phase) * speed;
    const breathe = Math.sin(this.t * 2) * 0.02;
    // arms: x swings forward (negative), z out to the side, f bends the elbow, w turns the hand
    let twist = -run * 0.15;
    let lean = 0.16 * speed;
    let [aRx, aRz, fR, wR] = [-0.35 - run * 0.5, -0.12, -0.8, 1.1];
    let [aLx, aLz, fL, wL] = [-0.1 + run * 0.6, 0.14, -0.35 - 0.6 * speed, 0];
    if (this.hold === 'two') [aLx, fL, wL] = [-0.35 + run * 0.5, -0.8, 1.1];
    if (this.hold === 'long') {
      [aRx, aRz, fR, wR] = [-0.35 - run * 0.1, -0.2, -1.05, 1.4];
      [aLx, aLz, fL] = [-0.75 - run * 0.1, -0.35, -0.85];
      twist -= 0.25;
    }
    let crouch = 0.03 + breathe * 0.4;
    if (this.look.creepy) {
      lean += 0.2;
      crouch += 0.05;
    }
    let fast = 16;
    let legs: 'run' | 'hang' | 'sit' = 'run';
    this.body.rotation.x = 0;
    this.body.position.y = 0;

    if (action === 'aim') {
      const kick = at * 0.16;
      [aRx, aRz, fR, wR] = [-1.5 - lean - kick, 0.06, -0.06, 1.56 + lean];
      if (this.hold === 'two') [aLx, aLz, fL, wL] = [aRx, -0.06, fR, wR];
      if (this.hold === 'long') {
        twist = -0.5;
        [aRx, aRz, fR, wR] = [-0.95 - kick, -0.35, -0.6, 1.5];
        [aLx, aLz, fL] = [-1.35, -0.55, -0.3];
      }
      crouch = 0.07;
      fast = 30;
    } else if (action === 'windup') {
      [aRx, aRz, fR, aLx, aLz, fL] = [-2.6, -0.4, -0.5, -2.6, 0.4, -0.5];
      crouch = 0.12;
      lean = -0.14;
      fast = 12;
    } else if (action === 'slam') {
      [aRx, aLx, fR, fL] = [-0.7, -0.7, -0.2, -0.2];
      lean = 0.6;
      crouch = 0.3;
      fast = 40;
    } else if (action === 'recover') {
      lean = 0.35;
      crouch = 0.14;
      twist = Math.sin(this.t * 3) * 0.08;
      fast = 7;
    } else if (action === 'stun') {
      lean = -0.22;
      twist = Math.sin(this.t * 9) * 0.25;
      [aRx, aLx, aRz, aLz] = [0.3, 0.4, -0.7, 0.7];
      crouch = 0.14;
    } else if (action === 'roll') {
      crouch = 0.35;
      lean = 0.7;
      this.body.rotation.x = at * Math.PI * 2;
      this.body.position.y = Math.sin(at * Math.PI) * 0.35 + (1 - Math.cos(at * Math.PI * 2)) * 0.42;
      fast = 40;
    } else if (action === 'leap') {
      [aRx, aLx] = [-2.9, -2.9];
      legs = 'hang';
      fast = 14;
    } else if (action === 'fly') {
      legs = 'hang';
      lean = 0.08 + speed * 0.3;
      [aRz, aLz] = [-0.45, 0.45];
    } else if (action === 'ride') {
      legs = 'sit';
      lean = 0.12 + Math.abs(run) * 0.1;
      [aRx, aLx, fR, fL, aRz, aLz] = [-0.9, -0.9, -0.5, -0.5, 0.1, -0.1];
    } else if (action === 'cheer') {
      [aRx, aRz, fR] = [-2.9 + Math.sin(this.t * 6) * 0.15, -0.25, -0.1];
    } else if (action === 'dead') {
      this.body.rotation.x = -Math.min(1, at * 2.2) * 1.5;
      this.body.position.y = 0.12 * Math.min(1, at * 2);
      [aRz, aLz] = [-0.8, 0.8];
    }
    if (action === 'fly' && at > 0) {
      // shooting in the air
      [aRx, aRz, fR, wR] = [-1.5 - lean, 0.06, -0.06, 1.56 + lean];
      if (this.hold !== 'one') [aLx, aLz, fL, wL] = [aRx, -0.06, fR, wR];
    }

    const f = 1 - Math.exp(-fast * dt);
    const go = (e: THREE.Euler, a: 'x' | 'y' | 'z', goal: number) => (e[a] += (goal - e[a]) * f);
    go(this.upper.rotation, 'y', twist);
    go(this.upper.rotation, 'x', lean);
    go(this.armR.rotation, 'x', aRx);
    go(this.armR.rotation, 'z', aRz);
    go(this.foreR.rotation, 'x', fR);
    go(this.handR.rotation, 'x', wR);
    this.handR.rotation.y = this.hold === 'long' ? -twist - aRz * 0.4 : 0;
    go(this.armL.rotation, 'x', aLx);
    go(this.armL.rotation, 'z', aLz);
    go(this.foreL.rotation, 'x', fL);
    go(this.handL.rotation, 'x', wL);
    if (this.look.creepy && action !== 'dead' && (this.jerk -= dt) < 0) {
      this.jerk = Math.random() < 0.35 ? 0.09 : 0.5 + Math.random() * 2.2;
      this.tilt = (Math.random() - 0.5) * 1.1;
    }
    this.head.rotation.z += (this.tilt - this.head.rotation.z) * (1 - Math.exp(-26 * dt));
    this.head.rotation.y = -this.upper.rotation.y * 0.8;
    this.head.rotation.x = -this.upper.rotation.x * 0.7 + (action === 'none' ? breathe : 0);
    this.hips.position.y = 0.93 - crouch + Math.abs(Math.cos(this.phase)) * 0.05 * (legs === 'run' ? speed : 0);
    const bend = Math.acos(Math.max(0, 1 - crouch / 0.86));
    this.legs.forEach((l, i) => {
      const s = i ? -1 : 1;
      const side = i ? 1 : -1;
      if (legs === 'sit') {
        l.hip.rotation.set(-1.15, 0, side * 0.85);
        l.knee.rotation.x = 1.25;
      } else if (legs === 'hang') {
        go(l.hip.rotation, 'x', -0.15 - (i ? 0.45 : 0) + speed * 0.5);
        go(l.knee.rotation, 'x', 0.55 + (i ? 0.5 : 0) + Math.sin(this.t * 5 + i) * 0.06);
        l.hip.rotation.z = side * 0.06;
      } else {
        const spread = action === 'none' ? 0.06 : 0.26;
        l.hip.rotation.x = -bend - run * 0.85 * s - (1 - speed) * spread * s;
        l.knee.rotation.x = bend * 2 + Math.max(0, Math.cos(this.phase) * s) * 1.25 * speed;
        l.hip.rotation.z = side * (action === 'none' ? 0.05 : 0.12);
      }
    });
    if (this.cape) {
      const p = this.cape.geometry.attributes.position as THREE.BufferAttribute;
      const blow = action === 'fly' ? 0.6 : 0;
      for (let i = 0; i < p.count; i++) {
        const down = -p.getY(i);
        const across = ((i % 29) / 28) * 2 - 1;
        const wide = (this.look.bulk ?? 1) * (0.2 + down * 0.13);
        // deep folds that open toward the hem, wrapped around the shoulders
        p.setX(i, across * wide);
        p.setZ(i, 0.09 * across * across * (1 - down * 0.5) - (this.look.helmet ? 0.2 : 0.1) - down * (0.06 + speed * 0.5 + blow)
          + Math.sin(across * 15) * 0.032 * (0.35 + down) + Math.sin(this.t * 3 + down * 4 + across * 3) * 0.04 * down);
      }
      p.needsUpdate = true;
      this.cape.geometry.computeVertexNormals();
    }
  }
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

