// What the word spells look like (a piano, ducks, a whale...), plus letters to collect, the grey circles you paint
// and the story cart. Drawn from the host's list of things (see magic.ts).
import * as THREE from 'three';
import { canvasTex, glow, mat, mesh, noOutline, paper, toon } from './models';
import { CART, LETTER, TH, WELL } from './magic';
import { ADJS } from './words';

const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);

function eyes(g: THREE.Object3D, y: number, z: number, gap: number, r: number) {
  for (const s of [-1, 1]) {
    g.add(mesh(sph(r, 12, 8), mat('#ffffff', 0.3), s * gap, y, z));
    g.add(mesh(sph(r * 0.55, 10, 6), mat('#14141e', 0.3), s * gap, y, z + r * 0.6));
  }
}

function piano() {
  const g = new THREE.Group();
  const wood = mat('#2a1a18', 0.3);
  g.add(mesh(box(2.4, 1.5, 0.7), wood, 0, 0.95, -0.25));
  g.add(mesh(box(2.4, 0.25, 0.8), wood, 0, 0.8, 0.45));
  g.add(mesh(box(2.2, 0.06, 0.5), mat('#fffbe8', 0.4), 0, 0.95, 0.55));
  for (let i = 0; i < 9; i++) if (i % 7 !== 2) g.add(mesh(box(0.1, 0.08, 0.3), mat('#14141e'), -0.95 + i * 0.24, 1.0, 0.46));
  for (const s of [-1, 1]) g.add(mesh(cyl(0.08, 0.1, 0.7, 8), wood, s * 1.05, 0.35, 0.7));
  g.add(mesh(box(1.6, 0.5, 0.05), mat('#f2b544', 0.4), 0, 1.35, 0.12));
  return g;
}
function duck() {
  const g = new THREE.Group();
  const yel = mat('#ffd23a', 0.3), or = mat('#ff8a1a', 0.4);
  g.add(mesh(sph(0.34).scale(1, 0.8, 1.2), yel, 0, 0.32, 0));
  g.add(mesh(sph(0.22), yel, 0, 0.72, 0.2));
  g.add(mesh(box(0.2, 0.06, 0.2), or, 0, 0.68, 0.45));
  eyes(g, 0.8, 0.34, 0.09, 0.045);
  g.add(mesh(cone(0.14, 0.26, 8).rotateX(-2.2), yel, 0, 0.48, -0.42));
  return g;
}
function whale() {
  const g = new THREE.Group();
  const blue = mat('#4a8ad0', 0.5), pale = mat('#dceaf8', 0.6);
  g.add(mesh(sph(2.0, 22, 16).scale(1, 0.75, 1.5), blue, 0, 1.4, 0));
  g.add(mesh(sph(1.85, 20, 14).scale(0.95, 0.6, 1.45), pale, 0, 1.05, 0.12));
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(0, 1.6, -2.7);
  tail.add(mesh(cone(0.7, 1.8, 12).rotateX(-1.3), blue, 0, 0.3, -0.4));
  for (const s of [-1, 1]) tail.add(mesh(sph(0.7).scale(1, 0.2, 0.6), blue, s * 0.65, 0.65, -1.3));
  g.add(tail);
  for (const s of [-1, 1]) g.add(mesh(sph(0.7).scale(1.3, 0.2, 0.7), blue, s * 2.1, 1.0, 0.5));
  eyes(g, 1.9, 2.2, 1.0, 0.2);
  g.add(mesh(cyl(0.1, 0.14, 0.7, 8), toon({ color: '#bfe8ff', emissive: '#7ad8ff', emissiveIntensity: 0.5 }), 0, 3.1, 0.5));
  return g;
}
function bees() {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Group();
    b.name = 'bee';
    b.add(mesh(sph(0.17, 10, 8).scale(1, 0.9, 1.25), mat('#ffd23a', 0.4)));
    b.add(mesh(cyl(0.165, 0.165, 0.08, 10).rotateX(Math.PI / 2), mat('#2a1a10'), 0, 0, -0.04));
    for (const s of [-1, 1]) b.add(mesh(sph(0.12, 8, 6).scale(1, 0.2, 0.6), toon({ color: '#ffffff', transparent: true, opacity: 0.75 }), s * 0.13, 0.16, 0));
    g.add(b);
  }
  return g;
}
function cannon() {
  const g = new THREE.Group();
  const iron = mat('#3a3f4a', 0.4, 0.6), wood = mat('#8a5a2b', 0.8);
  g.add(mesh(cyl(0.34, 0.46, 1.7, 14).rotateX(Math.PI / 2 - 0.15), iron, 0, 1.0, 0.3));
  g.add(mesh(new THREE.TorusGeometry(0.36, 0.08, 8, 18), mat('#f2b544', 0.3, 0.8), 0, 1.13, 1.12));
  g.add(mesh(sph(0.46), iron, 0, 0.88, -0.5));
  for (const s of [-1, 1]) g.add(mesh(cyl(0.55, 0.55, 0.16, 16).rotateZ(Math.PI / 2), wood, s * 0.55, 0.55, 0));
  return g;
}
function dragon() {
  const g = new THREE.Group();
  const red = mat('#e8603a', 0.5), belly = mat('#ffd08a', 0.5);
  g.add(mesh(new THREE.CapsuleGeometry(0.5, 1.6, 6, 14).rotateX(Math.PI / 2), red, 0, 1.6, 0));
  g.add(mesh(sph(0.42).scale(1, 0.7, 2), belly, 0, 1.35, 0.1));
  g.add(mesh(sph(0.5).scale(0.9, 0.85, 1.2), red, 0, 1.95, 1.4));
  g.add(mesh(box(0.55, 0.25, 0.5), belly, 0, 1.75, 1.85));
  eyes(g, 2.15, 1.75, 0.24, 0.12);
  g.add(mesh(cone(0.35, 2.2, 10).rotateX(-1.6), red, 0, 1.6, -2));
  for (const s of [-1, 1]) {
    const w = new THREE.Group();
    w.name = s < 0 ? 'wl' : 'wr';
    w.position.set(s * 0.45, 1.9, 0);
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.6); sh.lineTo(s * 2.4, 0.9); sh.lineTo(s * 1.9, -0.3); sh.lineTo(s * 1.2, 0); sh.lineTo(s * 0.7, -0.6); sh.lineTo(0, -0.4);
    w.add(mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), toon({ color: '#ff9a5a', side: THREE.DoubleSide })));
    g.add(w);
  }
  g.add(noOutline(mesh(cone(0.3, 1.1, 10).rotateX(-Math.PI / 2), glow('#ffb04a', 1.6), 0, 1.75, 2.6)));
  return g;
}
function storm() {
  const g = new THREE.Group();
  const c = mat('#6a6a8a', 0.8), l = mat('#8a8ab0', 0.8);
  for (let i = 0; i < 9; i++) g.add(mesh(sph(1.0 + (i % 3) * 0.3), i % 2 ? c : l, Math.sin(i * 0.7) * 1.9, 6.2 + (i % 2) * 0.4, Math.cos(i * 0.7) * 1.9));
  g.add(mesh(sph(1.6), l, 0, 6.6, 0));
  return g;
}
function pancakes() {
  const g = new THREE.Group();
  g.add(mesh(cyl(1.4, 1.2, 0.12, 24), mat('#ffffff', 0.3), 0, 0.08, 0));
  for (let i = 0; i < 5; i++) g.add(mesh(cyl(1.0, 1.0, 0.2, 22), mat(i % 2 ? '#e8b468' : '#d89a48', 0.7), Math.sin(i * 2) * 0.07, 0.26 + i * 0.22, Math.cos(i * 2) * 0.07));
  g.add(mesh(cyl(0.7, 0.8, 0.08, 18), toon({ color: '#a85a1a', emissive: '#5a2a08', emissiveIntensity: 0.3 }), 0, 1.28, 0));
  g.add(mesh(box(0.35, 0.16, 0.35), mat('#ffe98a', 0.4), 0, 1.4, 0));
  return g;
}
function cart() {
  const g = new THREE.Group();
  const wood = mat('#8a5a2b', 0.85), gold = mat('#f2b544', 0.3, 0.8);
  g.add(mesh(box(1.7, 0.7, 2.4), wood, 0, 0.95, 0));
  g.add(mesh(box(1.85, 0.12, 2.55), gold, 0, 1.33, 0));
  for (const x of [-0.95, 0.95]) for (const z of [-0.75, 0.75]) { const w = mesh(cyl(0.5, 0.5, 0.14, 16).rotateZ(Math.PI / 2), mat('#5a3a1a'), x, 0.5, z); w.name = 'wheel'; g.add(w); }
  const cs = ['#8a2a2a', '#2a4a8a', '#2a6a3a', '#6a3a8a', '#f2b544', '#1a5a6a'];
  for (let i = 0; i < 12; i++) { const b = mesh(box(0.5, 0.7 + (i % 3) * 0.15, 0.2), mat(cs[i % 6], 0.7), -0.5 + (i % 3) * 0.5, 1.7, -0.9 + Math.floor(i / 3) * 0.55); b.rotation.z = Math.sin(i) * 0.12; g.add(b); }
  g.add(mesh(cyl(0.04, 0.04, 2.6, 6), wood, 0, 2.6, -1));
  g.add(mesh(new THREE.PlaneGeometry(1.1, 0.7), toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide }), 0.55, 3.5, -1));
  return g;
}

function letterTex(c: string) {
  return canvasTex(128, 128, (x) => {
    x.fillStyle = '#fff6d0'; x.beginPath(); x.roundRect(8, 8, 112, 112, 20); x.fill();
    x.lineWidth = 8; x.strokeStyle = '#f2a01a'; x.stroke();
    x.fillStyle = '#c8402a'; x.font = '900 92px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(c, 64, 70);
  });
}

interface TV { g: THREE.Group; k: number; tx: number; ty: number; tz: number; yaw: number; seen: boolean; data: number; adjs: number; size: number; fill?: THREE.Mesh; shadow?: THREE.Mesh }

export class Things {
  group = new THREE.Group();
  private list = new Map<number, TV>();
  private tpl = new Map<number, THREE.Group>();
  private letters = new Map<string, THREE.Texture>();

  clear() { this.group.clear(); this.list.clear(); }
  /** Where a thing is now (for lightning and cannon shots). */
  at(id: number) { const v = this.list.get(id); return v ? { x: v.tx, y: v.ty + (v.k === 6 ? 6 : 1.2), z: v.tz } : null; }

  private make(k: number, data: number, adjs: number): THREE.Group {
    if (k === LETTER) {
      const c = String.fromCharCode(data);
      let t = this.letters.get(c);
      if (!t) { t = letterTex(c); this.letters.set(c, t); }
      const g = new THREE.Group();
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
      s.name = 'letter'; s.scale.set(1.5, 1.5, 1); s.position.y = 1.5;
      g.add(s);
      g.add(noOutline(mesh(cyl(0.7, 0.9, 9, 14, ), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.18, depthWrite: false }), 0, 4.5, 0)));
      return g;
    }
    if (k === WELL) return new THREE.Group();
    let t = this.tpl.get(k);
    if (!t) { t = [piano, duck, whale, bees, cannon, dragon, storm, pancakes][k]?.() ?? cart(); this.tpl.set(k, t); }
    const g = t.clone(true);
    // the describing words show as a glowing ring round it, one per word
    ADJS.forEach((a, i) => {
      if (!(adjs & (1 << i)) || k > 7) return;
      const r = [1.5, 0.45, 2.7, 1.1, 1.1, 1.3, 2.4, 1.6][k] + g.children.length * 0.004;
      const ring = noOutline(mesh(new THREE.TorusGeometry(r, 0.07, 6, 28).rotateX(Math.PI / 2), glow(a.color, 1.4), 0, (k === 6 ? 6 : k === 3 || k === 5 ? 1.6 : 0.25) + (i % 3) * 0.16, 0));
      ring.name = 'ring';
      g.add(ring);
    });
    return g;
  }

  set(th: number[]) {
    for (const v of this.list.values()) v.seen = false;
    for (let i = 0; i < th.length; i += TH) {
      const id = th[i], k = th[i + 1], x = th[i + 2] / 100, y = th[i + 3] / 100, z = th[i + 4] / 100, data = th[i + 8], size = th[i + 7] / 100;
      let v = this.list.get(id);
      if (!v) {
        const g = this.make(k, data, th[i + 6]);
        g.position.set(x, y, z);
        v = { g, k, tx: x, ty: y, tz: z, yaw: 0, seen: true, data, adjs: th[i + 6], size };
        if (k === WELL) {
          const ring = noOutline(mesh(new THREE.RingGeometry(size - 0.3, size, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8a8a98', transparent: true, opacity: 0.9, depthWrite: false }), 0, 0.12, 0));
          v.fill = noOutline(mesh(new THREE.CircleGeometry(size - 0.2, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }), 0, 0.1, 0));
          g.add(noOutline(mesh(new THREE.CircleGeometry(size, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#55555f', transparent: true, opacity: 0.45, depthWrite: false }), 0, 0.08, 0)), ring, v.fill);
        }
        if (k === 0 || k === 2) {
          v.shadow = noOutline(mesh(new THREE.CircleGeometry(k === 2 ? 5.2 : 2.8, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#14141e', transparent: true, opacity: 0.35, depthWrite: false }), x, y + 0.1, z));
          v.shadow.scale.setScalar(size);
          this.group.add(v.shadow);
        }
        this.list.set(id, v);
        this.group.add(g);
      }
      v.seen = true; v.tx = x; v.ty = y; v.tz = z; v.yaw = th[i + 5] / 100; v.data = data;
    }
    for (const [id, v] of this.list) if (!v.seen) { v.g.removeFromParent(); v.shadow?.removeFromParent(); this.list.delete(id); }
  }

  frame(dt: number, t: number) {
    const f = Math.min(1, dt * 14);
    for (const v of this.list.values()) {
      const g = v.g, p = g.position;
      const ox = p.x, oz = p.z;
      p.x += (v.tx - p.x) * f; p.z += (v.tz - p.z) * f;
      let y = v.ty;
      if (v.k === LETTER) { g.children[0].position.y = 1.5 + Math.sin(t * 3 + v.data) * 0.2; p.y = y; continue; }
      if (v.k === WELL) {
        p.y = y;
        const k = v.data / 100;
        v.fill!.scale.set(Math.max(0.02, k), 1, Math.max(0.02, k));
        (v.fill!.material as THREE.MeshBasicMaterial).color.setHSL((t * 0.12 + k) % 1, 0.8, 0.62);
        continue;
      }
      g.rotation.y = v.yaw;
      const s = v.k === CART ? 1 : v.size;
      if (v.k === 0 || v.k === 2) { y += (v.data / 100) ** 1.5 * 16; g.rotation.z = (v.data / 100) * 0.7; }
      if (v.k === 7 || v.k === 4) g.scale.setScalar(s * (1 - v.data / 100));
      else g.scale.setScalar(s);
      if (v.k === 1) { y += Math.abs(Math.sin(t * 9 + g.id)) * 0.25; g.rotation.z = Math.sin(t * 9 + g.id) * 0.2; }
      p.y += (y - p.y) * Math.min(1, dt * 20);
      let n = 0;
      for (const c of g.children) {
        if (c.name === 'bee') { const a = t * (3 + (n % 3)) + n * 2.1; c.position.set(Math.sin(a) * (0.6 + (n % 4) * 0.25), 1.2 + Math.sin(a * 1.3 + n) * 0.6, Math.cos(a) * (0.6 + (n % 4) * 0.25)); c.rotation.y = a + Math.PI / 2; n++; }
        else if (c.name === 'wl') c.rotation.z = Math.sin(t * 14) * 0.6;
        else if (c.name === 'wr') c.rotation.z = -Math.sin(t * 14) * 0.6;
        else if (c.name === 'tail') c.rotation.x = Math.sin(t * 8) * 0.4;
        else if (c.name === 'ring') c.rotation.y = t * 2;
        else if (c.name === 'wheel') c.rotation.x += Math.hypot(p.x - ox, p.z - oz) * 2;
      }
    }
  }
}
