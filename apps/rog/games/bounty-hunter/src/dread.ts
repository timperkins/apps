// Things that make a planet creepy: mist along the ground, eyes in the dark, and someone who follows you.
import * as THREE from 'three';
import { glow } from './fx';
import { add, ball, joinMeshes, neon } from './models';
import { FIELD, landHeight, type Solid } from './places';
import { loft } from './shapes';

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

let puffTex: THREE.Texture | undefined;
function puff(): THREE.Texture {
  if (puffTex) return puffTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random());
    const r = 14 + Math.random() * 22;
    const x = 128 + Math.cos(a) * d * (118 - r);
    const y = 64 + Math.sin(a) * d * (58 - r);
    const s = g.createRadialGradient(x, y, 0, x, y, r);
    s.addColorStop(0, 'rgba(255,255,255,.22)');
    s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return (puffTex = new THREE.CanvasTexture(c));
}

/** Mist that creeps along the ground around you. */
export class Mist {
  private list: { s: THREE.Sprite; v: number }[] = [];
  constructor(scene: THREE.Scene, color: string, n = 13) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), color, transparent: true, opacity: 0, depthWrite: false, fog: false }));
      const w = rnd(8, 14);
      s.scale.set(w, w * 0.24, 1);
      s.position.set(rnd(-22, 22), w * 0.09, rnd(-22, 22));
      scene.add(s);
      this.list.push({ s, v: rnd(0.3, 1) * (i % 2 ? 1 : -1) });
    }
  }
  update(dt: number, at: THREE.Vector3, camera: THREE.Camera) {
    for (const { s, v } of this.list) {
      const p = s.position;
      p.x += v * dt;
      p.z += v * 0.4 * dt;
      // whatever drifts out of sight comes back on the other side
      p.x = at.x + ((((p.x - at.x + 22) % 44) + 44) % 44) - 22;
      p.z = at.z + ((((p.z - at.z + 22) % 44) + 44) % 44) - 22;
      const edge = 1 - Math.max(Math.abs(p.x - at.x), Math.abs(p.z - at.z)) / 22;
      s.material.opacity = THREE.MathUtils.smoothstep(p.distanceTo(camera.position), 5, 12) * Math.min(1, edge * 4);
    }
  }
}

const o = new THREE.Object3D();

/** Pairs of glowing eyes out past the edge. They blink, and they're gone when you come close. */
export class Eyes {
  private mesh: THREE.InstancedMesh;
  private pairs: { x: number; y: number; z: number; size: number; open: number; want: number; t: number }[] = [];
  constructor(scene: THREE.Scene, color: string, n = 15, private near = 13, private spot = () => {
    const a = Math.random() * Math.PI * 2;
    const d = FIELD + rnd(1, 9);
    return [Math.sin(a) * d, Math.cos(a) * d];
  }) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), fog: false }), n * 2);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    for (let i = 0; i < n; i++) {
      this.pairs.push({ x: 0, y: 0, z: 0, size: 1, open: 0, want: 0, t: rnd(0, 4) });
      this.move(i);
    }
  }
  private move(i: number) {
    const p = this.pairs[i];
    [p.x, p.z] = this.spot();
    p.size = rnd(0.7, 1.9);
    p.y = landHeight(p.x, p.z) + rnd(0.5, 1.5) * p.size;
  }
  update(dt: number, at: THREE.Vector3) {
    this.pairs.forEach((p, i) => {
      p.t -= dt;
      const close = Math.hypot(p.x - at.x, p.z - at.z) < this.near;
      if (close && p.want) {
        p.want = 0;
        p.t = rnd(2, 5);
      } else if (p.t <= 0) {
        if (p.want) {
          // mostly a blink, sometimes gone to watch from somewhere else
          p.want = 0;
          p.t = Math.random() < 0.75 ? 0.13 : rnd(1.5, 4);
        } else {
          if (p.t < -0.02 || close || Math.random() < 0.25) this.move(i);
          p.want = 1;
          p.t = rnd(1.5, 6);
        }
      }
      p.open += (p.want - p.open) * (1 - Math.exp(-22 * dt));
      const a = Math.atan2(at.x - p.x, at.z - p.z);
      for (const s of [-1, 1]) {
        o.position.set(p.x + Math.cos(a) * 0.16 * p.size * s, p.y, p.z - Math.sin(a) * 0.16 * p.size * s);
        o.rotation.set(0, a, s * 0.4);
        o.scale.set(0.085 * p.size, Math.max(0.0001, 0.05 * p.size * p.open), 0.04 * p.size);
        o.updateMatrix();
        this.mesh.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), o.matrix);
      }
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The Watcher's body: a tall thin cloak, arms far too long, and a pale face with a smile that is too wide. */
export function watcherBody() {
  const root = new THREE.Group();
  const head = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: '#08070a', roughness: 1, side: THREE.DoubleSide });
  const skin = new THREE.MeshStandardMaterial({ color: '#c9c3b4', roughness: 0.55 });
  const hole = new THREE.MeshBasicMaterial({ color: '#020203' });
  const tooth = new THREE.MeshStandardMaterial({ color: '#d8cda6', roughness: 0.35 });
  add(root, loft([[0, 0.62, 0.5], [0.5, 0.46, 0.38], [1.4, 0.32, 0.26], [2.2, 0.34, 0.22], [2.5, 0.25, 0.17], [2.62, 0.1, 0.1]], 44, { folds: 0.16, count: 9 }), cloth);
  root.add(head);
  head.position.set(0, 2.62, 0.05);
  // the hood stands open around the face
  const hood = new THREE.SphereGeometry(1, 30, 22, 0.95, Math.PI * 2 - 1.9);
  hood.rotateY(Math.PI / 2);
  hood.scale(0.22, 0.34, 0.23);
  add(head, hood, cloth, 0, 0.2, -0.03);
  // long face with sunken cheeks
  add(head, loft([[-0.09, 0.03, 0.04, 0.05], [-0.06, 0.062, 0.07, 0.04], [0.02, 0.092, 0.1, 0.02], [0.12, 0.098, 0.11, 0.01], [0.2, 0.12, 0.125, 0], [0.32, 0.125, 0.135, -0.01], [0.42, 0.09, 0.1, -0.02], [0.47, 0.02, 0.03, -0.02]], 30), skin);
  for (const s of [-1, 1]) {
    const e = add(head, ball(0.04), hole, 0.052 * s, 0.245, 0.098, false);
    e.scale.set(1, 1.5, 0.6);
    e.rotation.z = -0.16 * s;
    add(head, ball(0.0075), neon('#ffffff'), 0.05 * s, 0.235, 0.128, false);
    const g = glow('#dfe6ff', 0.1, 0.6);
    g.position.set(0.05 * s, 0.235, 0.14);
    head.add(g);
    // arms far too long, with long fingers
    const arm = new THREE.CatmullRomCurve3([[0.3, 2.35, 0], [0.5, 1.9, 0.06], [0.46, 1.3, 0.16], [0.5, 0.95, 0.26]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
    add(root, new THREE.TubeGeometry(arm, 16, 0.05, 7), cloth);
    for (let i = 0; i < 4; i++) {
      const f = new THREE.CatmullRomCurve3([[0.5, 0.97, 0.26], [0.47 + i * 0.035, 0.75, 0.33], [0.45 + i * 0.045, 0.5, 0.27]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
      add(root, new THREE.TubeGeometry(f, 8, 0.014, 5), skin);
    }
  }
  for (const s of [-1, 1]) add(head, ball(0.009), hole, 0.014 * s, 0.13, 0.122, false).scale.y = 1.9;
  // the smile runs from cheek to cheek
  const on = (a: number, y: number, out: number) => new THREE.Vector3(Math.sin(a) * (0.094 + out), y, Math.cos(a) * (0.106 + out) + 0.017);
  const curl = (k: number) => 0.016 + k * k * 0.085;
  const verts: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= 24; i++) {
    const k = i / 12 - 1;
    const open = 0.034 * Math.sqrt(Math.max(0, 1 - k * k)) + 0.002;
    verts.push(...on(k * 1.15, curl(k) + open, 0.004).toArray(), ...on(k * 1.15, curl(k) - open, 0.004).toArray());
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const grin = new THREE.BufferGeometry();
  grin.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  grin.setIndex(idx);
  head.add(new THREE.Mesh(grin, new THREE.MeshBasicMaterial({ color: '#0a0203', side: THREE.DoubleSide })));
  for (let i = 0; i < 17; i++) {
    const k = ((i + 0.5) / 17) * 2 - 1;
    const open = 0.034 * Math.sqrt(1 - k * k);
    for (const s of [-1, 1]) {
      const p = on(k * 1.15, curl(k) + s * open * 0.52, 0.007);
      const q = add(head, new THREE.ConeGeometry(0.0066, open * 1.15 + 0.005, 5), tooth, p.x, p.y, p.z, false);
      q.rotation.z = s > 0 ? Math.PI : 0;
    }
  }
  joinMeshes(root);
  joinMeshes(head);
  return { root, head };
}

/**
 * The Watcher. It stands still while you look at it, and glides closer when you don't.
 * It never hurts you, but if it reaches you, you'll know.
 */
export class Watcher {
  private body = watcherBody();
  root = this.body.root;
  state: 'gone' | 'here' = 'gone';
  /** Seconds until it comes back. */
  t = rnd(1.5, 3);
  private foot = 0;
  private held = 0;
  /** How many more times it may jump at you on this hunt. */
  jumps = 2;
  constructor(scene: THREE.Scene, private solids: Solid[], private on: { come(): void; step(at: THREE.Vector3): void; leave(at: THREE.Vector3): void; reach(): void }) {
    this.root.visible = false;
    scene.add(this.root);
  }
  private put(x: number, z: number): boolean {
    if (Math.hypot(x, z) > FIELD + 3 || this.solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.6)) return false;
    this.root.position.set(x, landHeight(x, z), z);
    return true;
  }
  /** Stands somewhere, measured from you: a is the direction, d how far. */
  stand(at: THREE.Vector3, a: number, d: number): boolean {
    if (!this.put(at.x + Math.sin(a) * d, at.z + Math.cos(a) * d)) return false;
    this.state = 'here';
    this.root.visible = true;
    this.held = 0;
    this.face(at);
    return true;
  }
  leave(wait: number) {
    if (this.state === 'here') this.on.leave(this.root.position);
    this.state = 'gone';
    this.root.visible = false;
    this.t = wait;
  }
  /** calm: nobody is fighting. yaw: which way you look. */
  update(dt: number, at: THREE.Vector3, yaw: number, calm: boolean) {
    this.t -= dt;
    if (this.state === 'gone') {
      if (this.t > 0 || !calm) return;
      if (this.stand(at, yaw + rnd(0.2, 0.5) * (Math.random() < 0.5 ? -1 : 1), 17)) {
        this.t = 30;
        this.on.come();
      }
      return;
    }
    if (!calm || this.t <= 0) return this.leave(rnd(4, 9));
    const p = this.root.position;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    const seen = Math.abs(wrap(Math.atan2(p.x - at.x, p.z - at.z) - yaw)) < 0.85;
    if (seen) {
      // looks back, its head tipping slowly to one side
      this.held += dt;
      this.body.head.rotation.z += (0.62 - this.body.head.rotation.z) * (1 - Math.exp(-0.9 * dt));
      if (d < 7 && this.held > 1.1) return this.leave(rnd(7, 13));
      if (d < 4) return this.leave(rnd(7, 13));
    } else {
      this.held = 0;
      this.body.head.rotation.z = 0;
      const stop = this.jumps > 0 ? 1.7 : 4.5;
      if (d > stop) {
        const go = Math.min(d - stop + 0.05, 8.6 * dt) / d;
        p.x += (at.x - p.x) * go;
        p.z += (at.z - p.z) * go;
        p.y = landHeight(p.x, p.z);
        if ((this.foot -= dt) < 0) {
          this.foot = 0.42;
          this.on.step(p);
        }
      } else if (this.jumps > 0) {
        this.jumps--;
        this.leave(rnd(20, 30));
        this.on.reach();
        return;
      }
    }
    this.face(at);
  }
  private face(at: THREE.Vector3) {
    this.root.rotation.y = Math.atan2(at.x - this.root.position.x, at.z - this.root.position.z);
  }
  /** Its face, right in front of the camera. k goes from 0 to 1. */
  jump(camera: THREE.PerspectiveCamera, k: number) {
    const f = new THREE.Vector3();
    camera.getWorldDirection(f);
    const near = (camera.aspect < 0.8 ? 0.48 : 0.72) + (1 - Math.min(1, k * 5)) * 0.5;
    this.root.visible = k < 0.82;
    this.body.head.rotation.z = Math.sin(k * 70) * 0.16;
    this.root.position.copy(camera.position).addScaledVector(f, near);
    this.root.position.y -= 2.8;
    this.root.rotation.y = Math.atan2(-f.x, -f.z);
  }
}

/** Lightning: two soft flickers, then dark again. Gives how bright it is right now. */
export class Storm {
  private t = 9;
  strike() {
    this.t = 0;
  }
  update(dt: number): number {
    this.t += dt;
    const k = this.t;
    return k > 1.2 ? 0 : k < 0.09 ? k / 0.09 : k < 0.3 ? 1 - (k - 0.09) * 3.2 : k < 0.4 ? 0.33 + (k - 0.3) * 4 : Math.max(0, 0.73 * (1 - (k - 0.4) / 0.8) ** 2);
  }
}
