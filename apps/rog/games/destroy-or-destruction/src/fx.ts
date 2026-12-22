import * as THREE from 'three';

const MAX = 420;
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const UP = new THREE.Vector3(0.6, 0.7, 0.4).normalize();

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grav: number }

let glowTex: THREE.Texture | null = null;
export function glowTexture(): THREE.Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.35, 'rgba(255,255,255,.45)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export function glow(color: THREE.ColorRepresentation, size: number, opacity = 0.8): THREE.Sprite {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  s.scale.setScalar(size);
  return s;
}

/** Sparks, chunks, fireballs and shock rings. */
export class Fx {
  private mesh: THREE.InstancedMesh;
  private bits: Bit[] = [];
  private next = 0;
  private balls: { s: THREE.Sprite; t: number; dur: number; size: number }[] = [];
  private rings: { m: THREE.Mesh; t: number; dur: number; r: number }[] = [];

  constructor(private scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), MAX);
    this.mesh.frustumCulled = false;
    const c = new THREE.Color();
    m4.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) {
      this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, grav: 0 });
      this.mesh.setMatrixAt(i, m4);
      this.mesh.setColorAt(i, c);
    }
    scene.add(this.mesh);
  }

  burst(p: THREE.Vector3, color: THREE.ColorRepresentation, n: number, speed: number, size = 0.1, life = 0.5, grav = 12) {
    const c = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX;
      v.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.8));
      const b = this.bits[i];
      b.x = p.x; b.y = p.y; b.z = p.z;
      b.vx = v.x; b.vy = v.y + (grav ? speed * 0.3 : 0); b.vz = v.z;
      b.max = b.life = life * (0.6 + Math.random() * 0.7);
      b.size = size * (0.6 + Math.random());
      b.grav = grav;
      this.mesh.setColorAt(i, c);
    }
    this.mesh.instanceColor!.needsUpdate = true;
  }

  fireball(p: THREE.Vector3, size: number, color: THREE.ColorRepresentation = '#ffb14a', dur = 0.45) {
    const s = glow(color, size * 0.3, 1);
    s.position.copy(p);
    this.scene.add(s);
    this.balls.push({ s, t: 0, dur, size });
  }

  explode(p: THREE.Vector3, size: number) {
    this.fireball(p, size * 2.6, '#ff7a2e', 0.6);
    this.fireball(p, size * 1.5, '#fff0b8', 0.35);
    this.burst(p, '#ffb14a', 14, size * 3, size * 0.09, 0.7, 0);
    this.burst(p, '#5b5470', 10, size * 2, size * 0.14, 0.9, 0);
  }

  ring(p: THREE.Vector3, r: number, color: THREE.ColorRepresentation, dur = 0.4) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.copy(p);
    this.scene.add(m);
    this.rings.push({ m, t: 0, dur, r });
  }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.vy -= b.grav * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.grav && b.y < 0.05) {
        b.y = 0.05;
        b.vy *= -0.4;
        b.vx *= 0.7;
        b.vz *= 0.7;
      }
      const s = b.life <= 0 ? 0 : b.size * Math.min(1, (b.life / b.max) * 1.6);
      q.setFromAxisAngle(UP, b.life * 9 + i);
      m4.compose(v.set(b.x, b.y, b.z), q, _s.setScalar(s));
      this.mesh.setMatrixAt(i, m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;

    this.balls = this.balls.filter((b) => {
      b.t += dt / b.dur;
      if (b.t >= 1) {
        this.scene.remove(b.s);
        b.s.material.dispose();
        return false;
      }
      b.s.scale.setScalar(b.size * (0.3 + 0.7 * Math.sqrt(b.t)));
      b.s.material.opacity = 1 - b.t * b.t;
      return true;
    });
    this.rings = this.rings.filter((r) => {
      r.t += dt / r.dur;
      const mat = r.m.material as THREE.MeshBasicMaterial;
      if (r.t >= 1) {
        this.scene.remove(r.m);
        r.m.geometry.dispose();
        mat.dispose();
        return false;
      }
      r.m.scale.setScalar(r.r * (0.2 + 0.8 * Math.sqrt(r.t)));
      mat.opacity = 1 - r.t;
      return true;
    });
  }
}
const _s = new THREE.Vector3();

/** Frees everything a finished scene put on the graphics card. */
export function disposeScene(scene: THREE.Scene) {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.geometry.dispose();
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if ((o as THREE.Light).isLight) (o as THREE.DirectionalLight).shadow?.dispose();
  });
  scene.clear();
}
