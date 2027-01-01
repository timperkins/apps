// Dust, smoke, splashes, sparks, fire and snow: one pool of soft dots.
import * as THREE from 'three';

const MAX = 1400;
export interface Puff {
  x: number; y: number; z: number; vx?: number; vy?: number; vz?: number;
  life: number; size: number; grow?: number; color: THREE.Color; alpha?: number; fall?: number; drag?: number;
  /** adds light instead of covering what's behind */
  glow?: boolean;
}
export class Fx {
  readonly points: THREE.Points;
  private live: (Puff & { age: number })[] = [];
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private glow = new Float32Array(MAX);
  private mat: THREE.ShaderMaterial;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('tint', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('glow', new THREE.BufferAttribute(this.glow, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { scale: { value: 500 } },
      vertexShader: `attribute vec4 tint; attribute float size; attribute float glow; varying vec4 c; varying float g; uniform float scale;
        void main(){ c = tint; g = glow; vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_PointSize = min(size*scale/max(.5,-p.z), 420.); }`,
      fragmentShader: `varying vec4 c; varying float g;
        void main(){
          vec2 d = gl_PointCoord-.5; float r = length(d)*2.; if (r>1.) discard;
          float a = c.a*pow(1.-r, 1.35);
          // premultiplied, so smoke and light can share one draw
          gl_FragColor = vec4(c.rgb*a, a*(1.-g));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
  }
  view(height: number, fov: number) { this.mat.uniforms.scale.value = height / (2 * Math.tan((fov * Math.PI) / 360)); }
  add(p: Puff) { if (this.live.length < MAX) this.live.push({ ...p, age: 0 }); }
  clear() { this.live.length = 0; }
  update(dt: number) {
    let n = 0;
    this.live = this.live.filter((p) => (p.age += dt) < p.life);
    for (const p of this.live) {
      const k = Math.exp(-(p.drag ?? 0) * dt);
      p.vx = (p.vx ?? 0) * k;
      p.vy = (p.vy ?? 0) * k - (p.fall ?? 0) * dt;
      p.vz = (p.vz ?? 0) * k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const u = p.age / p.life;
      this.pos.set([p.x, p.y, p.z], n * 3);
      this.col.set([p.color.r, p.color.g, p.color.b, (p.alpha ?? 1) * Math.min(1, u * 12) * (1 - u)], n * 4);
      this.size[n] = p.size + (p.grow ?? 0) * p.age;
      this.glow[n] = p.glow ? 1 : 0;
      n++;
    }
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    for (const k of ['position', 'tint', 'size', 'glow']) (g.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }

  burst(n: number, x: number, y: number, z: number, speed: number, o: Omit<Puff, 'x' | 'y' | 'z'>, up = 0) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.7);
      const e = Math.random() * 2 - 1;
      this.add({ ...o, x, y, z, vx: Math.cos(a) * v, vy: e * v * 0.7 + up * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * v * 0.7, life: o.life * (0.6 + Math.random() * 0.7), size: o.size * (0.6 + Math.random() * 0.8) });
    }
  }
  splash(x: number, z: number, color: THREE.Color, big = 1) {
    this.burst(70 * big, x, 0.2, z, 4 * big, { life: 1.1, size: 0.5, grow: 0.6, color, alpha: 0.75, fall: 15 }, 10 * big);
    this.burst(24, x, 0.3, z, 5, { life: 1, size: 1.6, grow: 2, color, alpha: 0.35 }, 1);
  }
  boom(x: number, y: number, z: number) {
    const hot = new THREE.Color(5, 2.2, 0.5);
    const red = new THREE.Color(3, 0.7, 0.1);
    this.burst(40, x, y, z, 12, { life: 0.5, size: 2.4, grow: 5, color: hot, alpha: 0.8, glow: true, drag: 3 }, 4);
    this.burst(40, x, y, z, 9, { life: 0.8, size: 2, grow: 4, color: red, alpha: 0.6, glow: true, drag: 3 }, 5);
    this.burst(46, x, y, z, 8, { life: 2.4, size: 2.4, grow: 2.6, color: new THREE.Color('#3a332e'), alpha: 0.6, drag: 1.4 }, 6);
    this.burst(60, x, y, z, 22, { life: 1, size: 0.16, color: hot, glow: true, fall: 14 }, 8);
  }
}
