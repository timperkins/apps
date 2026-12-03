// Pooled visual effects: flying chunks, dust, fire, shockwave rings and lightning bolts.
// Each kind is one InstancedMesh so hundreds of bits cost a single draw call.
import * as THREE from 'three';

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

export interface SpawnOpts {
  x: number; y: number; z: number;
  vx?: number; vy?: number; vz?: number;
  size?: number; life?: number; color?: THREE.ColorRepresentation; gravity?: number;
}

/** Spinning box chunks that bounce on the ground. */
export class Debris {
  mesh: THREE.InstancedMesh;
  private n: number;
  private p: Float32Array; private v: Float32Array; private r: Float32Array; private w: Float32Array;
  private life: Float32Array; private size: Float32Array;
  private next = 0;
  constructor(scene: THREE.Scene, n = 700) {
    this.n = n;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    this.mesh = new THREE.InstancedMesh(geo, m, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, tmpColor.set('#888'));
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.r = new Float32Array(n * 3); this.w = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.size = new Float32Array(n);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, dummy.matrix);
    scene.add(this.mesh);
  }
  spawn(o: SpawnOpts) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    const k = i * 3;
    this.p[k] = o.x; this.p[k + 1] = o.y; this.p[k + 2] = o.z;
    this.v[k] = o.vx ?? 0; this.v[k + 1] = o.vy ?? 0; this.v[k + 2] = o.vz ?? 0;
    this.r[k] = Math.random() * 6; this.r[k + 1] = Math.random() * 6; this.r[k + 2] = Math.random() * 6;
    this.w[k] = (Math.random() - 0.5) * 12; this.w[k + 1] = (Math.random() - 0.5) * 12; this.w[k + 2] = (Math.random() - 0.5) * 12;
    this.life[i] = o.life ?? 2.5 + Math.random() * 1.5;
    this.size[i] = o.size ?? 1;
    this.mesh.setColorAt(i, tmpColor.set(o.color ?? '#999'));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  update(dt: number) {
    const { p, v, r, w, life, size } = this;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) continue;
      const k = i * 3;
      life[i] -= dt;
      v[k + 1] -= 32 * dt;
      p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
      const half = size[i] * 0.5;
      if (p[k + 1] < half) {
        p[k + 1] = half;
        if (v[k + 1] < -3) {
          v[k + 1] *= -0.35;
        } else v[k + 1] = 0;
        v[k] *= 0.6; v[k + 2] *= 0.6;
        w[k] *= 0.6; w[k + 1] *= 0.6; w[k + 2] *= 0.6;
      }
      r[k] += w[k] * dt; r[k + 1] += w[k + 1] * dt; r[k + 2] += w[k + 2] * dt;
      const s = life[i] < 0.6 ? size[i] * Math.max(0, life[i] / 0.6) : size[i];
      dummy.position.set(p[k], p[k + 1], p[k + 2]);
      dummy.rotation.set(r[k], r[k + 1], r[k + 2]);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Soft blobs: dust clouds and smoke (normal blending), or fire and sparks (glowing, fading to black). */
export class Puffs {
  mesh: THREE.InstancedMesh;
  private n: number;
  private p: Float32Array; private v: Float32Array;
  private life: Float32Array; private max: Float32Array; private size: Float32Array; private grav: Float32Array;
  private col: Float32Array;
  private glow: boolean;
  private next = 0;
  constructor(scene: THREE.Scene, n: number, glow: boolean) {
    this.n = n;
    this.glow = glow;
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const m = glow
      ? new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })
      : new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.45, depthWrite: false, flatShading: true });
    this.mesh = new THREE.InstancedMesh(geo, m, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = glow ? 3 : 2;
    for (let i = 0; i < n; i++) this.mesh.setColorAt(i, tmpColor.set('#000'));
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n); this.max = new Float32Array(n); this.size = new Float32Array(n); this.grav = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    dummy.scale.setScalar(0);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, dummy.matrix);
    scene.add(this.mesh);
  }
  spawn(o: SpawnOpts) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    const k = i * 3;
    this.p[k] = o.x; this.p[k + 1] = o.y; this.p[k + 2] = o.z;
    this.v[k] = o.vx ?? 0; this.v[k + 1] = o.vy ?? 0; this.v[k + 2] = o.vz ?? 0;
    this.life[i] = this.max[i] = o.life ?? 1;
    this.size[i] = o.size ?? 1;
    this.grav[i] = o.gravity ?? 0;
    tmpColor.set(o.color ?? (this.glow ? '#ffb030' : '#b8ada0'));
    this.col[k] = tmpColor.r; this.col[k + 1] = tmpColor.g; this.col[k + 2] = tmpColor.b;
  }
  update(dt: number) {
    const { p, v, life, max, size, col, grav } = this;
    let colorDirty = false;
    for (let i = 0; i < this.n; i++) {
      if (life[i] <= 0) continue;
      const k = i * 3;
      life[i] -= dt;
      const t = 1 - Math.max(0, life[i]) / max[i]; // 0 → 1 over its life
      v[k + 1] -= grav[i] * dt;
      const drag = Math.exp(-1.6 * dt);
      v[k] *= drag; v[k + 1] *= drag; v[k + 2] *= drag;
      p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
      if (p[k + 1] < 0) p[k + 1] = 0;
      let s: number;
      if (this.glow) {
        s = size[i] * (1 - t * 0.6);
        // fire cools from its colour through red to nothing
        const f = 1 - t;
        tmpColor.setRGB(col[k] * f, col[k + 1] * f * f, col[k + 2] * f * f * f);
        this.mesh.setColorAt(i, tmpColor);
        colorDirty = true;
      } else {
        s = size[i] * (0.6 + t * 1.8) * (t > 0.75 ? (1 - t) / 0.25 : 1);
        if (t < 0.05) {
          tmpColor.setRGB(col[k], col[k + 1], col[k + 2]);
          this.mesh.setColorAt(i, tmpColor);
          colorDirty = true;
        }
      }
      if (life[i] <= 0) s = 0;
      dummy.position.set(p[k], p[k + 1], p[k + 2]);
      dummy.rotation.set(i, i * 1.7, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorDirty && this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Flat expanding shockwave rings. */
export class Rings {
  private pool: { m: THREE.Mesh; t: number; dur: number; r: number }[] = [];
  constructor(scene: THREE.Scene, n = 10) {
    const geo = new THREE.RingGeometry(0.82, 1, 48);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      m.visible = false;
      m.renderOrder = 4;
      scene.add(m);
      this.pool.push({ m, t: 0, dur: 0, r: 0 });
    }
  }
  spawn(x: number, z: number, radius: number, color: THREE.ColorRepresentation, dur = 0.5, y = 0.3) {
    const r = this.pool.find((q) => !q.m.visible) ?? this.pool[0];
    r.m.position.set(x, y, z);
    (r.m.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0; r.dur = dur; r.r = radius;
    r.m.visible = true;
  }
  update(dt: number) {
    for (const r of this.pool) {
      if (!r.m.visible) continue;
      r.t += dt;
      const f = r.t / r.dur;
      if (f >= 1) { r.m.visible = false; continue; }
      const e = 1 - (1 - f) * (1 - f);
      r.m.scale.setScalar(0.2 * r.r + r.r * 0.8 * e);
      (r.m.material as THREE.MeshBasicMaterial).opacity = 1 - f;
    }
  }
}

/** Jagged lightning lines that flicker for a moment. */
export class Bolts {
  private pool: { l: THREE.Line; t: number }[] = [];
  constructor(scene: THREE.Scene, n = 14) {
    for (let i = 0; i < n; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#bff8ff', transparent: true }));
      l.visible = false;
      l.frustumCulled = false;
      l.renderOrder = 5;
      scene.add(l);
      this.pool.push({ l, t: 0 });
    }
  }
  spawn(a: THREE.Vector3, b: THREE.Vector3) {
    const q = this.pool.find((x) => !x.l.visible) ?? this.pool[0];
    const arr = (q.l.geometry.getAttribute('position') as THREE.BufferAttribute);
    const len = a.distanceTo(b);
    for (let i = 0; i < 10; i++) {
      const f = i / 9;
      const j = i === 0 || i === 9 ? 0 : len * 0.08;
      arr.setXYZ(i, a.x + (b.x - a.x) * f + (Math.random() - 0.5) * j, a.y + (b.y - a.y) * f + (Math.random() - 0.5) * j, a.z + (b.z - a.z) * f + (Math.random() - 0.5) * j);
    }
    arr.needsUpdate = true;
    q.t = 0.3;
    q.l.visible = true;
  }
  update(dt: number) {
    for (const q of this.pool) {
      if (!q.l.visible) continue;
      q.t -= dt;
      (q.l.material as THREE.LineBasicMaterial).opacity = Math.random() < 0.3 ? 0.2 : 1;
      if (q.t <= 0) q.l.visible = false;
    }
  }
}
