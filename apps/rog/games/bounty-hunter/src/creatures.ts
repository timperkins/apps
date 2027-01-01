// Everyone who isn't a person or a robot: the riders' beasts, the crime lord and little Pip.
import * as THREE from 'three';
import { glow } from './fx';
import { add, ball, box, cyl, joinMeshes, mat, neon, Rig, type Action, type Look } from './models';
import { loft, type Ring } from './shapes';

type C = THREE.ColorRepresentation;

/** Anything that fights: a Rig, a beast or the slug. */
export interface Body {
  root: THREE.Object3D;
  pose(dt: number, speed: number, action: Action, at?: number): void;
  hitFlash(): void;
}

/** Turns a loft so its rings run along +z instead of up. */
const along = (r: Ring[], seg = 24, o = {}) => {
  // y in a ring becomes "up" once the shape lies down
  const g = loft(r.map(([y, x, z, up]) => [y, x, z, -(up ?? 0)]), seg, o);
  g.rotateX(Math.PI / 2);
  return g;
};

class Flash {
  private list: THREE.Mesh[] = [];
  private t = 0;
  constructor(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && (m.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) this.list.push(m);
    });
  }
  hit() {
    if (this.t <= 0) for (const m of this.list) {
      m.userData.m = m.material;
      m.material = neon('#a8806c');
    }
    this.t = 0.07;
  }
  update(dt: number) {
    if (this.t <= 0) return;
    this.t -= dt;
    if (this.t <= 0) for (const m of this.list) m.material = m.userData.m as THREE.Material;
  }
}

export interface BeastLook {
  hide: C;
  plate: C;
  horn: C;
  eye: C;
  scale: number;
  rider?: Look;
}

/** A horned beast as heavy as a rhino, plated along its back. About 1.5 m tall at the shoulder. */
export class Beast implements Body {
  root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private tail = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group; front: boolean; s: number }[] = [];
  private phase = 0;
  private t = Math.random() * 9;
  private flash: Flash;
  rider?: Rig;

  constructor(public look: BeastLook) {
    const L = look;
    const hide = mat(L.hide, 0, 0.75, false, 'leather');
    const belly = mat(new THREE.Color(L.hide).lerp(new THREE.Color('#c8b28a'), 0.35), 0, 0.8, false, 'leather');
    const plate = mat(L.plate, 0.35, 0.5, false, 'leather');
    const horn = mat(L.horn, 0.02, 0.45, false, 'wood');
    this.root.add(this.body);
    this.body.position.y = 1.05;
    const b = this.body;
    add(b, along([[-1.05, 0.12, 0.16, 0.05], [-0.9, 0.34, 0.36, 0.02], [-0.45, 0.46, 0.48, 0], [0.1, 0.5, 0.52, 0], [0.55, 0.5, 0.56, 0.08], [0.9, 0.36, 0.44, 0.12], [1.05, 0.24, 0.32, 0.12]], 30), hide);
    add(b, along([[-0.7, 0.2, 0.1], [0, 0.38, 0.16], [0.6, 0.3, 0.14]], 20), belly, 0, -0.42, 0);
    // overlapping armor along the back
    for (let i = 0; i < 7; i++) {
      const g = new THREE.SphereGeometry(1, 26, 10, 0, Math.PI * 2, 0, 1.15);
      const w = 0.29 + Math.sin(((i + 1) / 8) * Math.PI) * 0.17;
      g.scale(w, 0.3, 0.27);
      add(b, g, plate, 0, 0.25 + Math.sin(((i + 0.8) / 7) * Math.PI) * 0.08 + (i > 4 ? 0.05 : 0), -0.85 + i * 0.29).rotation.x = -0.22;
      if (i % 2 === 0) for (const s of [-1, 1]) add(b, new THREE.ConeGeometry(0.05, 0.2, 8), horn, s * w * 0.8, 0.42, -0.85 + i * 0.29).rotation.set(-0.4, 0, -s * 0.7);
    }
    // saddle and straps
    if (L.rider) {
      const strap = mat('#3b2417', 0, 0.7, false, 'leather');
      add(b, along([[-0.3, 0.2, 0.05], [-0.2, 0.3, 0.1], [0.15, 0.28, 0.08], [0.3, 0.16, 0.05]], 20), strap, 0, 0.63, 0);
      for (const z of [-0.2, 0.2]) add(b, new THREE.TorusGeometry(0.545, 0.03, 8, 36), strap, 0, 0.02, z);
    }
    // head
    b.add(this.head);
    this.head.position.set(0, 0.12, 1.0);
    const h = this.head;
    add(h, along([[-0.2, 0.26, 0.32, 0.02], [0.05, 0.3, 0.32, 0.02], [0.3, 0.25, 0.25, -0.02], [0.58, 0.17, 0.16, -0.08], [0.76, 0.14, 0.12, -0.1], [0.83, 0.06, 0.06, -0.1]], 26), hide);
    add(h, along([[-0.12, 0.2, 0.06, 0.04], [0.1, 0.27, 0.12, 0.05], [0.35, 0.18, 0.09, 0], [0.62, 0.09, 0.05, -0.05]], 20), plate, 0, 0.2, 0);
    h.add(this.jaw);
    this.jaw.position.set(0, -0.14, 0.12);
    add(this.jaw, along([[-0.05, 0.18, 0.1], [0.2, 0.17, 0.08], [0.48, 0.11, 0.05], [0.6, 0.04, 0.03]], 20), belly, 0, -0.06, 0);
    const tooth = mat('#e8dfc2', 0, 0.4);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) add(this.jaw, new THREE.ConeGeometry(0.018, 0.075, 6), tooth, s * (0.14 - i * 0.015), 0.02, 0.2 + i * 0.09);
      add(h, ball(0.045), mat('#150f0a', 0, 0.2), s * 0.235, 0.1, 0.24);
      add(h, ball(0.033), neon(L.eye), s * 0.252, 0.102, 0.255, false);
      const gl = glow(L.eye, 0.34, 0.7);
      gl.position.set(s * 0.28, 0.105, 0.28);
      h.add(gl);
      add(h, ball(0.022), mat('#120b08', 0, 0.5), s * 0.07, -0.05, 0.8);
      // horns sweep out, then forward
      const c = new THREE.CatmullRomCurve3([[0.2, 0.18, 0.05], [0.42, 0.26, 0.1], [0.5, 0.28, 0.4], [0.4, 0.38, 0.72]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
      const g = new THREE.TubeGeometry(c, 24, 0.075, 10);
      const p = g.attributes.position as THREE.BufferAttribute;
      const v = new THREE.Vector3();
      for (let a = 0; a <= 24; a++) {
        const m = c.getPointAt(a / 24);
        const w = Math.max(0.03, (1 - a / 24) ** 0.75 * (1 + Math.sin(a * 2.2) * 0.05));
        for (let k = 0; k <= 10; k++) {
          v.fromBufferAttribute(p, a * 11 + k).sub(m).multiplyScalar(w).add(m);
          p.setXYZ(a * 11 + k, v.x, v.y, v.z);
        }
      }
      g.computeVertexNormals();
      add(h, g, horn);
      const ear = add(h, along([[-0.02, 0.03, 0.02], [0.06, 0.05, 0.02], [0.2, 0.01, 0.01]], 10), hide, s * 0.26, 0.1, -0.06);
      ear.rotation.y = s * 2.1;
    }
    add(h, new THREE.ConeGeometry(0.06, 0.3, 10), horn, 0, 0.16, 0.6).rotation.x = 0.35;
    // legs
    for (const front of [true, false]) for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      const knee = new THREE.Group();
      hip.position.set(0.34 * s, -0.12, front ? 0.62 : -0.62);
      knee.position.y = -0.45;
      hip.add(knee);
      b.add(hip);
      add(hip, loft([[-0.5, 0.12, 0.13], [-0.3, 0.15, 0.17], [-0.05, 0.19, 0.24], [0.15, 0.13, 0.18]], 18), hide);
      add(knee, loft([[-0.42, 0.13, 0.15, 0.02], [-0.34, 0.12, 0.13, 0.01], [-0.15, 0.1, 0.11], [0.03, 0.12, 0.13]], 18), hide);
      add(knee, loft([[-0.32, 0.06, 0.04, 0.1], [-0.12, 0.1, 0.05, 0.08], [0.06, 0.07, 0.04, 0.09]], 14), plate);
      for (const x of [-0.08, 0, 0.08]) add(knee, ball(0.05), horn, x, -0.43, 0.13).scale.set(0.8, 0.8, 1.2);
      this.legs.push({ hip, knee, front, s });
      joinMeshes(hip);
      joinMeshes(knee);
    }
    b.add(this.tail);
    this.tail.position.set(0, 0.08, -1);
    add(this.tail, along([[-0.95, 0.02, 0.02, -0.38], [-0.6, 0.05, 0.05, -0.22], [-0.2, 0.11, 0.12, -0.04], [0.1, 0.16, 0.18, 0]], 14), hide);
    add(this.tail, ball(0.1), horn, 0, -0.38, -0.95);
    for (const j of [b, h, this.jaw, this.tail]) joinMeshes(j);
    this.flash = new Flash(this.root);
    if (L.rider) {
      this.rider = new Rig(L.rider);
      this.rider.root.position.set(0, -0.2, 0);
      b.add(this.rider.root);
    }
    this.root.scale.setScalar(L.scale);
  }
  hitFlash() {
    this.flash.hit();
    this.rider?.hitFlash();
  }
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.t += dt;
    this.phase += dt * (3 + speed * 9);
    this.flash.update(dt);
    const gallop = Math.sin(this.phase);
    const f = 1 - Math.exp(-10 * dt);
    let pitch = gallop * 0.07 * speed;
    let nod = Math.sin(this.t * 1.6) * 0.05 - gallop * 0.12 * speed;
    let mouth = 0.08 + Math.max(0, Math.sin(this.t * 1.1)) * 0.08;
    let y = 1.05 + Math.abs(gallop) * 0.09 * speed;
    if (action === 'windup') {
      // pawing the ground, head down
      nod = 0.55;
      pitch = 0.1;
      mouth = 0.4;
    } else if (action === 'cheer') {
      nod = -0.7;
      pitch = -0.18;
      mouth = 0.75;
    } else if (action === 'slam') {
      pitch = 0.12;
      nod = 0.4;
    } else if (action === 'leap') {
      pitch = -0.7;
      nod = -0.3;
      mouth = 0.5;
    } else if (action === 'stun' || action === 'recover') {
      nod = 0.35 + Math.sin(this.t * 7) * 0.12;
      y = 0.95;
    } else if (action === 'dead') {
      this.body.rotation.z = Math.min(1, at * 2) * 1.35;
      y = 1.05 - Math.min(1, at * 2) * 0.45;
    }
    this.body.position.y += (y - this.body.position.y) * f;
    this.body.rotation.x += (pitch - this.body.rotation.x) * f;
    this.head.rotation.x += (nod - this.head.rotation.x) * f;
    this.jaw.rotation.x += (mouth - this.jaw.rotation.x) * f;
    this.tail.rotation.y = Math.sin(this.t * 2.3) * 0.3;
    for (const l of this.legs) {
      const p = this.phase + (l.front ? 0 : Math.PI * 0.75) + (l.s > 0 ? 0.5 : 0);
      const paw = action === 'windup' && l.front && l.s > 0 ? Math.sin(this.t * 13) * 0.45 - 0.3 : 0;
      const up = action === 'leap' && l.front ? -1 : 0;
      l.hip.rotation.x = Math.sin(p) * 0.75 * speed + paw + up;
      l.knee.rotation.x = Math.max(0, Math.cos(p)) * 1.1 * speed + (paw ? 0.5 : 0) - up * 0.9;
    }
    this.rider?.pose(dt, speed, action === 'dead' ? 'dead' : 'ride', at);
  }
}

/** A pale thin thing on all fours, with limbs too long and a mouth too big. It moves in jerks, like a broken film. */
export class Crawler implements Body {
  root = new THREE.Group();
  private body = new THREE.Group();
  private head = new THREE.Group();
  private jaw = new THREE.Group();
  private limbs: { hip: THREE.Group; knee: THREE.Group; front: boolean; s: number }[] = [];
  private flash: Flash;
  private t = Math.random() * 9;
  private phase = Math.random() * 6;
  private late = 0;
  private tilt = 0;

  constructor(skin: C, eye: C) {
    const m = mat(skin, 0, 0.45, false, 'leather');
    const dark = mat('#0c0506', 0, 0.5);
    const claw = mat('#2a2220', 0.1, 0.4);
    const tooth = mat('#d8cda6', 0, 0.35);
    this.root.add(this.body);
    const b = this.body;
    // ribs show through, and the spine stands up in knobs
    add(b, along([[-0.5, 0.06, 0.07], [-0.4, 0.13, 0.11], [-0.2, 0.09, 0.08, 0.05], [0, 0.11, 0.1, 0.07], [0.25, 0.17, 0.15, 0.04], [0.42, 0.14, 0.12, 0.02], [0.55, 0.06, 0.07, 0.03]], 22), m);
    for (let i = 0; i < 9; i++) add(b, ball(0.026), m, 0, 0.14 + Math.sin(i * 0.5) * 0.03, -0.42 + i * 0.11).scale.set(0.7, 1.5, 1);
    for (let i = 0; i < 4; i++) add(b, new THREE.TorusGeometry(0.15 - Math.abs(i - 1.5) * 0.012, 0.012, 6, 20), m, 0, -0.03, 0.08 + i * 0.09).scale.y = 0.95;
    b.add(this.head);
    this.head.position.set(0, 0.05, 0.6);
    const h = this.head;
    add(h, along([[-0.1, 0.05, 0.06], [0, 0.1, 0.105, 0.03], [0.1, 0.1, 0.1, 0.03], [0.19, 0.07, 0.055, 0.02], [0.23, 0.03, 0.02, 0.015]], 24), m);
    h.add(this.jaw);
    this.jaw.position.set(0, -0.03, 0.01);
    add(this.jaw, along([[0, 0.085, 0.03], [0.12, 0.075, 0.024], [0.2, 0.04, 0.016], [0.22, 0.01, 0.008]], 18), m, 0, -0.03, 0);
    add(h, ball(0.07), dark, 0, -0.02, 0.1).scale.set(1, 0.7, 1.25);
    for (const s of [-1, 1]) {
      const e = add(h, ball(0.026), dark, 0.05 * s, 0.075, 0.155);
      e.scale.set(1, 1.25, 0.7);
      add(h, ball(0.0095), neon(eye), 0.051 * s, 0.075, 0.174, false);
      const g = glow(eye, 0.16, 0.7);
      g.position.set(0.051 * s, 0.075, 0.19);
      h.add(g);
      for (let i = 0; i < 6; i++) {
        const z = 0.1 + i * 0.021;
        const x = (0.078 - i * 0.0115) * s;
        add(h, new THREE.ConeGeometry(0.007, 0.05, 5), tooth, x, -0.02, z, false).rotation.x = Math.PI;
        add(this.jaw, new THREE.ConeGeometry(0.0065, 0.045, 5), tooth, x * 0.94, 0.01, z - 0.01, false);
      }
      for (const front of [true, false]) {
        const hip = new THREE.Group();
        const knee = new THREE.Group();
        hip.position.set((front ? 0.15 : 0.11) * s, 0.02, front ? 0.4 : -0.38);
        knee.position.y = -0.62;
        hip.add(knee);
        b.add(hip);
        add(hip, loft([[-0.62, 0.03, 0.03], [-0.4, 0.038, 0.042], [-0.12, 0.05, 0.055], [0.03, 0.04, 0.045]], 12), m);
        add(knee, ball(0.042), m);
        add(knee, loft([[-0.72, 0.02, 0.022], [-0.45, 0.028, 0.03], [-0.1, 0.036, 0.038], [0.02, 0.034, 0.034]], 12), m);
        for (let i = 0; i < 4; i++) {
          const f = add(knee, new THREE.ConeGeometry(0.014, 0.24, 6), i % 2 ? claw : m, (i - 1.5) * 0.035, -0.73, 0.1);
          f.rotation.set(Math.PI / 2 + 0.12, 0, -(i - 1.5) * 0.22);
        }
        joinMeshes(hip);
        joinMeshes(knee);
        this.limbs.push({ hip, knee, front, s });
      }
    }
    for (const j of [b, h, this.jaw]) joinMeshes(j);
    this.flash = new Flash(this.root);
    this.root.scale.setScalar(1.2);
    this.pose(0.2, 0, 'none');
  }
  hitFlash() {
    this.flash.hit();
  }
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.flash.update(dt);
    this.t += dt;
    this.phase += dt * (1 + speed * 15);
    // only moves a few times a second
    this.late += dt;
    if (this.late < 0.075) return;
    this.late = 0;
    const T = this.t;
    const b = this.body;
    const up = action === 'aim' || action === 'windup' || action === 'cheer';
    if (Math.random() < 0.09) this.tilt = (Math.random() - 0.5) * 2.2;
    b.position.y = up ? 0.95 : 0.62 + Math.sin(this.phase * 2) * 0.05 * speed + (Math.random() - 0.5) * 0.012;
    b.rotation.set(up ? -0.85 : 0.06, Math.sin(this.phase) * 0.16 * speed, Math.sin(T * 1.3) * 0.05);
    this.head.rotation.set(up ? 0.75 : -0.12, 0, action === 'aim' ? 0 : this.tilt);
    this.jaw.rotation.x = up ? 0.85 : 0.16 + Math.max(0, Math.sin(T * 2.3)) * 0.2;
    for (const l of this.limbs) {
      const step = Math.sin(this.phase + (l.front === l.s > 0 ? 0 : Math.PI));
      if (up && l.front) {
        l.hip.rotation.set(-1.5 + Math.sin(T * 9 + l.s) * 0.12, 0, l.s * 0.7);
        l.knee.rotation.x = -0.9;
      } else {
        // elbows and knees stick up higher than its back
        l.hip.rotation.set((l.front ? -0.35 : 0.35) + step * 0.55 * speed + (up ? 0.85 : 0), 0, l.s * 1.95);
        l.knee.rotation.set((l.front ? 0.1 : -0.1) + step * 0.3 * speed, 0, -l.s * 1.72);
      }
    }
    if (action === 'dead') {
      b.rotation.set(0, 0, Math.min(1, at * 2.4) * 3);
      b.position.y = 0.25;
      for (const l of this.limbs) {
        l.hip.rotation.set(0, 0, l.s * 0.5);
        l.knee.rotation.set(l.front ? -1.9 : 1.9, 0, 0);
      }
      this.jaw.rotation.x = 0.9;
    }
  }
}

/** Big Glub: a mountain of slug on a floating golden throne. */
export class Slug implements Body {
  root = new THREE.Group();
  private hover = new THREE.Group();
  private blob = new THREE.Group();
  private stalks: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private mouth: THREE.Mesh;
  private t = 0;
  private flash: Flash;
  /** Shown while the bodyguard protects him. */
  bubble: THREE.Mesh;

  constructor(scale = 1) {
    const r = this.root;
    r.add(this.hover);
    const skin = new THREE.MeshPhysicalMaterial({ color: '#56643a', roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.25, bumpScale: 1.2 });
    const base = mat('#ffffff', 0, 0.5, false, 'leather');
    skin.map = base.map;
    skin.normalMap = base.normalMap;
    const belly = skin.clone();
    belly.color.set('#94846a');
    const gold = mat('#d8a63a', 0.95, 0.22);
    const dark = mat('#2a2226', 0.7, 0.4, false, 'panel');
    // throne: a wide dish with a back like a rising sun
    add(this.hover, loft([[-0.45, 0.5, 0.5], [-0.35, 1.2, 1.2], [-0.05, 1.95, 1.95], [0.1, 2.05, 2.05], [0.16, 1.9, 1.9]], 44), dark);
    add(this.hover, new THREE.TorusGeometry(2.03, 0.09, 12, 60), gold, 0, 0.1, 0).rotation.x = Math.PI / 2;
    add(this.hover, new THREE.TorusGeometry(1.45, 0.05, 10, 50), neon('#c04aff'), 0, -0.24, 0, false).rotation.x = Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const a = ((i - 4) / 4) * 1.15;
      const s = add(this.hover, loft([[0, 0.16, 0.07], [1.6, 0.2, 0.07], [2.5 - Math.abs(a) * 0.6, 0.02, 0.02]], 10), i % 2 ? dark : gold, Math.sin(a) * 0.9, 0.35, -1.35);
      s.rotation.z = -a * 0.75;
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      add(this.hover, ball(0.075), neon(i % 2 ? '#c04aff' : '#ffb54a'), Math.sin(a) * 2, -0.02, Math.cos(a) * 2, false);
    }
    const gl = glow('#a040ff', 5, 0.5);
    gl.position.y = -0.7;
    this.hover.add(gl);

    // the slug itself
    this.hover.add(this.blob);
    this.blob.position.y = 0.1;
    const b = this.blob;
    add(b, loft([[0, 1.3, 1.25, 0.05], [0.2, 1.42, 1.35, 0.05], [0.5, 1.3, 1.22, 0.02], [0.68, 1.16, 1.06], [0.85, 1.18, 1.08], [1.1, 1.05, 0.94, -0.02], [1.24, 0.92, 0.82], [1.4, 0.93, 0.84], [1.65, 0.8, 0.74, 0.04], [1.78, 0.72, 0.68, 0.08], [1.95, 0.74, 0.72, 0.1], [2.25, 0.66, 0.66, 0.1], [2.5, 0.42, 0.44, 0.06], [2.6, 0.12, 0.14, 0.04]], 52, { folds: 0.02, count: 9 }), skin);
    add(b, loft([[0.1, 0.8, 0.4, 0.98], [0.5, 0.82, 0.36, 0.9], [0.75, 0.72, 0.3, 0.83], [1.1, 0.62, 0.26, 0.72], [1.5, 0.46, 0.2, 0.68], [1.7, 0.2, 0.1, 0.66]], 30), belly);
    // tail curls over the edge
    const curve = new THREE.CatmullRomCurve3([[0.6, 0.35, -0.5], [1.7, 0.3, -0.2], [2.15, 0.2, 0.7], [1.7, 0.2, 1.7], [0.9, 0.25, 1.95]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const tail = new THREE.TubeGeometry(curve, 36, 0.52, 16);
    const p = tail.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let a = 0; a <= 36; a++) {
      const m = curve.getPointAt(a / 36);
      for (let k = 0; k <= 16; k++) {
        v.fromBufferAttribute(p, a * 17 + k).sub(m).multiplyScalar((1 - (a / 36) * 0.9) * (1 + Math.sin(a * 1.5) * 0.04)).add(m);
        p.setXYZ(a * 17 + k, v.x, v.y, v.z);
      }
    }
    tail.computeVertexNormals();
    add(b, tail, skin);
    // face
    this.mouth = add(b, new THREE.SphereGeometry(1, 28, 16), mat('#2a0c12', 0, 0.3), 0, 1.92, 0.62);
    this.mouth.scale.set(0.52, 0.09, 0.24);
    const lip = belly.clone();
    lip.color.set('#a88a4a');
    for (const s of [-1, 1]) {
      const l = add(b, new THREE.TorusGeometry(0.5, 0.065, 10, 34, Math.PI), lip, 0, 1.92, 0.64);
      l.scale.set(1.05, 0.24 * s, 1);
      l.scale.z = 0.8;
      l.rotation.x = 0.1;
      const st = new THREE.Group();
      st.position.set(0.32 * s, 2.35, 0.2);
      b.add(st);
      this.stalks.push(st);
      add(st, loft([[0, 0.15, 0.15], [0.25, 0.09, 0.09], [0.6, 0.075, 0.075], [0.74, 0.13, 0.13]], 16), skin);
      add(st, ball(0.19), mat('#e9d9a0', 0, 0.15), 0, 0.84, 0.03);
      add(st, ball(0.12), neon('#ff2a10'), 0, 0.84, 0.115, false).scale.z = 0.8;
      add(st, box(0.2, 0.035, 0.06), mat('#090606', 0, 0.2), 0, 0.84, 0.21, false);
      const lid = add(st, new THREE.SphereGeometry(0.2, 18, 10, 0, Math.PI * 2, 0, 1.2), skin, 0, 0.84, 0.03);
      lid.rotation.x = 0.15;
      const gl2 = glow('#ff3a1a', 0.9, 0.6);
      gl2.position.set(0, 0.84, 0.26);
      st.add(gl2);
      // stubby arms with rings
      const arm = new THREE.Group();
      arm.position.set(0.92 * s, 1.35, 0.35);
      b.add(arm);
      this.arms.push(arm);
      add(arm, loft([[-0.72, 0.1, 0.1], [-0.5, 0.12, 0.12], [-0.1, 0.2, 0.2], [0.1, 0.18, 0.18]], 16), skin);
      for (const y of [-0.42, -0.5]) add(arm, new THREE.TorusGeometry(0.135, 0.028, 8, 22), gold, 0, y, 0).rotation.x = Math.PI / 2;
      for (const x of [-0.07, 0, 0.07]) add(arm, new THREE.CapsuleGeometry(0.04, 0.12, 4, 8), skin, x, -0.8, 0.02);
    }
    // rows of long crooked teeth
    const tooth = mat('#cfc39a', 0, 0.35);
    for (let i = -4; i <= 4; i++) {
      const x = i * 0.108;
      const k = Math.sqrt(1 - (x / 0.56) ** 2);
      const long = 0.2 + (i % 2 ? 0.1 : 0);
      const up = add(b, new THREE.ConeGeometry(0.042, long, 7), tooth, x, 1.92 + 0.11 * k - long * 0.42, 0.66 + 0.25 * k);
      up.rotation.set(Math.PI - 0.1, 0, x * 0.4);
      if (i % 2) add(b, new THREE.ConeGeometry(0.038, 0.19, 7), tooth, x * 0.9 + 0.05, 1.86 - 0.08 * k, 0.64 + 0.25 * k);
    }
    // chains and a crown
    for (const [y, rr] of [[1.62, 0.84], [1.5, 0.94]] as const) {
      const ch = add(b, new THREE.TorusGeometry(rr, 0.035, 8, 60), gold, 0, y, 0.05);
      ch.rotation.x = Math.PI / 2 + 0.22;
    }
    add(b, new THREE.OctahedronGeometry(0.16), new THREE.MeshPhysicalMaterial({ color: '#d4123a', roughness: 0.05, clearcoat: 1, emissive: '#5a0010' }), 0, 1.24, 1.0);
    add(b, new THREE.TorusGeometry(0.27, 0.04, 10, 30), gold, 0, 2.6, 0.05).rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      add(b, new THREE.ConeGeometry(0.05, 0.24, 8), gold, Math.sin(a) * 0.27, 2.72, Math.cos(a) * 0.27 + 0.05);
    }
    joinMeshes(b);
    joinMeshes(this.hover);
    this.flash = new Flash(r);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(2.7, 36, 24), new THREE.ShaderMaterial({
      vertexShader: 'varying vec3 n; varying vec3 p; void main(){ n = normalize(normalMatrix*normal); vec4 q = modelViewMatrix*vec4(position,1.); p = normalize(-q.xyz); gl_Position = projectionMatrix*q; }',
      fragmentShader: 'varying vec3 n; varying vec3 p; void main(){ float f = pow(1.-abs(dot(normalize(n),p)),2.); gl_FragColor = vec4(.55,.35,1.,.08+f*.8); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.bubble.position.y = 1.3;
    this.bubble.visible = false;
    this.hover.add(this.bubble);
    r.scale.setScalar(scale);
  }
  hitFlash() {
    this.flash.hit();
  }
  pose(dt: number, speed: number, action: Action, at = 0) {
    this.t += dt;
    this.flash.update(dt);
    const T = this.t;
    const f = 1 - Math.exp(-9 * dt);
    let y = 0.95 + Math.sin(T * 1.7) * 0.12;
    let open = 0.07 + Math.max(0, Math.sin(T * 2.2)) * 0.04;
    let arm = 0.25 + Math.sin(T * 1.3) * 0.12;
    if (action === 'windup' || action === 'cheer') {
      open = 0.24;
      arm = 2.5;
    } else if (action === 'aim') {
      open = 0.2;
      arm = 1.4;
    } else if (action === 'slam') y = 0.5;
    else if (action === 'dead') {
      y = 0.4;
      this.hover.rotation.z = Math.min(1, at * 2) * 0.35;
      open = 0.25;
    }
    this.hover.position.y += (y - this.hover.position.y) * f;
    this.hover.rotation.x = speed * 0.1;
    this.mouth.scale.y += (open - this.mouth.scale.y) * f;
    const w = Math.sin(T * 2.4) * 0.018;
    this.blob.scale.set(1 + w, 1 - w, 1 + w);
    this.stalks.forEach((s, i) => s.rotation.set(Math.sin(T * 1.4 + i) * 0.12, 0, (i ? -1 : 1) * 0.16 + Math.sin(T * 1.9 + i * 2) * 0.1));
    this.arms.forEach((a, i) => {
      a.rotation.z += ((i ? 1 : -1) * (0.45 + arm * 0.2) - a.rotation.z) * f;
      a.rotation.x += (-arm - a.rotation.x) * f;
    });
  }
}

/** Pip, your little alien friend: a round fuzzy ball with big ears, huge eyes and a glowing antenna. */
export class Pip {
  root = new THREE.Group();
  private body = new THREE.Group();
  private ears: THREE.Group[] = [];
  private eyes: THREE.Object3D[] = [];
  private arms: THREE.Mesh[] = [];
  private t = 0;
  private blink = 2;
  happy = 0;

  constructor() {
    this.root.add(this.body);
    const fur = mat('#5aa7c9', 0, 0.95, false, 'cloth');
    const cream = mat('#f0e2c4', 0, 0.95, false, 'cloth');
    const pink = mat('#d98a9a', 0, 0.7, false, 'leather');
    add(this.body, loft([[0, 0.1, 0.1], [0.04, 0.18, 0.16], [0.2, 0.215, 0.19], [0.36, 0.2, 0.18], [0.48, 0.12, 0.12], [0.52, 0.03, 0.03]], 28), fur);
    add(this.body, loft([[0.05, 0.1, 0.03], [0.15, 0.145, 0.05], [0.24, 0.11, 0.03]], 20), cream, 0, 0, 0.15);
    // tufts of fur
    const tuft: [number, number][] = [];
    for (let i = 0; i < 170; i++) {
      const u = 1 - (2 * (i + 0.5)) / 170;
      const a = i * 2.39996;
      const k = Math.sqrt(1 - u * u);
      const [x, y, z] = [Math.cos(a) * k, u, Math.sin(a) * k];
      if (z > 0.35 && y > -0.75) continue;
      tuft.push([a, u]);
      const c = add(this.body, new THREE.ConeGeometry(0.016, 0.07, 5), fur, x * 0.2, 0.255 + y * 0.245, z * 0.175);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y - 0.9, z).normalize());
    }
    const glassy = new THREE.MeshPhysicalMaterial({ color: '#0d0a14', roughness: 0.03, clearcoat: 1 });
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(0.082 * s, 0.33, 0.145);
      e.rotation.y = 0.3 * s;
      this.body.add(e);
      this.eyes.push(e);
      add(e, ball(0.056), glassy).scale.z = 0.7;
      add(e, ball(0.013), neon('#ffffff'), 0.016, 0.022, 0.036, false);
      add(e, ball(0.007), neon('#bfe6ff'), -0.014, -0.014, 0.038, false);
      const ear = new THREE.Group();
      ear.position.set(0.14 * s, 0.4, 0);
      this.body.add(ear);
      this.ears.push(ear);
      add(ear, loft([[0, 0.045, 0.025], [0.12, 0.085, 0.03], [0.26, 0.06, 0.02], [0.36, 0.008, 0.008]], 18), fur);
      add(ear, loft([[0.03, 0.025, 0.012], [0.13, 0.058, 0.014], [0.25, 0.036, 0.01], [0.3, 0.006, 0.004]], 14), pink, 0, 0, 0.02);
      add(this.body, ball(0.055), fur, 0.09 * s, 0.02, 0.07).scale.set(1, 0.6, 1.4);
      const arm = add(this.body, new THREE.CapsuleGeometry(0.032, 0.08, 4, 10), fur, 0.2 * s, 0.2, 0.05);
      this.arms.push(arm);
    }
    add(this.body, ball(0.014), pink, 0, 0.285, 0.187);
    add(this.body, new THREE.TorusGeometry(0.028, 0.006, 6, 14, Math.PI), mat('#3a1c28', 0, 0.6), 0, 0.262, 0.186).rotation.z = Math.PI;
    add(this.body, cyl(0.006, 0.008, 0.16, 6), fur, 0, 0.58, 0);
    add(this.body, ball(0.028), neon('#8affd0'), 0, 0.67, 0, false);
    const gl = glow('#8affd0', 0.35, 0.6);
    gl.position.y = 0.67;
    this.body.add(gl);
    joinMeshes(this.body);
  }
  update(dt: number) {
    this.t += dt;
    const T = this.t;
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3;
    for (const e of this.eyes) e.scale.y = this.blink < 0 ? 0.1 : 1;
    const hop = this.happy ? Math.abs(Math.sin(T * 7)) * 0.16 : 0;
    this.body.position.y = hop;
    this.body.scale.set(1, 1 + Math.sin(T * 2.4) * 0.02 - (this.happy ? Math.max(0, 0.05 - hop) : 0), 1);
    this.body.rotation.z = Math.sin(T * 1.3) * 0.05;
    this.ears.forEach((e, i) => (e.rotation.z = (i ? -1 : 1) * (0.75 + Math.sin(T * 2 + i) * 0.08 - hop * 1.5)));
    this.arms.forEach((a, i) => (a.rotation.z = (i ? 1 : -1) * (this.happy ? 2.4 + Math.sin(T * 11) * 0.3 : 0.5)));
  }
}
