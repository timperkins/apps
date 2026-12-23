// Battle's giant robots (MEGA BATTLE): how they look and move. The rules are in sim.ts.
import * as THREE from 'three';
import { toon } from './models';

/** How high the pilot stands inside, and how far up the camera goes. */
export const SEAT = 2.55;
/** How long a called robot takes to fall out of the sky. */
export const FALL_SECS = 1.1;

export interface Robot {
  g: THREE.Group;
  legs: THREE.Group[]; arms: THREE.Group[]; barrels: THREE.Group[]; jets: THREE.Mesh[];
  /** Seconds since it was called, while it's still in the air. */
  fall: number; walk: number;
}

const PAINT = ['#e8483a', '#3a8af0', '#38b85a', '#f0a020', '#a050e8', '#20b8b8', '#f060a8', '#d8d8e0'];

export function buildRobot(owner: number): Robot {
  const paint = toon({ color: PAINT[owner % PAINT.length] });
  const dark = toon({ color: '#3a4048' }), steel = toon({ color: '#9aa4b0' }), gold = toon({ color: '#ffcf40', emissive: '#ffb020', emissiveIntensity: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: '#7af0ff' });
  const g = new THREE.Group();
  const box = (to: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    to.add(b);
    return b;
  };
  // an open cockpit: a tub you stand in, with a windshield, so everyone sees who's driving
  box(g, dark, 1.0, 0.4, 0.8, 0, 1.75, 0);
  box(g, paint, 1.9, 0.9, 1.2, 0, 2.35, 0);
  box(g, dark, 1.2, 0.5, 0.12, 0, 2.35, 0.62);
  box(g, glow, 0.8, 0.14, 0.06, 0, 2.42, 0.7);
  box(g, paint, 0.16, 0.7, 1.2, -0.87, 3.1, 0);
  box(g, paint, 0.16, 0.7, 1.2, 0.87, 3.1, 0);
  box(g, paint, 1.9, 1.3, 0.16, 0, 3.4, -0.6);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.05), new THREE.MeshBasicMaterial({ color: '#a8f0ff', transparent: true, opacity: 0.3, depthWrite: false }));
  glass.position.set(0, 3.0, 0.62);
  glass.userData.outlineParameters = { visible: false };
  g.add(glass);
  // rocket boxes on the shoulders
  for (const s of [-1, 1]) {
    box(g, dark, 0.6, 0.55, 0.9, s * 1.15, 3.75, -0.1);
    for (const [px, py] of [[-0.14, 0.12], [0.14, 0.12], [-0.14, -0.12], [0.14, -0.12]]) box(g, gold, 0.16, 0.16, 0.05, s * 1.15 + px, 3.75 + py, 0.37);
  }
  const legs = [-1, 1].map((s) => {
    const l = new THREE.Group();
    l.position.set(s * 0.6, 1.75, 0);
    box(l, steel, 0.4, 0.85, 0.45, 0, -0.4, 0);
    box(l, paint, 0.56, 0.75, 0.62, 0, -1.05, 0.04);
    box(l, dark, 0.7, 0.3, 1.05, 0, -1.6, 0.14);
    g.add(l);
    return l;
  });
  const barrels: THREE.Group[] = [];
  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group();
    a.position.set(s * 1.3, 2.75, 0);
    box(a, paint, 0.6, 0.65, 0.7, 0, 0, 0);
    box(a, steel, 0.36, 0.36, 0.8, 0, -0.2, 0.6);
    const b = new THREE.Group();
    b.position.set(0, -0.2, 1.3);
    for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2; box(b, dark, 0.11, 0.11, 0.9, Math.cos(t) * 0.12, Math.sin(t) * 0.12, 0); }
    a.add(b);
    barrels.push(b);
    g.add(a);
    return a;
  });
  const jets = [-1, 1].map((s) => {
    const j = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 10).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#ffb040', transparent: true, opacity: 0.85, depthWrite: false }));
    j.position.set(s * 0.6, -0.8, 0);
    j.userData.outlineParameters = { visible: false };
    g.add(j);
    return j;
  });
  return { g, legs, arms, barrels, jets, fall: 0, walk: 0 };
}

/** One frame: falling in, walking, aiming and spinning its guns. */
export function moveRobot(r: Robot, dt: number, s: { falling: boolean; speed: number; pitch: number; firing: boolean; air: boolean }) {
  if (s.falling) r.fall += dt;
  const up = s.falling ? Math.max(0, FALL_SECS - r.fall) * 45 : 0;
  r.g.position.y = up;
  r.walk += dt * s.speed * 1.5;
  const step = s.falling || s.air ? 0.15 : Math.sin(r.walk) * Math.min(1, s.speed / 3) * 0.6;
  r.legs[0].rotation.x = step;
  r.legs[1].rotation.x = -step;
  for (const a of r.arms) a.rotation.x = -s.pitch;
  if (s.firing) for (const b of r.barrels) b.rotation.z += dt * 30;
  for (const j of r.jets) { j.visible = s.falling || s.air; j.scale.y = 0.8 + Math.random() * 0.5; }
}

export function dropRobot(r: Robot) {
  r.g.removeFromParent();
  r.g.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); });
}
