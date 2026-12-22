import * as THREE from 'three';
import { glow, glowTexture } from './fx';

type C = THREE.ColorRepresentation;

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** Shared materials: rough cloth and skin by default, metal when asked. */
export function mat(color: C, metal = 0, rough = 0.82, flat = false): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHexString()}|${metal}|${rough}|${flat}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, flatShading: flat })));
  return m;
}
const lit = new Map<string, THREE.MeshBasicMaterial>();
export function neon(color: C): THREE.MeshBasicMaterial {
  const key = new THREE.Color(color).getHexString();
  let m = lit.get(key);
  if (!m) lit.set(key, (m = new THREE.MeshBasicMaterial({ color })));
  return m;
}

export function add(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = shadow;
  parent.add(mesh);
  return mesh;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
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
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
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
    const main = robot ? mat(L.main, 0.55, 0.45) : mat(L.main);
    const dark = robot ? mat(L.dark, 0.6, 0.5) : mat(L.dark);
    const trim = robot || L.armor ? mat(L.trim, 0.6, 0.38) : mat(L.trim);
    const skin = robot ? mat(L.main, 0.55, 0.45) : mat(L.skin ?? '#c98f68', 0, 0.65);
    const limb = robot ? 0.82 : 1;

    this.root.add(this.body);
    this.body.add(this.hips);
    this.hips.position.y = 0.93;
    this.hips.add(this.upper);

    // pelvis and legs
    const pelvis = add(this.hips, caps(0.13 * k, 0.1), dark, 0, 0, 0);
    pelvis.rotation.z = Math.PI / 2;
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(0.105 * k * s, -0.03, 0);
      add(hip, caps(0.085 * k * limb, 0.27), dark, 0, -0.21, 0);
      const knee = new THREE.Group();
      knee.position.y = -0.43;
      add(knee, caps(0.068 * k * limb, 0.26), robot || L.armor ? trim : mat('#4a3526'), 0, -0.2, 0);
      add(knee, box(0.12 * k, 0.08, 0.25), robot ? dark : mat('#35261c'), 0, -0.42, 0.05);
      hip.add(knee);
      this.hips.add(hip);
      this.legs.push({ hip, knee });
    }

    // torso
    if (robot) {
      add(this.upper, cyl(0.1 * k, 0.13 * k, 0.2), dark, 0, 0.14, 0);
      add(this.upper, new THREE.CylinderGeometry(0.27 * k, 0.17 * k, 0.36, 8), main, 0, 0.38, 0).scale.z = 0.72;
      add(this.upper, box(0.16 * k, 0.05, 0.02), neon(L.eye), 0, 0.42, 0.2 * k, false);
    } else {
      const torso = add(this.upper, new THREE.CylinderGeometry(0.215 * k, 0.16 * k, 0.5, 16), main, 0, 0.28, 0);
      torso.scale.z = 0.68;
      add(this.upper, ball(0.2 * k), main, 0, 0.5, 0).scale.set(1.08, 0.5, 0.7);
      // tunic skirt and belt
      const skirt = add(this.upper, new THREE.CylinderGeometry(0.165 * k, 0.235 * k, 0.32, 16, 1, true), main, 0, -0.08, 0);
      skirt.scale.z = 0.85;
      (skirt.material as THREE.Material).side = THREE.DoubleSide;
      const belt = add(this.upper, cyl(0.172 * k, 0.172 * k, 0.075, 16), mat('#3a281b'), 0, 0.07, 0);
      belt.scale.z = 0.76;
      add(this.upper, box(0.07, 0.07, 0.03), mat('#b08a45', 0.8, 0.35), 0, 0.07, 0.13 * k);
      if (!L.armor) {
        // crossed front of the tunic
        for (const s of [-1, 1]) {
          const f = add(this.upper, box(0.06, 0.42, 0.02), trim, 0.055 * s, 0.33, 0.128 * k);
          f.rotation.z = 0.32 * s;
          f.rotation.x = -0.12;
        }
      }
    }
    if (L.armor) {
      const plate = add(this.upper, new THREE.CylinderGeometry(0.245 * k, 0.19 * k, 0.3, 10), trim, 0, 0.42, 0);
      plate.scale.z = 0.76;
      add(this.upper, box(0.035, 0.18, 0.02), neon(L.eye), 0, 0.43, 0.185 * k, false);
    }

    // head
    this.head.position.y = 0.66;
    this.head.scale.setScalar(L.headScale ?? 1);
    this.upper.add(this.head);
    add(this.upper, cyl(0.055, 0.065, 0.14), robot ? dark : skin, 0, 0.61, 0);
    if (robot) {
      add(this.head, new THREE.CylinderGeometry(0.1, 0.13, 0.24, 8), main, 0, 0.12, 0);
      add(this.head, ball(0.1), main, 0, 0.24, 0).scale.y = 0.55;
      add(this.head, box(0.17, 0.04, 0.05), neon(L.eye), 0, 0.14, 0.095, false);
    } else if (L.hood) {
      add(this.head, ball(0.125), mat('#0c0a10'), 0, 0.13, 0.02).scale.set(0.9, 1.12, 0.9);
      const h = add(this.head, new THREE.SphereGeometry(0.175, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.72), mat(L.hood), 0, 0.14, -0.035);
      h.rotation.x = -0.5;
      h.scale.set(0.95, 1.12, 1.05);
      (h.material as THREE.Material).side = THREE.DoubleSide;
      for (const s of [-1, 1]) add(this.head, ball(0.018), neon(L.eye), 0.045 * s, 0.15, 0.135, false).scale.x = 1.7;
    } else {
      add(this.head, ball(0.125), skin, 0, 0.13, 0).scale.set(0.88, 1.12, 0.96);
      add(this.head, ball(0.028), skin, 0, 0.115, 0.122).scale.set(0.7, 1, 0.8);
      for (const s of [-1, 1]) {
        add(this.head, ball(0.017), mat('#f4efe8', 0, 0.3), 0.044 * s, 0.145, 0.106, false).scale.x = 1.35;
        add(this.head, ball(0.0105), mat(L.eye, 0, 0.2), 0.044 * s, 0.145, 0.119, false);
        const brow = add(this.head, box(0.045, 0.011, 0.015), mat(L.hair ?? '#2b1b12'), 0.045 * s, 0.178, 0.112, false);
        brow.rotation.z = -0.14 * s;
        add(this.head, ball(0.026), skin, 0.112 * s, 0.13, 0).scale.x = 0.5;
      }
      add(this.head, box(0.045, 0.008, 0.01), mat('#7d4638'), 0, 0.062, 0.114, false);
      if (L.hair) {
        const hm = mat(L.hair, 0, 0.7);
        const h = add(this.head, new THREE.SphereGeometry(0.137, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hm, 0, 0.158, -0.018);
        h.rotation.x = -0.32;
        h.scale.set(0.94, 1.02, 1);
        for (let i = 0; i < 7; i++) {
          const a = -1 + i * 0.33;
          const tuft = add(this.head, new THREE.ConeGeometry(0.035, 0.1, 6), hm, Math.sin(a) * 0.09, 0.235 - Math.abs(a) * 0.028, 0.075);
          tuft.rotation.set(1.5, 0, -a * 0.7);
        }
      }
    }
    if (L.horns) {
      for (let i = 0; i < L.horns; i++) {
        const s = i % 2 ? 1 : -1;
        const h = add(this.head, new THREE.ConeGeometry(0.03, 0.24, 8), mat('#cfc4ae', 0.1, 0.5), (0.08 + 0.02 * (i >> 1)) * s, 0.29 - 0.07 * (i >> 1), 0);
        h.rotation.z = -0.5 * s - 0.35 * (i >> 1) * s;
      }
    }
    if (L.crown) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const p = add(this.head, new THREE.ConeGeometry(0.025, 0.15, 5), mat(L.crown, 0.8, 0.25), Math.sin(a) * 0.125, 0.29, Math.cos(a) * 0.125);
        p.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
      }
    }
    if (L.spikes) {
      for (const [x, y, z, r] of [[-0.3, 0.62, 0, 0.5], [0.3, 0.62, 0, -0.5], [0, 0.55, -0.2, 0], [0, 0.32, -0.2, 0], [-0.15, 0.48, -0.18, 0.3], [0.15, 0.48, -0.18, -0.3]] as const) {
        const p = add(this.upper, new THREE.ConeGeometry(0.06, 0.32, 5), mat(L.spikes, 0.2, 0.35, true), x * k, y, z * k);
        p.rotation.z = r;
        if (z) p.rotation.x = -1.1;
      }
    }

    // arms
    for (const s of [-1, 1]) {
      // the model faces +z, so its right hand is at -x
      const right = s === -1;
      const arm = right ? this.armR : this.armL;
      const fore = right ? this.foreR : this.foreL;
      const hand = right ? this.handR : this.handL;
      arm.position.set(0.255 * k * s, 0.5, 0);
      add(arm, caps(0.062 * k * limb, 0.2), robot ? dark : main, 0, -0.14, 0);
      if (robot || L.armor) add(arm, ball(0.105 * k), trim, 0.01 * s, 0.01, 0).scale.set(1, 0.85, 1);
      fore.position.y = -0.3;
      add(fore, caps(0.05 * k * limb, 0.18), robot ? main : L.armor ? trim : mat('#5b4330'), 0, -0.13, 0);
      hand.position.y = -0.29;
      add(hand, ball(0.052 * k), robot ? dark : L.armor ? dark : skin, 0, 0, 0);
      fore.add(hand);
      arm.add(fore);
      this.upper.add(arm);
    }

    if (L.cape) {
      const g = new THREE.PlaneGeometry(0.62 * k, 1.15, 6, 8);
      g.translate(0, -0.57, 0);
      const m = new THREE.MeshStandardMaterial({ color: L.cape, roughness: 0.95, side: THREE.DoubleSide });
      this.cape = add(this.upper, g, m, 0, 0.56, -0.15 * k);
    }

    this.root.scale.setScalar(L.scale);
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) this.flash.push(m);
    });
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
        p.setZ(i, -down * (0.1 + speed * 0.5) + Math.sin(this.t * 4 + down * 5 + p.getX(i) * 3) * 0.05 * down);
      }
      p.needsUpdate = true;
    }
  }
}

export const LOOKS = {
  boy: { kind: 'human', scale: 0.72, main: '#c9b48e', dark: '#6b5238', trim: '#a98f66', skin: '#d8a27c', hair: '#4a2c1a', eye: '#2d5f8a', headScale: 1.24 },
  hero: { kind: 'human', scale: 0.96, main: '#33507a', dark: '#2a2d3a', trim: '#8f98a8', skin: '#d8a27c', hair: '#4a2c1a', eye: '#2d5f8a', headScale: 1.1, armor: true },
  master: { kind: 'human', scale: 0.95, main: '#7a3b2c', dark: '#4a2a22', trim: '#c98d43', skin: '#a8714e', hair: '#d9d4cc', eye: '#3a2a1c', headScale: 1.08 },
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
  const main = mat(['#8d6a4a', '#5f6b75', '#4a3c55'][kind], 0.5, 0.5);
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
  const main = mat('#565262', 0.5, 0.55);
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

/** Rocky or cloudy planet with a rim of air. */
export function makePlanet(r: number, a: C, b: C, air: C, ring?: C): THREE.Group {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = `#${new THREE.Color(a).getHexString()}`;
  x.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 240; i++) {
    const y = Math.random() * 256;
    const mix = new THREE.Color(a).lerp(new THREE.Color(b), Math.random());
    x.fillStyle = `#${mix.getHexString()}`;
    x.globalAlpha = 0.45;
    const w = 20 + Math.random() * 110;
    const px = Math.random() * 512;
    const h = 2 + Math.random() * 13;
    for (const o of [0, -512]) {
      x.beginPath();
      x.ellipse(px + o, y, w, h, Math.random() * 0.2 - 0.1, 0, 7);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }));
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
