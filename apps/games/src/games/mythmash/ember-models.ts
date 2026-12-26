// Models for the Ember Hall under the academy: its monsters, the Cinder Warden, the First Flame, and the furniture.
import * as THREE from 'three';
import { basicMat, buildGuardian, buildShade, buildThornling, glowMat, iconTex, kindMat, mat, mesh, textTex, toon, type Monster } from './models';

/** Swaps the colours on a copy of one of the other monsters. */
function repaint(m: Monster, pick: (hex: string, mt: THREE.Material) => THREE.Material | null) {
  m.root.traverse((o) => {
    const h = o as THREE.Mesh;
    if (!h.isMesh) return;
    const mt = h.material as THREE.MeshToonMaterial;
    const to = pick(mt.color ? `#${mt.color.getHexString()}` : '', mt);
    if (to) h.material = to;
  });
  return m;
}

const coal = () => mat('#2e2422', 0.9), iron = () => mat('#6a625e', 0.4, 0.8), hot = () => glowMat('#ff6a1a', 1.8);

export function buildCinderling() {
  const m = buildThornling(), body = coal(), spikes = hot();
  repaint(m, (hex) => (hex === '#5aa83a' || hex === '#3a7a28' ? body : hex === '#8a6a2a' ? spikes : null));
  const f = mesh(new THREE.ConeGeometry(0.2, 0.55, 8), basicMat('#ffb030', 0.85), 0, 0.6, 0);
  f.name = 'flame';
  m.body.add(f);
  return m;
}

export function buildAshMage() {
  const m = buildShade(), cloak = toon({ color: '#5a4a48' });
  repaint(m, (_, mt) => (mt.transparent && (mt as THREE.MeshToonMaterial).emissive && mt.opacity > 0.9 ? cloak : mt.transparent && mt.opacity < 0.5 ? basicMat('#ff7a2a', 0.3) : null));
  const hat = mesh(new THREE.ConeGeometry(0.3, 0.7, 12), mat('#3a2c2c', 0.8), 0, 0.45, -0.05);
  hat.rotation.x = -0.25;
  m.head.add(hat, mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.03, 18), mat('#3a2c2c', 0.8), 0, 0.17, 0));
  m.arms[1].add(mesh(new THREE.SphereGeometry(0.15, 10, 8), hot(), 0, -0.62, 0.05));
  return m;
}

export function buildWisp() {
  const m = buildShade();
  m.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.visible = false; });
  m.body.add(mesh(new THREE.OctahedronGeometry(0.42, 1), glowMat('#ffb030', 2), 0, 0.9, 0));
  const f = mesh(new THREE.ConeGeometry(0.4, 1.2, 10), basicMat('#ff6a1a', 0.7), 0, 1.2, 0);
  f.name = 'flame';
  m.body.add(f);
  for (const s of [-1, 1]) m.body.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#2a1208', 0.4), 0.15 * s, 0.95, 0.38));
  return m;
}

/** A hollow suit of iron. The bright plates (named "plate") show while its armor holds. */
function ironGolem(big: boolean) {
  const m = buildGuardian(), st = iron(), dark = coal(), eye = hot(), jade = kindMat('jade');
  repaint(m, (hex, mt) => (mt === jade ? st : hex === '#8aa89a' ? dark : eye));
  const plate = toon({ color: '#c8d4e4', emissive: '#4a6a9a', emissiveIntensity: 0.5 });
  const add = (to: THREE.Object3D, o: THREE.Mesh) => { o.name = 'plate'; to.add(o); };
  add(m.body, mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.9, 6), plate, 0, 0.35, 0.18));
  for (const a of m.arms) add(a, mesh(new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, 1.7), plate, 0, 0.08, 0));
  if (big) {
    // a furnace door for a chest, two horns, a chimney and a great hammer
    m.body.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16).rotateX(Math.PI / 2), hot(), 0, 0.3, 0.56));
    for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.09, 0.5, 8), st, 0.36 * s, 0.35, 0); h.rotation.z = -0.7 * s; m.head.add(h); }
    m.body.add(mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.7, 10), dark, -0.4, 1.0, -0.35));
    const smoke = mesh(new THREE.ConeGeometry(0.16, 0.5, 8), basicMat('#ff8a2a', 0.8), -0.4, 1.6, -0.35);
    smoke.name = 'flame';
    m.body.add(smoke);
    const ham = new THREE.Group();
    ham.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 8).rotateX(Math.PI / 2), mat('#4a3020'), 0, 0, 0.5));
    ham.add(mesh(new THREE.BoxGeometry(0.85, 0.5, 0.5), st, 0, 0, 1.4));
    ham.add(mesh(new THREE.BoxGeometry(0.9, 0.12, 0.52), hot(), 0, 0, 1.4));
    ham.position.set(0, -1.1, 0.1);
    m.arms[1].add(ham);
    m.root.scale.setScalar(2);
  }
  return m;
}
export const buildHusk = () => ironGolem(false);
export const buildWarden = () => ironGolem(true);

export function buildFirstFlame() {
  const m = buildWisp();
  m.body.clear();
  const cols = ['#c8280a', '#ff6a1a', '#ffb030', '#fff0a0'];
  cols.forEach((c, i) => {
    const f = mesh(new THREE.ConeGeometry(1.25 - i * 0.28, 4.2 - i * 0.8, 12), basicMat(c, 0.55 + i * 0.12), 0, 2.1 - i * 0.3, i * 0.12);
    f.name = 'flame';
    m.body.add(f);
  });
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.17, 10, 8).scale(1, 1.4, 0.6), mat('#2a0a04', 0.4), 0.38 * s, 1.7, 0.95); m.body.add(e); }
  m.body.add(mesh(new THREE.TorusGeometry(0.28, 0.06, 6, 14, Math.PI), mat('#2a0a04', 0.4), 0, 1.2, 1.02));
  for (let i = 0; i < 6; i++) { const s = mesh(new THREE.OctahedronGeometry(0.17), glowMat('#ffd040', 2), Math.sin(i * 1.05) * 1.7, 1.4 + (i % 3) * 0.6, Math.cos(i * 1.05) * 1.7); s.name = 'orbit'; m.body.add(s); m.extra.push(s); }
  return m;
}

// ---------- the rooms ----------
export function buildStairsDown() {
  const g = new THREE.Group(), st = kindMat('stone');
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.9, 3.6, 0.9), st, 2 * s, 1.8, 0));
  g.add(mesh(new THREE.BoxGeometry(5.4, 0.9, 1.1), st, 0, 3.9, 0));
  g.add(mesh(new THREE.PlaneGeometry(3.6, 0.7), new THREE.MeshToonMaterial({ map: textTex('EMBER HALL', '#2a1210', '#ff9a4a') }), 0, 3.9, 0.57));
  g.add(mesh(new THREE.BoxGeometry(3.1, 3.4, 0.1), basicMat('#1a0806'), 0, 1.7, -0.35));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(3.1, 0.12, 0.35), st, 0, 0.1 + i * 0.01, 0.8 - i * 0.36));
  const f = mesh(new THREE.ConeGeometry(0.9, 2, 10), basicMat('#ff6a1a', 0.55), 0, 1, -0.2);
  f.name = 'flame';
  g.add(f);
  return g;
}
/** The way down: a dark ring that lights up when the floor is clear. */
export function buildPortal() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(1.7, 0.22, 8, 32), kindMat('stone'), 0, 1.7, 0));
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.55, 32), new THREE.MeshBasicMaterial({ color: '#1a1014', side: THREE.DoubleSide }));
  face.position.y = 1.7; face.name = 'face';
  g.add(face);
  const swirl = new THREE.Mesh(new THREE.RingGeometry(0.5, 1.3, 5, 1), basicMat('#ffe6a0', 0.7));
  swirl.position.set(0, 1.7, 0.06); swirl.name = 'spin'; swirl.visible = false;
  g.add(swirl);
  return g;
}
export function buildLampStand() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.5, 0.75, 1.1, 10), kindMat('stone'), 0, 0.55, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.6, 0.35, 0.35, 12), iron(), 0, 1.25, 0));
  const f = mesh(new THREE.ConeGeometry(0.42, 1.2, 10), basicMat('#7ae0ff', 0.85), 0, 1.95, 0);
  f.name = 'lit'; f.visible = false;
  g.add(f);
  return g;
}
/** Two see-through students holding hands: a memory. */
export function buildMemory() {
  const g = new THREE.Group(), m = basicMat('#ffe2a8', 0.4);
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.ConeGeometry(0.34, 1.1, 12), m, 0.42 * s, 0.75, 0));
    g.add(mesh(new THREE.SphereGeometry(0.25, 14, 10), m, 0.42 * s, 1.45, 0));
  }
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.08, 0.08), m, 0, 0.85, 0));
  const r = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 40).rotateX(Math.PI / 2), basicMat('#ffd27a', 0.8));
  r.position.y = 0.2;
  g.add(r);
  g.traverse((o) => { o.castShadow = false; });
  g.name = 'bob';
  return g;
}
export function buildVent(r: number) {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.CircleGeometry(r, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3a1610' }));
  c.position.y = 0.04; c.name = 'crack';
  g.add(c);
  const f = mesh(new THREE.ConeGeometry(r * 0.8, 4.5, 10, 1, true), basicMat('#ff7a1a', 0.75), 0, 2.2, 0);
  f.name = 'jet'; f.visible = false; f.castShadow = false;
  g.add(f);
  return g;
}
export function buildMine() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.16, 12), iron(), 0, 0.08, 0));
  g.add(mesh(new THREE.SphereGeometry(0.13, 10, 8), glowMat('#ff4a2a', 2), 0, 0.2, 0));
  return g;
}
/** The little class badge over an enemy that carries that class's mark. */
export function markSprite(icon: string, color: string) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(icon, color), depthTest: false, transparent: true }));
  s.renderOrder = 11;
  return s;
}
