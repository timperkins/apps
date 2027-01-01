// Build Royale's 3D models, all built in code: the island, the weapons, chests, ammo, surfboards, parachutes,
// the balloon crate, the big wave everyone starts on and the tsunami. Colors live in the shapes themselves (vertex colors), so a whole piece of
// the island, or a whole gun, is a single thing to draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from '../zombie-invasion/models';
import { CONE_H, KIND, TILE, THICK, WALL_H, cells, partsOf } from './builds';
import { WEAPONS } from './sim';
import { LAND, WAVE_HALF, noise, rng, waveY, type Box, type TreeAt, type World } from './world';

export { toon };
type Geo = THREE.BufferGeometry;
const col = new THREE.Color();

/** Gives a shape one color and drops what merging doesn't need. */
export function paint(geo: Geo, color: string, k = 1): Geo {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
  col.set(color).multiplyScalar(k);
  const n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.toArray(arr, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
export const paintMat = toon({ vertexColors: true });
const flatMat = toon({ vertexColors: true });
flatMat.userData.outlineParameters = { visible: false };

function solid(parts: Geo[], shadow = true) {
  const m = new THREE.Mesh(mergeGeometries(parts)!, paintMat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
const bx = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, rx = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c);
/** A tube along z. */
const tube = (r0: number, r1: number, len: number, x: number, y: number, z: number, c: string, n = 10) => paint(new THREE.CylinderGeometry(r1, r0, len, n).rotateX(Math.PI / 2).translate(x, y, z), c);
const ball = (r: number, x: number, y: number, z: number, c: string, sx = 1, sy = 1, sz = 1) => paint(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), c);

// ---------- weapons: guns point along +z with the grip at the middle; melee points up ----------
const K = '#23262b', D = '#3a3f47', S = '#c3ccd6', O = '#8a5a34', G = '#f2b93a';
const GUNS: Record<string, () => Geo[]> = {
  sword: () => [tube(0.03, 0.03, 0.01, 0, 0, 0, O), paint(new THREE.CylinderGeometry(0.025, 0.028, 0.2, 8).translate(0, 0.04, 0), '#5b2f8a'), bx(0.3, 0.05, 0.06, 0, 0.16, 0, G), bx(0.085, 0.72, 0.025, 0, 0.54, 0, '#dcecf6'), paint(new THREE.ConeGeometry(0.06, 0.14, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3).translate(0, 0.97, 0), '#dcecf6'), ball(0.04, 0, -0.07, 0, G)],
  hammer: () => [paint(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 8).translate(0, 0.4, 0), O), tube(0.17, 0.17, 0.5, 0, 0.86, 0, '#e8574a', 14), tube(0.19, 0.19, 0.07, 0, 0.86, 0.25, G, 14), tube(0.19, 0.19, 0.07, 0, 0.86, -0.25, G, 14)],
  pickaxe: () => [paint(new THREE.CylinderGeometry(0.028, 0.034, 0.9, 8).translate(0, 0.36, 0), O), bx(0.13, 0.13, 0.15, 0, 0.78, 0, '#2f8f8a'), ...[-1, 1].flatMap((d) => [paint(new THREE.BoxGeometry(0.075, 0.085, 0.24).rotateX(d * 0.25).translate(0, 0.77, d * 0.17), S), paint(new THREE.ConeGeometry(0.052, 0.22, 4).rotateX(d * 1.95).translate(0, 0.7, d * 0.37), '#dcecf6')]), bx(0.05, 0.07, 0.05, 0, 0.02, 0, G)],
  zap: () => [tube(0.05, 0.03, 0.3, 0, 0.05, 0.14, '#ffffff'), ball(0.085, 0, 0.06, -0.02, '#dff1ff'), ...[0.12, 0.2, 0.28].map((z, i) => tube(0.075 - i * 0.012, 0.075 - i * 0.012, 0.025, 0, 0.05, z, G)), bx(0.05, 0.14, 0.06, 0, -0.06, -0.02, '#7fb8ea', -0.25)],
  pistol: () => [bx(0.065, 0.08, 0.28, 0, 0.05, 0.09, '#5d7fa8'), bx(0.055, 0.15, 0.07, 0, -0.05, 0, K, -0.25), tube(0.018, 0.018, 0.06, 0, 0.06, 0.25, K)],
  revolver: () => [tube(0.022, 0.022, 0.32, 0, 0.07, 0.24, S), tube(0.05, 0.05, 0.12, 0, 0.05, 0.05, D, 8), bx(0.05, 0.16, 0.07, 0, -0.06, -0.03, O, -0.35), bx(0.02, 0.05, 0.03, 0, 0.11, -0.03, K), bx(0.045, 0.05, 0.2, 0, 0.03, 0.02, S)],
  smg: () => [bx(0.075, 0.12, 0.34, 0, 0.04, 0.1, '#f5c93b'), bx(0.08, 0.125, 0.05, 0, 0.04, 0.06, K), bx(0.08, 0.125, 0.05, 0, 0.04, 0.18, K), bx(0.05, 0.22, 0.06, 0, -0.1, 0.13, K), bx(0.05, 0.13, 0.06, 0, -0.06, -0.03, K, -0.2), tube(0.02, 0.02, 0.12, 0, 0.05, 0.32, K)],
  rifle: () => [bx(0.07, 0.11, 0.5, 0, 0.03, 0.14, '#4f7a5a'), tube(0.02, 0.018, 0.34, 0, 0.05, 0.54, K), bx(0.05, 0.2, 0.08, 0, -0.1, 0.2, D, 0.25), bx(0.05, 0.13, 0.06, 0, -0.06, -0.02, K, -0.25), bx(0.055, 0.11, 0.22, 0, 0, -0.2, '#4f7a5a'), bx(0.03, 0.05, 0.14, 0, 0.11, 0.1, G)],
  triple: () => [bx(0.07, 0.1, 0.42, 0, 0.03, 0.12, '#8d63c9'), ...[-0.03, 0, 0.03].map((x) => tube(0.012, 0.012, 0.34, x, 0.05, 0.48, K, 6)), bx(0.045, 0.17, 0.07, 0, -0.09, 0.16, D), bx(0.05, 0.13, 0.06, 0, -0.06, -0.04, K, -0.25), bx(0.05, 0.12, 0.2, 0, 0, -0.18, '#8d63c9'), tube(0.028, 0.028, 0.14, 0, 0.11, 0.1, K)],
  shotgun: () => [tube(0.03, 0.03, 0.66, -0.032, 0.05, 0.32, S), tube(0.03, 0.03, 0.66, 0.032, 0.05, 0.32, S), bx(0.11, 0.1, 0.18, 0, 0.03, 0, D), bx(0.09, 0.07, 0.24, 0, 0, 0.32, O), bx(0.065, 0.12, 0.34, 0, -0.04, -0.22, O, 0.2)],
  autoshot: () => [bx(0.09, 0.13, 0.4, 0, 0.03, 0.1, '#d8432f'), tube(0.036, 0.036, 0.3, 0, 0.06, 0.42, K), tube(0.09, 0.09, 0.09, 0, -0.07, 0.17, D, 12), bx(0.05, 0.14, 0.06, 0, -0.07, -0.05, K, -0.25), bx(0.06, 0.11, 0.18, 0, 0, -0.18, K)],
  scout: () => [bx(0.065, 0.09, 0.52, 0, 0.02, 0.12, '#b98a54'), tube(0.018, 0.015, 0.5, 0, 0.05, 0.58, K), tube(0.032, 0.032, 0.2, 0, 0.12, 0.12, D), bx(0.045, 0.13, 0.08, 0, -0.07, 0.17, K), bx(0.055, 0.13, 0.28, 0, -0.03, -0.22, '#b98a54', 0.15)],
  sniper: () => [bx(0.07, 0.1, 0.56, 0, 0.02, 0.1, '#3f6f8f'), tube(0.02, 0.016, 0.78, 0, 0.05, 0.74, K), tube(0.045, 0.045, 0.06, 0, 0.05, 1.12, K), tube(0.035, 0.045, 0.34, 0, 0.13, 0.12, K), tube(0.038, 0.038, 0.01, 0, 0.13, 0.295, '#69dcff'), bx(0.06, 0.14, 0.32, 0, -0.03, -0.27, '#3f6f8f', 0.12), bx(0.02, 0.16, 0.02, -0.05, -0.08, 0.5, K), bx(0.02, 0.16, 0.02, 0.05, -0.08, 0.5, K)],
  minigun: () => [...[0, 1, 2, 3, 4, 5].map((i) => tube(0.02, 0.02, 0.62, Math.cos(i * 1.047) * 0.06, Math.sin(i * 1.047) * 0.06, 0.46, S, 6)), tube(0.1, 0.1, 0.05, 0, 0, 0.7, K, 14), tube(0.12, 0.12, 0.3, 0, 0, 0.04, '#e07b2c', 14), bx(0.05, 0.14, 0.05, 0, 0.16, 0.05, K), bx(0.2, 0.18, 0.2, 0.14, -0.1, 0, D)],
  crossbow: () => [bx(0.06, 0.07, 0.68, 0, 0, 0.12, O), bx(0.05, 0.13, 0.06, 0, -0.08, -0.05, O, -0.25), ...[-1, 1].map((s) => paint(new THREE.BoxGeometry(0.36, 0.03, 0.05).rotateY(s * 0.45).translate(s * 0.17, 0.02, 0.36), '#3f9d8d')), bx(0.6, 0.008, 0.008, 0, 0.03, 0.2, '#f4f4f0'), tube(0.012, 0.012, 0.5, 0, 0.055, 0.24, '#f0d9a0', 6), paint(new THREE.ConeGeometry(0.03, 0.08, 6).rotateX(Math.PI / 2).translate(0, 0.055, 0.52), S)],
  flame: () => [tube(0.09, 0.09, 0.44, 0, -0.12, 0.04, '#e0442f', 14), tube(0.035, 0.045, 0.56, 0, 0.04, 0.26, D), tube(0.045, 0.075, 0.12, 0, 0.04, 0.58, S), bx(0.045, 0.12, 0.05, 0, -0.02, -0.05, K), ball(0.03, 0, 0.04, 0.65, '#ffb640')],
  laser: () => [bx(0.09, 0.12, 0.42, 0, 0.03, 0.1, '#f1f3f6'), bx(0.095, 0.03, 0.36, 0, 0.04, 0.12, '#ff3b5c'), tube(0.05, 0.03, 0.2, 0, 0.04, 0.4, '#f1f3f6', 12), ball(0.032, 0, 0.04, 0.51, '#ff3b5c'), bx(0.05, 0.13, 0.06, 0, -0.07, -0.02, D, -0.25), bx(0.03, 0.08, 0.12, 0, 0.12, 0.04, D)],
  freeze: () => [ball(0.11, 0, 0.05, 0.02, '#8fe4ff', 1, 1, 1.2), tube(0.05, 0.035, 0.34, 0, 0.05, 0.28, '#e9f8ff', 12), ...[0.2, 0.3, 0.4].map((z) => tube(0.07, 0.07, 0.02, 0, 0.05, z, '#3aa0e8', 12)), ball(0.035, 0, 0.05, 0.47, '#8fe4ff'), bx(0.05, 0.14, 0.06, 0, -0.08, -0.03, '#3a68a8', -0.25)],
  clogger: () => [tube(0.05, 0.05, 0.4, 0, 0.05, 0.1, '#35b3a4', 12), tube(0.058, 0.058, 0.04, 0, 0.05, 0.05, G, 12), tube(0.02, 0.02, 0.24, 0, 0.05, 0.4, O), tube(0.045, 0.12, 0.13, 0, 0.05, 0.56, '#e2574c', 14), tube(0.125, 0.125, 0.03, 0, 0.05, 0.635, '#c33f38', 14), bx(0.05, 0.14, 0.06, 0, -0.07, -0.02, K, -0.25), ball(0.07, 0, 0.12, -0.08, '#8fe0d6')],
  bouncer: () => [tube(0.075, 0.085, 0.42, 0, 0.05, 0.3, '#58b84a', 14), tube(0.13, 0.13, 0.18, 0, 0.02, 0.04, D, 8), bx(0.05, 0.14, 0.06, 0, -0.1, -0.06, K, -0.25), bx(0.06, 0.12, 0.22, 0, 0, -0.18, '#58b84a'), ball(0.06, 0, 0.05, 0.48, '#e6ff4a')],
  rocket: () => [tube(0.095, 0.095, 1.05, 0, 0.05, 0.12, '#4d6fb0', 14), tube(0.1, 0.14, 0.14, 0, 0.05, 0.7, G, 14), tube(0.14, 0.1, 0.14, 0, 0.05, -0.44, G, 14), bx(0.05, 0.16, 0.06, 0, -0.1, 0.06, K), bx(0.04, 0.09, 0.12, 0.1, 0.16, 0.16, K), paint(new THREE.ConeGeometry(0.075, 0.16, 10).rotateX(Math.PI / 2).translate(0, 0.05, 0.8), '#e8432f')],
  bomb: () => [ball(0.15, 0, 0.12, 0, '#2f3340'), paint(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 8).translate(0, 0.27, 0), S), paint(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6).rotateZ(0.5).translate(-0.03, 0.34, 0), '#e8d8b0'), ball(0.03, -0.06, 0.4, 0, '#ff8a30')],
  juice: () => [bx(0.2, 0.28, 0.14, 0, 0.14, 0, '#3f9dff'), bx(0.205, 0.1, 0.145, 0, 0.13, 0, '#e6f7ff'), paint(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6).rotateZ(-0.3).translate(0.05, 0.35, 0), '#ff6a8a')],
  medkit: () => [bx(0.42, 0.28, 0.2, 0, 0.14, 0, '#f7f7f4'), bx(0.18, 0.06, 0.21, 0, 0.14, 0, '#e8362f'), bx(0.06, 0.18, 0.21, 0, 0.14, 0, '#e8362f'), bx(0.14, 0.04, 0.05, 0, 0.3, 0, D)],
};
const weaponGeo = new Map<number, Geo>();
export function buildWeapon(wi: number): THREE.Group {
  const g = new THREE.Group(), make = GUNS[WEAPONS[wi]?.id];
  if (!make) return g;
  let geo = weaponGeo.get(wi);
  if (!geo) { geo = mergeGeometries(make())!; geo.userData.keep = true; weaponGeo.set(wi, geo); }
  const m = new THREE.Mesh(geo, paintMat);
  m.castShadow = true;
  g.add(m);
  return g;
}

let crownGeo: Geo | null = null;
/** The powerful player's crown, in 9 vs 1. */
export function buildCrown() {
  if (!crownGeo) {
    crownGeo = mergeGeometries([paint(new THREE.CylinderGeometry(0.2, 0.18, 0.1, 16), G), ...[0, 1, 2, 3, 4, 5].flatMap((i) => { const x = Math.cos(i * 1.047) * 0.17, z = Math.sin(i * 1.047) * 0.17; return [paint(new THREE.ConeGeometry(0.055, 0.15, 4).translate(x, 0.11, z), G), ball(0.026, x, 0.19, z, i % 2 ? '#ff4f64' : '#4ab8ff')]; })])!;
    crownGeo.userData.keep = true;
  }
  return new THREE.Mesh(crownGeo, paintMat);
}

let cloudGeo: Geo | null = null;
/** The little cloud you ride once you're out. */
export function buildCloud() {
  if (!cloudGeo) {
    cloudGeo = mergeGeometries([[0, 0, 0, 0.62], [0.55, -0.02, 0.1, 0.45], [-0.55, -0.02, -0.05, 0.47], [0.2, -0.04, 0.5, 0.42], [-0.25, -0.04, -0.5, 0.44], [0.95, -0.08, -0.05, 0.28], [-0.95, -0.08, 0.1, 0.3]].map(([x, y, z, r], i) => ball(r, x, y, z, i % 3 ? '#ffffff' : '#e6f3ff', 1, 0.62, 1)))!;
    cloudGeo.userData.keep = true;
  }
  return new THREE.Mesh(cloudGeo, paintMat);
}

// ---------- what people build: cream planks in a teal frame ----------
const PLANKS = ['#f0d9a8', '#e6c98e', '#f5e2b8', '#dfc083'], FRAME = '#2f8f8a';
/** A flat triangle facing up or down. */
function tri(p: number[][], c: string, up: boolean) {
  const n = (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]);
  const v = n > 0 === up ? p : [p[0], p[2], p[1]], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
  g.computeVertexNormals();
  return paint(g, c);
}
/** A wall or floor: long boards that run right across, with a neat frame round the outside and round every hole. */
function boards(k: number, d: number, m: number): Geo[] {
  const wall = k === KIND.wall, n = cells(k), A = TILE / n, B = (wall ? WALL_H : TILE) / n, rows = wall ? 2 : 3, F = 0.13, out: Geo[] = [];
  // a goes along the boards, b across them: on a wall along and up, on a floor z and x
  const kept = (a: number, b: number) => a >= 0 && b >= 0 && a < n && b < n && !(m & (1 << (wall ? b * n + a : a * n + b)));
  const box = (a0: number, a1: number, b0: number, b1: number, t: number, c: string) => {
    const a = (a0 + a1) / 2, b = (b0 + b1) / 2, w = a1 - a0, h = b1 - b0;
    out.push(!wall ? bx(h, t, w, b, 0.05 - THICK / 2, a, c) : d === 0 ? bx(w, h, t, a, b, 0, c) : bx(t, h, w, 0, b, a, c));
  };
  for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
    if (!kept(a, b)) continue;
    const a0 = a * A, a1 = a0 + A, b0 = b * B, b1 = b0 + B;
    if (!kept(a - 1, b)) {
      let e = a; while (kept(e + 1, b)) e++;
      box(a0, (e + 1) * A, b0, b1, THICK * 0.6, '#b98f55'); // seen as the thin lines between the boards
      for (let r = 0; r < rows; r++) box(a0, (e + 1) * A, b0 + (r * B) / rows + 0.02, b0 + ((r + 1) * B) / rows - 0.02, THICK, PLANKS[(b * rows + r) % 4]);
    }
    const T = THICK + 0.05;
    if (!kept(a - 1, b)) box(a0, a0 + F, b0, b1, T, FRAME);
    if (!kept(a + 1, b)) box(a1 - F, a1, b0, b1, T, FRAME);
    if (!kept(a, b - 1)) box(a0, a1, b0, b0 + F, T, FRAME);
    if (!kept(a, b + 1)) box(a0, a1, b1 - F, b1, T, FRAME);
    // the corner of a hole that only touches this square at a point
    for (const i of [-1, 1]) for (const j of [-1, 1]) if (kept(a + i, b) && kept(a, b + j) && !kept(a + i, b + j)) box(i < 0 ? a0 : a1 - F, i < 0 ? a0 + F : a1, j < 0 ? b0 : b1 - F, j < 0 ? b0 + F : b1, T, FRAME);
  }
  return out;
}
const pieceGeo = new Map<string, Geo>();
/** The shape of a built piece, measured from its tile's corner. */
export function buildPiece(k: number, d: number, m: number): Geo {
  const key = `${k},${d},${m}`;
  let geo = pieceGeo.get(key);
  if (geo) return geo;
  const out: Geo[] = [];
  if (k === KIND.wall || k === KIND.floor) out.push(...boards(k, d, m));
  else if (k === KIND.base) {
    // a low wooden step with a post, and a big green cross on top
    const c = TILE / 2, GREEN = '#3fd06a', WHITE = '#ffffff';
    out.push(bx(2.4, 0.9, 2.4, c, -0.35, c, FRAME));
    for (let i = 0; i < 4; i++) out.push(bx(0.53, 0.06, 2.2, c - 0.825 + i * 0.55, 0.12, c, PLANKS[i]));
    out.push(bx(0.8, 0.85, 0.8, c, 0.575, c, PLANKS[0]), bx(0.92, 0.12, 0.92, c, 0.2, c, FRAME), bx(0.92, 0.14, 0.92, c, 1.03, c, FRAME));
    out.push(bx(0.36, 1.06, 0.36, c, 1.72, c, WHITE), bx(1.06, 0.36, 0.36, c, 1.72, c, WHITE), bx(0.24, 0.94, 0.44, c, 1.72, c, GREEN), bx(0.94, 0.24, 0.44, c, 1.72, c, GREEN));
  }
  else for (const p of partsOf({ k, ix: 0, iz: 0, d, y: 0 }, m)) {
    const x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2, c = p.cell;
    if (k === KIND.ramp) {
      // planks across, each a box pushed into a slope
      const N = 7, dx = d % 2 === 1, up = d < 2;
      const slope = (g: THREE.BufferGeometry, drop: number) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const v = dx ? a.getX(i) : a.getZ(i); a.setY(i, a.getY(i) - drop + ((up ? v : TILE - v) * WALL_H) / TILE); } g.computeVertexNormals(); return g; };
      for (let i = 0; i < N; i++) { const e = TILE / N, at = (i + 0.5) * e; out.push(paint(slope(new THREE.BoxGeometry(dx ? e - 0.05 : TILE - 0.12, 0.16, dx ? TILE - 0.12 : e - 0.05).translate(dx ? at : TILE / 2, 0, dx ? TILE / 2 : at), 0.08), PLANKS[(i * 3) % 4])); }
      for (const s of [0.09, TILE - 0.09]) out.push(paint(slope(new THREE.BoxGeometry(dx ? TILE : 0.18, 0.2, dx ? 0.18 : TILE).translate(dx ? TILE / 2 : s, 0, dx ? s : TILE / 2), 0.13), FRAME));
    } else {
      const i = c % 2, j = Math.floor(c / 2), H = TILE / 2, ox = i ? TILE : 0, oz = j ? TILE : 0;
      const at = (lift: number) => [[ox, lift, oz], [H, lift, oz], [ox, lift, H], [H, CONE_H + lift, H]];
      for (const [lift, up] of [[0, true], [-0.03, false]] as const) { const [a, b, e, t] = at(lift); out.push(tri([a, b, t], up ? PLANKS[c] : FRAME, up), tri([a, t, e], up ? PLANKS[(c + 1) % 4] : FRAME, up)); }
      out.push(bx(H, 0.09, 0.1, x, 0.03, oz ? TILE - 0.05 : 0.05, FRAME), bx(0.1, 0.09, H, ox ? TILE - 0.05 : 0.05, 0.03, z, FRAME));
    }
  }
  geo = mergeGeometries(out)!;
  geo.userData.keep = true;
  pieceGeo.set(key, geo);
  return geo;
}

let ammoGeo: Geo | null = null;
export function buildAmmo() {
  if (!ammoGeo) { ammoGeo = mergeGeometries([bx(0.56, 0.3, 0.36, 0, 0.15, 0, '#5c8a3a'), bx(0.6, 0.07, 0.4, 0, 0.32, 0, '#3f6128'), bx(0.3, 0.12, 0.37, 0, 0.16, 0, G), ...[-0.12, 0, 0.12].map((x) => paint(new THREE.CapsuleGeometry(0.035, 0.1, 3, 8).translate(x, 0.42, 0), '#f0a92e'))])!; ammoGeo.userData.keep = true; }
  const m = new THREE.Mesh(ammoGeo, paintMat);
  m.castShadow = true;
  return new THREE.Group().add(m);
}

export interface ChestV { g: THREE.Group; lid: THREE.Object3D; glow: THREE.Mesh; open: boolean }
export function buildChest(): ChestV {
  const g = new THREE.Group();
  g.add(solid([bx(1.1, 0.55, 0.7, 0, 0.28, 0, '#2f8f8a'), bx(1.14, 0.08, 0.74, 0, 0.04, 0, '#1f5f66'), ...[-0.45, 0.45].map((x) => bx(0.1, 0.58, 0.74, x, 0.29, 0, G))]));
  const half = paint(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.7, 1).translate(0, 0, 0.35), '#37a59e');
  const lid = solid([half, ...[-0.45, 0.45].map((x) => paint(new THREE.CylinderGeometry(0.38, 0.38, 0.1, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.7, 1).translate(x, 0, 0.35), G)), bx(0.18, 0.2, 0.06, 0, -0.03, 0.71, G)]);
  lid.position.set(0, 0.55, -0.35);
  g.add(lid);
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 2.6, 14, 1, true).translate(0, 1.3, 0), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  g.add(glow);
  return { g, lid, glow, open: false };
}

// ---------- surfing and parachutes ----------
const BRIGHT = ['#ff6a5a', '#ffd34d', '#58c878', '#5aa8ff', '#c58af0', '#ff9ac8'];
const kept = new Map<string, Geo>();
/** A shape that's made once and shared. */
function shared(key: string, make: () => Geo[]) {
  let g = kept.get(key);
  if (!g) { g = mergeGeometries(make())!; g.userData.keep = true; kept.set(key, g); }
  return new THREE.Mesh(g, paintMat);
}

/** A surfboard, nose forward, with its top at y = 0. Everyone gets one of six colors. */
export function buildBoard(i: number) {
  const n = i % 6;
  return shared(`board${n}`, () => [
    paint(new THREE.SphereGeometry(1, 20, 10).scale(0.34, 0.06, 1.25).translate(0, -0.05, 0.1), BRIGHT[n]),
    paint(new THREE.SphereGeometry(1, 12, 8).scale(0.07, 0.062, 1.18).translate(0, -0.045, 0.1), '#ffffff'),
    paint(new THREE.CylinderGeometry(0.015, 0.09, 0.2, 5).scale(0.4, 1, 1.2).translate(0, -0.17, -0.85), '#2a3040'),
  ]);
}

/** A striped parachute with strings down to your hands. */
export function buildChute(i: number) {
  const n = i % 6;
  return shared(`chute${n}`, () => {
    const parts: Geo[] = [], N = 10, w = (Math.PI * 2) / N;
    for (let k = 0; k < N; k++) {
      const c = k % 2 ? '#fff8ea' : BRIGHT[n];
      // a dome and its inside
      const dome = new THREE.SphereGeometry(1.45, 4, 6, k * w, w, 0, Math.PI * 0.44).scale(1, 0.72, 1).translate(0, 2.45, 0);
      const inside = dome.clone().scale(0.985, 1, 0.985).translate(0, -0.03, 0).toNonIndexed(), p = inside.attributes.position, q = inside.attributes.normal;
      for (let v = 0; v < p.count; v += 3) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v); p.setXYZ(v, p.getX(v + 1), p.getY(v + 1), p.getZ(v + 1)); p.setXYZ(v + 1, x, y, z); }
      for (let v = 0; v < q.count; v++) q.setXYZ(v, -q.getX(v), -q.getY(v), -q.getZ(v));
      parts.push(paint(dome, c), paint(inside, c, 0.72));
      if (k % 2) continue;
      const a = k * w, from = new THREE.Vector3(-Math.cos(a) * 1.42, 2.63, Math.sin(a) * 1.42), to = new THREE.Vector3(from.x < 0 ? -0.22 : 0.22, 1.35, 0), d = to.clone().sub(from), len = d.length();
      const line = new THREE.CylinderGeometry(0.012, 0.012, len, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      parts.push(paint(line.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2), '#f4f4f0'));
    }
    return parts;
  });
}

// ---------- moving water ----------
const DARK = new THREE.Color('#12639f'), MID = new THREE.Color('#2b9bd6'), LIGHT = new THREE.Color('#8fe0f2'), FOAM = new THREE.Color('#ffffff'), tint = new THREE.Color();
/** Water's color: k is 0 deep to 1 at the top, foam is 0 to 1. */
function water(k: number, foam: number, out: Float32Array, o: number) {
  if (k < 0.5) tint.copy(DARK).lerp(MID, k * 2); else tint.copy(MID).lerp(LIGHT, k * 2 - 1);
  tint.lerp(FOAM, Math.max(0, Math.min(1, foam))).toArray(out, o);
}
/** A sheet of water, `rows` by `cols` points, that gets a new shape every frame. */
function sheet(rows: number, cols: number, opacity: number) {
  const geo = new THREE.BufferGeometry(), idx: number[] = [];
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rows * cols * 3), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity, toneMapped: false });
  mat.userData.outlineParameters = { visible: false };
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.visible = false;
  return { m, pos: geo.attributes.position.array as Float32Array, col: geo.attributes.color.array as Float32Array, done: () => { geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true; } };
}

/** The big wave everyone starts on. Its own z is the way it's going, and its top is at z = 0. */
export function buildWave() {
  const ON = [27, 23, 19, 15, 12, 9, 7, 5, 3.4, 2, 0.9, 0, -1.5, -4, -8, -14, -22, -32, -44, -60], COLS = 64, s = sheet(ON.length, COLS, 0.95);
  return {
    m: s.m,
    shape(h: number, time: number) {
      ON.forEach((on, j) => {
        for (let i = 0; i < COLS; i++) {
          const off = (i / (COLS - 1) - 0.5) * 2 * WAVE_HALF, o = (j * COLS + i) * 3, y = waveY(h, on, off), k = y / Math.max(1, h);
          // the top leans over a little once it's big
          s.pos[o] = off; s.pos[o + 1] = y + 0.05 + Math.sin(off * 0.3 + time * 2 + on) * 0.12; s.pos[o + 2] = on + (on < 3 && on > -3 ? Math.max(0, h - 14) * 0.05 * k : 0);
          const streak = noise(off / 2.2, on / 9 + time * 0.9), crest = on < 6 && on > 2 ? 0.95 * k : on < -3 && on > -10 ? 0.35 * k : 0;
          water(0.12 + k * 0.75, Math.max(crest, on > 0 && streak > 0.62 ? 0.3 : 0, on > 22 ? 0.35 : 0), s.col, o);
        }
      });
      s.done();
    },
  };
}

/** The tsunami's shape: meters outward from the edge of the dry circle, and height (1 is the whole wave). */
const CURL: [out: number, up: number, foam: number][] = [
  [0, -0.1, 0.9], [1.2, 0.06, 0.6], [2.6, 0.25, 0], [3.2, 0.48, 0], [2.7, 0.7, 0], [1.3, 0.88, 0.15], [-0.6, 0.94, 0.8], [-1.5, 0.84, 1], [-0.7, 1.03, 1], [1.8, 1.12, 0.75], [5, 1.08, 0.2], [10, 0.98, 0],
  [17, 0.92, 0], [26, 0.88, 0], [38, 0.85, 0], [54, 0.82, 0], [76, 0.78, 0], [105, 0.72, 0], [150, 0.6, 0], [220, 0.4, 0], [340, 0.15, 0], [860, 0.03, 0],
];
export const TSUNAMI_H = 12;
/** How high the tsunami is when the dry circle is r across, on top of the land under it. */
export const tsunamiH = (r: number) => Math.min(TSUNAMI_H, 4 + r * 0.25);
/** The tsunami: a curling wall of water all the way round, and the flood behind it. */
export function buildTsunami(w: World) {
  const COLS = 121, s = sheet(CURL.length, COLS, 0.86);
  return {
    m: s.m,
    /** grown: 0 to 1, how much of it has risen out of the sea. */
    shape(cx: number, cz: number, r: number, grown: number, time: number) {
      const H = tsunamiH(r) * grown;
      for (let i = 0; i < COLS; i++) {
        const a = (i / (COLS - 1)) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a);
        const wob = 1 + Math.sin(a * 9 + time * 1.3) * 0.06 + Math.sin(a * 23 - time * 2) * 0.03;
        const edge = Math.max(0, w.height(cx + c * r, cz + n * r));
        CURL.forEach(([out, up, foam], j) => {
          const d = Math.max(0.15, r + out * (out < 4 ? Math.min(1, H / 8) : 1)), x = cx + c * d, z = cz + n * d, o = (j * COLS + i) * 3;
          // the curl stands on the ground at its foot; the flood behind it covers the land it's over
          const base = j < 10 ? edge : Math.max(0, w.height(x, z));
          s.pos[o] = x; s.pos[o + 1] = base + up * H * wob + 0.06; s.pos[o + 2] = z;
          const streak = noise(a * Math.max(8, r * 0.5), up * 3 - time * 1.4);
          water(j < 10 ? 0.1 + up * 0.7 : 0.42, Math.max(foam, streak > 0.62 ? 0.28 : 0), s.col, o);
        });
      }
      s.done();
    },
  };
}

let balloonGeo: Geo | null = null;
/** The bunch of balloons a crate floats down with. */
export function buildBalloons() {
  if (!balloonGeo) {
    const parts: Geo[] = [];
    ['#ff6a5a', '#ffd34d', '#58c878', '#5aa8ff', '#c58af0', '#ff9ac8'].forEach((c, i) => {
      const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55, y = 3.2 + (i % 2) * 0.35;
      parts.push(ball(0.42, x, y, z, c, 1, 1.2, 1));
      parts.push(paint(new THREE.CylinderGeometry(0.012, 0.012, 1.5, 4).translate(0, 0.75, 0).rotateZ(-x * 0.42).rotateX(z * 0.42).translate(0, 1.6, 0), '#f4f4f0'));
    });
    balloonGeo = mergeGeometries(parts)!;
    balloonGeo.userData.keep = true;
  }
  return new THREE.Mesh(balloonGeo, paintMat);
}

export function buildDrop() {
  const g = new THREE.Group();
  g.add(solid([bx(1.4, 1.2, 1.4, 0, 0.6, 0, '#e8574a'), bx(1.44, 0.16, 1.44, 0, 0.6, 0, G), bx(0.16, 1.22, 1.44, 0, 0.6, 0, G)]));
  const b = buildBalloons(); b.scale.setScalar(1.7); b.position.y = -1; g.add(b);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.8, 90, 12, 1, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: '#ffb02e', transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.name = 'beam';
  g.add(beam);
  return g;
}

// ---------- the island ----------
const at = (g: Geo, x: number, y: number, z: number, ry = 0) => g.rotateY(ry).translate(x, y, z);

function boxParts(b: Box, i: number): Geo[] {
  const w = b.x1 - b.x0, h = b.y1 - b.y0, d = b.z1 - b.z0, x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, z = (b.z0 + b.z1) / 2;
  const shade = 0.96 + ((i * 37) % 10) / 125;
  switch (b.k) {
    case 'rock': return [paint(at(new THREE.DodecahedronGeometry(0.5, 0).scale(w * 1.18, h * 1.12, d * 1.18), x, y, z, 0), b.c, shade)];
    case 'trunk': return [];
    case 'crate': {
      const e = 0.12, out: Geo[] = [bx(w - 0.06, h - 0.06, d - 0.06, x, y, z, '#d29a58')];
      for (const s of [-1, 1]) for (const t of [-1, 1]) { out.push(bx(w, e, e, x, y + s * (h - e) / 2, z + t * (d - e) / 2, '#8f5c2e'), bx(e, e, d, x + t * (w - e) / 2, y + s * (h - e) / 2, z, '#8f5c2e'), bx(e, h, e, x + s * (w - e) / 2, y, z + t * (d - e) / 2, '#8f5c2e')); }
      return out;
    }
    case 'barrel': return [paint(at(new THREE.CylinderGeometry(w / 2, w / 2, h, 14), x, y, z), b.c, shade), ...(w < 1.2 ? [0.25, 0.75].map((k) => paint(at(new THREE.CylinderGeometry(w / 2 + 0.03, w / 2 + 0.03, 0.07, 14), x, b.y0 + h * k, z), '#3c4048')) : [])];
    case 'cap': {
      const out = [paint(at(new THREE.SphereGeometry(w / 2, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.5, 1.05), x, b.y0 + 0.1, z), b.c), paint(at(new THREE.CylinderGeometry(w / 2 * 1.05, w / 2 * 0.7, 0.3, 20), x, b.y0 - 0.05, z), '#f6ecdc')];
      for (let k = 0; k < 7; k++) { const a = k * 0.9 + i, r = k ? w * 0.33 : 0; out.push(paint(at(new THREE.SphereGeometry(0.42, 8, 6).scale(1, 0.35, 1), x + Math.cos(a) * r, b.y0 + 0.1 + (w / 4) * Math.sqrt(Math.max(0, 1 - (r / (w * 0.525)) ** 2)) * 1.0, z + Math.sin(a) * r), '#fff6e8')); }
      return out;
    }
    case 'car': {
      const along = w > d, l = along ? w : d, t = along ? d : w, out = [bx(t, 0.62, l, 0, 0.62, 0, b.c), bx(t * 0.86, 0.5, l * 0.5, 0, 1.16, -0.1, '#bfe6f7'), bx(t * 0.9, 0.09, l * 0.52, 0, h - 0.045, -0.1, b.c)];
      for (const u of [-1, 1]) { for (const v of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12).rotateZ(Math.PI / 2).translate(u * t * 0.46, 0.36, v * l * 0.31), '#22252a')); out.push(bx(0.3, 0.16, 0.05, u * t * 0.3, 0.68, l / 2, '#fff3b0')); }
      return out.map((g) => at(g, x, b.y0, z, along ? Math.PI / 2 : 0));
    }
    case 'hay': return [paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), '#efcd62', shade), bx(w + 0.03, 0.06, d + 0.03, x, b.y0 + h * 0.3, z, '#b98a34'), bx(w + 0.03, 0.06, d + 0.03, x, b.y0 + h * 0.7, z, '#b98a34')];
    default: return [paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), b.c, shade)];
  }
}

function treeParts(w: World, t: TreeAt, i: number): Geo[] {
  const { x, y, z, h, k } = t, r = 0.9 + ((i * 37) % 10) / 22, top = y + h;
  const trunk = (c: string, a = 0.2, b = 0.32) => paint(at(new THREE.CylinderGeometry(a, b, h, 7), x, y + h / 2, z), c);
  if (k === 'round') { const c = ['#4fa53c', '#62b545', '#3f9444'][i % 3]; return [trunk('#7a5230'), paint(at(new THREE.IcosahedronGeometry(1.7 * r, 1), x, top + 0.5, z), c), paint(at(new THREE.IcosahedronGeometry(1.1 * r, 1), x + 0.9, top + 1.2, z - 0.5), c, 1.1)]; }
  if (k === 'pine') { const snow = w.biome(x, z) === 'snow'; return [trunk('#6a4a30'), ...[0, 1, 2].map((j) => paint(at(new THREE.ConeGeometry((1.75 - j * 0.42) * r, 1.9, 8), x, top - 0.7 + j * 1.05, z), snow ? ['#4d8f7a', '#a9d3d0', '#f4f9fc'][j] : '#3b7f4c', 1 + j * 0.05))]; }
  if (k === 'palm') return [trunk('#b08a5c', 0.15, 0.25), ...[0, 1, 2, 3, 4, 5].map((j) => paint(at(new THREE.BoxGeometry(0.55, 0.07, 2.3).translate(0, 0, 1.15).rotateX(0.38), x, top, z, (j / 6) * Math.PI * 2 + i), j % 2 ? '#4bb35a' : '#3b9c4c')), ball(0.2, x + 0.22, top - 0.2, z, '#6a4426')];
  if (k === 'cactus') { const c = '#55a04e'; return [paint(at(new THREE.CapsuleGeometry(0.36, h - 0.5, 4, 9), x, y + h / 2, z), c), ...[-1, 1].flatMap((s) => [paint(at(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 7).rotateZ(Math.PI / 2), x + s * 0.55, y + h * (0.5 + s * 0.08), z), c), paint(at(new THREE.CapsuleGeometry(0.17, 0.55, 3, 7), x + s * 0.8, y + h * (0.5 + s * 0.08) + 0.35, z), c)]), ball(0.14, x, top + 0.02, z, '#ff7fb0')]; }
  if (k === 'mush') return [trunk('#f3e8d8', 0.3, 0.42), paint(at(new THREE.SphereGeometry(1.45 * r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1), x, top - 0.1, z), ['#e2574c', '#9a6be0', '#f0a63c'][i % 3]), ...[0, 1, 2, 3].map((j) => ball(0.2, x + Math.cos(j * 1.6) * 0.8 * r, top + 0.5 * r, z + Math.sin(j * 1.6) * 0.8 * r, '#fff6e8', 1, 0.6, 1))];
  return [trunk('#5b4636', 0.12, 0.28), ...[0, 1, 2].map((j) => paint(at(new THREE.CylinderGeometry(0.05, 0.1, 1.5, 5).translate(0, 0.75, 0).rotateZ(0.8), x, top - 0.5 - j * 0.5, z, j * 2.1 + i), '#5b4636'))];
}

const DEEP = new THREE.Color('#1f7fb8');
/** The color of the land at a spot (also used for the map). */
export function landColor(w: World, x: number, z: number, out: THREE.Color) {
  const h = w.height(x, z), b = w.biome(x, z);
  const n = noise(x / 6 + 9, z / 6) * 0.14 + noise(x / 24, z / 24 + 5) * 0.1;
  out.set(h < 1.25 && b !== 'snow' ? LAND.sand : b === 'grass' && h > 15 ? LAND.rock : LAND[b]).multiplyScalar(0.86 + n);
  if (h < -0.6) out.lerp(DEEP, Math.min(1, (-0.6 - h) / 2.8));
  return out;
}

export function buildIsland(w: World) {
  const g = new THREE.Group(), CHUNK = w.S > 1 ? 80 : 54;
  /** Chunks of the big island, to leave out the ones lost in the haze. */
  const far: { m: THREE.Mesh; x: number; z: number }[] = [];
  const keep = (k: string, m: THREE.Mesh) => { const [i, j] = k.split(',').map(Number); if (w.S > 1) far.push({ m, x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK }); g.add(m); };
  // the ground
  const { gs: GRID, gn: GN, gh: GHALF } = w, N = GN + 1, pos = new Float32Array(N * N * 3), cl = new Float32Array(N * N * 3), idx: number[] = [], c = new THREE.Color();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (j * N + i) * 3, x = i * GRID - GHALF, z = j * GRID - GHALF;
    pos[o] = x; pos[o + 1] = w.heights[j * N + i]; pos[o + 2] = z;
    landColor(w, x, z, c).toArray(cl, o);
    if (i < GN && j < GN) { const a = j * N + i; if (Math.min(w.heights[a], w.heights[a + 1], w.heights[a + N], w.heights[a + N + 1]) > -3.99 || Math.max(w.heights[a], w.heights[a + N + 1]) > -3.99) idx.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, flatMat);
  ground.receiveShadow = true;
  g.add(ground);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(900 * w.S, 48).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ color: '#35a5dc', transparent: true, opacity: 0.8 }));
  sea.material.userData.outlineParameters = { visible: false };
  g.add(sea);
  const deep = new THREE.Mesh(new THREE.CircleGeometry(900 * w.S, 48).rotateX(-Math.PI / 2).translate(0, -4.2, 0), new THREE.MeshBasicMaterial({ color: '#1f7fb8' }));
  g.add(deep);
  // everything standing on it, merged into square chunks so far-off ones can be skipped
  const chunks = new Map<string, Geo[]>();
  const put = (x: number, z: number, parts: Geo[]) => { const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`; const l = chunks.get(k); if (l) l.push(...parts); else chunks.set(k, [...parts]); };
  w.boxes.forEach((b, i) => put((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, boxParts(b, i)));
  w.deco.forEach((b) => put((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, boxParts(b, 0)));
  // tufts of grass and little flowers
  const r = rng(77), tufts = new Map<string, Geo[]>();
  for (let i = 0; i < (w.S > 1 ? 9000 : 3200); i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 176 * w.S, x = Math.cos(a) * d, z = Math.sin(a) * d, y = w.height(x, z), bio = w.biome(x, z);
    if (y < 1.4 || y > 15 || (bio !== 'grass' && bio !== 'farm' && bio !== 'mush')) continue;
    const s = 0.7 + r() * 0.8, c = bio === 'mush' ? '#6f5cab' : i % 2 ? '#5da53c' : '#8acb5c';
    const parts = [-1, 0, 1].map((k) => paint(new THREE.ConeGeometry(0.06 * s, 0.42 * s, 3).rotateZ(k * 0.4).translate(x + k * 0.1, y + 0.17 * s, z), c));
    if (i % 5 === 0) parts.push(paint(new THREE.OctahedronGeometry(0.09).translate(x + 0.2, y + 0.4, z + 0.1), ['#ffffff', '#ffd84a', '#ff8fb8'][i % 3]));
    const k = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`, l = tufts.get(k);
    if (l) l.push(...parts); else tufts.set(k, parts);
  }
  // no outlines or shadows on these, they're tiny
  for (const [k, parts] of tufts) keep(k, new THREE.Mesh(mergeGeometries(parts)!, flatMat));
  w.trees.forEach((t, i) => put(t.x, t.z, treeParts(w, t, i)));
  for (const [x, y, z] of w.pads) put(x, z, [paint(new THREE.SphereGeometry(1.35, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.32, 1).translate(x, y, z), '#ff4f7b'), ...[0, 1, 2, 3, 4].map((k) => ball(0.22, x + Math.cos(k * 1.26) * 0.75, y + 0.35, z + Math.sin(k * 1.26) * 0.75, '#fff6e8', 1, 0.4, 1)), ball(0.28, x, y + 0.42, z, '#fff6e8', 1, 0.4, 1)]);
  for (const [k, parts] of chunks) keep(k, solid(parts));
  const chests = w.chests.map(([x, y, z], i) => { const v = buildChest(); v.g.position.set(x, y, z); v.g.rotation.y = (i * 1.3) % 6.28; g.add(v.g); return v; });
  return { g, chests, sea, far };
}

export function skyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 256;
  const c = cv.getContext('2d')!, gr = c.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#3b8fe0'); gr.addColorStop(0.55, '#a9dcf8'); gr.addColorStop(1, '#d5f0fb');
  c.fillStyle = gr; c.fillRect(0, 0, 16, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
