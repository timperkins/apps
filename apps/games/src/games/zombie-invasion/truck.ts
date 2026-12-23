// Zombie Invasion's monster truck (MONSTER MODE): how it drives and what it looks like. What it does to zombies is in
// sim.ts (truckTick).
import * as THREE from 'three';
import { toon } from './models';
import { step, type Body } from './sim';

export interface Drive { v: number }
const GAS = 16, TOP = 15, BACK = -5;

/** One frame of driving. gas and turn are -1 to 1. Returns the new heading. */
export function drive(d: Drive, b: Body, yaw: number, gas: number, turn: number, hop: boolean, dt: number) {
  d.v += gas * GAS * (gas * d.v < 0 ? 2 : 1) * dt;
  if (!gas) d.v *= Math.exp(-dt * 1.6);
  d.v = Math.max(BACK, Math.min(TOP, d.v));
  yaw -= turn * 2.4 * Math.min(1, Math.abs(d.v) / 4) * Math.sign(d.v) * dt;
  const s = Math.sign(d.v), x = b.x, z = b.z, want = Math.abs(d.v) * dt;
  step(b, Math.sin(yaw) * s, Math.cos(yaw) * s, hop, Math.abs(d.v), dt, true);
  // scraping along a wall slows you down
  if (want > 0.02 && Math.hypot(b.x - x, b.z - z) < want * 0.6) d.v *= Math.exp(-dt * 6);
  return yaw;
}

/** How high the driver stands. */
export const CAB = 1.35;
export interface Truck { g: THREE.Group; wheels: THREE.Group[]; body: THREE.Group; px: number; pz: number }

const PAINT = ['#7ad12a', '#ff5a3a', '#3a9af0', '#ffb820', '#b060ff', '#20c8b8', '#ff70b0', '#e8e8f0'];

export function buildTruck(owner: number): Truck {
  const paint = toon({ color: PAINT[owner % PAINT.length] }), dark = toon({ color: '#2a2e34' }), steel = toon({ color: '#a8b0ba' }), flame = toon({ color: '#ff8a20', emissive: '#ff6010', emissiveIntensity: 0.5 });
  const lamp = new THREE.MeshBasicMaterial({ color: '#fff6c0' });
  const g = new THREE.Group(), body = new THREE.Group();
  g.add(body);
  const box = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, to: THREE.Object3D = body) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z); b.castShadow = true; to.add(b);
    return b;
  };
  box(steel, 1.2, 0.2, 3.4, 0, 0.95, 0);
  box(paint, 1.9, 0.55, 1.5, 0, 1.4, 1.25); // hood
  box(paint, 1.9, 0.5, 1.3, 0, 1.35, -1.4); // bed
  for (const s of [-1, 1]) {
    box(paint, 0.14, 0.65, 1.5, s * 0.88, 1.45, -0.1);
    box(flame, 0.06, 0.22, 1.1, s * 0.98, 1.42, 1.2);
    box(lamp, 0.34, 0.22, 0.06, s * 0.62, 1.45, 2.02);
    box(steel, 0.1, 0.9, 0.1, s * 0.85, 2.1, -0.8);
    box(steel, 0.12, 1.1, 0.12, s * 0.7, 2.0, -2.0); // pipes
    box(flame, 0.14, 0.16, 0.14, s * 0.7, 2.6, -2.0);
  }
  box(steel, 1.8, 0.1, 0.1, 0, 2.55, -0.8);
  for (const x of [-0.5, 0, 0.5]) box(lamp, 0.24, 0.18, 0.1, x, 2.68, -0.78);
  // the zombie scooper: a big spiked plow
  box(steel, 2.6, 0.7, 0.16, 0, 0.85, 2.35);
  for (let i = -2; i <= 2; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6).rotateX(Math.PI / 2), steel);
    c.position.set(i * 0.55, 0.85, 2.7);
    body.add(c);
  }
  const tire = new THREE.CylinderGeometry(0.78, 0.78, 0.7, 14).rotateZ(Math.PI / 2), hub = new THREE.CylinderGeometry(0.34, 0.34, 0.74, 8).rotateZ(Math.PI / 2);
  const wheels = [[-1.25, 1.25], [1.25, 1.25], [-1.25, -1.35], [1.25, -1.35]].map(([x, z]) => {
    const w = new THREE.Group();
    w.position.set(x, 0.78, z);
    const t = new THREE.Mesh(tire, dark); t.castShadow = true;
    w.add(t, new THREE.Mesh(hub, paint));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, k = box(dark, 0.72, 0.16, 0.22, 0, Math.sin(a) * 0.78, Math.cos(a) * 0.78, w); k.rotation.x = -a; }
    g.add(w);
    return w;
  });
  return { g, wheels, body, px: 0, pz: 0 };
}

export function moveTruck(t: Truck, x: number, y: number, z: number, yaw: number, time: number, dt: number) {
  const fwd = (x - t.px) * Math.sin(yaw) + (z - t.pz) * Math.cos(yaw);
  t.px = x; t.pz = z;
  t.g.position.set(x, y, z);
  t.g.rotation.y = yaw;
  if (Math.abs(fwd) < 3) for (const w of t.wheels) w.rotation.x += fwd / 0.78;
  const sp = Math.min(1, Math.abs(fwd) / Math.max(dt, 0.001) / 12);
  t.body.position.y = Math.sin(time * 26) * 0.03 * (0.4 + sp);
  t.body.rotation.x = -sp * 0.05;
}

export function dropTruck(t: Truck) {
  t.g.removeFromParent();
  t.g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}
