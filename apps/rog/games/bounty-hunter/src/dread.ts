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

/**
 * The Watcher: a tall thin shape in a hood, far off in the mist. It never hurts you.
 * Look away and it stands closer. Walk up to it, or start a fight, and it's gone.
 */
export class Watcher {
  root = new THREE.Group();
  private mats: THREE.Material[] = [];
  private state: 'gone' | 'here' | 'fading' = 'gone';
  private t = rnd(5, 9);
  private away = 0;
  private fade = 0;
  constructor(private scene: THREE.Scene, private solids: Solid[], private vanish: (p: THREE.Vector3) => void) {
    const cloth = new THREE.MeshStandardMaterial({ color: '#08070a', roughness: 1, transparent: true, side: THREE.DoubleSide });
    const bone = new THREE.MeshStandardMaterial({ color: '#8d8672', roughness: 0.7, transparent: true });
    const r = this.root;
    add(r, loft([[0, 0.62, 0.5], [0.5, 0.46, 0.38], [1.4, 0.32, 0.26], [2.2, 0.34, 0.22], [2.55, 0.26, 0.18], [2.68, 0.12, 0.12]], 44, { folds: 0.16, count: 9 }), cloth);
    const hood = add(r, loft([[2.55, 0.15, 0.15], [2.75, 0.2, 0.2, 0.03], [2.95, 0.19, 0.2, 0.05], [3.12, 0.1, 0.13, 0.03], [3.24, 0.02, 0.03, -0.05]], 26, { folds: 0.04, count: 6 }), cloth);
    hood.rotation.x = 0.04;
    for (const s of [-1, 1]) {
      // arms far too long, with long fingers
      const arm = new THREE.CatmullRomCurve3([[0.3, 2.4, 0], [0.5, 1.9, 0.06], [0.46, 1.3, 0.16], [0.5, 0.95, 0.26]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
      add(r, new THREE.TubeGeometry(arm, 16, 0.05, 7), cloth);
      for (let i = 0; i < 4; i++) {
        const f = new THREE.CatmullRomCurve3([[0.5, 0.95, 0.26], [0.47 + i * 0.035, 0.75, 0.33], [0.45 + i * 0.045, 0.52, 0.27]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z)));
        add(r, new THREE.TubeGeometry(f, 8, 0.013, 5), bone);
      }
      const e = add(r, ball(0.026), neon('#f4f0ff'), 0.07 * s, 2.87, 0.235, false);
      e.scale.y = 0.75;
      const g = glow('#c8d0ff', 0.3, 0.55);
      g.position.set(0.07 * s, 2.87, 0.26);
      r.add(g);
    }
    joinMeshes(r);
    this.mats = [cloth, bone];
    r.visible = false;
    scene.add(r);
  }
  private put(x: number, z: number): boolean {
    if (Math.hypot(x, z) > FIELD + 3 || this.solids.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 0.8)) return false;
    this.root.position.set(x, landHeight(x, z), z);
    return true;
  }
  /** calm: nobody is fighting. yaw: which way you look. Returns true at the moment it shows up. */
  update(dt: number, at: THREE.Vector3, yaw: number, calm: boolean): boolean {
    const r = this.root;
    this.t -= dt;
    if (this.state === 'gone') {
      if (this.t > 0 || !calm) return false;
      const a = yaw + rnd(0.25, 0.55) * (Math.random() < 0.5 ? -1 : 1);
      if (!this.put(at.x + Math.sin(a) * 23, at.z + Math.cos(a) * 23)) return false;
      this.state = 'here';
      this.t = rnd(12, 18);
      this.away = this.fade = 0;
      r.visible = true;
      this.face(at);
      return true;
    }
    const d = Math.hypot(r.position.x - at.x, r.position.z - at.z);
    if (this.state === 'here') {
      this.fade = Math.min(1, this.fade + dt * 1.6);
      const off = Math.abs(wrap(Math.atan2(r.position.x - at.x, r.position.z - at.z) - yaw)) > 1;
      this.away = off ? this.away + dt : 0;
      if (this.away > 0.5 && d > 14) {
        const k = Math.max(9.5, d - 6) / d;
        this.put(at.x + (r.position.x - at.x) * k, at.z + (r.position.z - at.z) * k);
        this.away = -2;
      }
      this.face(at);
      if (d < 9 || !calm || this.t <= 0) {
        this.state = 'fading';
        this.vanish(r.position);
      }
    } else {
      this.fade -= dt * 2.6;
      if (this.fade <= 0) {
        this.state = 'gone';
        r.visible = false;
        this.t = rnd(14, 26);
      }
    }
    for (const m of this.mats) m.opacity = Math.max(0, this.fade);
    r.children.forEach((c) => {
      if ((c as THREE.Sprite).isSprite || (c as THREE.Mesh).material === neon('#f4f0ff')) c.visible = this.fade > 0.4;
    });
    return false;
  }
  private face(at: THREE.Vector3) {
    this.root.rotation.y = Math.atan2(at.x - this.root.position.x, at.z - this.root.position.z);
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
