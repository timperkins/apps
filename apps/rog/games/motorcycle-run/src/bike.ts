// The motorcycle and its rider, all built from code.
import * as THREE from 'three';
import { bar, loft, mat, mesh, pipe, plate, type V3 } from './shapes';

export type Body = 'dirt' | 'street' | 'chopper';
export interface BikeDef {
  id: string; name: string; cost: number; body: Body;
  paint: string; trim: string; suit: string; glow?: string; chrome?: boolean;
  speed: number; push: number; spin: number;
}
export const BIKES: BikeDef[] = [
  { id: 'red', name: 'Red Rocket', cost: 0, body: 'dirt', paint: '#d3170f', trim: '#f4f2ec', suit: '#23262e', speed: 22, push: 27, spin: 1 },
  { id: 'blue', name: 'Blue Jay', cost: 60, body: 'dirt', paint: '#0b4fc4', trim: '#f7d417', suit: '#12306b', speed: 22, push: 29, spin: 1.05 },
  { id: 'croc', name: 'Swamp Croc', cost: 140, body: 'dirt', paint: '#3f8f12', trim: '#15170f', suit: '#2f3d1c', speed: 22.5, push: 30, spin: 1.05 },
  { id: 'police', name: 'Night Patrol', cost: 240, body: 'street', paint: '#eef1f5', trim: '#12254f', suit: '#0f1830', glow: '#2f6bff', speed: 23, push: 29, spin: 1 },
  { id: 'chop', name: 'Big Chopper', cost: 380, body: 'chopper', paint: '#17110f', trim: '#e2601b', suit: '#3a2417', chrome: true, speed: 23, push: 27, spin: 0.95 },
  { id: 'wasp', name: 'Wasp', cost: 540, body: 'street', paint: '#f2b705', trim: '#101010', suit: '#191919', speed: 23.5, push: 31, spin: 1.1 },
  { id: 'shark', name: 'Shark Bike', cost: 720, body: 'street', paint: '#5f7584', trim: '#e9eef0', suit: '#31424e', speed: 23.5, push: 32, spin: 1.15 },
  { id: 'neon', name: 'Neon Ninja', cost: 950, body: 'street', paint: '#0c0d14', trim: '#1a1c28', suit: '#0d0e14', glow: '#19f0c8', speed: 24, push: 33, spin: 1.2 },
  { id: 'lava', name: 'Lava Chopper', cost: 1200, body: 'chopper', paint: '#1a0d0a', trim: '#8f1a08', suit: '#241210', glow: '#ff5a12', speed: 24, push: 33, spin: 1.1 },
  { id: 'gold', name: 'Solid Gold', cost: 1600, body: 'dirt', paint: '#e0a526', trim: '#e0a526', suit: '#efe9da', chrome: true, speed: 24.5, push: 35, spin: 1.25 },
];

const WHEEL = 0.42;
const BASE = 0.85;

export class Bike {
  readonly group = new THREE.Group();
  readonly machine = new THREE.Group();
  readonly rider = new THREE.Group();
  private front = new THREE.Group();
  private back = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private limbs: { a: THREE.Mesh; b: THREE.Mesh; la: number; lb: number }[] = [];
  private grip: V3;
  private peg: V3;
  private hip: V3;
  private reach: V3;
  private lean = 0;
  private squat = 0;
  /** 0 to 1: flying like a superhero, feet off the bike */
  private hero = 0;

  constructor(def: BikeDef) {
    const chop = def.body === 'chopper';
    const street = def.body === 'street';
    const paint = mat(def.paint, null, { roughness: def.chrome && def.id === 'gold' ? 0.22 : 0.32, metalness: def.id === 'gold' ? 1 : 0.15, clearcoat: 1, clearcoatRoughness: 0.12 });
    const trim = mat(def.trim, null, { roughness: 0.38, metalness: def.id === 'gold' ? 1 : 0, clearcoat: 0.7, clearcoatRoughness: 0.2 });
    const rubber = mat('#17171a', 'leather', { roughness: 1 }, 2);
    const steel = mat('#8d929a', 'metal', { metalness: 0.95, roughness: 0.55 });
    const dark = mat('#26282d', 'metal', { metalness: 0.8, roughness: 0.8 });
    const chrome = mat('#dfe3e8', null, { metalness: 1, roughness: 0.12 });
    const seatMat = mat('#1b1b1e', 'leather', { roughness: 0.9 });
    const put = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = this.machine) => { const o = mesh(g, m); to.add(o); return o; };
    const pair = (g: (s: number) => THREE.BufferGeometry, m: THREE.Material) => { put(g(1), m); put(g(-1), m); };

    // wheels: tire with knobs, rim, spokes, hub, brake disc
    for (const [w, x] of [[this.front, BASE], [this.back, -BASE]] as const) {
      const fat = w === this.back ? 0.115 : 0.095;
      w.position.set(x, WHEEL, 0);
      put(new THREE.TorusGeometry(WHEEL - fat, fat, 14, 40), rubber, w);
      if (!street) {
        const knobs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.045, 0.04, 0.06), rubber, 96);
        const m = new THREE.Object3D();
        for (let i = 0; i < 96; i++) {
          const t = (Math.floor(i / 3) / 32) * Math.PI * 2 + (i % 3 === 1 ? 0.1 : 0);
          const z = ((i % 3) - 1) * 0.075;
          const r = WHEEL - (i % 3 === 1 ? 0.002 : 0.026);
          m.position.set(Math.cos(t) * r, Math.sin(t) * r, z);
          m.rotation.set(0, 0, t);
          m.updateMatrix();
          knobs.setMatrixAt(i, m.matrix);
        }
        knobs.castShadow = true;
        w.add(knobs);
      }
      put(new THREE.TorusGeometry(WHEEL - fat * 1.9, 0.022, 8, 40), chop || def.chrome ? chrome : dark, w);
      put(new THREE.CylinderGeometry(0.05, 0.05, 0.17, 14).rotateX(Math.PI / 2), steel, w);
      const n = street ? 5 : 28;
      const spokes = new THREE.InstancedMesh(new THREE.CylinderGeometry(street ? 0.022 : 0.0045, street ? 0.03 : 0.0045, WHEEL - fat * 1.9, 6), street ? dark : chrome, n);
      const o = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const r = (WHEEL - fat * 1.9) / 2;
        o.position.set(Math.cos(t) * r, Math.sin(t) * r, street ? 0 : (i % 2 ? 0.03 : -0.03));
        o.rotation.set(0, 0, t - Math.PI / 2 + (street ? 0 : i % 4 < 2 ? 0.12 : -0.12));
        o.updateMatrix();
        spokes.setMatrixAt(i, o.matrix);
      }
      w.add(spokes);
      const disc = put(new THREE.RingGeometry(0.075, 0.15, 28, 1), mat('#b6bbc2', null, { metalness: 1, roughness: 0.3, side: THREE.DoubleSide }), w);
      disc.position.z = 0.085;
      if (def.glow) {
        const g = put(new THREE.TorusGeometry(WHEEL - fat * 2.2, 0.012, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.glow).multiplyScalar(2.6) }), w);
        g.castShadow = false;
      }
      this.machine.add(w);
    }

    // fork, swingarm, shock
    const headX = chop ? 0.38 : 0.5;
    const headY = chop ? 1.13 : 1.1;
    pair((s) => bar([BASE, WHEEL, 0.13 * s], [(BASE + headX) / 2, (WHEEL + headY) / 2, 0.13 * s], 0.036), chop || street ? chrome : mat('#caa24a', null, { metalness: 0.9, roughness: 0.3 }));
    pair((s) => bar([(BASE + headX) / 2, (WHEEL + headY) / 2, 0.13 * s], [headX, headY, 0.13 * s], 0.045), dark);
    put(bar([headX + 0.02, headY - 0.02, -0.17], [headX + 0.02, headY - 0.02, 0.17], 0.04), steel);
    pair((s) => bar([-BASE, WHEEL, 0.15 * s], [-0.18, 0.5, 0.12 * s], 0.035, 0.05), steel);
    put(bar([-0.42, 0.52, 0], [-0.22, 0.92, 0], 0.045), mat(def.trim, null, { roughness: 0.4 }));
    for (let i = 0; i < 7; i++) put(new THREE.TorusGeometry(0.06, 0.011, 6, 16).rotateX(Math.PI / 2).rotateZ(-0.46), chrome).position.set(-0.4 + i * 0.024, 0.57 + i * 0.05, 0);

    // frame
    pair((s) => pipe([[headX, headY - 0.05, 0.03 * s], [0.12, 0.98, 0.11 * s], [-0.2, 0.86, 0.13 * s], [-0.24, 0.5, 0.12 * s], [0.05, 0.3, 0.11 * s], [0.3, 0.42, 0.1 * s], [headX - 0.03, headY - 0.15, 0.03 * s]], 0.024, 50), def.chrome ? chrome : dark);

    // engine: case, cylinder with fins, clutch cover, chain, pipe
    put(loft([[-0.24, 0.5, 0.08, 0.1, 3], [-0.14, 0.48, 0.15, 0.14, 3], [0.1, 0.46, 0.15, 0.14, 3], [0.26, 0.47, 0.08, 0.1, 3]]), dark);
    pair((s) => new THREE.CylinderGeometry(0.115, 0.125, 0.05, 26).rotateX(Math.PI / 2).translate(-0.05, 0.47, 0.155 * s), steel);
    const tilt = chop ? -0.38 : -0.16;
    for (const t of chop ? [tilt, 0.38] : [tilt]) for (let i = 0; i < 8; i++) {
      const f = put(new THREE.BoxGeometry(0.23, 0.014, 0.24), i % 2 ? steel : dark);
      const d = 0.13 + i * 0.03;
      f.position.set(0.04 - Math.sin(t) * d, 0.48 + Math.cos(t) * d, 0);
      f.rotation.z = t;
    }
    for (const y of [0.075, -0.075]) put(bar([-BASE, WHEEL + y, -0.15], [-0.16, 0.5 + y * 0.7, -0.15], 0.012), dark);
    put(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20).rotateX(Math.PI / 2), steel, this.back).position.z = -0.12;
    put(pipe(chop
      ? [[0.12, 0.72, 0.13], [0.3, 0.6, 0.18], [0.2, 0.36, 0.21], [-0.3, 0.34, 0.22], [-1.1, 0.4, 0.22]]
      : [[0.14, 0.76, 0.05], [0.36, 0.72, 0.09], [0.32, 0.42, 0.13], [0.02, 0.33, 0.16], [-0.26, 0.6, 0.18], [-0.45, 0.76, 0.18]], 0.035, 50), chrome);
    if (!chop) {
      put(bar([-0.42, 0.75, 0.185], [-0.98, 0.95, 0.19], 0.06, 0.068, 18), mat('#b9bdc4', 'metal', { metalness: 0.9, roughness: 0.5 }));
      put(bar([-0.98, 0.95, 0.19], [-1.02, 0.965, 0.19], 0.045, 0.03), dark);
    }

    // tank, seat, plastics
    if (chop) {
      put(loft([[-0.12, 0.98, 0.04, 0.07], [0, 1.02, 0.1, 0.14], [0.2, 1.08, 0.12, 0.16], [0.36, 1.14, 0.06, 0.08]]), paint);
      put(loft([[-0.72, 1.02, 0.12, 0.13], [-0.6, 0.86, 0.07, 0.17], [-0.35, 0.83, 0.05, 0.16], [-0.1, 0.93, 0.05, 0.09]]), seatMat);
      put(new THREE.TorusGeometry(WHEEL + 0.06, 0.1, 10, 30, 2.1).scale(1, 1, 1.3), paint).position.set(-BASE, WHEEL, 0);
      this.machine.children[this.machine.children.length - 1].rotation.z = 0.5;
      put(pipe([[-0.62, 0.9, 0.12], [-0.82, 1.3, 0.1], [-0.84, 1.36, 0], [-0.82, 1.3, -0.1], [-0.62, 0.9, -0.12]], 0.014), chrome);
      pair((s) => plate([[-0.02, 1.02], [0.1, 1.08], [0.06, 1.03], [0.2, 1.12], [0.17, 1.05], [0.32, 1.13], [0.24, 1], [0.05, 0.97]], 0.004, 0.003, false).translate(0, 0, 0.152 * s), trim);
    } else {
      put(loft([[-0.16, 0.99, 0.06, 0.09], [0, 1.02, 0.11, 0.13], [0.2, 1.06, 0.13, 0.17], [0.36, 1.07, 0.11, 0.14], [0.46, 1.05, 0.05, 0.06]]), paint);
      put(loft([[-0.86, 1.07, 0.03, 0.08], [-0.6, 1.02, 0.045, 0.12], [-0.3, 1, 0.05, 0.12], [-0.02, 1.07, 0.05, 0.1], [0.12, 1.13, 0.03, 0.07]]), seatMat);
      if (street) {
        // fairing and pointed tail
        put(loft([[0.12, 0.8, 0.22, 0.17, 2.6], [0.3, 0.86, 0.3, 0.2, 2.6], [0.52, 0.99, 0.23, 0.19, 2.4], [0.72, 1.03, 0.11, 0.12], [0.82, 1.0, 0.03, 0.04]]), paint);
        put(loft([[-0.2, 0.36, 0.05, 0.1, 3], [0.05, 0.38, 0.1, 0.16, 3], [0.35, 0.46, 0.13, 0.15, 3], [0.46, 0.55, 0.08, 0.1]]), trim);
        put(loft([[-1.08, 1.17, 0.02, 0.03], [-0.85, 1.1, 0.055, 0.09], [-0.55, 1.0, 0.08, 0.12], [-0.3, 0.94, 0.07, 0.12]]), paint);
        put(loft([[0.34, 1.24, 0.05, 0.11], [0.5, 1.22, 0.1, 0.14], [0.68, 1.1, 0.06, 0.1], [0.74, 1.05, 0.01, 0.03]]), mat('#0e1520', null, { roughness: 0.05, transparent: true, opacity: 0.62, clearcoat: 1 }));
        put(loft([[0.62, 0.62, 0.02, 0.05], [0.84, 0.89, 0.02, 0.1], [1.08, 0.82, 0.02, 0.08], [1.2, 0.72, 0.01, 0.04]]), paint);
      } else {
        pair((s) => plate([[-0.02, 1.02], [0.24, 1.12], [0.5, 1.05], [0.55, 0.9], [0.36, 0.66], [0.22, 0.7], [0.14, 0.9]], 0.025, 0.018).translate(0, 0, 0.17 * s), paint);
        pair((s) => plate([[0.16, 1.02], [0.44, 1.0], [0.4, 0.84], [0.32, 0.76]], 0.01, 0.006).translate(0, 0, 0.19 * s), trim);
        pair((s) => plate([[-0.7, 1.0], [-0.24, 0.94], [-0.2, 0.74], [-0.42, 0.7]], 0.02, 0.014).translate(0, 0, 0.13 * s), trim);
        put(loft([[-1.28, 1.2, 0.012, 0.07, 3], [-1.02, 1.13, 0.02, 0.1, 3], [-0.72, 1.02, 0.03, 0.11, 3], [-0.5, 0.95, 0.03, 0.1, 3]]), paint);
        put(loft([[0.42, 0.9, 0.012, 0.06, 3], [0.66, 0.98, 0.018, 0.09, 3], [0.98, 0.97, 0.016, 0.09, 3], [1.3, 0.86, 0.01, 0.05, 3]]), paint);
        put(plate([[0.55, 0.98], [0.51, 1.25], [0.58, 1.25], [0.65, 1.0]], 0.2, 0.02), trim);
      }
    }
    // handlebar, light, pegs
    const g = this.grip = chop ? [0.16, 1.46, 0.36] : street ? [0.36, 1.2, 0.29] : [0.36, 1.31, 0.36];
    put(pipe([[g[0], g[1], -g[2]], [g[0] + 0.04, g[1] + 0.01, -0.2], [headX, headY + 0.06, -0.07], [headX, headY + 0.06, 0.07], [g[0] + 0.04, g[1] + 0.01, 0.2], [g[0], g[1], g[2]]], 0.016, 40), chrome);
    pair((s) => bar([g[0], g[1], (g[2] - 0.05) * s], [g[0] - 0.005, g[1], (g[2] + 0.08) * s], 0.024), rubber);
    const lamp = put(new THREE.SphereGeometry(chop ? 0.1 : 0.06, 18, 12).scale(0.6, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3d6').multiplyScalar(2.2) }));
    lamp.position.set(chop ? 0.52 : street ? 0.77 : 0.66, chop ? 1.12 : street ? 1.0 : 1.12, 0);
    lamp.castShadow = false;
    const tail = put(new THREE.BoxGeometry(0.03, 0.04, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1508').multiplyScalar(2) }));
    tail.position.set(chop ? -1.3 : street ? -1.05 : -1.16, chop ? 0.78 : street ? 1.15 : 1.14, 0);
    this.peg = [chop ? 0.2 : -0.2, chop ? 0.5 : 0.46, 0.24];
    pair((s) => bar([this.peg[0], this.peg[1], 0.12 * s], [this.peg[0], this.peg[1], 0.32 * s], 0.018), steel);
    if (def.glow) pair((s) => pipe([[0.5, 0.92, 0.215 * s], [0.25, 0.76, 0.225 * s], [-0.1, 0.72, 0.19 * s], [-0.55, 0.96, 0.15 * s]], 0.011), new THREE.MeshBasicMaterial({ color: new THREE.Color(def.glow).multiplyScalar(2.6) }));

    // rider
    this.hip = chop ? [-0.42, 1.0, 0.09] : [-0.36, 1.17, 0.09];
    this.reach = chop ? [-0.38, 1.56, 0.2] : street ? [0.0, 1.5, 0.2] : [-0.06, 1.62, 0.2];
    const suit = mat(def.suit, 'cloth', { roughness: 0.95 }, 2);
    const guard = mat(def.paint, null, { roughness: 0.4, clearcoat: 0.6, metalness: def.id === 'gold' ? 0.9 : 0 });
    const glove = mat('#1a1a1c', 'leather', { roughness: 0.9 });
    const tl = 0.5;
    put(loft([[-0.09, 0, 0.1, 0.15, 2.4], [0.02, 0.0, 0.12, 0.165, 2.4], [0.2, 0.015, 0.125, 0.16, 2.4], [0.38, 0.02, 0.135, 0.205, 2.5], [0.49, 0.01, 0.09, 0.17], [0.56, 0, 0.055, 0.06]]), suit, this.torso);
    put(loft([[0.2, 0.05, 0.115, 0.14, 2.8], [0.33, 0.06, 0.12, 0.17, 2.8], [0.46, 0.045, 0.08, 0.13, 2.8]]), guard, this.torso);
    put(loft([[0.06, -0.04, 0.09, 0.09, 3], [0.25, -0.055, 0.105, 0.13, 3], [0.44, -0.045, 0.09, 0.12, 3]]), trim, this.torso);
    this.torso.userData.len = tl;
    // helmet
    put(new THREE.SphereGeometry(0.155, 28, 20).scale(1.1, 1.06, 0.95), paint, this.head).position.y = 0.05;
    put(loft([[0.0, -0.05, 0.1, 0.13, 2.4], [0.12, -0.065, 0.055, 0.1, 2.6], [0.215, -0.06, 0.04, 0.05, 2.6]]), paint, this.head);
    put(new THREE.SphereGeometry(0.15, 24, 14, -0.95, 1.9, 1.08, 0.72).rotateY(Math.PI).scale(1.14, 1.05, 0.98), mat('#0b0f18', null, { roughness: 0.04, metalness: 0.6, clearcoat: 1, side: THREE.DoubleSide }), this.head).position.set(0.012, 0.055, 0);
    if (def.body === 'dirt') put(loft([[0.04, 0.2, 0.012, 0.12, 3], [0.2, 0.195, 0.01, 0.12, 3], [0.31, 0.165, 0.008, 0.09, 3]]), trim, this.head);
    put(new THREE.TorusGeometry(0.158, 0.012, 6, 36, Math.PI).rotateY(0).scale(1.08, 1.1, 1), trim, this.head).position.y = 0.05;
    this.rider.add(this.torso, this.head);
    const limb = (la: number, lb: number, ra: number, rb: number, rc: number, pad: boolean, end: 'hand' | 'boot') => {
      const a = mesh(new THREE.CylinderGeometry(rb, ra, la, 14, 3).translate(0, la / 2, 0), suit);
      a.add(mesh(new THREE.SphereGeometry(rb * 1.03, 14, 10), suit, [0, la, 0]));
      a.add(mesh(new THREE.SphereGeometry(ra * 1.02, 14, 10), suit));
      const b = mesh(new THREE.CylinderGeometry(rc, rb, lb, 14, 3).translate(0, lb / 2, 0), suit);
      if (pad) b.add(mesh(new THREE.SphereGeometry(rb * 1.25, 14, 10).scale(1, 1.15, 1), guard, [0, 0.01, 0]));
      if (end === 'hand') b.add(mesh(new THREE.SphereGeometry(0.05, 12, 10).scale(1, 1.2, 1.1), glove, [0, lb, 0]));
      else {
        b.add(mesh(new THREE.CylinderGeometry(rc * 1.25, rb * 1.12, lb * 0.66, 14).translate(0, lb * 0.68, 0), trim));
        const foot = mesh(loft([[-0.09, 0.02, 0.05, 0.045], [0, 0.03, 0.06, 0.05], [0.12, 0.0, 0.035, 0.05], [0.2, -0.01, 0.02, 0.035]]), glove);
        foot.name = 'foot';
        b.add(foot);
        foot.position.y = lb;
      }
      this.rider.add(a, b);
      this.limbs.push({ a, b, la, lb });
    };
    for (let i = 0; i < 2; i++) limb(0.3, 0.29, 0.062, 0.05, 0.038, true, 'hand');
    for (let i = 0; i < 2; i++) limb(0.44, 0.44, 0.088, 0.066, 0.046, true, 'boot');
    this.group.add(this.machine, this.rider);
    this.pose(0, 0, 1);
  }

  /** lean -1 (back) to 1 (forward); squat 0 to 1 after a hard landing. */
  pose(lean: number, squat: number, dt: number, hero = false) {
    const k = Math.min(1, dt * 9);
    this.lean += (lean - this.lean) * k;
    this.squat += (squat - this.squat) * Math.min(1, dt * 16);
    const up = Math.max(0, Math.abs(this.lean)) * 0.12 - this.squat * 0.1;
    this.hero += ((hero ? 1 : 0) - this.hero) * Math.min(1, dt * 7);
    const f = this.hero;
    const h: V3 = [this.hip[0] + this.lean * 0.14 - f * 0.34, this.hip[1] + up + f * 0.52, this.hip[2]];
    const s: V3 = [this.reach[0] + this.lean * 0.13 + f * 0.1, this.reach[1] + f * 0.12 + up * 1.1 - this.squat * 0.07, this.reach[2]];
    this.torso.position.set(h[0], h[1], 0);
    const a = Math.atan2(s[1] - h[1], s[0] - h[0]);
    this.torso.rotation.z = a;
    const neck = 0.56;
    this.head.position.set(h[0] + Math.cos(a) * neck + 0.03, h[1] + Math.sin(a) * neck + 0.12, 0);
    this.head.rotation.z = -0.05 + this.lean * 0.12;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? -1 : 1;
      const from = i < 2 ? [s[0], s[1], s[2] * side] : [h[0], h[1], h[2] * side];
      const e = i < 2 ? this.grip : this.peg;
      const to = [e[0], e[1] + (i < 2 ? 0 : 0.08), e[2] * side];
      if (i > 1) { to[0] += (h[0] - 0.86 - to[0]) * f; to[1] += (h[1] + 0.1 - to[1]) * f; to[2] += (0.16 * side - to[2]) * f; }
      this.bend(this.limbs[i], new THREE.Vector3(...from), new THREE.Vector3(...to), i < 2 ? new THREE.Vector3(-0.35, -0.6, side * 0.9) : new THREE.Vector3(1, 0.45, side * 0.28));
    }
  }
  /** Arms and legs fly about after a crash. */
  flail(t: number) {
    const s = new THREE.Vector3(...this.reach);
    const h = new THREE.Vector3(...this.hip);
    this.limbs.forEach((l, i) => {
      const side = i % 2 ? -1 : 1;
      const from = (i < 2 ? s : h).clone();
      from.z *= side;
      const a = t * 11 + i * 1.9;
      const far = i < 2 ? 0.5 : 0.75;
      const to = from.clone().add(new THREE.Vector3(Math.cos(a) * far * 0.8, (i < 2 ? 0.2 : -0.3) + Math.sin(a) * far * 0.6, side * far * 0.5));
      this.bend(l, from, to, new THREE.Vector3(i < 2 ? -0.4 : 1, 0.3, side * 0.5));
    });
  }
  private bend(l: { a: THREE.Mesh; b: THREE.Mesh; la: number; lb: number }, from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3) {
    const d = to.clone().sub(from);
    const len = Math.min(d.length(), l.la + l.lb - 0.005);
    d.normalize();
    const along = (l.la * l.la - l.lb * l.lb + len * len) / (2 * len);
    const h = Math.sqrt(Math.max(0, l.la * l.la - along * along));
    out.addScaledVector(d, -out.dot(d)).normalize();
    const mid = from.clone().addScaledVector(d, along).addScaledVector(out, h);
    const up = new THREE.Vector3(0, 1, 0);
    l.a.position.copy(from);
    l.a.quaternion.setFromUnitVectors(up, mid.clone().sub(from).normalize());
    l.b.position.copy(mid);
    l.b.quaternion.setFromUnitVectors(up, to.clone().sub(mid).normalize());
    const foot = l.b.getObjectByName('foot');
    if (foot) foot.quaternion.copy(l.b.quaternion).invert();
  }
  /** Rolls the wheels by a distance in meters. */
  roll(d: number, dBack = d) {
    this.front.rotation.z -= d / WHEEL;
    this.back.rotation.z -= dBack / WHEEL;
  }
}
