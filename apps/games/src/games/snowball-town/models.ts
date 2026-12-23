// Snowball Town's things: one painted shape per kind, so the whole town is about forty draw calls.
// The painting tools and the people come from Squeeze Street and Zombie Invasion.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { randomCharacter } from '../../hub/character';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { group, merged, mold, part } from '../squeeze-street/models';
import { KINDS, PEOPLE, rng } from './data';

export const SNOW = '#f7fbff';
// a town has over a thousand things in it, so these use as few triangles as they can get away with
export const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, r = 0) =>
  part(Math.min(w, h, d) >= 0.4 && r >= 0.08 ? new RoundedBoxGeometry(w, h, d, 1, r * 0.8) : new THREE.BoxGeometry(w, h, d), color, x, y, z);
export const cyl = (a: number, b: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 10) => part(new THREE.CylinderGeometry(a, b, h, seg), color, x, y, z);
export const ball = (r: number, color: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = r < 0.13 ? 5 : r < 0.3 ? 8 : 12) => { const m = part(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), color, x, y, z); m.scale.set(sx, sy, sz); return m; };
const cone = (r: number, h: number, color: string, x = 0, y = 0, z = 0, seg = 9) => part(new THREE.ConeGeometry(r, h, seg), color, x, y, z);
const wheel = (r: number, w: number, x: number, y: number, z: number) => { const g = group(part(new THREE.CylinderGeometry(r, r, w, 14), '#2c2f3a', 0, 0, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(r * 0.5, r * 0.5, w * 1.06, 10), '#d8dee8', 0, 0, 0, 0, 0, Math.PI / 2)); g.position.set(x, y, z); return g; };
const GLOW = '#ffd86a', WOOD = '#a8693a';

function windows(w: number, y: number, z: number, n: number, face: 1 | -1 = 1) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n);
    g.add(box(1.05, 1.15, 0.12, '#ffffff', x, y, z), box(0.82, 0.92, 0.16, GLOW, x, y, z + 0.01 * face), box(0.07, 0.92, 0.19, '#ffffff', x, y, z), box(0.82, 0.07, 0.19, '#ffffff', x, y, z), box(1.2, 0.14, 0.34, SNOW, x, y - 0.62, z + 0.05 * face));
  }
  return g;
}
/** A pointy roof with thick snow on it. The ridge runs along x. */
function roof(w: number, d: number, h: number, y: number, color: string) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(0, h); s.lineTo(d / 2, 0);
  const gable = part(new THREE.ExtrudeGeometry(s, { depth: w - 0.5, bevelEnabled: false }), color, -(w - 0.5) / 2, y, 0, 0, Math.PI / 2, 0);
  const slope = Math.atan2(h, d / 2), len = Math.hypot(h, d / 2) + 0.35, g = group(gable);
  for (const k of [1, -1]) {
    const a = box(w + 0.3, 0.22, len, color, 0, y + h / 2 - 0.06, (k * d) / 4, 0.04); a.rotation.x = k * slope; g.add(a);
    const b = box(w + 0.12, 0.3, len * 0.93, SNOW, 0, y + h / 2 + 0.17, (k * d) / 4 - k * 0.05, 0.14); b.rotation.x = k * slope; g.add(b);
  }
  return g;
}
function house(wall: string, top: string, door: string, tall = false) {
  const h = tall ? 5.2 : 3.2, g = group(box(6, h, 5.2, wall, 0, h / 2, 0, 0.08), box(6.3, 0.35, 5.5, '#8a8f9f', 0, 0.12, 0), roof(6.8, 6.2, tall ? 2.6 : 2.5, h, top));
  g.add(box(1.25, 2.1, 0.2, '#ffffff', 0, 1.05, 2.62), box(1, 1.95, 0.24, door, 0, 0.98, 2.64), ball(0.08, GLOW, 0.32, 1, 2.8), box(1.9, 0.16, 1, SNOW, 0, 2.35, 2.95), box(1.6, 0.2, 0.9, '#c8cfdb', 0, 0.1, 3));
  for (const x of [-1.95, 1.95]) { const w = windows(1.2, 1.55, 2.62, 1); w.position.x = x; g.add(w); }
  if (tall) g.add(windows(5.4, 4, 2.62, 3));
  g.add(windows(4.4, tall ? 3.6 : 1.7, -2.62, 2, -1));
  for (const x of [-3.02, 3.02]) g.add(box(0.14, 1.1, 1.1, '#ffffff', x, h * 0.6, 0), box(0.18, 0.86, 0.86, GLOW, x, h * 0.6, 0));
  g.add(box(0.85, 2.3, 0.85, '#b0563f', 1.9, h + 1.9, -1), box(1.05, 0.3, 1.05, SNOW, 1.9, h + 3.1, -1, 0.12));
  // a wreath and a string of lights
  g.add(part(new THREE.TorusGeometry(0.25, 0.09, 5, 9), '#3c9a55', 0, 1.5, 2.8), ball(0.07, '#ff5a5a', 0, 1.27, 2.88));
  for (let i = 0; i < 9; i++) g.add(ball(0.11, ['#ff5a5a', '#ffd23f', '#5ad06a', '#4fb3ff'][i % 4], -3 + i * 0.75, h - 0.08 - Math.sin((i % 3) * 1.05) * 0.12, 2.78));
  return g;
}
function pine(h: number, r: number, leaf: string, lights = false) {
  const g = group(cyl(r * 0.16, r * 0.22, h * 0.25, '#7a4e2c', 0, h * 0.1, 0, 8));
  for (let i = 0; i < 3; i++) {
    const R = r * (1 - i * 0.24), y = h * (0.32 + i * 0.24);
    g.add(cone(R, h * 0.4, leaf, 0, y, 0, 10), cone(R * 0.74, h * 0.25, SNOW, 0, y + h * 0.085, 0, 10));
    if (lights) for (let k = 0; k < 10; k++) { const a = k * 0.628 + i; g.add(ball(0.17, ['#ff5a5a', '#ffd23f', '#5ad0ff', '#ff8ad0'][k % 4], Math.sin(a) * R * 0.95, y - h * 0.17, Math.cos(a) * R * 0.95)); }
  }
  return g;
}
function car(color: string, van = false) {
  const g = new THREE.Group();
  if (van) g.add(box(1.75, 1.75, 3.7, color, 0, 1.25, -0.2, 0.2), box(1.65, 0.8, 0.7, color, 0, 0.75, 1.9, 0.16), box(1.5, 0.7, 0.1, '#8fd0f2', 0, 1.6, 1.66), box(1.8, 0.75, 0.9, '#8fd0f2', 0, 1.55, 0.9), box(1.6, 0.24, 3.4, SNOW, 0, 2.2, -0.25, 0.12), box(1.8, 0.35, 2, '#ffffff', 0, 1.15, -0.9));
  else g.add(box(1.75, 0.75, 3.6, color, 0, 0.72, 0, 0.2), box(1.5, 0.72, 1.9, color, 0, 1.36, -0.2, 0.2), box(1.54, 0.46, 1.55, '#8fd0f2', 0, 1.38, -0.2, 0.06), box(1.3, 0.46, 1.96, '#8fd0f2', 0, 1.38, -0.2, 0.06), box(1.42, 0.24, 1.75, SNOW, 0, 1.8, -0.2, 0.12), box(1.4, 0.14, 0.85, SNOW, 0, 1.12, 1.25, 0.07));
  const f = van ? 2.25 : 1.8;
  for (const x of [-0.58, 0.58]) g.add(ball(0.17, '#fff3b0', x, 0.78, f - 0.02, 1, 1, 0.5), box(0.3, 0.16, 0.08, '#ff4a4a', x, 0.8, van ? -2.06 : -1.8));
  g.add(box(1.8, 0.2, 0.2, '#dfe5ee', 0, 0.45, f), box(1.8, 0.2, 0.2, '#dfe5ee', 0, 0.45, van ? -2.05 : -1.8));
  for (const x of [-0.84, 0.84]) for (const z of van ? [-1.2, 1.35] : [-1.1, 1.1]) g.add(wheel(0.4, 0.24, x, 0.4, z));
  return g;
}
export function snowmanFace(r: number, scarf: string) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(ball(r * 0.13, '#23252e', s * r * 0.36, r * 0.26, r * 0.86), ball(r * 0.045, '#ffffff', s * r * 0.36 + r * 0.04, r * 0.32, r * 0.97));
  g.add(part(new THREE.ConeGeometry(r * 0.13, r * 0.85, 9), '#ff8a2a', 0, r * 0.02, r * 1.25, Math.PI / 2, 0, 0));
  for (let i = -2; i <= 2; i++) g.add(ball(r * 0.06, '#23252e', i * r * 0.17, -r * (0.42 - Math.abs(i) * 0.05), r * 0.86));
  g.add(part(new THREE.TorusGeometry(r * 0.78, r * 0.17, 6, 14), scarf, 0, -r * 0.78, 0, Math.PI / 2, 0, 0), box(r * 0.3, r * 1, r * 0.14, scarf, r * 0.42, -r * 1.22, r * 0.86, 0.04));
  return g;
}

/** Things that come in a few colors. */
const VARIANTS: Record<string, (() => THREE.Object3D)[]> = {
  car: ['#f25f4c', '#ffc93c', '#3fb98a', '#6f7ff0'].map((c) => () => car(c)),
  van: ['#34a3e0', '#ff9a4a'].map((c) => () => car(c, true)),
  house: [['#f29b7a', '#8c4a3c', '#3f8f6a'], ['#f7d27c', '#5a6f8f', '#d9483f'], ['#9fd3a6', '#8c5a3c', '#3f6fd0'], ['#e8a6c8', '#6a4a7c', '#2f7f6a']].map(([a, b, c]) => () => house(a, b, c)),
  house2: [['#8fb7ea', '#4a5f8f', '#d9483f'], ['#f2c9a0', '#8c4a3c', '#3f8f6a']].map(([a, b, c]) => () => house(a, b, c, true)),
  present: [['#8a5cf0', '#ffd23f'], ['#e8455a', '#ffffff'], ['#2fa58c', '#ffd23f']].map(([a, b]) => () => present(a, b)),
  mitten: ['#e8455a', '#3c7be0', '#3cb85a'].map((c) => () => mitten(c)),
};
const mitten = (c: string) => group(ball(0.19, c, 0, 0.17, 0.04, 1, 0.7, 1.2), ball(0.09, c, 0.2, 0.16, 0.02), box(0.32, 0.2, 0.16, '#ffffff', 0, 0.16, -0.21, 0.05));
const present = (c: string, r: string) => group(box(0.5, 0.42, 0.5, c, 0, 0.21, 0, 0.03), box(0.12, 0.44, 0.52, r, 0, 0.215, 0), box(0.52, 0.44, 0.12, r, 0, 0.215, 0), ball(0.1, r, 0.09, 0.47, 0, 1.2, 0.7, 0.8), ball(0.1, r, -0.09, 0.47, 0, 1.2, 0.7, 0.8));

const MAKE: Record<string, () => THREE.Object3D> = {
  carrot: () => { const c = part(new THREE.ConeGeometry(0.13, 0.55, 8), '#ff8a2a', 0, 0.16, 0, Math.PI / 2, 0, 0); return group(c, ball(0.08, '#4fb554', 0, 0.17, -0.3, 1, 1, 1.5), ball(0.06, '#6cc95e', 0.07, 0.2, -0.36), ball(0.06, '#6cc95e', -0.07, 0.2, -0.36)); },
  cone: () => group(box(0.56, 0.08, 0.56, '#ff7a2a', 0, 0.04, 0, 0.02), cone(0.22, 0.7, '#ff7a2a', 0, 0.42, 0, 12), cyl(0.12, 0.16, 0.14, '#ffffff', 0, 0.4, 0, 12)),
  hydrant: () => group(cyl(0.24, 0.24, 0.12, '#c93a3a', 0, 0.06, 0), cyl(0.17, 0.18, 0.62, '#f0504a', 0, 0.4, 0), ball(0.18, '#f0504a', 0, 0.72, 0), box(0.62, 0.17, 0.17, '#ffd23f', 0, 0.5, 0, 0.05), cyl(0.09, 0.09, 0.12, '#ffd23f', 0, 0.55, 0.2), ball(0.15, SNOW, 0, 0.85, 0, 1, 0.5, 1)),
  mailbox: () => group(box(0.12, 0.75, 0.12, WOOD, 0, 0.37, 0), box(0.44, 0.42, 0.68, '#3f7de8', 0, 0.95, 0, 0.1), box(0.36, 0.3, 0.04, '#2b5fc0', 0, 0.95, 0.35), box(0.05, 0.34, 0.12, '#ff4a4a', 0.25, 1.12, 0.05), box(0.42, 0.14, 0.66, SNOW, 0, 1.2, 0, 0.07)),
  bin: () => group(cyl(0.34, 0.28, 0.82, '#7b8798', 0, 0.42, 0, 14), cyl(0.38, 0.38, 0.1, '#5e6878', 0, 0.86, 0, 14), box(0.2, 0.08, 0.06, '#5e6878', 0, 0.97, 0), ball(0.34, SNOW, 0, 0.92, 0, 1, 0.35, 1)),
  sled: () => group(box(0.72, 0.09, 1.3, '#d9483f', 0, 0.32, 0), box(0.1, 0.1, 1.55, '#ffd23f', -0.3, 0.09, 0.05), box(0.1, 0.1, 1.55, '#ffd23f', 0.3, 0.09, 0.05), box(0.07, 0.24, 0.07, WOOD, -0.3, 0.2, 0.4), box(0.07, 0.24, 0.07, WOOD, 0.3, 0.2, 0.4), box(0.07, 0.24, 0.07, WOOD, -0.3, 0.2, -0.4), box(0.07, 0.24, 0.07, WOOD, 0.3, 0.2, -0.4)),
  bush: () => group(ball(0.52, '#4d9a58', 0, 0.4, 0, 1.1, 0.85, 1), ball(0.38, '#5bae62', 0.42, 0.33, 0.12), ball(0.36, '#5bae62', -0.4, 0.3, -0.05), ball(0.42, SNOW, 0, 0.68, 0, 1.05, 0.4, 0.95), ball(0.07, '#ff4a4a', 0.2, 0.55, 0.48), ball(0.07, '#ff4a4a', -0.25, 0.42, 0.45)),
  fence: () => group(...[-0.7, -0.24, 0.24, 0.7].map((x) => box(0.2, 0.92, 0.09, '#ffffff', x, 0.46, 0, 0.03)), box(1.85, 0.13, 0.08, '#e6ebf4', 0, 0.62, -0.06), box(1.85, 0.13, 0.08, '#e6ebf4', 0, 0.28, -0.06), box(1.8, 0.1, 0.16, SNOW, 0, 0.94, 0, 0.05)),
  bike: () => { const g = new THREE.Group(); for (const z of [-0.5, 0.5]) g.add(part(new THREE.TorusGeometry(0.33, 0.055, 4, 12), '#2c2f3a', 0, 0.37, z, 0, Math.PI / 2, 0)); const bar = (l: number, y: number, z: number, a: number) => { const b = box(0.08, 0.08, l, '#23b5a4', 0, y, z); b.rotation.x = a; return b; }; g.add(bar(0.8, 0.62, 0.02, -0.12), bar(0.6, 0.5, 0.12, 0.9), bar(0.5, 0.55, -0.32, -0.9), bar(0.6, 0.62, 0.46, 1.35), box(0.15, 0.09, 0.32, '#3a3f4a', 0, 0.86, -0.26, 0.04), box(0.6, 0.07, 0.07, '#3a3f4a', 0, 0.96, 0.42)); return g; },
  bench: () => group(...[0, 0.17, 0.34].map((z) => box(1.7, 0.09, 0.14, WOOD, 0, 0.5, z - 0.12)), box(1.7, 0.16, 0.08, WOOD, 0, 0.74, -0.24), box(1.7, 0.16, 0.08, WOOD, 0, 0.98, -0.28), ...[-0.7, 0.7].map((x) => box(0.1, 0.5, 0.5, '#3a4356', x, 0.25, 0.03)), box(1.6, 0.1, 0.4, SNOW, 0, 0.58, 0.06, 0.05), box(1.6, 0.1, 0.12, SNOW, 0, 1.09, -0.28, 0.05)),
  snowkid: () => { const f = snowmanFace(0.27, '#3fae5a'); f.position.y = 1.3; return group(ball(0.52, SNOW, 0, 0.42, 0), ball(0.38, SNOW, 0, 0.94, 0), ball(0.27, SNOW, 0, 1.3, 0), f, cyl(0.27, 0.27, 0.04, '#2b2d38', 0, 1.52, 0), cyl(0.18, 0.18, 0.26, '#2b2d38', 0, 1.66, 0), box(0.5, 0.05, 0.05, '#7a4e2c', 0.55, 1.05, 0), box(0.5, 0.05, 0.05, '#7a4e2c', -0.55, 1.05, 0)); },
  lamp: () => group(cyl(0.2, 0.26, 0.3, '#33405a', 0, 0.15, 0, 10), cyl(0.07, 0.1, 3, '#33405a', 0, 1.7, 0, 8), box(0.5, 0.62, 0.5, '#33405a', 0, 3.45, 0, 0.05), box(0.54, 0.46, 0.38, GLOW, 0, 3.45, 0, 0.03), box(0.38, 0.46, 0.54, GLOW, 0, 3.45, 0, 0.03), cone(0.46, 0.34, '#33405a', 0, 3.9, 0, 4), ball(0.32, SNOW, 0, 3.98, 0, 1, 0.45, 1)),
  pine: () => pine(3.4, 1.15, '#3b8f5e'),
  stall: () => group(box(2.6, 1, 1.5, '#c9743c', 0, 0.5, 0), box(2.8, 0.12, 1.7, '#f2d9a8', 0, 1.05, 0), ...[-1.2, 1.2].flatMap((x) => [box(0.12, 1.5, 0.12, WOOD, x, 1.8, 0.65), box(0.12, 1.5, 0.12, WOOD, x, 1.8, -0.65)]), ...[0, 1, 2, 3, 4, 5].map((i) => box(0.52, 0.14, 2.1, i % 2 ? '#ffffff' : '#e8455a', -1.3 + i * 0.52, 2.6, 0, 0.03)), box(2.9, 0.22, 1.9, SNOW, 0, 2.76, -0.08, 0.1), cyl(0.2, 0.16, 0.36, '#ffffff', -0.5, 1.28, 0.3), cyl(0.17, 0.17, 0.03, '#6b3f24', -0.5, 1.46, 0.3), cyl(0.2, 0.16, 0.36, '#ffd23f', 0.3, 1.28, 0.3), cyl(0.34, 0.34, 0.7, '#b9c2d0', 0.9, 1.45, -0.2)),
  bigpine: () => pine(5.6, 1.75, '#2f7f55'),
  shed: () => group(box(3.2, 2, 2.8, '#b4553c', 0, 1, 0), box(1.3, 1.6, 0.12, '#8d3c2a', 0, 0.8, 1.42), box(1.5, 0.12, 0.16, '#ffffff', 0, 1.65, 1.44), box(0.12, 1.7, 0.16, '#ffffff', -0.7, 0.85, 1.44), box(0.12, 1.7, 0.16, '#ffffff', 0.7, 0.85, 1.44), roof(3.7, 3.5, 1.3, 2, '#7c4632')),
  bus: () => { const y = '#ffc02e', g = group(box(2.2, 2.1, 6, y, 0, 1.6, -0.4, 0.22), box(2, 1.05, 1.1, y, 0, 1.05, 3, 0.18), box(1.9, 0.8, 0.1, '#8fd0f2', 0, 2.05, 2.62), box(2.26, 0.12, 5.8, '#2c2f3a', 0, 1.35, -0.4), box(2, 0.28, 5.7, SNOW, 0, 2.72, -0.4, 0.14)); for (let i = 0; i < 5; i++) g.add(box(2.25, 0.68, 0.82, '#8fd0f2', 0, 2.02, -2.8 + i * 1.12)); for (const x of [-1, 1]) for (const z of [-2.1, 2.4]) g.add(wheel(0.52, 0.32, x, 0.52, z)); for (const x of [-0.65, 0.65]) g.add(ball(0.19, '#fff3b0', x, 1.05, 3.54, 1, 1, 0.5)); g.add(box(2.1, 0.22, 0.2, '#2c2f3a', 0, 0.6, 3.55)); return g; },
  shop: () => { const g = group(box(7, 4.2, 5.6, '#e9c48d', 0, 2.1, 0, 0.08), box(7.4, 0.5, 6, '#a8623c', 0, 4.35, 0), box(7.1, 0.36, 5.7, SNOW, 0, 4.68, 0, 0.16), box(4.6, 2, 0.16, '#ffffff', -0.9, 1.45, 2.8), box(4.3, 1.75, 0.2, GLOW, -0.9, 1.45, 2.82), box(1.3, 2.3, 0.2, '#ffffff', 2.4, 1.15, 2.8), box(1.05, 2.1, 0.24, '#2f7f6a', 2.4, 1.05, 2.82)); for (let i = 0; i < 9; i++) { const a = box(0.78, 0.12, 1.3, i % 2 ? '#ffffff' : '#2fa58c', -3.12 + i * 0.78, 2.85, 3.3, 0.03); a.rotation.x = 0.35; g.add(a); } g.add(box(4.4, 0.8, 0.3, '#2fa58c', 0, 3.6, 2.85, 0.1), cyl(0.3, 0.24, 0.5, '#ffffff', 0, 3.6, 3.1), ball(0.2, '#e8455a', 0.95, 3.6, 3), ball(0.2, '#ffd23f', -0.95, 3.6, 3)); g.add(windows(5, 2.4, -2.82, 3, -1)); for (const x of [-3.52, 3.52]) g.add(box(0.14, 1.3, 1.6, '#ffffff', x, 2.2, 0), box(0.18, 1.05, 1.35, GLOW, x, 2.2, 0)); return g; },
  towntree: () => { const g = pine(11, 3.3, '#2b8a55', true); g.add(part(new THREE.OctahedronGeometry(0.75), '#ffd23f', 0, 11.6, 0)); return g; },
  school: () => { const g = group(box(12, 4.6, 7, '#c9553f', 0, 2.3, 0, 0.1), box(12.5, 0.4, 7.5, '#f7ead2', 0, 4.7, 0), box(12.1, 0.4, 7.1, SNOW, 0, 5, 0, 0.18), box(3.8, 6, 1.6, '#d9674f', 0, 3, 3.2), roof(4.2, 2.6, 1.3, 6, '#7c3a30').translateZ(3.2), cyl(0.75, 0.75, 0.16, '#ffffff', 0, 5, 4.05)); (g.children[g.children.length - 1] as THREE.Mesh).rotation.x = Math.PI / 2; g.add(box(0.08, 0.5, 0.06, '#23252e', 0, 5.2, 4.16), box(0.4, 0.08, 0.06, '#23252e', 0.16, 5, 4.16), box(1.9, 2.5, 0.2, '#ffffff', 0, 1.25, 4.02), box(0.78, 2.3, 0.24, '#3f7de8', -0.43, 1.15, 4.04), box(0.78, 2.3, 0.24, '#3f7de8', 0.43, 1.15, 4.04), box(3, 0.24, 1.2, '#c8cfdb', 0, 0.12, 4.6)); for (const x of [-4, 4]) for (const y of [1.4, 3.4]) { const w = windows(3.2, y, 3.52, 2); w.position.x = x; g.add(w); } g.add(windows(10, 2.4, -3.52, 5, -1)); return g; },
  clock: () => { const g = group(box(4, 9, 4, '#cfb89a', 0, 4.5, 0, 0.12), box(4.5, 0.6, 4.5, '#9c8468', 0, 0.3, 0), box(4.6, 0.5, 4.6, '#9c8468', 0, 9.1, 0), box(3.4, 2.6, 3.4, '#cfb89a', 0, 10.5, 0), cone(3.2, 3.6, '#3d6f8c', 0, 13.6, 0, 4), cone(2.1, 2.3, SNOW, 0, 14.4, 0, 4), ball(0.3, '#ffd23f', 0, 15.6, 0)); (g.children[4] as THREE.Mesh).rotation.y = (g.children[5] as THREE.Mesh).rotation.y = Math.PI / 4; for (let i = 0; i < 4; i++) { const f = group(cyl(1.35, 1.35, 0.2, '#ffffff', 0, 0, 0, 24), cyl(1.15, 1.15, 0.24, '#fff3c0', 0, 0, 0, 24), box(0.14, 0.28, 0.9, '#23252e', 0, 0, -0.4), box(0.65, 0.28, 0.14, '#23252e', 0.28, 0, 0)); f.rotation.x = Math.PI / 2; const h = group(f); f.position.set(0, 7, 2.05); h.rotation.y = i * Math.PI / 2; g.add(h); const w = group(box(1, 1.5, 0.12, GLOW, 0, 3.4, 2.02), box(1, 1.3, 0.12, GLOW, 0, 10.4, 1.72)); w.rotation.y = i * Math.PI / 2; g.add(w); } return g; },
};

const WARM = ['#e0443c', '#3c7be0', '#3cb85a', '#f0c43a', '#9a5ae0', '#ff7eb6'];
/** The same townspeople from far away: a handful of blocks. */
export function farPeople(): THREE.BufferGeometry[] {
  return Array.from({ length: PEOPLE }, (_, i) => merged(group(
    box(0.17, 0.3, 0.2, '#3a4560', -0.11, 0.15, 0), box(0.17, 0.3, 0.2, '#3a4560', 0.11, 0.15, 0), box(0.46, 0.42, 0.28, WARM[i], 0, 0.5, 0), box(0.12, 0.38, 0.14, WARM[i], -0.3, 0.5, 0), box(0.12, 0.38, 0.14, WARM[i], 0.3, 0.5, 0),
    box(0.56, 0.44, 0.48, ['#f6d7b8', '#e0a878', '#9a6440'][i % 3], 0, 0.93, 0), box(0.6, 0.2, 0.52, WARM[(i + 2) % PEOPLE], 0, 1.2, 0), box(0.07, 0.1, 0.02, '#23252e', -0.12, 0.95, 0.25), box(0.07, 0.1, 0.02, '#23252e', 0.12, 0.95, 0.25)))!);
}

/** The shapes of every kind of thing (one for each color it comes in), painted, standing on y = 0. */
export function shapes(): THREE.BufferGeometry[][] {
  const rnd = rng(8123);
  return KINDS.map((k) => {
    if (k.id.startsWith('person')) {
      const i = +k.id.slice(6), m = mold({ ...randomCharacter(rnd), cape: 'none', hat: 'beanie', hatColor: WARM[(i + 2) % PEOPLE], shirtColor: WARM[i % PEOPLE], pants: 'pants' });
      const paint = new THREE.MeshBasicMaterial(), g = new THREE.Group(); // merged() keeps the paint that's already on a shape
      g.add(new THREE.Mesh(m.body, paint)); for (const l of m.legs) { const o = new THREE.Mesh(l.g, paint); o.position.copy(l.at); g.add(o); }
      return [mergeVertices(merged(g)!)];
    }
    return (VARIANTS[k.id] ?? [MAKE[k.id]]).map((f) => mergeVertices(merged(f())!));
  });
}

/** A lumpy snowball, radius 1. */
export function snowball(seed = 1, detail = 4): THREE.BufferGeometry {
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail * 3).deleteAttribute('normal').deleteAttribute('uv')), p = g.getAttribute('position'), v = new THREE.Vector3(), rnd = rng(seed);
  const waves = Array.from({ length: 9 }, () => ({ d: new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), f: 4 + rnd() * 9, o: rnd() * 6 }));
  const c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); let n = 0; for (const w of waves) n += Math.sin(v.dot(w.d) * w.f + w.o);
    n /= 9; v.multiplyScalar(1 + n * 0.07); p.setXYZ(i, v.x, v.y, v.z);
    col.set('#dcebfa').lerp(new THREE.Color('#ffffff'), Math.min(1, Math.max(0, 0.62 + n * 1.5))).toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  return g;
}
