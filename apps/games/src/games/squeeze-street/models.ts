// Squeeze Street's people and buildings. Everything is painted with vertex colors and merged into one mesh per moving
// part, so a street full of customers stays quick on a phone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Character } from '../../hub/character';
import { animate, blockGeo, buildPerson, chibify, mat, toon, type Rig } from '../zombie-invasion/models';

export const paint = toon({ color: '#ffffff', vertexColors: true });

/** One geometry out of everything under `o` (except what `skip` says), colors baked in, in `o`'s own space. */
export function merged(o: THREE.Object3D, skip: (c: THREE.Object3D) => boolean = () => false): THREE.BufferGeometry | null {
  o.updateMatrixWorld(true);
  const inv = o.matrixWorld.clone().invert(), out: THREE.BufferGeometry[] = [];
  const walk = (c: THREE.Object3D) => {
    if (c !== o && skip(c)) return;
    if (c instanceof THREE.Mesh) {
      const src = c.geometry as THREE.BufferGeometry, g = src.index ? src.toNonIndexed() : src.clone();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') g.deleteAttribute(k);
      g.applyMatrix4(inv.clone().multiply(c.matrixWorld));
      const own = g.getAttribute('color'), color = (c.material as THREE.MeshToonMaterial).color ?? new THREE.Color('#fff');
      const n = g.getAttribute('position').count, a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) color.toArray(a, i * 3);
      if (!own) g.setAttribute('color', new THREE.BufferAttribute(a, 3)); // already painted things keep their paint
      out.push(g);
    }
    c.children.forEach(walk);
  };
  walk(o);
  return out.length ? mergeGeometries(out) : null;
}
/** Turns a whole model into one mesh. */
export function solid(o: THREE.Object3D, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(merged(o) ?? new THREE.BufferGeometry(), paint);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}

export const part = (g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  return m;
};
export const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, r = 0.06, ry = 0) => part(blockGeo(w, h, d, r), color, x, y, z, 0, ry, 0);
export const cyl = (r0: number, r1: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 16) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, x, y, z);
export const ball = (r: number, color: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => { const m = part(new THREE.SphereGeometry(r, 14, 10), color, x, y, z); m.scale.set(sx, sy, sz); return m; };
export function group(...kids: THREE.Object3D[]) { const g = new THREE.Group(); g.add(...kids); return g; }

export function lemon(size = 1, color = '#ffd93b') {
  return group(ball(0.17 * size, color, 0, 0, 0, 1.25, 1, 1), ball(0.05 * size, color, 0.21 * size, 0, 0), part(new THREE.SphereGeometry(0.05 * size, 6, 5), '#58b04a', -0.2 * size, 0.04 * size, 0));
}

// ---------- people ----------

const isJoint = (o: THREE.Object3D) => /^(hips|torso|head|jaw|(arm|elbow|hand|leg|knee)[LR])$/.test(o.name);
/** A person who can move every joint: one mesh for each. */
export function mover(c: Character, extra?: (r: Rig) => void): Rig {
  const rig = chibify(buildPerson(c));
  extra?.(rig);
  return onePiece(rig);
}
/** Turns everything on each joint into one painted mesh, about 13 for a whole person. */
export function onePiece(rig: Rig): Rig {
  const joints: THREE.Object3D[] = [];
  rig.root.traverse((o) => { if (isJoint(o)) joints.push(o); });
  const made = joints.map((j) => [j, merged(j, isJoint)] as const);
  for (const [j, g] of made) {
    for (const k of [...j.children]) if (!isJoint(k)) j.remove(k);
    if (g) { const m = new THREE.Mesh(g, paint); m.castShadow = true; j.add(m); }
  }
  return rig;
}

/** A customer: a body in one piece and two legs that swing. Copies share their shapes. */
export interface Walker { root: THREE.Group; body: THREE.Group; legs: THREE.Object3D[]; cup: THREE.Mesh; phase: number }
export interface WalkerMold { body: THREE.BufferGeometry; legs: { g: THREE.BufferGeometry; at: THREE.Vector3 }[] }
export function mold(c: Character): WalkerMold {
  const rig = chibify(buildPerson(c));
  animate(rig, 0, 0);
  rig.arm[0].rotation.set(0, 0, 0.12); rig.elbow[0].rotation.x = -0.2;
  rig.arm[1].rotation.set(-0.55, 0, -0.05); rig.elbow[1].rotation.x = -0.9; // ready for a cup
  for (const i of [0, 1]) rig.knee[i].rotation.x = 0;
  rig.root.updateMatrixWorld(true);
  const legs = rig.leg.map((l) => {
    const hold = new THREE.Group(), at = l.getWorldPosition(new THREE.Vector3());
    hold.position.copy(at); hold.updateMatrixWorld(true); hold.attach(l);
    return { g: merged(hold)!, at };
  });
  return { body: merged(rig.root)!, legs };
}
export function walker(m: WalkerMold, cupGeo: THREE.BufferGeometry): Walker {
  const root = new THREE.Group(), body = new THREE.Group();
  const mk = (g: THREE.BufferGeometry) => { const o = new THREE.Mesh(g, paint); o.castShadow = true; return o; };
  body.add(mk(m.body));
  const legs = m.legs.map((l) => { const o = mk(l.g); o.position.copy(l.at); root.add(o); return o; });
  const cup = mk(cupGeo); cup.position.set(0.22, 0.62, 0.36); cup.visible = false; body.add(cup);
  root.add(body);
  return { root, body, legs, cup, phase: Math.random() * 7 };
}

export function cup(drink: string) {
  return group(cyl(0.09, 0.065, 0.2, '#ffffff', 0, 0, 0, 10), cyl(0.08, 0.08, 0.02, drink, 0, 0.1, 0, 10), part(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 5), '#ff5a5a', 0.03, 0.18, 0, 0, 0, -0.25));
}

export const apron = (color: string) => (r: Rig) => {
  r.torso.add(box(0.36, 0.36, 0.03, color, 0, 0.2, 0.17, 0.012));
  r.torso.add(box(0.16, 0.09, 0.02, '#ffffff', 0, 0.14, 0.19, 0.008));
};
export const hardHat = (r: Rig) => {
  r.head.add(ball(0.17, '#ffb21e', 0, 0.23, 0, 1, 0.72, 1), cyl(0.2, 0.2, 0.025, '#ffb21e', 0, 0.22, 0.02), box(0.05, 0.05, 0.3, '#ffd070', 0, 0.33, 0, 0.02));
};

// ---------- the stands ----------

export function standModel(id: number, color: string, drink: string) {
  const g = new THREE.Group(), wood = '#c98a4b', dark = '#a56c36';
  g.add(box(3.4, 0.14, 1.2, '#e8b173', 0, 1.0, 0), box(3.2, 0.95, 0.16, wood, 0, 0.48, 0.46), box(0.16, 0.95, 0.9, dark, -1.52, 0.48, 0), box(0.16, 0.95, 0.9, dark, 1.52, 0.48, 0));
  for (let i = 0; i < 6; i++) g.add(box(0.48, 0.9, 0.05, i % 2 ? '#fff6dc' : color, -1.3 + i * 0.52, 0.48, 0.55, 0.02));
  for (const s of [-1, 1]) g.add(box(0.12, 2.4, 0.12, '#fff6dc', 1.55 * s, 1.2, -0.2, 0.03), box(0.12, 2.15, 0.12, '#fff6dc', 1.55 * s, 1.1, 0.5, 0.03));
  // a striped awning with a wavy edge
  for (let i = 0; i < 8; i++) {
    const x = -1.61 + i * 0.46, c = i % 2 ? '#ffffff' : color;
    const p = box(0.46, 0.09, 0.95, c, x, 2.3, 0.17, 0.02); p.rotation.x = 0.3; g.add(p);
    const e = cyl(0.23, 0.23, 0.07, c, x, 2.2, 0.6, 14); e.rotation.x = Math.PI / 2; g.add(e);
  }
  // the pitcher, glasses and a bowl of lemons
  g.add(cyl(0.24, 0.2, 0.55, drink, -0.95, 1.35, 0.05), cyl(0.26, 0.26, 0.05, '#ffffff', -0.95, 1.63, 0.05), box(0.08, 0.32, 0.08, '#ffffff', -1.25, 1.36, 0.05, 0.03));
  for (let i = 0; i < 3; i++) { const c = cup(drink); c.position.set(-0.35 + i * 0.27, 1.17, 0.25); g.add(c); }
  g.add(cyl(0.32, 0.2, 0.18, '#7fb8e8', 1.05, 1.16, 0.1));
  for (const [x, y, z] of [[0.95, 1.3, 0.1], [1.15, 1.31, 0.02], [1.08, 1.32, 0.22], [1.04, 1.44, 0.1]]) { const l = lemon(0.8, id === 1 ? '#ff8fbd' : '#ffd93b'); l.position.set(x, y, z); g.add(l); }
  const top = id === 0 ? lemon(2.3) : id === 1 ? group(ball(0.42, '#ff5a78', 0, 0, 0, 1, 1.15, 1), ball(0.2, '#58b04a', 0, 0.45, 0, 1.6, 0.5, 1.6)) : group(part(new THREE.ConeGeometry(0.32, 0.7, 14), '#f0b56a', 0, -0.1, 0, Math.PI), ball(0.36, '#8fe3ff', 0, 0.35, 0), ball(0.27, '#ffffff', 0, 0.68, 0), ball(0.1, '#ff5a5a', 0, 0.95, 0));
  if (id) top.scale.setScalar(0.72);
  top.position.set(0, id === 2 ? 2.6 : 2.72, 0.42); g.add(top);
  return solid(g);
}

// ---------- the grove ----------

export function treeModel(leaf: string, moon = false) {
  const g = new THREE.Group(), light = `#${new THREE.Color(leaf).offsetHSL(0.01, 0, 0.08).getHexString()}`, dark = `#${new THREE.Color(leaf).offsetHSL(-0.01, 0, -0.06).getHexString()}`;
  g.add(cyl(0.16, 0.26, 1.3, moon ? '#8d86b8' : '#9a6a3c', 0, 0.62, 0, 9), ball(0.95, leaf, 0, 1.95, 0, 1.05, 0.92, 1.05), ball(0.62, dark, -0.62, 1.6, 0.2), ball(0.6, light, 0.55, 2.2, 0.1), ball(0.55, light, -0.2, 2.55, -0.1), ball(0.55, dark, 0.55, 1.55, 0.35), ball(0.5, leaf, 0, 1.55, 0.6));
  return solid(g);
}
export const LEMON_SPOTS = [[-0.5, 1.75, 0.85], [0.5, 2.05, 0.75], [0.05, 1.45, 1.1], [-0.15, 2.35, 0.72], [0.98, 1.6, 0.5]];

// ---------- the factory ----------

export function machineModel(i: number) {
  const g = new THREE.Group(), c = ['#ffd23f', '#5ac8fa', '#ff9f5a'][i], d = ['#e0a92a', '#3a9fd0', '#d87a3a'][i];
  g.add(box(3.4, 0.4, 2.6, '#6c7689', 0, 0.2, 0), box(3.0, 1.7, 2.1, c, 0, 1.2, 0, 0.16), box(3.1, 0.22, 2.2, d, 0, 0.62, 0, 0.05), box(1.3, 0.7, 0.1, '#34405a', -0.55, 1.4, 1.06, 0.04));
  g.add(ball(0.11, '#ff5a5a', 0.55, 1.55, 1.08), ball(0.11, '#6be06b', 0.85, 1.55, 1.08), ball(0.11, '#ffd93b', 1.15, 1.55, 1.08), box(0.8, 0.12, 0.08, '#e8edf5', 0.85, 1.2, 1.07, 0.02));
  if (i === 0) g.add(part(new THREE.CylinderGeometry(1.1, 0.4, 0.9, 18), '#dfe6f0', -0.2, 2.45, 0), cyl(1.13, 1.13, 0.1, '#ffffff', -0.2, 2.92, 0, 18), ...[[-0.6, 0.2], [0.1, -0.3], [0.2, 0.4], [-0.3, -0.5], [-0.2, 0]].map(([x, z]) => { const l = lemon(1.6); l.position.set(x - 0.05, 2.98, z); return l; }));
  if (i === 1) for (const x of [-0.8, 0, 0.8]) g.add(cyl(0.3, 0.3, 0.7, '#ffe98a', x, 2.4, 0), cyl(0.13, 0.2, 0.3, '#ffe98a', x, 2.88, 0), cyl(0.15, 0.15, 0.1, '#ff5a5a', x, 3.06, 0));
  if (i === 2) { const b = crate(); b.scale.setScalar(1.5); b.position.set(0, 2.05, 0); g.add(b, cyl(0.09, 0.09, 1.4, '#6c7689', -1.2, 2.6, 0, 8)); }
  return solid(g);
}
export function crate(color = '#d9a05c') {
  return group(box(0.8, 0.6, 0.6, color, 0, 0.3, 0, 0.03), box(0.84, 0.1, 0.64, '#b87c3c', 0, 0.12, 0, 0.02), box(0.84, 0.1, 0.64, '#b87c3c', 0, 0.5, 0, 0.02), ball(0.13, '#ffd93b', 0, 0.31, 0.3, 1.2, 1, 0.3));
}
export const bottle = (drink: string) => group(cyl(0.12, 0.12, 0.3, drink, 0, 0.15, 0, 10), cyl(0.05, 0.1, 0.12, drink, 0, 0.36, 0, 8), cyl(0.06, 0.06, 0.05, '#ff5a5a', 0, 0.44, 0, 8), cyl(0.124, 0.124, 0.12, '#ffffff', 0, 0.16, 0, 10));

export function factoryModel() {
  const g = new THREE.Group();
  g.add(box(25, 0.16, 10, '#c9d0dc', 11, 0.04, -16.9, 0.05));
  for (let x = 0; x < 12; x++) for (let z = 0; z < 5; z++) if ((x + z) % 2) g.add(box(2, 0.02, 2, '#b9c2d0', 0 + x * 2, 0.125, -20.9 + z * 2, 0.005));
  // the back wall with windows, a big sign and two chimneys
  g.add(box(25, 3.4, 0.4, '#e8705a', 11, 1.8, -21.9, 0.05), box(25.4, 0.35, 0.7, '#fff3dc', 11, 3.55, -21.9, 0.08), box(0.4, 2.2, 3, '#e8705a', -1.4, 1.2, -20.4, 0.05));
  for (let i = 0; i < 6; i++) g.add(box(2, 1.3, 0.1, '#fff3dc', 1.1 + i * 4, 2.1, -21.7, 0.03), box(1.7, 1.0, 0.12, '#8fd6ff', 1.1 + i * 4, 2.1, -21.68, 0.02));
  for (const x of [2.5, 20]) g.add(cyl(0.65, 0.85, 4.5, '#d25c48', x, 5, -23), cyl(0.72, 0.72, 0.4, '#fff3dc', x, 7.1, -23));
  g.add(box(9, 1.9, 0.3, '#34405a', 11, 4.8, -21.9, 0.1));
  // belts between the machines
  for (const x of [8, 14, 20]) g.add(box(x === 20 ? 3.4 : 2.8, 0.5, 1.1, '#4b5568', x, 0.55, -17, 0.08), box(x === 20 ? 3.4 : 2.8, 0.06, 0.9, '#2f3747', x, 0.82, -17, 0.02));
  // the way out for the truck
  g.add(box(26, 0.06, 3.6, '#6d7480', 36, 0.03, -17, 0.02));
  return solid(g);
}

export function truckModel(big: boolean) {
  const g = new THREE.Group(), n = big ? 1.55 : 1;
  g.add(box(3.2 * n, 1.9 * n, 2 * n, '#ffffff', 0, 0.55 + 0.95 * n, 0, 0.12), box(3.24 * n, 0.4, 2.04 * n, '#ffd23f', 0, 0.9, 0, 0.05), box(1.4, 1.5, 1.8, '#4caf50', 1.6 * n + 0.75, 1.25, 0, 0.16), box(0.1, 0.6, 1.5, '#bfe8ff', 1.6 * n + 1.44, 1.6, 0, 0.03), box(0.6, 0.55, 1.84, '#bfe8ff', 1.6 * n + 0.9, 1.6, 0, 0.03));
  for (const x of [-1.1 * n, 1.6 * n + 0.8]) for (const z of [-1, 1]) { const w = cyl(0.42, 0.42, 0.3, '#2b2f3a', x, 0.42, z * (0.95 * (x < 0 ? n : 1)), 16); w.rotation.x = Math.PI / 2; const h = cyl(0.18, 0.18, 0.32, '#dfe6f0', x, 0.42, z * (0.95 * (x < 0 ? n : 1)), 10); h.rotation.x = Math.PI / 2; g.add(w, h); }
  const l = lemon(3.2); l.position.set(-0.1, 0.55 + 1.05 * n, 1.02 * n); l.scale.z = 0.25; g.add(l);
  return solid(g);
}
export function busModel() {
  const g = new THREE.Group();
  g.add(box(6, 1.9, 2.1, '#ff8a3c', 0, 1.5, 0, 0.25), box(6.04, 0.25, 2.14, '#ffffff', 0, 1.05, 0, 0.04));
  for (let i = 0; i < 5; i++) for (const z of [-1, 1]) g.add(box(0.85, 0.7, 0.08, '#bfe8ff', -2.2 + i * 1.1, 1.85, 1.04 * z, 0.03));
  g.add(box(0.08, 0.9, 1.7, '#bfe8ff', 2.99, 1.8, 0, 0.03));
  for (const x of [-1.9, 1.9]) for (const z of [-1, 1]) { const w = cyl(0.45, 0.45, 0.3, '#2b2f3a', x, 0.45, z, 16); w.rotation.x = Math.PI / 2; g.add(w); }
  return solid(g);
}
export function tankModel(color: string) {
  const g = group(cyl(1, 1, 3.4, color, 0, 2.6, 0, 22), ball(1, color, 0, 4.3, 0, 1, 0.5, 1), cyl(1.05, 1.05, 0.16, '#ffffff', 0, 1.7, 0, 22), cyl(1.05, 1.05, 0.16, '#ffffff', 0, 3.6, 0, 22));
  for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]]) g.add(cyl(0.09, 0.09, 1.2, '#6c7689', x, 0.6, z, 8));
  return solid(g);
}
export function rocketModel() {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(1.05, 0.9, 4, 22), '#ffd93b', 0, 3, 0), ball(1.05, '#ffd93b', 0, 5, 0, 1, 1.7, 1), ball(0.3, '#58b04a', 0, 6.85, 0, 1, 1.2, 1), cyl(1.08, 1.06, 0.3, '#ffffff', 0, 4.4, 0, 22), cyl(0.94, 0.94, 0.3, '#ffffff', 0, 1.5, 0, 22), cyl(0.7, 0.95, 0.6, '#6c7689', 0, 0.8, 0, 18));
  const w = cyl(0.5, 0.5, 0.2, '#ffffff', 0, 3.5, 0.95, 20); w.rotation.x = Math.PI / 2; const w2 = cyl(0.36, 0.36, 0.22, '#7ad0ff', 0, 3.5, 0.98, 20); w2.rotation.x = Math.PI / 2; g.add(w, w2);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5, f = box(0.2, 1.6, 1.1, '#4caf50', Math.sin(a) * 1.25, 1.3, Math.cos(a) * 1.25, 0.08, a); g.add(f); }
  return solid(g);
}
export function droneModel() {
  const g = group(box(0.9, 0.35, 0.9, '#ffffff', 0, 0, 0, 0.14), ball(0.2, '#34405a', 0, 0, 0.42), ball(0.07, '#7ae0ff', 0, 0.03, 0.6), cyl(0.36, 0.26, 0.35, '#c98a4b', 0, -0.36, 0));
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.add(box(0.5, 0.08, 0.08, '#6c7689', 0.5 * x, 0.12, 0.5 * z, 0.02, (x * z * Math.PI) / 4), cyl(0.34, 0.34, 0.03, '#ffd23f', 0.68 * x, 0.22, 0.68 * z));
  return solid(g);
}
export function robotModel() {
  return solid(group(box(0.7, 0.6, 0.55, '#ff9ec4', 0, 0.5, 0, 0.16), box(0.55, 0.42, 0.45, '#ffffff', 0, 1.02, 0, 0.14), box(0.42, 0.22, 0.05, '#34405a', 0, 1.04, 0.22, 0.02), ball(0.05, '#7ae0ff', -0.1, 1.05, 0.25), ball(0.05, '#7ae0ff', 0.1, 1.05, 0.25), cyl(0.02, 0.02, 0.2, '#6c7689', 0, 1.3, 0, 6), ball(0.06, '#ffd93b', 0, 1.42, 0), box(0.3, 0.04, 0.12, '#34405a', 0, 0.81, 0.05, 0.01), cyl(0.18, 0.18, 0.6, '#4b5568', 0, 0.18, 0)));
}
export function raccoonModel() {
  const g = group(ball(0.36, '#8a8f9c', 0, 0.42, -0.1, 0.9, 0.85, 1.25), ball(0.28, '#9ba1ae', 0, 0.68, 0.38), box(0.44, 0.12, 0.1, '#2f3440', 0, 0.72, 0.6, 0.04), ball(0.045, '#ffffff', -0.1, 0.73, 0.65), ball(0.045, '#ffffff', 0.1, 0.73, 0.65), ball(0.06, '#2f3440', 0, 0.6, 0.67), ball(0.09, '#5d6370', -0.18, 0.93, 0.34), ball(0.09, '#5d6370', 0.18, 0.93, 0.34));
  for (let i = 0; i < 4; i++) g.add(ball(0.17 - i * 0.015, i % 2 ? '#2f3440' : '#9ba1ae', 0, 0.45 + i * 0.13, -0.58 - i * 0.1));
  for (const [x, z] of [[-0.18, 0.18], [0.18, 0.18], [-0.18, -0.35], [0.18, -0.35]]) g.add(cyl(0.07, 0.07, 0.25, '#2f3440', x, 0.12, z, 8));
  return solid(g);
}
export function houseModel(roof: string, wall: string) {
  const g = group(box(4, 2.8, 3.4, wall, 0, 1.4, 0, 0.08), box(0.9, 1.6, 0.1, '#8a5a34', 0.9, 0.8, 1.72, 0.03), box(1, 0.9, 0.1, '#ffffff', -0.9, 1.6, 1.72, 0.03), box(0.8, 0.7, 0.12, '#9ad8ff', -0.9, 1.6, 1.73, 0.02), box(0.5, 1.2, 0.5, '#c9705a', 1.2, 4, -0.5, 0.03));
  for (const s of [-1, 1]) { const p = box(4.5, 0.2, 2.5, roof, 0, 3.4, s * 0.98, 0.05); p.rotation.x = s * 0.62; g.add(p); }
  g.add(box(3.9, 1.0, 1.4, wall, 0, 2.95, 0, 0.05));
  return solid(g);
}

/** Flat words on a sign or a pad. */
export function textPlane(w: number, h: number, draw: (c: CanvasRenderingContext2D, W: number, H: number) => void, px = 96) {
  const cv = document.createElement('canvas'); cv.width = Math.round(w * px); cv.height = Math.round(h * px);
  const c = cv.getContext('2d')!; c.textAlign = 'center'; c.textBaseline = 'middle';
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  const again = (d = draw) => { c.clearRect(0, 0, cv.width, cv.height); d(c, cv.width, cv.height); tex.needsUpdate = true; };
  again();
  return { m, again };
}
