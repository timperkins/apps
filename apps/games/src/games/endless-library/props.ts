// Everything standing in the worlds of the Endless Library, one builder per kind (see world.ts for where they go).
// Each kind is built once and cloned, so a forest of pines shares one set of shapes.
import * as THREE from 'three';
import { canvasTex, glow, mat, mesh, paper, toon } from './models';
import { candyStripes, starShape } from './page-models';

const sph = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const cone = (r: number, h: number, n = 12) => new THREE.ConeGeometry(r, h, n);

const BOOK_COLORS = ['#8a2a2a', '#2a4a8a', '#2a6a3a', '#6a3a8a', '#a8743a', '#3a3a5a', '#8a5a2a', '#1a5a6a', '#a83a5a', '#4a6a2a'];

function spineTex() {
  return canvasTex(64, 256, (c) => {
    let y = 0, i = 0;
    while (y < 256) {
      const h = 18 + ((i * 37) % 22);
      c.fillStyle = BOOK_COLORS[(i * 7) % BOOK_COLORS.length];
      c.fillRect(0, y, 64, h - 2);
      c.fillStyle = 'rgba(242,181,68,.7)';
      c.fillRect(0, y + 3, 64, 2); c.fillRect(0, y + h - 7, 64, 2);
      y += h; i++;
    }
  });
}
let spines: THREE.Texture | null = null;
const spineMat = () => { spines ??= spineTex(); return toon({ map: spines }); };

function bookStack(n: number, seed: number) {
  const g = new THREE.Group();
  let y = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.9 + ((seed + i * 13) % 5) * 0.12, h = 0.16 + ((seed + i * 7) % 3) * 0.05;
    const b = mesh(box(w, h, w * 0.72), mat(BOOK_COLORS[(seed + i * 3) % BOOK_COLORS.length]), 0, y + h / 2, 0);
    b.rotation.y = ((seed * 31 + i * 17) % 10) * 0.12;
    g.add(b);
    g.add(mesh(box(w * 0.96, h * 0.8, w * 0.7), mat('#f4ecd8'), 0.03, y + h / 2, 0).rotateY(b.rotation.y));
    y += h;
  }
  return g;
}

function tree(leafC: string, trunkC = '#7a5232', h = 2.6, r = 1.4) {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.18, 0.28, h, 8), mat(trunkC), 0, h / 2, 0));
  const leaf = mat(leafC, 0.8);
  g.add(mesh(sph(r, 12, 10), leaf, 0, h + r * 0.5, 0));
  g.add(mesh(sph(r * 0.75, 12, 10), leaf, r * 0.6, h + r * 0.2, 0.2));
  g.add(mesh(sph(r * 0.7, 12, 10), leaf, -r * 0.55, h + r * 0.3, -0.3));
  return g;
}

/** A building shaped like a giant standing book, with a door and windows, like Hearthpage in the pictures. */
function bookhouse(seed: number) {
  const g = new THREE.Group();
  const c = BOOK_COLORS[seed % BOOK_COLORS.length];
  const w = 4.6, h = 7 + (seed % 3), d = 3.2;
  g.add(mesh(box(w, h, d), mat(c, 0.8), 0, h / 2, 0));
  g.add(mesh(box(w - 0.3, h - 0.4, d + 0.08), mat('#f4ecd8', 0.9), 0.18, h / 2, 0).translateX(-0.3));
  g.add(mesh(box(w + 0.1, h + 0.05, 0.3), mat(c, 0.8), 0, h / 2, d / 2));
  for (const y of [0.8, h - 0.8]) g.add(mesh(box(w + 0.12, 0.18, 0.32), mat('#f2b544', 0.3, 0.8), 0, y, d / 2 + 0.02));
  const door = mesh(box(1.1, 1.9, 0.1), mat('#6a3a1a'), 0, 0.95, d / 2 + 0.2);
  g.add(door);
  g.add(mesh(sph(0.06), mat('#f2b544', 0.3, 0.8), 0.38, 0.95, d / 2 + 0.27));
  for (const [x, y] of [[-1.3, 3.2], [1.3, 3.2], [0, 5]]) {
    g.add(mesh(box(0.8, 1.0, 0.08), glow('#ffd88a', 0.8), x, y, d / 2 + 0.17));
    g.add(mesh(box(0.92, 0.1, 0.1), mat('#6a3a1a'), x, y + 0.55, d / 2 + 0.2));
  }
  for (let i = 0; i < 5; i++) g.add(mesh(sph(0.22, 8, 6), mat(['#ff6fb4', '#ffd23a', '#9a6aff', '#ffffff'][i % 4]), -1.8 + i * 0.9, 0.25, d / 2 + 0.6));
  const vine = mat('#3a8a3a', 0.8);
  for (let i = 0; i < 6; i++) g.add(mesh(sph(0.3, 8, 6), vine, w / 2 - 0.1, 1 + i * 1.0, d / 2 - 0.2 - (i % 2) * 0.5));
  return g;
}

function saloon(seed: number) {
  const g = new THREE.Group();
  const wood = mat(seed % 2 ? '#a8743a' : '#8a5a2b', 0.9), dark = mat('#5a3a1a', 0.9);
  g.add(mesh(box(5, 3.6, 4.4), wood, 0, 1.8, 0));
  g.add(mesh(box(5.4, 1.4, 0.25), wood, 0, 4.2, 2.1)); // the tall false front
  g.add(mesh(box(5.6, 0.2, 1.6), dark, 0, 2.6, 2.9));
  for (const x of [-2.5, 2.5]) g.add(mesh(cyl(0.08, 0.08, 2.6, 6), dark, x, 1.3, 3.6));
  g.add(mesh(box(1.2, 1.8, 0.1), dark, 0, 0.9, 2.25));
  for (const x of [-1.6, 1.6]) g.add(mesh(box(0.9, 0.8, 0.1), glow('#ffcc7a', 0.5), x, 1.7, 2.25));
  g.add(mesh(box(3.6, 0.6, 0.08), mat('#f4e0b0'), 0, 4.2, 2.26));
  return g;
}

function mesa(seed: number) {
  const g = new THREE.Group();
  const cs = ['#c86a3a', '#d8844a', '#b85a32', '#e8a060'];
  let y = 0;
  for (let i = 0; i < 4; i++) {
    const r = 4 - i * 0.6 + ((seed + i) % 3) * 0.3, h = 2.4 + ((seed * 3 + i) % 3) * 0.6;
    g.add(mesh(cyl(r * 0.92, r, h, 9), mat(cs[(seed + i) % cs.length], 0.95), ((seed + i) % 2) * 0.3, y + h / 2, 0));
    y += h;
  }
  return g;
}

function ship() {
  const g = new THREE.Group();
  const hull = mat('#c8ccd4', 0.4, 0.7), dark = mat('#5a5f6a', 0.5, 0.6);
  const body = mesh(cyl(2.2, 2.6, 14, 16).rotateZ(Math.PI / 2), hull, 0, 2.2, 0);
  body.rotation.y = 0.15;
  body.rotation.x = 0.12;
  g.add(body);
  g.add(mesh(cone(2.2, 3.5, 16).rotateZ(-Math.PI / 2), hull, 8.6, 2.6, 0.9));
  for (let i = 0; i < 5; i++) g.add(mesh(box(0.8, 0.5, 0.1), glow('#7ad8ff', 1), -4 + i * 2, 3.2, 2.35));
  g.add(mesh(box(3, 0.2, 5), dark, -5, 1.5, 2.4).rotateX(0.4));
  g.add(mesh(box(3, 0.2, 5), dark, -5, 1.5, -2.4).rotateX(-0.4));
  g.add(mesh(cyl(1.4, 1.8, 1.6, 12).rotateZ(Math.PI / 2), dark, -7.6, 2.2, 0));
  g.add(mesh(sph(1.2), glow('#ff7a2a', 0.8), -8.4, 2.2, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(box(1 + (i % 3) * 0.4, 0.5, 0.8), dark, Math.sin(i * 2) * 5, 0.25, Math.cos(i * 2) * 4));
  return g;
}

function watertower() {
  const g = new THREE.Group();
  const wood = mat('#8a5a2b', 0.9);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(mesh(cyl(0.12, 0.12, 5, 6), wood, x, 2.5, z));
  g.add(mesh(cyl(1.6, 1.6, 2.4, 14), mat('#a8743a', 0.9), 0, 6.2, 0));
  g.add(mesh(cone(1.8, 1, 14), mat('#6a3a1a'), 0, 7.9, 0));
  return g;
}

function cactusProp() {
  const g = new THREE.Group();
  const green = mat('#4aa85a', 0.8);
  g.add(mesh(new THREE.CapsuleGeometry(0.32, 1.6, 4, 10), green, 0, 1.1, 0));
  g.add(mesh(new THREE.CapsuleGeometry(0.18, 0.6, 4, 8), green, 0.45, 1.3, 0));
  g.add(mesh(new THREE.CapsuleGeometry(0.16, 0.5, 4, 8), green, -0.42, 1.0, 0));
  g.add(mesh(sph(0.12, 8, 6), mat('#ff6fb4'), 0, 2.05, 0));
  return g;
}

function rock(c: string) {
  const g = new THREE.Group();
  const m = mat(c, 0.95);
  g.add(mesh(new THREE.DodecahedronGeometry(0.9, 0).scale(1, 0.7, 1), m, 0, 0.4, 0));
  g.add(mesh(new THREE.DodecahedronGeometry(0.5, 0), m, 0.7, 0.25, 0.3));
  return g;
}

function pine() {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.14, 0.2, 1.2, 6), mat('#6a4a2a'), 0, 0.6, 0));
  const leaf = mat('#2a6a4a', 0.8), snow = mat('#ffffff', 0.6);
  for (let i = 0; i < 3; i++) {
    g.add(mesh(cone(1.3 - i * 0.32, 1.5, 10), leaf, 0, 1.4 + i * 0.85, 0));
    g.add(mesh(cone(1.0 - i * 0.28, 0.5, 10), snow, 0, 1.95 + i * 0.85, 0));
  }
  return g;
}

function icetower() {
  const g = new THREE.Group();
  const ice = toon({ color: '#c8e4f8', emissive: '#5a8ab8', emissiveIntensity: 0.15 }), roof = mat('#4a6ab8', 0.6);
  g.add(mesh(cyl(2.4, 2.8, 9, 12), ice, 0, 4.5, 0));
  g.add(mesh(cone(3, 4, 12), roof, 0, 11, 0));
  for (let i = 0; i < 8; i++) { const a = i * 0.785; g.add(mesh(box(0.8, 0.9, 0.5), ice, Math.sin(a) * 2.4, 9.2, Math.cos(a) * 2.4).rotateY(a)); }
  for (const y of [3, 6]) g.add(mesh(box(0.7, 1.2, 0.2), glow('#ffd88a', 0.6), 0, y, 2.5));
  g.add(mesh(cyl(0.05, 0.05, 2, 6), mat('#ccc'), 0, 13.5, 0));
  g.add(mesh(box(1, 0.6, 0.04), mat('#c62828'), 0.5, 14, 0));
  return g;
}

function crystal() {
  const g = new THREE.Group();
  const m = glow('#9ae8ff', 0.5);
  for (let i = 0; i < 4; i++) {
    const c = mesh(new THREE.OctahedronGeometry(0.5, 0).scale(0.5, 1.6, 0.5), m, Math.sin(i * 1.7) * 0.4, 0.7, Math.cos(i * 1.7) * 0.4);
    c.rotation.z = Math.sin(i * 2) * 0.4;
    g.add(c);
  }
  return g;
}

function snowman() {
  const g = new THREE.Group();
  const snow = mat('#ffffff', 0.7);
  g.add(mesh(sph(0.6), snow, 0, 0.55, 0));
  g.add(mesh(sph(0.45), snow, 0, 1.4, 0));
  g.add(mesh(sph(0.32), snow, 0, 2.05, 0));
  g.add(mesh(cone(0.06, 0.35, 8).rotateX(Math.PI / 2), mat('#f08a3a'), 0, 2.05, 0.45));
  for (const s of [-1, 1]) g.add(mesh(sph(0.04), mat('#1a1a1a'), s * 0.1, 2.15, 0.28));
  g.add(mesh(cyl(0.22, 0.22, 0.35, 12), mat('#1a1a1a'), 0, 2.45, 0));
  g.add(mesh(new THREE.TorusGeometry(0.34, 0.06, 6, 16).rotateX(Math.PI / 2), mat('#e0443c'), 0, 1.75, 0));
  return g;
}

function bigtree(seed: number) {
  const g = new THREE.Group();
  const trunk = mat('#6a4a2a', 0.9);
  g.add(mesh(cyl(0.5, 0.9, 7, 10), trunk, 0, 3.5, 0));
  for (let i = 0; i < 4; i++) { const r = mesh(cyl(0.12, 0.35, 2, 6), trunk, Math.sin(i * 1.6) * 0.8, 0.5, Math.cos(i * 1.6) * 0.8); r.rotation.z = Math.sin(i * 1.6) * 0.6; r.rotation.x = Math.cos(i * 1.6) * -0.6; g.add(r); }
  const leaf = mat(seed % 2 ? '#2a8a3a' : '#3a9a4a', 0.8);
  for (let i = 0; i < 5; i++) g.add(mesh(sph(2.0 - (i % 2) * 0.4, 12, 10), leaf, Math.sin(i * 1.3) * 1.6, 7.2 + (i % 3) * 0.7, Math.cos(i * 1.3) * 1.6));
  const vine = mat('#4aa83a', 0.8);
  for (let i = 0; i < 4; i++) g.add(mesh(cyl(0.04, 0.04, 3, 4), vine, Math.sin(i * 1.6 + 0.5) * 2.4, 5.5, Math.cos(i * 1.6 + 0.5) * 2.4));
  return g;
}

function ruin() {
  const g = new THREE.Group();
  const stone = mat('#8a9a7a', 0.95), moss = mat('#4a8a3a', 0.9);
  g.add(mesh(box(1.2, 0.4, 1.2), stone, 0, 0.2, 0));
  g.add(mesh(cyl(0.45, 0.5, 2.6, 10), stone, 0, 1.7, 0));
  g.add(mesh(box(1.1, 0.35, 1.1), stone, 0, 3.15, 0));
  g.add(mesh(sph(0.4, 8, 6).scale(1.4, 0.4, 1.4), moss, 0, 3.4, 0));
  return g;
}

function fern() {
  const g = new THREE.Group();
  const m = mat('#3aa84a', 0.8, 0, { side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const f = mesh(new THREE.PlaneGeometry(0.35, 1.3).translate(0, 0.65, 0), m);
    f.rotation.set(-0.7, i * 1.05, 0);
    g.add(f);
  }
  return g;
}

function stonehead() {
  const g = new THREE.Group();
  const stone = mat('#7a8a7a', 0.95), moss = mat('#4a8a3a', 0.9);
  g.add(mesh(box(2.6, 3.6, 2.4), stone, 0, 1.8, 0));
  g.add(mesh(box(2.8, 0.6, 2.6), stone, 0, 3.8, 0));
  for (const s of [-1, 1]) g.add(mesh(box(0.6, 0.35, 0.2), mat('#3a4a3a'), s * 0.6, 2.6, 1.22));
  g.add(mesh(box(0.5, 1.0, 0.5), stone, 0, 1.9, 1.35));
  g.add(mesh(box(1.4, 0.25, 0.2), mat('#3a4a3a'), 0, 1.0, 1.22));
  g.add(mesh(sph(1.2, 10, 8).scale(1.2, 0.3, 1.1), moss, 0, 4.1, 0));
  return g;
}

function waterfall() {
  const g = new THREE.Group();
  const cliff = mat('#6a7a6a', 0.95);
  g.add(mesh(box(16, 16, 6), cliff, 0, 8, -3));
  const t = canvasTex(64, 256, (c) => {
    c.fillStyle = '#9ae0ff'; c.fillRect(0, 0, 64, 256);
    c.fillStyle = 'rgba(255,255,255,.7)';
    for (let i = 0; i < 40; i++) c.fillRect((i * 23) % 64, (i * 41) % 256, 3, 30);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const water = mesh(new THREE.PlaneGeometry(4, 16), toon({ map: t, emissive: '#5ac0ff', emissiveIntensity: 0.3, transparent: true, opacity: 0.92 }), 0, 8, 0.05);
  water.name = 'falls';
  g.add(water);
  g.add(mesh(cyl(4, 4.5, 0.3, 20), toon({ color: '#5ac0e8', emissive: '#2a8ab8', emissiveIntensity: 0.25 }), 0, 0.1, 3));
  for (let i = 0; i < 8; i++) g.add(mesh(sph(0.6, 8, 6), mat('#ffffff', 0.5), Math.sin(i) * 1.8, 0.4, 1.5 + Math.cos(i) * 0.8));
  for (let i = 0; i < 6; i++) g.add(mesh(sph(1.4, 10, 8), mat('#2a8a3a', 0.8), -7 + i * 2.8, 16, -1 + (i % 2)));
  return g;
}

function greytower(seed: number) {
  const g = new THREE.Group();
  const grey = mat('#cfcac0', 0.9), dark = mat('#a8a49a', 0.9);
  const h = 6 + (seed % 3) * 2;
  g.add(mesh(cyl(1.8, 2.2, h, 10), grey, 0, h / 2, 0));
  g.add(mesh(cone(2.2, 3, 10), dark, 0, h + 1.5, 0));
  // the Blank has rubbed out a bite of it
  g.add(mesh(sph(1.4, 10, 8), toon({ color: '#ffffff', map: paper() }), 1.4, h * 0.7, 0.6));
  return g;
}

function pagepile(seed: number) {
  const g = new THREE.Group();
  const m = toon({ color: '#f6f1e2', map: paper(), side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const p = mesh(new THREE.PlaneGeometry(0.9, 1.2), m, Math.sin(i * 2 + seed) * 0.5, 0.05 + i * 0.07, Math.cos(i * 2 + seed) * 0.5);
    p.rotation.set(-Math.PI / 2 + Math.sin(i) * 0.3, 0, i * 0.8);
    g.add(p);
  }
  const c = mesh(new THREE.DodecahedronGeometry(0.4, 0), m, 0.3, 0.4, -0.2);
  g.add(c);
  return g;
}

function inkpool() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CircleGeometry(1.6, 20).rotateX(-Math.PI / 2), toon({ color: '#14141e', emissive: '#1a1a40', emissiveIntensity: 0.3 }), 0, 0.03, 0));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.CircleGeometry(0.4, 10).rotateX(-Math.PI / 2), toon({ color: '#14141e' }), Math.sin(i * 1.6) * 1.9, 0.03, Math.cos(i * 1.6) * 1.9));
  return g;
}

function fountain() {
  const g = new THREE.Group();
  const stone = mat('#b8b0a0', 0.9), water = toon({ color: '#6ad0f0', emissive: '#2a9ad8', emissiveIntensity: 0.3 });
  g.add(mesh(cyl(2.6, 2.8, 0.7, 24), stone, 0, 0.35, 0));
  g.add(mesh(cyl(2.3, 2.3, 0.1, 24), water, 0, 0.65, 0));
  g.add(mesh(cyl(0.35, 0.5, 1.6, 12), stone, 0, 1.4, 0));
  g.add(mesh(cyl(1.2, 0.9, 0.3, 18), stone, 0, 2.2, 0));
  g.add(mesh(cyl(1.0, 1.0, 0.08, 18), water, 0, 2.35, 0));
  g.add(mesh(sph(0.35, 10, 8), water, 0, 2.8, 0));
  // an open stone book on top
  for (const s of [-1, 1]) { const p = mesh(box(0.6, 0.06, 0.8), mat('#e8e0d0'), s * 0.32, 3.05, 0); p.rotation.z = s * 0.25; g.add(p); }
  return g;
}

function stall() {
  const g = new THREE.Group();
  const wood = mat('#8a5a2b', 0.9);
  g.add(mesh(box(3, 1, 1.2), wood, 0, 0.5, 0));
  for (const x of [-1.4, 1.4]) g.add(mesh(cyl(0.08, 0.08, 2.6, 6), wood, x, 1.3, -0.5));
  const t = canvasTex(64, 16, (c) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#6fb6ff'; c.fillRect(i * 8, 0, 8, 16); } });
  g.add(mesh(box(3.4, 0.12, 1.8), toon({ map: t }), 0, 2.65, -0.1).rotateX(0.18));
  g.add(bookStack(3, 2).translateX(-0.8).translateY(1));
  g.add(mesh(sph(0.16, 10, 8), glow('#4a7aff', 1), 0.3, 1.18, 0));
  g.add(mesh(sph(0.16, 10, 8), glow('#ff6fb4', 1), 0.8, 1.18, 0));
  g.add(mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.12, 0.5), new THREE.Vector2(0.03, 1.0), new THREE.Vector2(-0.06, 0.5)]), { depth: 0.01, bevelEnabled: false }), mat('#f2b544'), 1.2, 1.0, 0));
  return g;
}

function lamp(warm = '#ffd88a') {
  const g = new THREE.Group();
  const iron = mat('#2a2a3a', 0.5, 0.6);
  g.add(mesh(cyl(0.06, 0.1, 2.8, 8), iron, 0, 1.4, 0));
  g.add(mesh(box(0.34, 0.44, 0.34), iron, 0, 2.95, 0));
  g.add(mesh(box(0.26, 0.34, 0.26), glow(warm, 1.6), 0, 2.95, 0));
  g.add(mesh(cone(0.28, 0.25, 4).rotateY(Math.PI / 4), iron, 0, 3.3, 0));
  return g;
}

function globe() {
  const g = new THREE.Group();
  const gold = mat('#c8963a', 0.3, 0.8);
  g.add(mesh(cyl(0.5, 0.7, 0.3, 12), gold, 0, 0.15, 0));
  g.add(mesh(cyl(0.08, 0.1, 1.2, 8), gold, 0, 0.8, 0));
  const t = canvasTex(128, 64, (c) => { c.fillStyle = '#3a6aa8'; c.fillRect(0, 0, 128, 64); c.fillStyle = '#c8a86a'; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse((i * 37) % 128, (i * 19) % 64, 12, 8, i, 0, Math.PI * 2); c.fill(); } });
  g.add(mesh(sph(0.75, 20, 14), toon({ map: t }), 0, 2.0, 0));
  g.add(mesh(new THREE.TorusGeometry(0.85, 0.04, 6, 30), gold, 0, 2.0, 0).rotateZ(0.4));
  return g;
}

function candles() {
  const g = new THREE.Group();
  const wax = mat('#f4ecd8', 0.7);
  g.add(mesh(cyl(0.5, 0.6, 0.9, 10), mat('#6a4a2a'), 0, 0.45, 0));
  for (let i = 0; i < 4; i++) {
    const x = Math.sin(i * 1.57) * 0.25, z = Math.cos(i * 1.57) * 0.25, h = 0.3 + (i % 2) * 0.2;
    g.add(mesh(cyl(0.07, 0.07, h, 8), wax, x, 0.9 + h / 2, z));
    g.add(mesh(sph(0.05, 6, 4).scale(1, 1.8, 1), glow('#ffb04a', 2.5), x, 0.98 + h, z));
  }
  return g;
}

function lantern() {
  const g = new THREE.Group();
  const gold = mat('#f2b544', 0.3, 0.8), stone = mat('#8a7a6a', 0.9);
  g.add(mesh(cyl(1.4, 1.7, 0.8, 16), stone, 0, 0.4, 0));
  g.add(mesh(cyl(0.4, 0.6, 1.6, 12), stone, 0, 1.6, 0));
  for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) g.add(mesh(box(0.1, 1.5, 0.1), gold, x, 3.2, z));
  g.add(mesh(box(1.2, 0.15, 1.2), gold, 0, 2.45, 0));
  g.add(mesh(cone(0.95, 0.8, 4).rotateY(Math.PI / 4), gold, 0, 4.4, 0));
  const core = mesh(sph(0.42, 16, 12), glow('#ffd88a', 3), 0, 3.2, 0);
  core.name = 'core';
  g.add(core);
  return g;
}

function drum() {
  const g = new THREE.Group();
  g.add(mesh(cyl(1.0, 1.0, 1.3, 16), mat('#8a2a2a'), 0, 0.9, 0));
  g.add(mesh(cyl(1.02, 1.02, 0.08, 16), mat('#f4ecd8'), 0, 1.58, 0));
  for (const s of [-1, 1]) {
    g.add(mesh(cyl(0.05, 0.05, 3.2, 6), mat('#5a3a1a'), s * 1.5, 1.6, -0.6));
    g.add(mesh(box(0.9, 1.4, 0.04), mat('#c62828'), s * 1.5 + s * 0.45, 2.5, -0.6));
  }
  return g;
}

function tumbleweed() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.IcosahedronGeometry(0.5, 1), mat('#b8945a', 0.9, 0, { wireframe: true }), 0, 0.5, 0));
  return g;
}

function flowerbed() {
  const g = new THREE.Group();
  g.add(mesh(cyl(1.1, 1.2, 0.3, 14), mat('#8a7a6a'), 0, 0.15, 0));
  g.add(mesh(cyl(1.0, 1.0, 0.05, 14), mat('#4a2e1a'), 0, 0.31, 0));
  const cs = ['#ff6fb4', '#ffd23a', '#9a6aff', '#ffffff', '#ff7a4a'];
  for (let i = 0; i < 9; i++) g.add(mesh(sph(0.14, 8, 6), mat(cs[i % cs.length]), Math.sin(i * 2.1) * 0.7, 0.45, Math.cos(i * 2.1) * 0.7));
  return g;
}

// ---------- the Sugar Pages ----------
function cake() {
  const g = new THREE.Group();
  const cs = ['#e8b468', '#ff9ac8', '#a85a3a'];
  for (let i = 0; i < 3; i++) {
    const r = 5 - i * 1.4, y = 1.3 + i * 2.6;
    g.add(mesh(cyl(r, r, 2.4, 28), mat(cs[i], 0.8), 0, y, 0));
    g.add(mesh(cyl(r + 0.15, r + 0.15, 0.5, 28), mat('#fff8ec', 0.6), 0, y + 1.2, 0));
    for (let k = 0; k < 14; k++) g.add(mesh(sph(0.34, 8, 6), mat('#fff8ec', 0.6), Math.sin(k * 0.449) * (r + 0.1), y + 0.85, Math.cos(k * 0.449) * (r + 0.1)));
  }
  for (let i = 0; i < 5; i++) { const x = Math.sin(i * 1.257) * 1.2, z = Math.cos(i * 1.257) * 1.2; g.add(mesh(cyl(0.12, 0.12, 1.3, 8), candyStripes(), x, 8.6, z)); g.add(mesh(sph(0.14, 6, 4).scale(1, 1.8, 1), glow('#ffb04a', 2.5), x, 9.45, z)); }
  return g;
}
function cane() {
  const g = new THREE.Group();
  g.add(mesh(cyl(0.22, 0.22, 3.2, 12), candyStripes(), 0, 1.6, 0));
  g.add(mesh(new THREE.TorusGeometry(0.6, 0.22, 10, 18, Math.PI), candyStripes(), 0.6, 3.2, 0));
  return g;
}
function lolly(seed: number) {
  const g = new THREE.Group();
  const c = ['#5ac8ff', '#ff6fb4', '#ffd23a', '#8ae05a'][seed % 4];
  const t = canvasTex(128, 128, (x) => {
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = c; x.lineWidth = 11; x.beginPath();
    for (let i = 0; i < 90; i++) { const a = i * 0.25, r = i * 0.72; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
    x.stroke();
  });
  g.add(mesh(cyl(0.09, 0.09, 2.6, 8), mat('#fff8ec'), 0, 1.3, 0));
  g.add(mesh(cyl(0.95, 0.95, 0.3, 26).rotateX(Math.PI / 2), toon({ map: t }), 0, 3.2, 0));
  return g;
}
function gumdrop(seed: number) {
  const c = ['#e8405a', '#5ac84a', '#9a6aff', '#ff9a3a'][seed % 4];
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.3, 1), toon({ color: c, emissive: c, emissiveIntensity: 0.2 })));
  return g;
}
function sprinkles() {
  const g = new THREE.Group();
  const cs = ['#ff6fb4', '#5ac8ff', '#ffd23a', '#8ae05a', '#9a6aff'];
  for (let i = 0; i < 9; i++) { const s = mesh(new THREE.CapsuleGeometry(0.07, 0.32, 3, 6).rotateZ(Math.PI / 2), mat(cs[i % 5], 0.5), Math.sin(i * 2.4) * (0.4 + i * 0.12), 0.07, Math.cos(i * 2.4) * (0.4 + i * 0.12)); s.rotation.y = i * 1.7; g.add(s); }
  return g;
}

// ---------- the Paper Moon ----------
function crater() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(1.1, 0.28, 8, 24).rotateX(Math.PI / 2).scale(1, 0.6, 1), mat('#b4aed0', 0.9), 0, 0.02, 0));
  g.add(mesh(new THREE.CircleGeometry(1.05, 24).rotateX(-Math.PI / 2), mat('#8a84ac', 0.9), 0, 0.05, 0));
  return g;
}
function rocket() {
  const g = new THREE.Group();
  const red = mat('#e0304a', 0.4), white = mat('#eef0f8', 0.4, 0.3);
  g.add(mesh(cyl(1.3, 1.6, 5, 18), white, 0, 3.4, 0));
  g.add(mesh(cone(1.32, 2.4, 18), red, 0, 7.1, 0));
  g.add(mesh(cyl(1.62, 1.62, 0.4, 18), red, 0, 1.4, 0));
  g.add(mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 20), mat('#f2b544', 0.3, 0.8), 0, 4.4, 1.38));
  g.add(mesh(sph(0.5).scale(1, 1, 0.3), glow('#8ad8ff', 0.6), 0, 4.4, 1.36));
  for (let i = 0; i < 3; i++) { const f = mesh(box(0.2, 2.2, 1.5), red, Math.sin(i * 2.09) * 1.9, 1.2, Math.cos(i * 2.09) * 1.9); f.rotation.y = i * 2.09; g.add(f); }
  return g;
}
function nightlamp() {
  const g = new THREE.Group();
  g.add(mesh(cyl(1, 1.2, 0.4, 18), mat('#5a7ad8', 0.6), 0, 0.2, 0));
  g.add(mesh(cyl(0.14, 0.14, 5, 8), mat('#5a7ad8', 0.6), 0, 2.6, 0));
  g.add(mesh(sph(1.3, 20, 14), toon({ color: '#fff4c0', emissive: '#ffe08a', emissiveIntensity: 1.1 }), 0, 6, 0));
  return g;
}
function foldstar(seed: number) {
  const g = new THREE.Group();
  const s = starShape(0.9, 0.25, ['#ffe66a', '#8ad8ff', '#ff9ac8', '#c8b8ff'][seed % 4], 0.5);
  s.position.y = 0.85; s.rotation.z = 0.2;
  g.add(s);
  return g;
}

const templates = new Map<string, THREE.Group>();
function build(k: string, seed: number): THREE.Group {
  switch (k) {
    case 'lantern': return lantern();
    case 'globe': return globe();
    case 'candles': return candles();
    case 'bookpile': return bookStack(5, seed);
    case 'drum': return drum();
    case 'fountain': return fountain();
    case 'stall': return stall();
    case 'bookhouse': return bookhouse(seed);
    case 'lamp': return lamp();
    case 'tree': return tree('#4aa84a');
    case 'flowerbed': return flowerbed();
    case 'ship': return ship();
    case 'watertower': return watertower();
    case 'saloon': return saloon(seed);
    case 'mesa': return mesa(seed);
    case 'cactus': return cactusProp();
    case 'rock': return rock('#a8846a');
    case 'tumbleweed': return tumbleweed();
    case 'icetower': return icetower();
    case 'pine': return pine();
    case 'snowrock': return rock('#d8e4f0');
    case 'crystal': return crystal();
    case 'snowman': return snowman();
    case 'waterfall': return waterfall();
    case 'stonehead': return stonehead();
    case 'bigtree': return bigtree(seed);
    case 'ruin': return ruin();
    case 'fern': return fern();
    case 'cake': return cake();
    case 'cane': return cane();
    case 'lolly': return lolly(seed);
    case 'gumdrop': return gumdrop(seed);
    case 'sprinkles': return sprinkles();
    case 'crater': return crater();
    case 'rocket': return rocket();
    case 'nightlamp': return nightlamp();
    case 'foldstar': return foldstar(seed);
    case 'moonrock': return rock('#a8a4c0');
    case 'greytower': return greytower(seed);
    case 'pagepile': return pagepile(seed);
    case 'inkpool': return inkpool();
    default: return new THREE.Group();
  }
}

/** A copy of a prop. A few kinds come in a handful of versions (houses, mesas...) picked by seed. */
export function buildProp(k: string, seed: number): THREE.Group {
  const variants = ['bookhouse', 'saloon', 'mesa', 'bookpile', 'bigtree', 'greytower', 'pagepile', 'lolly', 'gumdrop', 'foldstar'].includes(k) ? 4 : 1;
  const key = `${k}:${seed % variants}`;
  let t = templates.get(key);
  if (!t) { t = build(k, seed % variants); templates.set(key, t); }
  return t.clone(true);
}

export { bookStack, lamp, tree, spineMat, BOOK_COLORS };
